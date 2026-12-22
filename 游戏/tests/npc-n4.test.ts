// Phase N4: spots, the verbs work / talk / sit / lightLanterns, reactions to the hero, lantern states.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatPort, parsePort } from '../src/port/format.ts';
import { checkLayout, spotPlace, type PortLayout, type RoutineStep } from '../src/port/layout.ts';
import { applyOps, createPort, type PortOp } from '../src/port/ops.ts';
import { renderTextMap } from '../src/port/textmap.ts';
import { syncPropRegistry } from '../tools/contentFiles.ts';
import { REACTIONS, SIM_TICK, NpcSim, type HeroInput, type NpcAgentView } from '../src/npc/sim.ts';

syncPropRegistry();

/**
 * 30 x 20 cobble town: an inn (door 21,5), stalls (ids stall-1, stall-2) on the plaza, lanterns along
 * row 17 (ids lamp-1..4), zones plaza (2..11 x 8..15) and street (row 16..18), a land edge west.
 */
function town(extra: PortOp[] = []): PortLayout {
  const L = createPort({ name: 't', width: 30, depth: 20, ground: 'cobble', level: 2 });
  return applyOps(L, [
    { op: 'setMeta', edges: { west: 'land' } },
    { op: 'addBuilding', building: { id: 'inn', kind: 'inn', x: 20, z: 2, w: 4, d: 3, floors: 1, roof: 'gable', wall: 'plaster', door: 'south' } },
    { op: 'addProp', prop: { type: 'stall', id: 'stall-1', x: 4, z: 9 } },
    { op: 'addProp', prop: { type: 'stall', id: 'stall-2', x: 8, z: 9 } },
    ...[4, 10, 16, 22].map((x, i): PortOp => ({ op: 'addProp', prop: { type: 'lantern', id: `lamp-${i + 1}`, x, z: 17 } })),
    { op: 'addProp', prop: { type: 'lantern', x: 26, z: 9 } },
    { op: 'addZone', zone: { id: 'plaza', label: 'plaza', rects: [{ x: 2, z: 8, w: 10, d: 8 }] } },
    { op: 'addZone', zone: { id: 'street', label: 'street', rects: [{ x: 1, z: 16, w: 28, d: 3 }] } },
    ...extra,
  ]);
}
const npc = (id: string, x: number, z: number, routine?: RoutineStep[], archetype = 'townsman'): PortOp => ({ op: 'addNpc', npc: { id, x, z, archetype, ...(routine ? { routine } : {}) } as never });
const spot = (s: object): PortOp => ({ op: 'addSpot', spot: s as never });

function run(sim: NpcSim, seconds: number, on?: (t: number, a: readonly NpcAgentView[]) => void, hero?: (t: number) => HeroInput | null): void {
  for (let i = 0, n = Math.round(seconds / SIM_TICK); i < n; i++) {
    sim.step(SIM_TICK, hero?.(sim.time) ?? null);
    on?.(sim.time, sim.agents);
  }
}

test('spots: placement by cell, beside a prop, before a building face; validation; cascade; text map', () => {
  const L = town([
    spot({ id: 'keeper', kind: 'sell', prop: { id: 'stall-1', side: 'north' } }),
    spot({ id: 'beside', kind: 'sell', prop: { id: 'stall-2' } }),
    spot({ id: 'porch', kind: 'sit', label: '门廊', building: { id: 'inn', side: 'east', t: 0 } }),
    spot({ id: 'corner', kind: 'talk', x: 14, z: 12 }),
  ]);
  const at = (id: string) => spotPlace(L.spots.find((s) => s.id === id)!, L);
  assert.deepEqual(at('keeper'), { x: 4, z: 8, facing: 'down' }); // north of the stall, facing it
  assert.deepEqual(at('beside'), { x: 9, z: 9, facing: 'left' }); // a sell spot's default: east / west of the stall (by its column), facing it
  assert.deepEqual(at('porch'), { x: 24, z: 2, facing: 'right' }); // east wall, north end, facing out
  assert.deepEqual(at('corner'), { x: 14, z: 12, facing: 'down' });
  assert.equal(formatPort(parsePort(formatPort(L))), formatPort(L));
  const map = renderTextMap(L, { layer: 'objects' });
  assert.match(map, /° spot/);
  assert.match(map, /porch "门廊" sit on 24,2 facing right \(before inn east wall t 0\)/);
  const bad = (s: object, re: RegExp) => assert.match(checkLayout({ ...JSON.parse(formatPort(L)), spots: [s] }).problems.join('\n'), re);
  bad({ id: 'd', kind: 'work', x: 21, z: 5 }, /is the doorway of inn/);
  bad({ id: 'w', kind: 'work', x: 21, z: 3 }, /is inside building inn/);
  bad({ id: 'h', kind: 'work', x: 2.5, z: 3 }, /must be an integer/);
  bad({ id: 'two', kind: 'work', x: 2, z: 3, building: { id: 'inn', side: 'south' } }, /exactly one of \{x, z\}, prop or building/);
  assert.match(checkLayout({ ...JSON.parse(formatPort(L)), spots: [{ id: 'a', kind: 'sit', x: 2, z: 3 }, { id: 'b', kind: 'sit', x: 2, z: 3 }] }).problems.join('\n'), /like spot a \(one spot per cell\)/);
  // verbs use spots of their kind
  assert.throws(() => applyOps(L, [npc('n', 13, 13, [{ when: '*', do: 'sit', at: 'spot:keeper' }])]), /spot keeper is a sell spot; sit uses sit spots/);
  assert.throws(() => applyOps(L, [npc('n', 13, 13, [{ when: '*', do: 'work', at: 'door:inn' }])]), /work happens at a spot/);
  assert.throws(() => applyOps(L, [npc('n', 13, 13, [{ when: '*', do: 'talk' }])]), /talk needs exactly one of at/);
  // cascade: the spots bound to a removed building / prop go with it
  const notes: string[] = [];
  const R = applyOps(L, [{ op: 'removeBuilding', id: 'inn' }, { op: 'removeProp', id: 'stall-1' }], notes);
  assert.deepEqual(R.spots.map((s) => s.id), ['beside', 'corner']);
  assert.ok(notes.some((n) => /also removed 1 spot\(s\) bound to it: porch/.test(n)), notes.join('\n'));
  // ...but not when a routine still names one (validation names it)
  assert.throws(() => applyOps(applyOps(L, [npc('n', 13, 13, [{ when: '*', do: 'sit', at: 'spot:porch' }])]), [{ op: 'removeBuilding', id: 'inn' }]), /refers to spot "porch"/);
});

test('work: a stall keeper holds the spot, faces its way, works in beats; a crowd shares free spots one each', () => {
  const L = town([
    spot({ id: 'keeper', kind: 'sell', prop: { id: 'stall-1', side: 'north' } }),
    spot({ id: 'beside', kind: 'sell', prop: { id: 'stall-2', side: 'north' } }),
    spot({ id: 'well', kind: 'fetch-water', x: 10, z: 13 }),
    npc('keeper', 13, 13, [{ when: '*', do: 'work', at: 'spot:keeper' }], 'vendor'),
    { op: 'addPopulation', population: { id: 'hawkers', archetype: 'vendor', zone: 'plaza', count: { day: 4 }, seed: 1, routineOverride: [{ when: '*', do: 'work', zone: 'plaza' }] } },
  ]);
  const sim = NpcSim.create(L, { seed: 1, period: 'day' });
  const phases = new Set<number>();
  run(sim, 40, (_t, as) => {
    const held = as.filter((a) => a.present && a.spot && a.action === 'work').map((a) => a.spot);
    assert.equal(new Set(held).size, held.length, `a spot double-booked: ${held}`);
    phases.add(Math.round((as[0].actionPhase ?? 0) * 4));
  });
  const k = sim.agents[0];
  assert.equal(k.action, 'work');
  assert.equal(k.spot, 'keeper');
  assert.equal(k.facing, 'down');
  assert.ok(Math.hypot(k.x - 4.5, k.z - 8.5) < 0.1, `${k.x},${k.z}`);
  assert.ok(phases.size >= 3, 'the work beat does not move');
  // the crowd: the two free spots taken (keeper's is reserved), the other two stroll
  const crowd = sim.agents.slice(1);
  assert.deepEqual(crowd.filter((a) => a.action === 'work').map((a) => a.spot).sort(), ['beside', 'well']);
  assert.deepEqual(sim.spotHolders(), { keeper: 'keeper', beside: crowd.find((a) => a.spot === 'beside')!.id, well: crowd.find((a) => a.spot === 'well')!.id });
});

test('sit: one agent per seat; sitters get up after a while and others take the seat', () => {
  const L = town([
    spot({ id: 's1', kind: 'sit', x: 3, z: 14 }),
    spot({ id: 's2', kind: 'sit', x: 5, z: 14 }),
    { op: 'addPopulation', population: { id: 'loafers', archetype: 'townsman', zone: 'plaza', count: { day: 5 }, seed: 2, routineOverride: [{ when: '*', do: 'sit', zone: 'plaza', pause: [5, 10] }] } },
  ]);
  const sim = NpcSim.create(L, { seed: 3, period: 'day' });
  const sitters = new Set<string>();
  run(sim, 120, (_t, as) => {
    const seats = as.filter((a) => a.present && a.action === 'sit').map((a) => a.spot);
    assert.equal(new Set(seats).size, seats.length, `double-booked seat: ${seats}`);
    for (const a of as) if (a.action === 'sit') sitters.add(a.id);
  });
  assert.ok(sitters.size >= 3, `only ${[...sitters]} ever sat`);
});

test('talk in a zone: open talkers pair up, face each other, hold, part; never in a doorway', () => {
  const L = town([{ op: 'addPopulation', population: { id: 'gossips', archetype: ['townsman', 'townswoman'], zone: 'plaza', count: { day: 6 }, seed: 4, routineOverride: [{ when: '*', do: 'talk', zone: 'plaza', pause: [6, 12] }] } }]);
  const sim = NpcSim.create(L, { seed: 5, period: 'day' });
  let pairs = 0;
  let faced = 0;
  const everTalked = new Set<string>();
  let parted = 0;
  const was = new Map<string, number>();
  run(sim, 120, (_t, as) => {
    for (const a of as) {
      const n = a.talkingTo?.length ?? 0;
      if (n) everTalked.add(a.id);
      if ((was.get(a.id) ?? 0) > 0 && n === 0) parted++;
      was.set(a.id, n);
      if (n && a.action === 'talk') {
        const bs = a.talkingTo!.map((id) => as.find((q) => q.id === id)!);
        pairs++;
        // facing the middle of the group
        const dx = bs.reduce((s, b) => s + b.x, 0) / bs.length - a.x;
        const dz = bs.reduce((s, b) => s + b.z, 0) / bs.length - a.z;
        const f = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'right' : 'left') : dz > 0 ? 'down' : 'up';
        if (a.facing === f) faced++;
        assert.ok(!(Math.floor(a.x) === 21 && Math.floor(a.z) === 5));
      }
    }
  });
  assert.ok(everTalked.size >= 4, `talkers: ${[...everTalked]}`);
  assert.ok(pairs > 0 && faced / pairs > 0.95, `${faced}/${pairs} face their partner`);
  assert.ok(parted > 0, 'conversations never end');
});

test('talk at a spot: two characters meet there and face each other; a crowd talker may join', () => {
  const L = town([
    spot({ id: 'corner', kind: 'talk', x: 12, z: 13 }),
    npc('a', 13, 6, [{ when: '*', do: 'talk', at: 'spot:corner' }]),
    npc('b', 16, 15, [{ when: '*', do: 'talk', at: 'spot:corner' }]),
  ]);
  const sim = NpcSim.create(L, { seed: 1, period: 'day' });
  run(sim, 30);
  const [a, b] = sim.agents;
  assert.deepEqual([a.talkingTo, b.talkingTo], [['b'], ['a']]);
  assert.deepEqual([a.facing, b.facing].sort(), ['left', 'right']);
  assert.ok(Math.abs(a.z - b.z) < 0.05 && Math.abs(Math.abs(a.x - b.x) - 1.1) < 0.1);
});

test('lantern states: the lamplighter lights his zone one lamp at a time at dusk, puts them out at dawn; other lanterns stay automatic', () => {
  const L = town([
    npc('lamplighter', 2, 18, [{ when: 'dusk', do: 'lightLanterns', zone: 'street' }, { when: 'dawn', do: 'lightLanterns', zone: 'street' }, { when: '*', do: 'absent' }], 'lamplighter'),
  ]);
  const sim = NpcSim.create(L, { seed: 1, period: 'day' });
  const lit = () => sim.lanterns().filter((l) => l.lit).length;
  assert.deepEqual(sim.lanterns().map((l) => l.id), ['lamp-1', 'lamp-2', 'lamp-3', 'lamp-4']);
  assert.equal(sim.lanternLit('lamp-1'), false);
  assert.equal(sim.lanternLit(L.props.findIndex((p) => p.type === 'lantern' && !p.id)), null); // outside his zone: automatic
  sim.setPeriod('dusk');
  const steps: number[] = [];
  run(sim, 90, () => void (steps[steps.length - 1] !== lit() && steps.push(lit())));
  assert.deepEqual(steps, [0, 1, 2, 3, 4], 'one lamp at a time');
  const ev = sim.drainEvents().filter((e) => e.type === 'lantern');
  assert.deepEqual(ev.map((e) => [e.agent, e.lit]), [['lamplighter', true], ['lamplighter', true], ['lamplighter', true], ['lamplighter', true]]);
  sim.setPeriod('night');
  assert.equal(lit(), 4);
  sim.setPeriod('dawn');
  run(sim, 90);
  assert.equal(lit(), 0, 'not all put out at dawn');
  sim.setPeriod('day');
  assert.equal(lit(), 0);
  // a dusk cut short: night lights the rest (the round "finished off-screen")
  sim.setPeriod('dusk');
  run(sim, 8);
  sim.setPeriod('night');
  assert.equal(lit(), 4);
  // snapshots carry the states
  const snap = JSON.parse(JSON.stringify(sim.snapshot()));
  sim.setPeriod('day');
  sim.restore(snap);
  assert.equal(lit(), 4);
});

test('reactions: standing people turn to look at a passing hero and turn back; deterministic; off without a hero or when switched off', () => {
  const L = town([npc('idler', 14, 12), npc('idler2', 14, 14)]);
  const hero = (t: number): HeroInput => ({ x: 8 + 2 * t, z: 13 }); // walks east past them
  const trace = (opts: { reactions?: boolean } = {}, withHero = true) => {
    const sim = NpcSim.create(L, { seed: 1, period: 'day', ...opts });
    const rows: string[] = [];
    run(sim, 8, (_t, as) => rows.push(as.map((a) => `${a.facing}|${a.lookAt}|${a.reaction}|${a.x.toFixed(4)}`).join(' ')), withHero ? hero : undefined);
    return rows;
  };
  const a = trace();
  assert.deepEqual(trace(), a, 'not deterministic');
  const facings = new Set(a.map((r) => r.split(' ')[0].split('|')[0]));
  assert.ok(facings.size >= 2, `the idler never turned: ${[...facings]}`);
  assert.ok(a.some((r) => r.includes('|look|')));
  assert.ok(a[a.length - 1].startsWith('down|null|null'), `did not turn back: ${a[a.length - 1]}`);
  assert.ok(!trace({ reactions: false }).some((r) => r.includes('look')));
  assert.ok(!trace({}, false).some((r) => r.includes('look')));
});

test('reactions: pigeons scatter from the hero; a dog may follow him a few steps; a walker goes round him', () => {
  const L = town([
    { op: 'addPopulation', population: { id: 'birds', archetype: 'pigeon', zone: 'plaza', count: { day: 6 }, seed: 1 } },
    { op: 'addPopulation', population: { id: 'dogs', archetype: 'dog', zone: 'street', count: { day: 4 }, seed: 1 } },
  ]);
  const sim = NpcSim.create(L, { seed: 2, period: 'day' });
  // the hero walks across the plaza, then along the street
  const hero = (t: number): HeroInput => (t < 6 ? { x: 2 + 1.6 * t, z: 11.5 } : { x: 2 + 2 * (t - 6), z: 17.5 });
  let scattered = 0;
  let followed = 0;
  let tooClose = 0;
  run(
    sim,
    20,
    (t, as) => {
      const h = hero(t);
      for (const a of as) {
        if (a.reaction === 'scatter') scattered++;
        if (a.reaction === 'follow') followed++;
        if (a.archetype === 'pigeon' && a.present && Math.hypot(a.x - h.x, a.z - h.z) < 0.55) tooClose++;
      }
    },
    hero,
  );
  assert.ok(scattered > 0, 'no pigeon scattered');
  assert.ok(followed > 0, 'no dog followed');
  assert.equal(tooClose, 0);
  // a walker meets the hero standing on its line: it goes round without stalling
  const W = town([npc('walker', 3, 17, [{ when: '*', do: 'goto', target: 'edge:west' }])]);
  const w = NpcSim.create(applyOps(W, [{ op: 'updateNpc', id: 'walker', patch: { x: 26, routine: [{ when: '*', do: 'idle', at: 'zone:plaza' }] } }]), { seed: 1, period: 'day' });
  let worst = 0;
  run(w, 25, () => void (worst = Math.max(worst, ...w.diagnostics().map((d) => d.stalled))), () => ({ x: 18.5, z: 13.5 }));
  assert.ok(worst < 1.0, `stalled ${worst.toFixed(2)} s at the hero`);
  assert.ok(w.agents[0].x < 12, 'did not get past');
});

test('identical simulation: N4 changes nothing for a crowd that uses none of it', () => {
  // the config switches only matter with a hero; spots or lanterns not used by any routine change nothing
  const base = town([{ op: 'addPopulation', population: { id: 'folk', archetype: 'townsman', zone: 'plaza', count: { day: 6 }, seed: 1 } }]);
  const withSpots = applyOps(base, [spot({ id: 'far', kind: 'work', x: 28, z: 18 })]);
  const tr = (L: PortLayout) => {
    const sim = NpcSim.create(L, { seed: 1, period: 'day' });
    run(sim, 30);
    return JSON.stringify(sim.agents.map((a) => [a.x, a.z, a.facing]));
  };
  assert.equal(tr(withSpots), tr(base));
  assert.equal(REACTIONS.look.radius > 0, true);
});

test('npc:check: N4 failure modes and the per-period activity mix', async () => {
  const { checkNpcs, summarize } = await import('../tools/npc-check/check.ts');
  // a good one: keepers working, gossips talking, a lamplighter's round
  const good = town([
    spot({ id: 'keeper', kind: 'sell', prop: { id: 'stall-1', side: 'north' } }),
    npc('keeper', 13, 13, [{ when: '*', do: 'work', at: 'spot:keeper' }], 'vendor'),
    { op: 'addPopulation', population: { id: 'gossips', archetype: 'townswoman', zone: 'plaza', count: { day: 4 }, seed: 1, routineOverride: [{ when: '*', do: 'talk', zone: 'plaza', pause: [6, 12] }] } },
    npc('lamplighter', 2, 18, [{ when: 'dusk', do: 'lightLanterns', zone: 'street' }, { when: '*', do: 'absent' }], 'lamplighter'),
  ]);
  const r = checkNpcs('t', good, { seeds: [1], seconds: 80, heatmap: false });
  assert.equal(r.pass, true, r.findings.map((f) => f.text).join('\n'));
  assert.ok(r.periods.day.mix.work > 0.9 && r.periods.day.mix.talk > 3, JSON.stringify(r.periods.day));
  assert.ok(r.periods.day.talking > 0.5, String(r.periods.day.talking));
  assert.equal(r.periods.dusk.lamps, 4);
  assert.equal(r.periods.dusk.lampsLit, 4);
  assert.match(summarize(r, 12, 'en'), /day\s+work 1 · talk [\d.]+ \(in conversation [\d.]+\).*— busy 100%/);
  // the failure modes
  const bad = town([
    spot({ id: 'seat', kind: 'sit', x: 3, z: 14 }),
    { op: 'addProp', prop: { type: 'wall', x: 12, z: 0 } },
    { op: 'addProp', prop: { type: 'wall', x: 14, z: 0 } },
    spot({ id: 'tight', kind: 'talk', x: 13, z: 0 }), // walls west and east: room for one talker only
    npc('a', 13, 13, [{ when: '*', do: 'sit', at: 'spot:seat' }]),
    npc('b', 13, 14, [{ when: '*', do: 'sit', at: 'spot:seat' }]),
    npc('lonely', 16, 14, [{ when: '*', do: 'talk', at: 'spot:tight' }]),
    npc('lamp', 2, 18, [{ when: '*', do: 'lightLanterns', zone: 'plaza' }], 'lamplighter'),
  ]);
  const b = checkNpcs('t', bad, { seeds: [1], seconds: 70, heatmap: false });
  const keys = new Set(b.findings.map((f) => f.key));
  for (const k of ['npc-spot-double-booked', 'npc-spot-unreachable', 'npc-talk-never', 'npc-lantern-unreachable']) assert.ok(keys.has(k as never), `${k} missing: ${b.findings.map((f) => f.text).join('\n')}`);
  assert.equal(b.pass, false);
});

test('performance: 150 agents working, talking and sitting still tick under 2 ms', () => {
  let L = createPort({ name: 'p', width: 64, depth: 64, ground: 'flagstone', level: 2 });
  const ops: PortOp[] = [];
  for (let k = 0; k < 4; k++) {
    const x0 = (k % 2) * 32 + 2;
    const z0 = Math.floor(k / 2) * 32 + 2;
    ops.push({ op: 'addZone', zone: { id: `z${k}`, label: `z${k}`, rects: [{ x: x0, z: z0, w: 28, d: 28 }] } });
    for (let j = 0; j < 8; j++) ops.push(spot({ id: `s${k}-${j}`, kind: j % 2 ? 'sit' : 'work', x: x0 + 2 + j * 3, z: z0 + 2 }));
    const verbs: RoutineStep[] = [{ when: '*', do: k === 0 ? 'work' : k === 1 ? 'sit' : 'talk', zone: `z${k}` }];
    ops.push({ op: 'addPopulation', population: { id: `p${k}`, archetype: ['townsman', 'townswoman'], zone: `z${k}`, count: { day: k < 2 ? 38 : 37 }, seed: k, routineOverride: verbs } });
  }
  L = applyOps(L, ops);
  const sim = NpcSim.create(L, { seed: 1, period: 'day' });
  run(sim, 2);
  const t0 = performance.now();
  run(sim, 20, undefined, (t) => ({ x: 10 + t, z: 40 }));
  const ms = (performance.now() - t0) / (20 / SIM_TICK);
  assert.ok(ms < 2, `${ms.toFixed(3)} ms per tick`);
});
