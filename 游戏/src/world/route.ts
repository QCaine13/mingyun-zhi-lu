import type { WorldDate } from './climate.ts';
import { cellCenter, cellFromIndex, DEGREES, distanceNm, EARTH_RADIUS_NM, type Cell, type LonLat } from './grid.ts';
import { polylineNm, riverAncestors, riverPositionValid, traceRiver, type NavigableGrade, type RiverPosition } from './rivers.ts';
import { hasSeaIceAt, indexAt, SEA, type World } from './world.ts';

export interface RouteEdge {
  readonly from: Cell;
  readonly to: Cell;
  readonly distanceNm: number;
}

export type RouteTraversal = (RouteEdge & { readonly kind: 'sea' }) | {
  readonly kind: 'river' | 'river-mouth';
  readonly from: LonLat;
  readonly to: LonLat;
  readonly distanceNm: number;
};

export interface RouteOptions {
  /** Navigation grade required by the vessel. Defaults to small craft. */
  readonly draft?: NavigableGrade;
  /** Sea ice is a navigation obstacle on this date. Without a date the static sea graph is used. */
  readonly date?: WorldDate;
  /** True closes the directed sea edge, river segment, or connection at a river mouth. */
  readonly blocked?: (edge: RouteTraversal) => boolean;
  /** Optional cost for an open, directed sea edge. Costs must be finite and non-negative. */
  readonly edgeCost?: (edge: RouteEdge) => number;
  /** Admissible lower bound on a custom cost per sea mile. The default is zero for custom costs. */
  readonly minimumCostPerNm?: number;
}

export interface SeaRoute {
  readonly cells: readonly Cell[];
  readonly distanceNm: number;
  readonly steps: number;
  readonly cost: number;
}

export interface WorldRoute extends SeaRoute {
  readonly seaDistanceNm: number;
  readonly riverDistanceNm: number;
  /** River polylines in travel order, before and after the sea cells. */
  readonly departureRiver: readonly LonLat[];
  readonly arrivalRiver: readonly LonLat[];
}

export type RouteEndpoint = LonLat | RiverPosition;

function isRiverPosition(endpoint: RouteEndpoint): endpoint is RiverPosition {
  return 'reach' in endpoint;
}

function riverPathBlocked(path: readonly LonLat[], blocked: NonNullable<RouteOptions['blocked']>): boolean {
  return path.some((to, i) => i > 0 && blocked({ kind: 'river', from: path[i - 1], to,
    distanceNm: distanceNm(path[i - 1], to) }));
}

export function routeBetween(world: World, from: RouteEndpoint, to: RouteEndpoint, options: RouteOptions = {}): WorldRoute | null {
  if (!isRiverPosition(from) && !isRiverPosition(to)) {
    const sea = routeAtSea(world, from, to, options);
    return sea && { ...sea, seaDistanceNm: sea.distanceNm, riverDistanceNm: 0, departureRiver: [], arrivalRiver: [] };
  }

  const { rivers } = world;
  if (!rivers) return null;
  const { blocked } = options;
  const draft = options.draft ?? 1;
  const allowed = (point: RouteEndpoint) => !isRiverPosition(point)
    || (riverPositionValid(rivers, point) && rivers.grades[point.reach] >= draft);
  if (!allowed(from) || !allowed(to)) return null;

  const fromChain = isRiverPosition(from) ? riverAncestors(rivers, from) : [];
  const toChain = isRiverPosition(to) ? riverAncestors(rivers, to) : [];
  if (isRiverPosition(from) && isRiverPosition(to) && rivers.mouths[from.reach] === rivers.mouths[to.reach]) {
    const ancestors = new Map(toChain.map(position => [position.reach, position]));
    const sharedFrom = fromChain.find(position => ancestors.has(position.reach));
    if (sharedFrom) {
      const sharedTo = ancestors.get(sharedFrom.reach)!;
      const junction = sharedFrom.edge + sharedFrom.fraction < sharedTo.edge + sharedTo.fraction ? sharedFrom : sharedTo;
      const departureRiver = traceRiver(rivers, fromChain, junction);
      const arrivalRiver = traceRiver(rivers, toChain, junction).reverse();
      if (blocked && (riverPathBlocked(departureRiver, blocked) || riverPathBlocked(arrivalRiver, blocked))) return null;
      const distance = polylineNm(departureRiver) + polylineNm(arrivalRiver);
      return {
        cells: [], steps: 0, cost: distance, distanceNm: distance, seaDistanceNm: 0, riverDistanceNm: distance,
        departureRiver, arrivalRiver,
      };
    }
  }

  const seaPoint = (point: RouteEndpoint): LonLat => isRiverPosition(point)
    ? cellCenter(world.grid, cellFromIndex(world.grid, rivers.mouths[point.reach])) : point;
  const seaFrom = seaPoint(from);
  const seaTo = seaPoint(to);
  const departureRiver = traceRiver(rivers, fromChain);
  const arrivalRiver = traceRiver(rivers, toChain).reverse();
  const departureMouth = departureRiver.at(-1);
  const arrivalMouth = arrivalRiver[0];
  const departureConnector = departureMouth ? distanceNm(departureMouth, seaFrom) : 0;
  const arrivalConnector = arrivalMouth ? distanceNm(arrivalMouth, seaTo) : 0;
  if (blocked && (
    riverPathBlocked(departureRiver, blocked) || riverPathBlocked(arrivalRiver, blocked)
    || (departureMouth && departureConnector > 0 && blocked({ kind: 'river-mouth', from: departureMouth,
      to: seaFrom, distanceNm: departureConnector }))
    || (arrivalMouth && arrivalConnector > 0 && blocked({ kind: 'river-mouth', from: seaTo,
      to: arrivalMouth, distanceNm: arrivalConnector }))
  )) return null;
  const sea = routeAtSea(world, seaFrom, seaTo, options);
  if (!sea) return null;
  const riverDistanceNm = polylineNm(departureRiver) + polylineNm(arrivalRiver);
  const connectors = departureConnector + arrivalConnector;
  const seaDistanceNm = sea.distanceNm + connectors;
  return {
    ...sea, distanceNm: seaDistanceNm + riverDistanceNm, cost: sea.cost + connectors + riverDistanceNm,
    seaDistanceNm, riverDistanceNm, departureRiver, arrivalRiver,
  };
}

class RouteQueue {
  private nodes: number[] = [];
  private scores: number[] = [];

  get size(): number {
    return this.nodes.length;
  }

  push(node: number, score: number) {
    let child = this.nodes.length;
    while (child > 0) {
      const parent = (child - 1) >> 1;
      if (this.scores[parent] <= score) break;
      this.nodes[child] = this.nodes[parent];
      this.scores[child] = this.scores[parent];
      child = parent;
    }
    this.nodes[child] = node;
    this.scores[child] = score;
  }

  pop(): number {
    const result = this.nodes[0];
    const node = this.nodes.pop()!;
    const score = this.scores.pop()!;
    const length = this.nodes.length;
    if (!length) return result;
    let parent = 0;
    for (let child = 1; child < length; child = 2 * parent + 1) {
      if (child + 1 < length && this.scores[child + 1] < this.scores[child]) child++;
      if (score <= this.scores[child]) break;
      this.nodes[parent] = this.nodes[child];
      this.scores[parent] = this.scores[child];
      parent = child;
    }
    this.nodes[parent] = node;
    this.scores[parent] = score;
    return result;
  }
}

function arcNm(haversine: number): number {
  return 2 * EARTH_RADIUS_NM * Math.asin(Math.sqrt(Math.min(1, haversine)));
}

function routeGeometry(world: World, target: number) {
  const { grid } = world;
  const { width, height, step, north } = grid;
  const delta = step * DEGREES;
  const goalRow = Math.floor(target / width);
  const goalColumn = target % width;
  const rowCos = Float64Array.from({ length: height }, (_, row) => Math.cos(north * DEGREES - (row + 0.5) * delta));
  const lonStep = Math.sin(delta / 2) ** 2;
  const horizontal = rowCos.map(cos => arcNm(cos * cos * lonStep));
  const diagonal = rowCos.map((cos, row) => arcNm(lonStep * (1 + cos * (rowCos[row + 1] ?? cos))));
  const vertical = delta * EARTH_RADIUS_NM;
  const goalLon = Float64Array.from({ length: width }, (_, x) => Math.sin((x - goalColumn) * delta / 2) ** 2);
  const goalLat = rowCos.map((_, row) => Math.sin((row - goalRow) * delta / 2) ** 2);
  const goalCos = rowCos.map(cos => cos * rowCos[goalRow]);
  return { horizontal, diagonal, vertical, goalLon, goalLat, goalCos };
}

/** A* on an eight-neighbor periodic cell graph. Both side cells must be open for a diagonal. */
function routeAtSea(world: World, from: LonLat, to: LonLat, options: RouteOptions): SeaRoute | null {
  const start = indexAt(world, from);
  const goal = indexAt(world, to);
  if (world.mask[start] !== SEA || world.mask[goal] !== SEA) return null;
  const { grid } = world;
  const { width, height } = grid;
  const { date, edgeCost, blocked } = options;
  const minimumCost = edgeCost ? options.minimumCostPerNm ?? 0 : 1;
  if (!Number.isFinite(minimumCost) || minimumCost < 0) throw new RangeError('Invalid minimum route cost');

  const ice = date ? new Uint8Array(world.mask.length) : null;
  function passable(index: number): boolean {
    if (world.mask[index] !== SEA) return false;
    if (!date || !ice) return true;
    if (ice[index] === 0) {
      const point = cellCenter(grid, cellFromIndex(grid, index));
      ice[index] = hasSeaIceAt(world, point, date) ? 2 : 1;
    }
    return ice[index] === 1;
  }
  if (!passable(start) || !passable(goal)) return null;
  if (start === goal) return { cells: [cellFromIndex(grid, start)], steps: 0, distanceNm: 0, cost: 0 };

  const { horizontal, diagonal, vertical, goalLon, goalLat, goalCos } = routeGeometry(world, goal);
  const costs = new Float64Array(world.mask.length);
  // One-based parents: zero is unvisited and a negative value marks a settled node.
  const parents = new Int32Array(world.mask.length);
  const queue = new RouteQueue();
  parents[start] = start + 1;
  queue.push(start, 0);
  let index = start;

  function tryStep(next: number, x: number, y: number, distance: number) {
    if (parents[next] < 0 || !passable(next)) return;
    let cost = distance;
    if (edgeCost || blocked) {
      const edge: RouteEdge = { from: cellFromIndex(grid, index), to: [x, y], distanceNm: distance };
      if (blocked?.({ kind: 'sea', ...edge })) return;
      if (edgeCost) cost = edgeCost(edge);
    }
    if (!Number.isFinite(cost) || cost < minimumCost * distance) throw new RangeError('Route edge cost below its lower bound');
    const candidate = costs[index] + cost;
    if (parents[next] > 0 && candidate >= costs[next]) return;
    costs[next] = candidate;
    parents[next] = index + 1;
    const lowerBound = minimumCost === 0 ? 0 : minimumCost * arcNm(goalLat[y] + goalCos[y] * goalLon[x]);
    queue.push(next, candidate + lowerBound);
  }

  while (queue.size) {
    index = queue.pop();
    if (parents[index] < 0) continue;
    parents[index] = -parents[index];
    if (index === goal) {
      const cells: Cell[] = [];
      let distanceNm = 0;
      for (let step = goal; ; step = -parents[step] - 1) {
        const cell = cellFromIndex(grid, step);
        cells.push(cell);
        if (step === start) break;
        const parent = cellFromIndex(grid, -parents[step] - 1);
        distanceNm += cell[1] === parent[1] ? horizontal[cell[1]]
          : cell[0] === parent[0] ? vertical : diagonal[Math.min(cell[1], parent[1])];
      }
      return { cells: cells.reverse(), steps: cells.length - 1, distanceNm, cost: costs[goal] };
    }

    const x = index % width;
    const y = (index / width) | 0;
    const west = x ? x - 1 : width - 1;
    const east = x === width - 1 ? 0 : x + 1;
    const line = index - x;
    const left = line + west;
    const right = line + east;
    const canWest = passable(left);
    const canEast = passable(right);
    if (canWest) tryStep(left, west, y, horizontal[y]);
    if (canEast) tryStep(right, east, y, horizontal[y]);
    if (y > 0 && passable(index - width)) {
      tryStep(index - width, x, y - 1, vertical);
      if (canWest) tryStep(left - width, west, y - 1, diagonal[y - 1]);
      if (canEast) tryStep(right - width, east, y - 1, diagonal[y - 1]);
    }
    if (y + 1 < height && passable(index + width)) {
      tryStep(index + width, x, y + 1, vertical);
      if (canWest) tryStep(left + width, west, y + 1, diagonal[y]);
      if (canEast) tryStep(right + width, east, y + 1, diagonal[y]);
    }
  }
  return null;
}
