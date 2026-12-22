// Text map: building letters per region, legend respects the region, unambiguous wide rulers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PortOp } from '../src/port/ops.ts';
import { applyOps, createPort } from '../src/port/ops.ts';
import { letterPool, renderTextMap } from '../src/port/textmap.ts';

test('letter pool: unique single chars, none reserved on the map, enough for big towns', () => {
  const pool = letterPool();
  assert.equal(new Set(pool).size, pool.length);
  assert.ok(pool.every((c) => [...c].length === 1));
  for (const r of ['N', '@', '+', '~', 'Q', 'c', '*', '#', '|']) assert.ok(!pool.includes(r), r);
  assert.ok(pool.length >= 120, String(pool.length));
});

test('100 buildings all get distinct letters; a region letters and lists only its buildings', () => {
  const ops: PortOp[] = [{ op: 'setSpawn', x: 0.5, z: 0.5 }];
  for (let i = 0; i < 100; i++) ops.push({ op: 'addBuilding', building: { id: `h${i}`, x: 1 + (i % 10) * 3, z: 1 + Math.floor(i / 10) * 3, w: 2, d: 2, floors: 1, roof: 'flat', wall: 'plaster' } });
  const L = applyOps(createPort({ name: 'town', width: 32, depth: 32 }), ops);
  const full = renderTextMap(L, { layer: 'objects' });
  const legend = full.split('\n').filter((l) => / h\d+ house 2x2@/.test(l));
  assert.equal(legend.length, 100);
  assert.equal(new Set(legend.map((l) => l[0])).size, 100);
  assert.ok(!full.includes('+ '), 'no building fell back to +');

  const r = renderTextMap(L, { layer: 'objects', region: { x: 4, z: 4, w: 5, d: 2 } }); // h11, h12 (and nothing else)
  const rl = r.split('\n').filter((l) => / h\d+ house/.test(l));
  assert.deepEqual(rl.map((l) => l.split(' ')[1]), ['h11', 'h12']);
  assert.deepEqual(rl.map((l) => l[0]), ['A', 'B']);
  assert.match(r, /^4 AAgBB$/m);
});

test('rulers on maps wider than 100 columns show hundreds', () => {
  const L = createPort({ name: 'wide', width: 120, depth: 6 });
  const lines = renderTextMap(L).split('\n');
  const [h, t, o] = [lines[1], lines[2], lines[3]];
  const col = (x: number) => 2 + x; // "<z> " prefix is 2 chars for 1-digit rows
  assert.equal(h[col(0)], '0');
  assert.equal(h[col(100)], '1');
  assert.equal(h[col(105)], ' ');
  assert.equal(t[col(110)], '1');
  assert.equal(o[col(119)], '9');
  // region starting past 100 labels its first column fully
  const r = renderTextMap(L, { region: { x: 103, z: 0, w: 10, d: 2 } }).split('\n');
  assert.equal(r[1].trim()[0], '1');
  assert.equal(r[2].trim()[0], '0');
  assert.equal(r[3].trim().slice(0, 3), '345');
  // narrow maps keep the old 2-row ruler
  assert.equal(renderTextMap(createPort({ name: 'n', width: 20, depth: 6 })).split('\n')[3].slice(0, 2), '0 ');
});
