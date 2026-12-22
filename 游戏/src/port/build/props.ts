// Cell props. Style-dependent props (lamps, fortifications, gates, balustrades, fountains, wells,
// jars, tree species) are delegated to the port-level style kit; ships live in ships.ts.
import { type Geo, type Tint, type V3, box, cylinder, norm } from '../kit';
import { FLAME_FRAMES, FLAME_H, FLAME_W, WATER_FRAMES } from '../../art/flipbooks';
import { adecal, asz } from './common';
import { AWNING_FLUTTER, FLAG_FLUTTER, TREE_SWAY } from './motion';
import { type ArchProfile, type MerlonShape, archBay, archMaxHalf, archPoints, facesOf, fbox, fp, merlons } from './geom';
import type { CellProp, Prop } from '../layout';
import { propOccluderHeight, propTraits } from '../styles';
import type { MatKey } from './materials';
import { cellSeed, rng } from './seed';
import type { PortCtx, Surface } from './types';

const CRATE = 0.75; // 12 texels

export function buildProp(P: PortCtx, p: Prop): void {
  const cx = p.x + 0.5;
  const cz = p.z + 0.5;
  const h = P.elev(p.x, p.z);
  const S = P.port;
  switch (p.type) {
    case 'lantern':
      S.lantern(P, cx, cz, h);
      break;
    case 'crate':
      for (let k = 0; k < (p.stack ?? 1); k++) {
        const j = k * 0.07 * (k % 2 ? 1 : -1);
        box(P.K('crate'), [cx - CRATE / 2 + j, h + k * CRATE, cz - CRATE / 2 - j], [cx + CRATE / 2 + j, h + (k + 1) * CRATE, cz + CRATE / 2 - j], { uv: 'decal', shadeBottom: k === 0 ? 0.7 : 0.85 });
      }
      break;
    case 'barrel':
      cylinder(P.K('barrelSide'), P.K('barrelLid'), cx, cz, h, h + 0.75, 2 / (2 * Math.PI), 12, 'decal', 0.75);
      break;
    case 'bollard':
      cylinder(P.K('iron'), P.K('iron'), cx, cz, h, h + 0.42, 0.15, 10);
      cylinder(P.K('iron'), P.K('iron'), cx, cz, h + 0.42, h + 0.5, 0.2, 10);
      break;
    case 'tree':
      swayingTree(P, cx, cz, h, S.treeSprite(p.variant ?? 0), (cellSeed(p.x, p.z) & 1) === 1);
      break;
    case 'stall':
      if (S.stall) S.stall(P, cx, cz, h);
      else buildStall(P, cx, cz, h, p.awning === 'red' ? 'awningRed' : p.awning === 'blue' ? 'awningBlue' : 'awningGreen');
      break;
    case 'wall':
      S.cityWall(P, p.x, p.z, h);
      break;
    case 'tower':
      S.tower(P, p.x, p.z, h);
      towerFlag(P, cx, cz, h);
      break;
    case 'fountain':
      S.fountain(P, cx, cz, h);
      break;
    case 'well':
      S.well(P, cx, cz, h);
      break;
    case 'jars':
      S.jars(P, cx, cz, h, cellSeed(p.x, p.z, 3));
      break;
    case 'balustrade':
      S.balustrade(P, p.x, p.z, h);
      break;
    case 'gate':
      S.gate(P, p.x, p.z, h);
      break;
  }
}

function buildStall(P: PortCtx, cx: number, cz: number, h: number, awn: MatKey): void {
  const T = P.K('timber');
  const hw = 0.62;
  const front = cz + 0.42;
  const back = cz - 0.42;
  for (const [x, z, top] of [[cx - hw, front, 1.75], [cx + hw, front, 1.75], [cx - hw, back, 2.15], [cx + hw, back, 2.15]] as const)
    box(T, [x - 0.05, h, z - 0.05], [x + 0.05, h + top, z + 0.05]);
  box(P.K('deck'), [cx - hw + 0.02, h + 0.78, cz - 0.3], [cx + hw - 0.02, h + 0.88, cz + 0.38], { skip: { bottom: false } });
  box(P.K('clapboard'), [cx - hw + 0.04, h, cz - 0.28], [cx + hw - 0.04, h + 0.78, cz + 0.34], { v0: h + 0.78 });
  cylinder(P.K('barrelSide'), P.K('barrelLid'), cx - 0.3, cz + 0.05, h + 0.88, h + 1.2, 0.14, 8, 'decal', 0.75);
  cylinder(P.K('barrelSide'), P.K('barrelLid'), cx + 0.25, cz - 0.05, h + 0.88, h + 1.15, 0.12, 8, 'decal', 0.75);
  const yb = h + 2.2;
  const yf = h + 1.78;
  const zb = back - 0.12;
  const zf = front + 0.32;
  const slope = norm([0, yb - yf, zb - zf]);
  const v0 = yf * slope[1] + zf * slope[2];
  // the canvas lifts and drops from its fixed back edge; the valance (lowest, farthest) swings most
  P.kit.animated({ kind: 'flutter', pivot: [cx, yb, zb], along: norm([0, yf - 0.3 - yb, zf - zb]), normal: norm([0, 0.8, 0.6]), amplitude: AWNING_FLUTTER, frequency: 0.55, followsWind: true }, () => {
    const A = P.K(awn);
    A.quadW([cx - hw - 0.15, yf, zf], [cx + hw + 0.15, yf, zf], [cx + hw + 0.15, yb, zb], [cx - hw - 0.15, yb, zb], [1, 0, 0], slope, 0, v0, [0, 1, 0.3]);
    A.quadW([cx - hw - 0.15, yf - 0.3, zf], [cx + hw + 0.15, yf - 0.3, zf], [cx + hw + 0.15, yf, zf], [cx - hw - 0.15, yf, zf], [1, 0, 0], [0, 1, 0], 0, yf - 0.3, [0, 0, 1]);
  });
}

/**
 * A tree whose crown sways about the foot of its trunk (G3 animated layer). P.tree emits the crossed
 * billboard quads; inside the scope they land in the animated 'trees' builder.
 */
export function swayingTree(P: PortCtx, x: number, z: number, y: number, sprite: Parameters<PortCtx['tree']>[3], flip = false): void {
  P.kit.animated({ kind: 'sway', pivot: [x, y, z], axis: [0, 0, 1], amplitude: TREE_SWAY, frequency: 0.22, followsWind: true }, () => P.tree(x, z, y, sprite, flip));
}


/**
 * A prop that is part of a fortification line: a cell prop whose occluder trait is at least wall
 * height (curtain walls, towers, gates — and any future piece with the same traits).
 */
export const isFortification = (q: CellProp | undefined): boolean => {
  if (!q) return false;
  const t = propTraits(q.type);
  return t.footprint === 'cell' && t.occluderHeight !== null && t.occluderHeight >= 3;
};

/** Neighbour mask for joining fortification pieces: which of N/S/E/W hold a fortification prop or a building. */
export function wallLinks(P: PortCtx, x: number, z: number): { n: boolean; s: boolean; e: boolean; w: boolean } {
  const joins = (cx: number, cz: number) => isFortification(P.propAt(cx, cz)) || P.buildingAt(cx, cz) !== undefined;
  return { n: joins(x, z - 1), s: joins(x, z + 1), e: joins(x + 1, z), w: joins(x - 1, z) };
}

// ---------------- shared fortification / clutter builders (styles pass materials + merlon shape) ----------------
/** Fortification piece: a thick curtain wall joining neighbouring wall/tower/building cells. */
export function curtainWall(P: PortCtx, x: number, z: number, h: number, mat: Surface, shape: 'square' | 'stepped', height = 3.4): void {
  const L = wallLinks(P, x, z);
  const t = 0.42;
  const cx = x + 0.5;
  const cz = z + 0.5;
  const G = P.K(mat.mat, mat.tint);
  const top = h + height;
  const ns = L.n || L.s;
  const ew = L.e || L.w || !ns;
  const parts: [number, number, number, number][] = [[cx - t, cz - t, cx + t, cz + t]];
  if (L.e || (ew && !L.w && !ns)) parts.push([cx + t, cz - t, x + 1, cz + t]);
  if (L.w || (ew && !L.e && !ns)) parts.push([x, cz - t, cx - t, cz + t]);
  if (L.n) parts.push([cx - t, z, cx + t, cz - t]);
  if (L.s) parts.push([cx - t, cz + t, cx + t, z + 1]);
  for (const [a, b, c2, d] of parts) {
    box(G, [a, h - 0.3, b], [c2, top, d], { v0: h, shadeBottom: 0.6 });
    // battered foot
    box(G, [a - (a === x ? 0 : 0.08), h - 0.3, b - (b === z ? 0 : 0.08)], [c2 + (c2 === x + 1 ? 0 : 0.08), h + 0.55, d + (d === z + 1 ? 0 : 0.08)], { v0: h, shadeBottom: 0.6 });
  }
  const mw = 0.32;
  const mh = 0.42;
  if (ew) {
    const xa = L.w ? x : cx - t;
    const xb = L.e ? x + 1 : cx + t;
    merlons(G, [xa + 0.02, 0, cz + t - 0.09], [xb - 0.02, 0, cz + t - 0.09], top, 0.18, mw, mh, shape);
    merlons(G, [xa + 0.02, 0, cz - t + 0.09], [xb - 0.02, 0, cz - t + 0.09], top, 0.18, mw, mh, shape);
  }
  if (ns) {
    const za = L.n ? z : cz - t;
    const zb = L.s ? z + 1 : cz + t;
    merlons(G, [cx + t - 0.09, 0, za + 0.02], [cx + t - 0.09, 0, zb - 0.02], top, 0.18, mw, mh, shape);
    merlons(G, [cx - t + 0.09, 0, za + 0.02], [cx - t + 0.09, 0, zb - 0.02], top, 0.18, mw, mh, shape);
  }
}

/** Square wall tower slightly larger than its cell, with slits and merlons. */
export function wallTower(P: PortCtx, x: number, z: number, h: number, mat: Surface, shape: 'square' | 'stepped', height = 4.6, slit = 'ar.slit'): void {
  const G = P.K(mat.mat, mat.tint);
  const o = 0.16;
  const top = h + height;
  box(G, [x - o, h - 0.3, z - o], [x + 1 + o, top, z + 1 + o], { v0: h, shadeBottom: 0.6 });
  box(G, [x - o - 0.08, top - 0.12, z - o - 0.08], [x + 1 + o + 0.08, top, z + 1 + o + 0.08], { skip: { bottom: false } });
  for (const [a, b] of [[[x - o - 0.08, z + 1 + o - 0.05], [x + 1 + o + 0.08, z + 1 + o - 0.05]], [[x - o - 0.08, z - o + 0.05], [x + 1 + o + 0.08, z - o + 0.05]]] as const)
    merlons(G, [a[0], 0, a[1]], [b[0], 0, b[1]], top, 0.2, 0.3, 0.45, shape);
  for (const [a, b] of [[[x - o + 0.05, z - o + 0.2], [x - o + 0.05, z + 1 + o - 0.2]], [[x + 1 + o - 0.05, z - o + 0.2], [x + 1 + o - 0.05, z + 1 + o - 0.2]]] as const)
    merlons(G, [a[0], 0, a[1]], [b[0], 0, b[1]], top, 0.2, 0.3, 0.45, shape);
  for (const y of [h + 1.6, h + 3.2]) adecal(P.K('open'), [x + 0.5, y, z + 1 + o], [0, 0, 1], slit);
}

/** Terracotta storage jars (amphora-like). */
export function jars(P: PortCtx, cx: number, cz: number, h: number, seed: number, tint: Tint = [1.2, 0.68, 0.5]): void {
  const r = rng(seed);
  const n = 2 + Math.floor(r() * 2);
  const G = P.K('adobe', tint);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r();
    const x = cx + Math.cos(a) * 0.22;
    const z = cz + Math.sin(a) * 0.2;
    const s = 0.75 + r() * 0.35;
    cylinder(G, G, x, z, h, h + 0.12 * s, 0.1 * s, 7);
    cylinder(G, G, x, z, h + 0.12 * s, h + 0.48 * s, 0.17 * s, 7);
    cylinder(G, G, x, z, h + 0.48 * s, h + 0.6 * s, 0.12 * s, 7);
    cylinder(G, G, x, z, h + 0.6 * s, h + 0.7 * s, 0.07 * s, 6);
  }
}


// ---------------- gate arch ----------------
export interface GateLook {
  mat: Surface;
  /** arch dressing (voussoirs / stucco frame) */
  trim: Surface;
  profile: ArchProfile;
  height: number;
  merlon: MerlonShape;
  /** extra dressing on both faces (arms, alfiz frame...), given the face and the arch's centre/half-width/crown */
  dress?: (P: PortCtx, f: ReturnType<typeof facesOf>['south'], tc: number, hw: number, crown: number, h: number, back: boolean) => void;
  /** tint of the braziers' iron (brass for the Arabian kit) */
  brazier?: Tint;
}

const IRON_TINT: Tint = [1, 1, 1];

/**
 * A wall brazier (cresset): a bracket from the face, an iron bowl, a flipbook flame (two crossed
 * cards, emissive: embers by day, a full flame once the lanterns are lit) and a few sparks. No light
 * of its own: emissive + bloom only.
 */
export function brazier(P: PortCtx, f: ReturnType<typeof facesOf>['south'], t: number, y: number, tint: Tint): void {
  const I = P.K('iron', tint);
  const out = 0.32;
  // bracket: a horizontal arm and a diagonal strut
  fbox(I, f, t - 0.03, t + 0.03, y - 0.04, y + 0.02, 0, out);
  fbox(I, f, t - 0.025, t + 0.025, y - 0.42, y - 0.04, 0, 0.05);
  const c = fp(f, t, y, out);
  // bowl: a flared iron cup on the arm's end
  cylinder(I, I, c[0], c[2], y, y + 0.08, 0.09, 6);
  cylinder(I, null, c[0], c[2], y + 0.08, y + 0.2, 0.17, 8);
  const fw = FLAME_W / 16;
  const fh = FLAME_H / 16;
  const y0 = y + 0.08;
  P.kit.animated({ kind: 'flipbook', pivot: [c[0], y0, c[2]], frames: FLAME_FRAMES, fps: 9 }, () => {
    const G = P.K('flame');
    const u1 = 1 / FLAME_FRAMES;
    const uv = [[0, 0], [u1, 0], [u1, 1], [0, 1]] as const;
    G.quad([c[0] - fw / 2, y0, c[2]], [c[0] + fw / 2, y0, c[2]], [c[0] + fw / 2, y0 + fh, c[2]], [c[0] - fw / 2, y0 + fh, c[2]], uv, [0, 0, 1]);
    G.quad([c[0], y0, c[2] + fw / 2], [c[0], y0, c[2] - fw / 2], [c[0], y0 + fh, c[2] - fw / 2], [c[0], y0 + fh, c[2] + fw / 2], uv, [1, 0, 0]);
  });
  P.kit.emit({ at: [c[0], y0 + fh * 0.8, c[2]], kind: 'sparks', rate: 4 });
}

const NOOP: Geo = { quad() {}, tri() {}, quadW() {}, triW() {} };

/**
 * Walk-through gate filling cells of a wall line. Its passage runs perpendicular to the wall run
 * (taken from the neighbouring fortification cells); a run of adjacent gate cells makes one wider
 * arch, built by the run's first cell. The passage clears 2.65 units at its narrowest.
 */
export function gateArch(P: PortCtx, x: number, z: number, h: number, look: GateLook): void {
  const isGate = (cx: number, cz: number) => P.propAt(cx, cz)?.type === 'gate';
  const L = wallLinks(P, x, z);
  // wall runs along x (passage along z) unless the fortification neighbours are only north/south
  const alongX = (L.e || L.w) || !(L.n || L.s);
  const [dx, dz] = alongX ? [1, 0] : [0, 1];
  if (isGate(x - dx, z - dz)) return; // not the first cell of the run
  let n = 1;
  while (isGate(x + dx * n, z + dz * n)) n++;
  const pier = 0.45;
  // gatehouse rectangle: the run's cells, piers reaching into the neighbouring wall cells, 0.1 proud of the wall faces
  const x0 = alongX ? x - pier : x - 0.1;
  const x1 = alongX ? x + n + pier : x + 1.1;
  const z0 = alongX ? z - 0.1 : z - pier;
  const z1 = alongX ? z + 1.1 : z + n + pier;
  const F = facesOf(x0, z0, x1, z1);
  const front = alongX ? F.south : F.east;
  const back = alongX ? F.north : F.west;
  const depth = alongX ? z1 - z0 : x1 - x0;
  const top = h + look.height;
  const G = P.K(look.mat.mat, look.mat.tint);
  const Tr = P.K(look.trim.mat, look.trim.tint);
  const span = front.len;
  const tc = span / 2;
  const hw = (n + 0.2) / 2; // opening half-width: 0.1 wider than the walkable cells on each side (the hero sprite is ~1 unit wide)
  const rise = archPoints(look.profile, hw).at(-1)?.[1] ?? hw;
  // the passage clears 2.65 at the crown and at least 1.75 at the jambs' springing line
  const spring = h + Math.max(1.75, 2.65 - rise * 0.35);
  // piers, full depth: up to the springing line at the jambs, above it outside the arch's widest point
  const R = archMaxHalf(look.profile, hw);
  for (const [a, b, c2, d] of [[0, tc - hw, tc - R, 0], [tc + hw, span, span, tc + R]] as const) {
    fbox(G, front, Math.min(a, b), Math.max(a, b), h - 0.3, spring, -depth, 0, { v0: h, shadeBottom: 0.6 });
    fbox(G, front, Math.min(c2, d), Math.max(c2, d), spring, top, -depth, 0, { v0: h });
  }
  // front + back spandrels, one vault soffit
  archBay(G, Tr, front, tc, hw, R, spring, top, -depth, 0, look.profile, h);
  const tb = back.len - tc;
  archBay(G, NOOP, back, tb, hw, R, spring, top, -0.001, 0, look.profile, h);
  // impost blocks
  for (const t of [tc - hw, tc + hw]) fbox(Tr, front, t - 0.05, t + 0.05, spring - 0.14, spring, -depth - 0.02, 0.02);
  // roof deck + parapet cap + merlons on both long edges
  const Rf = P.K(look.mat.mat, look.mat.tint);
  Rf.quadW(fp(front, 0, top, -depth), fp(front, span, top, -depth), fp(front, span, top, 0), fp(front, 0, top, 0), front.u, front.n, 0, 0, [0, 1, 0]);
  fbox(Tr, front, -0.06, span + 0.06, top - 0.16, top - 0.04, -depth - 0.06, 0.06, { skip: { bottom: false } });
  const e0 = fp(front, 0.05, 0, -0.1);
  const e1 = fp(front, span - 0.05, 0, -0.1);
  merlons(G, e0, e1, top, 0.2, 0.32, 0.45, look.merlon);
  merlons(G, fp(front, 0.05, 0, -depth + 0.1), fp(front, span - 0.05, 0, -depth + 0.1), top, 0.2, 0.32, 0.45, look.merlon);
  const pts = archPoints(look.profile, hw);
  const crown = spring + pts[pts.length - 1][1];
  look.dress?.(P, front, tc, hw, crown, h, false);
  look.dress?.(P, back, tb, hw, crown, h, true);
  // a brazier on each side of the arch, on both faces
  for (const [f, t] of [[front, tc], [back, tb]] as const)
    for (const sg of [-1, 1]) brazier(P, f, t + sg * (R + 0.42), h + 2.05, look.brazier ?? IRON_TINT);
}

// ---------------- balustrade ----------------
export interface BalustradeLook {
  /** posts, plinth and rail */
  stone: Surface;
  /** what fills between plinth and rail: 'balusters' (turned stone) or a panel material */
  infill: 'balusters' | Surface;
}

/**
 * Low parapet (~0.9). It stands along every side of its cell that drops away (a neighbour 0.5+
 * lower, or water), so a run of them follows a terrace or quay edge; otherwise it runs through the
 * cell centre toward neighbouring balustrades / walls / buildings. Free ends get a terminal post.
 */
export function balustrade(P: PortCtx, x: number, z: number, h: number, look: BalustradeLook): void {
  const same = (cx: number, cz: number) => P.propAt(cx, cz)?.type === 'balustrade';
  const joins = (cx: number, cz: number) => same(cx, cz) || isFortification(P.propAt(cx, cz)) || P.buildingAt(cx, cz) !== undefined;
  const drops = (cx: number, cz: number) => P.cell(cx, cz) === 'water' || P.elev(cx, cz) < h - 0.45;
  const S = P.K(look.stone.mat, look.stone.tint);
  const H = 0.9;
  const inset = 0.16;
  // segments as [ax, az, bx, bz] (cell-local line) + whether each end is free
  const segs: { a: [number, number]; b: [number, number]; freeA: boolean; freeB: boolean }[] = [];
  const dir = [
    { side: 'n', ox: 0, oz: -1 },
    { side: 's', ox: 0, oz: 1 },
    { side: 'e', ox: 1, oz: 0 },
    { side: 'w', ox: -1, oz: 0 },
  ] as const;
  const edge = dir.filter((d) => drops(x + d.ox, z + d.oz));
  if (edge.length) {
    for (const d of edge) {
      // a line parallel to the dropping side, `inset` inside the cell; it runs the full cell so that
      // neighbours on the same edge meet, and stops at the inset line of a perpendicular edge
      if (d.oz !== 0) {
        const zz = d.oz < 0 ? z + inset : z + 1 - inset;
        const wEdge = edge.some((e) => e.ox < 0);
        const eEdge = edge.some((e) => e.ox > 0);
        const ax = wEdge ? x + inset : x;
        const bx = eEdge ? x + 1 - inset : x + 1;
        segs.push({ a: [ax, zz], b: [bx, zz], freeA: !wEdge && !joins(x - 1, z), freeB: !eEdge && !joins(x + 1, z) });
      } else {
        const xx = d.ox < 0 ? x + inset : x + 1 - inset;
        const nEdge = edge.some((e) => e.oz < 0);
        const sEdge = edge.some((e) => e.oz > 0);
        const az = nEdge ? z + inset : z;
        const bz = sEdge ? z + 1 - inset : z + 1;
        segs.push({ a: [xx, az], b: [xx, bz], freeA: !nEdge && !joins(x, z - 1), freeB: !sEdge && !joins(x, z + 1) });
      }
    }
  } else {
    const n = joins(x, z - 1);
    const s = joins(x, z + 1);
    const e = joins(x + 1, z);
    const w = joins(x - 1, z);
    const cx = x + 0.5;
    const cz = z + 0.5;
    if (e || w || !(n || s)) segs.push({ a: [w ? x : cx - 0.5 + (e || w ? 0.35 : 0), cz], b: [e ? x + 1 : cx + 0.5 - (e || w ? 0.35 : 0), cz], freeA: !w, freeB: !e });
    if (n || s) segs.push({ a: [cx, n ? z : cz], b: [cx, s ? z + 1 : cz], freeA: !n, freeB: !s });
  }
  for (const sg of segs) {
    const [ax, az] = sg.a;
    const [bx, bz] = sg.b;
    const alongX = Math.abs(bx - ax) > Math.abs(bz - az);
    const len = alongX ? bx - ax : bz - az;
    if (len < 0.05) continue;
    const t = 0.18; // half depth of plinth / rail
    const B = (u0: number, u1: number, y0: number, y1: number, hd: number, g: Geo = S) =>
      alongX ? box(g, [ax + u0, h + y0, az - hd], [ax + u1, h + y1, az + hd], { v0: h }) : box(g, [ax - hd, h + y0, az + u0], [ax + hd, h + y1, az + u1], { v0: h });
    B(0, len, -0.25, 0.18, t, S);
    B(0, len, H - 0.13, H, t + 0.02, S);
    if (look.infill === 'balusters') {
      const n = Math.max(1, Math.round(len / 0.25));
      for (let i = 0; i < n; i++) {
        const u = ((i + 0.5) * len) / n;
        B(u - 0.055, u + 0.055, 0.18, 0.3, 0.08, S);
        B(u - 0.04, u + 0.04, 0.3, H - 0.25, 0.05, S);
        B(u - 0.055, u + 0.055, H - 0.25, H - 0.13, 0.07, S);
      }
    } else {
      const I = P.K(look.infill.mat, look.infill.tint);
      B(0, len, 0.18, H - 0.13, 0.03, I);
    }
    // posts at free ends (and every 2 units of a straight run would be overkill for 1-cell pieces)
    const post = (u: number) => B(u - 0.14, u + 0.14, -0.25, H + 0.1, t + 0.05, S);
    if (sg.freeA) post(0.14);
    if (sg.freeB) post(len - 0.14);
  }
  if (edge.length >= 2) {
    // a corner post where two edges meet
    const px = edge.some((e) => e.ox < 0) ? x + inset : x + 1 - inset;
    const pz = edge.some((e) => e.oz < 0) ? z + inset : z + 1 - inset;
    if (edge.some((e) => e.ox !== 0) && edge.some((e) => e.oz !== 0)) box(S, [px - 0.2, h - 0.25, pz - 0.2], [px + 0.2, h + H + 0.1, pz + 0.2], { v0: h });
  }
}

/** A pole with a fluttering flag on top of a tower prop (G3 animated layer: flutter). */
function towerFlag(P: PortCtx, cx: number, cz: number, h: number): void {
  const top = h + (propOccluderHeight('tower', P.L.style) ?? 5) - 0.45; // platform (below the merlons)
  const flag = P.port.flag;
  const pole = 1.5;
  box(P.K('timber'), [cx - 0.04, top, cz - 0.04], [cx + 0.04, top + pole, cz + 0.04]);
  box(P.K('iron'), [cx - 0.07, top + pole, cz - 0.07], [cx + 0.07, top + pole + 0.1, cz + 0.07]);
  const { w, h: fh } = asz(flag);
  const x0 = cx + 0.04;
  const ctr: V3 = [x0 + w / 2, top + pole - fh / 2 - 0.05, cz];
  P.kit.animated({ kind: 'flutter', pivot: [x0, top + pole, cz], along: [1, 0, 0], normal: [0, 0, 1], amplitude: FLAG_FLUTTER, frequency: 0.85, followsWind: true }, () => {
    adecal(P.K('ornament'), ctr, [0, 0, 1], flag, false, 0.005);
    adecal(P.K('ornament'), ctr, [0, 0, -1], flag, true, 0.005);
  });
}

// ---------------- fountain water ----------------
/**
 * Moving fountain water: a flat polygon (regular `seg`-gon of radius r, or a square of half-side r
 * when seg = 4 and `square`) whose UVs cover frame 0 of the water flipbook (one frame = one world
 * unit centred on the jet), so 16 texels per unit.
 */
export function fountainWater(P: PortCtx, cx: number, cz: number, y: number, r: number, seg: number, rot = 0, square = false): void {
  const F = WATER_FRAMES;
  const uv = (x: number, z: number): [number, number] => [(x - cx + 0.5) / F, 0.5 - (z - cz)];
  P.kit.animated({ kind: 'flipbook', pivot: [cx, y, cz], frames: F, fps: 4 }, () => {
    const G = P.K('poolFlip');
    if (square) {
      const a: V3 = [cx - r, y, cz + r];
      const b: V3 = [cx + r, y, cz + r];
      const c2: V3 = [cx + r, y, cz - r];
      const d: V3 = [cx - r, y, cz - r];
      G.quad(a, b, c2, d, [uv(a[0], a[2]), uv(b[0], b[2]), uv(c2[0], c2[2]), uv(d[0], d[2])], [0, 1, 0]);
      return;
    }
    for (let i = 0; i < seg; i++) {
      const a0 = rot + (i / seg) * Math.PI * 2;
      const a1 = rot + ((i + 1) / seg) * Math.PI * 2;
      const p0: V3 = [cx + Math.cos(a0) * r, y, cz + Math.sin(a0) * r];
      const p1: V3 = [cx + Math.cos(a1) * r, y, cz + Math.sin(a1) * r];
      G.tri([cx, y, cz], p0, p1, [uv(cx, cz), uv(p0[0], p0[2]), uv(p1[0], p1[2])], [0, 1, 0]);
    }
  });
}
