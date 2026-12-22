// A prop with an id may carry a zh label (round trip, needs an id, listed by get_port); a sell
// spot bound to a stall without a side stands east or west of it (alternating with the stall's
// column), not south (between the camera and the goods) or north (under the awning).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatPort, parsePort } from '../src/port/format.ts';
import { spotPlace } from '../src/port/layout.ts';
import { applyOps, createPort } from '../src/port/ops.ts';
import { renderTextMap } from '../src/port/textmap.ts';

const base = () => applyOps(createPort({ name: 'l', width: 12, depth: 10 }), [{ op: 'setSpawn', x: 0.5, z: 9.5 }]);

test('prop label: optional zh name on a prop with an id, kept through the file and listed', () => {
  const L = applyOps(base(), [{ op: 'addProp', prop: { type: 'gate', x: 5, z: 3, id: 'north-gate', label: '北门' } }]);
  assert.equal(L.props[0].label, '北门');
  const text = formatPort(L);
  assert.match(text, /"id": "north-gate",\s*"label": "北门",\s*"type": "gate"/);
  assert.equal(parsePort(text).props[0].label, '北门');
  assert.match(renderTextMap(L, { layer: 'objects' }), /north-gate "北门" gate at 5,3/);
  assert.throws(() => applyOps(base(), [{ op: 'addProp', prop: { type: 'gate', x: 5, z: 3, label: '北门' } }]), /label needs an id/);
  const R = applyOps(L, [{ op: 'updateProp', id: 'north-gate', patch: { label: '海门' } }]);
  assert.equal(R.props[0].label, '海门');
  assert.equal(applyOps(L, [{ op: 'updateProp', id: 'north-gate', patch: { label: null } }]).props[0].label, undefined);
});

test('sell spot default side: east or west of the stall, alternating with its column, facing it', () => {
  const L = applyOps(base(), [
    { op: 'addProp', prop: { type: 'stall', x: 4, z: 4, id: 's4' } },
    { op: 'addProp', prop: { type: 'stall', x: 7, z: 4, id: 's7' } },
  ]);
  const at = (prop: string, kind: 'sell' | 'work') => spotPlace({ id: 'x', kind, prop: { id: prop } } as never, L);
  assert.deepEqual(at('s4', 'sell'), { x: 5, z: 4, facing: 'left' });
  assert.deepEqual(at('s7', 'sell'), { x: 6, z: 4, facing: 'right' });
  // the next side when that one is taken
  assert.deepEqual(spotPlace({ id: 'x', kind: 'sell', prop: { id: 's4' } } as never, L, (x) => x !== 5), { x: 3, z: 4, facing: 'right' });
  // other kinds keep south first
  assert.deepEqual(at('s4', 'work'), { x: 4, z: 5, facing: 'up' });
});
