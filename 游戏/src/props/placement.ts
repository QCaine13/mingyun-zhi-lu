// Where a placed prop is in the world: the frame the part builder (src/port/build/propDef.ts)
// emits a definition's parts in. Pure (no three.js): the same numbers the port validator checks
// (anchorPoint / spanEndPoint in src/port/layout.ts), so geometry and validation cannot disagree.
import { anchorText, isBuildingAnchor, propFootprint, spanEndPoint, type AnchorPoint, type PortLayout, type Prop, type StyleId } from '../port/layout.ts';
import { propInfo, type PlacementKind } from '../port/styles.ts';

export type V3 = [number, number, number];

/**
 * The local frame of one placed prop. A part at local `at` = [ax, ay, az] sits at world
 * origin + right * ax + up * ay + out * az (up = +y). Conventions:
 * - cell / rect / roof / free-water: origin = centre of the footprint cell(s) (free: the centre;
 *   roof: the anchor point) at ground height (free: water level 0; roof: base + h); with rot 0,
 *   right = +x (east) and out = +z (south); `rot` turns both about +y like three.js rotation.y
 *   (90 = right points north).
 * - wall: origin = the anchor point on the wall face (base + h); out = the wall's outward normal,
 *   right = to the right of someone facing the wall from outside.
 * - span: origin = the first end; `ends` holds both end points (world), out = horizontal unit
 *   vector from end 0 to end 1, right = out turned -90° about +y.
 */
export interface ResolvedPlacement {
  kind: PlacementKind;
  origin: V3;
  right: V3;
  out: V3;
  /** cell / rect: the occupied cells */
  footprint: { x: number; z: number; w: number; d: number } | null;
  /** span: both end points (world) */
  ends: [AnchorPoint, AnchorPoint] | null;
  /** regional style the prop is built in: the building's style for wall / roof props, else the port's */
  style: StyleId;
  /** deterministic per-placement seed (position based; use it for tints, variants, phases) */
  seed: number;
}

const rotY = (v: V3, deg: number): V3 => {
  const t = (deg * Math.PI) / 180;
  const c = Math.round(Math.cos(t) * 1e9) / 1e9;
  const s = Math.round(Math.sin(t) * 1e9) / 1e9;
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
};
const seedOf = (x: number, y: number, z: number) => {
  const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return Math.floor((h - Math.floor(h)) * 0x7fffffff);
};

/** Resolves a validated prop of a validated layout. Throws if an anchor's building is missing (validation prevents it). */
export function resolvePlacement(L: PortLayout, p: Prop): ResolvedPlacement {
  const info = propInfo(p.type);
  const kind = info.placement;
  const rot = p.rot ?? 0;
  if (kind === 'span') {
    if (!p.span) throw new Error(`span prop ${p.id ?? p.type} has no span`);
    const a = spanEndPoint(L, p.span[0]);
    const b = spanEndPoint(L, p.span[1]);
    if (!a || !b) throw new Error(`span prop ${p.id ?? p.type}: an anchor building does not exist`);
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const out: V3 = [(b.x - a.x) / len, 0, (b.z - a.z) / len];
    const s0 = p.span[0];
    const bld = isBuildingAnchor(s0) ? L.buildings.find((q) => q.id === s0.building) : undefined;
    return { kind, origin: [a.x, a.y, a.z], right: [out[2], 0, -out[0]], out, footprint: null, ends: [a, b], style: bld?.style ?? L.style, seed: seedOf(a.x + b.x, a.y, a.z + b.z) };
  }
  if (kind === 'wall' || kind === 'roof') {
    if (!p.attach) throw new Error(`${kind} prop ${p.id ?? p.type} has no attach`);
    const at = spanEndPoint(L, p.attach);
    if (!at) throw new Error(`${kind} prop ${p.id ?? p.type}: its anchor (${anchorText(p.attach)}) does not resolve`);
    const a = p.attach;
    const style = (isBuildingAnchor(a) ? L.buildings.find((q) => q.id === a.building)?.style : undefined) ?? L.style;
    if (kind === 'roof') return { kind, origin: [at.x, at.y, at.z], right: rotY([1, 0, 0], rot), out: rotY([0, 0, 1], rot), footprint: null, ends: null, style, seed: seedOf(at.x, at.y, at.z) };
    return { kind, origin: [at.x, at.y, at.z], right: [at.nz, 0, -at.nx], out: [at.nx, 0, at.nz], footprint: null, ends: null, style, seed: seedOf(at.x, at.y, at.z) };
  }
  if (kind === 'free-water') return { kind, origin: [p.x, 0, p.z], right: [1, 0, 0], out: [0, 0, 1], footprint: null, ends: null, style: L.style, seed: seedOf(p.x, 0, p.z) };
  const f = propFootprint(p) ?? { x: p.x, z: p.z, w: 1, d: 1 };
  let g = -Infinity;
  for (let z = f.z; z < f.z + f.d; z++) for (let x = f.x; x < f.x + f.w; x++) g = Math.max(g, L.elevation[z]?.[x] ?? 0);
  return { kind, origin: [f.x + f.w / 2, g === -Infinity ? 0 : g, f.z + f.d / 2], right: rotY([1, 0, 0], rot), out: rotY([0, 0, 1], rot), footprint: f, ends: null, style: L.style, seed: seedOf(f.x, 0, f.z) };
}
