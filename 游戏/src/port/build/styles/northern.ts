// Northern style — the Dutch and Baltic trading cities about 1700: Amsterdam, Danzig, Stockholm, and
// Batavia, the same houses limewashed under palms.
// Narrow brick fronts with their gable to the street (crow-stepped, bell, neck or plain spout), white
// stone bands and copings, a hoisting beam in the gable, cross windows with boarded lower halves, a
// raised stoop; and the Cape (`whitewash` + `plastered`): long low thatched houses with scrolled white
// gables, the Company's water mill, the castle with its bell over the gate; tall plain warehouses with a hatch on every floor; brick churches with copper-topped
// towers; pilastered town halls with a round lantern on the roof; round brick towers; the port crane.
//
// All from general knowledge of these cities, not from surveyed buildings. Gables, crowns and chimneys
// are listed in northernShape.ts, which heights.ts measures too.
import { type Tint, type V3, box, cylinder, norm } from '../../kit';
import type { Building, BuildingKind } from '../../layout';
import { CAPE, type Gable, NL, capeEnds, crane, gableOf, halfAt, isCape, isCastle, isCrane, isMill, isWaterMill, mill, northernShape } from '../../northernShape';
import type { Mass } from '../../shapes';
import { WHITE, adecal, arcadeFront, asz, band, barrels, bays, crates, crenellate, doorAt, flagpole, flatRoof, mul, pitched, plinth, quoins, shipyardShed, signFace, surf, timberStack, towerPlan, walls, windowAt } from '../common';
import { type Face, disc, dome, facesOf, fbox, fp, pitchedRoof, ring } from '../geom';
import { drawMasses, frustum } from '../massDraw';
import { SIGN_SWAY } from '../motion';
import { balustrade, curtainWall, gateArch, jars, wallTower } from '../props';
import type { BCtx, Part, StyleKit, StyleParts, Surface, TowerPlan } from '../types';
import { treeOf } from '../types';
import { english } from './english';
import { gableScreen } from './iberian';

// ---------------- palette ----------------
/** red, dark brown, plum, pale orange */
const BRICKS: Tint[] = [[1.0, 0.86, 0.8], [0.68, 0.62, 0.62], [0.86, 0.68, 0.68], [1.16, 0.98, 0.8]];
/** Stockholm limewash: ochre, red ochre, straw, rose */
const PLASTERS: Tint[] = [[0.92, 0.64, 0.3], [0.74, 0.34, 0.22], [0.94, 0.79, 0.5], [0.84, 0.54, 0.4]];
/** boarded houses: barn red, tar brown, ochre, grey */
const BOARDS: Tint[] = [[0.78, 0.3, 0.24], [0.46, 0.38, 0.32], [0.98, 0.76, 0.44], [0.78, 0.8, 0.78]];
const SANDSTONE: Surface = { mat: 'ashlar', tint: [1.0, 0.97, 0.88] };
const TRIM: Surface = { mat: 'limewash', tint: [0.86, 0.82, 0.72] };
/** the trim that shows on a white wall */
const GREY: Surface = { mat: 'limewash', tint: [0.45, 0.47, 0.47] };
const BLUESTONE: Surface = { mat: 'limewash', tint: [0.4, 0.43, 0.46] };
const PAINTED: Surface = { mat: 'wood', tint: [1.18, 1.16, 1.06] };
const OAK: Surface = { mat: 'wood', tint: [0.28, 0.19, 0.13] };
const TAR: Surface = { mat: 'clapboard', tint: [0.66, 0.52, 0.42] };
const COPPER: Surface = { mat: 'copper', tint: [1.0, 1.12, 1.04] };
const GILT: Surface = { mat: 'limewash', tint: [1.12, 0.78, 0.22] };
const LEAD: Surface = { mat: 'screed', tint: [0.52, 0.58, 0.64] };
const CLAY: Surface = { mat: 'terracotta', tint: [0.92, 0.88, 0.84] };
const SLATE: Surface = { mat: 'slate', tint: [1.3, 1.16, 1.02] };
/** black-glazed pantiles */
const GLAZED: Surface = { mat: 'terracotta', tint: [0.4, 0.5, 0.62] };
/** door paint: green, oxblood, blue, brown */
const PAINT: Tint[] = [[0.42, 0.66, 0.48], [0.82, 0.34, 0.28], [0.42, 0.54, 0.78], [0.72, 0.5, 0.34]];
const HATCH: Tint[] = [[0.92, 0.36, 0.28], [0.4, 0.72, 0.5]];
/** the Cape: reed thatch, lime ridges, grey rubble for the castle, small yellow Dutch brick (a smooth wash at this size) for its gate */
const THATCH: Surface = { mat: 'makuti', tint: [1.28, 1.1, 0.8] };
const LIME: Surface = { mat: 'limewash', tint: [0.96, 0.95, 0.9] };
const RUBBLE: Surface = { mat: 'coralRag', tint: [0.7, 0.72, 0.76] };
const KLINKER: Surface = { mat: 'salt', tint: [1.0, 0.84, 0.5] };
const CAPE_GREEN: Tint = [0.3, 0.6, 0.4];

const tile = (c: BCtx): Surface => isCape(c.b) ? THATCH : ({ terracotta: CLAY, slate: SLATE, glazed: GLAZED, plastered: COPPER })[c.b.roofTile] ?? CLAY;
const roles = (c: BCtx): Record<string, Surface> => ({
  nok: LIME,
  bastion: c.wall,
  gate: KLINKER,
  bell: KLINKER,
  cap: LEAD,
  stack: c.b.wall === 'brick' || isCape(c.b) ? c.wall : { mat: 'enBrick', tint: BRICKS[0] },
  tower: c.wall,
  turret: c.wall,
  attic: c.wall,
  tier: SANDSTONE,
  lantern: TRIM,
  trim: c.trim,
  copper: COPPER,
  roof: tile(c),
  tar: TAR,
});
const masses = (c: BCtx): Mass[] => northernShape.masses(c.b, c.ch, towerPlan(c), c.base);
const CIVIC: readonly BuildingKind[] = ['bank', 'guild', 'palace', 'harbor', 'market'];
const civic = (c: BCtx) => CIVIC.includes(c.b.kind);
const boarded = (c: BCtx) => c.b.wall === 'timber' && c.b.kind !== 'shipyard';
const seen = (c: BCtx) => [c.F.south, c.F.east, c.F.west];

// ---------------- pieces ----------------
/** vane and gilt ball; too thin to hide anything, so not listed in northernShape.ts */
function vane(c: BCtx, x: number, z: number, y: number, h = 0.8): void {
  box(c.K('iron'), [x - 0.03, y - 0.15, z - 0.03], [x + 0.03, y + h, z + 0.03]);
  dome(surf(c, GILT), x, z, y, 0.08, 0, 6, 2);
  box(surf(c, GILT), [x - 0.2, y + h - 0.12, z - 0.015], [x + 0.12, y + h, z + 0.015]);
  c.roofTop = Math.max(c.roofTop, y + h);
}

/** draws the listed pieces, then their dressing: clocks, louvres, columns, smoke, vanes */
function pieces(c: BCtx): void {
  const list = masses(c).filter((m) => m.role !== 'measure');
  drawMasses(c, list, roles(c));
  const T = surf(c, c.trim);
  for (const m of list) {
    if (m.t === 'box') {
      const F = facesOf(m.x0, m.z0, m.x1, m.z1), w = m.x1 - m.x0, front = [F.south, F.east, F.west];
      if (m.role === 'stack') {
        const x = (m.x0 + m.x1) / 2, z = (m.z0 + m.z1) / 2, along = w > m.z1 - m.z0;
        for (const s of [-0.16, 0.16]) cylinder(c.K('adobe', [1.1, 0.6, 0.42]), c.K('iron'), x + (along ? s : 0), z + (along ? 0 : s), m.y1, m.y1 + 0.2, 0.08, 7);
        c.P.kit.emit({ at: [x, m.y1 + 0.3, z], kind: 'smoke', rate: 3 });
      } else if (m.role === 'tower') towerDress(c, front, m.y0 + 0.3, m.y1);
      else if (m.role === 'tier') for (const f of front) {
        for (const t of [0.07, f.len - 0.07]) fbox(T, f, t - 0.07, t + 0.07, m.y0, m.y1, 0, 0.05);
        if (m.y1 - m.y0 > 1.35) adecal(c.K('open'), fp(f, f.len / 2, (m.y0 + m.y1) / 2, 0), f.n, 'nl.louvre');
        else fbox(c.K('iron'), f, f.len / 2 - w * 0.17, f.len / 2 + w * 0.17, m.y0 + 0.1, m.y1 - 0.1, 0, 0.02);
      } else if (m.role === 'attic') {
        const f = F.south;
        for (const s of [0, f.len]) fbox(T, f, Math.max(0, s - 0.12), Math.min(f.len, s + 0.12), m.y0, m.y1, 0, 0.04);
        if (m.y1 - m.y0 > 0.6 && f.len > 0.8 && !civic(c)) adecal(c.K('ornament'), fp(f, f.len / 2, (m.y0 + m.y1) / 2 + 0.06, 0.01), f.n, `nl.tablet${c.ch.tint % 3}`);
      }
    } else if (m.t === 'drum') {
      if (m.role === 'lantern') for (let i = 0; i < m.seg; i++) {
        // dark openings between white posts
        const a = (i / m.seg) * Math.PI * 2, r = m.r0 * Math.cos(Math.PI / m.seg), w = m.r0 * 0.24, h = m.y1 - m.y0, n: V3 = [Math.cos(a), 0, Math.sin(a)], u: V3 = [Math.sin(a), 0, -Math.cos(a)];
        if (n[2] < -0.5) continue;
        const P = (s: number, y: number): V3 => [m.x + n[0] * (r + 0.012) + u[0] * w * s, y, m.z + n[2] * (r + 0.012) + u[2] * w * s];
        c.K('iron').quadW(P(-1, m.y0 + h * 0.14), P(1, m.y0 + h * 0.14), P(1, m.y1 - h * 0.12), P(-1, m.y1 - h * 0.12), u, [0, 1, 0], 0, 0, n);
      }
      if (m.role === 'copper' && m.r1 > 0 && m.r1 < 0.16) { // the needle of an onion
        frustum(surf(c, COPPER), { ...m, r0: m.r1, r1: 0, y0: m.y1, y1: m.y1 + m.r1 * 7 });
        vane(c, m.x, m.z, m.y1 + m.r1 * 7 - 0.05);
      }
      if (m.r1 === 0 && (m.r0 > 0.05 || m.role === 'roof') && m.r0 !== 0.31) vane(c, m.x, m.z, m.y1 - 0.05, m.role === 'roof' ? 0.5 : 0.7);
    } else if (m.point === 1) vane(c, m.x, m.z, m.y0 + m.r * 1.45 - 0.05, 0.6);
  }
}

/** a church tower: corner strips, string courses, clocks, belfry openings */
function towerDress(c: BCtx, F: Face[], y0: number, y1: number): void {
  const T = surf(c, c.trim);
  for (const f of F) {
    for (const t of [0.13, f.len - 0.13]) fbox(T, f, t - 0.13, t + 0.13, y0, y1 - 0.18, 0, 0.05);
    fbox(T, f, 0, f.len, y1 - 1.95, y1 - 1.82, 0, 0.09);
    adecal(c.K('open'), fp(f, f.len / 2, y1 - 1.0, 0), f.n, 'nl.louvre');
    if (f.len >= 1.6) adecal(c.K('openLit'), fp(f, f.len / 2, y1 - 2.75, 0.03), f.n, 'nl.clock');
  }
}

/** the masonry screen toward the street, with a stone coping along its outline */
function drawGable(c: BCtx, g: Gable): void {
  const W = surf(c, c.wall), T = surf(c, c.trim), zf = g.front, zb = g.back;
  gableScreen(W, T, g.pts, g.x, zf, zb, c.base);
  const top = g.pts[g.pts.length - 1];
  c.roofTop = Math.max(c.roofTop, g.top);
  const bx = (x0: number, x1: number, y0: number, y1: number, d: number, s = T) => box(s, [g.x + x0, y0, zf - 0.02], [g.x + x1, y1, zf + d], { skip: { bottom: false } });
  // foot moulding, bands across the gable, an ornament for each form
  bx(-g.half - 0.03, g.half + 0.03, g.y0 - 0.09, g.y0 + 0.05, 0.09);
  const rise = g.top - g.knee;
  if (g.form === 'step') for (let y = g.knee + 0.55; y < g.top - 0.5; y += 0.55) { const h = halfAt(g.pts, y + 0.03); bx(-h, h, y, y + 0.07, 0.03); }
  if (g.form === 'neck') for (const s of [-1, 1]) box(surf(c, c.trim), [g.x + s * (g.half - 0.14) - 0.1, g.knee + 0.2, zb + 0.06], [g.x + s * (g.half - 0.14) + 0.1, g.knee + 0.46, zf + 0.04]);
  if (g.form === 'bell' || g.form === 'neck') { const h = halfAt(g.pts, g.knee + rise * 0.8); bx(-h, h, g.knee + rise * 0.76, g.knee + rise * 0.76 + 0.08, 0.05); }
  if (g.form === 'cape' && !g.cross) { const h = halfAt(g.pts, g.knee + rise * 0.6); bx(-h, h, g.knee + rise * 0.58, g.knee + rise * 0.58 + 0.08, 0.05); }
  if (top[0] > 0.15 && c.b.kind !== 'warehouse') box(c.K('iron'), [g.x - 0.03, g.top, zf - 0.18], [g.x + 0.03, g.top + 0.3, zf - 0.12]);

  // what the gable has in it
  const f: Face = { ...c.F.south, a: [c.x0, 0, zf] }, t = g.x - c.x0, lit = c.b.litWindows && c.r() < 0.6;
  const house = !civic(c) && c.b.kind !== 'temple', roomy = g.half * NL.pitch;
  if (c.b.kind === 'warehouse' && !g.cross) {
    hatch(c, f, t, g.y0 + 0.14);
    if (g.half > 2.4) for (const s of [-1, 1]) windowAt(c, f, t + s * 1.35, g.y0 + 0.75, { id: 'nl.attic', lit: false, frame: c.trim, pad: 0.05 });
  } else if (house) {
    const y = g.knee + (g.cross ? 0.1 : Math.min(0.8, 0.45 + roomy * 0.12));
    if (roomy > 2.6 && !g.cross) for (const s of [-1, 1]) windowAt(c, f, t + s * 0.62, y, { id: 'nl.attic', lit, frame: c.trim, pad: 0.05 });
    else windowAt(c, f, t, y, { id: 'nl.attic', lit, frame: c.trim, pad: 0.05 });
  } else if (c.b.kind === 'temple') { if (!c.feats.has('belltower')) windowAt(c, f, t, g.knee + rise * 0.36, { id: 'nl.gothicLow', lit, pad: 0 }); } else {
    adecal(c.K('ornament'), fp(f, t, g.knee + 0.85, 0.02), f.n, 'nl.arms');
    if (roomy > 2.0) for (const s of [-1, 1]) windowAt(c, f, t + s * 1.05, g.knee + 0.7, { id: 'nl.attic', lit, frame: c.trim, pad: 0.05 });
  }
  if (house && g.form !== 'cape') hoist(c, g.x, g.knee + rise * (c.b.kind === 'warehouse' ? 0.86 : 0.72), zf, c.b.kind === 'warehouse' ? 0.95 : 0.62);
}

/** hoisting beam out of a gable, with its rope and hook */
function hoist(c: BCtx, x: number, y: number, z: number, d: number): void {
  box(surf(c, OAK), [x - 0.07, y - 0.08, z - 0.05], [x + 0.07, y + 0.08, z + d], { skip: { bottom: false } });
  const k = z + d - 0.12, I = c.K('iron');
  box(I, [x - 0.015, y - 0.75, k - 0.015], [x + 0.015, y - 0.08, k + 0.015]);
  box(I, [x - 0.06, y - 0.82, k - 0.02], [x + 0.06, y - 0.75, k + 0.02]);
}

/** boarded hatch with its sill */
function hatch(c: BCtx, f: Face, t: number, y: number): void {
  const { w, h } = asz('nl.load');
  fbox(surf(c, c.trim), f, t - w / 2 - 0.09, t + w / 2 + 0.09, y, y + h + 0.09, 0, 0.05);
  fbox(surf(c, BLUESTONE), f, t - w / 2 - 0.14, t + w / 2 + 0.14, y - 0.12, y, 0, 0.2, { skip: { bottom: false } });
  adecal(c.K('open', HATCH[c.ch.accent & 1]), fp(f, t, y + h / 2, 0.05), f.n, 'nl.load');
}

// ---------------- shell ----------------
const LIFT = 0.2;
const stoop = (c: BCtx) => (isCape(c.b) || c.arcade > 0 || ['warehouse', 'temple', 'landmark', 'shipyard', 'shop', 'tavern'].includes(c.b.kind) ? 0 : LIFT);

const shell: Part = (c) => {
  if (c.b.kind === 'shipyard') return shipyardShed(c, { mat: 'clapboard', tint: [0.62, 0.56, 0.5] }, { mat: 'timber', tint: WHITE });
  if (isCrane(c.b)) return; // pieces()
  if (c.feats.has('arcade')) c.arcade = c.z1 - c.z0 >= 2 ? 1 : 0.6;
  walls(c, c.H);
  if (isCape(c.b)) return capeShell(c);
  if (isCastle(c.b)) {
    plinth(c, 0.3, { mat: 'coralRag', tint: [0.56, 0.58, 0.62] }, 0.12);
    band(c, c.H - 0.2, 0.16, 0.07, BLUESTONE);
    return;
  }
  plinth({ ...c, z1: c.z1 - c.arcade }, 0.32, BLUESTONE);
  if (c.arcade > 0) surf(c, { mat: 'flagstone', tint: [0.9, 0.9, 0.9] }).quadW([c.x0, c.base + 0.03, c.z1], [c.x1, c.base + 0.03, c.z1], [c.x1, c.base + 0.03, c.z1 - c.arcade], [c.x0, c.base + 0.03, c.z1 - c.arcade], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0], [1, 1, 0.7, 0.7]);
  const T = surf(c, c.trim), g = gableOf(c.b, c.base), brick = c.b.wall === 'brick' || c.b.wall === 'adobe';
  if (boarded(c)) {
    // white corner boards and a board over every storey
    for (const f of seen(c)) for (const t of [0.07, f.len - 0.07]) fbox(surf(c, PAINTED), f, t - 0.09, t + 0.09, c.base + 0.32, c.H, 0, 0.05);
    for (let k = 1; k < c.floors; k++) band(c, c.base + k * c.fh - 0.05, 0.1, 0.04, PAINTED);
  } else if (c.b.kind === 'temple') {
    // buttresses between the windows
    for (const f of seen(c)) {
      const n = Math.max(1, Math.round((f.len - 0.6) / 1.9));
      for (let i = 0; i <= n; i++) {
        const t = Math.max(0.2, Math.min(f.len - 0.2, (i * f.len) / n));
        if (f === c.front && Math.abs(t - f.len / 2) < 1.6) continue;
        fbox(surf(c, c.wall), f, t - 0.18, t + 0.18, c.base - 0.3, c.H - 0.75, 0, 0.3, { v0: c.base });
        fbox(T, f, t - 0.2, t + 0.2, c.H - 0.75, c.H - 0.65, 0, 0.33);
      }
    }
    band(c, c.H - 0.28, 0.12, 0.06, c.trim);
  } else {
    // stone bands: thin and many under a stepped gable, one at each floor otherwise
    if (brick && g?.form === 'step') for (let y = c.base + 0.75; y < c.H - 0.2; y += c.fh / 3) for (const f of seen(c)) fbox(T, f, 0, f.len, y, y + 0.07, 0, 0.02);
    for (let k = 1; k < c.floors; k++) band(c, c.base + k * c.fh - 0.08, c.b.kind === 'warehouse' ? 0.08 : 0.14, 0.05, c.trim);
    if (c.b.kind === 'landmark' || c.b.kind === 'inn') quoins(c, c.b.wall === 'stone' ? c.trim : SANDSTONE, c.base + 0.32, c.H - 0.3);
    if (civic(c)) pilasters(c);
  }
  // timber cornice wherever an eave (not a gable) meets the wall
  if (['gable', 'hip', 'flat'].includes(c.b.roof) && c.b.kind !== 'landmark' && !c.feats.has('crenellated')) {
    const S = surf(c, c.b.wall === 'whitewash' ? c.trim : PAINTED), y = c.b.roof === 'flat' ? c.H : c.H - 0.2;
    for (const f of seen(c)) {
      if (c.b.roof === 'gable' && (c.b.ridge === 'x') !== (f === c.F.south)) continue;
      fbox(S, f, -0.02, f.len + 0.02, y - 0.34, y - 0.2, 0, 0.07);
      fbox(S, f, -0.02, f.len + 0.02, y - 0.12, y, 0, 0.17);
      if (f === c.F.south) for (let t = 0.15; t < f.len; t += 0.42) fbox(S, f, t - 0.06, t + 0.06, y - 0.24, y - 0.12, 0, 0.14);
    }
  }
  if (c.arcade > 0) arcadeFront(c, { profile: 'round', pier: SANDSTONE, arch: SANDSTONE, bay: 1.9, depth: c.arcade });
};

/** a low grey foot and the stoep: a paved step along the whole front with a white seat at each end */
function capeShell(c: BCtx): void {
  plinth({ ...c, z1: c.z1 - c.arcade }, 0.16, BLUESTONE, 0.04);
  if (c.arcade > 0) { arcadeFront(c, { profile: 'round', pier: LIME, arch: LIME, bay: 1.9, depth: c.arcade }); return; }
  if (c.b.kind === 'warehouse' || c.b.kind === 'temple' || c.b.kind === 'landmark') return;
  const f = c.front, S = surf(c, { mat: 'flagstone', tint: [0.8, 0.78, 0.76] });
  fbox(S, f, 0.05, f.len - 0.05, c.base - 0.3, c.base + 0.12, 0, 0.62);
  for (const t of [0.08, f.len - 0.34]) {
    fbox(surf(c, LIME), f, t, t + 0.26, c.base, c.base + 0.5, 0.04, 0.62);
    fbox(surf(c, LIME), f, t - 0.03, t + 0.29, c.base + 0.5, c.base + 0.56, 0, 0.66);
  }
}

/** window centres on a face (the pilasters stand between them) */
const columns = (c: BCtx, f: Face) => bays(f.len, c.b.kind === 'temple' ? 1.9 : c.b.kind === 'landmark' ? 2 : c.b.kind === 'warehouse' ? 1.55 : 1.18, c.b.kind === 'temple' ? 0.3 : 0.24);

/** a giant order over the upper storeys, standing between the windows */
function pilasters(c: BCtx): void {
  const T = surf(c, c.trim), y0 = c.floors > 1 || c.arcade > 0 ? c.base + c.fh + 0.06 : c.base + 0.32, y1 = c.H - (c.b.roof === 'gable' ? 0.12 : 0.36);
  if (c.arcade > 0 && c.floors < 2) return;
  for (const f of seen(c)) {
    const v = columns(c, f), step = v.length > 1 ? v[1] - v[0] : f.len;
    for (let i = 0; i <= v.length; i++) {
      const t = i === 0 ? 0.13 : i === v.length ? f.len - 0.13 : v[0] + (i - 0.5) * step;
      fbox(T, f, t - 0.09, t + 0.09, y0, y1, 0, 0.09);
      fbox(T, f, t - 0.13, t + 0.13, y1 - 0.2, y1 - 0.04, 0, 0.13);
      fbox(T, f, t - 0.12, t + 0.12, y0, y0 + 0.14, 0, 0.12);
    }
  }
}

// ---------------- openings ----------------
const openings: Part = (c) => {
  const kind = c.b.kind;
  if (kind === 'shipyard' || isCrane(c.b)) return;
  if (isCastle(c.b)) return castleOpenings(c);
  if (isCape(c.b) && kind !== 'temple') return capeOpenings(c);
  const f0 = c.front, church = kind === 'temple', store = kind === 'warehouse', lift = stoop(c), dt = c.doorT;
  const lit = () => c.b.litWindows && c.r() < 0.72;
  const id = church ? 'nl.portal' : store ? 'nl.load' : 'nl.door', dw = asz(id).w;
  const inTower = church && c.feats.has('belltower') && c.b.roof !== 'dome' && c.doorF === f0;
  const at = inTower ? f0.len / 2 : dt, d = inTower ? 0.16 : c.doorF === f0 ? -c.arcade : 0;
  // the door stands on the stoop, one step up from the street
  doorAt({ ...c, base: c.base + lift }, c.doorF, at, { id, frame: church ? SANDSTONE : c.trim, step: BLUESTONE, tint: church ? WHITE : store ? HATCH[c.ch.accent & 1] : PAINT[c.ch.accent], d, pad: church ? 0 : 0.09, lit: c.b.litWindows && !store });
  if (lift) {
    const S = surf(c, BLUESTONE), f = c.doorF, a = Math.max(0.05, at - 0.85), b = Math.min(f.len - 0.05, at + 0.85);
    fbox(S, f, a, b, c.base - 0.3, c.base + LIFT, 0, 0.36);
    fbox(S, f, at - 0.6, at + 0.6, c.base - 0.3, c.base + LIFT / 2, 0.36, 0.58);
    for (const t of [a + 0.03, b - 0.03]) { fbox(c.K('iron'), f, t - 0.02, t + 0.02, c.base + LIFT, c.base + 0.95, 0.31, 0.35); fbox(c.K('iron'), f, t - 0.02, t + 0.02, c.base + 0.91, c.base + 0.95, 0, 0.35); }
  }

  const front = kind === 'shop' || kind === 'tavern';
  if ((front && c.arcade === 0) || (c.arcade > 0 && !church)) {
    const s = `nl.shop${kind === 'tavern' ? 2 : c.ch.tint & 1}`, w = asz(s).w, h = asz(s).h;
    const runs: [number, number][] = c.doorF === f0 ? [[0.08, dt - dw / 2 - 0.12], [dt + dw / 2 + 0.12, f0.len - 0.08]] : [[0.08, f0.len - 0.08]];
    const wood = surf(c, { mat: 'wood', tint: mul(PAINT[kind === 'tavern' ? 3 : c.ch.tint & 1 ? 1 : 0], 0.8) });
    for (const [a, b] of runs) {
      const small = b - a < w + 0.04 || (c.arcade > 0 && !front), sid = small ? 'nl.cross' : s, sw = small ? asz(sid).w : w, n = Math.floor((b - a) / (sw + 0.06));
      for (let i = 0; i < n; i++) {
        const t = a + ((i + 0.5) * (b - a)) / n;
        if (small || c.arcade > 0) windowAt(c, f0, t, c.base + (small ? 1.3 : h / 2 + 0.05), { id: sid, lit: c.b.litWindows, frame: PAINTED, pad: 0.05, d: -c.arcade });
        else { fbox(wood, f0, t - w / 2 - 0.05, t + w / 2 + 0.05, c.base, c.base + h + 0.04, 0, 0.1); adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f0, t, c.base + h / 2 + 0.03, 0.105), f0.n, s); }
      }
    }
    if (c.arcade === 0) { // the wooden pent over a shop front
      const y = c.base + Math.min(2.34, c.fh - 0.12), P = (t: number, dy: number, o: number) => fp(f0, t, y + dy, o);
      fbox(wood, f0, 0.03, f0.len - 0.03, y - 0.08, y - 0.02, 0, 0.42, { skip: { bottom: false } });
      surf(c, LEAD).quadW(P(0.03, 0, 0.44), P(f0.len - 0.03, 0, 0.44), P(f0.len - 0.03, 0.17, 0), P(0.03, 0.17, 0), f0.u, f0.n, 0, 0, [0, 1, 0]);
    }
  }

  for (const f of Object.values(c.F)) {
    if (f === c.F.north) continue; // the back is never seen
    if (f !== f0 && !church) { const p = fp(f, f.len / 2, 0, 0.5); if (c.P.buildingAt(Math.floor(p[0]), Math.floor(p[2]))) continue; } // a party wall has no windows
    const cols = columns(c, f);
    if (f === f0) c.cols = cols;
    if (church) {
      const tall = c.H - c.base >= 4, wid = tall ? 'nl.gothic' : 'nl.gothicLow', half = inTower ? Math.min(2.8, Math.max(1.4, f0.len * 0.4)) / 2 : 0.9;
      for (const t of cols) {
        if (f === f0 && Math.abs(t - f.len / 2) < half + 0.55) continue;
        if (f === c.doorF && Math.abs(t - at) < dw / 2 + 0.5) continue;
        windowAt(c, f, t, c.base + (c.H - c.base) * (tall ? 0.5 : 0.56), { id: wid, lit: lit(), sill: c.trim, pad: 0 });
      }
      continue;
    }
    for (let k = 0; k < c.floors; k++) {
      if (k === 0 && f === f0 && (front || c.arcade > 0)) continue;
      const yb = c.base + k * c.fh;
      for (const t of cols) {
        if (f === c.doorF && k === 0 && Math.abs(t - dt) < dw / 2 + 0.44) continue;
        if (store) {
          if (f === f0 && Math.abs(t - f.len / 2) < 1.05) continue;
          windowAt(c, f, t, yb + 1.3, { id: 'nl.attic', lit: lit(), frame: c.trim, pad: 0.05, shutters: f.len / cols.length > 1.45 ? mul(HATCH[c.ch.accent & 1], 0.8) : null });
          continue;
        }
        if (kind === 'landmark') { windowAt(c, f, t, yb + c.fh * 0.5, { id: 'nl.attic', lit: lit(), frame: c.trim, pad: 0.07 }); continue; }
        // cross windows; the newer fronts have sashes
        const newer = c.ch.ornament === 1 && c.b.wall !== 'whitewash' && !boarded(c);
        const shut = c.r() < 0.4 ? (c.b.wall === 'whitewash' || c.ch.accent !== 1 ? 'nl.crossGreen' : 'nl.crossRed') : 'nl.cross';
        const wid = newer ? (k >= 2 ? 'en.sashLow' : 'en.sash') : shut;
        windowAt(c, f, t, yb + Math.min(c.fh - 0.9, k ? 1.18 : 1.3), { id: wid, lit: lit(), frame: boarded(c) ? PAINTED : undefined, pad: 0.04, sill: c.trim, hood: c.trim });
      }
    }
  }
  if (store) for (let k = 1; k < c.floors; k++) hatch(c, f0, f0.len / 2, c.base + k * c.fh + 0.18);
};

/** Cape fronts: a green divided door, small-paned casements between green shutters, evenly either side */
function capeOpenings(c: BCtx): void {
  const f0 = c.front, store = c.b.kind === 'warehouse', dt = c.doorT, lit = () => c.b.litWindows && c.r() < 0.72;
  const lift = c.arcade > 0 || store || c.b.kind === 'landmark' ? 0 : 0.12, id = store ? 'nl.load' : 'nl.door', dw = asz(id).w;
  doorAt({ ...c, base: c.base + lift }, c.doorF, dt, { id, frame: LIME, step: BLUESTONE, tint: mul(CAPE_GREEN, 1.25), d: c.doorF === f0 ? -c.arcade : 0, pad: 0.12, lit: c.b.litWindows && !store });
  const wheel = isWaterMill(c.b) ? f0.len - wheelR(c) - 0.35 : Infinity;
  for (const f of seen(c)) {
    if (f !== f0) { const p = fp(f, f.len / 2, 0, 0.5); if (c.P.buildingAt(Math.floor(p[0]), Math.floor(p[2]))) continue; }
    const wid = store ? 'nl.attic' : 'nl.cross', ww = asz(wid).w, step = store ? 1.7 : 2.0, d = f === f0 ? -c.arcade : 0;
    // on the front the windows stand in even steps out from the door
    const cols: number[] = [];
    if (f === c.doorF) for (const s of [-1, 1]) for (let t = dt + s * (dw / 2 + 1.15); t > ww / 2 + 0.5 && t < f.len - ww / 2 - 0.5; t += s * step) cols.push(t);
    else cols.push(...bays(f.len, step, 0.35));
    if (f === f0) c.cols = cols;
    for (let k = 0; k < c.floors; k++) for (const t of cols) {
      if (f === f0 && Math.abs(t - wheel) < wheelR(c) + 0.6) continue;
      windowAt(c, f, t, c.base + k * c.fh + (store ? 1.45 : 1.32), { id: wid, lit: lit(), frame: LIME, pad: 0.07, sill: LIME, shutters: CAPE_GREEN, d: k ? 0 : d });
    }
    if (f === f0) for (let k = 1; k < c.floors; k++) windowAt(c, f, dt, c.base + k * c.fh + 1.32, { id: wid, lit: lit(), frame: LIME, pad: 0.07, sill: LIME, shutters: CAPE_GREEN });
  }
}
/** the castle's wall is blind but for its gate */
function castleOpenings(c: BCtx): void {
  const f = c.front;
  if (c.doorF === f) doorAt(c, f, c.doorT, { id: 'ib.wide', frame: BLUESTONE, step: BLUESTONE, tint: [0.62, 0.42, 0.3], d: 0.42, pad: 0.14 });
  else doorAt(c, c.doorF, c.doorT, { id: 'nl.door', frame: BLUESTONE, step: BLUESTONE, tint: PAINT[3], pad: 0.1 });
}

// ---------------- roofs ----------------
/** a thick blanket of reed; between end gables it stops short of both, behind a street gable of that one */
function thatch(c: BCtx, form: 'gable' | 'hip'): void {
  const g = gableOf(c.b, c.base), ends = capeEnds(c.b, c.base), o = NL.over, R = { x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z1 };
  if (ends) { R.x0 += CAPE.thick - CAPE.out + o - 0.02; R.x1 -= CAPE.thick - CAPE.out + o - 0.02; }
  if (g && !g.cross) R.z1 = g.back + 0.02 - o;
  const alongX = form === 'hip' ? R.x1 - R.x0 >= R.z1 - R.z0 : c.b.ridge === 'x', T = surf(c, THATCH);
  const r = pitchedRoof({ ...R, H: c.H, form, alongX, pitch: NL.pitch, over: o, tile: T, under: surf(c, { mat: 'makuti', tint: [0.9, 0.76, 0.54] }), endWall: ends || (g && !g.cross) ? null : surf(c, c.wall), wallV0: c.base, ridgeCap: false, thickness: 0.3 });
  c.roofTop = r.ridgeY;
  c.ridge = { y: r.ridgeY, alongX, a0: r.ridgeA[0], a1: r.ridgeA[1], cm: r.cm };
  if (ends) {
    const W = surf(c, c.wall), L = surf(c, c.trim);
    gableScreen(W, L, ends.pts, ends.z, c.x0 - CAPE.out, c.x0 - CAPE.out + CAPE.thick, c.base, true);
    gableScreen(W, L, ends.pts, ends.z, c.x1 + CAPE.out, c.x1 + CAPE.out - CAPE.thick, c.base, true);
    c.roofTop = ends.pts[ends.pts.length - 1][1];
  }
  if (g?.cross) crossRoof(c, g);
  if (g) drawGable(c, g);
}
const overhang = (c: BCtx) => (c.feats.has('crenellated') ? -0.24 : NL.over);
const roof: StyleParts['roof'] = {
  gable: (c) => {
    if (isCape(c.b)) return thatch(c, 'gable');
    const g = gableOf(c.b, c.base), s = { form: 'gable' as const, pitch: NL.pitch, over: overhang(c), tile: tile(c), under: PAINTED };
    if (g && !g.cross) {
      // the roof stops behind the gable
      pitched(c, { ...s, rect: { x0: c.x0, x1: c.x1, z0: c.z0, z1: g.back + 0.02 - s.over, H: c.H } });
      const y = c.H + g.half * NL.pitch;
      c.ridge = { y, alongX: false, a0: c.z0, a1: g.back, cm: g.x };
      c.roofTop = y;
    } else pitched(c, s);
    if (g?.cross) crossRoof(c, g);
    if (g) drawGable(c, g);
    else if (boarded(c) && c.b.ridge === 'z' && !c.feats.has('crenellated')) boardGable(c);
  },
  hip: (c) => {
    if (isCape(c.b)) return thatch(c, 'hip');
    pitched(c, { form: 'hip', pitch: NL.pitch, over: overhang(c), tile: tile(c), under: PAINTED });
    const g = gableOf(c.b, c.base);
    if (g?.cross) crossRoof(c, g);
    if (g) drawGable(c, g);
  },
  shed: (c) => pitched(c, { form: 'shed', pitch: NL.shed.pitch, over: overhang(c), tile: tile(c), under: PAINTED }),
  flat: (c) => { if (!isCrane(c.b)) flatRoof(c, LEAD, c.b.wall === 'timber' ? PAINTED : c.wall, isCastle(c.b) ? { mat: 'flagstone', tint: [0.82, 0.8, 0.78] } : LEAD, NL.parapet, NL.strip); },
  dome: (c) => {
    flatRoof(c, LEAD, c.wall, LEAD, NL.domeDeck, NL.strip);
    const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2, r = Math.max(0.8, Math.min(c.x1 - c.x0, c.z1 - c.z0) * NL.radius), y0 = c.H;
    const S = surf(c, c.trim);
    ring(surf(c, c.wall), cx, cz, y0, y0 + 0.9, r, 16, false, Math.PI / 16);
    ring(S, cx, cz, y0 + 0.9, y0 + 1.04, r + 0.08, 16, false, Math.PI / 16);
    disc(S, cx, cz, y0 + 1.04, r + 0.08, 16, Math.PI / 16);
    const top = dome(surf(c, COPPER), cx, cz, y0 + NL.drum, r, 0, 12, 5);
    cylinder(S, S, cx, cz, top - 0.05, top + 0.35, 0.16, 6);
    vane(c, cx, cz, top + 0.35, 0.4);
  },
};
/** the small roof behind a gable in the middle of a long front */
function crossRoof(c: BCtx, g: Gable): void {
  pitchedRoof({ x0: g.x - g.half, x1: g.x + g.half, z0: g.cross!.z0 + 0.1, z1: g.back + 0.02 - 0.08, H: g.knee, form: 'gable', alongX: false, pitch: NL.pitch, over: 0.08, tile: surf(c, tile(c)), under: surf(c, PAINTED), endWall: null, wallV0: c.base, ridgeCap: false });
}
/** a boarded house: white barge boards, a window and a beam under the open gable */
function boardGable(c: BCtx): void {
  const f = c.front, half = f.len / 2, W = surf(c, PAINTED), e = NL.over, z = c.z1 + e + 0.01, y = c.H + half * NL.pitch;
  for (const s of [-1, 1]) {
    const a: V3 = [c.x0 + half + s * (half + e), c.H - e * NL.pitch, z], b: V3 = [c.x0 + half, y, z], dn = (p: V3): V3 => [p[0], p[1] - 0.24, z];
    W.quadW(dn(a), dn(b), b, a, norm([-s, NL.pitch, 0]), [0, 1, 0], 0, 0, [0, 0, 1]);
  }
  fbox(W, f, 0, f.len, c.H - 0.05, c.H + 0.07, 0, 0.05);
  windowAt(c, f, half, c.H + Math.min(0.85, half * 0.42), { id: 'nl.attic', lit: c.b.litWindows, frame: PAINTED, pad: 0.05 });
  hoist(c, c.x0 + half, y - 0.42, c.z1, 0.75);
}

// ---------------- features ----------------
const SIGN: Partial<Record<BuildingKind, string>> = { tavern: 'jug', inn: 'herring', harbor: 'ship', bank: 'scales', guild: 'cloth', market: 'scales', shipyard: 'ship', warehouse: 'ship' };
/** a board swinging on an iron arm, as common.ts hangingSign (that one takes only `sign.*` pictures) */
function sign(c: BCtx): void {
  const id = `nl.sign.${SIGN[c.b.kind] ?? (c.ch.tint & 1 ? 'cloth' : 'bread')}`, { w, h } = asz(id), y = Math.min(c.base + c.fh + 0.25, c.H - 0.2), I = c.K('iron');
  const side = signFace(c), f = side ?? c.front, t = side ? 0.32 : f.len - 0.3, d = side ? 0 : c.arcade > 0 || c.b.kind === 'shop' || c.b.kind === 'tavern' ? 0.1 : 0;
  // off a side wall the board faces the street; on a front in a row it hangs flat under a short arm
  if (side) {
    fbox(I, f, t - 0.03, t + 0.03, y - 0.05, y + 0.02, 0, w + 0.25);
    fbox(I, f, t - 0.02, t + 0.02, y - 0.35, y - 0.05, 0, 0.05);
    const o = 0.15 + w / 2;
    c.P.kit.animated({ kind: 'sway', pivot: fp(f, t, y - 0.12, o), axis: norm([f.n[0], 0, f.n[2] + 0.9]), amplitude: SIGN_SWAY, frequency: 0.3, followsWind: true }, () => {
      for (const n of [[0, 0, 1], [0, 0, -1]] as const) adecal(c.K('ornament'), fp(f, t, y - 0.12 - h / 2, o), [...n], id, n[2] < 0, 0.012);
    });
    return;
  }
  const m = t - w / 2 - 0.1;
  fbox(I, f, m - w / 2, m + w / 2, y - 0.02, y + 0.04, 0, 0.5 + d);
  c.P.kit.animated({ kind: 'sway', pivot: fp(f, m, y, 0.48 + d), axis: norm([f.u[0] * 0.6 + f.n[0] * 0.8, 0, f.u[2] * 0.6 + f.n[2] * 0.8]), amplitude: SIGN_SWAY * 0.8, frequency: 0.3, followsWind: true }, () =>
    adecal(c.K('ornament'), fp(f, m, y - 0.04 - h / 2, 0.48 + d), f.n, id, false, 0.01));
}
const features: StyleParts['features'] = {
  arcade: () => {}, // built by the shell
  belltower: () => {}, // northernShape.ts pieces, drawn in the kinds step
  balcony: (c) => {
    if (c.floors < 2 || isCrane(c.b)) return;
    const f = c.front, t = c.doorF === f ? c.doorT : f.len / 2, y = c.base + c.fh + 0.06, a = Math.max(0.05, t - 1.2), b = Math.min(f.len - 0.05, t + 1.2), d = 0.55, R = c.K('railing');
    fbox(surf(c, BLUESTONE), f, a, b, y - 0.14, y, 0, d, { skip: { bottom: false } });
    R.quadW(fp(f, a, y, d - 0.04), fp(f, b, y, d - 0.04), fp(f, b, y + 0.7, d - 0.04), fp(f, a, y + 0.7, d - 0.04), f.u, [0, 1, 0], 0, y, f.n);
    for (const s of [a + 0.02, b - 0.02]) R.quadW(fp(f, s, y, 0), fp(f, s, y, d), fp(f, s, y + 0.7, d), fp(f, s, y + 0.7, 0), f.n, [0, 1, 0], 0, y, [f.u[0], 0, f.u[2]]);
    fbox(c.K('iron'), f, a, b, y + 0.7, y + 0.75, d - 0.07, d - 0.01);
  },
  crenellated: (c) => crenellate(c, c.wall, 'square'),
  chimney: () => {}, // with the belltower
  sign,
};

// ---------------- kinds ----------------
/** pediment over the middle bays, with the city's arms */
function pediment(c: BCtx): void {
  if (isCape(c.b)) return;
  if (c.b.roof === 'gable' && c.b.ridge === 'z') return;
  const f = c.front, t = f.len / 2, w = Math.min(1.9, f.len * 0.3), y = c.b.roof === 'hip' || c.b.roof === 'gable' ? c.H - 0.2 : c.H, h = w * 0.62, d = 0.3, T = surf(c, c.trim);
  if (c.b.roof === 'flat') { if (!c.feats.has('crenellated') && f.len >= 3) adecal(c.K('ornament'), fp(f, t, c.H + 0.5, 0.2), f.n, 'nl.arms'); return; } // on the attic panel
  surf(c, c.wall).triW(fp(f, t - w, y, d - 0.05), fp(f, t + w, y, d - 0.05), fp(f, t, y + h, d - 0.05), f.u, [0, 1, 0], 0, 0, f.n);
  for (const s of [-1, 1]) {
    const p = (k: number, dy: number, o: number) => fp(f, t + s * w * k, y + h * (1 - k) + dy, o), n: V3 = [f.u[0] * s * h, w, f.u[2] * s * h];
    T.quad(p(1.06, 0, d + 0.06), p(0, 0, d + 0.06), p(0, 0.14, d + 0.06), p(1.06, 0.14, d + 0.06), [[0, 0], [1.5, 0], [1.5, 0.14], [0, 0.14]], f.n);
    surf(c, LEAD).quad(p(1.06, 0.14, d + 0.06), p(0, 0.14, d + 0.06), p(0, 0.14, -0.6), p(1.06, 0.14, -0.6), [[0, 0], [1.5, 0], [1.5, d], [0, d]], n);
  }
  fbox(T, f, t - w - 0.12, t + w + 0.12, y - 0.13, y + 0.02, 0, d + 0.1);
  if (w > 1.2) adecal(c.K('ornament'), fp(f, t, y + 0.5, d - 0.03), f.n, 'nl.arms');
}
const lamp = (c: BCtx) => {
  const f = c.doorF, t = Math.max(0.3, c.doorT - 0.95), y = c.base + 2.05, p = fp(f, t, y, 0.5);
  fbox(c.K('iron'), f, t - 0.02, t + 0.02, y + 0.42, y + 0.46, 0, 0.55);
  box(c.K('lanternGlass'), [p[0] - 0.12, y + 0.1, p[2] - 0.12], [p[0] + 0.12, y + 0.38, p[2] + 0.12], { uv: 'decal' });
  box(c.K('lanternIron'), [p[0] - 0.15, y + 0.38, p[2] - 0.15], [p[0] + 0.15, y + 0.45, p[2] + 0.15]);
};
const crown = (part?: Part): Part => (c) => { pieces(c); part?.(c); };

/** the crane's sloping roof, passage, hatches, wheel and tackle on the pieces of craneMasses */
function craneDress(c: BCtx): void {
  const k = crane(c.b, c.base), f: Face = { ...c.F.south, a: [c.x0, 0, k.zt] }, mid = k.cx - c.x0, T = surf(c, OAK);
  const x0 = k.cx - k.hw - 0.08, x1 = k.cx + k.hw + 0.08, zf = k.z1 + k.out1;
  pitchedRoof({ x0, x1, z0: k.z0, z1: zf, H: k.y2, form: 'gable', alongX: false, pitch: k.rise / (k.hw + 0.08), over: 0.16, tile: surf(c, tile(c)), under: T, endWall: surf(c, TAR), wallV0: c.base, ridgeCap: true });
  const gap = k.hw * 0.7;
  fbox(c.K('iron'), f, mid - gap, mid + gap, c.base, k.y0 - 0.15, 0, 0.02); // the dark passage under it
  for (const [z, y0, y1, h] of [[k.z1 + k.out0, k.y0, k.y1, k.hw], [zf, k.y1, k.y2, k.hw + 0.08]] as const) {
    const g: Face = { ...f, a: [c.x0, 0, z] };
    for (const t of [-h + 0.07, h - 0.07]) fbox(T, g, mid + t - 0.08, mid + t + 0.08, y0, y1, 0, 0.05);
    for (const y of [y0, y1 - 0.12]) fbox(T, g, mid - h, mid + h, y, y + 0.12, 0, 0.06);
    if (y1 - y0 > 1.7) adecal(c.K('open', [0.72, 0.5, 0.36]), fp(g, mid, (y0 + y1) / 2, 0), g.n, 'nl.load');
  }
  // the undersides of the overhangs
  for (const [y, za, zb, h] of [[k.y0, k.zt - 0.2, k.z1 + k.out0, k.hw], [k.y1, k.z1 + k.out0, zf, k.hw + 0.08]] as const)
    surf(c, TAR).quadW([k.cx - h, y, za], [k.cx + h, y, za], [k.cx + h, y, zb], [k.cx - h, y, zb], [1, 0, 0], [0, 0, 1], 0, 0, [0, -1, 0], [0.4, 0.4, 0.5, 0.5]);
  // braces, jib and tackle
  for (const s of [-1, 1]) box(T, [k.cx + s * (k.hw - 0.1) - 0.07, k.y1 - 0.45, k.z1 + k.out0], [k.cx + s * (k.hw - 0.1) + 0.07, k.y1, zf - 0.15], { skip: { bottom: false } });
  const yj = k.y2 + k.rise * 0.42, zj = zf + 0.55, I = c.K('iron');
  box(T, [k.cx - 0.11, yj - 0.11, zf - 0.1], [k.cx + 0.11, yj + 0.11, zj + 0.1], { skip: { bottom: false } });
  const hook = c.base + 1.6;
  for (const s of [-0.06, 0.06]) box(I, [k.cx + s - 0.015, hook + 0.3, zj - 0.015], [k.cx + s + 0.015, yj - 0.1, zj + 0.015]);
  box(T, [k.cx - 0.12, hook + 0.1, zj - 0.07], [k.cx + 0.12, hook + 0.36, zj + 0.07], { skip: { bottom: false } });
  box(I, [k.cx - 0.03, hook - 0.12, zj - 0.03], [k.cx + 0.03, hook + 0.1, zj + 0.03]);
  // the towers' windows and a stone ring at every floor
  for (const x of [c.x0 + k.r, c.x1 - k.r]) roundDress(c, x, k.zt, k.r, k.H);
  const y = k.H + NL.parapet + NL.coping;
  band({ ...c, z1: k.zt }, y - 0.12, 0.1, 0.05, c.trim);
  surf(c, LEAD).quadW([c.x0, y + 0.01, k.zt], [c.x1, y + 0.01, k.zt], [c.x1, y + 0.01, c.z0], [c.x0, y + 0.01, c.z0], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
  apron(c);
}
/** paved foot under round towers, whose footprint shows at the corners */
const apron = (c: BCtx) => box(surf(c, { mat: 'flagstone', tint: [0.9, 0.9, 0.9] }), [c.x0 - 0.04, c.base - 0.3, c.z0 - 0.04], [c.x1 + 0.04, c.base + 0.05, c.z1 + 0.04]);
/** small windows and stone rings on a round brick tower */
function roundDress(c: BCtx, x: number, z: number, r: number, H: number): void {
  for (let k = 1; k < c.floors; k++) {
    const y = c.base + k * c.fh;
    ring(surf(c, c.trim), x, z, y - 0.06, y + 0.06, r + 0.035, 16, false, Math.PI / 16);
    for (const a of k % 2 ? [90] : [40, 140]) {
      const n: V3 = [Math.cos((a * Math.PI) / 180), 0, Math.sin((a * Math.PI) / 180)];
      if (y + 1.4 < H - 0.4) adecal(c.K(c.b.litWindows && k % 2 ? 'openLit' : 'open'), [x + n[0] * r, y + 1.0, z + n[2] * r], n, 'nl.attic', false, 0.04);
    }
  }
}

// ---------------- the Cape's mill and castle ----------------
const wheelR = (c: BCtx) => Math.min(1.35, (c.H - c.base) * 0.52, c.front.len * 0.2);
/** an overshot wheel on the front, turning in a stone pit, with the wooden trough that feeds it */
function waterWheel(c: BCtx): void {
  const f = c.front, R = wheelR(c), t = f.len - R - 0.35, y = c.base + R + 0.02, d0 = 0.16, d1 = 0.62, O = surf(c, OAK), S = surf(c, { mat: 'coralRag', tint: [0.62, 0.62, 0.62] });
  for (const [a, b, p, q] of [[t - R - 0.22, t + R + 0.22, d1 + 0.1, d1 + 0.3], [t - R - 0.22, t - R - 0.04, 0, d1 + 0.1], [t + R + 0.04, t + R + 0.22, 0, d1 + 0.1]]) fbox(S, f, a, b, c.base - 0.3, c.base + 0.3, p, q);
  c.K('pool').quadW(fp(f, t - R - 0.05, c.base + 0.16, d1 + 0.1), fp(f, t + R + 0.05, c.base + 0.16, d1 + 0.1), fp(f, t + R + 0.05, c.base + 0.16, 0), fp(f, t - R - 0.05, c.base + 0.16, 0), f.u, f.n, 0, 0, [0, 1, 0]);
  const hub = fp(f, t, y, (d0 + d1) / 2);
  c.P.kit.animated({ kind: 'rotate', pivot: hub, axis: [f.n[0], 0, f.n[2]], frequency: 0.07 }, () => {
    const wood = surf(c, { mat: 'wood', tint: [0.5, 0.36, 0.25] }), dark = surf(c, OAK), n = 14;
    const P = (r: number, a: number, d: number): V3 => fp(f, t + Math.cos(a) * r, y + Math.sin(a) * r, d);
    const dir = (a: number): V3 => [f.u[0] * Math.cos(a), Math.sin(a), f.u[2] * Math.cos(a)];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, m = (a + b) / 2;
      for (const [d, s] of [[d1, 1], [d0, -1]] as const) wood.quad(P(R - 0.2, a, d), P(R - 0.2, b, d), P(R, b, d), P(R, a, d), [[0, 0], [0.5, 0], [0.5, 0.2], [0, 0.2]], [f.n[0] * s, 0, f.n[2] * s]);
      const back = dir(m).map((v) => -v) as [number, number, number];
      dark.quad(P(R - 0.2, a, d0), P(R - 0.2, b, d0), P(R - 0.2, b, d1), P(R - 0.2, a, d1), [[0, 0], [0.5, 0], [0.5, 0.5], [0, 0.5]], back);
      dark.quad(P(R - 0.2, a, d0), P(R - 0.2, b, d0), P(R - 0.2, b, d1), P(R - 0.2, a, d1), [[0, 0], [0.5, 0], [0.5, 0.5], [0, 0.5]], dir(m));
      // a bucket board on every step of the rim
      for (const s of [1, -1]) wood.quad(P(R - 0.2, a, d0), P(R + 0.02, a - 0.16, d0), P(R + 0.02, a - 0.16, d1), P(R - 0.2, a, d1), [[0, 0], [0.3, 0], [0.3, 0.5], [0, 0.5]], dir(a + (s * Math.PI) / 2));
    }
    // four spokes through the hub, front and back
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI, u = dir(a), v = dir(a + Math.PI / 2), w = 0.05;
      const Q = (l: number, s: number, d: number): V3 => { const h = fp(f, t, y, d); return [h[0] + u[0] * l + v[0] * s, h[1] + u[1] * l + v[1] * s, h[2] + u[2] * l + v[2] * s]; };
      wood.quad(Q(-R + 0.1, -w, d1 + 0.01), Q(R - 0.1, -w, d1 + 0.01), Q(R - 0.1, w, d1 + 0.01), Q(-R + 0.1, w, d1 + 0.01), [[0, 0], [2, 0], [2, 0.1], [0, 0.1]], [f.n[0], 0, f.n[2]]);
    }
    const H = 0.14, h0 = fp(f, t, y, d0 - 0.1), h1 = fp(f, t, y, d1 + 0.14);
    box(dark, [Math.min(h0[0], h1[0]) - (f.n[0] ? 0 : H), y - H, Math.min(h0[2], h1[2]) - (f.n[2] ? 0 : H)], [Math.max(h0[0], h1[0]) + (f.n[0] ? 0 : H), y + H, Math.max(h0[2], h1[2]) + (f.n[2] ? 0 : H)]);
  });
  // the trough comes along the front from the east
  const yt = y + R + 0.1;
  fbox(O, f, t + 0.1, f.len + 0.55, yt, yt + 0.06, d0 - 0.04, d1 + 0.04, { skip: { bottom: false } });
  for (const d of [d0 - 0.04, d1]) fbox(O, f, t + 0.1, f.len + 0.55, yt + 0.06, yt + 0.26, d, d + 0.05);
  c.K('pool').quadW(fp(f, t + 0.1, yt + 0.17, d1), fp(f, f.len + 0.55, yt + 0.17, d1), fp(f, f.len + 0.55, yt + 0.17, d0), fp(f, t + 0.1, yt + 0.17, d0), f.u, f.n, 0, 0, [0, 1, 0]);
  for (const d of [d0, d1]) fbox(O, f, f.len + 0.36, f.len + 0.46, c.base - 0.3, yt, d - 0.05, d + 0.05);
}
/** cannon gaps in the bastions, pilasters, arms and pediment on the gate, bells in the cage */
function castleDress(c: BCtx): void {
  const list = masses(c), T = surf(c, BLUESTONE), Y = surf(c, LIME);
  for (const m of list) {
    if (m.t !== 'box') continue;
    const F = facesOf(m.x0, m.z0, m.x1, m.z1), f = F.south, w = f.len;
    if (m.role === 'gate') {
      for (const t of [0.14, w - 0.14]) { fbox(Y, f, t - 0.14, t + 0.14, c.base, m.y1 - 0.02, 0, 0.09); fbox(T, f, t - 0.18, t + 0.18, c.base - 0.1, c.base + 0.3, 0, 0.13); }
      const y = c.base + 2.3;
      fbox(Y, f, 0, w, y, y + 0.14, 0, 0.12);
      if (m.y1 - y > 1.6) adecal(c.K('ornament'), fp(f, w / 2, (m.y1 + y) / 2 + 0.05, 0.02), f.n, 'nl.arms');
      // a low pediment on the gate, in front of the bell cage
      const h = 0.5, z = 0.1;
      surf(c, KLINKER).triW(fp(f, 0, m.y1 + 0.12, z), fp(f, w, m.y1 + 0.12, z), fp(f, w / 2, m.y1 + 0.12 + h, z), f.u, [0, 1, 0], 0, 0, f.n);
      for (const s of [0, w]) {
        const n: V3 = [(s ? 1 : -1) * h, w / 2, 0];
        Y.quad(fp(f, s, m.y1 + 0.12, z + 0.05), fp(f, w / 2, m.y1 + 0.12 + h, z + 0.05), fp(f, w / 2, m.y1 + 0.24 + h, z + 0.05), fp(f, s, m.y1 + 0.24, z + 0.05), [[0, 0], [1.5, 0], [1.5, 0.12], [0, 0.12]], f.n);
        Y.quad(fp(f, s, m.y1 + 0.24, z + 0.05), fp(f, w / 2, m.y1 + 0.24 + h, z + 0.05), fp(f, w / 2, m.y1 + 0.24 + h, -0.1), fp(f, s, m.y1 + 0.24, -0.1), [[0, 0], [1.5, 0], [1.5, 0.2], [0, 0.2]], n);
      }
    } else if (m.role === 'bell') for (const g of [F.south, F.east, F.west]) {
      adecal(c.K('open'), fp(g, w / 2, m.y0 + 0.86, 0), g.n, 'ib.belfry');
      for (const t of [0.07, w - 0.07]) fbox(Y, g, t - 0.07, t + 0.07, m.y0, m.y1, 0, 0.04);
    }
  }
  flagpole(c, (c.x0 + c.x1) / 2, c.z0 + (c.z1 - c.z0) * 0.35, c.H + 0.5, 3.6, c.P.port.flag);
}

const kinds: StyleParts['kinds'] = {
  house: crown(),
  warehouse: crown((c) => {
    const g = gableOf(c.b, c.base);
    if (!isCape(c.b) && (!g || g.cross)) hoist(c, (c.x0 + c.x1) / 2, c.H - 0.45, c.z1, 1.0);
    crates(c, c.front, [0.5, c.front.len - 0.5], 2);
  }),
  market: crown(pediment),
  tavern: crown((c) => { lamp(c); if (c.arcade === 0 && c.F.east !== c.doorF && !c.P.buildingAt(c.x1, c.z1 - 1)) barrels(c, c.F.east, [0.9]); }),
  shipyard: crown((c) => timberStack(c, c.F.east, c.F.east.len / 2)),
  harbor: crown((c) => {
    pediment(c);
    const r = c.ridge;
    if (!c.feats.has('belltower')) flagpole(c, (c.x0 + c.x1) / 2, r ? (r.alongX ? r.cm : c.z1 - 1) : c.z1 - 0.6, (r ? r.y : c.parapetTop) - 0.1, 2.6, c.P.port.flag);
  }),
  inn: crown(lamp),
  bank: crown(pediment),
  shop: crown(),
  guild: crown(pediment),
  palace: crown((c) => { pediment(c); lamp(c); }),
  temple: crown(),
  landmark: crown((c) => {
    if (isCrane(c.b)) craneDress(c);
    else if (isWaterMill(c.b)) waterWheel(c);
    else if (isCastle(c.b)) castleDress(c);
    else if (c.feats.has('crenellated') && c.b.roof === 'flat') flagpole(c, (c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2, c.H + 0.5, 3.6, c.P.port.flag);
  }),
};

// ---------------- towers ----------------
/** stage, windows, tail pole and the four turning sails of a tower mill */
function millDress(c: BCtx, t: TowerPlan): void {
  const k = mill(c.b, t, c.base), { x, z } = k, W = surf(c, PAINTED), R = k.r - 0.03;
  ring(surf(c, BLUESTONE), x, z, c.base - 0.3, c.base + 0.35, k.foot + 0.09, 16, false, Math.PI / 16);
  // the stage: a boarded walk round the waist on raking struts, with a white rail
  cylinder(surf(c, OAK), surf(c, { mat: 'wood', tint: [0.72, 0.58, 0.44] }), x, z, k.stage - 0.12, k.stage, R, 16);
  ring(W, x, z, k.stage + 0.5, k.stage + 0.57, R - 0.02, 16);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, X = x + Math.cos(a) * (R - 0.04), Z = z + Math.sin(a) * (R - 0.04);
    box(W, [X - 0.03, k.stage, Z - 0.03], [X + 0.03, k.stage + 0.56, Z + 0.03]);
    if (i % 2) box(surf(c, OAK), [x + Math.cos(a) * (k.foot + 0.12) - 0.05, k.stage - 0.6, z + Math.sin(a) * (k.foot + 0.12) - 0.05], [x + Math.cos(a) * (k.foot + 0.12) + 0.05, k.stage - 0.12, z + Math.sin(a) * (k.foot + 0.12) + 0.05]);
  }
  for (const [a, f] of [[45, 0.3], [135, 0.3], [70, 0.62], [115, 0.62]] as const) {
    const q = (a * Math.PI) / 180, r = k.waist + (k.top - k.waist) * f + 0.02, n: V3 = [Math.cos(q), 0, Math.sin(q)];
    adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), [x + n[0] * r, k.stage + (k.H - k.stage) * f + 0.35, z + n[2] * r], n, 'nl.attic', false, 0.05);
  }
  // the door stands in a small brick porch under the stage, because the foot is narrower than the footprint
  const f = c.doorF, p0 = fp(f, c.doorT - 0.75, 0, 0), p1 = fp(f, c.doorT + 0.75, 0, -(k.r - 0.3));
  box(surf(c, c.wall), [Math.min(p0[0], p1[0]), c.base - 0.3, Math.min(p0[2], p1[2])], [Math.max(p0[0], p1[0]), k.stage - 0.12, Math.max(p0[2], p1[2])], { v0: c.base });
  doorAt(c, f, c.doorT, { id: 'nl.door', frame: c.trim, step: BLUESTONE, tint: PAINT[0], pad: 0.08 });
  // windshaft, then the cross: a stock and a lattice with its cloth on one side of each arm
  box(surf(c, OAK), [x - 0.1, k.hub - 0.1, z + k.top - 0.2], [x + 0.1, k.hub + 0.1, k.front + 0.02]);
  c.P.kit.animated({ kind: 'rotate', pivot: [x, k.hub, k.front], axis: [0, 0, 1], frequency: 0.045 }, () => {
    const wood = surf(c, OAK), pale = surf(c, PAINTED), cloth = surf(c, { mat: 'limewash', tint: [0.98, 0.9, 0.72] });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.42, u: V3 = [Math.cos(a), Math.sin(a), 0], v: V3 = [-Math.sin(a), Math.cos(a), 0];
      /** a flat board from l0 to l1 along the arm and s0 to s1 across it, seen from both sides */
      const slab = (g: typeof wood, l0: number, l1: number, s0: number, s1: number, d: number) => {
        const P = (l: number, s: number): V3 => [x + u[0] * l + v[0] * s, k.hub + u[1] * l + v[1] * s, k.front + d];
        g.quadW(P(l0, s0), P(l1, s0), P(l1, s1), P(l0, s1), u, v, l0, s0, [0, 0, 1]);
        g.quadW(P(l0, s1), P(l1, s1), P(l1, s0), P(l0, s0), u, v, l0, s0, [0, 0, -1]);
      };
      slab(wood, 0, k.sail, -0.07, 0.07, 0.08);
      slab(cloth, 0.62, k.sail - 0.06, 0.07, 0.6, 0.02);
      slab(pale, 0.62, k.sail, 0.58, 0.65, 0.06);
      for (let l = 0.62; l <= k.sail; l += (k.sail - 0.66) / 5) slab(pale, l, l + 0.045, -0.2, 0.62, 0.05);
    }
    box(wood, [x - 0.17, k.hub - 0.17, k.front - 0.02], [x + 0.17, k.hub + 0.17, k.front + 0.16]);
  });
}

function tower(c: BCtx, t: TowerPlan): void {
  if (isMill(c.b)) { pieces(c); apron(c); millDress(c, t); return; }
  const rect = t.x1 - t.x0 < c.x1 - c.x0 || t.z1 - t.z0 < c.z1 - c.z0;
  if (c.feats.has('crenellated')) {
    // a round brick tower; a long footprint keeps a plain wing behind (or beside) it
    const x = (t.x0 + t.x1) / 2, z = (t.z0 + t.z1) / 2, r = t.side / 2;
    if (rect) {
      const R = t.z1 - t.z0 < c.z1 - c.z0 ? { x0: c.x0, x1: c.x1, z0: c.z0, z1: z } : t.x0 > c.x0 ? { x0: c.x0, x1: x, z0: c.z0, z1: c.z1 } : { x0: x, x1: c.x1, z0: c.z0, z1: c.z1 };
      box(surf(c, c.wall), [R.x0, c.base - 0.3, R.z0], [R.x1, c.H, R.z1], { v0: c.base, shadeBottom: 0.7 });
      surf(c, LEAD).quadW([R.x0, c.H + 0.01, R.z1], [R.x1, c.H + 0.01, R.z1], [R.x1, c.H + 0.01, R.z0], [R.x0, c.H + 0.01, R.z0], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
    }
    pieces(c);
    apron(c);
    roundDress(c, x, z, r, c.H);
    ring(surf(c, BLUESTONE), x, z, c.base - 0.3, c.base + 0.35, r + 0.05, 16, false, Math.PI / 16);
    for (let i = 0; i < 16; i++) { // merlons on the parapet, corbels under it
      const a = ((i + 0.5) / 16) * Math.PI * 2, m = (d: number, h: number, y0: number, y1: number) => box(surf(c, c.wall), [x + Math.cos(a) * d - h, y0, z + Math.sin(a) * d - h], [x + Math.cos(a) * d + h, y1, z + Math.sin(a) * d + h], { v0: c.base });
      if (i % 2) m(r + 0.1, 0.12, c.H + 0.5, c.H + 0.85);
    }
    doorAt(c, c.doorF, c.doorT, { id: 'nl.door', frame: c.trim, step: BLUESTONE, tint: PAINT[3], pad: 0.08 });
    return;
  }
  walls(c, c.H);
  plinth(c, 0.45, BLUESTONE);
  if (rect) box(surf(c, LEAD), [c.x0, c.H - 0.05, c.z0], [c.x1, c.H, c.z1]);
  for (let k = 1; k < c.floors; k++) band(c, c.base + k * c.fh - 0.07, 0.14, 0.06, c.trim);
  quoins(c, c.b.wall === 'stone' || c.b.wall === 'whitewash' ? c.trim : SANDSTONE, c.base + 0.45, c.H - 0.2);
  const church = c.b.kind === 'temple' || (c.b.kind === 'landmark' && t.side >= 3);
  doorAt(c, c.doorF, c.doorT, { id: church ? 'nl.portal' : 'nl.door', frame: church ? SANDSTONE : c.trim, step: BLUESTONE, tint: church ? WHITE : PAINT[3], pad: church ? 0 : 0.08 });
  for (const f of seen(c)) for (let k = 1; k < c.floors; k++) for (const v of bays(f.len, 2, 0.3)) {
    const y = c.base + k * c.fh;
    if (church && k === 1 && f === c.doorF) continue;
    if (k === c.floors - 1) adecal(c.K('open'), fp(f, v, y + c.fh * 0.48, 0), f.n, 'nl.louvre');
    else if (k === c.floors - 2) { if (Math.abs(v - f.len / 2) < 0.6 || f.len <= 4) adecal(c.K('openLit'), fp(f, v, y + c.fh * 0.5, 0.03), f.n, 'nl.clock'); } else windowAt(c, f, v, y + c.fh * 0.5, { id: 'nl.gothicLow', lit: false, pad: 0 });
  }
  pieces(c);
}

const parts: StyleParts = {
  surfaces(b: Building, ch) {
    switch (b.wall) {
      case 'brick':
      case 'adobe':
        return { wall: { mat: 'enBrick', tint: BRICKS[ch.tint] }, trim: TRIM };
      case 'stone':
        return isCastle(b) ? { wall: RUBBLE, trim: BLUESTONE } : { wall: SANDSTONE, trim: BLUESTONE };
      case 'plaster':
        return { wall: { mat: 'limewash', tint: PLASTERS[ch.tint] }, trim: TRIM };
      case 'whitewash':
        return { wall: { mat: 'limewash', tint: [1.0, 0.98, 0.93] }, trim: isCape(b) ? LIME : GREY };
      case 'timber':
        return { wall: { mat: 'wood', tint: BOARDS[ch.tint] }, trim: PAINTED };
    }
  },
  kindFeatures: { shop: ['sign'], tavern: ['sign'], inn: ['sign'] },
  prepare: northernShape.prepare,
  shell,
  openings,
  roof,
  features,
  kinds,
  tower,
};

const WALLS: Surface = { mat: 'enBrick', tint: BRICKS[2] };
export const northern: StyleKit = {
  ...english,
  id: 'northern',
  parts,
  cityWall: (P, x, z, h) => curtainWall(P, x, z, h, WALLS, 'square'),
  tower: (P, x, z, h) => wallTower(P, x, z, h, WALLS, 'square'),
  jars: (P, cx, cz, h, seed) => jars(P, cx, cz, h, seed, [0.72, 0.76, 0.84]),
  balustrade: (P, x, z, h) => balustrade(P, x, z, h, { stone: BLUESTONE, infill: 'balusters' }),
  gate: (P, x, z, h) => gateArch(P, x, z, h, { mat: WALLS, trim: SANDSTONE, profile: 'round', height: 4.2, merlon: 'square', dress: (P2, f, tc, _hw, crownY, h2, back) => { if (!back) adecal(P2.K('ornament'), fp(f, tc, Math.min(crownY + 0.75, h2 + 3.4), 0.04), f.n, 'nl.arms'); } }),
  flag: 'flag.nl',
  shipFlag: 'flag.nl',
  treeSprite: (v) => treeOf(['broadleaf', 'poplar', 'broadleaf', 'pine', 'pine', 'broadleaf'], v),
  wildTrees: ['broadleaf', 'poplar', 'broadleaf', 'pine', 'pine', 'broadleaf'],
};
