import { sampleScalar, type ClimateRaster, type WorldDate } from './climate.ts';
import type { Port } from './ports.ts';
import { cellIndex, toCell, type Grid, type LonLat } from './grid.ts';
import type { RiverNetwork } from './rivers.ts';

export const SURFACES = [
  { id: 'land', label: '陆地' },
  { id: 'sea', label: '海' },
  { id: 'lake', label: '湖泊' },
] as const;
export const DEPTHS = [
  { id: 'shoal', label: '浅滩' },
  { id: 'shelf', label: '陆架' },
  { id: 'slope', label: '陆坡' },
  { id: 'deep-water', label: '深水' },
  { id: 'abyss', label: '深海' },
] as const;
export const ELEVATIONS = [
  { id: 'plain', label: '平原' },
  { id: 'hills', label: '丘陵' },
  { id: 'mountains', label: '山地' },
  { id: 'high-mountains', label: '高山' },
  { id: 'alpine', label: '极高山' },
] as const;
export const AREA_KINDS = [
  { id: 'ocean', label: '大洋' },
  { id: 'sea', label: '海' },
  { id: 'bay', label: '湾' },
  { id: 'strait', label: '海峡' },
  { id: 'estuary', label: '河口' },
  { id: 'reef', label: '礁' },
] as const;

export type Surface = (typeof SURFACES)[number]['id'];
export type Depth = (typeof DEPTHS)[number]['id'];
export type Elevation = (typeof ELEVATIONS)[number]['id'];
export type AreaKind = (typeof AREA_KINDS)[number]['id'];
export const LAND = 0;
export const SEA = 1;
export const SHORE_SCALE_NM = 0.25;
/** The standard 15% areal concentration boundary used to describe sea ice extent. */
export const SEA_ICE_THRESHOLD = 0.15;

export interface Override {
  id: string;
  label: string;
  surface: Surface;
  reason: string;
  sources: readonly string[];
  cells: readonly (readonly [number, number])[];
  bounds: readonly [number, number, number, number];
}

export interface Area {
  id: string;
  zh: string;
  en: string;
  kind: AreaKind;
  path: readonly string[];
  sourceIds: readonly number[];
}

export interface Waterways {
  readonly coordinateScale: number;
  readonly rivers: readonly {
    sourceId: number;
    en: string | null;
    lines: readonly (readonly LonLat[])[];
  }[];
  readonly mouths: readonly {
    id: string;
    zh: string;
    en: string;
    sourceId: number;
    source: string;
    location: LonLat;
    seaCellCenter: LonLat;
    sourceOffsetNm: number;
  }[];
}

export interface World {
  readonly grid: Grid;
  readonly mask: Uint8Array;
  readonly overrides: readonly Override[];
  readonly relief: Uint8Array;
  readonly shore: Uint16Array;
  readonly areas: Uint16Array;
  readonly areaNames: readonly Area[];
  readonly waterways: Waterways;
  readonly rivers?: RiverNetwork;
  readonly ice: ClimateRaster<Uint8Array>;
  readonly wind: ClimateRaster<Int8Array>;
  readonly currents: ClimateRaster<Int8Array>;
  readonly doldrums: ClimateRaster<Int8Array>;
  readonly ports: readonly Port[];
  readonly portsById: ReadonlyMap<string, Port>;
  readonly portsByArea: ReadonlyMap<string, readonly Port[]>;
}

export function indexAt(world: World, location: LonLat): number {
  return cellIndex(world.grid, toCell(world.grid, location));
}

export function surfaceAt(world: World, location: LonLat): Surface {
  return SURFACES[world.mask[indexAt(world, location)]].id;
}

/** Sea codes are reserved for the main connected ocean component. */
export function isSeaConnected(world: World, a: LonLat, b: LonLat): boolean {
  return surfaceAt(world, a) === 'sea' && surfaceAt(world, b) === 'sea';
}

export function depthAt(world: World, location: LonLat): Depth | null {
  const index = indexAt(world, location);
  return world.mask[index] === SEA ? DEPTHS[world.relief[index]].id : null;
}

export function elevationAt(world: World, location: LonLat): Elevation | null {
  const index = indexAt(world, location);
  return world.mask[index] === LAND ? ELEVATIONS[world.relief[index]].id : null;
}

export function shoreDistanceAt(world: World, location: LonLat): number | null {
  const index = indexAt(world, location);
  return world.mask[index] === SEA ? world.shore[index] * SHORE_SCALE_NM : null;
}

export function areaAt(world: World, location: LonLat): Area | null {
  return world.areaNames[world.areas[indexAt(world, location)] - 1] ?? null;
}

export function iceConcentrationAt(world: World, location: LonLat, date: WorldDate): number {
  return surfaceAt(world, location) === 'sea' ? sampleScalar(world.ice, location, date) : 0;
}

export function hasSeaIceAt(world: World, location: LonLat, date: WorldDate): boolean {
  return iceConcentrationAt(world, location, date) >= SEA_ICE_THRESHOLD;
}
