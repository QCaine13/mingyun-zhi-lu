// Port format v3 (docs/6-design README §G5): zones, NPC ids/routines, population, spots, prop
// placement — schema, gates, ops, formatter, migration, analysis, text map.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { analyzeLayout, npcPresent, populationSummary, zoneCells } from '../src/port/analyze.ts';
import { formatPort, parsePort } from '../src/port/format.ts';
import { DEFAULT_NPC_ARCHETYPE, FORMAT_VERSION, NPC_BUDGETS, V3_ENABLED, checkLayout, validateLayout, withV3Enabled, type PortLayout } from '../src/port/layout.ts';
import { applyOps, createPort, nextNpcId, type PortOp } from '../src/port/ops.ts';
import { ROUTINE_VERBS, withPropTraits } from '../src/port/styles.ts';
import { renderTextMap } from '../src/port/textmap.ts';
import { migrateText } from '../tools/migrate/ports-v3.ts';
import { renderPreview } from '../tools/port-mcp/preview.ts';

const PORTS = fileURLToPath(new URL('../src/content/ports/', import.meta.url));
/** 20x16 grass (level 2), a tavern with a door, a lantern; spawn at 1.5,14.5 */
const base = (ops: PortOp[] = []) =>
  applyOps(createPort({ name: 'v3', width: 20, depth: 16 }), [
    { op: 'setSpawn', x: 1.5, z: 14.5 },
    { op: 'addBuilding', building: { id: 'tavern', kind: 'tavern', x: 8, z: 2, w: 4, d: 3, floors: 1, roof: 'flat', wall: 'plaster' } },
    { op: 'addProp', prop: { type: 'lantern', x: 3, z: 3, id: 'lamp-1' } },
    { op: 'addZone', zone: { id: 'square', label: '广场', tags: ['plaza', 'market'], rects: [{ x: 2, z: 7, w: 8, d: 5 }] } },
    ...ops,
  ]);
const raw = (L: PortLayout) => JSON.parse(formatPort(L));
const problems = (r: unknown) => checkLayout(r).problems.join('\n');

test('format: writes 3, reads 1/2/3; older files get npc-1, npc-2 … ids', () => {
  assert.equal(FORMAT_VERSION, 3);
  const L = base([{ op: 'addNpc', npc: { x: 5, z: 12 } }, { op: 'addNpc', npc: { x: 6, z: 12, palette: 'plum' } }]);
  const r = raw(L);
  assert.equal(r.format, 3);
  assert.deepEqual(r.npcs.map((n: { id: string }) => n.id), ['npc-1', 'npc-2']);
  // the same file as format 2 without ids reads to the same layout
  const v2 = { ...r, format: 2, npcs: r.npcs.map(({ id: _id, ...n }: { id: string }) => n) };
  delete v2.zones;
  const L2 = validateLayout(v2);
  assert.deepEqual(L2.npcs, L.npcs);
  assert.equal(L2.format, 3);
  // v3 requires ids, unique
  const noId = { ...r, npcs: [{ x: 5, z: 12 }] };
  assert.match(problems(noId), /npcs\[0\]\.id is required in format 3 \(e\.g\. "npc-1"\)/);
  assert.match(problems({ ...r, npcs: [r.npcs[0], { ...r.npcs[1], id: 'npc-1' }] }), /npcs\[1\]\.id "npc-1" is used by more than one npc/);
  assert.match(problems({ ...r, npcs: [{ ...r.npcs[0], id: 'Bad Id' }] }), /npcs\[0\]\.id must match/);
  assert.match(problems({ ...r, format: 4 }), /format must be 1, 2 or 3/);
});

test('zones: valid shape round-trips; grid, tags, ids, rects and walkable cells are checked', () => {
  const L = base();
  assert.deepEqual(L.zones, [{ id: 'square', label: '广场', tags: ['plaza', 'market'], rects: [{ x: 2, z: 7, w: 8, d: 5 }] }]);
  const text = formatPort(L);
  assert.match(text, /"zones": \[\n {4}\{ "id": "square", "label": "广场", "tags": \["plaza", "market"\], "rects": \[\{ "x": 2, "z": 7, "w": 8, "d": 5 \}\] \}\n {2}\]/);
  assert.equal(formatPort(parsePort(text)), text);
  assert.equal(zoneCells(L, L.zones[0]).length, 40);
  const r = raw(L);
  const zone = (z: object) => problems({ ...r, zones: [{ ...r.zones[0], ...z }] });
  assert.match(zone({ rects: [{ x: 15, z: 7, w: 8, d: 2 }] }), /zones\[0\] \(square\)\.rects\[0\] 15,7 8x2 leaves the 20x16 grid/);
  assert.match(zone({ tags: ['harbour'] }), /tags\[0\] must be one of quay\|work/);
  assert.match(zone({ tags: ['plaza', 'plaza'] }), /lists "plaza" twice/);
  assert.match(zone({ rects: [] }), /rects must be an array of 1\.\.64/);
  assert.match(zone({ label: '' }), /label must be a non-empty string/);
  assert.match(zone({ id: 'Square' }), /zones\[0\]\.id must match/);
  assert.match(problems({ ...r, zones: [r.zones[0], r.zones[0]] }), /zones\[1\]\.id "square" is used by more than one zone/);
  assert.match(zone({ rects: [{ x: 8, z: 2, w: 4, d: 3 }] }), /zones\[0\] \(square\) has no walkable cell/); // all tavern
  // ops: update / remove; zones shift with resize
  const U = applyOps(L, [{ op: 'updateZone', id: 'square', patch: { label: '新广场', tags: null } }]);
  assert.deepEqual([U.zones[0].label, U.zones[0].tags], ['新广场', []]);
  assert.deepEqual(applyOps(L, [{ op: 'removeZone', id: 'square' }]).zones, []);
  assert.throws(() => applyOps(L, [{ op: 'removeZone', id: 'plaza' }]), /no zone with id "plaza"/);
  const R = applyOps(L, [{ op: 'resize', width: 24, depth: 20, dx: 2, dz: 3, ground: 'grass', level: 2 }]);
  assert.deepEqual(R.zones[0].rects[0], { x: 4, z: 10, w: 8, d: 5 });
  // a building over the whole zone now fails, naming the zone
  assert.throws(() => applyOps(L, [{ op: 'addBuilding', building: { x: 2, z: 7, w: 8, d: 5, floors: 1, roof: 'flat', wall: 'plaster' } }]), /zones\[0\] \(square\) has no walkable cell/);
});

test('population: spawners per zone and period; references and limits', () => {
  const L = base([
    { op: 'addPopulation', population: { id: 'crowd', archetype: ['townsman', 'townswoman', 'child'], zone: 'square', count: { day: 10, dusk: 5 }, routineOverride: [{ when: '*', do: 'wander', zone: 'square', pause: [3, 12] }] } },
    { op: 'addPopulation', population: { id: 'porters', archetype: 'stevedore', zone: 'square', count: { dawn: 3, day: 6, dusk: 2, night: 0 }, seed: 7 } },
  ]);
  assert.deepEqual(L.population[0].count, { dawn: 0, day: 10, dusk: 5, night: 0 });
  assert.equal(L.population[0].seed, 0);
  const text = formatPort(L);
  assert.match(text, /\{ "id": "crowd", "archetype": \["townsman", "townswoman", "child"\], "zone": "square", "count": \{ "dawn": 0, "day": 10, "dusk": 5, "night": 0 \}, "routineOverride": \[\{ "when": "\*", "do": "wander", "zone": "square", "pause": \[3, 12\] \}\] \}/);
  assert.match(text, /"count": \{ "dawn": 3, "day": 6, "dusk": 2, "night": 0 \}, "seed": 7 \}/);
  assert.equal(formatPort(parsePort(text)), text);
  const r = raw(L);
  const pop = (o: object) => problems({ ...r, population: [{ ...r.population[1], ...o }] });
  assert.match(pop({ zone: 'quay' }), /population\[0\] \(porters\)\.zone refers to zone "quay", which does not exist/);
  assert.match(pop({ archetype: 'pirate' }), /archetype must be one of sailor\|stevedore/);
  assert.match(pop({ archetype: [] }), /archetype must be one or a non-empty list/);
  assert.match(pop({ count: { noon: 3 } }), /unknown period "noon"/);
  assert.match(pop({ count: { day: NPC_BUDGETS.perSpawner + 1 } }), new RegExp(`count\\.day must be <= ${NPC_BUDGETS.perSpawner}`));
  assert.match(problems({ ...r, population: [r.population[1], r.population[1]] }), /population\[1\]\.id "porters" is used by more than one spawner/);
  // a referenced zone cannot be removed: the error names the referrer
  assert.throws(() => applyOps(L, [{ op: 'removeZone', id: 'square' }]), /population\[0\] \(crowd\)\.zone refers to zone "square", which does not exist/);
  const U = applyOps(L, [{ op: 'updatePopulation', id: 'porters', patch: { count: { day: 4 } } }, { op: 'removePopulation', id: 'crowd' }]);
  assert.deepEqual([U.population.length, U.population[0].count.day, U.population[0].count.dawn], [1, 4, 0]);
});

test('routines: N1 verbs, one step per period, per-verb fields, targets', () => {
  const steps = [
    { when: 'dawn', do: 'goto', target: 'zone:square' },
    { when: 'day', do: 'carry', from: 'prop:lamp-1', to: 'door:tavern', item: 'crate' },
    { when: 'dusk', do: 'goto', target: 'door:tavern', then: 'enter' },
    { when: 'night', do: 'patrol', path: [[2, 12], [9, 12]] },
  ];
  const L = base([{ op: 'addNpc', npc: { x: 5, z: 12, archetype: 'watchman', routine: steps as never } }]);
  assert.deepEqual(L.npcs[0].routine, steps);
  assert.equal(L.npcs[0].archetype, 'watchman');
  const text = formatPort(L);
  assert.equal(formatPort(parsePort(text)), text);
  const r = raw(L);
  const rt = (st: object[]) => problems({ ...r, npcs: [{ ...r.npcs[0], routine: st }] });
  assert.match(rt([{ when: 'day', do: 'idle' }, { when: 'day', do: 'absent' }]), /routine\[1\]: a second step for "day"/);
  assert.match(rt([{ when: 'noon', do: 'idle' }]), /routine\[0\]\.when must be one of dawn\|day\|dusk\|night\|\*/);
  assert.match(rt([{ when: 'day', do: 'dance' }]), /routine\[0\]\.do must be one of idle\|wander/);
  assert.match(rt([{ when: 'day', do: 'wander' }]), /routine\[0\]: wander needs "zone"/);
  assert.match(rt([{ when: 'day', do: 'goto', target: 'zone:square', zone: 'square' }]), /routine\[0\]: "zone" is not a field of goto/);
  assert.match(rt([{ when: 'day', do: 'goto', target: 'zone:square', then: 'enter' }]), /then "enter" needs a door: target/);
  assert.match(rt([{ when: 'day', do: 'goto', target: 'door:church' }]), /routine\[0\]\.target refers to door "church", which does not exist/);
  assert.match(rt([{ when: 'day', do: 'goto', target: 'prop:lamp-9' }]), /refers to prop "lamp-9"/);
  assert.match(rt([{ when: 'day', do: 'goto', target: 'edge:up' }]), /edge must be north\|south\|east\|west/);
  assert.match(rt([{ when: 'day', do: 'goto', target: 'church' }]), /must be "<kind>:<ref>"/);
  assert.match(rt([{ when: 'day', do: 'patrol', zone: 'square', path: [[1, 1], [2, 2]] }]), /patrol needs exactly one of zone, path/);
  assert.match(rt([{ when: 'day', do: 'patrol', path: [[1, 1]] }]), /path must be 2\.\.32 \[x, z\] cells/);
  assert.match(rt([{ when: 'day', do: 'wander', zone: 'square', pause: [5, 1] }]), /pause must be \[min, max\]/);
  assert.match(rt([{ when: 'day', do: 'carry', from: 'zone:square', to: 'door:tavern', item: 'gold' }]), /item must be one of crate/);
  assert.match(rt([]), /routine must be an array of 1\.\.16 steps/);
  assert.match(problems({ ...r, npcs: [{ ...r.npcs[0], archetype: 'pirate' }] }), /npcs\[0\]\.archetype must be one of/);
  // presence per period; '*' covers the rest
  const n = { ...L.npcs[0], routine: [{ when: 'day' as const, do: 'idle' as const }, { when: '*' as const, do: 'absent' as const }] };
  assert.deepEqual(['dawn', 'day', 'dusk', 'night'].map((p) => npcPresent(n, p as never)), [false, true, false, false]);
  assert.equal(npcPresent({ ...n, routine: undefined }, 'night'), true);
  assert.equal(DEFAULT_NPC_ARCHETYPE, 'sailor');
});

test('gates: unsupported v3 fields are rejected naming the phase; the table flips them', () => {
  const L = base([{ op: 'addNpc', npc: { x: 5, z: 12 } }]);
  const r = raw(L);
  // every verb the registry gates sits behind an existing table entry
  for (const v of ROUTINE_VERBS) assert.ok(`verb:${v.phase}` in V3_ENABLED, v.id);
  assert.deepEqual(
    Object.entries(V3_ENABLED).filter(([, v]) => v.enabled).map(([k]) => k),
    ['zones', 'npcIds', 'npcArchetype', 'npcRoutine', 'population', 'spots', 'propId', 'propRot', 'propAttach', 'propSpan', 'placementRect', 'placementWall', 'placementSpan', 'placementRoof', 'verb:N1', 'verb:N4'],
  );
  // the N4 gates (on since phase N4) still reject naming the phase when switched off
  withV3Enabled({ spots: false, 'verb:N4': false }, () => {
    assert.match(problems({ ...r, npcs: [{ ...r.npcs[0], routine: [{ when: 'day', do: 'sit', zone: 'quay' }] }] }), /routine verb sit: specified in format 3 but not supported yet \(enabled by phase N4\)/);
    assert.match(problems({ ...r, spots: [{ id: 'gangway', kind: 'load', x: 5, z: 12 }] }), /spots\[0\]: activity spots: specified in format 3 but not supported yet \(enabled by phase N4\)/);
  });
  assert.match(problems({ ...r, npcs: [{ ...r.npcs[0], x: 5.5 }] }), /npcs\[0\] at 5\.5,12: fractional NPC positions: specified .* phase N1/);
  // the P2 gates (on since phase P2) still reject naming the phase when switched off
  const prop = (o: object) => problems({ ...r, props: [{ ...r.props[0], ...o }] });
  const P2_OFF = { propRot: false, propAttach: false, propSpan: false, placementRect: false } as const;
  withV3Enabled(P2_OFF, () => {
    assert.match(prop({ rot: 90 }), /props\[0\]\.rot: prop rotation \(rot\): specified .* phase P2/);
    assert.match(prop({ attach: { building: 'tavern', side: 'south', t: 0.5, h: 2 } }), /props\[0\]\.attach: wall-attached props \(attach\): specified .* phase P2/);
    assert.match(prop({ span: [{ building: 'tavern', side: 'south', t: 0.3, h: 2 }, { x: 4, z: 9, h: 2 }] }), /props\[0\]\.span: spanned props \(span\): specified .* phase P2/);
  });
  withV3Enabled(P2_OFF, () =>
    withPropTraits({ jars: { footprint: 'rect', surface: 'land', blocks: true, occluderHeight: null } }, () =>
      assert.match(problems({ ...r, props: [...r.props, { type: 'jars', x: 4, z: 9 }] }), /props\[1\] \(jars\): placement kind 'rect': specified .* phase P2/),
    ),
  );
  // on: a cell type takes no anchors and (code core) no rot — the placement rules live in tests/prop-placement.test.ts
  assert.match(prop({ rot: 90 }), /props\[0\]\.rot: lantern cannot be rotated/);
  assert.match(prop({ attach: { building: 'tavern', side: 'south', t: 0.5, h: 2 } }), /props\[0\] \(lantern\) is a cell prop: attach and span are only for wall, roof and span props/);

  // on (phase N4): the same data validates with the specified rules
  {
    const S = validateLayout({ ...r, spots: [{ id: 'gangway', kind: 'load', x: 6, z: 12, facing: 'down' }, { id: 'lamp', kind: 'talk', prop: { id: 'lamp-1' } }], npcs: [{ ...r.npcs[0], routine: [{ when: 'day', do: 'work', at: 'spot:gangway' }] }] });
    assert.deepEqual(S.spots[1], { id: 'lamp', kind: 'talk', prop: { id: 'lamp-1' } });
    assert.equal(formatPort(parsePort(formatPort(S))), formatPort(S));
    assert.match(problems({ ...r, spots: [{ id: 'x', kind: 'load', prop: { at: [0, 0] } }] }), /prop\.at must be the \[x, z\] cell of a prop/);
    assert.match(problems({ ...r, npcs: [{ ...r.npcs[0], routine: [{ when: 'day', do: 'work', at: 'spot:nowhere' }] }] }), /refers to spot "nowhere"/);
  }
  withV3Enabled({ npcFractional: true }, () => {
    const F = validateLayout({ ...r, npcs: [{ ...r.npcs[0], x: 5.5, z: 12.25 }] });
    assert.equal(F.npcs[0].x, 5.5);
    // the body (radius 0.3) must stay on free land: standing point 8.0,4.6 touches the tavern (x 8..11, z 2..4)
    assert.match(problems({ ...r, npcs: [{ ...r.npcs[0], x: 7.5, z: 4.1 }] }), /npcs\[0\] must stand on free land \(body radius 0\.3\): 8,4 is inside building tavern/);
    assert.match(problems({ ...r, npcs: [{ ...r.npcs[0], x: 5.5 }, { ...r.npcs[0], id: 'npc-2', x: 5.9 }] }), /npcs\[1\] stands within 0\.6 of npc-1/);
  });
});

test('ops: npc and prop ids, address by id or cell', () => {
  const L = base([{ op: 'addNpc', npc: { x: 5, z: 12 } }, { op: 'addNpc', npc: { x: 6, z: 12, id: 'friar-1' } }, { op: 'addNpc', npc: { x: 7, z: 12 } }]);
  assert.deepEqual(L.npcs.map((n) => n.id), ['npc-1', 'friar-1', 'npc-2']);
  assert.equal(nextNpcId(L), 'npc-3');
  const M = applyOps(L, [
    { op: 'updateNpc', id: 'friar-1', patch: { archetype: 'friar', facing: 'up' } },
    { op: 'removeNpc', at: { x: 5, z: 12 } },
    { op: 'updateProp', id: 'lamp-1', patch: { x: 4 } },
  ]);
  assert.deepEqual(M.npcs.map((n) => [n.id, n.archetype ?? '-', n.facing]), [['friar-1', 'friar', 'up'], ['npc-2', '-', 'down']]);
  assert.equal(M.props[0].x, 4);
  assert.throws(() => applyOps(L, [{ op: 'updateNpc', id: 'friar-1', patch: { id: null } }]), /an npc id cannot be cleared/);
  assert.throws(() => applyOps(L, [{ op: 'removeNpc', id: 'friar' }]), /no npc with id "friar" \(similar: friar-1\)/);
  assert.throws(() => applyOps(L, [{ op: 'addProp', prop: { type: 'barrel', x: 4, z: 4, id: 'lamp-1' } }]), /props\[1\]\.id "lamp-1" is used by more than one prop/);
  assert.throws(() => applyOps(L, [{ op: 'addNpc', npc: { x: 8, z: 12, id: 'npc-1' } }]), /"npc-1" is used by more than one npc/);
});

test('analysis: unreachable zones, headcount budgets, per-zone stats', () => {
  // a fenced pocket at x 15..18, z 7..9 (walls of barrels) is a zone no one can reach
  const fence: PortOp[] = [];
  for (let x = 14; x <= 19; x++) for (const z of [6, 10]) fence.push({ op: 'addProp', prop: { type: 'barrel', x, z } });
  for (let z = 7; z <= 9; z++) for (const x of [14, 19]) fence.push({ op: 'addProp', prop: { type: 'barrel', x, z } });
  const L = base([
    ...fence,
    { op: 'addZone', zone: { id: 'pocket', label: '死角', rects: [{ x: 15, z: 7, w: 4, d: 3 }] } },
    { op: 'addPopulation', population: { id: 'a', archetype: 'vendor', zone: 'square', count: { day: 30 } } },
    { op: 'addPopulation', population: { id: 'b', archetype: 'merchant', zone: 'square', count: { day: 20, dusk: 1 } } },
    { op: 'addNpc', npc: { x: 5, z: 13, routine: [{ when: 'night', do: 'absent' }] } },
  ]);
  const a = analyzeLayout(L);
  const keys = a.findings.map((f) => f.key);
  assert.ok(keys.includes('zone-unreachable'), keys.join(','));
  assert.match(a.findings.find((f) => f.key === 'zone-unreachable')?.text ?? '', /^zone pocket "死角" \(first rect at 15,7\) has no walkable cell reachable from the spawn/);
  assert.match(a.findings.find((f) => f.key === 'population-budget')?.text ?? '', /^zone square at 2,7: 50 NPCs at day \(budget 40 per zone/);
  assert.deepEqual(a.stats.population.byPeriod, { dawn: 1, day: 51, dusk: 2, night: 0 });
  assert.deepEqual(populationSummary(L).byZone.square, { dawn: 0, day: 50, dusk: 1, night: 0 });
  const sq = a.stats.zones.find((z) => z.id === 'square');
  assert.deepEqual([sq?.cells, sq?.walkable, sq?.reachable, sq?.coverage], [40, 40, 40, 0]);
  // the port-wide budget
  const big: PortOp[] = [];
  for (let i = 0; i < 3; i++) big.push({ op: 'addZone', zone: { id: `z${i}`, label: `z${i}`, rects: [{ x: 1 + i * 4, z: 12, w: 3, d: 3 }] } }, { op: 'addPopulation', population: { id: `p${i}`, archetype: 'sailor', zone: `z${i}`, count: { day: 40 } } }, { op: 'addPopulation', population: { id: `q${i}`, archetype: 'sailor', zone: `z${i}`, count: { night: 20 } } });
  const B = base(big);
  assert.ok(!analyzeLayout(B).findings.some((f) => /NPCs active at day in the whole port/.test(f.text))); // 120 <= 150
  const C = applyOps(B, [{ op: 'updatePopulation', id: 'p0', patch: { count: { day: 60 } } }, { op: 'updatePopulation', id: 'p1', patch: { count: { day: 60 } } }]);
  assert.ok(analyzeLayout(C).findings.some((f) => /^160 NPCs active at day in the whole port \(budget 150\)/.test(f.text)));
});

test('text map zones layer and preview overlay', () => {
  const L = base([{ op: 'addZone', zone: { id: 'lane', label: '小巷', tags: ['street'], rects: [{ x: 12, z: 6, w: 6, d: 1 }, { x: 17, z: 7, w: 1, d: 4 }] } }]);
  const m = renderTextMap(L, { layer: 'zones' });
  assert.match(m, /^ 6 ggggggggggggBBBBBBgg$/m);
  assert.match(m, /^ 7 ggAAAAAAAAgggggggBgg$/m);
  assert.match(m, /^A square "广场" \[plaza,market\] 8x5@2,7$/m);
  assert.match(m, /^B lane "小巷" \[street\] 6x1@12,6 \+ 1x4@17,7$/m);
  // a region letters only the zones it touches
  assert.match(renderTextMap(L, { layer: 'zones', region: { x: 12, z: 5, w: 8, d: 3 } }), /^A lane "小巷"/m);
  assert.match(renderTextMap(createPort({ name: 'n', width: 6, depth: 6 }), { layer: 'zones' }), /\(no zones\)/);
});

test('migration: v2 -> v3 changes only the format line and adds npc ids; repo ports are all v3', () => {
  const v2 = '{\n  "format": 2,\n' + formatPort(base([{ op: 'addNpc', npc: { x: 5, z: 12 } }, { op: 'removeZone', id: 'square' }])).split('\n').slice(2).join('\n').replace('{ "id": "npc-1", ', '{ ');
  const m = migrateText(v2);
  assert.equal(m.from, 2);
  assert.equal(m.changed, true);
  assert.match(m.text, /^\{\n {2}"format": 3,/);
  assert.match(m.text, /\{ "id": "npc-1", "x": 5, "z": 12/);
  assert.deepEqual(migrateText(m.text), { text: m.text, from: 3, changed: false });
  for (const f of readdirSync(PORTS).filter((f) => f.endsWith('.json'))) {
    const t = readFileSync(PORTS + f, 'utf8');
    assert.match(t, /^\{\n {2}"format": 3,/, f);
    // ports gain zones, crowds and named NPCs after the migration, so only the format and validity are fixed here
    const L = parsePort(t);
    assert.ok(new Set(L.npcs.map((n) => n.id)).size === L.npcs.length, f);
  }
  const p = renderPreview(base(), { overlay: 'zones', scale: 4 });
  assert.match(p.legend, /overlay zones: 1=square "广场" \[plaza,market\]/);
});
