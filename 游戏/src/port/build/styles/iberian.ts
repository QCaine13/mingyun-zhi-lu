// Iberian style — Portugal / Andalusia c. 1500–1550 (target: Lisbon).
// Lime-washed rubble walls (white or ochre/rose/cream tints) with dressed limestone quoins and
// surrounds, terracotta canal-tile roofs with a layered plastered eave, small shuttered or grilled
// windows, round-arched planked doors, arcades, iron balconies, square bell towers, square merlons.
// Some pairs of wall and roof tile build the houses of the Americas and Angola instead (see "overseas").
import * as THREE from 'three';
import { box, cylinder, type Geo, type Tint, type V3 } from '../../kit';
import { type IberianOverseas, OVERSEAS, type OverseasChurch, iberianOverseas, iberianPrepare, overseasChurch, overseasGable, overseasMasses } from '../../heights';
import type { Building, BuildingKind, RoofTile } from '../../layout';
import { sweep } from '../../northernShape';
import {
  BARREL_R,
  WHITE,
  adecal,
  arcadeFront,
  asz,
  awning,
  band,
  barrels,
  bays,
  chimneyStack,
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
  quoins,
  rectFaces,
  shipyardShed,
  surf,
  timberStack,
  wallDecal,
  walls,
  windowAt,
  battlements,
  shaftSlits,
  spire,
} from '../common';
import { type Face, bx, disc, dome, fbox, fp, fquad, ring } from '../geom';
import { drawMasses } from '../massDraw';
import type { MatKey } from '../materials';
import type { BCtx, Part, PortCtx, StyleKit, StyleParts, Surface, TowerPlan } from '../types';
import { treeOf } from '../types';
import { balustrade, curtainWall, fountainWater, gateArch, jars, wallTower } from '../props';

// ---------------- palette (vertex tints over neutral textures) ----------------
/** ochre, rose, cream, straw — the warm limewash tints of Lisbon / Seville */
const WASH_TINT: Tint[] = [
  [1.02, 0.84, 0.6],
  [1.02, 0.8, 0.74],
  [1.0, 0.95, 0.84],
  [1.02, 0.92, 0.66],
];
const WHITE_TINT: Tint[] = [
  [1, 1, 1],
  [0.98, 0.98, 0.96],
  [1, 0.99, 0.95],
  [0.97, 0.98, 1.0],
];
/** shutters / door leaves: bottle green, oxblood, indigo, natural chestnut */
const SHUTTER: Tint[] = [
  [0.42, 0.7, 0.5],
  [0.88, 0.4, 0.34],
  [0.42, 0.55, 0.88],
  [0.88, 0.66, 0.46],
];
/** painted trims on whitewash: yellow ochre, blue, grey, red ochre */
const PAINT: Tint[] = [
  [1.05, 0.84, 0.42],
  [0.55, 0.7, 1.02],
  [0.78, 0.78, 0.8],
  [1.02, 0.6, 0.46],
];
const STONE_TINT: Tint[] = [
  [1, 1, 1],
  [1.02, 0.98, 0.92],
  [0.95, 0.95, 0.97],
  [1.03, 0.95, 0.86],
];
const WOOD: Tint = [0.88, 0.64, 0.46];

const ASHLAR: Surface = { mat: 'ashlar', tint: WHITE };
const TIMBER: Surface = { mat: 'timber', tint: WHITE };
const IRON: Surface = { mat: 'iron', tint: WHITE };
const WHITEWASH: Surface = { mat: 'limewash', tint: WHITE };

const TILE: Record<RoofTile, MatKey> = { terracotta: 'canal', slate: 'slate', glazed: 'glazed', plastered: 'screed' };
const DECK: Record<RoofTile, MatKey> = { terracotta: 'pavers', slate: 'slate', glazed: 'glazed', plastered: 'screed' };
const tile = (c: BCtx): Surface => ({ mat: iberianOverseas(c.b) ? 'canal' : TILE[c.b.roofTile], tint: WHITE });

const SIGN_ICON: Partial<Record<BuildingKind, string>> = {
  tavern: 'tavern',
  inn: 'inn',
  bank: 'bank',
  harbor: 'harbor',
  shop: 'shop',
  guild: 'guild',
  market: 'market',
  shipyard: 'shipyard',
};

// ---------------- shell ----------------
const PITCH = 0.46; // ~25°, the low Portuguese roof
const crenel = (c: BCtx) => c.feats.has('crenellated');

// ---------------- overseas: the Americas and Angola about 1700 ----------------
// Lima, Cartagena, Recife, Rio de Janeiro and Luanda, from general knowledge of these cities and not
// from surveyed buildings. Which building is which: heights.ts iberianOverseas; roofs, churches and
// forts are listed there too (overseasChurch, overseasMasses), so the height model reads the same numbers.
const sea = (c: BCtx) => iberianOverseas(c.b);
/** churches and forts build themselves in the shell step; every later step leaves them alone */
const whole = (c: BCtx) => { const s = sea(c); return s !== null && (s === 'fort' || c.b.kind === 'temple'); };
/** Lima: ochre, red ochre, pale blue, white */
const LIMA: Tint[] = [[1.02, 0.79, 0.44], [0.94, 0.53, 0.38], [0.68, 0.82, 0.95], [1.0, 0.98, 0.92]];
/** Cartagena: strong yellow, white, orange ochre, cream */
const CARIB: Tint[] = [[1.02, 0.82, 0.42], [1.0, 0.99, 0.94], [1.0, 0.68, 0.42], [1.02, 0.92, 0.7]];
/** Recife: white, yellow, blue, rose */
const RECIFE: Tint[] = [[1.0, 0.99, 0.94], [1.02, 0.86, 0.46], [0.62, 0.79, 0.96], [1.0, 0.74, 0.66]];
/** Lima's carved church fronts: coursed ground, smooth columns */
const RETABLO: Surface = { mat: 'ashlar', tint: [1.0, 0.86, 0.66] };
const LIME: Surface = { mat: 'limewash', tint: [1.0, 0.98, 0.92] };
// dressed stone: frames, columns and mouldings are too thin for a coursed texture
const CORAL: Surface = { mat: 'salt', tint: [0.95, 0.85, 0.66] };
const GNEISS: Surface = { mat: 'salt', tint: [0.76, 0.75, 0.75] };
const SANDSTONE: Surface = { mat: 'salt', tint: [0.92, 0.77, 0.53] };
/** coursed walls and footings of the same stones */
const COURSED: Record<IberianOverseas, Surface> = {
  lima: { mat: 'ashlar', tint: [0.86, 0.82, 0.76] }, carib: { mat: 'ashlar', tint: [1.04, 0.97, 0.84] }, rio: { mat: 'ashlar', tint: [0.94, 0.94, 0.96] },
  recife: { mat: 'ashlar', tint: [1.04, 0.92, 0.72] }, fort: { mat: 'ashlar', tint: [1.04, 0.97, 0.84] },
};
const MUD: Surface = { mat: 'daub', tint: [1.1, 0.96, 0.78] };
const CANAL: Surface = { mat: 'canal', tint: WHITE };
/** cedar and mahogany, dark with oil */
const CEDAR: Tint = [0.42, 0.26, 0.17];
/** Cartagena's balconies: oiled brown, green, brown, blue */
const BALCONY: Tint[] = [[0.5, 0.31, 0.2], [0.34, 0.56, 0.38], [0.44, 0.27, 0.18], [0.36, 0.5, 0.66]];
/** Portuguese joinery overseas: green or blue */
const LATTICE: Tint[] = [[0.36, 0.62, 0.42], [0.34, 0.5, 0.74], [0.3, 0.54, 0.36], [0.4, 0.58, 0.8]];

/**
 * A masonry gable drawn from its right-hand outline (half width, height): two faces and a coping.
 * It stands across z at x = `at`, face at zf and back at zb; with `alongX` across x at z = `at`.
 */
export function gableScreen(W: Geo, T: Geo, pts: readonly (readonly [number, number])[], at: number, zf: number, zb: number, v0: number, alongX = false): void {
  const cw = 0.1, d = zf >= zb ? 1 : -1;
  const V = (a: number, y: number, z: number): V3 => (alongX ? [z, y, a] : [a, y, z]);
  const P = (s: number, h: number, y: number, z: number): V3 => V(at + s * h, y, z);
  for (let i = 0; i < pts.length - 1; i++) {
    const [h0, y0] = pts[i], [h1, y1] = pts[i + 1];
    if (y1 - y0 > 1e-6) {
      W.quadW(P(-1, h0, y0, zf), P(1, h0, y0, zf), P(1, h1, y1, zf), P(-1, h1, y1, zf), V(1, 0, 0), [0, 1, 0], 0, v0, V(0, 0, d));
      W.quadW(P(1, h0, y0, zb), P(-1, h0, y0, zb), P(-1, h1, y1, zb), P(1, h1, y1, zb), V(-1, 0, 0), [0, 1, 0], 0, v0, V(0, 0, -d), [0.7, 0.7, 0.8, 0.8]);
    }
    const len = Math.hypot(h1 - h0, y1 - y0);
    if (len < 1e-6) continue;
    for (const s of [-1, 1]) {
      // outward normal of this edge, and the coping's band on the front
      const n: V3 = [(s * (y1 - y0)) / len, (h0 - h1) / len, 0], u = V((s * (h1 - h0)) / len, (y1 - y0) / len, 0), o = 0.03;
      const E = (h: number, y: number, k: number, z: number): V3 => V(at + s * h + n[0] * k, y + n[1] * k, z), N = V(n[0], n[1], 0), zo = zf + d * 0.05;
      T.quadW(E(h0, y0, o, zo), E(h1, y1, o, zo), E(h1, y1, o, zb), E(h0, y0, o, zb), u, V(0, 0, -1), 0, 0, N);
      T.quadW(E(h0, y0, -cw, zo), E(h1, y1, -cw, zo), E(h1, y1, o, zo), E(h0, y0, o, zo), u, N, 0, 0, V(0, 0, d));
      T.quadW(E(h0, y0, -cw, zf), E(h1, y1, -cw, zf), E(h1, y1, -cw, zo), E(h0, y0, -cw, zo), u, V(0, 0, 1), 0, 0, V(-n[0], -n[1], 0), [0.6, 0.6, 0.6, 0.6]);
    }
  }
}

/** a small roof hung on a face: from y1 at the wall down to y0 at distance d */
function pent(c: BCtx, f: Face, t0: number, t1: number, y1: number, y0: number, d: number, tileOf: Surface): void {
  const G = surf(c, tileOf), U = c.K('timber'), len = Math.hypot(d, y1 - y0), v: V3 = [(-f.n[0] * d) / len, (y1 - y0) / len, (-f.n[2] * d) / len], h = 0.09;
  G.quadW(fp(f, t0, y0, d), fp(f, t1, y0, d), fp(f, t1, y1, 0), fp(f, t0, y1, 0), f.u, v, 0, 0, [f.n[0] * (y1 - y0), d, f.n[2] * (y1 - y0)]);
  U.quadW(fp(f, t0, y0 - h, d), fp(f, t1, y0 - h, d), fp(f, t1, y1 - h, 0), fp(f, t0, y1 - h, 0), f.u, v, 0, 0, [0, -1, 0], [0.5, 0.5, 0.5, 0.5]);
  G.quadW(fp(f, t0, y0 - h, d), fp(f, t1, y0 - h, d), fp(f, t1, y0, d), fp(f, t0, y0, d), f.u, [0, 1, 0], 0, 0, f.n);
  for (const [t, s] of [[t0, -1], [t1, 1]] as const) U.quadW(fp(f, t, y0 - h, d), fp(f, t, y1 - h, 0), fp(f, t, y1, 0), fp(f, t, y0, d), f.n, [0, 1, 0], 0, 0, [f.u[0] * s, 0, f.u[2] * s]);
}

/** a panel of fine crossed laths in front of a dark room, warm behind them when the lamps are lit */
function lathPanel(c: BCtx, f: Face, t0: number, t1: number, y0: number, y1: number, d: number, tint: Tint, lit: boolean): void {
  const G = c.K('wood', tint), w = t1 - t0, h = y1 - y0, nx = Math.max(2, Math.round(w / 0.125)), ny = Math.max(2, Math.round(h / 0.125));
  fquad(c.K('wood', [0.09, 0.06, 0.05]), f, t0, t1, y0, y1, d, 0);
  if (lit) adecal(c.K('openLit'), fp(f, (t0 + t1) / 2, (y0 + y1) / 2, d + 0.004), f.n, 'ar.grille');
  for (let i = 0; i < nx; i++) { const t = t0 + ((i + 0.5) * w) / nx; fquad(G, f, t - 0.028, t + 0.028, y0, y1, d + 0.04, 0); }
  for (let i = 0; i < ny; i++) { const y = y0 + ((i + 0.5) * h) / ny; fquad(G, f, t0, t1, y - 0.024, y + 0.024, d + 0.046, y, 0.86, 0.86); }
}

/** Lima's closed balcony (balcon de cajon) and Rio's lattice box: boarded foot, a row of lattice panes, a cornice; y = its floor */
function boxBalcony(c: BCtx, f: Face, t0: number, t1: number, y: number, tint: Tint, D: number, foot: number, roofS: Surface): void {
  const W = c.K('wood', tint), B = c.K('shutter', mul(tint, 1.35)), dark = c.K('wood', mul(tint, 0.45)), h = 0.9, top = y + foot + 0.09 + h, lit = c.b.litWindows;
  for (const t of bays(t1 - t0, 0.55, 0.05)) fbox(dark, f, t0 + t - 0.05, t0 + t + 0.05, y - 0.28, y - 0.12, 0, D * 0.86);
  fbox(W, f, t0 - 0.05, t1 + 0.05, y - 0.12, y + 0.02, 0, D + 0.05, { skip: { bottom: false } });
  fbox(B, f, t0, t1, y + 0.02, y + foot, 0, D);
  fbox(W, f, t0 - 0.03, t1 + 0.03, y + foot, y + foot + 0.09, 0, D + 0.03);
  fbox(dark, f, t0 + 0.02, t1 - 0.02, y + foot + 0.09, top, 0, D - 0.03);
  const n = Math.max(1, Math.round((t1 - t0) / 0.68)), w = (t1 - t0) / n, G: Tint = [tint[0] * 1.75, tint[1] * 1.75, tint[2] * 1.75];
  for (let i = 0; i <= n; i++) fbox(W, f, Math.max(t0, t0 + i * w - 0.045), Math.min(t1, t0 + i * w + 0.045), y + 0.02, top, D - 0.05, D + 0.025);
  for (let i = 0; i < n; i++) lathPanel(c, f, t0 + i * w + 0.045, t0 + (i + 1) * w - 0.045, y + foot + 0.09, top, D - 0.03, G, lit && c.r() < 0.6);
  for (const [t, s] of [[t0 + 0.02, -1], [t1 - 0.02, 1]] as const) {
    // the two short sides, seen as faces of their own
    const side: Face = { ...f, a: fp(f, t, 0, s < 0 ? 0 : D), u: [f.n[0] * -s, 0, f.n[2] * -s], n: [f.u[0] * s, 0, f.u[2] * s], len: D };
    lathPanel(c, side, 0.05, D - 0.05, y + foot + 0.09, top, 0.004, G, false);
  }
  fbox(W, f, t0 - 0.06, t1 + 0.06, top, top + 0.14, 0, D + 0.07, { skip: { bottom: false } });
  pent(c, f, t0 - 0.12, t1 + 0.12, top + 0.36, top + 0.17, D + 0.16, roofS);
}

/** Cartagena's long open balcony: joists, turned balusters, thin posts, its own little tiled roof */
function longBalcony(c: BCtx, f: Face, t0: number, t1: number, y: number, tint: Tint, head: number): void {
  const W = c.K('wood', tint), J = c.K('wood', mul(tint, 0.6)), D = 0.86, top = y + head;
  for (const t of bays(t1 - t0, 0.6, 0.05)) fbox(J, f, t0 + t - 0.05, t0 + t + 0.05, y - 0.28, y - 0.12, 0, D * 0.9);
  fbox(W, f, t0, t1, y - 0.12, y, 0, D, { skip: { bottom: false } });
  const n = Math.max(1, Math.round((t1 - t0) / 1.15)), w = (t1 - t0) / n;
  for (let i = 0; i <= n; i++) {
    const t = Math.min(t1 - 0.05, Math.max(t0 + 0.05, t0 + i * w));
    fbox(W, f, t - 0.05, t + 0.05, y, top, D - 0.12, D - 0.02);
    fbox(W, f, Math.max(t0, t - 0.15), Math.min(t1, t + 0.15), top - 0.1, top, D - 0.12, D - 0.02);
  }
  const rails = (a: number, b: number, put: (p: number, q: number, y0: number, y1: number, r: number) => void) => {
    put(a, b, y + 0.68, y + 0.76, 0.05);
    put(a, b, y + 0.06, y + 0.11, 0.035);
    const k = Math.max(2, Math.round((b - a) / 0.17));
    for (let i = 0; i < k; i++) { const s = a + ((i + 0.5) * (b - a)) / k; put(s - 0.032, s + 0.032, y + 0.11, y + 0.68, 0.032); }
  };
  rails(t0, t1, (p, q, a, b, r) => fbox(W, f, p, q, a, b, D - 0.07 - r, D - 0.07 + r));
  for (const t of [t0 + 0.06, t1 - 0.06]) rails(0, D - 0.12, (p, q, a, b, r) => fbox(W, f, t - r, t + r, a, b, p, q));
  fbox(W, f, t0, t1, top, top + 0.12, D - 0.14, D, { skip: { bottom: false } });
  pent(c, f, t0 - 0.14, t1 + 0.14, top + 0.44, top + 0.14, D + 0.22, CANAL);
}

/** a street window in a cage of turned wooden bars standing out from the wall, on its own sill and under a small cap */
function cageWindow(c: BCtx, f: Face, t: number, tint: Tint, lit: boolean, stone: Surface): void {
  const y0 = c.base + 0.42, y1 = c.base + Math.min(c.fh - 0.25, 2.1), hw = 0.5, D = 0.3, W = c.K('wood', tint), S = surf(c, stone);
  fbox(S, f, t - hw - 0.1, t + hw + 0.1, y0, y1, 0, 0.05);
  fbox(c.K('shutter', [0.5, 0.36, 0.26]), f, t - hw, t + hw, y0, y1, 0.05, 0.06);
  adecal(c.K(lit ? 'openLit' : 'open'), fp(f, t, y1 - 0.62, 0.06), f.n, 'ib.win');
  fbox(S, f, t - hw - 0.14, t + hw + 0.14, y0 - 0.16, y0, 0, D + 0.05, { skip: { bottom: false } });
  for (let i = 0; i < 7; i++) { const s = t - hw + (i * 2 * hw) / 6; fbox(W, f, s - 0.024, s + 0.024, y0, y1, D - 0.05, D); }
  for (const s of [t - hw, t + hw]) fbox(W, f, s - 0.024, s + 0.024, y0, y1, D * 0.45, D * 0.45 + 0.05);
  for (const y of [y0 + (y1 - y0) * 0.33, y0 + (y1 - y0) * 0.67]) fbox(W, f, t - hw - 0.03, t + hw + 0.03, y - 0.025, y + 0.025, 0.06, D + 0.012);
  fbox(W, f, t - hw - 0.08, t + hw + 0.08, y1, y1 + 0.08, 0, D + 0.05, { skip: { bottom: false } });
  pent(c, f, t - hw - 0.14, t + hw + 0.14, y1 + 0.24, y1 + 0.1, D + 0.1, CANAL);
}

/** Rio's window: a stone frame filled by two painted lattice leaves; now and then they stand open */
function latticeWindow(c: BCtx, f: Face, t: number, yc: number, tint: Tint, open: boolean): void {
  if (open) return windowAt(c, f, t, yc, { id: 'ib.win', lit: c.b.litWindows, frame: c.trim, sill: c.trim, shutters: tint, pad: 0.12 });
  const hw = 0.44, hh = 0.56, W = c.K('shutter', mul(tint, 1.15));
  fbox(surf(c, c.trim), f, t - hw - 0.12, t + hw + 0.12, yc - hh - 0.12, yc + hh + 0.12, 0, 0.05);
  fbox(surf(c, c.trim), f, t - hw - 0.18, t + hw + 0.18, yc - hh - 0.2, yc - hh - 0.1, 0, 0.13);
  fbox(W, f, t - hw, t + hw, yc - hh, yc + hh, 0.05, 0.08);
  lathPanel(c, f, t - hw + 0.07, t + hw - 0.07, yc - hh + 0.07, yc + hh - 0.07, 0.082, mul(tint, 1.45), c.b.litWindows && c.r() < 0.6);
  fbox(W, f, t - 0.045, t + 0.045, yc - hh, yc + hh, 0.08, 0.115);
}

/** a stone doorway: pilasters, a plain lintel, for the better houses a small pediment */
function stoneDoor(c: BCtx, f: Face, t: number, w: number, h: number, S: Surface, d: number, grand: boolean): void {
  const G = surf(c, S), y = c.base + h;
  for (const s of [-1, 1]) {
    const e = t + s * (w / 2 + 0.17);
    fbox(G, f, e - 0.13, e + 0.13, c.base - 0.05, y + 0.06, d, d + 0.17);
    fbox(G, f, e - 0.17, e + 0.17, c.base - 0.05, c.base + 0.26, d, d + 0.22);
    fbox(G, f, e - 0.16, e + 0.16, y - 0.06, y + 0.06, d, d + 0.21);
  }
  fbox(G, f, t - w / 2 - 0.34, t + w / 2 + 0.34, y + 0.06, y + 0.24, d, d + 0.24, { skip: { bottom: false } });
  if (!grand) return;
  const hw = w / 2 + 0.34, z = d + 0.14, r = hw * 0.36, y0 = y + 0.24;
  G.triW(fp(f, t - hw, y0, z), fp(f, t + hw, y0, z), fp(f, t, y0 + r, z), f.u, [0, 1, 0], 0, 0, f.n);
  for (const s of [-1, 1]) {
    const n: V3 = [f.u[0] * s * r, hw, f.u[2] * s * r];
    G.quad(fp(f, t + s * hw, y0, z + 0.07), fp(f, t, y0 + r, z + 0.07), fp(f, t, y0 + r + 0.11, z + 0.07), fp(f, t + s * hw, y0 + 0.11, z + 0.07), [[0, 0], [1, 0], [1, 0.1], [0, 0.1]], f.n);
    G.quad(fp(f, t + s * hw, y0 + 0.11, z + 0.07), fp(f, t, y0 + r + 0.11, z + 0.07), fp(f, t, y0 + r + 0.11, 0), fp(f, t + s * hw, y0 + 0.11, 0), [[0, 0], [1, 0], [1, 0.2], [0, 0.2]], n);
  }
}

/** four walls of a part of the footprint, darker at the foot */
function room(c: BCtx, R: { x0: number; x1: number; z0: number; z1: number }, top: number, s: Surface = c.wall): void {
  const G = surf(c, s);
  for (const f of Object.values(rectFaces(R.x0, R.z0, R.x1, R.z1))) {
    fquad(G, f, 0, f.len, c.base - 0.3, c.base + 0.9, 0, c.base, 0.6, 0.92);
    fquad(G, f, 0, f.len, c.base + 0.9, top, 0, c.base, 0.92, 1);
  }
}

function overseasShell(c: BCtx): void {
  const s = sea(c);
  if (s === 'fort') return fort(c);
  if (c.b.kind === 'temple') return overseasTemple(c);
  // the governors' houses in Brazil and Angola stand on closed ground floors
  if (c.b.kind === 'palace' && (s === 'rio' || s === 'recife')) c.feats.delete('arcade');
  if (c.feats.has('arcade')) c.arcade = Math.min(1, c.z1 - c.z0 - 1 >= 1 ? 1 : 0.6);
  walls(c, c.H);
  const T = surf(c, c.trim), y1 = c.H - 0.05;
  plinth(c, s === 'recife' ? 0.36 : 0.3, COURSED[s ?? 'carib'], 0.05);
  /** flat strips up the corners of the street front and its returns */
  const corners = (g: Geo, w: number, d: number, top: number) => {
    for (const f of [c.F.south, c.F.east, c.F.west]) for (const t of [w / 2, f.len - w / 2]) fbox(g, f, t - w / 2, t + w / 2, c.base + 0.3, top, 0, d);
  };
  if (s === 'lima') {
    // cane and plaster mouldings: a cornice under the parapet, a band at the upper floor
    corners(T, 0.24, 0.035, c.H - 0.2);
    band(c, c.H - 0.26, 0.1, 0.06, c.trim);
    band(c, c.H - 0.16, 0.13, 0.13, c.trim);
    for (let k = 1; k < c.floors; k++) band(c, c.base + k * c.fh - 0.05, 0.1, 0.045, c.trim);
  } else if (s === 'carib') band(c, c.H - 0.3, 0.2, 0.06, LIME);
  else {
    corners(T, 0.22, 0.05, y1);
    if (s === 'recife') for (let k = 1; k < c.floors; k++) band(c, c.base + k * c.fh - 0.05, 0.1, 0.06, c.trim);
    band(c, c.H - 0.3, 0.2, 0.08, s === 'recife' ? c.trim : LIME);
  }
  const pier = s === 'recife' || s === 'rio' ? c.trim : LIME;
  if (c.arcade > 0) arcadeFront(c, { profile: 'round', pier, arch: pier, bay: 1.9, depth: c.arcade });
}

function overseasOpenings(c: BCtx): void {
  const s = sea(c)!, kind = c.b.kind, f0 = c.front, dt = c.doorT, L = f0.len, store = kind === 'warehouse';
  const lit = () => c.b.litWindows && c.r() < 0.72, balcony = c.feats.has('balcony'), arms = overseasArmsAt(c);
  const paint = s === 'rio' || s === 'recife' ? LATTICE[c.ch.accent] : SHUTTER[c.ch.accent], wood: Tint = s === 'lima' ? CEDAR : BALCONY[c.ch.accent];
  // carriage gates for the big houses and stores, a single door for the rest
  const gate = store || (L >= 5 && !['house', 'shop', 'tavern'].includes(kind)) || (L >= 6 && s !== 'recife'), id = gate ? 'ib.wide' : 'ib.doorSq', dw = asz(id).w, d = c.doorF === f0 ? -c.arcade : 0;
  doorAt(c, c.doorF, dt, { id, frame: c.trim, step: ASHLAR, tint: s === 'lima' || s === 'carib' ? mul(WOOD, 0.8) : mul(paint, 1.2), d, pad: 0.05 });
  const stone = s === 'lima' ? (c.ch.tint === 3 ? SANDSTONE : LIME) : c.trim;
  if (c.arcade === 0 || c.doorF !== f0) stoneDoor(c, c.doorF, dt, dw, asz(id).h, stone, 0.02, gate && !store && c.fh >= 2.7);

  const step = s === 'recife' ? 1.3 : s === 'rio' ? 1.6 : 1.85, runs = overseasBalconies(c);
  for (const f of [c.F.south, c.F.east, c.F.west]) {
    if (f !== f0) { const p = fp(f, f.len / 2, 0, 0.5); if (c.P.buildingAt(Math.floor(p[0]), Math.floor(p[2]))) continue; } // no windows in a party wall
    const cols = bays(f.len, f === f0 ? step : Math.max(step, 1.6), 0.3);
    if (f === f0) c.cols = cols;
    // low fronts set their windows out from the door; Recife's stand under the ones above
    const low: number[] = [];
    if (f === c.doorF && s !== 'recife') for (const e of [-1, 1]) for (let t = dt + e * (dw / 2 + 1.05); t > 0.72 && t < f.len - 0.72; t += e * step) low.push(t);
    for (let k = 0; k < c.floors; k++) for (const t of k || f !== c.doorF || s === 'recife' ? cols : low) {
      const y = c.base + k * c.fh;
      if (k === 0) {
        if (f === c.doorF && s === 'recife' && Math.abs(t - dt) < dw / 2 + (gate ? 0.95 : 0.6)) continue;
        if (f === f0 && (c.arcade > 0 || kind === 'shop')) continue;
        if (store) { windowAt(c, f, t, y + 1.55, { id: 'ib.winGrille', lit: lit(), frame: c.trim, sill: c.trim, pad: 0.08 }); continue; }
        if (s === 'carib' && f === f0) cageWindow(c, f, t, wood, lit(), c.trim);
        else if (s === 'rio') latticeWindow(c, f, t, y + 1.4, paint, c.r() < 0.3);
        else windowAt(c, f, t, y + 1.5, { id: 'ib.winGrille', lit: lit(), frame: stone, sill: stone, pad: 0.1 });
        continue;
      }
      if (f === f0 && runs.some(([a, b, j]) => j === k && t > a - 0.45 && t < b + 0.45)) {
        // behind an open balcony the rooms have doors; a closed one hides them
        if (s === 'carib' || s === 'recife') doorAt({ ...c, base: y + 0.06 }, f, t, { id: 'ib.doorSq', lit: lit(), frame: c.trim, pad: 0.07, d: -0.05, tint: s === 'carib' ? mul(wood, 1.5) : mul(paint, 1.2) });
        continue;
      }
      if (f === f0 && arms && k === 1 && Math.abs(t - arms.t) < 1.15) continue;
      const yc = y + Math.min(c.fh - 0.95, 1.3);
      if (store) windowAt(c, f, t, yc, { id: 'ib.winGrille', lit: lit(), frame: c.trim, sill: c.trim, pad: 0.08 });
      else if (s === 'rio') latticeWindow(c, f, t, yc, paint, c.r() < 0.35);
      else if (s === 'recife') windowAt(c, f, t, y + Math.min(c.fh - 1.0, 1.18), { id: k === c.floors - 1 && c.floors > 2 ? 'fr.winLow' : 'fr.win', lit: lit(), frame: c.trim, sill: c.trim, hood: c.trim, pad: 0.08 });
      else windowAt(c, f, t, yc, { id: 'ib.win', lit: lit(), frame: stone, sill: stone, shutters: s === 'lima' ? mul(CEDAR, 1.6) : mul(paint, 0.95), pad: 0.08 });
    }
  }
  if (balcony) for (const [a, b, k] of runs) {
    const y = c.base + k * c.fh + 0.06;
    if (s === 'lima') boxBalcony(c, f0, a, b, y, CEDAR, 0.66, 0.68, { mat: 'wood', tint: mul(CEDAR, 0.8) });
    else if (s === 'carib') longBalcony(c, f0, a, b, y, wood, Math.min(1.72, c.fh - 0.72));
    else if (s === 'rio') boxBalcony(c, f0, a, b, y, mul(paint, 0.95), 0.44, 0.6, CANAL);
  }
  // shop openings on the street or behind the arcade
  const open = c.arcade > 0 && !store ? c.arcadeCols : kind === 'shop' ? bays(L, 1.8, 0.4) : [];
  for (const t of open) {
    if (c.doorF === f0 && Math.abs(t - dt) < dw / 2 + (c.arcade > 0 ? 0.5 : 0.75)) continue;
    windowAt(c, f0, t, c.base + 1.1, { id: 'shop.window', lit: lit(), frame: TIMBER, pad: 0.06, d: -c.arcade });
  }
}
/** balconies on the street front as [from, to, storey]: Lima one or two boxes, Cartagena the whole width, Rio a box per window */
function overseasBalconies(c: BCtx): [number, number, number][] {
  if (!c.feats.has('balcony') || c.floors < 2) return [];
  const s = sea(c), L = c.front.len, up = c.b.kind === 'palace' ? Array.from({ length: c.floors - 1 }, (_, i) => i + 1) : [1];
  const m = c.doorF === c.front ? c.doorT : L / 2;
  return up.flatMap((k): [number, number, number][] => {
    if (s === 'carib') return [[0.18, L - 0.18, k]];
    if (s === 'recife') return [[0.2, L - 0.2, k]];
    if (s === 'rio') return bays(L, 1.6, 0.3).map((t) => [t - 0.56, t + 0.56, k]);
    if (L < 4) return [[0.3, L - 0.3, k]];
    if (L < 6) return [c.ch.rhythm ? [0.3, L * 0.68, k] : [L * 0.32, L - 0.3, k]];
    const w = Math.min(L * 0.38, m - 0.85, L - m - 0.85);
    return [[m - 0.8 - w, m - 0.8, k], [m + 0.8, m + 0.8 + w, k]];
  });
}

/** arms over the door of a public house, where no balcony is in the way; the windows leave the place free */
function overseasArmsAt(c: BCtx): { t: number; y: number } | null {
  if (!['palace', 'harbor', 'bank', 'guild'].includes(c.b.kind) || (c.floors < 2 && c.fh < 3.6)) return null;
  const f = c.front, t = c.doorF === f ? c.doorT : f.len / 2;
  if (c.floors > 1 && overseasBalconies(c).some(([a, b, k]) => k === 1 && t > a - 0.6 && t < b + 0.6)) return null;
  return { t, y: c.floors > 1 ? c.base + c.fh + 1.2 : c.H - 0.75 };
}
function overseasArms(c: BCtx): void {
  const at = overseasArmsAt(c), f = c.front;
  if (!at) return;
  const { t, y } = at;
  fbox(surf(c, c.trim), f, t - 0.68, t + 0.68, y - 0.86, y + 0.86, 0, 0.06);
  wallDecal(c, f, t, y, 'ib.arms', 0.06, true);
}

const churchRoles = (c: BCtx): Record<string, Surface> => ({ wall: c.wall, shaft: c.wall, trim: sea(c) === 'lima' ? LIME : c.trim, stone: RETABLO, deck: MUD, mat: { mat: 'mat', tint: WHITE }, dome: sea(c) === 'recife' ? CANAL : LIME, garita: c.wall, cap: c.wall, guard: { mat: 'limewash', tint: [1.0, 0.96, 0.88] } });

function cross(c: BCtx, x: number, z: number, y: number, k = 1): void {
  const I = c.K('iron');
  box(I, [x - 0.035, y, z - 0.035], [x + 0.035, y + 0.8 * k, z + 0.035]);
  box(I, [x - 0.2 * k, y + 0.5 * k, z - 0.03], [x + 0.2 * k, y + 0.57 * k, z + 0.03]);
  c.roofTop = Math.max(c.roofTop, y + 0.8 * k);
}

function overseasTemple(c: BCtx): void {
  const s = sea(c)!, k = overseasChurch(c.b, c.ch, c.base), T = surf(c, c.trim), W = surf(c, c.wall), list = overseasMasses(c.b, c.ch, c.base);
  const H = c.H, N = rectFaces(k.nave.x0, k.nave.z0, k.nave.x1, k.nave.z1), f = N.south, L = f.len, mid = L / 2, lima = s === 'lima';
  room(c, k.nave, H);
  drawMasses(c, list.filter((m) => m.role !== 'measure'), churchRoles(c));
  c.roofTop = Math.max(c.roofTop, H);
  // nave roof, the low aisle behind the tower with its lean-to
  if (!lima) {
    pitched(c, { form: 'gable', pitch: k.pitch, over: OVERSEAS.churchOver, tile: CANAL, under: TIMBER, rect: { ...k.nave, z1: k.nave.z1 - 0.26 - OVERSEAS.churchOver, H }, endWall: c.wall });
    if (k.aisle) {
      const a = k.aisle, hi = a.H + (a.x1 - a.x0) * OVERSEAS.aislePitch, [xl, xh, n] = a.east ? [a.x1 + 0.2, a.x0, 1] : [a.x0 - 0.2, a.x1, -1], yl = a.H - 0.2 * OVERSEAS.aislePitch;
      room(c, a, a.H);
      const run = Math.hypot(xl - xh, hi - yl), v: V3 = [(xh - xl) / run, (hi - yl) / run, 0];
      surf(c, CANAL).quadW([xl, yl, a.z0], [xl, yl, a.z1], [xh, hi, a.z1], [xh, hi, a.z0], [0, 0, 1], v, 0, 0, [n * (hi - yl), Math.abs(xl - xh), 0]);
      surf(c, CANAL).quadW([xl, yl - 0.1, a.z0], [xl, yl - 0.1, a.z1], [xl, yl, a.z1], [xl, yl, a.z0], [0, 0, 1], [0, 1, 0], 0, 0, [n, 0, 0]);
      const E = a.east ? c.F.east : c.F.west;
      for (const t of bays(c.z1 - c.z0 - k.side, 2.4, 0.5)) windowAt(c, E, a.east ? c.z1 - c.z0 - t : t, c.base + (a.H - c.base) * 0.62, { id: 'ib.win', lit: c.b.litWindows, frame: c.trim, pad: 0.08 });
    }
  }
  // the bell towers: corner strips, openings with bells, crosses
  for (const t of k.towers) {
    const F = rectFaces(t.x0, t.z0, t.x1, t.z1), yb = k.yShaft + (k.yBell - k.yShaft) / 2, w = k.side;
    for (const g of [F.south, F.east, F.west]) {
      for (const e of [0.11, w - 0.11]) { fbox(lima ? surf(c, LIME) : T, g, e - 0.11, e + 0.11, c.base + 0.3, k.yShaft - 0.12, 0, 0.05); fbox(lima ? surf(c, LIME) : T, g, e - 0.11, e + 0.11, k.yShaft, k.yBell - 0.1, 0, 0.05); }
      for (const e of w > 1.9 ? [w * 0.32, w * 0.68] : [w / 2]) adecal(c.K('open'), fp(g, e, yb, 0), g.n, 'ib.belfry');
    }
    const y = c.base + (H - c.base) * 0.62;
    windowAt(c, F.south, w / 2, y, { id: 'ib.win', lit: false, frame: lima ? LIME : c.trim, pad: 0.08 });
    if (lima) fbox(surf(c, LIME), F.south, 0, w, c.base + (H - c.base) * 0.36, c.base + (H - c.base) * 0.36 + 0.12, 0, 0.08);
    const x = (t.x0 + t.x1) / 2, z = (t.z0 + t.z1) / 2;
    if (s === 'rio') {
      pitched(c, { form: 'pyramid', pitch: OVERSEAS.capPitch, over: 0.1, tile: CANAL, under: TIMBER, rect: { ...t, H: k.yBell + 0.12 }, ridgeCap: false });
      cross(c, x, z, k.yBell + 0.1 + (w / 2) * OVERSEAS.capPitch);
    } else cross(c, x, z, k.yBell + 0.1 + k.side * 0.42 * (s === 'recife' ? 1.36 : 1.07), 0.9);
  }
  plinth(c, 0.34, COURSED[s], 0.05);
  if (lima) limaFront(c, k, mid);
  else {
    // a plain front: pilasters, an entablature, three choir windows, a round window in the pediment
    const at = L >= 5 ? [0.18, L * 0.3, L * 0.7, L - 0.18] : [0.18, L - 0.18];
    for (const t of at) { fbox(T, f, t - 0.18, t + 0.18, c.base + 0.3, H - 0.16, 0, 0.1); fbox(T, f, t - 0.23, t + 0.23, H - 0.34, H - 0.16, 0, 0.15); }
    fbox(T, f, -0.04, L + 0.04, H - 0.16, H + 0.1, 0, 0.17, { skip: { bottom: false } });
    const pts = overseasGable(s === 'recife' ? 'scroll' : 'plain', L / 2, (L / 2) * k.pitch, H), x = (k.nave.x0 + k.nave.x1) / 2;
    gableScreen(W, T, pts, x, k.nave.z1 + 0.06, k.nave.z1 - 0.28, c.base);
    const top = pts[pts.length - 1][1], rise = top - H;
    if (rise > 1.35) { const y = H + 0.1 + rise * (s === 'recife' ? 0.42 : 0.36); adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f, mid, y, 0.06), f.n, rise > 2.1 ? 'ib.oculus' : 'fr.oeil'); }
    if (s === 'recife') for (const t of [0.2, L - 0.2]) { const p = fp(f, t, H + 0.34, -0.1); cylinder(T, T, p[0], p[2], H + 0.34, H + 0.6, 0.09, 6); dome(T, p[0], p[2], H + 0.6, 0.13, 1, 6, 3); }
    cross(c, x, k.nave.z1 - 0.1, top - 0.02);
    const yw = c.base + (H - c.base) * 0.76;
    for (const t of L >= 5 ? [L * 0.15 + 0.06, mid, L * 0.85 - 0.06] : [mid]) if (H - c.base >= 4.2) windowAt(c, f, t, yw, { id: 'ib.win', lit: c.b.litWindows, frame: c.trim, sill: c.trim, hood: c.trim, pad: 0.1 });
    if (c.doorF === c.front) churchDoor(c, f, mid, 0); else doorAt(c, c.doorF, c.doorT, { id: 'ib.doorSq', frame: c.trim, step: ASHLAR, tint: WOOD });
  }
  // tall windows high on the sides
  for (const g of [N.east, N.west]) for (const t of bays(g.len, 2.4, 0.6)) {
    if (k.towers.length && (g === N.east ? t < k.side + 0.6 : t > g.len - k.side - 0.6)) continue;
    if (k.aisle && (g === N.east) === k.aisle.east) continue;
    windowAt(c, g, t, c.base + (H - c.base) * 0.62, { id: 'ib.winArch', lit: c.b.litWindows && c.r() < 0.7, frame: lima ? LIME : c.trim, pad: 0.07 });
  }
}
/** a panelled double door between white columns under a pediment */
function churchDoor(c: BCtx, f: Face, t: number, d: number): void {
  adecal(c.K('open'), fp(f, t, c.base + asz('it.portal').h / 2, d + 0.02), f.n, 'it.portal');
  fbox(surf(c, ASHLAR), f, t - 1.2, t + 1.2, c.base - 0.3, c.base + 0.06, 0, d + 0.4, { v0: c.base });
}

/** Lima: a carved stone screen of two orders between the towers, saints in the niches */
function limaFront(c: BCtx, k: OverseasChurch, mid: number): void {
  const f = c.front, r = k.retablo, S = surf(c, { mat: 'salt', tint: [0.86, 0.72, 0.5] }), D = 0.14, y1 = Math.min(c.base + 3.35, c.H - 1.2), top = r.top;
  const wide = r.half >= 1.85, cols = r.half < 1.3 ? [] : wide ? [1.16, r.half - 0.18] : [Math.min(1.16, r.half - 0.14)];
  churchDoor(c, f, mid, D);
  for (const [a, b, thin] of [[c.base, y1, 0.13], [y1 + 0.24, top - 0.2, 0.1]] as const) {
    for (const o of cols) for (const s of [-1, 1]) {
      const p = fp(f, mid + s * o, 0, D + 0.16);
      fbox(S, f, mid + s * o - 0.17, mid + s * o + 0.17, a - (a === c.base ? 0.3 : 0), a + 0.34, D, D + 0.34);
      cylinder(S, S, p[0], p[2], a + 0.34, b - 0.12, thin, 8);
      cylinder(S, S, p[0], p[2], a + 0.34 + (b - a) * 0.3, a + 0.4 + (b - a) * 0.3, thin + 0.04, 8);
      fbox(S, f, mid + s * o - 0.17, mid + s * o + 0.17, b - 0.14, b, D, D + 0.33);
    }
    fbox(S, f, mid - r.half - 0.06, mid + r.half + 0.06, b, b + (a === c.base ? 0.24 : 0.2), 0, D + 0.4, { skip: { bottom: false } });
    fbox(S, f, mid - r.half - 0.1, mid + r.half + 0.1, b + 0.1, b + 0.18, 0, D + 0.46, { skip: { bottom: false } });
    if (wide && b - a > 1.3) for (const s of [-1, 1]) adecal(c.K('open'), fp(f, mid + s * ((cols[0] + cols[1]) / 2), a + (b - a) * 0.58, D + 0.02), f.n, 'sw.niche');
  }
  const yo = (y1 + 0.24 + top - 0.2) / 2;
  if (top - y1 > 1.7) adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f, mid, yo, D + 0.03), f.n, 'ib.oculus');
  // round broken head with a small urn at each end
  const hw = r.half * 0.78, pts: [number, number][] = [[hw, top], [hw, top + 0.12]];
  sweep(pts, 0.01, top + 0.12 + r.half * 0.42, 0.9);
  gableScreen(surf(c, RETABLO), S, pts, c.x0 + mid, c.z1 + D, c.z1 - 0.3, c.base);
  for (const s of [-1, 1]) { const p = fp(f, mid + s * (r.half - 0.12), 0, -0.05); cylinder(S, S, p[0], p[2], top, top + 0.24, 0.08, 6); dome(S, p[0], p[2], top + 0.24, 0.12, 1, 6, 3); }
  cross(c, c.x0 + mid, c.z1 - 0.08, top + 0.1 + r.half * 0.42);
  const d = k.dome;
  if (d) {
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8, n: V3 = [Math.cos(a), 0, Math.sin(a)]; adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), [d.x + n[0] * d.r * 0.985, c.H + d.drum * 0.62, d.z + n[2] * d.r * 0.985], n, 'ar.slit'); }
    dome(surf(c, LIME), d.x, d.z, c.H + d.drum + d.r + 0.6, 0.22, 0.4, 8, 3);
    cross(c, d.x, d.z, c.H + d.drum + d.r + 0.86, 0.8);
  }
}

/** A low bastion: sloping walls, a rounded cordon, a parapet with cannon gaps, domed sentry boxes on the corners. */
function fort(c: BCtx): void {
  const W = surf(c, c.wall), out = 0.36, H = c.H, p = OVERSEAS.fortParapet, st = OVERSEAS.fortStrip;
  for (const f of Object.values(c.F)) {
    // each face leans back from its foot; the corners are mitred
    const v0 = c.base, foot = c.base - 0.3, Y: V3 = [0, 1, 0], ym = c.base + (H - c.base) * 0.4, om = out * 0.6;
    W.quadW(fp(f, -out, foot, out), fp(f, f.len + out, foot, out), fp(f, f.len + om, ym, om), fp(f, -om, ym, om), f.u, Y, 0, v0, [f.n[0], 0.1, f.n[2]], [0.62, 0.62, 0.92, 0.92]);
    W.quadW(fp(f, -om, ym, om), fp(f, f.len + om, ym, om), fp(f, f.len, H, 0), fp(f, 0, H, 0), f.u, Y, 0, v0, [f.n[0], 0.1, f.n[2]], [0.92, 0.92, 1, 1]);
    // parapet blocks between the gaps; a low sill runs through
    const n = Math.max(1, Math.round((f.len - 1.2) / 1.7)), w = (f.len - 1.2) / n;
    fbox(W, f, 0, f.len, H, H + 0.16, -st, 0);
    fbox(W, f, 0, 0.6, H + 0.16, H + p, -st, 0, { v0 });
    fbox(W, f, f.len - 0.6, f.len, H + 0.16, H + p, -st, 0, { v0 });
    for (let i = 0; i < n; i++) fbox(W, f, 0.6 + i * w + (i ? 0.24 : 0.48), 0.6 + (i + 1) * w - (i < n - 1 ? 0.24 : 0.48), H + 0.16, H + p, -st, 0, { v0 });
  }
  band(c, H - 0.18, 0.16, 0.1, c.trim);
  // guns behind every second gap of the three faces in view
  for (const f of [c.F.south, c.F.east, c.F.west]) {
    const n = Math.max(1, Math.round((f.len - 1.2) / 1.7)), w = (f.len - 1.2) / n;
    for (let i = 1; i < n; i += 2) {
      const t = 0.6 + i * w;
      if (Math.min(t, f.len - t) < 2.2 || (f === c.doorF && Math.abs(t - c.doorT) < 1.9)) continue;
      fbox(c.K('wood', [0.5, 0.32, 0.22]), f, t - 0.17, t + 0.17, H + 0.06, H + 0.3, -1.35, -0.62);
      for (const s of [-1, 1]) fbox(c.K('iron'), f, t + s * 0.2 - 0.04, t + s * 0.2 + 0.04, H, H + 0.22, -0.9, -0.68);
      fbox(c.K('iron'), f, t - 0.09, t + 0.09, H + 0.28, H + 0.46, -1.3, -0.08);
    }
  }
  const list = overseasMasses(c.b, c.ch, c.base);
  drawMasses(c, list.filter((m) => m.role !== 'measure' && m.role !== 'deck'), churchRoles(c));
  surf(c, { mat: 'flagstone', tint: [1.02, 0.92, 0.76] }).quadW([c.x0, H, c.z1], [c.x1, H, c.z1], [c.x1, H, c.z0], [c.x0, H, c.z0], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
  for (const [x, z] of [[c.x0, c.z0], [c.x1, c.z0], [c.x0, c.z1], [c.x1, c.z1]] as const) {
    const sx = x === c.x0 ? -1 : 1, sz = z === c.z0 ? -1 : 1;
    for (const n of [[sx, 0, 0], [0, 0, sz], [sx * Math.SQRT1_2, 0, sz * Math.SQRT1_2]] as V3[]) if (n[2] > -0.5) adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), [x + n[0] * 0.45, H + 0.85, z + n[2] * 0.45], n, 'ar.slit');
    cylinder(W, W, x, z, H + 2.0, H + 2.25, 0.09, 6);
  }
  const g = list.find((m) => m.role === 'guard');
  if (g?.t === 'box') {
    pitched(c, { form: 'hip', pitch: PITCH, over: 0.22, tile: CANAL, under: TIMBER, rect: { x0: g.x0, x1: g.x1, z0: g.z0, z1: g.z1, H: g.y1 } });
    const f = rectFaces(g.x0, g.z0, g.x1, g.z1).south;
    doorAt({ ...c, base: H }, f, f.len / 2, { id: 'ib.doorSq', frame: c.trim, tint: mul(SHUTTER[c.ch.accent], 1.1), pad: 0.06 });
    for (const t of [0.42, f.len - 0.42]) adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f, t, H + 1.15, 0), f.n, 'ar.slit');
  }
  // the gate stands upright in front of the slope, arms over it
  const f = c.doorF, t = c.doorT, d = 0.4, top = H + p + 0.1, w = 1.42, T = surf(c, c.trim);
  fbox(surf(c, COURSED.fort), f, t - w, t + w, c.base - 0.3, top, 0, d, { v0: c.base });
  fbox(T, f, t - w - 0.08, t + w + 0.08, top, top + 0.14, -0.1, d + 0.1, { skip: { bottom: false } });
  doorAt(c, f, t, { id: 'ib.wide', frame: c.trim, step: ASHLAR, tint: mul(WOOD, 0.8), d, pad: 0.05 });
  stoneDoor(c, f, t, asz('ib.wide').w, asz('ib.wide').h, c.trim, d, false);
  if (top - c.base > 3.6 && !c.P.ownFlag) wallDecal(c, f, t, (c.base + 2.2 + top) / 2, 'ib.arms', d, true);
  flagpole(c, (c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2, H, 4.2, c.P.ownFlag ?? 'flag.ib'); // a fort that changed hands: Fort Jesus is Omani since 1698
  c.parapetTop = H + p;
}

const shell: Part = (c) => {
  if (c.b.kind === 'shipyard') {
    shipyardShed(c, c.wall, TIMBER);
    plinth(c, 0.05, ASHLAR, 0.02);
    return;
  }
  if (sea(c)) return overseasShell(c);
  if (c.feats.has('arcade')) c.arcade = Math.min(1, c.z1 - c.z0 - 1 >= 1 ? 1 : 0.6);
  const ground = c.b.kind === 'bank' || c.b.wall === 'timber' ? ASHLAR : undefined;
  walls(c, c.H, ground);
  const painted = c.b.wall === 'whitewash';
  plinth(c, 0.32, painted ? c.trim : ASHLAR);
  if (c.trim.mat === 'ashlar' && c.b.wall !== 'stone') quoins(c, ASHLAR, c.base + 0.32, c.H - 0.05);
  if (painted) {
    // painted corner pilasters (the trims of a southern white house)
    const T = surf(c, c.trim);
    for (const [x, sx] of [[c.x0, 1], [c.x1, -1]] as const) {
      bx(T, [x - sx * 0.03, c.base + 0.32, c.z1 + 0.03], [x + sx * 0.32, c.H, c.z1 - 0.32]);
      bx(T, [x - sx * 0.03, c.base + 0.32, c.z0 - 0.03], [x + sx * 0.32, c.H, c.z0 + 0.32]);
    }
  }
  if (c.b.wall === 'timber') timberFrame(c);
  if (c.b.wall === 'stone') for (let k = 1; k < c.floors; k++) band(c, c.base + k * c.fh - 0.06, 0.12, 0.05, c.trim);
  else if (c.ch.ornament && c.floors > 1 && c.b.wall !== 'timber') band(c, c.base + c.fh - 0.05, 0.1, 0.04, c.trim);
  if (c.b.roof !== 'flat' && c.b.roof !== 'dome') band(c, c.H - 0.3, 0.22, 0.07, c.b.wall === 'timber' ? WHITEWASH : c.trim);
  if (c.arcade > 0) arcadeFront(c, { profile: 'round', pier: c.b.wall === 'whitewash' ? c.wall : ASHLAR, arch: c.b.wall === 'whitewash' ? c.wall : ASHLAR, bay: 1.9, depth: c.arcade });
};

/** Upper storeys framed in dark timber over limewash, jettied on a beam with joist ends. */
function timberFrame(c: BCtx): void {
  const T = c.K('timber');
  const f = c.front;
  for (const face of [c.F.south, c.F.east, c.F.west]) {
    for (let k = 1; k < c.floors; k++) {
      const y = c.base + k * c.fh;
      fbox(T, face, 0, face.len, y - 0.12, y + 0.06, 0, 0.12);
      for (const t of bays(face.len, 1.25, 0)) fbox(T, face, t - 0.06, t + 0.06, y + 0.06, y + c.fh - 0.1, 0, 0.04);
      fbox(T, face, 0, face.len, y + c.fh - 0.12, y + c.fh - 0.02, 0, 0.05);
    }
  }
  for (let k = 1; k < c.floors; k++) {
    const y = c.base + k * c.fh;
    for (let t = 0.3; t < f.len; t += 0.6) fbox(T, f, t - 0.05, t + 0.05, y - 0.22, y - 0.1, 0, 0.2);
  }
}

// ---------------- openings ----------------
const doorId = (c: BCtx): string => {
  switch (c.b.kind) {
    case 'temple':
      return 'ib.portal';
    case 'warehouse':
    case 'shipyard':
      return 'ib.wide';
    case 'house':
    case 'shop':
      return c.ch.rhythm ? 'ib.doorSq' : 'ib.door';
    default:
      return 'ib.door';
  }
};

const openings: Part = (c) => {
  if (whole(c)) return;
  if (sea(c)) return overseasOpenings(c);
  const kind = c.b.kind;
  const lit = () => c.b.litWindows && c.r() < 0.75;
  const shut = SHUTTER[c.ch.accent];
  const dId = doorId(c);
  const dt = c.doorT;
  const dw = asz(dId).w;
  const leaf = dId === 'ib.door' || dId === 'ib.doorSq' ? mul(shut, 1.05) : WOOD;
  if (kind !== 'shipyard')
    doorAt(c, c.doorF, dt, { id: dId, frame: c.trim, step: ASHLAR, tint: leaf, d: c.doorF === c.front ? -c.arcade : 0, pad: dId === 'ib.door' ? 0.06 : 0.1 });
  if (kind === 'shipyard') return;
  if (kind === 'temple' && c.doorF !== c.front) doorAt(c, c.front, c.front.len / 2, { id: 'ib.portal', frame: ASHLAR, step: ASHLAR, tint: WOOD });

  const spacing = kind === 'warehouse' ? 2.6 : c.ch.rhythm ? 2.15 : 1.7;
  const grilleAll = kind === 'bank';
  for (const f of [c.F.south, c.F.east, c.F.west, c.F.north]) {
    const cols = bays(f.len, spacing, 0.55);
    if (f === c.front) c.cols = cols;
    for (let k = 0; k < c.floors; k++) {
      for (const t of cols) {
        if (kind === 'temple') {
          // churches: a few tall round-headed windows high on the side walls only
          if (f !== c.front && k === c.floors - 1) windowAt(c, f, t, c.base + k * c.fh + c.fh * 0.55, { id: 'ib.winArch', lit: lit(), frame: ASHLAR, pad: 0.06 });
          continue;
        }
        if (k === 0) {
          if (f === c.front && c.arcade > 0) continue;
          if (f === c.doorF && Math.abs(t - dt) < dw / 2 + 0.75) continue;
          if (f === c.front && kind === 'shop') continue;
          if (f.len < 2.5 && c.r() < 0.5) continue;
          windowAt(c, f, t, c.base + 1.55, { id: 'ib.winGrille', lit: lit(), frame: c.trim, sill: c.trim, pad: 0.08 });
          continue;
        }
        const yb = c.base + k * c.fh;
        if (kind === 'warehouse') {
          windowAt(c, f, t, yb + 1.3, { id: 'ib.winGrille', lit: lit(), frame: c.trim, pad: 0.07 });
          continue;
        }
        const balcony = f === c.front && c.feats.has('balcony') && (k === 1 || kind === 'palace');
        if (balcony) {
          const { h } = asz('ib.doorSq');
          windowAt(c, f, t, yb + 0.08 + h / 2, { id: 'ib.doorSq', lit: lit(), frame: c.trim, pad: 0.07, shutters: shut });
          continue;
        }
        windowAt(c, f, t, yb + 1.3, { id: grilleAll ? 'ib.winGrille' : 'ib.win', lit: lit(), frame: c.trim, sill: c.trim, shutters: grilleAll ? null : shut, pad: 0.08 });
      }
    }
  }
  // ground floor behind an arcade: shop openings between the piers
  if (c.arcade > 0 && (kind === 'market' || kind === 'shop' || kind === 'palace' || kind === 'house'))
    for (const t of c.arcadeCols) {
      if (c.doorF === c.front && Math.abs(t - dt) < dw / 2 + 0.5) continue;
      windowAt(c, c.front, t, c.base + 1.15, { id: 'shop.window', lit: lit(), frame: TIMBER, pad: 0.05, d: -c.arcade });
    }
  if (kind === 'shop' && c.arcade === 0)
    for (const t of bays(c.front.len, 1.8, 0.4)) {
      if (c.doorF === c.front && Math.abs(t - dt) < dw / 2 + 0.6) continue;
      windowAt(c, c.front, t, c.base + 1.05, { id: 'shop.window', lit: lit(), frame: TIMBER, pad: 0.06 });
    }
};

// ---------------- roofs ----------------
/** layered eave: tile ends over a plastered cornice strip (Portuguese beirado) */
function eaves(c: BCtx, over: number, hip: boolean): void {
  if (over <= 0) return;
  const T = surf(c, tile(c));
  const Wh = surf(c, WHITEWASH);
  const ye = c.H - over * PITCH;
  const alongX = hip ? c.x1 - c.x0 >= c.z1 - c.z0 : c.b.ridge === 'x';
  const sides = hip ? ['s', 'n', 'e', 'w'] : alongX ? ['s', 'n'] : ['e', 'w'];
  for (const s of sides) {
    const o = over;
    if (s === 's' || s === 'n') {
      const z = s === 's' ? c.z1 + o : c.z0 - o;
      const sg = s === 's' ? 1 : -1;
      bx(T, [c.x0 - o, ye - 0.16, z - sg * 0.12], [c.x1 + o, ye - 0.02, z + sg * 0.02]);
      bx(Wh, [c.x0 + 0.02, c.H - 0.36, c.z1 * (sg > 0 ? 1 : 0) + c.z0 * (sg > 0 ? 0 : 1)], [c.x1 - 0.02, ye - 0.16, z - sg * 0.12]);
    } else {
      const x = s === 'e' ? c.x1 + o : c.x0 - o;
      const sg = s === 'e' ? 1 : -1;
      bx(T, [x - sg * 0.12, ye - 0.16, c.z0 - o], [x + sg * 0.02, ye - 0.02, c.z1 + o]);
      bx(Wh, [s === 'e' ? c.x1 : c.x0, c.H - 0.36, c.z0 + 0.02], [x - sg * 0.12, ye - 0.16, c.z1 - 0.02]);
    }
  }
}

/** Recife: a steep roof, and on narrow fronts a scrolled gable standing in front of it */
function recifeRoof(c: BCtx, form: 'gable' | 'hip'): void {
  const o = overhang(c), street = form === 'gable' && c.b.ridge === 'z', T = surf(c, c.trim);
  const s = { form, pitch: OVERSEAS.recifePitch, over: o, tile: tile(c), under: TIMBER } as const;
  if (!street) { pitched(c, s); return; }
  const half = (c.x1 - c.x0) / 2, zf = c.z1 + 0.06, zb = c.z1 - 0.28, x = c.x0 + half, y = c.H + half * OVERSEAS.recifePitch;
  pitched(c, { ...s, rect: { x0: c.x0, x1: c.x1, z0: c.z0, z1: zb + 0.02 - o, H: c.H } });
  c.ridge = { y, alongX: false, a0: c.z0, a1: c.z1, cm: x };
  const pts = overseasGable('scroll', half, half * OVERSEAS.recifePitch, c.H), top = pts[pts.length - 1][1];
  gableScreen(surf(c, c.wall), T, pts, x, zf, zb, c.base);
  c.roofTop = top;
  const f: Face = { ...c.F.south, a: [c.x0, 0, zf] }, lit = c.b.litWindows && c.r() < 0.6;
  for (const e of [0.16, 2 * half - 0.16]) { const p = fp(f, e, 0, -0.17); cylinder(T, T, p[0], p[2], c.H + 0.34, c.H + 0.56, 0.08, 6); dome(T, p[0], p[2], c.H + 0.56, 0.12, 1, 6, 3); }
  const yl = c.H + half * OVERSEAS.recifePitch * 0.56;
  if (half > 1.7) windowAt(c, f, half, yl - 0.18, { id: 'ib.win', lit, frame: c.trim, sill: c.trim, pad: 0.08 });
  else adecal(c.K(lit ? 'openLit' : 'open'), fp(f, half, yl - 0.02, 0), f.n, 'fr.oeil');
  fbox(T, f, half - 0.09, half + 0.09, top - 0.02, top + 0.12, -0.24, -0.06);
  dome(T, x, zf - 0.15, top + 0.12, 0.11, 1, 6, 3);
}

/** Lima: trodden mud on canes behind a low parapet, with a mud room or a mat awning (heights.ts overseasMasses) */
function limaRoof(c: BCtx): void {
  flatRoof(c, MUD, c.wall, null, OVERSEAS.limaParapet);
  for (const m of overseasMasses(c.b, c.ch, c.base)) {
    drawMasses(c, [m], churchRoles(c));
    if (m.t !== 'box') continue;
    const f = rectFaces(m.x0, m.z0, m.x1, m.z1).south;
    if (m.role === 'mat') for (const [x, z] of [[m.x0, m.z0], [m.x1, m.z0], [m.x0, m.z1], [m.x1, m.z1]]) box(c.K('timber'), [x + (x === m.x0 ? 0.04 : -0.1), c.H, z + (z === m.z0 ? 0.04 : -0.1)], [x + (x === m.x0 ? 0.1 : -0.04), m.y0, z + (z === m.z0 ? 0.1 : -0.04)]);
    else {
      doorAt({ ...c, base: c.H }, f, 0.62, { id: 'ib.doorSq', tint: mul(CEDAR, 1.6), pad: 0 });
      surf(c, MUD).quadW([m.x0, m.y1 + 0.005, m.z1], [m.x1, m.y1 + 0.005, m.z1], [m.x1, m.y1 + 0.005, m.z0], [m.x0, m.y1 + 0.005, m.z0], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
    }
  }
}

const overhang = (c: BCtx) => (crenel(c) ? -0.24 : 0.36);
const roof: StyleParts['roof'] = {
  gable: (c) => {
    if (whole(c)) return;
    if (sea(c) === 'recife') return recifeRoof(c, 'gable');
    const o = overhang(c);
    pitched(c, { form: 'gable', pitch: PITCH, over: o, tile: tile(c), under: TIMBER });
    eaves(c, o, false);
  },
  hip: (c) => {
    if (whole(c)) return;
    if (sea(c) === 'recife') return recifeRoof(c, 'hip');
    const o = overhang(c);
    pitched(c, { form: 'hip', pitch: PITCH, over: o, tile: tile(c), under: TIMBER });
    eaves(c, o, true);
  },
  shed: (c) => {
    if (whole(c)) return;
    const o = crenel(c) ? -0.24 : 0.3;
    pitched(c, { form: 'shed', pitch: 0.36, over: o, tile: tile(c), under: TIMBER });
  },
  flat: (c) => {
    if (whole(c)) return;
    if (sea(c) === 'lima') return limaRoof(c);
    flatRoof(c, { mat: sea(c) ? 'pavers' : DECK[c.b.roofTile], tint: WHITE }, c.wall, c.b.wall === 'whitewash' ? c.trim : ASHLAR, 0.5);
    if (c.ch.ornament && c.x1 - c.x0 >= 3 && c.z1 - c.z0 >= 3 && !crenel(c)) {
      // small roof belvedere / stair head with its own hipped roof
      const x0 = c.x0 + 0.5;
      const z0 = c.z0 + 0.4;
      const R = { x0, x1: x0 + 1.4, z0, z1: z0 + 1.2, H: c.H + 1.5 };
      box(surf(c, c.wall), [R.x0, c.H, R.z0], [R.x1, R.H, R.z1], { v0: c.base });
      wallDecal(c, rectFaces(R.x0, R.z0, R.x1, R.z1).south, 0.7, c.H + 0.85, 'ib.win', 0.0);
      pitched(c, { form: 'hip', pitch: PITCH, over: 0.2, tile: { mat: 'canal', tint: WHITE }, under: TIMBER, rect: R });
      c.roofTop = Math.max(c.roofTop, R.H + 0.8);
    }
  },
  dome: (c) => {
    if (whole(c)) return;
    flatRoof(c, { mat: sea(c) ? 'pavers' : DECK[c.b.roofTile], tint: WHITE }, c.wall, ASHLAR, 0.4);
    const cx = (c.x0 + c.x1) / 2;
    const cz = (c.z0 + c.z1) / 2;
    const r = Math.max(0.8, Math.min(c.x1 - c.x0, c.z1 - c.z0) * 0.36);
    const y0 = c.H;
    const drum = 0.9;
    ring(surf(c, c.wall), cx, cz, y0, y0 + drum, r, 8, false, Math.PI / 8);
    ring(surf(c, ASHLAR), cx, cz, y0 + drum, y0 + drum + 0.14, r + 0.08, 8, false, Math.PI / 8);
    disc(surf(c, ASHLAR), cx, cz, y0 + drum + 0.14, r + 0.08, 8, Math.PI / 8);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 2 + (i - 1.5) * 0.5;
      adecal(c.K('open'), [cx + Math.cos(a) * (r - 0.02), y0 + drum * 0.5, cz + Math.sin(a) * (r - 0.02)], [Math.cos(a), 0, Math.sin(a)], 'ar.slit');
    }
    const top = dome(surf(c, tile(c)), cx, cz, y0 + drum + 0.12, r, 0, 12, 5);
    cylinder(c.K('ashlar'), c.K('ashlar'), cx, cz, top - 0.05, top + 0.35, 0.16, 6);
    cylinder(c.K('iron'), c.K('iron'), cx, cz, top + 0.35, top + 0.75, 0.04, 4);
    c.roofTop = top + 0.75;
  },
};

// ---------------- features ----------------
const features: StyleParts['features'] = {
  arcade: () => {}, // built by the shell
  balcony: (c) => {
    if (whole(c) || (sea(c) && sea(c) !== 'recife')) return; // drawn with the openings
    const f = c.front;
    const wood = c.b.wall === 'timber' || c.b.wall === 'adobe';
    const rail = wood ? c.K('shutter', mul(WOOD, 0.75)) : c.K('railing');
    const slab = surf(c, wood ? TIMBER : ASHLAR);
    const floors = c.b.kind === 'palace' ? Array.from({ length: c.floors - 1 }, (_, i) => i + 1) : c.floors > 1 ? [1] : [];
    const depth = 0.55;
    const runs: [number, number][] = c.ch.rhythm || c.b.kind === 'palace' ? c.cols.map((t) => [t - 0.65, t + 0.65]) : c.cols.length ? [[c.cols[0] - 0.65, c.cols[c.cols.length - 1] + 0.65]] : [];
    for (const k of floors)
      for (const [t0, t1] of runs) {
        const y = c.base + k * c.fh + 0.06;
        fbox(slab, f, t0, t1, y - 0.12, y, 0, depth, { skip: { bottom: false } });
        for (const t of [t0 + 0.15, t1 - 0.15]) fbox(slab, f, t - 0.06, t + 0.06, y - 0.38, y - 0.12, 0, depth * 0.7);
        const yr = y + 0.72;
        const out = depth - 0.04;
        rail.quadW(fp(f, t0, y, out), fp(f, t1, y, out), fp(f, t1, yr, out), fp(f, t0, yr, out), f.u, [0, 1, 0], 0, y, f.n);
        for (const t of [t0 + 0.02, t1 - 0.02]) rail.quadW(fp(f, t, y, 0), fp(f, t, y, out), fp(f, t, yr, out), fp(f, t, yr, 0), f.n, [0, 1, 0], 0, y, [f.u[0], 0, f.u[2]]);
        fbox(wood ? slab : surf(c, IRON), f, t0, t1, yr, yr + 0.05, out - 0.03, out + 0.02);
      }
  },
  belltower: (c) => {
    if (whole(c)) return;
    const tw = cornerTower(c, c.x1 - c.x0 >= 4 ? 2 : 1.6);
    const o = 0.06;
    const x0 = tw.x0 - (tw.side === 'west' ? o : 0);
    const x1 = tw.x1 + (tw.side === 'east' ? o : 0);
    const z0 = tw.z0;
    const z1 = tw.z1 + o;
    const top = Math.max(c.roofTop, c.parapetTop) + 2.8;
    const F = rectFaces(x0, z0, x1, z1);
    const W = surf(c, c.wall);
    for (const f of Object.values(F)) fquad(W, f, 0, f.len, c.base - 0.3, top, 0, c.base, 0.7, 1);
    const Q = surf(c, ASHLAR);
    for (const [x, z] of [[x0, z1], [x1, z1]] as const) {
      const sx = x === x0 ? 1 : -1;
      bx(Q, [x - sx * 0.04, c.H - 0.4, z + 0.04], [x + sx * 0.26, top - 0.14, z - 0.26]);
    }
    const yb = top - 1.55;
    box(Q, [x0 - 0.08, yb - 0.12, z0 - 0.08], [x1 + 0.08, yb, z1 + 0.08], { skip: { bottom: false } });
    box(Q, [x0 - 0.1, top - 0.14, z0 - 0.1], [x1 + 0.1, top, z1 + 0.1], { skip: { bottom: false } });
    for (const f of [F.south, F.east, F.west]) adecal(c.K('open'), fp(f, f.len / 2, yb + 0.68, 0), f.n, 'ib.belfry');
    pitched(c, { form: 'pyramid', pitch: 1.0, over: 0.16, tile: { mat: 'canal', tint: WHITE }, under: TIMBER, rect: { x0, x1, z0, z1, H: top }, ridgeCap: false });
    const apex = top + ((x1 - x0) / 2 + 0.16) * 1.0 - 0.16;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const I = c.K('iron');
    box(I, [cx - 0.04, apex - 0.1, cz - 0.04], [cx + 0.04, apex + 0.75, cz + 0.04]);
    if (c.b.kind === 'temple') box(I, [cx - 0.22, apex + 0.42, cz - 0.04], [cx + 0.22, apex + 0.5, cz + 0.04]);
    else cylinder(c.K('iron'), c.K('iron'), cx, cz, apex + 0.75, apex + 0.85, 0.09, 6);
    c.roofTop = Math.max(c.roofTop, apex + 0.85);
  },
  crenellated: (c) => whole(c) ? undefined : crenellate(c, c.b.wall === 'stone' ? c.wall : ASHLAR, 'square'),
  chimney: (c) => {
    if (whole(c)) return;
    const s = chimneyStack(c, c.ch.ornament ? 0.22 : 0.78, WHITEWASH, ASHLAR, 0.5, 0.42, 1.05);
    const f = rectFaces(s.x - 0.25, s.z - 0.21, s.x + 0.25, s.z + 0.21).south;
    for (const t of [0.15, 0.35]) adecal(c.K('open'), fp(f, t, s.top - 0.4, 0), f.n, 'ar.slit');
  },
  sign: (c) => hangingSign(c, SIGN_ICON[c.b.kind] ?? 'shop'),
};

// ---------------- kinds ----------------
function arms(c: BCtx): void {
  if (sea(c)) return overseasArms(c);
  const f = c.front;
  const y = c.floors > 1 ? c.base + c.fh * (c.floors - 0.45) : c.base + c.fh - 0.25;
  const t = c.cols.length % 2 === 1 && c.cols.length > 1 ? (c.cols[Math.floor(c.cols.length / 2)] + c.cols[Math.floor(c.cols.length / 2) - 1]) / 2 : f.len / 2;
  fbox(surf(c, ASHLAR), f, t - 0.7, t + 0.7, y - 0.85, y + 0.85, 0, 0.05);
  wallDecal(c, f, t, y, 'ib.arms', 0.05, true);
}

const kinds: StyleParts['kinds'] = {
  house: (c) => {
    if (sea(c)) return;
    if (c.ch.accent === 2 && c.floors > 1 && c.doorF === c.front) wallDecal(c, c.front, c.doorT, c.base + 2.55, 'ib.tilePanel', 0);
  },
  warehouse: (c) => {
    const f = c.front;
    const t = f.len / 2;
    const y = c.H - 0.35;
    const T = c.K('timber');
    fbox(T, f, t - 0.09, t + 0.09, y - 0.09, y + 0.09, 0, 0.95);
    fbox(T, f, t - 0.07, t + 0.07, y - 0.3, y - 0.09, 0.7, 0.86);
    fbox(c.K('iron'), f, t - 0.015, t + 0.015, c.base + 2.4, y - 0.3, 0.77, 0.8);
    crates(c, f, [0.5, f.len - 0.5], 2);
  },
  market: (c) => {
    const f = c.front;
    if (c.arcade > 0) {
      for (const [i, t] of c.arcadeCols.entries()) {
        const p = fp(f, t + 0.45, c.base, -c.arcade * 0.5);
        if (i % 2) cylinder(c.K('barrelSide'), c.K('barrelLid'), p[0], p[2], c.base, c.base + 0.75, BARREL_R, 12, 'decal', 0.75);
        else box(c.K('crate'), [p[0] - 0.28, c.base, p[2] - 0.28], [p[0] + 0.28, c.base + 0.56, p[2] + 0.28], { uv: 'decal' });
      }
    } else awning(c, f, 0.3, f.len - 0.3, c.ch.accent % 2 ? 'awningBlue' : 'awningRed');
    if (!c.feats.has('sign')) hangingSign(c, 'market');
  },
  tavern: (c) => {
    const f = c.doorF === c.F.north ? c.front : c.doorF;
    const t = f === c.doorF ? c.doorT : f.len / 2;
    barrels(c, f, [t - 1.05, t + 1.05].filter((v) => v > 0.35 && v < f.len - 0.35));
    // the tavern bush: a bundle of greenery hung from an iron rod (the old wine-shop sign)
    const sf = c.front;
    const tb = Math.min(sf.len - 0.45, t + 1.0);
    const y = Math.min(c.base + c.fh - 0.1, c.H - 0.4);
    fbox(c.K('iron'), sf, tb - 0.02, tb + 0.02, y - 0.02, y + 0.02, 0, 0.55);
    fbox(c.K('grass', [0.9, 1.05, 0.8]), sf, tb - 0.17, tb + 0.17, y - 0.42, y - 0.04, 0.28, 0.58, { skip: { bottom: false } });
  },
  shipyard: (c) => {
    timberStack(c, c.F.east, c.F.east.len / 2);
  },
  harbor: (c) => {
    arms(c);
    if (c.ridge) flagpole(c, (c.ridge.alongX ? (c.ridge.a0 + c.ridge.a1) / 2 : c.ridge.cm), c.ridge.alongX ? c.ridge.cm : (c.ridge.a0 + c.ridge.a1) / 2, c.ridge.y - 0.1, 2.2, 'flag.ib');
    else flagpole(c, c.x0 + 0.6, c.z1 - 0.6, c.parapetTop, 2.4, 'flag.ib');
  },
  inn: (c) => {
    // planters on the upper sills
    const f = c.front;
    if (c.floors < 2 || (sea(c) && c.feats.has('balcony'))) return;
    for (const t of c.cols) {
      const y = c.base + c.fh + 0.7;
      fbox(c.K('adobe', [1.15, 0.62, 0.48]), f, t - 0.32, t + 0.32, y - 0.2, y, 0, 0.22);
      fbox(c.K('grass'), f, t - 0.3, t + 0.3, y, y + 0.12, 0.02, 0.2);
    }
  },
  bank: (c) => arms(c),
  shop: (c) => {
    const f = c.front;
    if (c.arcade === 0) awning(c, f, 0.25, f.len - 0.25, ['awningRed', 'awningGreen', 'awningBlue', 'awningRed'][c.ch.accent] as MatKey);
  },
  guild: (c) => {
    arms(c);
    const f = c.front;
    if (c.floors < 2 || sea(c)) return;
    for (const t of [0.45, f.len - 0.45]) {
      const y = c.base + c.fh + 1.0;
      fbox(c.K('iron'), f, t - 0.3, t + 0.3, y + 0.8, y + 0.85, 0, 0.12);
      wallDecal(c, f, t, y, 'banner', 0.1, true);
    }
  },
  palace: (c) => arms(c),
  temple: (c) => {
    if (whole(c)) return;
    const f = c.front;
    const { h } = asz('ib.portal');
    const yo = Math.min(c.H + (c.ridge && !c.ridge.alongX ? (c.x1 - c.x0) * 0.2 : 0) - 0.4, c.base + h + 1.6);
    fbox(surf(c, ASHLAR), f, f.len / 2 - 0.75, f.len / 2 + 0.75, yo - 0.75, yo + 0.75, 0, 0.04);
    adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f, f.len / 2, yo, 0.04), f.n, 'ib.oculus');
    // façade buttresses
    const S = surf(c, ASHLAR);
    for (const t of [0.2, f.len - 0.2]) {
      fbox(S, f, t - 0.2, t + 0.2, c.base - 0.3, c.H - 0.6, 0, 0.35);
      fbox(S, f, t - 0.2, t + 0.2, c.H - 0.6, c.H - 0.4, 0, 0.18);
    }
    // cross on the front gable / roof top
    const I = c.K('iron');
    const cx = (c.x0 + c.x1) / 2;
    const gableFront = c.ridge && !c.ridge.alongX && c.b.roof === 'gable';
    const y = gableFront ? (c.ridge as { y: number }).y : c.roofTop;
    const z = gableFront ? c.z1 + 0.1 : (c.z0 + c.z1) / 2;
    box(S, [cx - 0.12, y - 0.05, z - 0.12], [cx + 0.12, y + 0.2, z + 0.12]);
    box(I, [cx - 0.04, y + 0.2, z - 0.04], [cx + 0.04, y + 1.0, z + 0.04]);
    box(I, [cx - 0.25, y + 0.68, z - 0.04], [cx + 0.25, y + 0.76, z + 0.04]);
    c.roofTop = Math.max(c.roofTop, y + 1);
  },
  landmark: (c) => {
    if (whole(c)) return;
    // corner bartizans with conical caps
    const y0 = c.parapetTop;
    for (const [x, z] of [[c.x0, c.z1], [c.x1, c.z1], [c.x0, c.z0], [c.x1, c.z0]] as const) {
      const W = surf(c, c.trim.mat === 'ashlar' ? ASHLAR : c.wall);
      cylinder(W, W, x, z, y0 - 1.0, y0 - 0.6, 0.22, 8);
      cylinder(W, W, x, z, y0 - 0.6, y0 + 0.7, 0.42, 8);
      adecal(c.K('open'), [x, y0, z + 0.42], [0, 0, 1], 'ar.slit');
      dome(surf(c, tile(c)), x, z, y0 + 0.7, 0.5, 1, 8, 3);
    }
    c.roofTop = Math.max(c.roofTop, y0 + 1.5);
  },
};

// ---------------- props ----------------
function lantern(P: PortCtx, cx: number, cz: number, h: number): void {
  box(P.K('iron'), [cx - 0.17, h, cz - 0.17], [cx + 0.17, h + 0.22, cz + 0.17]);
  box(P.K('iron'), [cx - 0.06, h + 0.22, cz - 0.06], [cx + 0.06, h + 2.12, cz + 0.06]);
  box(P.K('lanternIron'), [cx - 0.2, h + 2.08, cz - 0.2], [cx + 0.2, h + 2.17, cz + 0.2]);
  const gl = 0.25;
  box(P.K('lanternGlass'), [cx - gl, h + 2.17, cz - gl], [cx + gl, h + 2.67, cz + gl], { uv: 'decal', skip: { top: true } });
  box(P.K('lanternIron'), [cx - 0.3, h + 2.67, cz - 0.3], [cx + 0.3, h + 2.76, cz + 0.3]);
  box(P.K('lanternIron'), [cx - 0.12, h + 2.76, cz - 0.12], [cx + 0.12, h + 2.9, cz + 0.12]);
  P.lanterns.push(new THREE.Vector3(cx, h + 2.42, cz));
}

function fountain(P: PortCtx, cx: number, cz: number, h: number): void {
  const S = P.K('ashlar');
  ring(S, cx, cz, h - 0.1, h + 0.42, 0.47, 8, false, Math.PI / 8);
  ring(S, cx, cz, h + 0.1, h + 0.42, 0.37, 8, true, Math.PI / 8);
  for (let i = 0; i < 8; i++) {
    const a0 = Math.PI / 8 + (i / 8) * Math.PI * 2;
    const a1 = Math.PI / 8 + ((i + 1) / 8) * Math.PI * 2;
    S.quad([cx + Math.cos(a0) * 0.37, h + 0.42, cz + Math.sin(a0) * 0.37], [cx + Math.cos(a1) * 0.37, h + 0.42, cz + Math.sin(a1) * 0.37], [cx + Math.cos(a1) * 0.47, h + 0.42, cz + Math.sin(a1) * 0.47], [cx + Math.cos(a0) * 0.47, h + 0.42, cz + Math.sin(a0) * 0.47], [[0, 0], [0.4, 0], [0.4, 0.1], [0, 0.1]], [0, 1, 0]);
  }
  fountainWater(P, cx, cz, h + 0.3, 0.38, 8, Math.PI / 8);
  cylinder(S, S, cx, cz, h + 0.3, h + 1.15, 0.09, 8);
  cylinder(S, S, cx, cz, h + 1.15, h + 1.25, 0.22, 8);
  cylinder(S, S, cx, cz, h + 1.25, h + 1.45, 0.06, 6);
  dome(S, cx, cz, h + 1.45, 0.1, 0.6, 6, 2);
}

function well(P: PortCtx, cx: number, cz: number, h: number): void {
  const S = P.K('ashlar');
  ring(S, cx, cz, h - 0.1, h + 0.7, 0.4, 10);
  ring(S, cx, cz, h, h + 0.7, 0.3, 10, true);
  for (let i = 0; i < 10; i++) {
    const a0 = (i / 10) * Math.PI * 2;
    const a1 = ((i + 1) / 10) * Math.PI * 2;
    S.quad([cx + Math.cos(a0) * 0.3, h + 0.7, cz + Math.sin(a0) * 0.3], [cx + Math.cos(a1) * 0.3, h + 0.7, cz + Math.sin(a1) * 0.3], [cx + Math.cos(a1) * 0.4, h + 0.7, cz + Math.sin(a1) * 0.4], [cx + Math.cos(a0) * 0.4, h + 0.7, cz + Math.sin(a0) * 0.4], [[0, 0], [0.3, 0], [0.3, 0.1], [0, 0.1]], [0, 1, 0]);
  }
  disc(P.K('pool'), cx, cz, h + 0.35, 0.3, 10);
  const I = P.K('iron');
  for (const s of [-1, 1]) box(I, [cx + s * 0.36 - 0.03, h + 0.7, cz - 0.03], [cx + s * 0.36 + 0.03, h + 1.75, cz + 0.03]);
  box(I, [cx - 0.39, h + 1.72, cz - 0.03], [cx + 0.39, h + 1.78, cz + 0.03]);
  cylinder(P.K('timber'), P.K('timber'), cx, cz, h + 1.52, h + 1.68, 0.1, 6);
  box(I, [cx - 0.01, h + 1.05, cz - 0.01], [cx + 0.01, h + 1.52, cz + 0.01]);
  cylinder(P.K('timber'), P.K('timber'), cx, cz, h + 0.85, h + 1.05, 0.1, 6);
}

// ---------------- towers ----------------
/**
 * Tower-proportioned building (common.ts towerPlan): a plain shaft with slits and string courses,
 * crowned by a belfry + steep spire with pinnacles (belltower) or a corbelled battlemented parapet
 * with conical-capped bartizans (crenellated). The designer's roof choice is ignored here.
 */
function tower(c: BCtx, t: TowerPlan): void {
  const shaft: Surface = c.b.wall === 'stone' || c.b.wall === 'brick' ? c.wall : ASHLAR;
  c.wall = shaft;
  walls(c, c.H);
  plinth(c, 0.45, ASHLAR);
  for (let k = 2; k < c.floors; k += 2) band(c, c.base + k * c.fh - 0.06, 0.14, 0.06, ASHLAR);
  doorAt(c, c.doorF, c.doorT, { id: 'ib.door', frame: ASHLAR, step: ASHLAR, tint: WOOD, pad: 0.06 });
  const belfry = t.crown === 'belfry';
  shaftSlits(c, belfry ? c.floors - 1 : c.floors);
  const square = t.x0 === c.x0 && t.x1 === c.x1 && t.z0 === c.z0 && t.z1 === c.z1;
  if (!belfry) {
    battlements(c, shaft, 'square', { mat: 'canal', tint: WHITE }, false);
    return;
  }
  // belfry stage on the crown square: string course, large openings with bells, cornice
  const yb = c.H - c.fh;
  band(c, yb - 0.08, 0.16, 0.08, ASHLAR);
  const F = rectFaces(t.x0, t.z0, t.x1, t.z1);
  for (const f of Object.values(F)) {
    // faces inside an elongated block stay closed
    const p = fp(f, f.len / 2, 0, 0.05);
    if (p[0] > c.x0 + 0.01 && p[0] < c.x1 - 0.01 && p[2] > c.z0 + 0.01 && p[2] < c.z1 - 0.01) continue;
    const n = Math.max(1, Math.round(f.len / 1.1));
    for (let i = 0; i < n; i++) adecal(c.K('open'), fp(f, ((i + 0.5) * f.len) / n, yb + c.fh * 0.5, 0), f.n, 'ib.belfry');
  }
  if (!square) flatRoof(c, { mat: 'pavers', tint: WHITE }, shaft, ASHLAR, 0.45);
  box(surf(c, ASHLAR), [t.x0 - 0.14, c.H - 0.2, t.z0 - 0.14], [t.x1 + 0.14, c.H + (square ? 0 : 0.52), t.z1 + 0.14], { skip: { bottom: false } });
  spire(c, t, c.H + (square ? 0 : 0.52), tile(c).mat === 'screed' ? { mat: 'canal', tint: WHITE } : tile(c), ASHLAR, c.b.kind === 'temple' || c.b.kind === 'landmark' ? 'cross' : 'ball');
}

const parts: StyleParts = {
  surfaces(b: Building, ch) {
    switch (iberianOverseas(b)) {
      case 'lima':
        return { wall: { mat: 'limewash', tint: LIMA[ch.tint] }, trim: ch.tint === 3 ? { mat: 'limewash', tint: [0.98, 0.86, 0.62] } : LIME };
      case 'carib':
        return { wall: { mat: 'limewash', tint: CARIB[ch.tint] }, trim: CORAL };
      case 'rio':
        return { wall: { mat: 'limewash', tint: WHITE_TINT[ch.tint] }, trim: GNEISS };
      case 'recife':
        return { wall: { mat: 'limewash', tint: RECIFE[ch.tint] }, trim: SANDSTONE };
      case 'fort':
        return { wall: b.wall === 'stone' || b.wall === 'brick' ? { mat: 'ashlar', tint: [0.98, 0.9, 0.78] } : { mat: 'limewash', tint: b.wall === 'whitewash' ? [0.98, 0.97, 0.93] : [1.02, 0.9, 0.68] }, trim: { mat: 'salt', tint: [0.82, 0.72, 0.56] } };
    }
    switch (b.wall) {
      case 'plaster':
        return { wall: { mat: 'limewash', tint: WASH_TINT[ch.tint] }, trim: ASHLAR };
      case 'whitewash':
        return { wall: { mat: 'limewash', tint: WHITE_TINT[ch.tint] }, trim: { mat: 'limewash', tint: PAINT[ch.accent] } };
      case 'stone':
        return { wall: { mat: 'ashlar', tint: STONE_TINT[ch.tint] }, trim: { mat: 'ashlar', tint: mul(STONE_TINT[ch.tint], 1.06) } };
      case 'brick':
        return { wall: { mat: 'brick', tint: WHITE }, trim: ch.accent % 2 ? ASHLAR : { mat: 'limewash', tint: WHITE } };
      case 'adobe':
        return { wall: { mat: 'adobe', tint: [1.05, 1.0, 0.95] }, trim: { mat: 'limewash', tint: WHITE_TINT[ch.tint] } };
      case 'timber':
        return { wall: { mat: 'limewash', tint: WHITE_TINT[ch.tint] }, trim: TIMBER };
    }
  },
  kindFeatures: { market: ['arcade'], tavern: ['sign'], inn: ['sign'], shop: ['sign'], bank: ['sign'], guild: ['sign'], palace: ['arcade', 'balcony'], landmark: ['crenellated'] },
  prepare: iberianPrepare,
  shell,
  openings,
  roof,
  features,
  kinds,
  tower,
};

export const iberian: StyleKit = {
  id: 'iberian',
  parts,
  lantern,
  cityWall: (P, x, z, h) => curtainWall(P, x, z, h, { mat: 'ashlar', tint: [0.93, 0.92, 0.9] }, 'square'),
  tower: (P, x, z, h) => wallTower(P, x, z, h, { mat: 'ashlar', tint: [0.93, 0.92, 0.9] }, 'square'),
  fountain,
  well,
  jars: (P, cx, cz, h, seed) => jars(P, cx, cz, h, seed),
  balustrade: (P, x, z, h) => balustrade(P, x, z, h, { stone: { mat: 'ashlar', tint: [1.02, 1.0, 0.96] }, infill: 'balusters' }),
  gate: (P, x, z, h) =>
    gateArch(P, x, z, h, {
      mat: { mat: 'ashlar', tint: [0.93, 0.92, 0.9] },
      trim: { mat: 'ashlar', tint: [1.06, 1.04, 1.0] },
      profile: 'round',
      height: 4.2,
      merlon: 'square',
      dress: (P2, f, tc, _hw, crown, h2, back) => {
        if (back) return;
        // carved arms in a framed panel over the arch
        const y = Math.min(crown + 0.75, h2 + 4.2 - 0.75);
        fbox(P2.K('ashlar', [1.06, 1.04, 1.0]), f, tc - 0.62, tc + 0.62, y - 0.8, y + 0.8, 0, 0.05);
        adecal(P2.K('ornament'), fp(f, tc, y, 0.05), f.n, 'ib.arms');
      },
    }),
  shipFlavor: 'iberian',
  flag: 'flag.ib',
  treeSprite: (v) => treeOf(['broadleaf', 'poplar', 'olive', 'cypress', 'pine', 'palm'], v),
  country: 'grass',
  wildTrees: ['olive', 'olive', 'pine', 'cypress', 'broadleaf', 'olive'],
};
