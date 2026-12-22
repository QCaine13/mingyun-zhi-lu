import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { analyzeLayout, maxStairsHeight } from '../src/port/analyze.ts';
import { parsePort } from '../src/port/format.ts';
import { applyOps, createPort } from '../src/port/ops.ts';
import { renderTextMap } from '../src/port/textmap.ts';

/** 10x10 grass at level 2 with a plateau (level 4 = 0.5 world units higher) on rows 0..2. */
function plateau() {
  return applyOps(createPort({ name: 'p', width: 10, depth: 10 }), [
    { op: 'paint', rect: { x: 0, z: 0, w: 10, d: 3 }, level: 4 },
    { op: 'addBuilding', building: { id: 'tav', kind: 'tavern', x: 3, z: 0, w: 3, d: 2, floors: 1, roof: 'flat', wall: 'plaster' } }, // door cell 4,2
    { op: 'addNpc', npc: { x: 1, z: 1 } },
  ]);
}

test('door behind a 2-level wall is unreachable until stairs are added', () => {
  const L = plateau();
  const a = analyzeLayout(L);
  assert.ok(a.warnings.some((w) => /building tav \(tavern\): door cell 4,2 is not reachable/.test(w)), a.warnings.join('\n'));
  assert.ok(a.warnings.some((w) => /npcs\[0\] at 1,1 is not reachable/.test(w)));
  assert.ok(a.warnings.some((w) => /walkable land cell\(s\) are not reachable/.test(w)));
  assert.ok(a.stats.reachableFraction < 1);

  // stairs on the low side rising toward the plateau (-z): 0.5 + 0.5 = 1.0 meets level 4
  const S = applyOps(L, [{ op: 'addStairs', stairs: { x: 7, z: 3, rise: '-z', height: 0.5 } }]);
  const b = analyzeLayout(S);
  assert.deepEqual(b.warnings, []);
  assert.equal(b.stats.reachableFraction, 1);

  // stairs pointing the wrong way do not help
  const wrong = analyzeLayout(applyOps(L, [{ op: 'addStairs', stairs: { x: 7, z: 3, rise: '+z', height: 0.5 } }]));
  assert.ok(wrong.warnings.some((w) => /door cell 4,2 is not reachable/.test(w)));
});

test('every valid staircase connects (height 1.0 along x, frame-rate independent movement)', () => {
  // plateau 1.0 above the ground (level 6 vs 2) reached by one 1.0-high +x stairs cell
  const L = applyOps(createPort({ name: 'p', width: 10, depth: 10 }), [
    { op: 'paint', rect: { x: 7, z: 0, w: 3, d: 10 }, level: 6 },
    { op: 'addNpc', npc: { x: 8, z: 1 } },
    { op: 'addStairs', stairs: { x: 6, z: 1, rise: '+x', height: 1 } },
  ]);
  const a = analyzeLayout(L);
  assert.deepEqual(a.warnings, []);
  assert.equal(maxStairsHeight('+x'), 1);
  // without the stairs the plateau is cut off
  const B = applyOps(L, [{ op: 'removeStairs', at: { x: 6, z: 1 } }]);
  assert.ok(analyzeLayout(B).warnings.some((w) => /npcs\[0\] at 8,1 is not reachable/.test(w)));
});

test('door cell height mismatch is reported', () => {
  const L = applyOps(createPort({ name: 'p', width: 10, depth: 10 }), [
    { op: 'paint', rect: { x: 0, z: 0, w: 10, d: 3 }, level: 4 },
    { op: 'addStairs', stairs: { x: 8, z: 3, rise: '-z' } },
    // building on the low ground with its door facing the plateau
    { op: 'addBuilding', building: { id: 'shop', kind: 'shop', x: 3, z: 3, w: 3, d: 2, door: 'north', floors: 1, roof: 'flat', wall: 'plaster' } },
  ]);
  const a = analyzeLayout(L);
  assert.ok(a.warnings.some((w) => /building shop \(shop\): door cell 4,2 is 0\.50 above the building base/.test(w)), a.warnings.join('\n'));
});

test('sample stats and reachability', () => {
  const L = parsePort(readFileSync(fileURLToPath(new URL('../src/content/ports/sample-dock.json', import.meta.url)), 'utf8'));
  const { warnings, stats } = analyzeLayout(L);
  assert.equal(stats.lanterns, 10);
  assert.equal(stats.props.bollard, 8);
  assert.deepEqual(stats.buildingKinds, { warehouse: 1, house: 3, tavern: 1, harbor: 1 });
  assert.deepEqual([stats.levelMin, stats.levelMax], [1, 4]);
  assert.equal(stats.ground.water + stats.ground.quay + stats.ground.cobble + stats.ground.grass + stats.ground.sand, 28 * 20);
  // the hill (x >= 22, z <= 8) is reachable through the two stairs; npcs and doors are fine
  assert.ok(!warnings.some((w) => /door cell .* (is not reachable|above|below)|npc/.test(w)), warnings.join('\n'));
  // the bundled sample is clean: every walkable cell is reachable and no warning is left
  assert.equal(stats.unreachableCells, 0);
  assert.deepEqual(stats.unreachableRegions, []);
  assert.deepEqual(warnings, []);
});

test('text map layers', () => {
  const L = applyOps(plateau(), [
    { op: 'addStairs', stairs: { x: 7, z: 3, rise: '-z' } },
    { op: 'addProp', prop: { type: 'lantern', x: 8, z: 5 } },
    { op: 'paint', rect: { x: 0, z: 9, w: 10, d: 1 }, ground: 'water' },
  ]);
  const g = renderTextMap(L);
  assert.match(g, /^ {2}0123456789$/m);
  assert.match(g, /^9 ~~~~~~~~~~$/m);
  const lv = renderTextMap(L, { layer: 'levels' });
  assert.match(lv, /^0 4444444444$/m);
  assert.match(lv, /^3 2222222222$/m);
  assert.match(lv, /^9 ~~~~~~~~~~$/m);
  const o = renderTextMap(L, { layer: 'objects' });
  assert.match(o, /^0 gggAAAgggg$/m);
  assert.match(o, /^1 gNgAAAgggg$/m);
  assert.match(o, /^3 ggggggg\^gg$/m);
  assert.match(o, /^5 ggggg@gg\*g$/m);
  assert.match(o, /^A tav tavern 3x2@3,0 door=S$/m);
  assert.match(o, /\* lantern/);
  const r = renderTextMap(L, { layer: 'objects', region: { x: 2, z: 0, w: 3, d: 2 } });
  assert.match(r, /^ {2}234$/m);
  assert.match(r, /^1 gAA$/m);
});

test('land at level 0 is reported (coplanar with the water plane)', () => {
  const L = applyOps(createPort({ name: 'p', width: 8, depth: 6 }), [{ op: 'paint', rect: { x: 0, z: 0, w: 2, d: 1 }, level: 0 }]);
  const w = analyzeLayout(L).warnings.filter((x) => /level 0/.test(x));
  assert.equal(w.length, 1);
  assert.match(w[0], /^2 land cell\(s\) at level 0 .*first at 0,0/);
  const W = applyOps(L, [{ op: 'paint', rect: { x: 0, z: 0, w: 2, d: 1 }, ground: 'water' }]);
  assert.ok(!analyzeLayout(W).warnings.some((x) => /level 0/.test(x)));
});
