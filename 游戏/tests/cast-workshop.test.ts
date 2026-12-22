// The archetype workshop's pure side: the stage shows any archetype (a new file-only one too),
// "try it in a port" puts a crowd of it near a point, ports using it, the undo stack, zh messages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UndoStack, buildCastStage, crowdNear, nextLookName, portsUsing, zhNpcProblem } from '../src/editor/workshop/castModel.ts';
import { createNpcDef, applyNpcDefOps } from '../src/npc/defs/ops.ts';
import { setNpcDefs } from '../src/npc/defs/registry.ts';
import { applyOps, createPort } from '../src/port/ops.ts';

const fish = createNpcDef({ id: 'scratch-fishwife', label: '渔妇' });
const carrier = applyNpcDefOps(createNpcDef({ id: 'scratch-porter', label: '脚夫' }), [{ op: 'updateNpcDef', patch: { carries: ['sack'] } }]);
setNpcDefs([fish, carrier]);

test('the cast stage holds three of a new archetype; a carrier carries', () => {
  for (const d of [fish, carrier]) {
    const st = buildCastStage(d, 'iberian');
    assert.equal(st.problem, null, String(st.problem));
    assert.deepEqual(st.layout.npcs.map((n) => n.archetype), [d.id, d.id, d.id]);
  }
  const work = buildCastStage(carrier, 'iberian').layout.npcs.find((n) => n.id === 'work');
  assert.equal(work?.routine?.[0].do, 'carry');
});

test('a crowd of the archetype near a point: in the nearest zone, or a new zone', () => {
  const L = applyOps(createPort({ name: 'p', width: 30, depth: 20 }), [{ op: 'addZone', zone: { id: 'plaza', label: '广场', rects: [{ x: 2, z: 2, w: 6, d: 6 }] } }]);
  const r = crowdNear(L, fish.id, 4, 4);
  assert.ok(r);
  assert.deepEqual(r!.layout.population.map((p) => [p.zone, p.archetype]), [['plaza', fish.id]]);
  const bare = createPort({ name: 'q', width: 20, depth: 20 });
  const r2 = crowdNear(bare, fish.id, 10, 10);
  assert.ok(r2 && r2.layout.zones.some((z) => z.id === 'workshop-try-zone'));
  assert.deepEqual(portsUsing(fish.id, [{ id: 'q', raw: { population: [{ archetype: [fish.id, 'sailor'] }], npcs: [{ archetype: fish.id }, {}] } }]), [{ port: 'q', npcs: 1, spawners: 1 }]);
  assert.deepEqual(portsUsing('sailor', [{ id: 'q', raw: { npcs: [{}] } }]), [{ port: 'q', npcs: 1, spawners: 0 }], 'an NPC without archetype is a sailor');
});

test('undo stack with coalescing and snapshots; look names; zh messages', () => {
  let t = 0;
  const u = new UndoStack(1, () => t);
  u.commit(2, 'a', 'k');
  t = 100;
  u.commit(3, 'a', 'k');
  assert.equal(u.undo(), 1);
  assert.equal(u.redo(), 3);
  const v = new UndoStack(0);
  v.restore(u.snapshot());
  assert.equal(v.current, 3);
  assert.equal(nextLookName('sailor', [1, 2, 3]), 'sailor-4');
  assert.equal(nextLookName('scratch-fishwife', []), 'scratch-fishwife');
  assert.match(zhNpcProblem('op[0] (updateNpcDef) failed:\n  - an animal carries nothing: carries must be []'), /^动物不能搬东西/);
});
