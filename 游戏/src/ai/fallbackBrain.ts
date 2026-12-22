import type { BuildingKind } from '../port/layout.ts';
import { GOODS_BY_ID, PORT_MARKETS, PORT_ZH } from '../play/catalog.ts';
import { CORE_OFFICERS } from '../play/officers.ts';
import {
  banterHash, getMateMilestoneDialogue, MATE_ARCS, pickPortTavernLine, pickSeaWatchBanter, PORT_TAVERN_LORE, SEA_WATCH_BANTER,
} from '../puzzle/banter.ts';
import type { LoreTag } from '../puzzle/banter.ts';
import type { MateId, PuzzlePortId } from '../puzzle/journal.ts';
import { clipAiText } from './guardrails.ts';
import { speakerKey } from './telemetry.ts';
import { AI_GUARDRAIL_LIMITS as LIMITS } from './types.ts';
import type { AiEffect, AiMicroQuest, AiRequestPayload, AiResponse, AiSpeakerTarget, ObservationFrame } from './types.ts';

interface Line {
  text: string;
  face?: AiResponse['emotion'];
  replies?: readonly string[];
  effects?: readonly AiEffect[];
}

const BUILDING_WORDS: readonly { match: RegExp; kind: BuildingKind; label: string }[] = [
  { match: /酒馆|客栈里的酒肆/u, kind: 'tavern', label: '酒馆' },
  { match: /交易所|集市|市场/u, kind: 'market', label: '交易所' },
  { match: /总督府|官邸|公馆/u, kind: 'palace', label: '官邸' },
  { match: /教堂|礼拜堂|清真寺/u, kind: 'temple', label: '礼拜处' },
  { match: /造船厂|船厂|修船/u, kind: 'shipyard', label: '船厂' },
  { match: /港务所|港署/u, kind: 'harbor', label: '港务所' },
  { match: /旅馆|客栈/u, kind: 'inn', label: '旅馆' },
  { match: /钱庄|银行/u, kind: 'bank', label: '钱庄' },
  { match: /公会|行会/u, kind: 'guild', label: '公会' },
];

const NPC_LINES: Readonly<Record<string, string>> = {
  sailor: '出海前先摸摸帆索。松一根，出港就得忙一场。',
  stevedore: '借过一步。这袋粮上船先放低处，压稳了再装下一件。',
  docker: '木桶得拿楔子垫好。甲板一斜，谁都追不上滚桶。',
  merchant: '讲价前先问一袋用哪杆秤。两地账面写得一样，分量可未必相同。',
  vendor: '挑一挑吧，今晨挑来的货，正好赶上第一拨船客。',
  fisherman: '收网得趁潮。海面看着平，近岸里头的流已经转了。',
  guard: '若有货单要验，先放在桌上。截了潮头，谁也赶不上船。',
  watchman: '过了晚钟，码头的灯一盏盏亮起来。脚下留神，别踩空了。',
  monk: '旅人若要歇脚，先在檐下坐一会儿。过路的脚也该喘口气。',
  friar: '想打听船期可以问码头。若是等亲人回来，我陪你坐坐。',
  artisan: '木料得晾过才肯听刨子的话。顺着纹理，做什么都省力。',
  shipwright: '龙骨要用干透的木料。带水的料转眼会把接缝撑开。',
  noble: '港内的规矩先问书记。印记合得上，话就好说多了。',
  clerk: '船名、泊位和货数分三栏写，交账的时候才不会漏掉哪一栏。',
};

const PERIOD_LINE: Readonly<Record<ObservationFrame['period'], string>> = {
  dawn: '晨潮刚起，码头才开工。',
  day: '趁天亮，港里的差事还好办。',
  dusk: '晚钟将鸣，先把眼下的事办妥。',
  night: '夜里走慢些，石板上有潮气。',
};

const MATE_WORK: Readonly<Record<MateId, string>> = {
  'mate-inacio': '等回转的海流过去，再决定升哪面帆。手一急，舵往往转过头。',
  'mate-beatriz': '把眼下的航向记在海图边上。等天清，再用星位核一遍。',
  'mate-yusuf': '货值之外，把税、粮水和修船钱也记上，才知道这一趟有没有赚。',
  'mate-helena': '粮水要查到最底层的桶。上面的桶还满，也别让轮值的人少喝一口。',
  'mate-rodrigo': '把松绳收好，靠近陌生帆影前给炮组留出走动的地方。',
  'mate-tariq': '见到生字先照样抄下，莫急着释义。同一个商号在两岸会换写法。',
};

function chooseLore(observation: ObservationFrame, roll: number, tag?: LoreTag) {
  const { portId, period, gameDay } = observation;
  if (!portId) return null;
  const atPort = PORT_TAVERN_LORE.filter((entry) => entry.portId === portId);
  if (tag) {
    const byTopic = atPort.filter((entry) => entry.tag === tag);
    const byPeriod = byTopic.filter((entry) => entry.period === 'any' || entry.period === period);
    const pool = byPeriod.length ? byPeriod : byTopic;
    return pool[roll % pool.length] ?? null;
  }
  return pickPortTavernLine(portId, period, gameDay, roll) ?? atPort[roll % atPort.length] ?? null;
}

function npcLine(req: AiRequestPayload, speaker: Extract<AiSpeakerTarget, { kind: 'npc' }>, roll: number): Line {
  const message = req.playerMessage ?? '';
  const { observation } = req;
  const building = BUILDING_WORDS.find(({ match }) => match.test(message));
  const shortQuestion = message.trim().replace(/[？?！!。]+$/u, '');
  const asksDirections = /在哪|哪里|哪儿|怎么走|怎么到|带路|带我|指路|想去|找不到/u.test(shortQuestion)
    || building?.match.exec(shortQuestion)?.[0] === shortQuestion;
  if (building && asksDirections && observation.scene === 'port' && speaker.npcId.trim()) {
    const text = `${building.label}在这座港里。我认得路，随我来。`;
    return {
      text, face: 'confident', replies: ['请带路', '多谢指点'],
      effects: [{
        type: 'npc_direct',
        directive: {
          npcId: speaker.npcId, kind: 'guide-to-building', targetBuildingKind: building.kind, durationSec: 16,
          speechBubble: `这边走，前头便是${building.label}。`,
        },
      }],
    };
  }

  const tag = /货|价|商路|买卖/u.test(message) ? 'trade'
    : /天气|风|潮|出海/u.test(message) ? 'weather' : /传闻|听说|故事|旧事/u.test(message) ? undefined : 'history';
  const lore = chooseLore(observation, roll, tag) ?? chooseLore(observation, roll);
  const archetypeLine = Object.hasOwn(NPC_LINES, speaker.archetype) ? NPC_LINES[speaker.archetype] : '港边的消息要当面问，传过两三个人就容易走样。';
  const text = message && lore ? `${archetypeLine} 我在${PORT_ZH[lore.portId]}也听过这桩事。${lore.text}`
    : `${PERIOD_LINE[observation.period]} ${archetypeLine}`;
  const effects: AiEffect[] = observation.scene === 'port' && speaker.npcId.trim()
    && (message.trim() !== '' || observation.eventKind === 'approach_npc')
    ? [{ type: 'npc_direct', directive: { npcId: speaker.npcId, kind: message ? 'look' : 'wave', durationSec: 5 } }] : [];
  return { text, face: message && lore ? lore.emotion : 'neutral', replies: ['听听港里传闻', '问问潮水'], effects };
}

function mateWatch(req: AiRequestPayload, mateId: MateId, roll: number): Line | null {
  const { observation } = req;
  const aboard = [...new Set([...observation.summary.recruitedMateIds, mateId])];
  const hazard = observation.sea?.hazard ?? 'clear';
  const banter = pickSeaWatchBanter(aboard, hazard, observation.gameDay, roll);
  const ownLine = banter?.lines.find((line) => line.speakerId === mateId);
  if (ownLine) return { text: ownLine.text, face: ownLine.emotion };
  const eligible = SEA_WATCH_BANTER.filter((entry) => entry.requiredMates.every((id) => aboard.includes(id))
    && (!entry.preferredHazards || entry.preferredHazards.includes(hazard) || entry.preferredHazards.includes('clear')));
  const alternatives = eligible.flatMap(({ lines }) => lines.filter((line) => line.speakerId === mateId));
  const line = alternatives[roll % alternatives.length];
  return line ? { text: line.text, face: line.emotion } : null;
}

function mateLine(req: AiRequestPayload, mateId: MateId, roll: number): Line {
  const { observation } = req;
  const { summary, sea, portId } = observation;
  const message = req.playerMessage ?? '';
  const officer = CORE_OFFICERS[mateId];
  if (!officer) return { text: '先看海图和水粮，再定下一步。' };

  if (summary.hullRatio < 0.35) {
    return { text: '船壳撑不了再一次撞浪。先减帆，找近港修补。', face: 'sweat', replies: ['看最近的港', '看看水粮'] };
  }
  if (summary.foodDays < 2 || summary.waterDays < 2) {
    const need = summary.foodDays < 2 && summary.waterDays < 2 ? '粮水都见底了' : summary.waterDays < 2 ? '淡水不够两天了' : '粮食不够两天了';
    return { text: `${need}。眼下第一件事是向能补给的岸口走。`, face: 'sweat', replies: ['看最近的港', '问问补给'] };
  }
  if (/风|航线|航向|海路|开船/u.test(message) || (sea && sea.hazard !== 'clear')) {
    const hazard = sea?.hazard;
    if (hazard === 'squall' || hazard === 'storm-front') return { text: '阵风逼近，先把帆收妥。等风势分明，再定往迎风还是顺风走。', face: 'sweat' };
    if (hazard === 'fog-bank') return { text: '雾里看不清岸角。减帆，派人听浪，绕开海图上标的浅滩。', face: 'sweat' };
    if (hazard === 'doldrums') return { text: '帆垂得没一点力气。轮班省水，等能吃上风再改向。' };
    const nearby = sea?.nearestPortId;
    return { text: `${MATE_WORK[mateId]}${nearby ? `最近可取道${PORT_ZH[nearby]}。` : ''}`, replies: ['问问风向', '看看水粮'] };
  }

  if (/货|价|商路|买卖|委托|传闻/u.test(message)) {
    const trade = /货|价|商路|买卖/u.test(message);
    const lore = chooseLore(observation, roll, trade ? 'trade' : 'mystery');
    if (lore) return { text: lore.text, face: lore.emotion, replies: ['还听到什么', '问问商路'] };
    return {
      text: trade ? MATE_WORK['mate-yusuf'] : '泊船后去酒馆问问当值的人。若有差事，先问清送到哪座港。',
      replies: ['问问商路', '听听港里传闻'],
    };
  }

  const story = /故事|夜话|值更|家乡|来处/u.test(message);
  if (observation.scene === 'sea' && (story || observation.period === 'night')) {
    const watch = mateWatch(req, mateId, roll);
    if (watch) return watch;
  }
  if (story || (observation.eventKind === 'enter_port' && portId === officer.originPort)) {
    const milestone = portId === MATE_ARCS[mateId].homePortId ? 'homePort' : 'enlist';
    const own = getMateMilestoneDialogue(mateId, milestone).lines.filter((line) => line.speakerId === mateId);
    const line = own[roll % own.length];
    if (line) return { text: line.text, face: line.emotion, replies: ['再讲一段', '问问海路'] };
  }

  if (observation.hero.nearbyBuilding?.kind === 'market' && observation.scene === 'port') {
    return { text: '在交易所先看价牌。问清税钱再买，空着一半舱也比装错货好。', replies: ['问问物价', '问问商路'] };
  }
  return { text: MATE_WORK[mateId], replies: ['问问海路', '说说来处', '听听港里传闻'] };
}

function directorQuest(observation: ObservationFrame, portId: PuzzlePortId, day: number, roll: number): Omit<AiMicroQuest, 'progress' | 'status'> {
  const goingAshore = observation.scene !== 'port' || observation.portId !== portId;
  const building = observation.hero.nearbyBuilding?.kind === 'tavern' ? 'market' : 'tavern';
  return {
    id: `director:${day}:${portId}:${roll.toString(36)}`, issuer: { kind: 'director' }, targetPortId: portId,
    kind: goingAshore ? 'sail_to_port' : 'visit_building',
    ...(goingAshore ? {} : { targetBuildingKind: building }),
    titleZh: goingAshore ? `驶往${PORT_ZH[portId]}` : '港边一桩差事',
    descriptionZh: goingAshore ? `在${PORT_ZH[portId]}停泊，记下海路与到港日期。`
      : `到${PORT_ZH[portId]}的${building === 'tavern' ? '酒馆' : '交易所'}打听来往船只的消息。`,
    rewardGold: 35 + (roll % 4) * 5, rewardFame: 1 + roll % 3, issuedDay: day, expiresDay: day + 4, goal: 1,
  };
}

function directorLine(req: AiRequestPayload, seed: number): Line {
  const { observation } = req;
  const portId = observation.portId ?? observation.sea?.nearestPortId;
  const day = Math.floor(observation.gameDay);
  const askedQuest = /委托|差事/u.test(req.playerMessage ?? '');
  const askedRumor = /传闻|物价|商情|货/u.test(req.playerMessage ?? '');
  const scheduled = observation.eventKind === 'director_pulse' || observation.eventKind === 'enter_port' || observation.eventKind === 'sea_hazard';
  if (!portId || !Object.hasOwn(PORT_MARKETS, portId) || !Number.isSafeInteger(day + 5) || day < 0
    || (!scheduled && !askedQuest && !askedRumor) || req.memory.some((entry) => entry.role === 'ai' && entry.gameDay === day)) {
    return { text: '且照常记下风向与航程。若遇新的消息，再补一行。' };
  }

  // A scheduled offer is stable across frame sequence numbers within this game day.
  const roll = banterHash('director', seed, day, portId);
  if ((askedQuest || (!askedRumor && roll % 2 === 0)) && observation.summary.activeMicroQuestCount < LIMITS.maxActiveMicroQuests) {
    const quest = directorQuest(observation, portId, day, roll);
    return { text: quest.descriptionZh, effects: [{ type: 'issue_micro_quest', quest }] };
  }
  const lore = chooseLore(observation, roll, 'trade');
  const supplies = PORT_MARKETS[portId].supplies;
  const goodId = lore?.relatedGoodId && GOODS_BY_ID.has(lore.relatedGoodId) ? lore.relatedGoodId : supplies[roll % supplies.length];
  const good = GOODS_BY_ID.get(goodId);
  if (!good) return { text: '货栈账目尚未报齐，等下一班船进港再问。' };
  const trend = (roll >>> 5) % 2 === 0 ? 'surge' : 'glut';
  const rumorZh = trend === 'surge' ? `${PORT_ZH[portId]}的${good.zh}货栈报缺，成交价或有上扬。`
    : `${PORT_ZH[portId]}近日有几批${good.zh}到港，卖价或会回落。`;
  return {
    text: rumorZh,
    effects: [{ type: 'emit_sea_rumor', portId, goodId, trend, expectedMultiplier: trend === 'surge' ? 1.16 : 0.88, durationDays: 3, rumorZh }],
  };
}

export function generateFallbackAiResponse(req: AiRequestPayload, seed = 1): AiResponse {
  const roll = banterHash(seed, req.observation.seq, req.observation.gameDay, speakerKey(req.speaker));
  const speaker = req.speaker;
  const line = speaker.kind === 'npc' ? npcLine(req, speaker, roll)
    : speaker.kind === 'mate' ? mateLine(req, speaker.mateId, roll) : directorLine(req, seed);
  const replyText = clipAiText(line.text, LIMITS.maxReplyChars) || '这桩事还得再打听打听。';
  const replies = line.replies?.slice(0, LIMITS.maxQuickReplies).map((text) => clipAiText(text, LIMITS.maxBubbleChars));
  return {
    provider: 'fallback', mode: req.mode, speaker: { ...speaker }, emotion: line.face ?? 'neutral',
    replyText, bubbleText: clipAiText(replyText, LIMITS.maxBubbleChars),
    ...(replies ? { quickReplies: replies } : {}),
    effects: line.effects ?? [], usedVision: false,
  };
}
