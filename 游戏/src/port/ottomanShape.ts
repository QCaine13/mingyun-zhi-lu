// The Ottoman kit's roofs, domes, minarets and chimneys as plain numbers: styles/ottoman.ts draws
// them, heights.ts measures them (through shapes.ts), both from this one list.
//
// Buildings whose silhouette is not "walls + the chosen roof" are rewritten by `prepare` into a low
// flat-roofed body (the part the shared pipeline builds and measures) plus pieces standing on it:
//   mosque  a temple with a dome roof: portico in front, hall, half domes, great dome
//   domes   any other dome roof, and a market with an arcade: a flat roof set with small domes
//   minaret a tower-proportioned building with `belltower`: a minaret on a square base
//   round   a tall landmark without either tower feature: a round tower under a cone (Galata)
import type { Building } from './layout.ts';
import type { Mass, Shape, Square } from './shapes.ts';

export const OT = { pitch: 0.46, over: 0.6, shed: { pitch: 0.36, over: 0.4 }, flat: { parapet: 0.35, coping: 0.07, strip: 0.2 } } as const;
const DECK = OT.flat.parapet + OT.flat.coping;

export type OtForm = 'mosque' | 'domes' | 'minaret' | 'round';
export interface OtBuilding extends Building {
  form?: OtForm;
  /** wall height the designer asked for (floors x floorHeight); `floors` is 1 on a rewritten building */
  full?: number;
}
export type OtRole = 'hall' | 'stone' | 'trim' | 'lead' | 'shaft' | 'drum' | 'cone' | 'dome' | 'flue' | 'wood' | 'round';
type M = Mass & { role: OtRole };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** depth of a mosque's portico (0 = none, the building is too small) */
export const porticoDepth = (b: Pick<Building, 'w' | 'd'>) => (b.d >= 5 && b.w >= 4 ? clamp(b.d * 0.18, 1.2, 2.2) : 0);

/** bay count of an arcade over a front `len` long: the same choice common.ts arcadeFront makes */
export function bayCount(len: number, bay: number, southDoor: boolean): number {
  const n = Math.max(1, Math.round(len / bay));
  const door = Math.floor((len - 1) / 2) + 0.5;
  if (southDoor) for (const k of [n, n + 1, n - 1, n + 2, n - 2]) if (k >= 1 && len / k >= 1.35 && len / k <= 2.8 && Math.abs((((door * k) / len - 0.5) % 1 + 1) % 1) < 1e-6) return k;
  return n;
}
export const PORTICO_BAY = 2;

export function otPrepare(b0: Building): OtBuilding {
  const b = b0 as OtBuilding;
  if (b.form) return b;
  const full = b.floors * b.floorHeight, s = Math.min(b.w, b.d), has = (f: string) => (b.features as readonly string[]).includes(f);
  const towerish = b.floors >= 4 && s <= 4 && full >= 2 * s;
  const as = (form: OtForm, floorHeight: number, drop: readonly string[] = []): OtBuilding => ({ ...b, form, full, floors: 1, floorHeight, roof: 'flat', features: b.features.filter((f) => !drop.includes(f)) });
  if (towerish && has('belltower')) return as('minaret', clamp(full * 0.18, 2.4, 3.2), ['belltower', 'crenellated', 'arcade', 'balcony', 'chimney']);
  if (b.kind === 'landmark' && !has('crenellated') && !has('belltower') && b.floors >= 4 && s >= 3 && s <= 8 && Math.abs(b.w - b.d) <= 2) return as('round', 2.4, ['arcade', 'balcony', 'chimney']);
  if (b.kind === 'temple' && b.roof === 'dome') return porticoDepth(b) > 0 ? as('mosque', clamp(full * 0.6, 2.5, 3.4), ['arcade']) : { ...b, form: 'mosque', full, roof: 'flat' };
  if (b.roof === 'dome' || (b.kind === 'market' && has('arcade'))) return { ...b, form: 'domes', full, roof: 'flat' };
  return b;
}

/** the pencil minaret: square foot, tapering collar, slender shaft with corbelled balconies, lead cone */
function minaret(out: M[], x: number, z: number, y0: number, foot: number, top: number, r: number, balconies: number): void {
  const k = r * 1.5, D = (role: OtRole, r0: number, r1: number, a: number, b: number, seg = 12) => out.push({ t: 'drum', x, z, r0, r1, y0: a, y1: b, seg, role });
  out.push({ t: 'box', x0: x - k, x1: x + k, z0: z - k, z1: z + k, y0, y1: foot, role: 'stone' });
  D('stone', k * 1.02, r, foot, foot + r * 1.8);
  let y = foot + r * 1.8, rr = r;
  for (let i = 0; i < balconies; i++) {
    const g = foot + (top - foot) * (balconies === 1 ? 0.78 : 0.58 + 0.26 * i);
    D('shaft', rr, rr, y, g - 0.4);
    D('trim', rr, rr * 1.6, g - 0.4, g);
    D('trim', rr * 1.7, rr * 1.7, g, g + 0.09);
    y = g + 0.09;
    rr *= 0.9;
  }
  D('shaft', rr, rr, y, top);
  D('trim', rr * 1.12, rr * 1.12, top, top + 0.09);
  const rc = Math.max(0.32, rr * 1.2);
  D('cone', rc, 0, top + 0.09, top + 0.09 + r * 6.4, rc < 0.45 ? 8 : 12);
}

/** a dome on a low polygonal drum with a moulded rim */
function kubbe(out: M[], x: number, z: number, r: number, y: number, drum: number, seg: number): number {
  out.push({ t: 'drum', x, z, r0: r + 0.1, r1: r + 0.1, y0: y, y1: y + drum, seg, role: 'drum' });
  if (r > 1) out.push({ t: 'drum', x, z, r0: r + 0.2, r1: r + 0.2, y0: y + drum - 0.02, y1: y + drum + 0.1, seg, role: 'trim' });
  const s = y + drum + (r > 1 ? 0.1 : 0);
  out.push({ t: 'dome', x, z, r, y0: s, point: r > 1 ? -0.2 : 0, segs: r > 2 ? 24 : r > 1 ? 16 : 10, rings: r > 1 ? 7 : 4, role: 'dome' });
  return s + r * (r > 1 ? 0.91 : 1);
}

function mosque(b: OtBuilding, base: number, ornament: number, out: M[]): void {
  const x0 = b.x, x1 = b.x + b.w, z0 = b.z, z1 = b.z + b.d, H = base + b.floors * b.floorHeight;
  const P = porticoDepth(b), zf = z1 - P, tall = (b.features as readonly string[]).includes('belltower');
  let T = H + DECK;
  if (P > 0) {
    const top = Math.max(base + (b.full ?? 0), H + 1.1);
    out.push({ t: 'box', x0, x1, z0, z1: zf, y0: H, y1: top, role: 'hall' });
    out.push({ t: 'box', x0: x0 - 0.1, x1: x1 + 0.1, z0: z0 - 0.1, z1: zf + 0.1, y0: top - 0.18, y1: top, role: 'trim' });
    out.push({ t: 'box', x0: x0 + 0.06, x1: x1 - 0.06, z0: z0 + 0.06, z1: zf - 0.06, y0: top, y1: top + 0.1, role: 'lead' });
    T = top + 0.1;
  }
  const cx = (x0 + x1) / 2, cz = (z0 + zf) / 2, hw = b.w / 2, hd = (zf - z0) / 2, s = 2 * Math.min(hw, hd);
  let peak: number;
  if (s >= 7) {
    // great dome on a square base, a half dome (a whole one half sunk in the base) on every side, a
    // small dome in every corner, turrets on the base's corners
    const r = s * 0.27, q = r + 0.25, room = s / 2 - q, sr = Math.min(r * 0.95, room - 0.1), ys = T + 0.85, yb = ys + sr + 0.35;
    out.push({ t: 'box', x0: cx - q, x1: cx + q, z0: cz - q, z1: cz + q, y0: T, y1: yb, role: 'stone' });
    out.push({ t: 'box', x0: cx - q - 0.08, x1: cx + q + 0.08, z0: cz - q - 0.08, z1: cz + q + 0.08, y0: yb, y1: yb + 0.12, role: 'lead' });
    for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const x = cx + i * q, z = cz + j * q;
      out.push({ t: 'drum', x, z, r0: sr + 0.08, r1: sr + 0.08, y0: T, y1: ys, seg: 16, role: 'drum' });
      out.push({ t: 'dome', x, z, r: sr, y0: ys, point: 0, segs: 20, rings: 6, role: 'dome' });
    }
    const cr = Math.max(0.55, room * 0.4);
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      kubbe(out, cx + i * Math.min(hw - cr - 0.25, q + (hw - q) * 0.55), cz + j * Math.min(hd - cr - 0.25, q + (hd - q) * 0.55), cr, T, 0.4, 8);
      const x = cx + i * (q - 0.12), z = cz + j * (q - 0.12);
      out.push({ t: 'drum', x, z, r0: 0.36, r1: 0.36, y0: T, y1: yb + 0.75, seg: 8, role: 'stone' });
      out.push({ t: 'dome', x, z, r: 0.4, y0: yb + 0.75, point: 0.4, segs: 8, rings: 3, role: 'dome' });
    }
    peak = kubbe(out, cx, cz, r, yb + 0.12, 0.9, 20);
  } else {
    const r = clamp(s * 0.37, 0.8, 2.4), k = r + 0.24;
    if (s >= 4.5) {
      out.push({ t: 'box', x0: cx - k, x1: cx + k, z0: cz - k, z1: cz + k, y0: T, y1: T + 0.5, role: 'stone' });
      peak = kubbe(out, cx, cz, r, T + 0.5, 0.9, 16);
    } else peak = kubbe(out, cx, cz, r, T, 0.85, 12);
  }
  const mr = b.w < 12 ? 0.34 : clamp(b.w * 0.036, 0.43, 0.5), k = mr * 1.5; // the foot fills one cell or clearly reaches into the next: heights.ts measures by cell
  const two = b.w >= 9, sides = tall ? (two ? [-1, 1] : [ornament ? -1 : 1]) : [];
  if (P > 0) {
    // a row of small domes over the portico; a minaret takes the place of the end one
    const n = bayCount(b.w, PORTICO_BAY, b.door === 'south'), bay = b.w / n, r = Math.min(bay, P) * 0.37;
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + 0.5) * bay, z = z1 - P / 2;
      if (sides.some((e) => Math.abs((e < 0 ? x0 + k - 0.06 : x1 - k + 0.06) - x) < r + k)) continue;
      kubbe(out, x, z, r, H + DECK, 2 * i + 1 === n ? 0.5 : 0.22, 8);
    }
  }
  for (const e of sides) minaret(out, e < 0 ? x0 + k - 0.06 : x1 - k + 0.06, P > 0 ? zf + k + 0.02 : z1 - k + 0.06, base - 0.3, T, peak + (two ? 2.2 : 1.6), mr, two && b.w >= 12 ? 2 : 1);
}

/** centres of the small domes over a han or a covered market: [xs, zs, radius] */
export function domeGrid(b: Pick<Building, 'x' | 'z' | 'w' | 'd'>): { xs: number[]; zs: number[]; r: number; dx: number; dz: number } {
  const m = 0.3, nx = Math.max(1, Math.round((b.w - 2 * m) / 1.9)), nz = Math.max(1, Math.round((b.d - 2 * m) / 1.9));
  const dx = (b.w - 2 * m) / nx, dz = (b.d - 2 * m) / nz;
  return { xs: Array.from({ length: nx }, (_, i) => b.x + m + (i + 0.5) * dx), zs: Array.from({ length: nz }, (_, i) => b.z + m + (i + 0.5) * dz), r: Math.min(dx, dz) * 0.4, dx, dz };
}

function otMasses(b0: Building, ch: { ornament: number }, tw: Square | null, base: number): Mass[] {
  const b = otPrepare(b0), out: M[] = [];
  if (tw) return out; // battlement towers: common.ts battlements()
  const x0 = b.x, x1 = b.x + b.w, z0 = b.z, z1 = b.z + b.d, W = b.w, D = b.d, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, s = Math.min(W, D);
  const H = base + b.floors * b.floorHeight, full = base + (b.full ?? 0), has = (f: string) => (b.features as readonly string[]).includes(f);

  if (b.form === 'minaret') {
    const r = clamp(s * 0.17, 0.32, 0.55);
    minaret(out, cx, cz, H, H + DECK + r * 1.6, full, r, full - H > 9 ? 2 : 1);
    return out;
  }
  if (b.form === 'round') {
    const r = s / 2 - 0.12, y = Math.max(full, H + 3), D2 = (role: OtRole, r0: number, r1: number, a: number, c: number) => out.push({ t: 'drum', x: cx, z: cz, r0, r1, y0: a, y1: c, seg: 16, role });
    D2('round', r, r, H, y);
    D2('trim', r + 0.18, r + 0.18, y, y + 0.2);
    D2('round', r * 0.84, r * 0.84, y + 0.2, y + 1.7);
    D2('trim', r * 0.84 + 0.12, r * 0.84 + 0.12, y + 1.7, y + 1.85);
    D2('cone', r * 0.84 + 0.22, 0, y + 1.85, y + 1.85 + r * 1.7);
    return out;
  }
  if (b.form === 'mosque') {
    mosque(b, base, ch.ornament, out);
    if (has('chimney')) out.push({ t: 'box', x0: x0 + 0.1, x1: x0 + 0.5, z0: z0 + 0.1, z1: z0 + 0.5, y0: H, y1: full + 1.6, role: 'flue' });
    return out;
  }

  // the roof the rest stands on
  const alongX = b.roof === 'gable' ? b.ridge === 'x' : b.roof === 'hip' ? W >= D : true;
  const pitched = b.roof === 'gable' || b.roof === 'hip';
  const top = pitched ? H + ((alongX ? D : W) / 2) * OT.pitch : b.roof === 'shed' ? H + (D + (has('crenellated') ? -0.24 : OT.shed.over)) * OT.shed.pitch : H + DECK;
  const grid = domeGrid(b);
  let peak = top;
  if (b.form === 'domes') {
    if (b.kind === 'house' || b.kind === 'landmark' || b.kind === 'shop' || s < 3.4) {
      // a bath house or a tomb: one dome on an eight-sided drum
      peak = kubbe(out, cx, cz, clamp(s * 0.36, 0.8, 2.6), top, 0.8, 8);
    } else {
      // a covered market is domed all over, a han only round its court
      const { xs, zs, r } = grid;
      xs.forEach((x, i) => zs.forEach((z, j) => {
        if (b.kind !== 'market' && xs.length > 2 && zs.length > 2 && i > 0 && j > 0 && i < xs.length - 1 && j < zs.length - 1) return;
        peak = Math.max(peak, kubbe(out, x, z, r, top, 0.25, 8));
      }));
    }
  }
  if (b.kind === 'palace' && b.form !== 'domes' && !has('belltower')) peak = kubbe(out, cx, cz, clamp(s * 0.19, 0.6, 1.3), pitched || b.roof === 'shed' ? Math.max(H, top - 0.55) : top, pitched || b.roof === 'shed' ? 0.95 : 0.6, 8);
  if (has('belltower')) {
    if (b.kind === 'temple') {
      const r = clamp(W * 0.05, 0.32, 0.34), k = r * 1.5;
      minaret(out, ch.ornament ? x0 + k - 0.06 : x1 - k + 0.06, z1 - k + 0.06, base - 0.3, H + 0.5, Math.max(top + 2.6, H + 4), r, 1);
    } else {
      // a glazed lookout room (cihannuma) on the roof, under its own little lead pyramid
      const h = Math.min(0.8, s / 2 - 0.3), y = peak + 1.05;
      out.push({ t: 'box', x0: cx - h, x1: cx + h, z0: cz - h, z1: cz + h, y0: H, y1: y, role: 'wood' });
      out.push({ t: 'box', x0: cx - h - 0.3, x1: cx + h + 0.3, z0: cz - h - 0.3, z1: cz + h + 0.3, y0: y, y1: y + 0.09, role: 'trim' });
      out.push({ t: 'drum', x: cx, z: cz, r0: (h + 0.26) * Math.SQRT2, r1: 0, y0: y + 0.09, y1: y + 0.09 + h * 0.75, seg: 4, role: 'cone' });
    }
  }
  if (has('chimney')) {
    const row = b.kind === 'palace' || (b.kind === 'inn' && W >= 6);
    if (row) {
      // the kitchens: a row of tall round flues with lead caps along the back
      const n = Math.max(2, b.form === 'domes' ? grid.xs.length - 1 : Math.floor(W / 1.6));
      for (let i = 0; i < n; i++) {
        const x = b.form === 'domes' ? x0 + 0.3 + (i + 1) * grid.dx : x0 + ((i + 0.5) * W) / n, z = z0 + 0.5, y = top + 1.5;
        out.push({ t: 'drum', x, z, r0: 0.38, r1: 0.27, y0: H - 0.4, y1: y, seg: 8, role: 'flue' });
        out.push({ t: 'drum', x, z, r0: 0.36, r1: 0, y0: y, y1: y + 0.5, seg: 8, role: 'cone' });
      }
    } else {
      const x = ch.ornament ? x0 + 0.7 : x1 - 0.7, z = z0 + Math.min(0.9, D * 0.25), y = top + 0.75;
      out.push({ t: 'box', x0: x - 0.24, x1: x + 0.24, z0: z - 0.2, z1: z + 0.2, y0: H - 0.4, y1: y, role: 'flue' });
      out.push({ t: 'box', x0: x - 0.3, x1: x + 0.3, z0: z - 0.26, z1: z + 0.26, y0: y, y1: y + 0.09, role: 'trim' });
    }
  }
  if (b.kind === 'landmark' && has('crenellated') && s > 4) {
    // a fortress keep: round corner towers under lead cones
    const r = clamp(s * 0.15, 0.6, 1.3), y = top + 1.5, o = r * 0.75;
    for (const x of [x0 + o, x1 - o]) for (const z of [z0 + o, z1 - o]) {
      out.push({ t: 'drum', x, z, r0: r, r1: r, y0: base - 0.3, y1: y, seg: 12, role: 'round' });
      out.push({ t: 'drum', x, z, r0: r + 0.1, r1: r + 0.1, y0: y, y1: y + 0.14, seg: 12, role: 'trim' });
      out.push({ t: 'drum', x, z, r0: r + 0.16, r1: 0, y0: y + 0.14, y1: y + 0.14 + r * 1.8, seg: 12, role: 'cone' });
    }
  }
  return out;
}

export const ottomanShape: Shape = {
  heights: {
    pitch: OT.pitch,
    over: OT.over,
    shed: OT.shed,
    flat: OT.flat,
    crenel: { parapet: 0.45, merlon: 0.42 },
    crenelKinds: [],
    templeRidgeZ: false,
    // never built: `prepare` turns every dome roof into a flat one with listed domes
    dome: { form: 'drum', deck: OT.flat.parapet, coping: OT.flat.coping, radius: 0.36, drum: 1.02, point: 0, lantern: 0 },
    tower: { crown: 'spire', belfryParapet: 0, belfryCoping: 0, bartizan: 'square' },
    belltower: 'temple: pencil minaret(s) at the front; tower-proportioned: a minaret on a square base; others: a lookout room on the roof',
    chimney: 'one square flue at the back, a row of round kitchen flues on a palace or a large inn',
    flatExtra: 'none',
    kinds: 'all crowns are listed piece by piece in ottomanShape.ts',
  },
  prepare: otPrepare,
  masses: otMasses,
};
