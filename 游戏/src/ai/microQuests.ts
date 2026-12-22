import { BUILDING_KINDS, npcArchetypeInfo } from '../port/styles.ts';
import { GOODS_BY_ID } from '../play/catalog.ts';
import { syncFlagship } from '../play/fleet.ts';
import { appendLog, type PlayState } from '../play/playerState.ts';
import { MATE_IDS, PUZZLE_PORT_IDS } from '../puzzle/journal.ts';
import { AI_GUARDRAIL_LIMITS } from './types.ts';
import type { AiMicroQuest, AiSpeakerTarget, AiStateSnapshot, ObservationFrame } from './types.ts';

type QuestProposal = Omit<AiMicroQuest, 'status' | 'progress'>;

const BUILDING_DISTANCE = 4.5;
const RUMOR_RANGE_NM = 28;
const QUEST_KINDS = ['visit_building', 'talk_npc', 'deliver_good', 'sail_to_port', 'inspect_rumor'] as const;

function isValidIssuer(issuer: AiSpeakerTarget): boolean {
  if (issuer?.kind === 'director') return true;
  if (issuer?.kind === 'mate') return MATE_IDS.includes(issuer.mateId);
  return issuer?.kind === 'npc' && typeof issuer.npcId === 'string' && issuer.npcId.trim() !== ''
    && typeof issuer.archetype === 'string' && issuer.archetype.trim() !== '';
}

function integerBetween(value: number, min: number, max: number): boolean {
  return Number.isSafeInteger(value) && value >= min && value <= max;
}

function hasValidTarget(quest: QuestProposal): boolean {
  if (!PUZZLE_PORT_IDS.includes(quest.targetPortId)) return false;
  if (quest.targetGoodId !== undefined && !GOODS_BY_ID.has(quest.targetGoodId)) return false;
  if (quest.targetQty !== undefined && !integerBetween(quest.targetQty, 1, Number.MAX_SAFE_INTEGER)) return false;
  if (quest.targetBuildingKind !== undefined && !BUILDING_KINDS.some(({ id }) => id === quest.targetBuildingKind)) return false;
  if (quest.targetNpcArchetype !== undefined && npcArchetypeInfo(quest.targetNpcArchetype)?.kind !== 'person') return false;
  switch (quest.kind) {
    case 'visit_building': return quest.targetBuildingKind !== undefined;
    case 'talk_npc': return quest.targetNpcArchetype !== undefined;
    case 'deliver_good': return quest.targetGoodId !== undefined;
    default: return true;
  }
}

export function getActiveMicroQuests(aiState: AiStateSnapshot): readonly AiMicroQuest[] {
  return aiState.microQuests.filter(({ status }) => status === 'active');
}

export function issueMicroQuest(
  aiState: AiStateSnapshot, quest: QuestProposal,
): { aiState: AiStateSnapshot; issued: AiMicroQuest | null; reason?: string } {
  const id = typeof quest?.id === 'string' ? quest.id.trim() : '';
  if (!id || aiState.microQuests.some((entry) => entry.id === id)) {
    return { aiState, issued: null, reason: '微委托编号无效或已存在。' };
  }
  if (!QUEST_KINDS.includes(quest.kind) || !isValidIssuer(quest.issuer) || !hasValidTarget(quest)
    || typeof quest.titleZh !== 'string' || !quest.titleZh.trim() || typeof quest.descriptionZh !== 'string'
    || !quest.descriptionZh.trim() || !integerBetween(quest.goal, 1, Number.MAX_SAFE_INTEGER)) {
    return { aiState, issued: null, reason: '微委托的目标或签发信息无效。' };
  }

  const limits = AI_GUARDRAIL_LIMITS;
  if (!integerBetween(quest.rewardGold, 20, limits.maxMicroQuestGold) || !integerBetween(quest.rewardFame, 1, limits.maxMicroQuestFame)
    || !integerBetween(quest.issuedDay, 0, Number.MAX_SAFE_INTEGER) || !integerBetween(quest.expiresDay, quest.issuedDay, Number.MAX_SAFE_INTEGER)
    || quest.expiresDay - quest.issuedDay >= limits.maxMicroQuestDurationDays) {
    return { aiState, issued: null, reason: '微委托的奖励或期限超出允许范围。' };
  }
  const active = getActiveMicroQuests(aiState).filter(({ expiresDay }) => expiresDay >= quest.issuedDay);
  if (active.length >= limits.maxActiveMicroQuests) return { aiState, issued: null, reason: '当前已有两项活跃微委托。' };

  const issued: AiMicroQuest = {
    ...quest, id, issuer: { ...quest.issuer }, status: 'active', progress: 0,
    goal: quest.kind === 'deliver_good' ? quest.targetQty ?? 1 : quest.goal,
  };
  return {
    aiState: {
      ...aiState,
      microQuests: [...aiState.microQuests.map((entry) =>
        entry.status === 'active' && entry.expiresDay < quest.issuedDay ? { ...entry, status: 'expired' as const } : entry), issued],
    },
    issued,
  };
}

function isAtTarget(quest: AiMicroQuest, observation: ObservationFrame): boolean {
  return observation.scene === 'port' && observation.portId === quest.targetPortId;
}

function reachedGoal(quest: AiMicroQuest, play: PlayState, observation: ObservationFrame): number {
  const atTarget = isAtTarget(quest, observation);
  const { hero, sea } = observation;
  switch (quest.kind) {
    case 'sail_to_port':
      return atTarget ? quest.goal : 0;
    case 'visit_building': {
      const building = hero.nearbyBuilding;
      return atTarget && building && building.kind === quest.targetBuildingKind
        && building.distance >= 0 && building.distance <= BUILDING_DISTANCE ? quest.goal : 0;
    }
    case 'talk_npc': {
      if (!atTarget) return 0;
      if (hero.focusedNpc) return hero.focusedNpc.archetype === quest.targetNpcArchetype ? quest.goal : 0;
      if (observation.eventKind !== 'player_chat') return 0;
      const talking = hero.nearbyNpcs.filter(({ action, distance }) => action === 'talk' && distance >= 0 && distance <= BUILDING_DISTANCE);
      return talking.length === 1 && talking[0].archetype === quest.targetNpcArchetype ? quest.goal : 0;
    }
    case 'deliver_good': {
      if (!atTarget || !quest.targetGoodId) return 0;
      const quantity = play.ship.cargo[quest.targetGoodId] ?? 0;
      return Number.isFinite(quantity) ? Math.max(0, Math.min(quest.goal, Math.floor(quantity))) : 0;
    }
    case 'inspect_rumor': {
      const nm = sea?.nearestPortNm;
      const nearTarget = observation.scene === 'sea' && sea?.nearestPortId === quest.targetPortId
        && nm !== undefined && nm >= 0 && nm <= RUMOR_RANGE_NM;
      return atTarget || nearTarget ? quest.goal : 0;
    }
  }
}

function rewardQuest(play: PlayState, quest: AiMicroQuest, day: number): void {
  if (quest.kind === 'deliver_good' && quest.targetGoodId) {
    const remainder = play.ship.cargo[quest.targetGoodId] - (quest.targetQty ?? 1);
    if (remainder > 0) play.ship.cargo[quest.targetGoodId] = remainder;
    else delete play.ship.cargo[quest.targetGoodId];
    syncFlagship(play);
  }
  play.gold += quest.rewardGold;
  play.fame[quest.kind === 'deliver_good' ? 'trade' : 'adventure'] += quest.rewardFame;
  appendLog(play, day, `完成委托「${quest.titleZh}」，获 ${quest.rewardGold} 金及 ${quest.rewardFame} 名声。`);
}

export function advanceMicroQuests(input: {
  aiState: AiStateSnapshot; play: PlayState; observation: ObservationFrame;
}): { aiState: AiStateSnapshot; play: PlayState; completed: readonly AiMicroQuest[]; expired: readonly AiMicroQuest[] } {
  const { aiState, observation } = input;
  const day = Math.floor(observation.gameDay);
  const completed: AiMicroQuest[] = [];
  const expired: AiMicroQuest[] = [];
  let play = input.play;
  let changed = false;
  if (!integerBetween(day, 0, Number.MAX_SAFE_INTEGER)) return { aiState, play, completed, expired };

  const microQuests = aiState.microQuests.map((quest): AiMicroQuest => {
    if (quest.status !== 'active' || day < quest.issuedDay) return quest;
    if (day > quest.expiresDay) {
      const result = { ...quest, status: 'expired' as const };
      expired.push(result);
      changed = true;
      return result;
    }
    const progress = reachedGoal(quest, play, observation);
    if (progress >= quest.goal) {
      if (play === input.play) play = structuredClone(input.play);
      const result = { ...quest, status: 'completed' as const, progress: quest.goal };
      rewardQuest(play, result, day);
      completed.push(result);
      changed = true;
      return result;
    }
    // A partial delivery is a view of what is still in the hold, not a claim on those units.
    if (quest.kind === 'deliver_good' && progress !== quest.progress) {
      changed = true;
      return { ...quest, progress };
    }
    return quest;
  });
  return { aiState: changed ? { ...aiState, microQuests } : aiState, play, completed, expired };
}
