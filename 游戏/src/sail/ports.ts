// Port geometry for sailing: the approach / entry zones of every registered port, river legs of river and
// estuary ports, and where a departing ship is placed (proposal §3.6).
import {
  cellCenter, cellFromIndex, cellIndex, riverAncestors, traceRiver, type Cell, type LonLat, type Port, type World,
} from '../world/index.ts';
import { SAIL_CONFIG, shipKind, type ShipKind } from './config.ts';
import { bearingNm, cellOf, passableAt } from './nav.ts';

export interface PortZones {
  /** cell index → ids of ports whose approach zone contains the cell (registry order) */
  approach: Map<number, string[]>;
  /** cell index → ids of ports whose entry zone contains the cell */
  entry: Map<number, string[]>;
  /** cell index → ids of ports sighted when the cell is discovered (location and entry cells) */
  sight: Map<number, string[]>;
}

const cache = new WeakMap<World, PortZones>();

function ring(world: World, center: Cell, radius: number, into: Map<number, string[]>, id: string) {
  const { width, height } = world.grid;
  for (let dy = -radius; dy <= radius; dy++) {
    const y = center[1] + dy;
    if (y < 0 || y >= height) continue;
    for (let dx = -radius; dx <= radius; dx++) {
      const index = cellIndex(world.grid, [(((center[0] + dx) % width) + width) % width, y]);
      const list = into.get(index);
      if (!list) into.set(index, [id]);
      else if (!list.includes(id)) list.push(id);
    }
  }
}

export function portZones(world: World): PortZones {
  let z = cache.get(world);
  if (z) return z;
  z = { approach: new Map(), entry: new Map(), sight: new Map() };
  for (const port of world.ports) {
    // A port's waters: around its approach cell and around its entry cell, so a ship coming from any
    // side passes the approach zone before (or in the same tick as) the entry zone.
    ring(world, port.approach, SAIL_CONFIG.ports.approachRadiusCells, z.approach, port.id);
    ring(world, port.entry, SAIL_CONFIG.ports.approachRadiusCells, z.approach, port.id);
    ring(world, port.entry, SAIL_CONFIG.ports.entryRadiusCells, z.entry, port.id);
    ring(world, cellOf(world, port.location), 0, z.sight, port.id);
    ring(world, port.entry, 0, z.sight, port.id);
  }
  cache.set(world, z);
  return z;
}

export function portsAt(world: World, cell: Cell): { approach: readonly string[]; entry: readonly string[] } {
  const z = portZones(world);
  const index = cellIndex(world.grid, cell);
  return { approach: z.approach.get(index) ?? [], entry: z.entry.get(index) ?? [] };
}

export function requirePort(world: World, id: string): Port {
  const port = world.portsById.get(id);
  if (!port) throw new RangeError(`Unknown port: ${id}`);
  return port;
}

export function isRiverPort(port: Port): boolean {
  return !!port.riverEntry && (port.water === 'river' || port.water === 'estuary');
}

export type RiverLeg =
  | { ok: true; path: LonLat[]; lengthNm: number; minGrade: number }
  | { ok: false; reason: 'draft' | 'no-rivers'; minGrade: number };

/**
 * The river leg from a river / estuary port's in-town point down to the sea, in travel order (the
 * reverse is the way in). Refused when any reach on the way is below the ship's draft grade.
 */
export function riverLeg(world: World, port: Port, kind: ShipKind): RiverLeg {
  const rivers = world.rivers;
  if (!rivers || !port.riverEntry) return { ok: false, reason: 'no-rivers', minGrade: 0 };
  const chain = riverAncestors(rivers, port.riverEntry);
  const minGrade = Math.min(...chain.map((p) => rivers.grades[p.reach]));
  if (minGrade < shipKind(kind).draft) return { ok: false, reason: 'draft', minGrade };
  const path = traceRiver(rivers, chain).map((p) => [p[0], p[1]] as LonLat);
  const mouth = cellCenter(world.grid, cellFromIndex(world.grid, rivers.mouths[port.riverEntry.reach]));
  if (!passableAt(world, path[path.length - 1], null)) path.push(mouth);
  let lengthNm = 0;
  for (let i = 1; i < path.length; i++) lengthNm += bearingNm(path[i - 1], path[i]).nm;
  return { ok: true, path, lengthNm, minGrade };
}

/** Heading out of a sea port: towards its approach cell, or away from the land around the entry cell. */
export function outwardHeading(world: World, port: Port): number {
  const entry = cellCenter(world.grid, port.entry);
  if (port.approach[0] !== port.entry[0] || port.approach[1] !== port.entry[1]) {
    return bearingNm(entry, cellCenter(world.grid, port.approach)).bearing;
  }
  let east = 0;
  let north = 0;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (!dx && !dy) continue;
      const cell: Cell = [port.entry[0] + dx, port.entry[1] + dy];
      if (passableAt(world, cellCenter(world.grid, cell), null)) {
        const d = Math.hypot(dx, dy);
        east += dx / d;
        north -= dy / d;
      }
    }
  }
  return east === 0 && north === 0 ? 0 : (((Math.atan2(east, north) * 180) / Math.PI) % 360 + 360) % 360;
}
