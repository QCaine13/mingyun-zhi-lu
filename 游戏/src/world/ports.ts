import { cellCenter, distanceNm, type Cell, type LonLat } from './grid.ts';
import type { RiverPosition } from './rivers.ts';
import type { World } from './world.ts';

export const MAX_PORT_ENTRY_NM = 30;
/** Three equatorial navigation cells at one eighth of a degree. */
export const APPROACH_SHORE_NM = 22.5;

export interface Port {
  readonly id: string;
  readonly zh: string;
  readonly en: string;
  readonly location: LonLat;
  readonly source: { readonly recordId: number; readonly url: string };
  readonly areaId: string;
  readonly kind?: 'port' | 'anchorage';
  readonly water?: 'sea' | 'estuary' | 'river';
  readonly tier?: 'L' | 'M' | 'S';
  readonly wave?: 1 | 2 | 3;
  readonly style?: string;
  readonly from?: number;
  readonly zhPeriod?: string;
  /** The sea handoff. A river port uses riverEntry as its in-town endpoint. */
  readonly entry: Cell;
  readonly approach: Cell;
  readonly riverEntry?: RiverPosition;
}

export function portEndpoint(world: World, port: Port): LonLat | RiverPosition | null {
  return !port.water || port.water === 'sea' ? cellCenter(world.grid, port.entry) : port.riverEntry ?? null;
}

export function portById(world: World, id: string): Port | null {
  return world.portsById.get(id) ?? null;
}

/** A search by parent area includes ports assigned to any of its descendants. */
export function portsInArea(world: World, areaId: string): readonly Port[] {
  return world.portsByArea.get(areaId) ?? [];
}

export function nearestPort(world: World, location: LonLat): Port | null {
  let best: Port | null = null;
  let shortest = Infinity;
  for (const port of world.ports) {
    const distance = distanceNm(location, port.location);
    if (distance < shortest) {
      best = port;
      shortest = distance;
    }
  }
  return best;
}
