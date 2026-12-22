// Stand-in poses for NPC phase N4 (work / talk / sit), the standing turn and the birds' scatter hop,
// built from what the sheets have (an idle frame and a walk cycle per facing): every pose is a
// per-instance transform of the idle frame (squash, stretch, lean, lift, crop), so the crowd stays
// one instanced draw. Pure (plain node; no three.js / DOM): a function of the agent view and the
// simulation clock, unit-tested in tests/crowd-pose.test.ts.
import type { Facing } from '../port/layout.ts';

/** The agent fields a pose reads (a subset of NpcAgentView). */
export interface PoseInput {
  id: string;
  look: number;
  kind: 'person' | 'animal';
  action: string;
  moving: boolean;
  actionPhase?: number;
  talkingTo?: readonly string[];
  reaction?: string | null;
}

export interface Pose {
  /** vertical scale of the figure (1 = as drawn) */
  sy: number;
  /** horizontal scale */
  sx: number;
  /** shear: screen-x offset per unit of height (+ = leaning to screen right) */
  lean: number;
  /** lift above the ground (units) */
  dy: number;
  /** sitting: the fraction of the figure height cut off at the bottom (legs), else 0 */
  crop: number;
  /** sitting: the cut line sits this high above the ground (units) */
  seat: number;
}

const REST: Pose = { sy: 1, sx: 1, lean: 0, dy: 0, crop: 0, seat: 0 };

/** Work: one beat per actionPhase cycle - wind up (stretch, lean back), strike (squash, lean in), recover. */
export const WORK = { stretch: 0.035, squash: 0.1, lean: 0.12, back: 0.04, widen: 0.06, strike: [0.5, 0.62] as const };
/** Talk: speakers take turns of `turn` seconds; the speaker nods twice and leans toward the listener. */
export const TALK = { turn: 1.2, nod: 0.045, lean: 0.06 };
/** Sit: legs cut at the knee, the rest a little shorter (seen from the front, thighs foreshortened). */
export const SIT = { crop: 0.3, sy: 0.82, seat: 0.2 };
/** Scatter: a bird's hop while it runs off (height, hops per second). */
export const HOP = { height: 0.14, rate: 6 };

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** screen-x sign of a screen facing: left -1, right +1, down / up 0 */
const sideOf = (f: Facing) => (f === 'left' ? -1 : f === 'right' ? 1 : 0);

/** The figure's working arm side when it faces the camera or away (a stable per-agent choice). */
const armSide = (look: number) => ((look >>> 3) & 1 ? 1 : -1);

/**
 * The pose of an agent at simTime, `face` being its facing on screen. A pure function of the
 * agent view and the clock (the image of a scene at a simTime is repeatable).
 */
export function poseOf(a: PoseInput, face: Facing, simTime: number): Pose {
  if (a.action === 'work' && !a.moving) {
    const ph = ((a.actionPhase ?? 0) % 1 + 1) % 1;
    const [s0, s1] = WORK.strike;
    // wind-up 0..s0, strike s0..s1 (fast), recover s1..1
    const wind = ph < s0 ? smooth(ph / s0) : ph < s1 ? 1 - smooth((ph - s0) / (s1 - s0)) : 0;
    const hit = ph < s0 ? 0 : ph < s1 ? smooth((ph - s0) / (s1 - s0)) : 1 - smooth((ph - s1) / (1 - s1));
    const side = sideOf(face) || armSide(a.look);
    const facingSide = sideOf(face) !== 0;
    return {
      ...REST,
      sy: 1 + WORK.stretch * wind - WORK.squash * hit,
      sx: 1 + (facingSide ? 0 : WORK.widen * hit),
      lean: side * (WORK.lean * hit - WORK.back * wind) * (facingSide ? 1 : 0.5),
    };
  }
  if (a.action === 'talk' && !a.moving) {
    const group = [a.id, ...(a.talkingTo ?? [])];
    if (group.length < 2) return REST; // waiting for company: stands still
    group.sort();
    const n = group.length;
    const k = Math.floor(simTime / TALK.turn);
    // the speaker of this turn: a stable rotation through the sorted group (all partners agree)
    if (group[((k % n) + n) % n] !== a.id) return REST;
    const g = simTime / TALK.turn - k; // 0..1 through the turn; the gesture is 0 at both ends
    const env = Math.sin(Math.PI * g);
    const nod = Math.max(0, Math.sin(4 * Math.PI * g)) * env;
    return { ...REST, sy: 1 - TALK.nod * nod, lean: sideOf(face) * TALK.lean * env };
  }
  if (a.action === 'sit' && !a.moving) return { ...REST, sy: SIT.sy, crop: SIT.crop, seat: SIT.seat };
  if (a.reaction === 'scatter' && a.moving && a.kind === 'animal') {
    const off = (a.look >>> 0) / 4294967296;
    return { ...REST, dy: HOP.height * Math.abs(Math.sin(Math.PI * (simTime * HOP.rate + off))) };
  }
  return REST;
}

/** seconds a standing figure spends on the in-between facing of a turn */
export const TURN_TIME = 0.16;
/** a gap in the clock longer than this (a jump, a replay) snaps facings instead of turning */
const TURN_GAP = 0.3;

const OPPOSITE: Record<Facing, Facing> = { down: 'up', up: 'down', left: 'right', right: 'left' };

/**
 * Standing turns without a pop: a standing figure whose facing flips to the opposite one shows a
 * side facing for TURN_TIME first; a quarter turn shows a short narrowing (sx) instead. Walkers
 * and clock jumps (setSimTime replays, screenshots) snap, so an image at a simTime stays a pure
 * function of the simulation state. World facings in, a world facing out (the caller maps it to
 * the screen).
 */
export class TurnMemory {
  private m = new Map<string, { face: Facing; from: Facing; at: number; seen: number }>();

  reset(): void {
    this.m.clear();
  }

  /** The facing to draw for agent `id` now and a horizontal squash (1 = none). */
  facing(id: string, look: number, facing: Facing, standing: boolean, simTime: number): { face: Facing; sx: number } {
    let e = this.m.get(id);
    if (!e || simTime < e.seen || simTime - e.seen > TURN_GAP) {
      e = { face: facing, from: facing, at: -Infinity, seen: simTime };
      this.m.set(id, e);
    }
    if (facing !== e.face) {
      if (standing) {
        e.from = e.face;
        e.at = simTime;
      } else e.at = -Infinity;
      e.face = facing;
    }
    e.seen = simTime;
    const t = simTime - e.at;
    if (!(t >= 0 && t < TURN_TIME)) return { face: facing, sx: 1 };
    if (OPPOSITE[e.from] === facing) {
      // a half turn: through a side facing (which side: stable per agent)
      const sides: [Facing, Facing] = facing === 'up' || facing === 'down' ? ['left', 'right'] : ['down', 'up'];
      return { face: sides[(look >>> 5) & 1], sx: 1 };
    }
    // a quarter turn: narrow for a moment as the body rotates
    return { face: facing, sx: 0.82 + 0.18 * smooth(t / TURN_TIME) };
  }

  /** forget agents not drawn any more (called with the ids drawn this frame) */
  prune(keep: ReadonlySet<string>): void {
    for (const k of this.m.keys()) if (!keep.has(k)) this.m.delete(k);
  }
}
