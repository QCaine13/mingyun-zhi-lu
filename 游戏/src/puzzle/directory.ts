// 10 港昼夜解谜触发总表：告诉港口前端在 (portId, period) 时哪些建筑 / 码头可以触发取证、对质、谜题或遗迹探险。
// Pure data + pure functions. Every trigger is bound to a building kind that exists in that port's JSON
// (checked by tests/puzzleBridge.test.ts against src/content/ports/<id>.json), or to the dock.
import type { BuildingKind } from '../port/layout.ts';
import { DEBATE_CASES, type DayPeriod, type SpotPeriod } from './debate.ts';
import { EXPEDITIONS } from './expedition.ts';
import { CHART_TARGETS, addClue, getClue, mergeChartFragments, type MateId, type PuzzlePortId } from './journal.ts';
import { LAYTON_PUZZLES } from './laytonBox.ts';
import type { PuzzleProgressSnapshot } from './progress.ts';

export type TriggerKind = 'investigation-spot' | 'debate-ready' | 'layton-puzzle' | 'expedition-entry';

export interface PortPuzzleTrigger {
  id: string;
  kind: TriggerKind;
  portId: PuzzlePortId;
  buildingKind: BuildingKind | 'dock';
  period: SpotPeriod;
  titleZh: string;
  /** case / puzzle / expedition id */
  refId: string;
  /** spot → clue id it yields; expedition → discovery site id */
  secondaryId?: string;
  unlockedMateId?: MateId;
  completed: boolean;
  /** false when a prerequisite is missing (see blockedReasonZh) */
  availableNow: boolean;
  blockedReasonZh?: string;
}

type Placement = { buildingKind: BuildingKind | 'dock'; period: SpotPeriod };

/** Where the final cross-examination of each case is held. */
export const DEBATE_VENUES: Readonly<Record<string, Placement>> = {
  // 里斯本盐商行会提出指控，对质在行会大厅
  'case-01-lisbon-ceuta-salt': { buildingKind: 'guild', period: 'any' },
  // 马德拉检疫委员会设在总督官邸
  'case-02-funchal-sugar-quarantine': { buildingKind: 'palace', period: 'any' },
  // 佛得角王室商馆长（feitor）在官邸主持盐税申诉
  'case-03-ribeira-salt-seal': { buildingKind: 'palace', period: 'any' },
};

/** Where each Layton puzzle is posed in its port, by theme (sea / ledger / sky / gunnery). */
export const PUZZLE_PLACEMENTS: Readonly<Record<string, Placement>> = {
  'lb-01-lagos-noon-sun': { buildingKind: 'dock', period: 'day' }, // 正午测日高
  'lb-02-ballast-stones': { buildingKind: 'shipyard', period: 'any' }, // 船坞杠杆秤
  'lb-03-tarifa-high-water': { buildingKind: 'harbor', period: 'any' }, // 港务所潮时盘
  'lb-04-false-ledger': { buildingKind: 'guild', period: 'day' }, // 商会查账
  'lb-05-westerly-route': { buildingKind: 'dock', period: 'day' }, // 领港小艇
  'lb-06-hold-trim': { buildingKind: 'dock', period: 'any' }, // 码头装船
  'lb-07-caesar-letter': { buildingKind: 'tavern', period: 'night' }, // 酒馆截获密函
  'lb-08-sandglass-watch': { buildingKind: 'dock', period: 'night' }, // 夜间值更
  'lb2-01-gunner-quadrant': { buildingKind: 'dock', period: 'day' }, // 护航船炮
  'lb2-02-pole-star': { buildingKind: 'dock', period: 'night' }, // 夜测北极星
  'lb2-03-sugar-weights': { buildingKind: 'market', period: 'day' }, // 交易所糖锭秤
  'lb2-04-trade-wind-sweep': { buildingKind: 'harbor', period: 'day' }, // 港务所派测深艇
  'lb2-05-arroba-ledger': { buildingKind: 'warehouse', period: 'any' }, // 糖庄过磅单
  'lb2-06-polybius-note': { buildingKind: 'landmark', period: 'day' }, // 城门外水井
  'lb2-07-sugar-crates': { buildingKind: 'dock', period: 'any' }, // 码头糖箱
  'lb2-08-smuggler-caravel': { buildingKind: 'harbor', period: 'any' }, // 港务所缉私
};

/**
 * Where the ruin clues (three chart bearings + the sluice diagram of each ruin) are picked up.
 * These are what an expedition's blocked reason asks the player to go and find.
 */
export const CLUE_SITES: Readonly<Record<string, Placement>> = {
  // Carthage
  'clue-carthage-sluice-diagram': { buildingKind: 'temple', period: 'day' }, // 清真寺藏书室里的学者手绘
  'clue-carthage-bearing-tunis': { buildingKind: 'landmark', period: 'day' }, // 老城海门石刻
  'clue-carthage-bearing-safi': { buildingKind: 'shop', period: 'day' }, // 书商残页
  'clue-carthage-bearing-ceuta': { buildingKind: 'tavern', period: 'night' }, // 老领航员口诀
  // Azores
  'clue-azores-valve-diagram': { buildingKind: 'inn', period: 'any' }, // 老领航员留下的潮闸图
  'clue-azores-bearing-angra': { buildingKind: 'harbor', period: 'day' }, // 港务所回航记录
  'clue-azores-bearing-funchal': { buildingKind: 'shop', period: 'day' }, // 制图商海图边注
  'clue-azores-bearing-las-palmas': { buildingKind: 'tavern', period: 'night' }, // 老水手口诀
  // Gibraltar
  'clue-gibraltar-sluice-diagram': { buildingKind: 'house', period: 'any' }, // 安达卢西亚老学者寓所
  'clue-gibraltar-bearing-cadiz': { buildingKind: 'harbor', period: 'day' }, // 领航员手册
  'clue-gibraltar-bearing-ceuta': { buildingKind: 'landmark', period: 'dusk' }, // 望楼
  'clue-gibraltar-bearing-lagos': { buildingKind: 'shop', period: 'day' }, // 制图坊旧海图
};

/** Ruin expeditions set out from the dock by day (the mirror puzzles need sunlight). */
export const EXPEDITION_ENTRY: Placement = { buildingKind: 'dock', period: 'day' };

function chartBlock(progress: PuzzleProgressSnapshot, expeditionId: string): string | undefined {
  const target = CHART_TARGETS.find((t) => t.revealsExpeditionId === expeditionId);
  if (!target || progress.journal.revealedTargetIds.includes(target.id)) return undefined;
  const missing = target.fragmentClueIds.filter((id) => !progress.journal.clueIds.includes(id));
  if (missing.length === 0) return `三条航标方位线已集齐，请在手账中合并测绘「${target.zh}」。`;
  const titles = missing.map((id) => getClue(id)?.title ?? id);
  return `尚未测定「${target.zh}」位置：还差 ${missing.length} 条港口航标线索（${titles.join('、')}）。`;
}

export function listAllPuzzleTriggers(progress: PuzzleProgressSnapshot): readonly PortPuzzleTrigger[] {
  const out: PortPuzzleTrigger[] = [];
  const clues = progress.journal.clueIds;

  for (const c of DEBATE_CASES) {
    const solved = progress.solvedDebateCaseIds.includes(c.id);
    for (const spot of c.spots) {
      out.push({
        id: `spot:${spot.id}`,
        kind: 'investigation-spot',
        portId: spot.portId,
        buildingKind: spot.buildingKind,
        period: spot.period,
        titleZh: `调查：${getClue(spot.unlocksClueId)?.title ?? spot.unlocksClueId}`,
        refId: c.id,
        secondaryId: spot.unlocksClueId,
        completed: clues.includes(spot.unlocksClueId),
        availableNow: !solved,
        ...(solved ? { blockedReasonZh: `「${c.zh}」已结案。` } : {}),
      });
    }
    const venue = DEBATE_VENUES[c.id];
    if (!venue) throw new Error(`no debate venue for ${c.id}`);
    const missing = c.requiredClueIds.filter((id) => !clues.includes(id));
    const trigger: PortPuzzleTrigger = {
      id: `debate:${c.id}`,
      kind: 'debate-ready',
      portId: c.portIds[0]!,
      buildingKind: venue.buildingKind,
      period: venue.period,
      titleZh: `对质：${c.zh}`,
      refId: c.id,
      unlockedMateId: c.rewards.unlocksMateId,
      completed: solved,
      availableNow: !solved && missing.length === 0,
    };
    if (solved) trigger.blockedReasonZh = `「${c.zh}」已结案。`;
    else if (missing.length > 0) {
      trigger.blockedReasonZh = `证据不足：还差 ${missing.length} 条关键线索（${missing.map((id) => getClue(id)?.title ?? id).join('、')}）。`;
    }
    out.push(trigger);
  }

  for (const [clueId, place] of Object.entries(CLUE_SITES)) {
    const clue = getClue(clueId);
    if (!clue) throw new Error(`unknown clue site ${clueId}`);
    const ref = clue.chartFragment?.targetId ?? clue.linkedPuzzleId;
    if (!ref) throw new Error(`clue site ${clueId} belongs to no chart or ruin`);
    out.push({
      id: `clue:${clueId}`,
      kind: 'investigation-spot',
      portId: clue.sourcePortId,
      buildingKind: place.buildingKind,
      period: place.period,
      titleZh: `线索：${clue.title}`,
      refId: ref,
      secondaryId: clueId,
      completed: clues.includes(clueId),
      availableNow: true,
    });
  }

  for (const p of LAYTON_PUZZLES) {
    const place = PUZZLE_PLACEMENTS[p.id];
    if (!place) throw new Error(`no placement for puzzle ${p.id}`);
    const t: PortPuzzleTrigger = {
      id: `puzzle:${p.id}`,
      kind: 'layton-puzzle',
      portId: p.locationPortId,
      buildingKind: place.buildingKind,
      period: place.period,
      titleZh: `谜题：${p.title}`,
      refId: p.id,
      completed: progress.solvedPuzzleIds.includes(p.id),
      // solved puzzles stay open for replay (no reward the second time)
      availableNow: true,
    };
    if (p.unlocksMateId) t.unlockedMateId = p.unlocksMateId;
    out.push(t);
  }

  for (const e of EXPEDITIONS) {
    const cleared = progress.clearedExpeditionIds.includes(e.id);
    const blocked = cleared ? `「${e.zh}」已探明。` : chartBlock(progress, e.id);
    const t: PortPuzzleTrigger = {
      id: `expedition:${e.id}`,
      kind: 'expedition-entry',
      portId: e.nearPortId,
      buildingKind: EXPEDITION_ENTRY.buildingKind,
      period: EXPEDITION_ENTRY.period,
      titleZh: `探险：${e.zh}`,
      refId: e.id,
      secondaryId: e.siteId,
      unlockedMateId: e.rewards.unlocksMateId,
      completed: cleared,
      availableNow: blocked === undefined,
    };
    if (blocked) t.blockedReasonZh = blocked;
    out.push(t);
  }
  return out;
}

/** Triggers of one port that are open at this time of day (blocked ones included, flagged unavailable). */
export function listPortPuzzleTriggers(portId: PuzzlePortId, period: DayPeriod, progress: PuzzleProgressSnapshot): readonly PortPuzzleTrigger[] {
  return listAllPuzzleTriggers(progress).filter((t) => t.portId === portId && (t.period === 'any' || t.period === period));
}

export type CollectSiteClueResult = {
  ok: boolean;
  reason?: 'unknown-site' | 'wrong-period';
  progress: PuzzleProgressSnapshot;
  newClueId?: string;
  /** chart target triangulated by this pick-up (third bearing found) */
  revealedTargetId?: string;
};

/** Pick up the clue of a `clue:` trigger; the third bearing of a chart triangulates it automatically. */
export function collectSiteClue(progress: PuzzleProgressSnapshot, triggerId: string, period: DayPeriod): CollectSiteClueResult {
  const clueId = triggerId.startsWith('clue:') ? triggerId.slice('clue:'.length) : '';
  const place = CLUE_SITES[clueId];
  if (!place) return { ok: false, reason: 'unknown-site', progress };
  if (place.period !== 'any' && place.period !== period) return { ok: false, reason: 'wrong-period', progress };
  const isNew = !progress.journal.clueIds.includes(clueId);
  let journal = addClue(progress.journal, clueId);
  const result: CollectSiteClueResult = { ok: true, progress };
  if (isNew) result.newClueId = clueId;
  const targetId = getClue(clueId)?.chartFragment?.targetId;
  const target = CHART_TARGETS.find((t) => t.id === targetId);
  if (target) {
    const merged = mergeChartFragments(journal, target);
    journal = merged.journal;
    if (merged.newlyRevealed) result.revealedTargetId = target.id;
  }
  result.progress = journal === progress.journal ? progress : { ...progress, journal };
  return result;
}
