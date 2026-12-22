/**
 * M-E / D27 AI Director Engine barrel & pure-TS orchestrator (`AiDirectorEngine`).
 * Connects TelemetryBuffer, Personas + PromptBuilder, ProviderClient + FallbackBrain,
 * Guardrails, and MicroQuests without any DOM / Three.js / Node dependencies.
 */
import type { PlayState } from '../play/playerState.ts';
import type { Emotion } from '../puzzle/debate.ts';
import { MATE_IDS, type JournalState } from '../puzzle/journal.ts';
import { generateFallbackAiResponse } from './fallbackBrain.ts';
import { applyAiEffectsToState, clipAiText, validateAndSanitizeAiResponse } from './guardrails.ts';
import { advanceMicroQuests } from './microQuests.ts';
import { buildAiPrompt, inferEmotionFromObservation, sanitizePersonaOutput } from './promptBuilder.ts';
import { AiProviderClient, OFFLINE_AI_STATUS } from './providerClient.ts';
import { createEmptyAiState, recordMemoryEntry, shouldAttachScreenshot, speakerKey, TelemetryBuffer } from './telemetry.ts';
import { AI_GUARDRAIL_LIMITS } from './types.ts';
import type {
  AiEffect,
  AiEventKind,
  AiMicroQuest,
  AiMode,
  AiNpcDirective,
  AiRequestPayload,
  AiResponse,
  AiSpeakerTarget,
  AiStateSnapshot,
  AiStatusInfo,
  ObservationFrame,
} from './types.ts';

export * from './types.ts';
export * from './telemetry.ts';
export * from './guardrails.ts';
export * from './microQuests.ts';
export * from './fallbackBrain.ts';
export * from './providerClient.ts';
export * from './personas.ts';
export * from './promptBuilder.ts';

const EMOTIONS: ReadonlySet<Emotion> = new Set(['neutral', 'confident', 'shocked', 'sweat']);

export interface AiEngineOptions {
  readonly client?: AiProviderClient;
  readonly seed?: number;
  readonly initialState?: AiStateSnapshot;
  readonly visionCooldownSec?: number;
  readonly observationCooldownSec?: number;
}

export interface AiEngineTurnResult {
  readonly trigger: AiEventKind;
  readonly response: AiResponse;
  readonly play: PlayState;
  readonly journal: JournalState;
  readonly aiState: AiStateSnapshot;
  readonly directives: readonly AiNpcDirective[];
  readonly bubbles: readonly Extract<AiEffect, { type: 'bubble' }>[];
  readonly dialogues: readonly Extract<AiEffect, { type: 'dialogue' }>[];
  readonly appliedEffects: readonly AiEffect[];
  readonly rejectedReasons: readonly string[];
  readonly completedQuests: readonly AiMicroQuest[];
  readonly expiredQuests: readonly AiMicroQuest[];
}

function defaultModeForSpeaker(speaker: AiSpeakerTarget): AiMode {
  switch (speaker.kind) {
    case 'mate': return 'companion';
    case 'npc': return 'npc';
    case 'director': return 'director';
  }
}

function cloneAiState(raw: AiStateSnapshot): AiStateSnapshot {
  return {
    version: 1,
    memoryBySpeaker: Object.fromEntries(
      Object.entries(raw.memoryBySpeaker).map(([k, entries]) => [k, entries.map((e) => ({ ...e }))]),
    ),
    microQuests: raw.microQuests.map((q) => ({ ...q, issuer: { ...q.issuer } })),
    loyaltyDeltaByDay: { ...raw.loyaltyDeltaByDay },
    lastHintCoinDay: raw.lastHintCoinDay,
  };
}

export class AiDirectorEngine {
  readonly telemetry = new TelemetryBuffer();
  readonly client: AiProviderClient;
  private state: AiStateSnapshot;
  private status: AiStatusInfo = { ...OFFLINE_AI_STATUS, configuredProviders: [...OFFLINE_AI_STATUS.configuredProviders] };
  private lastVisionSec: number | null = null;
  private muted = false;
  private readonly seed: number;
  private readonly visionCooldownSec?: number;
  private readonly observationCooldownSec?: number;

  constructor(options?: AiEngineOptions) {
    this.client = options?.client ?? new AiProviderClient();
    this.seed = options?.seed ?? 1;
    this.state = options?.initialState ? cloneAiState(options.initialState) : createEmptyAiState();
    this.visionCooldownSec = options?.visionCooldownSec;
    this.observationCooldownSec = options?.observationCooldownSec;
  }

  getState(): AiStateSnapshot {
    return cloneAiState(this.state);
  }

  restoreState(snap?: AiStateSnapshot | null): void {
    this.state = snap && snap.version === 1 ? cloneAiState(snap) : createEmptyAiState();
    this.lastVisionSec = null;
  }

  getStatus(): AiStatusInfo {
    return this.status;
  }

  async refreshStatus(): Promise<AiStatusInfo> {
    this.status = await this.client.getStatus();
    return this.status;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  tickMicroQuests(
    frame: ObservationFrame,
    play: PlayState,
  ): { play: PlayState; aiState: AiStateSnapshot; completed: readonly AiMicroQuest[]; expired: readonly AiMicroQuest[] } {
    const out = advanceMicroQuests({ aiState: this.state, play, observation: frame });
    this.state = out.aiState;
    return out;
  }

  private cleanAndApplyTurn(input: {
    trigger: AiEventKind;
    rawResponse: AiResponse;
    obs: ObservationFrame;
    speaker: AiSpeakerTarget;
    play: PlayState;
    journal: JournalState;
    completedQuests: readonly AiMicroQuest[];
    expiredQuests: readonly AiMicroQuest[];
  }): AiEngineTurnResult {
    const { rawResponse, obs, speaker } = input;
    const cleanReply = sanitizePersonaOutput(rawResponse.replyText).text;
    const cleanBubble = rawResponse.bubbleText !== undefined ? sanitizePersonaOutput(rawResponse.bubbleText).text : undefined;
    const emotion: Emotion = EMOTIONS.has(rawResponse.emotion)
      ? rawResponse.emotion
      : inferEmotionFromObservation(obs, speaker);

    const cleanedRaw: AiResponse = {
      ...rawResponse,
      emotion,
      replyText: cleanReply,
      ...(cleanBubble !== undefined ? { bubbleText: cleanBubble } : {}),
    };

    const recruitedMateIds = MATE_IDS.filter((id) => Object.hasOwn(input.play.officers, id));
    const sanitized = validateAndSanitizeAiResponse(cleanedRaw, {
      observation: obs,
      aiState: this.state,
      recruitedMateIds,
    });

    const applied = applyAiEffectsToState({
      play: input.play,
      journal: input.journal,
      aiState: this.state,
      response: sanitized.response,
      currentDay: obs.gameDay,
      observation: obs,
    });

    const memoryText = sanitized.response.bubbleText ?? sanitized.response.replyText;
    this.state = recordMemoryEntry(applied.aiState, speaker, {
      seq: obs.seq,
      gameDay: obs.gameDay,
      role: 'ai',
      text: clipAiText(memoryText, AI_GUARDRAIL_LIMITS.maxReplyChars),
      eventKind: input.trigger,
    });

    return {
      trigger: input.trigger,
      response: sanitized.response,
      play: applied.play,
      journal: applied.journal,
      aiState: this.getState(),
      directives: applied.directives,
      bubbles: applied.bubbles,
      dialogues: applied.dialogues,
      appliedEffects: applied.appliedEffects,
      rejectedReasons: [...sanitized.rejectedReasons, ...applied.rejectedReasons],
      completedQuests: input.completedQuests,
      expiredQuests: input.expiredQuests,
    };
  }

  async observe(input: {
    frame: ObservationFrame;
    play: PlayState;
    journal: JournalState;
    mode?: AiMode;
    speaker?: AiSpeakerTarget;
    force?: boolean;
    captureScreenshot?: () => string | null;
    forceFallback?: boolean;
  }): Promise<AiEngineTurnResult | null> {
    const questTick = this.tickMicroQuests(input.frame, input.play);
    this.telemetry.recordFrame(input.frame);

    const detected = this.telemetry.detectTrigger(input.frame, { minCooldownSec: this.observationCooldownSec });
    const trigger = input.force ? input.frame.eventKind : detected;
    if (!trigger) return null;
    if (this.muted && !input.force && trigger !== 'player_chat') return null;

    let mode = input.mode;
    let speaker = input.speaker;
    if (!speaker) {
      if (trigger === 'approach_npc' && input.frame.hero.focusedNpc) {
        const npc = input.frame.hero.focusedNpc;
        speaker = { kind: 'npc', npcId: npc.id, archetype: npc.archetype, ...(npc.label ? { label: npc.label } : {}) };
        mode ??= 'npc';
      } else if (trigger === 'director_pulse') {
        speaker = { kind: 'director' };
        mode ??= 'director';
      } else {
        speaker = { kind: 'mate', mateId: input.frame.summary.activeMateId };
        mode ??= 'companion';
      }
    }
    mode ??= defaultModeForSpeaker(speaker);

    let obs: ObservationFrame = input.frame.eventKind === trigger ? input.frame : { ...input.frame, eventKind: trigger };
    if (
      !input.forceFallback &&
      !obs.screenshotDataUrl &&
      input.captureScreenshot &&
      shouldAttachScreenshot(obs, this.lastVisionSec, this.visionCooldownSec) &&
      (this.status.visionCapable || input.force)
    ) {
      const shot = input.captureScreenshot();
      if (shot) {
        obs = { ...obs, screenshotDataUrl: shot };
        this.lastVisionSec = obs.timestampSec;
      }
    }

    const memory = this.state.memoryBySpeaker[speakerKey(speaker)] ?? [];
    const baseReq: AiRequestPayload = {
      mode,
      speaker,
      observation: obs,
      memory,
      ...(input.forceFallback ? { forceFallback: true } : {}),
    };
    const built = buildAiPrompt(baseReq);
    const reqWithPrompts: AiRequestPayload = {
      ...baseReq,
      systemPrompt: built.systemPrompt,
      userPrompt: built.userPrompt,
    };

    const rawResponse = await this.client.observe(reqWithPrompts, (r) => generateFallbackAiResponse(r, this.seed));
    return this.cleanAndApplyTurn({
      trigger,
      rawResponse,
      obs,
      speaker,
      play: questTick.play,
      journal: input.journal,
      completedQuests: questTick.completed,
      expiredQuests: questTick.expired,
    });
  }

  async chat(input: {
    frame: ObservationFrame;
    play: PlayState;
    journal: JournalState;
    speaker: AiSpeakerTarget;
    playerMessage: string;
    captureScreenshot?: () => string | null;
    attachScreenshot?: boolean;
    forceFallback?: boolean;
  }): Promise<AiEngineTurnResult> {
    const questTick = this.tickMicroQuests(input.frame, input.play);
    const cleanPlayerMsg = clipAiText(input.playerMessage, AI_GUARDRAIL_LIMITS.maxReplyChars) || '近来港口与海况如何？';
    let obs: ObservationFrame = { ...input.frame, eventKind: 'player_chat' };
    this.telemetry.recordFrame(obs);

    if (
      input.attachScreenshot !== false &&
      !input.forceFallback &&
      !obs.screenshotDataUrl &&
      input.captureScreenshot &&
      (input.attachScreenshot === true || this.status.visionCapable)
    ) {
      const shot = input.captureScreenshot();
      if (shot) {
        obs = { ...obs, screenshotDataUrl: shot };
        this.lastVisionSec = obs.timestampSec;
      }
    }

    this.state = recordMemoryEntry(this.state, input.speaker, {
      seq: obs.seq,
      gameDay: obs.gameDay,
      role: 'player',
      text: cleanPlayerMsg,
      eventKind: 'player_chat',
    });

    const memory = this.state.memoryBySpeaker[speakerKey(input.speaker)] ?? [];
    const baseReq: AiRequestPayload = {
      mode: defaultModeForSpeaker(input.speaker),
      speaker: input.speaker,
      observation: obs,
      playerMessage: cleanPlayerMsg,
      memory,
      ...(input.forceFallback ? { forceFallback: true } : {}),
    };
    const built = buildAiPrompt(baseReq);
    const reqWithPrompts: AiRequestPayload = {
      ...baseReq,
      systemPrompt: built.systemPrompt,
      userPrompt: built.userPrompt,
    };

    const rawResponse = await this.client.chat(reqWithPrompts, (r) => generateFallbackAiResponse(r, this.seed));
    return this.cleanAndApplyTurn({
      trigger: 'player_chat',
      rawResponse,
      obs,
      speaker: input.speaker,
      play: questTick.play,
      journal: input.journal,
      completedQuests: questTick.completed,
      expiredQuests: questTick.expired,
    });
  }
}
