// 解谜战役统一进度快照：纯 JSON，幂等结算，防刷奖励，脏数据安全恢复。
// Pure data + pure functions. Plain-node importable: no DOM / three.js. Does not touch src/game/save.ts.
import { DEBATE_CASES, debateRewards, type DebateCase, type DebateRewards, type DebateState } from './debate.ts';
import { EXPEDITIONS, expeditionRewards, type ExpeditionLevel, type ExpeditionOutcome, type ExpeditionState } from './expedition.ts';
import {
  CHART_TARGETS,
  JOURNAL_CLUES,
  MATE_IDS,
  MAX_HINT_COINS,
  addHintCoin,
  createJournal,
  type JournalState,
  type MateId,
} from './journal.ts';
import { LAYTON_PUZZLES, puzzleReward, type LaytonPuzzle, type PuzzleReward, type PuzzleSession } from './laytonBox.ts';

export const PUZZLE_PROGRESS_VERSION = 1;

export type PuzzleProgressSnapshot = {
  version: 1;
  journal: JournalState;
  solvedDebateCaseIds: string[];
  solvedPuzzleIds: string[];
  clearedExpeditionIds: string[];
  unlockedMateIds: MateId[];
  /** `debate:<id>` / `puzzle:<id>` / `expedition:<id>` — a reward is paid at most once */
  claimedRewardIds: string[];
};

export function createPuzzleProgress(hintCoins?: number): PuzzleProgressSnapshot {
  return {
    version: 1,
    journal: createJournal(hintCoins),
    solvedDebateCaseIds: [],
    solvedPuzzleIds: [],
    clearedExpeditionIds: [],
    unlockedMateIds: [],
    claimedRewardIds: [],
  };
}

function withMate(progress: PuzzleProgressSnapshot, mate: MateId | undefined): PuzzleProgressSnapshot {
  if (!mate || progress.unlockedMateIds.includes(mate)) return progress;
  return { ...progress, unlockedMateIds: [...progress.unlockedMateIds, mate] };
}

function withClaim(progress: PuzzleProgressSnapshot, claimId: string): PuzzleProgressSnapshot {
  return { ...progress, claimedRewardIds: [...progress.claimedRewardIds, claimId] };
}

export type DebateRecordResult = { progress: PuzzleProgressSnapshot; newlySolved: boolean; rewards?: DebateRewards };

/** Register a solved case once; rewards are returned only the first time. */
export function recordDebateSolved(progress: PuzzleProgressSnapshot, debateCase: DebateCase, state: DebateState): DebateRecordResult {
  const rewards = state.caseId === debateCase.id ? debateRewards(state, debateCase) : undefined;
  const claimId = `debate:${debateCase.id}`;
  if (!rewards || progress.claimedRewardIds.includes(claimId)) return { progress, newlySolved: false };
  let next: PuzzleProgressSnapshot = { ...progress, solvedDebateCaseIds: [...progress.solvedDebateCaseIds, debateCase.id] };
  next = withMate(withClaim(next, claimId), rewards.unlocksMateId);
  return { progress: next, newlySolved: true, rewards };
}

export type PuzzleRecordResult = { progress: PuzzleProgressSnapshot; newlySolved: boolean; reward?: PuzzleReward };

/** Register a solved puzzle once; hint coins and the mate hook are paid only on the first solve. */
export function recordPuzzleSolved(progress: PuzzleProgressSnapshot, puzzle: LaytonPuzzle, session: PuzzleSession): PuzzleRecordResult {
  const reward = session.puzzleId === puzzle.id ? puzzleReward(session, puzzle) : undefined;
  const claimId = `puzzle:${puzzle.id}`;
  if (!reward || progress.claimedRewardIds.includes(claimId)) return { progress, newlySolved: false };
  let next: PuzzleProgressSnapshot = {
    ...progress,
    journal: addHintCoin(progress.journal, reward.hintCoins),
    solvedPuzzleIds: [...progress.solvedPuzzleIds, puzzle.id],
  };
  next = withMate(withClaim(next, claimId), reward.unlocksMateId);
  return { progress: next, newlySolved: true, reward };
}

export type ExpeditionRecordResult = { progress: PuzzleProgressSnapshot; newlyCleared: boolean; rewards?: ExpeditionOutcome };

/** Register an escaped expedition once. */
export function recordExpeditionCleared(progress: PuzzleProgressSnapshot, level: ExpeditionLevel, state: ExpeditionState): ExpeditionRecordResult {
  const rewards = state.levelId === level.id ? expeditionRewards(state, level) : undefined;
  const claimId = `expedition:${level.id}`;
  if (!rewards || progress.claimedRewardIds.includes(claimId)) return { progress, newlyCleared: false };
  let next: PuzzleProgressSnapshot = { ...progress, clearedExpeditionIds: [...progress.clearedExpeditionIds, level.id] };
  next = withMate(withClaim(next, claimId), rewards.unlocksMateId);
  return { progress: next, newlyCleared: true, rewards };
}

// ---------------------------------------------------------------------------
// Serialization
// ---------------------------------------------------------------------------

export function serializePuzzleProgress(progress: PuzzleProgressSnapshot): string {
  return JSON.stringify(progress);
}

function cleanIds(raw: unknown, known: ReadonlySet<string>): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const v of raw) if (typeof v === 'string' && known.has(v) && !out.includes(v)) out.push(v);
  return out;
}

function union(a: readonly string[], b: readonly string[]): string[] {
  const out = [...a];
  for (const v of b) if (!out.includes(v)) out.push(v);
  return out;
}

function asRecord(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

const KNOWN = {
  cases: new Set(DEBATE_CASES.map((c) => c.id)),
  puzzles: new Set(LAYTON_PUZZLES.map((p) => p.id)),
  expeditions: new Set(EXPEDITIONS.map((e) => e.id)),
  mates: new Set<string>(MATE_IDS),
  clues: new Set(JOURNAL_CLUES.map((c) => c.id)),
  charts: new Set(CHART_TARGETS.map((t) => t.id)),
};

const CLAIMABLE = new Set<string>([
  ...[...KNOWN.cases].map((id) => `debate:${id}`),
  ...[...KNOWN.puzzles].map((id) => `puzzle:${id}`),
  ...[...KNOWN.expeditions].map((id) => `expedition:${id}`),
]);

/**
 * Restore a snapshot from a JSON string or an already parsed object. Never throws:
 * unknown ids are dropped, duplicates removed, hint coins clamped to 0..MAX_HINT_COINS,
 * and anything unreadable falls back to a fresh progress.
 */
export function restorePuzzleProgress(raw: unknown): PuzzleProgressSnapshot {
  let data: unknown = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return createPuzzleProgress();
    }
  }
  const obj = asRecord(data);
  if (obj.version !== undefined && obj.version !== PUZZLE_PROGRESS_VERSION) return createPuzzleProgress();
  const journalRaw = asRecord(obj.journal);
  const coinsRaw = journalRaw.hintCoins;
  const hintCoins =
    typeof coinsRaw === 'number' && Number.isFinite(coinsRaw) ? Math.max(0, Math.min(MAX_HINT_COINS, Math.floor(coinsRaw))) : createJournal().hintCoins;
  // Reconcile the lists both ways so a trimmed save can neither re-farm rewards nor lose them:
  // solved ⇔ claimed, and every solved entry's mate hook stays unlocked.
  const claimedRewardIds = cleanIds(obj.claimedRewardIds, CLAIMABLE);
  const fromClaims = (prefix: string) => claimedRewardIds.filter((c) => c.startsWith(prefix)).map((c) => c.slice(prefix.length));
  const solvedDebateCaseIds = union(cleanIds(obj.solvedDebateCaseIds, KNOWN.cases), fromClaims('debate:'));
  const solvedPuzzleIds = union(cleanIds(obj.solvedPuzzleIds, KNOWN.puzzles), fromClaims('puzzle:'));
  const clearedExpeditionIds = union(cleanIds(obj.clearedExpeditionIds, KNOWN.expeditions), fromClaims('expedition:'));
  const allClaims = union(claimedRewardIds, [
    ...solvedDebateCaseIds.map((c) => `debate:${c}`),
    ...solvedPuzzleIds.map((c) => `puzzle:${c}`),
    ...clearedExpeditionIds.map((c) => `expedition:${c}`),
  ]);
  const earnedMates: string[] = [
    ...DEBATE_CASES.filter((c) => solvedDebateCaseIds.includes(c.id)).map((c) => c.rewards.unlocksMateId),
    ...LAYTON_PUZZLES.filter((p) => solvedPuzzleIds.includes(p.id)).flatMap((p) => (p.unlocksMateId ? [p.unlocksMateId] : [])),
    ...EXPEDITIONS.filter((e) => clearedExpeditionIds.includes(e.id)).map((e) => e.rewards.unlocksMateId),
  ];
  const unlockedMateIds = union(cleanIds(obj.unlockedMateIds, KNOWN.mates), earnedMates) as MateId[];
  return {
    version: 1,
    journal: {
      clueIds: cleanIds(journalRaw.clueIds, KNOWN.clues),
      revealedTargetIds: cleanIds(journalRaw.revealedTargetIds, KNOWN.charts),
      hintCoins,
    },
    solvedDebateCaseIds,
    solvedPuzzleIds,
    clearedExpeditionIds,
    unlockedMateIds,
    claimedRewardIds: allClaims,
  };
}
