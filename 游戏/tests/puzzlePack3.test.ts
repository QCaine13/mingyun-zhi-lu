import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DISCOVERIES } from '../src/play/catalog.ts';
import { equipItem, grantOfficerXp, recruitOfficer } from '../src/play/officers.ts';
import { createInitialPlayState, type PlayState } from '../src/play/playerState.ts';
import { getPortDevelopment } from '../src/play/ports.ts';
import type { PlayReduction } from '../src/play/reducer.ts';
import {
  CASE_RIBEIRA_SALT_SEAL as CASE3,
  CHART_TARGETS,
  CLUE_SITES,
  DEBATE_CASES,
  EXPEDITIONS,
  EXPEDITION_GIBRALTAR_VAULT as GIB,
  JOURNAL_CLUES,
  LAYTON_PUZZLES,
  PUZZLE_BRIDGE_TUNING,
  PUZZLE_PORT_IDS,
  applyDebateOutcomeToPlayState,
  applyExpeditionOutcomeToPlayState,
  collectSiteClue,
  createExpedition,
  createJournal,
  createPuzzleProgress,
  currentEscapeChallenge,
  currentStatement,
  debateView,
  interact,
  investigateSpot,
  judgeSequence,
  judgeTimingBar,
  listAllPuzzleTriggers,
  listPortPuzzleTriggers,
  movePlayer,
  presentEvidence,
  pressStatement,
  resolveEscapeStage,
  restorePuzzleProgress,
  retryDebate,
  serializePuzzleProgress,
  startDebate,
  stepStatement,
  type DebateState,
  type ExpDir,
  type ExpeditionState,
  type JournalState,
  type PuzzleProgressSnapshot,
  type QteDifficulty,
} from '../src/puzzle/index.ts';

const TEN_PORTS = ['lisbon', 'lagos', 'cadiz', 'ceuta', 'tunis', 'funchal', 'safi', 'las-palmas', 'angra', 'ribeira-grande'];

function portKinds(portId: string): Set<string> {
  const json = JSON.parse(readFileSync(new URL(`../src/content/ports/${portId}.json`, import.meta.url), 'utf8')) as { buildings?: { kind: string }[] };
  return new Set((json.buildings ?? []).map((b) => b.kind));
}

function ok(r: PlayReduction): PlayState {
  assert.ok(r.ok, r.ok ? '' : r.reason);
  return r.state;
}

// ---------------------------------------------------------------------------
// Totals
// ---------------------------------------------------------------------------

test('pack 3: totals are 3 cases, 3 ruins, 16 puzzles', () => {
  assert.equal(DEBATE_CASES.length, 3);
  assert.equal(EXPEDITIONS.length, 3);
  assert.equal(LAYTON_PUZZLES.length, 16);
  assert.equal(CHART_TARGETS.length, 3);
  assert.equal(new Set(JOURNAL_CLUES.map((c) => c.id)).size, JOURNAL_CLUES.length);
});

// ---------------------------------------------------------------------------
// Case #3
// ---------------------------------------------------------------------------

function cursorTo(state: DebateState, id: string): DebateState {
  let s = state;
  for (let i = 0; i < 10; i++) {
    if (currentStatement(s, CASE3).id === id) return s;
    s = stepStatement(s, CASE3, 1);
  }
  throw new Error(`statement ${id} not visible`);
}

/** set by the walkthrough test, reused by the PlayState test that follows it */
let solvedCase3: DebateState | undefined;

function collectCase3(): JournalState {
  let j = createJournal();
  assert.equal(investigateSpot(j, CASE3, 'spot-ribeira-tavern-seal', 'day').reason, 'wrong-period');
  assert.equal(investigateSpot(j, CASE3, 'spot-las-palmas-harbor-register', 'night').reason, 'wrong-period');
  for (const [spot, period] of [
    ['spot-ribeira-market-balance', 'day'],
    ['spot-ribeira-tavern-seal', 'night'],
    ['spot-las-palmas-shipyard-measure', 'day'],
    ['spot-las-palmas-harbor-register', 'dusk'],
  ] as const) {
    const r = investigateSpot(j, CASE3, spot, period);
    assert.ok(r.ok, spot);
    j = r.journal;
  }
  return j;
}

test('case #3: spots on real ribeira-grande / las-palmas buildings across day, dusk and night', () => {
  assert.deepEqual(new Set(CASE3.spots.map((s) => s.portId)), new Set(['ribeira-grande', 'las-palmas']));
  assert.deepEqual(new Set(CASE3.spots.map((s) => s.period)), new Set(['day', 'dusk', 'night']));
  for (const s of CASE3.spots) {
    if (s.buildingKind !== 'dock') assert.ok(portKinds(s.portId).has(s.buildingKind), `${s.id}: ${s.portId} has no ${s.buildingKind}`);
  }
  assert.ok(!portKinds('ribeira-grande').has('guild') && !portKinds('las-palmas').has('warehouse'), 'brief facts still hold');
  assert.equal(CASE3.rounds.length, 2);
  const n = CASE3.rounds.reduce((k, r) => k + r.statements.length, 0);
  assert.ok(n >= 6 && n <= 8);
  const emotions = new Set(['neutral', 'confident', 'shocked', 'sweat']);
  for (const r of CASE3.rounds) {
    for (const s of r.statements) assert.ok(emotions.has(s.emotion) && emotions.has(s.press.emotion), s.id);
    for (const s of r.statements.filter((x) => x.hidden)) assert.ok(r.statements.some((x) => x.press.revealsStatementId === s.id));
  }
  assert.equal(CASE3.rewards.unlocksMateId, 'mate-beatriz');
});

test('case #3: the unequal-arm balance evidence is arithmetically sound', () => {
  // swapping pans on an unequal-arm balance gives readings a and b; the true weight is √(a·b)
  const a = 121;
  const b = 100;
  assert.equal(Math.sqrt(a * b), 110);
  const text = JOURNAL_CLUES.find((c) => c.id === 'clue-unequal-balance')!.zh;
  assert.ok(text.includes(String(a)) && text.includes(String(b)) && text.includes('110'));
});

test('case #3: blunder to zero credibility, retry, then press & present to a verdict', () => {
  const j = collectCase3();
  assert.equal(startDebate(CASE3, createJournal()).ok, false);
  let s = startDebate(CASE3, j).state!;
  // round 1 cleared
  s = presentEvidence(cursorTo(s, 'c3-r1-s1-balance'), CASE3, j, 'clue-unequal-balance').state;
  assert.equal(debateView(s, CASE3).statementCount, 3);
  s = pressStatement(cursorTo(s, 'c3-r1-s2-capacity'), CASE3, j).state;
  assert.equal(currentStatement(s, CASE3).id, 'c3-r1-s2b-measured');
  let r = presentEvidence(s, CASE3, j, 'clue-santa-luzia-measure');
  assert.equal(r.event.kind, 'objection');
  if (r.event.kind === 'objection') assert.equal(r.event.roundCleared, true);
  s = r.state;
  // round 2: five wrong presents → failed
  for (let i = 0; i < 5; i++) {
    r = presentEvidence(cursorTo(s, 'c3-r2-s3-navigator'), CASE3, j, 'clue-unequal-balance');
    assert.equal(r.event.kind, 'penalty');
    if (r.event.kind === 'penalty') assert.equal(r.event.line.speakerId, 'npc-afonso-melo');
    s = r.state;
  }
  assert.equal(s.phase, 'failed');
  s = retryDebate(s, CASE3);
  assert.equal(s.phase, 'testimony');
  assert.equal(s.credibility, CASE3.maxCredibility);
  assert.equal(s.roundIndex, 1, 'round 1 stays won');
  // round 2 solved
  s = presentEvidence(cursorTo(s, 'c3-r2-s1-seal'), CASE3, j, 'clue-forged-lead-seal').state;
  s = pressStatement(cursorTo(s, 'c3-r2-s2-sold'), CASE3, j).state;
  r = presentEvidence(s, CASE3, j, 'clue-las-palmas-salt-register');
  assert.equal(r.event.kind, 'objection');
  if (r.event.kind === 'objection') assert.equal(r.event.solved, true);
  assert.equal(r.state.phase, 'solved');
  solvedCase3 = r.state;
});

test('case #3 → PlayState: first payout, idempotent repeat, Beatriz already aboard only gains loyalty', () => {
  assert.ok(solvedCase3, 'previous test solved the case');
  // Beatriz already joined via the Lagos puzzle route and was trained and equipped
  let play = createInitialPlayState(9);
  play = ok(recruitOfficer(play, 'mate-beatriz', 'lagos', 1));
  play = ok(grantOfficerXp(play, 'mate-beatriz', 330));
  play = ok(equipItem(play, 'mate-beatriz', 'instrument', 'spyglass'));
  const before = structuredClone(play.officers['mate-beatriz']!);
  const first = applyDebateOutcomeToPlayState(play, createPuzzleProgress(), CASE3, solvedCase3, 15);
  assert.equal(first.applied, true);
  const after = first.playState.officers['mate-beatriz']!;
  assert.equal(after.xp, before.xp);
  assert.equal(after.level, before.level);
  assert.deepEqual(after.equipment, { instrument: 'spyglass' });
  assert.equal(after.loyalty, Math.min(100, before.loyalty + PUZZLE_BRIDGE_TUNING.existingMateLoyaltyGain));
  assert.equal(first.playState.fame.adventure, play.fame.adventure + CASE3.rewards.fame);
  assert.equal(getPortDevelopment(first.playState, 'ribeira-grande').trust, 10);
  assert.equal(getPortDevelopment(first.playState, 'las-palmas').trust, 5);
  const again = applyDebateOutcomeToPlayState(first.playState, first.progress, CASE3, solvedCase3, 16);
  assert.equal(again.applied, false);
  assert.equal(again.playState, first.playState);
  // the snapshot survives a round trip and still blocks a second payout
  const restored = restorePuzzleProgress(serializePuzzleProgress(first.progress));
  assert.deepEqual(restored, first.progress);
  assert.equal(applyDebateOutcomeToPlayState(first.playState, restored, CASE3, solvedCase3, 17).applied, false);
});

// ---------------------------------------------------------------------------
// Expedition #3
// ---------------------------------------------------------------------------

test('expedition #3: cadiz / ceuta / lagos bearings triangulate at the strait-of-gibraltar site', () => {
  const target = CHART_TARGETS.find((t) => t.id === 'chart-gibraltar-tide-vault')!;
  assert.equal(target.revealsExpeditionId, GIB.id);
  const ports = target.fragmentClueIds.map((id) => JOURNAL_CLUES.find((c) => c.id === id)!.sourcePortId);
  assert.deepEqual([...ports].sort(), ['cadiz', 'ceuta', 'lagos']);
  const strait = DISCOVERIES.find((d) => d.id === 'strait-of-gibraltar')!;
  assert.ok(Math.abs(target.lonLat[0] - strait.location[0]) < 0.2 && Math.abs(target.lonLat[1] - strait.location[1]) < 0.2);
  assert.equal(GIB.nearPortId, 'ceuta');
  assert.equal(GIB.siteId, 'strait-of-gibraltar');
  assert.equal(GIB.rewards.discoveryId, 'strait-of-gibraltar');
  assert.equal(GIB.rewards.unlocksMateId, 'mate-rodrigo');
  assert.ok(GIB.journalDiagramHint.length > 0);

  // collect the bearings through the directory; the third one triangulates automatically
  let progress: PuzzleProgressSnapshot = createPuzzleProgress();
  const entry = () => listAllPuzzleTriggers(progress).find((t) => t.id === `expedition:${GIB.id}`)!;
  assert.equal(entry().availableNow, false);
  assert.match(entry().blockedReasonZh!, /还差 3 条/);
  const sites: [string, 'day' | 'dusk'][] = [
    ['clue:clue-gibraltar-bearing-cadiz', 'day'],
    ['clue:clue-gibraltar-bearing-lagos', 'day'],
    ['clue:clue-gibraltar-bearing-ceuta', 'dusk'],
  ];
  assert.equal(collectSiteClue(progress, 'clue:clue-gibraltar-bearing-ceuta', 'day').reason, 'wrong-period');
  assert.equal(collectSiteClue(progress, 'clue:nope', 'day').reason, 'unknown-site');
  for (const [id, period] of sites) {
    const r = collectSiteClue(progress, id, period);
    assert.ok(r.ok, id);
    progress = r.progress;
    if (id.endsWith('ceuta')) assert.equal(r.revealedTargetId, target.id);
    else assert.equal(r.revealedTargetId, undefined);
  }
  assert.ok(progress.journal.revealedTargetIds.includes(target.id));
  assert.equal(entry().availableNow, true);
  const twice = collectSiteClue(progress, 'clue:clue-gibraltar-bearing-cadiz', 'day');
  assert.equal(twice.newClueId, undefined);
  assert.equal(twice.progress, progress);
});

type Action = ExpDir | 'use';
const GIB_WALKTHROUGH: Action[] = [
  'e', 'e', 'e', 'use', // 东闸
  'w', 'w', 'w', 'w', 'w', 'use', // 西闸
  'e', 'e', 'e', 'e', 'e', 's', 'use', // 南闸 → 排空
  'n', 'n', // 涉水到石块下方
  'n', // 推石块填平暗坑
  'n', 'n', 'w', 'w', // 走到铜镜东侧
  'use', // 转镜引光 → 第一道石门
  'n', 'n', // 穿过第一道石门
  'e', 'e', // 推第二块石压上配重板 → 第二道石门
  'w', 'w', 'w', 'w', 'w', 'w', // 取星盘底板
];

function run(state: ExpeditionState, actions: Action[]) {
  let s = state;
  const events: string[] = [];
  for (const a of actions) {
    const r = a === 'use' ? interact(s, GIB) : movePlayer(s, GIB, a);
    s = r.state;
    for (const e of r.events) events.push(e.kind);
  }
  return { state: s, events };
}

test('expedition #3: sluices, pit, mirror sensor and pressure plate are all required, in order', () => {
  const s0 = createExpedition(GIB);
  assert.ok(s0.width >= 8 && s0.width <= 10 && s0.height >= 8 && s0.height <= 10);
  const tiles = new Set(s0.tiles);
  for (const t of ['mirror', 'sunbeam-source', 'light-sensor', 'stone-door', 'pit', 'pressure-plate', 'lever', 'water', 'treasure', 'exit'] as const) {
    assert.ok(tiles.has(t), t);
  }
  assert.equal(s0.blocks.length, 2);
  // movement alone never reaches the treasure
  const seen = new Set<string>();
  const queue = [s0];
  while (queue.length) {
    const s = queue.shift()!;
    assert.equal(s.hasTreasure, false);
    for (const d of ['n', 's', 'e', 'w'] as ExpDir[]) {
      const n = movePlayer(s, GIB, d).state;
      const k = `${n.player.x},${n.player.y},${n.blocks.join('|')}`;
      if (!seen.has(k)) {
        seen.add(k);
        queue.push(n);
      }
    }
  }
  // wrong sluice first → rockfall warning only
  const wrong = run(s0, ['w', 'w', 'use']);
  assert.ok(wrong.events.includes('rockfall-warning'));
  assert.equal(wrong.state.phase, 'explore');
  // drained + pit filled, mirror untouched: the sensor door stays shut
  const atMirror = run(s0, GIB_WALKTHROUGH.slice(0, 24));
  assert.equal(atMirror.state.drained, true);
  assert.equal(atMirror.state.tiles[4 * 10 + 7], 'floor', 'pit filled');
  assert.deepEqual(atMirror.state.openDoors, []);
  assert.equal(movePlayer(atMirror.state, GIB, 'e').state.player.x, 6);
  // mirror turned: first door open, treasure door still shut until the plate is weighted
  const lit = run(s0, GIB_WALKTHROUGH.slice(0, 27));
  assert.deepEqual(lit.state.litSensors, ['4,4']);
  assert.deepEqual(lit.state.openDoors, ['5,2']);
  assert.deepEqual([lit.state.player.x, lit.state.player.y], [5, 1]);
  const pressed = run(s0, GIB_WALKTHROUGH.slice(0, 29));
  assert.deepEqual([...pressed.state.openDoors].sort(), ['3,1', '5,2']);
});

for (const difficulty of ['voyager', 'captain'] as QteDifficulty[]) {
  test(`expedition #3: walkthrough and 3-stage strait surge escape on ${difficulty}; bridge pays once`, () => {
    const r = run(createExpedition(GIB, { difficulty, seed: 23 }), GIB_WALKTHROUGH);
    for (const ev of ['lever', 'pushed', 'mirror-rotated', 'door-opened', 'treasure']) assert.ok(r.events.includes(ev), ev);
    let s = r.state;
    assert.equal(s.phase, 'escape');
    assert.equal(s.escape?.challenges.length, 3);
    assert.equal(s.escape?.allowedMisses, difficulty === 'voyager' ? 2 : 0);
    for (let i = 0; i < 3; i++) {
      const c = currentEscapeChallenge(s)!;
      s = resolveEscapeStage(s, c.kind === 'sequence' ? judgeSequence(c, c.keys, 0.2) : judgeTimingBar(c, (c.perfectStart + c.perfectEnd) / 2)).state;
    }
    assert.equal(s.phase, 'escaped');

    const play = createInitialPlayState(12);
    const first = applyExpeditionOutcomeToPlayState(play, createPuzzleProgress(), GIB, s, 33);
    assert.equal(first.applied, true);
    const bonus = difficulty === 'captain' ? GIB.rewards.captainPerfectBonusFame : 0;
    assert.equal(first.playState.fame.adventure, play.fame.adventure + GIB.rewards.fame + bonus);
    assert.deepEqual(first.playState.discoveries['strait-of-gibraltar'], { discoveredDay: 33, reported: false });
    assert.equal(first.playState.officers['mate-rodrigo']!.loyalty, PUZZLE_BRIDGE_TUNING.defaultMateLoyalty);
    const again = applyExpeditionOutcomeToPlayState(first.playState, first.progress, GIB, s, 34);
    assert.equal(again.applied, false);
    assert.equal(again.playState, first.playState);
    // the claim survives a save round trip
    const restored = restorePuzzleProgress(serializePuzzleProgress(first.progress));
    assert.ok(restored.claimedRewardIds.includes(`expedition:${GIB.id}`));
    assert.equal(applyExpeditionOutcomeToPlayState(first.playState, restored, GIB, s, 35).applied, false);

    // Rodrigo already recruited in Cádiz and trained: only loyalty rises
    let veteran = ok(recruitOfficer(createInitialPlayState(12), 'mate-rodrigo', 'cadiz', 1));
    veteran = ok(grantOfficerXp(veteran, 'mate-rodrigo', 410));
    veteran = ok(equipItem(veteran, 'mate-rodrigo', 'weapon', 'cutlass'));
    const was = structuredClone(veteran.officers['mate-rodrigo']!);
    const honored = applyExpeditionOutcomeToPlayState(veteran, createPuzzleProgress(), GIB, s, 40).playState.officers['mate-rodrigo']!;
    assert.equal(honored.xp, was.xp);
    assert.equal(honored.level, was.level);
    assert.deepEqual(honored.equipment, { weapon: 'cutlass' });
    assert.equal(honored.loyalty, Math.min(100, was.loyalty + PUZZLE_BRIDGE_TUNING.existingMateLoyaltyGain));
  });
}

// ---------------------------------------------------------------------------
// Directory: all 10 ports
// ---------------------------------------------------------------------------

test('directory: all 10 ports have a trigger available on a fresh save, every one on a real building', () => {
  const progress = createPuzzleProgress();
  const triggers = listAllPuzzleTriggers(progress);
  assert.ok(triggers.some((t) => t.refId === CASE3.id && t.kind === 'debate-ready' && t.portId === 'ribeira-grande'));
  assert.ok(triggers.some((t) => t.id === `expedition:${GIB.id}` && t.portId === 'ceuta'));
  for (const t of triggers) {
    assert.ok(TEN_PORTS.includes(t.portId), t.id);
    if (t.buildingKind !== 'dock') assert.ok(portKinds(t.portId).has(t.buildingKind), `${t.id}: ${t.portId} has no ${t.buildingKind}`);
  }
  for (const port of PUZZLE_PORT_IDS) {
    const open = (['dawn', 'day', 'dusk', 'night'] as const).flatMap((p) => listPortPuzzleTriggers(port, p, progress)).filter((t) => t.availableNow);
    assert.ok(open.length > 0, `${port} has nothing to do on a fresh save`);
  }
  // every ruin clue the blocked reasons ask for can actually be picked up somewhere
  for (const target of CHART_TARGETS) for (const id of target.fragmentClueIds) assert.ok(CLUE_SITES[id], id);
  for (const e of EXPEDITIONS) assert.ok(e.journalDiagramClueId && CLUE_SITES[e.journalDiagramClueId], e.id);
});

test('static scan: src/puzzle has no Math.random / Date.now / DOM / three', () => {
  const dir = new URL('../src/puzzle/', import.meta.url);
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts'))) {
    const src = readFileSync(new URL(f, dir), 'utf8');
    for (const bad of [/Math\.random/, /Date\.now/, /\bdocument\./, /\bwindow\./, /from ['"]three/, /HTMLElement/, /localStorage/]) {
      assert.equal(bad.test(src), false, `${f} matches ${bad}`);
    }
  }
});
