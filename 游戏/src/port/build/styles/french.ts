// French style — Paris, its port at Le Havre, and Nantes about 1700.
// Pale limestone or limewashed fronts tied by long-and-short stones, tall casement windows with little
// iron rails, string courses and a stone cornice; blue slate roofs broken into a steep and a shallow
// slope with stone dormers; tall chimneys on the party walls; shops behind low stone arches; carriage
// gates; palaces with square pavilions; Gothic churches with twin towers and a rose window or a slate
// spire; domed churches; the round-towered castle. Older timber houses are the English kit's.
//
// All from general knowledge of these cities, not from surveyed buildings. Roof sections, crowns and
// chimneys are listed in frenchShape.ts, which heights.ts measures too.
import { type Tint, type V3, box, cylinder } from '../../kit';
import type { Building, BuildingKind } from '../../layout';
import { FR, castleTowers, frenchShape, isOld, isTwin, pavilionsOf, section } from '../../frenchShape';
import type { Mass } from '../../shapes';
import { WHITE, adecal, arcadeFront, asz, band, barrels, battlements, bays, crates, crenellate, doorAt, flagpole, flatRoof, mul, pitched, plinth, quoins, shipyardShed, surf, timberStack, towerPlan, wallDecal, walls, windowAt } from '../common';
import { type Face, dome, facesOf, fbox, fp, fquad, ring } from '../geom';
import { drawMasses } from '../massDraw';
import { balustrade, curtainWall, gateArch, wallTower } from '../props';
import type { BCtx, Part, StyleKit, StyleParts, Surface, TowerPlan } from '../types';
import { treeOf } from '../types';
import { english, pediment } from './english';

// ---------------- palette ----------------
/** limestone: honey, grey, white, warm */
const STONES: Tint[] = [[1.12, 1.05, 0.9], [1.0, 0.98, 0.9], [1.14, 1.11, 1.0], [1.08, 0.98, 0.8]];
/** limewash: cream, straw, grey-white, pale rose */
const LIMES: Tint[] = [[1.0, 0.94, 0.8], [0.96, 0.87, 0.66], [0.93, 0.92, 0.87], [0.98, 0.86, 0.75]];
const BRICKS: Tint[] = [[1.22, 0.92, 0.8], [1.08, 0.82, 0.76], [1.3, 1.0, 0.82], [1.14, 0.96, 0.86]];
const DRESSED: Surface = { mat: 'ashlar', tint: [1.16, 1.12, 1.0] };
/** stone in pieces too small to show joints */
const TRIM: Surface = { mat: 'limewash', tint: [0.96, 0.92, 0.8] };
const SHADE: Surface = { mat: 'limewash', tint: [0.8, 0.76, 0.65] };
const SLATE: Surface = { mat: 'slate', tint: [1.5, 1.42, 1.38] };
const CLAY: Surface = { mat: 'terracotta', tint: [0.9, 0.86, 0.8] };
const LEAD: Surface = { mat: 'screed', tint: [0.5, 0.57, 0.66] };
const GILT: Surface = { mat: 'limewash', tint: [1.12, 0.78, 0.22] };
const OAK: Surface = { mat: 'wood', tint: [0.3, 0.2, 0.13] };
/** door paint: grey-green, oxblood, blue-grey, brown */
const PAINT: Tint[] = [[0.56, 0.72, 0.62], [0.78, 0.36, 0.3], [0.52, 0.62, 0.8], [0.72, 0.52, 0.36]];

const tile = (c: BCtx): Surface => (c.b.roofTile === 'terracotta' ? CLAY : c.b.roofTile === 'plastered' ? LEAD : SLATE);
const roles = (c: BCtx): Record<string, Surface> => ({ stack: c.b.wall === 'brick' ? c.wall : { mat: 'enBrick', tint: BRICKS[0] }, tower: c.wall, stone: c.wall, pavilion: c.wall, turret: c.wall, lantern: SHADE, trim: TRIM, lead: LEAD, gilt: GILT, roof: tile(c) });
const list = (c: BCtx): Mass[] => frenchShape.masses({ ...c.b, features: [...c.feats] }, c.ch, towerPlan(c), c.base).filter((m) => m.role !== 'measure');
const old = (c: BCtx) => isOld(c.b);
const CIVIC: readonly BuildingKind[] = ['bank', 'guild', 'palace', 'harbor', 'market'];
const civic = (c: BCtx) => CIVIC.includes(c.b.kind);
const seen = (c: BCtx) => [c.F.south, c.F.east, c.F.west];
/** width of the tower at the middle (single) or at each end (twin) of a church front */
const frontTower = (c: BCtx) => (c.b.kind === 'temple' && c.b.roof !== 'dome' && c.feats.has('belltower') ? (isTwin(c.b) ? Math.min(3.2, (c.x1 - c.x0) * 0.31) : Math.min(2.6, Math.max(1.4, (c.x1 - c.x0) * 0.42), c.z1 - c.z0)) : 0);

function vane(c: BCtx, x: number, z: number, y: number, h = 0.7): void {
  box(c.K('iron'), [x - 0.03, y - 0.15, z - 0.03], [x + 0.03, y + h, z + 0.03]);
  dome(surf(c, GILT), x, z, y, 0.08, 0, 6, 2);
  c.roofTop = Math.max(c.roofTop, y + h);
}

/** the pieces of frenchShape.ts with their dressing */
function pieces(c: BCtx): void {
  const all = list(c), T = surf(c, TRIM);
  drawMasses(c, all, roles(c));
  for (const m of all) {
    if (m.t === 'drum') {
      if (m.r1 === 0 && m.y1 - m.y0 > 0.8) vane(c, m.x, m.z, m.y1 - 0.05, m.role === 'trim' ? 0 : 0.6);
      if (m.role === 'lantern') for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2, r = m.r0 * 0.93, k = m.r0 * 0.2; box(c.K('iron'), [m.x + Math.cos(a) * r - k, m.y0 + 0.12, m.z + Math.sin(a) * r - k], [m.x + Math.cos(a) * r + k, m.y1 - 0.1, m.z + Math.sin(a) * r + k]); }
      continue;
    }
    if (m.t !== 'box') { vane(c, m.x, m.z, m.y0 + m.r * 1.36 - 0.05, 0.5); continue; }
    const F = facesOf(m.x0, m.z0, m.x1, m.z1), w = m.x1 - m.x0;
    if (m.role === 'stack') {
      const along = w > m.z1 - m.z0, x = (m.x0 + m.x1) / 2, z = (m.z0 + m.z1) / 2;
      for (let i = 0; i < 3; i++) { const k = (i - 1) * 0.32, h = 0.2 + ((i * 7 + c.ch.tint) % 3) * 0.05; cylinder(c.K('adobe', [1.15, 0.66, 0.46]), c.K('iron'), x + (along ? k : 0), z + (along ? 0 : k), m.y1, m.y1 + h, 0.085, 7); }
      c.P.kit.emit({ at: [x, m.y1 + 0.35, z], kind: 'smoke', rate: 3 });
      c.roofTop = Math.max(c.roofTop, m.y1 + 0.3);
    } else if (m.role === 'tower') {
      for (const f of [F.south, F.east, F.west]) {
        for (const t of [0.14, f.len - 0.14]) fbox(T, f, t - 0.14, t + 0.14, c.base, m.y1, 0, 0.14); // buttresses
        for (const y of [m.y1 - 2.7, c.base + (c.H - c.base) * 0.62]) fbox(T, f, 0, f.len, y - 0.07, y + 0.07, 0, 0.12);
        for (const t of f.len > 2 ? [f.len / 2 - 0.46, f.len / 2 + 0.46] : [f.len / 2]) adecal(c.K('open'), fp(f, t, m.y1 - 1.35, 0), f.n, 'fr.louvre');
      }
      if (isTwin(c.b)) adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(F.south, F.south.len / 2, m.y1 - 4.3, 0), [0, 0, 1], 'fr.gothic');
      else adecal(c.K('openLit'), fp(F.south, F.south.len / 2, m.y1 - 3.25, 0.03), [0, 0, 1], 'en.clock');
    } else if (m.role === 'stone' && c.b.kind === 'temple') { // gallery of little arches between the towers
      adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(F.south, F.south.len / 2, m.y0 + 1.6, 0.01), [0, 0, 1], 'fr.rose');
      for (let t = 0.2; t < F.south.len; t += 0.36) fbox(T, F.south, t - 0.05, t + 0.05, m.y1 - 0.62, m.y1, 0, 0.09);
      for (const y of [m.y0 + 0.1, m.y1 - 0.62, m.y1 - 0.04]) fbox(T, F.south, 0, F.south.len, y - 0.06, y + 0.06, 0, 0.14);
    } else if (m.role === 'pavilion') pavilion(c, F.south, m.y1);
  }
}

/** a pavilion of a palace: pilasters through the storeys, tall windows, a pediment with the arms */
function pavilion(c: BCtx, f: Face, y1: number): void {
  const T = surf(c, TRIM), mid = Math.abs(f.a[0] + f.len / 2 - (c.x0 + c.x1) / 2) < 0.1;
  for (let k = 1; k < c.floors; k++) fbox(T, f, 0, f.len, c.base + k * c.fh - 0.08, c.base + k * c.fh + 0.07, 0, 0.1);
  for (const t of [0.14, f.len - 0.14, ...(mid && f.len > 2.6 ? [f.len / 2 - 0.68, f.len / 2 + 0.68] : [])]) fbox(T, f, t - 0.1, t + 0.1, c.base + 0.3, y1 - 0.1, 0, 0.1);
  const cols = f.len > 2.6 ? [f.len / 2, f.len * 0.17, f.len * 0.83] : [f.len / 2];
  for (let k = mid ? 1 : 0; k < c.floors; k++) for (const t of cols) windowAt(c, f, t, c.base + k * c.fh + 1.26, { id: k === 0 || k < c.floors - 1 || c.floors < 3 ? 'fr.win' : 'fr.winLow', lit: c.b.litWindows && c.r() < 0.7, frame: TRIM, pad: 0.07, hood: TRIM, d: 0.004 });
  if (!mid) return adecal(c.K('open'), fp(f, f.len / 2, y1 - 0.42, 0), f.n, 'fr.oeil');
  pediment(c, f, 0.02, f.len - 0.02, y1 - 0.1, f.len * 0.26, 0.24, TRIM);
  wallDecal(c, f, f.len / 2, y1 + 0.24, 'fr.arms', 0.24, true);
}

// ---------------- shell ----------------
const shell: Part = (c) => {
  if (old(c)) return english.parts.shell(c);
  if (c.b.kind === 'shipyard') return shipyardShed(c, { mat: 'clapboard', tint: [0.78, 0.72, 0.64] }, { mat: 'timber', tint: WHITE });
  if (c.feats.has('arcade')) c.arcade = Math.min(1, c.z1 - c.z0 - 1 >= 1 ? 1 : 0.6);
  walls(c, c.H, c.b.kind === 'landmark' || c.b.kind === 'temple' ? undefined : c.b.kind === 'warehouse' ? undefined : DRESSED);
  plinth(c, 0.36, SHADE);
  const T = surf(c, TRIM), church = c.b.kind === 'temple', y1 = c.H - 0.36;
  if (church) { // stepped buttresses between the windows
    for (const f of [c.F.east, c.F.west]) for (const t of [0.2, ...bays(f.len, 1.9, 0.5).map((v, i, a) => v + (a.length > 1 ? (a[1] - a[0]) / 2 : 9) * (i < a.length - 1 ? 1 : 99)).filter((v) => v < f.len), f.len - 0.2]) {
      fbox(surf(c, c.wall), f, t - 0.16, t + 0.16, c.base - 0.3, c.base + (c.H - c.base) * 0.55, 0, 0.34);
      fbox(surf(c, c.wall), f, t - 0.13, t + 0.13, c.base, c.H - 0.4, 0, 0.17);
    }
    if (!frontTower(c)) for (const t of [0.24, c.front.len * 0.3, c.front.len * 0.7, c.front.len - 0.24]) fbox(T, c.front, t - 0.15, t + 0.15, c.base, y1, 0, 0.13);
  } else if (c.b.kind !== 'landmark') {
    quoins(c, DRESSED, c.base + 0.36, y1);
    for (let k = 1; k < c.floors; k++) band(c, c.base + k * c.fh - 0.1, 0.14, 0.06, TRIM);
    // stone chains divide a long front
    const n = Math.floor(c.front.len / 4.2);
    if (c.b.wall === 'brick' || civic(c)) for (let i = 1; i < n; i++) { const t = (c.front.len * i) / n; for (let y = c.base + (c.arcade > 0 ? c.fh : 0.36), k = 0; y < y1; y += 0.32, k++) fbox(surf(c, DRESSED), c.front, t - (k % 2 ? 0.14 : 0.22), t + (k % 2 ? 0.14 : 0.22), y, Math.min(y1, y + 0.29), 0, 0.04); }
  }
  // stone cornice under the eaves
  if (c.b.roof !== 'shed' && c.b.roof !== 'dome' && c.b.kind !== 'landmark' && !c.feats.has('crenellated')) for (const f of Object.values(c.F)) {
    if (c.b.roof === 'gable' && (c.b.ridge === 'x') !== (f === c.F.south || f === c.F.north)) continue;
    fbox(T, f, -0.03, f.len + 0.03, c.H - 0.34, c.H - 0.2, 0, 0.08);
    fbox(T, f, -0.06, f.len + 0.06, c.H - 0.14, c.H + 0.02, 0, 0.2);
    if (f !== c.F.north) for (let t = 0.14; t < f.len; t += 0.34) fbox(T, f, t - 0.06, t + 0.06, c.H - 0.22, c.H - 0.13, 0, 0.16);
  }
  if (c.arcade > 0) arcadeFront(c, { profile: 'round', pier: DRESSED, arch: DRESSED, bay: 1.9, depth: c.arcade });
};

// ---------------- openings ----------------
const openings: Part = (c) => {
  const kind = c.b.kind;
  if (kind === 'shipyard') return;
  if (old(c)) return english.parts.openings(c);
  const lit = () => c.b.litWindows && c.r() < 0.72, f0 = c.front, paint = PAINT[c.ch.accent];
  const church = kind === 'temple', keep = kind === 'landmark', s = frontTower(c), twin = isTwin(c.b), domed = c.b.roof === 'dome';
  const big = (kind === 'palace' || kind === 'bank' || kind === 'guild' || kind === 'inn') && c.fh >= 2.8;
  const dId = church ? (domed ? 'en.portal' : 'fr.portal') : kind === 'warehouse' ? 'en.load' : big || keep ? 'fr.porte' : 'fr.door';
  const dw = asz(dId).w, dt = c.doorF === f0 && s ? f0.len / 2 : c.doorT;
  const pav = pavilionsOf(c.b), out = c.doorF !== f0 ? 0 : s && !twin ? 0.12 : pav.length ? 0.1 : -c.arcade;
  doorAt(c, c.doorF, dt, { id: dId, frame: dId === 'fr.portal' || dId === 'fr.porte' ? undefined : TRIM, step: SHADE, tint: church ? WHITE : kind === 'warehouse' ? mul(paint, 1.2) : mul(paint, 1.35), d: out, pad: 0.1, lit: false });
  if (dId === 'fr.door' && !(c.arcade > 0)) { // keystone and a small cornice over the door
    const y = c.base + asz(dId).h + 0.12;
    fbox(surf(c, TRIM), c.doorF, dt - 0.12, dt + 0.12, y - 0.2, y + 0.12, 0, 0.16);
    fbox(surf(c, TRIM), c.doorF, dt - 0.82, dt + 0.82, y + 0.1, y + 0.22, 0, 0.26);
  }
  if (church) front(c, s, twin);

  const shop = kind === 'shop' || kind === 'tavern';
  if ((shop && c.arcade === 0) || (c.arcade > 0 && !church)) {
    const id = kind === 'tavern' ? 'fr.shop4' : `fr.shop${c.ch.tint}`, w = asz(id).w, h = asz(id).h, d = -c.arcade, deep = c.arcade > 0;
    const runs: [number, number][] = c.doorF === f0 ? [[0.04, dt - dw / 2 - 0.12], [dt + dw / 2 + 0.12, f0.len - 0.04]] : [[0.04, f0.len - 0.04]];
    for (const [a, b] of runs) for (let i = 0, n = Math.floor((b - a) / (w + 0.03)); i < n; i++) {
      const t = a + ((i + 0.5) * (b - a)) / n, plain = deep && !shop && kind !== 'market';
      if (plain) { adecal(c.K(lit() ? 'openLit' : 'open'), fp(f0, t, c.base + 1.35, d + 0.03), f0.n, 'fr.win'); continue; }
      if (!deep) { for (const e of [-1, 1]) fbox(surf(c, TRIM), f0, t + e * (w / 2 + 0.05) - 0.07, t + e * (w / 2 + 0.05) + 0.07, c.base, c.base + h - 0.3, 0, 0.07); fbox(surf(c, TRIM), f0, t - 0.1, t + 0.1, c.base + h - 0.06, c.base + h + 0.2, 0, 0.1); }
      adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f0, t, c.base + h / 2 + 0.02, d + 0.03), f0.n, id);
    }
  }

  for (const f of Object.values(c.F)) {
    if (f === c.F.north && !church) continue; // the back is never seen
    if (f !== f0 && !church && !keep) { // a party wall has no windows
      const p = fp(f, f.len / 2, 0, 0.5);
      if (c.P.buildingAt(Math.floor(p[0]), Math.floor(p[2]))) continue;
    }
    const cols = bays(f.len, church || keep ? 1.9 : kind === 'warehouse' ? 1.8 : 1.35, church ? 0.5 : 0.3);
    if (f === f0) c.cols = cols;
    if (church) {
      if (f === f0) continue;
      const tall = c.H - c.base >= 3.4;
      for (const t of cols) if (!(f === c.doorF && Math.abs(t - dt) < dw / 2 + 0.5)) windowAt(c, f, t, c.base + (c.H - c.base) * 0.54, { id: domed || !tall ? 'en.arch' : 'fr.gothic', lit: lit(), ...(domed || !tall ? { frame: TRIM, pad: 0.07 } : {}), sill: TRIM });
      continue;
    }
    for (let k = 0; k < c.floors; k++) {
      if (k === 0 && f === f0 && (shop || c.arcade > 0)) continue;
      const yb = c.base + k * c.fh, tall = c.fh >= 2.3 && (k < 2 || k < c.floors - 1);
      for (const t of cols) {
        if (f === c.doorF && k === 0 && Math.abs(t - dt) < dw / 2 + 0.5) continue;
        if (f === f0 && pav.some((p) => Math.abs(c.x0 + t - p.x) < p.h + 0.42)) continue;
        if (kind === 'warehouse') { if (f === f0 && Math.abs(t - f.len / 2) < 1.35) continue; windowAt(c, f, t, yb + 1.3, { id: 'fr.dormer', lit: lit(), frame: TRIM, pad: 0.05, shutters: PAINT[c.ch.accent] }); continue; }
        if (keep) { if (k > 0) windowAt(c, f, t, yb + c.fh * 0.5, { id: 'en.arch', lit: lit(), frame: TRIM, pad: 0.08 }); continue; }
        const y = yb + (tall ? 1.26 : 1.12);
        windowAt(c, f, t, y, { id: tall ? 'fr.win' : 'fr.winLow', lit: lit(), frame: TRIM, pad: 0.075, sill: TRIM, hood: civic(c) || (k === 1 && c.ch.ornament) ? TRIM : undefined });
        if (k > 0 && tall && f === f0 && (civic(c) || c.ch.rhythm)) { // a little iron rail across the foot of the window
          fquad(c.K('railing'), f, t - 0.52, t + 0.52, y - 0.95, y - 0.35, 0.15, y - 0.95);
          fbox(c.K('iron'), f, t - 0.54, t + 0.54, y - 0.36, y - 0.31, 0.1, 0.17);
        }
      }
    }
  }
};

/** what is over and beside a church's main door */
function front(c: BCtx, s: number, twin: boolean): void {
  const f = c.front, m = f.len / 2, glow = c.K(c.b.litWindows ? 'openLit' : 'open'), h = c.H - c.base;
  if (twin) {
    if (h > 4.4) for (let t = s + 0.24; t < f.len - s; t += 0.42) { fbox(surf(c, SHADE), f, t - 0.13, t + 0.13, c.H - 1.35, c.H - 0.5, 0, 0.08); fbox(surf(c, TRIM), f, t - 0.08, t + 0.08, c.H - 1.25, c.H - 0.62, 0.08, 0.16); } // a row of carved kings
    for (const t of [s / 2, f.len - s / 2]) adecal(c.K('open'), fp(f, t, c.base + 1.44, 0.13), f.n, 'fr.portal');
    return;
  }
  if (s) return;
  // no tower: an upper order with a round window, and a pediment
  const T = surf(c, TRIM), y = c.base + h * 0.6;
  fbox(T, f, 0, f.len, y - 0.1, y + 0.1, 0, 0.18);
  if (h * 0.4 > 1.5) adecal(glow, fp(f, m, y + (h * 0.4 - 0.36) / 2 + 0.1, 0.01), f.n, 'fr.oeil');
  if (f.len > 4.4) for (const t of [f.len * 0.15, f.len * 0.85]) windowAt(c, f, t, c.base + h * 0.36, { id: 'en.arch', lit: false, frame: TRIM, pad: 0.07 });
  if (c.b.roof === 'dome' || c.b.roof === 'flat') pediment(c, f, f.len * 0.28, f.len * 0.72, c.H, Math.min(0.62, f.len * 0.12), 0.2, TRIM);
}

// ---------------- roofs ----------------
/** the broken slate roof: steep below, shallow above, a lead roll at the break */
function broken(c: BCtx, form: 'gable' | 'hip'): void {
  const S = section(c.b), hip = form === 'hip', alongX = hip ? c.x1 - c.x0 >= c.z1 - c.z0 : c.b.ridge === 'x', crenel = c.feats.has('crenellated');
  const o = crenel ? 0 : 0.14, g = surf(c, tile(c)), L = surf(c, LEAD), y0 = c.H, y1 = c.H + S.rise, n = Math.hypot(S.inset + o, S.rise);
  for (const f of Object.values(c.F)) {
    const slope = hip || alongX === (f === c.F.south || f === c.F.north), i = S.inset;
    if (!slope) { // the end wall follows the roof
      const W = surf(c, c.wall), k: V3 = [0, 1, 0];
      W.quadW(fp(f, 0, y0), fp(f, f.len, y0), fp(f, f.len - i, y1), fp(f, i, y1), f.u, k, 0, y0 - c.base, f.n);
      for (const e of [0, 1]) { const a = fp(f, e ? f.len + o : -o, y0, 0.06), b = fp(f, e ? f.len - i : i, y1, 0.06), up: V3 = [f.u[0] * (e ? -0.16 : 0.16), 0.04, f.u[2] * (e ? -0.16 : 0.16)]; surf(c, TRIM).quad(a, b, [b[0] + up[0], b[1] + up[1], b[2] + up[2]], [a[0] + up[0], a[1] + up[1], a[2] + up[2]], [[0, 0], [1.4, 0], [1.4, 0.16], [0, 0.16]], f.n); }
      continue;
    }
    const e0 = hip ? -o : -0.06, e1 = hip ? i : -0.06, v: V3 = [(-f.n[0] * (i + o)) / n, S.rise / n, (-f.n[2] * (i + o)) / n], nn: V3 = [f.n[0] * S.rise, i + o, f.n[2] * S.rise];
    g.quadW(fp(f, e0, y0, o), fp(f, f.len - e0, y0, o), fp(f, f.len - e1, y1, -i), fp(f, e1, y1, -i), f.u, v, 0, 0, nn, [0.82, 0.82, 1, 1]);
    fbox(L, f, e1 - 0.05, f.len - e1 + 0.05, y1 - 0.06, y1 + 0.07, -i - 0.04, -i + 0.09);
  }
  const i = S.inset, dx = hip || !alongX ? i : 0, dz = hip || alongX ? i : 0, rect = { x0: c.x0 + dx, x1: c.x1 - dx, z0: c.z0 + dz, z1: c.z1 - dz, H: y1 };
  pitched(c, { form, pitch: FR.pitch, over: 0.04, tile: tile(c), under: LEAD, rect });
  const top = c.H + S.top, [a0, a1] = alongX ? [c.x0, c.x1] : [c.z0, c.z1], e = hip ? S.half : 0;
  c.ridge = { y: top, alongX, a0: a0 + e, a1: a1 - e, cm: alongX ? (c.z0 + c.z1) / 2 : (c.x0 + c.x1) / 2 };
  c.roofTop = Math.max(c.roofTop, top);
  if (!crenel && S.rise > 1.1 && (hip || alongX)) lucarnes(c, hip);
}
/** stone dormers standing on the cornice, one over every second or third window */
function lucarnes(c: BCtx, hip: boolean): void {
  const f = c.front, S = section(c.b), T = surf(c, TRIM), L = surf(c, LEAD), pav = pavilionsOf(c.b), lo = hip ? S.inset + 0.42 : 0.5;
  const mid = civic(c) && !pav.length ? centreHalf(c) + 0.55 : 0;
  const at = c.cols.filter((t) => t > lo && t < f.len - lo && Math.abs(t - f.len / 2) >= mid && !pav.some((p) => Math.abs(c.x0 + t - p.x) < p.h + 0.55));
  const use = at.length > 3 ? at.filter((_, i) => i % 2 === (at.length % 2 ? 0 : c.ch.tint % 2)) : at;
  for (const t of use) {
    const y = c.H + 0.02, h = 1.04, w = 0.4;
    fbox(T, f, t - w, t + w, y, y + h, -S.inset - 0.3, 0.03);
    adecal(c.K(c.b.litWindows && c.r() < 0.6 ? 'openLit' : 'open'), fp(f, t, y + 0.52, 0.03), f.n, 'fr.dormer');
    fbox(T, f, t - w - 0.07, t + w + 0.07, y + h - 0.05, y + h + 0.03, -S.inset - 0.3, 0.1);
    const p = (s: number, u: number, d: number) => fp(f, t + s * (w + 0.07), y + h + 0.03 + u, d), b = -S.inset - 0.45, u = 0.24;
    T.triW(p(-1, 0, 0.08), p(1, 0, 0.08), p(0, u, 0.08), f.u, [0, 1, 0], 0, 0, f.n);
    L.quadW(p(-1, 0, 0.1), p(0, u, 0.1), p(0, u, b), p(-1, 0, b), f.n, f.u, 0, 0, [-f.u[0], 1.8, -f.u[2]]);
    L.quadW(p(1, 0, 0.1), p(0, u, 0.1), p(0, u, b), p(1, 0, b), f.n, f.u, 0, 0, [f.u[0], 1.8, f.u[2]]);
  }
}
const centreHalf = (c: BCtx) => Math.min(1.7, c.front.len * 0.3);
const plain = (c: BCtx) => section(c.b).inset === section(c.b).half;
const slope = (form: 'gable' | 'hip'): Part => (c) => {
  if (old(c)) return english.parts.roof[form](c);
  if (!plain(c)) return broken(c, form);
  const S = section(c.b), pitch = S.rise / S.half;
  if (!isTwin(c.b)) return pitched(c, { form, pitch, over: c.feats.has('crenellated') ? -0.24 : 0.16, tile: tile(c), under: OAK });
  // between two towers the roof stops behind the screen with the rose
  pitched(c, { form, pitch, over: 0.12, tile: tile(c), under: OAK, rect: { x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z1 - 0.6, H: c.H } });
  const alongX = form === 'hip' && c.x1 - c.x0 >= c.z1 - c.z0;
  c.ridge = { y: c.H + S.top, alongX, a0: alongX ? c.x0 : c.z0, a1: alongX ? c.x1 : c.z1, cm: alongX ? (c.z0 + c.z1) / 2 : (c.x0 + c.x1) / 2 };
  c.roofTop = Math.max(c.roofTop, c.H + S.top);
};
const roof: StyleParts['roof'] = {
  gable: slope('gable'),
  hip: slope('hip'),
  shed: (c) => pitched(c, { form: 'shed', pitch: FR.shed.pitch, over: c.feats.has('crenellated') ? -0.24 : FR.shed.over, tile: tile(c), under: OAK }),
  flat: (c) => {
    flatRoof(c, LEAD, c.wall, LEAD, FR.parapet, FR.strip);
    if (c.b.kind !== 'landmark' && !c.feats.has('crenellated')) for (let t = 0.2; t < c.front.len; t += 0.3) fbox(surf(c, SHADE), c.front, t - 0.06, t + 0.06, c.H + 0.08, c.H + FR.parapet - 0.06, 0.04, 0.06); // balustrade
  },
  dome: (c) => {
    // a high drum with paired columns under a slate dome with gilt ribs
    flatRoof(c, LEAD, c.wall, LEAD, FR.dome.deck, FR.strip);
    const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2, r = Math.max(0.8, Math.min(c.x1 - c.x0, c.z1 - c.z0) * FR.dome.radius), y = c.H + FR.dome.drum, n = 12;
    ring(surf(c, c.wall), cx, cz, c.H, y, r - 0.06, n, false, Math.PI / n);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = a + Math.PI / n, q = (r - 0.06) * Math.cos(Math.PI / n);
      cylinder(surf(c, TRIM), null, cx + Math.cos(b) * (r + 0.02), cz + Math.sin(b) * (r + 0.02), c.H + 0.4, y - 0.1, 0.09, 6);
      if (r > 1.6) adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), [cx + Math.cos(a) * q, c.H + 1.0, cz + Math.sin(a) * q], [Math.cos(a), 0, Math.sin(a)], i % 2 ? 'en.louvre' : 'en.arch');
    }
    const top = dome(surf(c, tile(c)), cx, cz, y, r, FR.dome.point, 12, 5);
    for (let i = 0; i < n; i++) for (let k = 0; k < 8; k++) { // ribs
      const a = (i / n) * Math.PI * 2, P = (j: number): V3 => { const q = (j / 8) * (Math.PI / 2), d = r * 1.012 * Math.cos(q) * (1 - FR.dome.point * 0.18 * Math.sin(q) ** 3); return [cx + Math.cos(a) * d, y + (top - y) * Math.sin(q), cz + Math.sin(a) * d]; };
      const p = P(k), q = P(k + 1), w = 0.055 * (1 - k / 11), t: V3 = [-Math.sin(a) * w, 0, Math.cos(a) * w];
      surf(c, GILT).quad([p[0] - t[0], p[1], p[2] - t[2]], [p[0] + t[0], p[1], p[2] + t[2]], [q[0] + t[0], q[1], q[2] + t[2]], [q[0] - t[0], q[1], q[2] - t[2]], [[0, 0], [0.1, 0], [0.1, 0.4], [0, 0.4]], [Math.cos(a), 0.4, Math.sin(a)]);
    }
    c.roofTop = Math.max(c.roofTop, top);
  },
};

// ---------------- features and kinds ----------------
const features: StyleParts['features'] = {
  ...english.parts.features,
  belltower: () => {}, // frenchShape.ts pieces, drawn once in the kinds step
  chimney: () => {},
  balcony: (c) => english.parts.features.balcony(c),
  crenellated: (c) => crenellate(c, c.b.wall === 'timber' ? DRESSED : c.wall, 'square'),
};

/** centrepiece of a public building without pavilions: pilasters, a pediment, the arms */
function centre(c: BCtx): void {
  const f = c.front, t = f.len / 2, w = centreHalf(c);
  if (pavilionsOf(c.b).length || (c.b.roof === 'gable' && c.b.ridge === 'z') || c.feats.has('crenellated')) return;
  const y = c.b.roof === 'flat' || c.b.roof === 'dome' ? c.H - 0.4 : c.H;
  for (const s of [-1, 1]) fbox(surf(c, TRIM), f, t + s * w - 0.12, t + s * w + 0.12, c.base + (c.arcade > 0 ? c.fh : 0.36), y, 0, 0.09);
  pediment(c, f, t - w - 0.12, t + w + 0.12, y, w * 0.58, 0.24, TRIM);
  if (w > 1.2) wallDecal(c, f, t, y + 0.46, 'fr.arms', 0.24, true);
}
const lamp = (c: BCtx) => {
  const f = c.doorF, t = Math.max(0.3, c.doorT - 1.05), y = c.base + 2.0, p = fp(f, t, y, 0.34);
  fbox(c.K('iron'), f, t - 0.02, t + 0.02, y + 0.42, y + 0.46, 0, 0.42);
  box(c.K('lanternGlass'), [p[0] - 0.12, y + 0.1, p[2] - 0.12], [p[0] + 0.12, y + 0.38, p[2] + 0.12], { uv: 'decal' });
  box(c.K('lanternIron'), [p[0] - 0.15, y + 0.38, p[2] - 0.15], [p[0] + 0.15, y + 0.45, p[2] + 0.15]);
};
/** old timber houses take the English kit's last step whole (it draws their chimneys) */
const crown = (kind: BuildingKind, part?: Part): Part => (c) => { if (old(c)) return english.parts.kinds[kind](c); pieces(c); part?.(c); };
const kinds: StyleParts['kinds'] = {
  house: crown('house'),
  warehouse: crown('warehouse', (c) => {
    const f = c.front, t = f.len / 2, y = c.H - (c.ridge && !c.ridge.alongX ? -0.5 : 0.35);
    for (let k = 1; k < c.floors; k++) {
      const yb = c.base + k * c.fh + 0.12;
      fbox(surf(c, TRIM), f, t - 0.95, t + 0.95, yb - 0.12, yb, 0, 0.3, { skip: { bottom: false } });
      fbox(surf(c, OAK), f, t - 0.88, t + 0.88, yb, yb + 1.95, 0, 0.05);
      adecal(c.K('open', mul(PAINT[c.ch.accent], 1.2)), fp(f, t, yb + 0.94, 0.055), f.n, 'en.load');
    }
    fbox(surf(c, OAK), f, t - 0.09, t + 0.09, y - 0.09, y + 0.09, 0, 1.0);
    crates(c, f, [0.5, f.len - 0.5], 2);
  }),
  market: crown('market', centre),
  tavern: crown('tavern', (c) => { lamp(c); if (c.arcade === 0 && c.F.east !== c.doorF && !c.P.buildingAt(c.x1, c.z1 - 1)) barrels(c, c.F.east, [0.6]); }),
  shipyard: crown('shipyard', (c) => timberStack(c, c.F.east, c.F.east.len / 2)),
  harbor: crown('harbor', (c) => {
    centre(c);
    const r = c.ridge;
    if (!c.feats.has('belltower')) flagpole(c, (c.x0 + c.x1) / 2, r ? (r.alongX ? r.cm : c.z1 - 1) : c.z1 - 0.6, (r ? r.y : c.parapetTop) - 0.1, 2.6, c.P.port.flag);
  }),
  inn: crown('inn', lamp),
  bank: crown('bank', centre),
  shop: crown('shop'),
  guild: crown('guild', centre),
  palace: crown('palace', (c) => { centre(c); lamp(c); }),
  temple: crown('temple', (c) => {
    const r = c.ridge;
    if (r && !r.alongX && !c.feats.has('belltower')) for (const [w, a, b] of [[0.04, -0.05, 0.75], [0.2, 0.42, 0.5]]) box(c.K('iron'), [r.cm - w, r.y + a, c.z1 + 0.02], [r.cm + w, r.y + b, c.z1 + 0.1]);
  }),
  landmark: crown('landmark', (c) => {
    if (!c.feats.has('crenellated') || c.b.roof !== 'flat') return;
    for (const { x, z, r } of castleTowers(c.b)) for (let i = 0; i < 14; i++) { // corbels and slits
      const a = ((i + 0.5) / 14) * Math.PI * 2, y = c.parapetTop + 0.5, k = 0.09, d = r + 0.1;
      box(surf(c, SHADE), [x + Math.cos(a) * d - k, y - 0.32, z + Math.sin(a) * d - k], [x + Math.cos(a) * d + k, y, z + Math.sin(a) * d + k]);
      if (i === 2 || i === 4) for (const h of [0.35, 0.68]) adecal(c.K('open'), [x + Math.cos(a) * (r * 1.05), c.base + (c.H - c.base) * h, z + Math.sin(a) * (r * 1.05)], [Math.cos(a), 0, Math.sin(a)], 'ar.slit');
    }
    flagpole(c, (c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2, c.H + 0.5, 4.2, c.P.port.flag);
  }),
};

// ---------------- towers ----------------
function tower(c: BCtx, t: TowerPlan): void {
  const church = c.b.kind === 'temple';
  if (old(c) || c.b.wall === 'timber') c.wall = { mat: 'ashlar', tint: STONES[c.ch.tint] };
  walls(c, c.H);
  plinth(c, 0.45, SHADE);
  doorAt(c, c.doorF, c.doorT, { id: church ? 'fr.portal' : 'fr.door', frame: church ? undefined : TRIM, step: SHADE, tint: church ? WHITE : PAINT[3], pad: 0.08 });
  if (t.crown === 'battlements') {
    for (const f of seen(c)) for (let k = 1; k < c.floors; k++) windowAt(c, f, f.len / 2, c.base + k * c.fh + 1.1, { id: 'en.arch', lit: c.b.litWindows && c.r() < 0.5, frame: TRIM, pad: 0.06 });
    return battlements(c, c.wall, 'square', null, true);
  }
  for (let k = 1; k < c.floors; k++) band(c, c.base + k * c.fh - 0.07, 0.14, 0.08, TRIM);
  if (church) for (const f of seen(c)) for (const p of [0.16, f.len - 0.16]) fbox(surf(c, TRIM), f, p - 0.16, p + 0.16, c.base, c.H - 0.2, 0, 0.16);
  else quoins(c, DRESSED, c.base + 0.45, c.H - 0.2);
  for (const f of seen(c)) for (let k = 1; k < c.floors; k++) for (const v of bays(f.len, 1.9, 0.3)) {
    const y = c.base + k * c.fh + c.fh / 2;
    if (k === 1 && church && f === c.doorF) continue;
    if (k === c.floors - 1) adecal(c.K('open'), fp(f, v, y, 0), f.n, 'fr.louvre');
    else if (k === c.floors - 2) adecal(c.K('openLit'), fp(f, v, y, 0.03), f.n, 'en.clock');
    else windowAt(c, f, v, y, { id: church ? 'en.arch' : 'fr.winLow', lit: c.b.litWindows && c.r() < 0.5, frame: TRIM, pad: 0.06 });
  }
  if (t.x1 - t.x0 < c.x1 - c.x0 || t.z1 - t.z0 < c.z1 - c.z0) box(surf(c, LEAD), [c.x0, c.H - 0.05, c.z0], [c.x1, c.H, c.z1]);
  pieces(c);
}

const parts: StyleParts = {
  surfaces(b: Building, ch) {
    switch (b.wall) {
      case 'brick':
      case 'adobe':
        return { wall: { mat: 'enBrick', tint: BRICKS[ch.tint] }, trim: TRIM };
      case 'stone':
        return { wall: { mat: 'ashlar', tint: STONES[ch.tint] }, trim: TRIM };
      case 'plaster':
        return { wall: { mat: 'limewash', tint: LIMES[ch.tint] }, trim: TRIM };
      case 'whitewash':
        return { wall: { mat: 'limewash', tint: [1.02, 1.0, 0.94] }, trim: TRIM };
      case 'timber':
        return isOld(b) ? english.parts.surfaces(b, ch) : { wall: { mat: 'limewash', tint: LIMES[ch.tint] }, trim: TRIM };
    }
  },
  kindFeatures: { inn: ['sign'], market: ['arcade'] },
  prepare: frenchShape.prepare,
  shell,
  openings,
  roof,
  features,
  kinds,
  tower,
};

const WALLS: Surface = { mat: 'ashlar', tint: STONES[1] };
export const french: StyleKit = {
  ...english,
  id: 'french',
  parts,
  cityWall: (P, x, z, h) => curtainWall(P, x, z, h, WALLS, 'square'),
  tower: (P, x, z, h) => wallTower(P, x, z, h, WALLS, 'square'),
  balustrade: (P, x, z, h) => balustrade(P, x, z, h, { stone: DRESSED, infill: 'balusters' }),
  gate: (P, x, z, h) => gateArch(P, x, z, h, { mat: DRESSED, trim: TRIM, profile: 'round', height: 4.4, merlon: 'square', dress: (P2, f, tc, _hw, crownY, h2, back) => { if (!back) adecal(P2.K('ornament'), fp(f, tc, Math.min(crownY + 0.75, h2 + 3.6), 0.04), f.n, 'fr.arms'); } }),
  flag: 'flag.fr',
  shipFlag: 'flag.fr',
  treeSprite: (v) => treeOf(['broadleaf', 'poplar', 'broadleaf', 'poplar', 'broadleaf', 'pine'], v),
  wildTrees: ['broadleaf', 'poplar', 'broadleaf', 'poplar', 'broadleaf', 'pine'],
};
