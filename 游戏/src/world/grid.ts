export type LonLat = readonly [lon: number, lat: number];
export type Cell = readonly [x: number, y: number];

export interface Grid {
  readonly width: number;
  readonly height: number;
  readonly west: number;
  readonly north: number;
  readonly step: number;
}

export const EARTH_RADIUS_NM = 3440.065;
export const DEGREES = Math.PI / 180;

export function wrap(value: number, period: number): number {
  return ((value % period) + period) % period;
}

export function wrapLongitude(lon: number): number {
  return wrap(lon + 180, 360) - 180;
}

/** Cell centers run north to south. The two polar edges belong to their last valid row. */
export function toCell(grid: Grid, [lon, lat]: LonLat): Cell {
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || lat > grid.north || lat < grid.north - grid.height * grid.step) {
    throw new RangeError(`Outside world: ${lon}, ${lat}`);
  }
  return [
    Math.floor(wrap(lon - grid.west, 360) / grid.step),
    Math.min(grid.height - 1, Math.floor((grid.north - lat) / grid.step)),
  ];
}

export function cellCenter(grid: Grid, [x, y]: Cell): LonLat {
  return [wrapLongitude(grid.west + (x + 0.5) * grid.step), grid.north - (y + 0.5) * grid.step];
}

export function cellIndex(grid: Grid, [x, y]: Cell): number {
  return y * grid.width + wrap(x, grid.width);
}

export function cellFromIndex(grid: Grid, index: number): Cell {
  return [index % grid.width, Math.floor(index / grid.width)];
}

export function distanceNm([aLon, aLat]: LonLat, [bLon, bLat]: LonLat): number {
  const dLat = (bLat - aLat) * DEGREES / 2;
  const dLon = wrapLongitude(bLon - aLon) * DEGREES / 2;
  const square = Math.sin(dLat) ** 2 + Math.cos(aLat * DEGREES) * Math.cos(bLat * DEGREES) * Math.sin(dLon) ** 2;
  return 2 * EARTH_RADIUS_NM * Math.asin(Math.sqrt(Math.min(1, square)));
}
