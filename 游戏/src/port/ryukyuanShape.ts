// The Ryukyuan kit's roofs, ramparts and towers as plain numbers: styles/ryukyuan.ts draws them, heights.ts
// measures them (through shapes.ts), both from this one list.
//
// Every roof but the lean-to is hipped, against the typhoons: `ryPrepare` turns gable / flat / dome into a hip and
// keeps what the designer asked for in `ry`. heights.ts lays a plain hip of RY.pitch over the footprint; `ryPlan`
// adds what stands above that: thatch swelling over the plain slopes, the upright gables of a hip-and-gable roof,
// ridges, smoke hoods, and the house on a harbour fort. Pieces with role `slope` or `measure` are not drawn as such.
import type { Building } from './layout.ts';
import type { Mass, Shape, Square } from './shapes.ts';

export const RY = {
  /** red tiles: shallow; also the plain hip that heights.ts lays under everything */
  pitch: 0.5,
  over: 0.5,
  shed: { pitch: 0.34, over: 0.42 },
  /** thatch climbs at `steep` up to `knee` of the half span, then at `soft` to the ridge; the cut eave is `lip` thick */
  thatch: { steep: 0.82, soft: 0.5, knee: 0.55, over: 0.45, lip: 0.28 },
  /** parapet of a harbour fort (the only flat top) */
  fort: { parapet: 0.5, thick: 0.36, horn: 0.2, batter: 0.32 },
  /** a tower-shaped fort: heights.ts measures every battlement crown as 0.75, with 1.0 at the corners */
  keep: { parapet: 0.75, horn: 0.25, deck: 0.3 },
  hood: { hx: 0.42, hz: 0.28, h: 0.3, over: 0.14, pitch: 0.6 },
  /** body and roof of the small house on a fort */
  lodge: { h: 1.5, over: 0.4 },
} as const;

export interface Rect { x0: number; x1: number; z0: number; z1: number }
/** what `ryPrepare` remembers of the designer's choice */
export interface Ry { gabled: boolean; jewel: boolean; open: boolean }
export type RyBuilding = Building & { ry?: Ry };
/** a hipped tile roof on walls H high; `g` = how far in from the end walls the upright gables stand (null = a plain hip) */
export interface RyRoof extends Rect { H: number; over: number; g: number | null; what: 'main' | 'lodge' | 'top' }
export interface RyPlan { masses: Mass[]; roofs: RyRoof[]; thatch: Rect | null; ridge: { alongX: boolean; y: number; a0: number; a1: number; cm: number } | null; hood: { x: number; z: number; y: number; alongX: boolean } | null }

const has = (b: Pick<Building, 'features'>, f: string) => (b.features as readonly string[]).includes(f);
export const isFort = (b: Pick<Building, 'kind' | 'features'>): boolean => b.kind === 'landmark' && has(b, 'crenellated');
const OFFICIAL: readonly string[] = ['palace', 'harbor', 'guild', 'landmark'];

export function ryPrepare(b: Building): Building {
  const was = (b as RyBuilding).ry;
  if (was) return b;
  const ry: Ry = { gabled: b.roof === 'gable' || (OFFICIAL.includes(b.kind) && b.roof !== 'dome'), jewel: b.roof === 'dome', open: b.roof === 'flat' };
  // no battlements in this country: `crenellated` only makes a landmark a stone fort
  const features = b.features.filter((f) => f !== 'crenellated' || b.kind === 'landmark');
  const out: RyBuilding = { ...b, features, ry, roof: isFort(b) ? 'flat' : b.roof === 'shed' ? 'shed' : 'hip' };
  return out;
}

/** height over the wall top of the thatch, `i` in from the wall line (negative = over the eaves), for half a span `half` */
export const thatchAt = (i: number, half: number): number => {
  const T = RY.thatch, k = half * T.knee;
  return i <= k ? i * T.steep : k * T.steep + (i - k) * T.soft;
};
export const gableAt = (half: number): number => half * 0.56;
/** the rampart line: how far in a long side bends between its corners, and the corner radius */
export const bendOf = (len: number): number => Math.max(0, Math.min(0.32, (len - 4) * 0.07));
export const roundOf = (r: Rect): number => Math.min(1.1, Math.min(r.x1 - r.x0, r.z1 - r.z0) * 0.26);
/** the house on a fort's deck, if there is room for one */
export function lodgeOf(b: RyBuilding): Rect | null {
  const hx = Math.min(2.2, b.w / 2 - 1.15), hz = Math.min(1.5, b.d / 2 - 1.15);
  if (b.ry?.open || hx < 0.8 || hz < 0.75) return null;
  const cx = b.x + b.w / 2, cz = b.z + b.d / 2;
  return { x0: cx - hx, x1: cx + hx, z0: cz - hz, z1: cz + hz };
}

/** boxes that stand as high as a hipped roof, in steps of a fifth */
function slopes(r: RyRoof): Mass[] {
  const out: Mass[] = [], half = Math.min(r.x1 - r.x0, r.z1 - r.z0) / 2, alongX = r.x1 - r.x0 >= r.z1 - r.z0, s = 0.2;
  for (let i = -r.over; i < half - 1e-6; i += s) {
    const e = r.g === null ? i : Math.min(i, r.g), ix = alongX ? e : i, iz = alongX ? i : e;
    out.push({ t: 'box', x0: r.x0 + ix, x1: r.x1 - ix, z0: r.z0 + iz, z1: r.z1 - iz, y0: r.H, y1: r.H + Math.min(half, i + s) * RY.pitch, role: 'slope' });
  }
  return out;
}

export function ryPlan(b0: Building, tw: Square | null, base: number): RyPlan {
  const b = ryPrepare(b0) as RyBuilding, p: RyPlan = { masses: [], roofs: [], thatch: null, ridge: null, hood: null };
  const x0 = b.x, x1 = b.x + b.w, z0 = b.z, z1 = b.z + b.d, H = base + b.floors * b.floorHeight, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const alongX = b.w >= b.d, half = Math.min(b.w, b.d) / 2, grand = OFFICIAL.includes(b.kind) || b.kind === 'temple';
  const box = (x: number, z: number, hx: number, hz: number, y0: number, y1: number, role: string) => p.masses.push({ t: 'box', x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, y0, y1, role });
  /** ridge of a tiled roof: a thick bed of plaster under a row of cover tiles */
  const ridge = (r: RyRoof, big: boolean) => {
    const ax = r.x1 - r.x0 >= r.z1 - r.z0, h = Math.min(r.x1 - r.x0, r.z1 - r.z0) / 2, y = r.H + h * RY.pitch, L = Math.max(r.x1 - r.x0, r.z1 - r.z0) / 2 - (r.g ?? h) + 0.1;
    const mx = (r.x0 + r.x1) / 2, mz = (r.z0 + r.z1) / 2, k = big ? 1.35 : 1;
    box(mx, mz, ax ? L : 0.17 * k, ax ? 0.17 * k : L, y - 0.14, y + 0.15 * k, 'plaster');
    box(mx, mz, ax ? L + 0.03 : 0.1 * k, ax ? 0.1 * k : L + 0.03, y + 0.15 * k, y + 0.25 * k, 'tile');
    // the ends are built up a little, plain plaster
    if (r.g !== null) for (const s of [-1, 1]) box(mx + (ax ? s * (L - 0.07) : 0), mz + (ax ? 0 : s * (L - 0.07)), ax ? 0.12 : 0.2 * k, ax ? 0.2 * k : 0.12, y - 0.1, y + 0.37 * k, 'plaster');
    return y + 0.25 * k;
  };
  const roof = (r: RyRoof, big: boolean) => { p.roofs.push(r); p.masses.push(...slopes(r)); return ridge(r, big); };

  if (tw?.crown === 'battlements') return p; // the stone keep: heights.ts measures it as a battlement crown
  if (tw) {
    roof({ x0, x1, z0, z1, H, over: RY.over, g: gableAt(half), what: 'top' }, true);
    return p;
  }
  if (isFort(b)) {
    const F = RY.fort, r = lodgeOf(b);
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) box(x + (x === x0 ? 0.5 : -0.5), z + (z === z0 ? 0.5 : -0.5), 0.3, 0.3, H, H + F.parapet + F.horn, 'measure');
    if (r) {
      const h = Math.min(r.x1 - r.x0, r.z1 - r.z0) / 2;
      box(cx, cz, (r.x1 - r.x0) / 2, (r.z1 - r.z0) / 2, H, H + RY.lodge.h, 'measure');
      roof({ ...r, H: H + RY.lodge.h, over: RY.lodge.over, g: gableAt(h), what: 'lodge' }, false);
    }
    return p;
  }
  if (b.roof === 'shed') return p;

  let top: number;
  if (b.roofTile === 'plastered') {
    p.thatch = { x0, x1, z0, z1 };
    for (let i = 0; i < half - 1e-6; i += 0.2) {
      const j = Math.min(half, i + 0.2);
      p.masses.push({ t: 'box', x0: x0 + i, x1: x1 - i, z0: z0 + i, z1: z1 - i, y0: H, y1: H + thatchAt(j, half), role: 'slope' });
    }
    top = H + thatchAt(half, half);
    const L = Math.abs(b.w - b.d) / 2 + 0.34;
    box(cx, cz, alongX ? L : 0.2, alongX ? 0.2 : L, top - 0.16, top + 0.14, 'straw');
    p.ridge = { alongX, y: top, a0: (alongX ? cx : cz) - L, a1: (alongX ? cx : cz) + L, cm: alongX ? cz : cx };
    top += 0.14;
  } else {
    const r: RyRoof = { x0, x1, z0, z1, H, over: RY.over, g: b.ry?.gabled ? gableAt(half) : null, what: 'main' };
    top = roof(r, grand);
    const L = Math.max(b.w, b.d) / 2 - (r.g ?? half);
    p.ridge = { alongX, y: H + half * RY.pitch, a0: (alongX ? cx : cz) - L, a1: (alongX ? cx : cz) + L, cm: alongX ? cz : cx };
    if (b.ry?.jewel && b.w === b.d) {
      box(cx, cz, 0.24, 0.24, top - 0.1, top + 0.1, 'plaster');
      p.masses.push({ t: 'dome', x: cx, z: cz, r: 0.2, y0: top + 0.1, point: 1, segs: 8, rings: 3, role: 'tile' });
    }
  }
  if (has(b, 'chimney')) {
    // no chimneys here: a hood over a gap in the ridge lets the kitchen smoke out
    const h = RY.hood, L = Math.max(b.w, b.d) / 2 - half, off = -Math.min(1.1, L), x = cx + (alongX ? off : 0), z = cz + (alongX ? 0 : off), y = top + h.h - 0.1;
    p.hood = { x, z, y, alongX };
    box(x, z, alongX ? h.hx : h.hz, alongX ? h.hz : h.hx, top - 0.4, y, 'vent');
    for (const k of [0, 1]) box(x, z, (alongX ? h.hx : h.hz) - k * 0.14, (alongX ? h.hz : h.hx) - k * 0.14, y, y + (k + 1) * h.hz * 0.5 * h.pitch, 'slope');
  }
  return p;
}

export const ryukyuanShape: Shape = {
  heights: {
    pitch: RY.pitch,
    over: RY.over,
    shed: RY.shed,
    // only a fort is flat: a deck level with its walls inside a parapet
    flat: { parapet: RY.fort.parapet, coping: 0, strip: RY.fort.thick },
    crenel: { parapet: 0, merlon: 0 },
    crenelKinds: [],
    templeRidgeZ: false,
    dome: { form: 'pyramid', flatParapet: 0, coping: 0, over: RY.over },
    tower: { crown: 'spire', belfryParapet: 0, belfryCoping: 0, bartizan: 'square' },
    belltower: 'only on a tower (a tall tiled gate tower) and on a landmark (an open bell pavilion)',
    chimney: 'smoke hood astride the ridge (ryukyuanShape.ts)',
    flatExtra: 'none',
    kinds: 'thatch, tiled ridges, the fort and its house are listed piece by piece in ryukyuanShape.ts',
  },
  prepare: ryPrepare,
  masses: (b, _ch, tw, base) => ryPlan(b, tw, base).masses,
};
