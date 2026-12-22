// Walk map + character movement, derived purely from a PortLayout.
// Plain-node importable: erasable TS only, no three.js / DOM (unit-tested with node --test).
import { propFootprint, type PortLayout, type Stairs } from './layout.ts';
import { blocksCells } from './styles.ts';

/** Max height change one ground probe may see over one movement substep. */
export const STEP_LIMIT = 0.3;
/** Longest movement substep (world units). Stairs are at most 1.0 high over one cell, so a probe never changes by more than 0.05 per substep on them. */
export const MAX_SUBSTEP = 0.05;
/** Ground probes relative to the character centre: corners of a 2r x 1.2r box + the centre. */
export const PROBE_OFFSETS: readonly (readonly [number, number])[] = [
  [-1, -0.6],
  [1, -0.6],
  [-1, 0.6],
  [1, 0.6],
  [0, 0],
];

export interface Walkable {
  /** ground height at a world point, or null if not walkable */
  heightAt(x: number, z: number): number | null;
}

export interface WalkMap extends Walkable {
  /** true for water cells and everything outside the grid */
  isWater(cx: number, cz: number): boolean;
}

/**
 * Same rules as buildPort's walk map: water / outside the grid, building footprints and every cell
 * of a cell / rect prop with the `blocks` trait (styles.ts blocksCells) are not walkable (wall,
 * roof and span props occupy no cell); stairs interpolate linearly from their
 * base elevation to base + height along their rise direction.
 */
export function makeWalkMap(L: PortLayout): WalkMap {
  const W = L.width;
  const D = L.depth;
  const inGrid = (x: number, z: number) => x >= 0 && z >= 0 && x < W && z < D;
  const blocked = new Uint8Array(W * D);
  for (const b of L.buildings)
    for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) if (inGrid(x, z)) blocked[z * W + x] = 1;
  for (const p of L.props) {
    const f = blocksCells(p.type) ? propFootprint(p) : null;
    if (f) for (let z = f.z; z < f.z + f.d; z++) for (let x = f.x; x < f.x + f.w; x++) if (inGrid(x, z)) blocked[z * W + x] = 1;
  }
  const stairsAt = new Map<number, Stairs>();
  for (const s of L.stairs) stairsAt.set(s.z * W + s.x, s);
  const isWater = (cx: number, cz: number) => !inGrid(cx, cz) || L.ground[cz][cx] === 'water';
  const heightAt = (x: number, z: number): number | null => {
    const cx = Math.floor(x);
    const cz = Math.floor(z);
    if (isWater(cx, cz) || blocked[cz * W + cx]) return null;
    const base = L.elevation[cz][cx];
    const s = stairsAt.get(cz * W + cx);
    if (!s) return base;
    const fx = x - cx;
    const fz = z - cz;
    const f = s.rise === '+x' ? fx : s.rise === '-x' ? 1 - fx : s.rise === '+z' ? fz : 1 - fz;
    return base + s.height * f;
  };
  return { heightAt, isWater };
}

export interface Body {
  x: number;
  y: number;
  z: number;
  radius: number;
}

/**
 * One movement step (pure: returns the new position). The move is split into substeps of at most
 * MAX_SUBSTEP; each substep is axis-separated (x then z) and accepted only if every ground probe
 * stays walkable and changes height by at most STEP_LIMIT relative to the same probe before the
 * substep. Comparing each probe with itself (instead of with the character's centre height of the
 * previous frame) makes climbability independent of frame rate and of the probe offsets: any
 * continuous slope up to STEP_LIMIT / MAX_SUBSTEP (6) is climbable, any ledge > STEP_LIMIT is not.
 * Other bodies block a substep that would overlap them and bring the two closer.
 */
export function stepMove(body: Body, dx: number, dz: number, world: Walkable, others: readonly Body[] = []): { x: number; y: number; z: number } {
  const r = body.radius;
  let x = body.x;
  let z = body.z;
  const len = Math.hypot(dx, dz);
  const n = Math.max(1, Math.ceil(len / MAX_SUBSTEP - 1e-9));
  const sx = dx / n;
  const sz = dz / n;
  const ok = (ox: number, oz: number, nx: number, nz: number): boolean => {
    const h0c = world.heightAt(ox, oz);
    for (const [px, pz] of PROBE_OFFSETS) {
      const h = world.heightAt(nx + px * r, nz + pz * r);
      if (h === null) return false;
      // a probe that is currently off the walkable area (e.g. after a teleport) compares with the centre
      const h0 = world.heightAt(ox + px * r, oz + pz * r) ?? h0c ?? body.y;
      if (Math.abs(h - h0) > STEP_LIMIT) return false;
    }
    for (const o of others) {
      if (o === body) continue;
      const d2 = (o.x - nx) ** 2 + (o.z - nz) ** 2;
      const now = (o.x - ox) ** 2 + (o.z - oz) ** 2;
      if (d2 < (o.radius + r) ** 2 && d2 < now) return false;
    }
    return true;
  };
  for (let i = 0; i < n; i++) {
    if (sx !== 0 && ok(x, z, x + sx, z)) x += sx;
    if (sz !== 0 && ok(x, z, x, z + sz)) z += sz;
  }
  const h = world.heightAt(x, z);
  return { x, y: h ?? body.y, z };
}

/** Sub-positions per cell axis used by preciseReach (4 => positions at 0.125, 0.375, … of a cell). */
export const PRECISE_SUBDIV = 4;
/** Hero body radius used by preciseReach (src/character.ts). */
export const HERO_RADIUS = 0.3;

export interface PreciseReach {
  /** per cell (z * width + x): 1 if real movement reaches any sub-position of the cell from the spawn */
  cells: Uint8Array;
  /** sub-positions visited (for cost reporting) */
  positions: number;
}

/**
 * Reachability with the game's own movement: flood fill from the spawn over a grid of
 * PRECISE_SUBDIV x PRECISE_SUBDIV positions per cell, moving between 4-neighbouring positions with
 * stepMove (body radius HERO_RADIUS, no other bodies); a move counts only if the body ends exactly
 * on the target position. A cell is reached when any of its positions is. Slower than the
 * analyzer's cell graph, but it sees what the cell graph cannot: probes that clip a ledge or a prop,
 * stairs that cannot be entered sideways, gaps narrower than the body.
 */
export function preciseReach(L: PortLayout, walk: WalkMap = makeWalkMap(L)): PreciseReach {
  const S = PRECISE_SUBDIV;
  const W = L.width;
  const GW = W * S;
  const GD = L.depth * S;
  const pos = (i: number) => (i + 0.5) / S;
  const seen = new Uint8Array(GW * GD);
  const cells = new Uint8Array(W * L.depth);
  const sgx = Math.min(GW - 1, Math.max(0, Math.floor(L.spawn.x * S)));
  const sgz = Math.min(GD - 1, Math.max(0, Math.floor(L.spawn.z * S)));
  const start = sgz * GW + sgx;
  if (walk.heightAt(pos(sgx), pos(sgz)) === null) return { cells, positions: 0 };
  const q = [start];
  seen[start] = 1;
  const body: Body = { x: 0, y: 0, z: 0, radius: HERO_RADIUS };
  const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let h = 0; h < q.length; h++) {
    const gx = q[h] % GW;
    const gz = (q[h] - gx) / GW;
    cells[Math.floor(gz / S) * W + Math.floor(gx / S)] = 1;
    const x = pos(gx);
    const z = pos(gz);
    const y = walk.heightAt(x, z);
    if (y === null) continue;
    for (const [dx, dz] of DIRS) {
      const nx = gx + dx;
      const nz = gz + dz;
      if (nx < 0 || nz < 0 || nx >= GW || nz >= GD) continue;
      const k = nz * GW + nx;
      if (seen[k]) continue;
      body.x = x;
      body.z = z;
      body.y = y;
      const p = stepMove(body, dx / S, dz / S, walk);
      if (Math.abs(p.x - pos(nx)) < 1e-6 && Math.abs(p.z - pos(nz)) < 1e-6) {
        seen[k] = 1;
        q.push(k);
      }
    }
  }
  return { cells, positions: q.length };
}
