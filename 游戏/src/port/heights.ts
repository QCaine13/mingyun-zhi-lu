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
import { isMill } from './northernShape.ts';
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
    kinds: 'landmark: corner bartizans to parapet + 0.7, cone 0.5 (+0.73)',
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
    flatExtra: 'ornament: roof room (menzah) to walls + 1.9, + small dome or + 0.35',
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
    flatExtra: '"flat" = low thatched hip, pitch 0.55, eaves 0.4; with roof tile "plastered" = a real flat earth roof (TERRACE): parapet 0.32, corners + 0.14, some variants a roof chamber + 1.65',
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
  const b: Building = style === 'english' ? enPrepare(b0) : shape ? shape.prepare(b0) : T.templeRidgeZ && b0.kind === 'temple' && b0.roof === 'gable' ? { ...b0, ridge: 'z' } : b0;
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
  const pieces = () => {
    for (const m of shape ? shape.masses(b, ch, tw, base) : (enMasses(b, ch, tw, base) as Mass[])) {
      if (m.t === 'box') box(m, m.y1);
      else if (m.t === 'dome') domeS(m.x, m.z, m.r, m.y0, m.point, m.segs, m.rings);
      else if (m.r1 > 0) disc(m.x, m.z, m.r1, m.y1, m.seg);
      else S.push({ t: 'cone', cx: m.x, cz: m.z, r: m.r0, y0: m.y0, h: m.y1 - m.y0, inner: m.r0 * Math.cos(Math.PI / m.seg) });
    }
  };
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
  const isTiered = b.kind === 'temple' || b.kind === 'palace' || b.kind === 'landmark' || (b.kind === 'guild' && b.floors > 1);

  if (style === 'sahel') sahelRoof();
  else if (style === 'indian' && shrine) {
    // the Hindu temple compound builds no roof (kinds.temple below)
  } else if (b.roof === 'gable' || b.roof === 'hip') {
    if (style === 'indian') {
      const tiers = isTiered ? (b.roof === 'hip' ? (b.floors > 1 || b.kind === 'temple' ? 3 : 2) : b.floors > 1 ? 3 : 2) : 1;
      if (b.roof === 'gable' && tiers === 1) pitched('gable', T.pitch, over);
      else tiered({ ...FP, H }, tiers, b.roof);
    } else pitched(b.roof, T.pitch, over);
  } else if (b.roof === 'shed') {
    pitched('shed', T.shed.pitch, shedOver);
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
