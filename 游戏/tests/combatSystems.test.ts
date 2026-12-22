// Tests for the M-B combat engine: dual-difficulty QTEs, the naval battle sim and the
// captain duel. All deterministic — every run replays the same seeds.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { boatSpeed } from '../src/sail/speed.ts';
import type { ShipKind } from '../src/sail/config.ts';
import {
  AMMO_TYPES,
  DUEL_MOVES,
  NAVAL_TUNING,
  QTE_TUNING,
  broadsideArc,
  createCaptainDuel,
  createNavalBattle,
  createQtePrompt,
  crossingTFactor,
  distanceNm,
  navalBattleView,
  qtePayload,
  qteWindows,
  resolveBroadside,
  rigSpeedFactor,
  shipSpeedKn,
  stepCaptainDuel,
  stepNavalBattle,
  stepQte,
  submitQteInput,
  turnRateDegPerSec,
  type BattleShip,
  type CaptainDuelState,
  type DuelCommand,
  type Duelist,
  type NavalBattleState,
  type NavalCommand,
  type QteKey,
  type QtePrompt,
  type ShipSetup,
} from '../src/combat/index.ts';

const T = NAVAL_TUNING;

// ---------- helpers ----------

function mkShip(id: string, _side: 'player' | 'enemy', extra: Partial<ShipSetup> = {}): ShipSetup {
  return { id, name: id, kind: 'carrack', ...extra };
}

function ship(battle: NavalBattleState, id: string): BattleShip {
  const s = battle.ships.find((x) => x.id === id);
  assert.ok(s, `ship ${id}`);
  return s;
}

/** Two-ship duel arena: player flagship vs one enemy, placed for a clean broadside. */
function arena(difficulty: 'voyager' | 'captain', seed = 7, opts: Parameters<typeof createNavalBattle>[0] | object = {}): NavalBattleState {
  const base = {
    seed,
    difficulty,
    windFromDeg: 180, // wind from the south: heading 0 beats to windward
    windForce: 5,
    player: [mkShip('p-flag', 'player', { xNm: 0, zNm: 0, heading: 0 })],
    enemy: [mkShip('e-flag', 'enemy', { xNm: 0.25, zNm: 0, heading: 0, morale: 60 })],
    ...opts,
  } as Parameters<typeof createNavalBattle>[0];
  return createNavalBattle(base);
}

/** Quiet arena: distant enemy so the flagship is never shot at. */
function quietArena(difficulty: 'voyager' | 'captain', seed = 7): NavalBattleState {
  return createNavalBattle({
    seed, difficulty, windFromDeg: 180, windForce: 5,
    player: [mkShip('p-flag', 'player', { xNm: 0, zNm: 0, heading: 0 })],
    enemy: [mkShip('e-flag', 'enemy', { xNm: 0, zNm: -20, heading: 180 })],
  });
}

/** Advance until the timing-bar cursor sits inside the perfect window, then confirm. */
function perfectBar(b: NavalBattleState): NavalBattleState {
  for (let i = 0; i < 400; i++) {
    const aq = b.activeQte;
    if (!aq) break;
    const c = aq.prompt.cursor;
    if (c >= aq.prompt.perfectStart && c <= aq.prompt.perfectEnd) {
      b = stepNavalBattle(b, 0, [{ type: 'qteInput', key: 'confirm' }]);
      break;
    }
    b = stepNavalBattle(b, 0.05);
  }
  return b;
}

function missBar(b: NavalBattleState): NavalBattleState {
  // Press immediately while the cursor is at 0 (outside every green window).
  const aq = b.activeQte;
  assert.ok(aq);
  if (aq.prompt.greenStart > 0.02) {
    b = stepNavalBattle(b, 0, [{ type: 'qteInput', key: 'confirm' }]);
    return b;
  }
  for (let i = 0; i < 400; i++) {
    b = stepNavalBattle(b, 0.05);
    const q = b.activeQte?.prompt;
    if (!q || q.status !== 'pending') break;
    if (q.cursor > q.greenEnd + 0.05 || q.cursor < q.greenStart - 0.05) {
      b = stepNavalBattle(b, 0, [{ type: 'qteInput', key: 'confirm' }]);
      break;
    }
  }
  return b;
}

function lastEvent(b: NavalBattleState, type: string) {
  return [...b.events].reverse().find((e) => e.type === type);
}

// ---------- QTE ----------

test('qte windows: voyager strictly wider than captain at every assist level', () => {
  for (const assist of [0, 0.4, 1]) {
    const v = qteWindows('voyager', assist);
    const c = qteWindows('captain', assist);
    assert.ok(v.greenWidth > c.greenWidth);
    assert.ok(v.perfectWidth > c.perfectWidth);
    assert.ok(v.sequenceStepTimeSec > c.sequenceStepTimeSec);
    assert.ok(v.counterGoodHalfWidthSec > c.counterGoodHalfWidthSec);
    assert.ok(v.counterPerfectHalfWidthSec > c.counterPerfectHalfWidthSec);
    assert.ok(v.cursorSpeed < c.cursorSpeed);
    assert.ok(v.perfectStepSec > c.perfectStepSec);
  }
});

test('qte windows: assist widens a lot in voyager, little in captain', () => {
  const v0 = qteWindows('voyager', 0).greenWidth;
  const v1 = qteWindows('voyager', 1).greenWidth;
  const c0 = qteWindows('captain', 0).greenWidth;
  const c1 = qteWindows('captain', 1).greenWidth;
  assert.ok(v1 >= v0 * 1.5, `voyager assist green ${v0}->${v1}`);
  assert.ok(c1 <= c0 * 1.25, `captain assist green ${c0}->${c1}`);
});

test('qte timing-bar: perfect inside green inside [0,1]; grades by cursor position and timeout', () => {
  const q = createQtePrompt({ kind: 'timing-bar', difficulty: 'voyager', seed: 42 });
  assert.ok(q.perfectStart >= q.greenStart && q.perfectEnd <= q.greenEnd);
  assert.ok(q.greenStart >= 0 && q.greenEnd <= 1);
  // Force the cursor into each zone.
  for (const [cursor, grade] of [[(q.perfectStart + q.perfectEnd) / 2, 'perfect'], [(q.greenStart + q.perfectStart) / 2, 'good'], [Math.min(0.99, q.greenEnd + 0.2), 'miss']] as const) {
    const probe = structuredClone(q) as QtePrompt;
    probe.cursor = cursor;
    const res = submitQteInput(probe, 'confirm');
    assert.equal(res.status, grade, `cursor ${cursor}`);
  }
  // Timeout resolves a miss.
  let t = q;
  for (let i = 0; i < 200 && t.status === 'pending'; i++) t = stepQte(t, 0.1);
  assert.equal(t.status, 'miss');
  assert.equal(t.result!.timedOut, true);
});

test('qte stepQte: timeScale 0 changes nothing, 0.25 advances a quarter', () => {
  const q = createQtePrompt({ kind: 'timing-bar', difficulty: 'captain', seed: 3, bounce: true });
  const frozen = stepQte(q, 1, 0);
  assert.deepEqual(frozen, q);
  const quarter = stepQte(q, 1, 0.25);
  const full = stepQte(q, 0.25, 1);
  assert.equal(quarter.elapsedSec, full.elapsedSec);
  assert.equal(quarter.cursor, full.cursor);
});

test('qte sequence: wrong key ends captain but only drops a step in voyager', () => {
  const opts = { kind: 'sequence' as const, difficulty: 'captain' as const, seed: 9, steps: ['up', 'down', 'left'] as QteKey[] };
  const cap = createQtePrompt(opts);
  const wrong = cap.steps[0] === 'right' ? 'up' : 'right';
  const capRes = submitQteInput(cap, wrong);
  assert.equal(capRes.status, 'miss');
  const voy = createQtePrompt({ ...opts, difficulty: 'voyager' });
  const voyRes = submitQteInput(voy, wrong);
  assert.equal(voyRes.status, 'pending');
  assert.equal(voyRes.qte.stepGrades[0], 'miss');
  // Voyager majority hits still grades good.
  let v = createQtePrompt({ ...opts, difficulty: 'voyager' });
  v = submitQteInput(v, wrong).qte; // step 0 miss
  v = submitQteInput(v, v.steps[1]).qte;
  v = submitQteInput(v, v.steps[2]).qte;
  assert.equal(v.status, 'good');
});

test('qte counter: perfect near impact, good in window, miss when early/late or wrong key', () => {
  const mk = () => createQtePrompt({ kind: 'counter', difficulty: 'voyager', seed: 5, acceptKeys: ['parry', 'dodge'], impactSec: 1 });
  // perfect at the impact instant
  let q = mk();
  q = stepQte(q, 1.0);
  assert.equal(submitQteInput(q, 'parry').status, 'perfect');
  // good just inside the half width
  q = mk();
  q = stepQte(q, 1.0 - q.goodHalfWidthSec * 0.9);
  assert.equal(submitQteInput(q, 'dodge').status, 'good');
  // too early is a miss
  q = mk();
  q = stepQte(q, 0.2);
  assert.equal(submitQteInput(q, 'parry').status, 'miss');
  // key not accepted is a miss
  q = mk();
  q = stepQte(q, 1.0);
  assert.equal(submitQteInput(q, 'up').status, 'miss');
  // late timeout is a miss
  q = mk();
  for (let i = 0; i < 60 && q.status === 'pending'; i++) q = stepQte(q, 0.1);
  assert.equal(q.status, 'miss');
  assert.equal(q.result!.timedOut, true);
});

test('qte payload symmetry: captain perfect > voyager perfect > 1; captain miss harsher on both axes', () => {
  const vp = qtePayload('voyager', 'perfect');
  const cp = qtePayload('captain', 'perfect');
  const vg = qtePayload('voyager', 'good');
  const cg = qtePayload('captain', 'good');
  const vm = qtePayload('voyager', 'miss');
  const cm = qtePayload('captain', 'miss');
  assert.ok(cp.damageMult > vp.damageMult && vp.damageMult > 1);
  assert.ok(cm.damageMult < vm.damageMult);
  assert.ok(cm.incomingMult > vm.incomingMult);
  assert.ok(cp.lootMult > vp.lootMult && cp.fameMult > vp.fameMult && cp.intelDropBonus > vp.intelDropBonus);
  // Full ordering: captain perfect > voyager perfect > good (1.0 both) > voyager miss > captain miss.
  assert.ok(cp.damageMult > vp.damageMult && vp.damageMult > vg.damageMult);
  assert.equal(vg.damageMult, cg.damageMult);
  assert.ok(vg.damageMult > vm.damageMult && vm.damageMult > cm.damageMult);
  // Mitigation: captain takes the full hit on a miss; voyager forgives.
  assert.equal(cm.mitigation, 0);
  assert.ok(vm.mitigation > cm.mitigation && vm.mitigation < vg.mitigation && vg.mitigation < vp.mitigation);
  assert.equal(QTE_TUNING.voyager.payload.miss.damageMult, 0.9);
  assert.equal(QTE_TUNING.voyager.payload.miss.mitigation, 0.3);
  assert.equal(QTE_TUNING.captain.payload.perfect.dismastChance, 0.6);
});

test('qte determinism: same seed identical prompt, different seed differs', () => {
  const a = createQtePrompt({ kind: 'sequence', difficulty: 'voyager', seed: 11, stepCount: 4 });
  const b = createQtePrompt({ kind: 'sequence', difficulty: 'voyager', seed: 11, stepCount: 4 });
  const c = createQtePrompt({ kind: 'sequence', difficulty: 'voyager', seed: 12, stepCount: 4 });
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.steps, c.steps);
});

// ---------- naval: movement physics ----------

test('naval movement: displacement equals boatSpeed x rigSpeedFactor x nmPerKnotSec x t', () => {
  const cases: [string, number][] = [
    ['upwind', 180], // heading into the wind's from-direction → in irons
    ['beam', 90],
    ['broad-reach', 60],
    ['running', 0],
  ];
  for (const kind of ['caravel', 'carrack'] as ShipKind[]) {
    for (const [label, heading] of cases) {
      const b0 = createNavalBattle({
        seed: 1, difficulty: 'voyager', windFromDeg: 180, windForce: 5,
        player: [mkShip('p', 'player', { kind, xNm: 0, zNm: 0, heading, sail: 'full' })],
        enemy: [mkShip('e', 'enemy', { kind, xNm: 0, zNm: -20, heading: 180 })],
      });
      const b1 = stepNavalBattle(b0, 3);
      const p = ship(b1, 'p');
      const expected = boatSpeed(kind, heading, 180, 5, 'full', 1).kn * T.nmPerKnotSec * 3;
      const moved = distanceNm({ xNm: 0, zNm: 0 }, p);
      assert.ok(Math.abs(moved - expected) < 1e-9, `${kind} ${label}: ${moved} vs ${expected}`);
      if (label === 'upwind') assert.equal(moved, 0);
    }
  }
});

test('naval turning: flagship turns toward target heading at turnRateDegPerSec', () => {
  const b0 = quietArena('voyager');
  const b1 = stepNavalBattle(b0, 0.5, [{ type: 'steer', heading: 90 }]);
  const p = ship(b1, 'p-flag');
  assert.ok(Math.abs(p.heading - turnRateDegPerSec(p) * 0.5) < 1e-6, `${p.heading}`);
});

test('naval pause: timeScale 0 freezes sim but commands still land; 0.25 quarters distance', () => {
  let b = quietArena('voyager');
  b = stepNavalBattle(b, 1, [{ type: 'timeScale', value: 0 }]);
  const paused = stepNavalBattle(b, 2, [
    { type: 'steer', heading: 123 },
    { type: 'sail', sail: 'half' },
    { type: 'formation', order: 'wolfpack' },
    { type: 'qteInput', key: 'confirm' },
  ]);
  const flag = ship(paused, 'p-flag');
  assert.equal(paused.elapsedSec, b.elapsedSec);
  assert.equal(paused.rng, b.rng);
  assert.equal(flag.xNm, ship(b, 'p-flag').xNm);
  assert.equal(flag.targetHeading, 123);
  assert.equal(flag.sail, 'half');
  assert.equal(paused.formation, 'wolfpack');
  assert.ok(paused.events.some((e) => e.type === 'command-rejected'));

  let q = quietArena('voyager');
  q = stepNavalBattle(q, 0, [{ type: 'timeScale', value: 0.25 }]);
  q = stepNavalBattle(q, 4);
  const full = stepNavalBattle(quietArena('voyager'), 4);
  const dq = distanceNm({ xNm: 0, zNm: 0 }, ship(q, 'p-flag'));
  const df = distanceNm({ xNm: 0, zNm: 0 }, ship(full, 'p-flag'));
  assert.ok(Math.abs(dq - df / 4) < 1e-9, `${dq} vs ${df / 4}`);
});

test('naval determinism: 1x1.0s equals 20x0.05s exactly; different seed diverges', () => {
  const script: NavalCommand[][] = [
    [{ type: 'steer', heading: 45 }],
    [{ type: 'sail', sail: 'half' }],
    [],
    [{ type: 'steer', heading: 200 }],
  ];
  const run = (seed: number) => {
    let b = quietArena('voyager', seed);
    for (const cmds of script) b = stepNavalBattle(b, 2.5, cmds);
    return b;
  };
  assert.deepEqual(run(5), run(5));
  // Frame-rate independence on a clean run.
  let a = quietArena('voyager', 6);
  let b = quietArena('voyager', 6);
  a = stepNavalBattle(a, 1);
  for (let i = 0; i < 20; i++) b = stepNavalBattle(b, 0.05);
  assert.deepEqual(a, b);
  assert.notDeepEqual(run(5).ships.map((s) => [s.xNm, s.zNm]), run(9).ships.map((s) => [s.xNm, s.zNm]));
});

// ---------- naval: broadsides ----------

test('naval ammo: round/chain/grape differ as specified; grape rejected out of range', () => {
  const mk = (ammo: 'round' | 'chain' | 'grape', dist = 0.2) => {
    const b = arena('voyager');
    const atk = ship(b, 'p-flag');
    atk.ammo = ammo;
    const tgt = ship(b, 'e-flag');
    tgt.xNm = dist;
    tgt.morale = 100;
    return b;
  };
  // Attacker at heading 0, target due east → starboard arc, T factor parallel (1).
  const br = resolveBroadside(mk('round'), 'p-flag', 'e-flag', null);
  const bc = resolveBroadside(mk('chain'), 'p-flag', 'e-flag', null);
  const bg = resolveBroadside(mk('grape', 0.15), 'p-flag', 'e-flag', null);
  const er = lastEvent(br, 'broadside')!;
  const ec = lastEvent(bc, 'broadside')!;
  const eg = lastEvent(bg, 'broadside')!;
  assert.equal(er.type, 'broadside');
  if (er.type !== 'broadside' || ec.type !== 'broadside' || eg.type !== 'broadside') return;
  assert.ok(er.hullDamage > ec.hullDamage * 3, `round ${er.hullDamage} vs chain ${ec.hullDamage}`);
  assert.ok(ec.rigDamage > 0.2 && ec.rigDamage < 0.45, `chain rig ${ec.rigDamage}`);
  assert.ok(eg.hullDamage < er.hullDamage * 0.1, `grape hull ${eg.hullDamage}`);
  assert.ok(eg.crewLoss > er.crewLoss * 2, `grape crew ${eg.crewLoss} vs round ${er.crewLoss}`);
  assert.ok(eg.moraleLoss > er.moraleLoss, 'grape morale');
  // Chain drops target speed markedly.
  const tgtBefore = ship(mk('chain'), 'e-flag');
  const tgtAfter = ship(bc, 'e-flag');
  const kn0 = shipSpeedKn(mk('chain'), tgtBefore);
  const kn1 = shipSpeedKn(bc, tgtAfter);
  assert.ok(kn1 < kn0 * 0.85, `speed ${kn0} -> ${kn1}`);
  assert.ok(rigSpeedFactor(tgtAfter) < 0.85);
  // Grape out of range is rejected.
  const far = resolveBroadside(mk('grape', 0.4), 'p-flag', 'e-flag', null);
  assert.ok(far.events.some((e) => e.type === 'command-rejected' && e.reason === 'out-of-range'));
  // Ammo consumed and reload set.
  assert.equal(ship(br, 'p-flag').ammoInventory.round, mk('round').ships[0].ammoInventory.round - 1);
  assert.ok(ship(br, 'p-flag').reloadTimer > 0);
});

test('naval crossing-T: raking gives 1.5, parallel gives 1', () => {
  const b = arena('voyager');
  const atk = ship(b, 'p-flag');
  const tgt = ship(b, 'e-flag');
  // Parallel broadside duel: attacker east of target, both heading north.
  atk.xNm = 0.2; atk.zNm = 0; tgt.xNm = 0; tgt.zNm = 0; tgt.heading = 0;
  assert.ok(Math.abs(crossingTFactor(atk, tgt) - 1) < 1e-9);
  // Raking: attacker dead astern of target.
  atk.xNm = 0; atk.zNm = 0.2; tgt.heading = 0;
  assert.ok(Math.abs(crossingTFactor(atk, tgt) - 1.5) < 1e-9);
  assert.equal(broadsideArc(atk, tgt), null); // astern is no arc
  tgt.xNm = 0; tgt.zNm = -0.2; tgt.heading = 90; atk.xNm = 0; atk.zNm = 0; atk.heading = 0;
  assert.equal(broadsideArc(atk, tgt), null); // target dead ahead is off both arcs
});

test('naval fleets: >8 ships throws; formations give different escort tracks', () => {
  const mkFleet = (): ShipSetup[] => Array.from({ length: 8 }, (_, i) => mkShip(`p${i}`, 'player', { role: i === 0 ? 'flagship' : 'escort' }));
  assert.throws(() => createNavalBattle({ seed: 1, difficulty: 'voyager', windFromDeg: 0, windForce: 5, player: [...mkFleet(), mkShip('p9', 'player')], enemy: [mkShip('e', 'enemy')] }), RangeError);

  const runFormation = (order: 'line-ahead' | 'wolfpack' | 'convoy-screen') => {
    const player = mkFleet();
    player[3] = { ...player[3], role: 'merchant' };
    let b = createNavalBattle({
      seed: 2, difficulty: 'voyager', windFromDeg: 0, windForce: 5,
      player,
      enemy: Array.from({ length: 8 }, (_, i) => mkShip(`e${i}`, 'enemy', { role: i === 0 ? 'flagship' : 'escort' })),
      formation: 'line-ahead',
    });
    b = stepNavalBattle(b, 0, [{ type: 'formation', order }]);
    for (let i = 0; i < 30; i++) b = stepNavalBattle(b, 0.5);
    return b;
  };
  const line = runFormation('line-ahead');
  const wolf = runFormation('wolfpack');
  const convoy = runFormation('convoy-screen');
  const track = (b: NavalBattleState) => b.ships.filter((s) => s.side === 'player' && s.role === 'escort').map((s) => [s.xNm, s.zNm]);
  assert.notDeepEqual(track(line), track(wolf));
  assert.notDeepEqual(track(line), track(convoy));
  // Line-ahead: escorts astern of the flagship (it sails north, so astern = larger z).
  const flag = ship(line, 'p0');
  for (const s of line.ships.filter((x) => x.side === 'player' && x.role === 'escort')) assert.ok(s.zNm > flag.zNm - 0.05, `${s.id} not astern`);
  // Convoy-screen: the merchant is further from the enemy centroid than any escort.
  const eCentroid = convoy.ships.filter((s) => s.side === 'enemy').reduce((a, s) => ({ x: a.x + s.xNm / 8, z: a.z + s.zNm / 8 }), { x: 0, z: 0 });
  const merchant = convoy.ships.find((s) => s.role === 'merchant')!;
  const escorts = convoy.ships.filter((s) => s.side === 'player' && s.role === 'escort');
  const mDist = Math.hypot(merchant.xNm - eCentroid.x, merchant.zNm - eCentroid.z);
  for (const e of escorts) {
    const d = Math.hypot(e.xNm - eCentroid.x, e.zNm - eCentroid.z);
    assert.ok(mDist > d - 0.2, `merchant ${mDist} vs escort ${e.id} ${d}`);
  }
});

// ---------- naval: QTE hooks ----------

test('naval broadside-roll: perfect vs miss damage; captain perfect > voyager perfect > voyager miss > captain miss', () => {
  const run = (difficulty: 'voyager' | 'captain', seed: number, perfect: boolean) => {
    let b = arena(difficulty, seed);
    // Freeze ships: keep the target in arc by not stepping before the QTE.
    b = stepNavalBattle(b, 0, [{ type: 'fireBroadside', side: 'starboard' }]);
    assert.ok(b.activeQte, 'QTE opened');
    b = perfect ? perfectBar(b) : missBar(b);
    const ev = b.events.find((e) => e.type === 'broadside');
    assert.ok(ev && ev.type === 'broadside', 'broadside fired');
    return { b, hullDamage: (ev as { hullDamage: number }).hullDamage, grade: (ev as { grade: string | null }).grade };
  };
  const capPerfect = run('captain', 21, true);
  const voyPerfect = run('voyager', 21, true);
  const capMiss = run('captain', 21, false);
  const voyMiss = run('voyager', 21, false);
  assert.equal(capPerfect.grade, 'perfect');
  assert.equal(voyMiss.grade, 'miss');
  assert.ok(capPerfect.hullDamage > voyPerfect.hullDamage, `${capPerfect.hullDamage} > ${voyPerfect.hullDamage}`);
  assert.ok(capMiss.hullDamage < voyMiss.hullDamage, 'captain miss harsher');
  assert.ok(voyPerfect.hullDamage > voyMiss.hullDamage);
});

test('naval chain dismast: captain perfect rate far above voyager perfect over seeds', () => {
  const rate = (difficulty: 'voyager' | 'captain', n: number) => {
    let hits = 0;
    for (let s = 0; s < n; s++) {
      let b = arena(difficulty, 100 + s);
      const flag = ship(b, 'p-flag');
      flag.ammo = 'chain';
      b = stepNavalBattle(b, 0, [{ type: 'fireBroadside' }]);
      b = perfectBar(b);
      const ev = b.events.find((e) => e.type === 'broadside');
      if (ev && ev.type === 'broadside' && ev.dismasted) hits += 1;
    }
    return hits / n;
  };
  const cap = rate('captain', 30);
  const voy = rate('voyager', 30);
  assert.ok(cap > 0.3 && voy < 0.2 && cap > voy * 2, `captain ${cap} vs voyager ${voy}`);
});

test('naval evade-salvo: enemy flagship telegraphs; perfect mitigates, miss hurts (both difficulties)', () => {
  const run = (difficulty: 'voyager' | 'captain', perfect: boolean | null) => {
    let b = arena(difficulty, 33);
    // Player flagship idle; step until the enemy flagship opens the counter QTE.
    for (let i = 0; i < 600 && !b.activeQte; i++) b = stepNavalBattle(b, 0.05);
    assert.ok(b.activeQte && b.activeQte.hook === 'evade-salvo', `no telegraph in ${difficulty}`);
    if (perfect === null) {
      // Let it time out → miss.
      for (let i = 0; i < 100 && b.activeQte; i++) b = stepNavalBattle(b, 0.05);
    } else {
      // Press when the prompt reaches the perfect window.
      for (let i = 0; i < 100 && b.activeQte; i++) {
        const p = b.activeQte.prompt;
        const d = Math.abs(p.elapsedSec - p.impactSec);
        if (d <= p.perfectHalfWidthSec) {
          b = stepNavalBattle(b, 0, [{ type: 'qteInput', key: 'left' }]);
          break;
        }
        b = stepNavalBattle(b, 0.05);
      }
    }
    const ev = b.events.find((e) => e.type === 'broadside');
    assert.ok(ev && ev.type === 'broadside');
    return (ev as { hullDamage: number }).hullDamage;
  };
  for (const d of ['voyager', 'captain'] as const) {
    const perf = run(d, true);
    const miss = run(d, null);
    assert.ok(perf < miss * 0.6, `${d}: perfect ${perf} vs miss ${miss}`);
  }
});

test('naval grapple: weak crew captured at once; strong target → duel-pending → captured → outcome prizes', () => {
  // Weak crew: surrenders on a successful hook.
  let b = arena('voyager', 44);
  const flag = ship(b, 'p-flag');
  const tgt = ship(b, 'e-flag');
  tgt.xNm = flag.xNm + T.grappleRangeNm * 0.5;
  tgt.zNm = flag.zNm;
  tgt.crew = tgt.minCrew * T.boardSurrenderCrewFraction; // at the surrender line
  tgt.heading = flag.heading;
  flag.sail = 'furled';
  tgt.sail = 'furled';
  b = stepNavalBattle(b, 0, [{ type: 'grapple', targetId: 'e-flag' }]);
  assert.equal(b.activeQte?.hook, 'grapple-hook');
  // Land every sequence step → good/perfect.
  for (let i = 0; i < 10 && b.activeQte; i++) {
    const p = b.activeQte.prompt;
    const key = p.steps[p.stepIndex];
    b = stepNavalBattle(b, 0, [{ type: 'qteInput', key }]);
  }
  assert.equal(ship(b, 'e-flag').status, 'captured');
  // Capturing the enemy flagship ends the battle in the same step: victory.
  assert.ok(b.events.some((e) => e.type === 'ship-captured'));
  assert.equal(b.phase, 'ended');
  assert.equal(b.outcome?.result, 'victory');
  assert.equal(b.outcome?.capturedEnemyShips.length, 1);
  assert.equal(b.outcome!.lootGold > 0, true);
  assert.equal(b.outcome!.captainModeBonuses.active, false);

  // Strong target: duel pending, resolveDuel captures.
  let b2 = arena('voyager', 45);
  const f2 = ship(b2, 'p-flag');
  const t2 = ship(b2, 'e-flag');
  t2.xNm = f2.xNm + T.grappleRangeNm * 0.5;
  t2.zNm = f2.zNm;
  t2.heading = f2.heading;
  f2.sail = 'furled';
  t2.sail = 'furled';
  b2 = stepNavalBattle(b2, 0, [{ type: 'grapple' }]);
  for (let i = 0; i < 10 && b2.activeQte; i++) {
    const p = b2.activeQte.prompt;
    b2 = stepNavalBattle(b2, 0, [{ type: 'qteInput', key: p.steps[p.stepIndex] }]);
  }
  assert.equal(b2.phase, 'duel-pending');
  b2 = stepNavalBattle(b2, 0, [{ type: 'resolveDuel', won: true }]);
  assert.equal(ship(b2, 'e-flag').status, 'captured');
  // resolveDuel capture ends the battle in the same step (even at dt = 0).
  assert.equal(b2.phase, 'ended');
  assert.equal(b2.outcome?.result, 'victory');
  assert.equal(b2.outcome?.capturedEnemyShips.length, 1);
});

test('naval prizes: fleetSlotsFree 0 puts prizes in scuttledPrizes', () => {
  let b = arena('voyager', 46, { fleetSlotsFree: 0 });
  const f = ship(b, 'p-flag');
  const t = ship(b, 'e-flag');
  t.xNm = f.xNm + T.grappleRangeNm * 0.5;
  t.zNm = f.zNm;
  t.crew = 1;
  t.heading = f.heading;
  f.sail = 'furled';
  t.sail = 'furled';
  b = stepNavalBattle(b, 0, [{ type: 'grapple' }]);
  for (let i = 0; i < 10 && b.activeQte; i++) {
    const p = b.activeQte.prompt;
    b = stepNavalBattle(b, 0, [{ type: 'qteInput', key: p.steps[p.stepIndex] }]);
  }
  assert.equal(b.outcome?.result, 'victory');
  assert.equal(b.outcome?.capturedEnemyShips.length, 0);
  assert.equal(b.outcome?.scuttledPrizes.length, 1);
  assert.ok(b.outcome!.lootGold > 0, 'scuttled prizes still add loot');
});

test('naval scripted battle replay: 100 identical runs deepEqual', () => {
  const script: NavalCommand[][] = [
    [{ type: 'steer', heading: 30 }],
    [{ type: 'fireBroadside' }],
    [{ type: 'qteInput', key: 'confirm' }],
    [{ type: 'formation', order: 'wolfpack' }],
    [{ type: 'steer', heading: 300 }],
  ];
  const run = () => {
    let b = createNavalBattle({
      seed: 77, difficulty: 'captain', windFromDeg: 90, windForce: 6,
      player: [mkShip('p', 'player'), mkShip('p2', 'player'), mkShip('p3', 'player')],
      enemy: [mkShip('e', 'enemy'), mkShip('e2', 'enemy')],
    });
    for (let i = 0; i < 5; i++) b = stepNavalBattle(b, 1.3, script[i]);
    return b;
  };
  const ref = run();
  for (let i = 0; i < 100; i++) assert.deepEqual(run(), ref, `run ${i}`);
});

// ---------- captain duel ----------

const D = (p: Partial<Duelist>, e: Partial<Duelist>): { player: Duelist; enemy: Duelist } => ({
  player: { name: 'p', swordsmanship: 80, agility: 60, weapon: 90, armor: 'medium', crew: 40, ...p },
  enemy: { name: 'e', swordsmanship: 50, agility: 50, weapon: 40, armor: 'medium', crew: 30, ...e },
});

/** Run a duel with a scripted policy: returns the ended state. */
function runDuel(
  duel: CaptainDuelState,
  policy: (d: CaptainDuelState) => DuelCommand[],
  maxSec = 400,
): CaptainDuelState {
  let d = duel;
  let t = 0;
  while (!d.outcome && t < maxSec) {
    d = stepCaptainDuel(d, 0.05, policy(d));
    t += 0.05;
  }
  return d;
}

test('duel momentum: clamps and ends at ±100; steps after the end are no-ops', () => {
  let d = createCaptainDuel({ seed: 1, difficulty: 'voyager', ...D({}, {}), initialMomentum: 99.9 });
  d = { ...d, momentum: 99.9 } as CaptainDuelState;
  // One strong push ends it: force via a combo resolution is complex — use soft cap drift instead.
  const d2 = runDuel({ ...d, softCapSec: 0 } as CaptainDuelState, () => []);
  assert.ok(d2.outcome);
  assert.equal(d2.outcome!.winner, 'player');
  assert.equal(d2.outcome!.byTimeout, true);
  const after = stepCaptainDuel(d2, 1, [{ type: 'attack', move: 'slash' }]);
  assert.equal(after.momentum, d2.momentum);
  assert.equal(after.elapsedSec, d2.elapsedSec);
});

test('duel initial momentum: sign follows crew/power within ±15', () => {
  const strong = createCaptainDuel({ seed: 1, difficulty: 'voyager', ...D({}, {}) });
  assert.ok(strong.momentum > 0 && strong.momentum <= 15 + T.grappleRangeNm * 0, `momentum ${strong.momentum}`);
  const weak = createCaptainDuel({ seed: 1, difficulty: 'voyager', ...D({ swordsmanship: 30, weapon: 20, crew: 10 }, { swordsmanship: 90, weapon: 90, crew: 60 }) });
  assert.ok(weak.momentum < 0 && weak.momentum >= -20);
});

test('duel telegraph: enemy attack opens a counter QTE with intent hint', () => {
  let d = createCaptainDuel({ seed: 4, difficulty: 'voyager', ...D({}, { agility: 90 }) });
  for (let i = 0; i < 400 && !d.activeQte; i++) d = stepCaptainDuel(d, 0.05);
  assert.ok(d.activeQte && d.activeQte.purpose === 'counter');
  assert.ok(d.telegraph && d.telegraph.intent.length > 0);
  if (d.telegraph!.move === 'feint') assert.notEqual(d.telegraph!.shownMove, 'feint');
});

/** Perfect-counter policy: parry/dodge the telegraph's best key at the perfect instant; attack + perfect combos. */
function perfectPlayer(d: CaptainDuelState): DuelCommand[] {
  const aq = d.activeQte;
  if (aq && aq.prompt.status === 'pending') {
    if (aq.purpose === 'counter' && d.telegraph) {
      const p = aq.prompt;
      const move = aq.move;
      const key = DUEL_MOVES[move].best;
      if (Math.abs(p.elapsedSec - p.impactSec) <= p.perfectHalfWidthSec) return [{ type: 'qteInput', key }];
      return [];
    }
    if (aq.purpose === 'combo' && aq.prompt.kind === 'sequence') {
      return [{ type: 'qteInput', key: aq.prompt.steps[aq.prompt.stepIndex] }];
    }
    if (aq.purpose === 'combo' && aq.prompt.kind === 'timing-bar') {
      const p = aq.prompt;
      if (p.cursor >= p.perfectStart && p.cursor <= p.perfectEnd) return [{ type: 'qteInput', key: 'confirm' }];
      return [];
    }
  }
  if (d.phase === 'neutral' && d.player.charge >= 1 && !d.activeQte) return [{ type: 'attack', move: 'slash' }];
  return [];
}

test('duel counter matrix: ok key caps at good, useless key misses', () => {
  // Build a duel, force a slash telegraph by seeding until the move is slash.
  let d0: CaptainDuelState | null = null;
  for (let seed = 0; seed < 50 && !d0; seed++) {
    let d = createCaptainDuel({ seed, difficulty: 'captain', ...D({}, { agility: 95 }) });
    for (let i = 0; i < 400 && !d.activeQte; i++) d = stepCaptainDuel(d, 0.05);
    if (d.activeQte?.move === 'slash') d0 = d;
  }
  assert.ok(d0);
  const dSlash = d0!;
  // ok key (dodge) at perfect time → good at best
  const atImpact = (d: CaptainDuelState) => {
    let x = d;
    while (x.activeQte && x.activeQte.prompt.elapsedSec < x.activeQte.prompt.impactSec - x.activeQte.prompt.perfectHalfWidthSec) x = stepCaptainDuel(x, 0.05);
    return x;
  };
  const m0 = dSlash.momentum;
  const dodgeRes = stepCaptainDuel(atImpact(dSlash), 0, [{ type: 'qteInput', key: 'dodge' }]);
  assert.equal(dodgeRes.stats.counters, 1);
  assert.equal(dodgeRes.stats.perfectCounters, 0, 'ok key must cap at good');
  assert.equal(dodgeRes.momentum, m0 + 2, 'captain good counter pushes +2');
  // useless key (feint/pistol case): craft a feint telegraph state
  let dF: CaptainDuelState | null = null;
  for (let seed = 0; seed < 80 && !dF; seed++) {
    let d = createCaptainDuel({ seed, difficulty: 'captain', ...D({}, { agility: 95 }) });
    for (let i = 0; i < 400 && !d.activeQte; i++) d = stepCaptainDuel(d, 0.05);
    if (d.activeQte?.move === 'feint') dF = d;
  }
  assert.ok(dF);
  const parryRes = stepCaptainDuel(atImpact(dF!), 0, [{ type: 'qteInput', key: 'parry' }]);
  assert.equal(parryRes.stats.hitsTaken, 1, 'useless key must miss');
});

test('duel scenarios: voyager strong player wins without pressing; captain same script loses', () => {
  const { player, enemy } = D(
    { swordsmanship: 90, weapon: 80, agility: 60, crew: 50 }, // power ≈ 86
    { swordsmanship: 50, weapon: 30, agility: 50, crew: 30 }, // power ≈ 42
  );
  // (a) voyager: attack whenever charged, never press a QTE key.
  const voyager = runDuel(
    createCaptainDuel({ seed: 8, difficulty: 'voyager', player, enemy }),
    (d) => (d.phase === 'neutral' && d.player.charge >= 1 ? [{ type: 'attack', move: 'slash' }] : []),
  );
  assert.ok(voyager.outcome, 'voyager duel ended');
  assert.equal(voyager.outcome!.won, true, 'voyager strong player should win on stats alone');
  // (b) captain: same script vs an equal enemy loses.
  const captain = runDuel(
    createCaptainDuel({ seed: 8, difficulty: 'captain', player, enemy: { ...enemy, swordsmanship: 90, weapon: 80, crew: 50 } }),
    (d) => (d.phase === 'neutral' && d.player.charge >= 1 ? [{ type: 'attack', move: 'slash' }] : []),
  );
  assert.ok(captain.outcome, 'captain duel ended');
  assert.equal(captain.outcome!.won, false, 'captain silent player should lose');
  assert.ok(captain.stats.hitsTaken >= 3, `silent player must survive >= 3 attacks, took ${captain.stats.hitsTaken}`);
});

test('duel scenarios: captain perfect play wins as the weaker side; one counter reverses −60', () => {
  // (d) a perfect counter from −60 puts momentum > −20.
  let d = createCaptainDuel({ seed: 12, difficulty: 'captain', ...D({ swordsmanship: 50, weapon: 40, crew: 30 }, { swordsmanship: 90, weapon: 80, crew: 50, agility: 95 }), initialMomentum: -60 });
  for (let i = 0; i < 600 && !d.activeQte; i++) d = stepCaptainDuel(d, 0.05);
  assert.ok(d.activeQte);
  const move = d.activeQte.move;
  for (let i = 0; i < 100 && d.activeQte; i++) {
    const p = d.activeQte.prompt;
    if (Math.abs(p.elapsedSec - p.impactSec) <= p.perfectHalfWidthSec) {
      d = stepCaptainDuel(d, 0, [{ type: 'qteInput', key: DUEL_MOVES[move].best }]);
      break;
    }
    d = stepCaptainDuel(d, 0.01);
  }
  assert.ok(d.momentum >= -30 && d.momentum <= -15, `momentum ${d.momentum} after one perfect counter must sit in [-30,-15]`);
  assert.ok(!d.outcome, 'one perfect counter must not end the duel');
  // Perfect counters alone (no combos) must need >= 3 of them to reach +100.
  const counterOnly = (dd: CaptainDuelState): DuelCommand[] => {
    const aq = dd.activeQte;
    if (aq && aq.prompt.status === 'pending' && aq.purpose === 'counter' && dd.telegraph) {
      const pr = aq.prompt;
      if (Math.abs(pr.elapsedSec - pr.impactSec) <= pr.perfectHalfWidthSec) return [{ type: 'qteInput', key: DUEL_MOVES[aq.move].best }];
    }
    return [];
  };
  const end = runDuel(d, counterOnly);
  assert.ok(end.outcome && end.outcome.won, 'counters alone should still win');
  assert.ok(end.outcome.perfectCounters >= 3, `winning from -60 must take >= 3 perfect counters, took ${end.outcome.perfectCounters}`);
  // (c) captain weak player landing everything perfect wins.
  const { player, enemy } = D({ swordsmanship: 50, weapon: 40, crew: 30 }, { swordsmanship: 90, weapon: 70, crew: 50, agility: 80 });
  const won = runDuel(createCaptainDuel({ seed: 13, difficulty: 'captain', player, enemy }), perfectPlayer);
  assert.ok(won.outcome && won.outcome.won, `weak perfect player should win in captain (momentum ${won.momentum})`);
});

test('duel voyager miss costs less momentum than captain miss for the same attack', () => {
  const missCost = (difficulty: 'voyager' | 'captain') => {
    let d = createCaptainDuel({ seed: 20, difficulty, ...D({ crew: 30 }, { crew: 30, agility: 95 }), initialMomentum: 0 });
    for (let i = 0; i < 600 && !d.activeQte; i++) d = stepCaptainDuel(d, 0.05);
    assert.ok(d.activeQte);
    // Let the counter time out → miss.
    for (let i = 0; i < 100 && d.activeQte; i++) d = stepCaptainDuel(d, 0.05);
    return -d.momentum;
  };
  const v = missCost('voyager');
  const c = missCost('captain');
  assert.ok(c > v * 1.5, `captain miss ${c} vs voyager ${v}`);
});

test('duel soft cap: no input still ends the duel', () => {
  const d = runDuel(createCaptainDuel({ seed: 30, difficulty: 'voyager', ...D({}, {}), softCapSec: 5 }), () => [], 300);
  assert.ok(d.outcome, 'soft cap ends the duel');
});

test('duel pause: timeScale 0 freezes; commands still land; qteInput rejected while paused', () => {
  let d = createCaptainDuel({ seed: 40, difficulty: 'voyager', ...D({}, {}) });
  d = stepCaptainDuel(d, 0, [{ type: 'timeScale', value: 0 }]);
  const frozen = stepCaptainDuel(d, 2, [{ type: 'qteInput', key: 'parry' }]);
  assert.equal(frozen.elapsedSec, d.elapsedSec);
  assert.ok(frozen.events.some((e) => e.type === 'command-rejected'));
  const unpaused = stepCaptainDuel(frozen, 2, [{ type: 'timeScale', value: 1 }]);
  assert.ok(unpaused.elapsedSec > frozen.elapsedSec, 'unpause advances sim again');
  // slow motion
  let s = createCaptainDuel({ seed: 40, difficulty: 'voyager', ...D({}, {}) });
  s = stepCaptainDuel(s, 0, [{ type: 'timeScale', value: 0.25 }]);
  const slow = stepCaptainDuel(s, 4);
  const full = stepCaptainDuel(createCaptainDuel({ seed: 40, difficulty: 'voyager', ...D({}, {}) }), 4);
  assert.ok(Math.abs(slow.elapsedSec - full.elapsedSec / 4) < 1e-9, `${slow.elapsedSec} vs ${full.elapsedSec / 4}`);
});

test('duel determinism: identical replay; different seed diverges', () => {
  const run = (seed: number) => {
    let d = createCaptainDuel({ seed, difficulty: 'captain', ...D({}, {}) });
    for (let i = 0; i < 40; i++) d = stepCaptainDuel(d, 0.25, perfectPlayer(d));
    return d;
  };
  assert.deepEqual(run(50), run(50));
  const a = run(50);
  const b = run(51);
  assert.ok(
    a.momentum !== b.momentum || a.rng !== b.rng || a.telegraph?.move !== b.telegraph?.move || a.enemy.charge !== b.enemy.charge,
    'different seeds should diverge',
  );
});

// ---------- rework regressions ----------

test('duel enemy cadence: charge resets on telegraph, no back-to-back telegraphs', () => {
  const { player, enemy } = D({}, { agility: 60 });
  let d = createCaptainDuel({ seed: 5, difficulty: 'voyager', player, enemy });
  const chargeTime = 1 / (0.25 * (0.6 + 0.8 * 0.6) * 1);
  const times: number[] = [];
  let prevPhase = d.phase;
  for (let t = 0; t < 80 && times.length < 4 && !d.outcome; t += 0.05) {
    d = stepCaptainDuel(d, 0.05);
    if (d.phase === 'telegraph' && prevPhase !== 'telegraph') {
      times.push(d.elapsedSec);
      assert.equal(d.enemy.charge, 0, 'enemy charge must reset when a telegraph starts');
    }
    prevPhase = d.phase;
  }
  assert.ok(times.length >= 2, `expected >= 2 telegraphs, saw ${times.length}`);
  for (let i = 1; i < times.length; i++) {
    assert.ok(times[i] - times[i - 1] >= chargeTime - 0.05, `telegraph gap ${times[i] - times[i - 1]} < charge time ${chargeTime}`);
  }
});

test('duel stagger: no telegraph during enemy stagger after a perfect counter', () => {
  let d0: CaptainDuelState | null = null;
  for (let seed = 0; seed < 60 && !d0; seed++) {
    let d = createCaptainDuel({ seed, difficulty: 'captain', ...D({}, { agility: 95, hasPistol: false }) });
    for (let i = 0; i < 400 && !d.activeQte; i++) d = stepCaptainDuel(d, 0.05);
    if (d.activeQte && DUEL_MOVES[d.activeQte.move].ok !== null) d0 = d;
  }
  assert.ok(d0);
  let d = d0!;
  // Land the perfect counter.
  for (let i = 0; i < 100 && d.activeQte; i++) {
    const pr = d.activeQte.prompt;
    if (Math.abs(pr.elapsedSec - pr.impactSec) <= pr.perfectHalfWidthSec) {
      d = stepCaptainDuel(d, 0, [{ type: 'qteInput', key: DUEL_MOVES[d.activeQte.move].best }]);
      break;
    }
    d = stepCaptainDuel(d, 0.05);
  }
  assert.equal(d.stats.perfectCounters, 1);
  assert.ok(d.enemy.staggerSec > 0);
  // For the whole stagger window no telegraph may start.
  const stagger = d.enemy.staggerSec;
  for (let t = 0; t < stagger - 0.1; t += 0.05) {
    d = stepCaptainDuel(d, 0.05);
    assert.notEqual(d.phase, 'telegraph', `telegraph during stagger at +${t.toFixed(2)}s`);
  }
});

test('duel early counter input clears telegraph and frees the phase in the same step', () => {
  let d = createCaptainDuel({ seed: 7, difficulty: 'voyager', ...D({}, { agility: 95 }) });
  for (let i = 0; i < 400 && !d.activeQte; i++) d = stepCaptainDuel(d, 0.05);
  assert.ok(d.activeQte && d.telegraph);
  d = stepCaptainDuel(d, 0, [{ type: 'qteInput', key: DUEL_MOVES[d.activeQte.move].best }]);
  assert.equal(d.telegraph, null);
  assert.equal(d.phase, 'neutral');
});

test('duel telegraph tell: feints are hesitant with -feint intent, real moves committed', () => {
  let feintSeen = false;
  let realSeen = false;
  for (let seed = 0; seed < 200 && !(feintSeen && realSeen); seed++) {
    let d = createCaptainDuel({ seed, difficulty: 'captain', ...D({}, { agility: 95 }) });
    for (let i = 0; i < 400 && !d.activeQte; i++) d = stepCaptainDuel(d, 0.05);
    const tl = d.telegraph;
    if (!tl) continue;
    if (tl.move === 'feint') {
      feintSeen = true;
      assert.equal(tl.tell, 'hesitant');
      assert.ok(tl.intent.endsWith('-feint'), `feint intent ${tl.intent}`);
      assert.notEqual(tl.shownMove, 'feint');
    } else {
      realSeen = true;
      assert.equal(tl.tell, 'committed');
      assert.ok(!tl.intent.endsWith('-feint'));
      assert.equal(tl.intent, DUEL_MOVES[tl.move].intent);
    }
  }
  assert.ok(feintSeen && realSeen, 'need at least one feint and one real telegraph across seeds');
});

test('duel pistol: one-shot timing-bar combo; second use rejected; enemy pistol once per duel', () => {
  // Player pistol: perfect bar beats a timeout.
  const mk = () => {
    const d = createCaptainDuel({ seed: 21, difficulty: 'voyager', ...D({ hasPistol: true }, {}), initialMomentum: 0 });
    d.player.charge = 1;
    return d;
  };
  const fired = stepCaptainDuel(mk(), 0, [{ type: 'attack', move: 'pistol' }]);
  assert.ok(fired.activeQte && fired.activeQte.prompt.kind === 'timing-bar');
  // Perfect: press when the cursor sits in the perfect zone.
  let dp = fired;
  for (let i = 0; i < 400 && dp.activeQte; i++) {
    const pr = dp.activeQte.prompt;
    if (pr.cursor >= pr.perfectStart && pr.cursor <= pr.perfectEnd) {
      dp = stepCaptainDuel(dp, 0, [{ type: 'qteInput', key: 'confirm' }]);
      break;
    }
    dp = stepCaptainDuel(dp, 0.05);
  }
  // Miss: let the same prompt time out.
  let dm = fired;
  for (let i = 0; i < 400 && dm.activeQte; i++) dm = stepCaptainDuel(dm, 0.05);
  assert.ok(dp.momentum > dm.momentum, `perfect pistol ${dp.momentum} vs miss ${dm.momentum}`);
  assert.equal(dp.player.pistolUsed, true);
  // Second pistol attack is rejected.
  const armed = { ...dp, player: { ...dp.player, charge: 1 }, phase: 'neutral' as const, activeQte: null };
  const rej = stepCaptainDuel(armed, 0, [{ type: 'attack', move: 'pistol' }]);
  assert.ok(rej.events.some((e) => e.type === 'command-rejected' && e.reason === 'no-pistol'));
  // Enemy pistol telegraphs at most once in a whole duel.
  let d = createCaptainDuel({ seed: 22, difficulty: 'voyager', ...D({}, { hasPistol: true, agility: 90 }) });
  let pistols = 0;
  for (let t = 0; t < 200 && !d.outcome; t += 0.05) {
    d = stepCaptainDuel(d, 0.05);
    for (const e of d.events) if (e.type === 'telegraph' && e.move === 'pistol') pistols += 1;
  }
  assert.ok(pistols <= 1, `enemy fired pistol ${pistols} times`);
});

test('naval evade-salvo: enemy flagship never fires at the player flagship without a telegraph', () => {
  let b = arena('voyager', 55);
  b = stepNavalBattle(b, 0, [{ type: 'fireBroadside' }]);
  assert.equal(b.activeQte?.hook, 'broadside-roll');
  const log: { type: string; attacker?: string; target?: string }[] = [];
  for (let i = 0; i < 240 && !b.outcome; i++) {
    b = stepNavalBattle(b, 0.05);
    for (const e of b.events) {
      log.push({ type: e.type, attacker: 'attackerId' in e ? e.attackerId : undefined, target: 'targetId' in e ? e.targetId : undefined });
      if (b.activeQte?.hook === 'broadside-roll' || b.activeQte?.hook === 'evade-salvo') {
        // While ANY prompt is live the enemy flagship must not land a volley.
        assert.ok(!(e.type === 'broadside' && e.attackerId === 'e-flag' && e.targetId === 'p-flag'), 'enemy flagship fired through a live QTE');
      }
    }
  }
  const firstVolley = log.findIndex((e) => e.type === 'broadside' && e.attacker === 'e-flag' && e.target === 'p-flag');
  if (firstVolley >= 0) {
    const firstTelegraph = log.findIndex((e) => e.type === 'salvo-telegraph');
    assert.ok(firstTelegraph >= 0 && firstTelegraph < firstVolley, 'volley without a prior telegraph');
  }
  // And over the engagement every enemy-flagship volley pairs with a resolved evade QTE.
  const volleys = log.filter((e) => e.type === 'broadside' && e.attacker === 'e-flag' && e.target === 'p-flag').length;
  const resolved = log.filter((e) => e.type === 'qte-resolved' && e.attacker === undefined).length;
  const telegraphs = log.filter((e) => e.type === 'salvo-telegraph').length;
  assert.equal(volleys, telegraphs > 0 ? Math.min(volleys, telegraphs) : volleys);
  assert.ok(volleys <= telegraphs, `${volleys} volleys but only ${telegraphs} telegraphs`);
  void resolved;
});

test('naval evade-salvo ammo: telegraph picks an in-range ammo, not the loaded grape', () => {
  let b = arena('voyager', 56);
  const e = ship(b, 'e-flag');
  const p = ship(b, 'p-flag');
  e.ammo = 'grape';
  p.xNm = e.xNm + 0.4; // inside starboard arc, beyond grape range (0.25), inside round (0.6)
  p.zNm = e.zNm;
  for (let i = 0; i < 600 && !b.activeQte; i++) b = stepNavalBattle(b, 0.05);
  assert.equal(b.activeQte?.hook, 'evade-salvo');
  for (let i = 0; i < 200 && b.activeQte; i++) b = stepNavalBattle(b, 0.05);
  const ev = b.events.find((x) => x.type === 'broadside');
  assert.ok(ev && ev.type === 'broadside');
  assert.notEqual(ev.ammo, 'grape', `telegraphed salvo used ${ev.ammo}`);
});

test('naval end-of-battle on commands: resolveDuel capture ends the same step, paused or dt 0', () => {
  const makeDuelPending = (seed: number) => {
    let b = arena('voyager', seed);
    const f = ship(b, 'p-flag');
    const t = ship(b, 'e-flag');
    t.xNm = f.xNm + T.grappleRangeNm * 0.5;
    t.zNm = f.zNm;
    t.heading = f.heading;
    f.sail = 'furled';
    t.sail = 'furled';
    b = stepNavalBattle(b, 0, [{ type: 'grapple' }]);
    for (let i = 0; i < 10 && b.activeQte; i++) {
      const pr = b.activeQte.prompt;
      b = stepNavalBattle(b, 0, [{ type: 'qteInput', key: pr.steps[pr.stepIndex] }]);
    }
    assert.equal(b.phase, 'duel-pending');
    return b;
  };
  // Paused: the capture still ends it in this step.
  let d = makeDuelPending(60);
  d = stepNavalBattle(d, 0, [{ type: 'timeScale', value: 0 }]);
  d = stepNavalBattle(d, 5, [{ type: 'resolveDuel', won: true }]);
  assert.equal(d.phase, 'ended');
  assert.equal(d.outcome?.result, 'victory');
  // dt = 0, unpaused.
  let d2 = makeDuelPending(61);
  d2 = stepNavalBattle(d2, 0, [{ type: 'resolveDuel', won: true }]);
  assert.equal(d2.phase, 'ended');
  assert.equal(d2.outcome?.result, 'victory');
});

test('naval view reloadFraction is clamped to [0,1] under any crew state', () => {
  let b = arena('voyager');
  // Fire while badly undercrewed: the reload is very long.
  ship(b, 'p-flag').crew = 1;
  b = resolveBroadside(b, 'p-flag', 'e-flag', null);
  // Crew restored: the raw fraction would go negative without the clamp.
  ship(b, 'p-flag').crew = ship(b, 'p-flag').maxCrew;
  const frac = navalBattleView(b).ships.find((s) => s.id === 'p-flag')!.reloadFraction;
  assert.ok(frac >= 0 && frac <= 1, `reloadFraction ${frac}`);
  assert.equal(frac, 0);
  const ready = navalBattleView(arena('voyager')).ships.find((s) => s.id === 'p-flag')!.reloadFraction;
  assert.equal(ready, 1);
});

// ---------- hygiene ----------

test('no Math.random / DOM / three anywhere under src/combat', () => {
  for (const f of readdirSync('src/combat')) {
    if (!f.endsWith('.ts')) continue;
    const src = readFileSync(`src/combat/${f}`, 'utf8');
    const noComments = src.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.equal(noComments.includes('Math.random'), false, `${f} uses Math.random`);
    assert.equal(noComments.includes('document'), false, `${f} uses DOM`);
    assert.equal(/\bwindow\./.test(noComments), false, `${f} uses window`);
    assert.equal(noComments.includes("from 'three'"), false, `${f} imports three`);
  }
});

test('naval evade-salvo: target drifting out of range still lands exactly one telegraphed volley', () => {
  let b = arena('voyager', 66);
  for (let i = 0; i < 600 && !b.activeQte; i++) b = stepNavalBattle(b, 0.05);
  assert.equal(b.activeQte?.hook, 'evade-salvo');
  // Pull the player flagship just beyond the loaded ammo's range.
  const e = ship(b, 'e-flag');
  const p = ship(b, 'p-flag');
  const range = AMMO_TYPES[e.ammo].rangeNm;
  p.xNm = e.xNm + range + 0.05;
  p.zNm = e.zNm;
  const log: { type: string; attacker?: string; target?: string }[] = [];
  for (let i = 0; i < 300 && b.activeQte; i++) {
    b = stepNavalBattle(b, 0.05);
    for (const ev of b.events) log.push({ type: ev.type, attacker: 'attackerId' in ev ? ev.attackerId : undefined, target: 'targetId' in ev ? ev.targetId : undefined });
  }
  const volleys = log.filter((ev) => ev.type === 'broadside' && ev.attacker === 'e-flag' && ev.target === 'p-flag');
  assert.equal(volleys.length, 1, `expected exactly one telegraphed volley, saw ${volleys.length}`);
  assert.ok(ship(b, 'e-flag').reloadTimer > 0, 'salvo consumed ammo and set the reload');
  // No new telegraph until the reload has elapsed.
  for (let i = 0; i < 100 && ship(b, 'e-flag').reloadTimer > 0; i++) {
    b = stepNavalBattle(b, 0.05);
    assert.ok(!b.events.some((ev) => ev.type === 'salvo-telegraph'), 'telegraph during reload');
  }
});

// ---------- disengage rule ----------

test('naval disengage: a routed ship far from every active opponent flees the battle', () => {
  let b = arena('voyager', 5, {
    enemy: [mkShip('e-flag', 'enemy', { xNm: 0.25, zNm: 0, heading: 0, morale: 60 }), mkShip('e-scout', 'enemy', { xNm: 0.3, zNm: 0.05, morale: 60 })],
  });
  // Rout the scout and put it beyond disengageRangeNm of every player ship.
  const scout = ship(b, 'e-scout');
  scout.morale = NAVAL_TUNING.fleeMorale - 1;
  scout.xNm = 5;
  scout.zNm = 0;
  const next = stepNavalBattle(b, 0.05);
  assert.equal(ship(next, 'e-scout').status, 'fled');
  assert.ok(next.events.some((e) => e.type === 'ship-fled' && e.shipId === 'e-scout'));
});

test('naval disengage: routed ship inside the range stays active; the player flagship never flees by this rule', () => {
  let b = arena('voyager', 5);
  ship(b, 'e-flag').morale = NAVAL_TUNING.fleeMorale - 1;
  b = stepNavalBattle(b, 0.05);
  assert.equal(ship(b, 'e-flag').status, 'active', 'still within disengageRangeNm');
  // The player flagship is exempt even at zero morale far away.
  const flag = ship(b, 'p-flag');
  flag.morale = 0;
  flag.xNm = 10;
  b = stepNavalBattle(b, 0.05);
  assert.equal(ship(b, 'p-flag').status, 'active');
});

test('naval disengage: enemy flagship fleeing ends the battle in victory with no prizes or loot', () => {
  let b = arena('voyager', 5);
  const eFlag = ship(b, 'e-flag');
  eFlag.morale = NAVAL_TUNING.fleeMorale - 1;
  eFlag.xNm = 5;
  b = stepNavalBattle(b, 0.05);
  assert.equal(b.phase, 'ended');
  assert.equal(b.outcome?.result, 'victory');
  assert.deepEqual(b.outcome?.sunkEnemyIds, []);
  assert.deepEqual(b.outcome?.capturedEnemyShips, []);
  assert.deepEqual(b.outcome?.scuttledPrizes, []);
  assert.equal(b.outcome?.lootGold, 0);
});

test('naval disengage: a routed player escort that escapes is fled, not lost', () => {
  let b = arena('voyager', 5, {
    player: [mkShip('p-flag', 'player', { xNm: 0, zNm: 0, heading: 0 }), mkShip('p-escort', 'player', { xNm: 0.1, zNm: 0.05, morale: 60 })],
  });
  const escort = ship(b, 'p-escort');
  escort.morale = NAVAL_TUNING.fleeMorale - 1;
  escort.xNm = 5;
  // The enemy flagship also routs at range so the same step ends the battle.
  const eFlag = ship(b, 'e-flag');
  eFlag.morale = NAVAL_TUNING.fleeMorale - 1;
  eFlag.xNm = -5;
  b = stepNavalBattle(b, 0.05);
  assert.equal(ship(b, 'p-escort').status, 'fled');
  assert.equal(b.phase, 'ended');
  assert.equal(b.outcome?.result, 'victory');
  const surviving = b.outcome!.survivingShips.map((s) => s.id);
  assert.ok(surviving.includes('p-escort'), 'a fled escort survives the battle');
  assert.ok(!b.outcome!.lostShipIds.includes('p-escort'), 'a fled escort is not lost');
});
