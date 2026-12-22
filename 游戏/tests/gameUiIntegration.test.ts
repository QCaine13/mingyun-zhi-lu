import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { parsePort } from '../src/port/format.ts';
import { NpcSim } from '../src/npc/sim.ts';
import { syncPropRegistry } from '../tools/contentFiles.ts';
import {
  AI_GUARDRAIL_LIMITS,
  AiDirectorEngine,
  AiProviderClient,
  createEmptyAiState,
  issueMicroQuest,
  type ObservationFrame,
} from '../src/ai/index.ts';
import { loadWorld } from '../tools/world/load.ts';
import { Voyage } from '../src/sail/voyage.ts';
import { createAiFleetSimulation, serializeAiFleets } from '../src/sail/aiFleets.ts';
import { createEncounterTracker } from '../src/sail/encounters.ts';
import { createInitialPlayState } from '../src/play/playerState.ts';
import { restoreSeaEcosystemBundle, SEA_BUNDLE_VERSION, serializeSeaEcosystemBundle } from '../src/play/seaBridge.ts';
import {
  appendReplayStep,
  buildCaptainDuelFromPlayState,
  createBattleFromSeaEncounter,
  createNavalReplayLog,
  replayNavalBattle,
  restoreCaptainDuel,
  restoreNavalBattle,
  serializeCaptainDuel,
  serializeNavalBattle,
  stepNavalBattle,
  type NavalCommand,
} from '../src/combat/index.ts';
import {
  addClue,
  applyDebateOutcomeToPlayState,
  CASE_LISBON_CEUTA_SALT,
  createJournal,
  createPuzzleProgress,
  currentStatement,
  listAllPuzzleTriggers,
  listPortPuzzleTriggers,
  presentEvidence,
  pressStatement,
  startDebate,
  stepStatement,
  syncUnlockedMatesToPlayState,
} from '../src/puzzle/index.ts';
import {
  GAME_SAVE_VERSION,
  parseSave,
  restoreAiFromSave,
  restorePuzzleFromSave,
  serializeSave,
  type GameSaveV3,
  type PuzzleSaveData,
} from '../src/game/save.ts';
import {
  expressionOffset,
  normalizePortraitKey,
  renderExpressionAvatarHtml,
  renderMarketSparklineSvg,
  renderOfficerSpriteBadgeHtml,
  renderPortraitCardHtml,
  renderQteBarHtml,
  SCALING_TIER_ZH,
} from '../src/game/uiTheme.ts';

test('GameSaveV3 roundtrips optional puzzle and seaEcosystem snapshots', () => {
  const { world } = loadWorld();
  const v = Voyage.create(world, { seed: 9, port: 'lisbon' });
  const fleets = createAiFleetSimulation(world, { seed: 9, startClock: v.clock });
  const save: GameSaveV3 = {
    version: GAME_SAVE_VERSION,
    savedAt: '1550-03-16T08:00:00Z',
    voyage: v.snapshot(),
    play: createInitialPlayState(9),
    puzzle: {
      journal: { ...createJournal(6), clueIds: ['clue-berth-register'] },
      solvedPuzzleIds: ['lb-01-lagos-noon-sun'],
      solvedDebateIds: [],
      solvedExpeditionIds: ['exp-carthage-cistern'],
    },
    seaEcosystem: {
      aiFleets: serializeAiFleets(fleets),
      encounters: createEncounterTracker(),
    },
    ui: { fixedDay: true },
  };

  const parsed = parseSave(serializeSave(save));
  assert.deepEqual(parsed.puzzle, save.puzzle);
  assert.equal(parsed.seaEcosystem?.aiFleets?.fleets.length, fleets.fleets.length);

  // Malformed puzzle shape must fail validation cleanly
  const bad = JSON.parse(serializeSave(save)) as Record<string, unknown>;
  bad.puzzle = { invalid: true };
  assert.throws(() => parseSave(JSON.stringify(bad)), /Malformed save data/);
});

test('uiTheme maps D22 portraits/expressions and renders SVG sparklines & QTE bars without DOM', () => {
  assert.equal(normalizePortraitKey('hero-qsir'), 'qsir');
  assert.equal(normalizePortraitKey('mate-tariq'), 'mate-tariq');

  assert.equal(expressionOffset('neutral'), '0% 0%');
  assert.equal(expressionOffset('confident'), '100% 0%');
  assert.equal(expressionOffset('determined'), '100% 0%');
  assert.equal(expressionOffset('shocked'), '0% 100%');
  assert.equal(expressionOffset('surprised'), '0% 100%');
  assert.equal(expressionOffset('sweat'), '100% 100%');
  assert.equal(expressionOffset('worried'), '100% 100%');

  const knownPortrait = renderPortraitCardHtml('mate-beatriz', '碧翠丝');
  assert.ok(knownPortrait.includes('/portraits/mate-beatriz-portrait.png'));

  const npcEmblem = renderPortraitCardHtml('npc-duarte-lobo', '杜阿尔特');
  assert.ok(!npcEmblem.includes('<img'), 'unknown NPC should fall back to inline emblem rather than 404 img');
  assert.ok(npcEmblem.includes('杜'));

  const exprHtml = renderExpressionAvatarHtml('mate-yusuf', 'shocked', '优素福');
  assert.ok(exprHtml.includes('/portraits/mate-yusuf-expressions.png'));
  assert.ok(exprHtml.includes('0% 100%'));

  const svg = renderMarketSparklineSvg(
    [
      { day: 0, reference: 100 },
      { day: 1, reference: 112 },
      { day: 2, reference: 118 },
    ],
    118,
  );
  assert.ok(svg.includes('<svg') && svg.includes('<polyline') && svg.includes('118%'));

  const qte = renderQteBarHtml({
    label: '敌炮齐射规避',
    kind: 'counter',
    difficulty: 'captain',
    cursor: 0.45,
    greenStart: 0.25,
    greenEnd: 0.7,
    perfectStart: 0.42,
    perfectEnd: 0.56,
    acceptKeys: ['left', 'right'],
    remainingSec: 1.2,
    timeLimitSec: 3.5,
  });
  assert.ok(qte.includes('船长荣耀') && qte.includes('data-key="left"') && qte.includes('data-key="right"'));
});

test('GameSaveV3 canonical PuzzleProgressSnapshot, SeaEcosystemBundle, and legacy puzzle restore', () => {
  const { world } = loadWorld();
  const v = Voyage.create(world, { seed: 12, port: 'lisbon' });
  const fleets = createAiFleetSimulation(world, { seed: 12, startClock: v.clock });
  const progress = createPuzzleProgress(7);
  progress.journal = addClue(progress.journal, 'clue-berth-register');
  progress.solvedPuzzleIds.push('lb-01-lagos-noon-sun');
  progress.unlockedMateIds.push('mate-beatriz');
  progress.claimedRewardIds.push('puzzle:lb-01-lagos-noon-sun');

  const bundle = serializeSeaEcosystemBundle(fleets, createEncounterTracker());
  const save: GameSaveV3 = {
    version: GAME_SAVE_VERSION,
    savedAt: '1550-03-17T09:00:00Z',
    voyage: v.snapshot(),
    play: createInitialPlayState(12),
    puzzle: progress,
    seaEcosystem: bundle,
  };

  const parsed = parseSave(serializeSave(save));
  assert.deepEqual(parsed.puzzle, progress);
  assert.equal(parsed.seaEcosystem?.version, SEA_BUNDLE_VERSION);
  const restoredBundle = restoreSeaEcosystemBundle(world, parsed.seaEcosystem);
  assert.equal(restoredBundle.sim?.fleets.length, fleets.fleets.length);

  const normalized = restorePuzzleFromSave(parsed.puzzle);
  assert.deepEqual(normalized, progress);

  const legacyPuzzle: PuzzleSaveData = {
    journal: { ...createJournal(4), clueIds: ['clue-salt-manifest'] },
    solvedPuzzleIds: ['lb-02-ballast-stones'],
    solvedDebateIds: ['case-01-lisbon-ceuta-salt'],
    solvedExpeditionIds: ['exp-carthage-cistern'],
  };
  const migrated = restorePuzzleFromSave(legacyPuzzle);
  assert.equal(migrated.version, 1);
  assert.ok(migrated.journal.clueIds.includes('clue-salt-manifest'));
  assert.deepEqual(migrated.solvedPuzzleIds, ['lb-02-ballast-stones']);
  assert.deepEqual(migrated.solvedDebateCaseIds, ['case-01-lisbon-ceuta-salt']);
  assert.deepEqual(migrated.clearedExpeditionIds, ['exp-carthage-cistern']);
});

test('GameSaveV3 validates and persists activeCombat naval and duel snapshots', () => {
  const { world } = loadWorld();
  const v = Voyage.create(world, { seed: 21, port: 'lisbon' });
  const fleets = createAiFleetSimulation(world, { seed: 21, startClock: v.clock });
  const corsair = fleets.fleets.find((f) => f.role === 'corsair-raider') ?? fleets.fleets[0]!;
  const play = createInitialPlayState(21);
  const enc = createBattleFromSeaEncounter({
    playState: play,
    aiFleet: corsair,
    windFromDeg: 310,
    windForce: 4,
    seed: 21,
  });
  const pausedBattle = stepNavalBattle(enc.battle, 0, [{ type: 'timeScale', value: 0 }]);

  const navalSave: GameSaveV3 = {
    version: GAME_SAVE_VERSION,
    savedAt: '1550-03-18T12:00:00Z',
    voyage: v.snapshot(),
    play,
    activeCombat: {
      kind: 'naval',
      snapshot: serializeNavalBattle(pausedBattle),
      enemyName: corsair.nameZh,
      aiFleetId: enc.aiFleetId,
      scalingTier: enc.scalingTier,
      enemyCaptain: enc.enemyCaptain,
    },
  };
  const parsedNaval = parseSave(serializeSave(navalSave));
  assert.equal(parsedNaval.activeCombat?.kind, 'naval');
  const restoredBattle = restoreNavalBattle(parsedNaval.activeCombat!.snapshot);
  assert.equal(restoredBattle.phase, pausedBattle.phase);
  assert.equal(restoredBattle.timeScale, 0);

  const duel = buildCaptainDuelFromPlayState(play, enc.enemyCaptain, { seed: 22 });
  const duelSave: GameSaveV3 = {
    version: GAME_SAVE_VERSION,
    savedAt: '1550-03-18T12:05:00Z',
    voyage: v.snapshot(),
    play,
    activeCombat: {
      kind: 'duel',
      snapshot: serializeCaptainDuel(duel),
      enemyName: enc.enemyCaptain.name,
      enemyPortraitKey: 'corsair',
    },
  };
  const parsedDuel = parseSave(serializeSave(duelSave));
  assert.equal(parsedDuel.activeCombat?.kind, 'duel');
  const restoredDuel = restoreCaptainDuel(parsedDuel.activeCombat!.snapshot);
  assert.equal(restoredDuel.phase, duel.phase);

  const corrupt = JSON.parse(serializeSave(navalSave)) as Record<string, unknown>;
  (corrupt.activeCombat as Record<string, unknown>).snapshot = '{not-valid-snapshot';
  assert.throws(() => parseSave(JSON.stringify(corrupt)), /Malformed save data/);
});

test('uiTheme renders SCALING_TIER_ZH and T-044 officer sprite badges while suppressing unknown NPCs', () => {
  for (const tier of ['skirmish', 'raider', 'squadron', 'armada'] as const) {
    assert.ok(SCALING_TIER_ZH[tier].label.length > 0);
    assert.ok(SCALING_TIER_ZH[tier].badgeCls.startsWith('wf-badge'));
  }

  const qsirBadge = renderOfficerSpriteBadgeHtml('hero-qsir', 'Qsir', 48);
  assert.ok(qsirBadge.includes('qmx-sprite-badge') && qsirBadge.includes('/sprites/qsir.png'));

  const yusufBadge = renderOfficerSpriteBadgeHtml('mate-yusuf', '优素福', 44);
  assert.ok(yusufBadge.includes('qmx-sprite-badge') && yusufBadge.includes('/sprites/officers/mate-yusuf.png'));

  assert.equal(renderOfficerSpriteBadgeHtml('npc-duarte-lobo', '杜阿尔特'), '');
});

test('M-B3 replay & M-C3 playBridge + 10-port trigger directory smoke integration', () => {
  const { world } = loadWorld();
  const fleets = createAiFleetSimulation(world, { seed: 33 });
  const corsair = fleets.fleets.find((f) => f.role === 'corsair-raider') ?? fleets.fleets[0]!;
  const play = createInitialPlayState(33);
  const { battle } = createBattleFromSeaEncounter({
    playState: play,
    aiFleet: corsair,
    windFromDeg: 300,
    windForce: 4,
    seed: 33,
  });

  let sim = battle;
  let log = createNavalReplayLog(sim);
  const steerCmd: NavalCommand = { type: 'steer', heading: 90 };
  sim = stepNavalBattle(sim, 0, [steerCmd]);
  log = appendReplayStep(log, { dt: 0, commands: [steerCmd] });
  for (let i = 0; i < 6; i++) {
    sim = stepNavalBattle(sim, 0.1);
    log = appendReplayStep(log, { dt: 0.1 });
  }
  const serialized = serializeNavalBattle(sim);
  const restored = restoreNavalBattle(serialized);
  const replayed = replayNavalBattle(log);
  assert.equal(replayed.phase, restored.phase);
  assert.ok(Math.abs(replayed.elapsedSec - restored.elapsedSec) < 1e-6);

  let journal = createJournal(5);
  for (const cid of CASE_LISBON_CEUTA_SALT.requiredClueIds) journal = addClue(journal, cid);
  const started = startDebate(CASE_LISBON_CEUTA_SALT, journal);
  assert.ok(started.ok && started.state);
  let dState = started.state;
  for (let i = 0; i < 40 && dState.phase === 'testimony'; i++) {
    const stmt = currentStatement(dState, CASE_LISBON_CEUTA_SALT);
    const needsHidden = stmt.press.revealsStatementId && !dState.revealedIds.includes(stmt.press.revealsStatementId);
    const needsClue = stmt.press.unlocksClueId && !journal.clueIds.includes(stmt.press.unlocksClueId);
    if (needsHidden || needsClue) {
      const pressed = pressStatement(dState, CASE_LISBON_CEUTA_SALT, journal);
      dState = pressed.state;
      journal = pressed.journal;
    } else if (
      stmt.contradiction
      && !dState.brokenIds.includes(stmt.id)
      && journal.clueIds.includes(stmt.contradiction.clueId)
    ) {
      const objected = presentEvidence(dState, CASE_LISBON_CEUTA_SALT, journal, stmt.contradiction.clueId);
      dState = objected.state;
      journal = objected.journal;
    } else {
      dState = stepStatement(dState, CASE_LISBON_CEUTA_SALT, 1);
    }
  }
  assert.equal(dState.phase, 'solved');

  const progress0 = createPuzzleProgress(5);
  progress0.journal = journal;
  const first = applyDebateOutcomeToPlayState(play, progress0, CASE_LISBON_CEUTA_SALT, dState, 2);
  assert.equal(first.applied, true);
  assert.ok(first.progress.unlockedMateIds.includes('mate-yusuf'));
  assert.ok(Object.hasOwn(first.playState.officers, 'mate-yusuf'));

  // Re-settling an already solved debate must be idempotent
  const second = applyDebateOutcomeToPlayState(first.playState, first.progress, CASE_LISBON_CEUTA_SALT, dState, 3);
  assert.equal(second.applied, false);
  assert.equal(second.playState.fame.adventure, first.playState.fame.adventure);

  const synced = syncUnlockedMatesToPlayState(play, first.progress, 2);
  assert.equal(synced.ok, true);
  if (synced.ok) assert.ok(Object.hasOwn(synced.state.officers, 'mate-yusuf'));

  const lisbonDay = listPortPuzzleTriggers('lisbon', 'day', first.progress);
  assert.ok(lisbonDay.length > 0);
  const allTriggers = listAllPuzzleTriggers(first.progress);
  assert.equal(new Set(allTriggers.map((t) => t.portId)).size, 10);
});

test('GameSaveV3 roundtrips optional AiStateSnapshot and validates malformed payloads', () => {
  const { world } = loadWorld();
  const v = Voyage.create(world, { seed: 41, port: 'lisbon' });
  const ai = {
    ...createEmptyAiState(),
    loyaltyDeltaByDay: { '3': 2 },
    lastHintCoinDay: 3,
    memoryBySpeaker: {
      'mate:mate-inacio': [
        { seq: 1, gameDay: 3, role: 'player' as const, text: '风向如何？', eventKind: 'player_chat' as const },
        { seq: 1, gameDay: 3, role: 'ai' as const, text: '顺风六节，正宜起锚。', eventKind: 'player_chat' as const },
      ],
    },
    microQuests: [
      {
        id: 'mq-test-1',
        kind: 'visit_building' as const,
        titleZh: '探访拉古什酒馆',
        descriptionZh: '去拉古什酒馆听听近海风声。',
        issuer: { kind: 'director' as const },
        targetPortId: 'lagos' as const,
        targetBuildingKind: 'tavern' as const,
        rewardGold: 120,
        rewardFame: 5,
        issuedDay: 3,
        expiresDay: 10,
        status: 'active' as const,
        progress: 0,
        goal: 1,
      },
    ],
  };

  const save: GameSaveV3 = {
    version: GAME_SAVE_VERSION,
    savedAt: '1550-03-18T12:00:00Z',
    voyage: v.snapshot(),
    play: createInitialPlayState(41),
    ai,
  };

  const parsed = parseSave(serializeSave(save));
  assert.deepEqual(parsed.ai, ai);
  assert.equal(restoreAiFromSave(parsed.ai).microQuests[0]?.id, 'mq-test-1');
  assert.deepEqual(restoreAiFromSave(undefined), createEmptyAiState());

  const broken = JSON.parse(serializeSave(save)) as Record<string, unknown>;
  broken.ai = { version: 99, memoryBySpeaker: {}, microQuests: [], loyaltyDeltaByDay: {}, lastHintCoinDay: null };
  assert.throws(() => parseSave(JSON.stringify(broken)), /Malformed save data/);
});

test('M-E4 AiDirectorEngine integrates M-E1/M-E2/M-E3 with real NpcSim directives and micro-quest payouts', async () => {
  syncPropRegistry();
  const lagos = parsePort(readFileSync(new URL('../src/content/ports/lagos.json', import.meta.url), 'utf8'));
  const sim = NpcSim.create(lagos, { seed: 7, period: 'day' });
  sim.step(0.5);

  const presentNpc = sim.agents.find((a) => a.present && a.kind === 'person');
  assert.ok(presentNpc, 'expected at least one present person NPC in Lagos');

  const engine = new AiDirectorEngine({
    client: new AiProviderClient({ baseUrl: 'http://127.0.0.1:1', timeoutMs: 200 }),
    seed: 7,
  });

  let play = createInitialPlayState(7);
  let journal = createJournal(5);

  const baseFrame: ObservationFrame = {
    seq: 1,
    timestampSec: 10,
    gameDay: 2,
    scene: 'port',
    portId: 'lagos',
    period: 'day',
    eventKind: 'approach_npc',
    hero: {
      x: presentNpc.x + 1,
      z: presentNpc.z,
      facing: 'left',
      moving: false,
      idleSec: 2,
      focusedNpc: {
        id: presentNpc.id,
        archetype: presentNpc.archetype,
        x: presentNpc.x,
        z: presentNpc.z,
        distance: 1.0,
        action: presentNpc.action,
      },
      nearbyNpcs: [
        {
          id: presentNpc.id,
          archetype: presentNpc.archetype,
          x: presentNpc.x,
          z: presentNpc.z,
          distance: 1.0,
          action: presentNpc.action,
        },
      ],
    },
    summary: {
      gold: play.gold,
      fameAdventure: play.fame.adventure,
      fameTrade: play.fame.trade,
      hullRatio: 1,
      foodDays: 12,
      waterDays: 12,
      crewCount: play.ship.crew,
      activeMateId: 'mate-inacio',
      recruitedMateIds: ['mate-inacio'],
      activeMicroQuestCount: 0,
    },
  };

  const chatRes = await engine.chat({
    frame: baseFrame,
    play,
    journal,
    speaker: { kind: 'npc', npcId: presentNpc.id, archetype: presentNpc.archetype },
    playerMessage: '请问酒馆在哪里？',
    attachScreenshot: false,
    forceFallback: true,
  });

  assert.equal(chatRes.response.provider, 'fallback');
  assert.ok(chatRes.response.replyText.length > 0 && chatRes.response.replyText.length <= AI_GUARDRAIL_LIMITS.maxReplyChars);
  assert.ok(chatRes.directives.some((d) => d.kind === 'guide-to-building' && d.targetBuildingKind === 'tavern'));

  for (const d of chatRes.directives) {
    assert.equal(sim.setAgentDirective(d), true);
  }
  assert.ok(sim.getActiveDirectives().some((d) => d.npcId === presentNpc.id));
  sim.step(1.0, { x: presentNpc.x + 1, z: presentNpc.z });

  const dirObs = await engine.observe({
    frame: { ...baseFrame, seq: 2, timestampSec: 25, eventKind: 'director_pulse' },
    play: chatRes.play,
    journal: chatRes.journal,
    mode: 'director',
    speaker: { kind: 'director' },
    force: true,
    forceFallback: true,
  });
  assert.ok(dirObs !== null);
  assert.ok(dirObs.appliedEffects.length >= 1);
  play = dirObs.play;
  journal = dirObs.journal;

  // Reset AI quest state cleanly before verifying exact micro-quest payout accounting
  engine.restoreState(createEmptyAiState());
  const issued = issueMicroQuest(engine.getState(), {
    id: 'mq-lagos-tavern',
    kind: 'visit_building',
    titleZh: '走访酒馆',
    descriptionZh: '前往拉古什酒馆打探海况。',
    issuer: { kind: 'director' },
    targetPortId: 'lagos',
    targetBuildingKind: 'tavern',
    rewardGold: 150,
    rewardFame: 8,
    issuedDay: 2,
    expiresDay: 8,
    goal: 1,
  });
  assert.ok(issued.issued);
  engine.restoreState(issued.aiState);

  const goldBefore = play.gold;
  const fameBefore = play.fame.adventure;
  const tick = engine.tickMicroQuests(
    {
      ...baseFrame,
      seq: 3,
      timestampSec: 30,
      hero: {
        ...baseFrame.hero,
        nearbyBuilding: { id: 'b-tavern', kind: 'tavern', distance: 2.0 },
      },
    },
    play,
  );
  assert.equal(tick.completed.length, 1);
  assert.equal(tick.play.gold, goldBefore + 150);
  assert.equal(tick.play.fame.adventure, fameBefore + 8);
});
