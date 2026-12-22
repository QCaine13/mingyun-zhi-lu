// Ottoman style — Constantinople about 1700.
// Timber houses on stone ground floors: boarded upper storeys pushed out over the street on raking
// struts, painted ochre red, ochre yellow or grey blue, rows of tall latticed windows, low tiled
// roofs with very wide eaves. Mosques of pale grey stone under lead: a great dome, half domes and
// small domes stepping down to an arcaded portico, pencil minarets. Hans and covered markets of
// stone laid with courses of red brick, roofed with rows of little domes. Low palace pavilions.
//
// Drawn from general knowledge of the city's buildings, with proportions made to fit the grid; no
// single building is measured or copied.
import { type Geo, type Tint, type V3, box, cylinder } from '../../kit';
import type { Building, BuildingKind } from '../../layout';
import { OT, type OtBuilding, type OtRole, PORTICO_BAY, bayCount, otPrepare, ottomanShape, porticoDepth } from '../../ottomanShape';
import type { Mass } from '../../shapes';
import { WHITE, adecal, arcadeFront, asz, barrels, battlements, bays, crates, crenellate, doorAt, flagpole, flatRoof, mul, pitched, plinth, shaftSlits, shipyardShed, signFace, surf, timberStack, walls, windowAt } from '../common';
import { type Face, dome, facesOf, fbox, fp, fquad, ring } from '../geom';
import { drawMasses } from '../massDraw';
import { SIGN_SWAY } from '../motion';
import { balustrade, curtainWall, fountainWater, gateArch, jars, wallLinks, wallTower } from '../props';
import type { BCtx, Part, PortCtx, StyleKit, StyleParts, Surface, TowerPlan } from '../types';
import { treeOf } from '../types';
import { arabian } from './arabian';
import { iberian } from './iberian';

// ---------------- palette ----------------
const ASHLAR: Surface = { mat: 'ashlar', tint: [1.0, 1.02, 1.02] };
const RUBBLE: Surface = { mat: 'ashlar', tint: [0.86, 0.84, 0.78] };
/** dressed marble in pieces too small to show joints */
const MARBLE: Surface = { mat: 'limewash', tint: [0.9, 0.9, 0.88] };
const BRICK: Surface = { mat: 'enBrick', tint: [1.1, 0.9, 0.84] };
const LEAD: Surface = { mat: 'screed', tint: [0.42, 0.5, 0.57] };
const CLAY: Surface = { mat: 'terracotta', tint: [0.86, 0.9, 0.9] };
const SLATE: Surface = { mat: 'slate', tint: [1.3, 1.2, 1.1] };
const GILT: Surface = { mat: 'limewash', tint: [1.12, 0.78, 0.22] };
const CREAM: Surface = { mat: 'wood', tint: [1.2, 1.1, 0.92] };
const WALNUT: Surface = { mat: 'wood', tint: [0.3, 0.19, 0.12] };
const RAW: Surface = { mat: 'wood', tint: [0.72, 0.52, 0.35] };
/** lapped boards; the texture is dark brown, so the tints are large: ochre red, ochre yellow, grey blue, weathered */
const BOARDS: Tint[] = [[2.2, 1.0, 0.9], [3.6, 4.8, 2.3], [1.35, 4.4, 9.5], [2.0, 3.7, 4.6]];
/** the same colours on smooth plaster */
const COLOURS: Tint[] = [[0.78, 0.33, 0.24], [0.98, 0.72, 0.38], [0.56, 0.68, 0.78], [0.94, 0.86, 0.74]];
const DOORS: Tint[] = [[0.75, 0.42, 0.26], [0.36, 0.55, 0.42], [0.5, 0.33, 0.22], [0.36, 0.48, 0.62]];

const tile = (c: BCtx): Surface => (c.b.roofTile === 'terracotta' ? CLAY : c.b.roofTile === 'slate' ? SLATE : LEAD);
const form = (c: BCtx) => (c.b as OtBuilding).form;
const light = (c: BCtx) => ['timber', 'plaster', 'whitewash', 'adobe'].includes(c.b.wall);
const PUBLIC: readonly BuildingKind[] = ['temple', 'landmark', 'bank', 'guild', 'inn', 'market', 'palace'];
/** hans, markets, forts and towers have red courses in their stonework */
const COURSED: readonly BuildingKind[] = ['bank', 'guild', 'inn', 'market', 'landmark', 'warehouse', 'harbor'];

// ---------------- front planes ----------------
/** how far the upper storeys stand out over the street, and the span of a middle bay that goes further */
const jetty = (c: BCtx): number => (light(c) && !PUBLIC.includes(c.b.kind) && c.b.kind !== 'shipyard' && c.floors > 1 && c.arcade === 0 && !c.feats.has('crenellated') && !form(c) ? 0.28 : 0);
const WIN = 0.98;
function oriel(c: BCtx): [number, number] | null {
  if (!jetty(c) || !c.ch.rhythm || c.b.roof === 'flat') return null;
  const n = bays(c.front.len, WIN, 0.22).length, step = (c.front.len - 0.44) / n;
  if (n < 3) return null;
  const m = n < 5 ? (n % 2 ? 1 : 2) : n % 2 ? 3 : 2;
  return [c.front.len / 2 - (m * step) / 2, c.front.len / 2 + (m * step) / 2];
}
const ORIEL = 0.22;
const planeAt = (c: BCtx, t: number): number => { const o = oriel(c); return jetty(c) + (o && t > o[0] && t < o[1] ? ORIEL : 0); };
/** top of a wall standing d in front of the footprint, tucked under the sloping eave */
const under = (c: BCtx, d: number): number => {
  if (c.b.roof === 'flat') return c.H;
  const falls = c.b.roof === 'gable' ? c.b.ridge === 'x' : true;
  return c.H - (falls ? d * (c.b.roof === 'shed' ? OT.shed.pitch : OT.pitch) : 0) - 0.13;
};

/** raking strut from the wall up to the edge of a storey standing j out */
function strut(g: Geo, f: Face, t: number, y: number, j: number, drop: number): void {
  const P = (s: number, d: number, yy: number): V3 => fp(f, t + s * 0.055, yy, d);
  const uv = [[0, 0], [0.5, 0], [0.5, 0.12], [0, 0.12]] as const;
  for (const s of [-1, 1]) g.quad(P(s, 0, y - drop), P(s, j, y - 0.12), P(s, j, y), P(s, 0, y - drop + 0.2), uv, [f.u[0] * s, 0, f.u[2] * s], [0.7, 0.8, 0.8, 0.7]);
  g.quad(P(-1, 0, y - drop), P(1, 0, y - drop), P(1, j, y - 0.12), P(-1, j, y - 0.12), uv, [f.n[0] * drop, -j, f.n[2] * drop], [0.7, 0.7, 0.9, 0.9]);
}

// ---------------- shell ----------------
/** storeys of the front that lie behind an arcade */
const galleries = (c: BCtx) => (c.arcade > 0 ? (c.b.kind === 'inn' && c.floors > 1 ? 2 : 1) : 0);

function pointedArcade(c: BCtx, bay: number, stone: Surface, arch: Surface): void {
  const n = bayCount(c.front.len, bay, c.doorF === c.front), bw = c.front.len / n, hw = (bw - Math.max(0.28, bw * 0.2)) / 2;
  const spring = Math.min(1.75, c.fh - hw * 1.4143 - 0.16);
  arcadeFront(c, spring > 1.05 ? { profile: 'pointed', pier: stone, arch, bay, depth: c.arcade, spring } : { profile: 'segment', pier: stone, arch, bay, depth: c.arcade, spring: c.fh - hw * 0.35 - 0.3 });
}

/** courses of brick (or stone) let into the visible walls */
function courses(c: BCtx, s: Surface, y0: number, y1: number, step: number, h: number): void {
  const g = surf(c, s), open = c.base + galleries(c) * c.fh;
  for (const f of [c.F.south, c.F.east, c.F.west]) for (let y = y0; y < y1 - h; y += step) if (f !== c.front || y > open) fbox(g, f, 0, f.len, y, y + h, 0, 0.014);
}

const shell: Part = (c) => {
  if (c.b.kind === 'shipyard') {
    shipyardShed(c, { mat: 'clapboard', tint: [1.0, 1.0, 1.0] }, RAW);
    return;
  }
  const D = c.z1 - c.z0, F = form(c);
  if (F === 'mosque' && porticoDepth(c.b) > 0) c.arcade = porticoDepth(c.b) * 0.82;
  else if (c.feats.has('arcade') && c.b.kind !== 'landmark') c.arcade = Math.min(1, D >= 2 ? 1 : 0.6);
  const two = galleries(c) === 2;
  if (two) galleryWalls(c);
  else walls(c, c.H, light(c) && c.floors > 1 ? RUBBLE : undefined);
  plinth(c, light(c) && c.floors === 1 ? 0.6 : 0.3, light(c) ? RUBBLE : ASHLAR);

  if (c.b.wall === 'brick') courses(c, ASHLAR, c.base + 0.55, c.H - 0.2, 0.62, 0.2);
  else if (c.b.wall === 'stone' && COURSED.includes(c.b.kind)) courses(c, BRICK, c.base + 0.6, c.H - 0.2, 0.75, 0.17);

  const T = surf(c, light(c) ? CREAM : MARBLE), j = jetty(c);
  if (j > 0) upperStoreys(c, j);
  else if (light(c)) for (const f of [c.F.south, c.F.east, c.F.west]) {
    const y0 = c.floors > 1 ? c.base + Math.max(1, f === c.front ? galleries(c) : 1) * c.fh : c.base + 0.6;
    if (y0 < c.H - 0.3) for (const t of [0.06, f.len - 0.06]) fbox(T, f, t - 0.06, t + 0.06, y0, c.H - 0.14, 0, 0.03);
    for (let k = 1; k < c.floors; k++) fbox(T, f, 0, f.len, c.base + k * c.fh - 0.08, c.base + k * c.fh + 0.06, 0, 0.05);
  } else for (let k = 1; k < c.floors; k++) for (const f of [c.F.south, c.F.east, c.F.west]) fbox(T, f, 0, f.len, c.base + k * c.fh - 0.08, c.base + k * c.fh + 0.05, 0, 0.05);
  // stone buildings end in a moulded cornice (saw-tooth brick on the hans)
  if (!light(c) && c.b.roof === 'flat' && !c.feats.has('crenellated')) for (const f of [c.F.south, c.F.east, c.F.west]) {
    fbox(T, f, -0.06, f.len + 0.06, c.H - 0.2, c.H - 0.1, 0, 0.1);
    if (COURSED.includes(c.b.kind)) for (let t = 0.1; t < f.len; t += 0.24) fbox(surf(c, BRICK), f, t - 0.06, t + 0.06, c.H - 0.32, c.H - 0.2, 0, 0.08);
  }
  if (c.arcade > 0) {
    const pier = c.b.kind === 'palace' || F === 'mosque' ? MARBLE : ASHLAR, bay = F === 'mosque' ? PORTICO_BAY : c.b.kind === 'palace' ? 1.6 : 1.8;
    pointedArcade(c, bay, pier, pier);
    if (two) {
      const y = c.base + c.fh, up: BCtx = { ...c, base: y, arcadeCols: [] };
      pointedArcade(up, bay, pier, pier);
      fbox(surf(c, MARBLE), c.front, 0, c.front.len, y - 0.32, y + 0.06, -0.12, 0.08);
      fbox(surf(c, MARBLE), c.front, 0, c.front.len, y + 0.06, y + 0.5, -0.14, -0.04);
      fbox(surf(c, MARBLE), c.front, 0, c.front.len, y + 0.5, y + 0.58, -0.18, 0.0);
    }
  }
};

/** walls of a han whose two lower storeys open in galleries on the front */
function galleryWalls(c: BCtx): void {
  const W = surf(c, c.wall), y1 = c.base + c.fh, y2 = c.base + 2 * c.fh, r = c.arcade, f = c.front;
  for (const g of [c.F.north, c.F.east, c.F.west]) {
    fquad(W, g, 0, g.len, c.base - 0.3, c.base + 0.9, 0, c.base, 0.6, 0.92);
    fquad(W, g, 0, g.len, c.base + 0.9, c.H, 0, c.base, 0.92, 1);
  }
  fquad(W, f, 0, f.len, c.base - 0.3, y2, -r, c.base, 0.5, 0.8);
  if (c.H > y2) fquad(W, f, 0, f.len, y2, c.H, 0, c.base, 0.95, 1);
  for (const y of [y1, y2]) W.quadW(fp(f, 0, y - 0.01, -r), fp(f, f.len, y - 0.01, -r), fp(f, f.len, y - 0.01, 0), fp(f, 0, y - 0.01, 0), f.u, f.n, 0, 0, [0, -1, 0], [0.5, 0.5, 0.6, 0.6]);
  surf(c, ASHLAR).quadW(fp(f, 0, y1 + 0.02, 0), fp(f, f.len, y1 + 0.02, 0), fp(f, f.len, y1 + 0.02, -r), fp(f, 0, y1 + 0.02, -r), f.u, f.n, 0, 0, [0, 1, 0], [0.9, 0.9, 0.6, 0.6]);
}

/** Boarded or plastered storeys standing out over the street on struts, with a deeper middle bay on some. */
function upperStoreys(c: BCtx, j: number): void {
  const f = c.front, W = surf(c, c.wall), T = surf(c, CREAM), S = surf(c, c.b.wall === 'whitewash' ? WALNUT : RAW), y0 = c.base + c.fh, o = oriel(c);
  const block = (t0: number, t1: number, d0: number, d1: number) => {
    const y1 = under(c, d1);
    fbox(W, f, t0, t1, y0, y1, d0, d1, { v0: c.base });
    for (const t of [t0 + 0.055, t1 - 0.055]) fbox(T, f, t - 0.055, t + 0.055, y0, y1, d0, d1 + 0.03);
    for (let k = 1; k < c.floors; k++) fbox(T, f, t0, t1, c.base + k * c.fh - 0.07, c.base + k * c.fh + 0.07, d0, d1 + 0.05, { skip: { bottom: false } });
    fbox(T, f, t0, t1, y1 - 0.12, y1, d0, d1 + 0.03);
  };
  block(0, f.len, 0, j);
  if (o) block(o[0], o[1], j, j + ORIEL);
  const shop = c.b.kind === 'shop' || c.b.kind === 'tavern', n = Math.max(2, Math.round(f.len / 1.15) + 1);
  for (let i = 0; i < n; i++) { const t = 0.1 + (i * (f.len - 0.2)) / (n - 1); strut(S, f, t, y0 - 0.07, planeAt(c, t), shop ? 0.42 : 0.7); }
  if (c.b.roof === 'flat') fbox(surf(c, LEAD), f, -0.03, f.len + 0.03, c.H - 0.02, c.H + 0.05, 0, j + 0.05);
  // the side walls keep to the footprint: corner boards and floor bands only
  for (const g of [c.F.east, c.F.west]) {
    for (const t of [0.055, g.len - 0.055]) fbox(T, g, t - 0.055, t + 0.055, y0, c.H - 0.14, 0, 0.03);
    for (let k = 1; k < c.floors; k++) fbox(T, g, 0, g.len, c.base + k * c.fh - 0.07, c.base + k * c.fh + 0.07, 0, 0.05);
  }
}

// ---------------- openings ----------------
const TRADES = ['carpet', 'silk', 'spice', 'metal'] as const;

/** ground floor of a shop: open bays, the lower shutter let down for a counter, the upper one propped up */
function stalls(c: BCtx, runs: [number, number][], id: (i: number) => string, d: number): void {
  const f = c.front, lit = c.b.litWindows, cafe = c.b.kind === 'tavern';
  let k = 0;
  for (const [a, b] of runs) {
    const w = asz(id(0)).w, h = asz(id(0)).h, n = Math.floor((b - a) / (w + 0.1));
    for (let i = 0; i < n; i++, k++) {
      const t = a + ((i + 0.5) * (b - a)) / n;
      fbox(surf(c, WALNUT), f, t - w / 2 - 0.06, t + w / 2 + 0.06, c.base, c.base + h + 0.08, d, d + 0.06);
      adecal(c.K(lit ? 'openLit' : 'open'), fp(f, t, c.base + h / 2 + 0.03, d + 0.06), f.n, id(k));
      const x = d + 0.06, wood = surf(c, RAW);
      if (cafe) {
        // the coffee house's low platform with a rug, and a tray on a stool
        fbox(wood, f, t - w / 2, t + w / 2, c.base, c.base + 0.26, x, x + 0.4);
        fbox(surf(c, { mat: 'limewash', tint: [[0.5, 0.12, 0.09], [0.13, 0.2, 0.34]][k % 2] as unknown as Tint }), f, t - w / 2 + 0.08, t + w / 2 - 0.08, c.base + 0.26, c.base + 0.3, x + 0.02, x + 0.37);
        const p = fp(f, t + 0.3, 0, x + 0.2);
        cylinder(surf(c, GILT), surf(c, GILT), p[0], p[2], c.base + 0.3, c.base + 0.42, 0.13, 8);
        continue;
      }
      fbox(wood, f, t - w / 2, t + w / 2, c.base + 0.58, c.base + 0.65, x, x + 0.36, { skip: { bottom: false } });
      for (const s of [-1, 1]) fbox(wood, f, t + s * (w / 2 - 0.1) - 0.04, t + s * (w / 2 - 0.1) + 0.04, c.base, c.base + 0.58, x + 0.26, x + 0.34);
      for (const [q, g, r] of [[-0.45, 0.16, 0.1], [-0.1, 0.12, 0.13], [0.36, 0.2, 0.09]] as const) {
        const p = fp(f, t + q, 0, x + 0.18), s: Surface = { mat: 'limewash', tint: [[0.62, 0.2, 0.12], [0.8, 0.52, 0.16], [0.24, 0.38, 0.5]][(k + Math.round(r * 100)) % 3] as unknown as Tint };
        cylinder(surf(c, s), surf(c, s), p[0], p[2], c.base + 0.65, c.base + 0.65 + g, r, 7);
      }
      // the raised leaf
      const y = c.base + h + 0.1, L = surf(c, { mat: 'shutter', tint: DOORS[c.ch.accent] }), P = (tt: number, dd: number, yy: number) => fp(f, tt, yy, dd);
      L.quadW(P(t - w / 2, x + 0.42, y - 0.12), P(t + w / 2, x + 0.42, y - 0.12), P(t + w / 2, x, y), P(t - w / 2, x, y), f.u, f.n, 0, 0, [f.n[0] * 0.3, 1, f.n[2] * 0.3]);
      fbox(surf(c, WALNUT), f, t - w / 2, t + w / 2, y - 0.17, y - 0.12, x + 0.38, x + 0.43);
    }
  }
}

const openings: Part = (c) => {
  const kind = c.b.kind, F = form(c), f0 = c.front;
  if (kind === 'shipyard') return;
  const lit = () => c.b.litWindows && c.r() < 0.72;
  const back = c.doorF === f0 ? -c.arcade : 0, sacred = kind === 'temple', stone = !light(c), g2 = galleries(c);
  const frame = stone || sacred ? MARBLE : CREAM;
  // door
  const grand = ((sacred && (stone || F === 'mosque')) || ((kind === 'market' || kind === 'inn' || kind === 'bank' || kind === 'guild' || kind === 'palace') && stone)) && c.fh >= 3.15;
  const id = grand ? 'ot.portal' : kind === 'warehouse' ? 'ot.load' : 'ot.door', dw = asz(id).w, dt = c.doorT;
  doorAt(c, c.doorF, dt, { id, frame: stone || sacred ? MARBLE : kind === 'warehouse' ? WALNUT : CREAM, step: MARBLE, tint: grand ? WHITE : mul(DOORS[sacred ? 2 : c.ch.accent], 1.3), d: back, pad: 0.09 });
  const clear = (f: Face, t: number, m: number) => f !== c.doorF || Math.abs(t - dt) > dw / 2 + m;

  // open shop fronts: shops and coffee houses on the street, a market behind its arcade
  const front = kind === 'shop' || kind === 'tavern' || (kind === 'market' && F !== undefined) || (kind === 'market' && c.arcade > 0);
  if (front) {
    const runs: [number, number][] = c.doorF === f0 ? [[0.06, dt - dw / 2 - 0.14], [dt + dw / 2 + 0.14, f0.len - 0.06]] : [[0.06, f0.len - 0.06]];
    stalls(c, runs, (i) => (kind === 'tavern' ? 'ot.cafe' : `ot.shop${kind === 'shop' ? c.ch.tint : (c.ch.tint + i) % 4}`), -c.arcade);
  }

  for (const f of [c.F.south, c.F.east, c.F.west]) {
    if (f !== f0) { // no windows in a party wall
      const p = fp(f, f.len / 2, 0, 0.5);
      if (c.P.buildingAt(Math.floor(p[0]), Math.floor(p[2]))) continue;
    }
    if (kind === 'landmark' || F === 'minaret') {
      for (let k = 0; k < c.floors; k++) for (const t of bays(f.len, 2, 0.4)) if (k > 0 && clear(f, t, 0.3)) adecal(c.K(lit() ? 'openLit' : 'open'), fp(f, t, c.base + k * c.fh + 1.2, 0.02), f.n, 'ar.slit');
      continue;
    }
    if (sacred) {
      const d = f === f0 ? -c.arcade : 0, h = c.H - c.base, cols = bays(f.len, 1.6, 0.45);
      if (f === f0) c.cols = cols;
      const mk = f === f0 && c.feats.has('belltower') ? 1.1 : 0;
      for (const t of cols) {
        if (mk && c.arcade === 0 && (c.x1 - c.x0 >= 9 ? t < mk + 0.3 || t > f.len - mk - 0.3 : c.ch.ornament ? t < mk + 0.3 : t > f.len - mk - 0.3)) continue;
        if (clear(f, t, 0.5)) windowAt(c, f, t, c.base + 1.25, { id: 'ot.grille', lit: lit(), d });
        if (h > 4 && c.arcade === 0) windowAt(c, f, t, c.base + Math.max(3.1, h * 0.68), { id: 'ot.stained', lit: lit(), frame: undefined, sill: MARBLE });
      }
      continue;
    }
    for (let k = 0; k < c.floors; k++) {
      if (k === 0 && f === f0 && front) continue;
      const yb = c.base + k * c.fh, upper = k > 0, d = f !== f0 ? 0 : k < g2 ? -c.arcade : 0;
      const dense = upper && !stone && kind !== 'warehouse';
      const cols = bays(f.len, dense ? (f === f0 ? WIN : 1.4) : kind === 'warehouse' ? 1.9 : 1.55, dense ? 0.22 : 0.35);
      if (f === f0 && upper) c.cols = cols;
      const box1 = f === f0 && k === 1 ? balconySpan(c) : null;
      for (const t of cols) {
        if (box1 && t > box1[0] - 0.45 && t < box1[1] + 0.45) continue;
        if (k === 0 && !clear(f, t, 0.5)) continue;
        if (kind === 'warehouse' && f === f0 && upper && Math.abs(t - f.len / 2) < 1.25) continue;
        const out = f === f0 && upper && jetty(c) > 0 ? planeAt(c, t) : d;
        if (k === 0 || kind === 'warehouse') windowAt(c, f, t, yb + 1.35, { id: 'ot.grille', lit: lit(), d: out });
        else if (stone && kind !== 'palace') {
          windowAt(c, f, t, yb + 1.15, { id: 'ot.grille', lit: lit(), d: out });
          // a pointed relieving arch of brick over the frame
          for (const [x, y, w] of [[-0.36, 0.62, 0.16], [0.36, 0.62, 0.16], [0, 0.74, 0.62]] as const) fbox(surf(c, BRICK), f, t + x - w / 2, t + x + w / 2, yb + 1.15 + y, yb + 1.15 + y + 0.12, out, out + 0.035);
        } else windowAt(c, f, t, yb + 1.15, { id: kind === 'palace' || (kind === 'harbor' && c.ch.ornament) || c.ch.accent === 3 ? 'ot.sash' : 'ot.lattice', lit: lit(), frame, pad: 0.05, d: out, sill: frame });
      }
    }
  }
};

// ---------------- roofs ----------------
const inside = (c: BCtx) => c.feats.has('crenellated');
const roof: StyleParts['roof'] = {
  gable: (c) => pitched(c, { form: 'gable', pitch: OT.pitch, over: inside(c) ? -0.24 : OT.over, tile: tile(c), under: CREAM }),
  hip: (c) => pitched(c, { form: 'hip', pitch: OT.pitch, over: inside(c) ? -0.24 : OT.over, tile: tile(c), under: CREAM }),
  shed: (c) => pitched(c, { form: 'shed', pitch: OT.shed.pitch, over: inside(c) ? -0.24 : OT.shed.over, tile: tile(c), under: CREAM }),
  flat: (c) => flatRoof(c, LEAD, light(c) && c.b.kind !== 'temple' ? CREAM : c.wall, LEAD, OT.flat.parapet, OT.flat.strip),
  dome: (c) => flatRoof(c, LEAD, c.wall, LEAD, OT.flat.parapet, OT.flat.strip), // not reached: otPrepare
};

// ---------------- pieces of ottomanShape.ts ----------------
const roles = (c: BCtx): Record<OtRole, Surface> => {
  const pale = c.b.kind === 'temple' || form(c) === 'minaret' ? (c.b.wall === 'whitewash' || c.b.wall === 'plaster' ? c.wall : ASHLAR) : ASHLAR;
  return { hall: light(c) && c.b.wall !== 'whitewash' && c.b.wall !== 'plaster' ? ASHLAR : c.wall, stone: pale, trim: MARBLE, lead: LEAD, shaft: MARBLE, drum: MARBLE, cone: LEAD, dome: LEAD, flue: c.b.kind === 'palace' || c.b.kind === 'inn' ? MARBLE : BRICK, wood: light(c) ? c.wall : { mat: 'clapboard', tint: BOARDS[c.ch.tint] }, round: RUBBLE };
};

/** gilt finial: a rod with two knobs, and the crescent where the building is a mosque */
function finial(c: BCtx, x: number, z: number, y: number, k: number, crescent: boolean): void {
  const g = surf(c, GILT);
  box(g, [x - 0.03 * k, y - 0.1, z - 0.03 * k], [x + 0.03 * k, y + 0.55 * k, z + 0.03 * k]);
  dome(g, x, z, y + 0.08 * k, 0.1 * k, 0, 6, 2);
  dome(g, x, z, y + 0.28 * k, 0.07 * k, 0, 6, 2);
  if (crescent) adecal(c.K('ornament'), [x, y + 0.55 * k + 0.27, z], [0, 0, 1], 'ot.crescent', false, 0);
  c.roofTop = Math.max(c.roofTop, y + 0.55 * k);
}

/** raised seams of a lead dome */
function seams(c: BCtx, m: Mass & { t: 'dome' }): void {
  const g = surf(c, { mat: 'screed', tint: mul(LEAD.tint, 0.72) }), K = m.rings;
  const P = (a: number, k: number, s: number): V3 => {
    const q = (k / K) * (Math.PI / 2), rad = (k === K ? 0 : m.r * Math.cos(q) * (1 - m.point * 0.18 * Math.sin(q) ** 3)) * Math.cos(Math.PI / m.segs) + 0.045;
    return [m.x + Math.cos(a) * rad - Math.sin(a) * s, m.y0 + m.r * Math.sin(q) * (1 + m.point * 0.45) + 0.02, m.z + Math.sin(a) * rad + Math.cos(a) * s];
  };
  for (let i = 0; i < m.segs; i++) {
    const a = ((i + 0.5) / m.segs) * Math.PI * 2;
    for (let k = 0; k < K - 1; k++) g.quad(P(a, k, -0.03), P(a, k, 0.03), P(a, k + 1, 0.03), P(a, k + 1, -0.03), [[0, 0], [0.06, 0], [0.06, 0.4], [0, 0.4]], [Math.cos(a), 0.7, Math.sin(a)]);
  }
}

function pieces(c: BCtx): void {
  const list = ottomanShape.masses(c.b, c.ch, null, c.base);
  drawMasses(c, list, roles(c));
  const holy = c.b.kind === 'temple' || form(c) === 'minaret';
  const glow = () => c.K(c.b.litWindows ? 'openLit' : 'open');
  list.forEach((m, i) => {
    if (m.t === 'dome') {
      if (m.r > 1) seams(c, m);
      const top = m.y0 + m.r * (1 + m.point * 0.45), half = c.b.kind === 'temple' && m.r > 1 && m.point === 0;
      if (!half) finial(c, m.x, m.z, top, m.r > 1 ? Math.min(2, 0.7 + m.r * 0.35) : 0.7, holy && m.r > 1);
    } else if (m.t === 'drum') {
      const facet = (n: number, y: number, id: string, off = 0) => {
        const r = m.r0 * Math.cos(Math.PI / m.seg);
        for (let q = 0; q < m.seg; q += n) { const a = ((q + off) / m.seg) * Math.PI * 2, nx = Math.cos(a), nz = Math.sin(a); adecal(glow(), [m.x + nx * r, y, m.z + nz * r], [nx, 0, nz], id); }
      };
      const w = 2 * m.r0 * Math.sin(Math.PI / m.seg), h = m.y1 - m.y0;
      if (m.role === 'cone') finial(c, m.x, m.z, m.y1 - 0.05, form(c) === 'round' ? 1.6 : 0.9, holy);
      else if (m.role === 'drum' && h >= 0.76 && w > 0.55) facet(1, m.y0 + h / 2, 'ot.small');
      else if (m.role === 'round') {
        if (h < 2) facet(1, m.y0 + 0.8, 'ot.small');
        else for (let y = m.y0 + 1.4, k = 0; y < m.y1 - 0.8; y += 2.2, k++) facet(4, y, form(c) === 'round' ? 'ot.small' : 'ar.slit', (k % 2) * 2);
        if (h > 2) for (let y = m.y0 + 0.9; y < m.y1 - 0.4; y += 1.1) ring(surf(c, BRICK), m.x, m.z, y, y + 0.17, m.r0 + 0.012, m.seg, false, Math.PI / m.seg);
      } else if (m.role === 'trim' && Math.abs(h - 0.09) < 1e-6 && i > 0) {
        const p = list[i - 1];
        if (p.t === 'drum' && p.role === 'trim' && p.r1 > p.r0) { // a minaret's balcony: pierced marble parapet
          const g = surf(c, MARBLE), r = m.r0 - 0.02;
          ring(g, m.x, m.z, m.y1, m.y1 + 0.32, r, m.seg, false, Math.PI / m.seg);
          ring(g, m.x, m.z, m.y1, m.y1 + 0.32, r - 0.03, m.seg, true, Math.PI / m.seg);
          ring(surf(c, { mat: 'limewash', tint: [0.42, 0.43, 0.45] }), m.x, m.z, m.y1 + 0.1, m.y1 + 0.2, r + 0.006, m.seg, false, Math.PI / m.seg);
        }
      }
    } else if (m.role === 'hall') {
      const F = facesOf(m.x0, m.z0, m.x1, m.z1), h = m.y1 - m.y0;
      for (const f of [F.south, F.east, F.west]) {
        const free = (t: number) => f !== F.south || !list.some((q) => q.t === 'box' && q.role === 'stone' && q.z1 > m.z1 && m.x0 + t > q.x0 - 0.5 && m.x0 + t < q.x1 + 0.5); // not behind a minaret's foot
        const cols = bays(f.len, 1.6, 0.45).filter(free);
        if (h > 2.3) for (const t of cols) windowAt(c, f, t, m.y0 + 0.4 + (h - 0.6) / 2, { id: 'ot.stained', lit: c.b.litWindows, sill: MARBLE });
        else if (h > 1.35) for (const t of cols) windowAt(c, f, t, m.y0 + 0.42 + (h - 0.6) / 2, { id: 'ot.small', lit: c.b.litWindows });
      }
    } else if (m.role === 'wood') {
      const f4 = facesOf(m.x0, m.z0, m.x1, m.z1), w = m.x1 - m.x0;
      for (const f of [f4.south, f4.east, f4.west]) for (const t of w > 1.2 ? [w * 0.27, w * 0.73] : [w / 2]) adecal(glow(), fp(f, t, m.y1 - 0.42, 0.01), f.n, 'ot.small');
    } else if (m.role === 'flue' && m.y1 - m.y0 > 0.3) c.P.kit.emit({ at: [(m.x0 + m.x1) / 2, m.y1 + 0.25, (m.z0 + m.z1) / 2], kind: 'smoke', rate: 3 });
    if (m.t === 'drum' && m.role === 'flue' && i % 4 === 0) c.P.kit.emit({ at: [m.x, m.y1 + 0.6, m.z], kind: 'smoke', rate: 2 });
  });
}

// ---------------- features ----------------
const SIGN: Partial<Record<BuildingKind, string>> = { tavern: 'coffee', inn: 'han', harbor: 'ship', bank: 'scales', guild: 'silk', market: 'spice', shipyard: 'ship', warehouse: 'spice' };
/** a painted board on a wooden arm: beside the front corner when the neighbour cell is free, else over the door */
function sign(c: BCtx): void {
  const id = `ot.sign.${c.b.kind === 'shop' ? TRADES[c.ch.tint] : (SIGN[c.b.kind] ?? 'han')}`, { w, h } = asz(id), y = Math.min(c.base + c.fh + 0.1, c.H - 0.3), side = signFace(c), B = surf(c, WALNUT);
  if (side) {
    fbox(B, side, 0.24, 0.32, y - 0.05, y + 0.03, 0, w + 0.24);
    const p = fp(side, 0.28, y - 0.08 - h / 2, 0.14 + w / 2);
    c.P.kit.animated({ kind: 'sway', pivot: [p[0], y - 0.05, p[2]], axis: [0.7, 0, 0.7], amplitude: SIGN_SWAY, frequency: 0.3, followsWind: true }, () => {
      for (const n of [1, -1]) adecal(c.K('ornament'), p, [0, 0, n], id, n < 0, 0.012);
    });
    return;
  }
  const f = c.front, t = Math.min(f.len - w / 2 - 0.2, f.len * 0.25 + 0.3), d = Math.max(0.3, planeAt(c, t) + 0.1);
  fbox(B, f, t - w / 2, t + w / 2, y - 0.02, y + 0.04, 0, d);
  c.P.kit.animated({ kind: 'sway', pivot: fp(f, t, y, d - 0.05), axis: [0.7, 0, 0.7], amplitude: SIGN_SWAY * 0.8, frequency: 0.3, followsWind: true }, () => adecal(c.K('ornament'), fp(f, t, y - 0.03 - h / 2, d - 0.03), f.n, id, false, 0.01));
}
/** span of the balcony box on the first floor, null where it is not built */
function balconySpan(c: BCtx): [number, number] | null {
  if (!c.feats.has('balcony') || c.floors < 2 || jetty(c) > 0 || galleries(c) === 2) return null;
  const f = c.front, t = c.doorF === f ? c.doorT : f.len / 2, w = Math.min(1.1, f.len / 2 - 0.1);
  return [Math.max(0.05, t - w), Math.min(f.len - 0.05, t + w)];
}
const features: StyleParts['features'] = {
  arcade: () => {}, // built by the shell
  belltower: () => {}, // ottomanShape.ts pieces, drawn once in the kinds step
  balcony: (c) => {
    // a covered balcony box on the first floor: lattice front, little tiled hood
    const span = balconySpan(c);
    if (!span) return;
    const f = c.front, [a, b] = span, y = c.base + c.fh + 0.1, W = surf(c, WALNUT), y1 = Math.min(y + 1.8, c.H - 0.45);
    fbox(surf(c, light(c) ? c.wall : { mat: 'clapboard', tint: BOARDS[c.ch.tint] }), f, a, b, y, y1, 0, 0.42);
    fbox(W, f, a - 0.04, b + 0.04, y - 0.1, y, 0, 0.48);
    for (const s of [a + 0.12, (a + b) / 2, b - 0.12]) strut(W, f, s, y - 0.1, 0.4, 0.5);
    const n = Math.max(1, Math.floor((b - a) / 0.8));
    for (let i = 0; i < n; i++) adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f, a + ((i + 0.5) * (b - a)) / n, y + 0.9, 0.42), f.n, 'ot.lattice');
    surf(c, tile(c)).quadW(fp(f, a - 0.15, y1 - 0.02, 0.6), fp(f, b + 0.15, y1 - 0.02, 0.6), fp(f, b + 0.15, y1 + 0.26, 0), fp(f, a - 0.15, y1 + 0.26, 0), f.u, f.n, 0, 0, [f.n[0] * 0.4, 1, f.n[2] * 0.4]);
  },
  crenellated: (c) => crenellate(c, light(c) ? RUBBLE : c.wall, 'square'),
  chimney: () => {}, // with the belltower: ottomanShape.ts
  sign,
};

// ---------------- kinds ----------------
const crown = (part?: Part): Part => (c) => { pieces(c); part?.(c); };
/** tile panels between the windows of a pavilion */
const tiles: Part = (c) => {
  if (c.floors < 2 && c.arcade === 0) return;
  const f = c.front, y = c.arcade > 0 ? c.base + 2.25 : c.H - 0.75, d = c.arcade > 0 ? -c.arcade : 0;
  if (y < c.H - 0.4) for (const t of bays(f.len, 1.3, 0.3)) if (f !== c.doorF || Math.abs(t - c.doorT) > 1.2) adecal(c.K('open'), fp(f, t, y, d), f.n, 'ot.tile');
};
const kinds: StyleParts['kinds'] = {
  house: crown(),
  warehouse: crown((c) => {
    const f = c.front, t = f.len / 2, d = jetty(c);
    if (c.floors > 1) {
      for (let k = 1; k < c.floors; k++) {
        const p = planeAt(c, t), y = c.base + k * c.fh + 0.1;
        fbox(surf(c, WALNUT), f, t - 0.88, t + 0.88, y, y + 1.72, p, p + 0.05);
        for (const s of [-1, 1]) fbox(c.K('shutter', mul(DOORS[c.ch.accent], 1.2)), f, t + (s < 0 ? -0.8 : 0.02), t + (s < 0 ? -0.02 : 0.8), y + 0.06, y + 1.64, p + 0.05, p + 0.09);
      }
      const y = c.base + c.floors * c.fh - 0.42;
      fbox(surf(c, WALNUT), f, t - 0.07, t + 0.07, y, y + 0.14, 0, d + 0.85);
      fbox(c.K('iron'), f, t - 0.015, t + 0.015, c.base + 2.5, y, d + 0.74, d + 0.77);
    }
    crates(c, f, [0.5, f.len - 0.5], 2);
  }),
  market: crown(),
  tavern: crown((c) => { if (c.F.east !== c.doorF && !c.P.buildingAt(c.x1, c.z1 - 1)) barrels(c, c.F.east, [1.2]); }),
  shipyard: crown((c) => timberStack(c, c.F.east, c.F.east.len / 2)),
  harbor: crown((c) => {
    const r = c.ridge;
    flagpole(c, (c.x0 + c.x1) / 2, r ? (r.alongX ? r.cm : c.z1 - 1) : c.z1 - 0.6, (r ? r.y : c.parapetTop) - 0.1, 2.6, c.P.port.flag);
  }),
  inn: crown(),
  bank: crown(),
  shop: crown(),
  guild: crown(),
  palace: crown(tiles),
  temple: crown(),
  landmark: crown((c) => { if (c.feats.has('crenellated') && c.b.roof === 'flat') flagpole(c, (c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2, c.H + 0.3, 3.6, c.P.port.flag); }),
};

/** battlement towers only: a tower with `belltower` becomes a minaret in otPrepare */
function tower(c: BCtx, _t: TowerPlan): void {
  if (light(c)) c.wall = RUBBLE;
  walls(c, c.H);
  plinth(c, 0.45, ASHLAR);
  courses(c, c.b.wall === 'brick' ? ASHLAR : BRICK, c.base + 0.9, c.H - 0.6, 1.1, 0.2);
  doorAt(c, c.doorF, c.doorT, { id: 'ot.door', frame: MARBLE, step: MARBLE, tint: mul(DOORS[2], 1.2), pad: 0.08 });
  shaftSlits(c, c.floors);
  battlements(c, c.wall, 'square', null, true);
}

const parts: StyleParts = {
  surfaces(b: Building, ch) {
    switch (b.wall) {
      case 'stone':
        return { wall: b.kind === 'landmark' ? RUBBLE : ASHLAR, trim: MARBLE };
      case 'brick':
        return { wall: BRICK, trim: MARBLE };
      case 'timber':
        return { wall: { mat: 'clapboard', tint: BOARDS[ch.tint] }, trim: CREAM };
      case 'plaster':
        return { wall: { mat: 'limewash', tint: COLOURS[ch.tint] }, trim: CREAM };
      case 'whitewash':
        return { wall: { mat: 'limewash', tint: [0.96, 0.95, 0.9] }, trim: CREAM };
      case 'adobe':
        return { wall: { mat: 'limewash', tint: [0.86, 0.68, 0.48] }, trim: CREAM };
    }
  },
  kindFeatures: { shop: ['sign'], tavern: ['sign'], inn: ['sign', 'arcade'], palace: ['arcade'] },
  prepare: otPrepare,
  shell,
  openings,
  roof,
  features,
  kinds,
  tower,
};

// ---------------- props ----------------
const CITY: Surface = { mat: 'ashlar', tint: [0.9, 0.87, 0.8] };
/** the Land Walls' way of building: pale stone with bands of red brick */
function cityWall(P: PortCtx, x: number, z: number, h: number): void {
  curtainWall(P, x, z, h, CITY, 'square');
  const L = wallLinks(P, x, z), g = P.K(BRICK.mat, BRICK.tint), t = 0.434, cx = x + 0.5, cz = z + 0.5;
  const ns = L.n || L.s, ew = L.e || L.w || !ns, only = ew && !ns;
  for (const y of [0.95, 1.85, 2.75]) {
    const y0 = h + y, y1 = y0 + 0.24;
    if (ew) box(g, [L.w || (only && !L.e) ? x : cx - t, y0, cz - t], [L.e || (only && !L.w) ? x + 1 : cx + t, y1, cz + t]);
    if (ns) box(g, [cx - t, y0 + 0.002, L.n ? z : cz - t], [cx + t, y1 + 0.002, L.s ? z + 1 : cz + t]);
  }
}
function cityTower(P: PortCtx, x: number, z: number, h: number): void {
  wallTower(P, x, z, h, CITY, 'square');
  const g = P.K(BRICK.mat, BRICK.tint), o = 0.174;
  for (const y of [0.95, 2.25, 3.75]) box(g, [x - o, h + y, z - o], [x + 1 + o, h + y + 0.24, z + 1 + o]);
}

/** Street fountain: a small marble kiosk with tiled sides, spouts over basins, a wide lead eave and a dome. */
function fountain(P: PortCtx, cx: number, cz: number, h: number): void {
  const W = P.K(MARBLE.mat, MARBLE.tint), L = P.K(LEAD.mat, LEAD.tint), G = P.K(GILT.mat, GILT.tint), r = 0.33, top = h + 1.72;
  box(W, [cx - 0.48, h - 0.1, cz - 0.48], [cx + 0.48, h + 0.12, cz + 0.48]);
  box(W, [cx - r, h + 0.12, cz - r], [cx + r, top, cz + r], { shadeBottom: 0.85 });
  for (const f of Object.values(facesOf(cx - r, cz - r, cx + r, cz + r))) {
    // corner shafts, a sunk pointed panel, a tile frieze, the tap over its trough
    for (const t of [0.04, f.len - 0.04]) fbox(W, f, t - 0.05, t + 0.05, h + 0.12, top - 0.1, 0, 0.05);
    fbox(W, f, 0, f.len, top - 0.18, top - 0.08, 0, 0.07);
    fbox(P.K('limewash', [0.26, 0.42, 0.5]), f, 0.1, f.len - 0.1, h + 1.28, h + 1.5, 0, 0.012);
    fbox(P.K('limewash', [0.6, 0.6, 0.57]), f, 0.14, f.len - 0.14, h + 0.5, h + 1.18, 0, 0.012);
    fbox(G, f, f.len / 2 - 0.02, f.len / 2 + 0.02, h + 0.78, h + 0.83, 0.01, 0.12);
    fbox(W, f, 0.08, f.len - 0.08, h + 0.12, h + 0.4, 0, 0.17, { skip: { top: true } });
  }
  fountainWater(P, cx, cz, h + 0.34, r + 0.16, 4, 0, true);
  // the eave: a thin wide slab, a low pyramid of lead over it, a small dome
  const e = 0.68, y = top;
  box(P.K(CREAM.mat, CREAM.tint), [cx - e, y, cz - e], [cx + e, y + 0.07, cz + e], { skip: { bottom: false } });
  const k = 0.2, y1 = y + 0.34;
  for (const f of Object.values(facesOf(cx - e, cz - e, cx + e, cz + e))) L.quadW(fp(f, 0, y + 0.07, 0), fp(f, f.len, y + 0.07, 0), fp(f, f.len - e + k, y1, -e + k), fp(f, e - k, y1, -e + k), f.u, f.n, 0, 0, [f.n[0] * 0.5, 1, f.n[2] * 0.5]);
  ring(W, cx, cz, y1 - 0.02, y1 + 0.1, 0.25, 8, false, Math.PI / 8);
  const d = dome(L, cx, cz, y1 + 0.1, 0.27, 0.1, 10, 3);
  box(G, [cx - 0.02, d - 0.03, cz - 0.02], [cx + 0.02, d + 0.24, cz + 0.02]);
  dome(G, cx, cz, d + 0.04, 0.06, 0, 6, 2);
}

export const ottoman: StyleKit = {
  ...iberian,
  id: 'ottoman',
  parts,
  lantern: arabian.lantern,
  cityWall,
  tower: cityTower,
  fountain,
  jars: (P, cx, cz, h, seed) => jars(P, cx, cz, h, seed, [1.15, 0.76, 0.56]),
  balustrade: (P, x, z, h) => balustrade(P, x, z, h, { stone: MARBLE, infill: 'balusters' }),
  gate: (P, x, z, h) =>
    gateArch(P, x, z, h, {
      mat: CITY, trim: MARBLE, profile: 'round', height: 4.2, merlon: 'square',
      dress: (P2, f, tc, hw, crownY, h2, back) => {
        const g = P2.K(BRICK.mat, BRICK.tint);
        for (const y of [0.95, 1.85, 2.75]) for (const [a, b] of [[0, tc - hw - 0.02], [tc + hw + 0.02, f.len]]) fbox(g, f, a, b, h2 + y, h2 + y + 0.24, 0, 0.014);
        if (!back) adecal(P2.K('open'), fp(f, tc, Math.min(crownY + 0.55, h2 + 3.55), 0), f.n, 'ot.tile');
      },
    }),
  shipFlavor: 'dhow', // lateen rig, no crosses on the sails
  flag: 'flag.ot',
  shipFlag: 'flag.ot',
  treeSprite: (v) => treeOf(['broadleaf', 'cypress', 'olive', 'cypress', 'pine', 'poplar'], v),
  country: 'grass',
  wildTrees: ['cypress', 'broadleaf', 'cypress', 'pine', 'cypress', 'broadleaf'],
};
