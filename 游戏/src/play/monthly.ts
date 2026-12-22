import { PORT_MARKETS, PORT_ZH } from './catalog.ts';
import { getShipMaintenance, type FleetShipState } from './fleet.ts';
import { previewTradeQuote, recordMarketHistory } from './market.ts';
import type { PlayState } from './playerState.ts';
import { getBankCreditLimit, getPortDevelopment, isPlayablePort } from './ports.ts';
import { seededRoll } from './random.ts';
import { addLog, reducePlay, type PlayReduction } from './reducer.ts';

export const MONTHLY_TUNING = {
  daysPerMonth: 30,
  crewSalary: 2,
  depositInterestPercent: 3,
  loanInterestPercent: 10,
  routeCommerce: 250,
  routeRunningCost: 40,
} as const;

export interface AutonomousConvoy {
  shipId: string;
  captainId: string;
  originPort: string;
  destinationPort: string;
  startedDay: number;
}

export function unlockAutonomousConvoys(state: PlayState, currentDay: number): PlayReduction {
  if (state.convoyCharter) return { ok: false, reason: '已取得托管商路许可' };
  if (state.rank < 5 || !Object.keys(PORT_ZH).some((portId) => {
    const { commerce, industry } = getPortDevelopment(state, portId);
    return commerce >= 550 && industry >= 550;
  })) return { ok: false, reason: '需有子爵爵位及一座工商业均达 550 的港口' };
  return reducePlay(state, '取得副官托管商路许可。', (next) => { next.convoyCharter = true; }, currentDay);
}

export function setAutonomousConvoy(
  state: PlayState, route: Omit<AutonomousConvoy, 'startedDay'>, currentDay: number,
): PlayReduction {
  if (state.rank < 6 || !state.convoyCharter) return { ok: false, reason: '伯爵及以上方可派出托管商队' };
  if (!Number.isSafeInteger(Math.floor(currentDay)) || currentDay < 0) return { ok: false, reason: '无效的商路启航日' };
  state = settledThrough(state, currentDay);
  if (route.originPort === route.destinationPort || ![route.originPort, route.destinationPort].every((id) =>
    isPlayablePort(id) && getPortDevelopment(state, id).commerce >= MONTHLY_TUNING.routeCommerce,
  )) return { ok: false, reason: '托管商路需要两座商业度至少 250 的不同港口' };
  const ship = state.fleet.find(({ id }) => id === route.shipId);
  const captain = Object.hasOwn(state.officers, route.captainId) ? state.officers[route.captainId] : undefined;
  if (!ship || ship.id === state.flagshipId || !captain || ship.captainId !== captain.id
    || captain.assignedShipId !== ship.id || captain.assignedRole !== 'captain'
    || ship.crew < ship.minCrew || ship.hull <= 0 || Object.values(ship.cargo).some((quantity) => quantity > 0)
    || state.autonomousConvoys.some((other) => other.shipId === ship.id || other.captainId === captain.id)) {
    return { ok: false, reason: '需要具备开航条件的空闲船只及其船长' };
  }
  return reducePlay(state, `托管商船驶上${PORT_ZH[route.originPort]}—${PORT_ZH[route.destinationPort]}商路。`, (next) => {
    next.autonomousConvoys.push({
      shipId: route.shipId, captainId: route.captainId, originPort: route.originPort,
      destinationPort: route.destinationPort, startedDay: Math.floor(currentDay),
    });
  }, currentDay);
}

export function cancelAutonomousConvoy(state: PlayState, shipId: string, currentDay: number): PlayReduction {
  state = settledThrough(state, currentDay);
  if (!state.autonomousConvoys.some((route) => route.shipId === shipId)) return { ok: false, reason: '该舰没有托管商路' };
  return reducePlay(state, '托管商船返回舰队。', (next) => {
    next.autonomousConvoys = next.autonomousConvoys.filter((route) => route.shipId !== shipId);
  }, currentDay);
}

export function borrowBank(state: PlayState, portId: string, gold: number, currentDay: number): PlayReduction {
  state = settledThrough(state, currentDay);
  if (!Number.isSafeInteger(gold) || gold <= 0 || gold + state.loanGold > getBankCreditLimit(state, portId)) {
    return { ok: false, reason: '贷款金额无效或超过本港授信额度' };
  }
  return reducePlay(state, `在钱庄借入 ${gold} 金。`, (next) => {
    next.gold += gold;
    next.loanGold += gold;
  }, currentDay);
}

export function repayBankLoan(state: PlayState, gold: number, currentDay: number): PlayReduction {
  state = settledThrough(state, currentDay);
  if (!Number.isSafeInteger(gold) || gold <= 0 || gold > Math.min(state.gold, state.loanGold)) {
    return { ok: false, reason: '还款金额无效或余额不足' };
  }
  return reducePlay(state, `偿还钱庄贷款 ${gold} 金。`, (next) => {
    next.gold -= gold;
    next.loanGold -= gold;
  }, currentDay);
}

export interface ConvoySettlement {
  shipId: string;
  status: 'profit' | 'danger' | 'idle';
  netGold: number;
}

export interface MonthlySettlement {
  day: number;
  crewWages: number;
  officerWages: number;
  maintenance: number;
  paidGold: number;
  arrears: number;
  depositInterest: number;
  loanInterest: number;
  convoys: ConvoySettlement[];
}

function bestTradeLeg(state: PlayState, from: string, to: string, ship: FleetShipState, day: number, capital: number): number {
  const capacity = Math.max(0, Math.floor((ship.refit.cargoHold - ship.food - ship.water) * 0.65));
  if (capacity === 0) return 0;
  let best = 0;
  for (const goodId of PORT_MARKETS[from].supplies) {
    if (!PORT_MARKETS[to].demands.includes(goodId)) continue;
    const quote = (side: 'buy' | 'sell', quantity: number) =>
      previewTradeQuote(state, side === 'buy' ? from : to, goodId, side, quantity, day, ship.id)!;
    const unit = quote('buy', 1);
    let quantity = Math.min(capacity, Math.floor(capital / unit.totalPrice));
    while (quantity > 0) {
      const cost = quote('buy', quantity).totalPrice;
      if (cost <= capital) {
        best = Math.max(best, quote('sell', quantity).totalPrice - cost);
        break;
      }
      quantity--;
    }
  }
  return best;
}

function settleConvoy(state: PlayState, route: AutonomousConvoy, day: number, month: number): ConvoySettlement {
  const ship = state.fleet.find(({ id }) => id === route.shipId);
  const runningCost = MONTHLY_TUNING.routeRunningCost;
  if (!ship || ship.hull <= 0 || ship.crew < ship.minCrew || state.gold <= runningCost || route.startedDay >= day) {
    return { shipId: route.shipId, status: 'idle', netGold: 0 };
  }

  const available = state.gold - runningCost;
  const outbound = bestTradeLeg(state, route.originPort, route.destinationPort, ship, day, available);
  const inbound = bestTradeLeg(state, route.destinationPort, route.originPort, ship, day, available + outbound);
  if (outbound + inbound <= runningCost) return { shipId: ship.id, status: 'idle', netGold: 0 };

  const roll = seededRoll(state.worldSeed, month, `convoy:${ship.id}:${route.originPort}:${route.destinationPort}`);
  const endangered = roll() < 0.12;
  const netGold = endangered ? -Math.min(state.gold, runningCost + Math.floor((outbound + inbound) / 4))
    : outbound + inbound - runningCost;
  state.gold += netGold;
  if (endangered) ship.hull = Math.max(1, ship.hull - Math.ceil(ship.maxHull * 0.08));
  addLog(state, day, endangered ? `托管商船「${ship.name}」航路遇险，船体受损并损失 ${-netGold} 金。`
    : `托管商船「${ship.name}」完成往返贸易，净赚 ${netGold} 金。`);
  return { shipId: ship.id, status: endangered ? 'danger' : 'profit', netGold };
}

function settleMonth(state: PlayState, month: number): MonthlySettlement {
  const day = month * MONTHLY_TUNING.daysPerMonth;
  const crewWages = (state.ship.crew + state.fleet.filter(({ id }) => id !== state.flagshipId)
    .reduce((crew, ship) => crew + ship.crew, 0)) * MONTHLY_TUNING.crewSalary;
  const officerWages = Object.values(state.officers).reduce((sum, officer) => sum + officer.monthlySalary, 0);
  const maintenance = state.fleet.reduce((sum, ship) => sum + getShipMaintenance(ship), 0);
  const due = crewWages + officerWages + maintenance + state.upkeepArrears;
  const paidGold = Math.min(due, state.gold);
  state.gold -= paidGold;
  state.upkeepArrears = due - paidGold;

  const depositInterest = Math.floor(state.bankGold * MONTHLY_TUNING.depositInterestPercent / 100);
  const loanInterest = Math.ceil(state.loanGold * MONTHLY_TUNING.loanInterestPercent / 100);
  state.bankGold += depositInterest;
  state.loanGold += loanInterest;
  addLog(state, day, `月度结算：薪资与维护支出 ${paidGold} 金，欠款 ${state.upkeepArrears} 金；存息 +${depositInterest}，贷款计息 +${loanInterest}。`);
  const convoys = state.rank >= 6 && state.convoyCharter
    ? state.autonomousConvoys.map((route) => settleConvoy(state, route, day, month)) : [];
  return { day, crewWages, officerWages, maintenance, paidGold, arrears: state.upkeepArrears, depositInterest, loanInterest, convoys };
}

export function settleMonthsInPlace(state: PlayState, currentDay: number): MonthlySettlement[] {
  const month = Math.floor(currentDay / MONTHLY_TUNING.daysPerMonth);
  if (!Number.isSafeInteger(month) || month <= state.lastSettledMonth) return [];
  const settlements: MonthlySettlement[] = [];
  while (state.lastSettledMonth < month) settlements.push(settleMonth(state, ++state.lastSettledMonth));
  return settlements;
}

export function advanceEconomyInPlace(state: PlayState, currentDay: number): void {
  settleMonthsInPlace(state, currentDay);
  recordMarketHistory(state, currentDay);
}

/** Day zero opens the first period. Day 30 closes it; crossed periods settle in order once each. */
export function settleMonthlyTick(state: PlayState, currentDay: number): { state: PlayState; settlements: MonthlySettlement[] } {
  const next = structuredClone(state);
  const settlements = settleMonthsInPlace(next, currentDay);
  recordMarketHistory(next, currentDay);
  return { state: next, settlements };
}

function settledThrough(state: PlayState, day: number): PlayState {
  if (Number.isSafeInteger(Math.floor(day)) && Math.floor(day / MONTHLY_TUNING.daysPerMonth) > state.lastSettledMonth) {
    return settleMonthlyTick(state, day).state;
  }
  return state;
}
