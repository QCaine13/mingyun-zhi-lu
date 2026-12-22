import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { loadWorld } from '../tools/world/load.ts';
import { DISCOVERIES, PORT_MARKETS, TRADE_GOODS } from '../src/play/catalog.ts';
import { checkDiscoveries } from '../src/play/discoveries.ts';
import { MARKET_TUNING, regressedIndex, settleBuy, settleSell, unitPrices } from '../src/play/market.ts';
import {
  acceptCommission,
  appendLog,
  applySeaDay,
  buyNewShip,
  buySupplies,
  buyTradeGood,
  claimCommission,
  createInitialPlayState,
  depositBank,
  hireCrew,
  recordDiscoveries,
  reportDiscoveries,
  sellTradeGood,
  setRationRate,
  shipCapacity,
  upgradeHold,
  usedHold,
  withdrawBank,
} from '../src/play/playerState.ts';
import { assignOfficerPost, equipItem, recruitOfficer } from '../src/play/officers.ts';
import { crewSpeedFactor, getDailyProvisionConsumption, getProvisionSummary, nearestPlayablePort, settleDaysAtSea } from '../src/play/provisions.ts';

test('all port markets have disjoint supplies/demands and preserve buy > sell invariant', () => {
  for (const [portId, market] of Object.entries(PORT_MARKETS)) {
    const supplySet = new Set(market.supplies);
    for (const d of market.demands) {
      assert.equal(supplySet.has(d), false, `${portId} repeats ${d} in supplies & demands`);
    }
    for (const good of TRADE_GOODS) {
      for (const idx of [MARKET_TUNING.MIN_INDEX, 100, MARKET_TUNING.MAX_INDEX]) {
        const p = unitPrices(portId, good.id, idx);
        assert.ok(p.buy > p.sell, `${portId}/${good.id}@${idx}: buy ${p.buy} must exceed sell ${p.sell}`);
        assert.ok(p.sell >= 1);
      }
    }
  }
});

test('market chunk settlement yields diminishing returns on dumping & regresses toward 100 without overshoot', () => {
  const s1 = settleSell('ceuta', 'rock-salt', 100, 12);
  const s2 = settleSell('ceuta', 'rock-salt', 100, 24);
  assert.ok(s2.totalPrice < s1.totalPrice * 2, 'dumping 24 units must earn strictly less than 2x selling 12');
  assert.ok(s2.nextIndex < s1.nextIndex);

  const b1 = settleBuy('lisbon', 'rock-salt', 100, 9);
  assert.equal(b1.nextIndex, 103);

  assert.equal(regressedIndex({ index: 112, updatedDay: 10 }, 15), 107);
  assert.equal(regressedIndex({ index: 112, updatedDay: 10 }, 99), 100);
  assert.equal(regressedIndex({ index: 88, updatedDay: 10 }, 25), 100);
  assert.equal(regressedIndex({ index: 88, updatedDay: 10 }, 15), 93);
});

test('provisions: 5-day span with 3 days of food produces exact 2 starvation days and compounds deaths cleanly', () => {
  assert.equal(getDailyProvisionConsumption(0), 0);
  assert.equal(getDailyProvisionConsumption(10), 1);
  assert.equal(getDailyProvisionConsumption(14), 2);

  // 20 crew => daily = 2; food=6 covers 3 days, water=20 covers all 5 -> 2 starvation days
  const out = settleDaysAtSea({ food: 6, water: 20, crew: 20 }, 5);
  assert.equal(out.daysSettled, 5);
  assert.equal(out.starvationDays, 2);
  assert.equal(out.food, 0);
  assert.equal(out.water, 10);
  // Day 4: ceil(20 * 0.1) = 2 -> crew 18; Day 5: ceil(18 * 0.1) = 2 -> crew 16
  assert.equal(out.deaths, 4);
  assert.equal(out.crew, 16);
  assert.equal(out.adrift, false);

  // Both short doubles death rate
  const bothOut = settleDaysAtSea({ food: 0, water: 0, crew: 20 }, 1);
  assert.equal(bothOut.deaths, 4);
  assert.equal(bothOut.crew, 16);

  // Zero crew halts simulation mid-span with adrift=true
  const deadOut = settleDaysAtSea({ food: 0, water: 0, crew: 1 }, 5);
  assert.equal(deadOut.daysSettled, 1);
  assert.equal(deadOut.crew, 0);
  assert.equal(deadOut.adrift, true);

  assert.equal(getProvisionSummary(0, 10, 10).status, 'exhausted');
  assert.equal(getProvisionSummary(3, 10, 10).status, 'low');
  assert.equal(getProvisionSummary(10, 10, 10).status, 'normal');
  assert.equal(crewSpeedFactor(0, 10), 0);
  assert.equal(crewSpeedFactor(10, 10), 1);
});

test('ration rates account for fractional stores, crew health and morale with shipboard medical relief', () => {
  for (const [rationRate, remaining] of [[0.5, 21], [0.75, 19.5], [1, 18], [1.2, 16.8]] as const) {
    const state = createInitialPlayState();
    const changed = setRationRate(state, rationRate);
    assert.ok(changed.ok);
    const original = structuredClone(changed.state);
    const out = applySeaDay(changed.state, 3, 3);
    assert.equal(out.food, remaining);
    assert.equal(out.water, remaining);
    assert.equal(changed.state.fleet[0].food, remaining);
    assert.equal(changed.state.fleet[0].water, remaining);
    assert.equal(state.ship.food, 24);
    assert.equal(state.rationRate, 1);
    for (let day = 1; day <= 3; day++) applySeaDay(original, 1, day);
    assert.deepEqual(changed.state, original);
  }
  const initial = createInitialPlayState();
  const restricted = setRationRate(initial, 0.5);
  assert.ok(restricted.ok);
  const withDoctor = recruitOfficer(restricted.state, 'mate-helena', 'funchal', 0);
  assert.ok(withDoctor.ok);
  const onDuty = assignOfficerPost(withDoctor.state, 'mate-helena', initial.flagshipId, 'surgeon');
  assert.ok(onDuty.ok);
  const equipped = equipItem(onDuty.state, 'mate-helena', 'instrument', 'herbal-kit');
  assert.ok(equipped.ok);
  const untreated = applySeaDay(restricted.state, 4, 4);
  const treated = applySeaDay(equipped.state, 4, 4);
  assert.equal(untreated.crewHealth, 76);
  assert.equal(treated.morale, 80);
  assert.ok(treated.crewHealth > untreated.crewHealth);
  const safe = setRationRate(restricted.state, 1.2);
  assert.ok(safe.ok);
  assert.ok(applySeaDay(safe.state, 1, 5).crewHealth > untreated.crewHealth);
});

test('monthly wages use the crew at the boundary on a multi-day sail and harbor rest advances the same clock', () => {
  const voyage = createInitialPlayState();
  voyage.ship.food = voyage.ship.water = 2;
  voyage.bankGold = 1000;
  const stepped = structuredClone(voyage);
  const crossed = applySeaDay(voyage, 4, 32);
  for (let day = 29; day <= 32; day++) applySeaDay(stepped, 1, day);
  assert.deepEqual(voyage.ship, stepped.ship);
  assert.equal(voyage.gold, stepped.gold);
  assert.equal(crossed.crew, 6);
  assert.equal(voyage.gold, 1500 - 24 - 11 * 2);
  assert.equal(voyage.bankGold, 1030);
  const rested = createInitialPlayState();
  appendLog(rested, 31, '旅馆歇宿');
  assert.equal(rested.ship.food, 24);
  assert.equal(rested.gold, 1448);
  assert.equal(rested.marketHistory.at(-1)?.day, 31);
});

test('nearestPlayablePort selects true minimum and breaks ties cleanly', () => {
  const { world } = loadWorld();
  const playable = new Set(['lisbon', 'ceuta', 'cadiz', 'tunis', 'lagos', 'funchal', 'safi', 'las-palmas', 'angra', 'ribeira-grande']);
  assert.equal(nearestPlayablePort(world, [-5.4, 35.9], playable), 'ceuta');
  assert.equal(nearestPlayablePort(world, [10.1, 36.8], playable), 'tunis');
  assert.equal(nearestPlayablePort(world, [-16.9, 32.6], playable), 'funchal');
  assert.equal(nearestPlayablePort(world, [-27.2, 38.6], playable), 'angra');
  assert.equal(nearestPlayablePort(world, [-23.6, 14.9], playable), 'ribeira-grande');
});

test('discoveries avoid tunneling at max step displacement and reward once on sight + report', () => {
  const strait = DISCOVERIES.find((d) => d.id === 'strait-of-gibraltar')!;
  const found = new Set<string>();
  const startLon = strait.location[0] - 1.5;
  let caught = false;
  // Step along latitude in ~0.04° increments (~2.0 nm << 56 nm diameter)
  for (let lon = startLon; lon <= strait.location[0] + 1.5; lon += 0.04) {
    const fresh = checkDiscoveries([lon, strait.location[1]], found);
    for (const d of fresh) {
      found.add(d.id);
      if (d.id === strait.id) caught = true;
    }
  }
  assert.equal(caught, true);

  const st = createInitialPlayState();
  const fame = recordDiscoveries(st, [strait], 2);
  assert.equal(fame, strait.fame);
  assert.equal(recordDiscoveries(st, [strait], 3), 0); // never awards twice
  const rep1 = reportDiscoveries(st, 4);
  assert.equal(rep1.count, 1);
  assert.equal(rep1.goldEarned, strait.gold);
  assert.equal(reportDiscoveries(st, 5).count, 0); // never pays twice
});

test('full economic gameplay actions: trade, hold limits, supplies, crew, shipyard, commissions, banking', () => {
  const st = createInitialPlayState();
  assert.equal(usedHold(st.ship), 48); // 24 food + 24 water

  // Buy 20 rock-salt in Lisbon, sail to Ceuta & sell profitably
  const b = buyTradeGood(st, 'lisbon', 'rock-salt', 20, 0);
  assert.equal(b.ok, true);
  assert.equal(st.ship.cargo['rock-salt'], 20);
  const s = sellTradeGood(st, 'ceuta', 'rock-salt', 20, 3);
  assert.equal(s.ok, true);
  assert.ok(st.gold > 1500);
  assert.ok(st.fame.trade > 0);

  // Atlantic triangle: buy cane-sugar in Funchal, sell in Lisbon profitably & test dual-island commission
  const bSugar = buyTradeGood(st, 'funchal', 'cane-sugar', 10, 4);
  assert.equal(bSugar.ok, true);
  const sSugar = sellTradeGood(st, 'lisbon', 'cane-sugar', 10, 6);
  assert.equal(sSugar.ok, true);
  assert.equal(acceptCommission(st, 'comm-atlantic-islands', 6).ok, true);
  assert.equal(claimCommission(st, 'comm-atlantic-islands', 6).ok, false);
  st.visitedPorts.push('funchal', 'las-palmas');
  assert.equal(claimCommission(st, 'comm-atlantic-islands', 7).ok, true);

  // Ceuta salt commission completion & one-time claim
  assert.equal(acceptCommission(st, 'comm-ceuta-salt', 3).ok, true);
  assert.equal(claimCommission(st, 'comm-ceuta-salt', 3).ok, true);
  assert.equal(claimCommission(st, 'comm-ceuta-salt', 3).ok, false);

  // Supplies & crew hire
  assert.equal(buySupplies(st, 4, 4, 3).ok, true);
  assert.equal(hireCrew(st, 2, 3).ok, true);

  // Shipyard hold expansion & upgrade to carrack
  st.gold += 15000;
  assert.equal(upgradeHold(st, 4).ok, true);
  assert.equal(shipCapacity(st.ship), 100);
  assert.equal(buyNewShip(st, 'carrack', 4).ok, true);
  assert.equal(st.ship.kind, 'carrack');

  // Bank deposit & withdraw
  assert.equal(depositBank(st, 500, 4).ok, true);
  assert.equal(st.bankGold, 500);
  assert.equal(withdrawBank(st, 200, 4).ok, true);
  assert.equal(st.bankGold, 300);
});
