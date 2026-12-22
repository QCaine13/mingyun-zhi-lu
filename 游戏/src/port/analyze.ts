// Non-fatal findings about a (valid) layout: walk reachability, door heights, town density and
// camera visibility, stats. Plain-node importable (no three.js / DOM): used by the designer UI,
// the MCP tools and the tests.
import { NPC_BUDGETS, doorCell, isFunctionalKind, propFootprint, type Building, type CellType, type Npc, type Period, type PortLayout, type Zone } from './layout.ts';
import { occupancy } from './ops.ts';
import { GROUND_TYPES, PERIODS, blocksCells, propOccluderHeight } from './styles.ts';
import { HERO_RADIUS, preciseReach } from './walk.ts';
import { buildingModel, modelCellTop, type BuildingModel } from './heights.ts';

/** Max height change one ground probe may see per movement substep (STEP_LIMIT in src/port/walk.ts). */
export const STEP_LIMIT = 0.3;

/**
 * Tallest stairs the character can climb along their rise. Movement (src/port/walk.ts) is
 * frame-rate independent and compares each ground probe with itself over short substeps, so every
 * staircase the validator accepts (height <= 1.0 over one cell) is climbable. Kept for tools that
 * print the limit; it equals the validator's maximum stairs height.
 */
export function maxStairsHeight(_rise?: string): number {
  return 1;
}

// ---------------- camera + density targets ----------------
/** Gameplay camera pitch below the horizontal (mirrors CAMERA_PITCH_DEG in src/render/camera.ts). */
export const CAMERA_PITCH_DEG = 38;
/** An obstacle h world units above a point hides it when it lies within h * HIDE_PER_UNIT cells on the camera side. */
export const HIDE_PER_UNIT = 1 / Math.tan((CAMERA_PITCH_DEG * Math.PI) / 180);
/** Character sprite height in world units (32 px frames / 16 texels per unit). */
export const HERO_HEIGHT = 2;
/** Camera yaws in degrees: 0 = camera south of the hero looking north, 90 = east of it looking west, 180 = north, 270 = west. */
export const YAWS = [0, 90, 180, 270] as const;
export type Yaw = (typeof YAWS)[number];
/** Unit step (dx, dz) from a cell toward the camera for each yaw (camera at target + (sin yaw, cos yaw)). */
const TOWARD_CAMERA: Record<Yaw, [number, number]> = { 0: [0, 1], 90: [1, 0], 180: [0, -1], 270: [-1, 0] };

/** Layout targets: analyzeLayout warns when one is missed. Quoted by the design guide and list_registries. */
export const DENSITY_TARGETS = {
  /** building footprint cells / land cells over the whole map */
  coverageMax: 0.25,
  /** side of the sliding density window, in cells */
  windowSize: 16,
  /** footprint / land inside the worst window (windows with less than half land are ignored) */
  windowCoverageMax: 0.4,
  /** reachable walkable cells hidden at yaw 0 / all reachable walkable cells */
  hiddenYaw0Max: 0.25,
  /** open cells in front of a functional door, counted outward from (and including) the door cell */
  forecourtMin: 4,
  /** open corridor width at a functional door cell */
  corridorMin: 4,
  /** guide-only: main east-west streets and lanes */
  mainStreetMin: 5,
  laneMin: 3,
} as const;

// ---------------- height model ----------------
// Building heights come from src/port/heights.ts: one table of the style kits' numbers and a solid
// model of every building in the style that actually draws it (the building's own `style`, else the
// port's, kits falling back to iberian). tests/heights-drift.test.ts checks it against the built
// geometry of every ready style.
export interface BuildingHeights {
  /** ground the building stands on: the highest elevation under its footprint */
  base: number;
  /** wall top = base + floors * floorHeight */
  eave: number;
  /** highest solid point over the footprint (ridge, parapet/merlons, dome, crown, bell tower...; thin finials and flagstaffs excluded) */
  top: number;
}

function heightsCtx(L: PortLayout, b: Building): BuildingModel {
  let base = -Infinity;
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) base = Math.max(base, L.ground[z]?.[x] === 'water' ? 0 : (L.elevation[z]?.[x] ?? 0));
  return buildingModel(b, L.style, base);
}

/**
 * Solid top height of one footprint cell (world units): the highest solid piece of the building
 * inside the cell's column, as built by the style kit (see src/port/heights.ts).
 */
export function buildingCellTop(L: PortLayout, b: Building, x: number, z: number, ctx = heightsCtx(L, b)): number {
  return modelCellTop(ctx, x, z);
}

/** Base, wall top and solid top of a building (see buildingCellTop). */
export function buildingTopHeight(L: PortLayout, b: Building): BuildingHeights {
  const ctx = heightsCtx(L, b);
  let top = ctx.base;
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) top = Math.max(top, buildingCellTop(L, b, x, z, ctx));
  return { base: ctx.base, eave: ctx.eave, top };
}

/**
 * Occluder height per cell (index z * width + x): building cells their roof top, every cell of a
 * cell / rect prop with an `occluderHeight` trait (propOccluderHeight, per port style) ground + that
 * height (wall / roof / span props occupy no cell and are not occluders), other land its
 * ground elevation (terrain occludes too), water 0 (the water plane). `owner` = building index
 * covering the cell, -(2 + i) for props[i], -1 otherwise (terrain).
 */
export function occluderField(L: PortLayout): { top: Float64Array; owner: Int32Array } {
  const W = L.width;
  const top = new Float64Array(W * L.depth);
  const owner = new Int32Array(W * L.depth).fill(-1);
  for (let z = 0; z < L.depth; z++) for (let x = 0; x < W; x++) top[z * W + x] = L.ground[z][x] === 'water' ? 0 : L.elevation[z][x];
  L.props.forEach((p, i) => {
    const h = propOccluderHeight(p.type, L.style);
    const f = h === null ? null : propFootprint(p);
    if (h === null || !f) return;
    for (let z = f.z; z < f.z + f.d; z++)
      for (let x = f.x; x < f.x + f.w; x++) {
        if (x < 0 || z < 0 || x >= W || z >= L.depth) continue;
        const k = z * W + x;
        top[k] = L.elevation[z][x] + h;
        owner[k] = -2 - i;
      }
  });
  L.buildings.forEach((b, i) => {
    const ctx = heightsCtx(L, b);
    for (let z = b.z; z < b.z + b.d; z++)
      for (let x = b.x; x < b.x + b.w; x++) {
        if (x < 0 || z < 0 || x >= W || z >= L.depth) continue;
        const k = z * W + x;
        top[k] = buildingCellTop(L, b, x, z, ctx);
        owner[k] = i;
      }
  });
  return { top, owner };
}

export interface HiddenMap {
  yaw: Yaw;
  /** 1 = the probe point of this walkable cell is hidden from the camera */
  hidden: Uint8Array;
  /** what hides it: building index, -(2 + i) for props[i], -1 terrain; only meaningful where hidden */
  by: Int32Array;
}

/**
 * Which walkable cells the gameplay camera cannot see at a yaw. Rule: the point `eye` units above
 * the cell's ground (at the cell centre) is hidden when some cell on the camera side, at horizontal
 * distance s (from the point to the near edge of that cell, i.e. k - 0.5 for the k-th cell), rises
 * more than s * tan(pitch) above the point: an obstacle h above hides up to h * 1.28 cells. The
 * camera is treated as infinitely far (narrow-FOV perspective, the pitch varies only ~±12° on screen)
 * and only the straight line of cells toward the camera is tested. Trees and small props are ignored.
 */
export function hiddenMap(L: PortLayout, yaw: Yaw, eye = 0, field = occluderField(L), walkable = walkGraph(L).walkable): HiddenMap {
  const W = L.width;
  const D = L.depth;
  const [dx, dz] = TOWARD_CAMERA[yaw];
  const hidden = new Uint8Array(W * D);
  const by = new Int32Array(W * D).fill(-1);
  let maxTop = 0;
  for (const t of field.top) maxTop = Math.max(maxTop, t);
  const tan = 1 / HIDE_PER_UNIT;
  for (let z = 0; z < D; z++)
    for (let x = 0; x < W; x++) {
      const k0 = z * W + x;
      if (!walkable[k0]) continue;
      const h0 = L.elevation[z][x] + eye;
      for (let k = 1; ; k++) {
        const s = k - 0.5;
        if (s * tan > maxTop - h0) break;
        const ox = x + dx * k;
        const oz = z + dz * k;
        if (ox < 0 || oz < 0 || ox >= W || oz >= D) break;
        const ko = oz * W + ox;
        if (field.top[ko] - h0 > s * tan) {
          hidden[k0] = 1;
          by[k0] = field.owner[ko];
          break;
        }
      }
    }
  return { yaw, hidden, by };
}

// ---------------- coverage ----------------
export interface CoverageWindow {
  x: number;
  z: number;
  w: number;
  d: number;
  coverage: number;
  footprint: number;
  land: number;
}

/** Prefix sums of footprint cells and land cells, for O(1) rectangle coverage. */
function coverageSums(L: PortLayout) {
  const W = L.width;
  const D = L.depth;
  const fp = new Uint8Array(W * D);
  for (const b of L.buildings) for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) if (x >= 0 && z >= 0 && x < W && z < D) fp[z * W + x] = 1;
  const S = (W + 1) * (D + 1);
  const sf = new Int32Array(S);
  const sl = new Int32Array(S);
  for (let z = 0; z < D; z++)
    for (let x = 0; x < W; x++) {
      const i = (z + 1) * (W + 1) + x + 1;
      const land = L.ground[z][x] !== 'water' ? 1 : 0;
      sf[i] = fp[z * W + x] + sf[i - 1] + sf[i - W - 1] - sf[i - W - 2];
      sl[i] = land + sl[i - 1] + sl[i - W - 1] - sl[i - W - 2];
    }
  const rect = (arr: Int32Array, x0: number, z0: number, x1: number, z1: number) =>
    arr[z1 * (W + 1) + x1] - arr[z0 * (W + 1) + x1] - arr[z1 * (W + 1) + x0] + arr[z0 * (W + 1) + x0];
  return { fp, footprint: (x0: number, z0: number, x1: number, z1: number) => rect(sf, x0, z0, x1, z1), land: (x0: number, z0: number, x1: number, z1: number) => rect(sl, x0, z0, x1, z1) };
}

/** Overall coverage and the densest window (DENSITY_TARGETS.windowSize, clipped to the map; windows under half land are skipped). */
export function coverageReport(L: PortLayout): { footprint: number; land: number; coverage: number; worst: CoverageWindow | null } {
  const S = coverageSums(L);
  const W = L.width;
  const D = L.depth;
  const footprint = S.footprint(0, 0, W, D);
  const land = S.land(0, 0, W, D);
  const ww = Math.min(DENSITY_TARGETS.windowSize, W);
  const wd = Math.min(DENSITY_TARGETS.windowSize, D);
  let worst: CoverageWindow | null = null;
  for (let z = 0; z + wd <= D; z++)
    for (let x = 0; x + ww <= W; x++) {
      const l = S.land(x, z, x + ww, z + wd);
      if (l * 2 < ww * wd) continue;
      const f = S.footprint(x, z, x + ww, z + wd);
      const c = f / l;
      if (!worst || c > worst.coverage + 1e-12) worst = { x, z, w: ww, d: wd, coverage: c, footprint: f, land: l };
    }
  return { footprint, land, coverage: land ? footprint / land : 0, worst };
}

/** Per-cell coverage of the window centred on the cell (clipped to the map), for overlays. */
export function coverageField(L: PortLayout): Float64Array {
  const S = coverageSums(L);
  const W = L.width;
  const D = L.depth;
  const h = DENSITY_TARGETS.windowSize / 2;
  const out = new Float64Array(W * D);
  for (let z = 0; z < D; z++)
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - h);
      const z0 = Math.max(0, z - h);
      const x1 = Math.min(W, x + h);
      const z1 = Math.min(D, z + h);
      const l = S.land(x0, z0, x1, z1);
      out[z * W + x] = l ? S.footprint(x0, z0, x1, z1) / l : 0;
    }
  return out;
}

export interface DenseWindow extends CoverageWindow {
  /** ids of the buildings whose footprint touches the window */
  buildings: string[];
}

/** Eligible windows (DENSITY_TARGETS.windowSize, clipped to the map; at least half land), with coverage. */
function eligibleWindows(L: PortLayout, S = coverageSums(L)): CoverageWindow[] {
  const W = L.width;
  const D = L.depth;
  const ww = Math.min(DENSITY_TARGETS.windowSize, W);
  const wd = Math.min(DENSITY_TARGETS.windowSize, D);
  const out: CoverageWindow[] = [];
  for (let z = 0; z + wd <= D; z++)
    for (let x = 0; x + ww <= W; x++) {
      const land = S.land(x, z, x + ww, z + wd);
      if (land * 2 < ww * wd) continue;
      const footprint = S.footprint(x, z, x + ww, z + wd);
      out.push({ x, z, w: ww, d: wd, coverage: footprint / land, footprint, land });
    }
  return out;
}

/** The `n` densest windows that do not overlap each other (greedy, densest first; ties north-west first). */
export function denseWindows(L: PortLayout, n = 5): DenseWindow[] {
  const all = eligibleWindows(L).sort((a, b) => b.coverage - a.coverage || a.z - b.z || a.x - b.x);
  const out: DenseWindow[] = [];
  const overlaps = (a: CoverageWindow, b: CoverageWindow) => a.x < b.x + b.w && b.x < a.x + a.w && a.z < b.z + b.d && b.z < a.z + a.d;
  for (const w of all) {
    if (out.length >= n || w.footprint === 0) break;
    if (out.some((o) => overlaps(o, w))) continue;
    const buildings = L.buildings.filter((b) => b.x < w.x + w.w && b.x + b.w > w.x && b.z < w.z + w.d && b.z + b.d > w.z).map((b) => b.id);
    out.push({ ...w, buildings });
  }
  return out;
}

/** Footprint cells a window can still take before it exceeds DENSITY_TARGETS.windowCoverageMax (negative = already over). */
const windowRoom = (w: CoverageWindow) => Math.floor(DENSITY_TARGETS.windowCoverageMax * w.land + 1e-9) - w.footprint;

export interface Headroom {
  rect: { x: number; z: number; w: number; d: number };
  /** land cells in the rect without a building footprint */
  freeCells: number;
  /**
   * more footprint cells that can be added anywhere in the rect without any eligible window that
   * overlaps it exceeding the window cap (conservative: assumes they all land in the tightest
   * window), capped by freeCells; 0 when a window is already over
   */
  room: number;
  /** the overlapping window with the least room (null if no eligible window overlaps the rect) */
  limitingWindow: (CoverageWindow & { room: number }) | null;
  /** room left under the overall coverage target for the whole map (informational) */
  overallRoom: number;
}

/** Room under the 16x16 window cap for a rectangle (clipped to the map). */
export function densityHeadroom(L: PortLayout, rect: { x: number; z: number; w: number; d: number }): Headroom {
  const S = coverageSums(L);
  const x0 = Math.max(0, rect.x);
  const z0 = Math.max(0, rect.z);
  const x1 = Math.min(L.width, rect.x + rect.w);
  const z1 = Math.min(L.depth, rect.z + rect.d);
  const r = { x: x0, z: z0, w: Math.max(0, x1 - x0), d: Math.max(0, z1 - z0) };
  const freeCells = r.w && r.d ? S.land(x0, z0, x1, z1) - S.footprint(x0, z0, x1, z1) : 0;
  let limiting: Headroom['limitingWindow'] = null;
  for (const w of eligibleWindows(L, S)) {
    if (!(w.x < x1 && w.x + w.w > x0 && w.z < z1 && w.z + w.d > z0)) continue;
    const room = windowRoom(w);
    if (!limiting || room < limiting.room) limiting = { ...w, room };
  }
  const overallRoom = Math.floor(DENSITY_TARGETS.coverageMax * S.land(0, 0, L.width, L.depth) + 1e-9) - S.footprint(0, 0, L.width, L.depth);
  return { rect: r, freeCells, room: Math.max(0, Math.min(freeCells, limiting ? limiting.room : freeCells)), limitingWindow: limiting, overallRoom };
}

/** Headroom of every `block` x `block` tile of the map (row-major), for a coarse overview. */
export function headroomGrid(L: PortLayout, block = DENSITY_TARGETS.windowSize): Headroom[] {
  const out: Headroom[] = [];
  for (let z = 0; z < L.depth; z += block) for (let x = 0; x < L.width; x += block) out.push(densityHeadroom(L, { x, z, w: block, d: block }));
  return out;
}

/** Per cell: the least room of the eligible windows containing it (Infinity if none contains it). */
export function headroomField(L: PortLayout): Float64Array {
  const W = L.width;
  const out = new Float64Array(W * L.depth).fill(Infinity);
  for (const w of eligibleWindows(L)) {
    const room = windowRoom(w);
    for (let z = w.z; z < w.z + w.d; z++) for (let x = w.x; x < w.x + w.w; x++) if (room < out[z * W + x]) out[z * W + x] = room;
  }
  return out;
}

// ---------------- non-functional doors ----------------
export interface DoorProblem {
  id: string;
  kind: string;
  /** door cell */
  x: number;
  z: number;
  inGrid: boolean;
  /** building origin (for off-grid door cells) */
  bx: number;
  bz: number;
  why: string;
}

/**
 * Door cells of NON-functional buildings that cannot be used: off the grid, water, inside another
 * building, holding a blocking prop, or more than STEP_LIMIT above/below the building base (the
 * same height rule as functional doors). Functional buildings are validated more strictly elsewhere.
 */
export function otherDoorProblems(L: PortLayout, edge = walkGraph(L).edge): DoorProblem[] {
  const W = L.width;
  const occ = occupancy(L);
  const out: DoorProblem[] = [];
  for (const b of L.buildings) {
    if (isFunctionalKind(b.kind)) continue;
    const dc = doorCell(b);
    const inGrid = dc.x >= 0 && dc.z >= 0 && dc.x < W && dc.z < L.depth;
    let why: string | null = null;
    if (!inGrid) why = 'is off the grid';
    else if (L.ground[dc.z][dc.x] === 'water') why = 'is water';
    else {
      const o = occ(dc.x, dc.z);
      if (o.building !== undefined) why = `is inside building ${o.building}`;
      else if (o.prop !== undefined && blocksCells(L.props[o.prop].type)) why = `is blocked by a prop (${L.props[o.prop].type})`;
      else {
        let base = -Infinity;
        for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) base = Math.max(base, L.elevation[z][x]);
        const dir = b.door === 'east' ? 1 : b.door === 'west' ? 0 : b.door === 'south' ? 3 : 2;
        const [lo, hi] = edge(dc.x, dc.z, dir as 0 | 1 | 2 | 3);
        const gap = Math.max(0, lo - base, base - hi);
        if (gap > STEP_LIMIT) why = `is ${(lo > base ? lo - base : base - hi).toFixed(2)} ${lo > base ? 'above' : 'below'} the building base`;
      }
    }
    if (why) out.push({ id: b.id, kind: b.kind, x: dc.x, z: dc.z, inGrid, bx: b.x, bz: b.z, why });
  }
  return out;
}

// ---------------- zones + population (format 3) ----------------
export interface ZoneSummary {
  id: string;
  label: string;
  /** first rect origin (for click-to-focus) */
  x: number;
  z: number;
  cells: number;
  walkable: number;
  reachable: number;
  /** building footprint cells / land cells inside the zone (reported only; no zone density rule yet) */
  coverage: number;
}

/** Cells of a zone (union of its rects, clipped to the grid), as z * width + x. */
export function zoneCells(L: PortLayout, zn: Zone): number[] {
  const set = new Set<number>();
  for (const r of zn.rects)
    for (let z = Math.max(0, r.z); z < Math.min(L.depth, r.z + r.d); z++) for (let x = Math.max(0, r.x); x < Math.min(L.width, r.x + r.w); x++) set.add(z * L.width + x);
  return [...set].sort((a, b) => a - b);
}

export function zoneSummary(L: PortLayout, zn: Zone, walkable = walkGraph(L).walkable, reached?: Uint8Array): ZoneSummary {
  const cells = zoneCells(L, zn);
  const occ = occupancy(L);
  let w = 0;
  let r = 0;
  let land = 0;
  let fp = 0;
  for (const k of cells) {
    const x = k % L.width;
    const z = (k - x) / L.width;
    if (walkable[k]) w++;
    if (reached?.[k]) r++;
    if (L.ground[z][x] !== 'water') {
      land++;
      if (occ(x, z).building !== undefined) fp++;
    }
  }
  return { id: zn.id, label: zn.label, x: zn.rects[0]?.x ?? 0, z: zn.rects[0]?.z ?? 0, cells: cells.length, walkable: w, reachable: reached ? r : w, coverage: land ? fp / land : 0 };
}

export interface PopulationSummary {
  /** spawner headcounts + fixed NPCs present, per period */
  byPeriod: Record<Period, number>;
  /** spawner headcounts per zone and period */
  byZone: Record<string, Record<Period, number>>;
  spawners: number;
  fixed: number;
}

/** Is a fixed NPC present in a period? (absent when its step for the period, or its '*' step, is `absent`) */
export function npcPresent(n: Npc, period: Period): boolean {
  if (!n.routine) return true;
  const step = n.routine.find((s) => s.when === period) ?? n.routine.find((s) => s.when === '*');
  return step?.do !== 'absent';
}

export function populationSummary(L: PortLayout): PopulationSummary {
  const zero = () => Object.fromEntries(PERIODS.map((q) => [q.id, 0])) as Record<Period, number>;
  const byPeriod = zero();
  const byZone: Record<string, Record<Period, number>> = {};
  for (const q of L.population)
    for (const per of PERIODS) {
      byPeriod[per.id] += q.count[per.id];
      (byZone[q.zone] ??= zero())[per.id] += q.count[per.id];
    }
  for (const n of L.npcs) for (const per of PERIODS) if (npcPresent(n, per.id)) byPeriod[per.id]++;
  return { byPeriod, byZone, spawners: L.population.length, fixed: L.npcs.length };
}

// ---------------- stairs entry ----------------
export interface StairsProblem {
  x: number;
  z: number;
  rise: string;
  why: string;
}

/**
 * Stairs whose low or high end cell (the cells in line with the rise) does not connect: off the
 * grid, water, a building, a blocking prop, or a height that does not meet that end of the ramp
 * within STEP_LIMIT. Side entry meets a ledge in real movement, so such a stair is useless even
 * where the cell graph still connects it sideways.
 */
export function stairsEntryProblems(L: PortLayout, g = walkGraph(L)): StairsProblem[] {
  const W = L.width;
  const occ = occupancy(L);
  const RISE: Record<string, 0 | 1 | 2 | 3> = { '+x': 0, '-x': 1, '+z': 2, '-z': 3 };
  const out: StairsProblem[] = [];
  for (const st of L.stairs) {
    const up = RISE[st.rise];
    const why: string[] = [];
    for (const [d, end] of [[(up ^ 1) as 0 | 1 | 2 | 3, 'low'], [up, 'high']] as const) {
      if (g.connected(st.x, st.z, d)) continue;
      const nx = st.x + DIRS[d][0];
      const nz = st.z + DIRS[d][1];
      let r: string;
      if (nx < 0 || nz < 0 || nx >= W || nz >= L.depth) r = 'is off the grid';
      else if (L.ground[nz][nx] === 'water') r = 'is water';
      else {
        const o = occ(nx, nz);
        if (o.building !== undefined) r = `is inside building ${o.building}`;
        else if (o.prop !== undefined && !g.walkable[nz * W + nx]) r = `is blocked by a prop (${L.props[o.prop].type})`;
        else {
          const target = end === 'low' ? L.elevation[st.z][st.x] : L.elevation[st.z][st.x] + st.height;
          const [lo, hi] = g.edge(nx, nz, (d ^ 1) as 0 | 1 | 2 | 3);
          const h = target < lo ? lo : hi;
          r = `is ${Math.abs(h - target).toFixed(2)} ${h > target ? 'above' : 'below'} the ${end} end of the ramp`;
        }
      }
      why.push(`${end} end ${nx},${nz} ${r}`);
    }
    if (why.length) out.push({ x: st.x, z: st.z, rise: st.rise, why: why.join('; ') });
  }
  return out;
}

// ---------------- precise (real-movement) reachability ----------------
export interface PreciseReport {
  findings: Finding[];
  /** cells the cell-level graph calls reachable that real movement does not reach */
  graphOnlyCells: number;
  graphOnlyRegions: UnreachableRegion[];
  /** functional door cells / npc cells / stairs cells real movement does not reach */
  doors: { id: string; x: number; z: number }[];
  npcs: { index: number; x: number; z: number }[];
  stairs: { x: number; z: number; rise: string }[];
  /** sub-positions visited and wall time (ms) */
  positions: number;
  ms: number;
}

/**
 * Compares the analyzer's cell graph with the game's own movement (preciseReach in walk.ts).
 * Too slow to run on every edit (~140 ms on a 128x96 port); validate_port and port:check run it.
 * Hard findings: functional door cells, NPC cells and stairs cells real movement cannot reach.
 */
export function preciseFindings(L: PortLayout): PreciseReport {
  const t0 = performance.now();
  const W = L.width;
  const g = walkGraph(L);
  const graph = g.reach(Math.floor(L.spawn.x), Math.floor(L.spawn.z));
  const pr = preciseReach(L);
  const real = pr.cells;
  const findings: Finding[] = [];
  // graph-only cells grouped into 4-connected regions
  const only = new Uint8Array(graph.length);
  let graphOnlyCells = 0;
  for (let k = 0; k < graph.length; k++)
    if (graph[k] && !real[k]) {
      only[k] = 1;
      graphOnlyCells++;
    }
  const regions: UnreachableRegion[] = [];
  const seen = new Uint8Array(graph.length);
  for (let k0 = 0; k0 < only.length; k0++) {
    if (!only[k0] || seen[k0]) continue;
    seen[k0] = 1;
    const q = [k0];
    let [x0, z0, x1, z1] = [Infinity, Infinity, -1, -1];
    for (let h = 0; h < q.length; h++) {
      const x = q[h] % W;
      const z = (q[h] - x) / W;
      [x0, z0, x1, z1] = [Math.min(x0, x), Math.min(z0, z), Math.max(x1, x), Math.max(z1, z)];
      for (const [dx, dz] of DIRS) {
        const nx = x + dx;
        const nz = z + dz;
        const k = nz * W + nx;
        if (nx < 0 || nz < 0 || nx >= W || nz >= L.depth || !only[k] || seen[k]) continue;
        seen[k] = 1;
        q.push(k);
      }
    }
    regions.push({ cells: q.length, x: k0 % W, z: Math.floor(k0 / W), box: { x: x0, z: z0, w: x1 - x0 + 1, d: z1 - z0 + 1 } });
  }
  regions.sort((a, b) => b.cells - a.cells || a.z - b.z || a.x - b.x);
  if (graphOnlyCells)
    findings.push({
      key: 'precise-unreachable-cells',
      text: `${graphOnlyCells} cell(s) the cell-level analysis calls reachable cannot be reached by real movement (body radius ${HERO_RADIUS}): ${listOf(regions.map((r) => `${r.cells} at ${r.x},${r.z} (box ${r.box.x},${r.box.z} ${r.box.w}x${r.box.d})`), 4)}`,
    });
  const doors: PreciseReport['doors'] = [];
  for (const b of L.buildings) {
    if (!isFunctionalKind(b.kind)) continue;
    const dc = doorCell(b);
    if (dc.x < 0 || dc.z < 0 || dc.x >= W || dc.z >= L.depth || real[dc.z * W + dc.x]) continue;
    doors.push({ id: b.id, x: dc.x, z: dc.z });
    findings.push({ key: 'precise-door', text: `building ${b.id} (${b.kind}): door cell ${dc.x},${dc.z} cannot be reached by real movement from the spawn` });
  }
  const npcs: PreciseReport['npcs'] = [];
  L.npcs.forEach((n, i) => {
    if (real[n.z * W + n.x]) return;
    npcs.push({ index: i, x: n.x, z: n.z });
    findings.push({ key: 'precise-npc', text: `npcs[${i}] at ${n.x},${n.z} cannot be reached by real movement from the spawn` });
  });
  const stairs: PreciseReport['stairs'] = [];
  for (const st of L.stairs) {
    if (real[st.z * W + st.x]) continue;
    stairs.push({ x: st.x, z: st.z, rise: st.rise });
  }
  if (stairs.length)
    findings.push({ key: 'precise-stairs', text: `${stairs.length} stairs cell(s) cannot be reached by real movement: ${listOf(stairs.map((st) => `at ${st.x},${st.z} (rise ${st.rise})`))}` });
  return { findings, graphOnlyCells, graphOnlyRegions: regions.slice(0, 20), doors, npcs, stairs, positions: pr.positions, ms: performance.now() - t0 };
}

// ---------------- streets ----------------
const DOOR_DIR: Record<string, [number, number]> = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };

/** A prop bounds a street corridor when it is a blocking cell / rect prop with an occluder height (walls, towers; small props do not narrow a street). */
export const boundsCorridor = (type: string, style: string): boolean => blocksCells(type) && propOccluderHeight(type, style) !== null;

/** Cells that bound a street: water, building footprints and corridor-bounding props (see boundsCorridor). */
function streetOpen(L: PortLayout): Uint8Array {
  const W = L.width;
  const open = new Uint8Array(W * L.depth);
  for (let z = 0; z < L.depth; z++) for (let x = 0; x < W; x++) open[z * W + x] = L.ground[z][x] === 'water' ? 0 : 1;
  for (const b of L.buildings) for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) if (x >= 0 && z >= 0 && x < W && z < L.depth) open[z * W + x] = 0;
  for (const p of L.props) {
    const f = boundsCorridor(p.type, L.style) ? propFootprint(p) : null;
    if (f) for (let z = f.z; z < f.z + f.d; z++) for (let x = f.x; x < f.x + f.w; x++) if (x >= 0 && z >= 0 && x < W && z < L.depth) open[z * W + x] = 0;
  }
  return open;
}

/**
 * Width of the open corridor through a cell: the east-west run (runX) and north-south run (runZ) of
 * street-open cells (land without a building footprint or corridor-bounding prop) through it; the corridor
 * runs along the longer of the two and its width is the shorter one. Levels are ignored.
 */
export function corridorAt(L: PortLayout, x: number, z: number, open = streetOpen(L)): { runX: number; runZ: number; width: number } {
  const W = L.width;
  const ok = (cx: number, cz: number) => cx >= 0 && cz >= 0 && cx < W && cz < L.depth && open[cz * W + cx] === 1;
  if (!ok(x, z)) return { runX: 0, runZ: 0, width: 0 };
  let runX = 1;
  for (let cx = x + 1; ok(cx, z); cx++) runX++;
  for (let cx = x - 1; ok(cx, z); cx--) runX++;
  let runZ = 1;
  for (let cz = z + 1; ok(x, cz); cz++) runZ++;
  for (let cz = z - 1; ok(x, cz); cz--) runZ++;
  return { runX, runZ, width: Math.min(runX, runZ) };
}

/** Walkable cells straight out from a door, starting at (and including) the door cell, until a building/prop/water/edge (capped at 32). */
export function forecourtDepth(L: PortLayout, b: Building, walkable = walkGraph(L).walkable): number {
  const dc = doorCell(b);
  const [dx, dz] = DOOR_DIR[b.door];
  let n = 0;
  for (let x = dc.x, z = dc.z; n < 32 && x >= 0 && z >= 0 && x < L.width && z < L.depth && walkable[z * L.width + x]; x += dx, z += dz) n++;
  return n;
}

// ---------------- walk graph ----------------
export interface LayoutStats {
  width: number;
  depth: number;
  cells: number;
  ground: Record<CellType, number>;
  buildings: number;
  buildingKinds: Record<string, number>;
  props: Record<string, number>;
  lanterns: number;
  npcs: number;
  stairs: number;
  /** min/max level over land cells (null if there is no land) */
  levelMin: number | null;
  levelMax: number | null;
  /** land cells without a building or cell prop */
  walkableCells: number;
  reachableCells: number;
  unreachableCells: number;
  /** reachable / walkable (0 when nothing is walkable) */
  reachableFraction: number;
  /** connected groups of unreachable walkable cells, largest first (at most 20) */
  unreachableRegions: UnreachableRegion[];
  /** per zone (format 3) */
  zones: ZoneSummary[];
  population: PopulationSummary;
  density: DensityStats;
}

export interface UnreachableRegion {
  cells: number;
  /** one cell of the region */
  x: number;
  z: number;
  /** bounding box */
  box: { x: number; z: number; w: number; d: number };
}

export interface DoorStats {
  id: string;
  kind: string;
  x: number;
  z: number;
  hiddenYaw0: boolean;
  /** building id hiding the door cell at yaw 0 (a prop type such as 'wall', or 'terrain') */
  hiddenBy?: string;
  forecourt: number;
  corridor: number;
}

export interface DensityStats {
  landCells: number;
  footprintCells: number;
  /** footprint / land */
  coverage: number;
  worstWindow: CoverageWindow | null;
  /** up to 5 densest non-overlapping windows (eligible windows only), densest first, with the buildings touching them */
  denseWindows: DenseWindow[];
  /** hidden fraction of reachable walkable cells (ground point at the cell centre) per yaw */
  hidden: Record<Yaw, number>;
  /** same at yaw 0 for a point at half the hero's height (closer to "less than half the hero visible") */
  heroHiddenYaw0: number;
  /** tallest building top above its base, and the building */
  tallest: { id: string; height: number } | null;
  doors: DoorStats[];
  spawn: { x: number; z: number; hiddenYaw0: boolean; corridor: number };
}

export interface Analysis {
  warnings: string[];
  /** the same warnings with a stable key per kind of finding (see WARNING_KEYS), in the same order */
  findings: Finding[];
  stats: LayoutStats;
}

export interface Finding {
  key: WarningKey;
  text: string;
}

/** Stable keys of analysis findings (used by port:check --allow and allow-list files). */
export const WARNING_KEYS = [
  'spawn-unwalkable',
  'door-unreachable',
  'door-height',
  'npc-unreachable',
  'level0-land',
  'unreachable-cells',
  'coverage',
  'window-coverage',
  'hidden-yaw0',
  'door-hidden',
  'door-forecourt',
  'door-corridor',
  'spawn-hidden',
  'door-blocked',
  'stairs-entry',
  'zone-unreachable',
  'population-budget',
  // precise (real-movement) reachability: preciseFindings(), not analyzeLayout
  'precise-unreachable-cells',
  'precise-door',
  'precise-npc',
  'precise-stairs',
] as const;
export type WarningKey = (typeof WARNING_KEYS)[number];

type Dir = 0 | 1 | 2 | 3; // +x, -x, +z, -z
const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Cell-level walk graph. This is an approximation of the game's continuous movement
 * (buildPort's heightAt + moveCharacter): a cell is walkable when it is land with no building or
 * cell prop; two 4-adjacent walkable cells connect when the heights the two cells present on their
 * shared edge are within STEP_LIMIT. A plain cell presents its elevation on every edge. A stairs
 * cell presents `base` on its low edge, `base + height` on its high edge and the whole range
 * [base, base + height] on its two lateral edges (src/port/walk.ts compares each ground probe with
 * its own previous height, so a ramp of any valid height is climbable along its rise and can be
 * left sideways wherever it is within STEP_LIMIT of the neighbour).
 * Character radius (beyond that), diagonal moves and NPC bodies are ignored.
 */
export function walkGraph(L: PortLayout) {
  const W = L.width;
  const D = L.depth;
  const occ = occupancy(L);
  const walkable = new Uint8Array(W * D);
  for (let z = 0; z < D; z++)
    for (let x = 0; x < W; x++) {
      if (L.ground[z][x] === 'water') continue;
      const o = occ(x, z);
      if (o.building !== undefined) continue;
      if (o.prop !== undefined && blocksCells(L.props[o.prop].type)) continue;
      walkable[z * W + x] = 1;
    }
  const stairsAt = new Map<number, (typeof L.stairs)[number]>();
  for (const s of L.stairs) stairsAt.set(s.z * W + s.x, s);
  const RISE_DIR: Record<string, Dir> = { '+x': 0, '-x': 1, '+z': 2, '-z': 3 };
  /** [lo, hi] height range the cell presents on its edge in direction d */
  const edge = (x: number, z: number, d: Dir): [number, number] => {
    const base = L.elevation[z][x];
    const s = stairsAt.get(z * W + x);
    if (!s) return [base, base];
    const r = RISE_DIR[s.rise];
    if (d === r) return [base + s.height, base + s.height];
    if ((d ^ 1) === r) return [base, base];
    return [base, base + s.height];
  };
  const connected = (x: number, z: number, d: Dir): boolean => {
    const nx = x + DIRS[d][0];
    const nz = z + DIRS[d][1];
    if (nx < 0 || nz < 0 || nx >= W || nz >= D || !walkable[nz * W + nx]) return false;
    const [a0, a1] = edge(x, z, d);
    const [b0, b1] = edge(nx, nz, (d ^ 1) as Dir);
    const gap = Math.max(0, b0 - a1, a0 - b1);
    return gap <= STEP_LIMIT + 1e-9; // walk.ts rejects a probe height change > 0.3
  };
  /** BFS from a cell; returns reached flags (empty if the start is not walkable) */
  const reach = (sx: number, sz: number): Uint8Array => {
    const seen = new Uint8Array(W * D);
    if (sx < 0 || sz < 0 || sx >= W || sz >= D || !walkable[sz * W + sx]) return seen;
    const q = [sz * W + sx];
    seen[q[0]] = 1;
    for (let h = 0; h < q.length; h++) {
      const x = q[h] % W;
      const z = (q[h] - x) / W;
      for (let d = 0 as Dir; d < 4; d = (d + 1) as Dir) {
        if (!connected(x, z, d)) continue;
        const k = (z + DIRS[d][1]) * W + x + DIRS[d][0];
        if (seen[k]) continue;
        seen[k] = 1;
        q.push(k);
      }
    }
    return seen;
  };
  return { walkable, reach, edge, connected };
}

/** Connected components (walk-graph connectivity) of walkable cells not in `reached`, largest first. */
export function unreachableRegions(L: PortLayout, reached: Uint8Array, g = walkGraph(L)): UnreachableRegion[] {
  const W = L.width;
  const seen = new Uint8Array(W * L.depth);
  const out: UnreachableRegion[] = [];
  for (let k0 = 0; k0 < seen.length; k0++) {
    if (!g.walkable[k0] || reached[k0] || seen[k0]) continue;
    seen[k0] = 1;
    const q = [k0];
    let x0 = Infinity;
    let z0 = Infinity;
    let x1 = -1;
    let z1 = -1;
    for (let h = 0; h < q.length; h++) {
      const x = q[h] % W;
      const z = (q[h] - x) / W;
      x0 = Math.min(x0, x);
      z0 = Math.min(z0, z);
      x1 = Math.max(x1, x);
      z1 = Math.max(z1, z);
      for (let d = 0 as Dir; d < 4; d = (d + 1) as Dir) {
        if (!g.connected(x, z, d)) continue;
        const k = (z + DIRS[d][1]) * W + x + DIRS[d][0];
        if (seen[k] || reached[k]) continue;
        seen[k] = 1;
        q.push(k);
      }
    }
    out.push({ cells: q.length, x: k0 % W, z: Math.floor(k0 / W), box: { x: x0, z: z0, w: x1 - x0 + 1, d: z1 - z0 + 1 } });
  }
  return out.sort((a, b) => b.cells - a.cells || a.z - b.z || a.x - b.x);
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** "label: a; b; c … +N more" with at most `max` items. */
function listOf(items: string[], max = 6): string {
  return items.length > max ? `${items.slice(0, max).join('; ')} … +${items.length - max} more` : items.join('; ');
}

export function analyzeLayout(L: PortLayout): Analysis {
  const warnings: string[] = [];
  const findings: Finding[] = [];
  const warn = (key: WarningKey, text: string) => {
    warnings.push(text);
    findings.push({ key, text });
  };
  const W = L.width;
  const g = walkGraph(L);
  const { walkable, reach, edge } = g;
  const sx = Math.floor(L.spawn.x);
  const sz = Math.floor(L.spawn.z);
  const reached = reach(sx, sz);
  if (!reached[sz * W + sx]) warn('spawn-unwalkable', `spawn cell ${sx},${sz} is not walkable`);

  L.buildings.forEach((b) => {
    if (!isFunctionalKind(b.kind)) return;
    const dc = doorCell(b);
    if (dc.x < 0 || dc.z < 0 || dc.x >= W || dc.z >= L.depth) return; // validator already rejects this
    if (!reached[dc.z * W + dc.x]) warn('door-unreachable', `building ${b.id} (${b.kind}): door cell ${dc.x},${dc.z} is not reachable from the spawn`);
    let base = -Infinity;
    for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) base = Math.max(base, L.elevation[z][x]);
    const dir = b.door === 'east' ? 1 : b.door === 'west' ? 0 : b.door === 'south' ? 3 : 2; // edge of the door cell facing the building
    const [lo, hi] = edge(dc.x, dc.z, dir);
    const gap = Math.max(0, lo - base, base - hi);
    if (gap > STEP_LIMIT) warn('door-height', `building ${b.id} (${b.kind}): door cell ${dc.x},${dc.z} is ${(lo > base ? lo - base : base - hi).toFixed(2)} ${lo > base ? 'above' : 'below'} the building base (${base.toFixed(2)})`);
  });

  L.npcs.forEach((n, i) => {
    if (!reached[n.z * W + n.x]) warn('npc-unreachable', `npcs[${i}] at ${n.x},${n.z} is not reachable from the spawn`);
  });

  // land at level 0 is coplanar with the water plane (y = 0) and z-fights with it
  let flat = 0;
  let first: [number, number] | null = null;
  for (let z = 0; z < L.depth; z++)
    for (let x = 0; x < W; x++)
      if (L.ground[z][x] !== 'water' && L.levels[z][x] === 0) {
        flat++;
        first ??= [x, z];
      }
  if (first) warn('level0-land', `${flat} land cell(s) at level 0 lie at the water surface and flicker against the water (first at ${first[0]},${first[1]}); raise land to level 1 or more`);

  let walkableCells = 0;
  let reachableCells = 0;
  for (let k = 0; k < walkable.length; k++) {
    if (!walkable[k]) continue;
    walkableCells++;
    if (reached[k]) reachableCells++;
  }
  const unreachableCells = walkableCells - reachableCells;
  const regions = unreachableCells > 0 ? unreachableRegions(L, reached, g) : [];
  if (unreachableCells > 0) {
    const desc = regions.slice(0, 4).map((r) => `${r.cells} cell(s) at ${r.x},${r.z} (box ${r.box.x},${r.box.z} ${r.box.w}x${r.box.d})`);
    warn(
      'unreachable-cells',
      `${unreachableCells} walkable land cell(s) are not reachable from the spawn (cell-level approximation) in ${regions.length} region(s): ${desc.join('; ')}${regions.length > 4 ? ` … +${regions.length - 4} more` : ''}`,
    );
  }

  // ---------------- density + visibility ----------------
  const T = DENSITY_TARGETS;
  const cov = coverageReport(L);
  if (cov.coverage > T.coverageMax + 1e-9)
    warn('coverage', `footprint coverage ${pct(cov.coverage)} of land (target <= ${pct(T.coverageMax)}): ${cov.footprint} of ${cov.land} land cells are footprints${cov.worst ? `, densest ${cov.worst.w}x${cov.worst.d} window at ${cov.worst.x},${cov.worst.z}` : ''} — fewer/larger buildings, wider streets, plazas`);
  if (cov.worst && cov.worst.coverage > T.windowCoverageMax + 1e-9)
    warn('window-coverage', `footprint coverage ${pct(cov.worst.coverage)} in the ${cov.worst.w}x${cov.worst.d} window at ${cov.worst.x},${cov.worst.z} (target <= ${pct(T.windowCoverageMax)}) — the densest block; open a plaza or a cross lane there`);

  const field = occluderField(L);
  const maps = Object.fromEntries(YAWS.map((y) => [y, hiddenMap(L, y, 0, field, walkable)])) as Record<Yaw, HiddenMap>;
  const hero0 = hiddenMap(L, 0, HERO_HEIGHT / 2, field, walkable);
  const pool = reachableCells ? reached : walkable;
  const poolN = reachableCells || walkableCells;
  const frac = (h: Uint8Array) => {
    if (!poolN) return 0;
    let n = 0;
    for (let k = 0; k < h.length; k++) if (pool[k] && h[k]) n++;
    return n / poolN;
  };
  const hidden = Object.fromEntries(YAWS.map((y) => [y, frac(maps[y].hidden)])) as Record<Yaw, number>;
  const blockerName = (o: number) => (o >= 0 ? L.buildings[o].id : o <= -2 ? L.props[-2 - o].type : 'terrain');
  if (hidden[0] > T.hiddenYaw0Max + 1e-9) {
    // which buildings hide the most reachable ground
    const count = new Map<number, number>();
    const m = maps[0];
    for (let k = 0; k < m.hidden.length; k++) if (pool[k] && m.hidden[k] && m.by[k] >= 0) count.set(m.by[k], (count.get(m.by[k]) ?? 0) + 1);
    const top = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    let firstHidden = -1;
    for (let k = 0; k < m.hidden.length && firstHidden < 0; k++) if (pool[k] && m.hidden[k]) firstHidden = k;
    const worst = top.map(([i, n]) => {
      const b = L.buildings[i];
      return `${b.id} at ${b.x},${b.z} (${b.floors}F ${b.roof}, hides ${n})`;
    });
    warn(
      'hidden-yaw0',
      `${pct(hidden[0])} of reachable walkable cells are hidden behind buildings/terrain at yaw 0 (target <= ${pct(T.hiddenYaw0Max)}; an obstacle h units tall hides ~${HIDE_PER_UNIT.toFixed(2)}h cells north of it)${worst.length ? `; worst: ${worst.join('; ')}` : firstHidden >= 0 ? `; first hidden cell at ${firstHidden % W},${Math.floor(firstHidden / W)} (behind ${blockerName(m.by[firstHidden])})` : ''}`,
    );
  }

  const doors: DoorStats[] = [];
  const open = streetOpen(L);
  for (const b of L.buildings) {
    if (!isFunctionalKind(b.kind)) continue;
    const dc = doorCell(b);
    if (dc.x < 0 || dc.z < 0 || dc.x >= W || dc.z >= L.depth) continue;
    const k = dc.z * W + dc.x;
    const d: DoorStats = { id: b.id, kind: b.kind, x: dc.x, z: dc.z, hiddenYaw0: maps[0].hidden[k] === 1, forecourt: forecourtDepth(L, b, walkable), corridor: corridorAt(L, dc.x, dc.z, open).width };
    if (d.hiddenYaw0) d.hiddenBy = blockerName(maps[0].by[k]);
    doors.push(d);
  }
  const doorWarn = (key: WarningKey, bad: DoorStats[], what: string, item: (d: DoorStats) => string, single: (d: DoorStats) => string) => {
    if (!bad.length) return;
    if (bad.length <= 2) for (const d of bad) warn(key, `building ${d.id} (${d.kind}): ${single(d)}`);
    else warn(key, `${bad.length} functional doors ${what}: ${listOf(bad.map(item))}`);
  };
  doorWarn(
    'door-hidden',
    doors.filter((d) => d.hiddenYaw0),
    'are hidden at yaw 0 (target: none)',
    (d) => `${d.id} at ${d.x},${d.z} behind ${d.hiddenBy}`,
    (d) => `door cell ${d.x},${d.z} is hidden at yaw 0 behind ${d.hiddenBy} — move the door to open ground or lower/move the building south of it`,
  );
  doorWarn(
    'door-forecourt',
    doors.filter((d) => d.forecourt < T.forecourtMin),
    `have a forecourt shallower than ${T.forecourtMin} cells`,
    (d) => `${d.id} at ${d.x},${d.z} (${d.forecourt})`,
    (d) => `door cell ${d.x},${d.z} has a forecourt of ${d.forecourt} cell(s) (target >= ${T.forecourtMin}) — keep the ground in front of the door open`,
  );
  doorWarn(
    'door-corridor',
    doors.filter((d) => d.corridor < T.corridorMin),
    `sit in corridors narrower than ${T.corridorMin} cells`,
    (d) => `${d.id} at ${d.x},${d.z} (${d.corridor})`,
    (d) => `door cell ${d.x},${d.z} is in a corridor ${d.corridor} cell(s) wide (target >= ${T.corridorMin}) — face the door onto a street or plaza`,
  );

  const spawnStat = { x: sx, z: sz, hiddenYaw0: maps[0].hidden[sz * W + sx] === 1, corridor: corridorAt(L, sx, sz, open).width };
  if (spawnStat.hiddenYaw0) warn('spawn-hidden', `spawn cell ${sx},${sz} is hidden at yaw 0 behind ${blockerName(maps[0].by[sz * W + sx])} — the player starts out of sight`);

  // stairs can only be used in line with their rise: both end cells must connect
  const badStairs = stairsEntryProblems(L, g);
  if (badStairs.length) {
    if (badStairs.length <= 2) for (const p of badStairs) warn('stairs-entry', `stairs at ${p.x},${p.z} (rise ${p.rise}): ${p.why} — a stair is only entered in line with its rise; clear or level that cell`);
    else warn('stairs-entry', `${badStairs.length} stairs cannot be entered in line with their rise: ${listOf(badStairs.map((p) => `at ${p.x},${p.z} (${p.why})`))}`);
  }

  // zones + population (format 3)
  const zoneStats = L.zones.map((zn) => zoneSummary(L, zn, walkable, reached));
  zoneStats.forEach((zs) => {
    if (zs.reachable === 0) warn('zone-unreachable', `zone ${zs.id} "${zs.label}" (first rect at ${zs.x},${zs.z}) has ${zs.walkable ? 'no walkable cell reachable from the spawn' : 'no walkable cell'} — NPCs placed or sent there cannot get in`);
  });
  const pop = populationSummary(L);
  for (const per of PERIODS) {
    for (const [zid, byPer] of Object.entries(pop.byZone))
      if (byPer[per.id] > NPC_BUDGETS.perZone) {
        const zr = L.zones.find((z) => z.id === zid)?.rects[0];
        warn('population-budget', `zone ${zid}${zr ? ` at ${zr.x},${zr.z}` : ''}: ${byPer[per.id]} NPCs at ${per.id} (budget ${NPC_BUDGETS.perZone} per zone — a zone may fit in one camera view)`);
      }
    if (pop.byPeriod[per.id] > NPC_BUDGETS.perPort) warn('population-budget', `${pop.byPeriod[per.id]} NPCs active at ${per.id} in the whole port (budget ${NPC_BUDGETS.perPort})`);
  }

  // doors of non-functional buildings: not validated, but a door into a wall / over a drop reads as a bug
  const badDoors = otherDoorProblems(L, edge);
  if (badDoors.length) {
    if (badDoors.length <= 2) for (const d of badDoors) warn('door-blocked', `building ${d.id} (${d.kind}): door cell ${d.x},${d.z} ${d.why} — move the door or clear the cell`);
    else warn('door-blocked', `${badDoors.length} non-functional building doors are blocked or unusable: ${listOf(badDoors.map((d) => `${d.id} at ${d.inGrid ? `${d.x},${d.z}` : `${d.bx},${d.bz} (door off-grid)`} ${d.why}`))}`);
  }

  let tallest: DensityStats['tallest'] = null;
  for (const b of L.buildings) {
    const h = buildingTopHeight(L, b);
    if (!tallest || h.top - h.base > tallest.height) tallest = { id: b.id, height: Math.round((h.top - h.base) * 100) / 100 };
  }

  const ground = Object.fromEntries(GROUND_TYPES.map((gt) => [gt.id, 0])) as Record<CellType, number>;
  let levelMin: number | null = null;
  let levelMax: number | null = null;
  for (let z = 0; z < L.depth; z++)
    for (let x = 0; x < W; x++) {
      const t = L.ground[z][x];
      ground[t] = (ground[t] ?? 0) + 1;
      if (t === 'water') continue;
      const l = L.levels[z][x];
      levelMin = levelMin === null ? l : Math.min(levelMin, l);
      levelMax = levelMax === null ? l : Math.max(levelMax, l);
    }
  const buildingKinds: Record<string, number> = {};
  for (const b of L.buildings) buildingKinds[b.kind] = (buildingKinds[b.kind] ?? 0) + 1;
  const props: Record<string, number> = {};
  for (const p of L.props) props[p.type] = (props[p.type] ?? 0) + 1;

  return {
    warnings,
    findings,
    stats: {
      width: W,
      depth: L.depth,
      cells: W * L.depth,
      ground,
      buildings: L.buildings.length,
      buildingKinds,
      props,
      lanterns: props.lantern ?? 0,
      npcs: L.npcs.length,
      stairs: L.stairs.length,
      levelMin,
      levelMax,
      walkableCells,
      reachableCells,
      unreachableCells,
      reachableFraction: walkableCells ? reachableCells / walkableCells : 0,
      unreachableRegions: regions.slice(0, 20),
      zones: zoneStats,
      population: pop,
      density: {
        landCells: cov.land,
        footprintCells: cov.footprint,
        coverage: cov.coverage,
        worstWindow: cov.worst,
        denseWindows: denseWindows(L, 5),
        hidden,
        heroHiddenYaw0: frac(hero0.hidden),
        tallest,
        doors,
        spawn: spawnStat,
      },
    },
  };
}
