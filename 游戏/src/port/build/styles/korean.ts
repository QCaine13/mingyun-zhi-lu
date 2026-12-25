// Korean style — Busan on the south-east coast of Joseon, about 1700. Straw-roofed cottages of yellow mud
// between crooked posts, a narrow boarded ledge under the paper doors; better houses under grey tube tiles
// whose ridges are thick with white lime; halls and offices with red pillars, a painted beam and green rafter
// ends; open pavilions on stone pillars; a gatehouse on a stone base. Houses with `timber` walls belong to
// the Japanese quarter (the Tsushima people's Choryang waegwan) and are the Japanese kit's altogether.
//
// All of it is drawn from general knowledge, not from surveyed buildings. Roof numbers come from
// koreanShape.ts, which heights.ts measures too.
import * as THREE from 'three';
import { ATLAS, ATLAS_H, ATLAS_W } from '../../../art/atlas';
import { irimoyaAt } from '../../japaneseShape';
import { KR, type KrPlan, type KrRoof, krCentre, krGate, krGrand, krJapanese, krLift, krPlan, krPrepare, krRidge, krThatch, krThatchY, krTileY } from '../../koreanShape';
import { type Geo, type Tint, type UV, type V3, box, cylinder, norm } from '../../kit';
import type { Building } from '../../layout';
import { adecal, asz, bays, crates, flagpole, mul, pitched, shipyardShed, surf, timberStack, towerPlan, walls, windowAt } from '../common';
import { type Face, archBay, archPoints, dome, facesOf, fbox, fp, fquad } from '../geom';
import type { MatKey } from '../materials';
import { AWNING_FLUTTER, SIGN_SWAY } from '../motion';
import { balustrade, isFortification, jars, wallLinks } from '../props';
import type { BCtx, Part, PortCtx, StyleKit, StyleParts, Surface } from '../types';
import { treeOf } from '../types';
import { japanese } from './japanese';

// ---------------- palette ----------------
const POST: Surface = { mat: 'wood', tint: [0.36, 0.24, 0.155] };
const PLANK: Surface = { mat: 'wood', tint: [0.66, 0.48, 0.31] };
const DARK: Surface = { mat: 'wood', tint: [0.2, 0.14, 0.1] };
const RED: Surface = { mat: 'wood', tint: [0.62, 0.15, 0.085] };
const GREEN: Surface = { mat: 'wood', tint: [0.17, 0.46, 0.37] };
const LIME: Surface = { mat: 'limewash', tint: [1.06, 1.05, 1.0] };
const STONE: Surface = { mat: 'granite', tint: [0.8, 0.79, 0.74] };
const RUBBLE: Surface = { mat: 'coralRag', tint: [0.6, 0.58, 0.54] };
const TILE: Surface = { mat: 'cnTileGrey', tint: [1.08, 1.05, 1.0] };
const OLD: Surface = { mat: 'cnTileGrey', tint: [0.92, 0.84, 0.72] };
const BLUE: Surface = { mat: 'cnTileGrey', tint: [0.62, 1.12, 1.12] };
const STRAW: Surface = { mat: 'makuti', tint: [1.4, 1.18, 0.82] };
const ROPE: Surface = { mat: 'wood', tint: [0.62, 0.47, 0.27] };
/** fresh straw to straw that has seen a winter, by variant */
const STRAWS: Tint[] = [[1.4, 1.18, 0.82], [1.26, 1.1, 0.84], [1.42, 1.24, 0.86], [1.14, 1.03, 0.84]];
const MAT: Surface = { mat: 'makuti', tint: [1.5, 1.32, 0.95] };
const OCHRE: Surface = { mat: 'limewash', tint: [0.86, 0.6, 0.26] };
const JAR: Tint = [0.27, 0.27, 0.25];
/** yellow mud, by variant */
const MUD: Tint[] = [[1.0, 0.8, 0.5], [0.94, 0.74, 0.47], [1.04, 0.87, 0.6], [0.88, 0.67, 0.42]];

type Plan = 'home' | 'hall' | 'store' | 'yard' | 'pavilion' | 'gate';
const planOf = (c: BCtx): Plan => {
  const k = c.b.kind;
  if (k === 'landmark') return krGate(c.b) ? 'gate' : 'pavilion';
  return k === 'shipyard' ? 'yard' : k === 'warehouse' ? 'store' : krGrand(c.b) ? 'hall' : 'home';
};
const thatch = (c: BCtx) => krThatch(c.b);
const tileOf = (c: BCtx): Surface => (c.b.roofTile === 'glazed' ? BLUE : c.b.roofTile === 'terracotta' ? OLD : TILE);
/** ridges are built up in lime on the better roofs, in bare tiles on old ones */
const ridgeOf = (c: BCtx): Surface => (c.b.roofTile === 'terracotta' && !krGrand(c.b) ? { mat: 'cnTileGrey', tint: [0.6, 0.57, 0.52] } : LIME);
const woodOf = (c: BCtx): Surface => (krGrand(c.b) ? RED : POST);
/** height of the stone step the house stands on */
const podOf = (c: BCtx) => (planOf(c) === 'hall' ? 0.42 : thatch(c) ? 0.16 : 0.24);
const plans = new WeakMap<BCtx, KrPlan>();
const plan = (c: BCtx): KrPlan => {
  let p = plans.get(c);
  if (!p) plans.set(c, (p = krPlan(c.b, c.ch, towerPlan(c), c.base)));
  return p;
};
const litter = (c: BCtx) => c.b.litWindows && c.r() < 0.8;
const front3 = (c: BCtx) => [c.F.south, c.F.east, c.F.west];
/** a side wall standing against the next house has no openings */
const free = (c: BCtx, f: Face): boolean => { const p = fp(f, f.len / 2, 0, 0.5); return !c.P.buildingAt(Math.floor(p[0]), Math.floor(p[2])); };
const doorOn = (c: BCtx, f: Face) => (c.doorF === f ? c.doorT : f.len / 2);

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
/** the painted beam: pictures side by side along a face */
function dancheong(c: BCtx, f: Face, t0: number, t1: number, y: number, d: number): void {
  const { w, h } = asz('kr.dan');
  for (let t = t0; t < t1 - 0.02; t += w) patch(c.K('open'), f, t, Math.min(t1, t + w), y, y + h, d, 'kr.dan');
}
const at = (alongX: boolean, a: number, y: number, q: number): V3 => (alongX ? [a, y, q] : [q, y, a]);

// ---------------- tiled roofs ----------------
const SLAB = KR.tile.slab;
/** a built-up ridge along a line of points: lime courses under a row of dark tiles */
function ridgeLine(c: BCtx, pts: V3[], w: number, h: number, body = ridgeOf(c)): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    const p = pts[i], q = pts[i + 1], up = (v: V3, y: number): V3 => [v[0], v[1] + y, v[2]];
    bar(surf(c, body), up(p, -0.05), up(q, -0.05), w, h * 0.74 + 0.05);
    bar(surf(c, { mat: 'cnTileGrey', tint: mul(tileOf(c).tint, 0.62) }), up(p, h * 0.74), up(q, h * 0.74), w * 0.62, h * 0.26);
  }
}
/**
 * A curved tile roof: sagging slopes, corners that lift, hip-and-gable ends. `cut` = the middle of the ridge
 * line left out for a higher roof standing there.
 */
function tileRoof(c: BCtx, r: KrRoof, cut?: [number, number]): void {
  const { alongX, H, half, over, form } = r, hip = form !== 'gable', R = half + over, M = (a: number, y: number, q: number) => at(alongX, a, y, q);
  const a0 = alongX ? r.x0 : r.z0, a1 = alongX ? r.x1 : r.z1, cm = alongX ? (r.z0 + r.z1) / 2 : (r.x0 + r.x1) / 2, am = (a0 + a1) / 2;
  const La = (a1 - a0) / 2 + (hip ? over : r.end), dg = form === 'pyramid' ? R : hip ? irimoyaAt(half) + over : 0;
  const Y = (a: number, q: number, d: number) => krTileY(r, d) + krLift(r, Math.min(1, Math.abs(a) / La), Math.min(1, Math.abs(q) / R));
  const T = surf(c, tileOf(c)), E = surf(c, { mat: 'cnTileGrey', tint: mul(tileOf(c).tint, 1.12) }), U = surf(c, krGrand(c.b) ? GREEN : DARK), wood = woodOf(c);
  const rows = [...new Set([0, 0.12, 0.3, 0.5, 0.74, 1].map((k) => k * R).filter((d) => !hip || Math.abs(d - dg) > 0.16).concat(hip ? [dg] : []))].sort((p, q) => p - q);
  const wide = (d: number) => (hip ? La - Math.min(d, dg) : La);
  const v = [0];
  for (let j = 1; j < rows.length; j++) v.push(v[j - 1] + Math.hypot(rows[j] - rows[j - 1], krTileY(r, rows[j]) - krTileY(r, rows[j - 1])));
  // both long slopes
  const parts: ((d: number) => [number, number])[] = cut ? [(d) => [-wide(d), cut[0] - am], (d) => [cut[1] - am, wide(d)]] : [(d) => [-wide(d), wide(d)]];
  for (const span of parts) {
    const [s0, s1] = span(0), n = Math.max(4, Math.ceil((s1 - s0) / 0.95));
    const A = (d: number, i: number) => { const [p, q] = span(d); return p + ((q - p) * i) / n; };
    for (const k of [1, -1]) {
      const P = (j: number, i: number, dy = 0): V3 => { const a = A(rows[j], i), q = k * (R - rows[j]); return M(am + a, Y(a, q, rows[j]) + dy, cm + q); };
      for (let i = 0; i < n; i++) {
        for (let j = 0; j + 1 < rows.length; j++) {
          const w = (jj: number, ii: number): UV => [A(rows[jj], ii) * k, v[jj]];
          T.quad(P(j, i), P(j, i + 1), P(j + 1, i + 1), P(j + 1, i), [w(j, i), w(j, i + 1), w(j + 1, i + 1), w(j + 1, i)], M(0, 1, k * 0.6), j === 0 ? [0.86, 0.86, 1, 1] : undefined);
        }
        // eave edge and the boarded underside out to the wall
        const u0 = A(0, i), u1 = A(0, i + 1);
        E.quad(P(0, i, -SLAB), P(0, i + 1, -SLAB), P(0, i + 1), P(0, i), [[u0, 0], [u1, 0], [u1, SLAB], [u0, SLAB]], M(0, 0, k));
        const di = over + 0.08, In = (ii: number): V3 => { const a = A(di, ii), q = k * (R - di); return M(am + a, Y(a, q, di) - SLAB, cm + q); };
        U.quad(P(0, i, -SLAB), P(0, i + 1, -SLAB), In(i + 1), In(i), [[u0, 0], [u1, 0], [u1, over], [u0, over]], [0, -1, 0], [0.75, 0.75, 0.4, 0.4]);
      }
      // rafter ends
      const m = Math.floor((s1 - s0 - 0.2) / 0.34);
      for (let i = 0; i <= m; i++) {
        const a = (s0 + s1) / 2 + (i - m / 2) * 0.34, y = Y(a, R, 0) - SLAB, p = M(am + a, 0, cm + k * (R - 0.02)), q = M(am + a, 0, cm + k * (R - 0.3));
        bar(U, [q[0], y - 0.08, q[2]], [p[0], y - 0.1, p[2]], 0.1, 0.1);
        if (krGrand(c.b)) bar(surf(c, LIME), [p[0] - (alongX ? 0 : k * 0.004), y - 0.075, p[2] - (alongX ? k * 0.004 : 0)], [p[0] + (alongX ? 0 : k * 0.012), y - 0.075, p[2] + (alongX ? k * 0.012 : 0)], 0.045, 0.045);
      }
    }
  }
  // the short slopes of a hipped roof
  if (hip) for (const s of [1, -1]) {
    const lower = rows.filter((d) => d <= dg + 1e-6), up = form === 'pyramid' ? lower : [...lower, dg + 0.2], n = Math.max(4, Math.ceil((2 * R) / 0.95));
    const P = (d: number, i: number, dy = 0): V3 => { const q = -(R - Math.min(d, dg)) + (2 * (R - Math.min(d, dg)) * i) / n, a = s * (La - d); return M(am + a, Y(a, q, d) + dy, cm + q); };
    for (let i = 0; i < n; i++) {
      for (let j = 0; j + 1 < up.length; j++) {
        const w = (d: number, ii: number): UV => [(-(R - Math.min(d, dg)) + (2 * (R - Math.min(d, dg)) * ii) / n) * -s, v[Math.min(rows.length - 1, up.indexOf(d))] ?? d];
        T.quad(P(up[j], i), P(up[j], i + 1), P(up[j + 1], i + 1), P(up[j + 1], i), [w(up[j], i), w(up[j], i + 1), w(up[j + 1], i + 1), w(up[j + 1], i)], M(s * 0.6, 1, 0), j === 0 ? [0.86, 0.86, 1, 1] : undefined);
      }
      const u0 = (2 * R * i) / n, u1 = (2 * R * (i + 1)) / n;
      E.quad(P(0, i, -SLAB), P(0, i + 1, -SLAB), P(0, i + 1), P(0, i), [[u0, 0], [u1, 0], [u1, SLAB], [u0, SLAB]], M(s, 0, 0));
      U.quad(P(0, i, -SLAB), P(0, i + 1, -SLAB), P(over + 0.08, i + 1, -SLAB), P(over + 0.08, i, -SLAB), [[u0, 0], [u1, 0], [u1, over], [u0, over]], [0, -1, 0], [0.75, 0.75, 0.4, 0.4]);
    }
    const m = Math.floor((2 * R - 0.2) / 0.34);
    for (let i = 0; i <= m; i++) { const q = (i - m / 2) * 0.34, y = Y(La, q, 0) - SLAB; bar(U, M(am + s * (La - 0.3), y - 0.08, cm + q), M(am + s * (La - 0.02), y - 0.1, cm + q), 0.1, 0.1); }
  }
  // the upright gables, following the curve of the slopes
  if (form !== 'pyramid') for (const s of [1, -1]) {
    const inset = hip ? 0.14 : r.end, a = s * (wide(R) - inset), from = hip ? dg : over, up = [from, ...rows.filter((d) => d > from + 0.05)];
    const W = surf(c, hip ? (krGrand(c.b) ? RED : c.b.roofTile === 'terracotta' ? PLANK : LIME) : r.what === 'centre' ? LIME : thatch(c) ? POST : c.wall);
    const y = (d: number) => Y(a, R - d, d) - 0.04;
    for (let j = 0; j + 1 < up.length; j++) {
      const w0 = R - up[j], w1 = R - up[j + 1], yb = j === 0 ? y(up[0]) - (hip ? 0.05 : 0.22) : y(up[j]);
      W.quad(M(am + a, yb, cm - w0), M(am + a, yb, cm + w0), M(am + a, y(up[j + 1]), cm + w1), M(am + a, y(up[j + 1]), cm - w1), [[-w0, yb], [w0, yb], [w1, y(up[j + 1])], [-w1, y(up[j + 1])]], M(s, 0, 0));
    }
    if (!hip) { bar(surf(c, wood), M(am + a + s * 0.02, H - 0.1, cm - half), M(am + a + s * 0.02, H - 0.1, cm + half), 0.1, 0.16); bar(surf(c, wood), M(am + a + s * 0.03, H, cm - 0.07), M(am + a + s * 0.03, H, cm + 0.07), 0.06, r.rise - 0.2); }
    // tile edge, barge board and a lime ridge down each side
    for (const k of [1, -1]) {
      const from2 = hip ? dg : 0, line = [from2, ...rows.filter((d) => d > from2 + 0.05)], e = wide(R);
      const P = (d: number, dy: number, da = 0): V3 => M(am + s * (e + da), Y(s * e, R - d, d) + dy, cm + k * (R - d));
      for (let j = 0; j + 1 < line.length; j++) {
        E.quad(P(line[j], -SLAB), P(line[j + 1], -SLAB), P(line[j + 1], 0), P(line[j], 0), [[line[j], 0], [line[j + 1], 0], [line[j + 1], SLAB], [line[j], SLAB]], M(s, 0, 0));
        bar(surf(c, wood), P(line[j], -SLAB - 0.17, -0.06), P(line[j + 1], -SLAB - 0.17, -0.06), 0.06, 0.19);
        if (!hip) { const q = (d: number): V3 => M(am + s * (e - r.end - 0.02), Y(s * (e - r.end), R - d, d) - SLAB, cm + k * (R - d)); U.quad(P(line[j], -SLAB), P(line[j + 1], -SLAB), q(line[j + 1]), q(line[j]), [[0, line[j]], [0, line[j + 1]], [r.end, line[j + 1]], [r.end, line[j]]], [0, -1, 0], [0.7, 0.7, 0.4, 0.4]); }
      }
      const stop = line.filter((d) => d < R - 0.01);
      ridgeLine(c, [...stop.map((d, i) => P(i === 0 && !hip ? 0.1 : d, 0, -0.16)), P(R - 0.06, 0, -0.16)], 0.17, r.ridge * 0.62);
      // hip ridges run out to the lifted corners
      if (hip) { const low = rows.filter((d) => d <= dg + 1e-6); ridgeLine(c, low.map((d) => { const dd = Math.max(0.08, d); return M(am + s * (La - dd), Y(La - dd, R - dd, dd), cm + k * (R - dd)); }), 0.18, r.ridge * 0.66); }
    }
  }
  if (form === 'pyramid') {
    for (const s of [1, -1]) for (const k of [1, -1]) ridgeLine(c, rows.map((d) => { const dd = Math.max(0.08, d); return M(am + s * (La - dd), Y(La - dd, R - dd, dd), cm + k * (R - dd)); }), 0.18, r.ridge * 0.62);
    // a stone jar on the point
    const S = surf(c, STONE), y = H + r.rise;
    box(S, [am2(r, 0) - 0.2, y - 0.08, am2(r, 1) - 0.2], [am2(r, 0) + 0.2, y + 0.16, am2(r, 1) + 0.2]);
    dome(S, am2(r, 0), am2(r, 1), y + 0.16, 0.18, 1, 8, 3);
    c.roofTop = Math.max(c.roofTop, y + 0.4);
    return;
  }
  // main ridge, a little higher at its ends
  const [g0, g1] = krRidge(r), n = Math.max(4, Math.ceil((g1 - g0) / 1.2));
  const runs: [number, number][] = cut ? [[g0, cut[0]], [cut[1], g1]] : [[g0, g1]];
  for (const [p, q] of runs) if (q - p > 0.2) ridgeLine(c, Array.from({ length: n + 1 }, (_, i) => { const a = p + ((q - p) * i) / n; return M(a, Y(a - am, 0, R), cm); }), 0.24, r.ridge);
  for (const e of [g0, g1]) { const p = M(e, Y(e - am, 0, R), cm); box(surf(c, { mat: 'cnTileGrey', tint: mul(tileOf(c).tint, 0.7) }), [p[0] - (alongX ? 0.07 : 0.17), p[1] - 0.12, p[2] - (alongX ? 0.17 : 0.07)], [p[0] + (alongX ? 0.07 : 0.17), p[1] + r.ridge + 0.07, p[2] + (alongX ? 0.17 : 0.07)], { skip: { bottom: false } }); }
  c.roofTop = Math.max(c.roofTop, H + r.rise + r.ridge);
}
const am2 = (r: KrRoof, i: 0 | 1) => (i ? (r.z0 + r.z1) / 2 : (r.x0 + r.x1) / 2);

// ---------------- straw roofs ----------------
interface Rim { x: number; z: number; nx: number; nz: number; /** arc position at the eave */ u: number; straight: 0 | 1 | 2 }
/**
 * A thick cushion of rice straw over a rectangle: rings with round corners from the drooping lip up to a short
 * ridge, smooth shading, and a net of straw rope over it.
 */
function strawRoof(c: BCtx, r: KrRoof): void {
  const T = KR.thatch, R = r.half + r.over, cx = am2(r, 0), cz = am2(r, 1), HX = (r.x1 - r.x0) / 2 + r.over, HZ = (r.z1 - r.z0) / 2 + r.over;
  const nx = Math.max(2, Math.round((2 * (HX - T.round)) / 0.85)), nz = Math.max(2, Math.round((2 * (HZ - T.round)) / 0.85)), K = 4, seed = c.b.variant * 1.7 + r.x0;
  const ring = (d: number): Rim[] => {
    const hx = HX - d, hz = HZ - d, q = Math.max(0, Math.min(T.round * (1 - d / R) + 0.0, hx, hz)), out: Rim[] = [];
    const corner = (sx: number, sz: number, a0: number, from: number) => { for (let i = 0; i <= K; i++) { const a = a0 + (i / K) * (Math.PI / 2); out.push({ x: cx + sx * (hx - q) + Math.cos(a) * q, z: cz + sz * (hz - q) + Math.sin(a) * q, nx: Math.cos(a), nz: Math.sin(a), u: from + i * 0.5, straight: 0 }); } };
    const edge = (m: number, s: 1 | 2, sx: number, sz: number, x0: number, x1: number, z0: number, z1: number) => { for (let i = 1; i < m; i++) out.push({ x: x0 + ((x1 - x0) * i) / m, z: z0 + ((z1 - z0) * i) / m, nx: sx, nz: sz, u: 0, straight: s }); };
    corner(1, 1, 0, 0);
    edge(nx, 1, 0, 1, cx + hx - q, cx - hx + q, cz + hz, cz + hz);
    corner(-1, 1, Math.PI / 2, 3);
    edge(nz, 2, -1, 0, cx - hx, cx - hx, cz + hz - q, cz - hz + q);
    corner(-1, -1, Math.PI, 6);
    edge(nx, 1, 0, -1, cx - hx + q, cx + hx - q, cz - hz, cz - hz);
    corner(1, -1, Math.PI * 1.5, 9);
    edge(nz, 2, 1, 0, cx + hx, cx + hx, cz - hz + q, cz + hz - q);
    return out;
  };
  const levels = [0, 0.05, 0.16, 0.34, 0.56, 0.8, 1].map((k) => k * R), rings = levels.map(ring), N = rings[0].length;
  const wob = (p: Rim, k: number) => (1 - k) * 0.05 * (Math.sin(p.x * 2.3 + seed) + Math.sin(p.z * 2.9 + seed * 2)) - (p.straight === 0 ? 0.05 * (1 - k) : 0);
  const Pt = (j: number, i: number): V3 => { const p = rings[j][i % N]; return [p.x, krThatchY(r, levels[j]) + wob(rings[0][i % N], levels[j] / R), p.z]; };
  const Nm = (j: number, i: number): V3 => { const p = rings[j][i % N], d = Math.min(levels[j], R * 0.97), s = (krThatchY(r, d + 0.02) - krThatchY(r, d)) / 0.02; return norm([p.nx * s, 1, p.nz * s]); };
  // smooth normals: vertices go in one by one
  const G = c.P.kit.get(STRAW.mat);
  const face = (p: V3[], n: V3[], uv: UV[], sh: number[]) => {
    const prev = G.tint;
    G.tint = STRAWS[c.ch.tint];
    const e1 = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]], e2 = [p[3][0] - p[1][0], p[3][1] - p[1][1], p[3][2] - p[1][2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], ok = cr[0] * (n[0][0] + n[2][0]) + cr[1] * (n[0][1] + n[2][1]) + cr[2] * (n[0][2] + n[2][2]) >= 0;
    for (const i of ok ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) G.vert(p[i], n[i], uv[i], sh[i]);
    G.tint = prev;
  };
  const uAt = (j: number, i: number, side: 0 | 1 | 2): number => { const p = rings[j][i % N]; return side === 1 ? p.x : side === 2 ? p.z : rings[0][i % N].u; };
  for (let i = 0; i < N; i++) {
    const p = rings[0][i], q = rings[0][(i + 1) % N], side: 0 | 1 | 2 = p.straight || q.straight || (p.nx === q.nx && p.nz === q.nz ? (p.nx ? 2 : 1) : 0);
    let v = 0;
    for (let j = 0; j + 1 < levels.length; j++) {
      const L = Math.hypot(levels[j + 1] - levels[j], krThatchY(r, levels[j + 1]) - krThatchY(r, levels[j]));
      face([Pt(j, i), Pt(j, i + 1), Pt(j + 1, i + 1), Pt(j + 1, i)], [Nm(j, i), Nm(j, i + 1), Nm(j + 1, i + 1), Nm(j + 1, i)], [[uAt(j, i, side), v], [uAt(j, i + 1, side), v], [uAt(j + 1, i + 1, side), v + L], [uAt(j + 1, i, side), v + L]], [1, 1, 1, 1]);
      v += L;
    }
    // the lip: bulging out, then curling in under the eave to the wall
    const e = (ii: number, out: number, dy: number): V3 => { const w = rings[0][ii % N], y = Pt(0, ii)[1]; return [w.x + w.nx * out, y + dy, w.z + w.nz * out]; };
    const rim = (ii: number, y: number): V3 => { const w = rings[0][ii % N]; return norm([w.nx, y, w.nz]); }, u = [uAt(0, i, side), uAt(0, i + 1, side)];
    const steps: [number, number, number, number][] = [[0, 0, 0.75, 1], [0.05, -0.08, 0.1, 0.9], [0.0, -T.lip + 0.04, -0.6, 0.62], [-0.12, -T.lip, -2, 0.45]];
    for (let k = 0; k < 3; k++) { const [o0, y0, n0, s0] = steps[k], [o1, y1, n1, s1] = steps[k + 1]; face([e(i, o1, y1), e(i + 1, o1, y1), e(i + 1, o0, y0), e(i, o0, y0)], [rim(i, n1), rim(i + 1, n1), rim(i + 1, n0), rim(i, n0)], [[u[0], y1], [u[1], y1], [u[1], y0], [u[0], y0]], [s1, s1, s0, s0]); }
    const w0 = ring(r.over + 0.1)[i], w1 = ring(r.over + 0.1)[(i + 1) % N];
    surf(c, DARK).quad(e(i, -0.12, -T.lip), e(i + 1, -0.12, -T.lip), [w1.x, r.H - 0.1, w1.z], [w0.x, r.H - 0.1, w0.z], [[0, 0], [0.8, 0], [0.8, 0.5], [0, 0.5]], [0, -1, 0], [0.7, 0.7, 0.4, 0.4]);
  }
  // the net of straw rope, then the plaited cover along the ridge
  const g = surf(c, ROPE), lift = 0.03, on = (j: number, i: number, k = lift): V3 => { const p = Pt(j, i), n = Nm(j, i); return [p[0] + n[0] * k, p[1] + n[1] * k, p[2] + n[2] * k]; };
  const strip = (p: V3, q: V3, n: V3, w: number) => { const d = norm([q[0] - p[0], q[1] - p[1], q[2] - p[2]]), s = norm([d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]]), o = (v: V3, k: number): V3 => [v[0] + s[0] * w * k, v[1] + s[1] * w * k, v[2] + s[2] * w * k]; g.quad(o(p, 1), o(q, 1), o(q, -1), o(p, -1), [[0, 0], [1, 0], [1, 0.05], [0, 0.05]], n); };
  for (let i = 0; i < N; i++) {
    for (const j of [1, 2, 3, 4]) strip(on(j, i), on(j, i + 1), Nm(j, i), 0.022);
    if (rings[0][i].straight || i % 2 === 0) { for (let j = 0; j < 5; j++) strip(on(j, i), on(j + 1, i), Nm(j, i), 0.022); const w = rings[0][i], p = on(0, i); strip([w.x + w.nx * 0.075, p[1] - 0.12, w.z + w.nz * 0.075], p, [w.nx, 0.2, w.nz], 0.022); }
  }
  const lx = HX > HZ ? HX - R : 0, lz = HX > HZ ? 0 : HZ - R, y = krThatchY(r, R), a: V3 = [cx - lx - (lx ? 0.28 : 0.2), y - 0.12, cz - lz - (lz ? 0.28 : 0)], b: V3 = [cx + lx + (lx ? 0.28 : 0.2), y - 0.12, cz + lz + (lz ? 0.28 : 0)];
  // a saddle of plaited straw, tied down at intervals
  const S = surf(c, { mat: STRAW.mat, tint: mul(STRAWS[c.ch.tint], 0.86) }), L = Math.hypot(b[0] - a[0], b[2] - a[2]), ax: V3 = lz ? [0, 0, 1] : [1, 0, 0], sd: V3 = lz ? [1, 0, 0] : [0, 0, 1], hw = Math.min(0.3, R * 0.3);
  const Q = (l: number, k: number, dy: number): V3 => [a[0] + ax[0] * l + sd[0] * k * hw, y + dy, a[2] + ax[2] * l + sd[2] * k * hw];
  for (const k of [1, -1]) {
    S.quad(Q(0, k, -0.07), Q(L, k, -0.07), Q(L - 0.14, 0, 0.1), Q(0.14, 0, 0.1), [[0, 0], [0, L], [0.32, L - 0.14], [0.32, 0.14]], [sd[0] * k, 1.5, sd[2] * k]);
    S.quad(Q(0, k, -0.14), Q(L, k, -0.14), Q(L, k, -0.07), Q(0, k, -0.07), [[0, 0], [0, L], [0.07, L], [0.07, 0]], [sd[0] * k, 0, sd[2] * k], [0.6, 0.6, 0.8, 0.8]);
    S.tri(Q(k > 0 ? L : 0, 1, -0.07), Q(k > 0 ? L : 0, -1, -0.07), Q(k > 0 ? L - 0.14 : 0.14, 0, 0.1), [[0, 0], [0, 2 * hw], [0.2, hw]], [ax[0] * k, 0.8, ax[2] * k]);
    const m = Math.max(1, Math.round(L / 0.55));
    for (let q = 0; q < m; q++) { const l = ((q + 0.5) * L) / m; strip([Q(l, k, -0.07)[0], y - 0.055, Q(l, k, -0.07)[2]], [Q(l, 0, 0)[0], y + 0.115, Q(l, 0, 0)[2]], norm([sd[0] * k * 0.5, 1, sd[2] * k * 0.5]), 0.022); }
  }
  c.roofTop = Math.max(c.roofTop, y + 0.09);
}

const mainRoof: Part = (c) => {
  const p = plan(c), centre = p.roofs.find((r) => r.what === 'centre');
  for (const r of p.roofs) {
    if (r.thatch) strawRoof(c, r);
    else tileRoof(c, r, r.what === 'main' && centre ? [centre.x0 - centre.end + 0.1, centre.x1 + centre.end - 0.1] : undefined);
    if (r.what === 'main') c.ridge = { y: r.H + r.rise + (r.thatch ? KR.thatch.crown : r.ridge), alongX: r.alongX, a0: krRidge(r)[0], a1: krRidge(r)[1], cm: r.alongX ? am2(r, 1) : am2(r, 0) };
  }
};
const shedRoof: Part = (c) => {
  const S = KR.shed, o = c.feats.has('crenellated') ? -0.24 : S.over, straw = thatch(c), y0 = c.H - o * S.pitch, y1 = c.H + (c.z1 - c.z0 + o) * S.pitch, t = straw ? 0.24 : 0.13;
  pitched(c, { form: 'shed', pitch: S.pitch, over: o, tile: straw ? STRAW : tileOf(c), under: DARK });
  const edge = surf(c, straw ? { mat: STRAW.mat, tint: mul(STRAW.tint, 0.82) } : { mat: 'cnTileGrey', tint: mul(tileOf(c).tint, 1.1) });
  box(edge, [c.x0 - o, y0 - t, c.z1 + o - 0.06], [c.x1 + o, y0 + 0.02, c.z1 + o + 0.03], { skip: { bottom: false } });
  for (const x of [c.x0 - o, c.x1 + o]) bar(edge, [x, y0 - t, c.z1 + o], [x, y1 - t, c.z0], straw ? 0.16 : 0.09, t + 0.04);
  if (straw) for (let k = 1; k < 5; k++) { const z = c.z1 + o - ((c.z1 + o - c.z0) * k) / 5, y = y0 + (c.z1 + o - z) * S.pitch; bar(surf(c, ROPE), [c.x0 - o, y + 0.0, z], [c.x1 + o, y + 0.0, z], 0.045, 0.045); }
  else ridgeLine(c, [[c.x0 - o, y1, c.z0 + 0.1], [c.x1 + o, y1, c.z0 + 0.1]], 0.2, 0.2);
};

// ---------------- walls ----------------
/** stone step under the house, out a little on every side */
function podium(c: BCtx, h: number, s: Surface, out: number): void {
  box(surf(c, s), [c.x0 - out, c.base - 0.3, c.z0 - out], [c.x1 + out, c.base + h, c.z1 + out], { v0: c.base, shadeBottom: 0.65 });
}
/** posts, a sill, a rail and a top beam on a face; at the eaves they stop short of the roof */
function frame(c: BCtx, f: Face, y0: number, yTop: number, d = 0, s = woodOf(c), step = 1.7, r = 0.075): number[] {
  const y1 = yTop > c.H - 0.01 ? c.H - 0.08 : yTop, n = Math.max(1, Math.round(f.len / step)), g = surf(c, s), ts: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = Math.max(r, Math.min(f.len - r, (i * f.len) / n));
    if (c.doorF === f && y0 < c.base + 0.6 && Math.abs(t - c.doorT) < 0.8 && i > 0 && i < n) continue;
    ts.push(t);
    fbox(g, f, t - r, t + r, y0, y1, d, d + 0.055);
  }
  fbox(g, f, 0, f.len, y1 - 0.14, y1, d, d + 0.065);
  return ts;
}
/** inner faces of the side walls of a set-back front */
function cheeks(c: BCtx): void {
  const f = c.front, W = surf(c, c.wall), y0 = c.base - 0.1, y1 = c.base + c.fh;
  for (const [t, s] of [[0.004, 1], [f.len - 0.004, -1]] as const) W.quad(fp(f, t, y0, -c.arcade), fp(f, t, y0, 0), fp(f, t, y1, 0), fp(f, t, y1, -c.arcade), [[0, y0], [c.arcade, y0], [c.arcade, y1], [0, y1]], [f.u[0] * s, 0, f.u[2] * s], [0.6, 0.75, 0.75, 0.6]);
}
/** round pillars on stone feet along the front line, leaving the way in open */
function pillars(c: BCtx, y0: number, y1: number, s: Surface, r: number, d = -0.16): void {
  const f = c.front, n = Math.max(2, Math.round(f.len / 1.75)), G = surf(c, s), F = surf(c, STONE);
  for (let i = 0; i <= n; i++) {
    const t = Math.max(0.16, Math.min(f.len - 0.16, (i * f.len) / n));
    if (c.doorF === f && i > 0 && i < n && Math.abs(t - c.doorT) < 0.72) continue;
    const p = fp(f, t, 0, d);
    box(F, [p[0] - r - 0.07, y0 - 0.06, p[2] - r - 0.07], [p[0] + r + 0.07, y0 + 0.08, p[2] + r + 0.07]);
    cylinder(G, null, p[0], p[2], y0 + 0.08, y1, r, 8);
  }
}
/** a lean-to eave over an upper storey's foot */
function midEave(c: BCtx, f: Face, y: number): void {
  const T = surf(c, thatch(c) ? STRAW : tileOf(c)), D = 0.5, h = 0.24, up = norm([-f.n[0] * D, h, -f.n[2] * D]), a = fp(f, -0.02, y - h, D), b = fp(f, f.len + 0.02, y - h, D), v0 = a[0] * up[0] + a[1] * up[1] + a[2] * up[2];
  T.quadW(a, b, fp(f, f.len + 0.02, y, 0), fp(f, -0.02, y, 0), f.u, up, 0, v0, [f.n[0] * h, D, f.n[2] * h]);
  fbox(T, f, -0.02, f.len + 0.02, y - h - 0.1, y - h, D - 0.05, D);
  surf(c, DARK).quad(fp(f, -0.02, y - h - 0.1, D), fp(f, f.len + 0.02, y - h - 0.1, D), fp(f, f.len + 0.02, y - 0.12, 0), fp(f, -0.02, y - 0.12, 0), [[0, 0], [f.len, 0], [f.len, 0.5], [0, 0.5]], [0, -1, 0], [0.6, 0.6, 0.4, 0.4]);
  if (!thatch(c)) { fbox(surf(c, ridgeOf(c)), f, -0.02, f.len + 0.02, y - 0.05, y + 0.1, 0, 0.09); for (const t of [0.03, f.len - 0.03]) bar(surf(c, ridgeOf(c)), fp(f, t, y - h, D), fp(f, t, y - 0.02, 0), 0.13, 0.11); }
}
/** lower part of a wall: rubble in mud, or grey bricks in white joints */
function apron(c: BCtx, f: Face, y1: number, d: number, brick: boolean): void {
  fbox(surf(c, brick ? { mat: 'cnBrick', tint: [0.7, 0.9, 0.98] } : RUBBLE), f, d < 0 ? 0 : -0.03, f.len + (d < 0 ? 0 : 0.03), c.base - 0.3, y1, d - 0.02, d + 0.045, { v0: c.base, shadeBottom: 0.7 });
  fbox(surf(c, LIME), f, 0, f.len, y1, y1 + 0.05, d, d + 0.05);
}

/** the red-pillared open floor on stone legs (Yeonggadae in Busan was one) */
function pavilion(c: BCtx): void {
  const straw = thatch(c), rise = c.H - c.base, y1 = c.base + (straw ? 0.5 : Math.max(0.5, Math.min(rise - 1.55, rise * 0.46))), W = c.x1 - c.x0, D = c.z1 - c.z0, wood = straw ? POST : RED;
  podium(c, 0.12, STONE, 0.06);
  const nx = Math.max(1, Math.round(W / 1.9)), nz = Math.max(1, Math.round(D / 1.9)), S = surf(c, straw ? POST : STONE), G = surf(c, wood), P = surf(c, PLANK);
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    const x = c.x0 + 0.3 + ((W - 0.6) * i) / nx, z = c.z0 + 0.3 + ((D - 0.6) * j) / nz;
    box(S, [x - 0.17, c.base + 0.1, z - 0.17], [x + 0.17, y1, z + 0.17], { v0: c.base, shadeBottom: 0.7 });
    if (i > 0 && i < nx && j > 0 && j < nz) continue; // the floor is clear inside
    cylinder(G, null, x, z, y1 + 0.1, c.H - 0.05, 0.12, 8);
  }
  box(P, [c.x0 + 0.02, y1, c.z0 + 0.02], [c.x1 - 0.02, y1 + 0.12, c.z1 - 0.02], { skip: { bottom: false }, shadeBottom: 0.6 });
  const O = facesOf(c.x0 + 0.02, c.z0 + 0.02, c.x1 - 0.02, c.z1 - 0.02), I = facesOf(c.x0 + 0.3, c.z0 + 0.3, c.x1 - 0.3, c.z1 - 0.3), t0 = O[c.doorF.side].len / 2 === c.doorF.len / 2 ? c.doorT : c.doorT - 0.02;
  for (const f of Object.values(O)) {
    // railing, open at the steps
    fbox(G, f, 0, f.len, y1 - 0.12, y1 + 0.02, -0.1, 0.03);
    const runs: [number, number][] = f.side === c.doorF.side ? [[0.02, t0 - 0.55], [t0 + 0.55, f.len - 0.02]] : [[0.02, f.len - 0.02]];
    for (const [a, b] of runs) if (b - a > 0.2) {
      const n = Math.max(1, Math.round((b - a) / 0.42));
      for (let i = 0; i <= n; i++) { const t = a + 0.03 + ((b - a - 0.06) * i) / n; fbox(G, f, t - 0.03, t + 0.03, y1 + 0.1, y1 + 0.5, -0.09, -0.03); }
      fbox(surf(c, straw ? POST : GREEN), f, a, b, y1 + 0.14, y1 + 0.27, -0.075, -0.045);
      fbox(G, f, a - 0.02, b + 0.02, y1 + 0.48, y1 + 0.56, -0.1, 0);
    }
  }
  for (const f of Object.values(I)) {
    fbox(G, f, -0.12, f.len + 0.12, c.H - 0.24, c.H - 0.04, -0.1, 0.1);
    if (straw) continue;
    fbox(G, f, 0, f.len, c.H - 0.86, c.H - 0.4, -0.06, 0.06);
    dancheong(c, f, 0, f.len, c.H - 0.85, 0.075);
    dancheong(c, { ...f, a: fp(f, f.len, 0, 0), u: [-f.u[0], 0, -f.u[2]], n: [-f.n[0], 0, -f.n[2]] }, 0, f.len, c.H - 0.85, 0.075);
  }
  // ceiling under the roof, dark
  surf(c, straw ? DARK : GREEN).quad([c.x0, c.H - 0.05, c.z1], [c.x1, c.H - 0.05, c.z1], [c.x1, c.H - 0.05, c.z0], [c.x0, c.H - 0.05, c.z0], [[0, 0], [W, 0], [W, D], [0, D]], [0, -1, 0], [0.5, 0.5, 0.5, 0.5]);
  // a steep flight of steps
  const f = c.doorF, n = Math.max(2, Math.round((y1 - c.base) / 0.24));
  for (let i = 0; i < n; i++) { const y = c.base + ((y1 - c.base + 0.1) * (i + 1)) / (n + 0.3), d = 0.36 - (0.36 * i) / n; fbox(surf(c, straw ? PLANK : STONE), f, c.doorT - 0.48, c.doorT + 0.48, i ? y - 0.13 : c.base - 0.1, y, -0.16, d, { skip: { bottom: false } }); }
  for (const s of [-1, 1]) fbox(surf(c, straw ? POST : STONE), f, c.doorT + s * 0.52 - 0.05, c.doorT + s * 0.52 + 0.05, c.base - 0.1, y1 + 0.02, -0.1, 0.12);
  if (c.feats.has('belltower')) {
    const B: Surface = { mat: 'wood', tint: [0.2, 0.36, 0.29] }, x = (c.x0 + c.x1) / 2, z = (c.z0 + c.z1) / 2, g = surf(c, B), h = Math.min(1.25, c.H - 0.5 - y1);
    cylinder(g, g, x, z, c.H - 0.4 - h, c.H - 0.4 - h * 0.25, h * 0.34, 10);
    dome(g, x, z, c.H - 0.4 - h * 0.25, h * 0.34, 0, 10, 3);
    box(c.K('iron'), [x - 0.04, c.H - 0.45 - h * 0.1, z - 0.04], [x + 0.04, c.H - 0.06, z + 0.04]);
  }
}

/** fortress gate: a base of squared stone, one arch through it, a low parapet, the gatehouse in the middle */
function gatehouse(c: BCtx): void {
  const S = surf(c, STONE), top = c.H, rise = top - c.base, hw = Math.min(1.05, c.front.len * 0.24);
  const arches = new Map<Face, number>([[c.front, doorOn(c, c.front)], [c.doorF, c.doorT]]);
  for (const f of Object.values(c.F)) {
    const tc = arches.get(f);
    if (tc === undefined) { fquad(S, f, 0, f.len, c.base - 0.3, top, 0, c.base, 0.72, 1); continue; }
    const spring = c.base + Math.max(0.9, Math.min(1.7, rise - hw - 0.35)), depth = Math.min(1, (f.side === 'south' || f.side === 'north' ? c.z1 - c.z0 : c.x1 - c.x0) * 0.3);
    fquad(S, f, 0, tc - hw, c.base - 0.3, spring, 0, c.base, 0.72, 0.95);
    fquad(S, f, tc + hw, f.len, c.base - 0.3, spring, 0, c.base, 0.72, 0.95);
    fquad(S, f, 0, tc - hw - 0.3, spring, top, 0, c.base, 0.95, 1);
    fquad(S, f, tc + hw + 0.3, f.len, spring, top, 0, c.base, 0.95, 1);
    archBay(S, S, f, tc, hw, hw + 0.3, spring, top, -depth, 0, 'round', c.base);
    // ring of long stones round the arch
    const pts = archPoints('round', hw), pale = surf(c, { mat: 'granite', tint: [0.98, 0.97, 0.92] });
    for (const s of [1, -1]) for (let i = 0; i + 1 < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1], k = (hw + 0.24) / hw; pale.quad(fp(f, tc + s * ax, spring + ay, 0.02), fp(f, tc + s * bx, spring + by, 0.02), fp(f, tc + s * bx * k, spring + by * k, 0.02), fp(f, tc + s * ax * k, spring + ay * k, 0.02), [[0, i * 0.3], [0, i * 0.3 + 0.28], [0.24, i * 0.3 + 0.28], [0.24, i * 0.3]], f.n); }
    // the passage and its iron-bound leaves standing open against darkness
    const D = surf(c, STONE);
    for (const s of [-1, 1]) D.quad(fp(f, tc + s * hw, c.base - 0.1, 0), fp(f, tc + s * hw, c.base - 0.1, -depth), fp(f, tc + s * hw, spring, -depth), fp(f, tc + s * hw, spring, 0), [[0, 0], [depth, 0], [depth, 2], [0, 2]], [-f.u[0] * s, 0, -f.u[2] * s], [0.6, 0.4, 0.4, 0.7]);
    fquad(surf(c, { mat: 'wood', tint: [0.13, 0.09, 0.07] }), f, tc - hw - 0.02, tc + hw + 0.02, c.base - 0.1, spring + hw + 0.02, -depth, c.base, 0.7, 0.5);
    const w = asz('kr.plank').w, sc = Math.min(w, 2 * hw);
    patch(c.K('open'), f, tc - sc / 2, tc + sc / 2, c.base, c.base + asz('kr.plank').h, -depth + 0.03, 'kr.plank', ((w - sc) * 16) / 2);
  }
  // rows of big stones a little proud at the foot, the deck, the parapet
  for (const f of Object.values(c.F)) {
    const tc = arches.get(f), runs: [number, number][] = tc === undefined ? [[-0.12, f.len + 0.12]] : [[-0.12, tc - hw - 0.02], [tc + hw + 0.02, f.len + 0.12]];
    for (const [a, b] of runs) fbox(S, f, a, b, c.base - 0.3, c.base + 0.42, 0, 0.12, { v0: c.base, shadeBottom: 0.7 });
    fbox(surf(c, { mat: 'granite', tint: [0.96, 0.95, 0.9] }), f, -0.05, f.len + 0.05, top - 0.14, top, 0, 0.06);
    const m = Math.max(1, Math.round(f.len / 1.1));
    for (let i = 0; i < m; i++) { const a = (i * f.len) / m + 0.04, b = ((i + 1) * f.len) / m - 0.04; fbox(surf(c, LIME), f, a, b, top, top + 0.36, -0.2, 0.02); fbox(surf(c, TILE), f, a - 0.03, b + 0.03, top + 0.36, top + 0.46, -0.25, 0.07, { skip: { bottom: false } }); fbox(c.K('iron'), f, (a + b) / 2 - 0.06, (a + b) / 2 + 0.06, top + 0.1, top + 0.24, 0.0, 0.025); }
  }
  surf(c, { mat: 'granite', tint: [0.7, 0.69, 0.65] }).quadW([c.x0, top, c.z1], [c.x1, top, c.z1], [c.x1, top, c.z0], [c.x0, top, c.z0], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0], [0.85, 0.85, 0.85, 0.85]);
  const r = plan(c).roofs[0], F = facesOf(r.x0, r.z0, r.x1, r.z1), R = surf(c, RED);
  for (const f of Object.values(F)) {
    const n = Math.max(1, Math.round(f.len / 1.3));
    for (let i = 0; i < n; i++) { const p = fp(f, 0.08 + ((f.len - 0.16) * i) / n, 0, -0.08); cylinder(R, null, p[0], p[2], top, r.H, 0.1, 8); }
    fbox(surf(c, { mat: 'wood', tint: [0.3, 0.09, 0.06] }), f, 0, f.len, top, top + 0.45, -0.12, -0.05);
    fbox(R, f, -0.05, f.len + 0.05, top + 0.42, top + 0.5, -0.14, 0.0);
    dancheong(c, f, 0, f.len, r.H - 0.52, 0.02);
    fbox(R, f, 0, f.len, r.H - 0.54, r.H + 0.02, -0.1, 0.005);
    // the room behind the pillars, dark
    fquad(surf(c, DARK), f, 0.1, f.len - 0.1, top + 0.4, r.H, -0.45, c.base, 0.5, 0.4);
  }
  // board with the gate's name (no lettering)
  const f = F.south;
  fbox(surf(c, OCHRE), f, f.len / 2 - 0.42, f.len / 2 + 0.42, r.H - 0.62, r.H - 0.22, 0.02, 0.1);
  fbox(surf(c, DARK), f, f.len / 2 - 0.36, f.len / 2 + 0.36, r.H - 0.56, r.H - 0.28, 0.1, 0.115);
}

const own = (part: Part, jp: Part): Part => (c) => (krJapanese(c.b) ? jp(c) : part(c));
const J = japanese.parts;
/** what a kind implies in the Japanese kit, except the sign (a port may have switched that off) */
const jpFeats = (c: BCtx) => { for (const f of J.kindFeatures[c.b.kind] ?? []) if (f !== 'sign') c.feats.add(f); };

const shell: Part = (c) => {
  const k = planOf(c), D = c.z1 - c.z0, straw = thatch(c), pod = podOf(c);
  if (k === 'yard') return shipyardShed(c, DARK, POST);
  if (k === 'pavilion') return pavilion(c);
  if (k === 'gate') return gatehouse(c);
  if (k === 'hall') c.arcade = D >= 3 ? 0.75 : 0.45;
  else if (c.feats.has('arcade') && k === 'home') c.arcade = D >= 3 ? 0.9 : 0.5;
  walls(c, c.H);
  if (c.arcade > 0) cheeks(c);
  const f0 = c.front;
  podium(c, pod, straw ? RUBBLE : STONE, k === 'hall' ? 0.2 : 0.1);
  if (c.arcade > 0) fbox(surf(c, k === 'hall' ? STONE : PLANK), f0, 0, f0.len, c.base - 0.1, c.base + pod + 0.005, -c.arcade, 0.02, { v0: c.base });
  const low = c.base + pod + Math.min(0.75, c.fh * 0.34);
  for (const f of front3(c)) {
    const d = f === f0 ? -c.arcade : 0;
    if (k === 'store') apron(c, f, c.base + Math.min(1.1, c.fh * 0.48), d, c.b.wall === 'brick');
    else if ((c.b.wall === 'stone' || c.b.wall === 'brick' || c.feats.has('crenellated')) && (f !== f0 || k === 'hall')) apron(c, f, low, d, c.b.wall === 'brick');
    else if (c.b.wall === 'stone' || c.feats.has('crenellated')) apron(c, f, c.base + pod + 0.36, d, false);
    if (f === f0 && c.arcade > 0) { if (c.floors > 1) frame(c, f, c.base + c.fh, c.H); }
    else frame(c, f, c.base + pod, c.H);
    if (f !== f0 || c.arcade === 0) fbox(surf(c, woodOf(c)), f, 0, f.len, c.base + pod, c.base + pod + 0.1, 0, 0.06);
    if (f !== f0) fbox(surf(c, woodOf(c)), f, 0, f.len, c.base + pod + 0.9, c.base + pod + 0.98, 0, 0.055);
    for (let i = 1; i < c.floors; i++) if (f === f0 || free(c, f)) midEave(c, f, c.base + i * c.fh + 0.08);
  }
  if (k === 'hall') {
    const y = Math.max(c.base + pod + 1.3, c.base + c.fh - 1.16), w = woodOf(c);
    pillars(c, c.base + pod, c.base + c.fh - 0.04, w, 0.125);
    fbox(surf(c, w), f0, 0, f0.len, y, y + 0.47, -0.24, -0.08);
    dancheong(c, f0, 0, f0.len, y + 0.015, -0.065);
    // brackets between the beam and the eave
    for (let t = 0.44; t < f0.len; t += 0.88) fbox(surf(c, GREEN), f0, t - 0.1, t + 0.1, y + 0.47, c.base + c.fh - 0.02, -0.26, 0.04);
    for (const f of [c.F.east, c.F.west]) if (free(c, f)) dancheong(c, f, 0, f.len, c.H - 0.62, 0.07);
  } else if (c.arcade > 0) {
    pillars(c, c.base + pod, c.base + c.fh - 0.04, POST, 0.09, -0.11);
    fbox(surf(c, POST), f0, 0, f0.len, c.base + c.fh - 0.3, c.base + c.fh - 0.06, -0.2, -0.02);
  }
  const mid = krCentre(c.b);
  if (mid) {
    // the taller middle hall rises through the roof
    const cx = (c.x0 + c.x1) / 2, y1 = c.H + KR.centre, F = facesOf(cx - mid, c.z0, cx + mid, c.z1);
    for (const f of Object.values(F)) {
      fquad(surf(c, c.wall), f, 0, f.len, c.H - 0.1, y1, 0, c.base, 0.9, 1);
      const n = Math.max(1, Math.round(f.len / 1.6));
      for (let i = 0; i <= n; i++) { const t = Math.max(0.1, Math.min(f.len - 0.1, (i * f.len) / n)); fbox(surf(c, RED), f, t - 0.1, t + 0.1, c.H - 0.1, y1 - 0.02, 0, 0.07); }
    }
    dancheong(c, F.south, 0, F.south.len, c.H - 0.24, 0.085);
    fbox(surf(c, RED), F.south, 0, F.south.len, c.H - 0.28, c.H + 0.22, 0, 0.075);
  }
};

// ---------------- openings ----------------
/** paper windows, their sills on the ledge, evenly along a run */
function paperRow(c: BCtx, f: Face, t0: number, t1: number, y: number, d: number, step: number): void {
  if (t1 - t0 < 1.05) return;
  for (const t of bays(t1 - t0, step, 0.04)) windowAt(c, f, t0 + t, y, { id: 'kr.win', lit: litter(c), frame: woodOf(c), pad: 0.06, d });
}
/** the two runs of the front beside the way in */
function runsOf(c: BCtx, half: number, edge = 0.1): [number, number][] {
  const f = c.front;
  return c.doorF === f ? [[edge, c.doorT - half], [c.doorT + half, f.len - edge]] : [[edge, f.len - edge]];
}
function door(c: BCtx, id: string, d: number, lit: boolean): void {
  const f = c.doorF, t = c.doorT, y = c.base + (planOf(c) === 'store' ? 0.16 : podOf(c)), { w, h } = asz(id);
  fbox(surf(c, woodOf(c)), f, t - w / 2 - 0.08, t + w / 2 + 0.08, y - 0.02, y + h + 0.08, d - 0.02, d + 0.075);
  adecal(c.K(lit ? 'openLit' : 'open'), fp(f, t, y + h / 2, d + 0.06), f.n, id);
  // stepping stones, up to the sill
  const out = planOf(c) === 'hall' ? 0.2 : 0.1, S = surf(c, STONE), n = planOf(c) === 'hall' ? 2 : 1;
  for (let i = 0; i < n; i++) fbox(S, f, t - 0.62 - 0.1 * (n - i), t + 0.62 + 0.1 * (n - i), c.base - 0.1, c.base + ((y - c.base) * (i + 1)) / (n + 1), 0, out + 0.3 - i * 0.16, { v0: c.base });
}
/** goods on show: 0 cloth, 1 lacquer and china, 2 copper and blades, 3 rice; from the name, else the variant */
const GOODS: [string, number][] = [['布', 0], ['棉', 0], ['丝', 0], ['绸', 0], ['瓷', 1], ['漆', 1], ['药', 1], ['参', 1], ['铜', 2], ['刀', 2], ['铁', 2], ['米', 3], ['粮', 3], ['茶', 3], ['鱼', 3]];
const goodsOf = (c: BCtx) => GOODS.find(([w]) => c.b.name?.includes(w))?.[1] ?? c.ch.tint;

const openings: Part = (c) => {
  const k = planOf(c), f0 = c.front, d0 = -c.arcade, y0 = c.base + podOf(c), b = c.b, south = c.doorF === f0;
  if (k === 'yard' || k === 'pavilion' || k === 'gate') return;
  if (k === 'store') {
    door(c, 'kr.plank', 0.045, false);
    for (const f of front3(c)) if (f === f0 || free(c, f)) for (let i = 0; i < c.floors; i++) for (const t of bays(f.len, 2.1, 0.2)) {
      if (i > 0) { windowAt(c, f, t, c.base + i * c.fh + 0.92, { id: 'jp.barred', lit: litter(c), frame: POST, pad: 0.06 }); continue; }
      const y = c.base + i * c.fh + Math.min(1.1, c.fh * 0.48) + 0.12;
      if (!(f === c.doorF && i === 0 && Math.abs(t - c.doorT) < 1.35) && y < c.H - 0.4) patch(c.K(litter(c) ? 'openLit' : 'open'), f, t - 0.45, t + 0.45, y, y + 0.5, 0.03, 'jp.barred');
    }
    return;
  }
  const hall = k === 'hall', shop = b.kind === 'shop' || b.kind === 'market', half = asz('kr.door').w / 2 + 0.12;
  door(c, hall && south ? 'kr.door' : b.kind === 'bank' ? 'kr.plank' : 'kr.door', south ? d0 : 0, b.litWindows && b.kind !== 'bank');
  for (const [t0, t1] of runsOf(c, half)) {
    if (t1 - t0 < 0.5) continue;
    if (hall) {
      // folding lattice leaves from pillar to pillar
      const { w, h } = asz('kr.hall'), n = Math.max(1, Math.floor((t1 - t0) / (w + 0.06))), s = (t1 - t0) / n;
      for (let i = 0; i < n; i++) { const t = t0 + (i + 0.5) * s, q = Math.min(w, s); patch(c.K(b.litWindows ? 'openLit' : 'open'), f0, t - q / 2, t + q / 2, y0 + 0.03, y0 + 0.03 + h, d0 + 0.03, 'kr.hall'); }
      fbox(surf(c, RED), f0, t0 - 0.05, t1 + 0.05, y0 + h + 0.03, y0 + h + 0.13, d0, d0 + 0.07);
      continue;
    }
    if (shop) {
      // the room stands open: shelves of goods, a plank counter in front with more on a straw mat
      const id = `jp.shop${goodsOf(c)}`, { w, h } = asz(id), n = Math.max(1, Math.ceil((t1 - t0) / w - 0.2)), s = Math.min(w, (t1 - t0) / n), y = y0 + 0.12;
      for (let i = 0; i < n; i++) { const t = t0 + ((i + 0.5) * (t1 - t0)) / n; patch(c.K(b.litWindows ? 'openLit' : 'open'), f0, t - s / 2, t + s / 2, y, y + Math.min(h, c.fh - podOf(c) - 0.2), d0 + 0.03, id, ((w - s) * 16) / 2); }
      const o = d0 < 0 ? d0 + 0.62 : 0.5, i0 = d0 + 0.06;
      if (t1 - t0 > 0.9) {
        fbox(surf(c, PLANK), f0, t0 + 0.05, t1 - 0.05, y0 + 0.24, y0 + 0.32, i0, o, { skip: { bottom: false } });
        for (const t of [t0 + 0.14, t1 - 0.14]) fbox(surf(c, POST), f0, t - 0.05, t + 0.05, c.base, y0 + 0.24, o - 0.14, o - 0.04);
        const M = surf(c, MAT), a = fp(f0, t0 + 0.1, y0 + 0.335, o - 0.03), e = fp(f0, t1 - 0.1, y0 + 0.335, o - 0.03);
        M.quadW(a, e, fp(f0, t1 - 0.1, y0 + 0.335, i0), fp(f0, t0 + 0.1, y0 + 0.335, i0), f0.u, f0.n, 0, 0, [0, 1, 0]);
        const g = goodsOf(c) === 1 ? 'cn.goods' : 'jp.goods', gw = asz(g).w, m = Math.max(1, Math.floor((t1 - t0 - 0.2) / (gw + 0.1)));
        const r = ATLAS[g], u0 = r.x / ATLAS_W, u1 = (r.x + r.w) / ATLAS_W, v0 = 1 - (r.y + r.h) / ATLAS_H, v1 = 1 - r.y / ATLAS_H;
        if (t1 - t0 > gw + 0.2) for (let i = 0; i < m; i++) { const t = t0 + ((i + 0.5) * (t1 - t0)) / m; c.K('open').quad(fp(f0, t - gw / 2, y0 + 0.35, o - 0.06), fp(f0, t + gw / 2, y0 + 0.35, o - 0.06), fp(f0, t + gw / 2, y0 + 0.62, i0 + 0.05), fp(f0, t - gw / 2, y0 + 0.62, i0 + 0.05), [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], [0, 1, 0]); }
      }
      continue;
    }
    if (b.kind === 'bank') { for (const t of bays(t1 - t0, 1.5, 0.05)) patch(c.K(litter(c) ? 'openLit' : 'open'), f0, t0 + t - 0.55, t0 + t + 0.55, y0 + 0.5, y0 + 1.3, d0 + 0.03, 'jp.barred'); continue; }
    // the ledge under the eaves, and paper windows above it
    const w = 0.42;
    if (c.arcade === 0) {
      fbox(surf(c, PLANK), f0, t0 - 0.02, t1 + 0.04, y0 + 0.2, y0 + 0.28, 0, w, { skip: { bottom: false }, v0: 0 });
      fbox(surf(c, POST), f0, t0 - 0.02, t1 + 0.04, y0 + 0.13, y0 + 0.2, w - 0.09, w - 0.02);
      const n = Math.max(1, Math.round((t1 - t0) / 1.5));
      for (let i = 0; i <= n; i++) { const t = t0 + 0.06 + ((t1 - t0 - 0.08) * i) / n; fbox(surf(c, POST), f0, t - 0.045, t + 0.045, c.base, y0 + 0.2, w - 0.1, w - 0.01); }
    }
    paperRow(c, f0, t0, t1, y0 + 0.92, d0 + 0.005, 1.5);
  }
  for (const f of front3(c)) for (let i = 0; i < c.floors; i++) {
    if (f === f0 ? i === 0 : !free(c, f)) continue;
    const y = c.base + i * c.fh + (i ? 1.0 : podOf(c) + 1.36);
    if (y + 0.55 > c.H) continue;
    for (const t of bays(f.len, 2.2, 0.15)) if (!(f === c.doorF && i === 0 && Math.abs(t - c.doorT) < 1.3)) windowAt(c, f, t, y, { id: 'kr.win', lit: litter(c), frame: woodOf(c), pad: 0.05 });
  }
};

// ---------------- features ----------------
/** boards are hung only where the name says what is sold; borrowed from the chinese and japanese kits */
const SIGNS: [string, string][] = [['茶', 'cn.sign.tea'], ['米', 'cn.sign.rice'], ['粮', 'cn.sign.rice'], ['布', 'cn.sign.cloth'], ['棉', 'cn.sign.cotton'], ['瓷', 'cn.sign.porc'], ['药', 'cn.sign.drug'], ['当', 'cn.sign.pawn'], ['船', 'cn.sign.ship'], ['漆', 'jp.sign.lacquer'], ['铜', 'jp.sign.copper'], ['刀', 'jp.sign.sword'], ['丝', 'jp.sign.silk']];
/** a lantern on a hook at p; it hangs still, because animated geometry does not follow the evening light */
function hang(P: PortCtx, p: V3, id: 'kr.deung' | 'kr.sul'): void {
  const { w, h } = asz(id);
  box(P.K('iron'), [p[0] - 0.012, p[1] - 0.1, p[2] - 0.012], [p[0] + 0.012, p[1], p[2] + 0.012]);
  // four sides: a square one, or a flat one that shows its character both ways
  const dz = id === 'kr.sul' ? 0.17 : w / 2, F = facesOf(p[0] - w / 2, p[2] - dz, p[0] + w / 2, p[2] + dz), y = p[1] - 0.08;
  for (const f of Object.values(F)) patch(P.K('openLit'), f, 0, f.len, y - h, y, 0, id);
  if (id === 'kr.sul') box(P.K('wood', [0.3, 0.2, 0.13]), [p[0] - w / 2 - 0.03, y - 0.06, p[2] - dz - 0.03], [p[0] + w / 2 + 0.03, y + 0.02, p[2] + dz + 0.03], { skip: { bottom: false } });
}
/** hook height of anything hung from the front eave, low enough to be seen under it */
const hookY = (c: BCtx) => c.base + c.fh - (c.arcade > 0 ? 0.42 : thatch(c) ? 0.18 : 0.34);
const hookD = (c: BCtx) => (planOf(c) === 'hall' ? 0.3 : 0.4);

const features: StyleParts['features'] = {
  arcade: () => {}, // a set-back front behind posts, built by the shell
  belltower: () => {}, // a bell in the pavilion, or a pagoda (tower)
  crenellated: () => {}, // rubble foot, built by the shell; the fortress gate
  chimney: (c) => {
    const q = plan(c).chimney;
    if (!q) return;
    const M = surf(c, { mat: 'daub', tint: MUD[c.ch.tint] }), r = 0.17;
    box(M, [q.x - r, q.y - KR.chimney - 0.6, q.z - r], [q.x + r, q.y - 0.05, q.z + r], { v0: 0 });
    box(surf(c, OLD), [q.x - r - 0.05, q.y - 0.09, q.z - r - 0.05], [q.x + r + 0.05, q.y, q.z + r + 0.05], { skip: { bottom: false } });
    c.P.kit.emit({ at: [q.x, q.y + 0.2, q.z], kind: 'smoke', rate: 3 });
  },
  balcony: (c) => {
    const k = planOf(c);
    if (c.floors < 2 || (k !== 'home' && k !== 'hall')) return;
    const f = c.front, y = c.base + c.fh + 0.1, d = 0.46, g = surf(c, woodOf(c));
    fbox(surf(c, PLANK), f, 0.04, f.len - 0.04, y - 0.06, y + 0.02, 0, d, { skip: { bottom: false } });
    for (const q of [0.28, 0.58]) fbox(g, f, 0.02, f.len - 0.02, y + q, y + q + 0.07, d - 0.06, d);
    const n = Math.max(2, Math.round(f.len / 0.55));
    for (let i = 0; i <= n; i++) { const t = 0.06 + (i * (f.len - 0.12)) / n; fbox(g, f, t - 0.035, t + 0.035, y, y + 0.62, d - 0.06, d); }
  },
  sign: (c) => {
    const id = SIGNS.find(([w]) => c.b.name?.includes(w))?.[1];
    if (!id || planOf(c) === 'pavilion' || planOf(c) === 'gate') return;
    const f = c.front, { w, h } = asz(id), t = doorOn(c, f) + (doorOn(c, f) + 1.35 + w / 2 < f.len ? 1.35 : -1.35), y = hookY(c), d = hookD(c) + 0.06;
    fbox(surf(c, POST), f, t - w / 2 - 0.06, t + w / 2 + 0.06, y, y + 0.06, d - 0.04, d + 0.03);
    for (const s of [-1, 1]) fbox(surf(c, POST), f, t + s * (w / 2) - 0.025, t + s * (w / 2) + 0.025, y + 0.05, c.base + c.fh - 0.05, d - 0.03, d + 0.02);
    c.P.kit.animated({ kind: 'sway', pivot: fp(f, t, y, d), axis: norm([f.u[0] * 0.8 + f.n[0] * 0.5, 0, f.u[2] * 0.8 + f.n[2] * 0.5]), amplitude: SIGN_SWAY * 0.5, frequency: 0.3, followsWind: true }, () => adecal(c.K('ornament'), fp(f, t, y - h / 2, d), f.n, id, false, 0));
  },
};

// ---------------- kinds ----------------
/** brown glazed jars against a face */
function onggi(c: BCtx, f: Face, ts: number[], k0 = 1): void {
  for (const [i, t] of ts.entries()) {
    const p = fp(f, t, 0, 0.3), y = c.P.elev(Math.floor(p[0] + f.n[0] * 0.2), Math.floor(p[2] + f.n[2] * 0.2)), s = k0 * (i % 3 === 1 ? 0.72 : 1), G = c.K('adobe', mul(JAR, i % 2 ? 1.18 : 1));
    for (const [y0, y1, r] of [[0, 0.1, 0.16], [0.1, 0.24, 0.22], [0.24, 0.44, 0.245], [0.44, 0.54, 0.2]]) cylinder(G, G, p[0], p[2], y + y0 * s, y + y1 * s, r * s, 10);
    const lid = c.K('adobe', mul(JAR, 0.72));
    cylinder(lid, lid, p[0], p[2], y + 0.54 * s, y + 0.59 * s, 0.215 * s, 10);
    cylinder(lid, lid, p[0], p[2], y + 0.59 * s, y + 0.64 * s, 0.07 * s, 6);
  }
}
/** a low wooden platform with a straw mat to sit on */
function platform(c: BCtx, t0: number, t1: number): void {
  const f = c.front, y = c.base + 0.36, d0 = 0.1, d1 = 0.78;
  for (const t of [t0 + 0.08, t1 - 0.08]) for (const d of [d0 + 0.08, d1 - 0.08]) fbox(surf(c, POST), f, t - 0.05, t + 0.05, c.base - 0.05, y - 0.06, d - 0.05, d + 0.05);
  fbox(surf(c, PLANK), f, t0, t1, y - 0.08, y, d0, d1, { skip: { bottom: false } });
  surf(c, MAT).quadW(fp(f, t0 + 0.07, y + 0.015, d1 - 0.07), fp(f, t1 - 0.07, y + 0.015, d1 - 0.07), fp(f, t1 - 0.07, y + 0.015, d0), fp(f, t0 + 0.07, y + 0.015, d0), f.u, f.n, 0, 0, [0, 1, 0]);
}
const lanterns = (c: BCtx, id: 'kr.deung' | 'kr.sul', gap: number, sides = [-1, 1]) => { const f = c.front, m = doorOn(c, f); for (const s of sides) if (m + s * gap > 0.25 && m + s * gap < f.len - 0.25) hang(c.P, fp(f, m + s * gap, hookY(c), hookD(c)), id); };
/** a dark board in an ochre frame over the way in (no lettering) */
function plaque(c: BCtx, y: number, d: number): void {
  const f = c.front, t = doorOn(c, f);
  fbox(surf(c, OCHRE), f, t - 0.5, t + 0.5, y, y + 0.42, d, d + 0.09);
  fbox(surf(c, DARK), f, t - 0.43, t + 0.43, y + 0.06, y + 0.36, d + 0.09, d + 0.105);
}
const freeRun = (c: BCtx) => { const r = runsOf(c, 0.95, 0.15).filter(([a, b]) => b - a > 1); return r[r.length - 1]; };
const kinds: StyleParts['kinds'] = {
  house: (c) => { if (planOf(c) === 'home' && c.ch.accent % 2 === 0) onggi(c, c.front, [c.front.len - 0.25, c.front.len - 0.7].slice(0, c.front.len > 4 ? 2 : 1), 0.95); },
  shop: () => {},
  market: (c) => lanterns(c, 'kr.deung', 1.3),
  bank: (c) => { lanterns(c, 'kr.deung', 1.2, [1]); },
  tavern: (c) => {
    const r = freeRun(c), f = c.front;
    if (r && c.arcade === 0) { platform(c, r[1] - Math.min(2.2, r[1] - r[0]), r[1]); }
    onggi(c, f, [0.28, 0.75], 1);
    // the wine lamp on a pole, over the eave line so it is seen from the street
    const t = c.doorF === f ? Math.max(0.6, c.doorT - 1.5) : 0.6, y = c.base + 2.25, p = fp(f, t, 0, 0.62), G = surf(c, POST);
    box(G, [p[0] - 0.045, c.base - 0.05, p[2] - 0.045], [p[0] + 0.045, y + 0.15, p[2] + 0.045]);
    bar(G, [p[0], y, p[2]], [p[0] + f.u[0] * 0.05, y, p[2] + 0.5], 0.06, 0.06);
    hang(c.P, [p[0], y, p[2] + 0.42], 'kr.sul');
  },
  inn: (c) => { lanterns(c, 'kr.deung', 1.05); onggi(c, c.front, [c.front.len - 0.3], 1); },
  guild: (c) => { lanterns(c, 'kr.deung', 1.25); if (planOf(c) === 'hall') plaque(c, c.base + c.fh - 1.4, -0.06); },
  palace: (c) => { lanterns(c, 'kr.deung', 1.25); plaque(c, krCentre(c.b) ? c.H - 0.24 : c.base + c.fh - 1.4, krCentre(c.b) ? 0.09 : -0.06); },
  harbor: (c) => {
    lanterns(c, 'kr.deung', 1.25);
    const r = c.ridge, x = r?.alongX ? c.x0 + (c.x1 - c.x0) * 0.7 : (c.x0 + c.x1) / 2;
    flagpole(c, x, r?.alongX ? r.cm : c.z1 - 1, (r ? r.y : c.H) - 0.1, 2.6, c.P.port.flag, POST);
  },
  warehouse: (c) => crates(c, c.front, c.front.len >= 5 ? [c.front.len - 0.5] : [], 1),
  shipyard: (c) => timberStack(c, c.F.east, c.F.east.len / 2),
  temple: (c) => { plaque(c, c.base + c.fh - 1.4, -0.06); lanterns(c, 'kr.deung', 1.25); },
  landmark: () => {},
};

// ---------------- towers ----------------
/** a watch-tower: rubble, then a red-pillared room; its roof ends where heights.ts puts a battlement crown (1.0 over the walls) */
function watchTower(c: BCtx): void {
  const W = c.x1 - c.x0, D = c.z1 - c.z0, half = Math.min(W, D) / 2, Y = c.H + 0.98, Hw = Y - half * KR.pitch - 0.26, y1 = Hw - 1.5, G = surf(c, RED);
  walls(c, y1, undefined);
  for (const f of Object.values(c.F)) { fquad(surf(c, RUBBLE), f, 0, f.len, c.base - 0.3, y1, 0.02, c.base, 0.7, 1); fbox(surf(c, STONE), f, -0.08, f.len + 0.08, y1 - 0.14, y1 + 0.02, 0, 0.1); fbox(surf(c, STONE), f, -0.1, f.len + 0.1, c.base - 0.3, c.base + 0.4, 0, 0.12, { v0: c.base }); }
  box(surf(c, DARK), [c.x0 + 0.35, y1, c.z0 + 0.35], [c.x1 - 0.35, Hw, c.z1 - 0.35]);
  box(surf(c, PLANK), [c.x0, y1 - 0.02, c.z0], [c.x1, y1 + 0.02, c.z1]);
  for (const f of Object.values(c.F)) {
    const n = Math.max(1, Math.round(f.len / 1.5));
    for (let i = 0; i < n; i++) { const p = fp(f, 0.12 + ((f.len - 0.24) * i) / n, 0, -0.12); cylinder(G, null, p[0], p[2], y1, Hw, 0.1, 8); }
    fbox(G, f, 0, f.len, y1 + 0.02, y1 + 0.5, -0.12, -0.06);
    dancheong(c, f, 0, f.len, Hw - 0.5, 0.0);
    fbox(G, f, 0, f.len, Hw - 0.52, Hw, -0.12, -0.01);
    for (let k = 1; k < c.floors - 1; k++) for (const t of bays(f.len, 1.8, 0.2)) if (f.side !== 'north' && c.base + k * c.fh + 1 < y1) patch(c.K(litter(c) ? 'openLit' : 'open'), f, t - 0.2, t + 0.2, c.base + k * c.fh + 0.5, c.base + k * c.fh + 1, 0.04, 'jp.barred');
  }
  door(c, 'kr.plank', 0.06, false);
  tileRoof(c, { x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z1, H: Hw, half, rise: half * KR.pitch, over: 0.45, end: 0.3, lift: 0.25, sway: 0.05, ridge: 0.26, form: W === D ? 'pyramid' : 'hip', alongX: W >= D, thatch: false, what: 'gate' });
}

const parts: StyleParts = {
  surfaces(b: Building, ch) {
    if (krJapanese(b)) return J.surfaces(b, ch);
    const trim = krGrand(b) ? RED : POST, mud: Surface = { mat: 'daub', tint: MUD[ch.tint] };
    if (krGrand(b)) return { wall: LIME, trim };
    if (krThatch(b)) return { wall: b.wall === 'whitewash' ? { mat: 'limewash', tint: [1.0, 0.94, 0.8] } : mud, trim };
    return { wall: b.wall === 'adobe' || (b.wall === 'stone' && b.kind === 'warehouse') ? mud : { mat: 'limewash', tint: ([[1.05, 1.02, 0.94], [1.0, 0.95, 0.84], [1.04, 1.03, 0.98], [0.98, 0.91, 0.78]] as Tint[])[b.wall === 'whitewash' ? 2 : ch.tint] }, trim };
  },
  kindFeatures: { shop: ['sign'], tavern: ['sign'], inn: ['sign'], bank: ['sign'], market: ['arcade'] },
  prepare: krPrepare,
  shell: (c) => { if (krJapanese(c.b)) { jpFeats(c); J.shell(c); } else shell(c); },
  openings: own(openings, J.openings),
  roof: {
    gable: own(mainRoof, J.roof.gable),
    hip: own(mainRoof, J.roof.hip),
    shed: own(shedRoof, J.roof.shed),
    flat: own(mainRoof, J.roof.flat),
    dome: own(mainRoof, J.roof.dome),
  },
  features: {
    arcade: own(features.arcade, J.features.arcade),
    belltower: own(features.belltower, J.features.belltower),
    balcony: own(features.balcony, J.features.balcony),
    crenellated: own(features.crenellated, J.features.crenellated),
    chimney: own(features.chimney, J.features.chimney),
    sign: own(features.sign, J.features.sign),
  },
  kinds: Object.fromEntries(Object.entries(kinds).map(([k, part]) => [k, own(part, J.kinds[k as keyof typeof kinds])])) as StyleParts['kinds'],
  // a pagoda is the Japanese kit's
  tower: (c, t) => { if (!krJapanese(c.b) && t.crown === 'battlements') watchTower(c); else { jpFeats(c); J.tower(c, t); } },
};

// ---------------- props ----------------
type KFn = (m: MatKey, t?: Tint) => Geo;
const ks = (K: KFn, s: Surface) => K(s.mat, s.tint);
/** four tiled slopes to a point, lime along the hips */
function cap4(P: PortCtx, cx: number, cz: number, y0: number, y1: number, r: number): void {
  const T = ks(P.K, TILE), L = ks(P.K, LIME);
  for (const f of Object.values(facesOf(cx - r, cz - r, cx + r, cz + r))) {
    const m = 0.5, yi = y0 + (y1 - y0) * 0.4, a = fp(f, 0, y0 + 0.08), b = fp(f, f.len, y0 + 0.08), c = fp(f, f.len / 2, y0), i0 = fp(f, r * m, yi, -r * m), i1 = fp(f, f.len - r * m, yi, -r * m), up = norm([-f.n[0], (yi - y0) / (r * m), -f.n[2]]);
    T.triW(a, c, i0, f.u, up, 0, 0, [f.n[0] * 0.6, 1, f.n[2] * 0.6]);
    T.triW(c, b, i1, f.u, up, 0, 0, [f.n[0] * 0.6, 1, f.n[2] * 0.6]);
    T.triW(c, i1, i0, f.u, up, 0, 0, [f.n[0] * 0.6, 1, f.n[2] * 0.6]);
    T.triW(i0, i1, [cx, y1, cz], f.u, up, 0, 0, [f.n[0] * 0.6, 1, f.n[2] * 0.6]);
    for (const [p, q] of [[a, c], [c, b]]) T.quad([p[0], p[1] - 0.1, p[2]], [q[0], q[1] - 0.1, q[2]], q, p, [[0, 0], [r, 0], [r, 0.1], [0, 0.1]], f.n, [0.8, 0.8, 1, 1]);
    ks(P.K, DARK).tri([a[0], a[1] - 0.1, a[2]], [b[0], b[1] - 0.1, b[2]], [cx, y0 - 0.02, cz], [[0, 0], [1, 0], [0.5, 0.5]], [0, -1, 0], 0.5);
    bar(L, a, i0, 0.12, 0.1);
    bar(L, i0, [cx, y1, cz], 0.12, 0.1);
  }
}
/** a gauze lantern, red over blue, hung from the crook of a wooden pole */
function lantern(P: PortCtx, cx: number, cz: number, h: number): void {
  const W = ks(P.K, POST), y = h + 2.05;
  box(ks(P.K, STONE), [cx - 0.2, h - 0.1, cz - 0.2], [cx + 0.2, h + 0.16, cz + 0.2]);
  box(W, [cx - 0.05, h + 0.1, cz - 0.05], [cx + 0.05, y, cz + 0.05]);
  bar(W, [cx - 0.03, y - 0.02, cz], [cx + 0.34, y + 0.16, cz + 0.12], 0.07, 0.07);
  bar(W, [cx, y - 0.4, cz], [cx + 0.2, y + 0.06, cz + 0.07], 0.05, 0.05);
  hang(P, [cx + 0.3, y + 0.14, cz + 0.11], 'kr.deung');
  P.lanterns.push(new THREE.Vector3(cx + 0.55, h + 2.3, cz + 0.2));
}
/** well with a square kerb of four stone slabs, on a paved square */
function well(P: PortCtx, cx: number, cz: number, h: number): void {
  const S = ks(P.K, STONE), D = ks(P.K, { mat: 'granite', tint: [0.94, 0.93, 0.87] });
  box(ks(P.K, RUBBLE), [cx - 0.5, h - 0.1, cz - 0.5], [cx + 0.5, h + 0.07, cz + 0.5]);
  for (const s of [-1, 1]) {
    box(S, [cx - 0.46, h + 0.05, cz + s * 0.33 - 0.075], [cx + 0.46, h + 0.62, cz + s * 0.33 + 0.075], { v0: h, shadeBottom: 0.75 });
    box(D, [cx + s * 0.33 - 0.075, h + 0.05, cz - 0.255], [cx + s * 0.33 + 0.075, h + 0.6, cz + 0.255], { v0: h, shadeBottom: 0.75 });
  }
  P.K('pool').quad([cx - 0.26, h + 0.34, cz + 0.26], [cx + 0.26, h + 0.34, cz + 0.26], [cx + 0.26, h + 0.34, cz - 0.26], [cx - 0.26, h + 0.34, cz - 0.26], [[0, 0], [0.5, 0], [0.5, 0.5], [0, 0.5]], [0, 1, 0]);
  // a gourd on a rope lies on the kerb
  cylinder(P.K('wood', [0.95, 0.72, 0.4]), P.K('wood', [0.4, 0.27, 0.16]), cx + 0.2, cz + 0.33, h + 0.62, h + 0.72, 0.1, 8);
}
/** goods on a straw mat and a low table, white cloth on four poles against the sun */
function stall(P: PortCtx, cx: number, cz: number, h: number): void {
  const W = ks(P.K, POST), seed = Math.abs(Math.round(cx * 7 + cz * 13)), yb = h + 2.12, yf = h + 1.76, zb = cz - 0.54, zf = cz + 0.66;
  ks(P.K, MAT).quadW([cx - 0.62, h + 0.02, cz + 0.5], [cx + 0.62, h + 0.02, cz + 0.5], [cx + 0.62, h + 0.02, cz - 0.46], [cx - 0.62, h + 0.02, cz - 0.46], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
  for (const [x, z, y] of [[-0.62, 0.42, 1.78], [0.62, 0.42, 1.78], [-0.62, -0.42, 2.08], [0.62, -0.42, 2.08]] as const) box(W, [cx + x - 0.035, h, cz + z - 0.035], [cx + x + 0.035, h + y, cz + z + 0.035]);
  box(ks(P.K, PLANK), [cx - 0.56, h + 0.38, cz - 0.34], [cx + 0.56, h + 0.46, cz + 0.3], { skip: { bottom: false } });
  for (const x of [-0.48, 0.48]) box(W, [cx + x - 0.04, h, cz - 0.3], [cx + x + 0.04, h + 0.38, cz + 0.26]);
  const id = seed % 2 ? 'cn.goods' : 'jp.goods', r = ATLAS[id], u0 = r.x / ATLAS_W, u1 = (r.x + r.w) / ATLAS_W, v0 = 1 - (r.y + r.h) / ATLAS_H, v1 = 1 - r.y / ATLAS_H;
  P.K('ornament').quad([cx - 0.52, h + 0.49, cz + 0.27], [cx + 0.52, h + 0.49, cz + 0.27], [cx + 0.52, h + 0.68, cz - 0.28], [cx - 0.52, h + 0.68, cz - 0.28], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], [0, 1, 0]);
  const tint = ([[0.98, 0.95, 0.86], [0.92, 0.86, 0.7], [1.0, 0.98, 0.93]] as Tint[])[seed % 3];
  P.kit.animated({ kind: 'flutter', pivot: [cx, yb, zb], along: norm([0, yf - yb, zf - zb]), normal: norm([0, 0.8, 0.6]), amplitude: AWNING_FLUTTER, frequency: 0.55, followsWind: true }, () => {
    const uv = [[0, 0], [1.6, 0], [1.6, 1.3], [0, 1.3]] as const, q: [V3, V3, V3, V3] = [[cx - 0.78, yf, zf], [cx + 0.78, yf, zf], [cx + 0.78, yb, zb], [cx - 0.78, yb, zb]], g = P.K('canvas', tint);
    g.quad(...q, uv, [0, 1, 0.3]);
    g.quad(...(q.map((v) => [v[0], v[1] - 0.02, v[2]]) as unknown as typeof q), uv, [0, -1, -0.3], [0.6, 0.6, 0.6, 0.6]);
    g.quad([cx - 0.78, yf - 0.16, zf], [cx + 0.78, yf - 0.16, zf], [cx + 0.78, yf, zf], [cx - 0.78, yf, zf], [[0, 0], [1.6, 0], [1.6, 0.16], [0, 0.16]], [0, 0, 1], [0.85, 0.85, 1, 1]);
  });
}

/** rubble wall under a narrow tiled coping, as high as the other kits' curtain walls */
function cityWall(P: PortCtx, x: number, z: number, h: number): void {
  const L = wallLinks(P, x, z), cx = x + 0.5, cz = z + 0.5, t = 0.36, ns = L.n || L.s, ew = L.e || L.w || !ns, S = ks(P.K, RUBBLE), T = ks(P.K, TILE), W = ks(P.K, LIME);
  const run = (alongX: boolean, a: number, b: number) => {
    const c0 = alongX ? cz : cx, M = (u: number, y: number, v: number): V3 => (alongX ? [u, h + y, c0 + v] : [c0 + v, h + y, u]);
    const B = (g: Geo, u0: number, u1: number, y0: number, y1: number, v: number) => { const p = M(u0, y0, -v), q = M(u1, y1, v); box(g, [Math.min(p[0], q[0]), p[1], Math.min(p[2], q[2])], [Math.max(p[0], q[0]), q[1], Math.max(p[2], q[2])], { v0: h, shadeBottom: y0 < 0 ? 0.6 : 0.9 }); };
    B(ks(P.K, STONE), a, b, -0.3, 0.6, t + 0.14);
    B(S, a, b, 0.6, 3.4, t);
    for (const s of [1, -1]) {
      const o = t + 0.2, n: V3 = alongX ? [0, 1, s * 0.6] : [s * 0.6, 1, 0];
      T.quadW(M(a, 3.42, s * o), M(b, 3.42, s * o), M(b, 3.72, 0), M(a, 3.72, 0), alongX ? [1, 0, 0] : [0, 0, 1], norm(alongX ? [0, 0.3, -s * o] : [-s * o, 0.3, 0]), 0, 0, n);
      T.quad(M(a, 3.33, s * o), M(b, 3.33, s * o), M(b, 3.42, s * o), M(a, 3.42, s * o), [[a, 0], [b, 0], [b, 0.09], [a, 0.09]], alongX ? [0, 0, s] : [s, 0, 0]);
      ks(P.K, DARK).quad(M(a, 3.33, s * o), M(b, 3.33, s * o), M(b, 3.38, 0), M(a, 3.38, 0), [[a, 0], [b, 0], [b, 0.5], [a, 0.5]], [0, -1, 0], [0.5, 0.5, 0.5, 0.5]);
      for (const [u, e, k] of [[a, alongX ? L.w : L.n, -1], [b, alongX ? L.e : L.s, 1]] as const) if (!e) W.tri(M(u, 3.36, 0), M(u, 3.36, s * o), M(u, 3.72, 0), [[0, 0], [0.5, 0], [0, 0.35]], alongX ? [k, 0, 0] : [0, 0, k]);
    }
    B(W, a, b, 3.68, 3.78, 0.1);
    B(T, a, b, 3.78, 3.85, 0.07);
  };
  if (ew) run(true, L.w || (!L.e && !ns) ? x : cx - t, L.e || (!L.w && !ns) ? x + 1 : cx + t);
  if (ns) run(false, L.n ? z : cz - t, L.s ? z + 1 : cz + t);
}
/** wall tower: rubble, a red-pillared look-out, a tiled roof; platform height as in the other kits */
function wallTower(P: PortCtx, x: number, z: number, h: number): void {
  const cx = x + 0.5, cz = z + 0.5, S = ks(P.K, RUBBLE), R = ks(P.K, RED), r = 0.66, F = facesOf(cx - r, cz - r, cx + r, cz + r), y = h + 2.75, y1 = h + 4.15;
  for (const f of Object.values(F)) {
    S.quadW(fp(f, -0.14, h - 0.3, 0.14), fp(f, f.len + 0.14, h - 0.3, 0.14), fp(f, f.len, y, 0), fp(f, 0, y, 0), f.u, [0, 1, 0], 0, h, f.n, [0.6, 0.6, 1, 1]);
    fbox(ks(P.K, STONE), f, -0.06, f.len + 0.06, y - 0.1, y + 0.04, -0.1, 0.07, { skip: { bottom: false } });
    fbox(R, f, 0, f.len, y, y + 0.42, -0.1, -0.04);
    const p = fp(f, 0.08, 0, -0.08);
    cylinder(R, null, p[0], p[2], y, y1, 0.08, 8);
    fbox(R, f, 0, f.len, y1 - 0.46, y1, -0.1, -0.02);
    for (let t = 0; t < f.len - 0.02; t += 2) patch(P.K('open'), f, t, Math.min(f.len, t + 2), y1 - 0.45, y1 - 0.45 + asz('kr.dan').h, 0, 'kr.dan');
  }
  box(ks(P.K, DARK), [cx - r + 0.25, y, cz - r + 0.25], [cx + r - 0.25, y1, cz + r - 0.25]);
  cap4(P, cx, cz, y1, h + 5.0, r + 0.42);
}

/** walk-through arch of squared stone under a small tiled roof; the passage clears 2.65 like props.ts gateArch */
function archGate(P: PortCtx, x: number, z: number, h: number, n: number, alongX: boolean): void {
  const e = 0.5, x0 = alongX ? x - e : x - 0.05, x1 = alongX ? x + n + e : x + 1.05, z0 = alongX ? z - 0.05 : z - e, z1 = alongX ? z + 1.05 : z + n + e, F = facesOf(x0, z0, x1, z1);
  const front = alongX ? F.south : F.east, back = alongX ? F.north : F.west, S = ks(P.K, STONE), pale = ks(P.K, { mat: 'granite', tint: [0.98, 0.97, 0.92] }), hw = (n + 0.2) / 2, tc = front.len / 2, D = 1.1, spring = h + Math.max(1.75, 2.65 - hw * 0.35), top = Math.max(h + 3.6, spring + hw + 0.3);
  for (const [a, b] of [[0, tc - hw], [tc + hw, front.len]]) { fbox(S, front, a, b, h - 0.3, spring, -D, 0, { v0: h, shadeBottom: 0.6 }); fbox(S, front, a, b, spring, top, -D, 0, { v0: h }); }
  for (const f of [front, back]) {
    archBay(S, S, f, tc, hw, hw, spring, top, -D / 2, 0, 'round', h);
    const pts = archPoints('round', hw), k = (hw + 0.22) / hw;
    for (const s of [1, -1]) for (let i = 0; i + 1 < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1]; pale.quad(fp(f, tc + s * ax, spring + ay, 0.02), fp(f, tc + s * bx, spring + by, 0.02), fp(f, tc + s * bx * k, spring + by * k, 0.02), fp(f, tc + s * ax * k, spring + ay * k, 0.02), [[0, i * 0.3], [0, i * 0.3 + 0.28], [0.22, i * 0.3 + 0.28], [0.22, i * 0.3]], f.n); }
    fbox(pale, f, -0.04, f.len + 0.04, top - 0.12, top, -0.1, 0.05, { skip: { bottom: false } });
    // tiles fall to both faces, lime along the ridge and the ends
    const T = ks(P.K, TILE), o = 0.34, g = 0.12, r = 0.56, a = fp(f, -g, top + 0.02, o), b = fp(f, f.len + g, top + 0.02, o), up = norm([-f.n[0] * (o + D / 2), r, -f.n[2] * (o + D / 2)]);
    T.quadW(a, b, fp(f, f.len + g, top + r, -D / 2), fp(f, -g, top + r, -D / 2), f.u, up, 0, 0, [f.n[0] * 0.6, 1, f.n[2] * 0.6]);
    T.quad([a[0], a[1] - 0.1, a[2]], [b[0], b[1] - 0.1, b[2]], b, a, [[0, 0], [f.len, 0], [f.len, 0.1], [0, 0.1]], f.n);
    ks(P.K, DARK).quad([a[0], a[1] - 0.1, a[2]], [b[0], b[1] - 0.1, b[2]], fp(f, f.len + g, top - 0.02, 0), fp(f, -g, top - 0.02, 0), [[0, 0], [f.len, 0], [f.len, o], [0, o]], [0, -1, 0], [0.6, 0.6, 0.4, 0.4]);
    for (const [t, s] of [[-g + 0.07, -1], [f.len + g - 0.07, 1]] as const) {
      bar(ks(P.K, LIME), fp(f, t, top + 0.02, o - 0.02), fp(f, t, top + r, -D / 2), 0.14, 0.1);
      ks(P.K, LIME).tri(fp(f, t, top - 0.05, o - 0.06), fp(f, t, top - 0.05, -D / 2), fp(f, t, top + r - 0.02, -D / 2), [[0, 0], [0.9, 0], [0.9, 0.5]], [f.u[0] * s, 0, f.u[2] * s]);
    }
  }
  bar(ks(P.K, LIME), fp(front, -0.14, top + r0, -D / 2), fp(front, front.len + 0.14, top + r0, -D / 2), 0.2, 0.17);
  bar(ks(P.K, { mat: 'cnTileGrey', tint: mul(TILE.tint, 0.62) }), fp(front, -0.14, top + r0 + 0.17, -D / 2), fp(front, front.len + 0.14, top + r0 + 0.17, -D / 2), 0.13, 0.07);
}
const r0 = 0.53;

/** in a wall line: a stone arch; standing free: the red arrow gate before a shrine or an office. A run of cells makes one wide gate. */
function gate(P: PortCtx, x: number, z: number, h: number): void {
  const is = (a: number, b: number) => P.propAt(a, b)?.type === 'gate', wallAt = (a: number, b: number) => { const q = P.propAt(a, b); return isFortification(q) && q?.type !== 'gate'; };
  const L = wallLinks(P, x, z), alongX = L.e || L.w || !(L.n || L.s), [dx, dz] = alongX ? [1, 0] : [0, 1];
  if (is(x - dx, z - dz)) return;
  let n = 1;
  while (is(x + dx * n, z + dz * n)) n++;
  if (wallAt(x - dx, z - dz) || wallAt(x + dx * n, z + dz * n)) return archGate(P, x, z, h, n, alongX);
  const m = alongX ? x + n / 2 : z + n / 2, q0 = alongX ? z + 0.5 : x + 0.5, px = n / 2 + 0.3, R = ks(P.K, RED);
  const M = (u: number, y: number, v: number): V3 => (alongX ? [m + u, h + y, q0 + v] : [q0 + v, h + y, m + u]);
  const B = (g: Geo, u0: number, u1: number, y0: number, y1: number, v: number) => { const p = M(u0, y0, -v), q = M(u1, y1, v); box(g, [Math.min(p[0], q[0]), p[1], Math.min(p[2], q[2])], [Math.max(p[0], q[0]), q[1], Math.max(p[2], q[2])], { v0: h, skip: { bottom: false } }); };
  for (const s of [-1, 1]) {
    const p = M(s * px, 0, 0);
    box(ks(P.K, STONE), [p[0] - 0.24, h - 0.2, p[2] - 0.24], [p[0] + 0.24, h + 0.28, p[2] + 0.24]);
    cylinder(R, R, p[0], p[2], h + 0.28, h + 4.3, 0.12, 8);
  }
  for (const y of [3.15, 3.6]) B(R, -px - 0.3, px + 0.3, y, y + 0.11, 0.05);
  // arrow shafts through both rails, a trident in the middle
  const k = Math.max(3, Math.round((2 * px - 0.3) / 0.24)) | 1;
  for (let i = 0; i < k; i++) {
    const u = -px + 0.27 + ((2 * px - 0.54) * i) / (k - 1), mid = i === (k - 1) / 2, y1 = mid ? 4.45 : 4.05;
    B(R, u - 0.03, u + 0.03, 3.0, y1, 0.03);
    B(R, u - 0.05, u + 0.05, y1 - 0.14, y1 - 0.06, 0.04);
    if (mid) for (const s of [-1, 1]) { B(R, u + s * 0.15 - 0.03, u + s * 0.15 + 0.03, 4.06, 4.36, 0.03); B(R, Math.min(u, u + s * 0.16), Math.max(u, u + s * 0.16), 4.02, 4.09, 0.03); }
  }
}

export const korean: StyleKit = {
  id: 'korean',
  parts,
  lantern,
  cityWall,
  tower: wallTower,
  fountain: japanese.fountain,
  well,
  jars: (P, cx, cz, h, seed) => jars(P, cx, cz, h, seed, JAR),
  balustrade: (P, x, z, h) => balustrade(P, x, z, h, { stone: STONE, infill: RUBBLE }),
  gate,
  stall,
  shipFlavor: 'chinese',
  shipFlag: 'flag.kr',
  flag: 'flag.kr',
  // red pine, zelkova, persimmon (the round fruit tree), pine, bamboo, a low round tree
  treeSprite: (v) => treeOf(['redpine', 'broadleaf', 'citrus', 'redpine', 'bamboo', 'broadleaf'], v),
  country: 'grass',
  wildTrees: ['redpine', 'redpine', 'broadleaf', 'redpine', 'citrus', 'redpine', 'broadleaf'],
};
