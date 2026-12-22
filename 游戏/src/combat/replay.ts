// M-B3 snapshot + replay contract: validated JSON save/restore and deterministic command
// replay for naval battles and captain duels. Pure, deterministic, plain data.
import { cloneState } from './clone.ts';
import {
  stepNavalBattle,
  type BattleShip,
  type NavalBattleState,
  type NavalCommand,
} from './navalBattle.ts';
import {
  stepCaptainDuel,
  type CaptainDuelState,
  type DuelCommand,
} from './captainDuel.ts';

export const COMBAT_SNAPSHOT_VERSION = 1;

// ---------- validation helpers ----------

/** Deep-walk a state copy turning every numeric −0 into +0 (JSON erases the sign). */
function normalizeSignedZeros(value: unknown): void {
  if (value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const v = value[i];
      if (typeof v === 'number') {
        if (v === 0) value[i] = 0;
      } else normalizeSignedZeros(v);
    }
    return;
  }
  for (const key of Object.keys(value)) {
    const v = (value as Record<string, unknown>)[key];
    if (typeof v === 'number') {
      if (v === 0) (value as Record<string, unknown>)[key] = 0;
    } else normalizeSignedZeros(v);
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const bad = (label: string, field: string): never => { throw new RangeError(`Invalid ${label} snapshot: ${field}`); };

function checkNum(s: Record<string, unknown>, field: string, where: string, label: string): void {
  if (!fin(s[field])) bad(label, `${where}.${field} is not finite`);
}

function parseSnapshot(raw: unknown, label: string, kind: string): Record<string, unknown> {
  let obj = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      bad(label, 'snapshot is not valid JSON');
    }
  }
  if (!isObj(obj)) bad(label, 'snapshot is not an object');
  const o = obj as Record<string, unknown>;
  if ('version' in o || 'kind' in o) {
    const envelope = o as Record<string, unknown>;
    if (envelope.version !== COMBAT_SNAPSHOT_VERSION) bad(label, `version is ${String(envelope.version)}, expected 1`);
    if (envelope.kind !== kind) bad(label, `kind is ${String(envelope.kind)}, expected '${kind}'`);
    const inner = envelope.state;
    if (!isObj(inner)) bad(label, 'state is missing');
    return inner as Record<string, unknown>;
  }
  return o;
}

function checkQtePrompt(raw: unknown, where: string, label: string): void {
  if (!isObj(raw)) bad(label, `${where} is not an object`);
  const p = raw as Record<string, unknown>;
  if (!['timing-bar', 'sequence', 'counter'].includes(p.kind as string)) bad(label, `${where}.kind is unknown`);
  if (!['pending', 'miss', 'good', 'perfect'].includes(p.status as string)) bad(label, `${where}.status is unknown`);
  for (const f of ['assistBonus', 'elapsedSec', 'timeLimitSec', 'cursor', 'cursorSpeed', 'greenStart', 'greenEnd', 'perfectStart', 'perfectEnd',
    'stepIndex', 'stepElapsedSec', 'stepTimeLimitSec', 'perfectStepSec', 'impactSec', 'goodHalfWidthSec', 'perfectHalfWidthSec']) {
    checkNum(p, f, where, label);
  }
  if (p.result !== null && !isObj(p.result)) bad(label, `${where}.result is invalid`);
}

// ---------- naval battle ----------

const SHIP_KINDS = ['caravel', 'carrack'];
const SHIP_ROLES = ['flagship', 'escort', 'merchant'];
const SHIP_SIDES = ['player', 'enemy'];
const SHIP_SAILS = ['furled', 'half', 'full'];
const SHIP_AMMO = ['round', 'chain', 'grape'];
const SHIP_STATUS = ['active', 'sunk', 'surrendered', 'captured', 'fled'];
const NAVAL_HOOKS = ['broadside-roll', 'evade-salvo', 'grapple-hook'];

export function serializeNavalBattle(state: NavalBattleState): string {
  const copy = cloneState(state);
  normalizeSignedZeros(copy);
  return JSON.stringify({ version: COMBAT_SNAPSHOT_VERSION, kind: 'naval-battle', state: copy });
}

export function restoreNavalBattle(raw: unknown): NavalBattleState {
  const label = 'naval';
  const s = parseSnapshot(raw, label, 'naval-battle');
  if (s.difficulty !== 'voyager' && s.difficulty !== 'captain') bad(label, 'difficulty is unknown');
  if (!['fighting', 'duel-pending', 'ended'].includes(s.phase as string)) bad(label, `phase is '${String(s.phase)}'`);
  if (![0, 0.25, 1].includes(s.timeScale as number)) bad(label, 'timeScale is invalid');
  if (!['line-ahead', 'wolfpack', 'convoy-screen'].includes(s.formation as string)) bad(label, 'formation is unknown');
  if (!Number.isSafeInteger(s.rng) || (s.rng as number) < 0 || (s.rng as number) >= 2 ** 32) bad(label, 'rng is not a uint32');
  for (const f of ['elapsedSec', 'tickRemainder', 'windFromDeg', 'baseWindFromDeg', 'windForce', 'assistBonus', 'fleetSlotsFree', 'seed']) {
    checkNum(s, f, '', label);
  }
  if (!Array.isArray(s.ships)) bad(label, 'ships is not an array');
  for (const side of SHIP_SIDES) {
    const n = (s.ships as unknown[]).filter((x) => isObj(x) && x.side === side).length;
    if (n < 1 || n > 8) bad(label, `ships has ${n} '${side}' ship(s), expected 1..8`);
  }
  const ids = new Set<string>();
  (s.ships as unknown[]).forEach((raw, i) => {
    const where = `ships[${i}]`;
    if (!isObj(raw)) bad(label, `${where} is not an object`);
    const ship = raw as unknown as BattleShip;
    if (typeof ship.id !== 'string' || ship.id.length === 0) bad(label, `${where}.id is missing`);
    if (ids.has(ship.id)) bad(label, `${where}.id '${ship.id}' is duplicated`);
    ids.add(ship.id);
    if (!SHIP_SIDES.includes(ship.side)) bad(label, `${where}.side is unknown`);
    if (!SHIP_KINDS.includes(ship.kind)) bad(label, `${where}.kind is unknown`);
    if (!SHIP_ROLES.includes(ship.role)) bad(label, `${where}.role is unknown`);
    if (!SHIP_SAILS.includes(ship.sail)) bad(label, `${where}.sail is unknown`);
    if (!SHIP_AMMO.includes(ship.ammo)) bad(label, `${where}.ammo is unknown`);
    if (!SHIP_STATUS.includes(ship.status)) bad(label, `${where}.status is unknown`);
    for (const f of ['hull', 'maxHull', 'crew', 'maxCrew', 'minCrew', 'guns', 'xNm', 'zNm', 'heading', 'targetHeading', 'rigDamage', 'reloadTimer', 'morale', 'grappleCooldown'] as const) {
      if (!fin(ship[f])) bad(label, `${where}.${f} is not finite`);
    }
    if (typeof ship.dismasted !== 'boolean') bad(label, `${where}.dismasted is not boolean`);
    if (!isObj(ship.ammoInventory)) bad(label, `${where}.ammoInventory is missing`);
    for (const a of SHIP_AMMO) {
      if (!fin(ship.ammoInventory[a as 'round'])) bad(label, `${where}.ammoInventory.${a} is not finite`);
    }
  });
  const shipById = (id: unknown) => (s.ships as BattleShip[]).find((x) => x.id === id);
  if (shipById(s.playerFlagshipId)?.side !== 'player') bad(label, 'playerFlagshipId does not reference a player ship');
  if (shipById(s.enemyFlagshipId)?.side !== 'enemy') bad(label, 'enemyFlagshipId does not reference an enemy ship');
  if (s.activeQte !== null) {
    if (!isObj(s.activeQte)) bad(label, 'activeQte is invalid');
    const aq = s.activeQte as Record<string, unknown>;
    if (!NAVAL_HOOKS.includes(aq.hook as string)) bad(label, 'activeQte.hook is unknown');
    checkQtePrompt(aq.prompt, 'activeQte.prompt', label);
  }
  if (s.phase === 'duel-pending') {
    if (!isObj(s.pendingDuel) || shipById((s.pendingDuel as Record<string, unknown>).enemyShipId)?.side !== 'enemy') bad(label, 'pendingDuel is missing or invalid');
  } else if (s.pendingDuel !== null) {
    bad(label, `pendingDuel is set while phase is '${String(s.phase)}'`);
  }
  if (s.phase === 'ended') {
    if (!isObj(s.outcome)) bad(label, 'outcome is missing while phase is ended');
  } else if (s.outcome !== null) {
    bad(label, `outcome is set while phase is '${String(s.phase)}'`);
  }
  if (!Array.isArray(s.events)) bad(label, 'events is not an array');
  if (!Array.isArray(s.prizeOrder)) bad(label, 'prizeOrder is not an array');
  if (!isObj(s.stats)) bad(label, 'stats is missing');
  const nstats = s.stats as Record<string, unknown>;
  for (const f of ['perfects', 'goods', 'misses']) checkNum(nstats, f, 'stats', label);
  if (typeof nstats.rareIntel !== 'boolean') bad(label, 'stats.rareIntel is not boolean');
  const copy = cloneState(s) as unknown as NavalBattleState;
  normalizeSignedZeros(copy);
  return copy;
}

// ---------- captain duel ----------

const DUEL_PHASES = ['neutral', 'telegraph', 'player-combo', 'ended'];
const DUEL_MOVES = ['slash', 'thrust', 'feint', 'pistol'];
const DUEL_ARMOR = ['light', 'medium', 'heavy'];

export function serializeCaptainDuel(state: CaptainDuelState): string {
  const copy = cloneState(state);
  normalizeSignedZeros(copy);
  return JSON.stringify({ version: COMBAT_SNAPSHOT_VERSION, kind: 'captain-duel', state: copy });
}

export function restoreCaptainDuel(raw: unknown): CaptainDuelState {
  const label = 'captain-duel';
  const s = parseSnapshot(raw, label, 'captain-duel');
  if (s.difficulty !== 'voyager' && s.difficulty !== 'captain') bad(label, 'difficulty is unknown');
  if (!DUEL_PHASES.includes(s.phase as string)) bad(label, `phase is '${String(s.phase)}'`);
  if (![0, 0.25, 1].includes(s.timeScale as number)) bad(label, 'timeScale is invalid');
  if (!Number.isSafeInteger(s.rng) || (s.rng as number) < 0 || (s.rng as number) >= 2 ** 32) bad(label, 'rng is not a uint32');
  for (const f of ['elapsedSec', 'tickRemainder', 'softCapSec', 'seed']) checkNum(s, f, '', label);
  if (!fin(s.momentum) || Math.abs(s.momentum as number) > 100) bad(label, 'momentum is not finite within [-100,100]');
  for (const side of ['player', 'enemy'] as const) {
    if (!isObj(s[side])) bad(label, `${side} duelist is missing`);
    const d = s[side] as Record<string, unknown>;
    if (typeof d.name !== 'string') bad(label, `${side}.name is not a string`);
    for (const f of ['swordsmanship', 'agility', 'weapon', 'crew', 'staggerSec']) checkNum(d, f, side, label);
    if (!DUEL_ARMOR.includes(d.armor as string)) bad(label, `${side}.armor is unknown`);
    if (!fin(d.charge) || (d.charge as number) < 0 || (d.charge as number) > 1) bad(label, `${side}.charge is out of [0,1]`);
    if (!fin(d.wounds) || (d.wounds as number) < 0 || (d.wounds as number) > 1) bad(label, `${side}.wounds is out of [0,1]`);
    if ((d.staggerSec as number) < 0) bad(label, `${side}.staggerSec is negative`);
    if (typeof d.pistolUsed !== 'boolean') bad(label, `${side}.pistolUsed is not boolean`);
  }
  if (s.phase === 'telegraph') {
    if (!isObj(s.telegraph)) bad(label, 'telegraph is missing in phase telegraph');
  } else if (s.telegraph !== null) {
    bad(label, `telegraph is set while phase is '${String(s.phase)}'`);
  }
  if (s.telegraph !== null && isObj(s.telegraph)) {
    const t = s.telegraph as Record<string, unknown>;
    if (!DUEL_MOVES.includes(t.move as string) || !DUEL_MOVES.includes(t.shownMove as string)) bad(label, 'telegraph.move is unknown');
    if (t.tell !== 'committed' && t.tell !== 'hesitant') bad(label, 'telegraph.tell is invalid');
    if (!fin(t.remainingSec)) bad(label, 'telegraph.remainingSec is not finite');
    if (typeof t.intent !== 'string') bad(label, 'telegraph.intent is not a string');
  }
  if (s.activeQte !== null) {
    if (!isObj(s.activeQte)) bad(label, 'activeQte is invalid');
    const aq = s.activeQte as Record<string, unknown>;
    if (aq.purpose !== 'counter' && aq.purpose !== 'combo') bad(label, 'activeQte.purpose is unknown');
    if (!DUEL_MOVES.includes(aq.move as string)) bad(label, 'activeQte.move is unknown');
    checkQtePrompt(aq.prompt, 'activeQte.prompt', label);
  }
  if (s.phase === 'ended') {
    if (!isObj(s.outcome)) bad(label, 'outcome is missing while phase is ended');
  } else if (s.outcome !== null) {
    bad(label, `outcome is set while phase is '${String(s.phase)}'`);
  }
  if (!Array.isArray(s.events)) bad(label, 'events is not an array');
  if (!isObj(s.stats)) bad(label, 'stats is missing');
  const dstats = s.stats as Record<string, unknown>;
  for (const f of ['perfectCounters', 'counters', 'hitsTaken', 'combos', 'perfectCombos', 'minMomentum']) checkNum(dstats, f, 'stats', label);
  const copy = cloneState(s) as unknown as CaptainDuelState;
  normalizeSignedZeros(copy);
  return copy;
}

// ---------- replay ----------

export type NavalReplayStep = { dt: number; commands?: readonly NavalCommand[] };
export type NavalReplayLog = { version: 1; initial: NavalBattleState; steps: readonly NavalReplayStep[] };
export type DuelReplayStep = { dt: number; commands?: readonly DuelCommand[] };
export type DuelReplayLog = { version: 1; initial: CaptainDuelState; steps: readonly DuelReplayStep[] };

export function createNavalReplayLog(initial: NavalBattleState): NavalReplayLog {
  return { version: 1, initial: cloneState(initial), steps: [] };
}

export function createDuelReplayLog(initial: CaptainDuelState): DuelReplayLog {
  return { version: 1, initial: cloneState(initial), steps: [] };
}

export function appendReplayStep<T extends { steps: readonly unknown[] }>(log: T, step: T['steps'][number]): T {
  return { ...log, steps: [...log.steps, step] };
}

function checkReplayLog(log: unknown, label: string): { initial: unknown; steps: unknown[] } {
  if (!isObj(log)) bad(label, 'replay log is not an object');
  const o = log as Record<string, unknown>;
  if (o.version !== COMBAT_SNAPSHOT_VERSION) bad(label, `replay log version is ${String(o.version)}, expected 1`);
  if (!Array.isArray(o.steps)) bad(label, 'replay log steps is not an array');
  return { initial: o.initial, steps: o.steps as unknown[] };
}

export function replayNavalBattle(log: NavalReplayLog): NavalBattleState {
  const { initial, steps } = checkReplayLog(log, 'naval');
  let state = restoreNavalBattle(initial);
  steps.forEach((raw, i) => {
    if (!isObj(raw) || !fin((raw as Record<string, unknown>).dt) || ((raw as Record<string, unknown>).dt as number) < 0) bad('naval', `steps[${i}].dt is not a finite >= 0`);
    const step = raw as { dt: number; commands?: readonly NavalCommand[] };
    state = stepNavalBattle(state, step.dt, step.commands ?? []);
  });
  return state;
}

export function replayCaptainDuel(log: DuelReplayLog): CaptainDuelState {
  const { initial, steps } = checkReplayLog(log, 'captain-duel');
  let state = restoreCaptainDuel(initial);
  steps.forEach((raw, i) => {
    if (!isObj(raw) || !fin((raw as Record<string, unknown>).dt) || ((raw as Record<string, unknown>).dt as number) < 0) bad('captain-duel', `steps[${i}].dt is not a finite >= 0`);
    const step = raw as { dt: number; commands?: readonly DuelCommand[] };
    state = stepCaptainDuel(state, step.dt, step.commands ?? []);
  });
  return state;
}
