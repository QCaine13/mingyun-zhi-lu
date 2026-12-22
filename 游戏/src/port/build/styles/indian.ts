// Indian style — the Malabar coast c. 1500 (Calicut, Cochin, Cannanore). Laterite blocks, bare or
// under lime plaster, on a raised moulded plinth; long, steep roofs with deep eaves that make the
// buildings look low, often in two or three tiers, a small vented gable (mukhappu) at the ridge
// ends; timber upper storeys in carved teak panels; verandas on turned, lacquered wooden pillars.
// Per Duarte Barbosa (c. 1516) nobody in Malabar might roof with tiles except the temples and the
// king's palace: every other roof here is palm thatch whatever the designer's tile choice; temple
// sanctums and the coast's mosques carry copper sheet or old flat clay tiles. Temples are walled
// compounds with a gatehouse, a flagstaff and a lamp pillar before a square sanctum under a
// pyramidal roof; the Mappila mosque is a tiered, gabled timber building with no dome and no minaret.
// Town walls are rare: the wall / gate / tower pieces are laterite compound walls and a tiled
// gatehouse (padippura), not a fortress.
//
// Sources read for this kit (original design abstracted from them; no game art imitated):
// - Wikipedia, "Architecture of Kerala" (first half of the article: steep roofs, deep eaves, tiers,
//   gable windows, sagging ridges, laterite + shell-lime plaster, timber frames and wall panels,
//   raised moulded plinths, turned lacquered pillars, nalukettu, padippura, temple compound parts —
//   sreekovil, namaskara mandapam, nalambalam, balikkal, dhwajastambham, deepastambham, kulam —,
//   mosques in temple-like forms with gabled roofs and no minarets, copper finials)
// - Wikipedia, "Mishkal Mosque" (Calicut, 14th c., once five storeys, timber, 24 carved pillars,
//   no dome or minaret, the tank beside it, burnt in the 1510 Portuguese attack)
// - Wikipedia, "Kozhikode" (history section: travellers on the emporium; little on buildings)
// - search summaries only: Duarte Barbosa's Book (Hakluyt-era and later translations, via
//   taylorfrancis / gutenberg listings): tiles reserved to temples and the king's palace; a
//   Portuguese-era account in Kerr's collection (franpritchett.com): straw huts, temples and the
//   palace of stone and lime under tiles; Sahapedia on Kozhikode: Valiyangadi shops thatched with
//   coconut / palmyra leaf until 1935, pandikasala warehouses later converted to houses.
//
// Height model: the analysis (src/port/analyze.ts) has no entry for this style and measures it
// with the Iberian numbers; the steep roofs here are deliberately NOT flattened to match. Real
// proportions (for a per-style entry): pitched roofs rise PITCH = 0.95 per unit of half-span, shed
// 0.75, a tiered roof adds TIER_RISE = 0.45 above a single roof of the same footprint, the flat
// terrace parapet + coping 0.57, the "dome" (a pyramidal sanctum roof) rises 0.95 x half the short
// side + 0.45 finial; crenellations 0.45 + 0.42 (rounded).
import * as THREE from 'three';
import { box, cylinder, type Tint } from '../../kit';
import type { Building, BuildingKind } from '../../layout';
import {
  WHITE,
  adecal,
  battlements,
  bays,
  crates,
  crenellate,
  doorAt,
  flagpole,
  flatRoof,
  hangingSign,
  mul,
  pitched,
  shaftSlits,
  shipyardShed,
  spire,
  surf,
  timberStack,
  wallDecal,
  walls,
  windowAt,
} from '../common';
import { type Face, bx, disc, dome, facesOf, fbox, fp, ring } from '../geom';
import type { MatKey } from '../materials';
import type { BCtx, Part, PortCtx, StyleKit, StyleParts, Surface, TowerPlan } from '../types';
import { treeOf } from '../types';
import { balustrade, curtainWall, fountainWater, gateArch, jars, wallTower } from '../props';
import { thatchStall } from './swahili';

// ---------------- palette ----------------
/** lime plaster over laterite: cream, ochre-washed, grey-green weathered, white */
const LIME: Tint[] = [
  [1.04, 1.0, 0.9],
  [1.08, 0.96, 0.78],
  [0.9, 0.94, 0.88],
  [1.06, 1.05, 1.02],
];
const LAT: Tint[] = [
  [1, 1, 1],
  [1.06, 0.96, 0.9],
  [0.92, 0.9, 0.88],
  [1.1, 1.0, 0.92],
];
const DAUB: Tint[] = [
  [0.74, 0.66, 0.6],
  [0.8, 0.7, 0.6],
  [0.7, 0.64, 0.6],
  [0.78, 0.68, 0.56],
];
const TEAK: Surface = { mat: 'wood', tint: [0.5, 0.25, 0.11] };
const TEAKP: Surface = { mat: 'teakPanel', tint: WHITE };
const LATERITE: Surface = { mat: 'laterite', tint: WHITE };
const PLASTER: Surface = { mat: 'coralLime', tint: [1.04, 1.0, 0.92] };
const THATCH: Surface = { mat: 'makuti', tint: [0.95, 0.92, 0.86] };
const TILE: Surface = { mat: 'panTile', tint: WHITE };
const COPPER: Surface = { mat: 'copper', tint: WHITE };
const BRASS: Tint = [1.55, 1.2, 0.62];
const MAT: Surface = { mat: 'mat', tint: WHITE };

const SIGN_ICON: Partial<Record<BuildingKind, string>> = { tavern: 'tavern', inn: 'inn', bank: 'bank', harbor: 'harbor', shop: 'shop', guild: 'guild', market: 'market', shipyard: 'shipyard' };

/** rise per unit of half-span of the steep Malabar roofs */
export const PITCH = 0.95;
/** extra height a tiered roof adds above a single roof of the same footprint */
export const TIER_RISE = 0.45;
const SHED = 0.75;
/** eave projection of the lower roof: deep, but its edge must stay above a person's head (0.45 x 0.95 = 0.43 drop) */
const EAVE = 0.45;

const crenel = (c: BCtx) => c.feats.has('crenellated');
/** the temple kind: a gable or shed roof makes it the Mappila mosque, anything else a Hindu temple compound */
const isMosque = (c: BCtx) => c.b.kind === 'temple' && (c.b.roof === 'gable' || c.b.roof === 'shed');
const isShrine = (c: BCtx) => c.b.kind === 'temple' && !isMosque(c);
/** tiles only on temples, mosques and the palace (Barbosa); everything else thatch */
function roofSurf(c: BCtx): Surface {
  if (c.b.kind !== 'temple' && c.b.kind !== 'palace' && c.b.kind !== 'landmark') return THATCH;
  switch (c.b.roofTile) {
    case 'terracotta':
      return TILE;
    case 'glazed':
    case 'slate':
      return COPPER;
    case 'plastered':
      return THATCH;
  }
}
const tiered = (c: BCtx) => c.b.kind === 'temple' || c.b.kind === 'palace' || c.b.kind === 'landmark' || (c.b.kind === 'guild' && c.floors > 1);

// ---------------- helpers ----------------
/** A turned, lacquered wooden pillar: black base and capital, red shaft. */
function pillar(c: BCtx | PortCtx, x: number, z: number, y0: number, y1: number, r = 0.08): void {
  const K = 'P' in c ? c.K : c.K;
  const red = K('wood', [0.72, 0.13, 0.07]);
  const blk = K('wood', [0.07, 0.06, 0.055]);
  box(blk, [x - r - 0.03, y0, z - r - 0.03], [x + r + 0.03, y0 + 0.22, z + r + 0.03]);
  cylinder(red, red, x, z, y0 + 0.22, y1 - 0.18, r, 8);
  box(blk, [x - r - 0.05, y1 - 0.18, z - r - 0.05], [x + r + 0.05, y1, z + r + 0.05]);
}

/** A sloped veranda roof along a face (eave at the wall `yb`, front edge `depth` out and `drop` lower), on pillars. */
function veranda(c: BCtx, f: Face, t0: number, t1: number, yb: number, depth: number, drop: number, tile: Surface, posts = true): void {
  const yf = yb - drop;
  const p0 = fp(f, t0, yb, 0);
  const p1 = fp(f, t1, yb, 0);
  const p2 = fp(f, t1, yf, depth);
  const p3 = fp(f, t0, yf, depth);
  const len = Math.hypot(depth, drop);
  const vAxis: [number, number, number] = [-f.n[0] * (depth / len), drop / len, -f.n[2] * (depth / len)];
  const v0 = p3[0] * vAxis[0] + p3[1] * vAxis[1] + p3[2] * vAxis[2];
  const T = surf(c, tile);
  T.quadW(p3, p2, p1, p0, f.u, vAxis, 0, v0, [f.n[0] * 0.6, 1, f.n[2] * 0.6]);
  T.quadW(fp(f, t0, yf - 0.1, depth + 0.02), fp(f, t1, yf - 0.1, depth + 0.02), fp(f, t1, yf, depth + 0.02), fp(f, t0, yf, depth + 0.02), f.u, [0, 1, 0], 0, yf - 0.1, f.n);
  surf(c, TEAK).quadW(p0, p1, p2, p3, f.u, vAxis, 0, v0, [0, -1, 0], [0.55, 0.55, 0.7, 0.7]);
  if (!posts) return;
  const n = Math.max(2, Math.round((t1 - t0) / 1.5) + 1);
  for (let i = 0; i < n; i++) {
    const t = t0 + 0.12 + (i * (t1 - t0 - 0.24)) / (n - 1);
    const q = fp(f, t, 0, depth - 0.14);
    pillar(c, q[0], q[2], c.base, yf - 0.02);
  }
  const b0 = fp(f, t0, 0, depth - 0.22);
  const b1 = fp(f, t1, 0, depth - 0.06);
  bx(surf(c, TEAK), [Math.min(b0[0], b1[0]), yf - 0.14, Math.min(b0[2], b1[2])], [Math.max(b0[0], b1[0]), yf - 0.02, Math.max(b0[2], b1[2])]);
  // the veranda floor: a raised laterite platform under the roof
  fbox(surf(c, LATERITE), f, t0, t1, c.base - 0.25, c.base + 0.28, 0, depth, { shadeBottom: 0.6 });
}

/** Moulded plinth (adhisthana) round the walls, with a gap for the door on its face. */
function plinth(c: BCtx, h: number, s: Surface): void {
  const out = 0.12;
  const S = surf(c, s);
  const L = surf(c, { mat: s.mat, tint: mul(s.tint, 1.12) });
  for (const f of Object.values(c.F)) {
    const gap = f === c.doorF ? [c.doorT - 0.75, c.doorT + 0.75] : null;
    const runs: [number, number][] = gap ? [[-out, gap[0]], [gap[1], f.len + out]] : [[-out, f.len + out]];
    for (const [a, b] of runs) {
      if (b - a < 0.05) continue;
      fbox(S, f, a, b, c.base - 0.3, c.base + h, 0, out, { shadeBottom: 0.6 });
      fbox(L, f, a, b, c.base + h * 0.45, c.base + h * 0.6, out, out + 0.05);
    }
  }
}

/** Mukhappu: a small vented gable board at a ridge end, facing `f`, apex at y. */
function mukhappu(c: BCtx, x: number, z: number, nx: number, nz: number, y: number, w: number): void {
  const h = w * 0.5;
  const ux = -nz;
  const uz = nx;
  const P = (s: number, t: number): [number, number, number] => [x + ux * s * w * 0.5, y - h + t * h, z + uz * s * w * 0.5];
  const T = surf(c, TEAK);
  T.tri(P(-1, 0), P(1, 0), P(0, 1), [[0, 0], [w, 0], [w / 2, h]], [nx, 0, nz]);
  // barge boards
  for (const s of [-1, 1]) {
    const a = P(s, 0);
    const b = P(0, 1);
    bx(T, [Math.min(a[0], b[0]) - 0.04, Math.min(a[1], b[1]), Math.min(a[2], b[2]) - 0.04], [Math.max(a[0], b[0]) + 0.04, Math.min(a[1], b[1]) + 0.08, Math.max(a[2], b[2]) + 0.04]);
  }
  adecal(c.K('ornament'), [x + nx * 0.02, y - h * 0.45, z + nz * 0.02], [nx, 0, nz], 'in.vent');
}

/** Copper finial (kalasam): a stack of small spheres on a rod. */
function kalasam(K: (m: MatKey, t?: Tint) => ReturnType<BCtx['K']>, x: number, z: number, y: number, s = 1): number {
  const C = K('copper', [1.2, 1.0, 0.8]);
  box(C, [x - 0.03 * s, y, z - 0.03 * s], [x + 0.03 * s, y + 0.6 * s, z + 0.03 * s]);
  for (const [k, r] of [[0.15, 0.1], [0.33, 0.08], [0.48, 0.06]] as const) cylinder(C, C, x, z, y + k * s - r * s, y + k * s + r * s, r * s, 6);
  return y + 0.6 * s;
}

/**
 * Hipped roof in one or more tiers over the footprint (rect R, eave H): the lower tier covers
 * everything with deep eaves; each upper tier is inset and lifted above the slope below it on a
 * short clerestory. Returns the apex height; mukhappu gables at the top tier's ridge ends.
 */
function tieredRoof(c: BCtx, R: { x0: number; x1: number; z0: number; z1: number; H: number }, tiers: number, tile: Surface, form: 'hip' | 'gable' = 'hip'): number {
  let rect = R;
  let top = R.H;
  for (let k = 0; k < tiers; k++) {
    const w = rect.x1 - rect.x0;
    const d = rect.z1 - rect.z0;
    const half = Math.min(w, d) / 2;
    const f = k === tiers - 1 ? form : 'hip';
    pitched(c, { form: f, pitch: PITCH, over: k === 0 ? EAVE : 0.45, tile, under: TEAK, rect, endWall: f === 'gable' ? TEAKP : null, ridgeCap: true });
    const apex = rect.H + half * PITCH;
    top = Math.max(top, apex);
    if (k === tiers - 1) {
      // vented gables at the ridge ends (on a hip the gablet sits under the ridge end)
      const alongX = f === 'gable' ? c.b.ridge === 'x' : w >= d;
      const ridgeHalf = Math.abs(w - d) / 2;
      const cx = (rect.x0 + rect.x1) / 2;
      const cz = (rect.z0 + rect.z1) / 2;
      const gw = Math.min(1.4, half * 1.2);
      if (f === 'gable') {
        // gable ends face along the ridge
        const e = alongX ? w / 2 : d / 2;
        for (const s of [-1, 1]) mukhappu(c, cx + (alongX ? s * (e + 0.02) : 0), cz + (alongX ? 0 : s * (e + 0.02)), alongX ? s : 0, alongX ? 0 : s, apex - 0.05, gw * 1.3);
      } else if (ridgeHalf > 0.3) {
        for (const s of [-1, 1]) {
          const ex = alongX ? cx + s * ridgeHalf : cx;
          const ez = alongX ? cz : cz + s * ridgeHalf;
          mukhappu(c, ex + (alongX ? s * 0.32 : 0), ez + (alongX ? 0 : s * 0.32), alongX ? s : 0, alongX ? 0 : s, apex - 0.02, gw);
        }
      }
      break;
    }
    // next tier: inset by a third of the half-span, eave lifted above the slope below
    const inset = Math.max(0.5, half * 0.42);
    const H2 = rect.H + inset * PITCH + TIER_RISE;
    const next = { x0: rect.x0 + inset, x1: rect.x1 - inset, z0: rect.z0 + inset, z1: rect.z1 - inset, H: H2 };
    // clerestory wall (timber panels) from the lower slope up to the new eave
    const yb = rect.H + inset * PITCH - 0.2;
    box(surf(c, TEAKP), [next.x0 + 0.05, yb, next.z0 + 0.05], [next.x1 - 0.05, H2, next.z1 - 0.05], { v0: yb });
    rect = next;
  }
  return top;
}

// ---------------- shell ----------------
/** Upper floors in carved teak panels (ornament bit, or the timber wall choice). */
const teakUpper = (c: BCtx) => c.floors > 1 && (c.b.wall === 'timber' || isMosque(c) || (c.ch.ornament && c.b.wall !== 'adobe'));

const shell: Part = (c) => {
  if (c.b.kind === 'shipyard') {
    shipyardShed(c, c.wall, TEAK);
    return;
  }
  if (isShrine(c)) return; // the temple compound builds itself (kinds.temple)
  if (c.feats.has('arcade') && c.b.kind === 'market') c.arcade = Math.min(1, c.z1 - c.z0 - 1 >= 1 ? 1 : 0.6);
  const masonry = c.wall;
  if (teakUpper(c)) {
    c.wall = TEAKP;
    walls(c, c.H, masonry);
    // a projecting floor beam between the storeys
    for (let k = 1; k < c.floors; k++) {
      const y = c.base + k * c.fh;
      box(surf(c, TEAK), [c.x0 - 0.08, y - 0.12, c.z0 - 0.08], [c.x1 + 0.08, y + 0.02, c.z1 + 0.08], { skip: { bottom: false } });
    }
  } else walls(c, c.H);
  plinth(c, isMosque(c) ? 0.6 : 0.35, c.b.wall === 'adobe' || c.b.wall === 'timber' ? LATERITE : { mat: 'laterite', tint: masonry.mat === 'laterite' ? mul(masonry.tint, 0.9) : WHITE });
  if (c.arcade > 0) {
    // open shop fronts: posts along the recessed front
    const f = c.front;
    c.arcadeCols = bays(f.len, 1.5, 0.4);
    for (const t of [0.12, ...c.arcadeCols.map((t) => t + 0.75), f.len - 0.12]) {
      if (t > f.len - 0.1) continue;
      const q = fp(f, t, 0, -0.08);
      pillar(c, q[0], q[2], c.base, c.base + c.fh - 0.02, 0.07);
    }
  }
};

// ---------------- openings ----------------
const doorId = (c: BCtx): string => (c.b.kind === 'palace' || c.b.kind === 'temple' || c.b.kind === 'landmark' ? 'in.portal' : c.b.kind === 'warehouse' || c.b.kind === 'shipyard' ? 'ib.wide' : 'in.door');

const openings: Part = (c) => {
  const kind = c.b.kind;
  if (kind === 'shipyard' || isShrine(c)) return;
  const lit = () => c.b.litWindows && c.r() < 0.75;
  const dId = doorId(c);
  const dt = c.doorT;
  const dw = dId === 'in.portal' ? 26 / 16 : dId === 'ib.wide' ? 2 : 18 / 16;
  doorAt(c, c.doorF, dt, { id: dId, frame: TEAK, step: LATERITE, tint: dId === 'ib.wide' ? [0.62, 0.44, 0.32] : WHITE, pad: 0.07, d: c.doorF === c.front ? -c.arcade : 0 });
  if ((kind === 'palace' || isMosque(c)) && c.doorF !== c.front) doorAt(c, c.front, c.front.len / 2, { id: dId, frame: TEAK, pad: 0.07 });
  const spacing = c.ch.rhythm ? 1.9 : 2.5;
  for (const f of [c.F.south, c.F.east, c.F.west, c.F.north]) {
    const cols = bays(f.len, spacing, 0.6);
    if (f === c.front) c.cols = cols;
    for (let k = 0; k < c.floors; k++) {
      const yb = c.base + k * c.fh;
      for (const [i, t] of cols.entries()) {
        if (f === c.doorF && k === 0 && Math.abs(t - dt) < dw / 2 + 0.55) continue;
        if (k === 0 && f === c.front && c.arcade > 0) continue;
        if (f === c.front && c.feats.has('balcony') && k === c.floors - 1 && i === Math.floor(cols.length / 2)) continue;
        if (f !== c.front && c.r() < 0.4) continue;
        if (k === 0 && i % 2 === 1 && kind !== 'shop') continue;
        windowAt(c, f, t, yb + (k === 0 ? 1.3 : 1.25), { id: 'in.win', lit: lit(), frame: TEAK, pad: 0.04 });
      }
    }
  }
  if (c.arcade > 0) for (const t of c.arcadeCols) if (!(c.doorF === c.front && Math.abs(t - dt) < dw / 2 + 0.3)) windowAt(c, c.front, t, c.base + 1.05, { id: 'shop.window', lit: lit(), frame: TEAK, pad: 0.05, d: -c.arcade });
  if (kind === 'shop' && c.arcade === 0)
    for (const t of bays(c.front.len, 1.7, 0.4)) {
      if (c.doorF === c.front && Math.abs(t - dt) < dw / 2 + 0.5) continue;
      windowAt(c, c.front, t, c.base + 1.05, { id: 'shop.window', lit: lit(), frame: TEAK, pad: 0.06 });
    }
};

// ---------------- roofs ----------------
const R0 = (c: BCtx) => ({ x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z1, H: c.H });
const setTop = (c: BCtx, top: number) => {
  c.roofTop = Math.max(c.roofTop, top);
  c.ridge = { y: top, alongX: c.x1 - c.x0 >= c.z1 - c.z0, a0: c.x0, a1: c.x1, cm: (c.z0 + c.z1) / 2 };
  if (!c.ridge.alongX) c.ridge = { y: top, alongX: false, a0: c.z0, a1: c.z1, cm: (c.x0 + c.x1) / 2 };
};

const roof: StyleParts['roof'] = {
  hip: (c) => {
    if (isShrine(c)) return;
    const tiers = tiered(c) ? (c.floors > 1 || c.b.kind === 'temple' ? 3 : 2) : 1;
    setTop(c, tieredRoof(c, R0(c), tiers, roofSurf(c)));
  },
  gable: (c) => {
    if (isShrine(c)) return;
    // Kerala gables: steep, a vented, boarded gable end; tiered on the great buildings
    const tiers = tiered(c) ? (c.floors > 1 ? 3 : 2) : 1;
    if (tiers === 1) {
      pitched(c, { form: 'gable', pitch: PITCH, over: crenel(c) ? -0.24 : EAVE, tile: roofSurf(c), under: TEAK, endWall: TEAKP, ridgeCap: true });
      const R = c.ridge!;
      const e = R.alongX ? (c.x1 - c.x0) / 2 : (c.z1 - c.z0) / 2;
      const cx = (c.x0 + c.x1) / 2;
      const cz = (c.z0 + c.z1) / 2;
      const gw = Math.min(1.4, Math.min(c.x1 - c.x0, c.z1 - c.z0) * 0.5);
      for (const s of [-1, 1]) mukhappu(c, cx + (R.alongX ? s * (e + 0.02) : 0), cz + (R.alongX ? 0 : s * (e + 0.02)), R.alongX ? s : 0, R.alongX ? 0 : s, R.y - 0.05, gw);
      return;
    }
    setTop(c, tieredRoof(c, R0(c), tiers, roofSurf(c), 'gable'));
  },
  shed: (c) => {
    if (isShrine(c)) return;
    pitched(c, { form: 'shed', pitch: SHED, over: crenel(c) ? -0.24 : 0.6, tile: roofSurf(c), under: TEAK, endWall: c.wall });
  },
  flat: (c) => {
    if (isShrine(c)) return;
    // a laterite terrace (rare on this coast; stores, gate towers): parapet with a tiled coping
    flatRoof(c, { mat: 'screed', tint: [0.95, 0.9, 0.84] }, c.wall.mat === 'teakPanel' ? LATERITE : c.wall, LATERITE, 0.5);
  },
  // no domes here: a "dome" is a pyramidal sanctum roof (copper / tile), crowned by a finial
  dome: (c) => {
    if (isShrine(c)) return;
    const w = c.x1 - c.x0;
    const d = c.z1 - c.z0;
    const s = Math.min(w, d);
    const R = { x0: (c.x0 + c.x1) / 2 - s / 2, x1: (c.x0 + c.x1) / 2 + s / 2, z0: (c.z0 + c.z1) / 2 - s / 2, z1: (c.z0 + c.z1) / 2 + s / 2, H: c.H };
    if (w !== d) flatRoof(c, { mat: 'screed', tint: [0.95, 0.9, 0.84] }, c.wall.mat === 'teakPanel' ? LATERITE : c.wall, LATERITE, 0.3);
    pitched(c, { form: 'pyramid', pitch: PITCH, over: 0.5, tile: c.b.roofTile === 'terracotta' ? TILE : COPPER, under: TEAK, rect: R, endWall: null, ridgeCap: false });
    const apex = c.H + (s / 2) * PITCH;
    c.roofTop = Math.max(c.roofTop, kalasam(c.K, (R.x0 + R.x1) / 2, (R.z0 + R.z1) / 2, apex - 0.1));
  },
};

// ---------------- features ----------------
/** Projecting upper-floor window bay (kilivathil): teak box with barred windows and its own little roof. */
function windowBay(c: BCtx, f: Face, t: number, k: number): void {
  const y0 = c.base + k * c.fh + 0.4;
  const h = 1.3;
  const hw = 0.75;
  const d = 0.5;
  const P = surf(c, TEAKP);
  fbox(P, f, t - hw, t + hw, y0, y0 + h, 0, d);
  for (const tt of [t - 0.35, t + 0.35]) adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), fp(f, tt, y0 + h * 0.55, d + 0.01), f.n, 'in.win');
  const T = surf(c, TEAK);
  for (const s of [-0.55, 0.55]) fbox(T, f, t + s - 0.05, t + s + 0.05, y0 - 0.4, y0, 0, d * 0.8);
  veranda(c, f, t - hw - 0.12, t + hw + 0.12, y0 + h + 0.35, d + 0.25, 0.3, roofSurf(c), false);
}

const features: StyleParts['features'] = {
  arcade: (c) => {
    if (c.b.kind === 'market' || isShrine(c)) return; // the market's arcade is its open shop front
    const f = c.front;
    veranda(c, f, 0.1, f.len - 0.1, c.base + Math.min(2.6, c.fh), 1.15, 0.35, roofSurf(c));
  },
  balcony: (c) => {
    if (c.floors < 2 || isShrine(c)) return;
    const t = c.cols.length ? c.cols[Math.floor(c.cols.length / 2)] : c.front.len / 2;
    windowBay(c, c.front, t, c.floors - 1);
  },
  belltower: (c) => {
    if (isShrine(c)) return;
    // no towers on this coast's sacred buildings: a raised top ventilator tier with copper finials
    const R = c.ridge;
    if (!R) {
      const cx = (c.x0 + c.x1) / 2;
      const cz = (c.z0 + c.z1) / 2;
      const r = { x0: cx - 0.8, x1: cx + 0.8, z0: cz - 0.8, z1: cz + 0.8, H: c.parapetTop + 1.0 };
      for (const [x, z] of [[r.x0 + 0.1, r.z0 + 0.1], [r.x1 - 0.1, r.z0 + 0.1], [r.x0 + 0.1, r.z1 - 0.1], [r.x1 - 0.1, r.z1 - 0.1]] as const) pillar(c, x, z, c.parapetTop - 0.1, r.H, 0.05);
      pitched(c, { form: 'pyramid', pitch: PITCH, over: 0.3, tile: COPPER, under: TEAK, rect: r, endWall: null, ridgeCap: false });
      c.roofTop = Math.max(c.roofTop, kalasam(c.K, cx, cz, r.H + 1.1 * PITCH - 0.1));
      return;
    }
    const cx = R.alongX ? (R.a0 + R.a1) / 2 : R.cm;
    const cz = R.alongX ? R.cm : (R.a0 + R.a1) / 2;
    for (const s of [-1, 1]) {
      const x = R.alongX ? cx + s * Math.min(1.2, (R.a1 - R.a0) * 0.3) : cx;
      const z = R.alongX ? cz : cz + s * Math.min(1.2, (R.a1 - R.a0) * 0.3);
      c.roofTop = Math.max(c.roofTop, kalasam(c.K, x, z, R.y - 0.15, 1.2));
    }
    c.roofTop = Math.max(c.roofTop, kalasam(c.K, cx, cz, R.y - 0.15, 1.5));
  },
  crenellated: (c) => {
    if (isShrine(c)) return;
    crenellate(c, c.wall.mat === 'teakPanel' ? LATERITE : c.wall, 'rounded');
  },
  chimney: (c) => {
    if (isShrine(c)) return;
    // a smoke gablet on the ridge (kitchen), or a little thatched hood on a terrace
    const R = c.ridge;
    if (!R) {
      const x = c.x0 + 0.7;
      const z = c.z0 + 0.7;
      box(surf(c, LATERITE), [x - 0.3, c.H, z - 0.3], [x + 0.3, c.parapetTop + 0.8, z + 0.3], { v0: c.base });
      pitched(c, { form: 'hip', pitch: PITCH, over: 0.15, tile: THATCH, under: TEAK, rect: { x0: x - 0.4, x1: x + 0.4, z0: z - 0.4, z1: z + 0.4, H: c.parapetTop + 0.8 }, endWall: null, ridgeCap: false });
      c.roofTop = Math.max(c.roofTop, c.parapetTop + 0.8 + 0.4 * PITCH);
      return;
    }
    const cx = R.alongX ? R.a0 + (R.a1 - R.a0) * 0.3 : R.cm;
    const cz = R.alongX ? R.cm : R.a0 + (R.a1 - R.a0) * 0.3;
    const hw = 0.4;
    const rect = R.alongX ? { x0: cx - hw, x1: cx + hw, z0: cz - 0.35, z1: cz + 0.35, H: R.y + 0.3 } : { x0: cx - 0.35, x1: cx + 0.35, z0: cz - hw, z1: cz + hw, H: R.y + 0.3 };
    box(surf(c, TEAK), [rect.x0 + 0.1, R.y - 0.4, rect.z0 + 0.1], [rect.x1 - 0.1, rect.H, rect.z1 - 0.1]);
    pitched(c, { form: 'hip', pitch: PITCH, over: 0.12, tile: roofSurf(c), under: TEAK, rect, endWall: null, ridgeCap: false });
    c.roofTop = Math.max(c.roofTop, R.y + 0.3 + 0.35 * PITCH);
  },
  sign: (c) => hangingSign(c, SIGN_ICON[c.b.kind] ?? 'shop', TEAK),
};

// ---------------- kinds ----------------
/** Lamp pillar (deepastambham): a stepped base, a shaft of stacked lamp rings narrowing upward. */
function lampPillar(K: BCtx['K'], x: number, z: number, y: number, h = 2.6): void {
  const B = K('copper', [1.35, 1.05, 0.65]);
  const S = K('laterite', [0.9, 0.86, 0.84]);
  box(S, [x - 0.35, y - 0.2, z - 0.35], [x + 0.35, y + 0.2, z + 0.35]);
  box(S, [x - 0.25, y + 0.2, z - 0.25], [x + 0.25, y + 0.38, z + 0.25]);
  cylinder(B, B, x, z, y + 0.38, y + h, 0.07, 6);
  const n = 7;
  for (let i = 0; i < n; i++) {
    const yy = y + 0.6 + (i * (h - 0.9)) / (n - 1);
    const r = 0.32 - i * 0.03;
    ring(B, x, z, yy, yy + 0.05, r, 10);
    disc(B, x, z, yy + 0.05, r, 10);
  }
  kalasamK(K, x, z, y + h);
}
const kalasamK = (K: BCtx['K'], x: number, z: number, y: number) => kalasam(K, x, z, y, 0.7);

/** Hindu temple compound: laterite enclosure with a tiled coping, a gatehouse at the door, flagstaff and lamp pillar, the square sanctum under a tiered pyramidal roof. */
function templeCompound(c: BCtx): void {
  const W = surf(c, LATERITE);
  const wallTop = c.base + 1.7;
  const f0 = c.doorF;
  const dt = c.doorT;
  // enclosure (thin walls on the footprint edge), gap at the gate
  for (const f of Object.values(c.F)) {
    const runs: [number, number][] = f === f0 ? [[0, dt - 1.1], [dt + 1.1, f.len]] : [[0, f.len]];
    for (const [a, b] of runs) {
      if (b - a < 0.1) continue;
      fbox(W, f, a, b, c.base - 0.3, wallTop, -0.3, 0, { v0: c.base });
      // tiled coping: two small slopes
      fbox(surf(c, TILE), f, a - 0.05, b + 0.05, wallTop, wallTop + 0.16, -0.38, 0.08);
    }
  }
  // gatehouse (padippura) straddling the gap: posts, a tiled hip roof with a gablet
  const g0 = fp(f0, dt - 1.0, 0, -1.1);
  const g1 = fp(f0, dt + 1.0, 0, 0.5);
  const gx0 = Math.min(g0[0], g1[0]);
  const gx1 = Math.max(g0[0], g1[0]);
  const gz0 = Math.min(g0[2], g1[2]);
  const gz1 = Math.max(g0[2], g1[2]);
  for (const [x, z] of [[gx0 + 0.12, gz0 + 0.12], [gx1 - 0.12, gz0 + 0.12], [gx0 + 0.12, gz1 - 0.12], [gx1 - 0.12, gz1 - 0.12]] as const) pillar(c, x, z, c.base, c.base + 2.3, 0.08);
  box(surf(c, LATERITE), [gx0, c.base - 0.25, gz0], [gx1, c.base + 0.2, gz1]);
  tieredRoof(c, { x0: gx0, x1: gx1, z0: gz0, z1: gz1, H: c.base + 2.3 }, 1, TILE);
  // sanctum (sreekovil): square, plastered, on a high moulded plinth, at the back of the compound
  const s = Math.max(2, Math.min(c.x1 - c.x0, c.z1 - c.z0) * 0.45);
  const cx = (c.x0 + c.x1) / 2;
  const back = c.z0 + 0.6;
  const S = { x0: cx - s / 2, x1: cx + s / 2, z0: back, z1: back + s };
  const top = c.base + Math.max(2.4, c.H - c.base - 0.8);
  box(surf(c, LATERITE), [S.x0 - 0.2, c.base - 0.3, S.z0 - 0.2], [S.x1 + 0.2, c.base + 0.6, S.z1 + 0.2], { v0: c.base });
  box(surf(c, LATERITE), [S.x0 - 0.26, c.base + 0.3, S.z0 - 0.26], [S.x1 + 0.26, c.base + 0.4, S.z1 + 0.26], { skip: { bottom: false } });
  box(surf(c, c.wall.mat === 'laterite' ? c.wall : PLASTER), [S.x0, c.base + 0.6, S.z0], [S.x1, top, S.z1], { v0: c.base });
  // its one door faces the gate (south): a portal decal on the front, steps
  adecal(c.K('open', WHITE), [cx, c.base + 0.6 + 40 / 32, S.z1 + 0.01], [0, 0, 1], 'in.portal');
  box(surf(c, LATERITE), [cx - 0.6, c.base - 0.2, S.z1], [cx + 0.6, c.base + 0.4, S.z1 + 0.5]);
  if (isTamil(c.b)) c.roofTop = Math.max(c.roofTop, vimana(c, S, top));
  else {
  // tiered pyramid: copper (or tile)
    const tile = roofSurf(c) === THATCH ? COPPER : roofSurf(c);
    const R1 = { x0: S.x0, x1: S.x1, z0: S.z0, z1: S.z1, H: top };
    pitched(c, { form: 'pyramid', pitch: PITCH, over: 0.55, tile, under: TEAK, rect: R1, endWall: null, ridgeCap: false });
    const inset = s * 0.25;
    const H2 = top + inset * PITCH + TIER_RISE;
    const R2 = { x0: S.x0 + inset, x1: S.x1 - inset, z0: S.z0 + inset, z1: S.z1 - inset, H: H2 };
    box(surf(c, TEAKP), [R2.x0 + 0.05, top + inset * PITCH - 0.2, R2.z0 + 0.05], [R2.x1 - 0.05, H2, R2.z1 - 0.05]);
    pitched(c, { form: 'pyramid', pitch: PITCH, over: 0.3, tile, under: TEAK, rect: R2, endWall: null, ridgeCap: false });
    const apex = H2 + (s / 2 - inset) * PITCH;
    c.roofTop = Math.max(c.roofTop, kalasam(c.K, cx, back + s / 2, apex - 0.1, 1.3));
  }
  // between gate and sanctum: the flagstaff and the lamp pillar on the axis
  const mid = (S.z1 + 0.5 + fp(f0, dt, 0, -1.1)[2]) / 2;
  const fx = cx - Math.min(0.9, s * 0.3);
  box(surf(c, LATERITE), [fx - 0.3, c.base - 0.2, mid - 0.3], [fx + 0.3, c.base + 0.45, mid + 0.3]);
  const C = c.K('copper', [1.3, 1.0, 0.7]);
  cylinder(C, C, fx, mid, c.base + 0.45, c.base + 6.0, 0.08, 8);
  for (let y = c.base + 1; y < c.base + 5.8; y += 0.8) ring(C, fx, mid, y, y + 0.06, 0.11, 8);
  box(C, [fx - 0.25, c.base + 5.6, mid - 0.04], [fx + 0.25, c.base + 5.66, mid + 0.04]);
  lampPillar(c.K, cx + Math.min(0.9, s * 0.3), mid, c.base + 0.2);
  c.roofTop = Math.max(c.roofTop, c.base + 6.0);
}

/** A mihrab bay projecting from the WEST wall (qibla on this coast), under its own small roof. */
function mihrabBay(c: BCtx): void {
  const f = c.F.west;
  const tc = f.len / 2;
  const hw = Math.min(0.8, f.len * 0.2);
  const top = c.base + Math.min(c.fh, 2.6);
  fbox(surf(c, c.wall.mat === 'teakPanel' ? LATERITE : c.wall), f, tc - hw, tc + hw, c.base - 0.3, top, 0, 0.7, { v0: c.base });
  const p0 = fp(f, tc - hw - 0.1, 0, -0.05);
  const p1 = fp(f, tc + hw + 0.1, 0, 0.85);
  pitched(c, { form: 'hip', pitch: PITCH, over: 0.15, tile: roofSurf(c), under: TEAK, rect: { x0: Math.min(p0[0], p1[0]), x1: Math.max(p0[0], p1[0]), z0: Math.min(p0[2], p1[2]), z1: Math.max(p0[2], p1[2]), H: top }, endWall: null, ridgeCap: false });
}

const kinds: StyleParts['kinds'] = {
  house: (c) => {
    // a front veranda (thinnai) under the deep eave on one-storey houses with the rhythm bit
    if (c.floors === 1 && c.ch.rhythm && !c.feats.has('arcade') && c.b.roof !== 'flat') veranda(c, c.front, 0.15, c.front.len - 0.15, c.base + Math.min(2.5, c.fh), 0.9, 0.3, roofSurf(c));
  },
  // pandikasala: a merchant's store; sacks and spice baskets at the loading door
  warehouse: (c) => {
    crates(c, c.front, [0.5, c.front.len - 0.5], 2);
    const p = fp(c.front, c.front.len / 2 + 1.3, 0, 0.35);
    jars(c.P, p[0], p[2], c.base, 41, [0.95, 0.72, 0.5]);
  },
  market: (c) => {
    // a bazaar row: open shop fronts under a thatched veranda, mats and pots in front
    const f = c.front;
    veranda(c, f, 0.1, f.len - 0.1, c.base + Math.min(2.6, c.fh), 1.0, 0.35, THATCH);
    for (const [i, t] of bays(f.len, 1.4, 0.6).entries()) {
      const p = fp(f, t, c.base, 0.5);
      if (i % 2) jars(c.P, p[0], p[2], c.base + 0.28, 31 + i, [0.95, 0.66, 0.48]);
      else surf(c, MAT).quadW([p[0] - 0.4, c.base + 0.3, p[2] + 0.3], [p[0] + 0.4, c.base + 0.3, p[2] + 0.3], [p[0] + 0.4, c.base + 0.3, p[2] - 0.3], [p[0] - 0.4, c.base + 0.3, p[2] - 0.3], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
    }
  },
  tavern: (c) => {
    const f = c.front;
    const t = c.doorF === f ? c.doorT : f.len / 2;
    if (!c.feats.has('arcade')) veranda(c, f, Math.max(0.1, t - 1.3), Math.min(f.len - 0.1, t + 1.3), c.base + Math.min(2.5, c.fh), 0.95, 0.3, THATCH);
    const p = fp(f, Math.min(f.len - 0.4, t + 1.6), 0, 0.4);
    jars(c.P, p[0], p[2], c.base, 7, [0.95, 0.66, 0.48]);
  },
  shipyard: (c) => {
    timberStack(c, c.F.east, c.F.east.len / 2);
    const p = fp(c.F.west, c.F.west.len / 2, 0, 0.35);
    jars(c.P, p[0], p[2], c.base, 13, [0.9, 0.7, 0.5]);
  },
  harbor: (c) => {
    if (c.ridge) flagpole(c, c.ridge.alongX ? (c.ridge.a0 + c.ridge.a1) / 2 : c.ridge.cm, c.ridge.alongX ? c.ridge.cm : (c.ridge.a0 + c.ridge.a1) / 2, c.ridge.y - 0.2, 2.2, 'flag.in', TEAK);
    else flagpole(c, c.x0 + 0.6, c.z1 - 0.6, c.parapetTop, 2.6, 'flag.in', TEAK);
  },
  inn: (c) => {
    // a chathram (rest house): a veranda along the front
    if (!c.feats.has('arcade')) veranda(c, c.front, 0.1, c.front.len - 0.1, c.base + Math.min(2.5, c.fh), 1.0, 0.3, THATCH);
  },
  bank: (c) => {
    // a money-changer: a strong teak door, a brass lamp niche beside it
    const f = c.front;
    if (c.doorF === f) wallDecal(c, f, Math.min(f.len - 0.4, c.doorT + 1.0), c.base + 1.5, 'in.win', 0);
  },
  shop: (c) => {
    if (!c.feats.has('arcade')) veranda(c, c.front, 0.15, c.front.len - 0.15, c.base + Math.min(2.5, c.fh), 0.9, 0.3, THATCH);
  },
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
    // the king's house: a low courtyard compound — a gabled entrance porch (padippura-like) at the
    // door and a veranda along the front under the tiled lower roof
    const f = c.front;
    if (!c.feats.has('arcade')) veranda(c, f, 0.1, f.len - 0.1, c.base + Math.min(2.7, c.fh), 1.1, 0.35, roofSurf(c));
    if (c.doorF === f) {
      const a = fp(f, c.doorT - 0.95, 0, 0);
      const b = fp(f, c.doorT + 0.95, 0, 1.7);
      const r = { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[2], b[2]), z1: Math.max(a[2], b[2]), H: c.base + 2.7 };
      for (const [x, z] of [[r.x0 + 0.12, r.z1 - 0.12], [r.x1 - 0.12, r.z1 - 0.12]] as const) pillar(c, x, z, c.base, r.H, 0.09);
      const saved = c.b;
      c.b = { ...saved, ridge: 'z' };
      pitched(c, { form: 'gable', pitch: PITCH, over: 0.3, tile: roofSurf(c), under: TEAK, rect: r, endWall: TEAKP, ridgeCap: true });
      c.b = saved;
      mukhappu(c, (r.x0 + r.x1) / 2, r.z1 + 0.3, 0, 1, r.H + 0.95 * PITCH - 0.05, 1.5);
    }
  },
  temple: (c) => {
    if (isShrine(c)) {
      templeCompound(c);
      return;
    }
    // the Mappila mosque: tiered gabled timber hall on a tall plinth, mihrab bay to the west,
    // copper finials along the ridge (belltower adds more); no dome, no minaret
    mihrabBay(c);
    const R = c.ridge;
    if (R) for (const s of [-1, 1]) {
      const x = R.alongX ? (R.a0 + R.a1) / 2 + s * (R.a1 - R.a0) * 0.42 : R.cm;
      const z = R.alongX ? R.cm : (R.a0 + R.a1) / 2 + s * (R.a1 - R.a0) * 0.42;
      c.roofTop = Math.max(c.roofTop, kalasam(c.K, x, z, R.y - 0.4, 0.9));
    }
    if (!c.feats.has('arcade')) veranda(c, c.front, 0.1, c.front.len - 0.1, c.base + Math.min(2.7, c.fh), 1.0, 0.35, roofSurf(c));
  },
  landmark: (c) => {
    // a high-roofed hall (koothambalam-like): copper finials on its top tier
    const R = c.ridge;
    if (R) c.roofTop = Math.max(c.roofTop, kalasam(c.K, R.alongX ? (R.a0 + R.a1) / 2 : R.cm, R.alongX ? R.cm : (R.a0 + R.a1) / 2, R.y - 0.15, 1.3));
  },
};

// ---------------- props ----------------
/** Stone lamp pillar (kalvilakku): a laterite post with a small roofed lamp niche on top. */
function lantern(P: PortCtx, cx: number, cz: number, h: number): void {
  const L = P.K('laterite', [0.95, 0.9, 0.88]);
  box(L, [cx - 0.2, h, cz - 0.2], [cx + 0.2, h + 0.25, cz + 0.2]);
  box(L, [cx - 0.12, h + 0.25, cz - 0.12], [cx + 0.12, h + 1.55, cz + 0.12]);
  box(L, [cx - 0.2, h + 1.55, cz - 0.2], [cx + 0.2, h + 1.62, cz + 0.2], { skip: { bottom: false } });
  const gl = 0.14;
  box(P.K('lanternGlass'), [cx - gl, h + 1.62, cz - gl], [cx + gl, h + 1.9, cz + gl], { uv: 'decal' });
  for (const [x, z] of [[cx - 0.17, cz - 0.17], [cx + 0.17, cz - 0.17], [cx - 0.17, cz + 0.17], [cx + 0.17, cz + 0.17]] as const) box(L, [x - 0.03, h + 1.62, z - 0.03], [x + 0.03, h + 1.92, z + 0.03]);
  const T = P.K('panTile');
  // a tiny pyramidal cap
  const y = h + 1.92;
  const r = 0.28;
  const apex: [number, number, number] = [cx, y + 0.24, cz];
  for (const [a, b, n] of [[[cx - r, cz + r], [cx + r, cz + r], [0, 0.7, 1]], [[cx + r, cz + r], [cx + r, cz - r], [1, 0.7, 0]], [[cx + r, cz - r], [cx - r, cz - r], [0, 0.7, -1]], [[cx - r, cz - r], [cx - r, cz + r], [-1, 0.7, 0]]] as const)
    T.tri([a[0], y, a[1]], [b[0], y, b[1]], apex, [[0, 0], [0.56, 0], [0.28, 0.3]], n as unknown as [number, number, number]);
  P.lanterns.push(new THREE.Vector3(cx, h + 1.76, cz));
}

function fountain(P: PortCtx, cx: number, cz: number, h: number): void {
  // no fountains on this coast: a small square stepped tank (kulam) with laterite steps
  const L = P.K('laterite', [0.95, 0.9, 0.86]);
  const r = 0.48;
  box(L, [cx - r, h - 0.1, cz - r], [cx + r, h + 0.25, cz + r], { skip: { top: true } });
  box(L, [cx - r - 0.03, h + 0.25, cz - r - 0.03], [cx + r + 0.03, h + 0.3, cz + r + 0.03], { skip: { bottom: false } });
  // inner steps (two rings) down to the water
  for (const [k, y] of [[0.1, h + 0.18], [0.2, h + 0.11]] as const) box(L, [cx - r + k, y - 0.06, cz - r + k], [cx + r - k, y, cz + r - k], { skip: { bottom: true } });
  fountainWater(P, cx, cz, h + 0.04, r - 0.28, 4, 0, true);
}

function well(P: PortCtx, cx: number, cz: number, h: number): void {
  // round laterite well head with a lime rim, two posts and a pulley beam
  const L = P.K('laterite', [0.95, 0.9, 0.88]);
  const r = 0.42;
  ring(L, cx, cz, h - 0.1, h + 0.6, r, 12);
  ring(L, cx, cz, h, h + 0.6, r - 0.1, 12, true);
  const S = P.K('coralLime', [1.0, 0.98, 0.92]);
  for (let i = 0; i < 12; i++) {
    const a0 = (i / 12) * Math.PI * 2;
    const a1 = ((i + 1) / 12) * Math.PI * 2;
    S.quad([cx + Math.cos(a0) * (r - 0.1), h + 0.6, cz + Math.sin(a0) * (r - 0.1)], [cx + Math.cos(a1) * (r - 0.1), h + 0.6, cz + Math.sin(a1) * (r - 0.1)], [cx + Math.cos(a1) * r, h + 0.6, cz + Math.sin(a1) * r], [cx + Math.cos(a0) * r, h + 0.6, cz + Math.sin(a0) * r], [[0, 0], [1, 0], [1, 0.1], [0, 0.1]], [0, 1, 0]);
  }
  disc(P.K('pool'), cx, cz, h + 0.25, r - 0.1, 12);
  const T = P.K('wood', [0.5, 0.25, 0.11]);
  for (const s of [-1, 1]) box(T, [cx + s * 0.38 - 0.05, h + 0.6, cz - 0.05], [cx + s * 0.38 + 0.05, h + 1.6, cz + 0.05]);
  box(T, [cx - 0.45, h + 1.52, cz - 0.04], [cx + 0.45, h + 1.6, cz + 0.04]);
  cylinder(P.K('iron'), P.K('iron'), cx, cz, h + 1.4, h + 1.5, 0.08, 8);
  cylinder(P.K('coralLime', [0.82, 0.56, 0.4]), P.K('coralLime', [0.82, 0.56, 0.4]), cx, cz, h + 0.78, h + 0.98, 0.1, 6);
}

// ---------------- the Coromandel coast (Tamil temples) ----------------
/** painted stucco of the tiers, lower to upper, and of the little figures standing on them */
const STUCCO: Tint[] = [[0.95, 0.68, 0.36], [0.36, 0.66, 0.6], [0.93, 0.5, 0.38], [0.42, 0.56, 0.78], [0.95, 0.74, 0.4]];
const FIGURE: Tint[] = [[0.1, 0.32, 0.46], [0.68, 0.16, 0.12], [0.16, 0.4, 0.2], [0.95, 0.58, 0.14], [0.74, 0.32, 0.42], [0.98, 0.88, 0.7]];
const GRANITE: Surface = { mat: 'granite', tint: [1.0, 0.95, 0.88] };

/** One stepped storey: painted wall, dark niche in the middle, a parade of stucco figures, a rolled cornice. */
function stuccoTier(c: BCtx, x0: number, x1: number, z0: number, z1: number, y: number, h: number, i: number): void {
  box(c.K('limewash', STUCCO[i % STUCCO.length]), [x0, y, z0], [x1, y + h, z1], { shadeBottom: 0.72 });
  const cor = c.K('limewash', FIGURE[(i + 5) % 6]);
  box(cor, [x0 - 0.12, y + h - 0.16, z0 - 0.12], [x1 + 0.12, y + h, z1 + 0.12], { skip: { bottom: false } });
  for (const f of Object.values(facesOf(x0, z0, x1, z1))) {
    const n = Math.max(3, Math.round(f.len / 0.42)) | 1;
    for (let k = 0; k < n; k++) {
      const m = ((k + 0.5) * f.len) / n;
      if (k === (n - 1) / 2) {
        // the niche: gilded frame, dark opening
        fbox(c.K('limewash', FIGURE[3]), f, m - 0.24, m + 0.24, y, y + h * 0.86, 0, 0.1);
        fbox(c.K('limewash', [0.13, 0.08, 0.07]), f, m - 0.13, m + 0.13, y, y + h * 0.66, 0.1, 0.12);
        continue;
      }
      const tall = h * (0.5 + 0.12 * ((k + i) % 2));
      fbox(c.K('limewash', FIGURE[(k * 2 + i) % 6]), f, m - 0.1, m + 0.1, y, y + tall, 0, 0.13);
      fbox(c.K('limewash', FIGURE[5 - ((k + i) % 2) * 2]), f, m - 0.065, m + 0.065, y + tall, y + tall + 0.13, 0, 0.11);
    }
  }
}

/** The wagon-vault crown (sala) with its horseshoe gable ends and a row of gilt pots. */
function salaCrown(c: BCtx, x0: number, x1: number, z0: number, z1: number, y: number): number {
  const G = c.K('limewash', [0.82, 0.36, 0.2]);
  const cz = (z0 + z1) / 2;
  const r = (z1 - z0) / 2 + 0.08;
  const N = 8;
  const at = (k: number): [number, number] => { const a = (k / N) * Math.PI; return [cz + Math.cos(a) * r, y + Math.sin(a) * r * 1.15]; };
  for (let k = 0; k < N; k++) {
    const [za, ya] = at(k), [zb, yb] = at(k + 1), a = ((k + 0.5) / N) * Math.PI;
    G.quad([x0, ya, za], [x1, ya, za], [x1, yb, zb], [x0, yb, zb], [[0, 0], [x1 - x0, 0], [x1 - x0, 0.4], [0, 0.4]], [0, Math.sin(a), Math.cos(a)]);
    for (const s of [0, 1] as const) {
      const x = s ? x1 : x0;
      const E = c.K('limewash', FIGURE[3]);
      const p: [number, number, number] = [x, ya, za], q: [number, number, number] = [x, yb, zb], m: [number, number, number] = [x, y, cz];
      if (s) E.tri(m, p, q, [[0, 0], [0.3, 0], [0.3, 0.3]], [1, 0, 0]); else E.tri(m, q, p, [[0, 0], [0.3, 0], [0.3, 0.3]], [-1, 0, 0]);
    }
  }
  let top = 0;
  const n = Math.max(3, Math.round((x1 - x0) / 0.5)) | 1;
  for (let k = 0; k < n; k++) top = kalasam(c.K, x0 + ((k + 0.5) * (x1 - x0)) / n, cz, y + r * 1.12, 0.9);
  return top;
}

/** Gopuram: a granite gateway under a tapering stack of painted stucco storeys and a wagon-vault crown. */
function gopuram(c: BCtx): void {
  const baseTop = c.base + 2.9;
  const G = surf(c, GRANITE);
  box(G, [c.x0 - 0.14, c.base - 0.3, c.z0 - 0.14], [c.x1 + 0.14, c.base + 0.45, c.z1 + 0.14], { v0: c.base });
  box(G, [c.x0, c.base + 0.45, c.z0], [c.x1, baseTop, c.z1], { v0: c.base, shadeBottom: 0.8 });
  box(G, [c.x0 - 0.2, baseTop - 0.2, c.z0 - 0.2], [c.x1 + 0.2, baseTop, c.z1 + 0.2], { skip: { bottom: false } });
  for (const f of Object.values(c.F)) for (let t = 0.3; t < f.len; t += 0.8) if (f !== c.doorF || Math.abs(t - f.len / 2) > 0.95) fbox(G, f, t - 0.1, t + 0.1, c.base + 0.45, baseTop - 0.2, 0, 0.1);
  const d = c.doorF, m = d.len / 2;
  fbox(c.K('limewash', FIGURE[3]), d, m - 0.78, m + 0.78, c.base, c.base + 2.45, 0, 0.09);
  fbox(c.K('limewash', [0.09, 0.06, 0.06]), d, m - 0.58, m + 0.58, c.base + 0.02, c.base + 2.25, 0.09, 0.12);
  const n = Math.max(4, c.floors + 1), H = Math.max(5, c.H - baseTop + 1.4);
  const w = c.x1 - c.x0, dp = c.z1 - c.z0;
  let y = baseTop, h = H / n / 0.82;
  for (let i = 0; i < n; i++) {
    const k = (i + 0.4) / n, ix = w * 0.24 * k, iz = dp * 0.27 * k;
    stuccoTier(c, c.x0 + ix, c.x1 - ix, c.z0 + iz, c.z1 - iz, y, h, i);
    y += h;
    h *= 0.9;
  }
  c.roofTop = Math.max(c.roofTop, salaCrown(c, c.x0 + w * 0.25, c.x1 - w * 0.25, c.z0 + dp * 0.27, c.z1 - dp * 0.27, y));
}

/** Vimana: the stepped, painted tower over the sanctum, closed by a small dome. Returns its top. */
function vimana(c: BCtx, S: { x0: number; x1: number; z0: number; z1: number }, y0: number): number {
  let y = y0;
  const s = S.x1 - S.x0;
  for (let i = 0; i < 3; i++) {
    const k = s * 0.13 * i;
    stuccoTier(c, S.x0 + k, S.x1 - k, S.z0 + k, S.z1 - k, y, 0.95 - i * 0.12, i + 1);
    y += 0.95 - i * 0.12;
  }
  const cx = (S.x0 + S.x1) / 2, cz = (S.z0 + S.z1) / 2;
  dome(c.K('limewash', [0.82, 0.36, 0.2]), cx, cz, y, s * 0.3, 1, 10, 4);
  return kalasam(c.K, cx, cz, y + s * 0.38, 1.3);
}
/** The designer's "glazed" tile marks the painted stucco towers of the Coromandel side. */
const isTamil = (b: Building) => b.roofTile === 'glazed';

// ---------------- towers ----------------
/** Tower-proportioned building: a laterite shaft; belltower = a steep tiled pyramid crown, crenellated = laterite battlements. */
function tower(c: BCtx, t: TowerPlan): void {
  if (isTamil(c.b)) return gopuram(c);
  const shaft: Surface = c.wall.mat === 'teakPanel' ? LATERITE : c.wall;
  c.wall = shaft;
  walls(c, c.H);
  plinth(c, 0.35, LATERITE);
  doorAt(c, c.doorF, c.doorT, { id: 'in.door', frame: TEAK, step: LATERITE, pad: 0.07 });
  const belfry = t.crown === 'belfry';
  shaftSlits(c, belfry ? c.floors - 1 : c.floors);
  if (!belfry) {
    battlements(c, shaft, 'rounded', TILE, true);
    return;
  }
  const square = t.x0 === c.x0 && t.x1 === c.x1 && t.z0 === c.z0 && t.z1 === c.z1;
  if (!square) flatRoof(c, { mat: 'screed', tint: [0.95, 0.9, 0.84] }, shaft, LATERITE, 0.45);
  box(surf(c, LATERITE), [t.x0 - 0.14, c.H - 0.2, t.z0 - 0.14], [t.x1 + 0.14, c.H + (square ? 0 : 0.52), t.z1 + 0.14], { skip: { bottom: false } });
  spire(c, t, c.H + (square ? 0 : 0.52), TILE, LATERITE, 'ball');
}

const parts: StyleParts = {
  surfaces(b: Building, ch) {
    switch (b.wall) {
      case 'plaster':
        return { wall: { mat: 'coralLime', tint: LIME[ch.tint] }, trim: LATERITE };
      case 'whitewash':
        return { wall: { mat: 'coralLime', tint: [1.1, 1.08, 1.04] }, trim: LATERITE };
      case 'stone':
        return { wall: { mat: 'laterite', tint: LAT[ch.tint] }, trim: PLASTER };
      case 'brick':
        // dressed laterite, the finest courses
        return { wall: { mat: 'laterite', tint: mul(LAT[(ch.tint + 1) & 3], 1.08) }, trim: PLASTER };
      case 'adobe':
        return { wall: { mat: 'adobe', tint: DAUB[ch.tint] }, trim: TEAK };
      case 'timber':
        return { wall: TEAKP, trim: TEAK };
    }
  },
  kindFeatures: { market: ['arcade'], inn: ['arcade'] },
  // a gable mosque turns its vented gable toward the street (south), like the Iberian temple rule
  prepare: (b) => (b.kind === 'temple' && b.roof === 'gable' ? { ...b, ridge: 'z' } : b),
  shell,
  openings,
  roof,
  features,
  kinds,
  tower,
};

const WALL: Surface = { mat: 'laterite', tint: [0.96, 0.92, 0.9] };

export const indian: StyleKit = {
  id: 'indian',
  parts,
  lantern,
  cityWall: (P, x, z, h) => curtainWall(P, x, z, h, WALL, 'square'),
  tower: (P, x, z, h) => wallTower(P, x, z, h, WALL, 'square', 4.6, 'ar.slit'),
  fountain,
  well,
  jars: (P, cx, cz, h, seed) => jars(P, cx, cz, h, seed, [0.95, 0.66, 0.48]),
  balustrade: (P, x, z, h) => balustrade(P, x, z, h, { stone: WALL, infill: TEAKP }),
  gate: (P, x, z, h) =>
    gateArch(P, x, z, h, {
      mat: WALL,
      trim: { mat: 'wood', tint: [0.5, 0.25, 0.11] },
      profile: 'segment',
      height: 4.2,
      merlon: 'square',
      brazier: BRASS,
      dress: (P2, f, tc, hw, crown, h2, back) => {
        if (back) return;
        // padippura: a tiled hood on teak brackets over the gateway
        const y = Math.min(crown + 0.35, h2 + 4.2 - 0.6);
        const T = P2.K('panTile');
        const a = fp(f, tc - hw - 0.5, y + 0.35, 0);
        const b = fp(f, tc + hw + 0.5, y + 0.35, 0);
        const cq = fp(f, tc + hw + 0.5, y - 0.15, 0.75);
        const d = fp(f, tc - hw - 0.5, y - 0.15, 0.75);
        T.quad(d, cq, b, a, [[0, 0], [2 * hw + 1, 0], [2 * hw + 1, 0.9], [0, 0.9]], [f.n[0] * 0.6, 1, f.n[2] * 0.6]);
        const K = P2.K('wood', [0.5, 0.25, 0.11]);
        for (const s of [-1, 1]) fbox(K, f, tc + s * (hw + 0.3) - 0.05, tc + s * (hw + 0.3) + 0.05, y - 0.5, y - 0.1, 0, 0.6);
      },
    }),
  stall: (P, cx, cz, h) => thatchStall(P, cx, cz, h),
  shipFlavor: 'malabar',
  flag: 'flag.in',
  treeSprite: (v) => treeOf(['broadleaf', 'coconut', 'areca', 'banana', 'broadleaf', 'coconut'], v),
  country: 'grass',
  wildTrees: ['coconut', 'coconut', 'areca', 'banana', 'coconut', 'broadleaf'],
};

/** materials this kit adds to a port (each one draw call per pass): laterite, panTile, copper, teakPanel (+ coralLime, makuti, mat shared with the Swahili kit) */
export const INDIAN_MATERIALS: readonly MatKey[] = ['laterite', 'panTile', 'copper', 'teakPanel'];
