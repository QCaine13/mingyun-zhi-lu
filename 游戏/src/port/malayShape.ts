// The Malay-Makassar kit's roofs and legs as plain numbers: styles/malay.ts draws them, heights.ts measures them
// (through shapes.ts), both from this one list.
//
// Every roof here is steep palm thatch. `maPrepare` keeps the designer's roof in `ma` and hands heights.ts a flat
// deck level with the wall tops; `maPlan` lists the real roof above it as stepped boxes (role `slope`, not drawn).
// Open sheds, the shipyard and the bark shelter are one storey whatever the plan says; the shelter is a low arch.
import type { Building } from './layout.ts';
import type { Mass, Shape } from './shapes.ts';

export const MA = {
  /** a gable climbs at `steep`, less on a broad house: no ridge stands more than `rise` over the wall top */
  steep: 1.02,
  rise: 2.65,
  /** eave overhang at the sides, at a verandah front, and past a gable end */
  over: 0.46,
  porchOver: 0.34,
  verge: 0.36,
  /** thickness of the thatch over the rafters */
  lift: 0.14,
  ridge: { half: 0.3, h: 0.13 },
  shed: { pitch: 0.46, over: 0.4 },
  /** piles: how high the floor stands; the walls above it keep at least `room` */
  legs: { house: 0.95, store: 1.3, hall: 0.55, min: 0.35, room: 2.05 },
  /** smokehouse: the slopes stop `cut` short of the ridge under a raised cap roof */
  smoke: { cut: 0.42, gap: 0.3, half: 0.72, pitch: 0.62 },
  /** hall of prayer: lower roof up to `inset` of the half span, a slatted neck, the upper pyramid */
  tiers: { low: 0.78, inset: 0.46, neck: 0.42, over: 0.32, high: 1.08, point: 0.32 },
  hood: { along: 0.52, half: 0.36, gap: 0.26, pitch: 0.8 },
  /** bark shelter: one arch to about every `bay` of width */
  bark: { bay: 3.4, h: 1.72, floor: 0.2, front: 0.95 },
  open: { min: 2.4, max: 3.2 },
} as const;

export interface Rect { x0: number; x1: number; z0: number; z1: number }
export type MaWhat = 'stilt' | 'store' | 'hall' | 'smoke' | 'open' | 'yard' | 'prayer' | 'watch' | 'bark';
export interface Ma { what: MaWhat; roof: Building['roof']; drum: boolean }
export type MaBuilding = Building & { ma?: Ma };
/** thatch over a rectangle. `cut`: a gable whose slopes stop this far short of the ridge */
export interface MaRoof extends Rect { form: 'gable' | 'hip' | 'shed'; H: number; alongX: boolean; pitch: number; over: number; front: number; cut: number; what: 'main' | 'cap' | 'porch' | 'low' | 'high' | 'hood' }
export interface MaPlan {
  what: MaWhat;
  masses: Mass[];
  roofs: MaRoof[];
  /** floor height above the ground (0: an earth floor) */
  lift: number;
  /** bark arches: centre, half width, height */
  arches: { x: number; hw: number; h: number; z0: number; z1: number }[];
  hood: MaRoof | null;
  ridge: { alongX: boolean; y: number; a0: number; a1: number; cm: number };
}

export const maPitch = (half: number): number => Math.min(MA.steep, MA.rise / half);
/** height of a bark arch at `t` = -1..1 across it: a full, slightly flattened curve */
export const barkAt = (t: number): number => Math.pow(Math.max(0, 1 - Math.abs(t) ** 2.4), 0.62);

function whatOf(b: Building): MaWhat {
  const s = Math.min(b.w, b.d);
  if (b.kind === 'house' && b.wall === 'brick' && b.floors < 4) return 'bark';
  if (b.floors >= 4 && s <= 4) return 'watch';
  switch (b.kind) {
    case 'warehouse': return 'smoke';
    case 'market': case 'tavern': case 'shop': return 'open';
    case 'shipyard': return 'yard';
    case 'temple': return 'prayer';
    case 'landmark': return 'watch';
    case 'bank': return 'store';
    case 'guild': return 'hall';
    default: return 'stilt';
  }
}

export function maPrepare(b: Building): Building {
  if ((b as MaBuilding).ma) return b;
  const what = whatOf(b), ma: Ma = { what, roof: b.roof, drum: (b.features as readonly string[]).includes('belltower') }, h = b.floors * b.floorHeight;
  // neither battlements nor belfries in this country (`belltower` hangs a drum under the eave)
  const out: MaBuilding = { ...b, ma, features: b.features.filter((f) => f !== 'crenellated' && f !== 'belltower'), roof: 'flat' };
  if (what === 'open' || what === 'yard' || what === 'smoke') Object.assign(out, { floors: 1, floorHeight: Math.max(MA.open.min, Math.min(what === 'smoke' ? 2.7 : what === 'yard' ? 3.6 : MA.open.max, h)) });
  if (what === 'bark') Object.assign(out, { floors: 1, floorHeight: MA.bark.floor });
  // houses and small sheds turn their gable to the front unless they are much broader than deep
  const turns = what === 'stilt' || what === 'store' || what === 'open' || what === 'yard';
  if (turns && b.w <= b.d + 2 && b.w <= 7) out.ridge = 'z';
  if (what === 'smoke' || what === 'prayer') out.ridge = b.w >= b.d ? 'x' : 'z';
  return out;
}

/** boxes that stand as high as a roof, in steps of a fifth */
function slopes(r: MaRoof): Mass[] {
  const out: Mass[] = [], s = 0.2, W = r.x1 - r.x0, D = r.z1 - r.z0, y = r.H + MA.lift;
  const box = (x0: number, x1: number, z0: number, z1: number, y1: number) => out.push({ t: 'box', x0, x1, z0, z1, y0: r.H - 0.1, y1, role: 'slope' });
  if (r.form === 'shed') {
    for (let i = 0; i < D - 1e-6; i += s) box(r.x0, r.x1, r.z0, r.z1 - i, y + Math.min(D, i + s) * r.pitch);
    return out;
  }
  const half = (r.form === 'hip' ? Math.min(W, D) : r.alongX ? D : W) / 2;
  for (let i = 0; i < half - r.cut - 1e-6; i += s) {
    const h = y + Math.min(half - r.cut, i + s) * r.pitch;
    if (r.form === 'hip') box(r.x0 + i, r.x1 - i, r.z0 + i, r.z1 - i, h);
    else if (r.cut > 0) for (const k of [0, 1]) r.alongX ? box(r.x0, r.x1, k ? r.z1 - i - s : r.z0 + i, k ? r.z1 - i : r.z0 + i + s, h) : box(k ? r.x1 - i - s : r.x0 + i, k ? r.x1 - i : r.x0 + i + s, r.z0, r.z1, h);
    else if (r.alongX) box(r.x0, r.x1, r.z0 + i, r.z1 - i, h);
    else box(r.x0 + i, r.x1 - i, r.z0, r.z1, h);
  }
  return out;
}

/** how many cells of depth the porch behind the front eave takes */
export const porchOf = (b: Building): number => (b.d >= 5 ? 1.05 : b.d >= 4 ? 0.9 : b.d >= 3 ? 0.65 : 0);

export function maPlan(b0: Building, base: number): MaPlan {
  const b = maPrepare(b0) as MaBuilding, ma = b.ma as Ma, x0 = b.x, x1 = b.x + b.w, z0 = b.z, z1 = b.z + b.d, H = base + b.floors * b.floorHeight, h = H - base, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const p: MaPlan = { what: ma.what, masses: [], roofs: [], lift: 0, arches: [], hood: null, ridge: { alongX: true, y: H, a0: x0, a1: x1, cm: cz } };
  const L = MA.legs, legs = (want: number) => Math.max(L.min, Math.min(want, h - L.room));
  if (ma.what === 'stilt') p.lift = legs(b.floors > 1 ? L.store : L.house);
  if (ma.what === 'store') p.lift = legs(L.store);
  if (ma.what === 'hall') p.lift = legs(L.hall);

  if (ma.what === 'bark') {
    const B = MA.bark, n = Math.max(1, Math.round(b.w / B.bay)), w = b.w / n;
    for (let i = 0; i < n; i++) {
      const hw = Math.min(1.7, w / 2 - 0.12), x = x0 + (i + 0.5) * w, a = { x, hw, h: Math.min(B.h, hw * 1.25), z0: z0 + 0.15, z1: Math.max(z0 + 1.2, z1 - (b.d >= 3 ? B.front : 0.3)) };
      p.arches.push(a);
      for (let k = 0; k < 10; k++) {
        const t = [k / 5 - 1, (k + 1) / 5 - 1], y = Math.max(barkAt(t[0]), barkAt(t[1]));
        p.masses.push({ t: 'box', x0: x + t[0] * hw, x1: x + t[1] * hw, z0: a.z0, z1: a.z1, y0: base, y1: base + a.h * y, role: 'measure' });
      }
    }
    p.ridge = { alongX: false, y: base + p.arches[0].h, a0: z0, a1: z1, cm: p.arches[0].x };
    return p;
  }

  const roof = (r: Rect & Partial<MaRoof> & { form: MaRoof['form'] }): MaRoof => {
    const W = r.x1 - r.x0, D = r.z1 - r.z0, alongX = r.form === 'hip' ? W >= D : r.alongX ?? b.ridge === 'x', half = (r.form === 'hip' ? Math.min(W, D) : alongX ? D : W) / 2;
    const out: MaRoof = { H, pitch: r.form === 'shed' ? MA.shed.pitch : maPitch(half), over: MA.over, front: MA.over, cut: 0, what: 'main', ...r, alongX };
    p.roofs.push(out);
    p.masses.push(...slopes(out));
    return out;
  };
  const top = (r: MaRoof): number => (r.form === 'shed' ? r.H + MA.lift + (r.z1 - r.z0) * r.pitch : r.H + MA.lift + ((r.form === 'hip' ? Math.min(r.x1 - r.x0, r.z1 - r.z0) : r.alongX ? r.z1 - r.z0 : r.x1 - r.x0) / 2 - r.cut) * r.pitch);
  /** folded leaves over the ridge */
  const ridge = (r: MaRoof): number => {
    const y = top(r), hf = r.form === 'hip' ? Math.min(r.x1 - r.x0, r.z1 - r.z0) / 2 : 0, a0 = (r.alongX ? r.x0 : r.z0) + hf, a1 = (r.alongX ? r.x1 : r.z1) - hf, cm = r.alongX ? (r.z0 + r.z1) / 2 : (r.x0 + r.x1) / 2;
    p.ridge = { alongX: r.alongX, y, a0, a1, cm };
    if (r.form !== 'shed') p.masses.push({ t: 'box', x0: r.alongX ? a0 - 0.1 : cm - 0.1, x1: r.alongX ? a1 + 0.1 : cm + 0.1, z0: r.alongX ? cm - 0.1 : a0 - 0.1, z1: r.alongX ? cm + 0.1 : a1 + 0.1, y0: y - 0.2, y1: y + MA.ridge.h, role: 'measure' });
    return y + MA.ridge.h;
  };
  const FP: Rect = { x0, x1, z0, z1 };
  let y: number;

  if (ma.what === 'prayer') {
    const T = MA.tiers, half = Math.min(b.w, b.d) / 2, i = half * T.inset, low = roof({ ...FP, form: 'hip', pitch: T.low, cut: half - i, what: 'low' });
    const y1 = top(low) + T.neck, R: Rect = { x0: x0 + i, x1: x1 - i, z0: z0 + i, z1: z1 - i };
    p.masses.push({ t: 'box', ...R, y0: H, y1, role: 'measure' });
    y = ridge(roof({ ...R, form: 'hip', H: y1, pitch: T.high, over: T.over, front: T.over, what: 'high' }));
    // the turned finial stands on the apex, or at the middle of a ridge; its thin point is not measured
    p.masses.push({ t: 'drum', x: cx, z: cz, r0: 0.17, r1: 0.12, y0: y - 0.12, y1: y + 0.2, seg: 8, role: 'finial' });
    return p;
  }
  if (ma.what === 'smoke') {
    const S = MA.smoke, m = roof({ ...FP, form: 'gable', cut: S.cut }), yc = top(m) + S.gap - S.half * S.pitch * 0.4, cm = m.alongX ? cz : cx;
    const cap = roof({ ...(m.alongX ? { x0, x1, z0: cm - S.half, z1: cm + S.half } : { x0: cm - S.half, x1: cm + S.half, z0, z1 }), form: 'gable', alongX: m.alongX, H: yc, pitch: S.pitch, over: 0, front: 0, what: 'cap' });
    ridge(cap);
    return p;
  }
  const want = ma.roof, form: MaRoof['form'] = want === 'shed' ? 'shed' : want === 'hip' || want === 'dome' || ((ma.what === 'watch' || ma.what === 'hall') && b.w - b.d < 5) ? 'hip' : 'gable';
  const main = roof({ ...FP, form, front: ma.what === 'stilt' ? MA.porchOver : ma.what === 'yard' ? 0.2 : MA.over, over: form === 'shed' ? MA.shed.over : MA.over, ...(want === 'flat' && form === 'gable' ? { pitch: 0.7 * maPitch((b.ridge === 'x' ? b.d : b.w) / 2) } : {}) });
  y = ridge(main);
  // a long house shows its broad side: a small gable over the stairs still faces the street
  if (ma.what === 'stilt' && form === 'gable' && main.alongX && b.w >= 6 && b.d >= 4) {
    const t = b.door === 'south' ? x0 + Math.floor((b.w - 1) / 2) + 0.5 : cx, hw = Math.min(1.55, b.d / 2 - 0.35), pitch = maPitch(hw), q = p.ridge;
    const r: MaRoof = { form: 'gable', x0: t - hw, x1: t + hw, z0: z1 - (hw * pitch) / main.pitch, z1, H, alongX: false, pitch, over: 0.3, front: MA.verge, cut: 0, what: 'porch' };
    p.roofs.push(r);
    for (let i = 0; i < hw - 1e-6; i += 0.2) p.masses.push({ t: 'box', x0: r.x0 + i, x1: r.x1 - i, z0: z1 - (Math.min(hw, i + 0.2) * pitch) / main.pitch, z1, y0: H, y1: H + MA.lift + Math.min(hw, i + 0.2) * pitch, role: 'slope' });
    p.ridge = q;
  }
  if ((b.features as readonly string[]).includes('chimney') && form !== 'shed' && ma.what !== 'watch') {
    // no chimneys here: a little roof raised astride the ridge lets the hearth smoke out
    const D = MA.hood, q = p.ridge, al = Math.min(D.along, Math.max(0.32, (q.a1 - q.a0) / 2)), a = Math.max(q.a0, q.a0 + (q.a1 - q.a0) * 0.3), lim = Math.max(0, (q.a1 - q.a0) / 2 - al), c = (q.a0 + q.a1) / 2 - Math.min(lim, (q.a0 + q.a1) / 2 - a), H1 = y + D.gap - 0.12;
    const r: MaRoof = { form: 'gable', ...(q.alongX ? { x0: c - al, x1: c + al, z0: q.cm - D.half, z1: q.cm + D.half } : { x0: q.cm - D.half, x1: q.cm + D.half, z0: c - al, z1: c + al }), H: H1, alongX: q.alongX, pitch: D.pitch, over: 0.12, front: 0.12, cut: 0, what: 'hood' };
    p.hood = r;
    p.masses.push(...slopes(r));
  }
  return p;
}

export const malayShape: Shape = {
  heights: {
    pitch: MA.steep,
    over: MA.over,
    shed: MA.shed,
    // the plain model is a deck level with the wall tops; the thatch over it is listed below
    flat: { parapet: 0, coping: 0, strip: 0.2 },
    crenel: { parapet: 0, merlon: 0 },
    crenelKinds: [],
    templeRidgeZ: false,
    dome: { form: 'pyramid', flatParapet: 0, coping: 0, over: MA.over },
    tower: { crown: 'spire', belfryParapet: 0, belfryCoping: 0, bartizan: 'square' },
    belltower: 'no belfries: a hide drum hangs under the eave',
    chimney: 'a little roof raised astride the ridge lets the smoke out (malayShape.ts)',
    flatExtra: 'none: every roof is steep palm thatch',
    kinds: 'all thatch, the smokehouse cap, the tiered hall of prayer and the bark shelter are listed piece by piece in malayShape.ts',
  },
  prepare: maPrepare,
  masses: (b, _ch, _tw, base) => maPlan(b, base).masses,
};
