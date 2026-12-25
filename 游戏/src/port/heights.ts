// Building heights per style: one table of the numbers the style kits build with
// (src/port/build/styles/*.ts, src/port/build/common.ts) and a solid model built from it that the
// analysis (src/port/analyze.ts: hidden ground, door visibility, tallest building) reads cell by
// cell. Plain-node importable, no three.js.
//
// The model mirrors the kit pipeline (common.ts runBuilding): tower-proportioned buildings build
// their shaft + crown, everything else roof -> features (registry order) -> kind dressing, and each
// step adds solids (boxes, pitched roof planes, domes, cones, discs) with the kit's own numbers. A
// cell's top is the highest solid surface inside the cell's column, counting only pieces that cover
// at least MIN_TOP_AREA of the cell (a horizontal face counts whole, however it is triangulated):
// poles, flagstaffs, iron rods and the small facets round a narrow dome's apex fall below it and
// hide nothing; a cross arm (0.5 x 0.08), a flagstaff crossbar or the larger rings of a kalasam do
// reach it and count, as the built-geometry measure does (tools/kit-node/buildingTops.ts). Pieces
// outside the footprint (eave overhangs, battlement merlons on their corbels, porches, arcades,
// mihrab bays, spouts, the sahel stake crown) are not counted for the footprint cells.
//
// tests/heights-drift.test.ts builds every building kind x roof type (plus the height-changing
// features) per ready style with the real kit and checks this model against the built geometry,
// so the two cannot drift apart silently: a kit change that moves a roof fails that test until the
// table (or the kit) is fixed.
import type { Building, StyleId } from './layout.ts';
import { halfAt, isMill, sweep } from './northernShape.ts';
import { chineseFacets } from './heightsChinese.ts';
import { EN, enMasses, enPrepare } from './englishShape.ts';
import { SHAPES, type Mass, type Shape } from './shapes.ts';

/** a piece of geometry must cover at least this much of a cell (world units²) to set its top */
export const MIN_TOP_AREA = 0.03;

/**
 * Per-style numbers (world units; pitch = rise per unit of horizontal run). The numeric fields are
 * the table the model reads; feature and kind-crown numbers sit in buildingModel next to the step
 * that uses them, and the string fields only describe them (tests/heights-drift.test.ts checks the
 * whole model against the kits).
 */
export interface StyleHeights {
  /** gable / hip roofs */
  pitch: number;
  /** eave overhang of gable / hip (a crenellated building uses -0.24 inside its parapet in every kit) */
  over: number;
  shed: { pitch: number; over: number };
  /** flat roof: parapet height above the wall top, coping on top (0 = none), parapet strip depth */
  flat: { parapet: number; coping: number; strip: number };
  /** `crenellated`: parapet height on a pitched roof, merlon height (on the parapet or the flat roof's parapet top) */
  crenel: { parapet: number; merlon: number };
  /** kinds that get `crenellated` from the kit's kindFeatures (towers, parapets) */
  crenelKinds: readonly string[];
  /** a gable temple turns its ridge north-south (kit `prepare`) */
  templeRidgeZ: boolean;
  /** dome roof: radius = max(0.8, short side x radius) */
  dome:
    | { form: 'drum'; deck: number; coping: number; radius: number; drum: number; point: number; lantern: number }
    | { form: 'row'; deck: number; coping: number; radius: number; drum: number; point: number }
    | { form: 'mainDome'; deck: number; radius: number }
    | { form: 'pyramid'; flatParapet: number; coping: number; over: number }
    | { form: 'cone'; over: number };
  /** tower-proportioned buildings (common.ts towerPlan): belfry crown and battlement bartizans */
  tower: { crown: 'spire' | 'minaret'; belfryParapet: number; belfryCoping: number; bartizan: 'square' | 'round' };
  /** feature numbers (see the solids below for where each stands) */
  belltower: string;
  chimney: string;
  /** roof extras built by the variant's ornament bit on flat roofs */
  flatExtra: string;
  /** kind crowns (landmark / temple / palace) */
  kinds: string;
}

/** Styles with a dedicated kit and their numbers; any other style builds (and is measured) as iberian. */
export const STYLE_HEIGHTS = {
  iberian: {
    pitch: 0.46,
    over: 0.36,
    shed: { pitch: 0.36, over: 0.3 },
    flat: { parapet: 0.5, coping: 0.07, strip: 0.2 },
    crenel: { parapet: 0.45, merlon: 0.42 },
    crenelKinds: ['landmark'],
    templeRidgeZ: true,
    dome: { form: 'drum', deck: 0.4, coping: 0.07, radius: 0.36, drum: 1.02, point: 0, lantern: 0.35 },
    tower: { crown: 'spire', belfryParapet: 0.45, belfryCoping: 0.07, bartizan: 'round' },
    belltower: 'front corner tower 2x2 (1.6 under 4 wide) to max(roof, parapet) + 2.8, pyramid cap pitch 1.0',
    chimney: 'stack 0.5 x 0.42 to ridge (flat: parapet) + 1.15',
    flatExtra: 'ornament: belvedere 1.4 x 1.2 at the north-west, walls + 1.5, hip cap',
    kinds: 'landmark: corner bartizans to parapet + 0.7, cone 0.5 (+0.73); the houses of the Americas and Angola (iberianOverseas): Lima mud roof parapet 0.42, Recife pitch 1.0 behind a scrolled gable, their churches and low forts piece by piece in overseasMasses',
  },
  arabian: {
    pitch: 0.4,
    over: 0.16,
    shed: { pitch: 0.3, over: 0.14 },
    flat: { parapet: 0.55, coping: 0, strip: 0.22 },
    crenel: { parapet: 0.4, merlon: 0.5 },
    crenelKinds: ['landmark'],
    templeRidgeZ: false,
    dome: { form: 'mainDome', deck: 0.45, radius: 0.4 },
    tower: { crown: 'minaret', belfryParapet: 0.5, belfryCoping: 0, bartizan: 'square' },
    belltower: 'minaret 1.8 (1.5) at a front corner to max(roof, parapet) + 4.2, lantern + 1.35, pointed dome r 0.3 side',
    chimney: 'wind-catcher 0.75 at the back corner to max(parapet, ridge) + 1.8',
    flatExtra: 'ornament: roof room (menzah) to walls + 1.9, + small dome or + 0.35. Roof tile "slate" = Cairo and "glazed" = Tunis are drawn and measured from arabianPieces, not from this row',
    kinds: 'temple: square drum + pointed dome r max(0.7, 0.3 short side) at the north end; landmark: 1x1 corner towers to parapet + 1.4, a square tower of roof tile "plastered" is the round gun tower (DRUM); palace: crenellated',
  },
  swahili: {
    pitch: 0.46,
    over: 0.45,
    shed: { pitch: 0.36, over: 0.4 },
    flat: { parapet: 0.5, coping: 0.07, strip: 0.2 },
    crenel: { parapet: 0.45, merlon: 0.42 },
    crenelKinds: ['landmark'],
    templeRidgeZ: true,
    dome: { form: 'row', deck: 0.4, coping: 0.07, radius: 0.36, drum: 1.02, point: 0.15 },
    tower: { crown: 'spire', belfryParapet: 0.45, belfryCoping: 0.07, bartizan: 'square' },
    belltower: 'round stair turret r 0.55 at a back corner to max(parapet, ridge) + 2.2, lime dome',
    chimney: 'ridge hood (ridge + 0.59), on a flat roof the thatched roof shelter',
    flatExtra: 'ornament: thatched roof shelter (kibanda) at the north, walls + 1.6, hip pitch 0.8',
    kinds: 'landmark: pillar tomb to parapet + max(3.2, 1.1 short side) at the north; palace: crenellated',
  },
  indian: {
    pitch: 0.95,
    over: 0.45,
    shed: { pitch: 0.75, over: 0.6 },
    flat: { parapet: 0.5, coping: 0.07, strip: 0.2 },
    crenel: { parapet: 0.45, merlon: 0.42 },
    crenelKinds: [],
    templeRidgeZ: true,
    dome: { form: 'pyramid', flatParapet: 0.3, coping: 0.07, over: 0.5 },
    tower: { crown: 'spire', belfryParapet: 0.45, belfryCoping: 0.07, bartizan: 'square' },
    belltower: 'with a ridge (pitched or tiered roof): copper finials on it; without (flat, dome): a ventilator pyramid 1.6 at parapet + 1.0',
    chimney: 'ridge gablet (ridge + 0.63) or a hooded stack at the north-west, parapet + 1.18',
    flatExtra: 'none',
    kinds:
      'temple, palace, landmark, guild of 2+ floors: tiered roofs (+0.45 clerestory per tier, 2 tiers, 3 for 2+ floors and hip temples); temple with hip / flat / dome = open compound: walls 1.86, gatehouse, sanctum pyramid (flagstaff thin)',
  },
  sahel: {
    pitch: 1.05,
    over: 0.4,
    shed: { pitch: 0.8, over: 0.4 },
    flat: { parapet: 0, coping: 0, strip: 0 },
    crenel: { parapet: 0, merlon: 0 },
    crenelKinds: [],
    templeRidgeZ: false,
    dome: { form: 'cone', over: 0.4 },
    tower: { crown: 'spire', belfryParapet: 0, belfryCoping: 0, bartizan: 'square' },
    belltower: 'bell / drum frame beside the door, outside the footprint',
    chimney: 'ridge hood (ridge + 0.25 + 0.52 x 1.05)',
    flatExtra: '"flat" = low thatched hip, pitch 0.55, eaves 0.4; with roof tile "plastered" = a real flat earth roof (TERRACE): parapet 0.32, corners + 0.14, some variants a roof chamber + 1.65. Trading fort, python temple and gabled court come from sahelPieces, not from this row',
    kinds:
      'round houses (one-storey house / bank / landmark, square <= 4): cone apex = eave - 0.25 + 1.05 x (half the short side + 0.28); open shelters (market, guild, landmark) roofed on posts; palace = stake compound 1.9 + great house (hip on one floor) + round huts; shrine (temple, not gable / shed) = mat screen 1.4 + round hut; crenellated = stakes on the wall line, outside the footprint',
  },
  chinese: {
    pitch: 0.6,
    over: 0.5,
    shed: { pitch: 0.6, over: 0.5 },
    flat: { parapet: 0.55, coping: 0.12, strip: 0.2 },
    crenel: { parapet: 0.75, merlon: 0.45 },
    crenelKinds: [],
    templeRidgeZ: false,
    dome: { form: 'pyramid', flatParapet: 0, coping: 0, over: 0.55 },
    tower: { crown: 'spire', belfryParapet: 0, belfryCoping: 0, bartizan: 'square' },
    belltower: 'two masts in front of the door, outside the footprint; on a tower the octagonal pagoda',
    chimney: 'flue 0.44 at the back corner to the ridge ends - 0.1',
    flatExtra: 'none',
    kinds: 'swept roofs with swallowtail ridge ends, compounds with an open court, two-tier pavilions, the pagoda: drawn as facets (heightsChinese.ts), the numbers above only describe them',
  },
  english: {
    pitch: EN.pitch,
    over: EN.over,
    shed: EN.shed,
    flat: { parapet: EN.parapet, coping: EN.coping, strip: EN.strip },
    crenel: { parapet: 0.45, merlon: 0.42 },
    crenelKinds: [],
    templeRidgeZ: true,
    dome: { form: 'drum', deck: EN.domeDeck, coping: EN.coping, radius: 0.36, drum: 1.02, point: 0, lantern: 0.35 },
    tower: { crown: 'spire', belfryParapet: 0, belfryCoping: 0, bartizan: 'square' },
    belltower: 'church: square stone tower at the middle of the front with a staged steeple; others: a timber cupola on the roof',
    chimney: 'party-wall stacks to roof + 0.8, on every kind with a hearth',
    flatExtra: 'none',
    kinds: 'all crowns are listed piece by piece in englishShape.ts (enMasses), which the kit draws from',
  },
  northern: SHAPES.northern.heights,
  italian: SHAPES.italian.heights,
  ottoman: SHAPES.ottoman.heights,
  japanese: SHAPES.japanese.heights,
  french: SHAPES.french.heights,
  korean: SHAPES.korean.heights,
  ryukyuan: SHAPES.ryukyuan.heights,
  malay: SHAPES.malay.heights,
  newworld: SHAPES.newworld.heights,
} as const satisfies Record<string, StyleHeights>;

export type HeightStyle = keyof typeof STYLE_HEIGHTS;
export const HEIGHT_STYLES = Object.keys(STYLE_HEIGHTS) as HeightStyle[];
/** The style whose kit actually builds `style` (kits fall back to iberian). */
export const heightStyle = (style: StyleId | string): HeightStyle => (style in STYLE_HEIGHTS ? (style as HeightStyle) : 'iberian');

// ---------------- solids ----------------
interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}
/** flat-topped box */
interface BoxSolid extends Rect {
  t: 'box';
  y: number;
}
/** pitched roof over `rect` with eave height H (hip also covers pyramids; shed falls toward +z) */
interface RoofSolid extends Rect {
  t: 'roof';
  form: 'gable' | 'hip' | 'shed';
  alongX: boolean;
  H: number;
  pitch: number;
  over: number;
}
/** dome on y0: height y0 + rise * sqrt(1 - (e / r)²) at distance e from the centre, capped at y0 + solid (domeSolidRise) */
interface DomeSolid {
  t: 'dome';
  cx: number;
  cz: number;
  r: number;
  y0: number;
  rise: number;
  solid: number;
  /** inscribed radius of the built polygon (r cos(pi / sides)): the area test uses it */
  inner: number;
}
/** flat round top (drum cornice, turret cap, pillar cap) */
interface DiscSolid {
  t: 'disc';
  cx: number;
  cz: number;
  r: number;
  y: number;
  inner: number;
}
/** cone (thatch): apex y0 + h at the centre, y0 at radius r */
interface ConeSolid {
  t: 'cone';
  cx: number;
  cz: number;
  r: number;
  y0: number;
  h: number;
  inner: number;
}
/** one flat polygon or sloped triangle of a curved roof (chinese) */
interface FacetSolid extends Rect {
  t: 'facet';
  pts: [number, number, number][];
}
export type Solid = BoxSolid | RoofSolid | DomeSolid | DiscSolid | ConeSolid | FacetSolid;

/** highest point of a facet inside the rectangle, -Infinity when it covers less than MIN_TOP_AREA of it */
function facetTop(pts: [number, number, number][], a: Rect): number {
  let p = pts;
  for (const [k, v, s] of [[0, a.x0, 1], [0, a.x1, -1], [2, a.z0, 1], [2, a.z1, -1]] as const) {
    const out: [number, number, number][] = [];
    for (let i = 0; i < p.length; i++) {
      const m = p[i];
      const n = p[(i + 1) % p.length];
      const dm = s * (m[k] - v);
      const dn = s * (n[k] - v);
      if (dm >= 0) out.push(m);
      if (dm * dn < 0) {
        const t = dm / (dm - dn);
        out.push([m[0] + (n[0] - m[0]) * t, m[1] + (n[1] - m[1]) * t, m[2] + (n[2] - m[2]) * t]);
      }
    }
    p = out;
    if (p.length < 3) return -Infinity;
  }
  let area = 0;
  let y = -Infinity;
  p.forEach((q, i) => {
    const n = p[(i + 1) % p.length];
    area += q[0] * n[2] - n[0] * q[2];
    y = Math.max(y, q[1]);
  });
  return Math.abs(area) / 2 >= MIN_TOP_AREA ? y : -Infinity;
}

/**
 * Height above its base up to which a dome (geom.ts dome(): `segs` sides, `rings` rings, profile
 * pointed by `point`) is solid in the MIN_TOP_AREA sense: the highest ring of facets whose triangles
 * still cover MIN_TOP_AREA; the small facets round the apex of a narrow dome (a finial knob, a
 * turret cap) do not count.
 */
export function domeSolidRise(r: number, point: number, segs: number, rings: number): number {
  const prof: [number, number][] = [];
  for (let k = 0; k <= rings; k++) {
    const a = (k / rings) * (Math.PI / 2);
    prof.push([k === rings ? 0 : r * Math.cos(a) * (1 - point * 0.18 * Math.sin(a) ** 3), r * Math.sin(a) * (1 + point * 0.45)]);
  }
  const chord = (rho: number) => 2 * rho * Math.sin(Math.PI / segs);
  for (let k = rings - 1; k >= 0; k--) {
    const depth = (prof[k][0] - prof[k + 1][0]) * Math.cos(Math.PI / segs);
    // a facet quad is split into two triangles; the one on the wider (lower) chord is the larger and also reaches ring k + 1
    const tri = (chord(prof[k][0]) * depth) / 2;
    if (tri >= MIN_TOP_AREA) return prof[k + 1][1];
  }
  return 0;
}

/** area of circle (cx, cz, r) inside rect a (20 x 20 midpoint samples) */
function circleArea(cx: number, cz: number, r: number, a: Rect): number {
  let n = 0;
  const N = 20;
  const sx = (a.x1 - a.x0) / N;
  const sz = (a.z1 - a.z0) / N;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (Math.hypot(a.x0 + (i + 0.5) * sx - cx, a.z0 + (j + 0.5) * sz - cz) <= r) n++;
  return (n / (N * N)) * (a.x1 - a.x0) * (a.z1 - a.z0);
}

const extent = (s: Solid): Rect => {
  if (s.t === 'dome' || s.t === 'disc' || s.t === 'cone') return { x0: s.cx - s.r, x1: s.cx + s.r, z0: s.cz - s.r, z1: s.cz + s.r };
  if (s.t === 'box' || s.t === 'facet') return s;
  const o = s.over;
  return s.form === 'shed' ? { x0: s.x0 - o, x1: s.x1 + o, z0: s.z0, z1: s.z1 + o } : { x0: s.x0 - o, x1: s.x1 + o, z0: s.z0 - o, z1: s.z1 + o };
};
const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);

/** Highest point of solid `s` inside the column of cell (x, z), -Infinity if it covers too little of the cell. */
export function solidCellTop(s: Solid, x: number, z: number): number {
  const e = extent(s);
  const a = { x0: Math.max(x, e.x0), x1: Math.min(x + 1, e.x1), z0: Math.max(z, e.z0), z1: Math.min(z + 1, e.z1) };
  if (a.x1 <= a.x0 || a.z1 <= a.z0 || (a.x1 - a.x0) * (a.z1 - a.z0) < MIN_TOP_AREA) return -Infinity;
  if (s.t === 'box') return s.y;
  if (s.t === 'facet') return facetTop(s.pts, a);
  if (s.t === 'disc') return circleArea(s.cx, s.cz, s.inner, a) < MIN_TOP_AREA ? -Infinity : s.y;
  // round pieces are built as polygons: the area test uses the polygon's inscribed circle
  if (s.t === 'cone') {
    if (circleArea(s.cx, s.cz, s.inner, a) < MIN_TOP_AREA) return -Infinity;
    const e = Math.hypot(clamp(s.cx, a.x0, a.x1) - s.cx, clamp(s.cz, a.z0, a.z1) - s.cz);
    return s.y0 + s.h * Math.max(0, 1 - e / s.r);
  }
  if (s.t === 'dome') {
    // a dome's rim inside a cell is cut into several facet triangles: ask for twice the area
    if (circleArea(s.cx, s.cz, s.inner, a) < 2 * MIN_TOP_AREA) return -Infinity;
    const px = clamp(s.cx, a.x0, a.x1);
    const pz = clamp(s.cz, a.z0, a.z1);
    const q = Math.hypot(px - s.cx, pz - s.cz) / s.r;
    return q >= 1 ? -Infinity : s.y0 + Math.min(s.solid, s.rise * Math.sqrt(1 - q * q));
  }
  const cx = (s.x0 + s.x1) / 2;
  const cz = (s.z0 + s.z1) / 2;
  // distance inside the footprint edge (negative over the overhang), maximised over the covered range
  const inX = Math.min(clamp(cx, a.x0, a.x1) - s.x0, s.x1 - clamp(cx, a.x0, a.x1));
  const inZ = Math.min(clamp(cz, a.z0, a.z1) - s.z0, s.z1 - clamp(cz, a.z0, a.z1));
  // an eave corner (outside the roof rectangle both ways) is shared by two roof faces: each covers about half of it
  if (s.form === 'hip' && inX < 0 && inZ < 0 && (a.x1 - a.x0) * (a.z1 - a.z0) < 2 * MIN_TOP_AREA) return -Infinity;
  switch (s.form) {
    case 'gable':
      return s.H + s.pitch * (s.alongX ? inZ : inX);
    case 'hip':
      return s.H + s.pitch * Math.min(inX, inZ);
    case 'shed': {
      // geom.ts pitchedRoof: high edge H + (d + o) pitch at z0, low edge H - o pitch at z1 + o
      const d = s.z1 - s.z0;
      const o = s.over;
      return s.H + (d + o) * s.pitch - (a.z0 - s.z0) * ((s.pitch * (d + 2 * o)) / (d + o));
    }
  }
}

// ---------------- shapes a kit builds only for some designer choices (the kits read these too) ----------------
/** sahel: `flat` + roof tile `plastered` = the Gold Coast town house, a real flat earth roof behind a low parapet; any other `flat` stays a low thatched hip */
export const sahelTerrace = (b: Pick<Building, 'kind' | 'roof' | 'roofTile'>): boolean =>
  b.roof === 'flat' && b.roofTile === 'plastered' && !['market', 'guild', 'landmark', 'palace', 'temple', 'shipyard'].includes(b.kind);
/** sahel terrace: parapet, the lumps at its corners, merlons (`crenellated`), the roof chamber some variants have */
export const TERRACE = { parapet: 0.32, strip: 0.2, corner: 0.14, merlon: 0.3, chamber: { w: 1.9, d: 1.5, h: 1.45, lip: 0.2 } } as const;
export const terraceChamber = (b: Pick<Building, 'variant' | 'w' | 'd' | 'features'>): boolean => {
  const v = b.variant & 15;
  return b.w >= 4 && b.d >= 3 && !b.features.includes('crenellated') && (((v >> 1) & 1) ^ ((v >> 3) & 1)) === 1;
};
/** arabian: a tower-proportioned square `landmark` with `crenellated` + roof tile `plastered` = the round gun tower of the Omani forts */
export const arabianDrum = (b: Pick<Building, 'kind' | 'roofTile' | 'w' | 'd'>): boolean => b.kind === 'landmark' && b.roofTile === 'plastered' && b.w === b.d;
export const DRUM = { taper: 0.9, parapet: 0.55, merlon: 0.38, thick: 0.28 } as const;

// ---------------- pieces of the Cairo, Tunis and Slave Coast houses (arabian.ts and sahel.ts draw these very lists) ----------------
/** what a kit draws and this file measures: the shared primitives, a pitched roof over a rectangle, a barrel vault. A `crest` box stands for a row of merlons */
export type Piece = Mass | (Rect & { t: 'roof'; form: RoofSolid['form']; alongX: boolean; y0: number; pitch: number; over: number; role: string }) | (Rect & { t: 'vault'; alongX: boolean; y0: number; rise: number; role: string });
type Dims = Pick<Building, 'kind' | 'wall' | 'roof' | 'roofTile' | 'x' | 'z' | 'w' | 'd' | 'floors' | 'floorHeight' | 'features' | 'door'>;
const lim = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const hasF = (b: Pick<Building, 'features'>, f: string) => (b.features as readonly string[]).includes(f);

function pieceList() {
  const out: Piece[] = [];
  const box = (role: string, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number) => void out.push({ t: 'box', x0, x1, z0, z1, y0, y1, role });
  const drum = (role: string, x: number, z: number, r0: number, r1: number, y0: number, y1: number, seg = 12) => void out.push({ t: 'drum', x, z, r0, r1, y0, y1, seg, role });
  const dome = (role: string, x: number, z: number, r: number, y0: number, point: number, segs = 16, rings = 6) => (out.push({ t: 'dome', x, z, r, y0, point, segs, rings, role }), y0 + r * (1 + point * 0.45));
  const roof = (role: string, R: Rect, form: RoofSolid['form'], y0: number, pitch: number, over: number, alongX = true) => void out.push({ t: 'roof', x0: R.x0, x1: R.x1, z0: R.z0, z1: R.z1, form, alongX, y0, pitch, over, role });
  /** a flat roof behind a parapet, open over the court C; the front parapet stands `jut` further out */
  const terrace = (R: Rect, C: Rect | null, y: number, ph: number, jut = 0, deck = 'deck', wall = 'parapet') => {
    for (const w of C ? [[R.x0, R.x1, R.z0, C.z0], [R.x0, R.x1, C.z1, R.z1], [R.x0, C.x0, C.z0, C.z1], [C.x1, R.x1, C.z0, C.z1]] : [[R.x0, R.x1, R.z0, R.z1]]) box(deck, w[0], w[1], w[2], w[3], y - 0.08, y);
    const t = 0.2, o = 0.04, a = y - 0.12, h = y + ph;
    box(wall, R.x0 - o, R.x1 + o, R.z1 - t, R.z1 + jut + o, a, h);
    box(wall, R.x0 - o, R.x1 + o, R.z0 - o, R.z0 + t, a, h);
    box(wall, R.x0 - o, R.x0 + t, R.z0 + t, R.z1 - t, a, h);
    box(wall, R.x1 - t, R.x1 + o, R.z0 + t, R.z1 - t, a, h);
    if (!C) return;
    const k = 0.14, i = 0.005, q = y + 0.26;
    box('kerb', C.x0 - k, C.x1 + k, C.z0 - k, C.z0 + i, a, q);
    box('kerb', C.x0 - k, C.x1 + k, C.z1 - i, C.z1 + k, a, q);
    box('kerb', C.x0 - k, C.x0 + i, C.z0 + i, C.z1 - i, a, q);
    box('kerb', C.x1 - i, C.x1 + k, C.z0 + i, C.z1 - i, a, q);
  };
  /** merlons on the parapet all round R */
  const crest = (R: Rect, y: number, h: number, jut = 0) => {
    const t = 0.2;
    box('crest', R.x0, R.x1, R.z1 - t + jut, R.z1 + jut, y, y + h);
    box('crest', R.x0, R.x1, R.z0, R.z0 + t, y, y + h);
    box('crest', R.x0, R.x0 + t, R.z0 + 0.45, R.z1 - 0.45, y, y + h);
    box('crest', R.x1 - t, R.x1, R.z0 + 0.45, R.z1 - 0.45, y, y + h);
  };
  return { out, box, drum, dome, roof, terrace, crest };
}
type Pieces = ReturnType<typeof pieceList>;

/**
 * arabian, by roof tile (flat-roofed towns never show it, so it is free to say which town):
 *   `slate`  = Cairo c. 1700:  bayt (houses, shops, offices), mosque, tomb, wikala, qasaba (covered street), gate, sabil, mamluk (minaret)
 *   `glazed` = Tunis c. 1700:  dar (houses, shops, offices), jami, mahrez (domed mosque), zawiya, funduq, suq, octagon (minaret)
 * null = the older kit builds it (every other tile; timber walls, shipyards, battlement towers; a crenellated fort in Tunis).
 */
export type ArForm = 'bayt' | 'mosque' | 'tomb' | 'wikala' | 'qasaba' | 'gate' | 'sabil' | 'mamluk' | 'dar' | 'jami' | 'mahrez' | 'zawiya' | 'funduq' | 'suq' | 'octagon';
export function arabianForm(b: Dims & Pick<Building, 'variant'>): ArForm | null {
  const cairo = b.roofTile === 'slate';
  if ((!cairo && b.roofTile !== 'glazed') || b.wall === 'timber' || b.kind === 'shipyard') return null;
  const s = Math.min(b.w, b.d), bell = hasF(b, 'belltower'), cren = hasF(b, 'crenellated');
  if ((bell || cren || b.kind === 'landmark') && b.floors >= 4 && s <= 4 && b.floors * b.floorHeight >= 2 * s) return !bell ? null : cairo ? 'mamluk' : variantChoices(b.variant).ornament ? 'octagon' : null;
  if (cairo) {
    if (b.kind === 'temple') return 'mosque';
    if (b.kind === 'landmark') return cren ? 'gate' : hasF(b, 'arcade') ? 'sabil' : 'tomb';
    return b.kind === 'inn' ? 'wikala' : b.kind === 'market' ? 'qasaba' : 'bayt';
  }
  if (b.kind === 'temple') return b.roof === 'dome' ? 'mahrez' : b.roof === 'flat' ? 'jami' : 'zawiya';
  if (b.kind === 'landmark') return cren ? null : 'zawiya';
  return b.kind === 'inn' ? 'funduq' : b.kind === 'market' ? 'suq' : 'dar';
}

/** the open court inside, on whole cells (null = too small for one) */
export function arabianCourt(b: Dims, form: ArForm): Rect | null {
  const at = (side: number, north: number, south: number): Rect => ({ x0: b.x + side, x1: b.x + b.w - side, z0: b.z + north, z1: b.z + b.d - south });
  const home = b.kind === 'house' || b.kind === 'palace' || b.kind === 'guild' || b.kind === 'bank';
  switch (form) {
    case 'bayt': return home && b.w >= 7 && b.d >= 6 ? at(2, 2, 2) : null;
    case 'wikala': return b.w >= 7 && b.d >= 6 ? at(2, 2, 2) : null;
    case 'mosque': return b.w >= 8 && b.d >= 9 ? at(2, 3, 4) : null;
    case 'dar': return home && b.w >= 5 && b.d >= 5 ? at(2, 2, 2) : null;
    case 'funduq': return b.w >= 6 && b.d >= 5 ? at(2, 2, 2) : null;
    case 'jami': return b.w >= 7 && b.d >= 7 ? at(1, jamiHall(b), 2) : null;
    default: return null;
  }
}
/** depth of the prayer hall behind the court of a Tunis mosque */
export const jamiHall = (b: Pick<Building, 'd'>): number => Math.max(3, Math.round(b.d * 0.42));
/** how far the upper storeys of a Cairo house stand out over the street */
export const arabianJetty = (b: Dims): number => (b.floors > 1 && !hasF(b, 'arcade') && ['house', 'shop', 'tavern', 'harbor'].includes(b.kind) ? 0.3 : 0);

/** where the parts of a Mamluk mosque front stand: portal at the door, domed tomb chamber on the wider side, minaret on the other */
export interface MamlukPlan { door: number; half: number; dome: Rect; mx: number; mz: number; k: number; big: boolean }
export function mamlukPlan(b: Dims, ornament: number): MamlukPlan {
  const x0 = b.x, x1 = b.x + b.w, z1 = b.z + b.d, big = b.w >= 7 && b.d >= 6;
  const door = b.door === 'south' ? x0 + Math.floor((b.w - 1) / 2) + 0.5 : (x0 + x1) / 2, half = big ? 1.2 : 0.95;
  const west = door - half - x0, east = x1 - door - half, right = Math.abs(east - west) > 0.1 ? east > west : !ornament;
  const k = big ? lim(b.w * 0.08, 0.66, 0.85) : 0.5, s = big ? lim(right ? east : west, 2.2, Math.min(4, b.d * 0.5)) : Math.min(b.w, b.d) * 0.6;
  const cx = (x0 + x1) / 2, dome = big ? { x0: right ? x1 - s : x0, x1: right ? x1 : x0 + s, z0: z1 - s, z1 } : { x0: cx - s / 2, x1: cx + s / 2, z0: b.z + 0.3, z1: b.z + 0.3 + s };
  return { door, half, dome, mx: right ? x0 + k - 0.06 : x1 - k + 0.06, mz: z1 - k + 0.1, k, big };
}

/** a stalactite balcony on a shaft of radius r: corbelled ring, slab (the kit adds the pierced parapet) */
function balcony(p: Pieces, x: number, z: number, r: number, y: number, q: number, seg: number): number {
  p.drum('muqarnas', x, z, r, r * 1.42, y, y + 0.42 * q, seg);
  p.drum('slab', x, z, r * 1.5, r * 1.5, y + 0.42 * q, y + 0.42 * q + 0.09, seg);
  return y + 0.42 * q + 0.09;
}
/** the Cairo minaret: square foot, eight-sided storey, round storey, open pavilion, bulb; a balcony between each */
function mamlukMinaret(p: Pieces, x: number, z: number, k: number, y0: number, top: number, q: number, square = true): void {
  let y = top;
  if (square) {
    p.box('foot', x - k, x + k, z - k, z + k, y0, top);
    y = balcony(p, x, z, k * Math.SQRT2 * 0.96, top, q * 0.8, 4);
  }
  const a = k * 0.98, r = k * 0.64, o = k * 0.46;
  p.drum('eight', x, z, a, a * 0.97, y, y + 2.2 * q, 8);
  y = balcony(p, x, z, a * 0.97, y + 2.2 * q, q, 8);
  p.drum('round', x, z, r, r * 0.95, y, y + 1.8 * q, 12);
  y = balcony(p, x, z, r * 0.95, y + 1.8 * q, q * 0.85, 12);
  p.drum('core', x, z, 0.09, 0.09, y, y + 0.85 * q, 6);
  p.drum('pavilion', x, z, o, o, y + 0.85 * q, y + 0.85 * q + 0.16, 8);
  y += 0.85 * q + 0.16;
  // onion: a waist, a belly, a pointed top
  p.drum('bulb', x, z, o * 0.62, o * 0.5, y, y + 0.16 * q, 10);
  p.drum('bulb', x, z, o * 0.5, o * 0.96, y + 0.16 * q, y + 0.44 * q, 10);
  p.dome('bulb', x, z, o * 0.96, y + 0.44 * q, 1, 10, 5);
}
/** a carved stone dome: square chamber risen above the roof, eight-sided shoulder, windowed drum, tall pointed shell */
function qubba(p: Pieces, R: Rect, y: number, rise: number): number {
  const x = (R.x0 + R.x1) / 2, z = (R.z0 + R.z1) / 2, h = Math.min(R.x1 - R.x0, R.z1 - R.z0) / 2, r = h * 0.84;
  p.box('cube', x - h - 0.03, x + h + 0.03, z - h - 0.03, z + h + 0.03, y - 0.1, y + rise);
  p.box('mould', x - h - 0.1, x + h + 0.1, z - h - 0.1, z + h + 0.1, y + rise - 0.12, y + rise);
  const a = y + rise, b = a + 0.2 + h * 0.2, c = b + 0.3 + h * 0.16;
  p.drum('shoulder', x, z, (h * 0.98) / Math.cos(Math.PI / 8), r * 1.08, a, b, 8);
  p.drum('drum', x, z, r, r, b, c, 16);
  p.drum('mould', x, z, r + 0.07, r + 0.07, c, c + 0.1, 16);
  return p.dome('carved', x, z, r * 0.99, c + 0.1, 1, 24, 8);
}
/** the square tower of a Tunis mosque: long panelled shaft, merlons, lantern under a green pyramid; or the eight-sided one of the Turkish mosques with its roofed gallery */
function tunisMinaret(p: Pieces, x: number, z: number, y0: number, H: number, eight: boolean, s = 0.95): void {
  if (!eight) {
    const top = H + 4.6, h = s * 0.62;
    p.box('shaft', x - s, x + s, z - s, z + s, y0, top);
    p.box('mould', x - s - 0.12, x + s + 0.12, z - s - 0.12, z + s + 0.12, top, top + 0.14);
    p.crest({ x0: x - s - 0.08, x1: x + s + 0.08, z0: z - s - 0.08, z1: z + s + 0.08 }, top + 0.14, 0.4);
    p.box('lantern', x - h, x + h, z - h, z + h, top + 0.14, top + 1.6);
    p.roof('tile', { x0: x - h, x1: x + h, z0: z - h, z1: z + h }, 'hip', top + 1.6, 1.05, 0.14);
    return;
  }
  const r = s * 0.92, a = H + 0.5, t = a + 3.7;
  p.box('foot', x - s, x + s, z - s, z + s, y0, a);
  p.drum('eightwhite', x, z, r, r, a, t, 8);
  p.drum('mould', x, z, r, r * 1.5, t, t + 0.35, 8);
  p.drum('slab', x, z, r * 1.55, r * 1.55, t + 0.35, t + 0.45, 8);
  p.drum('inner', x, z, r * 0.62, r * 0.62, t + 0.45, t + 2.5, 8);
  p.drum('canopy', x, z, r * 1.7, r * 0.66, t + 1.45, t + 1.9, 8);
  p.drum('spire', x, z, r * 0.84, 0, t + 2.5, t + 3.7, 8);
}
/** the malqaf: a timber scoop on the roof, low to the south and gaping to the north wind */
function malqaf(p: Pieces, x: number, z: number, y: number): void {
  const R = { x0: x - 0.6, x1: x + 0.6, z0: z - 0.65, z1: z + 0.65 };
  p.box('scoopfoot', R.x0, R.x1, R.z0, R.z1, y, y + 0.62);
  p.roof('scoop', R, 'shed', y + 0.62, 0.86, 0.08);
}

/** everything that stands on (or makes up) an arabian building of `form`; the walls below the roof line are the kit's */
export function arabianPieces(b: Building, form: ArForm, ch: { ornament: number; tint: number; accent: number }, base: number): Piece[] {
  const p = pieceList(), W = b.w, D = b.d, x0 = b.x, x1 = x0 + W, z0 = b.z, z1 = z0 + D, H = base + b.floors * b.floorHeight, FP: Rect = { x0, x1, z0, z1 }, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, s = Math.min(W, D);
  const C = arabianCourt(b, form), bell = hasF(b, 'belltower'), foot = base - 0.3, west = !!ch.ornament;
  switch (form) {
    case 'bayt': {
      const jut = arabianJetty(b);
      p.terrace(FP, C, H, 0.42, jut);
      if (hasF(b, 'crenellated')) p.crest(FP, H + 0.42, 0.4, jut);
      if (hasF(b, 'chimney') || ch.ornament || b.kind === 'palace') malqaf(p, west ? x1 - 0.95 : x0 + 0.95, z0 + 0.95, H);
      else if (s >= 4) {
        // the head of the stairs, with a mat awning beside it on some houses
        const a = ch.tint % 2 ? x1 - 1.45 : x0 + 0.25;
        p.box('stairhead', a, a + 1.2, z0 + 0.25, z0 + 1.35, H, H + 1.25);
        p.box('mould', a - 0.05, a + 1.25, z0 + 0.2, z0 + 1.4, H + 1.25, H + 1.35);
      }
      // a reed shade on poles, where people sleep in summer
      if (ch.accent % 2 === 0 && s >= 4 && W >= 5 && !C) { const a = cx - 0.75 + (ch.tint % 2 ? -0.35 : 0.35); p.box('reeds', a, a + 1.7, z1 - 2, z1 - 1, H + 1.3, H + 1.36); }
      break;
    }
    case 'mosque': case 'tomb': {
      p.terrace(FP, C, H, 0.35);
      const m = mamlukPlan(b, ch.ornament);
      if (form === 'tomb') {
        const k = s * 0.45;
        qubba(p, { x0: cx - k, x1: cx + k, z0: cz - k, z1: cz + k }, H, 0.5);
        break;
      }
      p.crest(FP, H + 0.35, 0.42);
      qubba(p, m.dome, H, m.big ? 1.0 : 0.6);
      if (bell) mamlukMinaret(p, m.mx, m.mz, m.k, foot, m.big ? H + 1.3 : H + 0.7, lim(W / 9, 0.72, 1.12));
      break;
    }
    case 'mamluk': {
      // a minaret on its own: the walls are its square foot
      const k = s * 0.5 - 0.02, full = H - base, q = lim(full / 11, 0.7, 1.15), top = Math.max(base + 1.6, H - 7.4 * q);
      p.box('foot', cx - k, cx + k, cz - k, cz + k, foot, base + 1.0);
      const r = Math.min(k, 0.62 + 0.14 * s);
      p.box('mould', cx - k - 0.06, cx + k + 0.06, cz - k - 0.06, cz + k + 0.06, base + 0.9, base + 1.05);
      mamlukMinaret(p, cx, cz, Math.min(r, k), base + 1.0, top, q);
      if (W !== D) p.terrace(FP, null, base + 1.0, 0.1);
      break;
    }
    case 'wikala': {
      p.terrace(FP, C, H, 0.45);
      p.crest(FP, H + 0.45, 0.4);
      if (C && C.x1 - C.x0 >= 3 && C.z1 - C.z0 >= 3) {
        // the little prayer room in the middle of the yard, on a pillared base
        const x = cx, z = (C.z0 + C.z1) / 2, k = 0.62;
        p.box('kiosk', x - k, x + k, z - k, z + k, base, base + 1.7);
        p.box('mould', x - k - 0.12, x + k + 0.12, z - k - 0.12, z + k + 0.12, base + 1.7, base + 1.8);
        p.dome('carved', x, z, k * 0.8, base + 1.8, 0.7, 12, 5);
      }
      break;
    }
    case 'qasaba': {
      const L = qasabaLane(b), y = H + 0.75, n = Math.max(1, Math.round(D / 2.4));
      if (L.x0 - x0 >= 1) { p.terrace({ x0, x1: L.x0, z0, z1 }, null, H, 0.35); p.terrace({ x0: L.x1, x1, z0, z1 }, null, H, 0.35); }
      for (const x of [L.x0, L.x1 - 0.1]) p.box('screen', x, x + 0.1, z0, z1, H - 0.1, y);
      p.box('planks', L.x0 - 0.22, L.x1 + 0.22, z0 - 0.1, z1 + 0.35, y, y + 0.1);
      for (let i = 0; i < n; i++) { const z = z0 + ((i + 0.5) * D) / n, k = Math.min(0.48, (L.x1 - L.x0) * 0.32); p.box('skylight', cx - k, cx + k, z - k, z + k, y + 0.1, y + 0.5); }
      break;
    }
    case 'gate': {
      const r = gateRadius(b), zf = z1 - r * 0.72, ph = 0.5;
      // the gallery over the arch, hung out over the street (arabian.ts cairoGate draws it, striped)
      const mid = (b.w - 0.1) / 2, half = Math.max(0.7, mid - 2 * r + 0.05);
      p.box('gallery', x0 + 0.05 + mid - half, x0 + 0.05 + mid + half, zf, zf + 0.36, H - 0.3, H);
      p.box('body', x0 + 0.05, x1 - 0.05, z0, zf, H - 0.3, H);
      for (const [a, e, c, d] of [[x0 + 0.05, x1 - 0.05, zf - 0.24, zf], [x0 + 0.05, x1 - 0.05, z0, z0 + 0.24], [x0 + 0.05, x0 + 0.29, z0 + 0.24, zf - 0.24], [x1 - 0.29, x1 - 0.05, z0 + 0.24, zf - 0.24]]) p.box('parapet', a, e, c, d, H, H + ph);
      p.crest({ x0: x0 + 0.05, x1: x1 - 0.05, z0, z1: zf }, H + ph, 0.42);
      for (const x of [x0 + r, x1 - r]) {
        p.drum('drumtower', x, z1 - r, r + 0.06, r, foot, H + 0.35, 20);
        if (bell) mamlukMinaret(p, x, z1 - r, Math.min(0.72, r * 0.6), H + 0.35, H + 0.9, 0.9, true);
      }
      break;
    }
    case 'sabil': {
      p.terrace({ x0: x0 + 0.12, x1: x1 - 0.12, z0: z0 + 0.12, z1: z1 - 0.12 }, null, H, 0.3);
      p.box('mould', x0 - 0.06, x1 + 0.06, z0 - 0.06, z1 + 0.06, base + b.floorHeight - 0.14, base + b.floorHeight);
      break;
    }
    case 'dar': case 'funduq': {
      p.terrace(FP, C, H, 0.38);
      if (hasF(b, 'crenellated')) p.crest(FP, H + 0.38, 0.4);
      if (b.kind !== 'inn' && ch.ornament && s >= 4) {
        // the upper room (aliya), white, with its own little roof
        const a = ch.tint % 2 ? x1 - 1.95 : x0 + 0.15;
        p.box('room', a, a + 1.8, z0 + 0.15, z0 + 1.75, H, H + 1.7);
        p.box('kerb', a - 0.05, a + 1.85, z0 + 0.1, z0 + 1.8, H + 1.7, H + 1.86);
      }
      break;
    }
    case 'jami': {
      p.terrace(FP, C, H, 0.38);
      if (hasF(b, 'crenellated')) p.crest(FP, H + 0.38, 0.4);
      const r = lim(s * 0.13, 0.6, 1.3), z = C ? C.z0 - r - 0.35 : cz;
      p.box('white', cx - r - 0.14, cx + r + 0.14, z - r - 0.14, z + r + 0.14, H, H + 0.75);
      p.drum('white', cx, z, r, r, H + 0.75, H + 1.15, 16);
      p.dome('ribbed', cx, z, r, H + 1.15, 0.35, 16, 6);
      if (bell) tunisMinaret(p, west ? x1 - 0.89 : x0 + 0.89, C ? C.z0 : z0 + 1, foot, H, false);
      break;
    }
    case 'mahrez': {
      // Sidi Mahrez: a great white dome, four half domes and four small ones, all lime
      p.terrace(FP, null, H, 0.38);
      const deep = D >= 6 ? 1 : 0, zc = (z0 + z1 - deep) / 2, S = Math.min(W, D - deep), r = S * 0.25, q = r + 0.2, sr = Math.max(0.4, Math.min(r * 0.9, S / 2 - q - 0.12)), ys = H + 0.45, yb = ys + sr + 0.25;
      p.box('white', cx - q, cx + q, zc - q, zc + q, H, yb);
      for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        p.drum('white', cx + i * q, zc + j * q, sr + 0.05, sr + 0.05, H, ys, 16);
        p.dome('white', cx + i * q, zc + j * q, sr, ys, 0, 16, 5);
      }
      const cr = Math.max(0.35, (S / 2 - q) * 0.42), co = S / 2 - cr - 0.28;
      if (S >= 5) for (const i of [-1, 1]) for (const j of [-1, 1]) {
        p.drum('white', cx + i * co, zc + j * co, cr + 0.05, cr + 0.05, H, H + 0.55, 10);
        p.dome('white', cx + i * co, zc + j * co, cr, H + 0.55, 0.2, 10, 4);
      }
      p.drum('white', cx, zc, r + 0.06, r + 0.06, yb, yb + 0.55, 16);
      p.dome('ribbed', cx, zc, r, yb + 0.55, 0.1, 16, 6);
      if (bell) tunisMinaret(p, west ? x0 + 0.84 : x1 - 0.84, z1 - 0.84, foot, H, true, 0.9);
      break;
    }
    case 'zawiya': {
      const alone = b.kind === 'landmark', R = zawiyaRoom(b, ch.ornament), y = alone ? H : H + 0.9;
      if (!alone) {
        p.terrace(FP, null, H, 0.38);
        p.box('cube', R.x0, R.x1, R.z0, R.z1, H - 0.1, y);
      } else if (W !== D) p.terrace(FP, null, H, 0.2);
      p.box('mould', R.x0 - 0.1, R.x1 + 0.1, R.z0 - 0.1, R.z1 + 0.1, y - 0.14, y);
      p.roof('tile', R, 'hip', y, 0.92, 0.2);
      if (bell) tunisMinaret(p, west ? x0 + 0.84 : x1 - 0.84, z1 - 0.84, foot, H, west, 0.9);
      break;
    }
    case 'suq': {
      p.terrace(FP, null, H, 0.3);
      const v = suqVault(b);
      p.out.push({ t: 'vault', ...v, y0: H, rise: (v.alongX ? v.z1 - v.z0 : v.x1 - v.x0) * 0.42, role: 'vault' });
      const len = v.alongX ? v.x1 - v.x0 : v.z1 - v.z0, top = H + (v.alongX ? v.z1 - v.z0 : v.x1 - v.x0) * 0.42, n = Math.max(1, Math.round(len / 2));
      for (let i = 0; i < n; i++) {
        const t = ((i + 0.5) * len) / n, x = v.alongX ? v.x0 + t : (v.x0 + v.x1) / 2, z = v.alongX ? (v.z0 + v.z1) / 2 : v.z0 + t;
        p.box('skylight', x - 0.3, x + 0.3, z - 0.3, z + 0.3, top - 0.15, top + 0.28);
      }
      break;
    }
    case 'octagon': {
      const k = s / 2 - 0.02;
      p.box('foot', cx - k, cx + k, cz - k, cz + k, foot, base + 1.0);
      p.box('mould', cx - k - 0.06, cx + k + 0.06, cz - k - 0.06, cz + k + 0.06, base + 0.9, base + 1.05);
      if (W !== D) p.terrace(FP, null, base + 1.0, 0.1);
      tunisMinaret(p, cx, cz, base + 1.0, Math.max(base + 1.2, H - 6.4), true, Math.min(k, 1.0));
      break;
    }
  }
  return p.out;
}
/** the covered lane through a Cairo market street, on whole cells */
export const qasabaLane = (b: Pick<Building, 'x' | 'w'>): { x0: number; x1: number } => { const n = b.w <= 4 ? (b.w % 2 ? 1 : 2) : b.w % 2 ? 3 : 2; return { x0: b.x + (b.w - n) / 2, x1: b.x + (b.w + n) / 2 }; };
/** radius of the two half-round towers beside a Cairo gate */
export const gateRadius = (b: Pick<Building, 'w' | 'd'>): number => lim((b.w - 2.5) / 4, 0.5, Math.min(1.9, b.d * 0.48));
/** the saint's room under the green pyramid */
export function zawiyaRoom(b: Dims, ornament: number): Rect {
  const s = b.kind === 'landmark' ? Math.min(b.w, b.d) : lim(Math.round(Math.min(b.w * 0.5, b.d * 0.62)), 2, 4), cx = b.x + b.w / 2, cz = b.z + b.d / 2;
  if (b.kind === 'landmark') return { x0: cx - s / 2, x1: cx + s / 2, z0: cz - s / 2, z1: cz + s / 2 };
  const x = ornament ? b.x + b.w - s : b.x;
  return { x0: x, x1: x + s, z0: b.z, z1: b.z + s };
}
/** the barrel vault over a Tunis market lane */
export function suqVault(b: Pick<Building, 'x' | 'z' | 'w' | 'd'>): Rect & { alongX: boolean } {
  const alongX = b.w >= b.d, m = 0.24, k = Math.min((alongX ? b.d : b.w) - 2 * m, 3.4) / 2, c = alongX ? b.z + b.d / 2 : b.x + b.w / 2;
  return alongX ? { alongX, x0: b.x + m, x1: b.x + b.w - m, z0: c - k, z1: c + k } : { alongX, x0: c - k, x1: c + k, z0: b.z + m, z1: b.z + b.d - m };
}
export const VAULT_SEGS = 8;
/** profile of a vault across its span: [offset from the middle, height above the spring] */
export const vaultProfile = (half: number, rise: number): [number, number][] => Array.from({ length: VAULT_SEGS + 1 }, (_, i) => { const a = Math.PI * (1 - i / VAULT_SEGS); return [half * Math.cos(a), rise * Math.sin(a)]; });

/**
 * sahel, the Slave Coast about 1700 (Ouidah and its king's town Savi):
 *   fort   `landmark` + `crenellated`: a European company's earth-walled, thatched trading fort
 *   python `temple` + `dome`: a small white round temple under a tall cone of thatch
 *   court  `palace` + `gable`: long mud houses round a yard, a gate house in the front wall
 */
export type SahelForm = 'fort' | 'python' | 'court';
export function sahelForm(b: Dims): SahelForm | null {
  if (b.kind === 'landmark' && hasF(b, 'crenellated')) return b.floors >= 4 && Math.min(b.w, b.d) <= 4 && b.floors * b.floorHeight >= 2 * Math.min(b.w, b.d) ? null : 'fort';
  return b.kind === 'temple' && b.roof === 'dome' ? 'python' : b.kind === 'palace' && b.roof === 'gable' ? 'court' : null;
}
export const SAHEL_FORT = { wall: 1.65, thick: 0.42, bastion: 1.95, gap: 0.85 } as const;
export function sahelPieces(b: Building, form: SahelForm, base: number): Piece[] {
  const p = pieceList(), W = b.w, D = b.d, x0 = b.x, x1 = x0 + W, z0 = b.z, z1 = z0 + D, s = Math.min(W, D), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, foot = base - 0.3, H1 = base + Math.min(b.floorHeight, 2.6);
  /** earth wall round the plot, open at the door under the kit's thatched gateway (measured here as `hood`) */
  const enclosure = (h: number, t: number, gap: number, inset: number) => {
    for (const side of ['south', 'north', 'east', 'west'] as const) {
      const alongX = side === 'south' || side === 'north', len = alongX ? W : D, at = Math.floor((len - 1) / 2) + 0.5, e = side === 'south' ? z1 : side === 'north' ? z0 : side === 'east' ? x1 : x0, inward = side === 'south' || side === 'east' ? -1 : 1;
      const run = (role: string, a: number, c: number, deep: number, y: number) => {
        const [p0, p1] = inward < 0 ? [e - deep, e] : [e, e + deep];
        if (c - a < 0.05) return;
        if (alongX) p.box(role, x0 + a, x0 + c, p0, p1, foot, base + y);
        else p.box(role, p0, p1, z0 + a, z0 + c, foot, base + y);
      };
      if (side !== b.door) { run('earth', inset, len - inset, t, h); continue; }
      run('earth', inset, at - gap, t, h);
      run('earth', at + gap, len - inset, t, h);
      run('hood', at - 1, at + 1, 0.67, h + 0.75);
    }
  };
  /** a long house: mud walls under a steep thatched ridge */
  const longHouse = (R: Rect, alongX: boolean, h: number, over = 0.38) => { p.box('house', R.x0, R.x1, R.z0, R.z1, foot, h); p.roof('thatch', R, 'gable', h, 1.05, over, alongX); };
  if (form === 'python') {
    const r = Math.max(0.7, s / 2 - 0.45), h = base + Math.min(b.floorHeight, 2.1) + 0.05, R = r + 0.42;
    p.drum('bench', cx, cz, r + 0.36, r + 0.34, foot, base + 0.24, 16);
    p.drum('white', cx, cz, r, r, foot, h, 16);
    p.drum('cone', cx, cz, R, 0, h - 0.22, h - 0.22 + R * 1.75, 14);
    return p.out;
  }
  if (form === 'court') {
    const t = lim(s * 0.27, 1.1, 2.3);
    longHouse({ x0: x0 + 0.1, x1: x1 - 0.1, z0: z0 + 0.1, z1: z0 + t }, true, H1 + 0.25);
    longHouse({ x0: x0 + 0.1, x1: x0 + t, z0: z0 + t + 0.35, z1: z1 - 0.5 }, false, H1);
    longHouse({ x0: x1 - t, x1: x1 - 0.1, z0: z0 + t + 0.35, z1: z1 - 0.5 }, false, H1);
    enclosure(1.75, 0.34, 0.75, 0);
    return p.out;
  }
  const F = SAHEL_FORT, r = lim(s * 0.15, 0.62, 1.25);
  enclosure(F.wall, F.thick, F.gap, r);
  for (const x of [x0 + r, x1 - r]) for (const z of [z0 + r, z1 - r]) p.drum('bastion', x, z, r + 0.14, r, foot, base + F.bastion, 16);
  const side = Math.min(1.3, W * 0.14), dep = lim(D * 0.36, 1.2, 3);
  const front = z0 + 0.75 + dep;
  longHouse({ x0: x0 + r + side, x1: x1 - r - side, z0: z0 + 0.75, z1: front }, true, H1);
  if (z1 - front > 2) p.roof('shade', { x0: x0 + r + side + 0.1, x1: x1 - r - side - 0.1, z0: front, z1: front + 0.9 }, 'shed', H1 - 0.62, 0.42, 0);
  // a store along the west wall when there is room for it
  if (W >= 8 && D >= 7) longHouse({ x0: x0 + 0.75, x1: x0 + 2.35, z0: front + 0.9, z1: z1 - 2 * r - 0.2 }, false, base + 1.9, 0.25);
  return p.out;
}

// ---- iberian: the houses of the Americas and Angola ----
/**
 * Iberian buildings that stand only overseas, told apart by their own fields (nothing on the
 * European side pairs a plastered wall with `slate`, and `adobe` + `plastered` is only built pitched there):
 *  lima    adobe + `plastered` + flat: low mud-roofed houses with closed box balconies
 *  carib   plaster + `slate`: Cartagena, thick washed walls and one long timber balcony
 *  rio     whitewash + `slate`: low white houses with painted lattices (Rio de Janeiro, Luanda)
 *  recife  brick + `slate`: tall narrow town houses, a steep roof behind a scrolled gable
 *  fort    `landmark` + flat `slate`: a low bastion with sloping walls and sentry boxes
 * The last four are drawn with red canal tiles: `slate` is only the marker.
 */
export type IberianOverseas = 'lima' | 'carib' | 'rio' | 'recife' | 'fort';
export function iberianOverseas(b: Pick<Building, 'kind' | 'wall' | 'roof' | 'roofTile'>): IberianOverseas | null {
  if (b.kind === 'shipyard') return null;
  if (b.kind === 'landmark') return b.roofTile === 'slate' && b.roof === 'flat' ? 'fort' : null;
  if (b.wall === 'adobe') return b.roofTile === 'plastered' && b.roof === 'flat' ? 'lima' : null;
  if (b.roofTile !== 'slate') return null;
  return b.wall === 'plaster' ? 'carib' : b.wall === 'whitewash' ? 'rio' : b.wall === 'brick' ? 'recife' : null;
}
/** iberian.ts `prepare`: churches turn their ridge to the street, and so do Recife's narrow fronts */
export const iberianPrepare = (b: Building): Building =>
  (b.kind === 'temple' ? b.roof === 'gable' || iberianOverseas(b) !== null : b.roof === 'gable' && b.w <= 6 && iberianOverseas(b) === 'recife') ? { ...b, ridge: 'z' } : b;
export const OVERSEAS = { limaParapet: 0.42, recifePitch: 1.0, churchOver: 0.2, aislePitch: 0.3, capPitch: 1.15, fortParapet: 0.62, fortStrip: 0.5 } as const;

/** right-hand outline (half width, height) of a gable that hides a roof of `half` x `rise` standing on `y` */
export function overseasGable(form: 'plain' | 'scroll', half: number, rise: number, y: number): [number, number][] {
  if (form === 'plain') return [[half, y], [half, y + 0.16], [0.2, y + rise * (1 - 0.2 / half) + 0.2], [0.2, y + rise + 0.24], [0.01, y + rise + 0.24]];
  const p: [number, number][] = [[half, y], [half, y + 0.34], [half - 0.12, y + 0.34]];
  sweep(p, half * 0.62, y + rise * 0.56, 0.75);
  p.push([half * 0.62 - 0.1, y + rise * 0.56]);
  sweep(p, half * 0.28, y + rise + 0.12, 0.7);
  sweep(p, 0.01, y + rise + 0.46, 0.9);
  return p;
}
/** a gable outline as stacked slabs between z0 and z1, for the height model only (up to the last edge that covers enough ground to count) */
function gableSlabs(out: Mass[], pts: readonly [number, number][], x: number, z0: number, z1: number): void {
  let y1 = pts[0][1];
  const y0 = y1;
  // a sloping edge is built of two triangles, each counted alone (the larger one keeps a little over half inside the footprint)
  for (let i = 0; i < pts.length - 1; i++) if ((pts[i][0] - pts[i + 1][0]) * (z1 - z0) >= MIN_TOP_AREA * (pts[i + 1][1] > pts[i][1] ? 1.9 : 1)) y1 = Math.max(y1, pts[i + 1][1]);
  const n = Math.ceil((y1 - y0) / 0.2);
  for (let i = 0; i < n; i++) {
    const a = y0 + ((y1 - y0) * i) / n, c = y0 + ((y1 - y0) * (i + 1)) / n, h = Math.max(0.1, halfAt(pts, (a + c) / 2));
    out.push({ t: 'box', x0: x - h, x1: x + h, z0, z1, y0: a, y1: c, role: 'measure' });
  }
}

export interface OverseasChurch {
  /** the body behind the façade */
  nave: Rect;
  pitch: number;
  /** a low side aisle behind the single tower (walls to H, a lean-to rising toward the nave) */
  aisle: (Rect & { H: number; east: boolean }) | null;
  towers: Rect[];
  /** foot and top of the bell stage */
  yShaft: number;
  yBell: number;
  side: number;
  /** half width of Lima's carved stone centrepiece and the height of its cornice */
  retablo: { half: number; top: number };
  /** low dome over Lima's crossing */
  dome: { x: number; z: number; r: number; drum: number } | null;
}
/**
 * Churches overseas. Lima: two squat bell towers (`belltower`) either side of a carved stone front,
 * a flat mud roof and a low dome. The others: a plain front under a pediment (scrolled in Recife),
 * with one tower at a front corner and a low aisle behind it (`belltower`).
 */
export function overseasChurch(b: Building, ch: { ornament: number }, base: number): OverseasChurch {
  const x0 = b.x, x1 = b.x + b.w, z0 = b.z, z1 = b.z + b.d, H = base + b.floors * b.floorHeight;
  const lima = iberianOverseas(b) === 'lima', bells = (b.features as readonly string[]).includes('belltower');
  const side = lima ? clamp(b.w * 0.25, 1, 2.4) : clamp(b.w * 0.28, 1, 2.2), east = !ch.ornament;
  const nave = !lima && bells ? { x0: east ? x0 : x0 + side, x1: east ? x1 - side : x1, z0, z1 } : { x0, x1, z0, z1 };
  const at = (x: number): Rect => ({ x0: x, x1: x + side, z0: z1 - side, z1 });
  const towers = !bells ? [] : lima ? [at(x0), at(x1 - side)] : [at(east ? x1 - side : x0)];
  const yShaft = H + (lima ? 0.5 : 0.3);
  return {
    nave, towers, side, yShaft, yBell: yShaft + Math.max(1.35, side * 0.9),
    pitch: iberianOverseas(b) === 'recife' ? OVERSEAS.recifePitch : 0.46,
    aisle: !lima && bells && b.d > side ? { x0: east ? x1 - side : x0, x1: east ? x1 : x0 + side, z0, z1: z1 - side, H: base + (H - base) * 0.6, east } : null,
    retablo: { half: Math.max(0.9, Math.min(2.2, b.w / 2 - (bells ? side : 0.3))), top: H + 0.85 },
    dome: lima && b.w >= 5 && b.d >= 6 ? { x: (x0 + x1) / 2, z: z0 + b.d * 0.36, r: clamp(b.w * 0.19, 0.8, 1.7), drum: 0.75 } : null,
  };
}

/** Everything the overseas houses, churches and forts carry above their walls. Role `measure` is only for the height model. */
export function overseasMasses(b: Building, ch: { ornament: number }, base: number): Mass[] {
  const sea = iberianOverseas(b), out: Mass[] = [];
  if (!sea) return out;
  const x0 = b.x, x1 = b.x + b.w, z0 = b.z, z1 = b.z + b.d, cx = (x0 + x1) / 2, H = base + b.floors * b.floorHeight;
  const box = (r: Rect, y0: number, y1: number, role: string) => out.push({ t: 'box', ...r, y0, y1, role });
  const grow = (r: Rect, o: number): Rect => ({ x0: r.x0 - o, x1: r.x1 + o, z0: r.z0 - o, z1: r.z1 + o });
  if (sea === 'fort') {
    const y = H + OVERSEAS.fortParapet, t = OVERSEAS.fortStrip;
    box({ x0, x1, z0, z1 }, H - 0.1, H, 'deck');
    for (const r of [{ x0, x1, z0, z1: z0 + t }, { x0, x1, z0: z1 - t, z1 }, { x0, x1: x0 + t, z0, z1 }, { x0: x1 - t, x1, z0, z1 }]) box(r, H, y, 'measure');
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
      out.push({ t: 'drum', x, z, r0: 0.12, r1: 0.5, y0: H - 1.0, y1: H - 0.15, seg: 10, role: 'garita' });
      out.push({ t: 'drum', x, z, r0: 0.46, r1: 0.46, y0: H - 0.15, y1: H + 1.45, seg: 10, role: 'garita' });
      out.push({ t: 'drum', x, z, r0: 0.54, r1: 0.54, y0: H + 1.45, y1: H + 1.57, seg: 10, role: 'trim' });
      out.push({ t: 'dome', x, z, r: 0.48, y0: H + 1.57, point: 0, segs: 10, rings: 4, role: 'cap' });
    }
    // a guard house at the back of a roomy platform
    if (b.w >= 7 && b.d >= 6) box({ x0: cx - 1.3, x1: cx + 1.3, z0: z0 + 0.7, z1: z0 + 2.3 }, H, H + 1.9, 'guard');
    return out;
  }
  if (b.kind === 'temple') {
    const k = overseasChurch(b, ch, base), nx = (k.nave.x0 + k.nave.x1) / 2, half = (k.nave.x1 - k.nave.x0) / 2;
    if (sea === 'lima') {
      const y = H + OVERSEAS.limaParapet, t = 0.24, R = { x0, x1, z0, z1 };
      box(R, H - 0.1, H, 'deck');
      for (const r of [{ ...R, z1: z0 + t }, { ...R, z0: z1 - t }, { ...R, x1: x0 + t }, { ...R, x0: x1 - t }]) box(r, H - 0.1, y, 'wall');
      const r = k.retablo;
      box({ x0: cx - r.half, x1: cx + r.half, z0: z1 - 0.3, z1: z1 + 0.14 }, base - 0.3, r.top, 'stone');
      const head: [number, number][] = [[r.half * 0.78, r.top], [r.half * 0.78, r.top + 0.12]];
      sweep(head, 0.01, r.top + 0.12 + r.half * 0.42, 0.9);
      gableSlabs(out, head, cx, z1 - 0.3, z1 + 0.14);
      const d = k.dome;
      if (d) {
        out.push({ t: 'drum', x: d.x, z: d.z, r0: d.r, r1: d.r, y0: H - 0.05, y1: H + d.drum, seg: 12, role: 'wall' });
        out.push({ t: 'drum', x: d.x, z: d.z, r0: d.r + 0.1, r1: d.r + 0.1, y0: H + d.drum, y1: H + d.drum + 0.12, seg: 12, role: 'trim' });
        out.push({ t: 'dome', x: d.x, z: d.z, r: d.r, y0: H + d.drum + 0.12, point: 0, segs: 12, rings: 5, role: 'dome' });
        out.push({ t: 'drum', x: d.x, z: d.z, r0: 0.24, r1: 0.24, y0: H + d.drum + d.r, y1: H + d.drum + d.r + 0.6, seg: 8, role: 'trim' });
      }
    } else gableSlabs(out, overseasGable(sea === 'recife' ? 'scroll' : 'plain', half, half * k.pitch, H), nx, z1 - 0.28, z1 + 0.06);
    for (const t of k.towers) {
      box(t, base - 0.3, k.yBell - 0.1, 'shaft');
      box(grow(t, 0.09), k.yShaft - 0.12, k.yShaft, 'trim');
      box(grow(t, 0.12), k.yBell - 0.1, k.yBell + 0.12, 'trim');
      const x = (t.x0 + t.x1) / 2, z = (t.z0 + t.z1) / 2, y = k.yBell + 0.12, s = k.side / 2 - 0.12;
      if (sea === 'rio') continue; // a tiled pyramid (heights.ts roof, iberian.ts pitched)
      for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box({ x0: x + i * s - 0.11, x1: x + i * s + 0.11, z0: z + j * s - 0.11, z1: z + j * s + 0.11 }, y, y + 0.42, 'trim');
      out.push({ t: 'dome', x, z, r: k.side * 0.42, y0: y, point: sea === 'recife' ? 0.8 : 0.15, segs: 10, rings: 5, role: 'dome' });
    }
    return out;
  }
  if (sea === 'lima' && b.w >= 4 && b.d >= 4 && !(b.features as readonly string[]).includes('crenellated')) {
    // on the roof: a small mud room, or a mat on four poles
    const e = ch.ornament ? x0 + 0.35 : x1 - 2.05;
    box({ x0: e, x1: e + 1.7, z0: z0 + 0.35, z1: z0 + 1.65 }, ch.ornament ? H - 0.1 : H + 1.5, ch.ornament ? H + 1.6 : H + 1.58, ch.ornament ? 'wall' : 'mat');
  }
  if (sea === 'recife' && b.roof === 'gable' && b.ridge === 'z') {
    const half = b.w / 2;
    const pts = overseasGable('scroll', half, half * OVERSEAS.recifePitch, H), y = pts[pts.length - 1][1];
    gableSlabs(out, pts, cx, z1 - 0.28, z1 + 0.06);
    // the foot of the finial
    box({ x0: cx - 0.09, x1: cx + 0.09, z0: z1 - 0.18, z1 }, y, y + 0.12, 'measure');
  }
  return out;
}

// ---------------- the kit pipeline in solids ----------------
/** variant bits (mirrors variantChoices in src/port/build/seed.ts) */
function variantChoices(variant: number) {
  const v = variant & 15;
  return { tint: v & 3, accent: (v >> 2) & 3, ornament: ((v >> 1) & 1) ^ ((v >> 3) & 1) };
}

interface Ridge {
  y: number;
  alongX: boolean;
  a0: number;
  a1: number;
  cm: number;
}

/** Crown square of a tower-proportioned building (mirrors towerPlan in src/port/build/common.ts). */
export interface TowerCrown extends Rect {
  side: number;
  crown: 'belfry' | 'battlements';
  /** crown square == whole footprint */
  square: boolean;
}

export interface BuildingModel {
  style: HeightStyle;
  /** highest ground under the footprint */
  base: number;
  /** wall top */
  eave: number;
  tower: TowerCrown | null;
  solids: Solid[];
}

const DOME_RISE = (r: number, point: number) => r * (1 + point * 0.45); // geom.ts dome()

/**
 * The solids one building is drawn with (footprint cells only), in the style that draws it:
 * `b.style ?? portStyle`, falling back to iberian like the kit registry. `base` is the highest
 * ground under the footprint (water counts as 0).
 */
export function buildingModel(b0: Building, portStyle: StyleId | string, base: number): BuildingModel {
  const style = heightStyle(b0.style ?? portStyle);
  const T: StyleHeights = STYLE_HEIGHTS[style];
  const shape: Shape | null = style in SHAPES ? SHAPES[style as keyof typeof SHAPES] : null;
  const b: Building = style === 'english' ? enPrepare(b0) : shape ? shape.prepare(b0) : style === 'iberian' ? iberianPrepare(b0) : T.templeRidgeZ && b0.kind === 'temple' && b0.roof === 'gable' ? { ...b0, ridge: 'z' } : b0;
  const feats = new Set<string>([...b.features, ...(T.crenelKinds.includes(b.kind) ? ['crenellated'] : [])]);
  const ch = variantChoices(b.variant);
  const x0 = b.x;
  const x1 = b.x + b.w;
  const z0 = b.z;
  const z1 = b.z + b.d;
  const W = b.w;
  const D = b.d;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const H = base + b.floors * b.floorHeight;
  const S: Solid[] = [];
  const box = (r: Rect, y: number) => S.push({ t: 'box', ...r, y });
  const roofS = (r: Rect, form: RoofSolid['form'], h: number, pitch: number, over: number, alongX = b.ridge === 'x') => {
    const along = form === 'hip' ? r.x1 - r.x0 >= r.z1 - r.z0 : alongX;
    S.push({ t: 'roof', ...r, form, alongX: along, H: h, pitch, over });
  };
  /** a dome as the kit builds it (segs x rings facets); returns its full apex like geom.ts dome() */
  const domeS = (x: number, z: number, r: number, y0: number, point: number, segs: number, rings: number) => {
    const solid = domeSolidRise(r, point, segs, rings);
    if (solid > 0) S.push({ t: 'dome', cx: x, cz: z, r, y0, rise: DOME_RISE(r, point), solid, inner: r * Math.cos(Math.PI / segs) });
    return y0 + DOME_RISE(r, point);
  };
  const disc = (x: number, z: number, r: number, y: number, sides = 8) => S.push({ t: 'disc', cx: x, cz: z, r, y, inner: r * Math.cos(Math.PI / sides) });
  /** indian.ts kalasam (scale k): a copper rod with three stacked rings; a ring's hexagonal cap counts when it covers MIN_TOP_AREA */
  const kalasam = (x: number, z: number, y: number, k: number) => {
    for (const [at, r] of [[0.15, 0.1], [0.33, 0.08], [0.48, 0.06]] as const) if (2.598 * (r * k) ** 2 >= MIN_TOP_AREA) disc(x, z, r * k, y + (at + r) * k, 6);
  };
  const cone = (x: number, z: number, r: number, y0: number, h: number) => {
    S.push({ t: 'cone', cx: x, cz: z, r, y0, h, inner: r * Math.cos(Math.PI / 14) }); // sahel.ts cone(): 14 sides
    return y0 + h;
  };
  const sq = (x: number, z: number, h: number): Rect => ({ x0: x - h, x1: x + h, z0: z - h, z1: z + h });
  const FP: Rect = { x0, x1, z0, z1 };
  const crenel = feats.has('crenellated');
  // indian Hindu temple compound / sahel shrine: a temple whose roof is not gable / shed
  const shrine = (style === 'indian' || style === 'sahel') && b.kind === 'temple' && b.roof !== 'gable' && b.roof !== 'shed';
  let parapetTop = H;
  let roofTop = H;
  let ridge: Ridge | null = null;

  const flatRoof = (ph: number, coping: number, strip: number) => {
    const y = H + ph + coping;
    if (coping) {
      // common.ts flatRoof draws the coping as ONE box over the whole footprint (its top face covers
      // the deck), so the whole roof stands at parapet + coping
      box(FP, y);
    } else {
      box(FP, H); // deck
      const t = strip + 0.04;
      box({ x0, x1, z0, z1: z0 + t }, y);
      box({ x0, x1, z0: z1 - t, z1 }, y);
      box({ x0, x1: x0 + t, z0, z1 }, y);
      box({ x0: x1 - t, x1, z0, z1 }, y);
    }
    parapetTop = y;
    roofTop = Math.max(roofTop, y);
  };
  // ---- tower-proportioned (common.ts towerPlan + the kits' tower()) ----
  const tw = towerOf(b, feats, H - base);
  if (style === 'chinese') {
    chineseFacets(b, ch, tw, base, (pts) => {
      const xs = pts.map((p) => p[0]);
      const zs = pts.map((p) => p[2]);
      S.push({ t: 'facet', pts, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) });
    });
    return { style, base, eave: H, tower: tw, solids: S };
  }
  /** the kit's own pieces (englishShape.ts, shapes.ts) as solids */
  const pieces = (list: readonly Mass[] = shape ? shape.masses(b, ch, tw, base) : (enMasses(b, ch, tw, base) as Mass[])) => {
    for (const m of list) {
      if (m.t === 'box') box(m, m.y1);
      else if (m.t === 'dome') domeS(m.x, m.z, m.r, m.y0, m.point, m.segs, m.rings);
      else if (m.r1 > 0) disc(m.x, m.z, m.r1, m.y1, m.seg);
      else S.push({ t: 'cone', cx: m.x, cz: m.z, r: m.r0, y0: m.y0, h: m.y1 - m.y0, inner: m.r0 * Math.cos(Math.PI / m.seg) });
    }
  };
  // the Cairo, Tunis and Slave Coast houses are nothing but their pieces
  const town = style === 'arabian' ? arabianForm(b) : null, coast = style === 'sahel' ? sahelForm(b) : null;
  if (town || coast) {
    const facet = (pts: [number, number, number][]) => {
      const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[2]);
      S.push({ t: 'facet', pts, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) });
    };
    for (const m of town ? arabianPieces(b, town, ch, base) : sahelPieces(b, coast as SahelForm, base)) {
      if (m.t === 'box') box(m, m.y1);
      else if (m.t === 'roof') roofS(m, m.form, m.y0, m.pitch, m.over, m.alongX);
      else if (m.t === 'dome') {
        if (m.r < 1) { domeS(m.x, m.z, m.r, m.y0, m.point, m.segs, m.rings); continue; }
        // a big dome is steep where it leaves a cell: measured facet by facet
        let out = 1;
        const P = (i: number, k: number): [number, number, number] => { const a = (i / m.segs) * Math.PI * 2, e = ((k / m.rings) * Math.PI) / 2, r = k === m.rings ? 0 : m.r * out * Math.cos(e) * (1 - m.point * 0.18 * Math.sin(e) ** 3); return [m.x + Math.cos(a) * r, m.y0 + m.r * Math.sin(e) * (1 + m.point * 0.45), m.z + Math.sin(a) * r]; };
        for (let i = 0; i < m.segs; i++) for (let k = 0; k < m.rings; k++) {
          // the kit's carved domes: zigzags split every other facet the other way, ribs stand a little proud
          const carved = m.role === 'carved', zigzag = ch.accent % 2 === 0, up = carved && zigzag && i & 1;
          out = carved && !zigzag && !(i & 1) ? 1.035 : 1;
          facet([P(i, k), P(i + 1, k), P(up ? i : i + 1, k + 1)]);
          if (k < m.rings - 1) facet([P(up ? i + 1 : i, k), P(i + 1, k + 1), P(i, k + 1)]);
        }
      } else if (m.t === 'vault') {
        const k = (m.alongX ? m.z1 - m.z0 : m.x1 - m.x0) / 2, c0 = m.alongX ? (m.z0 + m.z1) / 2 : (m.x0 + m.x1) / 2, pr = vaultProfile(k, m.rise), at = (a: number, [o, y]: [number, number]): [number, number, number] => (m.alongX ? [a, m.y0 + y, c0 + o] : [c0 + o, m.y0 + y, a]);
        const [a0, a1] = m.alongX ? [m.x0, m.x1] : [m.z0, m.z1];
        for (let i = 0; i < VAULT_SEGS; i++) facet([at(a0, pr[i]), at(a1, pr[i]), at(a1, pr[i + 1]), at(a0, pr[i + 1])]);
      } else if (m.r1 === 0) S.push({ t: 'cone', cx: m.x, cz: m.z, r: m.r0, y0: m.y0, h: m.y1 - m.y0, inner: m.r0 * Math.cos(Math.PI / m.seg) });
      else {
        const P = (i: number, r: number, y: number): [number, number, number] => { const a = ((2 * i + 1) * Math.PI) / m.seg; return [m.x + Math.cos(a) * r, y, m.z + Math.sin(a) * r]; };
        facet(Array.from({ length: m.seg }, (_, i) => P(i, m.r1, m.y1)));
        // a drum that leans in visibly (an earth bastion, a gallery's canopy): its sides count too
        if (m.r0 - m.r1 > 0.1) for (let i = 0; i < m.seg; i++) { facet([P(i, m.r0, m.y0), P(i + 1, m.r0, m.y0), P(i + 1, m.r1, m.y1)]); facet([P(i, m.r0, m.y0), P(i + 1, m.r1, m.y1), P(i, m.r1, m.y1)]); }
      }
    }
    return { style, base, eave: H, tower: tw, solids: S };
  }
  if (tw && (style === 'english' || shape) && tw.crown === 'belfry') {
    // a tower mill stands well inside its footprint: its pieces are all there is
    if (!(style === 'northern' && isMill(b)) && (shape || b.kind !== 'landmark')) box(FP, H);
    pieces();
    return { style, base, eave: H, tower: tw, solids: S };
  }
  if (tw) {
    const square = tw.square;
    if (tw.crown === 'battlements' && style === 'arabian' && arabianDrum(b)) {
      // arabian.ts drumTower: a sunk gun platform inside a round parapet with merlons
      disc(cx, cz, (W / 2) * DRUM.taper, H, 20);
      const y = H + DRUM.parapet + DRUM.merlon, t = 0.4;
      box({ x0, x1, z0, z1: z0 + t }, y);
      box({ x0, x1, z0: z1 - t, z1 }, y);
      box({ x0, x1: x0 + t, z0, z1 }, y);
      box({ x0: x1 - t, x1, z0, z1 }, y);
    } else if (tw.crown === 'battlements') {
      box({ x0: x0 - 0.3, x1: x1 + 0.3, z0: z0 - 0.3, z1: z1 + 0.3 }, H + 0.75);
      for (const [x, z] of [[x0, z1], [x1, z1], [x0, z0], [x1, z0]] as const) {
        if (T.tower.bartizan === 'square') box(sq(x, z, 0.36), H + 1.0);
        else {
          disc(x, z, 0.38, H + 1.0);
          domeS(x, z, 0.46, H + 1.0, 1, 8, 3);
        }
      }
    } else if (T.tower.crown === 'spire') {
      // sahel: the spire sits on the wall top whatever the shape, no crown block
      const raise = !square && style !== 'sahel';
      if (raise) flatRoof(T.tower.belfryParapet, T.tower.belfryCoping, 0.2);
      const y = H + (raise ? 0.52 : 0);
      if (style !== 'sahel') box({ x0: tw.x0 - 0.14, x1: tw.x1 + 0.14, z0: tw.z0 - 0.14, z1: tw.z1 + 0.14 }, y);
      for (const [x, z] of [[tw.x0, tw.z0], [tw.x1, tw.z0], [tw.x0, tw.z1], [tw.x1, tw.z1]] as const) {
        box(sq(x, z, 0.13), y + 0.55);
        domeS(x, z, 0.13, y + 0.55, 1, 6, 2);
      }
      roofS({ x0: tw.x0 + 0.12, x1: tw.x1 - 0.12, z0: tw.z0 + 0.12, z1: tw.z1 - 0.12 }, 'hip', y, 2.6, 0.05);
      // iberian temple / landmark spires carry a cross: its arm (0.5 x 0.08) counts
      if (style === 'iberian' && (b.kind === 'temple' || b.kind === 'landmark')) {
        const tx = (tw.x0 + tw.x1) / 2;
        const tz = (tw.z0 + tw.z1) / 2;
        box({ x0: tx - 0.25, x1: tx + 0.25, z0: tz - 0.04, z1: tz + 0.04 }, y + (tw.side / 2 - 0.12) * 2.6 + 0.58);
      }
    } else {
      // arabian minaret
      if (!square) flatRoof(T.tower.belfryParapet, 0, 0.2);
      const y = H + (square ? 0 : 0.5);
      box({ x0: tw.x0 - 0.22, x1: tw.x1 + 0.22, z0: tw.z0 - 0.22, z1: tw.z1 + 0.22 }, y + 0.14);
      const hs = tw.side * 0.32;
      const tx = (tw.x0 + tw.x1) / 2;
      const tz = (tw.z0 + tw.z1) / 2;
      box(sq(tx, tz, hs + 0.08), y + 1.64);
      domeS(tx, tz, hs * 0.95, y + 1.64, 0.8, 8, 3);
    }
    return { style, base, eave: H, tower: tw, solids: S };
  }

  // ---- roof ----
  const pitched = (form: RoofSolid['form'], pitch: number, over: number) => {
    roofS(FP, form, H, pitch, over);
    const alongX = form === 'shed' ? true : form === 'hip' ? W >= D : b.ridge === 'x';
    const half = form === 'shed' ? 0 : (alongX ? D : W) / 2;
    const y = form === 'shed' ? H + (D + over) * pitch : H + half * pitch;
    const [a0, a1] = alongX ? [x0, x1] : [z0, z1];
    ridge = { y, alongX, a0: form === 'hip' ? a0 + half : a0, a1: form === 'hip' ? a1 - half : a1, cm: form === 'shed' ? z0 : alongX ? cz : cx };
    roofTop = y;
  };
  const over = crenel ? -0.24 : T.over;
  const shedOver = crenel ? -0.24 : T.shed.over;
  /** indian tieredRoof: each tier inset, its eave lifted 0.45 above the slope below */
  const tiered = (R: Rect & { H: number }, tiers: number, form: 'hip' | 'gable') => {
    let rect = R;
    let top = R.H;
    for (let k = 0; k < tiers; k++) {
      const half = Math.min(rect.x1 - rect.x0, rect.z1 - rect.z0) / 2;
      roofS(rect, k === tiers - 1 ? form : 'hip', rect.H, T.pitch, 0.45);
      top = Math.max(top, rect.H + half * T.pitch);
      if (k === tiers - 1) break;
      const inset = Math.max(0.5, half * 0.42);
      const H2 = rect.H + inset * T.pitch + 0.45;
      rect = { x0: rect.x0 + inset, x1: rect.x1 - inset, z0: rect.z0 + inset, z1: rect.z1 - inset, H: H2 };
      box({ x0: rect.x0 + 0.05, x1: rect.x1 - 0.05, z0: rect.z0 + 0.05, z1: rect.z1 - 0.05 }, H2);
    }
    roofTop = Math.max(roofTop, top);
    // indian.ts setTop: the whole footprint is the ridge span for the features
    const alongX = W >= D;
    ridge = { y: top, alongX, a0: alongX ? x0 : z0, a1: alongX ? x1 : z1, cm: alongX ? cz : cx };
  };
  // iberian overseas: churches and forts are listed whole, houses only differ in their roof
  const sea = style === 'iberian' ? iberianOverseas(b) : null;
  if (sea && (sea === 'fort' || b.kind === 'temple')) {
    if (sea !== 'fort') {
      const k = overseasChurch(b, ch, base);
      if (sea !== 'lima') roofS(k.nave, 'gable', H, k.pitch, OVERSEAS.churchOver, false);
      if (k.aisle) {
        const a = k.aisle, hi = a.H + (a.x1 - a.x0) * OVERSEAS.aislePitch, w = a.east ? hi : a.H, e = a.east ? a.H : hi;
        S.push({ t: 'facet', x0: a.x0, x1: a.x1, z0: a.z0, z1: a.z1, pts: [[a.x0, w, a.z0], [a.x1, e, a.z0], [a.x1, e, a.z1], [a.x0, w, a.z1]] });
      }
      if (sea === 'rio') for (const t of k.towers) roofS(t, 'hip', k.yBell + 0.12, OVERSEAS.capPitch, 0.1);
    }
    const list = overseasMasses(b, ch, base);
    pieces(list);
    for (const m of list) if (m.t === 'box' && m.role === 'guard') roofS({ x0: m.x0, x1: m.x1, z0: m.z0, z1: m.z1 }, 'hip', m.y1, T.pitch, 0.22);
    return { style, base, eave: H, tower: tw, solids: S };
  }
  const isTiered = b.kind === 'temple' || b.kind === 'palace' || b.kind === 'landmark' || (b.kind === 'guild' && b.floors > 1);

  if (style === 'sahel') sahelRoof();
  else if (style === 'indian' && shrine) {
    // the Hindu temple compound builds no roof (kinds.temple below)
  } else if (b.roof === 'gable' || b.roof === 'hip') {
    if (style === 'indian') {
      const tiers = isTiered ? (b.roof === 'hip' ? (b.floors > 1 || b.kind === 'temple' ? 3 : 2) : b.floors > 1 ? 3 : 2) : 1;
      if (b.roof === 'gable' && tiers === 1) pitched('gable', T.pitch, over);
      else tiered({ ...FP, H }, tiers, b.roof);
    } else pitched(b.roof, sea === 'recife' ? OVERSEAS.recifePitch : T.pitch, over);
  } else if (b.roof === 'shed') {
    pitched('shed', T.shed.pitch, shedOver);
  } else if (sea === 'lima') {
    flatRoof(OVERSEAS.limaParapet, 0, T.flat.strip);
  } else if (b.roof === 'flat') {
    flatRoof(T.flat.parapet, T.flat.coping, T.flat.strip);
    if (style === 'arabian') {
      box({ x0, x1, z0: z1 - 0.18, z1 }, H + T.flat.parapet + 0.08); // rounded cap on the front parapet
      roofTop = Math.max(roofTop, H + T.flat.parapet + 0.08);
      if (ch.ornament && !crenel && W >= 3 && D >= 3) {
        const w = Math.min(1.8, W * 0.45);
        const rx = ch.tint % 2 === 1 ? x1 - w - 0.2 : x0 + 0.2;
        const R = { x0: rx, x1: rx + w, z0: z0 + 0.2, z1: z0 + 0.2 + Math.min(1.6, D * 0.5) };
        const top = H + 1.9;
        if (ch.accent % 2 === 0) {
          box({ x0: R.x0 - 0.05, x1: R.x1 + 0.05, z0: R.z0 - 0.05, z1: R.z1 + 0.05 }, top + 0.12);
          roofTop = Math.max(roofTop, domeS((R.x0 + R.x1) / 2, (R.z0 + R.z1) / 2, Math.min(w, R.z1 - R.z0) * 0.42, top + 0.12, 0.5, 10, 4));
        } else {
          box({ x0: R.x0 - 0.05, x1: R.x1 + 0.05, z0: R.z0 - 0.05, z1: R.z1 + 0.05 }, top + 0.35);
          roofTop = Math.max(roofTop, top + 0.35);
        }
      }
    } else if (style === 'iberian' && ch.ornament && !crenel && W >= 3 && D >= 3) {
      const R = { x0: x0 + 0.5, x1: x0 + 1.9, z0: z0 + 0.4, z1: z0 + 1.6 };
      box(R, H + 1.5);
      roofS(R, 'hip', H + 1.5, T.pitch, 0.2);
      roofTop = Math.max(roofTop, H + 2.3);
    } else if (style === 'swahili' && ch.ornament && !crenel && b.kind !== 'temple') roofShelter();
  } else if (style === 'english' && b.kind === 'temple') {
    flatRoof(EN.domeDeck, EN.coping, EN.strip); // the unfinished dome is one of the pieces
  } else {
    // dome
    const Dm = T.dome;
    if (Dm.form === 'drum') {
      flatRoof(Dm.deck, Dm.coping, T.flat.strip);
      const r = Math.max(0.8, Math.min(W, D) * Dm.radius);
      disc(cx, cz, r + 0.08, H + Dm.drum + 0.02);
      const top = domeS(cx, cz, r, H + Dm.drum, Dm.point, 12, 5);
      disc(cx, cz, 0.16, top + Dm.lantern, 6);
      roofTop = top + 0.75;
    } else if (Dm.form === 'row') {
      flatRoof(Dm.deck, Dm.coping, T.flat.strip);
      const r = Math.max(0.8, Math.min(W, D) * Dm.radius);
      const along = W >= D;
      const span = along ? W : D;
      const n = Math.max(1, Math.min(3, Math.floor(span / (2 * r + 0.6))));
      for (let i = 0; i < n; i++) {
        const s = (i + 0.5) / n;
        const dx = along ? x0 + s * W : cx;
        const dz = along ? cz : z0 + s * D;
        disc(dx, dz, r + 0.06, H + Dm.drum, 12);
        roofTop = Math.max(roofTop, domeS(dx, dz, r, H + Dm.drum, Dm.point, 12, 5));
      }
    } else if (Dm.form === 'mainDome') {
      flatRoof(Dm.deck, 0, T.flat.strip);
      roofTop = Math.max(roofTop, mainDome(cx, cz, Math.max(0.8, Math.min(W, D) * Dm.radius), H) + 0.7); // + jamur finial
    } else if (Dm.form === 'pyramid') {
      // indian: a pyramid over the central square (a flat terrace around it when not square)
      const s = Math.min(W, D);
      if (W !== D) flatRoof(Dm.flatParapet, Dm.coping, T.flat.strip);
      roofS({ x0: cx - s / 2, x1: cx + s / 2, z0: cz - s / 2, z1: cz + s / 2 }, 'hip', H, T.pitch, Dm.over);
      roofTop = Math.max(roofTop, H + (s / 2) * T.pitch);
    }
  }

  function mainDome(x: number, z: number, r: number, y0: number): number {
    // arabian.ts mainDome: square drum, stucco cap, ring, pointed dome
    box(sq(x, z, r + 0.16), y0 + 0.8);
    return domeS(x, z, r, y0 + 1.0, 0.7, 14, 6);
  }
  function roofShelter(): void {
    // swahili.ts roofShelter: thatched hip on four poles
    if (W < 3 || D < 3) return;
    const w = Math.min(1.8, W * 0.45);
    const rx = ch.tint % 2 === 1 ? x1 - w - 0.3 : x0 + 0.3;
    const R = { x0: rx, x1: rx + w, z0: z0 + 0.3, z1: z0 + 1.6 };
    roofS(R, 'hip', H + 1.6, 0.8, 0.25);
    roofTop = Math.max(roofTop, H + 1.6 + 0.8 * (Math.min(w, 1.3) / 2 + 0.25));
  }
  const crenellate = (ph: number, mh: number) => {
    const onFlat = parapetTop > H + 1e-3;
    const y = onFlat ? parapetTop : H + ph;
    const t = 0.22;
    if (!onFlat) {
      box({ x0, x1, z0, z1: z0 + t }, y);
      box({ x0, x1, z0: z1 - t, z1 }, y);
      box({ x0, x1: x0 + t, z0, z1 }, y);
      box({ x0: x1 - t, x1, z0, z1 }, y);
    }
    box({ x0, x1, z0, z1: z0 + t }, y + mh);
    box({ x0, x1, z0: z1 - t, z1 }, y + mh);
    box({ x0, x1: x0 + t, z0: z0 + 0.42, z1: z1 - 0.42 }, y + mh);
    box({ x0: x1 - t, x1, z0: z0 + 0.42, z1: z1 - 0.42 }, y + mh);
    parapetTop = y;
    roofTop = Math.max(roofTop, y + mh);
  };

  function sahelRoof(): void {
    // sahel.ts roundOrOpen / rectRoof / the roof parts
    if (b.kind === 'palace' || shrine) return;
    const round = (b.kind === 'house' || b.kind === 'bank' || b.kind === 'landmark') && b.floors === 1 && W === D && W <= 4 && b.roof !== 'shed' && b.roof !== 'flat';
    const open = b.kind === 'market' || b.kind === 'guild' || b.kind === 'landmark';
    if (round) {
      const r = Math.min(W, D) / 2 - 0.12;
      if (b.kind === 'landmark') box(sq(cx, cz, r), base + 0.15);
      roofTop = Math.max(roofTop, roundHouse(cx, cz, r, H));
      return;
    }
    if (open) {
      box({ x0: x0 + 0.05, x1: x1 - 0.05, z0: z0 + 0.05, z1: z1 - 0.05 }, base + 0.12);
      if (b.roof === 'dome') {
        const r = Math.min(W, D) / 2 + T.over;
        roofTop = Math.max(roofTop, cone(cx, cz, r, H - 0.1, r * T.pitch));
      } else pitched(b.roof === 'gable' ? 'gable' : 'hip', T.pitch, T.over);
      return;
    }
    if (sahelTerrace(b)) {
      flatRoof(TERRACE.parapet, 0, TERRACE.strip);
      for (const [x, z] of [[x0, z0], [x1 - 0.36, z0], [x0, z1 - 0.36], [x1 - 0.36, z1 - 0.36]]) box({ x0: x, x1: x + 0.36, z0: z, z1: z + 0.36 }, H + TERRACE.parapet + TERRACE.corner);
      roofTop = H + TERRACE.parapet + TERRACE.corner;
      if (terraceChamber(b)) {
        const c = TERRACE.chamber, rx = ch.tint % 2 === 1 ? x1 - c.w - 0.15 : x0 + 0.15;
        roofTop = H + c.h + c.lip;
        box({ x0: rx, x1: rx + c.w, z0: z0 + 0.1, z1: z0 + 0.1 + c.d }, roofTop);
      }
      return;
    }
    const o = crenel ? -0.2 : T.over;
    if (b.roof === 'gable' || b.roof === 'hip') pitched(b.roof, T.pitch, o);
    else if (b.roof === 'shed') pitched('shed', T.shed.pitch, o);
    else if (b.roof === 'flat') pitched('hip', 0.55, o);
    else roofTop = Math.max(roofTop, cone(cx, cz, Math.hypot(W, D) / 2 + 0.1, H - 0.05, (Math.min(W, D) / 2 + T.over) * T.pitch));
  }
  /** sahel.ts roundHouse: wall radius r, eave yE, thatch cone of radius r + 0.4 */
  function roundHouse(x: number, z: number, r: number, yE: number): number {
    const R = r + 0.4;
    return cone(x, z, R, yE - 0.4 * T.pitch * 0.6, R * T.pitch);
  }

  if (style === 'english' || shape) {
    if (crenel) crenellate(T.crenel.parapet, T.crenel.merlon);
    pieces();
    return { style, base, eave: H, tower: tw, solids: S };
  }

  if (sea) {
    const list = overseasMasses(b, ch, base);
    pieces(list);
    for (const m of list) if (m.t === 'box') roofTop = Math.max(roofTop, m.y1);
  }

  // ---- features, registry order: arcade, belltower, balcony, crenellated, chimney, sign ----
  if (feats.has('belltower') && !shrine && style !== 'sahel') {
    const R = ridge as Ridge | null;
    if (style === 'iberian' || style === 'arabian') {
      const s = Math.min(W >= 4 ? (style === 'iberian' ? 2 : 1.8) : style === 'iberian' ? 1.6 : 1.5, W, D);
      const o = style === 'iberian' ? 0.06 : 0.07;
      const east = !ch.ornament;
      const tx0 = east ? x1 - s : x0 - o;
      const tx1 = east ? x1 + o : x0 + s;
      const t = { x0: tx0, x1: tx1, z0: z1 - s, z1: z1 + o };
      if (style === 'iberian') {
        const top = Math.max(roofTop, parapetTop) + 2.8;
        box({ x0: t.x0 - 0.1, x1: t.x1 + 0.1, z0: t.z0 - 0.1, z1: t.z1 + 0.1 }, top);
        roofS(t, 'hip', top, 1.0, 0.16);
        const apex = top + (t.x1 - t.x0) / 2;
        // a temple's cross arm on the iron rod (0.44 x 0.08) counts; the ball finial does not
        if (b.kind === 'temple') box({ x0: (t.x0 + t.x1) / 2 - 0.22, x1: (t.x0 + t.x1) / 2 + 0.22, z0: (t.z0 + t.z1) / 2 - 0.04, z1: (t.z0 + t.z1) / 2 + 0.04 }, apex + 0.5);
        roofTop = Math.max(roofTop, apex + 0.85);
      } else {
        const top = Math.max(roofTop, parapetTop) + 4.2;
        box({ x0: t.x0 - 0.14, x1: t.x1 + 0.14, z0: t.z0 - 0.14, z1: t.z1 + 0.14 }, top);
        const hs = (t.x1 - t.x0) * 0.32;
        const mx = (t.x0 + t.x1) / 2;
        const mz = (t.z0 + t.z1) / 2;
        box(sq(mx, mz, hs + 0.08), top + 1.35);
        roofTop = Math.max(roofTop, domeS(mx, mz, hs * 0.95, top + 1.35, 0.8, 8, 3));
      }
    } else if (style === 'swahili') {
      const r = 0.55;
      const x = !ch.ornament ? x1 - r - 0.1 : x0 + r + 0.1;
      const z = z0 + r + 0.1;
      const top = Math.max(parapetTop, R ? R.y : H) + 2.2;
      disc(x, z, r + 0.07, top + 0.12, 12);
      roofTop = Math.max(roofTop, domeS(x, z, r * 0.85, top + 0.12, 0.3, 10, 4));
    } else if (!R) {
      // indian ventilator tier (a ridge only gets copper finials)
      const y = parapetTop + 1.0;
      roofS(sq(cx, cz, 0.8), 'hip', y, T.pitch, 0.3);
      roofTop = Math.max(roofTop, y + 0.8 * T.pitch);
    } else {
      // copper finials along the ridge: two at 1.2, a 1.5 one in the middle
      const mx = R.alongX ? (R.a0 + R.a1) / 2 : R.cm;
      const mz = R.alongX ? R.cm : (R.a0 + R.a1) / 2;
      const off = Math.min(1.2, (R.a1 - R.a0) * 0.3);
      for (const sgn of [-1, 1]) kalasam(R.alongX ? mx + sgn * off : mx, R.alongX ? mz : mz + sgn * off, R.y - 0.15, 1.2);
      kalasam(mx, mz, R.y - 0.15, 1.5);
    }
  }
  if (crenel && !shrine && style !== 'sahel') crenellate(T.crenel.parapet, T.crenel.merlon);
  else if (crenel && style === 'sahel' && sahelTerrace(b)) crenellate(0, TERRACE.merlon);
  if (feats.has('chimney') && !shrine) {
    const R = ridge as Ridge | null;
    if (style === 'sahel') {
      if (R && b.kind !== 'palace' && b.kind !== 'market' && b.kind !== 'guild' && b.kind !== 'landmark') {
        const hx = R.alongX ? R.a0 + (R.a1 - R.a0) * 0.3 : R.cm;
        const hz = R.alongX ? R.cm : R.a0 + (R.a1 - R.a0) * 0.3;
        roofS(sq(hx, hz, 0.4), 'hip', R.y + 0.25, T.pitch, 0.12);
        roofTop = Math.max(roofTop, R.y + 0.25 + 0.52 * T.pitch);
      }
    } else if (style === 'iberian') {
      const a = ch.ornament ? 0.22 : 0.78;
      let x: number;
      let z: number;
      if (R) {
        const along = Math.max(R.a0 + 0.4, Math.min(R.a1 - 0.4, R.a0 + (R.a1 - R.a0) * a));
        [x, z] = R.alongX ? [along, R.cm + 0.35] : [R.cm + 0.35, along];
      } else {
        x = x0 + 0.5 + (W - 1) * a;
        z = z0 + 0.5;
      }
      const top = (R ? R.y : parapetTop) + 1.05;
      box({ x0: x - 0.32, x1: x + 0.32, z0: z - 0.28, z1: z + 0.28 }, top + 0.1);
      roofTop = Math.max(roofTop, top + 0.1);
    } else if (style === 'arabian') {
      const x = !ch.ornament ? x1 - 0.7 : x0 + 0.7;
      const top = Math.max(parapetTop, R ? R.y : H) + 1.7;
      box(sq(x, z0 + 0.7, 0.375 + 0.06), top + 0.1);
      roofTop = Math.max(roofTop, top + 0.32);
    } else if (style === 'swahili') {
      if (!R) roofShelter();
      else {
        const hx = R.alongX ? R.a0 + (R.a1 - R.a0) * 0.3 : R.cm;
        const hz = R.alongX ? R.cm : R.a0 + (R.a1 - R.a0) * 0.3;
        const rect = R.alongX ? { x0: hx - 0.55, x1: hx + 0.55, z0: hz - 0.4, z1: hz + 0.4 } : { x0: hx - 0.4, x1: hx + 0.4, z0: hz - 0.55, z1: hz + 0.55 };
        roofS(rect, 'hip', R.y + 0.35, 0.6, 0.1);
        roofTop = Math.max(roofTop, R.y + 0.65);
      }
    } else if (!R) {
      const x = x0 + 0.7;
      const z = z0 + 0.7;
      box(sq(x, z, 0.3), parapetTop + 0.8);
      roofS(sq(x, z, 0.4), 'hip', parapetTop + 0.8, T.pitch, 0.15);
      roofTop = Math.max(roofTop, parapetTop + 0.8 + 0.4 * T.pitch);
    } else {
      const hx = R.alongX ? R.a0 + (R.a1 - R.a0) * 0.3 : R.cm;
      const hz = R.alongX ? R.cm : R.a0 + (R.a1 - R.a0) * 0.3;
      const rect = R.alongX ? { x0: hx - 0.4, x1: hx + 0.4, z0: hz - 0.35, z1: hz + 0.35 } : { x0: hx - 0.35, x1: hx + 0.35, z0: hz - 0.4, z1: hz + 0.4 };
      roofS(rect, 'hip', R.y + 0.3, T.pitch, 0.12);
      roofTop = Math.max(roofTop, R.y + 0.3 + 0.35 * T.pitch);
    }
  }

  // ---- kind crowns ----
  const R = ridge as Ridge | null;
  if (style === 'iberian') {
    if (b.kind === 'landmark') {
      for (const [x, z] of [[x0, z1], [x1, z1], [x0, z0], [x1, z0]] as const) {
        disc(x, z, 0.42, parapetTop + 0.7);
        domeS(x, z, 0.5, parapetTop + 0.7, 1, 8, 3);
      }
      roofTop = Math.max(roofTop, parapetTop + 1.5);
    } else if (b.kind === 'temple' && !(R && !R.alongX && b.roof === 'gable')) {
      // the cross on the roof top: its base block and arm cover enough of the cell
      box(sq(cx, cz, 0.12), roofTop + 0.2);
      box({ x0: cx - 0.25, x1: cx + 0.25, z0: cz - 0.04, z1: cz + 0.04 }, roofTop + 0.76);
    }
  } else if (style === 'arabian') {
    if (b.kind === 'palace' && !crenel) crenellate(T.crenel.parapet, T.crenel.merlon);
    else if (b.kind === 'temple' && b.roof !== 'dome') {
      const r = Math.max(0.7, Math.min(W, D) * 0.3);
      mainDome(cx, z0 + r + 0.3, r, R ? R.y - 0.2 : H);
    } else if (b.kind === 'landmark') {
      const top = parapetTop + 1.4;
      for (const [x, z] of [[x0, z1 - 1], [x1 - 1, z1 - 1], [x0, z0], [x1 - 1, z0]] as const) {
        box({ x0: x, x1: x + 1, z0: z, z1: z + 1 }, top);
        // stepped merlons along its north and south edges (0.16 deep, centred 0.04 outside the edge)
        for (const e of [z - 0.04, z + 1 + 0.04]) box({ x0: x - 0.04, x1: x + 1.04, z0: e - 0.08, z1: e + 0.08 }, top + 0.4);
      }
      roofTop = Math.max(roofTop, top + 0.4);
    }
  } else if (style === 'swahili') {
    if (b.kind === 'palace' && !crenel) crenellate(T.crenel.parapet, T.crenel.merlon);
    else if (b.kind === 'landmark') {
      const s = Math.min(W, D);
      const r = Math.max(0.35, Math.min(0.6, s * 0.14));
      const pz = z0 + r + 0.15;
      const top = parapetTop + Math.max(3.2, s * 1.1);
      box(sq(cx, pz, r + 0.2), parapetTop + 0.6);
      disc(cx, pz, r + 0.1, top + 0.16);
      roofTop = Math.max(roofTop, domeS(cx, pz, r * 0.6, top + 0.16, 0.5, 8, 3));
    }
  } else if (style === 'indian' && shrine) templeCompound();
  else if (style === 'indian') {
    if (b.kind === 'landmark' && R) kalasam(R.alongX ? (R.a0 + R.a1) / 2 : R.cm, R.alongX ? R.cm : (R.a0 + R.a1) / 2, R.y - 0.15, 1.3);
    if (b.kind === 'palace' && b.door === 'south') {
      // the entrance porch: a gable (ridge north-south) on posts in front of the door; its 0.3 eave reaches over the front row
      const dt = doorT(face('south'));
      roofS({ x0: x0 + dt - 0.95, x1: x0 + dt + 0.95, z0: z1, z1: z1 + 1.7 }, 'gable', base + 2.7, T.pitch, 0.3, false);
    }
  }
  else if (style === 'sahel') {
    if (b.kind === 'palace') chiefCompound();
    else if (shrine) sahelShrine();
  }

  /** a fence / enclosure wall `depth` thick inside every footprint edge, open for `gap` either side of the door */
  function fence(y: number, depth: number, gap: number): void {
    for (const side of ['south', 'north', 'east', 'west'] as const) {
      const f = face(side);
      const runs: [number, number][] = side === b.door ? [[0, doorT(f) - gap], [doorT(f) + gap, f.len]] : [[0, f.len]];
      for (const [t0, t1] of runs) {
        if (t1 - t0 < 0.05) continue;
        const p = fp(f, t0, 0);
        const q = fp(f, t1, -depth);
        box({ x0: Math.min(p[0], q[0]), x1: Math.max(p[0], q[0]), z0: Math.min(p[1], q[1]), z1: Math.max(p[1], q[1]) }, y);
      }
    }
  }
  function chiefCompound(): void {
    // sahel.ts chiefCompound: stake palisade 1.9, gateway with a thatched hood, the great house
    // (hip over one floor) at the back, two round huts in the front corners of the yard
    fence(base + 1.9, 0.12, 0.8);
    const f = face(b.door);
    const dt = doorT(f);
    const g0 = fp(f, dt - 1.0, 0);
    const g1 = fp(f, dt + 1.0, -0.67);
    box({ x0: Math.min(g0[0], g1[0]), x1: Math.max(g0[0], g1[0]), z0: Math.min(g0[1], g1[1]), z1: Math.max(g0[1], g1[1]) }, base + 1.9 + 0.75);
    const hw = Math.min(2.2, W * 0.3);
    const R = { x0: cx - hw, x1: cx + hw, z0: z0 + 0.4, z1: z0 + 0.4 + Math.min(2.4, D * 0.4) };
    box(R, base + b.floorHeight);
    roofS(R, 'hip', base + b.floorHeight, T.pitch, T.over);
    const r = Math.min(0.85, D * 0.15);
    for (const s of [-1, 1]) {
      const hx = s < 0 ? x0 + r + 0.45 : x1 - r - 0.45;
      const hz = R.z1 + r + 0.6;
      if (hz + r > z1 - 0.4) continue;
      roundHouse(hx, hz, r, base + 2.0);
    }
  }
  function sahelShrine(): void {
    // sahel.ts shrine: woven mat screen 1.4, a round hut at the back, a carved post
    fence(base + 1.4, 0.12, 0.7);
    const r = Math.max(0.8, Math.min(1.4, Math.min(W, D) * 0.25));
    const hz = z0 + r + 0.5;
    roundHouse(cx, hz, r, base + Math.min(b.floorHeight, 2.4));
    const px = cx + Math.min(1.2, W * 0.25);
    const pz = Math.min(z1 - 0.6, hz + r + 1.0);
    box(sq(px, pz, 0.12), base + 1.5);
    disc(px, pz, 0.16, base + 1.85);
  }
  function doorT(f: ReturnType<typeof face>): number {
    const mid = Math.floor((f.len - 1) / 2) + 0.5;
    return f.side === 'south' || f.side === 'west' ? mid : f.len - mid;
  }

  function templeCompound(): void {
    // indian.ts templeCompound: enclosure walls with a tiled coping, gatehouse, sanctum with a
    // two-tier pyramid at the back; the 6-unit copper flagstaff is thin
    fence(base + 1.7 + 0.16, 0.38, 1.1);
    const f = face(b.door);
    const dt = doorT(f);
    const g0 = fp(f, dt - 1.0, -1.1);
    const g1 = fp(f, dt + 1.0, 0.5);
    const G = { x0: Math.min(g0[0], g1[0]), x1: Math.max(g0[0], g1[0]), z0: Math.min(g0[1], g1[1]), z1: Math.max(g0[1], g1[1]) };
    box(G, base + 0.2);
    roofS(G, 'hip', base + 2.3, T.pitch, 0.45);
    const s = Math.max(2, Math.min(W, D) * 0.45);
    const back = z0 + 0.6;
    const Sq = { x0: cx - s / 2, x1: cx + s / 2, z0: back, z1: back + s };
    const top = base + Math.max(2.4, H - base - 0.8);
    box({ x0: Sq.x0 - 0.26, x1: Sq.x1 + 0.26, z0: Sq.z0 - 0.26, z1: Sq.z1 + 0.26 }, base + 0.4);
    box({ x0: Sq.x0 - 0.2, x1: Sq.x1 + 0.2, z0: Sq.z0 - 0.2, z1: Sq.z1 + 0.2 }, base + 0.6);
    box(Sq, top);
    roofS(Sq, 'hip', top, T.pitch, 0.55);
    const inset = s * 0.25;
    const H2 = top + inset * T.pitch + 0.45;
    const R2 = { x0: Sq.x0 + inset, x1: Sq.x1 - inset, z0: Sq.z0 + inset, z1: Sq.z1 - inset };
    box({ x0: R2.x0 + 0.05, x1: R2.x1 - 0.05, z0: R2.z0 + 0.05, z1: R2.z1 - 0.05 }, H2);
    roofS(R2, 'hip', H2, T.pitch, 0.3);
    roofTop = Math.max(roofTop, H2 + (s / 2 - inset) * T.pitch);
    kalasam(cx, back + s / 2, H2 + (s / 2 - inset) * T.pitch - 0.1, 1.3);
    // flagstaff plinth and the lamp pillar on the axis between gate and sanctum
    const mid = (Sq.z1 + 0.5 + fp(f, dt, -1.1)[1]) / 2;
    const off = Math.min(0.9, s * 0.3);
    box(sq(cx - off, mid, 0.3), base + 0.45);
    box({ x0: cx - off - 0.25, x1: cx - off + 0.25, z0: mid - 0.04, z1: mid + 0.04 }, base + 5.66); // the flagstaff's crossbar (0.5 x 0.08); the staff itself is thin
    // indian.ts lampPillar: laterite base blocks, then seven brass lamp discs narrowing upward
    const ly = base + 0.2;
    box(sq(cx + off, mid, 0.35), ly + 0.2);
    box(sq(cx + off, mid, 0.25), ly + 0.38);
    for (let i = 0; i < 7; i++) disc(cx + off, mid, 0.32 - i * 0.03, ly + 0.6 + (i * (2.6 - 0.9)) / 6 + 0.05, 10);
  }
  function face(side: Building['door']) {
    // geom.ts facesOf: origin a, along u, outward n
    switch (side) {
      case 'south':
        return { side, a: [x0, z1], u: [1, 0], n: [0, 1], len: W } as const;
      case 'north':
        return { side, a: [x1, z0], u: [-1, 0], n: [0, -1], len: W } as const;
      case 'east':
        return { side, a: [x1, z1], u: [0, -1], n: [1, 0], len: D } as const;
      default:
        return { side, a: [x0, z0], u: [0, 1], n: [-1, 0], len: D } as const;
    }
  }
  function fp(f: ReturnType<typeof face>, t: number, d: number): [number, number] {
    return [f.a[0] + f.u[0] * t + f.n[0] * d, f.a[1] + f.u[1] * t + f.n[1] * d];
  }

  return { style, base, eave: H, tower: null, solids: S };
}

/**
 * Mirrors towerPlan (src/port/build/common.ts): 4+ floors, short side <= 4, walls at least twice
 * the short side, and `belltower` or `crenellated` (own features or the kit's kind features).
 * Elongated: the crown is the south square when d >= w, else the east or west square chosen by the
 * variant's `ornament` bit.
 */
function towerOf(b: Building, feats: Set<string>, wallHeight: number): TowerCrown | null {
  const belfry = feats.has('belltower');
  if (!belfry && !feats.has('crenellated')) return null;
  const s = Math.min(b.w, b.d);
  if (b.floors < 4 || s > 4 || wallHeight < 2 * s) return null;
  const crown = belfry ? 'belfry' : 'battlements';
  const square = b.w === b.d;
  if (b.d >= b.w) return { x0: b.x, x1: b.x + b.w, z0: b.z + b.d - s, z1: b.z + b.d, side: s, crown, square };
  const x0 = variantChoices(b.variant).ornament ? b.x : b.x + b.w - s;
  return { x0, x1: x0 + s, z0: b.z, z1: b.z + b.d, side: s, crown, square };
}

/** Solid top of footprint cell (x, z) of a building model (its base where nothing covers the cell). */
export function modelCellTop(m: BuildingModel, x: number, z: number): number {
  let top = m.base;
  for (const s of m.solids) {
    const y = solidCellTop(s, x, z);
    if (y > top) top = y;
  }
  return top;
}
