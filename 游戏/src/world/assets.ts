import type { ClimateRaster } from './climate.ts';
import type { Port } from './ports.ts';
import type { Grid } from './grid.ts';
import type { Area, Override, Waterways, World } from './world.ts';
import { decodeRivers, riverPositionValid } from './rivers.ts';
import type { FineReference } from './fine.ts';

export const FORMAT_VERSION = 2;

export interface Layer {
  file: string;
  encoding: 'gzip:u8' | 'gzip:u16le' | 'gzip:u16-delta-planes' | 'gzip:i8' | 'gzip:json' | 'gzip:river-graph' | 'json';
  dimensions: number[];
  grid?: Grid;
  scale?: number;
  sha256: string;
  bytes: number;
  storedBytes: number;
}

export interface Manifest {
  version: number;
  grid: Grid;
  layers: Record<string, Layer>;
  fine?: FineReference;
}

function validateGrid(grid: Grid) {
  if (!grid || !Number.isInteger(grid.width) || !Number.isInteger(grid.height) || grid.width <= 0 || grid.height <= 0
      || grid.west !== -180 || grid.north !== 90 || grid.width * grid.step !== 360 || grid.height * grid.step !== 180) {
    throw new Error('Invalid world grid');
  }
}

export function parseManifest(contents: string): Manifest {
  const manifest = JSON.parse(contents) as Manifest;
  if (manifest.version !== 1 && manifest.version !== FORMAT_VERSION) throw new Error(`Unsupported world format: ${manifest.version}`);
  validateGrid(manifest.grid);
  const fine = manifest.fine;
  if (manifest.version === FORMAT_VERSION && (!fine || fine.file !== 'fine/index.json'
      || !Number.isSafeInteger(fine.bytes) || fine.bytes <= 0 || !Number.isSafeInteger(fine.storedBytes)
      || fine.storedBytes < fine.bytes || !/^[0-9a-f]{64}$/.test(fine.sha256))) {
    throw new Error('Invalid fine coast reference');
  }
  const encodings = new Set<Layer['encoding']>([
    'json', 'gzip:json', 'gzip:u8', 'gzip:u16le', 'gzip:u16-delta-planes', 'gzip:i8', 'gzip:river-graph',
  ]);
  for (const [name, layer] of Object.entries(manifest.layers)) {
    if (!/^[a-z][a-z-]*$/.test(name) || !encodings.has(layer.encoding)
        || layer.file !== name + (layer.encoding === 'json' ? '.json' : '.bin.gz')
        || !/^[0-9a-f]{64}$/.test(layer.sha256) || !Number.isSafeInteger(layer.bytes)
        || !Number.isSafeInteger(layer.storedBytes) || layer.bytes < 0 || layer.storedBytes < 0
        || !Array.isArray(layer.dimensions) || layer.dimensions.some(n => !Number.isSafeInteger(n) || n < 0)) {
      throw new Error(`Invalid layer descriptor: ${name}`);
    }
    if (layer.grid) validateGrid(layer.grid);
  }
  return manifest;
}

function decodeU16(bytes: Uint8Array): Uint16Array {
  if (new Uint8Array(Uint16Array.of(1).buffer)[0] === 1 && bytes.byteOffset % 2 === 0) {
    return new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);
  }
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return Uint16Array.from({ length: bytes.byteLength / 2 }, (_, i) => data.getUint16(i * 2, true));
}

function decodeShore(bytes: Uint8Array): Uint16Array {
  const half = bytes.length / 2;
  const distances = new Uint16Array(half);
  let value = 0;
  for (let i = 0; i < half; i++) {
    const delta = bytes[i] | (bytes[half + i] << 8);
    value += (delta >>> 1) ^ -(delta & 1);
    distances[i] = value;
  }
  return distances;
}

function climateRaster<T extends Uint8Array | Int8Array>(
  manifest: Manifest, name: string, values: T, components?: number,
): ClimateRaster<T> {
  const { grid, scale, dimensions } = manifest.layers[name];
  if (!grid || !scale || !Number.isFinite(scale) || scale <= 0) throw new Error(`Invalid climate grid: ${name}`);
  const expected = name === 'doldrums' ? [12, grid.width] : [12, grid.height, grid.width];
  if (components) expected.push(components);
  if (dimensions.length !== expected.length || dimensions.some((value, index) => value !== expected[index])
      || values.length !== expected.reduce((product, n) => product * n, 1)) {
    throw new Error(`Invalid climate raster: ${name}`);
  }
  return { grid, scale, values };
}

export function decodeWorld(manifest: Manifest, layers: ReadonlyMap<string, Uint8Array>): World {
  const { grid } = manifest;
  const cellCount = grid.width * grid.height;
  function bytes(name: string, encoding: Layer['encoding'], length?: number): Uint8Array {
    const result = layers.get(name);
    if (!result || manifest.layers[name]?.encoding !== encoding || (length !== undefined && result.length !== length)) {
      throw new Error(`Missing or invalid world layer: ${name}`);
    }
    return result;
  }
  function json<T>(name: string, gzip = false): T {
    return JSON.parse(new TextDecoder().decode(bytes(name, gzip ? 'gzip:json' : 'json'))) as T;
  }
  function raster(name: string, size: 1 | 2, encoding: Layer['encoding'] = size === 1 ? 'gzip:u8' : 'gzip:u16le') {
    const { dimensions } = manifest.layers[name] ?? {};
    if (dimensions?.length !== 2 || dimensions[0] !== grid.height || dimensions[1] !== grid.width) {
      throw new Error(`Invalid dimensions: ${name}`);
    }
    return bytes(name, encoding, cellCount * size);
  }
  function signedClimate(name: string, components?: number) {
    const raw = bytes(name, 'gzip:i8');
    return climateRaster(manifest, name, new Int8Array(raw.buffer, raw.byteOffset, raw.length), components);
  }
  const areaNames = json<Area[]>('area-names');
  const mask = raster('mask', 1);
  const rivers = manifest.version === 1 ? undefined : decodeRivers(
    bytes('rivers', 'gzip:river-graph'), manifest.layers.rivers.scale ?? 0, manifest.layers.rivers.dimensions[0], mask,
  );
  const areasById = new Map(areaNames.map(area => [area.id, area]));
  const ports = json<Port[]>('ports');
  const portsById = new Map<string, Port>();
  const portsByArea = new Map<string, Port[]>();
  for (const port of ports) {
    const area = areasById.get(port.areaId);
    if (!area || portsById.has(port.id) || (port.riverEntry && (!rivers || !riverPositionValid(rivers, port.riverEntry)))) {
      throw new Error(`Invalid port registration: ${port.id}`);
    }
    portsById.set(port.id, port);
    for (const id of area.path) {
      const members = portsByArea.get(id) ?? [];
      members.push(port);
      portsByArea.set(id, members);
    }
  }
  return {
    grid,
    mask,
    overrides: json<Override[]>('overrides'),
    relief: raster('relief', 1),
    shore: decodeShore(raster('shore', 2, 'gzip:u16-delta-planes')),
    areas: decodeU16(raster('areas', 2)),
    areaNames,
    waterways: json<Waterways>('waterways', true),
    rivers,
    ice: climateRaster(manifest, 'ice', bytes('ice', 'gzip:u8')),
    wind: signedClimate('wind', 2),
    currents: signedClimate('currents', 2),
    doldrums: signedClimate('doldrums'),
    ports, portsById, portsByArea,
  };
}
