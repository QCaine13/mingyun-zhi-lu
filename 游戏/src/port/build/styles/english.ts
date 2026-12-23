// English style — the City of London about 1700, a generation after the Great Fire.
// Brick terraces laid in Flemish bond with pale stone or rubbed-brick dressings, tall white sash
// windows, bold white timber cornices, steep tiled roofs with dormers and broad party-wall chimneys;
// churches of Portland stone with staged steeples; older oak-framed houses with jettied storeys,
// which only stand where the fire did not reach (the Rebuilding Act forbade new jetties); the
// Monument; the White Tower; St Paul's with its drum up and its dome still a cage of timber.
//
// Sourced: brick or stone only and no jetties (Rebuilding of London Act); the Monument as a fluted
// Doric column of Portland stone with a gilt urn, 1671-77; St Paul's in use from 1697 with the dome
// closed in 1708; the White Tower's plan. Shop fronts, signs, the cupolas and all proportions are
// drawn from general knowledge, not from surveyed buildings.
import { type Geo, type Tint, type V3, box, cylinder } from '../../kit';
import type { Building, BuildingKind } from '../../layout';
import { EN, type EnMass, type EnRole, enMasses, enPrepare } from '../../englishShape';
import { WHITE, adecal, arcadeFront, asz, band, barrels, battlements, bays, crates, crenellate, doorAt, flagpole, flatRoof, hangingSign, mul, pitched, plinth, quoins, shipyardShed, surf, timberStack, towerPlan, wallDecal, walls, windowAt } from '../common';
import { type Face, disc, dome, facesOf, fbox, fp, ring } from '../geom';
import { balustrade, curtainWall, gateArch, jars, wallTower } from '../props';
import type { BCtx, Part, StyleKit, StyleParts, Surface, TowerPlan } from '../types';
import { treeOf } from '../types';
import { iberian } from './iberian';

// ---------------- palette ----------------
/** red, plum, brown stock, orange-red */
const BRICKS: Tint[] = [[1.06, 0.96, 0.92], [0.92, 0.84, 0.86], [1.02, 1.04, 0.9], [1.16, 0.98, 0.84]];
const RUBBED: Surface = { mat: 'enBrick', tint: [1.42, 1.02, 0.82] };
const STONE: Surface = { mat: 'ashlar', tint: [1.05, 1.06, 1.07] };
/** dressed Portland stone in pieces too small to show joints: columns, mouldings, frames */
const SMOOTH: Surface = { mat: 'limewash', tint: [0.9, 0.9, 0.87] };
const TRIM: Surface = { mat: 'limewash', tint: [0.97, 0.96, 0.91] };
const RAG: Surface = { mat: 'ashlar', tint: [0.95, 0.94, 0.88] };
const LEAD: Surface = { mat: 'screed', tint: [0.52, 0.58, 0.64] };
const GILT: Surface = { mat: 'limewash', tint: [1.12, 0.78, 0.22] };
const OAK: Surface = { mat: 'wood', tint: [0.24, 0.16, 0.11] };
const DEAL: Surface = { mat: 'wood', tint: [1.18, 1.16, 1.08] };
const RAW: Surface = { mat: 'wood', tint: [0.95, 0.74, 0.5] };
const TIMBER: Surface = { mat: 'timber', tint: WHITE };
const CLAY: Surface = { mat: 'terracotta', tint: [0.68, 0.84, 0.92] };
const SLATE: Surface = { mat: 'slate', tint: [1.35, 1.16, 0.98] };
/** door leaves and shop paint: bottle green, oxblood, navy, brown */
const PAINT: Tint[] = [[0.34, 0.5, 0.38], [0.62, 0.26, 0.22], [0.32, 0.4, 0.56], [0.5, 0.36, 0.25]];

const tile = (c: BCtx): Surface => (c.b.roofTile === 'terracotta' ? CLAY : c.b.roofTile === 'slate' ? SLATE : LEAD);
const roles = (c: BCtx): Record<EnRole, Surface> => ({ stack: c.b.wall === 'brick' ? c.wall : { mat: 'enBrick', tint: BRICKS[c.ch.tint] }, tower: STONE, stone: STONE, trim: SMOOTH, lead: LEAD, wood: DEAL, gilt: GILT, turret: c.wall, ribs: RAW });

const masses = (c: BCtx): EnMass[] => enMasses({ ...c.b, features: [...c.feats] }, c.ch, towerPlan(c), c.base);

/** round piece with a different radius at top and foot, capped */
function frustum(g: Geo, m: EnMass & { t: 'drum' }, cap: Geo | null = null): void {
  for (let i = 0; i < m.seg; i++) {
    const a = [(i / m.seg) * Math.PI * 2, ((i + 1) / m.seg) * Math.PI * 2], am = (a[0] + a[1]) / 2;
    const P = (k: number, r: number, y: number): V3 => [m.x + Math.cos(a[k]) * r, y, m.z + Math.sin(a[k]) * r];
    const u = (2 * Math.PI * Math.max(m.r0, m.r1)) / m.seg, f: V3 = [Math.cos(am), (m.r0 - m.r1) / (m.y1 - m.y0), Math.sin(am)];
    if (m.r1 > 0) g.quad(P(0, m.r0, m.y0), P(1, m.r0, m.y0), P(1, m.r1, m.y1), P(0, m.r1, m.y1), [[u * i, m.y0], [u * (i + 1), m.y0], [u * (i + 1), m.y1], [u * i, m.y1]], f, [0.82, 0.82, 1, 1]);
    else g.tri(P(0, m.r0, m.y0), P(1, m.r0, m.y0), P(0, 0, m.y1), [[u * i, m.y0], [u * (i + 1), m.y0], [u * (i + 0.5), m.y1]], f, 0.95);
  }
  if (m.r1 > 0 && !cap) disc(g, m.x, m.z, m.y1, m.r1, m.seg);
  if (cap) disc(cap, m.x, m.z, m.y1, m.r1, m.seg);
  if (m.r1 > m.r0) disc(g, m.x, m.z, m.y0, m.r1, m.seg, 0, true);
}
const vane = (c: BCtx, x: number, z: number, y: number, h = 0.8) => {
  box(c.K('iron'), [x - 0.03, y - 0.1, z - 0.03], [x + 0.03, y + h, z + 0.03]);
  dome(surf(c, GILT), x, z, y, 0.08, 0, 6, 2);
  box(surf(c, GILT), [x - 0.22, y + h - 0.12, z - 0.015], [x + 0.12, y + h, z + 0.015]);
  c.roofTop = Math.max(c.roofTop, y + h);
};

/** Draws the pieces of englishShape.ts that carry the given roles' geometry, with their dressing. */
function drawMasses(c: BCtx, list: EnMass[]): void {
  const S = roles(c);
  for (const m of list) {
    if (m.t === 'box') {
      box(surf(c, S[m.role]), [m.x0, m.y0, m.z0], [m.x1, m.y1, m.z1], { v0: m.role === 'stack' ? m.y1 : c.base, shadeBottom: m.y0 < c.base ? 0.7 : 0.9 });
      const F = facesOf(m.x0, m.z0, m.x1, m.z1), w = m.x1 - m.x0;
      if (m.role === 'stack' && m.y1 - m.y0 > 0.5) {
        const along = m.x1 - m.x0 > m.z1 - m.z0, n = 3, cx = (m.x0 + m.x1) / 2, cz = (m.z0 + m.z1) / 2;
        for (let i = 0; i < n; i++) {
          const k = (i - 1) * 0.31, x = cx + (along ? k : 0), z = cz + (along ? 0 : k), h = 0.2 + ((i * 7 + c.ch.tint) % 3) * 0.05;
          cylinder(c.K('adobe', [1.1, 0.6, 0.42]), c.K('iron'), x, z, m.y1, m.y1 + h, 0.085, 7);
        }
        c.P.kit.emit({ at: [cx, m.y1 + 0.35, cz], kind: 'smoke', rate: 3 });
        c.roofTop = Math.max(c.roofTop, m.y1 + 0.3);
      }
      if (m.role === 'tower') towerDress(c, F, m.y0 + 0.3, m.y1);
      if (m.role === 'stone' && c.b.kind !== 'landmark' && c.b.roof !== 'dome' && w < 2) for (const f of Object.values(F)) adecal(c.K('open'), fp(f, f.len / 2, (m.y0 + m.y1) / 2, 0), f.n, 'en.louvre');
      if (m.role === 'wood') for (const t of [0.05, w - 0.05]) fbox(surf(c, S.trim), F.south, t - 0.05, t + 0.05, m.y1 - 0.5, m.y1, 0, 0.03);
      if (m.role === 'turret') for (const f of [F.south, F.east, F.west]) for (let y = m.y0 + 2.4; y < m.y1 - 0.8; y += 2.4) adecal(c.K('open'), fp(f, f.len / 2, y, 0), f.n, 'ar.slit');
      if (m.role === 'stone' && c.b.kind === 'temple' && m.y0 < c.base) towerStump(c, F, m.y1);
    } else if (m.t === 'drum') {
      frustum(surf(c, m.role === 'stone' && c.b.kind === 'landmark' ? { mat: 'limewash', tint: [0.7, 0.7, 0.68] } : S[m.role]), m, cathedral(c) ? surf(c, { mat: 'wood', tint: [0.42, 0.32, 0.22] }) : null);
      const h = m.y1 - m.y0;
      if (m.r1 === 0) vane(c, m.x, m.z, m.y1 - 0.05);
      else if (m.role === 'wood' && h > 0.5) for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2, r = m.r0 * Math.cos(Math.PI / 8); if (i % 2 === 1 || Math.sin(a) > -0.5) box(c.K('iron'), [m.x + Math.cos(a) * r - 0.07, m.y0 + 0.15, m.z + Math.sin(a) * r - 0.07], [m.x + Math.cos(a) * r + 0.07, m.y1 - 0.1, m.z + Math.sin(a) * r + 0.07]); }
      else if (m.role === 'stone' && c.b.kind === 'landmark' && h > 3) for (let i = 0; i < 14; i++) { // fluting
        const a = ((i + 0.5) / 14) * Math.PI * 2, n = 4;
        for (let k = 0; k < n; k++) { const r = (m.r0 + ((m.r1 - m.r0) * (k + 0.5)) / n) * 0.985, x = m.x + Math.cos(a) * r, z = m.z + Math.sin(a) * r; box(surf(c, S.trim), [x - 0.035, m.y0 + (h * k) / n, z - 0.035], [x + 0.035, m.y0 + (h * (k + 1)) / n, z + 0.035], { shadeBottom: 1 }); }
      } else if (m.role === 'stone' && c.b.kind !== 'landmark' && h > 0.3) { // a ring of little columns with dark openings between
        const n = m.seg > 8 ? 16 : 8, R = m.r0 + 0.07;
        for (let i = 0; i < n; i++) { const a = ((i + 0.0) / n) * Math.PI * 2; cylinder(surf(c, S.trim), null, m.x + Math.cos(a) * R, m.z + Math.sin(a) * R, m.y0, m.y1, m.seg > 8 ? 0.1 : 0.05, 6); }
        if (m.seg > 8) for (let i = 0; i < n; i += 2) { const a = ((i + 0.5) / n) * Math.PI * 2, r = m.r0 * Math.cos(Math.PI / 16); adecal(c.K('open'), [m.x + Math.cos(a) * r, (m.y0 + m.y1) / 2, m.z + Math.sin(a) * r], [Math.cos(a), 0, Math.sin(a)], 'en.louvre'); }
      }
      c.roofTop = Math.max(c.roofTop, m.y1);
    } else if (m.role === 'ribs') cage(c, m);
    else {
      const top = dome(surf(c, S[m.role]), m.x, m.z, m.y0, m.r, m.point, m.segs, m.rings);
      if (m.role === 'gilt') for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, r = m.r * 0.6; box(surf(c, GILT), [m.x + Math.cos(a) * r - 0.05, m.y0 + 0.1, m.z + Math.sin(a) * r - 0.05], [m.x + Math.cos(a) * r + 0.05, top - 0.12, m.z + Math.sin(a) * r + 0.05]); }
      else vane(c, m.x, m.z, top - 0.05, 0.6);
      c.roofTop = Math.max(c.roofTop, top);
    }
  }
}

/** a church tower: clasping corner strips, string courses, a clock, louvred belfry windows */
function towerDress(c: BCtx, F: Record<string, Face>, y0: number, y1: number): void {
  const T = surf(c, roles(c).trim);
  for (const f of [F.south, F.east, F.west]) {
    for (const t of [0.13, f.len - 0.13]) fbox(T, f, t - 0.13, t + 0.13, y0, y1 - 0.2, 0, 0.05);
    fbox(T, f, 0, f.len, y1 - 2.35, y1 - 2.2, 0, 0.09);
    adecal(c.K('open'), fp(f, f.len / 2, y1 - 1.2, 0), f.n, 'en.louvre');
  }
  const f = F.south;
  adecal(c.K('openLit'), fp(f, f.len / 2, y1 - 3.0, 0.03), f.n, 'en.clock');
}

/** a west tower of St Paul's, stopped at roof height with its scaffold */
function towerStump(c: BCtx, F: Record<string, Face>, y1: number): void {
  const T = surf(c, roles(c).trim), W = surf(c, RAW);
  for (const g of [F.south, F.east, F.west]) {
    for (const t of [0.16, g.len - 0.16]) fbox(T, g, t - 0.16, t + 0.16, c.base, y1 - 1.0, 0, 0.09);
    fbox(T, g, 0, g.len, y1 - 1.25, y1 - 1.0, 0, 0.14);
    fbox(T, g, 0, g.len, c.base + (c.H - c.base) * 0.5 - 0.1, c.base + (c.H - c.base) * 0.5 + 0.1, 0, 0.14);
    for (const k of [0.27, 0.74]) windowAt(c, g, g.len / 2, c.base + (c.H - c.base) * k, { id: 'en.arch', lit: false, frame: SMOOTH, pad: 0.07, d: 0.02 });
    for (const t of [-0.12, g.len / 2, g.len + 0.12]) fbox(W, g, t - 0.04, t + 0.04, y1 - 2.4, y1 + 0.9, 0.28, 0.36);
    for (const y of [y1 - 1.5, y1 - 0.4, y1 + 0.5]) fbox(W, g, -0.2, g.len + 0.2, y, y + 0.06, 0.2, 0.42);
  }
}

/** timber centring of an unbuilt dome: curved ribs, hoops, a working platform with a crane */
function cage(c: BCtx, m: EnMass & { t: 'dome' }): void {
  const g = surf(c, RAW), n = m.segs, K = 6;
  const P = (a: number, k: number, d = 0): V3 => { const q = (k / K) * (Math.PI / 2); return [m.x + Math.cos(a) * (m.r - d) * Math.cos(q), m.y0 + m.r * Math.sin(q) * (1 + m.point * 0.45), m.z + Math.sin(a) * (m.r - d) * Math.cos(q)]; };
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, sd: V3 = [-Math.sin(a) * 0.06, 0, Math.cos(a) * 0.06];
    const o = (p: V3, s: number): V3 => [p[0] + sd[0] * s, p[1], p[2] + sd[2] * s];
    for (let k = 0; k < K; k++) {
      const p = P(a, k), q = P(a, k + 1), p2 = P(a, k, 0.16), q2 = P(a, k + 1, 0.16), out: V3 = [Math.cos(a), 0.6, Math.sin(a)];
      const uv: [[number, number], [number, number], [number, number], [number, number]] = [[0, 0], [0.12, 0], [0.12, 0.5], [0, 0.5]];
      g.quad(o(p, -1), o(p, 1), o(q, 1), o(q, -1), uv, out);
      for (const s of [-1, 1]) g.quad(o(p, s), o(p2, s), o(q2, s), o(q, s), uv, [sd[0] * s, 0, sd[2] * s], [0.7, 0.7, 0.8, 0.8]);
      g.quad(o(p2, -1), o(p2, 1), o(q2, 1), o(q2, -1), uv, [-out[0], -0.6, -out[2]], [0.5, 0.5, 0.6, 0.6]);
    }
  }
  for (const k of [1, 2.4, 3.8]) for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, p = P(a0, k), q = P(a1, k), out: V3 = [Math.cos((a0 + a1) / 2), 0.3, Math.sin((a0 + a1) / 2)];
    g.quad(p, q, [q[0], q[1] + 0.09, q[2]], [p[0], p[1] + 0.09, p[2]], [[0, 0], [0.8, 0], [0.8, 0.1], [0, 0.1]], out);
    g.quad(p, q, [q[0], q[1] + 0.09, q[2]], [p[0], p[1] + 0.09, p[2]], [[0, 0], [0.8, 0], [0.8, 0.1], [0, 0.1]], [-out[0], 0, -out[2]], [0.6, 0.6, 0.6, 0.6]);
  }
  // scaffold poles round the drum
  for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * Math.PI * 2, r = m.r + 0.42, x = m.x + Math.cos(a) * r, z = m.z + Math.sin(a) * r; const y0 = m.y0 - m.r * 1.2, y1 = m.y0 + 0.75, k = Math.ceil((y1 - y0) / 0.6); for (let j = 0; j < k; j++) box(g, [x - 0.035, y0 + ((y1 - y0) * j) / k, z - 0.035], [x + 0.035, y0 + ((y1 - y0) * (j + 1)) / k, z + 0.035], { shadeBottom: 1 }); }
  const top = P(0, K)[1];
  if (Math.min(c.x1 - c.x0, c.z1 - c.z0) >= 4) box(c.K('iron'), [m.x + 1.0, top + 0.5, m.z - 0.012], [m.x + 1.024, top + 1.2, m.z + 0.012]);
  c.roofTop = Math.max(c.roofTop, top + 1.3);
}

// ---------------- shell ----------------
const JETTY = 0.24;
const oldHouse = (c: BCtx) => c.b.wall === 'timber' && c.b.kind !== 'shipyard';
const jetty = (c: BCtx, k: number) => (oldHouse(c) && c.arcade === 0 ? Math.max(0, k) * JETTY : 0);
const dressed = (c: BCtx) => ['bank', 'guild', 'palace', 'harbor', 'market'].includes(c.b.kind);
const cathedral = (c: BCtx) => c.b.kind === 'temple' && c.b.roof === 'dome';

const shell: Part = (c) => {
  if (c.b.kind === 'shipyard') {
    shipyardShed(c, { mat: 'clapboard', tint: [0.72, 0.68, 0.64] }, TIMBER);
    return;
  }
  if (c.feats.has('arcade')) c.arcade = Math.min(1, c.z1 - c.z0 - 1 >= 1 ? 1 : 0.6);
  walls(c, c.H, c.b.kind === 'bank' ? STONE : undefined);
  plinth(c, 0.34, STONE);
  if (cathedral(c)) return cathedralWalls(c);
  if (oldHouse(c)) oldFrame(c);
  else {
    if (dressed(c) || (c.b.kind === 'inn' && c.b.wall === 'brick')) quoins(c, STONE, c.base + 0.34, c.H - 0.3);
    for (let k = 1; k < c.floors; k++) band(c, c.base + k * c.fh - 0.08, 0.15, 0.05, dressed(c) || c.ch.rhythm ? SMOOTH : c.b.wall === 'brick' ? RUBBED : c.trim);
    if (c.b.kind === 'landmark') for (const f of [c.F.south, c.F.east, c.F.west]) for (const t of bays(f.len, 1.9, 0.9)) fbox(surf(c, c.wall), f, t - 0.16, t + 0.16, c.base, c.H - 0.1, 0, 0.12); // buttress strips of the keep
  }
  // white timber cornice under the eaves
  if ((c.b.roof === 'gable' || c.b.roof === 'hip' || c.b.roof === 'flat') && c.b.kind !== 'landmark' && !c.feats.has('crenellated')) {
    const T = c.b.kind === 'temple' || c.b.wall === 'stone' ? STONE : DEAL, y = c.b.roof === 'flat' ? c.H : c.H - 0.16;
    const eave = (f: Face) => c.b.roof !== 'gable' || (c.b.ridge === 'x') === (f === c.F.south || f === c.F.north);
    for (const f of Object.values(c.F)) {
      if (!eave(f)) continue;
      const j = f === c.front ? jetty(c, c.floors - 1) : 0;
      fbox(surf(c, T), f, -0.02, f.len + 0.02, y - 0.34, y - 0.2, 0, 0.07 + j);
      fbox(surf(c, T), f, -0.02, f.len + 0.02, y - 0.12, y, 0, 0.17 + j);
      if (f !== c.F.north) for (let t = 0.12; t < f.len; t += 0.26) fbox(surf(c, T), f, t - 0.05, t + 0.05, y - 0.2, y - 0.12, 0, 0.14 + j);
    }
  }
  if (c.arcade > 0) arcadeFront(c, { profile: 'round', pier: STONE, arch: STONE, bay: 1.9, depth: c.arcade });
};

/** Oak frame over limewash, every storey pushed out a little further over the street. */
function oldFrame(c: BCtx): void {
  const T = surf(c, OAK), W = surf(c, c.wall), f = c.front;
  for (const face of [c.F.south, c.F.east, c.F.west])
    for (let k = 0; k < c.floors; k++) {
      const y = c.base + k * c.fh, front = face === f, j = front ? jetty(c, k) : 0, d = j + 0.045;
      if (j > 0) fbox(W, face, 0, face.len, y - 0.02, y + c.fh, 0, j, { v0: c.base });
      if (k === 0 && front && (c.b.kind === 'shop' || c.b.kind === 'tavern' || c.arcade > 0)) continue;
      fbox(T, face, 0, face.len, y - 0.1, y + 0.1, 0, d + 0.03);
      fbox(T, face, 0, face.len, y + c.fh - 0.2, y + c.fh - 0.08, 0, d);
      const n = Math.max(2, Math.round(face.len / 0.62));
      for (let i = 0; i <= n; i++) { const t = Math.max(0.07, Math.min(face.len - 0.07, (i * face.len) / n)); fbox(T, face, t - 0.06, t + 0.06, y + 0.1, y + c.fh - 0.1, 0, d); }
      if (front && j > 0) for (let t = 0.2; t < face.len; t += 0.42) fbox(T, face, t - 0.06, t + 0.06, y - 0.2, y - 0.06, 0, j + 0.02);
    }
}

/** St Paul's: two orders of paired pilasters, a columned porch with a pediment. */
function cathedralWalls(c: BCtx): void {
  const T = surf(c, roles(c).trim), h = c.H - c.base, mid = c.base + h * 0.5;
  for (const f of Object.values(c.F)) {
    for (const [y, o] of [[mid, 0.14], [c.H - 0.12, 0.2]] as const) { fbox(T, f, 0, f.len, y - 0.28, y - 0.12, 0, o * 0.5); fbox(T, f, 0, f.len, y - 0.12, y + 0.08, 0, o); }
    for (const t of [0, ...bays(f.len, 2.1, 0).map((v, _, a) => v + (a.length > 1 ? (a[1] - a[0]) / 2 : 1))]) for (const s of [-0.17, 0.17]) {
      const a = Math.max(0.1, Math.min(f.len - 0.1, t + s));
      for (const [y0, y1] of [[c.base + 0.34, mid - 0.28], [mid + 0.08, c.H - 0.4]]) { fbox(T, f, a - 0.1, a + 0.1, y0, y1, 0, 0.09); fbox(T, f, a - 0.14, a + 0.14, y1 - 0.2, y1, 0, 0.12); }
    }
  }
  const f = c.front, w = Math.min(3.0, f.len * 0.32), t0 = f.len / 2 - w, t1 = f.len / 2 + w;
  for (const [y0, y1] of [[c.base, mid - 0.28], [mid + 0.08, c.H - 0.3]]) {
    const n = 6;
    for (let i = 0; i < n; i++) { const p = fp(f, t0 + 0.2 + (i * (t1 - t0 - 0.4)) / (n - 1), 0, 0.42); cylinder(T, T, p[0], p[2], y0, y1, 0.13, 8); }
    fbox(T, f, t0, t1, y1, y1 + 0.3, 0, 0.62);
  }
  pediment(c, f, t0, t1, c.H, 1.15, 0.62, SMOOTH);
}

/** triangular gable standing on a face, d deep */
export function pediment(c: BCtx, f: Face, t0: number, t1: number, y: number, h: number, d: number, s: Surface): void {
  const g = surf(c, s), T = surf(c, roles(c).trim), m = (t0 + t1) / 2;
  g.triW(fp(f, t0, y, d - 0.05), fp(f, t1, y, d - 0.05), fp(f, m, y + h, d - 0.05), f.u, [0, 1, 0], 0, 0, f.n);
  for (const [a, sg] of [[t0, -1], [t1, 1]] as const) {
    const p = fp(f, a, y, d + 0.08), q = fp(f, m, y + h, d + 0.08), p2 = fp(f, a, y, -0.1), q2 = fp(f, m, y + h, -0.1), up: V3 = [0, 0.14, 0];
    const add = (v: V3): V3 => [v[0] + up[0], v[1] + up[1], v[2] + up[2]];
    const n: V3 = [f.u[0] * sg * h, (t1 - t0) / 2, f.u[2] * sg * h];
    T.quad(p, q, add(q), add(p), [[0, 0], [1.5, 0], [1.5, 0.14], [0, 0.14]], f.n);
    surf(c, LEAD).quad(add(p), add(q), add(q2), add(p2), [[0, 0], [1.5, 0], [1.5, d], [0, d]], n);
  }
  fbox(T, f, t0 - 0.06, t1 + 0.06, y - 0.14, y, 0, d + 0.1);
}

// ---------------- openings ----------------
/** what the shop sells: tea, printed cottons, corn, cotton wool (the variant's low bits) */
const TRADE = ['tea', 'cloth', 'grain', 'cotton'] as const;

const openings: Part = (c) => {
  const kind = c.b.kind;
  if (kind === 'shipyard') return;
  const lit = () => c.b.litWindows && c.r() < 0.72;
  const old = oldHouse(c), f0 = c.front, paint = PAINT[c.ch.accent];
  const church = kind === 'temple', keep = kind === 'landmark';
  const dId = church || cathedral(c) ? 'en.portal' : kind === 'warehouse' ? 'en.load' : 'en.door';
  const dw = asz(dId).w, dt = c.doorT;
  const towerDoor = church && !cathedral(c) && c.feats.has('belltower') && c.doorF === f0;
  const doorOut = towerDoor ? 0.14 : c.doorF === f0 ? -c.arcade : 0;
  doorAt(c, c.doorF, towerDoor ? f0.len / 2 : dt, { id: dId, frame: old || kind === 'warehouse' ? OAK : church || dressed(c) ? SMOOTH : DEAL, step: SMOOTH, tint: church ? WHITE : kind === 'warehouse' ? mul(paint, 1.35) : mul(paint, 1.5), d: doorOut, pad: 0.09, lit: c.b.litWindows && dId !== 'en.load' });
  if (dId === 'en.door' && !old && !(c.arcade > 0)) { // flat hood on carved brackets
    const y = c.base + asz(dId).h + 0.12;
    for (const s of [-1, 1]) fbox(surf(c, DEAL), c.doorF, dt + s * 0.6 - 0.07, dt + s * 0.6 + 0.07, y - 0.32, y, 0, 0.34);
    fbox(surf(c, DEAL), c.doorF, dt - 0.78, dt + 0.78, y, y + 0.12, 0, 0.5);
    surf(c, LEAD).quadW(fp(c.doorF, dt - 0.78, y + 0.125, 0.5), fp(c.doorF, dt + 0.78, y + 0.125, 0.5), fp(c.doorF, dt + 0.78, y + 0.2, 0), fp(c.doorF, dt - 0.78, y + 0.2, 0), c.doorF.u, c.doorF.n, 0, 0, [0, 1, 0]);
  }

  // shop and coffee-house fronts
  const front = kind === 'shop' || kind === 'tavern';
  if ((front && c.arcade === 0) || (c.arcade > 0 && !church)) {
    const id = kind === 'tavern' ? 'en.shop4' : `en.shop${kind === 'shop' ? c.ch.tint : 2 + (c.ch.tint % 2)}`, w = asz(id).w, h = asz(id).h, d = -c.arcade;
    const runs: [number, number][] = c.doorF === f0 ? [[0.04, dt - dw / 2 - 0.12], [dt + dw / 2 + 0.12, f0.len - 0.04]] : [[0.04, f0.len - 0.04]];
    const paintS: Surface = { mat: 'wood', tint: mul(kind === 'tavern' ? [0.46, 0.33, 0.24] : PAINT[[0, 1, 2, 3][c.ch.tint]], 0.95) };
    for (const [a, b] of runs) { const n = Math.floor((b - a) / (w + 0.04)); for (let i = 0; i < n; i++) { const t = a + ((i + 0.5) * (b - a)) / n; if (d < 0 && c.arcade > 0) { const civic = kind !== 'shop' && kind !== 'tavern' && kind !== 'market'; adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f0, t, c.base + (civic ? 1.3 : h / 2 + 0.02), d + 0.03), f0.n, civic ? 'en.sash' : id); } else { fbox(surf(c, paintS), f0, t - w / 2 - 0.05, t + w / 2 + 0.05, c.base, c.base + h + 0.05, 0, 0.13); adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f0, t, c.base + h / 2 + 0.02, 0.135), f0.n, id); } } }
    if (c.arcade === 0) { fbox(surf(c, paintS), f0, 0, f0.len, c.base + h + 0.05, c.base + h + 0.2, 0, 0.16); fbox(surf(c, DEAL), f0, 0, f0.len, c.base + h + 0.2, c.base + h + 0.27, 0, 0.22); }
  }

  for (const f of Object.values(c.F)) {
    if (f === c.F.north && !church) continue; // the back is never seen
    if (f !== f0 && !church && !keep) { // a party wall has no windows
      const p = fp(f, f.len / 2, 0, 0.5);
      if (c.P.buildingAt(Math.floor(p[0]), Math.floor(p[2]))) continue;
    }
    const cols = bays(f.len, church ? 1.9 : keep ? 1.9 : kind === 'warehouse' ? 1.7 : old ? 1.7 : 1.22, church ? 0.5 : 0.3);
    if (f === f0) c.cols = cols;
    if (church) {
      const tall = c.H - c.base > 4 ? 0.5 : 0.56, rows = cathedral(c) ? [0.27, 0.74] : [tall];
      const s = c.feats.has('belltower') && !cathedral(c) ? Math.min(2.6, Math.max(1.4, f0.len * 0.42)) : 0;
      for (const t of cols) for (const k of rows) {
        if (f === c.doorF && k === rows[0] && Math.abs(t - dt) < dw / 2 + 0.5) continue;
        if (f === f0 && Math.abs(t - f.len / 2) < s / 2 + 0.45) continue;
        if (cathedral(c) && c.x1 - c.x0 >= 9 && f === f0 && (t < 2.3 || t > f.len - 2.3)) continue;
        windowAt(c, f, t, c.base + (c.H - c.base) * k, { id: 'en.arch', lit: lit(), frame: SMOOTH, pad: 0.07, sill: SMOOTH });
      }
      continue;
    }
    for (let k = 0; k < c.floors; k++) {
      if (k === 0 && f === f0 && (front || c.arcade > 0)) continue;
      const yb = c.base + k * c.fh, d = f === f0 ? jetty(c, k) : 0;
      for (const t of cols) {
        if (f === c.doorF && k === 0 && Math.abs(t - dt) < dw / 2 + 0.5) continue;
        if (kind === 'warehouse') { if (f === f0 && Math.abs(t - f.len / 2) < 1.35) continue; windowAt(c, f, t, yb + 1.35, { id: 'en.dormer', lit: lit(), frame: SMOOTH, pad: 0.06, shutters: PAINT[3] }); continue; }
        if (keep) { windowAt(c, f, t + 0.0, yb + c.fh * 0.5, { id: 'ib.winArch', lit: lit(), frame: SMOOTH, pad: 0.06, d: 0.12 }); continue; }
        if (old) { windowAt(c, f, t, yb + 1.3, { id: 'en.casement', lit: lit(), frame: OAK, pad: 0.05, d: d + 0.05 }); continue; }
        const id = k >= 2 ? 'en.sashLow' : 'en.sash';
        windowAt(c, f, t, yb + (k === 0 ? 1.32 : 1.18), { id, lit: lit(), sill: SMOOTH, pad: 0.03, hood: c.b.wall === 'brick' ? RUBBED : c.trim });
      }
    }
  }
};

// ---------------- roofs ----------------
const overhang = (c: BCtx) => (c.feats.has('crenellated') ? -0.24 : EN.over);
function dormers(c: BCtx): void {
  const b = c.b, D = c.z1 - c.z0;
  if (c.floors < 2 || c.feats.has('crenellated') || ['temple', 'landmark', 'warehouse', 'shipyard', 'market', 'guild'].includes(b.kind)) return;
  if ((b.roof === 'gable' && b.ridge !== 'x') || (b.roof === 'hip' && c.x1 - c.x0 < D) || D < 3.9) return;
  const f = c.front, n = Math.max(1, Math.round((f.len - 1.2) / 1.75)), y = c.H + 0.42, d = -0.5, h = 0.98, w = 0.42;
  const lead = surf(c, LEAD), cheek = surf(c, LEAD);
  for (let i = 0; i < n; i++) {
    const t = b.roof === 'hip' ? f.len / 2 + (i - (n - 1) / 2) * 1.3 : 0.6 + ((i + 0.5) * (f.len - 1.2)) / n;
    if (b.roof === 'hip' && Math.abs(t - f.len / 2) > f.len / 2 - 1.3) continue;
    fbox(cheek, f, t - w, t + w, y - 0.1, y + h, -(D / 2) + 0.35, d);
    adecal(c.K(b.litWindows && c.r() < 0.6 ? 'openLit' : 'open'), fp(f, t, y + 0.44, d), f.n, 'en.dormer');
    // a small hipped or triangular cap
    const m = fp(f, t, y + h + 0.26, d + 0.1), back = fp(f, t, y + h + 0.26, -(D / 2) + 0.4), l = fp(f, t - w - 0.08, y + h, d + 0.1), r = fp(f, t + w + 0.08, y + h, d + 0.1), lb = fp(f, t - w - 0.08, y + h, -(D / 2) + 0.4), rb = fp(f, t + w + 0.08, y + h, -(D / 2) + 0.4);
    surf(c, DEAL).triW(l, r, m, f.u, [0, 1, 0], 0, 0, f.n);
    lead.quadW(l, m, back, lb, f.n, f.u, 0, 0, [-f.u[0], 1.4, -f.u[2]]);
    lead.quadW(r, m, back, rb, f.n, f.u, 0, 0, [f.u[0], 1.4, f.u[2]]);
    fbox(surf(c, DEAL), f, t - w - 0.08, t + w + 0.08, y + h - 0.05, y + h + 0.02, d, d + 0.1);
  }
}
const roof: StyleParts['roof'] = {
  gable: (c) => {
    const j = jetty(c, c.floors - 1);
    if (j > 0) {
      // the old houses' gable follows the top storey out over the street
      const cx = (c.x0 + c.x1) / 2, y = c.H + ((c.x1 - c.x0) / 2) * EN.pitch;
      pitched(c, { form: 'gable', pitch: EN.pitch, over: overhang(c), tile: tile(c), under: OAK, rect: { x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z1 + j, H: c.H } });
      c.ridge = { y, alongX: false, a0: c.z0, a1: c.z1 + j, cm: cx };
      c.roofTop = y;
      const T = surf(c, OAK), f = c.front, h = y - c.H;
      for (const k of [0.3, 0.62]) { const w = (f.len / 2) * (1 - k); fbox(T, f, f.len / 2 - w, f.len / 2 + w, c.H + h * k - 0.06, c.H + h * k + 0.06, j, j + 0.05); }
      fbox(T, f, f.len / 2 - 0.06, f.len / 2 + 0.06, c.H, y - 0.15, j, j + 0.05);
    } else pitched(c, { form: 'gable', pitch: EN.pitch, over: overhang(c), tile: tile(c), under: DEAL });
    dormers(c);
  },
  hip: (c) => {
    pitched(c, { form: 'hip', pitch: EN.pitch, over: overhang(c), tile: tile(c), under: DEAL });
    dormers(c);
  },
  shed: (c) => pitched(c, { form: 'shed', pitch: EN.shed.pitch, over: c.feats.has('crenellated') ? -0.24 : EN.shed.over, tile: tile(c), under: DEAL }),
  flat: (c) => flatRoof(c, LEAD, c.b.wall === 'timber' ? DEAL : c.wall, LEAD, EN.parapet, EN.strip),
  dome: (c) => {
    flatRoof(c, LEAD, STONE, LEAD, EN.domeDeck, EN.strip);
    if (cathedral(c)) return;
    // a lead dome on a low drum
    const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2, r = Math.max(0.8, Math.min(c.x1 - c.x0, c.z1 - c.z0) * 0.36), y0 = c.H;
    ring(surf(c, STONE), cx, cz, y0, y0 + 0.9, r, 8, false, Math.PI / 8);
    ring(surf(c, STONE), cx, cz, y0 + 0.9, y0 + 1.04, r + 0.08, 8, false, Math.PI / 8);
    disc(surf(c, STONE), cx, cz, y0 + 1.04, r + 0.08, 8, Math.PI / 8);
    const top = dome(surf(c, LEAD), cx, cz, y0 + 1.02, r, 0, 12, 5);
    cylinder(surf(c, STONE), surf(c, STONE), cx, cz, top - 0.05, top + 0.35, 0.16, 6);
    vane(c, cx, cz, top + 0.35, 0.4);
  },
};

// ---------------- features ----------------
const SIGN_ICON: Partial<Record<BuildingKind, string>> = { tavern: 'coffee', inn: 'inn', harbor: 'ship', bank: 'grain', guild: 'cloth', market: 'grain', shipyard: 'ship' };
const features: StyleParts['features'] = {
  arcade: () => {}, // built by the shell
  belltower: () => {}, // englishShape.ts pieces, drawn once in the kinds step
  balcony: (c) => {
    // an iron balcony on the first floor, over the door
    if (c.floors < 2 || oldHouse(c)) return;
    const f = c.front, t = c.doorF === f ? c.doorT : f.len / 2, y = c.base + c.fh + 0.06, w = Math.min(1.5, f.len / 2 - 0.1), a = Math.max(0.05, t - w), b = Math.min(f.len - 0.05, t + w), d = 0.55;
    fbox(surf(c, STONE), f, a, b, y - 0.14, y, 0, d, { skip: { bottom: false } });
    const R = c.K('railing');
    R.quadW(fp(f, a, y, d - 0.04), fp(f, b, y, d - 0.04), fp(f, b, y + 0.7, d - 0.04), fp(f, a, y + 0.7, d - 0.04), f.u, [0, 1, 0], 0, y, f.n);
    for (const s of [a + 0.02, b - 0.02]) R.quadW(fp(f, s, y, 0), fp(f, s, y, d), fp(f, s, y + 0.7, d), fp(f, s, y + 0.7, 0), f.n, [0, 1, 0], 0, y, [f.u[0], 0, f.u[2]]);
    fbox(c.K('iron'), f, a, b, y + 0.7, y + 0.75, d - 0.07, d - 0.01);
  },
  crenellated: (c) => crenellate(c, c.b.wall === 'stone' ? c.wall : STONE, 'square'),
  chimney: () => {}, // with the belltower: englishShape.ts
  sign: (c) => hangingSign(c, `en.${c.b.kind === 'shop' ? TRADE[c.ch.tint] : (SIGN_ICON[c.b.kind] ?? 'inn')}`),
};

// ---------------- kinds ----------------
/** centrepiece of a public building: pediment over the middle bays with the City's arms */
function centre(c: BCtx, arms = true): void {
  const f = c.front, t = f.len / 2;
  let w = Math.min(1.7, f.len * 0.3);
  const y = c.b.roof === 'flat' || c.b.roof === 'dome' ? c.H - 0.55 : c.H - 0.14;
  if (c.b.roof === 'gable' && c.b.ridge === 'z') return;
  const gaps = c.cols.slice(1).map((v, i) => (v + c.cols[i]) / 2), near = (v: number) => gaps.reduce((a, g) => (Math.abs(g - v) < Math.abs(a - v) ? g : a), gaps[0] ?? v);
  w = Math.max(0.9, near(t + w) - t);
  for (const s of [-1, 1]) fbox(surf(c, SMOOTH), f, t + s * w - 0.12, t + s * w + 0.12, c.base + (c.arcade > 0 ? c.fh : 0.3), y, 0, 0.1);
  pediment(c, f, t - w - 0.1, t + w + 0.1, y, w * 0.6, 0.26, SMOOTH);
  if (arms && w > 1.25) wallDecal(c, f, t, y + 0.44, 'en.arms', 0.24, true);
}
const lamp = (c: BCtx) => {
  const f = c.doorF, t = Math.max(0.3, c.doorT - 0.95), y = c.base + 2.0;
  fbox(c.K('iron'), f, t - 0.02, t + 0.02, y + 0.42, y + 0.46, 0, 0.42);
  const p = fp(f, t, y, 0.34);
  box(c.K('lanternGlass'), [p[0] - 0.12, y + 0.1, p[2] - 0.12], [p[0] + 0.12, y + 0.38, p[2] + 0.12], { uv: 'decal' });
  box(c.K('lanternIron'), [p[0] - 0.15, y + 0.38, p[2] - 0.15], [p[0] + 0.15, y + 0.45, p[2] + 0.15]);
};
const crown = (part?: Part): Part => (c) => { drawMasses(c, masses(c)); part?.(c); };
const kinds: StyleParts['kinds'] = {
  house: crown(),
  warehouse: crown((c) => {
    const f = c.front, t = f.len / 2, y = c.H - (c.ridge && !c.ridge.alongX ? -0.5 : 0.35);
    for (let k = 1; k < c.floors; k++) {
      const yb = c.base + k * c.fh + 0.12;
      fbox(surf(c, STONE), f, t - 0.95, t + 0.95, yb - 0.12, yb, 0, 0.3, { skip: { bottom: false } });
      fbox(surf(c, OAK), f, t - 0.88, t + 0.88, yb, yb + 1.95, 0, 0.05);
      adecal(c.K('open', mul(PAINT[c.ch.accent], 1.35)), fp(f, t, yb + 0.94, 0.055), f.n, 'en.load');
    }
    fbox(surf(c, OAK), f, t - 0.09, t + 0.09, y - 0.09, y + 0.09, 0, 1.0);
    fbox(c.K('iron'), f, t - 0.015, t + 0.015, c.base + 2.6, y - 0.09, 0.84, 0.87);
    crates(c, f, [0.5, f.len - 0.5], 2);
  }),
  market: crown((c) => centre(c)),
  tavern: crown((c) => { lamp(c); if (c.arcade === 0 && c.F.east !== c.doorF && !c.P.buildingAt(c.x1, c.z1 - 1)) barrels(c, c.F.east, [0.5]); }),
  shipyard: crown((c) => timberStack(c, c.F.east, c.F.east.len / 2)),
  harbor: crown((c) => {
    centre(c);
    const x = c.x0 + (c.x1 - c.x0) * 0.5, r = c.ridge;
    flagpole(c, x, r ? (r.alongX ? r.cm : c.z1 - 1) : c.z1 - 0.6, (r ? r.y : c.parapetTop) - 0.1, 2.6, 'flag.en');
  }),
  inn: crown(lamp),
  bank: crown((c) => centre(c)),
  shop: crown(),
  guild: crown((c) => centre(c)),
  palace: crown((c) => { centre(c); lamp(c); }),
  temple: crown((c) => {
    if (cathedral(c)) return;
    // stone urns on the gable, and a cross where there is no steeple
    const r = c.ridge;
    if (r && !r.alongX && !c.feats.has('belltower')) {
      box(c.K('iron'), [r.cm - 0.04, r.y - 0.05, c.z1 + 0.02], [r.cm + 0.04, r.y + 0.75, c.z1 + 0.1]);
      box(c.K('iron'), [r.cm - 0.22, r.y + 0.45, c.z1 + 0.02], [r.cm + 0.22, r.y + 0.53, c.z1 + 0.1]);
    }
  }),
  landmark: crown((c) => { if (c.feats.has('crenellated') && c.b.roof === 'flat') flagpole(c, (c.x0 + c.x1) / 2, c.z0 + 1.2, c.H + 0.5, 4.2, 'flag.en'); }),
};

// ---------------- towers ----------------
function tower(c: BCtx, t: TowerPlan): void {
  const shaft: Surface = c.b.wall === 'brick' || c.b.wall === 'stone' ? c.wall : STONE;
  if (t.crown === 'battlements') {
    c.wall = shaft;
    walls(c, c.H);
    plinth(c, 0.45, STONE);
    doorAt(c, c.doorF, c.doorT, { id: 'en.door', frame: SMOOTH, step: SMOOTH, tint: mul(PAINT[3], 1.2), pad: 0.08 });
    for (const f of [c.F.south, c.F.east, c.F.west]) for (let k = 1; k < c.floors; k++) windowAt(c, f, f.len / 2, c.base + k * c.fh + 1.1, { id: 'ib.winArch', lit: c.b.litWindows && c.r() < 0.5, frame: SMOOTH, pad: 0.06 });
    battlements(c, shaft, 'square', null, true);
    return;
  }
  if (c.b.kind === 'landmark') {
    drawMasses(c, masses(c));
    const ped = c.base + (c.H - c.base) * 0.2;
    for (const f of [c.F.south, c.F.east, c.F.west]) if (f !== c.doorF) adecal(c.K('open'), fp(f, f.len / 2, c.base + (ped - c.base) * 0.55, 0), f.n, 'en.relief');
    doorAt(c, c.doorF, c.doorT, { id: 'en.door', frame: SMOOTH, step: SMOOTH, tint: mul(PAINT[3], 1.2), pad: 0.08 });
    // the gallery's iron rail
    const s = t.side * 0.35, x = (t.x0 + t.x1) / 2, z = (t.z0 + t.z1) / 2, R = c.K('railing'), y = c.H;
    for (const f of Object.values(facesOf(x - s, z - s, x + s, z + s))) R.quadW(fp(f, 0, y, -0.03), fp(f, f.len, y, -0.03), fp(f, f.len, y + 0.5, -0.03), fp(f, 0, y + 0.5, -0.03), f.u, [0, 1, 0], 0, y, f.n);
    return;
  }
  c.wall = shaft;
  walls(c, c.H);
  plinth(c, 0.45, STONE);
  for (let k = 1; k < c.floors; k++) band(c, c.base + k * c.fh - 0.07, 0.14, 0.06, STONE);
  quoins(c, STONE, c.base + 0.45, c.H - 0.2);
  doorAt(c, c.doorF, c.doorT, { id: 'en.door', frame: SMOOTH, step: SMOOTH, tint: mul(PAINT[3], 1.2), pad: 0.08 });
  for (const f of [c.F.south, c.F.east, c.F.west]) for (let k = 1; k < c.floors; k++) for (const v of bays(f.len, 2, 0.3)) {
    if (k === c.floors - 1) adecal(c.K('open'), fp(f, v, c.base + k * c.fh + 1.15, 0), f.n, 'en.louvre');
    else if (k === c.floors - 2) adecal(c.K('openLit'), fp(f, v, c.base + k * c.fh + 1.2, 0.03), f.n, 'en.clock');
    else windowAt(c, f, v, c.base + k * c.fh + 1.15, { id: 'en.arch', lit: false, frame: SMOOTH, pad: 0.05 });
  }
  if (t.x1 - t.x0 < c.x1 - c.x0 || t.z1 - t.z0 < c.z1 - c.z0) box(surf(c, LEAD), [c.x0, c.H - 0.05, c.z0], [c.x1, c.H, c.z1]);
  drawMasses(c, masses(c));
}

const parts: StyleParts = {
  surfaces(b: Building, ch) {
    switch (b.wall) {
      case 'brick':
      case 'adobe':
        return { wall: { mat: 'enBrick', tint: BRICKS[ch.tint] }, trim: STONE };
      case 'stone':
        return { wall: b.kind === 'landmark' ? RAG : STONE, trim: SMOOTH };
      case 'plaster':
        return { wall: { mat: 'limewash', tint: ([[1.0, 0.95, 0.84], [0.94, 0.9, 0.8], [1.0, 0.9, 0.76], [0.9, 0.9, 0.88]] as Tint[])[ch.tint] }, trim: STONE };
      case 'whitewash':
        return { wall: TRIM, trim: STONE };
      case 'timber':
        return { wall: { mat: 'limewash', tint: ([[0.98, 0.93, 0.8], [0.92, 0.86, 0.72], [1.0, 0.97, 0.9], [0.96, 0.84, 0.66]] as Tint[])[ch.tint] }, trim: OAK };
    }
  },
  kindFeatures: { shop: ['sign'], tavern: ['sign'], inn: ['sign'], market: ['arcade'] },
  prepare: enPrepare,
  shell,
  openings,
  roof,
  features,
  kinds,
  tower,
};

export const english: StyleKit = {
  ...iberian,
  id: 'english',
  parts,
  cityWall: (P, x, z, h) => curtainWall(P, x, z, h, { mat: 'ashlar', tint: [0.88, 0.86, 0.8] }, 'square'),
  tower: (P, x, z, h) => wallTower(P, x, z, h, { mat: 'ashlar', tint: [0.88, 0.86, 0.8] }, 'square'),
  jars: (P, cx, cz, h, seed) => jars(P, cx, cz, h, seed, [0.9, 0.78, 0.66]),
  balustrade: (P, x, z, h) => balustrade(P, x, z, h, { stone: STONE, infill: 'balusters' }),
  gate: (P, x, z, h) => gateArch(P, x, z, h, { mat: RAG, trim: STONE, profile: 'round', height: 4.2, merlon: 'square', dress: (P2, f, tc, _hw, crownY, h2, back) => { if (!back) adecal(P2.K('ornament'), fp(f, tc, Math.min(crownY + 0.75, h2 + 3.4), 0.04), f.n, 'en.arms'); } }),
  shipFlavor: 'english',
  flag: 'flag.en',
  treeSprite: (v) => treeOf(['broadleaf', 'poplar', 'broadleaf', 'poplar', 'pine', 'broadleaf'], v),
  country: 'grass',
  wildTrees: ['broadleaf', 'poplar', 'broadleaf', 'broadleaf', 'pine', 'broadleaf'],
};
