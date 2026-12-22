// Chart coordinates and tile helpers for the S1 sea diorama (1 navigation cell = 1/8° = 1 world unit;
// 1 fine-coast pixel = 1/120° = 1/15 unit; one 10° tile = 1200 fine pixels = 80 world units).
import type { FineTile } from '../world/fine.ts';
import type { LonLat } from '../world/grid.ts';

export const CELLS_PER_DEGREE = 8;
export const FINE_PER_UNIT = 15;
export const TILE_DEGREES = 10;
export const TILE_UNITS = CELLS_PER_DEGREE * TILE_DEGREES; // 80
export const TILES_WIDE = 36; // 360° / 10°
export const TILES_HIGH = 18; // 180° / 10°

export interface Frame {
  west: number;
  north: number;
  /** Tile side in fine pixels (1200). */
  side: number;
  /** Tile side in world units (80). */
  units: number;
  /** Global navigation-cell index of the tile's west column / north row. */
  cellX0: number;
  cellY0: number;
}

export function frameOf(tile: FineTile): Frame {
  return {
    west: tile.west,
    north: tile.north,
    side: tile.side,
    units: tile.side / FINE_PER_UNIT,
    cellX0: Math.round((tile.west + 180) * CELLS_PER_DEGREE),
    cellY0: Math.round((90 - tile.north) * CELLS_PER_DEGREE),
  };
}

export const toWorld = (f: Frame, [lon, lat]: LonLat): { x: number; z: number } => ({
  x: (lon - f.west) * CELLS_PER_DEGREE,
  z: (f.north - lat) * CELLS_PER_DEGREE,
});

export const toLonLat = (f: Frame, x: number, z: number): LonLat => [
  f.west + x / CELLS_PER_DEGREE,
  f.north - z / CELLS_PER_DEGREE,
];

/** Global continuous chart coordinates in world units (1 unit = 1/8°), origin at (-180°, +90°). */
export function globalXZ([lon, lat]: LonLat): { gx: number; gz: number } {
  const wrappedLon = ((((lon + 180) % 360) + 360) % 360) - 180;
  return {
    gx: (wrappedLon + 180) * CELLS_PER_DEGREE,
    gz: (90 - lat) * CELLS_PER_DEGREE,
  };
}

/** Tile grid indices (tx in 0..35, ty in 0..17) for a longitude/latitude pair. */
export function tileCoordsOf([lon, lat]: LonLat): { tx: number; ty: number; id: string } {
  const gx = (((lon + 180) % 360) + 360) % 360;
  const tx = Math.floor(gx / TILE_DEGREES) % TILES_WIDE;
  const ty = Math.max(0, Math.min(TILES_HIGH - 1, Math.floor((90 - lat) / TILE_DEGREES)));
  return { tx, ty, id: `${tx}-${ty}` };
}

export function parseTileId(id: string): { tx: number; ty: number } {
  const [tx, ty] = id.split('-').map(Number);
  return { tx, ty };
}

/** World position of tile (tx, ty)'s NW corner relative to floating-origin tile (centerTx, centerTy). */
export function tileOffset(tx: number, ty: number, centerTx: number, centerTy: number): { x: number; z: number } {
  const dtx = ((tx - centerTx + TILES_WIDE + TILES_WIDE / 2) % TILES_WIDE) - TILES_WIDE / 2;
  return {
    x: dtx * TILE_UNITS,
    z: (ty - centerTy) * TILE_UNITS,
  };
}

/** Position in current floating-origin world space for any LonLat. */
export function lonLatToScene(ll: LonLat, centerTx: number, centerTy: number): { x: number; z: number } {
  const { gx, gz } = globalXZ(ll);
  const half = (TILES_WIDE * TILE_UNITS) / 2;
  const originX = centerTx * TILE_UNITS;
  const dx = ((gx - originX + TILES_WIDE * TILE_UNITS + half) % (TILES_WIDE * TILE_UNITS)) - half;
  return {
    x: dx,
    z: gz - centerTy * TILE_UNITS,
  };
}

/** Deterministic integer hash -> [0, 1). */
export function hash2(x: number, y: number, seed = 0): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Smooth value noise on an integer lattice (deterministic). */
export function vnoise(x: number, y: number, seed = 0): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let fx = x - ix;
  let fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
