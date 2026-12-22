// Regional reference pricing, trade impact, and deterministic market history.
import { GOODS_BY_ID, PORT_MARKETS, PORT_ZH, TRADE_GOODS } from './catalog.ts';
import { getOfficerBonuses } from './officers.ts';
import type { PlayState, SeaMarketShock, SeaTradeRumor } from './playerState.ts';
import { getPortDevelopment, getPortStock, getPortTaxRate, isPlayablePort } from './ports.ts';
import { seededRoll } from './random.ts';

export const MARKET_TUNING = {
  MARGIN: 0.1,
  MIN_INDEX: 40,
  MAX_INDEX: 200,
  IMPACT_UNITS_PER_POINT: 3,
  REGRESSION_POINTS_PER_DAY: 1,
  HISTORY_DAYS: 30,
  MIN_EVENT_MULTIPLIER: 0.65,
  MAX_EVENT_MULTIPLIER: 2,
} as const;

export interface MarketPriceRecord {
  index: number;
  updatedDay: number;
}

export type MarketPriceState = Record<string, Record<string, MarketPriceRecord>>;
export type MarketEventKind = 'harvest-boom' | 'shortage' | 'royal-charter';

const REGIONS = {
  iberia: { zh: '伊比利亚', ports: ['lisbon', 'lagos', 'cadiz'], harvest: ['wine', 'olive-oil', 'almonds'], shortage: ['cork', 'wheat', 'dried-fish'] },
  maghreb: { zh: '北非', ports: ['ceuta', 'tunis', 'safi'], harvest: ['dates', 'wool', 'wheat'], shortage: ['rock-salt', 'linen'] },
  atlantic: {
    zh: '大西洋群岛', ports: ['funchal', 'las-palmas', 'angra', 'ribeira-grande'],
    harvest: ['cane-sugar', 'wine', 'dried-fish'], shortage: ['wheat', 'rock-salt'],
  },
} as const;
const EVENT_RULES = {
  'harvest-boom': { multiplier: 0.78, zh: '丰收增产' },
  shortage: { multiplier: 1.28, zh: '供货紧缺' },
  'royal-charter': { multiplier: 1.18, zh: '王室采购' },
} as const;
const EVENT_KINDS = Object.keys(EVENT_RULES) as MarketEventKind[];
const EVENT_PERIOD = 7;

export interface MarketEvent {
  id: string;
  kind: MarketEventKind;
  portIds: readonly string[];
  goodId: string;
  startDay: number;
  endDay: number;
  multiplier: number;
  rumor: string;
}

function eventsForWeek(worldSeed: number, week: number): MarketEvent[] {
  const events: MarketEvent[] = [];
  for (const [regionId, region] of Object.entries(REGIONS)) {
    const roll = seededRoll(worldSeed, week, `market:${regionId}`);
    if (roll() < 0.25) continue;
    const kind = EVENT_KINDS[Math.floor(roll() * EVENT_KINDS.length)];
    const goods = kind === 'harvest-boom' ? region.harvest : kind === 'shortage' ? region.shortage : ['wheat', 'wine', 'linen'];
    const goodId = goods[Math.floor(roll() * goods.length)];
    const startDay = week * EVENT_PERIOD + Math.floor(roll() * 3);
    const duration = 3 + Math.floor(roll() * 3);
    const rule = EVENT_RULES[kind];
    events.push({
      id: `${regionId}-${week}`, kind, portIds: [...region.ports], goodId, startDay,
      endDay: startDay + duration - 1, multiplier: rule.multiplier,
      rumor: `${region.zh}传来「${GOODS_BY_ID.get(goodId)!.zh}${rule.zh}」的消息。`,
    });
  }
  return events;
}

export function getActiveMarketEvents(worldSeed: number, epochDay: number, portId?: string): MarketEvent[] {
  if (!Number.isSafeInteger(Math.floor(epochDay)) || epochDay < 0) return [];
  const day = Math.floor(epochDay);
  return eventsForWeek(worldSeed, Math.floor(day / EVENT_PERIOD)).filter((event) =>
    day >= event.startDay && day <= event.endDay && (portId === undefined || event.portIds.includes(portId)),
  );
}

/** Current and upcoming reports through the next three game days. */
export function getMarketRumors(worldSeed: number, epochDay: number, portId?: string): MarketEvent[] {
  if (!Number.isSafeInteger(Math.floor(epochDay)) || epochDay < 0) return [];
  const day = Math.floor(epochDay);
  const week = Math.floor(day / EVENT_PERIOD);
  return [...eventsForWeek(worldSeed, week), ...eventsForWeek(worldSeed, week + 1)].filter((event) =>
    event.endDay >= day && event.startDay <= day + 3 && (portId === undefined || event.portIds.includes(portId)),
  ).sort((a, b) => a.startDay - b.startDay);
}

export function getActiveSeaMarketShocks(state: PlayState, currentDay: number, portId?: string): SeaMarketShock[] {
  const day = Math.floor(currentDay);
  if (!Number.isSafeInteger(day) || day < 0 || !Array.isArray(state.seaMarketShocks)) return [];
  return state.seaMarketShocks.filter((shock) => shock
    && Number.isSafeInteger(shock.startDay) && Number.isSafeInteger(shock.endDay)
    && shock.startDay >= 0 && shock.startDay <= day && day <= shock.endDay
    && isPlayablePort(shock.portId) && GOODS_BY_ID.has(shock.goodId)
    && Number.isFinite(shock.multiplier) && shock.multiplier > 0
    && (portId === undefined || shock.portId === portId));
}

export function getActiveSeaTradeRumors(state: PlayState, currentDay: number, portId?: string): SeaTradeRumor[] {
  const day = Math.floor(currentDay);
  if (!Number.isSafeInteger(day) || day < 0 || !Array.isArray(state.seaTradeRumors)) return [];
  return state.seaTradeRumors.filter((rumor) => rumor && Number.isSafeInteger(rumor.expiresDay) && day <= rumor.expiresDay
    && isPlayablePort(rumor.portId) && GOODS_BY_ID.has(rumor.goodId)
    && (rumor.trend === 'surge' || rumor.trend === 'glut')
    && Number.isFinite(rumor.expectedMultiplier) && rumor.expectedMultiplier > 0
    && (portId === undefined || rumor.portId === portId));
}

export function clampIndex(idx: number): number {
  return Math.max(MARKET_TUNING.MIN_INDEX, Math.min(MARKET_TUNING.MAX_INDEX, Math.round(idx)));
}

export function regressedIndex(entry: MarketPriceRecord | undefined, currentDay: number): number {
  if (!entry) return 100;
  const elapsed = Math.max(0, Math.floor(currentDay) - Math.floor(entry.updatedDay));
  if (elapsed <= 0) return clampIndex(entry.index);
  const delta = elapsed * MARKET_TUNING.REGRESSION_POINTS_PER_DAY;
  if (entry.index > 100) return clampIndex(Math.max(100, entry.index - delta));
  if (entry.index < 100) return clampIndex(Math.min(100, entry.index + delta));
  return 100;
}

export function currentPortIndex(prices: MarketPriceState, portId: string, goodId: string, currentDay: number): number {
  return regressedIndex(prices[portId]?.[goodId], currentDay);
}

export function regionMultiplier(portId: string, goodId: string): number {
  if (!isPlayablePort(portId)) return 1;
  const market = PORT_MARKETS[portId];
  if (market.supplies.includes(goodId)) return 0.6;
  if (market.demands.includes(goodId)) return 1.8;
  return 1;
}

function pricesAt(portId: string, goodId: string, index: number, multiplier: number, spread: number) {
  const base = GOODS_BY_ID.get(goodId)?.basePrice ?? 20;
  const reference = base * regionMultiplier(portId, goodId) * clampIndex(index) / 100 * multiplier;
  const sell = Math.max(1, Math.floor(reference * (1 - spread)));
  const buy = Math.max(sell + 1, Math.ceil(reference * (1 + spread)));
  return { buy, sell, reference };
}

export function unitPrices(portId: string, goodId: string, index: number): { buy: number; sell: number; reference: number } {
  return pricesAt(portId, goodId, index, 1, MARKET_TUNING.MARGIN);
}

export interface SettleResult {
  totalPrice: number;
  nextIndex: number;
  unitFirst: number;
  unitLast: number;
}

type TradeSide = 'buy' | 'sell';

function settleTrade(
  portId: string, goodId: string, startIndex: number, quantity: number, side: TradeSide,
  chunk: number = MARKET_TUNING.IMPACT_UNITS_PER_POINT, multiplier = 1, spread: number = MARKET_TUNING.MARGIN,
): SettleResult {
  let idx = clampIndex(startIndex);
  const first = pricesAt(portId, goodId, idx, multiplier, spread)[side];
  const direction = side === 'buy' ? 1 : -1;
  let remaining = Number.isSafeInteger(Math.floor(quantity)) ? Math.floor(quantity) : 0;
  let total = 0;
  let last = first;
  while (remaining > 0) {
    const next = clampIndex(idx + direction);
    const moved = next === idx ? remaining : Math.min(remaining, chunk);
    last = pricesAt(portId, goodId, idx, multiplier, spread)[side];
    total += last * moved;
    remaining -= moved;
    if (moved === chunk) idx = next;
  }
  return { totalPrice: total, nextIndex: idx, unitFirst: first, unitLast: last };
}

export function settleBuy(portId: string, goodId: string, startIndex: number, quantity: number): SettleResult {
  return settleTrade(portId, goodId, startIndex, quantity, 'buy');
}

export function settleSell(portId: string, goodId: string, startIndex: number, quantity: number): SettleResult {
  return settleTrade(portId, goodId, startIndex, quantity, 'sell');
}

export interface TradeQuote extends SettleResult {
  reference: number;
  subtotal: number;
  taxRate: number;
  taxGold: number;
}

function eventMultiplier(
  events: readonly MarketEvent[], shocks: readonly SeaMarketShock[], portId: string, goodId: string,
): number {
  let multiplier = events.find((event) => event.goodId === goodId && event.portIds.includes(portId))?.multiplier ?? 1;
  for (const shock of shocks) {
    if (shock.portId === portId && shock.goodId === goodId) multiplier *= shock.multiplier;
  }
  return Math.max(MARKET_TUNING.MIN_EVENT_MULTIPLIER, Math.min(MARKET_TUNING.MAX_EVENT_MULTIPLIER, multiplier));
}

export function previewTradeQuote(
  state: PlayState, portId: string, goodId: string, side: TradeSide, quantity: number, currentDay: number, shipId = state.flagshipId,
): TradeQuote | null {
  if (!isPlayablePort(portId) || !GOODS_BY_ID.has(goodId)
    || (side === 'buy' && !getPortStock(state, portId).includes(goodId))
    || (side !== 'buy' && side !== 'sell') || !Number.isSafeInteger(quantity) || quantity < 1
    || !Number.isSafeInteger(Math.floor(currentDay)) || currentDay < 0) return null;
  const index = currentPortIndex(state.marketPrices, portId, goodId, currentDay);
  const { commerce } = getPortDevelopment(state, portId);
  const chunk = MARKET_TUNING.IMPACT_UNITS_PER_POINT + Math.floor(commerce / 100);
  const bonus = getOfficerBonuses(state, shipId);
  const spread = MARKET_TUNING.MARGIN - bonus.bargainRate;
  const events = getActiveMarketEvents(state.worldSeed, currentDay, portId);
  const shocks = getActiveSeaMarketShocks(state, currentDay, portId);
  const multiplier = eventMultiplier(events, shocks, portId, goodId);
  const settled = settleTrade(portId, goodId, index, quantity, side, chunk, multiplier, spread);
  const taxRate = getPortTaxRate(state, portId, bonus.taxReliefRate);
  // Whole gold is charged once on the trade total. Fixed-rate precision avoids rounding an exact tax up.
  const tax = Math.ceil(settled.totalPrice * Math.round(taxRate * 1_000_000) / 1_000_000);
  const taxGold = side === 'buy' ? tax : Math.min(settled.totalPrice - 1, tax);
  return {
    ...settled,
    reference: pricesAt(portId, goodId, index, multiplier, spread).reference,
    subtotal: settled.totalPrice, taxRate, taxGold,
    totalPrice: side === 'buy' ? settled.totalPrice + taxGold : settled.totalPrice - taxGold,
  };
}

export interface MarketSnapshot {
  day: number;
  prices: Record<string, Record<string, number>>;
}

function snapshotMarket(state: PlayState, day: number): MarketSnapshot {
  const events = getActiveMarketEvents(state.worldSeed, day);
  const shocks = getActiveSeaMarketShocks(state, day);
  const prices: MarketSnapshot['prices'] = {};
  for (const portId of Object.keys(PORT_ZH)) {
    prices[portId] = {};
    for (const { id } of TRADE_GOODS) {
      const index = currentPortIndex(state.marketPrices, portId, id, day);
      const reference = pricesAt(portId, id, index, eventMultiplier(events, shocks, portId, id), MARKET_TUNING.MARGIN).reference;
      prices[portId][id] = Math.round(reference * 100) / 100;
    }
  }
  return { day, prices };
}

/** Record before changing a market index on a new day so skipped days keep their earlier prices. */
export function recordMarketHistory(state: PlayState, currentDay: number, refresh = false): void {
  const day = Math.floor(currentDay);
  if (!Number.isSafeInteger(day) || day < 0) return;
  const last = state.marketHistory.at(-1)?.day ?? state.economyStartDay - 1;
  if (day < last || day < state.economyStartDay) return;
  if (day === last) {
    if (refresh) state.marketHistory[state.marketHistory.length - 1] = snapshotMarket(state, day);
    return;
  }
  const earliest = Math.max(state.economyStartDay, day - MARKET_TUNING.HISTORY_DAYS + 1);
  state.marketHistory = state.marketHistory.filter((snapshot) => snapshot.day >= earliest);
  for (let d = Math.max(earliest, last + 1); d <= day; d++) state.marketHistory.push(snapshotMarket(state, d));
}

export function getMarketHistory(state: PlayState, portId: string, goodId: string): { day: number; reference: number }[] {
  if (!isPlayablePort(portId) || !GOODS_BY_ID.has(goodId)) return [];
  return state.marketHistory.map(({ day, prices }) => ({ day, reference: prices[portId][goodId] }));
}
