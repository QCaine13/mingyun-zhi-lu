// The New World kit's roofs, chimneys, cupolas, steeples and odd structures as plain numbers:
// styles/newworld.ts draws them, heights.ts measures them (through shapes.ts), both from this one list.
//
// heights.ts always starts from a plain roof at NW.pitch on the building's walls, so that is the
// shallowest slope of the kit; every steeper roof adds `measure` slices, which the kit never draws.
import type { Building } from './layout.ts';
import type { Mass, Shape, Square } from './shapes.ts';

export const NW = { pitch: 0.5, over: 0.2, shed: { pitch: 0.42, over: 0.2 }, jetty: 0.28, parapet: 0.5, rail: 0.5, salt: 1.18, block: { pitch: 0.66, over: 0.24 }, yardOver: 0.2 } as const;

type Look = Pick<Building, 'kind' | 'roof' | 'wall' | 'features' | 'variant' | 'floors'>;
const has = (b: Pick<Building, 'features'>, f: string) => (b.features as readonly string[]).includes(f);
const HOMES: readonly string[] = ['house', 'shop', 'tavern', 'inn'];
/** kinds that always have a chimney */
const HEARTHS: readonly string[] = [...HOMES, 'bank', 'guild', 'palace', 'harbor'];
const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);
export const isHome = (b: Pick<Building, 'kind'>): boolean => HOMES.includes(b.kind);

// ---------------- buildings that are not four walls and a roof ----------------
/** `salt`: a house whose back roof runs down to the lower storey; `beacon`, `blockhouse`, `mill`, `yard` (open boat shed with a hull on the stocks) */
export type Form = 'salt' | 'beacon' | 'blockhouse' | 'mill' | 'yard';
/** what prepare() leaves on such a building: its written storeys. The prepared `floors` x `floorHeight` is only the part that really fills the footprint */
export interface Note { form: Form; floors: number; fh: number }
export const noteOf = (b: object): Note | null => (b as { nw?: Note }).nw ?? null;
/** wall height as written in the port file */
export const written = (b: Building): number => { const n = noteOf(b); return n ? n.floors * n.fh : b.floors * b.floorHeight; };

const towerlike = (b: Building) => Math.min(b.w, b.d) <= 4 && b.floors >= 4 && b.floors * b.floorHeight >= 2 * Math.min(b.w, b.d);

function prepare(b: Building): Building {
  if (noteOf(b)) return b;
  const note = (form: Form, o: Partial<Building>): Building => Object.assign({ ...b, ...o }, { nw: { form, floors: b.floors, fh: b.floorHeight } satisfies Note });
  const bare = b.features.filter((f) => f === 'sign');
  if (b.kind === 'landmark') {
    if (has(b, 'belltower')) return note('beacon', { roof: 'flat', floors: 1, floorHeight: 0.5, features: bare });
    if (has(b, 'crenellated')) return note('blockhouse', { roof: 'hip', features: bare });
    return note('mill', { roof: 'flat', floors: 1, floorHeight: 0.25, features: bare });
  }
  if (b.kind === 'shipyard') return note('yard', { roof: 'flat', floors: 1, floorHeight: 0.06, features: bare });
  // no battlements here: a tower written with them gets a jettied fighting top, which comes from masses()
  const features = has(b, 'crenellated') && !has(b, 'belltower') && towerlike(b) ? [...b.features, 'belltower' as const] : b.features;
  const r: Building = { ...b, features };
  if (b.kind === 'temple') return { ...r, roof: b.roof === 'gable' ? 'gable' : 'hip', ridge: 'z' };
  if (b.roof === 'dome') return { ...r, roof: 'hip' };
  if (b.kind === 'warehouse' && b.roof === 'gable') return { ...r, ridge: b.w <= 8 ? 'z' : 'x' };
  if (b.roof === 'shed' && isHome(b) && b.floors >= 2 && !features.includes('belltower') && !has(b, 'crenellated')) return note('salt', { roof: 'gable', ridge: 'x', floors: b.floors - 1 });
  return r;
}

// ---------------- plan ----------------
/** upper storeys lean out: `front` over the street, `round` on every side (the town house on its posts, a garrison house) */
export function jettyOf(b: Building): { front: number; round: number } {
  const n = noteOf(b), floors = n?.floors ?? b.floors;
  if (floors < 2 || (n && n.form !== 'salt') || towerlike(b)) return { front: 0, round: 0 };
  if (b.kind === 'market' || (isHome(b) && has(b, 'crenellated'))) return { front: NW.jetty, round: NW.jetty };
  return { front: isHome(b) && b.wall === 'timber' && b.variant % 2 === 1 && !has(b, 'arcade') && !has(b, 'balcony') ? NW.jetty : 0, round: 0 };
}
export interface Rect { x0: number; x1: number; z0: number; z1: number }
/** the walls the roof stands on */
export function roofRect(b: Building): Rect {
  const j = jettyOf(b);
  return { x0: b.x - j.round, x1: b.x + b.w + j.round, z0: b.z - j.round, z1: b.z + b.d + Math.max(j.front, j.round) };
}

/** a roof in two slopes, steep below and shallow above: `gable` with `chimney` */
export const isGambrel = (b: Look): boolean => b.roof === 'gable' && has(b, 'chimney') && !noteOf(b) && !['temple', 'warehouse', 'market'].includes(b.kind);
const lime = (b: Look) => b.wall === 'whitewash' || b.wall === 'plaster';

/** Slope from the eaves inward: [inset, rise] points up to the ridge, or to a flat deck of half width `deck`. */
export interface Section { pts: [number, number][]; half: number; top: number; deck: number; pitch: number }
export function section(b: Building): Section {
  const R = roofRect(b), alongX = b.roof === 'gable' ? b.ridge === 'x' : R.x1 - R.x0 >= R.z1 - R.z0;
  const half = (alongX ? R.z1 - R.z0 : R.x1 - R.x0) / 2;
  if (isGambrel(b)) {
    const a = half * 0.4, rise = a * 2.1, top = rise + (half - a) * NW.pitch;
    return { pts: [[a, rise], [half, top]], half, top, deck: 0, pitch: 2.1 };
  }
  const p = b.kind === 'temple' ? (b.roof === 'gable' ? 1.1 : 0.78) : b.kind === 'landmark' ? NW.block.pitch : b.kind === 'warehouse' ? 0.95 : lime(b) ? 0.64 : b.wall === 'timber' || b.kind === 'market' ? 1.18 : 0.95;
  const deck = b.roof === 'hip' && half >= 1.7 && ['temple', 'harbor', 'palace'].includes(b.kind) ? Math.min(1.3, half * 0.42) : 0;
  const pitch = Math.max(NW.pitch, Math.min(p, (b.kind === 'temple' ? 6 : 4.6) / half)), i = half - deck;
  return { pts: [[i, i * pitch]], half, top: i * pitch, deck, pitch };
}

/** Outline of a gable end, from the low cross coordinate (west or north) to the high one. */
export interface Profile { alongX: boolean; line: [number, number][]; mid: number; top: number }
export function profile(b: Building, H: number): Profile {
  const R = roofRect(b);
  if (noteOf(b)?.form === 'salt') {
    const p = NW.salt, back = b.floorHeight, D = R.z1 - R.z0, r = clamp((D - back / p) / 2, Math.min(0.9, D * 0.4), D / 2), mid = R.z1 - r, top = H + back + r * p;
    return { alongX: true, line: [[R.z0, H], [mid, top], [R.z1, H + back], [R.z1, H]], mid, top };
  }
  const alongX = b.ridge === 'x', S = section(b), [c0, c1] = alongX ? [R.z0, R.z1] : [R.x0, R.x1], mid = (c0 + c1) / 2;
  const up = S.pts.map(([i, y]): [number, number] => [c0 + i, H + y]), down = S.pts.slice(0, -1).reverse().map(([i, y]): [number, number] => [c1 - i, H + y]);
  return { alongX, line: [[c0, H], ...up, ...down, [c1, H]], mid, top: H + S.top };
}
/** height of an outline at cross coordinate c */
export function heightAt(line: readonly [number, number][], c: number): number {
  let y = -Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [a, ya] = line[i], [e, ye] = line[i + 1];
    if (c < a - 1e-9 || c > e + 1e-9) continue;
    y = Math.max(y, e - a < 1e-9 ? Math.max(ya, ye) : ya + ((ye - ya) * (c - a)) / (e - a));
  }
  return y;
}

/** cross gables standing on the front wall, with small roofs running back into the main one */
export interface Gablet { x: number; half: number; pitch: number; z: number; top: number }
export function gabletsOf(b: Building, H: number): Gablet[] {
  const hip = b.roof === 'hip';
  if (noteOf(b) || isGambrel(b) || has(b, 'crenellated') || !((b.roof === 'gable' && b.ridge === 'x') || (hip && b.w >= b.d)) || b.kind === 'temple' || (lime(b) && b.kind !== 'market') || towerlike(b)) return [];
  const W = b.w, S = section(b), wide = W >= 9.5 ? 3 : W >= 6 ? 2 : 1;
  const n = b.kind === 'market' || b.kind === 'inn' ? (hip ? 1 : wide) : ['palace', 'guild', 'warehouse'].includes(b.kind) ? 1 : isHome(b) && !hip && b.wall === 'timber' && b.variant >= 8 ? Math.min(2, wide) : 0;
  if (!n || W < 4) return [];
  const half = Math.min(1.5, (W - 0.4) / (2 * n) - 0.12, S.half - 0.2, hip ? W / 4 : 9);
  if (half < 0.7) return [];
  return Array.from({ length: n }, (_, i) => ({ x: b.x + ((i + 0.5) * W) / n, half, pitch: S.pitch, z: roofRect(b).z1, top: H + half * S.pitch }));
}

// ---------------- odd structures ----------------
/** the beacon on its low stone mound: a mast with footrests, an arm at the top, an iron fire basket hung from it */
export function beacon(b: Building, base: number) {
  const top = base + clamp(written(b), 5, 13), x = b.x + b.w / 2, z = b.z + b.d / 2, foot = base + b.floorHeight;
  return { x, z, foot, top, arm: top - 0.55, reach: Math.min(1.05, b.w / 2 + 0.2) };
}
/** the post mill: a boarded body on one great post, braced on a trestle; ridge and windshaft point south */
export function mill(b: Building, base: number) {
  const x = b.x + b.w / 2, z = b.z + b.d / 2, foot = base + b.floorHeight, top = base + clamp(written(b), 5.4, 9.5);
  const hw = clamp(b.w * 0.29, 0.5, 1.15), hd = clamp(b.d * 0.27, 0.5, 1.3), eave = top - hw * 1.15, floor = foot + (top - foot) * 0.3;
  const hub = eave - 0.05, front = z + hd + 0.34, back = z - hd, end = Math.max(b.z + 0.1, back - 1.3);
  const rungs = Array.from({ length: 7 }, (_, i) => ({ z: back + ((end - back) * (i + 1)) / 8, y: floor + ((foot - floor) * (i + 1)) / 8 }));
  return { x, z, foot, top, hw, hd, eave, floor, hub, front, end, rungs, sail: Math.min(hub - foot - 0.45, hw + 2.5) };
}
/** the boat yard: an open boarded shed along the back, a hull in frame on the stocks before it */
export function yard(b: Building, base: number) {
  const foot = base + b.floorHeight, wall = clamp(written(b), 2.6, 4.2), ds = b.d < 3.4 ? b.d : clamp(b.d * 0.42, 1.6, 3), eave = base + wall, pitch = 0.72, top = eave + (ds / 2) * pitch;
  const room = b.d - ds, beam = Math.min(2.1, room - 0.5), x0 = b.x + 0.35, x1 = b.x + b.w - 0.35;
  const hull = beam < 0.9 || x1 - x0 < 2.4 ? null : { x0, x1, z: b.z + ds + room / 2 + 0.05, beam, keel: foot + 0.5, deep: Math.min(1.75, (x1 - x0) * 0.32) };
  return { foot, ds, eave, pitch, top, hull };
}
/** half beam and rail height of the hull at u = 0 (stern) .. 1 (stem) */
export function hullAt(h: NonNullable<ReturnType<typeof yard>['hull']>, u: number): { half: number; rail: number } {
  const bow = Math.sqrt(Math.max(0, 1 - Math.max(0, (u - 0.5) / 0.5) ** 2.4)), stern = 1 - 0.42 * Math.max(0, (0.4 - u) / 0.4) ** 2;
  return { half: (h.beam / 2) * Math.min(bow, stern), rail: h.keel + h.deep * (1 + 0.3 * (2 * u - 1) ** 2) };
}
/** what lies flat on the hull: deck beams across every other frame, and the staging down the near side */
export function hullTops(h: NonNullable<ReturnType<typeof yard>['hull']>): { frames: number; beams: { x: number; half: number; y: number }[]; stage: Rect & { y: number } } {
  const L = h.x1 - h.x0, frames = Math.max(6, Math.round(L / 0.42)), z = h.z + h.beam / 2 + 0.24, beams = [];
  for (let i = 0; i < frames; i += 2) { const u = frameAt(i, frames), a = hullAt(h, u); beams.push({ x: h.x0 + L * u, half: a.half, y: a.rail - 0.08 }); }
  return { frames, beams, stage: { x0: h.x0 + L * 0.05, x1: h.x0 + L * 0.91, z0: z - 0.26, z1: z + 0.02, y: h.keel + h.deep * 0.62 + 0.05 } };
}
/** station of frame i of n, 0 (stern) .. 1 (stem) */
export const frameAt = (i: number, n: number): number => 0.05 + (0.87 * i) / (n - 1);
/** side of the square tower standing in the front of a church, 0 without one */
export const steepleSide = (b: Building): number => (b.kind === 'temple' && b.roof === 'gable' && has(b, 'belltower') ? Math.min(2.8, Math.max(1.4, b.w * 0.4), b.d) : 0);
/** the blockhouse: a stone storey, and a wider one of squared logs on top of it */
export function blockhouse(b: Building, base: number) {
  const H = base + b.floors * b.floorHeight, out = 0.42;
  return { H, out, top: H + (Math.min(b.w, b.d) / 2 + out) * NW.block.pitch, split: base + (H - base) * (b.floors > 1 ? 1 - 1 / b.floors : 0.5) };
}

// ---------------- everything that stands on the walls ----------------
function masses(b: Building, _ch: { ornament: number }, tw: Square | null, base: number): Mass[] {
  const x0 = b.x, x1 = b.x + b.w, z0 = b.z, z1 = b.z + b.d, W = b.w, D = b.d, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const H = base + b.floors * b.floorHeight, note = noteOf(b);
  const out: Mass[] = [];
  const box = (ax: number, bx: number, az: number, bz: number, y0: number, y1: number, role: string) => { if (bx - ax > 1e-6 && bz - az > 1e-6) out.push({ t: 'box', x0: ax, x1: bx, z0: az, z1: bz, y0, y1, role }); };
  const sq = (x: number, z: number, h: number, y0: number, y1: number, role: string) => box(x - h, x + h, z - h, z + h, y0, y1, role);
  const drum = (x: number, z: number, r0: number, r1: number, y0: number, y1: number, seg: number, role: string) => out.push({ t: 'drum', x, z, r0, r1, y0, y1, seg, role });
  /** measure slices a quarter of a cell wide, aligned to the grid, under a height function of x or z */
  const slices = (a: number, e: number, top: (p: number, q: number) => number, put: (p: number, q: number, y: number) => void) => {
    for (let s = Math.floor(a * 4) / 4; s < e - 1e-6; s += 0.25) { const p = Math.max(a, s), q = Math.min(e, s + 0.25), y = top(p, q); if (y > -Infinity) put(p, q, y); }
  };
  /** boarded belfry on a roof: a square foot, an open eight-sided bell stage, a cap */
  const cupola = (x: number, z: number, s: number, y: number, foot: number, spire: boolean) => {
    sq(x, z, s + 0.14, foot, y, 'board');
    sq(x, z, s + 0.2, y, y + 0.08, 'trim');
    const a = y + 0.08 + s * 1.9;
    drum(x, z, s, s, y + 0.08, a, 8, 'lantern');
    drum(x, z, s + 0.15, s + 0.15, a, a + 0.1, 8, 'trim');
    if (spire) drum(x, z, s + 0.1, 0, a + 0.1, a + 0.1 + s * 3.4, 8, 'shingle');
    else out.push({ t: 'dome', x, z, r: s + 0.06, y0: a + 0.1, point: 0.9, segs: 8, rings: 4, role: 'shingle' });
  };
  /** the wooden steeple on a square tower of side s: a skirt, an open lantern, a long shingled spire */
  const steeple = (x: number, z: number, s: number, y: number) => {
    sq(x, z, s / 2 + 0.14, y - 0.16, y + 0.02, 'trim');
    const a = y + s * 0.3, r = s * 0.34, l = a + s * 0.5;
    drum(x, z, (s / 2 + 0.1) * Math.SQRT2, r * 1.2, y + 0.02, a, 4, 'shingle');
    sq(x, z, s * 0.42, y, y + s * 0.1, 'measure');
    drum(x, z, r, r, a - 0.02, l, 8, 'lantern');
    drum(x, z, r + 0.12, r + 0.12, l, l + 0.1, 8, 'trim');
    drum(x, z, r + 0.08, 0, l + 0.1, l + 0.1 + s * 2.3, 8, 'shingle');
  };

  if (note?.form === 'beacon') {
    const k = beacon(b, base);
    sq(k.x, k.z, Math.min(0.62, W / 2), k.foot, k.foot + 0.9, 'measure'); // the raking braces
    box(k.x - 0.2, k.x + k.reach, k.z - 0.05, k.z + 0.05, k.arm - 0.1, k.arm, 'spar');
    drum(k.x + k.reach - 0.12, k.z, 0.2, 0.31, k.arm - 1.0, k.arm - 0.6, 8, 'basket');
    return out;
  }
  if (note?.form === 'mill') {
    const k = mill(b, base);
    const y = (p: number, q: number) => (p < k.x && q > k.x ? k.top : k.top - Math.min(Math.abs(p - k.x), Math.abs(q - k.x)) * 1.15), a = k.x - k.hw - 0.12, e = k.x + k.hw + 0.12;
    slices(a, e, y, (p, q, h) => box(p, q, k.z - k.hd, k.z + k.hd, k.floor, h, 'measure'));
    // the verges, a cell at a time: strips that thin would not count one by one
    for (let s = Math.floor(a); s < e; s++) { const p = Math.max(a, s), q = Math.min(e, s + 1); for (const v of [k.z - k.hd - 0.16, k.z + k.hd - 0.14]) box(p, q, v, v + 0.3, k.eave, y(p, q), 'measure'); }
    box(k.x - 0.1, k.x + 0.1, k.z + k.hd - 0.2, k.front + 0.02, k.hub - 0.1, k.hub + 0.1, 'measure'); // the windshaft
    slices(k.end, k.z - k.hd, (_, q) => k.floor - ((k.floor - k.foot) * (k.z - k.hd - q)) / (k.z - k.hd - k.end), (p, q, y) => box(k.x - 0.33, k.x + 0.33, p, q, k.foot, y, 'measure')); // the ladder
    return out;
  }
  if (note?.form === 'yard') {
    const k = yard(b, base), m = z0 + k.ds / 2;
    slices(z0, z0 + k.ds + NW.yardOver, (p, q) => (p < m && q > m ? k.top : k.top - Math.min(Math.abs(p - m), Math.abs(q - m)) * k.pitch), (p, q, y) => box(x0, x1, p, q, base, y, 'measure'));
    if (k.hull) {
      const t = hullTops(k.hull), z = k.hull.z;
      for (const m of t.beams) box(m.x - 0.045, m.x + 0.045, z - m.half, z + m.half, m.y - 0.08, m.y, 'measure');
      const q = k.hull, X = (u: number) => q.x0 + (q.x1 - q.x0) * u;
      box(X(0.9), X(0.97), z - 0.085, z + 0.085, q.keel, q.keel + q.deep * 0.4, 'measure'); // the stem
      box(t.stage.x0, t.stage.x1, t.stage.z0, t.stage.z1, t.stage.y - 0.05, t.stage.y, 'measure');
    }
    return out;
  }

  /** nested steps of a hipped roof on rectangle R, each as high as the slope gets before the next one starts */
  const hipSteps = (R: Rect, y: number, pitch: number, inset: number) => {
    for (let k = 0; k < inset - 0.01; k += 0.25) box(Math.max(x0, R.x0 + k), Math.min(x1, R.x1 - k), Math.max(z0, R.z0 + k), Math.min(z1, R.z1 - k), y, y + Math.min(k + 0.25, inset) * pitch, 'measure');
  };
  if (note?.form === 'blockhouse') {
    const k = blockhouse(b, base), R = { x0: x0 - k.out, x1: x1 + k.out, z0: z0 - k.out, z1: z1 + k.out }, h = Math.min(W, D) / 2 + k.out;
    hipSteps(R, H, NW.block.pitch, h - 0.02);
    sq(cx, cz, 0.2, k.top - 0.3, k.top + 0.12, 'trim'); // cap the flagstaff stands on
    return out;
  }

  if (tw) {
    const x = (tw.x0 + tw.x1) / 2, z = (tw.z0 + tw.z1) / 2, s = tw.side;
    if (!has(b, 'crenellated')) { steeple(x, z, s, H); return out; }
    sq(x, z, s / 2 + 0.36, H - 1.7, H + 0.15, 'board');
    drum(x, z, (s / 2 + 0.56) * Math.SQRT2, 0, H + 0.12, H + 0.12 + s * 0.42, 4, 'shingle');
    return out;
  }

  // ---- the roof ----
  let top = H, axis = { x: cx, z: cz }, alongX = W >= D;
  if (b.roof === 'gable') {
    const P = profile(b, H), [a, e] = P.alongX ? [z0, z1] : [x0, x1];
    slices(a, e, (p, q) => Math.max(heightAt(P.line, p), heightAt(P.line, q), ...P.line.filter(([c]) => c > p && c < q).map(([, y]) => y)), (p, q, y) => (P.alongX ? box(x0, x1, p, q, H, y, 'measure') : box(p, q, z0, z1, H, y, 'measure')));
    alongX = P.alongX;
    top = P.top;
    axis = alongX ? { x: cx, z: P.mid } : { x: P.mid, z: cz };
  } else if (b.roof === 'hip') {
    const S = section(b), R = roofRect(b), i = S.half - S.deck;
    alongX = R.x1 - R.x0 >= R.z1 - R.z0;
    axis = { x: (R.x0 + R.x1) / 2, z: (R.z0 + R.z1) / 2 };
    hipSteps(R, H, S.pitch, i);
    top = H + S.top;
    if (S.deck) for (const [ax, bx, az, bz] of [[R.x0 + i, R.x1 - i, R.z1 - i - 0.07, R.z1 - i], [R.x0 + i, R.x1 - i, R.z0 + i, R.z0 + i + 0.07], [R.x0 + i, R.x0 + i + 0.07, R.z0 + i, R.z1 - i], [R.x1 - i - 0.07, R.x1 - i, R.z0 + i, R.z1 - i]]) box(ax, bx, az, bz, top + NW.rail - 0.07, top + NW.rail, 'rail');
  } else if (b.roof === 'shed') top = H + (D + (has(b, 'crenellated') ? -0.24 : NW.shed.over)) * NW.shed.pitch;
  else {
    // a flat roof behind a low boarded parapet
    const t = 0.16, y = H + NW.parapet;
    for (const [ax, bx, az, bz] of [[x0, x1, z1 - t, z1], [x0, x1, z0, z0 + t], [x0, x0 + t, z0 + t, z1 - t], [x1 - t, x1, z0 + t, z1 - t]]) box(ax, bx, az, bz, H - 0.05, y, 'parapet');
    top = y;
  }
  for (const g of gabletsOf(b, H)) {
    const y = (p: number, q: number) => (p < g.x && q > g.x ? g.half : g.half - Math.min(Math.abs(p - g.x), Math.abs(q - g.x))) * g.pitch;
    slices(Math.max(x0, g.x - g.half), Math.min(x1, g.x + g.half), y, (p, q, h) => box(p, q, Math.max(z0, g.z - h / g.pitch), z1, H, H + h, 'measure'));
  }

  // ---- what stands on it ----
  const bell = has(b, 'belltower') || (b.kind === 'market' && Math.min(W, D) >= 4 && b.roof !== 'shed') || (b.kind === 'palace' && Math.min(W, D) >= 4 && b.roof !== 'shed') || (b.kind === 'temple' && b.roof === 'hip');
  let middle = true; // is the middle of the ridge free for the great chimney?
  if (b.kind === 'temple' && b.roof === 'gable') {
    if (has(b, 'belltower')) {
      const s = steepleSide(b), y = top + 0.9;
      box(cx - s / 2, cx + s / 2, z1 - s, z1 + 0.14, base - 0.3, y, 'tower');
      steeple(cx, z1 - s / 2 + 0.07, s, y);
    } else cupola(cx, z1 - Math.min(1.1, D / 2), 0.34, top + 0.25, H, true);
  } else if (bell) {
    const s = clamp(Math.min(W, D) * 0.075, 0.4, 0.78), deck = b.roof === 'hip' && section(b).deck > 0;
    middle = false;
    if (b.roof === 'shed') cupola(cx, z0 + 0.8, s, top + 0.2, H, false);
    else cupola(axis.x, axis.z, s, top + (deck ? 0.35 : 0.3), H, b.kind === 'temple');
  }

  if (has(b, 'chimney') || HEARTHS.includes(b.kind)) {
    /** a brick stack with a corbelled head */
    const put = (x: number, z: number, hx: number, hz: number, y: number) => {
      box(x - hx, x + hx, z - hz, z + hz, H - 0.5, y, 'stack');
      box(x - hx - 0.07, x + hx + 0.07, z - hz - 0.07, z + hz + 0.07, y - 0.34, y - 0.2, 'cap');
      box(x - hx - 0.07, x + hx + 0.07, z - hz - 0.07, z + hz + 0.07, y - 0.12, y, 'cap');
    };
    const pitched = b.roof === 'gable' || b.roof === 'hip', long = alongX ? W : D, a0 = alongX ? x0 : z0;
    if (!pitched) put(x0 + 0.75, z0 + 0.42, 0.5, 0.26, top + 0.8);
    else if (b.wall === 'timber' && isHome(b) && middle) {
      // the old houses gather every hearth into one great stack
      const h = clamp(long * 0.13, 0.42, 0.72), t = clamp((alongX ? D : W) * 0.09, 0.3, 0.42);
      put(axis.x, axis.z, alongX ? h : t, alongX ? t : h, top + 0.95);
    } else {
      const inset = b.roof === 'hip' ? Math.min(section(b).half * 0.8, long / 2 - 0.35) : 0.36, two = long >= 5;
      for (const s of two ? [a0 + inset, a0 + long - inset] : [a0 + inset]) put(alongX ? s : axis.x, alongX ? axis.z : s, alongX ? 0.27 : 0.56, alongX ? 0.56 : 0.27, top + 0.75);
    }
  }
  return out;
}

export const newworldShape: Shape = {
  heights: {
    pitch: NW.pitch,
    over: NW.over,
    shed: NW.shed,
    // the parapet of a flat roof is one of the listed pieces
    flat: { parapet: 0, coping: 0, strip: 0.16 },
    // nobody builds battlements here: `crenellated` makes a garrison house, a blockhouse or a fighting top
    crenel: { parapet: 0, merlon: 0 },
    crenelKinds: [],
    templeRidgeZ: true,
    dome: { form: 'pyramid', flatParapet: 0, coping: 0, over: NW.over },
    tower: { crown: 'spire', belfryParapet: 0, belfryCoping: 0, bartizan: 'square' },
    belltower: 'a boarded cupola on the ridge; on a tower a shingled steeple',
    chimney: 'one great stack on the ridge of a timber house, end stacks otherwise',
    flatExtra: 'none',
    kinds: 'steep, broken and saltbox roofs, cupolas, the mill, the beacon, the blockhouse and the hull in the yard are listed piece by piece in newworldShape.ts',
  },
  prepare,
  masses,
};
