// Prop behaviour comes from registry traits (styles.ts PROP_TYPES), not from type names;
// boat ship types; every committed port is unchanged by both.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { analyzeLayout, corridorAt, hiddenMap, walkGraph } from '../src/port/analyze.ts';
import { formatPort, parsePort } from '../src/port/format.ts';
import { checkLayout, validateLayout, type BoatProp, type PortLayout } from '../src/port/layout.ts';
import { applyOps, createPort, type PortOp } from '../src/port/ops.ts';
import { BOAT_KINDS, PROP_OCCLUDER_BY_STYLE, PROP_TYPES, SAIL_STATES, propOccluderHeight, propTraits, withPropTraits, type PropTraits } from '../src/port/styles.ts';
import { renderTextMap } from '../src/port/textmap.ts';
import { revOf } from '../tools/portFiles.ts';
import { syncNpcRegistry, syncPropRegistry } from '../tools/contentFiles.ts';
import { makeWalkMap } from '../src/port/walk.ts';

const PORTS = fileURLToPath(new URL('../src/content/ports/', import.meta.url));

test('every registry prop declares all traits', () => {
  for (const p of PROP_TYPES as readonly Record<string, unknown>[]) {
    const where = `PROP_TYPES ${String(p.id)}`;
    assert.ok(p.footprint === 'cell' || p.footprint === 'free', `${where}.footprint`);
    assert.ok(p.surface === 'land' || p.surface === 'water', `${where}.surface`);
    assert.equal(typeof p.blocks, 'boolean', `${where}.blocks`);
    assert.ok(p.occluderHeight === null || (typeof p.occluderHeight === 'number' && p.occluderHeight > 0), `${where}.occluderHeight`);
    assert.equal(typeof p.glyph, 'string', `${where}.glyph`);
    if (p.footprint === 'free') assert.equal(p.blocks, false, `${where}: a free prop cannot block a cell`);
  }
  for (const [style, o] of Object.entries(PROP_OCCLUDER_BY_STYLE))
    for (const [type, h] of Object.entries(o)) {
      assert.ok(propTraits(type).occluderHeight !== null, `${style}.${type} overrides a non-occluder`);
      assert.equal(propOccluderHeight(type, style), h);
    }
  assert.throws(() => propTraits('dragon'), /unknown prop type/);
  // the values the analysis used before traits existed
  assert.deepEqual([propOccluderHeight('wall', 'iberian'), propOccluderHeight('tower', 'iberian')], [3.4 + 0.45, 4.6 + 0.45]);
  assert.deepEqual([propOccluderHeight('wall', 'arabian'), propOccluderHeight('tower', 'arabian')], [3.6 + 0.45, 5.0 + 0.45]);
  assert.equal(propOccluderHeight('wall', 'chinese'), 3.4 + 0.45); // styles without a kit build as iberian
});

// Two synthetic combinations, injected over existing ids so the validator accepts the files:
// 'fountain' becomes a gate arch (walk-through, tall), 'tower' a balustrade (blocking, hides nothing).
const ARCH: PropTraits = { footprint: 'cell', surface: 'land', blocks: false, occluderHeight: 4 };
const BALUSTRADE: PropTraits = { footprint: 'cell', surface: 'land', blocks: true, occluderHeight: null };
const synthetic = <T>(fn: () => T) => withPropTraits({ fountain: ARCH, tower: BALUSTRADE }, fn);

/** 16x16 grass (level 2); a row of `type` props across x = 0..15 at z = 8; spawn south of it. */
function rowOf(type: 'fountain' | 'tower', extra: PortOp[] = []): PortLayout {
  const ops: PortOp[] = [{ op: 'setSpawn', x: 4.5, z: 12.5 }];
  for (let x = 0; x < 16; x++) ops.push({ op: 'addProp', prop: { type, x, z: 8 } });
  return applyOps(createPort({ name: 't', width: 16, depth: 16 }), [...ops, ...extra]);
}

test('synthetic traits: walk map, reachability, hidden map, corridors and door cells follow the traits', () =>
  synthetic(() => {
    const arch = rowOf('fountain');
    const bal = rowOf('tower');

    // walk map (engine) + walk graph (analysis)
    assert.equal(makeWalkMap(arch).heightAt(3.5, 8.5), 0.5);
    assert.equal(makeWalkMap(bal).heightAt(3.5, 8.5), null);
    assert.equal(walkGraph(arch).walkable[8 * 16 + 3], 1);
    assert.equal(walkGraph(bal).walkable[8 * 16 + 3], 0);

    // reachability: the balustrade row cuts the map in two, the arches do not
    assert.equal(analyzeLayout(arch).stats.unreachableCells, 0);
    assert.equal(analyzeLayout(bal).stats.unreachableCells, 16 * 8);

    // hidden map at yaw 0: 4 units above the ground hide k - 0.5 < 4 * 1.28 => 5 rows north of the arch row
    const hidden = (L: PortLayout) => [...hiddenMap(L, 0).hidden].reduce((a, b) => a + b, 0);
    assert.equal(hidden(arch), 16 * 5);
    assert.equal(hidden(bal), 0);
    assert.equal(hiddenMap(arch, 0).by[5 * 16 + 3], -2 - 3); // props[3] hides cell 3,5

    // corridor bounds: only blocking props with a height bound a street; neither of these does
    assert.equal(corridorAt(arch, 3, 6).runZ, 16);
    assert.equal(corridorAt(bal, 3, 6).runZ, 16);
    withPropTraits({ tower: { ...BALUSTRADE, occluderHeight: 1 } }, () => assert.equal(corridorAt(rowOf('tower'), 3, 6).runZ, 8));

    // door cells, NPCs and the spawn: free of BLOCKING props only
    const inn: PortOp = { op: 'addBuilding', building: { id: 'inn', kind: 'inn', x: 2, z: 5, w: 3, d: 3, floors: 1, roof: 'flat', wall: 'plaster' } }; // door cell 3,8
    assert.equal(checkLayout(formatToRaw(rowOf('fountain', [inn]))).problems.length, 0);
    assert.throws(() => rowOf('tower', [inn]), /door cell 3,8 is blocked by a prop \(tower\)/);
    assert.doesNotThrow(() => rowOf('fountain', [{ op: 'addNpc', npc: { x: 6, z: 8 } }, { op: 'setSpawn', x: 7.5, z: 8.5 }]));
    assert.throws(() => rowOf('tower', [{ op: 'addNpc', npc: { x: 6, z: 8 } }]), /npcs\[0\] must stand on a free land cell .*holds a prop \(tower\)/);
    // a walk-through prop still owns its cell: no second prop there
    assert.throws(() => rowOf('fountain', [{ op: 'addProp', prop: { type: 'lantern', x: 3, z: 8 } }]), /shares cell 3,8 with another prop \(fountain\)/);
  }));

const formatToRaw = (L: PortLayout) => JSON.parse(formatPort(L));

test('boat ship types: defaults, kind-sized hulls, sails, formatter omits defaults', () => {
  const water = applyOps(createPort({ name: 'b', width: 30, depth: 12 }), [{ op: 'setSpawn', x: 2.5, z: 1.5 }, { op: 'paint', rect: { x: 0, z: 4, w: 30, d: 8 }, ground: 'water', level: 0 }]);
  const L = applyOps(water, [
    { op: 'addProp', prop: { type: 'boat', x: 3.5, z: 6 } },
    { op: 'addProp', prop: { type: 'boat', x: 15, z: 8, kind: 'caravel', sails: 'set' } },
    { op: 'addProp', prop: { type: 'boat', x: 25, z: 9, kind: 'nau', length: 18, heading: 'x' } },
  ]);
  const [skiff, caravel, nau] = L.props as BoatProp[];
  assert.deepEqual([skiff.kind, skiff.sails, skiff.length, skiff.beam], ['skiff', 'furled', 5, 1.6]);
  const cv = BOAT_KINDS.find((k) => k.id === 'caravel')!;
  assert.deepEqual([caravel.kind, caravel.sails, caravel.length, caravel.beam], ['caravel', 'set', cv.length, cv.beam]);
  assert.deepEqual([nau.kind, nau.length, nau.beam], ['nau', 18, 6]);
  const text = formatPort(L);
  assert.match(text, /\{ "type": "boat", "x": 3\.5, "z": 6, "length": 5, "beam": 1\.6, "heading": "x" \}/); // defaults omitted
  assert.match(text, /"heading": "x", "kind": "caravel", "sails": "set" \}/);
  assert.match(text, /"length": 18, "beam": 6, "heading": "x", "kind": "nau" \}/);
  assert.equal(formatPort(parsePort(text)), text);
  // validation
  const raw = formatToRaw(L);
  raw.props[0].kind = 'galleon';
  raw.props[1].sails = 'reefed';
  const p = checkLayout(raw).problems.join('\n');
  assert.match(p, /props\[0\]\.kind must be one of skiff\|fishing\|caravel\|nau/);
  assert.match(p, /props\[1\]\.sails must be one of furled\|set/);
  assert.deepEqual(SAIL_STATES.map((s) => s.id), ['furled', 'set']);
  // patches: change the kind and take its size by clearing length/beam
  const M = applyOps(L, [{ op: 'updateProp', at: { x: 3, z: 6 }, patch: { kind: 'fishing', length: null, beam: null } }]);
  assert.deepEqual([M.props[0].type === 'boat' && M.props[0].length, M.props[0].type === 'boat' && M.props[0].beam], [7, 2.2]);
  // text map legend names the kinds once a non-default kind is present
  assert.match(renderTextMap(L, { layer: 'objects' }), /= boat \(1 skiff, 1 caravel, 1 nau\)/);
  const onlySkiffs = applyOps(water, [{ op: 'addProp', prop: { type: 'boat', x: 3.5, z: 6 } }]);
  assert.match(renderTextMap(onlySkiffs, { layer: 'objects' }), /= boat {2}@ spawn/); // unchanged legend for existing ports
});

// ---------------- guard: committed ports are unchanged ----------------
// tests/fixtures/port-analysis.json: per port its file rev, warnings and stats. Taken before prop
// traits existed; regenerated since only where a change was intended (sample-dock after its fix;
// the Lisbons and style tests after the tower-height model and again after the per-style height
// model of src/port/heights.ts). New stats fields and these finding
// kinds are extra.
const ADDED_SINCE_SNAPSHOT = new Set(['door-blocked', 'stairs-entry']);
function assertSubset(actual: unknown, expected: unknown, where: string): void {
  if (expected !== null && typeof expected === 'object' && !Array.isArray(expected)) {
    assert.ok(actual !== null && typeof actual === 'object', where);
    for (const [k, v] of Object.entries(expected)) assertSubset((actual as Record<string, unknown>)[k], v, `${where}.${k}`);
  } else if (Array.isArray(expected)) {
    assert.ok(Array.isArray(actual) && actual.length === expected.length, `${where} length`);
    expected.forEach((v, i) => assertSubset((actual as unknown[])[i], v, `${where}[${i}]`));
  } else assert.deepEqual(actual, expected, where);
}
test('every committed port validates, round-trips byte for byte and keeps its analysis snapshot', () => {
  const snap = JSON.parse(readFileSync(fileURLToPath(new URL('./fixtures/port-analysis.json', import.meta.url)), 'utf8')) as Record<string, unknown>;
  // the committed ports place catalogue props: load their definitions (src/content/props)
  syncPropRegistry(undefined, true);
  syncNpcRegistry(undefined, true); // and are peopled by the archetypes of src/content/npcs
  const files = readdirSync(PORTS).filter((f) => f.endsWith('.json')).sort();
  assert.ok(files.length >= 7);
  for (const f of files) {
    const id = f.slice(0, -5);
    const text = readFileSync(PORTS + f, 'utf8');
    const L = validateLayout(JSON.parse(text));
    assert.equal(formatPort(L), text, `${f} round trip`);
    // a port added or edited after its snapshot is only checked for the round trip (its content is
    // judged by port:check); the snapshot guards the analysis code, not the maps
    if (snap[id] === undefined || (snap[id] as { rev?: string }).rev !== revOf(text)) continue;
    const a = JSON.parse(JSON.stringify(analyzeLayout(L))) as { findings: { key: string; text: string }[]; stats: unknown };
    const old = snap[id] as { warnings: string[]; stats: unknown };
    // every number in the snapshot is unchanged (fields added since are extra) ...
    assertSubset(a.stats, old.stats, `${f} stats`);
    // ... and so are the warnings, apart from kinds of finding added since the snapshot
    assert.deepEqual(a.findings.filter((x) => !ADDED_SINCE_SNAPSHOT.has(x.key)).map((x) => x.text), old.warnings, `${f} warnings`);
  }
  for (const id of ['lisbon', 'sample-dock', 'style-test-large']) assert.ok(snap[id], `snapshot has ${id}`);
});
