// The English kit's roofs, chimneys, steeples and towers as plain numbers: styles/english.ts draws
// them, heights.ts measures them, both from this one list, so the two cannot drift apart.
import type { Building } from './layout.ts';

export const EN = { pitch: 0.95, over: 0.2, shed: { pitch: 0.42, over: 0.2 }, parapet: 0.5, coping: 0.07, strip: 0.2, domeDeck: 0.4 } as const;

/** which surface a piece is drawn in */
export type EnRole = 'stack' | 'tower' | 'stone' | 'trim' | 'lead' | 'wood' | 'gilt' | 'turret' | 'ribs';
export type EnMass =
  | { t: 'box'; x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; role: EnRole }
  /** round (`seg`-sided) piece, r0 at the foot and r1 at the top; r1 = 0 is a spire */
  | { t: 'drum'; x: number; z: number; r0: number; r1: number; y0: number; y1: number; seg: number; role: EnRole }
  | { t: 'dome'; x: number; z: number; r: number; y0: number; point: number; segs: number; rings: number; role: EnRole };

interface Square { x0: number; x1: number; z0: number; z1: number; side: number; crown: 'belfry' | 'battlements' }
type Choices = { ornament: number };

/** kinds that always have a chimney: a London roof without one is a church, a shed or a tower */
const HEARTHS: readonly string[] = ['house', 'shop', 'tavern', 'inn', 'bank', 'guild', 'palace', 'harbor'];

/** churches show the street a gable; so do the old timber houses */
export const enPrepare = <B extends Pick<Building, 'kind' | 'roof' | 'wall' | 'ridge'>>(b: B): B =>
  b.roof === 'gable' && (b.kind === 'temple' || (b.wall === 'timber' && b.kind !== 'shipyard')) ? { ...b, ridge: 'z' } : b;

/** the staged steeple Wren gave the City churches: square belfry, small round temple, spire, over a tower of side s */
function steeple(cx: number, cz: number, s: number, y: number, lead: boolean): EnMass[] {
  const out: EnMass[] = [];
  const box = (h: number, y0: number, y1: number, role: EnRole, dx = 0, dz = 0) => out.push({ t: 'box', x0: cx + dx - h, x1: cx + dx + h, z0: cz + dz - h, z1: cz + dz + h, y0, y1, role });
  box(s / 2 + 0.12, y - 0.2, y, 'trim');
  const k = s / 2 - 0.12;
  for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.12, y, y + 0.55, 'trim', i * k, j * k);
  const a = y + s * 0.62;
  box(s * 0.31, y, a, 'stone');
  box(s * 0.37, a, a + 0.12, 'trim');
  const b = a + 0.12 + s * 0.5;
  out.push({ t: 'drum', x: cx, z: cz, r0: s * 0.25, r1: s * 0.25, y0: a + 0.12, y1: b, seg: 8, role: 'stone' });
  out.push({ t: 'drum', x: cx, z: cz, r0: s * 0.285, r1: s * 0.285, y0: b, y1: b + 0.1, seg: 8, role: 'trim' });
  out.push({ t: 'drum', x: cx, z: cz, r0: s * 0.24, r1: 0, y0: b + 0.1, y1: b + 0.1 + s * 1.05, seg: 8, role: lead ? 'lead' : 'stone' });
  return out;
}

/** Everything that stands on (or beside) the plain walls and roof. `feats` = the building's features. */
export function enMasses(b0: Building, ch: Choices, tw: Square | null, base: number): EnMass[] {
  const b = enPrepare(b0);
  const x0 = b.x, x1 = b.x + b.w, z0 = b.z, z1 = b.z + b.d;
  const W = b.w, D = b.d, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const H = base + b.floors * b.floorHeight;
  const has = (f: string) => (b.features as readonly string[]).includes(f);
  const out: EnMass[] = [];
  const sq = (x: number, z: number, h: number, y0: number, y1: number, role: EnRole) => out.push({ t: 'box', x0: x - h, x1: x + h, z0: z - h, z1: z + h, y0, y1, role });

  if (tw) {
    if (tw.crown === 'battlements') return out;
    const s = tw.side, x = (tw.x0 + tw.x1) / 2, z = (tw.z0 + tw.z1) / 2;
    if (b.kind !== 'landmark') return steeple(x, z, s, H, !ch.ornament);
    // the Monument: a fluted column on a tall pedestal, a gallery, a gilt urn of flames
    const ped = base + (H - base) * 0.2;
    out.push({ t: 'box', x0, x1, z0, z1, y0: base - 0.3, y1: ped, role: 'stone' });
    out.push({ t: 'box', x0: x0 - 0.1, x1: x1 + 0.1, z0: z0 - 0.1, z1: z1 + 0.1, y0: ped, y1: ped + 0.18, role: 'trim' });
    out.push({ t: 'drum', x, z, r0: s * 0.33, r1: s * 0.33, y0: ped + 0.18, y1: ped + 0.45, seg: 14, role: 'trim' });
    out.push({ t: 'drum', x, z, r0: s * 0.29, r1: s * 0.25, y0: ped + 0.45, y1: H - 0.5, seg: 14, role: 'stone' });
    out.push({ t: 'drum', x, z, r0: s * 0.25, r1: s * 0.33, y0: H - 0.5, y1: H - 0.22, seg: 14, role: 'trim' });
    sq(x, z, s * 0.35, H - 0.22, H, 'trim');
    out.push({ t: 'drum', x, z, r0: s * 0.15, r1: s * 0.13, y0: H, y1: H + s * 0.3, seg: 10, role: 'stone' });
    out.push({ t: 'dome', x, z, r: s * 0.19, y0: H + s * 0.3, point: 1, segs: 10, rings: 4, role: 'gilt' });
    return out;
  }

  // the roof these stand on
  const alongX = b.roof === 'gable' ? b.ridge === 'x' : b.roof === 'hip' ? W >= D : true;
  const half = (alongX ? D : W) / 2;
  const pitched = b.roof === 'gable' || b.roof === 'hip';
  const top = pitched ? H + half * EN.pitch : b.roof === 'shed' ? H + (D + (has('crenellated') ? -0.24 : EN.shed.over)) * EN.shed.pitch : H + (b.roof === 'dome' ? EN.domeDeck : EN.parapet) + EN.coping;

  if (b.kind === 'temple' && b.roof === 'dome') {
    // St Paul's as it stood in 1700: walls and drum up, the dome still a cage of timber centring
    const r = Math.max(0.8, Math.min(W, D) * 0.3), y = top;
    sq(cx, cz, r + 0.3, y - 0.3, y + 0.45, 'stone');
    const d = y + 0.45 + r * 1.15;
    out.push({ t: 'drum', x: cx, z: cz, r0: r, r1: r, y0: y + 0.45, y1: d, seg: 16, role: 'stone' });
    out.push({ t: 'drum', x: cx, z: cz, r0: r + 0.16, r1: r + 0.16, y0: d, y1: d + 0.2, seg: 16, role: 'trim' });
    out.push({ t: 'dome', x: cx, z: cz, r, y0: d + 0.2, point: 0.1, segs: 16, rings: 5, role: 'ribs' });
    out.push({ t: 'drum', x: cx, z: cz, r0: 0.5, r1: 0.5, y0: d + 0.2 + r * 1.045 - 0.05, y1: d + 0.2 + r * 1.045 + 0.08, seg: 10, role: 'wood' });
    // the crane on the working platform
    const k = d + 0.2 + r * 1.045;
    out.push({ t: 'box', x0: cx - 0.05, x1: cx + 0.05, z0: cz - 0.05, z1: cz + 0.05, y0: k, y1: k + 1.2, role: 'ribs' });
    if (Math.min(W, D) >= 4) out.push({ t: 'box', x0: cx - 0.3, x1: cx + 1.1, z0: cz - 0.05, z1: cz + 0.05, y0: k + 1.2, y1: k + 1.28, role: 'ribs' });
    if (W >= 9) for (const x of [x0 + 1.1, x1 - 1.1]) sq(x, z1 - 1.0, 1.15, base - 0.3, top + 1.1, 'stone');
  } else if (has('belltower') && b.roof !== 'dome') {
    if (b.kind === 'temple') {
      const s = Math.min(2.6, Math.max(1.4, W * 0.42), D), t = top + 1.5;
      out.push({ t: 'box', x0: cx - s / 2, x1: cx + s / 2, z0: z1 - s, z1: z1 + 0.14, y0: base - 0.3, y1: t, role: 'tower' });
      out.push(...steeple(cx, z1 - s / 2 + 0.07, s, t, !ch.ornament));
    } else {
      // a timber cupola on the middle of the roof
      sq(cx, cz, 0.55, H - 0.1, top + 0.3, 'wood');
      out.push({ t: 'drum', x: cx, z: cz, r0: 0.42, r1: 0.42, y0: top + 0.3, y1: top + 1.15, seg: 8, role: 'wood' });
      out.push({ t: 'drum', x: cx, z: cz, r0: 0.52, r1: 0.52, y0: top + 1.15, y1: top + 1.25, seg: 8, role: 'trim' });
      out.push({ t: 'dome', x: cx, z: cz, r: 0.46, y0: top + 1.25, point: 0.6, segs: 8, rings: 4, role: 'lead' });
    }
  }

  if (has('chimney') || HEARTHS.includes(b.kind)) {
    const y = top + 0.8;
    const put = (x: number, z: number, hx: number, hz: number) => {
      out.push({ t: 'box', x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, y0: H - 0.5, y1: y, role: 'stack' });
      out.push({ t: 'box', x0: x - hx - 0.06, x1: x + hx + 0.06, z0: z - hz - 0.06, z1: z + hz + 0.06, y0: y - 0.2, y1: y - 0.06, role: 'stack' });
    };
    const inset = b.roof === 'hip' ? Math.min(half, (alongX ? W : D) / 2 - 0.3) : 0.32;
    if (pitched && alongX) {
      const two = W >= 6 || (W >= 4 && ch.ornament);
      put(x0 + inset, cz, 0.24, 0.52);
      if (two) put(x1 - inset, cz, 0.24, 0.52);
    } else if (pitched) put(cx, z0 + inset, 0.52, 0.24);
    else put(x0 + 0.75, z0 + 0.4, 0.52, 0.24);
  }

  if (b.kind === 'landmark' && has('crenellated') && b.roof === 'flat' && Math.min(W, D) >= 4) {
    // the White Tower: four corner turrets under lead cupolas
    const t = Math.min(1.7, Math.max(0.9, Math.min(W, D) * 0.2)), o = 0.18, y = top + 1.7;
    for (const [sx, sz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const ax = sx ? x1 + o - t : x0 - o, az = sz ? z1 + o - t : z0 - o;
      out.push({ t: 'box', x0: ax, x1: ax + t, z0: az, z1: az + t, y0: base - 0.3, y1: y, role: 'turret' });
      out.push({ t: 'box', x0: ax - 0.06, x1: ax + t + 0.06, z0: az - 0.06, z1: az + t + 0.06, y0: y, y1: y + 0.14, role: 'trim' });
      out.push({ t: 'dome', x: ax + t / 2, z: az + t / 2, r: t * 0.46, y0: y + 0.14, point: 1.1, segs: 10, rings: 5, role: 'lead' });
    }
  }
  return out;
}
