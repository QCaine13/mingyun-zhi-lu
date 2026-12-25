// Japanese style — Nagasaki in the Genroku years, about 1700. Town houses with dark posts, white
// plaster and slatted fronts under deep grey tiled roofs, a tiled pent roof over the street and low
// plaster-barred windows above it; fireproof store-houses with a black and white "sea-slug" footing;
// shrines and halls with hip-and-gable roofs, verandas and wooden steps; pagodas; white turrets on
// battered stone; and the weatherboarded Dutch houses of Dejima with their painted galleries.
//
// All of it is drawn from general knowledge, not from surveyed buildings. Roof numbers and everything
// that stands on the roofs come from japaneseShape.ts, which heights.ts measures too.
import * as THREE from 'three';
import { ATLAS, ATLAS_H, ATLAS_W } from '../../../art/atlas';
import { JP, type JpPlan, type JpRoof, type JpTier, type Rect, irimoyaAt, japaneseShape, jpPlan, jpTiered } from '../../japaneseShape';
import { type Geo, type Tint, type V3, box, cylinder, norm } from '../../kit';
import type { Building, BuildingKind } from '../../layout';
import { adecal, asz, barrels, bays, crates, doorAt, flagpole, flatRoof, mul, pitched, plinth, shipyardShed, surf, timberStack, towerPlan, walls, windowAt } from '../common';
import { type Face, dome, facesOf, fbox, fp, pitchedRoof } from '../geom';
import { drawMasses } from '../massDraw';
import type { MatKey } from '../materials';
import { AWNING_FLUTTER, SIGN_SWAY } from '../motion';
import { balustrade, fountainWater, isFortification, jars, wallLinks } from '../props';
import type { BCtx, Part, PortCtx, StyleKit, StyleParts, Surface } from '../types';
import { treeOf } from '../types';

// ---------------- palette ----------------
const POST: Surface = { mat: 'wood', tint: [0.2, 0.125, 0.085] };
const BROWN: Surface = { mat: 'wood', tint: [0.4, 0.24, 0.14] };
const CEDAR: Surface = { mat: 'wood', tint: [0.62, 0.43, 0.27] };
const CHARRED: Surface = { mat: 'wood', tint: [0.135, 0.115, 0.11] };
const RED: Surface = { mat: 'wood', tint: [0.72, 0.13, 0.06] };
const LIME: Surface = { mat: 'limewash', tint: [1.03, 1.01, 0.96] };
const STONE: Surface = { mat: 'granite', tint: [0.62, 0.62, 0.61] };
const PALE: Surface = { mat: 'granite', tint: [0.86, 0.86, 0.83] };
const BRONZE: Surface = { mat: 'wood', tint: [0.2, 0.34, 0.28] };
const GILT: Surface = { mat: 'limewash', tint: [1.0, 0.68, 0.2] };
const GREY: Surface = { mat: 'cnTileGrey', tint: [0.86, 0.87, 0.9] };
/** plain grey pantiles of ordinary houses */
const PAN: Surface = { mat: 'slate', tint: [1.75, 1.42, 1.08] };
/** cypress bark, only on shrines, halls and offices */
const BARK: Surface = { mat: 'wood', tint: [0.3, 0.19, 0.125] };
const VERDIGRIS: Surface = { mat: 'cnTileGrey', tint: [0.75, 1.25, 1.05] };
const TIDE: Surface = { mat: 'cnTileGrey', tint: [1.35, 1.35, 1.33] };

const sacred = (c: BCtx) => c.b.kind === 'temple' || c.b.kind === 'palace' || c.b.kind === 'landmark';
const tileOf = (c: BCtx): Surface => (c.b.roofTile === 'glazed' ? VERDIGRIS : c.b.roofTile === 'plastered' ? TIDE : c.b.roofTile === 'slate' ? GREY : sacred(c) ? BARK : PAN);
/** caps and ridges are tiled even over bark */
const capOf = (c: BCtx): Surface => (tileOf(c) === BARK ? CHARRED : GREY);

type Plan = 'town' | 'store' | 'office' | 'hall' | 'bell' | 'turret' | 'dutch' | 'yard';
function planOf(c: BCtx): Plan {
  const b = c.b, k = b.kind;
  if (k === 'shipyard') return 'yard';
  if (k === 'warehouse') return 'store';
  if (k === 'temple') return 'hall';
  if (k === 'landmark') return c.feats.has('crenellated') ? 'turret' : c.feats.has('belltower') ? 'bell' : 'hall';
  if (b.wall === 'timber' && b.features.includes('balcony') && k !== 'inn' && k !== 'tavern' && k !== 'palace') return 'dutch';
  return k === 'palace' || k === 'harbor' || k === 'guild' ? 'office' : 'town';
}
/** the Chinese quarter's hall: a guild behind brick or stone */
const tang = (c: BCtx) => c.b.kind === 'guild' && (c.b.wall === 'brick' || c.b.wall === 'stone');
const timberOf = (c: BCtx): Surface => (planOf(c) === 'hall' || planOf(c) === 'bell' ? (c.b.wall === 'timber' || (c.b.kind === 'temple' && c.b.roof === 'hip' && c.b.wall === 'plaster') ? CEDAR : RED) : tang(c) ? RED : POST);
const plans = new WeakMap<BCtx, JpPlan>();
const plan = (c: BCtx): JpPlan => {
  let p = plans.get(c);
  if (!p) plans.set(c, (p = jpPlan(c.b, c.ch, towerPlan(c), c.base)));
  return p;
};
const litter = (c: BCtx) => c.b.litWindows && c.r() < 0.75;
const front3 = (c: BCtx) => [c.F.south, c.F.east, c.F.west];
/** a side wall standing against the next house has no openings */
const free = (c: BCtx, f: Face): boolean => { const p = fp(f, f.len / 2, 0, 0.5); return !c.P.buildingAt(Math.floor(p[0]), Math.floor(p[2])); };

// ---------------- small geometry ----------------
/** a bar from p to q (bottom centre line), w wide and h high */
function bar(g: Geo, p: V3, q: V3, w: number, h: number): void {
  const d = norm([q[0] - p[0], 0, q[2] - p[2]]), s: V3 = [(-d[2] * w) / 2, 0, (d[0] * w) / 2], L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
  const o = (v: V3, k: number, y: number): V3 => [v[0] + s[0] * k, v[1] + y, v[2] + s[2] * k];
  for (const k of [1, -1]) g.quad(o(p, k, 0), o(q, k, 0), o(q, k, h), o(p, k, h), [[0, 0], [L, 0], [L, h], [0, h]], [s[0] * k, 0, s[2] * k], [0.8, 0.8, 1, 1]);
  g.quad(o(p, 1, h), o(q, 1, h), o(q, -1, h), o(p, -1, h), [[0, 0], [L, 0], [L, w], [0, w]], [0, 1, 0]);
  g.quad(o(p, 1, 0), o(q, 1, 0), o(q, -1, 0), o(p, -1, 0), [[0, 0], [L, 0], [L, w], [0, w]], [0, -1, 0], [0.5, 0.5, 0.5, 0.5]);
  for (const [v, sg] of [[p, -1], [q, 1]] as const) g.quad(o(v, 1, 0), o(v, -1, 0), o(v, -1, h), o(v, 1, h), [[0, 0], [w, 0], [w, h], [0, h]], [d[0] * sg, 0, d[2] * sg], [0.8, 0.8, 1, 1]);
}
/** part of an atlas picture (texels from its left and foot) filling w x h of a face */
function patch(g: Geo, f: Face, t0: number, t1: number, y0: number, y1: number, d: number, id: string, x = 0): void {
  const r = ATLAS[id], u0 = (r.x + x) / ATLAS_W, u1 = (r.x + x + (t1 - t0) * 16) / ATLAS_W, v0 = 1 - (r.y + r.h) / ATLAS_H, v1 = v0 + ((y1 - y0) * 16) / ATLAS_H;
  g.quad(fp(f, t0, y0, d), fp(f, t1, y0, d), fp(f, t1, y1, d), fp(f, t0, y1, d), [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], f.n);
}
/** a row of panels between two points, cut to fit, with posts between them */
function panels(c: BCtx, f: Face, t0: number, t1: number, y0: number, id: string, d: number, post: Surface | null, lit = c.b.litWindows, frame = 0.05): void {
  const { w, h } = asz(id), len = t1 - t0;
  if (len < 0.35) return;
  const n = Math.max(1, Math.ceil(len / w - 0.15)), s = Math.min(w, len / n);
  for (let i = 0; i < n; i++) { const t = t0 + ((i + 0.5) * len) / n; patch(c.K(lit ? 'openLit' : 'open'), f, t - s / 2, t + s / 2, y0, y0 + h, d + 0.012, id); }
  if (!post) return;
  for (let i = 0; i <= n; i++) { const t = t0 + (i * len) / n; fbox(surf(c, post), f, t - 0.055, t + 0.055, y0 - 0.02, y0 + h + 0.04, d - 0.02, d + frame); }
  for (const y of [y0 - 0.05, y0 + h]) fbox(surf(c, post), f, t0 - 0.05, t1 + 0.05, y, y + 0.08, d - 0.02, d + frame + 0.01);
}
/** black tiles in raised white joints along the foot of a wall, h <= 1 a row */
function namako(c: BCtx, f: Face, y0: number, y1: number, d = 0.02): void {
  const g = c.K('open');
  for (let y = y0; y < y1 - 0.01; y += 1) for (let t = 0; t < f.len - 0.01; t += 1) patch(g, f, t, Math.min(f.len, t + 1), y, Math.min(y1, y + 1), d, 'jp.namako');
  fbox(surf(c, LIME), f, 0, f.len, y1, y1 + 0.07, 0, d + 0.05);
}
/** battered stone footing */
function batter(c: BCtx, y1: number, out: number, s: Surface = STONE): void {
  const g = surf(c, s);
  for (const f of Object.values(c.F)) {
    const y0 = c.base - 0.3, n = norm([f.n[0], out / (y1 - y0), f.n[2]]);
    g.quadW(fp(f, -out, y0, out), fp(f, f.len + out, y0, out), fp(f, f.len + 0.03, y1, 0.03), fp(f, -0.03, y1, 0.03), f.u, [0, 1, 0], 0, c.base, n, [0.6, 0.6, 1, 1]);
    fbox(g, f, -0.05, f.len + 0.05, y1 - 0.02, y1 + 0.08, -0.05, 0.07);
  }
}

// ---------------- roofs ----------------
/** lean-to roof along a face: tiles, a pale eave edge, a dark soffit, a closing bar at each end */
function pent(c: BCtx, f: Face, t0: number, t1: number, y: number, depth: number, drop: number, tile = tileOf(c), d0 = 0): void {
  const T = surf(c, tile), up = norm([-f.n[0] * depth, drop, -f.n[2] * depth]), L = Math.hypot(depth, drop), D = d0 + depth;
  const a = fp(f, t0, y - drop, D), b = fp(f, t1, y - drop, D), v0 = a[0] * up[0] + a[1] * up[1] + a[2] * up[2];
  T.quadW(a, b, fp(f, t1, y, d0), fp(f, t0, y, d0), f.u, up, 0, v0, [f.n[0] * drop, depth, f.n[2] * drop]);
  T.quad(fp(f, t0, y - drop - 0.08, D), fp(f, t1, y - drop - 0.08, D), b, a, [[t0, 0], [t1, 0], [t1, 0.08], [t0, 0.08]], f.n);
  surf(c, POST).quad(fp(f, t0, y - drop - 0.08, D), fp(f, t1, y - drop - 0.08, D), fp(f, t1, y - 0.08, d0), fp(f, t0, y - 0.08, d0), [[t0, 0], [t1, 0], [t1, L], [t0, L]], [0, -1, 0], [0.6, 0.6, 0.4, 0.4]);
  fbox(surf(c, POST), f, t0 + 0.03, t1 - 0.03, y - drop - 0.17, y - drop - 0.08, D - 0.1, D - 0.03);
  for (const t of [t0 + 0.04, t1 - 0.04]) bar(surf(c, capOf(c)), fp(f, t, y - drop - 0.06, D + 0.01), fp(f, t, y - 0.06, d0), 0.12, 0.13);
  fbox(surf(c, LIME), f, t0, t1, y - 0.04, y + 0.08, d0 - 0.01, d0 + 0.06);
}
/** ring roof between an inner rectangle at yIn and its outline `out` further at yOut; closes to a point when the inner one is empty */
function skirt(c: BCtx, R: Rect, out: number, yIn: number, yOut: number, tile: Surface, beam: Surface): void {
  const T = surf(c, tile), U = surf(c, beam), O = facesOf(R.x0 - out, R.z0 - out, R.x1 + out, R.z1 + out), len = Math.hypot(out, yIn - yOut), cap = surf(c, capOf(c));
  for (const f of Object.values(O)) {
    const up = norm([-f.n[0] * out, yIn - yOut, -f.n[2] * out]), a = fp(f, 0, yOut), b = fp(f, f.len, yOut), p = fp(f, out, yIn, -out), q = fp(f, f.len - out, yIn, -out), n: V3 = [f.n[0] * (yIn - yOut), out, f.n[2] * (yIn - yOut)], v0 = a[0] * up[0] + a[1] * up[1] + a[2] * up[2];
    if (f.len - 2 * out < 0.01) T.triW(a, b, p, f.u, up, 0, v0, n); else T.quadW(a, b, q, p, f.u, up, 0, v0, n);
    T.quad(fp(f, 0, yOut - 0.1), fp(f, f.len, yOut - 0.1), b, a, [[0, 0], [f.len, 0], [f.len, 0.1], [0, 0.1]], f.n, [0.75, 0.75, 1, 1]);
    U.quad(fp(f, 0, yOut - 0.1), fp(f, f.len, yOut - 0.1), fp(f, f.len - out, yIn - 0.14, -out), fp(f, out, yIn - 0.14, -out), [[0, 0], [f.len, 0], [f.len, len], [0, len]], [0, -1, 0], [0.6, 0.6, 0.4, 0.4]);
    if (f.side !== 'north') for (let t = 0.2; t < f.len - 0.1; t += 0.3) fbox(U, f, t - 0.045, t + 0.045, yOut - 0.17, yOut - 0.09, -0.2, -0.03);
    // hip bar, its foot turned up
    const e = fp(f, 0.05, yOut, -0.05), m = fp(f, out * 0.3, yOut + (yIn - yOut) * 0.3, -out * 0.3);
    bar(cap, [e[0], e[1] + 0.12, e[2]], m, 0.13, 0.12);
    bar(cap, m, p, 0.13, 0.12);
  }
}
const at = (alongX: boolean, a: number, y: number, q: number): V3 => (alongX ? [a, y, q] : [q, y, a]);
/** the two upright gables that turn a hipped roof into a hip-and-gable one; the slopes stay in the hip's planes */
function irimoya(c: BCtx, R: Rect, H: number, pitch: number, over: number, alongX: boolean, tile: Surface, wall: Surface): void {
  const M = (a: number, y: number, q: number) => at(alongX, a, y, q);
  const a0 = alongX ? R.x0 : R.z0, a1 = alongX ? R.x1 : R.z1, c0 = alongX ? R.z0 : R.x0, c1 = alongX ? R.z1 : R.x1, cm = (c0 + c1) / 2, half = (c1 - c0) / 2, g = irimoyaAt(half), Y = H + half * pitch, yg = H + g * pitch, w = half - g;
  const T = surf(c, tile), W = surf(c, wall), B = surf(c, wall === LIME ? POST : timberOf(c)), cap = surf(c, capOf(c));
  for (const [e, s] of [[a0, 1], [a1, -1]] as const) {
    const ag = e + s * g;
    for (const k of [1, -1]) {
      const up = norm(M(0, pitch, -k)), foot = M(e, H - over * pitch, k > 0 ? c1 + over : c0 - over);
      T.triW(M(ag, yg, cm + k * w), M(e + s * half, Y, cm), M(ag, Y, cm), M(1, 0, 0), up, 0, foot[0] * up[0] + foot[1] * up[1] + foot[2] * up[2], M(0, 1, k * pitch));
      // barge board and tile edge, the hip bar below
      bar(B, M(ag - s * 0.07, yg - 0.13, cm + k * w), M(ag - s * 0.07, Y - 0.1, cm), 0.09, 0.2);
      bar(cap, M(ag, yg + 0.02, cm + k * w), M(ag, Y, cm), 0.17, 0.1);
      const m = M(e + s * (0.35 - over), H + (0.35 - over) * pitch, k > 0 ? c1 - 0.35 + over : c0 + 0.35 - over), tip = M(e - s * (over - 0.04), H - over * pitch + 0.16, k > 0 ? c1 + over - 0.04 : c0 - over + 0.04);
      bar(cap, tip, m, 0.15, 0.13);
      bar(cap, m, M(ag, yg, cm + k * w), 0.15, 0.12);
    }
    W.triW(M(ag, yg, cm - w), M(ag, yg, cm + w), M(ag, Y, cm), M(0, 0, 1), [0, 1, 0], 0, 0, M(-s, 0, 0));
    if (w > 0.8) adecal(c.K('ornament'), M(ag - s * 0.12, Y - 0.32, cm), M(-s, 0, 0), 'jp.gegyo', false, 0.01);
  }
}
/** barge boards and tile edges of a plain gable roof */
function barges(c: BCtx, R: Rect, H: number, pitch: number, over: number, alongX: boolean, board: Surface, small = false): void {
  const M = (a: number, y: number, q: number) => at(alongX, a, y, q);
  const a0 = alongX ? R.x0 : R.z0, a1 = alongX ? R.x1 : R.z1, c0 = alongX ? R.z0 : R.x0, c1 = alongX ? R.z1 : R.x1, cm = (c0 + c1) / 2, half = (c1 - c0) / 2, Y = H + half * pitch, k0 = small ? 0.6 : 1;
  for (const [e, s] of [[a0 - over, 1], [a1 + over, -1]] as const) {
    for (const k of [1, -1]) {
      bar(surf(c, board), M(e - s * 0.03, H - over * pitch - 0.16 * k0, cm + k * (half + over)), M(e - s * 0.03, Y - 0.16 * k0, cm), 0.07, 0.2 * k0);
      bar(surf(c, capOf(c)), M(e + s * 0.07, H - over * pitch, cm + k * (half + over)), M(e + s * 0.07, Y, cm), 0.15 * k0, 0.09 * k0);
    }
    if (!small && half > 1.4) adecal(c.K('ornament'), M(e - s * 0.09, Y - 0.38, cm), M(-s, 0, 0), 'jp.gegyo', false, 0.01);
  }
}
/** rafter ends under the eaves of a rectangle */
function rafters(c: BCtx, R: Rect, H: number, pitch: number, over: number, sides: string[], s: Surface): void {
  const O = facesOf(R.x0 - over, R.z0 - over, R.x1 + over, R.z1 + over), y = H - over * pitch - 0.12;
  for (const f of Object.values(O)) if (sides.includes(f.side)) for (let t = 0.15; t < f.len - 0.08; t += 0.32) fbox(surf(c, s), f, t - 0.05, t + 0.05, y - 0.08, y + 0.02, -0.3, -0.02);
}

/** the main roof's dressing, the same for gable and hip */
const mainRoof = (form: 'gable' | 'hip'): Part => (c) => {
  const R: Rect = c, T = tileOf(c), p = plan(c), alongX = form === 'gable' ? c.b.ridge === 'x' : c.x1 - c.x0 >= c.z1 - c.z0;
  const wood = timberOf(c), gableWall: Surface = planOf(c) === 'dutch' || c.b.wall === 'timber' ? c.wall : c.b.wall === 'stone' ? LIME : c.wall;
  pitched(c, { form, pitch: JP.pitch, over: JP.over, tile: T, under: POST, endWall: gableWall, ridgeCap: false });
  if (form === 'gable') barges(c, R, c.H, JP.pitch, JP.over, alongX, planOf(c) === 'store' ? LIME : planOf(c) === 'dutch' ? paint(c) : wood);
  else if (!jpTiered(c.b)) irimoya(c, R, c.H, JP.pitch, JP.over, alongX, T, sacred(c) && c.b.kind !== 'palace' ? wood : LIME);
  const sides = form === 'hip' ? ['south', 'east', 'west'] : alongX ? ['south'] : ['east', 'west'];
  if (planOf(c) !== 'store') rafters(c, R, c.H, JP.pitch, JP.over, sides, planOf(c) === 'dutch' ? CEDAR : wood);
  // end tiles of a gable roof's ridge
  const r = p.ridge;
  if (r && form === 'gable' && c.b.kind !== 'temple') for (const a of [r.a0 - 0.04, r.a1 + 0.04]) { const q = at(r.alongX, a, 0, r.cm); box(surf(c, GREY), [q[0] - (r.alongX ? 0.08 : 0.2), r.y - 0.14, q[2] - (r.alongX ? 0.2 : 0.08)], [q[0] + (r.alongX ? 0.08 : 0.2), r.y + r.h + 0.14, q[2] + (r.alongX ? 0.2 : 0.08)]); }
  if (r && form === 'gable' && c.b.kind === 'temple') for (const a of [r.a0 + 0.02, r.a1 - 0.02]) for (const s of [1, -1]) // crossed finials of a shrine
    bar(surf(c, GILT), at(r.alongX, a, r.y - 0.12, r.cm - s * 0.34), at(r.alongX, a, r.y + 0.95, r.cm + s * 0.5), 0.1, 0.14);
};
const roof: StyleParts['roof'] = {
  gable: mainRoof('gable'),
  hip: mainRoof('hip'),
  shed: (c) => {
    pitched(c, { form: 'shed', pitch: JP.shed.pitch, over: c.feats.has('crenellated') ? -0.24 : JP.shed.over, tile: tileOf(c), under: POST });
    const o = c.feats.has('crenellated') ? -0.24 : JP.shed.over, y0 = c.H - o * JP.shed.pitch, y1 = c.H + (c.z1 - c.z0 + o) * JP.shed.pitch;
    for (const x of [c.x0 - o - 0.03, c.x1 + o + 0.03]) bar(surf(c, POST), [x, y0 - 0.14, c.z1 + o], [x, y1 - 0.14, c.z0], 0.07, 0.18);
  },
  // a boarded drying deck inside a low wall with a tiled edge
  flat: (c) => {
    flatRoof(c, CEDAR, c.wall, null, JP.flat, JP.strip);
    skirt(c, c, 0.4, c.H + 0.2, c.H - 0.05, tileOf(c), POST);
  },
  dome: (c) => {
    const W = c.x1 - c.x0, D = c.z1 - c.z0;
    pitched(c, { form: W === D ? 'pyramid' : 'hip', pitch: JP.pitch, over: JP.over, tile: tileOf(c), under: POST });
    const half = Math.min(W, D) / 2, Y = c.H + half * JP.pitch, o = JP.over, cap = surf(c, capOf(c));
    for (const [x, sx] of [[c.x0, 1], [c.x1, -1]] as const) for (const [z, sz] of [[c.z0, 1], [c.z1, -1]] as const) {
      const q: V3 = [x + sx * 0.1, c.H + 0.1 * JP.pitch, z + sz * 0.1];
      bar(cap, [x - sx * (o - 0.03), c.H - o * JP.pitch + 0.16, z - sz * (o - 0.03)], q, 0.15, 0.13);
      bar(cap, q, [x + sx * half, Y, z + sz * half], 0.15, 0.12);
    }
    rafters(c, c, c.H, JP.pitch, JP.over, ['south', 'east', 'west'], timberOf(c));
  },
};

/** a small roof from the plan: upper storeys, vents, bell turrets, entrance gables */
function smallRoof(c: BCtx, r: JpRoof): void {
  if (r.what === 'upper' && c.b.roof === 'dome') return; // the main roof itself
  const T = tileOf(c), big = r.what === 'upper', wood = timberOf(c);
  pitchedRoof({ ...r, tile: surf(c, T), under: surf(c, POST), endWall: r.form === 'gable' ? surf(c, r.what === 'vent' ? POST : LIME) : null, wallV0: c.base, ridgeCap: !big, thickness: big ? 0.12 : 0.08 });
  if (big) { irimoya(c, r, r.H, r.pitch, r.over, r.alongX, T, LIME); rafters(c, r, r.H, r.pitch, r.over, ['south', 'east', 'west'], wood); }
  else if (r.form === 'gable') barges(c, r, r.H, r.pitch, r.over, r.alongX, r.what === 'entrance' ? wood : POST, true);
  if (r.what === 'entrance') adecal(c.K('ornament'), [(r.x0 + r.x1) / 2, r.H + ((r.x1 - r.x0) / 2) * r.pitch - 0.3, r.z1 + r.over + 0.08], [0, 0, 1], 'jp.gegyo');
  if (r.what === 'vent') c.P.kit.emit({ at: [(r.x0 + r.x1) / 2, r.H + 0.35, (r.z0 + r.z1) / 2], kind: 'smoke', rate: 3 });
}
function bell(c: BCtx, x: number, z: number, top: number, s: number): void {
  const B = surf(c, BRONZE);
  cylinder(B, B, x, z, top - 1.05 * s, top - 0.95 * s, 0.46 * s, 10);
  cylinder(B, B, x, z, top - 0.95 * s, top - 0.28 * s, 0.41 * s, 10);
  dome(B, x, z, top - 0.28 * s, 0.41 * s, 0, 10, 3);
  box(c.K('iron'), [x - 0.03, top, z - 0.03], [x + 0.03, top + 0.3 * s, z + 0.03]);
}
/** everything from japaneseShape.ts that stands on the roof */
function crown(c: BCtx): void {
  const p = plan(c), wood = timberOf(c);
  drawMasses(c, p.masses.filter((m) => m.role !== 'slope'), { ridge: capOf(c), beam: CHARRED, billet: GILT, gilt: GILT, metal: BRONZE, deck: wood, post: wood, vent: POST, upper: LIME });
  // pale mortar line along both sides of a tiled ridge
  for (const m of p.masses) if (m.t === 'box' && m.role === 'ridge' && Math.max(m.x1 - m.x0, m.z1 - m.z0) > 0.8) {
    const y = m.y1 - (m.y1 - m.y0) * 0.45;
    for (const f of Object.values(facesOf(m.x0, m.z0, m.x1, m.z1))) if (f.len > 0.8) fbox(surf(c, LIME), f, 0.04, f.len - 0.04, y, y + 0.07, 0, 0.015);
  }
  for (const r of p.roofs) {
    smallRoof(c, r);
    const y = r.H + (r.form === 'hip' ? Math.min(r.x1 - r.x0, r.z1 - r.z0) : r.alongX ? r.z1 - r.z0 : r.x1 - r.x0) * 0.5 * r.pitch;
    c.roofTop = Math.max(c.roofTop, y);
    if (r.what === 'bell') bell(c, (r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, r.H - 0.05, 0.75);
    if (r.what === 'vent') { const F = facesOf(r.x0, r.z0, r.x1, r.z1); for (const f of [F.south, F.east, F.west]) for (let y = r.H - 0.36; y < r.H; y += 0.14) fbox(surf(c, BROWN), f, 0.04, f.len - 0.04, y, y + 0.05, 0, 0.03); }
    if (r.what === 'upper' && c.b.roof !== 'dome') {
      const F = facesOf(r.x0, r.z0, r.x1, r.z1), y0 = c.H + (r.x0 - c.x0) * JP.pitch, tall = r.H - y0;
      for (const f of [F.south, F.east, F.west]) {
        for (const t of [0.07, ...bays(f.len, 1.5, 0.07).map((v, _, a) => v + (a[1] ? (a[1] - a[0]) / 2 : f.len)).slice(0, -1), f.len - 0.07]) fbox(surf(c, POST), f, t - 0.06, t + 0.06, y0, r.H, 0, 0.05);
        fbox(surf(c, POST), f, 0, f.len, y0 + 0.02, y0 + 0.13, 0, 0.06);
        for (const t of bays(f.len, 1.5, 0.07)) {
          if (tall > 1.1) windowAt(c, f, t, y0 + 0.68, { id: 'jp.barred', lit: litter(c) });
          else patch(c.K(litter(c) ? 'openLit' : 'open'), f, t - 0.55, t + 0.55, y0 + 0.12, y0 + 0.42, 0.03, 'jp.barred');
        }
      }
    }
  }
}

// ---------------- walls ----------------
/** height the pent roof meets the wall between the storeys, and how far it falls */
const PENT = { depth: 0.52, drop: 0.26 };
const paint = (c: BCtx): Surface => (c.ch.accent % 2 ? { mat: 'limewash', tint: [1.0, 1.0, 0.96] } : { mat: 'wood', tint: [0.2, 0.52, 0.34] });
/** lower part of the walls in stone: the whole ground floor when there is another above */
const stoneTop = (c: BCtx) => c.base + (c.floors > 1 ? c.fh - 0.1 : c.fh * 0.45);

/** posts and a top beam on a face; at the eaves they stop short of the tiles */
function frame(c: BCtx, f: Face, y0: number, yTop: number, d = 0, s = timberOf(c), step = 1.5): void {
  const y1 = yTop > c.H - 0.01 ? c.H - 0.16 : yTop;
  const n = Math.max(1, Math.round(f.len / step)), g = surf(c, s);
  for (let i = 0; i <= n; i++) { const t = Math.max(0.07, Math.min(f.len - 0.07, (i * f.len) / n)); fbox(g, f, t - 0.07, t + 0.07, y0, y1, d, d + 0.05); }
  fbox(g, f, 0, f.len, y1 - 0.14, y1, d, d + 0.06);
}
function boards(c: BCtx, f: Face, y0: number, y1: number): void {
  const g = surf(c, CHARRED);
  fbox(g, f, 0, f.len, y0, y1, 0, 0.035, { v0: y0 });
  for (let t = 0.05; t < f.len; t += 0.5) fbox(g, f, t - 0.025, t + 0.025, y0, y1, 0.03, 0.06);
  fbox(surf(c, BROWN), f, 0, f.len, y1 - 0.03, y1 + 0.05, 0, 0.07);
}
function posts(c: BCtx, s: Surface, yTop: number, r = 0.1): void {
  const y1 = yTop > c.H - 0.01 ? c.H - 0.1 : yTop;
  const f = c.front, n = Math.max(2, Math.round(f.len / 1.9));
  for (let i = 0; i <= n; i++) {
    const t = Math.max(0.14, Math.min(f.len - 0.14, (i * f.len) / n));
    if (c.doorF === f && Math.abs(t - c.doorT) < 0.55 && i > 0 && i < n) continue;
    fbox(surf(c, PALE), f, t - r - 0.05, t + r + 0.05, c.base - 0.1, c.base + 0.12, -0.24 - r, -0.04 + r * 0.2);
    fbox(surf(c, s), f, t - r, t + r, c.base + 0.12, y1, -0.14 - r, -0.14 + r);
  }
  fbox(surf(c, s), f, 0, f.len, y1 - 0.24, y1, -0.26, 0.02);
}

const shell: Part = (c) => {
  const k = planOf(c), wood = timberOf(c);
  if (k === 'yard') return shipyardShed(c, CHARRED, POST);
  if (k === 'bell') {
    // the bell pavilion: a stone platform, posts, no walls
    box(surf(c, STONE), [c.x0, c.base - 0.3, c.z0], [c.x1, c.base + 0.4, c.z1], { v0: c.base });
    box(surf(c, PALE), [c.x0 - 0.05, c.base + 0.4, c.z0 - 0.05], [c.x1 + 0.05, c.base + 0.5, c.z1 + 0.05]);
    fbox(surf(c, PALE), c.front, c.front.len / 2 - 0.5, c.front.len / 2 + 0.5, c.base - 0.1, c.base + 0.25, 0, 0.3);
    const W = c.x1 - c.x0, D = c.z1 - c.z0, nx = Math.max(1, Math.round(W / 3)), nz = Math.max(1, Math.round(D / 3)), g = surf(c, wood);
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      if (i > 0 && i < nx && j > 0 && j < nz) continue;
      const x = c.x0 + 0.35 + ((W - 0.7) * i) / nx, z = c.z0 + 0.35 + ((D - 0.7) * j) / nz;
      cylinder(surf(c, PALE), surf(c, PALE), x, z, c.base + 0.5, c.base + 0.6, 0.2, 8);
      cylinder(g, g, x, z, c.base + 0.6, c.H, 0.13, 8);
    }
    for (const y of [c.H - 0.22, c.H - 0.75]) for (const f of Object.values(facesOf(c.x0 + 0.25, c.z0 + 0.25, c.x1 - 0.25, c.z1 - 0.25))) fbox(g, f, y < c.H - 0.5 ? 0 : -0.2, f.len + (y < c.H - 0.5 ? 0 : 0.2), y, y + (y < c.H - 0.5 ? 0.14 : 0.22), -0.18, 0);
    const x = (c.x0 + c.x1) / 2, z = (c.z0 + c.z1) / 2;
    box(g, [c.x0 + 0.3, c.H - 0.35, z - 0.1], [c.x1 - 0.3, c.H - 0.13, z + 0.1]);
    bell(c, x, z, c.H - 0.6, Math.min(1.35, Math.min(W, D) * 0.4));
    // the striking beam on its ropes
    const yb = c.H - 1.3, xb = x + Math.min(1.35, Math.min(W, D) * 0.4) * 0.5;
    if (W >= 3) { box(surf(c, CEDAR), [xb, yb - 0.07, z - 0.07], [Math.min(c.x1 - 0.2, xb + 1.0), yb + 0.07, z + 0.07]); for (const q of [xb + 0.15, Math.min(c.x1 - 0.35, xb + 0.8)]) box(surf(c, CEDAR), [q - 0.015, yb, z - 0.015], [q + 0.015, c.H - 0.3, z + 0.015]); }
    return;
  }
  const D = c.z1 - c.z0;
  if (k === 'hall') c.arcade = D >= 3 ? 0.95 : 0.6;
  else if (c.feats.has('arcade') && k !== 'store' && k !== 'turret') c.arcade = D >= 3 ? 1 : 0.6;
  walls(c, c.H);
  if (k === 'turret') return batter(c, turretBase(c), 0.34);
  if (k !== 'hall') plinth(c, 0.16, STONE);
  if (c.b.wall === 'stone' && k !== 'hall') { const y = stoneTop(c); for (const f of Object.values(c.F)) { const d = f === c.front ? -c.arcade : 0; fbox(surf(c, STONE), f, d < 0 ? 0 : -0.04, f.len + (d < 0 ? 0 : 0.04), c.base - 0.3, y, d - 0.02, d + 0.04, { v0: c.base, shadeBottom: 0.65 }); } }
  if (c.feats.has('crenellated')) batter(c, c.base + Math.min(0.8, c.fh * 0.35), 0.16);

  const pentAt = (f: Face, y: number) => pent(c, f, -0.02, f.len + 0.02, y, PENT.depth, PENT.drop);
  switch (k) {
    case 'store':
      for (const f of front3(c)) { namako(c, f, c.base + 0.16, c.base + Math.min(1.16, c.fh * 0.5) + (c.floors > 1 ? 1 : 0)); fbox(surf(c, LIME), f, 0, f.len, c.H - 0.5, c.H - 0.18, 0, 0.1); fbox(surf(c, LIME), f, 0, f.len, c.H - 0.3, c.H - 0.18, 0, 0.2); }
      break;
    case 'dutch':
      for (const f of front3(c)) {
        // painted weatherboards: a shadow line under every board
        const line = surf(c, { mat: 'wood', tint: mul(c.wall.tint, 0.5) }), lap = surf(c, c.wall);
        for (let y = c.base + 0.3; y < c.H - 0.15; y += 0.26) { fbox(line, f, 0, f.len, y - 0.035, y, 0, 0.012); fbox(lap, f, 0, f.len, y, y + 0.05, 0, 0.03); }
        for (const t of [0.07, f.len - 0.07]) fbox(surf(c, paint(c)), f, t - 0.08, t + 0.08, c.base, c.H, 0, 0.05); for (let i = 1; i < c.floors; i++) fbox(surf(c, paint(c)), f, 0, f.len, c.base + i * c.fh - 0.1, c.base + i * c.fh + 0.03, 0, 0.06); }
      break;
    case 'office': {
      const y = c.base + 0.95;
      for (const f of front3(c)) {
        const d = f === c.front ? -c.arcade : 0;
        if (c.b.wall !== 'stone' && d === 0) { if (c.b.wall === 'whitewash') namako(c, f, c.base + 0.16, y); else boards(c, f, c.base + 0.16, y); }
        frame(c, f, c.arcade > 0 && f === c.front ? c.base + c.fh : c.base + 0.16, c.H, 0, wood, 1.9);
        for (let i = 1; i < c.floors; i++) if (f === c.front || free(c, f)) pentAt(f, c.base + i * c.fh + 0.06);
      }
      break;
    }
    case 'hall': {
      // veranda: posts in front of a set-back wall, a boarded floor, steps down the middle
      const f = c.front, y = c.base + 0.32, m = c.doorF === f ? c.doorT : f.len / 2;
      for (const g of [c.F.east, c.F.west]) { fbox(surf(c, STONE), g, 0, g.len, c.base - 0.3, c.base + 0.2, 0, 0.08); frame(c, g, c.base + 0.2, c.H, 0, wood, 1.8); fbox(surf(c, wood), g, 0, g.len, c.base + 0.95, c.base + 1.05, 0, 0.06); }
      fbox(surf(c, CEDAR), f, 0, f.len, c.base - 0.1, y, -c.arcade, 0, { v0: y });
      fbox(surf(c, wood), f, 0, f.len, y - 0.08, y + 0.02, -0.12, 0.04);
      fbox(surf(c, CEDAR), f, m - 1.05, m + 1.05, c.base - 0.1, c.base + 0.17, 0, 0.34);
      posts(c, wood, c.base + c.fh, 0.12);
      for (const [a, b] of [[0.14, m - 1.1], [m + 1.1, f.len - 0.14]]) if (b - a > 0.4) { for (const q of [0.3, 0.52]) fbox(surf(c, wood), f, a, b, y + q, y + q + 0.06, -0.17, -0.11); for (let t = a + 0.05; t < b; t += 0.6) fbox(surf(c, wood), f, t - 0.035, t + 0.035, y, y + 0.55, -0.18, -0.1); }
      for (let i = 1; i < c.floors; i++) for (const g of front3(c)) { if (g !== f && !free(c, g)) continue; pentAt(g, c.base + i * c.fh + 0.1); if (g === f) frame(c, g, c.base + i * c.fh, c.base + (i + 1) * c.fh, 0, wood, 1.9); }
      break;
    }
    case 'town': {
      const f = c.front;
      for (const g of front3(c)) {
        if (g !== f && c.b.wall !== 'timber' && c.b.wall !== 'stone') { if (c.b.wall === 'whitewash') namako(c, g, c.base + 0.16, c.base + 0.95); else boards(c, g, c.base + 0.16, c.base + 1.15); }
        if (c.b.wall === 'whitewash' && g !== f) continue; // plastered over, no posts showing
        if (c.b.wall === 'timber') { for (let t = 0.05; t < g.len; t += 0.45) fbox(surf(c, BROWN), g, t - 0.025, t + 0.025, c.base + (g === f ? c.fh : 0.16), c.H, 0, 0.03); }
        else if (c.b.wall !== 'whitewash') frame(c, g, g === f && (c.floors > 1 || c.arcade > 0) ? c.base + c.fh : c.b.wall === 'stone' ? stoneTop(c) : c.base + 0.16, c.H);
      }
      for (let i = 1; i < c.floors; i++) pentAt(f, c.base + i * c.fh);
      break;
    }
  }
  if (c.arcade > 0 && k !== 'hall') posts(c, wood, c.base + c.fh);
};
const turretBase = (c: BCtx) => c.base + Math.max(0.9, (c.H - c.base) * (c.floors > 1 ? 0.42 : 0.35));

// ---------------- openings ----------------
const openings: Part = (c) => {
  const k = planOf(c), f0 = c.front, b = c.b, wood = timberOf(c), d0 = -c.arcade;
  if (k === 'yard' || k === 'bell') return;
  const foot = b.wall === 'stone' || c.feats.has('crenellated') ? 0.05 : 0;
  const low = b.wall === 'stone' ? 0.05 : 0;
  const south = c.doorF === f0, dt = c.doorT;
  const id = k === 'store' ? 'jp.kura' : k === 'dutch' ? 'jp.dutchDoor' : k === 'office' || k === 'hall' || k === 'turret' ? 'jp.gate' : 'jp.door';
  const dw = asz(id).w, dOut = k === 'turret' ? 0.26 : c.feats.has('crenellated') ? 0.12 : foot;
  if (k === 'hall') {
    const y = c.base + 0.32, m = south ? dt : f0.len / 2, half = asz('jp.gate').w / 2;
    adecal(c.K('open'), fp(f0, m, y + asz('jp.gate').h / 2, d0 + 0.03), f0.n, 'jp.gate');
    for (const [a, e] of [[0.12, m - half - 0.06], [m + half + 0.06, f0.len - 0.12]]) panels(c, f0, a, e, y + 0.04, 'jp.shoji', d0 + 0.02, wood);
    if (!south) doorAt(c, c.doorF, dt, { id: 'jp.door', frame: wood, step: CEDAR, lit: b.litWindows, d: 0.06 });
  } else doorAt(c, c.doorF, dt, { id, frame: k === 'store' ? LIME : k === 'dutch' ? paint(c) : wood, pad: k === 'store' ? 0.14 : 0.08, step: PALE, d: south ? d0 + dOut : dOut, lit: b.litWindows && (id === 'jp.door' || id === 'jp.dutchDoor') });

  // the street front of a town house
  if (k === 'town') {
    const shop = b.kind === 'shop' || b.kind === 'market' || b.kind === 'bank', y = c.base + (shop ? 0.05 : 0.42);
    const pid = b.kind === 'bank' ? 'jp.koshi' : shop ? `jp.shop${tradeOf(c).goods}` : b.kind === 'tavern' ? 'jp.shoji' : 'jp.koshi';
    const runs: [number, number][] = south ? [[0.08, dt - dw / 2 - 0.12], [dt + dw / 2 + 0.12, f0.len - 0.08]] : [[0.08, f0.len - 0.08]];
    for (const [a, e] of runs) panels(c, f0, a, e, pid === 'jp.shoji' ? c.base + 0.14 : pid === 'jp.koshi' ? c.base + 0.42 : y, pid, d0 + 0.03 + low, wood, b.litWindows, 0.07);
  }
  if (k === 'office') {
    const runs: [number, number][] = south ? [[0.25, dt - dw / 2 - 0.35], [dt + dw / 2 + 0.35, f0.len - 0.25]] : [[0.25, f0.len - 0.25]];
    for (const [a, e] of runs) if (e - a > 1.2) { const n = Math.max(1, Math.floor((e - a) / 1.55)); for (let i = 0; i < n; i++) windowAt(c, f0, a + ((i + 0.5) * (e - a)) / n, c.base + 1.42, { id: 'jp.barred', lit: litter(c), frame: wood, pad: 0.06, d: d0 + low + 0.02 }); }
    if (south && !(c.arcade > 0) && c.H - c.base > 2.95) pent(c, f0, Math.max(0, dt - 1.6), Math.min(f0.len, dt + 1.6), c.base + 2.62, 0.62, 0.3);
  }
  for (const f of front3(c)) {
    if (f !== f0 && !free(c, f)) continue;
    const step = k === 'store' ? 2.3 : k === 'dutch' ? 1.95 : k === 'turret' ? 2 : 2.1, cols = bays(f.len, step, 0.2);
    if (f === f0) c.cols = cols;
    for (let i = 0; i < c.floors; i++) {
      const y = c.base + i * c.fh, mid = y + Math.min(1.15, c.fh * 0.47), near = (t: number, w: number) => f === c.doorF && i === 0 && Math.abs(t - dt) < dw / 2 + w / 2 + 0.1;
      if (k === 'turret') { const yw = Math.max(turretBase(c) + 0.55, mid); if (yw < c.H - 0.6 && yw < y + c.fh) for (const t of cols) if (!near(t, 1.25) || yw > c.base + 2.6) windowAt(c, f, t, yw, { id: 'jp.barred', lit: litter(c) }); continue; }
      if (k === 'dutch') { for (const t of cols) if (!near(t, 1.56)) windowAt(c, f, t, y + Math.min(1.3, c.fh * 0.54), { id: 'jp.dutch', lit: litter(c), d: 0.01 }); continue; }
      if (k === 'store') { if (i > 0 || c.floors === 1) { const yw = c.floors > 1 ? mid : c.base + c.fh - 0.95; if (yw > c.base + 1.7 && !(f === f0 && c.floors === 1)) for (const t of cols) windowAt(c, f, t, yw, { id: 'jp.kuraWin', lit: litter(c), d: 0.03 }); } continue; }
      if (f === f0 && i === 0) continue; // drawn above
      if (k === 'hall') { if (i > 0 && f === f0) panels(c, f, 0.14, f.len - 0.14, y + 0.38, 'jp.koshi', 0.01, null); else for (const t of cols) if (!near(t, 1.25)) windowAt(c, f, t, y + 1.55, { id: 'jp.barred', lit: litter(c) }); continue; }
      if (k === 'town' && f === f0) {
        if (b.kind === 'inn') panels(c, f, 0.1, f.len - 0.1, y + 0.14, 'jp.shojiLow', 0.02, wood);
        else if (b.kind === 'tavern') panels(c, f, 0.1, f.len - 0.1, y + 0.3, 'jp.barred', 0.02, wood);
        else for (const t of cols) windowAt(c, f, t, mid, { id: 'jp.mushiko', lit: litter(c), frame: b.wall === 'whitewash' ? LIME : wood, pad: 0.05 });
        continue;
      }
      for (const t of cols) if (!near(t, 1.25)) windowAt(c, f, t, y + (i === 0 ? 1.62 : 1.15), { id: 'jp.barred', lit: litter(c), frame: wood, pad: 0.05, d: i === 0 ? low : 0 });
    }
  }
};

// ---------------- trades, curtains, signs ----------------
/** goods: 0 silk, 1 lacquer and china, 2 blades and copper, 3 rice */
const TRADES: [string, string, number][] = [['漆', 'lacquer', 1], ['铜', 'copper', 2], ['刀', 'sword', 2], ['米', 'rice', 3], ['粮', 'rice', 3], ['丝', 'silk', 0], ['布', 'silk', 0], ['绸', 'silk', 0], ['唐', 'tang', 1], ['荷', 'dutch', 1], ['出岛', 'dutch', 1], ['茶', 'tea', 3], ['药', 'drug', 1], ['酒', 'sake', 3], ['汤', 'bath', 3]];
const BY_KIND: Partial<Record<BuildingKind, [string, number]>> = { inn: ['inn', 0], tavern: ['sake', 3], bank: ['money', 2], guild: ['tang', 1], market: ['silk', 0], harbor: ['copper', 2] };
function tradeOf(c: BCtx): { sign: string; goods: number } {
  const named = c.b.kind === 'inn' || c.b.kind === 'tavern' ? undefined : TRADES.find(([w]) => c.b.name?.includes(w));
  if (named) return { sign: named[1], goods: named[2] };
  const k = BY_KIND[c.b.kind];
  if (k) return { sign: k[0], goods: k[1] };
  const [, sign, goods] = TRADES[[5, 0, 1, 3][c.ch.tint]];
  return { sign, goods };
}
/** curtain hung from the pent roof (or the lintel) over the way in */
function noren(c: BCtx, id: string, t: number, y: number, d: number, run = 1): void {
  const f = c.front, { w, h } = asz(id);
  fbox(surf(c, POST), f, t - (w * run) / 2 - 0.05, t + (w * run) / 2 + 0.05, y - 0.02, y + 0.04, d - 0.03, d + 0.02);
  c.P.kit.animated({ kind: 'flutter', pivot: fp(f, t, y, d), along: [0, -1, 0], normal: f.n, amplitude: AWNING_FLUTTER * 0.8, frequency: 0.5, followsWind: true }, () => {
    for (let i = 0; i < run; i++) adecal(c.K('ornament'), fp(f, t + (i - (run - 1) / 2) * w, y - h / 2, d), f.n, id, false, 0);
  });
}
/** a hanging paper lantern; the hook is at p */
function lampion(P: PortCtx, p: V3, id: 'jp.lantern' | 'jp.chochin'): void {
  const { w, h } = asz(id);
  P.kit.animated({ kind: 'sway', pivot: p, axis: [0.7, 0, 0.7], amplitude: SIGN_SWAY * 0.6, frequency: 0.3, followsWind: true }, () => {
    box(P.K('iron'), [p[0] - 0.012, p[1] - 0.1, p[2] - 0.012], [p[0] + 0.012, p[1], p[2] + 0.012]);
    for (const [x, z] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) adecal(P.K('openLit'), [p[0] + x * w * 0.2, p[1] - 0.08 - h / 2, p[2] + z * w * 0.2], [x, 0, z], id, false, 0);
  });
}
const eaveY = (c: BCtx) => (c.floors > 1 && c.arcade === 0 ? c.base + c.fh - PENT.drop - 0.12 : c.arcade > 0 ? c.base + c.fh - 0.26 : c.H - JP.over * JP.pitch - 0.16);
const eaveD = (c: BCtx) => (c.arcade > 0 ? -0.05 : c.floors > 1 ? PENT.depth - 0.06 : JP.over - 0.06);

const features: StyleParts['features'] = {
  arcade: () => {}, // a set-back front behind posts, built by the shell
  belltower: () => {}, // japaneseShape.ts, drawn with the crown
  crenellated: () => {}, // a battered stone base, built by the shell
  chimney: () => {}, // smoke vent, drawn with the crown
  balcony: (c) => {
    const k = planOf(c);
    if (c.floors < 2 || k === 'store' || k === 'turret' || k === 'bell' || k === 'yard') return;
    const f = c.front, y = c.base + c.fh + (k === 'office' || k === 'hall' ? 0.14 : 0.06), d = k === 'dutch' ? 0.62 : 0.44, S = k === 'dutch' ? paint(c) : k === 'hall' ? timberOf(c) : BROWN, g = surf(c, S);
    fbox(surf(c, k === 'dutch' ? CEDAR : S), f, 0.04, f.len - 0.04, y - 0.1, y, 0, d, { skip: { bottom: false } });
    fbox(g, f, 0.02, f.len - 0.02, y - 0.12, y + 0.02, d - 0.05, d + 0.02);
    fbox(g, f, 0.02, f.len - 0.02, y + 0.6, y + 0.68, d - 0.07, d + 0.02);
    if (k !== 'dutch') fbox(g, f, 0.02, f.len - 0.02, y + 0.28, y + 0.33, d - 0.05, d);
    const n = Math.round(f.len / (k === 'dutch' ? 0.2 : 0.55));
    for (let i = 0; i <= n; i++) { const t = 0.06 + (i * (f.len - 0.12)) / n, w = k === 'dutch' && i % 8 ? 0.025 : 0.045; fbox(g, f, t - w, t + w, y, y + 0.62, d - 0.05, d); }
    for (const t of [0.05, f.len - 0.05]) { fbox(g, f, t - 0.03, t + 0.03, y + 0.6, y + 0.67, 0, d); fbox(g, f, t - 0.03, t + 0.03, y + 0.28, y + 0.33, 0, d); }
    if (k === 'dutch') {
      const m = Math.max(1, Math.round(f.len / 2));
      for (let i = 0; i <= m; i++) { const t = Math.max(0.08, Math.min(f.len - 0.08, (i * f.len) / m)); bar(g, fp(f, t, y - 0.72, 0.02), fp(f, t, y - 0.16, d - 0.06), 0.08, 0.09); }
    }
  },
  sign: (c) => {
    if (planOf(c) === 'dutch' && c.b.kind !== 'shop') return;
    const id = `jp.sign.${tradeOf(c).sign}`, { w, h } = asz(id), f = c.front;
    const t = c.doorF === f && c.doorT < f.len / 2 ? f.len - 0.85 : 0.85;
    if (c.floors > 1 && c.arcade === 0 && !towerPlan(c) && planOf(c) === 'town' && !c.feats.has('balcony')) {
      // a board standing on the pent roof
      const d = PENT.depth - 0.16, y = c.base + c.fh - PENT.drop + 0.06;
      fbox(surf(c, POST), f, t - w / 2 - 0.05, t + w / 2 + 0.05, y, y + h + 0.06, d - 0.08, d);
      adecal(c.K('ornament'), fp(f, t, y + 0.03 + h / 2, d), f.n, id, false, 0.012);
      pent(c, f, t - w / 2 - 0.12, t + w / 2 + 0.12, y + h + 0.16, 0.24, 0.08, GREY, d - 0.14);
      for (const s of [-0.35, 0.35]) bar(surf(c, POST), fp(f, t + s, y + h * 0.7, d - 0.07), fp(f, t + s, y + h * 0.35, 0), 0.05, 0.05);
      return;
    }
    // otherwise a standing board by the door
    const s = c.doorF === f ? (c.doorT + 1.3 + w / 2 < f.len ? c.doorT + 1.3 : c.doorT - 1.3) : 0.85, y = c.base + 0.22, d = 0.3;
    for (const k of [-1, 1]) fbox(surf(c, POST), f, s + k * (w / 2 + 0.03) - 0.04, s + k * (w / 2 + 0.03) + 0.04, c.base - 0.1, y + h + 0.1, d - 0.05, d + 0.03);
    fbox(surf(c, POST), f, s - w / 2, s + w / 2, y - 0.02, y + h, d - 0.04, d);
    fbox(surf(c, POST), f, s - w / 2 - 0.14, s + w / 2 + 0.14, y + h + 0.06, y + h + 0.13, d - 0.12, d + 0.1);
    adecal(c.K('ornament'), fp(f, s, y + h / 2, d), f.n, id, false, 0.012);
  },
};

// ---------------- kinds ----------------
const kit = (part?: Part): Part => (c) => { crown(c); part?.(c); };
const curtain = (c: BCtx, n = c.ch.accent) => { if (planOf(c) === 'town' && c.doorF === c.front) noren(c, `jp.noren${n}`, Math.max(1.05, Math.min(c.front.len - 1.05, c.doorT)), eaveY(c), eaveD(c)); };
/** hanging lanterns on both sides of the door */
const pair = (c: BCtx, id: 'jp.lantern' | 'jp.chochin', gap = 1.35) => { const f = c.front, t = c.doorF === f ? c.doorT : f.len / 2; for (const s of [-gap, gap]) if (t + s > 0.2 && t + s < f.len - 0.2) lampion(c.P, fp(f, t + s, eaveY(c) + 0.04, Math.max(0.3, eaveD(c))), id); };
const curtainLong = (c: BCtx) => {
  const f = c.front, y = c.base + 2.08, w = asz('jp.maku').w, d = 0.16 + (c.arcade > 0 ? -0.16 : 0);
  const runs: [number, number][] = c.doorF === f ? [[0.2, c.doorT - 1.35], [c.doorT + 1.35, f.len - 0.2]] : [[0.2, f.len - 0.2]];
  for (const [a, b] of runs) { const n = Math.floor((b - a) / w); if (n > 0) noren(c, 'jp.maku', (a + b) / 2, y, d, n); }
};
const kinds: StyleParts['kinds'] = {
  house: kit(),
  shop: kit((c) => curtain(c)),
  market: kit((c) => { if (c.doorF === c.front) noren(c, `jp.noren${c.ch.accent}`, Math.max(1.05, c.doorT), eaveY(c), eaveD(c), c.front.len >= 7 ? 3 : 1); }),
  bank: kit((c) => curtain(c, 0)),
  tavern: kit((c) => { curtain(c, 1); const f = c.front, n = Math.max(2, Math.floor(f.len / 1.2)); for (let i = 0; i < n; i++) { const t = ((i + 0.5) * f.len) / n; if (c.doorF !== f || Math.abs(t - c.doorT) > 1.05) lampion(c.P, fp(f, t, eaveY(c) + 0.04, Math.max(0.2, eaveD(c))), 'jp.lantern'); } if (free(c, c.F.east) && c.F.east !== c.doorF) barrels(c, c.F.east, [0.5]); }),
  inn: kit((c) => { curtain(c, 2); pair(c, 'jp.chochin'); }),
  guild: kit((c) => (planOf(c) === 'dutch' ? undefined : tang(c) ? pair(c, 'jp.lantern', 1.55) : pair(c, 'jp.chochin', 1.55))),
  palace: kit((c) => { curtainLong(c); pair(c, 'jp.chochin', 1.5); }),
  harbor: kit((c) => {
    curtainLong(c);
    const r = c.ridge, x = r?.alongX ? c.x0 + (c.x1 - c.x0) * 0.7 : (c.x0 + c.x1) / 2;
    flagpole(c, x, r?.alongX ? r.cm : c.z1 - 1, (r ? r.y : c.parapetTop) - 0.1, 2.6, c.P.port.flag, CEDAR);
  }),
  warehouse: kit((c) => {
    const f = c.front;
    if (c.doorF === f && c.H - c.base > 2.95) pent(c, f, Math.max(0, c.doorT - 1.4), Math.min(f.len, c.doorT + 1.4), c.base + 2.62, 0.55, 0.26);
    crates(c, f, f.len >= 5 ? [f.len - 0.5] : [], 1);
  }),
  shipyard: kit((c) => timberStack(c, c.F.east, c.F.east.len / 2)),
  temple: kit((c) => {
    const f = c.front, m = c.doorF === f ? c.doorT : f.len / 2;
    if (c.b.roof === 'gable') noren0(c, 'jp.rope', m, c.base + c.fh - 0.24, 0.05);
    else pair(c, 'jp.chochin', 1.45);
    // offering box
    fbox(surf(c, BROWN), f, m + 0.45, m + 1.0, c.base + 0.32, c.base + 0.72, -0.62, -0.3);
  }),
  landmark: kit(),
};
/** a hung picture that does not move */
const noren0 = (c: BCtx, id: string, t: number, y: number, d: number) => adecal(c.K('ornament'), fp(c.front, t, y - asz(id).h / 2, d), c.front.n, id, false, 0);

// ---------------- towers ----------------
function pagoda(c: BCtx): void {
  const p = plan(c), T = tileOf(c), square = c.x1 - c.x0 === c.z1 - c.z0, wood = c.b.wall === 'timber' ? CEDAR : RED;
  if (!square) {
    // a long base: plain storeys under a low roof, the crown over the square end
    walls(c, c.H);
    plinth(c, 0.3, STONE);
    for (const f of front3(c)) { frame(c, f, c.base + 0.3, c.H, 0, wood); for (let k = 1; k < c.floors; k++) { pent(c, f, -0.02, f.len + 0.02, c.base + k * c.fh, 0.5, 0.25, T); for (const t of bays(f.len, 1.7, 0.1)) windowAt(c, f, t, c.base + k * c.fh + 1.0, { id: 'jp.barred', lit: litter(c) }); } }
    doorAt(c, c.doorF, c.doorT, { id: 'jp.door', frame: wood, step: PALE });
    box(surf(c, CEDAR), [c.x0, c.H - 0.1, c.z0], [c.x1, c.H, c.z1]);
    skirt(c, c, 0.5, c.H + 0.02, c.H - 0.3, T, wood);
  } else box(surf(c, STONE), [c.x0 - 0.1, c.base - 0.3, c.z0 - 0.1], [c.x1 + 0.1, c.base + 0.16, c.z1 + 0.1], { v0: c.base });
  p.tiers.forEach((t: JpTier, k: number) => {
    const R: Rect = { x0: t.cx - t.body, x1: t.cx + t.body, z0: t.cz - t.body, z1: t.cz + t.body }, F = facesOf(R.x0, R.z0, R.x1, R.z1), y0 = k ? p.tiers[k - 1].yInner - 0.05 : t.y0, yT = t.yEave + (t.eave - t.body) * 0.45;
    box(surf(c, LIME), [R.x0, y0 - 0.1, R.z0], [R.x1, yT, R.z1], { v0: c.base });
    for (const f of [F.south, F.east, F.west]) {
      const n = 3;
      for (let i = 0; i <= n; i++) { const q = 0.06 + (i * (f.len - 0.12)) / n; fbox(surf(c, wood), f, q - 0.06, q + 0.06, y0, yT, 0, 0.05); }
      for (const y of [t.yEave - 0.2, t.yEave - 0.42]) fbox(surf(c, wood), f, -0.05, f.len + 0.05, y, y + 0.11, 0, y > t.yEave - 0.3 ? 0.2 : 0.09);
      if (k === 0) adecal(c.K('open'), fp(f, f.len / 2, y0 + 0.16 + asz('jp.door').h / 2, 0.06), f.n, 'jp.door');
      else {
        const h = Math.min(0.8, t.yEave - 0.45 - y0 - 0.1), w = Math.min(1.2, f.len * 0.55);
        if (h > 0.25) patch(c.K(c.b.litWindows && c.r() < 0.5 ? 'openLit' : 'open'), f, f.len / 2 - w / 2, f.len / 2 + w / 2, y0 + 0.1, y0 + 0.1 + h, 0.055, 'jp.barred');
        // railing round the storey
        for (const y of [0.16, 0.34]) fbox(surf(c, wood), f, -0.16, f.len + 0.16, y0 + y, y0 + y + 0.05, 0.12, 0.17);
      }
    }
    skirt(c, { x0: t.cx - t.inner, x1: t.cx + t.inner, z0: t.cz - t.inner, z1: t.cz + t.inner }, t.eave - t.inner, t.yInner, t.yEave, T, wood);
    if (k === 0) for (const [i, j] of [[-1, 1], [1, 1]]) lampion(c.P, [t.cx + i * (t.eave - 0.12), t.yEave - 0.08, t.cz + j * (t.eave - 0.12)], 'jp.chochin');
  });
  crown(c);
}

/** a white turret on battered stone; its roof ends where heights.ts puts a battlement crown (1.0 over the walls) */
function turret(c: BCtx): void {
  const W = c.x1 - c.x0, D = c.z1 - c.z0, half = Math.min(W, D) / 2, T = tileOf(c), Y = c.H + 0.98, Hw = Y - half * JP.pitch, y1 = c.base + Math.min((c.H - c.base) * 0.4, 5), over = 0.5;
  walls(c, Hw);
  batter(c, y1, 0.4);
  const n = Math.max(1, Math.round((Hw - y1) / 2.5)), h = (Hw - y1) / n;
  for (const f of front3(c)) {
    boards(c, f, y1 + 0.08, y1 + 0.75);
    for (let i = 0; i < n; i++) {
      if (i > 0) pent(c, f, -0.44, f.len + 0.44, y1 + i * h + 0.1, 0.45, 0.24, T);
      for (const t of bays(f.len, 1.7, 0.15)) windowAt(c, f, t, y1 + i * h + (i ? h * 0.52 : Math.max(1.25, h * 0.55)), { id: 'jp.barred', lit: litter(c) });
    }
    fbox(surf(c, LIME), f, 0, f.len, Hw - 0.35, Hw - 0.1, 0, 0.12);
  }
  doorAt(c, c.doorF, c.doorT, { id: 'jp.gate', frame: POST, step: PALE, d: 0.34, pad: 0.08 });
  const alongX = W >= D, tile = surf(c, T);
  pitchedRoof({ ...rect(c), H: Hw, form: 'hip', alongX, pitch: JP.pitch, over, tile, under: surf(c, POST), endWall: null, wallV0: c.base, ridgeCap: false });
  irimoya(c, c, Hw, JP.pitch, over, alongX, T, LIME);
  rafters(c, c, Hw, JP.pitch, over, ['south', 'east', 'west'], LIME);
  const g = irimoyaAt(half) - 0.12, cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2, L = Math.max(W, D) / 2 - g, G = surf(c, GREY);
  box(G, [cx - (alongX ? L : 0.13), Y - 0.12, cz - (alongX ? 0.13 : L)], [cx + (alongX ? L : 0.13), Y + 0.18, cz + (alongX ? 0.13 : L)]);
  for (const s of [-1, 1]) { const q = at(alongX, (alongX ? cx : cz) + s * (L - 0.07), Y + 0.18, alongX ? cz : cx); box(surf(c, GILT), [q[0] - 0.07, q[1], q[2] - 0.07], [q[0] + 0.07, q[1] + 0.3, q[2] + 0.07]); }
  c.roofTop = Y + 0.18;
}
const rect = (c: BCtx): Rect => ({ x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z1 });

const parts: StyleParts = {
  surfaces(b: Building, ch) {
    const k = b.kind, wood: Surface = POST;
    if (k === 'warehouse' || k === 'palace' || k === 'temple' || k === 'landmark') return { wall: k === 'temple' && b.wall === 'timber' ? BROWN : LIME, trim: wood };
    if (k === 'guild' && (b.wall === 'brick' || b.wall === 'stone')) return { wall: LIME, trim: RED };
    switch (b.wall) {
      case 'whitewash':
      case 'stone':
        return { wall: LIME, trim: wood };
      case 'timber':
        return b.features.includes('balcony') && k !== 'inn' && k !== 'tavern' ? { wall: { mat: 'wood', tint: ([[0.78, 0.84, 0.74], [0.98, 0.94, 0.8], [0.6, 0.72, 0.74], [1.05, 1.04, 0.98]] as Tint[])[ch.tint] }, trim: wood } : { wall: CHARRED, trim: wood };
      case 'brick': // red-ochre plaster, not bricks
        return { wall: { mat: 'limewash', tint: [0.78, 0.4, 0.28] }, trim: wood };
      case 'adobe':
        return { wall: { mat: 'limewash', tint: [0.86, 0.68, 0.42] }, trim: wood };
      case 'plaster':
        return { wall: { mat: 'limewash', tint: ([[1.0, 0.97, 0.88], [0.98, 0.9, 0.74], [0.95, 0.94, 0.9], [0.9, 0.82, 0.66]] as Tint[])[ch.tint] }, trim: wood };
    }
  },
  kindFeatures: { shop: ['sign'], tavern: ['sign'], inn: ['sign', 'balcony'], bank: ['sign'], market: ['arcade'] },
  prepare: japaneseShape.prepare,
  shell,
  openings,
  roof,
  features,
  kinds,
  tower: (c, t) => (t.crown === 'battlements' ? turret(c) : pagoda(c)),
};

// ---------------- props ----------------
type KFn = (m: MatKey, t?: Tint) => Geo;
const ks = (K: KFn, s: Surface) => K(s.mat, s.tint);
/** four slopes to a point over (cx, cz) */
function cap4(g: Geo, cx: number, cz: number, y0: number, y1: number, r: number): void {
  for (const f of Object.values(facesOf(cx - r, cz - r, cx + r, cz + r))) {
    g.triW(fp(f, 0, y0), fp(f, f.len, y0), [cx, y1, cz], f.u, [0, 1, 0], 0, y0, [f.n[0] * 0.6, 1, f.n[2] * 0.6]);
    g.quad(fp(f, 0, y0 - 0.08), fp(f, f.len, y0 - 0.08), fp(f, f.len, y0), fp(f, 0, y0), [[0, 0], [f.len, 0], [f.len, 0.08], [0, 0.08]], f.n, [0.75, 0.75, 1, 1]);
    g.tri(fp(f, 0, y0 - 0.08), fp(f, f.len, y0 - 0.08), [cx, y0 - 0.08, cz], [[0, 0], [1, 0], [0.5, 0.5]], [0, -1, 0], 0.5);
  }
}
/** stone lantern */
function lantern(P: PortCtx, cx: number, cz: number, h: number): void {
  const G = ks(P.K, PALE), B = (r: number, y0: number, y1: number) => box(G, [cx - r, h + y0, cz - r], [cx + r, h + y1, cz + r], { shadeBottom: 0.75 });
  B(0.32, -0.1, 0.14);
  B(0.24, 0.14, 0.24);
  cylinder(G, G, cx, cz, h + 0.24, h + 0.98, 0.115, 8);
  cylinder(G, G, cx, cz, h + 0.56, h + 0.64, 0.145, 8);
  B(0.2, 0.98, 1.05);
  B(0.27, 1.05, 1.14);
  box(P.K('lanternGlass'), [cx - 0.15, h + 1.14, cz - 0.15], [cx + 0.15, h + 1.45, cz + 0.15], { uv: 'decal' });
  for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(G, [cx + i * 0.165 - 0.04, h + 1.14, cz + j * 0.165 - 0.04], [cx + i * 0.165 + 0.04, h + 1.45, cz + j * 0.165 + 0.04]);
  cap4(G, cx, cz, h + 1.52, h + 1.78, 0.37);
  dome(G, cx, cz, h + 1.72, 0.09, 1, 6, 2);
  P.lanterns.push(new THREE.Vector3(cx, h + 1.95, cz + 0.05));
}
/** stone basin with a bamboo spout */
function fountain(P: PortCtx, cx: number, cz: number, h: number): void {
  const G = ks(P.K, PALE), D = ks(P.K, STONE);
  box(D, [cx - 0.48, h - 0.1, cz - 0.42], [cx + 0.48, h + 0.12, cz + 0.42]);
  for (const [x0, x1, z0, z1] of [[-0.44, 0.44, 0.24, 0.36], [-0.44, 0.44, -0.36, -0.24], [-0.44, -0.32, -0.24, 0.24], [0.32, 0.44, -0.24, 0.24]]) box(G, [cx + x0, h + 0.12, cz + z0], [cx + x1, h + 0.66, cz + z1], { v0: h });
  fountainWater(P, cx, cz, h + 0.56, 0.32, 4, 0, true);
  const B = P.K('wood', [0.62, 0.62, 0.26]);
  box(B, [cx - 0.03, h, cz - 0.46], [cx + 0.03, h + 1.0, cz - 0.4]);
  bar(B, [cx, h + 0.94, cz - 0.46], [cx, h + 0.78, cz - 0.1], 0.06, 0.06);
  box(ks(P.K, CEDAR), [cx - 0.4, h + 0.68, cz + 0.12], [cx + 0.4, h + 0.71, cz + 0.16]);
}
/** timber well: a crossed-log kerb, two posts, a beam with a pulley, a small roof */
function well(P: PortCtx, cx: number, cz: number, h: number): void {
  const W = ks(P.K, BROWN), R = 0.36;
  box(ks(P.K, STONE), [cx - 0.5, h - 0.1, cz - 0.5], [cx + 0.5, h + 0.05, cz + 0.5]);
  for (let k = 0; k < 4; k++) for (const s of [-1, 1]) {
    const y = h + 0.05 + k * 0.15;
    if (k % 2) box(W, [cx - 0.48, y, cz + s * R - 0.06], [cx + 0.48, y + 0.14, cz + s * R + 0.06]); else box(W, [cx + s * R - 0.06, y, cz - 0.48], [cx + s * R + 0.06, y + 0.14, cz + 0.48]);
    if (k % 2) box(W, [cx + s * R - 0.05, y, cz - 0.3], [cx + s * R + 0.05, y + 0.14, cz + 0.3]); else box(W, [cx - 0.3, y, cz + s * R - 0.05], [cx + 0.3, y + 0.14, cz + s * R + 0.05]);
  }
  P.K('pool').quad([cx - 0.3, h + 0.3, cz + 0.3], [cx + 0.3, h + 0.3, cz + 0.3], [cx + 0.3, h + 0.3, cz - 0.3], [cx - 0.3, h + 0.3, cz - 0.3], [[0, 0], [0.6, 0], [0.6, 0.6], [0, 0.6]], [0, 1, 0]);
  for (const s of [-1, 1]) box(W, [cx + s * 0.45 - 0.05, h, cz - 0.05], [cx + s * 0.45 + 0.05, h + 2.0, cz + 0.05]);
  box(W, [cx - 0.56, h + 1.86, cz - 0.05], [cx + 0.56, h + 1.96, cz + 0.05]);
  const T = P.K('slate');
  for (const s of [1, -1]) {
    T.quadW([cx - 0.66, h + 1.98, cz + s * 0.36], [cx + 0.66, h + 1.98, cz + s * 0.36], [cx + 0.66, h + 2.22, cz], [cx - 0.66, h + 2.22, cz], [1, 0, 0], norm([0, 0.24, -s * 0.36]), 0, 0, [0, 1, s * 0.6]);
    W.quad([cx - 0.66, h + 1.95, cz + s * 0.36], [cx + 0.66, h + 1.95, cz + s * 0.36], [cx + 0.66, h + 2.19, cz], [cx - 0.66, h + 2.19, cz], [[0, 0], [1.3, 0], [1.3, 0.4], [0, 0.4]], [0, -1, 0], [0.5, 0.5, 0.5, 0.5]);
  }
  cylinder(P.K('iron'), P.K('iron'), cx, cz, h + 1.68, h + 1.84, 0.1, 8);
  box(ks(P.K, CEDAR), [cx - 0.012, h + 0.85, cz - 0.012], [cx + 0.012, h + 1.7, cz + 0.012]);
  cylinder(ks(P.K, CEDAR), ks(P.K, POST), cx, cz, h + 0.62, h + 0.86, 0.12, 8);
}
/** a plank counter under a cloth stretched on a timber frame */
function stall(P: PortCtx, cx: number, cz: number, h: number): void {
  const W = ks(P.K, BROWN), seed = Math.abs(Math.round(cx * 7 + cz * 13)), id = `jp.noren${seed % 4}`;
  for (const [x, z, y] of [[-0.64, 0.42, 1.8], [0.64, 0.42, 1.8], [-0.64, -0.42, 2.15], [0.64, -0.42, 2.15]] as const) box(W, [cx + x - 0.04, h, cz + z - 0.04], [cx + x + 0.04, h + y, cz + z + 0.04]);
  box(W, [cx - 0.66, h + 0.66, cz - 0.36], [cx + 0.66, h + 0.76, cz + 0.4], { skip: { bottom: false } });
  box(ks(P.K, CEDAR), [cx - 0.6, h, cz - 0.3], [cx + 0.6, h + 0.66, cz + 0.32], { shadeBottom: 0.7 });
  const r = ATLAS['jp.goods'], u0 = r.x / ATLAS_W, u1 = (r.x + r.w) / ATLAS_W, v0 = 1 - (r.y + r.h) / ATLAS_H, v1 = 1 - r.y / ATLAS_H;
  P.K('ornament').quad([cx - 0.62, h + 0.79, cz + 0.38], [cx + 0.62, h + 0.79, cz + 0.38], [cx + 0.62, h + 0.9, cz - 0.3], [cx - 0.62, h + 0.9, cz - 0.3], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], [0, 1, 0]);
  const tint = ([[0.24, 0.36, 0.58], [0.72, 0.34, 0.18], [0.92, 0.86, 0.7], [0.4, 0.3, 0.22]] as Tint[])[seed % 4], yb = h + 2.2, yf = h + 1.82, zb = cz - 0.56, zf = cz + 0.72, { w, h: nh } = asz(id);
  P.kit.animated({ kind: 'flutter', pivot: [cx, yb, zb], along: norm([0, yf - nh - yb, zf - zb]), normal: norm([0, 0.8, 0.6]), amplitude: AWNING_FLUTTER, frequency: 0.55, followsWind: true }, () => {
    const uv = [[0, 0], [1.6, 0], [1.6, 1.3], [0, 1.3]] as const, q: [V3, V3, V3, V3] = [[cx - 0.8, yf, zf], [cx + 0.8, yf, zf], [cx + 0.8, yb, zb], [cx - 0.8, yb, zb]];
    P.K('canvas', tint).quad(...q, uv, [0, 1, 0.3]);
    P.K('canvas', tint).quad(...(q.map((v) => [v[0], v[1] - 0.02, v[2]]) as unknown as typeof q), uv, [0, -1, -0.3], [0.6, 0.6, 0.6, 0.6]);
    const f = facesOf(cx - 0.8, zb, cx + 0.8, zf).south;
    patch(P.K('ornament'), f, 0, 1.6, yf - nh, yf, 0.005, id, (w * 16 - 25.6) / 2);
  });
}

/** plaster wall on a stone footing under a tiled coping, as high as the other kits' curtain walls */
function cityWall(P: PortCtx, x: number, z: number, h: number): void {
  const L = wallLinks(P, x, z), cx = x + 0.5, cz = z + 0.5, t = 0.34, ns = L.n || L.s, ew = L.e || L.w || !ns, S = ks(P.K, STONE), W = ks(P.K, LIME), T = ks(P.K, GREY), B = ks(P.K, POST);
  const run = (alongX: boolean, a: number, b: number) => {
    const c0 = alongX ? cz : cx, M = (u: number, y: number, v: number): V3 => (alongX ? [u, h + y, c0 + v] : [c0 + v, h + y, u]);
    const bxx = (g: Geo, u0: number, u1: number, y0: number, y1: number, v: number) => { const p = M(u0, y0, -v), q = M(u1, y1, v); box(g, [Math.min(p[0], q[0]), p[1], Math.min(p[2], q[2])], [Math.max(p[0], q[0]), q[1], Math.max(p[2], q[2])], { v0: h, shadeBottom: y0 < 0 ? 0.6 : 0.9 }); };
    bxx(S, a, b, -0.3, 1.5, t + 0.12);
    bxx(S, a, b, 1.5, 1.6, t + 0.05);
    bxx(W, a, b, 1.6, 3.4, t);
    bxx(B, a, b, 3.28, 3.38, t + 0.08);
    for (const s of [1, -1]) {
      const n: V3 = alongX ? [0, 1, s * 0.6] : [s * 0.6, 1, 0], o = t + 0.3;
      T.quadW(M(a, 3.4, s * o), M(b, 3.4, s * o), M(b, 3.76, 0), M(a, 3.76, 0), alongX ? [1, 0, 0] : [0, 0, 1], norm(alongX ? [0, 0.36, -s * o] : [-s * o, 0.36, 0]), 0, 0, n);
      T.quad(M(a, 3.32, s * o), M(b, 3.32, s * o), M(b, 3.4, s * o), M(a, 3.4, s * o), [[a, 0], [b, 0], [b, 0.08], [a, 0.08]], alongX ? [0, 0, s] : [s, 0, 0]);
      B.quad(M(a, 3.32, s * o), M(b, 3.32, s * o), M(b, 3.4, 0), M(a, 3.4, 0), [[a, 0], [b, 0], [b, 0.6], [a, 0.6]], [0, -1, 0], [0.5, 0.5, 0.5, 0.5]);
      // free ends of the coping
      for (const [u, e, k] of [[a, alongX ? L.w : L.n, -1], [b, alongX ? L.e : L.s, 1]] as const) if (!e) W.tri(M(u, 3.36, 0), M(u, 3.36, s * o), M(u, 3.76, 0), [[0, 0], [0.6, 0], [0, 0.4]], alongX ? [k, 0, 0] : [0, 0, k]);
    }
    bxx(T, a, b, 3.7, 3.85, 0.1);
  };
  if (ew) run(true, L.w || (!L.e && !ns) ? x : cx - t, L.e || (!L.w && !ns) ? x + 1 : cx + t);
  if (ns) run(false, L.n ? z : cz - t, L.s ? z + 1 : cz + t);
}
/** wall tower: stone, a white upper room, a pointed roof; platform height as in the other kits */
function wallTower(P: PortCtx, x: number, z: number, h: number): void {
  const cx = x + 0.5, cz = z + 0.5, S = ks(P.K, STONE), W = ks(P.K, LIME), B = ks(P.K, POST), r = 0.66;
  for (const f of Object.values(facesOf(cx - r, cz - r, cx + r, cz + r))) S.quadW(fp(f, -0.14, h - 0.3, 0.14), fp(f, f.len + 0.14, h - 0.3, 0.14), fp(f, f.len, h + 2.1, 0), fp(f, 0, h + 2.1, 0), f.u, [0, 1, 0], 0, h, f.n, [0.6, 0.6, 1, 1]);
  box(W, [cx - r + 0.02, h + 2.1, cz - r + 0.02], [cx + r - 0.02, h + 4.2, cz + r - 0.02], { v0: h });
  const F = facesOf(cx - r + 0.02, cz - r + 0.02, cx + r - 0.02, cz + r - 0.02);
  for (const f of Object.values(F)) { fbox(B, f, -0.04, f.len + 0.04, h + 2.05, h + 2.2, 0, 0.06); fbox(B, f, -0.02, f.len + 0.02, h + 4.02, h + 4.14, 0, 0.12); if (f.side !== 'north') { const q = f.len / 2; patch(P.K('open'), f, q - 0.45, q + 0.45, h + 2.75, h + 3.55, 0.02, 'jp.barred'); } }
  cap4(ks(P.K, GREY), cx, cz, h + 4.15, h + 5.0, r + 0.42);
}

/**
 * Gate cells. In a wall line: a heavy black gate with a tiled roof. Standing free: a vermilion torii
 * over the way. A run of cells makes one wide gate, built by its first cell; the opening clears 2.7.
 */
function gate(P: PortCtx, x: number, z: number, h: number): void {
  const is = (a: number, b: number) => P.propAt(a, b)?.type === 'gate', wallAt = (a: number, b: number) => { const q = P.propAt(a, b); return isFortification(q) && q?.type !== 'gate'; };
  const L = wallLinks(P, x, z), alongX = L.e || L.w || !(L.n || L.s), [dx, dz] = alongX ? [1, 0] : [0, 1];
  if (is(x - dx, z - dz)) return;
  let n = 1;
  while (is(x + dx * n, z + dz * n)) n++;
  const inWall = wallAt(x - dx, z - dz) || wallAt(x + dx * n, z + dz * n);
  const m = alongX ? x + n / 2 : z + n / 2, q0 = alongX ? z + 0.5 : x + 0.5, hw = n / 2 + 0.16;
  const M = (u: number, y: number, v: number): V3 => (alongX ? [m + u, h + y, q0 + v] : [q0 + v, h + y, m + u]);
  const B = (g: Geo, u0: number, u1: number, y0: number, y1: number, v0: number, v1: number) => { const p = M(u0, y0, v0), q = M(u1, y1, v1); box(g, [Math.min(p[0], q[0]), p[1], Math.min(p[2], q[2])], [Math.max(p[0], q[0]), q[1], Math.max(p[2], q[2])], { v0: h, shadeBottom: 0.8 }); };
  if (inWall) {
    const W = ks(P.K, CHARRED), T = ks(P.K, GREY), I = P.K('iron'), S = hw + 0.42, C = P.K('copper', [1.1, 0.8, 0.45]);
    for (const s of [-1, 1]) {
      B(ks(P.K, STONE), Math.min(s * hw, s * S), Math.max(s * hw, s * S), -0.3, 0.3, -0.6, 0.6);
      B(W, Math.min(s * hw, s * S), Math.max(s * hw, s * S), 0.3, 3.4, -0.52, 0.52);
      // the leaf, folded back against the wall behind
      B(W, Math.min(s * hw, s * (hw + 0.08)), Math.max(s * hw, s * (hw + 0.08)), 0.05, 2.6, -1.3, -0.52);
      for (const y of [0.7, 2.0]) B(I, Math.min(s * (hw - 0.02), s * (S + 0.02)), Math.max(s * (hw - 0.02), s * (S + 0.02)), y, y + 0.12, -0.54, 0.54);
      for (const y of [1.2, 1.6, 2.5]) B(C, s * (hw + 0.21) - 0.05, s * (hw + 0.21) + 0.05, y, y + 0.1, 0.51, 0.56);
    }
    B(W, -S - 0.12, S + 0.12, 2.75, 3.1, -0.58, 0.58);
    for (let u = -S + 0.2; u < S; u += 0.5) B(C, u - 0.05, u + 0.05, 2.88, 2.98, 0.56, 0.61);
    B(ks(P.K, LIME), -S, S, 3.1, 3.5, -0.2, 0.2);
    for (const s of [1, -1]) {
      const u0 = -S - 0.4, u1 = S + 0.4, o = 0.85, up = norm(alongX ? [0, 0.62, -s * o] : [-s * o, 0.62, 0]);
      T.quadW(M(u0, 3.45, s * o), M(u1, 3.45, s * o), M(u1, 4.07, 0), M(u0, 4.07, 0), alongX ? [1, 0, 0] : [0, 0, 1], up, 0, 0, alongX ? [0, 1, s * 0.7] : [s * 0.7, 1, 0]);
      W.quad(M(u0, 3.37, s * o), M(u1, 3.37, s * o), M(u1, 3.98, 0), M(u0, 3.98, 0), [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], [0, -1, 0], [0.6, 0.6, 0.4, 0.4]);
      T.quad(M(u0, 3.37, s * o), M(u1, 3.37, s * o), M(u1, 3.45, s * o), M(u0, 3.45, s * o), [[u0, 0], [u1, 0], [u1, 0.08], [u0, 0.08]], alongX ? [0, 0, s] : [s, 0, 0]);
      for (const u of [u0 + 0.05, u1 - 0.05]) { bar(T, M(u, 3.42, s * o), M(u, 4.03, 0), 0.16, 0.12); bar(W, M(u, 3.24, s * (o - 0.02)), M(u, 3.86, 0), 0.08, 0.18); }
    }
    B(T, -S - 0.45, S + 0.45, 4.0, 4.3, -0.14, 0.14);
    return;
  }
  const R = ks(P.K, RED), K = ks(P.K, CHARRED), r = 0.17, px = hw + r;
  for (const s of [-1, 1]) {
    // pillars lean in a little; black feet on stone
    const p = M(s * px, 0, 0);
    cylinder(ks(P.K, PALE), ks(P.K, PALE), p[0], p[2], h - 0.2, h + 0.1, r + 0.12, 10);
    cylinder(K, K, p[0], p[2], h + 0.1, h + 0.5, r + 0.05, 10);
    cylinder(R, R, p[0], p[2], h + 0.5, h + 3.85, r, 10);
    cylinder(R, R, p[0], p[2], h + 3.72, h + 3.85, r + 0.07, 10);
  }
  const E = px + 0.62;
  B(R, -px - 0.42, px + 0.42, 2.95, 3.22, -0.09, 0.09); // tie beam
  B(R, -0.1, 0.1, 3.22, 3.85, -0.07, 0.07);
  // lintel and its black cap, the ends swept up
  const top = [[-E, 0.24], [-E * 0.62, 0.05], [0, 0], [E * 0.62, 0.05], [E, 0.24]];
  for (let i = 0; i < 4; i++) {
    const [a, ya] = top[i], [b, yb] = top[i + 1];
    bar(R, M(a, 3.85 + ya, 0), M(b, 3.85 + yb, 0), 0.32, 0.24);
    bar(K, M(a * 1.04, 4.09 + ya, 0), M(b * 1.04, 4.09 + yb, 0), 0.46, 0.13);
  }
  const f = alongX ? facesOf(m - 0.3, q0 - 0.1, m + 0.3, q0 + 0.1).south : facesOf(q0 - 0.1, m - 0.3, q0 + 0.1, m + 0.3).east;
  fbox(K, f, 0.02, 0.58, h + 3.26, h + 3.82, 0, 0.05);
  fbox(ks(P.K, GILT), f, 0.08, 0.52, h + 3.32, h + 3.76, 0.05, 0.065);
  if (n <= 2) { // straw rope under the tie beam
    const { w, h: rh } = asz('jp.rope'), c = M(0, 2.98 - rh / 2, 0);
    if (w <= 2 * hw + 0.8) for (const s of [1, -1]) patch(P.K('ornament'), facesOf(c[0] - (alongX ? hw : 0), c[2] - (alongX ? 0 : hw), c[0] + (alongX ? hw : 0), c[2] + (alongX ? 0 : hw))[alongX ? (s > 0 ? 'south' : 'north') : s > 0 ? 'east' : 'west'], hw - Math.min(hw, w / 2), hw + Math.min(hw, w / 2), h + 2.97 - rh, h + 2.97, 0.1, 'jp.rope', (32 - Math.min(hw, w / 2) * 32) / 2);
  }
}

export const japanese: StyleKit = {
  id: 'japanese',
  parts,
  lantern,
  cityWall,
  tower: wallTower,
  fountain,
  well,
  jars: (P, cx, cz, h, seed) => jars(P, cx, cz, h, seed, [0.5, 0.34, 0.26]),
  balustrade: (P, x, z, h) => balustrade(P, x, z, h, { stone: PALE, infill: 'balusters' }),
  gate,
  stall,
  shipFlavor: 'japanese',
  flag: 'flag.jp',
  // no blossom or maple pictures yet: pine, camphor (round crown), bamboo, cedar, umbrella pine, a low round tree
  treeSprite: (v) => treeOf(['redpine', 'broadleaf', 'bamboo', 'cypress', 'redpine', 'citrus'], v),
  country: 'grass',
  wildTrees: ['redpine', 'bamboo', 'broadleaf', 'redpine', 'cypress', 'broadleaf', 'bamboo'],
};
