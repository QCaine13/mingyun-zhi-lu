import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { assignOfficerPost, equipItem, grantOfficerXp, recruitOfficer } from '../src/play/officers.ts';
import { createInitialPlayState, type PlayState } from '../src/play/playerState.ts';
import { getPortDevelopment } from '../src/play/ports.ts';
import type { PlayReduction } from '../src/play/reducer.ts';
import {
  CASE_FUNCHAL_SUGAR_QUARANTINE,
  CASE_LISBON_CEUTA_SALT,
  CHART_TARGETS,
  CLUE_SITES,
  DEBATE_CASES,
  EXPEDITIONS,
  EXPEDITION_AZORES_LIGHTHOUSE,
  EXPEDITION_CARTHAGE_CISTERN,
  LAYTON_PUZZLES,
  PUZZLE_BRIDGE_TUNING,
  PUZZLE_PORT_IDS,
  addClue,
  applyDebateOutcomeToPlayState,
  applyExpeditionOutcomeToPlayState,
  applyLaytonOutcomeToPlayState,
  createExpedition,
  createPuzzleProgress,
  currentEscapeChallenge,
  getPuzzle,
  interact,
  investigateSpot,
  judgeSequence,
  judgeTimingBar,
  listAllPuzzleTriggers,
  listPortPuzzleTriggers,
  mergeChartFragments,
  movePlayer,
  presentEvidence,
  pressStatement,
  resolveEscapeStage,
  restorePuzzleProgress,
  startDebate,
  startPuzzle,
  submitAnswer,
  syncUnlockedMatesToPlayState,
  unlockNextHint,
  visibleStatements,
  type DebateCase,
  type DebateState,
  type ExpDir,
  type ExpeditionLevel,
  type ExpeditionState,
  type JournalState,
  type PuzzleProgressSnapshot,
} from '../src/puzzle/index.ts';

const SIX_MATES = ['mate-inacio', 'mate-beatriz', 'mate-yusuf', 'mate-helena', 'mate-rodrigo', 'mate-tariq'];

function ok(r: PlayReduction): PlayState {
  assert.ok(r.ok, r.ok ? '' : r.reason);
  return r.state;
}

function portKinds(portId: string): Set<string> {
  const json = JSON.parse(readFileSync(new URL(`../src/content/ports/${portId}.json`, import.meta.url), 'utf8')) as { buildings?: { kind: string }[] };
  return new Set((json.buildings ?? []).map((b) => b.kind));
}

// ---------------------------------------------------------------------------
// Solvers built only from public engine calls
// ---------------------------------------------------------------------------

function collectClues(c: DebateCase): JournalState {
  let j = createPuzzleProgress().journal;
  for (const spot of c.spots) {
    const r = investigateSpot(j, c, spot.id, spot.period === 'any' ? 'day' : spot.period);
    assert.ok(r.ok, spot.id);
    j = r.journal;
  }
  return j;
}

/** Press every statement (revealing hidden lies) and present the matching clue on each contradiction. */
function solveCase(c: DebateCase): DebateState {
  const j = collectClues(c);
  let s = startDebate(c, j).state!;
  for (let guard = 0; guard < 50 && s.phase === 'testimony'; guard++) {
    const round = s.roundIndex;
    for (let i = 0; i < visibleStatements(s, c).length && s.roundIndex === round; i++) {
      s = { ...s, cursor: i };
      s = pressStatement(s, c, j).state;
    }
    for (const stmt of visibleStatements(s, c)) {
      if (s.roundIndex !== round || s.phase !== 'testimony') break;
      if (!stmt.contradiction || s.brokenIds.includes(stmt.id)) continue;
      s = { ...s, cursor: visibleStatements(s, c).findIndex((x) => x.id === stmt.id) };
      s = presentEvidence(s, c, j, stmt.contradiction.clueId).state;
    }
  }
  assert.equal(s.phase, 'solved', c.id);
  assert.equal(s.credibility, c.maxCredibility, 'no wrong presents');
  return s;
}

type Action = ExpDir | 'use';
const WALKTHROUGHS: Record<string, Action[]> = {
  'exp-carthage-cistern': ['s', 'e', 'use', 'n', 'w', 'w', 'w', 'use', 'e', 'e', 'e', 'e', 'e', 'use', 'n', 'n', 'n', 'n', 'w', 'w', 'w', 'n', 'e', 'e', 'n', 'w', 'w', 'w', 'w', 'w'],
  'exp-azores-lighthouse-cave': ['w', 'w', 'use', 'e', 'e', 'e', 'e', 'e', 's', 'use', 'e', 'use', 'n', 'n', 'w', 'w', 'n', 'n', 'n', 'e', 'use', 'n', 'w', 'w', 'n', 'w', 'w'],
};

function clearExpedition(level: ExpeditionLevel): ExpeditionState {
  let s = createExpedition(level, { difficulty: 'voyager', seed: 5 });
  for (const a of WALKTHROUGHS[level.id]!) s = (a === 'use' ? interact(s, level) : movePlayer(s, level, a)).state;
  assert.equal(s.phase, 'escape', level.id);
  for (let i = 0; i < 3; i++) {
    const c = currentEscapeChallenge(s)!;
    s = resolveEscapeStage(s, c.kind === 'sequence' ? judgeSequence(c, c.keys, 0.1) : judgeTimingBar(c, (c.perfectStart + c.perfectEnd) / 2)).state;
  }
  assert.equal(s.phase, 'escaped');
  return s;
}

// ---------------------------------------------------------------------------
// Bridge
// ---------------------------------------------------------------------------

test('bridge: all six puzzle routes enlist the six core mates with fame, trust and discoveries', () => {
  let play = createInitialPlayState(3);
  let progress = createPuzzleProgress();
  const fame0 = play.fame.adventure;
  let expectedFame = fame0;

  // Case #1 → mate-yusuf, Case #2 → mate-helena
  for (const c of [CASE_LISBON_CEUTA_SALT, CASE_FUNCHAL_SUGAR_QUARANTINE]) {
    const r = applyDebateOutcomeToPlayState(play, progress, c, solveCase(c), 10);
    assert.equal(r.applied, true, c.id);
    expectedFame += c.rewards.fame;
    for (const t of c.rewards.portTrust) assert.equal(getPortDevelopment(r.playState, t.portId).trust - getPortDevelopment(play, t.portId).trust, t.delta);
    assert.equal(r.playState.officers[c.rewards.unlocksMateId]!.loyalty, c.rewards.mateLoyalty);
    play = r.playState;
    progress = r.progress;
  }
  assert.equal(getPortDevelopment(play, 'ceuta').trust, 10);
  assert.equal(getPortDevelopment(play, 'funchal').trust, 10);
  assert.equal(getPortDevelopment(play, 'safi').trust, 5);
  assert.equal(getPortDevelopment(play, 'lisbon').trust, 5);

  // Pack #1 → mate-beatriz (no hint: bonus), Pack #2 → mate-rodrigo (with a hint: no bonus)
  const beatriz = getPuzzle('lb-01-lagos-noon-sun')!;
  let r = applyLaytonOutcomeToPlayState(play, progress, beatriz, submitAnswer(startPuzzle(beatriz), beatriz, beatriz.solution).session, 11);
  assert.equal(r.applied, true);
  expectedFame += PUZZLE_BRIDGE_TUNING.laytonFame + PUZZLE_BRIDGE_TUNING.laytonNoHintBonusFame;
  play = r.playState;
  progress = r.progress;
  const rodrigo = getPuzzle('lb2-01-gunner-quadrant')!;
  const hinted = unlockNextHint(startPuzzle(rodrigo), rodrigo, progress.journal);
  progress = { ...progress, journal: hinted.journal };
  r = applyLaytonOutcomeToPlayState(play, progress, rodrigo, submitAnswer(hinted.session, rodrigo, rodrigo.solution).session, 12);
  assert.equal(r.applied, true);
  expectedFame += PUZZLE_BRIDGE_TUNING.laytonFame;
  play = r.playState;
  progress = r.progress;

  // Expedition #1 → mate-tariq + ruins-of-carthage, Expedition #2 → mate-inacio + azores
  for (const level of [EXPEDITION_CARTHAGE_CISTERN, EXPEDITION_AZORES_LIGHTHOUSE]) {
    const e = applyExpeditionOutcomeToPlayState(play, progress, level, clearExpedition(level), 20);
    assert.equal(e.applied, true, level.id);
    expectedFame += level.rewards.fame;
    assert.deepEqual(e.playState.discoveries[level.rewards.discoveryId], { discoveredDay: 20, reported: false });
    play = e.playState;
    progress = e.progress;
  }

  assert.deepEqual(Object.keys(play.officers).sort(), [...SIX_MATES].sort());
  assert.deepEqual([...progress.unlockedMateIds].sort(), [...SIX_MATES].sort());
  assert.equal(play.fame.adventure, expectedFame);
  for (const o of Object.values(play.officers)) {
    assert.equal(o.level, 1);
    assert.equal(o.assignedRole, null);
    assert.ok(o.loyalty > 0 && o.loyalty <= 100);
  }
  assert.ok(play.log.some((l) => l.day === 20 && l.text.includes('迦太基沉石蓄水池')));
  // restoring the progress snapshot keeps every mate and blocks a second payout
  const restored = restorePuzzleProgress(JSON.stringify(progress));
  assert.deepEqual([...restored.unlockedMateIds].sort(), [...SIX_MATES].sort());
});

test('bridge: every apply is idempotent — no second fame, trust, loyalty or log', () => {
  let play = createInitialPlayState(4);
  let progress = createPuzzleProgress();
  const solved = solveCase(CASE_LISBON_CEUTA_SALT);
  const first = applyDebateOutcomeToPlayState(play, progress, CASE_LISBON_CEUTA_SALT, solved, 3);
  play = first.playState;
  progress = first.progress;
  const again = applyDebateOutcomeToPlayState(play, progress, CASE_LISBON_CEUTA_SALT, solved, 4);
  assert.equal(again.applied, false);
  assert.equal(again.playState, play, 'same object back');
  assert.equal(again.progress, progress);

  const p = getPuzzle('lb2-03-sugar-weights')!;
  const session = submitAnswer(startPuzzle(p), p, p.solution).session;
  const l1 = applyLaytonOutcomeToPlayState(play, progress, p, session, 5);
  assert.equal(l1.applied, true);
  const l2 = applyLaytonOutcomeToPlayState(l1.playState, l1.progress, p, session, 6);
  assert.equal(l2.applied, false);
  assert.equal(l2.playState.fame.adventure, l1.playState.fame.adventure);
  assert.equal(l2.progress.journal.hintCoins, l1.progress.journal.hintCoins);

  const cleared = clearExpedition(EXPEDITION_AZORES_LIGHTHOUSE);
  const e1 = applyExpeditionOutcomeToPlayState(l2.playState, l2.progress, EXPEDITION_AZORES_LIGHTHOUSE, cleared, 7);
  const e2 = applyExpeditionOutcomeToPlayState(e1.playState, e1.progress, EXPEDITION_AZORES_LIGHTHOUSE, cleared, 8);
  assert.equal(e2.applied, false);
  assert.equal(e2.playState, e1.playState);

  // unfinished results pay nothing
  const fresh = createInitialPlayState(4);
  const p0 = createPuzzleProgress();
  assert.equal(applyLaytonOutcomeToPlayState(fresh, p0, p, startPuzzle(p), 1).applied, false);
  assert.equal(applyExpeditionOutcomeToPlayState(fresh, p0, EXPEDITION_AZORES_LIGHTHOUSE, createExpedition(EXPEDITION_AZORES_LIGHTHOUSE), 1).applied, false);
  const unsolved = startDebate(CASE_LISBON_CEUTA_SALT, collectClues(CASE_LISBON_CEUTA_SALT)).state!;
  assert.equal(applyDebateOutcomeToPlayState(fresh, p0, CASE_LISBON_CEUTA_SALT, unsolved, 1).applied, false);
  // inputs are never mutated
  assert.deepEqual(fresh, createInitialPlayState(4));
});

test('bridge: a mate already recruited, trained, equipped and posted keeps it all and only gains loyalty', () => {
  let play = createInitialPlayState(5);
  play = ok(recruitOfficer(play, 'mate-yusuf', 'ceuta', 2));
  play = ok(grantOfficerXp(play, 'mate-yusuf', 250));
  play = ok(equipItem(play, 'mate-yusuf', 'instrument', 'lucky-charm'));
  play = ok(assignOfficerPost(play, 'mate-yusuf', play.flagshipId, 'accountant'));
  const before = structuredClone(play.officers['mate-yusuf']!);
  const r = applyDebateOutcomeToPlayState(play, createPuzzleProgress(), CASE_LISBON_CEUTA_SALT, solveCase(CASE_LISBON_CEUTA_SALT), 9);
  assert.equal(r.applied, true);
  const after = r.playState.officers['mate-yusuf']!;
  assert.equal(after.xp, before.xp);
  assert.equal(after.level, before.level);
  assert.deepEqual(after.equipment, before.equipment);
  assert.equal(after.assignedRole, 'accountant');
  assert.equal(after.assignedShipId, play.flagshipId);
  assert.equal(after.loyalty, Math.min(100, before.loyalty + PUZZLE_BRIDGE_TUNING.existingMateLoyaltyGain));
  // loyalty is capped
  const loyal = structuredClone(play);
  loyal.officers['mate-yusuf']!.loyalty = 95;
  assert.equal(applyDebateOutcomeToPlayState(loyal, createPuzzleProgress(), CASE_LISBON_CEUTA_SALT, solveCase(CASE_LISBON_CEUTA_SALT), 9).playState.officers['mate-yusuf']!.loyalty, 100);
});

test('bridge: an existing discovery record (already reported) is not overwritten', () => {
  const play = createInitialPlayState(6);
  play.discoveries['ruins-of-carthage'] = { discoveredDay: 2, reported: true };
  const r = applyExpeditionOutcomeToPlayState(play, createPuzzleProgress(), EXPEDITION_CARTHAGE_CISTERN, clearExpedition(EXPEDITION_CARTHAGE_CISTERN), 30);
  assert.equal(r.applied, true);
  assert.deepEqual(r.playState.discoveries['ruins-of-carthage'], { discoveredDay: 2, reported: true });
  assert.equal(r.playState.fame.adventure, play.fame.adventure + EXPEDITION_CARTHAGE_CISTERN.rewards.fame);
});

test('bridge: syncUnlockedMatesToPlayState repairs officers missing from the save', () => {
  const progress = restorePuzzleProgress({ solvedDebateCaseIds: ['case-02-funchal-sugar-quarantine'], solvedPuzzleIds: ['lb-01-lagos-noon-sun'] });
  assert.deepEqual([...progress.unlockedMateIds].sort(), ['mate-beatriz', 'mate-helena']);
  let play = createInitialPlayState(7);
  play = ok(recruitOfficer(play, 'mate-helena', 'funchal', 1));
  play = ok(grantOfficerXp(play, 'mate-helena', 120));
  const r = ok(syncUnlockedMatesToPlayState(play, progress, 40));
  assert.deepEqual(Object.keys(r.officers).sort(), ['mate-beatriz', 'mate-helena']);
  assert.equal(r.officers['mate-helena']!.xp, 120, 'existing officer untouched');
  const noop = syncUnlockedMatesToPlayState(r, progress, 41);
  assert.ok(noop.ok);
  if (noop.ok) assert.equal(noop.state, r);
});

// ---------------------------------------------------------------------------
// Directory
// ---------------------------------------------------------------------------

test('directory: every trigger sits on a building that exists in its port JSON', () => {
  const triggers = listAllPuzzleTriggers(createPuzzleProgress());
  const spots = DEBATE_CASES.reduce((n, c) => n + c.spots.length, 0);
  assert.equal(triggers.length, spots + DEBATE_CASES.length + Object.keys(CLUE_SITES).length + LAYTON_PUZZLES.length + EXPEDITIONS.length);
  assert.equal(triggers.filter((t) => t.kind === 'layton-puzzle').length, 16);
  assert.equal(triggers.filter((t) => t.kind === 'expedition-entry').length, 3);
  assert.equal(triggers.filter((t) => t.kind === 'debate-ready').length, 3);
  assert.equal(new Set(triggers.map((t) => t.id)).size, triggers.length);
  const kindsByPort = new Map<string, Set<string>>();
  for (const t of triggers) {
    assert.ok((PUZZLE_PORT_IDS as readonly string[]).includes(t.portId), t.id);
    if (t.buildingKind === 'dock') continue;
    if (!kindsByPort.has(t.portId)) kindsByPort.set(t.portId, portKinds(t.portId));
    assert.ok(kindsByPort.get(t.portId)!.has(t.buildingKind), `${t.id}: ${t.portId} has no ${t.buildingKind}`);
  }
  const exp = triggers.filter((t) => t.kind === 'expedition-entry').map((t) => [t.portId, t.secondaryId]);
  assert.deepEqual(exp, [['tunis', 'ruins-of-carthage'], ['angra', 'azores'], ['ceuta', 'strait-of-gibraltar']]);
  const mates = new Set(triggers.flatMap((t) => (t.unlockedMateId ? [t.unlockedMateId] : [])));
  assert.deepEqual([...mates].sort(), [...SIX_MATES].sort());
});

test('directory: blocked reasons for missing clues and unmapped ruins, lifted as progress advances', () => {
  let progress: PuzzleProgressSnapshot = createPuzzleProgress();
  const debate = (p: PuzzleProgressSnapshot) => listAllPuzzleTriggers(p).find((t) => t.id === 'debate:case-01-lisbon-ceuta-salt')!;
  assert.equal(debate(progress).availableNow, false);
  assert.match(debate(progress).blockedReasonZh!, /还差 4 条/);
  progress = { ...progress, journal: addClue(addClue(progress.journal, 'clue-seal-wax'), 'clue-salt-manifest') };
  assert.match(debate(progress).blockedReasonZh!, /还差 2 条/);
  for (const id of CASE_LISBON_CEUTA_SALT.requiredClueIds) progress = { ...progress, journal: addClue(progress.journal, id) };
  assert.equal(debate(progress).availableNow, true);
  assert.equal(debate(progress).blockedReasonZh, undefined);

  const ruin = (p: PuzzleProgressSnapshot) => listAllPuzzleTriggers(p).find((t) => t.id === 'expedition:exp-azores-lighthouse-cave')!;
  assert.equal(ruin(progress).availableNow, false);
  assert.match(ruin(progress).blockedReasonZh!, /还差 3 条/);
  assert.match(ruin(progress).blockedReasonZh!, /安格拉领航员的回航记录/);
  for (const id of PUZZLE_PORT_IDS) assert.ok(!ruin(progress).blockedReasonZh!.includes(id), `no raw port id ${id} in player text`);
  const target = CHART_TARGETS.find((t) => t.id === 'chart-azores-beacon-cave')!;
  for (const id of target.fragmentClueIds) progress = { ...progress, journal: addClue(progress.journal, id) };
  assert.match(ruin(progress).blockedReasonZh!, /合并测绘/);
  progress = { ...progress, journal: mergeChartFragments(progress.journal, target).journal };
  assert.equal(ruin(progress).availableNow, true);

  // spot completion follows the journal
  const spot = listAllPuzzleTriggers(progress).find((t) => t.id === 'spot:spot-ceuta-guild-seal')!;
  assert.equal(spot.completed, true);
  assert.equal(spot.secondaryId, 'clue-seal-wax');
});

test('directory: per-port listing filters by time of day', () => {
  const progress = createPuzzleProgress();
  const day = listPortPuzzleTriggers('lisbon', 'day', progress).map((t) => t.id);
  const dusk = listPortPuzzleTriggers('lisbon', 'dusk', progress).map((t) => t.id);
  const night = listPortPuzzleTriggers('lisbon', 'night', progress).map((t) => t.id);
  assert.ok(day.includes('spot:spot-lisbon-harbor-register') && !dusk.includes('spot:spot-lisbon-harbor-register'));
  assert.ok(dusk.includes('spot:spot-lisbon-dock-helmsman') && !day.includes('spot:spot-lisbon-dock-helmsman'));
  assert.ok(night.includes('puzzle:lb-07-caesar-letter') && !day.includes('puzzle:lb-07-caesar-letter'));
  for (const list of [day, dusk, night]) {
    assert.ok(list.includes('spot:spot-lisbon-warehouse-manifest'), "'any' spots show at every time");
    assert.ok(list.every((id) => listAllPuzzleTriggers(progress).find((t) => t.id === id)!.portId === 'lisbon'));
  }
  assert.ok(listPortPuzzleTriggers('ribeira-grande', 'night', progress).some((t) => t.id === 'puzzle:lb2-02-pole-star'));
  // the pole-star puzzle is night-only; by day Ribeira Grande offers only Case #3 work
  assert.ok(!listPortPuzzleTriggers('ribeira-grande', 'day', progress).some((t) => t.id === 'puzzle:lb2-02-pole-star'));
  assert.ok(listPortPuzzleTriggers('ribeira-grande', 'day', progress).every((t) => t.refId === 'case-03-ribeira-salt-seal'));
  // every port has something to do
  for (const port of PUZZLE_PORT_IDS) {
    const all = (['dawn', 'day', 'dusk', 'night'] as const).flatMap((p) => listPortPuzzleTriggers(port, p, progress));
    assert.ok(all.length > 0, port);
  }
});

test('static scan: bridge and directory have no Math.random / Date.now / DOM / three', () => {
  for (const f of ['playBridge.ts', 'directory.ts']) {
    const src = readFileSync(new URL(`../src/puzzle/${f}`, import.meta.url), 'utf8');
    for (const bad of [/Math\.random/, /Date\.now/, /\bdocument\./, /\bwindow\./, /from ['"]three/, /HTMLElement/, /localStorage/]) {
      assert.equal(bad.test(src), false, `${f} matches ${bad}`);
    }
  }
});
