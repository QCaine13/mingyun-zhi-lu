// New World style — the English towns of North America about 1700: Boston, New York, Charles Town.
// Houses of unpainted overlapping boards gone grey and brown, steep shingled roofs round one great brick
// stack, small leaded casements, an upper storey leaning over the street on carved drops, salt-box and
// gambrel roofs; a few tall brick houses; whitewashed houses behind wooden piazzas in the south; the
// square meeting house with its belfry; the town house on posts over an open market; plank warehouses,
// a hull in frame at the yard, a stake wall, a blockhouse, a post mill, the beacon on its hill.
//
// All from general knowledge of these towns, not from surveyed buildings. Roofs, stacks, cupolas and the
// odd structures are listed in newworldShape.ts, which heights.ts measures too.
import * as THREE from 'three';
import { type Geo, type Tint, type UV, type V3, box, cross, cylinder, norm } from '../../kit';
import type { Building, BuildingKind } from '../../layout';
import { type Gablet, NW, type Rect, beacon, blockhouse, frameAt, gabletsOf, hullAt, hullTops, isGambrel, isHome, jettyOf, mill, newworldShape, noteOf, profile, roofRect, section, steepleSide, yard } from '../../newworldShape';
import type { Mass } from '../../shapes';
import { WHITE, adecal, asz, band, barrels, bays, crates, doorAt, flagpole, mul, plinth, signFace, surf, timberStack, towerPlan, windowAt } from '../common';
import { type Face, dome, facesOf, fbox, fp, fquad, ring } from '../geom';
import { drawMasses } from '../massDraw';
import { SIGN_SWAY } from '../motion';
import { isFortification, jars, wallLinks } from '../props';
import { cellSeed, hashString, rng } from '../seed';
import type { BCtx, Part, PortCtx, StyleKit, StyleParts, Surface, TowerPlan } from '../types';
import { treeOf } from '../types';
import { english } from './english';

// ---------------- palette ----------------
const wood = (tint: Tint): Surface => ({ mat: 'wood', tint });
/** boards never painted: silver grey, grey brown, dark brown, still yellow (variant pairs 0-1, 2-3, 4-5, 6-7) */
const BOARDS: Tint[] = [[0.5, 0.52, 0.53], [0.5, 0.41, 0.33], [0.3, 0.205, 0.15], [0.72, 0.5, 0.3]];
const TRIMS: Surface[] = [wood([0.27, 0.26, 0.25]), wood([0.25, 0.19, 0.14]), wood([0.15, 0.1, 0.075]), wood([0.36, 0.24, 0.15])];
/** white lead and pale washes of the south */
const PALES: Tint[] = [[1.0, 0.94, 0.8], [0.98, 0.84, 0.72], [0.86, 0.9, 0.84], [0.98, 0.9, 0.66]];
const BRICKS: Tint[] = [[1.12, 0.84, 0.76], [0.92, 0.72, 0.68], [1.22, 0.96, 0.82], [1.02, 0.74, 0.62]];
const CHALK = wood([1.16, 1.14, 1.06]);
const FIELD: Surface = { mat: 'ashlar', tint: [0.74, 0.72, 0.68] };
const RUBBLE: Surface = { mat: 'coralRag', tint: [0.66, 0.64, 0.6] };
const SILL: Surface = { mat: 'limewash', tint: [0.62, 0.57, 0.5] };
const OLD = wood([0.3, 0.24, 0.19]);
const RAW = wood([0.9, 0.68, 0.42]);
const LOG = wood([0.44, 0.34, 0.25]);
const SHADOW = wood([0.05, 0.04, 0.035]);
/** split shingles: weathered, old and dark, new cedar; and the red pantiles some rich men shipped in */
const SHINGLES: Record<string, Surface> = { terracotta: wood([0.47, 0.42, 0.375]), slate: wood([0.29, 0.255, 0.245]), plastered: wood([0.86, 0.62, 0.38]), glazed: { mat: 'terracotta', tint: [0.95, 0.88, 0.84] } };
const STACK: Surface = { mat: 'enBrick', tint: [1.02, 0.74, 0.64] };
const GILT: Surface = { mat: 'limewash', tint: [1.12, 0.78, 0.22] };
/** doors, shutters and shop boards: ox-blood, bottle green, slate blue, brown */
const PAINT: Tint[] = [[0.72, 0.32, 0.26], [0.4, 0.56, 0.42], [0.44, 0.54, 0.64], [0.62, 0.46, 0.33]];

const tone = (b: Pick<Building, 'variant'>) => (b.variant >> 1) & 3;
/** shingles age: every roof of a street is a little greyer or browner than the next */
const AGE: Tint[] = [[1, 1, 1], [0.9, 0.98, 1.08], [1.12, 1.04, 0.94], [0.8, 0.76, 0.72]];
const shingle = (c: BCtx): Surface => { const S = SHINGLES[c.b.roofTile] ?? SHINGLES.terracotta, a = AGE[c.ch.accent], t = S.tint ?? WHITE; return S.mat === 'wood' ? wood([t[0] * a[0], t[1] * a[1], t[2] * a[2]]) : S; };
const boarded = (c: BCtx) => c.wall.mat === 'wood';
/** the mill and the yard are always of boards, whatever wall is written */
const planking = (c: BCtx): Surface => (boarded(c) ? c.wall : c.b.wall === 'plaster' ? wood(PALES[c.ch.tint]) : wood(BOARDS[tone(c.b)]));
const pale = (c: BCtx) => c.b.wall === 'whitewash' || c.b.wall === 'plaster';
const free = (c: BCtx, f: Face) => { const p = fp(f, f.len / 2, 0, 0.5); return !c.P.buildingAt(Math.floor(p[0]), Math.floor(p[2])); };
const roles = (c: BCtx): Record<string, Surface> => ({ stack: STACK, cap: { mat: 'enBrick', tint: [0.86, 0.62, 0.54] }, board: c.wall, trim: c.trim, lantern: SHADOW, shingle: shingle(c), rail: c.trim, parapet: c.trim, spar: OLD, basket: { mat: 'iron', tint: WHITE }, tower: c.wall });
const list = (c: BCtx): Mass[] => newworldShape.masses(c.b, c.ch, towerPlan(c), c.base).filter((m) => m.role !== 'measure');
/** storeys as written, and the eaves over the street (a salt-box is lower at the back) */
const storeys = (c: BCtx) => noteOf(c.b)?.floors ?? c.floors;
const eaves = (c: BCtx) => (noteOf(c.b)?.form === 'salt' ? c.H + c.fh : c.H);
/** a two-tier piazza: `arcade` and `balcony` together set back every storey */
const twoTier = (c: BCtx) => c.arcade > 0 && c.feats.has('balcony') && storeys(c) > 1;
/** how far the front of storey k stands out (negative: set back behind the posts) */
const frontAt = (c: BCtx, k: number) => (k === 0 || twoTier(c) ? -c.arcade : Math.max(jettyOf(c.b).front, jettyOf(c.b).round));

// ---------------- boards ----------------
/**
 * Overlapping boards on a face, laid in courses counted from the building's base so they meet at the corners.
 * `span` gives the run at a height (a gable narrows). Each board leans out at its foot and leaves a line of
 * shadow on the next one down; its grain runs along it (the `wood` texture turned on its side).
 */
function boards(c: BCtx, S: Surface, f: Face, y0: number, y1: number, d: number, span: (y: number) => readonly [number, number], o: { e?: number; lean?: number; dark?: number; base?: number } = {}): void {
  const g = surf(c, S), back = f.side === 'north', e = back ? 1 : (o.e ?? 0.25), lean = back ? 0 : (o.lean ?? 0.032), dark = o.dark ?? 0.36, at = o.base ?? c.base;
  const seed = hashString(c.b.id + f.side) ^ Math.round(d * 64);
  for (let k = Math.floor((y0 - at) / e + 1e-6); at + k * e < y1 - 0.02; k++) {
    const a = Math.max(y0, at + k * e), b = Math.min(y1, at + (k + 1) * e), r = rng(seed + k * 7919), [l0, r0] = span(a), [l1, r1] = span(b);
    if (b - a < 0.02 || r0 - l0 < 0.02) continue;
    const foot = Math.max(0.6, Math.min(1, 0.6 + (a - c.base) * 0.42)), u0 = (1 + Math.floor(r() * 3)) / 16 + Math.floor(r() * 4) * 0.5, m = b - a > 0.12 && !back ? b - 1 / 16 : b;
    const cut = r0 - l0 > 2.4 && l0 === l1 && !back ? [l0 + (r0 - l0) * (0.25 + r() * 0.5)] : [];
    const D = (y: number) => d + lean * (1 - (y - a) / e) + 0.004, at0 = [l0, ...cut, r0], at1 = [l1, ...cut, r1];
    for (let i = 0; i < at0.length - 1; i++) {
      const s = foot * (0.86 + r() * 0.24) * (r() < 0.06 ? 1.22 : 1), v = Math.floor(r() * 8) / 4;
      const mix = (y: number, j: number) => at0[j] + ((at1[j] - at0[j]) * (y - a)) / (b - a);
      const strip = (p: number, q: number, k0: number, k1: number) => { const uv = (y: number, t: number): UV => [u0 + ((y - a) % 0.4), t + v]; g.quad(fp(f, mix(p, i), p, D(p)), fp(f, mix(p, i + 1), p, D(p)), fp(f, mix(q, i + 1), q, D(q)), fp(f, mix(q, i), q, D(q)), [uv(p, mix(p, i)), uv(p, mix(p, i + 1)), uv(q, mix(q, i + 1)), uv(q, mix(q, i))], f.n, [k0, k0, k1, k1]); };
      strip(a, m, s, s * 0.95);
      if (m < b) strip(m, b, s * dark, s * dark);
    }
  }
}
/** a piece of wall in the building's own material */
function skin(c: BCtx, f: Face, t0: number, t1: number, y0: number, y1: number, d: number): void {
  if (t1 - t0 < 0.02 || y1 - y0 < 0.02) return;
  if (boarded(c)) return boards(c, c.wall, f, y0, y1, d, () => [t0, t1]);
  const g = surf(c, c.wall), m = Math.max(y0, Math.min(y1, c.base + 0.9));
  if (m > y0) fquad(g, f, t0, t1, y0, m, d, c.base, 0.6, 0.92);
  if (y1 > m) fquad(g, f, t0, t1, m, y1, d, c.base, 0.94, 1);
}
/** where an outline [t, y] is at least y high */
function runAt(line: readonly [number, number][], y: number): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [a, ya] = line[i], [b, yb] = line[i + 1];
    if (y < Math.min(ya, yb) - 1e-6 || y > Math.max(ya, yb) + 1e-6) continue;
    const t = Math.abs(yb - ya) < 1e-6 ? a : a + ((b - a) * Math.max(0, Math.min(1, (y - ya) / (yb - ya))));
    lo = Math.min(lo, t); hi = Math.max(hi, t);
  }
  return lo > hi ? [0, 0] : [lo, hi];
}
/** the wall under a gable, whose outline runs from its left foot to its right foot */
function gableWall(c: BCtx, f: Face, line: readonly [number, number][], y0: number, d: number): void {
  const top = Math.max(...line.map((p) => p[1]));
  if (boarded(c)) return boards(c, c.wall, f, y0, top - 0.02, d, (y) => runAt(line, Math.min(y, top - 0.02)));
  const g = surf(c, c.wall);
  for (let i = 0; i < line.length - 1; i++) {
    const [a, ya] = line[i], [b, yb] = line[i + 1];
    if (b - a > 1e-6) g.quadW(fp(f, a, y0, d), fp(f, b, y0, d), fp(f, b, yb, d), fp(f, a, ya, d), f.u, [0, 1, 0], 0, c.base, f.n);
  }
}
/** outline of a gable end in the coordinates of its face */
const onFace = (c: BCtx, f: Face, line: readonly [number, number][]): [number, number][] =>
  f.side === 'west' ? line.map(([z, y]) => [z - c.z0, y]) : f.side === 'south' ? line.map(([x, y]) => [x - c.x0, y]) : f.side === 'east' ? line.map(([z, y]): [number, number] => [c.z1 - z, y]).reverse() : line.map(([x, y]): [number, number] => [c.x1 - x, y]).reverse();

/** a square beam between two points */
function strut(g: Geo, a: V3, b: V3, w: number): void {
  const d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), s = norm(cross(d, Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])), t = norm(cross(s, d)), h = w / 2, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const P = (p: V3, i: number, j: number): V3 => [p[0] + (s[0] * i + t[0] * j) * h, p[1] + (s[1] * i + t[1] * j) * h, p[2] + (s[2] * i + t[2] * j) * h], uv: [UV, UV, UV, UV] = [[0.1, 0], [0.1 + w, 0], [0.1 + w, L], [0.1, L]];
  for (const [i, j, k, l, n] of [[-1, 1, 1, 1, t], [1, -1, -1, -1, [-t[0], -t[1], -t[2]]], [1, 1, 1, -1, s], [-1, -1, -1, 1, [-s[0], -s[1], -s[2]]]] as const) g.quad(P(a, i, j), P(a, k, l), P(b, k, l), P(b, i, j), uv, n as V3);
}
/** a sloping board on a face, w deep below the line from (t0, y0) to (t1, y1) */
function rake(c: BCtx, f: Face, t0: number, y0: number, t1: number, y1: number, d: number, w: number, S: Surface): void {
  const L = Math.hypot(t1 - t0, y1 - y0);
  surf(c, S).quad(fp(f, t0, y0 - w, d), fp(f, t1, y1 - w, d), fp(f, t1, y1, d), fp(f, t0, y0, d), [[0.1, 0], [0.1, L], [0.1 + w, L], [0.1 + w, 0]], f.n);
}

/** a small gabled hood over a door, d deep, shingled like the roof */
function pediment(c: BCtx, f: Face, t0: number, t1: number, y: number, h: number, d: number, S: Surface): void {
  const T = surf(c, S), m = (t0 + t1) / 2, dark = wood(mul(S.tint ?? WHITE, 0.72));
  fbox(T, f, t0 - 0.06, t1 + 0.06, y - 0.14, y, 0, d + 0.06, { skip: { bottom: false } });
  surf(c, dark).triW(fp(f, t0, y, d - 0.03), fp(f, t1, y, d - 0.03), fp(f, m, y + h, d - 0.03), [0, 1, 0], f.u, 0, 0, f.n);
  for (const [a, e] of [[t0 - 0.1, 1], [t1 + 0.1, -1]] as const) {
    const k = h / (m - t0), y0 = y - 0.1 * k + 0.05, y1 = y + h + 0.05, A = fp(f, a, y0, d + 0.08), B = fp(f, a, y0, -0.05), T1 = fp(f, m, y1, d + 0.08), Q = fp(f, m, y1, -0.05);
    if (e < 0) slope(c, A, B, Q, T1); else slope(c, B, A, T1, Q);
    if (e > 0) rake(c, f, a, y0, m, y1, d + 0.08, 0.11, S); else rake(c, f, m, y1, a, y0, d + 0.08, 0.11, S);
  }
}

// ---------------- shell ----------------
const shell: Part = (c) => {
  if (noteOf(c.b) && noteOf(c.b)?.form !== 'salt') return; // built whole in the last step
  const open = c.b.kind === 'market', D = c.z1 - c.z0;
  if (c.feats.has('arcade') && !open && c.b.kind !== 'temple' && c.b.kind !== 'warehouse') c.arcade = D >= 3 ? 1 : 0.6;
  const n = storeys(c), y1 = c.base + c.fh, top = eaves(c), j = jettyOf(c.b), T = surf(c, c.trim), rec = c.arcade, both = twoTier(c), out = Math.max(j.front, j.round);
  for (const f of Object.values(c.F)) {
    const front = f === c.front, north = f === c.F.north, r = j.round;
    if (!open) {
      if (front) skin(c, f, 0, f.len, c.base - 0.3, y1, -rec);
      else if (north) skin(c, f, 0, f.len, c.base - 0.3, y1, 0);
      else skin(c, f, f.side === 'east' ? rec : 0, f.side === 'east' ? f.len : f.len - rec, c.base - 0.3, y1, 0);
    }
    if (n < 2) continue;
    if (front) skin(c, f, -r, f.len + r, y1, top, both ? -rec : out);
    else if (north) skin(c, f, -r, f.len + r, y1, c.H, r);
    else if (c.H > y1) { const a = both ? rec : -out; skin(c, f, f.side === 'east' ? a : -r, f.side === 'east' ? f.len + r : f.len - a, y1, c.H, r); }
    if (out > 0 && !north) { // the sill of the leaning storey, with a carved drop under each post
      const o = front ? out : r;
      fbox(T, f, -r - 0.02, f.len + r + 0.02, y1 - 0.12, y1 + 0.05, 0, o + 0.05);
      if (front) for (const t of f.len > 5 ? [0.1, f.len * 0.33, f.len * 0.67, f.len - 0.1] : [0.1, f.len - 0.1]) drop(c, f, t, y1 - 0.12, o - 0.1);
    }
  }
  if (!open && !(c.b.kind === 'temple' && c.b.roof === 'gable' && boarded(c))) plinth(c, boarded(c) || rec ? 0.14 : 0.32, FIELD, boarded(c) ? 0.05 : 0.06);
  else if (!open) plinth(c, 0.2, FIELD);
  if (open) hallPosts(c);
  // corner posts, and a board under the eaves
  if (boarded(c)) for (const f of [c.F.south, c.F.east, c.F.west]) for (let k = open ? 1 : 0; k < n; k++) {
    const d = f === c.front ? frontAt(c, k) : k ? j.round : 0, e = f === c.front || !k ? 0 : j.round, ya = c.base + k * c.fh, yb = Math.min(ya + c.fh, f === c.front ? top : c.H), side = f !== c.front;
    const a = side && f.side === 'east' ? (k ? (both ? rec : -out) : rec) : -e - (side ? 0 : k ? j.round : 0), b = side && f.side === 'west' ? f.len - (k ? (both ? rec : -out) : rec) : f.len + e + (side ? 0 : k ? j.round : 0);
    const under = k === n - 1 && c.b.roof !== 'flat' && (c.b.roof === 'hip' || (c.b.roof === 'gable' && (c.b.ridge === 'x') === (f === c.F.south))) ? 0.3 : 0; // stop below the slope of the eaves
    if (yb - ya > 0.3) for (const t of [a, b - 0.11]) fbox(T, f, t, t + 0.11, ya, yb - under, d, d + 0.05);
  }
  if (!boarded(c)) for (let k = 1; k < n; k++) if (!rec) band(c, c.base + k * c.fh - 0.08, 0.14, 0.05, c.b.wall === 'brick' ? SILL : c.trim);
  if (c.b.roof !== 'shed' && c.b.roof !== 'flat') for (const f of [c.F.south, c.F.east, c.F.west]) {
    if (c.b.roof === 'gable' && (c.b.ridge === 'x') !== (f === c.F.south)) continue;
    const d = f === c.front ? (n > 1 && !both ? out : 0) : j.round, S = section(c.b), y = (f === c.front ? top : c.H) - 0.12 - 0.09 * (noteOf(c.b) ? NW.salt : S.pitch);
    fbox(T, f, -d, f.len + d, y - 0.16, y, d, d + 0.09);
  }
  if (rec > 0) piazza(c);
};
/** a turned wooden drop hanging from the jetty */
function drop(c: BCtx, f: Face, t: number, y: number, d: number): void {
  const T = surf(c, c.trim), p = fp(f, t, y, d);
  box(T, [p[0] - 0.08, y - 0.2, p[2] - 0.08], [p[0] + 0.08, y, p[2] + 0.08], { skip: { bottom: false } });
  cylinder(T, null, p[0], p[2], y - 0.4, y - 0.2, 0.02, 6, 'world', 1, 0.085);
}
/** where posts stand along a front: about 1.7 apart, none before the door */
function postsAlong(c: BCtx, f: Face, inset: number): number[] {
  const row = (n: number) => Array.from({ length: n + 1 }, (_, i) => inset + (i * (f.len - 2 * inset)) / n), n0 = Math.max(2, Math.round(f.len / 1.7)), free = (t: number) => c.doorF !== f || Math.abs(t - c.doorT) > 0.62;
  return [n0, n0 + 1, n0 - 1, n0 + 2].filter((n) => n > 1).map(row).find((r) => r.every(free)) ?? row(n0 + 1).filter(free);
}
/** posts, rails and the upper floor of a wooden piazza set into the front of the house */
function piazza(c: BCtx): void {
  const f = c.front, P = surf(c, pale(c) || c.b.wall === 'brick' ? CHALK : c.trim), both = twoTier(c), rec = c.arcade, tiers = both ? storeys(c) : 1;
  const posts = postsAlong(c, f, 0.12);
  surf(c, wood([0.62, 0.52, 0.42])).quadW(fp(f, 0, c.base + 0.155, 0), fp(f, f.len, c.base + 0.155, 0), fp(f, f.len, c.base + 0.155, -rec), fp(f, 0, c.base + 0.155, -rec), f.n, f.u, 0, 0, [0, 1, 0], [0.9, 0.9, 0.6, 0.6]);
  for (let k = 0; k < tiers; k++) {
    const y0 = c.base + k * c.fh, y1 = y0 + c.fh;
    for (const t of posts) {
      fbox(P, f, t - 0.075, t + 0.075, y0, y1 - 0.2, -0.17, -0.02);
      fbox(P, f, t - 0.12, t + 0.12, y1 - 0.34, y1 - 0.2, -0.21, 0.02);
      fbox(P, f, t - 0.11, t + 0.11, y0, y0 + 0.16, -0.2, 0.01);
    }
    fbox(P, f, 0, f.len, y1 - 0.2, y1 < c.H - 0.05 ? y1 + 0.02 : y1 - 0.12, -0.2, 0.02);
    if (!k) continue;
    fbox(surf(c, wood([0.62, 0.52, 0.42])), f, 0, f.len, y0 - 0.1, y0 + 0.02, -rec, 0.05);
    railing(P, f, 0.12, f.len - 0.12, y0 + 0.02, 0.72, -0.1);
  }
  if (tiers > 1) for (const s of [c.F.east, c.F.west]) for (let k = 1; k < tiers; k++) { const a = s.side === 'east' ? 0.1 : s.len - rec + 0.05; railing(P, s, a, a + rec - 0.15, c.base + k * c.fh + 0.02, 0.72, -0.1); fbox(P, s, a, a + rec - 0.15, c.base + (k + 1) * c.fh - 0.2, c.base + (k + 1) * c.fh, -0.2, 0); }
}
/** a hand rail on thin square balusters */
function railing(g: Geo, f: Face, t0: number, t1: number, y: number, h: number, d: number): void {
  fbox(g, f, t0, t1, y + h - 0.07, y + h, d - 0.05, d + 0.05);
  fbox(g, f, t0, t1, y + 0.08, y + 0.13, d - 0.03, d + 0.03);
  const n = Math.max(1, Math.round((t1 - t0) / 0.24));
  for (let i = 0; i < n; i++) { const t = t0 + ((i + 0.5) * (t1 - t0)) / n; fbox(g, f, t - 0.025, t + 0.025, y + 0.13, y + h - 0.07, d - 0.025, d + 0.025); }
}
/** a tin lantern under a beam */
function hungLantern(c: BCtx, x: number, y: number, z: number): void {
  box(c.K('iron'), [x - 0.012, y - 0.16, z - 0.012], [x + 0.012, y, z + 0.012]);
  box(c.K('lanternIron'), [x - 0.13, y - 0.22, z - 0.13], [x + 0.13, y - 0.16, z + 0.13], { skip: { bottom: false } });
  box(c.K('lanternGlass'), [x - 0.1, y - 0.48, z - 0.1], [x + 0.1, y - 0.22, z + 0.1], { uv: 'decal' });
}
/** the open ground floor of the town house: rows of posts, braces, stalls and goods in the shade */
function hallPosts(c: BCtx): void {
  const T = surf(c, c.trim), y1 = c.base + c.fh, W = c.x1 - c.x0, D = c.z1 - c.z0, nx = Math.max(2, Math.round(W / 2)), nz = Math.max(1, Math.round(D / 2.2));
  surf(c, wood([0.5, 0.42, 0.34])).quadW([c.x0, c.base + 0.04, c.z1], [c.x1, c.base + 0.04, c.z1], [c.x1, c.base + 0.04, c.z0], [c.x0, c.base + 0.04, c.z0], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0], [0.85, 0.85, 0.4, 0.4]);
  for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) {
    if (i > 0 && i < nx && k > 0 && k < nz) continue;
    const x = c.x0 + 0.18 + ((W - 0.36) * i) / nx, z = c.z0 + 0.18 + ((D - 0.36) * k) / nz;
    if (c.doorF === c.front && k === nz && Math.abs(x - c.x0 - c.doorT) < 0.55) continue;
    box(T, [x - 0.13, c.base, z - 0.13], [x + 0.13, y1 - 0.2, z + 0.13], { shadeBottom: 0.7 });
    box(surf(c, FIELD), [x - 0.2, c.base - 0.2, z - 0.2], [x + 0.2, c.base + 0.16, z + 0.2]);
    if (k === nz) for (const s of [-1, 1]) if ((i > 0 || s > 0) && (i < nx || s < 0)) strut(T, [x + s * 0.06, y1 - 0.85, z], [x + s * 0.58, y1 - 0.22, z], 0.11);
  }
  for (const f of Object.values(c.F)) fbox(T, f, 0, f.len, y1 - 0.24, y1, -0.34, 0);
  // the back of the hall is boarded, with a stair up
  const back: Face = { ...c.front, a: [c.x0, 0, c.z0 + 0.12] };
  boards(c, wood([0.3, 0.24, 0.2]), back, c.base, y1, 0, () => [0, W]);
  for (let i = 0; i < 7; i++) fbox(surf(c, OLD), back, 0.5 + i * 0.26, 0.76 + i * 0.26, c.base, c.base + 0.3 + i * 0.3, 0, 0.7);
  for (let i = 0; i < nx; i++) hungLantern(c, c.x0 + 0.18 + ((W - 0.36) * (i + 0.5)) / nx, y1 - 0.24, c.z1 - 0.3);
  // trestle tables under the front arch, one side of the way in
  const goods: [Surface, number][] = [[wood([1.1, 0.7, 0.34]), 0.16], [{ mat: 'adobe', tint: [0.8, 0.36, 0.22] }, 0.22], [{ mat: 'limewash', tint: [0.92, 0.88, 0.74] }, 0.12], [{ mat: 'limewash', tint: [0.42, 0.56, 0.3] }, 0.15]];
  for (let i = 0; i < nx; i++) {
    const x = c.x0 + 0.18 + ((W - 0.36) * (i + 0.5)) / nx, z = c.z1 - 0.75;
    if (Math.abs(x - c.x0 - c.doorT) < 0.95) continue;
    box(surf(c, RAW), [x - 0.62, c.base + 0.62, z - 0.3], [x + 0.62, c.base + 0.7, z + 0.3], { skip: { bottom: false } });
    for (const s of [-0.5, 0.5]) box(surf(c, OLD), [x + s - 0.05, c.base, z - 0.24], [x + s + 0.05, c.base + 0.62, z + 0.24]);
    for (let q = 0; q < 4; q++) { const [S, h] = goods[(q + i) % 4]; box(surf(c, S), [x - 0.54 + q * 0.28, c.base + 0.7, z - 0.18], [x - 0.32 + q * 0.28, c.base + 0.7 + h, z + 0.16]); }
    cylinder(c.K('barrelSide'), c.K('barrelLid'), x + 0.2, z - 0.85, c.base, c.base + 0.75, 0.318, 12, 'decal', 0.75);
  }
}

// ---------------- openings ----------------
const openings: Part = (c) => {
  const kind = c.b.kind, note = noteOf(c.b);
  if (note && note.form !== 'salt') return;
  if (kind === 'temple') return churchOpenings(c);
  const f0 = c.front, lit = () => c.b.litWindows && c.r() < 0.74, paint = PAINT[c.ch.accent], store = kind === 'warehouse', n = storeys(c), open = kind === 'market', old = boarded(c) && !pale(c), garrison = isHome(c.b) && c.feats.has('crenellated');
  const dId = store ? 'en.load' : old ? 'nw.door' : 'en.door', dw = asz(dId).w, dh = asz(dId).h, dt = c.doorT, dOut = c.doorF === f0 ? frontAt(c, 0) : 0;
  if (!open) {
    doorAt(c, c.doorF, dt, { id: dId, frame: old || store ? c.trim : pale(c) ? CHALK : SILL, step: FIELD, tint: store ? mul(paint, 1.3) : mul(paint, old ? 1.15 : 1.5), d: dOut, pad: 0.09, lit: false });
    if (!old && !store && !c.arcade) { // a flat hood on two brackets
      const y = c.base + dh + 0.14, H = surf(c, CHALK);
      for (const s of [-1, 1]) fbox(H, c.doorF, dt + s * 0.56 - 0.06, dt + s * 0.56 + 0.06, y - 0.3, y, 0, 0.3);
      fbox(H, c.doorF, dt - 0.76, dt + 0.76, y, y + 0.1, 0, 0.44);
    }
  }
  const shop = kind === 'shop' && !open;
  if (shop) stalls(c, dt, dw, dOut);

  for (const f of Object.values(c.F)) {
    if (f === c.F.north || (f !== f0 && !free(c, f))) continue;
    const cols = bays(f.len, store ? 1.8 : old ? 1.75 : 1.45, 0.25);
    if (f === f0) c.cols = cols;
    for (let k = open ? 1 : 0; k < n; k++) {
      if (shop && k === 0 && f === f0) continue;
      const y = c.base + k * c.fh, d = f === f0 ? frontAt(c, k) : k ? jettyOf(c.b).round : 0;
      if (f !== f0 && y + c.fh > c.H + 0.1) { // the end wall over a salt-box's lean-to: one window, toward the street
        windowAt(c, f, f.side === 'east' ? 0.95 : f.len - 0.95, y + 1.3, { id: 'nw.win', lit: lit(), frame: c.trim, pad: 0.05, d: d + 0.03 });
        continue;
      }
      for (const t of cols) {
        if (f === c.doorF && k === 0 && Math.abs(t - dt) < dw / 2 + 0.55) continue;
        if (f !== f0 && c.arcade > 0 && (k === 0 || twoTier(c)) && (f.side === 'east' ? t < c.arcade + 0.55 : t > f.len - c.arcade - 0.55)) continue;
        if (store) { if (f === f0 && Math.abs(t - f.len / 2) < 1.35) continue; windowAt(c, f, t, y + Math.min(1.4, c.fh * 0.56), { id: 'nw.win', lit: lit(), frame: c.trim, pad: 0.05, d: 0.03, shutters: mul(paint, 0.9) }); continue; }
        if (garrison && k === 0) { adecal(c.K('open'), fp(f, t, y + 1.35, d + 0.04), f.n, 'ar.slit'); continue; }
        const low = c.fh < 2.35 || (!old && k >= 2), id = old ? 'nw.win' : low ? 'nl.attic' : 'nl.cross';
        // the best room below has a double casement
        for (const o of old && k === 0 && c.ch.rhythm && f === f0 && f.len >= 5 && Math.abs(t - dt) > dw / 2 + 1.05 && t > 0.95 && t < f.len - 0.95 ? [-0.43, 0.43] : [0]) windowAt(c, f, t + o, y + Math.min(c.fh - asz(id).h / 2 - 0.3, id === 'nl.cross' ? 1.32 : 1.42), {
          id, lit: lit(), frame: old ? c.trim : CHALK, pad: old ? 0.055 : 0.05, d: d + (boarded(c) ? 0.03 : 0), sill: old ? undefined : c.b.wall === 'brick' ? SILL : CHALK,
          hood: c.b.wall === 'brick' ? { mat: 'enBrick', tint: [1.4, 0.98, 0.8] } : undefined, shutters: pale(c) && f === f0 ? mul(PAINT[[1, 2, 1, 3][c.ch.accent]], 0.8) : undefined,
        });
      }
    }
  }
  if (c.b.roof === 'gable') gableLights(c, lit);
};
/** attic windows in the gable ends */
function gableLights(c: BCtx, lit: () => boolean): void {
  const P = profile(c.b, c.H), S = section(c.b), rise = P.top - c.H;
  if (rise < 1.5 || noteOf(c.b)) return;
  for (const f of P.alongX ? [c.F.east, c.F.west] : [c.F.south]) {
    if (f !== c.front && !free(c, f)) continue;
    const t = P.alongX ? (f.side === 'east' ? c.z1 - P.mid : P.mid - c.z0) : P.mid - c.x0, d = (f === c.front ? (storeys(c) > 1 && !twoTier(c) ? frontAt(c, 1) : 0) : jettyOf(c.b).round) + (boarded(c) ? 0.03 : 0), store = c.b.kind === 'warehouse' && f === c.front;
    if (store) continue; // a loading door goes there
    const id = boarded(c) && !pale(c) ? 'nw.win' : 'nl.attic', two = S.half > 2.6 && rise > 2.4;
    for (const s of two ? [-0.72, 0.72] : [0]) windowAt(c, f, t + s, c.H + (two ? 0.85 : Math.min(1.05, rise * 0.4)), { id, lit: lit(), frame: boarded(c) && !pale(c) ? c.trim : CHALK, pad: 0.05, d });
  }
}
/** shop windows whose shutters drop into a counter and lift into a roof, on either side of the door */
function stalls(c: BCtx, dt: number, dw: number, d: number): void {
  const f = c.front, id = `nw.shop${trade(c)}`, { w, h } = asz(id), T = surf(c, c.trim), B = surf(c, wood(mul(PAINT[c.ch.accent], boarded(c) && !pale(c) ? 0.4 : 0.55))), y = c.base + 0.8;
  const runs: [number, number][] = c.doorF === f ? [[0.1, dt - dw / 2 - 0.14], [dt + dw / 2 + 0.14, f.len - 0.1]] : [[0.1, f.len - 0.1]];
  for (const [a, b] of runs) for (let i = 0, n = Math.floor((b - a + 0.1) / (w + 0.1)); i < n; i++) {
    const t = a + ((i + 0.5) * (b - a)) / n;
    fbox(T, f, t - w / 2 - 0.07, t + w / 2 + 0.07, y - 0.06, y + h + 0.07, d, d + 0.06);
    adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f, t, y + h / 2, d + 0.065), f.n, id);
    fbox(B, f, t - w / 2, t + w / 2, y - 0.07, y, d + 0.06, d + 0.46, { skip: { bottom: false } });
    for (const s of [-1, 1]) strut(T, fp(f, t + s * (w / 2 - 0.12), y - 0.42, d + 0.06), fp(f, t + s * (w / 2 - 0.12), y - 0.08, d + 0.38), 0.06);
    const p = (s: number, q: number, e: number) => fp(f, t + s * (w / 2 + 0.02), y + h + q, d + e);
    B.quadW(p(-1, 0.04, 0.46), p(1, 0.04, 0.46), p(1, 0.26, 0.04), p(-1, 0.26, 0.04), f.u, f.n, 0, 0, [f.n[0] * 0.4, 1, f.n[2] * 0.4]);
    fbox(B, f, t - w / 2 - 0.02, t + w / 2 + 0.02, y + h - 0.02, y + h + 0.04, d + 0.42, d + 0.46);
  }
}
/** what a shop deals in: read from its name, otherwise from the variant. 0 cloth, 1 salt cod and barrels, 2 ironware, 3 furs */
function trade(c: BCtx): 0 | 1 | 2 | 3 {
  const s = c.b.name ?? '';
  return /布|呢|绸|丝|棉|衣/.test(s) ? 0 : /鱼|鳕|盐|酒|糖|粮|米|杂/.test(s) ? 1 : /铁|刀|斧|锅|五金|船具|锚/.test(s) ? 2 : /皮|毛|裘|狸|烟|草|靛/.test(s) ? 3 : (c.ch.tint as 0 | 1 | 2 | 3);
}

/** the meeting house has two rows of small windows like any big house; a church has tall ones and a tower */
function churchOpenings(c: BCtx): void {
  const lit = () => c.b.litWindows && c.r() < 0.8, meeting = c.b.roof === 'hip', f0 = c.front, s = steepleSide(c.b), fr = boarded(c) && !pale(c) ? c.trim : CHALK, h = c.H - c.base, wall = boarded(c) ? 0.03 : 0, dw = asz('nw.hall').w;
  const dt = c.doorF === f0 && s ? f0.len / 2 : c.doorT, d = c.doorF === f0 && s ? 0.14 : 0;
  doorAt(c, c.doorF, dt, { id: 'nw.hall', frame: fr, step: FIELD, tint: mul(PAINT[c.ch.accent], 1.1), d: d + wall, pad: 0.1 });
  const y = c.base + asz('nw.hall').h + 0.14;
  if (!meeting && !s) windowAt(c, f0, f0.len / 2, c.H + 0.55, { id: 'nw.win', lit: c.b.litWindows, frame: fr, pad: 0.06, d: wall });
  if (meeting) { fbox(surf(c, fr), c.doorF, dt - 1.05, dt + 1.05, y, y + 0.12, 0, 0.5); for (const e of [-1, 1]) fbox(surf(c, fr), c.doorF, dt + e * 0.9 - 0.06, dt + e * 0.9 + 0.06, y - 0.34, y, 0, 0.36); }
  else pediment(c, c.doorF, dt - 1.0, dt + 1.0, y + 0.1, 0.42, d + 0.24, fr);
  for (const f of [c.F.south, c.F.east, c.F.west]) for (const t of bays(f.len, meeting ? 1.65 : 1.9, 0.45)) {
    if (!meeting && f === f0 && Math.abs(t - f.len / 2) < s / 2 + 0.5) continue;
    const atDoor = f === c.doorF && Math.abs(t - dt) < dw / 2 + 0.6;
    if (meeting) { for (const [k, q] of [0.3, 0.76].entries()) if (!(atDoor && !k)) windowAt(c, f, t, c.base + h * q, { id: 'nw.win', lit: lit(), frame: fr, pad: 0.06, d: wall }); }
    else if (!atDoor) windowAt(c, f, t, c.base + h * 0.54, { id: h > 3 ? 'en.arch' : 'nw.win', lit: f === f0 ? c.b.litWindows : lit(), frame: fr, pad: 0.08, d: wall, sill: fr });
  }
}

// ---------------- roofs ----------------
const mix3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/**
 * One slope: a-b along the eaves (left to right seen from outside), d-c along the top. Shingles are drawn in
 * courses that lap: the `wood` grain runs down the slope, its splits squeezed to a hand's width, each butt a
 * little proud of the course below and a line of shadow under it. Red tiles take their own texture.
 */
function slope(c: BCtx, a: V3, b: V3, cc: V3, d: V3, plain = false, S = shingle(c)): void {
  const u = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), m0 = mix3(a, b, 0.5), m1 = mix3(d, cc, 0.5), up: V3 = [m1[0] - m0[0], m1[1] - m0[1], m1[2] - m0[2]], k = up[0] * u[0] + up[1] * u[1] + up[2] * u[2];
  const v: V3 = [up[0] - u[0] * k, up[1] - u[1] * k, up[2] - u[2] * k], L = Math.hypot(...v), vn = norm(v), n = norm(cross(u, vn)), g = surf(c, S);
  if (S.mat !== 'wood' || plain) return g.quadW(a, b, cc, d, u, vn, 0, 0, n, [0.84, 0.84, 1, 1]);
  const rows = Math.max(1, Math.round(L / 0.3)), W = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), r = rng(hashString(c.b.id) ^ Math.round((a[0] * 13 + a[2] * 7 + a[1] * 3) * 16)), out = (p: V3, h: number): V3 => [p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h];
  for (let i = 0; i < rows; i++) {
    const t0 = i / rows, t1 = (i + 1) / rows, tm = t1 - Math.min(0.4 / rows, 0.0625 / L), P0 = mix3(a, d, t0), Q0 = mix3(b, cc, t0), Pm = mix3(a, d, tm), Qm = mix3(b, cc, tm), tn = i < rows - 1 ? t1 + 0.05 / L : 1, P1 = mix3(a, d, tn), Q1 = mix3(b, cc, tn); // the shadow runs on under the next butt
    const cuts = W > 4 ? [0, 0.12 + r() * 0.2, 0.42 + r() * 0.16, 0.7 + r() * 0.2, 1] : W > 2 ? [0, 0.3 + r() * 0.4, 1] : [0, 1], age = 0.78 + 0.22 * Math.min(1, t0 * 1.6 + 0.2);
    for (let j = 0; j < cuts.length - 1; j++) {
      const [e, f] = [cuts[j], cuts[j + 1]], s = age * (0.76 + r() * 0.42), u0 = Math.floor(r() * 16) / 8, v0 = Math.floor(r() * 16) / 16, U = (q: number): number => u0 + q * W * 2;
      const face = (l0: V3, r0: V3, l1: V3, r1: V3, h0: number, h1: number, k0: number, y0: number, y1: number) => g.quad(out(mix3(l0, r0, e), h0), out(mix3(l0, r0, f), h0), out(mix3(l1, r1, f), h1), out(mix3(l1, r1, e), h1), [[U(e), y0], [U(f), y0], [U(f), y1], [U(e), y1]], n, [k0 * 1.06, k0 * 1.06, k0 * 0.96, k0 * 0.96]);
      face(P0, Q0, Pm, Qm, 0.04, 0.012, s, v0, v0 + L / rows);
      face(Pm, Qm, P1, Q1, 0.012, 0.008, s * 0.42, v0, v0 + 0.06);
    }
  }
}
const dim = (S: Surface, k: number): Surface => ({ mat: S.mat, tint: mul(S.tint ?? WHITE, k) });
const ridgeOf = (c: BCtx): Surface => dim(shingle(c), shingle(c).mat === 'wood' ? 0.72 : 1);
/** a roof whose two sides follow an outline of any number of slopes */
function slopes(c: BCtx, R: Rect, line: readonly [number, number][], alongX: boolean, over: number): void {
  const U = surf(c, OLD), e = over > 0 ? 0.16 : 0, a0 = (alongX ? R.x0 : R.z0) - e, a1 = (alongX ? R.x1 : R.z1) + e, TH = 0.11;
  const M = (a: number, y: number, q: number): V3 => (alongX ? [a, y, q] : [q, y, a]), U1: V3 = alongX ? [1, 0, 0] : [0, 0, 1];
  const run = line.filter((p, i) => !(i === line.length - 1 && Math.abs(p[0] - line[i - 1][0]) < 1e-6)).map((p): [number, number] => [p[0], p[1]]), n = run.length - 1;
  // eaves: the outer slopes carry on past the wall
  for (const [i, j] of [[0, 1], [n, n - 1]]) { const k = (run[j][1] - run[i][1]) / (run[j][0] - run[i][0]), s = i ? 1 : -1; run[i] = [run[i][0] + s * over, run[i][1] + s * over * k]; }
  for (let i = 0; i < n; i++) {
    const [p, yp] = run[i], [q, yq] = run[i + 1], L = Math.hypot(q - p, yq - yp), up = yq > yp ? 1 : -1, v = M(0, (up * (yq - yp)) / L, (up * (q - p)) / L), nn = M(0, q - p, -(yq - yp) * 1);
    // corners run left to right as seen from outside, eaves first
    const lo = up > 0 ? [yp, p] : [yq, q], hi = up > 0 ? [yq, q] : [yp, p], flip = (alongX ? 1 : -1) * up > 0, [l, e1] = flip ? [a1, a0] : [a0, a1];
    slope(c, M(l, lo[0], lo[1]), M(e1, lo[0], lo[1]), M(e1, hi[0], hi[1]), M(l, hi[0], hi[1]), alongX && up > 0, n === 4 && (i === 0 || i === 3) ? dim(shingle(c), 0.74) : shingle(c));
    U.quadW(M(a0, yp - TH, p), M(a1, yp - TH, p), M(a1, yq - TH, q), M(a0, yq - TH, q), U1, v, 0, 0, [-nn[0], -nn[1], -nn[2]], [0.5, 0.5, 0.5, 0.5]);
    for (const [a, s] of [[a0, -1], [a1, 1]]) surf(c, c.trim).quad(M(a, yp - TH - 0.05, p), M(a, yq - TH - 0.05, q), M(a, yq, q), M(a, yp, p), [[0.1, 0], [0.1, L], [0.26, L], [0.26, 0]], alongX ? [s, 0, 0] : [0, 0, s]);
  }
  // a roof in two slopes: the upper one drips over the lower
  if (n === 4) for (const i of [1, 3]) { const [q, y] = run[i], s = i === 1 ? -1 : 1, P = M(a0 - 0.02, y - 0.1, Math.min(q, q + s * 0.12)), Q = M(a1 + 0.02, y + 0.045, Math.max(q, q + s * 0.12)); box(surf(c, ridgeOf(c)), P, Q, { skip: { bottom: false } }); }
  for (const [i, s] of [[0, -1], [n, 1]]) U.quadW(M(a0, run[i][1] - TH, run[i][0]), M(a1, run[i][1] - TH, run[i][0]), M(a1, run[i][1], run[i][0]), M(a0, run[i][1], run[i][0]), U1, [0, 1, 0], 0, 0, alongX ? [0, 0, s] : [s, 0, 0]);
  const top = line.reduce((a, b) => (b[1] > a[1] ? b : a)), A = M(a0 - 0.02, top[1] - 0.12, top[0] - 0.1), B = M(a1 + 0.02, top[1] + 0.05, top[0] + 0.1);
  box(surf(c, ridgeOf(c)), [Math.min(A[0], B[0]), A[1], Math.min(A[2], B[2])], [Math.max(A[0], B[0]), B[1], Math.max(A[2], B[2])]);
  c.ridge = { y: top[1], alongX, a0: a0 + e, a1: a1 - e, cm: top[0] };
  c.roofTop = Math.max(c.roofTop, top[1]);
}
const roof: StyleParts['roof'] = {
  gable: (c) => {
    if (noteOf(c.b) && noteOf(c.b)?.form !== 'salt') return;
    const P = profile(c.b, c.H), R = roofRect(c.b), j = jettyOf(c.b);
    slopes(c, R, P.line, P.alongX, c.b.kind === 'temple' || c.b.kind === 'warehouse' ? 0.14 : 0.2);
    for (const f of P.alongX ? [c.F.east, c.F.west] : [c.F.south, c.F.north]) gableWall(c, f, onFace(c, f, P.line), c.H, f === c.front ? (twoTier(c) ? 0 : Math.max(j.front, j.round)) : j.round);
    if (isGambrel(c.b) && P.alongX) dormers(c, P.line);
    gables(c);
  },
  hip: (c) => {
    if (noteOf(c.b)) return;
    const S = section(c.b), R = roofRect(c.b), top = c.H + S.top, alongX = R.x1 - R.x0 >= R.z1 - R.z0, a0 = (alongX ? R.x0 : R.z0) + S.half, a1 = (alongX ? R.x1 : R.z1) - S.half;
    hipRoof(c, R, c.H, S.half - S.deck, S.pitch, NW.over, S.deck > 0);
    c.ridge = { y: top, alongX, a0, a1, cm: alongX ? (R.z0 + R.z1) / 2 : (R.x0 + R.x1) / 2 };
    c.roofTop = Math.max(c.roofTop, top);
    if (c.b.kind === 'palace') hipDormers(c, S.pitch);
    gables(c);
  },
  shed: (c) => {
    if (noteOf(c.b)) return;
    const p = NW.shed.pitch, o = c.feats.has('crenellated') ? -0.24 : NW.shed.over, e = o > 0 ? 0.14 : 0, D = c.z1 - c.z0, hi = c.H + (D + o) * p, lo = c.H - o * p, line: [number, number][] = [[c.z0, c.H], [c.z0, c.H + D * p], [c.z1, c.H]], U = surf(c, OLD);
    slope(c, [c.x0 - e, lo, c.z1 + o], [c.x1 + e, lo, c.z1 + o], [c.x1 + e, hi, c.z0 - o], [c.x0 - e, hi, c.z0 - o]);
    for (const f of [c.F.east, c.F.west]) { gableWall(c, f, onFace(c, f, line), c.H, 0); const w = f.side === 'west', t = (z: number) => (w ? z - c.z0 : c.z1 - z); rake(c, f, t(w ? c.z0 - o : c.z1 + o), w ? hi : lo, t(w ? c.z1 + o : c.z0 - o), w ? lo : hi, e, 0.16, c.trim); }
    fquad(surf(c, c.wall), c.F.north, 0, c.x1 - c.x0, c.H, c.H + D * p, 0, c.base);
    U.quadW([c.x1 + e, lo - 0.1, c.z1 + o], [c.x0 - e, lo - 0.1, c.z1 + o], [c.x0 - e, hi - 0.1, c.z0 - o], [c.x1 + e, hi - 0.1, c.z0 - o], [1, 0, 0], [0, 0, 1], 0, 0, [0, -1, 0], [0.5, 0.5, 0.5, 0.5]);
    fbox(U, c.F.south, -e, c.x1 - c.x0 + e, lo - 0.12, lo + 0.01, o - 0.04, o);
    c.ridge = null;
    c.roofTop = Math.max(c.roofTop, hi);
  },
  flat: (c) => {
    if (noteOf(c.b)) return;
    surf(c, wood([0.4, 0.36, 0.32])).quadW([c.x0, c.H, c.z1], [c.x1, c.H, c.z1], [c.x1, c.H, c.z0], [c.x0, c.H, c.z0], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0], [0.8, 0.8, 0.8, 0.8]);
    c.parapetTop = c.H + NW.parapet;
  },
  dome: () => {}, // prepare() turns domes into hipped roofs
};
/** a hipped roof on walls of height H, up to a ridge or cut off flat for a railed platform */
function hipRoof(c: BCtx, R: Rect, H: number, inset: number, pitch: number, o: number, deck: boolean): void {
  const U = surf(c, c.trim), D = surf(c, OLD), ye = H - o * pitch, top = H + inset * pitch, F = facesOf(R.x0, R.z0, R.x1, R.z1), cap = surf(c, ridgeOf(c));
  for (const f of Object.values(F)) {
    slope(c, fp(f, -o, ye, o), fp(f, f.len + o, ye, o), fp(f, f.len - inset, top, -inset), fp(f, inset, top, -inset), f.side === 'north');
    fquad(U, f, -o, f.len + o, ye - 0.12, ye, o, 0);
    D.quadW(fp(f, f.len + o, ye - 0.1, o), fp(f, -o, ye - 0.1, o), fp(f, 0, ye - 0.1, 0), fp(f, f.len, ye - 0.1, 0), f.u, f.n, 0, 0, [0, -1, 0], [0.5, 0.5, 0.5, 0.5]);
    strut(cap, fp(f, -o, ye + 0.02, o), fp(f, inset, top + 0.02, -inset), 0.13);
    if (!deck) continue;
    fbox(U, f, inset - 0.05, f.len - inset + 0.05, top - 0.1, top + 0.04, -inset - 0.02, -inset + 0.08);
    const a = inset + 0.035, b = f.len - inset - 0.035, n = Math.max(1, Math.round((b - a) / 0.22));
    for (let i = 0; i <= n; i++) { const t = a + ((b - a) * i) / n, w = i % n ? 0.022 : 0.05; fbox(U, f, t - w, t + w, top, top + NW.rail - (i % n ? 0.06 : -0.08), -inset - 0.035 - w, -inset - 0.035 + w); }
  }
  if (deck) { const i = inset - 0.02; surf(c, wood([0.5, 0.44, 0.38])).quadW([R.x0 + i, top, R.z1 - i], [R.x1 - i, top, R.z1 - i], [R.x1 - i, top, R.z0 + i], [R.x0 + i, top, R.z0 + i], [0, 0, 1], [1, 0, 0], 0, 0, [0, 1, 0]); }
  else if (Math.abs(R.x1 - R.x0 - (R.z1 - R.z0)) > 0.05) strut(cap, [R.x0 + inset, top + 0.01, R.z0 + inset], [R.x1 - inset, top + 0.01, R.z1 - inset], 0.15);
}
/** the front gables of gabletsOf() */
function gables(c: BCtx): void {
  for (const g of gabletsOf(c.b, c.H)) gablet(c, g);
}
function gablet(c: BCtx, g: Gablet): void {
  const f = c.front, t = g.x - c.x0, d = g.z - c.z1, H = c.H, e = 0.14, o = 0.16;
  gableWall(c, f, [[t - g.half, H], [t, g.top], [t + g.half, H]], H, d);
  for (const s of [-1, 1]) {
    const foot = t + s * (g.half + e), yf = H - e * g.pitch, A = fp(f, foot, yf + 0.01, d + o), B = fp(f, foot, yf + 0.01, d + e), T = fp(f, t, g.top + 0.01, d + o), Q = fp(f, t, g.top + 0.01, d - g.half);
    if (s > 0) slope(c, A, B, Q, T); else slope(c, B, A, T, Q);
    rake(c, f, foot, yf, t, g.top, d + o, 0.16, c.trim);
  }
  const p = fp(f, t, 0, 0);
  box(surf(c, ridgeOf(c)), [p[0] - 0.08, g.top - 0.08, c.z1 + d - g.half], [p[0] + 0.08, g.top + 0.05, c.z1 + d + o + 0.02]);
  const old = boarded(c) && !pale(c), id = old ? 'nw.win' : 'nl.attic';
  if (c.b.kind === 'warehouse') { fbox(surf(c, OLD), f, t - 0.08, t + 0.08, g.top - 0.42, g.top - 0.26, d, d + 0.95); fbox(c.K('iron'), f, t - 0.015, t + 0.015, H - 0.9, g.top - 0.42, d + 0.8, d + 0.83); windowAt(c, f, t, H + 0.5, { id: 'nw.win', lit: false, frame: c.trim, pad: 0.05, d: d + 0.03 }); }
  else if (g.half * g.pitch > 1.1) windowAt(c, f, t, H + g.half * g.pitch * 0.37, { id, lit: c.b.litWindows && c.r() < 0.6, frame: old ? c.trim : CHALK, pad: 0.05, d: d + (boarded(c) ? 0.03 : 0) });
  // the plain eaves board stops the gable from floating
  fbox(surf(c, c.trim), f, t - g.half, t + g.half, H - 0.06, H + 0.06, d, d + 0.06);
}
/** one small dormer standing on the front slope: foot at height y, face at depth d, running back `deep` */
function dormer(c: BCtx, t: number, y: number, d: number, deep: number): void {
  const f = c.front, old = boarded(c) && !pale(c), w = old ? 0.52 : 0.44, h = old ? 0.98 : 0.92, T = surf(c, old ? c.trim : CHALK), S = surf(c, shingle(c)), up = 0.3;
  fbox(surf(c, c.wall.mat === 'enBrick' ? CHALK : c.wall), f, t - w, t + w, y, y + h, d - deep, d);
  fbox(T, f, t - w - 0.05, t + w + 0.05, y + h - 0.06, y + h + 0.02, d - deep, d + 0.06);
  adecal(c.K(c.b.litWindows && c.r() < 0.6 ? 'openLit' : 'open'), fp(f, t, y + h * 0.48, d + 0.004), f.n, old ? 'nw.win' : 'nl.attic');
  const P = (s: number, u: number, q: number) => fp(f, t + s * (w + 0.1), y + h + u, q);
  T.triW(P(-1, 0, d + 0.07), P(1, 0, d + 0.07), P(0, up, d + 0.07), f.u, [0, 1, 0], 0, 0, f.n);
  for (const s of [-1, 1]) S.quadW(P(s, 0, d + 0.1), P(0, up, d + 0.1), P(0, up, d - deep - 0.15), P(s, 0, d - deep), f.n, f.u, 0, 0, [f.u[0] * s, 1.8, f.u[2] * s]);
}
function dormers(c: BCtx, line: readonly [number, number][]): void {
  const f = c.front, rise = line[1][1] - c.H, a = line[1][0] - line[0][0];
  if (rise < 1.45 || f.len < 4) return;
  const n = Math.max(1, Math.round((f.len - 1) / 1.9)), y = c.H + 0.22, d = -(0.22 / rise) * a + 0.02 + (storeys(c) > 1 && !twoTier(c) ? jettyOf(c.b).front : 0);
  for (let i = 0; i < n; i++) dormer(c, 0.5 + ((i + 0.5) * (f.len - 1)) / n, y, d, a + 0.2);
}
function hipDormers(c: BCtx, pitch: number): void {
  const f = c.front, W = f.len;
  if (W < 6 || c.x1 - c.x0 < c.z1 - c.z0) return;
  const g = gabletsOf(c.b, c.H)[0], y = c.H + 0.35, d = -0.35 / pitch - 0.02;
  for (const t of [W * 0.25, W * 0.75]) if (!g || Math.abs(t + c.x0 - g.x) > g.half + 0.6) dormer(c, t, y, d, 1.1 / pitch);
}

// ---------------- pieces ----------------
/** weathercock: too thin to hide anything, so not listed in newworldShape.ts */
function cock(c: BCtx, x: number, z: number, y: number, h = 0.5): void {
  const G = surf(c, GILT);
  box(c.K('iron'), [x - 0.035, y - 0.15, z - 0.035], [x + 0.035, y + h + 0.04, z + 0.035]);
  dome(G, x, z, y, 0.07, 0, 6, 2);
  for (const [a, b, u, v] of [[-0.18, 0.12, 0, 0.13], [0.06, 0.16, 0.1, 0.25], [-0.26, -0.14, 0.06, 0.24]]) box(G, [x + a, y + h + u, z - 0.015], [x + b, y + h + v, z + 0.015]);
  c.roofTop = Math.max(c.roofTop, y + h);
}
/** the pieces of newworldShape.ts with their dressing */
function pieces(c: BCtx): void {
  const all = list(c), T = surf(c, c.trim);
  drawMasses(c, all.filter((m) => !(m.role === 'tower' || (m.role === 'board' && boarded(c)))), roles(c));
  for (const m of all) {
    if (m.t === 'drum') {
      if (m.role === 'lantern') { // eight posts round a dark bell stage
        for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2, x = m.x + Math.cos(a) * m.r0, z = m.z + Math.sin(a) * m.r0, w = 0.035 + m.r0 * 0.05; box(T, [x - w, m.y0, z - w], [x + w, m.y1, z + w]); }
        ring(T, m.x, m.z, m.y0, m.y0 + (m.y1 - m.y0) * 0.26, m.r0 + 0.03, 8, false, Math.PI / 8);
      }
      if (m.r1 === 0) cock(c, m.x, m.z, m.y1 - 0.05);
      continue;
    }
    if (m.t === 'dome') { cock(c, m.x, m.z, m.y0 + m.r * 1.4 - 0.05, 0.42); continue; }
    const F = facesOf(m.x0, m.z0, m.x1, m.z1), w = m.x1 - m.x0, q = m.z1 - m.z0;
    if (m.role === 'stack') {
      const x = (m.x0 + m.x1) / 2, z = (m.z0 + m.z1) / 2;
      box(c.K('iron'), [m.x0 + 0.1, m.y1, m.z0 + 0.1], [m.x1 - 0.1, m.y1 + 0.02, m.z1 - 0.1]);
      for (const f of [F.south, F.east, F.west]) if (f.len > 0.8) for (const t of f.len > 1.2 ? [0.2, 0.5, 0.8] : [0.3, 0.7]) fbox(surf(c, STACK), f, f.len * t - 0.07, f.len * t + 0.07, m.y0, m.y1 - 0.34, 0, 0.05); // the ribbed stacks of the old houses
      c.P.kit.emit({ at: [x, m.y1 + 0.2, z], kind: 'smoke', rate: 3 });
    } else if (m.role === 'tower' || (m.role === 'board' && boarded(c))) {
      for (const f of Object.values(F)) skin(c, f, 0, f.len, m.y0, m.y1, 0);
      surf(c, OLD).quadW([m.x0, m.y1, m.z1], [m.x1, m.y1, m.z1], [m.x1, m.y1, m.z0], [m.x0, m.y1, m.z0], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
      for (const f of [F.south, F.east, F.west]) for (const t of [0, f.len - 0.1]) fbox(T, f, t, t + 0.1, m.y0, m.y1, 0, 0.05);
      if (m.role === 'tower') towerFace(c, [F.south, F.east, F.west], m.y1, w);
      else if (w > 1.6 && q > 1.6) for (const f of [F.south, F.east, F.west]) { // fighting top of a garrison tower
        fbox(T, f, -0.02, f.len + 0.02, m.y0 - 0.02, m.y0 + 0.12, 0, 0.06);
        for (const t of bays(f.len, 1.0, 0.2)) adecal(c.K('open'), fp(f, t, (m.y0 + m.y1) / 2 + 0.1, 0.04), f.n, 'ar.slit');
      }
    }
  }
}
/** belfry openings and a small window or the clock on a church tower */
function towerFace(c: BCtx, F: Face[], y1: number, w: number): void {
  const wall = boarded(c) ? 0.03 : 0;
  for (const f of F) {
    fbox(surf(c, c.trim), f, 0, f.len, y1 - 1.9, y1 - 1.78, 0, 0.08);
    for (const t of w > 2.2 ? [f.len / 2 - 0.5, f.len / 2 + 0.5] : [f.len / 2]) windowAt(c, f, t, y1 - 0.92, { id: 'en.louvre', lit: false, frame: c.trim, pad: 0.05, d: wall });
  }
  if (y1 - c.base > 5.6) windowAt(c, F[0], F[0].len / 2, y1 - 2.7, { id: 'nw.win', lit: c.b.litWindows, frame: c.trim, pad: 0.05, d: wall });
}

// ---------------- features ----------------
const SIGNS: Partial<Record<BuildingKind, string>> = { tavern: 'nw.sign.cod', inn: 'sign.en.inn', harbor: 'sign.en.ship', bank: 'sign.en.grain', guild: 'nw.sign.beaver', market: 'sign.en.grain', shipyard: 'sign.en.ship', warehouse: 'sign.en.ship' };
/** a painted board swinging on an iron arm (common.ts hangingSign takes only `sign.*` pictures) */
function sign(c: BCtx): void {
  const id = c.b.kind === 'shop' ? ['sign.en.cloth', 'nw.sign.cod', 'nw.sign.axe', 'nw.sign.beaver'][trade(c)] : (SIGNS[c.b.kind] ?? 'sign.en.inn');
  const { w, h } = asz(id), y = c.base + c.fh + 0.3, I = c.K('iron'), side = signFace(c), f = side ?? c.front, d0 = side ? 0 : Math.max(0, storeys(c) > 1 ? frontAt(c, 1) : 0), t = side ? 0.36 : c.front.len - 0.4;
  fbox(I, f, t - 0.025, t + 0.025, y - 0.04, y + 0.02, d0, d0 + (side ? w + 0.25 : 0.42));
  if (side) {
    const o = 0.18 + w / 2;
    c.P.kit.animated({ kind: 'sway', pivot: fp(f, t, y - 0.08, o), axis: norm([f.n[0], 0, f.n[2] + 0.9]), amplitude: SIGN_SWAY, frequency: 0.3, followsWind: true }, () => {
      for (const n of [[0, 0, 1], [0, 0, -1]] as const) adecal(c.K('ornament'), fp(f, t, y - 0.08 - h / 2, o), [...n], id, n[2] < 0, 0.012);
    });
    return;
  }
  const m = t - w / 2 + 0.2;
  fbox(I, f, m - w / 2, m + w / 2 + 0.05, y - 0.04, y, d0 + 0.3, d0 + 0.34);
  c.P.kit.animated({ kind: 'sway', pivot: fp(f, m, y - 0.05, d0 + 0.32), axis: norm([f.u[0] * 0.6 + f.n[0] * 0.8, 0, f.u[2] * 0.6 + f.n[2] * 0.8]), amplitude: SIGN_SWAY * 0.8, frequency: 0.3, followsWind: true }, () => adecal(c.K('ornament'), fp(f, m, y - 0.06 - h / 2, d0 + 0.32), f.n, id, false, 0.01));
}
/** a hung gallery under a lean-to roof along the upper floor */
function balcony(c: BCtx): void {
  if (noteOf(c.b) || storeys(c) < 2 || twoTier(c) || c.b.kind === 'temple' || c.b.kind === 'market') return;
  const f = c.front, P = surf(c, pale(c) || c.b.wall === 'brick' ? CHALK : c.trim), y = c.base + c.fh, top = Math.min(c.H - 0.2, y + 2.3), d0 = Math.max(0, frontAt(c, 1)), d = d0 + 0.85;
  fbox(surf(c, wood([0.6, 0.5, 0.4])), f, 0, f.len, y - 0.1, y, d0, d + 0.04, { skip: { bottom: false } });
  for (const t of postsAlong(c, f, 0.1)) {
    strut(P, fp(f, t, y - 0.75, d0), fp(f, t, y - 0.08, d - 0.1), 0.1);
    fbox(P, f, t - 0.055, t + 0.055, y, top - 0.38, d - 0.11, d);
  }
  fbox(P, f, 0, f.len, top - 0.5, top - 0.36, d - 0.12, d + 0.02);
  railing(P, f, 0.1, f.len - 0.1, y, 0.72, d - 0.055);
  for (const s of [0.02, f.len - 0.02]) { const e: Face = { side: s < 1 ? 'west' : 'east', a: fp(f, s, 0, s < 1 ? d0 : d), u: s < 1 ? f.n : [-f.n[0], 0, -f.n[2]], n: s < 1 ? [-1, 0, 0] : [1, 0, 0], len: d - d0 }; railing(P, e, 0.02, d - d0 - 0.06, y, 0.72, -0.05); }
  slope(c, fp(f, -0.12, top - 0.46, d + 0.18), fp(f, f.len + 0.12, top - 0.46, d + 0.18), fp(f, f.len + 0.12, top, d0), fp(f, -0.12, top, d0));
  fquad(P, f, -0.12, f.len + 0.12, top - 0.55, top - 0.46, d + 0.18, 0);
}
const features: StyleParts['features'] = {
  arcade: () => {}, // built by the shell
  belltower: () => {}, // newworldShape.ts pieces, drawn once in the kinds step
  balcony,
  crenellated: () => {}, // a garrison house: jettied all round, loopholes below
  chimney: () => {}, // the stack and the gambrel roof come from newworldShape.ts
  sign,
};

// ---------------- odd structures ----------------
/** the hull and its shed */
function shipyard(c: BCtx): void {
  const k = yard(c.b, c.base), T = surf(c, OLD), W = c.x1 - c.x0, mid = c.z0 + k.ds / 2, dirt = surf(c, { mat: 'earth', tint: WHITE });
  dirt.quadW([c.x0, k.foot, c.z1], [c.x1, k.foot, c.z1], [c.x1, k.foot, c.z0], [c.x0, k.foot, c.z0], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0], [1, 1, 0.7, 0.7]);
  for (const f of Object.values(c.F)) fquad(surf(c, { mat: 'earthSide', tint: WHITE }), f, 0, f.len, c.base - 0.3, k.foot, 0, c.base);
  // the shed: boarded at the back and the ends, open to the yard
  const R: Rect = { x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z0 + k.ds }, F = facesOf(R.x0, R.z0, R.x1, R.z1), line: [number, number][] = [[R.z0, k.eave], [mid, k.top], [R.z1, k.eave]];
  slopes(c, R, line, true, NW.yardOver);
  for (const f of [F.north, F.east, F.west]) boards(c, planking(c), f, c.base - 0.2, k.eave, 0, () => [0, f.len]);
  for (const f of [F.east, F.west]) { const l = f.side === 'west' ? line.map(([z, y]): [number, number] => [z - R.z0, y]) : line.map(([z, y]): [number, number] => [R.z1 - z, y]).reverse(); boards(c, planking(c), f, k.eave, k.top - 0.02, 0, (y) => runAt(l, Math.min(y, k.top - 0.02))); }
  boards(c, wood([0.26, 0.2, 0.16]), { ...F.south, a: [R.x0, 0, R.z0 + 0.1] }, k.foot, k.eave, 0, () => [0, W]);
  const n = Math.max(2, Math.round(W / 2.4));
  for (let i = 0; i <= n; i++) {
    const t = 0.12 + ((W - 0.24) * i) / n;
    fbox(T, F.south, t - 0.11, t + 0.11, k.foot - 0.1, k.eave, -0.24, 0);
    for (const s of [-1, 1]) if (t + s * 0.7 > 0 && t + s * 0.7 < W) strut(T, fp(F.south, t + s * 0.08, k.eave - 0.85, -0.12), fp(F.south, t + s * 0.62, k.eave - 0.16, -0.12), 0.1);
  }
  fbox(T, F.south, 0, W, k.eave - 0.2, k.eave, -0.24, 0.02);
  // a bench, planks and a sawn log in the shade
  box(surf(c, RAW), [c.x0 + 0.6, k.foot + 0.6, R.z1 - 0.75], [c.x0 + 2.0, k.foot + 0.7, R.z1 - 0.35]);
  for (const x of [c.x0 + 0.7, c.x0 + 1.85]) box(T, [x, k.foot, R.z1 - 0.7], [x + 0.1, k.foot + 0.6, R.z1 - 0.4]);
  for (let i = 0; i < 4; i++) box(surf(c, wood([0.9 - i * 0.06, 0.66 - i * 0.05, 0.4])), [c.x1 - 2.4 + i * 0.05, k.foot + i * 0.13, R.z1 - 0.95], [c.x1 - 0.5 + i * 0.04, k.foot + 0.12 + i * 0.13, R.z1 - 0.3]);
  if (!k.hull) return;
  hull(c, k.hull, k.foot);
}
function hull(c: BCtx, h: NonNullable<ReturnType<typeof yard>['hull']>, foot: number): void {
  const N = surf(c, RAW), T = surf(c, OLD), P = surf(c, wood([0.8, 0.56, 0.33])), L = h.x1 - h.x0, X = (u: number) => h.x0 + L * u;
  // keel on blocks, stem and sternpost
  for (let i = 0; i < 5; i++) { const x = X(0.1 + i * 0.19); box(T, [x - 0.14, foot, h.z - 0.24], [x + 0.14, h.keel - 0.08, h.z + 0.24]); }
  box(N, [X(0.03), h.keel - 0.08, h.z - 0.08], [X(0.93), h.keel + 0.1, h.z + 0.08], { skip: { bottom: false } });
  const stem: V3[] = [[X(0.9), h.keel, h.z], [X(0.97), h.keel + h.deep * 0.4, h.z], [X(1), hullAt(h, 1).rail + 0.28, h.z]];
  for (let i = 0; i < 2; i++) strut(N, stem[i], stem[i + 1], 0.17);
  strut(N, [X(0.05), h.keel, h.z], [X(0.005), hullAt(h, 0).rail + 0.15, h.z], 0.16);
  /** a point on the frame at station u: q = 0 the keel, 1 the rail */
  const at = (u: number, q: number, s: number, out = 0): V3 => { const a = hullAt(h, u), b = q * Math.PI * 0.5, w = u > 0.8 ? 0.55 : 1; return [X(u) + (u > 0.9 ? 0.02 : 0), h.keel + (a.rail - h.keel) * (1 - Math.cos(b)) ** (0.75 * w), h.z + s * ((a.half - 0.02) * Math.sin(b) ** (1 / w) + out)]; };
  const { frames: n, beams, stage } = hullTops(h), Q = [0, 0.32, 0.58, 0.8, 1];
  for (let i = 0; i < n; i++) {
    const u = frameAt(i, n);
    for (const s of [-1, 1]) for (let q = 0; q < Q.length - 1; q++) strut(N, at(u, Q[q], s), at(u, Q[q + 1], s), 0.09);
  }
  for (const m of beams) box(N, [m.x - 0.045, m.y - 0.08, h.z - m.half], [m.x + 0.045, m.y, h.z + m.half], { skip: { bottom: false } });
  // battens along the ribs, and the first planks already on
  const band = (g: Geo, q0: number, q1: number, u0: number, u1: number) => { for (const s of [-1, 1]) for (let i = 0; i < 12; i++) { const a = u0 + ((u1 - u0) * i) / 12, b = u0 + ((u1 - u0) * (i + 1)) / 12, p = [at(a, q0, s, 0.055), at(b, q0, s, 0.055), at(b, q1, s, 0.055), at(a, q1, s, 0.055)], uv: [UV, UV, UV, UV] = [[0.1, a * L], [0.1, b * L], [0.35, b * L], [0.35, a * L]]; g.quad(p[0], p[1], p[2], p[3], uv, [0, 0.2, s], [0.9, 0.9, 1, 1]); g.quad(p[0], p[1], p[2], p[3], uv, [0, -0.2, -s], [0.6, 0.6, 0.6, 0.6]); } };
  band(N, 0.955, 1.02, 0.03, 0.96);
  band(N, 0.74, 0.79, 0.03, 0.95);
  for (const [q0, q1, u0, u1] of [[0.16, 0.3, 0.06, 0.9], [0.31, 0.44, 0.06, 0.86], [0.45, 0.57, 0.06, 0.62]]) band(P, q0, q1, u0, u1);
  // staging on poles down the near side, shores against the bilge, a plank up
  const z = stage.z1 - 0.02, m = Math.max(2, Math.round(L / 1.7)), y = stage.y - 0.05;
  for (let i = 0; i <= m; i++) { const x = X(0.08 + (0.8 * i) / m); strut(T, [x, foot, z], [x, y + 0.75, z], 0.07); strut(T, [x, y - 0.04, z + 0.02], [x, y - 0.04, z - 0.3], 0.06); }
  box(surf(c, wood([0.78, 0.6, 0.42])), [stage.x0, y, stage.z0], [stage.x1, stage.y, stage.z1], { skip: { bottom: false } });
  strut(P, [X(0.93), foot + 0.02, z - 0.05], [X(0.66), y, z - 0.1], 0.16);
  for (const u of [0.25, 0.55]) strut(T, [X(u), foot, z - 0.02], at(u, 0.5, 1, 0.05), 0.09);
}
/** the mill: boarded body, roof, trestle, ladder, tail pole and four turning sails */
function postMill(c: BCtx): void {
  const k = mill(c.b, c.base), T = surf(c, OLD), F = facesOf(k.x - k.hw, k.z - k.hd, k.x + k.hw, k.z + k.hd);
  mound(c, k.foot);
  // cross trees, four raking bars, the post
  const low = k.foot + 0.34, r = Math.min(k.hw + 0.55, (c.x1 - c.x0) / 2 - 0.15, (c.z1 - c.z0) / 2 - 0.15);
  for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    box(surf(c, FIELD), [k.x + i * r - 0.18, k.foot - 0.05, k.z + j * r - 0.18], [k.x + i * r + 0.18, low - 0.1, k.z + j * r + 0.18]);
    strut(T, [k.x + i * r, low, k.z + j * r], [k.x + i * 0.12, k.floor - 0.1, k.z + j * 0.12], 0.17);
    if (i > 0) strut(T, [k.x + i * r, low - 0.02, k.z + j * r], [k.x - i * r, low - 0.02, k.z - j * r], 0.19);
  }
  cylinder(T, null, k.x, k.z, low, k.floor, 0.2, 8);
  box(T, [k.x - k.hw, k.floor - 0.12, k.z - k.hd], [k.x + k.hw, k.floor + 0.04, k.z + k.hd], { skip: { bottom: false } });
  for (const f of Object.values(F)) boards(c, planking(c), f, k.floor, k.eave, 0, () => [0, f.len]);
  const line: [number, number][] = [[k.x - k.hw, k.eave], [k.x, k.top], [k.x + k.hw, k.eave]];
  slopes(c, { x0: k.x - k.hw, x1: k.x + k.hw, z0: k.z - k.hd, z1: k.z + k.hd }, line, false, 0.12);
  for (const f of [F.south, F.north]) { const l: [number, number][] = [[0, k.eave], [k.hw, k.top], [2 * k.hw, k.eave]]; boards(c, planking(c), f, k.eave, k.top - 0.02, 0, (y) => runAt(l, Math.min(y, k.top - 0.02))); }
  for (const f of [F.south, F.east, F.west]) for (const t of [0, f.len - 0.1]) fbox(T, f, t, t + 0.1, k.floor, k.eave, 0, 0.05);
  windowAt(c, F.south, k.hw, k.floor + 0.75, { id: 'nw.win', lit: c.b.litWindows, frame: c.trim, pad: 0.05, d: 0.03 });
  windowAt(c, F.east, k.hd, (k.floor + k.eave) / 2 + 0.1, { id: 'nw.win', lit: c.b.litWindows, frame: c.trim, pad: 0.05, d: 0.03 });
  // the ladder and the tail pole that turns the mill to the wind
  const zb = k.z - k.hd, end = k.end;
  for (const s of [-0.3, 0.3]) strut(T, [k.x + s, k.floor, zb], [k.x + s, k.foot, end], 0.09);
  for (const r of k.rungs) box(T, [k.x - 0.3, r.y - 0.03, r.z - 0.05], [k.x + 0.3, r.y + 0.02, r.z + 0.05], { skip: { bottom: false } });
  sails(c, k.x, k.hub, k.z + k.hd, k.front, k.sail);
}
function sails(c: BCtx, x: number, y: number, wall: number, z: number, R: number): void {
  box(surf(c, OLD), [x - 0.1, y - 0.1, wall - 0.2], [x + 0.1, y + 0.1, z + 0.02], { skip: { bottom: false } });
  c.P.kit.animated({ kind: 'rotate', pivot: [x, y, z], axis: [0, 0, 1], frequency: 0.05 }, () => {
    const spar = surf(c, OLD), lath = surf(c, wood([0.7, 0.56, 0.42])), cloth = surf(c, { mat: 'limewash', tint: [0.94, 0.88, 0.74] });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4, u: V3 = [Math.cos(a), Math.sin(a), 0], v: V3 = [-Math.sin(a), Math.cos(a), 0];
      const slab = (g: Geo, l0: number, l1: number, s0: number, s1: number, d: number) => {
        const P = (l: number, s: number): V3 => [x + u[0] * l + v[0] * s, y + u[1] * l + v[1] * s, z + d];
        g.quadW(P(l0, s0), P(l1, s0), P(l1, s1), P(l0, s1), v, u, s0, l0, [0, 0, 1]);
        g.quadW(P(l0, s1), P(l1, s1), P(l1, s0), P(l0, s0), v, u, s0, l0, [0, 0, -1]);
      };
      slab(spar, 0, R, -0.06, 0.06, 0.08);
      slab(cloth, 0.6, R - 0.05, 0.06, 0.5, 0.02);
      slab(lath, 0.55, R, 0.48, 0.54, 0.06);
      for (let l = 0.55; l <= R; l += (R - 0.59) / 6) slab(lath, l, l + 0.045, -0.14, 0.52, 0.05);
    }
    box(spar, [x - 0.15, y - 0.15, z - 0.02], [x + 0.15, y + 0.15, z + 0.15]);
  });
}
/** a low mound with a rim of field stones, over the whole footprint */
function mound(c: BCtx, y: number): void {
  box(surf(c, FIELD), [c.x0, c.base - 0.3, c.z0], [c.x1, y - 0.02, c.z1], { v0: c.base, shadeBottom: 0.7 });
  surf(c, { mat: 'grass', tint: WHITE }).quadW([c.x0 + 0.16, y, c.z1 - 0.16], [c.x1 - 0.16, y, c.z1 - 0.16], [c.x1 - 0.16, y, c.z0 + 0.16], [c.x0 + 0.16, y, c.z0 + 0.16], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
  const f = c.doorF, S = surf(c, FIELD);
  if (y - c.base > 0.35) for (let i = 0; i < 2; i++) fbox(S, f, c.doorT - 0.6, c.doorT + 0.6, c.base - 0.2, c.base + (y - c.base) * (i + 1) * 0.36, 0, 0.44 - i * 0.2);
}
/** the beacon that would warn the country: a tall mast with footrests and an iron basket for pitch */
function beaconMast(c: BCtx): void {
  const k = beacon(c.b, c.base), T = surf(c, OLD), I = c.K('iron');
  mound(c, k.foot);
  const n = 6, W = (i: number) => 0.075 - i * 0.004;
  for (let i = 0; i < n; i++) box(T, [k.x - W(i), k.foot + ((k.top - k.foot) * i) / n, k.z - W(i)], [k.x + W(i), k.foot + ((k.top - k.foot) * (i + 1)) / n, k.z + W(i)]);
  const s = Math.min(0.62, (c.x1 - c.x0) / 2 - 0.05);
  for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { strut(T, [k.x + i * s, k.foot, k.z + j * s], [k.x + i * 0.05, k.foot + 1.0, k.z + j * 0.05], 0.11); strut(T, [k.x, k.foot + 0.07, k.z], [k.x + i * s * 1.1, k.foot + 0.07, k.z + j * s * 1.1], 0.14); }
  for (let y = k.foot + 1.3, i = 0; y < k.arm - 0.5; y += 0.42, i++) box(T, [k.x - (i % 2 ? 0.06 : 0.27), y, k.z - 0.02], [k.x + (i % 2 ? 0.27 : 0.06), y + 0.045, k.z + 0.02], { skip: { bottom: false } });
  strut(T, [k.x + 0.05, k.arm - 0.75, k.z], [k.x + k.reach * 0.6, k.arm - 0.08, k.z], 0.07);
  drawMasses(c, list(c), roles(c));
  const bx = k.x + k.reach - 0.12;
  for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) strut(I, [bx + i * 0.3, k.arm - 0.62, k.z + j * 0.3], [bx, k.arm - 0.06, k.z], 0.03);
  dome(surf(c, wood([0.16, 0.11, 0.08])), bx, k.z, k.arm - 0.62, 0.27, 0, 7, 3); // faggots and pitch, unlit
  dome(surf(c, GILT), k.x, k.z, k.top, 0.08, 0, 6, 2);
  c.roofTop = k.top;
}
/** the blockhouse: field stone below, a wider storey of squared logs above, loopholes in both */
function logHouse(c: BCtx): void {
  const k = blockhouse(c.b, c.base), o = k.out, S = surf(c, RUBBLE), T = surf(c, OLD), R: Rect = { x0: c.x0 - o, x1: c.x1 + o, z0: c.z0 - o, z1: c.z1 + o }, U = facesOf(R.x0, R.z0, R.x1, R.z1);
  for (const f of Object.values(c.F)) { fquad(S, f, 0, f.len, c.base - 0.3, c.base + 0.9, 0, c.base, 0.6, 0.92); fquad(S, f, 0, f.len, c.base + 0.9, k.split, 0, c.base, 0.92, 0.8); }
  box(T, [R.x0 - 0.03, k.split - 0.14, R.z0 - 0.03], [R.x1 + 0.03, k.split + 0.06, R.z1 + 0.03], { skip: { bottom: false } });
  for (const f of [c.F.south, c.F.east, c.F.west]) for (let t = 0.3; t < f.len; t += 0.85) fbox(T, f, t - 0.09, t + 0.09, k.split - 0.32, k.split - 0.14, 0, o);
  for (const f of Object.values(U)) {
    boards(c, wood(BOARDS[tone(c.b) === 0 ? 1 : tone(c.b)]), f, k.split + 0.06, k.H, 0, () => [0, f.len], { e: 0.34, lean: 0.012, dark: 0.3, base: k.split + 0.06 });
    if (f.side === 'north') continue;
    for (let y = k.split + 0.06, i = 0; y < k.H - 0.1; y += 0.34, i++) for (const t of [0, f.len]) if ((i % 2 === 0) === (f.side === 'south')) fbox(surf(c, LOG), f, t - (t ? 0.02 : 0.16), t + (t ? 0.16 : 0.02), y + 0.03, Math.min(k.H, y + 0.3), -0.3, 0.02); // notched ends
    for (const t of bays(f.len, 1.25, 0.35)) adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f, t, (k.split + k.H) / 2 + 0.12, 0.03), f.n, 'ar.slit');
  }
  for (const f of [c.F.south, c.F.east, c.F.west]) for (let y = c.base + 1.5; y < k.split - 0.5; y += 2.4) for (const t of bays(f.len, 1.7, 0.3)) if (!(f === c.doorF && Math.abs(t - c.doorT) < 0.95 && y < c.base + 2.4)) adecal(c.K('open'), fp(f, t, y, 0), f.n, 'ar.slit');
  doorAt(c, c.doorF, c.doorT, { id: 'nw.door', frame: OLD, step: FIELD, tint: PAINT[3], pad: 0.12 });
  hipRoof(c, R, k.H, Math.min(R.x1 - R.x0, R.z1 - R.z0) / 2, NW.block.pitch, NW.block.over, false);
  drawMasses(c, list(c), roles(c));
  flagpole(c, (c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2, k.top, 2.4, c.P.port.flag);
}

// ---------------- kinds ----------------
const lamp = (c: BCtx) => {
  const f = c.doorF, d = f === c.front ? frontAt(c, 0) : 0, t = Math.max(0.3, c.doorT - 0.95), y = c.base + 1.95, p = fp(f, t, y, d + 0.32);
  fbox(c.K('iron'), f, t - 0.02, t + 0.02, y + 0.42, y + 0.46, d, d + 0.4);
  box(c.K('lanternGlass'), [p[0] - 0.11, y + 0.1, p[2] - 0.11], [p[0] + 0.11, y + 0.36, p[2] + 0.11], { uv: 'decal' });
  box(c.K('lanternIron'), [p[0] - 0.14, y + 0.36, p[2] - 0.14], [p[0] + 0.14, y + 0.43, p[2] + 0.14]);
};
const crown = (part?: Part): Part => (c) => { pieces(c); part?.(c); };
/** an entrance with some state: a pediment on two posts */
const porch = (c: BCtx) => { if (c.arcade || c.doorF !== c.front) return; const y = c.base + 2.36, t = c.doorT, S = boarded(c) && !pale(c) ? c.trim : CHALK, P = surf(c, S); for (const s of [-1, 1]) fbox(P, c.front, t + s * 0.82 - 0.08, t + s * 0.82 + 0.08, c.base, y, 0, 0.16); pediment(c, c.front, t - 0.95, t + 0.95, y + 0.1, 0.46, 0.34, S); };
const kinds: StyleParts['kinds'] = {
  house: crown(),
  warehouse: crown((c) => {
    // a door over a door up to the hoisting beam in the gable
    const f = c.front, t = f.len / 2, r = c.ridge, paint = mul(PAINT[c.ch.accent], 1.2), d = boarded(c) ? 0.03 : 0;
    for (let k = 1; k < c.floors; k++) { const y = c.base + k * c.fh + 0.08; fbox(surf(c, c.trim), f, t - 0.94, t + 0.94, y - 0.1, y + 1.98, d, d + 0.05); fbox(surf(c, OLD), f, t - 0.98, t + 0.98, y - 0.12, y, d, d + 0.24, { skip: { bottom: false } }); adecal(c.K('open', paint), fp(f, t, y + 0.95, d + 0.055), f.n, 'en.load'); }
    if (r && r.alongX && gabletsOf(c.b, c.H).length) return crates(c, f, [0.5, f.len - 0.5], 2);
    const gable = r && c.b.roof === 'gable', y = gable ? r.y - 0.42 : c.H - 0.36, I = c.K('iron');
    if (gable && r.y - c.H > 1.9) { fbox(surf(c, c.trim), f, t - 0.72, t + 0.72, c.H + 0.04, c.H + 1.78, d, d + 0.05); adecal(c.K('open', paint), fp(f, t, c.H + 0.9, d + 0.055), f.n, 'nl.load'); }
    fbox(surf(c, OLD), f, t - 0.09, t + 0.09, y - 0.09, y + 0.09, 0, 1.05, { skip: { bottom: false } });
    fbox(I, f, t - 0.015, t + 0.015, c.base + 2.7, y - 0.09, 0.86, 0.89);
    fbox(I, f, t - 0.05, t + 0.05, c.base + 2.5, c.base + 2.7, 0.83, 0.92);
    crates(c, f, [0.5, f.len - 0.5], 2);
    if (free(c, c.F.east)) barrels(c, c.F.east, [0.6, 1.35]);
  }),
  market: crown(),
  tavern: crown((c) => { lamp(c); if (!c.arcade) { const f = c.front, t = c.doorT + 1.35; if (c.doorF === f && t + 0.5 < f.len) { fbox(surf(c, RAW), f, t - 0.5, t + 0.5, c.base + 0.4, c.base + 0.47, 0.06, 0.38, { skip: { bottom: false } }); for (const s of [-0.4, 0.4]) fbox(surf(c, OLD), f, t + s - 0.04, t + s + 0.04, c.base, c.base + 0.4, 0.1, 0.34); } } if (c.F.east !== c.doorF && free(c, c.F.east)) barrels(c, c.F.east, [0.6 + c.arcade]); }),
  shipyard: (c) => { shipyard(c); timberStack(c, c.F.east, c.F.east.len * 0.7); },
  harbor: crown((c) => {
    porch(c);
    const r = c.ridge, y = (r ? r.y : c.parapetTop) - 0.1;
    if (!c.feats.has('belltower')) flagpole(c, (c.x0 + c.x1) / 2, r ? (r.alongX ? r.cm : c.z1 - 1) : c.z1 - 0.6, y, 3, c.P.port.flag);
  }),
  inn: crown(lamp),
  bank: crown((c) => { porch(c); lamp(c); }),
  shop: crown(),
  guild: crown(porch),
  palace: crown((c) => { porch(c); lamp(c); }),
  temple: crown(),
  landmark: (c) => { const n = noteOf(c.b); if (n?.form === 'beacon') beaconMast(c); else if (n?.form === 'mill') postMill(c); else logHouse(c); },
};

// ---------------- towers ----------------
function tower(c: BCtx, t: TowerPlan): void {
  const fort = c.feats.has('crenellated');
  for (const f of Object.values(c.F)) skin(c, f, 0, f.len, c.base - 0.3, c.H, 0);
  plinth(c, 0.3, FIELD);
  if (boarded(c)) for (const f of [c.F.south, c.F.east, c.F.west]) for (const p of [0, f.len - 0.11]) fbox(surf(c, c.trim), f, p, p + 0.11, c.base, c.H, 0, 0.05);
  if (t.x1 - t.x0 < c.x1 - c.x0 || t.z1 - t.z0 < c.z1 - c.z0) surf(c, wood([0.4, 0.36, 0.32])).quadW([c.x0, c.H, c.z1], [c.x1, c.H, c.z1], [c.x1, c.H, c.z0], [c.x0, c.H, c.z0], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
  doorAt(c, c.doorF, c.doorT, { id: 'nw.door', frame: c.trim, step: FIELD, tint: PAINT[c.ch.accent], pad: 0.08 });
  for (const f of [c.F.south, c.F.east, c.F.west]) for (let k = 1; k < c.floors - (fort ? 1 : 0); k++) for (const v of bays(f.len, 1.9, 0.3)) {
    const y = c.base + k * c.fh + c.fh * 0.5, d = boarded(c) ? 0.03 : 0;
    if (!fort && k === c.floors - 1) windowAt(c, f, v, y, { id: 'en.louvre', lit: false, frame: c.trim, pad: 0.05, d });
    else windowAt(c, f, v, y, { id: 'nw.win', lit: c.b.litWindows && c.r() < 0.6, frame: c.trim, pad: 0.05, d });
  }
  pieces(c);
}

const parts: StyleParts = {
  surfaces(b: Building, ch) {
    switch (b.wall) {
      case 'brick':
      case 'adobe':
        return { wall: { mat: 'enBrick', tint: BRICKS[ch.tint] }, trim: CHALK };
      case 'stone':
        return { wall: { mat: 'ashlar', tint: [0.84, 0.81, 0.76] }, trim: TRIMS[1] };
      case 'plaster':
        return { wall: { mat: 'limewash', tint: PALES[ch.tint] }, trim: CHALK };
      case 'whitewash':
        return { wall: wood([1.12, 1.1, 1.03]), trim: CHALK };
      case 'timber':
        return { wall: wood(BOARDS[tone(b)]), trim: TRIMS[tone(b)] };
    }
  },
  kindFeatures: { shop: ['sign'], tavern: ['sign'], inn: ['sign'] },
  prepare: newworldShape.prepare,
  shell,
  openings,
  roof,
  features,
  kinds,
  tower,
};

// ---------------- props ----------------
/** a row of sharpened logs from p to q (in cells), tops uneven */
function stakes(P: PortCtx, p: [number, number], q: [number, number], h: number, height: number, seed: number): void {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(L / 0.2)), r = rng(seed);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t, k = 0.72 + r() * 0.4, y = h + height - 0.4 + r() * 0.12, G = P.K('wood', [0.5 * k, 0.4 * k, 0.31 * k]);
    cylinder(G, null, x, z, h - 0.3, y, 0.112, 6);
    cylinder(G, null, x, z, y, y + 0.28, 0.112, 6, 'world', 1, 0.012);
  }
}
/** the stake wall: logs set side by side, a rail along each face, a banquette for the watch behind */
function stakeWall(P: PortCtx, x: number, z: number, h: number): void {
  const L = wallLinks(P, x, z), cx = x + 0.5, cz = z + 0.5, ew = L.e || L.w || !(L.n || L.s), T = P.K('wood', [0.32, 0.25, 0.19]), s = cellSeed(x, z, 5);
  const run = (a: [number, number], b: [number, number], k: number) => {
    stakes(P, a, b, h, 3.8, s + k);
    const alongX = a[1] === b[1];
    for (const y of [0.9, 2.5]) for (const d of [-0.16, 0.16]) box(T, alongX ? [a[0], h + y, a[1] + d - 0.05] : [a[0] + d - 0.05, h + y, a[1]], alongX ? [b[0], h + y + 0.13, a[1] + d + 0.05] : [a[0] + d + 0.05, h + y + 0.13, b[1]], { skip: { bottom: false } });
  };
  if (ew) run([L.w || !L.e ? x : cx - 0.1, cz], [L.e || !L.w ? x + 1 : cx + 0.1, cz], 0);
  if (L.n || L.s) run([cx, L.n ? z : cz - 0.1], [cx, L.s ? z + 1 : cz + 0.1], 1);
}
/** corner tower of the stake wall: log foot, a boarded room leaning out over it, a shingled cap */
function watchTower(P: PortCtx, x: number, z: number, h: number): void {
  const cx = x + 0.5, cz = z + 0.5, T = P.K('wood', [0.3, 0.23, 0.17]), log = P.K('palisade', [0.9, 0.86, 0.8]), S = P.K('wood', SHINGLES.terracotta.tint), W = P.K('wood', [0.5, 0.42, 0.34]);
  box(log, [cx - 0.56, h - 0.3, cz - 0.56], [cx + 0.56, h + 2.6, cz + 0.56], { v0: h, shadeBottom: 0.65 });
  box(T, [cx - 0.82, h + 2.52, cz - 0.82], [cx + 0.82, h + 2.68, cz + 0.82], { skip: { bottom: false } });
  for (const f of Object.values(facesOf(cx - 0.78, cz - 0.78, cx + 0.78, cz + 0.78))) {
    for (let i = 0; i < 5; i++) { const y = h + 2.68 + i * 0.25, k = 0.86 + ((i * 7) % 5) * 0.05; W.quad(fp(f, 0, y, 0.03), fp(f, f.len, y, 0.03), fp(f, f.len, y + 0.19, 0.01), fp(f, 0, y + 0.19, 0.01), [[0.07, 0], [0.07, f.len], [0.26, f.len], [0.26, 0]], f.n, [k, k, k, k]); W.quad(fp(f, 0, y + 0.19, 0.01), fp(f, f.len, y + 0.19, 0.01), fp(f, f.len, y + 0.25, 0.004), fp(f, 0, y + 0.25, 0.004), [[0.07, 0], [0.07, f.len], [0.13, f.len], [0.13, 0]], f.n, [0.34, 0.34, 0.34, 0.34]); }
    for (const t of [0, f.len - 0.1]) fbox(T, f, t, t + 0.1, h + 2.68, h + 3.95, 0, 0.05);
    adecal(P.K('open'), fp(f, f.len / 2, h + 3.35, 0.03), f.n, 'ar.slit');
  }
  const e = 0.98, y = h + 3.88, top = h + 5.05;
  for (const f of Object.values(facesOf(cx - e, cz - e, cx + e, cz + e))) { S.triW(fp(f, 0, y, 0), fp(f, f.len, y, 0), [cx, top, cz], f.u, norm([-f.n[0] * e, top - y, -f.n[2] * e]), 0, 0, [f.n[0], 0.8, f.n[2]]); fquad(T, f, 0, f.len, y - 0.1, y, 0, 0); }
}
/** a town gate of heavy timber: two log piers, a beam with a shingled cap, both leaves folded back */
function townGate(P: PortCtx, x: number, z: number, h: number): void {
  const isGate = (a: number, b: number) => P.propAt(a, b)?.type === 'gate', L = wallLinks(P, x, z), alongX = L.e || L.w || !(L.n || L.s), [dx, dz] = alongX ? [1, 0] : [0, 1];
  if (isGate(x - dx, z - dz)) return; // one frame for a run of gate cells
  let n = 1;
  while (isGate(x + dx * n, z + dz * n)) n++;
  const F = facesOf(alongX ? x : x + 0.1, alongX ? z + 0.1 : z, alongX ? x + n : x + 0.9, alongX ? z + 0.9 : z + n), f = alongX ? F.south : F.east, W = f.len, D = 0.8, T = P.K('wood', [0.32, 0.25, 0.19]), B = P.K('wood', [0.46, 0.36, 0.27]), S = P.K('wood', SHINGLES.terracotta.tint), I = P.K('iron');
  for (const [a, b] of [[-0.42, -0.1], [W + 0.1, W + 0.42]]) { fbox(T, f, a, b, h - 0.3, h + 3.5, -D, 0, { v0: h, shadeBottom: 0.7 }); fbox(T, f, a - 0.05, b + 0.05, h - 0.3, h + 0.35, -D - 0.05, 0.05); }
  fbox(T, f, -0.6, W + 0.6, h + 3.0, h + 3.34, -D + 0.04, -0.04, { skip: { bottom: false } });
  for (const [a, b] of [[-0.1, 0.5], [W + 0.1, W - 0.5]]) for (const d of [-0.12, -D + 0.12]) strut(T, fp(f, a, h + 2.35, d), fp(f, b, h + 3.05, d), 0.13);
  // the watch walk and its little roof
  fbox(B, f, -0.62, W + 0.62, h + 3.34, h + 3.42, -D - 0.12, 0.12, { skip: { bottom: false } });
  for (const t of [-0.45, W + 0.45]) for (const d of [-0.02, -D + 0.02]) fbox(T, f, t - 0.06, t + 0.06, h + 3.42, h + 4.05, d - 0.06, d + 0.06);
  for (const d of [0.02, -D - 0.02]) { fbox(T, f, -0.5, W + 0.5, h + 3.74, h + 3.81, d - 0.04, d + 0.04); }
  const m = -D / 2, o = D / 2 + 0.24, y0 = h + 4.0, y1 = h + 4.62;
  for (const s of [1, -1]) S.quadW(fp(f, -0.7, y0, m + s * o), fp(f, W + 0.7, y0, m + s * o), fp(f, W + 0.7, y1, m), fp(f, -0.7, y1, m), f.u, norm([-f.n[0] * s * o, y1 - y0, -f.n[2] * s * o]), 0, 0, [f.n[0] * s, 1, f.n[2] * s]);
  for (const s of [1, -1]) fbox(T, f, -0.7, W + 0.7, y0 - 0.08, y0, m + s * o - 0.02, m + s * o + 0.02);
  for (const e of [-0.7, W + 0.7]) B.tri(fp(f, e, y0, m + o), fp(f, e, y0, m - o), fp(f, e, y1, m), [[0, 0], [1.2, 0], [0.6, 0.6]], [f.u[0] * Math.sign(e), 0, f.u[2] * Math.sign(e)]);
  // the leaves stand open against the piers, clear of the way
  for (const t of [-0.1, W + 0.02]) { fbox(B, f, t, t + 0.08, h + 0.06, h + 2.6, 0, 0.62, { skip: { bottom: false } }); for (const y of [0.5, 2.1]) fbox(I, f, t - 0.01, t + 0.09, h + y, h + y + 0.1, 0, 0.56); }
  // a tin lantern on each pier
  for (const t of [-0.26, W + 0.26]) { const p = fp(f, t, h + 2.0, 0.16); fbox(I, f, t - 0.02, t + 0.02, h + 2.36, h + 2.4, 0, 0.18); box(P.K('lanternGlass'), [p[0] - 0.09, h + 2.04, p[2] - 0.09], [p[0] + 0.09, h + 2.28, p[2] + 0.09], { uv: 'decal' }); box(P.K('lanternIron'), [p[0] - 0.12, h + 2.28, p[2] - 0.12], [p[0] + 0.12, h + 2.36, p[2] + 0.12]); }
}
/** a paling fence: it follows the edge of a drop, otherwise it runs through the cell to its neighbours */
function palings(P: PortCtx, x: number, z: number, h: number): void {
  const joins = (a: number, b: number) => P.propAt(a, b)?.type === 'balustrade' || isFortification(P.propAt(a, b)) || P.buildingAt(a, b) !== undefined, drops = (a: number, b: number) => P.cell(a, b) === 'water' || P.elev(a, b) < h - 0.45;
  const T = P.K('wood', [0.4, 0.34, 0.28]), seed = rng(cellSeed(x, z, 9)), c = 0.14;
  const run = (ax: number, az: number, bx: number, bz: number, postA: boolean, postB: boolean) => {
    const alongX = az === bz, len = alongX ? bx - ax : bz - az;
    if (len < 0.05) return;
    const B = (g: Geo, u0: number, u1: number, y0: number, y1: number, d0: number, d1: number) => box(g, alongX ? [ax + u0, h + y0, az + d0] : [ax + d0, h + y0, az + u0], alongX ? [ax + u1, h + y1, az + d1] : [ax + d1, h + y1, az + u1], { v0: h, skip: { bottom: y0 < 0.1 } });
    for (const y of [0.24, 0.64]) B(T, 0, len, y, y + 0.08, -0.05, 0.01);
    const n = Math.max(1, Math.round(len / 0.167));
    for (let i = 0; i < n; i++) {
      const u = ((i + 0.5) * len) / n, k = 0.84 + seed() * 0.3, G = P.K('wood', [0.98 * k, 0.94 * k, 0.86 * k]), y = 0.76 + seed() * 0.03;
      B(G, u - 0.05, u + 0.05, 0.05, y, 0.01, 0.045);
      const q = (s: number, v: number, d: number): V3 => (alongX ? [ax + u + s * 0.05, h + v, az + d] : [ax + d, h + v, az + u + s * 0.05]);
      G.tri(q(-1, y, 0.045), q(1, y, 0.045), q(0, 0.88, 0.045), [[0.1, 0], [0.2, 0], [0.15, 0.1]], alongX ? [0, 0, 1] : [1, 0, 0]);
      G.tri(q(1, y, 0.01), q(-1, y, 0.01), q(0, 0.88, 0.01), [[0.1, 0], [0.2, 0], [0.15, 0.1]], alongX ? [0, 0, -1] : [-1, 0, 0]);
    }
    for (const [on, u] of [[postA, 0.07], [postB, len - 0.07]] as const) if (on) { B(T, u - 0.07, u + 0.07, -0.25, 0.92, -0.09, 0.05); }
  };
  const n = drops(x, z - 1), s = drops(x, z + 1), e = drops(x + 1, z), w = drops(x - 1, z);
  if (n || s || e || w) {
    for (const [on, zz] of [[n, z + c], [s, z + 1 - c]] as const) if (on) run(w ? x + c : x, zz, e ? x + 1 - c : x + 1, zz, w || !joins(x - 1, z), e || !joins(x + 1, z));
    for (const [on, xx] of [[w, x + c], [e, x + 1 - c]] as const) if (on) run(xx, n ? z + c : z, xx, s ? z + 1 - c : z + 1, n || !joins(x, z - 1), s || !joins(x, z + 1));
    return;
  }
  const N = joins(x, z - 1), S = joins(x, z + 1), E = joins(x + 1, z), W = joins(x - 1, z), m = 0.5;
  if (E || W || !(N || S)) run(W || !E ? x : x + m, z + m, E || !W ? x + 1 : x + m, z + m, !W, !E);
  if (N || S) run(x + m, N ? z : z + m, x + m, S ? z + 1 : z + m, !N, !S);
}
/** a tin lantern hung from a wooden post */
function lantern(P: PortCtx, cx: number, cz: number, h: number): void {
  const T = P.K('wood', [0.32, 0.25, 0.19]), I = P.K('lanternIron');
  box(T, [cx - 0.16, h, cz - 0.16], [cx + 0.16, h + 0.16, cz + 0.16]);
  box(T, [cx - 0.07, h + 0.16, cz - 0.07], [cx + 0.07, h + 2.75, cz + 0.07]);
  box(T, [cx - 0.07, h + 2.52, cz - 0.05], [cx + 0.52, h + 2.62, cz + 0.05], { skip: { bottom: false } });
  strut(T, [cx + 0.03, h + 2.1, cz], [cx + 0.34, h + 2.54, cz], 0.07);
  const x = cx + 0.38, y = h + 1.95;
  box(P.K('iron'), [x - 0.012, y + 0.5, cz - 0.012], [x + 0.012, y + 0.6, cz + 0.012]);
  box(I, [x - 0.15, y - 0.04, cz - 0.15], [x + 0.15, y, cz + 0.15], { skip: { bottom: false } });
  box(P.K('lanternGlass'), [x - 0.13, y, cz - 0.13], [x + 0.13, y + 0.34, cz + 0.13], { uv: 'decal' });
  cylinder(I, null, x, cz, y + 0.34, y + 0.52, 0.19, 8, 'world', 1, 0.03);
  P.lanterns.push(new THREE.Vector3(x, y + 0.17, cz));
}
/** a well worked by a sweep: a boarded curb, a forked post, a long pole with a stone on its tail */
function well(P: PortCtx, cx: number, cz: number, h: number): void {
  const T = P.K('wood', [0.34, 0.27, 0.2]), B = P.K('wood', [0.56, 0.47, 0.38]), x = cx + 0.16, s = 0.3;
  for (const f of Object.values(facesOf(x - s, cz - s, x + s, cz + s))) { fbox(B, f, 0, f.len, h - 0.1, h + 0.72, -0.07, 0); for (const y of [0.22, 0.46]) fbox(T, f, 0, f.len, h + y, h + y + 0.03, 0, 0.006); }
  for (const f of Object.values(facesOf(x - s, cz - s, x + s, cz + s))) fbox(T, f, -0.04, f.len + 0.04, h + 0.72, h + 0.79, -0.1, 0.04);
  P.K('pool').quadW([x - s, h + 0.45, cz + s], [x + s, h + 0.45, cz + s], [x + s, h + 0.45, cz - s], [x - s, h + 0.45, cz - s], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
  // the fork stands behind the curb; pole tip over the water, tail weighted
  const px = cx - 0.36, pz = cz - 0.1, y = h + 1.95;
  strut(T, [px, h - 0.1, pz], [px, y - 0.18, pz], 0.14);
  for (const d of [-0.1, 0.1]) strut(T, [px, y - 0.24, pz], [px, y + 0.14, pz + d], 0.07);
  const tip: V3 = [x, y + 0.78, cz], k = 1.15, tail: V3 = [px - (x - px) * k, y - 0.78 * k, pz - (cz - pz) * k];
  strut(T, tail, tip, 0.085);
  box(P.K('ashlar', FIELD.tint), [tail[0] - 0.13, tail[1] - 0.16, tail[2] - 0.12], [tail[0] + 0.12, tail[1] + 0.12, tail[2] + 0.12]);
  strut(B, tip, [x, h + 1.12, cz], 0.035);
  cylinder(B, P.K('iron'), x, cz, h + 0.82, h + 1.1, 0.1, 8, 'world', 1, 0.125);
}
/** the town pump and its trough */
function pump(P: PortCtx, cx: number, cz: number, h: number): void {
  const T = P.K('wood', [0.46, 0.37, 0.29]), D = P.K('wood', [0.3, 0.23, 0.17]), I = P.K('iron'), S = P.K('ashlar', FIELD.tint);
  box(S, [cx - 0.46, h - 0.1, cz - 0.46], [cx + 0.46, h + 0.08, cz + 0.46]);
  box(T, [cx - 0.15, h + 0.08, cz - 0.4], [cx + 0.15, h + 1.55, cz - 0.1]);
  box(D, [cx - 0.2, h + 1.55, cz - 0.45], [cx + 0.2, h + 1.63, cz - 0.05]);
  for (const y of [0.4, 1.2]) box(I, [cx - 0.165, h + y, cz - 0.415], [cx + 0.165, h + y + 0.06, cz - 0.085]);
  strut(I, [cx + 0.15, h + 1.34, cz - 0.25], [cx + 0.42, h + 0.7, cz - 0.25], 0.045);
  strut(D, [cx, h + 0.92, cz - 0.12], [cx, h + 0.84, cz + 0.1], 0.09);
  for (const f of Object.values(facesOf(cx - 0.42, cz - 0.08, cx + 0.42, cz + 0.36))) fbox(T, f, 0, f.len, h + 0.08, h + 0.48, -0.06, 0);
  P.K('pool').quadW([cx - 0.4, h + 0.4, cz + 0.34], [cx + 0.4, h + 0.4, cz + 0.34], [cx + 0.4, h + 0.4, cz - 0.06], [cx - 0.4, h + 0.4, cz - 0.06], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
}

export const newworld: StyleKit = {
  ...english,
  id: 'newworld',
  parts,
  lantern,
  well,
  fountain: pump,
  jars: (P, cx, cz, h, seed) => jars(P, cx, cz, h, seed, [0.78, 0.4, 0.28]), // lead-glazed redware
  cityWall: stakeWall,
  tower: watchTower,
  gate: townGate,
  balustrade: palings,
  flag: 'flag.en',
  shipFlavor: 'english',
  // `cypress` stands for the red cedar; variant 3 is the cabbage palm of Charles Town; 14 (shared) is the maple
  treeSprite: (v) => treeOf(['broadleaf', 'redpine', 'poplar', 'palm', 'cypress', 'broadleaf'], v),
  country: 'grass',
  wildTrees: ['broadleaf', 'redpine', 'maple', 'cypress', 'broadleaf', 'redpine', 'poplar', 'broadleaf'],
};
