// Italian style: Venice and Livorno about 1700.
// Tinted plaster over brick that the damp has eaten at the foot, white Istrian stone round every
// opening, low hipped roofs of orange tile. The variant's ornament bit picks the town: 1 = Venetian
// (pointed lights in groups, flared chimneys, sundecks), 0 = Livornese (square windows with green
// louvred shutters). A palace with an arcade is the Doge's palace, a domed church is St Mark's, a
// tower with a belfry is its campanile, a battlemented tower is the brick fort of Livorno.
//
// All of it is drawn from general knowledge of the buildings, not from surveys; proportions are
// squeezed to fit the grid. Roofs, domes and towers are listed in port/italianShape.ts.
import { ATLAS, ATLAS_H, ATLAS_W } from '../../../art/atlas';
import { type Geo, type Tint, type V3, box, cylinder, decalRect, norm } from '../../kit';
import type { Building, BuildingKind } from '../../layout';
import { IT, type ItRole, altanaRect, hasAltana, isColumn, isDoge, isLighthouse, italianShape } from '../../italianShape';
import type { Mass } from '../../shapes';
import { WHITE, adecal, asz, awning, band, barrels, bays, crates, doorAt, flagpole, flatRoof, hullFrame, mul, pitched, plinth, quoins, shipyardShed, signFace, surf, timberStack, towerPlan, walls, windowAt } from '../common';
import { type ArchProfile, type Face, archBay, archPoints, bx, facesOf, fbox, fp, fquad, merlons } from '../geom';
import { drawMasses } from '../massDraw';
import { SIGN_SWAY } from '../motion';
import { balustrade, curtainWall, gateArch, jars, wallTower } from '../props';
import type { BCtx, Part, StyleKit, StyleParts, Surface, TowerPlan } from '../types';
import { treeOf } from '../types';
import { iberian } from './iberian';

// ---------------- palette ----------------
/** red ochre, yellow ochre, pink, faded green */
const WASH: Tint[] = [[0.82, 0.34, 0.22], [1.06, 0.72, 0.34], [1.06, 0.66, 0.56], [0.6, 0.76, 0.56]];
const LIME: Tint[] = [[1, 0.98, 0.92], [1.02, 0.95, 0.84], [0.97, 0.97, 0.95], [1.02, 0.93, 0.86]];
const BRICKS: Tint[] = [[1.06, 0.92, 0.84], [1.12, 0.94, 0.8], [0.98, 0.86, 0.82], [1.1, 1.0, 0.86]];
const FORT: Surface = { mat: 'enBrick', tint: [1.12, 0.94, 0.82] };
const STONE: Surface = { mat: 'ashlar', tint: [1.08, 1.07, 1.04] };
/** Istrian stone in pieces too small to show joints */
const SMOOTH: Surface = { mat: 'limewash', tint: [1.0, 0.98, 0.92] };
const CREAM: Surface = { mat: 'limewash', tint: [1.0, 0.92, 0.82] };
const LEAD: Surface = { mat: 'screed', tint: [0.58, 0.68, 0.78] };
const COPPER: Surface = { mat: 'copper', tint: WHITE };
const GILT: Surface = { mat: 'limewash', tint: [1.15, 0.8, 0.22] };
const BRONZE: Surface = { mat: 'limewash', tint: [0.5, 0.4, 0.24] };
const TILE: Surface = { mat: 'canal', tint: [1.1, 1.08, 0.92] };
const WOOD: Surface = { mat: 'wood', tint: [0.62, 0.44, 0.3] };
const GREY: Surface = { mat: 'wood', tint: [0.86, 0.76, 0.64] };
/** coloured marble columns: grey, verd antique, red Verona, white */
const MARBLE: Surface[] = [{ mat: 'limewash', tint: [0.68, 0.7, 0.74] }, { mat: 'limewash', tint: [0.46, 0.62, 0.52] }, { mat: 'limewash', tint: [0.86, 0.52, 0.42] }, SMOOTH];
const PERSIANA: Tint[] = [[0.3, 0.62, 0.4], [0.26, 0.54, 0.42], [0.42, 0.66, 0.42], [0.3, 0.52, 0.34]];
/** door leaves: bottle green, walnut, oxblood, slate blue */
const LEAVES: Tint[] = [[0.5, 0.78, 0.56], [0.92, 0.66, 0.44], [0.9, 0.42, 0.36], [0.5, 0.64, 0.84]];

const tile = (c: BCtx): Surface => (c.b.roofTile === 'terracotta' ? TILE : c.b.roofTile === 'slate' ? { mat: 'slate', tint: [1.2, 1.12, 1.05] } : c.b.roofTile === 'glazed' ? { mat: 'glazed', tint: WHITE } : LEAD);
const deck = (c: BCtx): Surface => (c.b.roofTile === 'terracotta' ? { mat: 'pavers', tint: WHITE } : { mat: 'screed', tint: [0.94, 0.92, 0.88] });
const venetian = (c: BCtx) => c.ch.ornament === 1;
const plastered = (c: BCtx) => ['plaster', 'adobe', 'whitewash'].includes(c.b.wall);
const CIVIC: readonly BuildingKind[] = ['bank', 'guild', 'palace', 'harbor', 'market'];
const civic = (c: BCtx) => CIVIC.includes(c.b.kind);
const domed = (c: BCtx) => c.b.kind === 'temple' && c.b.roof === 'dome';
const lit = (c: BCtx) => c.b.litWindows && c.r() < 0.72;

// ---------------- small pieces ----------------
/** a repeating atlas tile laid over part of a wall, cropped at the edges */
function tiled(c: BCtx, f: Face, t0: number, t1: number, y0: number, y1: number, id: string, d = 0): void {
  const R = ATLAS[id], g = c.K('open'), w = R.w / 16, h = R.h / 16;
  for (let y = y0; y < y1 - 0.03; y += h) for (let t = t0; t < t1 - 0.03; t += w) {
    const pw = Math.max(1, Math.round(Math.min(w, t1 - t) * 16)), ph = Math.max(1, Math.round(Math.min(h, y1 - y) * 16));
    decalRect(g, fp(f, t + pw / 32, y + ph / 32, d), f.n, { x: R.x, y: R.y + R.h - ph, w: pw, h: ph }, ATLAS_W, ATLAS_H, false, 0.006);
  }
}

/** bays of an open front: a centre on the door if one fits, else the door moves to the nearest centre */
function bayCount(c: BCtx, want: number): number {
  const L = c.front.len;
  let n = Math.max(1, Math.round(L / want));
  if (c.doorF !== c.front) return n;
  const fits = (k: number) => Math.abs((((c.doorT * k) / L - 0.5) % 1 + 1) % 1) < 1e-6;
  for (const k of [n, n + 1, n - 1, n + 2, n - 2]) if (k >= 1 && L / k >= 1.35 && L / k <= 2.8 && fits(k)) { n = k; break; }
  c.doorT = (Math.min(n - 1, Math.max(0, Math.floor((c.doorT * n) / L))) + 0.5) * (L / n);
  return n;
}

interface Row { y0: number; y1: number; n: number; profile: ArchProfile; r: number; wall: Surface; thick?: number; column?: (i: number) => Surface }
/** a row of arches on round columns across the front; returns the bay centres */
function loggia(c: BCtx, o: Row): number[] {
  const f = c.front, w = f.len / o.n, hw = w / 2 - o.r * 1.15, th = o.thick ?? 0.34, pts = archPoints(o.profile, hw), rise = pts[pts.length - 1][1];
  const spring = Math.max(o.y0 + 0.5, Math.min(o.y1 - rise - 0.16, o.y0 + Math.max(1.35, (o.y1 - o.y0) * 0.62))), W = surf(c, o.wall), T = surf(c, SMOOTH), out: number[] = [];
  for (let i = 0; i < o.n; i++) {
    const tc = (i + 0.5) * w;
    out.push(tc);
    archBay(W, T, f, tc, hw, w / 2, spring, o.y1, -th, 0.02, o.profile, c.base);
    // raised white moulding round the arch
    for (const s of [-1, 1]) for (let k = 0; k < pts.length - 1; k++) {
      const [a, b] = [pts[k], pts[k + 1]], g = 1 + 0.1 / hw, P = (p: [number, number], m: number): V3 => fp(f, tc + s * p[0] * m, spring + p[1] * m, 0.045);
      T.quadW(P(a, 1), P(b, 1), P(b, g), P(a, g), f.u, [0, 1, 0], 0, 0, f.n);
    }
  }
  for (let i = 0; i <= o.n; i++) {
    const t = i * w;
    if (i === 0 || i === o.n) {
      const a = i === 0 ? 0 : t - o.r * 1.15, b = i === 0 ? o.r * 1.15 : t;
      fbox(surf(c, STONE), f, a, b, o.y0 - (o.y0 <= c.base ? 0.3 : 0), spring, -th, 0.02, { v0: c.base });
      fbox(T, f, a - 0.02, b + 0.02, spring - 0.14, spring, -th, 0.07);
      continue;
    }
    const p = fp(f, t, 0, 0.02 - th / 2), q = o.r;
    cylinder(surf(c, o.column?.(i) ?? SMOOTH), null, p[0], p[2], o.y0, spring - 0.12, q * 0.86, 8);
    fbox(T, f, t - q * 1.15, t + q * 1.15, spring - 0.14, spring, -th, 0.06, { skip: { bottom: false } });
    fbox(T, f, t - q, t + q, spring - 0.24, spring - 0.14, -th + 0.05, 0.02);
    fbox(T, f, t - q * 1.2, t + q * 1.2, o.y0, o.y0 + 0.12, -th - 0.02, 0.04);
  }
  return out;
}

/** white balustrade along a face at depth d (its outer side) */
function balusters(c: BCtx, f: Face, t0: number, t1: number, y: number, d: number, h = 0.52): void {
  const T = surf(c, SMOOTH), n = Math.max(2, Math.round((t1 - t0) / 0.19));
  fbox(T, f, t0, t1, y, y + 0.07, d - 0.12, d);
  fbox(T, f, t0 - 0.02, t1 + 0.02, y + h - 0.09, y + h, d - 0.14, d + 0.02, { skip: { bottom: false } });
  for (let i = 0; i <= n; i++) { const t = t0 + 0.045 + (i * (t1 - t0 - 0.09)) / n, e = i === 0 || i === n ? 0.06 : 0.04; fbox(T, f, t - e, t + e, y + 0.07, y + h - 0.09, d - 0.1, d - 0.02, { skip: { top: true, bottom: true } }); }
}
function stoneBalcony(c: BCtx, f: Face, t0: number, t1: number, y: number, d = 0.5): void {
  const T = surf(c, SMOOTH);
  fbox(T, f, t0, t1, y - 0.13, y, 0, d, { skip: { bottom: false } });
  for (const t of [t0 + 0.16, t1 - 0.16]) { fbox(T, f, t - 0.07, t + 0.07, y - 0.36, y - 0.13, 0, d * 0.75, { skip: { bottom: false } }); fbox(T, f, t - 0.06, t + 0.06, y - 0.52, y - 0.36, 0, d * 0.38, { skip: { bottom: false } }); }
  balusters(c, f, t0 + 0.03, t1 - 0.03, y, d);
  for (const t of [t0 + 0.08, t1 - 0.08]) { fbox(T, f, t - 0.06, t + 0.06, y, y + 0.5, 0, d - 0.1); }
}

/** a low triangular gable standing on a face, d deep */
function pediment(c: BCtx, f: Face, t0: number, t1: number, y: number, h: number, d: number, back = 0.005): void {
  const T = surf(c, SMOOTH), m = (t0 + t1) / 2, k = 0.16;
  surf(c, STONE).triW(fp(f, t0, y, d - 0.07), fp(f, t1, y, d - 0.07), fp(f, m, y + h, d - 0.07), f.u, [0, 1, 0], 0, 0, f.n);
  for (const [a, s] of [[t0 - 0.06, -1], [t1 + 0.06, 1]] as const) {
    const up = (v: V3): V3 => [v[0], v[1] + k, v[2]], p = fp(f, a, y, d + 0.05), q = fp(f, m, y + h, d + 0.05), p2 = fp(f, a, y, back), q2 = fp(f, m, y + h, back);
    T.quad(p, q, up(q), up(p), [[0, 0], [1.5, 0], [1.5, k], [0, k]], f.n);
    T.quad(up(p), up(q), up(q2), up(p2), [[0, 0], [1.5, 0], [1.5, d], [0, d]], [f.u[0] * s * h, (t1 - t0) / 2, f.u[2] * s * h]);
    T.quad(p, up(p), up(p2), p2, [[0, 0], [k, 0], [k, d], [0, d]], [f.u[0] * s, 0, f.u[2] * s]);
  }
}
/** a pale stone figure for skylines */
function statue(c: BCtx, x: number, y: number, z: number, k = 1): void {
  const T = surf(c, SMOOTH);
  box(T, [x - 0.12 * k, y, z - 0.12 * k], [x + 0.12 * k, y + 0.14 * k, z + 0.12 * k]);
  box(T, [x - 0.08 * k, y + 0.14 * k, z - 0.07 * k], [x + 0.08 * k, y + 0.6 * k, z + 0.07 * k]);
  box(T, [x - 0.05 * k, y + 0.6 * k, z - 0.05 * k], [x + 0.05 * k, y + 0.74 * k, z + 0.05 * k]);
}
/** a stone lion sitting on a plinth, looking along +n */
function sittingLion(c: BCtx, f: Face, t: number, d: number): void {
  const T = surf(c, { mat: 'limewash', tint: [0.86, 0.82, 0.72] }), M = surf(c, { mat: 'limewash', tint: [0.7, 0.62, 0.48] }), y = c.base + 0.28;
  fbox(surf(c, STONE), f, t - 0.25, t + 0.25, c.base - 0.2, y, d - 0.75, d, { shadeBottom: 0.7 });
  fbox(T, f, t - 0.17, t + 0.17, y, y + 0.36, d - 0.68, d - 0.2); // haunches
  fbox(T, f, t - 0.13, t + 0.13, y + 0.1, y + 0.62, d - 0.4, d - 0.16); // chest
  for (const s of [-0.09, 0.09]) { fbox(T, f, t + s - 0.045, t + s + 0.045, y, y + 0.4, d - 0.18, d - 0.08); fbox(T, f, t + s - 0.05, t + s + 0.05, y, y + 0.08, d - 0.1, d - 0.01); }
  fbox(M, f, t - 0.19, t + 0.19, y + 0.5, y + 0.9, d - 0.42, d - 0.14); // mane
  fbox(T, f, t - 0.11, t + 0.11, y + 0.56, y + 0.82, d - 0.14, d - 0.05); // face
  fbox(M, f, t - 0.05, t + 0.05, y + 0.56, y + 0.66, d - 0.05, d + 0.01); // muzzle
}
/** the wall's foot spreads outwards */
function talus(c: BCtx, s: Surface, h: number, o: number): void {
  const g = surf(c, s);
  for (const f of Object.values(c.F)) g.quadW(fp(f, -o, c.base - 0.3, o), fp(f, f.len + o, c.base - 0.3, o), fp(f, f.len, c.base + h, 0.02), fp(f, 0, c.base + h, 0.02), f.u, [0, 1, 0], 0, c.base, [f.n[0], o / h, f.n[2]], [0.6, 0.6, 1, 1]);
}
/** swallow-tailed battlements along a line */
function swallowtails(g: Geo, p: V3, q: V3, y: number, t: number, h: number): void {
  const len = Math.hypot(q[0] - p[0], q[2] - p[2]), w = 0.44, n = Math.max(2, Math.round((len - w) / 0.82) + 1), ux = (q[0] - p[0]) / len, uz = (q[2] - p[2]) / len;
  for (let i = 0; i < n; i++) {
    const a = (i * (len - w)) / (n - 1);
    const put = (s0: number, s1: number, y0: number, y1: number) => bx(g, [p[0] + ux * (a + s0) - uz * (t / 2), y0, p[2] + uz * (a + s0) - ux * (t / 2)], [p[0] + ux * (a + s1) + uz * (t / 2), y1, p[2] + uz * (a + s1) + ux * (t / 2)]);
    put(0, w, y, y + h * 0.55);
    put(0, 0.155, y + h * 0.55, y + h);
    put(w - 0.155, w, y + h * 0.55, y + h);
  }
}
function signBoard(c: BCtx, id: string): void {
  const { w, h } = asz(id), y = Math.min(c.base + c.fh + 0.2, c.H - 0.2), sf = signFace(c), B = c.K('iron');
  const f = sf ?? c.front, t = sf ? 0.32 : Math.min(f.len - w / 2 - 0.3, f.len * 0.25 + 0.3);
  const ctr = sf ? fp(f, t, y - 0.12 - h / 2, 0.15 + w / 2) : fp(f, t, y - 0.06 - h / 2, 0.3);
  if (sf) fbox(B, f, t - 0.03, t + 0.03, y - 0.05, y + 0.02, 0, w + 0.25);
  else fbox(B, f, t - w / 2, t + w / 2, y - 0.04, y + 0.02, 0, 0.35);
  c.P.kit.animated({ kind: 'sway', pivot: [ctr[0], y - 0.05, ctr[2]], axis: norm([f.n[0] + (sf ? 0 : 0.6), 0, f.n[2] + (sf ? 0.9 : 0)]), amplitude: SIGN_SWAY, frequency: 0.3, followsWind: true }, () => {
    for (const s of [1, -1]) adecal(c.K('ornament'), ctr, [0, 0, s], id, s < 0, 0.012);
  });
}
const lamp = (c: BCtx) => {
  const f = c.doorF, t = Math.max(0.3, c.doorT - 0.95), y = c.base + 2.0, d = f === c.front ? -c.arcade : 0;
  if (d < 0) return;
  fbox(c.K('iron'), f, t - 0.02, t + 0.02, y + 0.42, y + 0.46, 0, 0.42);
  const p = fp(f, t, y, 0.34);
  box(c.K('lanternGlass'), [p[0] - 0.12, y + 0.1, p[2] - 0.12], [p[0] + 0.12, y + 0.38, p[2] + 0.12], { uv: 'decal' });
  box(c.K('lanternIron'), [p[0] - 0.15, y + 0.38, p[2] - 0.15], [p[0] + 0.15, y + 0.45, p[2] + 0.15]);
};

// ---------------- masses ----------------
const roles = (c: BCtx): Record<ItRole, Surface> => ({ brick: c.b.wall === 'stone' ? STONE : FORT, stone: SMOOTH, trim: SMOOTH, lead: LEAD, copper: COPPER, gilt: GILT, stack: c.b.wall === 'brick' ? c.wall : plastered(c) ? { mat: 'limewash', tint: mul(c.wall.tint, 0.96) } : FORT, pot: { mat: 'enBrick', tint: [1.3, 0.92, 0.7] }, wood: GREY, tile: TILE, white: { mat: 'limewash', tint: [1.04, 1.03, 1.0] }, bronze: BRONZE, plaque: SMOOTH });
const masses = (c: BCtx): Mass[] => italianShape.masses(c.b, c.ch, towerPlan(c), c.base);

/** Draws the pieces of italianShape.ts, then their windows, mouldings and railings on the same numbers. */
function drawPieces(c: BCtx): void {
  const list = masses(c), T = surf(c, SMOOTH), I = c.K('iron');
  drawMasses(c, list, roles(c) as Record<string, Surface>);
  const tower = towerPlan(c), light = isLighthouse(c.b) && !!tower;
  for (const m of list) {
    const F = m.t === 'box' ? facesOf(m.x0, m.z0, m.x1, m.z1) : null;
    if (m.t === 'box' && F) {
      const w = m.x1 - m.x0, h = m.y1 - m.y0;
      if (m.role === 'stone') for (const f of Object.values(F)) { // bell chamber
        const n = Math.max(1, Math.floor((w - 0.1) / 0.74)), sp = n > 1 ? (w - 0.16) / n : 0, big = h >= 1.3;
        for (let i = 0; i < n; i++) adecal(c.K('open'), fp(f, w / 2 + (i - (n - 1) / 2) * sp, (m.y0 + m.y1) / 2, 0), f.n, big ? 'it.belfry' : 'ib.belfry');
      } else if (m.role === 'brick' && h > 3) shaftDress(c, F, m.y0 + 0.3, m.y1);
      else if (m.role === 'brick' && w > 1.8 && h > 0.7) adecal(c.K('open'), fp(F.south, w / 2, (m.y0 + m.y1) / 2, 0), F.south.n, 'it.lion', false, 0.02);
      else if (m.role === 'gilt') { const x = (m.x0 + m.x1) / 2, z = (m.z0 + m.z1) / 2; box(surf(c, GILT), [x - 0.2, m.y1 - 0.12, z - 0.03], [x + 0.2, m.y1 + 0.02, z + 0.03], { skip: { bottom: false } }); box(surf(c, GILT), [x - 0.05, m.y1, z - 0.05], [x + 0.05, m.y1 + 0.12, z + 0.05]); }
      else if (m.role === 'plaque') {
        const f = F.south;
        adecal(c.K('open'), fp(f, w / 2, m.y0 + h * 0.52, 0), f.n, 'it.lion');
        fbox(T, f, -0.08, w + 0.08, m.y1 - 0.02, m.y1 + 0.08, -0.32, 0.08, { skip: { bottom: false } });
        fbox(T, f, w * 0.3, w * 0.7, m.y1 + 0.08, m.y1 + 0.2, -0.28, 0.04);
        for (const s of [-1, 1]) for (let k = 0; k < 3; k++) fbox(T, f, w / 2 + s * (w / 2 + 0.02 + k * 0.17), w / 2 + s * (w / 2 + 0.19 + k * 0.17), m.y0, m.y0 + 1.0 - k * 0.34, -0.28, -0.02); // scrolls
      } else if (m.role === 'pot') c.P.kit.emit({ at: [(m.x0 + m.x1) / 2, m.y1 + 0.1, (m.z0 + m.z1) / 2], kind: 'smoke', rate: 3 });
    } else if (m.t === 'drum') {
      const h = m.y1 - m.y0;
      if (m.role === 'pot') c.P.kit.emit({ at: [m.x, m.y1 + 0.1, m.z], kind: 'smoke', rate: 3 });
      else if (m.role === 'stone' && light) { // the lamp room
        cylinder(c.K('lanternGlass'), null, m.x, m.z, m.y0 + 0.12, m.y1 - 0.06, m.r0 + 0.03, 8);
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = m.r0 + 0.04; box(I, [m.x + Math.cos(a) * r - 0.025, m.y0, m.z + Math.sin(a) * r - 0.025], [m.x + Math.cos(a) * r + 0.025, m.y1, m.z + Math.sin(a) * r + 0.025]); }
      } else if (m.role === 'stone' && m.seg > 8) {
        const R = m.r0 * Math.cos(Math.PI / m.seg), id = h > 1.0 ? 'ib.winArch' : 'ar.win';
        if (h > 0.55) for (let i = 0; i < m.seg; i += Math.max(1, Math.ceil((0.72 * m.seg) / (2 * Math.PI * m.r0)))) { const a = ((i + 1) / m.seg) * Math.PI * 2; if (Math.sin(a) > -0.3) adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), [m.x + Math.cos(a) * R, (m.y0 + m.y1) / 2 + 0.03, m.z + Math.sin(a) * R], [Math.cos(a), 0, Math.sin(a)], id); }
      } else if (m.role === 'white') {
        for (let y = m.y0 + 1.6; y < m.y1 - 0.8; y += 1.8) { const r = m.r0 + ((m.r1 - m.r0) * (y - m.y0)) / h, k = Math.cos(Math.PI / m.seg); adecal(c.K('openLit'), [m.x, y, m.z + r * k], [0, 0, 1], 'ar.win', false, 0.04); }
      } else if (m.role === 'trim' && light && m.r1 >= 0.42 * (tower?.side ?? 0)) { // gallery rails
        const n = m.seg, R = m.r1 - 0.06, g = c.K('railing');
        for (let i = 0; i < n; i++) { const a = [i, i + 1].map((k) => (k / n) * Math.PI * 2 + Math.PI / n), P = (k: number, y: number): V3 => [m.x + Math.cos(a[k]) * R, y, m.z + Math.sin(a[k]) * R]; g.quad(P(0, m.y1), P(1, m.y1), P(1, m.y1 + 0.5), P(0, m.y1 + 0.5), [[0, 0], [0.75, 0], [0.75, 0.75], [0, 0.75]], [Math.cos((a[0] + a[1]) / 2), 0, Math.sin((a[0] + a[1]) / 2)]); }
      }
    } else if (m.t === 'dome' && (m.role === 'gilt' || (light && m.role === 'lead'))) {
      const y = m.y0 + m.r * (1 + m.point * 0.45), k = Math.max(0.6, m.r * 2.2);
      box(I, [m.x - 0.03, y - 0.05, m.z - 0.03], [m.x + 0.03, y + k, m.z + 0.03]);
      if (!light) box(surf(c, GILT), [m.x - k * 0.25, y + k * 0.6, m.z - 0.025], [m.x + k * 0.25, y + k * 0.7, m.z + 0.025]);
    }
  }
  if (!tower && hasAltana(c.b, c.ch)) {
    const s = altanaRect(c.b), y = c.roofTop, W = surf(c, GREY), dk = list.find((m) => m.role === 'wood');
    const d = dk ? dk.y0 : y;
    for (const x of [s.x0 + 0.05, (s.x0 + s.x1) / 2, s.x1 - 0.05]) for (const z of [s.z0 + 0.05, s.z1 - 0.05]) box(W, [x - 0.045, c.H + 0.2, z - 0.045], [x + 0.045, d + 0.62, z + 0.045]);
    for (const f of Object.values(facesOf(s.x0, s.z0, s.x1, s.z1))) for (const k of [0.34, 0.58]) fbox(W, f, 0, f.len, d + k, d + k + 0.05, -0.07, -0.02, { skip: { bottom: false } });
  }
}

/** a bell tower's shaft: brick strips running up to a row of little arches, slit windows */
function shaftDress(c: BCtx, F: Record<string, Face>, y0: number, y1: number): void {
  const S = surf(c, roles(c).brick);
  for (const f of [F.south, F.east, F.west]) {
    const n = f.len >= 2.6 ? 3 : 2;
    for (let i = 0; i <= n; i++) { const t = 0.13 + (i * (f.len - 0.26)) / n; fbox(S, f, t - 0.13, t + 0.13, y0, y1 - 0.14, 0, 0.07, { v0: c.base }); }
    fbox(S, f, 0, f.len, y1 - 0.5, y1 - 0.14, 0, 0.07, { v0: c.base, skip: { bottom: false } });
    for (let k = 0, y = y0 + 2; y < y1 - 1.2; y += 1.9, k++) adecal(c.K('open'), fp(f, ((k % n) + 0.5) * (f.len / n), y, 0), f.n, 'ar.slit');
  }
}

// ---------------- shell ----------------
const eaves = (c: BCtx) => {
  if (c.b.roof === 'dome' || c.b.roof === 'shed' || c.feats.has('crenellated') || c.b.kind === 'landmark') return;
  const T = surf(c, SMOOTH), y = c.b.roof === 'flat' ? c.H : c.H - 0.14;
  for (const f of Object.values(c.F)) {
    if (c.b.roof === 'gable' && (c.b.ridge === 'x') !== (f === c.F.south || f === c.F.north)) continue;
    fbox(T, f, -0.02, f.len + 0.02, y - 0.12, y, 0, 0.18, { skip: { bottom: false } });
    if (f !== c.F.north) for (let t = 0.14; t < f.len; t += 0.36) fbox(T, f, t - 0.06, t + 0.06, y - 0.28, y - 0.12, 0, 0.13, { skip: { bottom: false } });
  }
};

/** patches where the damp has taken the plaster off */
function damp(c: BCtx): void {
  if (!plastered(c)) return;
  const shopfront = c.arcade > 0 || c.b.kind === 'shop' || c.b.kind === 'tavern', y0 = c.base + 0.34;
  for (const f of [c.F.south, c.F.east, c.F.west]) {
    const ids = ['it.peel0', 'it.peel1', 'it.peel2'];
    if (f !== c.front || !shopfront) for (let t = 0.2 + c.r() * 0.9; t < f.len - 1.4; t += 2 + c.r() * 1.8) { const id = ids[Math.floor(c.r() * 3)], { w, h } = asz(id); if (t + w < f.len) adecal(c.K('open'), fp(f, t + w / 2, y0 + h / 2, 0), f.n, id, c.r() < 0.5, 0.012); }
    if (c.floors > 1 && f.len > 3 && c.r() < 0.4) adecal(c.K('open'), fp(f, c.r() < 0.5 ? 0.72 : f.len - 0.72, c.base + c.fh + 0.42, 0), f.n, 'it.peel2', false, 0.012);
  }
}

const recess = (c: BCtx) => Math.min(1, c.z1 - c.z0 - 1 >= 1 ? 1 : 0.6);
const shell: Part = (c) => {
  const kind = c.b.kind;
  if (kind === 'shipyard') return arsenal(c);
  if (isColumn(c.b)) return column(c);
  if (isDoge(c.b)) return dogeWalls(c);
  if (domed(c)) return marcoWalls(c);
  if (kind === 'landmark' && c.feats.has('crenellated')) return fortWalls(c);
  if (c.feats.has('arcade')) c.arcade = recess(c);
  walls(c, c.H, c.b.wall === 'timber' || kind === 'bank' ? STONE : undefined);
  plinth(c, 0.34, STONE);
  if (kind === 'temple') { if (c.arcade > 0) c.arcadeCols.push(...loggia(c, { y0: c.base, y1: c.base + c.fh, n: Math.max(1, 2 * Math.round((c.front.len / 2.1 - 1) / 2) + 1), profile: 'round', r: 0.2, wall: STONE })); eaves(c); return templeFront(c); }
  if (c.b.wall === 'timber') {
    // a boarded upper house on a stone ground floor
    const T = surf(c, WOOD);
    for (const f of [c.F.south, c.F.east, c.F.west]) { for (const t of [0.09, f.len - 0.09]) fbox(T, f, t - 0.09, t + 0.09, c.base + c.fh, c.H - 0.1, 0, 0.05); for (let k = 1; k < c.floors; k++) fbox(T, f, 0, f.len, c.base + k * c.fh - 0.08, c.base + k * c.fh + 0.08, 0, 0.09); }
  } else {
    if (civic(c) || c.b.wall === 'brick' || kind === 'inn') quoins(c, STONE, c.base + 0.34, c.H - 0.28);
    for (let k = 1; k < c.floors; k++) if (civic(c) || k === 1 || c.ch.rhythm) band(c, c.base + k * c.fh - 0.05, 0.11, 0.05, SMOOTH);
  }
  eaves(c);
  if (c.arcade > 0) c.arcadeCols.push(...loggia(c, { y0: c.base, y1: c.base + c.fh, n: bayCount(c, 1.9), profile: 'round', r: 0.2, wall: c.b.wall === 'timber' ? STONE : civic(c) ? STONE : c.wall }));
  damp(c);
};

/** The Doge's palace: two white arcades, the upper one twice as close-set, under a pink and white wall. */
function dogeWalls(c: BCtx): void {
  const f = c.front, rec = recess(c), L = Math.max(1, Math.min(2, c.floors - 1)), g1 = c.base + c.fh, gL = c.base + L * c.fh, W = surf(c, STONE), T = surf(c, SMOOTH);
  c.arcade = rec;
  c.wall = CREAM;
  for (const s of Object.values(c.F)) {
    if (s !== f) fquad(W, s, 0, s.len, c.base - 0.3, gL, 0, c.base, 0.62, 1);
    if (gL < c.H) { fquad(surf(c, CREAM), s, 0, s.len, gL, c.H, 0, c.base); if (s !== c.F.north) tiled(c, s, 0, s.len, gL + 0.1, c.H, 'it.lozenge'); }
  }
  fquad(W, f, 0, f.len, c.base - 0.3, gL, -rec, c.base, 0.5, 0.74);
  for (let k = 1; k <= L; k++) { const y = c.base + k * c.fh; if (y < c.H + 0.01) fbox(T, f, 0, f.len, y - 0.14, y, -rec, 0.02, { skip: { bottom: false } }); }
  box(surf(c, { mat: 'pavers', tint: WHITE }), [c.x0, c.base - 0.02, c.z1 - rec], [c.x1, c.base + 0.02, c.z1]);
  const n = bayCount(c, 2.0);
  c.arcadeCols.push(...loggia(c, { y0: c.base, y1: g1, n, profile: 'pointed', r: 0.21, wall: STONE }));
  fbox(T, f, -0.05, f.len + 0.05, g1 - 0.08, g1 + 0.06, 0, 0.12, { skip: { bottom: false } });
  if (L === 2) {
    loggia(c, { y0: g1, y1: gL, n: n * 2, profile: 'pointed', r: 0.11, wall: STONE, thick: 0.24 });
    for (let i = 1; i < n * 2; i++) adecal(c.K('open'), fp(f, (i * f.len) / (n * 2), gL - 0.45, 0.03), f.n, 'it.quatrefoil');
    balusters(c, f, 0.1, f.len - 0.1, g1 + 0.04, 0, 0.46);
  }
  for (const s of [c.F.south, c.F.east, c.F.west]) fbox(T, s, -0.06, s.len + 0.06, gL - 0.08, gL + 0.1, 0, 0.12, { skip: { bottom: false } });
  // thin twisted columns up the corners
  for (const x of [c.x0, c.x1]) cylinder(T, T, x, c.z1, gL + 0.1, c.H + 0.1, 0.13, 8);
}

/** St Mark's: a row of deep round doorways, a terrace, mosaic lunettes under ogee gables. */
function marcoWalls(c: BCtx): void {
  const f = c.front, W = f.len, n = W >= 10.5 ? 5 : W >= 6.6 ? 3 : 1, bay = W / n, g1 = c.floors > 1 ? c.base + c.fh : Math.min(c.H - 0.4, c.base + Math.max(2.9, (c.H - c.base) * 0.62)), T = surf(c, SMOOTH), S = surf(c, c.wall);
  c.arcade = 0.4;
  c.doorT = c.doorF === f ? W / 2 : c.doorT;
  for (const s of Object.values(c.F)) if (s !== f) fquad(S, s, 0, s.len, c.base - 0.3, c.H, 0, c.base, 0.62, 1);
  fquad(S, f, 0, W, c.base - 0.3, g1, -0.4, c.base, 0.55, 0.85);
  fquad(S, f, 0, W, g1, c.H, 0, c.base);
  plinth(c, 0.3, STONE, 0.04);
  const cs = loggia(c, { y0: c.base, y1: g1, n, profile: 'round', r: Math.min(0.3, bay * 0.13), wall: c.wall, thick: 0.4, column: (i) => MARBLE[i % 4] });
  c.arcadeCols.push(...cs);
  for (const t of cs) adecal(c.K('openLit'), fp(f, t, c.base + 1.33, -0.4), f.n, 'it.marco');
  if (c.doorF !== f) doorAt(c, c.doorF, c.doorT, { id: 'it.door', frame: SMOOTH, step: SMOOTH, tint: LEAVES[1], pad: 0.07 });
  // a second, slimmer order in front of the piers
  for (let i = 0; i <= n; i++) for (const s of [-0.17, 0.17]) { const t = Math.max(0.1, Math.min(W - 0.1, i * bay + s)), p = fp(f, t, 0, 0.14); cylinder(surf(c, MARBLE[(i + (s > 0 ? 1 : 2)) % 4]), T, p[0], p[2], c.base, g1 - 0.35, 0.085, 8); }
  for (let i = 0; i <= n; i++) { const t = i * bay; fbox(T, f, Math.max(-0.02, t - 0.3), Math.min(W + 0.02, t + 0.3), g1 - 0.37, g1 - 0.12, 0, 0.26, { skip: { bottom: false } }); }
  fbox(T, f, -0.06, W + 0.06, g1 - 0.12, g1 + 0.02, -0.02, 0.32, { skip: { bottom: false } });
  balusters(c, f, 0, W, g1 + 0.02, 0.3, 0.42);
  // four bronze horses over the middle door
  if (n > 1) for (const k of [-0.75, -0.27, 0.27, 0.75]) {
    const B = surf(c, { mat: 'limewash', tint: [0.78, 0.52, 0.2] }), s = Math.sign(k), t = W / 2 + k, y = g1 + 0.44;
    const part = (a: number, b: number, y0: number, y1: number) => fbox(B, f, Math.min(t + s * a, t + s * b), Math.max(t + s * a, t + s * b), y + y0, y + y1, 0.12, 0.24, { skip: { bottom: false } });
    part(-0.17, 0.13, 0.2, 0.38);
    part(0.07, 0.17, 0.3, 0.58);
    part(0.09, 0.25, 0.5, 0.6);
    for (const l of [-0.16, -0.08, 0.02, 0.1]) part(l, l + 0.045, -0.42, 0.2);
    part(-0.23, -0.17, 0.12, 0.34);
  }
  // upper lunettes and their gables
  const up = c.H - g1, y0 = Math.max(g1 + 0.45, c.H - 1.45);
  for (const [i, t] of cs.entries()) {
    const mid = i === (n - 1) / 2, hw = Math.min(bay / 2 - 0.16, mid ? 1.35 : 1.15);
    if (up > 1.0) adecal(c.K('openLit'), fp(f, t, y0 + (mid ? 0.63 : 0.5), 0.05), f.n, mid && hw > 1.2 ? 'it.thermal' : 'it.lunette', false, 0.03);
    ogeeGable(c, f, t, c.H - 0.12, hw, 1.25);
  }
  for (let i = 0; i <= n; i++) {
    const t = Math.max(0.16, Math.min(W - 0.16, i * bay));
    fbox(T, f, t - 0.13, t + 0.13, g1 + 0.4, c.H + 0.5, 0, 0.12);
    fbox(T, f, t - 0.16, t + 0.16, c.H + 0.5, c.H + 0.62, -0.18, 0.14);
    const p = fp(f, t, 0, -0.02);
    merlons(T, [p[0] - 0.11, 0, p[2]], [p[0] + 0.12, 0, p[2]], c.H + 0.62, 0.22, 0.22, 0.72, 'pointed');
  }
  for (const s of [c.F.east, c.F.west]) { fbox(T, s, 0, s.len, g1 - 0.1, g1 + 0.06, 0, 0.12); fbox(T, s, 0, s.len, c.H - 0.2, c.H - 0.04, 0, 0.1); }
}
/** a leaf-shaped gable: flat stone front with a white edge and a finial */
function ogeeGable(c: BCtx, f: Face, t: number, y: number, hw: number, h: number): void {
  const pr: [number, number][] = [[1, 0], [0.97, 0.22], [0.84, 0.42], [0.6, 0.58], [0.34, 0.69], [0.14, 0.82], [0.03, 1]];
  const S = surf(c, SMOOTH), G = surf(c, { mat: 'limewash', tint: [0.42, 0.52, 0.72] }), P = (k: number, s: number, m: number, d: number): V3 => fp(f, t + s * pr[k][0] * hw * m, y + pr[k][1] * h * m, d);
  for (let k = 0; k < pr.length - 1; k++) {
    G.quadW(P(k, -1, 0.9, 0.03), P(k, 1, 0.9, 0.03), P(k + 1, 1, 0.9, 0.03), P(k + 1, -1, 0.9, 0.03), f.u, [0, 1, 0], 0, 0, f.n);
    S.quadW(P(k, -1, 1, -0.16), P(k, 1, 1, -0.16), P(k + 1, 1, 1, -0.16), P(k + 1, -1, 1, -0.16), f.u, [0, 1, 0], 0, 0, [-f.n[0], 0, -f.n[2]]);
    for (const s of [-1, 1]) {
      S.quadW(P(k, s, 0.86, 0.06), P(k, s, 1, 0.06), P(k + 1, s, 1, 0.06), P(k + 1, s, 0.86, 0.06), f.u, [0, 1, 0], 0, 0, f.n);
      const dy = (pr[k + 1][1] - pr[k][1]) * h, dx = (pr[k][0] - pr[k + 1][0]) * hw;
      S.quadW(P(k, s, 1, 0.06), P(k, s, 1, -0.16), P(k + 1, s, 1, -0.16), P(k + 1, s, 1, 0.06), f.n, [0, 1, 0], 0, 0, [f.u[0] * s * dy, dx, f.u[2] * s * dy]);
    }
  }
  const p = fp(f, t, y + h * 0.55, 0.03);
  adecal(c.K('open'), p, f.n, 'it.quatrefoil');
  const q = fp(f, t, y + h, -0.05);
  box(surf(c, GILT), [q[0] - 0.05, q[1] - 0.05, q[2] - 0.05], [q[0] + 0.05, q[1] + 0.28, q[2] + 0.05]);
}

/** A stone church front: giant half-columns, an entablature, a pediment with figures. */
function templeFront(c: BCtx): void {
  const f = c.front, L = f.len, m = L / 2, y0 = c.arcade > 0 ? c.base + c.fh : c.base - 0.3, T = surf(c, SMOOTH), gable = c.b.roof === 'gable';
  if (c.doorF === f) c.doorT = m;
  const yb = c.arcade > 0 ? c.base + c.fh + 0.1 : c.base + 0.5;
  if (c.H - y0 > 0.1) fbox(surf(c, STONE), f, 0, L, y0, c.H, 0, 0.1, { v0: c.base });
  if (c.H - yb > 1.4) for (const t of L >= 6 ? [0.36, m - Math.max(1.35, L * 0.17), m + Math.max(1.35, L * 0.17), L - 0.36] : [0.3, L - 0.3]) {
    const p = fp(f, t, 0, 0.2);
    fbox(T, f, t - 0.26, t + 0.26, yb - (c.arcade > 0 ? 0.1 : 0.8), yb, 0.08, 0.5);
    cylinder(T, T, p[0], p[2], yb, c.H - 0.62, 0.19, 10);
    fbox(T, f, t - 0.25, t + 0.25, c.H - 0.78, c.H - 0.6, 0.08, 0.46, { skip: { bottom: false } });
  }
  fbox(T, f, -0.06, L + 0.06, c.H - 0.6, c.H - 0.14, 0, 0.36, { skip: { bottom: false } });
  fbox(T, f, -0.12, L + 0.12, c.H - 0.14, c.H, 0, 0.48, { skip: { bottom: false } });
  const w = gable ? m : Math.min(m - 0.1, Math.max(1.6, L * 0.27)), h = gable ? m * IT.pitch : w * 0.5;
  pediment(c, f, m - w, m + w, c.H, h, 0.42);
  if (h > 1.45) adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f, m, c.H + h * 0.42, 0.36), f.n, 'ib.oculus');
  else adecal(c.K('open'), fp(f, m, c.H + h * 0.42, 0.36), f.n, 'it.quatrefoil');
  const z = c.z1 + 0.3;
  for (const [x, y] of [[c.x0 + m, c.H + h + 0.14], [c.x0 + m - w + 0.12, c.H + 0.16], [c.x0 + m + w - 0.12, c.H + 0.16]] as const) statue(c, x, y, z);
}

/** the free-standing granite columns of the landing place */
function column(c: BCtx): void {
  const x = (c.x0 + c.x1) / 2, z = (c.z0 + c.z1) / 2, T = surf(c, SMOOTH);
  for (const [r, a, b] of [[0.5, -0.3, 0.18], [0.44, 0.18, 0.36]] as const) cylinder(T, T, x, z, c.base + a, c.base + b, r, 8);
  const shaft = surf(c, { mat: 'limewash', tint: c.ch.ornament ? [0.8, 0.52, 0.44] : [0.66, 0.66, 0.68] }), y1 = c.H + 0.02;
  for (let k = 0; k < 3; k++) cylinder(shaft, null, x, z, c.base + 0.36 + ((y1 - c.base - 0.36) * k) / 3, c.base + 0.36 + ((y1 - c.base - 0.36) * (k + 1)) / 3, 0.29 - k * 0.012, 12);
  cylinder(T, T, x, z, y1, y1 + 0.2, 0.36, 8);
}
/** legs, wings and tail of the beast on the column */
function columnTop(c: BCtx): void {
  const x = (c.x0 + c.x1) / 2, z = (c.z0 + c.z1) / 2, y = c.H + IT.parapet + IT.coping, B = surf(c, BRONZE);
  for (const dx of [-0.36, 0.24]) for (const dz of [-0.13, 0.05]) box(B, [x + dx, y, z + dz], [x + dx + 0.1, y + 0.24, z + dz + 0.08]);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) box(B, [x - 0.18 + k * 0.13, y + 0.5 + k * 0.08, z + s * 0.17 - 0.03], [x + 0.02 + k * 0.13, y + 0.66 + k * 0.08, z + s * 0.17 + 0.03], { skip: { bottom: false } });
  box(B, [x + 0.34, y + 0.4, z - 0.03], [x + 0.52, y + 0.46, z + 0.03]);
}

/** Red-brick fort: a spreading foot, a white cordon, a gate with a stone surround. */
function fortWalls(c: BCtx): void {
  const S = c.b.wall === 'stone' ? STONE : FORT;
  c.wall = S;
  walls(c, c.H);
  const h = Math.min(2.2, (c.H - c.base) * 0.42);
  talus(c, S, h, 0.4);
  band(c, c.base + h - 0.06, 0.16, 0.1, SMOOTH);
  const f = c.doorF;
  fbox(surf(c, STONE), f, c.doorT - 1.0, c.doorT + 1.0, c.base - 0.3, c.base + 2.75, 0, 0.42, { v0: c.base });
  fbox(surf(c, SMOOTH), f, c.doorT - 1.1, c.doorT + 1.1, c.base + 2.75, c.base + 2.92, 0, 0.5);
  doorAt(c, f, c.doorT, { id: 'it.door', step: SMOOTH, tint: LEAVES[1], d: 0.36 });
}
/** corbelled parapet of forts and fort towers */
function fortCrown(c: BCtx, S: Surface): void {
  const g = surf(c, S), o = 0.3, y = c.H + 0.8;
  for (const f of Object.values(c.F)) for (let t = 0.14; t < f.len; t += 0.42) { fbox(g, f, t - 0.1, t + 0.1, c.H - 0.4, c.H, 0, 0.27, { skip: { bottom: false } }); fbox(g, f, t - 0.1, t + 0.1, c.H - 0.62, c.H - 0.4, 0, 0.14, { skip: { bottom: false } }); }
  box(g, [c.x0 - o, c.H, c.z0 - o], [c.x1 + o, y, c.z1 + o], { v0: c.base, skip: { bottom: false } });
  box(surf(c, SMOOTH), [c.x0 - o - 0.05, c.H + 0.02, c.z0 - o - 0.05], [c.x1 + o + 0.05, c.H + 0.12, c.z1 + o + 0.05], { skip: { bottom: false } });
  const a0 = c.x0 - o, a1 = c.x1 + o, b0 = c.z0 - o, b1 = c.z1 + o, k = 0.12;
  swallowtails(g, [a0, 0, b1 - k], [a1, 0, b1 - k], y, 0.24, 0.5);
  swallowtails(g, [a0, 0, b0 + k], [a1, 0, b0 + k], y, 0.24, 0.5);
  swallowtails(g, [a0 + k, 0, b0 + 0.4], [a0 + k, 0, b1 - 0.4], y, 0.24, 0.5);
  swallowtails(g, [a1 - k, 0, b0 + 0.4], [a1 - k, 0, b1 - 0.4], y, 0.24, 0.5);
  c.parapetTop = y;
  c.roofTop = Math.max(c.roofTop, y + 0.5);
}

/** The arsenal: brick sheds open to the water under wide arches, and the lion gate at one end. */
function arsenal(c: BCtx): void {
  if (c.b.wall === 'timber') return shipyardShed(c, c.wall, WOOD); // a small gondola yard
  const f = c.front, L = f.len, gate = L >= 7 ? 2.7 : 0, g0 = c.ch.ornament ? 0 : L - gate, a = c.ch.ornament ? gate : 0, run = L - gate, W = surf(c, c.wall), T = surf(c, SMOOTH);
  for (const s of [c.F.north, c.F.east, c.F.west]) fquad(W, s, 0, s.len, c.base - 0.3, c.H, 0, c.base, 0.6, 1);
  const zi = c.z0 + 0.08;
  W.quadW([c.x0, c.base, zi], [c.x1, c.base, zi], [c.x1, c.H, zi], [c.x0, c.H, zi], [1, 0, 0], [0, 1, 0], 0, c.base, [0, 0, 1], [0.45, 0.45, 0.7, 0.7]);
  c.K('deck').quadW([c.x0, c.base + 0.02, c.z1], [c.x1, c.base + 0.02, c.z1], [c.x1, c.base + 0.02, c.z0], [c.x0, c.base + 0.02, c.z0], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0], [0.6, 0.6, 0.45, 0.45]);
  const n = Math.max(1, Math.round(run / 2.7)), w = run / n, hw = w / 2 - 0.24, tall = c.H - c.base, prof: ArchProfile = hw + 1.3 < tall - 0.3 ? 'round' : 'segment', rise = prof === 'round' ? hw : hw * 0.35, spring = c.H - 0.3 - rise;
  for (let i = 0; i < n; i++) {
    const t = a + (i + 0.5) * w;
    archBay(W, W, f, t, hw, w / 2, spring, c.H, -0.4, 0.02, prof, c.base);
    const pts = archPoints(prof, hw);
    for (const s of [-1, 1]) for (let k = 0; k < pts.length - 1; k++) { const P = (p: [number, number], m: number): V3 => fp(f, t + s * p[0] * m, spring + p[1] * m, 0.05); T.quadW(P(pts[k], 1), P(pts[k + 1], 1), P(pts[k + 1], 1 + 0.14 / hw), P(pts[k], 1 + 0.14 / hw), f.u, [0, 1, 0], 0, 0, f.n); }
  }
  for (let i = 0; i <= n; i++) { const t = a + i * w, t0 = Math.max(a, t - 0.24), t1 = Math.min(a + run, t + 0.24); fbox(W, f, t0, t1, c.base - 0.3, spring, -0.4, 0.02, { v0: c.base }); fbox(T, f, t0 - 0.03, t1 + 0.03, spring - 0.14, spring, -0.42, 0.08, { skip: { bottom: false } }); fbox(T, f, t0 - 0.03, t1 + 0.03, c.base - 0.3, c.base + 0.3, -0.42, 0.06); }
  hullFrame(c, c.x0 + a + 0.6, c.x0 + a + run - 0.6, Math.max((c.z0 + c.z1) / 2, c.z1 - 1.35), c.base);
  if (!gate) return;
  // the gate: paired columns, a round arch, the lion over the entablature, two stone lions in front
  const m = g0 + gate / 2, y = Math.min(c.H - 0.1, c.base + 2.75);
  fbox(surf(c, STONE), f, g0, g0 + gate, c.base - 0.3, c.H, -0.4, 0.06, { v0: c.base });
  adecal(c.K('open', LEAVES[2]), fp(f, m, c.base + asz('it.door').h / 2, 0.07), f.n, 'it.door');
  for (const s of [-1, 1]) for (const k of [0.8, 1.12]) { const p = fp(f, m + s * k, 0, 0.22); cylinder(T, T, p[0], p[2], c.base, y - 0.3, 0.1, 8); }
  fbox(T, f, m - 1.3, m + 1.3, y - 0.3, y, 0, 0.36, { skip: { bottom: false } });
  adecal(c.K('open'), fp(f, m, y + 0.58, 0.12), f.n, 'it.lion');
  fbox(T, f, m - 1.0, m + 1.0, y, y + 1.18, 0, 0.12);
  pediment(c, f, m - 1.1, m + 1.1, y + 1.18, 0.55, 0.2);
  for (const s of [-1, 1]) { statue(c, c.x0 + m + s * 1.12, y, c.z1 + 0.18, 0.9); sittingLion(c, f, m + s * 0.98, 1.0); }
}

// ---------------- openings ----------------
/** a group of pointed lights on one white panel, with a shared sill */
function lights(c: BCtx, f: Face, t: number, yb: number, n: number, d = 0): number {
  const y = yb + 0.32, id = y + asz('it.gothic').h + 0.13 > c.H - 0.44 ? 'it.gothicLow' : 'it.gothic', { w, h } = asz(id), half = (n * w) / 2;
  fbox(surf(c, SMOOTH), f, t - half - 0.07, t + half + 0.07, y - 0.05, y + h + 0.08, d, d + 0.05);
  if (n > 1) tiled(c, f, t - half - 0.03, t + half + 0.03, y + h * 0.62, y + h + 0.04, 'it.lozenge', d + 0.05);
  for (let i = 0; i < n; i++) adecal(c.K(lit(c) ? 'openLit' : 'open'), fp(f, t + (i - (n - 1) / 2) * w, y + h / 2, d + 0.05), f.n, id, false, 0.02);
  fbox(surf(c, SMOOTH), f, t - half - 0.14, t + half + 0.14, y - 0.15, y - 0.04, d, d + 0.17, { skip: { bottom: false } });
  fbox(surf(c, SMOOTH), f, t - half - 0.1, t + half + 0.1, y + h + 0.06, y + h + 0.13, d, d + 0.1, { skip: { bottom: false } });
  return half;
}

function upperRow(c: BCtx, f: Face, k: number): void {
  const yb = c.base + k * c.fh, L = f.len;
  if (venetian(c) && c.fh >= 2.35) {
    // a group in the middle, single lights towards the corners
    const main = f === c.front, n = !main ? 1 : k === 1 ? Math.max(1, Math.min(L >= 9 ? 5 : L >= 6 ? 4 : 3, Math.floor((L - 1.0) / 0.9))) : Math.max(1, Math.min(2, Math.floor(L / 2.6)));
    if (!main) { for (const t of bays(L, 2.1, 0.3)) lights(c, f, t, yb, 1); return; }
    const m = L / 2, half = lights(c, f, m, yb, n), side = L / 2 - half;
    if (k === 1 && main) c.cols = [m - half + 0.4, m + half - 0.4];
    const cnt = Math.floor((side - 0.35) / 1.35);
    for (const s of [-1, 1]) for (let i = 0; i < cnt; i++) lights(c, f, m + s * (half + 0.2 + ((i + 0.5) * (side - 0.35)) / cnt), yb, 1);
    return;
  }
  const top = k === c.floors - 1 && k > 1, id = top || c.fh < 2.35 ? 'it.winLow' : 'it.win', cols = bays(L, 1.72, 0.12);
  if (k === 1 && f === c.front) c.cols = cols;
  for (const t of cols) {
    const y = yb + (top ? 1.2 : 1.3);
    if (!top && c.r() < 0.16) { windowAt(c, f, t, y, { id: 'it.persiana', lit: false, frame: SMOOTH, sill: SMOOTH, pad: 0.07 }); continue; }
    windowAt(c, f, t, y, { id, lit: lit(c), frame: SMOOTH, sill: SMOOTH, hood: civic(c) && !top ? SMOOTH : undefined, pad: 0.07, shutters: c.b.kind === 'bank' ? null : PERSIANA[c.ch.accent] });
  }
}

const openings: Part = (c) => {
  const kind = c.b.kind, f0 = c.front;
  if (kind === 'shipyard' || isColumn(c.b)) return;
  if (kind === 'temple') return templeOpenings(c);
  if (kind === 'landmark' && c.feats.has('crenellated')) {
    for (const f of [c.F.south, c.F.east, c.F.west]) for (let k = 1; k < c.floors; k++) for (const t of bays(f.len, 2.6, 0.5)) if (f !== c.doorF || Math.abs(t - c.doorT) > 1.2 || k > 1) windowAt(c, f, t, c.base + k * c.fh + 1.1, { id: 'it.grille', lit: lit(c), frame: SMOOTH, pad: 0.07 });
    return;
  }
  const dt = c.doorT, front = c.doorF === f0, dId = kind === 'warehouse' ? 'it.water' : 'it.door', dw = asz(dId).w;
  doorAt(c, c.doorF, dt, { id: dId, step: SMOOTH, tint: kind === 'warehouse' ? WHITE : LEAVES[c.ch.accent], d: (front ? -c.arcade : 0) - 0.06 });
  if (kind === 'warehouse' && !front) doorAt(c, f0, f0.len / 2, { id: dId, step: SMOOTH, tint: WHITE, d: -0.06 });

  // wares behind the arches, or a wooden shop front
  const doge = isDoge(c.b), stall = kind === 'shop' || kind === 'tavern', id = `it.shop${kind === 'tavern' ? 3 : c.ch.tint}`, sw = asz(id).w, sh = asz(id).h;
  const near = (t: number, gap: number) => front && Math.abs(t - dt) < gap;
  if (c.arcade > 0) for (const [i, t] of c.arcadeCols.entries()) {
    if (near(t, 0.9)) continue;
    if (stall || kind === 'market' || (kind === 'house' && !venetian(c))) adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f0, t, c.base + sh / 2, -c.arcade), f0.n, kind === 'market' ? `it.shop${(i + c.ch.tint) % 4}` : id);
    else windowAt(c, f0, t, c.base + 1.35, { id: 'it.grille', lit: lit(c), frame: SMOOTH, pad: 0.08, d: -c.arcade });
  } else if (stall) {
    const runs: [number, number][] = front ? [[0.12, dt - dw / 2 - 0.12], [dt + dw / 2 + 0.12, f0.len - 0.12]] : [[0.12, f0.len - 0.12]];
    for (const [a, b] of runs) {
      const n = Math.floor((b - a + 0.08) / sw);
      for (let i = 0; i < n; i++) { const t = a + ((i + 0.5) * (b - a)) / n; fbox(surf(c, SMOOTH), f0, t - sw / 2 - 0.05, t + sw / 2 + 0.05, c.base, c.base + sh + 0.07, 0, 0.07); adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f0, t, c.base + sh / 2, 0.07), f0.n, id); }
      if (n > 0 && c.ch.accent % 2 === 0) awning(c, f0, a, b, (['awningRed', 'awningBlue', 'awningGreen', 'awningRed'] as const)[c.ch.tint], 0.05, 0.6);
    }
  }

  for (const f of [f0, c.F.east, c.F.west]) {
    if (f !== f0) { const p = fp(f, f.len / 2, 0, 0.5); if (c.P.buildingAt(Math.floor(p[0]), Math.floor(p[2]))) continue; } // party wall
    if (kind === 'warehouse') {
      for (let k = 0; k < c.floors; k++) for (const t of bays(f.len, 1.6, 0.2)) {
        const gate = f === f0 || f === c.doorF, g = f === c.doorF ? dt : f.len / 2;
        if (gate && Math.abs(t - g) < (k === 0 ? dw / 2 + 0.45 : 0.95)) continue;
        if (k === 0) windowAt(c, f, t, c.base + 1.5, { id: 'it.grille', lit: false, frame: SMOOTH, pad: 0.07 });
        else windowAt(c, f, t, c.base + k * c.fh + 1.2, { id: 'ib.winArch', lit: lit(c), sill: SMOOTH, pad: 0.02 });
      }
      continue;
    }
    if (doge) {
      if (f === f0) continue;
      for (let k = 0; k < Math.min(2, c.floors - 1); k++) for (const t of bays(f.len, 2.2, 0.4)) if (f !== c.doorF || Math.abs(t - dt) > 1.1) windowAt(c, f, t, c.base + k * c.fh + 1.35, { id: k ? 'it.gothic' : 'it.grille', lit: lit(c), pad: 0.04, sill: SMOOTH });
      continue;
    }
    if (f !== f0 || (c.arcade === 0 && !stall)) for (const t of bays(f.len, venetian(c) ? 1.9 : 1.72, 0.2)) {
      if (f === c.doorF && Math.abs(t - dt) < dw / 2 + 0.5) continue;
      windowAt(c, f, t, c.base + 1.5, { id: 'it.grille', lit: lit(c), frame: SMOOTH, sill: SMOOTH, pad: 0.07 });
    }
    for (let k = 1; k < c.floors; k++) upperRow(c, f, k);
  }
  if (doge) dogeWindows(c);
};

/** behind the upper gallery, and the great windows with the middle balcony in the wall above */
function dogeWindows(c: BCtx): void {
  const f = c.front, L = Math.max(1, Math.min(2, c.floors - 1)), gL = c.base + L * c.fh, room = c.H - gL;
  if (L === 2) for (const t of c.arcadeCols) adecal(c.K(lit(c) ? 'openLit' : 'open'), fp(f, t, c.base + c.fh + 1.0, -c.arcade), f.n, 'it.gothic');
  for (const g of [f, c.F.east, c.F.west]) {
    const big = room >= 3.1, id = big ? 'it.gothicBig' : 'it.gothic', { w, h } = asz(id), y = gL + Math.max(0.4, (room - h) * 0.42) + h / 2;
    if (room < h + 0.4) continue;
    let cols = bays(g.len, big ? 2.5 : 1.9, 0.35);
    if (g === f && cols.length % 2 === 0) cols = bays(g.len, g.len / (cols.length + 1) - 0.71 / (cols.length + 1), 0.35);
    for (const [i, t] of cols.entries()) {
      const mid = g === f && i === (cols.length - 1) / 2;
      adecal(c.K(lit(c) ? 'openLit' : 'open'), fp(g, t, y, 0.01), g.n, id);
      if (!mid) { fbox(surf(c, SMOOTH), g, t - w / 2 - 0.16, t + w / 2 + 0.16, y - h / 2 - 0.18, y - h / 2 - 0.06, 0, 0.16); continue; }
      stoneBalcony(c, g, t - w / 2 - 0.35, t + w / 2 + 0.35, y - h / 2 - 0.02, 0.55);
      const T = surf(c, SMOOTH);
      for (const s of [-1, 1]) { fbox(T, g, t + s * (w / 2 + 0.22) - 0.1, t + s * (w / 2 + 0.22) + 0.1, y - h / 2, c.H + 0.3, 0, 0.14); }
      fbox(T, g, t - w / 2 - 0.3, t + w / 2 + 0.3, y + h / 2 + 0.04, y + h / 2 + 0.16, 0, 0.18, { skip: { bottom: false } });
      if (c.H - (y + h / 2) > 0.5) adecal(c.K('open'), fp(g, t, Math.min(c.H + 0.1, y + h / 2 + 0.8), 0), g.n, 'it.lion', false, 0.03);
    }
  }
}

function templeOpenings(c: BCtx): void {
  const f0 = c.front, dome = domed(c), h = c.H - c.base;
  if (!dome) {
    const d = c.arcade > 0 ? -c.arcade : 0.06, m = f0.len / 2, side = f0.len < 3.4 ? 'it.door' : 'it.portal';
    adecal(c.K('open', side === 'it.door' ? LEAVES[1] : WHITE), fp(f0, m, c.base + asz(side).h / 2, d + 0.05), f0.n, side);
    fbox(surf(c, SMOOTH), f0, m - 1.05, m + 1.05, c.base - 0.3, c.base + 0.06, d, d + 0.45);
    if (c.doorF !== f0) doorAt(c, c.doorF, c.doorT, { id: 'it.door', step: SMOOTH, tint: LEAVES[1], frame: SMOOTH, pad: 0.07 });
    if (h > 5.3 && f0.len >= 4) adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f0, m, c.H - 1.35, 0.1), f0.n, 'it.thermal');
    if (f0.len >= 8 && h > 3.4) for (const t of [0.36, f0.len - 0.36]) { // niches of the side bays
      const x = (t + m + (t < m ? -1 : 1) * Math.max(1.35, f0.len * 0.17)) / 2;
      if (c.arcade === 0) windowAt(c, f0, x, c.base + Math.min(2.1, h * 0.45), { id: 'en.arch', lit: lit(c), sill: SMOOTH, pad: 0.04, d: 0.1 });
      else if (h - c.fh > 2.6) windowAt(c, f0, x, c.base + c.fh + (h - c.fh) * 0.42, { id: 'en.arch', lit: lit(c), sill: SMOOTH, pad: 0.04, d: 0.1 });
    }
  }
  for (const f of [c.F.east, c.F.west]) for (const t of bays(f.len, 2.2, 0.4)) for (const y of dome && h > 5 ? [c.base + h * 0.27, c.base + h * 0.76] : [c.base + h * 0.58]) if (f !== c.doorF || Math.abs(t - c.doorT) > 1.2 || y > c.base + 3) windowAt(c, f, t, y, { id: 'en.arch', lit: lit(c), sill: SMOOTH, frame: SMOOTH, pad: 0.06 });
}

// ---------------- roofs ----------------
const over = (c: BCtx) => (c.feats.has('crenellated') ? -0.24 : IT.over);
const roof: StyleParts['roof'] = {
  gable: (c) => pitched(c, { form: 'gable', pitch: IT.pitch, over: over(c), tile: tile(c), under: WOOD }),
  hip: (c) => pitched(c, { form: 'hip', pitch: IT.pitch, over: over(c), tile: tile(c), under: WOOD }),
  shed: (c) => pitched(c, { form: 'shed', pitch: IT.shed.pitch, over: c.feats.has('crenellated') ? -0.24 : IT.shed.over, tile: tile(c), under: WOOD }),
  flat: (c) => {
    if (isColumn(c.b)) return;
    flatRoof(c, deck(c), isDoge(c.b) ? SMOOTH : c.wall, c.b.kind === 'landmark' ? { mat: 'pavers', tint: WHITE } : { mat: 'screed', tint: [0.9, 0.86, 0.78] }, IT.parapet, IT.strip); // the coping covers the whole deck
  },
  dome: (c) => flatRoof(c, LEAD, c.b.kind === 'temple' ? SMOOTH : c.wall, { mat: 'screed', tint: [0.8, 0.84, 0.86] }, IT.domeDeck, IT.strip), // the domes are pieces of italianShape.ts
};

// ---------------- features ----------------
const SIGN: Partial<Record<BuildingKind, string>> = { tavern: 'cup', inn: 'lion', harbor: 'ship', bank: 'coin', guild: 'coin', market: 'grain', shipyard: 'ship', warehouse: 'grain' };
const SHOP_SIGN = ['mirror', 'silk', 'grain', 'jar'] as const;
/** parapet with a crest: white pinnacles on the Doge's palace, swallowtails elsewhere (numbers as in heights.ts) */
function crest(c: BCtx): void {
  const doge = isDoge(c.b), S = surf(c, doge ? SMOOTH : c.b.kind === 'landmark' || c.b.wall === 'stone' || c.b.wall === 'brick' ? c.wall : SMOOTH), onFlat = c.parapetTop > c.H + 1e-3, y = onFlat ? c.parapetTop : c.H + IT.crenel.parapet, o = 0.08, t = 0.22, mh = IT.crenel.merlon;
  if (!onFlat) {
    box(S, [c.x0 - o, c.H - 0.15, c.z1 - t], [c.x1 + o, y, c.z1 + o], { v0: c.base });
    box(S, [c.x0 - o, c.H - 0.15, c.z0 - o], [c.x1 + o, y, c.z0 + t], { v0: c.base });
    box(S, [c.x0 - o, c.H - 0.15, c.z0 + t], [c.x0 + t, y, c.z1 - t], { v0: c.base });
    box(S, [c.x1 - t, c.H - 0.15, c.z0 + t], [c.x1 + o, y, c.z1 - t], { v0: c.base });
  }
  const m = 0.07, runs: [V3, V3][] = [[[c.x0 - o, 0, c.z1 - m], [c.x1 + o, 0, c.z1 - m]], [[c.x0 - o, 0, c.z0 + m], [c.x1 + o, 0, c.z0 + m]], [[c.x0 + m, 0, c.z0 + 0.5], [c.x0 + m, 0, c.z1 - 0.5]], [[c.x1 - m, 0, c.z0 + 0.5], [c.x1 - m, 0, c.z1 - 0.5]]];
  for (const [p, q] of runs) if (doge) merlons(S, p, q, y, 0.24, 0.32, mh, 'stepped'); else swallowtails(S, p, q, y, 0.3, mh);
  if (doge) for (const x of [c.x0, c.x1]) for (const z of [c.z0, c.z1]) { box(S, [x - 0.17, c.H, z - 0.17], [x + 0.17, y + 0.5, z + 0.17]); merlons(S, [x - 0.11, 0, z], [x + 0.115, 0, z], y + 0.5, 0.22, 0.22, 0.5, 'pointed'); }
  c.parapetTop = y;
  c.roofTop = Math.max(c.roofTop, y + mh);
}
const features: StyleParts['features'] = {
  arcade: () => {}, // built by the shell
  belltower: () => {}, // italianShape.ts pieces, drawn once in the kinds step
  balcony: (c) => {
    if (c.floors < 2 || c.b.kind === 'temple' || c.b.kind === 'landmark' || c.b.kind === 'shipyard' || isDoge(c.b)) return;
    const f = c.front, L = f.len, y = c.base + c.fh + 0.14, near = c.cols.length ? c.cols.reduce((a, t) => (Math.abs(t - L / 2) < Math.abs(a - L / 2) ? t : a)) : L / 2;
    if (venetian(c) && c.cols.length) stoneBalcony(c, f, Math.max(0.06, c.cols[0] - 0.62), Math.min(L - 0.06, c.cols[c.cols.length - 1] + 0.62), y);
    else stoneBalcony(c, f, Math.max(0.06, near - 0.95), Math.min(L - 0.06, near + 0.95), y);
  },
  crenellated: crest,
  chimney: () => {}, // with the belltower: italianShape.ts
  sign: (c) => signBoard(c, `it.sign.${c.b.kind === 'shop' ? SHOP_SIGN[c.ch.tint] : (SIGN[c.b.kind] ?? 'lion')}`),
};

// ---------------- kinds ----------------
const crown = (part?: Part): Part => (c) => { drawPieces(c); part?.(c); };
const kinds: StyleParts['kinds'] = {
  house: crown(),
  warehouse: crown((c) => {
    // hoist beam and loading doors over the water gate
    const f = c.front, t = c.doorF === f ? c.doorT : f.len / 2, y = c.H - 0.4;
    for (let k = 1; k < c.floors; k++) { const yb = c.base + k * c.fh + 0.16; adecal(c.K('open', LEAVES[1]), fp(f, t, yb + asz('it.door').h / 2, 0.0), f.n, 'it.door'); fbox(surf(c, SMOOTH), f, t - 0.75, t + 0.75, yb - 0.12, yb, 0, 0.26, { skip: { bottom: false } }); }
    fbox(surf(c, WOOD), f, t - 0.08, t + 0.08, y - 0.08, y + 0.08, 0, 1.0);
    fbox(c.K('iron'), f, t - 0.015, t + 0.015, Math.max(c.base + 2.7, y - 1.4), y - 0.08, 0.84, 0.87);
    crates(c, f, f.len >= 5 ? [0.45, f.len - 0.45] : [0.4], 2);
  }),
  market: crown(),
  tavern: crown((c) => { lamp(c); if (c.arcade === 0 && c.F.east !== c.doorF && !c.P.buildingAt(c.x1, c.z1 - 1)) barrels(c, c.F.east, [0.5]); }),
  shipyard: crown((c) => timberStack(c, c.F.east, c.F.east.len / 2)),
  harbor: crown((c) => { const r = c.ridge; flagpole(c, (c.x0 + c.x1) / 2, r ? (r.alongX ? r.cm : c.z1 - 1) : c.z1 - 0.8, (r ? r.y : c.parapetTop) - 0.1, 2.6, c.P.port.flag); }),
  inn: crown(lamp),
  bank: crown(),
  shop: crown(),
  guild: crown(),
  palace: crown((c) => { if (!isDoge(c.b)) lamp(c); }),
  temple: crown((c) => {
    if (domed(c) || c.b.roof !== 'gable') return;
    const x = (c.x0 + c.x1) / 2, y = c.ridge?.y ?? c.H;
    box(c.K('iron'), [x - 0.035, y, c.z0 + 0.6], [x + 0.035, y + 0.9, c.z0 + 0.67]);
    box(c.K('iron'), [x - 0.2, y + 0.55, c.z0 + 0.6], [x + 0.2, y + 0.62, c.z0 + 0.67]);
  }),
  landmark: crown((c) => { if (isColumn(c.b)) columnTop(c); else if (c.feats.has('crenellated')) flagpole(c, (c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2, (c.ridge ? c.ridge.y : c.parapetTop) - 0.1, 3.2, c.P.port.flag); }),
};

// ---------------- towers ----------------
function tower(c: BCtx, t: TowerPlan): void {
  if (t.crown === 'battlements') {
    const S = c.b.wall === 'stone' ? STONE : c.b.wall === 'whitewash' ? c.wall : FORT;
    c.wall = S;
    walls(c, c.H);
    const h = Math.min(3.2, (c.H - c.base) * 0.3);
    talus(c, S, h, 0.36);
    band(c, c.base + h - 0.05, 0.16, 0.08, SMOOTH);
    fbox(surf(c, STONE), c.doorF, c.doorT - 0.75, c.doorT + 0.75, c.base - 0.3, c.base + 2.4, 0, 0.36, { v0: c.base });
    doorAt(c, c.doorF, c.doorT, { id: 'it.door', step: SMOOTH, tint: LEAVES[1], d: 0.3 });
    for (const f of [c.F.south, c.F.east, c.F.west]) for (let k = 1; k < c.floors; k++) if (c.base + k * c.fh + 0.8 > c.base + h) for (const v of bays(f.len, 2.4, 0.3)) windowAt(c, f, v, c.base + k * c.fh + 1.1, { id: 'it.grille', lit: lit(c), frame: SMOOTH, pad: 0.07 });
    fortCrown(c, S);
    return;
  }
  if (isLighthouse(c.b)) {
    drawPieces(c);
    const f = c.doorF, half = (c.x1 - c.x0) / 2;
    fbox(surf(c, SMOOTH), f, half - 0.7, half + 0.7, c.base - 0.3, c.base + 2.3, -0.5, 0.06);
    doorAt(c, f, half, { id: 'it.door', step: SMOOTH, tint: LEAVES[0], d: -0.03 });
    return;
  }
  // a campanile: the shaft here, the bell chamber and spire from italianShape.ts
  const S = roles(c).brick;
  c.wall = S;
  walls(c, c.H);
  plinth(c, 0.5, STONE, 0.1);
  shaftDress(c, c.F, c.base + 0.5, c.H);
  fbox(surf(c, SMOOTH), c.doorF, c.doorT - 0.7, c.doorT + 0.7, c.base - 0.3, c.base + 2.3, 0, 0.12);
  doorAt(c, c.doorF, c.doorT, { id: 'it.door', step: SMOOTH, tint: LEAVES[0], d: 0.04 });
  if (t.x1 - t.x0 < c.x1 - c.x0 || t.z1 - t.z0 < c.z1 - c.z0) box(surf(c, TILE), [c.x0, c.H - 0.05, c.z0], [c.x1, c.H, c.z1]);
  drawPieces(c);
}

const parts: StyleParts = {
  surfaces(b: Building, ch) {
    switch (b.wall) {
      case 'brick':
        return { wall: b.kind === 'landmark' ? FORT : { mat: 'enBrick', tint: BRICKS[ch.tint] }, trim: SMOOTH };
      case 'stone':
        return { wall: STONE, trim: SMOOTH };
      case 'plaster':
      case 'adobe':
        return { wall: { mat: 'limewash', tint: WASH[ch.tint] }, trim: SMOOTH };
      case 'whitewash':
        return { wall: { mat: 'limewash', tint: LIME[ch.tint] }, trim: SMOOTH };
      case 'timber':
        return { wall: { mat: 'clapboard', tint: [0.8, 0.62, 0.46] }, trim: WOOD };
    }
  },
  kindFeatures: { shop: ['sign'], tavern: ['sign'], inn: ['sign'], market: ['arcade'], guild: ['arcade'], bank: ['arcade', 'sign'] },
  prepare: italianShape.prepare,
  shell,
  openings,
  roof,
  features,
  kinds,
  tower,
};

export const italian: StyleKit = {
  ...iberian,
  id: 'italian',
  parts,
  cityWall: (P, x, z, h) => curtainWall(P, x, z, h, FORT, 'square'),
  tower: (P, x, z, h) => wallTower(P, x, z, h, FORT, 'square'),
  jars: (P, cx, cz, h, seed) => jars(P, cx, cz, h, seed, [1.15, 0.72, 0.52]),
  balustrade: (P, x, z, h) => balustrade(P, x, z, h, { stone: SMOOTH, infill: 'balusters' }),
  gate: (P, x, z, h) => gateArch(P, x, z, h, { mat: FORT, trim: STONE, profile: 'round', height: 4.2, merlon: 'square', dress: (P2, f, tc, _hw, crownY, h2, back) => { if (!back) adecal(P2.K('ornament'), fp(f, tc, Math.min(crownY + 0.75, h2 + 3.5), 0.04), f.n, 'it.lion'); } }),
  flag: 'flag.it',
  shipFlag: 'flag.it',
  treeSprite: (v) => treeOf(['broadleaf', 'poplar', 'olive', 'cypress', 'pine', 'palm'], v),
  country: 'grass',
  wildTrees: ['cypress', 'pine', 'olive', 'poplar', 'broadleaf', 'pine'],
};
