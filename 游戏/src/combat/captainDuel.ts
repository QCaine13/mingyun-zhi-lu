// Semi-real-time captain duel (M-B §2.3): tug-of-war momentum, charge bars, telegraphed
// enemy attacks countered by QTE, player combos resolved by sequence/timing QTEs.
// Same time model as the naval battle: fixed 0.05 s ticks, pure steps, seeded rolls.

import { cloneState } from './clone.ts';
import { nextRandom, seedRng, weightedPick } from './rng.ts';
import {
  createQtePrompt,
  stepQte,
  submitQteInput,
  type CombatDifficulty,
  type QteGrade,
  type QteKey,
  type QtePrompt,
} from './qte.ts';

export type DuelMove = 'slash' | 'thrust' | 'feint' | 'pistol';
export type DuelArmor = 'light' | 'medium' | 'heavy';
export type DuelTimeScale = 0 | 0.25 | 1;

export interface Duelist {
  name: string;
  swordsmanship: number;
  agility: number;
  weapon: number;
  armor: DuelArmor;
  crew: number;
  hasPistol?: boolean;
}

export interface DuelistState extends Duelist {
  charge: number;
  wounds: number;
  staggerSec: number;
  pistolUsed: boolean;
}

export interface DuelMoveSpec {
  weight: number;
  telegraphSec: number;
  hit: number;
  push: number;
  steps: number;
  intent: string;
  best: QteKey;
  ok: QteKey | null;
}

export const DUEL_MOVES: Record<DuelMove, DuelMoveSpec> = {
  slash: { weight: 4, telegraphSec: 0.9, hit: 30, push: 22, steps: 3, intent: 'slash-high', best: 'parry', ok: 'dodge' },
  thrust: { weight: 3, telegraphSec: 0.7, hit: 24, push: 18, steps: 2, intent: 'thrust-low', best: 'dodge', ok: 'parry' },
  feint: { weight: 2, telegraphSec: 0.8, hit: 12, push: 10, steps: 3, intent: 'feint', best: 'dodge', ok: null },
  pistol: { weight: 1, telegraphSec: 1.1, hit: 45, push: 30, steps: 0, intent: 'pistol-draw', best: 'dodge', ok: null },
} as const;

export const DUEL_TUNING = {
  tickSec: 0.05,
  chargeBase: 0.25,
  agilityChargeSpan: 0.8,
  agilityChargeFloor: 0.6,
  armorCharge: { light: 1.15, medium: 1, heavy: 0.8 },
  armorTaken: { light: 1.1, medium: 1, heavy: 0.8 },
  initialClamp: 15,
  crewTerm: 10,
  powerTerm: 10,
  ratioClampLo: 0.4,
  ratioClampHi: 2.5,
  voyagerStatBase: 0.25,
  voyagerStatSpan: 0.75,
  captainStatBase: 0.5,
  captainStatSpan: 0.5,
  captainTelegraphMult: 0.75,
  counter: {
    voyager: { missHitMult: 0.6, goodPush: 4, perfectMinPush: 0, perfectHitMult: 0.8, perfectMaxPush: 30, staggerSec: 1.5 },
    captain: { missHitMult: 1.0, goodPush: 2, perfectMinPush: 30, perfectHitMult: 1.4, perfectMaxPush: 45, staggerSec: 2.5 },
  },
  woundPerMomentum: 200,
  softCapSec: 90,
  softCapDriftPerSec: 4,
  grappleMomentumBonus: 15,
  captainLootPerPerfectPair: 0.5,
  captainPerfectCountersForFullLoot: 2,
  fameBonus: { voyager: 30, captain: 80 },
  spiritXp: { voyager: 25, captain: 60 },
} as const;

export interface CaptainDuelState {
  difficulty: CombatDifficulty;
  seed: number;
  rng: number;
  elapsedSec: number;
  tickRemainder: number;
  softCapSec: number;
  timeScale: DuelTimeScale;
  momentum: number;
  player: DuelistState;
  enemy: DuelistState;
  phase: 'neutral' | 'telegraph' | 'player-combo' | 'ended';
  telegraph: { move: DuelMove; shownMove: DuelMove; intent: string; tell: 'committed' | 'hesitant'; remainingSec: number } | null;
  activeQte: { purpose: 'counter' | 'combo'; move: DuelMove; prompt: QtePrompt } | null;
  stats: { perfectCounters: number; counters: number; hitsTaken: number; combos: number; perfectCombos: number; minMomentum: number };
  events: DuelEvent[];
  outcome: DuelOutcome | null;
}

export type DuelEvent =
  | { type: 'telegraph'; move: DuelMove; shownMove: DuelMove; intent: string; tell: 'committed' | 'hesitant' }
  | { type: 'qte-opened'; purpose: 'counter' | 'combo'; move: DuelMove }
  | { type: 'counter-resolved'; move: DuelMove; grade: QteGrade; key: QteKey | null }
  | { type: 'combo-resolved'; move: DuelMove; grade: QteGrade; momentumGain: number; crit: boolean }
  | { type: 'stagger'; side: 'player' | 'enemy' }
  | { type: 'command-rejected'; command: DuelCommand; reason: string }
  | { type: 'duel-ended'; winner: 'player' | 'enemy'; byTimeout: boolean };

export type DuelCommand =
  | { type: 'attack'; move: DuelMove }
  | { type: 'qteInput'; key: QteKey }
  | { type: 'timeScale'; value: DuelTimeScale };

export interface DuelOutcome {
  winner: 'player' | 'enemy';
  won: boolean;
  elapsedSec: number;
  finalMomentum: number;
  playerWoundRatio: number;
  enemyWoundRatio: number;
  perfectCounters: number;
  reversal: boolean;
  lootMult: number;
  fameBonus: number;
  spiritXp: number;
  byTimeout: boolean;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const T = DUEL_TUNING;

export function duelPower(d: Duelist): number {
  return d.swordsmanship * 0.6 + d.weapon * 0.4;
}

export function duelAssist(d: Duelist): number {
  return clamp(duelPower(d) / 100, 0, 1);
}

/** The 75% / 50% stat-fallback rule. */
function statFactor(ownPower: number, otherPower: number, difficulty: CombatDifficulty): number {
  const ratio = clamp(ownPower / Math.max(1, otherPower), T.ratioClampLo, T.ratioClampHi);
  return difficulty === 'voyager' ? T.voyagerStatBase + T.voyagerStatSpan * ratio : T.captainStatBase + T.captainStatSpan * ratio;
}

function chargeRate(d: Duelist): number {
  return T.chargeBase * (T.agilityChargeFloor + T.agilityChargeSpan * (d.agility / 100)) * T.armorCharge[d.armor];
}

export function createCaptainDuel(opts: {
  seed: number;
  difficulty: CombatDifficulty;
  player: Duelist;
  enemy: Duelist;
  initialMomentumBonus?: number;
  initialMomentum?: number;
  softCapSec?: number;
}): CaptainDuelState {
  const mk = (d: Duelist): DuelistState => ({ ...d, charge: 0, wounds: 0, staggerSec: 0, pistolUsed: false });
  const player = mk(opts.player);
  const enemy = mk(opts.enemy);
  let momentum: number;
  if (opts.initialMomentum !== undefined) {
    momentum = opts.initialMomentum;
  } else {
    const crewTerm = T.crewTerm * ((player.crew - enemy.crew) / Math.max(1, player.crew + enemy.crew));
    const powerTerm = (T.powerTerm * (duelPower(player) - duelPower(enemy))) / 100;
    momentum = clamp(crewTerm + powerTerm, -T.initialClamp, T.initialClamp) + (opts.initialMomentumBonus ?? 0);
  }
  return {
    difficulty: opts.difficulty,
    seed: opts.seed,
    rng: seedRng(opts.seed),
    elapsedSec: 0,
    tickRemainder: 0,
    softCapSec: opts.softCapSec ?? T.softCapSec,
    timeScale: 1,
    momentum: clamp(momentum, -100, 100),
    player,
    enemy,
    phase: 'neutral',
    telegraph: null,
    activeQte: null,
    stats: { perfectCounters: 0, counters: 0, hitsTaken: 0, combos: 0, perfectCombos: 0, minMomentum: clamp(momentum, -100, 100) },
    events: [],
    outcome: null,
  };
}

function endDuel(duel: CaptainDuelState, byTimeout: boolean): void {
  const won = duel.momentum > 0 || (duel.momentum === 0 && duel.difficulty === 'voyager');
  duel.phase = 'ended';
  const perfectCounters = duel.stats.perfectCounters;
  const captain = duel.difficulty === 'captain';
  duel.outcome = {
    winner: won ? 'player' : 'enemy',
    won,
    elapsedSec: duel.elapsedSec,
    finalMomentum: duel.momentum,
    playerWoundRatio: duel.player.wounds,
    enemyWoundRatio: duel.enemy.wounds,
    perfectCounters,
    reversal: won && duel.stats.minMomentum <= -50,
    lootMult: captain ? 1 + T.captainLootPerPerfectPair * Math.min(1, perfectCounters / T.captainPerfectCountersForFullLoot) : 1,
    fameBonus: Math.floor(T.fameBonus[duel.difficulty] * (won ? 1 : 0.5)),
    spiritXp: Math.floor(T.spiritXp[duel.difficulty] * (won ? 1 : 0.4)),
    byTimeout,
  };
  duel.events.push({ type: 'duel-ended', winner: won ? 'player' : 'enemy', byTimeout });
}

function pushMomentum(duel: CaptainDuelState, delta: number): void {
  duel.momentum = clamp(duel.momentum + delta, -100, 100);
  duel.stats.minMomentum = Math.min(duel.stats.minMomentum, duel.momentum);
  if (delta > 0) duel.enemy.wounds = clamp(duel.enemy.wounds + delta / T.woundPerMomentum, 0, 1);
  else duel.player.wounds = clamp(duel.player.wounds - delta / T.woundPerMomentum, 0, 1);
  if (duel.momentum >= 100 || duel.momentum <= -100) endDuel(duel, duel.elapsedSec > duel.softCapSec);
}

function openCounterQte(duel: CaptainDuelState): void {
  const prompt = createQtePrompt({
    kind: 'counter',
    difficulty: duel.difficulty,
    seed: nextRandom(duel) * 0xffffffff,
    purpose: 'counter',
    assistBonus: duelAssist(duel.player),
    acceptKeys: ['parry', 'dodge'],
    impactSec: duel.telegraph!.remainingSec,
  });
  duel.activeQte = { purpose: 'counter', move: duel.telegraph!.move, prompt };
  duel.events.push({ type: 'qte-opened', purpose: 'counter', move: duel.telegraph!.move });
}

function pickEnemyMove(duel: CaptainDuelState): DuelMove {
  const moves: DuelMove[] = ['slash', 'thrust', 'feint', 'pistol'];
  const weights = moves.map((m) => {
    if (m === 'pistol' && (!duel.enemy.hasPistol || duel.enemy.pistolUsed)) return 0;
    return DUEL_MOVES[m].weight;
  });
  const i = weightedPick(duel, weights);
  return moves[i < 0 ? 0 : i];
}

function startTelegraph(duel: CaptainDuelState): void {
  const move = pickEnemyMove(duel);
  duel.enemy.charge = 0; // the full charge is spent on this attack
  if (move === 'pistol') duel.enemy.pistolUsed = true;
  let shownMove = move;
  let intent = DUEL_MOVES[move].intent;
  let tell: 'committed' | 'hesitant' = 'committed';
  if (move === 'feint') {
    const others: DuelMove[] = ['slash', 'thrust'];
    shownMove = others[Math.floor(nextRandom(duel) * others.length)];
    intent = `${DUEL_MOVES[shownMove].intent}-feint`;
    tell = 'hesitant';
  }
  const telegraphSec = DUEL_MOVES[move].telegraphSec * (duel.difficulty === 'captain' ? T.captainTelegraphMult : 1);
  duel.telegraph = { move, shownMove, intent, tell, remainingSec: telegraphSec };
  duel.phase = 'telegraph';
  duel.events.push({ type: 'telegraph', move, shownMove, intent, tell });
  openCounterQte(duel);
}

function resolveCounter(duel: CaptainDuelState, prompt: QtePrompt, move: DuelMove): void {
  const spec = DUEL_MOVES[move];
  const raw = prompt.result!;
  const key = raw.key;
  // The move matrix: ok key caps at good, a useless key always misses.
  let grade: QteGrade = raw.grade;
  if (key === spec.best) {
    // timing grade stands
  } else if (spec.ok !== null && key === spec.ok) {
    grade = grade === 'perfect' ? 'good' : grade;
  } else {
    grade = 'miss';
  }
  const hit = spec.hit * statFactor(duelPower(duel.enemy), duelPower(duel.player), duel.difficulty) * T.armorTaken[duel.player.armor];
  const c = T.counter[duel.difficulty];
  duel.stats.counters += 1;
  if (grade === 'miss') {
    duel.stats.hitsTaken += 1;
    pushMomentum(duel, -c.missHitMult * hit);
  } else if (grade === 'good') {
    pushMomentum(duel, c.goodPush);
  } else {
    duel.stats.perfectCounters += 1;
    const push = clamp(c.perfectHitMult * hit, c.perfectMinPush, c.perfectMaxPush);
    pushMomentum(duel, push);
    duel.enemy.staggerSec = c.staggerSec;
    duel.events.push({ type: 'stagger', side: 'enemy' });
  }
  duel.events.push({ type: 'counter-resolved', move, grade, key });
}

function resolveCombo(duel: CaptainDuelState, prompt: QtePrompt, move: DuelMove): void {
  const spec = DUEL_MOVES[move];
  const grade = prompt.result!.grade;
  const payload = prompt.result!.payload;
  const crit = nextRandom(duel) < payload.critChance;
  const gain = spec.push
    * statFactor(duelPower(duel.player), duelPower(duel.enemy), duel.difficulty)
    * payload.damageMult
    * (crit ? payload.critMult : 1)
    * T.armorTaken[duel.enemy.armor];
  duel.stats.combos += 1;
  if (grade === 'perfect') duel.stats.perfectCombos += 1;
  pushMomentum(duel, gain);
  duel.events.push({ type: 'combo-resolved', move, grade, momentumGain: gain, crit });
}

function checkQteResolution(duel: CaptainDuelState): void {
  const aq = duel.activeQte;
  if (!aq || aq.prompt.status === 'pending') return;
  const prompt = aq.prompt;
  duel.activeQte = null;
  if (aq.purpose === 'counter') {
    resolveCounter(duel, prompt, aq.move);
    // The exchange is decided: no stale telegraph survives the resolution.
    duel.telegraph = null;
    if (duel.phase !== 'ended') duel.phase = 'neutral';
  } else {
    resolveCombo(duel, prompt, aq.move);
    if (duel.phase !== 'ended') duel.phase = 'neutral';
  }
}

function applyCommand(duel: CaptainDuelState, cmd: DuelCommand): void {
  if (cmd.type === 'timeScale') {
    duel.timeScale = cmd.value;
    return;
  }
  if (duel.phase === 'ended') return;
  if (cmd.type === 'qteInput') {
    if (duel.timeScale === 0) {
      duel.events.push({ type: 'command-rejected', command: cmd, reason: 'paused' });
      return;
    }
    if (!duel.activeQte) {
      duel.events.push({ type: 'command-rejected', command: cmd, reason: 'no-qte' });
      return;
    }
    const res = submitQteInput(duel.activeQte.prompt, cmd.key);
    duel.activeQte.prompt = res.qte;
    checkQteResolution(duel);
    return;
  }
  // attack
  if (duel.phase !== 'neutral' || duel.player.charge < 1 || duel.activeQte) {
    duel.events.push({ type: 'command-rejected', command: cmd, reason: 'not-ready' });
    return;
  }
  if (cmd.move === 'pistol' && (!duel.player.hasPistol || duel.player.pistolUsed)) {
    duel.events.push({ type: 'command-rejected', command: cmd, reason: 'no-pistol' });
    return;
  }
  const spec = DUEL_MOVES[cmd.move];
  duel.player.charge = 0;
  duel.phase = 'player-combo';
  if (cmd.move === 'pistol') duel.player.pistolUsed = true;
  const prompt = createQtePrompt({
    kind: cmd.move === 'pistol' ? 'timing-bar' : 'sequence',
    difficulty: duel.difficulty,
    seed: nextRandom(duel) * 0xffffffff,
    purpose: 'combo',
    assistBonus: duelAssist(duel.player),
    stepCount: spec.steps,
    bounce: true,
  });
  duel.activeQte = { purpose: 'combo', move: cmd.move, prompt };
  duel.events.push({ type: 'qte-opened', purpose: 'combo', move: cmd.move });
}

function tickDuel(duel: CaptainDuelState): void {
  duel.elapsedSec += T.tickSec;
  // Charge: staggered sides never charge; the player waits out a telegraph,
  // the enemy waits out the player's combo.
  if (duel.player.staggerSec <= 0 && duel.phase !== 'telegraph') duel.player.charge = Math.min(1, duel.player.charge + chargeRate(duel.player) * T.tickSec);
  if (duel.enemy.staggerSec <= 0 && duel.phase !== 'player-combo') duel.enemy.charge = Math.min(1, duel.enemy.charge + chargeRate(duel.enemy) * T.tickSec);
  duel.player.staggerSec = Math.max(0, duel.player.staggerSec - T.tickSec);
  duel.enemy.staggerSec = Math.max(0, duel.enemy.staggerSec - T.tickSec);

  if (duel.phase === 'telegraph' && duel.telegraph) {
    duel.telegraph.remainingSec -= T.tickSec;
    if (duel.telegraph.remainingSec <= 0) {
      duel.telegraph = null;
      duel.phase = 'neutral';
    }
  }
  if (duel.phase === 'neutral' && !duel.activeQte && duel.enemy.staggerSec <= 0 && duel.enemy.charge >= 1) startTelegraph(duel);

  if (duel.activeQte) {
    duel.activeQte.prompt = stepQte(duel.activeQte.prompt, T.tickSec, 1);
    checkQteResolution(duel);
  }
  // Soft cap: drift toward the leader so every duel ends.
  if (duel.phase !== 'ended' && duel.elapsedSec > duel.softCapSec) {
    const dir = duel.momentum > 0 ? 1 : duel.momentum < 0 ? -1 : duel.difficulty === 'voyager' ? 1 : -1;
    duel.momentum = clamp(duel.momentum + dir * T.softCapDriftPerSec * T.tickSec, -100, 100);
    if (duel.momentum >= 100 || duel.momentum <= -100) endDuel(duel, true);
  }
}

export function stepCaptainDuel(duel: CaptainDuelState, dt: number, commands: readonly DuelCommand[] = []): CaptainDuelState {
  const next = cloneState(duel);
  next.events = [];
  if (next.phase === 'ended') return next;
  for (const cmd of commands) applyCommand(next, cmd);
  if (next.outcome) return next;
  const eff = next.timeScale === 0 ? 0 : next.activeQte ? 1 : next.timeScale;
  if (eff <= 0) return next;
  next.tickRemainder += dt * eff;
  while (next.tickRemainder + 1e-12 >= T.tickSec) {
    next.tickRemainder = Math.max(0, next.tickRemainder - T.tickSec);
    tickDuel(next);
    if (next.outcome) break;
  }
  return next;
}

export function captainDuelView(duel: CaptainDuelState) {
  return {
    elapsedSec: duel.elapsedSec,
    momentum: duel.momentum,
    phase: duel.phase,
    timeScale: duel.timeScale,
    playerCharge: duel.player.charge,
    enemyCharge: duel.enemy.charge,
    playerWounds: duel.player.wounds,
    enemyWounds: duel.enemy.wounds,
    telegraph: duel.telegraph ? { shownMove: duel.telegraph.shownMove, intent: duel.telegraph.intent, tell: duel.telegraph.tell, remainingSec: duel.telegraph.remainingSec } : null,
    activeQte: duel.activeQte ? { purpose: duel.activeQte.purpose, prompt: duel.activeQte.prompt } : null,
    outcome: duel.outcome,
  };
}
