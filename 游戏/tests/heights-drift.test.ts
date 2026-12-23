// The analysis height model (src/port/heights.ts) against the geometry the style kits actually
// build: every ready style x building kind x roof type, with and without the features that change a
// building's height, on a few footprints and variants, plus tower-proportioned buildings. A kit change
// that moves a roof (or a table number that drifts) fails here with the building it concerns.
//
// The kits use bundler-style extensionless imports: tools/kit-node/register.ts adds a resolve hook,
// and the measuring module is imported dynamically after it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../tools/kit-node/register.ts';
import { buildingCellTop, buildingTopHeight } from '../src/port/analyze.ts';
import { buildingModel, heightStyle, modelCellTop, STYLE_HEIGHTS } from '../src/port/heights.ts';
import type { Building, PortLayout } from '../src/port/layout.ts';
import { applyOps, createPort } from '../src/port/ops.ts';
import { BUILDING_KINDS, ROOF_TYPES, STYLES } from '../src/port/styles.ts';

const { builtCellTops } = await import('../tools/kit-node/buildingTops.ts');

/** building top (highest footprint cell) must agree within this */
const TOP_TOL = 0.25;
/** every footprint cell within this (partly covered cells at the edge of a dome or a turret differ a little) */
const CELL_TOL = 1.0;

const READY = STYLES.filter((s) => s.ready).map((s) => s.id);

function compare(L: PortLayout, b: Building): string | null {
  let base = -Infinity;
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) base = Math.max(base, L.elevation[z][x]);
  const built = builtCellTops(L, b);
  const m = buildingModel(b, L.style, base);
  let bt = base;
  let mt = base;
  let worst = 0;
  let at = '';
  for (let z = b.z; z < b.z + b.d; z++)
    for (let x = b.x; x < b.x + b.w; x++) {
      const y = built.get(`${x},${z}`) ?? base;
      const a = modelCellTop(m, x, z);
      bt = Math.max(bt, y);
      mt = Math.max(mt, a);
      if (Math.abs(a - y) > Math.abs(worst)) {
        worst = a - y;
        at = `${x - b.x},${z - b.z}`;
      }
    }
  if (Math.abs(mt - bt) <= TOP_TOL && Math.abs(worst) <= CELL_TOL) return null;
  return `${L.style} ${b.kind} ${b.roof} ${b.w}x${b.d}x${b.floors} [${b.features.join('+')}] v${b.variant} door ${b.door}: top built ${(bt - base).toFixed(2)} model ${(mt - base).toFixed(2)}, worst cell ${at} ${worst >= 0 ? '+' : ''}${worst.toFixed(2)}`;
}

function one(style: string, building: Record<string, unknown>): { L: PortLayout; b: Building } {
  const L = applyOps(createPort({ name: 'drift', width: 16, depth: 16, style: style as never }), [
    { op: 'setSpawn', x: 0.5, z: 0.5 },
    { op: 'addBuilding', building: { id: 'b', x: 4, z: 4, wall: 'plaster', ...building } as never },
  ]);
  return { L, b: L.buildings[0] };
}

test('every ready style has its own row in the height table', () => {
  for (const id of READY) assert.equal(heightStyle(id), id, `style ${id} is ready (a kit draws it) but src/port/heights.ts STYLE_HEIGHTS has no entry: the analysis would measure it as iberian`);
  for (const id of Object.keys(STYLE_HEIGHTS)) assert.ok(READY.includes(id as never), `STYLE_HEIGHTS.${id} has no ready style`);
});

for (const style of READY)
  test(`heights model matches the built ${style} kit (kind x roof x features)`, () => {
    const bad: string[] = [];
    let n = 0;
    for (const { id: kind } of BUILDING_KINDS)
      for (const { id: roof } of ROOF_TYPES)
        for (const features of [[], ['chimney'], ['belltower'], ['crenellated']])
          for (const [w, d, floors] of [
            [4, 4, 2],
            [4, 4, 1], // one storey, square: the sahel round houses
            [5, 3, 1],
            [3, 6, 3],
          ])
            // variant 2: ornament bit with even tint / accent; 7: ornament with odd tint / accent (east roof room / shelter, flat-topped menzah)
            for (const variant of [0, 2, 7]) {
              const { L, b } = one(style, { kind, roof, w, d, floors, features, variant });
              n++;
              const e = compare(L, b);
              if (e) bad.push(e);
            }
    // tower-proportioned buildings (common.ts towerPlan): belfry and battlement crowns
    for (const features of [['belltower'], ['crenellated']])
      for (const [w, d, floors] of [
        [2, 2, 5],
        [4, 4, 5],
        [2, 6, 5],
        [6, 2, 5],
      ])
        for (const variant of [0, 2]) {
          const { L, b } = one(style, { kind: 'house', roof: 'gable', w, d, floors, features, variant });
          n++;
          const e = compare(L, b);
          if (e) bad.push(e);
        }
    // compounds (indian temple, sahel palace / shrine) at full size, the door on every side
    for (const [kind, roof] of [
      ['temple', 'hip'],
      ['temple', 'flat'],
      ['palace', 'gable'],
    ])
      for (const door of ['south', 'north', 'east', 'west'])
        for (const [w, d] of [
          [8, 7],
          [9, 9],
        ]) {
          const { L, b } = one(style, { kind, roof, w, d, floors: 1, floorHeight: 3, door, features: [], variant: 0 });
          n++;
          const e = compare(L, b);
          if (e) bad.push(e);
        }
    assert.ok(n > 1000);
    assert.deepEqual(bad.slice(0, 15), [], `${bad.length} of ${n} buildings differ from the kit (fix src/port/heights.ts or tell the kit artist)`);
  });

test('roof tile `plastered` shapes: the Gold Coast flat house, the Omani round gun tower, the open bastions', () => {
  const bad: string[] = [];
  const check = (style: string, building: Record<string, unknown>) => {
    const { L, b } = one(style, { roof: 'flat', roofTile: 'plastered', features: [], variant: 0, ...building });
    const e = compare(L, b);
    if (e) bad.push(e);
    return Math.max(...builtCellTops(L, b).values());
  };
  for (const { id: kind } of BUILDING_KINDS)
    for (const wall of ['stone', 'adobe', 'plaster'])
      for (const features of [[], ['crenellated'], ['chimney'], ['arcade', 'balcony']])
        for (const [w, d, floors] of [[5, 4, 1], [4, 3, 2], [3, 6, 1]])
          for (const variant of [0, 2, 3, 7]) check('sahel', { kind, wall, features, w, d, floors, variant });
  for (const [w, d, floors, floorHeight] of [[4, 4, 4, 2], [3, 3, 4, 1.6], [2, 2, 4, 1.5], [3, 5, 5, 2]]) check('arabian', { kind: 'landmark', wall: 'stone', features: ['crenellated'], w, d, floors, floorHeight });
  for (const [w, d] of [[8, 6], [5, 5]]) check('northern', { kind: 'landmark', wall: 'whitewash', features: ['crenellated'], w, d, floors: 2 });
  assert.deepEqual(bad.slice(0, 15), [], `${bad.length} buildings differ`);
  // a flat house is much lower than the same one under thatch, and only the tile asks for it
  const house = { kind: 'house', wall: 'stone', w: 5, d: 4, floors: 1 };
  assert.ok(check('sahel', house) < check('sahel', { ...house, roofTile: 'terracotta' }));
});

test('the analysis measures a building in its own style when it overrides the port style', () => {
  // an indian 1-floor gable house (pitch 0.95) and an arabian temple (crowned by a dome) in an iberian port
  for (const [style, building] of [
    ['indian', { kind: 'house', roof: 'gable', w: 4, d: 4, floors: 1 }],
    ['arabian', { kind: 'temple', roof: 'gable', w: 5, d: 5, floors: 2 }],
    ['sahel', { kind: 'house', roof: 'hip', w: 3, d: 3, floors: 1 }],
  ] as const) {
    const { L, b } = one('iberian', { ...building, style, features: [], variant: 0 });
    const own = one(style, { ...building, features: [], variant: 0 });
    const h = buildingTopHeight(L, b);
    assert.equal(h.top, buildingTopHeight(own.L, own.b).top, `${style} override measured like a ${style} port`);
    assert.notEqual(h.top, buildingTopHeight(one('iberian', { ...building, features: [], variant: 0 }).L, one('iberian', { ...building, features: [], variant: 0 }).b).top, `${style} differs from iberian`);
    // and against the geometry the kit builds for the override
    const built = builtCellTops(L, b);
    for (let z = b.z; z < b.z + b.d; z++)
      for (let x = b.x; x < b.x + b.w; x++) assert.ok(Math.abs(buildingCellTop(L, b, x, z) - (built.get(`${x},${z}`) ?? h.base)) <= CELL_TOL, `${style} override cell ${x},${z}`);
    const bt = Math.max(...built.values());
    assert.ok(Math.abs(h.top - bt) <= TOP_TOL, `${style} override top ${h.top} vs built ${bt}`);
  }
});

test('the northern tower mill: the height model measures its stage, body and cap, not a solid block', () => {
  const bad: string[] = [];
  for (const [floors, floorHeight] of [[4, 2.4], [5, 2.6]])
    for (const variant of [0, 1, 2, 3]) {
      const { L, b } = one('northern', { kind: 'landmark', roof: 'flat', wall: 'brick', w: 4, d: 4, floors, floorHeight, features: ['crenellated', 'balcony'], variant });
      const e = compare(L, b);
      if (e) bad.push(e);
    }
  assert.deepEqual(bad, []);
});
