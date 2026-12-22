// The designer's pure editing helpers with definition-file prop types (string types, rect and
// anchored placements): selection, hover description, move / delete / duplicate, picking boxes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deleteOps, describeCell, duplicate, moveOps, resolveSel, selOf, tryOps } from '../src/editor/edit.ts';
import { propBox } from '../src/editor/picking.ts';
import { applyOps, createPort } from '../src/port/ops.ts';
import { setPropDefs } from '../src/props/registry.ts';
import { validatePropDef } from '../src/props/validate.ts';
import { ALL_TEST_DEFS } from './fixtures/prop-defs.ts';

setPropDefs(ALL_TEST_DEFS.map((d) => validatePropDef(d)));

const L = applyOps(createPort({ name: 'e', width: 20, depth: 16 }), [
  { op: 'setSpawn', x: 15.5, z: 8.5 },
  { op: 'addBuilding', building: { id: 'h1', x: 4, z: 4, w: 4, d: 3, floors: 2, roof: 'gable', wall: 'plaster' } },
  { op: 'addBuilding', building: { id: 'h2', x: 4, z: 10, w: 4, d: 3, floors: 2, roof: 'gable', wall: 'plaster' } },
  { op: 'addProp', prop: { type: 'treadwheel-crane', x: 12, z: 3 } },
  { op: 'addProp', prop: { type: 'shop-sign', attach: { building: 'h1', side: 'east', t: 0.5, h: 2 } } },
  { op: 'addProp', prop: { type: 'laundry-line', span: [{ building: 'h1', side: 'south', t: 0.5, h: 3 }, { building: 'h2', side: 'north', t: 0.5, h: 3 }] } },
]);

test('editor helpers with rect and anchored definition props', () => {
  // hover: the rect prop's label on both of its cells
  assert.deepEqual(describeCell(L, 13, 3)?.things, ['踏轮起重机']);
  assert.deepEqual(describeCell(L, 6, 8)?.things, [], 'a span occupies no cell');
  // selection round trip: rect by its cell, anchored by id
  const crane = selOf(L, { kind: 'prop', index: 0 });
  const sign = selOf(L, { kind: 'prop', index: 1 });
  assert.deepEqual([crane, sign], [{ kind: 'prop', x: 12, z: 3 }, { kind: 'prop', x: 8, z: 5, id: 'shop-sign-1' }]);
  assert.deepEqual([resolveSel(L, crane), resolveSel(L, sign)], [{ kind: 'prop', index: 0 }, { kind: 'prop', index: 1 }]);
  // move: the rect moves by cells; an anchored prop does not move by cells (no ops)
  const mv = tryOps(L, moveOps(L, crane, 1, 2));
  assert.ok(mv.ok && mv.layout.props[0].x === 13 && mv.layout.props[0].z === 5);
  assert.deepEqual(moveOps(L, sign, 1, 0), []);
  // delete: anchored by id, rect by cell
  assert.deepEqual(deleteOps(sign), [{ op: 'removeProp', id: 'shop-sign-1' }]);
  const del = tryOps(L, [...deleteOps(sign), ...deleteOps(crane)]);
  assert.ok(del.ok);
  assert.deepEqual(del.layout.props.map((p) => p.id ?? p.type), ['laundry-line-1']);
  // duplicate: a rect copy lands next to it; anchored props are not duplicated by cells
  const dup = duplicate(L, crane);
  assert.ok(dup && dup.layout.props.length === 4 && dup.layout.props[3].type === 'treadwheel-crane');
  assert.equal(duplicate(L, sign), null);
  // picking box covers the whole rect footprint
  const b = propBox(L, 0);
  assert.deepEqual([b.min[0], b.max[0], b.min[2], b.max[2]], [12.12, 13.88, 3.12, 3.88]);
});
