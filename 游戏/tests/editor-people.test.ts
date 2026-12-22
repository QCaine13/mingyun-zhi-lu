// The designer's pure helpers for data-defined props (anchors, palette, params) and for people
// (zones, spawners, routine steps, targets picked on the map).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anchorForOp, describeAnchor, faceHit, pickAnchored, propsOnBuilding, sagPoints } from '../src/editor/anchors.ts';
import { friendly, propsLost, tryOps } from '../src/editor/edit.ts';
import { defaultStep, dragRect, enabledVerbs, freeWhens, nextSpawnerId, nextZoneId, rectBetween, rectEdgeAt, routineSummary, targetFromPick, zoneBudget, zonesAt } from '../src/editor/people.ts';
import { paramPatch, paramValues, propPalette } from '../src/editor/props.ts';
import { applyOps, createPort } from '../src/port/ops.ts';
import { propTypes } from '../src/port/styles.ts';
import { setPropDefs } from '../src/props/registry.ts';
import { validatePropDef } from '../src/props/validate.ts';
import { ALL_TEST_DEFS } from './fixtures/prop-defs.ts';

setPropDefs(ALL_TEST_DEFS.map((d) => validatePropDef(d)));

const L = applyOps(createPort({ name: 'e', width: 20, depth: 16 }), [
  { op: 'setSpawn', x: 15.5, z: 8.5 },
  { op: 'addBuilding', building: { id: 'h1', x: 4, z: 4, w: 4, d: 3, floors: 2, roof: 'gable', wall: 'plaster' } },
  { op: 'addBuilding', building: { id: 'h2', x: 4, z: 10, w: 4, d: 3, floors: 2, roof: 'gable', wall: 'plaster' } },
  { op: 'addProp', prop: { type: 'crate', x: 12, z: 3 } },
  { op: 'addProp', prop: { type: 'laundry-line', span: [{ building: 'h1', side: 'south', t: 0.5, h: 3 }, { building: 'h2', side: 'north', t: 0.5, h: 3 }] } },
  { op: 'addZone', zone: { id: 'yard', label: '院子', rects: [{ x: 10, z: 8, w: 4, d: 4 }] } },
]);
const norm = (x: number, y: number, z: number) => {
  const k = Math.hypot(x, y, z);
  return [x / k, y / k, z / k];
};
const ray = (o: [number, number, number], d: [number, number, number]) => {
  const [dx, dy, dz] = norm(...d);
  return { ox: o[0], oy: o[1], oz: o[2], dx, dy, dz };
};

test('a ray finds the wall it points at; the roof edge reaches edge-on walls', () => {
  const south = faceHit(L, ray([6, 2, 14], [0, -0.1, -1]), 'wall', 2.6, 0);
  assert.deepEqual(south?.anchor, { building: 'h2', side: 'south', t: 0.5, h: 2.6 });
  // straight down near the east eave of h1: its east wall (edge-on from the default camera)
  const east = faceHit(L, ray([7.8, 30, 5.5], [0, -1, 0]), 'wall', 2.6, 0);
  assert.equal(east?.anchor.side, 'east');
  assert.equal(east?.anchor.t, 0.5);
  // the wall height control is clamped to the wall top (2 floors x 2.4)
  assert.equal(faceHit(L, ray([6, 2, 14], [0, -0.1, -1]), 'wall', 99, 0)?.anchor.h, 4.8);
  // roof mode: h = wall top + the offset
  assert.deepEqual(faceHit(L, ray([6, 30, 5.5], [0, -1, 0]), 'roof', 0, 1)?.anchor, { building: 'h1', side: 'roof', t: 0.5, h: 5.8 });
  // nothing there
  assert.equal(faceHit(L, ray([16, 30, 2], [0, -1, 0]), 'wall', 2, 0), null);
  // the validator decides: a sign on h1's east wall is fine
  const add = tryOps(L, [{ op: 'addProp', prop: { type: 'shop-sign', attach: anchorForOp(L, east!.anchor) } as never }]);
  assert.ok(add.ok);
  assert.match(describeAnchor(L, east!.anchor), /建筑 h1 东墙 · 位置 0.5 · 高 2.6/);
});

test('anchored props are picked where they hang; spans sag; the building lists them', () => {
  const i = L.props.findIndex((p) => p.type === 'laundry-line');
  assert.ok(pickAnchored(L, i, ray([6, 30, 8.5], [0, -1, 0])) !== null, 'straight down onto the line');
  assert.equal(pickAnchored(L, i, ray([9, 30, 8.5], [0, -1, 0])), null, 'a metre beside it');
  const pts = sagPoints({ x: 0, y: 3, z: 0 }, { x: 4, y: 3, z: 0 }, 0.25, 4);
  assert.equal(pts[2][1], 2.75);
  assert.deepEqual(propsOnBuilding(L, 'h1').map((p) => p.id), ['laundry-line-1']);
  // deleting the building takes the line along: reported by the diff
  const del = tryOps(L, [{ op: 'removeBuilding', id: 'h1' }]);
  assert.ok(del.ok);
  assert.deepEqual(propsLost(L, del.layout), [{ id: 'laundry-line-1', type: 'laundry-line' }]);
});

test('the palette lists every registry type by category; params come from the definitions', () => {
  const groups = propPalette('iberian');
  const ids = groups.flatMap((g) => g.items.map((i) => i.id)).sort();
  assert.deepEqual(ids, propTypes().map((t) => t.id).sort());
  assert.ok(groups.find((g) => g.id === 'motion')?.items.some((i) => i.id === 'laundry-line' && i.placement === 'span'));
  assert.deepEqual(propPalette('iberian', '晾衣').flatMap((g) => g.items.map((i) => i.id)), ['laundry-line']);
  // boat length / beam default by kind; changing the kind clears them
  const boat = paramValues('boat', { kind: 'skiff' });
  assert.equal(boat.length, 5);
  assert.deepEqual(paramPatch('boat', 'kind', 'skiff'), { kind: 'skiff', length: null, beam: null });
  assert.deepEqual(paramValues('treadwheel-crane'), { load: 'none' });
});

test('zones: rects, ids, edges, budgets', () => {
  assert.deepEqual(rectBetween(L, [18, 14], [25, 30]), { x: 18, z: 14, w: 2, d: 2 }, 'clipped to the grid');
  assert.equal(nextZoneId(L), 'zone-1');
  assert.equal(nextSpawnerId(L, 'yard'), 'yard-crowd');
  assert.deepEqual(zonesAt(L, 11, 9).map((z) => z.id), ['yard']);
  const r = { x: 10, z: 8, w: 4, d: 4 };
  const e = rectEdgeAt(r, 14.1, 9, 0.3);
  assert.deepEqual(e, { l: false, r: true, t: false, b: false });
  assert.deepEqual(dragRect(r, e, 0, 0, 16, 9), { x: 10, z: 8, w: 6, d: 4 });
  assert.deepEqual(dragRect(r, null, 2, -1, 0, 0), { x: 12, z: 7, w: 4, d: 4 });
  const P = applyOps(L, [{ op: 'addPopulation', population: { id: 'yard-crowd', archetype: 'townsman', zone: 'yard', count: { day: 5 } } }]);
  assert.deepEqual(zoneBudget(P, 'yard', { day: 3 }).find((b) => b.period === 'day'), { period: 'day', label: '白昼', zone: 5, port: 5, view: 3 });
});

test('routine steps from the registries validate; map clicks become targets', () => {
  const N = applyOps(L, [{ op: 'addNpc', npc: { id: 'n1', x: 14, z: 13 } }]);
  for (const v of enabledVerbs()) {
    // phase N4 verbs (work / talk / sit / lightLanterns) get the given zone as their place
    const steps = [defaultStep(N, 'day', v.id, 'yard')];
    const r = tryOps(N, [{ op: 'updateNpc', id: 'n1', patch: { routine: steps } }]);
    assert.ok(r.ok, `${v.id}: ${r.ok ? '' : r.problem}`);
  }
  assert.deepEqual(freeWhens([{ when: 'day', do: 'idle' }, { when: '*', do: 'idle' }]), ['dawn', 'dusk', 'night']);
  assert.deepEqual(targetFromPick(N, { kind: 'building', id: 'h1' }, null, ['door']), { target: 'door:h1', ops: [] });
  // a crate without an id gets one in the same batch
  const crate = targetFromPick(N, { kind: 'prop', index: 0 }, null, ['prop']);
  assert.equal(crate?.target, 'prop:crate-1');
  const withId = tryOps(N, [...(crate?.ops ?? []), { op: 'updateNpc', id: 'n1', patch: { routine: [{ when: '*', do: 'goto', target: crate!.target }] } }]);
  assert.ok(withId.ok, withId.ok ? '' : withId.problem);
  assert.deepEqual(targetFromPick(N, null, [11, 9], ['zone']), { target: 'zone:yard', ops: [] });
  assert.deepEqual(targetFromPick(N, null, [0, 5], ['zone', 'edge']), { target: 'edge:west', ops: [] });
  assert.equal(targetFromPick(N, null, [5, 5], ['zone']), null);
  assert.match(routineSummary(N, [{ when: 'dawn', do: 'goto', target: 'door:h1' }]), /黎明 前往 h1 门口/);
});

test('validator messages get a plain zh version (the original stays)', () => {
  const m = friendly('props[3] (laundry-line) spans 9.2 units between its anchors; its definition allows 2..7');
  assert.match(m, /^两端相距 9.2 格，这种道具只能拉 2–7 格（props/);
  assert.match(friendly('npcs[0].routine[1]: a second step for "day" (one step per period)'), /^同一时段只能有一步/);
});

test('a fortification piece without an id is hung on through {at}; the op gives it an id', () => {
  const W = applyOps(L, [{ op: 'addProp', prop: { type: 'wall', x: 15, z: 4 } }]);
  const hit = faceHit(W, ray([15.5, 1.5, 12], [0, -0.05, -1]), 'wall', 1.5, 0);
  assert.equal(hit?.anchor.side, 'south');
  const op = anchorForOp(W, hit!.anchor);
  assert.deepEqual(op.at, [15, 4]);
  const r = tryOps(W, [{ op: 'addProp', prop: { type: 'shop-sign', attach: op } as never }]);
  assert.ok(r.ok, r.ok ? '' : r.problem);
  assert.equal(r.layout.props.find((p) => p.type === 'wall')?.id, 'wall-1');
});
