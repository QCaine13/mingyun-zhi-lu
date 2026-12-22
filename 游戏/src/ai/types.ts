/**
 * Frozen shared contract for the D27 AI-driven observation & dynamic interaction engine (M-E).
 * Pure TypeScript (Node & Browser compatible): no DOM, no Three.js, no Node built-ins.
 * Shared read-only contract across M-E1 (Codex), M-E2 (Devin), M-E3 (Claude), and M-E4 (Antigravity).
 */
import type { BuildingKind, Facing, NpcArchetype, Period } from '../port/layout.ts';
import type { Emotion } from '../puzzle/debate.ts';
import type { MateId, PuzzlePortId } from '../puzzle/journal.ts';
import type { BanterSeaHazard } from '../puzzle/banter.ts';
import type { AgentAction, AgentReaction } from '../npc/sim.ts';

export type AiProviderKind = 'gemini' | 'openai' | 'ollama' | 'fallback';

export type AiMode = 'companion' | 'npc' | 'director';

export type AiEventKind =
  | 'idle_glance'
  | 'enter_port'
  | 'approach_building'
  | 'approach_npc'
  | 'trade_complete'
  | 'sail_depart'
  | 'sea_hazard'
  | 'combat_result'
  | 'puzzle_progress'
  | 'player_chat'
  | 'director_pulse';

export type AiSpeakerTarget =
  | { readonly kind: 'mate'; readonly mateId: MateId }
  | {
      readonly kind: 'npc';
      readonly npcId: string;
      readonly archetype: NpcArchetype;
      readonly label?: string;
    }
  | { readonly kind: 'director' };

export interface ObservedNpcInfo {
  readonly id: string;
  readonly archetype: NpcArchetype;
  readonly label?: string;
  readonly x: number;
  readonly z: number;
  readonly distance: number;
  readonly action: AgentAction;
  readonly reaction?: AgentReaction;
  readonly carrying?: string;
}

export interface ObservationFrame {
  readonly seq: number;
  readonly timestampSec: number;
  readonly gameDay: number;
  readonly scene: 'port' | 'sea' | 'combat';
  readonly portId: PuzzlePortId | null;
  readonly period: Period;
  readonly eventKind: AiEventKind;
  readonly hero: {
    readonly x: number;
    readonly z: number;
    readonly facing?: Facing;
    readonly moving: boolean;
    readonly idleSec: number;
    readonly nearbyBuilding?: {
      readonly id: string;
      readonly kind: BuildingKind;
      readonly label?: string;
      readonly distance: number;
    };
    readonly focusedNpc?: ObservedNpcInfo;
    readonly nearbyNpcs: readonly ObservedNpcInfo[];
  };
  readonly sea?: {
    readonly hazard: BanterSeaHazard;
    readonly windKnots: number;
    readonly speedKnots: number;
    readonly headingDeg: number;
    readonly nearestPortId?: PuzzlePortId;
    readonly nearestPortNm?: number;
  };
  readonly summary: {
    readonly gold: number;
    readonly fameAdventure: number;
    readonly fameTrade: number;
    readonly hullRatio: number;
    readonly foodDays: number;
    readonly waterDays: number;
    readonly crewCount: number;
    readonly activeMateId: MateId;
    readonly recruitedMateIds: readonly MateId[];
    readonly activeMicroQuestCount: number;
    readonly lastTradeText?: string;
    readonly lastCombatText?: string;
  };
  readonly screenshotDataUrl?: string;
  readonly recentEventLog?: readonly string[];
}

export type AiNpcDirectiveKind = 'look' | 'approach' | 'follow' | 'guide-to-building' | 'wave';

export interface AiNpcDirective {
  readonly npcId: string;
  readonly kind: AiNpcDirectiveKind;
  readonly durationSec: number;
  readonly targetBuildingId?: string;
  readonly targetBuildingKind?: BuildingKind;
  readonly speechBubble?: string;
}

export type AiMicroQuestKind =
  | 'visit_building'
  | 'talk_npc'
  | 'deliver_good'
  | 'sail_to_port'
  | 'inspect_rumor';

export interface AiMicroQuest {
  readonly id: string;
  readonly kind: AiMicroQuestKind;
  readonly titleZh: string;
  readonly descriptionZh: string;
  readonly issuer: AiSpeakerTarget;
  readonly targetPortId: PuzzlePortId;
  readonly targetBuildingKind?: BuildingKind;
  readonly targetNpcArchetype?: NpcArchetype;
  readonly targetGoodId?: string;
  readonly targetQty?: number;
  readonly rewardGold: number;
  readonly rewardFame: number;
  readonly issuedDay: number;
  readonly expiresDay: number;
  readonly status: 'active' | 'completed' | 'expired';
  readonly progress: number;
  readonly goal: number;
}

export type AiEffect =
  | {
      readonly type: 'bubble';
      readonly speaker: AiSpeakerTarget;
      readonly text: string;
      readonly emotion: Emotion;
      readonly durationSec: number;
    }
  | {
      readonly type: 'dialogue';
      readonly speaker: AiSpeakerTarget;
      readonly text: string;
      readonly emotion: Emotion;
      readonly quickReplies?: readonly string[];
    }
  | {
      readonly type: 'npc_direct';
      readonly directive: AiNpcDirective;
    }
  | {
      readonly type: 'adjust_loyalty';
      readonly mateId: MateId;
      readonly delta: number;
      readonly reasonZh: string;
    }
  | {
      readonly type: 'grant_hint_coin';
      readonly amount: number;
      readonly reasonZh: string;
    }
  | {
      readonly type: 'emit_sea_rumor';
      readonly portId: PuzzlePortId;
      readonly goodId: string;
      readonly trend: 'surge' | 'glut';
      readonly expectedMultiplier: number;
      readonly durationDays: number;
      readonly rumorZh: string;
    }
  | {
      readonly type: 'issue_micro_quest';
      readonly quest: Omit<AiMicroQuest, 'status' | 'progress'>;
    };

export interface AiMemoryEntry {
  readonly seq: number;
  readonly gameDay: number;
  readonly role: 'player' | 'ai' | 'observation';
  readonly text: string;
  readonly eventKind?: AiEventKind;
}

export interface AiResponse {
  readonly provider: AiProviderKind;
  readonly model?: string;
  readonly mode: AiMode;
  readonly speaker: AiSpeakerTarget;
  readonly emotion: Emotion;
  readonly bubbleText?: string;
  readonly replyText: string;
  readonly quickReplies?: readonly string[];
  readonly effects: readonly AiEffect[];
  readonly usedVision: boolean;
  readonly latencyMs?: number;
  readonly degradedReason?: string;
}

export interface AiRequestPayload {
  readonly mode: AiMode;
  readonly speaker: AiSpeakerTarget;
  readonly observation: ObservationFrame;
  readonly playerMessage?: string;
  readonly memory: readonly AiMemoryEntry[];
  readonly systemPrompt?: string;
  readonly userPrompt?: string;
  readonly forceFallback?: boolean;
}

export interface AiStatusInfo {
  readonly available: boolean;
  readonly activeProvider: AiProviderKind;
  readonly configuredProviders: readonly AiProviderKind[];
  readonly visionCapable: boolean;
  readonly model?: string;
}

export const AI_GUARDRAIL_LIMITS = {
  maxLoyaltyDeltaPerEffect: 3,
  maxLoyaltyDeltaPerDay: 6,
  maxHintCoinsPerEffect: 1,
  hintCoinCooldownDays: 3,
  maxActiveMicroQuests: 2,
  maxMicroQuestGold: 350,
  maxMicroQuestFame: 15,
  maxMicroQuestDurationDays: 14,
  maxRumorDurationDays: 10,
  minRumorMultiplier: 0.72,
  maxRumorMultiplier: 1.38,
  maxBubbleChars: 48,
  maxReplyChars: 240,
  maxQuickReplies: 3,
  maxEffectsPerResponse: 3,
  maxMemoryEntries: 12,
  maxDirectiveDurationSec: 18,
} as const;

export interface AiStateSnapshot {
  readonly version: 1;
  readonly memoryBySpeaker: Record<string, AiMemoryEntry[]>;
  readonly microQuests: AiMicroQuest[];
  readonly loyaltyDeltaByDay: Record<string, number>;
  readonly lastHintCoinDay: number | null;
}
