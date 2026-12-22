import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  COMMON_FORBIDDEN_TOPICS,
  DIRECTOR_PERSONA,
  MATE_PERSONAS,
  NPC_ARCHETYPE_ALIASES,
  NPC_ARCHETYPE_PERSONAS,
  getPersonaForSpeaker,
  type AiPersonaProfile,
} from '../src/ai/personas.ts';
import {
  GOOD_WHITELIST,
  PORT_WHITELIST,
  SANITIZE_RULES,
  buildAiPrompt,
  describeObservation,
  inferEmotionFromObservation,
  sanitizePersonaOutput,
} from '../src/ai/promptBuilder.ts';
import { AI_GUARDRAIL_LIMITS, type AiEffect, type AiMode, type AiRequestPayload, type AiSpeakerTarget, type ObservationFrame } from '../src/ai/types.ts';
import { PORT_ZH, TRADE_GOODS } from '../src/play/catalog.ts';
import { CORE_OFFICERS } from '../src/play/officers.ts';
import { NPC_ARCHETYPES } from '../src/port/styles.ts';
import { MATE_ARCS } from '../src/puzzle/banter.ts';
import { MATE_IDS, PUZZLE_PORT_IDS } from '../src/puzzle/journal.ts';

const D22 = new Set(['neutral', 'confident', 'shocked', 'sweat']);

// One fully populated sample per AiEffect variant. Typed against the frozen contract, so a renamed field
// in types.ts fails to compile here — and the prompt test below checks each of these names is spelled out.
const SAMPLE_EFFECTS: readonly AiEffect[] = [
  { type: 'bubble', speaker: { kind: 'director' }, text: 't', emotion: 'neutral', durationSec: 3 },
  { type: 'dialogue', speaker: { kind: 'mate', mateId: 'mate-yusuf' }, text: 't', emotion: 'neutral', quickReplies: ['a'] },
  { type: 'npc_direct', directive: { npcId: 'n', kind: 'wave', durationSec: 4, targetBuildingId: 'b', targetBuildingKind: 'harbor', speechBubble: 's' } },
  { type: 'adjust_loyalty', mateId: 'mate-yusuf', delta: 1, reasonZh: 'r' },
  { type: 'grant_hint_coin', amount: 1, reasonZh: 'r' },
  { type: 'emit_sea_rumor', portId: 'lisbon', goodId: 'wine', trend: 'surge', expectedMultiplier: 1.1, durationDays: 3, rumorZh: 'r' },
  {
    type: 'issue_micro_quest',
    quest: {
      id: 'q', kind: 'deliver_good', titleZh: 't', descriptionZh: 'd', issuer: { kind: 'director' }, targetPortId: 'lisbon',
      targetBuildingKind: 'market', targetNpcArchetype: 'merchant', targetGoodId: 'wine', targetQty: 2,
      rewardGold: 100, rewardFame: 3, issuedDay: 1, expiresDay: 5, goal: 2,
    },
  },
];
// exhaustive at compile time: adding a variant to AiEffect breaks this record until it is listed
const ALL_EFFECT_TYPES: Record<AiEffect['type'], true> = {
  bubble: true, dialogue: true, npc_direct: true, adjust_loyalty: true, grant_hint_coin: true, emit_sea_rumor: true, issue_micro_quest: true,
};
const DESIGN_ARCHETYPES = ['sailor', 'docker', 'merchant', 'fisherman', 'guard', 'monk', 'artisan', 'noble'];

function frame(over: Partial<ObservationFrame> = {}, summary: Partial<ObservationFrame['summary']> = {}): ObservationFrame {
  return {
    seq: 7,
    timestampSec: 412,
    gameDay: 23,
    scene: 'port',
    portId: 'lisbon',
    period: 'dusk',
    eventKind: 'approach_npc',
    hero: {
      x: 12.4,
      z: 30.1,
      facing: 'up',
      moving: false,
      idleSec: 14,
      nearbyBuilding: { id: 'b-shipyard-1', kind: 'shipyard', distance: 3.2 },
      focusedNpc: { id: 'npc-7', archetype: 'stevedore', x: 13, z: 29, distance: 1.4, action: 'lift', reaction: 'look', carrying: '盐袋' },
      nearbyNpcs: [
        { id: 'npc-7', archetype: 'stevedore', x: 13, z: 29, distance: 1.4, action: 'lift', reaction: 'look', carrying: '盐袋' },
        { id: 'npc-9', archetype: 'friar', x: 16, z: 31, distance: 4.1, action: 'walk' },
      ],
    },
    summary: {
      gold: 1820,
      fameAdventure: 40,
      fameTrade: 65,
      hullRatio: 0.86,
      foodDays: 18,
      waterDays: 15,
      crewCount: 24,
      activeMateId: 'mate-inacio',
      recruitedMateIds: ['mate-inacio', 'mate-yusuf'],
      activeMicroQuestCount: 1,
      lastTradeText: '在里斯本卖出 12 桶葡萄酒，获利 340 金',
      ...summary,
    },
    recentEventLog: ['进入里斯本', '在船厂前停留'],
    ...over,
  };
}

function req(mode: AiMode, speaker: AiSpeakerTarget, obs: ObservationFrame, extra: Partial<AiRequestPayload> = {}): AiRequestPayload {
  return { mode, speaker, observation: obs, memory: [], ...extra };
}

function assertComplete(p: AiPersonaProfile, label: string): void {
  for (const k of ['id', 'displayNameZh', 'roleZh', 'voiceStyleZh'] as const) assert.ok(p[k].length > 0, `${label}.${k}`);
  assert.ok(p.speechHabits.length >= 2, `${label}.speechHabits`);
  assert.ok(p.observationFocus.length >= 2, `${label}.observationFocus`);
  assert.ok(p.preferredEmotions.length >= 1 && p.preferredEmotions.every((e) => D22.has(e)), `${label}.preferredEmotions`);
  for (const t of COMMON_FORBIDDEN_TOPICS) assert.ok(p.forbiddenTopics.includes(t), `${label} must forbid ${t}`);
}

// ---------------------------------------------------------------------------
// Personas
// ---------------------------------------------------------------------------

test('personas: six mates match CORE_OFFICERS and the banter arcs', () => {
  assert.deepEqual(Object.keys(MATE_PERSONAS).sort(), [...MATE_IDS].sort());
  for (const id of MATE_IDS) {
    const p = MATE_PERSONAS[id];
    assertComplete(p, id);
    assert.equal(p.id, id);
    assert.equal(p.originPortId, CORE_OFFICERS[id].originPort);
    assert.equal(p.originPortId, MATE_ARCS[id].homePortId);
    assert.equal(p.displayNameZh, CORE_OFFICERS[id].zh);
    assert.equal(getPersonaForSpeaker({ kind: 'mate', mateId: id }), p);
  }
});

test('personas: eight design archetypes, every speaking port archetype, generic fallback and director', () => {
  for (const a of DESIGN_ARCHETYPES) assertComplete(NPC_ARCHETYPE_PERSONAS[a]!, a);
  // every person-archetype of the port registry resolves to a dedicated persona (directly or by alias)
  for (const a of NPC_ARCHETYPES.filter((x) => x.kind === 'person')) {
    const key = NPC_ARCHETYPE_ALIASES[a.id] ?? a.id;
    assert.ok(NPC_ARCHETYPE_PERSONAS[key], `no persona for registry archetype ${a.id}`);
    const p = getPersonaForSpeaker({ kind: 'npc', npcId: 'x', archetype: a.id });
    assert.ok(!p.id.startsWith('npc-generic'), a.id);
  }
  for (const [alias, target] of Object.entries(NPC_ARCHETYPE_ALIASES)) {
    assert.ok(NPC_ARCHETYPES.some((a) => a.id === alias), `alias ${alias} is a real archetype`);
    assert.ok(DESIGN_ARCHETYPES.includes(target), `alias ${alias} → ${target}`);
  }
  // unknown archetype → decent generic townsperson, keeping the label
  const unknown = getPersonaForSpeaker({ kind: 'npc', npcId: 'n1', archetype: 'cooper', label: '箍桶匠若昂' });
  assertComplete(unknown, 'generic');
  assert.equal(unknown.displayNameZh, '箍桶匠若昂');
  assert.equal(getPersonaForSpeaker({ kind: 'npc', npcId: 'n2', archetype: 'cooper' }).displayNameZh, '港口居民');
  // animals never speak
  for (const a of NPC_ARCHETYPES.filter((x) => x.kind === 'animal')) {
    const p = getPersonaForSpeaker({ kind: 'npc', npcId: 'n3', archetype: a.id });
    assertComplete(p, a.id);
    assert.equal(p.displayNameZh, a.label);
    assert.ok(p.id.startsWith('npc-animal-') && p.voiceStyleZh.includes('不会说人话'), a.id);
  }
  // a label renames a known persona without mutating the shared table
  const named = getPersonaForSpeaker({ kind: 'npc', npcId: 'n4', archetype: 'merchant', label: '热那亚商人' });
  assert.equal(named.displayNameZh, '热那亚商人');
  assert.equal(NPC_ARCHETYPE_PERSONAS.merchant!.displayNameZh, '商人');
  // director
  assertComplete(DIRECTOR_PERSONA, 'director');
  assert.equal(getPersonaForSpeaker({ kind: 'director' }), DIRECTOR_PERSONA);
  assert.ok(DIRECTOR_PERSONA.voiceStyleZh.includes('1550'));
  assert.ok(DIRECTOR_PERSONA.forbiddenTopics.includes('谜题与案件的答案'));
});

// ---------------------------------------------------------------------------
// Prompt builder
// ---------------------------------------------------------------------------

const SPEAKERS: readonly [AiMode, AiSpeakerTarget][] = [
  ['companion', { kind: 'mate', mateId: 'mate-yusuf' }],
  ['npc', { kind: 'npc', npcId: 'npc-7', archetype: 'stevedore' }],
  ['director', { kind: 'director' }],
];

test('prompt: every mode carries persona, D7 rules, 10-port / 17-good whitelist, guardrail caps and the JSON contract', () => {
  assert.equal(PORT_WHITELIST.length, 10);
  assert.equal(GOOD_WHITELIST.length, 17);
  assert.equal(TRADE_GOODS.length, 17);
  for (const [mode, speaker] of SPEAKERS) {
    const p = buildAiPrompt(req(mode, speaker, frame()));
    const persona = getPersonaForSpeaker(speaker);
    assert.ok(p.systemPrompt.includes(persona.displayNameZh), `${mode}: persona name`);
    assert.ok(p.systemPrompt.includes(persona.voiceStyleZh), `${mode}: voice`);
    assert.ok(p.systemPrompt.includes('史实戒律'));
    assert.ok(p.systemPrompt.includes('人工智能'), 'forbids self-reference');
    for (const id of PUZZLE_PORT_IDS) assert.ok(p.systemPrompt.includes(`${id}（${PORT_ZH[id]}）`), `${mode}: port ${id}`);
    for (const g of TRADE_GOODS) assert.ok(p.systemPrompt.includes(`${g.id}（${g.zh}）`), `${mode}: good ${g.id}`);
    const L = AI_GUARDRAIL_LIMITS;
    for (const n of [L.maxBubbleChars, L.maxReplyChars, L.maxQuickReplies, L.maxEffectsPerResponse, L.maxMicroQuestGold, L.maxMicroQuestFame, L.maxLoyaltyDeltaPerEffect]) {
      assert.ok(p.systemPrompt.includes(String(n)), `${mode}: limit ${n}`);
    }
    for (const field of ['"emotion"', '"bubbleText"', '"replyText"', '"quickReplies"', '"effects"']) assert.ok(p.systemPrompt.includes(field), `${mode}: ${field}`);
    for (const e of D22) assert.ok(p.systemPrompt.includes(`"${e}"`));
    assert.ok(p.systemPrompt.includes('只输出一个合法 JSON 对象'));
    // every effect shape names the exact AiEffect fields
    for (const sample of SAMPLE_EFFECTS) {
      assert.ok(p.systemPrompt.includes(`"type":"${sample.type}"`), `${mode}: shape ${sample.type}`);
      const fields = Object.keys(sample).concat(
        'directive' in sample ? Object.keys(sample.directive) : [],
        'quest' in sample ? Object.keys(sample.quest) : [],
      );
      for (const f of fields) assert.ok(p.systemPrompt.includes(`"${f}"`), `${mode}: ${sample.type}.${f}`);
    }
    assert.deepEqual(SAMPLE_EFFECTS.map((e) => e.type).sort(), Object.keys(ALL_EFFECT_TYPES).sort(), 'one sample per AiEffect variant');
    for (const k of ['visit_building', 'talk_npc', 'deliver_good', 'sail_to_port', 'inspect_rumor', '"surge"', '"glut"', 'guide-to-building']) {
      assert.ok(p.systemPrompt.includes(k), `${mode}: ${k}`);
    }
    assert.equal(p.useVision, false);
    assert.ok(!p.userPrompt.includes('随附画面'));
    // deterministic
    assert.deepEqual(buildAiPrompt(req(mode, speaker, frame())), p);
  }
});

test('prompt: the user prompt summarises the frame in Chinese, adds memory and the player message', () => {
  const obs = frame();
  const text = describeObservation(obs);
  for (const s of ['第 23 天', '黄昏', '港内', '里斯本（lisbon）', '朝画面上方', '已停驻 14 秒', '造船厂', '码头搬运工（npc-7）', '扛着盐袋', '修士', '船壳 86%', '粮 18 天', '金币 1820', '伊纳西奥', '优素福', '进行中委托 1 个', '获利 340 金', '在船厂前停留']) {
    assert.ok(text.includes(s), `missing ${s}`);
  }
  const atSea = describeObservation(
    frame({ scene: 'sea', portId: null, eventKind: 'sea_hazard', sea: { hazard: 'fog-bank', windKnots: 6.25, speedKnots: 3.1, headingDeg: 212.6, nearestPortId: 'angra', nearestPortNm: 84.4 } }),
  );
  for (const s of ['海上', '浓雾', '风速 6.3 节', '航向 213°', '安格拉（angra）', '约 84 海里']) assert.ok(atSea.includes(s), `missing ${s}`);

  const memory = Array.from({ length: 20 }, (_, i) => ({ seq: i, gameDay: 20 + (i % 3), role: i % 2 ? ('ai' as const) : ('player' as const), text: `往事 ${i}` }));
  const p = buildAiPrompt(req('companion', { kind: 'mate', mateId: 'mate-helena' }, obs, { memory, playerMessage: '  今晚能在这儿补到鲜果吗？ ' }));
  assert.ok(p.userPrompt.includes('往事 19') && p.userPrompt.includes(`往事 ${20 - AI_GUARDRAIL_LIMITS.maxMemoryEntries}`));
  assert.ok(!p.userPrompt.includes(`往事 ${19 - AI_GUARDRAIL_LIMITS.maxMemoryEntries}`), 'memory window is capped');
  assert.ok(p.userPrompt.includes('海伦娜：往事 19'));
  assert.ok(p.userPrompt.includes('【船长对你说】今晚能在这儿补到鲜果吗？'));
  const silent = buildAiPrompt(req('companion', { kind: 'mate', mateId: 'mate-helena' }, obs));
  assert.ok(silent.userPrompt.includes('船长没有开口'));
});

test('prompt: a screenshot switches on vision with a look-first guide, and the image is never inlined', () => {
  const dataUrl = `data:image/jpeg;base64,${'A'.repeat(400)}`;
  for (const [mode, speaker] of SPEAKERS) {
    const p = buildAiPrompt(req(mode, speaker, frame({ screenshotDataUrl: dataUrl })));
    assert.equal(p.useVision, true);
    assert.ok(p.userPrompt.includes('随附画面'));
    assert.ok(p.userPrompt.includes('光影') && p.userPrompt.includes('交叉印证'));
    assert.ok(!p.userPrompt.includes('base64') && !p.systemPrompt.includes('base64'));
  }
  assert.equal(buildAiPrompt(req('npc', SPEAKERS[1]![1], frame({ screenshotDataUrl: '' }))).useVision, false);
});

// ---------------------------------------------------------------------------
// Sanitizer
// ---------------------------------------------------------------------------

test('sanitizer: strips fourth-wall self-reference and modern / magical words, and reports them', () => {
  const cases: [string, string[]][] = [
    ['作为一个AI语言模型，我无法预测明天的风向。', ['作为AI']],
    ['作为人工智能，我建议你先补淡水。', ['作为AI']],
    ['As an AI language model, I think the tide turns at noon.', ['As an AI']],
    ['我是一个大语言模型，但潮水我还是懂的。', ['我是AI']],
    ['这段话来自 Large Language Model 的系统提示词。', ['Large Language Model', '系统提示词']],
    ['你可以用手机连上Wi-Fi查一下互联网上的行情。', ['互联网', '手机', 'Wi-Fi']],
    ['水手掏出手机看了看。', ['手机']],
    ['那艘船靠核动力和魔法阵航行。', ['核动力', '魔法阵']],
    ['巫婆念了咒语，外星人坐着飞机来了。', ['魔法', '外星', '飞机']],
    ['这台电脑靠核电站供电。', ['电脑', '核动力']],
  ];
  for (const [input, labels] of cases) {
    const r = sanitizePersonaOutput(input);
    for (const l of labels) assert.ok(r.strippedAnachronisms.includes(l), `${input} → missing ${l} (got ${r.strippedAnachronisms.join(',')})`);
    for (const rule of SANITIZE_RULES) {
      rule.pattern.lastIndex = 0;
      assert.equal(rule.pattern.test(r.text), false, `${input} → "${r.text}" still matches ${rule.label}`);
    }
    assert.ok(r.text.length > 0);
  }
  assert.equal(sanitizePersonaOutput('作为一个AI语言模型，我无法预测明天的风向。').text, '我无法预测明天的风向。');
  // clean period text passes through untouched — including words that merely contain a banned character
  for (const clean of [
    '退潮了，北风正好，咱们出河。',
    '渔网上挂满了沙丁鱼。',
    '星盘上刻着阿拉伯星名。',
    'Ai, que vento!',
    '这个水手机灵得很，舵手机警，炮手机敏。',
    '舷窗外星光点点。',
    '下一轮船队明早出发。',
    '这笔账复核能对上。',
    '他提示词句要短。',
    '码头上网兜里全是鱼。',
    '精于计算机会就多。',
  ]) {
    const r = sanitizePersonaOutput(clean);
    assert.equal(r.text, clean);
    assert.deepEqual(r.strippedAnachronisms, []);
  }
  assert.equal(sanitizePersonaOutput('作为AI，').text, '……', 'never returns an empty line');
  // deterministic and idempotent
  const once = sanitizePersonaOutput('作为AI，我用手机看了天气。');
  assert.deepEqual(sanitizePersonaOutput('作为AI，我用手机看了天气。'), once);
  assert.deepEqual(sanitizePersonaOutput(once.text).strippedAnachronisms, []);
});

// ---------------------------------------------------------------------------
// Emotion
// ---------------------------------------------------------------------------

test('emotion: all four D22 emotions come out of real situations, deterministically', () => {
  const mate: AiSpeakerTarget = { kind: 'mate', mateId: 'mate-rodrigo' };
  const storm = { hazard: 'storm-front' as const, windKnots: 38, speedKnots: 4, headingDeg: 90 };
  const expectations: [string, ObservationFrame, string][] = [
    ['calm stroll', frame({ eventKind: 'idle_glance' }), 'neutral'],
    ['storm strikes', frame({ scene: 'sea', portId: null, eventKind: 'sea_hazard', sea: storm }), 'shocked'],
    ['battered in battle', frame({ scene: 'combat', eventKind: 'combat_result' }, { hullRatio: 0.3 }), 'shocked'],
    ['won the battle', frame({ scene: 'combat', eventKind: 'combat_result' }, { hullRatio: 0.7 }), 'confident'],
    ['sailing through a storm', frame({ scene: 'sea', portId: null, eventKind: 'idle_glance', sea: storm }), 'sweat'],
    ['hull failing', frame({ eventKind: 'idle_glance' }, { hullRatio: 0.35 }), 'sweat'],
    ['out of water', frame({ eventKind: 'sail_depart' }, { waterDays: 1 }), 'sweat'],
    ['out of food', frame({ eventKind: 'enter_port' }, { foodDays: 0 }), 'sweat'],
    ['big sale', frame({ eventKind: 'trade_complete' }), 'confident'],
    ['puzzle solved', frame({ eventKind: 'puzzle_progress' }), 'confident'],
    ['fog is not a crisis', frame({ scene: 'sea', portId: null, eventKind: 'idle_glance', sea: { ...storm, hazard: 'fog-bank' } }), 'neutral'],
  ];
  const seen = new Set<string>();
  for (const [label, obs, want] of expectations) {
    const got = inferEmotionFromObservation(obs, mate);
    assert.equal(got, want, label);
    assert.equal(inferEmotionFromObservation(obs, mate), got, `${label} deterministic`);
    seen.add(got);
  }
  assert.deepEqual([...seen].sort(), [...D22].sort());
  // the restrained director never sweats or gasps
  for (const [, obs] of expectations) assert.ok(['neutral', 'confident'].includes(inferEmotionFromObservation(obs, { kind: 'director' })));
  assert.equal(inferEmotionFromObservation(expectations[8]![1], { kind: 'director' }), 'confident');
});

// ---------------------------------------------------------------------------
// Static scan
// ---------------------------------------------------------------------------

test('static scan: personas.ts and promptBuilder.ts use no randomness, clock, DOM, three or Node modules', () => {
  for (const f of ['personas.ts', 'promptBuilder.ts']) {
    const src = readFileSync(new URL(`../src/ai/${f}`, import.meta.url), 'utf8');
    for (const bad of [/Math\.random/, /Date\.now/, /new Date\(/, /\bdocument\./, /\bwindow\./, /from ['"]three/, /from ['"]node:/, /from ['"](?:fs|path|os|crypto|child_process)['"]/, /\brequire\(/, /HTMLElement/]) {
      assert.equal(bad.test(src), false, `${f} matches ${bad}`);
    }
    for (const m of src.matchAll(/from '(\.[^']+)'/g)) assert.ok(m[1]!.endsWith('.ts'), `${f}: relative import ${m[1]} needs .ts`);
  }
});
