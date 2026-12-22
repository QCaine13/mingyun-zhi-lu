import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DISCOVERIES } from '../src/play/catalog.ts';
import {
  CASE_FUNCHAL_SUGAR_QUARANTINE as CASE2,
  CHART_TARGETS,
  DEBATE_CASES,
  EXPEDITIONS,
  EXPEDITION_AZORES_LIGHTHOUSE as AZORES,
  JOURNAL_CLUES,
  LAYTON_PUZZLES,
  MAX_HINT_COINS,
  PACK2_PUZZLES,
  PUZZLE_PACKS,
  addClue,
  checkRoute,
  checkScale,
  createExpedition,
  createJournal,
  createPuzzleProgress,
  currentEscapeChallenge,
  currentStatement,
  debateView,
  expeditionRewards,
  getPuzzle,
  interact,
  investigateSpot,
  judgeSequence,
  judgeTimingBar,
  mergeChartFragments,
  movePlayer,
  presentEvidence,
  pressStatement,
  recordDebateSolved,
  recordExpeditionCleared,
  recordPuzzleSolved,
  resolveEscapeStage,
  restorePuzzleProgress,
  serializePuzzleProgress,
  startDebate,
  startPuzzle,
  stepStatement,
  submitAnswer,
  unlockNextHint,
  validatePuzzleAnswer,
  type AstrolabeDialPuzzle,
  type CipherLedgerPuzzle,
  type CompassRoutePuzzle,
  type DebateState,
  type ExpDir,
  type ExpeditionState,
  type JournalState,
  type LaytonPuzzle,
  type LogicChoicePuzzle,
  type QteDifficulty,
  type ScaleBalancePuzzle,
} from '../src/puzzle/index.ts';

// criteria from outside src/puzzle (D12 lesson)
const TEN_PORTS = ['lisbon', 'lagos', 'cadiz', 'ceuta', 'tunis', 'funchal', 'safi', 'las-palmas', 'angra', 'ribeira-grande'];
const SIX_MATES = ['mate-inacio', 'mate-beatriz', 'mate-yusuf', 'mate-helena', 'mate-rodrigo', 'mate-tariq'];
const ATLANTIC = ['cadiz', 'funchal', 'safi', 'las-palmas', 'angra', 'ribeira-grande'];

function portBuildingKinds(portId: string): Set<string> {
  const json = JSON.parse(readFileSync(new URL(`../src/content/ports/${portId}.json`, import.meta.url), 'utf8')) as { buildings?: { kind: string }[] };
  return new Set((json.buildings ?? []).map((b) => b.kind));
}

// ---------------------------------------------------------------------------
// Shared ids & static scan
// ---------------------------------------------------------------------------

test('pack 2: totals, shared ids and real buildings', () => {
  assert.equal(DEBATE_CASES.length, 3);
  assert.equal(EXPEDITIONS.length, 3);
  assert.equal(PUZZLE_PACKS.length, 2);
  assert.equal(LAYTON_PUZZLES.length, 16);
  assert.equal(new Set(LAYTON_PUZZLES.map((p) => p.id)).size, 16);
  for (const s of CASE2.spots) {
    assert.ok(['funchal', 'safi'].includes(s.portId), s.id);
    if (s.buildingKind !== 'dock') assert.ok(portBuildingKinds(s.portId).has(s.buildingKind), `${s.id}: ${s.portId} has no ${s.buildingKind}`);
    assert.ok(JOURNAL_CLUES.some((c) => c.id === s.unlocksClueId), s.id);
  }
  assert.deepEqual(new Set(CASE2.spots.map((s) => s.portId)), new Set(['funchal', 'safi']));
  assert.ok(new Set(CASE2.spots.map((s) => s.period)).size >= 2, 'day and night spots');
  assert.equal(CASE2.rewards.unlocksMateId, 'mate-helena');
  for (const c of JOURNAL_CLUES) assert.ok(TEN_PORTS.includes(c.sourcePortId), c.id);
  // the mates referenced anywhere in pack content come from the §4 table
  const mates = new Set<string>([
    ...DEBATE_CASES.map((c) => c.rewards.unlocksMateId),
    ...EXPEDITIONS.map((e) => e.rewards.unlocksMateId),
    ...LAYTON_PUZZLES.flatMap((p) => (p.unlocksMateId ? [p.unlocksMateId] : [])),
  ]);
  for (const m of mates) assert.ok(SIX_MATES.includes(m), m);
  assert.deepEqual([...mates].sort(), [...SIX_MATES].sort(), 'all six mates now have a puzzle hook');
});

test('static scan: src/puzzle has no Math.random / Date.now / DOM / three', () => {
  const dir = new URL('../src/puzzle/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.ts'));
  assert.ok(files.includes('progress.ts'));
  for (const f of files) {
    const src = readFileSync(new URL(f, dir), 'utf8');
    for (const bad of [/Math\.random/, /Date\.now/, /\bdocument\./, /\bwindow\./, /from ['"]three/, /HTMLElement/, /localStorage/]) {
      assert.equal(bad.test(src), false, `${f} matches ${bad}`);
    }
  }
});

// ---------------------------------------------------------------------------
// Case #2
// ---------------------------------------------------------------------------

function cursorTo(state: DebateState, id: string): DebateState {
  let s = state;
  for (let i = 0; i < 10; i++) {
    if (currentStatement(s, CASE2).id === id) return s;
    s = stepStatement(s, CASE2, 1);
  }
  throw new Error(`statement ${id} not visible`);
}

function collectCase2(): JournalState {
  let j = createJournal();
  // night-only spots refuse the day
  assert.equal(investigateSpot(j, CASE2, 'spot-funchal-dock-casebook', 'day').reason, 'wrong-period');
  assert.equal(investigateSpot(j, CASE2, 'spot-funchal-warehouse-ledger', 'day').reason, 'wrong-period');
  const visits: [string, 'day' | 'night'][] = [
    ['spot-funchal-dock-casebook', 'night'],
    ['spot-funchal-harbor-draft', 'day'],
    ['spot-safi-warehouse-provisions', 'day'],
    ['spot-funchal-warehouse-ledger', 'night'],
  ];
  for (const [spot, period] of visits) {
    const r = investigateSpot(j, CASE2, spot, period);
    assert.equal(r.ok, true, spot);
    j = r.journal;
  }
  return j;
}

test('case #2: funchal–safi investigation, two rounds of press & present, solved for mate-helena', () => {
  assert.equal(CASE2.rounds.length, 2);
  const total = CASE2.rounds.reduce((n, r) => n + r.statements.length, 0);
  assert.ok(total >= 6 && total <= 8);
  const emotions = new Set(['neutral', 'confident', 'shocked', 'sweat']);
  for (const r of CASE2.rounds) for (const s of r.statements) assert.ok(emotions.has(s.emotion) && emotions.has(s.press.emotion), s.id);
  // every hidden statement is revealed by a press and carries a contradiction
  for (const r of CASE2.rounds) {
    for (const s of r.statements.filter((x) => x.hidden)) {
      assert.ok(r.statements.some((x) => x.press.revealsStatementId === s.id), s.id);
      assert.ok(s.contradiction, s.id);
    }
  }

  const j = collectCase2();
  assert.equal(startDebate(CASE2, createJournal()).ok, false);
  let s = startDebate(CASE2, j).state!;

  // round 1
  s = presentEvidence(cursorTo(s, 'c2-r1-s1-symptoms'), CASE2, j, 'clue-sugar-hoard-ledger').state;
  assert.equal(s.credibility, 4, 'wrong evidence costs one');
  let r = presentEvidence(s, CASE2, j, 'clue-helena-casebook');
  assert.equal(r.event.kind, 'objection');
  s = r.state;
  assert.equal(debateView(s, CASE2).statementCount, 3, 'hidden line not yet revealed');
  s = pressStatement(cursorTo(s, 'c2-r1-s2-order'), CASE2, j).state;
  assert.equal(currentStatement(s, CASE2).id, 'c2-r1-s2b-drafted-after');
  r = presentEvidence(s, CASE2, j, 'clue-quarantine-order-draft');
  assert.equal(r.event.kind, 'objection');
  if (r.event.kind === 'objection') assert.equal(r.event.roundCleared, true);
  s = r.state;
  assert.equal(s.roundIndex, 1);

  // round 2: a wrong present is answered by the baron who is testifying, not the clerk
  const blunder = presentEvidence(cursorTo(s, 'c2-r2-s3-helena'), CASE2, j, 'clue-helena-casebook');
  assert.equal(blunder.event.kind, 'penalty');
  if (blunder.event.kind === 'penalty') {
    assert.equal(blunder.event.line.speakerId, 'npc-alvaro-pestana');
    assert.equal(blunder.event.line.portraitKey, 'npc-alvaro-pestana');
  }
  s = blunder.state;
  s = presentEvidence(cursorTo(s, 'c2-r2-s1-african-plague'), CASE2, j, 'clue-safi-provision-log').state;
  s = pressStatement(cursorTo(s, 'c2-r2-s2-no-sale'), CASE2, j).state;
  r = presentEvidence(s, CASE2, j, 'clue-sugar-hoard-ledger');
  assert.equal(r.event.kind, 'objection');
  if (r.event.kind === 'objection') assert.equal(r.event.solved, true);
  s = r.state;
  assert.equal(s.phase, 'solved');

  // settle through progress: once, idempotent
  let progress = createPuzzleProgress();
  const first = recordDebateSolved(progress, CASE2, s);
  assert.equal(first.newlySolved, true);
  assert.equal(first.rewards?.unlocksMateId, 'mate-helena');
  assert.ok(first.rewards?.portTrust.some((t) => t.portId === 'funchal' && t.delta > 0));
  assert.ok(first.rewards?.portTrust.some((t) => t.portId === 'safi' && t.delta > 0));
  progress = first.progress;
  assert.deepEqual(progress.unlockedMateIds, ['mate-helena']);
  const again = recordDebateSolved(progress, CASE2, s);
  assert.equal(again.newlySolved, false);
  assert.equal(again.rewards, undefined);
  assert.equal(again.progress, progress);
});

// ---------------------------------------------------------------------------
// Layton pack #2
// ---------------------------------------------------------------------------

function byId<T extends LaytonPuzzle>(id: string): T {
  const p = getPuzzle(id);
  assert.ok(p, id);
  return p as T;
}

test('pack #2: 8 puzzles, all 5 kinds, Atlantic ports, Rodrigo trial, distinct from pack #1', () => {
  const pack = PUZZLE_PACKS.find((p) => p.id === 'pack-atlantic-routes')!;
  assert.equal(pack.puzzles.length, 8);
  assert.deepEqual(pack.puzzles, PACK2_PUZZLES);
  assert.deepEqual(new Set(pack.puzzles.map((p) => p.kind)), new Set(['scale-balance', 'astrolabe-dial', 'compass-route', 'cipher-ledger', 'logic-choice']));
  for (const p of pack.puzzles) {
    assert.ok(ATLANTIC.includes(p.locationPortId), p.id);
    assert.equal(p.hints.length, 3);
  }
  const rodrigo = pack.puzzles.filter((p) => p.unlocksMateId === 'mate-rodrigo');
  assert.equal(rodrigo.length, 1);
  assert.equal(rodrigo[0]!.locationPortId, 'cadiz');
  const pack1 = PUZZLE_PACKS[0]!.puzzles;
  for (const p of pack.puzzles) for (const q of pack1) assert.notEqual(p.prompt, q.prompt);
});

test('pack #2: every answer derived independently', () => {
  // 01 gunner's quadrant: plumb line reads true elevation — heel is a distractor; 12 points over 90°
  const quad = byId<AstrolabeDialPuzzle>('lb2-01-gunner-quadrant');
  const perPoint = 90 / 12;
  assert.equal(validatePuzzleAnswer(quad, { value: 45 / perPoint }), true);
  assert.equal(validatePuzzleAnswer(quad, { value: (45 + 7.5) / perPoint }), false, 'correcting for heel is the trap');

  // 02 Polaris 3.5° above the pole: lat = altitude − 3.5
  const polaris = byId<AstrolabeDialPuzzle>('lb2-02-pole-star');
  assert.equal(validatePuzzleAnswer(polaris, { value: 18.5 - 3.5 }), true);
  assert.equal(validatePuzzleAnswer(polaris, { value: 18.5 + 3.5 }), false);

  // 03 all weights used: brute force every split, exactly one balances
  const sugar = byId<ScaleBalancePuzzle>('lb2-03-sugar-weights');
  let balanced = 0;
  for (let mask = 0; mask < 2 ** sugar.weights.length; mask++) {
    const left: number[] = [];
    const right: number[] = [];
    sugar.weights.forEach((_, i) => ((mask >> i) & 1 ? left : right).push(i));
    const sum = (ix: number[]) => ix.reduce((s, i) => s + sugar.weights[i]!, 0);
    const ok = sugar.leftLoad + sum(left) === sugar.rightLoad + sum(right);
    assert.equal(checkScale(sugar, { left, right }), ok);
    if (ok) balanced++;
  }
  assert.equal(balanced, 1);

  // 04 route: DFS, exactly one legal path under the east wind, more without it
  const route = byId<CompassRoutePuzzle>('lb2-04-trade-wind-sweep');
  const d: Record<ExpDir, [number, number]> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
  const solve = (forbid: ExpDir | null) => {
    const h = route.rows.length;
    const w = route.rows[0]!.length;
    let open = 0;
    let sx = 0;
    let sy = 0;
    route.rows.forEach((row, y) => [...row].forEach((c, x) => {
      if (c !== '#') open++;
      if (c === 'S') [sx, sy] = [x, y];
    }));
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
    walk(sx, sy, new Set([`${sx},${sy}`]), []);
    return out;
  };
  const legal = solve(route.windFrom);
  assert.equal(legal.length, 1);
  assert.equal(checkRoute(route, { moves: legal[0]! }), true);
  const free = solve(null);
  assert.ok(free.length > 1);
  assert.equal(checkRoute(route, { moves: free.find((p) => p.includes('e'))! }), false);

  // 05 arroba ledger: 32 arráteis per arroba, recompute the total from the quantities
  const ledger = byId<CipherLedgerPuzzle>('lb2-05-arroba-ledger');
  const qty = ledger.material.slice(0, 4).map((l) => Number(/(\d+) 阿罗巴/.exec(l)![1]));
  const total = qty.reduce((a, b) => a + b, 0) * 32;
  assert.equal(validatePuzzleAnswer(ledger, { text: String(total) }), true);
  assert.equal(validatePuzzleAnswer(ledger, { text: '1282' }), false, "the clerk's total is wrong");

  // 06 Polybius: build the square, check the SAFI crib, decode the body
  const note = byId<CipherLedgerPuzzle>('lb2-06-polybius-note');
  const square = 'ABCDEFGHIKLMNOPQRSTUVWXYZ';
  const decode = (t: string) =>
    t
      .split(' / ')
      .map((w) => w.split(' ').map((n) => square[(Number(n[0]) - 1) * 5 + Number(n[1]) - 1]).join(''))
      .join(' ');
  assert.equal(decode(note.material[1]!.split('：')[1]!), 'SAFI');
  const plain = decode(note.material[0]!.split('：')[1]!);
  assert.equal(validatePuzzleAnswer(note, { text: plain }), true);
  assert.equal(validatePuzzleAnswer(note, { text: 'AGUA MA' }), false);

  // 07 mislabelled crates: draw one loaf; a mixed crate can yield either colour
  const crates = byId<LogicChoicePuzzle>('lb2-07-sugar-crates');
  const labels = ['white', 'brown', 'mixed'];
  const outcomes: Record<string, string[]> = { white: ['white'], brown: ['brown'], mixed: ['white', 'brown'] };
  const perms = [
    ['white', 'brown', 'mixed'],
    ['white', 'mixed', 'brown'],
    ['brown', 'white', 'mixed'],
    ['brown', 'mixed', 'white'],
    ['mixed', 'white', 'brown'],
    ['mixed', 'brown', 'white'],
  ].filter((p) => p.every((c, i) => c !== labels[i])); // all labels wrong
  const works = labels.filter((_, draw) => {
    const seenBy = new Map<string, Set<string>>();
    for (const p of perms) {
      for (const o of outcomes[p[draw]!]!) {
        const set = seenBy.get(o) ?? new Set<string>();
        set.add(p.join());
        seenBy.set(o, set);
      }
    }
    return [...seenBy.values()].every((set) => set.size === 1);
  });
  assert.deepEqual(works, ['mixed']);
  assert.equal(validatePuzzleAnswer(crates, { choiceId: works[0]! }), true);
  for (const o of crates.options) if (o.id !== 'mixed') assert.equal(validatePuzzleAnswer(crates, { choiceId: o.id }), false);

  // 08 only the smuggler's captain lies
  const smug = byId<LogicChoicePuzzle>('lb2-08-smuggler-caravel');
  const claims: Record<string, (x: string) => boolean> = {
    a: (x) => x === 'b' || x === 'd',
    b: (x) => x === 'c',
    c: (x) => x !== 'c' && x !== 'a',
    d: (x) => x === 'b' || x === 'c',
  };
  const culprits = smug.options.map((o) => o.id).filter((x) => Object.entries(claims).every(([who, f]) => (who === x ? !f(x) : f(x))));
  assert.deepEqual(culprits, ['b']);
  assert.equal(validatePuzzleAnswer(smug, { choiceId: 'b' }), true);
  for (const o of smug.options) if (o.id !== 'b') assert.equal(validatePuzzleAnswer(smug, { choiceId: o.id }), false);
});

test('pack #2: wrong answers rejected, 3 hints, solve once — progress pays coins and Rodrigo only the first time', () => {
  const wrongs: Record<string, Parameters<typeof submitAnswer>[2]> = {
    'scale-balance': { left: [], right: [0] },
    'astrolabe-dial': { value: 1 },
    'compass-route': { moves: ['w'] },
    'cipher-ledger': { text: 'NADA' },
    'logic-choice': { choiceId: 'nobody' },
  };
  let progress = createPuzzleProgress(0);
  for (const p of PACK2_PUZZLES) {
    let session = startPuzzle(p);
    let journal = createJournal(3);
    const w = submitAnswer(session, p, wrongs[p.kind]!);
    assert.equal(w.correct, false, p.id);
    session = w.session;
    for (let lvl = 1; lvl <= 3; lvl++) {
      const h = unlockNextHint(session, p, journal);
      assert.equal(h.hint, p.hints[lvl - 1], p.id);
      session = h.session;
      journal = h.journal;
    }
    assert.equal(unlockNextHint(session, p, journal).ok, false);
    session = submitAnswer(session, p, p.solution).session;
    assert.equal(session.solved, true, p.id);
    const before = progress.journal.hintCoins;
    const first = recordPuzzleSolved(progress, p, session);
    assert.equal(first.newlySolved, true);
    assert.equal(first.progress.journal.hintCoins, before + p.rewardHintCoins);
    progress = first.progress;
    const again = recordPuzzleSolved(progress, p, session);
    assert.equal(again.newlySolved, false);
    assert.equal(again.progress.journal.hintCoins, progress.journal.hintCoins, 'no coin farming');
  }
  assert.deepEqual(progress.unlockedMateIds, ['mate-rodrigo']);
  assert.equal(progress.solvedPuzzleIds.length, 8);
  // an unsolved session settles nothing
  const p = PACK2_PUZZLES[0]!;
  assert.equal(recordPuzzleSolved(createPuzzleProgress(), p, startPuzzle(p)).newlySolved, false);
});

// ---------------------------------------------------------------------------
// Expedition #2
// ---------------------------------------------------------------------------

type Action = ExpDir | 'use';
const AZORES_WALKTHROUGH: Action[] = [
  'w', 'w', 'use', // 西闸
  'e', 'e', 'e', 'e', 'e', 's', 'use', // 南闸（面朝南）
  'e', 'use', // 东闸 → 潮池排空
  'n', 'n', 'w', 'w', // 涉过排空的潮池到石块下方
  'n', // 推石块填平断崖深坑
  'n', 'n', // 走过填平的坑到铜镜旁
  'e', 'use', // 面向铜镜，转镜引光
  'n', 'w', 'w', 'n', 'w', 'w', // 穿过石门取测天杖
];

function run(state: ExpeditionState, actions: Action[]) {
  let s = state;
  const events: string[] = [];
  for (const a of actions) {
    const r = a === 'use' ? interact(s, AZORES) : movePlayer(s, AZORES, a);
    s = r.state;
    for (const e of r.events) events.push(e.kind);
  }
  return { state: s, events };
}

test('expedition #2: three Atlantic bearings reveal the Azores cave at the catalog site', () => {
  const target = CHART_TARGETS.find((t) => t.id === 'chart-azores-beacon-cave')!;
  assert.equal(target.revealsExpeditionId, AZORES.id);
  const ports = target.fragmentClueIds.map((id) => JOURNAL_CLUES.find((c) => c.id === id)!.sourcePortId);
  assert.equal(new Set(ports).size, 3);
  for (const p of ports) assert.ok(ATLANTIC.includes(p), p);
  const azores = DISCOVERIES.find((d) => d.id === 'azores')!;
  assert.ok(Math.abs(target.lonLat[0] - azores.location[0]) < 0.3 && Math.abs(target.lonLat[1] - azores.location[1]) < 0.3);
  let j = createJournal();
  for (const id of target.fragmentClueIds.slice(0, 2)) j = addClue(j, id);
  assert.equal(mergeChartFragments(j, target).revealed, false);
  j = addClue(j, target.fragmentClueIds[2]);
  assert.equal(mergeChartFragments(j, target).newlyRevealed, true);
  assert.equal(AZORES.nearPortId, 'angra');
  assert.equal(AZORES.siteId, 'azores');
  assert.equal(AZORES.rewards.discoveryId, 'azores');
  assert.equal(AZORES.rewards.unlocksMateId, 'mate-inacio');
  assert.ok(AZORES.journalDiagramHint.length > 0 && AZORES.journalOrder.length === 3);
});

test('expedition #2: uses mirror + sensor door, block-filled pit and ordered sluices; nothing is skippable', () => {
  const s0 = createExpedition(AZORES);
  assert.ok(s0.width >= 8 && s0.width <= 10 && s0.height >= 8 && s0.height <= 10);
  const tiles = new Set(s0.tiles);
  for (const t of ['mirror', 'sunbeam-source', 'light-sensor', 'stone-door', 'pit', 'lever', 'water', 'treasure', 'exit'] as const) assert.ok(tiles.has(t), t);
  assert.ok(s0.blocks.length > 0);
  // movement alone never reaches the treasure
  const seen = new Set<string>();
  const queue = [s0];
  while (queue.length) {
    const s = queue.shift()!;
    assert.equal(s.hasTreasure, false);
    for (const dir of ['n', 's', 'e', 'w'] as ExpDir[]) {
      const n = movePlayer(s, AZORES, dir).state;
      const k = `${n.player.x},${n.player.y},${n.blocks.join('|')}`;
      if (!seen.has(k)) {
        seen.add(k);
        queue.push(n);
      }
    }
  }
  // wrong sluice first → rockfall warning only
  const wrong = run(s0, ['e', 'e', 'e', 'e', 'e', 'e', 'use']);
  assert.ok(wrong.events.includes('rockfall-warning'));
  assert.equal(wrong.state.phase, 'explore');
  // after the pit is filled but before the mirror turns, the door is still shut
  const beforeMirror = run(s0, AZORES_WALKTHROUGH.slice(0, 19));
  assert.ok(beforeMirror.events.includes('pushed'));
  assert.equal(beforeMirror.state.tiles[4 * beforeMirror.state.width + 5], 'floor', 'pit filled by the block');
  assert.deepEqual(beforeMirror.state.openDoors, []);
  assert.deepEqual(beforeMirror.state.litSensors, []);
});

for (const difficulty of ['voyager', 'captain'] as QteDifficulty[]) {
  test(`expedition #2: full walkthrough and 3-stage tidal escape on ${difficulty}`, () => {
    const r = run(createExpedition(AZORES, { difficulty, seed: 11 }), AZORES_WALKTHROUGH);
    for (const ev of ['lever', 'pushed', 'mirror-rotated', 'door-opened', 'treasure']) assert.ok(r.events.includes(ev), ev);
    let s = r.state;
    assert.deepEqual(s.litSensors, ['6,1']);
    assert.equal(s.phase, 'escape');
    assert.equal(s.escape?.challenges.length, 3);
    assert.equal(s.escape?.allowedMisses, difficulty === 'voyager' ? 2 : 0);
    for (let i = 0; i < 3; i++) {
      const c = currentEscapeChallenge(s)!;
      const grade = c.kind === 'sequence' ? judgeSequence(c, c.keys, 0.2) : judgeTimingBar(c, (c.greenStart + c.greenEnd) / 2);
      assert.notEqual(grade, 'miss');
      s = resolveEscapeStage(s, grade).state;
    }
    assert.equal(s.phase, 'escaped');
    const out = expeditionRewards(s, AZORES)!;
    assert.equal(out.unlocksMateId, 'mate-inacio');
    assert.match(out.trinket.zh, /雅各布杖|测天杖/);

    let progress = createPuzzleProgress();
    const first = recordExpeditionCleared(progress, AZORES, s);
    assert.equal(first.newlyCleared, true);
    progress = first.progress;
    assert.deepEqual(progress.unlockedMateIds, ['mate-inacio']);
    const again = recordExpeditionCleared(progress, AZORES, s);
    assert.equal(again.newlyCleared, false);
    assert.equal(again.rewards, undefined);
    // a state still exploring settles nothing
    assert.equal(recordExpeditionCleared(createPuzzleProgress(), AZORES, createExpedition(AZORES)).newlyCleared, false);
  });
}

// ---------------------------------------------------------------------------
// progress.ts snapshot
// ---------------------------------------------------------------------------

test('progress: serialize → restore round-trips exactly', () => {
  let p = createPuzzleProgress(5);
  const puzzle = PACK2_PUZZLES[1]!;
  const session = submitAnswer(startPuzzle(puzzle), puzzle, puzzle.solution).session;
  p = recordPuzzleSolved(p, puzzle, session).progress;
  p = { ...p, journal: addClue(p.journal, 'clue-helena-casebook') };
  const restored = restorePuzzleProgress(serializePuzzleProgress(p));
  assert.deepEqual(restored, p);
  assert.deepEqual(restorePuzzleProgress(JSON.parse(serializePuzzleProgress(p))), p, 'accepts parsed objects too');
});

test('progress: dirty data is cleaned, never throws, and cannot re-farm rewards', () => {
  for (const junk of ['', '{', 'null', '42', '[]', null, undefined, 7, { version: 99 }]) {
    const r = restorePuzzleProgress(junk);
    assert.equal(r.version, 1);
    assert.deepEqual(r.solvedPuzzleIds, []);
  }
  const dirty = {
    version: 1,
    journal: { clueIds: ['clue-seal-wax', 'clue-seal-wax', 'clue-from-mars', 3], revealedTargetIds: ['chart-azores-beacon-cave', 'nope'], hintCoins: 1e9 },
    solvedDebateCaseIds: ['case-02-funchal-sugar-quarantine', 'case-99'],
    solvedPuzzleIds: ['lb2-01-gunner-quadrant', 'lb2-01-gunner-quadrant', 'lb-99'],
    clearedExpeditionIds: 'exp-azores-lighthouse-cave',
    unlockedMateIds: ['mate-rodrigo', 'mate-captain-nemo'],
    claimedRewardIds: ['puzzle:lb2-01-gunner-quadrant', 'gold:9999'],
  };
  const r = restorePuzzleProgress(JSON.stringify(dirty));
  assert.deepEqual(r.journal.clueIds, ['clue-seal-wax']);
  assert.deepEqual(r.journal.revealedTargetIds, ['chart-azores-beacon-cave']);
  assert.equal(r.journal.hintCoins, MAX_HINT_COINS);
  assert.equal(restorePuzzleProgress({ journal: { hintCoins: -4 } }).journal.hintCoins, 0);
  assert.deepEqual(r.solvedPuzzleIds, ['lb2-01-gunner-quadrant']);
  assert.deepEqual(r.solvedDebateCaseIds, ['case-02-funchal-sugar-quarantine']);
  assert.deepEqual(r.clearedExpeditionIds, []);
  // solved entries keep their mate hook even when unlockedMateIds was trimmed
  assert.deepEqual(r.unlockedMateIds, ['mate-rodrigo', 'mate-helena']);
  // a claim without the matching solved entry is restored as solved
  const claimOnly = restorePuzzleProgress({ claimedRewardIds: ['expedition:exp-azores-lighthouse-cave'] });
  assert.deepEqual(claimOnly.clearedExpeditionIds, ['exp-azores-lighthouse-cave']);
  assert.deepEqual(claimOnly.unlockedMateIds, ['mate-inacio']);
  // a case recorded as solved counts as claimed even if the claim list was trimmed
  assert.ok(r.claimedRewardIds.includes('debate:case-02-funchal-sugar-quarantine'));
  assert.ok(!r.claimedRewardIds.includes('gold:9999'));
  const quad = getPuzzle('lb2-01-gunner-quadrant')!;
  const solved = submitAnswer(startPuzzle(quad), quad, quad.solution).session;
  assert.equal(recordPuzzleSolved(r, quad, solved).newlySolved, false, 'restored progress blocks a second payout');
  // a session for a different puzzle settles nothing
  assert.equal(recordPuzzleSolved(createPuzzleProgress(), PACK2_PUZZLES[2]!, solved).newlySolved, false);
});
