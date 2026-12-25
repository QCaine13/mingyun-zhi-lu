// "sahel" style — in the roster it stands for the stretch of West and Central African coast the
// Portuguese route touched around 1500: the Sierra Leone estuary watering place and the Kongo coast at
// the Congo's mouth (Mpinda, Soyo). So this kit is the forest-coast village and river-mouth town, not
// a Sahelian mud city: rectangular and round houses of wattle and daub or raffia / palm-rib panels
// under steep palm thatch, raised storehouses, open-sided palaver shelters where the chief holds court,
// the chief's (mani's) compound behind a stake palisade, a market under trees on mats, canoe sheds on
// the beach, a small shrine behind a woven screen. A gable- or shed-roofed temple is a simple thatched
// mission chapel: the Kongo king and the ruler of Soyo were baptised in 1491 and a church was built in
// the capital that year; a chapel at a coastal place by c. 1500 is plausible but not attested at
// Mpinda itself, so use it deliberately. Town walls become a stake palisade, a framed gateway and a
// raised watch platform.
//
// Sources (original design abstracted from them; no game art imitated):
// - Wikipedia, "Kingdom of Kongo" (first half: Soyo a coastal province whose ruler was baptised in 1491,
//   Diogo Cão on the coast 1483, M'banza Kongo a large dense capital, raffia (palm) cloth as currency
//   and trade good with copper and ivory)
// - Wikipedia, "Temne people" (earliest Portuguese mentions by Valentim Fernandes and Duarte Pacheco
//   Pereira; settlements by the water; clay figures as idols; Almada (1594) on village courts of
//   justice presided by the chief)
// - search summaries only: "Catholic Church in Kongo" / Mbanza Kongo pages (the Mpinda landing of
//   29 March 1491 with masons and carpenters, the Mani Soyo's baptism there on 3 April, the simple
//   church in the capital begun May–July 1491); UNESCO and secondary pages on Kongo houses (straw /
//   thatch houses, palm cloth hung inside, round or rectangular houses round small courts — mostly
//   later periods); Bullom settlements of 150 to about 1000 people in Fernandes.
//
// `flat` with roof tile `plastered` is another house altogether: the town house of the Gold Coast
// (Elmina, c. 1700; from general knowledge), rubble stone or beaten earth, square, with a real flat
// roof of beaten earth on logs that people dry food on, reached by a ladder. No lime cornice, no
// carved door: that is the Swahili coast, on the other side of the continent.
//
// Three more forms are for the Slave Coast about 1700 (Ouidah and its king's town Savi; from general
// knowledge; heights.ts sahelForm lists their pieces): `landmark` + `crenellated` = a European
// company's trading fort, which here was an earth wall with four round earth bastions and thatched
// houses inside, not a stone castle; `temple` + `dome` = the small white round python temple under a
// tall cone; `palace` + `gable` = a great family's court of long mud houses.
//
// TRUE heights (for the analysis): pitched thatch rises PITCH = 1.05 per unit of half-span, eaves
// project 0.4; shed 0.8; "flat" is a low thatched hip at 0.55; "dome" and round houses are cones:
// apex = eave + 1.05 x (roof radius = half the short side + 0.4); crenellated = a crown of sharpened
// stakes 0.7 above the wall top; open shelters (market, guild, landmark) have no walls under the roof.
import * as THREE from 'three';
import { box, cylinder, type Geo, type Tint } from '../../kit';
import { SAHEL_FORT, type SahelForm, TERRACE, sahelForm, sahelPieces, sahelTerrace, terraceChamber } from '../../heights';
import type { Building, BuildingKind } from '../../layout';
import { BARREL_R, WHITE, adecal, battlements, bays, crenellate, doorAt, flatRoof, flagpole, hangingSign, mul, pitched, shaftSlits, spire, surf, timberStack, wallDecal, walls, windowAt } from '../common';
import { type Face, arcBlock, bx, disc, facesOf, fbox, fp, ring } from '../geom';
import type { MatKey } from '../materials';
import type { BCtx, Part, PortCtx, StyleKit, StyleParts, Surface, TowerPlan } from '../types';
import { treeOf } from '../types';
import { balustrade, curtainWall, gateArch, jars } from '../props';
import { drawPieces } from './arabian';
import { thatchStall } from './swahili';

// ---------------- palette ----------------
/** daub finishes: red earth, grey clay, kaolin-washed white, dark river mud */
const RED_EARTH: Tint = [1.12, 0.78, 0.62];
const GREY: Tint = [0.95, 0.92, 0.88];
const KAOLIN: Tint = [1.18, 1.16, 1.1];
const MUD: Tint = [0.78, 0.68, 0.6];
const POLE: Surface = { mat: 'wood', tint: [0.56, 0.4, 0.26] };
const THATCH: Surface = { mat: 'makuti', tint: [1.02, 0.98, 0.9] };
const RIB: Surface = { mat: 'palmRib', tint: WHITE };
const STAKES: Surface = { mat: 'palisade', tint: WHITE };
const MAT: Surface = { mat: 'mat', tint: WHITE };

const SIGN_ICON: Partial<Record<BuildingKind, string>> = { tavern: 'tavern', inn: 'inn', bank: 'bank', harbor: 'harbor', shop: 'shop', guild: 'guild', market: 'market', shipyard: 'shipyard' };

export const PITCH = 1.05;
const EAVE = 0.4;
const SHED = 0.8;
const LOW = 0.55;

const isChapel = (c: BCtx) => c.b.kind === 'temple' && (c.b.roof === 'gable' || c.b.roof === 'shed');
const isShrine = (c: BCtx) => c.b.kind === 'temple' && !isChapel(c);
/** open-sided roofs on posts: market, palaver house (guild), great palaver house (landmark) */
const isOpen = (c: BCtx) => c.b.kind === 'market' || c.b.kind === 'guild' || c.b.kind === 'landmark';
/** round on a square one-storey footprint up to 4 (houses, the treasury hut, the great palaver house) */
const isRound = (c: BCtx) => (c.b.kind === 'house' || c.b.kind === 'bank' || c.b.kind === 'landmark') && c.floors === 1 && c.x1 - c.x0 === c.z1 - c.z0 && c.x1 - c.x0 <= 4 && c.b.roof !== 'shed' && c.b.roof !== 'flat';
/** the compound kinds build themselves */
const isCompound = (c: BCtx) => c.b.kind === 'palace' || isShrine(c);
/** the flat-roofed stone or earth town house */
const isTerrace = (c: BCtx) => sahelTerrace(c.b);
const isRaised = (c: BCtx) => !isTerrace(c) && (c.b.kind === 'warehouse' || (c.b.kind === 'bank' && !isRound(c)));

// ---------------- helpers ----------------
function pole(K: BCtx['K'], x: number, z: number, y0: number, y1: number, r = 0.06): void {
  box(K('wood', [0.56, 0.4, 0.26]), [x - r, y0, z - r], [x + r, y1, z + r]);
}

/** A cone of thatch: eave ring at y0 radius r, apex `h` higher; returns the apex height. */
function cone(g: Geo, under: Geo | null, cx: number, cz: number, y0: number, r: number, h: number, seg = 14): number {
  const apex: [number, number, number] = [cx, y0 + h, cz];
  const slant = Math.hypot(r, h);
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2;
    const a1 = ((i + 1) / seg) * Math.PI * 2;
    const p0: [number, number, number] = [cx + Math.cos(a0) * r, y0, cz + Math.sin(a0) * r];
    const p1: [number, number, number] = [cx + Math.cos(a1) * r, y0, cz + Math.sin(a1) * r];
    const am = (a0 + a1) / 2;
    const w = (2 * Math.PI * r) / seg;
    g.tri(p0, p1, apex, [[0, slant], [w, slant], [w / 2, 0]], [Math.cos(am) * h, r, Math.sin(am) * h]);
    if (under) under.tri(p1, p0, [cx, y0 + h * 0.3, cz], [[0, 0], [w, 0], [w / 2, r]], [0, -1, 0]);
  }
  return y0 + h;
}

/** A round wall (daub or ribs), from the plinth to the eave. */
function roundWall(c: BCtx, cx: number, cz: number, r: number, y0: number, y1: number, s: Surface): void {
  const W = surf(c, s);
  ring(W, cx, cz, y0 - 0.3, y1, r, 14);
  // darker splash band at the foot
  ring(surf(c, { mat: s.mat, tint: mul(s.tint, 0.72) }), cx, cz, y0 - 0.3, y0 + 0.28, r + 0.03, 14);
}

/** A round house at (cx, cz), wall radius r, eave yE, thatched cone (+ door decal facing +z). */
function roundHouse(c: BCtx, cx: number, cz: number, r: number, yE: number, wall: Surface, door = true): number {
  roundWall(c, cx, cz, r, c.base, yE, wall);
  const R = r + EAVE;
  const top = cone(surf(c, THATCH), surf(c, POLE), cx, cz, yE - EAVE * PITCH * 0.6, R, R * PITCH);
  if (door) adecal(c.K('open'), [cx, c.base + 14 / 16, cz + r + 0.01], [0, 0, 1], 'sa.door');
  // a little finial knot of thatch
  cylinder(surf(c, THATCH), surf(c, THATCH), cx, cz, top - 0.15, top + 0.12, 0.09, 6);
  return top + 0.12;
}

/** A sloped eave extension on posts along a face (veranda / shade). */
function shade(c: BCtx, f: Face, t0: number, t1: number, yb: number, depth: number, drop: number, posts = true): void {
  const yf = yb - drop;
  const p0 = fp(f, t0, yb, 0);
  const p1 = fp(f, t1, yb, 0);
  const p2 = fp(f, t1, yf, depth);
  const p3 = fp(f, t0, yf, depth);
  const len = Math.hypot(depth, drop);
  const vAxis: [number, number, number] = [-f.n[0] * (depth / len), drop / len, -f.n[2] * (depth / len)];
  const v0 = p3[0] * vAxis[0] + p3[1] * vAxis[1] + p3[2] * vAxis[2];
  const T = surf(c, THATCH);
  T.quadW(p3, p2, p1, p0, f.u, vAxis, 0, v0, [f.n[0] * 0.5, 1, f.n[2] * 0.5]);
  T.quadW(fp(f, t0, yf - 0.12, depth + 0.02), fp(f, t1, yf - 0.12, depth + 0.02), fp(f, t1, yf, depth + 0.02), fp(f, t0, yf, depth + 0.02), f.u, [0, 1, 0], 0, yf - 0.12, f.n);
  surf(c, POLE).quadW(p0, p1, p2, p3, f.u, vAxis, 0, v0, [0, -1, 0], [0.55, 0.55, 0.7, 0.7]);
  if (!posts) return;
  const n = Math.max(2, Math.round((t1 - t0) / 1.6) + 1);
  for (let i = 0; i < n; i++) {
    const q = fp(f, t0 + 0.1 + (i * (t1 - t0 - 0.2)) / (n - 1), 0, depth - 0.1);
    pole(c.K, q[0], q[2], c.base - 0.1, yf);
  }
}

/** A stake palisade (or a woven screen) along a face run, height h above the base. */
function fenceRun(c: BCtx, f: Face, a: number, b: number, h: number, s: Surface): void {
  if (b - a < 0.05) return;
  fbox(surf(c, s), f, a, b, c.base - 0.3, c.base + h, -0.12, 0, { v0: c.base });
  // sharpened tops: a row of small pyramids on palisades
  if (s.mat === 'palisade') {
    const G = surf(c, s);
    for (let t = a + 0.1; t < b - 0.05; t += 0.25) {
      const p = fp(f, t, c.base + h, -0.06);
      const q: [number, number, number] = [p[0], p[1] + 0.22, p[2]];
      G.tri([p[0] - f.u[0] * 0.1, p[1], p[2] - f.u[2] * 0.1], [p[0] + f.u[0] * 0.1, p[1], p[2] + f.u[2] * 0.1], q, [[0, 0], [0.2, 0], [0.1, 0.22]], f.n);
      G.tri([p[0] + f.u[0] * 0.1, p[1], p[2] + f.u[2] * 0.1], [p[0] - f.u[0] * 0.1, p[1], p[2] - f.u[2] * 0.1], q, [[0, 0], [0.2, 0], [0.1, 0.22]], [-f.n[0], 0, -f.n[2]]);
    }
  }
}

/** A framed gateway in a fence at t on face f: two posts, a lintel, a little thatched hood. */
function gateway(c: BCtx, f: Face, t: number, h: number): void {
  for (const s of [-1, 1]) {
    const q = fp(f, t + s * 0.75, 0, -0.06);
    pole(c.K, q[0], q[2], c.base - 0.2, c.base + h + 0.4, 0.09);
  }
  fbox(surf(c, POLE), f, t - 0.9, t + 0.9, c.base + h + 0.2, c.base + h + 0.34, -0.12, 0.04);
  shade(c, f, t - 1.0, t + 1.0, c.base + h + 0.75, 0.55, 0.35, false);
  shade(c, { ...f, n: [-f.n[0], 0, -f.n[2]] as [number, number, number], u: [-f.u[0], 0, -f.u[2]] as [number, number, number], a: fp(f, f.len, 0, -0.12) } as Face, f.len - t - 1.0, f.len - t + 1.0, c.base + h + 0.75, 0.55, 0.35, false);
}

/** Clay pots by a wall or in a yard. */
const pots = (c: BCtx, x: number, z: number, seed: number) => jars(c.P, x, z, c.base, seed, [0.9, 0.62, 0.48]);

// ---------------- the flat-roofed town house ----------------
/** trodden earth and a little lime: pale, but not the white of a lime terrace */
const DECK: Surface = { mat: 'daub', tint: [1.06, 0.94, 0.76] };
/** height a thatched shade starts from: under the logs of the first floor, not on the parapet */
const shadeY = (c: BCtx) => (isTerrace(c) ? c.base + Math.min(c.fh - 0.2, 2.25) : c.H + 0.02);

function terraceShell(c: BCtx): void {
  walls(c, c.H);
  const foot = surf(c, { mat: c.wall.mat, tint: mul(c.wall.tint, 0.72) });
  box(foot, [c.x0 - 0.05, c.base - 0.3, c.z0 - 0.05], [c.x1 + 0.05, c.base + 0.34, c.z1 + 0.05], { v0: c.base });
  // earth walls are thicker at the corners below; stone ones have bigger stones there
  const W = surf(c, c.wall), stone = c.b.wall === 'stone';
  for (const [x, z] of [[c.x0, c.z1], [c.x1, c.z1]] as const) {
    const s = x === c.x0 ? 1 : -1;
    if (stone) for (let y = c.base + 0.36, i = 0; y < c.H - 0.3; y += 0.36, i++) bx(surf(c, { mat: 'coralRag', tint: mul(c.wall.tint, i % 2 ? 1.16 : 1.04) }), [x - s * 0.035, y, z + 0.035], [x + s * (i % 2 ? 0.34 : 0.2), y + 0.3, z - (i % 2 ? 0.2 : 0.34)], { v0: y });
    else for (const [h, o] of [[0.5, 0.13], [0.8, 0.07]] as const) bx(W, [x - s * o, c.base - 0.3, z + o], [x + s * 0.42, c.base + (c.H - c.base) * h, z - 0.42], { v0: c.base });
  }
  // the ends of the floor and roof logs
  for (const f of [c.F.south, c.F.east, c.F.west]) for (let k = 1; k <= c.floors; k++) {
    const y = c.base + k * c.fh - (k === c.floors ? 0.16 : 0.08);
    for (const t of bays(f.len, 0.62, 0.3)) fbox(surf(c, POLE), f, t - 0.06, t + 0.06, y - 0.06, y + 0.06, 0, 0.2);
  }
}

/** The roof: a sunk earth deck behind a hand-shaped parapet, spouts, a ladder, food drying on mats, on some a little chamber. */
function terraceRoof(c: BCtx): void {
  const T = TERRACE, W = surf(c, c.wall), y = c.H, lip = y + T.parapet;
  flatRoof(c, DECK, c.wall, null, T.parapet, T.strip);
  for (const [x, z] of [[c.x0, c.z0], [c.x1 - 0.36, c.z0], [c.x0, c.z1 - 0.36], [c.x1 - 0.36, c.z1 - 0.36]] as const) box(W, [x - 0.05, lip - 0.05, z - 0.05], [x + 0.41, lip + T.corner, z + 0.41], { v0: c.base });
  c.roofTop = Math.max(c.roofTop, lip + T.corner);
  for (const t of [0.75, c.front.len - 0.75]) fbox(surf(c, POLE), c.front, t - 0.07, t + 0.07, y + 0.02, y + 0.12, -0.1, 0.4);
  const east = c.ch.tint % 2 === 1, room = terraceChamber(c.b), C = T.chamber;
  if (room) {
    const x0 = east ? c.x1 - C.w - 0.15 : c.x0 + 0.15, z0 = c.z0 + 0.1, z1 = z0 + C.d;
    box(W, [x0, y, z0], [x0 + C.w, y + C.h, z1], { v0: c.base });
    box(W, [x0 - 0.05, y + C.h - 0.05, z0 - 0.05], [x0 + C.w + 0.05, y + C.h + C.lip, z1 + 0.05], { v0: c.base });
    box(surf(c, DECK), [x0 + 0.14, y + C.h + C.lip - 0.02, z0 + 0.14], [x0 + C.w - 0.14, y + C.h + C.lip + 0.01, z1 - 0.14]);
    for (const t of [0.35, 0.95, 1.55]) box(surf(c, POLE), [x0 + t - 0.05, y + C.h - 0.2, z1], [x0 + t + 0.05, y + C.h - 0.1, z1 + 0.16]);
    adecal(c.K(c.b.litWindows ? 'openLit' : 'open'), [x0 + C.w / 2, y + 0.75, z1], [0, 0, 1], 'sa.win');
    c.roofTop = Math.max(c.roofTop, y + C.h + C.lip);
  }
  // mats with peppers, millet and fish drying; kept clear of the chamber
  const goods: Tint[] = [[1.35, 0.36, 0.22], [1.3, 0.98, 0.42], [0.86, 0.8, 0.74], [1.2, 0.7, 0.34]];
  const zc = Math.min(c.z1 - 0.95, (c.z0 + c.z1) / 2 + (room ? 0.7 : 0)), span = c.x1 - c.x0;
  const mix = c.b.x * 7 + c.b.z * 3;
  for (const [i, k] of (span >= 5 ? [0.24, 0.52, 0.78] : [0.3, 0.7]).entries()) {
    if ((i + mix) % 3 === 2) continue;
    const x = c.x0 + span * k, z = zc + (i % 2 ? 0.12 : -0.08);
    box(surf(c, MAT), [x - 0.52, y, z - 0.38], [x + 0.52, y + 0.03, z + 0.38]);
    box(surf(c, { mat: 'daub', tint: goods[(i + mix) % 4] }), [x - 0.4, y + 0.03, z - 0.27], [x + 0.4, y + 0.07, z + 0.27]);
  }
  pots(c, east ? c.x0 + 0.6 : c.x1 - 0.6, c.z0 + 0.6, c.b.variant + 31);
  // the ladder up from the lane, on a side with nothing built against it
  for (const [f, x] of [[c.F.east, c.x1], [c.F.west, c.x0 - 1]] as const) {
    const zz = Math.floor((c.z0 + c.z1) / 2);
    if (c.P.buildingAt(x, zz) || c.P.buildingAt(x, zz - 1) || c.P.cell(x, zz) === 'water' || c.floors > 1) continue;
    const mid = f.len / 2, L = surf(c, POLE), N = 7, hh = lip + 0.45 - c.base;
    for (let i = 0; i < N; i++) {
      const a = i / N, b = (i + 1) / N, d = 0.62 - 0.5 * (a + b) / 2;
      for (const s of [-0.2, 0.2]) fbox(L, f, mid + s - 0.035, mid + s + 0.035, c.base + hh * a, c.base + hh * b, d - 0.05, d + 0.05);
      if (i) fbox(L, f, mid - 0.2, mid + 0.2, c.base + hh * a - 0.03, c.base + hh * a + 0.03, 0.62 - 0.5 * a - 0.03, 0.62 - 0.5 * a + 0.03);
    }
    break;
  }
}

// ---------------- shell ----------------
const shell: Part = (c) => {
  if (c.b.kind === 'shipyard') {
    // a canoe shed: open front and sides, ribbed back wall
    const top = c.H;
    fbox(surf(c, RIB), c.F.north, 0, c.F.north.len, c.base - 0.3, top, 0, 0.1, { v0: c.base });
    for (const [x, z] of [[c.x0 + 0.12, c.z1 - 0.12], [c.x1 - 0.12, c.z1 - 0.12], [c.x0 + 0.12, (c.z0 + c.z1) / 2], [c.x1 - 0.12, (c.z0 + c.z1) / 2], [(c.x0 + c.x1) / 2, c.z1 - 0.12]] as const) pole(c.K, x, z, c.base - 0.1, top, 0.09);
    return;
  }
  if (isCompound(c) || isRound(c) || isOpen(c)) return;
  if (isTerrace(c)) return terraceShell(c);
  if (isRaised(c)) {
    // a storehouse on stilts, out of the damp and the rats' reach
    const lift = 0.7;
    for (const x of [c.x0 + 0.15, (c.x0 + c.x1) / 2, c.x1 - 0.15]) for (const z of [c.z0 + 0.15, c.z1 - 0.15]) pole(c.K, x, z, c.base - 0.2, c.base + lift, 0.09);
    box(surf(c, POLE), [c.x0 - 0.05, c.base + lift - 0.12, c.z0 - 0.05], [c.x1 + 0.05, c.base + lift, c.z1 + 0.05], { skip: { bottom: false } });
    const save = c.base;
    c.base = save + lift;
    walls(c, c.H);
    c.base = save;
    // a notched-log ladder up to the door
    const f = c.doorF;
    const a = fp(f, c.doorT - 0.12, c.base, 0.75);
    const b = fp(f, c.doorT + 0.12, c.base + lift, 0.05);
    bx(surf(c, POLE), [Math.min(a[0], b[0]), c.base, Math.min(a[2], b[2])], [Math.max(a[0], b[0]), c.base + 0.12, Math.max(a[2], b[2])]);
    for (let k = 1; k <= 3; k++) {
      const p = fp(f, c.doorT, c.base + (k * lift) / 4, 0.75 - (k * 0.7) / 4);
      box(surf(c, POLE), [p[0] - 0.15, p[1] - 0.04, p[2] - 0.05], [p[0] + 0.15, p[1], p[2] + 0.05]);
    }
    return;
  }
  walls(c, c.H);
  box(surf(c, { mat: c.wall.mat, tint: mul(c.wall.tint, 0.7) }), [c.x0 - 0.04, c.base - 0.3, c.z0 - 0.04], [c.x1 + 0.04, c.base + 0.28, c.z1 + 0.04], { v0: c.base });
  // daub walls show their frame poles at the corners
  if (c.wall.mat === 'daub') for (const [x, z] of [[c.x0, c.z1], [c.x1, c.z1], [c.x0, c.z0], [c.x1, c.z0]] as const) pole(c.K, x, z, c.base - 0.1, c.H, 0.07);
};

// ---------------- openings ----------------
const openings: Part = (c) => {
  if (c.b.kind === 'shipyard' || isCompound(c) || isRound(c) || isOpen(c)) return;
  const lift = isRaised(c) ? 0.7 : 0;
  const dt = c.doorT;
  doorAt(c, c.doorF, dt, { id: 'sa.door', frame: POLE, pad: 0.05, ...(lift ? {} : { step: { mat: 'daub', tint: MUD } }) });
  if (lift) {
    // the door decal sits at base level in doorAt; lift a second one onto the platform
    adecal(c.K('open'), fp(c.doorF, dt, c.base + lift + 14 / 16, 0.12), c.doorF.n, 'sa.door');
  }
  for (const f of [c.F.south, c.F.east, c.F.west]) {
    const cols = bays(f.len, c.ch.rhythm ? 2.0 : 2.8, 0.7);
    if (f === c.front) c.cols = cols;
    for (let k = 0; k < c.floors; k++)
      for (const [i, t] of cols.entries()) {
        if (f === c.doorF && k === 0 && Math.abs(t - dt) < 1.1) continue;
        if (i % 2 === 1 || (f !== c.front && c.r() < 0.5)) continue;
        windowAt(c, f, t, c.base + lift + k * c.fh + 1.45, { id: 'sa.win', lit: c.b.litWindows && c.r() < 0.7, frame: POLE, pad: 0.03 });
      }
  }
  if (c.b.kind === 'shop' || c.b.kind === 'tavern') for (const t of bays(c.front.len, 1.7, 0.4)) if (!(c.doorF === c.front && Math.abs(t - dt) < 1.0)) windowAt(c, c.front, t, c.base + 1.0, { id: 'shop.window', lit: c.b.litWindows, frame: POLE, pad: 0.05 });
};

// ---------------- roofs ----------------
function rectRoof(c: BCtx, form: 'gable' | 'hip' | 'shed', pitch: number): void {
  pitched(c, { form, pitch, over: c.feats.has('crenellated') ? -0.2 : EAVE, tile: THATCH, under: POLE, endWall: c.wall.mat === 'palisade' ? RIB : c.wall, ridgeCap: true });
}
function roundOrOpen(c: BCtx, form: 'gable' | 'hip' | 'cone'): boolean {
  if (isCompound(c)) return true;
  const w = c.x1 - c.x0;
  const d = c.z1 - c.z0;
  if (isRound(c)) {
    const r = Math.min(w, d) / 2 - 0.12;
    const cx = (c.x0 + c.x1) / 2;
    const cz = (c.z0 + c.z1) / 2;
    if (c.b.kind === 'landmark') {
      // the great palaver house: a ring of posts on a raised earth floor, a low ring wall, a big cone
      box(surf(c, { mat: 'daub', tint: MUD }), [cx - r, c.base - 0.3, cz - r], [cx + r, c.base + 0.15, cz + r]);
      ring(surf(c, c.wall), cx, cz, c.base, c.base + 0.75, r - 0.05, 14);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        pole(c.K, cx + Math.cos(a) * r, cz + Math.sin(a) * r, c.base, c.H, 0.08);
      }
      const R = r + EAVE;
      c.roofTop = Math.max(c.roofTop, cone(surf(c, THATCH), surf(c, POLE), cx, cz, c.H - EAVE * PITCH * 0.6, R, R * PITCH) + 0.1);
      return true;
    }
    c.roofTop = Math.max(c.roofTop, roundHouse(c, cx, cz, r, c.H, c.wall));
    return true;
  }
  if (isOpen(c)) {
    // posts round the edge, a low screen on the guild's palaver house
    const n = (len: number) => Math.max(2, Math.round(len / 1.6) + 1);
    for (const f of Object.values(c.F)) for (let i = 0; i < n(f.len); i++) {
      const q = fp(f, 0.12 + (i * (f.len - 0.24)) / (n(f.len) - 1), 0, -0.12);
      pole(c.K, q[0], q[2], c.base - 0.1, c.H, 0.08);
    }
    if (c.b.kind === 'guild') for (const f of [c.F.east, c.F.west, c.F.north]) fbox(surf(c, RIB), f, 0.1, f.len - 0.1, c.base - 0.2, c.base + 0.8, -0.16, -0.08);
    // a beaten earth floor raised a little
    box(surf(c, { mat: 'daub', tint: MUD }), [c.x0 + 0.05, c.base - 0.3, c.z0 + 0.05], [c.x1 - 0.05, c.base + 0.12, c.z1 - 0.05]);
    if (form === 'cone') {
      const r = Math.min(w, d) / 2;
      c.roofTop = Math.max(c.roofTop, cone(surf(c, THATCH), surf(c, POLE), (c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2, c.H - 0.1, r + EAVE, (r + EAVE) * PITCH));
    } else pitched(c, { form, pitch: PITCH, over: EAVE, tile: THATCH, under: POLE, endWall: null, ridgeCap: true });
    return true;
  }
  return false;
}

const roof: StyleParts['roof'] = {
  gable: (c) => {
    if (roundOrOpen(c, 'gable')) return;
    rectRoof(c, 'gable', PITCH);
  },
  hip: (c) => {
    if (roundOrOpen(c, 'hip')) return;
    rectRoof(c, 'hip', PITCH);
  },
  shed: (c) => {
    if (roundOrOpen(c, 'hip')) return;
    rectRoof(c, 'shed', SHED);
  },
  // villages have no flat roofs: a low thatched hip, unless the town house is asked for
  flat: (c) => {
    if (roundOrOpen(c, 'hip')) return;
    if (isTerrace(c)) return terraceRoof(c);
    rectRoof(c, 'hip', LOW);
  },
  // no domes: a cone over the footprint's inscribed circle (round houses get it anyway)
  dome: (c) => {
    if (roundOrOpen(c, 'cone')) return;
    const w = c.x1 - c.x0;
    const d = c.z1 - c.z0;
    const r = Math.min(w, d) / 2 + EAVE;
    // a square house under a conical roof: the corners stick out under the eave as in many coast houses
    c.roofTop = Math.max(c.roofTop, cone(surf(c, THATCH), surf(c, POLE), (c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2, c.H - 0.05, Math.hypot(w, d) / 2 + 0.1, r * PITCH));
  },
};

// ---------------- features ----------------
const features: StyleParts['features'] = {
  arcade: (c) => {
    if (isCompound(c) || isRound(c) || isOpen(c)) return;
    shade(c, c.front, 0.1, c.front.len - 0.1, shadeY(c), 1.0, 0.42);
  },
  balcony: (c) => {
    if (c.floors < 2 || isCompound(c) || isRound(c) || isOpen(c)) return;
    // a loft platform with a rail across the front, reached from inside
    const f = c.front;
    const y = c.base + c.fh;
    fbox(surf(c, POLE), f, 0.3, f.len - 0.3, y - 0.1, y, 0, 0.7, { skip: { bottom: false } });
    fbox(surf(c, RIB), f, 0.3, f.len - 0.3, y, y + 0.7, 0.62, 0.7);
    for (const t of [0.35, f.len - 0.35]) {
      const q = fp(f, t, 0, 0.66);
      pole(c.K, q[0], q[2], c.base - 0.1, y, 0.05);
    }
  },
  belltower: (c) => {
    if (isCompound(c) && !isShrine(c)) return;
    // a frame beside the door: a bell for the chapel, a slit drum for everyone else
    const f = c.front;
    const t = Math.min(f.len - 0.3, (c.doorF === f ? c.doorT : f.len / 2) + 1.3);
    const a = fp(f, t - 0.35, 0, 0.45);
    const b = fp(f, t + 0.35, 0, 0.45);
    for (const p of [a, b]) pole(c.K, p[0], p[2], c.base - 0.1, c.base + 2.2, 0.06);
    bx(surf(c, POLE), [Math.min(a[0], b[0]) - 0.06, c.base + 2.1, Math.min(a[2], b[2]) - 0.06], [Math.max(a[0], b[0]) + 0.06, c.base + 2.22, Math.max(a[2], b[2]) + 0.06]);
    const m = fp(f, t, 0, 0.45);
    if (isChapel(c)) cylinder(c.K('iron', [1.5, 1.15, 0.6]), c.K('iron', [1.5, 1.15, 0.6]), m[0], m[2], c.base + 1.7, c.base + 2.05, 0.16, 8);
    else cylinder(surf(c, POLE), surf(c, POLE), m[0], m[2], c.base + 0.9, c.base + 1.5, 0.22, 8);
    c.roofTop = Math.max(c.roofTop, c.base + 2.22);
  },
  crenellated: (c) => {
    if (isCompound(c) || isRound(c) || isOpen(c)) return;
    if (isTerrace(c)) return crenellate(c, c.wall, 'rounded', 0, TERRACE.merlon, 0.4);
    // a crown of sharpened stakes round the wall top
    for (const f of Object.values(c.F)) fenceRun(c, { ...f, a: fp(f, 0, 0, 0.1) } as Face, 0, f.len, c.H - c.base + 0.45, STAKES);
    c.roofTop = Math.max(c.roofTop, c.H + 0.7);
  },
  chimney: (c) => {
    if (isCompound(c) || isOpen(c)) return;
    const R = c.ridge;
    if (!R) return;
    // a smoke gap under a raised thatch hood on the ridge
    const cx = R.alongX ? R.a0 + (R.a1 - R.a0) * 0.3 : R.cm;
    const cz = R.alongX ? R.cm : R.a0 + (R.a1 - R.a0) * 0.3;
    const rect = { x0: cx - 0.4, x1: cx + 0.4, z0: cz - 0.4, z1: cz + 0.4, H: R.y + 0.25 };
    for (const [x, z] of [[rect.x0 + 0.1, rect.z0 + 0.1], [rect.x1 - 0.1, rect.z1 - 0.1], [rect.x0 + 0.1, rect.z1 - 0.1], [rect.x1 - 0.1, rect.z0 + 0.1]] as const) pole(c.K, x, z, R.y - 0.4, rect.H, 0.03);
    pitched(c, { form: 'hip', pitch: PITCH, over: 0.12, tile: THATCH, under: POLE, rect, endWall: null, ridgeCap: false });
    c.roofTop = Math.max(c.roofTop, rect.H + 0.52 * PITCH);
  },
  sign: (c) => {
    if (isCompound(c) || isRound(c) || isOpen(c)) return;
    hangingSign(c, SIGN_ICON[c.b.kind] ?? 'shop', POLE);
  },
};

// ---------------- kinds ----------------
/** The chief's (mani's) compound: stake palisade on the footprint edge, a framed gateway, a large
 *  rectangular house at the back, round houses either side, a palaver shade in the yard. */
function chiefCompound(c: BCtx): void {
  const H = 1.9;
  for (const f of Object.values(c.F)) {
    if (f === c.doorF) {
      fenceRun(c, f, 0, c.doorT - 0.8, H, STAKES);
      fenceRun(c, f, c.doorT + 0.8, f.len, H, STAKES);
    } else fenceRun(c, f, 0, f.len, H, STAKES);
  }
  gateway(c, c.doorF, c.doorT, H);
  const w = c.x1 - c.x0;
  const d = c.z1 - c.z0;
  // the great house: plastered with kaolin, a painted band, steep hip thatch
  const hw = Math.min(2.2, w * 0.3);
  const R = { x0: (c.x0 + c.x1) / 2 - hw, x1: (c.x0 + c.x1) / 2 + hw, z0: c.z0 + 0.4, z1: c.z0 + 0.4 + Math.min(2.4, d * 0.4), H: c.base + c.fh };
  box(surf(c, { mat: 'daub', tint: KAOLIN }), [R.x0, c.base - 0.3, R.z0], [R.x1, R.H, R.z1], { v0: c.base });
  for (const t of [0.5, (R.x1 - R.x0) / 2, R.x1 - R.x0 - 0.5]) adecal(c.K('ornament'), [R.x0 + t, c.base + 1.4, R.z1 + 0.01], [0, 0, 1], 'sa.paint');
  adecal(c.K('open'), [(R.x0 + R.x1) / 2, c.base + 14 / 16, R.z1 + 0.012], [0, 0, 1], 'sa.door');
  pitched(c, { form: 'hip', pitch: PITCH, over: EAVE, tile: THATCH, under: POLE, rect: R, endWall: null, ridgeCap: true });
  c.roofTop = Math.max(c.roofTop, R.H + ((R.z1 - R.z0) / 2 + EAVE) * PITCH);
  // two round houses in the front corners of the yard
  const r = Math.min(0.85, d * 0.15);
  for (const s of [-1, 1]) {
    const cx = s < 0 ? c.x0 + r + 0.45 : c.x1 - r - 0.45;
    const cz = R.z1 + r + 0.6;
    if (cz + r > c.z1 - 0.4) continue;
    c.roofTop = Math.max(c.roofTop, roundHouse(c, cx, cz, r, c.base + 2.0, { mat: 'daub', tint: RED_EARTH }));
  }
  pots(c, (c.x0 + c.x1) / 2 + 1.0, c.z1 - 0.9, 3);
}

/** A shrine behind a woven screen: a small round house with painted walls, a carved post, offering pots. */
function shrine(c: BCtx): void {
  for (const f of Object.values(c.F)) {
    if (f === c.doorF) {
      fenceRun(c, f, 0, c.doorT - 0.7, 1.4, MAT);
      fenceRun(c, f, c.doorT + 0.7, f.len, 1.4, MAT);
    } else fenceRun(c, f, 0, f.len, 1.4, MAT);
  }
  const w = c.x1 - c.x0;
  const d = c.z1 - c.z0;
  const r = Math.max(0.8, Math.min(1.4, Math.min(w, d) * 0.25));
  const cx = (c.x0 + c.x1) / 2;
  const cz = c.z0 + r + 0.5;
  const top = roundHouse(c, cx, cz, r, c.base + Math.min(c.fh, 2.4), { mat: 'daub', tint: KAOLIN });
  for (const a of [Math.PI / 2 - 0.6, Math.PI / 2 + 0.6]) adecal(c.K('ornament'), [cx + Math.cos(a) * (r + 0.01), c.base + 1.3, cz + Math.sin(a) * (r + 0.01)], [Math.cos(a), 0, Math.sin(a)], 'sa.paint');
  c.roofTop = Math.max(c.roofTop, top);
  // carved post with a head, in front of the shrine
  const px = cx + Math.min(1.2, w * 0.25);
  const pz = Math.min(c.z1 - 0.6, cz + r + 1.0);
  const W = surf(c, POLE);
  box(W, [px - 0.12, c.base - 0.1, pz - 0.12], [px + 0.12, c.base + 1.5, pz + 0.12]);
  cylinder(W, W, px, pz, c.base + 1.5, c.base + 1.85, 0.16, 8);
  adecal(c.K('ornament'), [px, c.base + 1.0, pz + 0.13], [0, 0, 1], 'sa.paint');
  pots(c, cx - 0.8, pz, 11);
}

/** A thatched mission chapel: long daub hall, door in the south gable, a timber cross on the ridge end. */
function chapelDress(c: BCtx): void {
  const R = c.ridge;
  if (!R) return;
  const x = R.alongX ? R.a1 : R.cm;
  const z = R.alongX ? R.cm : R.a1;
  const T = surf(c, POLE);
  box(T, [x - 0.04, R.y - 0.1, z - 0.04], [x + 0.04, R.y + 1.0, z + 0.04]);
  box(T, [x - 0.3, R.y + 0.6, z - 0.04], [x + 0.3, R.y + 0.68, z + 0.04]);
  c.roofTop = Math.max(c.roofTop, R.y + 1.0);
}

// ---------------- the Slave Coast about 1700 ----------------
const PALE_EARTH: Tint = [1.06, 0.84, 0.6];
/** the red earth the forts were raised in */
const LATERITE: Tint = [1.02, 0.63, 0.41];
/** beaten ground over the plot, `k` in from its edges (negative = a little past them) */
const yardFloor = (c: BCtx, tint: Tint, k: number) => surf(c, { mat: 'daub', tint }).quadW([c.x0 + k, c.base + 0.02, c.z1 - k], [c.x1 - k, c.base + 0.02, c.z1 - k], [c.x1 - k, c.base + 0.02, c.z0 + k], [c.x0 + k, c.base + 0.02, c.z0 + k], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0], [0.9, 0.9, 0.82, 0.82]);

function buildCoast(c: BCtx, form: SahelForm): void {
  const list = sahelPieces(c.b, form, c.base), earth: Surface = form === 'fort' ? { mat: 'daub', tint: c.b.wall === 'whitewash' ? LATERITE : mul(LATERITE, 0.88) } : c.wall;
  const dark = (s: Surface, k = 0.72) => surf(c, { mat: s.mat, tint: mul(s.tint, k) }), T = surf(c, THATCH), lit = c.b.litWindows;
  drawPieces(c, list.filter((m) => m.role !== 'cone' && m.role !== 'hood'), { earth, bastion: earth, house: c.wall, thatch: THATCH, 'thatch-end': c.wall, shade: THATCH, bench: { mat: 'daub', tint: mul(RED_EARTH, 0.95) }, white: { mat: 'daub', tint: KAOLIN } }, POLE);
  if (form === 'python') return pythonTemple(c, list);
  // the round bastions leave the corners of the plot outside the wall
  yardFloor(c, PALE_EARTH, form === 'fort' ? 0.36 : 0);
  if (form === 'fort') fbox(surf(c, { mat: 'daub', tint: PALE_EARTH }), c.doorF, c.doorT - SAHEL_FORT.gap, c.doorT + SAHEL_FORT.gap, c.base - 0.1, c.base + 0.025, -0.4, 0);
  let n = 0;
  for (const m of list) {
    if (m.t === 'box' && m.role === 'earth') {
      // washed-out foot, and a strip of thatch along the top that keeps the rain off the earth
      box(dark(earth), [m.x0 - 0.04, c.base - 0.3, m.z0 - 0.04], [m.x1 + 0.04, c.base + 0.26, m.z1 + 0.04], { v0: c.base });
      box(T, [m.x0 - 0.07, m.y1 - 0.05, m.z0 - 0.07], [m.x1 + 0.07, m.y1 + 0.09, m.z1 + 0.07]);
    } else if (m.t === 'box' && m.role === 'house') {
      box(dark(c.wall), [m.x0 - 0.04, c.base - 0.3, m.z0 - 0.04], [m.x1 + 0.04, c.base + 0.28, m.z1 + 0.04], { v0: c.base });
      const F = facesOf(m.x0, m.z0, m.x1, m.z1), long = m.x1 - m.x0 >= m.z1 - m.z0, y = c.base + 14 / 16;
      const f = long ? F.south : m.x0 + m.x1 < c.x0 + c.x1 ? F.east : F.west, sides = long ? [f] : [f, F.south], fort = form === 'fort';
      for (const s of sides) {
        if (s.len < 1.3) continue;
        const k = s === f ? Math.max(1, Math.round(s.len / (fort ? 3.2 : 2.3))) : 1;
        for (let i = 0; i < k; i++) {
          const t = ((i + 0.5) * s.len) / k;
          if (s === f) { adecal(c.K('open'), fp(s, t, y, 0.012), s.n, 'sa.door'); for (const e of [-1, 1]) if (s.len / k > 2.2) windowAt(c, s, t + e * Math.min(1.05, (s.len / k) * 0.36), c.base + 1.35, { id: 'sa.win', lit, frame: POLE, pad: 0.04, shutters: fort ? [0.4, 0.62, 0.5] : null }); }
          else windowAt(c, s, t, c.base + 1.35, { id: 'sa.win', lit, frame: POLE, pad: 0.04 });
          if (!fort && s === f && (i + n) % 2) adecal(c.K('ornament'), fp(s, t + 0.95, c.base + 1.35, 0.012), s.n, 'sa.paint');
        }
      }
      n++;
    } else if (m.t === 'roof' && m.role === 'shade') {
      const k = Math.max(2, Math.round((m.x1 - m.x0) / 1.5) + 1);
      for (let i = 0; i < k; i++) pole(c.K, m.x0 + 0.1 + (i * (m.x1 - m.x0 - 0.2)) / (k - 1), m.z1 - 0.1, c.base, m.y0 + 0.02);
    } else if (m.t === 'drum' && m.role === 'bastion') {
      // a parapet open where the gun looks out, a small ship's gun on a block
      const s = m.z > (c.z0 + c.z1) / 2 ? 1 : -1, mid = (s * Math.PI) / 2, gap = Math.min(0.4, 0.26 / m.r1), y = m.y1;
      arcBlock(surf(c, earth), m.x, m.z, y - 0.02, y + 0.34, m.r1 - 0.2, m.r1 - 0.01, mid + gap, mid + Math.PI * 2 - gap, 16);
      ring(dark(earth), m.x, m.z, c.base - 0.3, c.base + 0.3, m.r0 + 0.03, 16);
      const I = c.K('iron', [0.62, 0.62, 0.66]), a = m.z + s * (m.r1 - 0.72), b = m.z + s * (m.r1 + 0.26);
      bx(I, [m.x - 0.075, y + 0.14, a], [m.x + 0.075, y + 0.29, b]);
      bx(surf(c, POLE), [m.x - 0.15, y, a - s * 0.05], [m.x + 0.15, y + 0.14, m.z + s * (m.r1 - 0.22)]);
    }
  }
  gateway(c, c.doorF, c.doorT, form === 'fort' ? SAHEL_FORT.wall : 1.75);
  const f = c.doorF, cx = (c.x0 + c.x1) / 2, big = Math.min(c.x1 - c.x0, c.z1 - c.z0) >= 6;
  if (form === 'fort') {
    // plank leaves standing open, the company's flag in the yard
    for (const s of [-1, 1]) fbox(surf(c, POLE), f, c.doorT + s * 0.72 - 0.05, c.doorT + s * 0.72 + 0.05, c.base, c.base + 1.5, -1.05, -0.4);
    flagpole(c, cx - (big ? 1.7 : 0.5), c.z1 - (big ? 2.2 : 0.9), c.base, 5.6, c.P.port.flag, POLE);
    if (big) { barrel(c, cx + 1.7, c.z1 - 1.3); barrel(c, cx + 2.15, c.z1 - 1.05); pots(c, c.x1 - 2.6, c.z1 - 2.4, 9); }
  } else if (big) {
    pots(c, cx + 1.1, c.z1 - 1.5, 3);
    box(surf(c, MAT), [cx - 1.5, c.base + 0.02, c.z1 - 2.5], [cx - 0.5, c.base + 0.05, c.z1 - 1.7]);
  }
}
const barrel = (c: BCtx, x: number, z: number) => cylinder(c.K('barrelSide'), c.K('barrelLid'), x, z, c.base, c.base + 0.75, BARREL_R, 12, 'decal', 0.75);

/** The python temple of Ouidah: white round wall, tall cone of thatch, the snakes painted either side of the door. The plot in front is left free for its tree. */
function pythonTemple(c: BCtx, list: ReturnType<typeof sahelPieces>): void {
  const wall = list.find((m) => m.role === 'white'), top = list.find((m) => m.role === 'cone');
  if (!wall || wall.t !== 'drum' || !top || top.t !== 'drum') return;
  const { x, z, r0: r } = wall, S = c.K('daub', [0.36, 0.24, 0.17]), R = c.K('daub', mul(RED_EARTH, 0.95)), y0 = c.base;
  yardFloor(c, [0.9, 0.68, 0.45], -0.04);
  const apex = cone(surf(c, THATCH), surf(c, POLE), x, z, top.y0, top.r0, top.y1 - top.y0);
  cylinder(surf(c, THATCH), null, x, z, apex - 0.5, apex - 0.02, 0.16, 8);
  cylinder(c.K('daub', KAOLIN), c.K('daub', KAOLIN), x, z, apex - 0.06, apex + 0.16, 0.12, 8);
  c.roofTop = Math.max(c.roofTop, apex + 0.16);
  // red bands at the foot and under the eave
  for (const [a, b] of [[0.24, 0.42], [wall.y1 - y0 - 0.42, wall.y1 - y0 - 0.32]]) ring(R, x, z, y0 + a, y0 + b, r + 0.015, 16, false, Math.PI / 16);
  // a flat place on the curve for the door, with a low sill
  const half = 0.62, dz = z + r * Math.cos(0.36) - 0.12;
  box(c.K('daub', KAOLIN), [x - half, y0 - 0.1, dz], [x + half, y0 + 1.95, z + r + 0.06], { v0: y0 });
  for (const s of [-1, 1]) box(surf(c, POLE), [x + s * 0.56 - 0.05, y0, z + r + 0.02], [x + s * 0.56 + 0.05, y0 + 1.9, z + r + 0.11]);
  box(surf(c, POLE), [x - 0.66, y0 + 1.84, z + r + 0.02], [x + 0.66, y0 + 1.94, z + r + 0.13]);
  adecal(c.K('open'), [x, y0 + 14 / 16, z + r + 0.062], [0, 0, 1], 'sa.door');
  box(R, [x - 0.62, y0 - 0.1, z + r + 0.06], [x + 0.62, y0 + 0.14, z + r + 0.62]);
  // two snakes, heads toward the door
  const N = 30, O = c.K('daub', [0.8, 0.5, 0.2]), k = r + 0.03, at = (a: number, y: number): [number, number, number] => [x + Math.cos(a) * k, y, z + Math.sin(a) * k];
  for (const s of [-1, 1]) for (let i = 0; i < N; i++) {
    const g = (j: number): [number, number] => [Math.PI / 2 + s * (0.72 / Math.max(1, r) + (j / N) * 1.25), y0 + 0.9 + 0.17 * Math.sin((j / N) * Math.PI * 5) * Math.min(1, (N - j) / 5 + 0.4)];
    const [a, ya] = g(i), [b, yb] = g(i + 1), w = i < 2 ? 0.12 : 0.045 + 0.045 * (1 - i / N), m = (a + b) / 2;
    (i % 5 === 3 ? O : S).quad(at(a, ya - w), at(b, yb - w), at(b, yb + w), at(a, ya + w), [[0, 0], [0.2, 0], [0.2, 0.2], [0, 0.2]], [Math.cos(m), 0, Math.sin(m)]);
  }
  pots(c, x - 0.92, Math.min(c.z1 - 0.3, z + r + 0.35), 11);
}

const kinds: StyleParts['kinds'] = {
  house: (c) => {
    if (isRound(c)) return;
    if (c.ch.rhythm && c.floors === 1 && !isTerrace(c) && !c.feats.has('arcade')) shade(c, c.front, 0.15, c.front.len - 0.15, c.H + 0.02, 0.85, 0.36);
  },
  warehouse: (c) => {
    const p = fp(c.front, c.front.len - 0.5, 0, 0.5);
    pots(c, p[0], p[2], 5);
  },
  market: (c) => {
    // mats and pots under the open roof
    for (const [i, t] of bays(c.front.len, 1.4, 0.7).entries())
      for (const dz of [0.9, (c.z1 - c.z0) - 1.0]) {
        const p: [number, number, number] = [c.x0 + t, c.base, c.z0 + dz];
        if ((i + Math.round(dz)) % 2) pots(c, p[0], p[2], 21 + i);
        else surf(c, MAT).quadW([p[0] - 0.45, c.base + 0.14, p[2] + 0.35], [p[0] + 0.45, c.base + 0.14, p[2] + 0.35], [p[0] + 0.45, c.base + 0.14, p[2] - 0.35], [p[0] - 0.45, c.base + 0.14, p[2] - 0.35], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
      }
  },
  tavern: (c) => {
    // a palm-wine house: a shade in front, pots by the door
    if (!c.feats.has('arcade')) shade(c, c.front, 0.15, c.front.len - 0.15, shadeY(c), 0.95, 0.4);
    const p = fp(c.front, Math.min(c.front.len - 0.4, c.doorT + 1.4), 0, 0.5);
    pots(c, p[0], p[2], 7);
  },
  shipyard: (c) => {
    // a dugout canoe being hollowed from a log on two trestles
    const cz = Math.max((c.z0 + c.z1) / 2, c.z1 - 1.2);
    const xa = c.x0 + 0.9;
    const xb = c.x1 - 0.9;
    for (const x of [xa + 0.4, xb - 0.4]) box(surf(c, POLE), [x - 0.08, c.base, cz - 0.4], [x + 0.08, c.base + 0.5, cz + 0.4]);
    const L = c.K('wood', [0.45, 0.3, 0.19]);
    box(L, [xa, c.base + 0.5, cz - 0.32], [xb, c.base + 0.95, cz - 0.2]);
    box(L, [xa, c.base + 0.5, cz + 0.2], [xb, c.base + 0.95, cz + 0.32]);
    box(L, [xa, c.base + 0.45, cz - 0.32], [xb, c.base + 0.55, cz + 0.32]);
    box(L, [xb, c.base + 0.5, cz - 0.2], [xb + 0.35, c.base + 0.85, cz + 0.2]);
    box(L, [xa - 0.35, c.base + 0.5, cz - 0.2], [xa, c.base + 0.85, cz + 0.2]);
    timberStack(c, c.F.east, c.F.east.len / 2);
  },
  harbor: (c) => {
    // the chief's toll post at the landing: his raffia-cloth banner on a pole
    if (c.ridge) flagpole(c, c.ridge.alongX ? (c.ridge.a0 + c.ridge.a1) / 2 : c.ridge.cm, c.ridge.alongX ? c.ridge.cm : (c.ridge.a0 + c.ridge.a1) / 2, c.ridge.y - 0.2, 2.2, 'flag.sa', POLE);
    else flagpole(c, c.x0 + 0.6, c.z1 - 0.6, c.H, 2.6, 'flag.sa', POLE);
  },
  inn: (c) => {
    if (!c.feats.has('arcade')) shade(c, c.front, 0.1, c.front.len - 0.1, shadeY(c), 1.0, 0.42);
  },
  bank: (c) => {
    if (isRound(c)) wallDecal(c, c.front, c.front.len / 2, c.base + 1.6, 'sa.paint', 0.05);
  },
  shop: (c) => {
    if (!c.feats.has('arcade')) shade(c, c.front, 0.15, c.front.len - 0.15, shadeY(c), 0.9, 0.38);
  },
  guild: (c) => {
    // the palaver house: the chief's stool and a mat in the middle, a drum
    const cx = (c.x0 + c.x1) / 2;
    const cz = (c.z0 + c.z1) / 2;
    surf(c, MAT).quadW([cx - 0.9, c.base + 0.13, cz + 0.6], [cx + 0.9, c.base + 0.13, cz + 0.6], [cx + 0.9, c.base + 0.13, cz - 0.6], [cx - 0.9, c.base + 0.13, cz - 0.6], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
    cylinder(surf(c, POLE), surf(c, POLE), cx, c.z0 + 0.6, c.base + 0.12, c.base + 0.5, 0.2, 8);
  },
  palace: (c) => chiefCompound(c),
  temple: (c) => {
    if (isShrine(c)) shrine(c);
    else chapelDress(c);
  },
  // the great palaver house builds itself in its roof part (round) or as an open shelter
  landmark: () => {},
};

// ---------------- props ----------------
/** A torch post: a forked post carrying a clay fire-pot. */
function lantern(P: PortCtx, cx: number, cz: number, h: number): void {
  const T = P.K('wood', [0.56, 0.4, 0.26]);
  box(T, [cx - 0.07, h, cz - 0.07], [cx + 0.07, h + 1.7, cz + 0.07]);
  for (const s of [-1, 1]) box(T, [cx + s * 0.08 - 0.03, h + 1.6, cz - 0.03], [cx + s * 0.08 + 0.03, h + 1.9, cz + 0.03]);
  cylinder(P.K('daub', [0.95, 0.65, 0.5]), P.K('daub', [0.95, 0.65, 0.5]), cx, cz, h + 1.72, h + 1.88, 0.16, 8);
  const gl = 0.12;
  box(P.K('lanternGlass'), [cx - gl, h + 1.88, cz - gl], [cx + gl, h + 2.1, cz + gl], { uv: 'decal' });
  P.lanterns.push(new THREE.Vector3(cx, h + 2.0, cz));
}

function fountain(P: PortCtx, cx: number, cz: number, h: number): void {
  // no fountains: big water pots under a little thatched shade, a calabash on the rim
  const T = P.K('wood', [0.56, 0.4, 0.26]);
  for (const [x, z] of [[cx - 0.4, cz - 0.4], [cx + 0.4, cz - 0.4], [cx - 0.4, cz + 0.4], [cx + 0.4, cz + 0.4]] as const) box(T, [x - 0.04, h, z - 0.04], [x + 0.04, h + 1.7, z + 0.04]);
  const M = P.K('makuti', [1.02, 0.98, 0.9]);
  const y = h + 1.7;
  const r = 0.62;
  const apex: [number, number, number] = [cx, y + 0.55, cz];
  for (const [a, b, n] of [[[cx - r, cz + r], [cx + r, cz + r], [0, 0.8, 1]], [[cx + r, cz + r], [cx + r, cz - r], [1, 0.8, 0]], [[cx + r, cz - r], [cx - r, cz - r], [0, 0.8, -1]], [[cx - r, cz - r], [cx - r, cz + r], [-1, 0.8, 0]]] as const)
    M.tri([a[0], y, a[1]], [b[0], y, b[1]], apex, [[0, 0], [1.24, 0], [0.62, 0.8]], n as unknown as [number, number, number]);
  const C = P.K('daub', [0.95, 0.62, 0.46]);
  for (const [x, z, k] of [[cx - 0.18, cz, 0.42], [cx + 0.2, cz + 0.08, 0.36]] as const) {
    cylinder(C, C, x, z, h, h + k, 0.2, 10);
    disc(P.K('pool'), x, z, h + k - 0.03, 0.15, 10);
  }
}

function well(P: PortCtx, cx: number, cz: number, h: number): void {
  // a well curbed with logs, a forked post and a rope with a gourd
  const T = P.K('wood', [0.56, 0.4, 0.26]);
  const r = 0.4;
  for (const [a, b] of [[[cx - r, cz - r], [cx + r, cz - r + 0.14]], [[cx - r, cz + r - 0.14], [cx + r, cz + r]], [[cx - r, cz - r], [cx - r + 0.14, cz + r]], [[cx + r - 0.14, cz - r], [cx + r, cz + r]]] as const)
    box(T, [a[0], h - 0.1, a[1]], [b[0], h + 0.35, b[1]]);
  P.K('pool').quadW([cx - r + 0.14, h + 0.15, cz + r - 0.14], [cx + r - 0.14, h + 0.15, cz + r - 0.14], [cx + r - 0.14, h + 0.15, cz - r + 0.14], [cx - r + 0.14, h + 0.15, cz - r + 0.14], [1, 0, 0], [0, 0, -1], 0, 0, [0, 1, 0]);
  box(T, [cx + r + 0.02, h, cz - 0.05], [cx + r + 0.12, h + 1.5, cz + 0.05]);
  box(T, [cx - 0.05, h + 1.42, cz - 0.03], [cx + r + 0.12, h + 1.5, cz + 0.03]);
  box(P.K('wood', [0.78, 0.64, 0.42]), [cx - 0.01, h + 0.8, cz - 0.01], [cx + 0.01, h + 1.42, cz + 0.01]);
  cylinder(P.K('daub', [1.1, 0.9, 0.55]), P.K('daub', [1.1, 0.9, 0.55]), cx, cz, h + 0.6, h + 0.82, 0.1, 6);
}

/** Raised watch platform: four posts, a floor at 3.0 with a rail, a thatched cone (top 4.6, like the
 *  stone towers of the other kits, so the analysis heights hold). */
function watchPlatform(P: PortCtx, x: number, z: number, h: number): void {
  const cx = x + 0.5;
  const cz = z + 0.5;
  const T = P.K('wood', [0.56, 0.4, 0.26]);
  const e = 0.42;
  for (const [px, pz] of [[cx - e, cz - e], [cx + e, cz - e], [cx - e, cz + e], [cx + e, cz + e]] as const) box(T, [px - 0.07, h - 0.2, pz - 0.07], [px + 0.07, h + 3.6, pz + 0.07]);
  box(T, [cx - 0.55, h + 2.9, cz - 0.55], [cx + 0.55, h + 3.0, cz + 0.55], { skip: { bottom: false } });
  box(P.K('palisade'), [cx - 0.55, h + 3.0, cz + 0.5], [cx + 0.55, h + 3.45, cz + 0.55]);
  box(P.K('palisade'), [cx - 0.55, h + 3.0, cz - 0.55], [cx + 0.55, h + 3.45, cz - 0.5]);
  box(P.K('palisade'), [cx - 0.55, h + 3.0, cz - 0.5], [cx - 0.5, h + 3.45, cz + 0.5]);
  box(P.K('palisade'), [cx + 0.5, h + 3.0, cz - 0.5], [cx + 0.55, h + 3.45, cz + 0.5]);
  // a ladder on the town side (north) and braces
  for (let k = 1; k <= 5; k++) box(T, [cx - 0.2, h + k * 0.5, cz - e - 0.12], [cx + 0.2, h + k * 0.5 + 0.05, cz - e - 0.06]);
  cone(P.K('makuti', [1.02, 0.98, 0.9]), P.K('wood', [0.56, 0.4, 0.26]), cx, cz, h + 3.6, 0.8, 1.0, 10);
}

// ---------------- towers ----------------
/** Tower-proportioned building: a timber-framed palm-rib shaft; belltower = a tall thatched spire,
 *  crenellated = a palisade crown. */
function tower(c: BCtx, t: TowerPlan): void {
  const coast = sahelForm(c.b);
  if (coast) return buildCoast(c, coast);
  c.wall = c.wall.mat === 'daub' ? c.wall : RIB;
  walls(c, c.H);
  for (const [x, z] of [[c.x0, c.z1], [c.x1, c.z1], [c.x0, c.z0], [c.x1, c.z0]] as const) pole(c.K, x, z, c.base - 0.1, c.H, 0.09);
  doorAt(c, c.doorF, c.doorT, { id: 'sa.door', frame: POLE, pad: 0.05 });
  shaftSlits(c, c.floors, 'sa.win');
  if (t.crown !== 'belfry') {
    battlements(c, STAKES, 'pointed', THATCH, true);
    return;
  }
  spire(c, t, c.H, THATCH, POLE, 'ball');
}

/** the older parts stand aside for the Slave Coast forms, which are built in one go */
const older = (part: Part): Part => (c) => { if (!sahelForm(c.b)) part(c); };
const olderAll = <R extends Record<string, Part>>(r: R): R => Object.fromEntries(Object.entries(r).map(([k, p]) => [k, older(p)])) as R;

const parts: StyleParts = {
  surfaces(b: Building, ch) {
    if (sahelTerrace(b)) {
      // beaten earth in courses, washed or bare; stone is the coast's brown rubble in earth mortar
      const earth = (tint: Tint): Surface => ({ mat: 'adobe', tint });
      const wall: Record<Building['wall'], Surface> = {
        stone: { mat: 'coralRag', tint: ([[0.84, 0.68, 0.5], [0.78, 0.66, 0.53], [0.88, 0.7, 0.5], [0.76, 0.64, 0.5]] as Tint[])[ch.tint] },
        adobe: earth(([[0.86, 0.86, 0.8], [0.94, 0.88, 0.8], [0.8, 0.82, 0.76], [0.92, 0.94, 0.9]] as Tint[])[ch.tint]),
        brick: earth([0.96, 0.74, 0.62]),
        timber: earth([0.76, 0.74, 0.68]),
        plaster: { mat: 'daub', tint: ([[1.12, 1.0, 0.84], [1.1, 0.92, 0.72], [1.06, 1.0, 0.9], [1.14, 0.96, 0.76]] as Tint[])[ch.tint] },
        whitewash: { mat: 'daub', tint: KAOLIN },
      };
      return { wall: wall[b.wall], trim: POLE };
    }
    switch (b.wall) {
      case 'plaster':
        return { wall: { mat: 'daub', tint: [GREY, RED_EARTH, GREY, MUD][ch.tint] }, trim: POLE };
      case 'whitewash':
        return { wall: { mat: 'daub', tint: KAOLIN }, trim: POLE };
      case 'stone':
        return { wall: { mat: 'daub', tint: mul(RED_EARTH, 0.92) }, trim: POLE };
      case 'brick':
        return { wall: { mat: 'daub', tint: mul(RED_EARTH, 0.8) }, trim: POLE };
      case 'adobe':
        return { wall: { mat: 'daub', tint: MUD }, trim: POLE };
      case 'timber':
        return { wall: RIB, trim: POLE };
    }
  },
  kindFeatures: {},
  shell: (c) => {
    const coast = sahelForm(c.b);
    if (coast) buildCoast(c, coast);
    else shell(c);
  },
  openings: older(openings),
  roof: olderAll(roof),
  features: olderAll(features),
  kinds: olderAll(kinds),
  tower,
};

const FENCE: Surface = STAKES;

export const sahel: StyleKit = {
  id: 'sahel',
  parts,
  lantern,
  cityWall: (P, x, z, h) => curtainWall(P, x, z, h, FENCE, 'square'),
  tower: (P, x, z, h) => watchPlatform(P, x, z, h),
  fountain,
  well,
  jars: (P, cx, cz, h, seed) => jars(P, cx, cz, h, seed, [0.9, 0.62, 0.48]),
  balustrade: (P, x, z, h) => balustrade(P, x, z, h, { stone: POLE, infill: MAT }),
  gate: (P, x, z, h) =>
    gateArch(P, x, z, h, {
      mat: FENCE,
      trim: POLE,
      profile: 'segment',
      height: 4.2,
      merlon: 'pointed',
      dress: (P2, f, tc, hw, crown, h2, back) => {
        if (back) return;
        // two carved gate posts proud of the palisade
        const T = P2.K('wood', [0.56, 0.4, 0.26]);
        for (const s of [-1, 1]) fbox(T, f, tc + s * (hw + 0.12) - 0.09, tc + s * (hw + 0.12) + 0.09, h2 - 0.1, Math.min(crown + 0.6, h2 + 4.0), 0, 0.12);
      },
    }),
  stall: (P, cx, cz, h) => thatchStall(P, cx, cz, h),
  shipFlavor: 'forest',
  flag: 'flag.sa',
  treeSprite: (v) => treeOf(['broadleaf', 'oilpalm', 'banana', 'coconut', 'broadleaf', 'oilpalm'], v),
  country: 'grass',
  wildTrees: ['oilpalm', 'oilpalm', 'broadleaf', 'banana', 'coconut', 'kapok'],
};

/** materials this kit adds to a port (each one draw call per pass): daub, palmRib, palisade (+ makuti, mat shared) */
export const SAHEL_MATERIALS: readonly MatKey[] = ['daub', 'palmRib', 'palisade'];
