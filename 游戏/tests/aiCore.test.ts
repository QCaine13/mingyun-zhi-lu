import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { generateFallbackAiResponse } from '../src/ai/fallbackBrain.ts';
import { applyAiEffectsToState, validateAndSanitizeAiResponse } from '../src/ai/guardrails.ts';
import { advanceMicroQuests, getActiveMicroQuests, issueMicroQuest } from '../src/ai/microQuests.ts';
import { createEmptyAiState, recordMemoryEntry, shouldAttachScreenshot, speakerKey, TelemetryBuffer } from '../src/ai/telemetry.ts';
import { AI_GUARDRAIL_LIMITS as LIMITS } from '../src/ai/types.ts';
import type {
  AiEffect, AiMicroQuest, AiRequestPayload, AiResponse, AiSpeakerTarget, AiStateSnapshot, ObservationFrame, ObservedNpcInfo,
} from '../src/ai/types.ts';
import { GOODS_BY_ID } from '../src/play/catalog.ts';
import { getActiveSeaTradeRumors, previewTradeQuote } from '../src/play/market.ts';
import { recruitOfficer } from '../src/play/officers.ts';
import { createInitialPlayState, type PlayState } from '../src/play/playerState.ts';
import { SEA_WATCH_BANTER } from '../src/puzzle/banter.ts';
import { createJournal, MATE_IDS, MAX_HINT_COINS, PUZZLE_PORT_IDS } from '../src/puzzle/journal.ts';

const director = { kind: 'director' } as const;
const mate = { kind: 'mate', mateId: 'mate-inacio' } as const;
const npc = { kind: 'npc', npcId: 'market-keeper', archetype: 'merchant', label: '集市商人' } as const;
const merchant: ObservedNpcInfo = { id: npc.npcId, archetype: npc.archetype, x: 2, z: 3, distance: 2, action: 'talk' };

type FrameOverrides = Omit<Partial<ObservationFrame>, 'hero' | 'summary'> & {
  hero?: Partial<ObservationFrame['hero']>;
  summary?: Partial<ObservationFrame['summary']>;
};

function frame(overrides: FrameOverrides = {}): ObservationFrame {
  const { hero, summary, ...rest } = overrides;
  return {
    seq: 1, timestampSec: 0, gameDay: 10, scene: 'port', portId: 'lisbon', period: 'day', eventKind: 'idle_glance',
    ...rest,
    hero: { x: 0, z: 0, moving: true, idleSec: 0, nearbyNpcs: [], ...hero },
    summary: {
      gold: 1500, fameAdventure: 0, fameTrade: 0, hullRatio: 1, foodDays: 12, waterDays: 12, crewCount: 14,
      activeMateId: mate.mateId, recruitedMateIds: [mate.mateId], activeMicroQuestCount: 0, ...summary,
    },
  };
}

function response(effects: readonly AiEffect[] = [], rest: Partial<AiResponse> = {}): AiResponse {
  return { provider: 'fallback', mode: 'companion', speaker: mate, emotion: 'neutral', replyText: '等潮转再出海。', effects, usedVision: false, ...rest };
}

function asResponse(value: unknown): AiResponse {
  return value as AiResponse;
}

function quest(overrides: Partial<Omit<AiMicroQuest, 'status' | 'progress'>> = {}): Omit<AiMicroQuest, 'status' | 'progress'> {
  return {
    id: 'visit-tavern', kind: 'visit_building', issuer: director, titleZh: '打听船讯', descriptionZh: '到里斯本酒馆听船期。',
    targetPortId: 'lisbon', targetBuildingKind: 'tavern', rewardGold: 60, rewardFame: 3, issuedDay: 10, expiresDay: 13,
    goal: 1, ...overrides,
  };
}

function issue(aiState: AiStateSnapshot, proposal: ReturnType<typeof quest>): AiStateSnapshot {
  const result = issueMicroQuest(aiState, proposal);
  if (!result.issued) assert.fail(result.reason);
  return result.aiState;
}

function recruit(play: PlayState, id: string, portId: string): PlayState {
  const result = recruitOfficer(play, id, portId, 0);
  assert.ok(result.ok);
  return result.state;
}

function request(speaker: AiSpeakerTarget, observation: ObservationFrame, playerMessage?: string): AiRequestPayload {
  return { speaker, mode: speaker.kind === 'mate' ? 'companion' : speaker.kind, observation, playerMessage, memory: [] };
}

test('telemetry fires once per idle episode, respects cooldown, and lets each explicit chat through', () => {
  const buffer = new TelemetryBuffer();
  const first = frame();
  buffer.recordFrame(first);
  assert.equal(buffer.detectTrigger(first), null);
  const standing = { moving: false, idleSec: 6 };
  const idle = frame({ seq: 2, timestampSec: 6, hero: standing });
  buffer.recordFrame(idle);
  assert.equal(buffer.detectTrigger(idle), 'idle_glance');
  assert.equal(buffer.detectTrigger(idle), null);
  assert.equal(buffer.detectTrigger(frame({ seq: 3, timestampSec: 20, hero: { ...standing, idleSec: 20 } })), null);
  assert.equal(buffer.detectTrigger(frame({ seq: 4, timestampSec: 21 })), null);
  assert.equal(buffer.detectTrigger(frame({ seq: 5, timestampSec: 27, hero: standing })), 'idle_glance');
  assert.equal(buffer.detectTrigger(frame({ seq: 6, timestampSec: 27.5, eventKind: 'player_chat' })), 'player_chat');
  assert.equal(buffer.detectTrigger(frame({ seq: 7, timestampSec: 27.6, eventKind: 'player_chat' })), 'player_chat');
  assert.equal(buffer.detectTrigger(frame({ seq: 8, timestampSec: 24, eventKind: 'player_chat' })), null);
  assert.deepEqual(buffer.getRecentFrames(1), [idle]);
});

test('pending scene transitions and event-detail changes trigger once; expired focus cues are discarded', () => {
  const buffer = new TelemetryBuffer();
  assert.equal(buffer.detectTrigger(frame({ eventKind: 'enter_port' })), 'enter_port');
  assert.equal(buffer.detectTrigger(frame({ seq: 2, timestampSec: 2, portId: 'ceuta' })), null);
  assert.equal(buffer.detectTrigger(frame({ seq: 3, timestampSec: 8, portId: 'ceuta' })), 'enter_port');
  assert.equal(buffer.detectTrigger(frame({ seq: 4, timestampSec: 9, portId: 'ceuta', hero: { focusedNpc: merchant } })), null);
  assert.equal(buffer.detectTrigger(frame({ seq: 5, timestampSec: 16, portId: 'ceuta' })), null);

  const trade = (seq: number, timestampSec: number, lastTradeText: string) =>
    frame({ seq, timestampSec, portId: 'ceuta', eventKind: 'trade_complete', summary: { lastTradeText } });
  assert.equal(buffer.detectTrigger(trade(6, 17, '一笔岩盐。')), 'trade_complete');
  assert.equal(buffer.detectTrigger(trade(7, 26, '一笔岩盐。')), null);
  assert.equal(buffer.detectTrigger(trade(8, 27, '一笔彩陶。')), 'trade_complete');
  const sea = frame({ seq: 9, timestampSec: 36, scene: 'sea', portId: null });
  assert.equal(buffer.detectTrigger(sea), 'sail_depart');
  assert.equal(buffer.detectTrigger(frame({
    ...sea, seq: 10, timestampSec: 45, sea: { hazard: 'fog-bank', windKnots: 6, speedKnots: 3, headingDeg: 180 },
  })), 'sea_hazard');
  assert.equal(buffer.detectTrigger(frame({
    ...sea, seq: 11, timestampSec: 54, summary: { ...sea.summary, lastCombatText: '击退掠帆团。' },
  })), 'combat_result');
});

test('screenshots are gated by event kind and the caller clock', () => {
  const buffer = new TelemetryBuffer();
  for (const eventKind of ['player_chat', 'approach_npc', 'sea_hazard', 'combat_result', 'director_pulse'] as const) {
    const observation = frame({ eventKind, timestampSec: 20 });
    assert.equal(buffer.shouldAttachScreenshot(observation, null), true);
    assert.equal(shouldAttachScreenshot(observation, 8), true);
    assert.equal(shouldAttachScreenshot(observation, 8.01), false);
    assert.equal(shouldAttachScreenshot(observation, 16, 4), true);
    assert.equal(shouldAttachScreenshot(observation, 21), false);
  }
  for (const eventKind of ['idle_glance', 'enter_port', 'trade_complete', 'approach_building'] as const) {
    assert.equal(shouldAttachScreenshot(frame({ eventKind, timestampSec: 80 }), 0), false);
  }
});

test('per-speaker memory is an immutable twelve-entry window and telemetry keeps a bounded recent sample', () => {
  const empty = createEmptyAiState();
  assert.equal(empty.version, 1);
  assert.equal(speakerKey(mate), 'mate:mate-inacio');
  assert.equal(speakerKey(npc), 'npc:market-keeper');
  assert.equal(speakerKey(director), 'director');
  let state = recordMemoryEntry(empty, npc, { seq: 1, gameDay: 1, role: 'ai', text: '看看潮水。' });
  for (let seq = 0; seq < 20; seq++) state = recordMemoryEntry(state, mate, { seq, gameDay: 1, role: 'player', text: String(seq) });
  assert.deepEqual(empty.memoryBySpeaker, {});
  assert.deepEqual(state.memoryBySpeaker[speakerKey(mate)].map(({ seq }) => seq), Array.from({ length: 12 }, (_, i) => i + 8));
  assert.equal(state.memoryBySpeaker[speakerKey(npc)].length, 1);
  const buffer = new TelemetryBuffer();
  for (let seq = 0; seq <= 70; seq++) buffer.recordFrame(frame({ seq }));
  assert.equal(buffer.getRecentFrames().length, 64);
  assert.deepEqual(buffer.getRecentFrames(3).map(({ seq }) => seq), [68, 69, 70]);
  assert.deepEqual(buffer.getRecentFrames(0), []);
});

test('response text, emotions, quick replies and effect counts are clamped and modern terms are removed', () => {
  const raw = asResponse({
    ...response(), emotion: 'laughing', bubbleText: '帆'.repeat(100),
    replyText: '<b>作为AI语言模型</b>，我在互联网查过。' + '潮'.repeat(300),
    quickReplies: ['去码头', '先看潮', '问商情', '这条超额'],
    effects: [
      { type: 'bubble', speaker: mate, text: '桅'.repeat(80), emotion: 'angry', durationSec: 500 },
      { type: 'dialogue', speaker: npc, text: '等'.repeat(300), emotion: 'confident', quickReplies: ['一', '二', '三', '四'] },
      { type: 'npc_direct', directive: { npcId: npc.npcId, kind: 'look', durationSec: 500, speechBubble: '港'.repeat(60) } },
      { type: 'grant_hint_coin', amount: 50 },
    ],
  });
  const checked = validateAndSanitizeAiResponse(raw, { observation: frame({ hero: { nearbyNpcs: [merchant] } }), aiState: createEmptyAiState() });
  const result = checked.response;
  assert.equal(result.emotion, 'neutral');
  assert.equal(result.bubbleText?.length, 48);
  assert.equal(result.replyText.length, 240);
  assert.doesNotMatch(result.replyText, /AI|互联网|</u);
  assert.equal(result.quickReplies?.length, 3);
  assert.equal(result.effects.length, 3);
  const [bubble, dialogue, directed] = result.effects;
  assert.ok(bubble.type === 'bubble' && dialogue.type === 'dialogue' && directed.type === 'npc_direct');
  assert.equal(bubble.text.length, 48);
  assert.equal(bubble.emotion, 'neutral');
  assert.equal(bubble.durationSec, 18);
  assert.equal(dialogue.text.length, 240);
  assert.equal(dialogue.emotion, 'confident');
  assert.equal(dialogue.quickReplies?.length, 3);
  assert.equal(directed.directive.durationSec, 18);
  assert.equal(directed.directive.speechBubble?.length, 48);
  assert.ok(checked.rejectedReasons.length > 0);
  const blank = validateAndSanitizeAiResponse(asResponse({ replyText: '手机', effects: null }), {
    observation: frame(), aiState: createEmptyAiState(),
  });
  assert.ok(blank.response.replyText.trim());
  assert.doesNotMatch(blank.response.replyText, /手机/u);
});

test('structurally invalid effects, unknown NPC targets, and out-of-catalog IDs are rejected', () => {
  const context = { observation: frame({ hero: { focusedNpc: merchant } }), aiState: createEmptyAiState() };
  const invalid = [
    { type: 'npc_direct', directive: { npcId: 'unseen', kind: 'wave', durationSec: 3 } },
    { type: 'npc_direct', directive: { npcId: npc.npcId, kind: 'teleport', durationSec: 3 } },
    { type: 'npc_direct', directive: { npcId: npc.npcId, kind: 'guide-to-building', targetBuildingKind: 'castle', durationSec: 3 } },
    { type: 'npc_direct', directive: { npcId: npc.npcId, kind: 'guide-to-building', durationSec: 3 } },
    { type: 'adjust_loyalty', mateId: 'mate-not-here', delta: 1 },
    { type: 'adjust_loyalty', mateId: 'mate-yusuf', delta: 1 },
    { type: 'adjust_loyalty', mateId: mate.mateId, delta: NaN },
    { type: 'grant_hint_coin', amount: Infinity },
    { type: 'emit_sea_rumor', portId: 'porto', goodId: 'wine', expectedMultiplier: 1.1, durationDays: 4, trend: 'surge', rumorZh: '风闻。' },
    { type: 'emit_sea_rumor', portId: 'lisbon', goodId: 'unknown-goods', expectedMultiplier: 1.1, durationDays: 4, trend: 'surge', rumorZh: '风闻。' },
    { type: 'issue_micro_quest', quest: { ...quest(), targetGoodId: 'unknown-goods' } },
    { type: 'issue_micro_quest', quest: { ...quest(), targetPortId: 'porto' } },
    { type: 'issue_micro_quest', quest: { ...quest(), targetBuildingKind: 'castle' } },
    { type: 'write_coins_directly', value: 9999 },
    null,
  ];
  for (const effect of invalid) {
    const result = validateAndSanitizeAiResponse(asResponse({ ...response(), effects: [effect] }), context);
    assert.deepEqual(result.response.effects, [], JSON.stringify(effect));
    assert.ok(result.rejectedReasons.length > 0);
  }
});

test('presentation effects are returned separately, using known NPC targets and positive directive durations', () => {
  const play = createInitialPlayState();
  const journal = createJournal();
  const aiState = createEmptyAiState();
  const raw = response([
    { type: 'bubble', speaker: mate, text: '准备看潮。', durationSec: 4, emotion: 'neutral' },
    { type: 'dialogue', speaker: npc, text: '先往前走。', emotion: 'confident' },
    { type: 'npc_direct', directive: { npcId: npc.npcId, kind: 'guide-to-building', targetBuildingKind: 'market', durationSec: -1 } },
  ]);
  const result = applyAiEffectsToState({ play, journal, aiState, response: raw, currentDay: 10, observation: frame({ hero: { focusedNpc: merchant } }) });
  assert.equal(result.play, play);
  assert.equal(result.journal, journal);
  assert.equal(result.aiState, aiState);
  assert.equal(result.bubbles[0].text, '准备看潮。');
  assert.equal(result.dialogues[0].text, '先往前走。');
  assert.equal(result.directives[0].targetBuildingKind, 'market');
  assert.ok(result.directives[0].durationSec > 0 && result.directives[0].durationSec <= 18);
  assert.equal(result.appliedEffects.length, 3);
});

test('loyalty clamps each effect and the signed daily budget in both directions', () => {
  for (const direction of [1, -1]) {
    const subject = (delta: number): AiEffect => ({ type: 'adjust_loyalty', mateId: mate.mateId, delta, reasonZh: '一同出海。' });
    const checked = validateAndSanitizeAiResponse(response([subject(direction * 999), subject(direction * 5), subject(direction)]),
      { observation: frame(), aiState: createEmptyAiState() });
    assert.deepEqual(checked.response.effects.map((effect) => effect.type === 'adjust_loyalty' && effect.delta),
      [direction * 3, direction * 3]);
    assert.ok(checked.rejectedReasons.length >= 2);
    const partlyUsed = { ...createEmptyAiState(), loyaltyDeltaByDay: { '10': direction * 5 } };
    const partial = validateAndSanitizeAiResponse(response([subject(direction * 5), subject(direction)]),
      { observation: frame(), aiState: partlyUsed });
    assert.deepEqual(partial.response.effects, [subject(direction)]);
  }
});

test('applied loyalty preserves recruitment and 0–100 bounds and counts only the amount actually changed', () => {
  let play = recruit(createInitialPlayState(), mate.mateId, 'lisbon');
  play = recruit(play, 'mate-yusuf', 'ceuta');
  play.officers[mate.mateId].loyalty = 98;
  const journal = createJournal();
  const aiState = createEmptyAiState();
  const change = (mateId: 'mate-inacio' | 'mate-yusuf', delta: number): AiEffect => ({ type: 'adjust_loyalty', mateId, delta, reasonZh: '帮忙搬货。' });
  const applied = applyAiEffectsToState({ play, journal, aiState, currentDay: 10, response: response([
    change(mate.mateId, 15), change('mate-yusuf', 3),
  ]) });
  assert.equal(applied.play.officers[mate.mateId].loyalty, 100);
  assert.equal(applied.play.officers['mate-yusuf'].loyalty, 73);
  assert.equal(applied.aiState.loyaltyDeltaByDay['10'], 5);
  assert.equal(play.officers[mate.mateId].loyalty, 98);
  assert.deepEqual(aiState.loyaltyDeltaByDay, {});
  const sameDay = applyAiEffectsToState({ ...applied, currentDay: 10, response: response([change('mate-yusuf', 3), change('mate-yusuf', 3)]) });
  assert.equal(sameDay.play.officers['mate-yusuf'].loyalty, 74);
  assert.equal(sameDay.aiState.loyaltyDeltaByDay['10'], 6);
  const nextDay = applyAiEffectsToState({ ...sameDay, currentDay: 11, response: response([change('mate-yusuf', -3)]) });
  assert.equal(nextDay.aiState.loyaltyDeltaByDay['11'], -3);
  assert.equal(nextDay.play.officers['mate-yusuf'].loyalty, 71);
  const absent = applyAiEffectsToState({ play: createInitialPlayState(), journal, aiState, currentDay: 10, response: response([change(mate.mateId, 1)]) });
  assert.deepEqual(absent.appliedEffects, []);
  const floor = structuredClone(play);
  floor.officers[mate.mateId].loyalty = 0;
  const mixed = applyAiEffectsToState({
    play: floor, journal, aiState: { ...aiState, loyaltyDeltaByDay: { '10': 5 } }, currentDay: 10,
    response: response([change(mate.mateId, -3), change('mate-yusuf', 3), change('mate-yusuf', 1)]),
  });
  assert.equal(mixed.aiState.loyaltyDeltaByDay['10'], 6);
  assert.equal(mixed.play.officers['mate-yusuf'].loyalty, 71);
});

test('hint coins share a three-day cooldown, cap at 99, and an unsuccessful grant leaves the cooldown empty', () => {
  const play = createInitialPlayState();
  const aiState = createEmptyAiState();
  const coin = { type: 'grant_hint_coin', amount: 50, reasonZh: '记下一条线索。' } as const;
  const granted = applyAiEffectsToState({ play, journal: createJournal(0), aiState, response: response([coin, coin]), currentDay: 10 });
  assert.equal(granted.journal.hintCoins, 1);
  assert.equal(granted.aiState.lastHintCoinDay, 10);
  assert.equal(granted.appliedEffects.length, 1);
  assert.ok(granted.rejectedReasons.length > 0);
  const early = applyAiEffectsToState({ ...granted, response: response([coin]), currentDay: 12 });
  assert.equal(early.journal.hintCoins, 1);
  const ready = applyAiEffectsToState({ ...early, response: response([coin]), currentDay: 13 });
  assert.equal(ready.journal.hintCoins, 2);
  const full = applyAiEffectsToState({ play, journal: createJournal(MAX_HINT_COINS), aiState, response: response([coin]), currentDay: 10 });
  assert.equal(full.journal.hintCoins, MAX_HINT_COINS);
  assert.equal(full.aiState.lastHintCoinDay, null);
  assert.deepEqual(full.appliedEffects, []);
});

test('valid rumors are clipped, upserted in the real sea rumor feed, and never change quotes directly', () => {
  const play = createInitialPlayState();
  const journal = createJournal();
  const aiState = createEmptyAiState();
  const rumor = {
    type: 'emit_sea_rumor', portId: 'lisbon', goodId: 'wine', trend: 'surge',
    expectedMultiplier: 5, durationDays: 60, rumorZh: '有一批酒尚未到港。',
  } as const;
  const applied = applyAiEffectsToState({ play, journal, aiState, currentDay: 10, response: response([rumor]) });
  const [entry] = getActiveSeaTradeRumors(applied.play, 19, 'lisbon');
  assert.equal(entry.fleetId, 'ai-director');
  assert.equal(entry.expectedMultiplier, 1.38);
  assert.equal(entry.expiresDay, 19);
  assert.deepEqual(getActiveSeaTradeRumors(applied.play, 20), []);
  assert.match(applied.play.log.at(-1)!.text, /一批酒/u);
  assert.deepEqual(play.seaTradeRumors, []);
  assert.deepEqual(previewTradeQuote(applied.play, 'lisbon', 'wine', 'buy', 1, 10), previewTradeQuote(play, 'lisbon', 'wine', 'buy', 1, 10));
  const repeat = applyAiEffectsToState({ ...applied, currentDay: 10, response: response([rumor]) });
  assert.equal(repeat.play, applied.play);
  assert.deepEqual(repeat.appliedEffects, []);
  const low = applyAiEffectsToState({
    ...applied, currentDay: 11, response: response([{ ...rumor, trend: 'glut', expectedMultiplier: 0, durationDays: -2 }]),
  });
  const [replacement] = getActiveSeaTradeRumors(low.play, 11);
  assert.equal(replacement.expectedMultiplier, 0.72);
  assert.equal(replacement.expiresDay, 11);
  assert.equal(low.play.seaTradeRumors?.length, 1);
});

test('quest guardrails rebase dates, clamp rewards, and enforce the two-slot budget across one response', () => {
  const play = createInitialPlayState();
  const journal = createJournal();
  const aiState = createEmptyAiState();
  const raw = response(['a', 'b', 'c'].map((id): AiEffect => ({
    type: 'issue_micro_quest', quest: quest({ id, issuedDay: 999, expiresDay: 5000, rewardGold: 99999, rewardFame: 999 }),
  })));
  const applied = applyAiEffectsToState({ play, journal, aiState, currentDay: 10, response: raw });
  const queued = getActiveMicroQuests(applied.aiState);
  assert.deepEqual(queued.map(({ id }) => id), ['a', 'b']);
  assert.deepEqual(queued.map(({ rewardGold, rewardFame, issuedDay, expiresDay, progress }) =>
    [rewardGold, rewardFame, issuedDay, expiresDay, progress]), [[350, 15, 10, 23, 0], [350, 15, 10, 23, 0]]);
  assert.equal(applied.appliedEffects.length, 2);
  assert.ok(applied.rejectedReasons.length > 0);
  assert.equal(issueMicroQuest(applied.aiState, quest({ id: ' a ' })).issued, null);
  assert.equal(issueMicroQuest(aiState, quest({ rewardGold: 351 })).issued, null);
  assert.equal(issueMicroQuest(aiState, quest({ expiresDay: 24 })).issued, null);
  assert.deepEqual(aiState.microQuests, []);
  assert.equal(applied.play, play);
});

test('visiting the right local building completes once and expiry takes precedence over the target', () => {
  const play = createInitialPlayState();
  const aiState = issue(createEmptyAiState(), quest());
  const building = { id: 'tavern-1', kind: 'tavern', distance: 4.5 } as const;
  const before = advanceMicroQuests({ aiState, play, observation: frame({ gameDay: 9, hero: { nearbyBuilding: building } }) });
  assert.deepEqual(before.completed, []);
  assert.equal(before.aiState, aiState);
  const far = advanceMicroQuests({ aiState, play, observation: frame({ hero: { nearbyBuilding: { ...building, distance: 4.51 } } }) });
  assert.deepEqual(far.completed, []);
  const completion = advanceMicroQuests({ aiState, play, observation: frame({ gameDay: 13, hero: { nearbyBuilding: building } }) });
  assert.equal(completion.completed[0].status, 'completed');
  assert.equal(completion.completed[0].progress, 1);
  assert.equal(completion.play.gold, 1560);
  assert.equal(completion.play.fame.adventure, 3);
  assert.match(completion.play.log.at(-1)!.text, /打听船讯/u);
  assert.equal(play.gold, 1500);
  assert.equal(aiState.microQuests[0].status, 'active');
  const replay = advanceMicroQuests({ ...completion, observation: frame({ gameDay: 13, hero: { nearbyBuilding: building } }) });
  assert.equal(replay.play, completion.play);
  assert.deepEqual(replay.completed, []);
  const expired = advanceMicroQuests({ aiState, play, observation: frame({ gameDay: 14, hero: { nearbyBuilding: building } }) });
  assert.equal(expired.expired[0].status, 'expired');
  assert.equal(expired.play, play);
  assert.equal(getActiveMicroQuests(expired.aiState).length, 0);
});

test('NPC talk, a port call and a rumor approach advance their separate targets', () => {
  const play = createInitialPlayState();
  const talk = issue(createEmptyAiState(), quest({ kind: 'talk_npc', targetBuildingKind: undefined, targetNpcArchetype: 'merchant' }));
  const wrong = advanceMicroQuests({ play, aiState: talk, observation: frame({ portId: 'ceuta', hero: { focusedNpc: merchant } }) });
  assert.deepEqual(wrong.completed, []);
  const atTalk = advanceMicroQuests({ play, aiState: talk, observation: frame({ eventKind: 'player_chat', hero: { nearbyNpcs: [merchant] } }) });
  assert.equal(atTalk.completed.length, 1);

  const sail = issue(createEmptyAiState(), quest({ id: 'sail', kind: 'sail_to_port', targetBuildingKind: undefined, targetPortId: 'ceuta' }));
  const inspect = issue(sail, quest({ id: 'look', kind: 'inspect_rumor', targetBuildingKind: undefined, targetPortId: 'ceuta' }));
  const offshore = advanceMicroQuests({ play, aiState: inspect, observation: frame({
    scene: 'sea', portId: null, sea: { hazard: 'clear', windKnots: 2, speedKnots: 3, headingDeg: 45, nearestPortId: 'ceuta', nearestPortNm: 20 },
  }) });
  assert.deepEqual(offshore.completed.map(({ id }) => id), ['look']);
  assert.deepEqual(getActiveMicroQuests(offshore.aiState).map(({ id }) => id), ['sail']);
  const arrived = advanceMicroQuests({ ...offshore, observation: frame({ portId: 'ceuta', eventKind: 'enter_port' }) });
  assert.deepEqual(arrived.completed.map(({ id }) => id), ['sail']);
});

test('delivery consumes cargo once even when two open quests ask for the same lot', () => {
  const play = createInitialPlayState();
  play.ship.cargo.wine = 1;
  const delivery = quest({ id: 'wine-a', kind: 'deliver_good', targetBuildingKind: undefined, targetGoodId: 'wine', targetQty: 2 });
  const aiState = issue(issue(createEmptyAiState(), delivery), { ...delivery, id: 'wine-b' });
  const partial = advanceMicroQuests({ aiState, play, observation: frame() });
  assert.deepEqual(getActiveMicroQuests(partial.aiState).map(({ progress, goal }) => [progress, goal]), [[1, 2], [1, 2]]);
  assert.equal(partial.play, play);
  const loaded = structuredClone(partial.play);
  loaded.ship.cargo.wine = 2;
  const result = advanceMicroQuests({ aiState: partial.aiState, play: loaded, observation: frame() });
  assert.deepEqual(result.completed.map(({ id }) => id), ['wine-a']);
  assert.equal(result.play.ship.cargo.wine, undefined);
  assert.equal(result.play.fleet[0].cargo.wine, undefined);
  assert.equal(loaded.ship.cargo.wine, 2);
  assert.equal(result.play.gold, 1560);
  assert.equal(result.play.fame.trade, 3);
  assert.equal(getActiveMicroQuests(result.aiState)[0].progress, 0);
});

test('offline NPC replies are deterministic and produce valid guide actions for harbor facilities', () => {
  const observation = frame({ eventKind: 'player_chat', hero: { focusedNpc: merchant }, period: 'dusk' });
  for (const [question, kind] of [
    ['酒馆在哪？', 'tavern'], ['交易所', 'market'], ['总督府怎么走', 'palace'], ['教堂在哪里', 'temple'], ['请带我去船厂', 'shipyard'],
  ] as const) {
    const req = request(npc, observation, question);
    const reply = generateFallbackAiResponse(req, 19);
    assert.deepEqual(generateFallbackAiResponse(req, 19), reply);
    const directive = reply.effects.find((effect) => effect.type === 'npc_direct')?.directive;
    assert.equal(directive?.kind, 'guide-to-building');
    assert.equal(directive.targetBuildingKind, kind);
    assert.equal(directive.npcId, npc.npcId);
    assert.equal(reply.usedVision, false);
    assert.deepEqual(validateAndSanitizeAiResponse(reply, { observation, aiState: createEmptyAiState() }).rejectedReasons, []);
  }
  const price = generateFallbackAiResponse(request(npc, observation, '交易所的酒价如何？'));
  assert.equal(price.effects.find((effect) => effect.type === 'npc_direct')?.directive.kind, 'look');
  assert.match(price.replyText, /秤/u);
});

test('offline companions react to urgent stores and use the recruited crew night-watch corpus', () => {
  const danger = frame({
    scene: 'sea', portId: null, eventKind: 'sea_hazard', summary: { waterDays: 1, foodDays: 5 },
  });
  const distressed = generateFallbackAiResponse(request(mate, danger, '开船吧'));
  assert.match(distressed.replyText, /淡水/u);
  assert.equal(distressed.emotion, 'sweat');
  const night = frame({
    scene: 'sea', portId: null, period: 'night', summary: { recruitedMateIds: MATE_IDS },
    sea: { hazard: 'clear', windKnots: 3, speedKnots: 3, headingDeg: 90 },
  });
  const voiced = generateFallbackAiResponse(request(mate, night, '讲讲值更夜话'), 11);
  assert.ok(SEA_WATCH_BANTER.some(({ lines }) => lines.some((line) => line.speakerId === mate.mateId && line.text === voiced.replyText)));
  assert.doesNotMatch(voiced.replyText, /AI|互联网|魔法阵|手机/u);
  assert.ok(voiced.replyText.length <= LIMITS.maxReplyChars && (voiced.bubbleText?.length ?? 0) <= LIMITS.maxBubbleChars);
});

test('the offline director issues small legal offers, respects memory cooldown and chooses catalog rumors when slots are full', () => {
  const observation = frame({ eventKind: 'director_pulse' });
  const req = request(director, observation, '找一桩委托');
  const generated = generateFallbackAiResponse(req, 123);
  assert.deepEqual(generateFallbackAiResponse({ ...req, observation: { ...observation, seq: 9 } }, 123).effects, generated.effects);
  assert.equal(generated.effects[0]?.type, 'issue_micro_quest');
  const guarded = validateAndSanitizeAiResponse(generated, { observation, aiState: createEmptyAiState() });
  assert.deepEqual(guarded.rejectedReasons, []);
  assert.equal(guarded.response.effects.length, 1);
  const previous = [{ seq: 1, gameDay: 10, role: 'ai', text: generated.replyText, eventKind: 'director_pulse' }] as const;
  assert.deepEqual(generateFallbackAiResponse({ ...req, memory: previous }, 123).effects, []);
  const full = generateFallbackAiResponse({
    ...req, observation: { ...observation, summary: { ...observation.summary, activeMicroQuestCount: 2 } },
  }, 123);
  const rumor = full.effects[0];
  assert.ok(rumor?.type === 'emit_sea_rumor');
  assert.ok(PUZZLE_PORT_IDS.includes(rumor.portId) && GOODS_BY_ID.has(rumor.goodId));
  assert.ok(rumor.expectedMultiplier >= LIMITS.minRumorMultiplier && rumor.expectedMultiplier <= LIMITS.maxRumorMultiplier);
});

test('the four core modules have no prohibited runtime dependencies, ambient randomness or time', () => {
  for (const name of ['telemetry', 'guardrails', 'microQuests', 'fallbackBrain']) {
    const source = readFileSync(new URL(`../src/ai/${name}.ts`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /\b(?:Math\s*\.\s*random|Date\s*\.\s*now|window|document|HTMLElement|HTMLCanvasElement|WebGL)\b/u, name);
    assert.doesNotMatch(source, /(?:from\s*|import\s*)['"](?:node:|three(?:['"/])|fs(?:['"/])|path(?:['"/]))/u, name);
    assert.doesNotMatch(source, /\b(?:fetch|XMLHttpRequest|WebSocket)\s*\(/u, name);
  }
});
