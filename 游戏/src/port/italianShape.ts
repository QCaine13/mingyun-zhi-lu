// The Italian kit's roofs, crowns and towers as plain numbers: styles/italian.ts draws them, heights.ts
// measures them (through shapes.ts), both from this one list.
import type { Building } from './layout.ts';
import type { Mass, Shape, Square } from './shapes.ts';

export const IT = {
  pitch: 0.46,
  over: 0.3,
  shed: { pitch: 0.36, over: 0.26 },
  parapet: 0.5,
  coping: 0.07,
  strip: 0.2,
  domeDeck: 0.4,
  crenel: { parapet: 0.45, merlon: 0.42 },
} as const;

export type ItRole = 'brick' | 'stone' | 'trim' | 'lead' | 'copper' | 'gilt' | 'stack' | 'pot' | 'wood' | 'tile' | 'white' | 'bronze' | 'plaque';
type Feat = Pick<Building, 'kind' | 'roof' | 'floors' | 'w' | 'd' | 'features' | 'wall'>;
const has = (b: Pick<Building, 'features'>, f: string) => (b.features as readonly string[]).includes(f);

/** a palace with an arcade is drawn like the Doge's palace */
export const isDoge = (b: Feat): boolean => b.kind === 'palace' && has(b, 'arcade');
/** a landmark on one or two cells without a tower feature is a free-standing column */
export const isColumn = (b: Feat): boolean => b.kind === 'landmark' && Math.max(b.w, b.d) <= 2 && !has(b, 'belltower') && !has(b, 'crenellated');
/** a white square-built landmark tower is a lighthouse */
export const isLighthouse = (b: Feat): boolean => b.kind === 'landmark' && b.wall === 'whitewash' && b.w === b.d;
/** public buildings carry the winged lion on a stone panel over the eaves */
export const hasPlaque = (b: Building): boolean => ['bank', 'guild', 'market', 'harbor', 'palace'].includes(b.kind) && b.w >= 4 && !has(b, 'crenellated') && !(b.roof === 'gable' && b.ridge === 'z');
/** timber sundeck (altana) on the ridge: the Venetian variants with the fourth accent (12, 13) */
const HOMES: readonly string[] = ['house', 'shop', 'tavern', 'inn'];

const prepare = (b: Building): Building => {
  if (b.kind === 'temple' && b.roof === 'gable') return { ...b, ridge: 'z' };
  if (b.kind === 'shipyard' && b.roof === 'gable') return { ...b, ridge: 'z' }; // the arsenal's sheds turn their gables to the water
  if (isColumn(b)) return { ...b, roof: 'flat' };
  if (isDoge(b) && !has(b, 'crenellated') && !(b.floors >= 4 && Math.min(b.w, b.d) <= 4)) return { ...b, features: [...b.features, 'crenellated'] };
  return b;
};

/** white bell chamber, brick attic, steep square spire with a gilt figure: the crown of a campanile of side s */
function campanile(out: Mass[], cx: number, cz: number, s: number, y: number, spire: ItRole): void {
  const sq = (h: number, y0: number, y1: number, role: ItRole) => out.push({ t: 'box', x0: cx - h, x1: cx + h, z0: cz - h, z1: cz + h, y0, y1, role });
  const a = y + 0.12 + Math.max(1.35, s * 0.62), b = a + 0.16 + s * 0.34, c = b + 0.1 + s * 1.2;
  sq(s / 2 + 0.12, y - 0.14, y + 0.12, 'trim');
  sq(s / 2 - 0.04, y + 0.12, a, 'stone');
  sq(s / 2 + 0.12, a, a + 0.16, 'trim');
  sq(s * 0.42, a + 0.16, b, 'brick');
  sq(s * 0.46, b, b + 0.1, 'trim');
  out.push({ t: 'drum', x: cx, z: cz, r0: s * 0.43 * Math.SQRT2, r1: 0, y0: b + 0.1, y1: c, seg: 4, role: spire });
  sq(0.08, c - 0.2, c + 0.12, 'gilt');
}

/** where the domes of a domed church stand, biggest first */
export function domeSpots(b: Pick<Building, 'x' | 'z' | 'w' | 'd'>): { x: number; z: number; r: number }[] {
  const W = b.w, D = b.d, cx = b.x + W / 2, cz = b.z + D / 2;
  if (W < 5 || W < D * 0.75) return [{ x: cx, z: cz, r: Math.max(0.85, Math.min(W, D) * 0.32) }];
  const five = D >= 8, r = Math.max(0.85, five ? Math.min(W * 0.175, D * 0.2) : Math.min(W * 0.19, D * 0.34));
  const side = r * 0.72, out = [{ x: cx, z: cz, r }];
  for (const s of [-1, 1]) out.push({ x: cx + s * (r + side + 0.25), z: cz, r: side });
  if (five) for (const s of [1, -1]) out.push({ x: cx, z: cz + s * (r + side * 0.8 + 0.2), r: side * 0.8 });
  return out;
}

function lighthouse(out: Mass[], cx: number, cz: number, s: number, base: number, H: number): void {
  const drum = (r0: number, r1: number, y0: number, y1: number, role: ItRole, seg = 14) => out.push({ t: 'drum', x: cx, z: cz, r0, r1, y0, y1, seg, role });
  const mid = base + (H - base) * 0.42;
  drum(s * 0.5, s * 0.46, base - 0.3, mid, 'white');
  drum(s * 0.5, s * 0.5, mid, mid + 0.4, 'trim');
  drum(s * 0.36, s * 0.32, mid + 0.4, H - 0.35, 'white');
  drum(s * 0.32, s * 0.43, H - 0.35, H, 'trim');
  drum(s * 0.18, s * 0.18, H, H + 1.0, 'stone', 8);
  drum(s * 0.23, s * 0.23, H + 1.0, H + 1.1, 'trim', 8);
  out.push({ t: 'dome', x: cx, z: cz, r: s * 0.2, y0: H + 1.1, point: 0.4, segs: 8, rings: 3, role: 'lead' });
}

function masses(b: Building, ch: { ornament: number }, tw: Square | null, base: number): Mass[] {
  const x0 = b.x, x1 = b.x + b.w, z0 = b.z, z1 = b.z + b.d, W = b.w, D = b.d, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const H = base + b.floors * b.floorHeight;
  const out: Mass[] = [];
  const box = (ax: number, bx: number, az: number, bz: number, y0: number, y1: number, role: ItRole) => out.push({ t: 'box', x0: ax, x1: bx, z0: az, z1: bz, y0, y1, role });
  const spire: ItRole = b.roofTile === 'terracotta' ? 'tile' : 'copper';

  if (tw) {
    if (tw.crown === 'battlements') return out;
    const x = (tw.x0 + tw.x1) / 2, z = (tw.z0 + tw.z1) / 2;
    if (isLighthouse(b)) lighthouse(out, x, z, tw.side, base, H);
    else campanile(out, x, z, tw.side, H, b.kind === 'landmark' ? 'copper' : spire);
    return out;
  }
  if (isColumn(b)) {
    // capital, a slab over it and the bronze beast; the shaft and the steps are the kit's dressing
    const y = H + IT.parapet + IT.coping;
    box(cx - 0.45, cx + 0.45, cz - 0.45, cz + 0.45, H + 0.2, y, 'trim');
    box(cx - 0.42, cx + 0.36, cz - 0.15, cz + 0.15, y + 0.22, y + 0.56, 'bronze');
    box(cx - 0.6, cx - 0.28, cz - 0.15, cz + 0.15, y + 0.42, y + 0.88, 'bronze');
    return out;
  }

  const crenel = has(b, 'crenellated');
  const alongX = b.roof === 'gable' ? b.ridge === 'x' : b.roof === 'hip' ? W >= D : true;
  const half = (alongX ? D : W) / 2;
  const pitched = b.roof === 'gable' || b.roof === 'hip';
  const top = pitched ? H + half * IT.pitch : b.roof === 'shed' ? H + (D + (crenel ? -0.24 : IT.shed.over)) * IT.shed.pitch : H + (b.roof === 'dome' ? IT.domeDeck : IT.parapet) + IT.coping;

  if (b.roof === 'dome') {
    const church = b.kind === 'temple', spots = church ? domeSpots(b) : [{ x: cx, z: cz, r: Math.min(2.2, Math.max(0.85, Math.min(W, D) * 0.32)) }];
    for (const { x, z, r } of spots) {
      const y = top + Math.max(0.5, r * 0.5), seg = r > 1.2 ? 16 : 12;
      out.push({ t: 'drum', x, z, r0: r, r1: r, y0: top - 0.1, y1: y, seg, role: 'stone' });
      out.push({ t: 'drum', x, z, r0: r + 0.1, r1: r + 0.1, y0: y, y1: y + 0.12, seg, role: 'trim' });
      out.push({ t: 'dome', x, z, r, y0: y + 0.12, point: church ? 0.75 : 0.3, segs: seg, rings: 6, role: 'lead' });
      const k = y + 0.12 + r * (1 + (church ? 0.75 : 0.3) * 0.45), q = Math.max(0.14, r * 0.15);
      out.push({ t: 'drum', x, z, r0: q, r1: q, y0: k - 0.08, y1: k + q * 2.4, seg: 8, role: 'trim' });
      out.push({ t: 'dome', x, z, r: q * 1.35, y0: k + q * 2.4, point: 1, segs: 8, rings: 4, role: church ? 'gilt' : 'lead' });
    }
  }
  if (has(b, 'belltower')) {
    if (b.kind === 'temple') {
      // a campanile rising from a back corner
      const s = Math.min(2.4, Math.max(1.4, Math.min(W, D) * 0.3)), y = top + 2.4 + (b.roof === 'dome' ? domeSpots(b)[0].r * 1.2 : 0), bx = ch.ornament ? x0 - 0.05 : x1 - s + 0.05;
      box(bx, bx + s, z0 - 0.05, z0 - 0.05 + s, base - 0.3, y, 'brick');
      campanile(out, bx + s / 2, z0 - 0.05 + s / 2, s, y, spire);
    } else if (b.roof !== 'dome') {
      // a small bell turret on the middle of the roof
      box(cx - 0.5, cx + 0.5, cz - 0.5, cz + 0.5, H - 0.1, top + 1.3, 'stone');
      box(cx - 0.6, cx + 0.6, cz - 0.6, cz + 0.6, top + 1.3, top + 1.42, 'trim');
      out.push({ t: 'dome', x: cx, z: cz, r: 0.5, y0: top + 1.42, point: 0.6, segs: 8, rings: 4, role: 'lead' });
    }
  }

  if (hasPlaque(b)) box(cx - 1.0, cx + 1.0, z1 - 0.2, z1 + 0.12, H - 0.25, H + 1.18, 'plaque');

  const home = HOMES.includes(b.kind);
  if (b.roof !== 'dome' && (has(b, 'chimney') || (ch.ornament && home))) {
    const inset = b.roof === 'hip' ? Math.min(half * 0.75, (alongX ? W : D) / 2 - 0.4) : 0.7;
    const put = (x: number, z: number) => {
      if (ch.ornament) {
        // Venetian: a slim shaft and a big upturned cone that catches the sparks
        box(x - 0.17, x + 0.17, z - 0.17, z + 0.17, H - 0.5, top + 0.55, 'stack');
        out.push({ t: 'drum', x, z, r0: 0.19, r1: 0.46, y0: top + 0.55, y1: top + 1.25, seg: 8, role: 'stack' });
        out.push({ t: 'drum', x, z, r0: 0.5, r1: 0.5, y0: top + 1.25, y1: top + 1.35, seg: 8, role: 'pot' });
      } else {
        box(x - 0.24, x + 0.24, z - 0.2, z + 0.2, H - 0.5, top + 0.7, 'stack');
        box(x - 0.32, x + 0.32, z - 0.28, z + 0.28, top + 0.7, top + 0.8, 'pot');
      }
    };
    if (pitched && alongX) {
      put(x0 + inset, cz + 0.2);
      if (ch.ornament && W >= 6) put(x1 - inset, cz + 0.2);
    } else if (pitched) put(cx + 0.2, z1 - inset);
    else put(x0 + 0.8, z0 + 0.55);
  }
  if (hasAltana(b, ch)) {
    const s = altanaRect(b);
    box(s.x0, s.x1, s.z0, s.z1, top + 0.32, top + 0.4, 'wood');
  }
  return out;
}

/** `variant` 12 and 13 carry the timber sundeck; the shape list only gets `ch`, so it reads the building's own number */
export const hasAltana = (b: Building, ch: { ornament: number }): boolean => !!ch.ornament && ((b.variant >> 2) & 3) === 3 && HOMES.includes(b.kind) && (b.roof === 'gable' || b.roof === 'hip') && b.w >= 3 && b.d >= 3 && !has(b, 'crenellated') && !has(b, 'belltower');
export const altanaRect = (b: Building) => { const x = b.x + b.w / 2 + (b.w >= 4 && b.w < 6 && b.w >= b.d ? 0.7 : 0), z = b.z + b.d / 2 - (b.d > b.w ? 0.6 : 0); return { x0: x - 0.85, x1: x + 0.85, z0: z - 0.6, z1: z + 0.6 }; };

export const italianShape: Shape = {
  heights: {
    pitch: IT.pitch,
    over: IT.over,
    shed: IT.shed,
    flat: { parapet: IT.parapet, coping: IT.coping, strip: IT.strip },
    crenel: IT.crenel,
    crenelKinds: [],
    templeRidgeZ: true,
    // the domes themselves are pieces of masses(); this row only leaves a small one hidden inside the middle dome
    dome: { form: 'drum', deck: IT.domeDeck, coping: IT.coping, radius: 0, drum: 0.3, point: 0, lantern: 0 },
    tower: { crown: 'spire', belfryParapet: 0, belfryCoping: 0, bartizan: 'square' },
    belltower: 'temple: campanile at a back corner to roof + 2.4, bell chamber, brick attic, square spire; others: bell turret on the roof middle',
    chimney: 'ornament: flared Venetian chimney to roof + 1.35 (always on homes); else a plain stack to roof + 0.8',
    flatExtra: 'none',
    kinds: 'all crowns are listed piece by piece in italianShape.ts',
  },
  prepare,
  masses,
};
