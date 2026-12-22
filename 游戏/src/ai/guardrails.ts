import { BUILDING_KINDS } from '../port/styles.ts';
import type { BuildingKind } from '../port/layout.ts';
import { GOODS_BY_ID } from '../play/catalog.ts';
import { appendLog, type PlayState } from '../play/playerState.ts';
import { addHintCoin, MATE_IDS, MAX_HINT_COINS, PUZZLE_PORT_IDS } from '../puzzle/journal.ts';
import type { JournalState, MateId, PuzzlePortId } from '../puzzle/journal.ts';
import { issueMicroQuest } from './microQuests.ts';
import { AI_GUARDRAIL_LIMITS as LIMITS } from './types.ts';
import type {
  AiEffect, AiMicroQuest, AiNpcDirective, AiNpcDirectiveKind, AiResponse, AiSpeakerTarget, AiStateSnapshot, ObservationFrame,
} from './types.ts';

export interface ValidateContext {
  /** The full frame supplies the current NPC list. A day alone suffices for persistent effects. */
  readonly observation: Pick<ObservationFrame, 'gameDay'> & Partial<Pick<ObservationFrame, 'hero' | 'summary'>>;
  readonly aiState: AiStateSnapshot;
  readonly recruitedMateIds?: readonly MateId[];
}

export interface SanitizeResult {
  readonly response: AiResponse;
  readonly rejectedReasons: string[];
}

type AiBubble = Extract<AiEffect, { type: 'bubble' }>;
type AiDialogue = Extract<AiEffect, { type: 'dialogue' }>;
type QuestProposal = Omit<AiMicroQuest, 'status' | 'progress'>;
type JsonRecord = Record<string, unknown>;

const DEFAULT_REPLY = '这桩事还得再打听打听。';
const DIRECTIVES: readonly AiNpcDirectiveKind[] = ['look', 'approach', 'follow', 'guide-to-building', 'wave'];
const QUEST_KINDS: readonly AiMicroQuest['kind'][] = ['visit_building', 'talk_npc', 'deliver_good', 'sail_to_port', 'inspect_rumor'];
const PROVIDERS: readonly AiResponse['provider'][] = ['fallback', 'gemini', 'openai', 'ollama'];
const MODES: readonly AiResponse['mode'][] = ['companion', 'npc', 'director'];
const ANACHRONISMS = /(?:作为(?:一名|一个)?\s*(?:AI(?:语言)?模型|人工智能|大语言模型|AI)|人工智能|大语言模型|系统提示词?|互联网|手机|智能电话|核动力|量子芯片|魔法(?:阵)?|超自然力量?|巫术|瞬移|\b(?:AI(?:\s+language\s+model)?|LLM|large\s+language\s+model|system\s+prompt|Wi[- ]?Fi|Internet|smartphone)\b)/giu;

function asRecord(value: unknown): JsonRecord | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as JsonRecord : undefined;
}

function hasValue<T extends string>(choices: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && choices.some((choice) => choice === value);
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Keep display payloads plain text and within their UTF-16 storage limit. */
export function clipAiText(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(ANACHRONISMS, '')
    .replace(/<[^<>]*>|[<>\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu, ' ')
    .replace(/\s+/gu, ' ').trim().slice(0, max).replace(/[\ud800-\udbff]$/u, '').trimEnd();
}

function emotion(value: unknown): AiResponse['emotion'] {
  return value === 'confident' || value === 'shocked' || value === 'sweat' ? value : 'neutral';
}

function quickReplies(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const replies = value.slice(0, LIMITS.maxQuickReplies).map((text) => clipAiText(text, LIMITS.maxBubbleChars)).filter(Boolean);
  return replies.length > 0 ? replies : undefined;
}

function identifier(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

function speakerTarget(value: unknown): AiSpeakerTarget | undefined {
  const target = asRecord(value);
  if (target?.kind === 'director') return { kind: 'director' };
  if (target?.kind === 'mate' && hasValue(MATE_IDS, target.mateId)) return { kind: 'mate', mateId: target.mateId };
  if (target?.kind === 'npc') {
    const npcId = identifier(target.npcId);
    const archetype = identifier(target.archetype);
    const label = clipAiText(target.label, LIMITS.maxBubbleChars);
    if (npcId && archetype) return { kind: 'npc', npcId, archetype, ...(label ? { label } : {}) };
  }
  return undefined;
}

function isPort(value: unknown): value is PuzzlePortId {
  return hasValue(PUZZLE_PORT_IDS, value);
}

function isGood(value: unknown): value is string {
  return typeof value === 'string' && GOODS_BY_ID.has(value);
}

function isBuilding(value: unknown): value is BuildingKind {
  return BUILDING_KINDS.some(({ id }) => id === value);
}

function sanitizeDirective(value: unknown, hero: ValidateContext['observation']['hero']): AiNpcDirective | undefined {
  const directive = asRecord(value);
  if (!directive || !hasValue(DIRECTIVES, directive.kind) || !finite(directive.durationSec)) return undefined;
  const npcId = identifier(directive.npcId);
  if (!npcId || (hero && hero.focusedNpc?.id !== npcId && !hero.nearbyNpcs.some(({ id }) => id === npcId))) return undefined;

  const { kind } = directive;
  const targetBuildingId = identifier(directive.targetBuildingId);
  const targetBuildingKind = directive.targetBuildingKind;
  if (targetBuildingKind !== undefined && !isBuilding(targetBuildingKind)) return undefined;
  if (kind === 'guide-to-building' && !targetBuildingId && targetBuildingKind === undefined) return undefined;
  const speechBubble = clipAiText(directive.speechBubble, LIMITS.maxBubbleChars);

  return {
    npcId, kind, durationSec: clamp(directive.durationSec, 0.1, LIMITS.maxDirectiveDurationSec),
    ...(kind === 'guide-to-building' && targetBuildingId ? { targetBuildingId } : {}),
    ...(kind === 'guide-to-building' && targetBuildingKind !== undefined ? { targetBuildingKind } : {}),
    ...(speechBubble ? { speechBubble } : {}),
  };
}

function normalizeQuest(value: unknown, day: number): QuestProposal | undefined {
  const quest = asRecord(value);
  const id = identifier(quest?.id);
  const issuer = speakerTarget(quest?.issuer);
  if (!quest || !id || !issuer || !hasValue(QUEST_KINDS, quest.kind) || !isPort(quest.targetPortId)
    || !finite(quest.issuedDay) || !finite(quest.expiresDay) || !finite(quest.rewardGold) || !finite(quest.rewardFame)) return undefined;
  const { targetBuildingKind, targetNpcArchetype, targetGoodId, targetQty } = quest;
  if ((targetBuildingKind !== undefined && !isBuilding(targetBuildingKind))
    || (targetNpcArchetype !== undefined && typeof targetNpcArchetype !== 'string')
    || (targetGoodId !== undefined && !isGood(targetGoodId))
    || (targetQty !== undefined && (!Number.isSafeInteger(targetQty) || !finite(targetQty) || targetQty < 1))) return undefined;

  const duration = clamp(Math.floor(quest.expiresDay) - Math.floor(quest.issuedDay) + 1, 1, LIMITS.maxMicroQuestDurationDays);
  return {
    id, kind: quest.kind, issuer, targetPortId: quest.targetPortId,
    titleZh: clipAiText(quest.titleZh, LIMITS.maxBubbleChars) || '港边小委托',
    descriptionZh: clipAiText(quest.descriptionZh, LIMITS.maxReplyChars) || '依所托目标完成本次差事。',
    issuedDay: day, expiresDay: day + (duration - 1),
    rewardGold: clamp(Math.floor(quest.rewardGold), 20, LIMITS.maxMicroQuestGold),
    rewardFame: clamp(Math.floor(quest.rewardFame), 1, LIMITS.maxMicroQuestFame),
    goal: finite(quest.goal) && Number.isSafeInteger(quest.goal) && quest.goal > 0 ? quest.goal : 1,
    ...(targetBuildingKind !== undefined ? { targetBuildingKind } : {}),
    ...(targetNpcArchetype !== undefined ? { targetNpcArchetype } : {}),
    ...(targetGoodId !== undefined ? { targetGoodId } : {}),
    ...(targetQty !== undefined ? { targetQty } : {}),
  };
}

function dailyLoyalty(state: AiStateSnapshot, key: string): number {
  const tally = state.loyaltyDeltaByDay[key];
  const max = LIMITS.maxLoyaltyDeltaPerDay;
  return finite(tally) ? clamp(tally, -max, max) : 0;
}

function allowedLoyalty(delta: number, used: number): number {
  const cap = LIMITS.maxLoyaltyDeltaPerEffect;
  const daily = LIMITS.maxLoyaltyDeltaPerDay;
  return clamp(clamp(Math.trunc(delta), -cap, cap), -daily - used, daily - used);
}

export function validateAndSanitizeAiResponse(raw: AiResponse, ctx: ValidateContext): SanitizeResult {
  const input = asRecord(raw) ?? {};
  const speaker = speakerTarget(input.speaker) ?? { kind: 'director' };
  const day = Math.floor(ctx.observation.gameDay);
  const validDay = Number.isSafeInteger(day) && day >= 0;
  const recruitedIds = ctx.recruitedMateIds ?? ctx.observation.summary?.recruitedMateIds;
  const rejectedReasons: string[] = [];
  const effects: AiEffect[] = [];
  let loyalty = dailyLoyalty(ctx.aiState, String(day));
  let hintDay = ctx.aiState.lastHintCoinDay;
  let questState = ctx.aiState;
  const proposed = Array.isArray(input.effects) ? input.effects : [];
  if (proposed.length > LIMITS.maxEffectsPerResponse) rejectedReasons.push('效果数超过单次上限。');

  for (const value of proposed.slice(0, LIMITS.maxEffectsPerResponse)) {
    const effect = asRecord(value);
    switch (effect?.type) {
      case 'bubble':
      case 'dialogue': {
        const target = speakerTarget(effect.speaker);
        const text = clipAiText(effect.text, effect.type === 'bubble' ? LIMITS.maxBubbleChars : LIMITS.maxReplyChars);
        if (!target || !text) {
          rejectedReasons.push('气泡或对话缺少有效说话者或文本。');
          break;
        }
        const face = emotion(effect.emotion);
        if (effect.type === 'bubble') {
          const durationSec = finite(effect.durationSec) ? clamp(effect.durationSec, 0.1, LIMITS.maxDirectiveDurationSec) : 3;
          effects.push({ type: 'bubble', speaker: target, text, emotion: face, durationSec });
        } else {
          const replies = quickReplies(effect.quickReplies);
          effects.push({ type: 'dialogue', speaker: target, text, emotion: face, ...(replies ? { quickReplies: replies } : {}) });
        }
        break;
      }
      case 'npc_direct': {
        const directive = sanitizeDirective(effect.directive, ctx.observation.hero);
        if (directive) effects.push({ type: 'npc_direct', directive });
        else rejectedReasons.push('NPC 指令的对象、类别或目标无效。');
        break;
      }
      case 'adjust_loyalty': {
        if (!validDay || !hasValue(MATE_IDS, effect.mateId) || (recruitedIds && !recruitedIds.includes(effect.mateId))
          || !finite(effect.delta)) {
          rejectedReasons.push('好感变更缺少有效日期、航海士或数值。');
          break;
        }
        const delta = allowedLoyalty(effect.delta, loyalty);
        if (delta !== effect.delta) rejectedReasons.push('好感变更受单次或当日额度限制。');
        if (delta === 0) {
          if (effect.delta === 0) rejectedReasons.push('忽略零好感变更。');
          break;
        }
        loyalty += delta;
        effects.push({ type: 'adjust_loyalty', mateId: effect.mateId, delta, reasonZh: clipAiText(effect.reasonZh, LIMITS.maxReplyChars) });
        break;
      }
      case 'grant_hint_coin': {
        if (!validDay || !finite(effect.amount) || effect.amount <= 0 || (hintDay !== null && day - hintDay < LIMITS.hintCoinCooldownDays)) {
          rejectedReasons.push('提示币领取尚在冷却或数值无效。');
          break;
        }
        hintDay = day;
        effects.push({ type: 'grant_hint_coin', amount: LIMITS.maxHintCoinsPerEffect, reasonZh: clipAiText(effect.reasonZh, LIMITS.maxReplyChars) });
        break;
      }
      case 'emit_sea_rumor': {
        if (!validDay || !isPort(effect.portId) || !isGood(effect.goodId) || !finite(effect.expectedMultiplier)
          || !finite(effect.durationDays) || (effect.trend !== 'glut' && effect.trend !== 'surge')) {
          rejectedReasons.push('海上传闻的港口、商品、趋势或数值无效。');
          break;
        }
        const rumorZh = clipAiText(effect.rumorZh, LIMITS.maxReplyChars);
        if (!rumorZh) {
          rejectedReasons.push('海上传闻缺少有效文本。');
          break;
        }
        effects.push({
          type: 'emit_sea_rumor', portId: effect.portId, goodId: effect.goodId, trend: effect.trend, rumorZh,
          expectedMultiplier: clamp(effect.expectedMultiplier, LIMITS.minRumorMultiplier, LIMITS.maxRumorMultiplier),
          durationDays: clamp(Math.floor(effect.durationDays), 1, LIMITS.maxRumorDurationDays),
        });
        break;
      }
      case 'issue_micro_quest': {
        const quest = validDay ? normalizeQuest(effect.quest, day) : undefined;
        if (!quest) {
          rejectedReasons.push('微委托缺少有效日期、目标或奖励。');
          break;
        }
        const result = issueMicroQuest(questState, quest);
        if (!result.issued) rejectedReasons.push(result.reason ?? '微委托无法签发。');
        else {
          questState = result.aiState;
          effects.push({ type: 'issue_micro_quest', quest });
        }
        break;
      }
      default:
        rejectedReasons.push('未知的声明式效果。');
    }
  }

  const bubbleText = clipAiText(input.bubbleText, LIMITS.maxBubbleChars);
  const replies = quickReplies(input.quickReplies);
  const replyText = clipAiText(input.replyText, LIMITS.maxReplyChars) || DEFAULT_REPLY;
  const mode = hasValue(MODES, input.mode) ? input.mode : speaker.kind === 'mate' ? 'companion' : speaker.kind;
  const response: AiResponse = {
    provider: hasValue(PROVIDERS, input.provider) ? input.provider : 'fallback',
    mode, speaker, emotion: emotion(input.emotion), replyText, effects, usedVision: input.usedVision === true,
    ...(typeof input.model === 'string' ? { model: input.model } : {}),
    ...(finite(input.latencyMs) && input.latencyMs >= 0 ? { latencyMs: input.latencyMs } : {}),
    ...(typeof input.degradedReason === 'string' ? { degradedReason: input.degradedReason } : {}),
    ...(bubbleText ? { bubbleText } : {}),
    ...(replies ? { quickReplies: replies } : {}),
  };
  return { response, rejectedReasons };
}

export function applyAiEffectsToState(input: {
  play: PlayState; journal: JournalState; aiState: AiStateSnapshot; response: AiResponse; currentDay: number;
  observation?: ObservationFrame;
}): {
  play: PlayState; journal: JournalState; aiState: AiStateSnapshot; directives: AiNpcDirective[];
  bubbles: AiBubble[]; dialogues: AiDialogue[]; appliedEffects: AiEffect[]; rejectedReasons: string[];
} {
  const day = Math.floor(input.currentDay);
  const key = String(day);
  const { response, rejectedReasons } = validateAndSanitizeAiResponse(input.response, {
    observation: { ...input.observation, gameDay: day },
    aiState: input.aiState,
    recruitedMateIds: MATE_IDS.filter((id) => Object.hasOwn(input.play.officers, id)),
  });
  let { play, journal, aiState } = input;
  const directives: AiNpcDirective[] = [];
  const bubbles: AiBubble[] = [];
  const dialogues: AiDialogue[] = [];
  const appliedEffects: AiEffect[] = [];

  for (const effect of response.effects) {
    switch (effect.type) {
      case 'bubble':
        bubbles.push(effect);
        break;
      case 'dialogue':
        dialogues.push(effect);
        break;
      case 'npc_direct':
        directives.push(effect.directive);
        break;
      case 'adjust_loyalty': {
        const officer = play.officers[effect.mateId];
        if (!officer || !finite(officer.loyalty)) {
          rejectedReasons.push('缺少有效航海士好感记录。');
          continue;
        }
        const used = dailyLoyalty(aiState, key);
        const delta = allowedLoyalty(effect.delta, used);
        const loyalty = clamp(officer.loyalty + delta, 0, 100);
        const actual = loyalty - officer.loyalty;
        if (actual === 0) {
          rejectedReasons.push('船员好感已在边界或日额度已用尽。');
          continue;
        }
        if (play === input.play) play = structuredClone(input.play);
        play.officers[effect.mateId].loyalty = loyalty;
        aiState = { ...aiState, loyaltyDeltaByDay: { ...aiState.loyaltyDeltaByDay, [key]: used + actual } };
        appliedEffects.push({ ...effect, delta: actual });
        continue;
      }
      case 'grant_hint_coin':
        if (journal.hintCoins >= MAX_HINT_COINS) {
          rejectedReasons.push('手账提示币已达上限。');
          continue;
        }
        journal = addHintCoin(journal, effect.amount);
        aiState = { ...aiState, lastHintCoinDay: day };
        break;
      case 'emit_sea_rumor': {
        const id = `ai-director:${effect.portId}:${effect.goodId}`;
        const expiresDay = day + (effect.durationDays - 1);
        if (!Number.isSafeInteger(expiresDay)) {
          rejectedReasons.push('传闻期限超出可表示的游戏日。');
          continue;
        }
        const rumors = Array.isArray(play.seaTradeRumors) ? play.seaTradeRumors : [];
        const existing = rumors.find((rumor) => rumor?.id === id);
        if (existing?.expiresDay === expiresDay && existing.trend === effect.trend
          && existing.expectedMultiplier === effect.expectedMultiplier && existing.rumorZh === effect.rumorZh) {
          rejectedReasons.push('相同传闻已记入航海日志。');
          continue;
        }
        if (play === input.play) play = structuredClone(input.play);
        play.seaTradeRumors = [
          ...(Array.isArray(play.seaTradeRumors) ? play.seaTradeRumors : [])
            .filter((rumor) => rumor && rumor.id !== id && rumor.expiresDay >= day),
          {
            id, fleetId: 'ai-director', portId: effect.portId, goodId: effect.goodId, trend: effect.trend,
            expectedMultiplier: effect.expectedMultiplier, expiresDay, rumorZh: effect.rumorZh,
          },
        ];
        appendLog(play, day, `海上传闻：${effect.rumorZh}`);
        break;
      }
      case 'issue_micro_quest': {
        const issued = issueMicroQuest(aiState, effect.quest);
        if (!issued.issued) {
          rejectedReasons.push(issued.reason ?? '微委托无法签发。');
          continue;
        }
        aiState = issued.aiState;
        break;
      }
    }
    appliedEffects.push(effect);
  }
  return { play, journal, aiState, directives, bubbles, dialogues, appliedEffects, rejectedReasons };
}
