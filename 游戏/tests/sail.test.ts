import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cellCenter, type LonLat } from '../src/world/index.ts';
import { loadWorld } from '../tools/world/load.ts';
import {
  addMinutes, boatSpeed, calendarDate, cellOf, clockFrom, daylightAt, gateMove, passableAt, planRoute, shipWind,
  worldDate, Voyage, type VoyageEvent, type VoyageSave,
} from '../src/sail/index.ts';
import { checkVoyages, DEFAULT_SUITE } from '../tools/voyage-check/check.ts';

const { world } = loadWorld();

/** Put a voyage's ship somewhere at sea (through a snapshot, so restore validates the position). */
function placed(v: Voyage, at: LonLat, heading: number, sail: 'furled' | 'half' | 'full' = 'full'): Voyage {
  const s = v.snapshot();
  s.where = { atSea: { lon: at[0], lat: at[1], heading, sail, mode: 'sea', river: null, route: null } };
  s.prev = null;
  return Voyage.restore(world, s);
}

function atSea(date = { year: 1550, month: 3, day: 15, hour: 6 }, seed = 1): Voyage {
  const v = Voyage.create(world, { seed, port: 'ceuta', known: 'all', date });
  v.leavePort();
  v.drainEvents();
  return v;
}

const drive = (v: Voyage, ticks: number, input: Parameters<Voyage['tick']>[0] = {}): VoyageEvent[] => {
  const all: VoyageEvent[] = [];
  for (let i = 0; i < ticks; i++) all.push(...v.tick(input));
  return all;
};

test('speed table: hand-computed cases', () => {
  const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
  // caravel, top 6 kn: heading north, wind from the east = beam reach 0.9, force 4 → 1.0
  close(boatSpeed('caravel', 0, 90, 4, 'full', 1).kn, 6 * 0.9 * 1.0);
  assert.equal(boatSpeed('caravel', 0, 90, 4, 'full', 1).pointOfSail, 'beam-reach');
  close(boatSpeed('caravel', 0, 30, 5, 'full', 1).kn, 0); // in irons
  close(boatSpeed('caravel', 0, 315, 3, 'full', 1).kn, 6 * 0.45 * 0.8); // 45° close-hauled, force 3
  close(boatSpeed('caravel', 0, 120, 2, 'half', 1).kn, 6 * 1.0 * 0.6 * 0.6); // broad reach, force 2, half sail
  close(boatSpeed('caravel', 90, 270, 5, 'full', 1).kn, 6 * 0.8); // dead run
  close(boatSpeed('caravel', 0, 70, 8, 'full', 0.5).kn, 6 * 0.65 * 0.7 * 0.5); // close reach, force 8, crew 0.5
  close(boatSpeed('carrack', 0, 50, 4, 'full', 1).kn, 0); // a square rig cannot sail close-hauled
  close(boatSpeed('carrack', 0, 290, 4, 'full', 1).kn, 5 * 0.35); // 70° close reach
  close(boatSpeed('caravel', 0, 0, 4, 'furled', 1).kn, 0);
  close(boatSpeed('caravel', 10, 190, 0, 'full', 1).kn, 6 * 0.8 * 0.1);
});

test('wind: floor of force 3 at sea, seeded swing of at most ±20° and ±1 force', () => {
  const at: LonLat = [-9.6, 38.5];
  for (let day = 1; day <= 28; day++) {
    const clock = clockFrom({ year: 1550, month: 1, day, hour: 12 });
    const w = shipWind(world, 7, at, clock);
    assert.ok(w.force >= 2 && w.force <= 4, `force ${w.force}`);
    assert.ok(Math.abs(w.swing.directionDeg) <= 20);
    assert.deepEqual(shipWind(world, 7, at, clock), w);
  }
  const clock = clockFrom({ year: 1550, month: 1, day: 3 });
  assert.notDeepEqual(shipWind(world, 1, at, clock).swing, shipWind(world, 2, at, clock).swing);
});

test('determinism: same seed and inputs give identical state; frame size does not matter', () => {
  const run = (frames: number[], seed = 1) => {
    const v = atSea(undefined, seed);
    v.setCourse({ port: 'lisbon' });
    for (const dt of frames) v.step(dt, {});
    return JSON.stringify(v.snapshot());
  };
  const seconds = 24; // two game days = 384 ticks of 0.125 s
  const sixty = Array.from({ length: seconds * 60 }, () => 1 / 60);
  const thirty = Array.from({ length: seconds * 30 }, () => 1 / 30);
  const irregular: number[] = [];
  let left = seconds;
  for (let i = 0; left > 1e-9; i++) {
    const dt = Math.min(left, [0.013, 0.051, 0.0072, 0.2, 0.031][i % 5]);
    irregular.push(dt);
    left -= dt;
  }
  const a = run(sixty);
  assert.equal(run(sixty), a);
  assert.equal(run(thirty), a);
  assert.equal(run(irregular), a);
  assert.equal(run([seconds]), a);
  assert.notEqual(run(thirty, 2), a);
});

test('snapshot round trip: restore continues exactly', () => {
  const v = atSea();
  v.setCourse({ port: 'lisbon' });
  drive(v, 150);
  v.step(0.05);
  const save: VoyageSave = v.snapshot();
  assert.equal(save.format, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(save)), save);
  const w = Voyage.restore(world, save);
  assert.equal(JSON.stringify(w.snapshot()), JSON.stringify(save));
  drive(v, 200);
  drive(w, 200);
  assert.equal(JSON.stringify(w.snapshot()), JSON.stringify(v.snapshot()));
  const onLand = v.snapshot();
  onLand.where = { atSea: { lon: -5.0, lat: 37.5, heading: 0, sail: 'full', mode: 'sea', river: null, route: null } };
  assert.throws(() => Voyage.restore(world, onLand), /on land/);
});

test('strait of Gibraltar: fixed headings through the one-cell column slide and never enter land', () => {
  const date = worldDate(clockFrom({ year: 1550, month: 3, day: 15 }));
  // Westward, leaning into the African shore; then eastward, leaning into the Spanish shore.
  for (const [start, east, north, goal] of [
    [cellCenter(world.grid, [1397, 432]), -1.4, -0.35, (lon: number) => lon < -5.75],
    [cellCenter(world.grid, [1392, 432]), 1.4, 0.35, (lon: number) => lon > -5.3],
  ] as const) {
    let at: LonLat = start;
    let slides = 0;
    let reached = false;
    for (let i = 0; i < 200 && !reached; i++) {
      const m = gateMove(world, at, east, north, date);
      assert.ok(passableAt(world, m.to, date), `inside land at ${m.to}`);
      if (m.result === 'slide') slides++;
      at = m.to;
      reached = goal(at[0]);
    }
    assert.ok(reached, `did not get through the strait (stopped at ${at})`);
    assert.ok(slides > 0, 'expected to slide along the coast');
  }
});

test('never inside land: random helm along the coast for ten days', () => {
  const v = placed(atSea(), cellCenter(world.grid, [1392, 431]), 270);
  let state = 12345;
  const rand = () => ((state = (Math.imul(state, 1103515245) + 12345) >>> 0) / 4294967296);
  let moved = 0;
  let last = v.view();
  for (let i = 0; i < 960; i++) {
    const helm = rand() < 0.3 ? rand() * 2 - 1 : 0;
    v.tick({ helm, sail: rand() < 0.05 ? 'half' : undefined });
    const view = v.view();
    assert.ok(passableAt(world, [view.lon, view.lat], worldDate(v.clock)), `tick ${i}: inside land at ${view.lon},${view.lat}`);
    moved += Math.abs(view.lon - last.lon) + Math.abs(view.lat - last.lat);
    last = view;
  }
  assert.ok(moved > 1, 'the ship should move');
});

test('steering into a straight coast slides along it instead of sticking', () => {
  // Find a straight east-west shore near Iberia: >= 10 sea cells in a row with land all along the north.
  const sea = (x: number, y: number) => world.mask[y * world.grid.width + x] === 1;
  let run: [number, number, number] | null = null;
  for (let y = 380; y < 470 && !run; y++) {
    for (let x = 1300, n = 0; x < 1460; x++) {
      n = sea(x, y) && !sea(x, y - 1) ? n + 1 : 0;
      if (n >= 10) {
        run = [x - 9, x, y];
        break;
      }
    }
  }
  assert.ok(run, 'no straight coast found');
  const [first, last, y] = run;
  const date = worldDate(clockFrom({ year: 1550, month: 7, day: 15 }));
  let at: LonLat = cellCenter(world.grid, [first, y]);
  const end = cellCenter(world.grid, [last, y])[0];
  let slides = 0;
  for (let i = 0; i < 200 && at[0] < end; i++) {
    const m = gateMove(world, at, 0.8, 1.4, date); // north-east, into the shore
    assert.notEqual(m.result, 'blocked', `stuck at ${at}`);
    if (m.result === 'slide') slides++;
    assert.ok(passableAt(world, m.to, date));
    at = m.to;
  }
  assert.ok(at[0] >= end, `slid only to ${at[0]} of ${end}`);
  assert.ok(slides > 0);
});

test('tacking makes progress to windward', () => {
  const start: LonLat = [-12, 37];
  const v0 = Voyage.create(world, { seed: 3, port: 'lisbon', known: 'all', date: { year: 1550, month: 7, day: 1, hour: 0 } });
  const wind = shipWind(world, 3, start, v0.clock);
  const rad = (wind.fromDeg * Math.PI) / 180;
  const target: LonLat = [start[0] + (Math.sin(rad) * 40) / (60 * Math.cos((start[1] * Math.PI) / 180)), start[1] + (Math.cos(rad) * 40) / 60];
  const v = placed(v0, start, wind.fromDeg + 90);
  const plan = v.setCourse({ point: [target[0], target[1]] });
  assert.ok(plan.ok);
  const events = drive(v, 96 * 3);
  assert.ok(events.some((e) => e.type === 'arrived'), 'did not reach the upwind point in 3 days');
  assert.ok(v.stats.tacks >= 1, 'expected at least one tack');
  assert.equal(v.stats.agroundMinutes, 0);
});

test('discovery grows monotonically and only from the start area', () => {
  const v = Voyage.create(world, { seed: 1, port: 'lisbon' });
  const start = v.discovery.count;
  assert.ok(start > 100);
  assert.ok(v.discovery.has([1365, 410]));
  assert.ok(!v.discovery.has(world.portsById.get('ceuta')!.entry));
  v.leavePort();
  const seen: [number, number][] = [];
  let count = v.discovery.count;
  for (let i = 0; i < 96 * 2; i++) {
    // hold a south-westerly heading with the helm (a player steering away from the land, off the wind)
    const diff = ((210 - v.view().heading + 540) % 360) - 180;
    v.tick({ sail: 'full', helm: Math.max(-1, Math.min(1, diff / 22.5)) });
    assert.ok(v.discovery.count >= count);
    count = v.discovery.count;
    const c = v.view().cell;
    if (c && i % 10 === 0) seen.push([c[0], c[1]]);
    for (const s of seen) assert.ok(v.discovery.has(s));
  }
  assert.ok(v.discovery.count > start, 'sailing should reveal new cells');
  const restored = Voyage.restore(world, v.snapshot());
  assert.equal(restored.discovery.count, v.discovery.count);
  for (const s of seen) assert.ok(restored.discovery.has(s));
});

test('autopilot refuses undiscovered destinations and too-deep rivers', () => {
  const v = Voyage.create(world, { seed: 1, port: 'lisbon' });
  assert.deepEqual(v.setCourse({ port: 'ceuta' }), { ok: false, reason: 'in-port', label: '船在港内，请先出航' });
  v.leavePort();
  const r = v.setCourse({ port: 'ceuta' });
  assert.equal(r.ok, false);
  assert.equal(!r.ok && r.reason, 'undiscovered');
  assert.equal(!r.ok && r.label, '目的地尚未发现');
  // Leith's river is grade 2: a carrack (grade 3) may not leave by it nor be routed into it.
  const leith = Voyage.create(world, { seed: 1, port: 'leith', ship: 'carrack', known: 'all' });
  const left = leith.leavePort();
  assert.equal(left.ok, false);
  assert.equal(!left.ok && left.reason, 'draft');
  const carrack = Voyage.create(world, { seed: 1, port: 'ceuta', ship: 'carrack', known: 'all' });
  carrack.leavePort();
  const plan = carrack.setCourse({ port: 'leith' });
  assert.equal(!plan.ok && plan.reason, 'draft');
  const caravel = Voyage.create(world, { seed: 1, port: 'leith', ship: 'caravel', known: 'all' });
  assert.equal(caravel.leavePort().ok, true);
});

test('partial knowledge: small gaps are expensive but open, open water far from the known is closed', () => {
  const v = Voyage.create(world, { seed: 1, port: 'lisbon' });
  const from = cellCenter(world.grid, [1365, 410]);
  const date = worldDate(v.clock);
  v.discovery.add(world.portsById.get('ceuta')!.entry); // the destination is known, the way is not
  const closed = planRoute(world, v.discovery, from, { port: 'ceuta' }, 'caravel', date);
  assert.equal(!closed.ok && closed.reason, 'unreachable');
  // Know the way except a three-cell gap: the gap is within the margin, so the route crosses it.
  v.discovery.all = true;
  const full = planRoute(world, v.discovery, from, { port: 'ceuta' }, 'caravel', date);
  v.discovery.all = false;
  assert.ok(full.ok);
  full.cells.forEach((c, i) => { if (i < 20 || i > 22) v.discovery.add(c); });
  const gap = planRoute(world, v.discovery, from, { port: 'ceuta' }, 'caravel', date);
  assert.ok(gap.ok && gap.unknownCells > 0 && gap.unknownCells <= 3, JSON.stringify(gap).slice(0, 120));
});

test('port events: Lisbon (estuary) to Ceuta and back', () => {
  const v = Voyage.create(world, { seed: 1, port: 'lisbon', known: 'all', date: { year: 1550, month: 3, day: 15, hour: 6 } });
  assert.equal(v.leavePort().ok, true);
  assert.equal(v.view().where, 'river');
  assert.ok(v.setCourse({ port: 'ceuta' }).ok);
  const out: VoyageEvent[] = [...v.drainEvents()];
  for (let i = 0; i < 96 * 8 && !out.some((e) => e.type === 'arrived'); i++) out.push(...v.tick());
  const kinds = out.filter((e) => e.type !== 'newDay' && e.type !== 'tack' && e.type !== 'gybe' && e.type !== 'area' && e.type !== 'portSighted')
    .map((e) => `${e.type}${'port' in e && e.port ? ':' + e.port : ''}`);
  assert.equal(kinds[0], 'departed:lisbon');
  assert.ok(kinds.includes('riverExit:lisbon'));
  assert.ok(!kinds.includes('portEntry:lisbon'), 'leaving Lisbon must not fire its own entry');
  const approach = kinds.indexOf('portApproach:ceuta');
  const entry = kinds.indexOf('portEntry:ceuta');
  assert.ok(approach >= 0 && entry > approach, kinds.join(' '));
  assert.equal(kinds.at(-1), 'arrived:ceuta');
  assert.ok(out.some((e) => e.type === 'area' && e.area === 'gibraltar'));
  assert.equal(v.ports.ceuta, 'sighted');
  assert.equal(v.enterPort('ceuta').ok, true);
  const docked = v.drainEvents().find((e) => e.type === 'docked');
  assert.deepEqual(docked && docked.type === 'docked' && [docked.port, docked.firstVisit], ['ceuta', true]);
  assert.equal(v.ports.ceuta, 'visited');

  // Ceuta: a sea port. The ship starts on the entry cell with its bow towards the approach cell (east).
  assert.equal(v.leavePort().ok, true);
  const view = v.view();
  assert.deepEqual(view.cell, [1397, 432]);
  assert.ok(Math.abs(view.heading - 90) < 1, `heading ${view.heading}`);
  assert.ok(v.setCourse({ port: 'lisbon' }).ok);
  const back: VoyageEvent[] = [...v.drainEvents()];
  for (let i = 0; i < 96 * 12 && !back.some((e) => e.type === 'arrived'); i++) back.push(...v.tick());
  const names = back.map((e) => `${e.type}${'port' in e && e.port ? ':' + e.port : ''}`);
  assert.ok(!names.includes('portEntry:ceuta') && !names.includes('portApproach:ceuta'), 'leaving Ceuta must not fire its own zones');
  // Lisbon's approach and entry are the same cell: the approach zone (3 cells) still fires first.
  const a = back.findIndex((e) => e.type === 'portApproach' && e.port === 'lisbon');
  const b = back.findIndex((e) => e.type === 'portEntry' && e.port === 'lisbon');
  assert.ok(a >= 0 && b > a && back[a].minute <= back[b].minute, names.join(' '));
  assert.ok(names.includes('arrived:lisbon'));
  assert.equal(v.enterPort().ok, true);
  assert.equal(v.view().where, 'river');
  const up: VoyageEvent[] = [];
  for (let i = 0; i < 96 && v.view().where !== 'port'; i++) up.push(...v.tick());
  const home = up.find((e) => e.type === 'docked');
  assert.ok(home && home.type === 'docked' && home.port === 'lisbon' && !home.firstVisit);
  assert.deepEqual(v.where, { inPort: 'lisbon' });
  const minute = v.minute;
  assert.deepEqual(v.step(5), []);
  assert.equal(v.minute, minute, 'the clock does not run at sea speed in port');
});

test('manual helm through the strait westward: wind, current and the one-cell column together', () => {
  const v = placed(atSea({ year: 1550, month: 7, day: 15, hour: 6 }), cellCenter(world.grid, [1397, 432]), 265);
  let i = 0;
  for (; i < 96 * 3 && v.view().lon > -5.75; i++) {
    const diff = ((262 - v.view().heading + 540) % 360) - 180; // lean onto the African shore
    v.tick({ helm: Math.max(-1, Math.min(1, diff / 22.5)) });
    const view = v.view();
    assert.ok(passableAt(world, [view.lon, view.lat], worldDate(v.clock)), `inside land at ${view.lon},${view.lat}`);
  }
  assert.ok(v.view().lon <= -5.75, `stuck in the strait at ${v.view().lon}`);
  assert.equal(v.stats.agroundMinutes, 0);
});

test('calendar: onNewDay fires once per game day, across the new year', () => {
  const v = atSea({ year: 1550, month: 12, day: 29, hour: 6 });
  const days: string[] = [];
  v.onNewDay((e) => days.push(`${e.date.year}-${e.date.month}-${e.date.day}`));
  const events = drive(v, 96 * 5);
  assert.deepEqual(days, ['1550-12-30', '1550-12-31', '1551-1-1', '1551-1-2', '1551-1-3']);
  assert.equal(events.filter((e) => e.type === 'newDay').length, 5);
  assert.deepEqual(calendarDate(v.clock).year, 1551);
  // stepping in frames instead of ticks gives the same count
  const w = atSea({ year: 1550, month: 3, day: 1, hour: 0 });
  let n = 0;
  w.onNewDay(() => n++);
  for (let i = 0; i < 12 * 3 * 60; i++) w.step(1 / 60);
  assert.equal(n, 3);
});

test('calendar: dates, world dates and daylight', () => {
  const c = clockFrom({ year: 1550, month: 3, day: 15, hour: 6 });
  assert.deepEqual(worldDate(c), { month: 3, day: 15.25 });
  assert.deepEqual(calendarDate(addMinutes(c, 1440 * 17)).month, 4);
  const june = daylightAt(38.7, clockFrom({ year: 1550, month: 6, day: 21, hour: 12 }));
  const december = daylightAt(38.7, clockFrom({ year: 1550, month: 12, day: 21, hour: 12 }));
  assert.ok(Math.abs(june.dayLengthHours - 14.8) < 0.3, `${june.dayLengthHours}`);
  assert.ok(Math.abs(december.dayLengthHours - 9.5) < 0.3, `${december.dayLengthHours}`);
  assert.equal(june.phase, 'day');
  assert.equal(daylightAt(38.7, clockFrom({ year: 1550, month: 6, day: 21, hour: 0 })).phase, 'night');
  assert.equal(daylightAt(38.7, clockFrom({ year: 1550, month: 6, day: 21, hour: 5 })).phase, 'dawn');
  assert.equal(daylightAt(80, clockFrom({ year: 1550, month: 6, day: 21 })).dayLengthHours, 24);
});

test('voyage check: default suite arrives, never aground, deterministic', () => {
  const r = checkVoyages(world, DEFAULT_SUITE, { seed: 1, ship: 'caravel', known: 'all', limitDays: 30 });
  assert.equal(r.deterministic, true);
  for (const leg of r.legs) {
    assert.equal(leg.arrived, true, leg.key);
    assert.equal(leg.docked, true, leg.key);
    assert.equal(leg.agroundMinutes, 0, leg.key);
  }
  assert.ok(cellOf(world, [-5.3125, 35.9375])[0] === 1397);
});
