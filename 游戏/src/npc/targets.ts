// Routine targets -> candidate cells on the navigation graph. A target resolves to a list of cells an
// NPC may walk to (it picks one with its own random state, so a crowd spreads instead of stacking on
// one cell). Cells next to doors, on stairs and around the spawn are never chosen for standing.
import { doorCell, isBoatProp, spotPlace, type PortLayout, type Side } from '../port/layout.ts';
import { DIRS8, type NavGraph } from './nav.ts';

/** No NPC chooses to stand within this distance of the spawn (the player's arrival point). */
export const SPAWN_CLEAR = 2.5;

export type TargetPurpose = 'stand' | 'enter';

/** A cell an NPC may choose to stand on: reachable, not stairs, not any building's door cell, clear of the spawn. */
export function standable(L: PortLayout, nav: NavGraph, i: number): boolean {
  if (!nav.reach[i] || nav.stairs[i] || nav.door[i]) return false;
  const x = (i % nav.width) + 0.5;
  const z = (i - (i % nav.width)) / nav.width + 0.5;
  return Math.hypot(x - L.spawn.x, z - L.spawn.z) >= SPAWN_CLEAR;
}

/** Standable cells inside a zone (in row order). Empty if the zone does not exist or none is reachable. */
export function zoneCells(L: PortLayout, nav: NavGraph, zoneId: string): number[] {
  const zn = L.zones.find((z) => z.id === zoneId);
  if (!zn) return [];
  const W = nav.width;
  const seen = new Set<number>();
  for (const r of zn.rects)
    for (let z = Math.max(0, r.z); z < Math.min(nav.depth, r.z + r.d); z++)
      for (let x = Math.max(0, r.x); x < Math.min(W, r.x + r.w); x++) {
        const i = z * W + x;
        if (standable(L, nav, i)) seen.add(i);
      }
  return [...seen].sort((a, b) => a - b);
}

/** Reachable cells on a zone's outline (for `patrol {zone}`), ordered around the zone's bounding box; up to 8 waypoints. */
export function zonePatrol(L: PortLayout, nav: NavGraph, zoneId: string): number[] {
  const cells = zoneCells(L, nav, zoneId);
  if (!cells.length) return [];
  const W = nav.width;
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const i of cells) {
    const x = i % W;
    const z = (i - x) / W;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    z0 = Math.min(z0, z);
    z1 = Math.max(z1, z);
  }
  const mx = (x0 + x1) / 2;
  const mz = (z0 + z1) / 2;
  // anchors around the box (clockwise from the north-west corner), each snapped to the nearest zone cell
  const anchors: [number, number][] = [[x0, z0], [mx, z0], [x1, z0], [x1, mz], [x1, z1], [mx, z1], [x0, z1], [x0, mz]];
  const out: number[] = [];
  for (const [ax, az] of anchors) {
    let best = -1;
    let bd = Infinity;
    for (const i of cells) {
      const d = Math.hypot((i % W) - ax, (i - (i % W)) / W - az);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    if (best >= 0 && out[out.length - 1] !== best && out[0] !== best) out.push(best);
  }
  return out;
}

function around(L: PortLayout, nav: NavGraph, cx: number, cz: number, radius: number): number[] {
  const W = nav.width;
  const out: number[] = [];
  for (let z = Math.max(0, Math.floor(cz - radius)); z <= Math.min(nav.depth - 1, Math.floor(cz + radius)); z++)
    for (let x = Math.max(0, Math.floor(cx - radius)); x <= Math.min(W - 1, Math.floor(cx + radius)); x++) {
      const i = z * W + x;
      if (standable(L, nav, i) && Math.hypot(x + 0.5 - cx, z + 0.5 - cz) <= radius + 1e-9) out.push(i);
    }
  return out;
}

/** Border cells of one grid side that are reachable (map-edge exits / `edge:` targets). */
export function edgeCells(nav: NavGraph, side: Side): number[] {
  const W = nav.width;
  const D = nav.depth;
  const out: number[] = [];
  const add = (x: number, z: number) => {
    const i = z * W + x;
    if (nav.reach[i] && !nav.stairs[i]) out.push(i);
  };
  if (side === 'north') for (let x = 0; x < W; x++) add(x, 0);
  if (side === 'south') for (let x = 0; x < W; x++) add(x, D - 1);
  if (side === 'west') for (let z = 0; z < D; z++) add(0, z);
  if (side === 'east') for (let z = 0; z < D; z++) add(W - 1, z);
  return out;
}

/**
 * Candidate cells of a routine target ("kind:ref"). purpose 'enter' (goto … then enter): the door cell
 * itself. Empty list = the target cannot be reached (unknown ref, gated kind, or nothing reachable).
 */
export function targetCells(L: PortLayout, nav: NavGraph, target: string, purpose: TargetPurpose = 'stand'): number[] {
  const m = /^([a-z]+):(.+)$/.exec(target);
  if (!m) return [];
  const [, kind, ref] = m;
  const W = nav.width;
  switch (kind) {
    case 'zone':
      return zoneCells(L, nav, ref);
    case 'door': {
      const b = L.buildings.find((q) => q.id === ref);
      if (!b) return [];
      const d = doorCell(b);
      if (d.x < 0 || d.z < 0 || d.x >= W || d.z >= nav.depth) return [];
      const i = d.z * W + d.x;
      if (!nav.reach[i]) return [];
      if (purpose === 'enter') return [i];
      const x = i % W;
      const z = (i - x) / W;
      // the forecourt: cells within 2 of the door cell, nearest first; never the door cell itself
      return around(L, nav, x + 0.5, z + 0.5, 2.3);
    }
    case 'prop': {
      const p = L.props.find((q) => q.id === ref);
      if (!p) return [];
      if (isBoatProp(p)) {
        // the quay beside a moored vessel: nearest standable cells to its centre
        const reach = Math.max(p.length, p.beam) / 2 + 3;
        const c = around(L, nav, p.x, p.z, reach);
        c.sort((a, b) => Math.hypot((a % W) + 0.5 - p.x, (a - (a % W)) / W + 0.5 - p.z) - Math.hypot((b % W) + 0.5 - p.x, (b - (b % W)) / W + 0.5 - p.z) || a - b);
        return c.slice(0, 6);
      }
      const out: number[] = [];
      for (const [dx, dz] of DIRS8) {
        const x = p.x + dx;
        const z = p.z + dz;
        if (x < 0 || z < 0 || x >= W || z >= nav.depth) continue;
        if (standable(L, nav, z * W + x)) out.push(z * W + x);
      }
      return out.sort((a, b) => a - b);
    }
    case 'edge':
      return edgeCells(nav, ref as Side).filter((i) => standable(L, nav, i));
    case 'spot': {
      // the spot's own cell (it may sit beside a door or a prop: standable() is not required, reachability is)
      const sp = L.spots.find((q) => q.id === ref);
      if (!sp) return [];
      const at = spotPlace(sp, L, spotFreeOn(nav));
      if (typeof at === 'string' || at.x < 0 || at.z < 0 || at.x >= W || at.z >= nav.depth) return [];
      const i = at.z * W + at.x;
      return nav.reach[i] ? [i] : [];
    }
    default:
      return [];
  }
}

/** The `free` test spotPlace uses to pick a prop's side (same rule as validation: walkable land, no stairs, no functional doorway). */
export function spotFreeOn(nav: NavGraph): (x: number, z: number) => boolean {
  const W = nav.width;
  return (x, z) => x >= 0 && z >= 0 && x < W && z < nav.depth && nav.node[z * W + x] === 1 && !nav.stairs[z * W + x] && nav.door[z * W + x] !== 2;
}

/** Exit cells: door cells of any building and border cells of the sides whose edge is land (all reachable). */
export function exitCells(L: PortLayout, nav: NavGraph): number[] {
  const out = new Set<number>();
  for (const [i] of nav.doorOf) if (nav.reach[i]) out.add(i);
  for (const side of ['north', 'south', 'east', 'west'] as const) if (L.edges[side] === 'land') for (const i of edgeCells(nav, side)) out.add(i);
  return [...out].sort((a, b) => a - b);
}
