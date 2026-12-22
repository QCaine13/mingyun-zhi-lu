// Ray picking against the layout data (not meshes), so it is exact and independent of rebuilds.
// Pure: no DOM / three.js; unit-tested under node. Rays are in world units (x east, y up, z south).
import { isAnchoredProp, isBoatProp, propFootprint, type Building, type PortLayout } from '../port/layout.ts';
import { anchoredBox, pickAnchored } from './anchors.ts';

export interface Ray {
  ox: number;
  oy: number;
  oz: number;
  dx: number;
  dy: number;
  dz: number;
}

export interface GroundHit {
  /** ray parameter of the hit */
  t: number;
  x: number;
  y: number;
  z: number;
  /** cell (may lie outside the grid; check inGrid) */
  cx: number;
  cz: number;
  inGrid: boolean;
}

export type Pickable =
  | { kind: 'building'; id: string }
  | { kind: 'prop'; index: number }
  | { kind: 'npc'; index: number }
  | { kind: 'stairs'; index: number }
  | { kind: 'spawn' };

export interface ObjectHit {
  t: number;
  target: Pickable;
}

export interface Box {
  min: [number, number, number];
  max: [number, number, number];
}

/** Water surface height used for picking water / out-of-grid cells. */
export const WATER_Y = 0;

export const inGrid = (L: Pick<PortLayout, 'width' | 'depth'>, x: number, z: number) => x >= 0 && z >= 0 && x < L.width && z < L.depth;

const topsCache = new WeakMap<PortLayout, { tops: Float32Array; max: number }>();

/** Per-cell pick heights of a layout (cached per layout object; layouts are immutable). */
function tops(L: PortLayout): { tops: Float32Array; max: number } {
  let c = topsCache.get(L);
  if (c) return c;
  const t = new Float32Array(L.width * L.depth);
  let max = WATER_Y;
  for (let z = 0; z < L.depth; z++)
    for (let x = 0; x < L.width; x++) {
      const v = L.ground[z][x] === 'water' ? WATER_Y : L.elevation[z][x];
      t[z * L.width + x] = v;
      max = Math.max(max, v);
    }
  for (const s of L.stairs) if (inGrid(L, s.x, s.z) && L.ground[s.z][s.x] !== 'water') {
    t[s.z * L.width + s.x] += s.height / 2;
    max = Math.max(max, t[s.z * L.width + s.x]);
  }
  topsCache.set(L, (c = { tops: t, max }));
  return c;
}

/** Height of the pickable ground surface of a cell: water and outside => water surface; stairs => their mid height. */
export function cellTop(L: PortLayout, cx: number, cz: number): number {
  if (!inGrid(L, cx, cz)) return WATER_Y;
  return tops(L).tops[cz * L.width + cx];
}

/**
 * First intersection of the ray with the cell heightfield (cell tops + vertical cell walls),
 * walking the cells along the ray (Amanatides-Woo). Beyond the grid the surface is the water plane.
 */
export function pickGround(L: PortLayout, r: Ray, maxT = 1e5): GroundHit | null {
  const hi = tops(L).max;
  // start where the ray comes down to the highest surface (or at the origin if already below)
  let t0 = 0;
  if (r.oy > hi) {
    if (r.dy >= 0) return null;
    t0 = (hi - r.oy) / r.dy;
  }
  const tEnd = r.dy < 0 ? Math.min(maxT, (WATER_Y - 1 - r.oy) / r.dy) : maxT;
  let x = r.ox + r.dx * t0;
  let z = r.oz + r.dz * t0;
  let cx = Math.floor(x);
  let cz = Math.floor(z);
  const stepX = r.dx > 0 ? 1 : -1;
  const stepZ = r.dz > 0 ? 1 : -1;
  const tdx = r.dx !== 0 ? Math.abs(1 / r.dx) : Infinity;
  const tdz = r.dz !== 0 ? Math.abs(1 / r.dz) : Infinity;
  let tmx = r.dx !== 0 ? t0 + ((r.dx > 0 ? cx + 1 - x : x - cx) * tdx) : Infinity;
  let tmz = r.dz !== 0 ? t0 + ((r.dz > 0 ? cz + 1 - z : z - cz) * tdz) : Infinity;
  let ta = t0;
  for (let guard = 0; guard < 100000 && ta <= tEnd; guard++) {
    const tb = Math.min(tmx, tmz, tEnd);
    const h = cellTop(L, cx, cz);
    const ya = r.oy + r.dy * ta;
    const hit = (t: number): GroundHit => {
      x = r.ox + r.dx * t;
      z = r.oz + r.dz * t;
      return { t, x, y: r.oy + r.dy * t, z, cx, cz, inGrid: inGrid(L, cx, cz) };
    };
    if (ya <= h + 1e-9) return hit(ta); // entering through the side wall of a higher cell
    if (r.dy < 0) {
      const th = (h - r.oy) / r.dy;
      if (th <= tb) {
        const g = hit(th);
        g.y = h;
        return g;
      }
    }
    ta = tb;
    if (tmx < tmz) {
      cx += stepX;
      tmx += tdx;
    } else {
      cz += stepZ;
      tmz += tdz;
    }
  }
  return null;
}

/** Slab test; returns the entry t (or 0 if the origin is inside), or null. */
export function rayBox(r: Ray, b: Box): number | null {
  let tmin = -Infinity;
  let tmax = Infinity;
  const o = [r.ox, r.oy, r.oz];
  const d = [r.dx, r.dy, r.dz];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-12) {
      if (o[i] < b.min[i] || o[i] > b.max[i]) return null;
      continue;
    }
    let t1 = (b.min[i] - o[i]) / d[i];
    let t2 = (b.max[i] - o[i]) / d[i];
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  if (tmax < 0) return null;
  return Math.max(0, tmin);
}

/** Base (highest elevation under the footprint) of a building. */
export function buildingBase(L: PortLayout, b: Pick<Building, 'x' | 'z' | 'w' | 'd'>): number {
  let base = -Infinity;
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) if (inGrid(L, x, z)) base = Math.max(base, L.elevation[z][x]);
  return base === -Infinity ? 0 : base;
}

/** Approximate pick volume of a building (walls + roof). */
export function buildingBox(L: PortLayout, b: Building): Box {
  const base = buildingBase(L, b);
  const roof = b.roof === 'flat' ? 0.6 : Math.min(b.w, b.d) * 0.45 + 0.4;
  return { min: [b.x - 0.1, base - 0.3, b.z - 0.1], max: [b.x + b.w + 0.1, base + b.floors * b.floorHeight + roof, b.z + b.d + 0.1] };
}

/** Approximate heights of cell props for picking. */
const PROP_HEIGHT: Record<string, number> = { lantern: 2.9, tree: 3.2, stall: 2.2, barrel: 0.8, bollard: 0.5, wall: 1.8, tower: 4, fountain: 1.4, well: 1.3, jars: 0.9 };

export function propBox(L: PortLayout, i: number): Box {
  const p = L.props[i];
  if (isBoatProp(p)) {
    const hl = p.length / 2;
    const hb = p.beam / 2;
    const [ex, ez] = p.heading === 'x' ? [hl, hb] : [hb, hl];
    return { min: [p.x - ex, -0.6, p.z - ez], max: [p.x + ex, 0.7, p.z + ez] };
  }
  // wall / roof / span props: around their anchors (a sign hangs 2.6 up the wall, a line between two houses)
  if (isAnchoredProp(p)) {
    const ab = anchoredBox(L, p);
    if (ab) return ab;
  }
  const h = inGrid(L, p.x, p.z) ? L.elevation[p.z][p.x] : 0;
  const ht = p.type === 'crate' ? 0.75 * (p.stack ?? 1) : (PROP_HEIGHT[p.type] ?? 1);
  // rect props: their whole footprint; free / wall / roof / span props: a unit box at their (anchor) cell
  const f = propFootprint(p) ?? { x: Math.floor(p.x), z: Math.floor(p.z), w: 1, d: 1 };
  return { min: [f.x + 0.12, h, f.z + 0.12], max: [f.x + f.w - 0.12, h + ht, f.z + f.d - 0.12] };
}

export function npcBox(L: PortLayout, i: number): Box {
  const n = L.npcs[i];
  const h = inGrid(L, n.x, n.z) ? L.elevation[n.z][n.x] : 0;
  return { min: [n.x + 0.2, h, n.z + 0.2], max: [n.x + 0.8, h + 1.75, n.z + 0.8] };
}

export function spawnBox(L: PortLayout): Box {
  const { x, z } = L.spawn;
  const cx = Math.floor(x);
  const cz = Math.floor(z);
  const h = inGrid(L, cx, cz) ? L.elevation[cz][cx] : 0;
  return { min: [x - 0.3, h, z - 0.3], max: [x + 0.3, h + 1.2, z + 0.3] };
}

export function stairsBox(L: PortLayout, i: number): Box {
  const s = L.stairs[i];
  const h = L.elevation[s.z]?.[s.x] ?? 0;
  return { min: [s.x, h, s.z], max: [s.x + 1, h + s.height, s.z + 1] };
}

/** Box of any pickable (for selection outlines and framing). */
export function boxOf(L: PortLayout, t: Pickable): Box | null {
  switch (t.kind) {
    case 'building': {
      const b = L.buildings.find((q) => q.id === t.id);
      return b ? buildingBox(L, b) : null;
    }
    case 'prop':
      return L.props[t.index] ? propBox(L, t.index) : null;
    case 'npc':
      return L.npcs[t.index] ? npcBox(L, t.index) : null;
    case 'stairs':
      return L.stairs[t.index] ? stairsBox(L, t.index) : null;
    case 'spawn':
      return spawnBox(L);
  }
}

/** Nearest object along the ray (buildings, props incl. boats, NPCs, spawn marker). Stairs come from the ground hit. */
export function pickObject(L: PortLayout, r: Ray): ObjectHit | null {
  let best: ObjectHit | null = null;
  const consider = (b: Box, target: Pickable) => {
    const t = rayBox(r, b);
    if (t !== null && (!best || t < best.t)) best = { t, target };
  };
  L.buildings.forEach((b) => consider(buildingBox(L, b), { kind: 'building', id: b.id }));
  L.props.forEach((p, i) => {
    if (!isAnchoredProp(p)) return consider(propBox(L, i), { kind: 'prop', index: i });
    const t = pickAnchored(L, i, r);
    if (t !== null && (!best || t < best.t)) best = { t, target: { kind: 'prop', index: i } };
  });
  L.npcs.forEach((_, i) => consider(npcBox(L, i), { kind: 'npc', index: i }));
  consider(spawnBox(L), { kind: 'spawn' });
  return best;
}

/** What a click hits: the nearest object in front of the ground, else stairs on the hit cell, else nothing. */
export function pick(L: PortLayout, r: Ray): { ground: GroundHit | null; target: Pickable | null } {
  const ground = pickGround(L, r);
  const obj = pickObject(L, r);
  if (obj && (!ground || obj.t <= ground.t + 1e-6)) return { ground, target: obj.target };
  if (ground && ground.inGrid) {
    const si = L.stairs.findIndex((s) => s.x === ground.cx && s.z === ground.cz);
    if (si >= 0) return { ground, target: { kind: 'stairs', index: si } };
  }
  return { ground, target: null };
}

/** Intersection of the ray with a horizontal plane y = h. */
export function rayPlaneY(r: Ray, h: number): { x: number; z: number; t: number } | null {
  if (Math.abs(r.dy) < 1e-12) return null;
  const t = (h - r.oy) / r.dy;
  if (t < 0) return null;
  return { x: r.ox + r.dx * t, z: r.oz + r.dz * t, t };
}
