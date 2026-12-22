import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PortLayout, RoutineStep } from '../src/port/layout.ts';
import { applyOps, createPort, type PortOp } from '../src/port/ops.ts';
import { ARRIVAL_SPREAD, NpcSim, SIM_TICK, type HeroInput, type NpcAgentView } from '../src/npc/sim.ts';

/** 30 x 20 cobble town: an inn (door 21,5) in the north-east, a plaza zone in the west, a land edge to the west. */
function town(extra: PortOp[] = []): PortLayout {
  const L = createPort({ name: 't', width: 30, depth: 20, ground: 'cobble', level: 2 });
  return applyOps(L, [
    { op: 'setMeta', edges: { west: 'land' } },
    { op: 'addBuilding', building: { id: 'inn', kind: 'inn', x: 20, z: 2, w: 4, d: 3, floors: 1, roof: 'gable', wall: 'plaster', door: 'south' } },
    { op: 'addZone', zone: { id: 'plaza', label: 'plaza', rects: [{ x: 2, z: 8, w: 10, d: 8 }] } },
    { op: 'addZone', zone: { id: 'east', label: 'east', rects: [{ x: 24, z: 10, w: 5, d: 8 }] } },
    ...extra,
  ]);
}

const npc = (id: string, x: number, z: number, routine?: RoutineStep[], archetype: 'sailor' | 'friar' | 'stevedore' | 'watchman' = 'sailor'): PortOp => ({ op: 'addNpc', npc: { id, x, z, archetype, ...(routine ? { routine } : {}) } });

/** Run and sample every `every` seconds: one row per sample, one [x, z, present, fade, carrying] per agent. */
function run(sim: NpcSim, seconds: number, opts: { hero?: (t: number) => HeroInput | null; dt?: number; on?: (t: number, a: readonly NpcAgentView[]) => void } = {}): void {
  const dt = opts.dt ?? SIM_TICK;
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) {
    sim.step(dt, opts.hero?.(sim.time) ?? null);
    opts.on?.(sim.time, sim.agents);
  }
}

function trace(L: PortLayout, seed: number, seconds = 30): string[] {
  const sim = NpcSim.create(L, { seed, period: 'day' });
  const rows: string[] = [];
  let k = 0;
  run(sim, seconds, { on: (_t, as) => void (k++ % 10 === 0 && rows.push(as.map((a) => `${a.x.toFixed(4)},${a.z.toFixed(4)},${a.present ? 1 : 0}`).join(' '))) });
  return rows;
}

const crowd = (): PortLayout =>
  town([
    { op: 'addPopulation', population: { id: 'folk', archetype: ['townsman', 'townswoman', 'child'], zone: 'plaza', count: { day: 8, night: 2 }, seed: 3 } },
    npc('porter', 5, 17, [{ when: '*', do: 'carry', from: 'door:inn', to: 'zone:plaza', item: 'sack' }], 'stevedore'),
  ]);

test('same seed gives identical trajectories; another seed differs', () => {
  const L = crowd();
  const a = trace(L, 7);
  const b = trace(L, 7);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, trace(L, 8));
});

test('snapshot / restore repeats a moment exactly (also through JSON)', () => {
  const L = crowd();
  const sim = NpcSim.create(L, { seed: 2, period: 'day' });
  run(sim, 10);
  const snap = JSON.parse(JSON.stringify(sim.snapshot()));
  const rec = () => {
    const out: string[] = [];
    run(sim, 10, { on: (_t, as) => void out.push(as.map((a) => `${a.x},${a.z},${a.facing},${a.carrying}`).join('|')) });
    return out;
  };
  const first = rec();
  sim.restore(snap);
  assert.deepEqual(rec(), first);
  assert.throws(() => NpcSim.create(town(), { seed: 2 }).restore(snap), /different layout/);
});

test('frame rate does not change the simulation (fixed ticks)', () => {
  const L = crowd();
  const a = NpcSim.create(L, { seed: 4, period: 'day' });
  const b = NpcSim.create(L, { seed: 4, period: 'day' });
  run(a, 10, { dt: 0.1 });
  run(b, 10, { dt: 0.05 });
  assert.deepEqual(a.snapshot().agents, b.snapshot().agents);
  // a 1/60 s frame lands between ticks: views are interpolated, the state stays on ticks
  const c = NpcSim.create(L, { seed: 4, period: 'day' });
  for (let i = 0; i < 600; i++) c.step(1 / 60);
  assert.ok(Math.abs(c.time - 10) <= SIM_TICK + 1e-9);
});

test('idle at a door target: stands in the forecourt (never on the door cell), facing as asked', () => {
  const L = town([npc('greeter', 5, 10, [{ when: '*', do: 'idle', at: 'door:inn', facing: 'left' }])]);
  const sim = NpcSim.create(L, { seed: 1, period: 'day' });
  run(sim, 30);
  const g = sim.agents[0];
  assert.equal(g.present, true);
  assert.equal(g.moving, false);
  assert.equal(g.facing, 'left');
  assert.ok(!(Math.floor(g.x) === 21 && Math.floor(g.z) === 5), `on the door cell: ${g.x},${g.z}`);
  assert.ok(Math.hypot(g.x - 21.5, g.z - 5.5) < 2.9, `far from the door: ${g.x},${g.z}`);
});

test('a fixed NPC without a routine stands at its cell all day (the format 1/2 behaviour)', () => {
  const L = town([npc('statue', 8, 12)]);
  const sim = NpcSim.create(L, { seed: 1 });
  run(sim, 20);
  for (const p of ['dawn', 'night'] as const) sim.setPeriod(p);
  run(sim, 5);
  const s = sim.agents[0];
  assert.equal(s.present, true);
  assert.ok(Math.hypot(s.x - 8.5, s.z - 12.5) < 0.2);
});

test('wander: a crowd walks around inside its zone', () => {
  const L = town([{ op: 'addPopulation', population: { id: 'folk', archetype: 'townsman', zone: 'plaza', count: { day: 6 }, seed: 1 } }]);
  const sim = NpcSim.create(L, { seed: 5, period: 'day' });
  const start = sim.agents.map((a) => [a.x, a.z]);
  let outside = 0;
  run(sim, 60, { on: (_t, as) => as.forEach((a) => void (a.present && !a.moving && (a.x < 2 || a.x > 12 || a.z < 8 || a.z > 16) && outside++)) });
  assert.equal(sim.agents.filter((a) => a.present).length, 6);
  assert.equal(outside, 0, 'a wanderer stood outside its zone');
  const moved = sim.agents.filter((a, i) => Math.hypot(a.x - start[i][0], a.z - start[i][1]) > 1).length;
  assert.ok(moved >= 4, `only ${moved} wanderers moved`);
  assert.ok(sim.diagnostics().reduce((s, d) => s + d.walked, 0) > 30);
});

test('goto … then enter: walks to the door, fades out, and comes back out of the same door next period', () => {
  const L = town([npc('guest', 4, 12, [{ when: 'day', do: 'goto', target: 'door:inn', then: 'enter' }, { when: '*', do: 'idle' }])]);
  const sim = NpcSim.create(L, { seed: 1, period: 'day' });
  let minFade = 1;
  run(sim, 40, { on: (_t, [g]) => void (g.present && (minFade = Math.min(minFade, g.fade))) });
  assert.equal(sim.agents[0].present, false, 'still outside after 40 s');
  assert.ok(minFade < 0.15, 'it vanished without fading');
  sim.setPeriod('dusk');
  let first: NpcAgentView | null = null;
  run(sim, ARRIVAL_SPREAD + 2, { on: (_t, [g]) => void (g.present && !first && (first = { ...g })) });
  assert.ok(first, 'did not come back');
  const f = first as NpcAgentView;
  assert.ok(Math.hypot(f.x - 21.5, f.z - 5.5) < 0.2 && f.fade < 0.2, `appeared at ${f.x},${f.z} fade ${f.fade}`);
  run(sim, 40);
  assert.ok(Math.hypot(sim.agents[0].x - 4.5, sim.agents[0].z - 12.5) < 0.3, 'did not walk home');
});

test('patrol along a path visits every point', () => {
  const pts: [number, number][] = [[3, 3], [12, 3], [12, 16]];
  const L = town([npc('watch', 3, 3, [{ when: '*', do: 'patrol', path: pts, pause: [0, 0.5] }], 'watchman')]);
  const sim = NpcSim.create(L, { seed: 1, period: 'night' });
  const best = pts.map(() => Infinity);
  run(sim, 60, { on: (_t, [w]) => pts.forEach(([x, z], i) => (best[i] = Math.min(best[i], Math.hypot(w.x - x - 0.5, w.z - z - 0.5)))) });
  for (const d of best) assert.ok(d < 0.4, `missed a patrol point: ${best.map((b) => b.toFixed(2))}`);
});

test('patrol a zone walks around it', () => {
  const L = town([npc('watch', 3, 9, [{ when: '*', do: 'patrol', zone: 'plaza' }], 'watchman')]);
  const sim = NpcSim.create(L, { seed: 1, period: 'night' });
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  run(sim, 90, { on: (_t, [w]) => void ((x0 = Math.min(x0, w.x)), (x1 = Math.max(x1, w.x)), (z0 = Math.min(z0, w.z)), (z1 = Math.max(z1, w.z))) });
  assert.ok(x1 - x0 > 6 && z1 - z0 > 5, `covered only ${x0}..${x1} x ${z0}..${z1}`);
});

test('carry: lifts at one end, carries the item to the other, puts it down, repeats', () => {
  const L = town([npc('porter', 5, 17, [{ when: '*', do: 'carry', from: 'door:inn', to: 'zone:plaza', item: 'sack' }], 'stevedore')]);
  const sim = NpcSim.create(L, { seed: 1, period: 'day' });
  const seen = new Set<string>();
  let loadedNearInn = false;
  let trips = 0;
  let prev: string | null = null;
  run(sim, 90, {
    on: (_t, [p]) => {
      seen.add(`${p.action}:${p.carrying}`);
      if (p.carrying === 'sack' && Math.hypot(p.x - 21.5, p.z - 5.5) < 3) loadedNearInn = true;
      if (prev === 'sack' && p.carrying === null) trips++;
      prev = p.carrying;
    },
  });
  for (const s of ['lift:null', 'walk:sack', 'putdown:sack', 'walk:null']) assert.ok(seen.has(s), `never ${s}: ${[...seen].join(', ')}`);
  assert.ok(loadedNearInn);
  assert.ok(trips >= 2, `${trips} trips in 90 s`);
});

test('absent: at the period change the agent walks to an exit and fades there (no pop)', () => {
  const L = town([npc('local', 6, 12, [{ when: 'day', do: 'wander', zone: 'plaza' }, { when: 'night', do: 'absent' }])]);
  const sim = NpcSim.create(L, { seed: 1, period: 'day' });
  run(sim, 5);
  sim.setPeriod('night');
  const p0 = { x: sim.agents[0].x, z: sim.agents[0].z };
  let lastFade = 1;
  let lastPos = p0;
  run(sim, 40, { on: (_t, [a]) => void (a.present && ((lastFade = a.fade), (lastPos = { x: a.x, z: a.z }))) });
  assert.equal(sim.agents[0].present, false);
  assert.ok(lastFade < 0.15, 'disappeared at full opacity');
  // exits: the inn door (21,5) or the west land edge (x < 1)
  assert.ok(lastPos.x < 1 || Math.hypot(lastPos.x - 21.5, lastPos.z - 5.5) < 0.3, `left at ${lastPos.x},${lastPos.z}`);
  assert.ok(Math.hypot(lastPos.x - p0.x, lastPos.z - p0.z) > 1, 'did not walk');
});

test('period changes never pop agents in or out at full opacity', () => {
  const L = town([
    { op: 'addPopulation', population: { id: 'folk', archetype: ['townsman', 'townswoman'], zone: 'plaza', count: { dawn: 3, day: 9, dusk: 5, night: 1 }, seed: 2 } },
    npc('guest', 4, 12, [{ when: 'dusk', do: 'goto', target: 'door:inn', then: 'enter' }, { when: 'night', do: 'absent' }, { when: '*', do: 'wander', zone: 'plaza' }]),
  ]);
  const sim = NpcSim.create(L, { seed: 9, period: 'dawn' });
  const was = sim.agents.map((a) => ({ present: a.present, fade: a.fade }));
  let ins = 0;
  let outs = 0;
  const check = (_t: number, as: readonly NpcAgentView[]) =>
    as.forEach((a, i) => {
      if (a.present && !was[i].present) {
        ins++;
        assert.ok(a.fade <= 0.15, `${a.id} popped in at fade ${a.fade}`);
      }
      if (!a.present && was[i].present) {
        outs++;
        assert.ok(was[i].fade <= 0.15, `${a.id} popped out at fade ${was[i].fade}`);
      }
      was[i] = { present: a.present, fade: a.fade };
    });
  for (const p of ['day', 'dusk', 'night', 'day'] as const) {
    sim.setPeriod(p);
    run(sim, 45, { on: check });
  }
  assert.ok(ins >= 6 && outs >= 6, `${ins} arrivals, ${outs} departures`);
  assert.equal(sim.agents.filter((a) => a.present).length, 10); // day: 9 folk + the guest
});

test('stairs: a route up a terrace uses the ramp in line with its rise', () => {
  let L = createPort({ name: 's', width: 24, depth: 10, ground: 'cobble', level: 2 });
  L = applyOps(L, [
    { op: 'paint', rect: { x: 12, z: 0, w: 12, d: 10 }, level: 6 },
    { op: 'addStairs', stairs: { x: 11, z: 5, rise: '+x', height: 1 } },
    { op: 'setSpawn', x: 3.5, z: 5.5 },
    { op: 'addZone', zone: { id: 'top', label: 'top', rects: [{ x: 16, z: 2, w: 6, d: 6 }] } },
    npc('climber', 2, 2, [{ when: '*', do: 'goto', target: 'zone:top' }]),
  ]);
  const sim = NpcSim.create(L, { seed: 1, period: 'day' });
  // the stairs cell connects only along its rise
  const W = L.width;
  const e = sim.nav.edges[5 * W + 11];
  assert.ok(e & 1 && e & 2, 'stairs not connected along x');
  assert.equal(e & 0b1100, 0, 'stairs connected sideways');
  let onRamp = 0;
  run(sim, 40, {
    on: (_t, [c]) => {
      if (Math.floor(c.x) === 11 && Math.floor(c.z) === 5) {
        onRamp++;
        assert.ok(Math.abs(c.z - 5.5) < 0.2, `crossed the ramp sideways at z ${c.z}`);
      }
    },
  });
  const c = sim.agents[0];
  assert.ok(onRamp > 0, 'never used the stairs');
  assert.ok(c.x >= 16 && c.x <= 22 && !c.moving, `did not arrive: ${c.x},${c.z}`);
  assert.ok(Math.abs(c.y - 1.5) < 1e-6, `height ${c.y}`);
});

test('gates: a route through a town wall goes through the walk-through gate', () => {
  const wall: PortOp[] = [];
  for (let z = 0; z < 20; z++) wall.push({ op: 'addProp', prop: { type: z === 10 ? 'gate' : 'wall', x: 14, z } });
  const L = town([...wall, npc('traveller', 3, 3, [{ when: '*', do: 'goto', target: 'zone:east' }])]);
  const sim = NpcSim.create(L, { seed: 1, period: 'day' });
  let crossedAt: number | null = null;
  run(sim, 40, { on: (_t, [a]) => void (crossedAt === null && a.x > 14 && a.x < 15 && (crossedAt = a.z)) });
  assert.ok(crossedAt !== null && Math.floor(crossedAt) === 10, `crossed the wall at z ${crossedAt}`);
  assert.ok(sim.agents[0].x > 24);
});

test('hero give-way: a standing NPC steps aside and returns; a walker goes round the hero', () => {
  const L = town([npc('idler', 8, 12, undefined), npc('walker', 3, 12, [{ when: '*', do: 'goto', target: 'zone:east' }])]);
  const sim = NpcSim.create(L, { seed: 1, period: 'day' });
  // the hero walks straight through the idler's spot at 2.5 u/s
  let maxDisp = 0;
  let minWalker = Infinity;
  const hero = (t: number): HeroInput => ({ x: 8.5, z: Math.max(9, 15 - 2.5 * t) });
  run(sim, 4, {
    hero,
    on: (t, [idler]) => void (maxDisp = Math.max(maxDisp, Math.hypot(idler.x - 8.5, idler.z - 12.5)), t),
  });
  assert.ok(maxDisp > 0.3, `the idler did not step aside (${maxDisp.toFixed(2)})`);
  run(sim, 15, { hero: () => ({ x: 2, z: 2 }) });
  assert.ok(Math.hypot(sim.agents[0].x - 8.5, sim.agents[0].z - 12.5) < 0.2, 'the idler did not go back to its post');
  // a hero standing in the walker's way
  const sim2 = NpcSim.create(town([npc('walker', 3, 12, [{ when: '*', do: 'goto', target: 'zone:east' }])]), { seed: 1, period: 'day' });
  const h2: HeroInput = { x: 14.5, z: 12.5 };
  run(sim2, 30, { hero: () => h2, on: (_t, [w]) => void (minWalker = Math.min(minWalker, Math.hypot(w.x - h2.x, w.z - h2.z))) });
  assert.ok(minWalker >= 0.55, `walked into the hero (${minWalker.toFixed(2)})`);
  assert.ok(sim2.agents[0].x > 24, 'did not get past the hero');
});

test('stuck recovery: a walker gets past someone standing in a one-cell corridor', () => {
  let L = createPort({ name: 'c', width: 20, depth: 7, ground: 'cobble', level: 2 });
  L = applyOps(L, [
    { op: 'addBuilding', building: { id: 'n', x: 3, z: 0, w: 14, d: 3, floors: 1, roof: 'flat', wall: 'plaster', door: 'north' } },
    { op: 'addBuilding', building: { id: 's', x: 3, z: 4, w: 14, d: 3, floors: 1, roof: 'flat', wall: 'plaster', door: 'south' } },
    { op: 'setSpawn', x: 1.5, z: 0.5 },
    { op: 'addZone', zone: { id: 'far', label: 'far', rects: [{ x: 18, z: 0, w: 2, d: 7 }] } },
    npc('blocker', 10, 3),
    npc('walker', 1, 3, [{ when: '*', do: 'goto', target: 'zone:far' }]),
  ]);
  const sim = NpcSim.create(L, { seed: 1, period: 'day' });
  let worst = 0;
  run(sim, 30, { on: () => void (worst = Math.max(worst, ...sim.diagnostics().map((d) => d.stalled))) });
  assert.ok(sim.agents[1].x >= 18, `the walker is stuck at ${sim.agents[1].x},${sim.agents[1].z}`);
  assert.ok(worst < 5, `stalled ${worst.toFixed(1)} s`);
  assert.equal(sim.drainEvents().filter((e) => e.type === 'teleport').length, 0);
});

test('performance: 150 agents tick well under a millisecond each', () => {
  let L = createPort({ name: 'p', width: 64, depth: 64, ground: 'flagstone', level: 2 });
  const ops: PortOp[] = [];
  for (let k = 0; k < 4; k++) {
    ops.push({ op: 'addZone', zone: { id: `z${k}`, label: `z${k}`, rects: [{ x: (k % 2) * 32 + 2, z: Math.floor(k / 2) * 32 + 2, w: 28, d: 28 }] } });
    ops.push({ op: 'addPopulation', population: { id: `p${k}`, archetype: ['townsman', 'townswoman'], zone: `z${k}`, count: { day: k < 2 ? 38 : 37 }, seed: k } });
  }
  L = applyOps(L, ops);
  const sim = NpcSim.create(L, { seed: 1, period: 'day' });
  assert.equal(sim.agents.filter((a) => a.present).length, 150);
  run(sim, 2); // warm-up
  const t0 = performance.now();
  run(sim, 20);
  const msPerTick = (performance.now() - t0) / (20 / SIM_TICK);
  assert.ok(msPerTick < 2, `${msPerTick.toFixed(3)} ms per tick for 150 agents`);
  // LOD: with the hero in a corner most agents are 'far'
  const far = NpcSim.create(L, { seed: 1, period: 'day' });
  run(far, 1, { hero: () => ({ x: 1, z: 1 }) });
  assert.ok(far.agents.filter((a) => a.lod === 'far').length > 100);
});
