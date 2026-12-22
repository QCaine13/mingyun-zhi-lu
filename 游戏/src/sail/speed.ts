// Wind as the ship feels it, and boat speed from the points-of-sail table (proposal §3.4).
//   boat speed (kn) = top speed × points-of-sail factor × wind-force factor × sail factor × crew factor
// then the current (× currentFactor) is added as a vector. Every number comes from config.ts.
import { currentAt, doldrumsAt, windAt, WIND_FORCE, type LonLat, type World } from '../world/index.ts';
import { absoluteDay, worldDate, type Clock } from './calendar.ts';
import { POINTS_OF_SAIL, SAIL_CONFIG, sailFactor, shipKind, WIND_FORCE_FACTOR, type PointOfSail, type SailSetting, type ShipKind } from './config.ts';
import { swingNoise } from './variation.ts';

export interface ShipWind {
  /** Direction the wind blows FROM, degrees clockwise from north, after the daily swing. */
  fromDeg: number;
  /** Beaufort force used for speed: data force, floored at sea, then swung. */
  force: number;
  label: string;
  /** What the world data says before the game rules. */
  data: { fromDeg: number | null; force: number; speedMs: number };
  floorApplied: boolean;
  swing: { directionDeg: number; force: number };
}

export function wrap360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** Signed smallest difference b − a in (−180, 180]. */
export function angleDiff(a: number, b: number): number {
  const d = wrap360(b - a);
  return d > 180 ? d - 360 : d;
}

/** The wind the ship sails by at a position and time (seeded, deterministic). */
export function shipWind(world: World, seed: number, at: LonLat, clock: Clock): ShipWind {
  const date = worldDate(clock);
  const w = windAt(world, at, date);
  const cfg = SAIL_CONFIG.wind;
  const core = doldrumsAt(world, at[0], date);
  const exempt = core !== null && Math.abs(at[1] - core) <= cfg.doldrumsExemptDeg;
  const floored = exempt ? w.force : Math.max(w.force, cfg.forceFloor);
  const day = absoluteDay(clock) + (clock.minute % 1440) / 1440;
  const dirSwing = swingNoise(seed, 0, at, day, cfg.swingLatticeDeg) * cfg.swingDirectionDeg;
  const forceSwing = Math.round(swingNoise(seed, 1, at, day, cfg.swingLatticeDeg) * cfg.swingForce);
  const force = Math.max(0, Math.min(12, floored + forceSwing));
  return {
    fromDeg: wrap360((w.fromDegrees ?? 0) + dirSwing),
    force,
    label: WIND_FORCE[force].label,
    data: { fromDeg: w.fromDegrees, force: w.force, speedMs: w.speed },
    floorApplied: floored !== w.force,
    swing: { directionDeg: dirSwing, force: forceSwing },
  };
}

/** Current drift in knots (east, north), already scaled by currentFactor. Zero off the sea. */
export function currentDriftKn(world: World, at: LonLat, clock: Clock): { east: number; north: number } {
  const c = currentAt(world, at, worldDate(clock));
  if (!c) return { east: 0, north: 0 };
  const k = SAIL_CONFIG.currentFactor * SAIL_CONFIG.knotsPerMetrePerSecond;
  return { east: c.east * k, north: c.north * k };
}

export function pointOfSail(relativeDeg: number): (typeof POINTS_OF_SAIL)[number] {
  const a = Math.abs(relativeDeg);
  for (const band of POINTS_OF_SAIL) if (a >= band.from && a < band.to) return band;
  return POINTS_OF_SAIL[POINTS_OF_SAIL.length - 1];
}

export interface SpeedBreakdown {
  kn: number;
  topSpeedKn: number;
  /** Angle between the bow and the wind's from-direction, 0..180. */
  relativeWindDeg: number;
  pointOfSail: PointOfSail;
  angleFactor: number;
  forceFactor: number;
  sailFactor: number;
  crewFactor: number;
}

/** Boat speed through the water. One row of the README's worked example per call. */
export function boatSpeed(kind: ShipKind, headingDeg: number, windFromDeg: number, force: number, sail: SailSetting, crewFactor: number): SpeedBreakdown {
  const ship = shipKind(kind);
  const rel = Math.abs(angleDiff(headingDeg, windFromDeg));
  const band = pointOfSail(rel);
  const angleFactor = band[ship.rig];
  const forceFactor = WIND_FORCE_FACTOR[Math.max(0, Math.min(12, Math.round(force)))];
  const s = sailFactor(sail);
  return {
    kn: ship.topSpeedKn * angleFactor * forceFactor * s * crewFactor,
    topSpeedKn: ship.topSpeedKn, relativeWindDeg: rel, pointOfSail: band.id,
    angleFactor, forceFactor, sailFactor: s, crewFactor,
  };
}
