// Shared building vocabulary: parametrised pieces that style modules compose. Nothing in here
// knows about a particular style; styles pass materials, tints, atlas ids and profiles.
import { ATLAS, ATLAS_H, ATLAS_W } from '../../art/atlas';
import { type BoxOpts, type Geo, type Tint, type V3, box, cylinder, decalRect, norm } from '../kit';
import { AWNING_FLUTTER, FLAG_FLUTTER, SIGN_SWAY } from './motion';
import type { Building, FeatureId, Side } from '../layout';
import { BUILDING_FEATURES } from '../styles';

const FEATURE_ORDER = BUILDING_FEATURES.map((f) => f.id);
import { type ArchProfile, type Face, type MerlonShape, archBay, archMaxHalf, bx, dome, facesOf, fbox, fp, fquad, merlons, pitchedRoof } from './geom';
import type { MatKey } from './materials';
import { buildingSeed, rng, variantChoices } from './seed';
import { type BCtx, type PortCtx, type StyleKit, type Surface, type TowerPlan, WHITE } from './types';

export const T16 = 1 / 16;
/** barrel radius that wraps the 32-texel stave texture exactly once (same as the barrel prop) */
export const BARREL_R = 2 / (2 * Math.PI);
export const asz = (id: string) => ({ w: ATLAS[id].w / 16, h: ATLAS[id].h / 16 });

/** Atlas decal on a face (or any vertical plane via normal). */
export function adecal(g: Geo, center: V3, n: V3, id: string, flip = false, off = 0.025): void {
  decalRect(g, center, n, ATLAS[id], ATLAS_W, ATLAS_H, flip, off);
}

/** skip the face of a box that lies against the wall of face f */
export function backSkip(f: Face): BoxOpts['skip'] {
  return f.side === 'south' ? { nz: true } : f.side === 'north' ? { pz: true } : f.side === 'east' ? { nx: true } : { px: true };
}

export const mul = (a: Tint, k: number): Tint => [a[0] * k, a[1] * k, a[2] * k];

// ---------------- context ----------------
export function makeBCtx(P: PortCtx, b0: Building, S: StyleKit): BCtx {
  const b = S.parts.prepare ? S.parts.prepare(b0) : b0;
  let base = -Infinity;
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) base = Math.max(base, P.elev(x, z));
  const ch = variantChoices(b.variant);
  const { wall, trim } = S.parts.surfaces(b, ch);
  const F = facesOf(b.x, b.z, b.x + b.w, b.z + b.d);
  const feats = new Set<FeatureId>([...b.features, ...(S.parts.kindFeatures[b.kind] ?? [])]);
  const H = base + b.floors * b.floorHeight;
  return {
    P,
    b,
    S,
    r: rng(buildingSeed(b.id, b.variant)),
    ch,
    x0: b.x,
    x1: b.x + b.w,
    z0: b.z,
    z1: b.z + b.d,
    base,
    fh: b.floorHeight,
    floors: b.floors,
    H,
    F,
    front: F.south,
    doorF: F[b.door],
    wall,
    trim,
    feats,
    arcade: 0,
    parapetTop: H,
    roofTop: H,
    ridge: null,
    cols: [],
    arcadeCols: [],
    doorT: 0,
    K: (m: MatKey, t: Tint = WHITE) => P.K(m, t),
  };
}

/** Runs a style's pipeline for one building. */
export function runBuilding(P: PortCtx, b: Building, S: StyleKit): void {
  const c = makeBCtx(P, b, S);
  c.doorT = doorT(c);
  const parts = S.parts;
  const tower = towerPlan(c);
  if (tower) {
    // a tower: one style part builds shaft + crown; of the features only a sign still applies
    parts.tower(c, tower);
    if (c.feats.has('sign')) parts.features.sign(c);
    return;
  }
  parts.shell(c);
  parts.openings(c);
  parts.roof[c.b.roof](c);
  // registry order, so reordering a building's feature list never changes its look
  for (const f of FEATURE_ORDER) if (c.feats.has(f)) parts.features[f](c);
  parts.kinds[c.b.kind](c);
}

/**
 * Tower proportions: 4+ floors, short side <= 4 and walls at least twice as tall as the short side,
 * carrying `belltower` (belfry crown) or `crenellated` (battlemented crown). An elongated footprint
 * keeps the plain shaft over its whole length and puts the crown over the square at its front
 * (south) end, or at the east/west end (by variant) for a wide, shallow one.
 */
export function towerPlan(c: BCtx): TowerPlan | null {
  if (!c.feats.has('belltower') && !c.feats.has('crenellated')) return null;
  const w = c.x1 - c.x0;
  const d = c.z1 - c.z0;
  const s = Math.min(w, d);
  if (c.floors < 4 || s > 4 || c.H - c.base < 2 * s) return null;
  const crown = c.feats.has('belltower') ? 'belfry' : 'battlements';
  if (d >= w) return { x0: c.x0, x1: c.x1, z0: c.z1 - s, z1: c.z1, side: s, crown };
  const x0 = c.ch.ornament ? c.x0 : c.x1 - s;
  return { x0, x1: x0 + s, z0: c.z0, z1: c.z1, side: s, crown };
}

/** Pyramid spire over a square with corner pinnacles; returns the apex height. Steep: rise 2.6 per unit. */
export const SPIRE_PITCH = 2.6;
export function spire(c: BCtx, t: TowerPlan, y: number, tile: Surface, pinnacle: Surface, finial: 'cross' | 'ball'): number {
  const inset = 0.12;
  const over = 0.05;
  const P = surf(c, pinnacle);
  for (const [x, z] of [[t.x0, t.z0], [t.x1, t.z0], [t.x0, t.z1], [t.x1, t.z1]] as const) {
    bx(P, [x - 0.13, y, z - 0.13], [x + 0.13, y + 0.55, z + 0.13]);
    dome(P, x, z, y + 0.55, 0.13, 1, 6, 2);
  }
  pitchedRoof({ x0: t.x0 + inset, x1: t.x1 - inset, z0: t.z0 + inset, z1: t.z1 - inset, H: y, form: 'pyramid', alongX: true, pitch: SPIRE_PITCH, over, tile: surf(c, tile), under: c.K('timber'), endWall: null, wallV0: c.base, ridgeCap: false });
  const apex = y + (t.side / 2 - inset + over) * SPIRE_PITCH - over * SPIRE_PITCH;
  const cx = (t.x0 + t.x1) / 2;
  const cz = (t.z0 + t.z1) / 2;
  const I = c.K('iron');
  box(I, [cx - 0.04, apex - 0.1, cz - 0.04], [cx + 0.04, apex + 0.9, cz + 0.04]);
  if (finial === 'cross') box(I, [cx - 0.25, apex + 0.5, cz - 0.04], [cx + 0.25, apex + 0.58, cz + 0.04]);
  else cylinder(I, I, cx, cz, apex + 0.9, apex + 1.0, 0.09, 6);
  c.roofTop = Math.max(c.roofTop, apex + 1.0);
  return apex;
}

/** Projecting battlemented parapet on corbels around the footprint, with corner bartizans. */
export function battlements(c: BCtx, wall: Surface, merlon: MerlonShape, capTile: Surface | null, square: boolean): void {
  const W = surf(c, wall);
  const H = c.H;
  for (const f of Object.values(c.F)) for (let t = 0.17; t < f.len - 0.05; t += 0.34) fbox(W, f, t - 0.09, t + 0.09, H - 0.55, H, 0, 0.26);
  const o = 0.3;
  box(W, [c.x0 - o, H, c.z0 - o], [c.x1 + o, H + 0.75, c.z1 + o], { v0: c.base });
  surf(c, wall).quadW([c.x0 - o, H + 0.75, c.z1 + o], [c.x1 + o, H + 0.75, c.z1 + o], [c.x1 + o, H + 0.75, c.z0 - o], [c.x0 - o, H + 0.75, c.z0 - o], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
  for (const [a, b] of [[[c.x0 - o, c.z1 + o - 0.1], [c.x1 + o, c.z1 + o - 0.1]], [[c.x0 - o, c.z0 - o + 0.1], [c.x1 + o, c.z0 - o + 0.1]], [[c.x0 - o + 0.1, c.z0 - o + 0.3], [c.x0 - o + 0.1, c.z1 + o - 0.3]], [[c.x1 + o - 0.1, c.z0 - o + 0.3], [c.x1 + o - 0.1, c.z1 + o - 0.3]]] as const)
    merlons(W, [a[0], 0, a[1]], [b[0], 0, b[1]], H + 0.75, 0.2, 0.3, 0.45, merlon);
  let top = H + 1.2;
  for (const [x, z] of [[c.x0, c.z1], [c.x1, c.z1], [c.x0, c.z0], [c.x1, c.z0]] as const) {
    if (square) {
      bx(W, [x - 0.36, H - 1.6, z - 0.36], [x + 0.36, H + 1.0, z + 0.36], { v0: c.base });
      merlons(W, [x - 0.36, 0, z + 0.3], [x + 0.36, 0, z + 0.3], H + 1.0, 0.12, 0.2, 0.32, merlon);
      merlons(W, [x - 0.36, 0, z - 0.3], [x + 0.36, 0, z - 0.3], H + 1.0, 0.12, 0.2, 0.32, merlon);
      top = Math.max(top, H + 1.32);
    } else {
      cylinder(W, W, x, z, H - 1.6, H - 1.0, 0.2, 8);
      cylinder(W, W, x, z, H - 1.0, H + 1.0, 0.38, 8);
      if (capTile) top = Math.max(top, dome(surf(c, capTile), x, z, H + 1.0, 0.46, 1, 8, 3));
    }
  }
  c.parapetTop = H + 0.75;
  c.roofTop = Math.max(c.roofTop, top);
}

/** Staggered slit windows on a shaft: one or two per floor per face, alternating sides. */
export function shaftSlits(c: BCtx, uptoFloor: number, id = 'ar.slit'): void {
  for (const f of [c.F.south, c.F.east, c.F.west, c.F.north])
    for (let k = 1; k < uptoFloor; k++) {
      const n = Math.max(1, Math.floor(f.len / 2.2));
      for (let i = 0; i < n; i++) {
        const t = ((i + (k % 2 ? 0.35 : 0.65)) * f.len) / n;
        adecal(c.K(c.b.litWindows && k % 2 === 0 ? 'openLit' : 'open'), fp(f, t, c.base + k * c.fh + c.fh * 0.5, 0), f.n, id);
      }
    }
}

// ---------------- walls ----------------
export const surf = (c: BCtx, s: Surface): Geo => c.K(s.mat, s.tint);

/**
 * The four walls up to `top`, with a fake-AO foot band. The front face's ground floor is recessed
 * by c.arcade. `ground` optionally clads the ground floor in another surface.
 */
export function walls(c: BCtx, top: number, ground?: Surface): void {
  const yAO = c.base + 0.9;
  const g1 = c.base + c.fh;
  for (const f of Object.values(c.F)) {
    const W = surf(c, c.wall);
    const G = ground ? surf(c, ground) : W;
    const rec = f === c.front ? c.arcade : 0;
    if (rec > 0) {
      fquad(G, f, 0, f.len, c.base - 0.3, yAO, -rec, c.base, 0.45, 0.62);
      fquad(G, f, 0, f.len, yAO, g1, -rec, c.base, 0.62, 0.72);
      // arcade ceiling
      const K = surf(c, c.wall);
      K.quadW(fp(f, 0, g1, -rec), fp(f, f.len, g1, -rec), fp(f, f.len, g1, 0), fp(f, 0, g1, 0), f.u, f.n, 0, 0, [0, -1, 0], [0.5, 0.5, 0.6, 0.6]);
      fquad(W, f, 0, f.len, g1, top, 0, c.base, 0.92, 1);
      continue;
    }
    if (ground) {
      fquad(G, f, 0, f.len, c.base - 0.3, yAO, 0, c.base, 0.6, 0.92);
      fquad(G, f, 0, f.len, yAO, g1, 0, c.base, 0.92, 1);
      fquad(W, f, 0, f.len, g1, top, 0, c.base, 0.95, 1);
    } else {
      fquad(W, f, 0, f.len, c.base - 0.3, yAO, 0, c.base, 0.6, 0.92);
      fquad(W, f, 0, f.len, yAO, top, 0, c.base, 0.92, 1);
    }
  }
}

/** Low plinth / socle around the footprint. */
export function plinth(c: BCtx, h: number, s: Surface, out = 0.06): void {
  box(surf(c, s), [c.x0 - out, c.base - 0.3, c.z0 - out], [c.x1 + out, c.base + h, c.z1 + out], { v0: c.base + h, shadeBottom: 0.6 });
}

/** Moulded band around the building at height y. */
export function band(c: BCtx, y: number, h: number, out: number, s: Surface): void {
  box(surf(c, s), [c.x0 - out, y, c.z0 - out], [c.x1 + out, y + h, c.z1 + out], { skip: { bottom: false }, shadeBottom: 0.7 });
}

/** Alternating long/short corner stones on the two front corners (and the back ones). */
export function quoins(c: BCtx, s: Surface, y0: number, y1: number, bh = 0.32): void {
  const g = surf(c, s);
  const p = 0.035;
  let k = 0;
  for (let y = y0; y < y1 - 0.05; y += bh, k++) {
    const yt = Math.min(y1, y + bh - 0.03);
    const la = k % 2 ? 0.28 : 0.48;
    const lb = k % 2 ? 0.48 : 0.28;
    for (const [cx, cz, sx, sz] of [[c.x0, c.z1, 1, -1], [c.x1, c.z1, -1, -1], [c.x0, c.z0, 1, 1], [c.x1, c.z0, -1, 1]] as const)
      bx(g, [cx - sx * p, y, cz - sz * p], [cx + sx * la, yt, cz + sz * lb], { skip: { bottom: true } });
  }
}

// ---------------- openings ----------------
/** Evenly spaced centres along a run of `len`, keeping `margin` at both ends. */
export function bays(len: number, spacing: number, margin = 0.5): number[] {
  const n = Math.max(1, Math.floor((len - 2 * margin) / spacing + 1e-6));
  const step = (len - 2 * margin) / n;
  return Array.from({ length: n }, (_, i) => margin + (i + 0.5) * step);
}

export interface WinSpec {
  id: string;
  lit: boolean;
  frame?: Surface;
  pad?: number;
  sill?: Surface;
  shutters?: Tint | null;
  /** extra outward offset (recessed walls use negative) */
  d?: number;
  /** lintel moulding above the frame */
  hood?: Surface;
}

export function windowAt(c: BCtx, f: Face, t: number, yc: number, s: WinSpec): void {
  const { w, h } = asz(s.id);
  const d = s.d ?? 0;
  const pad = s.pad ?? 0.09;
  let front = d + 0.004;
  if (s.frame) {
    front = d + 0.05;
    fbox(surf(c, s.frame), f, t - w / 2 - pad, t + w / 2 + pad, yc - h / 2 - pad, yc + h / 2 + pad, d, front, { skip: backSkip(f) });
  }
  adecal(c.K(s.lit ? 'openLit' : 'open'), fp(f, t, yc, front), f.n, s.id);
  if (s.sill) fbox(surf(c, s.sill), f, t - w / 2 - pad - 0.06, t + w / 2 + pad + 0.06, yc - h / 2 - pad - 0.09, yc - h / 2 - pad + 0.02, d, d + 0.14, { skip: backSkip(f) });
  if (s.hood) fbox(surf(c, s.hood), f, t - w / 2 - pad - 0.08, t + w / 2 + pad + 0.08, yc + h / 2 + pad, yc + h / 2 + pad + 0.1, d, d + 0.1, { skip: backSkip(f) });
  if (s.shutters) {
    const S = c.K('shutter', s.shutters);
    const sw = Math.min(0.42, w / 2 + 0.05);
    for (const sg of [-1, 1]) {
      const ta = t + sg * (w / 2 + pad + 0.02);
      const tb = t + sg * (w / 2 + pad + 0.02 + sw);
      fbox(S, f, Math.min(ta, tb), Math.max(ta, tb), yc - h / 2, yc + h / 2, d, d + 0.045, { skip: backSkip(f) });
    }
  }
}

export interface DoorSpec {
  id: string;
  frame?: Surface;
  pad?: number;
  step?: Surface;
  tint?: Tint;
  d?: number;
  lit?: boolean;
}

/** Door decal on a protruding frame, with a step in front. Returns the door's top height. */
export function doorAt(c: BCtx, f: Face, t: number, s: DoorSpec): number {
  const { w, h } = asz(s.id);
  const d = s.d ?? 0;
  const pad = s.pad ?? 0.1;
  const y0 = c.base;
  if (s.frame) fbox(surf(c, s.frame), f, t - w / 2 - pad, t + w / 2 + pad, y0 - 0.05, y0 + h + pad, d, d + 0.1, { skip: backSkip(f) });
  const g = c.P.K(s.lit ? 'openLit' : 'open', s.tint ?? WHITE);
  adecal(g, fp(f, t, y0 + h / 2, d + 0.1), f.n, s.id);
  if (s.step) fbox(surf(c, s.step), f, t - w / 2 - 0.12, t + w / 2 + 0.12, y0 - 0.3, y0 + 0.05, d, d + 0.32, { v0: y0 + 0.05 });
  return y0 + h;
}

/** t position of the door on its face (centre of the face, matching layout.doorCell). */
export const doorT = (c: BCtx): number => {
  const f = c.doorF;
  const cells = f.len;
  const mid = Math.floor((cells - 1) / 2) + 0.5;
  // doorCell uses the lower-index middle cell; along-coordinates run +x / +z on south / west and the reverse on north / east
  return f.side === 'south' || f.side === 'west' ? mid : cells - mid;
};

// ---------------- arcade ----------------
export interface ArcadeSpec {
  profile: ArchProfile;
  pier: Surface;
  arch: Surface;
  bay: number;
  depth: number;
  /** springing height above base */
  spring?: number;
}

/** Open arcade across the whole front ground floor (the shell must have recessed by spec.depth). */
export function arcadeFront(c: BCtx, a: ArcadeSpec): { centres: number[]; hw: number } {
  const f = c.front;
  const top = c.base + c.fh;
  let n = Math.max(1, Math.round(f.len / a.bay));
  if (c.doorF === f) {
    // prefer a bay count that puts a bay centre on the door; otherwise the door snaps to the nearest centre
    const fits = (k: number) => Math.abs((((c.doorT * k) / f.len - 0.5) % 1 + 1) % 1) < 1e-6;
    for (const k of [n, n + 1, n - 1, n + 2, n - 2]) if (k >= 1 && f.len / k >= 1.35 && f.len / k <= 2.8 && fits(k)) {
      n = k;
      break;
    }
  }
  const bayW = f.len / n;
  if (c.doorF === f) {
    const i = Math.min(n - 1, Math.max(0, Math.floor(c.doorT / bayW)));
    c.doorT = (i + 0.5) * bayW;
  }
  const pier = Math.max(0.28, bayW * 0.2);
  const hw0 = (bayW - pier) / 2;
  const hw = a.profile === 'horseshoe' ? hw0 / 1.08 : hw0;
  const spring = c.base + (a.spring ?? Math.min(c.fh - hw - 0.3, 1.5));
  const centres: number[] = [];
  const P = surf(c, a.pier);
  const A = surf(c, a.arch);
  for (let i = 0; i < n; i++) {
    const tc = (i + 0.5) * bayW;
    centres.push(tc);
    c.arcadeCols.push(tc);
    archBay(A, A, f, tc, hw, bayW / 2, spring, top, -a.depth, 0.02, a.profile, c.base);
  }
  // piers (incl. corner piers), from the floor to the springing line
  for (let i = 0; i <= n; i++) {
    const tp = i * bayW;
    const half = bayW / 2 - archMaxHalf(a.profile, hw) * (a.profile === 'horseshoe' ? 1 : 1);
    const t0 = i === 0 ? 0 : tp - half;
    const t1 = i === n ? f.len : tp + half;
    fbox(P, f, t0, t1, c.base - 0.3, spring, -a.depth, 0.02, { shadeBottom: 0.7, skip: { bottom: true } });
    // impost block
    fbox(surf(c, a.arch), f, t0 - 0.04, t1 + 0.04, spring - 0.1, spring, -a.depth, 0.06);
  }
  return { centres, hw };
}

// ---------------- roofs ----------------
export interface PitchSpec {
  form: 'gable' | 'hip' | 'shed' | 'pyramid';
  pitch: number;
  over: number;
  tile: Surface;
  under: Surface;
  endWall?: Surface | null;
  ridgeCap?: boolean;
  /** inset rectangle (towers etc.) */
  rect?: { x0: number; x1: number; z0: number; z1: number; H: number };
}

export function pitched(c: BCtx, s: PitchSpec): void {
  const R = s.rect ?? { x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z1, H: c.H };
  const res = pitchedRoof({
    ...R,
    form: s.form,
    alongX: c.b.ridge === 'x',
    pitch: s.pitch,
    over: s.over,
    tile: surf(c, s.tile),
    under: surf(c, s.under),
    endWall: s.endWall === null ? null : surf(c, s.endWall ?? c.wall),
    wallV0: c.base,
    ridgeCap: s.ridgeCap ?? true,
  });
  if (!s.rect) {
    c.roofTop = res.ridgeY;
    const alongX = s.form === 'hip' || s.form === 'pyramid' ? R.x1 - R.x0 >= R.z1 - R.z0 : c.b.ridge === 'x';
    c.ridge = { y: res.ridgeY, alongX: s.form === 'shed' ? true : alongX, a0: res.ridgeA[0], a1: res.ridgeA[1], cm: res.cm };
  }
}

/** Flat roof deck + parapet walls (+ coping) at the wall top; sets parapetTop/roofTop. */
export function flatRoof(c: BCtx, deck: Surface, parapet: Surface, coping: Surface | null, ph: number, t = 0.2): void {
  const H = c.H;
  surf(c, deck).quadW([c.x0, H, c.z1], [c.x1, H, c.z1], [c.x1, H, c.z0], [c.x0, H, c.z0], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0], [0.8, 0.8, 0.8, 0.8]);
  const P = surf(c, parapet);
  const o = 0.04;
  box(P, [c.x0 - o, H - 0.1, c.z1 - t], [c.x1 + o, H + ph, c.z1 + o], { v0: c.base });
  box(P, [c.x0 - o, H - 0.1, c.z0 - o], [c.x1 + o, H + ph, c.z0 + t], { v0: c.base });
  box(P, [c.x0 - o, H - 0.1, c.z0 + t], [c.x0 + t, H + ph, c.z1 - t], { v0: c.base });
  box(P, [c.x1 - t, H - 0.1, c.z0 + t], [c.x1 + o, H + ph, c.z1 - t], { v0: c.base });
  if (coping) box(surf(c, coping), [c.x0 - o - 0.04, H + ph, c.z0 - o - 0.04], [c.x1 + o + 0.04, H + ph + 0.07, c.z1 + o + 0.04], { skip: { bottom: false } });
  c.parapetTop = H + ph + (coping ? 0.07 : 0);
  c.roofTop = Math.max(c.roofTop, c.parapetTop);
}

/** Parapet + merlons around the wall top (for pitched roofs the roof should sit inside). */
export function crenellate(c: BCtx, s: Surface, shape: MerlonShape, ph = 0.45, mh = 0.42, mw = 0.36): void {
  const H = c.parapetTop > c.H + 1e-3 ? c.parapetTop : c.H;
  const P = surf(c, s);
  const t = 0.22;
  const o = 0.08;
  if (H === c.H) {
    box(P, [c.x0 - o, H - 0.15, c.z1 - t], [c.x1 + o, H + ph, c.z1 + o], { v0: c.base });
    box(P, [c.x0 - o, H - 0.15, c.z0 - o], [c.x1 + o, H + ph, c.z0 + t], { v0: c.base });
    box(P, [c.x0 - o, H - 0.15, c.z0 + t], [c.x0 + t, H + ph, c.z1 - t], { v0: c.base });
    box(P, [c.x1 - t, H - 0.15, c.z0 + t], [c.x1 + o, H + ph, c.z1 - t], { v0: c.base });
  }
  const y = H === c.H ? H + ph : H;
  const m = (t + o) / 2 - o;
  merlons(P, [c.x0 - o + mw / 2 - 0.18, 0, c.z1 - m], [c.x1 + o - mw / 2 + 0.18, 0, c.z1 - m], y, t + o, mw, mh, shape);
  merlons(P, [c.x0 - o + mw / 2 - 0.18, 0, c.z0 + m], [c.x1 + o - mw / 2 + 0.18, 0, c.z0 + m], y, t + o, mw, mh, shape);
  merlons(P, [c.x0 + m, 0, c.z0 + 0.6], [c.x0 + m, 0, c.z1 - 0.6], y, t + o, mw, mh, shape);
  merlons(P, [c.x1 - m, 0, c.z0 + 0.6], [c.x1 - m, 0, c.z1 - 0.6], y, t + o, mw, mh, shape);
  c.parapetTop = y;
  c.roofTop = Math.max(c.roofTop, y + mh);
}

// ---------------- dressing ----------------
/** Which side face can carry a sign projecting toward the camera (free neighbour cell next to the front corner). */
export function signFace(c: BCtx): Face | null {
  const P = c.P;
  const free = (x: number, z: number) => P.inGrid(x, z) && !P.buildingAt(x, z) && P.cell(x, z) !== 'water';
  if (free(c.x1, c.z1 - 1)) return c.F.east;
  if (free(c.x0 - 1, c.z1 - 1)) return c.F.west;
  return null;
}

/** Hanging sign on an iron bracket. On a side face the board faces the camera; otherwise it hangs flat on the front. */
export function hangingSign(c: BCtx, icon: string, bracket: Surface = { mat: 'iron', tint: WHITE }): void {
  const id = `sign.${icon}`;
  const { w, h } = asz(id);
  const y = Math.min(c.base + c.fh + 0.25, c.H - 0.2);
  const sf = signFace(c);
  const B = surf(c, bracket);
  if (sf) {
    const t = 0.32;
    fbox(B, sf, t - 0.03, t + 0.03, y - 0.05, y + 0.02, 0, w + 0.25);
    fbox(B, sf, t - 0.02, t + 0.02, y - 0.35, y - 0.05, 0, 0.05);
    const ctr = fp(sf, t, y - 0.12 - h / 2, 0.15 + w / 2);
    for (const k of [0.25, 0.75]) fbox(B, sf, t - 0.01, t + 0.01, y - 0.12, y - 0.05, 0.15 + w * k - 0.01, 0.15 + w * k + 0.01);
    // the board swings about the rings (G3 animated layer; the short rings stay put - one animated
    // material, not two)
    // the axis leans toward the board's normal so part of the swing is in the board's plane: a pure
    // swing about the rod moves the board toward / away from the camera, invisible at play distance
    c.P.kit.animated({ kind: 'sway', pivot: fp(sf, t, y - 0.12, 0.15 + w / 2), axis: norm([sf.n[0], 0, sf.n[2] + 0.9]), amplitude: SIGN_SWAY, frequency: 0.3, followsWind: true }, () => {
      for (const n of [[0, 0, 1], [0, 0, -1]] as const) adecal(c.K('ornament'), ctr, n, id, n[2] < 0, 0.012);
    });
    return;
  }
  const f = c.front;
  const t = Math.min(f.len - w / 2 - 0.3, f.len * 0.25 + 0.3);
  fbox(B, f, t - w / 2, t + w / 2, y - 0.04, y + 0.02, 0, 0.35);
  // a board hanging 0.3 in front of the wall swings toward / away from it about the bracket
  c.P.kit.animated({ kind: 'sway', pivot: fp(f, t, y - 0.04, 0.3), axis: norm([f.u[0] * 0.6 + f.n[0] * 0.8, 0, f.u[2] * 0.6 + f.n[2] * 0.8]), amplitude: SIGN_SWAY * 0.8, frequency: 0.3, followsWind: true }, () =>
    adecal(c.K('ornament'), fp(f, t, y - 0.06 - h / 2, 0.3), f.n, id, false, 0.01),
  );
}

/** A striped awning over the front ground floor between t0 and t1. */
export function awning(c: BCtx, f: Face, t0: number, t1: number, mat: MatKey, d0 = 0, depth = 1.0): void {
  const yb = c.base + Math.min(2.45, c.fh - 0.05);
  const yf = yb - 0.45;
  const p0 = fp(f, t0, yb, d0);
  const p1 = fp(f, t1, yb, d0);
  const p2 = fp(f, t1, yf, d0 + depth);
  const p3 = fp(f, t0, yf, d0 + depth);
  const slope: V3 = [0, yb - yf, 0];
  const len = Math.hypot(depth, yb - yf);
  const vAxis: V3 = [-f.n[0] * (depth / len), (yb - yf) / len, -f.n[2] * (depth / len)];
  void slope;
  const v0 = p3[0] * vAxis[0] + p3[1] * vAxis[1] + p3[2] * vAxis[2];
  // the canvas lifts and drops from the wall line; the valance swings most (G3 animated layer)
  const tm = (t0 + t1) / 2;
  const pivot = fp(f, tm, yb, d0);
  const foot = fp(f, tm, yf - 0.28, d0 + depth);
  c.P.kit.animated({ kind: 'flutter', pivot, along: norm([foot[0] - pivot[0], foot[1] - pivot[1], foot[2] - pivot[2]]), normal: norm([f.n[0] * 0.6, 0.8, f.n[2] * 0.6]), amplitude: AWNING_FLUTTER, frequency: 0.55, followsWind: true }, () => {
    const A = c.K(mat);
    A.quadW(p3, p2, p1, p0, f.u, vAxis, 0, v0, [f.n[0] * 0.4, 1, f.n[2] * 0.4]);
    A.quadW(fp(f, t0, yf - 0.28, d0 + depth), fp(f, t1, yf - 0.28, d0 + depth), p2, p3, f.u, [0, 1, 0], 0, yf - 0.28, f.n);
  });
  const I = c.K('iron');
  for (const t of [t0 + 0.05, t1 - 0.05]) bx(I, fp(f, t - 0.02, yf - 0.02, d0), fp(f, t + 0.02, yf + 0.02, d0 + depth));
}

/** Barrels standing against a face (kept within 0.35 of the wall). */
export function barrels(c: BCtx, f: Face, ts: number[]): void {
  for (const t of ts) {
    const p = fp(f, t, 0, BARREL_R + 0.02);
    const y = c.P.elev(Math.floor(p[0] - f.n[0] * 0.1 + f.n[0] * 0.5), Math.floor(p[2] - f.n[2] * 0.1 + f.n[2] * 0.5));
    cylinder(c.K('barrelSide'), c.K('barrelLid'), p[0], p[2], y, y + 0.75, BARREL_R, 12, 'decal', 0.75);
  }
}

/** Crates stacked against a face. */
export function crates(c: BCtx, f: Face, ts: number[], stack = 1): void {
  const s = 0.6;
  for (const [i, t] of ts.entries()) {
    const p = fp(f, t, 0, 0.32);
    const y = c.P.elev(Math.floor(p[0] + f.n[0] * 0.3), Math.floor(p[2] + f.n[2] * 0.3));
    for (let k = 0; k < (i % 2 ? 1 : stack); k++) box(c.K('crate'), [p[0] - s / 2, y + k * s, p[2] - s / 2], [p[0] + s / 2, y + (k + 1) * s, p[2] + s / 2], { uv: 'decal', shadeBottom: 0.75 });
  }
}

/** Flagpole with a flag (atlas id) at the top, flag plane facing the camera. */
export function flagpole(c: BCtx, x: number, z: number, y0: number, height: number, flag: string, pole: Surface = { mat: 'timber', tint: WHITE }): void {
  const P = surf(c, pole);
  box(P, [x - 0.04, y0, z - 0.04], [x + 0.04, y0 + height, z + 0.04]);
  box(c.K('iron'), [x - 0.07, y0 + height, z - 0.07], [x + 0.07, y0 + height + 0.1, z + 0.07]);
  const { w, h } = asz(flag);
  const ctr: V3 = [x + 0.04 + w / 2, y0 + height - h / 2 - 0.05, z];
  c.P.kit.animated({ kind: 'flutter', pivot: [x + 0.04, y0 + height, z], along: [1, 0, 0], normal: [0, 0, 1], amplitude: FLAG_FLUTTER, frequency: 0.85, followsWind: true }, () => {
    adecal(c.K('ornament'), ctr, [0, 0, 1], flag, false, 0.005);
    adecal(c.K('ornament'), ctr, [0, 0, -1], flag, true, 0.005);
  });
  c.roofTop = Math.max(c.roofTop, y0 + height);
}

/** A flat wall decal (arms, tile panel, banner) on a face with no shadow. */
export function wallDecal(c: BCtx, f: Face, t: number, yc: number, id: string, d = 0, cast = false): void {
  adecal(c.K(cast ? 'ornament' : 'open'), fp(f, t, yc, d), f.n, id);
}

/** Simple chimney stack with a cap on the ridge line. */
export function chimneyStack(c: BCtx, a: number, shaft: Surface, cap: Surface, w: number, d: number, above: number): { x: number; z: number; top: number } {
  const r = c.ridge;
  const H = c.H;
  let x: number;
  let z: number;
  let yr: number;
  if (r) {
    const along = Math.max(r.a0 + 0.4, Math.min(r.a1 - 0.4, r.a0 + (r.a1 - r.a0) * a));
    const off = 0.35;
    [x, z] = r.alongX ? [along, r.cm + off] : [r.cm + off, along];
    yr = r.y;
  } else {
    x = c.x0 + 0.5 + (c.x1 - c.x0 - 1) * a;
    z = c.z0 + 0.5;
    yr = c.parapetTop;
  }
  const top = yr + above;
  box(surf(c, shaft), [x - w / 2, H - 0.4, z - d / 2], [x + w / 2, top, z + d / 2], { v0: top });
  box(surf(c, cap), [x - w / 2 - 0.07, top, z - d / 2 - 0.07], [x + w / 2 + 0.07, top + 0.1, z + d / 2 + 0.07], { skip: { bottom: false } });
  c.roofTop = Math.max(c.roofTop, top + 0.1);
  // chimney smoke (G3 particle pool)
  c.P.kit.emit({ at: [x, top + 0.15, z], kind: 'smoke', rate: 3 });
  return { x, z, top: top + 0.1 };
}

/** A tower rising at a front corner: returns its rectangle. */
export function cornerTower(c: BCtx, size: number): { x0: number; x1: number; z0: number; z1: number; side: 'east' | 'west' } {
  const s = Math.min(size, c.x1 - c.x0, c.z1 - c.z0);
  const side: 'east' | 'west' = c.ch.ornament ? 'west' : 'east';
  const x0 = side === 'east' ? c.x1 - s : c.x0;
  return { x0, x1: x0 + s, z0: c.z1 - s, z1: c.z1, side };
}

/** Faces of an arbitrary rectangle (for towers, upper storeys). */
export const rectFaces = facesOf;

// ---------------- shipyard ----------------
/** Open timber shed: back wall + half side walls, posts on the front, a hull in frame inside. */
export function shipyardShed(c: BCtx, back: Surface, post: Surface): void {
  const top = c.H;
  const B = surf(c, back);
  fquad(B, c.F.north, 0, c.F.north.len, c.base - 0.3, top, 0, c.base, 0.6, 1);
  const half = Math.min(c.z1 - c.z0, Math.max(1, (c.z1 - c.z0) / 2));
  for (const f of [c.F.east, c.F.west]) {
    const t0 = f.side === 'east' ? f.len - half : 0;
    const t1 = f.side === 'east' ? f.len : half;
    fquad(B, f, t0, t1, c.base - 0.3, top, 0, c.base, 0.6, 1);
    fquad(B, f, 0, f.len, top - 0.6, top, 0, c.base);
  }
  // inner faces of the walls so the open front shows them
  const zi = c.z0 + 0.08;
  B.quadW([c.x0, c.base, zi], [c.x1, c.base, zi], [c.x1, top, zi], [c.x0, top, zi], [1, 0, 0], [0, 1, 0], 0, c.base, [0, 0, 1], [0.45, 0.45, 0.7, 0.7]);
  // front posts + beam
  const Pm = surf(c, post);
  const f = c.front;
  const n = Math.max(2, Math.round(f.len / 2.2) + 1);
  for (let i = 0; i < n; i++) {
    const t = 0.12 + (i * (f.len - 0.24)) / (n - 1);
    fbox(Pm, f, t - 0.12, t + 0.12, c.base - 0.1, top, -0.24, 0);
  }
  fbox(Pm, f, 0, f.len, top - 0.35, top, -0.26, 0.02);
  // floor
  surf(c, { mat: 'deck', tint: WHITE }).quadW([c.x0, c.base + 0.02, c.z1], [c.x1, c.base + 0.02, c.z1], [c.x1, c.base + 0.02, c.z0], [c.x0, c.base + 0.02, c.z0], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0], [0.6, 0.6, 0.45, 0.45]);
  // the hull sits just inside the open front so the gameplay camera sees it under the eave
  hullFrame(c, c.x0 + 0.8, c.x1 - 0.8, Math.max((c.z0 + c.z1) / 2, c.z1 - 1.05), c.base);
}

/** A hull under construction: keel on blocks, ribs, stem and stern posts. */
export function hullFrame(c: BCtx, xa: number, xb: number, zc: number, y0: number): void {
  const T = c.K('timber');
  const len = xb - xa;
  if (len < 1.5) return;
  const beam = Math.min(1.6, len * 0.32, (c.z1 - c.z0) * 0.6);
  const yk = y0 + 0.35;
  for (const x of [xa + 0.3, (xa + xb) / 2, xb - 0.3]) box(c.K('crate'), [x - 0.15, y0, zc - 0.2], [x + 0.15, yk - 0.05, zc + 0.2]);
  box(T, [xa, yk - 0.05, zc - 0.07], [xb, yk + 0.08, zc + 0.07]);
  box(T, [xb - 0.08, yk, zc - 0.06], [xb + 0.02, yk + 1.45, zc + 0.06]);
  box(T, [xa - 0.02, yk, zc - 0.06], [xa + 0.08, yk + 1.2, zc + 0.06]);
  const n = Math.max(3, Math.floor(len / 0.45));
  for (let i = 1; i < n; i++) {
    const x = xa + (i * len) / n;
    const s = Math.sin((i / n) * Math.PI);
    const hb = (beam / 2) * (0.35 + 0.65 * s);
    const hh = 0.6 + 0.6 * s;
    for (const sg of [-1, 1]) {
      // lower curve + upright, as two boxes per side
      box(T, [x - 0.04, yk, Math.min(zc, zc + sg * hb * 0.8)], [x + 0.04, yk + 0.08, Math.max(zc, zc + sg * hb * 0.8)]);
      box(T, [x - 0.04, yk + 0.05, zc + sg * hb - 0.04], [x + 0.04, yk + hh, zc + sg * hb + 0.04]);
    }
    if (i % 2 === 0) box(T, [x - 0.03, yk + hh - 0.06, zc - hb], [x + 0.03, yk + hh, zc + hb]);
  }
  // a few strakes planked on the lower hull
  for (const sg of [-1, 1]) box(c.K('hull'), [xa + len * 0.2, yk + 0.06, Math.min(zc + sg * beam * 0.42, zc + sg * beam * 0.36)], [xb - len * 0.15, yk + 0.38, Math.max(zc + sg * beam * 0.42, zc + sg * beam * 0.36)]);
}

/** Timber stack (squared logs) against a face. */
export function timberStack(c: BCtx, f: Face, t: number, len = 1.6): void {
  const p0 = fp(f, t - len / 2, 0, 0.12);
  const p1 = fp(f, t + len / 2, 0, 0.45);
  const y = c.P.elev(Math.floor((p0[0] + p1[0]) / 2 + f.n[0] * 0.3), Math.floor((p0[2] + p1[2]) / 2 + f.n[2] * 0.3));
  for (let k = 0; k < 3; k++) bx(c.K('timber'), [p0[0], y + k * 0.14, p0[2]], [p1[0], y + (k + 1) * 0.14 - 0.01, p1[2]], { skip: { bottom: k > 0 } });
}

export type { Side, Surface };
export { WHITE };
