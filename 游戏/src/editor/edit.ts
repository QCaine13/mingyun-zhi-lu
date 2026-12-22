// Editor operations on a layout: selection identity, move / delete / duplicate ops, lenient
// batches, cell descriptions and warning targets. Pure: no DOM / three.js; unit-tested under node.
import { doorCell, isAnchoredProp, isFunctionalKind, type Building, type BuildingInput, type PortLayout } from '../port/layout.ts';
import { OpError, applyOps, occupancy, type PortOp } from '../port/ops.ts';
import { BUILDING_KINDS, GROUND_TYPES, propTypes } from '../port/styles.ts';
import type { Pickable } from './picking.ts';

/** Stable identity of a selected object (by id / cell, so it survives index shifts). */
/** A prop is selected by its cell (x, z: a rect prop's north-west cell, a wall / roof / span prop's anchor cell) and, when it has one, its id (wall / roof / span props are addressed by id). */
export type Sel = { kind: 'building'; id: string } | { kind: 'prop'; x: number; z: number; id?: string } | { kind: 'npc'; x: number; z: number; id?: string } | { kind: 'stairs'; x: number; z: number } | { kind: 'spawn' } | { kind: 'zone'; id: string } | { kind: 'spot'; id: string };

export function selOf(L: PortLayout, p: Pickable): Sel {
  switch (p.kind) {
    case 'building':
      return { kind: 'building', id: p.id };
    case 'prop': {
      const q = L.props[p.index];
      return { kind: 'prop', x: Math.floor(q.x), z: Math.floor(q.z), ...(q.id !== undefined ? { id: q.id } : {}) };
    }
    case 'npc': {
      const n = L.npcs[p.index];
      return { kind: 'npc', x: n.x, z: n.z, ...(n.id !== undefined ? { id: n.id } : {}) };
    }
    case 'stairs':
      return { kind: 'stairs', x: L.stairs[p.index].x, z: L.stairs[p.index].z };
    case 'spawn':
      return { kind: 'spawn' };
  }
}

/** Index of the NPC a selection means (by id first, else by cell). */
export function npcIndex(L: PortLayout, s: { x: number; z: number; id?: string }): number {
  const i = s.id !== undefined ? L.npcs.findIndex((n) => n.id === s.id) : -1;
  return i >= 0 ? i : L.npcs.findIndex((n) => n.x === s.x && n.z === s.z);
}

/** Address of a selected NPC for its ops: its id when it has one, else its cell. */
const npcAddr = (s: { x: number; z: number; id?: string }) => (s.id !== undefined ? { id: s.id } : { at: { x: s.x, z: s.z } });

/** Resolve a selection to a pickable in a layout (null if it no longer exists). */
export function resolveSel(L: PortLayout, s: Sel): Pickable | null {
  switch (s.kind) {
    case 'building':
      return L.buildings.some((b) => b.id === s.id) ? { kind: 'building', id: s.id } : null;
    case 'prop': {
      const i = s.id !== undefined ? L.props.findIndex((p) => p.id === s.id) : L.props.findIndex((p) => Math.floor(p.x) === s.x && Math.floor(p.z) === s.z);
      return i >= 0 ? { kind: 'prop', index: i } : null;
    }
    case 'npc': {
      const i = npcIndex(L, s);
      return i >= 0 ? { kind: 'npc', index: i } : null;
    }
    case 'zone':
    case 'spot':
      return null;
    case 'stairs': {
      const i = L.stairs.findIndex((q) => q.x === s.x && q.z === s.z);
      return i >= 0 ? { kind: 'stairs', index: i } : null;
    }
    case 'spawn':
      return { kind: 'spawn' };
  }
}

export const sameSel = (a: Sel | null, b: Sel | null): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Ops moving the selection by whole cells (boats and the spawn move by the same offset). */
export function moveOps(L: PortLayout, s: Sel, dx: number, dz: number): PortOp[] {
  if (dx === 0 && dz === 0) return [];
  switch (s.kind) {
    case 'building': {
      const b = L.buildings.find((q) => q.id === s.id);
      return b ? [{ op: 'updateBuilding', id: s.id, patch: { x: b.x + dx, z: b.z + dz } }] : [];
    }
    case 'prop': {
      const p = s.id !== undefined ? L.props.find((q) => q.id === s.id) : L.props.find((q) => Math.floor(q.x) === s.x && Math.floor(q.z) === s.z);
      // wall / roof / span props are placed by their anchors, not by x, z: they do not move by cells
      if (!p || isAnchoredProp(p)) return [];
      return [{ op: 'updateProp', ...(s.id !== undefined ? { id: s.id } : { at: { x: s.x, z: s.z } }), patch: { x: p.x + dx, z: p.z + dz } }];
    }
    case 'npc':
      return [{ op: 'updateNpc', ...npcAddr(s), patch: { x: s.x + dx, z: s.z + dz } }];
    case 'stairs':
      return [{ op: 'updateStairs', at: { x: s.x, z: s.z }, patch: { x: s.x + dx, z: s.z + dz } }];
    case 'spawn':
      return [{ op: 'setSpawn', x: L.spawn.x + dx, z: L.spawn.z + dz }];
    case 'zone': {
      const zn = L.zones.find((q) => q.id === s.id);
      return zn ? [{ op: 'updateZone', id: s.id, patch: { rects: zn.rects.map((r) => ({ ...r, x: r.x + dx, z: r.z + dz })) } }] : [];
    }
    case 'spot': {
      // a spot on a bare cell moves by cells; one bound to a prop / wall goes where that goes
      const sp = L.spots.find((q) => q.id === s.id);
      return sp && sp.x !== undefined && sp.z !== undefined ? [{ op: 'updateSpot', id: s.id, patch: { x: sp.x + dx, z: sp.z + dz } }] : [];
    }
  }
}

/** The selection after moveOps succeeded. */
export function movedSel(s: Sel, dx: number, dz: number): Sel {
  return s.kind === 'building' || s.kind === 'spawn' || s.kind === 'zone' || s.kind === 'spot' ? s : { ...s, x: s.x + dx, z: s.z + dz };
}

export function deleteOps(s: Sel): PortOp[] {
  switch (s.kind) {
    case 'building':
      return [{ op: 'removeBuilding', id: s.id }];
    case 'prop':
      return [s.id !== undefined ? { op: 'removeProp', id: s.id } : { op: 'removeProp', at: { x: s.x, z: s.z } }];
    case 'npc':
      return [{ op: 'removeNpc', ...npcAddr(s) }];
    case 'stairs':
      return [{ op: 'removeStairs', at: { x: s.x, z: s.z } }];
    case 'spawn':
      return [];
    case 'zone':
      return [{ op: 'removeZone', id: s.id }];
    case 'spot':
      return [{ op: 'removeSpot', id: s.id }];
  }
}

/** Props an edit removes as a side effect (hung on a removed building / piece): before - after, by id. */
export function propsLost(before: PortLayout, after: PortLayout, removedDirectly: ReadonlySet<string> = new Set()): { id: string; type: string }[] {
  const still = new Set(after.props.map((p) => p.id).filter((x): x is string => x !== undefined));
  return before.props.filter((p) => p.id !== undefined && !still.has(p.id) && !removedDirectly.has(p.id) && isAnchoredProp(p)).map((p) => ({ id: p.id as string, type: p.type }));
}

/** First unused id `${base}-2`, `${base}-3`, ... */
export function freshId(L: PortLayout, base: string): string {
  const used = new Set(L.buildings.map((b) => b.id));
  const stem = base.replace(/-\d+$/, '');
  for (let n = 2; ; n++) if (!used.has(`${stem}-${n}`)) return `${stem}-${n}`;
}

/** The raw building input equivalent of a normalised building (without id). */
export function buildingInput(b: Building): BuildingInput {
  const o: BuildingInput = { kind: b.kind, x: b.x, z: b.z, w: b.w, d: b.d, floors: b.floors, floorHeight: b.floorHeight, roof: b.roof, ridge: b.ridge, roofTile: b.roofTile, wall: b.wall, door: b.door, litWindows: b.litWindows, features: [...b.features], variant: b.variant };
  if (b.style !== undefined) o.style = b.style;
  if (b.name !== undefined) o.name = b.name;
  return o;
}

/**
 * Duplicate the selection next to itself: tries offsets east, south, west, north at growing
 * distances and returns the first valid result. Null if nothing fits (or for the spawn).
 */
export function duplicate(L: PortLayout, s: Sel): { layout: PortLayout; sel: Sel } | null {
  const tries: [number, number][] = [];
  const span = s.kind === 'building' ? Math.max(...L.buildings.filter((b) => b.id === s.id).map((b) => Math.max(b.w, b.d)), 1) : 1;
  for (let k = 1; k <= 4; k++) for (const [ox, oz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) tries.push([ox * (span + k - 1), oz * (span + k - 1)]);
  for (const [dx, dz] of tries) {
    let op: PortOp | null = null;
    let sel: Sel | null = null;
    if (s.kind === 'building') {
      const b = L.buildings.find((q) => q.id === s.id);
      if (!b) return null;
      const id = freshId(L, b.id);
      op = { op: 'addBuilding', building: { ...buildingInput(b), id, x: b.x + dx, z: b.z + dz } };
      sel = { kind: 'building', id };
    } else if (s.kind === 'prop') {
      const p = s.id !== undefined ? L.props.find((q) => q.id === s.id) : L.props.find((q) => Math.floor(q.x) === s.x && Math.floor(q.z) === s.z);
      if (!p || isAnchoredProp(p)) return null;
      // a copy gets no id (ids are unique)
      const { id: _id, ...copy } = p;
      op = { op: 'addProp', prop: { ...copy, x: p.x + dx, z: p.z + dz } };
      sel = { kind: 'prop', x: s.x + dx, z: s.z + dz };
    } else if (s.kind === 'npc') {
      const n = L.npcs[npcIndex(L, s)];
      if (!n) return null;
      // a copy gets a fresh id (addNpc generates one)
      const { id: _id, ...copy } = n;
      op = { op: 'addNpc', npc: { ...copy, x: n.x + dx, z: n.z + dz } };
      sel = { kind: 'npc', x: n.x + dx, z: n.z + dz };
    } else if (s.kind === 'stairs') {
      const q = L.stairs.find((t) => t.x === s.x && t.z === s.z);
      if (!q) return null;
      op = { op: 'addStairs', stairs: { ...q, x: q.x + dx, z: q.z + dz } };
      sel = { kind: 'stairs', x: q.x + dx, z: q.z + dz };
    } else return null;
    const r = tryOps(L, [op]);
    if (r.ok) return { layout: r.layout, sel };
  }
  return null;
}

export type TryResult = { ok: true; layout: PortLayout } | { ok: false; problem: string; problems: string[] };

/** applyOps without throwing: the first problem is a short, user-facing message. */
export function tryOps(L: PortLayout, ops: readonly PortOp[]): TryResult {
  if (!ops.length) return { ok: true, layout: L };
  try {
    return { ok: true, layout: applyOps(L, ops) };
  } catch (e) {
    if (e instanceof OpError) return { ok: false, problem: e.problems[0] ?? e.message, problems: e.problems };
    throw e;
  }
}

/** Applies ops one by one, skipping those that fail (for prop runs and multi-erase). */
export function applyLenient(L: PortLayout, ops: readonly PortOp[]): { layout: PortLayout; applied: number; skipped: string[] } {
  let cur = L;
  let applied = 0;
  const skipped: string[] = [];
  for (const op of ops) {
    const r = tryOps(cur, [op]);
    if (r.ok) {
      cur = r.layout;
      applied++;
    } else skipped.push(r.problem);
  }
  return { layout: cur, applied, skipped };
}

const label = <T extends { id: unknown; label: string }>(reg: readonly T[], id: unknown) => reg.find((r) => r.id === id)?.label ?? String(id);

/** Human description (zh) of a cell for the status line. */
export function describeCell(L: PortLayout, x: number, z: number): { ground: string; level: number; height: number; things: string[] } | null {
  if (x < 0 || z < 0 || x >= L.width || z >= L.depth) return null;
  const o = occupancy(L)(x, z);
  const things: string[] = [];
  if (o.building !== undefined) {
    const b = L.buildings.find((q) => q.id === o.building) as Building;
    things.push(`建筑 ${b.name ? `${b.name}（${b.id}）` : b.id} · ${label(BUILDING_KINDS, b.kind)}`);
  }
  if (o.prop !== undefined) things.push(label(propTypes(), L.props[o.prop].type));
  if (o.npc !== undefined) things.push('人物');
  if (o.stairs !== undefined) things.push(`楼梯 ${L.stairs[o.stairs].rise} 高 ${L.stairs[o.stairs].height}`);
  if (o.spawn) things.push('出生点');
  for (const b of L.buildings) {
    if (!isFunctionalKind(b.kind)) continue;
    const d = doorCell(b);
    if (d.x === x && d.z === z) things.push(`${b.name ?? b.id} 的门前格`);
  }
  return { ground: label(GROUND_TYPES, L.ground[z][x]), level: L.levels[z][x], height: L.elevation[z][x], things };
}

/** A cell or building named in an analyzeLayout warning, for click-to-focus. */
export function warningTarget(w: string): { cell?: [number, number]; building?: string } {
  const out: { cell?: [number, number]; building?: string } = {};
  const b = /^building (\S+)/.exec(w);
  if (b) out.building = b[1];
  const c = /(?:cell|at) (\d+),(\d+)/.exec(w);
  if (c) out.cell = [Number(c[1]), Number(c[2])];
  return out;
}

/** Quick building presets per kind (applied over the current template; unknown kinds get the house look). */
export function presetFor(kind: string): Partial<BuildingInput> {
  const P: Record<string, Partial<BuildingInput>> = {
    house: { floors: 2, roof: 'gable', wall: 'plaster', litWindows: true },
    warehouse: { floors: 2, roof: 'gable', wall: 'stone', litWindows: false },
    market: { floors: 1, roof: 'hip', wall: 'stone', litWindows: true },
    tavern: { floors: 2, roof: 'gable', wall: 'timber', litWindows: true },
    shipyard: { floors: 1, roof: 'gable', wall: 'timber', litWindows: false },
    harbor: { floors: 2, roof: 'hip', wall: 'stone', litWindows: true },
    inn: { floors: 3, roof: 'hip', wall: 'plaster', litWindows: true },
    bank: { floors: 2, roof: 'flat', wall: 'stone', litWindows: true },
    shop: { floors: 2, roof: 'gable', wall: 'plaster', litWindows: true },
    guild: { floors: 2, roof: 'hip', wall: 'stone', litWindows: true },
    palace: { floors: 3, roof: 'hip', wall: 'stone', litWindows: true },
    temple: { floors: 2, roof: 'gable', wall: 'stone', litWindows: false },
    landmark: { floors: 3, roof: 'flat', wall: 'stone', litWindows: false },
  };
  return { kind: kind as BuildingInput['kind'], ...(P[kind] ?? P.house) };
}

/** The footprint rectangle between two corner cells. */
export function footprint(a: [number, number], b: [number, number]): { x: number; z: number; w: number; d: number } {
  return { x: Math.min(a[0], b[0]), z: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]) + 1, d: Math.abs(a[1] - b[1]) + 1 };
}

/** Translate validator problems into short zh hints where we recognise them. */
export function friendly(problem: string): string {
  const rules: [RegExp, string | ((m: RegExpExecArray) => string)][] = [
    // wall / roof / span props (the validator already says why; these are the plain-language versions)
    [/spans ([\d.]+) units between its anchors; its definition allows ([\d.]+)\.\.([\d.]+)/, (m) => `两端相距 ${m[1]} 格，这种道具只能拉 ${m[2]}–${m[3]} 格`],
    [/leaves the \w+ (?:wall|face) of \S+ backwards or sideways/, '另一端不在这面墙的正前方（绳子会穿过或贴着建筑）'],
    [/is covered by (?:building )?\S+ \(no free face/, '这面墙被另一栋建筑贴住了，没有墙面可挂'],
    [/is above the top of the/, '挂得比墙顶还高（降低挂高）'],
    [/must be on (?:the roof|top) of/, '屋顶挂点的高度要在屋檐到屋檐以上 8 格之间'],
    [/is a pole, but .* only hangs between walls/, '这种道具两端都要挂在墙上，不能用立杆'],
    [/is a wall anchor, but .* only spans between poles/, '这种道具只能拉在两根立杆之间'],
    [/pole is on water/, '立杆不能立在水里'],
    [/pole is inside building/, '立杆不能立在建筑里'],
    [/pole is outside the grid/, '立杆超出地图范围'],
    [/has no faces to hang on/, '这个道具没有可挂的墙面（城墙、城门、城塔才有）'],
    [/is absent in style/, '本港的地域风格里没有这种道具'],
    // people
    [/refers to (zone|door|prop|spot) "([^"]+)", which does not exist/, (m) => `引用的${{ zone: '区域', door: '建筑', prop: '道具', spot: '活动点' }[m[1]] ?? m[1]}「${m[2]}」不存在（先改掉引用它的日程或人群）`],
    // activity spots
    [/stands on \d+,\d+ like spot (\S+) \(one spot per cell\)/, (m) => `这一格已经有活动点 ${m[1]}（一格一个点）`],
    [/stands on \d+,\d+, which is the doorway of (\S+)/, (m) => `活动点不能放在 ${m[1]} 的门口`],
    [/stands on \d+,\d+, which is a stairs cell/, '活动点不能放在楼梯上'],
    [/stands on \d+,\d+, where npc (\S+) stands all day/, (m) => `这一格站着整天不动的人物 ${m[1]}`],
    [/spot \S+ stands on \d+,\d+, which/, '活动点要放在空着的陆地格上（不能是水、建筑、挡路的道具）'],
    [/spot (\S+) is a (\S+) spot; (\w+) uses (.+) spots/, (m) => `活动点 ${m[1]} 是「${m[2]}」点，这个动作只能用 ${m[4]} 点`],
    [/has no cells of its own \(bind the spot/, '这个道具不占格子，活动点贴不上去（贴墙或放在格子上）'],
    [/a second step for "([^"]+)"/, '同一时段只能有一步'],
    [/then "enter" needs a door: target/, '「进门消失」只能用在建筑门口'],
    [/patrol needs exactly one of zone, path/, '巡逻要选区域或路线（二选一）'],
    [/\.path must be 2\.\./, '巡逻路线要有 2 个以上的路点，且都在地图内'],
    [/stands within 0\.6 of/, '离另一个固定人物太近'],
    [/is occupied by npc/, '人物站在功能建筑门口（挪开）'],
    [/must be an array of 1\.\.(\d+) steps/, (m) => `日程要有 1–${m[1]} 步`],
    [/\.zone must be a zone id/, '要选一个区域'],
    [/count\.\w+ must be .*<= (\d+)|count\.\w+ must be at most (\d+)/, (m) => `每个时段最多 ${m[1] ?? m[2]} 人`],
    [/overlaps another building/, '与其他建筑重叠'],
    [/footprint is on water/, '占地落在水面上'],
    [/footprint leaves the grid/, '超出地图范围'],
    [/footprint covers stairs/, '覆盖了楼梯'],
    [/door cell .* is blocked by a prop/, '门前格被道具挡住'],
    [/door cell .* is inside building/, '门前格在另一座建筑内'],
    [/door cell .* is on water/, '门前格是水面'],
    [/door cell .* is outside the grid/, '门前格超出地图'],
    [/^props\[\d+\] \((\w+)\) is inside a building/, '占地上有道具，请先移走'],
    [/^npcs\[\d+\] must stand on a free land cell.*is inside building/, '占地上有人物，请先移走'],
    [/^spawn must be on a free land cell/, '占地覆盖了出生点'],
    [/is inside a building/, '位置在建筑内'],
    [/is on water/, '不能放在水面上'],
    [/shares cell .* with another/, '该格已有物体'],
    [/is on a stairs cell|must not stand on a stairs cell|must not be on a stairs cell/, '该格是楼梯'],
    [/centre must be on water/, '船必须在水面上'],
    [/must stand on a free land cell|must be on a free land cell/, '需要空闲的陆地格'],
    [/is outside the grid/, '超出地图范围'],
    [/would fall outside the new grid/, '调整尺寸会裁掉物体'],
  ];
  for (const [re, zh] of rules) {
    const m = re.exec(problem);
    if (m) return `${typeof zh === 'string' ? zh : zh(m)}（${problem}）`;
  }
  return problem;
}
