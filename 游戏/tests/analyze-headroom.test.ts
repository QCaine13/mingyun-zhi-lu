// Dense windows, density headroom, doors of non-functional buildings, real-movement reachability.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeLayout, denseWindows, densityHeadroom, headroomField, headroomGrid, otherDoorProblems, preciseFindings, walkGraph } from '../src/port/analyze.ts';
import { applyOps, createPort, type PortOp } from '../src/port/ops.ts';
import { preciseReach } from '../src/port/walk.ts';

const port = (w: number, d: number, ops: PortOp[] = []) => applyOps(createPort({ name: 't', width: w, depth: d }), [{ op: 'setSpawn', x: 0.5, z: d - 0.5 }, ...ops]);
const house = (id: string, x: number, z: number, w: number, d: number, extra: object = {}): PortOp => ({ op: 'addBuilding', building: { id, x, z, w, d, floors: 1, roof: 'flat', wall: 'plaster', ...extra } });

test('dense windows: top non-overlapping windows with their buildings', () => {
  // two dense blocks far apart + one light house
  const L = port(48, 20, [house('a', 1, 1, 8, 8), house('b', 30, 1, 6, 6), house('c', 20, 12, 2, 2)]);
  const w = denseWindows(L, 5);
  assert.equal(w[0].footprint, 64);
  assert.deepEqual(w[0].buildings, ['a']);
  assert.ok(w[1].buildings.includes('b'));
  for (let i = 0; i < w.length; i++)
    for (let j = i + 1; j < w.length; j++) {
      const [p, q] = [w[i], w[j]];
      assert.ok(!(p.x < q.x + q.w && q.x < p.x + p.w && p.z < q.z + q.d && q.z < p.z + p.d), 'windows overlap');
    }
  assert.ok(w.every((x, i) => i === 0 || x.coverage <= w[i - 1].coverage));
  assert.deepEqual(analyzeLayout(L).stats.density.denseWindows, w);
  assert.deepEqual(denseWindows(port(20, 20)), []);
});

test('density headroom: room under the 16x16 cap for a rect, a grid and per cell', () => {
  // 16x16 map: one window, 256 land cells, cap 40% => 102 cells; a 10x10 building leaves 2
  const L = port(16, 16, [house('big', 2, 2, 10, 10)]);
  const h = densityHeadroom(L, { x: 0, z: 0, w: 16, d: 16 });
  assert.equal(h.limitingWindow?.room, 2);
  assert.equal(h.room, 2);
  assert.equal(h.freeCells, 256 - 100);
  assert.equal(h.overallRoom, 64 - 100);
  // over the cap: room 0, negative window room reported
  const M = applyOps(L, [house('x', 13, 0, 3, 3)]);
  const hm = densityHeadroom(M, { x: 13, z: 13, w: 2, d: 2 });
  assert.equal(hm.room, 0);
  assert.equal(hm.limitingWindow?.room, -7);
  // room is capped by the free land of the rect
  const E = port(40, 40);
  const he = densityHeadroom(E, { x: 5, z: 5, w: 3, d: 3 });
  assert.deepEqual([he.room, he.freeCells, he.limitingWindow?.room], [9, 9, 102]);
  // grid + field
  assert.equal(headroomGrid(E).length, 9);
  const f = headroomField(L);
  assert.equal(f[0], 2);
  // a mostly-water map has no capped window: Infinity in the field, room = free land
  const W = port(20, 20, [{ op: 'paint', rect: { x: 0, z: 0, w: 20, d: 12 }, ground: 'water' }]);
  assert.equal(headroomField(W)[0], Infinity);
  assert.equal(densityHeadroom(W, { x: 0, z: 0, w: 4, d: 4 }).limitingWindow, null);
});

test('doors of non-functional buildings: blocked, inside a building, over a drop (grouped and clickable)', () => {
  const L = port(30, 20, [
    { op: 'paint', rect: { x: 20, z: 0, w: 10, d: 6 }, level: 6 }, // a terrace 1.0 above
    house('h1', 2, 2, 3, 3), // door 3,5
    { op: 'addProp', prop: { type: 'barrel', x: 3, z: 5 } },
    house('h2', 8, 2, 3, 3), // door 9,5 inside h3
    house('h3', 8, 5, 3, 3),
    house('h4', 22, 2, 3, 4), // door 23,6 is 1.0 below its base
    house('fine', 14, 2, 3, 3),
  ]);
  const p = otherDoorProblems(L);
  assert.deepEqual(
    p.map((d) => [d.id, d.x, d.z, d.why]),
    [
      ['h1', 3, 5, 'is blocked by a prop (barrel)'],
      ['h2', 9, 5, 'is inside building h3'],
      ['h4', 23, 6, 'is 1.00 below the building base'],
    ],
  );
  const w = analyzeLayout(L).findings.filter((f) => f.key === 'door-blocked');
  assert.equal(w.length, 1);
  assert.match(w[0].text, /^3 non-functional building doors are blocked or unusable: h1 at 3,5 is blocked by a prop \(barrel\); h2 at 9,5 is inside building h3; h4 at 23,6 is 1\.00 below the building base$/);
  // two or fewer: one clickable warning per building
  const M = applyOps(L, [{ op: 'removeBuilding', id: 'h4' }]);
  const m = analyzeLayout(M).findings.filter((f) => f.key === 'door-blocked').map((f) => f.text);
  assert.deepEqual(m, ['building h1 (house): door cell 3,5 is blocked by a prop (barrel) — move the door or clear the cell', 'building h2 (house): door cell 9,5 is inside building h3 — move the door or clear the cell']);
  // functional buildings are not double-reported here
  assert.deepEqual(otherDoorProblems(port(12, 12, [house('inn', 2, 2, 3, 3, { kind: 'inn' })])), []);
});

test('preciseReach: real movement vs the cell graph', () => {
  // a wall of buildings with a 1-cell gap at x=5 and the foot of a stairs cell free at x=9
  const base: PortOp[] = [{ op: 'paint', rect: { x: 0, z: 0, w: 12, d: 4 }, level: 6 }, { op: 'addStairs', stairs: { x: 9, z: 4, rise: '-z', height: 1 } }, house('w1', 0, 5, 5, 1)];
  const L = port(12, 12, [...base, house('w2', 6, 5, 3, 1), house('w3', 10, 5, 2, 1)]);
  const g = walkGraph(L).reach(0, 11);
  const r = preciseReach(L);
  assert.equal(r.cells[5 * 12 + 5], 1); // through the 1-cell gap (body radius 0.3)
  assert.equal(r.cells[1 * 12 + 1], 1); // up the stairs along its rise onto the terrace
  // the graph also lets you step sideways off the ramp's low end to 10,4 / 11,4; the body cannot,
  // because the low end touches the building row (its probes hit w3) — exactly those 2 cells differ
  const diff: string[] = [];
  for (let k = 0; k < g.length; k++) if (r.cells[k] !== g[k]) diff.push(`${k % 12},${Math.floor(k / 12)}${g[k] ? ' graph-only' : ' precise-only'}`);
  assert.deepEqual(diff, ['10,4 graph-only', '11,4 graph-only']);
  const p1 = preciseFindings(L);
  assert.deepEqual([p1.graphOnlyCells, p1.findings.map((f) => f.key)], [2, ['precise-unreachable-cells']]);

  // the stairs foot covered by a building: the cell graph enters the ramp sideways (its lateral
  // edges present the whole ramp), real movement cannot (the probes see > 0.3 on the ramp, or hit
  // the building on its low edge) — the terrace is graph-reachable only
  const S = port(12, 12, [...base, house('w2', 6, 5, 6, 1)]);
  const gs = walkGraph(S).reach(0, 11);
  const rs = preciseReach(S);
  assert.equal(gs[1 * 12 + 1], 1);
  assert.equal(rs.cells[1 * 12 + 1], 0);
  for (let k = 0; k < gs.length; k++) if (rs.cells[k]) assert.equal(gs[k], 1, 'real movement never reaches more than the graph here');
  const pf = preciseFindings(S);
  assert.equal(pf.graphOnlyCells, 12 * 4 + 1 + 2); // terrace + the stairs cell + row 4 east of the ramp
  assert.deepEqual(pf.stairs, [{ x: 9, z: 4, rise: '-z' }]);
  assert.match(pf.findings[0].text, /^51 cell\(s\) the cell-level analysis calls reachable cannot be reached by real movement \(body radius 0\.3\): 51 at 0,0 \(box 0,0 12x5\)/);
});

test('preciseFindings: hard findings for a functional door, an NPC and stairs real movement cannot reach', () => {
  // a pocket closed by a 0.5-wide gap between two buildings: the cell graph has no gap (cells), so
  // use a ledge instead: a terrace 1.0 up with a door, an npc and stairs whose foot is fenced off
  const L = port(16, 12, [
    { op: 'paint', rect: { x: 0, z: 0, w: 16, d: 5 }, level: 6 },
    house('inn', 2, 1, 3, 2, { kind: 'inn' }), // door 3,3 on the terrace
    { op: 'addNpc', npc: { x: 8, z: 2 } },
    { op: 'addStairs', stairs: { x: 12, z: 5, rise: '-z', height: 1 } },
    { op: 'addProp', prop: { type: 'barrel', x: 12, z: 6 } },
    { op: 'addProp', prop: { type: 'barrel', x: 11, z: 5 } },
    { op: 'addProp', prop: { type: 'barrel', x: 13, z: 5 } },
  ]);
  const p = preciseFindings(L);
  assert.deepEqual(p.doors, [{ id: 'inn', x: 3, z: 3 }]);
  assert.deepEqual(p.npcs, [{ index: 0, x: 8, z: 2 }]);
  assert.deepEqual(p.stairs, [{ x: 12, z: 5, rise: '-z' }]);
  assert.deepEqual(p.findings.map((f) => f.key), ['precise-door', 'precise-npc', 'precise-stairs']);
  assert.match(p.findings[0].text, /^building inn \(inn\): door cell 3,3 cannot be reached by real movement/);
});
