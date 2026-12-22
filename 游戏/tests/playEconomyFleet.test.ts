import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { PORT_ZH, TRADE_GOODS } from '../src/play/catalog.ts';
import {
  assignShipCaptain, buildFleetShip, capturePrizeShip, getFleetBuildPrice, getRefitVolume, getShipMaintenance,
  getShipRefitLimits, getShipyardOptions, refitFleetShip, retireFleetShip, SHIP_BLUEPRINTS, SHIP_MATERIALS,
} from '../src/play/fleet.ts';
import {
  getActiveMarketEvents, getMarketHistory, getMarketRumors, previewTradeQuote, unitPrices,
} from '../src/play/market.ts';
import { borrowBank, cancelAutonomousConvoy, repayBankLoan, setAutonomousConvoy, settleMonthlyTick, unlockAutonomousConvoys } from '../src/play/monthly.ts';
import {
  assignOfficerPost, CORE_OFFICERS, DUKE_CAPTAIN_ID, equipItem, getEffectiveSkills, getOfficerBonuses,
  grantOfficerXp, recruitOfficer, type CoreOfficerId,
} from '../src/play/officers.ts';
import { buySupplies, buyTradeGood, createInitialPlayState, recordVisitedPort, repairHull, sellTradeGood, upgradeHold, type PlayState } from '../src/play/playerState.ts';
import { awardPortReputation, getBankCreditLimit, getPortDevelopment, getPortStock, investInPort, issueTaxPermit, type InvestmentTrack } from '../src/play/ports.ts';
import { evaluateRankAndFleetCap, promoteRank } from '../src/play/ranks.ts';
import type { PlayReduction } from '../src/play/reducer.ts';

const CORE_IDS = Object.keys(CORE_OFFICERS) as CoreOfficerId[];

function next(result: PlayReduction): PlayState {
  if (!result.ok) assert.fail(result.reason);
  return result.state;
}

function recruit(state: PlayState, id: CoreOfficerId): PlayState {
  return next(recruitOfficer(state, id, CORE_OFFICERS[id].originPort, 0));
}

function invest(state: PlayState, portId: string, track: InvestmentTrack, total: number): PlayState {
  for (let remaining = total; remaining > 0; remaining -= 1000) {
    state = next(investInPort(state, portId, track, Math.min(1000, remaining), 0));
  }
  return state;
}

function addCaravel(state: PlayState, captainId: string): PlayState {
  return next(buildFleetShip(state, 'lisbon', 'caravel', 'pine', captainId, 0));
}

test('investment caps spending and changes stock, price impact, tax, service discounts and credit', () => {
  const initial = createInitialPlayState();
  initial.gold = 30000;
  assert.equal(Object.keys(PORT_ZH).length, 10);
  assert.deepEqual(getPortDevelopment(initial, 'angra'), { commerce: 0, industry: 0, trust: 0, investedGold: 0 });
  for (const amount of [0, -10, 11, 1001, Infinity, NaN]) {
    assert.equal(investInPort(initial, 'ceuta', 'commerce', amount, 0).ok, false);
  }
  assert.equal(investInPort(initial, 'constructor', 'commerce', 100, 0).ok, false);
  assert.equal(investInPort(createInitialPlayState(), 'ceuta', 'industry', 1000, 0).ok, true);
  const before = previewTradeQuote(initial, 'ceuta', 'dates', 'buy', 12, 2)!;
  assert.equal(before.taxRate, 0.08);
  const invested = invest(initial, 'ceuta', 'commerce', 2500);
  assert.equal(initial.gold, 30000);
  assert.deepEqual(initial.portDevelopment, {});
  assert.equal(invested.gold, 27500);
  assert.deepEqual(getPortDevelopment(invested, 'ceuta'), { commerce: 250, industry: 0, trust: 0, investedGold: 2500 });
  assert.equal(getPortStock(initial, 'ceuta').includes('linen'), false);
  assert.equal(getPortStock(invested, 'ceuta').includes('linen'), true);
  assert.equal(getBankCreditLimit(invested, 'ceuta') - getBankCreditLimit(initial, 'ceuta'), 1250);
  const lower = previewTradeQuote(invested, 'ceuta', 'dates', 'buy', 12, 2)!;
  assert.ok(lower.nextIndex < before.nextIndex);
  assert.ok(lower.taxRate < before.taxRate);

  assert.equal(issueTaxPermit(invested, 'ceuta', 0).ok, false);
  const trusted = next(awardPortReputation(invested, 'ceuta', { adventure: 15, trade: 25, trust: 85 }));
  const permitted = next(issueTaxPermit(trusted, 'ceuta', 0));
  assert.equal(previewTradeQuote(permitted, 'ceuta', 'dates', 'buy', 12, 2)!.taxGold, 0);
  assert.equal(previewTradeQuote(permitted, 'tunis', 'dates', 'buy', 12, 2)!.taxRate, 0.08);
  assert.equal(issueTaxPermit(permitted, 'ceuta', 0).ok, false);

  let gold = permitted.gold;
  assert.equal(buyTradeGood(permitted, 'ceuta', 'dates', 12, 2).ok, true);
  assert.equal(gold - permitted.gold, previewTradeQuote(trusted, 'ceuta', 'dates', 'buy', 12, 2)!.subtotal);
  assert.equal(getPortDevelopment(permitted, 'ceuta').trust, 87);
  recordVisitedPort(permitted, 'ceuta', 2, '休达');
  gold = permitted.gold;
  assert.equal(buySupplies(permitted, 2, 2, 2).ok, true);
  assert.equal(gold - permitted.gold, 12);
  permitted.ship.hull -= 10;
  gold = permitted.gold;
  assert.equal(repairHull(permitted, 10, 2).ok, true);
  assert.equal(gold - permitted.gold, 100);
  const maxed = invest(invested, 'ceuta', 'commerce', 7500);
  assert.equal(investInPort(maxed, 'ceuta', 'commerce', 10, 2).ok, false);
});

test('buy > sell survives all ports, goods, price indices and active event modifiers', () => {
  const state = recruit(createInitialPlayState(41), 'mate-yusuf');
  const discounted = next(assignOfficerPost(state, 'mate-yusuf', state.flagshipId, 'accountant'));
  discounted.permits = Object.keys(PORT_ZH);
  for (const portId of Object.keys(PORT_ZH)) {
    for (const { id } of TRADE_GOODS) {
      for (let index = 40; index <= 200; index++) assert.ok(unitPrices(portId, id, index).buy > unitPrices(portId, id, index).sell);
    }
    for (const id of getPortStock(discounted, portId)) {
      discounted.marketPrices[portId] = { [id]: { index: 40, updatedDay: 3 } };
      const buy = previewTradeQuote(discounted, portId, id, 'buy', 20, 3)!;
      const sell = previewTradeQuote(discounted, portId, id, 'sell', 20, 3)!;
      assert.equal(buy.taxRate, 0);
      assert.ok(buy.totalPrice > sell.totalPrice);
    }
  }
});

test('market events are regional and deterministic; history preserves previous days and rolls to 30 contiguous samples', () => {
  const seed = 17;
  const timeline = (worldSeed: number) => Array.from({ length: 60 }, (_, day) => getActiveMarketEvents(worldSeed, day));
  const events = timeline(seed);
  assert.deepEqual(events, timeline(seed));
  assert.notDeepEqual(events, timeline(seed + 1));
  assert.deepEqual(new Set(events.flat().map(({ kind }) => kind)), new Set(['harvest-boom', 'shortage', 'royal-charter']));
  const shifted = events.flat().find(({ startDay, portIds, goodId }) =>
    startDay >= 3 && getPortStock(createInitialPlayState(), portIds[0]).includes(goodId),
  )!;
  assert.ok(shifted);
  const [port] = shifted.portIds;
  const state = createInitialPlayState(seed);
  assert.equal(previewTradeQuote(state, port, shifted.goodId, 'buy', 1, shifted.startDay)!.reference,
    unitPrices(port, shifted.goodId, 100).reference * shifted.multiplier);
  assert.ok(getMarketRumors(seed, shifted.startDay - 2, port).some(({ id }) => id === shifted.id));
  assert.ok(!getActiveMarketEvents(seed, shifted.startDay, 'lisbon').some((event) => !event.portIds.includes('lisbon')));

  const sample = settleMonthlyTick(state, 4).state;
  const savedDay = getMarketHistory(sample, 'lisbon', 'rock-salt').at(-1)!;
  sample.gold = 3000;
  assert.equal(buyTradeGood(sample, 'lisbon', 'rock-salt', 15, 7).ok, true);
  assert.equal(sellTradeGood(sample, 'lisbon', 'rock-salt', 3, 7).ok, true);
  const history = getMarketHistory(sample, 'lisbon', 'rock-salt');
  assert.deepEqual(history.map(({ day }) => day), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(history[4], savedDay);
  const quote = previewTradeQuote(sample, 'lisbon', 'rock-salt', 'buy', 1, 7)!;
  assert.equal(sample.marketHistory[7].prices.lisbon['rock-salt'], Math.round(quote.reference * 100) / 100);
  const progressed = settleMonthlyTick(sample, 50).state;
  assert.deepEqual(progressed.marketHistory.map(({ day }) => day), Array.from({ length: 30 }, (_, i) => 21 + i));
  assert.ok(progressed.marketHistory.every(({ prices }) => Object.keys(prices).length === 10));
  assert.equal(state.marketHistory.length, 0);
});

test('every rank requires the next set of gates and the flagship grows sequentially to eight unique captains', () => {
  let state = createInitialPlayState();
  state.gold = 200000;
  const blockers = () => evaluateRankAndFleetCap(state).blockers.map(({ id }) => id);
  const deny = (id: string) => {
    assert.ok(blockers().some((blocker) => blocker === id), `missing blocker ${id}: ${blockers().join(', ')}`);
    assert.equal(promoteRank(state, 0).ok, false);
  };
  const promote = (tier: number, title: string) => {
    assert.deepEqual(blockers(), []);
    state = next(promoteRank(state, 0));
    assert.equal(evaluateRankAndFleetCap(state).rank, title);
    assert.equal(evaluateRankAndFleetCap(state).fleetCap, tier);
    state = addCaravel(state, CORE_IDS[tier - 2]);
    assert.equal(state.fleet.length, tier);
  };
  assert.equal(evaluateRankAndFleetCap(state).fleetCap, 1);
  state = recruit(state, CORE_IDS[0]);
  state.fame = { adventure: 40, trade: 40 };
  deny('singleFame');
  state.fame.adventure = 80;
  state = next(assignOfficerPost(state, CORE_IDS[0], state.flagshipId, 'first-mate'));
  deny('captains');
  state = next(assignOfficerPost(state, CORE_IDS[0], null, null));
  assert.equal(buildFleetShip(state, 'lisbon', 'caravel', 'pine', CORE_IDS[0], 0).ok, false);
  promote(2, 'knight');

  state.fame = { adventure: 120, trade: 80 };
  state = recruit(state, CORE_IDS[1]);
  state = invest(state, 'lisbon', 'commerce', 500);
  state = invest(state, 'ceuta', 'commerce', 500);
  deny('singlePortInvestment');
  state = invest(state, 'lisbon', 'commerce', 500);
  promote(3, 'baronet');

  state.fame.adventure = 340;
  state = recruit(state, CORE_IDS[2]);
  state = invest(state, 'lisbon', 'commerce', 1500);
  deny('totalInvestment');
  state = invest(state, 'ceuta', 'commerce', 500);
  promote(4, 'baron');

  state.fame = { adventure: 601, trade: 299 };
  state = recruit(state, CORE_IDS[3]);
  state = invest(state, 'lisbon', 'industry', 3500);
  state = invest(state, 'ceuta', 'commerce', 3000);
  deny('fameEach');
  state.fame = { adventure: 600, trade: 300 };
  deny('investingPorts');
  state = invest(state, 'lagos', 'industry', 10);
  promote(5, 'viscount');

  state.fame = { adventure: 1200, trade: 600 };
  state = recruit(state, CORE_IDS[4]);
  state = invest(state, 'lisbon', 'commerce', 3000);
  state = invest(state, 'lisbon', 'industry', 2000);
  state = invest(state, 'ceuta', 'industry', 5000);
  state = invest(state, 'lagos', 'industry', 5000);
  deny('convoyCharter');
  state = next(unlockAutonomousConvoys(state, 0));
  promote(6, 'earl');

  state.fame = { adventure: 2300, trade: 1100 };
  state = recruit(state, CORE_IDS[5]);
  for (const id of CORE_IDS.slice(0, 5)) state = next(grantOfficerXp(state, id, 200));
  state = invest(state, 'lisbon', 'industry', 3000);
  state = invest(state, 'ceuta', 'industry', 2000);
  state = invest(state, 'tunis', 'commerce', 10000);
  state = invest(state, 'tunis', 'industry', 10000);
  state = invest(state, 'angra', 'industry', 5000);
  deny('fullCaptains');
  state = next(grantOfficerXp(state, CORE_IDS[5], 200));
  promote(7, 'marquis');

  state.fame = { adventure: 3800, trade: 1800 };
  state = invest(state, 'safi', 'commerce', 10000);
  state = invest(state, 'safi', 'industry', 10000);
  state = invest(state, 'las-palmas', 'commerce', 10000);
  state = invest(state, 'funchal', 'industry', 10000);
  state = invest(state, 'ribeira-grande', 'commerce', 8000);
  deny('homeDevelopment');
  state = invest(state, 'lisbon', 'commerce', 3000);
  assert.equal(recruitOfficer(state, DUKE_CAPTAIN_ID, 'lisbon', 0).ok, false);
  assert.deepEqual(blockers(), []);
  const missingCore = structuredClone(state);
  delete missingCore.officers['mate-tariq'];
  assert.equal(promoteRank(missingCore, 0).ok, false);
  state = next(promoteRank(state, 0));
  assert.equal(evaluateRankAndFleetCap(state).rank, 'duke');
  assert.equal(buildFleetShip(state, 'lisbon', 'caravel', 'pine', CORE_IDS[0], 0).ok, false);
  state = next(recruitOfficer(state, DUKE_CAPTAIN_ID, 'lisbon', 0));
  state = addCaravel(state, DUKE_CAPTAIN_ID);
  assert.equal(state.fleet.length, 8);
  assert.equal(new Set(state.fleet.map(({ captainId }) => captainId)).size, 8);
  assert.equal(evaluateRankAndFleetCap(state).nextTier, null);
  assert.equal(promoteRank(state, 0).ok, false);
});

test('shipyard industry, materials, refit volume, captain swaps and prize crews enforce independent constraints', () => {
  let state = createInitialPlayState();
  state.gold = 100000;
  state.fame.adventure = 80;
  state = recruit(recruit(state, 'mate-inacio'), 'mate-beatriz');
  state = next(promoteRank(state, 0));
  assert.equal(Object.keys(SHIP_BLUEPRINTS).length, 5);
  assert.equal(Object.keys(SHIP_MATERIALS).length, 4);
  assert.deepEqual(getShipyardOptions(state, 'lisbon'), { blueprints: ['caravel'], materials: ['pine'], maxGunCaliber: 6 });
  assert.equal(buildFleetShip(state, 'lisbon', 'galleon', 'pine', 'mate-inacio', 0).ok, false);
  assert.equal(buildFleetShip(state, 'lisbon', 'caravel', 'copper', 'mate-inacio', 0).ok, false);
  state = invest(state, 'lisbon', 'industry', 7500);
  assert.equal(getShipyardOptions(state, 'lisbon')!.maxGunCaliber, 24);
  const before = state.gold;
  state = next(buildFleetShip(state, 'lisbon', 'galleon', 'copper', 'mate-inacio', 0));
  const galleon = state.fleet[1];
  assert.equal(galleon.kind, 'carrack');
  assert.equal(galleon.maxHull, 308);
  assert.equal(getShipMaintenance(galleon), 122);
  assert.equal(before - state.gold, getFleetBuildPrice('galleon', 'copper'));
  assert.equal(assignShipCaptain(state, state.flagshipId, 'mate-beatriz').ok, false);
  state = next(assignShipCaptain(state, galleon.id, 'mate-beatriz'));
  assert.equal(state.officers['mate-inacio'].assignedShipId, null);
  assert.equal(state.officers['mate-beatriz'].assignedShipId, galleon.id);
  const oversize = { cargoHold: 250, gunSlots: 32, crewBerths: 100 };
  assert.ok(getRefitVolume(oversize) > getShipRefitLimits('galleon', 750).volume);
  assert.equal(refitFleetShip(state, galleon.id, oversize, 0).ok, false);
  assert.equal(refitFleetShip(state, galleon.id, { cargoHold: 190, gunSlots: -1, crewBerths: 90 }, 0).ok, false);
  const refit = { cargoHold: 180, gunSlots: 30, crewBerths: 95 };
  state = next(refitFleetShip(state, galleon.id, refit, 0));
  assert.deepEqual(state.fleet[1].refit, refit);

  const flagshipRefit = { cargoHold: 95, gunSlots: 10, crewBerths: 35 };
  state = next(refitFleetShip(state, state.flagshipId, flagshipRefit, 0));
  assert.equal(state.ship.holdBonus, 15);
  assert.equal(upgradeHold(state, 0).ok, false);
  assert.equal(retireFleetShip(state, state.flagshipId, 0).ok, false);
  const prize = { blueprintId: 'caravel', materialId: 'pine', crew: 9, hull: 50 } as const;
  assert.equal(capturePrizeShip(state, { ...prize, crew: 10 }, 'mate-inacio', 0).ok, false);
  state = next(retireFleetShip(state, galleon.id, 0));
  assert.equal(capturePrizeShip(state, prize, 'mate-inacio', 0).ok, false);
  state = next(capturePrizeShip(state, { ...prize, crew: 10 }, 'mate-inacio', 0));
  assert.equal(state.fleet[1].hull, 50);
  assert.equal(state.fleet[1].crew, 10);
  assert.notEqual(state.fleet[1].id, galleon.id);
});

test('six named officers retain their posts, XP and equipment and expose ship-local skills', () => {
  let state = createInitialPlayState();
  assert.equal(recruitOfficer(state, 'mate-beatriz', 'lisbon', 0).ok, false);
  for (const id of CORE_IDS) {
    state = recruit(state, id);
    const def = CORE_OFFICERS[id];
    state = next(assignOfficerPost(state, id, state.flagshipId, def.recommendedRole));
    assert.equal(state.officers[id].originPort, def.originPort);
    assert.equal(state.officers[id].assignedRole, def.recommendedRole);
  }
  assert.equal(recruitOfficer(state, 'mate-inacio', 'lisbon', 0).ok, false);
  assert.equal(assignOfficerPost(state, 'mate-inacio', state.flagshipId, 'accountant').ok, false);
  assert.equal(equipItem(state, 'mate-yusuf', 'weapon', 'compass').ok, false);
  const bonuses = getOfficerBonuses(state);
  assert.ok(bonuses.taxReliefRate > 0 && bonuses.bargainRate > 0 && bonuses.medicalRelief > 0 && bonuses.chartingBonus > 0);
  assert.equal(getOfficerBonuses(state, 'ship-2').combatBonus, 0);
  state = next(grantOfficerXp(state, 'mate-beatriz', 200));
  state = next(equipItem(state, 'mate-beatriz', 'instrument', 'spyglass'));
  state = next(equipItem(state, state.playerProfile.id, 'weapon', 'cutlass'));
  assert.equal(getEffectiveSkills(state.officers['mate-beatriz']).sailing, 55);
  assert.equal(state.officers['mate-beatriz'].level, 3);
  assert.ok(getOfficerBonuses(state).chartingBonus > bonuses.chartingBonus);
  assert.ok(getOfficerBonuses(state).combatBonus > bonuses.combatBonus);
});

test('monthly ticks charge salaries and maintenance, compound interest, and collect arrears once per period', () => {
  let state = recruit(createInitialPlayState(), 'mate-inacio');
  state.gold = 1000;
  state.bankGold = 1000;
  assert.equal(borrowBank(state, 'ceuta', 301, 1).ok, false);
  state = next(borrowBank(state, 'ceuta', 300, 1));
  const { state: closed, settlements } = settleMonthlyTick(state, 61);
  assert.deepEqual(settlements.map(({ day, depositInterest, loanInterest, crewWages, officerWages, maintenance }) =>
    [day, depositInterest, loanInterest, crewWages, officerWages, maintenance]), [[30, 30, 30, 28, 28, 24], [60, 30, 33, 28, 28, 24]]);
  assert.equal(closed.gold, 1140);
  assert.equal(closed.bankGold, 1060);
  assert.equal(closed.loanGold, 363);
  assert.equal(state.loanGold, 300);
  assert.deepEqual(settleMonthlyTick(closed, 61), { state: closed, settlements: [] });
  assert.equal(repayBankLoan(closed, 364, 61).ok, false);
  assert.equal(next(repayBankLoan(closed, 363, 61)).loanGold, 0);

  state.gold = 5;
  const unpaid = settleMonthlyTick(state, 30);
  assert.equal(unpaid.state.gold, 0);
  assert.equal(unpaid.state.upkeepArrears, 75);
  unpaid.state.gold = 200;
  const caughtUp = settleMonthlyTick(unpaid.state, 60);
  assert.equal(caughtUp.state.gold, 45);
  assert.equal(caughtUp.state.upkeepArrears, 0);
  const newLoan = next(borrowBank(createInitialPlayState(), 'lisbon', 100, 30));
  assert.equal(newLoan.loanGold, 100);
  assert.equal(newLoan.lastSettledMonth, 1);
  assert.equal(next(repayBankLoan(newLoan, 100, 60)).loanGold, 10);
});

test('an earl can assign an idle ship to mature ports and deterministic convoys produce profit or danger', () => {
  let state = recruit(createInitialPlayState(), 'mate-inacio');
  state.rank = 5;
  state.gold = 30000;
  state = invest(state, 'lisbon', 'commerce', 5500);
  state = invest(state, 'lisbon', 'industry', 5500);
  state = invest(state, 'ceuta', 'commerce', 2500);
  state = addCaravel(state, 'mate-inacio');
  state = next(unlockAutonomousConvoys(state, 1));
  const route = { shipId: state.fleet[1].id, captainId: 'mate-inacio', originPort: 'lisbon', destinationPort: 'ceuta' };
  assert.equal(setAutonomousConvoy(state, route, 1).ok, false);
  state.rank = 6;
  assert.equal(setAutonomousConvoy(state, { ...route, destinationPort: 'lagos' }, 1).ok, false);
  state = next(setAutonomousConvoy(state, route, 1));
  assert.equal(setAutonomousConvoy(state, route, 1).ok, false);
  assert.equal(retireFleetShip(state, route.shipId, 2).ok, false);

  const outcomes = new Set();
  for (let seed = 1; seed <= 32; seed++) {
    const input = { ...state, worldSeed: seed };
    const tick = settleMonthlyTick(input, 30);
    assert.deepEqual(settleMonthlyTick(input, 30), tick);
    const [voyage] = tick.settlements[0].convoys;
    outcomes.add(voyage.status);
    assert.equal(tick.state.gold, input.gold - tick.settlements[0].paidGold + voyage.netGold);
    if (voyage.status === 'danger') {
      assert.ok(voyage.netGold < 0 && tick.state.fleet[1].hull < input.fleet[1].hull);
      assert.ok(tick.state.log.some(({ text }) => text.includes('遇险')));
    } else {
      assert.ok(voyage.netGold > 0);
    }
  }
  assert.deepEqual(outcomes, new Set(['profit', 'danger']));
  state = next(cancelAutonomousConvoy(state, route.shipId, 2));
  assert.equal(settleMonthlyTick(state, 30).settlements[0].convoys.length, 0);
});
