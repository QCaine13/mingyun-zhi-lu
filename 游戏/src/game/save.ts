// Voyage and SLG state share the original storage slot across all save versions.
import { SHIP_BLUEPRINTS, SHIP_MATERIALS, syncFlagship } from '../play/fleet.ts';
import { OFFICER_EQUIPMENT } from '../play/officers.ts';
import { RANKS } from '../play/ranks.ts';
import { RATION_RATES, type RationRate } from '../play/provisions.ts';
import { isPlayablePort } from '../play/ports.ts';
import { SEA_BUNDLE_VERSION, type SeaEcosystemBundle } from '../play/seaBridge.ts';
import type { PlayState } from '../play/playerState.ts';
import { createSlgState, createWave2PlayState } from '../play/playerState.ts';
import { restoreCaptainDuel, restoreNavalBattle, type Duelist, type ScalingTier } from '../combat/index.ts';
import type { Facing } from '../port/layout.ts';
import {
  createPuzzleProgress,
  restorePuzzleProgress,
  type JournalState,
  type PuzzleProgressSnapshot,
} from '../puzzle/index.ts';
import type { AiFleetSimulationSnapshot } from '../sail/aiFleets.ts';
import { absoluteDay, clockFrom, type DayPhase } from '../sail/calendar.ts';
import { SAIL_CONFIG } from '../sail/config.ts';
import type { EncounterTracker } from '../sail/encounters.ts';
import { SAVE_FORMAT as VOYAGE_SAVE_FORMAT, type VoyageSave } from '../sail/voyage.ts';
import { createEmptyAiState, type AiStateSnapshot } from '../ai/index.ts';

export const GAME_SAVE_VERSION = 3;
export const GAME_SAVE_STORAGE_KEY = 'qimingxing.save.v1';

export interface PuzzleSaveData {
  journal: JournalState;
  solvedPuzzleIds: string[];
  solvedDebateIds: string[];
  solvedExpeditionIds: string[];
}

export interface SeaEcosystemSaveData {
  version?: number;
  aiFleets?: AiFleetSimulationSnapshot;
  encounters?: EncounterTracker;
}

export interface CombatSaveData {
  kind: 'naval' | 'duel';
  snapshot: string;
  enemyName: string;
  aiFleetId?: string;
  scalingTier?: ScalingTier;
  enemyCaptain?: Duelist;
  enemyPortraitKey?: string;
}

export interface PortSaveState {
  id: string;
  x: number;
  z: number;
  facing: Facing;
  time: DayPhase;
}

export interface GameSaveV1 {
  version: 1;
  savedAt: string;
  voyage: VoyageSave;
  port?: PortSaveState;
  ui?: {
    fixedDay?: boolean;
  };
}

export interface GameSaveV3 {
  version: typeof GAME_SAVE_VERSION;
  savedAt: string;
  voyage: VoyageSave;
  play: PlayState;
  port?: PortSaveState;
  puzzle?: PuzzleProgressSnapshot | PuzzleSaveData;
  seaEcosystem?: SeaEcosystemBundle | SeaEcosystemSaveData;
  activeCombat?: CombatSaveData;
  ai?: AiStateSnapshot;
  ui?: {
    fixedDay?: boolean;
  };
}

export type GameSaveV2 = GameSaveV3;
export type GameSave = GameSaveV3;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isShip(ship: unknown): ship is Record<string, unknown> {
  return isRecord(ship) && (ship.kind === 'caravel' || ship.kind === 'carrack') && typeof ship.name === 'string'
    && [ship.holdBonus, ship.hull, ship.maxHull, ship.crew, ship.minCrew, ship.maxCrew, ship.food, ship.water].every(Number.isFinite)
    && (ship.baseCapacity === undefined || Number.isFinite(ship.baseCapacity))
    && isRecord(ship.cargo) && Object.values(ship.cargo).every(Number.isFinite);
}

function isWave2Play(value: unknown): value is ReturnType<typeof createWave2PlayState> {
  return isRecord(value) && isShip(value.ship) && [value.gold, value.bankGold].every(Number.isFinite)
    && isRecord(value.fame) && [value.fame.adventure, value.fame.trade, value.daysAtSea, value.ceutaSaltSold].every(Number.isFinite)
    && [value.marketPrices, value.discoveries, value.commissions].every(isRecord)
    && Array.isArray(value.visitedPorts) && value.visitedPorts.every((id) => typeof id === 'string')
    && Array.isArray(value.log);
}

function isFleetShip(ship: unknown): boolean {
  return isShip(ship) && typeof ship.id === 'string' && typeof ship.captainId === 'string'
    && typeof ship.blueprintId === 'string' && Object.hasOwn(SHIP_BLUEPRINTS, ship.blueprintId)
    && typeof ship.materialId === 'string' && Object.hasOwn(SHIP_MATERIALS, ship.materialId)
    && isRecord(ship.refit) && [ship.refit.cargoHold, ship.refit.gunSlots, ship.refit.crewBerths].every(Number.isSafeInteger);
}

function isOfficer(officer: unknown): boolean {
  if (!isRecord(officer) || !isRecord(officer.skills)) return false;
  const { skills } = officer;
  return typeof officer.id === 'string' && typeof officer.zh === 'string'
    && ['sailing', 'commerce', 'combat', 'lore'].every((skill) => Number.isFinite(skills[skill]))
    && [officer.level, officer.xp, officer.loyalty, officer.monthlySalary].every(Number.isFinite)
    && isRecord(officer.equipment) && Object.values(officer.equipment).every(
      (item) => typeof item === 'string' && Object.hasOwn(OFFICER_EQUIPMENT, item),
    );
}

const START_DAY = absoluteDay(clockFrom(SAIL_CONFIG.start));

function migratePlayToV2(raw: Record<string, unknown>): Record<string, unknown> {
  const ship = isRecord(raw.voyage) ? raw.voyage.ship : undefined;
  const kind = isRecord(ship) && ship.kind === 'carrack' ? 'carrack' : 'caravel';
  return { ...raw, version: 2, play: createWave2PlayState(kind) };
}

function migratePlayToV3(raw: Record<string, unknown>): Record<string, unknown> {
  if (!isWave2Play(raw.play) || !isRecord(raw.voyage)) throw new Error('Malformed save data');
  const voyage = raw.voyage;
  const clock = voyage.calendar;
  const day = isRecord(clock) && typeof clock.year === 'number' && typeof clock.minute === 'number'
    ? Math.max(0, absoluteDay({ year: clock.year, minute: clock.minute }) - START_DAY)
    : 0;
  const port = isRecord(voyage.where) && typeof voyage.where.inPort === 'string'
    ? voyage.where.inPort : isRecord(raw.port) ? raw.port.id : undefined;
  const portId = typeof port === 'string' && isPlayablePort(port) ? port : [...raw.play.visitedPorts].reverse().find(isPlayablePort) ?? 'lisbon';
  const seed = typeof voyage.seed === 'number' ? voyage.seed >>> 0 : 1;
  return {
    ...raw, version: 3,
    play: { ...raw.play, ...createSlgState(raw.play.ship, seed, day, portId) },
  };
}

const MIGRATIONS: Record<number, (raw: Record<string, unknown>) => Record<string, unknown>> = {
  1: migratePlayToV2,
  2: migratePlayToV3,
};

/** Register / run save format migrations up to GAME_SAVE_VERSION. */
export function migrateSave(
  raw: Record<string, unknown>,
  extraMigrations?: Record<number, (r: Record<string, unknown>) => Record<string, unknown>>,
): Record<string, unknown> {
  let cur = JSON.parse(JSON.stringify(raw)) as Record<string, unknown>;
  const table = extraMigrations ? { ...MIGRATIONS, ...extraMigrations } : MIGRATIONS;
  let hops = 0;
  while (typeof cur.version === 'number' && cur.version < GAME_SAVE_VERSION) {
    const fn = table[cur.version];
    if (!fn) throw new Error(`Unsupported save version: ${cur.version}`);
    cur = fn(cur);
    if (++hops > 16) throw new Error('Save migration loop detected');
  }
  return cur;
}

export function restorePuzzleFromSave(raw: GameSaveV3['puzzle'] | unknown): PuzzleProgressSnapshot {
  if (!isRecord(raw)) return createPuzzleProgress(5);
  if (raw.version === 1) {
    return restorePuzzleProgress(raw);
  }
  if ('solvedDebateIds' in raw || 'solvedExpeditionIds' in raw) {
    return restorePuzzleProgress({
      version: 1,
      journal: raw.journal,
      solvedPuzzleIds: raw.solvedPuzzleIds,
      solvedDebateCaseIds: raw.solvedDebateIds,
      clearedExpeditionIds: raw.solvedExpeditionIds,
    });
  }
  return restorePuzzleProgress(raw);
}

export function restoreAiFromSave(raw: GameSaveV3['ai'] | unknown): AiStateSnapshot {
  if (!isRecord(raw) || raw.version !== 1 || !isRecord(raw.memoryBySpeaker)
    || !Array.isArray(raw.microQuests) || !isRecord(raw.loyaltyDeltaByDay)
    || (raw.lastHintCoinDay !== null && !Number.isFinite(raw.lastHintCoinDay))) {
    return createEmptyAiState();
  }
  return JSON.parse(JSON.stringify(raw)) as AiStateSnapshot;
}

export function isValidSaveShape(x: unknown): x is GameSaveV3 {
  if (!isRecord(x)) return false;
  const o = x;
  if (o.version !== GAME_SAVE_VERSION) return false;
  if (typeof o.savedAt !== 'string' || !o.savedAt) return false;
  if (!isRecord(o.voyage)) return false;
  const v = o.voyage;
  if (v.format !== VOYAGE_SAVE_FORMAT) return false;
  if (!isRecord(v.where)) return false;
  if (!isRecord(o.play) || !isWave2Play(o.play)) return false;
  const play = o.play as Record<string, unknown>;
  const { rank, flagshipId } = play;
  if (typeof rank !== 'number' || !Object.hasOwn(RANKS, rank) || typeof flagshipId !== 'string'
    || (play.difficulty !== 'voyager' && play.difficulty !== 'captain') || !RATION_RATES.includes(play.rationRate as RationRate)
    || !Array.isArray(play.fleet) || play.fleet.length > rank || !play.fleet.every(isFleetShip)
    || !play.fleet.some((ship) => ship.id === flagshipId)
    || !Array.isArray(play.marketHistory) || !Array.isArray(play.permits) || !Array.isArray(play.autonomousConvoys)
    || (play.seaMarketShocks !== undefined && !Array.isArray(play.seaMarketShocks))
    || (play.seaTradeRumors !== undefined && !Array.isArray(play.seaTradeRumors))
    || !isOfficer(play.playerProfile) || !isRecord(play.officers) || !Object.values(play.officers).every(isOfficer)
    || !isRecord(play.portDevelopment)
    || typeof play.homePortId !== 'string' || typeof play.currentPortId !== 'string' || typeof play.convoyCharter !== 'boolean'
    || ![play.nextShipNumber, play.worldSeed, play.lastSettledMonth, play.economyStartDay].every(Number.isSafeInteger)
    || ![play.crewHealth, play.morale, play.loanGold, play.upkeepArrears].every(Number.isFinite)) return false;
  if (o.port !== undefined) {
    if (!isRecord(o.port)) return false;
    const p = o.port;
    if (typeof p.id !== 'string' || typeof p.x !== 'number' || typeof p.z !== 'number') return false;
  }
  if (o.puzzle !== undefined) {
    if (!isRecord(o.puzzle) || !isRecord(o.puzzle.journal) || !Array.isArray(o.puzzle.journal.clueIds)) return false;
    const pz = o.puzzle;
    const isCanonical = pz.version === 1
      && [pz.solvedPuzzleIds, pz.solvedDebateCaseIds, pz.clearedExpeditionIds, pz.unlockedMateIds, pz.claimedRewardIds].every(Array.isArray);
    const isLegacy = [pz.solvedPuzzleIds, pz.solvedDebateIds, pz.solvedExpeditionIds].every(Array.isArray);
    if (!isCanonical && !isLegacy) return false;
  }
  if (o.seaEcosystem !== undefined) {
    if (!isRecord(o.seaEcosystem)) return false;
    if (o.seaEcosystem.version !== undefined && o.seaEcosystem.version !== SEA_BUNDLE_VERSION) return false;
  }
  if (o.activeCombat !== undefined) {
    if (!isRecord(o.activeCombat)) return false;
    const c = o.activeCombat;
    if ((c.kind !== 'naval' && c.kind !== 'duel') || typeof c.snapshot !== 'string' || !c.snapshot
      || typeof c.enemyName !== 'string') return false;
    try {
      if (c.kind === 'naval') restoreNavalBattle(c.snapshot);
      else restoreCaptainDuel(c.snapshot);
    } catch {
      return false;
    }
  }
  if (o.ai !== undefined) {
    if (!isRecord(o.ai) || o.ai.version !== 1 || !isRecord(o.ai.memoryBySpeaker)
      || !Array.isArray(o.ai.microQuests) || !isRecord(o.ai.loyaltyDeltaByDay)
      || (o.ai.lastHintCoinDay !== null && !Number.isFinite(o.ai.lastHintCoinDay))) {
      return false;
    }
  }
  return true;
}

function withSyncedFlagship(save: GameSave): GameSave {
  const play = { ...save.play, fleet: [...save.play.fleet] };
  syncFlagship(play);
  return { ...save, play };
}

export function serializeSave(save: GameSave): string {
  return JSON.stringify(withSyncedFlagship(save), null, 2);
}

export function parseSave(
  rawText: string,
  extraMigrations?: Record<number, (r: Record<string, unknown>) => Record<string, unknown>>,
): GameSave {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (e) {
    throw new Error(`Invalid save JSON: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Save root must be an object');
  }
  const obj = parsed as Record<string, unknown>;
  if (typeof obj.version !== 'number' || !Number.isInteger(obj.version)) {
    throw new Error(`Invalid or missing save version: ${String(obj.version)}`);
  }
  if (obj.version > GAME_SAVE_VERSION) {
    throw new Error(`Unsupported newer save version: ${obj.version}`);
  }
  const migrated = migrateSave(obj, extraMigrations);
  if (!isValidSaveShape(migrated)) {
    throw new Error('Malformed save data');
  }
  return withSyncedFlagship(migrated);
}

export function loadLocalSave(storageKey = GAME_SAVE_STORAGE_KEY): GameSave | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    return parseSave(raw);
  } catch {
    return null;
  }
}

export function saveLocal(save: GameSave, storageKey = GAME_SAVE_STORAGE_KEY): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(storageKey, JSON.stringify(withSyncedFlagship(save)));
    return true;
  } catch {
    return false;
  }
}

export function clearLocalSave(storageKey = GAME_SAVE_STORAGE_KEY): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(storageKey);
  } catch {
    // ignore storage restriction errors
  }
}
