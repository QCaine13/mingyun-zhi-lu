// Where the ship may be: the navigation grid is the only rule (proposal §3.4). The ship's centre may only
// be in a sea cell of the main ocean (mask SEA) without sea ice on the date. Every position change at sea
// goes through `gateMove` / `segmentPassable`, which is what makes "never inside land" hold.
import { cellCenter, cellIndex, hasSeaIceAt, SEA, toCell, wrapLongitude, type Cell, type LonLat, type World, type WorldDate } from '../world/index.ts';
import { SAIL_CONFIG } from './config.ts';

const RAD = Math.PI / 180;

export function clampLat(world: World, lat: number): number {
  const { north, step, height } = world.grid;
  return Math.max(north - height * step + 1e-9, Math.min(north - 1e-9, lat));
}

export function cellOf(world: World, at: LonLat): Cell {
  return toCell(world.grid, [at[0], clampLat(world, at[1])]);
}

export function cellPassable(world: World, cell: Cell, date: WorldDate | null): boolean {
  if (world.mask[cellIndex(world.grid, cell)] !== SEA) return false;
  return !date || !hasSeaIceAt(world, cellCenter(world.grid, cell), date);
}

export function passableAt(world: World, at: LonLat, date: WorldDate | null): boolean {
  return cellPassable(world, cellOf(world, at), date);
}

/**
 * Can the ship's centre go straight from a to b (b at most one cell away on each axis)? The end cell must be
 * open; when the move changes both column and row, the side cell it actually crosses must be open too
 * (an exact corner needs both sides), so the ship never cuts a land corner.
 */
export function stepPassable(world: World, a: LonLat, b: LonLat, date: WorldDate | null): boolean {
  const cb = cellOf(world, b);
  if (!cellPassable(world, cb, date)) return false;
  const { west, north, step } = world.grid;
  const ax = ((((a[0] - west) % 360) + 360) % 360) / step;
  const ay = (north - a[1]) / step;
  const bx = ax + wrapLongitude(b[0] - a[0]) / step;
  const by = (north - clampLat(world, b[1])) / step;
  const cax = Math.floor(ax);
  const cay = Math.floor(ay);
  const cbx = Math.floor(bx);
  const cby = Math.floor(by);
  if (cax === cbx || cay === cby) return true;
  const tX = ((cbx > cax ? cax + 1 : cax) - ax) / (bx - ax);
  const tY = ((cby > cay ? cay + 1 : cay) - ay) / (by - ay);
  const width = world.grid.width;
  const sideX: Cell = [((cbx % width) + width) % width, cay];
  const sideY: Cell = [((cax % width) + width) % width, cby];
  if (tX < tY) return cellPassable(world, sideX, date);
  if (tY < tX) return cellPassable(world, sideY, date);
  return cellPassable(world, sideX, date) && cellPassable(world, sideY, date);
}

/** Straight line of any length, checked in sub-steps of at most a quarter cell. */
export function segmentPassable(world: World, a: LonLat, b: LonLat, date: WorldDate | null): boolean {
  const { step } = world.grid;
  const dLon = wrapLongitude(b[0] - a[0]);
  const dLat = b[1] - a[1];
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dLon), Math.abs(dLat)) / (step / 4)));
  let prev: LonLat = a;
  for (let i = 1; i <= n; i++) {
    const p: LonLat = [wrapLongitude(a[0] + (dLon * i) / n), a[1] + (dLat * i) / n];
    if (!stepPassable(world, prev, p, date)) return false;
    prev = p;
  }
  return true;
}

/** Offset a position by nautical miles east and north (flat local approximation, fine below one cell). */
export function offsetNm(world: World, at: LonLat, eastNm: number, northNm: number): LonLat {
  const cos = Math.max(0.01, Math.cos(at[1] * RAD));
  return [wrapLongitude(at[0] + eastNm / (60 * cos)), clampLat(world, at[1] + northNm / 60)];
}

/** Local flat distance and bearing (degrees clockwise from north) from a to b. */
export function bearingNm(a: LonLat, b: LonLat): { nm: number; bearing: number } {
  const cos = Math.cos(((a[1] + b[1]) / 2) * RAD);
  const east = wrapLongitude(b[0] - a[0]) * 60 * cos;
  const north = (b[1] - a[1]) * 60;
  return { nm: Math.hypot(east, north), bearing: ((Math.atan2(east, north) / RAD) % 360 + 360) % 360 };
}

export type MoveResult = 'free' | 'slide' | 'blocked';

export interface GatedMove {
  to: LonLat;
  result: MoveResult;
  movedNm: number;
}

/**
 * Move the ship's centre by (east, north) nautical miles. Free if the straight step is open; otherwise
 * the east-west half alone, then the north-south half alone, each shortened by slideFactor (sliding along
 * the coast); if neither is open the ship stops and backs off bounceNm when the water behind allows.
 */
export function gateMove(world: World, from: LonLat, eastNm: number, northNm: number, date: WorldDate | null): GatedMove {
  if (eastNm === 0 && northNm === 0) return { to: from, result: 'free', movedNm: 0 };
  const full = offsetNm(world, from, eastNm, northNm);
  if (stepPassable(world, from, full, date)) return { to: full, result: 'free', movedNm: Math.hypot(eastNm, northNm) };
  const k = SAIL_CONFIG.slideFactor;
  const lonOnly = offsetNm(world, from, eastNm * k, 0);
  if (eastNm !== 0 && stepPassable(world, from, lonOnly, date)) return { to: lonOnly, result: 'slide', movedNm: Math.abs(eastNm * k) };
  const latOnly = offsetNm(world, from, 0, northNm * k);
  if (northNm !== 0 && stepPassable(world, from, latOnly, date)) return { to: latOnly, result: 'slide', movedNm: Math.abs(northNm * k) };
  const len = Math.hypot(eastNm, northNm);
  const b = SAIL_CONFIG.bounceNm;
  const back = offsetNm(world, from, (-eastNm / len) * b, (-northNm / len) * b);
  if (stepPassable(world, from, back, date)) return { to: back, result: 'blocked', movedNm: b };
  return { to: from, result: 'blocked', movedNm: 0 };
}
