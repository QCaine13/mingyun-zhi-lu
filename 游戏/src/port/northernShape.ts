// The Northern kit's roofs, crowns and towers as plain numbers: styles/northern.ts draws them, heights.ts
// measures them (through shapes.ts), both from this one list.
import type { Building } from './layout.ts';
import type { Mass, Shape, Square } from './shapes.ts';

export const NL = { pitch: 1.1, over: 0.2, shed: { pitch: 0.42, over: 0.2 }, parapet: 0.5, coping: 0.07, strip: 0.2, domeDeck: 0.4, drum: 1.02, radius: 0.36 } as const;

const has = (b: Building, f: string) => (b.features as readonly string[]).includes(f);

/** street gables: crow-stepped, bell, neck, and the plain spout gable of the warehouses */
export type GableForm = 'step' | 'bell' | 'neck' | 'spout' | 'cape';
const FORMS: readonly GableForm[] = ['step', 'bell', 'neck', 'spout'];
/** variants 0..3 already give four different gables; all 16 pair every gable with every tint */
export const gableForm = (b: Building): GableForm => {
  const k = (b.variant ^ (b.variant >> 2)) & 3;
  if (isCape(b)) return 'cape';
  if (b.kind === 'temple') return has(b, 'belltower') ? 'spout' : 'step';
  if (b.kind === 'warehouse') return k & 1 ? 'spout' : 'step';
  if (k === 3) return b.kind === 'house' ? 'spout' : 'neck';
  return FORMS[k];
};

/** the great port crane: a black timber hoist house between two round brick towers */
export const isCrane = (b: Building): boolean => b.kind === 'landmark' && has(b, 'arcade');
/** a round brick tower: tower proportions + `crenellated` (see common.ts towerPlan) */
export const isRound = (b: Building): boolean => has(b, 'crenellated') && towerlike(b);
/** a round tower with `balcony` as well: a brick tower mill with its stage and four turning sails */
export const isMill = (b: Building): boolean => b.kind === 'landmark' && has(b, 'balcony') && isRound(b);
/** the Cape about 1700: thick limewashed walls under thatch, white gables at both ends and over the door.
 * `whitewash` + `plastered` without battlements is used for nothing else in this style. */
export const isCape = (b: Building): boolean => b.wall === 'whitewash' && b.roofTile === 'plastered' && b.kind !== 'shipyard' && !has(b, 'crenellated') && !(has(b, 'belltower') && towerlike(b));
/** a Cape house as `landmark` has a water wheel on its front: the Company's mill */
export const isWaterMill = (b: Building): boolean => b.kind === 'landmark' && isCape(b);
/** a low stone `landmark` with both `crenellated` and `belltower`: the castle, with four corner bastions and a bell over the gate */
export const isCastle = (b: Building): boolean => b.kind === 'landmark' && b.wall === 'stone' && b.roof === 'flat' && has(b, 'crenellated') && has(b, 'belltower') && !towerlike(b);
const towerlike = (b: Building) => Math.min(b.w, b.d) <= 4 && b.floors >= 4 && b.floors * b.floorHeight >= 2 * Math.min(b.w, b.d);

function prepare(b: Building): Building {
  // the crane has no roof of its own: its brick body is flat, everything above is a listed piece
  if (isCrane(b)) return { ...b, roof: 'flat', features: b.features.filter((f) => f === 'arcade' || f === 'sign') };
  // `belltower` makes the pipeline take the crown from masses() instead of the shared square battlements
  const r = isRound(b) && !has(b, 'belltower') ? { ...b, features: [...b.features, 'belltower' as const] } : b;
  if (r.roof !== 'gable' || r.kind === 'shipyard') return r;
  if (isCape(r)) return { ...r, ridge: r.kind === 'temple' || r.w < r.d ? 'z' : 'x' };
  // gables face the street; only a long front keeps its ridge along it and gets one gable in the middle
  return { ...r, ridge: r.w <= 7 || r.kind === 'temple' ? 'z' : 'x' };
}

export interface Gable {
  x: number;
  half: number;
  /** foot, the height where the slopes begin, top */
  y0: number;
  knee: number;
  top: number;
  /** faces of the screen */
  front: number;
  back: number;
  form: GableForm;
  /** right-hand outline from the foot up: half width, height */
  pts: [number, number][];
  /** set when the gable stands in the middle of a long front, with a small cross roof behind it */
  cross: { z0: number } | null;
}

/** appends a curve from the last point of `p` to (h, y): k > 0 swells outward, k < 0 hollows inward (-1..1) */
export function sweep(p: [number, number][], h: number, y: number, k: number, n = 5): void {
  const [h0, y0] = p[p.length - 1], mh = (h0 + h) / 2, my = (y0 + y) / 2, q = Math.abs(k);
  const ch = mh + ((k > 0 ? h0 : h) - mh) * q, cy = my + ((k > 0 ? y : y0) - my) * q;
  for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; p.push([u * u * h0 + 2 * t * u * ch + t * t * h, u * u * y0 + 2 * t * u * cy + t * t * y]); }
}

/** outline of a gable that hides a roof of `half` x `rise` standing on `y` */
function outline(form: GableForm, half: number, rise: number, y: number): [number, number][] {
  const p: [number, number][] = [];
  if (form === 'step') {
    const n = Math.max(3, Math.round(half * 1.7));
    for (let i = 0; i < n; i++) {
      const h = half * (1 - i / n);
      p.push([h, y + (rise * i) / n + (i ? 0.1 : 0)], [h, y + (rise * (i + 1)) / n + 0.1]);
    }
    const t = Math.min(0.26, (half / n) * 0.7);
    p.push([t, y + rise + 0.1], [t, y + rise + 0.45], [0.01, y + rise + 0.45]);
  } else if (form === 'bell') {
    const n = 6, a = Math.max(0.42, half * 0.42), k = 0.62;
    p.push([half, y], [half, y + 0.18]);
    for (let i = 1; i <= n; i++) { const q = (i / n) * (Math.PI / 2); p.push([half - (half - a) * Math.sin(q), y + 0.18 + rise * k * (1 - Math.cos(q))]); }
    const s = y + rise * 0.92;
    p.push([a, s], [a + 0.1, s]);
    for (let i = 1; i <= 4; i++) { const q = (i / 4) * (Math.PI / 2); p.push([Math.max(0.01, (a + 0.1) * Math.cos(q)), s + (rise * 0.08 + 0.45) * Math.sin(q)]); }
  } else if (form === 'neck') {
    const n = 5, a = Math.max(0.45, half * 0.46), s = y + rise + 0.02;
    p.push([half, y], [half, y + 0.2]);
    for (let i = 1; i <= n; i++) { const q = (i / n) * (Math.PI / 2); p.push([half - (half - a) * Math.sin(q), y + 0.2 + rise * 0.5 * (1 - Math.cos(q))]); }
    p.push([a, s], [a + 0.12, s], [a + 0.12, s + 0.1], [0.01, s + 0.1 + a * 0.62]);
  } else if (form === 'cape') {
    // a hollow shoulder, a small ledge, a round head
    p.push([half, y], [half, y + 0.3]);
    sweep(p, half * 0.56, y + rise * 0.66 + 0.12, -0.45);
    p.push([half * 0.56 - 0.07, y + rise * 0.66 + 0.12]);
    sweep(p, 0.01, y + rise + 0.44, 0.85, 6);
  } else {
    const t = Math.min(0.28, half * 0.25);
    p.push([half, y], [half, y + 0.14], [t, y + rise * (1 - t / half) + 0.14], [t, y + rise + 0.4], [0.01, y + rise + 0.4]);
  }
  return p;
}

/** the masonry gable toward the street, if this building has one (timber houses keep an open roof edge) */
export function gableOf(b: Building, base: number): Gable | null {
  const cape = isCape(b);
  if (b.kind === 'shipyard' || (b.kind === 'landmark' && !cape) || b.wall === 'timber' || has(b, 'crenellated')) return null;
  const H = base + b.floors * b.floorHeight, z1 = b.z + b.d, x = b.x + b.w / 2, form = gableForm(b);
  const of = (half: number, knee: number, cross: Gable['cross']): Gable => {
    const pts = outline(form, half, half * NL.pitch, knee);
    if (knee > H) pts.unshift([half, H]);
    return { x, half, y0: H, knee, top: pts[pts.length - 1][1], front: z1 + 0.05, back: z1 - 0.26, form, pts, cross };
  };
  if (b.roof === 'gable' && b.ridge === 'z') return of(b.w / 2, H, null);
  if ((b.roof === 'gable' || b.roof === 'hip') && (cape ? b.kind !== 'temple' && b.w >= 5 : ['house', 'shop', 'tavern', 'inn', 'warehouse'].includes(b.kind)) && (b.roof === 'gable' || b.w >= b.d)) {
    const e = 0.7, half = Math.min(cape ? 1.5 : 1.7, b.w * (cape ? 0.24 : 0.3), b.d / 2 - e / NL.pitch - 0.1);
    if (half >= 0.8) return of(half, H + e, { z0: z1 - e / NL.pitch - half });
  }
  return null;
}
/** the Cape house's end gables stand across the ridge: the same outline at both ends, thickness `t` */
export const CAPE = { out: 0.06, thick: 0.28, nok: 0.12 } as const;
export function capeEnds(b: Building, base: number): { z: number; half: number; pts: [number, number][] } | null {
  if (!isCape(b) || b.roof !== 'gable' || b.ridge !== 'x') return null;
  const H = base + b.floors * b.floorHeight, half = b.d / 2;
  return { z: b.z + half, half, pts: outline('cape', half, half * NL.pitch, H) };
}
/** where the Cape's gate and front door stand: the middle cell of the south side (layout doorCell) */
export const frontDoorX = (b: Building): number => b.x + Math.floor((b.w - 1) / 2) + 0.5;

/** half width of an outline at height y */
export function halfAt(pts: readonly [number, number][], y: number): number {
  for (let i = 0; i < pts.length - 1; i++) {
    const [h0, a] = pts[i], [h1, b] = pts[i + 1];
    if (y >= a && y < b) return h0 + ((h1 - h0) * (y - a)) / (b - a);
  }
  return 0;
}

/** kinds that always have a chimney */
const HEARTHS: readonly string[] = ['house', 'shop', 'tavern', 'inn', 'bank', 'guild', 'palace', 'harbor'];

/** a copper piece that narrows upward; the model reads only its top, so its wide foot is listed apart */
function taper(out: Mass[], x: number, z: number, r0: number, r1: number, y0: number, y1: number): void {
  out.push({ t: 'drum', x, z, r0, r1, y0, y1, seg: 8, role: 'copper' });
  if (r0 > r1) out.push({ t: 'drum', x, z, r0, r1: r0, y0, y1: y0 + (y1 - y0) * 0.2, seg: 8, role: 'measure' });
}
/** copper onion on a circle of radius R; the kit adds the needle on top (too thin to hide anything) */
function onion(out: Mass[], x: number, z: number, R: number, y: number): void {
  const prof: [number, number][] = [[0.62, 0], [1, 0.38], [0.98, 0.68], [0.62, 1.05], [0.26, 1.38], [0.13, 1.75]];
  for (let i = 0; i < prof.length - 1; i++) taper(out, x, z, prof[i][0] * R, prof[i + 1][0] * R, y + prof[i][1] * R, y + prof[i + 1][1] * R);
}

/** what stands on a square tower of side s. Tiered: receding stone stages under a copper onion (West Church);
 * otherwise a slender copper needle between corner pinnacles (German Church). */
function towerCrown(out: Mass[], cx: number, cz: number, s: number, y: number, tiered: boolean): void {
  const box = (h: number, y0: number, y1: number, role: string, dx = 0, dz = 0) => out.push({ t: 'box', x0: cx + dx - h, x1: cx + dx + h, z0: cz + dz - h, z1: cz + dz + h, y0, y1, role });
  box(s / 2 + 0.14, y - 0.18, y, 'trim');
  const k = s / 2 - 0.14;
  if (tiered) {
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.12, y, y + 0.5, 'trim', i * k, j * k);
    const a = y + s * 0.6;
    box(s * 0.35, y, a, 'tier');
    box(s * 0.41, a, a + 0.12, 'trim');
    const b = a + 0.12 + s * 0.46;
    box(s * 0.25, a + 0.12, b, 'tier');
    box(s * 0.31, b, b + 0.12, 'trim');
    const d = b + 0.12 + s * 0.3;
    out.push({ t: 'drum', x: cx, z: cz, r0: s * 0.19, r1: s * 0.19, y0: b + 0.12, y1: d, seg: 8, role: 'lantern' });
    onion(out, cx, cz, s * 0.28, d);
  } else {
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      box(0.2, y, y + 0.4, 'trim', i * (k - 0.17), j * (k - 0.17));
      out.push({ t: 'drum', x: cx + i * (k - 0.17), z: cz + j * (k - 0.17), r0: 0.31, r1: 0, y0: y + 0.4, y1: y + 0.4 + s * 0.4, seg: 8, role: 'copper' });
    }
    const a = y + s * 0.38;
    taper(out, cx, cz, s * 0.48, s * 0.27, y, a);
    const b = a + s * 0.42;
    out.push({ t: 'drum', x: cx, z: cz, r0: s * 0.23, r1: s * 0.23, y0: a, y1: b, seg: 8, role: 'lantern' });
    const t = Math.max(0.32, s * 0.2);
    taper(out, cx, cz, Math.max(0.45, s * 0.3), t, b, b + s * 0.35);
    out.push({ t: 'drum', x: cx, z: cz, r0: t, r1: 0, y0: b + s * 0.35, y1: b + s * 1.9, seg: 8, role: 'copper' });
  }
}

/** measurements of the mill, shared with the kit: a straight foot, the stage, a tapering body, the boarded cap */
export function mill(b: Building, tw: { x0: number; x1: number; z0: number; z1: number; side: number }, base: number) {
  const H = base + b.floors * b.floorHeight, r = tw.side / 2, x = (tw.x0 + tw.x1) / 2, z = (tw.z0 + tw.z1) / 2;
  const stage = base + (H - base) * 0.36, top = r * 0.56, hub = H + r * 0.22;
  return { H, r, x, z, stage, foot: r * 0.8, waist: r * 0.76, top, hub, front: z + top + 0.42, sail: hub - stage - 0.95 };
}

/** measurements of the crane, shared with the kit */
export function crane(b: Building, base: number) {
  const H = base + b.floors * b.floorHeight, z1 = b.z + b.d;
  const r = Math.max(0.6, Math.min(b.d * 0.36, b.w * 0.16)), cx = b.x + b.w / 2, hw = Math.max(0.5, b.w / 2 - 2 * r + 0.2);
  // foot of the timber house, first overhang, eaves
  const y0 = base + Math.min(2.7, (H - base) * 0.5), y1 = H - (H - base) * 0.12, y2 = H + 1.3 + hw * 0.8;
  return { H, r, cx, hw, y0, y1, y2, z0: b.z + 0.1, z1, zt: z1 - r, out0: 0.45, out1: 1.3, rise: hw * 1.25 };
}

function craneMasses(b: Building, base: number): Mass[] {
  const k = crane(b, base), out: Mass[] = [];
  for (const x of [b.x + k.r, b.x + b.w - k.r]) {
    out.push({ t: 'drum', x, z: k.zt, r0: k.r, r1: k.r, y0: base - 0.3, y1: k.H + 0.35, seg: 14, role: 'turret' });
    out.push({ t: 'drum', x, z: k.zt, r0: k.r + 0.12, r1: k.r + 0.12, y0: k.H + 0.35, y1: k.H + 0.65, seg: 14, role: 'turret' });
    out.push({ t: 'drum', x, z: k.zt, r0: k.r + 0.24, r1: 0, y0: k.H + 0.65, y1: k.H + 0.65 + k.r * 1.5, seg: 14, role: 'roof' });
  }
  out.push({ t: 'box', x0: b.x, x1: b.x + b.w, z0: b.z, z1: k.zt, y0: base - 0.3, y1: k.H + NL.parapet + NL.coping, role: 'turret' });
  out.push({ t: 'box', x0: k.cx - k.hw, x1: k.cx + k.hw, z0: k.zt - 0.2, z1: k.z1 + k.out0, y0: k.y0, y1: k.y1, role: 'tar' });
  out.push({ t: 'box', x0: k.cx - k.hw - 0.08, x1: k.cx + k.hw + 0.08, z0: k.z0, z1: k.z1 + k.out1, y0: k.y1, y1: k.y2, role: 'tar' });
  // its eaves
  out.push({ t: 'box', x0: k.cx - k.hw - 0.24, x1: k.cx + k.hw + 0.24, z0: k.z0 - 0.1, z1: k.z1, y0: k.y2 - 0.2, y1: k.y2, role: 'measure' });
  for (let i = 0; i < 4; i++) { const h = (k.hw + 0.08) * (1 - i / 4); out.push({ t: 'box', x0: k.cx - h, x1: k.cx + h, z0: k.z0, z1: k.z1, y0: k.y2, y1: k.y2 + (k.rise * (i === 3 ? 4 : i + 0.5)) / 4, role: 'measure' }); }
  return out;
}

/** Everything that stands on (or beside) the plain walls and roof. Role `measure` is only for the height
 * model: the kit draws the same outline (gableOf, crane) as sloping faces instead of steps. */
function masses(b0: Building, ch: { ornament: number }, tw: Square | null, base: number): Mass[] {
  const b = prepare(b0);
  if (isCrane(b)) return craneMasses(b, base);
  const x0 = b.x, x1 = b.x + b.w, z0 = b.z, z1 = b.z + b.d;
  const W = b.w, D = b.d, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const H = base + b.floors * b.floorHeight;
  const out: Mass[] = [];
  const sq = (x: number, z: number, h: number, y0: number, y1: number, role: string) => out.push({ t: 'box', x0: x - h, x1: x + h, z0: z - h, z1: z + h, y0, y1, role });

  if (tw) {
    const x = (tw.x0 + tw.x1) / 2, z = (tw.z0 + tw.z1) / 2, s = tw.side;
    if (isMill(b)) {
      const k = mill(b, tw, base), at = { x: k.x, z: k.z, seg: 16 };
      out.push({ t: 'drum', ...at, r0: k.foot + 0.06, r1: k.foot, y0: base - 0.3, y1: k.stage, role: 'turret' });
      out.push({ t: 'drum', ...at, r0: k.r - 0.03, r1: k.r - 0.03, y0: k.stage - 0.12, y1: k.stage, role: 'measure' });
      out.push({ t: 'drum', ...at, r0: k.waist, r1: k.top, y0: k.stage, y1: H, role: 'turret' });
      out.push({ t: 'drum', ...at, r0: k.top + 0.14, r1: k.top + 0.14, y0: H - 0.05, y1: H + 0.14, role: 'trim' });
      out.push({ t: 'drum', ...at, r0: k.top + 0.1, r1: k.top * 0.62, y0: H + 0.14, y1: H + 0.14 + k.r * 0.42, role: 'tar' });
      out.push({ t: 'drum', ...at, r0: k.top * 0.62, r1: 0, y0: H + 0.14 + k.r * 0.42, y1: H + 0.14 + k.r * 0.68, role: 'tar' });
    } else if (!has(b, 'crenellated')) towerCrown(out, x, z, s, H, !ch.ornament);
    else {
      const r = s / 2;
      out.push({ t: 'drum', x, z, r0: r, r1: r, y0: base - 0.3, y1: H - 0.35, seg: 16, role: 'turret' });
      out.push({ t: 'drum', x, z, r0: r, r1: r + 0.22, y0: H - 0.35, y1: H, seg: 16, role: 'turret' });
      out.push({ t: 'drum', x, z, r0: r + 0.22, r1: r + 0.22, y0: H, y1: H + 0.5, seg: 16, role: 'turret' });
      out.push({ t: 'drum', x, z, r0: r - 0.12, r1: r - 0.12, y0: H + 0.5, y1: H + 0.95, seg: 16, role: 'turret' });
      out.push({ t: 'drum', x, z, r0: r + 0.06, r1: 0, y0: H + 0.95, y1: H + 0.95 + s * 0.95, seg: 16, role: 'roof' });
    }
    return out;
  }

  const crenel = has(b, 'crenellated');
  const alongX = b.roof === 'gable' ? b.ridge === 'x' : b.roof === 'hip' ? W >= D : true;
  const half = (alongX ? D : W) / 2, pitched = b.roof === 'gable' || b.roof === 'hip';
  const top = pitched ? H + half * NL.pitch : b.roof === 'shed' ? H + (D + (crenel ? -0.24 : NL.shed.over)) * NL.shed.pitch : H + (b.roof === 'dome' ? NL.domeDeck : NL.parapet) + NL.coping;

  const g = gableOf(b, base);
  if (g) {
    const n = Math.ceil((g.top - g.y0) / 0.22);
    for (let i = 0; i < n; i++) {
      const a = g.y0 + ((g.top - g.y0) * i) / n, c = g.y0 + ((g.top - g.y0) * (i + 1)) / n, h = Math.max(0.12, halfAt(g.pts, (a + c) / 2));
      out.push({ t: 'box', x0: g.x - h, x1: g.x + h, z0: g.back, z1: g.front, y0: a, y1: c, role: 'measure' });
    }
    if (g.cross) {
      const e = g.knee - g.y0;
      out.push({ t: 'box', x0: g.x - g.half, x1: g.x + g.half, z0: z1 - e / NL.pitch - 0.05, z1: g.back + 0.02, y0: H - 0.1, y1: g.knee, role: 'turret' });
      for (let i = 0; i < 4; i++) { const y = g.half * NL.pitch * ((i + 0.5) / 4), h = g.half * (1 - i / 4); out.push({ t: 'box', x0: g.x - h, x1: g.x + h, z0: z1 - (e + y) / NL.pitch, z1: g.back, y0: g.knee, y1: g.knee + y, role: 'measure' }); }
    }
  } else if (b.roof === 'flat' && !crenel && W >= 3 && !isCape(b) && !['landmark', 'warehouse', 'temple', 'shipyard'].includes(b.kind)) {
    // the raised attic panel in the middle of a straight cornice front
    const h = Math.min(1.5, W * 0.24);
    out.push({ t: 'box', x0: cx - h, x1: cx + h, z0: z1 - 0.24, z1: z1 + 0.1, y0: H + 0.3, y1: top + 0.55, role: 'attic' });
    out.push({ t: 'box', x0: cx - h - 0.08, x1: cx + h + 0.08, z0: z1 - 0.28, z1: z1 + 0.16, y0: top + 0.55, y1: top + 0.67, role: 'trim' });
  }

  const ends = capeEnds(b, base);
  if (ends) {
    const y0 = ends.pts[0][1], y1 = ends.pts[ends.pts.length - 1][1], n = Math.ceil((y1 - y0) / 0.22);
    for (let i = 0; i < n; i++) {
      const a = y0 + ((y1 - y0) * i) / n, c = y0 + ((y1 - y0) * (i + 1)) / n, h = Math.max(0.1, halfAt(ends.pts, (a + c) / 2));
      for (const x of [x0 - CAPE.out, x1 + CAPE.out - CAPE.thick]) out.push({ t: 'box', x0: x, x1: x + CAPE.thick, z0: ends.z - h, z1: ends.z + h, y0: a, y1: c, role: 'measure' });
    }
  }
  // the lime-plastered ridge of a thatched roof
  if (isCape(b) && b.roof === 'gable') out.push({ t: 'box', x0: alongX ? x0 + 0.2 : cx - 0.15, x1: alongX ? x1 - 0.2 : cx + 0.15, z0: alongX ? cz - 0.15 : z0, z1: alongX ? cz + 0.15 : z1 - 0.2, y0: top - 0.12, y1: top + CAPE.nok, role: 'nok' });

  if (isCastle(b)) {
    // corner bastions: battered blocks standing out from the curtain, a parapet round each
    const h = Math.min(1.5, Math.max(0.8, Math.min(W, D) * 0.15)), y = top + 0.46, t = 0.24; // the platform covers the curtain's merlons
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const x = i < 0 ? x0 + 0.4 : x1 - 0.4, z = j < 0 ? z0 + 0.4 : z1 - 0.4;
      out.push({ t: 'drum', x, z, r0: (h + 0.34) * Math.SQRT2, r1: h * Math.SQRT2, y0: base - 0.3, y1: y, seg: 4, role: 'bastion' });
      for (const [a0, a1, c0, c1] of [[-h, h, -h, -h + t], [-h, h, h - t, h], [-h, -h + t, -h + t, h - t], [h - t, h, -h + t, h - t]]) out.push({ t: 'box', x0: x + a0, x1: x + a1, z0: z + c0, z1: z + c1, y0: y, y1: y + 0.42, role: 'bastion' });
    }
    // the gate house in the middle of the south wall, its bell cage and little cupola
    const g = frontDoorX(b), w = Math.min(1.4, W * 0.2), gy = top + 0.8, zb = z1 - 0.35, s = 0.62;
    out.push({ t: 'box', x0: g - w, x1: g + w, z0: z1 - 1.1, z1: z1 + 0.42, y0: base - 0.3, y1: gy, role: 'gate' });
    out.push({ t: 'box', x0: g - w - 0.1, x1: g + w + 0.1, z0: z1 - 1.2, z1: z1 + 0.52, y0: gy, y1: gy + 0.12, role: 'trim' });
    out.push({ t: 'box', x0: g - s, x1: g + s, z0: zb - s, z1: zb + s, y0: gy + 0.12, y1: gy + 1.75, role: 'bell' });
    out.push({ t: 'box', x0: g - s - 0.1, x1: g + s + 0.1, z0: zb - s - 0.1, z1: zb + s + 0.1, y0: gy + 1.75, y1: gy + 1.87, role: 'trim' });
    out.push({ t: 'dome', x: g, z: zb, r: s, y0: gy + 1.87, point: 0.2, segs: 8, rings: 4, role: 'cap' });
    out.push({ t: 'drum', x: g, z: zb, r0: 0.18, r1: 0.18, y0: gy + 1.87 + s, y1: gy + 2.2 + s, seg: 8, role: 'trim' });
    out.push({ t: 'dome', x: g, z: zb, r: 0.2, y0: gy + 2.2 + s, point: 1, segs: 8, rings: 4, role: 'cap' });
    return out;
  }

  const cupola = has(b, 'belltower') || (b.kind === 'palace' && !crenel && !isCape(b));
  if (b.kind === 'temple' && b.roof !== 'dome') {
    if (has(b, 'belltower')) {
      const s = Math.min(2.8, Math.max(1.4, W * 0.4), D), t = top + Math.max(1.4, s * 0.8);
      out.push({ t: 'box', x0: cx - s / 2, x1: cx + s / 2, z0: z1 - s, z1: z1 + 0.16, y0: base - 0.3, y1: t, role: 'tower' });
      towerCrown(out, cx, z1 - s / 2 + 0.08, s, t, !ch.ornament);
    } else if (pitched) {
      // a slender ridge turret
      const z = alongX ? cz : z0 + Math.round(D * 1.1) / 2;
      sq(cx, z, 0.34, top - 0.5, top + 0.3, 'copper');
      out.push({ t: 'drum', x: cx, z, r0: 0.26, r1: 0.26, y0: top + 0.3, y1: top + 0.85, seg: 8, role: 'lantern' });
      out.push({ t: 'drum', x: cx, z, r0: 0.38, r1: 0, y0: top + 0.85, y1: top + 2.5, seg: 8, role: 'copper' });
    }
  } else if (cupola && b.roof !== 'dome') {
    // the town hall's round lantern on the middle of the roof
    const r = Math.max(0.42, Math.min(1.15, Math.min(W, D) * 0.15)), y = top + r * 0.35;
    sq(cx, cz, r * 1.25, H - 0.1, y, 'trim');
    out.push({ t: 'drum', x: cx, z: cz, r0: r, r1: r, y0: y, y1: y + r * 1.7, seg: 8, role: 'lantern' });
    out.push({ t: 'drum', x: cx, z: cz, r0: r * 1.18, r1: r * 1.18, y0: y + r * 1.7, y1: y + r * 1.7 + 0.12, seg: 8, role: 'trim' });
    const d = y + r * 1.7 + 0.12;
    out.push({ t: 'dome', x: cx, z: cz, r: r * 1.05, y0: d, point: 0, segs: 8, rings: 4, role: 'copper' });
    out.push({ t: 'drum', x: cx, z: cz, r0: r * 0.3, r1: r * 0.3, y0: d + r, y1: d + r * 1.5, seg: 8, role: 'trim' });
    out.push({ t: 'dome', x: cx, z: cz, r: r * 0.42, y0: d + r * 1.5, point: 1, segs: 8, rings: 4, role: 'copper' });
  }

  if (has(b, 'chimney') || HEARTHS.includes(b.kind)) {
    const y = top + 0.65;
    const put = (x: number, z: number, hx: number, hz: number) => {
      out.push({ t: 'box', x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, y0: H - 0.5, y1: y, role: 'stack' });
      out.push({ t: 'box', x0: x - hx - 0.06, x1: x + hx + 0.06, z0: z - hz - 0.06, z1: z + hz + 0.06, y0: y - 0.18, y1: y - 0.05, role: 'trim' });
    };
    const inset = b.roof === 'hip' ? Math.min(half, (alongX ? W : D) / 2 - 0.3) : 0.5;
    if (pitched && alongX) {
      put(x0 + inset, cz, 0.24, 0.4);
      if (W >= 6) put(x1 - inset, cz, 0.24, 0.4);
    } else if (pitched) put(cx, z0 + inset, 0.4, 0.24);
    else put(x0 + 0.75, z0 + 0.45, 0.4, 0.24);
  }

  if (b.kind === 'landmark' && crenel && b.roof === 'flat' && Math.min(W, D) >= 4) {
    // a fort: round turrets with cone roofs on the four corners
    const r = Math.min(1.1, Math.max(0.55, Math.min(W, D) * 0.13)), y = top + 1.1;
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
      out.push({ t: 'drum', x, z, r0: r, r1: r, y0: base - 0.3, y1: y, seg: 12, role: 'turret' });
      out.push({ t: 'drum', x, z, r0: r + 0.12, r1: r + 0.12, y0: y, y1: y + 0.16, seg: 12, role: 'trim' });
      // roof tile `plastered`: open gun platforms, as on the forts of the Guinea coast
      if (b.roofTile !== 'plastered') out.push({ t: 'drum', x, z, r0: r + 0.18, r1: 0, y0: y + 0.16, y1: y + 0.16 + r * 2, seg: 12, role: 'roof' });
    }
  }
  return out;
}

export const northernShape: Shape = {
  heights: {
    pitch: NL.pitch,
    over: NL.over,
    shed: NL.shed,
    flat: { parapet: NL.parapet, coping: NL.coping, strip: NL.strip },
    crenel: { parapet: 0.45, merlon: 0.42 },
    crenelKinds: [],
    templeRidgeZ: false,
    dome: { form: 'drum', deck: NL.domeDeck, coping: NL.coping, radius: NL.radius, drum: NL.drum, point: 0, lantern: 0.35 },
    tower: { crown: 'spire', belfryParapet: 0, belfryCoping: 0, bartizan: 'square' },
    belltower: '',
    chimney: '',
    flatExtra: 'none',
    kinds: 'all crowns are listed piece by piece in northernShape.ts',
  },
  prepare,
  masses,
};
