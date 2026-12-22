import {
  AI_FLEET_GOODS, AI_FLEET_PORT_IDS, restoreAiFleets, serializeAiFleets,
  type AiFleetDisruptionEffect, type AiFleetSimulation, type AiFleetSimulationSnapshot, type HailMerchantResult,
} from '../sail/aiFleets.ts';
import { createEncounterTracker, type EncounterTracker, type SeaEncounterKind } from '../sail/encounters.ts';
import {
  evaluateCrewHealthRisk, type CoastalForageOutcome, type CrewHealthAssessment, type SeaHazardKind, type StormActionOutcome,
} from '../sail/hazards.ts';
import type { World } from '../world/index.ts';
import { occupiedHold, shipHoldCapacity, syncFlagship } from './fleet.ts';
import { getOfficerBonuses } from './officers.ts';
import { recordSeaMarketShock, type PlayState, type SeaTradeRumor } from './playerState.ts';
import { addPortTrust, getPortDevelopment, isPlayablePort } from './ports.ts';
import { reducePlay, type PlayReduction } from './reducer.ts';

const CARGO_GOODS = new Set<string>(AI_FLEET_GOODS);
const FLEET_PORTS = new Set<string>(AI_FLEET_PORT_IDS);

const percent = (value: number) => Math.max(0, Math.min(100, value));
const roundStore = (value: number) => Math.round(value * 100) / 100;
const nonnegativeInteger = (value: number) => Math.max(0, Math.round(value));
const isGameDay = (day: number) => Number.isSafeInteger(day) && day >= 0;

function lastDay(day: number, duration: number): number | null {
  const end = day + (duration - 1);
  return isGameDay(day) && Number.isSafeInteger(duration) && duration >= 1 && Number.isSafeInteger(end) ? end : null;
}

export function recordMerchantHail(state: PlayState, hail: HailMerchantResult, currentDay: number): PlayReduction {
  const day = Math.floor(currentDay);
  const { portId, goodId, trend, expectedMultiplier, validDays, rumorZh } = hail.rumor;
  const expiresDay = lastDay(day, validDays);
  if (expiresDay === null || !isPlayablePort(portId) || !CARGO_GOODS.has(goodId) || !hail.fleetId
    || (trend !== 'surge' && trend !== 'glut') || !Number.isFinite(expectedMultiplier) || expectedMultiplier <= 0) {
    return { ok: false, reason: '无效的海上商情。' };
  }

  const id = JSON.stringify([hail.fleetId, portId, goodId]);
  const record: SeaTradeRumor = { id, fleetId: hail.fleetId, portId, goodId, trend, expectedMultiplier, expiresDay, rumorZh };
  const previous = Array.isArray(state.seaTradeRumors) ? state.seaTradeRumors : [];
  const active = previous.filter((rumor) => Number.isSafeInteger(rumor?.expiresDay) && rumor.expiresDay >= day);
  const stored = active.find((rumor) => rumor.id === id);
  const otherRumors = active.filter((rumor) => rumor.id !== id);
  const repeat = stored?.expiresDay === expiresDay && stored.trend === trend
    && stored.expectedMultiplier === expectedMultiplier && stored.rumorZh === rumorZh;
  const message = `海上传闻：${rumorZh}`;
  if (repeat && otherRumors.length + 1 === previous.length) {
    return { ok: true, message, state };
  }
  return reducePlay(state, message, (next) => {
    next.seaTradeRumors = [...otherRumors.map((rumor) => ({ ...rumor })), record];
  }, repeat ? undefined : day);
}

function adjustPortTrust(state: PlayState, portId: string, delta: number): void {
  if (delta > 0) {
    addPortTrust(state, portId, delta);
  } else if (delta < 0) {
    // The existing trust reward helper only accepts gains. Keep local investment intact on a loss.
    const port = getPortDevelopment(state, portId);
    if (port.trust > 0) state.portDevelopment[portId] = { ...port, trust: Math.max(0, port.trust + delta) };
  }
}

export function applyFleetDisruptionToPlayState(
  state: PlayState, effect: AiFleetDisruptionEffect | null, currentDay: number,
): PlayReduction {
  if (effect === null) return { ok: true, message: '', state };
  const day = Math.floor(currentDay);
  const endDay = lastDay(day, effect.durationDays);
  if (endDay === null || !isPlayablePort(effect.portId) || !Number.isSafeInteger(effect.reputationDelta)) {
    return { ok: false, reason: '无效的航路扰动。' };
  }
  if (effect.kind === 'lane-secured') {
    return reducePlay(state, effect.summaryZh, (next) => {
      adjustPortTrust(next, effect.portId, effect.reputationDelta);
      next.fame.adventure += 15;
    }, day);
  }
  if (!CARGO_GOODS.has(effect.goodId) || !Number.isFinite(effect.multiplier) || effect.multiplier <= 1) {
    return { ok: false, reason: '无效的断供涨价。' };
  }

  const { portId, goodId, multiplier, summaryZh } = effect;
  const id = JSON.stringify([portId, goodId, day, endDay, multiplier, effect.faction, effect.reputationDelta, summaryZh]);
  if (Array.isArray(state.seaMarketShocks) && state.seaMarketShocks.some((shock) => shock?.id === id)) {
    return { ok: true, message: summaryZh, state };
  }
  return reducePlay(state, summaryZh, (next) => {
    recordSeaMarketShock(next, { id, portId, goodId, multiplier, startDay: day, endDay, reasonZh: summaryZh });
    adjustPortTrust(next, portId, effect.reputationDelta);
  }, day);
}

export function applyStormOutcomeToPlayState(state: PlayState, outcome: StormActionOutcome, currentDay: number): PlayReduction {
  const { hullDamage, crewInjury, moraleDelta, supplyLossPct, logZh } = outcome;
  if (![hullDamage, crewInjury, moraleDelta, supplyLossPct].every(Number.isFinite) || !isGameDay(Math.floor(currentDay))) {
    return { ok: false, reason: '无效的暴风结算。' };
  }
  return reducePlay(state, logZh, (next) => {
    const ship = next.ship;
    ship.hull = Math.max(1, Math.round(ship.hull) - nonnegativeInteger(hullDamage));
    ship.crew = Math.max(1, Math.round(ship.crew) - nonnegativeInteger(crewInjury));
    const supplyFraction = 1 - percent(supplyLossPct) / 100;
    ship.food = roundStore(Math.max(0, ship.food) * supplyFraction);
    ship.water = roundStore(Math.max(0, ship.water) * supplyFraction);
    next.morale = roundStore(percent(next.morale + moraleDelta));
    syncFlagship(next);
  }, currentDay);
}

export function evaluatePlayCrewHealth(state: PlayState, hazardKind: SeaHazardKind): CrewHealthAssessment {
  // A balanced provision load reserves half the hold for each resource.
  const provisionCapacity = Math.max(1, shipHoldCapacity(state.ship) / 2);
  const medicalRelief = Math.max(0, Math.min(1, getOfficerBonuses(state, state.flagshipId).medicalRelief / 6));
  return evaluateCrewHealthRisk({
    daysAtSea: state.daysAtSea,
    waterPct: percent(state.ship.water * 100 / provisionCapacity),
    foodPct: percent(state.ship.food * 100 / provisionCapacity),
    morale: state.morale,
    medicalRelief,
    hazardKind,
  });
}

/** Apply the health cost of a day already accounted for by the daily sailing/provision settlement. */
export function applyCrewHealthDayToPlayState(state: PlayState, hazardKind: SeaHazardKind, currentDay: number): PlayReduction {
  if (!isGameDay(Math.floor(currentDay))) return { ok: false, reason: '无效的航海日。' };
  const assessment = evaluatePlayCrewHealth(state, hazardKind);
  const message = assessment.warningZh
    ?? (assessment.crewSickDelta > 0 ? '例行检查发现少量不适，留意水粮和休息。' : '船员健康状况稳定。');
  return reducePlay(state, message, (next) => {
    next.crewHealth = Math.max(1, roundStore(percent(next.crewHealth - assessment.crewSickDelta)));
    next.morale = roundStore(percent(next.morale - assessment.moralePenalty));
  }, currentDay);
}

export function applyCoastalForageToPlayState(state: PlayState, outcome: CoastalForageOutcome, currentDay: number): PlayReduction {
  if (!outcome.ok) return { ok: false, reason: outcome.logZh };
  const { waterRestoredPct, foodRestoredPct, timberHullRepaired, logZh } = outcome;
  if (![waterRestoredPct, foodRestoredPct, timberHullRepaired].every(Number.isFinite)
    || !isGameDay(Math.floor(currentDay))) return { ok: false, reason: '无效的近岸采集结果。' };

  return reducePlay(state, logZh, (next) => {
    const ship = next.ship;
    const capacity = shipHoldCapacity(ship);
    // Reserve space in hundredths, the same precision used by the provision settlement.
    const occupied = occupiedHold(ship) * 100;
    const free = Math.max(0, Math.floor(capacity * 100) - Math.ceil(occupied - occupied * Number.EPSILON));
    const wantedWater = Math.floor(capacity * percent(waterRestoredPct));
    const wantedFood = Math.floor(capacity * percent(foodRestoredPct));
    const wanted = wantedWater + wantedFood;
    const loaded = Math.min(free, wanted);
    const water = wanted > 0 ? Math.round(loaded * wantedWater / wanted) : 0;
    const food = loaded - water;
    const { water: initialWater, food: initialFood } = ship;
    ship.water = initialWater + water / 100;
    ship.food = initialFood + food / 100;
    // A non-cent cargo quantity can leave less than one hundredth available.
    if (loaded > 0 && occupiedHold(ship) > capacity) {
      if (food > 0) ship.food = initialFood + (food - 1) / 100;
      else ship.water = initialWater + (water - 1) / 100;
    }
    ship.hull = Math.min(ship.maxHull, ship.hull + nonnegativeInteger(timberHullRepaired));
    syncFlagship(next);
  }, currentDay);
}

export const SEA_BUNDLE_VERSION = 1;

export interface SeaEcosystemBundle {
  readonly version: typeof SEA_BUNDLE_VERSION;
  readonly aiFleets: AiFleetSimulationSnapshot;
  readonly encounters: EncounterTracker;
}

export function serializeSeaEcosystemBundle(sim: AiFleetSimulation, tracker: EncounterTracker): SeaEcosystemBundle {
  return {
    version: SEA_BUNDLE_VERSION,
    aiFleets: serializeAiFleets(sim),
    encounters: {
      lastGlobalHour: tracker.lastGlobalHour,
      lastByKindHour: { ...tracker.lastByKindHour },
      cooldownUntilBySourceId: { ...tracker.cooldownUntilBySourceId },
      consumedClueIds: [...tracker.consumedClueIds],
    },
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

const ENCOUNTER_KINDS: readonly SeaEncounterKind[] = ['hail-merchant', 'pirate-ambush', 'storm-front', 'floating-clue', 'coastal-forage'];
const FLEET_ROLES = ['merchant-convoy', 'navy-escort', 'coastal-coaster', 'corsair-raider'];
const FLEET_FACTIONS = ['portugal', 'castile', 'maghreb', 'free-merchants', 'barbary-corsairs'];

function isHour(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(Math.floor(value));
}

function restoreTracker(raw: unknown): EncounterTracker {
  const fallback = createEncounterTracker();
  const tracker = asRecord(raw);
  if (!tracker) return fallback;
  const kindHours = asRecord(tracker.lastByKindHour);
  const lastByKindHour: Partial<Record<SeaEncounterKind, number>> = {};
  for (const kind of ENCOUNTER_KINDS) {
    const hour = kindHours?.[kind];
    if (isHour(hour)) lastByKindHour[kind] = hour;
  }
  const cooldowns = Object.entries(asRecord(tracker.cooldownUntilBySourceId) ?? {})
    .flatMap(([id, hour]) => id !== '' && isHour(hour) ? [[id, hour] as const] : []);
  const clues = Array.isArray(tracker.consumedClueIds)
    ? tracker.consumedClueIds.filter((id): id is string => typeof id === 'string' && id.length > 0) : [];
  return {
    lastGlobalHour: isHour(tracker.lastGlobalHour) ? tracker.lastGlobalHour : fallback.lastGlobalHour,
    lastByKindHour,
    cooldownUntilBySourceId: Object.fromEntries(cooldowns),
    consumedClueIds: [...new Set(clues)],
  };
}

function isFleetCargo(raw: unknown): boolean {
  const item = asRecord(raw);
  return !!item && typeof item.goodId === 'string' && CARGO_GOODS.has(item.goodId)
    && typeof item.tons === 'number' && Number.isFinite(item.tons) && item.tons > 0;
}

/** Validate the data used after restore. The sail engine validates route membership, deadlines and position. */
function isFleetRecord(raw: unknown): boolean {
  const fleet = asRecord(raw);
  return !!fleet && typeof fleet.id === 'string' && fleet.id.length > 0 && typeof fleet.nameZh === 'string'
    && typeof fleet.role === 'string' && FLEET_ROLES.includes(fleet.role)
    && typeof fleet.faction === 'string' && FLEET_FACTIONS.includes(fleet.faction)
    && (fleet.shipKind === 'caravel' || fleet.shipKind === 'carrack')
    && typeof fleet.shipCount === 'number' && Number.isSafeInteger(fleet.shipCount) && fleet.shipCount > 0
    && typeof fleet.powerScore === 'number' && Number.isFinite(fleet.powerScore) && fleet.powerScore >= 0
    && typeof fleet.speedKn === 'number' && Number.isFinite(fleet.speedKn) && fleet.speedKn >= 0 && Number.isFinite(fleet.headingDeg)
    && Array.isArray(fleet.position) && fleet.position.length === 2 && fleet.position.every(Number.isFinite)
    && Array.isArray(fleet.cargo) && fleet.cargo.every(isFleetCargo)
    && (fleet.protectedPortId === null || (typeof fleet.protectedPortId === 'string' && FLEET_PORTS.has(fleet.protectedPortId)));
}

function restoreSimulation(world: World, raw: unknown): AiFleetSimulation | null {
  const snapshot = asRecord(raw);
  if (!snapshot || !Array.isArray(snapshot.fleets) || !snapshot.fleets.every(isFleetRecord)) return null;
  try {
    return restoreAiFleets(world, snapshot as unknown as AiFleetSimulationSnapshot);
  } catch {
    return null;
  }
}

/** Missing fleet data is returned as null so the caller can spawn fleets at the voyage's saved seed and clock. */
export function restoreSeaEcosystemBundle(world: World, raw: unknown): { sim: AiFleetSimulation | null; tracker: EncounterTracker } {
  try {
    const bundle = asRecord(typeof raw === 'string' ? JSON.parse(raw) : raw);
    if (bundle?.version === SEA_BUNDLE_VERSION) {
      return { sim: restoreSimulation(world, bundle.aiFleets), tracker: restoreTracker(bundle.encounters) };
    }
  } catch {
    // Corrupt JSON or unreadable saved data can be treated like a save with no ecosystem bundle.
  }
  return { sim: null, tracker: createEncounterTracker() };
}
