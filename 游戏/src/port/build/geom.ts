// Style-agnostic architectural geometry: wall faces, arches (round / pointed / horseshoe /
// segmental), pitched roofs, domes, merlons. All world-unit UVs (16 texels per unit).
import { type Geo, type UV, type V3, box, norm, type BoxOpts } from '../kit';
import type { Side } from '../layout';

const Y: V3 = [0, 1, 0];

// ---------------- boxes ----------------
/** Axis-aligned box between two arbitrary corners. */
export function bx(g: Geo, p: V3, q: V3, o?: BoxOpts): void {
  box(g, [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.min(p[2], q[2])], [Math.max(p[0], q[0]), Math.max(p[1], q[1]), Math.max(p[2], q[2])], o);
}

// ---------------- faces ----------------
/** One wall face of a rectangle: `a` = start corner (y ignored), `u` = along (left->right seen from outside), `n` = outward. */
export interface Face {
  side: Side;
  a: V3;
  u: V3;
  n: V3;
  len: number;
}

export function facesOf(x0: number, z0: number, x1: number, z1: number): Record<Side, Face> {
  return {
    south: { side: 'south', a: [x0, 0, z1], u: [1, 0, 0], n: [0, 0, 1], len: x1 - x0 },
    north: { side: 'north', a: [x1, 0, z0], u: [-1, 0, 0], n: [0, 0, -1], len: x1 - x0 },
    east: { side: 'east', a: [x1, 0, z1], u: [0, 0, -1], n: [1, 0, 0], len: z1 - z0 },
    west: { side: 'west', a: [x0, 0, z0], u: [0, 0, 1], n: [-1, 0, 0], len: z1 - z0 },
  };
}

/** Point on a face: t along, y height, d outward offset. */
export const fp = (f: Face, t: number, y: number, d = 0): V3 => [f.a[0] + f.u[0] * t + f.n[0] * d, y, f.a[2] + f.u[2] * t + f.n[2] * d];

/** Box in face coordinates. */
export const fbox = (g: Geo, f: Face, t0: number, t1: number, y0: number, y1: number, d0: number, d1: number, o?: BoxOpts): void => bx(g, fp(f, t0, y0, d0), fp(f, t1, y1, d1), o);

/** Flat wall quad on the face plane (offset d), world UVs, optional AO shade bottom/top. */
export function fquad(g: Geo, f: Face, t0: number, t1: number, y0: number, y1: number, d: number, v0: number, sb = 1, st = 1): void {
  g.quadW(fp(f, t0, y0, d), fp(f, t1, y0, d), fp(f, t1, y1, d), fp(f, t0, y1, d), f.u, Y, 0, v0, f.n, [sb, sb, st, st]);
}

// ---------------- arches ----------------
export type ArchProfile = 'round' | 'pointed' | 'horseshoe' | 'segment';

/** Right-half arch points (dx, dy) relative to the springing point centre, from the spring up to the crown. */
export function archPoints(profile: ArchProfile, hw: number, segs = 6): [number, number][] {
  const pts: [number, number][] = [];
  switch (profile) {
    case 'round':
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * (Math.PI / 2);
        pts.push([hw * Math.cos(a), hw * Math.sin(a)]);
      }
      break;
    case 'segment': {
      const rise = hw * 0.35;
      const R = (hw * hw + rise * rise) / (2 * rise);
      const a0 = Math.asin(hw / R);
      for (let i = 0; i <= segs; i++) {
        const a = a0 * (1 - i / segs);
        pts.push([R * Math.sin(a), R * Math.cos(a) - (R - rise)]);
      }
      break;
    }
    case 'pointed': {
      const R = hw * 1.5;
      const c = R - hw; // centres at -c / +c
      const top = Math.acos(c / R);
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * top;
        pts.push([-c + R * Math.cos(a), R * Math.sin(a)]);
      }
      pts[pts.length - 1] = [0, pts[pts.length - 1][1]];
      break;
    }
    case 'horseshoe': {
      const c = hw * 0.4;
      const R = Math.hypot(hw, c);
      const a0 = -Math.asin(c / R);
      for (let i = 0; i <= segs + 1; i++) {
        const a = a0 + (i / (segs + 1)) * (Math.PI / 2 - a0);
        pts.push([R * Math.cos(a), c + R * Math.sin(a)]);
      }
      break;
    }
  }
  return pts;
}

/** Widest half-width of an arch profile (horseshoe bulges past its jambs). */
export const archMaxHalf = (profile: ArchProfile, hw: number) => (profile === 'horseshoe' ? Math.hypot(hw, hw * 0.4) : hw);

/**
 * One arch bay on a face: the spandrel wall between the arch curve and the bay's edges (tc±bayHalf),
 * from the springing line `spring` up to `top`, as a slab from depth d0 (back) to d1 (front),
 * plus the curved soffit. Jambs/piers below the spring are the caller's.
 */
export function archBay(front: Geo, soffit: Geo, f: Face, tc: number, hw: number, bayHalf: number, spring: number, top: number, d0: number, d1: number, profile: ArchProfile, v0: number): void {
  const pts = archPoints(profile, hw);
  const crown = spring + pts[pts.length - 1][1];
  for (const s of [1, -1]) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i];
      const [bx2, by] = pts[i + 1];
      const ta = tc + s * ax;
      const tb = tc + s * bx2;
      const te = tc + s * bayHalf;
      // front spandrel strip (horizontal fill to the bay edge)
      front.quadW(fp(f, ta, spring + ay, d1), fp(f, tb, spring + by, d1), fp(f, te, spring + by, d1), fp(f, te, spring + ay, d1), f.u, Y, 0, v0, f.n);
      // soffit
      const mid: [number, number] = [(ax + bx2) / 2, (ay + by) / 2];
      const cy = profile === 'horseshoe' ? hw * 0.4 : 0;
      const facing = norm([-f.u[0] * s * mid[0], -(mid[1] - cy), -f.u[2] * s * mid[0]]);
      soffit.quadW(fp(f, ta, spring + ay, d0), fp(f, tb, spring + by, d0), fp(f, tb, spring + by, d1), fp(f, ta, spring + ay, d1), f.n, Y, 0, v0, facing, [0.55, 0.55, 0.7, 0.7]);
    }
  }
  if (top > crown + 1e-3) fquad(front, f, tc - bayHalf, tc + bayHalf, crown, top, d1, v0);
}

// ---------------- pitched roofs ----------------
export interface RoofSpec {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** wall top (eave line before overhang drop) */
  H: number;
  form: 'gable' | 'hip' | 'shed' | 'pyramid';
  /** gable/shed: ridge runs along x */
  alongX: boolean;
  /** rise per run */
  pitch: number;
  over: number;
  tile: Geo;
  under: Geo;
  /** gable / shed end walls (null = none) */
  endWall: Geo | null;
  wallV0: number;
  ridgeCap: boolean;
  thickness?: number;
}

/** Builds a pitched roof; returns ridge and eave heights. */
export function pitchedRoof(s: RoofSpec): { ridgeY: number; eaveY: number; ridgeA: [number, number]; cm: number } {
  const alongX = s.form === 'hip' || s.form === 'pyramid' ? s.x1 - s.x0 >= s.z1 - s.z0 : s.alongX;
  const M = (a: number, y: number, c: number): V3 => (alongX ? [a, y, c] : [c, y, a]);
  const a0 = alongX ? s.x0 : s.z0;
  const a1 = alongX ? s.x1 : s.z1;
  const c0 = alongX ? s.z0 : s.x0;
  const c1 = alongX ? s.z1 : s.x1;
  const o = s.over;
  const tn = s.pitch;
  const cm = (c0 + c1) / 2;
  const ye = s.H - o * tn;
  const TH = s.thickness ?? 0.12;

  const slab = (P: V3[], facing: V3, uAxis: V3, vAxis: V3) => {
    const v0 = Math.min(...P.map((p) => p[0] * vAxis[0] + p[1] * vAxis[1] + p[2] * vAxis[2]));
    const down = P.map((p): V3 => [p[0], p[1] - TH, p[2]]);
    const inv: V3 = [-facing[0], -facing[1], -facing[2]];
    if (P.length === 4) {
      s.tile.quadW(P[0], P[1], P[2], P[3], uAxis, vAxis, 0, v0, facing);
      s.under.quadW(down[0], down[1], down[2], down[3], uAxis, vAxis, 0, v0, inv, [0.5, 0.5, 0.5, 0.5]);
    } else {
      s.tile.triW(P[0], P[1], P[2], uAxis, vAxis, 0, v0, facing);
      s.under.triW(down[0], down[1], down[2], uAxis, vAxis, 0, v0, inv);
    }
    const ctr = P.reduce<V3>((acc, v) => [acc[0] + v[0] / P.length, 0, acc[2] + v[2] / P.length], [0, 0, 0]);
    const ytop = Math.max(...P.map((p) => p[1]));
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      const q = P[(i + 1) % P.length];
      if (Math.abs(p[1] - q[1]) < 1e-3 && p[1] > ytop - 1e-3 && ytop > ye + 0.01) continue; // ridge edge
      const mid: V3 = [(p[0] + q[0]) / 2, 0, (p[2] + q[2]) / 2];
      const out = norm([mid[0] - ctr[0], 0, mid[2] - ctr[2]]);
      const e = norm([q[0] - p[0], 0, q[2] - p[2]]);
      s.under.quadW([p[0], p[1] - TH, p[2]], [q[0], q[1] - TH, q[2]], [q[0], q[1], q[2]], [p[0], p[1], p[2]], e, Y, 0, 0, out);
    }
  };
  const cap = (p: V3, q: V3) => bx(s.tile, p, q);

  if (s.form === 'shed') {
    // single slope falling toward +z (the camera side) whatever the ridge axis
    const yh = s.H + (s.z1 - s.z0 + o) * tn;
    const yl = s.H - o * tn;
    const P: V3[] = [[s.x0 - o, yl, s.z1 + o], [s.x1 + o, yl, s.z1 + o], [s.x1 + o, yh, s.z0], [s.x0 - o, yh, s.z0]];
    slab(P, [0, 1, 1], [1, 0, 0], norm([0, yh - yl, -(s.z1 + o - s.z0)]));
    const yTop = s.H + (s.z1 - s.z0) * tn;
    if (s.endWall) {
      for (const [x, dir] of [[s.x0, -1], [s.x1, 1]] as const) s.endWall.triW([x, s.H, s.z1], [x, s.H, s.z0], [x, yTop, s.z0], [0, 0, 1], Y, 0, s.wallV0, [dir, 0, 0]);
      s.endWall.quadW([s.x1, s.H, s.z0], [s.x0, s.H, s.z0], [s.x0, yTop, s.z0], [s.x1, yTop, s.z0], [-1, 0, 0], Y, 0, s.wallV0, [0, 0, -1]);
    }
    return { ridgeY: yh, eaveY: yl, ridgeA: [s.x0, s.x1], cm: s.z0 };
  }

  if (s.form === 'gable') {
    const hc = (c1 - c0) / 2;
    const yr = s.H + hc * tn;
    for (const sgn of [1, -1]) {
      const ce = sgn > 0 ? c1 + o : c0 - o;
      const P = [M(a0 - o, ye, ce), M(a1 + o, ye, ce), M(a1 + o, yr, cm), M(a0 - o, yr, cm)];
      slab(P, M(0, 1, sgn), M(1, 0, 0), norm(M(0, yr - ye, cm - ce)));
    }
    if (s.endWall) for (const [ae, dir] of [[a0, -1], [a1, 1]] as const) s.endWall.triW(M(ae, s.H, c0), M(ae, s.H, c1), M(ae, yr, cm), M(0, 0, 1), Y, 0, s.wallV0, M(dir, 0, 0));
    if (s.ridgeCap) cap(M(a0 - o - 0.04, yr - 0.1, cm - 0.12), M(a1 + o + 0.04, yr + 0.08, cm + 0.12));
    return { ridgeY: yr, eaveY: ye, ridgeA: [a0, a1], cm };
  }

  // hip / pyramid
  const A0 = a0 - o;
  const A1 = a1 + o;
  const C0 = c0 - o;
  const C1 = c1 + o;
  const hs = (C1 - C0) / 2;
  const yr = ye + hs * tn;
  let ra0 = A0 + hs;
  let ra1 = A1 - hs;
  if (ra0 > ra1 || s.form === 'pyramid') ra0 = ra1 = (A0 + A1) / 2;
  const yr2 = s.form === 'pyramid' ? ye + ((A1 - A0) / 2) * tn : yr;
  const yr3 = Math.max(yr, yr2);
  slab([M(A0, ye, C1), M(A1, ye, C1), M(ra1, yr3, cm), M(ra0, yr3, cm)].filter(dedupe), M(0, 1, 1), M(1, 0, 0), norm(M(0, hs * tn, -hs)));
  slab([M(A1, ye, C0), M(A0, ye, C0), M(ra0, yr3, cm), M(ra1, yr3, cm)].filter(dedupe), M(0, 1, -1), M(-1, 0, 0), norm(M(0, hs * tn, hs)));
  slab([M(A0, ye, C0), M(A0, ye, C1), M(ra0, yr3, cm)], M(-1, 1, 0), M(0, 0, 1), norm(M(hs, hs * tn, 0)));
  slab([M(A1, ye, C1), M(A1, ye, C0), M(ra1, yr3, cm)], M(1, 1, 0), M(0, 0, -1), norm(M(-hs, hs * tn, 0)));
  if (s.ridgeCap && ra1 > ra0 + 0.05) cap(M(ra0, yr3 - 0.08, cm - 0.1), M(ra1, yr3 + 0.06, cm + 0.1));
  return { ridgeY: yr3, eaveY: ye, ridgeA: [ra0, ra1], cm };
}

/** removes the duplicated apex vertex of a degenerate hip slab (pyramid) */
function dedupe(p: V3, i: number, arr: V3[]): boolean {
  if (i !== 3) return true;
  const q = arr[2];
  return Math.abs(p[0] - q[0]) + Math.abs(p[2] - q[2]) > 1e-6;
}

// ---------------- domes ----------------
/**
 * Dome of revolution on a circle of radius r at y0. `point` 0 = hemisphere, 1 = markedly pointed
 * (Maghrebi / Egyptian profile). `segs` around, `rings` up. Returns the apex height.
 */
export function dome(g: Geo, cx: number, cz: number, y0: number, r: number, point = 0, segs = 12, rings = 5): number {
  const prof: [number, number][] = [];
  for (let k = 0; k <= rings; k++) {
    const t = k / rings;
    const a = t * (Math.PI / 2);
    const rad = r * Math.cos(a) * (1 - point * 0.18 * Math.sin(a) ** 3);
    const h = r * Math.sin(a) * (1 + point * 0.45);
    prof.push([k === rings ? 0 : rad, h]);
  }
  let arc = 0;
  const vs = [0];
  for (let k = 1; k <= rings; k++) {
    arc += Math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1]);
    vs.push(arc);
  }
  const circ = 2 * Math.PI * r;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const am = (a0 + a1) / 2;
    for (let k = 0; k < rings; k++) {
      const P = (a: number, kk: number): V3 => [cx + Math.cos(a) * prof[kk][0], y0 + prof[kk][1], cz + Math.sin(a) * prof[kk][0]];
      const u0 = (circ * i) / segs;
      const u1 = (circ * (i + 1)) / segs;
      const ny = (prof[k + 1][1] - prof[k][1]) === 0 ? 1 : (prof[k][0] - prof[k + 1][0]) / Math.hypot(prof[k][0] - prof[k + 1][0], prof[k + 1][1] - prof[k][1]);
      const nh = Math.sqrt(Math.max(0, 1 - ny * ny));
      const facing: V3 = [Math.cos(am) * nh, ny, Math.sin(am) * nh];
      const shade = 0.8 + 0.2 * (k / rings);
      if (k === rings - 1) g.tri(P(a0, k), P(a1, k), P(am, k + 1), [[u0, vs[k]], [u1, vs[k]], [(u0 + u1) / 2, vs[k + 1]]], facing, shade);
      else g.quad(P(a0, k), P(a1, k), P(a1, k + 1), P(a0, k + 1), [[u0, vs[k]], [u1, vs[k]], [u1, vs[k + 1]], [u0, vs[k + 1]]], facing, [shade, shade, shade, shade]);
    }
  }
  return y0 + prof[rings][1];
}

/** Open vertical prism ring (drum, basin wall) without caps; `seg` sides. */
export function ring(g: Geo, cx: number, cz: number, y0: number, y1: number, r: number, seg: number, inward = false, rot = 0): void {
  const circ = 2 * Math.PI * r;
  for (let i = 0; i < seg; i++) {
    const a0 = rot + (i / seg) * Math.PI * 2;
    const a1 = rot + ((i + 1) / seg) * Math.PI * 2;
    const am = (a0 + a1) / 2;
    const p0: V3 = [cx + Math.cos(a0) * r, y0, cz + Math.sin(a0) * r];
    const p1: V3 = [cx + Math.cos(a1) * r, y0, cz + Math.sin(a1) * r];
    const u0 = (circ * i) / seg;
    const u1 = (circ * (i + 1)) / seg;
    const f: V3 = inward ? [-Math.cos(am), 0, -Math.sin(am)] : [Math.cos(am), 0, Math.sin(am)];
    g.quad(p0, p1, [p1[0], y1, p1[2]], [p0[0], y1, p0[2]], [[u0, y0], [u1, y0], [u1, y1], [u0, y1]], f, [0.8, 0.8, 1, 1]);
  }
}

/** A block of a round parapet: the ring between radii ri and ro over the angles a0..a1, y0 to y1 (a full turn = the parapet itself). */
export function arcBlock(g: Geo, cx: number, cz: number, y0: number, y1: number, ri: number, ro: number, a0: number, a1: number, seg = 1): void {
  const P = (a: number, y: number, r: number): V3 => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
  for (let i = 0; i < seg; i++) {
    const a = a0 + ((a1 - a0) * i) / seg, b = a0 + ((a1 - a0) * (i + 1)) / seg, m = (a + b) / 2, n: V3 = [Math.cos(m), 0, Math.sin(m)];
    const uv = (r: number): [UV, UV, UV, UV] => [[a * r, y0], [b * r, y0], [b * r, y1], [a * r, y1]];
    g.quad(P(a, y0, ro), P(b, y0, ro), P(b, y1, ro), P(a, y1, ro), uv(ro), n, [1, 1, 1, 1]);
    g.quad(P(a, y0, ri), P(b, y0, ri), P(b, y1, ri), P(a, y1, ri), uv(ri), [-n[0], 0, -n[2]], [0.8, 0.8, 1, 1]);
    g.quad(P(a, y1, ro), P(b, y1, ro), P(b, y1, ri), P(a, y1, ri), [[a * ro, 0], [b * ro, 0], [b * ro, ro - ri], [a * ro, ro - ri]], Y, [1, 1, 1, 1]);
  }
  if (a1 - a0 > Math.PI * 2 - 1e-3) return;
  for (const [a, s] of [[a0, 1], [a1, -1]] as const) g.quad(P(a, y0, ri), P(a, y0, ro), P(a, y1, ro), P(a, y1, ri), [[ri, y0], [ro, y0], [ro, y1], [ri, y1]], [Math.sin(a) * s, 0, -Math.cos(a) * s], [1, 1, 1, 1]);
}

/** Flat polygon disc (cap) of a prism. */
export function disc(g: Geo, cx: number, cz: number, y: number, r: number, seg: number, rot = 0, down = false): void {
  for (let i = 0; i < seg; i++) {
    const a0 = rot + (i / seg) * Math.PI * 2;
    const a1 = rot + ((i + 1) / seg) * Math.PI * 2;
    const p0: V3 = [cx + Math.cos(a0) * r, y, cz + Math.sin(a0) * r];
    const p1: V3 = [cx + Math.cos(a1) * r, y, cz + Math.sin(a1) * r];
    g.tri([cx, y, cz], p0, p1, [[cx, -cz], [p0[0], -p0[2]], [p1[0], -p1[2]]], down ? [0, -1, 0] : Y);
  }
}

// ---------------- crenellation ----------------
export type MerlonShape = 'square' | 'stepped' | 'pointed' | 'rounded';

/**
 * Merlons along a horizontal axis-aligned line p->q (y = top of the parapet), centred on the
 * line, `t` thick. Spacing adapts so the run starts and ends with a merlon.
 */
export function merlons(g: Geo, p: V3, q: V3, y: number, t: number, w: number, h: number, shape: MerlonShape): void {
  const len = Math.hypot(q[0] - p[0], q[2] - p[2]);
  if (len < w) return;
  const ux = (q[0] - p[0]) / len;
  const uz = (q[2] - p[2]) / len;
  const n = Math.max(1, Math.round((len - w) / (w * 2)) + 1);
  const step = n > 1 ? (len - w) / (n - 1) : 0;
  for (let i = 0; i < n; i++) {
    const s = (n > 1 ? i * step : (len - w) / 2) + w / 2;
    const cx = p[0] + ux * s;
    const cz = p[2] + uz * s;
    const hx = Math.abs(ux) * w / 2 + Math.abs(uz) * t / 2;
    const hz = Math.abs(uz) * w / 2 + Math.abs(ux) * t / 2;
    const B = (fx: number, y0: number, y1: number) => box(g, [cx - hx * fx, y0, cz - hz * (Math.abs(uz) > 0.5 ? fx : 1)], [cx + hx * fx, y1, cz + hz * (Math.abs(uz) > 0.5 ? fx : 1)], { v0: y });
    const along = (fx: number, y0: number, y1: number) => {
      // shrink only along the run, keep full thickness
      const ax = Math.abs(ux) > 0.5 ? hx * fx : hx;
      const az = Math.abs(uz) > 0.5 ? hz * fx : hz;
      box(g, [cx - ax, y0, cz - az], [cx + ax, y1, cz + az], { v0: y });
    };
    switch (shape) {
      case 'square':
        B(1, y, y + h);
        break;
      case 'rounded':
        along(1, y, y + h * 0.75);
        along(0.6, y + h * 0.75, y + h);
        break;
      case 'stepped':
        along(1, y, y + h * 0.5);
        along(0.66, y + h * 0.5, y + h * 0.78);
        along(0.33, y + h * 0.78, y + h);
        break;
      case 'pointed': {
        along(1, y, y + h * 0.55);
        const a: V3 = [cx - hx, y + h * 0.55, cz - hz];
        const b: V3 = [cx + hx, y + h * 0.55, cz - hz];
        const c: V3 = [cx + hx, y + h * 0.55, cz + hz];
        const d: V3 = [cx - hx, y + h * 0.55, cz + hz];
        const apex: V3 = [cx, y + h, cz];
        g.triW(d, c, apex, [1, 0, 0], Y, 0, y, norm([0, 0.5, 1]));
        g.triW(b, a, apex, [-1, 0, 0], Y, 0, y, norm([0, 0.5, -1]));
        g.triW(c, b, apex, [0, 0, -1], Y, 0, y, norm([1, 0.5, 0]));
        g.triW(a, d, apex, [0, 0, 1], Y, 0, y, norm([-1, 0.5, 0]));
        break;
      }
    }
  }
}
