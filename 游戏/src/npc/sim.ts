// NPC simulation core (docs/6-design/npc-designer.md §3.3, phase N1). Turns a validated v3 PortLayout
// + a period + a seed into moving agents. Pure and deterministic: no three.js, no DOM, no Math.random,
// no wall-clock time. Time only advances through step(dt); every random choice comes from 32-bit
// states stored in the simulation state, so snapshot() / restore() reproduce a crowd exactly.
// The interface is documented in src/npc/README.md.
import type { CarryItem, Facing, Npc, NpcArchetype, NpcPalette, Period, PortLayout, RoutineStep, RoutineVerb } from '../port/layout.ts';
import { DEFAULT_NPC_ARCHETYPE } from '../port/layout.ts';
import { NPC_PALETTES, PERIODS } from '../port/styles.ts';
import { stepMove, type Body } from '../port/walk.ts';
import { archetypeSim, defaultSpawnerRoutine } from './archetypes.ts';
import { NAV_RADIUS, descend, distanceField, findPath, navGraph, waypoints, type NavGraph } from './nav.ts';
import { hashSeed, pick, rand, randInt, randRange, type RngState } from './rng.ts';
import { lanternStands, lanternsInZone, resolveSpots, spotsFor, talkSlots, tour, type ResolvedSpot, type Slot } from './spots.ts';
import { exitCells, standable, targetCells, zoneCells, zonePatrol } from './targets.ts';
import {
  DIRECTIVE_TUNING,
  createNpcDirective,
  directiveExpired,
  directiveIntent,
  facingToward,
  isDirectiveKind,
  nearestBuildingId,
  type ActiveNpcDirective,
} from './aiDirective.ts';
import type { AiNpcDirective, AiNpcDirectiveKind } from '../ai/types.ts';

/** Fixed simulation tick (s). step(dt) runs whole ticks and interpolates the views in between. */
export const SIM_TICK = 0.05;
/** Fade in/out time at doors and map exits (s). */
export const FADE_TIME = 0.6;
/** Agents farther than this from the hero are simulated coarsely (LOD 'far'). */
export const LOD_RADIUS = 16;
/** Seconds without progress at which each stuck recovery stage starts. */
export const STUCK_STAGES = { sidestep: 1, replan: 2, recentre: 2.5, ghost: 3, teleport: 6 } as const;
/** lift / put-down time of a carry trip (s) */
export const ACTION_TIME = 1.4;
/** walking agents keep this distance from each other (soft) */
const SEP_RADIUS = 0.8;
/** walking agents steer around the hero inside this radius */
const HERO_AVOID = 1.6;
/** standing agents step aside when the hero or a walker comes this close */
const YIELD_RADIUS = 0.9;
/** "forever" for waits / best distances (JSON-safe, unlike Infinity) */
const FOREVER = 1e9;
const MAX_TICKS_PER_STEP = 400;
/** arrivals after a period change are spread over this many seconds */
export const ARRIVAL_SPREAD = 8;

export type AgentAction = 'stand' | 'walk' | 'lift' | 'putdown' | 'work' | 'talk' | 'sit';
/** A short reaction to the hero (REACTIONS): head turned, scattering animal, following dog. */
export type AgentReaction = 'look' | 'scatter' | 'follow';

/** One beat of the `work` action (s): `actionPhase` runs 0..1 over it (hammer, scoop, haggle …). */
export const WORK_BEAT = 1.2;
/** One gesture cycle of the `talk` action (s). */
export const TALK_BEAT = 2.4;
/** Talk groups (verb talk): hold, part, cool down; a lone talker gives up after `lonely` s (zone form). */
export const TALK = { hold: [6, 15] as [number, number], cooldown: [10, 25] as [number, number], lonely: 20, joinRadius: 8, maxGroup: 3 } as const;
/** How long a crowd member sits (sit {zone} without pause) before getting up for a stroll. */
export const SIT_PAUSE: [number, number] = [20, 60];
/** How long the lamplighter works at one lantern (s). */
export const LIGHT_TIME = 1.2;
/**
 * Reactions to the hero (phase N4), all ranges in world units and times in seconds. They run only
 * when step() is given a hero and the simulation was created with reactions on (the default);
 * every roll comes from the agent's own seeded state, so they are a pure function of the hero path.
 */
export const REACTIONS = {
  /** a standing person, or one walking slower than maxSpeed, turns its head to the hero as he passes */
  look: { radius: 2.2, chance: 0.75, hold: 1.2, maxSpeed: 1.3 },
  /** these animals run / hop a short way off when he comes close */
  scatter: { archetypes: ['pigeon', 'gull'] as readonly string[], radius: 2.0, distance: [2.5, 4] as [number, number], speed: 2.6, cooldown: 1.5 },
  /** these animals may trot after him for a few seconds, keeping a little distance */
  follow: { archetypes: ['dog'] as readonly string[], radius: 2.5, chance: 0.45, time: [3, 6] as [number, number], keep: 1.3, giveUp: 7, cooldown: 12 },
  /** a walker meeting the hero standing on its line goes round him (look-ahead, lateral reach) */
  avoid: { ahead: 2.2, lateral: 0.8 },
} as const;
export type AgentVerb = RoutineVerb | 'leave';
export type AgentLod = 'near' | 'far' | 'hidden';
type Mode = 'hidden' | 'active' | 'leaving' | 'inside';
type OnArrive = 'stand' | 'enter' | 'exit';

/** What the renderer reads per agent (positions interpolated between ticks). */
export interface NpcAgentView {
  readonly id: string;
  readonly source: 'npc' | 'population';
  /** spawner id for population members */
  readonly spawner: string | null;
  readonly archetype: NpcArchetype;
  readonly kind: 'person' | 'animal';
  readonly palette: NpcPalette;
  /** stable 32-bit variation seed for looks (accessories, tint jitter) */
  readonly look: number;
  x: number;
  y: number;
  z: number;
  facing: Facing;
  moving: boolean;
  /** current speed (units/s) — for walk-cycle rate when the sheet has no stride */
  speed: number;
  action: AgentAction;
  carrying: CarryItem | null;
  verb: AgentVerb | null;
  /** false = not on the scene (absent, inside a building, beyond an exit): draw nothing */
  present: boolean;
  /** 0..1 opacity: < 1 while passing through a door or a map exit */
  fade: number;
  /** level-of-detail hint: 'near' = within LOD_RADIUS of the hero (full simulation; draw with shadows) */
  lod: AgentLod;
  // phase N4 fields: always set by the simulation (optional only so hand-made views elsewhere stay valid)
  /** 0..1 through the current work beat (WORK_BEAT) or talk gesture (TALK_BEAT); 0 otherwise */
  actionPhase?: number;
  /** where the head points when it differs from the body (a walker glancing at the hero); `facing` already turns for standing agents */
  lookAt?: Facing | null;
  /** ids of the agents it is talking with (action 'talk' in a formed group), else empty */
  talkingTo?: readonly string[];
  /** id of the spot it is working / sitting / talking at, else null */
  spot?: string | null;
  /** a reaction to the hero in progress, else null */
  reaction?: AgentReaction | null;
  /** AI directive driving this agent (M-E2), present only while one is active */
  aiDirectiveKind?: AiNpcDirectiveKind;
  /** directive speech bubble (wave), already length-limited */
  speechBubble?: string;
}

/** A lantern prop the simulation manages (a lamplighter's lightLanterns zone covers it). */
export interface LanternView {
  /** index in layout.props, and its id if it has one */
  prop: number;
  id: string | null;
  x: number;
  z: number;
  lit: boolean;
}

export interface HeroInput {
  x: number;
  z: number;
}

export interface SimOptions {
  seed?: number;
  period?: Period;
  /** LOD radius around the hero (default LOD_RADIUS); without a hero every agent is 'near' */
  lodRadius?: number;
  /** reactions to the hero (REACTIONS; default true). false = the N1 hero behaviour only (give way, steer round) */
  reactions?: boolean;
}

export interface SimEvent {
  t: number;
  agent: string;
  type: 'teleport' | 'no-path' | 'lantern';
  x: number;
  z: number;
  /** lantern: the prop index and its new state */
  prop?: number;
  lit?: boolean;
  /** teleport: whether the agent was within the LOD radius of the hero (i.e. possibly on screen) */
  near?: boolean;
}

/** Per-agent diagnostics for acceptance checks. */
export interface AgentDiag {
  id: string;
  mode: Mode;
  /** seconds since the agent last made progress along its path (0 when not walking) */
  stalled: number;
  /** door cell the agent is passing through (entering / emerging), -1 if none */
  passDoor: number;
  walked: number;
  teleports: number;
}

/** Mutable agent state: plain JSON data (snapshot-able). */
interface Agent extends RngState {
  id: string;
  source: 'npc' | 'population';
  spawner: string | null;
  slot: number;
  archetype: NpcArchetype;
  palette: NpcPalette;
  look: number;
  speed: number;
  home: number;
  homeFacing: Facing;
  x: number;
  z: number;
  y: number;
  px: number;
  pz: number;
  py: number;
  facing: Facing;
  moving: boolean;
  vel: number;
  mode: Mode;
  fade: number;
  fadeDir: number;
  verb: AgentVerb | null;
  /** index into the agent's routine (-1 = no step: stand at home) */
  stepIdx: number;
  phase: number;
  loop: number;
  wait: number;
  action: AgentAction;
  carrying: CarryItem | null;
  wp: number[];
  wpI: number;
  goal: number;
  onArrive: OnArrive;
  postX: number;
  postZ: number;
  best: number;
  lastProgress: number;
  stage: number;
  ghostUntil: number;
  sideUntil: number;
  sideX: number;
  sideZ: number;
  walked: number;
  teleports: number;
  lod: AgentLod;
  insideCell: number;
  /** hidden agent due to appear at this time (-1 = not arriving) */
  arriveAt: number;
  passDoor: number;
  // ---- phase N4 (all zero / null / -1 for N1 behaviour)
  /** spot it holds (work / sit / talk at a spot) */
  spot: string | null;
  /** talk group: its centre cell (-1 = none), my slot index, the shared end of the conversation (0 = not started) */
  group: number;
  gslot: number;
  holdUntil: number;
  /** no new conversation before this time */
  cool: number;
  /** may be picked up by a partner while standing (talk {zone}) */
  seek: boolean;
  /** when its current work / talk action started (actionPhase) */
  beat0: number;
  /** lamplighter round: lantern prop indices to visit, and the next one */
  round: number[];
  roundI: number;
  /** reactions to the hero */
  lookF: Facing | null;
  lookUntil: number;
  heroNear: boolean;
  react: AgentReaction | null;
  reactUntil: number;
  reactCool: number;
}

export interface SimSnapshot {
  v: 1;
  key: string;
  time: number;
  acc: number;
  period: Period;
  seed: number;
  agents: Agent[];
  /** managed lantern states (-1 auto, 0 dark, 1 lit) per prop index; absent in N1 snapshots */
  lamps?: number[];
  /** active AI directives (M-E2); absent when none */
  directives?: ActiveNpcDirective[];
}

const PERIOD_IDS = PERIODS.map((p) => p.id) as Period[];
const NO_IDS: readonly string[] = [];

const facingOf = (mx: number, mz: number, prev: Facing): Facing => {
  const ax = Math.abs(mx);
  const az = Math.abs(mz);
  if (ax > az * 1.15) return mx > 0 ? 'right' : 'left';
  if (az > ax * 1.15) return mz > 0 ? 'down' : 'up';
  return prev;
};

export class NpcSim {
  readonly layout: PortLayout;
  readonly nav: NavGraph;
  readonly seed: number;
  private agentsS: Agent[] = [];
  private routines: (readonly RoutineStep[] | null)[] = [];
  private viewsS: NpcAgentView[] = [];
  private timeS = 0;
  private acc = 0;
  private periodS: Period;
  private hero: HeroInput | null = null;
  private readonly lodRadius: number;
  private readonly exitField: Float32Array;
  private readonly hasExits: boolean;
  private readonly cellCache = new Map<string, number[]>();
  private readonly key: string;
  /** cells where a routine-less NPC stands all day: paths avoid them when they can */
  private readonly fixedCost = new Map<number, number>();
  private readonly costFn = (i: number): number => this.fixedCost.get(i) ?? 0;
  // spatial hash (rebuilt every tick): head per cell, next per agent
  private readonly head: Int32Array;
  private next: Int32Array = new Int32Array(0);
  /** teleports and unreachable goals since the last drainEvents() */
  private eventsS: SimEvent[] = [];
  // ---- phase N4
  private readonly reactionsOn: boolean;
  /** the layout's spots, resolved; by id; their cells (never chosen as a plain standing place) */
  readonly spots: readonly ResolvedSpot[];
  private readonly spotById: ReadonlyMap<string, ResolvedSpot>;
  private readonly spotCellSet: ReadonlySet<number>;
  /** lantern state per prop index: -1 not managed (follows the lantern level), 0 dark, 1 lit */
  private lamps: number[];
  /** spots named by an `at` step of someone present this period: crowd members (zone form) leave them alone */
  private reserved = new Set<string>();
  private anyTalk = false;

  /** active AI directives (M-E2) — sim state, kept off the Agent record so snapshots stay identical */
  private directives: ActiveNpcDirective[] = [];
  /** views start carrying the optional directive keys only once a directive was ever accepted */
  private directiveViews = false;

  private constructor(L: PortLayout, opts: SimOptions) {
    this.layout = L;
    this.nav = navGraph(L);
    this.seed = (opts.seed ?? 1) >>> 0;
    this.periodS = opts.period ?? 'day';
    this.lodRadius = opts.lodRadius ?? LOD_RADIUS;
    const exits = exitCells(L, this.nav);
    this.hasExits = exits.length > 0;
    this.exitField = distanceField(this.nav, exits);
    this.head = new Int32Array(L.width * L.depth).fill(-1);
    this.key = `${L.name}|${L.width}x${L.depth}|${L.npcs.length}|${L.population.map((p) => p.id).join(',')}`;
    this.reactionsOn = opts.reactions !== false;
    this.spots = resolveSpots(L, this.nav);
    this.spotById = new Map(this.spots.map((q) => [q.id, q]));
    this.spotCellSet = new Set(this.spots.map((q) => q.cell));
    this.lamps = L.props.map(() => -1);
  }

  /** A simulation of `layout` (validated, format 3) at `period` (default 'day'): present agents start at their homes. */
  static create(layout: PortLayout, opts: SimOptions = {}): NpcSim {
    const s = new NpcSim(layout, opts);
    s.populate();
    s.setPeriod(s.periodS, { instant: true });
    s.refreshViews(0);
    return s;
  }

  get time(): number {
    return this.timeS;
  }
  get period(): Period {
    return this.periodS;
  }
  /** Read-only views (updated by step / setPeriod / restore; the same objects every call). */
  get agents(): readonly NpcAgentView[] {
    return this.viewsS;
  }

  // ---------------------------------------------------------------- population

  private populate(): void {
    const L = this.layout;
    const nav = this.nav;
    const W = L.width;
    const base = (id: string, source: 'npc' | 'population', spawner: string | null, slot: number, archetype: NpcArchetype, palette: NpcPalette, home: number, facing: Facing): Agent => {
      const h = hashSeed(this.seed, id);
      const sim = archetypeSim(archetype);
      const a: Agent = {
        id, source, spawner, slot, archetype, palette, look: hashSeed(h, 'look'), rng: h,
        speed: 0, home, homeFacing: facing,
        x: (home % W) + 0.5, z: (home - (home % W)) / W + 0.5, y: 0, px: 0, pz: 0, py: 0,
        facing, moving: false, vel: 0, mode: 'hidden', fade: 0, fadeDir: 0, verb: null, stepIdx: -1, phase: 0, loop: 0, wait: 0,
        action: 'stand', carrying: null, wp: [], wpI: 0, goal: -1, onArrive: 'stand', postX: 0, postZ: 0,
        best: FOREVER, lastProgress: 0, stage: 0, ghostUntil: 0, sideUntil: 0, sideX: 0, sideZ: 0,
        walked: 0, teleports: 0, lod: 'hidden', insideCell: -1, passDoor: -1, arriveAt: -1,
        spot: null, group: -1, gslot: -1, holdUntil: 0, cool: 0, seek: false, beat0: 0, round: [], roundI: 0,
        lookF: null, lookUntil: 0, heroNear: false, react: null, reactUntil: 0, reactCool: 0,
      };
      a.speed = sim.speed * randRange(a, 0.9, 1.1);
      a.y = this.heightAt(a.x, a.z);
      a.px = a.x;
      a.pz = a.z;
      a.py = a.y;
      a.postX = a.x;
      a.postZ = a.z;
      return a;
    };
    L.npcs.forEach((n: Npc) => {
      const home = Math.floor(n.z) * W + Math.floor(n.x);
      this.agentsS.push(base(n.id, 'npc', null, 0, n.archetype ?? DEFAULT_NPC_ARCHETYPE, n.palette, home, n.facing));
      this.routines.push(n.routine ?? null);
      if (!n.routine) this.fixedCost.set(home, 4);
    });
    for (const sp of L.population) {
      const cells = zoneCells(L, nav, sp.zone);
      const rs: RngState = { rng: hashSeed(this.seed, 'spawner', sp.id, sp.seed) };
      // deterministic shuffle of the zone's cells: slot k lives at cells[k % n]
      const order = cells.slice();
      for (let i = order.length - 1; i > 0; i--) {
        const j = randInt(rs, i + 1);
        [order[i], order[j]] = [order[j], order[i]];
      }
      const n = Math.max(0, ...PERIOD_IDS.map((p) => sp.count[p]));
      const kinds = Array.isArray(sp.archetype) ? sp.archetype : [sp.archetype];
      for (let k = 0; k < n; k++) {
        const archetype = kinds[randInt(rs, kinds.length)];
        const palette = NPC_PALETTES[randInt(rs, NPC_PALETTES.length)].id;
        const home = order.length ? order[k % order.length] : nav.spawnCell;
        this.agentsS.push(base(`${sp.id}-${k + 1}`, 'population', sp.id, k, archetype, palette, home, 'down'));
        this.routines.push(sp.routineOverride ?? defaultSpawnerRoutine(archetype, sp.zone));
      }
    }
    this.next = new Int32Array(this.agentsS.length);
    this.viewsS = this.agentsS.map((a) => ({
      id: a.id, source: a.source, spawner: a.spawner, archetype: a.archetype, kind: archetypeSim(a.archetype).kind, palette: a.palette, look: a.look,
      x: a.x, y: a.y, z: a.z, facing: a.facing, moving: false, speed: 0, action: 'stand', carrying: null, verb: null, present: false, fade: 0, lod: 'hidden',
      actionPhase: 0, lookAt: null, talkingTo: [], spot: null, reaction: null,
    }));
    // lanterns a lamplighter tends (any lightLanterns step of anyone): managed from now on
    for (const r of this.routines) for (const st of r ?? []) if (st.do === 'lightLanterns' && st.zone) for (const i of lanternsInZone(L, st.zone)) this.lamps[i] = 0;
    this.anyTalk = this.routines.some((r) => r?.some((st) => st.do === 'talk'));
  }

  private stepIndexFor(k: number, p: Period): number {
    const r = this.routines[k];
    if (!r) return -1;
    const i = r.findIndex((s) => s.when === p);
    return i >= 0 ? i : r.findIndex((s) => s.when === '*');
  }

  private stepOf(k: number): RoutineStep | null {
    const a = this.agentsS[k];
    return a.stepIdx >= 0 ? (this.routines[k]?.[a.stepIdx] ?? null) : null;
  }

  /** Should agent k be on the scene in period p? */
  presentIn(k: number, p: Period): boolean {
    const a = this.agentsS[k];
    if (a.source === 'population') {
      const sp = this.layout.population.find((q) => q.id === a.spawner);
      if (!sp || a.slot >= sp.count[p]) return false;
    }
    const i = this.stepIndexFor(k, p);
    return i < 0 || this.routines[k]?.[i]?.do !== 'absent';
  }

  // ---------------------------------------------------------------- period changes

  /**
   * Switch to a period. Agents that stay change task and walk to it; agents that leave walk to the
   * nearest exit (a door, or a border cell on a land edge) and fade out there; agents that arrive
   * fade in at the exit nearest their home (or the door they entered) and walk in.
   * `instant`: place everyone directly (scene start / screenshots).
   */
  setPeriod(p: Period, opts: { instant?: boolean } = {}): void {
    this.periodS = p;
    // managed lanterns: lit through the night, dark by day; the lamplighter's dusk / dawn rounds switch them one by one
    this.lamps.forEach((v, i) => {
      if (v < 0) return;
      const next = opts.instant ? (p === 'night' || p === 'dawn' ? 1 : 0) : p === 'night' ? 1 : p === 'day' ? 0 : v;
      if (next !== v) this.setLamp(i, next === 1, opts.instant ? null : 'period');
    });
    // spots named by an `at` step of someone present now: crowd members keep off them
    this.reserved.clear();
    this.agentsS.forEach((_a, k) => {
      if (!this.presentIn(k, p)) return;
      const st = this.routines[k]?.[this.stepIndexFor(k, p)];
      if (st && (st.do === 'work' || st.do === 'sit' || st.do === 'talk') && st.at?.startsWith('spot:')) this.reserved.add(st.at.slice(5));
    });
    this.agentsS.forEach((a, k) => {
      const present = this.presentIn(k, p);
      const si = this.stepIndexFor(k, p);
      if (opts.instant) {
        a.arriveAt = -1;
        a.insideCell = -1;
        if (present) {
          this.placeAt(a, a.home, true);
          a.mode = 'active';
          a.fade = 1;
          a.fadeDir = 0;
          a.passDoor = -1;
          this.assign(a, si);
        } else this.hide(a, 'hidden');
        return;
      }
      if (present) {
        if (a.mode === 'active' || a.mode === 'leaving') {
          a.mode = 'active';
          a.fadeDir = a.fade < 1 ? 1 : 0;
          this.assign(a, si);
          return;
        }
        // arrive (staggered so a crowd does not appear at once): see appear()
        a.stepIdx = si;
        a.arriveAt = this.timeS + randRange(a, 0, ARRIVAL_SPREAD);
        return;
      }
      a.arriveAt = -1;
      if (a.mode === 'active') this.leave(a);
      // hidden / inside / already leaving: stays out
    });
    this.refreshViews(0);
  }

  /** A due arrival: fade in at the door it entered, else at the exit nearest its home, then walk to its task. */
  private appear(a: Agent): void {
    let cell = a.insideCell >= 0 ? a.insideCell : -1;
    if (cell < 0 && this.hasExits) {
      const path = descend(this.nav, this.exitField, a.home);
      if (path) cell = path[path.length - 1];
    }
    if (cell < 0) cell = a.home;
    const W = this.layout.width;
    const x = (cell % W) + 0.5;
    const z = (cell - (cell % W)) / W + 0.5;
    // someone is standing in the doorway: try again a moment later
    if (this.agentsS.some((b) => b !== a && (b.mode === 'active' || b.mode === 'leaving') && Math.hypot(b.x - x, b.z - z) < 0.7)) {
      a.arriveAt = this.timeS + 0.5;
      return;
    }
    this.placeAt(a, cell, false);
    a.mode = 'active';
    a.fade = 0;
    a.fadeDir = 1;
    a.passDoor = this.nav.door[cell] ? cell : -1;
    a.insideCell = -1;
    a.arriveAt = -1;
    this.assign(a, a.stepIdx);
  }

  private hide(a: Agent, mode: 'hidden' | 'inside'): void {
    this.release(a);
    a.react = null;
    a.lookF = null;
    a.mode = mode;
    a.fade = 0;
    a.fadeDir = 0;
    a.moving = false;
    a.vel = 0;
    a.wp = [];
    a.wpI = 0;
    a.carrying = null;
    a.action = 'stand';
    a.passDoor = -1;
    a.lod = 'hidden';
  }

  private placeAt(a: Agent, cell: number, jitter: boolean): void {
    const W = this.layout.width;
    a.x = (cell % W) + 0.5 + (jitter ? randRange(a, -0.12, 0.12) : 0);
    a.z = (cell - (cell % W)) / W + 0.5 + (jitter ? randRange(a, -0.12, 0.12) : 0);
    a.y = this.heightAt(a.x, a.z);
    a.px = a.x;
    a.pz = a.z;
    a.py = a.y;
    a.postX = a.x;
    a.postZ = a.z;
    a.wp = [];
    a.wpI = 0;
  }

  /** Lets go of its spot and its talk group. */
  private release(a: Agent): void {
    a.spot = null;
    a.group = -1;
    a.gslot = -1;
    a.holdUntil = 0;
    a.seek = false;
  }

  private setLamp(i: number, lit: boolean, by: string | null): void {
    this.lamps[i] = lit ? 1 : 0;
    if (by !== null) {
      const p = this.layout.props[i];
      this.eventsS.push({ t: this.timeS, agent: by, type: 'lantern', x: p.x, z: p.z, prop: i, lit });
    }
  }

  private leave(a: Agent): void {
    this.release(a);
    a.verb = 'leave';
    a.stepIdx = -1;
    a.wait = 0;
    a.action = 'stand';
    a.carrying = null;
    const from = this.cellOf(a);
    const path = this.hasExits ? descend(this.nav, this.exitField, from) : null;
    if (!path) {
      a.mode = 'leaving';
      a.fadeDir = -1;
      return;
    }
    this.setPath(a, path, 'exit');
  }

  /** Start routine step `si` (-1 = stand at home). */
  private assign(a: Agent, si: number): void {
    a.stepIdx = si;
    const k = this.agentsS.indexOf(a);
    const step = this.stepOf(k);
    a.verb = step ? step.do : 'idle';
    a.phase = 0;
    a.wait = 0;
    a.action = 'stand';
    a.carrying = null;
    a.wp = [];
    a.wpI = 0;
    a.goal = -1;
    a.onArrive = 'stand';
    this.release(a);
    a.round = [];
    a.roundI = 0;
    a.react = null;
    a.loop = step?.do === 'patrol' ? randInt(a, Math.max(1, this.patrolCells(step).length)) : 0;
    if (step?.do === 'absent') this.leave(a);
  }

  // ---------------------------------------------------------------- targets

  private cells(target: string, purpose: 'stand' | 'enter' = 'stand'): number[] {
    const key = `${purpose}|${target}`;
    let c = this.cellCache.get(key);
    if (!c) {
      c = targetCells(this.layout, this.nav, target, purpose);
      // plain standing places keep off the spots (they belong to work / sit / talk)
      if (this.spotCellSet.size && purpose === 'stand' && !target.startsWith('spot:')) {
        const off = c.filter((i) => !this.spotCellSet.has(i));
        if (off.length) c = off;
      }
      this.cellCache.set(key, c);
    }
    return c;
  }

  private patrolCells(step: RoutineStep): number[] {
    const key = `patrol|${step.zone ?? ''}|${JSON.stringify(step.path ?? null)}`;
    let c = this.cellCache.get(key);
    if (!c) {
      const W = this.layout.width;
      c = step.path ? step.path.map(([x, z]) => z * W + x).filter((i) => this.nav.reach[i]) : step.zone ? zonePatrol(this.layout, this.nav, step.zone) : [];
      this.cellCache.set(key, c);
    }
    return c;
  }

  // ---------------------------------------------------------------- stepping

  /**
   * Advance by dt seconds (any frame rate: whole SIM_TICKs run, views are interpolated). `hero`: the
   * player's position this frame — walkers steer around him, standing NPCs step aside, and agents
   * beyond the LOD radius are simulated coarsely. Without a hero everything is simulated fully.
   */
  step(dt: number, hero?: HeroInput | null): void {
    this.hero = hero ?? null;
    if (!(dt > 0)) return void this.refreshViews(this.acc / SIM_TICK);
    this.acc += dt;
    let n = 0;
    while (this.acc >= SIM_TICK - 1e-9 && n < MAX_TICKS_PER_STEP) {
      this.acc -= SIM_TICK;
      this.tick();
      n++;
    }
    if (n === MAX_TICKS_PER_STEP) this.acc = 0;
    this.acc = Math.max(0, this.acc);
    this.refreshViews(this.acc / SIM_TICK);
  }

  /** Teleports / unreachable goals since the last call. */
  drainEvents(): SimEvent[] {
    const e = this.eventsS;
    this.eventsS = [];
    return e;
  }

  diagnostics(): AgentDiag[] {
    return this.agentsS.map((a) => ({
      id: a.id,
      mode: a.mode,
      stalled: a.mode === 'active' && a.wp.length && a.wait <= 0 ? this.timeS - a.lastProgress : 0,
      passDoor: a.passDoor,
      walked: a.walked,
      teleports: a.teleports,
    }));
  }

  private heightAt(x: number, z: number): number {
    return this.nav.walk.heightAt(x, z) ?? this.layout.elevation[Math.min(this.layout.depth - 1, Math.max(0, Math.floor(z)))][Math.min(this.layout.width - 1, Math.max(0, Math.floor(x)))];
  }

  private cellOf(a: { x: number; z: number }): number {
    return Math.floor(a.z) * this.layout.width + Math.floor(a.x);
  }

  private tick(): void {
    this.timeS += SIM_TICK;
    const t = this.timeS;
    // AI directives (M-E2): drop expired ones and ones whose agent left the scene
    if (this.directives.length) {
      for (let i = this.directives.length - 1; i >= 0; i--) {
        const d = this.directives[i];
        const k = this.agentsS.findIndex((a) => a.id === d.npcId);
        const a = k >= 0 ? this.agentsS[k] : null;
        if (directiveExpired(d, t) || !a || a.mode !== 'active') {
          this.directives.splice(i, 1);
          this.resumeAgent(a, k);
        }
      }
    }
    // spatial hash of the agents on the scene
    this.head.fill(-1);
    this.agentsS.forEach((a, k) => {
      a.px = a.x;
      a.pz = a.z;
      a.py = a.y;
      if (a.mode !== 'active' && a.mode !== 'leaving') return;
      const c = this.cellOf(a);
      this.next[k] = this.head[c];
      this.head[c] = k;
    });
    const hero = this.hero;
    for (let k = 0; k < this.agentsS.length; k++) {
      const a = this.agentsS[k];
      if (a.mode === 'hidden' || a.mode === 'inside') {
        if (a.arriveAt >= 0 && t >= a.arriveAt) this.appear(a);
      }
      if (a.mode === 'hidden' || a.mode === 'inside') {
        a.lod = 'hidden';
        continue;
      }
      a.lod = !hero || Math.hypot(a.x - hero.x, a.z - hero.z) <= this.lodRadius ? 'near' : 'far';
      // fades
      if (a.fadeDir !== 0) {
        a.fade = Math.min(1, Math.max(0, a.fade + (a.fadeDir * SIM_TICK) / FADE_TIME));
        if (a.fade >= 1 && a.fadeDir > 0) {
          a.fadeDir = 0;
          a.passDoor = -1;
        }
      }
      if (a.mode === 'leaving') {
        a.moving = false;
        a.vel = 0;
        if (a.fade <= 0) this.hide(a, a.onArrive === 'enter' ? 'inside' : 'hidden');
        continue;
      }
      if (this.directives.length) {
        const d = this.directives.find((q) => q.npcId === a.id);
        if (d) {
          this.runDirective(a, k, d, t, hero);
          continue;
        }
      }
      if (hero && this.reactionsOn) {
        this.reactTo(a, t, hero);
        if (a.react === 'follow') {
          this.follow(a, hero);
          continue;
        }
      }
      if (a.wp.length) this.walk(a, k, t);
      else this.stand(a, k);
    }
    if (this.anyTalk) this.updateTalk(t);
  }

  // ---------------------------------------------------------------- reactions to the hero

  private reactTo(a: Agent, t: number, hero: HeroInput): void {
    const R = REACTIONS;
    const d = Math.hypot(a.x - hero.x, a.z - hero.z);
    if (R.scatter.archetypes.includes(a.archetype)) {
      if (d < R.scatter.radius && t >= a.reactCool && a.react !== 'scatter') this.scatter(a, hero, t);
      return;
    }
    if (R.follow.archetypes.includes(a.archetype)) {
      if (a.react === 'follow') {
        if (t >= a.reactUntil || d > R.follow.giveUp) {
          a.react = null;
          a.reactCool = t + R.follow.cooldown;
          a.wp = [];
          a.phase = 0;
          a.wait = 0;
        }
        return;
      }
      if (d < R.follow.radius) {
        if (!a.heroNear) {
          a.heroNear = true;
          if (t >= a.reactCool && rand(a) < R.follow.chance) {
            a.react = 'follow';
            a.reactUntil = t + randRange(a, ...R.follow.time);
            a.wp = [];
          }
        }
      } else if (d > R.follow.radius + 0.5) a.heroNear = false;
      return;
    }
    if (archetypeSim(a.archetype).kind !== 'person') return;
    const can = !a.wp.length || a.speed < R.look.maxSpeed;
    if (d < R.look.radius && can) {
      if (!a.heroNear) {
        a.heroNear = true;
        if (rand(a) < R.look.chance) a.react = 'look';
      }
      if (a.react === 'look') {
        a.lookF = facingOf(hero.x - a.x, hero.z - a.z, a.lookF ?? a.facing);
        a.lookUntil = t + R.look.hold;
      }
    } else if (d > R.look.radius + 0.3) a.heroNear = false;
    if (a.react === 'look' && t >= a.lookUntil) {
      a.react = null;
      a.lookF = null;
    }
  }

  /** A pigeon / gull: off a short way from the hero, quickly (back to its routine on arrival). */
  private scatter(a: Agent, hero: HeroInput, t: number): void {
    const R = REACTIONS.scatter;
    let dx = a.x - hero.x;
    let dz = a.z - hero.z;
    const l = Math.hypot(dx, dz);
    [dx, dz] = l > 1e-6 ? [dx / l, dz / l] : [0, 1];
    const dist = randRange(a, ...R.distance);
    const W = this.layout.width;
    for (const ang of [0, 0.6, -0.6, 1.2, -1.2, 2, -2]) {
      const c = Math.cos(ang);
      const sn = Math.sin(ang);
      const x = Math.floor(a.x + (dx * c - dz * sn) * dist);
      const z = Math.floor(a.z + (dx * sn + dz * c) * dist);
      if (x < 0 || z < 0 || x >= W || z >= this.layout.depth || !standable(this.layout, this.nav, z * W + x)) continue;
      const keepPhase = a.phase;
      if (!this.goToPoint(a, x + 0.5, z + 0.5)) return;
      a.phase = keepPhase;
      a.react = 'scatter';
      a.reactCool = t + R.cooldown;
      return;
    }
  }

  /** A dog trotting after the hero, keeping a little distance. */
  private follow(a: Agent, hero: HeroInput): void {
    const R = REACTIONS.follow;
    const dx = hero.x - a.x;
    const dz = hero.z - a.z;
    const d = Math.hypot(dx, dz);
    a.action = 'stand';
    if (d <= R.keep) {
      a.moving = false;
      a.vel = 0;
      a.facing = facingOf(dx, dz, a.facing);
      return;
    }
    const s = Math.min(d - R.keep, a.speed * SIM_TICK);
    const p = stepMove({ x: a.x, y: a.y, z: a.z, radius: NAV_RADIUS }, (dx / d) * s, (dz / d) * s, this.nav.walk, this.heroBody());
    this.moveTo(a, p.x, p.z, p.y);
    a.postX = a.x;
    a.postZ = a.z;
  }

  // ---------------------------------------------------------------- AI directives (M-E2)

  /**
   * Hand an agent to an AI directive for up to maxDirectiveDurationSec. false when the kind is
   * invalid, no agent has that id, the agent is not on the scene, or a guide target cannot be
   * resolved to a reachable door forecourt.
   */
  setAgentDirective(directive: AiNpcDirective): boolean {
    if (!isDirectiveKind(directive.kind)) return false;
    const k = this.agentsS.findIndex((a) => a.id === directive.npcId);
    if (k < 0) return false;
    const a = this.agentsS[k];
    if (a.mode !== 'active') return false;
    let targetBuildingId: string | null = null;
    if (directive.kind === 'guide-to-building') {
      const byId = directive.targetBuildingId ? this.layout.buildings.find((b) => b.id === directive.targetBuildingId) : undefined;
      const byKind = byId ? undefined : directive.targetBuildingKind ? nearestBuildingId(this.layout.buildings, directive.targetBuildingKind, { x: a.x, z: a.z }) : null;
      targetBuildingId = byId?.id ?? byKind ?? null;
      if (!targetBuildingId) return false;
      if (!this.cells(`door:${targetBuildingId}`).length) return false;
    }
    const d = createNpcDirective(directive, this.timeS, targetBuildingId);
    if (!d) return false;
    const i = this.directives.findIndex((q) => q.npcId === a.id);
    if (i >= 0) this.directives.splice(i, 1);
    this.directives.push(d);
    // take the agent over: the same reset assign() performs, keeping stepIdx / verb
    this.release(a);
    a.wp = [];
    a.wpI = 0;
    a.goal = -1;
    a.onArrive = 'stand';
    a.action = 'stand';
    a.wait = 0;
    a.phase = 0;
    a.round = [];
    a.roundI = 0;
    a.react = null;
    a.lookF = null;
    a.carrying = null;
    a.moving = false;
    a.vel = 0;
    this.directiveViews = true;
    return true;
  }

  /** End a directive early: the agent goes straight back to its routine step. No-op for unknown ids. */
  clearAgentDirective(npcId: string): void {
    const i = this.directives.findIndex((q) => q.npcId === npcId);
    if (i < 0) return;
    this.directives.splice(i, 1);
    const k = this.agentsS.findIndex((a) => a.id === npcId);
    this.resumeAgent(k >= 0 ? this.agentsS[k] : null, k);
  }

  getActiveDirectives(): readonly ActiveNpcDirective[] {
    return this.directives.map((d) => ({ ...d }));
  }

  /** Directive over (expired / cleared / agent gone): drop it and put the agent back on its routine. */
  private resumeAgent(a: Agent | null, k: number): void {
    if (!a || a.mode !== 'active') return;
    a.react = null;
    a.lookF = null;
    if (k >= 0 && this.presentIn(k, this.periodS)) this.assign(a, this.stepIndexFor(k, this.periodS));
    else this.leave(a);
  }

  /** Nearest walkable neighbour cell (fixed deterministic scan order), else -1. */
  private standableNear(cell: number): number {
    const W = this.layout.width;
    const D = this.layout.depth;
    const x = cell % W;
    const z = (cell - x) / W;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= W || nz >= D) continue;
      const i = nz * W + nx;
      if (this.nav.node[i]) return i;
    }
    return -1;
  }

  /** One directive tick: face / approach / follow / guide / wave per the intent state machine. */
  private runDirective(a: Agent, k: number, d: ActiveNpcDirective, t: number, hero: HeroInput | null): void {
    const T = DIRECTIVE_TUNING;
    if (hero) {
      d.heroX = hero.x;
      d.heroZ = hero.z;
    }
    const dist = d.heroX === null || d.heroZ === null ? null : Math.hypot(a.x - d.heroX, a.z - d.heroZ);
    const intent = directiveIntent(d, dist);
    switch (intent.type) {
      case 'hold': {
        a.wp = [];
        a.moving = false;
        a.vel = 0;
        if (d.heroX !== null) {
          a.facing = facingToward(d.heroX - a.x, (d.heroZ ?? a.z) - a.z, a.facing);
          a.react = 'look';
        }
        const talking = d.kind === 'wave' || (d.kind === 'guide-to-building' && d.arrived);
        const action = talking ? 'talk' : 'stand';
        if (a.action !== action) a.beat0 = t;
        a.action = action;
        if (d.kind === 'approach') d.arrived = true;
        if (d.kind === 'follow') d.holding = true;
        return;
      }
      case 'walk-to-hero': {
        if (d.kind === 'follow') d.holding = false;
        const hx = d.heroX ?? a.x;
        const hz = d.heroZ ?? a.z;
        const moved = d.goalX === null || Math.hypot(hx - d.goalX, hz - (d.goalZ ?? hz)) >= T.replanMoveM;
        if (!a.wp.length || (t >= d.replanAt && moved)) {
          let goal = Math.floor(hz) * this.layout.width + Math.floor(hx);
          if (!this.nav.node[goal]) goal = this.standableNear(goal);
          const path = goal >= 0 ? findPath(this.nav, this.cellOf(a), goal, this.costFn) : null;
          if (!path) {
            // unreachable for now: hold this tick, face the hero, retry at the next replan time
            d.replanAt = t + T.replanSec;
            a.wp = [];
            a.moving = false;
            a.vel = 0;
            a.facing = facingToward(hx - a.x, hz - a.z, a.facing);
            a.react = 'look';
            return;
          }
          this.setPath(a, path, 'stand');
          d.goalX = hx;
          d.goalZ = hz;
          d.replanAt = t + T.replanSec;
        }
        this.walk(a, k, t);
        return;
      }
      case 'walk-to-building': {
        const cells = d.targetBuildingId ? this.cells(`door:${d.targetBuildingId}`) : [];
        if (!cells.length) {
          d.arrived = true;
          return;
        }
        if (cells.includes(this.cellOf(a))) {
          d.arrived = true;
          a.wp = [];
          a.moving = false;
          a.vel = 0;
          return;
        }
        if (!a.wp.length) {
          const me = this.cellOf(a);
          let best = cells[0];
          let bestD = Infinity;
          for (const c of cells) {
            const dd = Math.hypot((c % this.layout.width) + 0.5 - a.x, (c - (c % this.layout.width)) / this.layout.width + 0.5 - a.z);
            if (dd < bestD - 1e-9 || (Math.abs(dd - bestD) <= 1e-9 && c < best)) {
              best = c;
              bestD = dd;
            }
          }
          const path = findPath(this.nav, me, best, this.costFn);
          if (!path) {
            d.arrived = true;
            a.moving = false;
            a.vel = 0;
            return;
          }
          this.setPath(a, path, 'stand');
          d.goalX = (best % this.layout.width) + 0.5;
          d.goalZ = (best - (best % this.layout.width)) / this.layout.width + 0.5;
          d.replanAt = t + T.replanSec;
        }
        // glance back at the hero while leading the way
        if (dist !== null && dist <= T.glanceRadiusM && d.heroX !== null) {
          a.lookF = facingToward(d.heroX - a.x, (d.heroZ ?? a.z) - a.z, a.lookF ?? a.facing);
          a.react = 'look';
        } else {
          a.lookF = null;
        }
        this.walk(a, k, t);
        if (!a.wp.length) d.arrived = true;
        return;
      }
    }
  }

  // ---------------------------------------------------------------- talk groups

  private updateTalk(t: number): void {
    const groups = new Map<number, Agent[]>();
    for (const a of this.agentsS) if (a.group >= 0 && a.mode === 'active') (groups.get(a.group) ?? groups.set(a.group, []).get(a.group)!).push(a);
    for (const ms of groups.values()) {
      const talking = ms.filter((m) => m.phase === 3 && !m.wp.length);
      if (talking.length >= 2) {
        const hold = talking.find((m) => m.holdUntil > 0)?.holdUntil ?? 0;
        if (!hold) {
          const st = this.stepOf(this.agentsS.indexOf(talking[0]));
          const h = t + randRange(talking[0], ...(st?.pause ?? TALK.hold));
          for (const m of ms) m.holdUntil = h;
        } else if (t >= hold) for (const m of ms) this.part(m, t);
      } else if (ms.length === 1 && talking.length === 1 && t - talking[0].beat0 > TALK.lonely) this.part(talking[0], t);
    }
    // pair open talkers every half second
    if (Math.round(t / SIM_TICK) % 10 !== 0) return;
    const W = this.layout.width;
    const seekers = this.agentsS.filter((a) => a.mode === 'active' && a.seek && a.group < 0 && a.react === null && a.lod === 'near');
    if (!seekers.length) return;
    const matched = new Set<Agent>();
    const centres = new Set(groups.keys());
    const zoneOf = (a: Agent) => this.stepOf(this.agentsS.indexOf(a))?.zone ?? '';
    for (const a of seekers) {
      if (matched.has(a)) continue;
      const zone = zoneOf(a);
      // 1. a waiting group at a talk spot of my zone, or 2. a fresh zone group with room
      let joined = false;
      const open: [number, Agent[], ResolvedSpot | undefined][] = [];
      for (const sp of spotsFor(this.layout, this.spots, 'talk', zone, W)) open.push([sp.cell, groups.get(sp.cell) ?? [], sp]);
      for (const [c, ms] of groups) if (!this.spotCellSet.has(c) && ms.length === 2 && (ms[0].holdUntil === 0 || ms[0].holdUntil - t > 3)) open.push([c, ms, undefined]);
      for (const [c, ms, sp] of open) {
        if (!ms.length || ms.length >= TALK.maxGroup || Math.hypot((c % W) + 0.5 - a.x, (c - (c % W)) / W + 0.5 - a.z) > TALK.joinRadius) continue;
        const slots = talkSlots(this.layout, this.nav, c);
        const k = slots.findIndex((_q, i) => !ms.some((m) => m.gslot === i));
        if (k < 0) continue;
        if (sp) a.spot = sp.id;
        this.joinGroup(a, c, k, slots[k]);
        ms.push(a);
        matched.add(a);
        joined = true;
        break;
      }
      if (joined) continue;
      // 3. the nearest other open talker of my zone
      let b: Agent | undefined;
      let bd: number = TALK.joinRadius;
      for (const o of seekers) {
        if (o === a || matched.has(o) || zoneOf(o) !== zone) continue;
        const d = Math.hypot(o.x - a.x, o.z - a.z);
        if (d < bd) {
          bd = d;
          b = o;
        }
      }
      if (!b) continue;
      const mid = Math.floor((a.z + b.z) / 2) * W + Math.floor((a.x + b.x) / 2);
      const near = [this.cellOf(a), mid, this.cellOf(b)];
      for (const c0 of [...near]) for (const d of [1, -1, W, -W]) near.push(c0 + d);
      for (const c of near) {
        if (c < 0 || c >= W * this.layout.depth || centres.has(c) || this.spotCellSet.has(c) || !standable(this.layout, this.nav, c)) continue;
        const slots = talkSlots(this.layout, this.nav, c);
        // a pair meets face to face: the west and east slots
        if (slots.length < 2 || slots[0].facing !== 'right' || slots[1].facing !== 'left') continue;
        const [k0, k1] = [0, 1];
        const busy = (q: Slot) => this.agentsS.some((o) => o !== a && o !== b && (o.mode === 'active' || o.mode === 'leaving') && Math.hypot(o.x - q.x, o.z - q.z) < 0.6);
        if (busy(slots[k0]) || busy(slots[k1])) continue;
        this.joinGroup(a, c, k0, slots[k0]);
        this.joinGroup(b, c, k1, slots[k1]);
        centres.add(c);
        matched.add(a);
        matched.add(b);
        break;
      }
    }
  }

  /** Ends a conversation for one talker: a spot talker stays and waits; a crowd talker walks on and cools down. */
  private part(m: Agent, t: number): void {
    const st = this.stepOf(this.agentsS.indexOf(m));
    if (st?.at) {
      m.holdUntil = 0;
      return;
    }
    this.release(m);
    m.action = 'stand';
    m.phase = 0;
    m.wait = 0;
    m.wp = [];
    m.cool = t + randRange(m, ...TALK.cooldown);
  }

  /** Neighbour agents (on the scene) within r of (x, z), excluding k. */
  private near(k: number, x: number, z: number, r: number, out: number[]): number[] {
    out.length = 0;
    const W = this.layout.width;
    const D = this.layout.depth;
    const cx = Math.floor(x);
    const cz = Math.floor(z);
    const R = Math.ceil(r);
    for (let zz = Math.max(0, cz - R); zz <= Math.min(D - 1, cz + R); zz++)
      for (let xx = Math.max(0, cx - R); xx <= Math.min(W - 1, cx + R); xx++)
        for (let j = this.head[zz * W + xx]; j >= 0; j = this.next[j]) {
          if (j === k) continue;
          const b = this.agentsS[j];
          if ((b.x - x) ** 2 + (b.z - z) ** 2 <= r * r) out.push(j);
        }
    return out;
  }
  private nb: number[] = [];

  private setPath(a: Agent, cells: number[], onArrive: OnArrive): void {
    const W = this.layout.width;
    a.wp = waypoints(this.nav, cells, a.x, a.z);
    a.wpI = 0;
    a.goal = cells[cells.length - 1];
    a.onArrive = onArrive;
    if (onArrive === 'stand' && a.wp.length) {
      // stand somewhere inside the goal cell, not always on its centre
      const n = a.wp.length;
      const gx = (a.goal % W) + 0.5 + randRange(a, -0.13, 0.13);
      const gz = (a.goal - (a.goal % W)) / W + 0.5 + randRange(a, -0.13, 0.13);
      a.wp[n - 2] = gx;
      a.wp[n - 1] = gz;
    }
    a.best = FOREVER;
    a.lastProgress = this.timeS;
    a.stage = 0;
    a.action = 'walk';
  }

  /** Plan a walk to one of `cells` (picked with the agent's random state). false = no path. */
  private goTo(a: Agent, cells: readonly number[], onArrive: OnArrive): boolean {
    let goal = pick(a, cells);
    if (goal === undefined) return this.noPath(a);
    // standing goals: prefer a cell nobody stands on or is heading for (a few tries)
    for (let tries = 0; onArrive === 'stand' && tries < 6 && this.claimed(a, goal); tries++) goal = pick(a, cells) as number;
    const from = this.cellOf(a);
    const path = findPath(this.nav, from, goal, this.costFn);
    if (!path) return this.noPath(a);
    if (path.length === 1 && onArrive === 'stand') {
      // already there
      a.wp = [];
      this.arrive(a);
      return true;
    }
    this.setPath(a, path, onArrive);
    return true;
  }

  /** Walk to an exact point (a spot, a talk slot); arrive there standing. false = no path. */
  private goToPoint(a: Agent, x: number, z: number): boolean {
    const goal = Math.floor(z) * this.layout.width + Math.floor(x);
    const from = this.cellOf(a);
    const path = findPath(this.nav, from, goal, this.costFn);
    if (!path) return this.noPath(a);
    this.setPath(a, path.length === 1 ? [from, goal] : path, 'stand');
    a.wp[a.wp.length - 2] = x;
    a.wp[a.wp.length - 1] = z;
    return true;
  }

  /** Is spot `id` held by someone else on the scene? */
  private spotTaken(a: Agent, id: string): boolean {
    return this.agentsS.some((b) => b !== a && b.spot === id && (b.mode === 'active' || b.mode === 'leaving'));
  }

  /** Is someone else standing in, or walking to stand in, cell i? */
  private claimed(a: Agent, i: number): boolean {
    for (const b of this.agentsS) {
      if (b === a || (b.mode !== 'active' && b.mode !== 'leaving')) continue;
      if (b.wp.length ? b.goal === i && b.onArrive === 'stand' : this.cellOf(b) === i) return true;
    }
    return false;
  }

  private noPath(a: Agent): false {
    this.eventsS.push({ t: this.timeS, agent: a.id, type: 'no-path', x: a.x, z: a.z });
    a.wait = 2; // retry later (another random goal)
    a.action = 'stand';
    return false;
  }

  /** Decide what to do next (no path, not waiting). */
  private decide(a: Agent, k: number): void {
    const step = this.stepOf(k);
    const sim = archetypeSim(a.archetype);
    const pause = (): number => randRange(a, ...(step?.pause ?? sim.pause));
    if (!step || step.do === 'idle') {
      if (a.phase === 0) {
        a.phase = 1;
        const cells = step?.at ? this.cells(step.at) : [a.home];
        if (this.cellOf(a) === a.home && !step?.at) return this.arrive(a);
        this.goTo(a, cells, 'stand');
      } else {
        a.wait = FOREVER;
        a.facing = step?.facing ?? a.homeFacing;
      }
      return;
    }
    switch (step.do) {
      case 'wander':
        if (a.phase === 0) {
          a.phase = 1;
          this.goTo(a, this.cells(`zone:${step.zone}`), 'stand');
        } else {
          a.phase = 0;
          a.wait = pause();
        }
        return;
      case 'goto':
        if (a.phase === 0) {
          a.phase = 1;
          this.goTo(a, this.cells(step.target ?? '', step.then === 'enter' ? 'enter' : 'stand'), step.then === 'enter' ? 'enter' : 'stand');
        } else a.wait = FOREVER;
        return;
      case 'patrol': {
        const wps = this.patrolCells(step);
        if (a.phase === 0) {
          a.phase = 1;
          this.goTo(a, wps.length ? [wps[a.loop % wps.length]] : [], 'stand');
        } else {
          a.phase = 0;
          a.loop = (a.loop + 1) % Math.max(1, wps.length);
          a.wait = step.pause ? pause() : randRange(a, 0.5, 2);
        }
        return;
      }
      case 'carry': {
        const item = step.item ?? 'crate';
        switch (a.phase) {
          case 0: // walk (empty-handed) to the pick-up end
            a.phase = 1;
            a.carrying = null;
            this.goTo(a, this.cells(step.from ?? ''), 'stand');
            return;
          case 1: // lift
            a.phase = 2;
            a.action = 'lift';
            a.wait = ACTION_TIME;
            return;
          case 2: // carry it over
            a.phase = 3;
            a.carrying = item;
            this.goTo(a, this.cells(step.to ?? ''), 'stand');
            return;
          case 3: // put it down
            a.phase = 4;
            a.action = 'putdown';
            a.wait = ACTION_TIME;
            return;
          default:
            a.phase = 1;
            a.carrying = null;
            this.goTo(a, this.cells(step.from ?? ''), 'stand');
            return;
        }
      }
      case 'work':
      case 'sit':
        return this.decideSpot(a, step, step.do);
      case 'talk':
        return this.decideTalk(a, step);
      case 'lightLanterns':
        return this.decideLanterns(a, step);
      default:
        // absent (handled by leave): stand where it is
        a.wait = FOREVER;
    }
  }

  /**
   * work / sit: hold a spot (at: that spot; zone: any free one of the right kind there, else stroll
   * the zone and look again). Exclusive: one agent per spot. Arrived: face the spot's way and work /
   * sit, for `pause` seconds if given (then a fresh pick), else until the period ends.
   */
  private decideSpot(a: Agent, step: RoutineStep, verb: 'work' | 'sit'): void {
    const sim = archetypeSim(a.archetype);
    switch (a.phase) {
      case 0: {
        let sp: ResolvedSpot | undefined;
        if (step.at) {
          sp = this.spotById.get(step.at.slice(5));
          if (sp && this.spotTaken(a, sp.id)) sp = undefined; // someone is on it: wait and try again
        } else {
          const free = spotsFor(this.layout, this.spots, verb, step.zone ?? '', this.layout.width).filter((q) => !this.reserved.has(q.id) && !this.spotTaken(a, q.id));
          sp = pick(a, free);
        }
        if (!sp) {
          if (step.zone) {
            // no free spot: stroll and look again
            a.phase = 2;
            this.goTo(a, this.cells(`zone:${step.zone}`), 'stand');
          } else a.wait = 3;
          return;
        }
        a.spot = sp.id;
        a.phase = 1;
        if (Math.hypot(a.x - sp.x, a.z - sp.z) < 0.06) return this.arrive(a);
        if (!this.goToPoint(a, sp.x, sp.z)) a.spot = null;
        return;
      }
      case 1: {
        // arrived at the spot
        const sp = a.spot ? this.spotById.get(a.spot) : undefined;
        a.facing = step.facing ?? sp?.facing ?? a.facing;
        a.action = verb;
        a.beat0 = this.timeS;
        a.phase = 3;
        a.wait = step.pause ? randRange(a, ...step.pause) : step.zone && verb === 'sit' ? randRange(a, ...SIT_PAUSE) : FOREVER;
        return;
      }
      case 2:
        // strolled while waiting for a free spot
        a.phase = 0;
        a.wait = randRange(a, ...sim.pause);
        return;
      default:
        // done (pause over): get up, stroll a little, then pick again
        a.spot = null;
        a.action = 'stand';
        if (step.zone) {
          a.phase = 2;
          this.goTo(a, this.cells(`zone:${step.zone}`), 'stand');
        } else a.phase = 0;
    }
  }

  /**
   * talk: at a talk spot (at) — take a free slot round it and wait for company, forever; in a zone —
   * stroll, stand open for a partner (the matcher in tick() pairs open talkers, or brings them to a
   * spot group), meet at a slot, face each other, hold, part, cool down, repeat.
   */
  private decideTalk(a: Agent, step: RoutineStep): void {
    const sim = archetypeSim(a.archetype);
    if (step.at) {
      if (a.phase === 0) {
        const sp = this.spotById.get(step.at.slice(5));
        const slots = sp ? talkSlots(this.layout, this.nav, sp.cell) : [];
        const taken = new Set(this.agentsS.filter((b) => b !== a && b.group === sp?.cell && b.mode === 'active').map((b) => b.gslot));
        const k = slots.findIndex((_q, i) => !taken.has(i));
        if (!sp || k < 0) {
          a.wait = 3;
          return;
        }
        a.spot = sp.id;
        this.joinGroup(a, sp.cell, k, slots[k]);
        return;
      }
      if (a.phase === 2) return this.startTalking(a);
      a.wait = FOREVER; // talking / waiting at its spot until the period ends
      return;
    }
    switch (a.phase) {
      case 0:
        // stroll; open for a partner (walking or standing) once the cool-down is over
        a.seek = this.timeS >= a.cool;
        a.phase = 1;
        this.goTo(a, this.cells(`zone:${step.zone}`), 'stand');
        return;
      case 1:
        a.seek = this.timeS >= a.cool;
        a.phase = 0;
        a.wait = randRange(a, ...sim.pause);
        return;
      case 2:
        return this.startTalking(a);
      default:
        a.wait = FOREVER; // in a conversation: the group update ends it
    }
  }

  private joinGroup(a: Agent, centre: number, k: number, slot: Slot): void {
    a.group = centre;
    a.gslot = k;
    a.seek = false;
    a.phase = 2;
    a.wait = 0;
    if (Math.hypot(a.x - slot.x, a.z - slot.z) < 0.06) return this.arrive(a);
    if (!this.goToPoint(a, slot.x, slot.z)) {
      a.group = -1;
      a.gslot = -1;
      a.phase = 0;
    }
  }

  private startTalking(a: Agent): void {
    const slots = talkSlots(this.layout, this.nav, a.group);
    a.facing = slots[a.gslot]?.facing ?? a.facing;
    a.action = 'talk';
    a.beat0 = this.timeS;
    a.phase = 3;
    a.wait = FOREVER;
    a.holdUntil = 0;
  }

  /**
   * lightLanterns {zone}: walk the zone's lanterns in a nearest-neighbour round, stopping at each
   * for LIGHT_TIME — lighting it at dusk / night, putting it out at dawn / day — then stroll the zone.
   */
  private decideLanterns(a: Agent, step: RoutineStep): void {
    const lighting = this.periodS === 'dusk' || this.periodS === 'night';
    const W = this.layout.width;
    switch (a.phase) {
      case 0: {
        const todo = lanternsInZone(this.layout, step.zone ?? '').filter((i) => this.lamps[i] !== (lighting ? 1 : 0));
        const pts = todo.map((i) => ({ x: this.layout.props[i].x + 0.5, z: this.layout.props[i].z + 0.5 }));
        a.round = tour(pts, a.x, a.z).map((j) => todo[j]);
        a.roundI = 0;
        a.phase = 1;
        return void (a.wait = 0.01);
      }
      case 1: {
        while (a.roundI < a.round.length && !lanternStands(this.layout, this.nav, a.round[a.roundI]).length) a.roundI++;
        if (a.roundI >= a.round.length) {
          a.phase = 5;
          return void (a.wait = 0.01);
        }
        const stands = lanternStands(this.layout, this.nav, a.round[a.roundI]);
        // the nearest place beside the lantern
        let best = stands[0];
        for (const c of stands) if (Math.hypot((c % W) + 0.5 - a.x, (c - (c % W)) / W + 0.5 - a.z) < Math.hypot((best % W) + 0.5 - a.x, (best - (best % W)) / W + 0.5 - a.z)) best = c;
        a.phase = 2;
        if (!this.goTo(a, [best], 'stand')) a.phase = 1;
        return;
      }
      case 2: {
        // beside it: face it, reach up
        const p = this.layout.props[a.round[a.roundI]];
        const dx = p.x + 0.5 - a.x;
        const dz = p.z + 0.5 - a.z;
        a.facing = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'right' : 'left') : dz > 0 ? 'down' : 'up';
        a.action = 'work';
        a.beat0 = this.timeS;
        a.phase = 3;
        a.wait = LIGHT_TIME;
        return;
      }
      case 3:
        this.setLamp(a.round[a.roundI], lighting, a.id);
        a.action = 'stand';
        a.roundI++;
        a.phase = 1;
        return void (a.wait = 0.01);
      case 5:
        // round done: stroll the zone
        a.phase = 6;
        this.goTo(a, this.cells(`zone:${step.zone}`), 'stand');
        return;
      default:
        a.phase = 5;
        a.wait = randRange(a, ...archetypeSim(a.archetype).pause);
    }
  }

  private arrive(a: Agent): void {
    if (a.react === 'scatter') a.react = null;
    a.wp = [];
    a.wpI = 0;
    a.moving = false;
    a.vel = 0;
    a.action = 'stand';
    a.postX = a.x;
    a.postZ = a.z;
    if (a.onArrive === 'enter' || a.onArrive === 'exit') {
      const c = this.cellOf(a);
      a.mode = 'leaving';
      a.fadeDir = -1;
      a.passDoor = this.nav.door[c] ? c : -1;
      a.insideCell = a.onArrive === 'enter' ? c : -1;
    }
  }

  /** Standing (waiting, idling, lifting): count down, step aside for the hero and for walkers, drift back to the post. */
  private stand(a: Agent, k: number): void {
    a.moving = false;
    a.vel = 0;
    if (a.wait > 0) a.wait -= SIM_TICK;
    if (a.wait <= 0) {
      a.wait = 0;
      if (a.action === 'lift' || a.action === 'putdown') a.action = 'stand';
      this.decide(a, k);
      if (a.wp.length) return;
    }
    if (a.lod !== 'near' || a.action === 'lift' || a.action === 'putdown' || a.action === 'sit' || a.action === 'work') return;
    // yield: the hero or a walker heading at me
    let ax = 0;
    let az = 0;
    const hero = this.hero;
    if (hero) {
      const d = Math.hypot(a.x - hero.x, a.z - hero.z);
      if (d < YIELD_RADIUS && d > 1e-6) {
        ax += (a.x - hero.x) / d;
        az += (a.z - hero.z) / d;
      }
    }
    for (const j of this.near(k, a.x, a.z, 0.7, this.nb)) {
      const b = this.agentsS[j];
      if (!b.wp.length) continue;
      // the walker's intended direction (toward its waypoint), even while it is held up
      const bx = b.wp[b.wpI * 2] - b.x;
      const bz = b.wp[b.wpI * 2 + 1] - b.z;
      const rx = a.x - b.x;
      const rz = a.z - b.z;
      if (bx * rx + bz * rz <= 0) continue; // not coming my way
      const l = Math.hypot(bx, bz) || 1;
      // step sideways off its line
      const side = bx * rz - bz * rx >= 0 ? 1 : -1;
      ax += (-bz / l) * side;
      az += (bx / l) * side;
    }
    let mx = 0;
    let mz = 0;
    const l = Math.hypot(ax, az);
    if (l > 1e-6) {
      mx = (ax / l) * 1.2 * SIM_TICK;
      mz = (az / l) * 1.2 * SIM_TICK;
    } else {
      const dx = a.postX - a.x;
      const dz = a.postZ - a.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.05) {
        const s = Math.min(d, 0.8 * SIM_TICK);
        mx = (dx / d) * s;
        mz = (dz / d) * s;
      }
    }
    if (mx === 0 && mz === 0) return;
    const p = stepMove({ x: a.x, y: a.y, z: a.z, radius: NAV_RADIUS }, mx, mz, this.nav.walk, this.heroBody());
    const keep = a.action === 'talk' ? a.facing : null;
    this.moveTo(a, p.x, p.z, p.y);
    // a talker stepping aside keeps facing the conversation
    if (keep) a.facing = keep;
  }

  private heroBody(): Body[] {
    const h = this.hero;
    return h ? [{ x: h.x, y: 0, z: h.z, radius: NAV_RADIUS }] : [];
  }

  private moveTo(a: Agent, x: number, z: number, y: number): void {
    const mx = x - a.x;
    const mz = z - a.z;
    const d = Math.hypot(mx, mz);
    a.walked += d;
    a.vel = d / SIM_TICK;
    a.moving = d > 0.002;
    if (a.moving) a.facing = facingOf(mx, mz, a.facing);
    a.x = x;
    a.z = z;
    a.y = y;
  }

  private remaining(a: Agent): number {
    let r = Math.hypot(a.wp[a.wpI * 2] - a.x, a.wp[a.wpI * 2 + 1] - a.z);
    for (let i = a.wpI * 2; i + 3 < a.wp.length; i += 2) r += Math.hypot(a.wp[i + 2] - a.wp[i], a.wp[i + 3] - a.wp[i + 1]);
    return r;
  }

  private walk(a: Agent, k: number, t: number): void {
    const n = a.wp.length / 2;
    let tx = a.wp[a.wpI * 2];
    let tz = a.wp[a.wpI * 2 + 1];
    let d = Math.hypot(tx - a.x, tz - a.z);
    const last = () => a.wpI === n - 1;
    while (!last() && d < 0.3) {
      a.wpI++;
      tx = a.wp[a.wpI * 2];
      tz = a.wp[a.wpI * 2 + 1];
      d = Math.hypot(tx - a.x, tz - a.z);
    }
    if (last() && d < 0.06) return this.arrive(a);
    // the spot is taken by someone standing there: stop short
    if (last() && d < 0.9 && a.onArrive === 'stand') {
      for (const j of this.near(k, tx, tz, 0.65, this.nb)) if (!this.agentsS[j].wp.length && this.agentsS[j].mode === 'active') return this.arrive(a);
    }
    const speed = a.react === 'scatter' ? Math.max(a.speed, REACTIONS.scatter.speed) : a.speed * (a.carrying ? 0.85 : 1);

    if (a.lod === 'far') {
      // coarse: glide along the waypoints (every segment is a real move), no avoidance
      let budget = speed * SIM_TICK;
      let x = a.x;
      let z = a.z;
      for (;;) {
        const dx = a.wp[a.wpI * 2] - x;
        const dz = a.wp[a.wpI * 2 + 1] - z;
        const dd = Math.hypot(dx, dz);
        if (dd <= budget) {
          x += dx;
          z += dz;
          budget -= dd;
          if (a.wpI === n - 1) {
            this.moveTo(a, x, z, this.heightAt(x, z));
            return this.arrive(a);
          }
          a.wpI++;
          continue;
        }
        x += (dx / dd) * budget;
        z += (dz / dd) * budget;
        break;
      }
      this.moveTo(a, x, z, this.heightAt(x, z));
      a.lastProgress = t;
      a.best = FOREVER;
      return;
    }

    // ---- full: steering + real movement
    // on stairs nobody steers sideways (a ramp is entered and left in line with its rise)
    const ghost = t < a.ghostUntil || this.nav.stairs[this.cellOf(a)] === 1;
    const dx0 = (tx - a.x) / d;
    const dz0 = (tz - a.z) / d;
    let vx = dx0;
    let vz = dz0;
    const blockers: Body[] = [];
    if (!ghost) {
      let sx = 0;
      let sz = 0;
      for (const j of this.near(k, a.x, a.z, 1.6, this.nb)) {
        const b = this.agentsS[j];
        const rx = a.x - b.x;
        const rz = a.z - b.z;
        const dd = Math.hypot(rx, rz);
        const standing = !b.wp.length && b.mode === 'active';
        if (standing) {
          blockers.push({ x: b.x, y: b.y, z: b.z, radius: NAV_RADIUS });
          // someone standing ahead, near my line: go round him on the side away from him
          const proj = -(rx * dx0 + rz * dz0);
          const lat = dx0 * -rz - dz0 * -rx; // > 0: he is on my left
          if (proj > 0 && proj < 1.6 && Math.abs(lat) < 0.75) {
            const side = Math.abs(lat) > 0.02 ? (lat > 0 ? -1 : 1) : a.look & 1 ? 1 : -1;
            const w = ((0.75 - Math.abs(lat)) / 0.75) * ((1.6 - proj) / 1.6) * 2;
            vx += -dz0 * side * w;
            vz += dx0 * side * w;
          }
        }
        if (dd < SEP_RADIUS && dd > 1e-6) {
          const w = (SEP_RADIUS - dd) / SEP_RADIUS;
          sx += (rx / dd) * w;
          sz += (rz / dd) * w;
        }
      }
      // separation only sideways (never backwards): keeps walkers apart without stalling them
      const along = sx * dx0 + sz * dz0;
      if (along < 0) {
        sx -= along * dx0;
        sz -= along * dz0;
      }
      vx += sx * 0.8;
      vz += sz * 0.8;
      const hero = this.hero;
      if (hero) {
        const rx = a.x - hero.x;
        const rz = a.z - hero.z;
        const hd = Math.hypot(rx, rz);
        if (hd < HERO_AVOID && hd > 1e-6) {
          const w = (HERO_AVOID - hd) / HERO_AVOID;
          // pass him on the side I am already on, and keep off him
          const side = dx0 * rz - dz0 * rx >= 0 ? 1 : -1;
          vx += (-dz0 * side + rx / hd) * w * 1.2;
          vz += (dx0 * side + rz / hd) * w * 1.2;
        }
        blockers.push({ x: hero.x, y: 0, z: hero.z, radius: NAV_RADIUS });
        if (this.reactionsOn) {
          // the hero standing on my line ahead: go round him like round a standing NPC
          const proj = (hero.x - a.x) * dx0 + (hero.z - a.z) * dz0;
          const lat = dx0 * (hero.z - a.z) - dz0 * (hero.x - a.x);
          const A = REACTIONS.avoid;
          if (proj > 0 && proj < A.ahead && Math.abs(lat) < A.lateral) {
            const side = Math.abs(lat) > 0.02 ? (lat > 0 ? -1 : 1) : a.look & 1 ? 1 : -1;
            const w = ((A.lateral - Math.abs(lat)) / A.lateral) * ((A.ahead - proj) / A.ahead) * 2;
            vx += -dz0 * side * w;
            vz += dx0 * side * w;
          }
        }
      }
    }
    if (t < a.sideUntil) {
      vx += a.sideX * 1.2;
      vz += a.sideZ * 1.2;
    }
    const vl = Math.hypot(vx, vz) || 1;
    const step = Math.min(speed * SIM_TICK, last() ? d : Infinity);
    const body = { x: a.x, y: a.y, z: a.z, radius: NAV_RADIUS };
    let p = stepMove(body, (vx / vl) * step, (vz / vl) * step, this.nav.walk, blockers);
    if (Math.hypot(p.x - a.x, p.z - a.z) < step * 0.3) {
      // blocked (a prop corner, a ledge, someone in the way): try the plain direction and turns of
      // 45 / 90 degrees, keep the move that brings the waypoint closest
      let bestD = Math.hypot(tx - p.x, tz - p.z);
      for (const ang of [0, 0.785, -0.785, 1.571, -1.571]) {
        const c = Math.cos(ang);
        const sn = Math.sin(ang);
        const q = stepMove(body, (dx0 * c - dz0 * sn) * step, (dx0 * sn + dz0 * c) * step, this.nav.walk, blockers);
        const qd = Math.hypot(tx - q.x, tz - q.z);
        if (qd < bestD - 1e-6) {
          bestD = qd;
          p = q;
        }
      }
    }
    this.moveTo(a, p.x, p.z, p.y);

    // progress + stuck recovery
    const rem = this.remaining(a);
    if (rem < a.best - 0.05) {
      a.best = rem;
      a.lastProgress = t;
      a.stage = 0;
      return;
    }
    const s = t - a.lastProgress;
    if (s > STUCK_STAGES.teleport && this.hero && a.lod === 'near') {
      // possibly on screen: never teleport; run the recentre / ghost stages again (the stall clock keeps running)
      a.stage = 2;
      a.lastProgress = t - STUCK_STAGES.replan - SIM_TICK;
    } else if (s > STUCK_STAGES.teleport) {
      // last resort, off screen: jump to the next waypoint (a cell centre or the goal: valid ground)
      const nx = a.wp[a.wpI * 2];
      const nz = a.wp[a.wpI * 2 + 1];
      this.eventsS.push({ t, agent: a.id, type: 'teleport', x: a.x, z: a.z, near: !!this.hero && a.lod === 'near' });
      a.teleports++;
      a.x = a.px = nx;
      a.z = a.pz = nz;
      a.y = a.py = this.heightAt(nx, nz);
      a.best = FOREVER;
      a.lastProgress = t;
      a.stage = 0;
    } else if (s > STUCK_STAGES.ghost && a.stage < 4) {
      a.stage = 4;
      a.ghostUntil = t + 3;
    } else if (s > STUCK_STAGES.recentre && a.stage < 3) {
      a.stage = 3;
      // back to the centre of the current cell (a graph node), then on
      const c = this.cellOf(a);
      if (this.nav.node[c]) {
        a.wp.splice(a.wpI * 2, 0, (c % this.layout.width) + 0.5, (c - (c % this.layout.width)) / this.layout.width + 0.5);
        a.best = this.remaining(a);
      }
    } else if (s > STUCK_STAGES.replan && a.stage < 2) {
      a.stage = 2;
      // re-plan around cells where someone stands
      const occupied = new Set<number>();
      for (const b of this.agentsS) if (b !== a && b.mode === 'active' && !b.wp.length) occupied.add(this.cellOf(b));
      const path = findPath(this.nav, this.cellOf(a), a.goal, (i) => (occupied.has(i) ? 6 : 0) + this.costFn(i));
      if (path) {
        const end = [a.wp[a.wp.length - 2], a.wp[a.wp.length - 1]];
        const keepStage = a.stage;
        const lp = a.lastProgress;
        this.setPath(a, path, a.onArrive);
        if (a.onArrive === 'stand') {
          a.wp[a.wp.length - 2] = end[0];
          a.wp[a.wp.length - 1] = end[1];
        }
        // the stall clock keeps running: progress must now be made along the new path
        a.stage = keepStage;
        a.lastProgress = lp;
        a.best = this.remaining(a);
      }
    } else if (s > STUCK_STAGES.sidestep && a.stage < 1) {
      a.stage = 1;
      const sign = rand(a) < 0.5 ? -1 : 1;
      a.sideX = -vz / vl * sign;
      a.sideZ = (vx / vl) * sign;
      a.sideUntil = t + 0.7;
    }
  }

  // ---------------------------------------------------------------- views + snapshots

  private refreshViews(alpha: number): void {
    const al = Math.min(1, Math.max(0, alpha));
    this.agentsS.forEach((a, k) => {
      const v = this.viewsS[k];
      v.x = a.px + (a.x - a.px) * al;
      v.y = a.py + (a.y - a.py) * al;
      v.z = a.pz + (a.z - a.pz) * al;
      v.facing = a.facing;
      v.moving = a.moving && a.mode === 'active';
      v.speed = a.mode === 'active' ? a.vel : 0;
      v.action = a.moving && a.action === 'stand' ? 'walk' : a.wp.length ? 'walk' : a.action;
      v.carrying = a.carrying;
      v.verb = a.mode === 'hidden' || a.mode === 'inside' ? null : a.verb;
      v.present = a.mode === 'active' || a.mode === 'leaving';
      v.fade = v.present ? a.fade : 0;
      v.lod = v.present ? a.lod : 'hidden';
      // phase N4: activities, reactions
      const idle = !a.moving && !a.wp.length;
      v.lookAt = a.lookF && a.lookF !== a.facing ? a.lookF : null;
      if (v.lookAt && idle) v.facing = v.lookAt; // a standing figure turns to look; a walker only glances
      v.actionPhase = a.action === 'work' ? (((this.timeS - a.beat0) / WORK_BEAT) % 1 + 1) % 1 : a.action === 'talk' ? (((this.timeS - a.beat0) / TALK_BEAT) % 1 + 1) % 1 : 0;
      v.spot = v.present ? a.spot : null;
      v.reaction = v.present ? a.react : null;
      v.talkingTo = a.group >= 0 && a.action === 'talk' && !a.wp.length ? this.agentsS.filter((b) => b !== a && b.group === a.group && b.action === 'talk' && !b.wp.length && b.mode === 'active').map((b) => b.id) : NO_IDS;
      if (this.directiveViews) {
        const d = this.directives.find((q) => q.npcId === a.id);
        if (d) {
          v.aiDirectiveKind = d.kind;
          if (d.speechBubble !== null) v.speechBubble = d.speechBubble;
          else delete v.speechBubble;
        } else {
          delete v.aiDirectiveKind;
          delete v.speechBubble;
        }
      }
    });
  }

  /** Lanterns a lamplighter tends (lightLanterns zones), with their state. Other lanterns follow the lantern level as before. */
  lanterns(): LanternView[] {
    const out: LanternView[] = [];
    this.lamps.forEach((v, i) => {
      if (v < 0) return;
      const p = this.layout.props[i];
      out.push({ prop: i, id: p.id ?? null, x: p.x + 0.5, z: p.z + 0.5, lit: v === 1 });
    });
    return out;
  }

  /** Is lantern prop `ref` (index in layout.props, or prop id) lit? null = not managed: light it by the lantern level as before. */
  lanternLit(ref: number | string): boolean | null {
    const i = typeof ref === 'number' ? ref : this.layout.props.findIndex((p) => p.id === ref);
    const v = this.lamps[i];
    return v === undefined || v < 0 ? null : v === 1;
  }

  /** Who holds each work / sit spot now (talk spots: their first talker), by spot id. */
  spotHolders(): Record<string, string | null> {
    const out: Record<string, string | null> = {};
    for (const sp of this.spots) out[sp.id] = null;
    for (const a of this.agentsS) if (a.spot && (a.mode === 'active' || a.mode === 'leaving') && out[a.spot] === null) out[a.spot] = a.id;
    return out;
  }

  /** The whole mutable state (JSON-safe). restore() it on a simulation of the same layout to repeat a moment exactly. */
  snapshot(): SimSnapshot {
    return { v: 1, key: this.key, time: this.timeS, acc: this.acc, period: this.periodS, seed: this.seed, agents: this.agentsS.map((a) => ({ ...a, wp: a.wp.slice(), round: a.round.slice() })), lamps: this.lamps.slice(), ...(this.directives.length ? { directives: this.directives.map((d) => ({ ...d })) } : {}) };
  }

  restore(s: SimSnapshot): void {
    if (s.v !== 1 || s.key !== this.key || s.agents.length !== this.agentsS.length) throw new Error('NpcSim.restore: snapshot of a different layout');
    this.timeS = s.time;
    this.acc = s.acc;
    this.periodS = s.period;
    this.agentsS = s.agents.map((a) => ({ ...a, wp: a.wp.slice(), round: (a.round ?? []).slice() }));
    if (s.lamps) this.lamps = s.lamps.slice();
    this.reserved.clear();
    this.agentsS.forEach((a, k) => {
      const st = this.stepOf(k);
      if (a.mode === 'active' && st && (st.do === 'work' || st.do === 'sit' || st.do === 'talk') && st.at?.startsWith('spot:')) this.reserved.add(st.at.slice(5));
    });
    this.directives = s.directives ? s.directives.map((d) => ({ ...d })) : [];
    if (this.directives.length) this.directiveViews = true;
    this.eventsS = [];
    this.refreshViews(this.acc / SIM_TICK);
  }
}

