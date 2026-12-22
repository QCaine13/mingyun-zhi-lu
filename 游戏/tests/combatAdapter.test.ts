// Tests for the M-B3 encounter adapter (AiFleet → scaled enemy force → battle → settle)
// and the snapshot/replay contract. Uses the real fleet network via loadWorld.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { loadWorld } from '../tools/world/load.ts';
import { createAiFleetSimulation, inspectAiFleet, type AiFleetState } from '../src/sail/aiFleets.ts';
import { clockFrom, type Clock } from '../src/sail/calendar.ts';
import type { SeaEncounterOffer } from '../src/sail/encounters.ts';
import { createInitialPlayState } from '../src/play/playerState.ts';
import type { PlayState } from '../src/play/playerState.ts';
import type { FleetShipState, ShipBlueprintId } from '../src/play/fleet.ts';
import { runCombatBalanceMatrix } from '../src/combat/bridge.ts';
import { applyEncounterRewardMultiplier, ENCOUNTER_TIER_SCENARIOS, runEncounterTierMatrix } from '../src/combat/encounterAdapter.ts';
import {
  ADAPTER_TUNING,
  appendReplayStep,
  buildEnemyForceFromAiFleet,
  computeFleetCombatRating,
  computeScalingTier,
  createBattleFromSeaEncounter,
  createCaptainDuel,
  createDuelReplayLog,
  createNavalReplayLog,
  navalBattleView,
  replayCaptainDuel,
  replayNavalBattle,
  restoreCaptainDuel,
  restoreNavalBattle,
  serializeCaptainDuel,
  serializeNavalBattle,
  settleEncounterBattleOnAiFleets,
  stepCaptainDuel,
  stepNavalBattle,
  type NavalBattleOutcome,
  type NavalCommand,
  type NavalReplayLog,
} from '../src/combat/index.ts';

const { world } = loadWorld();
const clock: Clock = clockFrom({ year: 1550, month: 3, day: 15, hour: 6 });
const sim = createAiFleetSimulation(world, { seed: 42, startClock: clock });
const fleet = (id: string): AiFleetState => {
  const f = sim.fleets.find((x) => x.id === id);
  assert.ok(f, `fleet ${id}`);
  return f;
};

// ---------- helpers ----------

function mkShip(id: string, blueprintId: ShipBlueprintId = 'carrack', extra: Partial<FleetShipState> = {}): FleetShipState {
  return {
    kind: blueprintId === 'caravel' ? 'caravel' : 'carrack',
    name: id, hull: 140, maxHull: 140, holdBonus: 0,
    crew: 40, minCrew: 12, maxCrew: 60, food: 0, water: 0, cargo: {},
    id, blueprintId, materialId: 'pine', captainId: 'qsir',
    refit: { cargoHold: 100, gunSlots: 16, crewBerths: 60 },
    ...extra,
  };
}

function playState(ships = 0, rank = 1): PlayState {
  const s = structuredClone(createInitialPlayState(1));
  s.rank = rank as PlayState['rank'];
  for (let i = 0; i < ships; i++) s.fleet.push(mkShip(`ship-${i + 2}`));
  return s;
}

function mkOutcome(extra: Partial<NavalBattleOutcome> = {}): NavalBattleOutcome {
  return {
    result: 'victory', difficulty: 'voyager', elapsedSec: 60,
    survivingShips: [], lostShipIds: [], sunkEnemyIds: [],
    capturedEnemyShips: [], scuttledPrizes: [], lootGold: 0, fameGain: 0,
    captainModeBonuses: { active: false, perfectCount: 0, lootMult: 1, fameMult: 1, bonusLootGold: 0, bonusFame: 0, intelDropBonus: 0, rareIntelDrop: false },
    ...extra,
  };
}

/** Perfect-QTE bot: close, keep broadside arc, fire on solution, perfect every prompt. */
function botCommands(b: ReturnType<typeof createBattleFromSeaEncounter>['battle']): NavalCommand[] {
  const cmds: NavalCommand[] = [];
  const aq = b.activeQte;
  if (aq) {
    const p = aq.prompt;
    if (aq.hook === 'broadside-roll' && p.cursor >= p.perfectStart && p.cursor <= p.perfectEnd) cmds.push({ type: 'qteInput', key: 'confirm' });
    if (aq.hook === 'evade-salvo' && Math.abs(p.elapsedSec - p.impactSec) <= p.perfectHalfWidthSec) cmds.push({ type: 'qteInput', key: 'left' });
    if (aq.hook === 'grapple-hook' && p.steps.length) cmds.push({ type: 'qteInput', key: p.steps[p.stepIndex] });
    return cmds;
  }
  const view = navalBattleView(b);
  if (view.fireSolution) { cmds.push({ type: 'fireBroadside' }); return cmds; }
  const flag = b.ships.find((x) => x.id === b.playerFlagshipId)!;
  const enemies = b.ships.filter((x) => x.side === 'enemy' && x.status === 'active');
  if (!enemies.length) return cmds;
  const tgt = enemies[0];
  const dx = tgt.xNm - flag.xNm;
  const dz = tgt.zNm - flag.zNm;
  const dist = Math.hypot(dx, dz);
  const bearing = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
  cmds.push({ type: 'steer', heading: dist > 0.4 ? bearing : (bearing + 90) % 360 });
  cmds.push({ type: 'sail', sail: 'full' });
  return cmds;
}

/** Same bot but never answers a QTE (all prompts resolve on their own). */
function silentCommands(b: ReturnType<typeof createBattleFromSeaEncounter>['battle']): NavalCommand[] {
  if (b.activeQte) return [];
  return botCommands(b);
}

type Battle = ReturnType<typeof createBattleFromSeaEncounter>['battle'];

/** 'good'-only bot: confirm inside green but outside perfect; evade answered in the good window. */
function goodCommands(b: Battle): NavalCommand[] {
  const cmds: NavalCommand[] = [];
  const aq = b.activeQte;
  if (aq) {
    const p = aq.prompt;
    if (aq.hook === 'broadside-roll' && p.cursor >= p.greenStart && p.cursor <= p.greenEnd
      && !(p.cursor >= p.perfectStart && p.cursor <= p.perfectEnd)) cmds.push({ type: 'qteInput', key: 'confirm' });
    if (aq.hook === 'evade-salvo' && Math.abs(p.elapsedSec - p.impactSec) <= p.goodHalfWidthSec
      && Math.abs(p.elapsedSec - p.impactSec) > p.perfectHalfWidthSec) cmds.push({ type: 'qteInput', key: 'left' });
    if (aq.hook === 'grapple-hook' && p.steps.length) cmds.push({ type: 'qteInput', key: p.steps[p.stepIndex] });
    return cmds;
  }
  return botCommands(b);
}

function runSkirmish(difficulty: 'voyager' | 'captain', seed: number, bot: (b: Battle) => NavalCommand[]) {
  const s = structuredClone(createInitialPlayState(1));
  s.difficulty = difficulty;
  let b = createBattleFromSeaEncounter({ playState: s, aiFleet: fleet('canary-corsairs'), windFromDeg: 90, windForce: 5, seed }).battle;
  let t = 0;
  while (t < 300 && b.phase === 'fighting') {
    b = stepNavalBattle(b, 0.25, bot(b));
    t += 0.25;
  }
  const flag = b.ships.find((x) => x.id === b.playerFlagshipId)!;
  return { result: b.outcome?.result ?? ('timeout' as const), elapsedSec: b.elapsedSec, hull: flag.hull, maxHull: flag.maxHull };
}

// ---------- rating ----------

test('rating: opening state is 1 ship / 4 guns / 100 hull / 14 crew; convoy ships excluded', () => {
  const s = playState();
  s.fleet.push(mkShip('ship-2', 'caravel'));
  s.autonomousConvoys.push({ shipId: 'ship-2', captainId: 'c', originPort: 'lisbon', destinationPort: 'lagos', startedDay: 0 });
  const r = computeFleetCombatRating(s);
  assert.deepEqual([r.shipCount, r.totalGuns, r.totalHull, r.totalCrew], [1, 4, 100, 14]);
  assert.equal(r.rating, Math.round(4 * ADAPTER_TUNING.gunWeight + 100 * ADAPTER_TUNING.hullWeight + 14 * ADAPTER_TUNING.crewWeight));
});

// ---------- growth curve ----------

test('growth: opening vs canary-corsairs is a 1-ship skirmish the player can actually win (both difficulties)', () => {
  const corsairs = fleet('canary-corsairs');
  for (const difficulty of ['voyager', 'captain'] as const) {
    const s = playState();
    s.difficulty = difficulty;
    const force = buildEnemyForceFromAiFleet(corsairs, s, { seed: 11 });
    assert.equal(force.scalingTier, 'skirmish');
    assert.equal(force.enemyShips.length, 1);
    const ship = force.enemyShips[0];
    assert.ok(ship.guns! >= 4 && ship.guns! <= 7, `guns ${ship.guns}`);
    assert.ok(ship.hull! >= 50 && ship.hull! <= 160, `hull ${ship.hull} in player range`);
    assert.ok(ship.crew! >= 6 && ship.crew! <= 40, `crew ${ship.crew}`);
    let b = createBattleFromSeaEncounter({ playState: s, aiFleet: corsairs, windFromDeg: 90, windForce: 5, seed: 11 }).battle;
    let t = 0;
    while (t < 240 && b.phase === 'fighting') {
      b = stepNavalBattle(b, 0.25, botCommands(b));
      t += 0.25;
    }
    assert.equal(b.outcome?.result, 'victory', `${difficulty} perfect bot must win the skirmish (t=${b.elapsedSec.toFixed(0)}s)`);
    // Same fight without answering QTEs: must not outperform perfect play.
    let s2 = createBattleFromSeaEncounter({ playState: s, aiFleet: corsairs, windFromDeg: 90, windForce: 5, seed: 11 }).battle;
    let t2 = 0;
    while (t2 < 240 && s2.phase === 'fighting') {
      s2 = stepNavalBattle(s2, 0.25, silentCommands(s2));
      t2 += 0.25;
    }
    const silentResult = s2.outcome?.result ?? 'timeout';
    assert.ok(silentResult !== 'victory' || s2.elapsedSec > b.elapsedSec, `${difficulty} silent bot ${silentResult}@${s2.elapsedSec.toFixed(0)}s vs perfect ${b.elapsedSec.toFixed(0)}s`);
    if (difficulty === 'voyager') console.log(`    no-QTE bot on voyager skirmish: ${silentResult} @ ${s2.elapsedSec.toFixed(0)}s`);
  }
});

test('growth: mid fleet → raider/squadron with mixed kinds; armada scales with player ships', () => {
  const mid = playState(3, 4); // 4 ships, rank 4
  const alboran = fleet('alboran-corsairs');
  const midForce = buildEnemyForceFromAiFleet(alboran, mid, { seed: 5 });
  assert.ok(['raider', 'squadron'].includes(midForce.scalingTier), midForce.scalingTier);
  assert.ok(midForce.enemyShips.length >= 2 && midForce.enemyShips.length <= 4);
  const kinds = new Set(midForce.enemyShips.map((x) => x.kind));
  if (midForce.enemyShips.length > 2) assert.ok(kinds.size === 2, 'caravel + carrack mix');
  assert.equal(midForce.enemyShips[0].role, 'flagship');

  const big = playState(7, 8); // 8 ships, rank 8
  const convoy = fleet('iberian-convoy');
  const armada = buildEnemyForceFromAiFleet(convoy, big, { seed: 5 });
  assert.equal(armada.scalingTier, 'armada');
  assert.ok(armada.enemyShips.length >= 5 && armada.enemyShips.length <= 8);
  const armadaGuns = armada.enemyShips.reduce((a, x) => a + (x.guns ?? 0), 0);
  const midGuns = midForce.enemyShips.reduce((a, x) => a + (x.guns ?? 0), 0);
  assert.ok(armadaGuns > midGuns, `armada ${armadaGuns} guns > mid ${midGuns}`);
  assert.equal(computeScalingTier(fleet('canary-corsairs'), big), 'squadron');
  assert.equal(computeScalingTier(fleet('crown-escort'), big), 'armada');
  // Sanity invariants across the network.
  for (const f of sim.fleets) {
    for (const s of [playState(), mid, big]) {
      const force = buildEnemyForceFromAiFleet(f, s, { seed: 7 });
      assert.ok(force.enemyShips.length >= 1 && force.enemyShips.length <= 8);
      const ids = new Set(force.enemyShips.map((x) => x.id));
      assert.equal(ids.size, force.enemyShips.length, 'unique ids');
      for (const ship of force.enemyShips) {
        for (const f2 of ['hull', 'maxHull', 'crew', 'maxCrew', 'minCrew', 'guns'] as const) {
          const v = ship[f2];
          assert.ok(typeof v === 'number' && Number.isFinite(v) && v > 0, `${ship.id}.${f2} = ${v}`);
        }
      }
      assert.ok(force.enemyCaptain.swordsmanship >= 5 && force.enemyCaptain.swordsmanship <= 100);
    }
  }
});

test('difficulty: captain is strictly meaner — more guns and a sharper captain; offer power shifts strength', () => {
  const corsairs = fleet('alboran-corsairs');
  const s = playState(3, 4);
  const voy = buildEnemyForceFromAiFleet(corsairs, s, { seed: 5, difficulty: 'voyager' });
  const cap = buildEnemyForceFromAiFleet(corsairs, s, { seed: 5, difficulty: 'captain' });
  const gunsOf = (f: typeof voy) => f.enemyShips.reduce((a, x) => a + (x.guns ?? 0), 0);
  assert.ok(gunsOf(cap) >= gunsOf(voy), 'captain guns >= voyager guns');
  assert.ok(cap.enemyCaptain.swordsmanship >= voy.enemyCaptain.swordsmanship, 'captain swordsmanship >= voyager');
  const offer: Extract<SeaEncounterOffer, { kind: 'pirate-ambush' }> = {
    kind: 'pirate-ambush', sourceId: 'x', priority: 0, fleetId: corsairs.id, distanceNm: 2,
    enemyShipCount: 3, enemyPowerScore: 120, rewardMultiplier: 1.5, canOutrun: false, recommendedAction: 'engage',
  };
  const boosted = buildEnemyForceFromAiFleet(corsairs, s, { seed: 5, encounterOffer: offer });
  assert.ok(gunsOf(boosted) >= gunsOf(voy), 'a 120-power ambush hits harder than the fleet card');
  assert.deepEqual(buildEnemyForceFromAiFleet(corsairs, s, { seed: 5 }), voy, 'same inputs → identical force');
});

// ---------- roles & settlement ----------

test('roles: convoys field a merchant lead + escorts; corsairs field a flagship, no merchants', () => {
  const s = playState(3, 4);
  for (const id of ['iberian-convoy', 'strait-coaster']) {
    const force = buildEnemyForceFromAiFleet(fleet(id), s, { seed: 5 });
    assert.equal(force.enemyShips[0].role, 'merchant', `${id} lead must be merchant`);
    if (force.enemyShips.length >= 2) assert.ok(force.enemyShips.some((x) => x.role === 'escort'), `${id} escorts`);
    assert.ok(!force.enemyShips.some((x) => x.role === 'flagship'));
  }
  const corsair = buildEnemyForceFromAiFleet(fleet('alboran-corsairs'), s, { seed: 5 });
  assert.equal(corsair.enemyShips[0].role, 'flagship');
  assert.ok(!corsair.enemyShips.some((x) => x.role === 'merchant'));
  // Convoy guns weaker than a corsair force at the same tier.
  const convoy = buildEnemyForceFromAiFleet(fleet('iberian-convoy'), s, { seed: 5 });
  if (convoy.scalingTier === corsair.scalingTier) {
    const g = (f: typeof convoy) => f.enemyShips.reduce((a, x) => a + (x.guns ?? 0), 0);
    assert.ok(g(convoy) < g(corsair), 'merchant force lighter than corsair force');
  }
  // createBattleFromSeaEncounter yields a steppable battle.
  const { battle, aiFleetId } = createBattleFromSeaEncounter({ playState: s, aiFleet: fleet('alboran-corsairs'), windFromDeg: 90, windForce: 5, seed: 5 });
  assert.equal(aiFleetId, 'alboran-corsairs');
  const enemyFlag = battle.ships.find((x) => x.id === battle.enemyFlagshipId)!;
  assert.equal(enemyFlag.id, battle.ships.filter((x) => x.side === 'enemy')[0].id);
  const stepped = stepNavalBattle(battle, 0.1);
  assert.ok(stepped.elapsedSec > battle.elapsedSec);
});

test('settle: prize → price-surge on convoys; sunk corsairs → lane-secured; repelled → disabled; defeat untouched; unknown id → null', () => {
  const prize = { id: 'e1', name: 'P', kind: 'caravel' as const, hull: 50, maxHull: 135, crew: 10, guns: 8, prizeCrewNeeded: 8 };
  // Prize on a merchant convoy → captured → price-surge + disabled.
  let res = settleEncounterBattleOnAiFleets(sim, 'iberian-convoy', mkOutcome({ capturedEnemyShips: [prize] }), clock);
  assert.equal(res.effect?.kind, 'price-surge');
  assert.equal(inspectAiFleet(res.sim, 'iberian-convoy')?.status, 'disabled');
  // Sunk corsairs → lane-secured.
  res = settleEncounterBattleOnAiFleets(sim, 'canary-corsairs', mkOutcome({ sunkEnemyIds: ['canary-corsairs-1'] }), clock);
  assert.equal(res.effect?.kind, 'lane-secured');
  assert.equal(inspectAiFleet(res.sim, 'canary-corsairs')?.status, 'disabled');
  // Driven off with nothing taken → corsairs get 'repelled' → lane-secured; a convoy still disperses.
  res = settleEncounterBattleOnAiFleets(sim, 'canary-corsairs', mkOutcome({}), clock);
  assert.equal(res.effect?.kind, 'lane-secured');
  res = settleEncounterBattleOnAiFleets(sim, 'iberian-convoy', mkOutcome({}), clock);
  assert.equal(res.effect?.kind, 'price-surge');
  // Defeat leaves the sim untouched (same object).
  const defeated = settleEncounterBattleOnAiFleets(sim, 'canary-corsairs', mkOutcome({ result: 'defeat' }), clock);
  assert.equal(defeated.sim, sim);
  assert.equal(defeated.effect, null);
  assert.equal(inspectAiFleet(defeated.sim, 'canary-corsairs')?.status, 'sailing');
  // Unknown id → null effect, same sim.
  const unknown = settleEncounterBattleOnAiFleets(sim, 'no-such-fleet', mkOutcome({}), clock);
  assert.equal(unknown.sim, sim);
  assert.equal(unknown.effect, null);
});

// ---------- snapshot & replay ----------

function driveBattle(seed = 17): { initial: ReturnType<typeof createBattleFromSeaEncounter>['battle']; live: ReturnType<typeof createBattleFromSeaEncounter>['battle']; log: NavalReplayLog; halfIndex: number } {
  const s = playState(1, 2);
  const initial = createBattleFromSeaEncounter({ playState: s, aiFleet: fleet('alboran-corsairs'), windFromDeg: 90, windForce: 5, seed }).battle;
  let b = initial;
  let log = createNavalReplayLog(initial);
  let halfIndex = 0;
  for (let i = 0; i < 480 && b.phase === 'fighting'; i++) {
    const step = { dt: 0.25, commands: botCommands(b) };
    b = stepNavalBattle(b, step.dt, step.commands);
    log = appendReplayStep(log, step);
    if (i === 240) halfIndex = log.steps.length;
  }
  return { initial, live: b, log, halfIndex };
}

test('replay: logged battle replays bit-identical; mid-fight snapshot resumes to the same end', () => {
  const { live, log, halfIndex } = driveBattle();
  // (a) full replay equals the live end state.
  const replayed = replayNavalBattle(log);
  assert.deepEqual(replayed, live);
  // (b) snapshot at half → restore → remaining steps → same end.
  const halfState = replayNavalBattle({ version: 1, initial: log.initial, steps: log.steps.slice(0, halfIndex) });
  const snapshot = serializeNavalBattle(halfState);
  const restored = restoreNavalBattle(snapshot);
  let resumed = restored;
  for (const step of log.steps.slice(halfIndex)) resumed = stepNavalBattle(resumed, step.dt, step.commands ?? []);
  assert.deepEqual(resumed, live, 'snapshot-restore-continue must equal the live end');
  // Restore returns a deep copy; mutating it cannot touch the source.
  restored.ships[0].hull = -999;
  assert.notEqual(halfState.ships[0].hull, -999);
  // Bare state object also restores.
  assert.deepEqual(restoreNavalBattle(halfState), halfState);
});

test('replay: snapshot in duel-pending, resolve, continue → identical to replay', () => {
  const s = playState(1, 2);
  let b = createBattleFromSeaEncounter({ playState: s, aiFleet: fleet('alboran-corsairs'), windFromDeg: 90, windForce: 5, seed: 31 }).battle;
  // Force a grapple: park the target next to the flagship with matching speed.
  const flag = b.ships.find((x) => x.id === b.playerFlagshipId)!;
  const tgt = b.ships.filter((x) => x.side === 'enemy')[0];
  flag.xNm = 0; flag.zNm = 0; flag.sail = 'furled';
  tgt.xNm = 0.04; tgt.zNm = 0; tgt.sail = 'furled';
  tgt.crew = Math.max(tgt.minCrew + 5, 25); // strong enough to demand a duel
  b = stepNavalBattle(b, 0, [{ type: 'grapple' }]);
  let log = createNavalReplayLog(b);
  let guard = 0;
  while (b.phase === 'fighting' && b.activeQte && guard++ < 20) {
    const step = { dt: 0.05, commands: [{ type: 'qteInput', key: b.activeQte.prompt.steps[b.activeQte.prompt.stepIndex] } as NavalCommand] };
    b = stepNavalBattle(b, step.dt, step.commands);
    log = appendReplayStep(log, step);
  }
  assert.equal(b.phase, 'duel-pending', `expected duel-pending, got ${b.phase}`);
  const snapshot = serializeNavalBattle(b);
  const restored = restoreNavalBattle(snapshot);
  // Continue on the restored copy: resolveDuel won → battle ends.
  let a = stepNavalBattle(restored, 0, [{ type: 'resolveDuel', won: true }]);
  let c = stepNavalBattle(b, 0, [{ type: 'resolveDuel', won: true }]);
  assert.deepEqual(a, c);
  assert.equal(a.phase, 'ended');
  // And the whole thing replays identically from the log.
  log = appendReplayStep(log, { dt: 0, commands: [{ type: 'resolveDuel', won: true }] });
  assert.deepEqual(replayNavalBattle(log), a);
});

test('replay: captain duel snapshot during a telegraph restores and replays identically', () => {
  const d0 = createCaptainDuel({
    seed: 9, difficulty: 'captain',
    player: { name: 'p', swordsmanship: 60, agility: 60, weapon: 60, armor: 'medium', crew: 40 },
    enemy: { name: 'e', swordsmanship: 70, agility: 55, weapon: 65, armor: 'medium', crew: 35 },
  });
  let d = d0;
  let log = createDuelReplayLog(d0);
  // Drive until a telegraph opens.
  for (let i = 0; i < 2000 && d.phase !== 'telegraph'; i++) {
    const step = { dt: 0.1, commands: d.phase === 'neutral' && d.player.charge >= 1 ? [{ type: 'attack' as const, move: 'slash' as const }] : [] };
    d = stepCaptainDuel(d, step.dt, step.commands);
    log = appendReplayStep(log, step);
  }
  assert.equal(d.phase, 'telegraph', 'need a telegraph for the snapshot');
  const snap = serializeCaptainDuel(d);
  const probe = restoreCaptainDuel(snap);
  probe.enemy.charge = 0.5;
  assert.notEqual(d.enemy.charge, 0.5, 'restore returns a deep copy');
  const restored = restoreCaptainDuel(snap);
  // Finish the duel both ways.
  const finish = (x: typeof d) => {
    let st = x;
    for (let i = 0; i < 4000 && !st.outcome; i++) st = stepCaptainDuel(st, 0.1, []);
    return st;
  };
  assert.deepEqual(finish(restored), finish(d));
  // And a mid-duel resume replays identically.
  const mid = replayCaptainDuel(log);
  assert.deepEqual(mid, d);
});

// ---------- corrupt snapshots ----------

test('restore: corrupt snapshots throw RangeError naming the bad field', () => {
  const s = playState(1, 2);
  const b = createBattleFromSeaEncounter({ playState: s, aiFleet: fleet('alboran-corsairs'), windFromDeg: 90, windForce: 5, seed: 3 }).battle;
  const good = serializeNavalBattle(b);
  const expect = (fn: () => unknown, needle: RegExp) => assert.throws(fn, needle);
  expect(() => restoreNavalBattle('{nope'), /JSON|not valid/i);
  expect(() => restoreNavalBattle(JSON.stringify({ version: 2, kind: 'naval-battle', state: b })), /version/);
  expect(() => restoreNavalBattle(JSON.stringify({ version: 1, kind: 'captain-duel', state: b })), /kind/);
  const noShips = structuredClone(b); noShips.ships = [];
  expect(() => restoreNavalBattle(JSON.stringify({ version: 1, kind: 'naval-battle', state: noShips })), /ships/);
  const tooMany = structuredClone(b);
  for (let i = 0; i < 9; i++) tooMany.ships.push({ ...tooMany.ships[0], id: `x${i}` });
  expect(() => restoreNavalBattle({ version: 1, kind: 'naval-battle', state: tooMany }), /ships/);
  const nan = JSON.parse(good); nan.state.ships[0].hull = NaN; // JSON null
  expect(() => restoreNavalBattle(nan), /hull/);
  const badPhase = JSON.parse(good); badPhase.state.phase = 'paused';
  expect(() => restoreNavalBattle(badPhase), /phase/);
  const noFlag = JSON.parse(good); noFlag.state.playerFlagshipId = 'ghost';
  expect(() => restoreNavalBattle(noFlag), /playerFlagshipId/);
  const noDuel = JSON.parse(good); noDuel.state.phase = 'duel-pending'; noDuel.state.pendingDuel = null;
  expect(() => restoreNavalBattle(noDuel), /pendingDuel/);
  // Duel corruptions.
  const d0 = createCaptainDuel({ seed: 1, difficulty: 'voyager', player: { name: 'p', swordsmanship: 50, agility: 50, weapon: 50, armor: 'light', crew: 20 }, enemy: { name: 'e', swordsmanship: 50, agility: 50, weapon: 50, armor: 'light', crew: 20 } });
  const dSnap = JSON.parse(serializeCaptainDuel(d0));
  dSnap.state.momentum = 150;
  expect(() => restoreCaptainDuel(dSnap), /momentum/);
  // Replay corruption.
  expect(() => replayNavalBattle({ version: 2, initial: b, steps: [] } as unknown as NavalReplayLog), /version/);
  expect(() => replayNavalBattle({ version: 1, initial: b, steps: [{ dt: Number.NaN }] }), /steps\[0\]\.dt/);
  expect(() => replayCaptainDuel({ version: 1, initial: d0, steps: [{ dt: -1 }] }), /steps\[0\]\.dt/);
});

test('replay helpers: createNavalReplayLog/deep copy and appendReplayStep are immutable', () => {
  const s = playState(1, 2);
  const b = createBattleFromSeaEncounter({ playState: s, aiFleet: fleet('canary-corsairs'), windFromDeg: 0, windForce: 5, seed: 1 }).battle;
  const log = createNavalReplayLog(b);
  log.initial.ships[0].hull = -1;
  assert.notEqual(b.ships[0].hull, -1);
  const grown = appendReplayStep(log, { dt: 0.5, commands: [] });
  assert.equal(log.steps.length, 0);
  assert.equal(grown.steps.length, 1);
});

// ---------- compliance ----------

test('compliance: adapter/replay are pure — no Math.random/Date.now/DOM/three; imports limited', () => {
  for (const f of ['encounterAdapter.ts', 'replay.ts']) {
    const src = readFileSync(`src/combat/${f}`, 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const badPattern of ['Math.random', 'Date.now', 'document', 'window.', "from 'three'"]) {
      assert.equal(src.includes(badPattern), false, `${f} contains ${badPattern}`);
    }
    if (f === 'encounterAdapter.ts') {
      const imports = [...src.matchAll(/from '(\.\.\/[^']+)'/g)].map((m) => m[1]);
      for (const mod of imports) {
        if (mod.startsWith('../sail/')) assert.ok(['../sail/aiFleets.ts', '../sail/encounters.ts', '../sail/calendar.ts'].includes(mod), `unexpected sail import ${mod}`);
        else if (mod.startsWith('../play/')) assert.ok(['../play/playerState.ts', '../play/fleet.ts'].includes(mod), `unexpected play import ${mod}`);
      }
    }
    if (f === 'replay.ts') {
      const imports = [...src.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
      for (const mod of imports) assert.ok(mod.startsWith('./'), `replay imports non-combat module ${mod}`);
    }
  }
});

// ---------- M-B4: disengage → 'repelled' settlement ----------

test('disengage: a routed distant enemy flagship ends the battle and settles a corsair as lane-secured', () => {
  const s = playState(1, 2);
  let b = createBattleFromSeaEncounter({ playState: s, aiFleet: fleet('canary-corsairs'), windFromDeg: 90, windForce: 5, seed: 19 }).battle;
  // Rout the enemy flagship and put it beyond disengage range; one tick must disengage it.
  const eFlag = b.ships.find((x) => x.id === b.enemyFlagshipId)!;
  eFlag.morale = 1;
  eFlag.xNm = 6;
  b = stepNavalBattle(b, 0.05);
  assert.equal(b.phase, 'ended');
  assert.equal(b.outcome?.result, 'victory');
  assert.deepEqual(b.outcome?.sunkEnemyIds, []);
  assert.equal(b.outcome?.lootGold, 0);
  const res = settleEncounterBattleOnAiFleets(sim, 'canary-corsairs', b.outcome!, clock);
  assert.equal(res.effect?.kind, 'lane-secured', 'driving a corsair off secures the lane');
});

// ---------- M-B4: -0 normalisation ----------

test('snapshot: -0 is normalised to +0 through restore and serialize', () => {
  const s = playState(1, 2);
  const b = createBattleFromSeaEncounter({ playState: s, aiFleet: fleet('alboran-corsairs'), windFromDeg: 90, windForce: 5, seed: 3 }).battle;
  // Plant -0 in several numeric fields.
  const dirty = structuredClone(b);
  dirty.ships[0].xNm = -0;
  dirty.ships[0].heading = -0;
  dirty.ships[1].zNm = -0;
  dirty.elapsedSec = -0;
  const restored = restoreNavalBattle(JSON.stringify({ version: 1, kind: 'naval-battle', state: dirty }));
  assert.ok(Object.is(restored.ships[0].xNm, 0) && !Object.is(restored.ships[0].xNm, -0));
  assert.ok(Object.is(restored.ships[0].heading, 0));
  assert.ok(Object.is(restored.ships[1].zNm, 0));
  assert.ok(Object.is(restored.elapsedSec, 0));
  assert.ok(Object.is(dirty.ships[0].xNm, -0), 'source untouched');
  // Same for the duel.
  const d0 = createCaptainDuel({ seed: 1, difficulty: 'voyager', player: { name: 'p', swordsmanship: 50, agility: 50, weapon: 50, armor: 'light', crew: 20 }, enemy: { name: 'e', swordsmanship: 50, agility: 50, weapon: 50, armor: 'light', crew: 20 } });
  const dDirty = structuredClone(d0);
  dDirty.momentum = -0;
  const dRestored = restoreCaptainDuel(dDirty);
  assert.ok(Object.is(dRestored.momentum, 0));
  // Round-trip stability and replay equivalence.
  assert.equal(serializeNavalBattle(restoreNavalBattle(serializeNavalBattle(dirty))), serializeNavalBattle(dirty));
  const log = { version: 1 as const, initial: dirty, steps: [{ dt: 0.25, commands: [] }] };
  const liveFromRestored = stepNavalBattle(restoreNavalBattle(dirty), 0.25, []);
  assert.deepEqual(replayNavalBattle(log), liveFromRestored);
});

// ---------- M-B4: pirate-ambush offer passthrough ----------

const ambush = (over: Partial<Extract<SeaEncounterOffer, { kind: 'pirate-ambush' }>>): Extract<SeaEncounterOffer, { kind: 'pirate-ambush' }> => ({
  kind: 'pirate-ambush', sourceId: 'x', priority: 0, fleetId: 'f', distanceNm: 2,
  enemyShipCount: 3, enemyPowerScore: 60, rewardMultiplier: 1, canOutrun: false, recommendedAction: 'engage',
  ...over,
});

test('offer: rewardMultiplier passes through; enemyShipCount clamps non-skirmish counts', () => {
  const s = playState(3, 4);
  const corsairs = fleet('alboran-corsairs');
  // No offer → rewardMultiplier 1, tier count unchanged (raider = 2).
  const plain = buildEnemyForceFromAiFleet(corsairs, s, { seed: 5 });
  assert.equal(plain.rewardMultiplier, 1);
  assert.equal(plain.enemyShips.length, 2);
  // Skirmish stays a single ship even when the offer declares 3.
  const skirm = buildEnemyForceFromAiFleet(fleet('canary-corsairs'), playState(), { seed: 5, encounterOffer: ambush({ enemyShipCount: 3 }) });
  assert.equal(skirm.scalingTier, 'skirmish');
  assert.equal(skirm.enemyShips.length, 1);
  // Raider (tierCount 2) with offer count 4 → clamp(2, 3, 6) = 3.
  const raider = buildEnemyForceFromAiFleet(corsairs, s, { seed: 5, encounterOffer: ambush({ enemyShipCount: 4 }) });
  assert.equal(raider.scalingTier, 'raider');
  assert.equal(raider.enemyShips.length, 3);
  // Armada (tierCount 7) with offer count 2 → clamp(7, 1, 6) = 6.
  const big = playState(7, 8);
  const armada = buildEnemyForceFromAiFleet(fleet('iberian-convoy'), big, { seed: 5, encounterOffer: ambush({ enemyShipCount: 2 }) });
  assert.equal(armada.scalingTier, 'armada');
  assert.equal(armada.enemyShips.length, 6);
  // rewardMultiplier passthrough on both entry points + invalid values fall back to 1.
  const rich = buildEnemyForceFromAiFleet(corsairs, s, { seed: 5, encounterOffer: ambush({ rewardMultiplier: 1.55 }) });
  assert.equal(rich.rewardMultiplier, 1.55);
  const made = createBattleFromSeaEncounter({ playState: s, aiFleet: corsairs, offer: ambush({ rewardMultiplier: 1.55 }), windFromDeg: 90, windForce: 5, seed: 5 });
  assert.equal(made.rewardMultiplier, 1.55);
  assert.equal(buildEnemyForceFromAiFleet(corsairs, s, { seed: 5, encounterOffer: ambush({ rewardMultiplier: 0 }) }).rewardMultiplier, 1);
});

test('offer: applyEncounterRewardMultiplier scales loot/fame on victory only, immutably', () => {
  const victory = mkOutcome({ lootGold: 200, fameGain: 40 });
  const scaled = applyEncounterRewardMultiplier(victory, 1.55);
  assert.equal(scaled.lootGold, 310);
  assert.equal(scaled.fameGain, 62);
  assert.equal(victory.lootGold, 200, 'input untouched');
  const defeat = mkOutcome({ result: 'defeat', lootGold: 0, fameGain: 5 });
  assert.equal(applyEncounterRewardMultiplier(defeat, 1.55).fameGain, 5);
  assert.equal(applyEncounterRewardMultiplier(victory, 0).lootGold, 200);
  assert.equal(applyEncounterRewardMultiplier(victory, Number.NaN).lootGold, 200);
});

// ---------- M-B4: four-tier encounter matrix ----------

test('tier matrix: all five scenarios resolve with no timeouts and correct tiers', () => {
  runEncounterTierMatrix(sim.fleets); // warm-up
  const m = runEncounterTierMatrix(sim.fleets);
  const byName = ENCOUNTER_TIER_SCENARIOS.map((s) => s.name);
  const expectedTiers = ['skirmish', 'raider', 'squadron', 'armada', 'armada'];
  assert.equal(m.rows.length, ENCOUNTER_TIER_SCENARIOS.length * 4);
  m.rows.forEach((row, i) => {
    assert.equal(row.tier, expectedTiers[Math.floor(i / 4)], `scenario ${byName[Math.floor(i / 4)]} → ${row.tier}`);
    for (const f of ['elapsedSec', 'enemyShips', 'playerShips', 'flagshipHullFraction', 'playerShipsLost', 'flagshipRoundLeft', 'lootGold'] as const) {
      assert.ok(Number.isFinite(row[f]), `${row.tier}/${row.difficulty}/${row.policy}.${f} = ${row[f]}`);
    }
    assert.notEqual(row.result, 'timeout', `${row.tier}/${row.difficulty}/${row.policy} timed out`);
  });
  const skirmish = (d: string, p: string) => m.rows.find((r) => r.fleetId === 'canary-corsairs' && r.tier === 'skirmish' && r.difficulty === d && r.policy === p)!;
  assert.equal(skirmish('voyager', 'none').result, 'victory');
  assert.equal(skirmish('captain', 'none').result, 'defeat');
  // Perfect flagship play wins every row but one: attacking the crown escort with a 4-ship squadron on
  // captain is a known hard matchup (the flagship's QTE covers a quarter of the guns while every enemy
  // gun hits 1.25x). It wins on some seeds and loses on seed 11; pinned here so a change is noticed.
  const perfectLosses = m.rows.filter((r) => r.policy === 'perfect' && r.result !== 'victory');
  assert.deepEqual(perfectLosses.map((r) => `${r.tier}/${r.fleetId}/${r.difficulty}`), ['squadron/crown-escort/captain'], 'unexpected perfect losses beyond the reported squadron row');
  assert.deepEqual(runEncounterTierMatrix(sim.fleets), m, 'tier matrix is deterministic');
});

test('tier matrix CPU budget: tier matrix + balance matrix under 500ms of CPU', () => {
  runEncounterTierMatrix(sim.fleets);
  runCombatBalanceMatrix();
  let best = Infinity;
  for (let i = 0; i < 3; i++) {
    const c0 = process.cpuUsage();
    runEncounterTierMatrix(sim.fleets);
    runCombatBalanceMatrix();
    const used = process.cpuUsage(c0);
    best = Math.min(best, (used.user + used.system) / 1000);
  }
  assert.ok(best < 500, `tier+balance matrix took ${best.toFixed(0)}ms CPU`);
});

// ---------- M-B4: pinned opening-skirmish measurements ----------

test('skirmish target: voyager wins with no/good/perfect bots on all five seeds; captain zero-QTE loses all', () => {
  const seeds = [11, 23, 37, 51, 73];
  const bots = { none: silentCommands, good: goodCommands, perfect: botCommands };
  const agg: Record<string, { wins: number; time: number; hull: number }> = {};
  for (const [policy, bot] of Object.entries(bots)) {
    agg[policy] = { wins: 0, time: 0, hull: 0 };
    for (const seed of seeds) {
      const r = runSkirmish('voyager', seed, bot);
      if (r.result === 'victory') agg[policy].wins += 1;
      agg[policy].time += r.elapsedSec;
      agg[policy].hull += r.hull / r.maxHull;
    }
    assert.equal(agg[policy].wins, 5, `voyager ${policy} bot must win all five seeds`);
  }
  for (const policy of ['good', 'perfect']) {
    assert.ok(agg[policy].time < agg.none.time, `${policy} should finish sooner on average (${(agg[policy].time / 5).toFixed(0)}s vs ${(agg.none.time / 5).toFixed(0)}s)`);
    assert.ok(agg[policy].hull > agg.none.hull, `${policy} should keep more hull on average`);
  }
  for (const seed of seeds) {
    const r = runSkirmish('captain', seed, silentCommands);
    assert.equal(r.result, 'defeat', `captain zero-QTE seed ${seed} must lose (${r.result})`);
  }
});
