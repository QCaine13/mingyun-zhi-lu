import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadWorld } from '../tools/world/load.ts';
import {
  getActiveMarketEvents, getActiveSeaMarketShocks, getActiveSeaTradeRumors, getMarketHistory,
  MARKET_TUNING, previewTradeQuote, unitPrices,
} from '../src/play/market.ts';
import { assignOfficerPost, equipItem, recruitOfficer } from '../src/play/officers.ts';
import { buyTradeGood, createInitialPlayState, sellTradeGood, usedHold, type PlayState } from '../src/play/playerState.ts';
import { getPortDevelopment } from '../src/play/ports.ts';
import type { PlayReduction } from '../src/play/reducer.ts';
import {
  applyCoastalForageToPlayState, applyCrewHealthDayToPlayState, applyFleetDisruptionToPlayState, applyStormOutcomeToPlayState,
  evaluatePlayCrewHealth, recordMerchantHail, restoreSeaEcosystemBundle, SEA_BUNDLE_VERSION, serializeSeaEcosystemBundle,
} from '../src/play/seaBridge.ts';
import { createAiFleetSimulation, disruptAiFleet, hailMerchantFleet, stepAiFleets, type AiFleetDisruptionEffect } from '../src/sail/aiFleets.ts';
import { addMinutes, clockFrom, MINUTES_PER_DAY } from '../src/sail/calendar.ts';
import { createEncounterTracker, markEncounterResolved } from '../src/sail/encounters.ts';
import { executeCoastalForage, resolveStormAction, sampleSeaCondition } from '../src/sail/hazards.ts';
import { cellCenter } from '../src/world/index.ts';

const { world } = loadWorld();
const seed = 42;
const start = clockFrom({ year: 1550, month: 3, day: 15, hour: 6 });
const sim = createAiFleetSimulation(world, { seed, startClock: start });

function next(result: PlayReduction): PlayState {
  if (!result.ok) assert.fail(result.reason);
  return result.state;
}

const disruption = disruptAiFleet(sim, 'cape-verde-convoy', 'sunk', start).effect;
assert.ok(disruption?.kind === 'price-surge');

test('hailing a real merchant writes one immutable rumor per fleet, destination and good and prunes expired rumors', () => {
  const hail = hailMerchantFleet(sim, 'iberian-convoy', start);
  const other = hailMerchantFleet(sim, 'cape-verde-convoy', start);
  assert.ok(hail && other);
  const initial = createInitialPlayState(seed);
  const result = next(recordMerchantHail(initial, hail, 4.75));
  const [rumor] = getActiveSeaTradeRumors(result, 4, hail.rumor.portId);
  assert.equal(rumor.fleetId, hail.fleetId);
  assert.equal(rumor.goodId, hail.rumor.goodId);
  assert.equal(rumor.trend, hail.rumor.trend);
  assert.equal(rumor.expectedMultiplier, hail.rumor.expectedMultiplier);
  assert.equal(rumor.expiresDay, 4 + hail.rumor.validDays - 1);
  assert.equal(result.log.at(-1)?.day, 4);
  assert.ok(result.log.at(-1)?.text.includes(hail.rumor.rumorZh));
  assert.deepEqual(initial.seaTradeRumors, []);
  assert.equal(initial.log.length, 1);

  const repeated = next(recordMerchantHail(result, hail, 4));
  assert.equal(repeated, result);
  const updated = next(recordMerchantHail(repeated, hail, 5));
  assert.equal(getActiveSeaTradeRumors(updated, 5).length, 1);
  assert.equal(getActiveSeaTradeRumors(updated, 5)[0].expiresDay, rumor.expiresDay + 1);
  assert.deepEqual(getActiveSeaTradeRumors(updated, rumor.expiresDay + 2), []);
  assert.deepEqual(getActiveSeaTradeRumors(updated, 5, 'constructor'), []);
  const later = next(recordMerchantHail(updated, other, rumor.expiresDay + 2));
  assert.deepEqual(later.seaTradeRumors?.map(({ fleetId }) => fleetId), [other.fleetId]);
  assert.equal(recordMerchantHail(initial, { ...hail, rumor: { ...hail.rumor, validDays: 0 } }, 4).ok, false);
});

test('a disrupted real convoy raises both quote sides at its destination and normal pricing returns after expiry', () => {
  const { portId, goodId, durationDays, multiplier } = disruption;
  const day = 7;
  const last = day + durationDays - 1;
  const initial = createInitialPlayState(seed);
  const affected = next(applyFleetDisruptionToPlayState(initial, disruption, day));
  const baseline = previewTradeQuote(initial, portId, goodId, 'buy', 4, day)!;
  const newQuote = previewTradeQuote(affected, portId, goodId, 'buy', 4, day)!;
  assert.ok(Math.abs(newQuote.reference - baseline.reference * multiplier) < 1e-9);
  assert.ok(newQuote.totalPrice > baseline.totalPrice);
  const oldSell = previewTradeQuote(initial, portId, goodId, 'sell', 4, day)!;
  const newSell = previewTradeQuote(affected, portId, goodId, 'sell', 4, day)!;
  assert.ok(newSell.totalPrice > oldSell.totalPrice);
  assert.ok(newQuote.totalPrice > newSell.totalPrice);
  assert.equal(getActiveSeaMarketShocks(affected, day - 1).length, 0);
  assert.equal(getActiveSeaMarketShocks(affected, last, portId).length, 1);
  assert.equal(getActiveSeaMarketShocks(affected, day, 'lisbon').length, 0);
  assert.equal(getActiveSeaMarketShocks(affected, last + 1).length, 0);
  assert.deepEqual(previewTradeQuote(affected, portId, goodId, 'buy', 4, last + 1),
    previewTradeQuote(initial, portId, goodId, 'buy', 4, last + 1));
  assert.deepEqual(previewTradeQuote(affected, portId, goodId, 'sell', 4, last + 1),
    previewTradeQuote(initial, portId, goodId, 'sell', 4, last + 1));
  assert.deepEqual(previewTradeQuote(affected, 'lisbon', goodId, 'sell', 4, day),
    previewTradeQuote(initial, 'lisbon', goodId, 'sell', 4, day));
  assert.deepEqual(previewTradeQuote(affected, portId, 'wine', 'sell', 4, day),
    previewTradeQuote(initial, portId, 'wine', 'sell', 4, day));

  const history = getMarketHistory(affected, portId, goodId);
  const yesterday = previewTradeQuote(initial, portId, goodId, 'sell', 1, day - 1)!;
  assert.equal(history.at(-2)?.reference, Math.round(yesterday.reference * 100) / 100);
  assert.equal(history.at(-1)?.reference, Math.round(newQuote.reference * 100) / 100);
  assert.equal(next(applyFleetDisruptionToPlayState(affected, disruption, day)), affected);
  const later = next(applyFleetDisruptionToPlayState(affected, { ...disruption, goodId: 'wine' }, last + 2));
  assert.equal(later.seaMarketShocks?.length, 1);
  const pastExpected = previewTradeQuote(affected, portId, goodId, 'sell', 1, last)!;
  const past = getMarketHistory(later, portId, goodId).find(({ day: historyDay }) => historyDay === last);
  assert.equal(past?.reference, Math.round(pastExpected.reference * 100) / 100);

  const traded = structuredClone(affected);
  assert.equal(buyTradeGood(traded, portId, goodId, 4, day).ok, true);
  assert.equal(affected.gold - traded.gold, newQuote.totalPrice);
  const sell = previewTradeQuote(traded, portId, goodId, 'sell', 4, day)!;
  const beforeSale = traded.gold;
  assert.equal(sellTradeGood(traded, portId, goodId, 4, day).ok, true);
  assert.equal(traded.gold - beforeSale, sell.totalPrice);
  assert.deepEqual(initial.seaMarketShocks, []);
});

test('regional events and independent sea shocks compound with one cap in quotes and same-day history', () => {
  const base = createInitialPlayState(seed);
  const fixture = Array.from({ length: 60 }, (_, day) => ({ day, events: getActiveMarketEvents(seed, day) }))
    .find(({ events }) => events.some(({ kind }) => kind === 'shortage'));
  assert.ok(fixture);
  const { day } = fixture;
  const event = fixture.events.find(({ kind }) => kind === 'shortage')!;
  const portId = event.portIds[0];
  const staticPrice = unitPrices(portId, event.goodId, 100).reference;
  const effect = {
    kind: 'price-surge', portId, goodId: event.goodId, multiplier: 1.55, durationDays: 5,
    faction: 'portugal', reputationDelta: 0, summaryZh: '甲船队物资断供。',
  } as AiFleetDisruptionEffect;
  const first = next(applyFleetDisruptionToPlayState(base, effect, day));
  const single = previewTradeQuote(first, portId, event.goodId, 'sell', 1, day)!;
  assert.ok(Math.abs(single.reference - staticPrice * event.multiplier * 1.55) < 1e-9);
  const second = next(applyFleetDisruptionToPlayState(first, { ...effect, summaryZh: '乙船队物资断供。' }, day));
  const stacked = previewTradeQuote(second, portId, event.goodId, 'sell', 1, day)!;
  assert.equal(getActiveSeaMarketShocks(second, day, portId).length, 2);
  assert.equal(stacked.reference, staticPrice * MARKET_TUNING.MAX_EVENT_MULTIPLIER);
  assert.equal(getMarketHistory(second, portId, event.goodId).at(-1)?.reference, Math.round(stacked.reference * 100) / 100);
  assert.equal(getMarketHistory(second, portId, event.goodId).filter((value) => value.day === day).length, 1);
});

test('lane security adds adventure fame and bounded local trust; raiding lowers trust and only at formal ports', () => {
  const effect = disruptAiFleet(sim, 'alboran-corsairs', 'repelled', start).effect;
  assert.ok(effect?.kind === 'lane-secured');
  const initial = createInitialPlayState(seed);
  initial.portDevelopment[effect.portId] = { commerce: 550, industry: 450, trust: 98, investedGold: 10000 };
  const secured = next(applyFleetDisruptionToPlayState(initial, effect, 3));
  assert.equal(secured.fame.adventure - initial.fame.adventure, 15);
  assert.equal(getPortDevelopment(secured, effect.portId).trust, 100);
  assert.equal(getPortDevelopment(secured, effect.portId).investedGold, 10000);
  assert.equal(getPortDevelopment(initial, effect.portId).trust, 98);
  assert.equal(secured.log.at(-1)?.text, effect.summaryZh);
  assert.deepEqual(secured.seaMarketShocks, []);

  const penalized = next(applyFleetDisruptionToPlayState(initial, { ...disruption, portId: effect.portId }, 4));
  assert.equal(getPortDevelopment(penalized, effect.portId).trust, 98 + disruption.reputationDelta);
  const clamped = next(applyFleetDisruptionToPlayState(penalized, { ...disruption, portId: effect.portId, reputationDelta: -200 }, 5));
  assert.equal(getPortDevelopment(clamped, effect.portId).trust, 0);
  const outside = { ...effect, portId: 'london' } as unknown as AiFleetDisruptionEffect;
  assert.equal(applyFleetDisruptionToPlayState(initial, outside, 4).ok, false);
  assert.equal(next(applyFleetDisruptionToPlayState(initial, null, 4)), initial);
});

test('near-fatal storm damage clamps the flagship and crew, preserves cargo, and syncs the fleet projection', () => {
  const initial = createInitialPlayState(seed);
  initial.ship.hull = 2;
  initial.ship.crew = 1;
  initial.ship.food = 1.25;
  initial.ship.water = 2.5;
  initial.ship.cargo.wine = 8;
  initial.morale = 4;
  const before = structuredClone(initial);
  const outcome = {
    hullDamage: 300, crewInjury: 8.4, moraleDelta: -80, supplyLossPct: 150,
    hoursDelayed: 3, escapedFront: true, logZh: '暴风后清点损失。',
  };
  const result = next(applyStormOutcomeToPlayState(initial, outcome, 9));
  assert.deepEqual(initial, before);
  assert.deepEqual([result.ship.hull, result.ship.crew, result.ship.food, result.ship.water, result.morale], [1, 1, 0, 0, 0]);
  const { hull, crew, food, water, cargo } = result.fleet[0];
  assert.deepEqual({ hull, crew, food, water, cargo }, { hull: 1, crew: 1, food: 0, water: 0, cargo: { wine: 8 } });
  assert.equal(result.log.at(-1)?.text, outcome.logZh);
  assert.equal(applyStormOutcomeToPlayState(initial, { ...outcome, hullDamage: NaN }, 9).ok, false);
});

test('actual storm QTE resolutions reduce PlayState losses by grade and preserve fixed-point provisions', () => {
  const clock = addMinutes(start, 30 * MINUTES_PER_DAY);
  const condition = sampleSeaCondition(world, [-20, 38], clock, seed);
  assert.equal(condition.kind, 'storm-front');
  const initial = createInitialPlayState(seed);
  const input = { condition, action: 'run-before-wind', seamanshipScore: 0 } as const;
  const failed = next(applyStormOutcomeToPlayState(initial, resolveStormAction({ ...input, qteGrade: 'miss' }), 30));
  const passed = next(applyStormOutcomeToPlayState(initial, resolveStormAction({ ...input, qteGrade: 'perfect' }), 30));
  assert.ok(passed.ship.hull > failed.ship.hull && passed.ship.crew > failed.ship.crew);
  assert.ok(passed.ship.food > failed.ship.food && passed.ship.water > failed.ship.water && passed.morale > failed.morale);
  assert.equal(failed.ship.food, Math.round(failed.ship.food * 100) / 100);
  const morale = next(applyStormOutcomeToPlayState(initial, {
    hullDamage: 0, crewInjury: 0, supplyLossPct: 0, hoursDelayed: 0, escapedFront: true, moraleDelta: 20, logZh: '平安过浪。',
  }, 30));
  assert.equal(morale.morale, 100);
});

test('assigning Helena with a herbal kit substantially reduces scurvy and crew health loss', () => {
  const state = createInitialPlayState(seed);
  state.daysAtSea = 42;
  state.ship.food = 5;
  state.ship.water = 7;
  state.morale = 55;
  const recruited = next(recruitOfficer(state, 'mate-helena', 'funchal', 1));
  const posted = next(assignOfficerPost(recruited, 'mate-helena', state.flagshipId, 'surgeon'));
  const equipped = next(equipItem(posted, 'mate-helena', 'instrument', 'herbal-kit'));
  const unassisted = evaluatePlayCrewHealth(state, 'squall');
  assert.deepEqual(evaluatePlayCrewHealth(recruited, 'squall'), unassisted);
  const surgeon = evaluatePlayCrewHealth(posted, 'squall');
  const withKit = evaluatePlayCrewHealth(equipped, 'squall');
  assert.ok(withKit.scurvyRisk < unassisted.scurvyRisk * 0.5);
  assert.ok(withKit.scurvyRisk < surgeon.scurvyRisk && surgeon.scurvyRisk < unassisted.scurvyRisk);
  assert.ok(withKit.crewSickDelta < unassisted.crewSickDelta);
  const severe = next(applyCrewHealthDayToPlayState(state, 'squall', 42));
  const treated = next(applyCrewHealthDayToPlayState(equipped, 'squall', 42));
  assert.ok(treated.crewHealth > severe.crewHealth && treated.morale > severe.morale);
  assert.equal(severe.log.at(-1)?.text, unassisted.warningZh);
  assert.equal(treated.daysAtSea, 42);
  assert.equal(state.crewHealth, 100);
  const worst = next(applyCrewHealthDayToPlayState({ ...state, crewHealth: 1, morale: 1 }, 'storm-front', 42));
  assert.equal(worst.crewHealth, 1);
  assert.equal(worst.morale, 0);
  const healthy = next(applyCrewHealthDayToPlayState(createInitialPlayState(), 'clear', 1));
  assert.equal(healthy.crewHealth, 100);
  assert.match(healthy.log.at(-1)!.text, /稳定/);
});

test('Madeira forage fractions share the final free hold, timber repairs hull, and blocked forage changes nothing', () => {
  const initial = createInitialPlayState(seed);
  initial.ship.hull = 95;
  initial.ship.food = 11.25;
  initial.ship.water = 10.75;
  initial.ship.cargo.wine = 57.99;
  const before = structuredClone(initial);
  const madeira = world.portsById.get('funchal')!;
  const target = cellCenter(world.grid, madeira.entry);
  const outcome = executeCoastalForage({ world, at: target, clock: start, seed, crewCount: initial.ship.crew, scoutingScore: 85 });
  assert.ok(outcome.ok);
  const stocked = next(applyCoastalForageToPlayState(initial, outcome, 4));
  const capacity = stocked.fleet[0].refit.cargoHold;
  assert.equal(usedHold(stocked.ship), capacity);
  assert.equal(stocked.ship.hull, Math.min(initial.ship.hull + outcome.timberHullRepaired, initial.ship.maxHull));
  assert.equal(stocked.fleet[0].hull, stocked.ship.hull);
  assert.equal(stocked.fleet[0].food, stocked.ship.food);
  assert.equal(stocked.fleet[0].water, stocked.ship.water);
  assert.deepEqual(stocked.ship.cargo, initial.ship.cargo);
  assert.equal(stocked.log.at(-1)?.text, outcome.logZh);
  assert.deepEqual(initial, before);
  const alreadyFull = next(applyCoastalForageToPlayState(stocked, outcome, 5));
  assert.equal(alreadyFull.ship.water, stocked.ship.water);
  assert.equal(alreadyFull.ship.food, stocked.ship.food);
  const cleared = { ...initial, ship: { ...initial.ship, cargo: {}, food: 0, water: 0 } };
  const fullyLoaded = next(applyCoastalForageToPlayState(cleared, {
    ...outcome, waterRestoredPct: 20, foodRestoredPct: 10,
  }, 5));
  assert.equal(fullyLoaded.ship.water, capacity * 0.2);
  assert.equal(fullyLoaded.ship.food, capacity * 0.1);

  const blocked = executeCoastalForage({
    world, at: [-25, 34], clock: start, seed, crewCount: initial.ship.crew, scoutingScore: 85,
  });
  const failed = applyCoastalForageToPlayState(initial, blocked, 4);
  assert.deepEqual(failed, { ok: false, reason: blocked.logZh });
  assert.deepEqual(initial, before);
});

test('legacy PlayState shapes with omitted or unreadable optional fields retain ordinary quotes and can record new rumors and shocks', () => {
  const base = createInitialPlayState(seed);
  const legacy = { ...base };
  delete legacy.seaMarketShocks;
  delete legacy.seaTradeRumors;
  assert.deepEqual(getActiveSeaMarketShocks(legacy, 2), []);
  assert.deepEqual(getActiveSeaTradeRumors(legacy, 2), []);
  assert.deepEqual(previewTradeQuote(legacy, 'lisbon', 'wine', 'buy', 1, 2), previewTradeQuote(base, 'lisbon', 'wine', 'buy', 1, 2));

  const dirty = JSON.parse(JSON.stringify({ ...legacy, seaMarketShocks: [null, { multiplier: 'high' }], seaTradeRumors: { damaged: true } })) as PlayState;
  assert.deepEqual(getActiveSeaMarketShocks(dirty, 2), []);
  assert.deepEqual(getActiveSeaTradeRumors(dirty, 2), []);
  const hail = hailMerchantFleet(sim, 'canary-convoy', start)!;
  assert.equal(next(recordMerchantHail(dirty, hail, 2)).seaTradeRumors?.length, 1);
  assert.equal(next(applyFleetDisruptionToPlayState(legacy, disruption, 2)).seaMarketShocks?.length, 1);
});

test('a serialized ecosystem bundle preserves disabled fleet deadlines, full fleet routes and resolved clue cooldowns', () => {
  const clock = addMinutes(start, 5 * MINUTES_PER_DAY);
  const sailed = stepAiFleets(sim, world, clock, 5 * MINUTES_PER_DAY);
  const disabled = disruptAiFleet(sailed, 'alboran-corsairs', 'repelled', clock).sim;
  const tracker = markEncounterResolved(createEncounterTracker(), {
    kind: 'floating-clue', sourceId: 'clue:1:2:3', priority: 35, clueId: 'clue:1:2:3', hintZh: '旧航路残页。', chartPoints: 2,
  }, clock);
  const bundle = serializeSeaEcosystemBundle(disabled, tracker);
  assert.equal(bundle.version, SEA_BUNDLE_VERSION);
  assert.notEqual(bundle.encounters.consumedClueIds, tracker.consumedClueIds);
  assert.equal('routes' in bundle.aiFleets, false);
  const loaded = restoreSeaEcosystemBundle(world, JSON.stringify(bundle));
  assert.ok(loaded.sim);
  assert.deepEqual(loaded.tracker, tracker);
  assert.deepEqual(loaded.sim, disabled);
  assert.deepEqual(serializeSeaEcosystemBundle(loaded.sim, loaded.tracker), bundle);
  const tomorrow = addMinutes(clock, MINUTES_PER_DAY);
  assert.deepEqual(stepAiFleets(loaded.sim, world, tomorrow, MINUTES_PER_DAY), stepAiFleets(disabled, world, tomorrow, MINUTES_PER_DAY));
});

test('unknown, missing, or corrupt bundle members degrade independently and preserve valid tracker entries', () => {
  const empty = { sim: null, tracker: createEncounterTracker() };
  for (const bad of [undefined, null, [], '{invalid', {}, { version: 2 }]) {
    assert.deepEqual(restoreSeaEcosystemBundle(world, bad), empty);
  }

  const snapshot = serializeSeaEcosystemBundle(sim, createEncounterTracker());
  const { aiFleets } = snapshot;
  const noTracker = restoreSeaEcosystemBundle(world, { version: 1, aiFleets });
  assert.deepEqual(noTracker.tracker, empty.tracker);
  assert.deepEqual(noTracker.sim, sim);
  const dirty = {
    version: 1,
    aiFleets: { ...aiFleets, fleets: [{ ...aiFleets.fleets[0], shipKind: 'unknown' }] },
    encounters: {
      lastGlobalHour: 'invalid',
      lastByKindHour: { 'hail-merchant': 2.25, 'storm-front': Infinity, unknown: 2 },
      cooldownUntilBySourceId: { 'valid-fleet': 25.5, broken: {} },
      consumedClueIds: ['clue:1:2:3', 'clue:1:2:3', false, ''],
    },
  };
  const recovered = restoreSeaEcosystemBundle(world, dirty);
  assert.equal(recovered.sim, null);
  assert.deepEqual(recovered.tracker, {
    ...empty.tracker, lastByKindHour: { 'hail-merchant': 2.25 },
    cooldownUntilBySourceId: { 'valid-fleet': 25.5 }, consumedClueIds: ['clue:1:2:3'],
  });
  assert.deepEqual(restoreSeaEcosystemBundle(world, { ...dirty, aiFleets: undefined }), recovered);
  assert.equal(restoreSeaEcosystemBundle(world, {
    ...snapshot, aiFleets: { ...aiFleets, fleets: [{ ...aiFleets.fleets[0], waypointIndex: 1_000_000 }] },
  }).sim, null);
});
