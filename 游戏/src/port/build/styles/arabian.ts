// Arabian / North African style — Maghreb and Arabian coast c. 1500–1550.
// Cubic earthen or lime-washed volumes, flat roof terraces behind parapets with timber water
// spouts, rooftop rooms, few small high openings with turned-wood grilles, horseshoe-arched doors
// in carved stucco frames, mashrabiya oriels, pointed domes, square minarets, stepped merlons,
// zellige dados, green glazed tiles on the few pitched roofs.
import * as THREE from 'three';
import { box, cylinder, type Tint } from '../../kit';
import type { Building, BuildingKind, RoofTile } from '../../layout';
import {
  WHITE,
  adecal,
  arcadeFront,
  asz,
  awning,
  barrels,
  bays,
  cornerTower,
  crates,
  crenellate,
  doorAt,
  flagpole,
  flatRoof,
  hangingSign,
  mul,
  pitched,
  plinth,
  rectFaces,
  shipyardShed,
  surf,
  timberStack,
  wallDecal,
  walls,
  windowAt,
  band,
  battlements,
  shaftSlits,
} from '../common';
import { type Face, arcBlock, bx, disc, dome, fbox, fp, fquad, merlons, ring } from '../geom';
import { DRUM, arabianDrum } from '../../heights';
import { frustum } from '../massDraw';
import type { MatKey } from '../materials';
import type { BCtx, Part, PortCtx, StyleKit, StyleParts, Surface, TowerPlan } from '../types';
import { treeOf } from '../types';
import { balustrade, curtainWall, fountainWater, gateArch, jars, wallTower } from '../props';

// ---------------- palette ----------------
/** earthen plaster: natural clay, rose (Marrakech), pale, deep ochre */
const EARTH: Tint[] = [
  [1, 1, 1],
  [1.08, 0.92, 0.84],
  [1.06, 1.02, 0.92],
  [0.94, 0.84, 0.72],
];
/** lime plaster tints: sand, rose, bone, ochre */
const PLASTER: Tint[] = [
  [1.0, 0.9, 0.74],
  [1.02, 0.85, 0.78],
  [1.0, 0.97, 0.9],
  [0.98, 0.84, 0.62],
];
const WHITE_T: Tint[] = [
  [1, 1, 1],
  [0.96, 0.98, 1.03],
  [1, 0.98, 0.94],
  [0.98, 0.98, 0.98],
];
/** door leaves: indigo, malachite green, saffron, cedar red */
const DOOR: Tint[] = [
  [0.45, 0.6, 1.05],
  [0.42, 0.85, 0.62],
  [1.12, 0.9, 0.48],
  [0.92, 0.5, 0.4],
];
const CEDAR: Tint = [0.95, 0.68, 0.48];

const STUCCO: Surface = { mat: 'limewash', tint: [1.02, 1.0, 0.95] };
const TIMBER: Surface = { mat: 'timber', tint: WHITE };
const ZELLIGE: Surface = { mat: 'zellige', tint: WHITE };
const GLAZED: Surface = { mat: 'glazed', tint: WHITE };

const TILE: Record<RoofTile, Surface> = {
  terracotta: { mat: 'canal', tint: WHITE },
  slate: { mat: 'slate', tint: WHITE },
  glazed: GLAZED,
  plastered: { mat: 'screed', tint: WHITE },
};
const DECK: Record<RoofTile, MatKey> = { terracotta: 'pavers', slate: 'slate', glazed: 'glazed', plastered: 'screed' };
const DOME: Record<RoofTile, Surface> = {
  terracotta: { mat: 'adobe', tint: [1.1, 0.95, 0.85] },
  slate: { mat: 'slate', tint: WHITE },
  glazed: GLAZED,
  plastered: { mat: 'screed', tint: [1.08, 1.08, 1.06] },
};

const SIGN_ICON: Partial<Record<BuildingKind, string>> = { tavern: 'tavern', inn: 'inn', bank: 'bank', harbor: 'harbor', shop: 'shop', guild: 'guild', market: 'market', shipyard: 'shipyard' };

const crenel = (c: BCtx) => c.feats.has('crenellated');
const grand = (c: BCtx) => c.b.kind === 'palace' || c.b.kind === 'temple' || c.b.kind === 'bank';

// ---------------- shell ----------------
const shell: Part = (c) => {
  if (c.b.kind === 'shipyard') {
    shipyardShed(c, c.wall, TIMBER);
    plinth(c, 0.05, { mat: 'adobe', tint: WHITE }, 0.02);
    return;
  }
  if (c.feats.has('arcade')) c.arcade = Math.min(1, c.z1 - c.z0 - 1 >= 1 ? 1 : 0.6);
  walls(c, c.H);
  // a low darker socle (splash zone), or a zellige dado on grand buildings
  plinth(c, 0.18, { mat: c.wall.mat, tint: mul(c.wall.tint, 0.78) }, 0.04);
  if (grand(c)) {
    const f = c.front;
    fbox(surf(c, ZELLIGE), f, 0, f.len, c.base + 0.18, c.base + 0.82, -c.arcade, -c.arcade + 0.04);
    fbox(surf(c, STUCCO), f, 0, f.len, c.base + 0.82, c.base + 0.9, -c.arcade, -c.arcade + 0.06);
  }
  if (c.b.wall === 'timber') {
    // projecting palm-trunk joists at every floor (the visible ends of the floor beams)
    for (const f of [c.F.south, c.F.east, c.F.west])
      for (let k = 1; k <= c.floors; k++) {
        const y = c.base + k * c.fh - (k === c.floors ? 0.25 : 0.15);
        for (const t of bays(f.len, 0.7, 0.2)) fbox(c.K('timber'), f, t - 0.07, t + 0.07, y - 0.07, y + 0.07, 0, 0.3);
      }
  }
  if (c.arcade > 0) arcadeFront(c, { profile: 'horseshoe', pier: STUCCO, arch: STUCCO, bay: 1.8, depth: c.arcade, spring: Math.min(c.fh - 1.0, 1.35) });
};

// ---------------- openings ----------------
const doorId = (c: BCtx): string => {
  switch (c.b.kind) {
    case 'temple':
    case 'palace':
      return 'ar.portal';
    case 'warehouse':
    case 'shipyard':
      return 'ib.wide';
    default:
      return 'ar.door';
  }
};

const openings: Part = (c) => {
  const kind = c.b.kind;
  if (kind === 'shipyard') return;
  const lit = () => c.b.litWindows && c.r() < 0.8;
  const dId = doorId(c);
  const dt = c.doorT;
  const dw = asz(dId).w;
  const tint = dId === 'ib.wide' ? CEDAR : dId === 'ar.portal' ? mul(DOOR[c.ch.accent], 0.9) : DOOR[c.ch.accent];
  doorAt(c, c.doorF, dt, { id: dId, frame: c.trim, step: { mat: c.wall.mat, tint: mul(c.wall.tint, 0.85) }, tint, d: c.doorF === c.front ? -c.arcade : 0, pad: 0.08 });
  if ((kind === 'temple' || kind === 'palace') && c.doorF !== c.front) doorAt(c, c.front, c.front.len / 2, { id: 'ar.portal', frame: c.trim, tint, pad: 0.08 });

  const spacing = c.ch.rhythm ? 2.3 : 3.0;
  for (const f of [c.F.south, c.F.east, c.F.west, c.F.north]) {
    const cols = bays(f.len, spacing, 0.7);
    if (f === c.front) c.cols = cols;
    for (let k = 0; k < c.floors; k++) {
      const yb = c.base + k * c.fh;
      for (const [i, t] of cols.entries()) {
        if (k === 0) {
          if (f === c.front && c.arcade > 0) continue;
          if (f === c.doorF && Math.abs(t - dt) < dw / 2 + 0.7) continue;
          if (kind === 'shop' && f === c.front) continue;
          // ground floors are nearly blind: one grilled window at most
          if (i % 2 === 1 || (f !== c.front && c.r() < 0.6)) continue;
          windowAt(c, f, t, yb + 1.7, { id: 'ar.grille', lit: lit(), frame: c.trim, pad: 0.05 });
          continue;
        }
        if (f === c.front && c.feats.has('balcony') && k === c.floors - 1 && i === Math.floor(cols.length / 2)) continue; // mashrabiya there
        windowAt(c, f, t, yb + 1.35, { id: 'ar.win', lit: lit(), frame: c.trim, pad: 0.05 });
      }
    }
    // a row of small high vents just under the roof line
    if (c.floors > 1 || kind === 'temple')
      for (const t of bays(f.len, 1.1, 0.4)) if (c.r() < 0.55) windowAt(c, f, t, c.H - 0.45, { id: 'ar.slit', lit: lit() });
  }
  if (c.arcade > 0)
    for (const t of c.arcadeCols) {
      if (c.doorF === c.front && Math.abs(t - dt) < dw / 2 + 0.4) continue;
      windowAt(c, c.front, t, c.base + 1.15, { id: 'shop.window', lit: lit(), frame: TIMBER, pad: 0.05, d: -c.arcade });
    }
  if (kind === 'shop' && c.arcade === 0)
    for (const t of bays(c.front.len, 1.7, 0.4)) {
      if (c.doorF === c.front && Math.abs(t - dt) < dw / 2 + 0.55) continue;
      windowAt(c, c.front, t, c.base + 1.05, { id: 'shop.window', lit: lit(), frame: TIMBER, pad: 0.06 });
    }
};

// ---------------- roofs ----------------
/** wooden gutter spouts through the front parapet */
function spouts(c: BCtx, y: number): void {
  const f = c.front;
  for (const t of [0.6, f.len - 0.6]) fbox(c.K('timber'), f, t - 0.07, t + 0.07, y - 0.07, y + 0.05, -0.1, 0.42);
}

/** a cubic rooftop room (menzah) with its own parapet, sometimes a small dome */
function roofRoom(c: BCtx): void {
  if (c.x1 - c.x0 < 3 || c.z1 - c.z0 < 3) return;
  const east = c.ch.tint % 2 === 1;
  const w = Math.min(1.8, (c.x1 - c.x0) * 0.45);
  const x0 = east ? c.x1 - w - 0.2 : c.x0 + 0.2;
  const z0 = c.z0 + 0.2;
  const R = { x0, x1: x0 + w, z0, z1: z0 + Math.min(1.6, (c.z1 - c.z0) * 0.5) };
  const top = c.H + 1.9;
  const W = surf(c, c.wall);
  box(W, [R.x0, c.H, R.z0], [R.x1, top, R.z1], { v0: c.base });
  const F = rectFaces(R.x0, R.z0, R.x1, R.z1);
  windowAt(c, F.south, w / 2, c.H + 1.1, { id: 'ar.win', lit: c.b.litWindows, frame: c.trim, pad: 0.04 });
  if (c.ch.accent % 2 === 0) {
    box(W, [R.x0 - 0.05, top, R.z0 - 0.05], [R.x1 + 0.05, top + 0.12, R.z1 + 0.05], { skip: { bottom: false } });
    const t2 = dome(surf(c, DOME[c.b.roofTile]), (R.x0 + R.x1) / 2, (R.z0 + R.z1) / 2, top + 0.12, Math.min(w, R.z1 - R.z0) * 0.42, 0.5, 10, 4);
    c.roofTop = Math.max(c.roofTop, t2);
  } else {
    box(W, [R.x0 - 0.05, top, R.z0 - 0.05], [R.x1 + 0.05, top + 0.35, R.z1 + 0.05], { v0: c.base });
    c.roofTop = Math.max(c.roofTop, top + 0.35);
  }
}

const roof: StyleParts['roof'] = {
  flat: (c) => {
    flatRoof(c, { mat: DECK[c.b.roofTile], tint: WHITE }, c.wall, null, 0.55, 0.22);
    // rounded parapet cap
    box(surf(c, c.wall), [c.x0 + 0.02, c.parapetTop, c.z1 - 0.18], [c.x1 - 0.02, c.parapetTop + 0.08, c.z1 + 0.0], { skip: { bottom: false } });
    spouts(c, c.H + 0.08);
    if (c.ch.ornament && !crenel(c)) roofRoom(c);
  },
  dome: (c) => {
    flatRoof(c, { mat: DECK[c.b.roofTile], tint: WHITE }, c.wall, null, 0.45, 0.22);
    spouts(c, c.H + 0.08);
    mainDome(c, (c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2, Math.max(0.8, Math.min(c.x1 - c.x0, c.z1 - c.z0) * 0.4));
  },
  gable: (c) => pitched(c, { form: 'gable', pitch: 0.4, over: crenel(c) ? -0.24 : 0.16, tile: TILE[c.b.roofTile], under: TIMBER }),
  hip: (c) => pitched(c, { form: 'hip', pitch: 0.4, over: crenel(c) ? -0.24 : 0.16, tile: TILE[c.b.roofTile], under: TIMBER }),
  shed: (c) => pitched(c, { form: 'shed', pitch: 0.3, over: crenel(c) ? -0.24 : 0.14, tile: TILE[c.b.roofTile], under: TIMBER }),
};

/** square drum with a squinch band, pointed dome and a jamur finial */
function mainDome(c: BCtx, cx: number, cz: number, r: number, y0 = c.H): void {
  const W = surf(c, c.wall);
  const dh = 0.7;
  box(W, [cx - r - 0.1, y0, cz - r - 0.1], [cx + r + 0.1, y0 + dh, cz + r + 0.1], { v0: c.base });
  box(surf(c, STUCCO), [cx - r - 0.16, y0 + dh, cz - r - 0.16], [cx + r + 0.16, y0 + dh + 0.1, cz + r + 0.16], { skip: { bottom: false } });
  for (const [dx, dz, nx, nz] of [[0, r + 0.1, 0, 1], [r + 0.1, 0, 1, 0], [-r - 0.1, 0, -1, 0]] as const) adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), [cx + dx, y0 + dh / 2, cz + dz], [nx, 0, nz], 'ar.slit');
  ring(W, cx, cz, y0 + dh + 0.1, y0 + dh + 0.3, r, 12);
  const top = dome(surf(c, DOME[c.b.roofTile]), cx, cz, y0 + dh + 0.3, r, 0.7, 14, 6);
  jamur(c, cx, cz, top - 0.05);
}

/** finial of stacked brass spheres on a rod */
function jamur(c: BCtx, x: number, z: number, y: number): void {
  const I = c.K('lanternIron', [1.6, 1.25, 0.6]);
  box(I, [x - 0.025, y, z - 0.025], [x + 0.025, y + 0.75, z + 0.025]);
  for (const [k, r] of [[0.18, 0.1], [0.38, 0.075], [0.55, 0.055]] as const) cylinder(I, I, x, z, y + k - r, y + k + r, r, 6);
  c.roofTop = Math.max(c.roofTop, y + 0.75);
}

// ---------------- features ----------------
function mashrabiya(c: BCtx, f: Face, t: number, k: number): void {
  const y0 = c.base + k * c.fh + 0.35;
  const h = 1.5;
  const hw = 0.62;
  const d = 0.5;
  const L = c.K('lattice');
  // three lattice faces
  L.quadW(fp(f, t - hw, y0, d), fp(f, t + hw, y0, d), fp(f, t + hw, y0 + h, d), fp(f, t - hw, y0 + h, d), f.u, [0, 1, 0], 0, y0, f.n);
  for (const s of [-1, 1]) L.quadW(fp(f, t + s * hw, y0, 0), fp(f, t + s * hw, y0, d), fp(f, t + s * hw, y0 + h, d), fp(f, t + s * hw, y0 + h, 0), f.n, [0, 1, 0], 0, y0, [f.u[0] * s, 0, f.u[2] * s]);
  const T = c.K('timber');
  fbox(T, f, t - hw - 0.06, t + hw + 0.06, y0 - 0.16, y0, 0, d + 0.06, { skip: { bottom: false } });
  for (const s of [-0.4, 0.4]) fbox(T, f, t + s - 0.06, t + s + 0.06, y0 - 0.5, y0 - 0.16, 0, d * 0.6);
  // little sloped hood
  const yt = y0 + h;
  const H = c.K('timber');
  H.quadW(fp(f, t - hw - 0.1, yt + 0.25, 0), fp(f, t + hw + 0.1, yt + 0.25, 0), fp(f, t + hw + 0.1, yt, d + 0.12), fp(f, t - hw - 0.1, yt, d + 0.12), f.u, [0, 1, 0], 0, yt, [f.n[0], 1, f.n[2]]);
  fbox(T, f, t - hw - 0.06, t + hw + 0.06, yt - 0.06, yt, 0, d + 0.06);
}

const features: StyleParts['features'] = {
  arcade: () => {},
  balcony: (c) => {
    if (c.floors < 2) return;
    const t = c.cols.length ? c.cols[Math.floor(c.cols.length / 2)] : c.front.len / 2;
    mashrabiya(c, c.front, t, c.floors - 1);
    if (c.b.kind === 'palace' && c.cols.length >= 3) {
      mashrabiya(c, c.front, c.cols[0], c.floors - 1);
      mashrabiya(c, c.front, c.cols[c.cols.length - 1], c.floors - 1);
    }
  },
  belltower: (c) => {
    // square Maghrebi minaret: shaft with blind-arch panels, merlon gallery, lantern, dome, jamur
    const tw = cornerTower(c, c.x1 - c.x0 >= 4 ? 1.8 : 1.5);
    const o = 0.07;
    const x0 = tw.x0 - (tw.side === 'west' ? o : 0);
    const x1 = tw.x1 + (tw.side === 'east' ? o : 0);
    const z0 = tw.z0;
    const z1 = tw.z1 + o;
    const top = Math.max(c.roofTop, c.parapetTop) + 4.2;
    const F = rectFaces(x0, z0, x1, z1);
    const W = surf(c, c.b.wall === 'brick' ? c.wall : c.wall);
    for (const f of Object.values(F)) fquad(W, f, 0, f.len, c.base - 0.3, top, 0, c.base, 0.7, 1);
    const S = F.south;
    for (const f of [F.south, F.east, F.west]) {
      adecal(c.K('open'), fp(f, f.len / 2, top - 1.6, 0), f.n, 'ar.blind');
      adecal(c.K('open'), fp(f, f.len / 2, top - 3.4, 0), f.n, 'ar.blind');
    }
    // zellige band + gallery
    fbox(surf(c, ZELLIGE), S, -0.02, S.len + 0.02, top - 0.55, top - 0.25, 0, 0.03);
    box(surf(c, STUCCO), [x0 - 0.14, top - 0.15, z0 - 0.14], [x1 + 0.14, top, z1 + 0.14], { skip: { bottom: false } });
    const G = surf(c, c.wall);
    for (const [a, b] of [[[x0 - 0.1, z1 + 0.04], [x1 + 0.1, z1 + 0.04]], [[x0 - 0.1, z0 - 0.04], [x1 + 0.1, z0 - 0.04]], [[x0 - 0.04, z0 + 0.25], [x0 - 0.04, z1 - 0.25]], [[x1 + 0.04, z0 + 0.25], [x1 + 0.04, z1 - 0.25]]] as const)
      merlons(G, [a[0], 0, a[1]], [b[0], 0, b[1]], top, 0.16, 0.26, 0.4, 'stepped');
    // lantern stage
    const s = (x1 - x0) * 0.32;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    box(W, [cx - s, top, cz - s], [cx + s, top + 1.25, cz + s], { v0: c.base });
    adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), [cx, top + 0.62, cz + s], [0, 0, 1], 'ar.win');
    box(surf(c, STUCCO), [cx - s - 0.08, top + 1.25, cz - s - 0.08], [cx + s + 0.08, top + 1.35, cz + s + 0.08], { skip: { bottom: false } });
    const t2 = dome(surf(c, GLAZED), cx, cz, top + 1.35, s * 0.95, 0.8, 8, 3);
    jamur(c, cx, cz, t2 - 0.04);
  },
  crenellated: (c) => crenellate(c, c.wall, 'stepped', 0.4, 0.5, 0.34),
  chimney: (c) => {
    // wind-catcher tower on the roof
    const w = 0.75;
    const east = !c.ch.ornament;
    const x = east ? c.x1 - 0.7 : c.x0 + 0.7;
    const z = c.z0 + 0.7;
    const y0 = c.ridge ? c.ridge.y - 0.6 : c.H;
    const top = Math.max(c.parapetTop, c.ridge ? c.ridge.y : c.H) + 1.7;
    const W = surf(c, c.wall);
    box(W, [x - w / 2, y0, z - w / 2], [x + w / 2, top, z + w / 2], { v0: c.base });
    const F = rectFaces(x - w / 2, z - w / 2, x + w / 2, z + w / 2);
    for (const f of [F.south, F.east, F.west, F.north]) for (const t of [0.22, 0.53]) adecal(c.K('open'), fp(f, t, top - 0.45, 0), f.n, 'ar.slit');
    box(surf(c, STUCCO), [x - w / 2 - 0.06, top, z - w / 2 - 0.06], [x + w / 2 + 0.06, top + 0.1, z + w / 2 + 0.06], { skip: { bottom: false } });
    merlons(W, [x - w / 2, 0, z + w / 2 - 0.05], [x + w / 2, 0, z + w / 2 - 0.05], top + 0.1, 0.1, 0.18, 0.22, 'stepped');
    c.roofTop = Math.max(c.roofTop, top + 0.32);
  },
  sign: (c) => hangingSign(c, SIGN_ICON[c.b.kind] ?? 'shop', TIMBER),
};

// ---------------- kinds ----------------
const kinds: StyleParts['kinds'] = {
  house: () => {},
  warehouse: (c) => crates(c, c.front, [0.5, c.front.len - 0.5], 2),
  market: (c) => {
    const f = c.front;
    if (c.arcade > 0)
      for (const [i, t] of c.arcadeCols.entries()) {
        const p = fp(f, t + 0.45, c.base, -c.arcade * 0.45);
        if (i % 2) jars(c.P, p[0], p[2], c.base, 17 + i, [1.15, 0.8, 0.6]);
        else box(c.K('crate'), [p[0] - 0.26, c.base, p[2] - 0.26], [p[0] + 0.26, c.base + 0.52, p[2] + 0.26], { uv: 'decal' });
      }
    // cloth shades stretched over the street front
    awning(c, f, 0.2, f.len / 2 - 0.1, 'awningBlue', 0, 1.2);
    awning(c, f, f.len / 2 + 0.1, f.len - 0.2, 'awningRed', 0, 1.2);
  },
  tavern: (c) => {
    const f = c.front;
    const t = c.doorF === f ? c.doorT : f.len / 2;
    // stone bench (mastaba) along the front + water jars
    fbox(surf(c, { mat: c.wall.mat, tint: mul(c.wall.tint, 0.9) }), f, 0.2, Math.max(0.3, t - 0.8), c.base - 0.2, c.base + 0.42, 0, 0.42);
    const p = fp(f, Math.min(f.len - 0.4, t + 1.0), 0, 0.25);
    jars(c.P, p[0], p[2], c.base, 5, [1.15, 0.8, 0.6]);
  },
  shipyard: (c) => {
    timberStack(c, c.F.east, c.F.east.len / 2);
    barrels(c, c.F.west, [c.F.west.len / 2]);
  },
  harbor: (c) => {
    wallDecal(c, c.front, c.front.len / 2, c.base + c.fh + 1.0, 'ar.blind', 0.0);
    if (c.ridge) flagpole(c, c.ridge.alongX ? (c.ridge.a0 + c.ridge.a1) / 2 : c.ridge.cm, c.ridge.alongX ? c.ridge.cm : (c.ridge.a0 + c.ridge.a1) / 2, c.ridge.y - 0.1, 2.2, 'flag.ar', TIMBER);
    else flagpole(c, c.x0 + 0.6, c.z1 - 0.6, c.parapetTop, 2.6, 'flag.ar', TIMBER);
  },
  inn: (c) => {
    const f = c.front;
    if (c.doorF === f) awning(c, f, Math.max(0.2, c.doorT - 1.2), Math.min(f.len - 0.2, c.doorT + 1.2), 'awningGreen', 0, 0.8);
  },
  bank: (c) => wallDecal(c, c.front, c.front.len / 2, c.H - 0.9, 'ar.blind', 0),
  shop: (c) => awning(c, c.front, 0.25, c.front.len - 0.25, (['awningBlue', 'awningRed', 'awningGreen', 'awningBlue'] as const)[c.ch.accent]),
  guild: (c) => {
    const f = c.front;
    if (c.floors < 2) return;
    for (const t of [0.45, f.len - 0.45]) {
      const y = c.base + c.fh + 1.0;
      fbox(c.K('timber'), f, t - 0.3, t + 0.3, y + 0.8, y + 0.86, 0, 0.12);
      wallDecal(c, f, t, y, 'banner', 0.1, true);
    }
  },
  palace: (c) => {
    if (!crenel(c)) crenellate(c, c.wall, 'stepped', 0.4, 0.5, 0.34);
  },
  temple: (c) => {
    // a mosque: always crowned by a dome (in addition to a domed or pitched roof)
    if (c.b.roof !== 'dome') {
      const r = Math.max(0.7, Math.min(c.x1 - c.x0, c.z1 - c.z0) * 0.3);
      const y = c.ridge ? c.ridge.y - 0.2 : c.H;
      mainDome(c, (c.x0 + c.x1) / 2, c.z0 + r + 0.3, r, y);
    }
  },
  landmark: (c) => {
    // kasbah: taller square corner towers with slits
    const s = 1.0;
    const top = c.parapetTop + 1.4;
    for (const [x, z] of [[c.x0, c.z1 - s], [c.x1 - s, c.z1 - s], [c.x0, c.z0], [c.x1 - s, c.z0]] as const) {
      const ox = x === c.x0 ? -0.08 : 0.08;
      const oz = z === c.z0 ? -0.08 : 0.08;
      const W = surf(c, c.wall);
      bx(W, [x + Math.min(0, ox), c.base - 0.3, z + Math.min(0, oz)], [x + s + Math.max(0, ox), top, z + s + Math.max(0, oz)], { v0: c.base });
      for (const [a, b] of [[[x - 0.04, z + s + 0.04], [x + s + 0.04, z + s + 0.04]], [[x - 0.04, z - 0.04], [x + s + 0.04, z - 0.04]]] as const)
        merlons(W, [a[0], 0, a[1]], [b[0], 0, b[1]], top, 0.16, 0.26, 0.4, 'stepped');
      if (z !== c.z0) adecal(c.K('open'), [x + s / 2, top - 1.0, z + s + 0.08], [0, 0, 1], 'ar.slit');
    }
    c.roofTop = Math.max(c.roofTop, top + 0.4);
  },
};

// ---------------- props ----------------
function lantern(P: PortCtx, cx: number, cz: number, h: number): void {
  const T = P.K('timber');
  box(P.K('adobe', [0.8, 0.75, 0.7]), [cx - 0.18, h, cz - 0.18], [cx + 0.18, h + 0.35, cz + 0.18]);
  box(T, [cx - 0.07, h + 0.35, cz - 0.07], [cx + 0.07, h + 2.55, cz + 0.07]);
  box(T, [cx - 0.07, h + 2.45, cz - 0.05], [cx + 0.5, h + 2.55, cz + 0.05]);
  const lx = cx + 0.42;
  const brass: Tint = [1.6, 1.25, 0.6];
  box(P.K('lanternIron', brass), [lx - 0.01, h + 2.3, cz - 0.01], [lx + 0.01, h + 2.45, cz + 0.01]);
  const gl = 0.17;
  box(P.K('lanternGlass'), [lx - gl, h + 1.9, cz - gl], [lx + gl, h + 2.22, cz + gl], { uv: 'decal' });
  box(P.K('lanternIron', brass), [lx - 0.2, h + 1.84, cz - 0.2], [lx + 0.2, h + 1.9, cz + 0.2], { skip: { bottom: false } });
  const D = P.K('lanternIron', brass);
  dome(D, lx, cz, h + 2.22, 0.2, 0.9, 8, 2);
  P.lanterns.push(new THREE.Vector3(lx, h + 2.06, cz));
}

function fountain(P: PortCtx, cx: number, cz: number, h: number): void {
  // low square basin faced in zellige, with a lobed bowl on a short shaft
  const Z = P.K('zellige');
  const S = P.K('limewash', [1.02, 1.0, 0.95]);
  const r = 0.46;
  box(Z, [cx - r, h - 0.1, cz - r], [cx + r, h + 0.36, cz + r], { skip: { top: true } });
  box(S, [cx - r - 0.03, h + 0.36, cz - r - 0.03], [cx + r + 0.03, h + 0.42, cz + r + 0.03], { skip: { bottom: false } });
  fountainWater(P, cx, cz, h + 0.3, r - 0.08, 4, 0, true);
  // inner rim faces
  for (const [a, b] of [[[cx - r + 0.08, cz + r - 0.08], [cx + r - 0.08, cz + r - 0.08]], [[cx + r - 0.08, cz - r + 0.08], [cx - r + 0.08, cz - r + 0.08]]] as const)
    S.quadW([a[0], h + 0.3, a[1]], [b[0], h + 0.3, b[1]], [b[0], h + 0.42, b[1]], [a[0], h + 0.42, a[1]], [1, 0, 0], [0, 1, 0], 0, 0, [0, 0, cz - a[1]]);
  cylinder(S, S, cx, cz, h + 0.3, h + 0.75, 0.07, 6);
  cylinder(Z, S, cx, cz, h + 0.75, h + 0.85, 0.24, 10);
  cylinder(S, S, cx, cz, h + 0.85, h + 1.0, 0.05, 6);
  dome(S, cx, cz, h + 1.0, 0.08, 0.9, 6, 2);
}

function well(P: PortCtx, cx: number, cz: number, h: number): void {
  const A = P.K('adobe', [1.04, 0.98, 0.9]);
  const r = 0.4;
  box(A, [cx - r, h - 0.1, cz - r], [cx + r, h + 0.65, cz - r + 0.12]);
  box(A, [cx - r, h - 0.1, cz + r - 0.12], [cx + r, h + 0.65, cz + r]);
  box(A, [cx - r, h - 0.1, cz - r + 0.12], [cx - r + 0.12, h + 0.65, cz + r - 0.12]);
  box(A, [cx + r - 0.12, h - 0.1, cz - r + 0.12], [cx + r, h + 0.65, cz + r - 0.12]);
  P.K('pool').quadW([cx - r + 0.12, h + 0.3, cz + r - 0.12], [cx + r - 0.12, h + 0.3, cz + r - 0.12], [cx + r - 0.12, h + 0.3, cz - r + 0.12], [cx - r + 0.12, h + 0.3, cz - r + 0.12], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
  const T = P.K('timber');
  for (const s of [-1, 1]) box(T, [cx + s * 0.34 - 0.05, h + 0.65, cz - 0.05], [cx + s * 0.34 + 0.05, h + 1.7, cz + 0.05]);
  box(T, [cx - 0.42, h + 1.62, cz - 0.05], [cx + 0.42, h + 1.72, cz + 0.05]);
  const W = P.K('timber');
  W.quadW([cx - 0.14, h + 1.33, cz + 0.06], [cx + 0.14, h + 1.33, cz + 0.06], [cx + 0.14, h + 1.61, cz + 0.06], [cx - 0.14, h + 1.61, cz + 0.06], [1, 0, 0], [0, 1, 0], 0, 0, [0, 0, 1]);
  box(P.K('iron'), [cx - 0.01, h + 0.95, cz - 0.01], [cx + 0.01, h + 1.33, cz + 0.01]);
  cylinder(P.K('adobe', [1.15, 0.8, 0.6]), P.K('adobe', [1.15, 0.8, 0.6]), cx, cz, h + 0.78, h + 0.98, 0.1, 6);
}

// ---------------- towers ----------------
/**
 * The round gun tower of the Omani coast forts (Muscat's Jalali and Mirani; from general knowledge):
 * a thick drum leaning in a little, no roof but a sunk platform for the guns, a round parapet with
 * blunt merlons, few openings. Big ones carry guns and the flag.
 */
function drumTower(c: BCtx): void {
  const x = (c.x0 + c.x1) / 2, z = (c.z0 + c.z1) / 2, r = (c.x1 - c.x0) / 2, top = r * DRUM.taper, H = c.H;
  const W = surf(c, c.wall), dark = surf(c, { mat: c.wall.mat, tint: mul(c.wall.tint, 0.8) }), at = (y: number) => r + ((top - r) * (y - c.base + 0.3)) / (H - c.base + 0.3);
  const seg = 20, TURN = Math.PI * 2, A = Math.PI / seg;
  // the four corners the round foot leaves bare
  box(dark, [c.x0, c.base - 0.3, c.z0], [c.x1, c.base + 0.04, c.z1], { v0: c.base });
  frustum(dark, { x, z, y0: c.base - 0.3, y1: c.base + 0.4, r0: r + 0.1, r1: r + 0.03, seg });
  frustum(W, { x, z, y0: c.base - 0.3, y1: H, r0: r, r1: top, seg });
  // a roll moulding where the parapet starts
  arcBlock(surf(c, c.trim), x, z, H - 0.22, H - 0.06, top - 0.1, top + 0.13, A, A + TURN, seg);
  disc(surf(c, { mat: 'screed', tint: [0.92, 0.86, 0.76] }), x, z, H + 0.02, top, seg, A);
  const ro = top + 0.05, ri = ro - DRUM.thick, y = H + DRUM.parapet;
  arcBlock(W, x, z, H - 0.06, y, ri, ro, A, A + TURN, seg);
  // blunt merlons, one of them never right over the door so a gun can look out there
  const n = Math.max(8, Math.round((TURN * ro) / 0.82)), step = TURN / n;
  for (let i = 0; i < n; i++) {
    const a = Math.PI / 2 + (i + 0.5) * step;
    arcBlock(W, x, z, y, y + DRUM.merlon * 0.62, ri, ro, a - step * 0.33, a + step * 0.33, 1);
    arcBlock(W, x, z, y + DRUM.merlon * 0.62, y + DRUM.merlon, ri + 0.04, ro - 0.04, a - step * 0.2, a + step * 0.2, 1);
  }
  // loopholes low down, wider gun openings under the moulding; all in the seen half
  for (const [k, deg] of [[0.42, 28], [0.42, 152], [0.55, 90], [0.8, 58], [0.8, 122], [0.8, 0], [0.8, 180]] as const) {
    const yy = c.base + (H - c.base) * k, a = (deg * Math.PI) / 180, v: [number, number, number] = [Math.cos(a), 0, Math.sin(a)], rr = at(yy) * Math.cos(Math.PI / seg) + 0.03;
    adecal(c.K(c.b.litWindows && k < 0.6 ? 'openLit' : 'open'), [x + v[0] * rr, yy, z + v[2] * rr], v, 'ar.slit', false, 0.05);
  }
  // the door sits in a flat plastered block, so it does not float in front of the curve
  const f = c.doorF, hw = 0.68, h = Math.min(2.0, c.fh + 0.3);
  fbox(surf(c, STUCCO), f, c.doorT - hw, c.doorT + hw, c.base - 0.3, c.base + h, -0.55, 0.02);
  doorAt(c, f, c.doorT, { id: 'ar.door', frame: STUCCO, tint: DOOR[c.ch.accent], pad: 0.08 });
  if (r >= 1.5) for (const [dx, dz] of [[0, 1], [1, 0], [-1, 0]] as const) {
    // guns run out between the merlons, low enough to show only their muzzles from the street
    const I = c.K('iron', [0.55, 0.55, 0.6]), a = ri - 0.45, b = ro + 0.42, yy = y + 0.1;
    bx(I, [x + dx * a - (dz ? 0.09 : 0), yy - 0.09, z + dz * a - (dx ? 0.09 : 0)], [x + dx * b + (dz ? 0.09 : 0), yy + 0.09, z + dz * b + (dx ? 0.09 : 0)]);
    bx(surf(c, TIMBER), [x + dx * (a - 0.1) - (dz ? 0.2 : 0), H, z + dz * (a - 0.1) - (dx ? 0.2 : 0)], [x + dx * (ri - 0.05) + (dz ? 0.2 : 0), yy - 0.09, z + dz * (ri - 0.05) + (dx ? 0.2 : 0)]);
  }
  c.parapetTop = y;
  c.roofTop = Math.max(c.roofTop, y + DRUM.merlon);
  if (r >= 2) flagpole(c, x, z, H, 3.4, c.P.port.flag, TIMBER);
}

/**
 * Tower-proportioned building (common.ts towerPlan): a plain shaft with slits and blind-arch panels,
 * crowned by a minaret top (corbelled gallery with stepped merlons, lantern stage, pointed dome,
 * jamur) for `belltower`, or a projecting stepped-merlon parapet with square corner turrets for
 * `crenellated`. The designer's roof choice is ignored here.
 */
function tower(c: BCtx, t: TowerPlan): void {
  if (t.crown === 'battlements' && arabianDrum(c.b)) return drumTower(c);
  walls(c, c.H);
  plinth(c, 0.2, { mat: c.wall.mat, tint: mul(c.wall.tint, 0.78) }, 0.04);
  doorAt(c, c.doorF, c.doorT, { id: 'ar.door', frame: STUCCO, tint: DOOR[c.ch.accent], pad: 0.08 });
  const minaret = t.crown === 'belfry';
  shaftSlits(c, c.floors);
  for (const f of [c.F.south, c.F.east, c.F.west]) for (const k of [2, 3]) if (k < c.floors) adecal(c.K('open'), fp(f, f.len / 2, c.base + k * c.fh + 0.8, 0), f.n, 'ar.blind');
  if (!minaret) {
    battlements(c, c.wall, 'stepped', null, true);
    return;
  }
  const square = t.x0 === c.x0 && t.x1 === c.x1 && t.z0 === c.z0 && t.z1 === c.z1;
  if (!square) flatRoof(c, { mat: 'screed', tint: WHITE }, c.wall, null, 0.5);
  // zellige band + corbelled gallery around the crown square
  const F = rectFaces(t.x0, t.z0, t.x1, t.z1);
  fbox(surf(c, ZELLIGE), F.south, -0.02, F.south.len + 0.02, c.H - 0.7, c.H - 0.35, 0, 0.03);
  band(c, c.H - 0.3, 0.1, 0.05, STUCCO);
  const y = c.H + (square ? 0 : 0.5);
  const o = 0.22;
  const W = surf(c, c.wall);
  for (const f of Object.values(F)) for (let tt = 0.15; tt < f.len; tt += 0.3) fbox(W, f, tt - 0.08, tt + 0.08, y - 0.4, y, 0, o);
  box(surf(c, STUCCO), [t.x0 - o, y, t.z0 - o], [t.x1 + o, y + 0.14, t.z1 + o], { skip: { bottom: false } });
  for (const [a, b] of [[[t.x0 - o, t.z1 + o - 0.06], [t.x1 + o, t.z1 + o - 0.06]], [[t.x0 - o, t.z0 - o + 0.06], [t.x1 + o, t.z0 - o + 0.06]], [[t.x0 - o + 0.06, t.z0 - o + 0.25], [t.x0 - o + 0.06, t.z1 + o - 0.25]], [[t.x1 + o - 0.06, t.z0 - o + 0.25], [t.x1 + o - 0.06, t.z1 + o - 0.25]]] as const)
    merlons(W, [a[0], 0, a[1]], [b[0], 0, b[1]], y + 0.14, 0.14, 0.26, 0.4, 'stepped');
  // lantern stage with an arched opening on every face, pointed dome, jamur
  const hs = t.side * 0.32;
  const cx = (t.x0 + t.x1) / 2;
  const cz = (t.z0 + t.z1) / 2;
  const y1 = y + 0.14 + 1.4;
  box(W, [cx - hs, y + 0.14, cz - hs], [cx + hs, y1, cz + hs], { v0: c.base });
  for (const f of Object.values(rectFaces(cx - hs, cz - hs, cx + hs, cz + hs))) adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f, f.len / 2, y + 0.84, 0), f.n, 'ar.win');
  box(surf(c, STUCCO), [cx - hs - 0.08, y1, cz - hs - 0.08], [cx + hs + 0.08, y1 + 0.1, cz + hs + 0.08], { skip: { bottom: false } });
  const top = dome(surf(c, c.b.roofTile === 'plastered' ? DOME.plastered : GLAZED), cx, cz, y1 + 0.1, hs * 0.95, 0.8, 8, 3);
  jamur(c, cx, cz, top - 0.04);
}

const parts: StyleParts = {
  surfaces(b: Building, ch) {
    switch (b.wall) {
      case 'adobe':
        return { wall: { mat: 'adobe', tint: EARTH[ch.tint] }, trim: STUCCO };
      case 'plaster':
        return { wall: { mat: 'limewash', tint: PLASTER[ch.tint] }, trim: { mat: 'limewash', tint: mul(PLASTER[ch.tint], 1.06) } };
      case 'whitewash':
        return { wall: { mat: 'limewash', tint: WHITE_T[ch.tint] }, trim: { mat: 'limewash', tint: [0.86, 0.9, 1.0] } };
      case 'stone':
        return { wall: { mat: 'ashlar', tint: [1.06, 0.95, 0.8] }, trim: { mat: 'ashlar', tint: [1.1, 1.0, 0.86] } };
      case 'brick':
        return { wall: { mat: 'brick', tint: [1.02, 0.92, 0.85] }, trim: STUCCO };
      case 'timber':
        return { wall: { mat: 'adobe', tint: EARTH[(ch.tint + 1) & 3] }, trim: TIMBER };
    }
  },
  kindFeatures: { market: ['arcade'], tavern: ['sign'], inn: ['sign', 'balcony'], shop: ['sign'], bank: ['sign'], guild: ['sign'], palace: ['arcade', 'balcony'], landmark: ['crenellated'] },
  shell,
  openings,
  roof,
  features,
  kinds,
  tower,
};

/** City walls follow the town: pale limestone where most houses are stone (Aleppo), rammed earth elsewhere (the Maghreb). */
const wallSurface = (P: PortCtx): Surface =>
  P.L.buildings.filter((b) => b.wall === 'stone').length * 2 > P.L.buildings.length ? { mat: 'ashlar', tint: [1.06, 0.95, 0.8] } : { mat: 'adobe', tint: [1.02, 0.95, 0.88] };

export const arabian: StyleKit = {
  id: 'arabian',
  parts,
  lantern,
  cityWall: (P, x, z, h) => curtainWall(P, x, z, h, wallSurface(P), 'stepped', 3.6),
  tower: (P, x, z, h) => wallTower(P, x, z, h, wallSurface(P), 'stepped', 5.0),
  fountain,
  well,
  jars: (P, cx, cz, h, seed) => jars(P, cx, cz, h, seed, [1.15, 0.8, 0.6]),
  balustrade: (P, x, z, h) => balustrade(P, x, z, h, { stone: STUCCO, infill: { mat: 'lattice', tint: WHITE } }),
  gate: (P, x, z, h) =>
    gateArch(P, x, z, h, {
      mat: wallSurface(P),
      trim: STUCCO,
      profile: 'horseshoe',
      height: 4.4,
      merlon: 'stepped',
      brazier: [1.6, 1.25, 0.6],
      dress: (P2, f, tc, hw, crown, h2, back) => {
        // alfiz: a rectangular stucco frame around the horseshoe arch, a zellige band above it
        const S = P2.K('limewash', [1.02, 1.0, 0.95]);
        const R = hw * 1.08;
        const y0 = h2 + 1.6;
        const y1 = crown + 0.22;
        fbox(S, f, tc - R - 0.2, tc - R - 0.06, y0, y1, 0, 0.05);
        fbox(S, f, tc + R + 0.06, tc + R + 0.2, y0, y1, 0, 0.05);
        fbox(S, f, tc - R - 0.2, tc + R + 0.2, y1 - 0.14, y1, 0, 0.05);
        if (!back) fbox(P2.K('zellige'), f, tc - R - 0.2, tc + R + 0.2, y1 + 0.12, Math.min(y1 + 0.5, h2 + 4.4 - 0.2), 0, 0.03);
      },
    }),
  shipFlavor: 'dhow',
  flag: 'flag.ar',
  treeSprite: (v) => treeOf(['citrus', 'palm', 'olive', 'cypress', 'pine', 'palm'], v),
  country: 'sand',
  wildTrees: ['palm', 'palm', 'olive', 'palm', 'citrus'],
};
