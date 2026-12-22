import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DISCOVERIES } from '../src/play/catalog.ts';
import {
  CASE_LISBON_CEUTA_SALT as CASE1,
  CHART_TARGETS,
  DEBATE_CASES,
  EXPEDITIONS,
  EXPEDITION_CARTHAGE_CISTERN as CARTHAGE,
  JOURNAL_CLUES,
  LAYTON_PUZZLES,
  MATE_IDS,
  PUZZLE_PACKS,
  PUZZLE_PORT_IDS,
  addClue,
  addHintCoin,
  checkRoute,
  checkScale,
  createEscape,
  createExpedition,
  createJournal,
  currentEscapeChallenge,
  currentStatement,
  debateRewards,
  debateView,
  expeditionRewards,
  expeditionView,
  getPuzzle,
  hasAllClues,
  interact,
  investigateSpot,
  judgeSequence,
  judgeTimingBar,
  mergeChartFragments,
  movePlayer,
  presentEvidence,
  pressStatement,
  puzzleReward,
  resolveEscapeStage,
  retryDebate,
  retryEscape,
  spendHintCoin,
  startDebate,
  startPuzzle,
  stepStatement,
  submitAnswer,
  unlockNextHint,
  validatePuzzleAnswer,
  viewHint,
  type AstrolabeDialPuzzle,
  type CipherLedgerPuzzle,
  type CompassRoutePuzzle,
  type DebateState,
  type ExpDir,
  type ExpeditionLevel,
  type ExpeditionState,
  type JournalState,
  type LaytonPuzzle,
  type LogicChoicePuzzle,
  type ScaleBalancePuzzle,
} from '../src/puzzle/index.ts';

// ---------------------------------------------------------------------------
// Shared IDs (criteria taken from outside the puzzle module, D12 lesson)
// ---------------------------------------------------------------------------

const TEN_PORTS = ['lisbon', 'lagos', 'cadiz', 'ceuta', 'tunis', 'funchal', 'safi', 'las-palmas', 'angra', 'ribeira-grande'];
const SIX_MATES = ['mate-inacio', 'mate-beatriz', 'mate-yusuf', 'mate-helena', 'mate-rodrigo', 'mate-tariq'];

function portBuildingKinds(portId: string): Set<string> {
  const json = JSON.parse(readFileSync(new URL(`../src/content/ports/${portId}.json`, import.meta.url), 'utf8')) as { buildings?: { kind: string }[] };
  return new Set((json.buildings ?? []).map((b) => b.kind));
}

test('shared ids: ports and mates match the D26 10-port list and the §4 mate table', () => {
  assert.deepEqual([...PUZZLE_PORT_IDS].sort(), [...TEN_PORTS].sort());
  assert.deepEqual([...MATE_IDS].sort(), [...SIX_MATES].sort());
  for (const c of JOURNAL_CLUES) assert.ok(TEN_PORTS.includes(c.sourcePortId), c.id);
  for (const p of LAYTON_PUZZLES) {
    assert.ok(TEN_PORTS.includes(p.locationPortId), p.id);
    if (p.unlocksMateId) assert.ok(SIX_MATES.includes(p.unlocksMateId), p.id);
  }
  for (const c of DEBATE_CASES) {
    assert.ok(SIX_MATES.includes(c.rewards.unlocksMateId));
    for (const s of c.spots) {
      assert.ok(TEN_PORTS.includes(s.portId), s.id);
      if (s.buildingKind !== 'dock') {
        assert.ok(portBuildingKinds(s.portId).has(s.buildingKind), `${s.id}: ${s.portId} has no ${s.buildingKind}`);
      }
      assert.ok(JOURNAL_CLUES.some((k) => k.id === s.unlocksClueId), s.id);
    }
  }
  for (const e of EXPEDITIONS) {
    assert.ok(TEN_PORTS.includes(e.nearPortId));
    assert.ok(SIX_MATES.includes(e.rewards.unlocksMateId));
    assert.ok(DISCOVERIES.some((d) => d.id === e.siteId), `${e.id}: unknown discovery ${e.siteId}`);
  }
  // chart target lies at the real Carthage site from the play catalog
  const carthage = DISCOVERIES.find((d) => d.id === 'ruins-of-carthage')!;
  const target = CHART_TARGETS[0]!;
  assert.ok(Math.abs(target.lonLat[0] - carthage.location[0]) < 0.2 && Math.abs(target.lonLat[1] - carthage.location[1]) < 0.2);
});

// ---------------------------------------------------------------------------
// Journal
// ---------------------------------------------------------------------------

test('journal: clue collection is idempotent and hasAllClues checks the set', () => {
  let j = createJournal(0);
  j = addClue(j, 'clue-seal-wax');
  const again = addClue(j, 'clue-seal-wax');
  assert.equal(again, j);
  assert.equal(hasAllClues(j, ['clue-seal-wax']), true);
  assert.equal(hasAllClues(j, ['clue-seal-wax', 'clue-salt-manifest']), false);
  assert.equal(hasAllClues(j, []), true);
});

test('journal: hint coin spend boundaries', () => {
  let j = createJournal(1);
  const a = spendHintCoin(j, 1);
  assert.equal(a.ok, true);
  assert.equal(a.journal.hintCoins, 0);
  const b = spendHintCoin(a.journal, 1);
  assert.equal(b.ok, false);
  assert.equal(b.journal, a.journal);
  assert.equal(spendHintCoin(j, 0).ok, false);
  assert.equal(spendHintCoin(j, -2).ok, false);
  j = addHintCoin(j, 2);
  assert.equal(j.hintCoins, 3);
  assert.equal(spendHintCoin(j, 4).ok, false);
  assert.equal(addHintCoin(j, 1000).hintCoins, 99);
  assert.equal(addHintCoin(j, -5), j);
  assert.equal(createJournal(-3).hintCoins, 0);
});

test('journal: three bearings from three ports triangulate the hidden cistern', () => {
  const target = CHART_TARGETS.find((t) => t.id === 'chart-carthage-cistern')!;
  const ports = new Set(target.fragmentClueIds.map((id) => JOURNAL_CLUES.find((c) => c.id === id)!.sourcePortId));
  assert.equal(ports.size, 3, 'bearings must come from three different ports');
  let j = createJournal();
  j = addClue(j, target.fragmentClueIds[0]);
  j = addClue(j, target.fragmentClueIds[1]);
  const partial = mergeChartFragments(j, target);
  assert.equal(partial.revealed, false);
  assert.deepEqual(partial.missingClueIds, [target.fragmentClueIds[2]]);
  j = addClue(j, target.fragmentClueIds[2]);
  const full = mergeChartFragments(j, target);
  assert.equal(full.revealed, true);
  assert.equal(full.newlyRevealed, true);
  assert.deepEqual(full.journal.revealedTargetIds, ['chart-carthage-cistern']);
  const twice = mergeChartFragments(full.journal, target);
  assert.equal(twice.newlyRevealed, false);
  assert.equal(target.revealsExpeditionId, CARTHAGE.id);
});

// ---------------------------------------------------------------------------
// Case #1 debate
// ---------------------------------------------------------------------------

function collectCase1(): JournalState {
  let j = createJournal();
  const visits: [string, 'dawn' | 'day' | 'dusk' | 'night'][] = [
    ['spot-lisbon-harbor-register', 'day'],
    ['spot-lisbon-dock-helmsman', 'dusk'],
    ['spot-lisbon-warehouse-manifest', 'night'],
    ['spot-ceuta-guild-seal', 'day'],
  ];
  for (const [spot, period] of visits) {
    const r = investigateSpot(j, CASE1, spot, period);
    assert.equal(r.ok, true, spot);
    assert.ok(r.newClueId, spot);
    j = r.journal;
  }
  return j;
}

function cursorTo(state: DebateState, id: string): DebateState {
  let s = state;
  for (let i = 0; i < 10; i++) {
    if (currentStatement(s, CASE1).id === id) return s;
    s = stepStatement(s, CASE1, 1);
  }
  throw new Error(`statement ${id} not visible`);
}

test('case #1: investigation respects time of day and real port buildings', () => {
  const j0 = createJournal();
  const early = investigateSpot(j0, CASE1, 'spot-lisbon-dock-helmsman', 'day');
  assert.equal(early.ok, false);
  assert.equal(early.reason, 'wrong-period');
  assert.equal(investigateSpot(j0, CASE1, 'nope', 'day').reason, 'unknown-spot');
  const r = investigateSpot(j0, CASE1, 'spot-lisbon-dock-helmsman', 'dusk');
  assert.equal(r.line?.speakerId, 'mate-inacio');
  // cannot start testimony with evidence missing
  const blocked = startDebate(CASE1, r.journal);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.missingClueIds.length, 3);
  // brief: 2 rounds, 8 statements
  assert.equal(CASE1.rounds.length, 2);
  assert.equal(CASE1.rounds.reduce((n, rd) => n + rd.statements.length, 0), 8);
  // every portrait emotion is on the D22 2×2 sheet
  const emotions = new Set(['neutral', 'confident', 'shocked', 'sweat']);
  for (const rd of CASE1.rounds) for (const s of rd.statements) assert.ok(emotions.has(s.emotion) && emotions.has(s.press.emotion));
});

test('case #1: full walkthrough — wrong presents cost credibility, press reveals hidden lines, objections clear the case', () => {
  let j = collectCase1();
  const started = startDebate(CASE1, j);
  assert.ok(started.ok && started.state);
  let s = started.state;
  assert.equal(s.credibility, 5);
  // hidden statement not visible yet
  assert.equal(debateView(s, CASE1).statementCount, 3);

  // wrong evidence on a statement without a contradiction: -1
  let r = presentEvidence(s, CASE1, j, 'clue-seal-wax');
  assert.equal(r.event.kind, 'penalty');
  s = r.state;
  assert.equal(s.credibility, 4);
  // evidence not in the journal: no penalty
  r = presentEvidence(s, CASE1, j, 'clue-carthage-sluice-diagram');
  assert.equal(r.event.kind, 'not-in-journal');
  assert.equal(r.state.credibility, 4);

  // break r1-s1 with the berth register
  s = cursorTo(s, 'r1-s1-departure');
  r = presentEvidence(s, CASE1, j, 'clue-berth-register');
  assert.equal(r.event.kind, 'objection');
  if (r.event.kind === 'objection') {
    assert.equal(r.event.reaction.emotion, 'shocked');
    assert.equal(r.event.roundCleared, false);
  }
  s = r.state;

  // the wind lie is hidden until we press r1-s2
  s = cursorTo(s, 'r1-s2-crossing');
  r = presentEvidence(s, CASE1, j, 'clue-strait-wind-log');
  assert.equal(r.event.kind, 'penalty', 'wind log does not contradict the visible line');
  s = r.state;
  assert.equal(s.credibility, 3);
  const pr = pressStatement(s, CASE1, j);
  assert.equal(pr.event.kind, 'press');
  if (pr.event.kind === 'press') assert.equal(pr.event.revealedStatementId, 'r1-s2b-northwest-wind');
  s = pr.state;
  assert.equal(currentStatement(s, CASE1).id, 'r1-s2b-northwest-wind');
  assert.match(currentStatement(s, CASE1).text, /3 月 16 日凌晨.*西北顺风.*一天.*直布罗陀/);
  assert.equal(debateView(s, CASE1).statementCount, 4);
  r = presentEvidence(s, CASE1, j, 'clue-strait-wind-log');
  assert.equal(r.event.kind, 'objection');
  if (r.event.kind === 'objection') assert.equal(r.event.roundCleared, true);
  s = r.state;
  assert.equal(s.roundIndex, 1);
  assert.equal(s.credibility, 3, 'credibility carries into round 2');

  // round 2: seal wax, then press for the hidden warehouse lie and break it with the manifest
  s = cursorTo(s, 'r2-s2-signed');
  r = presentEvidence(s, CASE1, j, 'clue-seal-wax');
  assert.equal(r.event.kind, 'objection');
  s = r.state;
  s = cursorTo(s, 'r2-s3-embezzled');
  const pr2 = pressStatement(s, CASE1, j);
  s = pr2.state;
  j = pr2.journal;
  assert.equal(currentStatement(s, CASE1).id, 'r2-s3b-never-unloaded');
  r = presentEvidence(s, CASE1, j, 'clue-salt-manifest');
  assert.equal(r.event.kind, 'objection');
  if (r.event.kind === 'objection') assert.equal(r.event.solved, true);
  s = r.state;
  assert.equal(s.phase, 'solved');
  const rewards = debateRewards(s, CASE1);
  assert.equal(rewards?.unlocksMateId, 'mate-yusuf');
  assert.ok((rewards?.fame ?? 0) > 0);
  assert.ok(rewards?.portTrust.some((t) => t.portId === 'ceuta' && t.delta > 0));
  // further input is ignored once solved
  assert.equal(presentEvidence(s, CASE1, j, 'clue-seal-wax').event.kind, 'ignored');
});

test('case #1: credibility hitting 0 fails the round, retry restores it and keeps earlier rounds', () => {
  const j = collectCase1();
  let s = startDebate(CASE1, j).state!;
  // clear round 1 quickly
  s = presentEvidence(cursorTo(s, 'r1-s1-departure'), CASE1, j, 'clue-berth-register').state;
  s = pressStatement(cursorTo(s, 'r1-s2-crossing'), CASE1, j).state;
  s = presentEvidence(s, CASE1, j, 'clue-strait-wind-log').state;
  assert.equal(s.roundIndex, 1);
  // break one in round 2, then blunder 5 times
  s = presentEvidence(cursorTo(s, 'r2-s2-signed'), CASE1, j, 'clue-seal-wax').state;
  for (let i = 0; i < 5; i++) s = presentEvidence(cursorTo(s, 'r2-s1-delayed'), CASE1, j, 'clue-berth-register').state;
  assert.equal(s.credibility, 0);
  assert.equal(s.phase, 'failed');
  assert.equal(pressStatement(s, CASE1, j).event.kind, 'ignored');
  s = retryDebate(s, CASE1);
  assert.equal(s.phase, 'testimony');
  assert.equal(s.credibility, 5);
  assert.equal(s.roundIndex, 1);
  assert.ok(s.brokenIds.includes('r1-s1-departure') && s.brokenIds.includes('r1-s2b-northwest-wind'));
  assert.ok(!s.brokenIds.includes('r2-s2-signed'), 'current round restarts from scratch');
  assert.equal(debateView(s, CASE1).statementCount, 3, 'hidden line hidden again');
});

// ---------------------------------------------------------------------------
// Layton puzzle box
// ---------------------------------------------------------------------------

function byId<T extends LaytonPuzzle>(id: string): T {
  const p = getPuzzle(id);
  assert.ok(p, id);
  return p as T;
}

test('layton: pack has 8 puzzles covering all 5 kinds, one Beatriz audition', () => {
  assert.equal(PUZZLE_PACKS.length, 2);
  assert.equal(PUZZLE_PACKS[0]!.puzzles.length, 8);
  assert.deepEqual(new Set(LAYTON_PUZZLES.map((p) => p.kind)), new Set(['scale-balance', 'astrolabe-dial', 'compass-route', 'cipher-ledger', 'logic-choice']));
  assert.ok(LAYTON_PUZZLES.some((p) => p.unlocksMateId === 'mate-beatriz'));
  assert.equal(new Set(LAYTON_PUZZLES.map((p) => p.id)).size, 16);
  for (const p of LAYTON_PUZZLES) {
    assert.equal(p.hints.length, 3, p.id);
    assert.ok(p.prompt.length > 20 && p.explanation.length > 20 && p.wrongFeedback.length > 5, p.id);
  }
});

test('layton: answers derived independently of the stored solutions', () => {
  // lb-01: 正午太阳高度求纬度 lat = 90 − alt + decl
  const sun = byId<AstrolabeDialPuzzle>('lb-01-lagos-noon-sun');
  assert.equal(validatePuzzleAnswer(sun, { value: 90 - 76.5 + 23.5 }), true);
  assert.equal(validatePuzzleAnswer(sun, { value: 90 - 76.5 - 23.5 }), false);

  // lb-03: 6:10 + 3 days × 50 min
  const tide = byId<AstrolabeDialPuzzle>('lb-03-tarifa-high-water');
  assert.equal(validatePuzzleAnswer(tide, { value: 6 * 60 + 10 + 3 * 50 }), true);
  assert.equal(validatePuzzleAnswer(tide, { value: 6 * 60 + 10 + 2 * 50 }), false);

  // lb-02: exactly one of the 3^4 placements balances
  const ballast = byId<ScaleBalancePuzzle>('lb-02-ballast-stones');
  let balancing = 0;
  for (let code = 0; code < 3 ** ballast.weights.length; code++) {
    const left: number[] = [];
    const right: number[] = [];
    let c = code;
    for (let i = 0; i < ballast.weights.length; i++) {
      const side = c % 3;
      c = Math.floor(c / 3);
      if (side === 1) left.push(i);
      if (side === 2) right.push(i);
    }
    const sum = (ix: number[]) => ix.reduce((s, i) => s + ballast.weights[i]!, 0);
    const balanced = ballast.leftLoad + sum(left) === ballast.rightLoad + sum(right);
    assert.equal(checkScale(ballast, { left, right }), balanced);
    if (balanced) balancing++;
  }
  assert.equal(balancing, 1);
  assert.equal(checkScale(ballast, { left: [0, 0], right: [3] }), false, 'a stone cannot be used twice');

  // lb-06: every all-weights split is judged by the sums; at least one exists
  const hold = byId<ScaleBalancePuzzle>('lb-06-hold-trim');
  let splits = 0;
  for (let mask = 0; mask < 2 ** hold.weights.length; mask++) {
    const left: number[] = [];
    const right: number[] = [];
    hold.weights.forEach((_, i) => ((mask >> i) & 1 ? left : right).push(i));
    const sum = (ix: number[]) => ix.reduce((s, i) => s + hold.weights[i]!, 0);
    const balanced = hold.leftLoad + sum(left) === hold.rightLoad + sum(right);
    assert.equal(checkScale(hold, { left, right }), balanced);
    if (balanced) splits++;
  }
  assert.ok(splits >= 1);
  assert.equal(checkScale(hold, { left: [0, 4], right: [1, 2, 3] }), false, 'all casks must be loaded');

  // lb-05: DFS over all routes — exactly one obeys the westerly; more exist without the wind rule
  const route = byId<CompassRoutePuzzle>('lb-05-westerly-route');
  const solve = (forbid: ExpDir | null) => {
    const h = route.rows.length;
    const w = route.rows[0]!.length;
    let open = 0;
    for (const r of route.rows) for (const c of r) if (c !== '#') open++;
    const d: Record<ExpDir, [number, number]> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
    const out: ExpDir[][] = [];
    const walk = (x: number, y: number, seen: Set<string>, path: ExpDir[]) => {
      if (path.length === open - 1) {
        if (route.rows[y]![x] === 'P') out.push([...path]);
        return;
      }
      for (const k of ['n', 's', 'e', 'w'] as ExpDir[]) {
        if (k === forbid) continue;
        const nx = x + d[k][0];
        const ny = y + d[k][1];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || route.rows[ny]![nx] === '#' || seen.has(`${nx},${ny}`)) continue;
        seen.add(`${nx},${ny}`);
        path.push(k);
        walk(nx, ny, seen, path);
        path.pop();
        seen.delete(`${nx},${ny}`);
      }
    };
    walk(0, 0, new Set(['0,0']), []);
    return out;
  };
  const legal = solve(route.windFrom);
  assert.equal(legal.length, 1);
  assert.equal(checkRoute(route, { moves: legal[0]! }), true);
  const free = solve(null);
  assert.ok(free.length > 1);
  const upwind = free.find((p) => p.includes(route.windFrom))!;
  assert.equal(checkRoute(route, { moves: upwind }), false, 'sailing into the wind is rejected');

  // lb-07: recover the shift from the crib CEUTA ↔ FHXWD and decode the body
  const letter = byId<CipherLedgerPuzzle>('lb-07-caesar-letter');
  const shift = ('F'.charCodeAt(0) - 'C'.charCodeAt(0) + 26) % 26;
  const decode = (t: string) => t.replace(/[A-Z]/g, (ch) => String.fromCharCode(((ch.charCodeAt(0) - 65 - shift + 26) % 26) + 65));
  assert.equal(decode('FHXWD'), 'CEUTA');
  const body = letter.material[0]!.split('：')[1]!;
  assert.equal(validatePuzzleAnswer(letter, { text: decode(body) }), true);
  assert.equal(validatePuzzleAnswer(letter, { text: 'o sal está no armazém' }), true, 'accents and case are normalised');
  assert.equal(validatePuzzleAnswer(letter, { text: body }), false);

  // lb-04: recompute every ledger line by the stated rules; exactly one breaks them
  const ledger = byId<CipherLedgerPuzzle>('lb-04-false-ledger');
  const stated = ledger.material.map((l) => Number(l.split('…… ')[1]));
  const expected = [20 * 90, 20 * 4, (20 * 90) / 10, stated[3]!, stated[0]! + stated[1]! + stated[2]! + stated[3]!];
  const bad = stated.flatMap((v, i) => (v === expected[i] ? [] : [`L${i + 1}`]));
  assert.deepEqual(bad, ['L3']);
  assert.equal(validatePuzzleAnswer(ledger, { text: bad[0]! }), true);
  assert.equal(validatePuzzleAnswer(ledger, { text: 'L5' }), false);

  // lb-08: brute force — exactly one culprit makes exactly one testimony true
  const logic = byId<LogicChoicePuzzle>('lb-08-sandglass-watch');
  const says: ((x: string) => boolean)[] = [(x) => x === 'pedro', (x) => x === 'diogo', (x) => x !== 'marcos', (x) => x !== 'diogo'];
  const culprits = logic.options.map((o) => o.id).filter((x) => says.filter((f) => f(x)).length === 1);
  assert.deepEqual(culprits, ['marcos']);
  assert.equal(validatePuzzleAnswer(logic, { choiceId: culprits[0]! }), true);
  for (const o of logic.options) if (o.id !== 'marcos') assert.equal(validatePuzzleAnswer(logic, { choiceId: o.id }), false);
});

test('layton: every puzzle — wrong answer rejected gently, 3 paid hints, stored answer accepted, reward', () => {
  const wrongs: Record<string, Parameters<typeof submitAnswer>[2]> = {
    'scale-balance': { left: [], right: [0] },
    'astrolabe-dial': { value: 1 },
    'compass-route': { moves: ['e'] },
    'cipher-ledger': { text: 'XYZ' },
    'logic-choice': { choiceId: 'nobody' },
  };
  for (const p of LAYTON_PUZZLES) {
    let session = startPuzzle(p);
    let journal = createJournal(3);
    for (let i = 1; i <= 3; i++) {
      const w = submitAnswer(session, p, wrongs[p.kind]!);
      assert.equal(w.correct, false, p.id);
      assert.equal(w.feedback, p.wrongFeedback);
      assert.equal(w.suggestHint, i >= 3, `${p.id} suggests a hint only after 3 misses`);
      session = w.session;
    }
    assert.equal(session.solved, false);
    for (let lvl = 1; lvl <= 3; lvl++) {
      const h = unlockNextHint(session, p, journal);
      assert.equal(h.ok, true, p.id);
      assert.equal(h.hint, p.hints[lvl - 1]);
      session = h.session;
      journal = h.journal;
      assert.equal(journal.hintCoins, 3 - lvl);
    }
    assert.equal(unlockNextHint(session, p, journal).reason, 'all-unlocked');
    assert.equal(viewHint(session, p, 1), p.hints[0], 'unlocked hints can be re-read for free');
    assert.equal(journal.hintCoins, 0);
    const ok = submitAnswer(session, p, p.solution);
    assert.equal(ok.correct, true, p.id);
    assert.equal(ok.feedback, p.explanation);
    const reward = puzzleReward(ok.session, p);
    assert.equal(reward?.hintCoins, p.rewardHintCoins, 'no no-hint bonus after using hints');
    assert.equal(reward?.unlocksMateId, p.unlocksMateId);
  }
});

test('layton: no coins → hint refused; no-hint solve earns a bonus coin and the Beatriz hook', () => {
  const p = getPuzzle('lb-01-lagos-noon-sun')!;
  const s = startPuzzle(p);
  const broke = unlockNextHint(s, p, createJournal(0));
  assert.equal(broke.ok, false);
  assert.equal(broke.reason, 'no-coins');
  assert.equal(viewHint(s, p, 1), undefined);
  const solved = submitAnswer(s, p, p.solution).session;
  assert.deepEqual(puzzleReward(solved, p), { hintCoins: p.rewardHintCoins + 1, unlocksMateId: 'mate-beatriz' });
  assert.equal(puzzleReward(s, p), undefined);
});

// ---------------------------------------------------------------------------
// Expedition #1
// ---------------------------------------------------------------------------

type Action = ExpDir | 'use';
const CARTHAGE_WALKTHROUGH: Action[] = [
  's', 'e', 'use', // 北闸
  'n', 'w', 'w', 'w', 'use', // 西闸
  'e', 'e', 'e', 'e', 'e', 'use', // 东闸 → 排空
  'n', 'n', 'n', 'n', 'w', 'w', 'w', 'n', // 涉过排干的池底到石块西侧
  'e', 'e', // 推石块两格压上配重板
  'n', 'w', 'w', 'w', 'w', 'w', // 穿过打开的石门取宝
];

function run(level: ExpeditionLevel, state: ExpeditionState, actions: Action[]) {
  let s = state;
  const events: string[] = [];
  for (const a of actions) {
    const r = a === 'use' ? interact(s, level) : movePlayer(s, level, a);
    s = r.state;
    for (const e of r.events) events.push(e.kind);
  }
  return { state: s, events };
}

test('expedition #1: map is 8–10 square, treasure unreachable before the mechanisms', () => {
  const s0 = createExpedition(CARTHAGE);
  assert.ok(s0.width >= 8 && s0.width <= 10 && s0.height >= 8 && s0.height <= 10);
  assert.equal(CARTHAGE.nearPortId, 'tunis');
  assert.equal(CARTHAGE.siteId, 'ruins-of-carthage');
  assert.ok(JOURNAL_CLUES.some((c) => c.id === CARTHAGE.journalDiagramClueId && c.linkedPuzzleId === CARTHAGE.id));
  // the diagram hint names the levers in journal order
  const names = CARTHAGE.journalOrder.map((id) => CARTHAGE.levers.find((l) => l.id === id)!.zh.slice(0, 2));
  assert.deepEqual(CARTHAGE.journalDiagramHint.split(' → '), names);
  // flood-fill with movement only: the treasure chamber is sealed
  const seen = new Set<string>();
  const queue = [s0];
  while (queue.length) {
    const s = queue.shift()!;
    assert.equal(s.hasTreasure, false);
    for (const d of ['n', 's', 'e', 'w'] as ExpDir[]) {
      const n = movePlayer(s, CARTHAGE, d).state;
      const k = `${n.player.x},${n.player.y},${n.blocks.join('|')}`;
      if (!seen.has(k)) {
        seen.add(k);
        queue.push(n);
      }
    }
  }
});

test('expedition #1: wrong sluice order is a rockfall warning, not death; journal order drains the cistern', () => {
  const s0 = createExpedition(CARTHAGE);
  // walk to the west lever first (journal says north first)
  const wrong = run(CARTHAGE, s0, ['w', 'w', 'use']);
  assert.ok(wrong.events.includes('rockfall-warning'));
  assert.equal(wrong.state.phase, 'explore');
  assert.equal(wrong.state.rockfallWarnings, 1);
  assert.deepEqual(wrong.state.leverProgress, []);
  assert.equal(wrong.state.drained, false);
  // right order drains water and opens the sluice gates
  const right = run(CARTHAGE, s0, CARTHAGE_WALKTHROUGH.slice(0, 14));
  assert.equal(right.state.drained, true);
  assert.ok(!right.state.tiles.includes('water') && !right.state.tiles.includes('water-gate'));
  assert.equal(expeditionView(right.state, CARTHAGE).leverProgress, 3);
});

test('expedition #1: full walkthrough — sluices, block on plate, treasure, 3-stage escape on voyager', () => {
  const s0 = createExpedition(CARTHAGE, { difficulty: 'voyager', seed: 42 });
  const r = run(CARTHAGE, s0, CARTHAGE_WALKTHROUGH);
  assert.ok(r.events.includes('pushed'));
  assert.ok(r.events.includes('door-opened'));
  assert.ok(r.events.includes('treasure'));
  let s = r.state;
  assert.equal(s.hasTreasure, true);
  assert.equal(s.phase, 'escape');
  assert.equal(s.escape?.challenges.length, 3);
  // movement is frozen during the QTE
  assert.equal(movePlayer(s, CARTHAGE, 'e').events[0]!.kind, 'ignored');
  // stage 1 perfect, stage 2 a miss (voyager tolerates 2), stage 3 good
  const c1 = currentEscapeChallenge(s)!;
  s = resolveEscapeStage(s, judgeTimingBar(c1, (c1.perfectStart + c1.perfectEnd) / 2)).state;
  const c2 = currentEscapeChallenge(s)!;
  assert.equal(c2.kind, 'sequence');
  s = resolveEscapeStage(s, judgeSequence(c2, ['ArrowUp'], 1)).state;
  assert.equal(s.phase, 'escape');
  const c3 = currentEscapeChallenge(s)!;
  const goodSpot = c3.greenStart + 0.001 < c3.perfectStart ? c3.greenStart + 0.001 : c3.greenEnd - 0.001;
  const last = resolveEscapeStage(s, judgeTimingBar(c3, goodSpot));
  s = last.state;
  assert.ok(last.events.some((e) => e.kind === 'escaped'));
  assert.equal(s.phase, 'escaped');
  assert.equal(s.tiles[s.player.y * s.width + s.player.x], 'exit');
  const out = expeditionRewards(s, CARTHAGE)!;
  assert.equal(out.unlocksMateId, 'mate-tariq');
  assert.ok(out.trinket.id.startsWith('trinket-'));
  assert.equal(out.fameTotal, CARTHAGE.rewards.fame);
});

test('expedition #1: captain tier — one miss fails, retry keeps the treasure, all-perfect earns the bonus', () => {
  const s0 = createExpedition(CARTHAGE, { difficulty: 'captain', seed: 7 });
  let s = run(CARTHAGE, s0, CARTHAGE_WALKTHROUGH).state;
  assert.equal(s.escape?.allowedMisses, 0);
  s = resolveEscapeStage(s, 'miss').state;
  assert.equal(s.phase, 'failed');
  assert.equal(expeditionRewards(s, CARTHAGE), undefined);
  s = retryEscape(s, CARTHAGE);
  assert.equal(s.phase, 'escape');
  assert.equal(s.hasTreasure, true);
  assert.equal(s.escape?.stageIndex, 0);
  for (let i = 0; i < 3; i++) {
    const c = currentEscapeChallenge(s)!;
    const grade = c.kind === 'sequence' ? judgeSequence(c, c.keys, 0.1) : judgeTimingBar(c, (c.perfectStart + c.perfectEnd) / 2);
    assert.equal(grade, 'perfect');
    s = resolveEscapeStage(s, grade).state;
  }
  assert.equal(s.phase, 'escaped');
  assert.equal(expeditionRewards(s, CARTHAGE)!.fameTotal, CARTHAGE.rewards.fame + CARTHAGE.rewards.captainPerfectBonusFame);
});

test('escape QTE: voyager windows are wider and longer than captain; seeded layout replays exactly', () => {
  const v = createEscape(CARTHAGE, 'voyager', 3, 1);
  const c = createEscape(CARTHAGE, 'captain', 3, 1);
  for (let i = 0; i < 3; i++) {
    const vc = v.challenges[i]!;
    const cc = c.challenges[i]!;
    assert.ok(vc.greenEnd - vc.greenStart > cc.greenEnd - cc.greenStart);
    assert.ok(vc.perfectEnd - vc.perfectStart > cc.perfectEnd - cc.perfectStart);
    assert.ok(vc.timeLimitSec > cc.timeLimitSec);
    assert.ok(vc.greenStart >= 0 && vc.greenEnd <= 1 && cc.greenStart >= 0 && cc.greenEnd <= 1);
    assert.ok(vc.perfectStart >= vc.greenStart && vc.perfectEnd <= vc.greenEnd);
  }
  assert.deepEqual(createEscape(CARTHAGE, 'captain', 3, 1), c, 'same seed → same windows');
  assert.notDeepEqual(createEscape(CARTHAGE, 'captain', 3, 2).challenges, c.challenges, 'retry attempt reshuffles');
  const bar = c.challenges[0]!;
  assert.equal(judgeTimingBar(bar, bar.greenStart - 0.01), 'miss');
  assert.equal(judgeSequence(c.challenges[1]!, c.challenges[1]!.keys, 99), 'miss', 'too slow');
});

test('expedition engine: bronze mirror redirects the sunbeam onto a sensor that opens a stone door; block fills a pit', () => {
  const mini: ExpeditionLevel = {
    ...CARTHAGE,
    id: 'test-mirror',
    rows: ['######', '#S.M.#', '#@...#', '#.DR.#', '#.Bo.#', '#..o.#', '######'],
    levers: [],
    journalOrder: [],
    doors: [{ at: [2, 3], sensors: [[3, 3]] }],
    mirrors: [{ at: [3, 1], slant: '/' }],
    sunbeams: [{ at: [1, 1], dir: 'e' }],
  };
  let s = createExpedition(mini);
  assert.deepEqual(s.litSensors, []);
  assert.deepEqual(s.openDoors, []);
  assert.ok(s.beamCells.includes('2,1') && !s.beamCells.includes('3,2'), "'/' sends the eastbound beam north into the wall");
  assert.equal(movePlayer(s, mini, 'e').events[0]!.kind, 'moved');
  // closed stone door blocks the way
  assert.deepEqual(run(mini, s, ['s', 'e']).events, ['moved', 'bump']);
  // stand under the mirror, bump north to face it, rotate it
  s = run(mini, s, ['e', 'e', 'n']).state;
  assert.deepEqual([s.player.x, s.player.y, s.player.facing], [3, 2, 'n']);
  const rot = interact(s, mini);
  s = rot.state;
  assert.ok(rot.events.some((e) => e.kind === 'mirror-rotated'));
  assert.ok(rot.events.some((e) => e.kind === 'door-opened'));
  assert.deepEqual(s.litSensors, ['3,3']);
  assert.ok(s.beamCells.includes('3,2'));
  const view = expeditionView(s, mini);
  assert.equal(view.cells[3 * 6 + 3]!.lit, true);
  assert.equal(view.cells[3 * 6 + 2]!.open, true);
  assert.equal(view.cells[1 * 6 + 3]!.slant, '\\');
  assert.deepEqual(interact(s, mini).state.openDoors, [], 'rotating back closes the door');

  // pits: the player cannot step in; a pushed block fills one and becomes floor
  const p = run(mini, createExpedition(mini), ['s', 's', 'e']);
  assert.deepEqual(p.events, ['moved', 'moved', 'pushed']);
  assert.equal(p.state.blocks.length, 0);
  assert.equal(p.state.tiles[4 * 6 + 3], 'floor');
  const after = run(mini, p.state, ['e', 'e', 'w', 'w']);
  assert.deepEqual(after.events, ['moved', 'moved', 'moved', 'moved']);
  const bump = movePlayer(run(mini, p.state, ['s']).state, mini, 'e');
  assert.deepEqual(bump.events, [{ kind: 'bump', tile: 'pit' }]);
});
