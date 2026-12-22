// The designer's activity spots: where a click puts one (bound to the stall / wall beside it, or a
// bare cell), capacity, verbs' defaults, spot targets picked on the map, a lamplighter's round,
// the activity mix and the crowd check's N4 findings in Chinese.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tryOps } from '../src/editor/edit.ts';
import { defaultStep, enabledVerbs, targetFromPick, targetLabel } from '../src/editor/people.ts';
import { lanternRound, liveMix, mixText, nextSpotId, spotAt, spotCapacity, spotFormAt, spotsForVerb, spotsInZone, zhFinding } from '../src/editor/spots.ts';
import { applyOps, createPort } from '../src/port/ops.ts';
import { setPropDefs } from '../src/props/registry.ts';
import { validatePropDef } from '../src/props/validate.ts';
import { ALL_TEST_DEFS } from './fixtures/prop-defs.ts';

setPropDefs(ALL_TEST_DEFS.map((d) => validatePropDef(d)));

const L = applyOps(createPort({ name: 's', width: 24, depth: 16 }), [
  { op: 'setSpawn', x: 20.5, z: 12.5 },
  { op: 'addBuilding', building: { id: 'h1', x: 2, z: 2, w: 4, d: 3, floors: 2, roof: 'gable', wall: 'plaster' } },
  { op: 'addProp', prop: { id: 'stall-1', type: 'stall', x: 12, z: 5 } },
  { op: 'addProp', prop: { id: 'lamp-a', type: 'lantern', x: 10, z: 9 } },
  { op: 'addProp', prop: { id: 'lamp-b', type: 'lantern', x: 16, z: 9 } },
  { op: 'addZone', zone: { id: 'market', label: '集市', rects: [{ x: 8, z: 3, w: 12, d: 9 }] } },
]);

test('a spot binds to the stall or wall beside it, else to its cell', () => {
  const s = spotFormAt(L, 12, 6);
  assert.deepEqual(s.form, { prop: { id: 'stall-1', side: 'south' } });
  assert.match(s.what, /南侧/);
  assert.deepEqual(spotFormAt(L, 12, 6, false).form, { x: 12, z: 6 });
  assert.deepEqual(spotFormAt(L, 6, 3).form, { building: { id: 'h1', side: 'east', t: 0.5 } });
  assert.deepEqual(spotFormAt(L, 2, 5).form, { building: { id: 'h1', side: 'south', t: 0 } });
  assert.deepEqual(spotFormAt(L, 15, 13).form, { x: 15, z: 13 });
  // every form validates and lands on the clicked cell
  let M = L;
  for (const [x, z, kind] of [[12, 6, 'sell'], [6, 3, 'guard'], [2, 5, 'sit'], [15, 13, 'talk']] as const) {
    const r = tryOps(M, [{ op: 'addSpot', spot: { id: nextSpotId(M, kind), kind, ...spotFormAt(M, x, z).form } }]);
    assert.ok(r.ok, r.ok ? '' : r.problem);
    M = r.layout;
    assert.equal(spotAt(M, x, z)?.kind, kind);
  }
  assert.equal(nextSpotId(M, 'sell'), 'sell-2');
  // a bound spot moves with its stall
  const moved = applyOps(M, [{ op: 'updateProp', id: 'stall-1', patch: { x: 13 } }]);
  assert.equal(spotAt(moved, 13, 6)?.id, 'sell-1');
  assert.deepEqual(spotsInZone(M, 'market').map((q) => q.id), ['sell-1']);
  assert.deepEqual(spotsForVerb(M, 'sit').map((q) => q.id), ['sit-1']);
  // capacity: a talk spot in the open has three sides; against the wall fewer
  assert.equal(spotCapacity(M, M.spots.find((q) => q.id === 'talk-1')!).holds, 3);
  const T = applyOps(M, [{ op: 'addSpot', spot: { id: 't2', kind: 'talk', x: 6, z: 2 } }]);
  const tight = spotCapacity(T, T.spots.find((q) => q.id === 't2')!);
  assert.equal(tight.holds, 2);
  assert.equal(spotCapacity(M, M.spots.find((q) => q.id === 'sell-1')!).holds, 1);
});

test('new verbs get a place by default (zone, else a suitable spot) and validate', () => {
  const N = applyOps(L, [{ op: 'addNpc', npc: { id: 'n1', x: 20, z: 14 } }]);
  for (const v of enabledVerbs()) {
    const r = tryOps(N, [{ op: 'updateNpc', id: 'n1', patch: { routine: [defaultStep(N, 'day', v.id, 'market')] } }]);
    assert.ok(r.ok, `${v.id}: ${r.ok ? '' : r.problem}`);
  }
  const noZones = applyOps(createPort({ name: 'z', width: 10, depth: 10 }), [{ op: 'addSpot', spot: { id: 'bench', kind: 'sit', x: 3, z: 3 } }]);
  assert.deepEqual(defaultStep(noZones, 'day', 'sit'), { when: 'day', do: 'sit', at: 'spot:bench' });
  // picking a spot on the map, filtered by kind
  const S = applyOps(L, [{ op: 'addSpot', spot: { id: 'fish', kind: 'sell', label: '鱼摊', prop: { id: 'stall-1', side: 'south' } } }]);
  assert.deepEqual(targetFromPick(S, null, [12, 6], ['spot'], ['sell']), { target: 'spot:fish', ops: [] });
  assert.equal(targetFromPick(S, null, [12, 6], ['spot'], ['sit']), null);
  assert.equal(targetLabel(S, 'spot:fish'), '活动点 鱼摊');
});

test("lamplighter's round, activity mix, N4 findings in Chinese", () => {
  assert.deepEqual(lanternRound(L, 'market', [17, 10]).map((p) => p.id), ['lamp-b', 'lamp-a']);
  const m = liveMix([
    { present: true, verb: 'work' },
    { present: true, verb: 'talk', talkingTo: ['b'] },
    { present: true, verb: 'wander' },
    { present: true, verb: 'wander' },
    { present: false, verb: 'sit' },
  ]);
  assert.deepEqual([m.mix.work, m.mix.talk, m.mix.wander, m.mix.sit, m.talking], [1, 1, 2, 0, 1]);
  assert.equal(mixText(m.mix, m.talking), '干活 1 · 聊天 1（在聊 1） · 闲逛 2 —— 有事做 50%');
  assert.match(zhFinding('spot bench is booked by both n1 and n2 at day')!, /两个人的日程同时指定/);
  assert.match(zhFinding('talk spot corner at 4,5 has room for 1 talker(s): it needs free cells')!, /只站得下 1 人/);
  assert.match(zhFinding('npc n3 spent 60s of day (seed 1) on a talk step without ever meeting anyone (a lone talker)') ?? '', /没凑成一组/);
  assert.match(zhFinding('npc lamp: zone quay has no lantern')!, /没有路灯/);
  assert.match(zhFinding('spawner s: the lantern at 3,4 (lamp-1) has no reachable cell beside it')!, /够不着/);
  assert.equal(zhFinding('something else'), null);
});
