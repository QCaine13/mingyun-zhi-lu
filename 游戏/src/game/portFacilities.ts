// Interactive port facility modals (M-A1/M-B/M-C hooks), doorway prompt, top-left port HUD,
// and global Fleet / Officers / Journal / Discoveries / Logbook modal (J key).
import type { ShipKind } from '../sail/config.ts';
import {
  COMMISSIONS,
  DISCOVERIES,
  DISCOVERIES_BY_ID,
  GOODS_BY_ID,
  PORT_MARKETS,
  PORT_ZH,
  SHIP_SPECS,
  TRADE_GOODS,
} from '../play/catalog.ts';
import {
  buildFleetShip,
  assignShipCaptain,
  getFleetBuildPrice,
  getRefitVolume,
  getShipRefitLimits,
  getShipyardOptions,
  refitFleetShip,
  retireFleetShip,
  type ShipBlueprintId,
  type ShipMaterialId,
  type ShipRefit,
} from '../play/fleet.ts';
import {
  currentPortIndex,
  getActiveMarketEvents,
  getActiveSeaMarketShocks,
  getActiveSeaTradeRumors,
  getMarketHistory,
  getMarketRumors,
  previewTradeQuote,
  unitPrices,
} from '../play/market.ts';
import { computeFleetCombatRating } from '../combat/index.ts';
import {
  borrowBank,
  cancelAutonomousConvoy,
  MONTHLY_TUNING,
  repayBankLoan,
  setAutonomousConvoy,
  unlockAutonomousConvoys,
} from '../play/monthly.ts';
import {
  assignOfficerPost,
  CORE_OFFICERS,
  DUKE_CAPTAIN_ID,
  equipItem,
  getEffectiveSkills,
  getOfficerBonuses,
  OFFICER_EQUIPMENT,
  recruitOfficer,
  type CoreOfficerId,
  type EquipmentId,
  type EquipmentSlot,
  type OfficerRole,
  type OfficerState,
} from '../play/officers.ts';
import {
  acceptCommission,
  buyNewShip,
  buySupplies,
  buyTradeGood,
  claimCommission,
  depositBank,
  dismissCrew,
  freeHold,
  hireCrew,
  isCommissionComplete,
  nextHoldUpgradeCost,
  repairHull,
  reportDiscoveries,
  sellTradeGood,
  setRationRate,
  shipCapacity,
  upgradeHold,
  usedHold,
  withdrawBank,
  type PlayActionResult,
  type PlayState,
} from '../play/playerState.ts';
import {
  getBankCreditLimit,
  getPortDevelopment,
  getPortStock,
  getPortTaxRate,
  investInPort,
  issueTaxPermit,
  type InvestmentTrack,
} from '../play/ports.ts';
import {
  getDailyProvisionConsumption,
  getProvisionSummary,
  PROVISION_TUNING,
  RATION_RATES,
  type RationRate,
} from '../play/provisions.ts';
import { evaluateRankAndFleetCap, promoteRank } from '../play/ranks.ts';
import type { PlayReduction } from '../play/reducer.ts';
import { doorCell, type Building, type BuildingKind, type PortLayout } from '../port/layout.ts';
import {
  createJournal,
  createPuzzleProgress,
  DEBATE_CASES,
  EXPEDITIONS,
  hasAllClues,
  hasClue,
  LAYTON_PUZZLES,
  listAllPuzzleTriggers,
  listPortPuzzleTriggers,
  PUZZLE_PORT_IDS,
  type DayPeriod,
  type JournalState,
  type PuzzlePortId,
  type PuzzleProgressSnapshot,
} from '../puzzle/index.ts';
import type { TimeName } from '../render/lighting.ts';
import { injectUiThemeCss } from './uiStyle.ts';
import {
  BLOCKER_ZH,
  BLUEPRINT_ZH,
  EQUIPMENT_SLOT_ZH,
  EQUIPMENT_ZH,
  escHtml,
  MATERIAL_ZH,
  RANK_ZH,
  renderMarketSparklineSvg,
  renderOfficerSpriteBadgeHtml,
  renderPortraitCardHtml,
  ROLE_ZH,
} from './uiTheme.ts';

export type LogbookTab = 'fleet' | 'officers' | 'journal' | 'discovery' | 'log';

const FACILITY_TITLE: Partial<Record<BuildingKind, string>> = {
  market: '交易所',
  harbor: '港务所',
  tavern: '酒馆',
  shipyard: '造船厂',
  guild: '航海家公会',
  inn: '旅馆',
  bank: '钱庄',
  shop: '商店',
  palace: '总督府 / 官邸',
  temple: '修道院',
  warehouse: '码头货栈',
  landmark: '港口地标',
};

const PERIOD_ZH: Record<DayPeriod, string> = {
  dawn: '黎明',
  day: '白昼',
  dusk: '黄昏',
  night: '夜晚',
};

export interface PortFacilityHost {
  getPortId(): string;
  getCurrentDay(): number;
  getClockText(): string;
  getPlayState(): PlayState;
  getLayout(): PortLayout;
  onStateChanged(toast?: string): void;
  onShipKindChanged(kind: ShipKind): void;
  onRestToTime(time: TimeName, advanceDay: boolean): void;
  onDepartRequest?(): void;
  replacePlayState?(next: PlayState, toast?: string): void;
  getDayPeriod?(): DayPeriod;
  getJournal?(): JournalState;
  getPuzzleProgress?(): PuzzleProgressSnapshot;
  onInvestigateSpot?(caseId: string, spotId: string): void;
  onOpenJournal?(): void;
  onOpenDebate?(caseId: string): void;
  onOpenLayton?(puzzleId?: string): void;
  onOpenExpedition?(levelId: string): void;
  onLaunchCombatDemo?(mode: 'naval' | 'duel'): void;
  onToggleDifficulty?(): void;
}

export interface NearbyBuilding {
  building: Building;
  kind: BuildingKind;
  name: string;
  dist: number;
}

export class PortFacilitiesUI {
  private readonly root: HTMLDivElement;
  private readonly portBar: HTMLDivElement;
  private readonly doorPrompt: HTMLDivElement;
  private readonly modalBackdrop: HTMLDivElement;
  private readonly modalCard: HTMLDivElement;

  private activeMode: 'port' | 'sea' = 'port';
  private editHidden = false;
  private nearBuilding: NearbyBuilding | null = null;
  private openModal:
    | { kind: 'facility'; facility: BuildingKind; buildingName: string }
    | { kind: 'logbook'; tab: LogbookTab }
    | null = null;
  private tavernRumorText = '';
  private selectedBuildBlueprint: ShipBlueprintId = 'caravel';
  private selectedBuildMaterial: ShipMaterialId = 'pine';
  private selectedBuildCaptain = '';
  private selectedRefitShipId = '';
  private refitDrafts = new Map<string, ShipRefit>();
  private convoyShipId = '';
  private convoyDestPortId = '';

  constructor(private readonly host: PortFacilityHost) {
    injectUiThemeCss();
    this.injectStyles();
    this.root = document.createElement('div');
    this.root.id = 'port-facilities-ui';
    document.body.appendChild(this.root);

    this.portBar = document.createElement('div');
    this.portBar.className = 'wf-port-bar';
    this.root.appendChild(this.portBar);

    this.doorPrompt = document.createElement('div');
    this.doorPrompt.className = 'wf-door-prompt';
    this.doorPrompt.style.display = 'none';
    this.doorPrompt.innerHTML = '<span data-role="label"></span><button type="button" data-act="enter">进入 [Enter]</button>';
    this.root.appendChild(this.doorPrompt);

    this.modalBackdrop = document.createElement('div');
    this.modalBackdrop.className = 'wf-modal-backdrop';
    this.modalBackdrop.style.display = 'none';
    this.modalCard = document.createElement('div');
    this.modalCard.className = 'wf-modal-card';
    this.modalBackdrop.appendChild(this.modalCard);
    this.root.appendChild(this.modalBackdrop);

    this.bindEvents();
  }

  get isModalOpen(): boolean {
    return this.openModal !== null;
  }

  get nearbyFacility(): NearbyBuilding | null {
    return this.nearBuilding;
  }

  private injectStyles(): void {
    if (document.getElementById('wf-play-css')) return;
    const style = document.createElement('style');
    style.id = 'wf-play-css';
    style.textContent = `
      .wf-port-bar {
        position: fixed; top: 14px; left: 14px; z-index: 17;
        display: flex; flex-wrap: wrap; gap: 9px; align-items: center;
        max-width: calc(100vw - 140px);
        padding: 7px 12px; border-radius: 5px;
        background: rgba(242, 232, 208, 0.94); border: 1.5px solid #5c4630; color: #362516;
        font: 12.5px/1.4 "PingFang SC","Noto Sans SC",sans-serif;
        font-variant-numeric: tabular-nums;
        box-shadow: 0 4px 14px rgba(20, 14, 8, 0.24); user-select: none;
      }
      .wf-port-bar .pill-warn { color: #9c5612; font-weight: 700; }
      .wf-port-bar .pill-bad { color: #9e2218; font-weight: 700; }
      .wf-port-bar button, .wf-door-prompt button, .wf-modal-card button, .wf-modal-card select {
        padding: 4px 9px; border-radius: 3px; border: 1px solid #6b5239; background: #efe4c8;
        color: #362516; font: 12px "PingFang SC","Noto Sans SC",sans-serif; cursor: pointer;
      }
      .wf-port-bar button:hover, .wf-door-prompt button:hover, .wf-modal-card button:hover {
        background: #e1cfa7;
      }
      .wf-modal-card button.primary { background: #8c3424; color: #fbf4e4; border-color: #6b2216; }
      .wf-modal-card button.primary:hover { background: #74281b; }
      .wf-modal-card button:disabled { opacity: 0.45; cursor: not-allowed; }
      .wf-door-prompt {
        position: fixed; z-index: 19; left: 50%; bottom: 94px; transform: translateX(-50%);
        display: flex; gap: 10px; align-items: center; padding: 7px 14px; border-radius: 5px;
        background: rgba(246, 238, 218, 0.96); border: 1.5px solid #6b5239; color: #362516;
        font: 13px "PingFang SC","Noto Sans SC",sans-serif;
        box-shadow: 0 4px 14px rgba(15, 10, 5, 0.3);
      }
      .wf-modal-backdrop {
        position: fixed; inset: 0; z-index: 40;
        background: rgba(18, 13, 9, 0.56); display: flex; align-items: center; justify-content: center;
        padding: 18px;
      }
      .wf-modal-card {
        width: min(860px, 95vw); max-height: 88vh; overflow-y: auto;
        background: #f3ead3; border: 2px solid #4f3a26; border-radius: 6px; color: #342314;
        padding: 16px 20px; font: 13px/1.55 "PingFang SC","Noto Sans SC",sans-serif;
        font-variant-numeric: tabular-nums;
        box-shadow: 0 12px 36px rgba(10, 6, 2, 0.52);
      }
      .wf-modal-head {
        display: flex; justify-content: space-between; align-items: center; gap: 10px;
        border-bottom: 1.5px solid #bfa980; padding-bottom: 10px; margin-bottom: 12px;
      }
      .wf-modal-head h2 {
        margin: 0; font: 700 18px "Songti SC","Noto Serif SC",serif; color: #4c2314;
      }
      .wf-meta, .wf-modal-meta {
        display: flex; flex-wrap: wrap; gap: 12px; align-items: center;
        padding: 8px 10px; margin-bottom: 10px;
        background: rgba(226, 211, 178, 0.58); border: 1px solid #cab58d; border-radius: 4px;
      }
      .wf-table { width: 100%; border-collapse: collapse; margin-top: 6px; }
      .wf-table th, .wf-table td {
        padding: 6px 6px; border-bottom: 1px solid #d7c7a4; text-align: left; font-size: 12.5px;
      }
      .wf-table th { color: #5b432b; font-weight: 700; }
      .wf-badge { display: inline-block; padding: 1px 6px; border-radius: 3px; font-size: 11px; margin-left: 4px; }
      .wf-badge-sup { background: #dcebd9; color: #245724; border: 1px solid #9dc399; }
      .wf-badge-dem { background: #f3dada; color: #8c221a; border: 1px solid #d49690; }
      .wf-badge-ok { background: #e6ddc2; color: #4d3b22; border: 1px solid #bda97f; }
      .wf-badge-event { background: #f8e5d8; color: #7a241c; border: 1px solid #c97a63; }
      .wf-tabs { display: flex; gap: 8px; margin-bottom: 12px; flex-wrap: wrap; }
      .wf-box { padding: 10px 12px; background: rgba(255,252,244,0.58); border: 1px solid #cbb78e; border-radius: 4px; margin-bottom: 10px; }
      .wf-box-clue { border-color: #a77d22; background: #f7f3e8; }
      .wf-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
      .wf-officer-card, .qmx-officer-card { display: flex; gap: 12px; align-items: flex-start; padding: 10px; background: #f7f3e8; border: 1px solid #c9b58b; border-radius: 5px; margin-bottom: 10px; }
    `;
    document.head.appendChild(style);
  }

  private bindEvents(): void {
    this.portBar.addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest('button')?.dataset.act;
      if (act === 'logbook') this.openLogbook('fleet');
      else if (act === 'journal') this.host.onOpenJournal?.();
      else if (act === 'difficulty') {
        this.host.onToggleDifficulty?.();
        this.renderBars();
      }
    });

    this.doorPrompt.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('button')?.dataset.act === 'enter' && this.nearBuilding) {
        this.openFacility(this.nearBuilding.kind, this.nearBuilding.name);
      }
    });

    this.modalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.modalBackdrop) this.closeModal();
    });

    this.modalCard.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button');
      if (!btn) return;
      const act = btn.dataset.act;
      if (!act) return;
      this.handleModalAction(act, btn.dataset);
    });

    this.modalCard.addEventListener('change', (e) => {
      const sel = e.target as HTMLSelectElement;
      if (sel.tagName !== 'SELECT') return;
      const role = sel.dataset.selectRole;
      if (!role) return;
      const st = this.host.getPlayState();
      if (role === 'build-blueprint') {
        this.selectedBuildBlueprint = sel.value as ShipBlueprintId;
        this.renderModal();
      } else if (role === 'build-material') {
        this.selectedBuildMaterial = sel.value as ShipMaterialId;
        this.renderModal();
      } else if (role === 'build-captain') {
        this.selectedBuildCaptain = sel.value;
        this.renderModal();
      } else if (role === 'refit-ship') {
        this.selectedRefitShipId = sel.value;
        this.renderModal();
      } else if (role === 'assign-ship-captain' && sel.dataset.shipId && sel.value) {
        this.applyReduction(assignShipCaptain(st, sel.dataset.shipId, sel.value));
      } else if (role === 'assign-post' && sel.dataset.officerId) {
        const [shipId, post] = sel.value.split(':');
        this.applyReduction(
          assignOfficerPost(st, sel.dataset.officerId, shipId || null, (post as OfficerRole) || null),
        );
      } else if (role === 'equip-item' && sel.dataset.officerId && sel.dataset.slot) {
        this.applyReduction(
          equipItem(st, sel.dataset.officerId, sel.dataset.slot as EquipmentSlot, (sel.value as EquipmentId) || null),
        );
      } else if (role === 'convoy-ship') {
        this.convoyShipId = sel.value;
        this.renderModal();
      } else if (role === 'convoy-dest') {
        this.convoyDestPortId = sel.value;
        this.renderModal();
      }
    });
  }

  setMode(mode: 'port' | 'sea', isEditMode = false): void {
    this.activeMode = mode;
    this.editHidden = isEditMode;
    this.renderBars();
  }

  updatePlayerPosition(px: number, pz: number, nearBerth: boolean, isEditMode: boolean): void {
    this.editHidden = isEditMode;
    if (this.activeMode !== 'port' || isEditMode || this.openModal) {
      this.nearBuilding = null;
      this.renderBars();
      return;
    }
    const layout = this.host.getLayout();
    let best: NearbyBuilding | null = null;
    for (const b of layout.buildings) {
      const title = FACILITY_TITLE[b.kind];
      if (!title) continue;
      const dc = doorCell(b);
      const dist = Math.hypot(px - (dc.x + 0.5), pz - (dc.z + 0.5));
      if (dist <= 1.9 && (!best || dist < best.dist)) {
        best = {
          building: b,
          kind: b.kind,
          name: b.name && b.name !== title ? `${b.name}（${title}）` : title,
          dist,
        };
      }
    }
    this.nearBuilding = nearBerth ? null : best;
    this.renderBars();
  }

  renderBars(): void {
    const showPortBar = this.activeMode === 'port' && !this.editHidden;
    this.portBar.style.display = showPortBar ? 'flex' : 'none';
    if (showPortBar) {
      const st = this.host.getPlayState();
      const portId = this.host.getPortId();
      const prov = getProvisionSummary(st.ship.food, st.ship.water, st.ship.crew, st.rationRate);
      const cap = shipCapacity(st.ship);
      const used = usedHold(st.ship);
      const cls = prov.status === 'exhausted' ? 'pill-bad' : prov.status === 'low' ? 'pill-warn' : '';
      const daysTxt = prov.daysRemaining === null ? '—' : `${prov.daysRemaining}天`;
      const diffCls = st.difficulty === 'captain' ? 'qmx-pill-captain' : 'qmx-pill-voyager';
      const diffLabel = st.difficulty === 'captain' ? '船长荣耀' : '航海家';
      const rankLabel = RANK_ZH[st.rank];
      const hCls = st.crewHealth < 40 ? 'pill-bad' : st.crewHealth < 70 ? 'pill-warn' : '';
      this.portBar.innerHTML =
        `<b>${PORT_ZH[portId] ?? portId}</b> · ${this.host.getClockText()}` +
        `<span><b>${rankLabel}</b> · 舰队 ${st.fleet.length}/${st.rank}</span>` +
        `<span>金币 <b>${st.gold}</b></span>` +
        `<span>名声 冒${st.fame.adventure}/商${st.fame.trade}</span>` +
        `<span>水手 ${st.ship.crew}/${st.ship.maxCrew} (<span class="${hCls}">健康 ${Math.round(st.crewHealth)}%</span>)</span>` +
        `<span class="${cls}">水粮 ${st.ship.food}/${st.ship.water} (${daysTxt})</span>` +
        `<span>舱 ${used}/${cap}</span>` +
        `<button type="button" data-act="difficulty" title="切换航海/战斗双难度"><span class="${diffCls}">${diffLabel}</span></button>` +
        `<button type="button" data-act="logbook">舰队/航海士 [J]</button>` +
        (this.host.onOpenJournal ? `<button type="button" data-act="journal">航海手账 [K]</button>` : '');
    }

    if (this.activeMode === 'port' && !this.editHidden && this.nearBuilding && !this.openModal) {
      const lbl = this.doorPrompt.querySelector('[data-role="label"]');
      if (lbl) lbl.textContent = this.nearBuilding.name;
      this.doorPrompt.style.display = 'flex';
    } else {
      this.doorPrompt.style.display = 'none';
    }
  }

  openFacility(kind: BuildingKind, label?: string): void {
    const title = FACILITY_TITLE[kind] ?? '港口设施';
    this.openModal = { kind: 'facility', facility: kind, buildingName: label ?? title };
    this.tavernRumorText = '';
    this.renderModal();
    this.renderBars();
  }

  openLogbook(tab: LogbookTab = 'fleet'): void {
    this.openModal = { kind: 'logbook', tab };
    this.renderModal();
    this.renderBars();
  }

  closeModal(): void {
    if (!this.openModal) return;
    this.openModal = null;
    this.modalBackdrop.style.display = 'none';
    this.renderBars();
  }

  refresh(): void {
    if (this.openModal) this.renderModal();
    this.renderBars();
  }

  private applyResult(res: PlayActionResult): void {
    this.host.onStateChanged(res.ok ? res.message : res.reason);
    this.renderModal();
    this.renderBars();
  }

  private applyReduction(res: PlayReduction): void {
    if (!res.ok) {
      this.host.onStateChanged(res.reason);
    } else if (this.host.replacePlayState) {
      this.host.replacePlayState(res.state, res.message);
    } else {
      Object.assign(this.host.getPlayState(), res.state);
      this.host.onStateChanged(res.message);
    }
    this.renderModal();
    this.renderBars();
  }

  private getCurrentRefitDraft(shipId: string, st: PlayState, portId: string): ShipRefit {
    const ship = st.fleet.find((s) => s.id === shipId) ?? st.fleet[0]!;
    const existing = this.refitDrafts.get(ship.id) ?? { ...ship.refit };
    const limits = getShipRefitLimits(ship.blueprintId, getPortDevelopment(st, portId).industry);
    const clamped: ShipRefit = {
      cargoHold: Math.max(limits.cargoHold.min, Math.min(limits.cargoHold.max, existing.cargoHold)),
      gunSlots: Math.max(limits.gunSlots.min, Math.min(limits.gunSlots.max, existing.gunSlots)),
      crewBerths: Math.max(limits.crewBerths.min, Math.min(limits.crewBerths.max, existing.crewBerths)),
    };
    this.refitDrafts.set(ship.id, clamped);
    return clamped;
  }

  private handleModalAction(act: string, data: DOMStringMap): void {
    const st = this.host.getPlayState();
    const portId = this.host.getPortId();
    const day = this.host.getCurrentDay();

    if (act === 'close') {
      this.closeModal();
      return;
    }
    if (act === 'tab' && data.tab) {
      this.openModal = { kind: 'logbook', tab: data.tab as LogbookTab };
      this.renderModal();
      return;
    }
    if (act === 'buy') {
      this.applyResult(buyTradeGood(st, portId, data.good ?? '', Number(data.qty ?? 1), day));
      return;
    }
    if (act === 'buy-max') {
      const gid = data.good ?? '';
      const space = freeHold(st.ship);
      let lo = 0;
      let hi = space;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        const q = previewTradeQuote(st, portId, gid, 'buy', mid, day);
        if (q && q.totalPrice <= st.gold) lo = mid;
        else hi = mid - 1;
      }
      this.applyResult(buyTradeGood(st, portId, gid, Math.max(1, lo), day));
      return;
    }
    if (act === 'sell') {
      this.applyResult(sellTradeGood(st, portId, data.good ?? '', Number(data.qty ?? 1), day));
      return;
    }
    if (act === 'sell-all') {
      const gid = data.good ?? '';
      this.applyResult(sellTradeGood(st, portId, gid, st.ship.cargo[gid] ?? 0, day));
      return;
    }
    if (act === 'invest' && data.track && data.gold) {
      this.applyReduction(investInPort(st, portId, data.track as InvestmentTrack, Number(data.gold), day));
      return;
    }
    if (act === 'sup') {
      this.applyResult(buySupplies(st, Number(data.food ?? 0), Number(data.water ?? 0), day));
      return;
    }
    if (act === 'sup-20d') {
      const daily = Math.max(1, getDailyProvisionConsumption(st.ship.crew, st.rationRate));
      const target = Math.ceil(daily * 20);
      const addF = Math.max(0, target - st.ship.food);
      const addW = Math.max(0, target - st.ship.water);
      const capLeft = freeHold(st.ship);
      const total = addF + addW;
      if (total <= capLeft) {
        this.applyResult(buySupplies(st, addF, addW, day));
      } else {
        const half = Math.floor(capLeft / 2);
        this.applyResult(buySupplies(st, Math.min(addF, half), Math.min(addW, capLeft - half), day));
      }
      return;
    }
    if (act === 'ration' && data.rate) {
      this.applyReduction(setRationRate(st, Number(data.rate) as RationRate));
      return;
    }
    if (act === 'hire') {
      this.applyResult(hireCrew(st, Number(data.qty ?? 1), day));
      return;
    }
    if (act === 'dismiss') {
      this.applyResult(dismissCrew(st, Number(data.qty ?? 1), day));
      return;
    }
    if (act === 'rumor') {
      if (st.gold < 20) {
        this.host.onStateChanged('金币不足（打听酒馆消息需 20 金）');
        return;
      }
      st.gold -= 20;
      const rumors = getMarketRumors(st.worldSeed, day);
      const undiscovered = DISCOVERIES.filter((d) => !st.discoveries[d.id]);
      if (rumors.length && day % 2 === 0) {
        const r = rumors[day % rumors.length]!;
        const pct = Math.round(r.multiplier * 100);
        this.tavernRumorText = `跑船水手压低声量说：“近日 ${r.portIds.map((id) => PORT_ZH[id] ?? id).join('、')} 的「${GOODS_BY_ID.get(r.goodId)?.zh ?? r.goodId}」市价将波动至 ${pct}%！”`;
      } else if (undiscovered.length) {
        const pick = undiscovered[Math.floor(day) % undiscovered.length]!;
        this.tavernRumorText = `老舵手低声说道：“往 (${pick.location[0].toFixed(1)}°, ${pick.location[1].toFixed(1)}°) 一带驶去，就能见到「${pick.zh}」。”`;
      } else {
        this.tavernRumorText = '水手们碰杯感叹：“全天下的奇观都被你画进海图啦！”';
      }
      this.host.onStateChanged('请水手饮酒 (-20 金)');
      this.renderModal();
      return;
    }
    if (act === 'recruit' && data.id) {
      this.applyReduction(recruitOfficer(st, data.id, portId, day));
      return;
    }
    if (act === 'repair') {
      const qty = data.qty === 'all' ? st.ship.maxHull - st.ship.hull : Number(data.qty ?? 10);
      this.applyResult(repairHull(st, qty, day));
      return;
    }
    if (act === 'upgrade-hold') {
      this.applyResult(upgradeHold(st, day));
      return;
    }
    if (act === 'buy-ship' && data.kind) {
      const target = data.kind as ShipKind;
      const res = buyNewShip(st, target, day);
      if (res.ok) this.host.onShipKindChanged(target);
      this.applyResult(res);
      return;
    }
    if (act === 'build-fleet-ship') {
      if (!this.selectedBuildCaptain) {
        this.host.onStateChanged('请先在酒馆招募一名空闲航海士担任新船船长');
        return;
      }
      this.applyReduction(
        buildFleetShip(st, portId, this.selectedBuildBlueprint, this.selectedBuildMaterial, this.selectedBuildCaptain, day),
      );
      return;
    }
    if (act === 'refit-adj' && data.shipId && data.axis && data.delta) {
      const draft = this.getCurrentRefitDraft(data.shipId, st, portId);
      const axis = data.axis as keyof ShipRefit;
      const delta = Number(data.delta);
      this.refitDrafts.set(data.shipId, { ...draft, [axis]: draft[axis] + delta });
      this.renderModal();
      return;
    }
    if (act === 'refit-apply' && data.shipId) {
      const draft = this.getCurrentRefitDraft(data.shipId, st, portId);
      const res = refitFleetShip(st, data.shipId, draft, day);
      if (res.ok) this.refitDrafts.delete(data.shipId);
      this.applyReduction(res);
      return;
    }
    if (act === 'retire-ship' && data.shipId) {
      this.applyReduction(retireFleetShip(st, data.shipId, day));
      return;
    }
    if (act === 'convoy-dispatch') {
      const ship = st.fleet.find((s) => s.id === this.convoyShipId);
      if (!ship || !this.convoyDestPortId) {
        this.host.onStateChanged('请选择符合条件的护航/商船与目的港');
        return;
      }
      this.applyReduction(
        setAutonomousConvoy(
          st,
          { shipId: ship.id, captainId: ship.captainId, originPort: portId, destinationPort: this.convoyDestPortId },
          day,
        ),
      );
      return;
    }
    if (act === 'convoy-cancel' && data.shipId) {
      this.applyReduction(cancelAutonomousConvoy(st, data.shipId, day));
      return;
    }
    if (act === 'promote-rank') {
      this.applyReduction(promoteRank(st, day));
      return;
    }
    if (act === 'issue-permit') {
      this.applyReduction(issueTaxPermit(st, portId, day));
      return;
    }
    if (act === 'unlock-convoy') {
      this.applyReduction(unlockAutonomousConvoys(st, day));
      return;
    }
    if (act === 'toggle-difficulty') {
      this.host.onToggleDifficulty?.();
      this.renderModal();
      this.renderBars();
      return;
    }
    if (act === 'report-disc') {
      const rep = reportDiscoveries(st, day);
      this.host.onStateChanged(rep.count > 0 ? `已回报 ${rep.count} 处发现物（+${rep.goldEarned} 金）` : '暂无可回报的新发现物');
      this.renderModal();
      return;
    }
    if (act === 'comm-accept' && data.id) {
      this.applyResult(acceptCommission(st, data.id, day));
      return;
    }
    if (act === 'comm-claim' && data.id) {
      this.applyResult(claimCommission(st, data.id, day));
      return;
    }
    if (act === 'bank-dep') {
      const amt = data.qty === 'all' ? st.gold : Number(data.qty ?? 500);
      this.applyResult(depositBank(st, amt, day));
      return;
    }
    if (act === 'bank-wdr') {
      const amt = data.qty === 'all' ? st.bankGold : Number(data.qty ?? 500);
      this.applyResult(withdrawBank(st, amt, day));
      return;
    }
    if (act === 'bank-borrow' && data.qty) {
      this.applyReduction(borrowBank(st, portId, Number(data.qty), day));
      return;
    }
    if (act === 'bank-repay' && data.qty) {
      const amt = data.qty === 'all' ? Math.min(st.gold, st.loanGold) : Number(data.qty);
      this.applyReduction(repayBankLoan(st, amt, day));
      return;
    }
    if (act === 'rest' && data.time) {
      this.host.onRestToTime(data.time as TimeName, true);
      this.host.onStateChanged('在旅馆歇宿一夜，体力恢复（日历推进 1 天）');
      this.renderModal();
      return;
    }
    if (act === 'donate') {
      if (st.gold < 50) {
        this.host.onStateChanged('随身金币不足 50 金');
        return;
      }
      st.gold -= 50;
      st.fame.adventure += 2;
      this.host.onStateChanged('向修道院捐献 50 金祈求顺风，冒险声望 +2');
      this.renderModal();
      return;
    }
    if (act === 'investigate-spot' && data.caseId && data.spotId) {
      this.host.onInvestigateSpot?.(data.caseId, data.spotId);
      this.renderModal();
      return;
    }
    if (act === 'open-debate' && data.id) {
      this.closeModal();
      this.host.onOpenDebate?.(data.id);
      return;
    }
    if (act === 'open-layton' && data.id) {
      this.closeModal();
      this.host.onOpenLayton?.(data.id);
      return;
    }
    if (act === 'open-expedition' && data.id) {
      this.closeModal();
      this.host.onOpenExpedition?.(data.id);
      return;
    }
    if (act === 'open-journal') {
      this.closeModal();
      this.host.onOpenJournal?.();
      return;
    }
    if (act === 'combat-demo' && (data.mode === 'naval' || data.mode === 'duel')) {
      this.closeModal();
      this.host.onLaunchCombatDemo?.(data.mode);
      return;
    }
    if (act === 'depart') {
      this.closeModal();
      this.host.onDepartRequest?.();
    }
  }

  private renderInvestigationBanner(portId: string, kind: BuildingKind): string {
    if (!(PUZZLE_PORT_IDS as readonly string[]).includes(portId)) return '';
    const period = this.host.getDayPeriod?.() ?? 'day';
    const progress = this.host.getPuzzleProgress?.()
      ?? createPuzzleProgress(this.host.getJournal?.().hintCoins);
    const matchesFacility = (bk: BuildingKind | 'dock') => bk === kind || (kind === 'harbor' && bk === 'dock');
    const pid = portId as PuzzlePortId;
    const triggers = listPortPuzzleTriggers(pid, period, progress).filter((t) => matchesFacility(t.buildingKind));

    const cards: string[] = [];
    for (const t of triggers) {
      if (t.kind === 'investigation-spot') {
        const spotId = t.id.replace(/^spot:/, '');
        const c = DEBATE_CASES.find((dc) => dc.id === t.refId);
        const spot = c?.spots.find((sp) => sp.id === spotId);
        const dockTag = t.buildingKind === 'dock' && kind === 'harbor' ? '（泊位码头）' : '';
        cards.push(`<div class="wf-box wf-box-clue">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <span><b>${escHtml(t.titleZh)}</b>${dockTag} · ${PERIOD_ZH[t.period === 'any' ? period : t.period]}</span>
            ${t.completed
              ? '<span class="wf-badge wf-badge-sup">证据已入航海手账</span>'
              : t.availableNow
                ? `<button type="button" class="primary" data-act="investigate-spot" data-case-id="${escHtml(t.refId)}" data-spot-id="${escHtml(spotId)}">现场勘验取证</button>`
                : `<span class="wf-badge wf-badge-ok">${escHtml(t.blockedReasonZh ?? '暂不可勘验')}</span>`}
          </div>
          ${t.completed && spot ? `<div style="margin-top:6px;font-size:12px;opacity:.9">“${escHtml(spot.line)}”</div>` : ''}
        </div>`);
      } else if (t.kind === 'debate-ready') {
        cards.push(`<div class="wf-box wf-box-clue">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <span><b>${escHtml(t.titleZh)}</b></span>
            ${t.completed
              ? '<span class="wf-badge wf-badge-sup">已结案</span>'
              : t.availableNow
                ? `<button type="button" class="primary" data-act="open-debate" data-id="${escHtml(t.refId)}">升堂指证！</button>`
                : `<div class="wf-row"><button type="button" data-act="open-debate" data-id="${escHtml(t.refId)}">查看案卷</button><span class="wf-badge wf-badge-event">${escHtml(t.blockedReasonZh ?? '证据未齐')}</span></div>`}
          </div>
        </div>`);
      } else if (t.kind === 'layton-puzzle') {
        cards.push(`<div class="wf-box wf-box-clue">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <span><b>${escHtml(t.titleZh)}</b> ${t.completed ? '<span class="wf-badge wf-badge-sup">已解开</span>' : ''}</span>
            <button type="button" class="${t.completed ? '' : 'primary'}" data-act="open-layton" data-id="${escHtml(t.refId)}">${t.completed ? '重温谜题' : '挑战巧思谜题'}</button>
          </div>
        </div>`);
      } else if (t.kind === 'expedition-entry') {
        cards.push(`<div class="wf-box wf-box-clue">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <span><b>${escHtml(t.titleZh)}</b></span>
            ${t.completed
              ? '<span class="wf-badge wf-badge-sup">遗迹已探明</span>'
              : t.availableNow
                ? `<button type="button" class="primary" data-act="open-expedition" data-id="${escHtml(t.refId)}">下潜古遗迹！</button>`
                : `<button type="button" data-act="open-journal">查看手账</button>`}
          </div>
          ${!t.availableNow && t.blockedReasonZh ? `<div style="margin-top:4px;font-size:11.5px;color:#7A241C">${escHtml(t.blockedReasonZh)}</div>` : ''}
        </div>`);
      }
    }

    const otherPeriod = listAllPuzzleTriggers(progress).filter(
      (t) => t.portId === pid && !t.completed && t.period !== 'any' && t.period !== period && matchesFacility(t.buildingKind),
    );
    if (otherPeriod.length > 0) {
      const hints = otherPeriod.map((t) => `${t.titleZh}（需「${PERIOD_ZH[t.period as DayPeriod] ?? t.period}」）`).join('；');
      cards.push(`<div class="wf-box" style="font-size:12px;opacity:.9">⏳ <b>换时段可触发线索：</b>${escHtml(hints)} · 可前往旅馆歇宿切换昼夜。</div>`);
    }
    return cards.join('');
  }

  private renderPortDevelopmentStrip(st: PlayState, portId: string): string {
    const dev = getPortDevelopment(st, portId);
    const pct = (v: number, max: number) => Math.min(100, Math.round((v / max) * 100));
    const comLeft = [250, 550, 850].find((t) => dev.commerce < t);
    const indLeft = [150, 300, 450, 700].find((t) => dev.industry < t);
    return `<div class="qmx-dev-grid">
      <div class="qmx-dev-card">
        <div style="display:flex;justify-content:space-between"><b>商业度</b><span>${dev.commerce}/1000</span></div>
        <div class="qmx-meter"><div class="qmx-meter-fill" style="width:${pct(dev.commerce, 1000)}%;background:#C9A24C"></div></div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:4px">
          <span style="opacity:.8">${comLeft ? `下阶品阈值 ${comLeft}` : '商业极盛'}</span>
          <span><button type="button" data-act="invest" data-track="commerce" data-gold="100">+100金</button>
          <button type="button" data-act="invest" data-track="commerce" data-gold="500">+500金</button></span>
        </div>
      </div>
      <div class="qmx-dev-card">
        <div style="display:flex;justify-content:space-between"><b>工业度</b><span>${dev.industry}/1000</span></div>
        <div class="qmx-meter"><div class="qmx-meter-fill" style="width:${pct(dev.industry, 1000)}%;background:#4E6B8F"></div></div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:4px">
          <span style="opacity:.8">${indLeft ? `造船里程碑 ${indLeft}` : '造船重镇'}</span>
          <span><button type="button" data-act="invest" data-track="industry" data-gold="100">+100金</button>
          <button type="button" data-act="invest" data-track="industry" data-gold="500">+500金</button></span>
        </div>
      </div>
      <div class="qmx-dev-card">
        <div style="display:flex;justify-content:space-between"><b>地方信任</b><span>${dev.trust}/100</span></div>
        <div class="qmx-meter"><div class="qmx-meter-fill" style="width:${pct(dev.trust, 100)}%;background:#245724"></div></div>
        <div style="opacity:.85">累计投资 ${dev.investedGold} 金 · 信任≥80可申免税状</div>
      </div>
    </div>`;
  }

  private renderFleetSlotsBar(st: PlayState): string {
    const capInfo = evaluateRankAndFleetCap(st);
    const blockerTip = capInfo.blockers
      .map((b) => `${BLOCKER_ZH[b.id] ?? b.id} (${b.current}/${b.required})`)
      .join('、');
    const slots = Array.from({ length: 8 }, (_, idx) => {
      const slotNum = idx + 1;
      const ship = st.fleet[idx];
      const tierCls = slotNum > 4 ? 'tier2' : '';
      if (ship) {
        return `<div class="qmx-slot filled ${tierCls}" title="${escHtml(ship.name)}">${slotNum}. ${escHtml(ship.name.slice(0, 5))}</div>`;
      }
      if (slotNum <= capInfo.fleetCap) {
        return `<div class="qmx-slot open ${tierCls}">${slotNum}. 可编制</div>`;
      }
      return `<div class="qmx-slot locked ${tierCls}" title="${escHtml(blockerTip || '需晋升爵位')}">🔒 ${slotNum}</div>`;
    }).join('');
    return `<div style="font-size:11.5px;display:flex;justify-content:space-between;margin-bottom:4px">
        <span><b>1 → 4 → 8 舰队编制</b>（1–4 早期商队 | 5–8 高爵远洋席）</span>
        <span>${capInfo.nextTier ? `下阶「${RANK_ZH[capInfo.nextTier]}」缺口：${escHtml(blockerTip || '条件已齐！可赴总督府授爵')}` : '已达公爵全编'}</span>
      </div>
      <div class="qmx-fleet-slots">${slots}</div>`;
  }

  private renderMarketModal(st: PlayState, portId: string, day: number, space: number, cap: number): string {
    const m = PORT_MARKETS[portId];
    const stock = getPortStock(st, portId);
    const rowsIds = new Set<string>([...stock, ...Object.keys(st.ship.cargo)]);
    const bonuses = getOfficerBonuses(st);
    const taxRate = getPortTaxRate(st, portId, bonuses.taxReliefRate);
    const events = getActiveMarketEvents(st.worldSeed, day, portId);
    const seaShocks = getActiveSeaMarketShocks(st, day, portId);
    const seaRumors = getActiveSeaTradeRumors(st, day);
    const shockedGoods = new Set(seaShocks.map((s) => s.goodId));

    const eventBanner = [
      ...events.map((e) => {
        const gZh = GOODS_BY_ID.get(e.goodId)?.zh ?? e.goodId;
        const remDays = Math.max(1, e.endDay - Math.floor(day) + 1);
        return `<div class="wf-box wf-badge-event"><b>商情事件：</b>${escHtml(gZh)} 基准市价 ×${e.multiplier.toFixed(2)}（余 ${remDays} 天 · ${escHtml(e.rumor)}）</div>`;
      }),
      ...seaShocks.map((s) => {
        const gZh = GOODS_BY_ID.get(s.goodId)?.zh ?? s.goodId;
        const remDays = Math.max(1, s.endDay - Math.floor(day) + 1);
        return `<div class="wf-box wf-badge-event"><b>海路冲击：</b>${escHtml(gZh)} 市价 ×${s.multiplier.toFixed(2)}（余 ${remDays} 天 · ${escHtml(s.reasonZh)}）</div>`;
      }),
    ].join('');

    const rumorCard = seaRumors.length
      ? `<div class="wf-box wf-box-clue"><div style="margin-bottom:4px"><b>海上商船情报（实效行商风向）</b></div><ul style="margin:0;padding-left:18px;font-size:12px">${seaRumors
          .map((r) => {
            const pZh = PORT_ZH[r.portId] ?? r.portId;
            const gZh = GOODS_BY_ID.get(r.goodId)?.zh ?? r.goodId;
            const tag = r.trend === 'surge' ? '看涨' : '过剩';
            const remDays = Math.max(1, r.expiresDay - Math.floor(day) + 1);
            return `<li><b>${escHtml(pZh)}</b> · ${escHtml(gZh)}（${tag} ~×${r.expectedMultiplier.toFixed(2)} · 余 ${remDays} 天）：${escHtml(r.rumorZh)}</li>`;
          })
          .join('')}</ul></div>`
      : '';

    let rowsHtml = '';
    for (const gid of TRADE_GOODS.map((g) => g.id)) {
      if (!rowsIds.has(gid)) continue;
      const g = GOODS_BY_ID.get(gid)!;
      const idx = currentPortIndex(st.marketPrices, portId, gid, day);
      const up = unitPrices(portId, gid, idx);
      const buyQuote = previewTradeQuote(st, portId, gid, 'buy', 1, day);
      const sellQuote = previewTradeQuote(st, portId, gid, 'sell', 1, day);
      const owned = st.ship.cargo[gid] ?? 0;
      const canBuy = stock.includes(gid);
      const badge = (m?.supplies.includes(gid)
        ? '<span class="wf-badge wf-badge-sup">特产廉价</span>'
        : m?.demands.includes(gid)
          ? '<span class="wf-badge wf-badge-dem">紧缺高价</span>'
          : !m?.stock.includes(gid) && canBuy
            ? '<span class="wf-badge wf-badge-ok">投资新增</span>'
            : '') + (shockedGoods.has(gid) ? '<span class="wf-badge wf-badge-event">海路冲击</span>' : '');
      const spark = renderMarketSparklineSvg(getMarketHistory(st, portId, gid), idx);
      rowsHtml += `<tr>
        <td><b>${g.zh}</b>${badge}</td>
        <td>${spark}</td>
        <td>${canBuy ? `${buyQuote?.totalPrice ?? up.buy} 金` : '—'}</td>
        <td>${sellQuote?.totalPrice ?? up.sell} 金</td>
        <td><b>${owned}</b></td>
        <td>
          ${canBuy ? `<button type="button" data-act="buy" data-good="${gid}" data-qty="1">买1</button>
            <button type="button" data-act="buy" data-good="${gid}" data-qty="10">买10</button>
            <button type="button" data-act="buy-max" data-good="${gid}">装满</button>` : ''}
          ${owned > 0 ? `<button type="button" data-act="sell" data-good="${gid}" data-qty="1">卖1</button>
            <button type="button" data-act="sell" data-good="${gid}" data-qty="10">卖10</button>
            <button type="button" class="primary" data-act="sell-all" data-good="${gid}">全卖</button>` : ''}
        </td>
      </tr>`;
    }

    const taxTxt = taxRate === 0 ? '免税特许/母港 (0%)' : `港税 ${(taxRate * 100).toFixed(1)}%`;
    return `${this.renderPortDevelopmentStrip(st, portId)}${eventBanner}${rumorCard}
      <div class="wf-meta">
        <span>金币：<b>${st.gold}</b></span>
        <span>空余舱位：<b>${space}/${cap}</b></span>
        <span>税费估算：<b>${taxTxt}</b></span>
        <span>砍价减幅：<b>-${(bonuses.bargainRate * 100).toFixed(1)}%</b></span>
      </div>
      <table class="wf-table"><thead><tr><th>商品</th><th>30日走势</th><th>含税买价</th><th>税后卖价</th><th>现存</th><th>交易</th></tr></thead><tbody>${rowsHtml}</tbody></table>`;
  }

  private renderShipyardModal(st: PlayState, portId: string, cap: number): string {
    const holdCost = nextHoldUpgradeCost(st.ship);
    const tradeIn = Math.floor(SHIP_SPECS[st.ship.kind].price * 0.5);
    const caravelCost = Math.max(0, SHIP_SPECS.caravel.price - tradeIn);
    const carrackCost = Math.max(0, SHIP_SPECS.carrack.price - tradeIn);

    const yardOpts = getShipyardOptions(st, portId);
    const bpList = yardOpts?.blueprints ?? ['caravel'];
    const matList = yardOpts?.materials ?? ['pine'];
    if (!bpList.includes(this.selectedBuildBlueprint)) this.selectedBuildBlueprint = bpList[0]!;
    if (!matList.includes(this.selectedBuildMaterial)) this.selectedBuildMaterial = matList[0]!;
    const idleOfficers = Object.values(st.officers).filter((o) => o.assignedShipId === null && o.assignedRole === null);
    if (!idleOfficers.some((o) => o.id === this.selectedBuildCaptain)) {
      this.selectedBuildCaptain = idleOfficers[0]?.id ?? '';
    }
    const buildPrice = getFleetBuildPrice(this.selectedBuildBlueprint, this.selectedBuildMaterial);

    if (!st.fleet.some((s) => s.id === this.selectedRefitShipId)) {
      this.selectedRefitShipId = st.flagshipId;
    }
    const targetShip = st.fleet.find((s) => s.id === this.selectedRefitShipId) ?? st.fleet[0]!;
    const draft = this.getCurrentRefitDraft(targetShip.id, st, portId);
    const limits = getShipRefitLimits(targetShip.blueprintId, getPortDevelopment(st, portId).industry);
    const usedVol = getRefitVolume(draft);
    const cargoPct = Math.round((draft.cargoHold / limits.volume) * 100);
    const gunPct = Math.round(((draft.gunSlots * 4) / limits.volume) * 100);
    const crewPct = Math.max(0, Math.round((draft.crewBerths / limits.volume) * 100));

    return `${this.renderPortDevelopmentStrip(st, portId)}${this.renderFleetSlotsBar(st)}
      <div class="wf-meta">
        <span>金币：<b>${st.gold}</b></span>
        <span>旗舰：<b>${SHIP_SPECS[st.ship.kind].zh}</b></span>
        <span>船体：<b>${st.ship.hull}/${st.ship.maxHull}</b></span>
        <span>旗舰舱容：<b>${usedHold(st.ship)}/${cap}</b></span>
        <span>最大炮口：<b>${yardOpts?.maxGunCaliber ?? 6} 磅炮</b></span>
      </div>
      <div class="wf-box">
        <div class="wf-row" style="margin-bottom:8px">
          <button type="button" data-act="repair" data-qty="10">修补旗舰 +10 (-120金)</button>
          <button type="button" data-act="repair" data-qty="all">旗舰修满</button>
          <button type="button" class="primary" data-act="upgrade-hold" ${holdCost === null ? 'disabled' : ''}>
            ${holdCost === null ? '旗舰旧型改装上限' : `旗舰扩舱 +20 (-${holdCost}金)`}
          </button>
        </div>
        <div class="wf-row">
          <span>换购旗舰（旧船折价 ${tradeIn} 金）：</span>
          ${st.ship.kind === 'caravel' ? '<span class="wf-badge wf-badge-ok">卡拉维尔</span>' : `<button type="button" data-act="buy-ship" data-kind="caravel">换购卡拉维尔 (-${caravelCost}金)</button>`}
          ${st.ship.kind === 'carrack' ? '<span class="wf-badge wf-badge-ok">卡拉克</span>' : `<button type="button" data-act="buy-ship" data-kind="carrack">换购卡拉克 (-${carrackCost}金)</button>`}
        </div>
      </div>
      <div class="wf-box">
        <div style="margin-bottom:6px"><b>新建僚舰编入舰队（工业度解锁船型与船材）</b></div>
        <div class="wf-row">
          <select data-select-role="build-blueprint">${bpList.map((b) => `<option value="${b}" ${b === this.selectedBuildBlueprint ? 'selected' : ''}>${BLUEPRINT_ZH[b]}</option>`).join('')}</select>
          <select data-select-role="build-material">${matList.map((m) => `<option value="${m}" ${m === this.selectedBuildMaterial ? 'selected' : ''}>${MATERIAL_ZH[m]}</option>`).join('')}</select>
          <select data-select-role="build-captain">${idleOfficers.length ? idleOfficers.map((o) => `<option value="${o.id}" ${o.id === this.selectedBuildCaptain ? 'selected' : ''}>船长：${escHtml(o.zh)}</option>`).join('') : '<option value="">无空闲航海士任船长</option>'}</select>
          <button type="button" class="primary" data-act="build-fleet-ship" ${!idleOfficers.length || st.fleet.length >= st.rank ? 'disabled' : ''}>建造并入编 (-${buildPrice}金)</button>
        </div>
      </div>
      <div class="wf-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <span><b>三向容积改舱</b> · 总容积：<b>${usedVol}/${limits.volume}</b></span>
          <select data-select-role="refit-ship">${st.fleet.map((s) => `<option value="${escHtml(s.id)}" ${s.id === targetShip.id ? 'selected' : ''}>${escHtml(s.name)}</option>`).join('')}</select>
        </div>
        <div class="qmx-refit-bar" title="米金:货舱 | 铁灰:火炮位(×4) | 钴蓝:水手铺位">
          <div style="width:${cargoPct}%;background:#C9A24C"></div>
          <div style="width:${gunPct}%;background:#5A626A"></div>
          <div style="width:${crewPct}%;background:#1E4492"></div>
        </div>
        <div class="wf-row" style="justify-content:space-between;font-size:12px">
          <span>货舱 <b>${draft.cargoHold}</b> <button type="button" data-act="refit-adj" data-ship-id="${escHtml(targetShip.id)}" data-axis="cargoHold" data-delta="-10">-10</button> <button type="button" data-act="refit-adj" data-ship-id="${escHtml(targetShip.id)}" data-axis="cargoHold" data-delta="10">+10</button></span>
          <span>火炮 <b>${draft.gunSlots}</b> 门 <button type="button" data-act="refit-adj" data-ship-id="${escHtml(targetShip.id)}" data-axis="gunSlots" data-delta="-1">-1</button> <button type="button" data-act="refit-adj" data-ship-id="${escHtml(targetShip.id)}" data-axis="gunSlots" data-delta="1">+1</button></span>
          <span>水手铺位 <b>${draft.crewBerths}</b> <button type="button" data-act="refit-adj" data-ship-id="${escHtml(targetShip.id)}" data-axis="crewBerths" data-delta="-5">-5</button> <button type="button" data-act="refit-adj" data-ship-id="${escHtml(targetShip.id)}" data-axis="crewBerths" data-delta="5">+5</button></span>
          <button type="button" class="primary" data-act="refit-apply" data-ship-id="${escHtml(targetShip.id)}">应用改舱</button>
        </div>
      </div>`;
  }

  private renderTavernModal(st: PlayState, portId: string): string {
    const m = PORT_MARKETS[portId];
    const tips = m ? `本港「${m.supplies.map((id) => GOODS_BY_ID.get(id)?.zh ?? id).join('、')}」产量丰裕，运往需求港大有可图。` : '';
    const day = this.host.getCurrentDay();
    const seaRumors = getActiveSeaTradeRumors(st, day);

    const localOfficers: Array<{ id: string; zh: string; role: OfficerRole; skills: OfficerState['skills']; salary: number }> = [];
    for (const [id, def] of Object.entries(CORE_OFFICERS) as [CoreOfficerId, (typeof CORE_OFFICERS)[CoreOfficerId]][]) {
      if (def.originPort === portId) localOfficers.push({ id, zh: def.zh, role: def.recommendedRole, skills: def.skills, salary: def.monthlySalary });
    }
    if (st.rank === 8 && portId === st.homePortId) {
      localOfficers.push({
        id: DUKE_CAPTAIN_ID,
        zh: '莱昂诺尔',
        role: 'captain',
        skills: { sailing: 44, commerce: 33, combat: 27, lore: 19 },
        salary: 45,
      });
    }

    const officerCards = localOfficers
      .map((o) => {
        const hired = Object.hasOwn(st.officers, o.id);
        return `<div class="qmx-officer-card">
          ${renderPortraitCardHtml(o.id, o.zh, 76)}
          ${renderOfficerSpriteBadgeHtml(o.id, o.zh, 44)}
          <div style="flex:1">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <b>${escHtml(o.zh)}</b>（推荐岗位：${ROLE_ZH[o.role]} · 月俸 ${o.salary} 金）
              ${hired ? '<span class="wf-badge wf-badge-sup">已入队</span>' : `<button type="button" class="primary" data-act="recruit" data-id="${escHtml(o.id)}">邀请入队</button>`}
            </div>
            <div style="font-size:12px;margin-top:6px;opacity:.9">航海 ${o.skills.sailing} · 贸易 ${o.skills.commerce} · 战斗 ${o.skills.combat} · 学识 ${o.skills.lore}</div>
          </div>
        </div>`;
      })
      .join('');

    const progress = this.host.getPuzzleProgress?.();
    const localPuzzles = LAYTON_PUZZLES.filter((p) => p.locationPortId === portId);
    const puzzleSection = localPuzzles.length
      ? `<div class="wf-box"><div style="margin-bottom:6px"><b>酒馆巧思谜题席（《雷顿》风航海脑筋急转弯）</b></div>
        ${localPuzzles
          .map((p) => {
            const solved = progress?.solvedPuzzleIds.includes(p.id) ?? false;
            return `<div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px">
              <span>${escHtml(p.title)} ${solved ? '<span class="wf-badge wf-badge-sup">已解开</span>' : ''}</span>
              <button type="button" class="${solved ? '' : 'primary'}" data-act="open-layton" data-id="${escHtml(p.id)}">${solved ? '重温谜题' : '挑战谜题'}</button>
            </div>`;
          })
          .join('')}</div>`
      : '';

    const seaRumorHtml = seaRumors.length
      ? `<div style="margin-top:8px;padding-top:6px;border-top:1px dashed #C8B388;font-size:12px"><b>近期海上商船情报：</b>${seaRumors.map((r) => `${PORT_ZH[r.portId] ?? r.portId}·${GOODS_BY_ID.get(r.goodId)?.zh ?? r.goodId} (${r.rumorZh})`).join('；')}</div>`
      : '';

    return `<div class="wf-meta">
        <span>金币：<b>${st.gold}</b></span>
        <span>水手：<b>${st.ship.crew}/${st.ship.maxCrew}</b>（最低 ${st.ship.minCrew} · ${PROVISION_TUNING.CREW_HIRE_COST} 金/人）</span>
      </div>
      <div class="wf-box">
        <div class="wf-row">
          <button type="button" data-act="hire" data-qty="1">招募 +1 (-35金)</button>
          <button type="button" data-act="hire" data-qty="5">招募 +5 (-175金)</button>
          <button type="button" data-act="dismiss" data-qty="1">遣散 -1</button>
          <button type="button" class="primary" data-act="rumor">请水手喝酒探消息 (-20金)</button>
        </div>
        ${this.tavernRumorText ? `<p style="margin:10px 0 0;color:#6e2418"><b>酒馆传闻：</b>${this.tavernRumorText}</p>` : `<p style="margin:10px 0 0;opacity:.85">${tips}</p>`}
        ${seaRumorHtml}
      </div>
      ${officerCards}
      ${puzzleSection}`;
  }

  private renderPalaceModal(st: PlayState, portId: string): string {
    const capInfo = evaluateRankAndFleetCap(st);
    const dev = getPortDevelopment(st, portId);
    const hasPermit = st.permits.includes(portId);
    const journal = this.host.getJournal?.() ?? createJournal();
    const solvedDebates = this.host.getPuzzleProgress?.().solvedDebateCaseIds ?? [];
    const visits = st.visitedPorts.map((p) => PORT_ZH[p] ?? p).join('、');

    const blockersHtml = capInfo.nextTier
      ? capInfo.blockers.length
        ? `<ul style="margin:6px 0;padding-left:18px">${capInfo.blockers
            .map((b) => `<li>${BLOCKER_ZH[b.id] ?? b.id}：<b>${b.current}</b> / ${b.required}</li>`)
            .join('')}</ul>`
        : `<p style="color:#245724;font-weight:700;margin:6px 0">已全部满足晋升至「${RANK_ZH[capInfo.nextTier]}」条件！</p>`
      : '<p style="margin:6px 0">已位极公爵，可编组满编 8 艘远洋舰队。</p>';

    const debateCasesHtml = DEBATE_CASES.filter((c) => c.portIds.includes(portId as never))
      .map((c) => {
        const ready = hasAllClues(journal, c.requiredClueIds);
        const solved = solvedDebates.includes(c.id);
        return `<div class="wf-box wf-box-clue">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <span><b>公堂对质 · 《${escHtml(c.zh)}》</b>（${c.requiredClueIds.filter((id) => hasClue(journal, id)).length}/${c.requiredClueIds.length} 证据已齐）</span>
            ${solved
              ? '<span class="wf-badge wf-badge-sup">已洗清冤屈</span>'
              : `<button type="button" class="primary" data-act="open-debate" data-id="${escHtml(c.id)}">${ready ? '升堂对质！' : '进入公堂查看前置线索'}</button>`}
          </div>
          <div style="font-size:12px;margin-top:4px;opacity:.9">${escHtml(c.synopsis)}</div>
        </div>`;
      })
      .join('');

    return `${this.renderPortDevelopmentStrip(st, portId)}
      <div class="wf-box">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <span>当前爵位：<b>${RANK_ZH[st.rank]}</b>（舰队编制上限 ${st.rank} 艘）</span>
          <div class="wf-row">
            ${capInfo.nextTier ? `<button type="button" class="primary" data-act="promote-rank" ${capInfo.blockers.length ? 'disabled' : ''}>授爵晋升 → ${RANK_ZH[capInfo.nextTier]}</button>` : ''}
            <button type="button" data-act="issue-permit" ${hasPermit || dev.trust < 80 ? 'disabled' : ''}>
              ${hasPermit ? '已持本港免税状' : '申领免税特许状 (需信任≥80)'}
            </button>
            ${!st.convoyCharter ? `<button type="button" data-act="unlock-convoy">解锁托管商路特许</button>` : '<span class="wf-badge wf-badge-sup">托管商路已特许</span>'}
          </div>
        </div>
        ${blockersHtml}
      </div>
      <div class="wf-box">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <span>当前海战/单挑/逃生双难度：<b>${st.difficulty === 'captain' ? '船长荣耀（窄帧高爆·1.5×战利赏金）' : '航海家（宽帧容错·标准收益）'}</b></span>
          <button type="button" data-act="toggle-difficulty">切换双难度</button>
        </div>
      </div>
      ${debateCasesHtml}
      <div class="wf-box">
        <div><b>王室与总督航图档案</b></div>
        <p style="margin:6px 0 0">已入港正式口岸（${st.visitedPorts.length}/${Object.keys(PORT_MARKETS).length}）：${visits}</p>
      </div>`;
  }

  private renderModal(): void {
    if (!this.openModal) {
      this.modalBackdrop.style.display = 'none';
      return;
    }
    this.modalBackdrop.style.display = 'flex';
    const st = this.host.getPlayState();
    const portId = this.host.getPortId();
    const day = this.host.getCurrentDay();
    const space = freeHold(st.ship);
    const cap = shipCapacity(st.ship);

    if (this.openModal.kind === 'logbook') {
      this.renderLogbookModal(this.openModal.tab, st, cap);
      return;
    }

    const { facility, buildingName } = this.openModal;
    const clueStrip = this.renderInvestigationBanner(portId, facility);
    let body = '';

    if (facility === 'market') {
      body = this.renderMarketModal(st, portId, day, space, cap);
    } else if (facility === 'harbor') {
      const prov = getProvisionSummary(st.ship.food, st.ship.water, st.ship.crew, st.rationRate);
      body = `<div class="wf-meta">
          <span>当前金币：<b>${st.gold}</b></span>
          <span>空余舱位：<b>${space}/${cap}</b></span>
          <span>日消耗：<b>${prov.dailyConsumption}</b>（可航 <b>${prov.daysRemaining ?? '—'}</b> 天）</span>
          <span>船员健康 <b>${Math.round(st.crewHealth)}%</b> · 士气 <b>${Math.round(st.morale)}%</b></span>
        </div>
        <div class="wf-box">
          <div style="margin-bottom:6px"><b>口粮配给率调整</b>（影响健康、士气与消耗速度）</div>
          <div class="wf-row">${RATION_RATES.map((r) => `<button type="button" class="${st.rationRate === r ? 'primary' : ''}" data-act="ration" data-rate="${r}">${Math.round(r * 100)}%</button>`).join('')}</div>
        </div>
        <div class="wf-box">
          <div style="margin-bottom:8px"><b>粮食</b>（${PROVISION_TUNING.FOOD_PRICE} 金/份）· 现存：<b>${st.ship.food}</b></div>
          <div class="wf-row">
            <button type="button" data-act="sup" data-food="5" data-water="0">+5 粮食 (-${5 * PROVISION_TUNING.FOOD_PRICE}金)</button>
            <button type="button" data-act="sup" data-food="20" data-water="0">+20 粮食 (-${20 * PROVISION_TUNING.FOOD_PRICE}金)</button>
          </div>
        </div>
        <div class="wf-box">
          <div style="margin-bottom:8px"><b>淡水</b>（${PROVISION_TUNING.WATER_PRICE} 金/桶）· 现存：<b>${st.ship.water}</b></div>
          <div class="wf-row">
            <button type="button" data-act="sup" data-food="0" data-water="5">+5 淡水 (-${5 * PROVISION_TUNING.WATER_PRICE}金)</button>
            <button type="button" data-act="sup" data-food="0" data-water="20">+20 淡水 (-${20 * PROVISION_TUNING.WATER_PRICE}金)</button>
          </div>
        </div>
        <div class="wf-row">
          <button type="button" class="primary" data-act="sup-20d">按当前配给补足 20 天水粮</button>
          ${this.host.onDepartRequest ? '<button type="button" data-act="depart">前往登船出航</button>' : ''}
        </div>`;
    } else if (facility === 'tavern') {
      body = this.renderTavernModal(st, portId);
    } else if (facility === 'shipyard') {
      body = this.renderShipyardModal(st, portId, cap);
    } else if (facility === 'guild') {
      const unreported = Object.entries(st.discoveries).filter(([, v]) => !v.reported);
      const discHtml = unreported.length
        ? unreported.map(([id]) => `<li>${DISCOVERIES_BY_ID.get(id)?.zh ?? id}（赏金 ${DISCOVERIES_BY_ID.get(id)?.gold ?? 0} 金）</li>`).join('')
        : '<li>暂无未回报的新发现物（向未探海域航行或靠近遗迹海峡即可自动记录）。</li>';
      const commHtml = COMMISSIONS.map((c) => {
        const rec = st.commissions[c.id];
        const done = isCommissionComplete(st, c.id);
        let actionBtn = `<button type="button" data-act="comm-accept" data-id="${c.id}">承接委托</button>`;
        if (rec?.claimed) actionBtn = '<span class="wf-badge wf-badge-ok">已结清</span>';
        else if (done) actionBtn = `<button type="button" class="primary" data-act="comm-claim" data-id="${c.id}">领取 ${c.rewardGold} 金</button>`;
        else if (rec?.accepted) actionBtn = '<span class="wf-badge wf-badge-ok">进行中</span>';
        return `<div class="wf-box"><div style="display:flex;justify-content:space-between;align-items:center"><b>${c.zh}</b>${actionBtn}</div><div style="font-size:12px;opacity:.85;margin-top:4px">${c.desc}</div></div>`;
      }).join('');
      const expDone = this.host.getPuzzleProgress?.().clearedExpeditionIds ?? [];
      const expHtml = EXPEDITIONS.map((lvl) => `<div class="wf-box wf-box-clue">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <span><b>2D 遗迹勘探 · 《${escHtml(lvl.zh)}》</b>（${PORT_ZH[lvl.nearPortId] ?? lvl.nearPortId}近海）${expDone.includes(lvl.id) ? '<span class="wf-badge wf-badge-sup">已通关</span>' : ''}</span>
          <button type="button" class="primary" data-act="open-expedition" data-id="${escHtml(lvl.id)}">下潜古遗迹关卡</button>
        </div>
        <div style="font-size:12px;margin-top:4px;opacity:.9">${escHtml(lvl.synopsis)}</div>
      </div>`).join('');
      body = `<div class="wf-meta"><span>金币：<b>${st.gold}</b></span><span>冒险名声：<b>${st.fame.adventure}</b></span><span>贸易名声：<b>${st.fame.trade}</b></span></div>
        <div class="wf-box">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <b>公会战术演武场（直连半即时战斗 + 双难度 QTE）</b>
            <div class="wf-row">
              <button type="button" class="primary" data-act="combat-demo" data-mode="naval">半即时海战演练</button>
              <button type="button" data-act="combat-demo" data-mode="duel">船长单挑演练</button>
            </div>
          </div>
        </div>
        <div class="wf-box">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <b>发现物上报领赏（${unreported.length} 项待回报）</b>
            <button type="button" class="primary" data-act="report-disc" ${unreported.length === 0 ? 'disabled' : ''}>全部上报领赏</button>
          </div>
          <ul style="margin:6px 0 0;padding-left:18px">${discHtml}</ul>
        </div>
        ${expHtml}
        ${commHtml}`;
    } else if (facility === 'inn') {
      body = `<div class="wf-meta"><span>当前时间：<b>${this.host.getClockText()}</b>（${PERIOD_ZH[this.host.getDayPeriod?.() ?? 'day']}）</span></div>
        <div class="wf-box">
          <p style="margin:0 0 10px">在旅馆歇宿可休整到次日任意时段，配合昼夜时段触发港内线索取证，市场物价也会每日缓步回稳。</p>
          <div class="wf-row">
            <button type="button" data-act="rest" data-time="dawn">歇宿至次日 黎明</button>
            <button type="button" class="primary" data-act="rest" data-time="day">歇宿至次日 白昼</button>
            <button type="button" data-act="rest" data-time="dusk">歇宿至次日 黄昏</button>
            <button type="button" data-act="rest" data-time="night">歇宿至次日 夜晚</button>
          </div>
        </div>`;
    } else if (facility === 'bank') {
      const credit = getBankCreditLimit(st, portId);
      const availLoan = Math.max(0, credit - st.loanGold);
      body = `<div class="wf-meta">
          <span>随身金币：<b>${st.gold}</b></span>
          <span>钱庄存款（月息 +${MONTHLY_TUNING.depositInterestPercent}%）：<b>${st.bankGold}</b></span>
          <span>授信上限：<b>${credit}</b> · 现有贷款（月息 ${MONTHLY_TUNING.loanInterestPercent}%）：<b>${st.loanGold}</b></span>
        </div>
        <div class="wf-box"><div class="wf-row">
          <button type="button" data-act="bank-dep" data-qty="500">存入 500 金</button>
          <button type="button" data-act="bank-dep" data-qty="all">全数存入</button>
          <button type="button" data-act="bank-wdr" data-qty="500">取出 500 金</button>
          <button type="button" class="primary" data-act="bank-wdr" data-qty="all">全数取出</button>
        </div></div>
        <div class="wf-box"><div class="wf-row">
          <button type="button" data-act="bank-borrow" data-qty="300" ${availLoan < 300 ? 'disabled' : ''}>贷款 300 金</button>
          <button type="button" data-act="bank-borrow" data-qty="1000" ${availLoan < 1000 ? 'disabled' : ''}>贷款 1000 金</button>
          <button type="button" data-act="bank-repay" data-qty="300" ${st.loanGold <= 0 ? 'disabled' : ''}>还贷 300 金</button>
          <button type="button" class="primary" data-act="bank-repay" data-qty="all" ${st.loanGold <= 0 ? 'disabled' : ''}>清偿全部贷款</button>
        </div></div>`;
    } else if (facility === 'temple') {
      body = `<div class="wf-box"><p style="margin:0 0 10px">钟声敲响，修道院的烛台映照着海员们祈愿平安归航的誓词。</p>
        <button type="button" class="primary" data-act="donate">捐献香火钱 (-50 金 · 冒险名声 +2)</button></div>`;
    } else if (facility === 'palace') {
      body = this.renderPalaceModal(st, portId);
    } else if (facility === 'landmark') {
      body = `<div class="wf-box"><p style="margin:0">港口地标石碑与城门水井静立于日光海风之中，留心昼夜变化与随身手账上的方位残片。</p></div>`;
    } else {
      const m = PORT_MARKETS[portId];
      body = `<div class="wf-box"><p style="margin:0">店主擦拭着黄铜罗盘与海图仪：“若想批量采购货品，请移步本港的<b>${m?.zh ?? '交易所'}</b>；需要水粮请去港务所。”</p></div>`;
    }

    this.modalCard.innerHTML = `<div class="wf-modal-head"><h2>${escHtml(buildingName)}</h2><button type="button" data-act="close">关闭 [Esc]</button></div>${clueStrip}${body}`;
  }

  private renderLogbookModal(tab: LogbookTab, st: PlayState, cap: number): void {
    const prov = getProvisionSummary(st.ship.food, st.ship.water, st.ship.crew, st.rationRate);
    let content = '';

    if (tab === 'fleet') {
      const idleCaptains = Object.values(st.officers).filter((o) => o.assignedShipId === null && o.assignedRole === null);
      const fleetRows = st.fleet
        .map((ship) => {
          const capName = ship.captainId === st.playerProfile.id ? st.playerProfile.zh : st.officers[ship.captainId]?.zh ?? ship.captainId;
          const isFlag = ship.id === st.flagshipId;
          const onConvoy = st.autonomousConvoys.some((c) => c.shipId === ship.id);
          return `<tr>
            <td><b>${escHtml(ship.name)}</b> ${isFlag ? '<span class="wf-badge wf-badge-ok">旗舰</span>' : ''} ${onConvoy ? '<span class="wf-badge wf-badge-sup">商路托管</span>' : ''}</td>
            <td>${BLUEPRINT_ZH[ship.blueprintId]} · ${MATERIAL_ZH[ship.materialId]}</td>
            <td>${escHtml(capName)}</td>
            <td>${ship.hull}/${ship.maxHull}</td>
            <td>${ship.crew}/${ship.maxCrew} · 炮${ship.refit.gunSlots}</td>
            <td>
              ${!isFlag && !onConvoy && idleCaptains.length
                ? `<select data-select-role="assign-ship-captain" data-ship-id="${escHtml(ship.id)}">
                    <option value="">更换船长</option>
                    ${idleCaptains.map((o) => `<option value="${escHtml(o.id)}">${escHtml(o.zh)}</option>`).join('')}
                  </select>`
                : ''}
              ${!isFlag && !onConvoy ? `<button type="button" data-act="retire-ship" data-ship-id="${escHtml(ship.id)}">退役</button>` : ''}
            </td>
          </tr>`;
        })
        .join('');

      const eligibleConvoys = st.fleet.filter(
        (s) => s.id !== st.flagshipId && !st.autonomousConvoys.some((c) => c.shipId === s.id),
      );
      if (!eligibleConvoys.some((s) => s.id === this.convoyShipId)) this.convoyShipId = eligibleConvoys[0]?.id ?? '';
      const otherPorts = Object.keys(PORT_ZH).filter((id) => id !== st.currentPortId);
      if (!otherPorts.includes(this.convoyDestPortId)) this.convoyDestPortId = otherPorts[0] ?? 'lisbon';

      const convoyBox = `<div class="wf-box">
        <div style="margin-bottom:6px"><b>副官托管远洋商队</b>（伯爵且已取得总督特许 · 两港商业度 ≥ 250）</div>
        ${st.autonomousConvoys.length
          ? `<div style="margin-bottom:6px">${st.autonomousConvoys
              .map(
                (c) => `<div style="display:flex;justify-content:space-between;margin-bottom:4px">
                  <span>舰只 ${escHtml(c.shipId)}：${PORT_ZH[c.originPort] ?? c.originPort} ↔ ${PORT_ZH[c.destinationPort] ?? c.destinationPort}</span>
                  <button type="button" data-act="convoy-cancel" data-ship-id="${escHtml(c.shipId)}">召回舰队</button>
                </div>`,
              )
              .join('')}</div>`
          : ''}
        <div class="wf-row">
          <select data-select-role="convoy-ship">${eligibleConvoys.length ? eligibleConvoys.map((s) => `<option value="${escHtml(s.id)}" ${s.id === this.convoyShipId ? 'selected' : ''}>${escHtml(s.name)}</option>`).join('') : '<option value="">无空闲僚舰</option>'}</select>
          <span>→</span>
          <select data-select-role="convoy-dest">${otherPorts.map((pid) => `<option value="${pid}" ${pid === this.convoyDestPortId ? 'selected' : ''}>${PORT_ZH[pid]}</option>`).join('')}</select>
          <button type="button" class="primary" data-act="convoy-dispatch" ${st.rank < 6 || !st.convoyCharter || !eligibleConvoys.length ? 'disabled' : ''}>派出托管商路</button>
        </div>
      </div>`;

      const combatRating = computeFleetCombatRating(st);
      const cargoRows = Object.entries(st.ship.cargo)
        .filter(([, q]) => q > 0)
        .map(([id, q]) => `<tr><td>${GOODS_BY_ID.get(id)?.zh ?? id}</td><td>${q} 单位</td></tr>`)
        .join('');
      content = `${this.renderFleetSlotsBar(st)}
        <div class="wf-meta">
          <span>旗舰：<b>${SHIP_SPECS[st.ship.kind].zh}</b></span>
          <span>金币：<b>${st.gold}</b>（钱庄 ${st.bankGold}）</span>
          <span>水手：<b>${st.ship.crew}/${st.ship.maxCrew}</b></span>
          <span>水粮 ${st.ship.food}/${st.ship.water}（可航 ${prov.daysRemaining ?? '—'} 天）</span>
          <span>旗舰载重 ${usedHold(st.ship)}/${cap}</span>
          <span>舰队战力 <b>${combatRating.rating}</b>（炮${combatRating.totalGuns} · 船体${combatRating.totalHull}）</span>
        </div>
        <div class="wf-box"><table class="wf-table"><thead><tr><th>舰名</th><th>船型/材</th><th>船长</th><th>耐久</th><th>编制</th><th>调遣</th></tr></thead><tbody>${fleetRows}</tbody></table></div>
        ${convoyBox}
        <div class="wf-box">
          <b>旗舰货舱清单</b>
          <table class="wf-table"><thead><tr><th>货品名称</th><th>数量</th></tr></thead>
          <tbody>${cargoRows || '<tr><td colspan="2">当前货舱尚未装载贸易货物</td></tr>'}</tbody></table>
        </div>`;
    } else if (tab === 'officers') {
      const allOfficers: OfficerState[] = [st.playerProfile, ...Object.values(st.officers)];
      const roles: OfficerRole[] = ['first-mate', 'navigator', 'accountant', 'surgeon', 'gunner', 'scholar'];
      const postOptionsHtml = (o: OfficerState) => {
        if (o.id === st.playerProfile.id || o.assignedRole === 'captain') {
          return `<span class="wf-badge wf-badge-ok">任职 ${escHtml(o.assignedShipId ?? '')} 船长</span>`;
        }
        const cur = o.assignedShipId && o.assignedRole ? `${o.assignedShipId}:${o.assignedRole}` : ':';
        const opts = [
          `<option value=":" ${cur === ':' ? 'selected' : ''}>待命（可调任僚舰船长）</option>`,
          ...st.fleet.flatMap((ship) =>
            roles.map((r) => {
              const val = `${ship.id}:${r}`;
              return `<option value="${escHtml(val)}" ${cur === val ? 'selected' : ''}>${escHtml(ship.name)} · ${ROLE_ZH[r]}</option>`;
            }),
          ),
        ];
        return `<select data-select-role="assign-post" data-officer-id="${escHtml(o.id)}">${opts.join('')}</select>`;
      };

      content = allOfficers
        .map((o) => {
          const sk = getEffectiveSkills(o);
          const equipSelectors = (['weapon', 'armor', 'instrument'] as EquipmentSlot[])
            .map((slot) => {
              const cur = o.equipment[slot] ?? '';
              const items = (Object.keys(OFFICER_EQUIPMENT) as EquipmentId[]).filter((id) => OFFICER_EQUIPMENT[id].slot === slot);
              return `<label style="font-size:11.5px">${EQUIPMENT_SLOT_ZH[slot]}：
                <select data-select-role="equip-item" data-officer-id="${escHtml(o.id)}" data-slot="${slot}">
                  <option value="">无装备</option>
                  ${items.map((id) => `<option value="${id}" ${cur === id ? 'selected' : ''}>${EQUIPMENT_ZH[id] ?? id}</option>`).join('')}
                </select></label>`;
            })
            .join('');
          return `<div class="qmx-officer-card">
            ${renderPortraitCardHtml(o.id, o.zh, 84)}
            ${renderOfficerSpriteBadgeHtml(o.id, o.zh, 48)}
            <div style="flex:1">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
                <span><b>${escHtml(o.zh)}</b> · Lv.${o.level}（经验 ${o.xp}） · 忠诚 ${o.loyalty}</span>
                ${postOptionsHtml(o)}
              </div>
              <div style="font-size:12px;margin:6px 0">航海 <b>${sk.sailing}</b> · 贸易 <b>${sk.commerce}</b> · 战斗 <b>${sk.combat}</b> · 学识 <b>${sk.lore}</b></div>
              <div class="wf-row">${equipSelectors}</div>
            </div>
          </div>`;
        })
        .join('');
    } else if (tab === 'journal') {
      const journal = this.host.getJournal?.() ?? createJournal();
      content = `<div class="wf-box wf-box-clue">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <span>已采集手账线索：<b>${journal.clueIds.length}</b> 条 · 三角测绘突破：<b>${journal.revealedTargetIds.length}</b> 处 · 提示币：<b>${journal.hintCoins}</b> 枚</span>
          <button type="button" class="primary" data-act="open-journal">展开对开页航海手账与解谜总览 [K]</button>
        </div>
      </div>`;
    } else if (tab === 'discovery') {
      const foundList = Object.entries(st.discoveries)
        .map(([id, rec]) => {
          const d = DISCOVERIES_BY_ID.get(id);
          return `<div class="wf-box"><b>${d?.zh ?? id}</b> ${rec.reported ? '<span class="wf-badge wf-badge-ok">已回报领赏</span>' : '<span class="wf-badge wf-badge-dem">待回公会领赏</span>'}<div style="font-size:12px;opacity:.85;margin-top:4px">${d?.note ?? ''}</div></div>`;
        })
        .join('');
      const comms = COMMISSIONS.map((c) => {
        const rec = st.commissions[c.id];
        const done = isCommissionComplete(st, c.id);
        const tag = rec?.claimed ? '已结清' : done ? '已达标待领赏' : rec?.accepted ? '进行中' : '未承接';
        return `<li><b>${c.zh}</b> — ${tag}（${c.desc}）</li>`;
      }).join('');
      content = `<div class="wf-box"><b>公会委托</b><ul style="margin:6px 0 0;padding-left:18px">${comms}</ul></div>
        <div><b>已发现地理奇观（${Object.keys(st.discoveries).length}/${DISCOVERIES.length}）</b></div>
        <div style="margin-top:6px">${foundList || '<div class="wf-box">尚未记录任何地理发现物。驶出里斯本外海探索海峡与岬角吧！</div>'}</div>`;
    } else {
      const logs = [...st.log].reverse().map((e) => `<li><span style="opacity:.7">第 ${e.day} 天</span> · ${escHtml(e.text)}</li>`).join('');
      content = `<div class="wf-box"><ul style="margin:0;padding-left:18px">${logs}</ul></div>`;
    }

    this.modalCard.innerHTML = `<div class="wf-modal-head"><h2>舰船、航海士与航海日志</h2><button type="button" data-act="close">关闭 [Esc]</button></div>
      <div class="wf-tabs">
        <button type="button" data-act="tab" data-tab="fleet" class="${tab === 'fleet' ? 'primary' : ''}">舰队编组</button>
        <button type="button" data-act="tab" data-tab="officers" class="${tab === 'officers' ? 'primary' : ''}">航海士</button>
        <button type="button" data-act="tab" data-tab="journal" class="${tab === 'journal' ? 'primary' : ''}">航海手账</button>
        <button type="button" data-act="tab" data-tab="discovery" class="${tab === 'discovery' ? 'primary' : ''}">发现与委托</button>
        <button type="button" data-act="tab" data-tab="log" class="${tab === 'log' ? 'primary' : ''}">航海日志</button>
      </div>
      ${content}`;
  }

  dispose(): void {
    this.root.remove();
  }
}
