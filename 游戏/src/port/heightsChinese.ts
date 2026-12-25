// The chinese kit's roofs for the analysis height model: the same curves src/port/build/styles/chinese.ts
// draws, as bare facets (no materials). Its eaves sweep and its ridges end in swallowtails, so a row of
// numbers (pitch, overhang) cannot describe it; tests/heights-drift.test.ts keeps the two together.
import type { Building } from './layout.ts';

type V3 = [number, number, number];
interface Rect { x0: number; z0: number; x1: number; z1: number }
interface Opts { alongX: boolean; form: 'swallow' | 'saddle' | 'flush' | 'wok'; pitch?: number; over?: number; endOver?: number; lift?: number; ends?: ['swallow' | 'plain', 'swallow' | 'plain']; dragons?: boolean; shape?: number; bow?: number; inner?: boolean }
/** receives one flat polygon or one sloped triangle */
export type FacetSink = (pts: V3[]) => void;
interface TowerSquare extends Rect { side: number; crown: 'belfry' | 'battlements' }

const PITCH = 0.6;
const sweep = (t: number, bow = 0.4) => (1 - bow) * t + bow * t * t;
/** heights of the cn.pearl / cn.dragon atlas cards (they only lift the chimney) */
const DRAGON_H = 1.25;

// ---------------- the houses of other provinces (chinese.ts draws from the same numbers) ----------------
/**
 * Which local house a building is, from its own fields only. Everything here is from general knowledge.
 * north    grey brick, straight ridges, gables flush with the roof (Tientsin): crenellated + brick + slate
 * lingnan  grey brick, gables in the shape of a wok's handle (Canton): crenellated + brick + plastered (glazed: green tiles)
 * thatch   daub and bamboo (Taiwan) or rubble under seaweed (Liaotung, Shantung): plastered tiles, no crenellated, plain kinds
 * storey   a hall of 3+ storeys with an eave on each: landmark, neither belltower nor crenellated, short side 4+
 * drum     a brick platform with an arch and a hall on top: landmark + crenellated + brick, 2 floors
 * minaret  the smooth round Kwangtah of Canton: landmark + belltower + plaster, square, 5 floors (only once towerPlan has said it is a tower)
 */
export type ChineseLocal = 'north' | 'lingnan' | 'thatch' | 'storey' | 'drum' | 'minaret';
const THATCHED = ['house', 'shop', 'tavern', 'inn', 'warehouse', 'shipyard'];
export function chineseLocal(b: Pick<Building, 'kind' | 'wall' | 'roofTile' | 'floors' | 'w' | 'd' | 'features'>): ChineseLocal | null {
  const cren = b.features.includes('crenellated'), bell = b.features.includes('belltower');
  if (b.kind === 'landmark') {
    if (bell) return b.wall === 'plaster' && b.floors === 5 && b.w === b.d && (b.w === 3 || b.w === 4) ? 'minaret' : null;
    if (cren) return b.wall === 'brick' && b.floors === 2 ? 'drum' : null;
    return b.floors >= 3 && Math.min(b.w, b.d) >= 4 ? 'storey' : null;
  }
  if (cren) return b.wall !== 'brick' ? null : b.roofTile === 'slate' ? 'north' : b.roofTile === 'plastered' || b.roofTile === 'glazed' ? 'lingnan' : null;
  return b.roofTile === 'plastered' && THATCHED.includes(b.kind) ? 'thatch' : null;
}
/** kinds that get the bigger ridge ornaments and the vermilion columns */
export const grandKind = (k: Building['kind']): boolean => k === 'guild' || k === 'harbor' || k === 'palace' || k === 'temple' || k === 'landmark';
/** the straight roofs (north, lingnan, the towers): hardly any sag, no lift at the ends; `inner` = the upper part of a hip-and-gable roof */
export const isHard = (l: ChineseLocal | null): boolean => l === 'north' || l === 'lingnan' || l === 'storey' || l === 'drum';
export function hardRoof<T extends { form: string; pitch?: number; over?: number; inner?: boolean }>(o: T, l: ChineseLocal): T & { form: 'flush' | 'wok'; bow: number; lift: number; endOver: number } {
  return { ...o, form: l === 'lingnan' && !o.inner ? 'wok' : 'flush', pitch: o.pitch ?? 0.64, over: o.over ?? 0.42, bow: 0.14, lift: 0, endOver: 0.04 };
}
export const hardRidge = (half: number, l: ChineseLocal): number => (l === 'north' || l === 'drum' ? 0.2 : 0.34) + Math.min(0.12, half * 0.04);
/** corner flick and hip-band tip of a skirt roof */
export const hipFlick = (l: ChineseLocal | null): [number, number] => (!isHard(l) ? [0.42, 0.16] : l === 'north' || l === 'drum' ? [0.12, 0.05] : [0.26, 0.1]);
/** ridge-end beast in boxes: [from, to] inward from the end of the ridge, [bottom, top] above the ridge cap */
export const beastScale = (k: Building['kind']): number => (grandKind(k) ? 1.1 : 0.62);
export const BEAST: readonly (readonly [number, number, number, number])[] = [[0.02, 0.46, -0.12, 0.14], [-0.05, 0.2, 0.14, 0.52], [0.02, 0.34, 0.52, 0.66], [0.25, 0.36, 0.4, 0.52]];
export const beastHalf = (s: number): number => 0.05 + 0.055 * s;
/** outline of a wok-handle gable from eave to eave: distance across the ridge line, height, and the way its edge faces */
export function wokEar(C: number, Y: (t: number) => number): { q: number; y: number; n: [number, number] }[] {
  const R = Math.min(1.25, 0.24 + C * 0.36), yc = Y(1) + 0.3, a0 = -0.55;
  const p: [number, number][] = [], q1 = R * Math.cos(a0), y1 = yc + R * Math.sin(a0);
  const f: [number, number] = [C - 0.02, Y(0.01) + 0.42], m: [number, number] = [q1 + 0.22, Math.min(y1 - 0.05, Y(1 - (q1 + 0.22) / C) + 0.2)];
  for (let i = 0; i < 6; i++) {
    const u = i / 6;
    p.push([(1 - u) ** 2 * f[0] + 2 * u * (1 - u) * m[0] + u * u * q1, (1 - u) ** 2 * f[1] + 2 * u * (1 - u) * m[1] + u * u * y1]);
  }
  for (let i = 0; i <= 9; i++) p.push([i === 9 ? 0 : R * Math.cos(a0 + ((Math.PI / 2 - a0) * i) / 9), yc + R * Math.sin(a0 + ((Math.PI / 2 - a0) * i) / 9)]);
  const half = p.map(([q, y], i) => {
    const a = p[Math.max(0, i - 1)], b = i === p.length - 1 ? ([-p[i - 1][0], p[i - 1][1]] as const) : p[i + 1];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { q, y, n: [(b[1] - a[1]) / d, (a[0] - b[0]) / d] as [number, number] };
  });
  return [...half, ...half.slice(0, -1).reverse().map(({ q, y, n }) => ({ q: -q, y, n: [-n[0], n[1]] as [number, number] }))];
}
export const WOK_COPING = { off: 0.16, th: 0.42 } as const;

/** thatch: a steep blanket with a rounded ridge; `sea` = the thick seaweed roof on a rubble house */
export interface Thatch { sea: boolean; C: number; th: number; endOver: number; over: number; y: (k: number, s: number) => number }
/** s = share of the way from the ridge (0) to the eave (1) at the thatch's sampling points */
export const THATCH_S = [1, 0.82, 0.62, 0.42, 0.26, 0.13, 0] as const;
export function thatchOf(b: Pick<Building, 'wall'>, half: number, H: number): Thatch {
  const sea = b.wall === 'stone';
  const over = sea ? 0.36 : 0.5, th = sea ? 0.36 : 0.2, C = half + over, rise = sea ? Math.min(3.1, C * 1.18) : Math.min(2.5, C * 0.84), e = sea ? 0.2 : 0.1;
  const g = (s: number) => (Math.hypot(s, e) - e) / (Math.hypot(1, e) - e);
  const yE = H + th - rise * (1 - g(half / C));
  // k = -1..1 along the ridge: both ends ride up
  return { sea, C, th, over, endOver: sea ? 0.16 : 0.36, y: (k, s) => yE + rise * (1 - g(s)) + (sea ? 0.3 : 0.1) * Math.abs(k) ** 2.2 * (1 - s * 0.7) };
}
export const THATCH_ROLL = { h: 0.12, th: 0.42 } as const;

/** storeys of the many-eaved hall, bottom to top */
export const STOREY_EAVE = { out: 0.62, rise: 0.36 } as const;
export function storeys(b: Pick<Building, 'x' | 'z' | 'w' | 'd' | 'floors' | 'floorHeight'>, base: number): { R: Rect; y0: number; y1: number }[] {
  const step = Math.min(0.24, (Math.min(b.w, b.d) - 2.8) / 2 / (b.floors - 1));
  return Array.from({ length: b.floors }, (_, k) => ({ R: { x0: b.x + k * step, x1: b.x + b.w - k * step, z0: b.z + k * step, z1: b.z + b.d - k * step }, y0: base + k * b.floorHeight, y1: base + (k + 1) * b.floorHeight }));
}
/** the drum tower's platform (deck, parapet, merlons) and the hall on it */
export function drumTower(b: Pick<Building, 'x' | 'z' | 'w' | 'd' | 'floorHeight'>, base: number): { deck: number; parapet: number; merlon: number; hall: Rect; eave: number } {
  const deck = base + b.floorHeight * 1.2, i = Math.max(0.7, Math.min(b.w, b.d) * 0.16);
  return { deck, parapet: 0.36, merlon: 0.26, hall: { x0: b.x + i, x1: b.x + b.w - i, z0: b.z + i, z1: b.z + b.d - i }, eave: base + 2 * b.floorHeight + 0.15 };
}
/** the round minaret in frustums, bottom to top: [radius below, radius above, y0, y1] */
export function minaret(side: number, base: number, H: number): [number, number, number, number][] {
  const r = side * 0.45, hs = (H - base) * 0.84, y = base + hs, u = r * 0.36, out: [number, number, number, number][] = [];
  for (let i = 0; i < 6; i++) out.push([r * (1 - 0.3 * (i / 6)), r * (1 - 0.3 * ((i + 1) / 6)), base + (hs * i) / 6, base + (hs * (i + 1)) / 6]);
  out.push([r * 0.7, r * 0.82, y, y + 0.22], [r * 0.82, r * 0.82, y + 0.22, y + 0.42]);
  const v = y + 0.42, h = side * 0.42;
  out.push([u, u * 0.88, v, v + h], [u * 0.88, u * 1.12, v + h, v + h + 0.12], [u * 1.12, u * 0.86, v + h + 0.12, v + h + 0.42], [u * 0.86, u * 0.34, v + h + 0.42, v + h + 0.92], [u * 0.34, 0, v + h + 0.92, v + h + 1.4]);
  return out;
}
/** the porch at its foot: half width and height of the slab over the door, depth in from the edge of the footprint */
export const MINARET_PORCH = { half: 0.98, top: 2.67, deep: 0.8, out: (side: number) => side * 0.05 - 0.18 } as const;
/** parapet of the flat grey-earth house of the north: a low brick eave round the roof */
export const EARTH_ROOF = { h: 0.3, t: 0.26, out: 0.12 } as const;

export function chineseFacets(b: Building, ch: { tint: number; accent: number }, tw: TowerSquare | null, base: number, sink: FacetSink): void {
  const x0 = b.x, x1 = b.x + b.w, z0 = b.z, z1 = b.z + b.d;
  const W = b.w, D = b.d, fh = b.floorHeight;
  const H = base + b.floors * fh;
  let roofTop = H;
  const note = (y: number) => { roofTop = Math.max(roofTop, y); };
  const quad = (p: V3, q: V3, r: V3, s: V3) => {
    if (Math.max(p[1], q[1], r[1], s[1]) - Math.min(p[1], q[1], r[1], s[1]) < 1e-4) sink([p, q, r, s]);
    else { sink([p, q, r]); sink([p, r, s]); }
  };
  const top = (R: Rect, y: number) => sink([[R.x0, y, R.z0], [R.x1, y, R.z0], [R.x1, y, R.z1], [R.x0, y, R.z1]]);
  const disc = (x: number, z: number, y: number, r: number, n: number, rot = 0) => sink(Array.from({ length: n }, (_, i): V3 => [x + Math.cos(rot + (i / n) * Math.PI * 2) * r, y, z + Math.sin(rot + (i / n) * Math.PI * 2) * r]));
  /** top face of a ribbon: a curve given by its top points */
  const ribbon = (hi: V3[], side: V3, th: number | number[]) => {
    const T = (i: number) => (typeof th === 'number' ? th : th[i]) / 2;
    const off = (p: V3, k: number): V3 => [p[0] + side[0] * k, p[1] + side[1] * k, p[2] + side[2] * k];
    for (let i = 0; i < hi.length - 1; i++) quad(off(hi[i], T(i)), off(hi[i + 1], T(i + 1)), off(hi[i + 1], -T(i + 1)), off(hi[i], -T(i)));
  };
  const up = (pts: V3[], dy: number) => pts.map((v): V3 => [v[0], v[1] + dy, v[2]]);

  const lc = chineseLocal(b), hard = isHard(lc) ? lc : null;

  function curvedRoof(R: Rect, HH: number, opts: Opts): number {
    const o: Opts = hard ? hardRoof(opts, hard) : opts, bow = o.bow;
    const M = (a: number, y: number, q: number): V3 => (o.alongX ? [a, y, q] : [q, y, a]);
    const [a0, a1, c0, c1] = o.alongX ? [R.x0, R.x1, R.z0, R.z1] : [R.z0, R.z1, R.x0, R.x1];
    const over = o.over ?? 0.5, eo = o.endOver ?? 0.08, cm = (c0 + c1) / 2, half = (c1 - c0) / 2;
    const C = half + over, rise = C * (o.pitch ?? PITCH), tw = over / C, yE = HH - rise * sweep(tw, bow) + 0.03;
    const am = (a0 + a1) / 2, hl = (a1 - a0) / 2 + eo, lift = o.lift ?? Math.min(0.34, hl * 0.09);
    const Y = (a: number, t: number) => yE + rise * sweep(t, bow) + lift * Math.abs((a - am) / hl) ** 2.6 * (0.4 + 0.6 * t);
    const A0 = a0 - eo, A1 = a1 + eo, NT = 5, NA = Math.max(4, Math.min(12, Math.ceil((A1 - A0) / 0.9)));
    const at = (a: number, t: number, s: number, dy = 0): V3 => M(a, Y(a, t) + dy, cm + s * C * (1 - t));
    for (const s of [1, -1])
      for (let i = 0; i < NA; i++) {
        const p = A0 + ((A1 - A0) * i) / NA, q = A0 + ((A1 - A0) * (i + 1)) / NA;
        for (let j = 0; j < NT; j++) quad(at(p, j / NT, s), at(q, j / NT, s), at(q, (j + 1) / NT, s), at(p, (j + 1) / NT, s));
      }
    for (const [ae, dir] of [[a0, -1], [a1, 1]] as const) {
      if (o.form === 'flush')
        for (const s of [1, -1]) ribbon(Array.from({ length: NT + 1 }, (_, j) => at(ae + dir * eo - dir * 0.1, j / NT, s, 0.15)), M(1, 0, 0), 0.22);
      else if (o.form === 'wok') {
        const k = WOK_COPING.off;
        ribbon(wokEar(C, (t) => Y(ae, t)).map(({ q, y, n }) => M(ae - dir * 0.1, y + n[1] * k, cm + q + n[0] * k)), M(1, 0, 0), WOK_COPING.th);
      } else if (o.form === 'swallow')
        for (const s of [1, -1]) {
          const hi: V3[] = [M(ae + dir * eo, Y(ae + dir * eo, 0) + 0.31, cm + s * (C + 0.16))];
          for (let j = 0; j <= NT; j++) hi.push(at(ae + dir * eo - dir * 0.09, j / NT, s, 0.18));
          ribbon(hi, M(1, 0, 0), 0.26);
        }
      else {
        const shape = (o.shape ?? 0) % 3;
        const crown = (t: number) => {
          const k = Math.max(0, (t - 0.68) / 0.32);
          if (shape === 0) return 0.36 * Math.sqrt(Math.max(0, 1 - (1 - k) ** 2));
          if (shape === 1) return k <= 0 ? 0 : 0.3 * Math.min(1, k * 4);
          return 0.2 * Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5) + (k > 0.62 ? 0.16 : 0);
        };
        const hi: V3[] = [], N = 11;
        const push = (j: number, s: number) => { const t = tw * 0.25 + (1 - tw * 0.25) * (j / N); hi.push(at(ae + dir * 0.03, t, s, 0.24 + crown(t))); };
        for (let j = 0; j <= N; j++) push(j, 1);
        for (let j = N - 1; j >= 0; j--) push(j, -1);
        ribbon(hi, M(1, 0, 0), 0.32);
      }
    }
    const yr = (a: number) => Y(a, 1);
    const line = (n: number, dy: number) => Array.from({ length: n + 1 }, (_, i) => { const a = A0 + ((A1 - A0) * i) / n; return M(a, yr(a) + dy, cm); });
    if (o.form === 'saddle') {
      ribbon(line(NA, 0.2), M(0, 0, 1), 0.28);
      return yr(A1) + 0.55;
    }
    if (hard && o.form !== 'swallow') {
      const h = hardRidge(half, hard) + 0.07, k = beastScale(b.kind), t = beastHalf(k), y = yr(am) + h;
      ribbon(line(NA, h), M(0, 0, 1), 0.3);
      if (o.form === 'flush')
        for (const [A, dir] of [[A0, 1], [A1, -1]] as const)
          for (const [u0, u1, , v1] of BEAST) sink([M(A + dir * u0 * k, y + v1 * k, cm - t), M(A + dir * u1 * k, y + v1 * k, cm - t), M(A + dir * u1 * k, y + v1 * k, cm + t), M(A + dir * u0 * k, y + v1 * k, cm + t)]);
      return Math.max(y, o.dragons && hard === 'lingnan' ? y - 0.01 + DRAGON_H : y + (o.form === 'flush' ? 0.3 : 0.6));
    }
    const rh = Math.min(0.4, 0.2 + half * 0.08);
    ribbon(line(NA * 2, rh + 0.07), M(0, 0, 1), 0.3);
    let peak = yr(A1);
    const reach = Math.min(0.95, 0.5 + half * 0.16), kick = reach * 0.95;
    (o.ends ?? ['swallow', 'swallow']).forEach((e, k) => {
      if (e !== 'swallow') return;
      const dir = k ? 1 : -1, A = k ? A1 : A0, y0 = yr(A), N = 7;
      for (const s of [1, -1]) {
        const h: V3[] = [], th: number[] = [];
        for (let i = 0; i <= N; i++) {
          const f = i / N;
          h.push(M(A + dir * reach * f, y0 + rh + kick * (0.12 * f + 0.88 * f ** 1.9), cm + s * (0.05 + 0.2 * Math.max(0, (f - 0.25) / 0.75) ** 1.3)));
          th.push(0.1 * (1 - f) + 0.095);
        }
        ribbon(up(h, 0.07), M(0, 0, 1), th);
      }
      peak = Math.max(peak, y0 + rh + kick);
    });
    return o.dragons ? Math.max(peak, yr(am) + rh + 0.06 + DRAGON_H) : peak;
  }

  function skirtRoof(R: Rect, HH: number, out: number, inset: number, rise: number): void {
    const [flick, tip] = hipFlick(lc);
    const O = { x0: R.x0 - out, x1: R.x1 + out, z0: R.z0 - out, z1: R.z1 + out }, I = { x0: R.x0 + inset, x1: R.x1 - inset, z0: R.z0 + inset, z1: R.z1 - inset };
    const ring = (Q: Rect): [number, number][] => [[Q.x0, Q.z1], [Q.x1, Q.z1], [Q.x1, Q.z0], [Q.x0, Q.z0]];
    const A = ring(O), B = ring(I), yo = HH - (out / (out + inset)) * rise * 0.7;
    for (let e = 0; e < 4; e++) {
      const [a, a2, q, q2] = [A[e], A[(e + 1) % 4], B[e], B[(e + 1) % 4]];
      const N = Math.max(6, Math.round(Math.hypot(a2[0] - a[0], a2[1] - a[1]) / 0.7));
      const P = (k: number, j: number, dy = 0): V3 => {
        const w = k / N, t = j / 3;
        const px = a[0] + (a2[0] - a[0]) * w, pz = a[1] + (a2[1] - a[1]) * w, qx = q[0] + (q2[0] - q[0]) * w, qz = q[1] + (q2[1] - q[1]) * w;
        return [px + (qx - px) * t, yo + rise * sweep(t) + flick * Math.abs(2 * w - 1) ** 6 * (1 - t) ** 1.5 + dy, pz + (qz - pz) * t];
      };
      for (let k = 0; k < N; k++) for (let j = 0; j < 3; j++) quad(P(k, j), P(k + 1, j), P(k + 1, j + 1), P(k, j + 1));
      const lo = [3, 2, 1, 0].map((j) => P(0, j, 0.18));
      const len = Math.hypot(lo[3][0] - lo[0][0], lo[3][2] - lo[0][2]) || 1, d: V3 = [(lo[3][0] - lo[0][0]) / len, 0, (lo[3][2] - lo[0][2]) / len];
      lo.push([lo[3][0] + d[0] * 0.28, lo[3][1] + tip, lo[3][2] + d[2] * 0.28]);
      ribbon(lo, [-d[2], 0, d[0]], 0.22);
    }
  }
  function hipGable(R: Rect, HH: number, o: Partial<Opts> = {}): number {
    const w = R.x1 - R.x0, d = R.z1 - R.z0, s = Math.min(w, d), inset = s * 0.2, rise = 0.35 + s * 0.09;
    skirtRoof(R, HH, 0.6, inset, rise);
    return curvedRoof({ x0: R.x0 + inset, x1: R.x1 - inset, z0: R.z0 + inset, z1: R.z1 - inset }, HH + rise * 0.62, { alongX: w >= d, over: 0.12, form: 'swallow', pitch: 0.78, inner: true, ...o });
  }
  function pyramid(R: Rect, HH: number): number {
    const s = Math.min(R.x1 - R.x0, R.z1 - R.z0), cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2, rise = s * 0.42 + 0.5;
    skirtRoof({ x0: cx - s / 2, x1: cx + s / 2, z0: cz - s / 2, z1: cz + s / 2 }, HH, 0.55, s / 2 - 0.06, rise);
    const y = HH - (0.55 / (0.55 + s / 2 - 0.06)) * rise * 0.7 + rise;
    disc(cx, cz, y + 0.2, 0.2, 8); disc(cx, cz, y + 0.5, 0.13, 8); disc(cx, cz, y + 0.68, 0.07, 6);
    return y + 0.68;
  }
  function triple(R: Rect, HH: number, o: Opts): number {
    const len = R.x1 - R.x0;
    if (len < 5.6 || hard) return curvedRoof(R, HH, o);
    const w = len * 0.27, side = { ...o, dragons: false, lift: 0.12 };
    const l = curvedRoof({ ...R, x1: R.x0 + w }, HH, { ...side, ends: ['swallow', 'plain'] });
    const r = curvedRoof({ ...R, x0: R.x1 - w }, HH, { ...side, ends: ['plain', 'swallow'] });
    return Math.max(l, r, curvedRoof({ ...R, x0: R.x0 + w, x1: R.x1 - w }, HH + 0.42, { ...o, endOver: 0.14 }));
  }
  function compound(front: 'house' | 'temple' | 'yamen'): void {
    const temple = front === 'temple', fd = Math.max(2.2, Math.min(3, D * 0.3)), bd = D - fd - Math.max(1.7, D * 0.24), sw = 1.25;
    const Hf = base + Math.min(fh, 3.2) + (temple ? 0.2 : 0), Hb = Hf + (temple ? 0.75 : 0.55);
    const RF = { x0, x1, z0: z1 - fd, z1 }, RB = { x0, x1, z0, z1: z0 + bd }, roof: Opts = { alongX: true, form: 'swallow' };
    note(front === 'house' ? curvedRoof(RF, Hf, roof) : triple(RF, Hf, { ...roof, dragons: temple }));
    if (temple) {
      skirtRoof(RB, Hb, 0.55, 0.5, 0.55);
      note(hipGable({ x0: x0 + 0.5, x1: x1 - 0.5, z0: RB.z0 + 0.45, z1: RB.z1 - 0.45 }, Hb + 1.05, { dragons: true }));
    } else note(front === 'yamen' ? hipGable(RB, Hb) : curvedRoof(RB, Hb, roof));
    const za = RB.z1, zb = RF.z0, hi = Hf - 0.15, lo = Hf - 0.87;
    for (const s of [-1, 1]) {
      const xo = s < 0 ? x0 : x1, xi = xo - s * (sw + 0.3);
      quad([xi, lo, zb], [xi, lo, za], [xo, hi, za], [xo, hi, zb]);
      top({ x0: s < 0 ? xo - 0.09 : xo - 0.16, x1: s < 0 ? xo + 0.16 : xo + 0.09, z0: za, z1: zb }, hi + 0.22);
    }
    const cx = (x0 + x1) / 2, cz = (za + zb) / 2;
    if (temple) { top({ x0: cx - 0.55, x1: cx + 0.55, z0: cz - 0.4, z1: cz + 0.4 }, base + 0.23); disc(cx, cz, base + 0.98, 0.42, 10); }
    else if (front === 'house') for (const s of [-1, 1]) for (const [y, r] of [[0.65, 0.26], [0.85, 0.19], [1.05, 0.12]]) disc(cx + s * 0.9, cz, base + y, r, 6);
  }
  function battlements(): void {
    top({ x0: x0 - 0.3, x1: x1 + 0.3, z0: z0 - 0.3, z1: z1 + 0.3 }, H + 0.75);
    for (const x of [x0, x1]) for (const z of [z0, z1]) top({ x0: x - 0.36, x1: x + 0.36, z0: z - 0.36, z1: z + 0.36 }, H + 1);
    note(H + 1.32);
  }
  function pagoda(t: TowerSquare): void {
    const cx = (t.x0 + t.x1) / 2, cz = (t.z0 + t.z1) / 2, rot = Math.PI / 8, R0 = (t.side / 2) * 1.04, n = b.floors;
    disc(cx, cz, base + 0.35, R0 + 0.75, 8, rot); disc(cx, cz, base + 0.7, R0 + 0.35, 8, rot);
    const oct = (r: number, k: number): [number, number] => [cx + Math.cos(rot + (k * Math.PI) / 4) * r, cz + Math.sin(rot + (k * Math.PI) / 4) * r];
    const eave = (r: number, ye: number, reach: number, rise: number, tip: number, inner: number) => {
      for (let k = 0; k < 8; k++) {
        const P = (w: number, j: number): V3 => {
          const rr = r + reach + (inner - r - reach) * j, a = oct(rr, k), c = oct(rr, k + 1);
          return [a[0] + (c[0] - a[0]) * w, ye + rise * sweep(j) + tip * Math.abs(2 * w - 1) ** 4 * (1 - j), a[1] + (c[1] - a[1]) * w];
        };
        for (let i = 0; i < 4; i++) for (const j of [0, 0.5]) quad(P(i / 4, j), P((i + 1) / 4, j), P((i + 1) / 4, j + 0.5), P(i / 4, j + 0.5));
      }
    };
    let y = base + 0.7;
    for (let k = 0; k < n; k++) {
      const r = R0 * (1 - k * 0.065), t1 = y + fh * (1 - k * 0.03);
      if (k > 0) disc(cx, cz, y + 0.02, r + 0.24, 8, rot);
      if (k < n - 1) eave(r, t1, 0.55, 0.3, 0.2, r * 0.92);
      else eave(r, t1, 0.6, r * 0.95, 0.24, 0.12);
      y = t1 + (k < n - 1 ? 0.22 : r * 0.95);
    }
    for (let i = 0; i < 6; i++) disc(cx, cz, y + 0.28 + i * 0.28, 0.32 - i * 0.035, 8);
    disc(cx, cz, y + 2.4, 0.15, 8);
  }

  /** thatch (chinese.ts thatchRoof): the blanket and the roll along its ridge */
  function thatchRoof(R: Rect, HH: number, alongX: boolean): number {
    const M = (a: number, y: number, q: number): V3 => (alongX ? [a, y, q] : [q, y, a]);
    const [a0, a1, c0, c1] = alongX ? [R.x0, R.x1, R.z0, R.z1] : [R.z0, R.z1, R.x0, R.x1];
    const T = thatchOf(b, (c1 - c0) / 2, HH), cm = (c0 + c1) / 2, A0 = a0 - T.endOver, A1 = a1 + T.endOver, N = Math.max(4, Math.ceil((A1 - A0) / 0.8));
    const P = (i: number, j: number, s: number): V3 => M(A0 + ((A1 - A0) * i) / N, T.y((2 * i) / N - 1, THATCH_S[j]), cm + s * T.C * THATCH_S[j]);
    for (const s of [1, -1]) for (let i = 0; i < N; i++) for (let j = 0; j < THATCH_S.length - 1; j++) quad(P(i, j, s), P(i + 1, j, s), P(i + 1, j + 1, s), P(i, j + 1, s));
    ribbon(up(Array.from({ length: N + 1 }, (_, i) => P(i, THATCH_S.length - 1, 1)), THATCH_ROLL.h), M(0, 0, 1), THATCH_ROLL.th);
    return T.y(0, 0) + THATCH_ROLL.h + 0.3;
  }

  // ---- a tower: shaft and crown only ----
  if (tw) {
    if (lc === 'minaret') {
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, N = 20;
      const P = (i: number, r: number, y: number): V3 => [cx + Math.cos((i / N) * Math.PI * 2) * r, y, cz + Math.sin((i / N) * Math.PI * 2) * r];
      disc(cx, cz, base + 0.3, tw.side / 2, 8, Math.PI / 8);
      for (const [r0, r1, y0, y1] of minaret(tw.side, base, H)) for (let i = 0; i < N; i++) quad(P(i, r0, y0), P(i + 1, r0, y0), P(i + 1, r1, y1), P(i, r1, y1));
      disc(cx, cz, minaret(tw.side, base, H)[7][3], tw.side * 0.45 * 0.82, N);
      const { half, top: yp, deep, out } = MINARET_PORCH, i = out(tw.side);
      if (b.door === 'south') top({ x0: cx - half, x1: cx + half, z0: z1 - deep, z1: z1 - i }, base + yp);
      else if (b.door === 'north') top({ x0: cx - half, x1: cx + half, z0: z0 + i, z1: z0 + deep }, base + yp);
      else if (b.door === 'east') top({ x0: x1 - deep, x1: x1 - i, z0: cz - half, z1: cz + half }, base + yp);
      else top({ x0: x0 + i, x1: x0 + deep, z0: cz - half, z1: cz + half }, base + yp);
    } else if (tw.crown === 'belfry') pagoda(tw);
    else {
      battlements();
      (W === D ? pyramid : hipGable)({ x0: x0 + 0.5, x1: x1 - 0.5, z0: z0 + 0.5, z1: z1 - 0.5 }, H + 2.1);
    }
    return;
  }
  // ---- which plan (chinese.ts planOf) ----
  const FP: Rect = { x0, x1, z0, z1 };
  const flue = () => { if (b.features.includes('chimney')) top({ x0: x1 - 1.02, x1: x1 - 0.38, z0: z0 + 0.48, z1: z0 + 1.12 }, roofTop - 0.1); };
  if (lc === 'thatch') {
    note(thatchRoof(FP, H, b.ridge === 'x' || b.kind !== 'warehouse'));
    flue();
    return;
  }
  if (lc === 'storey') {
    const S = storeys(b, base), t = S[S.length - 1];
    S.forEach((q, i) => { if (q !== t) skirtRoof(q.R, q.y1, STOREY_EAVE.out, S[i + 1].R.x0 - q.R.x0, STOREY_EAVE.rise); });
    note(hipGable(t.R, t.y1, { alongX: b.w >= b.d }));
    flue();
    return;
  }
  if (lc === 'drum') {
    const T = drumTower(b, base), t = 0.28;
    top(FP, T.deck);
    for (const r of [{ ...FP, z1: z0 + t }, { ...FP, z0: z1 - t }, { ...FP, x1: x0 + t }, { ...FP, x0: x1 - t }]) top(r, T.deck + T.parapet + T.merlon);
    note(hipGable(T.hall, T.eave, { alongX: b.w >= b.d }));
    flue();
    return;
  }
  const k = b.kind, big = W >= 6 && D >= 7, hip = b.roof === 'hip';
  const shop = k === 'shop' || k === 'tavern' || k === 'inn' || k === 'market';
  const terrace = b.roof === 'flat' && k !== 'shipyard' && k !== 'landmark' && !(big && (k === 'temple' || k === 'palace'));
  const store = k === 'warehouse' && !terrace && b.roof !== 'dome';
  if (k === 'shipyard') note(curvedRoof(FP, H, { alongX: true, form: 'saddle' }));
  else if (k === 'temple' && big) compound('temple');
  else if (k === 'palace' && big) compound('yamen');
  else if (k === 'landmark' || b.roof === 'dome') {
    const t2 = b.floors > 1, U = t2 ? { x0: x0 + 0.45, x1: x1 - 0.45, z0: z0 + 0.45, z1: z1 - 0.45 } : FP, y = t2 ? H + 0.35 : base + fh;
    if (t2) skirtRoof(FP, base + (b.floors - 1) * fh, 0.75, 0.45, 0.6);
    note(b.roof === 'dome' && W === D ? pyramid(U, y) : hipGable(U, y));
  } else if (terrace && lc === 'north') {
    const { h, t, out } = EARTH_ROOF;
    top(FP, H);
    for (const r of [{ ...FP, z0: z1 - t, z1: z1 + out }, { ...FP, z0: z0 - out, z1: z0 + t }, { ...FP, x0: x0 - out, x1: x0 + t }, { ...FP, x0: x1 - t, x1: x1 + out }]) top(r, H + h);
    note(H + h);
  } else if (terrace) {
    top(FP, H);
    for (const [y, a, o] of [[H + 0.12, 0.22, 0.08], [H + 0.67, 0.2, 0.06]]) {
      top({ x0, x1, z0: z1 - a, z1: z1 + o }, y); top({ x0, x1, z0: z0 - o, z1: z0 + a }, y);
      top({ x0: x0 - o, x1: x0 + a, z0, z1 }, y); top({ x0: x1 - a, x1: x1 + o, z0, z1 }, y);
    }
    note(H + 0.67);
  } else if (shop) note(curvedRoof(FP, H, { alongX: true, form: hip || W > 5 ? 'swallow' : 'saddle', shape: ch.accent }));
  else if (!store && (k === 'house' || k === 'guild' || k === 'bank') && big && b.floors === 1) compound('house');
  else {
    const grand = k === 'guild' || k === 'harbor' || k === 'palace' || k === 'temple';
    if (hip && grand) note(hipGable(FP, H));
    else if (grand) note(triple(FP, H, { alongX: true, form: 'swallow', dragons: k === 'temple' }));
    else note(curvedRoof(FP, H, { alongX: b.ridge === 'x' || k !== 'warehouse', form: store || ch.accent === 1 || ch.accent === 2 ? 'saddle' : 'swallow', shape: ch.accent + ch.tint }));
  }
  if (b.features.includes('crenellated') && (terrace || store) && !lc) battlements();
  flue();
}
