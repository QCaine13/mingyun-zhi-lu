// The voyage: one ship's state at sea, advanced by fixed ticks (proposal §3.4, §3.5, §3.9).
//   const v = Voyage.create(world, { seed: 1 });   // in Lisbon on 15 March 1550, 06:00
//   v.leavePort();                                  // Tagus pilot, then the open sea
//   v.step(dt, { helm, sail, timeScale });          // every frame; fixed SAIL_CONFIG.tickMinutes ticks inside
//   v.snapshot() / Voyage.restore(world, save)      // JSON-safe, format-versioned
// Deterministic: the state after a sequence of ticks depends only on the seed, the world data, the start
// state and the input given to each tick. Frame size only decides how many ticks run per call.
import { areaAt, cellCenter, type Cell, type LonLat, type World } from '../world/index.ts';
import {
  atDestination, planRoute, steer, trackProgress, type AutopilotState, type Destination, type PlanRefusal, type PlanResult,
} from './autopilot.ts';
import {
  absoluteDay, addMinutes, calendarDate, clockFrom, daylightAt, MINUTES_PER_YEAR, worldDate,
  type CalendarDate, type Clock, type Daylight,
} from './calendar.ts';
import { SAIL_CONFIG, SAIL_SETTINGS, SHIP_KINDS, type SailSetting, type ShipKind } from './config.ts';
import { Discovery, type DiscoveredJson } from './discovery.ts';
import { bearingNm, cellOf, gateMove, passableAt } from './nav.ts';
import { isRiverPort, outwardHeading, portsAt, portZones, requirePort, riverLeg } from './ports.ts';
import { boatSpeed, currentDriftKn, shipWind, wrap360, type ShipWind, type SpeedBreakdown } from './speed.ts';

export const SAVE_FORMAT = 1;

export type RiverMotion = 'ahead' | 'stop' | 'astern';

export interface StepInput {
  /** -1..1: rudder. Positive turns clockwise (to starboard). Any non-zero helm releases the autopilot. */
  helm?: number;
  /** Set the sails (only when present: pass it on a key press, not every frame). */
  sail?: SailSetting;
  /** River legs only: the pilot goes ahead (default), stops, or backs. */
  river?: RiverMotion;
  /** 0 pauses, 1 = SAIL_CONFIG.realSecondsPerDay per day, 2 and 4 are faster. Default 1. */
  timeScale?: number;
}

export interface RiverState {
  port: string;
  /** 'out' = from the port to the sea, 'in' = from the sea up to the port. */
  direction: 'out' | 'in';
  path: [number, number][];
  lengthNm: number;
  alongNm: number;
}

export interface AtSea {
  lon: number;
  lat: number;
  /** Bow direction, degrees clockwise from north. */
  heading: number;
  sail: SailSetting;
  mode: 'sea' | 'river';
  river: RiverState | null;
  route: AutopilotState | null;
}

export type Where = { atSea: AtSea } | { inPort: string };
export type PortKnowledge = 'sighted' | 'visited';

export interface VoyageStats {
  ticks: number;
  seaMinutes: number;
  riverMinutes: number;
  /** Distance actually moved at sea (over the ground) and along rivers, nautical miles. */
  seaNm: number;
  riverNm: number;
  slideMinutes: number;
  agroundMinutes: number;
  /** Longest run of minutes at sea with sails set but under 0.25 kn over the ground. */
  longestStallMinutes: number;
  stallMinutes: number;
  tacks: number;
  gybes: number;
  replans: number;
}

/** Values of the last tick, for display (derived, but stored so the view needs no recomputation). */
export interface LastTick {
  speedKn: number;
  groundSpeedKn: number;
  courseOverGroundDeg: number;
  windFromDeg: number;
  windForce: number;
  currentEastKn: number;
  currentNorthKn: number;
}

export type VoyageEvent =
  | { type: 'newDay'; minute: number; date: CalendarDate }
  | { type: 'departed'; minute: number; port: string }
  | { type: 'riverExit'; minute: number; port: string }
  | { type: 'portApproach'; minute: number; port: string }
  | { type: 'portEntry'; minute: number; port: string }
  | { type: 'portSighted'; minute: number; port: string }
  | { type: 'arrived'; minute: number; port: string | null }
  | { type: 'docked'; minute: number; port: string; firstVisit: boolean }
  | { type: 'area'; minute: number; area: string; label: string }
  | { type: 'aground'; minute: number; lon: number; lat: number }
  | { type: 'tack' | 'gybe'; minute: number; heading: number }
  | { type: 'autopilot'; minute: number; status: 'engaged' | 'replanned' | 'released'; reason?: string };

export type LogEntry = Exclude<VoyageEvent, { type: 'newDay' | 'tack' | 'gybe' }>;

export interface VoyageSave {
  format: typeof SAVE_FORMAT;
  seed: number;
  calendar: Clock;
  /**
   * Real seconds accumulated towards the next tick. Display only: it may differ by float rounding
   * (< 1e-9 s) between frame patterns, which never changes which ticks run (1e-6 tick tolerance).
   */
  pendingSeconds: number;
  where: Where;
  /** The ship record (later `ships[]`, the flagship driving the others). `stores` is reserved for supplies. */
  ship: { kind: ShipKind; crewFactor: number; stores: null };
  discovered: DiscoveredJson;
  ports: Record<string, PortKnowledge>;
  /** Port zones the ship is inside (events fire on entering). */
  zones: { approach: string[]; entry: string[] };
  area: string | null;
  aground: boolean;
  /** Position before the last tick, for display interpolation. */
  prev: { lon: number; lat: number; heading: number } | null;
  last: LastTick;
  stats: VoyageStats;
  log: LogEntry[];
}

export interface CreateOptions {
  seed?: number;
  date?: { year: number; month: number; day: number; hour?: number; minute?: number };
  ship?: ShipKind;
  /** Port to start in (default Lisbon). */
  port?: string;
  /** Start-of-game knowledge (default), everything (debug / checks), or nothing. */
  known?: 'start' | 'all' | 'none';
}

export type ActionResult = { ok: true } | { ok: false; reason: string; label: string };

export interface VoyageView {
  where: 'port' | 'river' | 'sea';
  port: string | null;
  lon: number;
  lat: number;
  heading: number;
  /** Interpolated between the last two ticks by the pending fraction: draw this. */
  display: { lon: number; lat: number; heading: number };
  cell: Cell | null;
  sail: SailSetting;
  speed: SpeedBreakdown | null;
  last: LastTick;
  wind: ShipWind | null;
  date: CalendarDate;
  daylight: Daylight | null;
  area: { id: string; label: string } | null;
  autopilot: { dest: Destination; routeCells: number; index: number; side: number } | null;
  river: { port: string; direction: 'out' | 'in'; alongNm: number; lengthNm: number } | null;
  aground: boolean;
  discoveredCells: number;
}

const MIGRATIONS: Record<number, (save: Record<string, unknown>) => Record<string, unknown>> = {
  // 1 → 2 goes here when the format changes.
};

const emptyStats = (): VoyageStats => ({
  ticks: 0, seaMinutes: 0, riverMinutes: 0, seaNm: 0, riverNm: 0, slideMinutes: 0, agroundMinutes: 0,
  longestStallMinutes: 0, stallMinutes: 0, tacks: 0, gybes: 0, replans: 0,
});
const emptyLast = (): LastTick => ({
  speedKn: 0, groundSpeedKn: 0, courseOverGroundDeg: 0, windFromDeg: 0, windForce: 0, currentEastKn: 0, currentNorthKn: 0,
});

/** Seconds of real time per tick at time scale 1 (0.125 s with the defaults). */
export const REAL_SECONDS_PER_TICK = (SAIL_CONFIG.realSecondsPerDay * SAIL_CONFIG.tickMinutes) / 1440;
const TICK_HOURS = SAIL_CONFIG.tickMinutes / 60;

function pointAlong(path: readonly (readonly number[])[], nm: number): { at: LonLat; bearing: number } {
  let rest = nm;
  for (let i = 1; i < path.length; i++) {
    const a: LonLat = [path[i - 1][0], path[i - 1][1]];
    const b: LonLat = [path[i][0], path[i][1]];
    const seg = bearingNm(a, b);
    if (rest <= seg.nm || i === path.length - 1) {
      const f = seg.nm > 0 ? Math.max(0, Math.min(1, rest / seg.nm)) : 1;
      return { at: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], bearing: seg.bearing };
    }
    rest -= seg.nm;
  }
  return { at: [path[0][0], path[0][1]], bearing: 0 };
}

function pathLength(path: readonly (readonly number[])[]): number {
  let sum = 0;
  for (let i = 1; i < path.length; i++) sum += bearingNm([path[i - 1][0], path[i - 1][1]], [path[i][0], path[i][1]]).nm;
  return sum;
}

export class Voyage {
  readonly world: World;
  discovery: Discovery;
  private s: Omit<VoyageSave, 'format' | 'discovered'>;
  private newDayListeners: ((event: Extract<VoyageEvent, { type: 'newDay' }>, voyage: Voyage) => void)[] = [];
  private out: VoyageEvent[] = [];

  private constructor(world: World, state: Omit<VoyageSave, 'format' | 'discovered'>, discovery: Discovery) {
    this.world = world;
    this.s = state;
    this.discovery = discovery;
  }

  static create(world: World, options: CreateOptions = {}): Voyage {
    const start = options.date ?? SAIL_CONFIG.start;
    const port = options.port ?? 'lisbon';
    requirePort(world, port);
    const kind = options.ship ?? SAIL_CONFIG.ship;
    const ship = SHIP_KINDS.find((k) => k.id === kind);
    if (!ship) throw new RangeError(`Unknown ship kind: ${kind}`);
    const discovery = new Discovery(world);
    const v = new Voyage(world, {
      seed: (options.seed ?? 1) >>> 0,
      calendar: clockFrom(start),
      pendingSeconds: 0,
      where: { inPort: port },
      ship: { kind, crewFactor: ship.crewFactor, stores: null },
      ports: { [port]: 'visited' },
      zones: { approach: [], entry: [] },
      area: null,
      aground: false,
      prev: null,
      last: emptyLast(),
      stats: emptyStats(),
      log: [],
    }, discovery);
    const known = options.known ?? 'start';
    if (known === 'all') discovery.all = true;
    if (known === 'start') {
      for (const k of SAIL_CONFIG.discovery.start) {
        const p = world.portsById.get(k.port);
        if (p) v.sightCells(discovery.revealRadius(p.location, k.radiusNm), false);
      }
    }
    v.out = [];
    return v;
  }

  static restore(world: World, save: VoyageSave | Record<string, unknown>): Voyage {
    let raw = JSON.parse(JSON.stringify(save)) as Record<string, unknown>;
    for (let f = Number(raw.format); f < SAVE_FORMAT; f = Number(raw.format)) {
      const migrate = MIGRATIONS[f];
      if (!migrate) throw new Error(`No migration from voyage save format ${f}`);
      raw = migrate(raw);
    }
    if (raw.format !== SAVE_FORMAT) throw new Error(`Unsupported voyage save format: ${String(raw.format)}`);
    const { format: _format, discovered, ...rest } = raw as unknown as VoyageSave;
    const state = rest as Omit<VoyageSave, 'format' | 'discovered'>;
    if ('atSea' in state.where && state.where.atSea.mode === 'sea'
        && !passableAt(world, [state.where.atSea.lon, state.where.atSea.lat], worldDate(state.calendar))) {
      throw new Error('Voyage save places the ship on land');
    }
    return new Voyage(world, state, Discovery.fromJSON(world, discovered));
  }

  snapshot(): VoyageSave {
    return JSON.parse(JSON.stringify({ format: SAVE_FORMAT, ...this.s, discovered: this.discovery.toJSON() })) as VoyageSave;
  }

  /** Subscribe to new game days (fires once per midnight crossed, during step). Returns an unsubscribe. */
  onNewDay(listener: (event: Extract<VoyageEvent, { type: 'newDay' }>, voyage: Voyage) => void): () => void {
    this.newDayListeners.push(listener);
    return () => {
      this.newDayListeners = this.newDayListeners.filter((l) => l !== listener);
    };
  }

  get seed(): number {
    return this.s.seed;
  }
  get clock(): Clock {
    return { ...this.s.calendar };
  }
  get stats(): Readonly<VoyageStats> {
    return this.s.stats;
  }
  get ports(): Readonly<Record<string, PortKnowledge>> {
    return this.s.ports;
  }
  get log(): readonly LogEntry[] {
    return this.s.log;
  }
  get where(): Readonly<Where> {
    return this.s.where;
  }
  /** Absolute game minutes since 1 January of year 0. */
  get minute(): number {
    return this.s.calendar.year * MINUTES_PER_YEAR + this.s.calendar.minute;
  }
  private get sea(): AtSea | null {
    return 'atSea' in this.s.where ? this.s.where.atSea : null;
  }

  // ── commands ────────────────────────────────────────────────────────────────────────────────────────

  /** Leave the port the ship is in: a sea port puts the ship on its entry cell heading out; a river or estuary port starts the pilot leg. */
  leavePort(): ActionResult {
    if (!('inPort' in this.s.where)) return { ok: false, reason: 'at-sea', label: '船已在海上' };
    const port = requirePort(this.world, this.s.where.inPort);
    const date = worldDate(this.s.calendar);
    let sea: AtSea;
    if (isRiverPort(port)) {
      const leg = riverLeg(this.world, port, this.s.ship.kind);
      if (!leg.ok) return { ok: false, reason: leg.reason, label: leg.reason === 'draft' ? '吃水太深，河道不可通行' : '没有河道数据' };
      const first = pointAlong(leg.path, 0);
      sea = {
        lon: first.at[0], lat: first.at[1], heading: first.bearing, sail: 'furled', mode: 'river', route: null,
        river: { port: port.id, direction: 'out', path: leg.path.map((p) => [p[0], p[1]]), lengthNm: leg.lengthNm, alongNm: 0 },
      };
    } else {
      const at = cellCenter(this.world.grid, port.entry);
      if (!passableAt(this.world, at, date)) return { ok: false, reason: 'ice', label: '港外有海冰' };
      sea = { lon: at[0], lat: at[1], heading: outwardHeading(this.world, port), sail: 'furled', mode: 'sea', river: null, route: null };
    }
    this.s.where = { atSea: sea };
    this.s.zones = { approach: [port.id], entry: [port.id] };
    this.s.prev = { lon: sea.lon, lat: sea.lat, heading: sea.heading };
    this.s.aground = false;
    this.emit({ type: 'departed', minute: this.minute, port: port.id });
    if (sea.mode === 'sea') this.afterMove(cellOf(this.world, [sea.lon, sea.lat]));
    return { ok: true };
  }

  /** Enter a port whose entry zone the ship is in (default: the first such port). River ports start the pilot leg upstream. */
  enterPort(id?: string): ActionResult {
    const sea = this.sea;
    if (!sea || sea.mode !== 'sea') return { ok: false, reason: 'not-at-sea', label: '船不在海上' };
    const here = portsAt(this.world, cellOf(this.world, [sea.lon, sea.lat])).entry;
    const portId = id ?? here[0];
    if (!portId || !here.includes(portId)) return { ok: false, reason: 'not-at-entry', label: '不在港口入口' };
    const port = requirePort(this.world, portId);
    if (isRiverPort(port)) {
      const leg = riverLeg(this.world, port, this.s.ship.kind);
      if (!leg.ok) return { ok: false, reason: leg.reason, label: leg.reason === 'draft' ? '吃水太深，河道不可通行' : '没有河道数据' };
      const path: [number, number][] = [[sea.lon, sea.lat], ...leg.path.slice().reverse().map((p) => [p[0], p[1]] as [number, number])];
      sea.mode = 'river';
      sea.route = null;
      sea.river = { port: port.id, direction: 'in', path, lengthNm: pathLength(path), alongNm: 0 };
      return { ok: true };
    }
    this.dock(port.id);
    return { ok: true };
  }

  /** Engage the autopilot. Refused (with a Chinese label) for undiscovered or unreachable destinations. */
  setCourse(dest: Destination): PlanResult {
    const sea = this.sea;
    if (!sea) return { ok: false, reason: 'in-port' as PlanRefusal, label: '船在港内，请先出航' };
    const from: LonLat = sea.mode === 'river' && sea.river?.direction === 'out'
      ? [sea.river.path[sea.river.path.length - 1][0], sea.river.path[sea.river.path.length - 1][1]] : [sea.lon, sea.lat];
    const plan = planRoute(this.world, this.discovery, from, dest, this.s.ship.kind, worldDate(this.s.calendar));
    if (!plan.ok) return plan;
    sea.route = {
      dest: JSON.parse(JSON.stringify(dest)) as Destination, cells: plan.cells, index: 0,
      plannedAt: this.minute, progressAt: this.minute, side: 0, sideSince: this.minute, plannedNm: plan.distanceNm,
    };
    if (sea.mode === 'sea') sea.sail = 'full';
    this.emit({ type: 'autopilot', minute: this.minute, status: 'engaged' });
    return plan;
  }

  clearCourse(reason = 'manual'): void {
    const sea = this.sea;
    if (!sea?.route) return;
    sea.route = null;
    this.emit({ type: 'autopilot', minute: this.minute, status: 'released', reason });
  }

  /** Set the clock (the port screen keeps its own time and hands it over on departure). */
  setClock(date: { year: number; month: number; day: number; hour?: number; minute?: number }): void {
    this.s.calendar = clockFrom(date);
  }

  /** Update ship crew performance factor (0..1; 0 leaves the ship unable to make way under sail). */
  setCrewFactor(factor: number): void {
    this.s.ship.crewFactor = Math.max(0, Math.min(1, factor));
  }

  /** Upgrade / change ship class at a shipyard without disturbing position or discovery state. */
  setShipKind(kind: ShipKind): void {
    const spec = SHIP_KINDS.find((k) => k.id === kind);
    if (!spec) throw new RangeError(`Unknown ship kind: ${kind}`);
    this.s.ship.kind = kind;
  }

  // ── time ────────────────────────────────────────────────────────────────────────────────────────────

  /** Advance by real seconds. Runs whole ticks; the remainder waits for the next call. Returns this call's events. */
  step(dtSeconds: number, input: StepInput = {}): VoyageEvent[] {
    const scale = input.timeScale ?? 1;
    if (!(dtSeconds >= 0) || !(scale >= 0)) throw new RangeError('step needs dt ≥ 0 and timeScale ≥ 0');
    let pending = this.s.pendingSeconds + dtSeconds * scale;
    const n = Math.floor(pending / REAL_SECONDS_PER_TICK + 1e-6);
    pending -= n * REAL_SECONDS_PER_TICK;
    // The remainder only carries float noise between frame patterns (far below the 1e-6 tick tolerance).
    this.s.pendingSeconds = pending <= 1e-9 ? 0 : pending;
    const events: VoyageEvent[] = [];
    // A sail order takes effect at once (even when this call runs no tick), never lost between frames.
    const sea = this.sea;
    if (sea && input.sail && SAIL_SETTINGS.some((x) => x.id === input.sail)) sea.sail = input.sail;
    const rest = { ...input, sail: undefined };
    for (let i = 0; i < n; i++) events.push(...this.tick(rest));
    events.push(...this.drainEvents());
    return events;
  }

  /** Exactly one fixed tick of SAIL_CONFIG.tickMinutes. In port nothing happens (the port screen owns time). */
  tick(input: StepInput = {}): VoyageEvent[] {
    const sea = this.sea;
    if (!sea) return this.drainEvents();
    this.s.prev = { lon: sea.lon, lat: sea.lat, heading: sea.heading };
    if (input.sail && SAIL_SETTINGS.some((x) => x.id === input.sail)) sea.sail = input.sail;
    if (sea.mode === 'river') this.riverTick(sea, input);
    else this.seaTick(sea, input);
    const before = absoluteDay(this.s.calendar);
    this.s.calendar = addMinutes(this.s.calendar, SAIL_CONFIG.tickMinutes);
    this.s.stats.ticks++;
    if (absoluteDay(this.s.calendar) !== before) {
      const event = { type: 'newDay' as const, minute: this.minute, date: calendarDate(this.s.calendar) };
      this.out.push(event);
      for (const l of this.newDayListeners) l(event, this);
    }
    return this.drainEvents();
  }

  private riverTick(sea: AtSea, input: StepInput) {
    const river = sea.river!;
    const motion = sea.route ? 'ahead' : input.river ?? 'ahead';
    const sign = motion === 'ahead' ? 1 : motion === 'astern' ? -1 : 0;
    const before = river.alongNm;
    river.alongNm = Math.max(0, Math.min(river.lengthNm, river.alongNm + sign * SAIL_CONFIG.riverPilotKn * TICK_HOURS));
    const p = pointAlong(river.path, river.alongNm);
    sea.lon = p.at[0];
    sea.lat = p.at[1];
    sea.heading = p.bearing;
    const moved = Math.abs(river.alongNm - before);
    this.s.stats.riverMinutes += SAIL_CONFIG.tickMinutes;
    this.s.stats.riverNm += moved;
    this.s.last = { ...emptyLast(), speedKn: moved / TICK_HOURS, groundSpeedKn: moved / TICK_HOURS, courseOverGroundDeg: p.bearing };
    this.sightCells(this.discovery.revealAround(cellOf(this.world, p.at)), true);
    if (river.alongNm < river.lengthNm) return;
    if (river.direction === 'in') {
      this.dock(river.port);
      return;
    }
    sea.mode = 'sea';
    sea.river = null;
    if (sea.route) sea.sail = 'full';
    this.emit({ type: 'riverExit', minute: this.minute, port: river.port });
    this.afterMove(cellOf(this.world, p.at));
  }

  private seaTick(sea: AtSea, input: StepInput) {
    const world = this.world;
    const date = worldDate(this.s.calendar);
    const at: LonLat = [sea.lon, sea.lat];
    const wind = shipWind(world, this.s.seed, at, this.s.calendar);
    let helm = Math.max(-1, Math.min(1, input.helm ?? 0));
    if (helm !== 0 && sea.route) this.clearCourse('manual');
    const ap = sea.route;
    if (ap) {
      const off = trackProgress(world, ap, cellOf(world, at), this.minute);
      const cfg = SAIL_CONFIG.autopilot;
      const stalled = this.minute - ap.progressAt >= cfg.stallHours * 60;
      if ((off > cfg.replanOffRouteCells || stalled) && this.minute - ap.plannedAt >= cfg.replanMinMinutes) this.replan(sea, ap, stalled ? 'stalled' : 'off-route');
      const route = sea.route;
      if (route) {
        const r = steer({ world, date, at, kind: this.s.ship.kind, crewFactor: this.s.ship.crewFactor, windFromDeg: wind.fromDeg, force: wind.force, minute: this.minute }, route);
        const maxTurn = SAIL_CONFIG.turnRateDegPerHour * TICK_HOURS;
        const diff = ((r.heading - sea.heading + 540) % 360) - 180;
        helm = Math.max(-1, Math.min(1, diff / maxTurn));
        if (r.turned) {
          if (r.turned === 'tack') this.s.stats.tacks++;
          else this.s.stats.gybes++;
          this.out.push({ type: r.turned, minute: this.minute, heading: r.heading });
        }
      }
    }
    sea.heading = wrap360(sea.heading + helm * SAIL_CONFIG.turnRateDegPerHour * TICK_HOURS);
    const speed = boatSpeed(this.s.ship.kind, sea.heading, wind.fromDeg, wind.force, sea.sail, this.s.ship.crewFactor);
    const current = currentDriftKn(world, at, this.s.calendar);
    const rad = (sea.heading * Math.PI) / 180;
    const eastKn = speed.kn * Math.sin(rad) + current.east;
    const northKn = speed.kn * Math.cos(rad) + current.north;
    const intended = Math.hypot(eastKn, northKn) * TICK_HOURS;
    const move = gateMove(world, at, eastKn * TICK_HOURS, northKn * TICK_HOURS, date);
    sea.lon = move.to[0];
    sea.lat = move.to[1];
    const st = this.s.stats;
    st.seaMinutes += SAIL_CONFIG.tickMinutes;
    st.seaNm += move.movedNm;
    if (move.result === 'slide') st.slideMinutes += SAIL_CONFIG.tickMinutes;
    const aground = intended > 0.01 && (move.result === 'blocked' || (move.result === 'slide' && move.movedNm < SAIL_CONFIG.agroundFraction * intended));
    if (aground) {
      st.agroundMinutes += SAIL_CONFIG.tickMinutes;
      if (!this.s.aground) this.emit({ type: 'aground', minute: this.minute, lon: sea.lon, lat: sea.lat });
    }
    this.s.aground = aground;
    const cog = bearingNm(at, move.to);
    const sog = move.movedNm / TICK_HOURS;
    if (sea.sail !== 'furled' && sog < 0.25) {
      st.stallMinutes += SAIL_CONFIG.tickMinutes;
      st.longestStallMinutes = Math.max(st.longestStallMinutes, st.stallMinutes);
    } else st.stallMinutes = 0;
    this.s.last = {
      speedKn: speed.kn, groundSpeedKn: sog, courseOverGroundDeg: cog.nm > 0 ? cog.bearing : sea.heading,
      windFromDeg: wind.fromDeg, windForce: wind.force, currentEastKn: current.east, currentNorthKn: current.north,
    };
    const prevCell = cellOf(world, at);
    const cell = cellOf(world, move.to);
    if (cell[0] !== prevCell[0] || cell[1] !== prevCell[1]) this.afterMove(cell);
    if (sea.route && atDestination(world, cell, sea.route.dest)) {
      const dest = sea.route.dest;
      sea.route = null;
      sea.sail = 'furled';
      this.emit({ type: 'arrived', minute: this.minute, port: 'port' in dest ? dest.port : null });
    }
  }

  private replan(sea: AtSea, ap: AutopilotState, reason: string) {
    const plan = planRoute(this.world, this.discovery, [sea.lon, sea.lat], ap.dest, this.s.ship.kind, worldDate(this.s.calendar));
    this.s.stats.replans++;
    if (!plan.ok) {
      sea.route = null;
      this.emit({ type: 'autopilot', minute: this.minute, status: 'released', reason: plan.reason });
      return;
    }
    sea.route = { ...ap, cells: plan.cells, index: 0, plannedAt: this.minute, progressAt: this.minute, plannedNm: plan.distanceNm };
    this.emit({ type: 'autopilot', minute: this.minute, status: 'replanned', reason });
  }

  /** Discovery, port zones and sea area after entering a new cell (or being placed). */
  private afterMove(cell: Cell) {
    this.sightCells(this.discovery.revealAround(cell), true);
    // Events fire on entering a zone. leavePort seeds the departure port's membership, so leaving it
    // fires nothing while neighbouring ports' zones still do.
    const here = portsAt(this.world, cell);
    for (const id of here.approach) if (!this.s.zones.approach.includes(id)) this.emit({ type: 'portApproach', minute: this.minute, port: id });
    for (const id of here.entry) if (!this.s.zones.entry.includes(id)) this.emit({ type: 'portEntry', minute: this.minute, port: id });
    this.s.zones = { approach: [...here.approach], entry: [...here.entry] };
    const area = areaAt(this.world, cellCenter(this.world.grid, cell));
    if (area && area.id !== this.s.area) {
      this.s.area = area.id;
      this.emit({ type: 'area', minute: this.minute, area: area.id, label: area.zh });
    }
  }

  private sightCells(cells: readonly Cell[], events: boolean) {
    if (!cells.length) return;
    const sight = portZones(this.world).sight;
    for (const c of cells) {
      const ids = sight.get(c[1] * this.world.grid.width + c[0]);
      if (!ids) continue;
      for (const id of ids) {
        if (this.s.ports[id]) continue;
        this.s.ports[id] = 'sighted';
        if (events) this.emit({ type: 'portSighted', minute: this.minute, port: id });
      }
    }
  }

  private dock(portId: string) {
    const firstVisit = this.s.ports[portId] !== 'visited';
    this.s.ports[portId] = 'visited';
    this.s.where = { inPort: portId };
    this.s.zones = { approach: [], entry: [] };
    this.s.aground = false;
    this.emit({ type: 'docked', minute: this.minute, port: portId, firstVisit });
  }

  private emit(event: VoyageEvent) {
    this.out.push(event);
    if (event.type !== 'newDay' && event.type !== 'tack' && event.type !== 'gybe') {
      this.s.log.push(event as LogEntry);
      if (this.s.log.length > SAIL_CONFIG.logLimit) this.s.log.splice(0, this.s.log.length - SAIL_CONFIG.logLimit);
    }
  }

  /**
   * Events not yet returned. Commands (leavePort, setCourse…) queue their events here; the next step or
   * tick returns them first, or call this right after the command.
   */
  drainEvents(): VoyageEvent[] {
    const e = this.out;
    this.out = [];
    return e;
  }

  // ── output ──────────────────────────────────────────────────────────────────────────────────────────

  view(): VoyageView {
    const sea = this.sea;
    const date = calendarDate(this.s.calendar);
    if (!sea) {
      const port = requirePort(this.world, (this.s.where as { inPort: string }).inPort);
      return {
        where: 'port', port: port.id, lon: port.location[0], lat: port.location[1], heading: 0,
        display: { lon: port.location[0], lat: port.location[1], heading: 0 }, cell: null, sail: 'furled', speed: null,
        last: this.s.last, wind: null, date, daylight: daylightAt(port.location[1], this.s.calendar), area: null,
        autopilot: null, river: null, aground: false, discoveredCells: this.discovery.count,
      };
    }
    const at: LonLat = [sea.lon, sea.lat];
    const alpha = Math.min(1, this.s.pendingSeconds / REAL_SECONDS_PER_TICK);
    const prev = this.s.prev ?? { lon: sea.lon, lat: sea.lat, heading: sea.heading };
    const dLon = ((sea.lon - prev.lon + 540) % 360) - 180;
    const dHead = ((sea.heading - prev.heading + 540) % 360) - 180;
    const wind = sea.mode === 'sea' ? shipWind(this.world, this.s.seed, at, this.s.calendar) : null;
    const area = this.s.area ? this.world.areaNames.find((a) => a.id === this.s.area) ?? null : null;
    return {
      where: sea.mode, port: sea.river?.port ?? null, lon: sea.lon, lat: sea.lat, heading: sea.heading,
      display: {
        lon: ((prev.lon + dLon * alpha + 540) % 360) - 180,
        lat: prev.lat + (sea.lat - prev.lat) * alpha,
        heading: wrap360(prev.heading + dHead * alpha),
      },
      cell: sea.mode === 'sea' ? cellOf(this.world, at) : null,
      sail: sea.sail,
      speed: wind ? boatSpeed(this.s.ship.kind, sea.heading, wind.fromDeg, wind.force, sea.sail, this.s.ship.crewFactor) : null,
      last: this.s.last, wind, date, daylight: daylightAt(sea.lat, this.s.calendar),
      area: area ? { id: area.id, label: area.zh } : null,
      autopilot: sea.route ? { dest: sea.route.dest, routeCells: sea.route.cells.length, index: sea.route.index, side: sea.route.side } : null,
      river: sea.river ? { port: sea.river.port, direction: sea.river.direction, alongNm: sea.river.alongNm, lengthNm: sea.river.lengthNm } : null,
      aground: this.s.aground, discoveredCells: this.discovery.count,
    };
  }
}
