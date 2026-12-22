import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadWorld } from '../tools/world/load.ts';
import {
  AI_FLEET_GOODS, AI_FLEET_PORT_IDS, createAiFleetSimulation, disruptAiFleet, hailMerchantFleet, inspectAiFleet,
  restoreAiFleets, serializeAiFleets, stepAiFleets, type AiFleetSimulation,
} from '../src/sail/aiFleets.ts';
import { absoluteDay, addMinutes, clockFrom, MINUTES_PER_DAY, worldDate, type Clock } from '../src/sail/calendar.ts';
import { SHIP_KINDS } from '../src/sail/config.ts';
import {
  createEncounterTracker, evaluateSeaEncounters, markEncounterResolved, type EvaluateEncountersInput,
} from '../src/sail/encounters.ts';
import { canForageCoast, evaluateCrewHealthRisk, executeCoastalForage, resolveStormAction, sampleSeaCondition } from '../src/sail/hazards.ts';
import { cellOf, cellPassable, segmentPassable } from '../src/sail/nav.ts';
import { requirePort } from '../src/sail/ports.ts';
import { cellCenter, depthAt, distanceNm, doldrumsAt, surfaceAt, type LonLat, type World } from '../src/world/index.ts';

const { world } = loadWorld();
const seed = 42;
const start = clockFrom({ year: 1550, month: 3, day: 15, hour: 6 });
const simulation = createAiFleetSimulation(world, { seed, startClock: start });
const openOcean: LonLat = [-25, 34];
const portEntry = (id: string) => cellCenter(world.grid, requirePort(world, id).entry);

function windWorld(metresPerSecond: number): World {
  const scale = 0.25;
  const values = new Int8Array(world.wind.values.length);
  for (let i = 0; i < values.length; i += 2) values[i] = Math.round(metresPerSecond / scale);
  return { ...world, wind: { ...world.wind, values, scale } };
}

function passingFleet(id: string, position: LonLat): AiFleetSimulation {
  const fleet = simulation.fleets.find((candidate) => candidate.id === id);
  assert.ok(fleet, `unknown fixture fleet ${id}`);
  return { ...simulation, fleets: [{ ...fleet, position, speedKn: 3.5 }] };
}

function encounterInput(overrides: Partial<EvaluateEncountersInput> = {}): EvaluateEncountersInput {
  return {
    world, clock: start, seed, position: openOcean, headingDeg: 180, speedKn: 4,
    fleetPowerScore: 60, seamanshipScore: 60, scoutingScore: 40,
    fleets: { ...simulation, fleets: [] }, tracker: createEncounterTracker(), ...overrides,
  };
}

test('nine active fleets spawn deterministically on sea routes covering all ten formal port entries', () => {
  assert.equal(simulation.fleets.length, 9);
  assert.equal(new Set(simulation.fleets.map(({ id }) => id)).size, 9);
  assert.equal(simulation.fleets.filter(({ role }) => role === 'corsair-raider').length, 2);
  assert.deepEqual(new Set(simulation.fleets.flatMap(({ routePortIds }) => routePortIds)), new Set(AI_FLEET_PORT_IDS));
  assert.deepEqual(new Set(simulation.fleets.map(({ role }) => role)), new Set(['merchant-convoy', 'coastal-coaster', 'navy-escort', 'corsair-raider']));
  const date = worldDate(start);
  for (const fleet of simulation.fleets) {
    assert.equal(fleet.status, 'sailing');
    assert.ok(fleet.speedKn > 0);
    assert.ok(cellPassable(world, cellOf(world, fleet.position), date));
    const legs = simulation.routes[fleet.id];
    for (const [index, leg] of legs.entries()) {
      const destination = fleet.routePortIds[(index + 1) % legs.length];
      assert.deepEqual(leg.points[0], portEntry(fleet.routePortIds[index]));
      assert.deepEqual(leg.points.at(-1), portEntry(destination));
      assert.ok(leg.points.length > 1);
      for (let i = 1; i < leg.points.length; i++) {
        assert.ok(segmentPassable(world, leg.points[i - 1], leg.points[i], date), `${fleet.id} crossed land`);
      }
    }
  }
  assert.deepEqual(serializeAiFleets(createAiFleetSimulation(world, { seed, startClock: start })), serializeAiFleets(simulation));
  assert.notDeepEqual(serializeAiFleets(createAiFleetSimulation(world, { seed: seed + 1, startClock: start })).fleets, simulation.fleets);
});

test('12 days of half-hour steps keep every fleet on passable water, progressing and docking at actual port entries', () => {
  let sim = simulation;
  const distanceByFleet = new Map<string, number>();
  const visitedDocks = new Set<string>();
  const dockedShips = new Set<string>();
  const maxSpeed = Math.max(...SHIP_KINDS.map(({ topSpeedKn }) => topSpeedKn));
  for (let minute = 30; minute <= 12 * MINUTES_PER_DAY; minute += 30) {
    const clock = addMinutes(start, minute);
    const next = stepAiFleets(sim, world, clock, 30);
    for (const [index, fleet] of next.fleets.entries()) {
      const old = sim.fleets[index];
      assert.ok(cellPassable(world, cellOf(world, fleet.position), worldDate(clock)), fleet.id);
      const moved = distanceNm(old.position, fleet.position);
      assert.ok(moved <= maxSpeed * 0.5 + 0.01, `${fleet.id} jumped ${moved} nm`);
      distanceByFleet.set(fleet.id, (distanceByFleet.get(fleet.id) ?? 0) + moved);
      if (fleet.status === 'docked') {
        const port = inspectAiFleet(next, fleet.id)!.originPortId;
        assert.deepEqual(fleet.position, portEntry(port));
        assert.equal(fleet.speedKn, 0);
        assert.ok(fleet.dockedUntilHour! > absoluteDay(clock) * 24 + (clock.minute % MINUTES_PER_DAY) / 60);
        dockedShips.add(fleet.id);
        visitedDocks.add(port);
      }
    }
    sim = next;
  }
  assert.equal(distanceByFleet.size, 9);
  assert.ok([...distanceByFleet.values()].every((distance) => distance > 100));
  assert.ok(dockedShips.size >= 6);
  assert.ok(visitedDocks.size >= 6);
});

test('a multi-day advance agrees with chunked steps across dock deadlines and a calendar year rollover', () => {
  const clock = clockFrom({ year: 1550, month: 12, day: 30, hour: 17, minute: 15 });
  const source = createAiFleetSimulation(world, { seed, startClock: clock });
  const elapsed = 60 * 72;
  const splitSize = 45;
  let split = source;
  for (let i = splitSize; i <= elapsed; i += splitSize) {
    split = stepAiFleets(split, world, addMinutes(clock, i), splitSize);
  }
  const single = stepAiFleets(source, world, addMinutes(clock, elapsed), elapsed);
  for (const [i, left] of single.fleets.entries()) {
    const right = split.fleets[i];
    assert.equal(left.status, right.status, left.id);
    assert.equal(left.legIndex, right.legIndex, left.id);
    assert.equal(left.waypointIndex, right.waypointIndex, left.id);
    assert.ok(Math.abs(left.progressNm - right.progressNm) < 0.00001, left.id);
    assert.ok(distanceNm(left.position, right.position) < 0.00001, left.id);
  }
  assert.throws(() => stepAiFleets(source, world, clock, -1), /Invalid AI fleet step interval/);
});

test('hailing returns an independent manifest and seeded destination rumor for merchant, coaster and escort', () => {
  for (const fleet of simulation.fleets) {
    const result = hailMerchantFleet(simulation, fleet.id, start);
    if (fleet.role === 'corsair-raider') {
      assert.equal(result, null);
      continue;
    }
    assert.ok(result);
    assert.deepEqual(hailMerchantFleet(simulation, fleet.id, start), result);
    assert.deepEqual(result.cargo, fleet.cargo);
    assert.ok(result.cargo.length > 0);
    assert.notEqual(result.cargo, fleet.cargo);
    const { rumor } = result;
    assert.equal(rumor.portId, inspectAiFleet(simulation, fleet.id)?.destinationPortId);
    assert.ok(AI_FLEET_PORT_IDS.includes(rumor.portId));
    assert.ok(AI_FLEET_GOODS.includes(rumor.goodId));
    assert.ok(result.cargo.some(({ goodId }) => goodId === rumor.goodId));
    assert.ok(rumor.trend === 'surge' ? rumor.expectedMultiplier > 1 : rumor.expectedMultiplier < 1);
    assert.ok(rumor.validDays >= 3);
  }
  assert.equal(inspectAiFleet(simulation, 'absent'), null);
  assert.equal(hailMerchantFleet(simulation, 'absent', start), null);
});

test('disruptions reserve a fleet once, emit destination supply loss or secured lanes, and release on time', () => {
  const id = 'iberian-convoy';
  const before = inspectAiFleet(simulation, id)!;
  const { sim: disabled, effect } = disruptAiFleet(simulation, id, 'captured', start);
  assert.ok(effect?.kind === 'price-surge');
  assert.equal(effect.portId, before.destinationPortId);
  assert.ok(before.cargo.some(({ goodId }) => goodId === effect.goodId));
  assert.ok(effect.multiplier >= 1.25 && effect.multiplier <= 1.55);
  assert.ok(effect.durationDays >= 10 && effect.durationDays <= 21);
  assert.ok(effect.reputationDelta < 0);
  assert.equal(inspectAiFleet(simulation, id)?.status, 'sailing');
  const ship = inspectAiFleet(disabled, id)!;
  assert.equal(ship.status, 'disabled');
  assert.equal(ship.speedKn, 0);
  assert.equal(hailMerchantFleet(disabled, id, start), null);
  assert.deepEqual(disruptAiFleet(disabled, id, 'sunk', start), { sim: disabled, effect: null });
  const hours = ship.disabledUntilHour! - absoluteDay(start) * 24 - 6;
  assert.ok(hours >= 14 * 24 && hours <= 21 * 24);
  const cutoff = addMinutes(start, hours * 60);
  const early = stepAiFleets(disabled, world, addMinutes(cutoff, -1), 0);
  assert.equal(inspectAiFleet(early, id)?.status, 'disabled');
  assert.deepEqual(inspectAiFleet(early, id)?.position, before.position);
  const released = stepAiFleets(early, world, cutoff, 1);
  assert.equal(inspectAiFleet(released, id)?.status, 'sailing');
  assert.equal(inspectAiFleet(released, id)?.disabledUntilHour, null);
  const later = stepAiFleets(released, world, addMinutes(cutoff, 60), 60);
  assert.ok(distanceNm(inspectAiFleet(later, id)!.position, ship.position) > 0.1);

  for (const outcome of ['captured', 'sunk', 'repelled'] as const) {
    const secured = disruptAiFleet(simulation, 'alboran-corsairs', outcome, start);
    assert.equal(secured.effect?.kind, 'lane-secured');
    assert.equal(secured.effect?.goodId, null);
    assert.equal(secured.effect?.durationDays, 14);
    assert.equal(secured.effect?.reputationDelta, 6);
    assert.equal(inspectAiFleet(secured.sim, 'alboran-corsairs')?.status, 'disabled');
  }
  assert.deepEqual(disruptAiFleet(simulation, id, 'repelled', start), { sim: simulation, effect: null });
});

test('JSON fleet snapshots preserve sailing and cooldown state and rebuild the same ocean routes', () => {
  const clock = addMinutes(start, 12 * MINUTES_PER_DAY);
  const sailed = stepAiFleets(simulation, world, clock, 12 * MINUTES_PER_DAY);
  assert.ok(sailed.fleets.some(({ status }) => status === 'docked'));
  const { sim } = disruptAiFleet(sailed, 'crown-escort', 'sunk', clock);
  const snapshot = serializeAiFleets(sim);
  const decoded = JSON.parse(JSON.stringify(snapshot)) as typeof snapshot;
  assert.deepEqual(decoded, snapshot);
  assert.equal('routes' in decoded, false);
  const restored = restoreAiFleets(world, decoded);
  assert.deepEqual(restored, sim);
  const then = addMinutes(clock, 3 * MINUTES_PER_DAY);
  assert.deepEqual(stepAiFleets(restored, world, then, 3 * MINUTES_PER_DAY),
    stepAiFleets(sim, world, then, 3 * MINUTES_PER_DAY));
  assert.throws(() => restoreAiFleets(world, {
    ...decoded, fleets: [{ ...decoded.fleets[0], waypointIndex: 10000 }],
  }), /Invalid position for AI fleet/);
});

test('seeded weather captures the real equatorial wind minimum, seasonal fronts and high Beaufort winds', () => {
  const equinox = clockFrom({ year: 1550, month: 3, day: 14, hour: 12 });
  const core = doldrumsAt(world, -25, worldDate(equinox));
  assert.notEqual(core, null);
  const at: LonLat = [-25, core!];
  const doldrums = sampleSeaCondition(world, at, equinox, seed);
  assert.deepEqual(sampleSeaCondition(world, at, equinox, seed), doldrums);
  assert.equal(doldrums.kind, 'doldrums');
  assert.ok(doldrums.windForce <= 2 && doldrums.speedMultiplier < 0.5);
  assert.notEqual(sampleSeaCondition(world, [-25, core! + 5], equinox, seed).kind, 'doldrums');

  const frontier: LonLat = [-20, 38];
  const frontDay = addMinutes(start, 30 * MINUTES_PER_DAY);
  const front = sampleSeaCondition(world, frontier, frontDay, seed);
  assert.equal(front.kind, 'storm-front');
  assert.notEqual(sampleSeaCondition(world, frontier, start, seed).kind, 'storm-front');
  assert.ok(front.visibilityNm < 14 && front.speedMultiplier < 0.6);
  assert.ok(front.severity >= 0.45 && front.severity <= 1);

  const gale = sampleSeaCondition(windWorld(31), openOcean, start, seed);
  assert.equal(gale.kind, 'storm-front');
  assert.ok(gale.windForce >= 8 && gale.waveHeightM > front.waveHeightM);
  assert.ok(gale.severity >= 0.75);
  const moderateWind = windWorld(12);
  assert.ok(Array.from({ length: 32 }, (_, n) => sampleSeaCondition(moderateWind, openOcean, start, n))
    .some(({ kind }) => kind === 'squall'));
  assert.ok(Array.from({ length: 64 }, (_, n) => sampleSeaCondition(world, portEntry('funchal'), start, n))
    .some(({ kind }) => kind === 'fog-bank'));
});

test('storm choices trade structural protection for time; QTE grades and skill strictly reduce damage and injuries', () => {
  const condition = sampleSeaCondition(windWorld(27), openOcean, start, seed);
  const low = { condition, qteGrade: 'miss', seamanshipScore: 0 } as const;
  const brace = resolveStormAction({ ...low, action: 'brace-furl' });
  const tack = resolveStormAction({ ...low, action: 'tack-into-wind' });
  const run = resolveStormAction({ ...low, action: 'run-before-wind' });
  assert.ok(brace.hullDamage < tack.hullDamage && brace.hullDamage < run.hullDamage);
  assert.ok(tack.hoursDelayed < brace.hoursDelayed && run.hoursDelayed < tack.hoursDelayed);
  assert.ok(run.supplyLossPct > tack.supplyLossPct);
  assert.equal(run.escapedFront, true);

  for (const action of ['brace-furl', 'tack-into-wind', 'run-before-wind'] as const) {
    const resolve = (qteGrade: 'miss' | 'good' | 'perfect', seamanshipScore: number) =>
      resolveStormAction({ condition, action, qteGrade, seamanshipScore });
    const miss = resolve('miss', 30);
    const good = resolve('good', 30);
    const perfect = resolve('perfect', 30);
    const expert = resolve('perfect', 90);
    assert.ok(miss.hullDamage > good.hullDamage && good.hullDamage > perfect.hullDamage && perfect.hullDamage > expert.hullDamage);
    assert.ok(miss.crewInjury > good.crewInjury && good.crewInjury > perfect.crewInjury && perfect.crewInjury > expert.crewInjury);
    assert.deepEqual(resolve('perfect', 90), expert);
  }
});

test('scurvy responds to time and low stores; medical help reduces illness and storms increase fatigue', () => {
  const safe = { daysAtSea: 14, waterPct: 70, foodPct: 65, morale: 75, medicalRelief: 0, hazardKind: 'clear' } as const;
  assert.equal(evaluateCrewHealthRisk(safe).scurvyRisk, 0);
  assert.ok(evaluateCrewHealthRisk({ ...safe, daysAtSea: 15 }).scurvyRisk > 0);
  assert.ok(evaluateCrewHealthRisk({ ...safe, daysAtSea: 5, waterPct: 20 }).scurvyRisk > 0);
  assert.ok(evaluateCrewHealthRisk({ ...safe, daysAtSea: 5, foodPct: 20 }).scurvyRisk > 0);

  const crossing = { ...safe, daysAtSea: 34, waterPct: 13, foodPct: 20 };
  const untreated = evaluateCrewHealthRisk(crossing);
  const aid = evaluateCrewHealthRisk({ ...crossing, medicalRelief: 0.5 });
  const surgeon = evaluateCrewHealthRisk({ ...crossing, medicalRelief: 1 });
  assert.ok(untreated.scurvyRisk > aid.scurvyRisk && aid.scurvyRisk > surgeon.scurvyRisk);
  assert.ok(untreated.crewSickDelta > aid.crewSickDelta && aid.crewSickDelta > surgeon.crewSickDelta);
  assert.ok(untreated.warningZh);
  assert.ok(evaluateCrewHealthRisk({ ...crossing, hazardKind: 'storm-front' }).fatigueRisk > untreated.fatigueRisk);
});

test('foraging accepts a real Madeira anchorage and rejects land, open ocean, storms and missing crew', () => {
  const at = portEntry('funchal');
  const check = canForageCoast(world, at, start, seed);
  assert.ok(check.eligible && check.nearestLandCell && check.nearestLandNm !== null);
  assert.ok(check.nearestLandNm <= 24);
  assert.equal(surfaceAt(world, cellCenter(world.grid, check.nearestLandCell)), 'land');
  assert.equal(canForageCoast(world, cellCenter(world.grid, check.nearestLandCell), start, seed).eligible, false);
  assert.deepEqual(canForageCoast(world, openOcean, start, seed).nearestLandCell, null);
  const storm = canForageCoast(windWorld(31), at, start, seed);
  assert.equal(storm.eligible, false);
  assert.deepEqual(storm.nearestLandCell, check.nearestLandCell);

  const input = { world, at, clock: start, seed, scoutingScore: 65, crewCount: 14 };
  const result = executeCoastalForage(input);
  assert.ok(result.ok && result.waterRestoredPct > 0 && result.foodRestoredPct > 0 && result.timberHullRepaired > 0);
  assert.ok(result.hoursSpent > 0);
  assert.deepEqual(executeCoastalForage(input), result);
  for (const invalid of [
    executeCoastalForage({ ...input, at: openOcean }),
    executeCoastalForage({ ...input, crewCount: 0 }),
  ]) {
    assert.equal(invalid.ok, false);
    assert.deepEqual([invalid.waterRestoredPct, invalid.foodRestoredPct, invalid.timberHullRepaired], [0, 0, 0]);
  }
  let avoided = 0;
  for (let windSeed = 1; windSeed <= 80; windSeed++) {
    const low = executeCoastalForage({ ...input, seed: windSeed, scoutingScore: 0 });
    const high = executeCoastalForage({ ...input, seed: windSeed, scoutingScore: 100 });
    assert.ok(high.hazard === 'none' || high.hazard === low.hazard);
    if (low.hazard !== 'none' && high.hazard === 'none') avoided++;
    assert.ok(high.waterRestoredPct >= low.waterRestoredPct);
  }
  assert.ok(avoided > 0);
});

test('harbor approach hints and mapped port gates both prevent pirate offers; captain raises threat and stakes', () => {
  const fleets = passingFleet('alboran-corsairs', openOcean);
  const input = encounterInput({ fleets });
  const [voyager] = evaluateSeaEncounters(input).offers;
  const [captain] = evaluateSeaEncounters({ ...input, preset: 'captain' }).offers;
  assert.ok(voyager?.kind === 'pirate-ambush' && captain?.kind === 'pirate-ambush');
  assert.equal(captain.fleetId, 'alboran-corsairs');
  assert.equal(captain.distanceNm, 0);
  assert.ok(captain.enemyPowerScore > voyager.enemyPowerScore && captain.rewardMultiplier > voyager.rewardMultiplier);
  assert.equal(voyager.canOutrun, true);
  assert.equal(captain.canOutrun, false);
  assert.ok(!evaluateSeaEncounters({ ...input, inPortApproachZone: true }).offers.some(({ kind }) => kind === 'pirate-ambush'));

  const gate = portEntry('ceuta');
  const harbor = encounterInput({ position: gate, fleets: passingFleet('alboran-corsairs', gate), inPortApproachZone: false });
  assert.ok(!evaluateSeaEncounters(harbor).offers.some(({ kind }) => kind === 'pirate-ambush'));
  const disabled = { ...fleets, fleets: fleets.fleets.map((fleet) => ({ ...fleet, status: 'disabled' as const })) };
  assert.ok(!evaluateSeaEncounters({ ...input, fleets: disabled }).offers.some(({ kind }) => kind === 'pirate-ambush'));
});

test('issuing and resolving encounters enforce global, per-kind and per-source cooldowns', () => {
  const input = encounterInput({ scoutingScore: 0, fleets: passingFleet('alboran-corsairs', openOcean) });
  const { offers: [offer], tracker } = evaluateSeaEncounters(input);
  assert.ok(offer?.kind === 'pirate-ambush');
  assert.deepEqual(input.tracker, createEncounterTracker());
  assert.deepEqual(evaluateSeaEncounters(input), { offers: [offer], tracker });
  assert.deepEqual(evaluateSeaEncounters({ ...input, clock: addMinutes(start, 5), tracker }).offers, []);

  const merchant = passingFleet('iberian-convoy', openOcean);
  assert.deepEqual(evaluateSeaEncounters({ ...input, clock: addMinutes(start, 120), tracker, fleets: merchant }).offers, []);
  const [hail] = evaluateSeaEncounters({ ...input, clock: addMinutes(start, 5 * 60), tracker, fleets: merchant }).offers;
  assert.equal(hail?.kind, 'hail-merchant');

  const otherPirates = passingFleet('canary-corsairs', openOcean);
  const otherAfter20Hours = evaluateSeaEncounters({ ...input, clock: addMinutes(start, 20 * 60), tracker, fleets: otherPirates });
  assert.ok(!otherAfter20Hours.offers.some(({ kind }) => kind === 'pirate-ambush'));
  const after25Hours = { ...input, clock: addMinutes(start, 25 * 60), tracker };
  assert.ok(!evaluateSeaEncounters(after25Hours).offers.some(({ kind }) => kind === 'pirate-ambush'));
  assert.equal(evaluateSeaEncounters({ ...after25Hours, fleets: otherPirates }).offers[0]?.kind, 'pirate-ambush');

  const resolved = markEncounterResolved(tracker, offer, addMinutes(start, 15), 96);
  assert.ok(resolved.cooldownUntilBySourceId[offer.sourceId] - resolved.lastGlobalHour >= 96);
  assert.deepEqual(JSON.parse(JSON.stringify(resolved)), resolved);
  assert.ok(!evaluateSeaEncounters({ ...input, clock: addMinutes(start, 72 * 60), tracker: resolved }).offers.some(({ kind }) => kind === 'pirate-ambush'));
});

test('the director surfaces hail manifests, prioritizes severe weather, and falls back to nearby forage', () => {
  const fleets = passingFleet('iberian-convoy', openOcean);
  const input = encounterInput({ fleets });
  const [hail] = evaluateSeaEncounters(input).offers;
  assert.ok(hail?.kind === 'hail-merchant');
  const detail = inspectAiFleet(fleets, hail.fleetId)!;
  assert.equal(hail.targetPortId, detail.destinationPortId);
  assert.deepEqual(hail.carryingGoods, detail.cargo);

  const stormWorld = windWorld(31);
  const [storm] = evaluateSeaEncounters({ ...input, world: stormWorld }).offers;
  const [captainStorm] = evaluateSeaEncounters({ ...input, world: stormWorld, preset: 'captain' }).offers;
  assert.ok(storm?.kind === 'storm-front');
  assert.ok(captainStorm?.kind === 'storm-front');
  assert.deepEqual(storm.condition, sampleSeaCondition(stormWorld, input.position, input.clock, seed));
  const penalty = (offer: typeof storm) => resolveStormAction({
    condition: offer.condition, action: offer.recommendedAction, qteGrade: 'good',
    seamanshipScore: 60, exposureMultiplier: offer.exposureMultiplier,
  }).hullDamage;
  assert.ok(penalty(storm) < penalty(captainStorm));
  const coast = encounterInput({ position: portEntry('funchal'), scoutingScore: 0 });
  const [forage] = evaluateSeaEncounters(coast).offers;
  assert.ok(forage?.kind === 'coastal-forage');
  assert.ok(forage.nearestLandNm <= 24 && forage.priority < storm.priority);
  assert.deepEqual(evaluateSeaEncounters({ ...coast, position: cellCenter(world.grid, forage.nearestLandCell) }).offers, []);
});

test('floating clues are deterministic by sea cell and period and a resolved clue stays consumed in JSON', () => {
  assert.ok(['deep-water', 'abyss'].includes(depthAt(world, openOcean)!));
  const candidateSeed = Array.from({ length: 64 }, (_, index) => index).find((clueSeed) =>
    evaluateSeaEncounters(encounterInput({ seed: clueSeed, scoutingScore: 100 })).offers[0]?.kind === 'floating-clue',
  );
  assert.notEqual(candidateSeed, undefined);
  const input = encounterInput({ seed: candidateSeed, scoutingScore: 100 });
  const first = evaluateSeaEncounters(input);
  const [clue] = first.offers;
  assert.ok(clue?.kind === 'floating-clue');
  assert.ok(clue.chartPoints > 0 && clue.hintZh.length > 0);
  assert.deepEqual(evaluateSeaEncounters(input), first);
  assert.ok(!evaluateSeaEncounters({ ...input, scoutingScore: 0 }).offers.some(({ kind }) => kind === 'floating-clue'));
  const saved = JSON.parse(JSON.stringify(markEncounterResolved(first.tracker, clue, start))) as typeof first.tracker;
  assert.deepEqual(saved.consumedClueIds, [clue.clueId]);
  const loaded = { ...createEncounterTracker(), consumedClueIds: saved.consumedClueIds };
  assert.ok(!evaluateSeaEncounters({ ...input, tracker: loaded }).offers.some(({ kind }) => kind === 'floating-clue'));
  assert.deepEqual(markEncounterResolved(saved, clue, start).consumedClueIds, [clue.clueId]);
});

test('five-minute encounters on either side of year rollover honor the same cooldown clock', () => {
  const clock: Clock = clockFrom({ year: 1550, month: 12, day: 31, hour: 23, minute: 57 });
  const input = encounterInput({ clock, fleets: passingFleet('iberian-convoy', openOcean) });
  const first = evaluateSeaEncounters(input);
  assert.equal(first.offers[0]?.kind, 'hail-merchant');
  assert.equal(addMinutes(clock, 5).year, 1551);
  assert.deepEqual(evaluateSeaEncounters({ ...input, clock: addMinutes(clock, 5), tracker: first.tracker }).offers, []);
});
