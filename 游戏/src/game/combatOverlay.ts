// Full-screen parchment tactical overlays for M-B:
// 1) Semi-real-time 2D naval battle chart + wind/formation/ammo/QTE HUD
// 2) Semi-real-time captain duel with tug-of-war momentum bar & D22 expression cut-ins
import {
  AMMO_TYPES,
  appendReplayStep,
  buildCaptainDuelFromPlayState,
  captainDuelView,
  createDuelReplayLog,
  createNavalReplayLog,
  duelSetupFromBattle,
  navalBattleView,
  replayCaptainDuel,
  replayNavalBattle,
  serializeCaptainDuel,
  serializeNavalBattle,
  stepCaptainDuel,
  stepNavalBattle,
  type AmmoType,
  type CaptainDuelState,
  type DuelCommand,
  type Duelist,
  type DuelMove,
  type DuelOutcome,
  type DuelReplayLog,
  type FormationOrder,
  type NavalBattleOutcome,
  type NavalBattleState,
  type NavalCommand,
  type NavalReplayLog,
  type QteKey,
  type QtePrompt,
  type ScalingTier,
} from '../combat/index.ts';
import { SHIP_BLUEPRINTS, type ShipBlueprintId } from '../play/fleet.ts';
import type { PlayState } from '../play/playerState.ts';
import type { CombatSaveData } from './save.ts';
import { injectUiThemeCss } from './uiStyle.ts';
import {
  escHtml,
  type ExpressionSlot,
  renderExpressionAvatarHtml,
  renderPortraitCardHtml,
  renderQteBarHtml,
  SCALING_TIER_ZH,
} from './uiTheme.ts';

const AMMO_ZH: Record<AmmoType, string> = {
  round: '实心弹 [1]',
  chain: '链弹 [2]',
  grape: '霰弹 [3]',
};

const FORMATION_ZH: Record<FormationOrder, string> = {
  'line-ahead': '战列齐射',
  wolfpack: '狼群包抄',
  'convoy-screen': '护航屏障',
};

const MOVE_ZH: Record<DuelMove, string> = {
  slash: '劈砍 [1]',
  thrust: '突刺 [2]',
  feint: '虚晃 [3]',
  pistol: '火铳 [4]',
};

const INTENT_ZH: Record<string, string> = {
  'slash-high': '上段重劈',
  'thrust-low': '下段突刺',
  feint: '虚晃试探',
  'pistol-draw': '举铳瞄准',
};

export interface NavalSessionOptions {
  playState: PlayState;
  battle: NavalBattleState;
  enemyName: string;
  aiFleetId?: string;
  scalingTier?: ScalingTier;
  enemyDuelist?: Duelist;
  enemyPortraitKey?: string;
  isDemo?: boolean;
  onSnapshotSaved?: (data: CombatSaveData | null) => void;
  onComplete: (
    outcome: NavalBattleOutcome,
    finalState: NavalBattleState,
    prizeAssignments: { prizeId: string; captainId: string; blueprintId?: ShipBlueprintId }[],
  ) => void;
  onCancel?: () => void;
}

export interface DuelSessionOptions {
  playState: PlayState;
  duel: CaptainDuelState;
  enemyPortraitKey?: string;
  isDemo?: boolean;
  onSnapshotSaved?: (data: CombatSaveData | null) => void;
  onComplete: (outcome: DuelOutcome, finalState: CaptainDuelState) => void;
  onCancel?: () => void;
}

type ActiveCombat =
  | {
      kind: 'naval';
      opts: NavalSessionOptions;
      battle: NavalBattleState;
      duel: CaptainDuelState | null;
      replayLog: NavalReplayLog;
      replayCheckText?: string;
      logs: string[];
      perfectFlashUntil: number;
      lastDomMs: number;
      telegraphUntil: number;
    }
  | {
      kind: 'duel';
      opts: DuelSessionOptions;
      duel: CaptainDuelState;
      replayLog: DuelReplayLog;
      replayCheckText?: string;
      playerExpr: ExpressionSlot;
      enemyExpr: ExpressionSlot;
      logs: string[];
      perfectFlashUntil: number;
      lastDomMs: number;
    };

export class CombatOverlay {
  private readonly root: HTMLDivElement;
  private readonly card: HTMLDivElement;
  private session: ActiveCombat | null = null;
  private rafId: number | null = null;
  private lastTickMs = 0;
  private keyListener: (e: KeyboardEvent) => void;

  constructor() {
    injectUiThemeCss();
    this.injectStyles();
    this.root = document.createElement('div');
    this.root.id = 'qmx-combat-overlay';
    this.root.className = 'qmx-combat-backdrop';
    this.root.style.display = 'none';
    this.card = document.createElement('div');
    this.card.className = 'qmx-combat-card';
    this.root.appendChild(this.card);
    document.body.appendChild(this.root);

    this.card.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const btn = target.closest('button');
      if (btn?.dataset.act) {
        this.handleAction(btn.dataset.act, btn.dataset);
        return;
      }
      if (target.tagName === 'CANVAS' && this.session?.kind === 'naval' && !this.session.duel) {
        this.handleCanvasClick(target as HTMLCanvasElement, e as MouseEvent);
      }
    });

    this.keyListener = (e) => this.handleKeyDown(e);
    window.addEventListener('keydown', this.keyListener, true);
  }

  get isOpen(): boolean {
    return this.session !== null;
  }

  get currentKind(): 'naval' | 'duel' | null {
    return this.session ? this.session.kind : null;
  }

  get snapshotBattle(): NavalBattleState | null {
    return this.session?.kind === 'naval' ? this.session.battle : null;
  }

  get snapshotDuel(): CaptainDuelState | null {
    if (!this.session) return null;
    return this.session.kind === 'duel' ? this.session.duel : this.session.duel;
  }

  private injectStyles(): void {
    if (document.getElementById('qmx-combat-css')) return;
    const style = document.createElement('style');
    style.id = 'qmx-combat-css';
    style.textContent = `
      .qmx-combat-backdrop {
        position: fixed; inset: 0; z-index: 45;
        background: rgba(16, 12, 8, 0.72);
        display: flex; align-items: center; justify-content: center; padding: 14px;
      }
      .qmx-combat-card {
        width: min(980px, 96vw); max-height: 92vh; overflow-y: auto;
        background: #F3EAD3; border: 2px solid #5C4630; border-radius: 7px; color: #342314;
        padding: 14px 18px; font: 13px/1.5 "PingFang SC","Noto Sans SC",sans-serif;
        font-variant-numeric: tabular-nums;
        box-shadow: 0 16px 44px rgba(8, 5, 2, 0.65);
      }
      .qmx-combat-card button {
        padding: 4px 10px; border-radius: 3px; border: 1px solid #6b5239; background: #efe4c8;
        color: #362516; font: 12px "PingFang SC","Noto Sans SC",sans-serif; cursor: pointer;
      }
      .qmx-combat-card button:hover:not(:disabled) { background: #e1cfa7; }
      .qmx-combat-card button.primary { background: #8c3424; color: #fbf4e4; border-color: #6b2216; }
      .qmx-combat-card button:disabled { opacity: 0.45; cursor: not-allowed; }
      .qmx-combat-head {
        display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;
        border-bottom: 1.5px solid #bfa980; padding-bottom: 8px; margin-bottom: 10px;
      }
      .qmx-combat-head h2 { margin: 0; font: 700 18px "Songti SC","Noto Serif SC",serif; color: #4C2314; }
      .qmx-naval-layout { display: grid; grid-template-columns: 280px 1fr; gap: 12px; align-items: start; }
      @media (max-width: 820px) { .qmx-naval-layout { grid-template-columns: 1fr; } }
      .qmx-tactical-stage {
        position: relative; border: 2px solid #5C4630; border-radius: 6px; overflow: hidden; background: #DCE6EC;
      }
      .qmx-tactical-stage.paused canvas { filter: sepia(0.18) brightness(0.92); }
      .qmx-pause-ribbon {
        position: absolute; top: 8px; left: 50%; transform: translateX(-50%);
        background: rgba(167, 125, 34, 0.94); color: #FBF4E4; padding: 3px 12px;
        border-radius: 99px; font-size: 12px; font-weight: 700; pointer-events: none;
        box-shadow: 0 2px 8px rgba(0,0,0,0.3);
      }
      .qmx-tug-wrap {
        position: relative; height: 22px; border-radius: 11px; overflow: hidden;
        background: #E6D9B8; border: 2px solid #5C4630; margin: 6px 0 12px;
      }
      .qmx-tug-player { position: absolute; left: 0; top: 0; bottom: 0; background: #1E4492; transition: width .08s linear; }
      .qmx-tug-enemy { position: absolute; right: 0; top: 0; bottom: 0; background: #8C3424; transition: width .08s linear; }
      .qmx-tug-anchor {
        position: absolute; top: 0; bottom: 0; width: 14px; margin-left: -7px;
        background: #C9A24C; border: 1.5px solid #4C2314; border-radius: 4px;
      }
      .qmx-duel-grid { display: grid; grid-template-columns: 1fr 220px 1fr; gap: 12px; align-items: stretch; }
      @media (max-width: 780px) { .qmx-duel-grid { grid-template-columns: 1fr; } }
      .qmx-duel-side {
        background: #F7F3E8; border: 1.5px solid #BFA980; border-radius: 6px; padding: 10px;
      }
      .qmx-log-box {
        margin-top: 8px; padding: 6px 10px; background: rgba(230,217,184,0.55); border: 1px solid #C8B388;
        border-radius: 4px; font-size: 12px; min-height: 46px;
      }
    `;
    document.head.appendChild(style);
  }

  openNavalBattle(opts: NavalSessionOptions): void {
    const tierTxt = opts.scalingTier ? `（${SCALING_TIER_ZH[opts.scalingTier].label}）` : '';
    this.session = {
      kind: 'naval',
      opts,
      battle: opts.battle,
      duel: null,
      replayLog: createNavalReplayLog(opts.battle),
      logs: [`遭遇敌舰队「${opts.enemyName}」${tierTxt}，进入半即时海战！按 Space 可随时战术暂停。`],
      perfectFlashUntil: 0,
      lastDomMs: 0,
      telegraphUntil: 0,
    };
    this.root.style.display = 'flex';
    this.renderStaticFrame();
    this.startLoop();
  }

  openCaptainDuel(opts: DuelSessionOptions): void {
    this.session = {
      kind: 'duel',
      opts,
      duel: opts.duel,
      replayLog: createDuelReplayLog(opts.duel),
      playerExpr: 'neutral',
      enemyExpr: 'neutral',
      logs: [`船长单挑开始：${opts.duel.player.name} VS ${opts.duel.enemy.name}！`],
      perfectFlashUntil: 0,
      lastDomMs: 0,
    };
    this.root.style.display = 'flex';
    this.renderStaticFrame();
    this.startLoop();
  }

  exportCombatSaveData(): CombatSaveData | null {
    const s = this.session;
    if (!s || s.opts.isDemo) return null;
    if (s.kind === 'naval') {
      if (s.battle.phase === 'ended') return null;
      return {
        kind: 'naval',
        snapshot: serializeNavalBattle(s.battle),
        enemyName: s.opts.enemyName,
        aiFleetId: s.opts.aiFleetId,
        scalingTier: s.opts.scalingTier,
        enemyCaptain: s.opts.enemyDuelist,
        enemyPortraitKey: s.opts.enemyPortraitKey,
      };
    }
    if (s.duel.phase === 'ended') return null;
    return {
      kind: 'duel',
      snapshot: serializeCaptainDuel(s.duel),
      enemyName: s.duel.enemy.name,
      enemyPortraitKey: s.opts.enemyPortraitKey,
    };
  }

  verifyReplay(): { ok: boolean; kind: 'naval' | 'duel'; steps: number } | null {
    const s = this.session;
    if (!s) return null;
    if (s.kind === 'naval') {
      const replayed = replayNavalBattle(s.replayLog);
      const ok = replayed.phase === s.battle.phase && Math.abs(replayed.elapsedSec - s.battle.elapsedSec) < 1e-6;
      const steps = s.replayLog.steps.length;
      s.replayCheckText = ok ? `确定性回放一致 · 共 ${steps} 步` : `回放校验偏差 · 共 ${steps} 步`;
      return { ok, kind: 'naval', steps };
    }
    const replayed = replayCaptainDuel(s.replayLog);
    const ok = replayed.phase === s.duel.phase && Math.abs(replayed.elapsedSec - s.duel.elapsedSec) < 1e-6;
    const steps = s.replayLog.steps.length;
    s.replayCheckText = ok ? `确定性回放一致 · 共 ${steps} 步` : `回放校验偏差 · 共 ${steps} 步`;
    return { ok, kind: 'duel', steps };
  }

  /** Step a naval battle deterministically for QA/integration verification while keeping replayLog exact. */
  stepNavalForTest(
    maxSteps = 2400,
    dt = 0.05,
  ): { phase: NavalBattleState['phase']; result: NavalBattleOutcome['result'] | null; steps: number } | null {
    const s = this.session;
    if (!s || s.kind !== 'naval') return null;
    if (s.battle.timeScale === 0) {
      const resumeCmd: NavalCommand = { type: 'timeScale', value: 1 };
      s.battle = stepNavalBattle(s.battle, 0, [resumeCmd]);
      s.replayLog = appendReplayStep(s.replayLog, { dt: 0, commands: [resumeCmd] });
    }
    const flagStart = s.battle.ships.find((sh) => sh.id === s.battle.playerFlagshipId);
    if (flagStart && flagStart.sail !== 'full') {
      const sailCmd: NavalCommand = { type: 'sail', sail: 'full' };
      s.battle = stepNavalBattle(s.battle, 0, [sailCmd]);
      s.replayLog = appendReplayStep(s.replayLog, { dt: 0, commands: [sailCmd] });
    }
    for (let i = 0; i < maxSteps && s.battle.phase !== 'ended' && !s.duel; i++) {
      if (s.battle.activeQte && s.battle.activeQte.prompt.cursor >= s.battle.activeQte.prompt.greenStart) {
        const qteCmd: NavalCommand = { type: 'qteInput', key: s.battle.activeQte.prompt.acceptKeys[0]! };
        s.battle = stepNavalBattle(s.battle, 0, [qteCmd]);
        s.replayLog = appendReplayStep(s.replayLog, { dt: 0, commands: [qteCmd] });
      }
      if (i % 10 === 0) {
        const v = navalBattleView(s.battle);
        if (v.fireSolution) {
          const fireCmd: NavalCommand = { type: 'fireBroadside' };
          s.battle = stepNavalBattle(s.battle, 0, [fireCmd]);
          s.replayLog = appendReplayStep(s.replayLog, { dt: 0, commands: [fireCmd] });
        } else {
          const pFlag = v.ships.find((sh) => sh.id === s.battle.playerFlagshipId);
          const enemy = v.ships.find((sh) => sh.side === 'enemy' && sh.status === 'active');
          if (pFlag && enemy) {
            const dx = enemy.xNm - pFlag.xNm;
            const dz = enemy.zNm - pFlag.zNm;
            const dist = Math.hypot(dx, dz);
            const bearing = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
            const steerCmd: NavalCommand = {
              type: 'steer',
              heading: Math.round(dist < 0.22 ? (bearing + 75) % 360 : bearing),
            };
            s.battle = stepNavalBattle(s.battle, 0, [steerCmd]);
            s.replayLog = appendReplayStep(s.replayLog, { dt: 0, commands: [steerCmd] });
          }
        }
      }
      s.battle = stepNavalBattle(s.battle, dt);
      s.replayLog = appendReplayStep(s.replayLog, { dt });
    }
    this.renderStaticFrame();
    return {
      phase: s.battle.phase,
      result: s.battle.outcome?.result ?? null,
      steps: s.replayLog.steps.length,
    };
  }

  close(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.session = null;
    this.root.style.display = 'none';
    this.card.innerHTML = '';
  }

  dispose(): void {
    this.close();
    window.removeEventListener('keydown', this.keyListener, true);
    this.root.remove();
  }

  private startLoop(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.lastTickMs = performance.now();
    const tick = (now: number) => {
      if (!this.session) return;
      const dt = Math.min(0.05, Math.max(0, (now - this.lastTickMs) / 1000));
      this.lastTickMs = now;
      this.stepSimulation(dt, now);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stepSimulation(dt: number, now: number): void {
    const s = this.session;
    if (!s) return;

    if (s.kind === 'naval' && s.duel) {
      this.stepActiveDuel(s.duel, dt, [], now, (next, logs, flash) => {
        s.duel = next;
        s.logs.push(...logs);
        if (flash) s.perfectFlashUntil = now + 220;
        if (next.phase === 'ended' && next.outcome) {
          const won = next.outcome.won;
          s.logs.push(won ? '接舷白刃战大胜，成功夺船！' : '接舷战失利，人员退回己舰。');
          s.duel = null;
          s.battle = stepNavalBattle(s.battle, 0, [{ type: 'resolveDuel', won }]);
          s.replayLog = appendReplayStep(s.replayLog, { dt: 0, commands: [{ type: 'resolveDuel', won }] });
          this.renderStaticFrame();
          return;
        }
        this.updateDynamicRegions(now);
      });
      return;
    }

    if (s.kind === 'naval') {
      const prevPhase = s.battle.phase;
      const prevQte = !!s.battle.activeQte;
      s.battle = stepNavalBattle(s.battle, dt);
      s.replayLog = appendReplayStep(s.replayLog, { dt });
      for (const ev of s.battle.events) {
        if (ev.type === 'broadside') {
          s.logs.push(`舷侧齐射命中 ${ev.targetId}：船体 -${Math.round(ev.hullDamage)} · 水手 -${ev.crewLoss}${ev.crit ? '（暴击！）' : ''}`);
        } else if (ev.type === 'salvo-telegraph') {
          s.telegraphUntil = now + 1300;
          s.logs.push('⚠ 敌旗舰侧翼炮门开启，准备齐射规避 QTE！');
        } else if (ev.type === 'qte-resolved') {
          if (ev.grade === 'perfect') s.perfectFlashUntil = now + 220;
          s.logs.push(`QTE 判定：${ev.grade === 'perfect' ? '★ 完美命中' : ev.grade === 'good' ? '良好' : '失手'}`);
        } else if (ev.type === 'duel-pending') {
          const setup = duelSetupFromBattle(s.battle);
          const duelEnemy: Duelist = s.opts.enemyDuelist ?? {
            name: `${s.opts.enemyName}船长`,
            swordsmanship: 56,
            agility: 54,
            weapon: 58,
            armor: 'medium',
            crew: Math.round(setup.enemyCrew),
            hasPistol: s.battle.difficulty === 'captain',
          };
          s.duel = buildCaptainDuelFromPlayState(s.opts.playState, duelEnemy, {
            seed: s.battle.seed + Math.floor(s.battle.elapsedSec * 10),
            battle: s.battle,
          });
          s.logs.push('甩钩锁舷成功！双方船长展开甲板单挑决斗！');
          this.renderStaticFrame();
          return;
        } else if (ev.type === 'battle-ended') {
          s.logs.push(ev.result === 'victory' ? '海战全胜！请确认战利品结算。' : '旗舰重创撤出战区。');
        }
      }
      if (s.logs.length > 8) s.logs.splice(0, s.logs.length - 8);
      if (prevPhase !== s.battle.phase || prevQte !== !!s.battle.activeQte) {
        this.renderStaticFrame();
      } else {
        this.updateDynamicRegions(now);
      }
      return;
    }

    if (s.kind === 'duel') {
      this.stepActiveDuel(s.duel, dt, [], now, (next, logs, flash, pExpr, eExpr) => {
        const phaseChanged = s.duel.phase !== next.phase || !!s.duel.activeQte !== !!next.activeQte;
        s.duel = next;
        s.replayLog = appendReplayStep(s.replayLog, { dt });
        if (pExpr) s.playerExpr = pExpr;
        if (eExpr) s.enemyExpr = eExpr;
        s.logs.push(...logs);
        if (s.logs.length > 8) s.logs.splice(0, s.logs.length - 8);
        if (flash) s.perfectFlashUntil = now + 220;
        if (phaseChanged) this.renderStaticFrame();
        else this.updateDynamicRegions(now);
      });
    }
  }

  private stepActiveDuel(
    duel: CaptainDuelState,
    dt: number,
    cmds: readonly DuelCommand[],
    _now: number,
    apply: (
      next: CaptainDuelState,
      logs: string[],
      flash: boolean,
      pExpr?: ExpressionSlot,
      eExpr?: ExpressionSlot,
    ) => void,
  ): void {
    const next = stepCaptainDuel(duel, dt, cmds);
    const logs: string[] = [];
    let flash = false;
    let pExpr: ExpressionSlot | undefined;
    let eExpr: ExpressionSlot | undefined;
    for (const ev of next.events) {
      if (ev.type === 'telegraph') {
        logs.push(`敌将前摇：${INTENT_ZH[ev.intent] ?? ev.intent}${ev.tell === 'hesitant' ? '（虚晃破绽）' : ''}`);
        eExpr = 'determined';
      } else if (ev.type === 'counter-resolved') {
        if (ev.grade === 'perfect') {
          flash = true;
          pExpr = 'determined';
          eExpr = 'surprised';
          logs.push('★ 完美弹反！敌将陷入硬直！');
        } else if (ev.grade === 'good') {
          pExpr = 'determined';
          logs.push('成功格挡/侧闪！');
        } else {
          pExpr = 'worried';
          logs.push('防御失手，受击气势下滑。');
        }
      } else if (ev.type === 'combo-resolved') {
        if (ev.grade === 'perfect') {
          flash = true;
          pExpr = 'determined';
          eExpr = 'worried';
        }
        logs.push(`${MOVE_ZH[ev.move]} 命中：气势 +${Math.round(ev.momentumGain)}${ev.crit ? '（会心！）' : ''}`);
      } else if (ev.type === 'duel-ended') {
        pExpr = ev.winner === 'player' ? 'determined' : 'worried';
        eExpr = ev.winner === 'player' ? 'surprised' : 'determined';
        logs.push(ev.winner === 'player' ? '单挑获胜！' : '单挑落败！');
      }
    }
    apply(next, logs, flash, pExpr, eExpr);
  }

  private sendNavalCommand(cmd: NavalCommand): void {
    const s = this.session;
    if (!s || s.kind !== 'naval' || s.duel) return;
    s.battle = stepNavalBattle(s.battle, 0, [cmd]);
    s.replayLog = appendReplayStep(s.replayLog, { dt: 0, commands: [cmd] });
    this.renderStaticFrame();
  }

  private sendDuelCommand(cmd: DuelCommand): void {
    const s = this.session;
    if (!s) return;
    const now = performance.now();
    if (s.kind === 'duel') {
      this.stepActiveDuel(s.duel, 0, [cmd], now, (next, logs, flash, pExpr, eExpr) => {
        s.duel = next;
        s.replayLog = appendReplayStep(s.replayLog, { dt: 0, commands: [cmd] });
        if (pExpr) s.playerExpr = pExpr;
        if (eExpr) s.enemyExpr = eExpr;
        s.logs.push(...logs);
        if (flash) s.perfectFlashUntil = now + 220;
        this.renderStaticFrame();
      });
    } else if (s.kind === 'naval' && s.duel) {
      this.stepActiveDuel(s.duel, 0, [cmd], now, (next, logs, flash) => {
        s.duel = next;
        s.logs.push(...logs);
        if (flash) s.perfectFlashUntil = now + 220;
        if (next.phase === 'ended' && next.outcome) {
          const won = next.outcome.won;
          s.duel = null;
          s.battle = stepNavalBattle(s.battle, 0, [{ type: 'resolveDuel', won }]);
          s.replayLog = appendReplayStep(s.replayLog, { dt: 0, commands: [{ type: 'resolveDuel', won }] });
        }
        this.renderStaticFrame();
      });
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (!this.session) return;
    const k = e.key;
    if (k === 'Escape' && this.session.opts.isDemo) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const cb = this.session.opts.onCancel;
      this.close();
      cb?.();
      return;
    }

    const activeDuel = this.session.kind === 'duel' ? this.session.duel : this.session.duel;
    if (activeDuel) {
      if (k === 'p' || k === 'P') {
        e.preventDefault();
        this.sendDuelCommand({ type: 'timeScale', value: activeDuel.timeScale === 0 ? 1 : 0 });
        return;
      }
      if (activeDuel.activeQte) {
        const mapped = mapKeyToQteKey(k);
        if (mapped) {
          e.preventDefault();
          e.stopImmediatePropagation();
          this.sendDuelCommand({ type: 'qteInput', key: mapped });
        }
        return;
      }
      if (k === '1') this.sendDuelCommand({ type: 'attack', move: 'slash' });
      else if (k === '2') this.sendDuelCommand({ type: 'attack', move: 'thrust' });
      else if (k === '3') this.sendDuelCommand({ type: 'attack', move: 'feint' });
      else if (k === '4') this.sendDuelCommand({ type: 'attack', move: 'pistol' });
      return;
    }

    if (this.session.kind !== 'naval') return;
    const b = this.session.battle;
    if (k === ' ' && !b.activeQte) {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.sendNavalCommand({ type: 'timeScale', value: b.timeScale === 0 ? 1 : 0 });
      return;
    }
    if (b.activeQte) {
      const mapped = mapKeyToQteKey(k);
      if (mapped) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.sendNavalCommand({ type: 'qteInput', key: mapped });
      }
      return;
    }
    const flag = b.ships.find((sh) => sh.id === b.playerFlagshipId);
    if (!flag) return;
    if (k === 'a' || k === 'A' || k === 'ArrowLeft') {
      e.preventDefault();
      this.sendNavalCommand({ type: 'steer', heading: (flag.targetHeading - 15 + 360) % 360 });
    } else if (k === 'd' || k === 'D' || k === 'ArrowRight') {
      e.preventDefault();
      this.sendNavalCommand({ type: 'steer', heading: (flag.targetHeading + 15) % 360 });
    } else if (k === 'w' || k === 'W' || k === 'ArrowUp') {
      e.preventDefault();
      this.sendNavalCommand({ type: 'sail', sail: flag.sail === 'furled' ? 'half' : 'full' });
    } else if (k === 's' || k === 'S' || k === 'ArrowDown') {
      e.preventDefault();
      this.sendNavalCommand({ type: 'sail', sail: flag.sail === 'full' ? 'half' : 'furled' });
    } else if (k === '1') {
      this.sendNavalCommand({ type: 'ammo', ammo: 'round' });
    } else if (k === '2') {
      this.sendNavalCommand({ type: 'ammo', ammo: 'chain' });
    } else if (k === '3') {
      this.sendNavalCommand({ type: 'ammo', ammo: 'grape' });
    } else if (k === 'f' || k === 'F') {
      this.sendNavalCommand({ type: 'fireBroadside' });
    } else if (k === 'g' || k === 'G') {
      this.sendNavalCommand({ type: 'grapple' });
    }
  }

  private handleCanvasClick(canvas: HTMLCanvasElement, e: MouseEvent): void {
    const s = this.session;
    if (!s || s.kind !== 'naval') return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 640;
    const y = ((e.clientY - rect.top) / rect.height) * 380;
    const flag = s.battle.ships.find((sh) => sh.id === s.battle.playerFlagshipId);
    if (!flag) return;
    const scalePxPerNm = 260;
    const dxNm = (x - 320) / scalePxPerNm;
    const dzNm = (y - 190) / scalePxPerNm;
    const bearing = ((Math.atan2(dxNm, -dzNm) * 180) / Math.PI + 360) % 360;
    this.sendNavalCommand({ type: 'steer', heading: Math.round(bearing) });
  }

  private handleAction(act: string, data: DOMStringMap): void {
    const s = this.session;
    if (!s) return;

    if (act === 'close-cancel') {
      const cb = s.opts.onCancel;
      this.close();
      cb?.();
      return;
    }

    if (act === 'combat-save') {
      if (s.kind === 'naval' && !s.duel && s.battle.phase !== 'ended' && s.battle.timeScale !== 0) {
        s.battle = stepNavalBattle(s.battle, 0, [{ type: 'timeScale', value: 0 }]);
        s.replayLog = appendReplayStep(s.replayLog, { dt: 0, commands: [{ type: 'timeScale', value: 0 }] });
      } else if (s.kind === 'duel' && s.duel.phase !== 'ended' && s.duel.timeScale !== 0) {
        s.duel = stepCaptainDuel(s.duel, 0, [{ type: 'timeScale', value: 0 }]);
        s.replayLog = appendReplayStep(s.replayLog, { dt: 0, commands: [{ type: 'timeScale', value: 0 }] });
      }
      const snap = this.exportCombatSaveData();
      if (snap) {
        s.opts.onSnapshotSaved?.(snap);
        s.logs.push('已暂存当前战局快照，读档即可续战！');
      } else {
        s.logs.push('演武/已结束战局无需暂存快照。');
      }
      this.renderStaticFrame();
      return;
    }

    if (act === 'combat-replay') {
      const res = this.verifyReplay();
      if (res) {
        s.logs.push(res.ok ? `确定性回放校验通过（共 ${res.steps} 步）。` : `回放校验出现偏差（共 ${res.steps} 步）。`);
      }
      this.renderStaticFrame();
      return;
    }

    if (act === 'qte-key' && data.key) {
      if (s.kind === 'duel' || (s.kind === 'naval' && s.duel)) {
        this.sendDuelCommand({ type: 'qteInput', key: data.key as QteKey });
      } else if (s.kind === 'naval') {
        this.sendNavalCommand({ type: 'qteInput', key: data.key as QteKey });
      }
      return;
    }

    if (s.kind === 'duel') {
      if (act === 'duel-move' && data.move) {
        this.sendDuelCommand({ type: 'attack', move: data.move as DuelMove });
      } else if (act === 'duel-pause') {
        this.sendDuelCommand({ type: 'timeScale', value: s.duel.timeScale === 0 ? 1 : 0 });
      } else if (act === 'duel-finish' && s.duel.outcome) {
        const outcome = s.duel.outcome;
        const finalState = s.duel;
        const onComplete = s.opts.onComplete;
        s.opts.onSnapshotSaved?.(null);
        this.close();
        onComplete(outcome, finalState);
      }
      return;
    }

    if (s.duel) {
      if (act === 'duel-move' && data.move) {
        this.sendDuelCommand({ type: 'attack', move: data.move as DuelMove });
      } else if (act === 'duel-pause') {
        this.sendDuelCommand({ type: 'timeScale', value: s.duel.timeScale === 0 ? 1 : 0 });
      }
      return;
    }

    const flag = s.battle.ships.find((sh) => sh.id === s.battle.playerFlagshipId);
    if (act === 'naval-pause') {
      this.sendNavalCommand({ type: 'timeScale', value: s.battle.timeScale === 0 ? 1 : 0 });
    } else if (act === 'naval-steer' && flag && data.delta) {
      this.sendNavalCommand({ type: 'steer', heading: (flag.targetHeading + Number(data.delta) + 360) % 360 });
    } else if (act === 'naval-sail' && data.sail) {
      this.sendNavalCommand({ type: 'sail', sail: data.sail as 'furled' | 'half' | 'full' });
    } else if (act === 'naval-ammo' && data.ammo) {
      this.sendNavalCommand({ type: 'ammo', ammo: data.ammo as AmmoType });
    } else if (act === 'naval-formation' && data.order) {
      this.sendNavalCommand({ type: 'formation', order: data.order as FormationOrder });
    } else if (act === 'naval-fire') {
      this.sendNavalCommand({ type: 'fireBroadside' });
    } else if (act === 'naval-grapple') {
      this.sendNavalCommand({ type: 'grapple' });
    } else if (act === 'naval-finish' && s.battle.outcome) {
      const outcome = s.battle.outcome;
      const finalState = s.battle;
      const onComplete = s.opts.onComplete;
      const idleOfficers = Object.values(s.opts.playState.officers).filter(
        (o) => o.assignedShipId === null && o.assignedRole === null,
      );
      const assignments: { prizeId: string; captainId: string; blueprintId: ShipBlueprintId }[] = [];
      outcome.capturedEnemyShips.forEach((prize, idx) => {
        const cap = idleOfficers[idx];
        if (!cap) return;
        const bp: ShipBlueprintId = prize.kind === 'carrack' ? 'carrack' : 'caravel';
        assignments.push({ prizeId: prize.id, captainId: cap.id, blueprintId: bp });
      });
      s.opts.onSnapshotSaved?.(null);
      this.close();
      onComplete(outcome, finalState, assignments);
    }
  }

  private renderStaticFrame(): void {
    const s = this.session;
    if (!s) return;
    const now = performance.now();

    if (s.kind === 'duel') {
      this.renderDuelDom(s.duel, s.opts.playState, s.opts.enemyPortraitKey ?? 'corsair', s.playerExpr, s.enemyExpr, s.logs, s.opts.isDemo, now);
      return;
    }
    if (s.duel) {
      this.renderDuelDom(s.duel, s.opts.playState, s.opts.enemyPortraitKey ?? 'corsair', 'determined', 'determined', s.logs, false, now);
      return;
    }

    const v = navalBattleView(s.battle);
    const flag = s.battle.ships.find((sh) => sh.id === s.battle.playerFlagshipId)!;
    const diffPill = s.battle.difficulty === 'captain'
      ? '<span class="qmx-pill-captain">船长荣耀 · 高爆1.5×</span>'
      : '<span class="qmx-pill-voyager">航海家 · 容错加宽</span>';
    const tierInfo = s.opts.scalingTier ? SCALING_TIER_ZH[s.opts.scalingTier] : null;
    const tierPill = tierInfo ? `<span class="wf-badge ${tierInfo.badgeCls}">${escHtml(tierInfo.label)}</span>` : '';
    const paused = v.timeScale === 0;

    let bottomArea = '';
    if (v.phase === 'ended' && v.outcome) {
      const prizes = v.outcome.capturedEnemyShips.length
        ? `俘获敌舰 ${v.outcome.capturedEnemyShips.map((p) => `${SHIP_BLUEPRINTS[p.kind]?.zh ?? p.name}`).join('、')}`
        : '无完整俘船';
      bottomArea = `<div class="wf-box" style="border-color:${v.outcome.result === 'victory' ? '#245724' : '#8C3424'};background:#F7F3E8">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <span><b>${v.outcome.result === 'victory' ? '海战大捷！' : '海战失利'}</b> · 战利金币 +${v.outcome.lootGold} · 声望 +${v.outcome.fameGain} · ${prizes}
            ${s.replayCheckText ? ` <span class="wf-badge wf-badge-sup">${escHtml(s.replayCheckText)}</span>` : ''}
          </span>
          <div class="wf-row">
            <button type="button" data-act="combat-replay">验证回放</button>
            <button type="button" class="primary" data-act="naval-finish">${s.opts.isDemo ? '结束演练返回' : '结算战果'}</button>
          </div>
        </div>
      </div>`;
    } else if (v.activeQte) {
      bottomArea = `<div data-role="qte-slot">${renderQteFromPrompt(v.activeQte.prompt, hookLabel(v.activeQte.hook))}</div>`;
    } else {
      bottomArea = `<div class="wf-box" style="text-align:center;font-size:12px">点击海图或按 A/D 调整舵向 · 驶入舷侧射界按 F 齐射或靠近至 0.08nm 按 G 接舷</div>`;
    }

    this.card.innerHTML = `<div class="qmx-combat-head">
        <h2>半即时海战 · 对阵 ${escHtml(s.opts.enemyName)} ${tierPill} ${diffPill}</h2>
        <div class="wf-row">
          <span data-role="naval-clock">用时 ${v.elapsedSec.toFixed(1)}s · 风自 ${Math.round(v.windFromDeg)}° (${v.windForce}级)</span>
          <button type="button" data-act="naval-pause">${paused ? '▶ 恢复交战 [Space]' : '❚❚ 战术暂停 [Space]'}</button>
          ${!s.opts.isDemo && v.phase !== 'ended' ? '<button type="button" data-act="combat-save">暂存战局</button>' : ''}
          ${s.opts.isDemo ? '<button type="button" data-act="close-cancel">退出试玩 [Esc]</button>' : ''}
        </div>
      </div>
      <div class="qmx-naval-layout">
        <div>
          <div class="wf-box" data-role="naval-stats">${this.renderNavalStatsHtml(s.battle)}</div>
          <div class="wf-box">
            <div style="margin-bottom:5px"><b>阵型指令</b></div>
            <div class="wf-row" style="margin-bottom:8px">
              ${(['line-ahead', 'wolfpack', 'convoy-screen'] as FormationOrder[])
                .map((ord) => `<button type="button" class="${v.formation === ord ? 'primary' : ''}" data-act="naval-formation" data-order="${ord}">${FORMATION_ZH[ord]}</button>`)
                .join('')}
            </div>
            <div style="margin-bottom:5px"><b>弹种切换（余弹）</b></div>
            <div class="wf-row" style="margin-bottom:8px">
              ${(['round', 'chain', 'grape'] as AmmoType[])
                .map((am) => `<button type="button" class="${flag.ammo === am ? 'primary' : ''}" data-act="naval-ammo" data-ammo="${am}">${AMMO_ZH[am]} (${flag.ammoInventory[am]})</button>`)
                .join('')}
            </div>
            <div style="margin-bottom:5px"><b>操舵与帆缆</b></div>
            <div class="wf-row" style="margin-bottom:8px">
              <button type="button" data-act="naval-steer" data-delta="-15">左舵 -15°</button>
              <button type="button" data-act="naval-steer" data-delta="15">右舵 +15°</button>
              <button type="button" class="${flag.sail === 'furled' ? 'primary' : ''}" data-act="naval-sail" data-sail="furled">收帆</button>
              <button type="button" class="${flag.sail === 'half' ? 'primary' : ''}" data-act="naval-sail" data-sail="half">半帆</button>
              <button type="button" class="${flag.sail === 'full' ? 'primary' : ''}" data-act="naval-sail" data-sail="full">满帆</button>
            </div>
            <div class="wf-row">
              <button type="button" class="primary" data-act="naval-fire">舷侧齐射 [F]</button>
              <button type="button" data-act="naval-grapple">甩钩接舷 [G]</button>
            </div>
          </div>
        </div>
        <div>
          <div class="qmx-tactical-stage ${paused ? 'paused' : ''}" data-role="naval-stage">
            <canvas data-role="naval-canvas" width="640" height="380" style="display:block;width:100%;height:auto;cursor:crosshair"></canvas>
            ${paused ? '<div class="qmx-pause-ribbon">战术推演暂停中 · 可从容调舵/切弹/变阵</div>' : ''}
          </div>
          <div style="margin-top:8px">${bottomArea}</div>
        </div>
      </div>
      <div class="qmx-log-box" data-role="combat-log">${s.logs.slice(-3).map(escHtml).join('<br>')}</div>`;
    this.drawNavalCanvas();
  }

  private renderDuelDom(
    duel: CaptainDuelState,
    playState: PlayState,
    enemyKey: string,
    playerExpr: ExpressionSlot,
    enemyExpr: ExpressionSlot,
    logs: string[],
    isDemo: boolean | undefined,
    now: number,
  ): void {
    const v = captainDuelView(duel);
    const leftPct = Math.max(4, Math.min(96, ((v.momentum + 100) / 200) * 100));
    const rightPct = 100 - leftPct;
    const diffPill = duel.difficulty === 'captain'
      ? '<span class="qmx-pill-captain">船长荣耀</span>'
      : '<span class="qmx-pill-voyager">航海家</span>';
    const paused = duel.timeScale === 0;
    const s = this.session;
    const flashCls = s && now < s.perfectFlashUntil ? 'qmx-perfect-flash' : '';

    let centerAction = '';
    if (v.phase === 'ended' && v.outcome) {
      const replayBadge = s && s.replayCheckText
        ? `<span class="wf-badge wf-badge-sup">${escHtml(s.replayCheckText)}</span>`
        : '';
      centerAction = `<div class="wf-box" style="background:#F7F3E8;border-color:${v.outcome.won ? '#245724' : '#8C3424'}">
        <b>${v.outcome.won ? '胜负已分：你夺得先机！' : '胜负已分：敌将暂占上风'}</b> ${replayBadge}
        <div style="font-size:12px;margin:6px 0">终盘气势 ${Math.round(v.outcome.finalMomentum)} · 完美弹反 ${v.outcome.perfectCounters} 次 · 赏金声望 +${v.outcome.fameBonus}</div>
        <div class="wf-row">
          ${s?.kind === 'duel' ? '<button type="button" data-act="combat-replay">验证回放</button>' : ''}
          <button type="button" class="primary" data-act="duel-finish">${isDemo ? '结束单挑返回' : '结算单挑'}</button>
        </div>
      </div>`;
    } else if (v.activeQte) {
      const label = v.activeQte.purpose === 'counter' ? '危机弹反 QTE！' : `连击追斩 QTE (${MOVE_ZH[duel.activeQte!.move]})`;
      centerAction = `<div data-role="qte-slot">${renderQteFromPrompt(v.activeQte.prompt, label)}</div>`;
    } else {
      centerAction = `<div class="wf-box" style="text-align:center">
        <div style="margin-bottom:6px"><b>蓄力出招指令</b>（蓄力满 100% 可施展连击）</div>
        <div class="wf-row" style="justify-content:center">
          ${(['slash', 'thrust', 'feint', 'pistol'] as DuelMove[])
            .map((m) => {
              const disabled = duel.phase !== 'neutral' || duel.player.charge < 1 || (m === 'pistol' && (!duel.player.hasPistol || duel.player.pistolUsed));
              return `<button type="button" class="primary" data-act="duel-move" data-move="${m}" ${disabled ? 'disabled' : ''}>${MOVE_ZH[m]}</button>`;
            })
            .join('')}
        </div>
      </div>`;
    }

    this.card.className = `qmx-combat-card ${flashCls}`;
    this.card.innerHTML = `<div class="qmx-combat-head">
        <h2>半即时船长单挑 ${diffPill}</h2>
        <div class="wf-row">
          <span data-role="duel-clock">交锋 ${v.elapsedSec.toFixed(1)}s</span>
          <button type="button" data-act="duel-pause">${paused ? '▶ 恢复 [P]' : '❚❚ 暂停 [P]'}</button>
          ${!isDemo && v.phase !== 'ended' && s?.kind === 'duel' ? '<button type="button" data-act="combat-save">暂存战局</button>' : ''}
          ${isDemo ? '<button type="button" data-act="close-cancel">退出试玩 [Esc]</button>' : ''}
        </div>
      </div>
      <div style="font-size:12px;display:flex;justify-content:space-between">
        <span style="color:#1E4492;font-weight:700">${escHtml(duel.player.name)} 气势</span>
        <b data-role="duel-mom">${Math.round(v.momentum)} / ±100</b>
        <span style="color:#8C3424;font-weight:700">${escHtml(duel.enemy.name)} 气势</span>
      </div>
      <div class="qmx-tug-wrap" data-role="duel-tug">
        <div class="qmx-tug-player" style="width:${leftPct.toFixed(1)}%"></div>
        <div class="qmx-tug-enemy" style="width:${rightPct.toFixed(1)}%"></div>
        <div class="qmx-tug-anchor" style="left:${leftPct.toFixed(1)}%"></div>
      </div>
      <div class="qmx-duel-grid">
        <div class="qmx-duel-side">
          <div style="display:flex;gap:10px;align-items:center">
            ${renderPortraitCardHtml(playState.playerProfile.id, duel.player.name, 74)}
            ${renderExpressionAvatarHtml(playState.playerProfile.id, playerExpr, duel.player.name, 88)}
          </div>
          <div style="margin-top:8px;font-size:12px" data-role="duel-pstats">
            <b>${escHtml(duel.player.name)}</b> · 剑术 ${duel.player.swordsmanship} · 部众 ${duel.player.crew}
            <div class="qmx-meter"><div class="qmx-meter-fill" style="width:${Math.round(v.playerCharge * 100)}%;background:#1E4492"></div></div>
            <div>出招蓄力 ${Math.round(v.playerCharge * 100)}% · 伤势 ${Math.round(v.playerWounds)}</div>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;justify-content:center;gap:8px">
          ${v.telegraph
            ? `<div class="wf-box" style="background:#F8E5D8;border-color:#8C3424;text-align:center" data-role="duel-telegraph">
                <b style="color:#7A241C">⚠ 敌将前摇：${INTENT_ZH[v.telegraph.intent] ?? v.telegraph.intent}</b>
                <div style="font-size:11.5px;margin-top:4px">${v.telegraph.tell === 'hesitant' ? '姿态犹豫，留神虚晃' : '全力出击'} · 余 ${v.telegraph.remainingSec.toFixed(2)}s</div>
              </div>`
            : `<div class="wf-box" style="text-align:center" data-role="duel-telegraph">剑锋对峙中 · 留意敌手蓄力</div>`}
        </div>
        <div class="qmx-duel-side">
          <div style="display:flex;gap:10px;align-items:center;justify-content:flex-end">
            ${renderExpressionAvatarHtml(enemyKey, enemyExpr, duel.enemy.name, 88)}
            ${renderPortraitCardHtml(enemyKey, duel.enemy.name, 74)}
          </div>
          <div style="margin-top:8px;font-size:12px;text-align:right" data-role="duel-estats">
            <b>${escHtml(duel.enemy.name)}</b> · 剑术 ${duel.enemy.swordsmanship} · 部众 ${duel.enemy.crew}
            <div class="qmx-meter"><div class="qmx-meter-fill" style="width:${Math.round(v.enemyCharge * 100)}%;background:#8C3424"></div></div>
            <div>敌势蓄力 ${Math.round(v.enemyCharge * 100)}% · 伤势 ${Math.round(v.enemyWounds)}</div>
          </div>
        </div>
      </div>
      <div style="margin-top:10px">${centerAction}</div>
      <div class="qmx-log-box" data-role="combat-log">${logs.slice(-3).map(escHtml).join('<br>')}</div>`;
  }

  private renderNavalStatsHtml(battle: NavalBattleState): string {
    const v = navalBattleView(battle);
    const pShips = v.ships.filter((s) => s.side === 'player');
    const eShips = v.ships.filter((s) => s.side === 'enemy');
    const flag = battle.ships.find((s) => s.id === battle.playerFlagshipId)!;
    const statusZh: Record<string, string> = {
      surrendered: '降旗',
      sunk: '击沉',
      captured: '被俘',
      withdrawn: '撤退',
    };
    const fmt = (s: (typeof v.ships)[number]) => {
      const hp = Math.round(s.hullFraction * 100);
      const reload = Math.round(s.reloadFraction * 100);
      const stTxt = s.status === 'active' ? `速${s.speedKn.toFixed(1)}节 · 装填${reload}%` : (statusZh[s.status] ?? s.status);
      return `<div style="margin-bottom:4px">
        <div style="display:flex;justify-content:space-between;gap:8px;font-size:11.5px"><b style="white-space:nowrap">${escHtml(s.name)}</b><span style="white-space:nowrap">耐久 ${hp}% · ${stTxt}</span></div>
        <div class="qmx-meter"><div class="qmx-meter-fill" style="width:${hp}%;background:${s.side === 'player' ? '#1E4492' : '#8C3424'}"></div></div>
      </div>`;
    };
    const solTxt = v.fireSolution
      ? `<span style="color:#245724;font-weight:700">射界就绪：${v.fireSolution.side === 'port' ? '左舷' : '右舷'} (${v.fireSolution.rangeNm.toFixed(2)} nm)</span>`
      : `当前航向 ${Math.round(flag.heading)}° (目标 ${Math.round(flag.targetHeading)}°)`;
    return `<div style="font-size:11.5px;margin-bottom:6px">${solTxt}</div>
      ${pShips.map(fmt).join('')}
      <hr style="border:none;border-top:1px solid #C8B388;margin:6px 0"/>
      ${eShips.map(fmt).join('')}`;
  }

  private updateDynamicRegions(now: number): void {
    const s = this.session;
    if (!s) return;
    if (s.kind === 'naval' && !s.duel) {
      this.drawNavalCanvas();
    }
    if (now - s.lastDomMs < 75) return;
    s.lastDomMs = now;

    if (s.kind === 'duel' || (s.kind === 'naval' && s.duel)) {
      const duel = s.kind === 'duel' ? s.duel : s.duel!;
      const v = captainDuelView(duel);
      const clock = this.card.querySelector('[data-role="duel-clock"]');
      if (clock) clock.textContent = `交锋 ${v.elapsedSec.toFixed(1)}s`;
      const mom = this.card.querySelector('[data-role="duel-mom"]');
      if (mom) mom.textContent = `${Math.round(v.momentum)} / ±100`;
      const leftPct = Math.max(4, Math.min(96, ((v.momentum + 100) / 200) * 100));
      const pFill = this.card.querySelector('.qmx-tug-player') as HTMLElement | null;
      const eFill = this.card.querySelector('.qmx-tug-enemy') as HTMLElement | null;
      const anchor = this.card.querySelector('.qmx-tug-anchor') as HTMLElement | null;
      if (pFill && eFill && anchor) {
        pFill.style.width = `${leftPct.toFixed(1)}%`;
        eFill.style.width = `${(100 - leftPct).toFixed(1)}%`;
        anchor.style.left = `${leftPct.toFixed(1)}%`;
      }
      const pStats = this.card.querySelector('[data-role="duel-pstats"]');
      if (pStats) {
        pStats.innerHTML = `<b>${escHtml(duel.player.name)}</b> · 剑术 ${duel.player.swordsmanship} · 部众 ${duel.player.crew}
          <div class="qmx-meter"><div class="qmx-meter-fill" style="width:${Math.round(v.playerCharge * 100)}%;background:#1E4492"></div></div>
          <div>出招蓄力 ${Math.round(v.playerCharge * 100)}% · 伤势 ${Math.round(v.playerWounds)}</div>`;
      }
      const eStats = this.card.querySelector('[data-role="duel-estats"]');
      if (eStats) {
        eStats.innerHTML = `<b>${escHtml(duel.enemy.name)}</b> · 剑术 ${duel.enemy.swordsmanship} · 部众 ${duel.enemy.crew}
          <div class="qmx-meter"><div class="qmx-meter-fill" style="width:${Math.round(v.enemyCharge * 100)}%;background:#8C3424"></div></div>
          <div>敌势蓄力 ${Math.round(v.enemyCharge * 100)}% · 伤势 ${Math.round(v.enemyWounds)}</div>`;
      }
      const qteSlot = this.card.querySelector('[data-role="qte-slot"]');
      if (qteSlot && v.activeQte) {
        const label = v.activeQte.purpose === 'counter' ? '危机弹反 QTE！' : `连击追斩 QTE`;
        qteSlot.innerHTML = renderQteFromPrompt(v.activeQte.prompt, label);
      }
      return;
    }

    const v = navalBattleView(s.battle);
    const clock = this.card.querySelector('[data-role="naval-clock"]');
    if (clock) clock.textContent = `用时 ${v.elapsedSec.toFixed(1)}s · 风自 ${Math.round(v.windFromDeg)}° (${v.windForce}级)`;
    const stats = this.card.querySelector('[data-role="naval-stats"]');
    if (stats) stats.innerHTML = this.renderNavalStatsHtml(s.battle);
    const qteSlot = this.card.querySelector('[data-role="qte-slot"]');
    if (qteSlot && v.activeQte) {
      qteSlot.innerHTML = renderQteFromPrompt(v.activeQte.prompt, hookLabel(v.activeQte.hook));
    }
    const logEl = this.card.querySelector('[data-role="combat-log"]');
    if (logEl) logEl.innerHTML = s.logs.slice(-3).map(escHtml).join('<br>');
  }

  private drawNavalCanvas(): void {
    const s = this.session;
    if (!s || s.kind !== 'naval') return;
    const canvas = this.card.querySelector('[data-role="naval-canvas"]') as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const pxPerNm = 260;

    ctx.clearRect(0, 0, w, h);
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#D4E4ED');
    grad.addColorStop(1, '#BDD5E3');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle sea grid + range rings centered on player flagship
    const v = navalBattleView(s.battle);
    const pFlag = v.ships.find((sh) => sh.id === s.battle.playerFlagshipId) ?? v.ships[0]!;
    const specRange = AMMO_TYPES[s.battle.ships.find((sh) => sh.id === s.battle.playerFlagshipId)?.ammo ?? 'round'].rangeNm;

    ctx.strokeStyle = 'rgba(76, 35, 20, 0.14)';
    ctx.lineWidth = 1;
    for (let x = 40; x < w; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 30; y < h; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Current ammo range circle
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = 'rgba(30, 68, 146, 0.35)';
    ctx.beginPath();
    ctx.arc(cx, cy, specRange * pxPerNm, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Wind indicator top-right
    ctx.save();
    ctx.translate(w - 42, 42);
    ctx.fillStyle = 'rgba(243, 234, 211, 0.88)';
    ctx.strokeStyle = '#5C4630';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const windToRad = (((v.windFromDeg + 180) % 360) * Math.PI) / 180;
    ctx.rotate(windToRad);
    ctx.strokeStyle = '#8C3424';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 14);
    ctx.lineTo(0, -14);
    ctx.lineTo(-5, -6);
    ctx.moveTo(0, -14);
    ctx.lineTo(5, -6);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#4C2314';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText(`风 ${v.windForce}级`, w - 58, 78);

    // Ships relative to player flagship
    for (const sh of v.ships) {
      const sx = cx + (sh.xNm - pFlag.xNm) * pxPerNm;
      const sy = cy + (sh.zNm - pFlag.zNm) * pxPerNm;
      const rad = (sh.heading * Math.PI) / 180;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rad);

      // Broadside arcs for player flagship
      if (sh.id === pFlag.id && sh.status === 'active') {
        const arcLen = Math.min(110, specRange * pxPerNm * 0.5);
        ctx.fillStyle = 'rgba(201, 162, 76, 0.16)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, arcLen, -0.61, 0.61);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, arcLen, Math.PI - 0.61, Math.PI + 0.61);
        ctx.closePath();
        ctx.fill();
      }

      // Hull polygon
      ctx.fillStyle = sh.status !== 'active' ? '#8E8475' : sh.side === 'player' ? '#1E4492' : '#8C3424';
      ctx.strokeStyle = '#F7F3E8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -15);
      ctx.lineTo(8, -2);
      ctx.lineTo(7, 13);
      ctx.lineTo(-7, 13);
      ctx.lineTo(-8, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Label + mini HP bar
      ctx.fillStyle = '#342314';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(sh.name, sx - 18, sy - 20);
      ctx.fillStyle = '#DFD2B2';
      ctx.fillRect(sx - 18, sy + 18, 36, 4);
      ctx.fillStyle = sh.side === 'player' ? '#1E4492' : '#8C3424';
      ctx.fillRect(sx - 18, sy + 18, Math.max(0, Math.round(36 * sh.hullFraction)), 4);
    }
  }
}

function hookLabel(hook: string): string {
  if (hook === 'broadside-roll') return '横摇齐射瞄准 QTE';
  if (hook === 'evade-salvo') return '敌炮齐射规避 QTE';
  if (hook === 'grapple-hook') return '甩钩接舷锁定 QTE';
  return 'QTE 判定';
}

function renderQteFromPrompt(prompt: QtePrompt, label: string): string {
  const total = Math.max(0.1, prompt.timeLimitSec);
  if (prompt.kind === 'counter') {
    return renderQteBarHtml({
      label,
      kind: 'counter',
      difficulty: prompt.difficulty,
      cursor: prompt.elapsedSec / total,
      greenStart: (prompt.impactSec - prompt.goodHalfWidthSec) / total,
      greenEnd: (prompt.impactSec + prompt.goodHalfWidthSec) / total,
      perfectStart: (prompt.impactSec - prompt.perfectHalfWidthSec) / total,
      perfectEnd: (prompt.impactSec + prompt.perfectHalfWidthSec) / total,
      acceptKeys: prompt.acceptKeys,
      remainingSec: total - prompt.elapsedSec,
      timeLimitSec: total,
    });
  }
  if (prompt.kind === 'sequence') {
    return renderQteBarHtml({
      label,
      kind: 'sequence',
      difficulty: prompt.difficulty,
      keys: prompt.steps,
      keyIndex: prompt.stepIndex,
      remainingSec: Math.max(0, prompt.stepTimeLimitSec - prompt.stepElapsedSec),
      timeLimitSec: prompt.stepTimeLimitSec,
    });
  }
  return renderQteBarHtml({
    label,
    kind: 'timing-bar',
    difficulty: prompt.difficulty,
    cursor: prompt.cursor,
    greenStart: prompt.greenStart,
    greenEnd: prompt.greenEnd,
    perfectStart: prompt.perfectStart,
    perfectEnd: prompt.perfectEnd,
    remainingSec: total - prompt.elapsedSec,
    timeLimitSec: total,
  });
}

function mapKeyToQteKey(k: string): QteKey | null {
  if (k === ' ' || k === 'Enter') return 'confirm';
  if (k === 'ArrowUp' || k === 'w' || k === 'W') return 'up';
  if (k === 'ArrowDown' || k === 's' || k === 'S') return 'down';
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') return 'left';
  if (k === 'ArrowRight' || k === 'd' || k === 'D') return 'right';
  if (k === 'j' || k === 'J') return 'parry';
  if (k === 'k' || k === 'K') return 'dodge';
  return null;
}
