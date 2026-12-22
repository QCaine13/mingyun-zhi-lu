// 结构化多模态 Prompt 构建、D7 出戏词消毒与确定性表情推导。
// Pure functions (Node & Browser): no DOM, no three.js, no Node built-ins, fully deterministic.
// The screenshot itself is never inlined into the text; the provider client attaches it separately.
import type { AgentAction } from '../npc/sim.ts';
import { PORT_ZH, TRADE_GOODS } from '../play/catalog.ts';
import { BUILDING_KINDS, FACINGS, NPC_ARCHETYPES, PERIODS } from '../port/styles.ts';
import type { Emotion } from '../puzzle/debate.ts';
import { MATE_IDS, PUZZLE_PORT_IDS } from '../puzzle/journal.ts';
import { CORE_OFFICERS } from '../play/officers.ts';
import { getPersonaForSpeaker, type AiPersonaProfile } from './personas.ts';
import {
  AI_GUARDRAIL_LIMITS,
  type AiMode,
  type AiRequestPayload,
  type AiSpeakerTarget,
  type ObservationFrame,
  type ObservedNpcInfo,
} from './types.ts';

export interface BuiltPrompt {
  readonly systemPrompt: string;
  readonly userPrompt: string;
  readonly useVision: boolean;
}

const D22_EMOTIONS: readonly Emotion[] = ['neutral', 'confident', 'shocked', 'sweat'];

const PERIOD_ZH: Readonly<Record<string, string>> = Object.fromEntries(PERIODS.map((p) => [p.id, p.label]));
const BUILDING_ZH: Readonly<Record<string, string>> = Object.fromEntries(BUILDING_KINDS.map((b) => [b.id, b.label]));
const ARCHETYPE_ZH: Readonly<Record<string, string>> = Object.fromEntries(NPC_ARCHETYPES.map((a) => [a.id, a.label]));
const ACTION_ZH: Readonly<Record<AgentAction, string>> = {
  stand: '站着',
  walk: '走动',
  lift: '抬货',
  putdown: '放下货物',
  work: '干活',
  talk: '交谈',
  sit: '坐着',
};
const HAZARD_ZH: Readonly<Record<string, string>> = {
  clear: '晴好',
  squall: '飑风',
  'storm-front': '风暴锋面',
  'fog-bank': '浓雾',
  doldrums: '无风带',
};
/** screen-relative (the port camera can rotate), so this is not a compass bearing */
const FACING_ZH: Readonly<Record<string, string>> = Object.fromEntries(FACINGS.map((f) => [f.id, f.label]));
const SCENE_ZH: Readonly<Record<ObservationFrame['scene'], string>> = { port: '港内', sea: '海上', combat: '交战中' };
const MODE_ZH: Readonly<Record<AiMode, string>> = {
  companion: '随行航海士与船长（玩家）之间的对话或点评',
  npc: '港口居民对路过的船长（玩家）的搭话或回应',
  director: '编年史官在旁白中记下一条传闻或一桩小委托',
};

/** The 10 ports and 17 goods the model may name, as `id（中文名）`. */
export const PORT_WHITELIST: readonly string[] = PUZZLE_PORT_IDS.map((id) => `${id}（${PORT_ZH[id] ?? id}）`);
export const GOOD_WHITELIST: readonly string[] = TRADE_GOODS.map((g) => `${g.id}（${g.zh}）`);

const portName = (id: string | null | undefined): string => (id ? `${PORT_ZH[id] ?? id}（${id}）` : '无');
const clip = (s: string, max: number): string => (s.length > max ? `${s.slice(0, max)}…` : s);
const round1 = (n: number): string => (Math.round(n * 10) / 10).toString();

function personaBlock(p: AiPersonaProfile): string {
  return [
    `【你的身份】${p.displayNameZh}（${p.roleZh}）${p.originPortId ? `，出身${portName(p.originPortId)}` : ''}`,
    `语气：${p.voiceStyleZh}`,
    `说话习惯：${p.speechHabits.join('；')}`,
    `你最留意船长的：${p.observationFocus.join('；')}`,
    `你常用的表情：${p.preferredEmotions.join(' / ')}`,
    `绝不谈论：${p.forbiddenTopics.join('；')}`,
  ].join('\n');
}

/** Field-exact shapes of AiEffect (src/ai/types.ts) so the model never has to guess names. */
export const EFFECT_SHAPES: readonly string[] = [
  '说话者 speaker：{"kind":"mate","mateId":航海士id} | {"kind":"npc","npcId":string,"archetype":string,"label"?:string} | {"kind":"director"}',
  '{"type":"bubble","speaker":speaker,"text":string,"emotion":表情,"durationSec":number}',
  '{"type":"dialogue","speaker":speaker,"text":string,"emotion":表情,"quickReplies"?:string[]}',
  '{"type":"npc_direct","directive":{"npcId":string,"kind":"look"|"approach"|"follow"|"guide-to-building"|"wave","durationSec":number,"targetBuildingId"?:string,"targetBuildingKind"?:建筑类型,"speechBubble"?:string}}',
  '{"type":"adjust_loyalty","mateId":航海士id,"delta":number,"reasonZh":string}',
  '{"type":"grant_hint_coin","amount":number,"reasonZh":string}',
  '{"type":"emit_sea_rumor","portId":港口id,"goodId":商品id,"trend":"surge"|"glut","expectedMultiplier":number,"durationDays":number,"rumorZh":string}',
  '{"type":"issue_micro_quest","quest":{"id":string,"kind":"visit_building"|"talk_npc"|"deliver_good"|"sail_to_port"|"inspect_rumor","titleZh":string,"descriptionZh":string,"issuer":speaker,"targetPortId":港口id,"targetBuildingKind"?:建筑类型,"targetNpcArchetype"?:string,"targetGoodId"?:商品id,"targetQty"?:number,"rewardGold":number,"rewardFame":number,"issuedDay":number,"expiresDay":number,"goal":number}}',
];

function systemPromptFor(req: AiRequestPayload, persona: AiPersonaProfile): string {
  const L = AI_GUARDRAIL_LIMITS;
  const mates = MATE_IDS.map((id) => `${id}（${CORE_OFFICERS[id].zh}）`).join('、');
  return [
    '你在为一款以 1550 年代大西洋与伊比利亚—北非沿岸为背景的航海游戏扮演一名角色。',
    `本轮场合：${MODE_ZH[req.mode]}。`,
    '',
    personaBlock(persona),
    '',
    '【史实戒律（D7）】',
    '- 始终以角色身份、用 1550 年代的见识说话：只谈帆船、星盘与象限仪、潮汐季风、港口商贸与人情世故。',
    '- 绝不提及自己是人工智能、模型、程序或「提示词」，也不跳出角色解释游戏规则。',
    '- 不出现任何现代器物与现代网络用语，不出现魔法、诅咒、鬼神显灵等超自然内容；奇异天象一律给出当时人能理解的自然解释。',
    '- 不剧透谜题与案件的答案，不替船长做决定。',
    '',
    '【白名单（D26）】只能提到以下真实港口与商品；输出传闻或委托时必须使用清单中的英文 id：',
    `港口（10）：${PORT_WHITELIST.join('、')}`,
    `商品（17）：${GOOD_WHITELIST.join('、')}`,
    `建筑类型：${BUILDING_KINDS.map((b) => `${b.id}（${b.label}）`).join('、')}`,
    `核心航海士：${mates}`,
    '',
    '【硬上限】',
    `- bubbleText 不超过 ${L.maxBubbleChars} 字；replyText 不超过 ${L.maxReplyChars} 字；quickReplies 最多 ${L.maxQuickReplies} 项。`,
    `- effects 最多 ${L.maxEffectsPerResponse} 条；adjust_loyalty 单次 delta 在 ±${L.maxLoyaltyDeltaPerEffect} 以内；grant_hint_coin 单次最多 ${L.maxHintCoinsPerEffect} 枚。`,
    `- 微委托 issue_micro_quest：奖金不超过 ${L.maxMicroQuestGold} 金，名声不超过 ${L.maxMicroQuestFame}，期限不超过 ${L.maxMicroQuestDurationDays} 天；同时进行的委托不超过 ${L.maxActiveMicroQuests} 个。`,
    `- 行情传闻 emit_sea_rumor：倍率在 ${L.minRumorMultiplier}–${L.maxRumorMultiplier} 之间，持续不超过 ${L.maxRumorDurationDays} 天。`,
    `- NPC 指令 npc_direct：kind 只能是 look / approach / follow / guide-to-building / wave，持续不超过 ${L.maxDirectiveDurationSec} 秒。`,
    '- 大多数时候 effects 应为空数组；只有真正合适时才给出一条效果。',
    '',
    '【输出格式】只输出一个合法 JSON 对象，不要任何解释、注释或 Markdown 代码块：',
    '{',
    `  "emotion": ${D22_EMOTIONS.map((e) => `"${e}"`).join(' | ')},`,
    `  "bubbleText": string（可省略，≤ ${L.maxBubbleChars} 字，头顶气泡短句）,`,
    `  "replyText": string（≤ ${L.maxReplyChars} 字，完整回话）,`,
    `  "quickReplies": string[]（可省略，≤ ${L.maxQuickReplies} 项，供船长点选的简短回答）,`,
    '  "effects": AiEffect[]（每条必须是下列形状之一，字段名一字不差）',
    '}',
    ...EFFECT_SHAPES.map((s) => `- ${s}`),
  ].join('\n');
}

function npcLine(n: ObservedNpcInfo): string {
  const who = n.label ?? ARCHETYPE_ZH[n.archetype] ?? n.archetype;
  const extra = [
    ACTION_ZH[n.action] ?? n.action,
    n.reaction === 'look' ? '正看着船长' : n.reaction === 'follow' ? '跟着船长' : n.reaction === 'scatter' ? '被惊走' : '',
    n.carrying ? `扛着${n.carrying}` : '',
  ].filter((s) => s.length > 0);
  return `${who}（${n.id}）距 ${round1(n.distance)} 格，${extra.join('，')}`;
}

/** Compact Chinese situation report of one observation frame. */
export function describeObservation(obs: ObservationFrame): string {
  const h = obs.hero;
  const s = obs.summary;
  const lines: string[] = [];
  lines.push(`【现场】第 ${obs.gameDay} 天，${PERIOD_ZH[obs.period] ?? obs.period}，${SCENE_ZH[obs.scene]}，港口：${portName(obs.portId)}；触发：${obs.eventKind}`);
  lines.push(
    `【船长】位置 (${round1(h.x)}, ${round1(h.z)})${h.facing ? `，朝画面${FACING_ZH[h.facing] ?? h.facing}方` : ''}，${h.moving ? '正在走动' : `已停驻 ${Math.round(h.idleSec)} 秒`}`,
  );
  if (h.nearbyBuilding) {
    const b = h.nearbyBuilding;
    lines.push(`【附近建筑】${b.label ?? BUILDING_ZH[b.kind] ?? b.kind}（${b.kind}）距 ${round1(b.distance)} 格`);
  }
  if (h.focusedNpc) lines.push(`【交谈对象】${npcLine(h.focusedNpc)}`);
  const others = h.nearbyNpcs.filter((n) => n.id !== h.focusedNpc?.id).slice(0, 5);
  if (others.length > 0) lines.push(`【周围的人】${others.map(npcLine).join('；')}`);
  if (obs.sea) {
    const sea = obs.sea;
    lines.push(
      `【海况】${HAZARD_ZH[sea.hazard] ?? sea.hazard}，风速 ${round1(sea.windKnots)} 节，航速 ${round1(sea.speedKnots)} 节，航向 ${Math.round(sea.headingDeg)}°` +
        (sea.nearestPortId ? `，最近港 ${portName(sea.nearestPortId)}${sea.nearestPortNm !== undefined ? ` 约 ${Math.round(sea.nearestPortNm)} 海里` : ''}` : ''),
    );
  }
  lines.push(
    `【船队】船壳 ${Math.round(s.hullRatio * 100)}%，粮 ${round1(s.foodDays)} 天，水 ${round1(s.waterDays)} 天，船员 ${s.crewCount} 人，金币 ${s.gold}，名声 冒险 ${s.fameAdventure} / 贸易 ${s.fameTrade}，进行中委托 ${s.activeMicroQuestCount} 个`,
  );
  lines.push(`【随行】当前副官 ${CORE_OFFICERS[s.activeMateId].zh}；已招募 ${s.recruitedMateIds.map((id) => CORE_OFFICERS[id].zh).join('、') || '无'}`);
  if (s.lastTradeText) lines.push(`【最近交易】${clip(s.lastTradeText, 80)}`);
  if (s.lastCombatText) lines.push(`【最近战斗】${clip(s.lastCombatText, 80)}`);
  const log = (obs.recentEventLog ?? []).slice(-5);
  if (log.length > 0) lines.push(`【近事】${log.map((e) => clip(e, 60)).join('；')}`);
  return lines.join('\n');
}

export const VISION_GUIDE =
  '【随附画面】本轮附有一张游戏画面截图。请先看图：辨认光影与时段、建筑与码头环境、船长与周围人物的位置和动作；再与上面的结构化记录交叉印证。二者不一致时以结构化记录为准，只描述画面中确实可见的东西。';

export function buildAiPrompt(req: AiRequestPayload): BuiltPrompt {
  const persona = getPersonaForSpeaker(req.speaker);
  const useVision = typeof req.observation.screenshotDataUrl === 'string' && req.observation.screenshotDataUrl.length > 0;
  const parts: string[] = [describeObservation(req.observation)];
  if (useVision) parts.push(VISION_GUIDE);
  const memory = req.memory.slice(-AI_GUARDRAIL_LIMITS.maxMemoryEntries);
  if (memory.length > 0) {
    const who = { player: '船长', ai: persona.displayNameZh, observation: '记录' } as const;
    parts.push(`【此前】\n${memory.map((m) => `- 第 ${m.gameDay} 天 ${who[m.role]}：${clip(m.text, 120)}`).join('\n')}`);
  }
  if (req.playerMessage && req.playerMessage.trim().length > 0) {
    parts.push(`【船长对你说】${clip(req.playerMessage.trim(), AI_GUARDRAIL_LIMITS.maxReplyChars)}`);
  } else {
    parts.push('【本轮】船长没有开口。若此刻值得一说，用一句贴合身份的话回应眼前情形；不值得就让 replyText 简短自然。');
  }
  parts.push('请只输出一个 JSON 对象。');
  return { systemPrompt: systemPromptFor(req, persona), userPrompt: parts.join('\n\n'), useVision };
}

// ---------------------------------------------------------------------------
// Sanitizer
// ---------------------------------------------------------------------------

type SanitizeRule = {
  readonly label: string;
  readonly pattern: RegExp;
  /** keep this occurrence (period-safe word that merely contains the term); avoids regex lookbehind for older Safari */
  readonly keep?: (source: string, index: number) => boolean;
};

/** Characters that end an X手 noun (水手、舵手、炮手…), so 「水手机灵」 is not a phone. */
const HAND_NOUN_PREFIX = '水舵炮老人帮新高助好能副对歌选旗国射猎鼓号枪弓骑';

/**
 * Fourth-wall breaks first (whole phrases like 「作为一个 AI 语言模型，」), then single anachronistic or
 * supernatural terms. Terms are chosen so ordinary 1550s sentences pass untouched (星光、复核、一轮船队…).
 * Each rule records its label once when it actually strips something.
 */
export const SANITIZE_RULES: readonly SanitizeRule[] = [
  { label: '作为AI', pattern: /作为(?:一[个名位])?\s*(?:AI|ＡＩ|人工智能|大型?语言模型|语言模型)\s*(?:语言)?\s*(?:模型|助手|程序)?\s*[，,、]?\s*/gi },
  { label: '我是AI', pattern: /我(?:只)?是(?:一[个名位])?\s*(?:AI|ＡＩ|人工智能|大型?语言模型|语言模型)\s*(?:语言)?\s*(?:模型|助手|程序)?\s*[，,、。]?\s*/gi },
  { label: 'As an AI', pattern: /\bas an? (?:AI|artificial intelligence)(?: language model| assistant)?\s*,?\s*/gi },
  { label: 'Large Language Model', pattern: /\blarge language models?\b|\bLLMs?\b/gi },
  { label: '大语言模型', pattern: /大(?:型)?语言模型/g },
  { label: '语言模型', pattern: /语言模型|language models?/gi },
  { label: '人工智能', pattern: /人工智能|\bA\.?I\.?\b|ＡＩ/g },
  { label: 'ChatGPT', pattern: /\bChatGPT\b|\bGPT-?\d*\b/gi },
  { label: '系统提示词', pattern: /系统提示词?|system prompt|\bprompt\b/gi },
  { label: '互联网', pattern: /互联网|因特网|\binternet\b/gi },
  { label: '手机', pattern: /智能手机|手机|\bsmartphones?\b/gi, keep: (src, i) => src[i] === '手' && i > 0 && HAND_NOUN_PREFIX.includes(src[i - 1]!) },
  { label: 'Wi-Fi', pattern: /\bwi-?fi\b|无线网络?/gi },
  { label: '电脑', pattern: /电脑|\bcomputers?\b/gi },
  { label: '核动力', pattern: /核动力|核反应堆|原子能|核电站/g },
  { label: '魔法阵', pattern: /魔法阵/g },
  { label: '魔法', pattern: /魔法|法术|咒语|巫术/g },
  { label: '外星', pattern: /外星(?:人|生物|飞船)|飞碟/g },
  { label: '飞机', pattern: /飞机|汽车|火车/g },
];

export function sanitizePersonaOutput(text: string): { text: string; strippedAnachronisms: readonly string[] } {
  const hits: string[] = [];
  let out = text;
  for (const rule of SANITIZE_RULES) {
    let fired = false;
    rule.pattern.lastIndex = 0;
    out = out.replace(rule.pattern, (match: string, ...rest: unknown[]) => {
      // replacer args end with (offset, whole string) — no named groups are used
      const index = rest[rest.length - 2] as number;
      const source = rest[rest.length - 1] as string;
      if (rule.keep?.(source, index)) return match;
      fired = true;
      return '';
    });
    if (fired) hits.push(rule.label);
  }
  if (hits.length > 0) {
    out = out
      .replace(/\s{2,}/g, ' ')
      .replace(/([，,、；;])\s*(?=[，,、；;。！？.!?])/g, '')
      .replace(/^[\s，,、；;。.]+/, '')
      .trim();
    if (out.length === 0) out = '……';
  }
  return { text: out, strippedAnachronisms: hits };
}

// ---------------------------------------------------------------------------
// Deterministic emotion
// ---------------------------------------------------------------------------

/** hull below this ratio is a crisis */
export const LOW_HULL_RATIO = 0.4;
/** food or water at or below this many days is a crisis */
export const LOW_SUPPLY_DAYS = 2;

/**
 * D22 emotion from the situation alone (fallback when a response carries none). Order matters:
 * sudden danger → shocked; ongoing danger or shortage → sweat; success → confident; else neutral.
 * A speaker whose persona never shows the result (the restrained director) stays neutral.
 */
export function inferEmotionFromObservation(obs: ObservationFrame, speaker: AiSpeakerTarget): Emotion {
  const s = obs.summary;
  const stormy = obs.sea !== undefined && (obs.sea.hazard === 'storm-front' || obs.sea.hazard === 'squall');
  const crisis = s.hullRatio < LOW_HULL_RATIO || s.foodDays <= LOW_SUPPLY_DAYS || s.waterDays <= LOW_SUPPLY_DAYS;
  let emotion: Emotion;
  if (obs.eventKind === 'sea_hazard' && stormy) emotion = 'shocked';
  else if (obs.eventKind === 'combat_result') emotion = s.hullRatio < LOW_HULL_RATIO ? 'shocked' : 'confident';
  else if (crisis || stormy) emotion = 'sweat';
  else if (obs.eventKind === 'trade_complete' || obs.eventKind === 'puzzle_progress') emotion = 'confident';
  else emotion = 'neutral';
  const persona = getPersonaForSpeaker(speaker);
  if (speaker.kind === 'director' && !persona.preferredEmotions.includes(emotion)) return 'neutral';
  return emotion;
}
