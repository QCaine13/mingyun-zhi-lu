// The Korean kit's roofs, walls and towers as plain numbers: styles/korean.ts draws them, heights.ts measures
// them (through shapes.ts), both from this one list.
//
// Two roofs, both curved: rice straw (roof tile `plastered`), a thick cushion with round corners, and grey
// tiles that sag between ridge and eave and lift toward the corners. heights.ts starts from the plain roof of
// the Japanese table (same pitch, so the timber houses of the Japanese quarter are measured right too);
// `measure` boxes add what the curved roofs have above it.
import { JP, irimoyaAt, japaneseShape, jpPlan, type JpTier, type Rect } from './japaneseShape.ts';
import type { Building } from './layout.ts';
import type { Mass, Shape, Square } from './shapes.ts';

export const KR = {
  pitch: JP.pitch,
  shed: JP.shed,
  thatch: { over: 0.5, eave: 0.08, crown: 0.14, bulge: 1.8, round: 1.35, lip: 0.24 },
  /** `bow` = how much the slope sags, `lift` = rise of the eave corners, `sway` = rise of the ridge ends */
  tile: { over: 0.52, end: 0.36, bow: 0.34, lift: 0.3, sway: 0.1, ridge: 0.26, slab: 0.13 },
  grand: { over: 0.7, end: 0.5, lift: 0.42, sway: 0.16, ridge: 0.4 },
  /** palace: how far the middle hall stands above its wings */
  centre: 0.85,
  /** gatehouse on a fortress gate: how high its eaves stand over the stone base */
  gate: 1.75,
  chimney: 0.5,
} as const;

/** the houses of the Japanese quarter are the Japanese kit's altogether */
export const krJapanese = (b: Pick<Building, 'wall'>): boolean => b.wall === 'timber';
export const krGate = (b: Pick<Building, 'kind' | 'features'>): boolean => b.kind === 'landmark' && b.features.includes('crenellated');
/** rice straw; public halls and fortress gates never have it */
export const krThatch = (b: Building): boolean => b.roofTile === 'plastered' && b.kind !== 'palace' && b.kind !== 'temple' && !krGate(b);
/** red pillars, painted beams, deeper eaves */
export const krGrand = (b: Building): boolean => ['palace', 'temple', 'harbor', 'guild', 'landmark'].includes(b.kind) && !krThatch(b);

export interface KrRoof extends Rect { H: number; half: number; rise: number; over: number; end: number; lift: number; sway: number; ridge: number; form: 'gable' | 'hip' | 'pyramid'; alongX: boolean; thatch: boolean; what: 'main' | 'centre' | 'gate' }
export interface KrPlan { masses: Mass[]; roofs: KrRoof[]; tiers: JpTier[]; chimney: { x: number; z: number; y: number } | null }

/** half of the middle hall's width, 0 = a plain hall */
export const krCentre = (b: Building): number => (b.kind === 'palace' && (b.roof === 'gable' || b.roof === 'hip') && b.w >= 7 && b.w >= b.d && b.d >= 4 ? Math.min(2.4, Math.max(1.4, b.w * 0.19)) : 0);

export function krPrepare(b0: Building): Building {
  if (krJapanese(b0)) return japaneseShape.prepare(b0.features.includes('balcony') ? { ...b0, features: b0.features.filter((f) => f !== 'balcony') } : b0); // no Dutch galleries in this quarter
  let roof = b0.roof === 'flat' || (b0.roof === 'dome' && (b0.w !== b0.d || krThatch(b0))) ? 'hip' : b0.roof; // nothing here has a flat roof
  if (krThatch(b0) && roof === 'gable') roof = 'hip';
  if (b0.kind === 'landmark' && roof !== 'dome') roof = 'hip';
  if (krGate(b0)) roof = 'hip';
  const ridge = b0.kind === 'palace' && b0.w >= 7 && b0.w >= b0.d ? 'x' : b0.ridge;
  return roof === b0.roof && ridge === b0.ridge ? b0 : { ...b0, roof, ridge };
}

/** tiled slope: height `d` in from the eave edge; through H at the wall, through H + rise at the ridge */
export function krTileY(r: KrRoof, d: number): number {
  const R = r.half + r.over, k = KR.tile.bow, f = (s: number) => (1 - k) * s + k * s * s, A = (r.rise - 0.04) / (1 - f(r.over / R));
  return r.H + r.rise - A * (1 - f(Math.min(1, d / R)));
}
/** what the corners add: `ua`, `uc` = 0 in the middle .. 1 at the eave, along and across the ridge */
export const krLift = (r: KrRoof, ua: number, uc: number): number => ua ** 2.4 * (r.lift * uc ** 2.4 + r.sway * (1 - uc));
/** straw: steep at the rim, flat on top */
export function krThatchY(r: KrRoof, d: number): number {
  const T = KR.thatch, R = r.half + r.over;
  return r.H + T.eave + (r.rise + T.crown - T.eave) * (1 - (1 - Math.min(1, d / R)) ** T.bulge);
}
export const krY = (r: KrRoof, d: number): number => (r.thatch ? krThatchY(r, d) : krTileY(r, d));
/** where a tiled ridge starts and ends along its axis */
export function krRidge(r: KrRoof): [number, number] {
  const [a0, a1] = r.alongX ? [r.x0, r.x1] : [r.z0, r.z1], g = r.form === 'gable' ? -r.end : irimoyaAt(r.half) - 0.1;
  return [a0 + g, a1 - g];
}

export function krPlan(b0: Building, ch: { ornament: number }, tw: Square | null, base: number): KrPlan {
  const b = krPrepare(b0), p: KrPlan = { masses: [], roofs: [], tiers: [], chimney: null };
  if (tw) {
    if (tw.crown === 'battlements') return p; // a watch-tower: heights.ts measures it as a battlement crown
    const q = jpPlan(b, ch, tw, base); // the pagoda has the Japanese kit's storeys
    return { ...p, masses: q.masses, tiers: q.tiers };
  }
  const x0 = b.x, x1 = b.x + b.w, z0 = b.z, z1 = b.z + b.d, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, H = base + b.floors * b.floorHeight;
  const thatch = krThatch(b), G = krGrand(b) ? KR.grand : KR.tile;
  const box = (a0: number, a1: number, c0: number, c1: number, y1: number) => p.masses.push({ t: 'box', x0: a0, x1: a1, z0: c0, z1: c1, y0: H, y1, role: 'measure' });
  const roof = (R: Rect, h: number, form: KrRoof['form'], alongX: boolean, what: KrRoof['what'], o: Partial<KrRoof> = {}): KrRoof => {
    const half = (form === 'gable' ? (alongX ? R.z1 - R.z0 : R.x1 - R.x0) : Math.min(R.x1 - R.x0, R.z1 - R.z0)) / 2;
    const r: KrRoof = { ...R, H: h, half, rise: half * KR.pitch, over: thatch ? KR.thatch.over : G.over, end: G.end, lift: G.lift, sway: G.sway, ridge: G.ridge, form, alongX, thatch, what, ...o };
    p.roofs.push(r);
    if (form === 'pyramid') { box(cx - 0.2, cx + 0.2, cz - 0.2, cz + 0.2, h + r.rise + 0.4); return r; }
    if (!thatch) { const [a0, a1] = krRidge(r), y = h + r.rise + r.ridge; if (alongX) box(a0, a1, (R.z0 + R.z1) / 2 - 0.13, (R.z0 + R.z1) / 2 + 0.13, y); else box((R.x0 + R.x1) / 2 - 0.13, (R.x0 + R.x1) / 2 + 0.13, a0, a1, y); }
    if (thatch || what !== 'main') for (let i = what === 'gate' ? -r.over : 0; i < half - 1e-6; i += 0.25) { // steps of a quarter under the curve
      const y = krY(r, Math.min(half, i + 0.25) + r.over), ix = form === 'hip' || !alongX ? i : -r.end, iz = form === 'hip' || alongX ? i : -r.end;
      box(R.x0 + ix, R.x1 - ix, R.z0 + iz, R.z1 - iz, y);
    }
    return r;
  };

  const FP: Rect = { x0, x1, z0, z1 };
  let main: KrRoof | null = null;
  if (krGate(b)) {
    const i = Math.min(0.85, (Math.min(b.w, b.d) / 2) * 0.4);
    main = roof({ x0: x0 + i, x1: x1 - i, z0: z0 + i, z1: z1 - i }, H + KR.gate, 'hip', b.w >= b.d, 'gate', { over: Math.min(0.6, i - 0.05) });
  } else if (b.roof === 'gable' || b.roof === 'hip') main = roof(FP, H, b.roof, b.roof === 'gable' ? b.ridge === 'x' : b.w >= b.d, 'main');
  else if (b.roof === 'dome') main = roof(FP, H, 'pyramid', true, 'main');
  const c = krCentre(b);
  if (c) roof({ x0: cx - c, x1: cx + c, z0, z1 }, H + KR.centre, 'gable', true, 'centre', { end: 0.4 });

  if (b.features.includes('chimney') && b.kind !== 'landmark' && b.kind !== 'shipyard') {
    // a clay flue near one end of the roof
    const w = ch.ornament ? 1 : -1, alongX = main ? main.alongX : true, a = alongX ? (w > 0 ? x1 - 0.5 : x0 + 0.5) : w > 0 ? x1 - 0.5 : x0 + 0.5;
    const z = main ? (alongX ? cz - 0.25 : z0 + 0.6) : z0 + 0.45, in1 = main && main.form !== 'gable' ? 0.5 : main ? Math.min(z - z0, z1 - z) : 0;
    const y = (main ? krY(main, (main.form === 'gable' && !alongX ? 0.5 : in1) + main.over) + (main.form === 'gable' ? 0.2 : 0) : H + (b.d - 0.45) * KR.shed.pitch) + KR.chimney;
    p.chimney = { x: a, z, y };
    box(a - 0.17, a + 0.17, z - 0.17, z + 0.17, y);
  }
  return p;
}

export const koreanShape: Shape = {
  heights: {
    ...japaneseShape.heights,
    belltower: 'a pagoda on a tower (japaneseShape.ts storeys); a bell in an open pavilion; nothing on a house',
    chimney: 'clay flue through one end of the roof (koreanShape.ts)',
    kinds: 'curved tile and straw roofs, the raised middle of a palace and the gatehouse are listed in koreanShape.ts; timber houses are the Japanese ones',
  },
  prepare: krPrepare,
  masses: (b, ch, tw, base) => (krJapanese(b) ? japaneseShape.masses(b, ch, tw, base) : krPlan(b, ch, tw, base).masses),
};
