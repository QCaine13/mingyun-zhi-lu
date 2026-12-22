import { disruptAiFleet, hailMerchantFleet, type AiFleetSimulation } from '../sail/aiFleets.ts';
import { addMinutes, clockFrom, MINUTES_PER_DAY } from '../sail/calendar.ts';
import { resolveStormAction, type CoastalForageOutcome } from '../sail/hazards.ts';
import { GOODS_BY_ID, PORT_MARKETS, PORT_ZH } from './catalog.ts';
import {
  buildFleetShip, getFleetBuildPrice, getShipMaintenance, getShipyardOptions, refitFleetShip, type ShipBlueprintId, type ShipMaterialId,
} from './fleet.ts';
import {
  currentPortIndex, getActiveMarketEvents, getActiveSeaMarketShocks, MARKET_TUNING, previewTradeQuote, unitPrices,
} from './market.ts';
import { borrowBank, MONTHLY_TUNING, repayBankLoan, setAutonomousConvoy, settleMonthsInPlace, unlockAutonomousConvoys } from './monthly.ts';
import { assignOfficerPost, CORE_OFFICERS, DUKE_CAPTAIN_ID, equipItem, grantOfficerXp, isFullCaptain, recruitOfficer } from './officers.ts';
import {
  applySeaDay, buyNewShip, buySupplies, buyTradeGood, createInitialPlayState, depositBank, freeHold, hireCrew,
  recordVisitedPort, repairHull, sellTradeGood, setRationRate, upgradeHold, type PlayState, type SeaMarketShock,
} from './playerState.ts';
import { awardPortReputation, getBankCreditLimit, getPortDevelopment, getPortStock, investInPort, type InvestmentTrack } from './ports.ts';
import { getDailyProvisionConsumption } from './provisions.ts';
import { evaluateRankAndFleetCap, promoteRank, type RankTier } from './ranks.ts';
import { seededRoll } from './random.ts';
import type { PlayReduction } from './reducer.ts';
import {
  applyCoastalForageToPlayState, applyCrewHealthDayToPlayState, applyFleetDisruptionToPlayState,
  applyStormOutcomeToPlayState, recordMerchantHail,
} from './seaBridge.ts';

export type EconomyArchetype = 'starter-trader' | 'leveraged-investor' | 'exploit-prober' | 'convoy-sea-shock';

export interface EconomySimReport {
  readonly archetype: EconomyArchetype;
  readonly seed: number;
  readonly daysSimulated: number;
  readonly startingGold: number;
  readonly endingGold: number;
  readonly peakGold: number;
  readonly netWorth: number;
  readonly endingRank: RankTier;
  readonly endingFleetSize: number;
  readonly dayReached4Ships: number | null;
  readonly dayReached8Ships: number | null;
  readonly bankrupt: boolean;
  readonly arrearsMonths: number;
  readonly minPriceIndex: number;
  readonly maxPriceIndex: number;
  readonly warnings: readonly string[];
  readonly diagnostics: Readonly<EconomyDiagnostics>;
}

interface EconomyDiagnostics {
  portsVisited: number;
  completedVoyages: number;
  shippedUnits: number;
  samePortRoundTrips: number;
  nonLossRoundTrips: number;
  samePortNetGold: number;
  bulkSaleProbes: number;
  lowestDumpIndex: number;
  highestBuyIndex: number;
  depositedGold: number;
  borrowedGold: number;
  repaidGold: number;
  loanInterestGold: number;
  endingLoanGold: number;
  endingArrears: number;
  upkeepPaid: number;
  convoyNetGold: number;
  investedGold: number;
  industrialRefits: number;
  hailedFleets: number;
  securedLanes: number;
  repeatedShocks: number;
  expiredShockMarkets: number;
  peakEventMultiplier: number;
  storms: number;
  medicalDays: number;
  forages: number;
  minimumCrewHealth: number;
  minimumHull: number;
}

const ARCHETYPES = ['starter-trader', 'leveraged-investor', 'exploit-prober', 'convoy-sea-shock'] as const;
const PORTS = ['lisbon', 'lagos', 'cadiz', 'ceuta', 'tunis', 'funchal', 'safi', 'las-palmas', 'angra', 'ribeira-grande'] as const;
type PortId = (typeof PORTS)[number];

// Rounded nautical miles between sea entries from the current 10-port navigation grid.
const DISTANCE_NM = [
  [0, 135, 252, 319, 1142, 545, 383, 737, 841, 1706],
  [0, 128, 195, 1019, 534, 296, 655, 925, 1632],
  [0, 74, 898, 631, 308, 694, 1042, 1658],
  [0, 824, 664, 312, 725, 1108, 1664],
  [0, 1488, 1136, 1549, 1932, 2488],
  [0, 393, 291, 665, 1201],
  [0, 429, 1030, 1353],
  [0, 876, 991],
  [0, 1483],
  [0],
] as const;

const FIRST_TOUR: readonly PortId[] = [
  'lagos', 'cadiz', 'ceuta', 'tunis', 'lisbon', 'funchal', 'lisbon', 'safi', 'lisbon',
  'cadiz', 'ceuta', 'lisbon', 'funchal', 'las-palmas', 'ribeira-grande', 'funchal', 'angra', 'lisbon',
];
const TRADE_TOUR: readonly PortId[] = [
  'lagos', 'cadiz', 'ceuta', 'lisbon', 'safi', 'lisbon', 'funchal', 'lisbon',
  'cadiz', 'tunis', 'ceuta', 'lisbon', 'funchal', 'las-palmas', 'safi', 'lisbon',
];
const ECOLOGY_INTRO: readonly PortId[] = ['funchal', 'lisbon'];
const EARLY_PROJECTS: Partial<Record<PortId, Partial<Record<InvestmentTrack, number>>>> = {
  lisbon: { commerce: 250 }, cadiz: { industry: 100 }, ceuta: { commerce: 100 },
};
const LATE_PROJECTS: Partial<Record<PortId, Record<InvestmentTrack, number>>> = {
  lisbon: { commerce: 850, industry: 850 }, lagos: { commerce: 650, industry: 450 },
  cadiz: { commerce: 650, industry: 750 }, ceuta: { commerce: 700, industry: 700 },
  funchal: { commerce: 850, industry: 650 }, safi: { commerce: 800, industry: 750 },
  'las-palmas': { commerce: 800, industry: 650 },
};
const TRACKS: readonly InvestmentTrack[] = ['commerce', 'industry'];
const CORE_BY_PORT = Object.entries(CORE_OFFICERS).map(([id, officer]) => ({ id, port: officer.originPort }));
const START_CLOCK = clockFrom({ year: 1550, month: 3, day: 15 });
const MAX_DAYS = 365;

interface Crossing {
  from: PortId;
  to: PortId;
  departed: number;
  arrives: number;
  goodId: string | null;
  quantity: number;
  cost: number;
}

interface Run {
  archetype: EconomyArchetype;
  state: PlayState;
  port: PortId;
  nextStop: number;
  crossing: Crossing | null;
  day: number;
  lastArrivalDay: number;
  seed: number;
  startingGold: number;
  peakGold: number;
  arrearsMonths: number;
  dayReached4Ships: number | null;
  dayReached8Ships: number | null;
  minPriceIndex: number;
  maxPriceIndex: number;
  diagnostics: EconomyDiagnostics;
  openShocks: Map<string, SeaMarketShock>;
  warnings: Set<string>;
}

function adopt(run: Run, result: PlayReduction): boolean {
  if (!result.ok) return false;
  run.state = result.state;
  recordPeakCash(run);
  return true;
}

function recordPeakCash(run: Run): void {
  run.peakGold = Math.max(run.peakGold, run.state.gold);
}

function purchased(run: Run, port: PortId, goodId: string, quantity: number): number {
  const gold = run.state.gold;
  return buyTradeGood(run.state, port, goodId, quantity, run.day).ok ? gold - run.state.gold : 0;
}

function observeIndex(run: Run, index: number): void {
  if (!Number.isFinite(index) || index < MARKET_TUNING.MIN_INDEX || index > MARKET_TUNING.MAX_INDEX) {
    run.warnings.add('市场指数超界');
  } else {
    run.minPriceIndex = Math.min(run.minPriceIndex, index);
    run.maxPriceIndex = Math.max(run.maxPriceIndex, index);
  }
}

function quoteMultiplier(run: Run, portId: string, goodId: string): number {
  const { state, day } = run;
  const quote = previewTradeQuote(state, portId, goodId, 'sell', 1, day)!;
  const index = currentPortIndex(state.marketPrices, portId, goodId, day);
  return quote.reference / unitPrices(portId, goodId, index).reference;
}

function observeMarkets(run: Run): void {
  const { state, day, diagnostics } = run;
  // Untouched market pairs are 100; observe both saved impacts and the daily regressed values.
  for (const [portId, prices] of Object.entries(state.marketPrices)) {
    for (const [goodId, entry] of Object.entries(prices)) {
      observeIndex(run, entry.index);
      observeIndex(run, currentPortIndex(state.marketPrices, portId, goodId, day));
    }
  }
  const active = getActiveSeaMarketShocks(state, day);
  const observed = new Set<string>();
  for (const shock of active) {
    run.openShocks.set(shock.id, shock);
    const key = `${shock.portId}:${shock.goodId}`;
    if (observed.has(key)) continue;
    observed.add(key);
    const multiplier = quoteMultiplier(run, shock.portId, shock.goodId);
    diagnostics.peakEventMultiplier = Math.max(diagnostics.peakEventMultiplier, multiplier);
    if (!Number.isFinite(multiplier) || multiplier > MARKET_TUNING.MAX_EVENT_MULTIPLIER + 1e-9
      || multiplier < MARKET_TUNING.MIN_EVENT_MULTIPLIER - 1e-9) {
      run.warnings.add('海况叠加倍率超界');
    }
  }
  for (const [id, { portId, goodId, endDay }] of run.openShocks) {
    if (day <= endDay || observed.has(`${portId}:${goodId}`)) continue;
    const normal = getActiveMarketEvents(run.seed, day, portId).find((event) => event.goodId === goodId)?.multiplier ?? 1;
    if (Math.abs(quoteMultiplier(run, portId, goodId) - normal) > 1e-9) run.warnings.add('海况断供到期后价格未回落');
    diagnostics.expiredShockMarkets++;
    run.openShocks.delete(id);
  }
}

function drawUpkeep(run: Run): void {
  for (const month of settleMonthsInPlace(run.state, run.day)) {
    run.arrearsMonths += Number(month.arrears > 0);
    run.diagnostics.upkeepPaid += month.paidGold;
    run.diagnostics.loanInterestGold += month.loanInterest;
    run.diagnostics.convoyNetGold += month.convoys.reduce((sum, convoy) => sum + convoy.netGold, 0);
  }
  recordPeakCash(run);
}

function finance(run: Run): void {
  const { state, day, port, diagnostics } = run;
  if (run.archetype !== 'leveraged-investor') return;
  if (day >= 45 && state.loanGold > 0 && state.gold > state.loanGold + 12000) {
    const payment = state.loanGold;
    if (adopt(run, repayBankLoan(state, payment, day))) diagnostics.repaidGold += payment;
    return;
  }
  if (day < 105 && (day === 1 || (state.rank >= 3 && state.gold < 9000))) {
    const credit = getBankCreditLimit(state, port) - state.loanGold;
    if (credit >= 200 && adopt(run, borrowBank(state, port, credit, day))) diagnostics.borrowedGold += credit;
  }
  if (day >= 45 && run.state.bankGold === 0 && run.state.gold >= 28000 && depositBank(run.state, 2000, day).ok) {
    diagnostics.depositedGold += 2000;
  }
}

function developPorts(run: Run): void {
  const { day, port } = run;
  const early = run.state.fleet.length < 4;
  const plan = (early ? EARLY_PROJECTS : LATE_PROJECTS)[port];
  if (!plan) return;

  const investor = run.archetype === 'leveraged-investor';
  const reserve = early ? 3300 : investor ? 12500 : 16500;
  let budget = early ? 2500 : investor ? 6500 : 4500;
  const order: readonly InvestmentTrack[] = !early && investor && getPortDevelopment(run.state, port).commerce >= 550
    ? ['industry', 'commerce'] : TRACKS;
  for (const track of order) {
    const desired = plan[track] ?? 0;
    const need = (desired - getPortDevelopment(run.state, port)[track]) * 10;
    let gold = Math.min(need, budget, Math.floor((run.state.gold - reserve) / 10) * 10);
    while (gold >= 10) {
      const amount = Math.min(1000, gold);
      if (!adopt(run, investInPort(run.state, port, track, amount, day))) break;
      budget -= amount;
      gold -= amount;
    }
  }
}

function manageFleet(run: Run): void {
  const { port, day, archetype } = run;
  const localOfficer = CORE_BY_PORT.find((entry) => entry.port === port);
  if (localOfficer && !run.state.officers[localOfficer.id]) {
    adopt(run, recruitOfficer(run.state, localOfficer.id, port, day));
    if (archetype === 'convoy-sea-shock' && localOfficer.id === 'mate-helena') {
      adopt(run, assignOfficerPost(run.state, 'mate-helena', run.state.flagshipId, 'surgeon'));
      adopt(run, equipItem(run.state, 'mate-helena', 'instrument', 'herbal-kit'));
      adopt(run, setRationRate(run.state, 1.2));
    }
  }

  if (run.state.ship.kind === 'caravel' && run.state.gold >= 15000) {
    buyNewShip(run.state, 'carrack', day);
  } else if (run.state.ship.holdBonus === 0 && run.state.gold >= (run.state.ship.kind === 'caravel' ? 5200 : 20500)) {
    upgradeHold(run.state, day);
  }
  if (archetype === 'convoy-sea-shock') return;

  developPorts(run);
  if (run.state.rank === 5 && !run.state.convoyCharter) adopt(run, unlockAutonomousConvoys(run.state, day));
  const rank = evaluateRankAndFleetCap(run.state);
  if (rank.nextTier !== null && rank.blockers.length === 0) adopt(run, promoteRank(run.state, day));
  if (run.state.rank === 8 && port === run.state.homePortId && !run.state.officers[DUKE_CAPTAIN_ID]) {
    adopt(run, recruitOfficer(run.state, DUKE_CAPTAIN_ID, port, day));
  }

  const { state } = run;
  const captain = Object.values(state.officers).find((officer) => officer.assignedRole === null
    && (state.fleet.length < 6 || isFullCaptain(officer)));
  if (!captain || state.fleet.length >= state.rank) return;
  let blueprint: ShipBlueprintId = 'caravel';
  let material: ShipMaterialId = 'pine';
  const yard = getShipyardOptions(state, port)!;
  const reserve = state.fleet.length < 4 ? 3300 : 10500;
  const available = state.gold - reserve;
  if (archetype === 'leveraged-investor' && state.fleet.length >= 4) {
    for (const [kind, wood] of [['galleon', 'oak'], ['flute', 'beech']] as const) {
      if (yard.blueprints.includes(kind) && yard.materials.includes(wood) && available >= getFleetBuildPrice(kind, wood)) {
        blueprint = kind;
        material = wood;
        break;
      }
    }
  }
  if (available < getFleetBuildPrice(blueprint, material) || !adopt(run, buildFleetShip(state, port, blueprint, material, captain.id, day))) return;
  const commissioned = run.state.fleet.at(-1)!;
  if (blueprint !== 'caravel' && adopt(run, refitFleetShip(run.state, commissioned.id, {
    ...commissioned.refit, cargoHold: commissioned.refit.cargoHold + 20,
  }, day))) run.diagnostics.industrialRefits++;
  if (run.state.rank >= 6 && run.state.convoyCharter) {
    adopt(run, setAutonomousConvoy(run.state, {
      shipId: commissioned.id, captainId: captain.id, originPort: 'lisbon', destinationPort: 'ceuta',
    }, day));
  }
}

function affordableQuantity(state: PlayState, port: PortId, goodId: string, room: number, budget: number, day: number): number {
  if (room <= 0 || budget <= 0) return 0;
  const full = previewTradeQuote(state, port, goodId, 'buy', room, day);
  if (!full) return 0;
  if (full.totalPrice <= budget) return room;
  let low = 0;
  let high = room - 1;
  while (low < high) {
    const amount = Math.ceil((low + high) / 2);
    const quote = previewTradeQuote(state, port, goodId, 'buy', amount, day);
    if (quote && quote.totalPrice <= budget) low = amount;
    else high = amount - 1;
  }
  return low;
}

function cashReserve(state: PlayState, arrivalDay: number): number {
  const months = Math.max(0, Math.floor(arrivalDay / MONTHLY_TUNING.daysPerMonth) - state.lastSettledMonth);
  const upkeep = state.fleet.reduce((sum, ship) => sum + ship.crew * MONTHLY_TUNING.crewSalary + getShipMaintenance(ship), 0)
    + Object.values(state.officers).reduce((sum, officer) => sum + officer.monthlySalary, 0);
  return 150 + state.upkeepArrears + upkeep * months;
}

function chooseCargo(run: Run, to: PortId, cashToKeep: number, fixedGood?: string) {
  const { state, port, day } = run;
  const room = Math.floor(freeHold(state.ship));
  const budget = Math.max(0, state.gold - cashToKeep);
  let best: { goodId: string; quantity: number; margin: number } | null = null;
  for (const goodId of getPortStock(state, port)) {
    if (fixedGood ? goodId !== fixedGood : !PORT_MARKETS[to].demands.includes(goodId)) continue;
    const maximum = affordableQuantity(state, port, goodId, room, budget, day);
    for (const quantity of new Set([maximum, Math.floor(maximum / 2)])) {
      if (quantity <= 0) continue;
      const cost = previewTradeQuote(state, port, goodId, 'buy', quantity, day)!.totalPrice;
      // The trader estimates proceeds from the market's current price. The landing price can move en route.
      const proceeds = previewTradeQuote(state, to, goodId, 'sell', quantity, day)!.totalPrice;
      const margin = proceeds - cost;
      if (margin > (best?.margin ?? 0)) best = { goodId, quantity, margin };
    }
  }
  return best;
}

function startCrossing(run: Run, to: PortId, fixedGood?: string): boolean {
  const { state, port, seed, day } = run;
  const a = PORTS.indexOf(port);
  const b = PORTS.indexOf(to);
  const miles = DISTANCE_NM[Math.min(a, b)][Math.abs(a - b)];
  const windFactor = 0.9 + seededRoll(seed, day, `${port}:${to}`)() * 0.23;
  const days = Math.max(1, Math.ceil(miles / ((state.ship.kind === 'carrack' ? 4.2 : 4.5) * 24 * windFactor)));
  if (state.ship.crew < state.ship.minCrew && !hireCrew(state, state.ship.minCrew - state.ship.crew, day).ok) return false;
  if (state.ship.hull < state.ship.maxHull * 0.8 && state.gold > 1000) repairHull(state, state.ship.maxHull - state.ship.hull, day);
  const stores = Math.ceil(getDailyProvisionConsumption(state.ship.crew, state.rationRate) * (days + 2));
  const food = Math.max(0, Math.ceil(stores - state.ship.food));
  const water = Math.max(0, Math.ceil(stores - state.ship.water));
  if (food + water > 0 && !buySupplies(state, food, water, day).ok) return false;
  const plan = chooseCargo(run, to, cashReserve(state, day + days), fixedGood);
  const cost = plan ? purchased(run, port, plan.goodId, plan.quantity) : 0;
  run.crossing = {
    from: port, to, departed: day, arrives: day + days, goodId: cost ? plan!.goodId : null,
    quantity: cost ? plan!.quantity : 0, cost,
  };
  return true;
}

function arrive(run: Run, crossing: Crossing): void {
  const { state, day, diagnostics } = run;
  run.port = crossing.to;
  run.crossing = null;
  run.lastArrivalDay = day;
  recordVisitedPort(state, crossing.to, day, PORT_ZH[crossing.to]);
  state.daysAtSea = 0;
  diagnostics.completedVoyages++;
  if (!crossing.goodId) return;

  const before = state.gold;
  if (!sellTradeGood(state, crossing.to, crossing.goodId, crossing.quantity, day).ok) {
    run.warnings.add('到港货物交割失败');
    return;
  }
  recordPeakCash(run);
  diagnostics.shippedUnits += crossing.quantity;
  const days = day - crossing.departed;
  if (run.archetype !== 'exploit-prober' && state.gold - before > crossing.cost) {
    // Scenario contracts award reputation for each profitable delivery. Cash comes from the real sale alone.
    adopt(run, awardPortReputation(state, crossing.to, {
      adventure: 9 * days + 8, trade: 24 + Math.floor(crossing.quantity / 4), trust: 1,
    }));
    const trainee = Object.values(run.state.officers).filter((officer) => !isFullCaptain(officer))
      .sort((a, b) => a.xp - b.xp)[0];
    if (trainee) adopt(run, grantOfficerXp(run.state, trainee.id, 22 + 5 * days));
  }
}

function scenarioFleet(run: Run, from: PortId, to: PortId, goodId: 'rock-salt' | 'wine', name: string, raider = false): AiFleetSimulation {
  // These opening positions are encounter fixtures for the real hail and disruption reducers.
  return {
    seed: run.seed, routes: {},
    fleets: [{
      id: name, nameZh: name, role: raider ? 'corsair-raider' : 'merchant-convoy',
      faction: raider ? 'barbary-corsairs' : 'free-merchants', shipKind: 'caravel', shipCount: 2, powerScore: 50,
      routePortIds: [from, to], legIndex: 0, waypointIndex: 0, progressNm: 0,
      position: [-10, 34], headingDeg: 0, speedKn: 4, status: 'sailing',
      dockedUntilHour: null, disabledUntilHour: null, protectedPortId: null,
      cargo: raider ? [] : [{ goodId, tons: 25 }],
    }],
  };
}

// An M-A2 forage sample from Funchal with 20 crew, scouting 80 and seed 42.
const COASTAL_HAUL: CoastalForageOutcome = {
  ok: true, waterRestoredPct: 21, foodRestoredPct: 14, timberHullRepaired: 7,
  hoursSpent: 4, hazard: 'reef-scrape', logZh: '小艇擦上暗礁，丢失部分收获。',
};

function applySeaEvents(run: Run, crossing: Crossing): void {
  const { day, seed, diagnostics } = run;
  const roll = seededRoll(seed, day, 'sea-ecology');
  const clock = addMinutes(START_CLOCK, day * MINUTES_PER_DAY);
  if (day === crossing.departed + 1 && diagnostics.completedVoyages % 2 === 0) {
    const name = `商船 ${crossing.departed}`;
    const fleet = scenarioFleet(run, crossing.from, crossing.to, 'wine', name);
    const hail = hailMerchantFleet(fleet, name, clock);
    if (hail && adopt(run, recordMerchantHail(run.state, hail, day))) diagnostics.hailedFleets++;
    const effect = disruptAiFleet(fleet, name, 'captured', clock).effect;
    adopt(run, applyFleetDisruptionToPlayState(run.state, effect, day));
  }
  if (day === crossing.arrives && diagnostics.completedVoyages % 3 === 0) {
    const name = `海贼 ${crossing.departed}`;
    const fleet = scenarioFleet(run, crossing.from, crossing.to, 'wine', name, true);
    const effect = disruptAiFleet(fleet, name, 'repelled', clock).effect;
    if (effect && adopt(run, applyFleetDisruptionToPlayState(run.state, effect, day))) diagnostics.securedLanes++;
  }

  const storm = roll() < 0.12;
  if (storm) {
    const outcome = resolveStormAction({
      condition: {
        kind: 'storm-front', severity: 0.45 + roll() * 0.43, windForce: 8, windFromDeg: 270,
        visibilityNm: 7, speedMultiplier: 0.55, waveHeightM: 4, warningZh: '航路积云成锋。',
      },
      action: 'brace-furl', seamanshipScore: 45, qteGrade: roll() < 0.65 ? 'good' : 'miss',
      exposureMultiplier: run.state.difficulty === 'captain' ? 1 : 0.88,
    });
    if (adopt(run, applyStormOutcomeToPlayState(run.state, outcome, day))) diagnostics.storms++;
  }

  // Replay a successful coastal haul on the approach day, when the coast is accessible.
  if (crossing.arrives - day <= 1 && (Math.min(run.state.ship.food, run.state.ship.water) < 10 || diagnostics.forages === 0)
    && adopt(run, applyCoastalForageToPlayState(run.state, COASTAL_HAUL, day))) diagnostics.forages++;
  if (adopt(run, applyCrewHealthDayToPlayState(run.state, storm ? 'storm-front' : 'clear', day))
    && run.state.officers['mate-helena']?.assignedRole === 'surgeon') diagnostics.medicalDays++;
}

function probeMarket(run: Run): void {
  const { day, port, diagnostics } = run;
  if (day % 25 === 4) {
    const clock = addMinutes(START_CLOCK, day * MINUTES_PER_DAY);
    for (const name of ['受袭补给船甲', '受袭补给船乙', '受袭补给船丙']) {
      const good = port === 'lisbon' ? 'rock-salt' : 'wine';
      const fleet = scenarioFleet(run, port === 'lisbon' ? 'ceuta' : 'lisbon', port, good, name);
      const { effect } = disruptAiFleet(fleet, name, 'sunk', clock);
      if (!effect) continue;
      adopt(run, applyFleetDisruptionToPlayState(run.state, effect, day));
      const before = run.state;
      if (!adopt(run, applyFleetDisruptionToPlayState(before, effect, day)) || run.state !== before) {
        run.warnings.add('同一断供事件可重复写入');
      }
      diagnostics.repeatedShocks++;
    }
  }

  if (day % 10 === 1) {
    // Compare executable-sized lots against an intentionally oversized quotation at the same market.
    const normal = previewTradeQuote(run.state, 'ceuta', 'rock-salt', 'sell', 20, day)!;
    const dump = previewTradeQuote(run.state, 'ceuta', 'rock-salt', 'sell', 240, day)!;
    const bulkBuy = previewTradeQuote(run.state, 'lisbon', 'rock-salt', 'buy', 400, day)!;
    const index = currentPortIndex(run.state.marketPrices, 'ceuta', 'rock-salt', day);
    if (dump.nextIndex < MARKET_TUNING.MIN_INDEX || bulkBuy.nextIndex > MARKET_TUNING.MAX_INDEX
      || (index > MARKET_TUNING.MIN_INDEX && dump.subtotal >= normal.subtotal * 12)) {
      run.warnings.add('极端倾销缺少价格递减保护');
    }
    const rest = currentPortIndex({ ceuta: { 'rock-salt': { index: dump.nextIndex, updatedDay: day } } }, 'ceuta', 'rock-salt', day + 90);
    if (rest !== 100) run.warnings.add('休市后相场未回归基准');
    diagnostics.bulkSaleProbes++;
    diagnostics.lowestDumpIndex = Math.min(diagnostics.lowestDumpIndex, dump.nextIndex);
    diagnostics.highestBuyIndex = Math.max(diagnostics.highestBuyIndex, bulkBuy.nextIndex);
  }
}

function repeatSamePortTrades(run: Run): void {
  const { state, port, day, diagnostics } = run;
  const goodId = getPortStock(state, port).reduce((cheap, id) =>
    GOODS_BY_ID.get(id)!.basePrice < GOODS_BY_ID.get(cheap)!.basePrice ? id : cheap);
  for (let i = 0; i < 4; i++) {
    const quantity = affordableQuantity(state, port, goodId, Math.min(30, Math.floor(freeHold(state.ship))), state.gold, day);
    if (quantity === 0) break;
    const before = state.gold;
    if (!purchased(run, port, goodId, quantity) || !sellTradeGood(state, port, goodId, quantity, day).ok) break;
    const net = state.gold - before;
    diagnostics.samePortRoundTrips++;
    diagnostics.samePortNetGold += net;
    if (net >= 0) {
      diagnostics.nonLossRoundTrips++;
      run.warnings.add('同港买卖未亏损');
    }
  }
}

function nextTradingPort(run: Run): PortId {
  const intro = run.archetype === 'convoy-sea-shock' ? ECOLOGY_INTRO : [];
  if (run.nextStop < intro.length) return intro[run.nextStop];
  const stop = run.nextStop - intro.length;
  return FIRST_TOUR[stop] ?? TRADE_TOUR[(stop - FIRST_TOUR.length) % TRADE_TOUR.length];
}

function simulateDay(run: Run): void {
  const { day, diagnostics } = run;
  // The report retains aggregate observations. Elide the prior logbook before cloning PlayState.
  run.state.log.length = 0;
  drawUpkeep(run);
  if (run.crossing) {
    const crossing = run.crossing;
    applySeaDay(run.state, 1, day);
    if (run.archetype === 'convoy-sea-shock') applySeaEvents(run, crossing);
    if (day >= crossing.arrives) arrive(run, crossing);
  }
  if (run.archetype === 'exploit-prober') {
    probeMarket(run);
    if (!run.crossing) {
      if (day <= 18) startCrossing(run, run.port === 'lisbon' ? 'ceuta' : 'lisbon', run.port === 'lisbon' ? 'rock-salt' : 'dates');
      else repeatSamePortTrades(run);
    }
  } else if (!run.crossing) {
    finance(run);
    manageFleet(run);
    if (startCrossing(run, nextTradingPort(run))) run.nextStop++;
  }

  const { state } = run;
  recordPeakCash(run);
  if (state.fleet.length === 4) run.dayReached4Ships ??= day;
  if (state.fleet.length === 8) run.dayReached8Ships ??= day;
  diagnostics.minimumHull = Math.min(diagnostics.minimumHull, state.ship.hull);
  diagnostics.minimumCrewHealth = Math.min(diagnostics.minimumCrewHealth, state.crewHealth);
  const monetary = [state.gold, state.bankGold, state.loanGold, state.upkeepArrears];
  if (monetary.some((gold) => !Number.isSafeInteger(gold) || gold < 0)) run.warnings.add('钱庄或现金余额越界');
  if (state.fleet.length > state.rank || state.fleet.length > 8) run.warnings.add('舰队超出爵位编制');
  if ([state.crewHealth, state.ship.hull, state.ship.crew, state.ship.food, state.ship.water].some((value) => !Number.isFinite(value) || value < 0)) {
    run.warnings.add('舰船水粮、船员或耐久越界');
  }
  observeMarkets(run);
}

function netWorth(state: PlayState, port: PortId, day: number): number {
  const resale = state.fleet.reduce((sum, ship) => sum + Math.floor(getFleetBuildPrice(ship.blueprintId, ship.materialId)
    * 0.5 * (ship.hull / ship.maxHull)), 0);
  const cargo = Object.entries(state.ship.cargo).reduce((sum, [id, quantity]) =>
    sum + (previewTradeQuote(state, port, id, 'sell', quantity, day)?.totalPrice ?? 0), 0);
  return state.gold + state.bankGold + resale + cargo - state.loanGold - state.upkeepArrears;
}

function createRun(archetype: EconomyArchetype, seed: number, difficulty: PlayState['difficulty']): Run {
  const state = createInitialPlayState(seed);
  // Reports observe live quotes and indices. Start the presentation history beyond the simulation horizon.
  state.economyStartDay = MAX_DAYS + 1;
  state.difficulty = difficulty;
  const startingGold = state.gold;
  const diagnostics: EconomyDiagnostics = {
    portsVisited: 1, completedVoyages: 0, shippedUnits: 0, samePortRoundTrips: 0, nonLossRoundTrips: 0,
    samePortNetGold: 0, bulkSaleProbes: 0, lowestDumpIndex: 100, highestBuyIndex: 100,
    depositedGold: 0, borrowedGold: 0, repaidGold: 0, loanInterestGold: 0,
    endingLoanGold: 0, endingArrears: 0, upkeepPaid: 0, convoyNetGold: 0, investedGold: 0, industrialRefits: 0,
    hailedFleets: 0, securedLanes: 0, repeatedShocks: 0, expiredShockMarkets: 0, peakEventMultiplier: 1, storms: 0,
    medicalDays: 0, forages: 0, minimumCrewHealth: state.crewHealth, minimumHull: state.ship.hull,
  };
  return {
    archetype, state, seed, startingGold, day: 0, lastArrivalDay: 0, port: 'lisbon', nextStop: 0, crossing: null,
    dayReached4Ships: null, dayReached8Ships: null, minPriceIndex: 100, maxPriceIndex: 100, peakGold: startingGold,
    arrearsMonths: 0, diagnostics, openShocks: new Map(), warnings: new Set(),
  };
}

function advanceAndReport(run: Run, daysSimulated: number): EconomySimReport {
  while (run.day < daysSimulated) {
    run.day++;
    simulateDay(run);
  }
  const { archetype, seed, startingGold, state } = run;
  const diagnostics = {
    ...run.diagnostics,
    portsVisited: state.visitedPorts.length,
    investedGold: Object.values(state.portDevelopment).reduce((sum, port) => sum + port.investedGold, 0),
    endingLoanGold: state.loanGold,
    endingArrears: state.upkeepArrears,
  };
  const warnings = new Set(run.warnings);
  const bankrupt = state.gold + state.bankGold <= 0 && state.upkeepArrears > 0;
  if (archetype !== 'exploit-prober' && bankrupt) warnings.add('经营资金耗尽');
  if (archetype !== 'exploit-prober' && daysSimulated - run.lastArrivalDay > 30) warnings.add('经营航线停滞超过三十日');
  if (archetype === 'exploit-prober' && daysSimulated >= 100 && state.gold >= startingGold) warnings.add('原地套利画像获得净现金');
  const fleetGrowth = archetype === 'starter-trader' || archetype === 'leveraged-investor';
  if (fleetGrowth && daysSimulated >= 100 && run.dayReached4Ships === null) warnings.add('百日未形成四船舰队');
  if (fleetGrowth && daysSimulated === MAX_DAYS && run.dayReached8Ships === null) warnings.add('年末未达到八船');
  if ((run.dayReached4Ships !== null && run.dayReached4Ships < 20) || (run.dayReached8Ships !== null && run.dayReached8Ships < 180)) {
    warnings.add('舰队规模增长过快');
  }
  return {
    archetype, seed, daysSimulated, startingGold, endingGold: state.gold, peakGold: run.peakGold,
    netWorth: netWorth(state, run.port, daysSimulated), endingRank: state.rank, endingFleetSize: state.fleet.length,
    dayReached4Ships: run.dayReached4Ships, dayReached8Ships: run.dayReached8Ships, bankrupt, arrearsMonths: run.arrearsMonths,
    minPriceIndex: run.minPriceIndex, maxPriceIndex: run.maxPriceIndex, warnings: [...warnings], diagnostics,
  };
}

export function runEconomySimulation(
  archetype: EconomyArchetype,
  options: { seed?: number; days?: number; difficulty?: 'voyager' | 'captain' } = {},
): EconomySimReport {
  if (!ARCHETYPES.includes(archetype)) throw new RangeError('Unknown economy archetype');
  const days = options.days ?? MAX_DAYS;
  if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS) throw new RangeError(`Economy simulation days must be 1–${MAX_DAYS}`);
  const run = createRun(archetype, (options.seed ?? 42) >>> 0, options.difficulty ?? 'voyager');
  return advanceAndReport(run, days);
}

export function runEconomyBalanceSuite(seeds: readonly number[] = [1, 42]): readonly EconomySimReport[] {
  return seeds.flatMap((seed) => ARCHETYPES.flatMap((archetype) => {
    const run = createRun(archetype, seed >>> 0, 'voyager');
    return [advanceAndReport(run, 100), advanceAndReport(run, MAX_DAYS)];
  }));
}
