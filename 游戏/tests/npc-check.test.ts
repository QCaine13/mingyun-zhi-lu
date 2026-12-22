import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyOps, createPort, type PortOp } from '../src/port/ops.ts';
import type { PortLayout } from '../src/port/layout.ts';
import { preciseReach, stepMove } from '../src/port/walk.ts';
import { DIRS8, navGraph, navOnlyCells } from '../src/npc/nav.ts';
import { readPort } from '../tools/portFiles.ts';
import { PNG_SIGNATURE } from '../tools/port-mcp/png.ts';
import { checkNpcs } from '../tools/npc-check/check.ts';
import { DEFAULT_VIEW_CELLS } from '../src/port/camera.ts';
import { lisbonTrial } from '../tools/npc-check/lisbon-trial.ts';

function town(extra: PortOp[] = []): PortLayout {
  const L = createPort({ name: 't', width: 30, depth: 20, ground: 'cobble', level: 2 });
  return applyOps(L, [
    { op: 'setMeta', edges: { west: 'land' } },
    { op: 'addBuilding', building: { id: 'inn', kind: 'inn', x: 20, z: 2, w: 4, d: 3, floors: 1, roof: 'gable', wall: 'plaster', door: 'south' } },
    { op: 'addZone', zone: { id: 'plaza', label: 'plaza', rects: [{ x: 2, z: 8, w: 10, d: 8 }] } },
    ...extra,
  ]);
}

test('nav graph: every edge is a real move of the game movement code, and it reaches exactly what real movement reaches', () => {
  for (const id of ['lisbon', 'sample-dock', 'ceuta']) {
    const { layout: L } = readPort(id);
    const nav = navGraph(L);
    const W = L.width;
    let edges = 0;
    for (let i = 0; i < nav.edges.length; i++) {
      const m = nav.edges[i];
      if (!m) continue;
      const x = i % W;
      const z = (i - x) / W;
      for (let k = 0; k < 8; k++) {
        if (!(m & (1 << k))) continue;
        edges++;
        const [dx, dz] = DIRS8[k];
        const p = stepMove({ x: x + 0.5, y: nav.height[i], z: z + 0.5, radius: 0.3 }, dx, dz, nav.walk);
        assert.ok(Math.abs(p.x - (x + dx + 0.5)) < 1e-6 && Math.abs(p.z - (z + dz + 0.5)) < 1e-6, `${id}: edge ${x},${z} -> ${x + dx},${z + dz} is not a real move`);
      }
    }
    assert.ok(edges > 100);
    assert.deepEqual(navOnlyCells(nav, preciseReach(L).cells), [], `${id}: the graph reaches cells real movement does not`);
  }
});

test('npc:check passes a working town and draws a heatmap', () => {
  const L = town([
    { op: 'addPopulation', population: { id: 'folk', archetype: ['townsman', 'child'], zone: 'plaza', count: { dawn: 2, day: 8, dusk: 4 }, seed: 1 } },
    { op: 'addNpc', npc: { id: 'guest', x: 5, z: 17, routine: [{ when: 'dusk', do: 'goto', target: 'door:inn', then: 'enter' }, { when: '*', do: 'wander', zone: 'plaza' }] } },
  ]);
  const r = checkNpcs('t', L, { seeds: [1, 2], seconds: 20 });
  assert.equal(r.pass, true, JSON.stringify(r.findings));
  assert.deepEqual(r.steps.map((s) => [s.name, s.status]), [['npc-def', 'pass'], ['nav', 'pass'], ['targets', 'pass'], ['budget', 'pass'], ['simulate', 'pass']]);
  assert.equal(r.periods.day.headcount, 9);
  assert.equal(r.periods.night.headcount, 1); // the guest wanders at night ('*')
  assert.ok(r.periods.day.walked > 0);
  assert.ok(r.heatmap && r.heatmap.subarray(0, 8).equals(PNG_SIGNATURE));
  assert.ok(r.cost.msPerSimSecond >= 0 && r.cost.ticks === 2 * 4 * 400);
});

test('npc:check fails over-budget crowds', () => {
  const L = town([{ op: 'addPopulation', population: { id: 'mob', archetype: 'townsman', zone: 'plaza', count: { day: 45 }, seed: 1 } }]);
  const r = checkNpcs('t', L, { seeds: [1], seconds: 12, heatmap: false }); // arrivals are spread over 8 s
  assert.equal(r.pass, false);
  assert.equal(r.steps.find((s) => s.name === 'budget')?.status, 'fail');
  const texts = r.findings.filter((f) => f.key === 'npc-budget').map((f) => f.text).join('\n');
  assert.match(texts, /zone plaza: 45 NPCs at day/);
  assert.ok(texts.includes(`inside one ${DEFAULT_VIEW_CELLS.across}x${DEFAULT_VIEW_CELLS.deep} camera view`), texts);
});

test('npc:check fails unreachable targets and zones', () => {
  const L = town([
    { op: 'paint', rect: { x: 0, z: 0, w: 30, d: 1 }, ground: 'water', level: 0 },
    // a walled-off yard in the south-east with a zone inside
    ...[24, 25, 26, 27, 28, 29].map((x): PortOp => ({ op: 'addProp', prop: { type: 'wall', x, z: 14 } })),
    ...[15, 16, 17, 18, 19].map((z): PortOp => ({ op: 'addProp', prop: { type: 'wall', x: 24, z } })),
    { op: 'addZone', zone: { id: 'yard', label: 'yard', rects: [{ x: 25, z: 15, w: 5, d: 5 }] } },
    { op: 'addPopulation', population: { id: 'lost', archetype: 'townsman', zone: 'yard', count: { day: 2 }, seed: 1 } },
    { op: 'addNpc', npc: { id: 'sailor', x: 5, z: 10, routine: [{ when: '*', do: 'goto', target: 'edge:north' }] } },
  ]);
  const r = checkNpcs('t', L, { seeds: [1], seconds: 2, heatmap: false });
  assert.equal(r.steps.find((s) => s.name === 'targets')?.status, 'fail');
  assert.ok(r.findings.some((f) => f.key === 'npc-zone-unreachable' && /yard/.test(f.text)));
  assert.ok(r.findings.some((f) => f.key === 'npc-target-unreachable' && /edge:north/.test(f.text)));
});

test('the Lisbon trial (in memory) passes the check', () => {
  const L = lisbonTrial();
  assert.ok(L.population.length >= 8 && L.zones.length >= 5);
  const r = checkNpcs('lisbon-npc-trial', L, { seeds: [1], seconds: 20, heatmap: false });
  assert.equal(r.pass, true, r.findings.map((f) => f.text).join('\n'));
  assert.ok(r.periods.day.headcount >= 90, `day headcount ${r.periods.day.headcount}`);
  assert.ok(r.cost.msPerTick < 1, `${r.cost.msPerTick} ms per tick`);
});

test('validation rejects a fixed NPC in a functional doorway; npc:check still catches one (defence in depth)', () => {
  // inn door cell = 21,5; spawn = 15.5,10.5
  assert.throws(() => town([{ op: 'addNpc', npc: { id: 'doorman', x: 21, z: 5 } }]), /door cell 21,5 is occupied by npc doorman/);
  const ok = town([
    { op: 'addNpc', npc: { id: 'a', x: 15, z: 9 } },
    { op: 'addNpc', npc: { id: 'b', x: 14, z: 10 } },
    { op: 'addNpc', npc: { id: 'c', x: 16, z: 11 } },
  ]);
  // bypass validation (a layout object built in code, a future verb parking someone there …)
  const L: PortLayout = { ...ok, npcs: [...ok.npcs, { id: 'doorman', x: 21, z: 5, facing: 'down', palette: 'teal' }] };
  const r = checkNpcs('t', L, { seeds: [1], seconds: 5, heatmap: false });
  assert.equal(r.steps.find((s) => s.name === 'simulate')?.status, 'fail');
  assert.ok(r.findings.some((f) => f.key === 'npc-door-blocked' && /inn/.test(f.text)), JSON.stringify(r.findings));
  assert.ok(r.findings.some((f) => f.key === 'npc-spawn-crowd'));
});
