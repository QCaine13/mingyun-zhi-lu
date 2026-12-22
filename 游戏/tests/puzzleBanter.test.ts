import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PORT_MARKETS, TRADE_GOODS } from '../src/play/catalog.ts';
import { CORE_OFFICERS } from '../src/play/officers.ts';
import type { SeaHazardKind } from '../src/sail/hazards.ts';
import {
  DEBATE_CASES,
  EXPEDITIONS,
  MATE_ARCS,
  MATE_IDS,
  PORT_TAVERN_LORE,
  PUZZLE_PORT_IDS,
  SEA_WATCH_BANTER,
  createPuzzleProgress,
  getMateMilestoneDialogue,
  pickPortTavernLine,
  pickSeaWatchBanter,
  restorePuzzleProgress,
  type BanterSeaHazard,
  type DayPeriod,
  type MateId,
  type MateMilestone,
} from '../src/puzzle/index.ts';

const EMOTIONS = new Set(['neutral', 'confident', 'shocked', 'sweat']);
const PERIODS: readonly DayPeriod[] = ['dawn', 'day', 'dusk', 'night'];
const HAZARDS: readonly BanterSeaHazard[] = ['clear', 'squall', 'storm-front', 'fog-bank', 'doldrums'];
// compile-time check: the banter literals are exactly the sailing hazard kinds (type-only import, nothing runs)
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const HAZARDS_MATCH_SAIL: Same<BanterSeaHazard, SeaHazardKind> = true;
const MILESTONES: readonly MateMilestone[] = ['enlist', 'homePort', 'promotion'];
// plain-history setting (D7): no supernatural or modern vocabulary in any line
const BANNED = ['魔法', '咒语', '外星', '幽灵', '鬼魂', '诅咒', '公里', '电', '手机', '火车', '机器'];

function allTexts(): string[] {
  return [
    ...PORT_TAVERN_LORE.map((e) => e.text),
    ...Object.values(MATE_ARCS).flatMap((set) => MILESTONES.flatMap((m) => set[m].lines.map((l) => l.text))),
    ...SEA_WATCH_BANTER.flatMap((b) => b.lines.map((l) => l.text)),
  ];
}

// ---------------------------------------------------------------------------
// Tavern lore
// ---------------------------------------------------------------------------

test('tavern lore: >= 30 entries, >= 3 per port in all 10 ports, D22 emotions, valid links', () => {
  assert.ok(PORT_TAVERN_LORE.length >= 30);
  assert.equal(new Set(PORT_TAVERN_LORE.map((e) => e.id)).size, PORT_TAVERN_LORE.length);
  for (const port of PUZZLE_PORT_IDS) {
    const entries = PORT_TAVERN_LORE.filter((e) => e.portId === port);
    assert.ok(entries.length >= 3, `${port} has ${entries.length}`);
    // something to hear at every hour
    for (const p of PERIODS) assert.ok(entries.some((e) => e.period === 'any' || e.period === p), `${port} silent at ${p}`);
  }
  const goods = new Set(TRADE_GOODS.map((g) => g.id));
  const cases = new Set(DEBATE_CASES.map((c) => c.id));
  const ruins = new Set(EXPEDITIONS.map((e) => e.id));
  for (const e of PORT_TAVERN_LORE) {
    assert.ok((PUZZLE_PORT_IDS as readonly string[]).includes(e.portId), e.id);
    assert.ok(EMOTIONS.has(e.emotion), e.id);
    assert.ok(e.text.length >= 30, `${e.id} is too thin`);
    if (e.relatedGoodId) {
      assert.ok(goods.has(e.relatedGoodId), `${e.id}: unknown good ${e.relatedGoodId}`);
      // the good is actually traded in that port's market
      const m = PORT_MARKETS[e.portId]!;
      assert.ok([...m.supplies, ...m.demands, ...m.stock].includes(e.relatedGoodId), `${e.id}: ${e.portId} does not trade ${e.relatedGoodId}`);
    }
    if (e.relatedCaseId) assert.ok(cases.has(e.relatedCaseId), e.id);
    if (e.relatedExpeditionId) assert.ok(ruins.has(e.relatedExpeditionId), e.id);
    if (e.relatedCaseId) assert.ok(DEBATE_CASES.find((c) => c.id === e.relatedCaseId)!.portIds.includes(e.portId), `${e.id}: rumour told far from its case`);
  }
  // every case and ruin is foreshadowed somewhere
  for (const c of cases) assert.ok(PORT_TAVERN_LORE.some((e) => e.relatedCaseId === c), c);
  for (const r of ruins) assert.ok(PORT_TAVERN_LORE.some((e) => e.relatedExpeditionId === r), r);
});

test('tavern lore: deterministic in (port, period, day, seed) and varies across days', () => {
  for (const port of PUZZLE_PORT_IDS) {
    for (const p of PERIODS) {
      const a = pickPortTavernLine(port, p, 17, 99);
      assert.ok(a, `${port}/${p}`);
      assert.equal(pickPortTavernLine(port, p, 17, 99), a);
      assert.equal(a.portId, port);
      assert.ok(a.period === 'any' || a.period === p);
    }
  }
  const seen = new Set<string>();
  for (let day = 0; day < 60; day++) seen.add(pickPortTavernLine('lisbon', 'night', day, 1)!.id);
  assert.ok(seen.size > 1, 'the same line every night would be dull');
});

test('tavern lore: unsolved rumours surface more often; solved ones fall back to everyday lore', () => {
  const rumourId = 'lore-lisbon-santa-clara';
  const rate = (progress?: Parameters<typeof pickPortTavernLine>[4]) => {
    let hits = 0;
    for (let day = 0; day < 400; day++) if (pickPortTavernLine('lisbon', 'night', day, 7, progress)?.id === rumourId) hits++;
    return hits / 400;
  };
  const neutral = rate();
  const unsolved = rate(createPuzzleProgress());
  const solved = rate(restorePuzzleProgress({ solvedDebateCaseIds: ['case-01-lisbon-ceuta-salt'] }));
  assert.ok(unsolved > neutral + 0.15, `unsolved ${unsolved} vs neutral ${neutral}`);
  assert.ok(unsolved > 0.6);
  assert.equal(solved, 0);
  // a cleared ruin's rumour drops out too
  const cleared = restorePuzzleProgress({ clearedExpeditionIds: ['exp-carthage-cistern'] });
  for (let day = 0; day < 100; day++) assert.notEqual(pickPortTavernLine('tunis', 'night', day, 3, cleared)?.id, 'lore-tunis-cistern');
  // with everything resolved there is still something to hear
  const all = restorePuzzleProgress({ solvedDebateCaseIds: DEBATE_CASES.map((c) => c.id), clearedExpeditionIds: EXPEDITIONS.map((e) => e.id) });
  for (const port of PUZZLE_PORT_IDS) for (const p of PERIODS) assert.ok(pickPortTavernLine(port, p, 5, 5, all), `${port}/${p}`);
});

// ---------------------------------------------------------------------------
// Mate arcs
// ---------------------------------------------------------------------------

test('mate arcs: home ports match CORE_OFFICERS.originPort; three milestones each, in the mate’s own voice', () => {
  assert.deepEqual(Object.keys(MATE_ARCS).sort(), [...MATE_IDS].sort());
  for (const id of MATE_IDS) {
    const set = MATE_ARCS[id];
    assert.equal(set.homePortId, CORE_OFFICERS[id].originPort, id);
    for (const m of MILESTONES) {
      const arc = getMateMilestoneDialogue(id, m);
      assert.equal(arc, set[m]);
      assert.equal(arc.mateId, id);
      assert.equal(arc.milestone, m);
      assert.ok(arc.titleZh.length > 0);
      assert.ok(arc.lines.length >= 2 && arc.lines.length <= 4, `${id}/${m}`);
      for (const l of arc.lines) {
        assert.ok(l.speakerId === id || l.speakerId === 'player', `${id}/${m}: stray speaker ${l.speakerId}`);
        assert.ok(EMOTIONS.has(l.emotion));
        assert.equal(l.portraitKey, l.speakerId === 'player' ? 'hero-qsir' : id);
      }
      assert.ok(arc.lines.some((l) => l.speakerId === id), `${id}/${m}: the mate must speak`);
    }
    assert.equal(set.homePort.homePortId, CORE_OFFICERS[id].originPort);
    assert.equal(set.enlist.homePortId, undefined);
    // the name the player knows them by
    assert.ok(CORE_OFFICERS[id].zh.length > 0);
  }
});

// ---------------------------------------------------------------------------
// Night-watch banter
// ---------------------------------------------------------------------------

test('night watch: hazard literals match src/sail SeaHazardKind', () => {
  assert.equal(HAZARDS_MATCH_SAIL, true);
});

test('night watch: >= 12 scripts, each mate in >= 3, >= 4 tied to storm / doldrums / fog, speakers are on the roster', () => {
  assert.ok(SEA_WATCH_BANTER.length >= 12);
  assert.equal(new Set(SEA_WATCH_BANTER.map((b) => b.id)).size, SEA_WATCH_BANTER.length);
  for (const id of MATE_IDS) assert.ok(SEA_WATCH_BANTER.filter((b) => b.requiredMates.includes(id)).length >= 3, id);
  const special = SEA_WATCH_BANTER.filter((b) => b.preferredHazards?.some((h) => h === 'storm-front' || h === 'doldrums' || h === 'fog-bank'));
  assert.ok(special.length >= 4);
  for (const b of SEA_WATCH_BANTER) {
    assert.ok(b.requiredMates.length >= 2 && b.requiredMates.length <= 3, b.id);
    assert.ok(b.lines.length >= 2 && b.lines.length <= 4, b.id);
    for (const l of b.lines) {
      assert.ok((b.requiredMates as readonly string[]).includes(l.speakerId), `${b.id}: ${l.speakerId} is not on watch`);
      assert.ok(EMOTIONS.has(l.emotion));
    }
    for (const m of b.requiredMates) assert.ok(b.lines.some((l) => l.speakerId === m), `${b.id}: ${m} never speaks`);
  }
});

test('night watch: never picks a script whose mates are not all aboard', () => {
  const duo = SEA_WATCH_BANTER.find((b) => b.id === 'watch-powder-ledger')!;
  assert.deepEqual([...duo.requiredMates].sort(), ['mate-rodrigo', 'mate-yusuf']);
  for (const h of HAZARDS) {
    for (let day = 0; day < 50; day++) {
      const solo = pickSeaWatchBanter(['mate-yusuf'], h, day, 4);
      assert.equal(solo, null, 'nobody to talk to');
      const picked = pickSeaWatchBanter(['mate-yusuf', 'mate-helena'], h, day, 4);
      if (picked) for (const m of picked.requiredMates) assert.ok(['mate-yusuf', 'mate-helena'].includes(m));
    }
  }
  assert.equal(pickSeaWatchBanter([], 'clear', 1, 1), null);
});

test('night watch: sea state picks its own scripts first, falls back to general ones, deterministically', () => {
  const crew: MateId[] = [...MATE_IDS];
  for (const h of ['storm-front', 'doldrums', 'fog-bank', 'squall'] as const) {
    for (let day = 0; day < 40; day++) {
      const b = pickSeaWatchBanter(crew, h, day, 8)!;
      assert.ok(b.preferredHazards?.includes(h), `${h} day ${day} picked ${b.id}`);
    }
  }
  // Yusuf + Rodrigo have no storm script together: fall back to their general one
  assert.equal(pickSeaWatchBanter(['mate-yusuf', 'mate-rodrigo'], 'storm-front', 3, 3)?.id, 'watch-powder-ledger');
  // Inácio + Helena only have a storm script: in clear weather nothing fits
  assert.equal(pickSeaWatchBanter(['mate-inacio', 'mate-helena'], 'clear', 3, 3), null);
  // deterministic
  assert.equal(pickSeaWatchBanter(crew, 'clear', 21, 5), pickSeaWatchBanter(crew, 'clear', 21, 5));
  // order of the roster does not matter
  assert.equal(pickSeaWatchBanter([...crew].reverse(), 'fog-bank', 9, 2), pickSeaWatchBanter(crew, 'fog-bank', 9, 2));
  // with the full crew, every mate gets night-watch lines across the voyage
  const heard = new Set<string>();
  for (const h of HAZARDS) for (let day = 0; day < 60; day++) for (const m of pickSeaWatchBanter(crew, h, day, 13)!.requiredMates) heard.add(m);
  assert.deepEqual([...heard].sort(), [...MATE_IDS].sort());
});

// ---------------------------------------------------------------------------
// Compliance
// ---------------------------------------------------------------------------

test('compliance: no supernatural or modern words; banter.ts has no Math.random / Date.now / DOM / three', () => {
  for (const t of allTexts()) for (const w of BANNED) assert.ok(!t.includes(w), `"${w}" in: ${t}`);
  const src = readFileSync(new URL('../src/puzzle/banter.ts', import.meta.url), 'utf8');
  for (const bad of [/Math\.random/, /Date\.now/, /\bdocument\./, /\bwindow\./, /from ['"]three/, /HTMLElement/, /localStorage/, /from ['\"][^'\"]*\/sail\//]) {
    assert.equal(bad.test(src), false, `banter.ts matches ${bad}`);
  }
});
