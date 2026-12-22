import { AI_GUARDRAIL_LIMITS } from './types.ts';
import type { AiEventKind, AiMemoryEntry, AiSpeakerTarget, AiStateSnapshot, ObservationFrame } from './types.ts';

const OBSERVATION_COOLDOWN_SEC = 8;
const VISION_COOLDOWN_SEC = 12;
const IDLE_TRIGGER_SEC = 6;
const FRAME_LIMIT = 64;
const VISION_EVENTS = new Set<AiEventKind>(['player_chat', 'approach_npc', 'sea_hazard', 'combat_result', 'director_pulse']);

export function createEmptyAiState(): AiStateSnapshot {
  return { version: 1, memoryBySpeaker: {}, microQuests: [], loyaltyDeltaByDay: {}, lastHintCoinDay: null };
}

export function speakerKey(speaker: AiSpeakerTarget): string {
  switch (speaker.kind) {
    case 'mate': return `mate:${speaker.mateId}`;
    case 'npc': return `npc:${speaker.npcId}`;
    case 'director': return 'director';
  }
}

export function recordMemoryEntry(state: AiStateSnapshot, speaker: AiSpeakerTarget, entry: AiMemoryEntry): AiStateSnapshot {
  const key = speakerKey(speaker);
  const recent = state.memoryBySpeaker[key] ?? [];
  return {
    ...state,
    memoryBySpeaker: {
      ...state.memoryBySpeaker,
      [key]: [...recent, { ...entry }].slice(-AI_GUARDRAIL_LIMITS.maxMemoryEntries),
    },
  };
}

function cooldown(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) ? Math.max(0, value) : fallback;
}

export function shouldAttachScreenshot(frame: ObservationFrame, lastVisionSec: number | null, visionCooldownSec?: number): boolean {
  return Number.isFinite(frame.timestampSec) && VISION_EVENTS.has(frame.eventKind)
    && (lastVisionSec === null || (Number.isFinite(lastVisionSec)
      && frame.timestampSec - lastVisionSec >= cooldown(visionCooldownSec, VISION_COOLDOWN_SEC)));
}

type TriggerContext = Pick<ObservationFrame, 'scene' | 'portId' | 'eventKind' | 'summary' | 'hero' | 'sea'>;
type PendingTrigger = { kind: AiEventKind; frame: TriggerContext };

function eventDetail(kind: AiEventKind, frame: TriggerContext): string | undefined {
  switch (kind) {
    case 'approach_building': return frame.hero.nearbyBuilding?.id;
    case 'approach_npc': return frame.hero.focusedNpc?.id;
    case 'trade_complete': return frame.summary.lastTradeText;
    case 'combat_result': return frame.summary.lastCombatText;
    case 'sea_hazard': return frame.sea?.hazard;
    default: return undefined;
  }
}

function sceneChanged(frame: TriggerContext, previous: TriggerContext): boolean {
  return frame.scene !== previous.scene || frame.portId !== previous.portId;
}

function changedEvent(frame: ObservationFrame, previous: ObservationFrame | undefined): AiEventKind | null {
  const event = frame.eventKind;
  if (event !== 'idle_glance' && (event !== previous?.eventKind || sceneChanged(frame, previous)
    || eventDetail(event, frame) !== eventDetail(event, previous))) return event;
  if (previous && sceneChanged(frame, previous)) {
    if (frame.scene === 'port' && frame.portId !== null) return 'enter_port';
    if (previous.scene === 'port' && frame.scene === 'sea') return 'sail_depart';
  }
  if (previous && frame.summary.lastCombatText && frame.summary.lastCombatText !== previous.summary.lastCombatText) return 'combat_result';
  if (previous && frame.summary.lastTradeText && frame.summary.lastTradeText !== previous.summary.lastTradeText) return 'trade_complete';
  const focus = frame.hero.focusedNpc?.id;
  if (frame.scene === 'port' && focus && focus !== previous?.hero.focusedNpc?.id) return 'approach_npc';
  const hazard = frame.sea?.hazard;
  if (frame.scene === 'sea' && hazard && hazard !== 'clear' && hazard !== previous?.sea?.hazard) return 'sea_hazard';
  return null;
}

function stillRelevant(pending: PendingTrigger, frame: ObservationFrame): boolean {
  if (sceneChanged(pending.frame, frame)) return false;
  if (pending.kind === 'approach_npc' || pending.kind === 'approach_building' || pending.kind === 'sea_hazard') {
    return eventDetail(pending.kind, pending.frame) === eventDetail(pending.kind, frame);
  }
  return true;
}

/** A buffer belongs to one observation session; timestamps and sequence numbers come from its caller. */
export class TelemetryBuffer {
  private readonly frames: ObservationFrame[] = [];
  private previous?: ObservationFrame;
  private pending?: PendingTrigger;
  private lastTriggerSec = -Infinity;
  private sentIdle = false;

  recordFrame(frame: ObservationFrame): void {
    this.frames.push(frame);
    if (this.frames.length > FRAME_LIMIT) this.frames.shift();
  }

  detectTrigger(frame: ObservationFrame, opts?: { minCooldownSec?: number }): AiEventKind | null {
    const previous = this.previous;
    if (!Number.isFinite(frame.timestampSec) || (previous
      && (frame.timestampSec < previous.timestampSec || frame.seq === previous.seq))) return null;
    this.previous = frame;

    const stayingIdle = frame.scene === 'port' && !frame.hero.moving && frame.hero.idleSec >= IDLE_TRIGGER_SEC;
    if (!stayingIdle || (previous && sceneChanged(frame, previous))) this.sentIdle = false;

    if (frame.eventKind === 'player_chat') {
      this.pending = undefined;
      this.lastTriggerSec = frame.timestampSec;
      return 'player_chat';
    }

    const event = changedEvent(frame, previous);
    if (event) this.pending = { kind: event, frame };
    else if (this.pending && !stillRelevant(this.pending, frame)) this.pending = undefined;

    if (frame.timestampSec - this.lastTriggerSec < cooldown(opts?.minCooldownSec, OBSERVATION_COOLDOWN_SEC)) return null;
    const trigger = this.pending?.kind ?? (stayingIdle && !this.sentIdle ? 'idle_glance' : null);
    if (trigger === null) return null;
    this.lastTriggerSec = frame.timestampSec;
    this.pending = undefined;
    if (trigger === 'idle_glance') this.sentIdle = true;
    return trigger;
  }

  shouldAttachScreenshot(frame: ObservationFrame, lastVisionSec: number | null, visionCooldownSec?: number): boolean {
    return shouldAttachScreenshot(frame, lastVisionSec, visionCooldownSec);
  }

  getRecentFrames(limit = FRAME_LIMIT): readonly ObservationFrame[] {
    const count = Math.max(0, Math.min(FRAME_LIMIT, Math.floor(limit)));
    return count > 0 ? this.frames.slice(-count) : [];
  }
}
