// Pure deterministic helpers for the AI NPC directives (M-E2). No wall-clock time, no
// randomness: the NpcSim owns all state and feeds `now` = sim time.

import type { BuildingKind, Facing } from '../port/layout.ts';
import type { AiNpcDirective, AiNpcDirectiveKind } from '../ai/types.ts';
import { AI_GUARDRAIL_LIMITS } from '../ai/types.ts';

export const DIRECTIVE_TUNING = {
  approachStopM: 2.2,
  followKeepM: 2.5,
  followResumeM: 3.2,
  replanSec: 0.5,
  replanMoveM: 1.0,
  minDurationSec: 0.5,
  glanceRadiusM: 12,
} as const;

export const AI_DIRECTIVE_KINDS: readonly AiNpcDirectiveKind[] = ['look', 'approach', 'follow', 'guide-to-building', 'wave'];

/** A directive taken over by the sim; `now`-relative bookkeeping the helpers don't see. */
export interface ActiveNpcDirective {
  npcId: string;
  kind: AiNpcDirectiveKind;
  startedAt: number;
  expiresAt: number;
  durationSec: number;
  targetBuildingId: string | null;
  speechBubble: string | null;
  /** last hero position seen (null = hero never seen during this directive) */
  heroX: number | null;
  heroZ: number | null;
  /** where the current path leads (hero position it was planned for / the door cell) */
  goalX: number | null;
  goalZ: number | null;
  replanAt: number;
  arrived: boolean;
  /** follow hysteresis: standing inside the keep distance */
  holding: boolean;
}

export function isDirectiveKind(v: unknown): v is AiNpcDirectiveKind {
  return typeof v === 'string' && (AI_DIRECTIVE_KINDS as readonly string[]).includes(v);
}

export function clampDirectiveDuration(sec: number): number {
  if (!Number.isFinite(sec) || sec < DIRECTIVE_TUNING.minDurationSec) return DIRECTIVE_TUNING.minDurationSec;
  return sec > AI_GUARDRAIL_LIMITS.maxDirectiveDurationSec ? AI_GUARDRAIL_LIMITS.maxDirectiveDurationSec : sec;
}

/** Collapse whitespace, trim, cut to the guardrail limit; null for non-strings and empties. */
export function sanitizeSpeechBubble(text: unknown): string | null {
  if (typeof text !== 'string') return null;
  const s = text.replace(/\s+/g, ' ').trim();
  if (!s) return null;
  return Array.from(s).length <= AI_GUARDRAIL_LIMITS.maxBubbleChars ? s : Array.from(s).slice(0, AI_GUARDRAIL_LIMITS.maxBubbleChars).join('');
}

export function createNpcDirective(d: AiNpcDirective, now: number, targetBuildingId?: string | null): ActiveNpcDirective | null {
  if (!isDirectiveKind(d.kind) || typeof d.npcId !== 'string' || !d.npcId) return null;
  const durationSec = clampDirectiveDuration(d.durationSec);
  return {
    npcId: d.npcId,
    kind: d.kind,
    startedAt: now,
    expiresAt: now + durationSec,
    durationSec,
    targetBuildingId: targetBuildingId ?? d.targetBuildingId ?? null,
    speechBubble: sanitizeSpeechBubble(d.speechBubble),
    heroX: null,
    heroZ: null,
    goalX: null,
    goalZ: null,
    replanAt: 0,
    arrived: false,
    holding: false,
  };
}

export function directiveExpired(d: ActiveNpcDirective, now: number): boolean {
  return now >= d.expiresAt;
}

export function pruneExpiredDirectives(list: readonly ActiveNpcDirective[], now: number): { active: ActiveNpcDirective[]; expired: ActiveNpcDirective[] } {
  const active: ActiveNpcDirective[] = [];
  const expired: ActiveNpcDirective[] = [];
  for (const d of list) (directiveExpired(d, now) ? expired : active).push(d);
  return { active, expired };
}

/** Same rule as sim.ts facingOf: dominant axis with a 15% hysteresis, else keep prev. */
export function facingToward(dx: number, dz: number, prev: Facing): Facing {
  const ax = Math.abs(dx);
  const az = Math.abs(dz);
  if (ax > az * 1.15) return dx > 0 ? 'right' : 'left';
  if (az > ax * 1.15) return dz > 0 ? 'down' : 'up';
  return prev;
}

/** Nearest building of `kind` from `from`, ties broken by id (string compare). */
export function nearestBuildingId(
  buildings: readonly { id: string; kind: BuildingKind; x: number; z: number }[],
  kind: BuildingKind,
  from: { x: number; z: number },
): string | null {
  let best: { id: string; kind: BuildingKind; x: number; z: number } | null = null;
  let bestD = Infinity;
  for (const b of buildings) {
    if (b.kind !== kind) continue;
    const d = Math.hypot(b.x - from.x, b.z - from.z);
    if (d < bestD - 1e-9 || (Math.abs(d - bestD) <= 1e-9 && best !== null && b.id < best.id)) {
      best = b;
      bestD = d;
    }
  }
  return best?.id ?? null;
}

export type DirectiveIntent = { type: 'hold' } | { type: 'walk-to-hero'; stopM: number } | { type: 'walk-to-building' };

export function directiveIntent(d: ActiveNpcDirective, distToHero: number | null): DirectiveIntent {
  const T = DIRECTIVE_TUNING;
  switch (d.kind) {
    case 'look':
    case 'wave':
      return { type: 'hold' };
    case 'approach':
      if (distToHero === null || d.arrived || distToHero <= T.approachStopM) return { type: 'hold' };
      return { type: 'walk-to-hero', stopM: T.approachStopM };
    case 'follow':
      if (distToHero === null) return { type: 'hold' };
      if (d.holding) return distToHero > T.followResumeM ? { type: 'walk-to-hero', stopM: T.followKeepM } : { type: 'hold' };
      return distToHero <= T.followKeepM ? { type: 'hold' } : { type: 'walk-to-hero', stopM: T.followKeepM };
    case 'guide-to-building':
      return d.arrived ? { type: 'hold' } : { type: 'walk-to-building' };
  }
}
