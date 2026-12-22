import { wrap, type Grid, type LonLat } from './grid.ts';

export interface WorldDate {
  readonly month: number;
  readonly day: number;
}

export interface ClimateRaster<T extends ArrayLike<number>> {
  readonly grid: Grid;
  readonly values: T;
  readonly scale: number;
}

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;
const MONTH_STARTS = MONTH_DAYS.map((_, month) => MONTH_DAYS.slice(0, month).reduce<number>((a, b) => a + b, 0));
const MONTH_CENTERS = MONTH_STARTS.map((start, month) => start + MONTH_DAYS[month] / 2);
const DAYS_PER_YEAR = 365;

export function bracketDate({ month, day }: WorldDate): readonly [earlier: number, later: number, fraction: number] {
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isFinite(day) || day < 1 || day >= MONTH_DAYS[month - 1] + 1) {
    throw new RangeError(`Invalid world date: ${month}/${day}`);
  }
  const current = month - 1;
  const position = MONTH_STARTS[current] + day - 0.5;
  const earlier = position < MONTH_CENTERS[current] ? wrap(current - 1, 12) : current;
  const later = (earlier + 1) % 12;
  const interval = wrap(MONTH_CENTERS[later] - MONTH_CENTERS[earlier], DAYS_PER_YEAR);
  return [earlier, later, wrap(position - MONTH_CENTERS[earlier], DAYS_PER_YEAR) / interval];
}

export function spatialBracket(grid: Grid, [lon, lat]: LonLat) {
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw new RangeError(`Outside climate grid: ${lon}, ${lat}`);
  }
  const x = wrap(lon - grid.west, 360) / grid.step - 0.5;
  const y = Math.max(0, Math.min(grid.height - 1, (grid.north - lat) / grid.step - 0.5));
  const left = Math.floor(x);
  const top = Math.floor(y);
  return {
    x0: wrap(left, grid.width), x1: wrap(left + 1, grid.width), fx: x - left,
    y0: top, y1: Math.min(grid.height - 1, top + 1), fy: y - top,
  };
}

export function interpolate(a: number, b: number, fraction: number): number {
  return a + (b - a) * fraction;
}

export function sampleScalar(raster: ClimateRaster<ArrayLike<number>>, location: LonLat, date: WorldDate): number {
  const { x0, x1, y0, y1, fx, fy } = spatialBracket(raster.grid, location);
  const [a, b, ft] = bracketDate(date);
  const { width, height } = raster.grid;
  const sample = (month: number) => {
    const top = (month * height + y0) * width;
    const bottom = (month * height + y1) * width;
    return interpolate(
      interpolate(raster.values[top + x0], raster.values[top + x1], fx),
      interpolate(raster.values[bottom + x0], raster.values[bottom + x1], fx),
      fy,
    );
  };
  return interpolate(sample(a), sample(b), ft) * raster.scale;
}
