// Anchors of wall / roof / span props for the designer: which building wall (or fortification
// face) a ray points at, as an anchor {building | prop, side, t, h}; the world point of an anchor;
// the sagging preview of a span; picking of anchored props; zh descriptions. Pure: no DOM /
// three.js; unit-tested under node.
// Positions come only from the layout module (spanEndPoint / anchorPoint) and validity only from
// the validator (tryOps), so this stays right while the anchor schema grows. Every "what kind of
// anchor is this" test lives here.
import { buildingBase, propFootprint, spanEndPoint, wallHeight, type AnchorPoint, type Building, type PortLayout, type Prop, type SpanAnchor } from '../port/layout.ts';
import { propInfo, propOccluderHeight, type PropTypeInfo } from '../port/styles.ts';
import { propDef } from '../props/registry.ts';
import { rayBox, type Ray } from './picking.ts';

/** A wall / roof anchor as the designer builds it (building or fortification-prop face). */
export type FaceAnchor = { building: string; side: Side5; t: number; h: number } | { prop: string; side: Side5; t: number; h: number };
export type Side5 = 'north' | 'south' | 'east' | 'west' | 'roof';
/** Any span end the designer builds: a face anchor or a pole. */
export type EndAnchor = FaceAnchor | { x: number; z: number; h: number };

export const isPole = (a: unknown): a is { x: number; z: number; h: number } => !!a && typeof a === 'object' && !('building' in a) && !('prop' in a);
export const onBuilding = (a: unknown): a is { building: string; side: Side5; t: number; h: number } => !!a && typeof a === 'object' && 'building' in a;
export const onProp = (a: unknown): a is { prop: string; side: Side5; t: number; h: number } => !!a && typeof a === 'object' && 'prop' in a;

/** Fortification faces of a type (wall / gate / tower), when the registry declares them. */
export function facesOf(type: string): { half: number } | undefined {
  try {
    return (propInfo(type) as PropTypeInfo & { faces?: { half: number } }).faces;
  } catch {
    return undefined;
  }
}

const round = (v: number, step: number) => Math.round(v / step) * step;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const fix = (v: number) => +v.toFixed(3);

/** Entry face of a ray into an axis-aligned box: t and the face (axis 0 x, 1 y, 2 z; sign = the face's outward normal). */
export function rayEntry(r: Ray, min: [number, number, number], max: [number, number, number]): { t: number; axis: 0 | 1 | 2; sign: 1 | -1 } | null {
  let tmin = -Infinity;
  let tmax = Infinity;
  let axis: 0 | 1 | 2 = 0;
  let sign: 1 | -1 = 1;
  const o = [r.ox, r.oy, r.oz];
  const d = [r.dx, r.dy, r.dz];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-12) {
      if (o[i] < min[i] || o[i] > max[i]) return null;
      continue;
    }
    const t1 = (min[i] - o[i]) / d[i];
    const t2 = (max[i] - o[i]) / d[i];
    const near = Math.min(t1, t2);
    if (near > tmin) {
      tmin = near;
      axis = i as 0 | 1 | 2;
      sign = d[i] > 0 ? -1 : 1;
    }
    tmax = Math.min(tmax, Math.max(t1, t2));
    if (tmin > tmax) return null;
  }
  if (tmax < 0 || tmin < 0) return null;
  return { t: tmin, axis, sign };
}

export interface FaceHit {
  /** ray parameter of the hit */
  t: number;
  /** the anchor at the hit (t rounded to 0.05; h = `hWall` for walls, the roof's h for roofs) */
  anchor: FaceAnchor;
  /** what it hangs on (zh) */
  what: string;
  /** wall top above the base (walls: h limit; roofs: lower h limit) */
  top: number;
  base: number;
}

/** Approximate roof rise of a building above its wall top (picking only). */
const roofRise = (b: Building) => (b.roof === 'flat' ? 0.6 : Math.min(b.w, b.d) * 0.45 + 0.4);

/**
 * The building wall / roof (or fortification face) a ray points at. `want`: 'wall' only vertical
 * faces, 'roof' only roofs. `h`: the height to put on a wall anchor (clamped to the wall);
 * `roofH`: height above the wall top for a roof anchor. `groundT`: the ground hit's t — faces
 * behind the ground are ignored.
 */
export function faceHit(L: PortLayout, r: Ray, want: 'wall' | 'roof', h: number, roofH: number, groundT = Infinity): FaceHit | null {
  let best: FaceHit | null = null;
  const consider = (hit: FaceHit) => {
    if (hit.t <= groundT + 1e-6 && (!best || hit.t < best.t)) best = hit;
  };
  for (const b of L.buildings) {
    const base = buildingBase(L, b);
    const top = wallHeight(b);
    const label = b.name ? `${b.name}（${b.id}）` : b.id;
    // the wall prism
    const e = rayEntry(r, [b.x, base, b.z], [b.x + b.w, base + top, b.z + b.d]);
    const roofE = rayEntry(r, [b.x, base + top, b.z], [b.x + b.w, base + top + roofRise(b), b.z + b.d]);
    if (want === 'wall') {
      const wall = (side: Side5, t: number, at: number) => consider({ t: at, anchor: { building: b.id, side, t: fix(clamp(round(t, 0.05), 0, 1)), h: fix(clamp(h, 0, top)) }, what: `建筑 ${label}`, top, base });
      if (e && e.axis !== 1) {
        const px = r.ox + r.dx * e.t;
        const pz = r.oz + r.dz * e.t;
        const side: Side5 = e.axis === 0 ? (e.sign < 0 ? 'west' : 'east') : e.sign < 0 ? 'north' : 'south';
        wall(side, e.axis === 0 ? (pz - b.z) / b.d : (px - b.x) / b.w, e.t);
      } else if (roofE ?? e) {
        // pointing at the roof: the wall whose eave is nearest (east / west walls are edge-on from
        // the default camera, so this is how they are reached)
        const tt = (base + top - r.oy) / r.dy;
        const px = r.ox + r.dx * tt;
        const pz = r.oz + r.dz * tt;
        const d = [
          ['west', px - b.x],
          ['east', b.x + b.w - px],
          ['north', pz - b.z],
          ['south', b.z + b.d - pz],
        ] as const;
        const [side, dist] = [...d].sort((p, q) => p[1] - q[1])[0];
        if (dist > -0.3 && dist < Math.min(1.2, Math.min(b.w, b.d) / 2)) wall(side, side === 'west' || side === 'east' ? (pz - b.z) / b.d : (px - b.x) / b.w, (roofE ?? e)!.t);
      }
    }
    const re = roofE ?? (e && e.axis === 1 ? e : null);
    if (re && want === 'roof') {
      const px = r.ox + r.dx * re.t;
      const pz = r.oz + r.dz * re.t;
      const t = b.ridge === 'x' ? (px - b.x) / b.w : (pz - b.z) / b.d;
      consider({ t: re.t, anchor: { building: b.id, side: 'roof', t: fix(clamp(round(t, 0.05), 0, 1)), h: fix(top + clamp(roofH, 0, 8)) }, what: `建筑 ${label}`, top, base });
    }
  }
  // fortification pieces with faces (wall / gate / tower), addressed by prop id
  L.props.forEach((p, i) => {
    const f = facesOf(p.type);
    if (!f) return;
    const g = L.elevation[p.z]?.[p.x] ?? 0;
    const top = propOccluderHeight(p.type, L.style) ?? 3;
    const cx = p.x + 0.5;
    const cz = p.z + 0.5;
    const e = rayEntry(r, [cx - f.half, g, cz - f.half], [cx + f.half, g + top, cz + f.half]);
    if (!e) return;
    const id = p.id ?? `@${i}`;
    const what = `${propInfo(p.type).label} ${p.id ?? `${p.x},${p.z}`}`;
    if (e.axis === 1) {
      if (want !== 'roof') return;
      const px = r.ox + r.dx * e.t;
      consider({ t: e.t, anchor: { prop: id, side: 'roof', t: fix(clamp(round((px - (cx - f.half)) / (2 * f.half), 0.05), 0, 1)), h: fix(top + clamp(roofH, 0, 8)) }, what, top, base: g });
      return;
    }
    if (want !== 'wall') return;
    const px = r.ox + r.dx * e.t;
    const pz = r.oz + r.dz * e.t;
    const side: Side5 = e.axis === 0 ? (e.sign < 0 ? 'west' : 'east') : e.sign < 0 ? 'north' : 'south';
    const t = e.axis === 0 ? (pz - (cz - f.half)) / (2 * f.half) : (px - (cx - f.half)) / (2 * f.half);
    consider({ t: e.t, anchor: { prop: id, side, t: fix(clamp(round(t, 0.05), 0, 1)), h: fix(clamp(h, 0, top)) }, what, top, base: g });
  });
  return best;
}

/**
 * A face anchor on a fortification piece without an id is written `@<index>` by faceHit; this
 * turns it into the {at: [x, z]} form addProp / updateProp accept (the op gives the piece an id),
 * or into {prop: id} when it has one. Building anchors pass through.
 */
export function anchorForOp(L: PortLayout, a: EndAnchor): Record<string, unknown> {
  if (onProp(a) && a.prop.startsWith('@')) {
    const p = L.props[Number(a.prop.slice(1))];
    const { prop: _p, ...rest } = a;
    return { at: [p.x, p.z], ...rest };
  }
  return { ...a };
}

/** World point of an anchor (null if what it hangs on is gone). */
export function endPoint(L: PortLayout, a: EndAnchor | SpanAnchor): AnchorPoint | null {
  if (onProp(a) && a.prop.startsWith('@')) {
    const p = L.props[Number(a.prop.slice(1))];
    const f = p && facesOf(p.type);
    if (!p || !f) return null;
    const g = L.elevation[p.z]?.[p.x] ?? 0;
    const cx = p.x + 0.5;
    const cz = p.z + 0.5;
    const along = -f.half + a.t * 2 * f.half;
    const y = g + a.h;
    if (a.side === 'north') return { x: cx + along, y, z: cz - f.half, nx: 0, nz: -1, cell: [p.x, p.z - 1] };
    if (a.side === 'south') return { x: cx + along, y, z: cz + f.half, nx: 0, nz: 1, cell: [p.x, p.z + 1] };
    if (a.side === 'west') return { x: cx - f.half, y, z: cz + along, nx: -1, nz: 0, cell: [p.x - 1, p.z] };
    if (a.side === 'east') return { x: cx + f.half, y, z: cz + along, nx: 1, nz: 0, cell: [p.x + 1, p.z] };
    return { x: cx + along, y, z: cz, nx: 0, nz: 0, cell: [p.x, p.z] };
  }
  try {
    return spanEndPoint(L, a as SpanAnchor);
  } catch {
    return null;
  }
}

/** Pole anchor at a cell. */
export const poleAt = (x: number, z: number, h: number): EndAnchor => ({ x, z, h: fix(clamp(h, 0.1, 6)) });

/** Sag of a span type's rope (its catenary part), default 0.25. */
export function spanSag(type: string): number {
  const d = propDef(type);
  const c = d?.parts?.find((p) => p.shape === 'catenary');
  return c?.sag ?? 0.25;
}

/** Points of a sagging line between two world points (parabola, sag at the middle). */
export function sagPoints(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }, sag: number, n = 16): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    out.push([a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u - sag * 4 * u * (1 - u), a.z + (b.z - a.z) * u]);
  }
  return out;
}

/** Horizontal length of a span between two end points. */
export const spanLen = (a: AnchorPoint, b: AnchorPoint) => Math.hypot(b.x - a.x, b.z - a.z);

/** The anchors of a placed prop: [attach] for wall / roof, the two ends for span, [] otherwise. */
export function anchorsOf(p: Prop): SpanAnchor[] {
  if (p.span) return [...p.span];
  if (p.attach) return [p.attach];
  return [];
}

const SIDE_ZH: Record<string, string> = { north: '北墙', south: '南墙', east: '东墙', west: '西墙', roof: '屋顶' };

/** zh description of an anchor: "建筑 海关（alfandega）南墙 · 位置 0.12 · 高 2.6". */
export function describeAnchor(L: PortLayout, a: EndAnchor | SpanAnchor): string {
  if (isPole(a)) return `立杆 ${a.x},${a.z} · 高 ${a.h}`;
  let what: string;
  if (onBuilding(a)) {
    const b = L.buildings.find((q) => q.id === a.building);
    what = `建筑 ${b?.name ? `${b.name}（${a.building}）` : a.building}`;
  } else if (onProp(a)) {
    const p = a.prop.startsWith('@') ? L.props[Number(a.prop.slice(1))] : L.props.find((q) => q.id === a.prop);
    what = p ? `${propInfo(p.type).label} ${p.id ?? `${p.x},${p.z}`}` : a.prop;
  } else what = '?';
  const s = a as { side: string; t: number; h: number };
  return `${what} ${SIDE_ZH[s.side] ?? s.side} · 位置 ${s.t} · 高 ${s.h}`;
}

/** Name of the building / piece an anchor hangs on (for "哪些道具挂在它上面"). */
export function hangsOn(a: SpanAnchor): { building?: string; prop?: string } {
  if (onBuilding(a)) return { building: a.building };
  if (onProp(a)) return { prop: a.prop };
  return {};
}

/** Props anchored on a building (attach or either span end). */
export function propsOnBuilding(L: PortLayout, id: string): Prop[] {
  return L.props.filter((p) => anchorsOf(p).some((a) => onBuilding(a) && a.building === id));
}

// ---------------- picking anchored props ----------------

/** Closest approach of a ray to a segment: the ray t and the distance (null if behind the eye). */
export function raySegment(r: Ray, a: [number, number, number], b: [number, number, number]): { t: number; dist: number; u: number } | null {
  const d1 = [r.dx, r.dy, r.dz];
  const d2 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const w = [r.ox - a[0], r.oy - a[1], r.oz - a[2]];
  const dot = (p: number[], q: number[]) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const A = dot(d1, d1);
  const B = dot(d1, d2);
  const C = dot(d2, d2);
  const D = dot(d1, w);
  const E = dot(d2, w);
  const den = A * C - B * B;
  let u = den > 1e-12 ? (A * E - B * D) / den : 0;
  u = clamp(u, 0, 1);
  const t = (B * u - D) / A;
  if (t < 0) return null;
  const p = [r.ox + d1[0] * t, r.oy + d1[1] * t, r.oz + d1[2] * t];
  const q = [a[0] + d2[0] * u, a[1] + d2[1] * u, a[2] + d2[2] * u];
  return { t, dist: Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), u };
}

/** Pick box of a wall / roof prop: around its anchor point, sticking out of the wall. Null if unresolved. */
export function anchoredBox(L: PortLayout, p: Prop): { min: [number, number, number]; max: [number, number, number] } | null {
  if (p.span) {
    const a = endPoint(L, p.span[0]);
    const b = endPoint(L, p.span[1]);
    if (!a || !b) return null;
    const sag = spanSag(p.type);
    return { min: [Math.min(a.x, b.x) - 0.15, Math.min(a.y, b.y) - sag - 0.6, Math.min(a.z, b.z) - 0.15], max: [Math.max(a.x, b.x) + 0.15, Math.max(a.y, b.y) + 0.15, Math.max(a.z, b.z) + 0.15] };
  }
  if (!p.attach) return null;
  const a = endPoint(L, p.attach);
  if (!a) return null;
  if ((p.attach as { side: string }).side === 'roof') return { min: [a.x - 0.4, a.y - 0.2, a.z - 0.4], max: [a.x + 0.4, a.y + 1.4, a.z + 0.4] };
  // a box in front of the wall: 0.9 out, 0.9 wide, from 1.1 below the anchor to 0.3 above
  const ox = a.nx * 0.9;
  const oz = a.nz * 0.9;
  const wx = a.nx === 0 ? 0.45 : 0;
  const wz = a.nz === 0 ? 0.45 : 0;
  return { min: [Math.min(a.x, a.x + ox) - wx, a.y - 1.1, Math.min(a.z, a.z + oz) - wz], max: [Math.max(a.x, a.x + ox) + wx, a.y + 0.3, Math.max(a.z, a.z + oz) + wz] };
}

/** Ray hit of an anchored prop: span by distance to its line (0.35), wall / roof by its box. */
export function pickAnchored(L: PortLayout, i: number, r: Ray): number | null {
  const p = L.props[i];
  if (p.span) {
    const a = endPoint(L, p.span[0]);
    const b = endPoint(L, p.span[1]);
    if (!a || !b) return null;
    const pts = sagPoints(a, b, spanSag(p.type), 8);
    let best: number | null = null;
    for (let k = 0; k < pts.length - 1; k++) {
      const s = raySegment(r, pts[k], pts[k + 1]);
      if (s && s.dist < 0.35 && (best === null || s.t < best)) best = s.t;
    }
    return best;
  }
  const box = anchoredBox(L, p);
  return box ? rayBox(r, box) : null;
}

/** Which end of a span the ray is nearer to (for dragging one end). */
export function nearerEnd(L: PortLayout, p: Prop, r: Ray): 0 | 1 {
  if (!p.span) return 0;
  const a = endPoint(L, p.span[0]);
  const b = endPoint(L, p.span[1]);
  if (!a || !b) return 0;
  const s = raySegment(r, [a.x, a.y, a.z], [b.x, b.y, b.z]);
  return s && s.u > 0.5 ? 1 : 0;
}

/** True when a prop occupies cells (the rect / cell footprint), for "where it stands" text. */
export const cellsOf = (p: Prop) => propFootprint(p);
