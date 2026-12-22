// The chinese kit's roofs for the analysis height model: the same curves src/port/build/styles/chinese.ts
// draws, as bare facets (no materials). Its eaves sweep and its ridges end in swallowtails, so a row of
// numbers (pitch, overhang) cannot describe it; tests/heights-drift.test.ts keeps the two together.
import type { Building } from './layout.ts';

type V3 = [number, number, number];
interface Rect { x0: number; z0: number; x1: number; z1: number }
interface Opts { alongX: boolean; form: 'swallow' | 'saddle'; pitch?: number; over?: number; endOver?: number; lift?: number; ends?: ['swallow' | 'plain', 'swallow' | 'plain']; dragons?: boolean; shape?: number }
/** receives one flat polygon or one sloped triangle */
export type FacetSink = (pts: V3[]) => void;
interface TowerSquare extends Rect { side: number; crown: 'belfry' | 'battlements' }

const PITCH = 0.6;
const sweep = (t: number) => 0.6 * t + 0.4 * t * t;
/** heights of the cn.pearl / cn.dragon atlas cards (they only lift the chimney) */
const DRAGON_H = 1.25;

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

  function curvedRoof(R: Rect, HH: number, o: Opts): number {
    const M = (a: number, y: number, q: number): V3 => (o.alongX ? [a, y, q] : [q, y, a]);
    const [a0, a1, c0, c1] = o.alongX ? [R.x0, R.x1, R.z0, R.z1] : [R.z0, R.z1, R.x0, R.x1];
    const over = o.over ?? 0.5, eo = o.endOver ?? 0.08, cm = (c0 + c1) / 2, half = (c1 - c0) / 2;
    const C = half + over, rise = C * (o.pitch ?? PITCH), tw = over / C, yE = HH - rise * sweep(tw) + 0.03;
    const am = (a0 + a1) / 2, hl = (a1 - a0) / 2 + eo, lift = o.lift ?? Math.min(0.34, hl * 0.09);
    const Y = (a: number, t: number) => yE + rise * sweep(t) + lift * Math.abs((a - am) / hl) ** 2.6 * (0.4 + 0.6 * t);
    const A0 = a0 - eo, A1 = a1 + eo, NT = 5, NA = Math.max(4, Math.min(12, Math.ceil((A1 - A0) / 0.9)));
    const at = (a: number, t: number, s: number, dy = 0): V3 => M(a, Y(a, t) + dy, cm + s * C * (1 - t));
    for (const s of [1, -1])
      for (let i = 0; i < NA; i++) {
        const p = A0 + ((A1 - A0) * i) / NA, q = A0 + ((A1 - A0) * (i + 1)) / NA;
        for (let j = 0; j < NT; j++) quad(at(p, j / NT, s), at(q, j / NT, s), at(q, (j + 1) / NT, s), at(p, (j + 1) / NT, s));
      }
    for (const [ae, dir] of [[a0, -1], [a1, 1]] as const) {
      if (o.form === 'swallow')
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

  function skirtRoof(R: Rect, HH: number, out: number, inset: number, rise: number, flick = 0.42): void {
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
      lo.push([lo[3][0] + d[0] * 0.28, lo[3][1] + 0.16, lo[3][2] + d[2] * 0.28]);
      ribbon(lo, [-d[2], 0, d[0]], 0.22);
    }
  }
  function hipGable(R: Rect, HH: number, o: Partial<Opts> = {}): number {
    const w = R.x1 - R.x0, d = R.z1 - R.z0, s = Math.min(w, d), inset = s * 0.2, rise = 0.35 + s * 0.09;
    skirtRoof(R, HH, 0.6, inset, rise);
    return curvedRoof({ x0: R.x0 + inset, x1: R.x1 - inset, z0: R.z0 + inset, z1: R.z1 - inset }, HH + rise * 0.62, { alongX: w >= d, over: 0.12, form: 'swallow', pitch: 0.78, ...o });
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
    if (len < 5.6) return curvedRoof(R, HH, o);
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

  // ---- a tower: shaft and crown only ----
  if (tw) {
    if (tw.crown === 'belfry') pagoda(tw);
    else {
      battlements();
      (W === D ? pyramid : hipGable)({ x0: x0 + 0.5, x1: x1 - 0.5, z0: z0 + 0.5, z1: z1 - 0.5 }, H + 2.1);
    }
    return;
  }
  // ---- which plan (chinese.ts planOf) ----
  const FP: Rect = { x0, x1, z0, z1 }, k = b.kind, big = W >= 6 && D >= 7, hip = b.roof === 'hip';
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
  if (b.features.includes('crenellated') && (terrace || store)) battlements();
  if (b.features.includes('chimney')) top({ x0: x1 - 1.02, x1: x1 - 0.38, z0: z0 + 0.48, z1: z0 + 1.12 }, roofTop - 0.1);
}
