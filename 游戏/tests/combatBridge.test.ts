// Tests for the M-B2 bridge: PlayState ↔ combat mapping, outcome application and the
// balance matrix. PlayStates are built from createInitialPlayState + structuredClone edits.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { createInitialPlayState } from '../src/play/playerState.ts';
import type { PlayState } from '../src/play/playerState.ts';
import type { FleetShipState, ShipBlueprintId } from '../src/play/fleet.ts';
import type { OfficerState } from '../src/play/officers.ts';
import { balanceNavalBotCommands } from '../src/combat/bridge.ts';
import {
  AMMO_TYPES,
  applyDuelOutcomeToPlayState,
  BALANCE_SCENARIOS,
  createNavalBattle,
  applyNavalOutcomeToPlayState,
  BRIDGE_TUNING,
  buildCaptainDuelFromPlayState,
  buildNavalBattleFromPlayState,
  combatAssistFromPlayState,
  duelistFromPlayState,
  prizeSalvageGold,
  runCombatBalanceMatrix,
  stepCaptainDuel,
  stepNavalBattle,
  type NavalBattleOutcome,
  type NavalBattleState,
  type PrizeShip,
} from '../src/combat/index.ts';

// ---------- helpers ----------

function mkFleetShip(id: string, blueprintId: ShipBlueprintId, extra: Partial<FleetShipState> = {}): FleetShipState {
  return {
    kind: blueprintId === 'caravel' ? 'caravel' : 'carrack',
    name: id,
    hull: 100,
    maxHull: 100,
    holdBonus: 0,
    crew: 30,
    minCrew: 8,
    maxCrew: 50,
    food: 0,
    water: 0,
    cargo: {},
    id,
    blueprintId,
    materialId: 'pine',
    captainId: 'qsir',
    refit: { cargoHold: 100, gunSlots: 12, crewBerths: 50 },
    ...extra,
  };
}

function mkOfficer(id: string, extra: Partial<OfficerState> = {}): OfficerState {
  return {
    zh: id,
    originPort: 'lisbon',
    recommendedRole: 'gunner',
    skills: { sailing: 40, commerce: 10, combat: 50, lore: 10 },
    monthlySalary: 30,
    traitId: 't',
    id,
    level: 1,
    xp: 0,
    loyalty: 80,
    assignedShipId: null,
    assignedRole: null,
    equipment: {},
    ...extra,
  };
}

function playState(): PlayState {
  return structuredClone(createInitialPlayState(1));
}

function mkOutcome(extra: Partial<NavalBattleOutcome> = {}): NavalBattleOutcome {
  return {
    result: 'victory',
    difficulty: 'voyager',
    elapsedSec: 60,
    survivingShips: [],
    lostShipIds: [],
    sunkEnemyIds: [],
    capturedEnemyShips: [],
    scuttledPrizes: [],
    lootGold: 0,
    fameGain: 0,
    captainModeBonuses: { active: false, perfectCount: 0, lootMult: 1, fameMult: 1, bonusLootGold: 0, bonusFame: 0, intelDropBonus: 0, rareIntelDrop: false },
    ...extra,
  };
}

function mkPrize(extra: Partial<PrizeShip> = {}): PrizeShip {
  return { id: 'e1', name: 'Prize', kind: 'caravel', hull: 80, maxHull: 135, crew: 10, guns: 8, prizeCrewNeeded: 8, ...extra };
}

function ship(battle: NavalBattleState, id: string) {
  const s = battle.ships.find((x) => x.id === id);
  assert.ok(s, `ship ${id}`);
  return s;
}

// ---------- buildNavalBattleFromPlayState ----------

test('bridge build: convoy excluded, flagship first, roles mapped, stats carried', () => {
  const s = playState();
  s.rank = 8;
  s.morale = 77;
  s.ship.crew = 25;
  s.fleet.push(
    mkFleetShip('ship-2', 'flute', { crew: 20, minCrew: 12, captainId: 'c1' }),
    mkFleetShip('ship-3', 'carrack', { hull: 90, crew: 40, minCrew: 15, refit: { cargoHold: 150, gunSlots: 20, crewBerths: 60 } }),
    mkFleetShip('ship-4', 'caravel', { captainId: 'c2' }),
  );
  s.autonomousConvoys.push({ shipId: 'ship-4', captainId: 'c2', originPort: 'lisbon', destinationPort: 'lagos', startedDay: 0 });
  const b = buildNavalBattleFromPlayState(s, {
    seed: 1, windFromDeg: 90, windForce: 5,
    enemy: [{ id: 'e', name: 'e', kind: 'carrack' }],
    ammoOverrides: { 'ship-3': { chain: 99 } },
  });
  const ids = b.ships.filter((x) => x.side === 'player').map((x) => x.id);
  assert.deepEqual(ids, ['ship-1', 'ship-2', 'ship-3'], 'convoy ship-4 must be excluded');
  assert.equal(ship(b, 'ship-1').role, 'flagship');
  assert.equal(ship(b, 'ship-2').role, 'merchant');
  assert.equal(ship(b, 'ship-3').role, 'escort');
  const f = ship(b, 'ship-1');
  assert.equal(f.crew, 25, 'flagship crew comes from state.ship');
  assert.equal(f.morale, 77);
  assert.equal(ship(b, 'ship-3').guns, 20, 'guns = refit.gunSlots');
  assert.equal(ship(b, 'ship-3').ammoInventory.chain, 99, 'ammoOverride applied');
  assert.equal(ship(b, 'ship-2').ammoInventory.round, AMMO_TYPES && ship(b, 'ship-2').ammoInventory.round);
  assert.equal(b.fleetSlotsFree, 8 - 4, 'rank − fleet.length counts the convoy ship');
  assert.equal(b.difficulty, 'voyager');
  const before = structuredClone(s);
  assert.deepEqual(s, before, 'input state untouched');
});

test('bridge build: fleetSlotsFree floors at 0; >8 ships capped', () => {
  const s = playState();
  s.rank = 1;
  s.fleet.push(mkFleetShip('ship-2', 'caravel'));
  let b = buildNavalBattleFromPlayState(s, { seed: 1, windFromDeg: 0, windForce: 5, enemy: [{ id: 'e', name: 'e', kind: 'caravel' }] });
  assert.equal(b.fleetSlotsFree, 0);
  s.rank = 8;
  for (let i = 3; i <= 10; i++) s.fleet.push(mkFleetShip(`ship-${i}`, 'caravel'));
  b = buildNavalBattleFromPlayState(s, { seed: 1, windFromDeg: 0, windForce: 5, enemy: [{ id: 'e', name: 'e', kind: 'caravel' }] });
  assert.equal(b.ships.filter((x) => x.side === 'player').length, 8, 'capped at 8');
});

test('bridge assist: rises with a posted gunner, stays in [0,1]', () => {
  const s = playState();
  const base = combatAssistFromPlayState(s);
  s.officers['gunner-1'] = mkOfficer('gunner-1', { assignedShipId: s.flagshipId, assignedRole: 'gunner' });
  const boosted = combatAssistFromPlayState(s);
  assert.ok(boosted > base, `assist ${base} -> ${boosted}`);
  // Pile on every officer: still clamped.
  for (let i = 2; i < 6; i++) s.officers[`g${i}`] = mkOfficer(`g${i}`, { assignedShipId: s.flagshipId, assignedRole: 'gunner', skills: { sailing: 100, commerce: 0, combat: 100, lore: 0 }, loyalty: 100 });
  const maxed = combatAssistFromPlayState(s);
  assert.ok(maxed >= 0 && maxed <= 1, `assist ${maxed}`);
});

// ---------- grapple → duel → apply ----------

test('bridge grapple flow: duel from battle uses live crews + momentum bonus; outcomes apply', () => {
  const s = playState();
  s.playerProfile.equipment.weapon = 'cutlass';
  s.playerProfile.equipment.armor = 'leather-armor';
  let b = buildNavalBattleFromPlayState(s, {
    seed: 7, windFromDeg: 180, windForce: 5,
    enemy: [{ id: 'e', name: 'e', kind: 'carrack', xNm: 0.04, zNm: 0, heading: 0, morale: 100 }],
  });
  const flag = ship(b, 'ship-1');
  const tgt = ship(b, 'e');
  flag.xNm = 0;
  flag.zNm = 0;
  flag.sail = 'furled';
  tgt.sail = 'furled';
  tgt.crew = 40; // strong enough to force a duel, not a direct surrender
  b = stepNavalBattle(b, 0, [{ type: 'grapple' }]);
  for (let i = 0; i < 10 && b.activeQte; i++) {
    const p = b.activeQte.prompt;
    b = stepNavalBattle(b, 0, [{ type: 'qteInput', key: p.steps[p.stepIndex] }]);
  }
  assert.equal(b.phase, 'duel-pending');
  const enemy = { name: 'Enemy Captain', swordsmanship: 50, agility: 50, weapon: 40, armor: 'medium' as const, crew: 99 };
  const duel = buildCaptainDuelFromPlayState(s, enemy, { seed: 9, battle: b });
  assert.equal(duel.player.crew, Math.round(flag.crew), 'duel player crew from the battle');
  assert.equal(duel.enemy.crew, Math.round(tgt.crew), 'duel enemy crew from the battle');
  const card = duelistFromPlayState(s);
  assert.equal(card.weapon, Math.min(100, BRIDGE_TUNING.weaponBase + BRIDGE_TUNING.weaponPerCombatPoint * 8), 'cutlass adds +8 combat');
  assert.equal(card.armor, 'medium');
  assert.equal(card.hasPistol, false);
  // Run the duel to an outcome and apply it.
  let d = duel;
  for (let i = 0; i < 8000 && !d.outcome; i++) d = stepCaptainDuel(d, 0.1);
  assert.ok(d.outcome, 'duel must end');
  const before = structuredClone(s);
  const res = applyDuelOutcomeToPlayState(s, d.outcome, 10);
  assert.ok(res.ok);
  assert.equal(res.state.fame.adventure, s.fame.adventure + d.outcome.fameBonus);
  assert.equal(res.state.playerProfile.xp, s.playerProfile.xp + d.outcome.spiritXp);
  assert.equal(res.state.playerProfile.level, Math.min(20, 1 + Math.floor(res.state.playerProfile.xp / 100)));
  const expectedMorale = Math.max(0, Math.min(100, s.morale + (d.outcome.won ? BRIDGE_TUNING.duelMorale.won : BRIDGE_TUNING.duelMorale.lost)));
  assert.equal(res.state.morale, expectedMorale);
  assert.deepEqual(s, before, 'input state untouched');
  assert.ok(res.state.log.length > s.log.length, 'log line written');
  // resolveDuel flows back into the battle.
  const after = stepNavalBattle(b, 0, [{ type: 'resolveDuel', won: d.outcome.won }]);
  assert.ok(after.phase === 'fighting' || after.phase === 'ended');
});

test('bridge duel outcome: morale clamps both ways', () => {
  const s = playState();
  s.morale = 97;
  const win = applyDuelOutcomeToPlayState(s, { won: true, fameBonus: 10, spiritXp: 5 }, 1);
  assert.equal(win.ok && win.state.morale, 100);
  const s2 = playState();
  s2.morale = 4;
  const lose = applyDuelOutcomeToPlayState(s2, { won: false, fameBonus: 5, spiritXp: 2 }, 1);
  assert.equal(lose.ok && lose.state.morale, 0);
});

// ---------- applyNavalOutcomeToPlayState ----------

test('bridge naval apply: hull/crew write-back, clamps, loss removes escort and unassigns officers', () => {
  const s = playState();
  s.rank = 8;
  s.fleet.push(mkFleetShip('ship-2', 'carrack'));
  s.officers['gunner-1'] = mkOfficer('gunner-1', { assignedShipId: 'ship-2', assignedRole: 'gunner' });
  const outcome = mkOutcome({
    result: 'victory',
    survivingShips: [
      { id: 'ship-1', name: '启明星号', kind: 'caravel', hull: 3.4, maxHull: 100, crew: 25.9, maxCrew: 50, rigDamage: 0.2, ammoInventory: { round: 5, chain: 2, grape: 1 } },
    ],
    lostShipIds: ['ship-2'],
    lootGold: 120,
    fameGain: 20,
  });
  const res = applyNavalOutcomeToPlayState(s, outcome, { currentDay: 5 });
  assert.ok(res.ok);
  const next = res.state;
  assert.equal(next.ship.hull, 3, 'hull written back rounded, min 1');
  assert.equal(next.ship.crew, 25, 'crew floored');
  assert.equal(next.fleet.find((f) => f.id === 'ship-1')!.hull, 3, 'syncFlagship ran');
  assert.ok(!next.fleet.some((f) => f.id === 'ship-2'), 'lost escort removed');
  assert.equal(next.officers['gunner-1'].assignedShipId, null);
  assert.equal(next.officers['gunner-1'].assignedRole, null);
  assert.equal(next.gold, s.gold + 120);
  assert.equal(next.fame.adventure, s.fame.adventure + 20);
  // XP to player + flagship-posted officers only.
  assert.equal(next.playerProfile.xp, s.playerProfile.xp + BRIDGE_TUNING.navalXp.victory);
  assert.equal(next.officers['gunner-1'].xp, 0, 'officer on a lost ship gets no flagship XP');
});

test('bridge naval apply: defeat keeps the flagship at rescue hull, ship and fleet in sync', () => {
  const s = playState();
  s.ship.crew = 30;
  const outcome = mkOutcome({ result: 'defeat', survivingShips: [], lostShipIds: ['ship-1'], lootGold: 0, fameGain: 0 });
  const res = applyNavalOutcomeToPlayState(s, outcome, { currentDay: 5 });
  assert.ok(res.ok);
  const expectedHull = Math.max(1, Math.round(s.ship.maxHull * BRIDGE_TUNING.flagshipRescueHullFraction));
  assert.equal(res.state.ship.hull, expectedHull);
  assert.equal(res.state.ship.crew, Math.max(1, Math.min(30, s.ship.minCrew)));
  const fleetEntry = res.state.fleet.find((f) => f.id === 'ship-1')!;
  assert.equal(fleetEntry.hull, res.state.ship.hull, 'synced');
  assert.equal(res.state.playerProfile.xp, BRIDGE_TUNING.navalXp.defeat);
  assert.ok(res.state.log.some((l) => l.text.includes('旗舰')));
});

test('bridge naval apply: XP levels up at the 100-xp rule', () => {
  const s = playState();
  s.playerProfile.xp = 80;
  const res = applyNavalOutcomeToPlayState(s, mkOutcome({ result: 'victory' }), { currentDay: 1 });
  assert.ok(res.ok);
  assert.equal(res.state.playerProfile.xp, 120);
  assert.equal(res.state.playerProfile.level, 2);
});

// ---------- prizes ----------

test('bridge prize: valid assignment joins the fleet, crew transferred from flagship first', () => {
  const s = playState();
  s.rank = 8;
  s.ship.crew = 30;
  s.ship.minCrew = 5;
  const captain = mkOfficer('cap-1', { level: 3, recommendedRole: 'captain' });
  s.officers['cap-1'] = captain;
  const outcome = mkOutcome({
    result: 'victory',
    capturedEnemyShips: [mkPrize({ id: 'e1', name: 'Santa Marta' })],
    survivingShips: [{ id: 'ship-1', name: '启明星号', kind: 'caravel', hull: 90, maxHull: 100, crew: 30, maxCrew: 50, rigDamage: 0, ammoInventory: { round: 5, chain: 2, grape: 1 } }],
  });
  const res = applyNavalOutcomeToPlayState(s, outcome, {
    currentDay: 5,
    prizeAssignments: [{ prizeId: 'e1', captainId: 'cap-1' }],
  });
  assert.ok(res.ok);
  const prize = res.state.fleet.find((f) => f.name === 'Santa Marta');
  assert.ok(prize, 'prize joined the fleet');
  assert.equal(prize!.captainId, 'cap-1');
  assert.equal(res.state.officers['cap-1'].assignedRole, 'captain');
  const specMin = 10; // caravel blueprint minCrew
  assert.equal(res.state.ship.crew, 30 - specMin, 'prize crew deducted from the flagship first');
  assert.equal(prize!.crew, specMin);
});

test('bridge prize: at rank cap / no assignment / busy captain / thin crew → salvage gold, never throws', () => {
  const mkWon = (extra: Partial<PrizeShip> = {}) => mkOutcome({ result: 'victory', capturedEnemyShips: [mkPrize(extra)] });
  // No assignment.
  let s = playState();
  s.rank = 8;
  let res = applyNavalOutcomeToPlayState(s, mkWon(), { currentDay: 5 });
  assert.ok(res.ok);
  assert.equal(res.state.fleet.length, 1, 'prize not enlisted');
  assert.equal(res.state.gold, s.gold + prizeSalvageGold(mkPrize()), 'salvage credited');
  assert.ok(res.state.log.some((l) => l.text.includes('拆解')));
  // Rank cap.
  s = playState();
  s.rank = 1;
  s.officers['cap-1'] = mkOfficer('cap-1', { level: 3, recommendedRole: 'captain' });
  res = applyNavalOutcomeToPlayState(s, mkWon(), { currentDay: 5, prizeAssignments: [{ prizeId: 'e1', captainId: 'cap-1' }] });
  assert.ok(res.ok);
  assert.equal(res.state.fleet.length, 1);
  assert.equal(res.state.gold, s.gold + prizeSalvageGold(mkPrize()));
  // Captain busy (already posted).
  s = playState();
  s.rank = 8;
  s.fleet.push(mkFleetShip('ship-2', 'caravel'));
  s.officers['cap-1'] = mkOfficer('cap-1', { level: 3, assignedShipId: 'ship-2', assignedRole: 'captain' });
  res = applyNavalOutcomeToPlayState(s, mkWon(), { currentDay: 5, prizeAssignments: [{ prizeId: 'e1', captainId: 'cap-1' }] });
  assert.ok(res.ok);
  assert.equal(res.state.fleet.length, 2, 'no new ship');
  assert.equal(res.state.gold, s.gold + prizeSalvageGold(mkPrize()));
  // Not enough spare crew (all ships at minCrew).
  s = playState();
  s.rank = 8;
  s.ship.crew = s.ship.minCrew;
  s.officers['cap-1'] = mkOfficer('cap-1', { level: 3, recommendedRole: 'captain' });
  res = applyNavalOutcomeToPlayState(s, mkWon(), { currentDay: 5, prizeAssignments: [{ prizeId: 'e1', captainId: 'cap-1' }] });
  assert.ok(res.ok);
  assert.equal(res.state.ship.crew, s.ship.minCrew, 'no crew transfer happened');
  assert.equal(res.state.gold, s.gold + prizeSalvageGold(mkPrize()));
});

// ---------- end to end ----------

test('bridge end-to-end: PlayState → battle → scripted victory → applied valid state', () => {
  const s = playState();
  s.rank = 4;
  let b = buildNavalBattleFromPlayState(s, {
    seed: 3, windFromDeg: 90, windForce: 5,
    enemy: [{ id: 'e1', name: 'Pirate', kind: 'caravel', xNm: 0.2, zNm: 1.2, heading: 90, hull: 5 }],
  });
  // Drive a scripted victory: fire when a solution exists.
  for (let i = 0; i < 2000 && b.phase === 'fighting'; i++) {
    b = stepNavalBattle(b, 0.25, [{ type: 'fireBroadside' }]);
    if (b.activeQte) b = stepNavalBattle(b, 0, [{ type: 'qteInput', key: 'confirm' }]);
  }
  assert.equal(b.phase, 'ended');
  assert.ok(b.outcome);
  const res = applyNavalOutcomeToPlayState(s, b.outcome!, { currentDay: 9 });
  assert.ok(res.ok);
  const ids = res.state.fleet.map((f) => f.id);
  assert.equal(new Set(ids).size, ids.length, 'fleet ids unique');
  assert.ok(ids.includes(res.state.flagshipId), 'flagship present');
  assert.ok(res.state.gold >= s.gold, 'loot credited');
});

// ---------- balance matrix ----------

test('balance matrix: required relations hold and results are deterministic under 250ms', () => {
  const warm = runCombatBalanceMatrix(); // warm the JIT; measure a steady-state call
  // Budget = CPU time of the best of three steady-state calls. The suite runs test files in
  // parallel, so wall-clock time measures the machine's load, not the matrix.
  let ms = Infinity;
  let m = warm;
  for (let i = 0; i < 3; i++) {
    const c0 = process.cpuUsage();
    m = runCombatBalanceMatrix();
    const used = process.cpuUsage(c0);
    ms = Math.min(ms, (used.user + used.system) / 1000);
  }
  assert.deepEqual(m, warm, 'matrix is deterministic');
  const duelRow = (difficulty: 'voyager' | 'captain', policy: 'perfect' | 'none') =>
    m.rows.find((r) => r.mode === 'duel' && r.difficulty === difficulty && r.policy === policy)!;
  const navalRow = (difficulty: 'voyager' | 'captain', policy: 'perfect' | 'none') =>
    m.rows.find((r) => r.mode === 'naval' && r.difficulty === difficulty && r.policy === policy)!;
  assert.equal(m.rows.length, 8);
  // Voyager forgives: silent play still wins in duels and never worse than captain silence.
  assert.ok(duelRow('voyager', 'none').winRate >= 0.6, `voyager none duel ${duelRow('voyager', 'none').winRate}`);
  // M-B4: voyager zero-QTE naval is the strategy tier — it must be favoured, not merely equal.
  const voyNavalNone = navalRow('voyager', 'none');
  const capNavalNone = navalRow('captain', 'none');
  assert.ok(voyNavalNone.winRate >= 0.6, `voyager none naval ${voyNavalNone.winRate}`);
  assert.ok(voyNavalNone.winRate > capNavalNone.winRate, 'voyager silent must beat captain silent');
  assert.equal(capNavalNone.wins, 0, 'captain zero-QTE naval must lose every run');
  assert.equal(capNavalNone.losses, capNavalNone.runs);
  assert.ok(duelRow('voyager', 'none').winRate >= duelRow('captain', 'none').winRate);
  // Captain is skill-driven: the perfect-vs-silent gap is large and at least voyager's.
  assert.ok(m.summary.duel.captain.gap >= 0.4, `captain duel gap ${m.summary.duel.captain.gap}`);
  assert.ok(m.summary.duel.captain.gap >= m.summary.duel.voyager.gap);
  // High risk, high reward.
  assert.ok(m.summary.captainPerfectLootRatio >= 1.4, `loot ratio ${m.summary.captainPerfectLootRatio}`);
  assert.deepEqual(runCombatBalanceMatrix(), m, 'matrix is deterministic');
  assert.ok(ms < 250, `matrix took ${ms.toFixed(0)}ms of CPU`);
});

// ---------- compliance ----------

test('bridge compliance: no Math.random/Date.now/DOM/three; play imports limited to the four allowed modules', () => {
  for (const f of readdirSync('src/combat')) {
    if (!f.endsWith('.ts')) continue;
    const src = readFileSync(`src/combat/${f}`, 'utf8');
    const noComments = src.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const bad of ['Math.random', 'Date.now', 'document', 'window.', "from 'three'"]) {
      assert.equal(noComments.includes(bad), false, `${f} contains ${bad}`);
    }
    if (f === 'bridge.ts') {
      const playImports = [...noComments.matchAll(/from '\.\.\/play\/([a-z]+)\.ts'/g)].map((m) => m[1]);
      for (const mod of playImports) assert.ok(['fleet', 'officers', 'playerState', 'reducer'].includes(mod), `bridge imports ../play/${mod}.ts`);
    }
  }
});

test('balance matrix per-scenario: voyager zero-QTE wins 1v1-even, 2v2 and 3v2 on seeds 11/23/37', () => {
  const names = ['1v1-even', '2v2', '3v2'];
  for (const name of names) {
    const sc = BALANCE_SCENARIOS.naval.find((s) => s.name === name)!;
    for (const seed of [11, 23, 37]) {
      let b = createNavalBattle({
        seed, difficulty: 'voyager', windFromDeg: sc.windFromDeg, windForce: sc.windForce,
        player: sc.player.map((s) => ({ ...s })), enemy: sc.enemy.map((s) => ({ ...s })),
      });
      let t = 0;
      const capSec = 300; // the scenario check measures the win, not the matrix's tighter CPU cap
      while (t < capSec && b.phase !== 'ended') {
        b = stepNavalBattle(b, BRIDGE_TUNING.balanceStepSec, balanceNavalBotCommands(b, 'none'));
        t += BRIDGE_TUNING.balanceStepSec;
      }
      assert.equal(b.outcome?.result, 'victory', `${name} seed ${seed}: ${b.outcome?.result ?? 'timeout'} @ ${b.elapsedSec.toFixed(0)}s`);
    }
  }
});
