import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { loadWorld } from '../tools/world/load.ts';
import { Voyage } from '../src/sail/voyage.ts';
import { createInitialPlayState, createWave2PlayState, buyTradeGood } from '../src/play/playerState.ts';
import { buildFleetShip, refitFleetShip } from '../src/play/fleet.ts';
import { recruitOfficer } from '../src/play/officers.ts';
import { investInPort } from '../src/play/ports.ts';
import { promoteRank } from '../src/play/ranks.ts';
import { settleMonthlyTick } from '../src/play/monthly.ts';
import {
  GAME_SAVE_VERSION,
  clearLocalSave,
  loadLocalSave,
  parseSave,
  saveLocal,
  serializeSave,
  type GameSaveV1,
  type GameSaveV2,
  type GameSaveV3,
} from '../src/game/save.ts';

test('Save v3 roundtrips Voyage, a multi-ship fleet, port development, officers and market history', () => {
  const { world } = loadWorld();
  const v = Voyage.create(world, { seed: 42, port: 'lisbon' });
  const leave = v.leavePort();
  assert.equal(leave.ok, true);
  v.step(1.5, { sail: 'full', timeScale: 2 });

  let play = createInitialPlayState(42);
  play.gold = 10000;
  play.fame.adventure = 80;
  const recruited = recruitOfficer(play, 'mate-inacio', 'lisbon', 0);
  assert.ok(recruited.ok);
  const promoted = promoteRank(recruited.state, 0);
  assert.ok(promoted.ok);
  const invested = investInPort(promoted.state, 'lisbon', 'commerce', 1000, 0);
  assert.ok(invested.ok);
  const built = buildFleetShip(invested.state, 'lisbon', 'caravel', 'pine', 'mate-inacio', 0);
  assert.ok(built.ok);
  const refitted = refitFleetShip(built.state, built.state.flagshipId, { cargoHold: 90, gunSlots: 2, crewBerths: 30 }, 0);
  assert.ok(refitted.ok);
  play = refitted.state;
  buyTradeGood(play, 'lisbon', 'rock-salt', 10, 0);
  play = settleMonthlyTick(play, 30).state;

  const save: GameSaveV3 = {
    version: GAME_SAVE_VERSION,
    savedAt: '1550-03-15T06:00:00Z',
    voyage: v.snapshot(),
    play,
    port: { id: 'lisbon', x: 50.5, z: 90.5, facing: 'down', time: 'day' },
    ui: { fixedDay: false },
  };
  const json = serializeSave(save);
  const parsed = parseSave(json);
  assert.deepEqual(parsed, save);

  const restored = Voyage.restore(world, parsed.voyage);
  assert.equal(restored.seed, 42);
  assert.equal(restored.discovery.count, v.discovery.count);
  assert.equal(parsed.play.ship.cargo['rock-salt'], 10);
  assert.equal(parsed.play.fleet[0].refit.gunSlots, 2);
  assert.equal(parsed.play.fleet[1].captainId, 'mate-inacio');
  assert.equal(parsed.play.marketHistory.length, 30);
});

test('parseSave migrates v1 through v2 to v3 with a seeded default flagship', () => {
  const { world } = loadWorld();
  const v = Voyage.create(world, { seed: 7, port: 'ceuta' });
  const v1: GameSaveV1 = {
    version: 1,
    savedAt: '1550-01-01T00:00:00Z',
    voyage: v.snapshot(),
  };
  const migrated = parseSave(JSON.stringify(v1));
  assert.equal(migrated.version, 3);
  assert.equal(migrated.play.gold, 1500);
  assert.equal(migrated.play.ship.kind, 'caravel');
  assert.equal(migrated.play.fleet[0].kind, 'caravel');
  assert.equal(migrated.play.playerProfile.assignedShipId, migrated.play.flagshipId);
  assert.equal(migrated.play.currentPortId, 'ceuta');
  assert.equal(migrated.play.worldSeed, 7);
  assert.equal(migrated.play.difficulty, 'voyager');
  const restored = Voyage.restore(world, migrated.voyage);
  assert.equal(restored.where && 'inPort' in restored.where ? restored.where.inPort : '', 'ceuta');
});

test('v2 migration retains the flagship, market, bank, progress, port pose and UI fields without charging old months', () => {
  const { world } = loadWorld();
  const voyage = Voyage.create(world, { seed: 87, ship: 'carrack', port: 'cadiz', date: { year: 1550, month: 6, day: 15 } }).snapshot();
  const play = createWave2PlayState();
  play.gold = 987;
  play.bankGold = 320;
  play.fame = { adventure: 320, trade: 270 };
  play.ship = {
    kind: 'carrack', name: '远洋号', hull: 108, maxHull: 160, holdBonus: 40, crew: 27,
    minCrew: 20, maxCrew: 75, food: 21, water: 19, cargo: { 'rock-salt': 18 },
  };
  play.marketPrices.cadiz = { wine: { index: 143, updatedDay: 85 } };
  play.discoveries.azores = { discoveredDay: 72, reported: true };
  play.commissions['comm-ceuta-salt'] = { accepted: true, claimed: true };
  play.daysAtSea = 45;
  play.visitedPorts.push('ceuta', 'cadiz');
  play.ceutaSaltSold = 22;
  play.log.push({ day: 88, text: '返航' });
  const port = { id: 'cadiz', x: 21.5, z: 32.5, facing: 'left', time: 'dusk' } as const;
  const ui = { fixedDay: true };
  const loaded = parseSave(JSON.stringify({ version: 2, savedAt: '1550-06-15', voyage, play, port, ui }));
  for (const [key, value] of Object.entries(play)) assert.deepEqual(loaded.play[key as keyof typeof play], value);
  assert.deepEqual(loaded.voyage, voyage);
  assert.deepEqual(loaded.port, port);
  assert.deepEqual(loaded.ui, ui);
  assert.deepEqual(loaded.play.fleet[0].refit, { cargoHold: 220, gunSlots: 12, crewBerths: 75 });
  assert.deepEqual(loaded.play.fleet[0].cargo, play.ship.cargo);
  assert.equal(loaded.play.fleet[0].hull, 108);
  assert.equal(loaded.play.fleet[0].crew, 27);
  assert.equal(loaded.play.currentPortId, 'cadiz');
  assert.equal(loaded.play.worldSeed, 87);
  assert.equal(loaded.play.rank, 1);
  assert.deepEqual(loaded.play.officers, {});
  assert.deepEqual(loaded.play.portDevelopment, {});
  assert.equal(loaded.play.economyStartDay, 92);
  assert.equal(loaded.play.lastSettledMonth, 3);
  assert.equal(settleMonthlyTick(loaded.play, 92).settlements.length, 0);
  assert.deepEqual(parseSave(serializeSave(loaded)), loaded);
});

test('v1 carrack survives migration to the Wave 2 flagship projection', () => {
  const { world } = loadWorld();
  const voyage = Voyage.create(world, { ship: 'carrack' }).snapshot();
  const loaded = parseSave(JSON.stringify({ version: 1, savedAt: '1550-03-15', voyage }));
  assert.deepEqual(loaded.voyage, voyage);
  assert.equal(loaded.play.ship.kind, 'carrack');
  assert.equal(loaded.play.fleet[0].blueprintId, 'carrack');
  assert.equal(loaded.play.ship.crew, 20);
});

test('parseSave rejects invalid JSON, bad version, and malformed shapes', () => {
  assert.throws(() => parseSave('{not json'), /Invalid save JSON/);
  assert.throws(() => parseSave('[]'), /Save root must be an object/);
  assert.throws(() => parseSave('{"version": 99}'), /Unsupported newer save version/);
  assert.throws(() => parseSave('{"version": 0}'), /Unsupported save version: 0/);
  assert.throws(() => parseSave('{"version": 2, "savedAt": "now"}'), /Malformed save data/);
  assert.throws(() => parseSave('{"version": 3, "savedAt": "now"}'), /Malformed save data/);
  const { world } = loadWorld();
  const play = createInitialPlayState();
  const voyage = Voyage.create(world).snapshot();
  const invalid = { ...play, fleet: [{ ...play.fleet[0], materialId: 'unknown' }] };
  assert.throws(() => parseSave(JSON.stringify({ version: 3, savedAt: '1550-03-15', voyage, play: invalid })), /Malformed save data/);
});

test('localStorage helpers fail safely when unavailable in Node', () => {
  assert.equal(loadLocalSave(), null);
  assert.equal(
    saveLocal({
      version: GAME_SAVE_VERSION,
      savedAt: '2026-01-01T00:00:00Z',
      voyage: {} as GameSaveV2['voyage'],
      play: createInitialPlayState(),
    }),
    false,
  );
  clearLocalSave();
});
