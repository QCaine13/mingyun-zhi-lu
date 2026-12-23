// The French kit's roofs, chimneys, pavilions and towers as plain numbers: styles/french.ts draws them,
// heights.ts measures them (through shapes.ts), both from this one list.
import type { Building } from './layout.ts';
import type { Mass, Shape, Square } from './shapes.ts';
import { EN, enMasses } from './englishShape.ts';

export const FR = {
  /** the shallow upper slope of a broken roof */
  pitch: 0.42,
  over: 0.12,
  shed: EN.shed,
  parapet: 0.5,
  coping: 0.07,
  strip: 0.2,
  dome: { deck: 0.4, radius: 0.34, drum: 1.7, point: 0.35 },
} as const;

type Shaped = Pick<Building, 'kind' | 'roof' | 'wall' | 'features'>;
const has = (b: Pick<Building, 'features'>, f: string) => (b.features as readonly string[]).includes(f);
const HOMES: readonly string[] = ['house', 'shop', 'tavern', 'inn'];
/** kinds that always have a chimney */
const HEARTHS: readonly string[] = [...HOMES, 'bank', 'guild', 'palace', 'harbor'];

/** timber-framed town house with its gable to the street: built (and measured) as the English kit's old houses are */
export const isOld = (b: Shaped): boolean => b.wall === 'timber' && HOMES.includes(b.kind) && (b.roof === 'gable' || b.roof === 'hip');
/** a great church shows the street two square towers */
export const isTwin = (b: Pick<Building, 'kind' | 'roof' | 'features' | 'w' | 'd'>): boolean => b.kind === 'temple' && b.roof !== 'dome' && has(b, 'belltower') && b.w >= 8 && b.d >= 5;
/** a palace front is broken by square pavilions with roofs of their own */
export const pavilionsOf = (b: Building): { x: number; z: number; h: number }[] => {
  if (b.kind !== 'palace' || b.roof === 'dome' || has(b, 'crenellated') || b.w < 7) return [];
  const h = Math.min(1.9, b.w * 0.17, b.d / 2), z = b.z + b.d - h + 0.1, mid = [{ x: b.x + b.w / 2, z, h }];
  if (b.w < 11) return mid;
  const e = Math.min(1.5, h);
  return [...mid, { x: b.x + e, z: b.z + b.d - e + 0.1, h: e }, { x: b.x + b.w - e, z: b.z + b.d - e + 0.1, h: e }];
};
/** the round towers of a castle; `cone` = under slate roofs, otherwise open gun platforms */
export const castleTowers = (b: Building): { x: number; z: number; r: number }[] => {
  if (b.kind !== 'landmark' || !has(b, 'crenellated') || b.roof !== 'flat' || Math.min(b.w, b.d) < 4) return [];
  const r = Math.min(1.45, Math.max(0.6, Math.min(b.w, b.d) * 0.17)), x0 = b.x, x1 = b.x + b.w, z0 = b.z, z1 = b.z + b.d;
  const at = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]];
  if (b.w >= 9) at.push([x0 + b.w * 0.34, z1], [x0 + b.w * 0.66, z1]);
  return at.map(([x, z]) => ({ x, z, r }));
};

const prepare = (b: Building): Building => (b.roof === 'gable' && (b.kind === 'temple' || isOld(b)) ? { ...b, ridge: 'z' } : b);

/** Section of a pitched roof: from the eaves it climbs `rise` over `inset`, then goes on to the ridge at FR.pitch. `inset` = the whole half span means one plain slope. */
export function section(b: Building): { inset: number; rise: number; half: number; top: number } {
  const alongX = b.roof === 'gable' ? b.ridge === 'x' : b.w >= b.d;
  const half = (alongX ? b.d : b.w) / 2;
  const plain = isOld(b) ? EN.pitch : b.kind === 'temple' ? 1.05 : ['warehouse', 'shipyard', 'landmark'].includes(b.kind) ? 0.9 : 0;
  if (plain) return { inset: half, rise: half * plain, half, top: half * plain };
  const inset = Math.min(0.62, half * 0.38), rise = inset * 2.2;
  return { inset, rise, half, top: rise + (half - inset) * FR.pitch };
}

function masses(b: Building, ch: { ornament: number }, tw: Square | null, base: number): Mass[] {
  const x0 = b.x, x1 = b.x + b.w, z0 = b.z, z1 = b.z + b.d, W = b.w, D = b.d, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const H = base + b.floors * b.floorHeight;
  const out: Mass[] = [];
  const box = (ax: number, bx: number, az: number, bz: number, y0: number, y1: number, role: string) => out.push({ t: 'box', x0: ax, x1: bx, z0: az, z1: bz, y0, y1, role });
  const sq = (x: number, z: number, h: number, y0: number, y1: number, role: string) => box(x - h, x + h, z - h, z + h, y0, y1, role);
  const drum = (x: number, z: number, r0: number, r1: number, y0: number, y1: number, seg: number, role: string) => out.push({ t: 'drum', x, z, r0, r1, y0, y1, seg, role });
  /** steep square slate roof cut off flat: half width h at the foot, h * k at the top */
  const cap = (x: number, z: number, h: number, k: number, y0: number, y1: number) => {
    drum(x, z, h * Math.SQRT2, h * k * Math.SQRT2, y0, y1, 4, 'roof');
    for (let i = 0; i < 4; i++) sq(x, z, h * (1 - ((1 - k) * i) / 4), y0, y0 + ((y1 - y0) * i) / 4 + 0.02, 'measure');
    sq(x, z, h * k + 0.05, y1 - 0.02, y1 + 0.08, 'lead');
  };
  /** octagonal slate spire with a pinnacle on each corner of a tower of side s */
  const fleche = (x: number, z: number, s: number, y: number) => {
    sq(x, z, s / 2 + 0.1, y - 0.16, y, 'trim');
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      sq(x + i * (s / 2 - 0.12), z + j * (s / 2 - 0.12), 0.13, y, y + 0.4, 'trim');
      drum(x + i * (s / 2 - 0.12), z + j * (s / 2 - 0.12), 0.17, 0, y + 0.4, y + 0.95, 4, 'trim');
    }
    drum(x, z, s * 0.46, 0, y, y + s * 1.55, 8, 'roof');
  };

  if (tw) {
    if (tw.crown === 'battlements') return out;
    const x = (tw.x0 + tw.x1) / 2, z = (tw.z0 + tw.z1) / 2, s = tw.side;
    if (b.kind === 'temple') { fleche(x, z, s, H); return out; }
    // a clock tower: high pavilion roof, an open lantern for the bell, a small lead cap
    sq(x, z, s / 2 + 0.14, H - 0.2, H + 0.04, 'trim');
    const y = H + 0.04 + s * 0.85, r = s * 0.17, l = y + 0.08 + s * 0.4;
    cap(x, z, s / 2 + 0.06, 0.45, H + 0.04, y);
    drum(x, z, r, r, y + 0.08, l, 8, 'lantern');
    drum(x, z, r + 0.07, r + 0.07, l, l + 0.08, 8, 'lead');
    drum(x, z, r + 0.05, 0, l + 0.08, l + 0.08 + s * 0.45, 8, 'lead');
    return out;
  }

  const pitched = b.roof === 'gable' || b.roof === 'hip', alongX = b.roof === 'gable' ? b.ridge === 'x' : W >= D;
  if (pitched) {
    // the slopes, as steps a quarter of a cell wide
    const S = section(b), n = Math.max(3, Math.ceil(S.half / 0.25));
    const at = (i: number) => (i <= S.inset ? (S.rise * i) / S.inset : S.rise + (i - S.inset) * FR.pitch);
    for (let k = 1; k <= n; k++) {
      const i = k === n ? S.half - 0.04 : (S.half * k) / n, dx = !alongX || b.roof === 'hip' ? i : 0, dz = alongX || b.roof === 'hip' ? i : 0;
      box(x0 + dx, x1 - dx, z0 + dz, z1 - dz, H, H + at(i), 'measure');
    }
    if (isOld(b)) return [...out, ...(enMasses(b, ch, null, base) as Mass[])];
  }

  const crenel = has(b, 'crenellated');
  const top = pitched ? H + section(b).top : b.roof === 'shed' ? H + (D + (crenel ? -0.24 : FR.shed.over)) * FR.shed.pitch : H + (b.roof === 'dome' ? FR.dome.deck : FR.parapet) + FR.coping;

  if (b.roof === 'dome') {
    // the lantern on the dome; deck, drum and dome are the generic ones
    const r = Math.max(0.8, Math.min(W, D) * FR.dome.radius), y = H + FR.dome.drum + r * (1 + FR.dome.point * 0.45);
    const l = Math.max(0.26, r * 0.2), k = Math.max(0.33, r * 0.25), e = y + Math.max(0.5, r * 0.42);
    drum(cx, cz, r + 0.12, r + 0.12, H + FR.dome.drum - 0.14, H + FR.dome.drum + 0.04, 12, 'trim');
    drum(cx, cz, l, l, y - 0.15, e, 8, 'lantern');
    drum(cx, cz, k, k, e, e + 0.08, 8, 'gilt');
    drum(cx, cz, k, 0, e + 0.08, e + 0.08 + k * 2.2, 8, 'gilt');
  } else if (b.kind === 'temple') {
    if (isTwin(b)) {
      const s = Math.min(3.2, W * 0.31), t = top + 1.0;
      for (const x of [x0 + s / 2, x1 - s / 2]) {
        box(x - s / 2, x + s / 2, z1 - s, z1 + 0.12, base - 0.3, t, 'tower');
        box(x - s / 2 - 0.08, x + s / 2 + 0.08, z1 - s - 0.08, z1 + 0.2, t, t + 0.12, 'trim');
        box(x - s / 2 + 0.1, x + s / 2 - 0.1, z1 - s + 0.1, z1 + 0.02, t + 0.1, t + 0.18, 'lead');
      }
      box(x0 + s, x1 - s, z1 - 0.45, z1 + 0.08, H - 0.2, H + 3.5, 'stone');
      const z = z0 + D * 0.36, a = Math.max(0.3, W * 0.05);
      sq(cx, z, a, top - 0.6, top + 0.35, 'lead');
      drum(cx, z, a * 0.95, 0, top + 0.35, top + 0.35 + W * 0.42, 8, 'lead');
    } else if (has(b, 'belltower')) {
      const s = Math.min(2.6, Math.max(1.4, W * 0.42), D), t = top + 1.0;
      box(cx - s / 2, cx + s / 2, z1 - s, z1 + 0.12, base - 0.3, t, 'tower');
      fleche(cx, z1 - s / 2 + 0.06, s, t);
    } else if (pitched) {
      const z = alongX ? cz : z0 + Math.round(D * 1.2) / 2;
      sq(cx, z, 0.32, top - 0.5, top + 0.25, 'lead');
      drum(cx, z, 0.24, 0.24, top + 0.25, top + 0.75, 8, 'lantern');
      drum(cx, z, 0.36, 0, top + 0.75, top + 2.1, 8, 'roof');
    }
  } else if (has(b, 'belltower')) {
    sq(cx, cz, 0.6, H - 0.1, top + 0.3, 'lead');
    drum(cx, cz, 0.42, 0.42, top + 0.3, top + 1.1, 8, 'lantern');
    drum(cx, cz, 0.54, 0.54, top + 1.1, top + 1.2, 8, 'trim');
    out.push({ t: 'dome', x: cx, z: cz, r: 0.48, y0: top + 1.2, point: 0.8, segs: 8, rings: 4, role: 'roof' });
  }

  for (const p of pavilionsOf(b)) {
    const y = H + 0.75, r = p.h * 1.35;
    sq(p.x, p.z, p.h, base - 0.3, y, 'pavilion');
    sq(p.x, p.z, p.h + 0.12, y, y + 0.16, 'trim');
    cap(p.x, p.z, p.h + 0.06, 0.5, y + 0.16, y + 0.16 + r);
  }

  if (has(b, 'chimney') || HEARTHS.includes(b.kind)) {
    const y = top + 0.75;
    const put = (x: number, z: number, hx: number, hz: number) => {
      box(x - hx, x + hx, z - hz, z + hz, H - 0.5, y, 'stack');
      box(x - hx - 0.06, x + hx + 0.06, z - hz - 0.06, z + hz + 0.06, y - 0.22, y - 0.06, 'trim');
    };
    const S = section(b), inset = b.roof === 'hip' ? Math.min(S.half, S.inset + 0.5, (alongX ? W : D) / 2 - 0.3) : 0.3;
    if (pitched && alongX) {
      put(x0 + inset, cz, 0.23, 0.55);
      if (W >= 4) put(x1 - inset, cz, 0.23, 0.55);
    } else if (pitched) {
      put(cx, z0 + inset, 0.55, 0.23);
    } else put(x0 + 0.75, z0 + 0.4, 0.55, 0.23);
  }

  for (const { x, z, r } of castleTowers(b)) {
    const y = top + 1.0;
    drum(x, z, r * 1.06, r, base - 0.3, y - 0.5, 14, 'turret');
    drum(x, z, r + 0.16, r + 0.16, y - 0.5, y, 14, 'turret');
    if (b.roofTile === 'slate') drum(x, z, r + 0.22, 0, y, y + r * 2.3, 14, 'roof');
  }
  return out;
}

export const frenchShape: Shape = {
  heights: {
    pitch: FR.pitch,
    over: FR.over,
    shed: FR.shed,
    flat: { parapet: FR.parapet, coping: FR.coping, strip: FR.strip },
    crenel: { parapet: 0.45, merlon: 0.42 },
    crenelKinds: [],
    templeRidgeZ: true,
    dome: { form: 'drum', deck: FR.dome.deck, coping: FR.coping, radius: FR.dome.radius, drum: FR.dome.drum, point: FR.dome.point, lantern: 0.3 },
    tower: { crown: 'spire', belfryParapet: 0, belfryCoping: 0, bartizan: 'square' },
    belltower: '',
    chimney: '',
    flatExtra: 'none',
    kinds: 'broken slate roofs, pavilions, spires and castle towers are listed piece by piece in frenchShape.ts; timber houses are the English ones',
  },
  prepare,
  masses,
};
