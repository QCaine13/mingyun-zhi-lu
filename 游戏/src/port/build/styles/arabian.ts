// Arabian / North African style — Maghreb and Arabian coast c. 1500–1550.
// Cubic earthen or lime-washed volumes, flat roof terraces behind parapets with timber water
// spouts, rooftop rooms, few small high openings with turned-wood grilles, horseshoe-arched doors
// in carved stucco frames, mashrabiya oriels, pointed domes, square minarets, stepped merlons,
// zellige dados, green glazed tiles on the few pitched roofs. Two towns of about 1700 have houses of
// their own, asked for by roof tile: `slate` = Cairo, `glazed` = Tunis (see "Cairo and Tunis" below).
import * as THREE from 'three';
import { type Geo, type Tint, type V3, box, cylinder } from '../../kit';
import type { Building, BuildingKind, RoofTile } from '../../layout';
import {
  WHITE,
  adecal,
  arcadeFront,
  asz,
  awning,
  backSkip,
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
import { type ArchProfile, type Face, arcBlock, archBay, archPoints, bx, disc, dome, fbox, fp, fquad, merlons, pitchedRoof, ring } from '../geom';
import { type ArForm, DRUM, type Piece, VAULT_SEGS, arabianCourt, arabianDrum, arabianForm, arabianJetty, arabianPieces, gateRadius, mamlukPlan, qasabaLane, vaultProfile } from '../../heights';
import { drawMasses, frustum } from '../massDraw';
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
  const town = formOf(c);
  if (town) return buildTown(c, town);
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

// ---------------- Cairo and Tunis about 1700 (from general knowledge) ----------------
// A roof tile no flat-roofed town shows says which town it is (heights.ts arabianForm lists every form):
//   `slate`  = Cairo:  striped stone (ablaq) below, plaster above, wide lattice bays over the street,
//              wind scoops on the roofs, carved stone domes, three-stage Mamluk minarets
//   `glazed` = Tunis:  white cubes, studded blue or ochre doors in stone frames, bulging iron window
//              cages, horseshoe galleries, green tiled pyramids over the saints' rooms, vaulted markets
// All that stands above the walls is drawn from arabianPieces(), the list heights.ts measures.
const formOf = (c: BCtx): ArForm | null => arabianForm(c.b);
const isCairo = (c: BCtx) => c.b.roofTile === 'slate';
const DARK: Surface = { mat: 'limewash', tint: [0.15, 0.12, 0.11] };
const OLDWOOD: Surface = { mat: 'wood', tint: [0.5, 0.33, 0.22] };
const LATTICE: Surface = { mat: 'lattice', tint: [1.9, 1.6, 1.35] };
const BRASS: Surface = { mat: 'lanternIron', tint: [1.6, 1.25, 0.6] };
const PALE: Surface = { mat: 'ashlar', tint: [1.12, 1.04, 0.9] };
/** the two stones of the striped courses, chosen by the wall */
const ABLAQ: Record<Building['wall'], readonly [Tint, Tint]> = {
  stone: [[1.14, 1.06, 0.92], [1.0, 0.76, 0.48]],
  brick: [[1.14, 1.05, 0.92], [0.92, 0.5, 0.38]],
  plaster: [[1.12, 1.02, 0.88], [0.98, 0.66, 0.48]],
  adobe: [[1.06, 0.94, 0.78], [0.86, 0.6, 0.42]],
  whitewash: [[1.16, 1.1, 1.0], [0.56, 0.52, 0.5]],
  timber: [[1.1, 1.0, 0.86], [0.9, 0.62, 0.46]],
};
/** dusty lime plaster over the upper storeys */
const DUST: Tint[] = [[1.0, 0.89, 0.72], [1.02, 0.94, 0.8], [0.97, 0.83, 0.68], [0.95, 0.88, 0.76]];
/** Tunis door leaves: sky blue, ochre, deep blue, green */
const LEAF: Tint[] = [[0.3, 0.62, 1.1], [1.25, 0.86, 0.3], [0.2, 0.42, 0.92], [0.34, 0.72, 0.5]];
const CAGE: Tint[] = [[1.12, 1.12, 1.1], [0.3, 0.66, 0.5]];
const SLABS: Surface = { mat: 'flagstone', tint: [1.06, 0.96, 0.8] };
const WARM_STONE: Surface = { mat: 'ashlar', tint: [1.1, 0.96, 0.74] };

function townSurfaces(b: Building, ch: { tint: number }): { wall: Surface; trim: Surface } {
  if (b.roofTile === 'slate') return b.kind === 'temple' || b.kind === 'landmark' ? { wall: { mat: 'ashlar', tint: ABLAQ[b.wall][0] }, trim: PALE } : { wall: { mat: 'limewash', tint: b.wall === 'whitewash' ? [1.04, 1.0, 0.92] : DUST[ch.tint] }, trim: PALE };
  const wall: Surface = b.wall === 'whitewash' || b.wall === 'plaster' ? { mat: 'limewash', tint: b.wall === 'plaster' ? [1.04, 0.98, 0.86] : WHITE_T[ch.tint] } : b.wall === 'adobe' ? { mat: 'adobe', tint: EARTH[ch.tint] } : { mat: 'ashlar', tint: [1.1, 1.0, 0.82] };
  return { wall, trim: WARM_STONE };
}

/** Draws a list of heights.ts pieces, each in the surface of its role; also used by sahel.ts. */
export function drawPieces(c: BCtx, list: readonly Piece[], roles: Record<string, Surface>, under: Surface, merlon: 'stepped' | 'rounded' = 'stepped'): void {
  for (const m of list) {
    const s = roles[m.role] ?? c.wall, g = surf(c, s);
    if (m.t === 'roof') {
      const r = pitchedRoof({ x0: m.x0, x1: m.x1, z0: m.z0, z1: m.z1, H: m.y0, form: m.form, alongX: m.alongX, pitch: m.pitch, over: m.over, tile: g, under: surf(c, under), endWall: m.form === 'hip' || m.role === 'shade' ? null : surf(c, roles[`${m.role}-end`] ?? c.wall), wallV0: c.base, ridgeCap: m.form !== 'shed' });
      c.roofTop = Math.max(c.roofTop, r.ridgeY);
    } else if (m.t === 'vault') {
      const k = (m.alongX ? m.z1 - m.z0 : m.x1 - m.x0) / 2, mid = m.alongX ? (m.z0 + m.z1) / 2 : (m.x0 + m.x1) / 2, pr = vaultProfile(k, m.rise), [a0, a1] = m.alongX ? [m.x0, m.x1] : [m.z0, m.z1];
      const at = (a: number, o: number, y: number): V3 => (m.alongX ? [a, m.y0 + y, mid + o] : [mid + o, m.y0 + y, a]), dir = (a: number, o: number, y: number): V3 => (m.alongX ? [a, y, o] : [o, y, a]);
      for (let i = 0; i < VAULT_SEGS; i++) {
        const [o0, h0] = pr[i], [o1, h1] = pr[i + 1], run = Math.hypot(o1 - o0, h1 - h0), n = dir(0, h0 - h1, o1 - o0);
        g.quad(at(a0, o0, h0), at(a1, o0, h0), at(a1, o1, h1), at(a0, o1, h1), [[a0, i * run], [a1, i * run], [a1, (i + 1) * run], [a0, (i + 1) * run]], n, [0.9, 0.9, 1, 1]);
        for (const [a, d] of [[a0, -1], [a1, 1]] as const) g.tri(at(a, o0, h0), at(a, o1, h1), at(a, 0, 0), [[o0, h0], [o1, h1], [0, 0]], dir(d, 0, 0), 0.92);
      }
      c.roofTop = Math.max(c.roofTop, m.y0 + m.rise);
    } else if (m.t === 'box' && m.role === 'crest') {
      const alongX = m.x1 - m.x0 >= m.z1 - m.z0, x = (m.x0 + m.x1) / 2, z = (m.z0 + m.z1) / 2;
      if (alongX) merlons(g, [m.x0, 0, z], [m.x1, 0, z], m.y0, m.z1 - m.z0, 0.42, m.y1 - m.y0, merlon);
      else merlons(g, [x, 0, m.z0], [x, 0, m.z1], m.y0, m.x1 - m.x0, 0.42, m.y1 - m.y0, merlon);
      c.roofTop = Math.max(c.roofTop, m.y1);
    } else drawMasses(c, [m], { [m.role]: s });
  }
}

/** the striped courses on a wall between t0 and t1, a course every 0.3; each reads its own row of the stone texture, so the upright joints do not line up */
const COURSE = 0.3;
const foot = (c: BCtx, y: number) => 0.62 + 0.36 * Math.min(1, Math.max(0, (y - c.base) / 0.9));
function eachCourse(c: BCtx, y0: number, y1: number, put: (g: Geo, a: number, b: number, y: number, last: boolean) => void): void {
  const [a, b] = ABLAQ[c.b.wall], A = c.K('ashlar', a), B = c.K('ashlar', b);
  for (let i = Math.floor((y0 - c.base) / COURSE + 1e-6); ; i++) {
    const y = c.base + i * COURSE;
    if (y > y1 - 1e-3) return;
    put(i & 1 ? A : B, Math.max(y, y0), Math.min(y + COURSE, y1), y - ((i * 5) & 7) * 0.5, y + COURSE > y1 - 1e-3);
  }
}
const ablaq = (c: BCtx, f: Face, t0: number, t1: number, y0: number, y1: number, d = 0): void => eachCourse(c, y0, y1, (g, a, b, y) => fquad(g, f, t0, t1, a, b, d, y, foot(c, a), foot(c, b)));
const ablaqBlock = (c: BCtx, f: Face, t0: number, t1: number, y0: number, y1: number, d0: number, d1: number): void =>
  eachCourse(c, y0, y1, (g, a, b, y, last) => fbox(g, f, t0, t1, a, b, d0, d1, { v0: y, skip: { ...backSkip(f), top: !last } }));

/** an arch-headed shape lying flat on a wall: a dark opening, a door leaf, a niche */
function archFill(g: Geo, f: Face, tc: number, hw: number, y0: number, spring: number, profile: ArchProfile, d: number, sb = 1): void {
  if (spring > y0) fquad(g, f, tc - hw, tc + hw, y0, spring, d, y0, sb, 1);
  const p = archPoints(profile, hw);
  for (let i = 0; i < p.length - 1; i++) g.quadW(fp(f, tc - p[i][0], spring + p[i][1], d), fp(f, tc + p[i][0], spring + p[i][1], d), fp(f, tc + p[i + 1][0], spring + p[i + 1][1], d), fp(f, tc - p[i + 1][0], spring + p[i + 1][1], d), f.u, [0, 1, 0], 0, y0, f.n);
}
const crownOf = (profile: ArchProfile, hw: number) => { const p = archPoints(profile, hw); return p[p.length - 1][1]; };
/** the ring of arch stones round it, two colours in turn */
function voussoirs(f: Face, tc: number, hw: number, spring: number, profile: ArchProfile, d: number, wide: number, A: Geo, B: Geo): void {
  const p = archPoints(profile, hw), cy = profile === 'horseshoe' ? hw * 0.4 : 0;
  const out = ([x, y]: [number, number]): [number, number] => { const l = Math.hypot(x, y - cy) || 1; return [x + (x / l) * wide, y + ((y - cy) / l) * wide]; };
  for (const s of [1, -1]) for (let i = 0; i < p.length - 1; i++) {
    const a = p[i], b = p[i + 1], a2 = out(a), b2 = out(b);
    (i & 1 ? A : B).quad(fp(f, tc + s * a[0], spring + a[1], d), fp(f, tc + s * a2[0], spring + a2[1], d), fp(f, tc + s * b2[0], spring + b2[1], d), fp(f, tc + s * b[0], spring + b[1], d), [[0, 0], [wide, 0], [wide, 0.3], [0, 0.3]], f.n);
  }
}

/** the walls of a court as seen from inside it: [the far wall the player sees, its two sides, the near one] */
const yardFaces = (C: { x0: number; x1: number; z0: number; z1: number }) => ({
  far: rectFaces(C.x0, C.z0 - 1, C.x1, C.z0).south,
  sides: [rectFaces(C.x0 - 1, C.z0, C.x0, C.z1).east, rectFaces(C.x1, C.z0, C.x1 + 1, C.z1).west],
  near: rectFaces(C.x0, C.z1, C.x1, C.z1 + 1).north,
});
/** a court: paved floor, four walls, flat arches on every storey. Everything in it is flat on the walls: the cells stay open to the sky */
function yard(c: BCtx, C: { x0: number; x1: number; z0: number; z1: number }, floor: Surface, profile: ArchProfile, A: Surface, B: Surface): void {
  const y0 = c.base, Y = yardFaces(C), W = surf(c, c.wall), D = surf(c, DARK);
  surf(c, floor).quadW([C.x0, y0 + 0.02, C.z1], [C.x1, y0 + 0.02, C.z1], [C.x1, y0 + 0.02, C.z0], [C.x0, y0 + 0.02, C.z0], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0], [0.62, 0.62, 0.74, 0.74]);
  for (const f of [Y.far, ...Y.sides, Y.near]) {
    fquad(W, f, 0, f.len, y0, c.H, 0, y0, 0.62, 0.96);
    if (f === Y.near) continue;
    const n = Math.max(1, Math.round(f.len / 1.15)), bw = f.len / n;
    for (let k = 0; k < c.floors; k++) for (let i = 0; i < n; i++) {
      const t = (i + 0.5) * bw, hw = Math.min(0.38, bw * 0.34), y = y0 + k * c.fh, sp = y + Math.min(c.fh - 0.75, 1.35);
      archFill(D, f, t, hw, y + (k ? 0.5 : 0.02), sp, profile, 0.008);
      voussoirs(f, t, hw, sp, profile, 0.012, 0.14, surf(c, A), surf(c, B));
      if (k) fquad(surf(c, OLDWOOD), f, t - hw - 0.1, t + hw + 0.1, y + 0.42, y + 0.52, 0.012, y);
      else if (c.b.litWindows && (i + c.ch.accent) % 2) adecal(c.K('openLit'), fp(f, t, y + 0.85, 0.01), f.n, 'ar.win');
    }
  }
}

// ---------------- Cairo ----------------
/** A wide bay of turned-wood lattice standing out over the street on brackets, with a sloping hood. */
function roshan(c: BCtx, f: Face, tc: number, w: number, y0: number, h: number, d0: number, dp: number): void {
  const L = surf(c, LATTICE), T = surf(c, OLDWOOD), t0 = tc - w / 2, t1 = tc + w / 2, d1 = d0 + dp, y1 = y0 + h, up: V3 = [0, 1, 0];
  const n = Math.max(1, Math.floor(w / 0.66)), step = w / n;
  for (let i = 0; i <= n; i++) { const t = t0 + 0.08 + ((w - 0.16) * i) / n; fbox(T, f, t - 0.06, t + 0.06, y0 - 0.44, y0 - 0.12, d0, d0 + dp * 0.4); fbox(T, f, t - 0.06, t + 0.06, y0 - 0.27, y0 - 0.12, d0 + dp * 0.4, d0 + dp * 0.8, { skip: { bottom: false } }); }
  fbox(T, f, t0 - 0.07, t1 + 0.07, y0 - 0.12, y0, d0, d1 + 0.07, { skip: { bottom: false } });
  L.quadW(fp(f, t0, y0, d1), fp(f, t1, y0, d1), fp(f, t1, y1, d1), fp(f, t0, y1, d1), f.u, up, 0, y0, f.n);
  for (const s of [-1, 1]) { const t = tc + (s * w) / 2; L.quadW(fp(f, t, y0, d0), fp(f, t, y0, d1), fp(f, t, y1, d1), fp(f, t, y1, d0), f.n, up, 0, y0, [f.u[0] * s, 0, f.u[2] * s]); }
  const rails = h > 2.6 ? [0, 0.17, 0.44, 0.56, 0.83, 1] : [0, 0.28, 0.8, 1];
  for (let i = 0; i <= n; i++) fbox(T, f, t0 + i * step - 0.045, t0 + i * step + 0.045, y0, y1, d1 - 0.03, d1 + 0.04);
  for (const r of rails) fbox(T, f, t0 - 0.03, t1 + 0.03, y0 + r * h - 0.04, y0 + r * h + 0.04, d1 - 0.03, d1 + 0.055, { skip: { bottom: false } });
  // small shutters let into the lattice; lamps show through some of them at night
  const lit = c.b.litWindows;
  for (const v of h > 2.6 ? [0.305, 0.695] : [0.54]) for (let i = 0; i < n; i++) if ((i + Math.round(v * 9) + c.ch.accent) % 2 === 0 || n === 1) adecal(c.K(lit ? 'openLit' : 'open'), fp(f, t0 + (i + 0.5) * step, y0 + v * h, d1 + 0.012), f.n, 'ar.win');
  // hood with a cut valance
  const o = 0.14, yh = y1 + 0.3;
  T.quadW(fp(f, t0 - o, yh, d0), fp(f, t1 + o, yh, d0), fp(f, t1 + o, y1 + 0.02, d1 + o), fp(f, t0 - o, y1 + 0.02, d1 + o), f.u, up, 0, y1, [f.n[0] * 0.5, 1, f.n[2] * 0.5]);
  for (const s of [-1, 1]) T.tri(fp(f, tc + s * (w / 2 + o), yh, d0), fp(f, tc + s * (w / 2 + o), y1 + 0.02, d0), fp(f, tc + s * (w / 2 + o), y1 + 0.02, d1 + o), [[0, 0.3], [0, 0], [0.5, 0]], [f.u[0] * s, 0, f.u[2] * s], 0.8);
  fbox(T, f, t0 - o, t1 + o, y1 - 0.1, y1 + 0.03, d1 + o - 0.05, d1 + o, { skip: { bottom: false } });
}

/** open shop fronts between the door and the corners: goods on show, a stone bench, a reed shade on poles */
function stallRow(c: BCtx, f: Face, t0: number, t1: number, d: number, id: (i: number) => string, shade: boolean): void {
  const n = Math.floor((t1 - t0) / 1.8);
  for (let i = 0; i < n; i++) {
    const t = t0 + ((i + 0.5) * (t1 - t0)) / n, { w, h } = asz(id(i)), y = c.base + 0.36;
    fbox(surf(c, OLDWOOD), f, t - w / 2 - 0.07, t + w / 2 + 0.07, y - 0.04, y + h + 0.08, d, d + 0.05, { skip: backSkip(f) });
    adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f, t, y + h / 2, d + 0.05), f.n, id(i));
    fbox(surf(c, PALE), f, t - w / 2 - 0.1, t + w / 2 + 0.1, c.base - 0.3, y - 0.02, d, d + 0.46);
    for (const [q, r, g, col] of [[-0.5, 0.13, 0.2, 0], [-0.18, 0.11, 0.15, 1], [0.44, 0.15, 0.24, 2]] as const) {
      const p = fp(f, t + q, 0, d + 0.26), s = c.K('limewash', ([[0.72, 0.26, 0.14], [0.86, 0.6, 0.2], [0.34, 0.42, 0.34]] as Tint[])[(col + i) % 3]);
      cylinder(s, s, p[0], p[2], y - 0.02, y + g, r, 7);
    }
  }
  if (!shade || !n) return;
  const y = c.base + 2.42, M = c.K('mat', [0.94, 0.86, 0.7]), a = t0 + 0.08, b = t1 - 0.08;
  M.quadW(fp(f, a, y - 0.34, d + 1.05), fp(f, b, y - 0.34, d + 1.05), fp(f, b, y, d), fp(f, a, y, d), f.u, f.n, 0, 0, [f.n[0] * 0.3, 1, f.n[2] * 0.3]);
  M.quadW(fp(f, a, y - 0.5, d + 1.05), fp(f, b, y - 0.5, d + 1.05), fp(f, b, y - 0.34, d + 1.05), fp(f, a, y - 0.34, d + 1.05), f.u, [0, 1, 0], 0, 0, f.n);
  for (const t of [a + 0.06, b - 0.06]) fbox(surf(c, OLDWOOD), f, t - 0.04, t + 0.04, c.base - 0.1, y - 0.36, d + 0.94, d + 1.02);
}

/** the tall stone portal of mosques, khans and great houses: striped jambs, a stalactite hood, an inscription band; stands `out` before the wall; `skin` is how thick the facing in front of the wall is there, so the doorway is not buried in it */
function portal(c: BCtx, f: Face, t: number, top: number, out = 0.34, skin = 0): void {
  const { w, h } = asz('ot.portal'), a = w / 2, b = a + 0.42, y = c.base + h;
  for (const s of [-1, 1]) ablaqBlock(c, f, Math.min(t + s * a, t + s * b), Math.max(t + s * a, t + s * b), c.base - 0.3, y, 0, out);
  fquad(surf(c, PALE), f, t - a, t + a, c.base - 0.05, y, skin + 0.015, c.base);
  adecal(c.K('open'), fp(f, t, c.base + h / 2, skin + 0.02), f.n, 'ot.portal');
  if (top > y + 0.2) {
    ablaqBlock(c, f, t - b, t + b, y, top, 0, out);
    const m = (y + top) / 2, k = Math.min(0.16, (top - y) * 0.25);
    fbox(surf(c, ZELLIGE), f, t - b + 0.12, t + b - 0.12, m - k, m + k, out, out + 0.03, { skip: backSkip(f) });
  }
  fbox(surf(c, PALE), f, t - b - 0.07, t + b + 0.07, top - 0.02, top + 0.12, 0, out + 0.07, { skip: { bottom: false } });
  for (const s of [-1, 1]) fbox(surf(c, PALE), f, t + s * (a + 0.2) - 0.24, t + s * (a + 0.2) + 0.24, c.base - 0.3, c.base + 0.4, out, out + 0.3);
}

/** the everyday door: brass-studded leaf in a stone frame under a lintel of jointed coloured stones */
function streetDoor(c: BCtx, f: Face, t: number, d = 0): void {
  doorAt(c, f, t, { id: 'sw.door', frame: PALE, pad: 0.16, d, step: PALE });
  const y = c.base + asz('sw.door').h + 0.02, [A, B] = ABLAQ[c.b.wall];
  for (let i = 0; i < 7; i++) fquad(c.K('ashlar', i & 1 ? A : B), f, t - 0.76 + (i * 1.52) / 7, t - 0.76 + ((i + 1) * 1.52) / 7, y, y + 0.24, d + 0.108, y);
}

const TRADE = ['ot.shop0', 'ot.shop1', 'ot.shop2', 'ot.shop3'];
const HAN_KINDS: readonly BuildingKind[] = ['palace', 'bank', 'guild'];

function cairoHouse(c: BCtx): void {
  const f = c.front, kind = c.b.kind, jut = arabianJetty(c.b), g1 = c.base + c.fh, W = surf(c, c.wall), C = arabianCourt(c.b, 'bayt'), rich = HAN_KINDS.includes(kind);
  const arcade = c.feats.has('arcade') && c.b.features.includes('arcade') ? Math.min(1, (c.z1 - c.z0) * 0.4) : 0;
  c.arcade = arcade;
  for (const s of Object.values(c.F)) {
    ablaq(c, s, 0, s.len, c.base - 0.3, c.floors > 1 ? g1 : c.base + 1.2, s === f ? -arcade : 0);
    const y = c.floors > 1 ? g1 : c.base + 1.2;
    if (s === f && jut) fbox(W, f, 0, f.len, g1, c.H, 0, jut, { v0: c.base, skip: { bottom: false } });
    else fquad(W, s, 0, s.len, y, c.H, s === f && c.floors === 1 ? -arcade : 0, c.base, 0.94, 1);
  }
  if (arcade) {
    surf(c, OLDWOOD).quadW(fp(f, 0, g1 - 0.01, -arcade), fp(f, f.len, g1 - 0.01, -arcade), fp(f, f.len, g1 - 0.01, 0), fp(f, 0, g1 - 0.01, 0), f.u, f.n, 0, 0, [0, -1, 0], [0.5, 0.5, 0.6, 0.6]);
    arcadeFront(c, { profile: 'pointed', pier: PALE, arch: { mat: 'ashlar', tint: ABLAQ[c.b.wall][1] }, bay: 2, depth: arcade, spring: Math.min(1.5, c.fh - 1.15) });
  }
  // stone brackets and a moulding carry the upper storeys
  if (jut) for (const t of bays(f.len, 0.95, 0.05)) { fbox(surf(c, PALE), f, t - 0.11, t + 0.11, g1 - 0.42, g1 - 0.1, 0, jut * 0.55); fbox(surf(c, PALE), f, t - 0.11, t + 0.11, g1 - 0.2, g1, jut * 0.4, jut, { skip: { bottom: false } }); }
  for (const s of [f, c.F.east, c.F.west]) for (let k = 1; k < c.floors; k++) { const d = s === f ? jut : 0; fbox(surf(c, PALE), s, 0, s.len, c.base + k * c.fh - 0.06, c.base + k * c.fh + 0.08, d, d + 0.05, { skip: { bottom: false } }); }

  // ground floor
  const dt = c.doorT, grand = rich && c.fh * c.floors > 3.5 && !arcade;
  if (grand) portal(c, c.doorF, dt, Math.min(c.H - 0.3, c.base + Math.max(3.4, c.fh + 0.8)), 0.22);
  else if (kind === 'warehouse') doorAt(c, c.doorF, dt, { id: 'ib.wide', frame: PALE, tint: CEDAR, pad: 0.16, step: PALE });
  else streetDoor(c, c.doorF, dt, c.doorF === f ? -arcade : 0);
  const half = grand ? 1.5 : kind === 'warehouse' ? 1.25 : 0.95;
  const runs: [number, number][] = c.doorF === f ? [[0.15, dt - half], [dt + half, f.len - 0.15]] : [[0.15, f.len - 0.15]];
  const trade = (i: number) => TRADE[(i + c.ch.accent) & 3];
  for (const [a, b] of runs) {
    if (kind === 'shop' || kind === 'tavern') { stallRow(c, f, a, b, -arcade, kind === 'tavern' ? () => 'ot.cafe' : trade, !arcade); continue; }
    for (const t of b - a > 0.9 ? bays(b - a, 1.7, 0.1) : []) windowAt(c, f, a + t, c.base + 1.55, { id: 'ar.grille', lit: c.b.litWindows && c.r() < 0.6, frame: PALE, pad: 0.07, d: -arcade });
  }

  // upper storeys: the lattice bays take nearly the whole front
  const ptop = Math.min(c.H - 0.3, c.base + Math.max(3.4, c.fh + 0.8));
  if (grand && c.doorF === f && c.H - ptop > 1.6) roshan(c, f, dt, Math.min(2.6, f.len * 0.5), ptop + 0.58, c.H - ptop - 1.02, jut, 0.42);
  const n = Math.max(1, Math.round(f.len / 2.7)), bw = f.len / n, tall = c.floors >= 3 && c.ch.ornament ? c.ch.tint % n : -1;
  const skip = (t: number, k: number) => grand && c.doorF === f && k === 1 && Math.abs(t - dt) < 1.6 + bw * 0.4;
  for (let k = 1; k < c.floors; k++) for (let i = 0; i < n; i++) {
    const t = (i + 0.5) * bw, y = c.base + k * c.fh, w = Math.min(3.2, bw * (kind === 'warehouse' ? 0.5 : 0.84));
    if (skip(t, k)) { if (Math.abs(t - dt) > 1.75) windowAt(c, f, t, y + 1.4, { id: 'ar.win', lit: c.b.litWindows, frame: PALE, pad: 0.06, d: jut }); continue; }
    if (i === tall) { if (k === 1) roshan(c, f, t, w, y + 0.5, 2 * c.fh - 1.05, jut, 0.46); if (k > 2) roshan(c, f, t, w, y + 0.5, c.fh - 0.95, jut, 0.4); continue; }
    if (kind === 'warehouse' && (i + k) % 2) { windowAt(c, f, t, y + 1.3, { id: 'ar.grille', lit: false, frame: PALE, pad: 0.07, d: jut }); continue; }
    roshan(c, f, t, w, y + 0.5, c.fh - 0.95, jut, 0.46 - 0.05 * ((i + k) % 2));
  }
  const free = (s: Face) => { const x = s.side === 'east' ? c.x1 : c.x0 - 1; for (let z = c.z0; z < c.z1; z++) if (c.P.buildingAt(x, z)) return false; return true; };
  for (const s of [c.F.east, c.F.west, c.F.north]) {
    if (c.doorF !== s) for (const t of bays(s.len, 2.4, 0.4)) if (c.r() < 0.6) windowAt(c, s, t, c.base + 1.6, { id: 'ar.slit', lit: false });
    const open = s !== c.F.north && free(s) && s.len >= 3 && kind !== 'warehouse';
    for (let k = 1; k < c.floors; k++) {
      const y = c.base + k * c.fh, mid = s.len / 2;
      if (open && (k + c.ch.accent) % 2 === (s.side === 'east' ? 0 : 1)) roshan(c, s, mid, Math.min(1.9, s.len * 0.5), y + 0.5, c.fh - 0.95, 0, 0.38);
      else for (const t of bays(s.len, 1.7, 0.5)) windowAt(c, s, t, y + 1.4, { id: 'ar.win', lit: c.b.litWindows && c.r() < 0.6, frame: PALE, pad: 0.05 });
    }
  }
  if (C) yard(c, C, SLABS, 'pointed', { mat: 'ashlar', tint: ABLAQ[c.b.wall][0] }, { mat: 'ashlar', tint: ABLAQ[c.b.wall][1] });
}

/** what stands about on a flat roof, clear of the court and the back row: mats with grain or peppers drying, water jars, a washing line, a low lattice screen */
function roofLife(c: BCtx, C: { x0: number; x1: number; z0: number; z1: number } | null, pots: boolean, list: readonly Piece[]): void {
  const mix = c.b.x * 7 + c.b.z * 3 + c.b.variant, w = c.x1 - c.x0, z = C ? (C.z1 + c.z1) / 2 : c.z1 - 1.0, y = c.H, reeds = list.find((m) => m.role === 'reeds');
  if (c.z1 - c.z0 < 3) return;
  if (reeds && reeds.t === 'box') for (const px of [reeds.x0 + 0.06, reeds.x1 - 0.06]) for (const pz of [reeds.z0 + 0.06, reeds.z1 - 0.06]) box(surf(c, OLDWOOD), [px - 0.035, y, pz - 0.035], [px + 0.035, reeds.y0, pz + 0.035]);
  const dry: Tint[] = [[1.25, 0.4, 0.26], [1.25, 0.98, 0.5], [0.7, 0.5, 0.34]], cloth: Tint[] = [[1.1, 1.08, 1.02], [0.36, 0.5, 0.72], [0.86, 0.42, 0.3], [0.94, 0.8, 0.5]];
  if (reeds && reeds.t === 'box') { const x = reeds.x0 + 0.85, zr = reeds.z0 + 0.6; box(c.K('mat', [0.86, 0.5, 0.38]), [x - 0.6, y, zr - 0.4], [x + 0.6, y + 0.04, zr + 0.4]); }
  for (const [i, k] of (reeds ? [0.14, 0.88] : [0.2, 0.5, 0.8]).entries()) {
    const x = Math.min(c.x1 - 0.75, Math.max(c.x0 + 0.75, c.x0 + w * k)), what = (i * 3 + mix) % 7;
    if (what < 2) { box(c.K('mat', [0.94, 0.86, 0.7]), [x - 0.48, y, z - 0.34], [x + 0.48, y + 0.03, z + 0.34]); box(c.K('daub', dry[(mix + i) % 3]), [x - 0.36, y + 0.03, z - 0.23], [x + 0.36, y + 0.07, z + 0.23]); }
    else if (what === 2) { if (pots) jars(c.P, x, z, y, 11 + mix, [1.15, 0.8, 0.6]); }
    else if (what === 3 && w >= 4) {
      const T = surf(c, OLDWOOD), half = 0.72;
      for (const s of [-1, 1]) box(T, [x + s * half - 0.03, y, z - 0.03], [x + s * half + 0.03, y + 1.15, z + 0.03]);
      for (let j = 0; j < 3; j++) { const a = x - half + 0.1 + j * 0.44, drop = 0.42 + 0.1 * ((j + mix) % 3), g = c.K('limewash', cloth[(j + mix) % 4]); for (const n of [1, -1]) g.quadW([a, y + 1.08 - drop, z], [a + 0.38, y + 1.08 - drop, z], [a + 0.38, y + 1.08, z], [a, y + 1.08, z], [1, 0, 0], [0, 1, 0], 0, 0, [0, 0, n]); }
    } else if (what === 4) box(surf(c, LATTICE), [x - 0.55, y, z - 0.02], [x + 0.55, y + 0.36, z + 0.02]);
  }
}

/** the malqaf's open mouth, on the north side */
function scoopMouth(c: BCtx, list: readonly Piece[]): void {
  for (const m of list) if (m.t === 'roof' && m.role === 'scoop') {
    const N = rectFaces(m.x0, m.z0, m.x1, m.z1), top = m.y0 + (m.z1 - m.z0) * m.pitch;
    fquad(surf(c, DARK), N.north, 0.12, N.north.len - 0.12, m.y0 + 0.08, top - 0.12, 0.012, 0);
    // battens down the slope and a frame at the foot
    const S = surf(c, OLDWOOD), d = m.z1 - m.z0;
    for (const x of [m.x0 - 0.04, (m.x0 + m.x1) / 2, m.x1 + 0.04]) S.quadW([x - 0.05, m.y0 - 0.02, m.z1 + 0.04], [x + 0.05, m.y0 - 0.02, m.z1 + 0.04], [x + 0.05, m.y0 + d * m.pitch + 0.03, m.z0], [x - 0.05, m.y0 + d * m.pitch + 0.03, m.z0], [1, 0, 0], [0, 1, 0], 0, 0, [0, 1, m.pitch]);
    adecal(c.K('open'), [(m.x0 + m.x1) / 2, m.y0 - 0.28, m.z1], [0, 0, 1], 'ar.slit');
  }
}

/** Carved stone shell: every facet of the dome split so that light and dark stone run round it in zigzags, or in upright ribs. */
function carvedDome(c: BCtx, m: Extract<Piece, { t: 'dome' }>, light: Surface, dark: Surface, zigzag: boolean): number {
  const A = surf(c, light), B = surf(c, dark), prof: [number, number][] = [];
  for (let k = 0; k <= m.rings; k++) { const a = ((k / m.rings) * Math.PI) / 2; prof.push([k === m.rings ? 0 : m.r * Math.cos(a) * (1 - m.point * 0.18 * Math.sin(a) ** 3), m.r * Math.sin(a) * (1 + m.point * 0.45)]); }
  const w = (2 * Math.PI * m.r) / m.segs;
  for (let i = 0; i < m.segs; i++) {
    const am = ((i + 0.5) / m.segs) * Math.PI * 2, bulge = zigzag ? 1 : i & 1 ? 1.0 : 1.035;
    const P = (j: number, k: number): V3 => { const a = ((i + j) / m.segs) * Math.PI * 2; return [m.x + Math.cos(a) * prof[k][0] * bulge, m.y0 + prof[k][1], m.z + Math.sin(a) * prof[k][0] * bulge]; };
    for (let k = 0; k < m.rings; k++) {
      const n: V3 = [Math.cos(am) * (prof[k + 1][1] - prof[k][1]), prof[k][0] - prof[k + 1][0], Math.sin(am) * (prof[k + 1][1] - prof[k][1])], sh = 0.84 + (0.16 * k) / m.rings, u = i * w;
      const a = P(0, k), b = P(1, k), d = P(1, k + 1), e = P(0, k + 1), last = k === m.rings - 1;
      if (!zigzag) { const g = i & 1 ? B : A; if (last) g.tri(a, b, d, [[u, k * w], [u + w, k * w], [u + w / 2, (k + 1) * w]], n, sh); else g.quad(a, b, d, e, [[u, k * w], [u + w, k * w], [u + w, (k + 1) * w], [u, (k + 1) * w]], n, [sh, sh, sh, sh]); continue; }
      if (last) { A.tri(a, b, d, [[u, 0], [u + w, 0], [u + w / 2, w]], n, sh); continue; }
      const up = i & 1;
      B.tri(a, b, up ? e : d, [[u, 0], [u + w, 0], [up ? u : u + w, w]], n, sh);
      A.tri(up ? b : a, d, e, [[up ? u + w : u, 0], [u + w, w], [u, w]], n, sh);
    }
  }
  return m.y0 + prof[m.rings][1];
}
function crescent(c: BCtx, x: number, z: number, y: number): void {
  const g = surf(c, BRASS);
  box(g, [x - 0.025, y - 0.1, z - 0.025], [x + 0.025, y + 0.5, z + 0.025]);
  cylinder(g, g, x, z, y + 0.08, y + 0.22, 0.08, 6);
  adecal(c.K('ornament'), [x, y + 0.78, z], [0, 0, 1], 'ot.crescent', false, 0);
  c.roofTop = Math.max(c.roofTop, y + 1.0);
}

/** what the bare drums and boxes of domes and minarets still need: slits, niches, parapets, columns, crescents */
function dressSpires(c: BCtx, list: readonly Piece[], zigzag: boolean): void {
  const lit = c.b.litWindows, [A, B] = ABLAQ[c.b.wall].map((t): Surface => ({ mat: 'ashlar', tint: t }));
  const seen = (seg: number, rot: number) => Array.from({ length: seg }, (_, i) => rot + ((i + 0.5) / seg) * Math.PI * 2).filter((a) => Math.sin(a) > -0.2);
  const onDrum = (m: { x: number; z: number }, r: number, a: number, y: number, id: string, g: Geo) => adecal(g, [m.x + Math.cos(a) * r, y, m.z + Math.sin(a) * r], [Math.cos(a), 0, Math.sin(a)], id);
  for (const m of list) {
    if (m.t === 'dome' && m.role === 'carved') crescent(c, m.x, m.z, carvedDome(c, m, PALE, { mat: 'ashlar', tint: mul(B.tint, 0.94) }, zigzag) - 0.04);
    else if (m.t === 'dome' && m.role === 'bulb') crescent(c, m.x, m.z, m.y0 + m.r * 1.4);
    else if (m.t === 'box' && m.role === 'cube') for (const f of [rectFaces(m.x0, m.z0, m.x1, m.z1).south, rectFaces(m.x0, m.z0, m.x1, m.z1).east, rectFaces(m.x0, m.z0, m.x1, m.z1).west]) {
      if (m.y1 - m.y0 > 0.95) for (const t of f.len > 2 ? [f.len / 2 - 0.45, f.len / 2 + 0.45] : [f.len / 2]) adecal(c.K(lit ? 'openLit' : 'open'), fp(f, t, (m.y0 + m.y1) / 2 + 0.02, 0), f.n, 'ot.small');
    }
    else if (m.t === 'drum' && m.role === 'drum') for (const a of seen(m.seg, 0)) onDrum(m, m.r0 * Math.cos(Math.PI / m.seg) + 0.005, Math.round(a / (Math.PI / 8)) * (Math.PI / 8), (m.y0 + m.y1) / 2, 'ar.slit', c.K(lit ? 'openLit' : 'open'));
    else if (m.t === 'drum' && m.role === 'slab') {
      // the pierced parapet round a balcony
      const top = m.y1 + 0.38, r = m.r0 * 0.97, seg = m.seg, off = Math.PI / seg;
      arcBlock(c.K('lattice', [2.1, 1.95, 1.7]), m.x, m.z, m.y1, top - 0.07, r - 0.05, r, off, off + Math.PI * 2, seg);
      arcBlock(surf(c, PALE), m.x, m.z, top - 0.08, top, r - 0.08, r + 0.03, off, off + Math.PI * 2, seg);
    } else if (m.t === 'drum' && m.role === 'eight') {
      const r = m.r0 * Math.cos(Math.PI / 8) + 0.01, h = m.y1 - m.y0;
      for (const a of [0, 1, 2, 3, 4].map((i) => (i * Math.PI) / 4)) {
        const nx = Math.cos(a), nz = Math.sin(a), hw = Math.min(0.27, m.r0 * 0.27), f: Face = { side: 'south', a: [m.x + nx * r, 0, m.z + nz * r], u: [nz, 0, -nx], n: [nx, 0, nz], len: 0 };
        archFill(surf(c, a % (Math.PI / 2) < 0.01 ? DARK : { mat: 'ashlar', tint: mul(A.tint, 0.72) }), f, 0, hw * 0.8, m.y0 + h * 0.3, m.y0 + h * 0.62, 'pointed', 0.012);
        voussoirs(f, 0, hw * 0.8, m.y0 + h * 0.62, 'pointed', 0.016, 0.1, surf(c, A), surf(c, B));
        for (const s of [-1, 1]) fquad(surf(c, B), f, Math.min(s * hw, s * (hw + 0.05)), Math.max(s * hw, s * (hw + 0.05)), m.y0 + h * 0.28, m.y0 + h * 0.62, 0.014, 0);
      }
      for (const k of [0.1, 0.88]) frustum(surf(c, B), { x: m.x, z: m.z, r0: m.r0 + 0.025, r1: m.r0 + 0.025, y0: m.y0 + h * k, y1: m.y0 + h * k + 0.12, seg: 8 });
    } else if (m.t === 'drum' && m.role === 'round') {
      const h = m.y1 - m.y0, n = Math.max(3, Math.round(h / 0.44));
      for (let i = 0; i < n; i++) frustum(surf(c, B), { x: m.x, z: m.z, r0: m.r0 + 0.012, r1: m.r0 + 0.012, y0: m.y0 + ((i + 0.3) * h) / n, y1: m.y0 + ((i + 0.72) * h) / n, seg: m.seg });
    } else if (m.t === 'drum' && m.role === 'pavilion') {
      const P = surf(c, PALE), y0 = m.y0 - (m.y1 - m.y0) * 0 , core = list.find((q) => q.t === 'drum' && q.role === 'core' && Math.abs(q.x - m.x) < 0.01 && Math.abs(q.y1 - m.y0) < 0.01), yb = core && core.t === 'drum' ? core.y0 : y0 - 0.8;
      for (let i = 0; i < 8; i++) { const a = ((i + 0.5) * Math.PI) / 4; cylinder(P, null, m.x + Math.cos(a) * m.r0 * 0.84, m.z + Math.sin(a) * m.r0 * 0.84, yb, m.y0, 0.05, 5); }
    } else if (m.t === 'drum' && m.role === 'muqarnas') {
      // two rows of little hanging niches under the balcony
      const h = m.y1 - m.y0, N = m.seg === 4 ? 0 : 16;
      for (const [k, j] of [[0.3, 0], [0.72, 0.5]] as const) for (let i = 0; i < N; i++) { const a = ((i + j) / N) * Math.PI * 2, r = (m.r0 + (m.r1 - m.r0) * k) * Math.cos(Math.PI / m.seg) + 0.03; if (Math.sin(a) > -0.3) box(surf(c, DARK), [m.x + Math.cos(a) * r - 0.045, m.y0 + h * k - 0.07, m.z + Math.sin(a) * r - 0.045], [m.x + Math.cos(a) * r + 0.045, m.y0 + h * k + 0.05, m.z + Math.sin(a) * r + 0.045]); }
    }
  }
}

/** striped stone walls with shallow tall panels, a barred window below and coloured glass above in each */
function mosqueWalls(c: BCtx, plan: { door: number; half: number; big: boolean }): void {
  const lit = c.b.litWindows, y0 = c.base - 0.3, top = c.H;
  for (const f of Object.values(c.F)) {
    ablaq(c, f, 0, f.len, y0, top);
    if (f.side === 'north') continue;
    const out = 0.1, hi = Math.min(top - 0.55, c.base + 4.9), edge: number[] = [0], keep = (t: number) => !(f === c.front && Math.abs(t - plan.door) < plan.half + 0.75) && !(f === c.doorF && Math.abs(t - c.doorT) < 1.9);
    for (const t of bays(f.len, 1.75, 0.35)) {
      if (!keep(t)) continue;
      edge.push(t - 0.5, t + 0.5);
      windowAt(c, f, t, c.base + 1.6, { id: 'ot.grille', lit: lit && c.r() < 0.7, frame: PALE, pad: 0.07 });
      if (hi > c.base + 3.9) adecal(c.K(lit ? 'openLit' : 'open'), fp(f, t, Math.min(hi - 1.0, c.base + 3.5), 0.012), f.n, 'ot.stained');
      for (let i = 0; i < 3; i++) for (let j = 0; j < 5 - i; j++) { const s = t + (j - (4 - i) / 2) * 0.2; if (Math.abs(s - t) < 0.46) fbox(surf(c, PALE), f, s - 0.085, s + 0.085, hi - 0.16 * (3 - i), hi - 0.16 * (2 - i), 0, 0.03 + 0.028 * i, { skip: { bottom: false } }); }
    }
    edge.push(f.len);
    if (edge.length === 2) continue;
    for (let i = 0; i < edge.length; i += 2) {
      const a = edge[i], b = edge[i + 1];
      ablaq(c, f, a, b, c.base + 0.55, hi, out);
      for (const [t, s] of [[a, -1], [b, 1]] as const) surf(c, PALE).quadW(fp(f, t, c.base + 0.55, 0), fp(f, t, c.base + 0.55, out), fp(f, t, hi, out), fp(f, t, hi, 0), f.n, [0, 1, 0], 0, 0, [f.u[0] * s, 0, f.u[2] * s], [0.8, 0.8, 0.9, 0.9]);
    }
    ablaqBlock(c, f, 0, f.len, hi, top - 0.12, 0, out);
    ablaqBlock(c, f, 0, f.len, y0, c.base + 0.55, 0, out + 0.03);
    fbox(surf(c, PALE), f, -out, f.len + out, top - 0.14, top + 0.02, 0, out + 0.08, { skip: { bottom: false } });
  }
}

const CAIRO_ROLES = (c: BCtx): Record<string, Surface> => {
  const [a, b] = ABLAQ[c.b.wall].map((t): Surface => ({ mat: 'ashlar', tint: t }));
  return { deck: { mat: 'screed', tint: [1.06, 0.91, 0.69] }, reeds: { mat: 'mat', tint: [0.86, 0.76, 0.58] }, parapet: c.wall, kerb: PALE, crest: PALE, stairhead: c.wall, mould: PALE, scoopfoot: c.wall, scoop: { mat: 'wood', tint: [0.86, 0.64, 0.44] }, 'scoop-end': OLDWOOD, cube: a, shoulder: PALE, drum: a, foot: a, eight: a, round: a, muqarnas: PALE, slab: PALE, core: PALE, pavilion: PALE, bulb: PALE, kiosk: a, planks: { mat: 'wood', tint: [0.76, 0.58, 0.42] }, screen: LATTICE, skylight: OLDWOOD, body: a, drumtower: a, b };
};

function cairo(c: BCtx, form: ArForm): void {
  const list = arabianPieces(c.b, form, c.ch, c.base), C = arabianCourt(c.b, form), f = c.front, R = CAIRO_ROLES(c), [A, B] = ABLAQ[c.b.wall].map((t): Surface => ({ mat: 'ashlar', tint: t })), dt = c.doorT;
  const pieces = () => drawPieces(c, list.filter((m) => !(m.t === 'dome' && m.role === 'carved') && m.role !== 'gallery'), R, OLDWOOD);
  const zigzag = c.ch.accent % 2 === 0;
  c.parapetTop = c.H + 0.42;
  if (form === 'bayt') {
    cairoHouse(c);
    pieces();
    scoopMouth(c, list);
    if (!c.b.features.includes('crenellated')) roofLife(c, C, true, list);
    if (c.b.kind === 'harbor') flagpole(c, c.x1 - 0.6, c.z1 - 0.6, c.parapetTop, 2.6, c.P.port.flag, TIMBER);
    if (c.b.kind === 'warehouse') crates(c, f, [0.5, f.len - 0.5], 2);
  } else if (form === 'mosque' || form === 'tomb') {
    // mamlukPlan speaks port coordinates; the walls and the portal want the distance along the front
    const M = form === 'mosque' ? mamlukPlan(c.b, c.ch.ornament) : null, plan = M ? { ...M, door: M.door - c.b.x } : { door: dt, half: 0.7, big: false };
    mosqueWalls(c, plan);
    pieces();
    dressSpires(c, list, zigzag);
    if (form === 'mosque') {
      portal(c, f, plan.door, Math.min(c.H + 0.35, c.base + 5.6), 0.34, 0.14); // mosqueWalls faces the wall up to 0.13 thick
      if (c.doorF !== f) streetDoor(c, c.doorF, dt);
      if (C) yard(c, C, SLABS, 'pointed', A, B);
      // stripes and blind arches on the square foot of the minaret, clear of the roof
      for (const m of list) if (m.t === 'box' && m.role === 'foot') minaretFoot(c, m, c.H - 1.2);
    } else streetDoor(c, c.doorF, dt, 0.02);
  } else if (form === 'mamluk') {
    pieces();
    dressSpires(c, list, zigzag);
    const shaft = list.filter((m) => m.t === 'box' && m.role === 'foot').pop();
    if (shaft && shaft.t === 'box') { minaretFoot(c, shaft, c.base + 1.05); const F = rectFaces(shaft.x0, shaft.z0, shaft.x1, shaft.z1)[c.doorF.side]; fbox(surf(c, PALE), F, F.len / 2 - 0.6, F.len / 2 + 0.6, c.base - 0.3, c.base + 1.07, 0, 0.3); adecal(c.K('open'), fp(F, F.len / 2, c.base + 1.07 + 1.06, 0.03), F.n, 'sw.door'); }
  } else if (form === 'wikala') wikala(c, C, pieces);
  else if (form === 'qasaba') qasaba(c, pieces);
  else if (form === 'gate') cairoGate(c, pieces, () => dressSpires(c, list, zigzag));
  else if (form === 'sabil') {
    pieces();
    sabil(c);
  }
}

function minaretFoot(c: BCtx, m: { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }, from: number): void {
  const F = rectFaces(m.x0, m.z0, m.x1, m.z1), [A, B] = ABLAQ[c.b.wall].map((t): Surface => ({ mat: 'ashlar', tint: t }));
  for (const f of [F.south, F.east, F.west]) {
    ablaq(c, f, 0, f.len, Math.max(m.y0, c.base - 0.3), m.y1, 0.006);
    const h = m.y1 - from;
    if (h < 1.5) continue;
    const hw = Math.min(0.34, f.len * 0.22), sp = m.y1 - 0.42 - crownOf('pointed', hw);
    archFill(surf(c, DARK), f, f.len / 2, hw, sp - 0.6, sp, 'pointed', 0.014);
    voussoirs(f, f.len / 2, hw, sp, 'pointed', 0.018, 0.14, surf(c, A), surf(c, B));
    fbox(surf(c, OLDWOOD), f, f.len / 2 - hw - 0.12, f.len / 2 + hw + 0.12, sp - 0.68, sp - 0.6, 0, 0.18, { skip: { bottom: false } });
  }
}

/** The khan of the merchants: a striped ground floor with shops, one tall portal, above it storey on storey of close-set lattice windows. */
function wikala(c: BCtx, C: ReturnType<typeof arabianCourt>, pieces: () => void): void {
  const f = c.front, W = surf(c, c.wall), dt = c.doorT, y1 = c.base + Math.max(c.fh, 2.7), south = c.doorF === f, top = Math.min(c.H - 0.25, c.base + Math.max(3.7, c.fh + 1.2));
  for (const s of Object.values(c.F)) {
    ablaq(c, s, 0, s.len, c.base - 0.3, y1);
    fquad(W, s, 0, s.len, y1, c.H, 0, c.base, 0.94, 1);
    if (s.side !== 'north') fbox(surf(c, PALE), s, 0, s.len, y1 - 0.08, y1 + 0.1, 0, 0.09, { skip: { bottom: false } });
  }
  portal(c, c.doorF, dt, top, 0.3);
  for (const [a, b] of south ? [[0.2, dt - 1.55], [dt + 1.55, f.len - 0.2]] : [[0.2, f.len - 0.2]]) stallRow(c, f, a, b, 0, (i) => TRADE[(i + c.ch.accent + (a > 1 ? 2 : 0)) & 3], false);
  for (const s of [f, c.F.east, c.F.west]) {
    const n = Math.max(1, Math.floor((s.len - 0.3) / 1.2)), bw = (s.len - 0.3) / n;
    for (let k = 1; k < c.floors; k++) for (let i = 0; i < n; i++) {
      const t = 0.15 + (i + 0.5) * bw, y = c.base + k * c.fh + 0.55;
      if (s === c.doorF && y - 0.4 < top && Math.abs(t - dt) < 1.45 + bw * 0.4) continue;
      if (y < y1 + 0.1) { windowAt(c, s, t, y + 0.7, { id: 'ar.win', lit: c.b.litWindows && c.r() < 0.6, frame: PALE, pad: 0.05 }); continue; }
      roshan(c, s, t, Math.min(0.98, bw * 0.78), y, c.fh - 1.0, 0, 0.26);
    }
  }
  pieces();
  if (C) yard(c, C, SLABS, 'pointed', { mat: 'ashlar', tint: ABLAQ[c.b.wall][0] }, { mat: 'ashlar', tint: ABLAQ[c.b.wall][1] });
}

/** The covered street: shops with dwellings over them on both sides of a lane roofed with boards and matting. */
function qasaba(c: BCtx, pieces: () => void): void {
  const L = qasabaLane(c.b), f = c.front, W = surf(c, c.wall), [A, B] = ABLAQ[c.b.wall].map((t): Surface => ({ mat: 'ashlar', tint: t })), g1 = c.base + c.fh, t0 = L.x0 - c.x0, t1 = L.x1 - c.x0, w = t1 - t0, tc = (t0 + t1) / 2, side = t0 >= 1, D = c.z1 - c.z0;
  const rise = Math.min(c.H + 0.3, c.base + 3.6), hw = w / 2 - 0.16, sp = Math.max(c.base + 1.2, rise - crownOf('pointed', hw) - 0.35);
  for (const s of Object.values(c.F)) {
    const parts: [number, number][] = s === f || s.side === 'north' ? [[0, t0], [t1, s.len]] : [[0, s.len]];
    for (const [a, b] of parts) { if (b - a < 0.05) continue; ablaq(c, s, a, b, c.base - 0.3, Math.min(g1, c.H)); if (c.H > g1) fquad(W, s, a, b, g1, c.H, 0, c.base, 0.95, 1); }
  }
  // the mouth of the lane: a pointed arch, the two rows of booths running back into the shade
  archBay(surf(c, A), surf(c, B), f, tc, hw, w / 2, sp, c.H + 0.72, -0.4, 0.02, 'pointed', c.base);
  voussoirs(f, tc, hw, sp, 'pointed', 0.026, 0.24, surf(c, A), surf(c, B));
  for (const s of [-1, 1]) ablaqBlock(c, f, Math.min(tc + s * hw, tc + (s * w) / 2), Math.max(tc + s * hw, tc + (s * w) / 2), c.base - 0.3, sp, -0.4, 0.02);
  surf(c, { mat: 'flagstone', tint: [0.96, 0.88, 0.74] }).quadW([L.x0, c.base + 0.02, c.z1], [L.x1, c.base + 0.02, c.z1], [L.x1, c.base + 0.02, c.z0], [L.x0, c.base + 0.02, c.z0], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0], [0.8, 0.8, 0.35, 0.35]);
  const inner = [rectFaces(L.x0 - 1, c.z0, L.x0, c.z1).east, rectFaces(L.x1, c.z0, L.x1 + 1, c.z1).west];
  for (const s of inner) { fquad(W, s, 0, s.len, c.base, c.H, 0, c.base, 0.5, 0.42); for (const [i, t] of bays(D, 1.9, 0.5).entries()) adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(s, t, c.base + 1.25, 0.02), s.n, TRADE[(i + c.ch.accent) & 3]); }
  fquad(surf(c, DARK), rectFaces(L.x0, c.z0 - 1, L.x1, c.z0 + 0.04).south, 0, w, c.base, c.H + 0.7, 0, c.base);
  for (const s of [-1, 1]) for (const [i, z] of [c.z1 - 0.75, c.z1 - 1.5].entries()) if (z > c.z0 + 0.5) { const x = tc + c.x0 + s * (hw - 0.26); if (i) jars(c.P, x, z, c.base, 31 + i, [1.15, 0.8, 0.6]); else box(c.K('crate'), [x - 0.24, c.base, z - 0.24], [x + 0.24, c.base + 0.48, z + 0.24], { uv: 'decal' }); }
  // the fronts either side of the mouth
  if (side) for (const [i, [a, b]] of ([[0.12, t0 - 0.1], [t1 + 0.1, f.len - 0.12]] as const).entries()) {
    stallRow(c, f, a, b, 0, (k) => TRADE[(k + i * 2 + c.ch.tint) & 3], true);
    for (let k = 1; k < c.floors; k++) roshan(c, f, (a + b) / 2, Math.min(2.6, (b - a) * 0.86), c.base + k * c.fh + 0.5, c.fh - 0.95, 0, 0.42);
  }
  for (const s of [c.F.east, c.F.west]) for (const t of bays(s.len, 1.9, 0.4)) { windowAt(c, s, t, c.base + 1.5, { id: 'ar.grille', lit: false, frame: PALE, pad: 0.06 }); for (let k = 1; k < c.floors; k++) windowAt(c, s, t, c.base + k * c.fh + 1.35, { id: 'ar.win', lit: c.b.litWindows && c.r() < 0.6, frame: PALE, pad: 0.05 }); }
  if (c.doorF !== f && c.doorF.side !== 'north') streetDoor(c, c.doorF, c.doorT);
  pieces();
  // boards across the lane roof, mats over the gaps
  const y = c.H + 0.85, T = surf(c, OLDWOOD);
  for (let z = c.z0 + 0.1; z < c.z1 + 0.2; z += 0.62) box(T, [L.x0 - 0.2, y, z], [L.x1 + 0.2, y + 0.05, z + 0.09]);
}

/** Bab Zuwayla's way of building: a gate between two half-round towers, striped, with a gallery over the arch. */
function cairoGate(c: BCtx, pieces: () => void, dress: () => void): void {
  const r = gateRadius(c.b), z = c.z1 - r * 0.72, F = rectFaces(c.x0 + 0.05, c.z0, c.x1 - 0.05, z), f = F.south, tc = f.len / 2, half = Math.max(0.7, tc - 2 * r + 0.05), [A, B] = ABLAQ[c.b.wall].map((t): Surface => ({ mat: 'ashlar', tint: t }));
  pieces();
  const hw = Math.min(half * 0.82, 1.3), crown = crownOf('round', hw), sp = Math.min(c.base + 2.5, c.H - 1.3 - crown), y0 = c.base - 0.3;
  for (const s of [F.east, F.west, F.north]) ablaq(c, s, 0, s.len, y0, c.H);
  // front: solid either side, the arch between
  ablaq(c, f, 0, tc - half, y0, c.H);
  ablaq(c, f, tc + half, f.len, y0, c.H);
  for (const s of [-1, 1]) ablaqBlock(c, f, Math.min(tc + s * hw, tc + s * half), Math.max(tc + s * hw, tc + s * half), y0, sp, -0.9, 0);
  archBay(surf(c, A), surf(c, B), f, tc, hw, half, sp, c.H, -0.9, 0, 'round', c.base);
  voussoirs(f, tc, hw, sp, 'round', 0.012, 0.3, surf(c, A), surf(c, B));
  // the leaves, sheathed in iron, one ajar on a dark passage
  archFill(surf(c, DARK), f, tc, hw, c.base, sp, 'round', -0.88);
  const G = c.K('shutter', [0.5, 0.4, 0.34]), I = c.K('iron', [0.5, 0.48, 0.46]);
  for (const s of [-1, 1]) {
    fbox(G, f, Math.min(tc + s * hw, tc + s * (hw - 0.62)), Math.max(tc + s * hw, tc + s * (hw - 0.62)), c.base, sp + crown * 0.45, -0.86, -0.76);
    for (let y = c.base + 0.25; y < sp + 0.2; y += 0.42) fbox(I, f, Math.min(tc + s * hw, tc + s * (hw - 0.62)), Math.max(tc + s * hw, tc + s * (hw - 0.62)), y, y + 0.08, -0.77, -0.74);
  }
  // machicolated gallery over the arch
  const yg = Math.min(c.H - 0.75, sp + crown + 0.4);
  if (yg > sp + crown + 0.15) {
    for (const t of bays(2 * half, 0.5, 0.05)) fbox(surf(c, PALE), f, tc - half + t - 0.09, tc - half + t + 0.09, yg - 0.32, yg, 0, 0.28);
    ablaqBlock(c, f, tc - half + 0.04, tc + half - 0.04, yg, c.H, 0, 0.32);
    fbox(surf(c, PALE), f, tc - half, tc + half, yg - 0.04, yg + 0.08, 0, 0.36, { skip: { bottom: false } });
  }
  // the towers: stripes, blind arches with loopholes, a round parapet with merlons
  for (const x of [c.x0 + r, c.x1 - r]) {
    const zt = c.z1 - r, seg = 20, TURN = Math.PI * 2, y = c.H + 0.35;
    eachCourse(c, y0, y, (g, a, b, v) => { for (let i = 0; i < seg; i++) { const p = ((i + 0.5) / seg) * TURN, q = ((i + 1.5) / seg) * TURN, m = (p + q) / 2, k = r + 0.075, P = (an: number, yy: number): V3 => [x + Math.cos(an) * k, yy, zt + Math.sin(an) * k]; if (Math.sin(m) < -0.55) continue; g.quad(P(p, a), P(q, a), P(q, b), P(p, b), [[p * k, a - v], [q * k, a - v], [q * k, b - v], [p * k, b - v]], [Math.cos(m), 0, Math.sin(m)], [foot(c, a), foot(c, a), foot(c, b), foot(c, b)]); } });
    arcBlock(surf(c, PALE), x, zt, y - 0.16, y - 0.02, r - 0.1, r + 0.17, 0, TURN, seg);
    const n = Math.max(6, Math.round((TURN * r) / 0.7)), st = TURN / n, ro = r + 0.05, ri = r - 0.16;
    arcBlock(surf(c, A), x, zt, y - 0.02, y + 0.22, ri, ro, 0, TURN, seg);
    for (let i = 0; i < n; i++) { const a = (i + 0.5) * st; arcBlock(surf(c, PALE), x, zt, y + 0.22, y + 0.45, ri, ro, a - st * 0.3, a + st * 0.3, 1); arcBlock(surf(c, PALE), x, zt, y + 0.45, y + 0.6, ri + 0.03, ro - 0.03, a - st * 0.16, a + st * 0.16, 1); }
    disc(c.K('screed', [0.96, 0.86, 0.7]), x, zt, y + 0.01, ri + 0.02, seg);
    for (const [k, deg] of [[0.5, 90], [0.8, 50], [0.8, 130], [0.5, 25], [0.5, 155]] as const) { const a = (deg * Math.PI) / 180, v: V3 = [Math.cos(a), 0, Math.sin(a)]; adecal(c.K(c.b.litWindows && k > 0.6 ? 'openLit' : 'open'), [x + v[0] * (r + 0.09), c.base + (c.H - c.base) * k, zt + v[2] * (r + 0.09)], v, 'ar.slit'); }
  }
  c.roofTop = Math.max(c.roofTop, c.H + 0.95);
  dress();
  if (c.doorF !== c.front) streetDoor(c, c.doorF, c.doorT);
}

/** The fountain house with a school over it: bronze grilles where passers-by are handed water, an open loggia above under deep timber eaves. */
function sabil(c: BCtx): void {
  const [A, B] = ABLAQ[c.b.wall].map((t): Surface => ({ mat: 'ashlar', tint: t })), g1 = c.base + c.fh, two = c.floors > 1, deep = 0.85, lit = c.b.litWindows;
  for (const f of Object.values(c.F)) {
    ablaq(c, f, 0, f.len, c.base - 0.3, two ? g1 : c.H);
    if (f.side === 'north') { if (two) fquad(surf(c, c.wall), f, 0, f.len, g1, c.H, 0, c.base); continue; }
    const door = f === c.doorF;
    // the great window: marble frame, bronze grille, a ledge with cups
    const n = Math.max(1, Math.round((f.len - (door ? 1.6 : 0)) / 2.6)), top = Math.min(c.fh - 0.45, 2.35);
    const spots = door ? (f.len >= 4 ? [(c.doorT - 0.8) / 2, (c.doorT + 0.8 + f.len) / 2] : []) : Array.from({ length: n }, (_, i) => ((i + 0.5) * f.len) / n);
    for (const t of spots) {
      const hw = Math.min(0.85, (door ? (f.len - 1.6) / 2 : f.len / n) / 2 - 0.25);
      if (hw < 0.3) continue;
      fbox(surf(c, { mat: 'limewash', tint: [1.1, 1.08, 1.04] }), f, t - hw - 0.18, t + hw + 0.18, c.base + 0.5, c.base + top + 0.16, 0, 0.09, { skip: backSkip(f) });
      fquad(surf(c, DARK), f, t - hw, t + hw, c.base + 0.7, c.base + top, 0.095, 0);
      if (lit) adecal(c.K('openLit'), fp(f, t, c.base + 0.7 + (top - 0.7) / 2, 0.1), f.n, 'ot.grille');
      const N = Math.max(3, Math.round((2 * hw) / 0.21)), br = surf(c, { mat: 'wood', tint: [0.86, 0.6, 0.26] });
      for (let i = 0; i <= N; i++) { const x = t - hw + (2 * hw * i) / N; fbox(br, f, x - 0.022, x + 0.022, c.base + 0.7, c.base + top, 0.1, 0.13); }
      for (let y = 0.7; y <= top + 0.01; y += (top - 0.7) / 6) fbox(br, f, t - hw, t + hw, c.base + y - 0.022, c.base + y + 0.022, 0.1, 0.14);
      fbox(surf(c, PALE), f, t - hw - 0.24, t + hw + 0.24, c.base + 0.42, c.base + 0.54, 0, 0.34, { skip: { bottom: false } });
      for (const s of [-0.5, 0.1, 0.55]) { const p = fp(f, t + s * hw, 0, 0.22); cylinder(surf(c, BRASS), surf(c, BRASS), p[0], p[2], c.base + 0.54, c.base + 0.64, 0.07, 6); }
      if (c.fh > top + 0.5) fbox(surf(c, ZELLIGE), f, t - hw - 0.18, t + hw + 0.18, c.base + top + 0.18, Math.min(g1 - 0.18, c.base + top + 0.48), 0, 0.04, { skip: backSkip(f) });
    }
    if (!two) continue;
    // the loggia: slim columns, pointed arches, a wooden rail, the schoolroom wall behind
    const m = Math.max(2, Math.round(f.len / 1.35)), bw = f.len / m, hw = bw / 2 - 0.12, sp = Math.min(g1 + 1.35, c.H - crownOf('pointed', hw) - 0.18);
    for (let i = 0; i < m; i++) { const t = (i + 0.5) * bw; archBay(surf(c, A), surf(c, B), f, t, hw, bw / 2, sp, c.H, -0.2, 0, 'pointed', c.base); voussoirs(f, t, hw, sp, 'pointed', 0.012, 0.13, surf(c, A), surf(c, B)); }
    for (let i = 0; i <= m; i++) { const t = Math.min(f.len - 0.12, Math.max(0.12, i * bw)), p = fp(f, t, 0, -0.11), M = surf(c, { mat: 'limewash', tint: [1.1, 1.07, 1.02] }); if (i === 0 || i === m) fbox(surf(c, PALE), f, t - 0.12, t + 0.12, g1, sp, -0.22, 0); else { cylinder(M, null, p[0], p[2], g1, sp - 0.12, 0.075, 7); fbox(surf(c, PALE), f, t - 0.13, t + 0.13, sp - 0.14, sp, -0.22, 0.02, { skip: { bottom: false } }); } }
    fbox(surf(c, LATTICE), f, 0.1, f.len - 0.1, g1, g1 + 0.55, -0.16, -0.1);
    fbox(surf(c, OLDWOOD), f, 0.1, f.len - 0.1, g1 + 0.52, g1 + 0.6, -0.19, -0.07);
    fquad(surf(c, { mat: 'limewash', tint: DUST[1] }), f, deep, f.len - deep, g1, c.H, -deep, g1, 0.6, 0.35);
    for (const t of bays(f.len - 2 * deep, 1.3, 0.1)) adecal(c.K(lit ? 'openLit' : 'open'), fp(f, deep + t, g1 + 1.1, -deep + 0.01), f.n, 'ot.small');
  }
  if (two) surf(c, { mat: 'pavers', tint: WHITE }).quadW([c.x0, g1 + 0.02, c.z1], [c.x1, g1 + 0.02, c.z1], [c.x1, g1 + 0.02, c.z0], [c.x0, g1 + 0.02, c.z0], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0], [0.85, 0.85, 0.6, 0.6]);
  streetDoor(c, c.doorF, c.doorT);
  // deep sloping eaves on brackets, their edge cut into a fringe
  const T = surf(c, OLDWOOD), o = 0.62, y = c.H + 0.12, up: V3 = [0, 1, 0];
  for (const f of [c.F.south, c.F.east, c.F.west]) {
    T.quadW(fp(f, 0, y, 0), fp(f, f.len, y, 0), fp(f, f.len + o, y - 0.26, o), fp(f, -o, y - 0.26, o), f.u, f.n, 0, 0, [f.n[0] * 0.4, 1, f.n[2] * 0.4]);
    T.quadW(fp(f, 0, y - 0.05, 0), fp(f, f.len, y - 0.05, 0), fp(f, f.len + o, y - 0.31, o), fp(f, -o, y - 0.31, o), f.u, f.n, 0, 0, [0, -1, 0], [0.5, 0.5, 0.6, 0.6]);
    T.quadW(fp(f, -o, y - 0.42, o), fp(f, f.len + o, y - 0.42, o), fp(f, f.len + o, y - 0.25, o), fp(f, -o, y - 0.25, o), f.u, up, 0, 0, f.n);
    for (const t of bays(f.len, 0.8, 0.05)) fbox(T, f, t - 0.045, t + 0.045, y - 0.5, y - 0.28, 0, o * 0.6);
  }
}

// ---------------- Tunis ----------------
/** The Tunis street door: a tall horseshoe leaf in sky blue or ochre, black nails set in patterns, a small wicket, a yellow stone frame. */
function studdedDoor(c: BCtx, f: Face, t: number, d: number, k = 1): void {
  const hw = 0.62 * k, sp = c.base + 1.22 * k, S = surf(c, WARM_STONE), leaf = c.K('shutter', LEAF[c.ch.accent]), N = c.K('limewash', [0.13, 0.12, 0.14]), hi = sp + crownOf('horseshoe', hw), fr = hw * 1.08 + 0.26;
  fbox(S, f, t - fr, t + fr, c.base - 0.3, hi + 0.34, d, d + 0.09, { skip: backSkip(f), v0: c.base });
  fbox(S, f, t - fr - 0.06, t + fr + 0.06, hi + 0.32, hi + 0.44, d, d + 0.16, { skip: { bottom: false } });
  fbox(S, f, t - fr, t + fr, c.base - 0.3, c.base + 0.05, d + 0.09, d + 0.4);
  voussoirs(f, t, hw, sp, 'horseshoe', d + 0.094, 0.16, S, c.K('ashlar', [0.92, 0.72, 0.5]));
  archFill(leaf, f, t, hw, c.base + 0.04, sp, 'horseshoe', d + 0.1, 0.86);
  const x = d + 0.112, nail = (q: number, y: number, s = 0.026) => fquad(N, f, t + q - s, t + q + s, y - s, y + s, x, 0);
  fquad(N, f, t - 0.012, t + 0.012, c.base + 0.04, hi - 0.03, x - 0.004, 0);
  // rows down the edges, following the arch
  for (let y = c.base + 0.14; y < sp; y += 0.12) for (const s of [-1, 1]) { nail(s * (hw - 0.07), y); nail(s * 0.07, y); }
  const p = archPoints('horseshoe', hw - 0.07);
  for (const [a, b] of p.slice(0, -1)) for (const s of [-1, 1]) nail(s * a, sp + b);
  // per leaf: a cypress below, a star above, a crescent under the crown
  for (const s of [-1, 1]) {
    const m = s * hw * 0.52, y = c.base + 0.42 * k;
    for (let i = 0; i < 5; i++) for (const e of i === 4 ? [0] : [-1, 1]) nail(m + e * (0.13 - i * 0.03) * k, y + i * 0.11 * k);
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, q = i % 2 ? 0.09 : 0.14; nail(m + Math.cos(a) * q * k, sp + 0.02 + Math.sin(a) * q * k, 0.024); }
  }
  for (let i = -2; i <= 2; i++) nail(i * 0.09 * k, sp + hw * 0.92 - Math.abs(i) * 0.05, 0.024);
  // wicket and knockers
  for (const [a, b, y0, y1] of [[0.12, 0.44, 0.1, 0.13], [0.12, 0.44, 0.93, 0.96], [0.12, 0.15, 0.1, 0.96], [0.41, 0.44, 0.1, 0.96]]) fquad(N, f, t + a * k, t + b * k, c.base + y0 * k, c.base + y1 * k, x + 0.002, 0);
  for (const s of [-1, 1]) fbox(surf(c, BRASS), f, t + s * 0.2 - 0.05, t + s * 0.2 + 0.05, sp - 0.24, sp - 0.12, d + 0.1, d + 0.16);
}

/** A window behind a cage of bent iron that swells out at the bottom, painted white or green. */
function cageWindow(c: BCtx, f: Face, t: number, y: number, d: number, lit: boolean): void {
  windowAt(c, f, t, y, { id: 'ar.grille', lit, frame: WARM_STONE, pad: 0.09, d });
  const g = c.K('limewash', CAGE[(c.ch.tint + c.ch.accent) & 1]), hw = 0.42, y0 = y - 0.6, y1 = y + 0.56, a = d + 0.05, o = d + 0.34, m = d + 0.24, b = 0.018, up: V3 = [0, 1, 0];
  const bar = (tt: number) => { // straight above, a belly below
    fbox(g, f, tt - b, tt + b, y - 0.16, y1, m - b, m + b);
    g.quadW(fp(f, tt - b, y0 + 0.1, o), fp(f, tt + b, y0 + 0.1, o), fp(f, tt + b, y - 0.16, m + b), fp(f, tt - b, y - 0.16, m + b), f.u, up, 0, 0, f.n);
    g.quadW(fp(f, tt - b, y0 + 0.1, o), fp(f, tt + b, y0 + 0.1, o), fp(f, tt + b, y0, a), fp(f, tt - b, y0, a), f.u, up, 0, 0, [f.n[0] * 0.3, -1, f.n[2] * 0.3]);
  };
  for (let i = 0; i <= 5; i++) bar(t - hw + (2 * hw * i) / 5);
  for (const [yy, q] of [[y1, m], [y + 0.2, m], [y - 0.16, m], [y0 + 0.1, o]]) {
    fbox(g, f, t - hw - 0.02, t + hw + 0.02, yy - 0.024, yy + 0.024, q - 0.02, q + 0.026, { skip: { bottom: false } });
    for (const s of [-1, 1]) fbox(g, f, t + s * hw - b, t + s * hw + b, yy - 0.02, yy + 0.02, a, q);
  }
}
/** the closed wooden box window of the upper rooms, blue or green */
function gannariya(c: BCtx, f: Face, t: number, y0: number, h: number, w: number, d: number): void {
  const L = c.K('lattice', c.ch.accent & 1 ? [0.8, 1.7, 1.2] : [0.8, 1.45, 2.4]), T = c.K('shutter', LEAF[c.ch.accent & 1 ? 3 : 0]), a = t - w / 2, b = t + w / 2, o = d + 0.42, up: V3 = [0, 1, 0];
  L.quadW(fp(f, a, y0, o), fp(f, b, y0, o), fp(f, b, y0 + h, o), fp(f, a, y0 + h, o), f.u, up, 0, y0, f.n);
  for (const s of [-1, 1]) L.quadW(fp(f, t + (s * w) / 2, y0, d), fp(f, t + (s * w) / 2, y0, o), fp(f, t + (s * w) / 2, y0 + h, o), fp(f, t + (s * w) / 2, y0 + h, d), f.n, up, 0, y0, [f.u[0] * s, 0, f.u[2] * s]);
  for (const x of [a, t, b]) fbox(T, f, x - 0.05, x + 0.05, y0, y0 + h, o - 0.03, o + 0.035);
  for (const y of [y0 - 0.06, y0 + h * 0.38, y0 + h - 0.02]) fbox(T, f, a - 0.05, b + 0.05, y, y + 0.1, d, o + 0.05, { skip: { bottom: false } });
  for (const x of [a + 0.12, b - 0.12]) fbox(surf(c, WARM_STONE), f, x - 0.07, x + 0.07, y0 - 0.34, y0 - 0.06, d, d + 0.26);
  for (const x of [(a + t) / 2, (b + t) / 2]) if (w > 1.1) adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f, x, y0 + h * 0.7, o + 0.005), f.n, 'ar.slit');
  const g = surf(c, GLAZED);
  g.quadW(fp(f, a - 0.12, y0 + h + 0.34, d), fp(f, b + 0.12, y0 + h + 0.34, d), fp(f, b + 0.12, y0 + h + 0.05, o + 0.14), fp(f, a - 0.12, y0 + h + 0.05, o + 0.14), f.u, up, 0, 0, [f.n[0] * 0.5, 1, f.n[2] * 0.5]);
}

const TUNIS_ROLES = (c: BCtx): Record<string, Surface> => {
  const lime: Surface = { mat: 'limewash', tint: [1.06, 1.05, 1.0] };
  return { deck: { mat: 'screed', tint: [1.08, 1.05, 0.98] }, parapet: c.wall, kerb: lime, crest: lime, room: lime, white: lime, ribbed: lime, vault: { mat: 'limewash', tint: [1.03, 1.0, 0.92] }, skylight: lime, mould: WARM_STONE, tile: GLAZED, spire: GLAZED, canopy: GLAZED, cube: lime, shaft: { mat: 'ashlar', tint: [1.08, 0.92, 0.68] }, lantern: { mat: 'ashlar', tint: [1.12, 0.98, 0.76] }, foot: c.wall, eightwhite: lime, inner: lime, slab: WARM_STONE };
};

/** horseshoe gallery along the front on stone columns, under a strip of green tiles */
function gallery(c: BCtx, bay: number, tiles: boolean): void {
  arcadeFront(c, { profile: 'horseshoe', pier: WARM_STONE, arch: { mat: 'limewash', tint: [1.06, 1.05, 1.0] }, bay, depth: c.arcade, spring: Math.min(c.fh - 1.0, 1.75) });
  const f = c.front, n = c.arcadeCols.length, bw = f.len / n, hw = (bw - Math.max(0.28, bw * 0.2)) / 2 / 1.08, sp = c.base + Math.min(c.fh - 1.0, 1.75);
  for (const t of c.arcadeCols) voussoirs(f, t, hw, sp, 'horseshoe', 0.03, 0.15, surf(c, WARM_STONE), c.K('limewash', [0.36, 0.34, 0.34]));
  if (!tiles) return;
  const y = c.base + c.fh, G = surf(c, GLAZED);
  G.quadW(fp(f, -0.04, y + 0.34, 0.02), fp(f, f.len + 0.04, y + 0.34, 0.02), fp(f, f.len + 0.04, y + 0.06, 0.42), fp(f, -0.04, y + 0.06, 0.42), f.u, [0, 1, 0], 0, 0, [0, 1, 0.6]);
  fbox(surf(c, OLDWOOD), f, -0.04, f.len + 0.04, y - 0.02, y + 0.07, 0, 0.4, { skip: { bottom: false } });
}

function tunis(c: BCtx, form: ArForm): void {
  const list = arabianPieces(c.b, form, c.ch, c.base), C = arabianCourt(c.b, form), f = c.front, kind = c.b.kind, dt = c.doorT, lit = () => c.b.litWindows && c.r() < 0.7, LIME: Surface = { mat: 'limewash', tint: [1.06, 1.05, 1.0] }, BLACK: Surface = { mat: 'limewash', tint: [0.36, 0.34, 0.34] };
  c.parapetTop = c.H + 0.38;
  if (form === 'octagon') {
    drawPieces(c, list, TUNIS_ROLES(c), OLDWOOD);
    tunisSpire(c, list);
    studdedDoor(c, c.doorF, c.doorF.len / 2, 0.06, 0.8);
    return;
  }
  const own = c.b.features.includes('arcade'), D = c.z1 - c.z0;
  const front = form === 'suq' || form === 'jami' || (form === 'zawiya' && kind === 'temple' && c.x1 - c.x0 >= 4) || own;
  if (front) c.arcade = Math.min(1, D * 0.34);
  walls(c, c.H);
  plinth(c, 0.16, { mat: c.wall.mat, tint: mul(c.wall.tint, 0.78) }, 0.03);
  if (front) gallery(c, form === 'suq' ? 1.7 : 1.75, form !== 'suq');
  const d = -c.arcade, dNow = c.doorT, south = c.doorF === f;
  if (form !== 'suq' || !south) studdedDoor(c, c.doorF, south ? dNow : dt, south ? d : 0, form === 'dar' && kind !== 'palace' ? 1 : c.fh > 2.9 ? 1.25 : 1);
  const near = (s: Face, t: number, by: number) => s === c.doorF && Math.abs(t - (south ? dNow : dt)) < by;
  if (form === 'suq') {
    // booths in the shade of the arches, their goods out on the sill
    for (const [i, t] of c.arcadeCols.entries()) {
      const id = TRADE[(i + c.ch.accent) & 3], h = asz(id).h, w = asz(id).w;
      if (south && Math.abs(t - dNow) < 0.4) { archFill(surf(c, DARK), f, t, 0.5, c.base, c.base + 1.35, 'horseshoe', d + 0.01); continue; }
      fbox(surf(c, OLDWOOD), f, t - w / 2 - 0.05, t + w / 2 + 0.05, c.base + 0.24, c.base + 0.36 + h, d, d + 0.05, { skip: backSkip(f) });
      adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f, t, c.base + 0.3 + h / 2, d + 0.05), f.n, id);
      const p = fp(f, t - 0.4, 0, d * 0.35);
      if (i % 2) jars(c.P, p[0], p[2], c.base, 17 + i, [1.15, 0.8, 0.6]); else box(c.K('crate'), [p[0] - 0.24, c.base, p[2] - 0.24], [p[0] + 0.24, c.base + 0.48, p[2] + 0.24], { uv: 'decal' });
    }
    for (const s of [c.F.east, c.F.west]) { archFill(surf(c, DARK), s, s.len / 2, Math.min(0.75, s.len * 0.3), c.base, c.base + 1.35, 'horseshoe', 0.01); voussoirs(s, s.len / 2, Math.min(0.75, s.len * 0.3), c.base + 1.35, 'horseshoe', 0.014, 0.2, surf(c, WARM_STONE), surf(c, BLACK)); }
  } else for (const s of [f, c.F.east, c.F.west]) {
    const cols = bays(s.len, form === 'dar' || form === 'funduq' ? 2.3 : 2.0, 0.5);
    for (let k = 0; k < c.floors; k++) {
      const y = c.base + k * c.fh, back = k === 0 && s === f ? d : 0;
      for (const [i, t] of cols.entries()) {
        if (k === 0 && near(s, t, 1.55)) continue;
        if (form === 'dar' || form === 'funduq') {
          if (k === 0 && kind === 'shop' && s === f) continue;
          if (k > 0 && s === f && (kind === 'palace' || c.b.features.includes('balcony') || kind === 'house' && c.ch.ornament) && i === (cols.length >> 1)) { gannariya(c, s, t, y + 0.55, 1.35, 1.3, 0); continue; }
          if (k === 0 && s !== f && c.r() < 0.5) continue;
          if (k > 0 || c.fh > 2.7 || i % 2 === 0) cageWindow(c, s, t, y + (k ? 1.35 : 1.6), back, lit());
          else windowAt(c, s, t, y + 1.8, { id: 'ar.slit', lit: lit(), d: back });
        } else {
          // mosques and shrines: tall blind horseshoe niches with a small window in each
          if (s === f && c.arcade) { if (!near(s, t, 1.7)) windowAt(c, s, t, y + 1.5, { id: 'ar.win', lit: lit(), frame: WARM_STONE, pad: 0.06, d: back }); continue; }
          const sp = y + Math.min(c.fh - 1.0, 1.9);
          archFill(c.K(c.wall.mat, mul(c.wall.tint, 0.86)), s, t, 0.46, y + 0.5, sp, 'horseshoe', 0.01);
          voussoirs(s, t, 0.46, sp, 'horseshoe', 0.014, 0.13, surf(c, WARM_STONE), surf(c, BLACK));
          windowAt(c, s, t, sp - 0.15, { id: 'ar.win', lit: lit() });
        }
      }
    }
  }
  if (kind === 'shop' || kind === 'tavern') for (const [a, b] of south ? [[0.12, dNow - 1.05], [dNow + 1.05, f.len - 0.12]] : [[0.12, f.len - 0.12]]) stallRow(c, f, a, b, d, kind === 'tavern' ? () => 'ot.cafe' : (i) => TRADE[(i + c.ch.accent) & 3], !c.arcade);
  drawPieces(c, list, TUNIS_ROLES(c), OLDWOOD);
  if (C) yard(c, C, form === 'jami' ? { mat: 'flagstone', tint: [1.14, 1.12, 1.06] } : { mat: 'zellige', tint: [1.0, 1.0, 1.0] }, 'horseshoe', LIME, form === 'jami' ? WARM_STONE : BLACK);
  tunisSpire(c, list);
  for (const m of list) {
    if (m.t === 'dome' && m.role === 'ribbed') {
      for (let i = 0; i < m.segs; i++) { const a = (i / m.segs) * Math.PI * 2; for (let k = 0; k < m.rings - 1; k++) { const q = (j: number): [number, number] => { const e = ((j / m.rings) * Math.PI) / 2; return [m.r * Math.cos(e) * (1 - m.point * 0.18 * Math.sin(e) ** 3) + 0.03, m.y0 + m.r * Math.sin(e) * (1 + m.point * 0.45)]; }, [r0, y0] = q(k), [r1, y1] = q(k + 1), P = (r: number, y: number, s: number): V3 => [m.x + Math.cos(a) * r - Math.sin(a) * s * 0.05, y, m.z + Math.sin(a) * r + Math.cos(a) * s * 0.05]; surf(c, WARM_STONE).quad(P(r0, y0, -1), P(r0, y0, 1), P(r1, y1, 1), P(r1, y1, -1), [[0, 0], [0.1, 0], [0.1, 0.3], [0, 0.3]], [Math.cos(a), 0.6, Math.sin(a)]); } }
      jamur(c, m.x, m.z, m.y0 + m.r * (1 + m.point * 0.45) - 0.05);
    } else if (m.t === 'roof' && m.role === 'tile' && m.x1 - m.x0 > 1.5) jamur(c, (m.x0 + m.x1) / 2, (m.z0 + m.z1) / 2, m.y0 + (Math.min(m.x1 - m.x0, m.z1 - m.z0) / 2) * m.pitch - 0.04);
    else if (m.t === 'box' && (m.role === 'room' || (m.role === 'white' && m.y1 - m.y0 > 0.6)) && m.x1 - m.x0 > 1) { const F = rectFaces(m.x0, m.z0, m.x1, m.z1); if (m.role === 'room') { studdedRoom(c, F.south, m); } else for (const s of [F.south, F.east, F.west]) adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(s, s.len / 2, (m.y0 + m.y1) / 2, 0), s.n, 'ar.slit'); }
  }
  for (const t of [0.6, f.len - 0.6]) fbox(surf(c, WARM_STONE), f, t - 0.07, t + 0.07, c.H + 0.02, c.H + 0.13, 0, 0.36);
  if ((form === 'dar' || form === 'funduq') && !c.b.features.includes('crenellated')) roofLife(c, C, list.some((m) => m.role === 'room'), list);
  if (kind === 'harbor') flagpole(c, c.x1 - 0.6, c.z1 - 0.6, c.parapetTop, 2.6, c.P.port.flag, TIMBER);
  if (kind === 'warehouse') crates(c, f, [0.5, f.len - 0.5], 2);
}
/** the small door and window of a room on the roof */
function studdedRoom(c: BCtx, f: Face, m: { y0: number }): void {
  archFill(c.K('shutter', LEAF[c.ch.accent]), f, f.len * 0.36, 0.26, m.y0 + 0.02, m.y0 + 0.75, 'horseshoe', 0.012);
  windowAt(c, f, f.len * 0.75, m.y0 + 0.95, { id: 'ar.slit', lit: c.b.litWindows, frame: WARM_STONE, pad: 0.06 });
}

/** panels of interlaced stone and twin windows on the square tower; tiles, gallery posts and rail on the eight-sided one */
function tunisSpire(c: BCtx, list: readonly Piece[]): void {
  const S = surf(c, WARM_STONE), DK = c.K('ashlar', [0.82, 0.6, 0.4]), lit = c.b.litWindows;
  for (const m of list) {
    if (m.t === 'box' && m.role === 'shaft') {
      const F = rectFaces(m.x0, m.z0, m.x1, m.z1), lo = Math.max(c.H + 0.7, m.y1 - 4.0);
      for (const f of [F.south, F.east, F.west]) {
        const w = f.len, a = 0.24, b = w - 0.24, y1 = m.y1 - 0.4, yw = y1 - 1.1;
        for (const s of [-1, 1]) { const t = w / 2 + s * 0.3; archFill(surf(c, DARK), f, t, 0.19, yw + 0.12, yw + 0.55, 'horseshoe', 0.012); voussoirs(f, t, 0.19, yw + 0.55, 'horseshoe', 0.016, 0.09, c.K('limewash', [1.06, 1.05, 1]), surf(c, WARM_STONE)); }
        // the net of diamonds
        const y0 = lo, rows = Math.max(2, Math.round((yw - 0.15 - y0) / 0.5)), h = (yw - 0.15 - y0) / rows, cols = 3, dx = (b - a) / cols, e = 0.05;
        fquad(DK, f, a - 0.05, b + 0.05, y0 - 0.05, yw - 0.1, 0.008, 0);
        for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) for (const s of [0, 1]) { const p = a + (i + s) * dx, q = a + (i + 1 - s) * dx, ya = y0 + j * h, yb = ya + h; S.quadW(fp(f, p - e, ya, 0.014), fp(f, p + e, ya, 0.014), fp(f, q + e, yb, 0.014), fp(f, q - e, yb, 0.014), f.u, [0, 1, 0], 0, 0, f.n); }
        for (const t of [a - 0.05, b]) fquad(S, f, t, t + 0.05, y0 - 0.05, y1, 0.016, 0);
        for (const y of [y0 - 0.08, yw - 0.12, y1 - 0.02]) fbox(S, f, a - 0.05, b + 0.05, y, y + 0.08, 0, 0.04, { skip: { bottom: false } });
        fquad(surf(c, ZELLIGE), f, 0.04, w - 0.04, m.y1 - 0.34, m.y1 - 0.06, 0.012, 0);
      }
    } else if (m.t === 'box' && m.role === 'lantern') {
      const F = rectFaces(m.x0, m.z0, m.x1, m.z1);
      for (const f of [F.south, F.east, F.west]) { archFill(lit ? c.K('limewash', [0.3, 0.2, 0.12]) : surf(c, DARK), f, f.len / 2, 0.2, m.y0 + 0.45, m.y0 + 0.92, 'horseshoe', 0.012); if (lit) adecal(c.K('openLit'), fp(f, f.len / 2, m.y0 + 0.78, 0.014), f.n, 'ar.slit'); fquad(surf(c, ZELLIGE), f, 0.03, f.len - 0.03, m.y1 - 0.28, m.y1 - 0.06, 0.012, 0); }
    } else if (m.t === 'roof' && m.role === 'tile' && m.x1 - m.x0 < 1.5) jamur(c, (m.x0 + m.x1) / 2, (m.z0 + m.z1) / 2, m.y0 + ((m.x1 - m.x0) / 2) * m.pitch - 0.04);
    else if (m.t === 'drum' && m.role === 'eightwhite') {
      const r = m.r0 * Math.cos(Math.PI / 8), h = m.y1 - m.y0;
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI) / 4, n: V3 = [Math.cos(a), 0, Math.sin(a)], hw = m.r0 * 0.24, f: Face = { side: 'south', a: [m.x + n[0] * r, 0, m.z + n[2] * r], u: [n[2], 0, -n[0]], n, len: 0 };
        for (const [y, q] of [[m.y0 + h * 0.1, 0.36], [m.y0 + h * 0.55, 0.3]]) { archFill(surf(c, i % 2 ? ZELLIGE : { mat: 'limewash', tint: [0.8, 0.78, 0.74] }), f, 0, hw, y, y + h * q * 0.62, 'horseshoe', 0.01); voussoirs(f, 0, hw, y + h * q * 0.62, 'horseshoe', 0.014, 0.08, surf(c, WARM_STONE), c.K('limewash', [0.36, 0.34, 0.34])); }
      }
    } else if (m.t === 'drum' && m.role === 'slab') {
      const G = c.K('shutter', LEAF[3]), r = m.r0 * 0.93, can = list.find((q) => q.t === 'drum' && q.role === 'canopy'), y1 = can && can.t === 'drum' ? can.y0 : m.y1 + 1;
      for (let i = 0; i < 8; i++) { const a = ((i + 0.5) * Math.PI) / 4; box(G, [m.x + Math.cos(a) * r - 0.04, m.y1, m.z + Math.sin(a) * r - 0.04], [m.x + Math.cos(a) * r + 0.04, y1 + 0.06, m.z + Math.sin(a) * r + 0.04]); }
      arcBlock(c.K('lattice', [0.8, 1.7, 1.2]), m.x, m.z, m.y1, m.y1 + 0.42, r - 0.04, r, Math.PI / 8, Math.PI / 8 + Math.PI * 2, 8);
    } else if (m.t === 'drum' && m.role === 'spire') crescent(c, m.x, m.z, m.y1 - 0.05);
  }
}

/** everything of a Cairo or Tunis house in one go, in the place of shell, openings, roof, features and kind */
function buildTown(c: BCtx, form: ArForm): void {
  if (isCairo(c)) cairo(c, form);
  else tunis(c, form);
}
/** the older parts stand aside for the town forms */
const older = (part: Part): Part => (c) => { if (!formOf(c)) part(c); };
const olderAll = <R extends Record<string, Part>>(r: R): R => Object.fromEntries(Object.entries(r).map(([k, p]) => [k, older(p)])) as R;

const parts: StyleParts = {
  surfaces(b: Building, ch) {
    if (arabianForm(b)) return townSurfaces(b, ch);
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
  shell: (c) => {
    const town = formOf(c);
    if (town) buildTown(c, town);
    else shell(c);
  },
  openings: older(openings),
  roof: olderAll(roof),
  features: { ...olderAll(features), sign: features.sign },
  kinds: olderAll(kinds),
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
