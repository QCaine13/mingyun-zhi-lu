// Malay-Makassar style — the bamboo and timber houses of south Sulawesi about 1700, and the beach camps its
// sailors put up on the north coast of Australia. Houses on piles with a ladder and a small bamboo porch, walls
// of plaited bamboo or boards, very steep thatch of nipa leaves with the gable to the street, a stepped gable
// board, two crossed boards standing out over the ridge; open sheds for trade, cooking and boat building; long
// smokehouses for trepang; a small plank hall of prayer under two tiers of thatch; bamboo look-outs.
// `house` with `wall: 'brick'` is something else: the bark shelter of the people whose country it is.
//
// All of it is drawn from general knowledge, not from surveyed buildings. Roof and leg numbers come from
// malayShape.ts, which heights.ts measures too.
import * as THREE from 'three';
import { FLAME_FRAMES, FLAME_H, FLAME_W } from '../../../art/flipbooks';
import { ATLAS, ATLAS_H, ATLAS_W } from '../../../art/atlas';
import { MA, type MaBuilding, type MaPlan, type MaRoof, type Rect, barkAt, maPlan, malayShape, porchOf } from '../../malayShape';
import { type Geo, type Tint, type V3, box, cross, cylinder, norm } from '../../kit';
import { propOccluderHeight } from '../../styles';
import { adecal, asz, bays, flagpole, surf } from '../common';
import { type Face, disc, facesOf, fbox, fp } from '../geom';
import { drawMasses, frustum } from '../massDraw';
import type { MatKey } from '../materials';
import { FLAG_FLUTTER } from '../motion';
import { isFortification, jars, wallLinks } from '../props';
import { cellSeed, rng } from '../seed';
import type { BCtx, Part, PortCtx, StyleKit, StyleParts, Surface } from '../types';
import { treeOf } from '../types';

// ---------------- palette ----------------
/** weathered pile timber, sawn boards, green and dry bamboo */
const PILE: Surface = { mat: 'wood', tint: [0.4, 0.32, 0.26] };
const DARK: Surface = { mat: 'wood', tint: [0.24, 0.17, 0.12] };
const BEAM: Surface = { mat: 'wood', tint: [0.52, 0.38, 0.27] };
const FLOOR: Surface = { mat: 'wood', tint: [0.78, 0.57, 0.35] };
const CANE: Surface = { mat: 'wood', tint: [0.95, 0.83, 0.48] };
const GREENCANE: Surface = { mat: 'wood', tint: [0.7, 0.72, 0.4] };
const RATTAN: Surface = { mat: 'wood', tint: [0.62, 0.42, 0.22] };
const BOARDS: Tint[] = [[0.62, 0.45, 0.32], [0.5, 0.37, 0.28], [0.7, 0.55, 0.4], [0.56, 0.47, 0.39]];
const SPLITS: Tint[] = [[1.32, 1.24, 0.92], [1.12, 1.1, 0.88], [1.42, 1.28, 0.86], [1.2, 1.2, 1.0]];
const PLAITS: Tint[] = [[1.02, 1.0, 0.86], [0.9, 0.9, 0.82], [1.1, 1.02, 0.78], [0.96, 0.98, 0.94]];
/** nipa thatch bleaches from brown to silver within a year or two */
const THATCH: Tint[] = [[1.14, 1.2, 1.36], [1.26, 1.24, 1.26], [1.02, 1.08, 1.24], [1.3, 1.34, 1.5]];
const FRESH: Tint = [1.44, 1.2, 0.8];
const SILVER: Tint = [1.32, 1.42, 1.66];
/** black fibre of the sugar palm: the lasting roof, for halls of prayer and great houses */
const BLACK: Tint = [0.52, 0.52, 0.58];
const CLAYS: Tint[] = [[0.6, 0.47, 0.38], [0.46, 0.4, 0.36], [0.7, 0.58, 0.46]];
const TREPANG: Tint = [0.26, 0.2, 0.18];

type KFn = (m: MatKey, t?: Tint) => Geo;
const ks = (K: KFn, s: Surface) => K(s.mat, s.tint);
const plans = new WeakMap<BCtx, MaPlan>();
const plan = (c: BCtx): MaPlan => {
  let p = plans.get(c);
  if (!p) plans.set(c, (p = maPlan(c.b, c.base)));
  return p;
};
const maOf = (c: BCtx) => (c.b as MaBuilding).ma!;
const litter = (c: BCtx) => c.b.litWindows && c.r() < 0.8;
const thatchOf = (c: BCtx): Tint => {
  const t = c.b.roofTile;
  return t === 'plastered' ? FRESH : t === 'slate' ? SILVER : t === 'glazed' ? BLACK : THATCH[c.ch.accent];
};
/** a side wall standing against the next house has no openings */
const free = (c: BCtx, f: Face): boolean => { const p = fp(f, f.len / 2, 0, 0.5); return !c.P.buildingAt(Math.floor(p[0]), Math.floor(p[2])); };
const grand = (c: BCtx) => c.b.kind === 'palace' || c.b.kind === 'harbor';

// ---------------- small geometry ----------------
const mix = (p: V3, q: V3, t: number): V3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
const add = (p: V3, n: V3, k: number): V3 => [p[0] + n[0] * k, p[1] + n[1] * k, p[2] + n[2] * k];
/** a pole or board between any two points, `w` wide across and `h` thick */
function stick(g: Geo, p: V3, q: V3, w: number, h = w, ends = true): void {
  const d: V3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = Math.hypot(...d), u = norm(d), s = Math.abs(u[1]) > 0.98 ? ([1, 0, 0] as V3) : norm(cross(u, [0, 1, 0])), t = norm(cross(s, u));
  const at = (v: V3, a: number, b: number): V3 => add(add(v, s, (a * w) / 2), t, (b * h) / 2);
  for (const [a0, b0, a1, b1, n] of [[-1, 1, 1, 1, t], [1, -1, 1, 1, s], [-1, -1, -1, 1, add([0, 0, 0], s, -1)], [-1, -1, 1, -1, add([0, 0, 0], t, -1)]] as const)
    g.quad(at(p, a0, b0), at(p, a1, b1), at(q, a1, b1), at(q, a0, b0), [[0, 0], [w, 0], [w, L], [0, L]], n as V3);
  if (ends) for (const [v, k] of [[p, -1], [q, 1]] as const) g.quad(at(v, -1, -1), at(v, 1, -1), at(v, 1, 1), at(v, -1, 1), [[0, 0], [w, 0], [w, h], [0, h]], add([0, 0, 0], u, k));
}
/** round upright post */
const post = (g: Geo, x: number, z: number, y0: number, y1: number, r: number, seg = 6): void => frustum(g, { x, z, r0: r * 1.08, r1: r * 0.92, y0, y1, seg });
/** part of an atlas picture (texels from its left and foot) filling a piece of a face */
function patch(g: Geo, f: Face, t0: number, t1: number, y0: number, y1: number, d: number, id: string, skip = 0): void {
  const r = ATLAS[id], u0 = (r.x + skip) / ATLAS_W, u1 = u0 + ((t1 - t0) * 16) / ATLAS_W, v0 = 1 - (r.y + r.h) / ATLAS_H, v1 = v0 + ((y1 - y0) * 16) / ATLAS_H;
  g.quad(fp(f, t0, y0, d), fp(f, t1, y0, d), fp(f, t1, y1, d), fp(f, t0, y1, d), [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], f.n);
}
function flame(P: PortCtx, x: number, y: number, z: number, k = 1): void {
  const w = (FLAME_W / 32) * k, h = (FLAME_H / 16) * k, u = 1 / FLAME_FRAMES, uv = [[0, 0], [u, 0], [u, 1], [0, 1]] as const;
  P.kit.animated({ kind: 'flipbook', pivot: [x, y, z], frames: FLAME_FRAMES, fps: 9 }, () => {
    const G = P.K('flame');
    G.quad([x - w, y, z], [x + w, y, z], [x + w, y + h, z], [x - w, y + h, z], uv, [0, 0, 1]);
    G.quad([x, y, z + w], [x, y, z - w], [x, y + h, z - w], [x, y + h, z + w], uv, [1, 0, 0]);
  });
}
/** ring of hearth stones with burning wood in it */
function fire(P: PortCtx, x: number, z: number, y: number, r: number, k = 0.8): void {
  const S = P.K('adobe', [0.46, 0.55, 0.68]), W = ks(P.K, DARK);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + 0.3, s = r * (0.3 + (i % 3) * 0.05); frustum(S, { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, r0: s, r1: s * 0.6, y0: y - 0.03, y1: y + s * 0.9, seg: 5 }); }
  for (const a of [0.4, 1.5, 2.6]) stick(W, [x - Math.cos(a) * r * 1.2, y + 0.04, z - Math.sin(a) * r * 1.2], [x + Math.cos(a) * r * 0.8, y + 0.12, z + Math.sin(a) * r * 0.8], 0.07);
  flame(P, x, y + 0.04, z, k);
}
/** earthenware cooking or water pot */
function pot(K: KFn, x: number, z: number, y: number, s: number, tint: Tint): void {
  const g = K('adobe', tint), at = [[0.13, 0], [0.23, 0.14], [0.22, 0.27], [0.11, 0.38], [0.15, 0.44]];
  for (let i = 0; i < 4; i++) frustum(g, { x, z, r0: at[i][0] * s, r1: at[i + 1][0] * s, y0: y + at[i][1] * s, y1: y + at[i + 1][1] * s, seg: 8 });
  disc(ks(K, DARK), x, z, y + 0.42 * s, 0.11 * s, 8);
}
/** open round basket heaped with something */
function basket(K: KFn, x: number, z: number, y: number, r: number, h: number, fill: Tint, mat: MatKey = 'adobe'): void {
  cylinder(K('palmRib', [1.1, 0.98, 0.72]), null, x, z, y, y + h, r * 0.8, 8, 'world', 1, r);
  frustum(K(mat, fill), { x, z, r0: r * 0.94, r1: r * 0.3, y0: y + h * 0.86, y1: y + h * 0.86 + r * 0.5, seg: 8 });
}
/** a mat on the ground or floor */
const mat = (K: KFn, x0: number, x1: number, z0: number, z1: number, y: number, tint: Tint = [1, 1, 1]) => K('mat', tint).quadW([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [1, 0, 0], [0, 0, -1], x0, -z1, [0, 1, 0]);

// ---------------- thatch ----------------
/**
 * One slope of nipa thatch from the eave a-b up to d-c (d over a), laid in courses that lap like shingles: the
 * lower edge of each course stands off the one below, so every row casts a line of shadow.
 */
function courses(K: KFn, tint: Tint, a: V3, b: V3, c: V3, d: V3, out: V3, lip: number = MA.lift): void {
  const g = K('makuti', tint), under = K('makuti', [tint[0] * 0.42, tint[1] * 0.38, tint[2] * 0.36]), ab = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), up = norm([(c[0] + d[0] - a[0] - b[0]) / 2, (c[1] + d[1] - a[1] - b[1]) / 2, (c[2] + d[2] - a[2] - b[2]) / 2]);
  let n = norm(cross(ab, up));
  if (n[1] < 0) n = add([0, 0, 0], n, -1);
  const L = Math.max(Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) * Math.abs(up[1] / Math.max(1e-6, norm([d[0] - a[0], d[1] - a[1], d[2] - a[2]])[1])), 0.1), m = Math.max(1, Math.round(L / 0.46));
  const u = (p: V3) => p[0] * ab[0] + p[2] * ab[2];
  for (let i = 0; i < m; i++) {
    const p = add(mix(a, d, i / m), n, 0.075), q = add(mix(b, c, i / m), n, 0.075), r = add(mix(b, c, (i + 1) / m), n, 0.005), s = add(mix(a, d, (i + 1) / m), n, 0.005), v = (i % 8) * 0.5;
    if (Math.hypot(q[0] - p[0], q[2] - p[2]) < 1e-3) continue;
    g.quad(p, q, r, s, [[u(p), v], [u(q), v], [u(r), v + 0.48], [u(s), v + 0.48]], n, [0.96, 0.96, 1.02, 1.02]);
    const k = i ? 0.085 : 0.075 + lip, y = i ? n : ([0, 1, 0] as V3);
    under.quad(add(p, y, -k), add(q, y, -k), q, p, [[u(p), 0], [u(q), 0], [u(q), k], [u(p), k]], out, i ? [0.8, 0.8, 1, 1] : [1.3, 1.3, 1.9, 1.9]);
  }
}
/** leaves folded over the ridge from p to q, held by two canes and pairs of crossed pins */
function ridgeCap(K: KFn, tint: Tint, p: V3, q: V3, pitch: number): void {
  const d = norm([q[0] - p[0], 0, q[2] - p[2]]), s: V3 = [d[2], 0, -d[0]], L = Math.hypot(q[0] - p[0], q[2] - p[2]), R = MA.ridge, g = K('makuti', [tint[0] * 0.8, tint[1] * 0.78, tint[2] * 0.76]), C = ks(K, CANE);
  const at = (v: V3, k: number, y: number): V3 => [v[0] + s[0] * k, v[1] + y, v[2] + s[2] * k];
  for (const k of [-1, 1]) {
    const e = R.h - R.half * pitch * 0.92;
    g.quad(at(p, k * R.half, e), at(q, k * R.half, e), at(q, 0, R.h), at(p, 0, R.h), [[0, 0.02], [L, 0.02], [L, 0.44], [0, 0.44]], [s[0] * k * pitch, 1, s[2] * k * pitch]);
    g.quad(at(p, k * R.half, e - 0.08), at(q, k * R.half, e - 0.08), at(q, k * R.half, e), at(p, k * R.half, e), [[0, 0], [L, 0], [L, 0.08], [0, 0.08]], [s[0] * k, 0.2, s[2] * k], [0.5, 0.5, 0.6, 0.6]);
    stick(C, at(p, k * R.half * 0.72, R.h - R.half * 0.72 * pitch + 0.05), at(q, k * R.half * 0.72, R.h - R.half * 0.72 * pitch + 0.05), 0.05);
  }
  const m = Math.max(1, Math.round(L / 0.85));
  for (let i = 0; i <= m; i++) { const v = mix(p, q, (0.08 + (L - 0.16) * (i / m)) / L); for (const k of [-1, 1]) stick(C, at(v, k * 0.25, R.h - 0.25 * pitch + 0.02), at(v, -k * 0.1, R.h + 0.13), 0.04); }
}

interface GableLook { wall: ((f: Face, half: number, y0: number, pitch: number) => void) | null; horn: number; tiers: number; wood: Surface }
function thatch(K: KFn, r: MaRoof, tint: Tint, look: GableLook, main?: MaRoof): void {
  const p = r.pitch, y0 = r.H + MA.lift, D = ks(K, DARK), F = facesOf(r.x0, r.z0, r.x1, r.z1), W = r.x1 - r.x0, Z = r.z1 - r.z0;
  if (r.form === 'shed') {
    const o = r.over, e = 0.26, yt = y0 + (Z + 0.18) * p, a: V3 = [r.x0 - e, y0 - o * p, r.z1 + o], b: V3 = [r.x1 + e, y0 - o * p, r.z1 + o], c: V3 = [r.x1 + e, yt, r.z0 - 0.18], d: V3 = [r.x0 - e, yt, r.z0 - 0.18];
    courses(K, tint, a, b, c, d, [0, 0, 1]);
    D.quad(add(a, [0, 1, 0], -MA.lift), add(b, [0, 1, 0], -MA.lift), add(c, [0, 1, 0], -MA.lift), add(d, [0, 1, 0], -MA.lift), [[0, 0], [W, 0], [W, Z], [0, Z]], [0, -1, 0], [0.6, 0.6, 0.5, 0.5]);
    for (const x of [r.x0 - e, r.x1 + e]) stick(ks(K, look.wood), [x, y0 - o * p - 0.06, r.z1 + o + 0.02], [x, yt - 0.06, r.z0 - 0.2], 0.07, 0.17);
    return;
  }
  if (r.form === 'hip') {
    const half = Math.min(W, Z) / 2, i = half - r.cut, yt = y0 + i * p, O = facesOf(r.x0 - r.over, r.z0 - r.over, r.x1 + r.over, r.z1 + r.over), ye = y0 - r.over * p, e = r.over + i;
    for (const f of Object.values(O)) {
      const a = fp(f, 0, ye), b = fp(f, f.len, ye), c = fp(f, f.len - e, yt, -e), d = fp(f, e, yt, -e);
      courses(K, tint, a, b, c, d, f.n);
      D.quad(fp(f, 0, ye - MA.lift), fp(f, f.len, ye - MA.lift), fp(f, f.len - r.over, r.H - 0.02, -r.over), fp(f, r.over, r.H - 0.02, -r.over), [[0, 0], [f.len, 0], [f.len, 0.5], [0, 0.5]], [0, -1, 0], [0.6, 0.6, 0.5, 0.5]);
      // a roll of leaves bound along each hip
      stick(K('makuti', [tint[0] * 0.84, tint[1] * 0.82, tint[2] * 0.8]), add(a, [0, 1, 0], 0.07), add(d, [0, 1, 0], 0.07), 0.2, 0.12);
    }
    return;
  }
  // gable: M(along the ridge, height, across it)
  const X = r.alongX, M = (a: number, y: number, q: number): V3 => (X ? [a, y, q] : [q, y, a]), cm = X ? (r.z0 + r.z1) / 2 : (r.x0 + r.x1) / 2, half = (X ? Z : W) / 2, a0 = X ? r.x0 : r.z0, a1 = X ? r.x1 : r.z1;
  const v0 = r.what === 'porch' ? 0 : r.what === 'hood' || r.what === 'cap' ? 0.14 : MA.verge, v1 = r.what === 'main' ? MA.verge : r.what === 'cap' ? 0.14 : r.front, yt = y0 + (half - r.cut) * p;
  for (const s of [-1, 1]) {
    const o = X && s > 0 ? r.front : r.over, ye = y0 - o * p, qe = cm + s * (half + o), qt = cm + s * r.cut, back = (i: number) => (main ? r.z1 - (i * p) / main.pitch : a0 - v0), n: V3 = X ? [0, 0, s] : [s, 0, 0];
    const A = M(a1 + v1, ye, qe), B = M(back(-o), ye, qe), C = M(back(half - r.cut), yt, qt), T = M(a1 + v1, yt, qt);
    courses(K, tint, A, B, C, T, n, r.what === 'hood' ? 0.05 : MA.lift);
    D.quad(add(A, [0, 1, 0], -MA.lift), add(B, [0, 1, 0], -MA.lift), add(C, [0, 1, 0], -MA.lift), add(T, [0, 1, 0], -MA.lift), [[0, 0], [1, 0], [1, 1], [0, 1]], [-n[0] * p, -1, -n[2] * p], [0.7, 0.7, 0.5, 0.5]);
    if (r.what === 'hood' || r.what === 'cap') continue;
    // barge boards, running on past the ridge as a pair of horns
    for (const [e, k] of main ? [[a1 + v1, 1]] : [[a1 + v1, 1], [a0 - v0, -1]]) {
      const h = look.horn, dy = h * p;
      stick(ks(K, look.wood), M(e + k * 0.02, ye - 0.1 - 0.06 * p, qe + s * 0.06), M(e + k * 0.02, yt + dy, cm - s * h), 0.07, 0.17);
    }
  }
  if (look.wall) for (const [f, on] of X ? [[F.east, true], [F.west, true]] as const : [[F.south, true], [F.north, r.what !== 'porch']] as const) if (on) {
    look.wall(f, half, r.H, p);
    // the stepped gable board: every step stands a little further out than the one below; more steps, higher rank
    for (let i = 0; i < look.tiers; i++) {
      const h = ((i + (look.tiers > 1 ? 0.55 : 0.9)) / (look.tiers + 0.9)) * half * p, w = half - h / p - 0.05, d = 0.05 + i * 0.05;
      if (w < 0.16) continue;
      fbox(ks(K, look.wood), f, half - w, half + w, r.H + h, r.H + h + 0.09, 0, d + 0.06, { skip: { bottom: false } });
      courses(K, tint, fp(f, half - w - 0.04, r.H + h + 0.07, d + 0.16), fp(f, half + w + 0.04, r.H + h + 0.07, d + 0.16), fp(f, half + w - 0.1, r.H + h + 0.2, 0.01), fp(f, half - w + 0.1, r.H + h + 0.2, 0.01), f.n, 0.0);
    }
  }
}

// ---------------- walls ----------------
/** the chosen wall between t0 and t1 of a face: split bamboo, plaited bamboo or boards; `top` narrows it to a gable */
function sheet(K: KFn, s: Surface, f: Face, t0: number, t1: number, y0: number, y1: number, d: number, top?: (y: number) => [number, number], shade: [number, number] = [0.8, 1]): void {
  const g = ks(K, s), row = s.mat === 'mat' ? 0.4 : 0.5, n = Math.max(1, Math.round((y1 - y0) / row)), h = (y1 - y0) / n, span = (y: number): [number, number] => (top ? top(y) : [t0, t1]);
  if (s.mat !== 'mat' && !top) {
    g.quadW(fp(f, t0, y0, d), fp(f, t1, y0, d), fp(f, t1, y1, d), fp(f, t0, y1, d), f.u, [0, 1, 0], 0, 0, f.n, [shade[0], shade[0], shade[1], shade[1]]);
  } else for (let i = 0; i < n; i++) {
    // plaiting: the twill leans the other way in every row, which makes the herringbone; the dyed bands of the texture are left out
    const a = y0 + i * h, b = a + h, [p, q] = span(a), [r, e] = span(b), k = s.mat === 'mat' && i % 2 ? -1 : 1, v = s.mat === 'mat' ? 0.5 : a, k0 = shade[0] + ((shade[1] - shade[0]) * i) / n, k1 = shade[0] + ((shade[1] - shade[0]) * (i + 1)) / n;
    g.quad(fp(f, p, a, d), fp(f, q, a, d), fp(f, e, b, d), fp(f, r, b, d), [[p * k, v], [q * k, v], [e * k, v + h], [r * k, v + h]], f.n, [k0, k0, k1, k1]);
  }
  if (s.mat === 'wood') {
    const J = K('wood', [s.tint[0] * 0.55, s.tint[1] * 0.52, s.tint[2] * 0.5]);
    for (let t = t0 + 0.3; t < t1 - 0.05; t += 0.34) { const e = top ? Math.min(y1, y1 - Math.abs(t - (t0 + t1) / 2) * ((y1 - y0) / ((t1 - t0) / 2))) : y1; if (e > y0 + 0.08) fbox(J, f, t - 0.018, t + 0.018, y0, e, d, d + 0.014); }
  }
}
const poleOf = (c: BCtx): Surface => (c.wall.mat === 'wood' ? BEAM : CANE);
/** uprights and rails that hold the sheets */
function frame(c: BCtx, f: Face, t0: number, t1: number, y0: number, y1: number, d: number, rails: number[] = [0.5]): void {
  const g = surf(c, poleOf(c)), n = Math.max(1, Math.round((t1 - t0) / 1.35));
  for (let i = 0; i <= n; i++) { const t = Math.max(t0 + 0.05, Math.min(t1 - 0.05, t0 + ((t1 - t0) * i) / n)); fbox(g, f, t - 0.05, t + 0.05, y0, y1, d, d + 0.055); }
  for (const k of [0.02, ...rails, 0.97]) { const y = y0 + (y1 - y0) * k; fbox(g, f, t0, t1, y - 0.035, y + 0.035, d, d + 0.045); }
}
/** a low barred window under a flap propped open with a stick */
function flapWindow(c: BCtx, f: Face, t: number, y: number, d: number, w = 0.875, h = 0.625): void {
  const wood = surf(c, BEAM), s = c.wall, y1 = y + h;
  patch(c.K(litter(c) ? 'openLit' : 'open'), f, t - w / 2, t + w / 2, y, y1, d + 0.02, 'jp.barred', 3);
  for (const k of [-1, 1]) fbox(wood, f, t + k * (w / 2 + 0.03) - 0.035, t + k * (w / 2 + 0.03) + 0.035, y - 0.06, y1 + 0.05, d, d + 0.07);
  for (const q of [y - 0.05, y1 + 0.02]) fbox(wood, f, t - w / 2 - 0.09, t + w / 2 + 0.09, q - 0.035, q + 0.035, d, d + 0.085);
  // the flap
  const o = 0.33, yf = y1 + 0.02, g = c.K(s.mat === 'wood' ? 'wood' : 'palmRib', s.mat === 'wood' ? s.tint : SPLITS[c.ch.tint]), a = fp(f, t - w / 2 - 0.05, yf, d + o), b = fp(f, t + w / 2 + 0.05, yf, d + o), e = fp(f, t + w / 2 + 0.05, y1 + 0.14, d + 0.06), q = fp(f, t - w / 2 - 0.05, y1 + 0.14, d + 0.06);
  g.quad(a, b, e, q, [[0, 0], [w, 0], [w, 0.42], [0, 0.42]], [f.n[0] * 0.4, 1, f.n[2] * 0.4]);
  c.K('wood', DARK.tint).quad(add(a, [0, 1, 0], -0.02), add(b, [0, 1, 0], -0.02), add(e, [0, 1, 0], -0.02), add(q, [0, 1, 0], -0.02), [[0, 0], [w, 0], [w, 0.4], [0, 0.4]], [0, -1, 0]);
  fbox(wood, f, t - w / 2 - 0.07, t + w / 2 + 0.07, yf - 0.03, yf + 0.02, d + o - 0.03, d + o + 0.02);
  stick(surf(c, CANE), fp(f, t + w * 0.3, y, d + 0.05), fp(f, t + w * 0.3, yf, d + o - 0.03), 0.03);
}
const doorId = (c: BCtx) => (c.wall.mat === 'wood' ? 'ry.door' : 'sa.door');
function door(c: BCtx, f: Face, t: number, y: number, d: number, id = doorId(c)): void {
  const { w, h } = asz(id), g = surf(c, BEAM);
  adecal(c.K('open'), fp(f, t, y + h / 2, d), f.n, id, false, 0.03);
  for (const k of [-1, 1]) fbox(g, f, t + k * (w / 2 + 0.05) - 0.05, t + k * (w / 2 + 0.05) + 0.05, y, y + h + 0.06, d, d + 0.08);
  fbox(g, f, t - w / 2 - 0.14, t + w / 2 + 0.14, y + h + 0.02, y + h + 0.12, d, d + 0.1);
  if (!c.b.litWindows) return;
  // a small oil lamp hangs by the door post
  const p = fp(f, t + (t > f.len / 2 ? -1 : 1) * (w / 2 + 0.2), y + Math.min(1.05, h - 0.32), d + 0.24);
  stick(surf(c, RATTAN), p, [p[0], y + h + 0.1, p[2]], 0.02, 0.02, false);
  box(c.K('lanternGlass', [1.2, 1.0, 0.75]), [p[0] - 0.05, p[1] - 0.12, p[2] - 0.05], [p[0] + 0.05, p[1] + 0.04, p[2] + 0.05], { uv: 'decal' });
  box(surf(c, BEAM), [p[0] - 0.08, p[1] - 0.17, p[2] - 0.08], [p[0] + 0.08, p[1] - 0.1, p[2] + 0.08]);
}
/** a ladder of flat treads up to a floor `y1` high; its foot stands `d0` out from the face, its head `d1` */
function ladder(K: KFn, f: Face, t: number, y0: number, y1: number, d0: number, d1: number, w = 0.34, s: Surface = BEAM, rail = false): void {
  const g = ks(K, s), n = Math.max(2, Math.round((y1 - y0) / 0.23));
  for (const k of [-1, 1]) {
    stick(g, fp(f, t + k * w, y0 - 0.05, d0), fp(f, t + k * w, y1 + 0.02, d1), 0.07, 0.11);
    if (rail) { stick(ks(K, CANE), fp(f, t + k * (w + 0.05), y0 + 0.6, d0 + 0.03), fp(f, t + k * (w + 0.05), y1 + 0.62, d1), 0.05); stick(ks(K, CANE), fp(f, t + k * (w + 0.05), y0 - 0.05, d0 + 0.03), fp(f, t + k * (w + 0.05), y0 + 0.66, d0 + 0.03), 0.06); }
  }
  for (let i = 1; i <= n; i++) { const k = i / (n + 0.4), y = y0 + (y1 - y0) * k, d = d0 + (d1 - d0) * k; fbox(ks(K, FLOOR), f, t - w, t + w, y - 0.025, y + 0.025, d - 0.09, d + 0.09, { skip: { bottom: false } }); }
}
/** rail of crossed canes along a floor edge */
function railing(K: KFn, f: Face, t0: number, t1: number, y: number, d: number, s: Surface = CANE, h = 0.6): void {
  if (t1 - t0 < 0.3) return;
  const g = ks(K, s), n = Math.max(1, Math.round((t1 - t0) / 0.46)), e = (t1 - t0) / n;
  for (const q of [0.1, h]) stick(g, fp(f, t0, y + q, d), fp(f, t1, y + q, d), 0.055);
  for (let i = 0; i < n; i++) { const a = t0 + i * e; stick(g, fp(f, a, y + 0.1, d), fp(f, a + e, y + h, d), 0.034, 0.034, false); stick(g, fp(f, a + e, y + 0.1, d + 0.02), fp(f, a, y + h, d + 0.02), 0.034, 0.034, false); }
  for (const t of [t0, t1]) stick(g, fp(f, t, y - 0.05, d), fp(f, t, y + h + 0.08, d), 0.07);
}

// ---------------- roofs ----------------
const mainRoof: Part = (c) => {
  const p = plan(c), k = c.b.kind, tint = p.what === 'prayer' && c.b.roofTile === 'terracotta' ? BLACK : thatchOf(c), tiers = k === 'palace' ? 5 : k === 'harbor' ? 3 : p.what === 'store' || c.b.floors > 1 ? 2 : 1;
  const wood: Surface = c.wall.mat === 'wood' || grand(c) ? BEAM : { mat: 'wood', tint: [0.7, 0.55, 0.36] };
  const filled = p.what !== 'yard', skin = p.what === 'open' || p.what === 'smoke' ? ({ mat: 'palmRib', tint: SPLITS[c.ch.tint] } as Surface) : c.wall;
  const wall = filled ? (f: Face, half: number, y0: number, pitch: number) => sheet(c.K, skin, f, 0, half * 2, y0 - 0.02, y0 + half * pitch, 0, (y) => { const e = Math.min(half, Math.max(0, (y - y0) / pitch)); return [e, half * 2 - e]; }, [0.72, 1]) : null;
  const look: GableLook = { wall, horn: grand(c) ? 0.5 : p.what === 'smoke' || p.what === 'open' || p.what === 'yard' ? 0.26 : 0.4, tiers: p.what === 'stilt' || p.what === 'store' ? tiers : 0, wood };
  const main = p.roofs[0];
  for (const r of p.roofs) {
    thatch(c.K, r, tint, r.what === 'porch' ? { ...look, tiers: Math.min(3, tiers) } : r.what === 'cap' ? { ...look, wall: null } : look, r.what === 'porch' ? main : undefined);
    if (r.form === 'shed' || r.cut > 0) continue;
    const half = (r.form === 'hip' ? Math.min(r.x1 - r.x0, r.z1 - r.z0) : r.alongX ? r.z1 - r.z0 : r.x1 - r.x0) / 2, y = r.H + MA.lift + half * r.pitch, e = r.form === 'hip' ? half - 0.1 : -MA.verge + 0.04;
    if (r.alongX) ridgeCap(c.K, tint, [r.x0 + e, y, (r.z0 + r.z1) / 2], [r.x1 - e, y, (r.z0 + r.z1) / 2], r.pitch);
    else { const x = (r.x0 + r.x1) / 2, back = r.what === 'porch' ? r.z0 - 0.1 : r.z0 + e; ridgeCap(c.K, tint, [x, y, back], [x, y, r.z1 - (r.what === 'porch' ? -r.front + 0.04 : e)], r.pitch); }
  }
  if (p.what === 'smoke') {
    const [m, cap] = p.roofs, a = m.alongX ? [m.x0, m.x1] : [m.z0, m.z1], M = (u: number, y: number, v: number): V3 => (m.alongX ? [u, y, p.ridge.cm + v] : [p.ridge.cm + v, y, u]), yt = m.H + MA.lift + ((m.alongX ? m.z1 - m.z0 : m.x1 - m.x0) / 2 - m.cut) * m.pitch;
    for (let i = 0, n = Math.max(2, Math.round((a[1] - a[0]) / 1.3)); i <= n; i++) for (const s of [-1, 1]) { const u = a[0] + 0.1 + ((a[1] - a[0] - 0.2) * i) / n; stick(c.K('wood', PILE.tint), M(u, yt - 0.2, s * m.cut), M(u, cap.H + 0.12, s * m.cut), 0.07); }
    for (const u of [a[0] + 0.25, a[1] - 0.25]) c.P.kit.emit({ at: M(u, cap.H + 0.25, 0.1), kind: 'smoke', rate: 2.6 });
  }
  if (p.what === 'prayer') {
    // the slatted neck between the two roofs
    const h = p.roofs[1], F = facesOf(h.x0, h.z0, h.x1, h.z1), y = h.H - MA.tiers.neck - 0.35;
    for (const f of Object.values(F)) {
      sheet(c.K, { mat: 'wood', tint: [0.3, 0.22, 0.17] }, f, 0, f.len, y, h.H + 0.05, 0);
      for (let t = 0.08, n = Math.max(3, Math.round(f.len / 0.24)), i = 0; i <= n; i++) fbox(surf(c, BEAM), f, t + ((f.len - 0.16) * i) / n - 0.035, t + ((f.len - 0.16) * i) / n + 0.035, y, h.H, 0, 0.06);
    }
    const CLAY: Surface = { mat: 'adobe', tint: [0.7, 0.5, 0.4] }, fin = p.masses.filter((m) => m.role === 'finial');
    drawMasses(c, fin, { finial: CLAY });
    for (const m of fin) if (m.t === 'drum') frustum(surf(c, CLAY), { x: m.x, z: m.z, r0: 0.12, r1: 0, y0: m.y1, y1: m.y1 + MA.tiers.point, seg: 8 });
  }
  if (p.hood) {
    const h = p.hood, F = facesOf(h.x0 + 0.06, h.z0 + 0.06, h.x1 - 0.06, h.z1 - 0.06);
    for (const f of Object.values(F)) for (const t of [0.04, f.len - 0.04]) stick(surf(c, CANE), fp(f, t, h.H - 0.55), fp(f, t, h.H + 0.1), 0.05);
    thatch(c.K, h, tint, { ...look, wall: null, tiers: 0 });
    c.P.kit.emit({ at: [(h.x0 + h.x1) / 2, h.H + 0.1, (h.z0 + h.z1) / 2], kind: 'smoke', rate: 2.6 });
  }
  c.ridge = p.ridge;
  for (const m of p.masses) c.roofTop = Math.max(c.roofTop, m.t === 'dome' ? m.y0 + m.r : m.y1);
};

// ---------------- buildings on piles ----------------
/** a floor on piles; `notch` leaves a gap in the front edge for the head of the ladder */
function pileFloor(c: BCtx, R: Rect, yd: number, front: number, notch: { t: number; w: number; d: number } | null, guards = false): void {
  const g = surf(c, FLOOR), B = surf(c, BEAM), P = surf(c, PILE), W = R.x1 - R.x0, D = R.z1 - R.z0, T = 0.1, fl = (x0: number, x1: number, z0: number, z1: number) => { if (x1 - x0 > 0.02 && z1 - z0 > 0.02) box(g, [x0, yd - T, z0], [x1, yd, z1], { skip: { bottom: false } }); };
  if (notch) {
    const x = R.x0 + notch.t;
    fl(R.x0, R.x1, R.z0, R.z1 - notch.d);
    fl(R.x0, x - notch.w, R.z1 - notch.d, R.z1);
    fl(x + notch.w, R.x1, R.z1 - notch.d, R.z1);
  } else fl(R.x0, R.x1, R.z0, R.z1);
  const nx = Math.max(1, Math.round(W / 1.5)), nz = Math.max(1, Math.round(D / 1.6));
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = R.x0 + 0.12 + ((W - 0.24) * i) / nx, z = R.z0 + 0.12 + ((D - 0.24) * j) / nz;
    if (notch && j === nz && Math.abs(x - R.x0 - notch.t) < notch.w + 0.04) continue;
    post(P, x, z, c.base - 0.1, yd - T, guards ? 0.13 : 0.095);
    if (guards) cylinder(surf(c, FLOOR), surf(c, FLOOR), x, z, yd - T - 0.26, yd - T - 0.2, 0.27, 8); // flat collars keep the rats out
  }
  // floor beams running out at both ends
  for (let j = 0; j <= nz; j++) { const z = R.z0 + 0.12 + ((D - 0.24) * j) / nz; if (!(notch && j === nz)) box(B, [R.x0 - 0.1, yd - T - 0.12, z - 0.05], [R.x1 + 0.1, yd - T, z + 0.05], { skip: { bottom: false } }); }
  if (notch) for (const [a, b] of [[R.x0 - 0.1, R.x0 + notch.t - notch.w], [R.x0 + notch.t + notch.w, R.x1 + 0.1]]) box(B, [a, yd - T - 0.12, R.z1 - 0.17], [b, yd - T, R.z1 - 0.07], { skip: { bottom: false } });
  void front;
}
/** what a household keeps in the shade under the floor */
function underHouse(c: BCtx, R: Rect, yd: number): void {
  if (yd - c.base < 0.7) return;
  const r = c.r, z = R.z1 - 0.55, W = R.x1 - R.x0, spots = [0.17, 0.83].map((k) => R.x0 + W * k), south = c.doorF === c.front;
  spots.forEach((x, i) => {
    if (south && Math.abs(x - c.x0 - c.doorT) < 0.75) return;
    const q = Math.floor(r() * 4);
    if (q === 0) for (let k = 0; k < 7; k++) stick(surf(c, k % 2 ? PILE : BEAM), [x - 0.42, c.base + 0.06 + (k > 3 ? 0.12 : 0), z - 0.24 + (k % 4) * 0.13 + (k > 3 ? 0.06 : 0)], [x + 0.42, c.base + 0.06 + (k > 3 ? 0.12 : 0), z - 0.24 + (k % 4) * 0.13 + (k > 3 ? 0.06 : 0)], 0.12);
    else if (q === 1) { pot(c.K, x - 0.2, z, c.base, 1.15, CLAYS[c.ch.tint % 3]); pot(c.K, x + 0.28, z + 0.12, c.base, 0.85, CLAYS[(c.ch.tint + 1) % 3]); }
    else if (q === 2) { basket(c.K, x, z, c.base, 0.27, 0.34, [0.9, 0.75, 0.5]); frustum(surf(c, PILE), { x: x + 0.52, z: z - 0.1, r0: 0.13, r1: 0.19, y0: c.base, y1: c.base + 0.4, seg: 8 }); }
    else basket(c.K, x, z, c.base, 0.3, 0.3, TREPANG);
    void i;
  });
}

function stiltHouse(c: BCtx): void {
  const p = plan(c), f = c.front, south = c.doorF === f, yd = c.base + p.lift, D = c.z1 - c.z0, W = c.x1 - c.x0, dp = porchOf(c.b), two = c.floors > 1, y2 = c.base + c.fh, top = c.H + 0.02, deep = dp >= 0.65;
  const R: Rect = { x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z1 }, notch = south && deep ? { t: c.doorT, w: 0.46, d: Math.min(0.56, dp - 0.25) } : null;
  pileFloor(c, R, yd, dp, notch);
  underHouse(c, R, yd);
  // the closed room behind the porch
  const e = 0.07, B = facesOf(c.x0 + e, c.z0 + e, c.x1 - e, c.z1 - dp), yr = two ? y2 : top;
  for (const g of Object.values(B)) {
    sheet(c.K, c.wall, g, 0, g.len, yd, yr, 0);
    frame(c, g, 0, g.len, yd, yr, 0.004, two ? [0.4] : [0.36]);
  }
  if (two) {
    // the upper room reaches out over the porch
    const U = facesOf(c.x0 + e, c.z0 + e, c.x1 - e, c.z1 - 0.05);
    box(surf(c, BEAM), [c.x0 - 0.06, y2 - 0.12, c.z0 - 0.02], [c.x1 + 0.06, y2 + 0.02, c.z1 + 0.06], { skip: { bottom: false } });
    for (const g of Object.values(U)) {
      sheet(c.K, c.wall, g, 0, g.len, y2, top, 0, undefined, [0.92, 1]);
      frame(c, g, 0, g.len, y2, top, 0.004, [0.2]);
      if (g.side === 'north' || (g.side !== 'south' && !free(c, g))) continue;
      for (let i = 1; i < c.floors; i++) for (const t of bays(g.len, 1.7, 0.2)) flapWindow(c, g, t, c.base + i * c.fh + c.fh * 0.34, 0.02);
    }
  }
  // porch posts carry the front of the roof
  const n = Math.max(2, Math.round(W / 1.7)), yp = two ? y2 - 0.1 : c.H;
  if (deep) {
    for (let i = 0; i <= n; i++) {
      const t = Math.max(0.12, Math.min(W - 0.12, (W * i) / n));
      if (south && Math.abs(t - c.doorT) < 0.62) continue;
      const q = fp(f, t, 0, -0.12);
      post(surf(c, poleOf(c)), q[0], q[2], yd - 0.1, yp, 0.075);
    }
    for (const [a, b] of south ? [[0.12, c.doorT - 0.52], [c.doorT + 0.52, W - 0.12]] : [[0.12, W - 0.12]]) railing(c.K, f, a, b, yd, -0.12, grand(c) ? BEAM : CANE);
    for (const g of [c.F.east, c.F.west]) railing(c.K, g, g.side === 'east' ? 0.12 : D - dp, g.side === 'east' ? dp : D - 0.12, yd, -0.12, grand(c) ? BEAM : CANE);
  }
  if (!two) fbox(surf(c, BEAM), f, -0.08, W + 0.08, c.H - 0.14, c.H + 0.04, -0.2, 0.02, { skip: { bottom: false } });
  // door, windows, ladder
  const df = south ? B.south : B[c.b.door], inner = (g: Face, t: number) => { const q = fp(c.F[g.side], t, 0); return g.side === 'south' || g.side === 'north' ? Math.abs(q[0] - g.a[0]) : Math.abs(q[2] - g.a[2]); }, dt = inner(df, c.doorT);
  door(c, df, dt, yd, 0.03);
  if (south) ladder(c.K, f, c.doorT, c.base, yd, notch ? 0.2 : 0.36, notch ? -notch.d + 0.02 : 0, 0.36, BEAM, grand(c));
  else ladder(c.K, c.doorF, c.doorT, c.base, yd, 0.42, 0.02, 0.36);
  for (const g of [B.south, B.east, B.west]) {
    if (g !== B.south && !free(c, c.F[g.side])) continue;
    for (const t of bays(g.len, 1.55, 0.12)) if (g !== df || Math.abs(t - dt) > 1.12) flapWindow(c, g, t, yd + 0.62, 0.03, g.len > 3 || g !== B.south ? 0.875 : 0.7);
  }
}

/** a closed store of boards high on thick piles */
function pileStore(c: BCtx): void {
  const p = plan(c), yd = c.base + p.lift, e = 0.1, dp = c.z1 - c.z0 >= 3 ? 0.62 : 0, south = c.doorF === c.front, B = facesOf(c.x0 + e, c.z0 + e, c.x1 - e, c.z1 - (south ? dp : e)), notch = south && dp ? { t: c.doorT, w: 0.42, d: 0.42 } : null;
  pileFloor(c, { x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z1 }, yd, dp, notch, true);
  for (const g of Object.values(B)) {
    sheet(c.K, c.wall, g, 0, g.len, yd, c.H + 0.02, 0);
    frame(c, g, 0, g.len, yd, c.H, 0.004, [0.33, 0.66]);
    if (g.side !== 'north' && g.side !== c.b.door) for (const t of bays(g.len, 2, 0.3)) patch(c.K('open'), g, t - 0.4, t + 0.4, c.H - 0.62, c.H - 0.3, 0.02, 'jp.barred', 3);
  }
  const df = B[c.b.door];
  door(c, df, df.side === 'south' || df.side === 'north' ? Math.abs(fp(c.doorF, c.doorT, 0)[0] - df.a[0]) : Math.abs(fp(c.doorF, c.doorT, 0)[2] - df.a[2]), yd, 0.03, 'ry.door');
  ladder(c.K, c.doorF, c.doorT, c.base, yd, notch ? 0.24 : 0.45, notch ? -0.4 : 0.02, 0.32);
  underHouse(c, { x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z1 }, yd);
}

/** open meeting hall: a raised floor, posts, a rail all round, no walls */
function meetingHall(c: BCtx): void {
  const p = plan(c), yd = c.base + p.lift, W = c.x1 - c.x0, D = c.z1 - c.z0, deep = D >= 3, notch = c.doorF === c.front && deep ? { t: c.doorT, w: 0.6, d: 0.4 } : null;
  pileFloor(c, { x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z1 }, yd, 0, notch);
  sheds(c, yd, BEAM, 2.2);
  for (const g of Object.values(c.F)) {
    const cut = g === c.doorF ? [[0.14, c.doorT - 0.65], [c.doorT + 0.65, g.len - 0.14]] : [[0.14, g.len - 0.14]];
    for (const [a, b] of cut) railing(c.K, g, a, b, yd, -0.14, BEAM, 0.5);
  }
  // the back is screened with plaiting, mats lie on the floor
  const back = facesOf(c.x0 + 0.1, c.z0 + 0.1, c.x1 - 0.1, c.z1 - 0.1).north;
  if (c.b.door !== 'north') c.K(c.wall.mat, c.wall.tint).quadW([c.x0 + 0.1, yd, c.z0 + 0.12], [c.x1 - 0.1, yd, c.z0 + 0.12], [c.x1 - 0.1, c.H, c.z0 + 0.12], [c.x0 + 0.1, c.H, c.z0 + 0.12], [1, 0, 0], [0, 1, 0], 0, 0, [0, 0, 1], [0.6, 0.6, 0.6, 0.6]), sheet(c.K, c.wall, back, 0, back.len, yd, c.H, 0.02);
  for (const [a, b] of [[0.1, 0.45], [0.55, 0.9]]) mat(c.K, c.x0 + W * a, c.x0 + W * b, c.z0 + D * 0.4, c.z1 - 0.65, yd + 0.012, [1.05, 0.95, 0.85]);
  pot(c.K, c.x0 + 0.6, c.z1 - 0.8, yd, 0.9, CLAYS[1]);
  if (c.doorF === c.front) ladder(c.K, c.front, c.doorT, c.base, yd, notch ? 0.16 : 0.32, notch ? -0.38 : 0.02, 0.5); else ladder(c.K, c.doorF, c.doorT, c.base, yd, 0.34, 0.02, 0.5);
}

// ---------------- open sheds ----------------
/** posts round the footprint with a wall plate on them; the cell before the door stays clear */
function sheds(c: BCtx, y0: number, s: Surface, step = 1.9, r = 0.085): void {
  const g = surf(c, s);
  for (const f of Object.values(c.F)) {
    const n = Math.max(1, Math.round((f.len - 0.3) / step));
    for (let i = 0; i < n; i++) {
      const t = 0.15 + ((f.len - 0.3) * i) / n, q = fp(f, t, 0, -0.15);
      if (f === c.doorF && i > 0 && Math.abs(t - c.doorT) < 0.62) continue;
      post(g, q[0], q[2], y0 - 0.1, c.H, r);
    }
    fbox(g, f, -0.05, f.len + 0.05, c.H - 0.13, c.H + 0.03, -0.21, -0.09, { skip: { bottom: false } });
    // knee braces at the corners
    for (const k of [0, 1]) stick(g, fp(f, k ? f.len - 0.15 : 0.15, c.H - 0.6, -0.15), fp(f, k ? f.len - 0.62 : 0.62, c.H - 0.1, -0.15), 0.06);
  }
}
/** half-high or full back and side walls of a shed */
function screen(c: BCtx, sides: readonly ('north' | 'east' | 'west')[], h: number, s: Surface): void {
  const I = facesOf(c.x0 + 0.15, c.z0 + 0.15, c.x1 - 0.15, c.z1 - 0.15);
  for (const k of sides) {
    if (k === c.b.door) continue;
    const f = I[k], y1 = Math.min(c.H, c.base + h), o: Face = { ...f, a: fp(f, f.len, 0, -0.01), u: [-f.u[0], 0, -f.u[2]], n: [-f.n[0], 0, -f.n[2]] };
    sheet(c.K, s, f, 0, f.len, c.base - 0.05, y1, 0.0);
    sheet(c.K, s, o, 0, f.len, c.base - 0.05, y1, 0.0, undefined, [0.55, 0.75]);
    for (const y of [c.base + 0.35, y1 - 0.05]) fbox(surf(c, CANE), f, 0, f.len, y - 0.035, y + 0.035, -0.05, 0.05);
  }
}
/** goods set out on mats: dried trepang, rice, coconuts, cloth, pots */
function wares(c: BCtx, x: number, z: number, y: number, k: number): void {
  const K = c.K;
  mat(K, x - 0.62, x + 0.62, z - 0.45, z + 0.45, y + 0.014, k % 2 ? [1.05, 1, 0.85] : [0.95, 0.85, 0.7]);
  switch (k % 5) {
    case 0: for (const [a, b] of [[-0.3, 0], [0.25, -0.12], [0.1, 0.22]]) frustum(K('adobe', TREPANG), { x: x + a, z: z + b, r0: 0.24, r1: 0.06, y0: y, y1: y + 0.2, seg: 7 }); break;
    case 1: basket(K, x - 0.28, z, y, 0.25, 0.26, [1.5, 1.42, 1.2]); basket(K, x + 0.27, z - 0.05, y, 0.25, 0.26, [1.3, 0.95, 0.5]); break;
    case 2: for (const [a, b, h] of [[-0.3, 0, 0], [-0.05, 0.05, 0], [-0.18, 0.02, 0.17], [0.3, -0.1, 0]]) frustum(K('wood', [0.5, 0.56, 0.24]), { x: x + a, z: z + b, r0: 0.09, r1: 0.12, y0: y + h, y1: y + h + 0.12, seg: 7 }); break;
    case 3: for (let i = 0; i < 3; i++) box(K('canvas', ([[0.7, 0.24, 0.2], [0.28, 0.34, 0.55], [0.92, 0.76, 0.4]] as Tint[])[i]), [x - 0.5 + i * 0.34, y, z - 0.25], [x - 0.22 + i * 0.34, y + 0.14 + (i % 2) * 0.09, z + 0.22]); break;
    default: pot(K, x - 0.28, z, y, 0.8, CLAYS[0]); pot(K, x + 0.12, z - 0.1, y, 0.95, CLAYS[1]); pot(K, x + 0.38, z + 0.2, y, 0.65, CLAYS[2]);
  }
}
/** a low bench of bamboo to sit on */
function bench(c: BCtx, x0: number, x1: number, z0: number, z1: number, h = 0.36): void {
  const g = surf(c, CANE);
  for (const x of [x0 + 0.08, x1 - 0.08]) for (const z of [z0 + 0.06, z1 - 0.06]) box(g, [x - 0.04, c.base, z - 0.04], [x + 0.04, c.base + h - 0.04, z + 0.04]);
  box(c.K('palmRib', [1.4, 1.26, 0.86]), [x0, c.base + h - 0.05, z0], [x1, c.base + h + 0.01, z1], { skip: { bottom: false } });
}
/** where the front floor of a shed can hold something without blocking the way in */
const spots = (c: BCtx, step: number, gap: number): number[] => bays(c.x1 - c.x0, step, 0.35).filter((t) => c.doorF !== c.front || Math.abs(t - c.doorT) > gap);

function openShed(c: BCtx): void {
  const k = c.b.kind, W = c.x1 - c.x0, D = c.z1 - c.z0, split: Surface = { mat: 'palmRib', tint: SPLITS[c.ch.tint] };
  c.K('earth', [0.86, 0.8, 0.74]).quadW([c.x0 + 0.1, c.base + 0.01, c.z1 - 0.1], [c.x1 - 0.1, c.base + 0.01, c.z1 - 0.1], [c.x1 - 0.1, c.base + 0.01, c.z0 + 0.1], [c.x0 + 0.1, c.base + 0.01, c.z0 + 0.1], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
  sheds(c, c.base, GREENCANE, k === 'market' ? 2.1 : 1.9);
  if (k === 'market') {
    let i = c.ch.tint;
    for (const z of D >= 4 ? [c.z1 - 0.85, c.z1 - 2.2] : [c.z1 - 0.85]) for (const t of spots(c, 1.5, 0.95)) wares(c, c.x0 + t, z, c.base, i++);
    return;
  }
  if (k === 'tavern') {
    screen(c, ['north', 'west'], 1.25, split);
    const side = c.doorT < W / 2 ? 1 : -1, x = side > 0 ? c.x1 - 1.0 : c.x0 + 1.0, z = c.z1 - 0.95;
    fire(c.P, x, z, c.base, 0.36, 1);
    pot(c.K, x - 0.02, z - 0.1, c.base + 0.4, 1.0, [0.3, 0.26, 0.25]);
    for (const a of [-0.42, 0.42]) stick(surf(c, PILE), [x + a, c.base, z - 0.1], [x + a * 0.2, c.base + 1.05, z - 0.1], 0.05);
    c.P.kit.emit({ at: [x, c.base + 0.9, z], kind: 'smoke', rate: 1.6 });
    c.P.lanterns.push(new THREE.Vector3(x, c.base + 1.6, z + 0.3));
    const [a, b] = side > 0 ? [c.x0 + 0.4, Math.max(c.x0 + 1.3, c.x0 + c.doorT - 0.65)] : [Math.min(c.x1 - 1.3, c.x0 + c.doorT + 0.65), c.x1 - 0.4];
    if (b - a > 0.6) bench(c, a, b, c.z1 - 0.95, c.z1 - 0.5);
    if (D >= 4) { bench(c, c.x0 + 0.4, c.x1 - 0.4, c.z0 + 0.4, c.z0 + 1.1, 0.42); mat(c.K, c.x0 + 0.5, c.x0 + W * 0.5, c.z0 + 0.45, c.z0 + 1.05, c.base + 0.44); }
    for (let i = 0; i < 3; i++) pot(c.K, (side > 0 ? c.x1 : c.x0) - side * (0.42 + i * 0.44), c.z0 + (D >= 4 ? 1.55 : 0.55), c.base, 1.15 - i * 0.12, CLAYS[i]);
    return;
  }
  // a shop: closed at the back and sides, a bench of goods across the open front
  screen(c, ['north', 'east', 'west'], 9, c.wall);
  for (const [a, b] of c.doorF === c.front ? [[0.3, c.doorT - 0.55], [c.doorT + 0.55, W - 0.3]] : [[0.3, W - 0.3]]) {
    if (b - a < 0.5) continue;
    bench(c, c.x0 + a, c.x0 + b, c.z1 - 0.72, c.z1 - 0.18, 0.62);
    for (let t = a + 0.26, i = c.ch.tint; t < b - 0.16; t += 0.46, i++) {
      const x = c.x0 + t, z = c.z1 - 0.45, y = c.base + 0.63;
      if (i % 3 === 0) basket(c.K, x, z, y, 0.19, 0.16, i % 2 ? [1.4, 1.1, 0.55] : TREPANG); else if (i % 3 === 1) pot(c.K, x, z, y, 0.72, CLAYS[i % 2]); else box(c.K('canvas', i % 2 ? [0.72, 0.26, 0.2] : [0.3, 0.38, 0.58]), [x - 0.15, y, z - 0.17], [x + 0.15, y + 0.17, z + 0.17]);
    }
    // more hangs from the front beam
    for (let t = a + 0.35, i = 0; t < b - 0.2; t += 0.7, i++) { const q: V3 = [c.x0 + t, c.H - 0.14, c.z1 - 0.2]; stick(surf(c, RATTAN), q, [q[0], q[1] - 0.22, q[2]], 0.02); frustum(c.K(i % 2 ? 'palmRib' : 'wood', i % 2 ? [1.2, 1.05, 0.7] : [0.6, 0.5, 0.26]), { x: q[0], z: q[2], r0: 0.1, r1: 0.14, y0: q[1] - 0.42, y1: q[1] - 0.2, seg: 7 }); }
  }
}

/** a prau on chocks, half her planks off and the ribs showing */
function prau(c: BCtx, xa: number, xb: number, zc: number, y0: number): void {
  const L = xb - xa, N = 12, B = Math.min(0.72, L * 0.17, (c.z1 - c.z0) * 0.24), yk = y0 + 0.34, OLD = c.K('wood', [0.6, 0.42, 0.28]), NEW = c.K('wood', [0.98, 0.72, 0.44]), IN = c.K('wood', [0.4, 0.28, 0.2]), RIB = c.K('wood', [0.72, 0.5, 0.32]);
  if (L < 1.4) return;
  /** point of the shell: station i, side s, k = 0 keel, 1 bilge, 2 top strake, 3 gunwale */
  const at = (i: number, s: number, k: number, d = 0): V3 => { const q = (i / N) * 2 - 1, b = (B - d) * Math.max(0, 1 - Math.abs(q) ** 2.4) ** 0.75, rise = 0.5 * Math.abs(q) ** 3; return [xa + (L * i) / N, yk + rise + [0, 0.24, 0.5, 0.78][k] * (0.85 + 0.35 * q * q), zc + s * b * [0.04, 0.72, 0.95, 1][k]]; };
  for (let i = 0; i < N; i++) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
    if (k === 2 && i > 3 && i < 9 && s > 0) continue; // the planks still to come
    const g = k === 1 && i > 2 && i < 8 ? NEW : k === 2 && i >= 9 ? NEW : OLD, a = at(i, s, k), b = at(i + 1, s, k), q = at(i + 1, s, k + 1), r = at(i, s, k + 1), n = norm([0, k ? 0.1 : -0.9, s]), u: readonly [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]] = [[0, a[0]], [0, b[0]], [0.3, b[0]], [0.3, a[0]]];
    g.quad(a, b, q, r, u, n, [0.85, 0.85, 1, 1]);
    IN.quad(at(i, s, k, 0.03), at(i + 1, s, k, 0.03), at(i + 1, s, k + 1, 0.03), at(i, s, k + 1, 0.03), u, [-n[0], 0.4, -n[2]]);
  }
  for (let i = 1; i < N; i++) for (const s of [-1, 1]) { stick(RIB, at(i, s, 1, 0.05), at(i, s, 3, 0.05), 0.05); if (i % 3 === 0 && s > 0) stick(RIB, add(at(i, 1, 3), [0, 1, 0], -0.08), add(at(i, -1, 3), [0, 1, 0], -0.08), 0.07); }
  // stem and stern posts sweep up; chocks and props hold her
  for (const [i, k] of [[0, -1], [N, 1]]) stick(RIB, at(i, 0, 0), add(at(i, 0, 3), [k, 1.6, 0], 0.16), 0.09);
  for (const k of [0.25, 0.5, 0.75]) box(c.K('wood', PILE.tint), [xa + L * k - 0.11, y0, zc - 0.32], [xa + L * k + 0.11, yk + 0.06, zc + 0.32]);
  for (const k of [0.3, 0.68]) for (const s of [-1, 1]) stick(c.K('wood', GREENCANE.tint), [xa + L * k, y0, zc + s * (B + 0.42)], [xa + L * k, yk + 0.55, zc + s * B * 0.96], 0.06);
}
/** a boat shed on the sand */
function boatShed(c: BCtx): void {
  sheds(c, c.base, GREENCANE, 2.4, 0.1);
  const z = Math.max((c.z0 + c.z1) / 2, c.z1 - 1.05);
  prau(c, c.x0 + 0.55, c.x1 - 0.55, z, c.base);
  // sawn planks lie ready at the back
  for (let i = 0; i < 4; i++) stick(surf(c, i % 2 ? FLOOR : BEAM), [c.x0 + 0.4, c.base + 0.06 + i * 0.075, c.z0 + 0.45 + (i % 2) * 0.05], [c.x1 - 0.5, c.base + 0.06 + i * 0.075, c.z0 + 0.45 + (i % 2) * 0.05], 0.3, 0.07);
}

/** long low smokehouse for trepang: coarse split bamboo with a gap under the eave */
function smokeHouse(c: BCtx): void {
  const split: Surface = c.wall, y1 = c.H - 0.36, f0 = c.doorF, { w, h } = asz('sa.door');
  for (const f of Object.values(c.F)) {
    sheet(c.K, split, f, 0, f.len, c.base - 0.1, y1, -0.06);
    fbox(surf(c, DARK), f, 0.05, f.len - 0.05, y1, c.H, -0.3, -0.2);
    const n = Math.max(1, Math.round(f.len / 1.25)), g = surf(c, PILE);
    for (let i = 0; i <= n; i++) { const t = Math.max(0.08, Math.min(f.len - 0.08, (f.len * i) / n)); if (f === f0 && Math.abs(t - c.doorT) < w / 2 + 0.05) continue; const q = fp(f, t, 0, -0.03); post(g, q[0], q[2], c.base - 0.1, c.H, 0.07); }
    // two canes lashed across inside and out, slats in the gap
    for (const y of [0.55, 1.25, y1 - c.base - 0.04]) if (c.base + y <= y1) for (const [a, b] of f === f0 && y < h ? [[0, c.doorT - w / 2 - 0.1], [c.doorT + w / 2 + 0.1, f.len]] : [[0, f.len]]) if (b - a > 0.1) fbox(surf(c, GREENCANE), f, a, b, c.base + y - 0.035, c.base + y + 0.035, -0.04, 0.05);
    for (let t = 0.3; t < f.len - 0.1; t += 0.42) fbox(surf(c, CANE), f, t - 0.025, t + 0.025, y1, c.H, -0.09, -0.04);
  }
  door(c, f0, c.doorT, c.base, -0.03, 'sa.door');
  // split firewood stacked against the wall, baskets of the dried catch by the door
  const f = c.front, W = f.len, far = c.doorF === f && c.doorT < W / 2 ? W - 0.9 : 0.9;
  if (W >= 4) for (let i = 0; i < 9; i++) { const y = c.base + 0.06 + Math.floor(i / 3) * 0.12, d = 0.07 + (i % 3) * 0.1; stick(surf(c, i % 2 ? PILE : BEAM), fp(f, far - 0.55, y, d), fp(f, far + 0.55, y, d), 0.11); }
}

/** plank hall of prayer on a low stone-edged floor */
function prayerHall(c: BCtx): void {
  const yd = c.base + 0.3, W = c.x1 - c.x0;
  box(c.K('adobe', [0.5, 0.62, 0.78]), [c.x0 - 0.04, c.base - 0.3, c.z0 - 0.04], [c.x1 + 0.04, yd - 0.06, c.z1 + 0.04], { shadeBottom: 0.7 });
  box(surf(c, FLOOR), [c.x0 - 0.08, yd - 0.06, c.z0 - 0.08], [c.x1 + 0.08, yd, c.z1 + 0.08], { skip: { bottom: false } });
  const e = 0.08, B = facesOf(c.x0 + e, c.z0 + e, c.x1 - e, c.z1 - e), df = B[c.b.door], dt = df.side === 'south' || df.side === 'north' ? Math.abs(fp(c.doorF, c.doorT, 0)[0] - df.a[0]) : Math.abs(fp(c.doorF, c.doorT, 0)[2] - df.a[2]);
  for (const g of Object.values(B)) {
    sheet(c.K, c.wall, g, 0, g.len, yd, c.H + 0.02, 0);
    frame(c, g, 0, g.len, yd, c.H, 0.004, [0.28]);
    if (g.side !== 'north' && free(c, c.F[g.side])) for (const t of bays(g.len, 1.6, 0.25)) if (g !== df || Math.abs(t - dt) > 1.25) {
      const y = yd + 0.75;
      patch(c.K(litter(c) ? 'openLit' : 'open'), g, t - 0.375, t + 0.375, y, y + 0.8125, 0.02, 'jp.barred', 4);
      for (const [a, b, p, q] of [[-0.46, -0.37, -0.06, 0.87], [0.37, 0.46, -0.06, 0.87], [-0.5, 0.5, -0.11, 0], [-0.5, 0.5, 0.81, 0.92]]) fbox(surf(c, BEAM), g, t + a, t + b, y + p, y + q, 0, 0.09);
    }
  }
  door(c, df, dt, yd, 0.03, 'ry.door');
  fbox(surf(c, FLOOR), c.doorF, c.doorT - 0.7, c.doorT + 0.7, c.base - 0.2, c.base + 0.15, 0.04, 0.36);
  // the jar to wash from stands by the door
  const t = c.doorF === c.front ? (c.doorT + 1.25 < W - 0.2 ? c.doorT + 1.2 : Math.max(0.35, c.doorT - 1.2)) : 0.6, q = fp(c.front, t, 0, 0.3);
  pot(c.K, q[0], q[2], c.base, 1.25, CLAYS[0]);
}

/** bamboo look-out: legs, braces, a railed platform under a small roof, a ladder up to it */
function lookOut(c: BCtx): void {
  const W = c.x1 - c.x0, D = c.z1 - c.z0, G = surf(c, GREENCANE), h = c.H - c.base, yd = c.base + Math.max(1.0, h - 1.85), nx = Math.max(1, Math.round(W / 2.6)), nz = Math.max(1, Math.round(D / 2.6)), e = 0.3;
  const X = (i: number, k = 0) => c.x0 + e + ((W - 2 * e) * i) / nx + (nx && i === 0 ? -k : i === nx ? k : 0), Z = (j: number, k = 0) => c.z0 + e + ((D - 2 * e) * j) / nz + (j === 0 ? -k : j === nz ? k : 0);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    if (i > 0 && i < nx && j > 0 && j < nz) continue;
    // three canes lashed together, standing a little apart at the foot
    for (const [a, b] of [[0, 0], [0.09, 0.05], [0.03, -0.09]]) stick(G, [X(i, 0.2) + a, c.base - 0.1, Z(j, 0.2) + b], [X(i) + a * 0.7, c.H + 0.05, Z(j) + b * 0.7], 0.09);
    for (let y = c.base + 0.8; y < c.H - 0.3; y += 1.3) box(surf(c, RATTAN), [X(i, 0.2 * (1 - (y - c.base) / h)) - 0.1, y, Z(j, 0.2 * (1 - (y - c.base) / h)) - 0.13], [X(i, 0.2 * (1 - (y - c.base) / h)) + 0.16, y + 0.1, Z(j, 0.2 * (1 - (y - c.base) / h)) + 0.12]);
  }
  const O = facesOf(X(0), Z(0), X(nx), Z(nz)), m = Math.max(1, Math.round((yd - c.base) / 2.1));
  for (const f of Object.values(O)) {
    for (let k = 0; k < m; k++) {
      const ya = c.base + 0.25 + ((yd - c.base - 0.45) * k) / m, yb = c.base + 0.25 + ((yd - c.base - 0.45) * (k + 1)) / m;
      if (f.side !== c.b.door || k > 0) { stick(G, fp(f, 0, ya, 0.1), fp(f, f.len, yb, 0.06), 0.06); stick(G, fp(f, f.len, ya, 0.12), fp(f, 0, yb, 0.08), 0.06); }
    }
    railing(c.K, f, f.side === c.b.door ? 0.1 : 0, f.len, yd, 0.02, CANE, 0.66);
    fbox(surf(c, CANE), f, -0.2, f.len + 0.2, c.H - 0.06, c.H + 0.04, -0.06, 0.06, { skip: { bottom: false } });
  }
  for (let z = Z(0) - 0.1; z < Z(nz) + 0.1; z += 0.6) stick(G, [X(0) - 0.3, yd - 0.1, z], [X(nx) + 0.3, yd - 0.1, z], 0.08);
  box(c.K('palmRib', [1.4, 1.26, 0.86]), [X(0) - 0.12, yd - 0.05, Z(0) - 0.12], [X(nx) + 0.12, yd + 0.02, Z(nz) + 0.12], { skip: { bottom: false } });
  ladder(c.K, c.doorF, c.doorT, c.base, yd, 0.28, -0.22, 0.27, CANE);
  // a slit log hangs under the roof to sound the alarm
  const q: V3 = [X(0) + 0.35, c.H - 0.62, Z(nz) - 0.25];
  frustum(surf(c, PILE), { x: q[0], z: q[2], r0: 0.12, r1: 0.12, y0: q[1] - 0.3, y1: q[1] + 0.3, seg: 7 });
  box(surf(c, DARK), [q[0] - 0.025, q[1] - 0.22, q[2] + 0.1], [q[0] + 0.025, q[1] + 0.2, q[2] + 0.13]);
  stick(surf(c, RATTAN), [q[0], q[1] + 0.28, q[2]], [q[0], c.H, q[2]], 0.025);
}

// ---------------- the bark shelter ----------------
/** a sheet of stringybark bent over a frame of poles, open at both ends, a small fire in front */
function barkShelter(c: BCtx): void {
  const p = plan(c), y0 = c.base, OUT = c.K('wood', ([[0.62, 0.41, 0.28], [0.54, 0.39, 0.3], [0.68, 0.46, 0.31], [0.57, 0.44, 0.35]] as Tint[])[c.ch.tint]), IN = c.K('wood', [0.8, 0.52, 0.32]), POLE = c.K('wood', [0.46, 0.36, 0.29]), N = 12;
  p.arches.forEach((a, k) => {
    const at = (i: number, z: number, d: number): V3 => { const t = -1 + (2 * i) / N; return [a.x + t * (a.hw - d), y0 + (a.h - d) * barkAt(t) - (i === 0 || i === N ? 0.04 : 0), z]; };
    let u = 0;
    // three overlapping sheets, each a little out of line with the next
    const cuts = [0, 0.36, 0.7, 1].map((q) => a.z0 + (a.z1 - a.z0) * q);
    for (let i = 0; i < N; i++) {
      const A = at(i, 0, 0), B = at(i + 1, 0, 0), L = Math.hypot(B[0] - A[0], B[1] - A[1]), n: V3 = [-(B[1] - A[1]), B[0] - A[0], 0];
      for (let s = 0; s < 3; s++) {
        const o = s === 1 ? 0.035 : 0, za = cuts[s] - (s === 1 ? 0.07 : 0), zb = cuts[s + 1] + (s === 1 ? 0.07 : 0), P = (j: number, z: number): V3 => { const q = at(j, z, -o); return q; };
        OUT.quad(P(i, zb), P(i + 1, zb), P(i + 1, za), P(i, za), [[zb, u], [zb, u + L], [za, u + L], [za, u]], n, s === 1 ? [1.06, 1.06, 1, 1] : s ? [0.94, 0.94, 0.9, 0.9] : [0.98, 0.98, 0.94, 0.94]);
        if (s === 1) for (const [z, d] of [[zb, 1], [za, -1]]) OUT.quad(at(i, z, 0), at(i + 1, z, 0), P(i + 1, z), P(i, z), [[0, 0], [L, 0], [L, 0.04], [0, 0.04]], [0, 0, d], [0.5, 0.5, 0.5, 0.5]);
      }
      const D = 0.05;
      IN.quad(at(i, a.z1, D), at(i + 1, a.z1, D), at(i + 1, a.z0, D), at(i, a.z0, D), [[a.z1, u], [a.z1, u + L], [a.z0, u + L], [a.z0, u]], [-n[0], -n[1], 0], [0.8, 0.8, 0.4, 0.4]);
      for (const [z, d] of [[a.z1, 1], [a.z0, -1]]) IN.quad(at(i, z, D), at(i + 1, z, D), at(i + 1, z, 0), at(i, z, 0), [[0, 0], [L, 0], [L, 0.05], [0, 0.05]], [0, 0, d], [1.2, 1.2, 1.2, 1.2]);
      u += L;
    }
    // forked uprights and the poles they carry, showing at both ends
    for (const [z, d] of [[a.z1 - 0.1, 1], [a.z0 + 0.1, -1]] as const) {
      stick(POLE, [a.x + 0.05, y0 - 0.1, z], [a.x, y0 + a.h - 0.16, z], 0.08);
      for (const s of [-1, 1]) stick(POLE, [a.x, y0 + a.h - 0.2, z], [a.x + s * 0.1, y0 + a.h - 0.02 + (d > 0 ? 0 : 0), z], 0.055);
    }
    stick(POLE, [a.x, y0 + a.h - 0.1, a.z0 - 0.16], [a.x, y0 + a.h - 0.1, a.z1 + 0.2], 0.075);
    for (const s of [-1, 1]) stick(POLE, [a.x + s * a.hw * 0.74, y0 + a.h * barkAt(0.74) - 0.1, a.z0 - 0.1], [a.x + s * a.hw * 0.74, y0 + a.h * barkAt(0.74) - 0.1, a.z1 + 0.14], 0.06);
    // two poles laid over the bark hold it down against the wind
    for (const s of [-1, 1]) stick(POLE, [a.x + s * a.hw * 0.46, y0 + a.h * barkAt(0.46) + 0.05, a.z0 + 0.1], [a.x + s * a.hw * 0.46, y0 + a.h * barkAt(0.46) + 0.05, a.z1 - 0.12], 0.06);
    // paperbark spread on the floor, a carrying dish, a pandanus bag, spears leaning at the side
    c.K('wood', [1.0, 0.76, 0.54]).quadW([a.x - a.hw * 0.7, y0 + 0.02, a.z1 - 0.12], [a.x + a.hw * 0.7, y0 + 0.02, a.z1 - 0.12], [a.x + a.hw * 0.7, y0 + 0.02, a.z0 + 0.1], [a.x - a.hw * 0.7, y0 + 0.02, a.z0 + 0.1], [0, 0, 1], [1, 0, 0], 0, 0, [0, 1, 0], [0.95, 0.95, 0.6, 0.6]);
    const side = c.ch.ornament ? 1 : -1, dx = c.x0 + c.doorT;
    frustum(c.K('wood', [0.5, 0.33, 0.22]), { x: a.x - side * a.hw * 0.42, z: a.z1 - 0.3, r0: 0.14, r1: 0.22, y0: y0 + 0.03, y1: y0 + 0.13, seg: 8 });
    basket(c.K, a.x + side * a.hw * 0.5, a.z1 - 0.4, y0 + 0.02, 0.13, 0.24, [0.7, 0.6, 0.4]);
    for (const i of [0, 1, 2]) stick(c.K('wood', [0.66, 0.5, 0.36]), [a.x + side * (a.hw + 0.02 + i * 0.05), y0, a.z1 + 0.12 - i * 0.08], [a.x + side * a.hw * 0.5 + i * 0.05, y0 + 2.15 - i * 0.12, a.z1 - 0.25 - i * 0.05], 0.028);
    if (c.z1 - c.z0 >= 3) {
      let x = a.x + (k % 2 ? 0.25 : -0.25);
      if (c.doorF === c.front && Math.abs(x - dx) < 0.55) x = a.x + a.hw - 0.35 < dx + 0.55 ? a.x - a.hw + 0.4 : a.x + a.hw - 0.4;
      fire(c.P, x, c.z1 - 0.42, y0, 0.2, 0.62);
      c.P.kit.emit({ at: [x, y0 + 0.5, c.z1 - 0.42], kind: 'smoke', rate: 1.2 });
      if (k === 0) c.P.lanterns.push(new THREE.Vector3(x, y0 + 1.6, c.z1 - 0.1));
    }
  });
}

// ---------------- parts ----------------
/** the builder's floor under a footprint lies a finger lower than the street; under legs and open sheds that step shows, so lay the ground on level */
function level(c: BCtx, shade: number): void {
  const P = c.P, e = 0.04;
  for (let z = c.z0; z < c.z1; z++) for (let x = c.x0; x < c.x1; ) {
    const t = P.cell(x, z), h = P.elev(x, z), a = x;
    while (x < c.x1 && P.cell(x, z) === t && P.elev(x, z) === h) x++;
    if (t === 'water') continue;
    const x0 = a - (a === c.x0 ? e : 0), x1 = x + (x === c.x1 ? e : 0), z0 = z - (z === c.z0 ? e : 0), z1 = z + 1 + (z + 1 === c.z1 ? e : 0), y = h + 0.004;
    c.K(t).quadW([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0], [shade, shade, shade, shade]);
  }
}
const shell: Part = (c) => {
  if (plan(c).what !== 'prayer') level(c, plan(c).what === 'bark' ? 0.68 : 0.6);
  switch (plan(c).what) {
    case 'bark': return barkShelter(c);
    case 'store': return pileStore(c);
    case 'hall': return meetingHall(c);
    case 'smoke': return smokeHouse(c);
    case 'open': return openShed(c);
    case 'yard': return boatShed(c);
    case 'prayer': return prayerHall(c);
    case 'watch': return lookOut(c);
    default: return stiltHouse(c);
  }
};
const roofPart: Part = (c) => {
  if (plan(c).what === 'bark') { c.roofTop = plan(c).ridge.y; return; }
  mainRoof(c);
  // a lean-to stands higher at the back: close the wall under it
  const r = plan(c).roofs[0], what = plan(c).what;
  if (r.form === 'shed' && what !== 'yard' && what !== 'watch' && what !== 'hall') {
    const h = (c.z1 - c.z0) * r.pitch + 0.02, skin: Surface = what === 'open' ? { mat: 'palmRib', tint: SPLITS[c.ch.tint] } : c.wall;
    sheet(c.K, skin, c.F.north, 0, c.F.north.len, c.H, c.H + h, -0.07);
    for (const [f, up] of [[c.F.east, 1], [c.F.west, 0]] as const) surf(c, skin).triW(fp(f, 0, c.H, -0.07), fp(f, f.len, c.H, -0.07), fp(f, up ? f.len : 0, c.H + h, -0.07), f.u, [0, 1, 0], 0, 0, f.n);
  }
};

/** a long plain streamer from a bamboo pole, flown by shops and leaders; no country's flag */
function streamer(c: BCtx, x: number, z: number, y: number, len: number, h: number, tint: Tint): void {
  c.P.kit.animated({ kind: 'flutter', pivot: [x, y, z], along: [0.25, -1, 0], normal: [0, 0, 1], amplitude: FLAG_FLUTTER, frequency: 0.8, followsWind: true }, () => {
    const g = c.K('canvas', tint);
    for (const s of [1, -1]) g.quad([x + 0.03, y - len, z], [x + 0.03 + h, y - len - 0.18, z], [x + 0.03 + h, y - 0.06, z], [x + 0.03, y, z], [[0, 0], [h, 0], [h, len], [0, len]], [0, 0, s]);
  });
}
const CLOTHS: Tint[] = [[0.72, 0.2, 0.14], [0.95, 0.7, 0.26], [0.2, 0.34, 0.62], [0.9, 0.84, 0.7]];
const features: StyleParts['features'] = {
  arcade: () => {}, // every house has its porch, every shed its eaves
  belltower: () => {}, // taken out by maPrepare: a drum, see `kinds`
  balcony: (c) => { if (plan(c).what === 'stilt' && c.floors > 1) for (let i = 1; i < c.floors; i++) railing(c.K, c.front, 0.05, c.front.len - 0.05, c.base + i * c.fh + 0.04, 0.09); },
  crenellated: () => {}, // taken out by maPrepare
  chimney: () => {}, // the smoke hood comes with the roof
  sign: (c) => {
    // no written boards: a strip of dyed cloth on a bamboo reaching out from under the eave
    const w = plan(c).what, f = c.front, t = c.doorF === f && c.doorT > f.len / 2 ? 0.2 : f.len - 0.2;
    if (w === 'bark' || w === 'watch') return;
    const gable = plan(c).roofs[0].form === 'gable' && !plan(c).roofs[0].alongX, y = c.H - (gable ? 0.1 : 0.42), tip = fp(f, t, y + 0.5, 1.0);
    stick(surf(c, GREENCANE), fp(f, t, y - 0.12, -0.15), tip, 0.06);
    streamer(c, tip[0] - 0.2, tip[2] - 0.03, tip[1] - 0.02, 1.15, 0.38, CLOTHS[c.ch.tint]);
  },
};
/** a hide-covered log drum slung under the eave */
function drum(c: BCtx): void {
  const f = c.front, t = c.doorF === f && c.doorT < f.len / 2 ? f.len - 0.6 : 0.6, p = fp(f, t, 0, 0.42), y = c.base + 1.5, B = surf(c, BEAM), n = 9;
  for (const k of [-0.45, 0.45]) stick(B, [p[0] + k, c.base - 0.1, p[2]], [p[0] + k, y + 0.5, p[2]], 0.08);
  stick(B, [p[0] - 0.55, y + 0.46, p[2]], [p[0] + 0.55, y + 0.46, p[2]], 0.08);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, q = (e: number, x: number): V3 => [p[0] + x, y + Math.sin(e) * 0.24, p[2] + Math.cos(e) * 0.24];
    surf(c, BEAM).quad(q(a, -0.34), q(a, 0.34), q(b, 0.34), q(b, -0.34), [[0, 0], [0.68, 0], [0.68, 0.17], [0, 0.17]], [0, Math.sin((a + b) / 2), Math.cos((a + b) / 2)]);
    for (const s of [-1, 1]) c.K('adobe', [1.5, 1.35, 1.1]).tri([p[0] + s * 0.345, y, p[2]], q(a, s * 0.345), q(b, s * 0.345), [[0, 0], [0.2, 0], [0.1, 0.2]], [s, 0, 0]);
  }
}
const drumOr = (f: Part): Part => (c) => { f(c); if (maOf(c).drum && plan(c).what !== 'bark' && plan(c).what !== 'watch') drum(c); };
const NONE = drumOr(() => {});
const kinds: StyleParts['kinds'] = {
  house: NONE,
  shop: NONE,
  market: NONE,
  tavern: NONE,
  inn: NONE,
  bank: NONE,
  guild: NONE,
  palace: NONE,
  // the leader of a fleet flies a long streamer from a tall bamboo by his ladder
  harbor: drumOr((c) => {
    const f = c.front, t = c.doorF === f && c.doorT > f.len / 2 ? 0.1 : f.len - 0.1, p = fp(f, t, 0, 0.62), y1 = Math.max(c.H + 3.6, c.roofTop + 0.9);
    stick(surf(c, GREENCANE), [p[0], c.base - 0.1, p[2]], [p[0], c.base + (y1 - c.base) * 0.55, p[2]], 0.12);
    stick(surf(c, CANE), [p[0], c.base + (y1 - c.base) * 0.55, p[2]], [p[0], y1, p[2]], 0.08);
    for (const y of [0.3, 0.55]) box(surf(c, RATTAN), [p[0] - 0.08, c.base + (y1 - c.base) * y, p[2] - 0.08], [p[0] + 0.08, c.base + (y1 - c.base) * y + 0.12, p[2] + 0.08]);
    flagpole(c, p[0], p[2], y1 - 1.7, 1.7, c.P.port.flag, CANE);
  }),
  warehouse: drumOr((c) => { const f = c.front; if (f.len >= 5 && c.doorF === f) { const t = c.doorT + (c.doorT < f.len / 2 ? 1.0 : -1.0), p = fp(f, t, 0, 0.26); basket(c.K, p[0], p[2], c.base, 0.24, 0.32, TREPANG); } }),
  shipyard: NONE,
  temple: NONE,
  landmark: NONE,
};

const parts: StyleParts = {
  surfaces(b, ch) {
    const what = (b as MaBuilding).ma?.what, boards: Surface = { mat: 'wood', tint: BOARDS[ch.tint] }, split: Surface = { mat: 'palmRib', tint: SPLITS[ch.tint] }, plait: Surface = { mat: 'mat', tint: PLAITS[ch.tint] };
    if (what === 'smoke') return { wall: { mat: 'palmRib', tint: ([[0.92, 0.8, 0.62], [0.82, 0.74, 0.6], [1.0, 0.86, 0.62], [0.88, 0.82, 0.7]] as Tint[])[ch.tint] }, trim: PILE };
    if (what === 'prayer' || what === 'store') return { wall: boards, trim: BEAM };
    return { wall: b.wall === 'adobe' ? split : b.wall === 'plaster' || b.wall === 'whitewash' ? plait : boards, trim: BEAM };
  },
  kindFeatures: { shop: ['sign'], tavern: ['sign'] },
  prepare: malayShape.prepare,
  shell,
  openings: () => {}, // doors, flaps and ladders belong to the shell: they sit on the raised floor
  roof: { flat: roofPart, gable: roofPart, hip: roofPart, shed: roofPart, dome: roofPart }, // maPrepare makes them all `flat`; the real roof is in the plan
  features,
  kinds,
  tower: (c) => { shell(c); roofPart(c); }, // never asked for: maPrepare takes out both tower features
};

// ---------------- props ----------------
/** coconut-shell oil lamp hung from a leaning bamboo */
function lantern(P: PortCtx, cx: number, cz: number, h: number): void {
  const G = ks(P.K, GREENCANE), s = cellSeed(Math.floor(cx), Math.floor(cz), 5) % 2 ? 1 : -1, x = cx - s * 0.16, tx = cx + s * 0.26, y = h + 1.72;
  stick(G, [x, h - 0.1, cz], [x + s * 0.03, h + 1.95, cz], 0.08);
  stick(G, [x + s * 0.03, h + 1.9, cz], [tx + s * 0.06, h + 2.24, cz], 0.05);
  box(ks(P.K, RATTAN), [x - 0.06, h + 1.82, cz - 0.06], [x + s * 0.03 + 0.07, h + 1.96, cz + 0.06]);
  for (const [a, b] of [[-0.09, 0], [0.09, 0], [0, 0.09]]) stick(ks(P.K, RATTAN), [tx + a, y + 0.1, cz + b], [tx, h + 2.2, cz], 0.014, 0.014, false);
  frustum(P.K('wood', [0.36, 0.23, 0.14]), { x: tx, z: cz, r0: 0.07, r1: 0.14, y0: y, y1: y + 0.12, seg: 8 });
  box(P.K('lanternGlass', [1.2, 1.0, 0.75]), [tx - 0.05, y + 0.1, cz - 0.05], [tx + 0.05, y + 0.27, cz + 0.05], { uv: 'decal' });
  // a scrap of leaf over the flame against the rain
  for (const k of [-1, 1]) P.K('makuti', FRESH).quad([tx, y + 0.44, cz + k * 0.17], [tx, y + 0.44, cz - k * 0.17], [tx + k * 0.2, y + 0.34, cz - k * 0.17], [tx + k * 0.2, y + 0.34, cz + k * 0.17], [[0, 0], [0.34, 0], [0.34, 0.2], [0, 0.2]], [k * 0.4, 1, 0]);
  P.lanterns.push(new THREE.Vector3(tx, h + 1.9, cz + 0.05));
}
/** a square kerb of logs in a pit in the sand, a dipper on a pole */
function well(P: PortCtx, cx: number, cz: number, h: number): void {
  const S = P.K('sand', [0.94, 0.9, 0.84]), g = ks(P.K, PILE), r = 0.46;
  frustum(S, { x: cx, z: cz, r0: 0.96, r1: 0.7, y0: h - 0.02, y1: h + 0.13, seg: 12 });
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
    const y = h + 0.12 + i * 0.13;
    if (i % 2) stick(g, [cx - r - 0.13, y, cz + s * r], [cx + r + 0.13, y, cz + s * r], 0.13); else stick(g, [cx + s * r, y, cz - r - 0.13], [cx + s * r, y, cz + r + 0.13], 0.13);
    if (i === 2) stick(g, [cx - r - 0.13, y + 0.05, cz + s * r], [cx + r + 0.13, y + 0.05, cz + s * r], 0.13);
  }
  box(ks(P.K, DARK), [cx - r, h + 0.1, cz - r], [cx + r, h + 0.16, cz + r]);
  P.K('pool').quadW([cx - r + 0.05, h + 0.2, cz + r - 0.05], [cx + r - 0.05, h + 0.2, cz + r - 0.05], [cx + r - 0.05, h + 0.2, cz - r + 0.05], [cx - r + 0.05, h + 0.2, cz - r + 0.05], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
  stick(ks(P.K, GREENCANE), [cx + 0.1, h + 0.5, cz + 0.6], [cx - 0.5, h + 0.62, cz - 0.65], 0.05);
  frustum(P.K('palmRib', [1.1, 0.95, 0.7]), { x: cx + 0.62, z: cz + 0.52, r0: 0.11, r1: 0.16, y0: h + 0.02, y1: h + 0.28, seg: 8 });
}
/** water led in a bamboo pipe to a hollowed log */
function fountain(P: PortCtx, cx: number, cz: number, h: number): void {
  const g = ks(P.K, PILE), G = ks(P.K, GREENCANE);
  box(g, [cx - 0.85, h, cz - 0.02], [cx + 0.85, h + 0.42, cz + 0.52], { shadeBottom: 0.7 });
  P.K('pool').quadW([cx - 0.76, h + 0.425, cz + 0.44], [cx + 0.76, h + 0.425, cz + 0.44], [cx + 0.76, h + 0.425, cz + 0.06], [cx - 0.76, h + 0.425, cz + 0.06], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
  for (const [z, y] of [[-0.75, 1.15], [-0.12, 0.9]]) for (const s of [-1, 1]) stick(G, [cx + s * 0.28, h - 0.05, cz + z], [cx - s * 0.06, h + y + 0.12, cz + z], 0.055);
  stick(G, [cx, h + 1.2, cz - 0.95], [cx, h + 0.86, cz + 0.2], 0.11);
  box(P.K('pool'), [cx - 0.035, h + 0.42, cz + 0.2], [cx + 0.035, h + 0.84, cz + 0.25]);
  pot(P.K, cx + 1.1, cz + 0.2, h, 0.95, CLAYS[0]);
}

/** one run of fence between two points: upright splits between two rails, posts every half unit */
function fence(P: PortCtx, alongX: boolean, a: number, b: number, q: number, h: number, H: number, woven: boolean): void {
  if (b - a < 0.04) return;
  const M = (u: number, y: number, v = 0): V3 => (alongX ? [u, h + y, q + v] : [q + v, h + y, u]), G = ks(P.K, GREENCANE);
  if (woven) {
    const n = Math.max(2, Math.round((b - a) / 0.115)), S = P.K('wood', [0.86, 0.72, 0.44]);
    for (let i = 0; i < n; i++) { const u = a + ((i + 0.5) * (b - a)) / n, k = cellSeed(Math.round(u * 20), Math.round(q * 20), 9) % 5; stick(S, M(u, -0.05, (i % 2 ? 1 : -1) * 0.02), M(u, H - 0.12 + k * 0.035, (i % 2 ? 1 : -1) * 0.02), 0.095, 0.05); }
    for (const y of [0.28, H - 0.3]) for (const s of [-1, 1]) stick(G, M(a, y, s * 0.06), M(b, y, s * 0.06), 0.05, 0.05, false);
  } else {
    for (const y of [0.16, H - 0.08]) stick(G, M(a, y), M(b, y), 0.06, 0.06, false);
    for (let i = 0, n = Math.max(1, Math.round((b - a) / 0.34)); i < n; i++) { const u = a + ((b - a) * i) / n, e = a + ((b - a) * (i + 1)) / n; stick(ks(P.K, CANE), M(u, 0.16, 0.02), M(e, H - 0.08, 0.02), 0.035, 0.035, false); stick(ks(P.K, CANE), M(e, 0.16, -0.02), M(u, H - 0.08, -0.02), 0.035, 0.035, false); }
  }
}
const fencePost = (P: PortCtx, x: number, z: number, h: number, H: number) => { stick(ks(P.K, PILE), [x, h - 0.1, z], [x, h + H + 0.1, z], 0.11); };
/** `wall`: no ramparts here, a breast-high fence of split bamboo */
function cityWall(P: PortCtx, x: number, z: number, h: number): void {
  const L = wallLinks(P, x, z), cx = x + 0.5, cz = z + 0.5, H = 1.3, any = L.n || L.s || L.e || L.w;
  if (L.w || !any) fence(P, true, x, cx, cz, h, H, true);
  if (L.e || !any) fence(P, true, cx, x + 1, cz, h, H, true);
  if (L.n) fence(P, false, z, cz, cx, h, H, true);
  if (L.s) fence(P, false, cz, z + 1, cx, h, H, true);
  fencePost(P, cx, cz, h, H);
}
/** `balustrade`: a knee-high fence of crossed canes, along every side of its cell that drops away, else joining its neighbours */
function lowFence(P: PortCtx, x: number, z: number, h: number): void {
  const joins = (a: number, b: number) => P.propAt(a, b)?.type === 'balustrade' || isFortification(P.propAt(a, b)) || P.buildingAt(a, b) !== undefined, drops = (a: number, b: number) => P.cell(a, b) === 'water' || P.elev(a, b) < h - 0.45, H = 0.72, k = 0.16;
  const D = { n: drops(x, z - 1), s: drops(x, z + 1), w: drops(x - 1, z), e: drops(x + 1, z) };
  if (D.n || D.s || D.e || D.w) {
    for (const [on, q] of [[D.n, z + k], [D.s, z + 1 - k]] as const) if (on) { const a = D.w ? x + k : x, b = D.e ? x + 1 - k : x + 1; fence(P, true, a, b, q, h, H, false); fencePost(P, a + 0.03, q, h, H); if (D.e || !joins(x + 1, z)) fencePost(P, b - 0.03, q, h, H); }
    for (const [on, q] of [[D.w, x + k], [D.e, x + 1 - k]] as const) if (on) { const a = D.n ? z + k : z, b = D.s ? z + 1 - k : z + 1; fence(P, false, a, b, q, h, H, false); if (!D.n) fencePost(P, q, a + 0.03, h, H); if (!D.s && !joins(x, z + 1)) fencePost(P, q, b - 0.03, h, H); }
    return;
  }
  const n = joins(x, z - 1), s = joins(x, z + 1), e = joins(x + 1, z), w = joins(x - 1, z), cx = x + 0.5, cz = z + 0.5, any = n || s || e || w;
  if (w || !any) fence(P, true, x, cx, cz, h, H, false);
  if (e || !any) fence(P, true, cx, x + 1, cz, h, H, false);
  if (n) fence(P, false, z, cz, cx, h, H, false);
  if (s) fence(P, false, cz, z + 1, cx, h, H, false);
  fencePost(P, cx, cz, h, H);
}
/** slim bamboo look-out for a corner of the fence; the platform stands where the shared flag expects it */
function wallTower(P: PortCtx, x: number, z: number, h: number): void {
  const cx = x + 0.5, cz = z + 0.5, y = (propOccluderHeight('tower', P.L.style) ?? 5) - 0.45, G = ks(P.K, GREENCANE), r = 0.56;
  for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) stick(G, [cx + i * (r + 0.22), h - 0.1, cz + j * (r + 0.22)], [cx + i * r, h + y + 0.62, cz + j * r], 0.1);
  for (const f of Object.values(facesOf(cx - r, cz - r, cx + r, cz + r))) {
    for (let k = 0; k < 2; k++) { const a = h + 0.2 + (y - 0.4) * k * 0.5, b = h + 0.2 + (y - 0.4) * (k + 1) * 0.5, e = [0.2 - k * 0.1, 0.1 - k * 0.1]; if (f.side !== 'south' || k) { stick(G, fp(f, -e[0], a, e[0]), fp(f, f.len + e[1], b, e[1]), 0.05); stick(G, fp(f, f.len + e[0], a, e[0]), fp(f, -e[1], b, e[1]), 0.05); } }
    railing(P.K, f, 0, f.len, h + y, 0.02, CANE, 0.5);
  }
  box(P.K('palmRib', [1.4, 1.26, 0.86]), [cx - r - 0.14, h + y - 0.07, cz - r - 0.14], [cx + r + 0.14, h + y, cz + r + 0.14], { skip: { bottom: false } });
  ladder(P.K, facesOf(cx - r, cz - r, cx + r, cz + r).south, r, h, h + y, 0.42, 0.06, 0.2, CANE);
}
/**
 * Bamboo gate: two pairs of tall canes tied by crossbars, a strip of thatch over the way with crossed ends. A run
 * of cells makes one wide gate, built by its first cell; the opening clears 2.75.
 */
function gate(P: PortCtx, x: number, z: number, h: number): void {
  const is = (a: number, b: number) => P.propAt(a, b)?.type === 'gate', L = wallLinks(P, x, z), alongX = L.e || L.w || !(L.n || L.s), [dx, dz] = alongX ? [1, 0] : [0, 1];
  if (is(x - dx, z - dz)) return;
  let n = 1;
  while (is(x + dx * n, z + dz * n)) n++;
  const m = alongX ? x + n / 2 : z + n / 2, q0 = alongX ? z + 0.5 : x + 0.5, hw = n / 2 + 0.14, G = ks(P.K, GREENCANE), W = ks(P.K, PILE), M = (u: number, y: number, v: number): V3 => (alongX ? [m + u, h + y, q0 + v] : [q0 + v, h + y, m + u]);
  for (const s of [-1, 1]) for (const v of [-0.26, 0.26]) {
    stick(W, M(s * hw, -0.1, v), M(s * hw, 3.1, v), 0.13);
    stick(G, M(s * (hw + 0.13), -0.1, v), M(s * (hw + 0.13), 2.9, v * 0.9), 0.08);
    stick(G, M(s * (hw + 0.02), 2.2, v), M(s * (hw - 0.34), 2.86, v), 0.06);
  }
  for (const s of [-1, 1]) for (const y of [0.7, 1.5, 2.3]) stick(G, M(s * hw, y, -0.32), M(s * hw, y, 0.32), 0.06);
  for (const v of [-0.26, 0.26]) stick(W, M(-hw - 0.3, 2.86, v), M(hw + 0.3, 2.86, v), 0.12);
  const e = 0.62, a = hw + 0.42, r: MaRoof = { form: 'gable', ...(alongX ? { x0: m - a, x1: m + a, z0: q0 - 0.26, z1: q0 + 0.26 } : { x0: q0 - 0.26, x1: q0 + 0.26, z0: m - a, z1: m + a }), H: h + 2.98, alongX, pitch: 0.95, over: e - 0.26, front: e - 0.26, cut: 0, what: 'cap' };
  thatch(P.K, r, THATCH[1], { wall: null, horn: 0, tiers: 0, wood: BEAM });
  const yt = 2.98 + MA.lift + 0.26 * 0.95;
  ridgeCap(P.K, THATCH[1], M(-a, yt, 0), M(a, yt, 0), 0.95);
  for (const s of [-1, 1]) for (const k of [-1, 1]) stick(ks(P.K, BEAM), M(s * (a + 0.18), yt - 0.72, k * 0.68), M(s * (a + 0.18), yt + 0.36, -k * 0.34), 0.06, 0.13);
}
/** a stall: four canes, a small thatch, goods on a bamboo bench */
function stall(P: PortCtx, cx: number, cz: number, h: number): void {
  const G = ks(P.K, GREENCANE), w = 0.66, d = 0.46, s = cellSeed(Math.floor(cx), Math.floor(cz), 3), r = rng(s), tint = THATCH[s % 4];
  for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) stick(G, [cx + i * w, h - 0.08, cz + j * d], [cx + i * w, h + 1.9, cz + j * d], 0.075);
  for (const j of [-1, 1]) stick(G, [cx - w - 0.12, h + 1.86, cz + j * d], [cx + w + 0.12, h + 1.86, cz + j * d], 0.065);
  box(P.K('palmRib', [1.4, 1.26, 0.86]), [cx - w, h + 0.6, cz - 0.28], [cx + w, h + 0.68, cz + d], { skip: { bottom: false } });
  for (const i of [-1, 1]) stick(G, [cx + i * (w - 0.1), h, cz + d - 0.08], [cx + i * (w - 0.1), h + 0.62, cz + d - 0.08], 0.06);
  [-0.42, 0, 0.42].forEach((q, i) => { const k = Math.floor(r() * 3); if (k === 0) basket(P.K, cx + q, cz + 0.12, h + 0.68, 0.17, 0.14, i % 2 ? [1.45, 1.15, 0.5] : TREPANG); else if (k === 1) pot(P.K, cx + q, cz + 0.12, h + 0.68, 0.62, CLAYS[i]); else for (const [a, b] of [[-0.08, 0], [0.08, 0.04], [0, -0.1]]) frustum(P.K('wood', [0.5, 0.56, 0.24]), { x: cx + q + a, z: cz + 0.12 + b, r0: 0.07, r1: 0.09, y0: h + 0.68, y1: h + 0.8, seg: 6 }); });
  const R: MaRoof = { form: 'gable', x0: cx - w - 0.06, x1: cx + w + 0.06, z0: cz - d, z1: cz + d, H: h + 1.86, alongX: true, pitch: 0.85, over: 0.24, front: 0.24, cut: 0, what: 'cap' };
  thatch(P.K, R, tint, { wall: null, horn: 0, tiers: 0, wood: BEAM });
  const y = h + 1.86 + MA.lift + d * 0.85;
  ridgeCap(P.K, tint, [cx - w - 0.18, y, cz], [cx + w + 0.18, y, cz], 0.85);
}

export const malay: StyleKit = {
  id: 'malay',
  parts,
  lantern,
  cityWall,
  tower: wallTower,
  fountain,
  well,
  jars: (P, cx, cz, h, seed) => jars(P, cx, cz, h, seed, [0.84, 0.54, 0.4]),
  balustrade: lowFence,
  gate,
  stall,
  shipFlavor: 'swahili',
  flag: 'flag.malay',
  shipFlag: 'flag.malay',
  // tamarind (broadleaf), coconut, fan palm, banana, a tall slim gum (poplar), a grey-leaved gum (olive)
  treeSprite: (v) => treeOf(['broadleaf', 'coconut', 'palm', 'banana', 'poplar', 'olive'], v) as ReturnType<StyleKit['treeSprite']>,
  // open eucalypt bush: slim trunks, loose crowns, few palms (no gum tree of our own: poplar, broadleaf and the flat pine stand for them)
  wildTrees: ['poplar', 'broadleaf', 'pine', 'poplar', 'olive', 'broadleaf', 'pine', 'palm'],
  country: 'earth',
};
