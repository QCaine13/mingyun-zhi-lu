// S1 + Wave 2 Controller: manages world prewarm, harbor 'berth' departure/entry, doorway
// interactions & facility modals (market/harbor/tavern/shipyard/guild/inn/bank), sea HUD with
// provisions & discoveries, daily consumption/starvation settlement, and GameSave v2 persistence.
import { isTypingTarget, keyName } from '../input.ts';
import type { BuildingKind, Facing } from '../port/layout.ts';
import { npcArchetypeInfo } from '../port/styles.ts';
import type { TimeName } from '../render/lighting.ts';
import {
  applyDuelOutcomeToPlayState,
  applyNavalOutcomeToPlayState,
  buildCaptainDuelFromPlayState,
  buildNavalBattleFromPlayState,
  createBattleFromSeaEncounter,
  restoreCaptainDuel,
  restoreNavalBattle,
  settleEncounterBattleOnAiFleets,
  stepCaptainDuel,
  stepNavalBattle,
  type CaptainDuelState,
  type Duelist,
  type NavalBattleOutcome,
  type NavalBattleState,
  type ScalingTier,
} from '../combat/index.ts';
import {
  addHintCoin,
  applyDebateOutcomeToPlayState,
  applyExpeditionOutcomeToPlayState,
  applyLaytonOutcomeToPlayState,
  CASE_LISBON_CEUTA_SALT,
  createPuzzleProgress,
  getDebateCase,
  investigateSpot,
  listPortPuzzleTriggers,
  syncUnlockedMatesToPlayState,
  type PuzzlePortId,
  type PuzzleProgressSnapshot,
} from '../puzzle/index.ts';
import {
  createAiFleetSimulation,
  hailMerchantFleet,
  inspectAiFleet,
  restoreAiFleets,
  stepAiFleets,
  type AiFleetSimulation,
  type AiFleetState,
} from '../sail/aiFleets.ts';
import type { Destination } from '../sail/autopilot.ts';
import { calendarDate, clockFrom, type Clock } from '../sail/calendar.ts';
import type { SailSetting, ShipKind } from '../sail/config.ts';
import {
  createEncounterTracker,
  evaluateSeaEncounters,
  markEncounterResolved,
  type EncounterTracker,
  type SeaEncounterOffer,
} from '../sail/encounters.ts';
import {
  canForageCoast,
  executeCoastalForage,
  resolveStormAction,
  sampleSeaCondition,
  type SeaCondition,
  type StormAction,
} from '../sail/hazards.ts';
import { portsAt } from '../sail/ports.ts';
import { Voyage, type VoyageEvent, type VoyageView } from '../sail/voyage.ts';
import { SeaView, type SeaViewPerf } from '../sea/seaView.ts';
import { PORT_ZH } from '../play/catalog.ts';
import { checkDiscoveries } from '../play/discoveries.ts';
import { SHIP_BLUEPRINTS, type ShipBlueprintId } from '../play/fleet.ts';
import { getEffectiveSkills, recruitOfficer } from '../play/officers.ts';
import {
  appendLog,
  applySeaDay,
  buySupplies,
  buyTradeGood,
  createInitialPlayState,
  recordDiscoveries,
  recordVisitedPort,
  reportDiscoveries,
  sellTradeGood,
  shipCapacity,
  usedHold,
  type PlayState,
} from '../play/playerState.ts';
import { investInPort, type InvestmentTrack } from '../play/ports.ts';
import {
  getDailyProvisionConsumption,
  crewSpeedFactor,
  getProvisionSummary,
  nearestPlayablePort,
} from '../play/provisions.ts';
import { MATE_IDS, PUZZLE_PORT_IDS, type MateId } from '../puzzle/journal.ts';
import {
  AiDirectorEngine,
  createEmptyAiState,
  type AiEngineTurnResult,
  type AiEventKind,
  type AiSpeakerTarget,
  type ObservationFrame,
  type ObservedNpcInfo,
} from '../ai/index.ts';
import { CORE_OFFICERS } from '../play/officers.ts';
import { distanceNm } from '../world/grid.ts';
import { AiCompanionOverlay, type SceneBubbleView } from './aiCompanionOverlay.ts';
import {
  applyCoastalForageToPlayState,
  applyCrewHealthDayToPlayState,
  applyFleetDisruptionToPlayState,
  applyStormOutcomeToPlayState,
  evaluatePlayCrewHealth,
  recordMerchantHail,
  restoreSeaEcosystemBundle,
  serializeSeaEcosystemBundle,
} from '../play/seaBridge.ts';
import { loadBrowserFineIndex, loadBrowserFineTile, loadBrowserWorld } from '../world/browser.ts';
import type { FineIndex } from '../world/fine.ts';
import { WIND_FORCE } from '../world/flow.ts';
import type { Port } from '../world/ports.ts';
import type { World } from '../world/world.ts';
import type { App } from './app.ts';
import { CombatOverlay } from './combatOverlay.ts';
import { PortFacilitiesUI, type LogbookTab } from './portFacilities.ts';
import { PuzzleOverlay } from './puzzleOverlay.ts';
import {
  clearLocalSave,
  GAME_SAVE_VERSION,
  loadLocalSave,
  parseSave,
  restoreAiFromSave,
  restorePuzzleFromSave,
  saveLocal,
  serializeSave,
  type CombatSaveData,
  type GameSaveV2,
  type PuzzleSaveData,
} from './save.ts';
import { escHtml } from './uiTheme.ts';

export const PLAYABLE_PORTS: ReadonlySet<string> = new Set(Object.keys(PORT_ZH));
const SAIL_ZH: Record<SailSetting, string> = { furled: '收帆', half: '半帆', full: '满帆' };
const START_DATE = { year: 1550, month: 3, day: 15, hour: 12 };
const START_ABS_DAY = 1550 * 365 + 73; // 1550-03-15 whole day index

export type SceneMode = 'port' | 'sea';

interface PrewarmResult {
  world: World;
  fineIndex: FineIndex;
}

export class SailingController {
  private sceneMode: SceneMode = 'port';
  private worldUrl = new URL('/world/', location.href);
  private prewarmPromise: Promise<PrewarmResult> | null = null;
  private voyage: Voyage | null = null;
  private boundVoyage: Voyage | null = null;
  private seaView: SeaView | null = null;
  private playState: PlayState = createInitialPlayState();
  private puzzleProgress: PuzzleProgressSnapshot = createPuzzleProgress(5);
  private pendingCombatSave: CombatSaveData | null = null;
  private aiFleets: AiFleetSimulation | null = null;
  private encounterTracker: EncounterTracker = createEncounterTracker();
  private activeEncounter: SeaEncounterOffer | null = null;
  private lastEcoTotalMin: number | null = null;
  private lastSeaCondition: SeaCondition | null = null;
  private portDaysElapsed = 0;

  private nearBerth = false;
  private entryPort: Port | null = null;
  private departSuppressPortId: string | null = null;
  private autoSaveAccum = 0;
  private transitionBusy = false;

  private readonly facilities: PortFacilitiesUI;
  private readonly combatOverlay: CombatOverlay;
  private readonly puzzleOverlay: PuzzleOverlay;
  private readonly aiEngine: AiDirectorEngine;
  private readonly aiOverlay: AiCompanionOverlay;
  private aiSeq = 0;
  private aiSimSec = 0;
  private heroIdleSec = 0;
  private lastHeroX = NaN;
  private lastHeroZ = NaN;
  private lastAiTickSec = -10;
  private aiInFlight = false;
  private activeMateId: MateId = 'mate-inacio';
  private lastTradeText?: string;
  private lastCombatText?: string;
  private lastObservedHazard = 'clear';
  private nearbyTalkNpc: ObservedNpcInfo | null = null;
  private activeHeroBubble: { speakerName: string; text: string; expiresAt: number } | null = null;
  private readonly uiRoot: HTMLDivElement;
  private readonly dockPrompt: HTMLDivElement;
  private readonly entryPrompt: HTMLDivElement;
  private readonly seaHud: HTMLDivElement;
  private readonly windHud: HTMLDivElement;
  private readonly actionHud: HTMLDivElement;
  private readonly encounterModal: HTMLDivElement;
  private readonly toastEl: HTMLDivElement;
  private toastTimer: number | null = null;
  private readonly fileInput: HTMLInputElement;
  private readonly portWheelHandler: ((dy: number) => void) | null;

  constructor(
    private readonly app: App,
    private readonly portHint: HTMLElement | null,
    private readonly errors: string[],
  ) {
    this.injectStyles();
    this.portWheelHandler = app.input.wheelHandler;

    this.uiRoot = document.createElement('div');
    this.uiRoot.id = 'sailing-ui';
    document.body.appendChild(this.uiRoot);

    this.dockPrompt = this.makeEl(
      'sea-prompt',
      '<span class="sea-prompt-text">泊位旁</span><button type="button" data-act="depart">登船出航 [Enter]</button>',
    );
    this.entryPrompt = this.makeEl(
      'sea-prompt',
      '<span class="sea-prompt-text" data-role="label">驶入港口？</span><button type="button" data-act="enter">靠岸入港 [Enter]</button>',
    );
    this.seaHud = this.makeEl('sea-hud sea-hud-tl', '');
    this.windHud = this.makeEl('sea-hud sea-hud-tr', '');
    this.actionHud = this.makeEl(
      'sea-hud sea-hud-br',
      '<button type="button" data-act="chart">海图 [M]</button>' +
        '<button type="button" data-act="journal">手账 [K]</button>' +
        '<button type="button" data-act="forage">近岸补给</button>' +
        '<button type="button" data-act="logbook">舰队 [J]</button>' +
        '<button type="button" data-act="day">昼夜随日 [L]</button>' +
        '<button type="button" data-act="export">导出存档</button>' +
        '<button type="button" data-act="import">导入存档</button>' +
        '<button type="button" data-act="reset">重置航程</button>',
    );
    this.encounterModal = this.makeEl('sea-encounter-backdrop', '');
    this.toastEl = this.makeEl('sea-toast', '');

    this.fileInput = document.createElement('input');
    this.fileInput.type = 'file';
    this.fileInput.accept = '.json,application/json';
    this.fileInput.style.display = 'none';
    this.uiRoot.appendChild(this.fileInput);

    this.combatOverlay = new CombatOverlay();
    this.aiEngine = new AiDirectorEngine({ seed: this.playState.worldSeed });
    this.aiOverlay = new AiCompanionOverlay({
      onSendChat: (speaker, text, useVision) => {
        void this.handleAiChat(speaker, text, useVision);
      },
      onToggleMute: () => {
        const next = !this.aiEngine.isMuted();
        this.aiEngine.setMuted(next);
        this.aiOverlay.setMuted(next);
        this.showToast(next ? '已静音 AI 主动点评' : '已恢复 AI 实时观察', 2000);
      },
      onSelectMate: (mateId) => {
        this.activeMateId = mateId;
        this.syncAiRoster();
      },
      onTriggerObserveNow: (speaker, useVision) => {
        void this.handleAiObserve(this.sceneMode === 'sea' ? 'director_pulse' : 'idle_glance', {
          force: true,
          speaker,
          useVision,
        });
      },
    });
    this.puzzleOverlay = new PuzzleOverlay({
      getJournal: () => this.puzzleProgress.journal,
      setJournal: (next) => {
        this.puzzleProgress = { ...this.puzzleProgress, journal: next };
        this.saveCurrent();
      },
      getDifficulty: () => this.playState.difficulty,
      getProgress: () => this.puzzleProgress,
      onChartRevealed: () => this.saveCurrent(),
      onDebateSolved: (c, state) => {
        const res = applyDebateOutcomeToPlayState(this.playState, this.puzzleProgress, c, state, this.getCurrentDay());
        this.playState = res.playState;
        this.puzzleProgress = res.progress;
        this.facilities.renderBars();
        this.syncAiRoster();
        this.saveCurrent();
        this.showToast(res.applied && res.message ? res.message : `「${c.zh}」卷宗重温完毕`, 3400);
        if (res.applied) void this.handleAiObserve('puzzle_progress');
      },
      onPuzzleSolved: (p, session) => {
        const res = applyLaytonOutcomeToPlayState(this.playState, this.puzzleProgress, p, session, this.getCurrentDay());
        this.playState = res.playState;
        this.puzzleProgress = res.progress;
        this.facilities.renderBars();
        this.syncAiRoster();
        this.saveCurrent();
        this.showToast(res.applied && res.message ? res.message : '重温巧思谜题完成！', 2800);
        if (res.applied) void this.handleAiObserve('puzzle_progress');
      },
      onExpeditionSolved: (lvl, state) => {
        const res = applyExpeditionOutcomeToPlayState(this.playState, this.puzzleProgress, lvl, state, this.getCurrentDay());
        this.playState = res.playState;
        this.puzzleProgress = res.progress;
        this.facilities.renderBars();
        this.syncAiRoster();
        this.saveCurrent();
        this.showToast(res.applied && res.message ? res.message : `重温遗迹「${lvl.zh}」完毕`, 3400);
        if (res.applied) void this.handleAiObserve('puzzle_progress');
      },
      onToast: (msg) => this.showToast(msg),
    });

    this.facilities = new PortFacilitiesUI({
      getPortId: () => this.app.portId,
      getCurrentDay: () => this.getCurrentDay(),
      getClockText: () => this.formatCurrentDateText(),
      getPlayState: () => this.playState,
      getLayout: () => this.app.view.layout,
      replacePlayState: (next, toast) => {
        this.playState = next;
        this.facilities.renderBars();
        this.syncAiRoster();
        if (toast) this.showToast(toast);
        this.saveCurrent();
        if (this.sceneMode === 'sea') {
          this.voyage?.setCrewFactor(crewSpeedFactor(this.playState.ship.crew, this.playState.ship.minCrew));
          this.renderSeaNow(0);
        }
      },
      onStateChanged: (toast) => {
        this.syncAiRoster();
        if (toast) this.showToast(toast);
        this.saveCurrent();
        if (this.sceneMode === 'sea') {
          this.voyage?.setCrewFactor(crewSpeedFactor(this.playState.ship.crew, this.playState.ship.minCrew));
          this.renderSeaNow(0);
        }
        if (toast && (toast.startsWith('买入') || toast.startsWith('卖出'))) {
          this.lastTradeText = toast;
          void this.handleAiObserve('trade_complete');
        }
      },
      onShipKindChanged: (kind) => this.syncActiveShipKind(kind),
      onRestToTime: (time, advanceDay) => {
        this.app.view.lighting.setTime(time, false);
        if (advanceDay) {
          if (this.voyage) {
            const cd = calendarDate(this.voyage.clock);
            const nextMin = (cd.dayOfYear >= 0 ? this.voyage.clock.minute + 1440 : this.voyage.clock.minute) % (365 * 1440);
            const hourByTime: Record<TimeName, number> = { dawn: 6, day: 12, dusk: 18, night: 22 };
            const dayClock = { year: cd.year + (this.voyage.clock.minute + 1440 >= 365 * 1440 ? 1 : 0), minute: nextMin };
            const ncd = calendarDate(dayClock);
            this.voyage.setClock({ year: ncd.year, month: ncd.month, day: ncd.day, hour: hourByTime[time] });
          } else {
            this.portDaysElapsed += 1;
          }
          appendLog(this.playState, this.getCurrentDay(), `在 ${PORT_ZH[this.app.portId] ?? this.app.portId} 旅馆歇宿休整至次日。`);
        }
        this.saveCurrent();
      },
      onDepartRequest: () => void this.departFromPort(),
      getDayPeriod: () => this.app.view.lighting.timeName,
      getJournal: () => this.puzzleProgress.journal,
      getPuzzleProgress: () => this.puzzleProgress,
      onInvestigateSpot: (caseId, spotId) => this.handleInvestigateSpot(caseId, spotId),
      onOpenJournal: () => {
        this.app.input.enabled = false;
        this.puzzleOverlay.openJournal();
      },
      onOpenDebate: (caseId) => {
        this.app.input.enabled = false;
        this.puzzleOverlay.openDebate(caseId);
      },
      onOpenLayton: (puzzleId) => {
        this.app.input.enabled = false;
        this.puzzleOverlay.openLaytonPuzzle(puzzleId);
      },
      onOpenExpedition: (levelId) => {
        this.app.input.enabled = false;
        this.puzzleOverlay.openExpedition(levelId);
      },
      onLaunchCombatDemo: (mode) => this.launchCombatSession(mode, true),
      onToggleDifficulty: () => {
        this.playState.difficulty = this.playState.difficulty === 'voyager' ? 'captain' : 'voyager';
        this.saveCurrent();
        this.showToast(
          this.playState.difficulty === 'captain' ? '已切换至【船长荣耀】高危高回报档！' : '已切换至【航海家】策略平衡档',
          2400,
        );
      },
    });

    this.bindUi();
    this.bindKeys();
    this.bindAppHooks();
    this.syncVisibility();
    this.syncAiRoster();
    void this.aiEngine.refreshStatus().then((st) => this.aiOverlay.setStatus(st));
  }

  get mode(): SceneMode {
    return this.sceneMode;
  }

  get activeSeaView(): SeaView | null {
    return this.seaView;
  }

  get activeVoyage(): Voyage | null {
    return this.voyage;
  }

  getCurrentDay(): number {
    if (!this.voyage) return this.portDaysElapsed;
    const c = this.voyage.clock;
    const abs = c.year * 365 + Math.floor(c.minute / 1440);
    return Math.max(0, abs - START_ABS_DAY);
  }

  private formatCurrentDateText(): string {
    if (this.voyage) {
      const d = calendarDate(this.voyage.clock);
      return `${d.year}年${d.month}月${d.day}日`;
    }
    const base = clockFrom(START_DATE);
    const curMin = base.minute + this.portDaysElapsed * 1440;
    const yr = base.year + Math.floor(curMin / (365 * 1440));
    const rem = curMin % (365 * 1440);
    const d = calendarDate({ year: yr, minute: rem });
    return `${d.year}年${d.month}月${d.day}日`;
  }

  private syncActiveShipKind(kind: ShipKind): void {
    if (this.voyage) {
      this.voyage.setShipKind(kind);
      this.voyage.setCrewFactor(crewSpeedFactor(this.playState.ship.crew, this.playState.ship.minCrew));
    }
    this.seaView?.syncShipKind(kind);
    this.saveCurrent();
  }

  private makeEl(cls: string, html: string): HTMLDivElement {
    const d = document.createElement('div');
    d.className = cls;
    d.innerHTML = html;
    d.style.display = 'none';
    this.uiRoot.appendChild(d);
    return d;
  }

  private injectStyles(): void {
    if (document.getElementById('sailing-css')) return;
    const style = document.createElement('style');
    style.id = 'sailing-css';
    style.textContent = `
      .sea-label {
        position: fixed; left: 0; top: 0; padding: 2px 7px; border-radius: 3px;
        background: rgba(244, 236, 218, 0.9); border: 1px solid #59432d; color: #362516;
        font: 12px/1.3 "Songti SC","Noto Serif SC",serif; white-space: nowrap;
        box-shadow: 0 2px 6px rgba(15, 10, 5, 0.25);
      }
      .sea-label.primary {
        font-weight: 700; font-size: 13px; border-color: #8c3424; color: #5e1a10;
        background: rgba(250, 243, 224, 0.95);
      }
      .sea-hud {
        position: fixed; z-index: 18; padding: 9px 13px; border-radius: 5px;
        background: rgba(242, 232, 208, 0.92); border: 1.5px solid #5c4630; color: #362516;
        font: 12.5px/1.6 "PingFang SC","Noto Sans SC",sans-serif;
        box-shadow: 0 4px 14px rgba(20, 14, 8, 0.26); user-select: none;
      }
      .sea-hud-tl { top: 14px; left: 14px; min-width: 260px; }
      .sea-hud-tr { top: 14px; right: 14px; text-align: right; min-width: 170px; }
      .sea-hud-br { right: 14px; bottom: 14px; display: flex; gap: 6px; padding: 7px 9px; }
      .sea-hud button, .sea-prompt button {
        padding: 3px 9px; border-radius: 3px; border: 1px solid #6b5239; background: #efe4c8;
        color: #362516; font: 12px "PingFang SC","Noto Sans SC",sans-serif; cursor: pointer;
      }
      .sea-hud button:hover, .sea-prompt button:hover { background: #e3d2ab; }
      .sea-hud button.active { background: #8c3424; color: #fbf4e4; border-color: #6b2216; }
      .sea-prompt {
        position: fixed; z-index: 20; left: 50%; bottom: 52px; transform: translateX(-50%);
        display: flex; gap: 10px; align-items: center; padding: 8px 14px; border-radius: 5px;
        background: rgba(246, 238, 218, 0.96); border: 1.5px solid #75492b; color: #362516;
        font: 13px "PingFang SC","Noto Sans SC",sans-serif;
        box-shadow: 0 4px 16px rgba(15, 10, 5, 0.35);
      }
      .sea-toast {
        position: fixed; z-index: 50; top: 62px; left: 50%; transform: translateX(-50%);
        padding: 7px 16px; border-radius: 4px; background: rgba(48, 34, 22, 0.94);
        border: 1px solid #d4b988; color: #f6ecd4; font: 13px "PingFang SC",sans-serif;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
      }
      .sea-encounter-backdrop {
        position: fixed; inset: 0; z-index: 43;
        background: rgba(18, 13, 9, 0.56);
        display: flex; align-items: center; justify-content: center; padding: 18px;
      }
      .sea-encounter-card {
        width: min(560px, 94vw); background: #f3ead3; border: 2px solid #5c4630;
        border-radius: 6px; color: #342314; padding: 16px 20px;
        font: 13px/1.6 "PingFang SC","Noto Sans SC",sans-serif;
        box-shadow: 0 12px 32px rgba(10, 6, 2, 0.52);
      }
      .sea-encounter-card button {
        padding: 5px 11px; border-radius: 3px; border: 1px solid #6b5239; background: #efe4c8;
        color: #362516; font: 12.5px "PingFang SC",sans-serif; cursor: pointer;
      }
      .sea-encounter-card button.primary { background: #8c3424; color: #fbf4e4; border-color: #6b2216; }
    `;
    document.head.appendChild(style);
  }

  private showToast(msg: string, ms = 2600): void {
    this.toastEl.textContent = msg;
    this.toastEl.style.display = 'block';
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.style.display = 'none';
      this.toastTimer = null;
    }, ms);
  }

  private bindUi(): void {
    this.dockPrompt.querySelector('button')?.addEventListener('click', () => void this.departFromPort());
    this.entryPrompt.querySelector('button')?.addEventListener('click', () => void this.enterCurrentPort());

    this.seaHud.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button');
      if (btn?.dataset.act === 'clear-ap' && this.seaView) {
        this.seaView.clearCourse();
        this.showToast('已解除自动航行');
      }
    });

    this.windHud.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button');
      if (!btn || !this.seaView) return;
      const spd = btn.dataset.spd;
      if (spd !== undefined) this.seaView.setSpeedScale(Number(spd));
    });

    this.actionHud.addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest('button')?.dataset.act;
      if (!act) return;
      if (act === 'chart' && this.seaView) {
        this.seaView.setChartOpen();
      } else if (act === 'journal') {
        if (this.puzzleOverlay.isOpen) this.puzzleOverlay.close();
        else {
          this.app.input.enabled = false;
          this.puzzleOverlay.openJournal();
        }
      } else if (act === 'forage') {
        this.handleCoastalForageButton();
      } else if (act === 'logbook') {
        if (this.facilities.isModalOpen) this.facilities.closeModal();
        else this.facilities.openLogbook('fleet');
      } else if (act === 'day' && this.seaView) {
        this.seaView.setFixedDay(!this.seaView.isFixedDay);
        this.showToast(this.seaView.isFixedDay ? '已锁定正午白昼' : '已恢复自然昼夜');
        this.saveCurrent();
      } else if (act === 'export') {
        const snap = this.buildSave();
        if (!snap) return;
        const blob = new Blob([serializeSave(snap)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `qimingxing-save-${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(a.href);
        this.showToast('已导出存档 JSON');
      } else if (act === 'import') {
        this.fileInput.click();
      } else if (act === 'reset') {
        void this.resetVoyage();
      }
    });

    this.encounterModal.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button');
      if (!btn?.dataset.act) return;
      this.handleEncounterAction(btn.dataset.act, btn.dataset);
    });

    this.fileInput.addEventListener('change', async () => {
      const f = this.fileInput.files?.[0];
      this.fileInput.value = '';
      if (!f) return;
      try {
        const parsed = parseSave(await f.text());
        await this.restoreFromSave(parsed);
        this.showToast('存档导入成功');
      } catch (e) {
        this.showToast(`导入失败：${e instanceof Error ? e.message : String(e)}`);
      }
    });
  }

  private bindKeys(): void {
    window.addEventListener(
      'keydown',
      (e) => {
        const k = keyName(e);
        if (k === 'escape' && this.aiOverlay.isOpen) {
          e.preventDefault();
          e.stopImmediatePropagation();
          this.aiOverlay.close();
          return;
        }
        if (k === 'escape' && this.activeEncounter) {
          e.preventDefault();
          e.stopImmediatePropagation();
          this.dismissActiveEncounter();
          return;
        }
        if (k === 'escape' && this.facilities.isModalOpen) {
          e.preventDefault();
          e.stopImmediatePropagation();
          this.facilities.closeModal();
          this.app.input.enabled = true;
          return;
        }
        if (this.sceneMode === 'sea' && k === 'tab') {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      true,
    );

    window.addEventListener('keydown', (e) => {
      if (isTypingTarget(e.target)) return;
      if (this.combatOverlay.isOpen || this.puzzleOverlay.isOpen || this.activeEncounter) return;
      const k = keyName(e);

      if (k === 'j' && !e.repeat && this.app.mode === 'play') {
        if (this.facilities.isModalOpen) this.facilities.closeModal();
        else this.facilities.openLogbook('fleet');
        this.app.input.enabled = !this.facilities.isModalOpen;
        return;
      }

      if (k === 'k' && !e.repeat && this.app.mode === 'play') {
        if (this.facilities.isModalOpen) this.facilities.closeModal();
        this.app.input.enabled = false;
        this.puzzleOverlay.openJournal();
        return;
      }

      if (this.facilities.isModalOpen) return;

      if (e.altKey && k === 'a' && !e.repeat) {
        e.preventDefault();
        const next = !this.aiEngine.isMuted();
        this.aiEngine.setMuted(next);
        this.aiOverlay.setMuted(next);
        this.showToast(next ? '已静音 AI 主动点评' : '已恢复 AI 实时观察', 2000);
        return;
      }

      if (k === 't' && !e.repeat && this.app.mode === 'play') {
        e.preventDefault();
        this.aiOverlay.setDrawerOpen(!this.aiOverlay.isOpen);
        return;
      }

      if (k === 'g' && !e.repeat && this.sceneMode === 'port' && this.app.mode === 'play' && this.nearbyTalkNpc) {
        e.preventDefault();
        const target = this.nearbyTalkNpc;
        this.aiOverlay.openForNpc(target);
        const speaker: AiSpeakerTarget = {
          kind: 'npc',
          npcId: target.id,
          archetype: target.archetype,
          ...(target.label ? { label: target.label } : {}),
        };
        if (!this.aiEngine.getState().memoryBySpeaker[`npc:${target.id}`]?.length) {
          void this.handleAiObserve('approach_npc', { force: true, speaker });
        }
        return;
      }

      if (this.sceneMode === 'port') {
        if (this.app.mode === 'play' && this.nearBerth && (k === 'enter' || k === 'space')) {
          e.preventDefault();
          void this.departFromPort();
          return;
        }
        if (this.app.mode === 'play' && this.facilities.nearbyFacility && k === 'enter') {
          e.preventDefault();
          this.facilities.openFacility(this.facilities.nearbyFacility.kind, this.facilities.nearbyFacility.name);
          this.app.input.enabled = false;
        }
        return;
      }

      const sv = this.seaView;
      if (!sv) return;
      if (k === 'm') {
        e.preventDefault();
        sv.setChartOpen();
      } else if (k === 'l') {
        sv.setFixedDay(!sv.isFixedDay);
        this.showToast(sv.isFixedDay ? '已锁定正午白昼' : '已恢复自然昼夜');
        this.saveCurrent();
      } else if (k === 'space') {
        e.preventDefault();
        sv.togglePause();
      } else if (k === '1') {
        sv.setSpeedScale(1);
      } else if (k === '2') {
        sv.setSpeedScale(2);
      } else if (k === '3') {
        sv.setSpeedScale(4);
      } else if (k === '0') {
        sv.setSpeedScale(0);
      } else if ((k === 'w' || k === 'arrowup') && !e.repeat) {
        this.showToast(sv.cycleSail(1), 1200);
      } else if ((k === 's' || k === 'arrowdown') && !e.repeat) {
        this.showToast(sv.cycleSail(-1), 1200);
      } else if (k === 'q' && !e.repeat) {
        sv.cam.rotate(-1);
      } else if (k === 'e' && !e.repeat) {
        sv.cam.rotate(1);
      } else if (k === 'enter' && this.entryPort) {
        e.preventDefault();
        void this.enterCurrentPort();
      }
    });
  }

  private bindAppHooks(): void {
    this.app.onResize = (w, h) => {
      this.seaView?.setSize(w, h);
    };

    this.app.beforeRender.add((dt) => {
      this.syncAiVisibility();
      if (this.sceneMode !== 'port' || this.app.mode !== 'play') {
        if (this.nearBerth) {
          this.nearBerth = false;
          this.syncVisibility();
        }
        this.facilities.setMode(this.sceneMode, this.app.mode !== 'play');
        this.aiOverlay.setNearbyNpc(null);
        this.aiOverlay.updateSceneBubbles([]);
        return;
      }
      if (!this.facilities.isModalOpen && !this.combatOverlay.isOpen && !this.puzzleOverlay.isOpen && !this.activeEncounter && !this.app.input.enabled) {
        this.app.input.enabled = true;
      }
      const berth = this.app.view.layout.spots.find((s) => s.kind === 'berth');
      let near = false;
      if (berth && !this.facilities.isModalOpen) {
        const bx = (berth.x ?? 0) + 0.5;
        const bz = (berth.z ?? 0) + 0.5;
        near = Math.hypot(this.app.player.pos.x - bx, this.app.player.pos.z - bz) <= 2.2;
      }
      if (near !== this.nearBerth) {
        this.nearBerth = near;
        const lbl = this.dockPrompt.querySelector('.sea-prompt-text');
        if (lbl && berth) lbl.textContent = `${berth.label ?? '码头泊位'} · 出航准备`;
        this.syncVisibility();
      }
      this.facilities.updatePlayerPosition(this.app.player.pos.x, this.app.player.pos.z, this.nearBerth, this.app.mode !== 'play');
      this.updatePortAiTick(dt);
    });

    this.app.input.wheelHandler = (dy) => {
      if (this.facilities.isModalOpen || this.combatOverlay.isOpen || this.puzzleOverlay.isOpen || this.activeEncounter) return;
      if (this.sceneMode === 'sea') {
        if (this.seaView && !this.seaView.isChartOpen) {
          this.seaView.cam.setDistance(this.seaView.cam.distance * (dy > 0 ? 1.12 : 1 / 1.12));
        }
      } else {
        this.portWheelHandler?.(dy);
      }
    };
  }

  prewarm(): Promise<PrewarmResult> {
    if (!this.prewarmPromise) {
      this.prewarmPromise = (async () => {
        const [world, fineIndex] = await Promise.all([
          loadBrowserWorld(this.worldUrl),
          loadBrowserFineIndex(this.worldUrl),
        ]);
        loadBrowserFineTile(this.worldUrl, fineIndex, '17-5').catch(() => {});
        return { world, fineIndex };
      })();
    }
    return this.prewarmPromise;
  }

  private bindVoyageListeners(v: Voyage): void {
    if (this.boundVoyage === v) return;
    this.boundVoyage = v;
    v.setShipKind(this.playState.ship.kind);
    v.setCrewFactor(crewSpeedFactor(this.playState.ship.crew, this.playState.ship.minCrew));

    v.onNewDay((_ev, voyageRef) => {
      const curDay = this.getCurrentDay();
      const out = applySeaDay(this.playState, 1, curDay);
      const hazardKind = this.lastSeaCondition?.kind ?? 'clear';
      const healthRes = applyCrewHealthDayToPlayState(this.playState, hazardKind, curDay);
      if (healthRes.ok) this.playState = healthRes.state;
      voyageRef.setCrewFactor(crewSpeedFactor(this.playState.ship.crew, this.playState.ship.minCrew));
      const prov = getProvisionSummary(this.playState.ship.food, this.playState.ship.water, this.playState.ship.crew);

      if (out.adrift) {
        const vv = voyageRef.view();
        const rescueId = nearestPlayablePort(voyageRef.world, [vv.lon, vv.lat], PLAYABLE_PORTS);
        appendLog(this.playState, curDay, `全船人手耗尽无法航行，漂泊靠向最近港口 ${PORT_ZH[rescueId] ?? rescueId}！`);
        this.showToast(`水手全员失能！漂泊回港：${PORT_ZH[rescueId] ?? rescueId}`, 4000);
        void this.rescueAdriftToPort(rescueId);
      } else if (out.deaths > 0) {
        this.showToast(`缺水断粮！船员减员 ${out.deaths} 名（余 ${out.crew} 人）`, 3200);
      } else if (prov.status === 'low') {
        this.showToast(`注意：水粮仅够维持 ${prov.daysRemaining} 天！`, 2400);
      } else if (this.lastSeaCondition) {
        const risk = evaluatePlayCrewHealth(this.playState, hazardKind);
        if (risk.warningZh) this.showToast(risk.warningZh, 2600);
      }
    });
  }

  private async rescueAdriftToPort(portId: string): Promise<void> {
    if (!this.voyage) return;
    const snap = this.voyage.snapshot();
    snap.where = { inPort: portId };
    snap.zones = { approach: [], entry: [] };
    snap.aground = false;
    this.voyage = Voyage.restore(this.voyage.world, snap);
    this.bindVoyageListeners(this.voyage);
    this.seaView?.bindVoyage(this.voyage);
    await this.finishDockingToPort(portId);
  }

  private async ensureVoyageAndView(known: 'start' | 'all' = 'start', portOverride?: string): Promise<SeaView> {
    const { world, fineIndex } = await this.prewarm();
    if (!this.voyage) {
      const startPort = portOverride ?? (PLAYABLE_PORTS.has(this.app.portId) ? this.app.portId : 'lisbon');
      const hourByPreset: Record<string, number> = { dawn: 6, day: 12, dusk: 18, night: 22 };
      const hour = hourByPreset[this.app.view.lighting.timeName] ?? 12;
      const base = clockFrom(START_DATE);
      const startClock = { year: base.year + Math.floor((base.minute + this.portDaysElapsed * 1440) / (365 * 1440)), minute: (base.minute + this.portDaysElapsed * 1440) % (365 * 1440) };
      const d = calendarDate(startClock);
      this.voyage = Voyage.create(world, {
        seed: 1,
        port: startPort,
        ship: this.playState.ship.kind,
        date: { year: d.year, month: d.month, day: d.day, hour },
        known,
      });
    }
    this.bindVoyageListeners(this.voyage);
    if (!this.seaView) {
      this.seaView = new SeaView(
        this.worldUrl,
        world,
        fineIndex,
        this.voyage,
        PLAYABLE_PORTS,
        this.app.renderer,
        this.app.post,
        innerWidth,
        innerHeight,
        {
          onEvents: (ev) => this.handleVoyageEvents(ev),
          onCourseFeedback: (txt) => this.showToast(txt),
        },
      );
    } else if (this.seaView.voyage !== this.voyage) {
      this.seaView.bindVoyage(this.voyage);
    }
    return this.seaView;
  }

  private syncVisibility(): void {
    const sea = this.sceneMode === 'sea';
    if (this.portHint) this.portHint.style.display = sea ? 'none' : '';
    for (const el of document.querySelectorAll('.pd-toggle')) {
      (el as HTMLElement).style.display = sea ? 'none' : '';
    }
    this.dockPrompt.style.display = !sea && this.nearBerth && !this.facilities.isModalOpen ? 'flex' : 'none';
    this.entryPrompt.style.display = sea && this.entryPort ? 'flex' : 'none';
    this.seaHud.style.display = sea ? 'block' : 'none';
    this.windHud.style.display = sea ? 'block' : 'none';
    this.actionHud.style.display = sea ? 'flex' : 'none';
    this.seaView?.setLabelsVisible(sea);
    this.facilities.setMode(this.sceneMode, this.app.mode !== 'play');
    this.syncAiVisibility();
  }

  async departFromPort(force = false): Promise<void> {
    if (this.transitionBusy || this.sceneMode === 'sea') return;
    if (!force && (this.playState.ship.food <= 0 || this.playState.ship.water <= 0 || this.playState.ship.crew <= 0)) {
      this.showToast('船上水粮或水手不足，请先至港务所 / 酒馆整备后再出航！', 3200);
      return;
    }
    this.transitionBusy = true;
    this.facilities.closeModal();
    this.app.input.enabled = true;
    try {
      const sv = await this.ensureVoyageAndView('start');
      const v = this.voyage!;
      v.setShipKind(this.playState.ship.kind);
      v.setCrewFactor(crewSpeedFactor(this.playState.ship.crew, this.playState.ship.minCrew));
      if ('inPort' in v.where) {
        const departingPort = v.where.inPort;
        const hourByPreset: Record<string, number> = { dawn: 6, day: 12, dusk: 18, night: 22 };
        const cd = calendarDate(v.clock);
        v.setClock({ year: cd.year, month: cd.month, day: cd.day, hour: hourByPreset[this.app.view.lighting.timeName] ?? cd.hour });
        const res = v.leavePort();
        if (!res.ok) {
          this.showToast(res.label);
          return;
        }
        this.departSuppressPortId = departingPort;
        appendLog(this.playState, this.getCurrentDay(), `自 ${PORT_ZH[departingPort] ?? departingPort} 起锚出航。`);
      }
      await sv.ensureTilesLoaded();
      this.enterSeaMode();
      this.saveCurrent();
      void this.handleAiObserve('sail_depart');
    } catch (e) {
      this.errors.push(`departFromPort: ${String(e)}`);
      this.showToast(`出航失败：${e instanceof Error ? e.message : String(e)}`);
    } finally {
      this.transitionBusy = false;
    }
  }

  private enterSeaMode(): void {
    this.sceneMode = 'sea';
    this.nearBerth = false;
    this.app.externalTick = (dt) => this.tickSea(dt);
    this.syncVisibility();
    this.renderSeaNow(0);
  }

  async enterCurrentPort(explicitPortId?: string): Promise<boolean> {
    if (this.transitionBusy || !this.voyage || this.sceneMode !== 'sea') return false;
    const target = explicitPortId ? this.seaView?.world.portsById.get(explicitPortId) ?? this.entryPort : this.entryPort;
    if (!target) {
      this.showToast('附近没有可驶入的港口');
      return false;
    }
    if (!PLAYABLE_PORTS.has(target.id)) {
      this.showToast(`${target.zh} 港口尚未开放`);
      return false;
    }
    this.transitionBusy = true;
    try {
      const res = this.voyage.enterPort(target.id);
      if (!res.ok) {
        this.showToast(res.label);
        return false;
      }
      if ('inPort' in this.voyage.where) {
        this.voyage.drainEvents();
        await this.finishDockingToPort(target.id);
      } else {
        this.showToast(`正在随领港驶入 ${target.zh} 河道...`);
      }
      return true;
    } finally {
      this.transitionBusy = false;
    }
  }

  private async finishDockingToPort(portId: string): Promise<void> {
    if (!PLAYABLE_PORTS.has(portId)) {
      this.showToast(`${portId} 港口尚未开放`);
      return;
    }
    const v = this.voyage?.view();
    await this.app.loadPort(portId);
    const berth = this.app.view.layout.spots.find((s) => s.kind === 'berth');
    if (berth && berth.x !== undefined && berth.z !== undefined) {
      this.app.teleport(berth.x + 0.5, berth.z + 0.5);
      if (berth.facing) this.app.player.facing = berth.facing as Facing;
    }
    const phase = v?.daylight?.phase ?? 'day';
    this.app.view.lighting.setTime(phase, true);
    this.app.cam.snap(this.app.focusPoint());
    this.playState.daysAtSea = 0;
    const portZh = this.seaView?.world.portsById.get(portId)?.zh ?? PORT_ZH[portId] ?? portId;
    recordVisitedPort(this.playState, portId, this.getCurrentDay(), portZh);
    this.sceneMode = 'port';
    this.entryPort = null;
    this.app.externalTick = null;
    this.syncVisibility();
    this.saveCurrent();
    this.showToast(`已靠岸：${portZh}`);
    void this.handleAiObserve('enter_port');
  }

  private handleVoyageEvents(events: VoyageEvent[]): void {
    const world = this.seaView?.world;
    for (const ev of events) {
      if (ev.type === 'portSighted' && world) {
        const zh = world.portsById.get(ev.port)?.zh ?? ev.port;
        this.showToast(`发现港口：${zh}`);
      } else if (ev.type === 'arrived' && ev.port && world) {
        const p = world.portsById.get(ev.port);
        if (p) this.showToast(`抵达 ${p.zh} 海域`);
      } else if (ev.type === 'docked' && this.voyage && 'inPort' in this.voyage.where) {
        void this.finishDockingToPort(ev.port);
      } else if (ev.type === 'aground') {
        this.showToast('触浅搁浅！请调整航向', 1800);
      }
    }
  }

  private checkSeaDiscoveries(v: VoyageView): void {
    if (v.where !== 'sea') return;
    const foundSet = new Set(Object.keys(this.playState.discoveries));
    const fresh = checkDiscoveries([v.lon, v.lat], foundSet);
    if (!fresh.length) return;
    recordDiscoveries(this.playState, fresh, this.getCurrentDay());
    const top = fresh[0];
    this.showToast(`发现奇观「${top.zh}」！冒险名声 +${top.fame}（回公会可回报领赏）`, 3600);
    this.saveCurrent();
  }

  private tickSea(dt: number): void {
    const sv = this.seaView;
    const vObj = this.voyage;
    if (!sv || !vObj) return;
    const modalPaused =
      this.facilities.isModalOpen ||
      this.combatOverlay.isOpen ||
      this.puzzleOverlay.isOpen ||
      this.activeEncounter !== null;
    const axis = sv.isChartOpen || modalPaused ? { x: 0, y: 0 } : this.app.input.axis();
    const view = sv.stepAndRender(modalPaused ? 0 : dt, axis.x, innerWidth, innerHeight);
    if (!modalPaused) {
      this.stepSeaEcosystem(view, vObj);
      this.updateSeaAiTick(dt);
    }
    this.syncAiVisibility();
    this.checkSeaDiscoveries(view);
    this.updateEntryPrompt(view);
    this.updateSeaHud(view);
    if (!modalPaused) {
      this.autoSaveAccum += dt;
      if (this.autoSaveAccum >= 30) {
        this.autoSaveAccum = 0;
        this.saveCurrent();
      }
    }
  }

  renderSeaNow(dt = 0): VoyageView | null {
    if (!this.seaView) return null;
    const v = this.seaView.stepAndRender(dt, 0, innerWidth, innerHeight);
    this.checkSeaDiscoveries(v);
    this.updateEntryPrompt(v);
    this.updateSeaHud(v);
    return v;
  }

  private updateEntryPrompt(v: VoyageView): void {
    if (!this.seaView || v.where !== 'sea' || !v.cell) {
      if (this.entryPort) {
        this.entryPort = null;
        this.syncVisibility();
      }
      return;
    }
    const here = portsAt(this.seaView.world, v.cell).entry;
    if (this.departSuppressPortId && !here.includes(this.departSuppressPortId)) {
      this.departSuppressPortId = null;
    }
    const candidateId = here.find((id) => id !== this.departSuppressPortId);
    const port = candidateId ? this.seaView.world.portsById.get(candidateId) ?? null : null;
    if (port?.id !== this.entryPort?.id) {
      this.entryPort = port;
      if (port) {
        const lbl = this.entryPrompt.querySelector('[data-role="label"]');
        const btn = this.entryPrompt.querySelector('button');
        const open = PLAYABLE_PORTS.has(port.id);
        if (lbl) lbl.textContent = open ? `抵达 ${port.zh} 外港` : `${port.zh}（尚未开放）`;
        if (btn) btn.textContent = open ? `驶入 ${port.zh} [Enter]` : '尚未开放';
      }
      this.syncVisibility();
    }
  }

  private updateSeaHud(v: VoyageView): void {
    if (!this.seaView) return;
    const sv = this.seaView;
    const clockText = sv.formatClock(v);
    const areaText = v.where === 'river' ? `${this.seaView.world.portsById.get(v.port ?? '')?.zh ?? ''}河道` : v.area?.label ?? '公海';
    const kn = (v.last.groundSpeedKn ?? 0).toFixed(1);
    const sailText = v.where === 'river' ? '领港拖带' : SAIL_ZH[v.sail];
    const prov = getProvisionSummary(this.playState.ship.food, this.playState.ship.water, this.playState.ship.crew);
    const provStyle =
      prov.status === 'exhausted'
        ? 'color:#9e2218;font-weight:700'
        : prov.status === 'low'
          ? 'color:#9c5612;font-weight:700'
          : '';
    const daysTxt = prov.daysRemaining === null ? '—' : `${prov.daysRemaining}天`;
    const ap = v.autopilot;
    let apHtml = '';
    if (ap) {
      const destName =
        'port' in ap.dest
          ? this.seaView.world.portsById.get(ap.dest.port)?.zh ?? ap.dest.port
          : `${ap.dest.point[0].toFixed(1)}°, ${ap.dest.point[1].toFixed(1)}°`;
      apHtml = `<div style="margin-top:4px;color:#8c3424">自动航行 → ${destName} <button type="button" data-act="clear-ap" style="margin-left:4px">取消</button></div>`;
    }
    this.seaHud.innerHTML =
      `<div><b>${clockText}</b> · ${areaText}</div>` +
      `<div>航向 <b>${Math.round(v.display.heading)}°</b> · 航速 <b>${kn} 节</b> · ${sailText}</div>` +
      `<div>金币 <b>${this.playState.gold}</b> · 水手 ${this.playState.ship.crew} (<span style="color:${this.playState.crewHealth <= 40 ? '#8C3424' : this.playState.crewHealth <= 70 ? '#9A5A00' : '#245724'};font-weight:700">健康 ${Math.round(this.playState.crewHealth)}%</span> · 士气 ${Math.round(this.playState.morale)}%) · <span style="${provStyle}">粮${this.playState.ship.food}/水${this.playState.ship.water} (${daysTxt})</span> · 舱${usedHold(this.playState.ship)}/${shipCapacity(this.playState.ship)}</div>` +
      `<div>位置 ${v.display.lon.toFixed(2)}°, ${v.display.lat.toFixed(2)}° · 已探 ${v.discoveredCells} 格 · 发现 ${Object.keys(this.playState.discoveries).length}</div>` +
      apHtml;

    const wf = v.wind?.force ?? Math.max(3, Math.round(v.last.windForce || 3));
    const wDeg = Math.round(v.wind?.fromDeg ?? v.last.windFromDeg ?? 315);
    const wName = WIND_FORCE[Math.max(0, Math.min(WIND_FORCE.length - 1, Math.round(wf)))].label;
    const spd = sv.speedScale;
    const cond = this.lastSeaCondition;
    const hazardMap: Record<string, string> = {
      clear: '晴朗',
      squall: '突风飑线',
      'storm-front': '暴风锋面',
      'fog-bank': '沿岸海雾',
      doldrums: '赤道无风带',
    };
    const condLabel = cond ? hazardMap[cond.kind] ?? cond.kind : '晴朗';
    const diffLabel = this.playState.difficulty === 'captain' ? '船长荣耀' : '航海家';
    this.windHud.innerHTML =
      `<div>风自 <b>${wDeg}°</b> · ${wName} <b>${wf} 级</b> · ${condLabel}</div>` +
      `<div style="font-size:11.5px;opacity:.85">模式：<b>${diffLabel}</b> · 舰队 ${this.playState.fleet.length}/${this.playState.rank}</div>` +
      `<div style="margin-top:5px;display:flex;gap:4px;justify-content:flex-end">` +
      `<button type="button" data-spd="0" class="${spd === 0 ? 'active' : ''}">暂停</button>` +
      `<button type="button" data-spd="1" class="${spd === 1 ? 'active' : ''}">×1</button>` +
      `<button type="button" data-spd="2" class="${spd === 2 ? 'active' : ''}">×2</button>` +
      `<button type="button" data-spd="4" class="${spd === 4 ? 'active' : ''}">×4</button>` +
      `</div>`;

    const dayBtn = this.actionHud.querySelector('[data-act="day"]');
    if (dayBtn) {
      dayBtn.className = sv.isFixedDay ? 'active' : '';
      dayBtn.textContent = sv.isFixedDay ? '白昼已锁 [L]' : '昼夜随日 [L]';
    }
    const forageBtn = this.actionHud.querySelector('[data-act="forage"]') as HTMLButtonElement | null;
    if (forageBtn && this.voyage) {
      const fc = canForageCoast(sv.world, [v.lon, v.lat], this.voyage.clock, this.playState.worldSeed);
      forageBtn.className = fc.eligible ? 'active' : '';
      forageBtn.title = fc.reasonZh;
    }
  }

  buildSave(): GameSaveV2 | null {
    if (!this.voyage) return null;
    const vSnap = this.voyage.snapshot();
    const pTime = this.app.view.lighting.timeName;
    const activeCombat = this.combatOverlay.exportCombatSaveData() ?? this.pendingCombatSave ?? undefined;
    return {
      version: GAME_SAVE_VERSION,
      savedAt: new Date().toISOString(),
      voyage: vSnap,
      play: JSON.parse(JSON.stringify(this.playState)) as PlayState,
      port: {
        id: this.app.portId,
        x: this.app.player.pos.x,
        z: this.app.player.pos.z,
        facing: this.app.player.facing,
        time: pTime,
      },
      puzzle: JSON.parse(JSON.stringify(this.puzzleProgress)) as PuzzleProgressSnapshot,
      seaEcosystem: this.aiFleets
        ? serializeSeaEcosystemBundle(this.aiFleets, this.encounterTracker)
        : { encounters: JSON.parse(JSON.stringify(this.encounterTracker)) as EncounterTracker },
      ...(activeCombat ? { activeCombat } : {}),
      ai: this.aiEngine.getState(),
      ui: { fixedDay: this.seaView?.isFixedDay ?? false },
    };
  }

  saveCurrent(): void {
    const snap = this.buildSave();
    if (snap) saveLocal(snap);
  }

  async restoreFromSave(save: GameSaveV2): Promise<void> {
    const { world } = await this.prewarm();
    this.facilities.closeModal();
    this.combatOverlay.close();
    this.puzzleOverlay.close();
    this.dismissActiveEncounter();

    this.playState = JSON.parse(JSON.stringify(save.play)) as PlayState;
    this.puzzleProgress = restorePuzzleFromSave(save.puzzle);
    const aiRestored = restoreAiFromSave(save.ai);
    this.aiEngine.restoreState(aiRestored);
    this.aiOverlay.restoreMemoryFromSnapshot(aiRestored.memoryBySpeaker);
    this.activeHeroBubble = null;
    this.syncAiRoster();
    const v = Voyage.restore(world, save.voyage);
    this.voyage = v;
    const mateSync = syncUnlockedMatesToPlayState(this.playState, this.puzzleProgress, this.getCurrentDay());
    if (mateSync.ok) this.playState = mateSync.state;

    const ecoRestored = restoreSeaEcosystemBundle(world, save.seaEcosystem);
    this.aiFleets = ecoRestored.sim;
    this.encounterTracker = ecoRestored.tracker;
    if (!this.aiFleets && save.seaEcosystem && !('version' in save.seaEcosystem)) {
      const legacyEco = save.seaEcosystem;
      if (legacyEco.aiFleets) {
        try {
          this.aiFleets = restoreAiFleets(world, legacyEco.aiFleets);
        } catch {
          this.aiFleets = null;
        }
      }
      if (legacyEco.encounters) {
        this.encounterTracker = JSON.parse(JSON.stringify(legacyEco.encounters)) as EncounterTracker;
      }
    }
    this.lastEcoTotalMin = null;
    this.pendingCombatSave = save.activeCombat ? JSON.parse(JSON.stringify(save.activeCombat)) as CombatSaveData : null;

    const sv = await this.ensureVoyageAndView('start');
    sv.bindVoyage(v);
    sv.syncShipKind(this.playState.ship.kind);
    sv.setFixedDay(!!save.ui?.fixedDay);
    if ('atSea' in save.voyage.where) {
      await sv.ensureTilesLoaded();
      this.enterSeaMode();
    } else {
      const pid = save.voyage.where.inPort;
      if (PLAYABLE_PORTS.has(pid)) {
        await this.app.loadPort(pid);
        if (save.port) {
          this.app.teleport(save.port.x, save.port.z);
          this.app.player.facing = save.port.facing;
          this.app.view.lighting.setTime(save.port.time, true);
        }
      }
      this.sceneMode = 'port';
      this.app.externalTick = null;
      this.syncVisibility();
    }
    this.facilities.renderBars();
    if (this.pendingCombatSave) {
      this.restoreCombatSession(this.pendingCombatSave);
    }
    this.saveCurrent();
  }

  async resetVoyage(): Promise<void> {
    clearLocalSave();
    this.facilities.closeModal();
    this.combatOverlay.close();
    this.puzzleOverlay.close();
    this.dismissActiveEncounter();
    this.voyage = null;
    this.boundVoyage = null;
    this.portDaysElapsed = 0;
    this.playState = createInitialPlayState();
    this.puzzleProgress = createPuzzleProgress(5);
    this.aiEngine.restoreState(createEmptyAiState());
    this.aiOverlay.restoreMemoryFromSnapshot({});
    this.aiOverlay.close();
    this.activeHeroBubble = null;
    this.nearbyTalkNpc = null;
    this.lastTradeText = undefined;
    this.lastCombatText = undefined;
    this.lastObservedHazard = 'clear';
    this.syncAiRoster();
    this.pendingCombatSave = null;
    this.aiFleets = null;
    this.encounterTracker = createEncounterTracker();
    this.activeEncounter = null;
    this.encounterModal.style.display = 'none';
    this.lastEcoTotalMin = null;
    this.combatOverlay.close();
    this.puzzleOverlay.close();
    this.facilities.closeModal();
    this.app.input.enabled = true;
    await this.app.loadPort('lisbon');
    const berth = this.app.view.layout.spots.find((s) => s.kind === 'berth');
    if (berth && berth.x !== undefined && berth.z !== undefined) {
      this.app.teleport(berth.x + 0.5, berth.z + 0.5);
    }
    this.sceneMode = 'port';
    this.entryPort = null;
    this.app.externalTick = null;
    this.syncVisibility();
    this.facilities.renderBars();
    this.showToast('已重置至里斯本初始航程');
  }

  async bootFromParams(params: URLSearchParams): Promise<void> {
    const seaParam = params.get('sea');
    const portId = seaParam && seaParam.length > 0 && seaParam !== '1' ? seaParam : 'lisbon';
    const known = params.get('known') === 'all' ? 'all' : 'start';
    const sv = await this.ensureVoyageAndView(known, PLAYABLE_PORTS.has(portId) ? portId : 'lisbon');
    const v = this.voyage!;

    const dateStr = params.get('date');
    const hour = params.has('hour') ? Number(params.get('hour')) : 12;
    if (dateStr) {
      const [m, d] = dateStr.split('-').map(Number);
      v.setClock({ year: 1550, month: m || 3, day: d || 15, hour: Number.isFinite(hour) ? hour : 12 });
    } else if (params.has('hour') && Number.isFinite(hour)) {
      const cd = calendarDate(v.clock);
      v.setClock({ year: cd.year, month: cd.month, day: cd.day, hour });
    }

    if (params.get('fixedDay') === '1') sv.setFixedDay(true);
    if ('inPort' in v.where) v.leavePort();

    if (params.has('lon') && params.has('lat')) {
      const lon = Number(params.get('lon'));
      const lat = Number(params.get('lat'));
      const heading = params.has('heading') ? Number(params.get('heading')) : undefined;
      if (Number.isFinite(lon) && Number.isFinite(lat)) {
        this.voyage = await sv.teleportSea(lon, lat, heading);
        this.bindVoyageListeners(this.voyage);
      }
    }
    if (params.has('zoom')) sv.setTestCamera(Number(params.get('zoom')) || 1);
    await sv.ensureTilesLoaded();
    if (params.get('chart') === '1') sv.setChartOpen(true);
    this.enterSeaMode();
  }

  getTestApi() {
    const self = this;
    return {
      get mode(): SceneMode {
        return self.sceneMode;
      },
      view(): VoyageView | null {
        return self.voyage ? self.voyage.view() : null;
      },
      perf(): (SeaViewPerf & { errors: string[] }) | null {
        return self.seaView ? { ...self.seaView.perf, errors: [...self.errors] } : null;
      },
      playState(): PlayState {
        return JSON.parse(JSON.stringify(self.playState)) as PlayState;
      },
      setClock(date: { year?: number; month: number; day: number; hour?: number; minute?: number }): void {
        if (!self.voyage) return;
        const cur = calendarDate(self.voyage.clock);
        self.voyage.setClock({ year: date.year ?? cur.year, month: date.month, day: date.day, hour: date.hour, minute: date.minute });
        self.renderSeaNow(0);
      },
      setFixedDay(on: boolean): void {
        self.seaView?.setFixedDay(on);
        self.renderSeaNow(0);
      },
      setCamera(zoom?: number, yawSteps?: number): void {
        self.seaView?.setTestCamera(zoom, yawSteps);
        self.renderSeaNow(0);
      },
      openChart(on?: boolean): boolean {
        if (!self.seaView) return false;
        const r = self.seaView.setChartOpen(on);
        self.renderSeaNow(0);
        return r;
      },
      openFacility(kind: BuildingKind, label?: string): void {
        self.facilities.openFacility(kind, label);
        self.app.input.enabled = false;
      },
      closeFacility(): void {
        self.facilities.closeModal();
        self.app.input.enabled = true;
      },
      openLogbook(tab: LogbookTab = 'fleet'): void {
        self.facilities.openLogbook(tab);
        self.app.input.enabled = false;
      },
      buyGood(goodId: string, qty: number) {
        const res = buyTradeGood(self.playState, self.app.portId, goodId, qty, self.getCurrentDay());
        self.facilities.renderBars();
        if (res.ok) {
          self.lastTradeText = res.message;
          void self.handleAiObserve('trade_complete');
        }
        self.saveCurrent();
        return res;
      },
      sellGood(goodId: string, qty: number) {
        const res = sellTradeGood(self.playState, self.app.portId, goodId, qty, self.getCurrentDay());
        self.facilities.renderBars();
        if (res.ok) {
          self.lastTradeText = res.message;
          void self.handleAiObserve('trade_complete');
        }
        self.saveCurrent();
        return res;
      },
      buySupplies(foodQty: number, waterQty: number) {
        const res = buySupplies(self.playState, foodQty, waterQty, self.getCurrentDay());
        self.facilities.renderBars();
        self.saveCurrent();
        return res;
      },
      reportDiscoveries() {
        const res = reportDiscoveries(self.playState, self.getCurrentDay());
        self.facilities.renderBars();
        self.saveCurrent();
        return res;
      },
      advanceSeaDays(days: number) {
        const out = applySeaDay(self.playState, days, self.getCurrentDay());
        self.voyage?.setCrewFactor(crewSpeedFactor(self.playState.ship.crew, self.playState.ship.minCrew));
        if (self.sceneMode === 'sea') self.renderSeaNow(0);
        else self.facilities.renderBars();
        return out;
      },
      setCourse(dest: Destination) {
        if (!self.seaView) return { ok: false, label: 'not at sea' };
        const res = self.seaView.setCourse(dest);
        self.renderSeaNow(0);
        return res;
      },
      clearCourse(): void {
        self.seaView?.clearCourse();
        self.renderSeaNow(0);
      },
      setSail(sail: SailSetting): void {
        self.voyage?.step(0, { sail, timeScale: 0 });
        self.renderSeaNow(0);
      },
      setSpeed(scale: number): void {
        self.seaView?.setSpeedScale(scale);
        self.renderSeaNow(0);
      },
      step(seconds: number): void {
        if (!self.voyage) return;
        // Manually propagate events/discoveries when stepped programmatically outside rAF
        self.voyage.step(seconds, { timeScale: self.seaView?.speedScale || 1 });
        self.renderSeaNow(0);
      },
      async depart(force = true): Promise<void> {
        await self.departFromPort(force);
      },
      async enterPort(id?: string): Promise<boolean> {
        return self.enterCurrentPort(id);
      },
      async teleportSea(lon: number, lat: number, heading?: number, revealNm?: number): Promise<void> {
        const sv = await self.ensureVoyageAndView('start');
        if ('inPort' in self.voyage!.where) self.voyage!.leavePort();
        self.voyage = await sv.teleportSea(lon, lat, heading, revealNm);
        self.bindVoyageListeners(self.voyage);
        self.enterSeaMode();
        await sv.ensureTilesLoaded(lon, lat);
        self.renderSeaNow(0);
      },
      async waitTiles(): Promise<void> {
        await self.seaView?.ensureTilesLoaded();
        self.renderSeaNow(0);
      },
      renderNow(): VoyageView | null {
        return self.renderSeaNow(0);
      },
      setDifficulty(d: 'voyager' | 'captain'): void {
        self.playState.difficulty = d;
        self.facilities.renderBars();
        self.saveCurrent();
      },
      investPort(track: InvestmentTrack, gold: number) {
        const res = investInPort(self.playState, self.app.portId, track, gold, self.getCurrentDay());
        if (res.ok) self.playState = res.state;
        self.facilities.refresh();
        return res;
      },
      recruitOfficer(officerId: string) {
        const res = recruitOfficer(self.playState, officerId, self.app.portId, self.getCurrentDay());
        if (res.ok) self.playState = res.state;
        self.facilities.refresh();
        return res;
      },
      openJournal(): void {
        self.facilities.closeModal();
        self.app.input.enabled = false;
        self.puzzleOverlay.openJournal();
      },
      openDebate(caseId?: string, prefillAllClues = false): void {
        self.facilities.closeModal();
        self.app.input.enabled = false;
        if (prefillAllClues) {
          const target = (caseId ? getDebateCase(caseId) : undefined) ?? CASE_LISBON_CEUTA_SALT;
          const merged = new Set(self.puzzleProgress.journal.clueIds);
          for (const cid of target.requiredClueIds) merged.add(cid);
          self.puzzleProgress = {
            ...self.puzzleProgress,
            journal: { ...self.puzzleProgress.journal, clueIds: [...merged] },
          };
        }
        self.puzzleOverlay.openDebate(caseId);
      },
      openLayton(puzzleId?: string): void {
        self.facilities.closeModal();
        self.app.input.enabled = false;
        self.puzzleOverlay.openLaytonPuzzle(puzzleId);
      },
      openExpedition(levelId?: string): void {
        self.facilities.closeModal();
        self.app.input.enabled = false;
        self.puzzleOverlay.openExpedition(levelId);
      },
      openNavalDemo(): void {
        self.facilities.closeModal();
        self.app.input.enabled = false;
        self.launchCombatSession('naval', true);
      },
      openDuelDemo(): void {
        self.facilities.closeModal();
        self.app.input.enabled = false;
        self.launchCombatSession('duel', true);
      },
      closeAllOverlays(): void {
        self.facilities.closeModal();
        self.combatOverlay.close();
        self.puzzleOverlay.close();
        self.dismissActiveEncounter();
        self.app.input.enabled = true;
      },
      getOverlayState() {
        return {
          facility: self.facilities.isModalOpen,
          combat: self.combatOverlay.currentKind,
          puzzle: self.puzzleOverlay.activeKind,
          encounter: self.activeEncounter?.kind ?? null,
        };
      },
      getPuzzleState(): PuzzleSaveData {
        return JSON.parse(JSON.stringify({
          journal: self.puzzleProgress.journal,
          solvedPuzzleIds: self.puzzleProgress.solvedPuzzleIds,
          solvedDebateIds: self.puzzleProgress.solvedDebateCaseIds,
          solvedExpeditionIds: self.puzzleProgress.clearedExpeditionIds,
        })) as PuzzleSaveData;
      },
      getPuzzleProgress(): PuzzleProgressSnapshot {
        return JSON.parse(JSON.stringify(self.puzzleProgress)) as PuzzleProgressSnapshot;
      },
      listPortTriggers(portId?: string, period?: TimeName) {
        const pid = (portId ?? self.app.portId) as PuzzlePortId;
        const p = period ?? self.app.view.lighting.timeName;
        return listPortPuzzleTriggers(pid, p, self.puzzleProgress);
      },
      async triggerPirateEncounter(fleetId?: string): Promise<void> {
        await self.ensureVoyageAndView('start');
        const sim = self.ensureAiFleets(self.voyage!.world, self.voyage!.clock);
        const target = (fleetId ? inspectAiFleet(sim, fleetId) : null)
          ?? sim.fleets.find((f) => f.role === 'corsair-raider')
          ?? sim.fleets[0];
        if (!target) return;
        self.facilities.closeModal();
        self.launchNavalAmbush(target.id);
      },
      saveCombatSnapshot(): CombatSaveData | null {
        const snap = self.combatOverlay.exportCombatSaveData();
        self.pendingCombatSave = snap;
        if (snap) self.saveCurrent();
        return snap ? JSON.parse(JSON.stringify(snap)) as CombatSaveData : null;
      },
      async restoreFromLocalSave(): Promise<boolean> {
        const saved = loadLocalSave();
        if (!saved) return false;
        await self.restoreFromSave(saved);
        return true;
      },
      verifyCombatReplay() {
        return self.combatOverlay.verifyReplay();
      },
      stepCombat(maxSteps?: number) {
        return self.combatOverlay.stepNavalForTest(maxSteps);
      },
      async seedSeaMarketDemo(portId?: string): Promise<void> {
        await self.ensureVoyageAndView('start');
        const sim = self.ensureAiFleets(self.voyage!.world, self.voyage!.clock);
        const pid = (PLAYABLE_PORTS.has(portId ?? self.app.portId) ? (portId ?? self.app.portId) : 'lisbon') as AiFleetState['routePortIds'][number];
        const goodId: AiFleetState['cargo'][number]['goodId'] =
          pid === 'ceuta' || pid === 'tunis' ? 'coral' : pid === 'funchal' || pid === 'las-palmas' ? 'cane-sugar' : 'wine';
        const day = self.getCurrentDay();
        const dis = applyFleetDisruptionToPlayState(self.playState, {
          kind: 'price-surge',
          portId: pid,
          goodId,
          multiplier: 1.42,
          durationDays: 10,
          faction: 'barbary-corsairs',
          reputationDelta: 4,
          summaryZh: `直布罗陀护航封锁触发，${PORT_ZH[pid] ?? pid}近海航路短期吃紧。`,
        }, day);
        if (dis.ok) self.playState = dis.state;
        const merchant = sim.fleets.find((f) => f.role === 'merchant-convoy') ?? sim.fleets[0];
        if (merchant) {
          const rumor = recordMerchantHail(self.playState, {
            fleetId: merchant.id,
            cargo: merchant.cargo,
            rumor: {
              portId: pid,
              goodId,
              trend: 'surge',
              expectedMultiplier: 1.24,
              validDays: 5,
              rumorZh: `「${merchant.nameZh}」船长通报：${PORT_ZH[pid] ?? pid}近日需求旺盛，货价看涨。`,
            },
          }, day);
          if (rumor.ok) self.playState = rumor.state;
        }
        self.facilities.refresh();
        self.facilities.renderBars();
        self.saveCurrent();
      },
      aiStatus() {
        return self.aiEngine.getStatus();
      },
      aiState() {
        return self.aiEngine.getState();
      },
      async aiObserve(eventKind: AiEventKind = 'idle_glance', force = true) {
        return self.handleAiObserve(eventKind, { force, useVision: false });
      },
      async aiChat(message: string, speaker?: AiSpeakerTarget, useVision = false) {
        const target = speaker ?? self.aiOverlay.getSpeaker();
        return self.handleAiChat(target, message, useVision);
      },
      openAiDrawer(targetNpc = false): void {
        if (targetNpc && self.nearbyTalkNpc) self.aiOverlay.openForNpc(self.nearbyTalkNpc);
        else self.aiOverlay.openForCompanion();
      },
      closeAiDrawer(): void {
        self.aiOverlay.close();
      },
      npcDirectives() {
        return self.app.view.getActiveNpcDirectives();
      },
    };
  }

  private scoreMetrics() {
    let bestSailing = getEffectiveSkills(this.playState.playerProfile).sailing;
    let bestLore = getEffectiveSkills(this.playState.playerProfile).lore;
    let power = this.playState.ship.crew * 2;
    for (const sh of this.playState.fleet) {
      power += sh.refit.gunSlots * 18 + Math.round(sh.hull * 0.4);
    }
    for (const off of Object.values(this.playState.officers)) {
      const sk = getEffectiveSkills(off);
      bestSailing = Math.max(bestSailing, sk.sailing);
      bestLore = Math.max(bestLore, sk.lore);
    }
    return { power, seamanship: bestSailing, scouting: Math.min(100, bestLore + 10) };
  }

  private ensureAiFleets(world: World, clock: Clock): AiFleetSimulation {
    if (!this.aiFleets) {
      this.aiFleets = createAiFleetSimulation(world, { seed: this.playState.worldSeed, startClock: clock });
    }
    return this.aiFleets;
  }

  private stepSeaEcosystem(v: VoyageView, voyageRef: Voyage): void {
    const world = voyageRef.world;
    const fleets = this.ensureAiFleets(world, voyageRef.clock);
    const absMin = voyageRef.clock.year * 365 * 1440 + voyageRef.clock.minute;
    if (this.lastEcoTotalMin === null) {
      this.lastEcoTotalMin = absMin;
    } else if (absMin > this.lastEcoTotalMin) {
      const elapsedMin = Math.min(240, absMin - this.lastEcoTotalMin);
      this.aiFleets = stepAiFleets(fleets, world, voyageRef.clock, elapsedMin);
      this.lastEcoTotalMin = absMin;
    }

    if (v.where !== 'sea') {
      this.lastSeaCondition = null;
      return;
    }
    this.lastSeaCondition = sampleSeaCondition(world, [v.lon, v.lat], voyageRef.clock, this.playState.worldSeed);
    const { power, seamanship, scouting } = this.scoreMetrics();
    const res = evaluateSeaEncounters({
      world,
      clock: voyageRef.clock,
      seed: this.playState.worldSeed,
      position: [v.lon, v.lat],
      headingDeg: v.heading,
      speedKn: v.last.groundSpeedKn ?? 0,
      fleetPowerScore: power,
      seamanshipScore: seamanship,
      scoutingScore: scouting,
      preset: this.playState.difficulty,
      fleets: this.aiFleets ?? fleets,
      tracker: this.encounterTracker,
    });
    this.encounterTracker = res.tracker;
    if (res.offers.length > 0 && !this.seaView?.isChartOpen) {
      this.showEncounterOffer(res.offers[0]!);
    }
  }

  private showEncounterOffer(offer: SeaEncounterOffer): void {
    this.activeEncounter = offer;
    this.app.input.enabled = false;
    let title = '海上遭遇';
    let body = '';
    let btns = '';

    if (offer.kind === 'hail-merchant') {
      const fleetInfo = this.aiFleets && this.voyage ? hailMerchantFleet(this.aiFleets, offer.fleetId, this.voyage.clock) : null;
      const rumor = fleetInfo?.rumor.rumorZh ?? `对方报出前方航路与 ${PORT_ZH[offer.targetPortId] ?? offer.targetPortId} 的最新物价风向。`;
      title = '邂逅友方商船队';
      body = `<p>${escHtml(rumor)}</p><p style="font-size:12px;opacity:.85">对方主动共享了一手洋面行商传闻，记录进手账可获得 1 枚提示币。</p>`;
      btns = `<button type="button" class="primary" data-act="enc-hail">交换情报并道别 (+1提示币)</button>`;
    } else if (offer.kind === 'pirate-ambush') {
      title = `⚠ 海贼伏击（${offer.enemyShipCount} 艘 · 战力 ${offer.enemyPowerScore}）`;
      body = `<p>海面上驶出一支北非私掠海贼分队（距我舰 ${offer.distanceNm.toFixed(1)} 海里），正亮出黑旗逼近！</p>
        <p style="font-size:12px;opacity:.85">当前模式：<b>${this.playState.difficulty === 'captain' ? '船长荣耀（高危·1.55×赏金）' : '航海家'}</b> · 推荐策略：${offer.recommendedAction}</p>`;
      btns = `<button type="button" class="primary" data-act="enc-engage">迎战接敌！（进入半即时海战）</button>
        ${offer.canOutrun ? `<button type="button" data-act="enc-outrun">抢风全速甩开</button>` : ''}
        <button type="button" data-act="enc-disengage">丢弃压舱缓兵脱身</button>`;
    } else if (offer.kind === 'storm-front') {
      title = '⛈ 突遇海上锋面风暴';
      body = `<p>${escHtml(offer.condition.warningZh)}（浪高 ${offer.condition.waveHeightM.toFixed(1)} 米 · 推荐：${offer.recommendedAction}）</p>
        <p style="font-size:12px;opacity:.85">请立刻下达防风操舵命令：</p>`;
      btns = `<button type="button" class="primary" data-act="enc-storm" data-tactic="brace-furl">收帆加固（保船最稳）</button>
        <button type="button" data-act="enc-storm" data-tactic="tack-into-wind">顶风抢帆保向（均衡）</button>
        <button type="button" data-act="enc-storm" data-tactic="run-before-wind">顺风高速冲出（最快但耗损高）</button>`;
    } else if (offer.kind === 'floating-clue') {
      title = '🧭 打捞海上漂流线索';
      body = `<p>${escHtml(offer.hintZh)}</p><p style="font-size:12px;opacity:.85">已测绘记录至航海手账，提示币 +${offer.chartPoints}，冒险声望 +5。</p>`;
      btns = `<button type="button" class="primary" data-act="enc-clue">收入航海手账</button>`;
    } else if (offer.kind === 'coastal-forage') {
      title = '🏝 近岸岛屿停泊补给';
      body = `<p>${escHtml(offer.reasonZh)}（距海岸 ${offer.nearestLandNm.toFixed(1)} 海里）</p>`;
      btns = `<button type="button" class="primary" data-act="enc-forage">派遣小艇登陆汲水采木</button>
        <button type="button" data-act="enc-close">保持航向继续前行</button>`;
    }

    this.encounterModal.innerHTML = `<div class="sea-encounter-card">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1.5px solid #bfa980;padding-bottom:8px;margin-bottom:10px">
        <h3 style="margin:0;font:700 17px 'Songti SC',serif;color:#4c2314">${title}</h3>
      </div>
      <div>${body}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:12px">${btns}</div>
    </div>`;
    this.encounterModal.style.display = 'flex';
  }

  private dismissActiveEncounter(): void {
    if (this.activeEncounter && this.voyage) {
      this.encounterTracker = markEncounterResolved(this.encounterTracker, this.activeEncounter, this.voyage.clock);
    }
    this.activeEncounter = null;
    this.encounterModal.style.display = 'none';
    this.encounterModal.innerHTML = '';
    this.app.input.enabled = true;
  }

  private handleEncounterAction(act: string, data: DOMStringMap): void {
    const offer = this.activeEncounter;
    const vObj = this.voyage;
    if (!offer || !vObj) {
      this.dismissActiveEncounter();
      return;
    }

    if (act === 'enc-hail' && offer.kind === 'hail-merchant') {
      const hailInfo = this.aiFleets ? hailMerchantFleet(this.aiFleets, offer.fleetId, vObj.clock) : null;
      if (hailInfo) {
        const hailRed = recordMerchantHail(this.playState, hailInfo, this.getCurrentDay());
        if (hailRed.ok) this.playState = hailRed.state;
      }
      this.puzzleProgress = { ...this.puzzleProgress, journal: addHintCoin(this.puzzleProgress.journal, 1) };
      this.showToast(hailInfo ? '记录友船商情传闻 · 提示币 +1' : '与友船互通声讯，手账提示币 +1');
      this.dismissActiveEncounter();
      this.saveCurrent();
    } else if (act === 'enc-clue' && offer.kind === 'floating-clue') {
      this.puzzleProgress = { ...this.puzzleProgress, journal: addHintCoin(this.puzzleProgress.journal, 1) };
      this.playState.fame.adventure += 5;
      appendLog(this.playState, this.getCurrentDay(), `海上打捞：${offer.hintZh}（提示币 +1 · 声望 +5）`);
      this.showToast('手账添记新线索，冒险声望 +5');
      this.dismissActiveEncounter();
      this.saveCurrent();
    } else if (act === 'enc-outrun' || act === 'enc-disengage' || act === 'enc-close') {
      this.showToast(act === 'enc-outrun' ? '顺风全速甩开海贼追踪！' : '船队顺利脱离接触。');
      this.dismissActiveEncounter();
    } else if (act === 'enc-engage' && offer.kind === 'pirate-ambush') {
      this.dismissActiveEncounter();
      this.launchNavalAmbush(offer.fleetId, offer);
    } else if (act === 'enc-storm' && offer.kind === 'storm-front' && data.tactic) {
      const { seamanship } = this.scoreMetrics();
      const out = resolveStormAction({
        condition: offer.condition,
        action: data.tactic as StormAction,
        qteGrade: 'good',
        seamanshipScore: seamanship,
        exposureMultiplier: offer.exposureMultiplier,
      });
      const stormRed = applyStormOutcomeToPlayState(this.playState, out, this.getCurrentDay());
      if (stormRed.ok) this.playState = stormRed.state;
      this.showToast(stormRed.ok ? `${stormRed.message}（船体-${Math.round(out.hullDamage)}）` : out.logZh, 3200);
      this.dismissActiveEncounter();
      this.saveCurrent();
      this.renderSeaNow(0);
    } else if (act === 'enc-forage') {
      this.dismissActiveEncounter();
      this.handleCoastalForageButton();
    }
  }

  private handleCoastalForageButton(): void {
    const v = this.voyage?.view();
    if (!v || !this.voyage || v.where !== 'sea') {
      this.showToast('须在近海航行状态下才能放艇近岸补给。');
      return;
    }
    const { scouting } = this.scoreMetrics();
    const out = executeCoastalForage({
      world: this.voyage.world,
      at: [v.lon, v.lat],
      clock: this.voyage.clock,
      seed: this.playState.worldSeed,
      scoutingScore: scouting,
      crewCount: this.playState.ship.crew,
    });
    if (!out.ok) {
      this.showToast(out.logZh, 2600);
      return;
    }
    const forageRed = applyCoastalForageToPlayState(this.playState, out, this.getCurrentDay());
    if (forageRed.ok) this.playState = forageRed.state;
    this.facilities.renderBars();
    this.showToast(forageRed.ok ? forageRed.message : out.logZh, 3200);
    this.saveCurrent();
    this.renderSeaNow(0);
  }

  private handleInvestigateSpot(caseId: string, spotId: string): void {
    const c = getDebateCase(caseId);
    if (!c) return;
    const period = this.app.view.lighting.timeName;
    const res = investigateSpot(this.puzzleProgress.journal, c, spotId, period);
    this.puzzleProgress = { ...this.puzzleProgress, journal: res.journal };
    if (res.ok && res.newClueId) {
      this.showToast('取得关键证物！已收入航海手账', 2800);
      this.saveCurrent();
    } else if (!res.ok) {
      this.showToast(res.reason === 'wrong-period' ? '当前时段未见关键目击者，先去旅馆歇宿换时段试试。' : '未发现可查证线索');
    }
  }

  private launchNavalAmbush(fleetId: string, offer?: Extract<SeaEncounterOffer, { kind: 'pirate-ambush' }>): void {
    if (!this.voyage) return;
    const sim = this.ensureAiFleets(this.voyage.world, this.voyage.clock);
    const fleet = inspectAiFleet(sim, fleetId)
      ?? sim.fleets.find((f) => f.role === 'corsair-raider')
      ?? sim.fleets[0];
    if (!fleet) return;
    const v = this.voyage.view();
    const encounter = createBattleFromSeaEncounter({
      playState: this.playState,
      aiFleet: fleet,
      offer,
      windFromDeg: v.wind?.fromDeg ?? 315,
      windForce: v.wind?.force ?? 4,
      seed: this.playState.worldSeed + this.getCurrentDay() + 13,
    });
    this.openNavalBattleSession({
      battle: encounter.battle,
      enemyName: fleet.nameZh,
      aiFleetId: encounter.aiFleetId,
      scalingTier: encounter.scalingTier,
      enemyDuelist: encounter.enemyCaptain,
      isDemo: false,
    });
  }

  private openNavalBattleSession(opts: {
    battle: NavalBattleState;
    enemyName: string;
    aiFleetId?: string;
    scalingTier?: ScalingTier;
    enemyDuelist?: Duelist;
    enemyPortraitKey?: string;
    isDemo: boolean;
  }): void {
    this.app.input.enabled = false;
    this.combatOverlay.openNavalBattle({
      playState: this.playState,
      battle: opts.battle,
      enemyName: opts.enemyName,
      aiFleetId: opts.aiFleetId,
      scalingTier: opts.scalingTier,
      enemyDuelist: opts.enemyDuelist,
      enemyPortraitKey: opts.enemyPortraitKey,
      isDemo: opts.isDemo,
      onSnapshotSaved: (snap) => {
        this.pendingCombatSave = snap;
        if (!opts.isDemo) this.saveCurrent();
      },
      onComplete: (outcome: NavalBattleOutcome, _final, assignments) => {
        this.pendingCombatSave = null;
        this.app.input.enabled = true;
        if (opts.isDemo) {
          this.showToast(`演武海战结束：${outcome.result === 'victory' ? '胜利' : '失利'}（双难度 QTE 可随时在总督府/顶栏切换）`, 3200);
          return;
        }
        const mapped = assignments.map((a) => ({
          ...a,
          blueprintId: (a.blueprintId && Object.hasOwn(SHIP_BLUEPRINTS, a.blueprintId) ? a.blueprintId : 'caravel') as ShipBlueprintId,
        }));
        const red = applyNavalOutcomeToPlayState(this.playState, outcome, {
          currentDay: this.getCurrentDay(),
          prizeAssignments: mapped,
        });
        if (red.ok) this.playState = red.state;
        if (opts.aiFleetId && this.aiFleets && this.voyage) {
          const settled = settleEncounterBattleOnAiFleets(this.aiFleets, opts.aiFleetId, outcome, this.voyage.clock);
          this.aiFleets = settled.sim;
          if (settled.effect) {
            const effRed = applyFleetDisruptionToPlayState(this.playState, settled.effect, this.getCurrentDay());
            if (effRed.ok) this.playState = effRed.state;
          }
        }
        this.facilities.renderBars();
        this.saveCurrent();
        this.renderSeaNow(0);
        const combatMsg = red.ok ? red.message : '战斗结束';
        this.lastCombatText = combatMsg;
        void this.handleAiObserve('combat_result');
        this.showToast(combatMsg, 3400);
      },
      onCancel: () => {
        this.pendingCombatSave = null;
        this.app.input.enabled = true;
        if (!opts.isDemo) this.saveCurrent();
      },
    });
  }

  private openCaptainDuelSession(opts: {
    duel: CaptainDuelState;
    enemyPortraitKey?: string;
    isDemo: boolean;
  }): void {
    this.app.input.enabled = false;
    this.combatOverlay.openCaptainDuel({
      playState: this.playState,
      duel: opts.duel,
      enemyPortraitKey: opts.enemyPortraitKey,
      isDemo: opts.isDemo,
      onSnapshotSaved: (snap) => {
        this.pendingCombatSave = snap;
        if (!opts.isDemo) this.saveCurrent();
      },
      onComplete: (outcome) => {
        this.pendingCombatSave = null;
        this.app.input.enabled = true;
        if (!opts.isDemo) {
          const red = applyDuelOutcomeToPlayState(this.playState, outcome, this.getCurrentDay());
          if (red.ok) this.playState = red.state;
          this.facilities.renderBars();
          this.saveCurrent();
          this.lastCombatText = `单挑${outcome.won ? '胜出' : '惜败'}（完美弹反 ${outcome.perfectCounters} 次）`;
          void this.handleAiObserve('combat_result');
        }
        this.showToast(`单挑切磋完成：${outcome.won ? '胜出' : '惜败'}（完美弹反 ${outcome.perfectCounters} 次）`, 3000);
      },
      onCancel: () => {
        this.pendingCombatSave = null;
        this.app.input.enabled = true;
        if (!opts.isDemo) this.saveCurrent();
      },
    });
  }

  private restoreCombatSession(saved: CombatSaveData): void {
    try {
      if (saved.kind === 'naval') {
        let battle = restoreNavalBattle(saved.snapshot);
        if (battle.phase !== 'ended' && battle.timeScale !== 0) {
          battle = stepNavalBattle(battle, 0, [{ type: 'timeScale', value: 0 }]);
        }
        this.openNavalBattleSession({
          battle,
          enemyName: saved.enemyName,
          aiFleetId: saved.aiFleetId,
          scalingTier: saved.scalingTier,
          enemyDuelist: saved.enemyCaptain,
          enemyPortraitKey: saved.enemyPortraitKey,
          isDemo: false,
        });
      } else {
        let duel = restoreCaptainDuel(saved.snapshot);
        if (duel.phase !== 'ended' && duel.timeScale !== 0) {
          duel = stepCaptainDuel(duel, 0, [{ type: 'timeScale', value: 0 }]);
        }
        this.openCaptainDuelSession({
          duel,
          enemyPortraitKey: saved.enemyPortraitKey,
          isDemo: false,
        });
      }
    } catch {
      this.pendingCombatSave = null;
    }
  }

  private launchCombatSession(mode: 'naval' | 'duel', isDemo: boolean): void {
    if (mode === 'naval') {
      const battle = buildNavalBattleFromPlayState(this.playState, {
        seed: 77 + this.getCurrentDay(),
        windFromDeg: 300,
        windForce: 5,
        enemy: [
          { id: 'corsair-flag', name: '海贼旗舰·红隼', kind: 'caravel', role: 'flagship', hull: 95, maxHull: 95, crew: 18, guns: 5, xNm: 0, zNm: -0.26, heading: 180 },
          { id: 'corsair-escort', name: '快帆僚船', kind: 'caravel', role: 'escort', hull: 70, maxHull: 70, crew: 14, guns: 4, xNm: 0.22, zNm: -0.34, heading: 180 },
        ],
      });
      this.openNavalBattleSession({
        battle,
        enemyName: '演武假想私掠舰队',
        scalingTier: 'raider',
        isDemo,
      });
      return;
    }
    const opponent: Duelist = {
      name: '加的斯火炮长·罗德里戈',
      swordsmanship: 56,
      agility: 52,
      weapon: 60,
      armor: 'medium',
      crew: Math.max(14, this.playState.ship.crew),
      hasPistol: this.playState.difficulty === 'captain',
    };
    const duel = buildCaptainDuelFromPlayState(this.playState, opponent, { seed: 91 + this.getCurrentDay() });
    this.openCaptainDuelSession({
      duel,
      enemyPortraitKey: 'mate-rodrigo',
      isDemo,
    });
  }

  private syncAiRoster(): void {
    const recruited = MATE_IDS.filter((id) => Object.hasOwn(this.playState.officers, id));
    const roster: readonly MateId[] = recruited.length > 0 ? recruited : ['mate-inacio'];
    if (!roster.includes(this.activeMateId)) {
      this.activeMateId = roster[0]!;
    }
    this.aiOverlay.setMateRoster(this.activeMateId, roster);
    this.aiOverlay.setWorldContext(this.getCurrentDay(), this.aiEngine.getState().microQuests);
  }

  private syncAiVisibility(): void {
    const blocked =
      this.app.mode !== 'play' ||
      this.facilities.isModalOpen ||
      this.combatOverlay.isOpen ||
      this.puzzleOverlay.isOpen ||
      this.activeEncounter !== null;
    this.aiOverlay.setSeaMode(this.sceneMode === 'sea');
    this.aiOverlay.setVisible(!blocked);
  }

  private buildObservationFrame(eventKind: AiEventKind): ObservationFrame {
    this.aiSeq += 1;
    const ship = this.playState.ship;
    const daily = getDailyProvisionConsumption(ship.crew, this.playState.rationRate);
    const foodDays = daily > 0 ? Math.floor(ship.food / daily) : 99;
    const waterDays = daily > 0 ? Math.floor(ship.water / daily) : 99;
    const hullRatio = ship.maxHull > 0 ? Math.max(0, Math.min(1, ship.hull / ship.maxHull)) : 1;
    const recruited = MATE_IDS.filter((id) => Object.hasOwn(this.playState.officers, id));
    const activeMicroQuestCount = this.aiEngine.getState().microQuests.filter((q) => q.status === 'active').length;

    const px = this.app.player.pos.x;
    const pz = this.app.player.pos.z;
    const portPid = PUZZLE_PORT_IDS.includes(this.app.portId as PuzzlePortId)
      ? (this.app.portId as PuzzlePortId)
      : 'lisbon';
    const nearbyNpcs = this.sceneMode === 'port' ? this.app.view.getNearbyNpcs(px, pz, 9, 6) : [];
    const focusedNpc = nearbyNpcs.find((n) => n.distance <= 3.6 && npcArchetypeInfo(n.archetype)?.kind === 'person');
    const nearbyBuilding = this.sceneMode === 'port' ? this.app.view.getNearbyBuilding(px, pz, 7) : undefined;

    const vv = this.voyage?.view();
    let nearestPortId: PuzzlePortId | undefined;
    let nearestPortNm: number | undefined;
    if (this.sceneMode === 'sea' && vv && this.voyage) {
      const nid = nearestPlayablePort(this.voyage.world, [vv.lon, vv.lat], PLAYABLE_PORTS);
      if (PUZZLE_PORT_IDS.includes(nid as PuzzlePortId)) {
        nearestPortId = nid as PuzzlePortId;
        const p = this.voyage.world.portsById.get(nid);
        if (p) nearestPortNm = Math.round(distanceNm([vv.lon, vv.lat], p.location) * 10) / 10;
      }
    }

    return {
      seq: this.aiSeq,
      timestampSec: Math.round(this.aiSimSec * 100) / 100,
      gameDay: this.getCurrentDay(),
      scene: this.sceneMode,
      portId: this.sceneMode === 'port' ? portPid : null,
      period: this.sceneMode === 'sea' ? (vv?.daylight?.phase ?? 'day') : this.app.view.lighting.timeName,
      eventKind,
      hero: {
        x: Math.round(px * 100) / 100,
        z: Math.round(pz * 100) / 100,
        facing: this.app.player.facing,
        moving: this.app.player.moving,
        idleSec: Math.round(this.heroIdleSec * 10) / 10,
        ...(nearbyBuilding ? { nearbyBuilding } : {}),
        ...(focusedNpc ? { focusedNpc } : {}),
        nearbyNpcs,
      },
      ...(this.sceneMode === 'sea' && vv
        ? {
            sea: {
              hazard: this.lastSeaCondition?.kind ?? 'clear',
              windKnots: Math.round((vv.wind?.force ?? vv.last.windForce ?? 3) * 4),
              speedKnots: Math.round((vv.last.groundSpeedKn ?? 0) * 10) / 10,
              headingDeg: Math.round(vv.display.heading),
              ...(nearestPortId ? { nearestPortId } : {}),
              ...(nearestPortNm !== undefined ? { nearestPortNm } : {}),
            },
          }
        : {}),
      summary: {
        gold: Math.round(this.playState.gold),
        fameAdventure: Math.round(this.playState.fame.adventure),
        fameTrade: Math.round(this.playState.fame.trade),
        hullRatio: Math.round(hullRatio * 100) / 100,
        foodDays,
        waterDays,
        crewCount: ship.crew,
        activeMateId: this.activeMateId,
        recruitedMateIds: recruited,
        activeMicroQuestCount,
        ...(this.lastTradeText ? { lastTradeText: this.lastTradeText } : {}),
        ...(this.lastCombatText ? { lastCombatText: this.lastCombatText } : {}),
      },
    };
  }

  private captureAiScreenshot(): string | null {
    if (this.sceneMode === 'sea') {
      return this.app.captureFrameDataUrl(512, 0.72, () => {
        this.renderSeaNow(0);
      });
    }
    return this.app.captureFrameDataUrl(512, 0.72);
  }

  private applyAiTurnResult(res: AiEngineTurnResult): void {
    this.playState = res.play;
    this.puzzleProgress = { ...this.puzzleProgress, journal: res.journal };
    if (this.sceneMode === 'port') {
      for (const directive of res.directives) {
        this.app.view.applyNpcDirective(directive);
      }
    }
    const bubbleText = res.response.bubbleText ?? res.bubbles[0]?.text;
    if (res.response.speaker.kind !== 'npc' && bubbleText) {
      const who =
        res.response.speaker.kind === 'mate'
          ? (CORE_OFFICERS[res.response.speaker.mateId]?.zh ?? '随行副官')
          : '航海志';
      this.activeHeroBubble = { speakerName: who, text: bubbleText, expiresAt: this.aiSimSec + 6 };
    }
    for (const q of res.completedQuests) {
      this.showToast(`微委托完成「${q.titleZh}」！+${q.rewardGold}金 · +${q.rewardFame}名声`, 3400);
    }
    this.aiOverlay.applyAiResponse(res.response, res.appliedEffects, res.aiState.microQuests, this.getCurrentDay());
    this.facilities.renderBars();
    if (res.appliedEffects.length > 0 || res.completedQuests.length > 0) {
      this.saveCurrent();
    }
  }

  private async handleAiObserve(
    eventKind: AiEventKind,
    opts?: { force?: boolean; speaker?: AiSpeakerTarget; useVision?: boolean },
  ): Promise<AiEngineTurnResult | null> {
    if (this.aiInFlight) return null;
    this.aiInFlight = true;
    if (opts?.force) this.aiOverlay.setBusy(true);
    try {
      const frame = this.buildObservationFrame(eventKind);
      const res = await this.aiEngine.observe({
        frame,
        play: this.playState,
        journal: this.puzzleProgress.journal,
        speaker: opts?.speaker,
        force: opts?.force,
        captureScreenshot: opts?.useVision === false ? undefined : () => this.captureAiScreenshot(),
      });
      if (res) this.applyAiTurnResult(res);
      return res;
    } finally {
      this.aiInFlight = false;
      if (opts?.force) this.aiOverlay.setBusy(false);
    }
  }

  private async handleAiChat(
    speaker: AiSpeakerTarget,
    text: string,
    useVision: boolean,
  ): Promise<AiEngineTurnResult | null> {
    if (this.aiInFlight) return null;
    this.aiInFlight = true;
    this.aiOverlay.recordPlayerUtterance(speaker, text);
    this.aiOverlay.setBusy(true);
    try {
      const frame = this.buildObservationFrame('player_chat');
      const res = await this.aiEngine.chat({
        frame,
        play: this.playState,
        journal: this.puzzleProgress.journal,
        speaker,
        playerMessage: text,
        attachScreenshot: useVision,
        captureScreenshot: useVision ? () => this.captureAiScreenshot() : undefined,
      });
      this.applyAiTurnResult(res);
      return res;
    } finally {
      this.aiInFlight = false;
      this.aiOverlay.setBusy(false);
    }
  }

  private updatePortAiTick(dt: number): void {
    const safeDt = Math.max(0, Math.min(0.1, dt));
    this.aiSimSec += safeDt;

    const px = this.app.player.pos.x;
    const py = this.app.player.pos.y;
    const pz = this.app.player.pos.z;
    if (this.app.player.moving || Math.hypot(px - this.lastHeroX, pz - this.lastHeroZ) > 0.05) {
      this.heroIdleSec = 0;
    } else {
      this.heroIdleSec += safeDt;
    }
    this.lastHeroX = px;
    this.lastHeroZ = pz;

    const nearby = this.app.view.getNearbyNpcs(px, pz, 3.2, 4);
    this.nearbyTalkNpc = nearby.find((n) => npcArchetypeInfo(n.archetype)?.kind === 'person') ?? null;
    this.aiOverlay.setNearbyNpc(this.nearbyTalkNpc);

    const npcNames = new Map<string, string>();
    for (const n of this.app.view.layout.npcs) {
      if (n.label) npcNames.set(n.id, n.label);
    }
    const bubbles: SceneBubbleView[] = [];
    for (const a of this.app.view.agents) {
      if (!a.present || !a.speechBubble) continue;
      const proj = this.app.projectWorldToScreen(a.x, a.y + 1.85, a.z);
      if (!proj.visible) continue;
      bubbles.push({
        id: `npc-${a.id}`,
        x: proj.x,
        y: proj.y,
        speakerName: npcNames.get(a.id) ?? '港城行人',
        text: a.speechBubble,
        isNpc: true,
      });
    }
    if (this.activeHeroBubble && this.aiSimSec < this.activeHeroBubble.expiresAt) {
      const proj = this.app.projectWorldToScreen(px, py + 1.95, pz);
      if (proj.visible) {
        bubbles.push({
          id: 'hero-mate',
          x: proj.x,
          y: proj.y,
          speakerName: this.activeHeroBubble.speakerName,
          text: this.activeHeroBubble.text,
          isNpc: false,
        });
      }
    }
    this.aiOverlay.updateSceneBubbles(bubbles);

    if (this.aiSimSec - this.lastAiTickSec < 0.6) return;
    this.lastAiTickSec = this.aiSimSec;

    const kind: AiEventKind = this.nearbyTalkNpc ? 'approach_npc' : 'idle_glance';
    const frame = this.buildObservationFrame(kind);
    const qt = this.aiEngine.tickMicroQuests(frame, this.playState);
    if (qt.completed.length > 0 || qt.expired.length > 0) {
      this.playState = qt.play;
      for (const q of qt.completed) {
        this.showToast(`微委托完成「${q.titleZh}」！+${q.rewardGold}金 · +${q.rewardFame}名声`, 3400);
      }
      this.facilities.renderBars();
      this.saveCurrent();
    }
    this.aiOverlay.setWorldContext(this.getCurrentDay(), qt.aiState.microQuests);

    if (this.heroIdleSec >= 6 || this.nearbyTalkNpc) {
      void this.handleAiObserve(kind);
    }
  }

  private updateSeaAiTick(dt: number): void {
    const safeDt = Math.max(0, Math.min(0.1, dt));
    this.aiSimSec += safeDt;
    const hazard = this.lastSeaCondition?.kind ?? 'clear';
    if (hazard !== 'clear' && hazard !== this.lastObservedHazard) {
      this.lastObservedHazard = hazard;
      void this.handleAiObserve('sea_hazard');
      return;
    }
    if (hazard === 'clear') this.lastObservedHazard = 'clear';
    if (this.aiSimSec - this.lastAiTickSec < 1.5) return;
    this.lastAiTickSec = this.aiSimSec;

    const frame = this.buildObservationFrame('director_pulse');
    const qt = this.aiEngine.tickMicroQuests(frame, this.playState);
    if (qt.completed.length > 0 || qt.expired.length > 0) {
      this.playState = qt.play;
      for (const q of qt.completed) {
        this.showToast(`微委托完成「${q.titleZh}」！+${q.rewardGold}金 · +${q.rewardFame}名声`, 3400);
      }
      this.saveCurrent();
    }
    this.aiOverlay.setWorldContext(this.getCurrentDay(), qt.aiState.microQuests);
  }
}
