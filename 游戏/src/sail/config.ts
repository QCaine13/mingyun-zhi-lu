// The one table of sailing numbers (design: docs/6-design/sailing.md §3.1, §3.4, §3.5, §3.7, §3.8).
// Every value the owner may still change lives here; the logic modules read them and hard-code none.
// Values marked "reversible default" are the proposal's recommended answers, taken while the owner is away.

/** Rig types. A lateen rig works to windward; a square rig runs well and points poorly. */
export const RIGS = [
  { id: 'lateen', label: '三角帆' },
  { id: 'square', label: '横帆' },
] as const;
export type Rig = (typeof RIGS)[number]['id'];

/**
 * Points of sail: the fraction of top speed by the angle between the bow and the direction the wind
 * comes FROM (0 = head to wind, 180 = dead downwind). A band covers [from, to); the last band includes 180.
 * Proposal §3.4 table, unchanged.
 */
export const POINTS_OF_SAIL = [
  { id: 'in-irons', label: '顶风', from: 0, to: 40, lateen: 0, square: 0 },
  { id: 'close-hauled', label: '抢风', from: 40, to: 60, lateen: 0.45, square: 0 },
  { id: 'close-reach', label: '近横风', from: 60, to: 80, lateen: 0.65, square: 0.35 },
  { id: 'beam-reach', label: '横风', from: 80, to: 100, lateen: 0.9, square: 0.75 },
  { id: 'broad-reach', label: '斜顺风', from: 100, to: 140, lateen: 1.0, square: 1.0 },
  { id: 'running', label: '正顺风', from: 140, to: 180, lateen: 0.8, square: 0.95 },
] as const;
export type PointOfSail = (typeof POINTS_OF_SAIL)[number]['id'];

/**
 * Fraction of top speed by Beaufort force 0..12 (index = force). Proposal §3.4: 0.1 0.35 0.6 0.8 1.0(4–5)
 * 0.95 0.85 and "0.7 or less" from 8 up; the values above 8 are placeholders until a storm system exists.
 */
export const WIND_FORCE_FACTOR = [0.1, 0.35, 0.6, 0.8, 1.0, 1.0, 0.95, 0.85, 0.7, 0.6, 0.5, 0.4, 0.3] as const;

/** Sail settings. The half-sail factor is not in the proposal: 0.6 is a reversible default. */
export const SAIL_SETTINGS = [
  { id: 'furled', label: '收帆', factor: 0 },
  { id: 'half', label: '半帆', factor: 0.6 },
  { id: 'full', label: '满帆', factor: 1 },
] as const;
export type SailSetting = (typeof SAIL_SETTINGS)[number]['id'];

/**
 * Ship kinds. `draft` is the river navigation grade the hull needs (RIVER_GRADES in src/world/rivers.ts:
 * 1 small craft, 2 medium sailing ship, 3 large ship). `crewFactor` is the crew column of the speed
 * formula: 1 until a crew system exists (proposal §5 "船员").
 */
export const SHIP_KINDS = [
  { id: 'caravel', label: '卡拉维尔', rig: 'lateen', topSpeedKn: 6, draft: 2, crewFactor: 1 },
  { id: 'carrack', label: '卡拉克', rig: 'square', topSpeedKn: 5, draft: 3, crewFactor: 1 },
] as const;
export type ShipKind = (typeof SHIP_KINDS)[number]['id'];

export const SAIL_CONFIG = {
  // §3.1 scale and time (reversible defaults: one navigation cell = one world unit, a day at sea = 12 s)
  unitsPerCell: 1,
  realSecondsPerDay: 12,
  /** Fixed internal tick in game minutes. Must divide 1440. Results depend on it, not on frame rate. */
  tickMinutes: 15,
  /** Speed multipliers the screen may pass as `timeScale` (0 = paused). */
  timeScales: [0, 1, 2, 4],

  // Ship (reversible default: an Iberian caravel)
  ship: 'caravel' as ShipKind,
  /** Helm at ±1 turns the bow this many degrees per game hour (1 game hour = 0.5 real s at 12 s/day). */
  turnRateDegPerHour: 90,

  // §3.4 wind (reversible default: floor of force 3 at sea, then a seeded daily swing)
  wind: {
    /** At sea the force used for speed is at least this... */
    forceFloor: 3,
    /** ...except within this many degrees of latitude of the doldrums core (doldrumsAt). */
    doldrumsExemptDeg: 2,
    /** Daily swing, applied AFTER the floor (proposal order): direction ±deg and force ±levels. */
    swingDirectionDeg: 20,
    swingForce: 1,
    /** Swing noise lattice spacing in degrees; values are interpolated in space and from day to day. */
    swingLatticeDeg: 5,
  },

  // §3.4 currents (reversible default: 0.3× until the Gibraltar current direction is verified)
  currentFactor: 0.3,
  knotsPerMetrePerSecond: 1.943844,

  // §3.4 collision
  /** A blocked move keeps the free half at this fraction of its length (sliding along the coast). */
  slideFactor: 0.5,
  /** When both halves are blocked the ship backs off this far (nautical miles) if the water allows. */
  bounceNm: 0.1,
  /** A tick that moves less than this fraction of the intended distance because of land counts as aground. */
  agroundFraction: 0.1,

  // River legs (§3.4 "沿河道中心线前进"); the pilot tows at a fixed speed, wind is ignored.
  riverPilotKn: 2,

  // §3.7 discovery (reversible default: only ~60 nm around Lisbon known at the start)
  discovery: {
    /** Every cell within this many cells (Euclidean, in cell units) of the ship is seen. */
    radiusCells: 2,
    /** Land cells are seen this much further by elevation: plain, hills, mountains, high mountains, alpine. */
    elevationBonusCells: [0, 1, 2, 3, 4],
    /** Known at the start of a new game. */
    start: [{ port: 'lisbon', radiusNm: 60 }],
  },

  // §3.6 port zones, in cells (Chebyshev). Entry: around the registry's entry cell (1 = the 3×3 ring,
  // ≈ 7.5 nm: "驶入××？"). Approach: around the approach cell AND the entry cell (3 ≈ 22.5 nm, the world
  // layer's APPROACH_SHORE_NM: the landmark and name appear).
  ports: {
    entryRadiusCells: 1,
    approachRadiusCells: 3,
  },

  // §3.8 autopilot
  autopilot: {
    /** Route cost multiplier for an undiscovered cell. The router rejects non-finite costs. */
    unknownCostFactor: 50,
    /** Undiscovered water further than this many cells from any discovered cell is closed to routing. */
    unknownMarginCells: 2,
    /** Look ahead along the route this many cells for a target in clear line of sight. */
    lookaheadCells: 6,
    /** Candidate headings are tried every this many degrees. */
    headingStepDeg: 5,
    /** A candidate heading must have open water this far ahead (nm). */
    landLookaheadNm: 3,
    /** When beating, tack after drifting this many cells off the line to the target. */
    tackCorridorCells: 1,
    /** Once on a tack, hold it at least this long (game minutes) unless the coast closes it. */
    tackHoldMinutes: 120,
    /** Replan when this many cells away from the planned route... */
    replanOffRouteCells: 3,
    /** ...or after this many game hours without getting closer to the destination. */
    stallHours: 12,
    /** Never replan more often than this (game minutes): routing may cost up to ~0.3 s on a global search. */
    replanMinMinutes: 60,
  },

  // §3.5 calendar (proposal §6 q10: 15 March 1550, morning)
  start: { year: 1550, month: 3, day: 15, hour: 6 },
  /** Sun elevation (degrees) bounding twilight: below -this is night, above +this is full day. */
  twilightDeg: 6,

  /** The voyage log keeps at most this many entries (oldest dropped). */
  logLimit: 200,
} as const;

export type SailConfig = typeof SAIL_CONFIG;

export function shipKind(id: ShipKind) {
  const kind = SHIP_KINDS.find((k) => k.id === id);
  if (!kind) throw new RangeError(`Unknown ship kind: ${id}`);
  return kind;
}

export function sailFactor(id: SailSetting): number {
  const s = SAIL_SETTINGS.find((x) => x.id === id);
  if (!s) throw new RangeError(`Unknown sail setting: ${id}`);
  return s.factor;
}
