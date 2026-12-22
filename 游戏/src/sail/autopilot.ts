// "Set a course" (proposal §3.8): plan with the world router over discovered water, then drive the SAME
// helm a player uses. Undiscovered cells within unknownMarginCells of a discovered cell cost
// unknownCostFactor × distance (small gaps can be crossed); undiscovered water further out is closed with
// the router's `blocked` option. Destinations must be discovered.
// Steering picks, every tick, the heading with the best speed made good towards a target in clear line of
// sight along the route; when the target lies too close to the wind this is a tack, held until the ship
// drifts out of a corridor, the coast is ahead, or the other tack is clearly better.
import { cellCenter, routeBetween, type Cell, type LonLat, type World, type WorldDate } from '../world/index.ts';
import { SAIL_CONFIG, type ShipKind } from './config.ts';
import type { Discovery } from './discovery.ts';
import { bearingNm, cellOf, cellPassable, offsetNm, segmentPassable } from './nav.ts';
import { isRiverPort, portsAt, requirePort, riverLeg } from './ports.ts';
import { angleDiff, boatSpeed, wrap360 } from './speed.ts';

export type Destination = { port: string } | { point: [lon: number, lat: number] };

export interface AutopilotState {
  dest: Destination;
  /** Planned route cells (navigation grid), ship's cell first. */
  cells: [number, number][];
  /** Index of the route cell the ship has reached. */
  index: number;
  /** Absolute game minute of the last plan, and of the last progress along the route. */
  plannedAt: number;
  progressAt: number;
  /** Current tack side: +1 heading clockwise of the wind, -1 counter-clockwise, 0 not chosen yet. */
  side: number;
  /** Absolute game minute the current side was taken. */
  sideSince: number;
  plannedNm: number;
}

export type PlanRefusal = 'undiscovered' | 'unreachable' | 'draft' | 'in-port' | 'unknown-port';
export const PLAN_REFUSALS: Record<PlanRefusal, string> = {
  undiscovered: '目的地尚未发现',
  unreachable: '没有通往目的地的已知水路',
  draft: '吃水太深，河道不可通行',
  'in-port': '船在港内，请先出航',
  'unknown-port': '没有这个港口',
};

export type PlanResult =
  | { ok: true; cells: [number, number][]; distanceNm: number; unknownCells: number }
  | { ok: false; reason: PlanRefusal; label: string };

function refuse(reason: PlanRefusal): PlanResult {
  return { ok: false, reason, label: PLAN_REFUSALS[reason] };
}

export function destinationCell(world: World, dest: Destination): Cell | null {
  if ('port' in dest) {
    const port = world.portsById.get(dest.port);
    return port ? port.entry : null;
  }
  return cellOf(world, dest.point);
}

export function planRoute(world: World, discovery: Discovery, from: LonLat, dest: Destination, kind: ShipKind, date: WorldDate): PlanResult {
  const target = destinationCell(world, dest);
  if (!target) return refuse('unknown-port');
  if ('port' in dest) {
    const port = requirePort(world, dest.port);
    if (isRiverPort(port) && !riverLeg(world, port, kind).ok) return refuse('draft');
  }
  if (!discovery.has(target)) return refuse('undiscovered');
  if (!cellPassable(world, target, date)) return refuse('unreachable');
  const { unknownCostFactor: factor, unknownMarginCells: margin } = SAIL_CONFIG.autopilot;
  const near = new Map<number, boolean>();
  const nearKnown = (cell: Cell): boolean => {
    const key = cell[1] * world.grid.width + cell[0];
    let v = near.get(key);
    if (v === undefined) {
      v = false;
      for (let dy = -margin; dy <= margin && !v; dy++) {
        for (let dx = -margin; dx <= margin && !v; dx++) v = discovery.has([cell[0] + dx, cell[1] + dy]);
      }
      near.set(key, v);
    }
    return v;
  };
  const route = routeBetween(world, from, cellCenter(world.grid, target), discovery.all ? { date } : {
    date,
    minimumCostPerNm: 1,
    blocked: (edge) => edge.kind === 'sea' && !discovery.has(edge.to) && !nearKnown(edge.to),
    edgeCost: (edge) => edge.distanceNm * (discovery.has(edge.to) ? 1 : factor),
  });
  if (!route) return refuse('unreachable');
  const cells = route.cells.map((c) => [c[0], c[1]] as [number, number]);
  return { ok: true, cells, distanceNm: route.seaDistanceNm, unknownCells: cells.filter((c) => !discovery.has(c)).length };
}

/** Has the ship reached the destination? A port: inside its entry zone. A point: within one cell. */
export function atDestination(world: World, cell: Cell, dest: Destination): boolean {
  if ('port' in dest) return portsAt(world, cell).entry.includes(dest.port);
  const t = cellOf(world, dest.point);
  const width = world.grid.width;
  const dx = Math.abs(cell[0] - t[0]);
  return Math.min(dx, width - dx) <= 1 && Math.abs(cell[1] - t[1]) <= 1;
}

function cellDistance(world: World, a: Cell, b: readonly number[]): number {
  const width = world.grid.width;
  const dx = Math.abs(a[0] - b[0]);
  return Math.hypot(Math.min(dx, width - dx), a[1] - b[1]);
}

/** Advance the route index to the nearest route cell ahead; returns the distance off the route in cells. */
export function trackProgress(world: World, ap: AutopilotState, cell: Cell, minute: number): number {
  const end = Math.min(ap.cells.length - 1, ap.index + 2 * SAIL_CONFIG.autopilot.lookaheadCells);
  let best = ap.index;
  let bestD = cellDistance(world, cell, ap.cells[ap.index]);
  for (let i = ap.index + 1; i <= end; i++) {
    const d = cellDistance(world, cell, ap.cells[i]);
    if (d <= bestD) {
      best = i;
      bestD = d;
    }
  }
  if (best > ap.index) {
    ap.index = best;
    ap.progressAt = minute;
  }
  return bestD;
}

export interface SteerContext {
  world: World;
  date: WorldDate;
  at: LonLat;
  kind: ShipKind;
  crewFactor: number;
  windFromDeg: number;
  force: number;
  /** Absolute game minute (for the tack hold time). */
  minute: number;
}

export interface SteerResult {
  heading: number;
  target: LonLat;
  /** 'tack' when the side changed while the target lies within 90° of the wind, 'gybe' otherwise. */
  turned: 'tack' | 'gybe' | null;
}

/** Furthest route cell (within the look-ahead) in clear line of sight. */
export function steeringTarget(ctx: SteerContext, ap: AutopilotState): LonLat {
  const { world, date, at } = ctx;
  const last = ap.cells.length - 1;
  for (let k = Math.min(last, ap.index + SAIL_CONFIG.autopilot.lookaheadCells); k > ap.index; k--) {
    const p = cellCenter(world.grid, ap.cells[k]);
    if (segmentPassable(world, at, p, date)) return p;
  }
  return cellCenter(world.grid, ap.cells[Math.min(last, ap.index + 1)]);
}

interface Candidate {
  heading: number;
  vmg: number;
}

export function steer(ctx: SteerContext, ap: AutopilotState): SteerResult {
  const { world, date, at } = ctx;
  const cfg = SAIL_CONFIG.autopilot;
  const target = steeringTarget(ctx, ap);
  const { bearing: course } = bearingNm(at, target);
  const best: Record<string, Candidate | null> = { '1': null, '-1': null };
  const bestAny: Record<string, Candidate | null> = { '1': null, '-1': null };
  const headings: number[] = [];
  for (let h = 0; h < 360; h += cfg.headingStepDeg) headings.push(h);
  headings.push(course);
  for (const h of headings) {
    const s = boatSpeed(ctx.kind, h, ctx.windFromDeg, ctx.force, 'full', ctx.crewFactor).kn;
    const vmg = s * Math.cos((angleDiff(h, course) * Math.PI) / 180);
    if (vmg <= 0) continue;
    const side = angleDiff(ctx.windFromDeg, h) >= 0 ? '1' : '-1';
    const c = { heading: h, vmg };
    if (!bestAny[side] || vmg > bestAny[side]!.vmg) bestAny[side] = c;
    const ahead = offsetNm(world, at, cfg.landLookaheadNm * Math.sin((h * Math.PI) / 180), cfg.landLookaheadNm * Math.cos((h * Math.PI) / 180));
    if (!segmentPassable(world, at, ahead, date)) continue;
    if (!best[side] || vmg > best[side]!.vmg) best[side] = c;
  }
  const pool = best['1'] || best['-1'] ? best : bestAny;
  const prevSide = ap.side;
  let side = prevSide === 1 || prevSide === -1 ? prevSide : 0;
  const cur = side ? pool[String(side)] : null;
  const other = side ? pool[String(-side)] : null;
  const direct = boatSpeed(ctx.kind, course, ctx.windFromDeg, ctx.force, 'full', ctx.crewFactor).kn;
  const courseSide = angleDiff(ctx.windFromDeg, course) >= 0 ? 1 : -1;
  const held = ctx.minute - ap.sideSince < cfg.tackHoldMinutes;
  // Cross-track error from the line between the reached route cell and the target; "outside" when beyond
  // the corridor and the given heading carries the ship further out.
  const start = cellCenter(world.grid, ap.cells[ap.index]);
  const line = bearingNm(start, target);
  const off = bearingNm(start, at);
  const xtNm = off.nm * Math.sin(((off.bearing - line.bearing) * Math.PI) / 180);
  const corridorNm = cfg.tackCorridorCells * world.grid.step * 60;
  const outside = (heading: number) => Math.abs(xtNm) > corridorNm
    && Math.sign(Math.sin(((heading - line.bearing) * Math.PI) / 180)) === Math.sign(xtNm);
  let chosen: Candidate | null;
  if (direct > 0 && pool[String(courseSide)]) {
    // Reaching or running: the course itself can be sailed, so tacking cannot gain. Take the best heading
    // on the course's side; steer the course itself when that heading would leave the corridor.
    side = courseSide;
    chosen = pool[String(side)];
    if (chosen && outside(chosen.heading)) chosen = { heading: course, vmg: direct };
  } else {
    // Beating: the course lies in the no-go zone. Hold a tack until it leaves the corridor (and at least
    // tackHoldMinutes), or until the coast closes it.
    if (!side || !cur) {
      const a = pool['1'];
      const b = pool['-1'];
      side = a && (!b || a.vmg >= b.vmg) ? 1 : b ? -1 : side || 1;
    } else if (other && !held && outside(cur.heading)) side = -side;
    chosen = pool[String(side)] ?? pool[String(-side)];
    if (chosen && pool[String(side)] === null) side = -side;
  }
  if (!chosen) return { heading: course, target, turned: null };
  if (side !== prevSide) ap.sideSince = ctx.minute;
  ap.side = side;
  const upwind = Math.abs(angleDiff(course, ctx.windFromDeg)) < 90;
  const turned = prevSide !== 0 && prevSide !== side ? (upwind ? 'tack' : 'gybe') : null;
  return { heading: wrap360(chosen.heading), target, turned };
}
