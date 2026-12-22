// Period ships for `boat` props: a lofted hull (curved sheer, raked stem, transom or pointed
// stern), castles, raked masts, square / lateen rigs with set or furled sails, shrouds and deck
// furniture. Local frame: x along the keel (bow +x), y up from the waterline, z across.
// Every ship is one small THREE.Group (one mesh per material) so it can bob on its own; the
// Fleet group animates all of them (BuiltPort.boat keeps working for the engine).
import * as THREE from 'three';
import { ATLAS, ATLAS_H, ATLAS_W } from '../../art/atlas';
import { animatedShadowMaterials } from '../../render/animation';
import { ANIM_SUFFIX, type Geo, Kit, type Tint, type V3, animPhase, box, cross, cylinder, decalRect, norm } from '../kit';
import { FLAG_FLUTTER, PENNANT_FLUTTER, SAIL_LUFF } from './motion';
import type { BoatProp } from '../layout';
import type { MatKey, Materials } from './materials';

type Rig = 'square' | 'lateen' | 'junk' | 'none';
interface MastSpec {
  /** position along the hull, 0 = stern .. 1 = bow */
  at: number;
  /** height above the deck */
  h: number;
  /** rake in radians (+ = top leans aft) */
  rake: number;
  rig: Rig;
  /** square rig: 1 = course only, 2 = course + topsail */
  yards?: number;
  top?: boolean;
}
export interface ShipSpec {
  L: number;
  B: number;
  draft: number;
  /** freeboard (waterline -> sheer) amidships */
  free: number;
  riseAft: number;
  riseFore: number;
  /** stem head projects this far forward of the bow station */
  bowRake: number;
  /** 0 = pointed stern, else transom half-width as a fraction of the half beam */
  transom: number;
  /** sheer above the deck (bulwark height) */
  bulwark: number;
  aft?: { len: number; h: number; poop?: { len: number; h: number } };
  fore?: { len: number; h: number; over: number };
  masts: MastSpec[];
  bowsprit?: number;
  oars?: number;
  hull: Tint;
  upper: Tint;
  sail: Tint;
  trim: Tint;
  cross: boolean;
  flag: string | null;
  lantern: boolean;
  nets?: boolean;
  /** a thatched deckhouse (mtepe, pattamar): from `at` (0 = stern) over `len` of the hull, `h` tall */
  deckhouse?: { at: number; len: number; h: number };
  /** paddles laid inside the hull (canoes) */
  paddles?: number;
  /** Fujian junk: square bow of this width (fraction of the half beam), painted eyes, white boot-top */
  junk?: { bow: number; brow: Tint };
  /** a hollowed single log: no thwarts, no tiller, no stem post */
  dugout?: boolean;
}
/** 'iberian' carvel ships; 'dhow' Arabian sewn-plank lateen craft; 'swahili' the same hulls with
 *  plaited-mat sails, mangrove-red trim and the coast's own flag (styles/swahili.ts). */
export type ShipFlavor = 'iberian' | 'dhow' | 'swahili' | 'malabar' | 'forest' | 'chinese' | 'english';
/** plaited palm-mat sails (mtepe-style) and red ochre trim of the Swahili flavour */
const MAT_SAIL: Tint = [1.18, 0.98, 0.7];
const OCHRE_RED: Tint = [1.25, 0.62, 0.42];
/** Malabar coir-sewn craft (styles/indian.ts): coarse cotton sails, black-oiled hulls, red trim */
const MALABAR_SAIL: Tint = [1.08, 1.0, 0.86];
const MALABAR_HULL: Tint = [0.62, 0.48, 0.38];
const LACQUER_RED: Tint = [1.2, 0.42, 0.34];

const TAR: Tint = [0.5, 0.42, 0.37];
const OCHRE: Tint = [1.55, 1.18, 0.62];
const RED: Tint = [1.4, 0.55, 0.4];
const LINEN: Tint = [1.0, 0.96, 0.86];
const TEAK: Tint = [1.3, 1.0, 0.72];
const COTTON: Tint = [1.06, 1.05, 1.0];
const GOLD: Tint = [1.45, 1.1, 0.5];

/** Ship geometry recipe for a kind, sized to the prop's length/beam. */
export function shipSpec(p: Pick<BoatProp, 'kind' | 'length' | 'beam'> & { sails?: BoatProp['sails'] }, flavor: ShipFlavor): ShipSpec {
  const local = localSpec(p);
  if (local) return local;
  // foreign hulls in a Fujian roadstead are what they are: visiting ships
  if (flavor === 'chinese') return baseSpec(p, 'iberian');
  if (flavor === 'english') {
    // Thames shipping: black wales over an ochre band, the red ensign
    const s = baseSpec(p, 'iberian');
    return { ...s, hull: [0.4, 0.36, 0.34], trim: [0.5, 0.62, 0.5], cross: false, flag: s.flag ? 'flag.en' : null };
  }
  if (flavor === 'forest') {
    // the forest coast (styles/sahel.ts): the big ships are the visiting Portuguese caravels and
    // naus (Iberian, unchanged); the small craft use the light dhow hulls dressed as the coast's
    // plank-sided canoes — dark wood, palm-mat sail, no flag (a true dugout is not in the registry)
    if (p.kind === 'caravel' || p.kind === 'nau') return baseSpec(p, 'iberian');
    const s = baseSpec(p, 'dhow');
    return { ...s, hull: [0.55, 0.42, 0.34], upper: [0.75, 0.6, 0.46], sail: MAT_SAIL, trim: [0.45, 0.38, 0.32], flag: null };
  }
  if (flavor === 'malabar') {
    // the dhow hulls and rigs as the coast's coir-sewn traders and fishing craft: oiled dark hulls,
    // cotton sails, red lacquer trim, the coast's flag
    const s = baseSpec(p, 'dhow');
    return { ...s, hull: MALABAR_HULL, sail: MALABAR_SAIL, trim: s.flag ? LACQUER_RED : s.trim, flag: s.flag ? 'flag.in' : null };
  }
  if (flavor !== 'swahili') return baseSpec(p, flavor);
  // the dhow hulls and rigs, re-dressed: mat sails, red ochre trim, the coast's flag
  const s = baseSpec(p, 'dhow');
  return { ...s, sail: MAT_SAIL, trim: s.flag ? OCHRE_RED : s.trim, flag: s.flag ? 'flag.sw' : null };
}

const MAT_SAIL_LOCAL: Tint = [1.15, 0.95, 0.62];
/**
 * The local craft of the Indian Ocean and Atlantic African coasts (BOAT_KINDS mtepe / pattamar /
 * dugout): the same in every style (a Swahili mtepe is a Swahili mtepe wherever it is moored).
 */
function localSpec(p: Pick<BoatProp, 'kind' | 'length' | 'beam'> & { sails?: BoatProp['sails'] }): ShipSpec | null {
  const L = p.length;
  const B = p.beam;
  switch (p.kind) {
    case 'mtepe':
      // sewn-plank coaster: long raked beak at the bow, sharp stern, one mast raked FORWARD with a
      // tall square mat sail, a thatched deckhouse aft
      return {
        L, B, draft: 0.8, free: 1.15, riseAft: 0.8, riseFore: 1.35, bowRake: L * 0.2, transom: 0, bulwark: 0.4,
        masts: [{ at: 0.56, h: L * 0.78, rake: -0.12, rig: 'square', yards: 1 }],
        hull: [0.95, 0.72, 0.52], upper: [0.85, 0.66, 0.5], sail: MAT_SAIL_LOCAL, trim: [0.5, 0.4, 0.32],
        cross: false, flag: null, lantern: false, deckhouse: { at: 0.1, len: 0.24, h: 1.05 },
      };
    case 'pattamar':
      // Malabar lateen two-master: raked stem, a raked square stern, both masts raked forward,
      // dark oiled hull with red trim, a small thatched house aft
      return {
        L, B, draft: 0.9, free: 1.3, riseAft: 0.95, riseFore: 0.8, bowRake: L * 0.15, transom: 0.45, bulwark: 0.5,
        masts: [
          { at: 0.62, h: L * 0.8, rake: -0.09, rig: 'lateen' },
          { at: 0.3, h: L * 0.56, rake: -0.07, rig: 'lateen' },
        ],
        hull: [0.62, 0.48, 0.38], upper: [0.78, 0.56, 0.4], sail: [1.08, 1.0, 0.86], trim: [1.2, 0.42, 0.34],
        cross: false, flag: null, lantern: false, deckhouse: { at: 0.06, len: 0.18, h: 0.95 },
      };
    case 'dugout':
      // one log, raised ends, paddles laid inside; a small mat sail only when its sails are set
      return {
        L, B, draft: 0.22, free: 0.34, riseAft: 0.28, riseFore: 0.32, bowRake: 0.35, transom: 0, bulwark: 0.06,
        masts: p.sails === 'set' ? [{ at: 0.6, h: Math.min(2.6, L * 0.42), rake: 0.02, rig: 'square', yards: 1 }] : [],
        hull: [0.78, 0.6, 0.46], upper: [0.7, 0.54, 0.42], sail: MAT_SAIL_LOCAL, trim: [0.45, 0.36, 0.3],
        cross: false, flag: null, lantern: false, paddles: 3, dugout: true,
      };
    case 'junk':
      // Fuchuan: high square stern, blunt lifted bow with painted eyes, battened tan sails
      return {
        L, B, draft: 1.0, free: L * 0.085, riseAft: L * 0.15, riseFore: L * 0.085, bowRake: L * 0.07, transom: 0.72, bulwark: 0.5,
        aft: L >= 12 ? { len: 0.25, h: 1.25 } : undefined,
        masts: L >= 12
          ? [{ at: 0.84, h: L * 0.44, rake: -0.14, rig: 'junk' }, { at: 0.54, h: L * 0.78, rake: -0.02, rig: 'junk' }, { at: 0.13, h: L * 0.36, rake: 0.05, rig: 'junk' }]
          : [{ at: 0.6, h: L * 0.8, rake: -0.03, rig: 'junk' }],
        hull: [0.5, 0.36, 0.28], upper: [0.95, 0.66, 0.42], sail: [0.86, 0.56, 0.34], trim: [1.25, 0.42, 0.3],
        cross: false, flag: L >= 12 ? 'flag.cn' : null, lantern: L >= 12, junk: { bow: 0.4, brow: [0.32, 0.95, 0.62] },
      };
    case 'sampan':
      return {
        L, B, draft: 0.3, free: 0.42, riseAft: 0.35, riseFore: 0.3, bowRake: 0.35, transom: 0.6, bulwark: 0.2,
        masts: [], hull: [0.62, 0.46, 0.34], upper: [0.9, 0.68, 0.46], sail: [0.86, 0.56, 0.34], trim: [1.2, 0.42, 0.32],
        cross: false, flag: null, lantern: false, oars: 1, junk: { bow: 0.5, brow: [0.32, 0.95, 0.62] }, deckhouse: { at: 0.28, len: 0.4, h: 1.0 },
      };
    default:
      return null;
  }
}

function baseSpec(p: Pick<BoatProp, 'kind' | 'length' | 'beam'>, flavor: ShipFlavor): ShipSpec {
  const L = p.length;
  const B = p.beam;
  const k = L / 20; // nau-relative scale for heights
  const dhow = flavor === 'dhow';
  switch (p.kind) {
    case 'skiff':
      return {
        L, B, draft: 0.3, free: 0.5, riseAft: 0.15, riseFore: 0.25, bowRake: 0.25, transom: dhow ? 0 : 0.45, bulwark: 0.32,
        masts: [{ at: 0.66, h: Math.min(3.4, L * 0.7), rake: dhow ? -0.1 : 0.04, rig: 'lateen' }],
        oars: 2, hull: dhow ? TEAK : [0.9, 0.72, 0.55], upper: dhow ? [1.1, 1.05, 0.95] : [0.55, 0.85, 0.85], sail: dhow ? COTTON : LINEN, trim: TAR,
        cross: false, flag: null, lantern: false,
      };
    case 'fishing':
      return {
        L, B, draft: 0.5, free: 0.75, riseAft: dhow ? 0.6 : 0.3, riseFore: dhow ? 0.7 : 0.45, bowRake: dhow ? 1.1 : 0.45, transom: dhow ? 0 : 0.35, bulwark: 0.4,
        masts: [{ at: dhow ? 0.6 : 0.62, h: L * 0.85, rake: dhow ? -0.14 : 0.05, rig: 'lateen' }],
        hull: dhow ? TEAK : TAR, upper: dhow ? [1.35, 1.2, 1.0] : [0.55, 0.8, 0.95], sail: dhow ? COTTON : [1.05, 0.9, 0.72], trim: dhow ? [0.9, 0.6, 0.4] : OCHRE,
        cross: false, flag: null, lantern: false, nets: true,
      };
    case 'caravel':
      if (dhow)
        return {
          L, B, draft: 1.0, free: 1.5, riseAft: 1.2, riseFore: 1.0, bowRake: L * 0.12, transom: 0.6, bulwark: 0.55,
          aft: { len: 0.2, h: 1.5 },
          masts: [
            { at: 0.6, h: L * 0.78, rake: -0.12, rig: 'lateen' },
            { at: 0.2, h: L * 0.5, rake: -0.08, rig: 'lateen' },
          ],
          bowsprit: L * 0.12, hull: TEAK, upper: [1.4, 1.25, 1.0], sail: COTTON, trim: [0.55, 0.75, 0.95],
          cross: false, flag: 'flag.ar', lantern: true,
        };
      return {
        L, B, draft: 1.0, free: 1.5, riseAft: 0.7, riseFore: 0.5, bowRake: 0.9, transom: 0.6, bulwark: 0.55,
        aft: { len: 0.24, h: 1.35 },
        masts: [
          { at: 0.72, h: L * 0.62, rake: 0.06, rig: 'lateen' },
          { at: 0.5, h: L * 0.72, rake: 0.06, rig: 'lateen' },
          { at: 0.2, h: L * 0.5, rake: 0.06, rig: 'lateen' },
        ],
        bowsprit: L * 0.1, hull: TAR, upper: RED, sail: LINEN, trim: OCHRE,
        cross: true, flag: 'flag.ib', lantern: true,
      };
    case 'nau':
    default:
      return {
        L, B, draft: 1.5, free: 2.5 * k + 0.4, riseAft: 1.4 * k, riseFore: 1.1 * k, bowRake: 1.4 * k, transom: 0.72, bulwark: 0.7,
        aft: { len: 0.28, h: 2.4 * k + 0.2, poop: { len: 0.14, h: 1.9 * k + 0.1 } },
        fore: { len: 0.21, h: 2.3 * k + 0.1, over: 1.6 * k },
        masts: [
          { at: 0.74, h: L * 0.58, rake: 0.03, rig: 'square', yards: 2, top: true },
          { at: 0.5, h: L * 0.76, rake: 0.04, rig: 'square', yards: 2, top: true },
          { at: 0.21, h: L * 0.46, rake: 0.05, rig: 'lateen', top: true },
        ],
        bowsprit: L * 0.3, hull: TAR, upper: dhow ? [0.85, 0.62, 0.42] : OCHRE, sail: dhow ? COTTON : LINEN, trim: dhow ? GOLD : RED,
        cross: !dhow, flag: dhow ? 'flag.ar' : 'flag.ib', lantern: true,
      };
  }
}

// ---------------- geometry helpers ----------------
/** Square-section spar from a to b, radius r0 tapering to r1. */
export function spar(g: Geo, a: V3, b: V3, r0: number, r1 = r0, caps = false): void {
  const d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  const up: V3 = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const s1 = norm(cross(d, up));
  const s2 = norm(cross(s1, d));
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const P = (o: V3, r: number, i: number, j: number): V3 => [o[0] + (s1[0] * i + s2[0] * j) * r, o[1] + (s1[1] * i + s2[1] * j) * r, o[2] + (s1[2] * i + s2[2] * j) * r];
  const corners: [number, number][] = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (let k = 0; k < 4; k++) {
    const [i0, j0] = corners[k];
    const [i1, j1] = corners[(k + 1) % 4];
    const f: V3 = norm([s1[0] * (i0 + i1) + s2[0] * (j0 + j1), s1[1] * (i0 + i1) + s2[1] * (j0 + j1), s1[2] * (i0 + i1) + s2[2] * (j0 + j1)]);
    g.quad(P(a, r0, i0, j0), P(a, r0, i1, j1), P(b, r1, i1, j1), P(b, r1, i0, j0), [[0, 0], [r0 * 2, 0], [r1 * 2, len], [0, len]], f, [0.85, 0.85, 1, 1]);
  }
  if (caps) {
    g.quad(P(b, r1, 1, 1), P(b, r1, -1, 1), P(b, r1, -1, -1), P(b, r1, 1, -1), [[0, 0], [1, 0], [1, 1], [0, 1]], d);
  }
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** half-section profile: (fraction of half-width, fraction of keel->sheer height) */
const PROFILE: readonly [number, number][] = [
  [0, 0],
  [0.5, 0.07],
  [0.85, 0.28],
  [1.0, 0.6],
  [0.97, 1.0],
];

interface Hull {
  spec: ShipSpec;
  x(t: number): number;
  w(t: number): number;
  ys(t: number): number;
  yk(t: number): number;
  yd(t: number): number;
  /** point on the hull surface: station t, profile index k, side s */
  P(t: number, fr: [number, number], s: number): V3;
  /** half-width of the hull at height y in station t */
  widthAt(t: number, y: number): number;
}

function makeHull(S: ShipSpec): Hull {
  const L = S.L;
  const x = (t: number) => -L / 2 + t * L;
  const w = (t: number) => {
    let f = 1;
    if (t < 0.32) f = 1 - (1 - S.transom) * ((0.32 - t) / 0.32) ** 1.6;
    else if (t > 0.6) f = 1 - (1 - (S.junk?.bow ?? 0)) * ((t - 0.6) / 0.4) ** 1.8;
    return (S.B / 2) * Math.max(0, f);
  };
  const ys = (t: number) => S.free + S.riseAft * clamp01((0.3 - t) / 0.3) ** 2 + S.riseFore * clamp01((t - 0.7) / 0.3) ** 2;
  const yk = (t: number) => {
    let y = -S.draft;
    if (t > 0.82) y += (S.draft + ys(t) * 0.25) * ((t - 0.82) / 0.18) ** 1.5;
    if (S.transom === 0 && t < 0.14) y += (S.draft + ys(t) * 0.2) * ((0.14 - t) / 0.14) ** 1.5;
    else if (S.transom > 0 && t < 0.06) y += S.draft * 0.5 * ((0.06 - t) / 0.06);
    return y;
  };
  const yd = (t: number) => ys(t) - S.bulwark;
  const rake = (t: number, hf: number) => {
    let dx = 0;
    if (t > 0.8) dx += S.bowRake * ((t - 0.8) / 0.2) ** 2 * hf;
    if (S.transom === 0 && t < 0.15) dx -= S.bowRake * 0.35 * ((0.15 - t) / 0.15) ** 2 * hf;
    return dx;
  };
  const P = (t: number, fr: [number, number], s: number): V3 => {
    const k0 = yk(t);
    const k1 = ys(t);
    return [x(t) + rake(t, fr[1]), k0 + fr[1] * (k1 - k0), s * fr[0] * w(t)];
  };
  const widthAt = (t: number, y: number) => {
    const k0 = yk(t);
    const k1 = ys(t);
    const hf = clamp01((y - k0) / Math.max(1e-6, k1 - k0));
    for (let i = 0; i < PROFILE.length - 1; i++) {
      const [z0, h0] = PROFILE[i];
      const [z1, h1] = PROFILE[i + 1];
      if (hf <= h1) return w(t) * (z0 + ((hf - h0) / (h1 - h0)) * (z1 - z0));
    }
    return w(t) * PROFILE[PROFILE.length - 1][0];
  };
  return { spec: S, x, w, ys, yk, yd, P, widthAt };
}

const STATIONS = 16;
const stationT = (i: number) => 0.5 - 0.5 * Math.cos((Math.PI * i) / STATIONS);

/** Builds one ship as a group of merged meshes. */
export function buildShip(p: BoatProp, flavor: ShipFlavor, mats: Materials, occluderId = 0, flag?: string): THREE.Group {
  const S0 = shipSpec(p, flavor);
  const S = flag && S0.flag && S0.flag !== 'flag.cn' ? { ...S0, flag } : S0;
  const kit = new Kit();
  // local geometry: phases come from the ship's world position (twin ships do not move in step)
  kit.phaseOrigin = [p.x, 0, p.z];
  const K = (m: MatKey, t?: Tint): Geo => (t ? kit.tinted(m, t) : kit.get(m));
  const H = makeHull(S);
  const Y: V3 = [0, 1, 0];

  // ---- hull shell ----
  for (let i = 0; i < STATIONS; i++) {
    const t0 = stationT(i);
    const t1 = stationT(i + 1);
    for (let k = 0; k < PROFILE.length - 1; k++) {
      const g = K('shipHull', S.junk ? (k === 0 ? [1.9, 1.85, 1.75] : k >= 3 ? (t0 > 0.8 ? S.junk.brow : S.upper) : k === 2 && t0 > 0.86 ? S.trim : S.hull) : k >= 3 ? S.upper : S.hull);
      for (const s of [1, -1]) {
        const a = H.P(t0, PROFILE[k] as [number, number], s);
        const b = H.P(t1, PROFILE[k] as [number, number], s);
        const c = H.P(t1, PROFILE[k + 1] as [number, number], s);
        const d = H.P(t0, PROFILE[k + 1] as [number, number], s);
        const f: V3 = norm([0, k < 2 ? -0.8 : 0.05, s]);
        g.quadW(a, b, c, d, [1, 0, 0], Y, 0, 0, f, k === 0 ? [0.6, 0.6, 0.7, 0.7] : undefined);
      }
    }
  }
  // transom
  if (S.transom > 0) {
    const g = K('shipHull', S.upper);
    for (let k = 0; k < PROFILE.length - 1; k++) {
      const fa = PROFILE[k] as [number, number];
      const fb = PROFILE[k + 1] as [number, number];
      g.quadW(H.P(0, fa, -1), H.P(0, fa, 1), H.P(0, fb, 1), H.P(0, fb, -1), [0, 0, 1], Y, 0, 0, [-1, 0, 0]);
    }
  }
  if (S.junk) {
    // the square bow, and an eye on each cheek; the painted stern
    for (let k = 0; k < PROFILE.length - 1; k++) {
      const fa = PROFILE[k] as [number, number];
      const fb = PROFILE[k + 1] as [number, number];
      K('shipHull', k >= 2 ? S.junk.brow : S.hull).quadW(H.P(1, fa, -1), H.P(1, fa, 1), H.P(1, fb, 1), H.P(1, fb, -1), [0, 0, 1], Y, 0, 0, [1, 0.2, 0]);
    }
    const te = S.L >= 9 ? 0.9 : 0.86;
    for (const s of [1, -1]) {
      const a = H.P(te - 0.05, [1, 0.72], s);
      const b = H.P(te + 0.05, [1, 0.72], s);
      const n = norm([-(b[2] - a[2]) * s, 0, (b[0] - a[0]) * s]);
      if (S.L >= 8) decalRect(K('ornament'), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], n, ATLAS['cn.eye'], ATLAS_W, ATLAS_H, s < 0, 0.07);
    }
    if (S.aft) decalRect(K('ornament'), [H.x(0) - 0.12, H.yd(0.1) + 0.55, 0], [-1, 0, 0], ATLAS['cn.stern'], ATLAS_W, ATLAS_H, false, 0.03);
  }
  // deck, inner bulwarks, rail cap
  const dk = K('deck');
  const inner = K('shipHull', [S.upper[0] * 0.75, S.upper[1] * 0.75, S.upper[2] * 0.75]);
  const rail = K('timber');
  for (let i = 0; i < STATIONS; i++) {
    const t0 = stationT(i);
    const t1 = stationT(i + 1);
    const y0 = H.yd(t0);
    const y1 = H.yd(t1);
    const w0 = H.widthAt(t0, y0);
    const w1 = H.widthAt(t1, y1);
    const x0 = H.x(t0) + (t0 > 0.8 ? S.bowRake * ((t0 - 0.8) / 0.2) ** 2 * 0.85 : 0);
    const x1 = H.x(t1) + (t1 > 0.8 ? S.bowRake * ((t1 - 0.8) / 0.2) ** 2 * 0.85 : 0);
    dk.quadW([x0, y0, -w0], [x1, y1, -w1], [x1, y1, w1], [x0, y0, w0], [1, 0, 0], [0, 0, 1], 0, 0, Y);
    for (const s of [1, -1]) {
      const top0 = H.P(t0, PROFILE[4] as [number, number], s);
      const top1 = H.P(t1, PROFILE[4] as [number, number], s);
      inner.quadW([x0, y0, s * w0], [x1, y1, s * w1], top1, top0, [1, 0, 0], Y, 0, 0, [0, 0.3, -s], [0.7, 0.7, 0.9, 0.9]);
      const o0: V3 = [top0[0], top0[1] + 0.06, top0[2] + s * 0.04];
      const o1: V3 = [top1[0], top1[1] + 0.06, top1[2] + s * 0.04];
      const n0: V3 = [top0[0], top0[1] + 0.06, top0[2] - s * 0.1];
      const n1: V3 = [top1[0], top1[1] + 0.06, top1[2] - s * 0.1];
      rail.quadW(n0, n1, o1, o0, [1, 0, 0], [0, 0, 1], 0, 0, Y);
      rail.quadW([top0[0], top0[1] - 0.02, top0[2] + s * 0.04], [top1[0], top1[1] - 0.02, top1[2] + s * 0.04], o1, o0, [1, 0, 0], Y, 0, 0, [0, 0, s]);
    }
  }
  // stem post + sternpost / rudder
  const T = K('timber');
  if (!S.dugout && !S.junk) {
    const tb = 1;
    const top = H.P(tb, [0, 1], 1);
    const bot = H.P(0.9, [0, 0], 1);
    spar(T, [bot[0], bot[1], 0], [top[0] + 0.05, top[1] + 0.35, 0], 0.06 + S.B * 0.01, 0.05);
  }
  const sternTop = H.P(0, [0, 1], 1);
  if (S.transom > 0) {
    box(K('timber', TAR), [H.x(0) - 0.12, -S.draft * 0.9, -0.06 - S.B * 0.008], [H.x(0) + 0.02, H.ys(0) * 0.55, 0.06 + S.B * 0.008]);
  } else if (!S.dugout) spar(T, [H.x(0.04), H.yk(0.04), 0], [sternTop[0] - 0.05, sternTop[1] + 0.3, 0], 0.06, 0.05);

  // ---- castles ----
  const castleBox = (xa: number, xb: number, wa: number, wb: number, y0: number, h: number, wall: Geo, top: Geo, parapet: number, overhangBottom = false) => {
    const y1 = y0 + h;
    // sides
    for (const s of [1, -1]) wall.quadW([xa, y0, s * wa], [xb, y0, s * wb], [xb, y1, s * wb], [xa, y1, s * wa], [1, 0, 0], Y, 0, 0, [0, 0, s]);
    wall.quadW([xa, y0, -wa], [xa, y0, wa], [xa, y1, wa], [xa, y1, -wa], [0, 0, 1], Y, 0, 0, [-1, 0, 0]);
    wall.quadW([xb, y0, -wb], [xb, y0, wb], [xb, y1, wb], [xb, y1, -wb], [0, 0, 1], Y, 0, 0, [1, 0, 0]);
    top.quadW([xa, y1, -wa], [xb, y1, -wb], [xb, y1, wb], [xa, y1, wa], [1, 0, 0], [0, 0, 1], 0, 0, Y);
    if (overhangBottom) wall.quadW([xa, y0, -wa], [xb, y0, -wb], [xb, y0, wb], [xa, y0, wa], [1, 0, 0], [0, 0, 1], 0, 0, [0, -1, 0], [0.5, 0.5, 0.5, 0.5]);
    // parapet rail around the castle deck + trim band
    const tr = K('shipHull', S.trim);
    for (const s of [1, -1]) {
      tr.quadW([xa, y1 - 0.18, s * (wa + 0.02)], [xb, y1 - 0.18, s * (wb + 0.02)], [xb, y1, s * (wb + 0.02)], [xa, y1, s * (wa + 0.02)], [1, 0, 0], Y, 0, 0, [0, 0, s]);
      spar(rail, [xa + 0.05, y1 + parapet, s * (wa - 0.04)], [xb - 0.05, y1 + parapet, s * (wb - 0.04)], 0.045);
      const n = Math.max(2, Math.round(Math.abs(xb - xa) / 0.5));
      for (let i = 0; i <= n; i++) {
        const f = i / n;
        const xx = xa + (xb - xa) * f + (i === 0 ? 0.05 : i === n ? -0.05 : 0);
        const ww = (wa + (wb - wa) * f - 0.04) * s;
        box(rail, [xx - 0.03, y1, ww - 0.03], [xx + 0.03, y1 + parapet, ww + 0.03]);
      }
    }
    for (const [xx, ww] of [[xa + 0.05, wa], [xb - 0.05, wb]] as const) spar(rail, [xx, y1 + parapet, -ww + 0.04], [xx, y1 + parapet, ww - 0.04], 0.045);
  };

  const castleWall = K('shipHull', S.upper);
  const castleTop = K('deck');
  if (S.aft) {
    const ta = S.aft.len;
    const xa = H.x(0) - 0.1;
    const xb = H.x(ta);
    const wa = Math.max(H.w(0) * 1.0, S.B * 0.25);
    const wb = H.w(ta) * 1.0;
    const y0 = H.yd(ta * 0.5);
    castleBox(xa, xb, wa, wb, y0, S.aft.h + (H.ys(0) - H.ys(ta)) * 0.5, castleWall, castleTop, 0.45);
    const yTop = y0 + S.aft.h + (H.ys(0) - H.ys(ta)) * 0.5;
    // stern gallery windows + door into the castle
    const nw = Math.max(1, Math.floor((wa * 2 - 0.6) / 0.7));
    for (let i = 0; i < nw; i++) {
      const z = -wa + 0.3 + ((i + 0.5) * (wa * 2 - 0.6)) / nw;
      decalRect(K('openLit'), [xa, yTop - 0.75, z], [-1, 0, 0], ATLAS['ship.win'], ATLAS_W, ATLAS_H, false, 0.02);
    }
    decalRect(K('open', [0.7, 0.55, 0.45]), [xb, y0 + Math.min(1.0, S.aft.h * 0.5), 0], [1, 0, 0], ATLAS['ib.doorSq'], ATLAS_W, ATLAS_H, false, 0.02);
    if (S.aft.poop) {
      const xp = xa + S.aft.poop.len * S.L;
      castleBox(xa + 0.05, xp, wa * 0.92, wa * 0.85, yTop, S.aft.poop.h, castleWall, castleTop, 0.4);
      for (const z of [-wa * 0.45, 0, wa * 0.45]) decalRect(K('openLit'), [xa + 0.05, yTop + S.aft.poop.h * 0.55, z], [-1, 0, 0], ATLAS['ship.win'], ATLAS_W, ATLAS_H, false, 0.02);
    }
    if (S.lantern) {
      const top = yTop + (S.aft.poop?.h ?? 0);
      const lx = xa + 0.25;
      box(K('iron'), [lx - 0.03, top, -0.03], [lx + 0.03, top + 0.9, 0.03]);
      box(K('lanternGlass'), [lx - 0.17, top + 0.9, -0.17], [lx + 0.17, top + 1.3, 0.17], { uv: 'decal' });
      box(K('iron'), [lx - 0.22, top + 1.3, -0.22], [lx + 0.22, top + 1.38, 0.22], { skip: { bottom: false } });
    }
  }
  if (S.fore) {
    const tf = 1 - S.fore.len;
    const xa = H.x(tf);
    const xb = H.x(1) + S.fore.over;
    const wa = H.w(tf) * 1.0;
    const wb = Math.max(0.25, S.B * 0.12);
    const y0 = H.yd(tf) + 0.05;
    castleBox(xa, xb, wa, wb, y0, S.fore.h + (H.ys(1) - H.ys(tf)) * 0.4, castleWall, castleTop, 0.4, true);
  }

  // ---- thatched deckhouse (mtepe, pattamar): mat walls, a gable of palm thatch along the hull ----
  if (S.deckhouse) {
    const dh = S.deckhouse;
    const xa = H.x(dh.at);
    const xb = H.x(dh.at + dh.len);
    const tm = dh.at + dh.len / 2;
    const y0 = H.yd(tm) - 0.02;
    const hw = Math.min(H.widthAt(tm, y0) * 0.75, S.B * 0.36);
    const yw = y0 + dh.h * 0.6;
    const Wm = K('mat');
    for (const sz of [1, -1]) Wm.quadW([xa, y0, sz * hw], [xb, y0, sz * hw], [xb, yw, sz * hw], [xa, yw, sz * hw], [1, 0, 0], Y, 0, 0, [0, 0, sz]);
    for (const [xx, nx] of [[xa, -1], [xb, 1]] as const) Wm.quadW([xx, y0, -hw], [xx, y0, hw], [xx, yw, hw], [xx, yw, -hw], [0, 0, 1], Y, 0, 0, [nx, 0, 0]);
    const Th = K('makuti');
    const ridge = y0 + dh.h;
    const o = 0.18;
    for (const sz of [1, -1]) {
      const v: V3 = norm([0, hw + o, sz * (ridge - yw + 0.08)]);
      Th.quadW([xa - o, yw - 0.08, sz * (hw + o)], [xb + o, yw - 0.08, sz * (hw + o)], [xb + o, ridge, 0], [xa - o, ridge, 0], [1, 0, 0], [0, -v[2] * sz, v[1]], 0, 0, [0, 1, sz * 0.9]);
    }
    for (const [xx, nx] of [[xa - o, -1], [xb + o, 1]] as const) Wm.tri([xx, yw - 0.08, -hw - o], [xx, yw - 0.08, hw + o], [xx, ridge, 0], [[0, 0], [2 * hw, 0], [hw, ridge - yw]], [nx, 0, 0]);
  }
  // ---- paddles laid inside (canoes) ----
  if (S.paddles) {
    for (let i = 0; i < S.paddles; i++) {
      const t = 0.3 + i * 0.18;
      const y = H.yd(t) + 0.06;
      const z = (i % 2 ? 1 : -1) * Math.min(0.12, S.B * 0.15);
      const x = H.x(t);
      spar(T, [x - 0.55, y, z], [x + 0.45, y + 0.03, z], 0.025);
      box(T, [x - 0.95, y - 0.02, z - 0.08], [x - 0.55, y + 0.02, z + 0.08]);
    }
  }

  // ---- masts, yards, sails ----
  // every piece of cloth is animated (flags, pennants, luffing sails; the furled bundles ride along
  // in a near-still scope) so the ship's cloth stays ONE mesh: get the Geo inside each scope
  const sailG = () => K('sail', S.sail);
  const crossG = () => K('sail', [S.sail[0] * 1.1, S.sail[1] * 0.38, S.sail[2] * 0.3]);
  const still = (at: V3, fn: () => void) => kit.animated({ kind: 'bob', pivot: at, amplitude: 0.005, frequency: 0.1 }, fn);
  const set = p.sails === 'set';
  const rope = K('timber', [0.45, 0.38, 0.33]);
  const deckAtX = (t: number) => {
    let y = H.yd(t);
    if (S.aft && t <= S.aft.len) y = H.yd(S.aft.len * 0.5) + S.aft.h + (H.ys(0) - H.ys(S.aft.len)) * 0.5;
    if (S.fore && t >= 1 - S.fore.len) y = H.yd(1 - S.fore.len) + 0.05 + S.fore.h + (H.ys(1) - H.ys(1 - S.fore.len)) * 0.4;
    return y;
  };
  let headHeight = 0;
  let foreHead: V3 | null = null;
  for (const m of S.masts) {
    const mx = H.x(m.at);
    const base: V3 = [mx, deckAtX(m.at) - 0.1, 0];
    const top: V3 = [mx - Math.sin(m.rake) * m.h, base[1] + Math.cos(m.rake) * m.h, 0];
    const r0 = 0.07 + S.B * 0.013;
    spar(T, base, top, r0, r0 * 0.55, true);
    const at = (f: number): V3 => [base[0] + (top[0] - base[0]) * f, base[1] + (top[1] - base[1]) * f, 0];
    headHeight = Math.max(headHeight, top[1]);
    if (!foreHead || m.at > 0.6) foreHead = at(0.92);
    if (m.top) {
      const c = at(0.72);
      const rt = 0.35 + S.B * 0.045;
      cylinder(K('shipHull', S.upper), K('deck'), c[0], 0, c[1] - 0.32, c[1], rt, 8);
      // (cylinder centre z = 0)
    }
    // shrouds: three per side from the masthead to the rails beside the mast
    const head = at(m.top ? 0.7 : 0.86);
    for (const s of S.dugout || S.junk ? [] : [1, -1])
      for (const dx of [-0.55, -0.1, 0.35].map((v) => v * Math.max(1, S.B * 0.35))) {
        const tt = clamp01(m.at + dx / S.L);
        const foot = H.P(tt, PROFILE[4] as [number, number], s);
        spar(rope, [foot[0], foot[1] + 0.05, foot[2]], head, 0.018);
      }
    if (m.rig === 'square') {
      const yardLen = (m.at > 0.6 ? 1.05 : 1.25) * S.B * 1.1;
      const levels = [{ f: 0.52, len: yardLen }];
      if ((m.yards ?? 1) > 1) levels.push({ f: 0.86, len: yardLen * 0.62 });
      levels.forEach((lv, li) => {
        const c = at(lv.f);
        spar(T, [c[0] + 0.12, c[1], -lv.len / 2], [c[0] + 0.12, c[1], lv.len / 2], 0.06 + S.B * 0.006, 0.04);
        if (!set) {
          // furled: the sail bundled along the yard
          still(c, () => spar(sailG(), [c[0] + 0.2, c[1] - 0.14, -lv.len * 0.44], [c[0] + 0.2, c[1] - 0.14, lv.len * 0.44], 0.13, 0.13));
          return;
        }
        const footY = li === 0 ? Math.max(deckAtX(m.at) + 1.6, c[1] - (c[1] - deckAtX(m.at)) * 0.86) : at(levels[0].f)[1] + 0.15;
        const head: V3 = [c[0] + 0.2, c[1] - 0.05, 0];
        // the sail luffs: its head stays on the yard, the foot breathes fore and aft
        kit.animated({ kind: 'flutter', pivot: head, along: [0, -1, 0], normal: [1, 0, 0], amplitude: SAIL_LUFF, frequency: 0.35, followsWind: true }, () =>
          squareSail(sailG(), li === 0 && S.cross && m.at > 0.4 && m.at < 0.6 ? crossG() : null, head, footY, lv.len * 0.92, (li === 0 ? lv.len : levels[0].len) * 0.96, 0.18 + S.B * 0.06),
        );
      });
    } else if (m.rig === 'junk') {
      // one stiff panel per batten: straight at the mast side, fanned and rounded at the free edge
      const W = m.h * 0.62;
      const yb = deckAtX(m.at) + (m.at > 0.7 ? 0.9 : 1.15);
      const hgt = set ? top[1] - yb - 0.35 : 0.5;
      const n = set ? Math.max(4, Math.round(m.h / 1.35)) : 5;
      const z = 0.16;
      const edge = (k: number): [V3, V3] => {
        const f = k / n;
        const fan = 0.1 + f * 0.42;
        const luff: V3 = [mx + W * (0.24 - f * 0.05), yb + hgt * f * 0.86, z];
        const w = W * (0.94 - 0.3 * f ** 2.4 + 0.1 * Math.sin(f * Math.PI));
        return [luff, [luff[0] - w * Math.cos(fan), luff[1] + w * Math.sin(fan) * (set ? 1 : 0.35), z]];
      };
      const piv: V3 = [mx, yb + hgt / 2, 0];
      kit.animated({ kind: 'sway', pivot: piv, axis: [0, 1, 0], amplitude: SAIL_LUFF * 0.8, frequency: 0.22, followsWind: true }, () => {
        const [tan, pale, wood] = [K('sail', S.sail), K('sail', [S.sail[0] * 1.14, S.sail[1] * 1.12, S.sail[2] * 1.1]), K('sail', [0.34, 0.2, 0.12])];
        for (let k = 0; k < n; k++) {
          const [a, b] = edge(k);
          const [d, c2] = edge(k + 1);
          const M = 4;
          for (let i = 0; i < M; i++) {
            const at2 = (p: V3, q: V3, u: number): V3 => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, z + Math.sin(u * Math.PI) * W * 0.09];
            const [u0, u1] = [i / M, (i + 1) / M];
            const [p0, p1, p2, p3] = [at2(a, b, u0), at2(a, b, u1), at2(d, c2, u1), at2(d, c2, u0)];
            (k % 2 ? tan : pale).quad(p0, p1, p2, p3, [[p0[0], p0[1]], [p1[0], p1[1]], [p2[0], p2[1]], [p3[0], p3[1]]], [0, 0, 1]);
            spar(wood, [p0[0], p0[1], p0[2]], [p1[0], p1[1], p1[2]], 0.045);
            if (k === n - 1) spar(wood, p3, p2, 0.06);
          }
        }
      });
    } else if (m.rig === 'lateen') {
      const Ly = m.h * 0.95 + S.L * 0.05;
      const a = 0.5; // yard angle above horizontal, rising aft
      let c = at(0.8);
      let F: V3 = [c[0] + 0.55 * Ly * Math.cos(a), c[1] - 0.55 * Ly * Math.sin(a), 0];
      const minY = deckAtX(clamp01(m.at + (0.55 * Ly) / S.L)) + 1.0;
      if (F[1] < minY) {
        c = [c[0], c[1] + (minY - F[1]), 0];
        F = [F[0], minY, 0];
      }
      const A: V3 = [c[0] - 0.45 * Ly * Math.cos(a), c[1] + 0.45 * Ly * Math.sin(a), 0];
      const zy = 0.18;
      spar(T, [F[0], F[1], zy], [A[0], A[1], zy], 0.05 + S.B * 0.005, 0.035);
      headHeight = Math.max(headHeight, A[1]);
      if (!set) {
        const f0: V3 = [F[0] + (A[0] - F[0]) * 0.06, F[1] + (A[1] - F[1]) * 0.06 - 0.12, zy + 0.05];
        const f1: V3 = [F[0] + (A[0] - F[0]) * 0.9, F[1] + (A[1] - F[1]) * 0.9 - 0.12, zy + 0.05];
        still(F, () => spar(sailG(), f0, f1, 0.12, 0.08));
      } else {
        const clewT = clamp01(m.at - (0.3 * Ly) / S.L);
        const Cl: V3 = [Math.max(H.x(0) + 0.3, c[0] - 0.3 * Ly), deckAtX(clewT) + 1.05, zy];
        const mid: V3 = [(F[0] + A[0]) / 2, (F[1] + A[1]) / 2 - 0.06, zy];
        kit.animated({ kind: 'flutter', pivot: mid, along: norm([Cl[0] - mid[0], Cl[1] - mid[1], 0]), normal: [0, 0, 1], amplitude: SAIL_LUFF, frequency: 0.35, followsWind: true }, () =>
          lateenSail(sailG(), S.cross ? crossG() : null, [F[0], F[1] - 0.06, zy], [A[0], A[1] - 0.06, zy], Cl),
        );
      }
    }
    // flag (big ships) or a long pennant (small craft) streaming aft from the tallest masthead
    if (m === S.masts.reduce((a, b) => (b.h > a.h ? b : a))) {
      const fh = top[1] + 0.05;
      const pivot: V3 = [top[0] - 0.05, fh, 0];
      if (S.flag) {
        const r = ATLAS[S.flag];
        const ctr: V3 = [top[0] - r.w / 32 - 0.05, fh - r.h / 32, 0];
        kit.animated({ kind: 'flutter', pivot, along: [-1, 0, 0], normal: [0, 0, 1], amplitude: FLAG_FLUTTER, frequency: 0.85, followsWind: true }, () => {
          decalRect(K('ornament'), ctr, [0, 0, 1], r, ATLAS_W, ATLAS_H, true, 0.004);
          decalRect(K('ornament'), ctr, [0, 0, -1], r, ATLAS_W, ATLAS_H, false, 0.004);
        });
      } else {
        // a cloth pennon (sail material, so it adds no mesh): two-tailed, 1.1 units long
        const len = Math.min(1.1, 0.25 * m.h);
        kit.animated({ kind: 'flutter', pivot, along: [-1, 0, 0], normal: [0, 0, 1], amplitude: PENNANT_FLUTTER, frequency: 1.0, followsWind: true }, () => {
          const G = K('sail', flavor === 'dhow' ? [0.45, 0.95, 0.55] : flavor === 'swahili' ? [1.3, 0.4, 0.36] : flavor === 'malabar' ? [1.45, 0.85, 0.3] : flavor === 'forest' ? [1.2, 1.0, 0.7] : [1.25, 0.42, 0.32]);
          const a: V3 = [pivot[0], fh, 0];
          const b: V3 = [pivot[0], fh - 0.16, 0];
          const tip1: V3 = [pivot[0] - len, fh - 0.02, 0];
          const notch: V3 = [pivot[0] - len * 0.8, fh - 0.08, 0];
          const tip2: V3 = [pivot[0] - len, fh - 0.14, 0];
          const uv = (q: V3): [number, number] => [q[0], q[1]];
          G.tri(a, b, notch, [uv(a), uv(b), uv(notch)], [0, 0, 1]);
          G.tri(a, notch, tip1, [uv(a), uv(notch), uv(tip1)], [0, 0, 1]);
          G.tri(b, tip2, notch, [uv(b), uv(tip2), uv(notch)], [0, 0, 1]);
        });
      }
      box(T, [top[0] - 0.025, top[1], -0.025], [top[0] + 0.025, top[1] + 0.35, 0.025]);
    }
  }
  // bowsprit + forestay
  if (S.bowsprit) {
    const st = H.P(1, [0, 1], 1);
    const a: V3 = [st[0] - 0.6, st[1] - 0.15, 0];
    const b: V3 = [st[0] + S.bowsprit * 0.92, st[1] + S.bowsprit * 0.38, 0];
    spar(T, a, b, 0.06 + S.B * 0.008, 0.035);
    if (foreHead) spar(rope, foreHead, b, 0.018);
  } else if (foreHead && !S.junk) {
    const st = H.P(1, [0, 1], 1);
    spar(rope, foreHead, [st[0], st[1] + 0.2, 0], 0.018);
  }

  // ---- deck furniture (a person is 2 units tall) ----
  const mid = 0.5;
  const ym = H.yd(mid);
  if (S.L >= 10) {
    box(K('timber'), [H.x(0.36) - 0.6, ym, -0.55], [H.x(0.36) + 0.6, ym + 0.3, 0.55], { skip: { bottom: true } });
    box(K('deck'), [H.x(0.36) - 0.52, ym + 0.3, -0.47], [H.x(0.36) + 0.52, ym + 0.32, 0.47]);
    cylinder(K('timber'), K('deck'), H.x(0.42), 0, ym, ym + 0.7, 0.28, 8);
    cylinder(K('barrelSide'), K('barrelLid'), H.x(0.62), H.widthAt(0.62, ym) * 0.55, ym, ym + 0.75, 2 / (2 * Math.PI), 10, 'decal', 0.75);
    box(K('crate'), [H.x(0.6) - 0.35, ym, -H.widthAt(0.6, ym) * 0.6 - 0.35], [H.x(0.6) + 0.35, ym + 0.7, -H.widthAt(0.6, ym) * 0.6 + 0.35], { uv: 'decal' });
  } else if (!S.dugout) {
    // thwarts across the open boat
    for (const t of [0.3, 0.52, 0.72]) {
      const wy = H.yd(t) + 0.12;
      const ww = H.widthAt(t, wy);
      box(K('timber'), [H.x(t) - 0.12, wy, -ww], [H.x(t) + 0.12, wy + 0.06, ww], { skip: { bottom: false } });
    }
  }
  if (S.nets) {
    const t = 0.32;
    const y = H.yd(t);
    box(K('canvas', [0.55, 0.62, 0.5]), [H.x(t) - 0.45, y, -0.4], [H.x(t) + 0.45, y + 0.28, 0.35], { shadeBottom: 0.7 });
    cylinder(K('barrelSide'), K('barrelLid'), H.x(0.2), 0.25, H.yd(0.2), H.yd(0.2) + 0.45, 0.2, 8, 'decal', 0.75);
  }
  if (S.oars) {
    for (const s of [1, -1]) {
      const t = 0.45;
      const y = H.ys(t) + 0.06;
      const w = H.w(t);
      spar(T, [H.x(t) - 1.2, y + 0.04, s * (w - 0.6)], [H.x(t) + 0.9, y - 0.18, s * (w + 0.55)], 0.03);
    }
  }
  // tiller for small boats
  if (!S.aft && !S.dugout) {
    const top = H.P(0.02, [0, 1], 1);
    spar(T, [top[0] - 0.05, top[1] + 0.1, 0], [top[0] + 0.9, top[1] + 0.25, 0], 0.035);
  }

  const g = new THREE.Group();
  g.name = `ship:${p.kind}`;
  for (const [key, geo] of kit.parts) {
    const bg = geo.build();
    if (occluderId) bg.setAttribute('occluder', new THREE.Float32BufferAttribute(new Float32Array(bg.getAttribute('position').count).fill(occluderId), 1));
    // animated cloth (flags, pennants, sails) uses the animated variant of its material; the
    // displacement is in the ship's local frame, so it rides the ship's bob
    const animated = key.endsWith(ANIM_SUFFIX);
    const k = (animated ? key.slice(0, -ANIM_SUFFIX.length) : key) as MatKey;
    const mat = animated ? mats.getAnimated(k) : mats.get(k);
    const m = new THREE.Mesh(bg, mat);
    m.name = `ship:${key}`;
    m.castShadow = mats.casts(k);
    m.receiveShadow = true;
    if (animated && m.castShadow) {
      const sm = animatedShadowMaterials(mat, mats.anim);
      m.customDepthMaterial = sm.depth;
      m.customDistanceMaterial = sm.distance;
    } else if (mats.isCutout(k) && m.castShadow) {
      m.customDepthMaterial = new THREE.MeshDepthMaterial({ map: mat.map, alphaTest: 0.5, side: THREE.DoubleSide });
      m.customDistanceMaterial = new THREE.MeshDistanceMaterial({ map: mat.map, alphaTest: 0.5, side: THREE.DoubleSide });
    }
    g.add(m);
  }
  let tris = 0;
  for (const geo of kit.parts.values()) tris += geo.triangles;
  g.userData.triangles = tris;
  g.userData.size = Math.max(p.length, headHeight);
  return g;
}

/**
 * Square sail hanging from a yard (head centre `h`) down to `footY`, bellied toward the bow (+x).
 * A red cross (if `cross`) follows the cloth on both faces.
 */
function squareSail(g: Geo, cross: Geo | null, h: V3, footY: number, headW: number, footW: number, belly: number): void {
  const NU = 4;
  const NV = 3;
  const surf = (u: number, v: number, off = 0): V3 => {
    const w = headW + (footW - headW) * v;
    const z = (u - 0.5) * w;
    const b = belly * Math.sin(Math.PI * (0.15 + 0.85 * v)) * (1 - 0.45 * (2 * u - 1) ** 2);
    return [h[0] + b + off, h[1] + (footY - h[1]) * v, z];
  };
  const quadUV = (G: Geo, u0: number, u1: number, v0: number, v1: number, off: number) => {
    const a = surf(u0, v0, off);
    const b = surf(u1, v0, off);
    const c = surf(u1, v1, off);
    const d = surf(u0, v1, off);
    G.quad(a, b, c, d, [[a[2], a[1]], [b[2], b[1]], [c[2], c[1]], [d[2], d[1]]], [1, 0, 0]);
  };
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) quadUV(g, i / NU, (i + 1) / NU, j / NV, (j + 1) / NV, 0);
  if (cross)
    for (const off of [0.03, -0.03]) {
      quadUV(cross, 0.44, 0.56, 0.12, 0.88, off);
      quadUV(cross, 0.18, 0.44, 0.36, 0.5, off);
      quadUV(cross, 0.56, 0.82, 0.36, 0.5, off);
    }
}

/** Planar lateen sail F (tack) – A (peak) – C (clew), with an optional cross on both faces. */
function lateenSail(g: Geo, cross: Geo | null, F: V3, A: V3, C: V3): void {
  const uv = (p: V3): [number, number] => [p[0], p[1]];
  g.tri(F, A, C, [uv(F), uv(A), uv(C)], [0, 0, 1]);
  if (!cross) return;
  // cross centred on the sail's centroid, in its plane
  const ctr: V3 = [(F[0] + A[0] + C[0]) / 3, (F[1] + A[1] + C[1]) / 3, F[2]];
  const size = Math.min(Math.hypot(A[0] - F[0], A[1] - F[1]), Math.hypot(C[0] - F[0], C[1] - F[1])) * 0.16;
  for (const s of [1, -1]) {
    const z = F[2] + s * 0.03;
    const bar = (dx: number, dy: number, hx: number, hy: number) => {
      const a: V3 = [ctr[0] + dx - hx, ctr[1] + dy - hy, z];
      const b: V3 = [ctr[0] + dx + hx, ctr[1] + dy - hy, z];
      const c: V3 = [ctr[0] + dx + hx, ctr[1] + dy + hy, z];
      const d: V3 = [ctr[0] + dx - hx, ctr[1] + dy + hy, z];
      cross.quad(a, b, c, d, [uv(a), uv(b), uv(c), uv(d)], [0, 0, s]);
    };
    bar(0, 0, size * 0.18, size);
    bar(0, size * 0.25, size * 0.7, size * 0.16);
  }
}

/**
 * All ships of a port. Each child bobs and rolls on its own phase, scaled by its size. The group's
 * own transform stays identity: an engine that writes position/rotation on BuiltPort.boat (the old
 * single-boat contract) cannot move the fleet as one piece.
 */
export class Fleet extends THREE.Group {
  readonly ships: THREE.Object3D[] = [];
  /** simulation time (seconds) the bobbing follows; set by the port view's clock (G1) */
  time = 0;

  add(...objects: THREE.Object3D[]): this {
    for (const o of objects) {
      this.ships.push(o);
      o.userData.baseY = o.position.y;
      // from the ship's position (set before it is added): independent of build order
      o.userData.phase = animPhase([o.position.x, 0, o.position.z]);
    }
    return super.add(...objects);
  }

  updateMatrixWorld(force?: boolean): void {
    this.position.set(0, 0, 0);
    this.rotation.set(0, 0, 0);
    const t = this.time;
    for (const s of this.ships) {
      const size = (s.userData.size as number) || 5;
      const ph = s.userData.phase as number;
      const amp = 0.05 / (1 + size / 8);
      s.position.y = (s.userData.baseY as number) + Math.sin(t * 0.9 + ph) * amp - 0.01;
      const roll = 0.02 / (1 + size / 6);
      s.rotation.x = Math.sin(t * 0.7 + ph * 1.7) * roll;
      s.rotation.z = Math.sin(t * 0.55 + ph) * roll * 0.5;
    }
    super.updateMatrixWorld(force);
  }
}
