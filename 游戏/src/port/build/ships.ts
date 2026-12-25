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

type Rig = 'square' | 'lateen' | 'junk' | 'sprit' | 'tanja' | 'none';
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
  /** square rig: heights of the yards as fractions of the mast (instead of `yards`), lowest first */
  yardAt?: number[];
  /** square rig: a furled yard is lowered to this fraction of the mast */
  lowered?: number;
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
  deckhouse?: { at: number; len: number; h: number; /** a cloth tilt or a plank roof instead of mats and thatch; `cane`: thatch over split-cane walls of this tint */ skin?: 'cloth' | 'plank' | 'cane'; tint?: Tint };
  /** paddles laid inside the hull (canoes) */
  paddles?: number;
  /** Fujian junk: square bow of this width (fraction of the half beam), painted eyes, white boot-top */
  junk?: { bow: number; brow: Tint };
  /** a hollowed single log: no thwarts, no tiller, no stem post */
  dugout?: boolean;
  /** no hull at all: peeled logs lashed side by side, with a mat hut for the raftsmen */
  logs?: boolean;
  /** half-section other than PROFILE (tumblehome); the castles stand in to its top width */
  profile?: Profile;
  /** how full the bow is: exponent of the waterline forward (1.8 = fine, 3+ = apple-cheeked) */
  bluff?: number;
  /** rows of lidded gun ports: height as a fraction of the side, `n` ports from station a to b */
  gunports?: { h: number; from: number; to: number; n: number }[];
  /** the knee of the head: a pointed platform this far ahead of the stem, with a gilt lion */
  beak?: number;
  /** galley: a spur this long at deck height, and a bank of oars per side */
  spur?: number;
  oarBank?: { from: number; to: number; n: number; len: number };
  /** Dutch inland craft: a wooden drop keel hung on each side */
  leeboards?: boolean;
  /** Japanese coasters: a trellis bulwark of this height standing on the rail */
  trellis?: { from: number; to: number; h: number };
  /** gondola: the steel comb on the stem */
  ferro?: boolean;
  /** one long sculling oar over the stern quarter */
  sweep?: boolean;
  /** south Sulawesi: two rudder oars hung from a beam across the quarters, and a railed stern gallery running out this far */
  quarterRudders?: { gallery: number };
}
type Profile = readonly [number, number][];
/** 'iberian' carvel ships; 'dhow' Arabian sewn-plank lateen craft; 'swahili' the same hulls with
 *  plaited-mat sails, mangrove-red trim and the coast's own flag (styles/swahili.ts). */
export type ShipFlavor = 'iberian' | 'dhow' | 'swahili' | 'malabar' | 'forest' | 'chinese' | 'japanese' | 'english';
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
  if (flavor === 'chinese' || flavor === 'japanese') return p.kind === 'fishing' ? eastFisher(p.length, p.beam, flavor) : baseSpec(p, 'iberian');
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

const OAK: Tint = [1.0, 0.72, 0.46];
/** bare cedar and cypress of the Japanese coasters */
const SUGI: Tint = [1.42, 1.12, 0.76];
/** sides that lean in above the waterline: a merchant flute's a lot, an Indiaman's a little */
const FLUTE: Profile = [[0, 0], [0.66, 0.05], [0.98, 0.26], [1, 0.52], [0.66, 1]];
const TUMBLE: Profile = [[0, 0], [0.55, 0.06], [0.9, 0.28], [1, 0.55], [0.84, 1]];
const MAT_SAIL_LOCAL: Tint = [1.15, 0.95, 0.62];
/** peeled poles of the tripod, its yard and the rudder looms */
const POLE: Tint = [1.65, 1.3, 0.84];
/** a full round body, as beamy at the rail as at the bilge */
const TUB: Profile = [[0, 0], [0.62, 0.05], [0.95, 0.25], [1.04, 0.56], [1, 1]];
/**
 * Craft of one country (every BOAT_KINDS entry after the first four): the same in every style (a
 * Swahili mtepe is a Swahili mtepe wherever it is moored, a Dutch flute a Dutch flute). Shapes and
 * colours are from general knowledge of the ships of about 1700, not from drawings of single ships.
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
    case 'padewakang':
      // the trepang fleet of Makassar: a tubby hull with a high stern, a mast on three legs, one great tilted
      // oblong sail of matting, a rudder oar on each quarter, a little thatched house on deck
      return {
        L, B, draft: 0.9, free: 0.9 + L * 0.035, riseAft: L * 0.17, riseFore: L * 0.09, bowRake: L * 0.1, transom: 0, bulwark: 0.42, bluff: 2.7, profile: TUB,
        masts: [{ at: 0.71, h: L * 0.7, rake: 0.2, rig: 'tanja' }],
        hull: [1.02, 0.74, 0.5], upper: [0.62, 0.42, 0.3], sail: [0.98, 0.69, 0.34], trim: [1.5, 1.3, 0.95],
        cross: false, flag: null, lantern: false, quarterRudders: { gallery: L * 0.045 }, deckhouse: { at: 0.16, len: 0.27, h: 1.35, skin: 'cane', tint: [1.45, 1.15, 0.72] },
      };
    case 'raft':
      // fir logs floated down the Min: from general knowledge
      return {
        L, B, draft: 0.2, free: 0.3, riseAft: 0, riseFore: 0, bowRake: 0, transom: 1, bulwark: 0,
        masts: [], hull: [2.1, 1.62, 1.12], upper: [2.4, 1.95, 1.45], sail: MAT_SAIL_LOCAL, trim: [1.2, 1.0, 0.7],
        cross: false, flag: null, lantern: false, logs: true,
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
    // ---- Dutch ----
    case 'fluyt': {
      // the grain and timber carrier: round belly, sides leaning far in, small high stern, few guns
      const k = L / 20;
      return {
        L, B, draft: 1.3, free: 2.3 * k + 0.5, riseAft: 2.3 * k, riseFore: 1.1 * k, bowRake: 0.5, transom: 0.34, bulwark: 0.5, bluff: 3.4, profile: FLUTE,
        aft: { len: 0.2, h: 1.2 * k + 0.7 },
        masts: [
          { at: 0.8, h: L * 0.56, rake: 0.01, rig: 'square', yards: 2, top: true },
          { at: 0.5, h: L * 0.72, rake: 0.02, rig: 'square', yards: 2, top: true },
          { at: 0.17, h: L * 0.4, rake: 0.04, rig: 'lateen' },
        ],
        bowsprit: L * 0.24, hull: [1.15, 0.84, 0.52], upper: [0.44, 0.7, 0.5], sail: LINEN, trim: [1.7, 1.3, 0.55],
        cross: false, flag: 'flag.nl', lantern: true,
      };
    }
    case 'indiaman': {
      // the company's armed ship: long gun deck, gilt stern, lion on the head, three yards a mast
      const k = L / 20;
      return {
        L, B, draft: 1.5, free: 2.4 * k + 0.5, riseAft: 1.9 * k, riseFore: 0.9 * k, bowRake: 0.8 * k, transom: 0.62, bulwark: 0.6, bluff: 2.8, profile: TUMBLE,
        aft: { len: 0.3, h: 1.6 * k + 0.2, poop: { len: 0.15, h: 1.5 * k + 0.1 } },
        masts: [
          { at: 0.78, h: L * 0.62, rake: 0.01, rig: 'square', yardAt: [0.4, 0.68, 0.9], top: true },
          { at: 0.51, h: L * 0.76, rake: 0.02, rig: 'square', yardAt: [0.4, 0.68, 0.9], top: true },
          { at: 0.2, h: L * 0.46, rake: 0.04, rig: 'lateen', top: true },
        ],
        bowsprit: L * 0.24, beak: 1.9 * k, gunports: [{ h: 0.73, from: 0.1, to: 0.86, n: Math.max(4, Math.round(L * 0.42)) }],
        hull: [0.62, 0.46, 0.34], upper: [1.5, 1.08, 0.5], sail: LINEN, trim: [0.5, 0.72, 0.5], cross: false, flag: 'flag.nl', lantern: true,
      };
    }
    case 'kaag':
      // shoal-water lighter: flat, round-ended, a spritsail, a leeboard on each side
      return {
        L, B, draft: 0.4, free: 0.7, riseAft: 0.35, riseFore: 0.55, bowRake: 0.4, transom: 0, bulwark: 0.3, bluff: 3,
        masts: [{ at: 0.66, h: L * 0.88, rake: 0.01, rig: 'sprit' }],
        hull: OAK, upper: [0.44, 0.66, 0.5], sail: [1.12, 0.74, 0.5], trim: OCHRE,
        cross: false, flag: null, lantern: false, leeboards: true,
      };
    // ---- Italian ----
    case 'galley':
      // red and gold, low and narrow: a bank of oars, two lateens, a spur, a cloth tilt over the stern
      return {
        L, B, draft: 0.6, free: 0.95, riseAft: 0.8, riseFore: 0.3, bowRake: 0.5, transom: 0.4, bulwark: 0.32,
        masts: [
          { at: 0.55, h: L * 0.5, rake: 0, rig: 'lateen' },
          { at: 0.8, h: L * 0.36, rake: -0.03, rig: 'lateen' },
        ],
        spur: L * 0.13, oarBank: { from: 0.22, to: 0.76, n: Math.max(6, Math.round(L * 0.65)), len: 2.1 },
        hull: [1.1, 0.36, 0.3], upper: [1.75, 0.46, 0.36], sail: LINEN, trim: [1.8, 1.35, 0.55],
        cross: false, flag: 'flag.it', lantern: false, deckhouse: { at: 0.02, len: 0.17, h: 1.7, skin: 'cloth', tint: [0.32, 0.06, 0.05] },
      };
    case 'tartana':
      // one mast, one big rust-coloured lateen, a painted strake
      return {
        L, B, draft: 0.8, free: 1.05, riseAft: 0.55, riseFore: 0.6, bowRake: 0.8, transom: 0.45, bulwark: 0.45,
        masts: [{ at: 0.56, h: L * 0.74, rake: -0.03, rig: 'lateen' }],
        bowsprit: L * 0.18, hull: TAR, upper: [0.5, 0.82, 1.0], sail: [1.22, 0.7, 0.42], trim: OCHRE,
        cross: false, flag: null, lantern: false,
      };
    case 'gondola':
      // black, both ends curling up, the steel comb forward, a small cloth cabin, one oar
      return {
        L, B, draft: 0.18, free: 0.36, riseAft: 0.95, riseFore: 0.8, bowRake: 0.9, transom: 0, bulwark: 0.12,
        masts: [], hull: [0.2, 0.18, 0.2], upper: [0.17, 0.16, 0.18], sail: LINEN, trim: GOLD,
        cross: false, flag: null, lantern: false, dugout: true, ferro: true, sweep: true, deckhouse: { at: 0.4, len: 0.2, h: 1.0, skin: 'cloth', tint: [0.045, 0.04, 0.05] },
      };
    // ---- Japanese ----
    case 'bezaisen':
      // the coasting trader: bare wood, a trellis along the hold, one mast with one huge white sail
      return {
        L, B, draft: 0.9, free: 1.5, riseAft: 1.7, riseFore: 1.0, bowRake: 1.5, transom: 0.8, bulwark: 0.45,
        masts: [{ at: 0.44, h: L * 0.78, rake: 0.01, rig: 'square', yardAt: [0.93], lowered: 0.27 }],
        hull: SUGI, upper: SUGI, sail: [1.12, 1.1, 1.02], trim: [0.32, 0.28, 0.27],
        cross: false, flag: null, lantern: false, trellis: { from: 0.2, to: 0.74, h: 0.75 }, deckhouse: { at: 0.05, len: 0.27, h: 1.55, skin: 'plank', tint: [1.0, 0.8, 0.56] },
      };
    case 'wasen':
      return {
        L, B, draft: 0.25, free: 0.42, riseAft: 0.2, riseFore: 0.35, bowRake: 0.9, transom: 0.72, bulwark: 0.22,
        masts: [], hull: SUGI, upper: SUGI, sail: LINEN, trim: TAR, cross: false, flag: null, lantern: false, sweep: true,
      };
    default:
      return null;
  }
}

/** Fishing boats of the far east: a small junk with one battened sail; in Japan a bare plank boat with one square sail. From general knowledge. */
function eastFisher(L: number, B: number, flavor: 'chinese' | 'japanese'): ShipSpec {
  return flavor === 'chinese'
    ? {
        L, B, draft: 0.5, free: L * 0.1, riseAft: L * 0.1, riseFore: L * 0.08, bowRake: L * 0.06, transom: 0.7, bulwark: 0.3,
        masts: [{ at: 0.6, h: L * 0.8, rake: -0.03, rig: 'junk' }],
        hull: [0.55, 0.4, 0.3], upper: [0.92, 0.68, 0.46], sail: [0.98, 0.76, 0.5], trim: [1.25, 0.42, 0.3],
        cross: false, flag: null, lantern: false, nets: true, junk: { bow: 0.45, brow: [0.32, 0.95, 0.62] },
      }
    : {
        L, B, draft: 0.35, free: 0.6, riseAft: 0.3, riseFore: 0.5, bowRake: 1.1, transom: 0.72, bulwark: 0.3,
        masts: [{ at: 0.52, h: L * 0.62, rake: 0.01, rig: 'square', yards: 1 }],
        hull: SUGI, upper: SUGI, sail: [1.12, 1.1, 1.02], trim: TAR, cross: false, flag: null, lantern: false, nets: true, sweep: true,
      };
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
const PROFILE: Profile = [
  [0, 0],
  [0.5, 0.07],
  [0.85, 0.28],
  [1.0, 0.6],
  [0.97, 1.0],
];

interface Hull {
  spec: ShipSpec;
  prof: Profile;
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
  const prof = S.profile ?? PROFILE;
  const x = (t: number) => -L / 2 + t * L;
  const w = (t: number) => {
    let f = 1;
    if (t < 0.32) f = 1 - (1 - S.transom) * ((0.32 - t) / 0.32) ** 1.6;
    else if (t > 0.6) f = 1 - (1 - (S.junk?.bow ?? 0)) * ((t - 0.6) / 0.4) ** (S.bluff ?? 1.8);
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
    for (let i = 0; i < prof.length - 1; i++) {
      const [z0, h0] = prof[i];
      const [z1, h1] = prof[i + 1];
      if (hf <= h1) return w(t) * (z0 + ((hf - h0) / (h1 - h0)) * (z1 - z0));
    }
    return w(t) * prof[prof.length - 1][0];
  };
  return { spec: S, prof, x, w, ys, yk, yd, P, widthAt };
}

const STATIONS = 16;
const stationT = (i: number) => 0.5 - 0.5 * Math.cos((Math.PI * i) / STATIONS);

/** Builds one ship as a group of merged meshes. */
export function buildShip(p: BoatProp, flavor: ShipFlavor, mats: Materials, occluderId = 0, flag?: string, own = false): THREE.Group {
  const S0 = shipSpec(p, flavor);
  // a junk keeps its own flag in foreign ports, unless this very ship is given another (`own`)
  const S = flag && S0.flag && (own || S0.flag !== 'flag.cn') ? { ...S0, flag } : S0;
  const kit = new Kit();
  // local geometry: phases come from the ship's world position (twin ships do not move in step)
  kit.phaseOrigin = [p.x, 0, p.z];
  const K = (m: MatKey, t?: Tint): Geo => (t ? kit.tinted(m, t) : kit.get(m));
  if (S.logs) {
    timberRaft(K, S, p.x * 7 + p.z * 13);
    return assemble(kit, p, mats, occluderId, 1.2);
  }
  const H = makeHull(S);
  const prof = H.prof;
  /** the castles stand in with the leaning sides */
  const lean = S.profile ? prof[prof.length - 1][0] : 1;
  const Y: V3 = [0, 1, 0];

  // ---- hull shell ----
  for (let i = 0; i < STATIONS; i++) {
    const t0 = stationT(i);
    const t1 = stationT(i + 1);
    for (let k = 0; k < prof.length - 1; k++) {
      const g = K('shipHull', S.junk ? (k === 0 ? [1.9, 1.85, 1.75] : k >= 3 ? (t0 > 0.8 ? S.junk.brow : S.upper) : k === 2 && t0 > 0.86 ? S.trim : S.hull) : k >= 3 ? S.upper : S.hull);
      for (const s of [1, -1]) {
        const a = H.P(t0, prof[k] as [number, number], s);
        const b = H.P(t1, prof[k] as [number, number], s);
        const c = H.P(t1, prof[k + 1] as [number, number], s);
        const d = H.P(t0, prof[k + 1] as [number, number], s);
        const f: V3 = norm([0, k < 2 ? -0.8 : 0.05, s]);
        g.quadW(a, b, c, d, [1, 0, 0], Y, 0, 0, f, k === 0 ? [0.6, 0.6, 0.7, 0.7] : undefined);
      }
    }
  }
  // transom
  if (S.transom > 0) {
    const g = K('shipHull', S.upper);
    for (let k = 0; k < prof.length - 1; k++) {
      const fa = prof[k] as [number, number];
      const fb = prof[k + 1] as [number, number];
      g.quadW(H.P(0, fa, -1), H.P(0, fa, 1), H.P(0, fb, 1), H.P(0, fb, -1), [0, 0, 1], Y, 0, 0, [-1, 0, 0]);
    }
  }
  if (S.junk) {
    // the square bow, and an eye on each cheek; the painted stern
    for (let k = 0; k < prof.length - 1; k++) {
      const fa = prof[k] as [number, number];
      const fb = prof[k + 1] as [number, number];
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
      const top0 = H.P(t0, prof[4] as [number, number], s);
      const top1 = H.P(t1, prof[4] as [number, number], s);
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
    const wa = Math.max(H.w(0) * lean, S.B * 0.25 * lean);
    const wb = H.w(ta) * lean;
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
    const skin = dh.tint ?? ([1, 1, 1] as Tint);
    const Wm = dh.skin ? K(dh.skin === 'cloth' ? 'canvas' : 'shipHull', skin) : K('mat');
    for (const sz of [1, -1]) Wm.quadW([xa, y0, sz * hw], [xb, y0, sz * hw], [xb, yw, sz * hw], [xa, yw, sz * hw], [1, 0, 0], Y, 0, 0, [0, 0, sz]);
    for (const [xx, nx] of [[xa, -1], [xb, 1]] as const) Wm.quadW([xx, y0, -hw], [xx, y0, hw], [xx, yw, hw], [xx, yw, -hw], [0, 0, 1], Y, 0, 0, [nx, 0, 0]);
    const Th = dh.skin && dh.skin !== 'cane' ? K(dh.skin === 'cloth' ? 'canvas' : 'shipHull', [skin[0] * 1.15, skin[1] * 1.15, skin[2] * 1.15]) : K('makuti');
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
    spar(m.rig === 'tanja' ? K('shipHull', POLE) : T, base, top, r0, r0 * 0.55, true);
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
    for (const s of S.dugout || S.junk || m.rig === 'tanja' ? [] : [1, -1])
      for (const dx of [-0.55, -0.1, 0.35].map((v) => v * Math.max(1, S.B * 0.35))) {
        const tt = clamp01(m.at + dx / S.L);
        const foot = H.P(tt, prof[4] as [number, number], s);
        spar(rope, [foot[0], foot[1] + 0.05, foot[2]], head, 0.018);
      }
    if (m.rig === 'square') {
      const yardLen = (m.at > 0.6 ? 1.05 : 1.25) * S.B * 1.1;
      const levels = m.yardAt ? m.yardAt.map((f, i) => ({ f, len: yardLen * (1 - i * 0.26) })) : [{ f: 0.52, len: yardLen }];
      if (!m.yardAt && (m.yards ?? 1) > 1) levels.push({ f: 0.86, len: yardLen * 0.62 });
      levels.forEach((lv, li) => {
        const c = at(set ? lv.f : (m.lowered ?? lv.f));
        spar(T, [c[0] + 0.12, c[1], -lv.len / 2], [c[0] + 0.12, c[1], lv.len / 2], 0.06 + S.B * 0.006, 0.04);
        if (!set) {
          // furled: the sail bundled along the yard
          still(c, () => spar(sailG(), [c[0] + 0.2, c[1] - 0.14, -lv.len * 0.44], [c[0] + 0.2, c[1] - 0.14, lv.len * 0.44], 0.13, 0.13));
          return;
        }
        const footY = li === 0 ? Math.max(deckAtX(m.at) + 1.6, c[1] - (c[1] - deckAtX(m.at)) * 0.86) : at(levels[li - 1].f)[1] + 0.15;
        const head: V3 = [c[0] + 0.2, c[1] - 0.05, 0];
        // the sail luffs: its head stays on the yard, the foot breathes fore and aft
        kit.animated({ kind: 'flutter', pivot: head, along: [0, -1, 0], normal: [1, 0, 0], amplitude: SAIL_LUFF, frequency: 0.35, followsWind: true }, () =>
          squareSail(sailG(), li === 0 && S.cross && m.at > 0.4 && m.at < 0.6 ? crossG() : null, head, footY, lv.len * 0.92, (li === 0 ? lv.len : levels[li - 1].len) * 0.96, 0.18 + S.B * 0.06),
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
    } else if (m.rig === 'sprit') {
      // a four-cornered sail laced to the mast, its peak pushed up by a pole from the mast foot
      const y0 = deckAtX(m.at) + 0.75;
      const W = Math.min(m.h * 0.62, mx - H.x(0) - 0.2);
      const throat = at(0.74);
      const z = 0.12;
      const peak: V3 = [mx - W * 0.86, top[1] + 0.1, z];
      if (set) {
        spar(T, [mx, y0 + 0.2, z + 0.06], peak, 0.045, 0.03);
        const [a, b, c2, d]: V3[] = [[mx - 0.08, y0, z], [throat[0] - 0.08, throat[1], z], peak, [mx - W, y0 + 0.25, z]];
        const mid: V3 = [mx - W / 2, (y0 + throat[1]) / 2, z];
        kit.animated({ kind: 'flutter', pivot: mid, along: [-1, 0, 0], normal: [0, 0, 1], amplitude: SAIL_LUFF, frequency: 0.35, followsWind: true }, () =>
          sailG().quad(a, b, c2, d, [[a[0], a[1]], [b[0], b[1]], [c2[0], c2[1]], [d[0], d[1]]], [0, 0, 1]),
        );
      } else {
        // brailed up against the mast, the pole standing beside it
        spar(T, [mx - 0.12, y0, z + 0.06], [mx - 0.5, at(0.95)[1], z + 0.06], 0.045, 0.03);
        still(at(0.5), () => spar(sailG(), [mx - 0.16, y0 + 0.2, z], [mx - 0.24, throat[1], z], 0.15, 0.1));
      }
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
    } else if (m.rig === 'tanja') tanjaRig(kit, K, S, H, m, top, set, still);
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

  // ---- what only some countries' ships carry ----
  for (const row of S.gunports ?? []) {
    // a black mouth with a red lid lifted over it and the gun's muzzle run out
    for (let i = 0; i < row.n; i++) {
      const t = row.from + ((row.to - row.from) * i) / Math.max(1, row.n - 1);
      const y = H.yk(0.5) + row.h * (H.ys(0.5) - H.yk(0.5));
      for (const s of [1, -1]) {
        const z = s * H.widthAt(t, y);
        const x = H.x(t);
        const q = 0.24;
        box(K('shipHull', [0.14, 0.12, 0.12]), [x - q, y - q, Math.min(z - s * 0.12, z + s * 0.05)], [x + q, y + q, Math.max(z - s * 0.12, z + s * 0.05)]);
        const lid = K('shipHull', [1.9, 0.42, 0.34]);
        lid.quadW([x - q, y + q, z + s * 0.05], [x + q, y + q, z + s * 0.05], [x + q, y + q + 0.16, z + s * 0.4], [x - q, y + q + 0.16, z + s * 0.4], [1, 0, 0], [0, 0, 1], 0, 0, Y);
        lid.quadW([x - q, y + q - 0.02, z + s * 0.05], [x + q, y + q - 0.02, z + s * 0.05], [x + q, y + q + 0.14, z + s * 0.4], [x - q, y + q + 0.14, z + s * 0.4], [1, 0, 0], [0, 0, 1], 0, 0, [0, -1, 0]);
        spar(K('iron'), [x, y - 0.04, z - s * 0.05], [x, y - 0.04, z + s * 0.38], 0.085, 0.07, true);
      }
    }
  }
  if (S.beak) {
    const st = H.P(1, [0, 0.72], 1);
    const tip: V3 = [st[0] + S.beak, st[1] + 0.35, 0];
    const wood = K('shipHull', S.upper);
    for (const s of [1, -1]) spar(wood, [H.x(0.95), st[1] + 0.35, s * H.w(0.95) * 0.8], [tip[0] - 0.2, tip[1] + 0.1, s * 0.08], 0.07, 0.05);
    spar(wood, [st[0] - 0.4, st[1] - 0.5, 0], [tip[0] - 0.15, tip[1] - 0.1, 0], 0.16, 0.08);
    const g = K('shipHull', GOLD);
    box(g, [tip[0] - 0.25, tip[1] - 0.1, -0.12], [tip[0] + 0.12, tip[1] + 0.42, 0.12]);
    box(g, [tip[0] - 0.02, tip[1] + 0.3, -0.16], [tip[0] + 0.3, tip[1] + 0.64, 0.16]);
  }
  if (S.spur) {
    const st = H.P(1, [0, 0.9], 1);
    spar(K('shipHull', S.trim), [st[0] - 0.8, st[1], 0], [st[0] + S.spur, st[1] + 0.35, 0], 0.17, 0.06, true);
    spar(K('shipHull', S.hull), [st[0] - 0.5, st[1] - 0.5, 0], [st[0] + S.spur * 0.55, st[1] + 0.12, 0], 0.12, 0.05);
  }
  if (S.oarBank) {
    const { from, to, n, len } = S.oarBank;
    const oar = K('shipHull', [1.35, 1.1, 0.8]);
    for (const s of [1, -1]) {
      const zr = s * (S.B / 2 + 0.28);
      const yr = H.ys(0.5) + 0.05;
      box(K('shipHull', S.trim), [H.x(from) - 0.3, yr - 0.1, Math.min(zr, zr - s * 0.14)], [H.x(to) + 0.3, yr + 0.06, Math.max(zr, zr - s * 0.14)]);
      for (let i = 0; i < n; i++) {
        const x = H.x(from + ((to - from) * i) / (n - 1));
        spar(oar, [x, yr + 0.25, s * S.B * 0.2], [x - 0.35, 0.05, zr + s * len], 0.035, 0.045);
        spar(oar, [x - 0.29, 0.24, zr + s * len * 0.82], [x - 0.36, 0.03, zr + s * (len + 0.05)], 0.085, 0.085);
      }
    }
  }
  if (S.leeboards) {
    for (const s of [1, -1]) {
      // hauled up, as it hangs in port: pivoted forward, the blade lying aft along the side
      const x = H.x(0.56);
      const y = H.ys(0.52) + 0.04;
      const z = s * (S.B / 2 + 0.1);
      const pts = [[0.2, 0.1], [0.3, -0.18], [-0.25, -0.46], [-1.0, -0.66], [-1.4, -0.42], [-1.3, -0.08], [-0.3, 0.12]] as const;
      const g = K('shipHull', [1.5, 0.95, 0.5]);
      for (let i = 1; i < pts.length - 1; i++) {
        const v = (q: readonly [number, number]): V3 => [x + q[0] * 1.15, y + q[1] * 0.9, z];
        const [a, b, c2] = [v(pts[0]), v(pts[i]), v(pts[i + 1])];
        g.tri(a, b, c2, [[a[0], a[1]], [b[0], b[1]], [c2[0], c2[1]]], [0, 0, s]);
      }
    }
  }
  if (S.trellis) {
    const { from, to, h } = S.trellis;
    const wood = K('shipHull', [1.2, 0.92, 0.62]);
    const n = Math.round(((to - from) * S.L) / 0.45);
    for (const s of [1, -1]) {
      const foot = (i: number): V3 => H.P(from + ((to - from) * i) / n, prof[4] as [number, number], s);
      for (let i = 0; i <= n; i++) {
        const a = foot(i);
        box(wood, [a[0] - 0.035, a[1], a[2] - 0.035], [a[0] + 0.035, a[1] + h, a[2] + 0.035]);
        if (i === n) break;
        const b = foot(i + 1);
        for (const f of [0.36, 0.68, 1]) spar(wood, [a[0], a[1] + h * f, a[2]], [b[0], b[1] + h * f, b[2]], f === 1 ? 0.06 : 0.03);
      }
    }
    // the tall rudder head, the plank wings of the stern, the black tassel on the stem
    const xs = H.x(0);
    box(K('shipHull', S.trim), [xs - 0.32, -S.draft, -0.09], [xs - 0.1, H.ys(0) + 0.55, 0.09]);
    for (const s of [1, -1]) {
      const a = H.P(0, prof[4] as [number, number], s);
      box(K('shipHull', S.upper), [a[0] - 0.75, a[1] - 0.75, Math.min(a[2], a[2] - s * 0.08)], [a[0], a[1] + 0.12, Math.max(a[2], a[2] - s * 0.08)]);
    }
    const st = H.P(1, [0, 1], 1);
    box(K('shipHull', [0.16, 0.14, 0.15]), [st[0] + 0.02, st[1] - 0.45, -0.13], [st[0] + 0.24, st[1] + 0.25, 0.13]);
  }
  if (S.ferro) {
    const st = H.P(1, [0, 1], 1);
    const steel = K('shipHull', [1.7, 1.95, 2.2]);
    box(steel, [st[0] - 0.05, st[1] - 0.55, -0.035], [st[0] + 0.07, st[1] + 0.38, 0.035]);
    box(steel, [st[0] - 0.02, st[1] + 0.3, -0.04], [st[0] + 0.3, st[1] + 0.52, 0.04]);
    for (let i = 0; i < 5; i++) box(steel, [st[0] + 0.05, st[1] + 0.12 - i * 0.14, -0.03], [st[0] + 0.27, st[1] + 0.19 - i * 0.14, 0.03]);
  }
  if (S.sweep) {
    const t = 0.16;
    const w = H.w(t);
    const y = H.ys(t);
    box(T, [H.x(t) - 0.04, y - 0.05, w * 0.85 - 0.04], [H.x(t) + 0.04, y + 0.3, w * 0.85 + 0.04]);
    spar(T, [H.x(t) + 1.0, y + 0.75, w * 0.4], [H.x(t) - 1.35, -0.12, w + 0.75], 0.035, 0.05);
  }

  if (S.quarterRudders) {
    const t = 0.13;
    const y = H.ys(t) + 0.12;
    const w = H.w(t) + 0.3;
    const x = H.x(t);
    const wood = K('shipHull', S.trim);
    const pole = K('shipHull', POLE);
    // the beam they hang from, and the oars: a long loom, a broad blade, the tiller reaching inboard
    spar(pole, [x, y, -w - 0.3], [x, y, w + 0.3], 0.1, 0.1, true);
    for (const s of [1, -1]) {
      const [head, neck, foot]: V3[] = [[x + 0.28, y + 0.75, s * w], [x - 0.2, y - 0.75, s * (w + 0.03)], [x - 0.75, -S.draft - 0.25, s * (w + 0.06)]];
      spar(pole, head, foot, 0.08, 0.05, true);
      const b0: V3 = [foot[0] - 0.42, foot[1] + 0.12, foot[2]];
      const b1: V3 = [neck[0] - 0.2, neck[1] - 0.15, neck[2]];
      for (const d of [0.045, -0.045]) {
        const q = (v: V3): V3 => [v[0], v[1], v[2] + d];
        wood.quadW(q(b0), q(foot), q(neck), q(b1), [1, 0, 0], Y, 0, 0, [0, 0, Math.sign(d)]);
      }
      spar(wood, b0, b1, 0.045, 0.045);
      spar(pole, [head[0], head[1] - 0.1, head[2]], [head[0] + 0.95, head[1] + 0.05, s * w * 0.55], 0.04);
    }
    // the gallery: a floor carried out over the stern on two poles, canes for a rail
    const xa = H.x(0) - S.bowRake * 0.35 - S.quarterRudders.gallery;
    const xb = H.x(0.08);
    const yg = H.ys(0.02) + 0.06;
    const hw = S.B * 0.22;
    box(K('deck'), [xa, yg, -hw], [xb, yg + 0.07, hw], { skip: { bottom: false } });
    for (const s of [1, -1]) {
      spar(T, [xa - 0.1, yg - 0.05, s * hw * 0.8], [xb + 0.3, yg - 0.05, s * hw * 0.8], 0.07, 0.07, true);
      spar(T, [xa + 0.25, yg - 0.05, s * hw * 0.8], [H.x(0.05), yg - 0.95, s * H.widthAt(0.05, yg - 0.95) * 0.8], 0.05);
      for (const f of [0.28, 0.55]) spar(wood, [xa + 0.05, yg + f, s * (hw - 0.05)], [xb - 0.05, yg + f, s * (hw - 0.05)], 0.03);
      for (let i = 0; i <= 4; i++) { const px = xa + 0.05 + ((xb - xa - 0.1) * i) / 4; box(T, [px - 0.03, yg, s * (hw - 0.05) - 0.03], [px + 0.03, yg + 0.6, s * (hw - 0.05) + 0.03]); }
    }
    for (const f of [0.28, 0.55]) spar(wood, [xa + 0.05, yg + f, -hw + 0.05], [xa + 0.05, yg + f, hw - 0.05], 0.03);
    // water pots stand along the house
    for (const [tt, k] of [[0.5, 0.62], [0.55, -0.6]] as const) cylinder(K('barrelSide', [0.7, 0.55, 0.45]), K('barrelLid', [0.5, 0.42, 0.36]), H.x(tt), H.widthAt(tt, H.yd(tt)) * k, H.yd(tt), H.yd(tt) + 0.5, 0.2, 8, 'decal', 0.4, 0.15);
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
  if (!S.aft && !S.dugout && !S.quarterRudders) {
    const top = H.P(0.02, [0, 1], 1);
    spar(T, [top[0] - 0.05, top[1] + 0.1, 0], [top[0] + 0.9, top[1] + 0.25, 0], 0.035);
  }

  return assemble(kit, p, mats, occluderId, headHeight);
}

/**
 * A raft of fir trunks: butts and tips laid alternately so it keeps square, a second course on the middle,
 * three cross poles that hold it, and a low mat hut near one end.
 */
function timberRaft(K: (m: MatKey, t?: Tint) => Geo, S: ShipSpec, seed: number): void {
  const step = 0.4;
  const n = Math.max(3, Math.round(S.B / step));
  const wob = (i: number, k: number) => ((Math.sin(seed + i * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
  const shade = (i: number, base: Tint): Tint => { const f = [0.82, 1, 0.92][Math.floor(wob(i, 1) * 3)]; return [base[0] * f, base[1] * f, base[2] * f]; };
  const log = (i: number, z: number, y: number, x0: number, x1: number): void => {
    const [r0, r1] = i % 2 ? [0.15, 0.22] : [0.22, 0.15];
    const side = K('shipHull', shade(i, S.hull));
    const ring = (x: number, r: number) => Array.from({ length: 8 }, (_, k): V3 => [x, y + Math.sin((k * Math.PI) / 4) * r, z + Math.cos((k * Math.PI) / 4) * r]);
    const a = ring(x0, r0);
    const b = ring(x1, r1);
    for (let k = 0; k < 8; k++) {
      const q = (k + 1) % 8;
      const m = ((k + 0.5) * Math.PI) / 4;
      const v = k * 0.15 + i * 0.37;
      side.quad(a[k], b[k], b[q], a[q], [[x0, v], [x1, v], [x1, v + 0.15], [x0, v + 0.15]], [0, Math.sin(m), Math.cos(m)]);
    }
    const end = K('timber', S.upper);
    for (const [e, x] of [[a, -1], [b, 1]] as const)
      for (const [p, q, r, t] of [[0, 1, 2, 3], [0, 3, 4, 7], [7, 4, 5, 6]] as const) end.quad(e[p], e[q], e[r], e[t], [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]], [x, 0, 0]);
  };
  const h = S.L / 2;
  for (let i = 0; i < n; i++) log(i, (i - (n - 1) / 2) * step, 0.04, -h + wob(i, 2) * 0.7, h - wob(i, 3) * 0.7);
  for (let i = 0; i < n - 3; i++) log(i + n, (i - (n - 4) / 2) * step, 0.34, -h * 0.86 + wob(i, 4) * 0.8, h * 0.8 - wob(i, 5) * 0.8);
  const T = K('timber');
  const w = S.B / 2;
  for (const f of [-0.62, 0.02, 0.62]) spar(T, [f * h, 0.52, -w * 0.8], [f * h, 0.52, w * 0.8], 0.07, 0.07, true);
  // the hut: a round mat tilt, open at both ends
  const x0 = h * 0.12;
  const x1 = Math.min(x0 + 2.3, h * 0.6);
  const hw = Math.min(0.85, w * 0.6);
  const mat = K('mat');
  const arc = (k: number): [number, number] => [Math.cos((k * Math.PI) / 6) * hw, 0.5 + Math.sin((k * Math.PI) / 6) * 1.0];
  for (let k = 0; k < 6; k++) {
    const [za, ya] = arc(k);
    const [zb, yb] = arc(k + 1);
    const m = ((k + 0.5) * Math.PI) / 6;
    for (const s of [1, -1]) mat.quad([x0, ya, za], [x1, ya, za], [x1, yb, zb], [x0, yb, zb], [[x0, k * 0.4], [x1, k * 0.4], [x1, (k + 1) * 0.4], [x0, (k + 1) * 0.4]], [0, Math.sin(m) * s, Math.cos(m) * s], s < 0 ? [0.5, 0.5, 0.5, 0.5] : undefined);
  }
  // the long steering sweep over the tail
  spar(T, [-h * 0.5, 0.95, 0.1], [-h - 1.1, 0.1, 0.35], 0.05);
  spar(T, [-h * 0.72, 0.5, 0.12], [-h * 0.72, 0.95, 0.12], 0.05);
}

/**
 * Tripod mast and tilted oblong sail (`tanja`) of the Makassar ships. The mast already drawn up to `top` is
 * the forward leg; two more stand abreast behind it. The sail is longer than it is deep, laced between a yard and a
 * boom that both slope down toward the bow; furled, it is rolled round the boom and lowered over the deckhouse.
 */
function tanjaRig(kit: Kit, K: (m: MatKey, t?: Tint) => Geo, S: ShipSpec, H: Hull, m: MastSpec, top: V3, set: boolean, still: (at: V3, fn: () => void) => void): void {
  const T = K('shipHull', POLE);
  const r = 0.07 + S.B * 0.012;
  const tl = clamp01(m.at - (Math.sin(m.rake) * m.h * 1.12) / S.L);
  // one foot stands a step ahead of the other, so that all three legs show from abeam
  const feet = [1, -1].map((s): V3 => { const t = tl + s * 0.05; return [H.x(t), H.yd(t) - 0.1, s * H.widthAt(t, H.yd(t)) * 0.82]; });
  const apex: V3 = [top[0], top[1] - 0.12, 0];
  const mixAt = (a: V3, b: V3, f: number): V3 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  for (const f of feet) spar(T, f, apex, r * 0.95, r * 0.55);
  // rungs between the two after legs: the way aloft
  for (let i = 1; i < 9; i++) spar(T, mixAt(feet[0], apex, i * 0.1), mixAt(feet[1], apex, i * 0.1), 0.028);
  const tilt = set ? 0.44 : 0.1;
  const u: V3 = [-Math.cos(tilt), Math.sin(tilt), 0]; // along the yard, aft and up
  const v: V3 = [-Math.sin(tilt), -Math.cos(tilt), 0]; // from the yard to the boom
  const len = S.L * 0.8;
  const deep = set ? m.h * 0.62 : 0.34;
  // the sail hangs on one side of the tripod, its foot swung out clear of the near leg
  const z = 0.26 + S.B * 0.02;
  const out = set ? S.B * 0.3 : 0;
  const c: V3 = set ? [apex[0] + 0.05, apex[1] - m.h * 0.1, z] : [H.x(0.5), H.yd(0.3) + 1.95, z];
  const P = (a: number, d: number, off = 0): V3 => [c[0] + u[0] * a * len + v[0] * d * deep, c[1] + u[1] * a * len + v[1] * d * deep, z + d * out + off];
  const a0 = -0.46;
  const a1 = 0.54;
  if (!set) {
    still(c, () => {
      spar(K('sail', S.sail), P(a0 + 0.03, 0.5), P(a1 - 0.03, 0.5), 0.17, 0.15, true);
      for (let i = 1; i < 8; i++) { const p = P(a0 + (i * (a1 - a0)) / 8, 0.5); box(K('sail', [0.36, 0.24, 0.15]), [p[0] - 0.035, p[1] - 0.19, p[2] - 0.19], [p[0] + 0.035, p[1] + 0.19, p[2] + 0.19], { skip: { bottom: false } }); }
    });
    spar(T, P(a0, 0.05), P(a1, 0.05), 0.06, 0.04, true);
    for (const f of [0.2, 0.62]) spar(K('timber', [0.45, 0.38, 0.33]), P(a0 + f * (a1 - a0), 0.05), [apex[0], apex[1] - 0.1, 0.1], 0.016);
    return;
  }
  spar(T, P(a0 - 0.03, 0), P(a1 + 0.03, 0), 0.075, 0.045, true);
  kit.animated({ kind: 'flutter', pivot: P(0, 0), along: v, normal: [0, 0, 1], amplitude: SAIL_LUFF, frequency: 0.3, followsWind: true }, () => {
    // strips of matting sewn side by side, every other one a shade paler, bellying between yard and boom
    const [cloth, pale, wood] = [K('sail', S.sail), K('sail', [S.sail[0] * 1.2, S.sail[1] * 1.24, S.sail[2] * 1.35]), K('sail', [0.4, 0.27, 0.17])];
    const N = Math.max(6, Math.round(len / 0.95));
    const M = 4;
    const belly = 0.1 * deep;
    const at = (i: number, j: number): V3 => P(a0 + ((a1 - a0) * i) / N, j / M, Math.sin((j / M) * Math.PI) * belly * (0.55 + 0.45 * Math.sin((i / N) * Math.PI)));
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const [p, q, w, x] = [at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j)];
      const uv = (a: number, b: number): [number, number] => [(a * len) / N, -(b * deep) / M];
      (i % 2 ? cloth : pale).quad(p, q, w, x, [uv(i, j + 1), uv(i + 1, j + 1), uv(i + 1, j), uv(i, j)], [0, 0, 1]);
    }
    spar(wood, P(a0 - 0.02, 1), P(a1 + 0.02, 1), 0.065, 0.05, true);
  });
  // sheets from the after end of the boom, a brace from the fore end
  const rope = K('timber', [0.45, 0.38, 0.33]);
  spar(rope, P(a1 - 0.04, 1), [H.x(0.05), H.ys(0.05) + 0.3, z + 0.2], 0.016);
  spar(rope, P(a0 + 0.04, 1), [H.x(0.97), H.ys(0.97) + 0.1, 0.1], 0.016);
}

/** the finished parts as meshes, with their shadows */
function assemble(kit: Kit, p: BoatProp, mats: Materials, occluderId: number, headHeight: number): THREE.Group {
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
