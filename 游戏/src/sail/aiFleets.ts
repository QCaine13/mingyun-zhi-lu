import {
  cellCenter, distanceNm, routeBetween, wrapLongitude, type LonLat, type World, type WorldDate,
} from '../world/index.ts';
import { absoluteDay, addMinutes, clockFrom, MINUTES_PER_DAY, worldDate, type Clock } from './calendar.ts';
import { SAIL_CONFIG, type ShipKind } from './config.ts';
import { bearingNm, passableAt, stepPassable } from './nav.ts';
import { requirePort } from './ports.ts';
import { angleDiff, boatSpeed, shipWind } from './speed.ts';
import { hashInts } from './variation.ts';

export const AI_FLEET_PORT_IDS = [
  'lisbon', 'lagos', 'cadiz', 'ceuta', 'tunis', 'funchal', 'safi', 'las-palmas', 'angra', 'ribeira-grande',
] as const;
const CARGO_ZH = {
  'dried-fish': '咸鱼干', wheat: '小麦', 'rock-salt': '岩盐', cork: '软木', wine: '葡萄酒',
  'olive-oil': '橄榄油', wool: '羊毛', dates: '椰枣', almonds: '扁桃仁', leather: '摩洛哥皮革',
  ceramics: '青釉陶器', linen: '亚麻布', 'cane-sugar': '蔗糖', coral: '红珊瑚', carpet: '柏柏尔挂毯',
  saffron: '藏红花', silverware: '银器',
} as const;

type FleetPort = (typeof AI_FLEET_PORT_IDS)[number];
type CargoGood = keyof typeof CARGO_ZH;
export const AI_FLEET_GOODS: readonly CargoGood[] = Object.keys(CARGO_ZH) as CargoGood[];
export type AiFleetRole = 'merchant-convoy' | 'navy-escort' | 'coastal-coaster' | 'corsair-raider';
export type AiFleetFaction = 'portugal' | 'castile' | 'maghreb' | 'free-merchants' | 'barbary-corsairs';
export type AiFleetStatus = 'sailing' | 'docked' | 'disabled';

export interface AiFleetCargo {
  readonly goodId: CargoGood;
  readonly tons: number;
}

export interface AiFleetState {
  readonly id: string;
  readonly nameZh: string;
  readonly role: AiFleetRole;
  readonly faction: AiFleetFaction;
  readonly shipKind: ShipKind;
  readonly shipCount: number;
  readonly powerScore: number;
  /** The last port links back to the first. legIndex identifies the current departure port. */
  readonly routePortIds: readonly FleetPort[];
  readonly legIndex: number;
  readonly waypointIndex: number;
  /** Distance from the current leg's departure cell, in nautical miles. */
  readonly progressNm: number;
  readonly position: LonLat;
  readonly headingDeg: number;
  readonly speedKn: number;
  readonly status: AiFleetStatus;
  readonly dockedUntilHour: number | null;
  readonly disabledUntilHour: number | null;
  readonly cargo: readonly AiFleetCargo[];
  readonly protectedPortId: FleetPort | null;
}

interface FleetDefinition {
  id: string;
  nameZh: string;
  role: AiFleetRole;
  faction: AiFleetFaction;
  shipKind: ShipKind;
  shipCount: number;
  powerScore: number;
  routePortIds: readonly FleetPort[];
  goods: readonly CargoGood[];
  protectedPortId: FleetPort | null;
}

const FLEET_NETWORK: readonly FleetDefinition[] = [
  {
    id: 'iberian-convoy', nameZh: '伊比利亚糖酒商队', role: 'merchant-convoy', faction: 'portugal',
    shipKind: 'carrack', shipCount: 3, powerScore: 57, routePortIds: ['lisbon', 'lagos', 'cadiz', 'funchal'],
    goods: ['wine', 'cane-sugar', 'cork'], protectedPortId: null,
  },
  {
    id: 'strait-coaster', nameZh: '海峡粮油小船队', role: 'coastal-coaster', faction: 'castile',
    shipKind: 'caravel', shipCount: 2, powerScore: 29, routePortIds: ['lagos', 'cadiz', 'ceuta', 'safi'],
    goods: ['wheat', 'olive-oil', 'almonds'], protectedPortId: null,
  },
  {
    id: 'mediterranean-convoy', nameZh: '西地中海珊瑚商队', role: 'merchant-convoy', faction: 'maghreb',
    shipKind: 'carrack', shipCount: 3, powerScore: 62, routePortIds: ['ceuta', 'tunis'],
    goods: ['coral', 'saffron', 'ceramics'], protectedPortId: null,
  },
  {
    id: 'canary-convoy', nameZh: '加那利蔗糖补给船队', role: 'merchant-convoy', faction: 'free-merchants',
    shipKind: 'caravel', shipCount: 3, powerScore: 47, routePortIds: ['funchal', 'las-palmas', 'safi'],
    goods: ['cane-sugar', 'dried-fish', 'leather'], protectedPortId: null,
  },
  {
    id: 'azores-shuttle', nameZh: '亚速尔往返船队', role: 'coastal-coaster', faction: 'portugal',
    shipKind: 'caravel', shipCount: 2, powerScore: 34, routePortIds: ['lisbon', 'angra', 'funchal'],
    goods: ['wheat', 'wool', 'linen'], protectedPortId: null,
  },
  {
    id: 'cape-verde-convoy', nameZh: '佛得角盐商船队', role: 'merchant-convoy', faction: 'portugal',
    shipKind: 'carrack', shipCount: 3, powerScore: 59, routePortIds: ['las-palmas', 'ribeira-grande', 'funchal'],
    goods: ['rock-salt', 'dried-fish', 'dates'], protectedPortId: null,
  },
  {
    id: 'crown-escort', nameZh: '王室海峡护航舰队', role: 'navy-escort', faction: 'castile',
    shipKind: 'caravel', shipCount: 4, powerScore: 105, routePortIds: ['lisbon', 'cadiz', 'ceuta', 'lagos'],
    goods: ['silverware', 'linen'], protectedPortId: 'ceuta',
  },
  {
    id: 'alboran-corsairs', nameZh: '阿尔沃兰掠帆团', role: 'corsair-raider', faction: 'barbary-corsairs',
    shipKind: 'caravel', shipCount: 3, powerScore: 81, routePortIds: ['ceuta', 'tunis'],
    goods: [], protectedPortId: null,
  },
  {
    id: 'canary-corsairs', nameZh: '加那利外海掠帆团', role: 'corsair-raider', faction: 'barbary-corsairs',
    shipKind: 'caravel', shipCount: 2, powerScore: 64, routePortIds: ['safi', 'las-palmas', 'funchal'],
    goods: [], protectedPortId: null,
  },
];

interface RouteLeg {
  readonly points: readonly LonLat[];
  readonly distances: readonly number[];
  readonly headings: readonly number[];
}

export interface AiFleetSimulation {
  readonly seed: number;
  readonly fleets: readonly AiFleetState[];
  readonly routes: Readonly<Record<string, readonly RouteLeg[]>>;
}

export interface AiFleetSimulationSnapshot {
  readonly format: 1;
  readonly seed: number;
  readonly fleets: readonly AiFleetState[];
}

export interface AiFleetSummary extends AiFleetState {
  readonly originPortId: FleetPort;
  readonly destinationPortId: FleetPort;
}

function routePorts(fleet: Pick<AiFleetState, 'routePortIds' | 'legIndex'>) {
  return {
    originPortId: fleet.routePortIds[fleet.legIndex],
    destinationPortId: fleet.routePortIds[(fleet.legIndex + 1) % fleet.routePortIds.length],
  };
}

function buildRoutes(world: World, fleets: readonly Pick<AiFleetState, 'id' | 'routePortIds'>[]) {
  const legs = new Map<string, RouteLeg>();
  function getLeg(from: FleetPort, to: FleetPort): RouteLeg {
    const key = `${from}:${to}`;
    const cached = legs.get(key);
    if (cached) return cached;
    const route = routeBetween(world, cellCenter(world.grid, requirePort(world, from).entry),
      cellCenter(world.grid, requirePort(world, to).entry));
    if (!route || route.cells.length < 2) throw new Error(`No ocean route from ${from} to ${to}`);
    const points = route.cells.map((cell) => cellCenter(world.grid, cell));
    const distances = [0];
    const headings: number[] = [];
    for (let i = 1; i < points.length; i++) {
      distances.push(distances[i - 1] + distanceNm(points[i - 1], points[i]));
      headings.push(bearingNm(points[i - 1], points[i]).bearing);
    }
    const leg = { points, distances, headings };
    legs.set(key, leg);
    return leg;
  }

  return Object.fromEntries(fleets.map(({ id, routePortIds }) => [
    id, routePortIds.map((from, i) => getLeg(from, routePortIds[(i + 1) % routePortIds.length])),
  ]));
}

function fleetHash(id: string): number {
  let key = 0;
  for (let i = 0; i < id.length; i++) key = Math.imul(key, 31) + id.charCodeAt(i) | 0;
  return key;
}

function locate(leg: RouteLeg, progressNm: number, waypointIndex: number) {
  const from = leg.points[waypointIndex];
  const to = leg.points[waypointIndex + 1];
  const start = leg.distances[waypointIndex];
  if (progressNm === start) return from;
  const part = (progressNm - start) / (leg.distances[waypointIndex + 1] - start);
  return [
    wrapLongitude(from[0] + wrapLongitude(to[0] - from[0]) * part),
    from[1] + (to[1] - from[1]) * part,
  ] as const;
}

function absoluteMinute(clock: Clock): number {
  return absoluteDay(clock) * MINUTES_PER_DAY + clock.minute % MINUTES_PER_DAY;
}

function cruiseSpeed(world: World, seed: number, fleet: AiFleetState, leg: RouteLeg, clock: Clock): number {
  const at = leg.points[fleet.waypointIndex];
  const heading = leg.headings[fleet.waypointIndex];
  const wind = shipWind(world, seed, at, clock);
  const crewFactor = fleet.role === 'merchant-convoy' ? 0.84 : 0.95;
  const direct = boatSpeed(fleet.shipKind, heading, wind.fromDeg, wind.force, 'full', crewFactor);
  const tackAngle = fleet.shipKind === 'caravel' ? 62 : 70;
  const relative = Math.abs(angleDiff(wind.fromDeg, heading));
  if (relative >= tackAngle) return direct.kn;
  // Project two close-reaching tacks onto the shipping lane without sailing outside its sea cells.
  const tack = boatSpeed(fleet.shipKind, wind.fromDeg + tackAngle, wind.fromDeg, wind.force, 'full', crewFactor);
  return Math.max(direct.kn, tack.kn * Math.cos(tackAngle * Math.PI / 180) / Math.cos(relative * Math.PI / 180));
}

function ensureOpenPosition(world: World, fleet: AiFleetState, leg: RouteLeg, date: WorldDate): AiFleetState {
  if (passableAt(world, fleet.position, date)) return fleet;
  let nearest = -1;
  let gap = Infinity;
  // A weather closure may cover the exact position. Hold at the nearest open waypoint on the same leg.
  for (let i = 0; i < leg.headings.length; i++) {
    const distance = Math.abs(fleet.progressNm - leg.distances[i]);
    if (distance < gap && passableAt(world, leg.points[i], date)) {
      nearest = i;
      gap = distance;
    }
  }
  if (nearest === -1) throw new Error(`No open waypoint on ${fleet.id}'s current corridor`);
  return {
    ...fleet, waypointIndex: nearest, progressNm: leg.distances[nearest],
    position: leg.points[nearest], headingDeg: leg.headings[nearest], speedKn: 0,
  };
}

export function createAiFleetSimulation(
  world: World, options: { seed?: number; startClock?: Clock } = {},
): AiFleetSimulation {
  const seed = (options.seed ?? 1) >>> 0;
  const startClock = options.startClock ?? clockFrom(SAIL_CONFIG.start);
  const date = worldDate(startClock);
  const day = absoluteDay(startClock);
  const routes = buildRoutes(world, FLEET_NETWORK);
  const fleets = FLEET_NETWORK.map(({ goods, ...def }): AiFleetState => {
    const key = fleetHash(def.id);
    const legIndex = hashInts(seed, key, day, 0) % def.routePortIds.length;
    const leg = routes[def.id][legIndex];
    const progressNm = leg.distances.at(-1)! * (0.18 + (hashInts(seed, key, day, 1) / 2 ** 32) * 0.64);
    const waypointIndex = leg.distances.findIndex((distance) => distance > progressNm) - 1;
    const fleet: AiFleetState = {
      ...def, routePortIds: [...def.routePortIds], legIndex, waypointIndex, progressNm,
      position: locate(leg, progressNm, waypointIndex), headingDeg: leg.headings[waypointIndex], speedKn: 0,
      status: 'sailing', dockedUntilHour: null, disabledUntilHour: null,
      cargo: goods.map((goodId, i) => ({ goodId, tons: 4 + (hashInts(seed, key, i, 2) % 11) + def.shipCount * 2 })),
    };
    const safe = ensureOpenPosition(world, fleet, leg, date);
    return { ...safe, speedKn: cruiseSpeed(world, seed, safe, leg, startClock) };
  });
  return { seed, fleets, routes };
}

function releaseFleet(fleet: AiFleetState, minute: number): AiFleetState {
  const until = fleet.disabledUntilHour ?? fleet.dockedUntilHour;
  return fleet.status !== 'sailing' && until !== null && minute >= until * 60
    ? { ...fleet, status: 'sailing', disabledUntilHour: null, dockedUntilHour: null }
    : fleet;
}

function sailFleet(
  fleet: AiFleetState, legs: readonly RouteLeg[], world: World, seed: number,
  clock: Clock, end: number, start: number,
): AiFleetState {
  let time = start;
  while (time < end) {
    fleet = releaseFleet(fleet, time);
    if (fleet.status !== 'sailing') {
      const resume = (fleet.disabledUntilHour ?? fleet.dockedUntilHour ?? Infinity) * 60;
      time = Math.min(end, resume);
      continue;
    }

    const sampledAt = Math.floor(time / 60) * 60;
    const sampleClock = addMinutes(clock, sampledAt - end);
    const date = worldDate(sampleClock);
    const leg = legs[fleet.legIndex];
    fleet = ensureOpenPosition(world, fleet, leg, date);
    const i = fleet.waypointIndex;
    const nextPoint = leg.points[i + 1];
    const nextSample = Math.min(end, sampledAt + 60);
    if (!stepPassable(world, fleet.position, nextPoint, date)) {
      fleet = { ...fleet, speedKn: 0 };
      time = nextSample;
      continue;
    }

    const speedKn = cruiseSpeed(world, seed, fleet, leg, sampleClock);
    const arrival = time + (leg.distances[i + 1] - fleet.progressNm) / speedKn * 60;
    if (arrival > nextSample) {
      const progressNm = fleet.progressNm + (nextSample - time) * speedKn / 60;
      fleet = { ...fleet, progressNm, position: locate(leg, progressNm, i), headingDeg: leg.headings[i], speedKn };
      time = nextSample;
    } else if (i + 1 < leg.headings.length) {
      fleet = {
        ...fleet, waypointIndex: i + 1, progressNm: leg.distances[i + 1],
        position: nextPoint, headingDeg: leg.headings[i + 1], speedKn,
      };
      time = arrival;
    } else {
      const dockingHours = 5 + hashInts(seed, fleetHash(fleet.id), fleet.legIndex, Math.floor(arrival / MINUTES_PER_DAY)) % 8;
      const legIndex = (fleet.legIndex + 1) % legs.length;
      fleet = {
        ...fleet, legIndex, waypointIndex: 0, progressNm: 0, position: nextPoint, headingDeg: legs[legIndex].headings[0],
        speedKn: 0, status: 'docked', dockedUntilHour: arrival / 60 + dockingHours,
      };
      time = arrival;
    }
  }
  const leg = legs[fleet.legIndex];
  const date = worldDate(clock);
  fleet = ensureOpenPosition(world, releaseFleet(fleet, end), leg, date);
  const speedKn = fleet.status === 'sailing' && stepPassable(world, fleet.position, leg.points[fleet.waypointIndex + 1], date)
    ? cruiseSpeed(world, seed, fleet, leg, addMinutes(clock, Math.floor(end / 60) * 60 - end)) : 0;
  return { ...fleet, speedKn };
}

/** Advance the interval ending at clock. Wind is sampled on game-hour boundaries and route waypoints. */
export function stepAiFleets(sim: AiFleetSimulation, world: World, clock: Clock, elapsedMinutes: number): AiFleetSimulation {
  const end = absoluteMinute(clock);
  const start = end - elapsedMinutes;
  if (!Number.isFinite(elapsedMinutes) || elapsedMinutes < 0 || !Number.isSafeInteger(Math.floor(end)) || !Number.isSafeInteger(Math.floor(start))) {
    throw new RangeError('Invalid AI fleet step interval');
  }
  return {
    ...sim, fleets: sim.fleets.map((fleet) => sailFleet(fleet, sim.routes[fleet.id], world, sim.seed, clock, end, start)),
  };
}

function cloneFleet(fleet: AiFleetState): AiFleetState {
  return { ...fleet, routePortIds: [...fleet.routePortIds], cargo: fleet.cargo.map((item) => ({ ...item })), position: [...fleet.position] };
}

export function inspectAiFleet(sim: AiFleetSimulation, fleetId: string): AiFleetSummary | null {
  const fleet = sim.fleets.find(({ id }) => id === fleetId);
  return fleet ? { ...cloneFleet(fleet), ...routePorts(fleet) } : null;
}

export interface HailMerchantResult {
  readonly fleetId: string;
  readonly cargo: readonly AiFleetCargo[];
  readonly rumor: {
    readonly portId: FleetPort;
    readonly goodId: CargoGood;
    readonly trend: 'surge' | 'glut';
    readonly expectedMultiplier: number;
    readonly validDays: number;
    readonly rumorZh: string;
  };
}

export function hailMerchantFleet(sim: AiFleetSimulation, fleetId: string, clock: Clock, seed = sim.seed): HailMerchantResult | null {
  const fleet = inspectAiFleet(sim, fleetId);
  if (!fleet || fleet.role === 'corsair-raider' || fleet.status !== 'sailing' || fleet.cargo.length === 0) return null;
  const portId = fleet.destinationPortId;
  const roll = hashInts(seed, fleetHash(fleetId), fleet.legIndex, absoluteDay(clock), 3);
  const goodId = fleet.cargo[roll % fleet.cargo.length].goodId;
  const trend = roll % 2 === 0 ? 'surge' : 'glut';
  const expectedMultiplier = trend === 'surge' ? (112 + ((roll >>> 8) % 14)) / 100 : (76 + ((roll >>> 8) % 13)) / 100;
  return {
    fleetId, cargo: fleet.cargo,
    rumor: {
      portId, goodId, trend, expectedMultiplier, validDays: 3 + ((roll >>> 16) % 5),
      rumorZh: trend === 'surge' ? `「${fleet.nameZh}」的船长说，下一港的${CARGO_ZH[goodId]}快卖空了。`
        : `「${fleet.nameZh}」的船长说，几支船队将把${CARGO_ZH[goodId]}带到下一港。`,
    },
  };
}

interface DisruptionFields {
  readonly portId: FleetPort;
  readonly multiplier: number;
  readonly durationDays: number;
  readonly faction: AiFleetFaction;
  readonly reputationDelta: number;
  readonly summaryZh: string;
}

export type AiFleetDisruptionEffect = DisruptionFields & (
  | { readonly kind: 'price-surge'; readonly goodId: CargoGood }
  | { readonly kind: 'lane-secured'; readonly goodId: null }
);

export function disruptAiFleet(
  sim: AiFleetSimulation, fleetId: string, outcome: 'captured' | 'sunk' | 'repelled', clock: Clock,
): { sim: AiFleetSimulation; effect: AiFleetDisruptionEffect | null } {
  const fleet = inspectAiFleet(sim, fleetId);
  if (!fleet || fleet.status === 'disabled' || (outcome === 'repelled' && fleet.role !== 'corsair-raider')) return { sim, effect: null };
  const roll = hashInts(sim.seed, fleetHash(fleetId), absoluteDay(clock), 4);
  const cooldownDays = outcome === 'repelled' ? 14 : 14 + (roll % 8);
  const disabledUntilHour = absoluteMinute(clock) / 60 + cooldownDays * 24;
  const updated: AiFleetSimulation = {
    ...sim, fleets: sim.fleets.map((ship) => ship.id === fleetId
      ? { ...ship, status: 'disabled', speedKn: 0, dockedUntilHour: null, disabledUntilHour } : ship),
  };
  if (fleet.role === 'corsair-raider') {
    return {
      sim: updated, effect: {
        kind: 'lane-secured', portId: fleet.destinationPortId, goodId: null, multiplier: 1, durationDays: 14,
        faction: fleet.faction, reputationDelta: 6, summaryZh: `「${fleet.nameZh}」已退出航路，商船可暂时安心通行。`,
      },
    };
  }
  if ((fleet.role === 'merchant-convoy' || fleet.role === 'coastal-coaster') && fleet.cargo.length > 0) {
    const item = fleet.cargo[roll % fleet.cargo.length];
    return {
      sim: updated, effect: {
        kind: 'price-surge', portId: fleet.destinationPortId, goodId: item.goodId,
        multiplier: (125 + ((roll >>> 8) % 31)) / 100, durationDays: 10 + ((roll >>> 16) % 12),
        faction: fleet.faction, reputationDelta: -6, summaryZh: `「${fleet.nameZh}」未能抵达，目的港的${CARGO_ZH[item.goodId]}货源短缺。`,
      },
    };
  }
  return { sim: updated, effect: null };
}

export function serializeAiFleets(sim: AiFleetSimulation): AiFleetSimulationSnapshot {
  return { format: 1, seed: sim.seed, fleets: sim.fleets.map(cloneFleet) };
}

export function restoreAiFleets(world: World, snapshot: AiFleetSimulationSnapshot): AiFleetSimulation {
  if (!snapshot || snapshot.format !== 1 || !Number.isSafeInteger(snapshot.seed) || !Array.isArray(snapshot.fleets)) {
    throw new RangeError('Invalid AI fleet snapshot');
  }
  const ids = new Set<string>();
  for (const fleet of snapshot.fleets) {
    if (!fleet?.id || ids.has(fleet.id) || !Array.isArray(fleet.routePortIds) || fleet.routePortIds.length < 2
      || fleet.routePortIds.some((id: FleetPort) => !AI_FLEET_PORT_IDS.includes(id))) {
      throw new RangeError('Invalid fleet identity or route');
    }
    ids.add(fleet.id);
  }
  const fleets = snapshot.fleets.map(cloneFleet);
  const routes = buildRoutes(world, fleets);
  for (const fleet of fleets) {
    const leg = routes[fleet.id][fleet.legIndex];
    const i = fleet.waypointIndex;
    const validStatus = (fleet.status === 'sailing' && fleet.dockedUntilHour === null && fleet.disabledUntilHour === null)
      || (fleet.status === 'docked' && Number.isFinite(fleet.dockedUntilHour) && fleet.disabledUntilHour === null)
      || (fleet.status === 'disabled' && Number.isFinite(fleet.disabledUntilHour) && fleet.dockedUntilHour === null);
    if (!validStatus || !Number.isInteger(fleet.legIndex) || !leg || !Number.isInteger(i)
      || i < 0 || i >= leg.headings.length || !Number.isFinite(fleet.progressNm)
      || fleet.progressNm < leg.distances[i] || fleet.progressNm > leg.distances[i + 1]
      || !passableAt(world, fleet.position, null)
      || distanceNm(fleet.position, locate(leg, fleet.progressNm, i)) > 0.00001) {
      throw new RangeError(`Invalid position for AI fleet ${fleet.id}`);
    }
  }
  return { seed: snapshot.seed, fleets, routes };
}
