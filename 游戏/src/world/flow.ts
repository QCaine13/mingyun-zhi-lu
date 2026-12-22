import { bracketDate, interpolate, spatialBracket, type ClimateRaster, type WorldDate } from './climate.ts';
import { DEGREES, wrap, type LonLat } from './grid.ts';
import { surfaceAt, type World } from './world.ts';

export const MISSING_CLIMATE_SAMPLE = -128;
export const WIND_FORCE = [
  { id: 0, label: '无风', min: 0 },
  { id: 1, label: '软风', min: 0.3 },
  { id: 2, label: '轻风', min: 1.6 },
  { id: 3, label: '微风', min: 3.4 },
  { id: 4, label: '和风', min: 5.5 },
  { id: 5, label: '清风', min: 8.0 },
  { id: 6, label: '强风', min: 10.8 },
  { id: 7, label: '疾风', min: 13.9 },
  { id: 8, label: '大风', min: 17.2 },
  { id: 9, label: '烈风', min: 20.8 },
  { id: 10, label: '狂风', min: 24.5 },
  { id: 11, label: '暴风', min: 28.5 },
  { id: 12, label: '飓风', min: 32.7 },
] as const;
export const CURRENT_SPEED = [
  { id: 'slack', label: '近静流', min: 0 },
  { id: 'weak', label: '弱流', min: 0.04 },
  { id: 'moderate', label: '中流', min: 0.15 },
  { id: 'strong', label: '强流', min: 0.35 },
  { id: 'swift', label: '急流', min: 0.7 },
] as const;
export type WindForce = (typeof WIND_FORCE)[number]['id'];
export type CurrentSpeed = (typeof CURRENT_SPEED)[number]['id'];
type Components = readonly [east: number, north: number];

export interface Flow {
  /** East and north components and magnitude in metres per second. */
  east: number;
  north: number;
  speed: number;
  /** Degrees clockwise from geographic north, in the direction of motion. */
  towardDegrees: number | null;
}

export interface Wind extends Flow {
  fromDegrees: number | null;
  force: WindForce;
}

export interface Current extends Flow {
  level: CurrentSpeed;
}

export function sampleVector(raster: ClimateRaster<Int8Array>, location: LonLat, date: WorldDate): Components | null {
  const { x0, x1, y0, y1, fx, fy } = spatialBracket(raster.grid, location);
  const [a, b, ft] = bracketDate(date);
  const { width, height } = raster.grid;
  const positions = [y0 * width + x0, y0 * width + x1, y1 * width + x0, y1 * width + x1];
  const weights = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];

  function monthValue(month: number): Components | null {
    let weight = 0;
    let east = 0;
    let north = 0;
    for (let i = 0; i < positions.length; i++) {
      const index = 2 * (month * width * height + positions[i]);
      const u = raster.values[index];
      const v = raster.values[index + 1];
      if (u === MISSING_CLIMATE_SAMPLE || v === MISSING_CLIMATE_SAMPLE) continue;
      weight += weights[i];
      east += u * weights[i];
      north += v * weights[i];
    }
    return weight > 0 ? [east / weight * raster.scale, north / weight * raster.scale] : null;
  }

  const earlier = monthValue(a);
  if (ft === 0) return earlier;
  const later = monthValue(b);
  if (!earlier || !later) return earlier ?? later;
  return [interpolate(earlier[0], later[0], ft), interpolate(earlier[1], later[1], ft)];
}

function measuredFlow([east, north]: Components): Flow {
  const speed = Math.hypot(east, north);
  const towardDegrees = speed > 0 ? wrap(Math.atan2(east, north) / DEGREES, 360) : null;
  return { east, north, speed, towardDegrees };
}

function speedLevel<T extends { readonly min: number }>(registry: readonly T[], speed: number): T {
  for (let i = registry.length - 1; i > 0; i--) if (speed >= registry[i].min) return registry[i];
  return registry[0];
}

export function windAt(world: World, location: LonLat, date: WorldDate): Wind {
  const components = sampleVector(world.wind, location, date);
  if (!components) throw new Error('Missing wind data at location');
  const flow = measuredFlow(components);
  return {
    ...flow,
    fromDegrees: flow.towardDegrees === null ? null : wrap(flow.towardDegrees + 180, 360),
    force: speedLevel(WIND_FORCE, flow.speed).id,
  };
}

export function currentAt(world: World, location: LonLat, date: WorldDate): Current | null {
  if (surfaceAt(world, location) !== 'sea') return null;
  const components = sampleVector(world.currents, location, date);
  if (!components) return null;
  const flow = measuredFlow(components);
  return { ...flow, level: speedLevel(CURRENT_SPEED, flow.speed).id };
}

/** Latitude of the derived weak-wind core in this longitude column, if observed over the sea. */
export function doldrumsAt(world: World, lon: number, date: WorldDate): number | null {
  const { grid, scale, values } = world.doldrums;
  const { x0, x1, fx } = spatialBracket(grid, [lon, 0]);
  const [a, b, ft] = bracketDate(date);
  const between = (first: number, second: number, fraction: number) => {
    if (fraction === 0) return first;
    if (first === MISSING_CLIMATE_SAMPLE) return second;
    if (second === MISSING_CLIMATE_SAMPLE) return first;
    return interpolate(first, second, fraction);
  };
  const month = (index: number) => between(values[index * grid.width + x0], values[index * grid.width + x1], fx);
  const latitude = between(month(a), month(b), ft);
  return latitude === MISSING_CLIMATE_SAMPLE ? null : latitude * scale;
}
