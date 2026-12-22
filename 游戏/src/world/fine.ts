import { DEGREES, wrapLongitude, type LonLat } from './grid.ts';

export interface FineReference {
  readonly file: 'fine/index.json';
  readonly sha256: string;
  readonly bytes: number;
  readonly storedBytes: number;
}

export interface FineTileDescriptor {
  readonly fill: 'land' | 'water' | 'mixed';
  readonly file?: string;
  readonly sha256?: string;
  readonly bytes?: number;
  readonly storedBytes?: number;
}

export interface FineIndex {
  readonly version: 1;
  readonly tileDegrees: number;
  readonly side: number;
  readonly subdivisions: number;
  readonly encoding: string;
  readonly metrics: Readonly<Record<string, number>>;
  readonly tiles: Readonly<Record<string, FineTileDescriptor>>;
}

export interface FineTile {
  readonly id: string;
  readonly west: number;
  readonly north: number;
  readonly step: number;
  readonly side: number;
  readonly fill: FineTileDescriptor['fill'];
  readonly land: Uint8Array;
  readonly riverReaches: Uint32Array;
}

export function parseFineIndex(contents: string): FineIndex {
  const index = JSON.parse(contents) as FineIndex;
  if (index.version !== 1 || index.tileDegrees !== 10 || index.side !== 1200 || index.subdivisions !== 15
      || index.encoding !== 'gzip:bitpack-lsb-first+u32le-delta') throw new Error('Invalid fine coast index');
  if (Object.keys(index.tiles).length !== 36 * 18) throw new Error('Incomplete fine coast index');
  for (let row = 0; row < 18; row++) {
    for (let column = 0; column < 36; column++) {
      const id = `${column}-${row}`;
      const descriptor = index.tiles[id];
      if (!descriptor || !['land', 'mixed', 'water'].includes(descriptor.fill)) throw new Error(`Invalid tile: ${id}`);
      if (descriptor.file === undefined) {
        if (descriptor.fill === 'mixed') throw new Error(`Missing coast mask: ${id}`);
        continue;
      }
      if (descriptor.file !== `${id}.bin.gz` || !Number.isSafeInteger(descriptor.bytes) || descriptor.bytes! < 9
          || !Number.isSafeInteger(descriptor.storedBytes) || descriptor.storedBytes! <= 0
          || !descriptor.sha256 || !/^[0-9a-f]{64}$/.test(descriptor.sha256)) throw new Error(`Invalid coast asset: ${id}`);
    }
  }
  return index;
}

export function fineTileId(index: FineIndex, [lon, lat]: LonLat): string {
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lat) > 90) {
    throw new RangeError(`Outside fine coast grid: ${lon}, ${lat}`);
  }
  const column = Math.floor((wrapLongitude(lon) + 180) / index.tileDegrees);
  const row = Math.min(180 / index.tileDegrees - 1, Math.floor((90 - lat) / index.tileDegrees));
  return `${column}-${row}`;
}

export function decodeFineTile(index: FineIndex, id: string, bytes?: Uint8Array): FineTile {
  const descriptor = index.tiles[id];
  if (!descriptor) throw new RangeError(`Unknown fine coast tile: ${id}`);
  const [column, row] = id.split('-').map(Number);
  const { fill } = descriptor;
  const { tileDegrees, side } = index;
  const geometry = { id, west: -180 + column * tileDegrees, north: 90 - row * tileDegrees, step: tileDegrees / side, side, fill };
  if (!descriptor.file) return { ...geometry, land: new Uint8Array(0), riverReaches: new Uint32Array(0) };
  const expectedFill = fill === 'water' ? 0 : fill === 'land' ? 1 : 2;
  const packed = fill === 'mixed' ? Math.ceil(side * side / 8) : 0;
  if (!bytes || bytes.byteLength !== descriptor.bytes || bytes.byteLength < 9 + packed) {
    throw new Error(`Unexpected fine coast length: ${id}`);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0) !== 0x46433031 || view.getUint8(4) !== expectedFill) throw new Error(`Invalid fine coast header: ${id}`);
  const count = view.getUint32(5, true);
  if (9 + packed + count * 4 !== bytes.length) throw new Error(`Invalid fine coast river directory: ${id}`);
  const riverReaches = new Uint32Array(count);
  let last = 0;
  for (let i = 0; i < count; i++) {
    const delta = view.getUint32(9 + packed + i * 4, true);
    if ((i && !delta) || last + delta > 0xffffffff) throw new Error(`Invalid fine coast river reference: ${id}`);
    last += delta;
    riverReaches[i] = last;
  }
  return { ...geometry, land: new Uint8Array(bytes.buffer, bytes.byteOffset + 9, packed), riverReaches };
}

function pixel(tile: FineTile, [lon, lat]: LonLat): readonly [number, number] | null {
  const x = Math.floor((wrapLongitude(lon) - tile.west) / tile.step);
  const y = Math.min(tile.north - tile.side * tile.step === -90 ? tile.side - 1 : Infinity, Math.floor((tile.north - lat) / tile.step));
  return x >= 0 && x < tile.side && y >= 0 && y < tile.side ? [x, y] : null;
}

function isLand(tile: FineTile, x: number, y: number): boolean {
  if (tile.fill !== 'mixed') return tile.fill === 'land';
  const i = y * tile.side + x;
  return ((tile.land[i >> 3] >> (i & 7)) & 1) === 1;
}

export function fineLandAt(tile: FineTile, point: LonLat): boolean | null {
  const address = pixel(tile, point);
  return address ? isLand(tile, ...address) : null;
}

/** Move a position in a sea navigation cell to water in the same coarse cell. */
export function fineWaterPosition(index: FineIndex, tile: FineTile, point: LonLat): LonLat | null {
  const current = pixel(tile, point);
  if (!current) return null;
  if (!isLand(tile, ...current)) return point;
  const { step } = tile;
  const x0 = current[0] - current[0] % index.subdivisions;
  const y0 = current[1] - current[1] % index.subdivisions;
  const longitudeScale = Math.cos(point[1] * DEGREES);
  let nearest = Infinity;
  let result: LonLat | null = null;
  for (let y = y0; y < y0 + index.subdivisions; y++) {
    for (let x = x0; x < x0 + index.subdivisions; x++) {
      if (isLand(tile, x, y)) continue;
      const candidate: LonLat = [tile.west + (x + 0.5) * step, tile.north - (y + 0.5) * step];
      const d = ((candidate[0] - wrapLongitude(point[0])) * longitudeScale) ** 2 + (candidate[1] - point[1]) ** 2;
      if (d < nearest) {
        nearest = d;
        result = candidate;
      }
    }
  }
  return result;
}
