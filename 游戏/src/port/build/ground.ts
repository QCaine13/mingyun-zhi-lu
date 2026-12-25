// Ground cells, retaining walls / banks, wharf copings, stairs, and the land beyond `land` edges.
import type { Tint, V3 } from '../kit';
import { box } from '../kit';
import type { CellType, PortLayout } from '../layout';
import type { MatKey } from './materials';
import { swayingTree } from './props';
import { cellSeed, rng } from './seed';
import type { PortCtx } from './types';

export const SEABED = -0.6;
/** how far (cells) land continues beyond a `land` edge; matches the water plane margin */
export const LAND_EXTENT = 48;
/** paved ground (quay/cobble/flagstone) continues this many cells past a land edge, then turns to countryside */
const PAVED_RUN = 3;

export type LandType = Exclude<CellType, 'water'>;
/** top material + bank material (null = dressed-stone retaining wall) per ground type */
const GROUND: Record<LandType, { top: MatKey; bank: MatKey | null }> = {
  quay: { top: 'quay', bank: null },
  cobble: { top: 'cobble', bank: null },
  grass: { top: 'grass', bank: 'grassSide' },
  sand: { top: 'sand', bank: 'sandSide' },
  earth: { top: 'earth', bank: 'earthSide' },
  flagstone: { top: 'flagstone', bank: null },
  calcada: { top: 'calcada', bank: null },
  brickpave: { top: 'brickpave', bank: null },
};

/**
 * Grid lookups that see through the edges: a cell beyond a `land` side repeats the nearest edge
 * cell (out to LAND_EXTENT); beyond a `water` side (or past the extent) it is water.
 */
export function edgeLookups(L: PortLayout, country: LandType = 'grass'): { cell(x: number, z: number): CellType; elev(x: number, z: number): number } {
  const W = L.width;
  const D = L.depth;
  const E = L.edges;
  const clampCell = (x: number, z: number): [number, number] | null => {
    if (x < -LAND_EXTENT || z < -LAND_EXTENT || x >= W + LAND_EXTENT || z >= D + LAND_EXTENT) return null;
    if ((x < 0 && E.west !== 'land') || (x >= W && E.east !== 'land') || (z < 0 && E.north !== 'land') || (z >= D && E.south !== 'land')) return null;
    return [Math.min(W - 1, Math.max(0, x)), Math.min(D - 1, Math.max(0, z))];
  };
  const PAVED = new Set<CellType>(['quay', 'cobble', 'flagstone', 'calcada', 'brickpave']);
  const cell = (x: number, z: number): CellType => {
    const c = clampCell(x, z);
    if (!c) return 'water';
    const t = L.ground[c[1]][c[0]];
    // paving stops a few cells past the edge; the countryside continues
    const out = Math.max(-x, x - (W - 1), -z, z - (D - 1));
    return out > PAVED_RUN && PAVED.has(t) ? country : t;
  };
  const elev = (x: number, z: number): number => {
    const c = clampCell(x, z);
    return c && L.ground[c[1]][c[0]] !== 'water' ? L.elevation[c[1]][c[0]] : SEABED;
  };
  return { cell, elev };
}

const SIDES: { dx: number; dz: number; a: (x: number, z: number) => V3; b: (x: number, z: number) => V3; u: V3; f: V3 }[] = [
  { dx: 0, dz: 1, a: (x, z) => [x, 0, z + 1], b: (x, z) => [x + 1, 0, z + 1], u: [1, 0, 0], f: [0, 0, 1] },
  { dx: 0, dz: -1, a: (x, z) => [x + 1, 0, z], b: (x, z) => [x, 0, z], u: [-1, 0, 0], f: [0, 0, -1] },
  { dx: 1, dz: 0, a: (x, z) => [x + 1, 0, z + 1], b: (x, z) => [x + 1, 0, z], u: [0, 0, -1], f: [1, 0, 0] },
  { dx: -1, dz: 0, a: (x, z) => [x, 0, z], b: (x, z) => [x, 0, z + 1], u: [0, 0, 1], f: [-1, 0, 0] },
];

const tintOf = (P: PortCtx, t: LandType) => (t === 'earth' ? P.port.soil : t === 'sand' ? P.port.sand : undefined);
const topOf = (P: PortCtx, t: LandType, h: number) => {
  const c = P.port.cliff;
  return t === 'earth' && c?.above !== undefined && h > c.above ? P.K(c.mat, c.tint) : P.K(GROUND[t].top, tintOf(P, t));
};

/** Side faces of cell (x,z) toward lower neighbours. */
function cellSides(P: PortCtx, x: number, z: number, t: LandType, h: number, coping: boolean): void {
  for (const s of SIDES) {
    const nx = x + s.dx;
    const nz = z + s.dz;
    const nh = P.elev(nx, nz);
    if (nh >= h - 1e-4) continue;
    const nWater = P.cell(nx, nz) === 'water';
    const g = GROUND[t];
    let mat: MatKey;
    let tint: Tint | undefined;
    let v0 = h;
    if (!g.bank || h - nh >= 0.5 - 1e-4 || (t === 'earth' && h > (P.port.cliff?.above ?? Infinity))) {
      const cliff = g.bank && !nWater ? P.port.cliff : undefined;
      mat = cliff?.mat ?? (nWater ? 'wallWet' : 'wallDry');
      tint = cliff?.tint;
      v0 = nWater ? SEABED : h;
    } else {
      mat = g.bank;
      tint = tintOf(P, t);
    }
    const A = s.a(x, z);
    const B = s.b(x, z);
    P.K(mat, tint).quadW([A[0], nh, A[2]], [B[0], nh, B[2]], [B[0], h, B[2]], [A[0], h, A[2]], s.u, [0, 1, 0], 0, v0, s.f, [0.62, 0.62, 1, 1]);
    if (coping && nWater && !g.bank) {
      const lip = 0.06;
      const inset = 0.3;
      const over = 0.06;
      const Q = P.K('quay');
      if (s.dz === 1) box(Q, [x, h - 0.12, z + 1 - inset], [x + 1, h + lip, z + 1 + over], { skip: { nx: true, px: true } });
      if (s.dz === -1) box(Q, [x, h - 0.12, z - over], [x + 1, h + lip, z + inset], { skip: { nx: true, px: true } });
      if (s.dx === 1) box(Q, [x + 1 - inset, h - 0.12, z], [x + 1 + over, h + lip, z + 1], { skip: { nz: true, pz: true } });
      if (s.dx === -1) box(Q, [x - over, h - 0.12, z], [x + inset, h + lip, z + 1], { skip: { nz: true, pz: true } });
    }
  }
}

export function buildGround(P: PortCtx, isBuilding: (x: number, z: number) => boolean): void {
  const L = P.L;
  const W = L.width;
  const D = L.depth;
  const occluder = (x: number, z: number, h: number) => isBuilding(x, z) || (P.cell(x, z) !== 'water' && P.elev(x, z) > h + 0.2);

  // in-grid cells: per cell, with corner AO
  for (let z = 0; z < D; z++)
    for (let x = 0; x < W; x++) {
      const t = L.ground[z][x];
      if (t === 'water') continue;
      const h = P.elev(x, z);
      if (!isBuilding(x, z)) {
        const ao = (cx: number, cz: number) => {
          let n = 0;
          for (const [ox, oz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) if (occluder(cx + ox, cz + oz, h)) n++;
          return Math.max(0.5, 1 - 0.24 * n);
        };
        topOf(P, t, h).quadW([x, h, z + 1], [x + 1, h, z + 1], [x + 1, h, z], [x, h, z], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0], [ao(x, z + 1), ao(x + 1, z + 1), ao(x + 1, z), ao(x, z)]);
      } else {
        // floor under the footprint, just below anything the building puts there: normally never
        // seen, but the play-mode cut-away can look through a building near the player's feet
        const f = h - 0.02;
        topOf(P, t, h).quadW([x, f, z + 1], [x + 1, f, z + 1], [x + 1, f, z], [x, f, z], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0], [0.6, 0.6, 0.6, 0.6]);
      }
      cellSides(P, x, z, t, h, true);
    }

  // land beyond `land` edges: merged runs of equal (type, height) per row, no AO
  if (!Object.values(L.edges).includes('land')) return;
  const E = LAND_EXTENT;
  for (let z = -E; z < D + E; z++) {
    let x = -E;
    while (x < W + E) {
      if (x >= 0 && x < W && z >= 0 && z < D) {
        x = W;
        continue;
      }
      const t = P.cell(x, z);
      const h = P.elev(x, z);
      let x1 = x + 1;
      const stop = z >= 0 && z < D && x < 0 ? 0 : W + E;
      while (x1 < stop && P.cell(x1, z) === t && P.elev(x1, z) === h) x1++;
      if (t !== 'water') {
        topOf(P, t, h).quadW([x, h, z + 1], [x1, h, z + 1], [x1, h, z], [x, h, z], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
        for (let k = x; k < x1; k++) cellSides(P, k, z, t, h, false);
      }
      x = x1;
    }
  }
}

/** Deterministic tree scatter on soft ground beyond land edges (kept clear of the grid border). */
export function scatterWildTrees(P: PortCtx): void {
  const L = P.L;
  const sprites = P.port.wildTrees;
  if (!sprites.length || !Object.values(L.edges).includes('land')) return;
  const W = L.width;
  const D = L.depth;
  const R = 22;
  for (let z = -R; z < D + R; z++)
    for (let x = -R; x < W + R; x++) {
      if (x >= -2 && x < W + 2 && z >= -2 && z < D + 2) continue;
      const t = P.cell(x, z);
      if (t !== 'grass' && t !== 'earth' && t !== 'sand') continue;
      const r = rng(cellSeed(x, z, 77));
      if (r() > (t === 'sand' ? 0.025 : 0.07)) continue;
      let wet = false;
      for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (P.cell(x + ox, z + oz) === 'water') wet = true;
      if (wet) continue;
      const sprite = sprites[Math.floor(r() * sprites.length)];
      swayingTree(P, x + 0.3 + r() * 0.4, z + 0.3 + r() * 0.4, P.elev(x, z), sprite, r() < 0.5);
    }
}

/** Stairs: four solid steps per cell. */
export function buildStairs(P: PortCtx): void {
  for (const s of P.L.stairs) {
    const base = P.elev(s.x, s.z);
    const n = 4;
    for (let i = 0; i < n; i++) {
      const top = base + ((i + 1) * s.height) / n;
      const f = i / n;
      const x0 = s.x;
      const z0 = s.z;
      let min: V3;
      let max: V3;
      if (s.rise === '+x') [min, max] = [[x0 + f, base, z0], [x0 + 1, top, z0 + 1]];
      else if (s.rise === '-x') [min, max] = [[x0, base, z0], [x0 + 1 - f, top, z0 + 1]];
      else if (s.rise === '+z') [min, max] = [[x0, base, z0 + f], [x0 + 1, top, z0 + 1]];
      else [min, max] = [[x0, base, z0], [x0 + 1, top, z0 + 1 - f]];
      box(P.K('quay'), min, max, { shadeBottom: 0.7, v0: top });
    }
  }
}
