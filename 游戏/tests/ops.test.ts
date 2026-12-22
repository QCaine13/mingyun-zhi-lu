import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatPort } from '../src/port/format.ts';
import { validateLayout } from '../src/port/layout.ts';
import { OpError, applyOps, createPort, occupancy, type PortOp } from '../src/port/ops.ts';

const port = () => createPort({ name: 't', width: 12, depth: 10 });
const house = { x: 1, z: 1, w: 3, d: 2, floors: 1, roof: 'gable', wall: 'plaster' } as const;

function failsAt(L: ReturnType<typeof port>, ops: PortOp[], index: number, re?: RegExp) {
  assert.throws(
    () => applyOps(L, ops),
    (e: unknown) => {
      assert.ok(e instanceof OpError, String(e));
      assert.equal(e.opIndex, index);
      if (re) assert.ok(e.problems.some((p) => re.test(p)), e.problems.join('\n'));
      return true;
    },
  );
}

test('createPort defaults', () => {
  const L = port();
  assert.equal(L.ground[0][0], 'grass');
  assert.equal(L.levels[3][3], 2);
  assert.equal(L.elevation[3][3], 0.5);
  assert.deepEqual(L.spawn, { x: 6.5, z: 5.5 });
  assert.equal(L.style, 'iberian');
  const S = createPort({ name: 's', width: 5, depth: 4, ground: 'sand', level: 0, style: 'swahili' });
  assert.equal(S.ground[1][1], 'sand');
  assert.equal(S.levels[1][1], 0);
  assert.equal(S.style, 'swahili');
});

test('paint: rect, cells, line, clipping, levels, levelDelta clamp', () => {
  const L = port();
  const A = applyOps(L, [
    { op: 'paint', rect: { x: 10, z: 8, w: 5, d: 5 }, ground: 'sand' }, // clipped
    { op: 'paint', cells: [[0, 0], [1, 0], [-1, 0]], ground: 'cobble', level: 40 }, // clamp 35
    { op: 'paint', line: { x0: 0, z0: 9, x1: 4, z1: 9 }, ground: 'quay' },
    { op: 'paint', line: { x0: 6, z0: 0, x1: 6, z1: 3, width: 3 }, levelDelta: -5 }, // clamp 0
  ]);
  assert.equal(A.ground[9][11], 'sand');
  assert.equal(A.ground[8][10], 'sand');
  assert.equal(A.ground[7][10], 'grass');
  assert.deepEqual([A.ground[0][0], A.levels[0][0], A.ground[0][1], A.ground[0][2]], ['cobble', 35, 'cobble', 'grass']);
  assert.equal(A.elevation[0][0], 35 * 0.25);
  assert.deepEqual(A.ground[9].slice(0, 6), ['quay', 'quay', 'quay', 'quay', 'quay', 'grass']);
  assert.deepEqual(A.levels[2].slice(4, 9), [2, 0, 0, 0, 2]);
  assert.equal(A.levels[4][6], 0); // width-3 brush reaches one row past the end point
  assert.equal(A.levels[5][6], 2);
  // input untouched
  assert.equal(L.ground[0][0], 'grass');
  failsAt(L, [{ op: 'paint', rect: { x: 0, z: 0, w: 1, d: 1 }, level: 3, levelDelta: 1 }], 0, /either level or levelDelta/);
  failsAt(L, [{ op: 'paint', rect: { x: 0, z: 0, w: 1, d: 1 }, cells: [[0, 0]], ground: 'sand' }], 0, /exactly one of rect, cells, line/);
  failsAt(L, [{ op: 'paint', rect: { x: 0, z: 0, w: 1, d: 1 } }], 0, /nothing to change/);
  failsAt(L, [{ op: 'paint', rect: { x: 0, z: 0, w: 1, d: 1 }, ground: 'lava' as never }], 0, /ground must be one of/);
});

test('paint water under objects fails; skipOccupied skips them', () => {
  const L = applyOps(port(), [
    { op: 'addBuilding', building: { ...house, kind: 'tavern' } }, // door cell 2,3
    { op: 'addProp', prop: { type: 'barrel', x: 8, z: 1 } },
    { op: 'addNpc', npc: { x: 9, z: 1 } },
    { op: 'addStairs', stairs: { x: 10, z: 1, rise: '+x' } },
  ]);
  failsAt(L, [{ op: 'paint', rect: { x: 0, z: 0, w: 12, d: 4 }, ground: 'water' }], 0, /footprint is on water/);
  const W = applyOps(L, [{ op: 'paint', rect: { x: 0, z: 0, w: 12, d: 4 }, ground: 'water', skipOccupied: true }]);
  assert.equal(W.ground[0][0], 'water');
  assert.equal(W.ground[3][5], 'water');
  for (const [x, z] of [[1, 1], [3, 2], [2, 3], [8, 1], [9, 1], [10, 1]]) assert.notEqual(W.ground[z][x], 'water', `${x},${z}`);
  // painting land under a boat centre
  const B = applyOps(W, [{ op: 'addProp', prop: { type: 'boat', x: 5.5, z: 0.5, length: 3, beam: 1, heading: 'x' } }]);
  failsAt(B, [{ op: 'paint', rect: { x: 5, z: 0, w: 1, d: 1 }, ground: 'sand' }], 0, /boat\) centre must be on water/);
  assert.equal(applyOps(B, [{ op: 'paint', rect: { x: 5, z: 0, w: 1, d: 1 }, ground: 'sand', skipOccupied: true }]).ground[0][5], 'water');
});

test('fill: 4-connected same ground, optional same level', () => {
  const L = applyOps(port(), [
    { op: 'paint', line: { x0: 5, z0: 0, x1: 5, z1: 9 }, ground: 'cobble' }, // a wall splitting the grass
    { op: 'paint', rect: { x: 0, z: 0, w: 2, d: 2 }, level: 4 },
  ]);
  const F = applyOps(L, [{ op: 'fill', x: 0, z: 9, ground: 'sand' }]);
  assert.equal(F.ground[0][0], 'sand');
  assert.equal(F.ground[9][4], 'sand');
  assert.equal(F.ground[9][5], 'cobble');
  assert.equal(F.ground[9][6], 'grass');
  const G = applyOps(L, [{ op: 'fill', x: 0, z: 9, sameLevel: true, level: 3 }]);
  assert.equal(G.levels[0][0], 4);
  assert.equal(G.levels[9][0], 3);
  assert.equal(G.levels[9][6], 2);
  failsAt(L, [{ op: 'fill', x: 99, z: 0, ground: 'sand' }], 0, /outside the grid/);
});

test('buildings: generated ids, update (move/resize/rename/clear style), remove', () => {
  const L = applyOps(port(), [
    { op: 'addBuilding', building: { ...house } },
    { op: 'addBuilding', building: { ...house, x: 5, id: 'b3' } },
    { op: 'addBuilding', building: { x: 1, z: 5, w: 2, d: 2 } as never }, // floors/roof/wall default
    { op: 'addBuilding', building: { ...house, x: 8, z: 5 } },
  ]);
  assert.deepEqual(L.buildings.map((b) => b.id), ['b1', 'b3', 'b2', 'b4']);
  assert.deepEqual([L.buildings[2].floors, L.buildings[2].roof, L.buildings[2].wall], [2, 'gable', 'plaster']);
  const U = applyOps(L, [
    { op: 'updateBuilding', id: 'b1', patch: { id: 'hall', x: 0, w: 4, kind: 'guild', style: 'northern', name: '公会', features: ['belltower'], variant: 3 } },
    { op: 'updateBuilding', id: 'hall', patch: { style: null } },
  ]);
  const h = U.buildings[0];
  assert.deepEqual([h.id, h.x, h.w, h.kind, h.style, h.name, h.features, h.variant], ['hall', 0, 4, 'guild', undefined, '公会', ['belltower'], 3]);
  failsAt(L, [{ op: 'updateBuilding', id: 'b1', patch: { id: 'b3' } }], 0, /used by more than one building/);
  failsAt(L, [{ op: 'updateBuilding', id: 'nope', patch: { x: 0 } }], 0, /no building with id "nope"/);
  failsAt(L, [{ op: 'updateBuilding', id: 'b1', patch: { x: 4 } }], 0, /overlaps another building/);
  const R = applyOps(L, [{ op: 'removeBuilding', id: 'b3' }]);
  assert.deepEqual(R.buildings.map((b) => b.id), ['b1', 'b2', 'b4']);
});

test('props, stairs, npcs, spawn', () => {
  const L = applyOps(port(), [
    { op: 'paint', rect: { x: 0, z: 8, w: 12, d: 2 }, ground: 'water' },
    { op: 'addProp', prop: { type: 'crate', x: 1, z: 1, stack: 2 } },
    { op: 'addProp', prop: { type: 'boat', x: 4.6, z: 8.7, length: 4, beam: 1.5, heading: 'x' } },
    { op: 'addStairs', stairs: { x: 3, z: 3, rise: '-z' } },
    { op: 'addNpc', npc: { x: 6, z: 2, palette: 'plum' } },
    { op: 'setSpawn', x: 2.5, z: 6.5 },
  ]);
  const M = applyOps(L, [
    { op: 'updateProp', at: { x: 1, z: 1 }, patch: { x: 2, stack: null } },
    { op: 'updateProp', at: { x: 4, z: 8 }, patch: { heading: 'z' } }, // boat addressed by its centre cell
    { op: 'updateStairs', at: { x: 3, z: 3 }, patch: { height: 1 } },
    { op: 'updateNpc', at: { x: 6, z: 2 }, patch: { facing: 'left', x: 7 } },
  ]);
  assert.deepEqual(M.props[0], { type: 'crate', x: 2, z: 1, stack: 1 });
  assert.equal(M.props[1].type === 'boat' && M.props[1].heading, 'z');
  assert.equal(M.stairs[0].height, 1);
  assert.deepEqual(M.npcs[0], { id: 'npc-1', x: 7, z: 2, facing: 'left', palette: 'plum' });
  assert.deepEqual(M.spawn, { x: 2.5, z: 6.5 });
  const D = applyOps(M, [
    { op: 'removeProp', at: { x: 2, z: 1 } },
    { op: 'removeProp', at: { x: 4, z: 8 } },
    { op: 'removeStairs', at: { x: 3, z: 3 } },
    { op: 'removeNpc', at: { x: 7, z: 2 } },
  ]);
  assert.deepEqual([D.props, D.stairs, D.npcs], [[], [], []]);
  failsAt(M, [{ op: 'removeProp', at: { x: 0, z: 0 } }], 0, /no prop at 0,0/);
  failsAt(M, [{ op: 'addProp', prop: { type: 'barrel', x: 2, z: 1 } }], 0, /shares cell 2,1/);
  failsAt(M, [{ op: 'setSpawn', x: 5, z: 9 }], 0, /spawn must be on a free land cell/);
});

test('erase removes buildings touching the rect and objects inside it', () => {
  const L = applyOps(port(), [
    { op: 'addBuilding', building: { ...house } }, // 1..3 x 1..2
    { op: 'addBuilding', building: { ...house, x: 7 } }, // 7..9
    { op: 'addProp', prop: { type: 'lantern', x: 4, z: 4 } },
    { op: 'addProp', prop: { type: 'lantern', x: 9, z: 9 } },
    { op: 'addNpc', npc: { x: 5, z: 3 } },
    { op: 'addStairs', stairs: { x: 4, z: 1, rise: '+x' } },
  ]);
  const E = applyOps(L, [{ op: 'erase', rect: { x: 3, z: 0, w: 3, d: 5 } }]);
  assert.deepEqual(E.buildings.map((b) => b.id), ['b2']);
  assert.deepEqual(E.props, [{ type: 'lantern', x: 9, z: 9 }]);
  assert.deepEqual([E.npcs, E.stairs], [[], []]);
});

test('resize shifts content, fills new cells, fails clearly when objects fall outside', () => {
  const L = applyOps(port(), [
    { op: 'addBuilding', building: { ...house } },
    { op: 'addProp', prop: { type: 'lantern', x: 0, z: 9 } },
    { op: 'paint', cells: [[0, 0]], ground: 'sand', level: 5 },
  ]);
  const R = applyOps(L, [{ op: 'resize', width: 15, depth: 12, dx: 2, dz: 1, ground: 'water' }]);
  assert.deepEqual([R.width, R.depth], [15, 12]);
  assert.deepEqual([R.ground[1][2], R.levels[1][2]], ['sand', 5]);
  assert.deepEqual([R.ground[0][0], R.levels[0][0]], ['water', 0]);
  assert.equal(R.ground[11][14], 'water');
  assert.deepEqual([R.buildings[0].x, R.buildings[0].z], [3, 2]);
  assert.deepEqual(R.props[0], { type: 'lantern', x: 2, z: 10 });
  assert.deepEqual(R.spawn, { x: 8.5, z: 6.5 });
  // grow with land at a level
  const G = applyOps(L, [{ op: 'resize', width: 13, depth: 10, ground: 'grass', level: 3 }]);
  assert.deepEqual([G.ground[0][12], G.levels[0][12]], ['grass', 3]);
  // shrink from the left: the lantern at x=0 and the building would fall off
  failsAt(L, [{ op: 'resize', width: 10, depth: 10, dx: -2 }], 0, /props\[0\] \(lantern at 0,9\) would fall outside/);
  failsAt(L, [{ op: 'resize', width: 10, depth: 10, dx: -2 }], 0, /building b1 would fall outside/);
  failsAt(L, [{ op: 'resize', width: 300, depth: 10 }], 0, /width must be <= 256/);
});

test('setMeta', () => {
  const M = applyOps(port(), [{ op: 'setMeta', name: '新港', style: 'arabian', edges: { west: 'land' }, notes: 'n', elevationStep: 0.5 }]);
  assert.deepEqual([M.name, M.style, M.edges.west, M.edges.north, M.notes, M.elevationStep, M.elevation[0][0]], ['新港', 'arabian', 'land', 'water', 'n', 0.5, 1]);
  failsAt(port(), [{ op: 'setMeta', style: 'atlantis' as never }], 0, /style must be one of/);
});

test('atomicity: a failing op leaves the input untouched and reports its index', () => {
  const L = applyOps(port(), [{ op: 'addBuilding', building: { ...house } }]);
  const before = structuredClone(L);
  const text = formatPort(L);
  failsAt(
    L,
    [
      { op: 'paint', rect: { x: 0, z: 0, w: 12, d: 10 }, ground: 'sand' },
      { op: 'addBuilding', building: { ...house, x: 8 } },
      { op: 'removeBuilding', id: 'nope' },
      { op: 'paint', rect: { x: 0, z: 0, w: 1, d: 1 }, ground: 'cobble' },
    ],
    2,
    /no building with id "nope"/,
  );
  assert.deepEqual(L, before);
  assert.equal(formatPort(L), text);
  failsAt(L, [{ op: 'explode' } as never], 0, /unknown op "explode"/);
});

test('results always validate and ops are JSON-serialisable', () => {
  const ops: PortOp[] = JSON.parse(
    JSON.stringify([
      { op: 'addBuilding', building: { ...house, kind: 'shop' } },
      { op: 'paint', line: { x0: 0, z0: 5, x1: 11, z1: 7, width: 2 }, ground: 'cobble' },
    ]),
  );
  const R = applyOps(port(), ops);
  assert.deepEqual(validateLayout(JSON.parse(formatPort(R))), R);
});

test('occupancy answers what is on a cell', () => {
  const L = applyOps(port(), [
    { op: 'paint', rect: { x: 0, z: 8, w: 12, d: 2 }, ground: 'water' },
    { op: 'addBuilding', building: { ...house } },
    { op: 'addProp', prop: { type: 'barrel', x: 5, z: 1 } },
    { op: 'addProp', prop: { type: 'boat', x: 6.5, z: 8.5, length: 3, beam: 1, heading: 'x' } },
    { op: 'addNpc', npc: { x: 5, z: 2 } },
    { op: 'addStairs', stairs: { x: 5, z: 3, rise: '+z' } },
  ]);
  const occ = occupancy(L);
  assert.deepEqual(occ(2, 2), { building: 'b1', spawn: false });
  assert.deepEqual(occ(5, 1), { prop: 0, spawn: false });
  assert.deepEqual(occ(6, 8), { prop: 1, spawn: false });
  assert.deepEqual(occ(5, 2), { npc: 0, spawn: false });
  assert.deepEqual(occ(5, 3), { stairs: 0, spawn: false });
  assert.deepEqual(occ(6, 5), { spawn: true });
  assert.deepEqual(occ(-1, 0), { spawn: false });
});
