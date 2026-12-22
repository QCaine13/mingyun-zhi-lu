// Tower-proportioned buildings in the height model (mirrors build/common.ts towerPlan) and the
// stairs-entry rule.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeLayout, buildingCellTop, buildingTopHeight, stairsEntryProblems } from '../src/port/analyze.ts';
import type { PortLayout } from '../src/port/layout.ts';
import { applyOps, createPort, type PortOp } from '../src/port/ops.ts';

const close = (a: number, b: number, where = '') => assert.ok(Math.abs(a - b) < 0.006, `${where} ${a} vs ${b}`);

function towerPort(style: 'iberian' | 'arabian', b: Record<string, unknown>): PortLayout {
  return applyOps(createPort({ name: 't', width: 24, depth: 24, style }), [
    { op: 'setSpawn', x: 0.5, z: 23.5 },
    { op: 'addBuilding', building: { id: 't', x: 8, z: 8, w: 2, d: 2, floors: 5, roof: 'gable', wall: 'stone', ...b } as never },
  ]);
}
const above = (L: PortLayout) => {
  const h = buildingTopHeight(L, L.buildings[0]);
  return h.top - h.eave;
};

// Numbers as built (tests/heights-drift.test.ts checks the model against the kits' geometry).
test('tower look: crown heights above the eave per kit (the builders\' numbers)', () => {
  close(above(towerPort('iberian', { features: ['belltower'] })), 2.29, 'iberian spire 2x2');
  close(above(towerPort('iberian', { w: 4, d: 4, floors: 4, features: ['belltower'] })), 4.89, 'iberian spire 4x4');
  close(above(towerPort('iberian', { d: 8, features: ['belltower'] })), 2.81, 'iberian 2x8 crown on a 0.52 block');
  close(above(towerPort('arabian', { features: ['belltower'] })), 2.356, 'minaret 2x2 (the small facets round the dome apex do not count)');
  close(above(towerPort('arabian', { d: 6, features: ['belltower'] })), 2.856, 'minaret on an elongated shaft');
  close(above(towerPort('iberian', { w: 3, d: 3, features: ['crenellated'] })), 1.0, 'battlements: corner bartizans');
  // battlements: a solid 0.75 parapet block over the footprint, corner bartizans to 1.0; the
  // merlons stand on the corbelled overhang outside the footprint (3x3 => one inner cell)
  const B = towerPort('arabian', { w: 3, d: 3, features: ['crenellated'] });
  const e = buildingTopHeight(B, B.buildings[0]).eave;
  close(buildingCellTop(B, B.buildings[0], 9, 9) - e, 0.75, 'inner');
  close(buildingCellTop(B, B.buildings[0], 8, 9) - e, 0.75, 'edge');
  close(buildingCellTop(B, B.buildings[0], 8, 8) - e, 1.0, 'corner');
  // landmark kinds are crenellated by the kits
  close(above(towerPort('iberian', { kind: 'landmark' })), 1.0, 'landmark');
  // elongated iberian: the crown is the south square, the rest a parapet at eave + 0.52
  const E = towerPort('iberian', { d: 8, features: ['belltower'] });
  const ee = buildingTopHeight(E, E.buildings[0]).eave;
  close(buildingCellTop(E, E.buildings[0], 8, 8) - ee, 0.52, 'north end');
  close(buildingCellTop(E, E.buildings[0], 8, 15) - ee, 0.52 + 2.6 * (1 - 0.12), 'crown');
});

test('tower look: the trigger (towerPlan) — otherwise the roof model applies', () => {
  const roofOnly = (b: Record<string, unknown>) => {
    const L = towerPort('iberian', b);
    return above(L);
  };
  // not a tower: the gable plus the kit's belfry feature (a front-corner tower 1.6 / 2 wide, to the
  // ridge + 2.8, under a pyramid cap of pitch 1 rising half its width)
  close(roofOnly({ floors: 3, features: ['belltower'] }), 0.46 * 1 + 2.8 + 1.66 / 2, 'too few floors: gable + belfry');
  close(roofOnly({ w: 5, d: 5, floors: 6, features: ['belltower'] }), 0.46 * 2.5 + 2.8 + 2.06 / 2, 'short side > 4');
  close(roofOnly({ w: 4, d: 4, floors: 3, floorHeight: 2.4, features: ['belltower'] }), 0.46 * 2 + 2.8 + 2.06 / 2, 'walls < 2 x short side');
  close(roofOnly({ floors: 5 }), 0.46 * 1, 'no belltower/crenellated');
  // a wide, shallow tower puts its crown at the east or west end by the variant's ornament bit
  const W0 = towerPort('iberian', { w: 6, d: 2, variant: 0, features: ['belltower'] });
  const W2 = towerPort('iberian', { w: 6, d: 2, variant: 2, features: ['belltower'] });
  const e = buildingTopHeight(W0, W0.buildings[0]).eave;
  assert.ok(buildingCellTop(W0, W0.buildings[0], 13, 8) > e + 2 && buildingCellTop(W0, W0.buildings[0], 8, 8) < e + 1, 'variant 0: east end');
  assert.ok(buildingCellTop(W2, W2.buildings[0], 8, 8) > e + 2 && buildingCellTop(W2, W2.buildings[0], 13, 8) < e + 1, 'variant 2: west end');
});

test('stairs-entry: both ends in line with the rise must connect', () => {
  const base: PortOp[] = [
    { op: 'setSpawn', x: 0.5, z: 11.5 },
    { op: 'paint', rect: { x: 0, z: 0, w: 12, d: 4 }, level: 6 },
    { op: 'addStairs', stairs: { x: 5, z: 4, rise: '-z', height: 1 } }, // low end 5,5; high end 5,3
  ];
  const L = applyOps(createPort({ name: 's', width: 12, depth: 12 }), base);
  assert.deepEqual(stairsEntryProblems(L), []);
  const lantern = applyOps(L, [{ op: 'addProp', prop: { type: 'lantern', x: 5, z: 5 } }]);
  assert.deepEqual(stairsEntryProblems(lantern), [{ x: 5, z: 4, rise: '-z', why: 'low end 5,5 is blocked by a prop (lantern)' }]);
  const w = analyzeLayout(lantern).findings.filter((f) => f.key === 'stairs-entry').map((f) => f.text);
  assert.deepEqual(w, ['stairs at 5,4 (rise -z): low end 5,5 is blocked by a prop (lantern) — a stair is only entered in line with its rise; clear or level that cell']);
  // the high end a level too high, the low end inside a building
  const H = applyOps(L, [
    { op: 'paint', cells: [[5, 3]], level: 8 },
    { op: 'addBuilding', building: { id: 'h', x: 4, z: 5, w: 3, d: 2, floors: 1, roof: 'flat', wall: 'plaster' } },
  ]);
  assert.deepEqual(stairsEntryProblems(H).map((p) => p.why), ['low end 5,5 is inside building h; high end 5,3 is 0.50 above the high end of the ramp']);
  // a stair at the grid edge
  const E = applyOps(createPort({ name: 'e', width: 8, depth: 8 }), [{ op: 'setSpawn', x: 4.5, z: 4.5 }, { op: 'addStairs', stairs: { x: 0, z: 3, rise: '+x', height: 0.25 } }]);
  assert.match(stairsEntryProblems(E)[0].why, /^low end -1,3 is off the grid$/);
});
