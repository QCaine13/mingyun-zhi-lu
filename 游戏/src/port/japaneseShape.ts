// The Japanese kit's roofs, crowns and towers as plain numbers: styles/japanese.ts draws them, heights.ts
// measures them (through shapes.ts), both from this one list.
//
// The main roof over the footprint is the generic one (gable / hip / shed / flat / pyramid with the numbers
// below). `jpPlan` adds what stands on it: ridges, billets, smoke vents, a second roof, entrance gables,
// pagoda storeys. Small roofs are kept as `JpRoof` (the kit draws real slopes) and measured as rows of
// boxes with role `slope`, which the kit does not draw.
import type { Building } from './layout.ts';
import type { Mass, Shape, Square } from './shapes.ts';

export const JP = { pitch: 0.62, over: 0.42, shed: { pitch: 0.36, over: 0.35 }, flat: 0.35, strip: 0.2 } as const;

export interface Rect { x0: number; x1: number; z0: number; z1: number }
/** a small pitched roof on walls `H` high over a rectangle; hips are drawn hip-and-gable when `irimoya` */
export interface JpRoof extends Rect { H: number; pitch: number; over: number; form: 'hip' | 'gable'; alongX: boolean; irimoya: boolean; what: 'upper' | 'vent' | 'bell' | 'entrance' }
/** one storey of a pagoda: body half-size, eave half-size and height, inner half-size and height of its roof */
export interface JpTier { cx: number; cz: number; body: number; y0: number; eave: number; yEave: number; inner: number; yInner: number }
export interface JpPlan { masses: Mass[]; roofs: JpRoof[]; tiers: JpTier[]; ridge: { alongX: boolean; y: number; a0: number; a1: number; cm: number; h: number } | null }

/** how far in from the end wall the upright gable of a hip-and-gable roof stands (`half` = half the span) */
export const irimoyaAt = (half: number): number => Math.max(half * 0.5, half - 2.2);
/** an upper roof stands on the hipped roof of these */
export const jpTiered = (b: Building): boolean => b.roof === 'hip' && Math.min(b.w, b.d) >= 4 && (b.kind === 'palace' || (b.kind === 'landmark' && b.features.includes('crenellated')));
/** a turret (the kind `landmark` with `crenellated`) is always hipped */
export const jpPrepare = (b: Building): Building => (b.kind === 'landmark' && b.features.includes('crenellated') && b.roof === 'gable' ? { ...b, roof: 'hip' } : b);

/** boxes that stand as high as a pitched roof over R, in steps of a quarter */
function slopes(r: JpRoof): Mass[] {
  const out: Mass[] = [], W = r.x1 - r.x0, D = r.z1 - r.z0, half = r.form === 'hip' ? Math.min(W, D) / 2 : (r.alongX ? D : W) / 2, s = 0.25;
  for (let i = -r.over; i < half - 1e-6; i += s) {
    const y1 = r.H + Math.min(half, i + s) * r.pitch, ix = r.form === 'hip' || !r.alongX ? i : -r.over, iz = r.form === 'hip' || r.alongX ? i : -r.over;
    out.push({ t: 'box', x0: r.x0 + ix, x1: r.x1 - ix, z0: r.z0 + iz, z1: r.z1 - iz, y0: r.H - r.over * r.pitch, y1, role: 'slope' });
  }
  return out;
}

export function jpPlan(b0: Building, _ch: { ornament: number }, tw: Square | null, base: number): JpPlan {
  const b = jpPrepare(b0);
  const x0 = b.x, x1 = b.x + b.w, z0 = b.z, z1 = b.z + b.d, W = b.w, D = b.d, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const H = base + b.floors * b.floorHeight;
  const has = (f: string) => (b.features as readonly string[]).includes(f);
  const p: JpPlan = { masses: [], roofs: [], tiers: [], ridge: null };
  const box = (x: number, z: number, hx: number, hz: number, y0: number, y1: number, role: string) => p.masses.push({ t: 'box', x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, y0, y1, role });
  const roof = (r: JpRoof) => { p.roofs.push(r); p.masses.push(...slopes(r)); };

  if (tw) {
    if (tw.crown === 'battlements') return p; // the turret on its stone base: heights.ts measures it as a battlement crown
    const s = tw.side, x = (tw.x0 + tw.x1) / 2, z = (tw.z0 + tw.z1) / 2, square = W === D;
    // a long footprint keeps its walls and carries one more storey; a square one is a pagoda from the ground
    const n = square ? (b.floors >= 5 ? 5 : 3) : 1, h = square ? (H - base) / n : 1.7, yb = square ? base : H, over = s * 0.17 + 0.2;
    const body = (k: number) => (s / 2) * (square ? 0.84 - (0.32 * k) / (n - 1) : 0.72);
    for (let k = 0; k < n; k++) {
      const last = k === n - 1, e = body(k) + over, y = yb + (k + 1) * h - (square ? 0.3 : 0), inner = last ? 0 : body(k + 1);
      const t: JpTier = { cx: x, cz: z, body: body(k), y0: yb + k * h, eave: e, yEave: y, inner, yInner: y + (e - inner) * (last ? 0.7 : 0.5) };
      p.tiers.push(t);
      p.masses.push({ t: 'drum', x, z, r0: e * Math.SQRT2, r1: inner * Math.SQRT2, y0: t.yEave, y1: t.yInner, seg: 4, role: 'slope' });
    }
    const y = p.tiers[n - 1].yInner;
    box(x, z, 0.16, 0.16, y - 0.2, y + 0.16, 'metal');
    p.masses.push({ t: 'drum', x, z, r0: 0.035, r1: 0.035, y0: y, y1: y + 0.75 + s * 0.55, seg: 6, role: 'metal' });
    for (let k = 0; k < 6; k++) p.masses.push({ t: 'drum', x, z, r0: 0.17 - k * 0.012, r1: 0.17 - k * 0.012, y0: y + 0.32 + k * (0.05 + s * 0.05), y1: y + 0.37 + k * (0.05 + s * 0.05), seg: 8, role: 'metal' });
    return p;
  }

  const pitchedRoof = b.roof === 'gable' || b.roof === 'hip', square = W === D;
  const alongX = b.roof === 'gable' ? b.ridge === 'x' : W >= D, half = (alongX ? D : W) / 2;
  const tiered = jpTiered(b);
  let top = pitchedRoof ? H + half * JP.pitch : b.roof === 'dome' ? H + (Math.min(W, D) / 2) * JP.pitch : b.roof === 'shed' ? H + (D + JP.shed.over) * JP.shed.pitch : H + JP.flat;

  if (b.roof === 'dome') {
    // four slopes to a jewel; a footprint that is not square gets the matching hip
    if (!square) roof({ x0, x1, z0, z1, H, pitch: JP.pitch, over: JP.over, form: 'hip', alongX, irimoya: false, what: 'upper' });
    if (!has('belltower')) {
      box(cx, cz, 0.24, 0.24, top - 0.22, top + 0.1, 'metal');
      p.masses.push({ t: 'dome', x: cx, z: cz, r: 0.2, y0: top + 0.1, point: 1, segs: 8, rings: 3, role: 'metal' });
    }
  }

  if (pitchedRoof && !tiered) {
    const grand = b.kind === 'temple' || b.kind === 'palace' || b.kind === 'landmark' || b.kind === 'guild';
    const g = b.roof === 'hip' ? irimoyaAt(half) - 0.12 : -JP.over, h = grand ? 0.34 : 0.2;
    const [a0, a1] = alongX ? [x0 + g, x1 - g] : [z0 + g, z1 - g];
    p.ridge = { alongX, y: top, a0, a1, cm: alongX ? cz : cx, h };
    const on = (a: number, ha: number, hc: number, y0: number, y1: number, role: string) => (alongX ? box(a, cz, ha, hc, y0, y1, role) : box(cx, a, hc, ha, y0, y1, role));
    on((a0 + a1) / 2, (a1 - a0) / 2, grand ? 0.17 : 0.13, top - 0.12, top + h, b.kind === 'temple' && b.roof === 'gable' ? 'beam' : 'ridge');
    if (b.kind === 'temple' && b.roof === 'gable') {
      // a shrine: short billets across the ridge
      const n = Math.max(3, Math.round((a1 - a0) / 1.1) | 1);
      for (let k = 0; k < n; k++) on(a0 + 0.7 + ((a1 - a0 - 1.4) * k) / (n - 1), 0.1, 0.48, top + h, top + h + 0.2, 'billet');
    } else if (grand) for (const a of [a0 + 0.16, a1 - 0.16]) on(a, 0.16, 0.2, top + h, top + h + 0.24, 'ridge');
    top += h;
  }

  if (tiered) {
    const i = Math.max(b.kind === 'landmark' ? 0.7 : 0.9, half * (b.kind === 'landmark' ? 0.3 : 0.42)), H2 = H + i * JP.pitch + (b.kind === 'landmark' ? 1.35 : 1.1), R = { x0: x0 + i, x1: x1 - i, z0: z0 + i, z1: z1 - i };
    box(cx, cz, W / 2 - i, D / 2 - i, H, H2, 'upper');
    roof({ ...R, H: H2, pitch: JP.pitch, over: 0.5, form: 'hip', alongX, irimoya: true, what: 'upper' });
    const hu = half - i, y = H2 + hu * JP.pitch, g = irimoyaAt(hu) - 0.12, L = (alongX ? W : D) / 2 - i - g;
    box(cx, cz, alongX ? L : 0.15, alongX ? 0.15 : L, y - 0.12, y + 0.3, 'ridge');
    for (const s of [-1, 1]) box(cx + (alongX ? s * (L - 0.12) : 0), cz + (alongX ? 0 : s * (L - 0.12)), alongX ? 0.12 : 0.18, alongX ? 0.18 : 0.12, y + 0.3, y + 0.56, 'gilt');
    top = y + 0.3;
  }

  // a gable over the entrance, standing on the front slope
  if (pitchedRoof && alongX && !has('belltower') && W >= 5 && D >= 4 && (b.kind === 'palace' || (b.kind === 'temple' && b.roof === 'hip') || (b.kind === 'landmark' && !has('belltower') && tiered))) {
    const w = Math.min(1.5, W * 0.19), pitch = 0.72, over = 0.12, E = H - JP.over * JP.pitch + 0.06, yr = E + (w + over) * pitch;
    roof({ x0: cx - w, x1: cx + w, z0: z1 - (yr - H) / JP.pitch, z1: z1 + JP.over - 0.06, H: E + over * pitch, pitch, over, form: 'gable', alongX: false, irimoya: false, what: 'entrance' });
  }

  if (has('belltower') && b.kind !== 'landmark') {
    // an open bell turret on the middle of the roof
    box(cx, cz, 0.72, 0.72, top - 0.6, top + 0.08, 'deck');
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(cx + i * 0.55, cz + j * 0.55, 0.06, 0.06, top + 0.08, top + 1.3, 'post');
    roof({ x0: cx - 0.6, x1: cx + 0.6, z0: cz - 0.6, z1: cz + 0.6, H: top + 1.3, pitch: 0.7, over: 0.32, form: 'hip', alongX: true, irimoya: false, what: 'bell' });
  }

  if (has('chimney') && b.roof !== 'dome' && !tiered) {
    // smoke vent: a small raised roof astride the ridge; by the back wall where there is no ridge
    const ax = pitchedRoof ? alongX : true, off = pitchedRoof ? -Math.min(1.1, Math.max(0, (alongX ? W : D) / 2 - half * (b.roof === 'hip' ? 0.5 : 0) - 1)) : 0;
    const vx = pitchedRoof ? cx + (alongX ? off : 0) : x0 + 0.9, vz = pitchedRoof ? cz + (alongX ? 0 : off) : z0 + 0.62, y = pitchedRoof ? H + half * JP.pitch : top;
    if (!(has('belltower') && pitchedRoof)) {
      box(vx, vz, ax ? 0.5 : 0.34, ax ? 0.34 : 0.5, y - (pitchedRoof ? 0.3 : 0.8), y + 0.5, 'vent');
      roof({ x0: vx - (ax ? 0.5 : 0.34), x1: vx + (ax ? 0.5 : 0.34), z0: vz - (ax ? 0.34 : 0.5), z1: vz + (ax ? 0.34 : 0.5), H: y + 0.5, pitch: 0.62, over: 0.16, form: 'gable', alongX: ax, irimoya: false, what: 'vent' });
    }
  }
  return p;
}

export const japaneseShape: Shape = {
  heights: {
    pitch: JP.pitch,
    over: JP.over,
    shed: JP.shed,
    flat: { parapet: JP.flat, coping: 0, strip: JP.strip },
    // `crenellated` never means battlements here: it adds a stone base (and an upper storey on a landmark)
    crenel: { parapet: 0, merlon: 0 },
    crenelKinds: [],
    templeRidgeZ: false,
    dome: { form: 'pyramid', flatParapet: 0, coping: 0, over: JP.over },
    tower: { crown: 'spire', belfryParapet: 0, belfryCoping: 0, bartizan: 'square' },
    belltower: 'an open bell turret on the roof (japaneseShape.ts); on a tower a pagoda of 3 (5 with 5+ floors) roofs',
    chimney: 'smoke vent astride the ridge (japaneseShape.ts)',
    flatExtra: 'none',
    kinds: 'all crowns are listed piece by piece in japaneseShape.ts',
  },
  prepare: jpPrepare,
  masses: (b, ch, tw, base) => jpPlan(b, ch, tw, base).masses,
};
