import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { brushCells, groundEdit, lineCells, rectFrom, runCells, shapeCells, strokeOp, type StrokeShape } from '../src/editor/brush.ts';
import { applyLenient, deleteOps, duplicate, moveOps, movedSel, resolveSel, selOf, tryOps, warningTarget } from '../src/editor/edit.ts';
import { History, shareRows } from '../src/editor/history.ts';
import { pick, pickGround, rayBox, type Ray } from '../src/editor/picking.ts';
import { parsePort } from '../src/port/format.ts';
import { applyOps, createPort } from '../src/port/ops.ts';

const sample = () => parsePort(readFileSync(new URL('../src/content/ports/sample-dock.json', import.meta.url), 'utf8'));
/** ray from high above (x, z) looking straight down, optionally tilted */
const down = (x: number, z: number, tilt = 0): Ray => {
  const l = Math.hypot(tilt, 1);
  return { ox: x - tilt * 50, oy: 50, oz: z, dx: tilt / l, dy: -1 / l, dz: 0 };
};

test('pickGround: straight down hits the cell top, out of grid hits the water plane', () => {
  const L = applyOps(createPort({ name: 'p', width: 8, depth: 6, level: 2 }), [{ op: 'paint', rect: { x: 4, z: 0, w: 4, d: 6 }, level: 6 }]);
  const a = pickGround(L, down(1.3, 2.7));
  assert.ok(a);
  assert.deepEqual([a.cx, a.cz, a.inGrid], [1, 2, true]);
  assert.ok(Math.abs(a.y - 0.5) < 1e-9 && Math.abs(a.x - 1.3) < 1e-9 && Math.abs(a.z - 2.7) < 1e-9);
  const b = pickGround(L, down(5.5, 3.5));
  assert.ok(b && b.cx === 5 && Math.abs(b.y - 1.5) < 1e-9);
  const o = pickGround(L, down(-3.2, 2));
  assert.ok(o && !o.inGrid && o.cx === -4 && o.y === 0);
});

test('pickGround: a slanted ray hits the side wall of a raised terrace before the low ground behind it', () => {
  const L = applyOps(createPort({ name: 'p', width: 8, depth: 6, level: 0 }), [{ op: 'paint', rect: { x: 4, z: 0, w: 4, d: 6 }, level: 8 }]); // 2.0 high from x=4
  // ray travelling +x and down, crossing x = 4 at y = 1 (below the terrace top 2.0)
  const r: Ray = { ox: 0, oy: 3, oz: 2.5, dx: 1, dy: -0.5, dz: 0 };
  const h = pickGround(L, r);
  assert.ok(h);
  assert.equal(h.cx, 4);
  assert.ok(Math.abs(h.x - 4) < 1e-9 && Math.abs(h.y - 1) < 1e-9, JSON.stringify(h));
  // a ray that clears the wall lands on the top
  const r2: Ray = { ox: 0, oy: 5, oz: 2.5, dx: 1, dy: -0.5, dz: 0 };
  const h2 = pickGround(L, r2);
  assert.ok(h2 && h2.cx === 6 && Math.abs(h2.y - 2) < 1e-9, JSON.stringify(h2));
});

test('rayBox and object picking on the sample (building in front of ground, stairs from ground cell)', () => {
  assert.equal(rayBox({ ox: 0, oy: 0, oz: -5, dx: 0, dy: 0, dz: 1 }, { min: [-1, -1, -1], max: [1, 1, 1] }), 4);
  assert.equal(rayBox({ ox: 3, oy: 0, oz: -5, dx: 0, dy: 0, dz: 1 }, { min: [-1, -1, -1], max: [1, 1, 1] }), null);
  const L = sample();
  const b = L.buildings[0];
  const hb = pick(L, down(b.x + 1.5, b.z + 1.5));
  assert.deepEqual(hb.target, { kind: 'building', id: b.id });
  const s = L.stairs[0];
  const hs = pick(L, down(s.x + 0.5, s.z + 0.5));
  assert.deepEqual(hs.target, { kind: 'stairs', index: 0 });
  const lantern = L.props.findIndex((p) => p.type === 'lantern');
  const hp = pick(L, down(L.props[lantern].x + 0.5, L.props[lantern].z + 0.5));
  assert.deepEqual(hp.target, { kind: 'prop', index: lantern });
  // an empty cobble cell
  const he = pick(L, down(9.5, 10.5));
  assert.equal(he.target, null);
  assert.deepEqual([he.ground?.cx, he.ground?.cz], [9, 10]);
});

test('brush, rect, line and run geometry', () => {
  assert.deepEqual(brushCells(5, 5, 1), [[5, 5]]);
  assert.equal(brushCells(5, 5, 3).length, 9);
  assert.deepEqual(brushCells(5, 5, 2), [[5, 5], [6, 5], [5, 6], [6, 6]]);
  assert.deepEqual(rectFrom([4, 7], [1, 2]), { x: 1, z: 2, w: 4, d: 6 });
  assert.deepEqual(lineCells([0, 0], [3, 0], 1), [[0, 0], [1, 0], [2, 0], [3, 0]]);
  assert.equal(lineCells([0, 0], [3, 3], 1).length, 4);
  assert.deepEqual(runCells([2, 3], [9, 4], 3), [[2, 3], [5, 3], [8, 3]]);
  assert.deepEqual(runCells([2, 3], [1, -4], 2), [[2, 3], [2, 1], [2, -1], [2, -3]]);
});

test('stroke ops: a scrubbed elevation stroke raises each cell exactly once; rect and line match the preview', () => {
  const L = createPort({ name: 'p', width: 10, depth: 8, level: 2 });
  const cells = [...brushCells(3, 3, 3), ...brushCells(3, 3, 3), ...brushCells(4, 3, 3)];
  const op = strokeOp({ kind: 'cells', cells }, groundEdit('elevation', 'raise'));
  const R = applyOps(L, [op]);
  let raised = 0;
  for (let z = 0; z < 8; z++) for (let x = 0; x < 10; x++) if (R.levels[z][x] !== 2) (raised++, assert.equal(R.levels[z][x], 3));
  assert.equal(raised, 12);

  const shapes: StrokeShape[] = [{ kind: 'rect', a: [1, 1], b: [4, 3] }, { kind: 'line', a: [0, 0], b: [7, 5], size: 2 }];
  for (const shape of shapes) {
    const G = applyOps(L, [strokeOp(shape, groundEdit('ground', 'sand'))]);
    const painted = new Set<string>();
    for (let z = 0; z < 8; z++) for (let x = 0; x < 10; x++) if (G.ground[z][x] === 'sand') painted.add(`${x},${z}`);
    const expect = new Set(shapeCells(shape).filter(([x, z]) => x >= 0 && z >= 0 && x < 10 && z < 8).map(([x, z]) => `${x},${z}`));
    assert.deepEqual([...painted].sort(), [...expect].sort(), shape.kind);
  }
  // set-level edit
  const S = applyOps(L, [strokeOp({ kind: 'cells', cells: [[0, 0]] }, groundEdit('elevation', 'set', 7))]);
  assert.equal(S.levels[0][0], 7);
});

test('ground brush glides past occupied cells (skipOccupied)', () => {
  const L = applyOps(createPort({ name: 'p', width: 10, depth: 8 }), [{ op: 'addProp', prop: { type: 'barrel', x: 3, z: 3 } }]);
  const W = applyOps(L, [strokeOp({ kind: 'rect', a: [0, 0], b: [9, 4] }, groundEdit('ground', 'water'))]);
  assert.equal(W.ground[3][3], 'grass');
  assert.equal(W.ground[0][0], 'water');
});

test('history: undo/redo, coalescing window, redo branch dropped, limit, row sharing', () => {
  let t = 0;
  const L0 = createPort({ name: 'p', width: 10, depth: 8 });
  const h = new History(L0, 5, () => t);
  const L1 = applyOps(L0, [{ op: 'paint', cells: [[1, 1]], ground: 'sand' }]);
  h.commit(L1, 'paint');
  assert.equal(h.current.ground[1][1], 'sand');
  assert.equal(h.current.ground[0], L0.ground[0], 'unchanged rows are shared');
  assert.notEqual(h.current.ground[1], L0.ground[1]);
  // nudges coalesce within the window
  const n1 = applyOps(h.current, [{ op: 'setSpawn', x: 4.5, z: 4.5 }]);
  t += 100;
  h.commit(n1, 'nudge', 'nudge:spawn');
  const n2 = applyOps(n1, [{ op: 'setSpawn', x: 5.5, z: 4.5 }]);
  t += 100;
  h.commit(n2, 'nudge', 'nudge:spawn');
  assert.equal(h.size, 3);
  t += 5000;
  const n3 = applyOps(n2, [{ op: 'setSpawn', x: 6.5, z: 4.5 }]);
  h.commit(n3, 'nudge', 'nudge:spawn');
  assert.equal(h.size, 4);
  assert.equal(h.undo()?.spawn.x, 5.5);
  assert.equal(h.undo()?.spawn.x, L0.spawn.x); // back to L1 (default spawn)
  assert.equal(h.redo()?.spawn.x, 5.5);
  // a new commit drops the redo branch
  const b = applyOps(h.current, [{ op: 'setMeta', name: 'x' }]);
  h.commit(b, 'meta');
  assert.equal(h.canRedo, false);
  // limit
  let cur = h.current;
  for (let i = 0; i < 10; i++) {
    cur = applyOps(cur, [{ op: 'setMeta', name: `n${i}` }]);
    h.commit(cur, 'm');
  }
  assert.equal(h.size, 5);
  let undos = 0;
  while (h.undo()) undos++;
  assert.equal(undos, 4);
  assert.equal(shareRows(L0, L0), L0);
});

test('selection identity, move/delete/duplicate ops, lenient batches, warning targets', () => {
  const L = sample();
  const lantern = L.props.findIndex((p) => p.type === 'lantern');
  const sel = selOf(L, { kind: 'prop', index: lantern });
  assert.deepEqual(resolveSel(L, sel), { kind: 'prop', index: lantern });
  // move a lantern one cell where it is free, or report why not
  const p = L.props[lantern];
  const r = tryOps(L, moveOps(L, sel, 0, -1));
  if (r.ok) {
    const s2 = movedSel(sel, 0, -1);
    assert.ok(resolveSel(r.layout, s2));
    assert.equal(resolveSel(r.layout, sel), null);
  } else assert.ok(r.problem.length > 0);
  // move a building into another one fails with a problem, layout unchanged
  const [a, b] = L.buildings;
  const bad = tryOps(L, moveOps(L, { kind: 'building', id: a.id }, b.x - a.x, b.z - a.z));
  assert.equal(bad.ok, false);
  // delete
  const D = applyOps(L, deleteOps(sel));
  assert.equal(D.props.length, L.props.length - 1);
  assert.ok(!D.props.some((q) => q.x === p.x && q.z === p.z));
  // duplicate a building: a fresh id next to it
  const dup = duplicate(L, { kind: 'building', id: a.id });
  if (dup) {
    assert.equal(dup.layout.buildings.length, L.buildings.length + 1);
    assert.equal(dup.sel.kind, 'building');
  }
  const E = createPort({ name: 'e', width: 12, depth: 8 });
  const dn = duplicate(applyOps(E, [{ op: 'addNpc', npc: { x: 2, z: 2 } }]), { kind: 'npc', x: 2, z: 2 });
  assert.ok(dn);
  assert.deepEqual(dn.sel, { kind: 'npc', x: 3, z: 2 });
  // lenient: the second lantern on the same cell is skipped
  const len = applyLenient(E, [
    { op: 'addProp', prop: { type: 'lantern', x: 1, z: 1 } },
    { op: 'addProp', prop: { type: 'lantern', x: 1, z: 1 } },
    { op: 'addProp', prop: { type: 'lantern', x: 3, z: 1 } },
  ]);
  assert.equal(len.applied, 2);
  assert.equal(len.skipped.length, 1);
  assert.deepEqual(warningTarget('building tav (tavern): door cell 4,2 is not reachable from the spawn'), { building: 'tav', cell: [4, 2] });
  assert.deepEqual(warningTarget('npcs[0] at 8,1 is not reachable from the spawn'), { cell: [8, 1] });
});
