// Navigation graph for NPCs: one node per cell centre, edges = moves the game's real movement code
// (src/port/walk.ts stepMove, body radius 0.3) can make from one centre to a neighbouring centre.
// Because every edge is a real move, a path over this graph is walkable by construction: stairs are
// only entered in line with their rise, no gap narrower than the body is squeezed, no ledge is
// climbed. Pure and plain-node importable (no three.js / DOM).
import { doorCell, isFunctionalKind, type PortLayout } from '../port/layout.ts';
import { HERO_RADIUS, PROBE_OFFSETS, STEP_LIMIT, makeWalkMap, stepMove, type WalkMap } from '../port/walk.ts';

/** Body radius of every NPC (the hero's; the graph is built for it). */
export const NAV_RADIUS = HERO_RADIUS;

/** 8 directions: bit k of an edge mask = a move by DIRS8[k]. Orthogonal first. */
export const DIRS8: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
const DIAG = Math.SQRT2;

export interface NavGraph {
  readonly width: number;
  readonly depth: number;
  readonly walk: WalkMap;
  /** 1 = a body can stand at the cell centre */
  readonly node: Uint8Array;
  /** per cell: bit k set = real movement goes from this centre to the centre of the neighbour DIRS8[k] */
  readonly edges: Uint8Array;
  /** 1 = connected to the spawn's cell over the edges (the spawn component) */
  readonly reach: Uint8Array;
  /** ground height at the cell centre (NaN where no node) */
  readonly height: Float32Array;
  /** 1 = a stairs cell */
  readonly stairs: Uint8Array;
  /** 1 = the door cell of some building, 2 = of a functional building */
  readonly door: Uint8Array;
  /** building id per door cell (the first building whose door cell it is) */
  readonly doorOf: ReadonlyMap<number, string>;
  readonly spawnCell: number;
  /** build time (ms) */
  readonly ms: number;
}

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : 0);

/** Builds (or returns the cached) navigation graph of a layout. Layout objects are immutable by convention. */
const cache = new WeakMap<PortLayout, NavGraph>();
export function navGraph(L: PortLayout): NavGraph {
  let g = cache.get(L);
  if (!g) cache.set(L, (g = buildNav(L)));
  return g;
}

function buildNav(L: PortLayout): NavGraph {
  const t0 = now();
  const W = L.width;
  const D = L.depth;
  const N = W * D;
  const walk = makeWalkMap(L);
  const node = new Uint8Array(N);
  const height = new Float32Array(N).fill(NaN);
  const stairs = new Uint8Array(N);
  for (const s of L.stairs) stairs[s.z * W + s.x] = 1;
  const r = NAV_RADIUS;
  for (let z = 0; z < D; z++)
    for (let x = 0; x < W; x++) {
      const cx = x + 0.5;
      const cz = z + 0.5;
      const h = walk.heightAt(cx, cz);
      if (h === null) continue;
      // every body probe must be on walkable ground (always true for a plain cell; stairs too)
      if (PROBE_OFFSETS.every(([px, pz]) => walk.heightAt(cx + px * r, cz + pz * r) !== null)) {
        node[z * W + x] = 1;
        height[z * W + x] = h;
      }
    }

  const edges = new Uint8Array(N);
  const body = { x: 0, y: 0, z: 0, radius: r };
  const realMove = (x: number, z: number, dx: number, dz: number): boolean => {
    body.x = x + 0.5;
    body.z = z + 0.5;
    body.y = height[z * W + x];
    const p = stepMove(body, dx, dz, walk);
    return Math.abs(p.x - (x + dx + 0.5)) < 1e-6 && Math.abs(p.z - (z + dz + 0.5)) < 1e-6;
  };
  const ok = (x: number, z: number) => x >= 0 && z >= 0 && x < W && z < D && node[z * W + x] === 1;
  for (let z = 0; z < D; z++)
    for (let x = 0; x < W; x++) {
      const i = z * W + x;
      if (!node[i]) continue;
      for (let k = 0; k < 8; k++) {
        const [dx, dz] = DIRS8[k];
        const nx = x + dx;
        const nz = z + dz;
        if (!ok(nx, nz)) continue;
        const j = nz * W + nx;
        let pass: boolean;
        if (k < 4) {
          // orthogonal: the probes stay inside the two cells, so plain cells only need the step test
          pass = stairs[i] || stairs[j] ? realMove(x, z, dx, dz) : Math.abs(height[i] - height[j]) <= STEP_LIMIT;
        } else {
          // diagonal: the probes sweep the 2x2 block. Conservative: no stairs, all four cells
          // standable and within STEP_LIMIT of each other (then every probe transition is <= the limit)
          const a = (z) * W + nx;
          const b = nz * W + x;
          if (!ok(nx, z) || !ok(x, nz) || stairs[i] || stairs[j] || stairs[a] || stairs[b]) pass = false;
          else {
            const hs = [height[i], height[j], height[a], height[b]];
            pass = Math.max(...hs) - Math.min(...hs) <= STEP_LIMIT;
          }
        }
        if (pass) edges[i] |= 1 << k;
      }
    }

  const door = new Uint8Array(N);
  const doorOf = new Map<number, string>();
  for (const b of L.buildings) {
    const d = doorCell(b);
    if (d.x < 0 || d.z < 0 || d.x >= W || d.z >= D) continue;
    const i = d.z * W + d.x;
    door[i] = Math.max(door[i], isFunctionalKind(b.kind) ? 2 : 1);
    if (!doorOf.has(i)) doorOf.set(i, b.id);
  }

  const sx = Math.min(W - 1, Math.max(0, Math.floor(L.spawn.x)));
  const sz = Math.min(D - 1, Math.max(0, Math.floor(L.spawn.z)));
  const spawnCell = sz * W + sx;
  const reach = new Uint8Array(N);
  if (node[spawnCell]) {
    const q = [spawnCell];
    reach[spawnCell] = 1;
    for (let h = 0; h < q.length; h++) {
      const i = q[h];
      const m = edges[i];
      for (let k = 0; k < 8; k++)
        if (m & (1 << k)) {
          const j = i + DIRS8[k][1] * W + DIRS8[k][0];
          if (!reach[j]) {
            reach[j] = 1;
            q.push(j);
          }
        }
    }
  }
  return { width: W, depth: D, walk, node, edges, reach, height, stairs, door, doorOf, spawnCell, ms: now() - t0 };
}

export const cellX = (g: Pick<NavGraph, 'width'>, i: number): number => i % g.width;
export const cellZ = (g: Pick<NavGraph, 'width'>, i: number): number => (i - (i % g.width)) / g.width;

// ---------------------------------------------------------------- A*

/** Reusable search buffers per graph size. */
interface Buffers {
  g: Float32Array;
  from: Int32Array;
  stamp: Uint32Array;
  closed: Uint32Array;
  gen: number;
  heap: Int32Array;
  heapF: Float32Array;
}
const buffers = new WeakMap<NavGraph, Buffers>();
function buf(nav: NavGraph): Buffers {
  let b = buffers.get(nav);
  const N = nav.width * nav.depth;
  if (!b) buffers.set(nav, (b = { g: new Float32Array(N), from: new Int32Array(N), stamp: new Uint32Array(N), closed: new Uint32Array(N), gen: 0, heap: new Int32Array(N * 8 + 8), heapF: new Float32Array(N * 8 + 8) }));
  return b;
}

/**
 * Shortest path over the graph (octile A*), as cell indices from `from` to `to` inclusive; null if
 * there is none. `extraCost(i)` (>= 0) is added when entering cell i (e.g. cells where NPCs stand).
 */
export function findPath(nav: NavGraph, from: number, to: number, extraCost?: (i: number) => number): number[] | null {
  if (!nav.node[from] || !nav.node[to]) return null;
  if (from === to) return [from];
  const W = nav.width;
  const B = buf(nav);
  const gen = ++B.gen;
  const tx = to % W;
  const tz = (to - tx) / W;
  const hOf = (i: number) => {
    const dx = Math.abs((i % W) - tx);
    const dz = Math.abs((i - (i % W)) / W - tz);
    return Math.max(dx, dz) + (DIAG - 1) * Math.min(dx, dz);
  };
  let n = 0;
  const push = (i: number, f: number) => {
    let k = n++;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (B.heapF[p] <= f) break;
      B.heap[k] = B.heap[p];
      B.heapF[k] = B.heapF[p];
      k = p;
    }
    B.heap[k] = i;
    B.heapF[k] = f;
  };
  const pop = (): number => {
    const top = B.heap[0];
    const li = B.heap[--n];
    const lf = B.heapF[n];
    let k = 0;
    for (;;) {
      let c = 2 * k + 1;
      if (c >= n) break;
      if (c + 1 < n && B.heapF[c + 1] < B.heapF[c]) c++;
      if (B.heapF[c] >= lf) break;
      B.heap[k] = B.heap[c];
      B.heapF[k] = B.heapF[c];
      k = c;
    }
    B.heap[k] = li;
    B.heapF[k] = lf;
    return top;
  };
  B.g[from] = 0;
  B.stamp[from] = gen;
  B.from[from] = -1;
  push(from, hOf(from));
  while (n > 0) {
    const i = pop();
    if (B.closed[i] === gen) continue;
    B.closed[i] = gen;
    if (i === to) break;
    const m = nav.edges[i];
    const gi = B.g[i];
    for (let k = 0; k < 8; k++) {
      if (!(m & (1 << k))) continue;
      const j = i + DIRS8[k][1] * W + DIRS8[k][0];
      if (B.closed[j] === gen) continue;
      const ng = gi + (k < 4 ? 1 : DIAG) + (extraCost ? extraCost(j) : 0);
      if (B.stamp[j] !== gen || ng < B.g[j]) {
        B.stamp[j] = gen;
        B.g[j] = ng;
        B.from[j] = i;
        if (n + 1 >= B.heap.length) return null; // cannot happen (each edge is pushed at most once per improvement)
        push(j, ng + hOf(j));
      }
    }
  }
  if (B.closed[to] !== gen) return null;
  const path: number[] = [];
  for (let i = to; i !== -1; i = B.from[i]) path.push(i);
  return path.reverse();
}

// ---------------------------------------------------------------- distance fields

/**
 * Distance (path length) from every cell to the nearest of `sources` over the graph, following
 * edges in their real direction (cell -> source). Infinity where no source is reachable.
 */
export function distanceField(nav: NavGraph, sources: readonly number[]): Float32Array {
  const W = nav.width;
  const N = W * nav.depth;
  const dist = new Float32Array(N).fill(Infinity);
  // Dijkstra on the reversed graph with a simple binary heap
  const heap: number[] = [];
  const hf: number[] = [];
  const push = (i: number, f: number) => {
    let k = heap.length;
    heap.push(i);
    hf.push(f);
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (hf[p] <= f) break;
      heap[k] = heap[p];
      hf[k] = hf[p];
      k = p;
    }
    heap[k] = i;
    hf[k] = f;
  };
  const pop = (): number => {
    const top = heap[0];
    const li = heap.pop() as number;
    const lf = hf.pop() as number;
    if (heap.length) {
      let k = 0;
      for (;;) {
        let c = 2 * k + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && hf[c + 1] < hf[c]) c++;
        if (hf[c] >= lf) break;
        heap[k] = heap[c];
        hf[k] = hf[c];
        k = c;
      }
      heap[k] = li;
      hf[k] = lf;
    }
    return top;
  };
  for (const s of sources)
    if (nav.node[s]) {
      dist[s] = 0;
      push(s, 0);
    }
  while (heap.length) {
    const f0 = hf[0];
    const c = pop();
    if (f0 > dist[c]) continue;
    const cx = c % W;
    const cz = (c - cx) / W;
    for (let k = 0; k < 8; k++) {
      // predecessor p with an edge p -> c in direction k: p = c - DIRS8[k]
      const px = cx - DIRS8[k][0];
      const pz = cz - DIRS8[k][1];
      if (px < 0 || pz < 0 || px >= W || pz >= nav.depth) continue;
      const p = pz * W + px;
      if (!(nav.edges[p] & (1 << k))) continue;
      const nd = dist[c] + (k < 4 ? 1 : DIAG);
      if (nd < dist[p]) {
        dist[p] = nd;
        push(p, nd);
      }
    }
  }
  return dist;
}

/** Follows a distance field downhill from `from` to a source (cell indices, inclusive); null if unreachable. */
export function descend(nav: NavGraph, field: Float32Array, from: number): number[] | null {
  if (!Number.isFinite(field[from])) return null;
  const W = nav.width;
  const path = [from];
  let i = from;
  while (field[i] > 0) {
    let best = -1;
    let bd = field[i];
    const m = nav.edges[i];
    for (let k = 0; k < 8; k++) {
      if (!(m & (1 << k))) continue;
      const j = i + DIRS8[k][1] * W + DIRS8[k][0];
      const d = field[j] + (k < 4 ? 1 : DIAG);
      if (field[j] < field[i] && d <= bd + 1e-4) {
        bd = d;
        best = j;
      }
    }
    if (best < 0) return null;
    path.push(best);
    i = best;
    if (path.length > W * nav.depth) return null;
  }
  return path;
}

// ---------------------------------------------------------------- smoothing

/**
 * True when a body walking straight from (ax, az) to (bx, bz) keeps every probe on standable,
 * non-stairs ground at exactly the start height (flat open ground: the common shortcut case).
 */
export function straightClear(nav: NavGraph, ax: number, az: number, bx: number, bz: number): boolean {
  const W = nav.width;
  const ci = Math.floor(az) * W + Math.floor(ax);
  const h0 = nav.height[ci];
  if (!Number.isFinite(h0)) return false;
  const len = Math.hypot(bx - ax, bz - az);
  const n = Math.max(1, Math.ceil(len / 0.1));
  const r = NAV_RADIUS;
  for (let s = 0; s <= n; s++) {
    const t = s / n;
    const x = ax + (bx - ax) * t;
    const z = az + (bz - az) * t;
    for (const [px, pz] of PROBE_OFFSETS) {
      const qx = Math.floor(x + px * r);
      const qz = Math.floor(z + pz * r);
      if (qx < 0 || qz < 0 || qx >= W || qz >= nav.depth) return false;
      const q = qz * W + qx;
      // nav.height is NaN on cells nobody can stand on (water, buildings, blocking props)
      if (nav.stairs[q] || !(Math.abs(nav.height[q] - h0) <= 1e-6)) return false;
    }
  }
  return true;
}

/** Cell path -> waypoint list [x0, z0, x1, z1, …] (cell centres), with straight shortcuts over flat open ground. */
export function waypoints(nav: NavGraph, cells: readonly number[], startX: number, startZ: number): number[] {
  const W = nav.width;
  const cx = (i: number) => (i % W) + 0.5;
  const cz = (i: number) => (i - (i % W)) / W + 0.5;
  const out: number[] = [];
  let ax = startX;
  let az = startZ;
  let k = 0;
  // the first cell is where the agent stands: walk to the next ones
  if (cells.length > 1) k = 1;
  while (k < cells.length) {
    let far = k;
    for (let j = k + 1; j < cells.length && j <= k + 12; j++) {
      if (straightClear(nav, ax, az, cx(cells[j]), cz(cells[j]))) far = j;
      else break;
    }
    out.push(cx(cells[far]), cz(cells[far]));
    ax = cx(cells[far]);
    az = cz(cells[far]);
    k = far + 1;
  }
  if (!out.length && cells.length) out.push(cx(cells[0]), cz(cells[0]));
  return out;
}

/**
 * Cells the nav graph reaches from the spawn that real movement (preciseReach `cells`) does not:
 * must be empty (every graph edge is a real move). Returns their indices.
 */
export function navOnlyCells(nav: NavGraph, precise: Uint8Array): number[] {
  const out: number[] = [];
  for (let i = 0; i < nav.reach.length; i++) if (nav.reach[i] && !precise[i]) out.push(i);
  return out;
}
