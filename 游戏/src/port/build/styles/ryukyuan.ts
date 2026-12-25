// Ryukyuan style — Naha about 1700, port of the kingdom that sent tribute to China and answered to Satsuma.
// Low thatched houses of boards or split bamboo behind a row of eave posts set on stones (commoners were not
// allowed tiles); red tiled roofs with every joint bedded in thick white lime, for offices, temples and the
// rich; walls of close-fitted grey-white coral limestone with rounded, upturned corners; vermilion offices
// on stone platforms; a red gate of four columns under two small roofs; harbour forts of curved ramparts
// round one tiled house; granaries on legs. No pottery lions on the roofs: those came later.
//
// All of it is drawn from general knowledge, not from surveyed buildings. Roof numbers and everything that
// stands on the roofs come from ryukyuanShape.ts, which heights.ts measures too.
import * as THREE from 'three';
import { ATLAS, ATLAS_H, ATLAS_W } from '../../../art/atlas';
import { RY, type Rect, type RyPlan, type RyRoof, bendOf, isFort, roundOf, ryPlan, ryukyuanShape, thatchAt } from '../../ryukyuanShape';
import { type Geo, type Tint, type V3, box, cylinder, norm } from '../../kit';
import type { Building } from '../../layout';
import { propOccluderHeight } from '../../styles';
import { adecal, asz, bays, crates, doorAt, flagpole, plinth, shipyardShed, surf, timberStack, towerPlan, walls, windowAt } from '../common';
import { type Face, arcBlock, archBay, disc, dome, facesOf, fbox, fp, pitchedRoof, ring } from '../geom';
import { drawMasses, frustum } from '../massDraw';
import type { MatKey } from '../materials';
import { SIGN_SWAY } from '../motion';
import { isFortification, jars, wallLinks } from '../props';
import { cellSeed } from '../seed';
import type { BCtx, Part, PortCtx, StyleKit, StyleParts, Surface } from '../types';
import { treeOf } from '../types';
import { japanese } from './japanese';
import { thatchStall } from './swahili';

// ---------------- palette ----------------
const POST: Surface = { mat: 'wood', tint: [0.34, 0.22, 0.15] };
const BROWN: Surface = { mat: 'wood', tint: [0.5, 0.35, 0.23] };
const PALEWOOD: Surface = { mat: 'wood', tint: [0.74, 0.6, 0.44] };
const RED: Surface = { mat: 'wood', tint: [0.78, 0.17, 0.09] };
const DEEPRED: Surface = { mat: 'wood', tint: [0.5, 0.11, 0.07] };
const LIME: Surface = { mat: 'limewash', tint: [1.03, 1.01, 0.96] };
/** close-fitted coral limestone, weathered and fresh */
const CORAL: Surface = { mat: 'ashlar', tint: [1.13, 1.18, 1.22] };
const PALECORAL: Surface = { mat: 'ashlar', tint: [1.3, 1.33, 1.33] };
const BAMBOO: Surface = { mat: 'palmRib', tint: [1.25, 1.18, 0.88] };
const POLE: Surface = { mat: 'wood', tint: [0.78, 0.72, 0.4] };
const BRONZE: Surface = { mat: 'wood', tint: [0.2, 0.34, 0.28] };
const REDTILE: Surface = { mat: 'cnTile', tint: [1.3, 0.86, 0.72] };
const GREYTILE: Surface = { mat: 'cnTileGrey', tint: [0.95, 0.95, 0.97] };
const GLAZED: Surface = { mat: 'cnTileGrey', tint: [0.75, 1.25, 1.05] };
/** thatch from new straw to old */
const STRAWS: Tint[] = [[1.32, 1.17, 0.9], [1.12, 1.03, 0.86], [1.42, 1.22, 0.86], [1.2, 1.12, 0.98]];
const BOARDS: Tint[] = [[0.66, 0.52, 0.38], [0.54, 0.41, 0.29], [0.74, 0.62, 0.47], [0.6, 0.5, 0.4]];

type KFn = (m: MatKey, t?: Tint) => Geo;
const ks = (K: KFn, s: Surface) => K(s.mat, s.tint);
const thatched = (b: Building) => b.roofTile === 'plastered';
const tileOf = (b: Building): Surface => (b.roofTile === 'slate' ? GREYTILE : b.roofTile === 'glazed' ? GLAZED : REDTILE);
const strawOf = (c: BCtx): Surface => ({ mat: 'makuti', tint: STRAWS[c.ch.accent] });

type Plan = 'town' | 'store' | 'granary' | 'hall' | 'gatehouse' | 'bell' | 'fort' | 'yard';
function planOf(b: Building): Plan {
  const k = b.kind;
  if (k === 'shipyard') return 'yard';
  if (k === 'warehouse') return b.wall === 'timber' || b.wall === 'adobe' ? 'granary' : 'store';
  if (k === 'landmark') return isFort(b) ? 'fort' : b.features.includes('belltower') ? 'bell' : 'gatehouse';
  return k === 'temple' || k === 'palace' || k === 'harbor' || k === 'guild' ? 'hall' : 'town';
}
const plans = new WeakMap<BCtx, RyPlan>();
const plan = (c: BCtx): RyPlan => {
  let p = plans.get(c);
  if (!p) plans.set(c, (p = ryPlan(c.b, towerPlan(c), c.base)));
  return p;
};
/** offices are vermilion, temples plain wood */
const timberOf = (c: BCtx): Surface => (c.b.kind === 'temple' ? BROWN : planOf(c.b) === 'town' || planOf(c.b) === 'store' ? POST : RED);
const litter = (c: BCtx) => c.b.litWindows && c.r() < 0.8;
const front3 = (c: BCtx) => [c.F.south, c.F.east, c.F.west];
/** a side wall standing against the next house has no openings */
const free = (c: BCtx, f: Face): boolean => { const p = fp(f, f.len / 2, 0, 0.5); return !c.P.buildingAt(Math.floor(p[0]), Math.floor(p[2])); };
/** walls end inside the roof: level with H they would show through at the wall line */
const wallTop = (c: BCtx) => c.H - (plan(c).thatch ? 0.16 : c.b.roof === 'shed' ? 0.03 : 0.07);

// ---------------- small geometry ----------------
/** a bar from p to q (bottom centre line), w wide and h high */
function bar(g: Geo, p: V3, q: V3, w: number, h: number): void {
  const d = norm([q[0] - p[0], 0, q[2] - p[2]]), s: V3 = [(-d[2] * w) / 2, 0, (d[0] * w) / 2], L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
  const o = (v: V3, k: number, y: number): V3 => [v[0] + s[0] * k, v[1] + y, v[2] + s[2] * k];
  for (const k of [1, -1]) g.quad(o(p, k, 0), o(q, k, 0), o(q, k, h), o(p, k, h), [[0, 0], [L, 0], [L, h], [0, h]], [s[0] * k, 0, s[2] * k], [0.8, 0.8, 1, 1]);
  g.quad(o(p, 1, h), o(q, 1, h), o(q, -1, h), o(p, -1, h), [[0, 0], [L, 0], [L, w], [0, w]], [0, 1, 0]);
  for (const [v, sg] of [[p, -1], [q, 1]] as const) g.quad(o(v, 1, 0), o(v, -1, 0), o(v, -1, h), o(v, 1, h), [[0, 0], [w, 0], [w, h], [0, h]], [d[0] * sg, 0, d[2] * sg], [0.8, 0.8, 1, 1]);
}
/** part of an atlas picture (texels from its left and foot) filling a piece of a face */
function patch(g: Geo, f: Face, t0: number, t1: number, y0: number, y1: number, d: number, id: string): void {
  const r = ATLAS[id], u0 = r.x / ATLAS_W, u1 = (r.x + (t1 - t0) * 16) / ATLAS_W, v0 = 1 - (r.y + r.h) / ATLAS_H, v1 = v0 + ((y1 - y0) * 16) / ATLAS_H;
  g.quad(fp(f, t0, y0, d), fp(f, t1, y0, d), fp(f, t1, y1, d), fp(f, t0, y1, d), [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], f.n);
}
/** a row of panels between two points, cut to fit, with posts between them */
function panels(c: BCtx, f: Face, t0: number, t1: number, y0: number, ids: string[], d: number, post: Surface, lit = c.b.litWindows): void {
  const { w, h } = asz(ids[0]), len = t1 - t0;
  if (len < 0.45) return;
  const n = Math.max(1, Math.ceil(len / w - 0.15)), s = Math.min(w, len / n);
  for (let i = 0; i < n; i++) { const t = t0 + ((i + 0.5) * len) / n; patch(c.K(lit ? 'openLit' : 'open'), f, t - s / 2, t + s / 2, y0, y0 + h, d + 0.012, ids[i % ids.length]); }
  for (let i = 0; i <= n; i++) { const t = t0 + (i * len) / n; fbox(surf(c, post), f, t - 0.055, t + 0.055, y0 - 0.02, y0 + h + 0.04, d - 0.02, d + 0.06); }
  fbox(surf(c, post), f, t0 - 0.05, t1 + 0.05, y0 + h, y0 + h + 0.09, d - 0.02, d + 0.07);
}
/** the runs of a front either side of the door */
const runsOf = (c: BCtx, half: number, edge = 0.1): [number, number][] => (c.doorF === c.front ? [[edge, c.doorT - half], [c.doorT + half, c.front.len - edge]] : [[edge, c.front.len - edge]]);

// ---------------- tiled roofs ----------------
/** pans and cover tiles repeat every 6 texels; the plaster lines lie over the pans */
const TILE = 0.375;
/**
 * The mark of a Ryukyuan roof: the joint beside every row of cover tiles is packed with lime, so white lines run
 * down the slope. `f` is the face of the eave line, `run(t)` how far in the slope reaches there, `sg` the
 * direction the tile texture counts in.
 */
function limeLines(K: KFn, f: Face, yEave: number, pitch: number, run: (t: number) => number, sg = 1): void {
  const g = ks(K, LIME), w = 0.062, k = 0.05, n = norm([f.n[0] * pitch, 1, f.n[2] * pitch]);
  const a = f.a[0] * f.u[0] + f.a[2] * f.u[2], first = (((sg * 0.281 - a) % TILE) + TILE) % TILE;
  const at = (t: number, i: number, up: number): V3 => { const p = fp(f, t, yEave + i * pitch, -i); return [p[0] + n[0] * up, p[1] + n[1] * up, p[2] + n[2] * up]; };
  for (let t = first; t < f.len; t += TILE) {
    const L = run(t);
    if (L < 0.18 || t < 0.08 || t > f.len - 0.08) continue;
    for (const s of [-1, 1]) g.quad(at(t + s * w, 0.01, 0.004), at(t, 0.01, k), at(t, L, k), at(t + s * w, L, 0.004), [[0, 0], [w, 0], [w, L], [0, L]], [n[0] + f.u[0] * s, n[1], n[2] + f.u[2] * s]);
    g.tri(at(t - w, 0.01, -0.01), at(t + w, 0.01, -0.01), at(t, 0.01, k), [[0, 0], [0.12, 0], [0.06, 0.06]], f.n);
  }
}
const EAVE = 0.12;
/** red edge of the tiles along an eave line */
const eaveEdge = (K: KFn, f: Face, y: number, tile: Surface) => ks(K, tile).quad(fp(f, 0, y - 0.09, 0.012), fp(f, f.len, y - 0.09, 0.012), fp(f, f.len, y + 0.01, 0.012), fp(f, 0, y + 0.01, 0.012), [[0, 0], [f.len, 0], [f.len, 0.1], [0, 0.1]], f.n, [0.8, 0.8, 1, 1]);
/** hip line: a bed of plaster with a row of cover tiles on it */
const hipBar = (K: KFn, p: V3, q: V3, tile: Surface, k = 1) => { bar(ks(K, LIME), p, q, 0.22 * k, 0.11 * k); bar(ks(K, tile), [p[0], p[1] + 0.11 * k, p[2]], [q[0], q[1] + 0.11 * k, q[2]], 0.12 * k, 0.06 * k); };

function tileRoof(K: KFn, r: RyRoof, tile: Surface, wood: Surface, gable: Surface): void {
  const p = RY.pitch, o = r.over, alongX = r.x1 - r.x0 >= r.z1 - r.z0, M = (a: number, y: number, q: number): V3 => (alongX ? [a, y, q] : [q, y, a]);
  const a0 = alongX ? r.x0 : r.z0, a1 = alongX ? r.x1 : r.z1, c0 = alongX ? r.z0 : r.x0, c1 = alongX ? r.z1 : r.x1, cm = (c0 + c1) / 2, half = (c1 - c0) / 2, Y = r.H + half * p, ye = r.H - o * p, T = ks(K, tile);
  pitchedRoof({ ...r, form: 'hip', alongX, pitch: p, tile: T, under: ks(K, POST), endWall: null, wallV0: 0, ridgeCap: false, thickness: EAVE });
  const g = r.g ?? half, O = facesOf(r.x0 - o, r.z0 - o, r.x1 + o, r.z1 + o);
  for (const f of Object.values(O)) {
    const end = alongX === (f.side === 'east' || f.side === 'west'), e = (t: number) => Math.min(t, f.len - t);
    limeLines(K, f, ye, p, end ? (t) => Math.min(e(t), g + o) : (t) => (e(t) < g + o - 0.02 ? Math.min(e(t), half + o) : half + o) - 0.05, alongX ? 1 : -1);
    eaveEdge(K, f, ye, tile);
    // rafter ends
    if (f.side !== 'north') for (let t = 0.2; t < f.len - 0.1; t += 0.36) fbox(ks(K, wood), f, t - 0.05, t + 0.05, ye - EAVE - 0.08, ye - EAVE + 0.01, -0.34, -0.04);
  }
  for (const [e, s] of [[a0, 1], [a1, -1]] as const) for (const k of [1, -1]) {
    const c = k > 0 ? c1 : c0, m = M(e + s * 0.25, r.H + 0.25 * p, c - k * 0.25), tip = M(e - s * (o - 0.05), ye + 0.13, c + k * (o - 0.05)), top = M(e + s * g, r.H + g * p, c - k * g);
    hipBar(K, tip, m, tile);
    hipBar(K, m, top, tile);
    if (r.g === null) continue;
    // the main slope runs on past the hip to an upright gable
    const ag = e + s * g, yg = r.H + g * p, w = half - g, up = norm(M(0, p, -k)), foot = M(e, ye, k > 0 ? c1 + o : c0 - o);
    T.triW(M(ag, yg, cm + k * w), M(e + s * half, Y, cm), M(ag, Y, cm), M(k > 0 || !alongX ? 1 : -1, 0, 0), up, 0, foot[0] * up[0] + foot[1] * up[1] + foot[2] * up[2], M(0, 1, k * p));
    bar(ks(K, wood), M(ag - s * 0.06, yg - 0.16, cm + k * w), M(ag - s * 0.06, Y - 0.13, cm), 0.08, 0.17);
    hipBar(K, M(ag + s * 0.03, yg, cm + k * w), M(ag + s * 0.03, Y, cm), tile, 0.8);
    if (k > 0) ks(K, gable).triW(M(ag, yg, cm - w), M(ag, yg, cm + w), M(ag, Y, cm), M(0, 0, 1), [0, 1, 0], 0, 0, M(-s, 0, 0));
  }
}
/** a lean-to strip along a face: tiles, or boards under battens when `tile` is null (houses that may not have tiles) */
function pent(K: KFn, f: Face, t0: number, t1: number, y: number, depth: number, drop: number, tile: Surface | null, wood: Surface): void {
  const T = ks(K, tile ?? BROWN), L = Math.hypot(depth, drop), up = norm([-f.n[0] * depth, drop, -f.n[2] * depth]), a = fp(f, t0, y - drop, depth), b = fp(f, t1, y - drop, depth);
  T.quadW(a, b, fp(f, t1, y, 0), fp(f, t0, y, 0), f.u, up, 0, a[0] * up[0] + a[1] * up[1] + a[2] * up[2], [f.n[0] * drop, depth, f.n[2] * drop]);
  ks(K, POST).quad(fp(f, t0, y - drop - 0.09, depth), fp(f, t1, y - drop - 0.09, depth), fp(f, t1, y - 0.09, 0), fp(f, t0, y - 0.09, 0), [[t0, 0], [t1, 0], [t1, L], [t0, L]], [0, -1, 0], [0.6, 0.6, 0.4, 0.4]);
  if (!tile) {
    for (const k of [0.12, 0.62]) bar(ks(K, POLE), fp(f, t0, y - drop * k, depth * k), fp(f, t1, y - drop * k, depth * k), 0.06, 0.05);
    for (let t = t0 + 0.4; t < t1 - 0.2; t += 0.42) bar(ks(K, POST), fp(f, t, y - drop, depth), fp(f, t, y, 0), 0.03, 0.02);
    return;
  }
  const e: Face = { ...f, a: fp(f, t0, 0, depth), len: t1 - t0 };
  limeLines(K, e, y - drop, drop / depth, () => depth - 0.03);
  eaveEdge(K, e, y - drop, tile);
  fbox(ks(K, wood), f, t0 + 0.03, t1 - 0.03, y - drop - 0.17, y - drop - 0.08, depth - 0.12, depth - 0.04);
  for (const t of [t0 + 0.06, t1 - 0.06]) hipBar(K, fp(f, t, y - drop, depth), fp(f, t, y, 0), tile, 0.7);
  fbox(ks(K, LIME), f, t0, t1, y - 0.05, y + 0.08, -0.01, 0.08);
}
/** the same all round a rectangle, meeting at the corners */
function skirt(K: KFn, R: Rect, out: number, yIn: number, drop: number, tile: Surface, wood: Surface): void {
  const O = facesOf(R.x0 - out, R.z0 - out, R.x1 + out, R.z1 + out), T = ks(K, tile), p = drop / out, y = yIn - drop;
  for (const f of Object.values(O)) {
    const up = norm([-f.n[0] * out, drop, -f.n[2] * out]), a = fp(f, 0, y), b = fp(f, f.len, y);
    T.quadW(a, b, fp(f, f.len - out, yIn, -out), fp(f, out, yIn, -out), f.u, up, 0, a[0] * up[0] + a[1] * up[1] + a[2] * up[2], [f.n[0] * drop, out, f.n[2] * drop]);
    ks(K, POST).quad(fp(f, 0, y - 0.1), fp(f, f.len, y - 0.1), fp(f, f.len - out, yIn - 0.1, -out), fp(f, out, yIn - 0.1, -out), [[0, 0], [f.len, 0], [f.len, out], [0, out]], [0, -1, 0], [0.6, 0.6, 0.4, 0.4]);
    limeLines(K, f, y, p, (t) => Math.min(t, f.len - t, out) - 0.02);
    eaveEdge(K, f, y, tile);
    if (f.side !== 'north') for (let t = 0.2; t < f.len - 0.1; t += 0.36) fbox(ks(K, wood), f, t - 0.045, t + 0.045, y - 0.17, y - 0.09, -0.26, -0.04);
    hipBar(K, fp(f, 0.04, y + 0.07, -0.04), fp(f, out, yIn, -out), tile, 0.8);
    fbox(ks(K, LIME), f, out, f.len - out, yIn - 0.05, yIn + 0.07, -out, -out + 0.07);
  }
}

// ---------------- thatch ----------------
/** rectangle inset by `i`, its corners cut by `ch`: eight points, two to a side */
const octagon = (R: Rect, i: number, ch: number, y: number): V3[] => {
  const x0 = R.x0 + i, x1 = R.x1 - i, z0 = R.z0 + i, z1 = R.z1 - i, k = Math.max(0, Math.min(ch, (x1 - x0) / 2, (z1 - z0) / 2));
  return [[x0 + k, y, z1], [x1 - k, y, z1], [x1, y, z1 - k], [x1, y, z0 + k], [x1 - k, y, z0], [x0 + k, y, z0], [x0, y, z0 + k], [x0, y, z1 - k]];
};
const NORMALS: V3[] = [[0, 0, 1], [1, 0, 1], [1, 0, 0], [1, 0, -1], [0, 0, -1], [-1, 0, -1], [-1, 0, 0], [-1, 0, 1]];
/** one band of straw from edge a-b up to d-c. Long strands: a course of the texture (half a unit, its dark line left out) is drawn out over the whole band */
function band(g: Geo, a: V3, b: V3, c: V3, d: V3, n: V3, k: number, shade?: [number, number, number, number]): void {
  const u = (p: V3) => p[0] * n[2] - p[2] * n[0], v = (k % 8) * 0.5, h = ((d[0] + c[0] - a[0] - b[0]) * n[0] + (d[2] + c[2] - a[2] - b[2]) * n[2]) / 2, dy = d[1] - a[1];
  g.quad(a, b, c, d, [[u(a), v], [u(b), v], [u(c), v + 0.44], [u(d), v + 0.44]], [n[0] * dy, -h, n[2] * dy], shade);
}
const mix = (p: V3, q: V3, t: number): V3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
/** a heavy round-shouldered thatch: cut eave, steep flank, softer crown */
function thatchRoof(K: KFn, R: Rect, H: number, straw: Surface): void {
  const T = RY.thatch, half = Math.min(R.x1 - R.x0, R.z1 - R.z0) / 2, k = half * T.knee, o = T.over, ye = H + thatchAt(-o, half);
  const L = [octagon(R, -o + 0.07, 0.34, ye - T.lip), octagon(R, -o, 0.36, ye - 0.1), octagon(R, -o + 0.12, 0.34, H + thatchAt(0.12 - o, half)), octagon(R, k, Math.min(0.24, k * 0.3), H + thatchAt(k, half)), octagon(R, half, 0, H + thatchAt(half, half))];
  const g = ks(K, straw), rim = K(straw.mat, [straw.tint[0] * 0.86, straw.tint[1] * 0.82, straw.tint[2] * 0.78]);
  for (let l = 0; l < L.length - 1; l++) for (let s = 0; s < 8; s++) for (let i = 0, m = l < 2 ? 1 : 2, e = (s + 1) % 8; i < m; i++) {
    const a = mix(L[l][s], L[l + 1][s], i / m), b = mix(L[l][e], L[l + 1][e], i / m), c = mix(L[l][e], L[l + 1][e], (i + 1) / m), d = mix(L[l][s], L[l + 1][s], (i + 1) / m);
    if (Math.hypot(b[0] - a[0], b[2] - a[2]) + Math.hypot(c[0] - d[0], c[2] - d[2]) < 1e-3) continue;
    band(l < 1 ? rim : g, a, b, c, d, norm(NORMALS[s]), l * 2 + i, l < 1 ? [0.6, 0.6, 0.9, 0.9] : undefined);
  }
  // the underside back to the walls
  const inner = octagon(R, 0.02, 0, H - 0.3), D = ks(K, POST);
  for (let s = 0; s < 8; s++) { const a = L[0][s], b = L[0][(s + 1) % 8], c = inner[(s + 1) % 8], d = inner[s]; D.quad(a, b, c, d, [[0, 0], [1, 0], [1, 0.5], [0, 0.5]], [0, -1, 0], [0.55, 0.55, 0.4, 0.4]); }
}
/** straw bound along the ridge, held down by bamboo */
function strawRidge(K: KFn, r: NonNullable<RyPlan['ridge']>, straw: Surface): void {
  const M = (a: number, y: number, q: number): V3 => (r.alongX ? [a, y, r.cm + q] : [r.cm + q, y, a]), g = ks(K, straw), P = ks(K, POLE), n = 8, R = 0.19, yc = r.y - 0.05;
  const at = (a: number, k: number): V3 => { const f = (k / n) * Math.PI * 2 + Math.PI / n; return M(a, yc + Math.sin(f) * R, Math.cos(f) * R * 1.25); };
  for (let k = 0; k < n; k++) {
    const f = ((k + 0.5) / n) * Math.PI * 2 + Math.PI / n;
    g.quad(at(r.a0, k), at(r.a1, k), at(r.a1, k + 1), at(r.a0, k + 1), [[r.a0, k * 0.15], [r.a1, k * 0.15], [r.a1, k * 0.15 + 0.15], [r.a0, k * 0.15 + 0.15]], M(0, Math.sin(f), 0).map((v, i) => v + (r.alongX ? (i === 2 ? Math.cos(f) - r.cm : 0) : i === 0 ? Math.cos(f) - r.cm : 0)) as unknown as V3);
    for (const [a, s] of [[r.a0, -1], [r.a1, 1]] as const) g.tri(at(a, k), at(a, k + 1), M(a, yc, 0), [[0, 0], [0.15, 0], [0.07, 0.15]], r.alongX ? [s, 0, 0] : [0, 0, s]);
  }
  for (const q of [-0.2, 0.2]) bar(P, M(r.a0 + 0.06, r.y + 0.0, q), M(r.a1 - 0.06, r.y + 0.0, q), 0.06, 0.05);
  const m = Math.max(2, Math.round((r.a1 - r.a0) / 0.7));
  for (let i = 0; i < m; i++) { const a = r.a0 + 0.14 + ((r.a1 - r.a0 - 0.28) * i) / (m - 1); for (const s of [-1, 1]) bar(P, M(a, r.y - 0.06, s * 0.34), M(a, r.y + 0.09, s * 0.02), 0.05, 0.05); }
}

const mainRoof: Part = (c) => {
  const p = plan(c), tile = tileOf(c.b), wood = timberOf(c);
  if (p.thatch) {
    thatchRoof(c.K, p.thatch, c.H, strawOf(c));
    if (p.ridge) strawRidge(c.K, p.ridge, strawOf(c));
  }
  for (const r of p.roofs) tileRoof(c.K, r, tile, wood, c.b.kind === 'temple' || planOf(c.b) === 'town' || planOf(c.b) === 'store' ? LIME : RED);
  drawMasses(c, p.masses.filter((m) => m.role !== 'slope' && m.role !== 'measure' && m.role !== 'straw'), { plaster: LIME, tile, vent: POST });
  for (const m of p.masses) if (m.t === 'box') c.roofTop = Math.max(c.roofTop, m.y1);
  c.ridge = p.ridge;
  if (p.hood) {
    const h = RY.hood, q = p.hood, R: Rect = q.alongX ? { x0: q.x - h.hx, x1: q.x + h.hx, z0: q.z - h.hz, z1: q.z + h.hz } : { x0: q.x - h.hz, x1: q.x + h.hz, z0: q.z - h.hx, z1: q.z + h.hx };
    pitchedRoof({ ...R, H: q.y, form: 'hip', alongX: true, pitch: h.pitch, over: h.over, tile: surf(c, p.thatch ? strawOf(c) : tile), under: surf(c, POST), endWall: null, wallV0: 0, ridgeCap: false, thickness: 0.08 });
    c.P.kit.emit({ at: [q.x, q.y + 0.1, q.z], kind: 'smoke', rate: 3 });
  }
};
/** a slope of straw in bands about 0.9 deep */
const combed = (g: Geo): Geo => ({ quad: g.quad.bind(g), tri: g.tri.bind(g), triW: g.triW.bind(g), quadW: (a, b, c, d) => {
  for (let i = 0, m = Math.max(1, Math.round(Math.hypot(d[1] - a[1], d[2] - a[2]) / 0.9)); i < m; i++) band(g, mix(a, d, i / m), mix(b, c, i / m), mix(b, c, (i + 1) / m), mix(a, d, (i + 1) / m), [0, 0, 1], i + 2);
} });
const roof: StyleParts['roof'] = {
  hip: mainRoof,
  gable: mainRoof, // ryPrepare turns these two into a hip
  dome: mainRoof,
  flat: mainRoof, // only a fort is flat: its deck comes with the ramparts, this is the house on it
  shed: (c) => {
    const S = RY.shed, D = c.z1 - c.z0, o = S.over, straw = thatched(c.b), pitch = (S.pitch * (D + 2 * o)) / (D + o), f = facesOf(c.x0 - o, c.z0, c.x1 + o, c.z1 + o).south;
    pitchedRoof({ x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z1, H: c.H, form: 'shed', alongX: true, pitch: S.pitch, over: o, tile: straw ? combed(surf(c, strawOf(c))) : surf(c, tileOf(c.b)), under: surf(c, straw ? strawOf(c) : POST), endWall: surf(c, c.wall), wallV0: c.base, ridgeCap: false, thickness: straw ? 0.24 : EAVE });
    c.roofTop = c.H + (D + o) * S.pitch;
    if (straw) return;
    const y = c.H - o * S.pitch;
    limeLines(c.K, f, y, pitch, () => D + o - 0.03);
    eaveEdge(c.K, f, y, tileOf(c.b));
    for (const t of [0.06, f.len - 0.06]) hipBar(c.K, fp(f, t, y), fp(f, t, c.roofTop, -(D + o)), tileOf(c.b), 0.8);
  },
};

// ---------------- ramparts ----------------
interface Line { x: number; z: number; nx: number; nz: number; horn: number }
/** outline of a fort: long sides bending in a little, round corners; `horn` 1 at a corner, 0 along the sides */
function rampartLine(R: Rect, r: number): Line[] {
  const out: Line[] = [], F = facesOf(R.x0, R.z0, R.x1, R.z1);
  for (const f of [F.south, F.east, F.north, F.west]) {
    const n = Math.max(4, Math.round(f.len / 0.9)), L = f.len - 2 * r, bend = bendOf(f.len);
    for (let i = 0; i <= n; i++) {
      const s = i / n, t = r + s * L, p = fp(f, t, 0, -bend * Math.sin(Math.PI * s)), e = Math.max(0, 1 - Math.min(s, 1 - s) * L / 1.1);
      out.push({ x: p[0], z: p[2], nx: f.n[0], nz: f.n[2], horn: 0.45 * e * e });
    }
    // the round corner into the next side
    const c = fp(f, f.len - r, 0, -r), a0 = Math.atan2(f.n[2], f.n[0]);
    for (let i = 1; i < 5; i++) { const a = a0 - (i / 5) * (Math.PI / 2), k = Math.sin((i / 5) * Math.PI); out.push({ x: c[0] + Math.cos(a) * r, z: c[2] + Math.sin(a) * r, nx: Math.cos(a), nz: Math.sin(a), horn: 0.45 + 0.55 * k }); }
  }
  return out;
}
/** battered stone walls with a parapet that rises at the corners, a deck inside at `deck` */
function rampart(c: BCtx, r: number, batter: number, parapet: number, horn: number, deck: number): void {
  const L = rampartLine(c, r), g = surf(c, CORAL), cap = surf(c, PALECORAL), n = L.length, th = RY.fort.thick, y0 = c.base - 0.3, ym = c.base + (c.H - c.base) * 0.45;
  const P = (q: Line, d: number, y: number): V3 => [q.x + q.nx * d, y, q.z + q.nz * d], cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2, D = c.K('flagstone', [1.15, 1.13, 1.05]);
  let u = 0;
  for (let i = 0; i < n; i++) {
    const a = L[i], b = L[(i + 1) % n], w = Math.hypot(b.x - a.x, b.z - a.z), N = norm([a.nx + b.nx, 0.12, a.nz + b.nz]), v = u + w;
    if (w < 1e-6) continue;
    const ya = c.H + parapet + horn * a.horn, yb = c.H + parapet + horn * b.horn;
    g.quad(P(a, batter, y0), P(b, batter, y0), P(b, batter * 0.4, ym), P(a, batter * 0.4, ym), [[u, y0], [v, y0], [v, ym], [u, ym]], N, [0.62, 0.62, 0.95, 0.95]);
    g.quad(P(a, batter * 0.4, ym), P(b, batter * 0.4, ym), P(b, 0, c.H), P(a, 0, c.H), [[u, ym], [v, ym], [v, c.H], [u, c.H]], N, [0.95, 0.95, 1, 1]);
    g.quad(P(a, 0, c.H), P(b, 0, c.H), P(b, 0, yb - 0.1), P(a, 0, ya - 0.1), [[u, c.H], [v, c.H], [v, yb - 0.1], [u, ya - 0.1]], N);
    // coping stones, rounded over
    cap.quad(P(a, 0.03, ya - 0.1), P(b, 0.03, yb - 0.1), P(b, -th / 2, yb), P(a, -th / 2, ya), [[u, 0], [v, 0], [v, 0.2], [u, 0.2]], [N[0], 2, N[2]]);
    cap.quad(P(a, -th / 2, ya), P(b, -th / 2, yb), P(b, -th - 0.03, yb - 0.1), P(a, -th - 0.03, ya - 0.1), [[u, 0], [v, 0], [v, 0.2], [u, 0.2]], [-N[0], 2, -N[2]]);
    g.quad(P(a, -th, deck), P(b, -th, deck), P(b, -th, yb - 0.1), P(a, -th, ya - 0.1), [[u, deck], [v, deck], [v, yb], [u, ya]], [-N[0], 0, -N[2]], [0.75, 0.75, 0.95, 0.95]);
    D.tri([cx, deck, cz], P(a, -0.05, deck), P(b, -0.05, deck), [[cx, -cz], [a.x, -a.z], [b.x, -b.z]], [0, 1, 0], 0.95);
    u = v;
  }
  c.roofTop = Math.max(c.roofTop, c.H + parapet + horn);
  c.parapetTop = c.H + parapet;
  // the gateway: a square block of dressed stone standing out from the battered wall
  const f = c.doorF, t = c.doorT, d = batter + 0.05, h = asz('ry.arch').h + 0.1, w = Math.min(1.15, f.len / 2 - 0.1);
  fbox(cap, f, t - w, t + w, y0, c.base + h, -0.8, d, { v0: c.base, shadeBottom: 0.75 });
  fbox(cap, f, t - w - 0.08, t + w + 0.08, c.base + h, c.base + h + 0.14, -0.8, d + 0.08);
  adecal(c.K('open'), fp(f, t, c.base + asz('ry.arch').h / 2, d), f.n, 'ry.arch');
  fbox(cap, f, t - 1, t + 1, y0, c.base + 0.05, d, d + 0.3);
}
/** the watch house on the deck */
function lodge(c: BCtx, r: RyRoof): void {
  box(surf(c, RED), [r.x0, c.H, r.z0], [r.x1, r.H, r.z1], { v0: c.H, shadeBottom: 0.8 });
  const F = facesOf(r.x0, r.z0, r.x1, r.z1);
  for (const f of [F.south, F.east, F.west]) {
    const n = Math.max(1, Math.round(f.len / 1.35));
    for (let i = 0; i <= n; i++) { const t = Math.max(0.07, Math.min(f.len - 0.07, (i * f.len) / n)); fbox(surf(c, DEEPRED), f, t - 0.07, t + 0.07, c.H, r.H - 0.05, 0, 0.06); }
    for (let i = 0; i < n; i++) windowAt(c, f, ((i + 0.5) * f.len) / n, c.H + 0.92, { id: 'jp.barred', lit: litter(c) });
  }
}

// ---------------- walls ----------------
/** posts and a top beam on a face */
function frame(c: BCtx, f: Face, y0: number, y1: number, s: Surface, step = 1.35, d = 0): void {
  const n = Math.max(1, Math.round(f.len / step)), g = surf(c, s);
  for (let i = 0; i <= n; i++) { const t = Math.max(0.07, Math.min(f.len - 0.07, (i * f.len) / n)); fbox(g, f, t - 0.07, t + 0.07, y0, y1, d, d + 0.06); }
  fbox(g, f, 0, f.len, y1 - 0.15, y1, d, d + 0.07);
}
/** upright boards: a dark line at every joint */
function planks(c: BCtx, f: Face, y0: number, y1: number, d = 0, step = 0.42): void {
  const g = surf(c, { mat: c.wall.mat, tint: [c.wall.tint[0] * 0.62, c.wall.tint[1] * 0.6, c.wall.tint[2] * 0.6] });
  for (let t = step / 2; t < f.len; t += step) fbox(g, f, t - 0.022, t + 0.022, y0, y1, d, d + 0.025);
}
/** ground in front of the façade at t is level with the house, dry and not built on */
function clear(c: BCtx, t: number): boolean {
  const p = fp(c.front, t, 0, 0.4), x = Math.floor(p[0]), z = Math.floor(p[2]);
  return c.P.cell(x, z) !== 'water' && Math.abs(c.P.elev(x, z) - c.base) < 0.1 && !c.P.buildingAt(x, z);
}
/** underside of the front eave above a point d out from the wall */
const eaveAt = (c: BCtx, d: number) => (c.floors > 1 ? c.base + c.fh - 0.1 - (d / PENT.depth) * PENT.drop - 0.09 : plan(c).thatch ? c.H - 0.32 - d * 0.6 : c.H - d * (c.b.roof === 'shed' ? 0.4 : RY.pitch) - EAVE);
const PENT = { depth: 0.55, drop: 0.24 };
/** the rain porch: rough posts on natural stones under the edge of the eave */
function eavePosts(c: BCtx): void {
  const f = c.front, d = c.arcade > 0 ? -0.12 : 0.33, n = Math.max(2, Math.round(f.len / 1.7)), y1 = c.arcade > 0 ? c.base + c.fh - 0.1 : eaveAt(c, d) + 0.03, W = surf(c, POST);
  let a = -1, b = -1;
  for (let i = 0; i <= n; i++) {
    const t = Math.max(0.12, Math.min(f.len - 0.12, (i * f.len) / n));
    if (!clear(c, t)) continue;
    if (a < 0) a = t;
    b = t;
    if (c.doorF === f && Math.abs(t - c.doorT) < 0.85) continue;
    const p = fp(f, t, 0, d);
    frustum(surf(c, CORAL), { x: p[0], z: p[2], r0: 0.18, r1: 0.12, y0: c.base - 0.05, y1: c.base + 0.13, seg: 6 });
    frustum(W, { x: p[0], z: p[2], r0: 0.075, r1: 0.065, y0: c.base + 0.13, y1, seg: 6 });
  }
  if (b > a) fbox(W, f, Math.max(0, a - 0.1), Math.min(f.len, b + 0.1), y1 - 0.12, y1, d - 0.06, d + 0.06);
}
/** round red columns of an office or a temple front, on stone bases */
function columns(c: BCtx, s: Surface, y0: number, y1: number): void {
  const f = c.front, n = Math.max(2, Math.round(f.len / 1.9));
  for (let i = 0; i <= n; i++) {
    const t = Math.max(0.16, Math.min(f.len - 0.16, (i * f.len) / n));
    if (c.doorF === f && Math.abs(t - c.doorT) < 0.75 && i > 0 && i < n) continue;
    const p = fp(f, t, 0, -0.16);
    cylinder(surf(c, PALECORAL), surf(c, PALECORAL), p[0], p[2], y0, y0 + 0.1, 0.19, 8);
    cylinder(surf(c, s), surf(c, s), p[0], p[2], y0 + 0.1, y1, 0.115, 8);
  }
  fbox(surf(c, s), f, 0, f.len, y1 - 0.24, y1, -0.27, -0.05);
  fbox(surf(c, LIME), f, 0, f.len, y1 - 0.02, y1 + 0.02, -0.27, -0.03);
}
function railing(c: BCtx, f: Face, y: number, d: number, s: Surface): void {
  const g = surf(c, s);
  fbox(g, f, 0.02, f.len - 0.02, y - 0.1, y, 0, d, { skip: { bottom: false } });
  for (const q of [0.28, 0.58]) fbox(g, f, 0.02, f.len - 0.02, y + q, y + q + 0.07, d - 0.07, d);
  const n = Math.max(1, Math.round(f.len / 0.6));
  for (let i = 0; i <= n; i++) { const t = 0.06 + (i * (f.len - 0.12)) / n; fbox(g, f, t - 0.04, t + 0.04, y, y + 0.65, d - 0.075, d + 0.005); }
  for (const t of [0.05, f.len - 0.05]) fbox(g, f, t - 0.035, t + 0.035, y + 0.58, y + 0.65, 0, d);
}

const DECK = 0.24;
const shell: Part = (c) => {
  const k = planOf(c.b), wood = timberOf(c), top = wallTop(c);
  switch (k) {
    case 'yard': {
      const H = c.H;
      c.H = top;
      shipyardShed(c, c.wall, POST);
      c.H = H;
      return;
    }
    case 'fort':
      rampart(c, roundOf(c), RY.fort.batter, RY.fort.parapet, RY.fort.horn, c.H);
      for (const r of plan(c).roofs) lodge(c, r);
      return;
    case 'bell': return bellPavilion(c);
    case 'granary': return granary(c);
    case 'store':
      walls(c, top);
      plinth(c, 0.22, CORAL, 0.1);
      if (c.wall !== CORAL) fbox(surf(c, LIME), c.front, 0, c.front.len, c.H - 0.42, c.H - 0.24, 0, 0.08);
      return;
    case 'gatehouse': return gatehouse(c);
    case 'hall': {
      c.arcade = c.z1 - c.z0 >= 3 ? 0.6 : 0.4;
      walls(c, top);
      // stone platform, a step before the door
      const f = c.front, y = c.base + DECK, m = c.doorF === f ? c.doorT : f.len / 2;
      for (const g of [c.F.east, c.F.west, c.F.north]) fbox(surf(c, CORAL), g, 0, g.len, c.base - 0.3, y, 0, 0.12, { v0: c.base, shadeBottom: 0.7 });
      fbox(surf(c, CORAL), f, -0.12, f.len + 0.12, c.base - 0.3, y, -c.arcade, 0.12, { v0: c.base, shadeBottom: 0.7 });
      fbox(surf(c, PALECORAL), f, m - 1.0, m + 1.0, c.base - 0.3, c.base + 0.12, 0.12, 0.42);
      columns(c, wood, y, c.floors > 1 ? c.base + c.fh : top - 0.04);
      for (const g of [c.F.east, c.F.west]) {
        if (c.wall.mat === 'wood') planks(c, g, y, top - 0.15); else if (c.wall !== CORAL) fbox(surf(c, wood), g, 0, g.len, c.base + 1.05, c.base + 1.17, 0, 0.06);
        if (c.wall !== CORAL) frame(c, g, y, top, wood === RED ? DEEPRED : wood, 1.8);
      }
      // a temple keeps a knee-high stone wall along its platform, open before the door
      if (c.b.kind === 'temple') for (const [a, b] of runsOf(c, 1.15, 0.1)) if (b - a > 0.6) {
        fbox(surf(c, CORAL), f, a, b, y, y + 0.36, -0.02, 0.14, { v0: y });
        fbox(surf(c, PALECORAL), f, a, b, y + 0.36, y + 0.43, 0.0, 0.12);
        for (const t of [a + 0.1, b - 0.1]) { const p = fp(f, t, 0, 0.06); frustum(surf(c, PALECORAL), { x: p[0], z: p[2], r0: 0.14, r1: 0.12, y0: y, y1: y + 0.44, seg: 8 }); frustum(surf(c, PALECORAL), { x: p[0], z: p[2], r0: 0.12, r1: 0.03, y0: y + 0.44, y1: y + 0.54, seg: 8 }); }
      }
      for (let i = 1; i < c.floors; i++) storey(c, i, wood);
      return;
    }
    case 'town': {
      if (c.feats.has('arcade')) c.arcade = c.z1 - c.z0 >= 3 ? 0.9 : 0.5;
      walls(c, top);
      plinth(c, 0.1, CORAL, 0.07);
      const masonry = c.wall === CORAL || c.wall === LIME;
      for (const f of front3(c)) {
        const d = f === c.front ? -c.arcade : 0, y0 = c.base + 0.1, y1 = d < 0 ? c.base + c.fh - 0.02 : top;
        if (masonry) continue;
        if (c.wall.mat === 'wood') planks(c, f, y0, y1 - 0.1, d);
        else if (c.wall.mat === 'limewash') { // boards below, plaster above
          fbox(c.K('wood', BOARDS[c.ch.tint]), f, 0, f.len, y0, c.base + 0.95, d, d + 0.03, { v0: y0 });
          fbox(surf(c, POST), f, 0, f.len, c.base + 0.93, c.base + 1.02, d, d + 0.06);
        } else for (const y of [0.55, 1.15, 1.75]) if (c.base + y < y1 - 0.2) fbox(surf(c, POLE), f, 0, f.len, c.base + y, c.base + y + 0.06, d, d + 0.04); // split bamboo held by rails
        frame(c, f, y0, y1, POST, 1.35, d);
        if (d < 0) frame(c, f, c.base + c.fh, top, POST);
      }
      for (let i = 1; i < c.floors; i++) pent(c.K, c.front, -0.04, c.front.len + 0.04, c.base + i * c.fh - 0.02, PENT.depth, PENT.drop, thatched(c.b) ? null : tileOf(c.b), POST);
      eavePosts(c);
    }
  }
};
/** an upper storey of an office or a gate tower: a tiled skirt below, a railing, lattice screens */
function storey(c: BCtx, i: number, wood: Surface): void {
  const y = c.base + i * c.fh, all = Object.values(c.F).every((f) => free(c, f)), y1 = i === c.floors - 1 ? wallTop(c) : y + c.fh;
  if (all) skirt(c.K, c, 0.55, y + 0.06, 0.26, tileOf(c.b), wood); else pent(c.K, c.front, -0.04, c.front.len + 0.04, y + 0.06, 0.55, 0.26, tileOf(c.b), wood);
  for (const f of front3(c)) {
    if (f !== c.front && !free(c, f)) continue;
    frame(c, f, y + 0.08, y1, wood === RED ? DEEPRED : wood, 1.7);
    railing(c, f, y + 0.2, 0.3, wood);
    const h = asz('cn.lattice'), top = Math.min(y1 - 0.2, y + 0.3 + h.h);
    for (const t of bays(f.len, 1.15, 0.1)) patch(c.K(litter(c) ? 'openLit' : 'open'), f, t - h.w / 2, t + h.w / 2, y + 0.3, top, 0.02, wood === RED ? 'cn.lattice' : 'jp.shojiLow');
  }
}
/** two storeys (or more) of a gate tower; with stone walls the lowest is an arched stone passage */
function gatehouse(c: BCtx): void {
  const stone = c.b.wall === 'stone', wood = RED, top = c.H;
  walls(c, top, stone ? CORAL : undefined);
  plinth(c, 0.2, CORAL, 0.12);
  const y0 = c.base + 0.2, y1 = c.base + c.fh;
  for (const f of front3(c)) {
    if (stone) continue;
    planks(c, f, y0, y1 - 0.1);
    frame(c, f, y0, c.floors > 1 ? y1 : top, DEEPRED, 1.7);
  }
  for (let i = 1; i < c.floors; i++) storey(c, i, wood);
}
function bell(c: BCtx, x: number, z: number, top: number, s: number): void {
  const B = surf(c, BRONZE);
  cylinder(B, B, x, z, top - 1.05 * s, top - 0.95 * s, 0.44 * s, 10);
  cylinder(B, B, x, z, top - 0.95 * s, top - 0.28 * s, 0.39 * s, 10);
  dome(B, x, z, top - 0.28 * s, 0.39 * s, 0, 10, 3);
  box(c.K('iron'), [x - 0.03, top, z - 0.03], [x + 0.03, top + 0.3 * s, z + 0.03]);
}
/** a bell under its own roof: stone platform, posts, no walls */
function bellPavilion(c: BCtx): void {
  const W = c.x1 - c.x0, D = c.z1 - c.z0, nx = Math.max(1, Math.round(W / 3)), nz = Math.max(1, Math.round(D / 3)), g = surf(c, RED), s = Math.min(1.35, Math.min(W, D) * 0.4), top = wallTop(c);
  box(surf(c, CORAL), [c.x0, c.base - 0.3, c.z0], [c.x1, c.base + 0.45, c.z1], { v0: c.base, shadeBottom: 0.7 });
  box(surf(c, PALECORAL), [c.x0 - 0.05, c.base + 0.45, c.z0 - 0.05], [c.x1 + 0.05, c.base + 0.55, c.z1 + 0.05]);
  fbox(surf(c, PALECORAL), c.front, c.front.len / 2 - 0.5, c.front.len / 2 + 0.5, c.base - 0.3, c.base + 0.27, 0, 0.32);
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    if (i > 0 && i < nx && j > 0 && j < nz) continue;
    const x = c.x0 + 0.35 + ((W - 0.7) * i) / nx, z = c.z0 + 0.35 + ((D - 0.7) * j) / nz;
    cylinder(surf(c, PALECORAL), surf(c, PALECORAL), x, z, c.base + 0.55, c.base + 0.65, 0.21, 8);
    cylinder(g, g, x, z, c.base + 0.65, top, 0.13, 8);
  }
  for (const [y, h] of [[top - 0.24, 0.24], [top - 0.8, 0.13]]) for (const f of Object.values(facesOf(c.x0 + 0.25, c.z0 + 0.25, c.x1 - 0.25, c.z1 - 0.25))) fbox(g, f, 0, f.len, y, y + h, -0.18, 0);
  const z = (c.z0 + c.z1) / 2;
  box(g, [c.x0 + 0.3, top - 0.35, z - 0.1], [c.x1 - 0.3, top - 0.12, z + 0.1]);
  bell(c, (c.x0 + c.x1) / 2, z, top - 0.6, s);
}
/** granary on legs: the body flares out under a heavy roof, a ladder leads to the hatch */
function granary(c: BCtx): void {
  const W = c.x1 - c.x0, D = c.z1 - c.z0, top = wallTop(c), y = c.base + Math.min(1.3, (c.H - c.base) * 0.5), nx = Math.max(1, Math.round(W / 2)), nz = Math.max(1, Math.round(D / 2)), g = surf(c, BROWN), B = surf(c, c.wall);
  box(surf(c, CORAL), [c.x0 + 0.1, c.base - 0.3, c.z0 + 0.1], [c.x1 - 0.1, c.base + 0.08, c.z1 - 0.1], { v0: c.base });
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    const x = c.x0 + 0.5 + ((W - 1) * i) / nx, z = c.z0 + 0.5 + ((D - 1) * j) / nz;
    cylinder(surf(c, PALECORAL), surf(c, PALECORAL), x, z, c.base + 0.08, c.base + 0.2, 0.24, 8);
    frustum(g, { x, z, r0: 0.17, r1: 0.15, y0: c.base + 0.2, y1: y, seg: 8 });
    cylinder(g, g, x, z, y - 0.2, y - 0.12, 0.27, 8); // collar against rats
  }
  box(g, [c.x0 + 0.24, y - 0.12, c.z0 + 0.24], [c.x1 - 0.24, y + 0.04, c.z1 - 0.24], { skip: { bottom: false } });
  const I = facesOf(c.x0 + 0.34, c.z0 + 0.34, c.x1 - 0.34, c.z1 - 0.34);
  for (const f of Object.values(I)) {
    const o = 0.3, n = Math.max(1, Math.round(f.len / 1.1));
    B.quadW(fp(f, 0, y + 0.04), fp(f, f.len, y + 0.04), fp(f, f.len + o, top, o), fp(f, -o, top, o), f.u, [0, 1, 0], 0, y, f.n, [0.8, 0.8, 1, 1]);
    for (let i = 0; i <= n; i++) { const t = (i * f.len) / n, e = ((i / n) * 2 - 1) * o; for (let q = 0; q < 1; q++) g.quad(fp(f, t - 0.06, y + 0.04, 0.03), fp(f, t + 0.06, y + 0.04, 0.03), fp(f, t + 0.06 + e, top, o + 0.03), fp(f, t - 0.06 + e, top, o + 0.03), [[0, 0], [0.12, 0], [0.12, 1], [0, 1]], f.n); }
    fbox(g, f, -0.06, f.len + 0.06, y + 0.02, y + 0.14, -0.02, 0.06);
  }
  // hatch and ladder
  const f = c.doorF, t = c.doorT, L = surf(c, PALEWOOD), h = Math.min(1.25, top - y - 0.3);
  fbox(surf(c, POST), f, t - 0.5, t + 0.5, y, y + h, -0.34, -0.04);
  fbox(L, f, t - 0.4, t + 0.4, y + 0.06, y + h - 0.08, -0.05, -0.02);
  for (const s of [-0.27, 0.27]) bar(L, fp(f, t + s, c.base - 0.02, 0.75), fp(f, t + s, y + 0.1, -0.06), 0.08, 0.09);
  for (let i = 1; i < 6; i++) { const k = i / 6; fbox(L, f, t - 0.27, t + 0.27, c.base + (y + 0.1 - c.base) * k + 0.02, c.base + (y + 0.1 - c.base) * k + 0.08, 0.75 - 0.81 * k - 0.04, 0.75 - 0.81 * k + 0.04); }
  jarRow(c, c.front, bays(c.front.len, 1.5, 0.4).filter((q) => c.doorF !== c.front || Math.abs(q - t) > 0.9).slice(0, 2), -0.8);
}

// ---------------- openings ----------------
const openings: Part = (c) => {
  const k = planOf(c.b), b = c.b, f0 = c.front, d0 = -c.arcade, south = c.doorF === f0, dt = c.doorT, wood = timberOf(c), dd = south ? d0 : 0;
  if (k === 'yard' || k === 'bell' || k === 'fort' || k === 'granary') return;
  const side = (y: number, step = 2.1, id = 'ry.win') => { for (const f of [c.F.east, c.F.west]) if (free(c, f)) for (const t of bays(f.len, step, 0.25)) if (f !== c.doorF || Math.abs(t - dt) > 1.7) windowAt(c, f, t, y, { id, lit: litter(c), frame: wood === RED ? DEEPRED : POST, pad: 0.05 }); };
  if (k === 'store') {
    doorAt(c, c.doorF, dt, { id: b.wall === 'stone' ? 'jp.gate' : 'jp.kura', frame: b.wall === 'stone' ? PALECORAL : LIME, pad: 0.14, step: PALECORAL, d: 0.02 });
    for (const f of front3(c)) if (f === f0 || free(c, f)) for (let i = 0; i < c.floors; i++) for (const t of bays(f.len, 2.2, 0.3)) if (f !== c.doorF || i > 0 || Math.abs(t - dt) > 1.8) windowAt(c, f, t, c.base + i * c.fh + c.fh - 1.0, { id: 'jp.barred', lit: litter(c), frame: b.wall === 'stone' ? PALECORAL : LIME, pad: 0.1 });
    return;
  }
  if (k === 'gatehouse') {
    const stone = b.wall === 'stone';
    doorAt(c, c.doorF, dt, { id: stone ? 'ry.arch' : 'ry.gate', frame: stone ? PALECORAL : DEEPRED, pad: 0.12, step: PALECORAL, d: 0.1 });
    const [a, e] = runsOf(c, 1.35);
    for (const r of stone ? [] : [a, e]) if (r && r[1] - r[0] > 1.2) windowAt(c, f0, (r[0] + r[1]) / 2, c.base + 1.4, { id: 'jp.barred', lit: litter(c), frame: DEEPRED, pad: 0.05 });
    return;
  }
  if (k === 'hall') {
    const red = wood === RED, id = red ? 'ry.gate' : 'jp.gate', half = asz(id).w / 2, y = c.base + DECK;
    if (south) adecal(c.K('open'), fp(f0, dt, y + asz(id).h / 2, d0 + 0.03), f0.n, id); else doorAt(c, c.doorF, dt, { id: red ? 'ry.gate' : 'ry.door', frame: red ? DEEPRED : BROWN, step: PALECORAL, d: 0.1 });
    for (const [a, e] of runsOf(c, half + 0.08, 0.14)) panels(c, f0, a, e, y, [red ? 'cn.screen' : 'jp.shoji'], d0 + 0.01, red ? DEEPRED : BROWN);
    side(c.base + 1.62, 2.1, 'jp.barred');
    return;
  }
  // town houses and shops
  const id = b.kind === 'bank' ? 'jp.door' : 'ry.door', half = asz(id).w / 2 + 0.12, y = c.base + 0.08;
  doorAt(c, c.doorF, dt, { id, frame: POST, pad: 0.07, step: PALECORAL, d: dd, lit: b.litWindows });
  const goods = tradeOf(c).goods, runs = runsOf(c, half);
  const ids = b.kind === 'bank' ? ['jp.koshi'] : b.kind === 'tavern' ? ['ry.shop0'] : b.kind === 'market' ? ['ry.shop1', 'ry.shop0', goods] : b.kind === 'shop' ? [goods] : ['ry.front'];
  runs.forEach(([a, e], i) => {
    // a plain house opens one side of its front and keeps the other shut
    if (b.kind === 'house' && runs.length > 1 && i === c.ch.ornament) { for (const t of bays(e - a, 1.6, 0)) if (e - a > 1.45) windowAt(c, f0, a + t, c.base + 1.05, { id: 'ry.win', lit: litter(c), frame: POST, pad: 0.05, d: d0 }); }
    else panels(c, f0, a, e, ids[0] === 'jp.koshi' ? c.base + 0.3 : y, i ? [...ids].reverse() : ids, d0 + 0.04, POST);
  });
  side(c.base + 1.25);
  for (let i = 1; i < c.floors; i++) {
    const yy = c.base + i * c.fh;
    if (b.kind === 'inn') panels(c, f0, 0.12, f0.len - 0.12, yy + 0.2, ['jp.shojiLow'], 0.02, POST); else for (const t of bays(f0.len, 1.75, 0.15)) windowAt(c, f0, t, yy + c.fh * 0.48, { id: 'ry.win', lit: litter(c), frame: POST, pad: 0.05 });
    side(yy + 1.2);
  }
};

// ---------------- trades, signs, jars ----------------
/** word in the shop's name -> its board and what stands in its front */
const TRADES: [RegExp, string, string][] = [
  [/糖/, 'ry.sign.sugar', 'ry.shop1'], [/漆/, 'jp.sign.lacquer', 'jp.shop1'], [/酒|泡盛/, 'jp.sign.sake', 'ry.shop0'], [/壶|壺|陶|瓷/, 'ry.sign.jar', 'ry.shop0'], [/布|绸|织|芭蕉/, 'cn.sign.cloth', 'ry.shop1'], [/丝/, 'jp.sign.silk', 'jp.shop0'],
  [/铜/, 'jp.sign.copper', 'jp.shop2'], [/刀/, 'jp.sign.sword', 'jp.shop2'], [/米|粮/, 'jp.sign.rice', 'jp.shop3'], [/药/, 'jp.sign.drug', 'ry.shop1'], [/茶/, 'jp.sign.tea', 'ry.shop1'], [/唐/, 'jp.sign.tang', 'jp.shop1'],
];
/** `sign` is null when the name says a trade there is no board for: better none than a wrong one */
function tradeOf(c: BCtx): { sign: string | null; goods: string } {
  const k = c.b.kind;
  if (k === 'tavern') return { sign: 'jp.sign.sake', goods: 'ry.shop0' };
  if (k === 'inn') return { sign: 'jp.sign.inn', goods: 'ry.front' };
  if (k === 'bank') return { sign: 'jp.sign.money', goods: 'jp.koshi' };
  const hit = c.b.name ? TRADES.find(([w]) => w.test(c.b.name ?? '')) : TRADES[[4, 0, 3, 1][c.ch.tint]];
  return hit ? { sign: hit[1], goods: hit[2] } : { sign: null, goods: c.ch.tint % 2 ? 'ry.shop0' : 'ry.shop1' };
}
/** a stoppered storage jar */
function pot(K: KFn, x: number, z: number, y: number, s: number, tint: Tint): void {
  const g = K('adobe', tint), at = [[0.12, 0], [0.2, 0.2], [0.205, 0.34], [0.1, 0.5]];
  for (let i = 0; i < 3; i++) frustum(g, { x, z, r0: at[i][0] * s, r1: at[i + 1][0] * s, y0: y + at[i][1] * s, y1: y + at[i + 1][1] * s, seg: 7 });
  frustum(K('adobe', [1.15, 0.98, 0.7]), { x, z, r0: 0.12 * s, r1: 0.1 * s, y0: y + 0.49 * s, y1: y + 0.57 * s, seg: 7 });
}
const CLAYS: Tint[] = [[0.62, 0.4, 0.29], [0.5, 0.34, 0.27], [0.72, 0.5, 0.36]];
function jarRow(c: BCtx, f: Face, ts: number[], d: number, s = 1.25): void {
  ts.forEach((t, i) => {
    const p = fp(f, t, 0, d), y = d > 0 ? c.P.elev(Math.floor(p[0]), Math.floor(p[2])) : c.base + 0.08;
    if (d > 0 && !clear(c, t)) return;
    pot(c.K, p[0], p[2], y, s * (0.88 + ((i * 7) % 3) * 0.1), CLAYS[(i + c.ch.tint) % 3]);
  });
}
/** a hanging paper lantern; the hook is at p. It hangs still: only unmoving `openLit` pictures are lit up at night */
function lampion(P: PortCtx, p: V3, id: 'jp.lantern' | 'jp.chochin' | 'cn.lantern'): void {
  const { w, h } = asz(id);
  box(P.K('iron'), [p[0] - 0.012, p[1] - 0.1, p[2] - 0.012], [p[0] + 0.012, p[1], p[2] + 0.012]);
  for (const [x, z] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) adecal(P.K('openLit'), [p[0] + x * w * 0.2, p[1] - 0.08 - h / 2, p[2] + z * w * 0.2], [x, 0, z], id, false, 0);
}
/** lanterns either side of the door, under the eave */
const pair = (c: BCtx, id: 'jp.lantern' | 'jp.chochin' | 'cn.lantern', gap: number) => {
  const f = c.front, t = c.doorF === f ? c.doorT : f.len / 2, hall = planOf(c.b) === 'hall', y = hall ? c.base + c.fh - 0.24 : eaveAt(c, 0.3);
  const board = planOf(c.b) === 'town' && c.feats.has('sign') ? signAt(c) : -9;
  for (const s of [-gap, gap]) if (t + s > 0.2 && t + s < f.len - 0.2 && Math.abs(t + s - board) > 0.75) lampion(c.P, fp(f, t + s, y, hall ? 0.16 : 0.3), id);
};

/** where along the front the signboard hangs: on the wider side of the door */
const signAt = (c: BCtx): number => { const f = c.front, left = c.doorT > f.len / 2 - 0.01; return c.doorF !== f ? 0.95 : left ? Math.max(0.62, c.doorT - 1.45) : Math.min(f.len - 0.62, c.doorT + 1.45); };

const features: StyleParts['features'] = {
  arcade: () => {}, // a deep rain porch, built by the shell
  belltower: () => {}, // only towers and landmarks
  crenellated: () => {}, // only landmarks: the stone fort
  chimney: () => {}, // smoke hood, drawn with the roof
  balcony: (c) => {
    if (c.floors < 2 || planOf(c.b) !== 'town') return; // halls and gate towers always have railings
    for (let i = 1; i < c.floors; i++) railing(c, c.front, c.base + i * c.fh + 0.12, 0.36, BROWN);
  },
  sign: (c) => {
    const id = tradeOf(c).sign, f = c.front;
    if (!id || planOf(c.b) !== 'town' || towerPlan(c)) return;
    // a board on two cords under the eave
    const { w, h } = asz(id), t = signAt(c), d = c.arcade > 0 ? 0.02 : 0.42, y = (c.arcade > 0 ? c.base + c.fh - 0.2 : eaveAt(c, 0.42)) - 0.02;
    c.P.kit.animated({ kind: 'sway', pivot: fp(f, t, y, d), axis: norm([f.u[0] * 0.6 + f.n[0] * 0.8, 0, f.u[2] * 0.6 + f.n[2] * 0.8]), amplitude: SIGN_SWAY * 0.6, frequency: 0.3, followsWind: true }, () => {
      for (const s of [-0.35, 0.35]) fbox(c.K('iron'), f, t + s - 0.012, t + s + 0.012, y - 0.1, y, d - 0.02, d);
      fbox(surf(c, POST), f, t - w / 2 - 0.05, t + w / 2 + 0.05, y - 0.14 - h, y - 0.09, d - 0.05, d);
      adecal(c.K('ornament'), fp(f, t, y - 0.115 - h / 2, d), f.n, id, false, 0.012);
    });
  },
};

// ---------------- kinds ----------------
const NONE: Part = () => {};
const clearOf = (c: BCtx, ts: number[], gap: number) => ts.filter((t) => c.doorF !== c.front || Math.abs(t - c.doorT) > gap);
const kinds: StyleParts['kinds'] = {
  house: (c) => { if (c.ch.tint === 1) jarRow(c, c.front, clearOf(c, [c.front.len - 0.45], 1), 0.14, 1.05); },
  shop: (c) => { if (tradeOf(c).goods === 'ry.shop0') jarRow(c, c.front, clearOf(c, [0.4, c.front.len - 0.4], 1), 0.2, 1.1); },
  market: (c) => { const n = c.front.len; jarRow(c, c.front, clearOf(c, [0.5, n - 0.5, n - 0.95], 1.05), 0.02, 1.1); },
  // awamori: a row of stoppered jars all along the front
  tavern: (c) => { jarRow(c, c.front, clearOf(c, bays(c.front.len, 0.52, 0.15), 0.95), 0.2, 1.3); pair(c, 'jp.lantern', 1.0); },
  inn: (c) => pair(c, 'jp.chochin', 1.0),
  bank: NONE,
  guild: (c) => pair(c, 'cn.lantern', 1.35),
  palace: (c) => pair(c, 'jp.chochin', 1.35),
  harbor: (c) => {
    pair(c, 'jp.chochin', 1.35);
    const r = c.ridge, x = r?.alongX ? c.x0 + (c.x1 - c.x0) * 0.7 : (c.x0 + c.x1) / 2;
    flagpole(c, x, r?.alongX ? r.cm : c.z1 - 1, r ? c.roofTop - 0.2 : c.H, 2.4, c.P.port.flag, PALEWOOD);
  },
  warehouse: (c) => { if (planOf(c.b) === 'store' && c.front.len >= 5) crates(c, c.front, [c.front.len - 0.5], 1); },
  shipyard: (c) => timberStack(c, c.F.east, c.F.east.len / 2),
  temple: (c) => pair(c, 'jp.chochin', 1.35),
  landmark: (c) => { if (planOf(c.b) === 'fort') flagpole(c, c.x1 - 0.9, c.z1 - 0.9, c.H, 3, c.P.port.flag, PALEWOOD); },
};

const parts: StyleParts = {
  surfaces(b: Building, ch) {
    const boardsOf: Surface = { mat: 'wood', tint: BOARDS[ch.tint] }, k = planOf(b);
    if (k === 'fort') return { wall: CORAL, trim: PALECORAL };
    if (k === 'gatehouse') return { wall: RED, trim: DEEPRED };
    if (k === 'granary') return { wall: b.wall === 'adobe' ? BAMBOO : boardsOf, trim: BROWN };
    if (k === 'hall' && b.kind !== 'temple') return { wall: b.wall === 'stone' ? CORAL : b.wall === 'whitewash' ? LIME : RED, trim: DEEPRED };
    switch (b.wall) {
      case 'stone': return { wall: CORAL, trim: PALECORAL };
      case 'whitewash': return { wall: LIME, trim: POST };
      case 'timber': return { wall: boardsOf, trim: POST };
      case 'adobe': return { wall: BAMBOO, trim: POLE };
      case 'brick': return { wall: RED, trim: DEEPRED };
      case 'plaster': // under thatch nobody plasters: boards or split bamboo
        if (k === 'yard') return { wall: boardsOf, trim: POST };
        return thatched(b) && k !== 'store' ? { wall: ch.tint % 2 ? BAMBOO : boardsOf, trim: POST } : { wall: { mat: 'limewash', tint: ([[1.0, 0.97, 0.88], [0.98, 0.92, 0.78], [0.96, 0.95, 0.91], [0.95, 0.88, 0.74]] as Tint[])[ch.tint] }, trim: POST };
    }
  },
  kindFeatures: { shop: ['sign'], tavern: ['sign'], inn: ['sign', 'balcony'], bank: ['sign'], market: ['arcade'] },
  prepare: ryukyuanShape.prepare,
  shell,
  openings,
  roof,
  features,
  kinds,
  tower: (c, t) => {
    if (t.crown === 'battlements') return rampart(c, Math.min(0.7, t.side * 0.2), 0.42, RY.keep.parapet, RY.keep.horn, c.H + RY.keep.deck);
    // a tall gate tower, tiled at every storey
    c.wall = RED;
    walls(c, c.H, c.b.wall === 'stone' ? CORAL : undefined);
    plinth(c, 0.3, CORAL, 0.14);
    if (c.b.wall !== 'stone') for (const f of front3(c)) { planks(c, f, c.base + 0.3, c.base + c.fh - 0.1); frame(c, f, c.base + 0.3, c.base + c.fh, DEEPRED, 1.7); }
    for (let i = 1; i < c.floors; i++) storey(c, i, RED);
    const s = c.b.wall === 'stone' ? 'ry.arch' : 'ry.door';
    doorAt(c, c.doorF, c.doorT, { id: s, frame: c.b.wall === 'stone' ? PALECORAL : DEEPRED, step: PALECORAL, pad: 0.08, d: 0.16 });
    mainRoof(c);
  },
};

// ---------------- props ----------------
/** street lamp: a stone lantern here and there, otherwise a paper lamp on a post under a little roof */
function lantern(P: PortCtx, cx: number, cz: number, h: number): void {
  if (cellSeed(Math.floor(cx), Math.floor(cz), 5) % 3 === 0) return japanese.lantern(P, cx, cz, h);
  const W = ks(P.K, POST);
  frustum(ks(P.K, CORAL), { x: cx, z: cz, r0: 0.3, r1: 0.22, y0: h - 0.1, y1: h + 0.2, seg: 8 });
  box(W, [cx - 0.06, h + 0.2, cz - 0.06], [cx + 0.06, h + 1.5, cz + 0.06]);
  box(W, [cx - 0.22, h + 1.5, cz - 0.22], [cx + 0.22, h + 1.56, cz + 0.22], { skip: { bottom: false } });
  box(P.K('lanternGlass', [1.1, 1.05, 0.95]), [cx - 0.165, h + 1.56, cz - 0.165], [cx + 0.165, h + 1.98, cz + 0.165], { uv: 'decal' });
  for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(W, [cx + i * 0.175 - 0.025, h + 1.56, cz + j * 0.175 - 0.025], [cx + i * 0.175 + 0.025, h + 1.98, cz + j * 0.175 + 0.025]);
  frustum(ks(P.K, BROWN), { x: cx, z: cz, r0: 0.46, r1: 0, y0: h + 1.98, y1: h + 2.24, seg: 4 });
  disc(W, cx, cz, h + 1.98, 0.46, 4, Math.PI / 4, true);
  P.lanterns.push(new THREE.Vector3(cx, h + 1.9, cz + 0.05));
}
/** round well kerb of coral stone, a bucket on a bamboo */
function well(P: PortCtx, cx: number, cz: number, h: number): void {
  const S = ks(P.K, CORAL), r = 0.44;
  disc(ks(P.K, PALECORAL), cx, cz, h + 0.03, 0.72, 10);
  ring(S, cx, cz, h - 0.1, h + 0.62, r, 12);
  ring(S, cx, cz, h, h + 0.62, r - 0.13, 12, true);
  arcBlock(ks(P.K, PALECORAL), cx, cz, h + 0.6, h + 0.7, r - 0.15, r + 0.03, 0, Math.PI * 2, 12);
  disc(P.K('pool'), cx, cz, h + 0.28, r - 0.13, 12);
  for (const s of [-1, 1]) bar(ks(P.K, POLE), [cx + s * 0.62, h, cz - 0.12], [cx + s * 0.04, h + 1.85, cz - 0.12], 0.07, 0.07);
  box(ks(P.K, PALEWOOD), [cx - 0.012, h + 0.98, cz - 0.1], [cx + 0.012, h + 1.86, cz - 0.076]);
  frustum(ks(P.K, BROWN), { x: cx, z: cz - 0.09, r0: 0.1, r1: 0.13, y0: h + 0.76, y1: h + 1.0, seg: 8 });
}

/** cross-section of a coral wall `H` high as [half thickness, height], round at the top */
const section = (H: number, foot: number, top: number): [number, number][] => [[foot, -0.3], [(foot + top) / 2 - 0.02, H * 0.5], [top, H - 0.2], [top * 0.5, H - 0.03], [0, H]];
/** a straight run of such a wall between two points of a line */
function coralRun(P: PortCtx, alongX: boolean, a: number, b: number, q: number, h: number, S: [number, number][]): void {
  if (b - a < 0.02) return;
  const M = (u: number, y: number, v: number): V3 => (alongX ? [u, h + y, q + v] : [q + v, h + y, u]);
  for (const s of [1, -1]) for (let i = 0; i < S.length - 1; i++) {
    const [r0, y0] = S[i], [r1, y1] = S[i + 1], n: V3 = alongX ? [0, r0 - r1, s * (y1 - y0)] : [s * (y1 - y0), r0 - r1, 0], L = Math.hypot(r0 - r1, y1 - y0), v0 = i > 1 ? 0 : y0;
    ks(P.K, i > 1 ? PALECORAL : CORAL).quad(M(a, y0, s * r0), M(b, y0, s * r0), M(b, y1, s * r1), M(a, y1, s * r1), [[a, v0], [b, v0], [b, v0 + L], [a, v0 + L]], n, i === 0 ? [0.62, 0.62, 1, 1] : [1, 1, 1, 1]);
  }
}
/** its corner or end: round, and drawn up to a blunt horn */
function coralPost(P: PortCtx, x: number, z: number, h: number, S: [number, number][], horn: number, k = 1.12): void {
  const n = S.length;
  for (let i = 0; i < n - 1; i++) frustum(ks(P.K, i > 1 ? PALECORAL : CORAL), { x, z, r0: S[i][0] * k, r1: i === n - 2 ? 0 : S[i + 1][0] * k, y0: h + S[i][1] + (i > 1 ? horn * 0.6 : 0), y1: h + S[i + 1][1] + (i === n - 2 ? horn : i > 0 ? horn * 0.6 : 0), seg: 10 });
}
/** curtain wall of close-fitted coral stone, rounded off at corners and ends */
function cityWall(P: PortCtx, x: number, z: number, h: number): void {
  const L = wallLinks(P, x, z), cx = x + 0.5, cz = z + 0.5, S = section(3.78, 0.5, 0.36), ns = L.n || L.s, ew = L.e || L.w;
  if (L.w) coralRun(P, true, x, cx, cz, h, S);
  if (L.e) coralRun(P, true, cx, x + 1, cz, h, S);
  if (L.n) coralRun(P, false, z, cz, cx, h, S);
  if (L.s) coralRun(P, false, cz, z + 1, cx, h, S);
  if ((ns && ew) || Number(L.n) + Number(L.s) + Number(L.e) + Number(L.w) < 2) coralPost(P, cx, cz, h, S, 0.2);
}
/** round bastion: a gun platform inside a coral parapet */
function wallTower(P: PortCtx, x: number, z: number, h: number): void {
  const cx = x + 0.5, cz = z + 0.5, y = (propOccluderHeight('tower', P.L.style) ?? 5) - 0.45, S = ks(P.K, CORAL), C = ks(P.K, PALECORAL);
  for (const [r0, r1, y0, y1] of [[1.0, 0.84, -0.3, y * 0.45], [0.84, 0.76, y * 0.45, y - 0.12]]) frustum(S, { x: cx, z: cz, r0, r1, y0: h + y0, y1: h + y1, seg: 14 });
  frustum(C, { x: cx, z: cz, r0: 0.76, r1: 0.84, y0: h + y - 0.12, y1: h + y, seg: 14 });
  arcBlock(S, cx, cz, h + y, h + y + 0.42, 0.56, 0.8, 0, Math.PI * 2, 14);
  arcBlock(C, cx, cz, h + y + 0.42, h + y + 0.5, 0.53, 0.84, 0, Math.PI * 2, 14);
}
/** garden and terrace wall, waist high: along every side of its cell that drops away, else joining its neighbours */
function lowWall(P: PortCtx, x: number, z: number, h: number): void {
  const same = (a: number, b: number) => P.propAt(a, b)?.type === 'balustrade', joins = (a: number, b: number) => same(a, b) || isFortification(P.propAt(a, b)) || P.buildingAt(a, b) !== undefined;
  const drops = (a: number, b: number) => P.cell(a, b) === 'water' || P.elev(a, b) < h - 0.45, S = section(0.92, 0.26, 0.19), k = 0.24;
  const D = { n: drops(x, z - 1), s: drops(x, z + 1), w: drops(x - 1, z), e: drops(x + 1, z) }, posts = new Set<string>(), post = (a: number, b: number) => posts.add(`${a},${b}`);
  if (D.n || D.s || D.e || D.w) {
    for (const [on, q] of [[D.n, z + k], [D.s, z + 1 - k]] as const) if (on) {
      const a = D.w ? x + k : x, b = D.e ? x + 1 - k : x + 1;
      coralRun(P, true, a, b, q, h, S);
      if (D.w || !joins(x - 1, z)) post(a + (D.w ? 0 : 0.2), q);
      if (D.e || !joins(x + 1, z)) post(b - (D.e ? 0 : 0.2), q);
    }
    for (const [on, q] of [[D.w, x + k], [D.e, x + 1 - k]] as const) if (on) {
      const a = D.n ? z + k : z, b = D.s ? z + 1 - k : z + 1;
      coralRun(P, false, a, b, q, h, S);
      if (!D.n && !joins(x, z - 1)) post(q, a + 0.2);
      if (!D.s && !joins(x, z + 1)) post(q, b - 0.2);
    }
  } else {
    const n = joins(x, z - 1), s = joins(x, z + 1), e = joins(x + 1, z), w = joins(x - 1, z), cx = x + 0.5, cz = z + 0.5;
    if (w) coralRun(P, true, x, cx, cz, h, S);
    if (e) coralRun(P, true, cx, x + 1, cz, h, S);
    if (n) coralRun(P, false, z, cz, cx, h, S);
    if (s) coralRun(P, false, cz, z + 1, cx, h, S);
    if (((n || s) && (e || w)) || Number(n) + Number(s) + Number(e) + Number(w) < 2) post(cx, cz);
  }
  for (const p of posts) { const [a, b] = p.split(',').map(Number); coralPost(P, a, b, h, S, 0.08, 1.08); }
}

/**
 * Gate cells. In a wall line: a round-headed stone arch, its top drawn up at the ends. Standing free: a vermilion
 * gate of four columns, a tiled skirt right across and a second roof over the middle. A run of cells makes one
 * wide gate, built by its first cell; the opening clears 2.7.
 */
function gate(P: PortCtx, x: number, z: number, h: number): void {
  const is = (a: number, b: number) => P.propAt(a, b)?.type === 'gate', wallAt = (a: number, b: number) => { const q = P.propAt(a, b); return isFortification(q) && q?.type !== 'gate'; };
  const L = wallLinks(P, x, z), alongX = L.e || L.w || !(L.n || L.s), [dx, dz] = alongX ? [1, 0] : [0, 1];
  if (is(x - dx, z - dz)) return;
  let n = 1;
  while (is(x + dx * n, z + dz * n)) n++;
  const m = alongX ? x + n / 2 : z + n / 2, q0 = alongX ? z + 0.5 : x + 0.5, hw = n / 2 + 0.12;
  if (wallAt(x - dx, z - dz) || wallAt(x + dx * n, z + dz * n)) {
    const S = ks(P.K, CORAL), C = ks(P.K, PALECORAL), W = hw + 0.62, D = 0.62, F = alongX ? facesOf(m - W, q0 - D, m + W, q0 + D) : facesOf(q0 - D, m - W, q0 + D, m + W), front = alongX ? F.south : F.east, back = alongX ? F.north : F.west;
    const spring = h + Math.max(1.75, 2.7 - hw * 0.35), top = Math.max(h + 3.75, spring + hw + 0.45);
    for (const [a, b] of [[0, W - hw], [W + hw, 2 * W]]) fbox(S, front, a, b, h - 0.3, spring, -2 * D, 0, { v0: h, shadeBottom: 0.65 });
    archBay(S, C, front, W, hw, W, spring, top, -2 * D, 0, 'round', h);
    archBay(S, { quad() {}, tri() {}, quadW() {}, triW() {} }, back, W, hw, W, spring, top, -0.001, 0, 'round', h);
    for (const f of [alongX ? F.east : F.north, alongX ? F.west : F.south]) fbox(S, f, 0, f.len, spring, top, -0.05, 0, { v0: h });
    // ring of dressed stones round the arch, on both faces
    for (const f of [front, back]) for (let i = 0; i < 9; i++) {
      const a0 = (i / 9) * Math.PI, a1 = ((i + 0.9) / 9) * Math.PI, R = hw + 0.3, q = (a: number, r: number): V3 => fp(f, W + Math.cos(a) * r, spring + Math.sin(a) * r, 0.03);
      C.quad(q(a0, hw), q(a0, R), q(a1, R), q(a1, hw), [[0, 0], [0.3, 0], [0.3, 0.4], [0, 0.4]], f.n);
    }
    // coping, higher at both ends
    const M = (u: number, y: number, v: number): V3 => (alongX ? [m + u, y, q0 + v] : [q0 + v, y, m + u]), up = [-W - 0.08, -W * 0.6, 0, W * 0.6, W + 0.08], lift = [0.34, 0.08, 0, 0.08, 0.34], e = D + 0.07;
    for (let i = 0; i < 4; i++) {
      const [a, b] = [up[i], up[i + 1]], [ya, yb] = [top + lift[i], top + lift[i + 1]];
      for (const s of [1, -1]) {
        C.quad(M(a, top - 0.12, s * e), M(b, top - 0.12, s * e), M(b, yb + 0.12, s * e), M(a, ya + 0.12, s * e), [[a, 0], [b, 0], [b, 0.25], [a, 0.25]], alongX ? [0, 0, s] : [s, 0, 0]);
        C.quad(M(a, ya + 0.12, s * e), M(b, yb + 0.12, s * e), M(b, yb + 0.28, 0), M(a, ya + 0.28, 0), [[a, 0], [b, 0], [b, e], [a, e]], alongX ? [0, 1, s * 0.3] : [s * 0.3, 1, 0]);
      }
    }
    for (const s of [1, -1]) { const u = s * (W + 0.08), nn: V3 = alongX ? [s, 0, 0] : [0, 0, s]; C.quad(M(u, top - 0.12, e), M(u, top - 0.12, -e), M(u, top + 0.46, -e), M(u, top + 0.46, e), [[0, 0], [1.3, 0], [1.3, 0.5], [0, 0.5]], nn); C.tri(M(u, top + 0.46, e), M(u, top + 0.46, -e), M(u, top + 0.62, 0), [[0, 0], [1.3, 0], [0.6, 0.2]], nn); }
    return;
  }
  const M = (u: number, v: number): [number, number] => (alongX ? [m + u, q0 + v] : [q0 + v, m + u]);
  const B = (s: Surface, u0: number, u1: number, y0: number, y1: number, v0: number, v1: number) => { const p = M(u0, v0), q = M(u1, v1); box(ks(P.K, s), [Math.min(p[0], q[0]), h + y0, Math.min(p[1], q[1])], [Math.max(p[0], q[0]), h + y1, Math.max(p[1], q[1])], { skip: { bottom: false } }); };
  const R = (hu: number, hv: number): Rect => { const p = M(-hu, -hv), q = M(hu, hv); return { x0: Math.min(p[0], q[0]), x1: Math.max(p[0], q[0]), z0: Math.min(p[1], q[1]), z1: Math.max(p[1], q[1]) }; };
  const inner = n / 2 + 0.24, outer = n / 2 + 0.78, y1 = 3.05; // the outer columns stay inside the cell next to the opening
  for (const u of [-outer, -inner, inner, outer]) {
    const [a, b] = M(u, 0), r = Math.abs(u) === inner ? 0.14 : 0.115;
    cylinder(ks(P.K, PALECORAL), ks(P.K, PALECORAL), a, b, h - 0.2, h + 0.16, r + 0.1, 10);
    cylinder(ks(P.K, RED), ks(P.K, RED), a, b, h + 0.16, h + (Math.abs(u) === inner ? y1 + 0.9 : y1), r, 10);
  }
  // tie beams, a carved panel over the way, board screens in the side bays
  B(RED, -outer - 0.25, outer + 0.25, 2.72, 2.9, -0.08, 0.08);
  B(DEEPRED, -outer - 0.15, outer + 0.15, y1 - 0.1, y1 + 0.02, -0.13, 0.13);
  for (const s of [-1, 1]) { B(RED, Math.min(s * inner, s * outer), Math.max(s * inner, s * outer), 1.05, 1.17, -0.05, 0.05); B(DEEPRED, Math.min(s * inner, s * outer), Math.max(s * inner, s * outer), 2.9, y1 - 0.1, -0.04, 0.04); }
  const low = R(outer - 0.1, 0.16);
  skirt(P.K, low, 0.52, y1 + h + 0.36, 0.28, REDTILE, RED);
  B(DEEPRED, -outer + 0.1, outer - 0.1, y1, y1 + 0.34, -0.15, 0.15);
  B(LIME, -outer + 0.05, outer - 0.05, y1 + 0.34, y1 + 0.42, -0.18, 0.18);
  B(RED, -inner - 0.1, inner + 0.1, y1 + 0.42, y1 + 1.0, -0.12, 0.12);
  // name board, blue with a gold rim, blank: no real gate's words
  const f = alongX ? facesOf(m - 0.5, q0 - 0.12, m + 0.5, q0 + 0.12) : facesOf(q0 - 0.12, m - 0.5, q0 + 0.12, m + 0.5);
  for (const g of alongX ? [f.south, f.north] : [f.east, f.west]) { fbox(P.K('limewash', [0.95, 0.66, 0.2]), g, 0.02, 0.98, h + y1 + 0.46, h + y1 + 0.92, 0, 0.05); fbox(P.K('wood', [0.14, 0.22, 0.42]), g, 0.08, 0.92, h + y1 + 0.52, h + y1 + 0.86, 0.05, 0.065); }
  const T: RyRoof = { ...R(inner + 0.12, 0.24), H: h + y1 + 1.02, over: 0.42, g: null, what: 'top' };
  tileRoof(P.K, T, REDTILE, RED, RED);
  const y = T.H + 0.24 * RY.pitch, ru = inner - 0.12;
  B(LIME, -ru, ru, y - h - 0.1, y - h + 0.16, -0.15, 0.15);
  B(REDTILE, -ru - 0.03, ru + 0.03, y - h + 0.16, y - h + 0.25, -0.09, 0.09);
  for (const s of [-1, 1]) B(LIME, s * ru - 0.09, s * ru + 0.09, y - h - 0.08, y - h + 0.38, -0.17, 0.17);
}

export const ryukyuan: StyleKit = {
  id: 'ryukyuan',
  parts,
  lantern,
  cityWall,
  tower: wallTower,
  fountain: japanese.fountain,
  well,
  jars: (P, cx, cz, h, seed) => jars(P, cx, cz, h, seed, [0.66, 0.44, 0.33]),
  balustrade: lowWall,
  gate,
  stall: thatchStall,
  shipFlavor: 'chinese',
  flag: 'flag.ryukyu',
  shipFlag: 'flag.ryukyu',
  // banyan, a dense dark evergreen (citrus stands for the garcinia: both carry small orange fruit), banana, pine, banyan, fan palm
  treeSprite: (v) => treeOf(['banyan', 'citrus', 'banana', 'redpine', 'banyan', 'palm'], v),
  country: 'grass',
  wildTrees: ['banyan', 'citrus', 'redpine', 'banana', 'citrus', 'banyan', 'palm', 'redpine'],
};
