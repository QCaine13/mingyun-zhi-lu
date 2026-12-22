// 解谜结果 → PlayState 桥接：名声、港口信任、地理发现与 6 名核心航海士入队，全部幂等。
// Pure TypeScript. Reads src/play types and pure functions only; never mutates its inputs.
// Settlement goes through progress.ts first, so a result already recorded there is never paid twice.
import { CORE_OFFICERS, type OfficerState } from '../play/officers.ts';
import type { PlayState } from '../play/playerState.ts';
import { addPortTrust } from '../play/ports.ts';
import { addLog, reducePlay, type PlayReduction } from '../play/reducer.ts';
import type { DebateCase, DebateState } from './debate.ts';
import type { ExpeditionLevel, ExpeditionState } from './expedition.ts';
import type { MateId } from './journal.ts';
import type { LaytonPuzzle, PuzzleSession } from './laytonBox.ts';
import { recordDebateSolved, recordExpeditionCleared, recordPuzzleSolved, type PuzzleProgressSnapshot } from './progress.ts';

export const PUZZLE_BRIDGE_TUNING = {
  /** adventure fame for a first Layton solve */
  laytonFame: 15,
  /** extra fame when solved without unlocking any hint */
  laytonNoHintBonusFame: 10,
  /** loyalty for a mate who joins through a puzzle that does not state one */
  defaultMateLoyalty: 70,
  /** loyalty gained when the mate already sails with the fleet */
  existingMateLoyaltyGain: 15,
  maxLoyalty: 100,
} as const;

export type PuzzleBridgeResult = {
  /** true only when this call paid out (first settlement) */
  applied: boolean;
  playState: PlayState;
  progress: PuzzleProgressSnapshot;
  message?: string;
};

function newMate(mateId: MateId, loyalty: number): OfficerState {
  const def = CORE_OFFICERS[mateId];
  return {
    ...def,
    skills: { ...def.skills },
    id: mateId,
    level: 1,
    xp: 0,
    loyalty: Math.max(0, Math.min(PUZZLE_BRIDGE_TUNING.maxLoyalty, loyalty)),
    assignedShipId: null,
    assignedRole: null,
    equipment: {},
  };
}

/**
 * Enlist a mate, or — if they already sail with the fleet (recruited in port, trained, equipped, posted) —
 * only raise loyalty. Experience, level, equipment and post are never touched. Mutates `next` (a reducePlay draft).
 */
function enlistOrHonor(next: PlayState, mateId: MateId, loyalty: number): string {
  const existing = Object.hasOwn(next.officers, mateId) ? next.officers[mateId] : undefined;
  const zh = CORE_OFFICERS[mateId].zh;
  if (existing) {
    existing.loyalty = Math.min(PUZZLE_BRIDGE_TUNING.maxLoyalty, existing.loyalty + PUZZLE_BRIDGE_TUNING.existingMateLoyaltyGain);
    return `${zh}更加信赖你（忠诚 +${PUZZLE_BRIDGE_TUNING.existingMateLoyaltyGain}）。`;
  }
  next.officers[mateId] = newMate(mateId, loyalty);
  return `${zh}加入舰队。`;
}

function unchanged(playState: PlayState, progress: PuzzleProgressSnapshot): PuzzleBridgeResult {
  return { applied: false, playState, progress };
}

/** One structuredClone via reducePlay; `update` pushes log fragments, written as a single log line. */
function settle(
  playState: PlayState,
  progress: PuzzleProgressSnapshot,
  currentDay: number,
  headline: string,
  update: (next: PlayState, parts: string[]) => void,
): PuzzleBridgeResult {
  const parts = [headline];
  const r = reducePlay(playState, headline, (next) => {
    update(next, parts);
    addLog(next, currentDay, parts.join(''));
  });
  // reducePlay always succeeds; the guard keeps the union narrowing honest
  if (!r.ok) throw new Error(r.reason);
  return { applied: true, playState: r.state, progress, message: parts.join('') };
}

export function applyDebateOutcomeToPlayState(
  playState: PlayState,
  progress: PuzzleProgressSnapshot,
  debateCase: DebateCase,
  state: DebateState,
  currentDay: number,
): PuzzleBridgeResult {
  const rec = recordDebateSolved(progress, debateCase, state);
  if (!rec.newlySolved || !rec.rewards) return unchanged(playState, progress);
  const rewards = rec.rewards;
  return settle(playState, rec.progress, currentDay, `「${debateCase.zh}」结案，冒险名声 +${rewards.fame}。`, (next, parts) => {
    next.fame.adventure += rewards.fame;
    for (const t of rewards.portTrust) addPortTrust(next, t.portId, t.delta);
    parts.push(enlistOrHonor(next, rewards.unlocksMateId, rewards.mateLoyalty));
  });
}

export function applyLaytonOutcomeToPlayState(
  playState: PlayState,
  progress: PuzzleProgressSnapshot,
  puzzle: LaytonPuzzle,
  session: PuzzleSession,
  currentDay: number,
): PuzzleBridgeResult {
  const rec = recordPuzzleSolved(progress, puzzle, session);
  if (!rec.newlySolved || !rec.reward) return unchanged(playState, progress);
  const mate = rec.reward.unlocksMateId;
  const fame = PUZZLE_BRIDGE_TUNING.laytonFame + (session.hintLevel === 0 ? PUZZLE_BRIDGE_TUNING.laytonNoHintBonusFame : 0);
  return settle(playState, rec.progress, currentDay, `解开「${puzzle.title}」，冒险名声 +${fame}。`, (next, parts) => {
    next.fame.adventure += fame;
    if (mate) parts.push(enlistOrHonor(next, mate, PUZZLE_BRIDGE_TUNING.defaultMateLoyalty));
  });
}

export function applyExpeditionOutcomeToPlayState(
  playState: PlayState,
  progress: PuzzleProgressSnapshot,
  level: ExpeditionLevel,
  state: ExpeditionState,
  currentDay: number,
): PuzzleBridgeResult {
  const rec = recordExpeditionCleared(progress, level, state);
  if (!rec.newlyCleared || !rec.rewards) return unchanged(playState, progress);
  const rewards = rec.rewards;
  const headline = `探明「${level.zh}」，获得「${rewards.trinket.zh}」，冒险名声 +${rewards.fameTotal}。`;
  return settle(playState, rec.progress, currentDay, headline, (next, parts) => {
    next.fame.adventure += rewards.fameTotal;
    // keep an existing record (it may already be reported for its bounty)
    if (!next.discoveries[rewards.discoveryId]) {
      next.discoveries[rewards.discoveryId] = { discoveredDay: Math.floor(currentDay), reported: false };
    }
    parts.push(enlistOrHonor(next, rewards.unlocksMateId, PUZZLE_BRIDGE_TUNING.defaultMateLoyalty));
  });
}

/**
 * Reconcile: every mate the puzzle progress has unlocked must exist in PlayState.officers.
 * Repairs saves where progress was written but the officer was not. Existing officers are left untouched.
 */
export function syncUnlockedMatesToPlayState(playState: PlayState, progress: PuzzleProgressSnapshot, currentDay: number): PlayReduction {
  const missing = progress.unlockedMateIds.filter((id) => Object.hasOwn(CORE_OFFICERS, id) && !Object.hasOwn(playState.officers, id));
  if (missing.length === 0) return { ok: true, message: '航海士名册已与解谜进度一致。', state: playState };
  return reducePlay(
    playState,
    `补录航海士：${missing.map((id) => CORE_OFFICERS[id].zh).join('、')}。`,
    (next) => {
      for (const id of missing) next.officers[id] = newMate(id, PUZZLE_BRIDGE_TUNING.defaultMateLoyalty);
    },
    currentDay,
  );
}
