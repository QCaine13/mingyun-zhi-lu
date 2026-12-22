// Density + camera-visibility analysis on small hand-made layouts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DENSITY_TARGETS,
  HIDE_PER_UNIT,
  analyzeLayout,
  buildingTopHeight,
  corridorAt,
  coverageReport,
  hiddenMap,
  unreachableRegions,
  walkGraph,
  type Yaw,
} from '../src/port/analyze.ts';
import type { PortLayout } from '../src/port/layout.ts';
import { applyOps, createPort, type PortOp } from '../src/port/ops.ts';

const port = (w: number, d: number, ops: PortOp[] = []) => applyOps(createPort({ name: 't', width: w, depth: d }), ops); // grass, level 2 (0.5 units)
const hiddenCells = (L: PortLayout, yaw: Yaw, eye = 0): string[] => {
  const m = hiddenMap(L, yaw, eye);
  const out: string[] = [];
  for (let k = 0; k < m.hidden.length; k++) if (m.hidden[k]) out.push(`${k % L.width},${Math.floor(k / L.width)}`);
  return out;
};

test('camera constant: 38° pitch hides ~1.28 cells per unit of height', () => {
  assert.ok(Math.abs(HIDE_PER_UNIT - 1.28) < 0.005, String(HIDE_PER_UNIT));
});

test('buildingTopHeight per roof type (iberian proportions)', () => {
  const L = port(20, 20, [
    { op: 'addBuilding', building: { id: 'g', x: 1, z: 1, w: 4, d: 4, floors: 2, roof: 'gable', wall: 'plaster' } },
    { op: 'addBuilding', building: { id: 'f', x: 6, z: 1, w: 3, d: 3, floors: 1, roof: 'flat', wall: 'plaster' } },
    { op: 'addBuilding', building: { id: 's', x: 10, z: 1, w: 3, d: 3, floors: 1, roof: 'shed', wall: 'plaster' } },
    { op: 'addBuilding', building: { id: 'd', x: 1, z: 8, w: 5, d: 5, floors: 1, roof: 'dome', wall: 'plaster' } },
    { op: 'addBuilding', building: { id: 'h', x: 8, z: 8, w: 6, d: 2, floors: 1, roof: 'hip', wall: 'plaster' } },
  ]);
  const by = (id: string) => buildingTopHeight(L, L.buildings.find((b) => b.id === id)!);
  const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);
  const g = by('g');
  close(g.base, 0.5);
  close(g.eave, 0.5 + 2 * 2.4);
  close(g.top, g.eave + 0.46 * 2); // ridge over the middle of a 4-deep span
  close(by('f').top, 0.5 + 2.4 + 0.57);
  close(by('s').top, 0.5 + 2.4 + 0.36 * (3 + 0.3)); // shed: the high eave stands over the north wall by the 0.3 overhang's rise
  close(by('h').top, 0.5 + 2.4 + 0.46 * 1); // hip: limited by the 2-deep side
  const d = by('d');
  assert.ok(d.top > d.eave + 2 && d.top < d.eave + 4, String(d.top - d.eave)); // drum + dome of radius 1.8
});

test('hidden map: a flat 1-floor block hides 4 rows behind it, per yaw', () => {
  // top 2.97 above the ground => hides cells whose distance k - 0.5 < 2.97 * 1.28 = 3.8, i.e. k <= 4
  const L = port(20, 20, [{ op: 'setSpawn', x: 1.5, z: 1.5 }, { op: 'addBuilding', building: { id: 'blk', x: 8, z: 8, w: 4, d: 4, floors: 1, roof: 'flat', wall: 'plaster' } }]);
  const rows = (cells: string[]) => [...new Set(cells.map((c) => c.split(',')[1]))].sort();
  const cols = (cells: string[]) => [...new Set(cells.map((c) => c.split(',')[0]))].sort();
  const n = hiddenCells(L, 0);
  assert.equal(n.length, 16);
  assert.deepEqual(rows(n), ['4', '5', '6', '7']); // north of the block (camera south)
  assert.deepEqual(cols(n), ['10', '11', '8', '9']);
  assert.deepEqual(rows(hiddenCells(L, 180)), ['12', '13', '14', '15']); // camera north: cells south of it
  assert.deepEqual(cols(hiddenCells(L, 90)), ['4', '5', '6', '7']); // camera east: cells west of it
  assert.deepEqual(cols(hiddenCells(L, 270)), ['12', '13', '14', '15']);
  // half-hero probe point (1 unit up): 1.97 * 1.28 = 2.52 => 3 rows
  assert.deepEqual(rows(hiddenCells(L, 0, 1)), ['5', '6', '7']);
  const by = hiddenMap(L, 0).by;
  assert.equal(by[4 * 20 + 9], 0); // hidden by building index 0
});

test('hidden map: terrain occludes (a 1.0 high terrace hides the row below it from the north camera)', () => {
  const L = port(10, 10, [{ op: 'paint', rect: { x: 0, z: 0, w: 10, d: 3 }, level: 6 }]);
  assert.deepEqual(hiddenCells(L, 0), []);
  const s = hiddenCells(L, 180);
  assert.equal(s.length, 10);
  assert.ok(s.every((c) => c.endsWith(',3')));
  assert.equal(hiddenMap(L, 180).by[3 * 10 + 4], -1); // terrain
});

test('coverage: overall and the worst 16x16 window', () => {
  const L = port(32, 32, [{ op: 'addBuilding', building: { id: 'big', x: 0, z: 0, w: 16, d: 16, floors: 1, roof: 'flat', wall: 'plaster' } }, { op: 'setSpawn', x: 24.5, z: 24.5 }]);
  const c = coverageReport(L);
  assert.equal(c.coverage, 0.25);
  assert.deepEqual([c.worst?.x, c.worst?.z, c.worst?.coverage], [0, 0, 1]);
  const w = analyzeLayout(L).warnings;
  assert.ok(!w.some((x) => /coverage 25% of land/.test(x)), w.join('\n')); // at the target is fine
  assert.ok(w.some((x) => /^footprint coverage 100% in the 16x16 window at 0,0 \(target <= 40%\)/.test(x)), w.join('\n'));
  // above the overall target
  const M = applyOps(L, [{ op: 'addBuilding', building: { id: 'b2', x: 17, z: 0, w: 4, d: 4, floors: 1, roof: 'flat', wall: 'plaster' } }]);
  assert.ok(analyzeLayout(M).warnings.some((x) => /^footprint coverage 27% of land \(target <= 25%\): 272 of 1024/.test(x)));
});

test('functional door: hidden at yaw 0, shallow forecourt, narrow corridor', () => {
  const L = port(20, 20, [
    { op: 'addBuilding', building: { id: 'tav', kind: 'tavern', x: 5, z: 2, w: 3, d: 2, floors: 1, roof: 'flat', wall: 'plaster' } }, // door cell 6,4
    { op: 'addBuilding', building: { id: 'block', x: 3, z: 6, w: 7, d: 3, floors: 2, roof: 'gable', wall: 'plaster' } },
    { op: 'setSpawn', x: 15.5, z: 15.5 },
  ]);
  const a = analyzeLayout(L);
  const d = a.stats.density.doors[0];
  assert.deepEqual(d, { id: 'tav', kind: 'tavern', x: 6, z: 4, hiddenYaw0: true, hiddenBy: 'block', forecourt: 2, corridor: 2 });
  const w = a.warnings.join('\n');
  assert.match(w, /^building tav \(tavern\): door cell 6,4 is hidden at yaw 0 behind block/m);
  assert.match(w, /^building tav \(tavern\): door cell 6,4 has a forecourt of 2 cell\(s\) \(target >= 4\)/m);
  assert.match(w, /^building tav \(tavern\): door cell 6,4 is in a corridor 2 cell\(s\) wide \(target >= 4\)/m);
  assert.deepEqual(corridorAt(L, 6, 4), { runX: 20, runZ: 2, width: 2 });

  // three or more offending doors are grouped into one line that still names a cell
  const M = applyOps(L, [
    { op: 'addBuilding', building: { id: 'inn', kind: 'inn', x: 10, z: 2, w: 3, d: 2, floors: 1, roof: 'flat', wall: 'plaster' } },
    { op: 'addBuilding', building: { id: 'shop', kind: 'shop', x: 0, z: 2, w: 3, d: 2, floors: 1, roof: 'flat', wall: 'plaster' } },
    { op: 'updateBuilding', id: 'block', patch: { x: 0, w: 14 } },
  ]);
  const g = analyzeLayout(M).warnings.find((x) => /functional doors are hidden at yaw 0/.test(x));
  assert.match(g ?? '', /^3 functional doors are hidden at yaw 0 \(target: none\): tav at 6,4 behind block; inn at 11,4 behind block; shop at 1,4 behind block$/);
});

test('spawn hidden at yaw 0 and the yaw-0 hidden fraction target', () => {
  const L = port(12, 12, [
    { op: 'setSpawn', x: 5.5, z: 4.5 },
    { op: 'addBuilding', building: { id: 'wallhouse', x: 0, z: 6, w: 12, d: 2, floors: 3, roof: 'flat', wall: 'plaster' } },
  ]);
  const a = analyzeLayout(L);
  assert.equal(a.stats.density.spawn.hiddenYaw0, true);
  assert.ok(a.warnings.some((w) => /^spawn cell 5,4 is hidden at yaw 0 behind wallhouse/.test(w)), a.warnings.join('\n'));
  // the spawn is north of the row: everything reachable north of it is hidden (6 rows x 12)
  assert.equal(a.stats.density.hidden[0], 1);
  assert.ok(a.warnings.some((w) => /^100% of reachable walkable cells are hidden .* at yaw 0 \(target <= 25%.*worst: wallhouse at 0,6/.test(w)), a.warnings.join('\n'));
  assert.equal(a.stats.density.hidden[180], 0);
  assert.ok(DENSITY_TARGETS.hiddenYaw0Max === 0.25);
});

test('unreachable regions are located (components, largest first)', () => {
  const L = port(12, 8, [
    { op: 'paint', rect: { x: 8, z: 0, w: 4, d: 3 }, level: 8 }, // 12-cell plateau, 1.5 up
    { op: 'paint', rect: { x: 0, z: 6, w: 2, d: 2 }, level: 6 }, // 4-cell pocket, 1.0 up
    { op: 'setSpawn', x: 4.5, z: 4.5 },
  ]);
  const a = analyzeLayout(L);
  assert.deepEqual(
    a.stats.unreachableRegions.map((r) => [r.cells, r.box]),
    [
      [12, { x: 8, z: 0, w: 4, d: 3 }],
      [4, { x: 0, z: 6, w: 2, d: 2 }],
    ],
  );
  assert.ok(a.warnings.some((w) => /^16 walkable land cell\(s\) .* in 2 region\(s\): 12 cell\(s\) at 8,0 \(box 8,0 4x3\); 4 cell\(s\) at 0,6/.test(w)), a.warnings.join('\n'));
  const g = walkGraph(L);
  assert.equal(unreachableRegions(L, g.reach(4, 4), g).length, 2);
});

test('every new warning stays clickable in the designer (names a building or a cell)', async () => {
  const { warningTarget } = await import('../src/editor/edit.ts');
  const L = port(20, 20, [
    { op: 'setSpawn', x: 10.5, z: 1.5 },
    { op: 'paint', rect: { x: 16, z: 0, w: 4, d: 3 }, level: 9 },
    { op: 'addBuilding', building: { id: 'tav', kind: 'tavern', x: 5, z: 2, w: 3, d: 2, floors: 1, roof: 'flat', wall: 'plaster' } },
    { op: 'addBuilding', building: { id: 'block', x: 0, z: 6, w: 20, d: 6, floors: 3, roof: 'gable', wall: 'plaster' } },
  ]);
  const w = analyzeLayout(L).warnings;
  assert.ok(w.length >= 5, w.join('\n'));
  for (const x of w) {
    const t = warningTarget(x);
    assert.ok(t.cell || (t.building && L.buildings.some((b) => b.id === t.building)), `not clickable: ${x}`);
  }
});
