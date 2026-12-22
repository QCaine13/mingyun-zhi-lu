import { PORT_MARKETS, PORT_ZH } from './catalog.ts';
import type { PlayState } from './playerState.ts';
import { reducePlay, type PlayReduction } from './reducer.ts';

export type InvestmentTrack = 'commerce' | 'industry';

export interface PortDevelopment {
  commerce: number;
  industry: number;
  trust: number;
  investedGold: number;
}

export const PORT_DEVELOPMENT = {
  maxDevelopment: 1000,
  maxTrust: 100,
  goldPerPoint: 10,
  maxInvestmentGold: 1000,
  permitTrust: 80,
  harborDiscountTrust: 40,
} as const;

export function isPlayablePort(portId: string): boolean {
  return Object.hasOwn(PORT_ZH, portId);
}

const BASE_DEVELOPMENT: Readonly<PortDevelopment> = Object.freeze({ commerce: 0, industry: 0, trust: 0, investedGold: 0 });
const IMPORTS = [
  { id: 'linen', requiredCommerce: 250 },
  { id: 'ceramics', requiredCommerce: 250 },
  { id: 'coral', requiredCommerce: 550 },
  { id: 'carpet', requiredCommerce: 550 },
  { id: 'saffron', requiredCommerce: 850 },
  { id: 'silverware', requiredCommerce: 850 },
];

export function getPortDevelopment(state: Pick<PlayState, 'portDevelopment'>, portId: string): Readonly<PortDevelopment> {
  return Object.hasOwn(state.portDevelopment, portId) ? state.portDevelopment[portId] : BASE_DEVELOPMENT;
}

export function investInPort(
  state: PlayState, portId: string, track: InvestmentTrack, amountGold: number, currentDay: number,
): PlayReduction {
  if (!isPlayablePort(portId)) return { ok: false, reason: '未知投资港口' };
  if (track !== 'commerce' && track !== 'industry') return { ok: false, reason: '未知投资方向' };
  const { goldPerPoint, maxInvestmentGold, maxDevelopment } = PORT_DEVELOPMENT;
  if (!Number.isSafeInteger(amountGold) || amountGold < goldPerPoint || amountGold > maxInvestmentGold || amountGold % goldPerPoint) {
    return { ok: false, reason: `单笔投资须为 ${goldPerPoint} 金的倍数，最多 ${maxInvestmentGold} 金` };
  }
  const old = getPortDevelopment(state, portId);
  const gain = amountGold / goldPerPoint;
  if (old[track] + gain > maxDevelopment) return { ok: false, reason: '投资超过港口发展上限' };
  if (state.gold < amountGold) return { ok: false, reason: '可用金币不足' };
  return reducePlay(state, `投资${PORT_ZH[portId]}${track === 'commerce' ? '商业' : '工业'} ${amountGold} 金，发展度 +${gain}。`, (next) => {
    next.gold -= amountGold;
    next.portDevelopment[portId] = { ...old, [track]: old[track] + gain, investedGold: old.investedGold + amountGold };
  }, currentDay);
}

export function addPortTrust(state: PlayState, portId: string, points: number): void {
  if (!isPlayablePort(portId) || !Number.isSafeInteger(points) || points <= 0) return;
  const old = getPortDevelopment(state, portId);
  state.portDevelopment[portId] = { ...old, trust: Math.min(PORT_DEVELOPMENT.maxTrust, old.trust + points) };
}

/** Awards reputation and local trust for a completed regional quest or other one-time achievement. */
export function awardPortReputation(
  state: PlayState, portId: string, reward: { adventure: number; trade: number; trust: number },
): PlayReduction {
  if (!isPlayablePort(portId) || !Object.values(reward).every((n) => Number.isSafeInteger(n) && n >= 0)) {
    return { ok: false, reason: '无效的港口声望奖励' };
  }
  return reducePlay(state, `${PORT_ZH[portId]}声望已更新。`, (next) => {
    next.fame.adventure += reward.adventure;
    next.fame.trade += reward.trade;
    addPortTrust(next, portId, reward.trust);
  });
}

export function getPortStock(state: PlayState, portId: string): readonly string[] {
  if (!isPlayablePort(portId)) return [];
  const market = PORT_MARKETS[portId];
  const { commerce } = getPortDevelopment(state, portId);
  return [...market.stock, ...IMPORTS.filter(({ id, requiredCommerce }) =>
    commerce >= requiredCommerce && !market.stock.includes(id),
  ).map(({ id }) => id)];
}

export function getPortTaxRate(state: PlayState, portId: string, accountantRelief = 0): number {
  if (!isPlayablePort(portId) || portId === state.homePortId || state.permits.includes(portId)) return 0;
  const { commerce, trust } = getPortDevelopment(state, portId);
  return Math.max(0.01, 0.08 - commerce * 0.00003 - trust * 0.0004 - accountantRelief);
}

export function issueTaxPermit(state: PlayState, portId: string, currentDay: number): PlayReduction {
  if (!isPlayablePort(portId) || getPortDevelopment(state, portId).trust < PORT_DEVELOPMENT.permitTrust) {
    return { ok: false, reason: '地方信任度不足，无法申请免税特许状' };
  }
  if (state.permits.includes(portId)) return { ok: false, reason: '已持有该港免税特许状' };
  return reducePlay(state, `获颁${PORT_ZH[portId]}免税特许状。`, (next) => {
    next.permits.push(portId);
  }, currentDay);
}

export function getHarborDiscount(state: PlayState, portId: string): number {
  const { trust } = getPortDevelopment(state, portId);
  return trust >= PORT_DEVELOPMENT.harborDiscountTrust ? trust / 500 : 0;
}

export function getBankCreditLimit(state: PlayState, portId: string): number {
  if (!isPlayablePort(portId)) return 0;
  return 300 * state.rank + getPortDevelopment(state, portId).commerce * 5;
}
