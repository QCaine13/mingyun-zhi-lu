// Player economy, ship, cargo, discoveries, commissions, banking, and logbook state & pure reducers.
import type { ShipKind } from '../sail/config.ts';
import {
  COMMISSIONS,
  DISCOVERIES_BY_ID,
  GOODS_BY_ID,
  HOLD_UPGRADE_COSTS,
  HOLD_UPGRADE_STEP,
  PORT_MARKETS,
  SHIP_SPECS,
  type DiscoveryDef,
} from './catalog.ts';
import {
  createFlagship, FLAGSHIP_ID, getRefitVolume, getShipRefitLimits, occupiedHold, shipHoldCapacity, syncFlagship,
  type FleetShipState,
} from './fleet.ts';
import { previewTradeQuote, recordMarketHistory, type MarketPriceState, type MarketSnapshot } from './market.ts';
import { advanceEconomyInPlace, MONTHLY_TUNING, type AutonomousConvoy } from './monthly.ts';
import { createPlayerProfile, getOfficerBonuses, type OfficerState } from './officers.ts';
import { addPortTrust, getHarborDiscount, getPortDevelopment, isPlayablePort, type PortDevelopment } from './ports.ts';
import { PROVISION_TUNING, RATION_RATES, settleDaysAtSea, type RationRate, type SeaDaySettlementOutcome } from './provisions.ts';
import type { RankTier } from './ranks.ts';
import { addLog, reducePlay, type PlayActionResult, type PlayReduction } from './reducer.ts';
export type { PlayActionResult } from './reducer.ts';

export interface PlayShipState {
  kind: ShipKind;
  name: string;
  hull: number;
  maxHull: number;
  baseCapacity?: number;
  holdBonus: number;
  crew: number;
  minCrew: number;
  maxCrew: number;
  food: number;
  water: number;
  cargo: Record<string, number>;
}

export interface DiscoveryRecord {
  discoveredDay: number;
  reported: boolean;
}

export interface CommissionRecord {
  accepted: boolean;
  claimed: boolean;
}

export interface LogEntry {
  day: number;
  text: string;
}

export interface SeaMarketShock {
  readonly id: string;
  readonly portId: string;
  readonly goodId: string;
  readonly multiplier: number;
  readonly startDay: number;
  readonly endDay: number;
  readonly reasonZh: string;
}

export interface SeaTradeRumor {
  readonly id: string;
  readonly fleetId: string;
  readonly portId: string;
  readonly goodId: string;
  readonly trend: 'surge' | 'glut';
  readonly expectedMultiplier: number;
  readonly expiresDay: number;
  readonly rumorZh: string;
}

interface Wave2PlayState {
  gold: number;
  bankGold: number;
  fame: {
    adventure: number;
    trade: number;
  };
  ship: PlayShipState;
  marketPrices: MarketPriceState;
  discoveries: Record<string, DiscoveryRecord>;
  commissions: Record<string, CommissionRecord>;
  visitedPorts: string[];
  ceutaSaltSold: number;
  daysAtSea: number;
  log: LogEntry[];
}

export interface PlayState extends Wave2PlayState {
  portDevelopment: Record<string, PortDevelopment>;
  permits: string[];
  homePortId: string;
  currentPortId: string;
  worldSeed: number;
  economyStartDay: number;
  marketHistory: MarketSnapshot[];
  seaMarketShocks?: SeaMarketShock[];
  seaTradeRumors?: SeaTradeRumor[];
  flagshipId: string;
  fleet: FleetShipState[];
  nextShipNumber: number;
  playerProfile: OfficerState;
  officers: Record<string, OfficerState>;
  rank: RankTier;
  difficulty: 'voyager' | 'captain';
  rationRate: RationRate;
  crewHealth: number;
  morale: number;
  loanGold: number;
  upkeepArrears: number;
  lastSettledMonth: number;
  convoyCharter: boolean;
  autonomousConvoys: AutonomousConvoy[];
}

export function createWave2PlayState(kind: ShipKind = 'caravel'): Wave2PlayState {
  const spec = SHIP_SPECS[kind];
  return {
    gold: 1500,
    bankGold: 0,
    fame: { adventure: 0, trade: 0 },
    ship: {
      kind,
      name: '启明星号',
      hull: spec.maxHull,
      maxHull: spec.maxHull,
      holdBonus: 0,
      crew: Math.max(14, spec.minCrew),
      minCrew: spec.minCrew,
      maxCrew: spec.maxCrew,
      food: 24,
      water: 24,
      cargo: {},
    },
    marketPrices: {},
    discoveries: {},
    commissions: {},
    visitedPorts: ['lisbon'],
    ceutaSaltSold: 0,
    daysAtSea: 0,
    log: [{ day: 0, text: '1550年于里斯本码头启程：启明星号待命出航。' }],
  };
}

export function createInitialPlayState(worldSeed = 1): PlayState {
  const wave2 = createWave2PlayState();
  return { ...wave2, ...createSlgState(wave2.ship, worldSeed) };
}

export function createSlgState(ship: PlayShipState, worldSeed: number, startDay = 0, currentPortId = 'lisbon') {
  return {
    portDevelopment: {}, permits: [], homePortId: 'lisbon', currentPortId, worldSeed,
    economyStartDay: startDay, marketHistory: [],
    seaMarketShocks: [] as SeaMarketShock[], seaTradeRumors: [] as SeaTradeRumor[],
    flagshipId: FLAGSHIP_ID, fleet: [createFlagship(ship)], nextShipNumber: 2,
    playerProfile: createPlayerProfile(FLAGSHIP_ID, 'lisbon'), officers: {}, rank: 1 as const,
    difficulty: 'voyager' as const, rationRate: 1 as const, crewHealth: 100, morale: 100,
    loanGold: 0, upkeepArrears: 0, lastSettledMonth: Math.floor(startDay / MONTHLY_TUNING.daysPerMonth),
    convoyCharter: false, autonomousConvoys: [],
  };
}

/** Store a shock on the reducer's draft after preserving the market history up to its start. */
export function recordSeaMarketShock(state: PlayState, shock: SeaMarketShock): void {
  recordMarketHistory(state, shock.startDay);
  const previous = Array.isArray(state.seaMarketShocks) ? state.seaMarketShocks : [];
  state.seaMarketShocks = [...previous.filter((entry) => entry?.endDay >= shock.startDay), { ...shock }];
  recordMarketHistory(state, shock.startDay, true);
}

export function shipCapacity(ship: PlayShipState): number {
  return shipHoldCapacity(ship);
}

/** Food + water + trade cargo all share ship hold space (1 unit each). */
export function usedHold(ship: PlayShipState): number {
  return occupiedHold(ship);
}

export function freeHold(ship: PlayShipState): number {
  return Math.max(0, shipCapacity(ship) - usedHold(ship));
}

export function appendLog(state: PlayState, day: number, text: string): void {
  // The Wave 2 controller reports harbor rest days through this dated hook.
  advanceEconomyInPlace(state, day);
  addLog(state, day, text);
}

export function recordVisitedPort(state: PlayState, portId: string, day: number, portZh: string): void {
  if (isPlayablePort(portId)) state.currentPortId = portId;
  advanceEconomyInPlace(state, day);
  if (!state.visitedPorts.includes(portId)) {
    state.visitedPorts.push(portId);
    appendLog(state, day, `首次抵达 ${portZh}，记入航海图录。`);
  }
}

export function buyTradeGood(state: PlayState, portId: string, goodId: string, qty: number, currentDay: number): PlayActionResult {
  const amount = Math.floor(qty);
  if (!Number.isSafeInteger(amount) || amount <= 0) return { ok: false, reason: '购买数量须大于 0' };
  const good = GOODS_BY_ID.get(goodId);
  if (!isPlayablePort(portId) || !good) return { ok: false, reason: '无效港口或商品' };
  const space = freeHold(state.ship);
  if (amount > space) return { ok: false, reason: `货舱空间不足（剩余 ${space} 舱位）` };

  const settled = previewTradeQuote(state, portId, goodId, 'buy', amount, currentDay);
  if (!settled) return { ok: false, reason: '该港当前无法出售此货物' };
  advanceEconomyInPlace(state, currentDay);
  if (settled.totalPrice > state.gold) {
    return { ok: false, reason: `金币不足（需 ${settled.totalPrice} 金，当前 ${state.gold} 金）` };
  }

  state.gold -= settled.totalPrice;
  state.ship.cargo[goodId] = (state.ship.cargo[goodId] ?? 0) + amount;
  completeTrade(state, portId, goodId, amount, currentDay, settled.nextIndex);
  appendLog(state, currentDay, `在${PORT_MARKETS[portId].zh}购入 ${amount} 单位「${good.zh}」，花费 ${settled.totalPrice} 金。`);
  return { ok: true, message: `购入 ${good.zh} ×${amount}（-${settled.totalPrice} 金）` };
}

export function sellTradeGood(state: PlayState, portId: string, goodId: string, qty: number, currentDay: number): PlayActionResult {
  const amount = Math.floor(qty);
  if (!Number.isSafeInteger(amount) || amount <= 0) return { ok: false, reason: '卖出数量须大于 0' };
  const good = GOODS_BY_ID.get(goodId);
  if (!isPlayablePort(portId) || !good) return { ok: false, reason: '无效港口或商品' };
  const market = PORT_MARKETS[portId];
  const owned = state.ship.cargo[goodId] ?? 0;
  if (owned < amount) return { ok: false, reason: `舱内「${good.zh}」不足（仅剩 ${owned} 单位）` };

  const settled = previewTradeQuote(state, portId, goodId, 'sell', amount, currentDay);
  if (!settled) return { ok: false, reason: '该港当前无法收购此货物' };
  advanceEconomyInPlace(state, currentDay);

  state.gold += settled.totalPrice;
  const rem = owned - amount;
  if (rem <= 0) delete state.ship.cargo[goodId];
  else state.ship.cargo[goodId] = rem;
  completeTrade(state, portId, goodId, amount, currentDay, settled.nextIndex);
  if (portId === 'ceuta' && goodId === 'rock-salt') state.ceutaSaltSold += amount;
  if (market.demands.includes(goodId)) {
    state.fame.trade += Math.max(1, Math.floor(amount / 5));
  }
  appendLog(state, currentDay, `在${market.zh}售出 ${amount} 单位「${good.zh}」，进账 ${settled.totalPrice} 金。`);
  return { ok: true, message: `售出 ${good.zh} ×${amount}（+${settled.totalPrice} 金）` };
}

function completeTrade(state: PlayState, portId: string, goodId: string, amount: number, day: number, nextIndex: number): void {
  state.marketPrices[portId] ??= {};
  state.marketPrices[portId][goodId] = { index: nextIndex, updatedDay: Math.floor(day) };
  addPortTrust(state, portId, Math.min(5, Math.floor(amount / 5)));
  recordMarketHistory(state, day, true);
  syncFlagship(state);
}

export function buySupplies(state: PlayState, foodQty: number, waterQty: number, currentDay: number): PlayActionResult {
  const f = Math.max(0, Math.floor(foodQty));
  const w = Math.max(0, Math.floor(waterQty));
  if (!Number.isSafeInteger(f + w) || f + w <= 0) return { ok: false, reason: '请选择需要补给的数量' };
  const space = freeHold(state.ship);
  if (f + w > space) return { ok: false, reason: `货舱剩余空间不足（空余 ${space} 单位）` };
  advanceEconomyInPlace(state, currentDay);
  const subtotal = f * PROVISION_TUNING.FOOD_PRICE + w * PROVISION_TUNING.WATER_PRICE;
  const cost = Math.ceil(subtotal * (1 - getHarborDiscount(state, state.currentPortId)));
  if (cost > state.gold) return { ok: false, reason: `金币不足（需 ${cost} 金，当前 ${state.gold} 金）` };

  state.gold -= cost;
  state.ship.food += f;
  state.ship.water += w;
  syncFlagship(state);
  appendLog(state, currentDay, `港务补给：粮食 +${f}、淡水 +${w}（-${cost} 金）。`);
  return { ok: true, message: `已补给粮食 +${f}、淡水 +${w}（-${cost} 金）` };
}

export function hireCrew(state: PlayState, count: number, currentDay: number): PlayActionResult {
  const n = Math.floor(count);
  if (!Number.isSafeInteger(n) || n <= 0) return { ok: false, reason: '招募人数须大于 0' };
  const room = state.ship.maxCrew - state.ship.crew;
  if (n > room) return { ok: false, reason: `水手舱位已满（最多可再招 ${Math.max(0, room)} 人）` };
  const cost = n * PROVISION_TUNING.CREW_HIRE_COST;
  advanceEconomyInPlace(state, currentDay);
  if (cost > state.gold) return { ok: false, reason: `金币不足（需 ${cost} 金）` };
  state.gold -= cost;
  state.ship.crew += n;
  syncFlagship(state);
  appendLog(state, currentDay, `在酒馆招募水手 ${n} 名（-${cost} 金）。`);
  return { ok: true, message: `招募水手 +${n} 名（-${cost} 金）` };
}

export function dismissCrew(state: PlayState, count: number, currentDay: number): PlayActionResult {
  const n = Math.floor(count);
  if (!Number.isSafeInteger(n) || n <= 0) return { ok: false, reason: '解雇人数须大于 0' };
  if (state.ship.crew - n < 1) return { ok: false, reason: '至少保留 1 名水手驾驶船只' };
  advanceEconomyInPlace(state, currentDay);
  state.ship.crew -= n;
  syncFlagship(state);
  appendLog(state, currentDay, `遣散水手 ${n} 名。`);
  return { ok: true, message: `已遣散 ${n} 名水手` };
}

export function repairHull(state: PlayState, points: number, currentDay: number): PlayActionResult {
  if (!Number.isFinite(points)) return { ok: false, reason: '无效的修缮点数' };
  const damage = state.ship.maxHull - state.ship.hull;
  if (damage <= 0) return { ok: false, reason: '船体完好，无需修缮' };
  const fix = Math.min(damage, Math.max(1, Math.floor(points)));
  advanceEconomyInPlace(state, currentDay);
  const cost = Math.ceil(fix * PROVISION_TUNING.HULL_REPAIR_COST * (1 - getHarborDiscount(state, state.currentPortId)));
  if (cost > state.gold) return { ok: false, reason: `金币不足（修理 ${fix} 点需 ${cost} 金）` };
  state.gold -= cost;
  state.ship.hull += fix;
  syncFlagship(state);
  appendLog(state, currentDay, `在造船厂修缮船体 +${fix}（-${cost} 金）。`);
  return { ok: true, message: `船体耐久 +${fix}（-${cost} 金）` };
}

export function nextHoldUpgradeCost(ship: PlayShipState): number | null {
  const tier = Math.max(0, Math.floor(ship.holdBonus / HOLD_UPGRADE_STEP));
  return tier < HOLD_UPGRADE_COSTS.length ? HOLD_UPGRADE_COSTS[tier] : null;
}

export function upgradeHold(state: PlayState, currentDay: number): PlayActionResult {
  const cost = nextHoldUpgradeCost(state.ship);
  if (cost === null) return { ok: false, reason: '该船货舱已改装至最大容量' };
  const flagship = state.fleet.find(({ id }) => id === state.flagshipId)!;
  const limits = getShipRefitLimits(flagship.blueprintId, getPortDevelopment(state, state.currentPortId).industry);
  const refit = { cargoHold: shipCapacity(state.ship) + HOLD_UPGRADE_STEP, gunSlots: flagship.refit.gunSlots, crewBerths: state.ship.maxCrew };
  if (refit.cargoHold > limits.cargoHold.max || getRefitVolume(refit) > limits.volume) {
    return { ok: false, reason: '现有火炮与铺位配置没有留下足够的改舱容积' };
  }
  advanceEconomyInPlace(state, currentDay);
  if (state.gold < cost) return { ok: false, reason: `改装货舱需 ${cost} 金（当前 ${state.gold} 金）` };
  state.gold -= cost;
  state.ship.holdBonus += HOLD_UPGRADE_STEP;
  syncFlagship(state);
  appendLog(state, currentDay, `船厂扩建货舱 +${HOLD_UPGRADE_STEP}（总容积 ${shipCapacity(state.ship)}，-${cost} 金）。`);
  return { ok: true, message: `货舱扩容 +${HOLD_UPGRADE_STEP}（-${cost} 金）` };
}

export function buyNewShip(state: PlayState, targetKind: ShipKind, currentDay: number): PlayActionResult {
  if (state.ship.kind === targetKind) return { ok: false, reason: '当前旗舰已是该船型' };
  const spec = SHIP_SPECS[targetKind];
  const tradeIn = Math.floor(SHIP_SPECS[state.ship.kind].price * 0.5);
  const netCost = Math.max(0, spec.price - tradeIn);
  if (usedHold(state.ship) > spec.capacity) {
    return { ok: false, reason: `当前所载货物与水粮（${usedHold(state.ship)}）超过 ${spec.zh} 原始舱容（${spec.capacity}）` };
  }
  advanceEconomyInPlace(state, currentDay);
  if (state.gold < netCost) return { ok: false, reason: `换购需补差价 ${netCost} 金（含旧船折价 ${tradeIn} 金）` };
  state.gold -= netCost;
  state.ship.kind = targetKind;
  state.ship.hull = spec.maxHull;
  state.ship.maxHull = spec.maxHull;
  state.ship.holdBonus = 0;
  delete state.ship.baseCapacity;
  state.ship.minCrew = spec.minCrew;
  state.ship.maxCrew = spec.maxCrew;
  state.ship.crew = Math.min(spec.maxCrew, state.ship.crew);
  const flagshipIndex = state.fleet.findIndex(({ id }) => id === state.flagshipId);
  state.fleet[flagshipIndex] = createFlagship(state.ship);
  appendLog(state, currentDay, `换购新旗舰「${spec.zh}」（实付差价 ${netCost} 金）。`);
  return { ok: true, message: `已换购 ${spec.zh}（-${netCost} 金）` };
}

export function recordDiscoveries(state: PlayState, found: readonly DiscoveryDef[], currentDay: number): number {
  let gainedFame = 0;
  for (const d of found) {
    if (state.discoveries[d.id]) continue;
    state.discoveries[d.id] = { discoveredDay: Math.floor(currentDay), reported: false };
    state.fame.adventure += d.fame;
    gainedFame += d.fame;
    appendLog(state, currentDay, `发现地理奇观「${d.zh}」！冒险名声 +${d.fame}。`);
  }
  return gainedFame;
}

export function reportDiscoveries(state: PlayState, currentDay: number): { count: number; goldEarned: number } {
  let count = 0;
  let goldEarned = 0;
  for (const [id, rec] of Object.entries(state.discoveries)) {
    if (rec.reported) continue;
    const def = DISCOVERIES_BY_ID.get(id);
    rec.reported = true;
    count++;
    goldEarned += def?.gold ?? 0;
  }
  if (count > 0) {
    advanceEconomyInPlace(state, currentDay);
    state.gold += goldEarned;
    appendLog(state, currentDay, `向航海家公会上报 ${count} 处新发现物，获赏 ${goldEarned} 金。`);
  }
  return { count, goldEarned };
}

export function isCommissionComplete(state: PlayState, id: string): boolean {
  if (id === 'comm-gibraltar') return !!state.discoveries['strait-of-gibraltar']?.reported;
  if (id === 'comm-ceuta-salt') return state.ceutaSaltSold >= 15;
  if (id === 'comm-tunis-voyage') return state.visitedPorts.includes('tunis') && !!state.discoveries['ruins-of-carthage'];
  if (id === 'comm-atlantic-islands') return state.visitedPorts.includes('funchal') && state.visitedPorts.includes('las-palmas');
  return false;
}

export function acceptCommission(state: PlayState, id: string, currentDay: number): PlayActionResult {
  const def = COMMISSIONS.find((c) => c.id === id);
  if (!def) return { ok: false, reason: '未知委托' };
  const rec = state.commissions[id];
  if (rec?.accepted) return { ok: false, reason: '已承接该委托' };
  state.commissions[id] = { accepted: true, claimed: false };
  appendLog(state, currentDay, `承接${def.zh}。`);
  return { ok: true, message: `已承接：${def.zh}` };
}

export function claimCommission(state: PlayState, id: string, currentDay: number): PlayActionResult {
  const def = COMMISSIONS.find((c) => c.id === id);
  if (!def) return { ok: false, reason: '未知委托' };
  const rec = state.commissions[id];
  if (rec?.claimed) return { ok: false, reason: '已领取过该委托报酬' };
  if (!isCommissionComplete(state, id)) return { ok: false, reason: `尚未达成委托条件：${def.desc}` };
  advanceEconomyInPlace(state, currentDay);
  state.commissions[id] = { accepted: true, claimed: true };
  state.gold += def.rewardGold;
  state.fame[def.fameKind] += def.rewardFame;
  addPortTrust(state, state.currentPortId, 10);
  appendLog(state, currentDay, `完成「${def.zh}」，获赏 ${def.rewardGold} 金、${def.fameKind === 'adventure' ? '冒险' : '贸易'}名声 +${def.rewardFame}。`);
  return { ok: true, message: `委托完成！+${def.rewardGold} 金 · 名声 +${def.rewardFame}` };
}

export function depositBank(state: PlayState, amount: number, currentDay: number): PlayActionResult {
  const n = Math.floor(amount);
  if (!Number.isSafeInteger(n) || n <= 0) return { ok: false, reason: '存入金额须大于 0' };
  advanceEconomyInPlace(state, currentDay);
  if (state.gold < n) return { ok: false, reason: `随身金币不足（当前 ${state.gold} 金）` };
  state.gold -= n;
  state.bankGold += n;
  appendLog(state, currentDay, `在钱庄存入 ${n} 金（钱庄余额 ${state.bankGold} 金）。`);
  return { ok: true, message: `已存入 ${n} 金` };
}

export function withdrawBank(state: PlayState, amount: number, currentDay: number): PlayActionResult {
  const n = Math.floor(amount);
  if (!Number.isSafeInteger(n) || n <= 0) return { ok: false, reason: '取出金额须大于 0' };
  advanceEconomyInPlace(state, currentDay);
  if (state.bankGold < n) return { ok: false, reason: `钱庄余额不足（当前 ${state.bankGold} 金）` };
  state.bankGold -= n;
  state.gold += n;
  appendLog(state, currentDay, `自钱庄取出 ${n} 金（钱庄余额 ${state.bankGold} 金）。`);
  return { ok: true, message: `已取出 ${n} 金` };
}

export function applySeaDay(state: PlayState, days: number, currentDay: number): SeaDaySettlementOutcome {
  const input = {
    food: state.ship.food, water: state.ship.water, crew: state.ship.crew,
    rationRate: state.rationRate, crewHealth: state.crewHealth, morale: state.morale,
    medicalRelief: getOfficerBonuses(state).medicalRelief,
  };
  const count = Number.isSafeInteger(Math.floor(days)) ? Math.max(0, Math.floor(days)) : 0;
  const endDay = Number.isSafeInteger(Math.floor(currentDay)) ? Math.floor(currentDay) : state.economyStartDay;
  let day = endDay - count + 1;
  advanceEconomyInPlace(state, day - 1);
  let result = settleDaysAtSea(input, 0);
  while (day <= endDay) {
    // Pay the crew present on the actual settlement day, including during a multi-day crossing.
    const boundary = Math.min(endDay, MONTHLY_TUNING.daysPerMonth * (state.lastSettledMonth + 1));
    const span = boundary - day + 1;
    const out = settleDaysAtSea({ ...input, ...result }, span);
    result = {
      ...out,
      daysSettled: result.daysSettled + out.daysSettled,
      starvationDays: result.starvationDays + out.starvationDays,
      deaths: result.deaths + out.deaths,
    };
    state.ship.food = out.food;
    state.ship.water = out.water;
    state.ship.crew = out.crew;
    advanceEconomyInPlace(state, boundary);
    day = boundary + 1;
  }
  state.crewHealth = result.crewHealth;
  state.morale = result.morale;
  state.daysAtSea += result.daysSettled;
  syncFlagship(state);
  if (result.deaths > 0) {
    addLog(state, currentDay, `海上断粮缺水：船员减员 ${result.deaths} 名（余 ${result.crew} 人）${result.adrift ? '，船只漂泊！' : '。'}`);
  }
  return result;
}

export function setRationRate(state: PlayState, rate: RationRate): PlayReduction {
  if (!RATION_RATES.includes(rate)) return { ok: false, reason: '无效的水粮配给率' };
  return reducePlay(state, `水粮配给率已设为 ${rate * 100}%。`, (next) => { next.rationRate = rate; });
}
