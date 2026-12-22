/**
 * M-E4 D22 Brass-Parchment UI Overlay for the AI Observation & Interaction Engine:
 *   1. Floating Scene Speech Bubbles (#qmx-ai-bubbles)
 *   2. Bottom-Right Live Companion Dock (#qmx-ai-dock) with 2x2 expression avatar
 *   3. Nearby NPC Quick-Talk Pill (#qmx-ai-npc-chip, [G])
 *   4. Non-blocking Right Side Interactive Drawer (#qmx-ai-drawer, [T])
 */
import type { Emotion } from '../puzzle/debate.ts';
import type { MateId } from '../puzzle/journal.ts';
import {
  AI_GUARDRAIL_LIMITS,
  speakerKey,
  type AiEffect,
  type AiMemoryEntry,
  type AiMicroQuest,
  type AiResponse,
  type AiSpeakerTarget,
  type AiStatusInfo,
  type ObservedNpcInfo,
} from '../ai/index.ts';
import { getPersonaForSpeaker } from '../ai/personas.ts';
import { CORE_OFFICERS } from '../play/officers.ts';
import { escHtml, renderExpressionAvatarHtml, renderOfficerSpriteBadgeHtml, speakerDisplayName, UI_THEME_CSS } from './uiTheme.ts';

export interface SceneBubbleView {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly speakerName: string;
  readonly text: string;
  readonly isNpc?: boolean;
}

export interface AiChatFeedItem {
  readonly role: 'player' | 'ai' | 'system';
  readonly speakerName: string;
  readonly text: string;
  readonly providerLabel?: string;
  readonly effectBadges?: readonly string[];
  readonly usedVision?: boolean;
}

export interface AiCompanionOverlayCallbacks {
  readonly onSendChat: (speaker: AiSpeakerTarget, text: string, useVision: boolean) => Promise<void> | void;
  readonly onToggleMute: () => void;
  readonly onSelectMate: (mateId: MateId) => void;
  readonly onTriggerObserveNow: (speaker: AiSpeakerTarget, useVision: boolean) => void;
}

const ARCHETYPE_ZH: Readonly<Record<string, string>> = {
  sailor: '水手',
  stevedore: '码头工',
  docker: '装卸工',
  merchant: '行商',
  vendor: '货郎',
  fisherman: '渔夫',
  guard: '巡卫',
  watchman: '更夫',
  monk: '修士',
  friar: '托钵修士',
  artisan: '工匠',
  shipwright: '造船匠',
  noble: '港官士绅',
  clerk: '书记官',
  lamplighter: '点灯人',
  'water-carrier': '挑水夫',
  townsman: '港城居民',
  townswoman: '港城妇人',
  child: '孩童',
};

function npcDisplayName(npc: ObservedNpcInfo): string {
  if (npc.label && npc.label.trim()) return npc.label.trim();
  return ARCHETYPE_ZH[npc.archetype] ?? '港口居民';
}

function speakerTitle(speaker: AiSpeakerTarget): string {
  switch (speaker.kind) {
    case 'mate':
      return CORE_OFFICERS[speaker.mateId]?.zh ?? speakerDisplayName(speaker.mateId);
    case 'npc':
      return speaker.label?.trim() || ARCHETYPE_ZH[speaker.archetype] || '港口居民';
    case 'director':
      return '印度事务院航海志';
  }
}

function formatEffectsBadges(effects: readonly AiEffect[]): string[] {
  const out: string[] = [];
  for (const eff of effects) {
    switch (eff.type) {
      case 'npc_direct':
        out.push(eff.directive.kind === 'guide-to-building' ? 'NPC 正在带路' : 'NPC 交互动作');
        break;
      case 'adjust_loyalty':
        out.push(`好感 ${eff.delta >= 0 ? `+${eff.delta}` : eff.delta}`);
        break;
      case 'grant_hint_coin':
        out.push(`启发币 +${eff.amount}`);
        break;
      case 'emit_sea_rumor':
        out.push('商情传闻已入账');
        break;
      case 'issue_micro_quest':
        out.push(`新微委托：${eff.quest.titleZh}`);
        break;
      default:
        break;
    }
  }
  return out;
}

export class AiCompanionOverlay {
  private readonly root: HTMLDivElement;
  private readonly bubbleLayer: HTMLDivElement;
  private readonly npcChip: HTMLDivElement;
  private readonly dock: HTMLDivElement;
  private readonly drawer: HTMLDivElement;

  private drawerOpen = false;
  private overlayVisible = true;
  private seaMode = false;
  private muted = false;
  private busy = false;
  private visionToggle = true;

  private status: AiStatusInfo = {
    available: false,
    activeProvider: 'fallback',
    configuredProviders: ['fallback'],
    visionCapable: false,
  };
  private activeMateId: MateId = 'mate-inacio';
  private recruitedMates: readonly MateId[] = ['mate-inacio'];
  private nearbyNpc: ObservedNpcInfo | null = null;
  private currentSpeaker: AiSpeakerTarget = { kind: 'mate', mateId: 'mate-inacio' };
  private emotion: Emotion = 'neutral';
  private dockSnippet = '我正盯着甲板与码头动静，随时吩咐。';
  private quickReplies: readonly string[] = ['打听眼前商情', '附近有什么去处？', '留意船上补给'];
  private microQuests: readonly AiMicroQuest[] = [];
  private gameDay = 0;
  private feedBySpeaker = new Map<string, AiChatFeedItem[]>();
  private lastBubbleSignature = '';

  constructor(private readonly callbacks: AiCompanionOverlayCallbacks) {
    this.injectStyles();

    this.root = document.createElement('div');
    this.root.id = 'qmx-ai-root';
    document.body.appendChild(this.root);

    this.bubbleLayer = document.createElement('div');
    this.bubbleLayer.id = 'qmx-ai-bubbles';
    this.root.appendChild(this.bubbleLayer);

    this.npcChip = document.createElement('div');
    this.npcChip.id = 'qmx-ai-npc-chip';
    this.npcChip.style.display = 'none';
    this.root.appendChild(this.npcChip);

    this.dock = document.createElement('div');
    this.dock.id = 'qmx-ai-dock';
    this.root.appendChild(this.dock);

    this.drawer = document.createElement('div');
    this.drawer.id = 'qmx-ai-drawer';
    this.drawer.style.display = 'none';
    this.root.appendChild(this.drawer);

    this.bindEvents();
    this.renderDock();
    this.renderDrawer();
  }

  private injectStyles(): void {
    if (document.getElementById('qmx-ai-css')) return;
    const style = document.createElement('style');
    style.id = 'qmx-ai-css';
    style.textContent = `
      ${UI_THEME_CSS}
      #qmx-ai-bubbles {
        position: fixed; inset: 0; pointer-events: none; z-index: 25; overflow: hidden;
      }
      .qmx-scene-bubble {
        position: fixed; transform: translate(-50%, -100%);
        max-width: 220px; padding: 6px 10px; border-radius: 7px;
        background: rgba(247, 243, 232, 0.96);
        border: 1.5px solid #8A6826;
        box-shadow: 0 4px 12px rgba(24, 15, 6, 0.28), inset 0 0 0 1px rgba(201,162,76,0.45);
        color: #342314; font: 12px/1.45 "PingFang SC","Noto Sans SC",sans-serif;
      }
      .qmx-scene-bubble.npc {
        background: rgba(243, 234, 211, 0.96);
        border-color: #5C4630;
      }
      .qmx-scene-bubble-who {
        font-weight: 700; font-size: 11px; color: #7A241C; margin-bottom: 2px;
      }
      .qmx-scene-bubble::after {
        content: ""; position: absolute; left: 50%; bottom: -6px; transform: translateX(-50%);
        border-width: 6px 6px 0 6px; border-style: solid;
        border-color: #8A6826 transparent transparent transparent;
      }

      #qmx-ai-npc-chip {
        position: fixed; right: 14px; bottom: 130px; z-index: 26;
        display: flex; align-items: center; gap: 8px;
        padding: 6px 11px; border-radius: 99px;
        background: rgba(247, 243, 232, 0.95);
        border: 1.5px solid #A77D22; color: #342314;
        box-shadow: 0 4px 14px rgba(18, 12, 6, 0.3);
        font: 12px "PingFang SC","Noto Sans SC",sans-serif;
      }
      #qmx-ai-npc-chip.sea { bottom: 178px; }
      #qmx-ai-npc-chip button {
        padding: 2px 9px; border-radius: 99px; border: 1px solid #6b2216;
        background: #8C3424; color: #FBF4E4; font-size: 11.5px; cursor: pointer; font-weight: 600;
      }
      #qmx-ai-npc-chip button:hover { background: #73291b; }

      #qmx-ai-dock {
        position: fixed; right: 14px; bottom: 14px; z-index: 27;
        width: 316px; display: flex; gap: 10px; align-items: center;
        padding: 8px 10px; border-radius: 7px;
        background: rgba(243, 234, 211, 0.94);
        border: 1.5px solid #A77D22;
        box-shadow: 0 6px 18px rgba(20, 12, 5, 0.34), inset 0 0 0 1px rgba(201,162,76,0.45);
        color: #342314; font: 12px/1.45 "PingFang SC","Noto Sans SC",sans-serif;
        transition: bottom .15s ease;
      }
      #qmx-ai-dock.sea { bottom: 62px; }
      .qmx-ai-dock-main { flex: 1; min-width: 0; }
      .qmx-ai-dock-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 3px; }
      .qmx-ai-dock-name { font-weight: 700; font-size: 12.5px; color: #4C2314; white-space: nowrap; }
      .qmx-ai-pill {
        font-size: 10.5px; padding: 1px 6px; border-radius: 99px;
        background: #E6D9B8; border: 1px solid #B59B69; color: #4C2314; white-space: nowrap;
      }
      .qmx-ai-pill.live { background: #DCEBD9; border-color: #245724; color: #245724; font-weight: 700; }
      .qmx-ai-dock-line {
        font-size: 11.5px; color: #3D2B19;
        display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
        min-height: 32px;
      }
      .qmx-ai-dock-actions { display: flex; gap: 5px; margin-top: 5px; align-items: center; flex-wrap: wrap; }
      .qmx-ai-btn {
        padding: 2px 8px; border-radius: 4px; border: 1px solid #8A6826;
        background: #F7F3E8; color: #342314; font-size: 11px; cursor: pointer; font-weight: 600;
      }
      .qmx-ai-btn:hover { background: #EADCB8; }
      .qmx-ai-btn.primary { background: #8C3424; border-color: #6B2216; color: #FBF4E4; }
      .qmx-ai-btn.primary:hover { background: #75281A; }
      .qmx-ai-quest-badge {
        margin-left: auto; font-size: 10.5px; color: #1E4492; font-weight: 700;
      }

      #qmx-ai-drawer {
        position: fixed; top: 14px; right: 14px; bottom: 14px; z-index: 38;
        width: min(376px, calc(100vw - 28px));
        display: flex; flex-direction: column;
        background: rgba(243, 234, 211, 0.97);
        border: 2px solid #A77D22; border-radius: 8px;
        box-shadow: 0 12px 32px rgba(15, 9, 3, 0.45), inset 0 0 0 1px rgba(201,162,76,0.5);
        color: #342314; font: 12.5px/1.5 "PingFang SC","Noto Sans SC",sans-serif;
        overflow: hidden;
      }
      .qmx-ai-drw-hdr {
        display: flex; gap: 10px; align-items: center; padding: 10px 12px;
        background: linear-gradient(180deg, rgba(247,243,232,0.98), rgba(230,217,184,0.8));
        border-bottom: 1.5px solid #BFA980;
      }
      .qmx-ai-drw-tabs {
        display: flex; gap: 6px; padding: 8px 12px 6px; border-bottom: 1px solid #D4C29A; flex-wrap: wrap;
        background: rgba(247,243,232,0.55);
      }
      .qmx-ai-tab {
        padding: 3px 9px; border-radius: 4px; border: 1px solid #9E8354;
        background: #EFE4C8; color: #342314; font-size: 11.5px; cursor: pointer;
      }
      .qmx-ai-tab.active { background: #4C2314; color: #F7F3E8; border-color: #34160A; font-weight: 700; }
      .qmx-ai-tab:disabled { opacity: 0.45; cursor: not-allowed; }
      .qmx-ai-mates-bar {
        display: flex; gap: 5px; padding: 6px 12px; border-bottom: 1px solid #D8C9A6; flex-wrap: wrap;
        background: rgba(247,243,232,0.35);
      }
      .qmx-ai-mate-chip {
        display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 4px;
        border: 1px solid #B59B69; background: #F7F3E8; font-size: 11px; cursor: pointer;
      }
      .qmx-ai-mate-chip.active { border-color: #8C3424; background: #F8E5D7; font-weight: 700; }
      .qmx-ai-quests {
        padding: 7px 12px; background: rgba(255,251,240,0.65); border-bottom: 1px solid #D8C9A6;
      }
      .qmx-ai-quest-card {
        padding: 5px 8px; margin-top: 4px; border-radius: 4px;
        background: #F7F3E8; border: 1px solid #C8B388; font-size: 11.5px;
      }
      .qmx-ai-feed {
        flex: 1; overflow-y: auto; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px;
      }
      .qmx-ai-msg {
        padding: 7px 10px; border-radius: 6px; max-width: 92%; word-break: break-word;
      }
      .qmx-ai-msg.player {
        align-self: flex-end; background: #E3ECF8; border: 1px solid #7E97C2; color: #192D50;
      }
      .qmx-ai-msg.ai {
        align-self: flex-start; background: #FFFDF7; border: 1px solid #C8B388; color: #342314;
      }
      .qmx-ai-msg-meta {
        font-size: 10.5px; color: #6E583E; margin-bottom: 2px; display: flex; gap: 6px; align-items: center;
      }
      .qmx-ai-badges { display: flex; gap: 4px; flex-wrap: wrap; margin-top: 5px; }
      .qmx-ai-fx-pill {
        font-size: 10.5px; padding: 1px 6px; border-radius: 3px;
        background: #EFE4C8; border: 1px solid #B59B69; color: #4C2314; font-weight: 600;
      }
      .qmx-ai-quick {
        display: flex; gap: 6px; flex-wrap: wrap; padding: 6px 12px; border-top: 1px solid #D8C9A6;
        background: rgba(247,243,232,0.5);
      }
      .qmx-ai-form {
        display: flex; flex-direction: column; gap: 6px; padding: 9px 12px;
        border-top: 1.5px solid #BFA980; background: #EFE4C8;
      }
      .qmx-ai-input-row { display: flex; gap: 6px; }
      .qmx-ai-input-row input {
        flex: 1; padding: 6px 9px; border-radius: 4px; border: 1px solid #8A6826;
        background: #FFFDF7; color: #342314; font: 12.5px "PingFang SC","Noto Sans SC",sans-serif;
      }
      .qmx-ai-form-opts {
        display: flex; justify-content: space-between; align-items: center; font-size: 11px; color: #5C4630;
      }
    `;
    document.head.appendChild(style);
  }

  private bindEvents(): void {
    this.npcChip.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button[data-act="talk-npc"]');
      if (btn && this.nearbyNpc) {
        this.openForNpc(this.nearbyNpc);
      }
    });

    this.dock.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button[data-act]') as HTMLButtonElement | null;
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'open-drawer') {
        this.setDrawerOpen(!this.drawerOpen);
      } else if (act === 'toggle-mute') {
        this.callbacks.onToggleMute();
      }
    });

    this.drawer.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const btn = target.closest('button[data-act]') as HTMLButtonElement | null;
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'close-drawer') {
        this.close();
      } else if (act === 'tab-mate') {
        this.setSpeaker({ kind: 'mate', mateId: this.activeMateId });
      } else if (act === 'tab-npc' && this.nearbyNpc) {
        this.setSpeaker({
          kind: 'npc',
          npcId: this.nearbyNpc.id,
          archetype: this.nearbyNpc.archetype,
          ...(this.nearbyNpc.label ? { label: this.nearbyNpc.label } : {}),
        });
      } else if (act === 'tab-director') {
        this.setSpeaker({ kind: 'director' });
      } else if (act === 'select-mate') {
        const mateId = btn.dataset.mateId as MateId | undefined;
        if (mateId && Object.hasOwn(CORE_OFFICERS, mateId)) {
          this.activeMateId = mateId;
          this.callbacks.onSelectMate(mateId);
          this.setSpeaker({ kind: 'mate', mateId });
        }
      } else if (act === 'quick-reply') {
        const text = btn.dataset.text;
        if (text && !this.busy) void this.callbacks.onSendChat(this.currentSpeaker, text, this.visionToggle);
      } else if (act === 'observe-now') {
        if (!this.busy) this.callbacks.onTriggerObserveNow(this.currentSpeaker, this.visionToggle);
      }
    });

    this.drawer.addEventListener('change', (e) => {
      const el = e.target as HTMLInputElement;
      if (el?.dataset?.role === 'vision-check') {
        this.visionToggle = el.checked;
      }
    });

    this.drawer.addEventListener('submit', (e) => {
      e.preventDefault();
      if (this.busy) return;
      const input = this.drawer.querySelector('input[data-role="chat-input"]') as HTMLInputElement | null;
      const text = input?.value.trim() ?? '';
      if (!text) return;
      if (input) input.value = '';
      void this.callbacks.onSendChat(this.currentSpeaker, text, this.visionToggle);
    });
  }

  get isOpen(): boolean {
    return this.drawerOpen;
  }

  private syncNpcChipVisibility(): void {
    if (!this.nearbyNpc || !this.overlayVisible || this.seaMode || this.drawerOpen) {
      this.npcChip.style.display = 'none';
    } else {
      this.npcChip.style.display = 'flex';
    }
  }

  setDrawerOpen(open: boolean): void {
    this.drawerOpen = open;
    this.drawer.style.display = this.overlayVisible && open ? 'flex' : 'none';
    this.dock.style.display = this.overlayVisible && !open ? 'flex' : 'none';
    this.syncNpcChipVisibility();
    if (open) {
      this.renderDrawer();
      const input = this.drawer.querySelector('input[data-role="chat-input"]') as HTMLInputElement | null;
      input?.focus();
    } else {
      this.renderDock();
    }
  }

  close(): void {
    this.setDrawerOpen(false);
  }

  openForCompanion(): void {
    this.setSpeaker({ kind: 'mate', mateId: this.activeMateId });
    this.setDrawerOpen(true);
  }

  openForNpc(npc: ObservedNpcInfo): void {
    this.nearbyNpc = npc;
    this.setSpeaker({
      kind: 'npc',
      npcId: npc.id,
      archetype: npc.archetype,
      ...(npc.label ? { label: npc.label } : {}),
    });
    this.setDrawerOpen(true);
  }

  setSpeaker(speaker: AiSpeakerTarget): void {
    this.currentSpeaker = speaker;
    if (speaker.kind === 'mate') this.activeMateId = speaker.mateId;
    this.renderDrawer();
  }

  getSpeaker(): AiSpeakerTarget {
    return this.currentSpeaker;
  }

  setVisible(visible: boolean): void {
    this.overlayVisible = visible;
    this.root.style.display = visible ? '' : 'none';
    if (visible) {
      this.drawer.style.display = this.drawerOpen ? 'flex' : 'none';
      this.dock.style.display = !this.drawerOpen ? 'flex' : 'none';
    }
    this.syncNpcChipVisibility();
  }

  setSeaMode(sea: boolean): void {
    if (this.seaMode === sea) return;
    this.seaMode = sea;
    this.dock.classList.toggle('sea', sea);
    this.npcChip.classList.toggle('sea', sea);
  }

  setStatus(status: AiStatusInfo): void {
    this.status = status;
    this.renderDock();
    if (this.drawerOpen) this.renderDrawer();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.renderDock();
    if (this.drawerOpen) this.renderDrawer();
  }

  setBusy(busy: boolean): void {
    this.busy = busy;
    if (this.drawerOpen) this.renderDrawer();
  }

  setMateRoster(activeMateId: MateId, recruited: readonly MateId[]): void {
    this.activeMateId = activeMateId;
    this.recruitedMates = recruited.length > 0 ? recruited : [activeMateId];
    this.renderDock();
    if (this.drawerOpen) this.renderDrawer();
  }

  setNearbyNpc(npc: ObservedNpcInfo | null): void {
    const prevId = this.nearbyNpc?.id ?? null;
    const nextId = npc?.id ?? null;
    this.nearbyNpc = npc;
    this.syncNpcChipVisibility();
    if (npc && prevId !== nextId) {
      this.npcChip.innerHTML =
        `<span>附近：<b>${escHtml(npcDisplayName(npc))}</b></span>` +
        `<button type="button" data-act="talk-npc">交谈 [G]</button>`;
    }
    if (this.drawerOpen && prevId !== nextId) this.renderDrawer();
  }

  setWorldContext(gameDay: number, quests: readonly AiMicroQuest[]): void {
    const prevCount = this.microQuests.length;
    this.gameDay = gameDay;
    this.microQuests = quests.filter((q) => q.status === 'active');
    if (prevCount !== this.microQuests.length) this.renderDock();
    if (this.drawerOpen) this.renderDrawer();
  }

  restoreMemoryFromSnapshot(memoryBySpeaker: Record<string, AiMemoryEntry[]>): void {
    this.feedBySpeaker.clear();
    for (const [k, entries] of Object.entries(memoryBySpeaker)) {
      this.feedBySpeaker.set(
        k,
        entries
          .filter((e) => e.role === 'player' || e.role === 'ai')
          .map((e) => ({
            role: e.role === 'player' ? 'player' : 'ai',
            speakerName: e.role === 'player' ? 'Qsir 船长' : k,
            text: e.text,
          })),
      );
    }
    if (this.drawerOpen) this.renderDrawer();
  }

  recordPlayerUtterance(speaker: AiSpeakerTarget, text: string): void {
    const key = speakerKey(speaker);
    const list = this.feedBySpeaker.get(key) ?? [];
    list.push({ role: 'player', speakerName: 'Qsir 船长', text });
    if (list.length > AI_GUARDRAIL_LIMITS.maxMemoryEntries * 2) list.shift();
    this.feedBySpeaker.set(key, list);
    if (this.drawerOpen) this.renderDrawer();
  }

  applyAiResponse(res: AiResponse, appliedEffects: readonly AiEffect[], microQuests: readonly AiMicroQuest[], gameDay: number): void {
    this.gameDay = gameDay;
    this.microQuests = microQuests.filter((q) => q.status === 'active');
    this.emotion = res.emotion;
    this.dockSnippet = res.bubbleText ?? res.replyText;
    if (res.quickReplies && res.quickReplies.length > 0) {
      this.quickReplies = res.quickReplies;
    }

    const key = speakerKey(res.speaker);
    const list = this.feedBySpeaker.get(key) ?? [];
    const badges = formatEffectsBadges(appliedEffects);
    list.push({
      role: 'ai',
      speakerName: speakerTitle(res.speaker),
      text: res.replyText,
      providerLabel: res.provider === 'fallback' ? '离线航海脑' : res.provider.toUpperCase(),
      effectBadges: badges,
      usedVision: res.usedVision,
    });
    if (list.length > AI_GUARDRAIL_LIMITS.maxMemoryEntries * 2) list.shift();
    this.feedBySpeaker.set(key, list);

    this.renderDock();
    if (this.drawerOpen) this.renderDrawer();
  }

  updateSceneBubbles(items: readonly SceneBubbleView[]): void {
    if (!this.overlayVisible || this.seaMode) {
      if (this.lastBubbleSignature !== '') {
        this.bubbleLayer.innerHTML = '';
        this.lastBubbleSignature = '';
      }
      return;
    }
    const sig = items
      .map((b) => `${b.id}@${Math.round(b.x)},${Math.round(b.y)}:${b.text}`)
      .join('|');
    if (sig === this.lastBubbleSignature) return;
    this.lastBubbleSignature = sig;

    if (items.length === 0) {
      this.bubbleLayer.innerHTML = '';
      return;
    }
    const placed: { x: number; y: number }[] = [];
    const maxRight = this.drawerOpen ? Math.max(240, window.innerWidth - 404) : window.innerWidth - 84;
    this.bubbleLayer.innerHTML = items
      .map((b) => {
        const left = Math.max(84, Math.min(maxRight, Math.round(b.x)));
        let top = Math.max(54, Math.min(window.innerHeight - 36, Math.round(b.y)));
        for (let iter = 0; iter < 4; iter++) {
          if (!placed.some((p) => Math.abs(left - p.x) < 150 && Math.abs(top - p.y) < 58)) break;
          top = Math.max(54, top - 62);
        }
        placed.push({ x: left, y: top });
        return `<div class="qmx-scene-bubble ${b.isNpc ? 'npc' : ''}" style="left:${left}px;top:${top}px">
          <div class="qmx-scene-bubble-who">${escHtml(b.speakerName)}</div>
          <div>${escHtml(b.text)}</div>
        </div>`;
      })
      .join('');
  }

  private renderDock(): void {
    const mateName = CORE_OFFICERS[this.activeMateId]?.zh ?? speakerDisplayName(this.activeMateId);
    const live = this.status.available && this.status.activeProvider !== 'fallback';
    const modeLabel = live ? `${this.status.activeProvider.toUpperCase()} 在线` : '离线航海脑';
    this.dock.innerHTML =
      `${renderExpressionAvatarHtml(this.activeMateId, this.emotion, mateName, 52)}` +
      `<div class="qmx-ai-dock-main">` +
      `<div class="qmx-ai-dock-top">` +
      `<span class="qmx-ai-dock-name">${escHtml(mateName)}</span>` +
      `<span class="qmx-ai-pill ${live ? 'live' : ''}">${escHtml(modeLabel)}</span>` +
      `</div>` +
      `<div class="qmx-ai-dock-line">${escHtml(this.dockSnippet)}</div>` +
      `<div class="qmx-ai-dock-actions">` +
      `<button type="button" class="qmx-ai-btn primary" data-act="open-drawer">对话 [T]</button>` +
      `<button type="button" class="qmx-ai-btn" data-act="toggle-mute">${this.muted ? '已静音' : '静音 [Alt+A]'}</button>` +
      `<span class="qmx-ai-quest-badge qmx-num">微委托 ${this.microQuests.length}/${AI_GUARDRAIL_LIMITS.maxActiveMicroQuests}</span>` +
      `</div>` +
      `</div>`;
  }

  private renderDrawer(): void {
    if (!this.drawerOpen) return;
    const persona = getPersonaForSpeaker(this.currentSpeaker);
    const title = speakerTitle(this.currentSpeaker);
    const live = this.status.available && this.status.activeProvider !== 'fallback';
    const statusText = live
      ? `${this.status.activeProvider.toUpperCase()}${this.status.visionCapable ? ' · 可见画面' : ''}`
      : '离线航海脑 · 1550s 语料驱动';

    const avatarHtml =
      this.currentSpeaker.kind === 'mate'
        ? renderExpressionAvatarHtml(this.currentSpeaker.mateId, this.emotion, title, 54)
        : renderExpressionAvatarHtml(
            this.currentSpeaker.kind === 'npc' ? this.currentSpeaker.npcId : 'captain-leonor',
            this.emotion,
            title,
            54,
          );

    const mateTabs =
      this.currentSpeaker.kind === 'mate'
        ? `<div class="qmx-ai-mates-bar">${this.recruitedMates
            .map((id) => {
              const zh = CORE_OFFICERS[id]?.zh ?? id;
              const active = this.currentSpeaker.kind === 'mate' && this.currentSpeaker.mateId === id;
              return `<button type="button" class="qmx-ai-mate-chip ${active ? 'active' : ''}" data-act="select-mate" data-mate-id="${escHtml(id)}">` +
                `${renderOfficerSpriteBadgeHtml(id, zh, 18)}<span>${escHtml(zh)}</span></button>`;
            })
            .join('')}</div>`
        : '';

    const questHtml =
      this.microQuests.length > 0
        ? `<div class="qmx-ai-quests"><div style="font-size:11px;font-weight:700;color:#4C2314">活跃微委托 (${this.microQuests.length}/${AI_GUARDRAIL_LIMITS.maxActiveMicroQuests})</div>` +
          this.microQuests
            .map((q) => {
              const daysLeft = Math.max(0, q.expiresDay - Math.floor(this.gameDay));
              return `<div class="qmx-ai-quest-card"><b>${escHtml(q.titleZh)}</b> · <span class="qmx-num">${q.rewardGold}金/${q.rewardFame}名声</span> · 剩 ${daysLeft} 日<div style="color:#5C4630">${escHtml(q.descriptionZh)}</div></div>`;
            })
            .join('') +
          `</div>`
        : '';

    const key = speakerKey(this.currentSpeaker);
    const items = this.feedBySpeaker.get(key) ?? [];
    const feedHtml =
      items.length > 0
        ? items
            .map((m) => {
              const badges = (m.effectBadges ?? [])
                .map((b) => `<span class="qmx-ai-fx-pill">${escHtml(b)}</span>`)
                .join('');
              const metaExtra = m.providerLabel ? `<span>· ${escHtml(m.providerLabel)}</span>` : '';
              const visionTag = m.usedVision ? '<span>· 看过画面</span>' : '';
              return `<div class="qmx-ai-msg ${m.role}">
                <div class="qmx-ai-msg-meta"><b>${escHtml(m.speakerName)}</b>${metaExtra}${visionTag}</div>
                <div>${escHtml(m.text)}</div>
                ${badges ? `<div class="qmx-ai-badges">${badges}</div>` : ''}
              </div>`;
            })
            .join('')
        : `<div class="qmx-ai-msg ai"><div class="qmx-ai-msg-meta"><b>${escHtml(title)}</b></div><div>${escHtml(persona.voiceStyleZh)}</div></div>`;

    const quickHtml =
      this.quickReplies.length > 0
        ? `<div class="qmx-ai-quick">${this.quickReplies
            .slice(0, AI_GUARDRAIL_LIMITS.maxQuickReplies)
            .map(
              (q) =>
                `<button type="button" class="qmx-ai-btn" data-act="quick-reply" data-text="${escHtml(q)}" ${this.busy ? 'disabled' : ''}>${escHtml(q)}</button>`,
            )
            .join('')}</div>`
        : '';

    this.drawer.innerHTML =
      `<div class="qmx-ai-drw-hdr">` +
      avatarHtml +
      `<div style="flex:1;min-width:0">` +
      `<div style="font-weight:700;font-size:14px;color:#4C2314">${escHtml(title)} · <span style="font-weight:400;font-size:11.5px">${escHtml(persona.roleZh)}</span></div>` +
      `<div style="font-size:11px;color:${live ? '#245724' : '#5C4630'}">${escHtml(statusText)}</div>` +
      `</div>` +
      `<button type="button" class="qmx-ai-btn" data-act="close-drawer" title="关闭 [Esc]">关闭 [Esc]</button>` +
      `</div>` +
      `<div class="qmx-ai-drw-tabs">` +
      `<button type="button" class="qmx-ai-tab ${this.currentSpeaker.kind === 'mate' ? 'active' : ''}" data-act="tab-mate">随行副官</button>` +
      `<button type="button" class="qmx-ai-tab ${this.currentSpeaker.kind === 'npc' ? 'active' : ''}" data-act="tab-npc" ${this.nearbyNpc ? '' : 'disabled'}>眼前人物${this.nearbyNpc ? `(${escHtml(npcDisplayName(this.nearbyNpc))})` : ''}</button>` +
      `<button type="button" class="qmx-ai-tab ${this.currentSpeaker.kind === 'director' ? 'active' : ''}" data-act="tab-director">航海导演</button>` +
      `<button type="button" class="qmx-ai-btn" style="margin-left:auto" data-act="observe-now" ${this.busy ? 'disabled' : ''}>点评眼下</button>` +
      `</div>` +
      mateTabs +
      questHtml +
      `<div class="qmx-ai-feed" data-role="ai-feed">${feedHtml}</div>` +
      quickHtml +
      `<form class="qmx-ai-form">` +
      `<div class="qmx-ai-input-row">` +
      `<input type="text" data-role="chat-input" maxlength="${AI_GUARDRAIL_LIMITS.maxReplyChars}" placeholder="${this.busy ? '正在斟酌回话...' : '提问、打听商情，或请港民带路...'}" ${this.busy ? 'disabled' : ''} />` +
      `<button type="submit" class="qmx-ai-btn primary" ${this.busy ? 'disabled' : ''}>发送</button>` +
      `</div>` +
      `<div class="qmx-ai-form-opts">` +
      `<label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer"><input type="checkbox" data-role="vision-check" ${this.visionToggle ? 'checked' : ''}/> 附带当前画面截图</label>` +
      `<span>${this.muted ? '主动点评已静音' : '实时观察开启'}</span>` +
      `</div>` +
      `</form>`;

    const feedEl = this.drawer.querySelector('[data-role="ai-feed"]') as HTMLDivElement | null;
    if (feedEl) feedEl.scrollTop = feedEl.scrollHeight;
  }
}
