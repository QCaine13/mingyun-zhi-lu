// Chinese style — the southern Fujian coast in the 18th century (Quanzhou, Amoy, Changchow).
// Red brick houses on pale granite footings, orange tube-tile roofs that sag in the middle and
// lift at both ends into a forked swallowtail ridge, plain houses with a rounded "horseback"
// gable instead, painted relief friezes and cut-porcelain inlay along the ridges, granite window
// frames with round stone bars, halls set one behind the other round an open court, timber shop
// fronts with paper lattices upstairs, the octagonal granite pagoda.
//
// What is sourced and what is judgement: red brick / white granite footing / swallowtail ridge —
// the Xiamen city page on Minnan houses and the Wikipedia article on Hokkien architecture (see
// 世界/ notes in the project). Pagoda proportions, shop fronts, the stall and the yamen are drawn
// from general knowledge, not from a surveyed building.
import * as THREE from 'three';
import { ATLAS, ATLAS_H, ATLAS_W } from '../../../art/atlas';
import { type Geo, type Tint, type V3, box, cylinder, norm } from '../../kit';
import type { Building, BuildingKind } from '../../layout';
import { BEAST, EARTH_ROOF, MINARET_PORCH, STOREY_EAVE, THATCH_ROLL, THATCH_S, WOK_COPING, type ChineseLocal, beastHalf, beastScale, chineseLocal, drumTower, grandKind, hardRidge, hardRoof, hipFlick, isHard, minaret, storeys, thatchOf, wokEar } from '../../heightsChinese';
import { WHITE, adecal, asz, battlements, bays, crates, flagpole, mul, shipyardShed, signFace, surf as plain, timberStack, windowAt } from '../common';
import { type Face, archBay, archPoints, disc, facesOf, fbox, fp, fquad, ring } from '../geom';
import { AWNING_FLUTTER, SIGN_SWAY } from '../motion';
import { balustrade, curtainWall, fountainWater, gateArch, jars, wallTower } from '../props';
import type { MatKey } from '../materials';
import type { BCtx, Part, PortCtx, StyleKit, StyleParts, Surface, TowerPlan } from '../types';
import { treeOf } from '../types';

// ---------------- palette ----------------
const BRICKS: Tint[] = [WHITE, [1.08, 1.0, 0.94], [0.92, 0.9, 0.9], [1.05, 0.94, 0.86]];
const GRANITE: Surface = { mat: 'granite', tint: WHITE };
const LIME: Surface = { mat: 'limewash', tint: [1.02, 1.0, 0.95] };
const TILE: Surface = { mat: 'cnTile', tint: WHITE };
const GREY: Surface = { mat: 'cnTileGrey', tint: WHITE };
const GLAZE: Surface = { mat: 'glazed', tint: WHITE };
const RED: Surface = { mat: 'wood', tint: [0.5, 0.115, 0.07] };
const DARK: Surface = { mat: 'wood', tint: [0.23, 0.12, 0.07] };
const BROWN: Surface = { mat: 'wood', tint: [0.42, 0.23, 0.12] };
const BAMBOO: Tint = [0.86, 0.72, 0.36];
// other provinces (heightsChinese.ts chineseLocal)
/** a surface whose texture is laid smaller than the rest: dressed-stone courses at half size are the big grey bricks of the north and Canton */
type Laid = Surface & { fine?: number };
const greyBrick = (tint: Tint): Laid => ({ mat: 'ashlar', tint, fine: 2 });
const GREY_BRICKS: Laid[] = ([[0.33, 0.39, 0.52], [0.3, 0.36, 0.48], [0.37, 0.42, 0.53], [0.32, 0.37, 0.47]] as const).map(greyBrick);
const RIDGE_BRICK: Surface = { mat: 'limewash', tint: [0.2, 0.215, 0.24] };
const SOOT: Surface = { mat: 'limewash', tint: [0.05, 0.055, 0.065] };
const EARTH_WALL: Surface = { mat: 'daub', tint: [0.86, 0.84, 0.76] };
const DAUB: Surface = { mat: 'daub', tint: [1.06, 0.94, 0.7] };
const CANE: Surface = { mat: 'palmRib', tint: [1.6, 1.5, 1.0] };
const RUBBLE: Surface = { mat: 'coralRag', tint: [0.58, 0.54, 0.5] };
const SEAWEED: Surface = { mat: 'makuti', tint: [0.98, 1.1, 1.42] };
const STRAW: Surface = { mat: 'makuti', tint: [1.2, 1.13, 0.92] };
const RED_WALL: Surface = { mat: 'limewash', tint: [0.47, 0.125, 0.085] };
const RED_STONE: Surface = { mat: 'sandstone', tint: [0.9, 0.42, 0.38] };

type KFn = (m: MatKey, t?: Tint) => Geo;
type UV = readonly [number, number];
const along = (p: V3, a: V3) => p[0] * a[0] + p[1] * a[1] + p[2] * a[2];
/** the builder of a surface; a `fine` one gets its texture coordinates multiplied */
function surf(c: BCtx, s: Laid): Geo {
  const g = plain(c, s);
  const k = s.fine;
  if (!k) return g;
  const m = (t: UV): [number, number] => [t[0] * k, t[1] * k];
  const quad: Geo['quad'] = (a, b, d, e, uv, facing, shade) => g.quad(a, b, d, e, [m(uv[0]), m(uv[1]), m(uv[2]), m(uv[3])], facing, shade);
  const tri: Geo['tri'] = (a, b, d, uv, facing, shade) => g.tri(a, b, d, [m(uv[0]), m(uv[1]), m(uv[2])], facing, shade);
  return {
    quad,
    tri,
    quadW: (a, b, d, e, u, v, u0, v0, facing, shade) => {
      const f = (p: V3): [number, number] => [along(p, u) - u0, along(p, v) - v0];
      quad(a, b, d, e, [f(a), f(b), f(d), f(e)], facing, shade);
    },
    triW: (a, b, d, u, v, u0, v0, facing) => {
      const f = (p: V3): [number, number] => [along(p, u) - u0, along(p, v) - v0];
      tri(a, b, d, [f(a), f(b), f(d)], facing);
    },
  };
}
interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

const roofTile = (c: BCtx): Surface => (c.b.roofTile === 'slate' || c.b.roofTile === 'plastered' ? GREY : c.b.roofTile === 'glazed' ? GLAZE : TILE);

// ---------------- ribbons: anything that follows a curve ----------------
/** A thin wall following a curve: bottom / top points, `side` = its thickness direction, th = thickness (per point or one). */
function ribbon(g: Geo, lo: V3[], hi: V3[], side: V3, th: number | number[], shade = 1): void {
  const T = (i: number) => (typeof th === 'number' ? th : th[i]) / 2;
  const off = (p: V3, k: number): V3 => [p[0] + side[0] * k, p[1] + side[1] * k, p[2] + side[2] * k];
  let u = 0;
  for (let i = 0; i < lo.length - 1; i++) {
    const du = Math.hypot(hi[i + 1][0] - hi[i][0], hi[i + 1][1] - hi[i][1], hi[i + 1][2] - hi[i][2]);
    const h0 = hi[i][1] - lo[i][1];
    const h1 = hi[i + 1][1] - lo[i + 1][1];
    for (const s of [1, -1]) {
      const n: V3 = [side[0] * s, side[1] * s, side[2] * s];
      g.quad(off(lo[i], s * T(i)), off(lo[i + 1], s * T(i + 1)), off(hi[i + 1], s * T(i + 1)), off(hi[i], s * T(i)), [[u, 0], [u + du, 0], [u + du, h1], [u, h0]], n, [shade * 0.88, shade * 0.88, shade, shade]);
    }
    g.quad(off(hi[i], T(i)), off(hi[i + 1], T(i + 1)), off(hi[i + 1], -T(i + 1)), off(hi[i], -T(i)), [[u, 0], [u + du, 0], [u + du, 0.2], [u, 0.2]], [0, 1, 0], [shade, shade, shade, shade]);
    g.quad(off(lo[i], T(i)), off(lo[i + 1], T(i + 1)), off(lo[i + 1], -T(i + 1)), off(lo[i], -T(i)), [[u, 0], [u + du, 0], [u + du, 0.2], [u, 0.2]], [0, -1, 0], [0.55, 0.55, 0.55, 0.55]);
    u += du;
  }
  const cap = (i: number, dir: number) => {
    const j = i === 0 ? 1 : i - 1;
    const d = norm([hi[i][0] - hi[j][0], 0, hi[i][2] - hi[j][2]]);
    g.quad(off(lo[i], T(i)), off(lo[i], -T(i)), off(hi[i], -T(i)), off(hi[i], T(i)), [[0, 0], [0.2, 0], [0.2, 0.3], [0, 0.3]], Math.hypot(d[0], d[2]) > 0.1 ? d : [side[2] * dir, 0, side[0] * dir]);
  };
  cap(0, -1);
  cap(lo.length - 1, 1);
}

// ---------------- the curved roof ----------------
type RidgeEnd = 'swallow' | 'plain';
interface RoofOpts {
  /** ridge runs along x */
  alongX: boolean;
  tile: Surface;
  pitch?: number;
  /** eave overhang (front / back) and at the gables */
  over?: number;
  endOver?: number;
  /** how far the ends lift above the middle */
  lift?: number;
  ends?: [RidgeEnd, RidgeEnd];
  /** 'saddle' = low ridge, the gable wall rises over the roof in a rounded back; 'flush' / 'wok' = straight ridge, gables level with the tiles / a wok's handle over them */
  form: 'swallow' | 'saddle' | 'flush' | 'wok';
  gable: Surface;
  /** the straight roofs of other provinces (heightsChinese.ts hardRoof): sag of the slope, upper part of a hip-and-gable roof */
  bow?: number;
  inner?: boolean;
  /** gable walls reach this far below the eave line too (raised middle sections) */
  drop?: number;
  inlay?: boolean;
  /** dragons facing a flaming pearl on the ridge */
  dragons?: boolean;
  shape?: number;
  /** ornament under the gable peak */
  pendant?: boolean;
}
const PITCH = 0.6;
/** share of the rise reached at fraction t from the eave to the ridge: flat at the eave, steep at the top */
const sweep = (t: number, bow = 0.4) => (1 - bow) * t + bow * t * t;

/**
 * North of the Minnan country the party walls stand up above the roofs to stop a fire, and there are no swallowtails.
 * `crenellated` asks for them: slate tiles = the stepped "horse-head" walls of Ningbo, light grey tiles
 * (`plastered`; green for a temple, `glazed`) = the big saddle curve of Fuzhou. From general knowledge, not from a surveyed house.
 */
const STEPPED = 13; // clear of the 0-4 that accent + tint adds up to on a plain house
const SADDLE = 14;
const local = (c: BCtx): ChineseLocal | null => chineseLocal(c.b);
const firewall = (c: BCtx): number => (local(c) || !c.b.features?.includes('crenellated') || c.b.kind === 'landmark' ? 0 : c.b.roofTile === 'plastered' || c.b.roofTile === 'glazed' ? SADDLE : c.b.roofTile === 'slate' ? STEPPED : 0);
/** paint of the timber: the north leaves it dark */
const trim = (c: BCtx): Surface => (firewall(c) && c.b.kind !== 'temple' ? DARK : isHard(local(c)) && !grandKind(c.b.kind) ? BROWN : RED);

/** Curved double-slope roof over R with walls H high. Returns the top of its ridge. */
function curvedRoof(c: BCtx, R: Rect, H: number, opts: RoofOpts): number {
  const fire = firewall(c);
  const lc = local(c);
  const hard = isHard(lc) ? lc : null;
  const o: RoofOpts = hard ? { ...hardRoof(opts, hard), pendant: false } : fire ? { ...opts, form: 'saddle', shape: fire, dragons: false, pendant: false, lift: 0.05 } : opts;
  const M = (a: number, y: number, q: number): V3 => (o.alongX ? [a, y, q] : [q, y, a]);
  const a0 = o.alongX ? R.x0 : R.z0;
  const a1 = o.alongX ? R.x1 : R.z1;
  const c0 = o.alongX ? R.z0 : R.x0;
  const c1 = o.alongX ? R.z1 : R.x1;
  const over = o.over ?? 0.5;
  const eo = o.endOver ?? 0.08;
  const cm = (c0 + c1) / 2;
  const half = (c1 - c0) / 2;
  const C = half + over;
  const rise = C * (o.pitch ?? PITCH);
  const tw = over / C;
  const yE = H - rise * sweep(tw, o.bow) + 0.03;
  const am = (a0 + a1) / 2;
  const hl = (a1 - a0) / 2 + eo;
  const lift = o.lift ?? Math.min(0.34, hl * 0.09);
  const L = (a: number) => lift * Math.abs((a - am) / hl) ** 2.6;
  const Y = (a: number, t: number) => yE + rise * sweep(t, o.bow) + L(a) * (0.4 + 0.6 * t);
  const A0 = a0 - eo;
  const A1 = a1 + eo;
  const NT = 5;
  const NA = Math.max(4, Math.min(12, Math.ceil((A1 - A0) / 0.9)));
  const T = surf(c, o.tile);
  const under = surf(c, DARK);
  const arc = [0];
  for (let j = 1; j <= NT; j++) arc.push(arc[j - 1] + Math.hypot(C / NT, rise * (sweep(j / NT, o.bow) - sweep((j - 1) / NT, o.bow))));
  const at = (a: number, t: number, s: number, dy = 0): V3 => M(a, Y(a, t) + dy, cm + s * C * (1 - t));
  for (const s of [1, -1]) {
    const up = M(0, 1, s * 0.6);
    for (let i = 0; i < NA; i++) {
      const p = A0 + ((A1 - A0) * i) / NA;
      const q = A0 + ((A1 - A0) * (i + 1)) / NA;
      for (let j = 0; j < NT; j++) {
        const t0 = j / NT;
        const t1 = (j + 1) / NT;
        T.quad(at(p, t0, s), at(q, t0, s), at(q, t1, s), at(p, t1, s), [[p, arc[j]], [q, arc[j]], [q, arc[j + 1]], [p, arc[j + 1]]], up);
      }
      under.quad(at(p, 0, s, -0.1), at(q, 0, s, -0.1), at(q, tw + 0.08, s, -0.1), at(p, tw + 0.08, s, -0.1), [[p, 0], [q, 0], [q, 0.6], [p, 0.6]], [0, -1, 0], [0.6, 0.6, 0.45, 0.45]);
      // tile ends along the eave, and a painted fascia under them
      T.quad(at(p, 0, s, -0.1), at(q, 0, s, -0.1), at(q, 0, s), at(p, 0, s), [[p, 0], [q, 0], [q, 0.1], [p, 0.1]], M(0, 0, s), [0.7, 0.7, 1, 1]);
      const f0 = at(p, 0.05, s, -0.22);
      const f1 = at(q, 0.05, s, -0.22);
      surf(c, trim(c)).quad(f0, f1, [f1[0], f1[1] + 0.16, f1[2]], [f0[0], f0[1] + 0.16, f0[2]], [[p, 0], [q, 0], [q, 0.16], [p, 0.16]], M(0, 0, s));
    }
  }
  // gable walls, filled under the sweep, and the verge bands running down both slopes
  const G = surf(c, o.gable);
  const drop = o.drop ?? 0;
  for (const [ae, dir] of [[a0, -1], [a1, 1]] as const) {
    for (const s of [1, -1])
      for (let j = 0; j < 7; j++) {
        const t0 = tw + ((1 - tw) * j) / 7;
        const t1 = tw + ((1 - tw) * (j + 1)) / 7;
        const p0 = at(ae, t0, s, -0.04);
        const p1 = at(ae, t1, s, -0.04);
        const b = (p: V3): V3 => [p[0], drop ? p[1] - drop : H - 0.02, p[2]];
        G.quadW(b(p0), b(p1), p1, p0, o.alongX ? [0, 0, 1] : [1, 0, 0], [0, 1, 0], 0, c.base, M(dir, 0, 0));
      }
    const outer = ae + dir * eo;
    if (hard && !o.inner && !drop) corbels(c, M, ae, dir, cm, half, over, yE - 0.1, o.gable);
    if (o.form === 'flush') {
      for (const s of [1, -1]) {
        // a row of tubes down the verge, a course of moulded brick under it on the gable
        const row = Array.from({ length: NT + 1 }, (_, j) => j / NT);
        ribbon(T, row.map((t) => at(outer - dir * 0.1, t, s, -0.06)), row.map((t) => at(outer - dir * 0.1, t, s, 0.15)), M(1, 0, 0), 0.22);
        ribbon(surf(c, RIDGE_BRICK), row.map((t) => at(outer + dir * 0.02, t, s, -0.3)), row.map((t) => at(outer + dir * 0.02, t, s, -0.04)), M(1, 0, 0), 0.06);
      }
    } else if (o.form === 'wok') wokGable(c, M, ae, dir, cm, C, (t) => Y(ae, t), o.gable, o.tile);
    else if (o.form === 'swallow') {
      for (const s of [1, -1]) {
        const lo: V3[] = [];
        const hi: V3[] = [];
        const e = at(outer, 0, s);
        // the band's foot curls up over the eave
        const k = M(0, 0, s * 0.16);
        lo.push([e[0] + k[0], e[1] + 0.02, e[2] + k[2]]);
        hi.push([e[0] + k[0], e[1] + 0.26, e[2] + k[2]]);
        for (let j = 0; j <= NT; j++) {
          lo.push(at(outer - dir * 0.09, j / NT, s, -0.1));
          hi.push(at(outer - dir * 0.09, j / NT, s, 0.13));
        }
        ribbon(surf(c, LIME), lo, hi, M(1, 0, 0), 0.2);
        ribbon(T, hi, hi.map((v): V3 => [v[0], v[1] + 0.05, v[2]]), M(1, 0, 0), 0.26);
      }
    } else horseback(c, M, at, ae, dir, tw, o.shape ?? 0, o.gable, o.tile);
    if (o.pendant !== false && half > 1.2 && !drop) {
      const y = Y(ae, 1) - 1.05;
      adecal(c.K('ornament'), M(ae + dir * 0.02, y, cm), M(dir, 0, 0), 'cn.gable');
    }
  }
  // ridge
  const yr = (a: number) => Y(a, 1);
  if (hard) {
    const y = straightRidge(c, M, A0, A1, yr(am), cm, half, hard, o.form === 'flush', o.tile);
    if (o.dragons && hard === 'lingnan') return Math.max(y, ridgeDragons(c, M, yr, am, cm, hl, y - 0.01 - yr(am), o.alongX));
    return y + (o.form === 'flush' ? 0.3 : 0.6);
  }
  let top = yr(A1);
  const ends = o.ends ?? ['swallow', 'swallow'];
  if (o.form === 'saddle') {
    const lo: V3[] = [];
    for (let i = 0; i <= NA; i++) {
      const a = A0 + ((A1 - A0) * i) / NA;
      lo.push(M(a, yr(a) - 0.06, cm));
    }
    ribbon(surf(c, LIME), lo, lo.map((v): V3 => [v[0], v[1] + 0.2, v[2]]), M(0, 0, 1), 0.2);
    ribbon(T, lo.map((v): V3 => [v[0], v[1] + 0.2, v[2]]), lo.map((v): V3 => [v[0], v[1] + 0.26, v[2]]), M(0, 0, 1), 0.28);
    return top + 0.55;
  }
  const rh = Math.min(0.4, 0.2 + half * 0.08);
  const lo: V3[] = [];
  const hi: V3[] = [];
  for (let i = 0; i <= NA * 2; i++) {
    const a = A0 + ((A1 - A0) * i) / (NA * 2);
    lo.push(M(a, yr(a) - 0.08, cm));
    hi.push(M(a, yr(a) + rh, cm));
  }
  ribbon(surf(c, LIME), lo, hi, M(0, 0, 1), 0.2);
  const cap = (pts: V3[], side: V3, th: number | number[]) => ribbon(T, pts, pts.map((v): V3 => [v[0], v[1] + 0.07, v[2]]), side, th);
  cap(hi, M(0, 0, 1), 0.3);
  ribbon(T, lo.map((v): V3 => [v[0], v[1] + 0.06, v[2]]), lo.map((v): V3 => [v[0], v[1] + 0.13, v[2]]), M(0, 0, 1), 0.3);
  if (o.inlay !== false) {
    const n = Math.floor((A1 - A0 - 0.3) / 1);
    for (let i = 0; i < n; i++) {
      const a = am + (i - (n - 1) / 2) * 1;
      for (const s of [1, -1]) adecal(c.K('ornament'), M(a, yr(a) + 0.03 + rh * 0.52, cm + s * 0.1), M(0, 0, s), `cn.mosaic${(i + (c.ch.accent & 1)) % 3}`);
    }
  }
  // swallowtails: the ridge runs on past the gable, sweeps up and splits in two
  const reach = Math.min(0.95, 0.5 + half * 0.16);
  const kick = reach * 0.95;
  ends.forEach((e, k) => {
    if (e !== 'swallow') return;
    const dir = k ? 1 : -1;
    const A = k ? A1 : A0;
    const y0 = yr(A);
    const N = 7;
    for (const s of [1, -1]) {
      const l: V3[] = [];
      const h: V3[] = [];
      const th: number[] = [];
      for (let i = 0; i <= N; i++) {
        const f = i / N;
        const spread = 0.05 + 0.2 * Math.max(0, (f - 0.25) / 0.75) ** 1.3;
        const a = A + dir * reach * f;
        l.push(M(a, y0 - 0.08 + kick * (0.35 * f + 0.65 * f ** 2.2) + rh * 0.7 * f, cm + s * spread));
        h.push(M(a, y0 + rh + kick * (0.12 * f + 0.88 * f ** 1.9), cm + s * spread));
        th.push(0.1 * (1 - f) + 0.045);
      }
      ribbon(surf(c, LIME), l, h, M(0, 0, 1), th);
      cap(h, M(0, 0, 1), th.map((v) => v + 0.05));
    }
    top = Math.max(top, y0 + rh + kick);
  });
  if (o.dragons) top = Math.max(top, ridgeDragons(c, M, yr, am, cm, hl, rh, o.alongX));
  return top;
}

type Map3 = (a: number, y: number, q: number) => V3;
/** Two dragons facing a flaming pearl on a ridge whose band is `rh` high. Returns their top. */
function ridgeDragons(c: BCtx, M: Map3, yr: (a: number) => number, am: number, cm: number, hl: number, rh: number, alongX: boolean): number {
  const y = yr(am) + rh + 0.06;
  const p = asz('cn.pearl');
  const d = asz('cn.dragon');
  const gap = Math.min(hl * 0.55, 1.75);
  for (const s of [1, -1]) {
    adecal(c.K('ornament'), M(am, y + p.h / 2, cm), M(0, 0, s), 'cn.pearl', false, 0.006);
    for (const e of [1, -1]) {
      const a = am + e * gap;
      // the dragons face the pearl whichever side they are seen from
      const flip = alongX ? (e > 0) === (s > 0) : (e > 0) !== (s > 0);
      adecal(c.K('ornament'), M(a, yr(a) + rh + d.h / 2 - 0.02, cm), M(0, 0, s), 'cn.dragon', flip, 0.006);
    }
  }
  return y + d.h;
}

// ---------------- straight roofs: the north and Canton (from general knowledge) ----------------
/** box between two corners given in roof coordinates (a along the ridge, y, q across it) */
function mbox(c: BCtx, S: Surface, M: Map3, a0: number, a1: number, y0: number, y1: number, q0: number, q1: number): void {
  const p = M(a0, y0, q0);
  const r = M(a1, y1, q1);
  box(surf(c, S), [Math.min(p[0], r[0]), y0, Math.min(p[2], r[2])], [Math.max(p[0], r[0]), y1, Math.max(p[2], r[2])], { skip: { bottom: false } });
}

/** The gable wall's ends step out in three courses to carry the eave. `yt` = underside of the tiles at the eave. */
function corbels(c: BCtx, M: Map3, ae: number, dir: number, cm: number, half: number, over: number, yt: number, W: Surface): void {
  for (const s of [1, -1])
    for (let k = 0; k < 3; k++) mbox(c, k === 1 ? RIDGE_BRICK : W, M, ae - dir * 0.34, ae + dir * 0.03, yt - 0.5 + k * 0.16, yt - 0.34 + k * 0.17, cm + s * (half - 0.05), cm + s * (half + over * (0.36 + 0.28 * k)));
}

/** Level ridge: plain grey brick courses, or in Canton a lime band with moulded flowers; ornaments on open ends. Returns the ridge top. */
function straightRidge(c: BCtx, M: Map3, A0: number, A1: number, y0: number, cm: number, half: number, l: ChineseLocal, ends: boolean, tile: Surface): number {
  const rh = hardRidge(half, l);
  // the flowers are a southern habit: a grey-tiled tower (Soochow, the north) keeps a plain ridge
  const painted = l === 'lingnan' || (l === 'storey' && c.b.roofTile !== 'slate');
  const T = surf(c, tile);
  const run = (S: Geo, a: number, b: number, lo: number, hi: number, th: number) => ribbon(S, [M(a, y0 + lo, cm), M(b, y0 + lo, cm)], [M(a, y0 + hi, cm), M(b, y0 + hi, cm)], M(0, 0, 1), th);
  run(surf(c, painted ? LIME : RIDGE_BRICK), A0, A1, -0.08, rh, 0.2);
  run(T, A0, A1, -0.02, 0.06, 0.3);
  run(T, A0, A1, rh, rh + 0.07, 0.3);
  if (painted) {
    const n = Math.floor((A1 - A0 - 0.5) / 1);
    for (let i = 0; i < n; i++) for (const s of [1, -1]) adecal(c.K('ornament'), M((A0 + A1) / 2 + (i - (n - 1) / 2), y0 + 0.05 + rh * 0.52, cm + s * 0.1), M(0, 0, s), `cn.mosaic${(i + (c.ch.accent & 1)) % 3}`);
  }
  if (ends) {
    const k = beastScale(c.b.kind);
    const t = beastHalf(k);
    const S: Surface = painted ? { mat: 'glazed', tint: [0.9, 1.05, 1.1] } : RIDGE_BRICK;
    for (const [A, dir] of [[A0, 1], [A1, -1]] as const) for (const [u0, u1, v0, v1] of BEAST) mbox(c, S, M, A + dir * u0 * k, A + dir * u1 * k, y0 + rh + 0.07 + v0 * k, y0 + rh + 0.07 + v1 * k, cm - t, cm + t);
  }
  return y0 + rh + 0.07;
}

/** Strip along a curve in the gable's plane, `lo` and `hi` measured outward from it: both faces and the outer edge. */
function hoop(g: Geo, M: Map3, a: number, pts: { q: number; y: number; n: [number, number] }[], cm: number, lo: number, hi: number, th: number, shade = 1): void {
  const P = (i: number, k: number, d: number): V3 => M(a + d, pts[i].y + pts[i].n[1] * k, cm + pts[i].q + pts[i].n[0] * k);
  let u = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const du = Math.hypot(pts[i + 1].q - pts[i].q, pts[i + 1].y - pts[i].y);
    const uv: [[number, number], [number, number], [number, number], [number, number]] = [[u, 0], [u + du, 0], [u + du, hi - lo], [u, hi - lo]];
    const sh = [shade, shade, shade, shade] as const;
    for (const s of [1, -1]) g.quad(P(i, lo, (s * th) / 2), P(i + 1, lo, (s * th) / 2), P(i + 1, hi, (s * th) / 2), P(i, hi, (s * th) / 2), uv, M(s, 0, 0), sh);
    const n = M(0, pts[i].n[1] + pts[i + 1].n[1], pts[i].n[0] + pts[i + 1].n[0]);
    g.quad(P(i, hi, th / 2), P(i + 1, hi, th / 2), P(i + 1, hi, -th / 2), P(i, hi, -th / 2), [[u, 0], [u + du, 0], [u + du, th], [u, th]], n, sh);
    g.quad(P(i, lo, th / 2), P(i + 1, lo, th / 2), P(i + 1, lo, -th / 2), P(i, lo, -th / 2), [[u, 0], [u + du, 0], [u + du, th], [u, th]], [-n[0], -n[1], -n[2]], [0.5, 0.5, 0.5, 0.5]);
    u += du;
  }
  for (const [i, j] of [[0, 1], [pts.length - 1, pts.length - 2]] as const) g.quad(P(i, lo, th / 2), P(i, lo, -th / 2), P(i, hi, -th / 2), P(i, hi, th / 2), [[0, 0], [th, 0], [th, hi - lo], [0, hi - lo]], M(0, pts[i].y - pts[j].y, pts[i].q - pts[j].q));
}

/** Canton's wok-handle gable: a brick wall bulging up over the roof, a soot-black border under a lime line, a coping of dark tiles. */
function wokGable(c: BCtx, M: Map3, ae: number, dir: number, cm: number, C: number, Y: (t: number) => number, own: Surface, tile: Surface): void {
  const all = wokEar(C, Y);
  const a = ae - dir * 0.1; // the outer face stays level with the wall below
  const W = surf(c, own);
  const foot = (q: number) => Y(1 - Math.min(1, Math.abs(q) / C)) - 0.14;
  for (const s of [1, -1]) {
    const n = M(s, 0, 0);
    const x = a + s * 0.12;
    for (let i = 0; i < all.length - 1; i++) {
      const p = all[i];
      const r = all[i + 1];
      W.quadW(M(x, foot(p.q), cm + p.q), M(x, foot(r.q), cm + r.q), M(x, r.y, cm + r.q), M(x, p.y, cm + p.q), M(0, 0, 1), [0, 1, 0], 0, c.base, n);
    }
  }
  for (const p of [all[0], all[all.length - 1]]) W.quadW(M(a - 0.12, foot(p.q) - 0.1, cm + p.q), M(a + 0.12, foot(p.q) - 0.1, cm + p.q), M(a + 0.12, p.y, cm + p.q), M(a - 0.12, p.y, cm + p.q), M(1, 0, 0), [0, 1, 0], 0, 0, M(0, 0, p.q));
  hoop(surf(c, SOOT), M, a, all, cm, -0.3, -0.02, 0.27);
  hoop(surf(c, LIME), M, a, all, cm, -0.34, -0.3, 0.28);
  hoop(surf(c, LIME), M, a, all, cm, -0.02, 0.06, 0.34);
  hoop(surf(c, tile), M, a, all, cm, 0.06, WOK_COPING.off, WOK_COPING.th);
}

/** The gable wall carried up over the roof with a rounded (or stepped) back and a tile coping. */
function horseback(c: BCtx, M: (a: number, y: number, q: number) => V3, at: (a: number, t: number, s: number, dy?: number) => V3, ae: number, dir: number, tw: number, shape: number, own: Surface, tile: Surface): void {
  const wall = shape >= STEPPED && c.b.wall !== 'brick' ? LIME : own; // a fire wall is masonry even on a timber house
  if (shape === STEPPED) {
    // three flat steps up each slope, each with its own tile coping whose outer end turns up
    const a0 = Math.min(ae, ae + dir * 0.24);
    const a1 = a0 + 0.24;
    const bar = (S: Surface, q0: number, q1: number, y0: number, y1: number, pad = 0) => {
      const p = M(a0 - pad, y0, Math.min(q0, q1));
      const r = M(a1 + pad, y1, Math.max(q0, q1));
      box(surf(c, S), [Math.min(p[0], r[0]), y0, Math.min(p[2], r[2])], [Math.max(p[0], r[0]), y1, Math.max(p[2], r[2])], { skip: { bottom: false } });
    };
    const Q = (t: number, s: number): number => { const p = at(0, t, s); return Math.abs(M(1, 0, 0)[0]) > 0.5 ? p[2] : p[0]; };
    const Yt = (t: number): number => at(ae, t, 1)[1];
    const steps: [number, number][] = [[tw * 0.2, 0.36], [0.36, 0.7], [0.7, 1]];
    for (const [t0, t1] of steps) {
      const top = Yt(t1 === 1 ? 0.94 : (t0 + t1 * 2) / 3) + 0.42;
      const foot = Yt(t0) - 0.35;
      for (const s of t1 === 1 ? [0] : [1, -1]) {
        const qa = s ? Q(t0, s) : Q(t0, 1);
        const qb = s ? Q(t1, s) : Q(t0, -1);
        bar(wall, qa, qb, foot, top);
        const out = s ? Math.sign(qa - qb) * 0.14 : 0;
        const [l, r] = s ? [qa + out, qb] : [Math.max(qa, qb) + 0.14, Math.min(qa, qb) - 0.14];
        bar(LIME, l, r, top, top + 0.06, 0.05);
        bar(tile, l, r, top + 0.06, top + 0.15, 0.1);
        for (const [e, d] of s ? ([[qa + out, Math.sign(out)]] as const) : ([[l, 1], [r, -1]] as const)) bar(tile, e, e - d * 0.3, top + 0.15, top + 0.27, 0.06);
      }
    }
    return;
  }
  const crown = (t: number): number => {
    if (shape === SADDLE) {
      const m = Math.min(1, Math.max(0, (t - 0.18) / 0.5));
      return 0.12 + 0.62 * m * m * (3 - 2 * m) * (1 - 0.25 * Math.max(0, (t - 0.75) / 0.25)) + 0.42 * Math.max(0, 1 - t / 0.16) ** 1.5; // one long swell, the foot flicked up over the street
    }
    const k = Math.max(0, (t - 0.68) / 0.32);
    if (shape % 3 === 0) return 0.36 * Math.sqrt(Math.max(0, 1 - (1 - k) ** 2)); // round
    if (shape % 3 === 1) return k <= 0 ? 0 : 0.3 * Math.min(1, k * 4); // flat-topped
    return 0.2 * Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5) + (k > 0.62 ? 0.16 : 0); // waves
  };
  const lo: V3[] = [];
  const hi: V3[] = [];
  const N = 11;
  const a = ae + dir * 0.03;
  const push = (t: number, s: number) => {
    lo.push(at(a, t, s, -0.12));
    hi.push(at(a, t, s, 0.12 + crown(t)));
  };
  for (let j = 0; j <= N; j++) push(tw * 0.25 + (1 - tw * 0.25) * (j / N), 1);
  for (let j = N - 1; j >= 0; j--) push(tw * 0.25 + (1 - tw * 0.25) * (j / N), -1);
  ribbon(surf(c, wall), lo, hi, M(1, 0, 0), 0.22);
  ribbon(surf(c, LIME), hi, hi.map((v): V3 => [v[0], v[1] + 0.05, v[2]]), M(1, 0, 0), 0.28);
  ribbon(surf(c, tile), hi.map((v): V3 => [v[0], v[1] + 0.05, v[2]]), hi.map((v): V3 => [v[0], v[1] + 0.12, v[2]]), M(1, 0, 0), 0.32);
}

/** Sloping skirt of tiles round a rectangle: `out` beyond the wall, running up to an inner rectangle; corners flick up. */
function skirtRoof(c: BCtx, R: Rect, H: number, tile: Surface, out: number, inset: number, rise: number): void {
  const lc = local(c);
  const [flick, tip] = hipFlick(lc);
  const band = !isHard(lc) ? LIME : lc === 'north' || lc === 'drum' ? RIDGE_BRICK : tile;
  const T = surf(c, tile);
  const O: Rect = { x0: R.x0 - out, x1: R.x1 + out, z0: R.z0 - out, z1: R.z1 + out };
  const I: Rect = { x0: R.x0 + inset, x1: R.x1 - inset, z0: R.z0 + inset, z1: R.z1 - inset };
  const fo = facesOf(O.x0, O.z0, O.x1, O.z1);
  const fi = facesOf(I.x0, I.z0, I.x1, I.z1);
  const yo = H - (out / (out + inset)) * rise * 0.7;
  const yi = yo + rise;
  const run = Math.hypot(out + inset, rise);
  for (const side of ['south', 'north', 'east', 'west'] as const) {
    const A = fo[side];
    const B = fi[side];
    const N = Math.max(6, Math.round(A.len / 0.7));
    const P = (k: number, j: number, dy = 0): V3 => {
      const w = k / N;
      const t = j / 3;
      const p = fp(A, w * A.len, 0);
      const q = fp(B, w * B.len, 0);
      const y = yo + (yi - yo) * sweep(t) + flick * Math.abs(2 * w - 1) ** 6 * (1 - t) ** 1.5 + dy;
      return [p[0] + (q[0] - p[0]) * t, y, p[2] + (q[2] - p[2]) * t];
    };
    const nn: V3 = [A.n[0] * 0.6, 1, A.n[2] * 0.6];
    for (let k = 0; k < N; k++) {
      for (let j = 0; j < 3; j++) {
        const u = (i: number, jj: number) => ((i / N) * A.len * (3 - jj) + ((i / N) * B.len + (A.len - B.len) / 2) * jj) / 3;
        T.quad(P(k, j), P(k + 1, j), P(k + 1, j + 1), P(k, j + 1), [[u(k, j), (j / 3) * run], [u(k + 1, j), (j / 3) * run], [u(k + 1, j + 1), ((j + 1) / 3) * run], [u(k, j + 1), ((j + 1) / 3) * run]], nn);
      }
      const v = (i: number): number => (i / N) * A.len;
      T.quad(P(k, 0, -0.1), P(k + 1, 0, -0.1), P(k + 1, 0), P(k, 0), [[v(k), 0], [v(k + 1), 0], [v(k + 1), 0.1], [v(k), 0.1]], A.n, [0.7, 0.7, 1, 1]);
      surf(c, DARK).quad(P(k, 0, -0.1), P(k + 1, 0, -0.1), P(k + 1, 2, -0.12), P(k, 2, -0.12), [[v(k), 0], [v(k + 1), 0], [v(k + 1), 1], [v(k), 1]], [0, -1, 0], [0.6, 0.6, 0.45, 0.45]);
    }
    // hip band on the corner at this side's start
    const lo = [3, 2, 1, 0].map((j) => P(0, j, -0.04));
    const d = norm([lo[3][0] - lo[0][0], 0, lo[3][2] - lo[0][2]]);
    lo.push([lo[3][0] + d[0] * 0.28, lo[3][1] + (tip + 0.1), lo[3][2] + d[2] * 0.28]);
    const hi = lo.map((p, i): V3 => [p[0], p[1] + (i === 4 ? 0.07 : 0.17), p[2]]);
    const sideDir: V3 = [-d[2], 0, d[0]];
    ribbon(surf(c, band), lo, hi, sideDir, 0.16);
    ribbon(T, hi, hi.map((p): V3 => [p[0], p[1] + 0.05, p[2]]), sideDir, 0.22);
  }
}

/** Hip-and-gable roof: a skirt all round, a curved gable roof standing on it. */
function hipGable(c: BCtx, R: Rect, H: number, tile: Surface, gable: Surface, o: Partial<RoofOpts> = {}): number {
  const w = R.x1 - R.x0;
  const d = R.z1 - R.z0;
  const s = Math.min(w, d);
  const inset = s * 0.2;
  const rise = 0.35 + s * 0.09;
  skirtRoof(c, R, H, tile, 0.6, inset, rise);
  const I: Rect = { x0: R.x0 + inset, x1: R.x1 - inset, z0: R.z0 + inset, z1: R.z1 - inset };
  return curvedRoof(c, I, H + rise * 0.62, { alongX: w >= d, tile, over: 0.12, form: 'swallow', gable, pitch: 0.78, pendant: false, inner: true, ...o });
}

/** Pyramidal roof on a square with a bead finial. */
function pyramid(c: BCtx, R: Rect, H: number, tile: Surface): number {
  const s = Math.min(R.x1 - R.x0, R.z1 - R.z0);
  const cx = (R.x0 + R.x1) / 2;
  const cz = (R.z0 + R.z1) / 2;
  const Q: Rect = { x0: cx - s / 2, x1: cx + s / 2, z0: cz - s / 2, z1: cz + s / 2 };
  const rise = s * 0.42 + 0.5;
  skirtRoof(c, Q, H, tile, 0.55, s / 2 - 0.06, rise);
  const y = H - (0.55 / (0.55 + s / 2 - 0.06)) * rise * 0.7 + rise;
  const G = c.K('glazed', [1.1, 1.15, 0.9]);
  cylinder(G, G, cx, cz, y - 0.15, y + 0.2, 0.2, 8);
  cylinder(G, G, cx, cz, y + 0.2, y + 0.5, 0.13, 8);
  cylinder(G, G, cx, cz, y + 0.5, y + 0.68, 0.07, 6);
  return y + 0.68;
}

/** Curved lean-to roof along a face, optionally on posts. */
function pent(c: BCtx, f: Face, t0: number, t1: number, yb: number, depth: number, drop: number, tile: Surface, post: Surface | null, floor = c.base): void {
  const T = surf(c, tile);
  const N = 3;
  const P = (t: number, j: number, dy = 0): V3 => {
    const k = j / N;
    return fp(f, t, yb - drop * (1.45 * k - 0.45 * k * k) + dy, depth * k);
  };
  const len = Math.hypot(depth, drop);
  for (let j = 0; j < N; j++) T.quad(P(t0, j + 1), P(t1, j + 1), P(t1, j), P(t0, j), [[t0, (1 - (j + 1) / N) * len], [t1, (1 - (j + 1) / N) * len], [t1, (1 - j / N) * len], [t0, (1 - j / N) * len]], [f.n[0] * 0.6, 1, f.n[2] * 0.6]);
  T.quad(P(t0, N, -0.1), P(t1, N, -0.1), P(t1, N), P(t0, N), [[t0, 0], [t1, 0], [t1, 0.1], [t0, 0.1]], f.n, [0.7, 0.7, 1, 1]);
  surf(c, DARK).quad(P(t0, N, -0.1), P(t1, N, -0.1), P(t1, 0, -0.1), P(t0, 0, -0.1), [[t0, 0], [t1, 0], [t1, len], [t0, len]], [0, -1, 0], [0.6, 0.6, 0.45, 0.45]);
  const lc = local(c);
  for (const t of [t0, t1]) ribbon(surf(c, lc === 'thatch' ? tile : lc === 'north' ? RIDGE_BRICK : LIME), [0, 1, 2, 3].map((j) => P(t, j, -0.08)), [0, 1, 2, 3].map((j) => P(t, j, j === 3 ? 0.14 : 0.09)), f.u, 0.13);
  if (!post) return;
  const yf = yb - drop;
  const n = Math.max(2, Math.round((t1 - t0) / 1.7) + 1);
  for (let i = 0; i < n; i++) {
    const q = fp(f, t0 + 0.14 + (i * (t1 - t0 - 0.28)) / (n - 1), 0, depth - 0.16);
    column(c.K, q[0], q[2], floor, yf - 0.02, 0.09, post);
  }
  fbox(surf(c, post), f, t0, t1, yf - 0.2, yf - 0.06, depth - 0.24, depth - 0.1);
}

/** Round timber column on a granite drum. */
function column(K: KFn, x: number, z: number, y0: number, y1: number, r: number, s: Surface): void {
  const G = K('granite');
  cylinder(G, G, x, z, y0 - 0.1, y0 + 0.16, r + 0.07, 8);
  const W = K(s.mat, s.tint);
  cylinder(W, W, x, z, y0 + 0.16, y1, r, 8);
}

// ---------------- walls ----------------
const SKIRT = 0.95;
/** Granite footing, wall above, a moulded line between them. `faces` limits the sides. */
function hallWalls(c: BCtx, R: Rect, H: number, W: Surface, faces: Face[], skirt = SKIRT, y0 = c.base): void {
  void R;
  if (local(c) === 'north') skirt = Math.min(skirt, 0.3); // the north has brick down to a low stone course
  const G = surf(c, GRANITE);
  const B = surf(c, W);
  for (const f of faces) {
    fquad(B, f, 0, f.len, y0 - 0.3, H, 0, c.base, 0.75, 1);
    if (skirt > 0) {
      fbox(G, f, -0.05, f.len + 0.05, y0 - 0.3, y0 + skirt, 0, 0.05, { v0: y0, shadeBottom: 0.65 });
      fbox(G, f, -0.08, f.len + 0.08, y0 + skirt, y0 + skirt + 0.08, 0, 0.09);
    }
  }
}

/** A mosque in a Chinese port (Canton's Huaisheng) is built like the temples round it, but keeps no guardian lions and no red lanterns. */
const isMosque = (c: BCtx) => c.b.kind === 'temple' && /清真|怀圣/.test(c.b.name ?? '');
const lampAt = (c: BCtx, p: V3) => lamp(c.P, p[0], p[1], p[2]);
/** A hanging red lantern: hook at (x, y, z). Swings a little. */
function lamp(P: PortCtx, x: number, y: number, z: number): void {
  const { w, h } = asz('cn.lantern');
  P.kit.animated({ kind: 'sway', pivot: [x, y, z], axis: [0.7, 0, 0.7], amplitude: SIGN_SWAY * 0.6, frequency: 0.3, followsWind: true }, () => {
    box(P.K('iron'), [x - 0.012, y - 0.12, z - 0.012], [x + 0.012, y, z + 0.012]);
    const r = w * 0.2;
    for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) adecal(P.K('openLit'), [x + nx * r, y - 0.1 - h / 2, z + nz * r], [nx, 0, nz], 'cn.lantern', false, 0);
  });
}

/** how much lower an opening under the eave sits: a straight roof drops faster from the wall than a sagging one */
const sink = (c: BCtx): number => (isHard(local(c)) ? 0.12 : 0);

/** The brick front of a house: a recessed granite porch with the door, stone-barred windows, a painted frieze. */
function brickFront(c: BCtx, f: Face, H: number, o: { door: string; doorT: number; grand?: boolean; lit: () => boolean; W: Surface }): void {
  const y0 = c.base;
  const wb = Math.min(f.len - 0.5, o.grand ? 3.1 : 2.3);
  const t = Math.max(wb / 2 + 0.2, Math.min(f.len - wb / 2 - 0.2, o.doorT));
  const rec = 0.55;
  const G = surf(c, GRANITE);
  const B = surf(c, o.W);
  const parts: [number, number][] = [[0, t - wb / 2], [t + wb / 2, f.len]];
  for (const [a, b] of parts) {
    if (b - a < 0.05) continue;
    fquad(B, f, a, b, y0 - 0.3, H, 0, y0, 0.8, 1);
    fbox(G, f, a - (a === 0 ? 0.05 : 0), b + (b === f.len ? 0.05 : 0), y0 - 0.3, y0 + SKIRT, 0, 0.05, { v0: y0, shadeBottom: 0.65 });
    fbox(G, f, a - (a === 0 ? 0.08 : 0), b + (b === f.len ? 0.08 : 0), y0 + SKIRT, y0 + SKIRT + 0.08, 0, 0.09);
  }
  // porch: back wall, returns, floor, lintel beam
  fquad(o.grand ? surf(c, RED) : G, f, t - wb / 2, t + wb / 2, y0 - 0.05, H, -rec, y0, 0.7, 0.85);
  for (const s of [-1, 1]) {
    const e = t + (s * wb) / 2;
    const p0 = fp(f, e, y0 - 0.05, -rec);
    const p1 = fp(f, e, y0 - 0.05, 0);
    const n: V3 = [-f.u[0] * s, 0, -f.u[2] * s];
    G.quadW(p0, p1, [p1[0], H, p1[2]], [p0[0], H, p0[2]], f.n, [0, 1, 0], 0, y0, n, [0.6, 0.75, 0.9, 0.7]);
    if (o.grand) {
      const q = fp(f, e - s * 0.16, 0, -0.1);
      column(c.K, q[0], q[2], y0, H, 0.11, RED);
    }
  }
  fbox(G, f, t - wb / 2, t + wb / 2, y0 - 0.3, y0 + 0.06, -rec, 0.12, { v0: y0 });
  fbox(G, f, t - wb / 2 + 0.25, t + wb / 2 - 0.25, y0 - 0.3, y0 - 0.06, 0.12, 0.46, { v0: y0 });
  fbox(surf(c, RED), f, t - wb / 2, t + wb / 2, H - 0.42, H - 0.24, -0.14, 0);
  const dz = asz(o.door);
  adecal(c.K('open'), fp(f, t, y0 + 0.06 + dz.h / 2, -rec), f.n, o.door);
  const yt = y0 + 0.1 + dz.h;
  if (H - yt > 0.95 && o.grand) adecal(c.K('ornament'), fp(f, t, Math.min(yt + 0.2 + asz('cn.plaque').h / 2, H - 0.7), -rec + 0.1), f.n, 'cn.plaque');
  else if (H - yt > 0.5 && !o.grand && c.ch.ornament) adecal(c.K('open'), fp(f, t, yt + 0.45, -rec), f.n, 'cn.fu');
  if (!isMosque(c)) for (const s of [-1, 1]) lampAt(c, fp(f, t + s * (wb / 2 - 0.42), H - 0.36, -0.02));
  // windows and frieze on the side bays
  for (const [a, b] of parts) {
    if (b - a < 0.4) continue;
    for (const x of b - a > 1.3 ? bays(b - a, 1.9, 0.25) : []) windowAt(c, f, a + x, y0 + SKIRT + 0.82 - sink(c), { id: 'cn.win', lit: o.lit(), frame: GRANITE, pad: 0.14 });
    frieze(c, f, a, b, H);
  }
}

/** Painted relief band just under the eaves. */
function frieze(c: BCtx, f: Face, a: number, b: number, H: number): void {
  if (isHard(local(c))) H -= 0.1; // a straight roof drops faster from the wall
  fbox(surf(c, LIME), f, a, b, H - 0.5, H, 0, 0.06);
  const n = Math.floor((b - a) / 2);
  for (let i = 0; i < n; i++) adecal(c.K('open'), fp(f, (a + b) / 2 + (i - (n - 1) / 2) * 2, H - 0.26, 0.06), f.n, 'cn.frieze');
}

/** Timber hall front: columns, paper-lattice leaves between them. */
function latticeFront(c: BCtx, f: Face, a: number, b: number, y0: number, H: number, d = 0, tight = false): void {
  const { w, h } = asz('cn.screen');
  const n = Math.max(1, tight ? Math.floor((b - a) / (w + 0.02)) : Math.floor((b - a - 0.2) / (w + 0.16)));
  const step = (b - a) / n;
  fquad(surf(c, RED), f, a, b, y0 - 0.1, H, d + 0.01, y0, 0.7, 0.9);
  for (let i = 0; i < n; i++) adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f, a + (i + 0.5) * step, y0 + 0.08 + h / 2 - sink(c), d + 0.02), f.n, 'cn.screen');
  for (let i = 0; i <= n; i++) {
    const p = fp(f, Math.max(a + 0.08, Math.min(b - 0.08, a + i * step)), 0, d + 0.06);
    column(c.K, p[0], p[2], y0, H - sink(c), 0.085, RED);
  }
  fbox(surf(c, BROWN), f, a, b, H - 0.3 - sink(c), H - 0.1 - sink(c), d, d + 0.1);
}

/** Plain side / back wall openings. */
function sideOpenings(c: BCtx, f: Face, y0: number, H: number, lit: () => boolean, floors = 1): void {
  if (local(c) === 'north') return; // blind gables
  for (let k = 0; k < floors; k++) {
    const y = y0 + k * c.fh + (k ? 1.15 : 1.95);
    if (y + 0.5 > H) continue;
    for (const t of bays(f.len, 2.6, 0.6)) if (c.r() < 0.62) adecal(c.K(lit() ? 'openLit' : 'open'), fp(f, t, y, 0), f.n, 'cn.round');
  }
}

// ---------------- fronts and whole buildings of other provinces (from general knowledge) ----------------
/** Northern front: brick end piers, a door bay, paper lattices over a brick sill wall; offices get vermilion columns and a painted beam. */
function northFront(c: BCtx, f: Face, H: number, lit: () => boolean, W: Surface): void {
  const y0 = c.base;
  const B = surf(c, W);
  const G = surf(c, GRANITE);
  const grand = grandKind(c.b.kind);
  const wood = grand ? RED : BROWN;
  const pier = 0.4;
  const gate = grand && f.len >= 4 && H - y0 > asz('cn.portal').h + 0.3 ? 'cn.portal' : 'cn.door';
  const dz = asz(gate);
  const hw = dz.w / 2 + 0.12;
  const t = Math.max(pier + hw, Math.min(f.len - pier - hw, c.doorT));
  const hasDoor = f.side === c.b.door;
  fquad(surf(c, DARK), f, 0, f.len, y0 - 0.3, H, 0, y0, 0.7, 0.9);
  for (const [a, b] of [[0, pier], [f.len - pier, f.len]] as const) {
    fbox(B, f, a, b, y0 - 0.3, H - 0.1, 0, 0.14, { v0: y0, shadeBottom: 0.8 });
    fbox(G, f, a - 0.02, b + 0.02, y0 - 0.3, y0 + 0.36, 0, 0.18, { v0: y0, shadeBottom: 0.7 });
  }
  const L = asz('cn.lattice');
  const sill = Math.max(0.4, Math.min(0.95, H - y0 - 0.5 - L.h));
  for (const [a, b] of hasDoor ? [[pier, t - hw], [t + hw, f.len - pier]] : [[pier, f.len - pier]]) {
    if (b - a < 0.08) continue;
    fbox(B, f, a, b, y0 - 0.3, y0 + sill, 0, 0.08, { v0: y0, shadeBottom: 0.75 });
    fbox(G, f, a, b, y0 + sill, y0 + sill + 0.07, 0, 0.13);
    const n = Math.floor((b - a) / (L.w + 0.04));
    if (!n) fquad(B, f, a, b, y0 + sill, H - 0.3, 0.02, y0);
    const step = (b - a) / Math.max(1, n);
    for (let i = 0; i < n; i++) adecal(c.K(lit() ? 'openLit' : 'open'), fp(f, a + (i + 0.5) * step, y0 + sill + 0.07 + L.h / 2, 0.02), f.n, 'cn.lattice');
    for (let i = 1; i < n; i++) fbox(surf(c, wood), f, a + i * step - 0.05, a + i * step + 0.05, y0 + sill, H - 0.3, 0, 0.09);
  }
  if (hasDoor) {
    adecal(c.K('open'), fp(f, t, y0 + 0.06 + dz.h / 2, 0.02), f.n, gate);
    fbox(G, f, t - hw, t + hw, y0 - 0.3, y0 + 0.06, 0, grand ? 0.5 : 0.34, { v0: y0 });
    for (const s of [-1, 1]) {
      const q = fp(f, t + s * hw, 0, 0.12);
      column(c.K, q[0], q[2], y0, H - 0.1, 0.09, wood);
    }
  }
  if (grand) for (const e of [pier + 0.1, f.len - pier - 0.1]) {
    const q = fp(f, e, 0, 0.12);
    column(c.K, q[0], q[2], y0, H - 0.1, 0.09, RED);
  }
  // the beam under the eave: painted in blue and green on an office
  fbox(surf(c, grand ? RED : BROWN), f, pier, f.len - pier, H - 0.5, H - 0.11, 0, 0.12);
  const fz = asz('cn.frieze');
  if (grand) for (let i = 0, n = Math.floor((f.len - pier * 2) / fz.w); i < n; i++) adecal(c.K('open'), fp(f, f.len / 2 + (i - (n - 1) / 2) * fz.w, H - 0.31, 0.12), f.n, 'cn.frieze');
  if (grand && hasDoor && !isMosque(c)) for (const s of [-1, 1]) lampAt(c, fp(f, t + s * (hw + 0.3), H - 0.4, 0.3));
}

/** Upper storeys of a northern house: brick with a string course and lattices in timber frames. */
function northUpper(c: BCtx, f: Face, lit: () => boolean): void {
  for (let k = 1; k < c.floors; k++) {
    const y = c.base + k * c.fh;
    fquad(surf(c, c.wall), f, 0, f.len, y, y + c.fh, 0, c.base, 0.95, 1);
    fbox(surf(c, RIDGE_BRICK), f, 0, f.len, y - 0.04, y + 0.06, 0, 0.07);
    for (const t of bays(f.len, 1.6, 0.35)) windowAt(c, f, t, y + 0.55 + asz('cn.lattice').h / 2, { id: 'cn.lattice', lit: lit(), frame: BROWN, pad: 0.07, sill: GRANITE });
  }
}

/** The flat grey-earth house of the northern plain: brick corners and foot, mud plaster between, a rolled lime-and-earth roof behind a low brick eave. */
function earthHouse(c: BCtx, lit: () => boolean): void {
  const B = surf(c, c.wall);
  for (const f of Object.values(c.F)) {
    fquad(surf(c, EARTH_WALL), f, 0, f.len, c.base + 0.55, c.H, 0, c.base, 0.85, 1);
    fbox(B, f, 0, f.len, c.base - 0.3, c.base + 0.6, 0, 0.06, { v0: c.base, shadeBottom: 0.7 });
    for (const [a, b] of [[0, 0.42], [f.len - 0.42, f.len]] as const) fbox(B, f, a, b, c.base + 0.6, c.H - 0.12, 0, 0.06, { v0: c.base });
  }
  const f = c.doorF;
  const d = asz('cn.door');
  adecal(c.K('open'), fp(f, c.doorT, c.base + d.h / 2, 0.07), f.n, 'cn.door');
  for (const w of new Set([c.front, f]))
    for (const [a, b] of w === f ? [[0.45, c.doorT - 0.95], [c.doorT + 0.95, w.len - 0.45]] : [[0.45, w.len - 0.45]]) for (const t of b - a > 1.05 ? bays(b - a, 1.6, 0).map((x) => a + x) : []) windowAt(c, w, t, c.base + 1.0 + asz('cn.lattice').h / 2, { id: 'cn.lattice', lit: lit(), frame: BROWN, pad: 0.06, sill: GRANITE });
  for (let k = 1; k < c.floors; k++) for (const t of bays(c.front.len, 1.7, 0.45)) windowAt(c, c.front, t, c.base + k * c.fh + 0.75 + asz('cn.lattice').h / 2, { id: 'cn.lattice', lit: lit(), frame: BROWN, pad: 0.06, sill: GRANITE });
}
function earthRoof(c: BCtx): void {
  const { h, t, out } = EARTH_ROOF;
  surf(c, { mat: 'screed', tint: [0.6, 0.54, 0.44] }).quadW([c.x0, c.H, c.z1], [c.x1, c.H, c.z1], [c.x1, c.H, c.z0], [c.x0, c.H, c.z0], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
  for (const f of Object.values(c.F)) {
    // two stepped courses, then the coping
    fbox(surf(c, c.wall), f, -0.04, f.len + 0.04, c.H - 0.2, c.H - 0.08, 0, 0.06, { skip: { bottom: false } });
    fbox(surf(c, RIDGE_BRICK), f, -0.08, f.len + 0.08, c.H - 0.08, c.H + 0.04, -t, 0.1, { skip: { bottom: false } });
    fbox(surf(c, c.wall), f, -out, f.len + out, c.H + 0.04, c.H + h, -t, out, { skip: { bottom: false } });
  }
  // rain runs off through clay spouts at the front
  for (const x of [0.7, c.front.len - 0.7]) fbox(surf(c, RIDGE_BRICK), c.front, x - 0.08, x + 0.08, c.H - 0.02, c.H + 0.08, 0, 0.42, { skip: { bottom: false } });
  c.parapetTop = c.H + h;
  note(c, c.parapetTop);
}

/** Thatch blanket with a rounded ridge: seaweed laid thick on a rubble house, or grass held down by bamboo. */
function thatchRoof(c: BCtx, R: Rect, H: number, alongX: boolean, W: Surface): void {
  const M: Map3 = (a, y, q) => (alongX ? [a, y, q] : [q, y, a]);
  const [a0, a1, c0, c1] = alongX ? [R.x0, R.x1, R.z0, R.z1] : [R.z0, R.z1, R.x0, R.x1];
  const half = (c1 - c0) / 2;
  const T = thatchOf(c.b, half, H);
  const cm = (c0 + c1) / 2;
  const A0 = a0 - T.endOver;
  const A1 = a1 + T.endOver;
  const N = Math.max(4, Math.ceil((A1 - A0) / 0.8));
  const S = T.sea ? SEAWEED : STRAW;
  const G = surf(c, S);
  const cut = c.K(S.mat, mul(S.tint, T.sea ? 0.72 : 0.8)); // the trimmed edge, darker
  const under = c.K(S.mat, mul(S.tint, 0.4));
  const J = THATCH_S.length - 1;
  const P = (i: number, j: number, s: number, dy = 0): V3 => M(A0 + ((A1 - A0) * i) / N, T.y((2 * i) / N - 1, THATCH_S[j]) + dy, cm + s * T.C * THATCH_S[j]);
  for (const s of [1, -1]) {
    for (let j = 0; j < J; j++) {
      // long strands: every band is drawn out of the inside of one course of the texture (half a unit), clear of the shadow line between two courses
      const v = ((j * 3 + (s > 0 ? 1 : 4)) % 8) * 0.5 + 0.07;
      const dv = 0.36;
      const sh = (k: number) => 0.8 + 0.3 * (1 - THATCH_S[k]);
      for (let i = 0; i < N; i++) {
        const [p, q] = [i, i + 1].map((k) => A0 + ((A1 - A0) * k) / N + j * 0.37);
        G.quad(P(i, j, s), P(i + 1, j, s), P(i + 1, j + 1, s), P(i, j + 1, s), [[p, v], [q, v], [q, v + dv], [p, v + dv]], M(0, 1, s * 0.4), [sh(j), sh(j), sh(j + 1), sh(j + 1)]);
      }
    }
    for (let i = 0; i < N; i++) {
      const [p, q] = [i, i + 1].map((k) => A0 + ((A1 - A0) * k) / N);
      cut.quad(P(i, 0, s, -T.th), P(i + 1, 0, s, -T.th), P(i + 1, 0, s), P(i, 0, s), [[p, 0], [q, 0], [q, T.th], [p, T.th]], M(0, 0, s), [0.7, 0.7, 1, 1]);
      const w = (k: number): V3 => M(A0 + ((A1 - A0) * k) / N, H - 0.02, cm + s * (half - 0.05));
      under.quad(P(i, 0, s, -T.th), P(i + 1, 0, s, -T.th), w(i + 1), w(i), [[p, 0], [q, 0], [q, 0.6], [p, 0.6]], [0, -1, 0]);
    }
    // gables: the wall up to the thatch, the cut end of the blanket over it
    for (const [i, ae, dir] of [[0, a0, -1], [N, a1, 1]] as const)
      for (let j = 0; j < J; j++) {
        const y = (k: number) => T.y((2 * (ae - A0)) / (A1 - A0) - 1, THATCH_S[k]) - T.th * 0.6;
        const qq = (k: number) => Math.min(half, T.C * THATCH_S[k]);
        const lo = (k: number): V3 => M(ae, H - 0.04, cm + s * qq(k));
        const hi = (k: number): V3 => M(ae, Math.max(H - 0.04, y(k)), cm + s * qq(k));
        surf(c, W).quadW(lo(j), lo(j + 1), hi(j + 1), hi(j), M(0, 0, 1), [0, 1, 0], 0, c.base, M(dir, 0, 0), [0.85, 0.85, 0.85, 0.85]);
        cut.quad(P(i, j, s, -T.th), P(i, j + 1, s, -T.th), P(i, j + 1, s), P(i, j, s), [[THATCH_S[j] * T.C, 0], [THATCH_S[j + 1] * T.C, 0], [THATCH_S[j + 1] * T.C, T.th], [THATCH_S[j] * T.C, T.th]], M(dir, 0, 0));
        under.quad(P(i, j, s, -T.th), P(i, j + 1, s, -T.th), M(ae, P(i, j + 1, s)[1] - T.th, cm + s * T.C * THATCH_S[j + 1]), M(ae, P(i, j, s)[1] - T.th, cm + s * T.C * THATCH_S[j]), [[0, 0], [0.4, 0], [0.4, 0.3], [0, 0.3]], [0, -1, 0]);
      }
  }
  const crest = Array.from({ length: N + 1 }, (_, i) => P(i, J, 1, -0.1));
  ribbon(c.K(S.mat, mul(S.tint, T.sea ? 0.78 : 0.72)), crest, crest.map((p): V3 => [p[0], p[1] + 0.1 + THATCH_ROLL.h, p[2]]), M(0, 0, 1), THATCH_ROLL.th);
  if (!T.sea) {
    // bamboo: two poles along each slope and crossed pegs astride the ridge
    const B = surf(c, BAMBOOS);
    for (const s of [1, -1]) for (const j of [2, 4]) {
      const line = Array.from({ length: N + 1 }, (_, i) => P(i, j, s, 0.0));
      ribbon(B, line, line.map((p): V3 => [p[0], p[1] + 0.05, p[2]]), M(0, 0, 1), 0.06);
    }
    const n = Math.max(3, Math.round((A1 - A0) / 1.1));
    for (let i = 0; i < n; i++) {
      const a = A0 + 0.25 + ((A1 - A0 - 0.5) * i) / (n - 1);
      const y = T.y((2 * (a - A0)) / (A1 - A0) - 1, 0);
      for (const s of [1, -1]) {
        const lo: V3[] = [M(a, y - 0.42, cm + s * 0.5), M(a, y + 0.36, cm - s * 0.14)];
        ribbon(B, lo, lo.map((p): V3 => [p[0], p[1] + 0.06, p[2]]), M(1, 0, 0), 0.06);
      }
    }
  }
  note(c, T.y(0, 0) + THATCH_ROLL.h + 0.3);
}

/** Thatched house, shop, store or slip: see thatchRoof for the two kinds. */
function thatchHouse(c: BCtx): void {
  const lit = litter(c);
  const R = rectOf(c);
  const f = c.front;
  const k = c.b.kind;
  const sea = c.b.wall === 'stone';
  const alongX = c.b.ridge === 'x' || k !== 'warehouse';
  const post = sea ? BROWN : BAMBOOS;
  const cane = c.b.wall === 'adobe' || c.b.wall === 'timber';
  if (k === 'shipyard') {
    shipyardShed(c, c.wall, post);
    thatchRoof(c, R, c.H, alongX, c.wall);
    return;
  }
  for (const w of Object.values(c.F)) {
    fquad(surf(c, c.wall), w, 0, w.len, c.base - 0.3, c.H, 0, c.base, 0.75, 1);
    if (sea) {
      // bigger stones at the foot
      fbox(c.K('granite', [0.72, 0.68, 0.62]), w, -0.05, w.len + 0.05, c.base - 0.3, c.base + 0.42, 0, 0.06, { v0: c.base, shadeBottom: 0.65 });
      continue;
    }
    fbox(surf(c, RUBBLE), w, -0.05, w.len + 0.05, c.base - 0.3, c.base + 0.16, 0, 0.08, { v0: c.base });
    if (c.b.wall === 'adobe') fquad(surf(c, CANE), w, 0, w.len, c.base + 0.16, c.base + 0.62, 0.02, c.base, 0.8, 1);
    if (!cane) continue;
    const B = surf(c, BAMBOOS);
    const n = Math.max(2, Math.round(w.len / 1.15));
    for (let i = 0; i <= n; i++) {
      const p = fp(w, Math.max(0.03, Math.min(w.len - 0.03, (i * w.len) / n)), 0, 0.03);
      cylinder(B, null, p[0], p[2], c.base, c.H, i % n ? 0.05 : 0.08, 6);
    }
    for (const y of [c.base + (c.b.wall === 'adobe' ? 0.6 : 1.0), c.H - 0.12]) fbox(B, w, 0, w.len, y, y + 0.07, 0, 0.07);
  }
  const open = k === 'shop' || k === 'tavern' || k === 'inn';
  const g1 = c.base + c.fh;
  const small = (w: Face, t: number, y: number) => windowAt(c, w, t, y, sea ? { id: 'jp.barred', lit: lit(), frame: BROWN, pad: 0.06, hood: { mat: 'granite', tint: [0.8, 0.76, 0.7] } } : { id: 'in.win', lit: lit(), frame: BAMBOOS, pad: 0.06, d: 0.02 });
  if (open) {
    const { w, h } = asz('cn.shop0');
    const side = sea ? 0.45 : 0.12;
    const n = Math.max(1, Math.floor((f.len - side * 2) / (w + 0.08)));
    const step = (f.len - side * 2) / n;
    fquad(surf(c, DARK), f, side, f.len - side, c.base, Math.min(g1, c.base + h + 0.2), 0.04, c.base, 0.7, 0.9);
    for (let i = 0; i < n; i++) adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f, side + (i + 0.5) * step, c.base + 0.04 + h / 2, 0.05), f.n, `cn.shop${k === 'shop' ? (c.ch.accent + i) % 2 : 2}`);
    fbox(surf(c, sea ? { mat: 'granite', tint: [0.8, 0.76, 0.7] } : BAMBOOS), f, side - 0.1, f.len - side + 0.1, c.base + h + 0.02, c.base + h + 0.18, 0, 0.1);
    pent(c, f, 0.05, f.len - 0.05, Math.min(c.H - 0.12, g1 - 0.05), 1.2, 0.5, sea ? SEAWEED : STRAW, post);
    for (const t of f.len > 3.4 ? [0.5, f.len - 0.5] : [f.len - 0.45]) lampAt(c, fp(f, t, c.base + Math.min(c.fh - 0.5, 2.2), 0.85));
  } else if (k === 'warehouse') {
    const p = asz('ib.wide');
    fbox(surf(c, post), c.doorF, c.doorT - p.w / 2 - 0.12, c.doorT + p.w / 2 + 0.12, c.base - 0.05, c.base + p.h + 0.12, 0, 0.11);
    adecal(c.K('open', [0.72, 0.5, 0.32]), fp(c.doorF, c.doorT, c.base + p.h / 2, 0.11), c.doorF.n, 'ib.wide');
  } else if (sea) adecal(c.K('open'), fp(c.doorF, c.doorT, c.base + asz('cn.door').h / 2, 0.07), c.doorF.n, 'cn.door');
  else {
    // a cane door in a bamboo frame, red paper strips on the posts
    const [w, h, d] = [0.55, 2.0, c.doorF];
    fbox(surf(c, BAMBOOS), d, c.doorT - w - 0.16, c.doorT + w + 0.16, c.base, c.base + h + 0.14, 0, 0.08);
    fbox(c.K('palmRib', [0.95, 0.8, 0.52]), d, c.doorT - w, c.doorT + w, c.base, c.base + h, 0, 0.11);
    for (const s of [-1, 1]) fbox(c.K('limewash', [0.72, 0.06, 0.04]), d, c.doorT + s * (w + 0.08) - 0.07, c.doorT + s * (w + 0.08) + 0.07, c.base + 0.6, c.base + 1.75, 0, 0.1);
  }
  // windows in the free wall on either side of the door, low enough to show under the hanging eave
  const ww = asz(sea ? 'jp.barred' : 'in.win').w + 0.16;
  for (const w of [c.F.south, c.F.east, c.F.west])
    for (let i = 0; i < c.floors; i++) {
      if (w === f && open && !i) continue;
      const wide = k === 'warehouse' ? 1.15 : 0.8;
      const runs = w === c.doorF && !i ? [[0.2, c.doorT - wide], [c.doorT + wide, w.len - 0.2]] : [[0.2, w.len - 0.2]];
      for (const [a, b] of runs) {
        if (b - a < ww) continue;
        const n = Math.max(1, Math.floor((b - a) / (w === f ? 1.8 : 2.4)));
        for (let j = 0; j < n; j++) if (w === f || c.r() < 0.7) small(w, a + ((j + 0.5) * (b - a)) / n, c.base + i * c.fh + 1.36);
      }
    }
  thatchRoof(c, R, c.H, alongX, c.b.wall === 'adobe' ? CANE : c.wall);
}

/** The many-eaved hall: red walls under green tiles (Canton's Tower Overlooking the Sea), or timber all the way up. Each storey stands a little inside the one below. */
function storeyTower(c: BCtx, tile: Surface): void {
  const lit = litter(c);
  const S = storeys(c.b, c.base);
  const masonry = c.b.wall === 'brick' || c.b.wall === 'plaster';
  const timber = c.b.wall === 'timber';
  const L = asz('cn.lattice');
  S.forEach(({ R, y0, y1 }, k) => {
    const F = facesR(R);
    const W: Surface = masonry ? (k < 2 && S.length > 3 ? RED_STONE : RED_WALL) : c.wall;
    for (const f of Object.values(F)) {
      fquad(surf(c, W), f, 0, f.len, k ? y0 - 0.1 : y0 - 0.3, y1, 0, c.base, k ? 0.85 : 0.7, 1);
      if (!k) {
        fbox(surf(c, GRANITE), f, -0.1, f.len + 0.1, y0 - 0.3, y0 + 0.45, 0, 0.1, { v0: y0, shadeBottom: 0.65 });
        fbox(surf(c, GRANITE), f, -0.14, f.len + 0.14, y0 + 0.45, y0 + 0.52, 0, 0.14);
      }
      const door = !k && f.side === c.b.door;
      const n = Math.max(1, Math.floor((f.len - 0.4) / (timber ? L.w + 0.1 : 1.75)));
      const step = f.len / n;
      const yw = y0 + (k ? 0.52 : 0.72) + L.h / 2;
      if (yw + L.h / 2 < y1 - 0.12)
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) * step;
          if (door && Math.abs(t - c.doorT) < 1.7) continue;
          if (timber) adecal(c.K(lit() ? 'openLit' : 'open'), fp(f, t, yw, 0.01), f.n, 'cn.lattice');
          else windowAt(c, f, t, yw, { id: 'cn.lattice', lit: lit(), frame: GRANITE, pad: 0.09 });
        }
      if (timber || !masonry) {
        const cols = Math.max(2, Math.round(f.len / 1.9));
        for (let i = 0; i <= cols; i++) {
          const p = fp(f, Math.max(0.06, Math.min(f.len - 0.06, (i * f.len) / cols)), 0, 0.05);
          if (!k) column(c.K, p[0], p[2], y0, y1 - 0.1, 0.09, timber ? RED : BROWN);
          else cylinder(surf(c, timber ? RED : BROWN), null, p[0], p[2], y0, y1 - 0.1, 0.08, 8);
        }
      }
      // beam under the eave
      fbox(surf(c, masonry ? { mat: 'limewash', tint: [0.9, 0.84, 0.7] } : BROWN), f, 0, f.len, y1 - 0.3, y1 - 0.12, 0, 0.08);
      if (k && timber) {
        const B = surf(c, RED);
        fbox(B, f, 0, f.len, y0 + 0.72, y0 + 0.79, 0.12, 0.2);
        for (let t = 0.1; t < f.len; t += 0.26) fbox(B, f, t - 0.025, t + 0.025, y0 + 0.2, y0 + 0.72, 0.13, 0.18);
      }
    }
    if (k < S.length - 1) skirtRoof(c, R, y1, tile, STOREY_EAVE.out, S[k + 1].R.x0 - R.x0, STOREY_EAVE.rise);
    else note(c, hipGable(c, R, y1, tile, masonry ? RED_WALL : RED, { alongX: c.b.w >= c.b.d }));
  });
  const p = asz('cn.portal');
  const f = c.doorF;
  fbox(surf(c, GRANITE), f, c.doorT - p.w / 2 - 0.16, c.doorT + p.w / 2 + 0.16, c.base - 0.1, Math.min(c.base + p.h + 0.12, c.base + c.fh - 0.32), 0, 0.12);
  if (p.h < c.fh - 0.2) adecal(c.K('open'), fp(f, c.doorT, c.base + p.h / 2, 0.13), f.n, 'cn.portal');
  else adecal(c.K('open'), fp(f, c.doorT, c.base + asz('cn.door').h / 2, 0.13), f.n, 'cn.door');
  for (const s of [-1, 1]) lampAt(c, fp(f, c.doorT + s * 1.45, c.base + Math.min(c.fh - 0.3, 2.3), 0.35));
}

/** Drum tower: a tall brick platform pierced by an arch, a small hall with a hip-and-gable roof on its deck. */
function drum(c: BCtx, tile: Surface): void {
  const T = drumTower(c.b, c.base);
  const B = surf(c, c.wall);
  const G = surf(c, GRANITE);
  const h = T.deck - c.base;
  for (const f of Object.values(c.F)) {
    const tc = f === c.doorF ? c.doorT : f.len / 2;
    const hw = Math.min(1.15, f.len * 0.22, (h - 0.7) * 0.42);
    const spring = T.deck - 0.62 - hw;
    const deep = 1.0;
    for (const [a, b] of [[0, tc - hw], [tc + hw, f.len]] as const) {
      fquad(B, f, a, b, c.base - 0.3, T.deck, 0, c.base, 0.78, 1);
      fbox(G, f, a - (a ? 0 : 0.08), b + (a ? 0.08 : 0), c.base - 0.3, c.base + 0.4, 0, 0.08, { v0: c.base, shadeBottom: 0.65 });
    }
    archBay(B, B, f, tc, hw, hw, spring, T.deck, -deep, 0, 'round', c.base);
    for (const s of [-1, 1]) {
      const [p0, p1] = [fp(f, tc + s * hw, c.base - 0.1, -deep), fp(f, tc + s * hw, c.base - 0.1, 0)];
      B.quadW(p0, p1, [p1[0], spring, p1[2]], [p0[0], spring, p0[2]], f.n, [0, 1, 0], 0, c.base, [-f.u[0] * s, 0, -f.u[2] * s], [0.45, 0.7, 0.8, 0.5]);
      // dressed ring round the arch
      const pts = archPoints('round', hw, 7);
      for (let i = 0; i < pts.length - 1; i++) {
        const P = (j: number, r: number): V3 => fp(f, tc + (s * pts[j][0] * (hw + r)) / hw, spring + (pts[j][1] * (hw + r)) / hw, 0.03);
        surf(c, RIDGE_BRICK).quad(P(i, 0), P(i + 1, 0), P(i + 1, 0.22), P(i, 0.22), [[0, 0], [0.3, 0], [0.3, 0.2], [0, 0.2]], f.n, i % 2 ? [1, 1, 1, 1] : [1.35, 1.35, 1.35, 1.35]);
      }
    }
    fquad(surf(c, DARK), f, tc - hw, tc + hw, c.base - 0.1, T.deck - 0.4, -deep, c.base, 0.5, 0.35);
    fbox(surf(c, { mat: 'flagstone', tint: [0.75, 0.75, 0.76] }), f, tc - hw, tc + hw, c.base - 0.3, c.base + 0.05, -deep, 0.3, { v0: c.base });
    if (f === c.doorF && asz('cn.portal').h < spring + hw - c.base + 0.3) adecal(c.K('open'), fp(f, tc, c.base + 0.05 + asz('cn.portal').h / 2, -deep), f.n, 'cn.portal');
    // courses and the parapet
    fbox(surf(c, RIDGE_BRICK), f, -0.06, f.len + 0.06, T.deck - 0.22, T.deck - 0.1, 0, 0.07, { skip: { bottom: false } });
    fbox(B, f, 0, f.len, T.deck, T.deck + T.parapet, -0.28, 0);
    const n = Math.max(3, Math.round(f.len / 0.75));
    for (let i = 0; i < n; i++) fbox(B, f, ((i + 0.16) * f.len) / n, ((i + 0.84) * f.len) / n, T.deck + T.parapet, T.deck + T.parapet + T.merlon, -0.28, 0);
  }
  surf(c, { mat: 'flagstone', tint: [0.8, 0.8, 0.82] }).quadW([c.x0, T.deck, c.z1], [c.x1, T.deck, c.z1], [c.x1, T.deck, c.z0], [c.x0, T.deck, c.z0], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
  for (const f of Object.values(facesR(T.hall))) {
    if (T.eave - T.deck > 2.2) latticeFront(c, f, 0, f.len, T.deck, T.eave, 0, true);
    else {
      fquad(surf(c, RED), f, 0, f.len, T.deck, T.eave, 0, T.deck);
      const L = asz('cn.lattice');
      for (let i = 0, n = Math.floor(f.len / (L.w + 0.1)); i < n; i++) adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f, ((i + 0.5) * f.len) / n, T.deck + 0.4 + L.h / 2, 0.01), f.n, 'cn.lattice');
    }
    const fz = asz('cn.frieze');
    for (let i = 0, n = Math.floor(f.len / fz.w); i < n; i++) adecal(c.K('open'), fp(f, f.len / 2 + (i - (n - 1) / 2) * fz.w, T.eave - 0.4, 0.12), f.n, 'cn.frieze');
  }
  note(c, hipGable(c, T.hall, T.eave, tile, RED, { alongX: c.b.w >= c.b.d })); // from the plan: a square hall's sides differ by rounding
}

/** The smooth round minaret of Canton (Kwangtah): bare white lime, a ring of corbels, a second little shaft with a pointed cap. */
function lightTower(c: BCtx, t: TowerPlan): void {
  const cx = (t.x0 + t.x1) / 2;
  const cz = (t.z0 + t.z1) / 2;
  const N = 28;
  const W = surf(c, LIME);
  const G = surf(c, GRANITE);
  const rot = Math.PI / 8;
  // a paved square the size of the plot: a round tower leaves the corners of it bare
  box(surf(c, { mat: 'flagstone', tint: [0.75, 0.75, 0.76] }), [c.b.x - 0.04, c.base - 0.3, c.b.z - 0.04], [c.b.x + c.b.w + 0.04, c.base + 0.05, c.b.z + c.b.d + 0.04]);
  ring(G, cx, cz, c.base - 0.3, c.base + 0.3, t.side / 2, 8, false, rot);
  disc(G, cx, cz, c.base + 0.3, t.side / 2, 8, rot);
  const rings = minaret(t.side, c.base, c.H);
  const P = (i: number, r: number, y: number): V3 => [cx + Math.cos((i / N) * Math.PI * 2) * r, y, cz + Math.sin((i / N) * Math.PI * 2) * r];
  rings.forEach(([r0, r1, y0, y1], k) => {
    for (let i = 0; i < N; i++) {
      const m = ((i + 0.5) / N) * Math.PI * 2;
      const u = (j: number) => (j / N) * Math.PI * 2 * rings[0][0];
      const sh = k ? 1 : 0.8;
      W.quad(P(i, r0, y0), P(i + 1, r0, y0), P(i + 1, r1, y1), P(i, r1, y1), [[u(i), y0], [u(i + 1), y0], [u(i + 1), y1], [u(i), y1]], [Math.cos(m), (r0 - r1) / (y1 - y0) + 0.01, Math.sin(m)], [sh, sh, 1, 1]);
    }
  });
  disc(W, cx, cz, rings[7][3], rings[7][1], N);
  // little square lights going round with the stair inside
  const top = rings[5][3];
  const n = 7;
  const y0 = c.base + MINARET_PORCH.top + 0.75; // clear of the porch
  for (let i = 0; i < n; i++) {
    const y = y0 + ((top - 0.8 - y0) * i) / (n - 1);
    const r = rings[0][0] * (1 - (0.3 * (y - c.base)) / (top - c.base)) * Math.cos(Math.PI / N);
    const side = [c.F.south, c.F.east, c.F.south, c.F.west][i % 4];
    const f: Face = { ...side, a: [cx + side.n[0] * r - side.u[0], 0, cz + side.n[2] * r - side.u[2]] };
    fbox(G, f, 0.76, 1.24, y - 0.26, y + 0.26, -0.2, 0.05);
    fbox(c.K('iron', [0.5, 0.45, 0.45]), f, 0.84, 1.16, y - 0.17, y + 0.17, -0.2, 0.06);
  }
  const f = c.doorF;
  const d = asz('ar.door');
  const { half, top: yp, deep, out } = MINARET_PORCH;
  const i = out(t.side);
  fbox(W, f, f.len / 2 - half + 0.1, f.len / 2 + half - 0.1, c.base - 0.3, c.base + yp - 0.12, -deep, -i - 0.08);
  fbox(G, f, f.len / 2 - half, f.len / 2 + half, c.base + yp - 0.12, c.base + yp, -deep, -i, { skip: { bottom: false } });
  adecal(c.K('open'), fp(f, f.len / 2, c.base + d.h / 2, -i - 0.07), f.n, 'ar.door'); // a mosque's tower: a pointed arch, no couplets
  note(c, rings[rings.length - 1][3]);
}

// ---------------- which building gets which plan ----------------
type Plan = 'thatch' | 'storey' | 'drum' | 'court' | 'temple' | 'yamen' | 'pavilion' | 'shophouse' | 'store' | 'hall' | 'shed' | 'terrace';
const SHOPS: Partial<Record<BuildingKind, true>> = { shop: true, tavern: true, inn: true, market: true };
function planOf(c: BCtx): Plan {
  const w = c.x1 - c.x0;
  const d = c.z1 - c.z0;
  const k = c.b.kind;
  const lc = local(c);
  if (lc === 'thatch' || lc === 'storey' || lc === 'drum') return lc;
  if (k === 'shipyard') return 'shed';
  if (k === 'temple' && w >= 6 && d >= 7) return 'temple';
  if (k === 'palace' && w >= 6 && d >= 7) return 'yamen';
  if (k === 'landmark' || c.b.roof === 'dome') return 'pavilion';
  if (c.b.roof === 'flat') return 'terrace';
  if (SHOPS[k]) return 'shophouse';
  if (k === 'warehouse') return 'store';
  if ((k === 'house' || k === 'guild' || k === 'bank') && w >= 6 && d >= 7 && c.floors === 1) return 'court';
  return 'hall';
}
const rectOf = (c: BCtx): Rect => ({ x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z1 });
const facesR = (R: Rect) => facesOf(R.x0, R.z0, R.x1, R.z1);
const litter = (c: BCtx) => () => c.b.litWindows && c.r() < 0.78;
const note = (c: BCtx, y: number) => {
  c.roofTop = Math.max(c.roofTop, y);
};

/** Roof with a raised middle third between two lower wings (large halls and temples). */
function triple(c: BCtx, R: Rect, H: number, o: RoofOpts, front: Face | null): number {
  const len = R.x1 - R.x0;
  if (len < 5.6 || isHard(local(c))) return curvedRoof(c, R, H, o);
  const w = len * 0.27;
  const up = 0.42;
  const inl = { ...o, dragons: false };
  const l = curvedRoof(c, { ...R, x1: R.x0 + w }, H, { ...inl, ends: ['swallow', 'plain'], lift: 0.12 });
  const r = curvedRoof(c, { ...R, x0: R.x1 - w }, H, { ...inl, ends: ['plain', 'swallow'], lift: 0.12 });
  const mid = { ...R, x0: R.x0 + w, x1: R.x1 - w };
  // the wall under the raised part
  const f = facesR(mid);
  const L = surf(c, LIME);
  for (const g of [f.south, f.north]) fquad(L, g, 0, g.len, H - 0.05, H + up, 0, H);
  if (front) for (let i = 0; i < Math.floor(f.south.len / 2); i++) adecal(c.K('open'), fp(f.south, f.south.len / 2 + (i - (Math.floor(f.south.len / 2) - 1) / 2) * 2, H + 0.18, 0.01), f.south.n, 'cn.frieze');
  const m = curvedRoof(c, mid, H + up, { ...o, gable: LIME, drop: up + 0.35, endOver: 0.14 });
  return Math.max(l, r, m);
}

/** Halls front and back, low wings between, an open paved court. */
function compound(c: BCtx, o: { front: 'house' | 'temple' | 'yamen'; tile: Surface; W: Surface }): void {
  const lit = litter(c);
  const D = c.z1 - c.z0;
  const temple = o.front === 'temple';
  const fd = Math.max(2.2, Math.min(3, D * 0.3));
  const yard = Math.max(1.7, D * 0.24);
  const bd = D - fd - yard;
  const sw = 1.25;
  const Hf = c.base + Math.min(c.fh, 3.2) + (temple ? 0.2 : 0);
  const Hb = Hf + (temple ? 0.75 : 0.55);
  const RF: Rect = { x0: c.x0, x1: c.x1, z0: c.z1 - fd, z1: c.z1 };
  const RB: Rect = { x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z0 + bd };
  const FF = facesR(RF);
  const FB = facesR(RB);
  // front hall
  hallWalls(c, RF, Hf, o.W, [FF.east, FF.west]);
  latticeFront(c, FF.north, sw, FF.north.len - sw, c.base, Hf);
  if (local(c) === 'north') northFront(c, FF.south, Hf, lit, o.W);
  else if (c.b.door === 'south') brickFront(c, FF.south, Hf, { door: o.front === 'house' ? 'cn.door' : 'cn.portal', doorT: c.doorT, grand: o.front !== 'house', lit, W: o.W });
  else {
    hallWalls(c, RF, Hf, o.W, [FF.south]);
    for (const t of bays(FF.south.len, 2, 0.5)) windowAt(c, FF.south, t, c.base + SKIRT + 0.82, { id: 'cn.win', lit: lit(), frame: GRANITE, pad: 0.14 });
    frieze(c, FF.south, 0, FF.south.len, Hf);
  }
  if (c.b.door !== 'south') adecal(c.K('open'), fp(c.doorF, c.doorT, c.base + asz('cn.door').h / 2, 0.06), c.doorF.n, 'cn.door');
  const north = local(c) === 'north';
  const base: RoofOpts = { alongX: true, tile: o.tile, form: 'swallow', gable: o.W };
  if (temple) note(c, triple(c, RF, Hf, { ...base, dragons: true }, FF.south));
  else if (o.front === 'yamen') note(c, triple(c, RF, Hf, base, FF.south));
  else note(c, curvedRoof(c, RF, Hf, base));
  // rear hall
  hallWalls(c, RB, Hb, o.W, [FB.east, FB.west, FB.north]);
  sideOpenings(c, FB.east, c.base, Hb, lit);
  sideOpenings(c, FB.west, c.base, Hb, lit);
  latticeFront(c, FB.south, 0, FB.south.len, c.base, Hb);
  if (temple) {
    // two tiers of eaves on the main hall
    skirtRoof(c, RB, Hb, o.tile, 0.55, 0.5, 0.55);
    const U: Rect = { x0: RB.x0 + 0.5, x1: RB.x1 - 0.5, z0: RB.z0 + 0.45, z1: RB.z1 - 0.45 };
    const Hu = Hb + 1.05;
    for (const f of Object.values(facesR(U))) {
      fquad(surf(c, RED), f, 0, f.len, Hb, Hu, 0, Hb);
      for (let i = 0; i < Math.floor(f.len / 2); i++) adecal(c.K('open'), fp(f, f.len / 2 + (i - (Math.floor(f.len / 2) - 1) / 2) * 2, Hu - 0.3, 0.01), f.n, 'cn.frieze');
    }
    note(c, hipGable(c, U, Hu, o.tile, o.W, { dragons: true }));
  } else if (o.front === 'yamen') note(c, hipGable(c, RB, Hb, o.tile, o.W));
  else note(c, curvedRoof(c, RB, Hb, base));
  // wings: single slopes falling into the court
  const z0 = RB.z1;
  const z1 = RF.z0;
  const hi = Hf - 0.15;
  const lo = Hf - 0.75;
  for (const s of [-1, 1]) {
    const xo = s < 0 ? c.x0 : c.x1;
    const xi = xo - s * sw;
    const out = s < 0 ? c.F.west : c.F.east;
    const t0 = s < 0 ? z0 - c.z0 : c.z1 - z1;
    const t1 = s < 0 ? z1 - c.z0 : c.z1 - z0;
    fquad(surf(c, o.W), out, t0, t1, c.base - 0.3, hi, 0, c.base, 0.75, 1);
    fbox(surf(c, GRANITE), out, t0, t1, c.base - 0.3, c.base + SKIRT, 0, 0.05, { v0: c.base, shadeBottom: 0.65 });
    surf(c, o.tile).quad([xi - s * 0.3, lo - 0.12, z1], [xi - s * 0.3, lo - 0.12, z0], [xo, hi, z0], [xo, hi, z1], [[z1, 0], [z0, 0], [z0, sw + 0.4], [z1, sw + 0.4]], [-s * 0.5, 1, 0]);
    fbox(surf(c, north ? RIDGE_BRICK : LIME), out, t0, t1, hi - 0.08, hi + 0.16, -0.12, 0.05);
    fbox(surf(c, o.tile), out, t0, t1, hi + 0.16, hi + 0.22, -0.16, 0.09);
    const inner: Face = s < 0 ? facesOf(c.x0, z0, xi, z1).east : facesOf(xi, z0, c.x1, z1).west;
    latticeFront(c, inner, 0, inner.len, c.base, lo);
  }
  surf(c, GRANITE).quadW([c.x0 + sw, c.base + 0.03, z1], [c.x1 - sw, c.base + 0.03, z1], [c.x1 - sw, c.base + 0.03, z0], [c.x0 + sw, c.base + 0.03, z0], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0], [0.85, 0.85, 0.75, 0.75]);
  const cx = (c.x0 + c.x1) / 2;
  const cz = (z0 + z1) / 2;
  if (temple) censer(c, cx, cz, c.base + 0.03);
  else if (o.front === 'house') {
    potted(c, cx - 0.9, cz, c.base + 0.03);
    potted(c, cx + 0.9, cz, c.base + 0.03);
  }
  c.ridge = null;
}

/** Bronze incense burner on three legs with a little roof, always smoking. */
function censer(c: BCtx, x: number, z: number, y: number): void {
  const B = c.K('copper', [1.25, 0.92, 0.55]);
  const G = c.K('granite');
  box(G, [x - 0.55, y - 0.05, z - 0.4], [x + 0.55, y + 0.2, z + 0.4]);
  for (const s of [-1, 1]) box(B, [x + s * 0.32 - 0.06, y + 0.2, z - 0.06], [x + s * 0.32 + 0.06, y + 0.5, z + 0.06]);
  cylinder(B, B, x, z, y + 0.45, y + 0.95, 0.42, 10);
  ring(B, x, z, y + 0.95, y + 1.03, 0.48, 10);
  for (const s of [-1, 1]) box(B, [x + s * 0.44 - 0.04, y + 0.95, z - 0.12], [x + s * 0.44 + 0.04, y + 1.3, z + 0.12]);
  c.P.kit.emit({ at: [x, y + 1.15, z], kind: 'smoke', rate: 2 });
}
function potted(c: BCtx, x: number, z: number, y: number): void {
  const G = c.K('glazed', [0.9, 1.1, 1.05]);
  cylinder(G, c.K('earth'), x, z, y, y + 0.4, 0.24, 8);
  for (let k = 0; k < 3; k++) {
    const T = c.K('grass', [0.9, 1.05, 0.8]);
    cylinder(T, T, x, z, y + 0.4 + k * 0.2, y + 0.62 + k * 0.2, 0.26 - k * 0.07, 6);
  }
}

/** Two-storey timber shop front between brick party walls. */
function shophouse(c: BCtx, tile: Surface): void {
  const lit = litter(c);
  const R = rectOf(c);
  const f = c.front;
  const len = f.len;
  hallWalls(c, R, c.H, c.wall, [c.F.east, c.F.west, c.F.north]);
  sideOpenings(c, c.F.east, c.base, c.H, lit, c.floors);
  sideOpenings(c, c.F.west, c.base, c.H, lit, c.floors);
  const g1 = c.base + c.fh;
  const { w, h } = asz('cn.shop0');
  const n = Math.max(1, Math.floor((len - 0.3) / (w + 0.12)));
  const step = len / n;
  fquad(surf(c, DARK), f, 0, len, c.base - 0.3, g1, 0, c.base, 0.7, 0.9);
  const kind = c.b.kind === 'tavern' || c.b.kind === 'inn' ? 2 : c.ch.accent % 2;
  for (let i = 0; i < n; i++) adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f, (i + 0.5) * step, c.base + 0.06 + h / 2, 0), f.n, `cn.shop${kind === 2 ? 2 : (kind + i) % 2}`);
  for (let i = 0; i <= n; i++) {
    const p = fp(f, Math.max(0.1, Math.min(len - 0.1, i * step)), 0, 0.08);
    column(c.K, p[0], p[2], c.base, (c.floors > 1 ? c.H : g1) - sink(c), 0.1, BROWN);
  }
  fbox(surf(c, GRANITE), f, 0, len, c.base - 0.3, c.base + 0.06, 0, 0.35, { v0: c.base });
  for (let k = 1; k < c.floors; k++) {
    const y = c.base + k * c.fh;
    fquad(surf(c, BROWN), f, 0, len, y, y + c.fh, 0, c.base, 0.85, 1);
    const L = asz('cn.lattice');
    const m = Math.max(1, Math.floor((len - 0.2) / (L.w + 0.08)));
    for (let i = 0; i < m; i++) adecal(c.K(c.b.litWindows && c.r() < 0.85 ? 'openLit' : 'open'), fp(f, ((i + 0.5) * len) / m, y + 1.0 + L.h / 2, 0.01), f.n, 'cn.lattice');
    // rail across the upper windows
    const B = surf(c, trim(c));
    fbox(B, f, 0, len, y + 0.86, y + 0.94, 0.05, 0.16);
    for (let t = 0.12; t < len; t += 0.26) fbox(B, f, t - 0.03, t + 0.03, y + 0.35, y + 0.86, 0.08, 0.13);
    fbox(surf(c, BROWN), f, 0, len, y + 0.2, y + 0.35, 0, 0.18);
  }
  if (c.floors > 1) pent(c, f, -0.08, len + 0.08, g1 + 0.32, 1.0, 0.42, tile, null);
  else pent(c, f, 0.05, len - 0.05, g1 - 0.02, 1.05, 0.38, tile, BROWN);
  note(c, curvedRoof(c, R, c.H, { alongX: true, tile, form: c.b.roof === 'hip' || len > 5 ? 'swallow' : 'saddle', gable: c.wall, shape: c.ch.accent }));
  const y = c.base + Math.min(c.fh - 0.45, 2.35);
  for (const t of len > 3.4 ? [0.5, len - 0.5] : [len - 0.45]) lampAt(c, fp(f, t, y + 0.2, 0.75));
}

const shell: Part = (c) => {
  const lit = litter(c);
  const R = rectOf(c);
  const tile = roofTile(c);
  switch (planOf(c)) {
    case 'thatch':
      thatchHouse(c);
      break;
    case 'storey':
      storeyTower(c, tile);
      break;
    case 'drum':
      drum(c, tile);
      break;
    case 'shed':
      shipyardShed(c, isHard(local(c)) ? BROWN : c.wall, BROWN);
      break;
    case 'temple':
      compound(c, { front: 'temple', tile, W: c.wall });
      break;
    case 'yamen':
      compound(c, { front: 'yamen', tile, W: c.wall });
      break;
    case 'court':
      compound(c, { front: 'house', tile, W: c.wall });
      break;
    case 'shophouse':
      shophouse(c, tile);
      break;
    case 'store': {
      // a tea store: tall blind walls, one wide door, little barred lights under the eaves
      hallWalls(c, R, c.H, c.wall, Object.values(c.F), 1.2);
      const p = asz('ib.wide');
      fbox(surf(c, GRANITE), c.doorF, c.doorT - p.w / 2 - 0.16, c.doorT + p.w / 2 + 0.16, c.base - 0.05, c.base + p.h + 0.16, 0, 0.13);
      adecal(c.K('open', [0.62, 0.36, 0.24]), fp(c.doorF, c.doorT, c.base + p.h / 2, 0.13), c.doorF.n, 'ib.wide');
      for (const f of [c.F.south, c.F.east, c.F.west]) for (const t of bays(f.len, 2, 0.6)) if (c.H - c.base > 2.7 && !(f === c.doorF && Math.abs(t - c.doorT) < 1.3 && c.H - c.base < 3.4)) windowAt(c, f, t, c.H - 0.75, { id: 'ar.slit', lit: lit(), frame: GRANITE, pad: 0.1 });
      break;
    }
    case 'pavilion': {
      // a two-tier tower: granite below, timber gallery above
      const tw = c.floors > 1;
      const g1 = c.base + (tw ? (c.floors - 1) * c.fh : c.fh);
      hallWalls(c, R, g1, tw ? c.wall : RED, Object.values(c.F), tw ? 1.2 : 0);
      if (tw) {
        const p = asz('cn.portal');
        adecal(c.K('open'), fp(c.doorF, c.doorT, c.base + p.h / 2, 0.1), c.doorF.n, 'cn.portal');
        for (const f of [c.F.south, c.F.east, c.F.west]) for (const t of bays(f.len, 2, 0.5)) if (!(f === c.doorF && Math.abs(t - c.doorT) < 1.6)) windowAt(c, f, t, c.base + 1.95, { id: 'cn.win', lit: lit(), frame: GRANITE, pad: 0.14 });
        for (const f of [c.F.south, c.F.east, c.F.west]) frieze(c, f, 0, f.len, g1);
        skirtRoof(c, R, g1, tile, 0.75, 0.45, 0.6);
        const U: Rect = { x0: R.x0 + 0.45, x1: R.x1 - 0.45, z0: R.z0 + 0.45, z1: R.z1 - 0.45 };
        for (const f of Object.values(facesR(U))) latticeFront(c, f, 0, f.len, g1 + 0.25, c.H + 0.35);
      } else {
        for (const f of Object.values(c.F)) latticeFront(c, f, 0, f.len, c.base, g1);
        fbox(surf(c, GRANITE), c.front, -0.4, c.front.len + 0.4, c.base - 0.3, c.base + 0.06, 0, 0.5);
      }
      break;
    }
    case 'terrace':
      if (local(c) === 'north') {
        earthHouse(c, lit);
        break;
      }
      hallWalls(c, R, c.H, c.wall, Object.values(c.F), 1.2);
      adecal(c.K('open'), fp(c.doorF, c.doorT, c.base + asz('cn.door').h / 2, 0.1), c.doorF.n, 'cn.door');
      break;
    case 'hall': {
      const up = c.floors > 1;
      if (local(c) === 'north') {
        hallWalls(c, R, c.H, c.wall, [c.F.east, c.F.west, c.F.north]);
        northFront(c, c.front, up ? c.base + c.fh : c.H, lit, c.wall);
        northUpper(c, c.front, lit);
        if (c.doorF !== c.front) adecal(c.K('open'), fp(c.doorF, c.doorT, c.base + asz('cn.door').h / 2, 0.1), c.doorF.n, 'cn.door');
        break;
      }
      hallWalls(c, R, c.H, c.wall, c.b.door === 'south' && c.x1 - c.x0 >= 3 ? [c.F.east, c.F.west, c.F.north] : Object.values(c.F));
      if (c.b.door === 'south' && c.x1 - c.x0 >= 3) brickFront(c, c.front, up ? c.base + c.fh : c.H, { door: 'cn.door', doorT: c.doorT, lit, W: c.wall });
      else {
        adecal(c.K('open'), fp(c.doorF, c.doorT, c.base + asz('cn.door').h / 2, 0.1), c.doorF.n, 'cn.door');
        for (const t of bays(c.front.len, 1.8, 0.4)) if (c.doorF !== c.front) windowAt(c, c.front, t, c.base + SKIRT + 0.82, { id: 'cn.win', lit: lit(), frame: GRANITE, pad: 0.14 });
      }
      for (let k = 1; k < c.floors; k++) {
        const y = c.base + k * c.fh;
        const f = c.front;
        fquad(surf(c, c.wall), f, 0, f.len, y, y + c.fh, 0, c.base, 0.95, 1);
        for (const t of bays(f.len, 1.7, 0.35)) windowAt(c, f, t, y + 1.25 - sink(c), { id: 'cn.win', lit: lit(), frame: GRANITE, pad: 0.12 });
        frieze(c, f, 0, f.len, c.H);
      }
      sideOpenings(c, c.F.east, c.base, c.H, lit, c.floors);
      sideOpenings(c, c.F.west, c.base, c.H, lit, c.floors);
      break;
    }
  }
};

// ---------------- roofs (the compounds and shop houses have built theirs) ----------------
const gableRoof = (hip: boolean): Part => (c) => {
  const p = planOf(c);
  const R = rectOf(c);
  const tile = roofTile(c);
  const alongX = c.b.ridge === 'x' || c.b.kind !== 'warehouse';
  switch (p) {
    case 'hall':
    case 'store': {
      const grand = c.b.kind === 'guild' || c.b.kind === 'harbor' || c.b.kind === 'palace' || c.b.kind === 'temple';
      if (hip && grand) note(c, hipGable(c, R, c.H, tile, c.wall));
      else if (grand) note(c, triple(c, R, c.H, { alongX: true, tile, form: 'swallow', gable: c.wall, dragons: c.b.kind === 'temple' }, c.front));
      else note(c, curvedRoof(c, R, c.H, { alongX, tile, form: p === 'store' || c.ch.accent === 1 || c.ch.accent === 2 ? 'saddle' : 'swallow', gable: c.wall, shape: c.ch.accent + c.ch.tint, pendant: p !== 'store' }));
      break;
    }
    case 'pavilion': {
      const tw = c.floors > 1;
      const U: Rect = tw ? { x0: R.x0 + 0.45, x1: R.x1 - 0.45, z0: R.z0 + 0.45, z1: R.z1 - 0.45 } : R;
      note(c, hipGable(c, U, tw ? c.H + 0.35 : c.base + c.fh, tile, RED));
      break;
    }
    case 'shed':
      note(c, curvedRoof(c, R, c.H, { alongX: true, tile, form: 'saddle', gable: isHard(local(c)) ? BROWN : c.wall, pendant: false }));
      break;
    default:
  }
  const w = c.x1 - c.x0;
  c.ridge ??= p === 'hall' || p === 'store' || p === 'shophouse' ? { y: c.roofTop - 0.5, alongX, a0: alongX ? c.x0 : c.z0, a1: alongX ? c.x0 + w : c.z1, cm: alongX ? (c.z0 + c.z1) / 2 : (c.x0 + c.x1) / 2 } : null;
};

const roof: StyleParts['roof'] = {
  gable: gableRoof(false),
  hip: gableRoof(true),
  shed: gableRoof(false),
  flat: (c) => {
    if (planOf(c) !== 'terrace') return gableRoof(false)(c);
    if (local(c) === 'north') return earthRoof(c);
    // a brick-paved drying terrace behind a parapet of green glazed balusters
    surf(c, { mat: 'pavers', tint: [0.8, 0.86, 0.9] }).quadW([c.x0, c.H, c.z1], [c.x1, c.H, c.z1], [c.x1, c.H, c.z0], [c.x0, c.H, c.z0], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
    for (const f of Object.values(c.F)) {
      fbox(surf(c, GRANITE), f, -0.05, f.len + 0.05, c.H - 0.08, c.H + 0.12, -0.22, 0.08);
      for (let t = 0.2; t < f.len; t += 0.28) fbox(c.K('glazed'), f, t - 0.06, t + 0.06, c.H + 0.12, c.H + 0.55, -0.14, -0.02);
      fbox(surf(c, GRANITE), f, -0.05, f.len + 0.05, c.H + 0.55, c.H + 0.67, -0.2, 0.06);
    }
    c.parapetTop = c.H + 0.67;
    note(c, c.parapetTop);
  },
  dome: (c) => {
    const tw = c.floors > 1;
    const R = rectOf(c);
    const U: Rect = tw ? { x0: R.x0 + 0.45, x1: R.x1 - 0.45, z0: R.z0 + 0.45, z1: R.z1 - 0.45 } : R;
    if (planOf(c) === 'pavilion') {
      // a pyramid needs a square; an oblong hall gets the hip-and-gable roof
      const y = tw ? c.H + 0.35 : c.base + c.fh;
      note(c, c.b.w === c.b.d ? pyramid(c, U, y, roofTile(c)) : hipGable(c, U, y, roofTile(c), RED));
    }
    else gableRoof(true)(c);
  },
};

// ---------------- features ----------------
const SIGN_OF: Partial<Record<BuildingKind, string[]>> = { tavern: ['wine'], inn: ['inn'], bank: ['pawn'], shop: ['tea', 'porc', 'drug', 'rice'], market: ['rice', 'tea'], guild: ['tea'], harbor: ['ship'], shipyard: ['ship'], warehouse: ['tea'] };
/** a shop whose name says what it sells hangs that word out */
const SIGN_WORDS: [string, string][] = [['茶', 'tea'], ['棉', 'cotton'], ['布', 'cloth'], ['米', 'rice'], ['药', 'drug'], ['瓷', 'porc'], ['当', 'pawn'], ['栈', 'inn'], ['楼', 'wine']];
const features: StyleParts['features'] = {
  // a tiled gallery on columns along the front
  arcade: (c) => {
    const p = planOf(c);
    if (p === 'hall' || p === 'store') pent(c, c.front, 0.05, c.front.len - 0.05, c.base + Math.min(2.75, c.fh - 0.1), 1.15, 0.42, roofTile(c), RED);
  },
  // a pair of tall masts with square "bushels", the mark of an office or a graduate's house
  belltower: (c) => {
    for (const s of [0.5, c.front.len - 0.5]) mast(c, fp(c.front, s, c.base, 0.55), 6.2);
  },
  balcony: (c) => {
    if (c.floors < 2 || planOf(c) !== 'hall') return;
    const f = c.front;
    const y = c.base + (c.floors - 1) * c.fh;
    const B = surf(c, RED);
    fbox(surf(c, GRANITE), f, 0.3, f.len - 0.3, y - 0.05, y + 0.08, 0, 0.7);
    fbox(B, f, 0.3, f.len - 0.3, y + 0.8, y + 0.88, 0.6, 0.7);
    for (let t = 0.36; t < f.len - 0.3; t += 0.24) fbox(B, f, t - 0.025, t + 0.025, y + 0.08, y + 0.8, 0.63, 0.68);
  },
  crenellated: (c) => {
    if (local(c)) return; // there the word picks the kind of house
    if (planOf(c) === 'terrace' || (planOf(c) === 'store' && !firewall(c))) battlements(c, GRANITE, 'square', null, true);
  },
  chimney: (c) => {
    // a square kitchen flue with a tile hood
    const x = c.x1 - 0.7;
    const z = c.z0 + 0.8;
    const y = c.roofTop - 0.2;
    box(surf(c, c.wall), [x - 0.22, c.H - 0.4, z - 0.22], [x + 0.22, y, z + 0.22]);
    box(surf(c, roofTile(c)), [x - 0.32, y, z - 0.32], [x + 0.32, y + 0.1, z + 0.32], { skip: { bottom: false } });
    c.P.kit.emit({ at: [x, y + 0.2, z], kind: 'smoke', rate: 3 });
  },
  sign: (c) => {
    const ks = SIGN_OF[c.b.kind] ?? ['tea'];
    const named = SIGN_WORDS.find(([w]) => c.b.name?.includes(w))?.[1];
    const id = `cn.sign.${named ?? ks[(c.ch.tint + c.ch.accent) % ks.length]}`;
    const { w, h } = asz(id);
    const f = signFace(c) ?? c.front;
    const side = f !== c.front;
    const t = side ? (f.side === 'east' ? 0.35 : f.len - 0.35) : 0.55;
    const y = c.base + c.fh + (side ? 0.55 : 0.1);
    const d = 0.2 + w / 2;
    fbox(surf(c, BAMBOOS), f, t - 0.03, t + 0.03, y, y + 0.06, 0, w + 0.35);
    const ctr = side ? fp(f, t, y - 0.05 - h / 2, d) : fp(f, t, y - 0.05 - h / 2, 1.12);
    const n: V3 = [0, 0, 1];
    c.P.kit.animated({ kind: 'sway', pivot: [ctr[0], y, ctr[2]], axis: norm([1, 0, 0.5]), amplitude: SIGN_SWAY, frequency: 0.32, followsWind: true }, () => {
      adecal(c.K('ornament'), ctr, n, id, false, 0.012);
      adecal(c.K('ornament'), ctr, [0, 0, -1], id, false, 0.012);
    });
  },
};
const BAMBOOS: Surface = { mat: 'wood', tint: BAMBOO };

function mast(c: BCtx, p: V3, h: number): void {
  const [x, y, z] = p;
  const G = c.K('granite');
  box(G, [x - 0.2, y - 0.2, z - 0.14], [x + 0.2, y + 0.75, z + 0.14]);
  const W = surf(c, RED);
  cylinder(W, W, x, z, y, y + h, 0.07, 6);
  for (const k of [0.55, 0.75]) {
    const T = c.K('wood', [0.75, 0.55, 0.25]);
    box(T, [x - 0.3, y + h * k, z - 0.3], [x + 0.3, y + h * k + 0.28, z + 0.3], { skip: { bottom: false } });
  }
  note(c, y + h);
}

/** Guardian lion on a plinth. */
function lion(K: KFn, x: number, z: number, y: number, s: number): void {
  const G = K('granite');
  const D = K('granite', [0.86, 0.86, 0.88]);
  box(G, [x - 0.26, y - 0.1, z - 0.36], [x + 0.26, y + 0.36, z + 0.36]);
  box(D, [x - 0.17, y + 0.36, z - 0.26], [x + 0.17, y + 0.66, z + 0.16]); // haunches
  box(D, [x - 0.15, y + 0.36, z + 0.04], [x + 0.15, y + 0.86, z + 0.24]); // chest
  box(G, [x - 0.2, y + 0.82, z + 0.0], [x + 0.2, y + 1.18, z + 0.34]); // head
  box(D, [x - 0.24, y + 0.9, z - 0.08], [x + 0.24, y + 1.12, z + 0.04]); // mane
  box(G, [x - 0.1, y + 0.86, z + 0.34], [x + 0.1, y + 0.98, z + 0.42]); // jaw
  box(D, [x - 0.06, y + 0.6, z - 0.34], [x + 0.06, y + 0.98, z - 0.24]); // tail
  box(K('copper', [1.2, 0.85, 0.5]), [x + s * 0.2 - 0.09, y + 0.36, z + 0.2], [x + s * 0.2 + 0.09, y + 0.52, z + 0.36]);
}

const kinds: StyleParts['kinds'] = {
  house: () => {},
  warehouse: (c) => {
    crates(c, c.front, [0.5, 1.2, c.front.len - 0.5], 2);
  },
  market: () => {},
  tavern: (c) => {
    const p = fp(c.front, 0.45, 0, 0.55);
    jars(c.P, p[0], p[2], c.base, 7, [0.62, 0.42, 0.3]);
  },
  shipyard: (c) => {
    timberStack(c, c.F.east, c.F.east.len / 2);
  },
  harbor: (c) => {
    flagpole(c, c.x0 - 0.35, c.z1 + 0.35, c.base, 6.4, 'flag.cn', RED);
  },
  inn: () => {},
  bank: () => {},
  shop: () => {},
  guild: (c) => {
    for (const s of [-1, 1]) {
      const p = fp(c.front, c.doorT + s * 1.75, c.base, 0.5);
      lion(c.K, p[0], p[2], c.base, -s);
    }
  },
  palace: (c) => {
    for (const s of [-1, 1]) {
      const p = fp(c.front, c.doorT + s * 2.1, c.base, 0.55);
      lion(c.K, p[0], p[2], c.base, -s);
    }
  },
  temple: (c) => {
    if (isMosque(c)) return;
    for (const s of [-1, 1]) {
      const p = fp(c.front, c.doorT + s * 2.1, c.base, 0.55);
      lion(c.K, p[0], p[2], c.base, -s);
    }
  },
  landmark: () => {},
};

// ---------------- pagoda ----------------
/** Octagonal pagoda: flared eaves on every storey, doors and guardians by turns, an iron spire.
 * The wall picks the kind: `stone` granite throughout (Quanzhou; with `slate` tiles a darker stone, Fuzhou's Black Pagoda),
 * `whitewash` a limewashed brick body on a stone base (Fuzhou's White Pagoda), `brick` / `timber` an ochre brick body
 * with timber eaves, posts and railings (Ningbo's Tianfeng Pagoda before its 1798 fire). */
function pagoda(c: BCtx, t: TowerPlan): void {
  const cx = (t.x0 + t.x1) / 2;
  const cz = (t.z0 + t.z1) / 2;
  const dark = c.b.wall === 'stone' && c.b.roofTile === 'slate';
  const wooden = c.b.wall === 'brick' || c.b.wall === 'timber';
  const lime = c.b.wall === 'whitewash';
  const G = surf(c, dark ? { mat: 'granite', tint: [0.52, 0.52, 0.56] } : GRANITE);
  const body = lime ? surf(c, LIME) : wooden ? surf(c, { mat: 'limewash', tint: [0.98, 0.8, 0.5] }) : G;
  const edge = wooden ? surf(c, RED) : G; // eave edges, rails and posts are timber on the wooden-eaved kind
  const rot = Math.PI / 8;
  const R0 = (t.side / 2) * 1.04;
  const oct = (r: number, y: number, k: number): V3 => [cx + Math.cos(rot + (k * Math.PI) / 4) * r, y, cz + Math.sin(rot + (k * Math.PI) / 4) * r];
  // carved base in two steps with a rail
  ring(G, cx, cz, c.base - 0.3, c.base + 0.35, R0 + 0.75, 8, false, rot);
  disc(G, cx, cz, c.base + 0.35, R0 + 0.75, 8, rot);
  ring(G, cx, cz, c.base + 0.35, c.base + 0.7, R0 + 0.35, 8, false, rot);
  disc(G, cx, cz, c.base + 0.7, R0 + 0.35, 8, rot);
  const D = wooden ? surf(c, BROWN) : surf(c, { mat: 'granite', tint: dark ? [0.42, 0.42, 0.46] : [0.8, 0.8, 0.82] });
  let y = c.base + 0.7;
  const n = c.floors;
  const eave = (r: number, ye: number, reach: number, rise: number, tip: number, inner: number) => {
    for (let k = 0; k < 8; k++) {
      const N = 4;
      const am = rot + ((k + 0.5) * Math.PI) / 4;
      const out: V3 = [Math.cos(am), 0, Math.sin(am)];
      const P = (w: number, j: number): V3 => {
        const rr = r + reach + (inner - r - reach) * j;
        const a = oct(rr, 0, k);
        const b = oct(rr, 0, k + 1);
        return [a[0] + (b[0] - a[0]) * w, ye + rise * sweep(j) + tip * Math.abs(2 * w - 1) ** 4 * (1 - j), a[2] + (b[2] - a[2]) * w];
      };
      for (let i = 0; i < N; i++) {
        const w0 = i / N;
        const w1 = (i + 1) / N;
        const L = 2 * (r + reach) * Math.sin(Math.PI / 8);
        const u = (w: number) => w * L;
        for (const [j0, j1] of [[0, 0.5], [0.5, 1]] as const) surf(c, GREY).quad(P(w0, j0), P(w1, j0), P(w1, j1), P(w0, j1), [[u(w0), j0], [u(w1), j0], [u(w1), j1], [u(w0), j1]], [out[0] * 0.6, 1, out[2] * 0.6]);
        const dn = (p: V3): V3 => [p[0], p[1] - 0.14, p[2]];
        edge.quad(dn(P(w0, 0)), dn(P(w1, 0)), P(w1, 0), P(w0, 0), [[u(w0), 0], [u(w1), 0], [u(w1), 0.14], [u(w0), 0.14]], out);
        const wa = oct(r, ye - 0.22, k);
        const wb = oct(r, ye - 0.22, k + 1);
        const W = (w: number): V3 => [wa[0] + (wb[0] - wa[0]) * w, ye - 0.3, wa[2] + (wb[2] - wa[2]) * w];
        D.quad(dn(P(w0, 0)), dn(P(w1, 0)), W(w1), W(w0), [[u(w0), 0], [u(w1), 0], [u(w1), 0.5], [u(w0), 0.5]], [out[0] * 0.2, -1, out[2] * 0.2], [0.7, 0.7, 0.55, 0.55]);
      }
      // corner ribs with a turned-up tip
      const a = P(0, 1);
      const b = P(0, 0);
      const d = norm([b[0] - a[0], 0, b[2] - a[2]]);
      const lo: V3[] = [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.02, (a[2] + b[2]) / 2], b, [b[0] + d[0] * 0.14, b[1] + 0.14, b[2] + d[2] * 0.14]];
      ribbon(G, lo, lo.map((p, i): V3 => [p[0], p[1] + (i === 3 ? 0.06 : 0.12), p[2]]), [-d[2], 0, d[0]], 0.11);
    }
  };
  for (let k = 0; k < n; k++) {
    const r = R0 * (1 - k * 0.065);
    const top = y + c.fh * (1 - k * 0.03);
    ring(body, cx, cz, y - 0.05, top, r, 8, false, rot);
    const ap = r * Math.cos(Math.PI / 8);
    for (let s = 0; s < 8; s++) {
      const am = rot + ((s + 0.5) * Math.PI) / 4;
      const out: V3 = [Math.cos(am), 0, Math.sin(am)];
      const door = (s + k) % 2 === 0;
      const id = door ? 'cn.niche' : lime || wooden ? 'cn.win' : 'cn.guard';
      const h = asz(id).h;
      adecal(c.K(door && c.b.litWindows ? 'openLit' : 'open'), [cx + out[0] * ap, y + (id === 'cn.win' ? 0.6 : 0.12) + h / 2, cz + out[2] * ap], out, id);
      // column on the corner
      const q = oct(r + 0.01, 0, s);
      cylinder(D, null, q[0], q[2], y, top, 0.07, 6);
    }
    if (k > 0) {
      // the gallery rail
      ring(D, cx, cz, y + 0.02, y + 0.42, r + 0.24, 8, false, rot);
      ring(D, cx, cz, y + 0.02, y + 0.42, r + 0.2, 8, true, rot);
      disc(G, cx, cz, y + 0.02, r + 0.24, 8, rot);
    }
    const reach = wooden ? 0.18 : lime ? -0.15 : 0;
    if (k < n - 1) eave(r, top, 0.55 + reach, 0.3, 0.2, r * 0.92);
    else eave(r, top, 0.6 + reach, r * 0.95, 0.24, 0.12);
    y = top + (k < n - 1 ? 0.22 : r * 0.95);
  }
  const I = c.K('iron', [2.2, 2, 1.8]);
  box(I, [cx - 0.05, y - 0.2, cz - 0.05], [cx + 0.05, y + 2.3, cz + 0.05]);
  for (let i = 0; i < 6; i++) {
    const rr = 0.32 - i * 0.035;
    ring(I, cx, cz, y + 0.2 + i * 0.28, y + 0.28 + i * 0.28, rr, 8);
    disc(I, cx, cz, y + 0.28 + i * 0.28, rr, 8);
  }
  const O = c.K('copper', [1.6, 1.2, 0.6]);
  cylinder(O, O, cx, cz, y + 2.1, y + 2.4, 0.15, 8);
  note(c, y + 2.4);
}

function tower(c: BCtx, t: TowerPlan): void {
  if (t.crown === 'belfry') {
    if (local(c) === 'minaret') lightTower(c, t);
    else pagoda(c, t);
    return;
  }
  // a gun tower: granite, loopholes, a parapet with a small tiled look-out
  const R = rectOf(c);
  hallWalls(c, R, c.H, GRANITE, Object.values(c.F), 0);
  adecal(c.K('open'), fp(c.doorF, c.doorT, c.base + asz('cn.door').h / 2, 0), c.doorF.n, 'cn.door');
  for (const f of Object.values(c.F)) for (let k = 1; k < c.floors; k++) for (const x of bays(f.len, 1.6, 0.4)) adecal(c.K(c.b.litWindows && k % 2 ? 'openLit' : 'open'), fp(f, x, c.base + (k + 0.5) * c.fh, 0), f.n, 'ar.slit');
  battlements(c, GRANITE, 'square', null, true);
  const U: Rect = { x0: R.x0 + 0.5, x1: R.x1 - 0.5, z0: R.z0 + 0.5, z1: R.z1 - 0.5 };
  for (const f of Object.values(facesR(U))) latticeFront(c, f, 0, f.len, c.H, c.H + 2.1);
  note(c, c.b.w === c.b.d ? pyramid(c, U, c.H + 2.1, GREY) : hipGable(c, U, c.H + 2.1, GREY, GRANITE));
}

const parts: StyleParts = {
  surfaces(b: Building, ch) {
    const lc = chineseLocal(b);
    const brick: Laid = lc === 'north' || lc === 'lingnan' || lc === 'drum' ? GREY_BRICKS[ch.tint] : { mat: 'cnBrick', tint: BRICKS[ch.tint] };
    if (lc === 'thatch' && b.wall !== 'brick' && b.wall !== 'plaster' && b.wall !== 'whitewash') return { wall: b.wall === 'stone' ? RUBBLE : b.wall === 'adobe' ? DAUB : CANE, trim: DARK };
    switch (b.wall) {
      case 'brick':
        return { wall: brick, trim: GRANITE };
      case 'stone':
        return { wall: { mat: 'cnRubble', tint: BRICKS[(ch.tint + 1) & 3] }, trim: GRANITE };
      case 'plaster':
        return { wall: { mat: 'limewash', tint: [1.02, 0.99, 0.93] }, trim: GRANITE };
      case 'whitewash':
        return { wall: LIME, trim: GRANITE };
      case 'adobe':
        return { wall: { mat: 'adobe', tint: [1.1, 1.02, 0.86] }, trim: GRANITE };
      case 'timber':
        return { wall: BROWN, trim: DARK };
    }
  },
  kindFeatures: {},
  shell,
  openings: () => {},
  roof,
  features,
  kinds,
  tower,
};

// ---------------- port props ----------------
/** Street light: a bracketed post on a granite foot, a red lantern hanging from the arm. */
function lantern(P: PortCtx, cx: number, cz: number, h: number): void {
  const G = P.K('granite');
  const W = P.K('wood', [0.3, 0.1, 0.06]);
  box(G, [cx - 0.17, h - 0.1, cz - 0.17], [cx + 0.17, h + 0.3, cz + 0.17]);
  box(W, [cx - 0.06, h + 0.3, cz - 0.06], [cx + 0.06, h + 2.72, cz + 0.06]);
  box(W, [cx - 0.1, h + 2.5, cz - 0.045], [cx + 0.62, h + 2.58, cz + 0.045], { skip: { bottom: false } });
  const T = P.K('cnTileGrey');
  T.quad([cx - 0.24, h + 2.7, cz + 0.26], [cx + 0.74, h + 2.7, cz + 0.26], [cx + 0.66, h + 2.92, cz], [cx - 0.16, h + 2.92, cz], [[0, 0], [1, 0], [1, 0.35], [0, 0.35]], [0, 1, 0.8]);
  T.quad([cx + 0.74, h + 2.7, cz - 0.26], [cx - 0.24, h + 2.7, cz - 0.26], [cx - 0.16, h + 2.92, cz], [cx + 0.66, h + 2.92, cz], [[0, 0], [1, 0], [1, 0.35], [0, 0.35]], [0, 1, -0.8]);
  lamp(P, cx + 0.44, h + 2.5, cz);
  P.lanterns.push(new THREE.Vector3(cx + 0.44, h + 2.0, cz));
}

/** A lotus tank of dressed granite. */
function fountain(P: PortCtx, cx: number, cz: number, h: number): void {
  const G = P.K('granite');
  ring(G, cx, cz, h - 0.1, h + 0.5, 0.49, 8, false, Math.PI / 8);
  ring(G, cx, cz, h + 0.1, h + 0.5, 0.39, 8, true, Math.PI / 8);
  ring(G, cx, cz, h + 0.44, h + 0.52, 0.5, 8, false, Math.PI / 8);
  fountainWater(P, cx, cz, h + 0.4, 0.39, 8, Math.PI / 8, false);
  for (const [dx, dz, r] of [[-0.14, 0.08, 0.11], [0.15, 0.12, 0.09], [0.04, -0.17, 0.1]] as const) disc(P.K('grass', [0.9, 1.1, 0.8]), cx + dx, cz + dz, h + 0.43, r, 6);
}

function well(P: PortCtx, cx: number, cz: number, h: number): void {
  const G = P.K('granite');
  box(G, [cx - 0.5, h - 0.1, cz - 0.5], [cx + 0.5, h + 0.06, cz + 0.5]);
  ring(G, cx, cz, h + 0.06, h + 0.62, 0.38, 8, false, Math.PI / 8);
  ring(G, cx, cz, h + 0.06, h + 0.62, 0.28, 8, true, Math.PI / 8);
  for (let k = 0; k < 8; k++) {
    const a = Math.PI / 8 + (k * Math.PI) / 4;
    const b = a + Math.PI / 4;
    const p = (r: number, x: number): V3 => [cx + Math.cos(x) * r, h + 0.62, cz + Math.sin(x) * r];
    G.quad(p(0.28, a), p(0.28, b), p(0.38, b), p(0.38, a), [[0, 0], [0.2, 0], [0.2, 0.1], [0, 0.1]], [0, 1, 0]);
  }
  disc(P.K('pool'), cx, cz, h + 0.25, 0.28, 8);
  cylinder(P.K('wood', BAMBOO), P.K('wood', [0.3, 0.2, 0.12]), cx + 0.36, cz + 0.36, h + 0.06, h + 0.34, 0.13, 8);
}

/** Pedlar's stall: a plank counter of goods under a big oiled-paper umbrella. */
function stall(P: PortCtx, cx: number, cz: number, h: number): void {
  const B = P.K('wood', [0.5, 0.32, 0.17]);
  const seed = Math.abs(Math.round(cx * 7 + cz * 13));
  for (const [x, z] of [[-0.58, -0.3], [0.58, -0.3], [-0.58, 0.34], [0.58, 0.34]] as const) box(B, [cx + x - 0.04, h, cz + z - 0.04], [cx + x + 0.04, h + 0.74, cz + z + 0.04]);
  box(B, [cx - 0.68, h + 0.7, cz - 0.38], [cx + 0.68, h + 0.78, cz + 0.42], { skip: { bottom: false } });
  const r = ATLAS['cn.goods'];
  const u0 = r.x / ATLAS_W;
  const u1 = (r.x + r.w) / ATLAS_W;
  const v0 = 1 - (r.y + r.h) / ATLAS_H;
  const v1 = 1 - r.y / ATLAS_H;
  P.K('ornament').quad([cx - 0.63, h + 0.84, cz + 0.4], [cx + 0.63, h + 0.84, cz + 0.4], [cx + 0.63, h + 0.92, cz - 0.34], [cx - 0.63, h + 0.92, cz - 0.34], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], [0, 1, 0]);
  box(B, [cx - 0.66, h + 0.78, cz + 0.38], [cx + 0.66, h + 0.88, cz + 0.42]);
  if (seed % 2) jars(P, cx - 0.35, cz + 0.62, h, seed, [0.62, 0.42, 0.3]);
  box(P.K('wood', BAMBOO), [cx - 0.03, h, cz - 0.28], [cx + 0.03, h + 2.45, cz - 0.22]);
  const paper: Tint[] = [[0.95, 0.62, 0.3], [0.75, 0.24, 0.16], [0.95, 0.86, 0.62], [0.36, 0.5, 0.55]];
  const tint = paper[seed % 4];
  P.kit.animated({ kind: 'sway', pivot: [cx, h + 1.2, cz - 0.25], axis: [1, 0, 0.3], amplitude: AWNING_FLUTTER * 0.7, frequency: 0.3, followsWind: true }, () => {
    const R = 1.12;
    const y = h + 2.0;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const b = ((k + 1) / 12) * Math.PI * 2;
      const m = (a + b) / 2;
      const U = P.K('canvas', k % 2 ? tint : mul(tint, 0.86));
      const p0: V3 = [cx + Math.cos(a) * R, y, cz - 0.05 + Math.sin(a) * R];
      const p1: V3 = [cx + Math.cos(b) * R, y, cz - 0.05 + Math.sin(b) * R];
      const top: V3 = [cx, h + 2.5, cz - 0.2];
      U.tri(p0, p1, top, [[0, 0], [0.6, 0], [0.3, 1]], [Math.cos(m) * 0.4, 1, Math.sin(m) * 0.4]);
      P.K('canvas', mul(tint, 0.5)).tri(p0, p1, [top[0], top[1] - 0.03, top[2]], [[0, 0], [0.6, 0], [0.3, 1]], [0, -1, 0]);
    }
  });
}

const RAMPART: Surface = { mat: 'granite', tint: [0.82, 0.81, 0.8] };

export const chinese: StyleKit = {
  id: 'chinese',
  parts,
  lantern,
  cityWall: (P, x, z, h) => curtainWall(P, x, z, h, RAMPART, 'square'),
  tower: (P, x, z, h) => wallTower(P, x, z, h, RAMPART, 'square', 4.6, 'ar.slit'),
  fountain,
  well,
  jars: (P, cx, cz, h, seed) => jars(P, cx, cz, h, seed, [0.62, 0.42, 0.3]),
  balustrade: (P, x, z, h) => balustrade(P, x, z, h, { stone: GRANITE, infill: GRANITE }),
  gate: (P, x, z, h) =>
    gateArch(P, x, z, h, {
      mat: RAMPART,
      trim: GRANITE,
      profile: 'round',
      height: 4.2,
      merlon: 'square',
      brazier: [1.2, 0.8, 0.5],
      dress: (P2, f, tc, hw, crown, h2, back) => {
        if (back) return;
        adecal(P2.K('ornament'), fp(f, tc, Math.min(crown + 0.5, h2 + 3.6), 0.05), f.n, 'cn.fu');
        for (const s of [-1, 1]) {
          const p = fp(f, tc + s * (hw + 0.35), h2 + 3.0, 0.5);
          lamp(P2, p[0], p[1], p[2]);
        }
      },
    }),
  stall,
  shipFlavor: 'chinese',
  flag: 'flag.cn',
  treeSprite: (v) => treeOf(['banyan', 'bamboo', 'citrus', 'cypress', 'banyan', 'banana'], v),
  country: 'grass',
  wildTrees: ['bamboo', 'citrus', 'broadleaf', 'bamboo', 'banana', 'citrus', 'bamboo'],
};

/** heights the port analysis reads (src/port/heights.ts keeps the same numbers) */
export const CHINESE_PITCH = PITCH;
