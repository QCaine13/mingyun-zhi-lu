// Swahili coast style — the stone towns of the East African coast c. 1500 (Kilwa, Mombasa, Malindi,
// Mozambique Island, Gedi). Coral rag bedded in lime, plastered and limewashed for the wealthy and
// left as bare rag for stores; flat lime-concrete roofs on mangrove poles (boriti) whose ends show
// under the parapet; makuti palm thatch on pitched roofs, lean-to verandas and the poorer houses;
// baraza benches along the street fronts; carved teak doorways with a straight lintel as the
// signature; few, small windows; decorative pointed niches and inset porcelain bowls on the great
// buildings; Friday mosques flat-roofed or with low domes and vaults, the mihrab block projecting
// from the north (qibla) wall, no tall minaret; pillar tombs as the landmarks; thin plastered town
// walls with simple gates.
//
// Sources read for this kit (original design abstracted from them; no game art imitated):
// - Wikipedia, "Swahili architecture" (coral rag, lime, mangrove poles, courtyard houses, barazas,
//   carved door frames with straight lintels as the older form, mosques without minarets)
// - Wikipedia, "Great Mosque of Kilwa" (flat-roofed northern hall on pillars, domed / vaulted
//   southern extension of c. 1300, a minaret begun 1269 that does not survive)
// - Wikipedia, "Gedi Ruins" (single-storey coral houses with forecourts, thatched mud dwellings
//   outside the walls, 15th-c. mosque without minaret on square pillars, pillar tombs with recessed
//   panels, the 1399 dated tomb, a plastered town wall about nine feet high)
// - Wikipedia, "Island of Mozambique" (stone town vs. the reed / makuti town)
// - Wikipedia, "Lamu Old Town" (most of the standing fabric is 18th–19th c., used only as a check
//   on what NOT to put into c. 1500)
// - search summaries (archaeology.org, Britannica, worldhistory.org) on Husuni Kubwa (courts, pool,
//   domes, a steep cone-shaped vault, porcelain set into plaster) and on pillar tombs (octagonal
//   pillars, Chinese porcelain immured in tombs; the Mnarani pillar rising well above its wall)
//
// Height model: the port analysis (src/port/analyze.ts) has no Swahili entry yet and measures this
// style with the Iberian numbers, so roofs here keep those proportions exactly (pitch 0.46, shed
// 0.36, flat parapet + coping 0.57, dome r = 0.36 * short side on a 0.9 drum + 0.12 cornice,
// crenels 0.45 + 0.42, tower crowns via the shared spire / battlements); see the hand-back.
import * as THREE from 'three';
import { box, cylinder, type Tint } from '../../kit';
import type { Building, BuildingKind } from '../../layout';
import {
  SPIRE_PITCH,
  WHITE,
  adecal,
  barrels,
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
  plinth,
  shaftSlits,
  shipyardShed,
  spire,
  surf,
  timberStack,
  wallDecal,
  walls,
  windowAt,
} from '../common';
import { type Face, bx, disc, dome, fbox, fp, ring } from '../geom';
import type { MatKey } from '../materials';
import type { BCtx, Part, PortCtx, StyleKit, StyleParts, Surface, TowerPlan } from '../types';
import { treeOf } from '../types';
import { balustrade, curtainWall, fountainWater, gateArch, jars, wallTower } from '../props';

void SPIRE_PITCH;

// ---------------- palette ----------------
/** lime plaster over coral: fresh white, cream, grey-weathered, faint ochre */
const LIME: Tint[] = [
  [1.04, 1.03, 1.0],
  [1.05, 1.0, 0.9],
  [0.94, 0.94, 0.92],
  [1.04, 0.96, 0.84],
];
/** bare coral rag: pale grey, warm, sea-bleached, darker */
const RAG: Tint[] = [
  [1, 1, 1],
  [1.06, 1.0, 0.9],
  [1.08, 1.08, 1.06],
  [0.9, 0.88, 0.84],
];
/** mud-and-wattle houses: grey-brown daub */
const DAUB: Tint[] = [
  [0.72, 0.7, 0.68],
  [0.8, 0.74, 0.66],
  [0.68, 0.66, 0.64],
  [0.78, 0.72, 0.62],
];
/** mangrove poles (boriti): dark red-brown */
const MANGROVE: Surface = { mat: 'wood', tint: [0.42, 0.24, 0.15] };
const PLASTER: Surface = { mat: 'coralLime', tint: [1.05, 1.04, 1.0] };
const THATCH: Surface = { mat: 'makuti', tint: WHITE };
const MAT: Surface = { mat: 'mat', tint: WHITE };
const DECK: Surface = { mat: 'screed', tint: [1.02, 1.0, 0.96] };

const SIGN_ICON: Partial<Record<BuildingKind, string>> = { tavern: 'tavern', inn: 'inn', bank: 'bank', harbor: 'harbor', shop: 'shop', guild: 'guild', market: 'market', shipyard: 'shipyard' };

const PITCH = 0.46;
const crenel = (c: BCtx) => c.feats.has('crenellated');
const great = (c: BCtx) => c.b.kind === 'palace' || c.b.kind === 'temple' || c.b.kind === 'landmark' || c.b.kind === 'bank';
/** stores, shipyards and the like get no street bench */
const noBaraza = (k: BuildingKind) => k === 'warehouse' || k === 'shipyard' || k === 'landmark' || k === 'market';

// ---------------- helpers ----------------
/** A mangrove pole (round-ish: a thin box). */
function pole(c: BCtx, x: number, z: number, y0: number, y1: number, r = 0.06): void {
  box(surf(c, MANGROVE), [x - r, y0, z - r], [x + r, y1, z + r]);
}

/**
 * A makuti lean-to along a face between t0 and t1: thatch from the wall at yb sloping down to the
 * front edge `depth` out, on mangrove poles; the underside shows the pole rafters.
 */
function leanTo(c: BCtx, f: Face, t0: number, t1: number, yb: number, depth: number, drop = 0.45, posts = true): void {
  const yf = yb - drop;
  const p0 = fp(f, t0, yb, 0);
  const p1 = fp(f, t1, yb, 0);
  const p2 = fp(f, t1, yf, depth);
  const p3 = fp(f, t0, yf, depth);
  const len = Math.hypot(depth, drop);
  const vAxis: [number, number, number] = [-f.n[0] * (depth / len), drop / len, -f.n[2] * (depth / len)];
  const v0 = p3[0] * vAxis[0] + p3[1] * vAxis[1] + p3[2] * vAxis[2];
  const T = surf(c, THATCH);
  T.quadW(p3, p2, p1, p0, f.u, vAxis, 0, v0, [f.n[0] * 0.45, 1, f.n[2] * 0.45]);
  // thick ragged eave edge + underside
  T.quadW(fp(f, t0, yf - 0.12, depth + 0.02), fp(f, t1, yf - 0.12, depth + 0.02), fp(f, t1, yf, depth + 0.02), fp(f, t0, yf, depth + 0.02), f.u, [0, 1, 0], 0, yf - 0.12, f.n);
  surf(c, { mat: 'wood', tint: [0.3, 0.19, 0.13] }).quadW(p0, p1, p2, p3, f.u, vAxis, 0, v0, [0, -1, 0], [0.55, 0.55, 0.7, 0.7]);
  if (!posts) return;
  const n = Math.max(2, Math.round((t1 - t0) / 1.6) + 1);
  for (let i = 0; i < n; i++) {
    const t = t0 + 0.08 + (i * (t1 - t0 - 0.16)) / (n - 1);
    const q = fp(f, t, 0, depth - 0.1);
    pole(c, q[0], q[2], c.base - 0.1, yf);
  }
  // wall plate + front beam
  const b0 = fp(f, t0, yf - 0.06, depth - 0.16);
  const b1 = fp(f, t1, yf, depth - 0.04);
  bx(surf(c, MANGROVE), [Math.min(b0[0], b1[0]), yf - 0.08, Math.min(b0[2], b1[2])], [Math.max(b0[0], b1[0]), yf, Math.max(b0[2], b1[2])]);
}

/** Baraza: plastered stone benches along a face, either side of the door. */
function baraza(c: BCtx, f: Face, gapC: number, gapHalf: number, depth = 0.42): void {
  const S = surf(c, { mat: c.wall.mat === 'coralRag' ? 'coralLime' : c.wall.mat, tint: mul(c.wall.tint, 0.94) });
  const runs: [number, number][] = [
    [0.15, gapC - gapHalf],
    [gapC + gapHalf, f.len - 0.15],
  ];
  for (const [a, b] of runs) {
    if (b - a < 0.6) continue;
    fbox(S, f, a, b, c.base - 0.25, c.base + 0.42, 0, depth, { shadeBottom: 0.6 });
    // a slightly projecting seat slab
    fbox(surf(c, PLASTER), f, a - 0.03, b + 0.03, c.base + 0.42, c.base + 0.48, 0, depth + 0.05, { skip: { bottom: false } });
  }
}

/** Rows of boriti ends: the mangrove floor / roof poles show through the wall under each level. */
function boriti(c: BCtx, f: Face, y: number): void {
  const T = surf(c, MANGROVE);
  for (let t = 0.3; t < f.len - 0.2; t += 0.42) fbox(T, f, t - 0.05, t + 0.05, y - 0.05, y + 0.05, -0.02, 0.16);
}

/** Porcelain bowls set into the plaster in a row (great houses, tombs, mosques). */
function bowls(c: BCtx, f: Face, tc: number, y: number, n: number, gap = 0.5): void {
  for (let i = 0; i < n; i++) adecal(c.K('ornament'), fp(f, tc + (i - (n - 1) / 2) * gap, y, 0.02), f.n, 'sw.bowl');
}

/** A small makuti shelter (kibanda) on a flat roof: four poles, a hipped thatch. */
function roofShelter(c: BCtx): void {
  if (c.x1 - c.x0 < 3 || c.z1 - c.z0 < 3) return;
  const east = c.ch.tint % 2 === 1;
  const w = Math.min(1.8, (c.x1 - c.x0) * 0.45);
  const x0 = east ? c.x1 - w - 0.3 : c.x0 + 0.3;
  const z0 = c.z0 + 0.3;
  const R = { x0, x1: x0 + w, z0, z1: z0 + 1.3, H: c.H + 1.6 };
  for (const [x, z] of [[R.x0 + 0.08, R.z0 + 0.08], [R.x1 - 0.08, R.z0 + 0.08], [R.x0 + 0.08, R.z1 - 0.08], [R.x1 - 0.08, R.z1 - 0.08]] as const) pole(c, x, z, c.H, R.H, 0.05);
  pitched(c, { form: 'hip', pitch: 0.8, over: 0.25, tile: THATCH, under: MANGROVE, rect: R, endWall: null, ridgeCap: false });
  c.roofTop = Math.max(c.roofTop, R.H + 0.8 * (Math.min(w, 1.3) / 2 + 0.25));
}

// ---------------- shell ----------------
const shell: Part = (c) => {
  if (c.b.kind === 'shipyard') {
    shipyardShed(c, c.wall, MANGROVE);
    plinth(c, 0.05, { mat: 'coralRag', tint: RAG[0] }, 0.02);
    return;
  }
  walls(c, c.H);
  // a darker damp band at the foot (salt and rain splash)
  plinth(c, 0.22, { mat: c.wall.mat, tint: mul(c.wall.tint, 0.72) }, 0.03);
  // boriti ends under every upper floor and under a flat roof, on the street front
  if (c.b.wall !== 'adobe' && c.b.wall !== 'timber') {
    for (let k = 1; k < c.floors; k++) boriti(c, c.front, c.base + k * c.fh - 0.12);
    if (c.b.roof === 'flat' || c.b.roof === 'dome') boriti(c, c.front, c.H - 0.14);
  } else {
    // wattle-and-daub: the frame poles show at the corners and along the front
    for (const t of bays(c.front.len, 1.1, 0.0)) {
      const q = fp(c.front, t, 0, 0.03);
      pole(c, q[0], q[2], c.base - 0.1, c.H - 0.05, 0.05);
    }
  }
  if (!noBaraza(c.b.kind) && c.doorF === c.front) baraza(c, c.front, c.doorT, 0.75);
  else if (!noBaraza(c.b.kind)) baraza(c, c.front, c.front.len / 2, 0.0);
};

// ---------------- openings ----------------
const doorId = (c: BCtx): string => (c.b.kind === 'palace' || c.b.kind === 'temple' ? 'sw.portal' : c.b.kind === 'warehouse' || c.b.kind === 'shipyard' ? 'ib.wide' : 'sw.door');

const openings: Part = (c) => {
  const kind = c.b.kind;
  if (kind === 'shipyard') return;
  const lit = () => c.b.litWindows && c.r() < 0.75;
  const dId = doorId(c);
  const dt = c.doorT;
  const dw = (dId === 'sw.portal' ? 28 : dId === 'ib.wide' ? 32 : 20) / 16;
  // carved doorways sit in a plain plastered surround, a step in front
  const frame: Surface = c.wall.mat === 'coralRag' || c.wall.mat === 'adobe' ? PLASTER : c.trim;
  doorAt(c, c.doorF, dt, { id: dId, frame, step: { mat: 'coralLime', tint: mul(c.wall.tint, 0.9) }, tint: dId === 'ib.wide' ? [0.72, 0.5, 0.4] : WHITE, pad: 0.06 });
  if ((kind === 'temple' || kind === 'palace') && c.doorF !== c.front) doorAt(c, c.front, c.front.len / 2, { id: dId, frame, pad: 0.06 });
  if (great(c) && c.doorF === c.front && kind !== 'landmark') bowls(c, c.front, dt, c.base + 44 / 16 + 0.3, 3, 0.38);

  // few, small windows: blind ground floors toward the street, small barred openings above
  const spacing = c.ch.rhythm ? 2.4 : 3.1;
  for (const f of [c.F.south, c.F.east, c.F.west, c.F.north]) {
    const cols = bays(f.len, spacing, 0.8);
    if (f === c.front) c.cols = cols;
    for (let k = 0; k < c.floors; k++) {
      const yb = c.base + k * c.fh;
      for (const [i, t] of cols.entries()) {
        if (f === c.doorF && k === 0 && Math.abs(t - dt) < dw / 2 + 0.6) continue;
        if (k === 0) {
          if (kind === 'temple') continue;
          if (i % 2 === 1 || (f !== c.front && c.r() < 0.6)) continue;
          windowAt(c, f, t, yb + 1.75, { id: 'sw.win', lit: lit(), frame: { mat: 'wood', tint: [0.42, 0.24, 0.15] }, pad: 0.04 });
          continue;
        }
        if (f === c.front && c.feats.has('balcony') && k === c.floors - 1 && i === Math.floor(cols.length / 2)) continue;
        if (f !== c.front && c.r() < 0.35) continue;
        windowAt(c, f, t, yb + 1.3, { id: 'sw.win', lit: lit(), frame: { mat: 'wood', tint: [0.42, 0.24, 0.15] }, pad: 0.04 });
      }
    }
  }
  // mosques: tall pointed niches along the street wall instead of windows
  if (kind === 'temple') for (const t of bays(c.front.len, 1.2, 0.6)) if (Math.abs(t - dt) > 28 / 32 + 0.4 || c.doorF !== c.front) wallDecal(c, c.front, t, c.base + 1.2, 'sw.niche', 0);
};

// ---------------- roofs ----------------
const roof: StyleParts['roof'] = {
  flat: (c) => {
    flatRoof(c, DECK, c.wall.mat === 'coralRag' ? { mat: 'coralRag', tint: c.wall.tint } : c.wall, PLASTER, 0.5);
    if (c.ch.ornament && !crenel(c) && c.b.kind !== 'temple') roofShelter(c);
  },
  dome: (c) => {
    // Kilwa: low domes on a flat lime roof; a long building carries a row of them
    flatRoof(c, DECK, c.wall, PLASTER, 0.4);
    const w = c.x1 - c.x0;
    const d = c.z1 - c.z0;
    const r = Math.max(0.8, Math.min(w, d) * 0.36);
    const along = w >= d;
    const span = along ? w : d;
    const n = Math.max(1, Math.min(3, Math.floor(span / (2 * r + 0.6))));
    for (let i = 0; i < n; i++) {
      const s = (i + 0.5) / n;
      const cx = along ? c.x0 + s * w : (c.x0 + c.x1) / 2;
      const cz = along ? (c.z0 + c.z1) / 2 : c.z0 + s * d;
      const y0 = c.H;
      ring(surf(c, c.wall), cx, cz, y0, y0 + 0.9, r, 12);
      ring(surf(c, PLASTER), cx, cz, y0 + 0.9, y0 + 1.02, r + 0.06, 12);
      disc(surf(c, PLASTER), cx, cz, y0 + 1.02, r + 0.06, 12);
      const top = dome(surf(c, PLASTER), cx, cz, y0 + 1.02, r, 0.15, 12, 5);
      c.roofTop = Math.max(c.roofTop, top);
    }
  },
  // makuti: deep, ragged eaves on mangrove rafters
  gable: (c) => pitched(c, { form: 'gable', pitch: PITCH, over: crenel(c) ? -0.24 : 0.45, tile: THATCH, under: MANGROVE, ridgeCap: false }),
  hip: (c) => pitched(c, { form: 'hip', pitch: PITCH, over: crenel(c) ? -0.24 : 0.45, tile: THATCH, under: MANGROVE, ridgeCap: false }),
  shed: (c) => pitched(c, { form: 'shed', pitch: 0.36, over: crenel(c) ? -0.24 : 0.4, tile: THATCH, under: MANGROVE, ridgeCap: false }),
};

// ---------------- features ----------------
/** Upper-floor gallery: a carved timber screen on mangrove brackets under a small makuti hood. */
function gallery(c: BCtx, f: Face, t: number, k: number): void {
  const y0 = c.base + k * c.fh + 0.35;
  const h = 1.4;
  const hw = 0.7;
  const d = 0.55;
  const L = c.K('lattice', [0.85, 0.7, 0.6]);
  L.quadW(fp(f, t - hw, y0, d), fp(f, t + hw, y0, d), fp(f, t + hw, y0 + h, d), fp(f, t - hw, y0 + h, d), f.u, [0, 1, 0], 0, y0, f.n);
  for (const s of [-1, 1]) L.quadW(fp(f, t + s * hw, y0, 0), fp(f, t + s * hw, y0, d), fp(f, t + s * hw, y0 + h, d), fp(f, t + s * hw, y0 + h, 0), f.n, [0, 1, 0], 0, y0, [f.u[0] * s, 0, f.u[2] * s]);
  const T = surf(c, MANGROVE);
  fbox(T, f, t - hw - 0.06, t + hw + 0.06, y0 - 0.14, y0, 0, d + 0.06, { skip: { bottom: false } });
  for (const s of [-0.5, 0, 0.5]) fbox(T, f, t + s - 0.05, t + s + 0.05, y0 - 0.45, y0 - 0.14, 0, d * 0.7);
  leanTo(c, f, t - hw - 0.15, t + hw + 0.15, y0 + h + 0.32, d + 0.2, 0.28, false);
}

const features: StyleParts['features'] = {
  // the front veranda: a makuti lean-to on mangrove poles over the baraza
  arcade: (c) => {
    const f = c.front;
    leanTo(c, f, 0.1, f.len - 0.1, c.base + Math.min(2.55, c.fh - 0.05), 1.1, 0.5);
  },
  balcony: (c) => {
    if (c.floors < 2) return;
    const t = c.cols.length ? c.cols[Math.floor(c.cols.length / 2)] : c.front.len / 2;
    gallery(c, c.front, t, c.floors - 1);
  },
  belltower: (c) => {
    // the coast's mosques were mostly without minarets; where one stood (Kilwa) it was a short,
    // plain stair turret: a round plastered shaft at a back corner with a lime dome cap
    const east = !c.ch.ornament;
    const r = 0.55;
    const x = east ? c.x1 - r - 0.1 : c.x0 + r + 0.1;
    const z = c.z0 + r + 0.1;
    const top = Math.max(c.parapetTop, c.ridge ? c.ridge.y : c.H) + 2.2;
    const W = surf(c, PLASTER);
    cylinder(W, W, x, z, c.H - 0.5, top, r, 12);
    for (const a of [0.3, 1.9]) adecal(c.K('open'), [x + Math.cos(a) * (r + 0.01), top - 0.7, z + Math.sin(a) * (r + 0.01)], [Math.cos(a), 0, Math.sin(a)], 'ar.slit');
    ring(W, x, z, top, top + 0.12, r + 0.07, 12);
    disc(W, x, z, top + 0.12, r + 0.07, 12);
    const t2 = dome(W, x, z, top + 0.12, r * 0.85, 0.3, 10, 4);
    c.roofTop = Math.max(c.roofTop, t2);
  },
  crenellated: (c) => crenellate(c, c.wall.mat === 'coralRag' ? c.wall : PLASTER, 'pointed'),
  chimney: (c) => {
    // no chimneys in this climate: the kitchen is a thatched shelter on the roof terrace; on a
    // thatched house, a smoke gap under a little raised ridge hood
    if (!c.ridge) {
      roofShelter(c);
      return;
    }
    const R = c.ridge;
    const cx = R.alongX ? R.a0 + (R.a1 - R.a0) * 0.3 : R.cm;
    const cz = R.alongX ? R.cm : R.a0 + (R.a1 - R.a0) * 0.3;
    const hw = 0.45;
    for (const [dx, dz] of [[-hw, -0.25], [hw, -0.25], [-hw, 0.25], [hw, 0.25]] as const) pole(c, cx + (R.alongX ? dx : dz), cz + (R.alongX ? dz : dx), R.y - 0.3, R.y + 0.35, 0.03);
    const rect = R.alongX ? { x0: cx - hw - 0.1, x1: cx + hw + 0.1, z0: cz - 0.4, z1: cz + 0.4, H: R.y + 0.35 } : { x0: cx - 0.4, x1: cx + 0.4, z0: cz - hw - 0.1, z1: cz + hw + 0.1, H: R.y + 0.35 };
    pitched(c, { form: 'hip', pitch: 0.6, over: 0.1, tile: THATCH, under: MANGROVE, rect, endWall: null, ridgeCap: false });
    c.roofTop = Math.max(c.roofTop, R.y + 0.35 + 0.3);
  },
  sign: (c) => hangingSign(c, SIGN_ICON[c.b.kind] ?? 'shop', MANGROVE),
};

// ---------------- kinds ----------------
/** A mihrab block projecting from the north (qibla) wall, half-vault on top. */
function mihrab(c: BCtx): void {
  const f = c.F.north;
  const tc = f.len / 2;
  const hw = Math.min(0.8, f.len * 0.15);
  const top = c.base + Math.min(c.H - c.base, 3.0);
  const W = surf(c, c.wall);
  fbox(W, f, tc - hw, tc + hw, c.base - 0.3, top, 0, 0.75, { v0: c.base });
  const p = fp(f, tc, top, 0.0);
  const E = surf(c, PLASTER);
  // half-dome: a dome cut by the wall (draw a full low dome sitting on the block, mostly over it)
  dome(E, p[0], p[2] + f.n[2] * 0.37, top, hw * 0.95, 0, 10, 3);
  c.roofTop = Math.max(c.roofTop, top + hw);
}

/** Pillar tomb: an octagonal pillar rising from the north end of the enclosure, panelled, with bowls. */
function pillar(c: BCtx): void {
  const s = Math.min(c.x1 - c.x0, c.z1 - c.z0);
  const r = Math.max(0.35, Math.min(0.6, s * 0.14));
  const cx = (c.x0 + c.x1) / 2;
  const cz = c.z0 + r + 0.15;
  const top = c.parapetTop + Math.max(3.2, s * 1.1);
  const W = surf(c, PLASTER);
  // base block, shaft (octagonal), a moulded cap and a small finial knob
  box(W, [cx - r - 0.2, c.base - 0.3, cz - r - 0.2], [cx + r + 0.2, c.parapetTop + 0.6, cz + r + 0.2], { v0: c.base });
  ring(W, cx, cz, c.parapetTop + 0.6, top, r, 8, false, Math.PI / 8);
  ring(W, cx, cz, top, top + 0.16, r + 0.1, 8, false, Math.PI / 8);
  disc(W, cx, cz, top + 0.16, r + 0.1, 8, Math.PI / 8);
  const kn = dome(W, cx, cz, top + 0.16, r * 0.6, 0.5, 8, 3);
  // recessed panels and porcelain bowls on the faces the camera sees
  for (const a of [Math.PI / 2, Math.PI / 2 - Math.PI / 4, Math.PI / 2 + Math.PI / 4]) {
    const n: [number, number, number] = [Math.cos(a), 0, Math.sin(a)];
    const rr = r * Math.cos(Math.PI / 8) + 0.005;
    adecal(c.K('ornament'), [cx + n[0] * rr, (c.parapetTop + top) / 2 + 0.6, cz + n[2] * rr], n, 'sw.panel');
    adecal(c.K('ornament'), [cx + n[0] * rr, top - 0.45, cz + n[2] * rr], n, 'sw.bowl');
  }
  c.roofTop = Math.max(c.roofTop, kn);
}

const kinds: StyleParts['kinds'] = {
  house: () => {},
  warehouse: (c) => {
    crates(c, c.front, [0.5, c.front.len - 0.5], 2);
  },
  market: (c) => {
    // a long makuti shade over the trading front, mats and pots under it
    const f = c.front;
    if (!c.feats.has('arcade')) leanTo(c, f, 0.1, f.len - 0.1, c.base + Math.min(2.55, c.fh - 0.05), 1.1, 0.5);
    for (const [i, t] of bays(f.len, 1.3, 0.6).entries()) {
      const p = fp(f, t, c.base, 0.55);
      if (i % 2) jars(c.P, p[0], p[2], c.base, 23 + i, [1.05, 0.66, 0.5]);
      else surf(c, MAT).quadW([p[0] - 0.4, c.base + 0.03, p[2] + 0.3], [p[0] + 0.4, c.base + 0.03, p[2] + 0.3], [p[0] + 0.4, c.base + 0.03, p[2] - 0.3], [p[0] - 0.4, c.base + 0.03, p[2] - 0.3], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
    }
  },
  tavern: (c) => {
    // an eating house: water jars by the door, a mat hung as a curtain-shade
    const f = c.front;
    const t = c.doorF === f ? c.doorT : f.len / 2;
    const p = fp(f, Math.min(f.len - 0.4, t + 1.0), 0, 0.6);
    jars(c.P, p[0], p[2], c.base, 5, [1.05, 0.66, 0.5]);
    if (!c.feats.has('arcade')) leanTo(c, f, Math.max(0.1, t - 1.3), Math.min(f.len - 0.1, t + 1.3), c.base + Math.min(2.45, c.fh - 0.05), 0.9, 0.4);
  },
  shipyard: (c) => {
    timberStack(c, c.F.east, c.F.east.len / 2);
    barrels(c, c.F.west, [c.F.west.len / 2]);
  },
  harbor: (c) => {
    if (c.ridge) flagpole(c, c.ridge.alongX ? (c.ridge.a0 + c.ridge.a1) / 2 : c.ridge.cm, c.ridge.alongX ? c.ridge.cm : (c.ridge.a0 + c.ridge.a1) / 2, c.ridge.y - 0.1, 2.2, 'flag.sw', MANGROVE);
    else flagpole(c, c.x0 + 0.6, c.z1 - 0.6, c.parapetTop, 2.6, 'flag.sw', MANGROVE);
  },
  inn: (c) => {
    if (!c.feats.has('arcade') && c.doorF === c.front) leanTo(c, c.front, Math.max(0.1, c.doorT - 1.4), Math.min(c.front.len - 0.1, c.doorT + 1.4), c.base + Math.min(2.45, c.fh - 0.05), 1.0, 0.45);
  },
  bank: (c) => {
    // a money-changer's strong house: niches over the door
    const f = c.front;
    for (const t of [0.6, f.len - 0.6]) wallDecal(c, f, t, c.H - 0.9, 'sw.niche', 0);
  },
  shop: (c) => {
    const f = c.front;
    if (!c.feats.has('arcade')) leanTo(c, f, 0.15, f.len - 0.15, c.base + Math.min(2.4, c.fh - 0.05), 0.95, 0.42);
  },
  guild: (c) => {
    const f = c.front;
    for (const t of [0.55, f.len - 0.55]) {
      wallDecal(c, f, t, c.base + Math.min(c.fh, c.H - c.base) * 0.62, 'sw.niche', 0);
    }
    bowls(c, f, f.len / 2, c.H - 0.45, 5, 0.42);
  },
  palace: (c) => {
    // great house: pointed merlons on the parapet, a band of bowls, panels either side of the portal
    if (!crenel(c)) crenellate(c, c.wall.mat === 'coralRag' ? c.wall : PLASTER, 'pointed');
    const f = c.front;
    bowls(c, f, f.len / 2, c.H - 0.35, Math.max(3, Math.floor(f.len / 0.7)), 0.6);
    if (c.doorF === f) for (const s of [-1, 1]) wallDecal(c, f, c.doorT + s * 1.3, c.base + 1.3, 'sw.panel', 0);
  },
  temple: (c) => {
    // Friday mosque: the mihrab block on the north wall, an ablution tank by the entrance side
    mihrab(c);
    const f = c.F.east;
    const p = fp(f, f.len * 0.75, 0, 0.55);
    const r = 0.4;
    const S = surf(c, PLASTER);
    box(S, [p[0] - r, c.base - 0.1, p[2] - r], [p[0] + r, c.base + 0.55, p[2] + r], { skip: { top: true } });
    c.K('pool').quadW([p[0] - r + 0.06, c.base + 0.45, p[2] + r - 0.06], [p[0] + r - 0.06, c.base + 0.45, p[2] + r - 0.06], [p[0] + r - 0.06, c.base + 0.45, p[2] - r + 0.06], [p[0] - r + 0.06, c.base + 0.45, p[2] - r + 0.06], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
  },
  landmark: (c) => pillar(c),
};

// ---------------- props ----------------
function lantern(P: PortCtx, cx: number, cz: number, h: number): void {
  // a mangrove post with a crossarm and a hanging brass oil lamp in a little cage
  const T = P.K('wood', [0.42, 0.24, 0.15]);
  box(P.K('coralLime', [0.95, 0.94, 0.9]), [cx - 0.2, h, cz - 0.2], [cx + 0.2, h + 0.3, cz + 0.2]);
  box(T, [cx - 0.07, h + 0.3, cz - 0.07], [cx + 0.07, h + 2.5, cz + 0.07]);
  box(T, [cx - 0.07, h + 2.4, cz - 0.05], [cx + 0.48, h + 2.5, cz + 0.05]);
  const lx = cx + 0.4;
  const brass: Tint = [1.55, 1.2, 0.62];
  box(P.K('lanternIron', brass), [lx - 0.01, h + 2.22, cz - 0.01], [lx + 0.01, h + 2.4, cz + 0.01]);
  const gl = 0.15;
  box(P.K('lanternGlass'), [lx - gl, h + 1.86, cz - gl], [lx + gl, h + 2.16, cz + gl], { uv: 'decal' });
  box(P.K('lanternIron', brass), [lx - 0.18, h + 1.8, cz - 0.18], [lx + 0.18, h + 1.86, cz + 0.18], { skip: { bottom: false } });
  box(P.K('lanternIron', brass), [lx - 0.17, h + 2.16, cz - 0.17], [lx + 0.17, h + 2.22, cz + 0.17], { skip: { bottom: false } });
  P.lanterns.push(new THREE.Vector3(lx, h + 2.0, cz));
}

function fountain(P: PortCtx, cx: number, cz: number, h: number): void {
  // no fountains on this coast: a square plastered cistern (birika) for ablutions, a ladle on the rim
  const S = P.K('coralLime', [1.04, 1.03, 1.0]);
  const r = 0.46;
  box(S, [cx - r, h - 0.1, cz - r], [cx + r, h + 0.55, cz + r], { skip: { top: true } });
  box(S, [cx - r - 0.04, h + 0.55, cz - r - 0.04], [cx + r + 0.04, h + 0.62, cz + r + 0.04], { skip: { bottom: false } });
  fountainWater(P, cx, cz, h + 0.48, r - 0.08, 4, 0, true);
  for (const [a, b] of [[[cx - r + 0.08, cz + r - 0.08], [cx + r - 0.08, cz + r - 0.08]], [[cx + r - 0.08, cz - r + 0.08], [cx - r + 0.08, cz - r + 0.08]]] as const)
    S.quadW([a[0], h + 0.48, a[1]], [b[0], h + 0.48, b[1]], [b[0], h + 0.62, b[1]], [a[0], h + 0.62, a[1]], [1, 0, 0], [0, 1, 0], 0, 0, [0, 0, cz - a[1]]);
  const T = P.K('wood', [0.42, 0.24, 0.15]);
  box(T, [cx + 0.1, h + 0.62, cz + r - 0.03], [cx + 0.42, h + 0.66, cz + r + 0.01]);
  cylinder(P.K('coralLime', [0.8, 0.62, 0.5]), null, cx + 0.06, cz + r - 0.01, h + 0.6, h + 0.68, 0.07, 6);
}

function well(P: PortCtx, cx: number, cz: number, h: number): void {
  // round coral well head, lime rim, a rope over a forked mangrove pole
  const S = P.K('coralLime', [1.0, 0.99, 0.95]);
  const r = 0.42;
  ring(S, cx, cz, h - 0.1, h + 0.6, r, 12);
  ring(S, cx, cz, h + 0.0, h + 0.6, r - 0.1, 12, true);
  // rim top
  for (let i = 0; i < 12; i++) {
    const a0 = (i / 12) * Math.PI * 2;
    const a1 = ((i + 1) / 12) * Math.PI * 2;
    S.quad([cx + Math.cos(a0) * (r - 0.1), h + 0.6, cz + Math.sin(a0) * (r - 0.1)], [cx + Math.cos(a1) * (r - 0.1), h + 0.6, cz + Math.sin(a1) * (r - 0.1)], [cx + Math.cos(a1) * r, h + 0.6, cz + Math.sin(a1) * r], [cx + Math.cos(a0) * r, h + 0.6, cz + Math.sin(a0) * r], [[0, 0], [1, 0], [1, 0.1], [0, 0.1]], [0, 1, 0]);
  }
  disc(P.K('pool'), cx, cz, h + 0.25, r - 0.1, 12);
  const T = P.K('wood', [0.42, 0.24, 0.15]);
  box(T, [cx + r - 0.04, h, cz - 0.05], [cx + r + 0.06, h + 1.6, cz + 0.05]);
  box(T, [cx - 0.05, h + 1.52, cz - 0.03], [cx + r + 0.06, h + 1.58, cz + 0.03]);
  box(P.K('wood', [0.78, 0.64, 0.42]), [cx - 0.01, h + 0.9, cz - 0.01], [cx + 0.01, h + 1.52, cz + 0.01]);
  cylinder(P.K('coralLime', [0.8, 0.62, 0.5]), P.K('coralLime', [0.8, 0.62, 0.5]), cx, cz, h + 0.72, h + 0.92, 0.1, 6);
}

/** Market stall under a makuti canopy on four mangrove poles; a plaited mat on a low table (the Malabar kit reuses it). */
export function thatchStall(P: PortCtx, cx: number, cz: number, h: number): void {
  const T = P.K('wood', [0.42, 0.24, 0.15]);
  const hw = 0.62;
  for (const [x, z, top] of [[cx - hw, cz + 0.42, 1.8], [cx + hw, cz + 0.42, 1.8], [cx - hw, cz - 0.42, 2.1], [cx + hw, cz - 0.42, 2.1]] as const) box(T, [x - 0.05, h, z - 0.05], [x + 0.05, h + top, z + 0.05]);
  box(T, [cx - hw + 0.02, h + 0.72, cz - 0.32], [cx + hw - 0.02, h + 0.8, cz + 0.36], { skip: { bottom: false } });
  P.K('mat').quadW([cx - hw + 0.04, h + 0.81, cz + 0.36], [cx + hw - 0.04, h + 0.81, cz + 0.36], [cx + hw - 0.04, h + 0.81, cz - 0.32], [cx - hw + 0.04, h + 0.81, cz - 0.32], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
  for (const [dx, k] of [[-0.3, 0], [0.25, 1]] as const) cylinder(P.K('coralLime', k ? [0.82, 0.6, 0.45] : [0.9, 0.7, 0.5]), null, cx + dx, cz + 0.02, h + 0.81, h + 1.05, 0.12, 8);
  // thatch: a single slope from the back down to the front, thick eave
  const yb = h + 2.25;
  const yf = h + 1.82;
  const zb = cz - 0.58;
  const zf = cz + 0.62;
  const M = P.K('makuti');
  const len = Math.hypot(zf - zb, yb - yf);
  const v: [number, number, number] = [0, (yb - yf) / len, -(zf - zb) / len];
  const v0 = yf * v[1] + zf * v[2];
  M.quadW([cx - hw - 0.2, yf, zf], [cx + hw + 0.2, yf, zf], [cx + hw + 0.2, yb, zb], [cx - hw - 0.2, yb, zb], [1, 0, 0], v, 0, v0, [0, 1, 0.35]);
  M.quadW([cx - hw - 0.2, yf - 0.12, zf], [cx + hw + 0.2, yf - 0.12, zf], [cx + hw + 0.2, yf, zf], [cx - hw - 0.2, yf, zf], [1, 0, 0], [0, 1, 0], 0, yf - 0.12, [0, 0, 1]);
  P.K('wood', [0.3, 0.19, 0.13]).quadW([cx - hw - 0.2, yb, zb], [cx + hw + 0.2, yb, zb], [cx + hw + 0.2, yf, zf], [cx - hw - 0.2, yf, zf], [1, 0, 0], v, 0, v0, [0, -1, 0]);
}

// ---------------- towers ----------------
/**
 * Tower-proportioned building: a plastered coral shaft with slits and niches; `belltower` crowns it
 * with a steep conical-looking stone vault (the shared spire, pitch SPIRE_PITCH, in lime plaster —
 * Husuni Kubwa's tallest roof was such a cone), `crenellated` with a projecting parapet and pointed
 * merlons. Same heights as the shared crowns (the analysis measures them).
 */
function tower(c: BCtx, t: TowerPlan): void {
  const shaft: Surface = c.wall.mat === 'coralRag' ? c.wall : PLASTER;
  c.wall = shaft;
  walls(c, c.H);
  plinth(c, 0.3, { mat: shaft.mat, tint: mul(shaft.tint, 0.75) });
  doorAt(c, c.doorF, c.doorT, { id: 'sw.door', frame: PLASTER, pad: 0.06 });
  const belfry = t.crown === 'belfry';
  shaftSlits(c, belfry ? c.floors - 1 : c.floors);
  for (const f of [c.F.south, c.F.east, c.F.west]) for (const k of [2, 3]) if (k < c.floors) wallDecal(c, f, f.len / 2, c.base + k * c.fh + 0.8, 'sw.niche', 0);
  if (!belfry) {
    battlements(c, shaft, 'pointed', null, true);
    return;
  }
  const square = t.x0 === c.x0 && t.x1 === c.x1 && t.z0 === c.z0 && t.z1 === c.z1;
  if (!square) flatRoof(c, DECK, shaft, PLASTER, 0.45);
  box(surf(c, PLASTER), [t.x0 - 0.14, c.H - 0.2, t.z0 - 0.14], [t.x1 + 0.14, c.H + (square ? 0 : 0.52), t.z1 + 0.14], { skip: { bottom: false } });
  spire(c, t, c.H + (square ? 0 : 0.52), PLASTER, PLASTER, 'ball');
}

const parts: StyleParts = {
  surfaces(b: Building, ch) {
    switch (b.wall) {
      case 'plaster':
        return { wall: { mat: 'coralLime', tint: LIME[ch.tint] }, trim: { mat: 'coralLime', tint: mul(LIME[ch.tint], 1.04) } };
      case 'whitewash':
        return { wall: { mat: 'coralLime', tint: [1.1, 1.1, 1.08] }, trim: { mat: 'coralLime', tint: [1.12, 1.12, 1.1] } };
      case 'stone':
        // bare coral rag (stores, poorer stone houses, enclosure walls)
        return { wall: { mat: 'coralRag', tint: RAG[ch.tint] }, trim: PLASTER };
      case 'brick':
        // no fired brick here: dressed coral blocks, warmer
        return { wall: { mat: 'coralRag', tint: mul(RAG[(ch.tint + 1) & 3], 1.04) }, trim: { mat: 'coralLime', tint: [1.04, 0.98, 0.88] } };
      case 'adobe':
        return { wall: { mat: 'adobe', tint: DAUB[ch.tint] }, trim: MANGROVE };
      case 'timber':
        return { wall: { mat: 'adobe', tint: DAUB[(ch.tint + 2) & 3] }, trim: MANGROVE };
    }
  },
  // the analysis assumes landmarks are crenellated in every kit
  kindFeatures: { market: ['arcade'], inn: ['arcade'], palace: ['balcony'], landmark: ['crenellated'] },
  // like the Iberian kit (the analysis measures this style with its numbers): a gable mosque's
  // ridge runs north-south
  prepare: (b) => (b.kind === 'temple' && b.roof === 'gable' ? { ...b, ridge: 'z' } : b),
  shell,
  openings,
  roof,
  features,
  kinds,
  tower,
};

const WALL: Surface = { mat: 'coralLime', tint: [0.98, 0.97, 0.93] };

export const swahili: StyleKit = {
  id: 'swahili',
  parts,
  lantern,
  cityWall: (P, x, z, h) => curtainWall(P, x, z, h, WALL, 'square'),
  tower: (P, x, z, h) => wallTower(P, x, z, h, WALL, 'square', 4.6, 'ar.slit'),
  fountain,
  well,
  jars: (P, cx, cz, h, seed) => jars(P, cx, cz, h, seed, [1.05, 0.66, 0.5]),
  balustrade: (P, x, z, h) => balustrade(P, x, z, h, { stone: PLASTER, infill: PLASTER }),
  gate: (P, x, z, h) =>
    gateArch(P, x, z, h, {
      mat: WALL,
      trim: PLASTER,
      profile: 'pointed',
      height: 4.2,
      merlon: 'square',
      dress: (P2, f, tc, hw, crown, h2, back) => {
        if (back) return;
        // a row of inset bowls over the arch
        for (let i = -2; i <= 2; i++) adecal(P2.K('ornament'), fp(f, tc + i * 0.4, Math.min(crown + 0.45, h2 + 4.2 - 0.5), 0.02), f.n, 'sw.bowl');
        void hw;
      },
    }),
  stall: (P, cx, cz, h) => thatchStall(P, cx, cz, h),
  shipFlavor: 'swahili',
  flag: 'flag.sw',
  treeSprite: (v) => treeOf(['broadleaf', 'coconut', 'citrus', 'baobab', 'broadleaf', 'palm'], v),
  country: 'sand',
  wildTrees: ['coconut', 'coconut', 'broadleaf', 'coconut', 'coconut', 'palm', 'broadleaf', 'coconut', 'coconut', 'coconut', 'coconut', 'broadleaf', 'coconut', 'coconut', 'coconut', 'coconut', 'coconut', 'coconut', 'coconut', 'baobab'],
};

/** materials this kit adds to a port (each one draw call per pass): coralRag, coralLime, makuti, mat */
export const SWAHILI_MATERIALS: readonly MatKey[] = ['coralRag', 'coralLime', 'makuti', 'mat'];
