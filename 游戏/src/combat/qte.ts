// Dual-difficulty QTE core (M-B §2.1): timing-bar, sequence and counter prompts.
// Pure functions only; every prompt is plain JSON data resolved by grade into a QtePayload.

import { cloneState } from './clone.ts';
import { nextRandom, randPick, seedRng, type RngHolder } from './rng.ts';

export type CombatDifficulty = 'voyager' | 'captain';
export type QteKind = 'timing-bar' | 'sequence' | 'counter';
export type QteGrade = 'miss' | 'good' | 'perfect';
export type QteStatus = 'pending' | QteGrade;
/** Abstract keys; the front end binds Space/J/K/arrows to them. */
export type QteKey = 'confirm' | 'up' | 'down' | 'left' | 'right' | 'parry' | 'dodge';

export interface QtePayload {
  damageMult: number;
  critChance: number;
  critMult: number;
  mitigation: number;
  incomingMult: number;
  dismastChance: number;
  lootMult: number;
  fameMult: number;
  intelDropBonus: number;
}

export interface QteTuning {
  greenWidth: number;
  perfectWidth: number;
  assistGreen: number;
  assistPerfect: number;
  cursorSpeed: number;
  barTimeLimitSec: number;
  stepTimeSec: number;
  assistStepTimeSec: number;
  perfectStepSec: number;
  counterGoodHalfWidthSec: number;
  counterPerfectHalfWidthSec: number;
  counterAssistGood: number;
  counterAssistPerfect: number;
  payload: Record<QteGrade, QtePayload>;
}

export const QTE_TUNING: Record<CombatDifficulty, QteTuning> = {
  voyager: {
    greenWidth: 0.3,
    perfectWidth: 0.08,
    assistGreen: 0.18, // +60% green at assist 1
    assistPerfect: 0.05,
    cursorSpeed: 0.9,
    barTimeLimitSec: 5,
    stepTimeSec: 1.6,
    assistStepTimeSec: 0.6,
    perfectStepSec: 0.5,
    counterGoodHalfWidthSec: 0.45,
    counterPerfectHalfWidthSec: 0.15,
    counterAssistGood: 0.2,
    counterAssistPerfect: 0.06,
    payload: {
      miss: { damageMult: 0.9, critChance: 0, critMult: 1, mitigation: 0.3, incomingMult: 1, dismastChance: 0, lootMult: 1, fameMult: 1, intelDropBonus: 0 },
      good: { damageMult: 1, critChance: 0.05, critMult: 1.2, mitigation: 0.4, incomingMult: 1, dismastChance: 0.03, lootMult: 1, fameMult: 1, intelDropBonus: 0 },
      perfect: { damageMult: 1.25, critChance: 0.15, critMult: 1.25, mitigation: 0.6, incomingMult: 1, dismastChance: 0.1, lootMult: 1, fameMult: 1, intelDropBonus: 0 },
    },
  },
  captain: {
    greenWidth: 0.18,
    perfectWidth: 0.05,
    assistGreen: 0.04, // +22% green at assist 1
    assistPerfect: 0.01,
    cursorSpeed: 1.4,
    barTimeLimitSec: 3.5,
    stepTimeSec: 1.0,
    assistStepTimeSec: 0.15,
    perfectStepSec: 0.3,
    counterGoodHalfWidthSec: 0.3,
    counterPerfectHalfWidthSec: 0.09,
    counterAssistGood: 0.06,
    counterAssistPerfect: 0.02,
    payload: {
      miss: { damageMult: 0.3, critChance: 0, critMult: 1, mitigation: 0, incomingMult: 1.35, dismastChance: 0, lootMult: 1, fameMult: 1, intelDropBonus: 0 },
      good: { damageMult: 1, critChance: 0.1, critMult: 1.4, mitigation: 0.45, incomingMult: 1, dismastChance: 0.15, lootMult: 1, fameMult: 1, intelDropBonus: 0 },
      perfect: { damageMult: 1.65, critChance: 0.5, critMult: 1.65, mitigation: 0.8, incomingMult: 1, dismastChance: 0.6, lootMult: 1.5, fameMult: 1.5, intelDropBonus: 0.25 },
    },
  },
} as const;

export interface QteResult {
  grade: QteGrade;
  payload: QtePayload;
  key: QteKey | null;
  hits: number;
  perfects: number;
  total: number;
  timedOut: boolean;
}

export interface QtePrompt {
  id: string;
  kind: QteKind;
  difficulty: CombatDifficulty;
  purpose: string;
  assistBonus: number;
  status: QteStatus;
  elapsedSec: number;
  timeLimitSec: number;
  // timing-bar
  cursor: number;
  cursorDir: 1 | -1;
  cursorSpeed: number;
  bounce: boolean;
  greenStart: number;
  greenEnd: number;
  perfectStart: number;
  perfectEnd: number;
  // sequence
  steps: QteKey[];
  stepIndex: number;
  stepElapsedSec: number;
  stepTimeLimitSec: number;
  perfectStepSec: number;
  stepGrades: QteGrade[];
  // counter
  acceptKeys: QteKey[];
  impactSec: number;
  goodHalfWidthSec: number;
  perfectHalfWidthSec: number;
  result: QteResult | null;
}

export interface CreateQteOptions {
  kind: QteKind;
  difficulty: CombatDifficulty;
  seed: number;
  id?: string;
  purpose?: string;
  assistBonus?: number;
  bounce?: boolean;
  greenCenter?: number;
  steps?: QteKey[];
  stepCount?: number;
  keyPool?: QteKey[];
  acceptKeys?: QteKey[];
  impactSec?: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function qtePayload(difficulty: CombatDifficulty, grade: QteGrade): QtePayload {
  return QTE_TUNING[difficulty].payload[grade];
}

/** Effective window sizes at a given assist bonus (for tests and the UI). */
export function qteWindows(difficulty: CombatDifficulty, assistBonus: number) {
  const t = QTE_TUNING[difficulty];
  const a = clamp01(assistBonus);
  return {
    greenWidth: t.greenWidth + t.assistGreen * a,
    perfectWidth: t.perfectWidth + t.assistPerfect * a,
    sequenceStepTimeSec: t.stepTimeSec + t.assistStepTimeSec * a,
    counterGoodHalfWidthSec: t.counterGoodHalfWidthSec + t.counterAssistGood * a,
    counterPerfectHalfWidthSec: t.counterPerfectHalfWidthSec + t.counterAssistPerfect * a,
    cursorSpeed: t.cursorSpeed,
    barTimeLimitSec: t.barTimeLimitSec,
    perfectStepSec: t.perfectStepSec,
  };
}

const DEFAULT_KEY_POOL: readonly QteKey[] = ['up', 'down', 'left', 'right'];
const DEFAULT_ACCEPT_KEYS: readonly QteKey[] = ['left', 'right'];

export function createQtePrompt(opts: CreateQteOptions): QtePrompt {
  const assist = clamp01(opts.assistBonus ?? 0);
  const w = qteWindows(opts.difficulty, assist);
  const holder: RngHolder = { rng: seedRng(opts.seed) };

  const prompt: QtePrompt = {
    id: opts.id ?? 'qte',
    kind: opts.kind,
    difficulty: opts.difficulty,
    purpose: opts.purpose ?? '',
    assistBonus: assist,
    status: 'pending',
    elapsedSec: 0,
    timeLimitSec: w.barTimeLimitSec,
    cursor: 0,
    cursorDir: 1,
    cursorSpeed: w.cursorSpeed,
    bounce: opts.bounce ?? false,
    greenStart: 0,
    greenEnd: 0,
    perfectStart: 0,
    perfectEnd: 0,
    steps: [],
    stepIndex: 0,
    stepElapsedSec: 0,
    stepTimeLimitSec: w.sequenceStepTimeSec,
    perfectStepSec: w.perfectStepSec,
    stepGrades: [],
    acceptKeys: [...(opts.acceptKeys ?? DEFAULT_ACCEPT_KEYS)],
    impactSec: opts.impactSec ?? 1,
    goodHalfWidthSec: w.counterGoodHalfWidthSec,
    perfectHalfWidthSec: w.counterPerfectHalfWidthSec,
    result: null,
  };

  if (opts.kind === 'timing-bar') {
    const green = w.greenWidth;
    const perfect = w.perfectWidth;
    // Seed decides the green centre when none is given, kept fully inside the bar.
    const raw = opts.greenCenter ?? green / 2 + nextRandom(holder) * (1 - green);
    const c = Math.max(green / 2, Math.min(1 - green / 2, raw));
    prompt.greenStart = c - green / 2;
    prompt.greenEnd = c + green / 2;
    const pc = (prompt.greenStart + prompt.greenEnd) / 2;
    prompt.perfectStart = Math.max(0, pc - perfect / 2);
    prompt.perfectEnd = Math.min(1, pc + perfect / 2);
  } else if (opts.kind === 'sequence') {
    const pool = opts.keyPool ?? DEFAULT_KEY_POOL;
    const steps = opts.steps ?? Array.from({ length: opts.stepCount ?? 3 }, () => randPick(holder, pool));
    prompt.steps = [...steps];
    prompt.stepGrades = [];
  }
  return prompt;
}

function resolve(qte: QtePrompt, grade: QteGrade, key: QteKey | null, timedOut: boolean): void {
  const hits = qte.stepGrades.filter((g) => g !== 'miss').length;
  const perfects = qte.stepGrades.filter((g) => g === 'perfect').length;
  qte.status = grade;
  qte.result = {
    grade,
    payload: qtePayload(qte.difficulty, grade),
    key,
    hits: qte.kind === 'sequence' ? hits : grade === 'miss' ? 0 : 1,
    perfects: qte.kind === 'sequence' ? perfects : grade === 'perfect' ? 1 : 0,
    total: qte.kind === 'sequence' ? qte.steps.length : 1,
    timedOut,
  };
}

function finishSequence(qte: QtePrompt): void {
  const hits = qte.stepGrades.filter((g) => g !== 'miss').length;
  const perfects = qte.stepGrades.filter((g) => g === 'perfect').length;
  const total = qte.steps.length;
  let grade: QteGrade;
  if (perfects === total) grade = 'perfect';
  else if (qte.difficulty === 'voyager') grade = hits >= Math.ceil(total / 2) ? 'good' : 'miss';
  else grade = hits === total ? 'good' : 'miss';
  resolve(qte, grade, null, false);
}

/** Advance the prompt by dt × timeScale sim-seconds. Resolved prompts return unchanged. */
export function stepQte(qte: QtePrompt, dt: number, timeScale = 1): QtePrompt {
  if (qte.status !== 'pending') return qte;
  const next = cloneState(qte);
  const adv = dt * timeScale;
  if (adv <= 0) return next;
  next.elapsedSec += adv;

  if (next.kind === 'timing-bar') {
    next.cursor += next.cursorDir * next.cursorSpeed * adv;
    if (next.bounce) {
      while (next.cursor > 1 || next.cursor < 0) {
        if (next.cursor > 1) { next.cursor = 2 - next.cursor; next.cursorDir = -1; }
        else if (next.cursor < 0) { next.cursor = -next.cursor; next.cursorDir = 1; }
      }
    } else if (next.cursor >= 1) {
      next.cursor = 1;
      resolve(next, 'miss', null, true);
      return next;
    }
    if (next.elapsedSec >= next.timeLimitSec) resolve(next, 'miss', null, true);
  } else if (next.kind === 'sequence') {
    next.stepElapsedSec += adv;
    if (next.stepElapsedSec >= next.stepTimeLimitSec) {
      if (next.difficulty === 'captain') {
        resolve(next, 'miss', null, true);
      } else {
        next.stepGrades.push('miss');
        next.stepIndex += 1;
        next.stepElapsedSec = 0;
        if (next.stepIndex >= next.steps.length) finishSequence(next);
      }
    }
  } else {
    // counter
    if (next.elapsedSec > next.impactSec + next.goodHalfWidthSec) resolve(next, 'miss', null, true);
  }
  return next;
}

export function submitQteInput(qte: QtePrompt, key: QteKey): { qte: QtePrompt; status: QteStatus; payload: QtePayload | null } {
  if (qte.status !== 'pending') {
    return { qte, status: qte.status, payload: qte.result ? qte.result.payload : null };
  }
  // A timing-bar only listens to 'confirm'; any other key leaves it pending.
  if (qte.kind === 'timing-bar' && key !== 'confirm') return { qte, status: 'pending', payload: null };
  const next = cloneState(qte);

  if (next.kind === 'timing-bar') {
    const inPerfect = next.cursor >= next.perfectStart && next.cursor <= next.perfectEnd;
    const inGreen = next.cursor >= next.greenStart && next.cursor <= next.greenEnd;
    resolve(next, inPerfect ? 'perfect' : inGreen ? 'good' : 'miss', key, false);
  } else if (next.kind === 'sequence') {
    const expected = next.steps[next.stepIndex];
    if (key !== expected) {
      if (next.difficulty === 'captain') {
        resolve(next, 'miss', key, false);
      } else {
        next.stepGrades.push('miss');
        next.stepIndex += 1;
        next.stepElapsedSec = 0;
        if (next.stepIndex >= next.steps.length) finishSequence(next);
      }
    } else {
      next.stepGrades.push(next.stepElapsedSec <= next.perfectStepSec ? 'perfect' : 'good');
      next.stepIndex += 1;
      next.stepElapsedSec = 0;
      if (next.stepIndex >= next.steps.length) finishSequence(next);
    }
    if (next.result) next.result.key = key;
  } else {
    // counter: press graded by distance from the impact instant.
    if (!next.acceptKeys.includes(key)) {
      resolve(next, 'miss', key, false);
    } else {
      const d = Math.abs(next.elapsedSec - next.impactSec);
      resolve(next, d <= next.perfectHalfWidthSec ? 'perfect' : d <= next.goodHalfWidthSec ? 'good' : 'miss', key, false);
    }
  }
  return { qte: next, status: next.status, payload: next.result ? next.result.payload : null };
}
