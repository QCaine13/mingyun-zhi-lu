// Pure, JSON-serialisable edit operations on a PortLayout.
// applyOps() is immutable and atomic: each op produces a raw file object that is re-validated
// (so every intermediate state is valid); the first failing op aborts the whole batch.
import {
  CELL_TYPES,
  LEVEL_CHARS,
  LayoutError,
  MAX_LEVEL,
  doorCell,
  isAnchoredProp,
  isFunctionalKind,
  propFootprint,
  validateLayout,
  type BuildingInput,
  type CellType,
  type Edges,
  type NpcInput,
  type PopulationInput,
  type Spot,
  type ZoneInput,
  type PortLayout,
  type PropInput,
  type RawPort,
  type StairsInput,
  type StyleId,
} from './layout.ts';
import { toRaw } from './format.ts';
import { GROUND_TYPES, isPropType, propInfo, propTraits } from './styles.ts';

export interface Cell {
  x: number;
  z: number;
}
export interface Rect {
  x: number;
  z: number;
  w: number;
  d: number;
}
export interface Line {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** brush size in cells (default 1); a square brush is stamped at every point of the line */
  width?: number;
}

/** Patch types: `null` clears an optional field (e.g. `style: null` => inherit the port style). */
export type BuildingPatch = { [K in keyof BuildingInput]?: BuildingInput[K] | null };
export type PropPatch = { [K in keyof PropInput]?: PropInput[K] | null };
export type StairsPatch = { [K in keyof StairsInput]?: StairsInput[K] | null };
export type NpcPatch = { [K in keyof NpcInput]?: NpcInput[K] | null };
export type ZonePatch = { [K in keyof ZoneInput]?: ZoneInput[K] | null };
export type PopulationPatch = { [K in keyof PopulationInput]?: PopulationInput[K] | null };
export type SpotPatch = { [K in keyof Spot]?: Spot[K] | null };
/** Address of a prop / npc: its cell (`at`, format 1/2 style) or its id (format 3). */
export type Address = { at: Cell; id?: undefined } | { id: string; at?: undefined };

export interface GroundEdit {
  ground?: CellType;
  /** absolute level, clamped to 0..35 */
  level?: number;
  /** relative level change, result clamped to 0..35 (exclusive with `level`) */
  levelDelta?: number;
  /**
   * Skip (instead of failing on) cells that would become invalid because something stands
   * there: water under a building/prop/npc/stairs/spawn or a functional building's door cell,
   * or land under a water-surface prop such as a boat's centre (PROP_TYPES `surface` trait).
   */
  skipOccupied?: boolean;
}

export type PortOp =
  | ({ op: 'paint'; rect?: Rect; cells?: [number, number][]; line?: Line } & GroundEdit)
  | ({ op: 'fill'; x: number; z: number; /** also require the same level as the start cell */ sameLevel?: boolean } & GroundEdit)
  | { op: 'addBuilding'; building: BuildingInput }
  | { op: 'updateBuilding'; id: string; patch: BuildingPatch }
  | { op: 'removeBuilding'; id: string }
  | { op: 'addProp'; prop: PropInput }
  | ({ op: 'updateProp'; patch: PropPatch } & Address)
  | ({ op: 'removeProp' } & Address)
  | { op: 'addStairs'; stairs: StairsInput }
  | { op: 'updateStairs'; at: Cell; patch: StairsPatch }
  | { op: 'removeStairs'; at: Cell }
  | { op: 'addNpc'; npc: NpcInput }
  | ({ op: 'updateNpc'; patch: NpcPatch } & Address)
  | ({ op: 'removeNpc' } & Address)
  | { op: 'addZone'; zone: ZoneInput }
  | { op: 'updateZone'; id: string; patch: ZonePatch }
  | { op: 'removeZone'; id: string }
  | { op: 'addPopulation'; population: PopulationInput }
  | { op: 'updatePopulation'; id: string; patch: PopulationPatch }
  | { op: 'removePopulation'; id: string }
  | { op: 'addSpot'; spot: Spot }
  | { op: 'updateSpot'; id: string; patch: SpotPatch }
  | { op: 'removeSpot'; id: string }
  | { op: 'setSpawn'; x: number; z: number }
  | { op: 'erase'; rect: Rect }
  | { op: 'resize'; width: number; depth: number; dx?: number; dz?: number; ground?: CellType; level?: number }
  | { op: 'setMeta'; name?: string; style?: StyleId; edges?: Partial<Edges>; notes?: string; elevationStep?: number };

export type PortOpName = PortOp['op'];

export class OpError extends Error {
  readonly opIndex: number;
  readonly problems: string[];
  constructor(opIndex: number, problems: string[], opName?: string) {
    super(`op[${opIndex}]${opName ? ` (${opName})` : ''} failed:\n  - ${problems.join('\n  - ')}`);
    this.name = 'OpError';
    this.opIndex = opIndex;
    this.problems = problems;
  }
}

/** thrown inside a single op; converted to OpError with the index by applyOps */
class Fail extends Error {
  readonly problems: string[];
  constructor(...problems: string[]) {
    super(problems.join('; '));
    this.problems = problems;
  }
}

// ---------------- occupancy ----------------
export interface CellOccupancy {
  /** id of the building covering the cell */
  building?: string;
  /** index into layout.props: a cell / rect prop covering this cell, or a free prop (boat) whose centre is in this cell (wall / roof / span props occupy no cell) */
  prop?: number;
  /** index into layout.npcs */
  npc?: number;
  /** index into layout.stairs */
  stairs?: number;
  /** the spawn point lies in this cell */
  spawn: boolean;
}

/** Precomputes a lookup answering "what is on cell (x, z)?". Out-of-grid cells are empty. */
export function occupancy(L: PortLayout): (x: number, z: number) => CellOccupancy {
  const W = L.width;
  const inGrid = (x: number, z: number) => Number.isInteger(x) && Number.isInteger(z) && x >= 0 && z >= 0 && x < W && z < L.depth;
  const n = W * L.depth;
  const building = new Array<string | undefined>(n);
  const prop = new Int32Array(n).fill(-1);
  const npc = new Int32Array(n).fill(-1);
  const stairs = new Int32Array(n).fill(-1);
  L.buildings.forEach((b) => {
    for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) if (inGrid(x, z)) building[z * W + x] ??= b.id;
  });
  const mark = (arr: Int32Array, x: number, z: number, i: number) => {
    if (inGrid(x, z) && arr[z * W + x] < 0) arr[z * W + x] = i;
  };
  L.props.forEach((p, i) => {
    if (isAnchoredProp(p)) return;
    const f = propFootprint(p);
    if (!f) return mark(prop, Math.floor(p.x), Math.floor(p.z), i);
    for (let z = f.z; z < f.z + f.d; z++) for (let x = f.x; x < f.x + f.w; x++) mark(prop, x, z, i);
  });
  L.npcs.forEach((p, i) => mark(npc, p.x, p.z, i));
  L.stairs.forEach((p, i) => mark(stairs, p.x, p.z, i));
  const sx = Math.floor(L.spawn.x);
  const sz = Math.floor(L.spawn.z);
  return (x, z) => {
    const o: CellOccupancy = { spawn: x === sx && z === sz };
    if (!inGrid(x, z)) return o;
    const k = z * W + x;
    if (building[k] !== undefined) o.building = building[k];
    if (prop[k] >= 0) o.prop = prop[k];
    if (npc[k] >= 0) o.npc = npc[k];
    if (stairs[k] >= 0) o.stairs = stairs[k];
    return o;
  };
}

// ---------------- helpers ----------------
const CHAR_OF = new Map<string, string>(GROUND_TYPES.map((g) => [g.id, g.char]));
const clampLevel = (l: number) => Math.max(0, Math.min(MAX_LEVEL, Math.round(l)));
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Raw file object with the given grids. */
function withGrids(L: PortLayout, ground: CellType[][], levels: number[][], extra?: Partial<RawPort>): RawPort {
  const raw = toRaw(L);
  raw.ground = ground.map((row) => row.map((t) => CHAR_OF.get(t) ?? '?').join(''));
  raw.elevation = levels.map((row) => row.map((l) => LEVEL_CHARS[l] ?? '?').join(''));
  return { ...raw, ...extra };
}

function checkGround(g: unknown): asserts g is CellType | undefined {
  if (g !== undefined && !(CELL_TYPES as readonly unknown[]).includes(g)) throw new Fail(`ground must be one of ${CELL_TYPES.join('|')}`);
}
function checkLevel(name: string, l: unknown) {
  if (l !== undefined && !isInt(l)) throw new Fail(`${name} must be an integer`);
}
function checkCell(name: string, c: unknown): asserts c is Cell {
  if (!isObj(c) || !isInt(c.x) || !isInt(c.z)) throw new Fail(`${name} must be {x, z} with integer coordinates`);
}
function checkRect(name: string, r: unknown): asserts r is Rect {
  if (!isObj(r) || !isInt(r.x) || !isInt(r.z) || !isInt(r.w) || !isInt(r.d) || r.w < 1 || r.d < 1) throw new Fail(`${name} must be {x, z, w, d} with integers, w and d >= 1`);
}

/** Merge a patch into a raw object; `null` deletes the key. */
function merge<T extends object>(base: T, patch: unknown, what: string): T {
  if (!isObj(patch)) throw new Fail(`${what} patch must be an object`);
  const out = { ...base } as Record<string, unknown>;
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete out[k];
    else if (v !== undefined) out[k] = v;
  }
  return out as T;
}

function lineCells(l: Line): [number, number][] {
  for (const k of ['x0', 'z0', 'x1', 'z1'] as const) if (!isInt(l[k])) throw new Fail(`line.${k} must be an integer`);
  const bw = l.width ?? 1;
  if (!isInt(bw) || bw < 1) throw new Fail('line.width must be an integer >= 1');
  const out: [number, number][] = [];
  let x = l.x0;
  let z = l.z0;
  const dx = Math.abs(l.x1 - l.x0);
  const dz = -Math.abs(l.z1 - l.z0);
  const sx = l.x0 < l.x1 ? 1 : -1;
  const sz = l.z0 < l.z1 ? 1 : -1;
  let err = dx + dz;
  const lo = -Math.floor((bw - 1) / 2);
  for (;;) {
    for (let oz = lo; oz < lo + bw; oz++) for (let ox = lo; ox < lo + bw; ox++) out.push([x + ox, z + oz]);
    if (x === l.x1 && z === l.z1) break;
    const e2 = 2 * err;
    if (e2 >= dz) {
      err += dz;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      z += sz;
    }
  }
  return out;
}

/** Applies a ground/level edit to the given cells (clipped to the grid); returns a raw file. */
function editCells(L: PortLayout, cells: Iterable<[number, number]>, e: GroundEdit): RawPort {
  checkGround(e.ground);
  checkLevel('level', e.level);
  checkLevel('levelDelta', e.levelDelta);
  if (e.level !== undefined && e.levelDelta !== undefined) throw new Fail('give either level or levelDelta, not both');
  if (e.ground === undefined && e.level === undefined && e.levelDelta === undefined) throw new Fail('nothing to change: give ground, level or levelDelta');
  const ground = L.ground.map((r) => [...r]);
  const levels = L.levels.map((r) => [...r]);
  let skip: ((x: number, z: number) => boolean) | undefined;
  if (e.skipOccupied && e.ground !== undefined) {
    const occ = occupancy(L);
    const doors = new Set(L.buildings.filter((b) => isFunctionalKind(b.kind)).map((b) => doorCell(b)).map((c) => `${c.x},${c.z}`));
    const toWater = e.ground === 'water';
    skip = (x, z) => {
      const o = occ(x, z);
      // a prop whose surface trait differs from the new ground would become invalid
      const surface = o.prop !== undefined ? propTraits(L.props[o.prop].type).surface : undefined;
      if (toWater) return o.building !== undefined || surface === 'land' || o.npc !== undefined || o.stairs !== undefined || o.spawn || doors.has(`${x},${z}`);
      return surface === 'water';
    };
  }
  for (const [x, z] of cells) {
    if (x < 0 || z < 0 || x >= L.width || z >= L.depth) continue;
    if (skip?.(x, z)) continue;
    if (e.ground !== undefined) ground[z][x] = e.ground;
    if (e.level !== undefined) levels[z][x] = clampLevel(e.level);
    if (e.levelDelta !== undefined) levels[z][x] = clampLevel(levels[z][x] + e.levelDelta);
  }
  return withGrids(L, ground, levels);
}

function findId<T extends { id?: string }>(list: readonly T[], id: unknown, what: string): number {
  if (typeof id !== 'string') throw new Fail(`${what} id must be a string`);
  const i = list.findIndex((o) => o.id === id);
  if (i < 0) {
    const ids = list.map((o) => o.id).filter((x): x is string => x !== undefined);
    const similar = ids.filter((x) => x.includes(id) || id.includes(x)).slice(0, 5);
    throw new Fail(`no ${what} with id "${id}"${similar.length ? ` (similar: ${similar.join(', ')})` : ` (${ids.length} with ids)`}`);
  }
  return i;
}

/** First unused id of the form npc-1, npc-2, ... */
export function nextNpcId(L: Pick<PortLayout, 'npcs'>): string {
  const used = new Set(L.npcs.map((n) => n.id));
  let n = 1;
  while (used.has(`npc-${n}`)) n++;
  return `npc-${n}`;
}

function findAt<T extends { x: number; z: number }>(list: readonly T[], at: Cell, what: string, floor = false): number {
  const i = list.findIndex((o) => (floor ? Math.floor(o.x) === at.x && Math.floor(o.z) === at.z : o.x === at.x && o.z === at.z));
  if (i < 0) {
    const near = list.filter((o) => Math.abs(Math.floor(o.x) - at.x) <= 1 && Math.abs(Math.floor(o.z) - at.z) <= 1).map((o) => `${o.x},${o.z}`);
    throw new Fail(`no ${what} at ${at.x},${at.z}${near.length ? ` (nearby: ${near.slice(0, 4).join('; ')})` : ''}`);
  }
  return i;
}

/** "no building with id" + a hint listing similar ids */
function noBuilding(L: PortLayout, id: string): string {
  const ids = L.buildings.map((b) => b.id);
  const similar = ids.filter((x) => x.includes(id) || id.includes(x)).slice(0, 5);
  return `no building with id "${id}"${similar.length ? ` (similar: ${similar.join(', ')})` : ` (${ids.length} buildings; list them with get_port)`}`;
}

const inRect = (r: Rect, x: number, z: number) => x >= r.x && z >= r.z && x < r.x + r.w && z < r.z + r.d;

/** First unused id of the form b1, b2, ... */
export function nextBuildingId(L: Pick<PortLayout, 'buildings'>): string {
  const used = new Set(L.buildings.map((b) => b.id));
  let n = 1;
  while (used.has(`b${n}`)) n++;
  return `b${n}`;
}

// ---------------- single op ----------------
function applyOne(L: PortLayout, op: PortOp, note: (m: string) => void): RawPort {
  if (typeof op !== 'object' || op === null || Array.isArray(op)) throw new Fail('op must be an object');
  switch (op.op) {
    case 'paint': {
      const targets = [op.rect, op.cells, op.line].filter((t) => t !== undefined).length;
      if (targets !== 1) throw new Fail('paint needs exactly one of rect, cells, line');
      let cells: [number, number][] = [];
      if (op.rect) {
        checkRect('rect', op.rect);
        const r = op.rect;
        for (let z = r.z; z < r.z + r.d; z++) for (let x = r.x; x < r.x + r.w; x++) cells.push([x, z]);
      } else if (op.cells) {
        if (!Array.isArray(op.cells) || !op.cells.every((c) => Array.isArray(c) && c.length === 2 && isInt(c[0]) && isInt(c[1]))) throw new Fail('cells must be an array of [x, z] integer pairs');
        cells = op.cells;
      } else if (op.line) {
        if (!isObj(op.line)) throw new Fail('line must be {x0, z0, x1, z1, width?}');
        cells = lineCells(op.line);
      }
      return editCells(L, cells, op);
    }
    case 'fill': {
      checkCell('fill start', op);
      const { x, z } = op;
      if (x < 0 || z < 0 || x >= L.width || z >= L.depth) throw new Fail(`fill start ${x},${z} is outside the grid`);
      const t = L.ground[z][x];
      const lv = L.levels[z][x];
      const seen = new Uint8Array(L.width * L.depth);
      const region: [number, number][] = [];
      const stack: [number, number][] = [[x, z]];
      seen[z * L.width + x] = 1;
      while (stack.length) {
        const [cx, cz] = stack.pop() as [number, number];
        region.push([cx, cz]);
        for (const [nx, nz] of [[cx + 1, cz], [cx - 1, cz], [cx, cz + 1], [cx, cz - 1]]) {
          if (nx < 0 || nz < 0 || nx >= L.width || nz >= L.depth || seen[nz * L.width + nx]) continue;
          if (L.ground[nz][nx] !== t || (op.sameLevel && L.levels[nz][nx] !== lv)) continue;
          seen[nz * L.width + nx] = 1;
          stack.push([nx, nz]);
        }
      }
      return editCells(L, region, op);
    }
    case 'addBuilding': {
      if (!isObj(op.building)) throw new Fail('building must be an object');
      const raw = toRaw(L);
      // convenience defaults for ops (the file format itself requires floors/roof/wall)
      const b: BuildingInput = { ...op.building };
      b.floors ??= 2;
      b.roof ??= 'gable';
      b.wall ??= 'plaster';
      raw.buildings.push({ ...b, id: b.id ?? nextBuildingId(L) });
      return raw;
    }
    case 'updateBuilding': {
      const raw = toRaw(L);
      const i = L.buildings.findIndex((b) => b.id === op.id);
      if (i < 0) throw new Fail(noBuilding(L, op.id));
      raw.buildings[i] = merge(raw.buildings[i], op.patch, 'building');
      const nid = raw.buildings[i].id;
      if (nid === undefined) throw new Fail('a building id cannot be cleared');
      // a renamed building keeps the props hung on it (their anchors follow the new id); moves and
      // resizes need nothing (anchors are relative), re-validation reports anchors that no longer fit
      if (nid !== op.id) {
        let n = 0;
        for (const pr of raw.props) for (const a of [pr.attach, ...(pr.span ?? [])]) if (a && 'building' in a && a.building === op.id) (a.building = nid), n++;
        if (n) note(`renamed building ${op.id} -> ${nid}: ${n} prop anchor(s) follow it`);
      }
      return raw;
    }
    case 'removeBuilding': {
      const raw = toRaw(L);
      const i = L.buildings.findIndex((b) => b.id === op.id);
      if (i < 0) throw new Fail(noBuilding(L, op.id));
      raw.buildings.splice(i, 1);
      cascade(raw, new Set([op.id]), note);
      return raw;
    }
    case 'addProp': {
      if (!isObj(op.prop)) throw new Fail('prop must be an object');
      const raw = toRaw(L);
      const pr = { ...op.prop };
      // wall / roof / span props are addressed by id: give them one
      if (pr.id === undefined && isPropType(pr.type) && isAnchoredProp({ type: pr.type, x: 0, z: 0 })) pr.id = nextPropId(L, pr.type);
      resolveAtAnchors(L, raw, pr, note);
      raw.props.push(pr);
      return raw;
    }
    case 'updateProp':
    case 'removeProp': {
      const i = op.id !== undefined ? findId(L.props, op.id, 'prop') : (checkCell('at', op.at), findPropAt(L, op.at));
      const raw = toRaw(L);
      if (op.op === 'removeProp') {
        const gone = raw.props[i].id;
        const cell = `${Math.floor(raw.props[i].x ?? -1)},${Math.floor(raw.props[i].z ?? -1)}`;
        raw.props.splice(i, 1);
        cascade(raw, new Set(), note, gone !== undefined ? new Set([gone]) : new Set(), new Set([cell]));
      } else {
        const prev = raw.props[i];
        const next = merge(prev, op.patch, 'prop');
        resolveAtAnchors(L, raw, next, note);
        // a renamed fortification keeps the props hung on its faces
        if (prev.id !== undefined && next.id !== undefined && next.id !== prev.id) {
          let n = 0;
          for (const pr of raw.props) for (const a of [pr.attach, ...(pr.span ?? [])]) if (a && 'prop' in a && a.prop === prev.id) (a.prop = next.id), n++;
          if (n) note(`renamed prop ${prev.id} -> ${next.id}: ${n} prop anchor(s) follow it`);
        }
        // a type change drops the parameters the new type does not declare (and gets its defaults)
        if (next.type !== prev.type && isPropType(next.type)) {
          const keep = new Set(['type', 'id', 'label', 'x', 'z', 'rot', 'attach', 'span', ...propInfo(next.type).params.map((q) => q.id)]);
          for (const k of Object.keys(next)) if (!keep.has(k) && !(isObj(op.patch) && k in op.patch)) delete next[k];
        }
        raw.props[i] = next;
        // spots bound to the prop by its cell follow a move
        if (next.x !== prev.x || next.z !== prev.z)
          for (const sp of raw.spots ?? []) if (sp.prop?.at && next.x !== undefined && next.z !== undefined && sp.prop.at[0] === Math.floor(prev.x ?? -1) && sp.prop.at[1] === Math.floor(prev.z ?? -1)) sp.prop.at = [Math.floor(next.x), Math.floor(next.z)];
      }
      return raw;
    }
    case 'addStairs': {
      if (!isObj(op.stairs)) throw new Fail('stairs must be an object');
      const raw = toRaw(L);
      (raw.stairs ??= []).push({ ...op.stairs });
      return raw;
    }
    case 'updateStairs':
    case 'removeStairs': {
      checkCell('at', op.at);
      const i = findAt(L.stairs, op.at, 'stairs');
      const raw = toRaw(L);
      const list = (raw.stairs ??= []);
      if (op.op === 'removeStairs') list.splice(i, 1);
      else list[i] = merge(list[i], op.patch, 'stairs');
      return raw;
    }
    case 'addNpc': {
      if (!isObj(op.npc)) throw new Fail('npc must be an object');
      const raw = toRaw(L);
      (raw.npcs ??= []).push({ ...op.npc, id: op.npc.id ?? nextNpcId(L) });
      return raw;
    }
    case 'updateNpc':
    case 'removeNpc': {
      let i: number;
      if (op.id !== undefined) i = findId(L.npcs, op.id, 'npc');
      else {
        checkCell('at', op.at);
        const at = op.at;
        // an NPC stands at (x + 0.5, z + 0.5): its cell is floor(x + 0.5)
        i = L.npcs.findIndex((n) => Math.floor(n.x + 0.5) === at.x && Math.floor(n.z + 0.5) === at.z);
        if (i < 0) findAt(L.npcs, at, 'npc'); // throws with nearby hints
      }
      const raw = toRaw(L);
      const list = (raw.npcs ??= []);
      if (op.op === 'removeNpc') list.splice(i, 1);
      else {
        list[i] = merge(list[i], op.patch, 'npc');
        if (list[i].id === undefined) throw new Fail('an npc id cannot be cleared');
      }
      return raw;
    }
    case 'addZone':
    case 'addPopulation':
    case 'addSpot': {
      const [key, item] = op.op === 'addZone' ? ['zones', op.zone] : op.op === 'addPopulation' ? ['population', op.population] : ['spots', op.spot];
      if (!isObj(item)) throw new Fail(`${op.op.slice(3).toLowerCase()} must be an object`);
      const raw = toRaw(L) as unknown as Record<string, unknown[] | undefined>;
      (raw[key] ??= []).push(JSON.parse(JSON.stringify(item)));
      return raw as unknown as RawPort;
    }
    case 'updateZone':
    case 'removeZone':
    case 'updatePopulation':
    case 'removePopulation':
    case 'updateSpot':
    case 'removeSpot': {
      const key = op.op.endsWith('Zone') ? 'zones' : op.op.endsWith('Population') ? 'population' : 'spots';
      const what = key === 'zones' ? 'zone' : key === 'population' ? 'population spawner' : 'spot';
      const list = (key === 'zones' ? L.zones : key === 'population' ? L.population : L.spots) as { id: string }[];
      const i = findId(list, op.id, what);
      const raw = toRaw(L) as unknown as Record<string, Record<string, unknown>[]>;
      if (op.op.startsWith('remove')) raw[key].splice(i, 1);
      else {
        raw[key][i] = merge(raw[key][i], (op as { patch: unknown }).patch, what);
        if (raw[key][i].id === undefined) throw new Fail(`a ${what} id cannot be cleared`);
      }
      return raw as unknown as RawPort;
    }
    case 'setSpawn': {
      if (typeof op.x !== 'number' || typeof op.z !== 'number') throw new Fail('setSpawn needs numeric x and z');
      return { ...toRaw(L), spawn: { x: op.x, z: op.z } };
    }
    case 'erase': {
      checkRect('rect', op.rect);
      const r = op.rect;
      const raw = toRaw(L);
      const gone = new Set<string>();
      raw.buildings = raw.buildings.filter((_, i) => {
        const b = L.buildings[i];
        const keep = b.x + b.w <= r.x || b.x >= r.x + r.w || b.z + b.d <= r.z || b.z >= r.z + r.d;
        if (!keep) gone.add(b.id);
        return keep;
      });
      // props with any occupied cell (or a free prop's centre, a span pole) in the rect; then the
      // props hung on erased buildings (reported)
      const hitRect = (q: PortLayout['props'][number]): boolean => {
        if (isAnchoredProp(q)) return (q.span ?? []).some((a) => 'x' in a && inRect(r, a.x, a.z));
        const f = propFootprint(q);
        if (!f) return inRect(r, Math.floor(q.x), Math.floor(q.z));
        return f.x < r.x + r.w && f.x + f.w > r.x && f.z < r.z + r.d && f.z + f.d > r.z;
      };
      const keepIdx = L.props.map((q) => !hitRect(q));
      const goneProps = new Set(L.props.filter((q, i) => !keepIdx[i] && q.id !== undefined).map((q) => q.id as string));
      const goneCells = new Set(L.props.filter((_q, i) => !keepIdx[i]).map((q) => `${Math.floor(q.x)},${Math.floor(q.z)}`));
      raw.props = raw.props.filter((_, i) => keepIdx[i]);
      raw.spots = (raw.spots ?? []).filter((sp) => sp.x === undefined || sp.z === undefined || !inRect(r, sp.x, sp.z));
      cascade(raw, gone, note, goneProps, goneCells);
      raw.npcs = (raw.npcs ?? []).filter((n) => !inRect(r, n.x, n.z));
      raw.stairs = (raw.stairs ?? []).filter((s) => !inRect(r, s.x, s.z));
      return raw;
    }
    case 'resize': {
      const { width, depth } = op;
      const dx = op.dx ?? 0;
      const dz = op.dz ?? 0;
      const g = op.ground ?? 'water';
      const lv = op.level ?? 0;
      if (!isInt(width) || !isInt(depth)) throw new Fail('width and depth must be integers');
      if (!isInt(dx) || !isInt(dz)) throw new Fail('dx and dz must be integers');
      checkGround(g);
      checkLevel('level', lv);
      const inNew = (x: number, z: number) => x >= 0 && z >= 0 && x < width && z < depth;
      const out: string[] = [];
      for (const b of L.buildings)
        if (!inNew(b.x + dx, b.z + dz) || !inNew(b.x + dx + b.w - 1, b.z + dz + b.d - 1)) out.push(`building ${b.id} would fall outside the new grid`);
      L.props.forEach((p, i) => {
        if (isAnchoredProp(p)) {
          for (const a of p.span ?? []) if ('x' in a && !inNew(a.x + dx, a.z + dz)) out.push(`props[${i}] (${p.type}) span pole at ${a.x},${a.z} would fall outside the new grid`);
          return;
        }
        const f = propFootprint(p) ?? { x: Math.floor(p.x), z: Math.floor(p.z), w: 1, d: 1 };
        if (!inNew(f.x + dx, f.z + dz) || !inNew(f.x + f.w - 1 + dx, f.z + f.d - 1 + dz)) out.push(`props[${i}] (${p.type} at ${p.x},${p.z}) would fall outside the new grid`);
      });
      L.stairs.forEach((s, i) => {
        if (!inNew(s.x + dx, s.z + dz)) out.push(`stairs[${i}] at ${s.x},${s.z} would fall outside the new grid`);
      });
      L.npcs.forEach((n, i) => {
        if (!inNew(n.x + dx, n.z + dz)) out.push(`npcs[${i}] at ${n.x},${n.z} would fall outside the new grid`);
      });
      if (!inNew(Math.floor(L.spawn.x + dx), Math.floor(L.spawn.z + dz))) out.push('the spawn point would fall outside the new grid (move it first with setSpawn)');
      if (out.length) throw new Fail(...out);
      if (width < 1 || depth < 1 || width > 4096 || depth > 4096) throw new Fail('width/depth out of range');
      const ground: CellType[][] = [];
      const levels: number[][] = [];
      for (let z = 0; z < depth; z++) {
        const gr: CellType[] = [];
        const lr: number[] = [];
        for (let x = 0; x < width; x++) {
          const ox = x - dx;
          const oz = z - dz;
          const inside = ox >= 0 && oz >= 0 && ox < L.width && oz < L.depth;
          gr.push(inside ? L.ground[oz][ox] : (g as CellType));
          lr.push(inside ? L.levels[oz][ox] : clampLevel(lv));
        }
        ground.push(gr);
        levels.push(lr);
      }
      const raw = withGrids(L, ground, levels, { width, depth });
      for (const b of raw.buildings) {
        b.x += dx;
        b.z += dz;
      }
      for (const p of raw.props) {
        // wall / roof / span props have no x, z of their own (their anchors move with the buildings)
        if (typeof p.x === 'number') p.x += dx;
        if (typeof p.z === 'number') p.z += dz;
      }
      for (const s of raw.stairs ?? []) {
        s.x += dx;
        s.z += dz;
      }
      for (const n of raw.npcs ?? []) {
        n.x += dx;
        n.z += dz;
        for (const st of n.routine ?? []) for (const c of st.path ?? []) [c[0], c[1]] = [c[0] + dx, c[1] + dz];
      }
      for (const zn of raw.zones ?? []) for (const r of zn.rects) [r.x, r.z] = [r.x + dx, r.z + dz];
      for (const sp of raw.spots ?? []) if (sp.x !== undefined && sp.z !== undefined) [sp.x, sp.z] = [sp.x + dx, sp.z + dz];
      for (const sp of raw.spots ?? []) if (sp.prop?.at) sp.prop.at = [sp.prop.at[0] + dx, sp.prop.at[1] + dz];
      for (const q of raw.population ?? []) for (const st of q.routineOverride ?? []) for (const c of st.path ?? []) [c[0], c[1]] = [c[0] + dx, c[1] + dz];
      for (const pr of raw.props) for (const a of pr.span ?? []) if ('x' in a) [a.x, a.z] = [a.x + dx, a.z + dz];
      raw.spawn = { x: L.spawn.x + dx, z: L.spawn.z + dz };
      return raw;
    }
    case 'setMeta': {
      const raw = toRaw(L);
      if (op.name !== undefined) raw.name = op.name;
      if (op.style !== undefined) raw.style = op.style;
      if (op.edges !== undefined) {
        if (!isObj(op.edges)) throw new Fail('edges must be an object');
        raw.edges = { ...L.edges, ...op.edges };
      }
      if (op.notes !== undefined) raw.notes = op.notes;
      if (op.elevationStep !== undefined) raw.elevationStep = op.elevationStep;
      return raw;
    }
    default:
      throw new Fail(`unknown op "${String((op as { op?: unknown }).op)}"`);
  }
}

/**
 * Applies ops in order. Immutable + atomic; throws OpError (with opIndex) on the first failure.
 * `notes` (optional) collects what ops did besides the obvious, one line each, prefixed with the op
 * index: props removed with the building they hung on (removeBuilding / erase), anchors renamed
 * with a building. Nothing is added when the batch fails.
 */
export function applyOps(layout: PortLayout, ops: readonly PortOp[], notes?: string[]): PortLayout {
  let L = layout;
  const got: string[] = [];
  ops.forEach((op, i) => {
    const name = isObj(op) && typeof op.op === 'string' ? op.op : undefined;
    try {
      L = validateLayout(applyOne(L, op, (m) => got.push(`op[${i}] ${name ?? '?'}: ${m}`)));
    } catch (e) {
      if (e instanceof Fail || e instanceof LayoutError) throw new OpError(i, e.problems, name);
      throw e;
    }
  });
  notes?.push(...got);
  return L;
}

/**
 * Removes from `raw` the props anchored (attach or either span end) on any building of `gone` or
 * any prop of `goneProps` (fortification pieces), and reports them.
 */
function cascade(raw: RawPort, gone: Set<string>, note: (m: string) => void, goneProps: Set<string> = new Set(), goneCells: Set<string> = new Set()): void {
  if (!gone.size && !goneProps.size && !goneCells.size) return;
  const hung = (rp: PropInput) => [rp.attach, ...(rp.span ?? [])].some((a) => a !== undefined && (('building' in a && gone.has(a.building)) || ('prop' in a && goneProps.has(a.prop))));
  const removed = raw.props.filter(hung).map((rp) => `${rp.id ?? '(no id)'} (${rp.type})`);
  if (removed.length) {
    raw.props = raw.props.filter((rp) => !hung(rp));
    note(`also removed ${removed.length} prop(s) hung on ${[...gone, ...goneProps].join(', ')}: ${removed.join(', ')}`);
  }
  // spots bound to a removed building or prop go with it (a routine still naming one then fails validation, naming it)
  const bound = (sp: Spot) => (sp.building !== undefined && gone.has(sp.building.id)) || (sp.prop?.id !== undefined && goneProps.has(sp.prop.id)) || (sp.prop?.at !== undefined && goneCells.has(`${sp.prop.at[0]},${sp.prop.at[1]}`));
  const goneSpots = (raw.spots ?? []).filter(bound).map((sp) => sp.id);
  if (goneSpots.length) {
    raw.spots = (raw.spots ?? []).filter((sp) => !bound(sp));
    note(`also removed ${goneSpots.length} spot(s) bound to it: ${goneSpots.join(', ')}`);
  }
}

/**
 * Convenience for ops: an anchor given as {at: [x, z], side, t, h} (instead of building / prop)
 * means "the prop standing on cell x, z" — a fortification piece with faces. It becomes
 * {prop: <its id>, …}; a piece without an id gets one (<type>-N) and the note says so, so ids
 * appear in a file only where something hangs on the piece (no migration of existing ports).
 */
function resolveAtAnchors(L: PortLayout, raw: RawPort, pr: PropInput, note: (m: string) => void): void {
  const fix = (a: unknown): unknown => {
    if (!isObj(a) || a.at === undefined) return a;
    const at = a.at;
    if (!Array.isArray(at) || at.length !== 2 || !isInt(at[0]) || !isInt(at[1])) throw new Fail('an anchor\'s at must be [x, z] (the cell of the wall / gate / tower piece to hang on)');
    if (a.building !== undefined || a.prop !== undefined) throw new Fail('an anchor gives one of building, prop or at');
    const j = occupancy(L)(at[0], at[1]).prop;
    if (j === undefined) throw new Fail(`anchor at ${at[0]},${at[1]}: no prop stands there to hang on`);
    const target = raw.props[j];
    if (!isPropType(target.type) || !propInfo(target.type).faces) throw new Fail(`anchor at ${at[0]},${at[1]}: the ${target.type} there has no faces to hang on (wall, gate and tower pieces do)`);
    if (target.id === undefined) {
      const used = new Set(raw.props.map((q) => q.id));
      let n = 1;
      while (used.has(`${target.type}-${n}`)) n++;
      target.id = `${target.type}-${n}`;
      note(`gave the ${target.type} at ${at[0]},${at[1]} the id ${target.id} (anchors address it by id)`);
    }
    const { at: _at, ...rest } = a;
    return { prop: target.id, ...rest };
  };
  if (pr.attach !== undefined) pr.attach = fix(pr.attach) as PropInput['attach'];
  if (Array.isArray(pr.span)) pr.span = pr.span.map(fix) as PropInput['span'];
}

/** First unused prop id of the form <type>-1, <type>-2, ... */
export function nextPropId(L: Pick<PortLayout, 'props'>, type: string): string {
  const used = new Set(L.props.map((p) => p.id));
  let n = 1;
  while (used.has(`${type}-${n}`)) n++;
  return `${type}-${n}`;
}

/** Index of the prop occupying a cell: a cell / rect prop covering it, or a free prop whose centre is in it (wall / roof / span props are addressed by id). */
function findPropAt(L: PortLayout, at: Cell): number {
  const occ = occupancy(L)(at.x, at.z);
  if (occ.prop !== undefined) return occ.prop;
  const anchored = L.props.filter((q) => isAnchoredProp(q) && q.x === at.x && q.z === at.z).map((q) => q.id ?? q.type);
  if (anchored.length) throw new Fail(`no cell prop at ${at.x},${at.z}; wall / roof / span props there (${anchored.join(', ')}) are addressed by {id}`);
  return findAt(L.props, at, 'prop', true);
}

/** A fresh, valid port: uniform ground/level, no objects, spawn in the centre cell. */
export function createPort(opts: { name: string; width: number; depth: number; ground?: CellType; level?: number; style?: StyleId }): PortLayout {
  const ground = opts.ground ?? 'grass';
  const level = opts.level ?? 2;
  if (ground === 'water') throw new LayoutError(['createPort: ground must be land (the spawn needs a land cell)']);
  if (!isInt(level) || level < 0 || level > MAX_LEVEL) throw new LayoutError([`createPort: level must be an integer 0..${MAX_LEVEL}`]);
  const ch = CHAR_OF.get(ground) ?? '?';
  const legend: Record<string, CellType> = {};
  for (const g of GROUND_TYPES) legend[g.char] = g.id;
  const w = opts.width;
  const d = opts.depth;
  const rows = (c: string) => (isInt(w) && isInt(d) && w > 0 && d > 0 && w <= 4096 && d <= 4096 ? Array.from({ length: d }, () => c.repeat(w)) : []);
  const raw: RawPort = {
    format: 2,
    name: opts.name,
    style: opts.style ?? 'iberian',
    width: w,
    depth: d,
    legend,
    ground: rows(ch),
    elevation: rows(LEVEL_CHARS[level]),
    stairs: [],
    buildings: [],
    props: [],
    npcs: [],
    spawn: { x: Math.floor(w / 2) + 0.5, z: Math.floor(d / 2) + 0.5 },
  };
  return validateLayout(raw);
}
