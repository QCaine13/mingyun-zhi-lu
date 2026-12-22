import { PORT_ZH } from './catalog.ts';
import { CORE_OFFICERS, isFullCaptain } from './officers.ts';
import type { PlayState } from './playerState.ts';
import { getPortDevelopment } from './ports.ts';
import { reducePlay, type PlayReduction } from './reducer.ts';

export type RankTier = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export const RANKS = {
  1: 'unranked', 2: 'knight', 3: 'baronet', 4: 'baron',
  5: 'viscount', 6: 'earl', 7: 'marquis', 8: 'duke',
} as const satisfies Record<RankTier, string>;

interface RankRequirements {
  singleFame?: number;
  totalFame?: number;
  fameEach?: number;
  investingPorts?: number;
  singlePortInvestment?: number;
  totalInvestment?: number;
  commerce?: number;
  industry?: number;
  industrialPorts?: number;
  developedPort?: number;
  homeDevelopment?: number;
  captains?: number;
  fullCaptains?: number;
  convoyCharter?: boolean;
  coreOfficers?: boolean;
}

const REQUIREMENTS: Record<Exclude<RankTier, 1>, RankRequirements> = {
  2: { singleFame: 80, captains: 1 },
  3: { totalFame: 200, singlePortInvestment: 1000, captains: 2 },
  4: { totalFame: 420, investingPorts: 2, totalInvestment: 3500, commerce: 250, captains: 3 },
  5: { fameEach: 300, totalFame: 900, industry: 350, investingPorts: 3, totalInvestment: 10000, captains: 4 },
  6: { fameEach: 600, totalFame: 1800, developedPort: 550, totalInvestment: 25000, convoyCharter: true, captains: 5 },
  7: { fameEach: 1100, totalFame: 3400, industry: 700, industrialPorts: 2, totalInvestment: 55000, fullCaptains: 6 },
  8: { fameEach: 1800, totalFame: 5600, homeDevelopment: 850, totalInvestment: 100000, coreOfficers: true },
};

type BlockerId = keyof RankRequirements;
export interface RankBlocker {
  id: BlockerId;
  current: number;
  required: number;
}

function getBlockers(state: PlayState, nextTier: Exclude<RankTier, 1>): RankBlocker[] {
  const req = REQUIREMENTS[nextTier];
  const ports = Object.keys(PORT_ZH).map((id) => getPortDevelopment(state, id));
  const officers = Object.values(state.officers);
  const home = getPortDevelopment(state, state.homePortId);
  const coreIds = Object.keys(CORE_OFFICERS);
  const checks: RankBlocker[] = [];
  const check = (id: BlockerId, current: number, required?: number) => {
    if (required !== undefined && current < required) checks.push({ id, current, required });
  };
  check('singleFame', Math.max(state.fame.adventure, state.fame.trade), req.singleFame);
  check('fameEach', Math.min(state.fame.adventure, state.fame.trade), req.fameEach);
  check('totalFame', state.fame.adventure + state.fame.trade, req.totalFame);
  check('investingPorts', ports.filter((port) => port.investedGold > 0).length, req.investingPorts);
  check('singlePortInvestment', Math.max(...ports.map((port) => port.investedGold)), req.singlePortInvestment);
  check('totalInvestment', ports.reduce((total, port) => total + port.investedGold, 0), req.totalInvestment);
  check('commerce', Math.max(...ports.map((port) => port.commerce)), req.commerce);
  if (req.industrialPorts !== undefined) {
    check('industrialPorts', ports.filter((port) => port.industry >= req.industry!).length, req.industrialPorts);
  } else {
    check('industry', Math.max(...ports.map((port) => port.industry)), req.industry);
  }
  check('developedPort', Math.max(...ports.map((port) => Math.min(port.commerce, port.industry))), req.developedPort);
  check('homeDevelopment', Math.min(home.commerce, home.industry), req.homeDevelopment);
  check('captains', nextTier === 2 ? officers.filter((officer) => officer.assignedRole === null).length : officers.length, req.captains);
  check('fullCaptains', officers.filter(isFullCaptain).length, req.fullCaptains);
  if (req.convoyCharter) check('convoyCharter', Number(state.convoyCharter), 1);
  if (req.coreOfficers) check('coreOfficers', coreIds.filter((id) => Object.hasOwn(state.officers, id)).length, coreIds.length);
  return checks;
}

export function evaluateRankAndFleetCap(state: PlayState) {
  const nextTier = state.rank === 8 ? null : (state.rank + 1) as Exclude<RankTier, 1>;
  return {
    tier: state.rank,
    rank: RANKS[state.rank],
    fleetCap: state.rank,
    nextTier,
    blockers: nextTier === null ? [] : getBlockers(state, nextTier),
  };
}

export function promoteRank(state: PlayState, currentDay: number): PlayReduction {
  const { nextTier, blockers } = evaluateRankAndFleetCap(state);
  if (nextTier === null) return { ok: false, reason: '已达最高爵位' };
  if (blockers.length) return { ok: false, reason: '尚未满足下一阶爵位条件' };
  return reducePlay(state, `晋升至 ${RANKS[nextTier]}，舰队编制上限 ${nextTier} 艘。`, (next) => {
    next.rank = nextTier;
  }, currentDay);
}
