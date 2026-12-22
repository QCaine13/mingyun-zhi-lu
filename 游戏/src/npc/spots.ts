// Activity places for the phase-N4 verbs (npc-designer.md §3.2): resolved spots, talk-group slots,
// lanterns a lamplighter tends. Pure geometry over the layout and the nav graph; plain-node importable.
import { SPOT_KINDS_FOR, spotPlace, type Facing, type PortLayout, type Spot, type SpotKind } from '../port/layout.ts';
import { DIRS8, type NavGraph } from './nav.ts';
import { spotFreeOn, standable } from './targets.ts';

export interface ResolvedSpot {
  id: string;
  kind: SpotKind;
  /** the cell its agent stands on, and the exact standing point (cell centre) */
  cell: number;
  x: number;
  z: number;
  facing: Facing;
  /** real movement reaches its cell from the spawn */
  reach: boolean;
}

/** Every spot of the layout, resolved (spots that cannot be placed are left out: validation reports them). */
export function resolveSpots(L: PortLayout, nav: NavGraph): ResolvedSpot[] {
  const W = nav.width;
  const out: ResolvedSpot[] = [];
  const free = spotFreeOn(nav);
  for (const s of L.spots) {
    const at = spotPlace(s, L, free);
    if (typeof at === 'string' || !free(at.x, at.z)) continue;
    const cell = at.z * W + at.x;
    out.push({ id: s.id, kind: s.kind, cell, x: at.x + 0.5, z: at.z + 0.5, facing: at.facing, reach: nav.reach[cell] === 1 });
  }
  return out;
}

/** Is cell i inside zone `zoneId`? */
export function inZone(L: PortLayout, zoneId: string, x: number, z: number): boolean {
  const zn = L.zones.find((q) => q.id === zoneId);
  return !!zn && zn.rects.some((r) => x >= r.x && x < r.x + r.w && z >= r.z && z < r.z + r.d);
}

/** Spots a verb may use inside a zone (by kind), in layout order. */
export function spotsFor(L: PortLayout, spots: readonly ResolvedSpot[], verb: 'work' | 'talk' | 'sit', zoneId: string, W: number): ResolvedSpot[] {
  return spots.filter((s) => s.reach && SPOT_KINDS_FOR[verb].includes(s.kind) && inZone(L, zoneId, s.cell % W, (s.cell - (s.cell % W)) / W));
}

/** A place in a talk group: where to stand and which way to look (at the centre). */
export interface Slot {
  x: number;
  z: number;
  facing: Facing;
}
/** Distance of a talker from the group centre (they stand ~1.1 apart). */
export const SLOT_OFFSET = 0.55;

/**
 * The talk slots around centre cell c: west (facing right), east (facing left), south (facing up),
 * each usable only when its cell is standable and within a step of the centre's height. The centre
 * cell itself stays free (it is "the middle of the conversation").
 */
export function talkSlots(L: PortLayout, nav: NavGraph, c: number): Slot[] {
  const W = nav.width;
  const cx = c % W;
  const cz = (c - cx) / W;
  const h = nav.height[c];
  const out: Slot[] = [];
  if (!(nav.node[c] && !nav.stairs[c])) return out;
  const ok = (x: number, z: number) => {
    if (x < 0 || z < 0 || x >= W || z >= nav.depth) return false;
    const i = z * W + x;
    return standable(L, nav, i) && Math.abs(nav.height[i] - h) <= 0.3;
  };
  if (ok(cx - 1, cz)) out.push({ x: cx + 0.5 - SLOT_OFFSET, z: cz + 0.5, facing: 'right' });
  if (ok(cx + 1, cz)) out.push({ x: cx + 0.5 + SLOT_OFFSET, z: cz + 0.5, facing: 'left' });
  if (ok(cx, cz + 1)) out.push({ x: cx + 0.5, z: cz + 0.5 + SLOT_OFFSET, facing: 'up' });
  return out;
}

/** Lantern props (type 'lantern') whose cell lies in the zone: their indices in layout.props. */
export function lanternsInZone(L: PortLayout, zoneId: string): number[] {
  const out: number[] = [];
  L.props.forEach((p, i) => {
    if (p.type === 'lantern' && inZone(L, zoneId, Math.floor(p.x), Math.floor(p.z))) out.push(i);
  });
  return out;
}

/** Cells a lamplighter can stand on to reach lantern prop `i` (its standable 8-neighbours, nearest first). */
export function lanternStands(L: PortLayout, nav: NavGraph, i: number): number[] {
  const p = L.props[i];
  const W = nav.width;
  const out: number[] = [];
  for (const [dx, dz] of DIRS8) {
    const x = Math.floor(p.x) + dx;
    const z = Math.floor(p.z) + dz;
    if (x < 0 || z < 0 || x >= W || z >= nav.depth) continue;
    if (standable(L, nav, z * W + x)) out.push(z * W + x);
  }
  return out;
}

/** Nearest-neighbour tour over points from (x, z): the visiting order (indices into pts). */
export function tour(pts: readonly { x: number; z: number }[], x: number, z: number): number[] {
  const left = pts.map((_, i) => i);
  const out: number[] = [];
  let cx = x;
  let cz = z;
  while (left.length) {
    let bi = 0;
    let bd = Infinity;
    left.forEach((j, k) => {
      const d = Math.hypot(pts[j].x - cx, pts[j].z - cz);
      if (d < bd - 1e-9) {
        bd = d;
        bi = k;
      }
    });
    const j = left.splice(bi, 1)[0];
    out.push(j);
    cx = pts[j].x;
    cz = pts[j].z;
  }
  return out;
}

export type { Spot };
