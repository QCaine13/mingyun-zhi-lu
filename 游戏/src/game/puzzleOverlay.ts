// Three-flavor 2D puzzle & narrative investigation overlays (M-C UI):
// 1) Open-Book Maritime Journal (Clues + Triangulation + Dispatch)
// 2) Ace Attorney Debate Stage (D22 Comic Portraits + Press / Present / Seals + "破绽在此！")
// 3) Professor Layton Puzzle Box (5 Warm-Ink interactive mechanics + 3 progressive Hints)
// 4) Tomb Raider / Uncharted 2D Ruin Expedition (Lantern Grid + Hydraulics/Optics + 3-stage Escape QTE)
import { PORT_ZH } from '../play/catalog.ts';
import { CORE_OFFICERS } from '../play/officers.ts';
import {
  CHART_TARGETS,
  currentEscapeChallenge,
  DEBATE_CASES,
  debateView,
  EXPEDITIONS,
  expeditionView,
  getClue,
  getDebateCase,
  getExpedition,
  getPuzzle,
  hasClue,
  interact,
  judgeSequence,
  judgeTimingBar,
  LAYTON_PUZZLES,
  listAllPuzzleTriggers,
  mergeChartFragments,
  movePlayer,
  presentEvidence,
  pressStatement,
  puzzleView,
  resolveEscapeStage,
  retryDebate,
  retryEscape,
  startDebate,
  startPuzzle,
  stepStatement,
  submitAnswer,
  unlockNextHint,
  createExpedition,
  type CompassDir,
  type DebateCase,
  type DebateState,
  type ExpDir,
  type ExpeditionLevel,
  type ExpeditionState,
  type JournalState,
  type LaytonPuzzle,
  type PuzzleAnswer,
  type PuzzleProgressSnapshot,
  type PuzzleSession,
  type QteDifficulty,
  type QteGrade,
} from '../puzzle/index.ts';
import { injectUiThemeCss } from './uiStyle.ts';
import {
  escHtml,
  type ExpressionSlot,
  renderExpressionAvatarHtml,
  renderPortraitCardHtml,
  renderQteBarHtml,
  speakerDisplayName,
} from './uiTheme.ts';

const DIR_ZH: Record<CompassDir, string> = { n: '北 (上)', s: '南 (下)', e: '东 (右)', w: '西 (左)' };
const PERIOD_ZH: Record<string, string> = { dawn: '黎明', day: '白昼', dusk: '黄昏', night: '夜晚', any: '任意时段' };
const BUILDING_ZH: Record<string, string> = {
  harbor: '港务所',
  market: '交易所',
  tavern: '酒馆',
  shipyard: '造船厂',
  guild: '航海家公会',
  inn: '旅馆',
  bank: '钱庄',
  palace: '总督府',
  temple: '修道院',
  warehouse: '码头货栈',
  shop: '商店',
  dock: '泊位码头',
};

export interface PuzzleOverlayCallbacks {
  getJournal(): JournalState;
  setJournal(next: JournalState): void;
  getDifficulty(): QteDifficulty;
  getProgress(): PuzzleProgressSnapshot;
  onChartRevealed?(targetId: string, expId?: string): void;
  onDebateSolved(debateCase: DebateCase, state: DebateState): void;
  onPuzzleSolved(puzzle: LaytonPuzzle, session: PuzzleSession): void;
  onExpeditionSolved(level: ExpeditionLevel, state: ExpeditionState): void;
  onToast?(msg: string): void;
}

type PuzzleViewState =
  | { kind: 'journal'; message?: string }
  | {
      kind: 'debate';
      debateCase: DebateCase;
      debate: DebateState | null;
      missingClueIds: string[];
      speakerPortraitKey?: string;
      speakerEmotion?: ExpressionSlot;
      speakerName?: string;
      dialogText?: string;
      presentOpen: boolean;
      stampText?: string;
      feedback?: string;
    }
  | {
      kind: 'layton';
      puzzle: LaytonPuzzle;
      session: PuzzleSession;
      feedback: string;
      scaleAssign: Record<number, 'none' | 'left' | 'right'>;
      dialValue: number;
      routeMoves: CompassDir[];
      cipherText: string;
      choiceId: string;
    }
  | {
      kind: 'expedition';
      level: ExpeditionLevel;
      state: ExpeditionState;
      logText: string;
      showDiagram: boolean;
      qteCursor: number;
      qteCursorDir: 1 | -1;
      qteSeqIdx: number;
      qteInputs: string[];
      qteElapsed: number;
    };

export class PuzzleOverlay {
  private readonly root: HTMLDivElement;
  private readonly card: HTMLDivElement;
  private view: PuzzleViewState | null = null;
  private rafId: number | null = null;
  private lastMs = 0;
  private keyListener: (e: KeyboardEvent) => void;

  constructor(private readonly host: PuzzleOverlayCallbacks) {
    injectUiThemeCss();
    this.injectStyles();
    this.root = document.createElement('div');
    this.root.id = 'qmx-puzzle-overlay';
    this.root.className = 'qmx-puzzle-backdrop';
    this.root.style.display = 'none';
    this.card = document.createElement('div');
    this.card.className = 'qmx-puzzle-card';
    this.root.appendChild(this.card);
    document.body.appendChild(this.root);

    this.card.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const btn = target.closest('[data-act]') as HTMLElement | null;
      if (btn?.dataset.act) this.handleAction(btn.dataset.act, btn.dataset);
    });
    this.card.addEventListener('input', (e) => {
      const inp = e.target as HTMLInputElement;
      if (!this.view || this.view.kind !== 'layton') return;
      if (inp.dataset.role === 'dial-slider') {
        this.view.dialValue = Number(inp.value);
        this.render();
      } else if (inp.dataset.role === 'cipher-input') {
        this.view.cipherText = inp.value;
      }
    });

    this.keyListener = (e) => this.handleKeyDown(e);
    window.addEventListener('keydown', this.keyListener, true);
  }

  get isOpen(): boolean {
    return this.view !== null;
  }

  get activeKind(): PuzzleViewState['kind'] | null {
    return this.view ? this.view.kind : null;
  }

  private injectStyles(): void {
    if (document.getElementById('qmx-puzzle-css')) return;
    const style = document.createElement('style');
    style.id = 'qmx-puzzle-css';
    style.textContent = `
      .qmx-puzzle-backdrop {
        position: fixed; inset: 0; z-index: 44;
        background: rgba(18, 12, 7, 0.72);
        display: flex; align-items: center; justify-content: center; padding: 16px;
      }
      .qmx-puzzle-card {
        width: min(940px, 95vw); max-height: 90vh; overflow-y: auto;
        background: #F3EAD3; border: 2px solid #5C4630; border-radius: 7px; color: #342314;
        padding: 16px 20px; font: 13px/1.55 "PingFang SC","Noto Sans SC",sans-serif;
        font-variant-numeric: tabular-nums;
        box-shadow: 0 16px 44px rgba(8, 5, 2, 0.65);
      }
      .qmx-puzzle-card button {
        padding: 4px 10px; border-radius: 3px; border: 1px solid #6b5239; background: #efe4c8;
        color: #362516; font: 12px "PingFang SC","Noto Sans SC",sans-serif; cursor: pointer;
      }
      .qmx-puzzle-card button:hover:not(:disabled) { background: #e1cfa7; }
      .qmx-puzzle-card button.primary { background: #8c3424; color: #fbf4e4; border-color: #6b2216; }
      .qmx-puzzle-card button:disabled { opacity: 0.45; cursor: not-allowed; }
      .qmx-spread {
        display: grid; grid-template-columns: 1fr 1fr; gap: 16px;
        background: linear-gradient(90deg, #F5ECD7 49.4%, #BFA980 49.8%, #9C835C 50.2%, #F5ECD7 50.6%);
        border: 2px solid #755B3E; border-radius: 6px; padding: 14px;
      }
      @media (max-width: 780px) { .qmx-spread { grid-template-columns: 1fr; background: #F5ECD7; } }
      .qmx-court-stage {
        position: relative; display: grid; grid-template-columns: 164px 1fr; gap: 14px;
        background: #F7F3E8; border: 2px solid #5C4630; border-radius: 6px; padding: 14px;
      }
      @media (max-width: 720px) { .qmx-court-stage { grid-template-columns: 1fr; } }
      .qmx-stamp-objection {
        display: inline-block; transform: rotate(-6deg);
        padding: 2px 10px; border: 2.5px solid #8C3424; border-radius: 4px;
        background: #FFFDF7; color: #8C3424;
        font: 900 16px "Songti SC","Noto Serif SC",serif; letter-spacing: 2px;
        box-shadow: 0 3px 10px rgba(140, 52, 36, 0.25); pointer-events: none;
      }
      .qmx-seal-hp { display: inline-flex; gap: 5px; align-items: center; }
      .qmx-seal-dot {
        width: 18px; height: 18px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;
        font-size: 11px; font-weight: 700;
      }
      .qmx-seal-dot.on { background: #8C3424; color: #FBF4E4; border: 1.5px solid #C9A24C; }
      .qmx-seal-dot.off { background: #D8CCA8; color: #7E6E54; border: 1px dashed #8F7C5D; }
      .qmx-route-grid { display: inline-grid; gap: 3px; background: #5C4630; padding: 4px; border-radius: 4px; }
      .qmx-route-cell {
        width: 34px; height: 34px; display: flex; align-items: center; justify-content: center;
        border-radius: 3px; font-weight: 700; font-size: 13px; cursor: pointer; border: none;
      }
      .qmx-ruin-wrap { display: grid; grid-template-columns: auto 1fr; gap: 14px; align-items: start; }
      @media (max-width: 780px) { .qmx-ruin-wrap { grid-template-columns: 1fr; } }
    `;
    document.head.appendChild(style);
  }

  openJournal(message?: string): void {
    this.stopLoop();
    this.view = { kind: 'journal', message };
    this.root.style.display = 'flex';
    this.render();
  }

  openDebate(caseId?: string): void {
    this.stopLoop();
    const debateCase = (caseId ? getDebateCase(caseId) : undefined) ?? DEBATE_CASES[0];
    if (!debateCase) return;
    const journal = this.host.getJournal();
    const res = startDebate(debateCase, journal);
    this.view = {
      kind: 'debate',
      debateCase,
      debate: res.ok && res.state ? res.state : null,
      missingClueIds: res.missingClueIds,
      presentOpen: false,
      feedback: res.ok ? '请逐句「追问」挖出破绽，或点击「指证」呈上决定性手账证据！' : '部分关键物证尚未收集齐全。',
    };
    this.root.style.display = 'flex';
    this.render();
  }

  openLaytonPuzzle(puzzleId?: string): void {
    this.stopLoop();
    const puzzle = (puzzleId ? getPuzzle(puzzleId) : undefined) ?? LAYTON_PUZZLES[0];
    if (!puzzle) return;
    const session = startPuzzle(puzzle);
    this.view = {
      kind: 'layton',
      puzzle,
      session,
      feedback: '',
      scaleAssign: {},
      dialValue: puzzle.kind === 'astrolabe-dial' ? Math.round((puzzle.min + puzzle.max) / 2) : 0,
      routeMoves: [],
      cipherText: '',
      choiceId: puzzle.kind === 'logic-choice' ? puzzle.options[0]?.id ?? '' : '',
    };
    this.root.style.display = 'flex';
    this.render();
  }

  openExpedition(levelId?: string): void {
    this.stopLoop();
    const level = (levelId ? getExpedition(levelId) : undefined) ?? EXPEDITIONS[0];
    if (!level) return;
    const state = createExpedition(level, { difficulty: this.host.getDifficulty(), seed: 17 });
    this.view = {
      kind: 'expedition',
      level,
      state,
      logText: '手持提灯步入古遗迹：推石填坑/压板、拉闸放水、转动青铜镜引导光束。',
      showDiagram: !!(level.journalDiagramClueId && hasClue(this.host.getJournal(), level.journalDiagramClueId)),
      qteCursor: 0,
      qteCursorDir: 1,
      qteSeqIdx: 0,
      qteInputs: [],
      qteElapsed: 0,
    };
    this.root.style.display = 'flex';
    this.render();
    this.startExpeditionLoop();
  }

  close(): void {
    this.stopLoop();
    this.view = null;
    this.root.style.display = 'none';
    this.card.innerHTML = '';
  }

  dispose(): void {
    this.close();
    window.removeEventListener('keydown', this.keyListener, true);
    this.root.remove();
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private startExpeditionLoop(): void {
    this.stopLoop();
    this.lastMs = performance.now();
    const tick = (now: number) => {
      if (!this.view || this.view.kind !== 'expedition') return;
      const dt = Math.min(0.05, Math.max(0, (now - this.lastMs) / 1000));
      this.lastMs = now;
      if (this.view.state.phase === 'escape') {
        const qte = currentEscapeChallenge(this.view.state);
        if (qte) {
          this.view.qteElapsed += dt;
          if (qte.kind === 'timing-bar') {
            let next = this.view.qteCursor + this.view.qteCursorDir * 0.9 * dt;
            if (next >= 1) {
              next = 2 - next;
              this.view.qteCursorDir = -1;
            } else if (next <= 0) {
              next = -next;
              this.view.qteCursorDir = 1;
            }
            this.view.qteCursor = next;
          }
          if (this.view.qteElapsed >= qte.timeLimitSec) {
            this.submitEscapeGrade('miss');
          } else {
            this.updateExpeditionQteDom();
          }
        }
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private submitEscapeGrade(grade: QteGrade): void {
    if (!this.view || this.view.kind !== 'expedition') return;
    const res = resolveEscapeStage(this.view.state, grade);
    this.view.state = res.state;
    this.view.qteCursor = 0;
    this.view.qteCursorDir = 1;
    this.view.qteElapsed = 0;
    this.view.qteInputs = [];
    this.view.qteSeqIdx = 0;
    this.view.logText =
      grade === 'perfect'
        ? '★ 完美脱险！身手敏捷跃过塌方！'
        : grade === 'good'
          ? '险险避开坍塌！'
          : '遭碎石擦伤，抓紧机会！';
    if (res.state.phase === 'escaped') {
      this.host.onExpeditionSolved(this.view.level, res.state);
      this.view.logText = `携「${this.view.level.rewards.trinket.zh}」平安冲出遗迹！`;
    } else if (res.state.phase === 'failed') {
      this.view.logText = '水压急涌撤回前厅！点击「重整态势逃生」可再度尝试（宝物仍在怀中）。';
    }
    this.render();
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (!this.view) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.close();
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

    if (this.view.kind === 'layton' && this.view.puzzle.kind === 'compass-route') {
      const dir = keyToCompass(e.key);
      if (dir) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.view.routeMoves = [...this.view.routeMoves, dir];
        this.render();
      }
      return;
    }

    if (this.view.kind !== 'expedition') return;
    if (this.view.state.phase === 'escape') {
      const qte = currentEscapeChallenge(this.view.state);
      if (!qte) return;
      if (qte.kind === 'timing-bar' && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.submitEscapeGrade(judgeTimingBar(qte, this.view.qteCursor));
      } else if (qte.kind === 'sequence') {
        const mapped = normalizeSeqKey(e.key);
        if (mapped) {
          e.preventDefault();
          e.stopImmediatePropagation();
          this.advanceSequenceKey(mapped);
        }
      }
      return;
    }

    const dir = keyToCompass(e.key) as ExpDir | null;
    if (dir) {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.stepExpeditionMove(dir);
    } else if (e.key === 'e' || e.key === 'E' || e.key === 'f' || e.key === 'F' || e.key === ' ') {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.stepExpeditionInteract();
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      this.openExpedition(this.view.level.id);
    }
  }

  private advanceSequenceKey(keyNameStr: string): void {
    if (!this.view || this.view.kind !== 'expedition') return;
    const qte = currentEscapeChallenge(this.view.state);
    if (!qte || qte.kind !== 'sequence') return;
    this.view.qteInputs.push(keyNameStr);
    this.view.qteSeqIdx = this.view.qteInputs.length;
    const expected = qte.keys[this.view.qteInputs.length - 1];
    if (keyNameStr !== expected) {
      this.submitEscapeGrade('miss');
      return;
    }
    if (this.view.qteInputs.length >= qte.keys.length) {
      this.submitEscapeGrade(judgeSequence(qte, this.view.qteInputs, this.view.qteElapsed));
    } else {
      this.updateExpeditionQteDom();
    }
  }

  private stepExpeditionMove(dir: ExpDir): void {
    if (!this.view || this.view.kind !== 'expedition') return;
    const res = movePlayer(this.view.state, this.view.level, dir);
    this.view.state = res.state;
    for (const ev of res.events) {
      if (ev.kind === 'pushed') {
        this.view.logText = ev.filledPit ? '重石落入陷坑，填平了一条通路！' : '推动重石块前进一格。';
      } else if (ev.kind === 'door-opened') {
        this.view.logText = '沉重的机关石门轰然开启！';
      } else if (ev.kind === 'treasure') {
        this.view.qteCursor = 0;
        this.view.qteCursorDir = 1;
        this.view.qteElapsed = 0;
        this.view.qteInputs = [];
        this.view.qteSeqIdx = 0;
        this.view.logText = '取得古代秘宝！遗迹结构骤然失稳，快通过 3 段逃生 QTE！';
      }
    }
    this.render();
  }

  private stepExpeditionInteract(): void {
    if (!this.view || this.view.kind !== 'expedition') return;
    const res = interact(this.view.state, this.view.level);
    this.view.state = res.state;
    for (const ev of res.events) {
      if (ev.kind === 'lever') {
        this.view.logText = ev.drained
          ? '最后一道水闸落下！积水排空，暗渠浮现！'
          : `拉下水闸 (${ev.progress}/${this.view.level.journalOrder.length})，水位缓缓下降。`;
      } else if (ev.kind === 'rockfall-warning') {
        this.view.logText = '⚠ 水闸次序不对，池壁碎石滑落，所有闸门弹回原位！对照手账次序再试。';
      } else if (ev.kind === 'mirror-rotated') {
        this.view.logText = `转动青铜镜至「${ev.slant}」方向，太阳光束随之折射！`;
      } else if (ev.kind === 'door-opened') {
        this.view.logText = '机关受光（或配重到位），石门轰隆打开！';
      } else if (ev.kind === 'nothing') {
        this.view.logText = '面前没有可拉动的水闸或可旋转的铜镜（需先面向目标方向走一步或面向它）。';
      }
    }
    this.render();
  }

  private handleAction(act: string, data: DOMStringMap): void {
    if (act === 'close') {
      this.close();
      return;
    }
    if (act === 'go-journal') {
      this.openJournal();
      return;
    }
    if (act === 'open-debate' && data.id) {
      this.openDebate(data.id);
      return;
    }
    if (act === 'open-layton' && data.id) {
      this.openLaytonPuzzle(data.id);
      return;
    }
    if (act === 'open-expedition' && data.id) {
      this.openExpedition(data.id);
      return;
    }

    if (!this.view) return;

    if (this.view.kind === 'journal') {
      if (act === 'merge-target' && data.id) {
        const tgt = CHART_TARGETS.find((t) => t.id === data.id);
        if (!tgt) return;
        const res = mergeChartFragments(this.host.getJournal(), tgt);
        this.host.setJournal(res.journal);
        if (res.newlyRevealed) {
          this.host.onChartRevealed?.(tgt.id, tgt.revealsExpeditionId);
          this.view.message = `三角定位成功！海图标出「${tgt.zh}」(${tgt.lonLat[0].toFixed(2)}°, ${tgt.lonLat[1].toFixed(2)}°)。`;
        } else if (res.revealed) {
          this.view.message = `「${tgt.zh}」已完成三角测绘。`;
        } else {
          this.view.message = `尚缺 ${res.missingClueIds.length} 份港口测绘残片。`;
        }
        this.render();
      }
      return;
    }

    if (this.view.kind === 'debate') {
      const v = this.view;
      if (!v.debate) return;
      if (act === 'stmt-prev' || act === 'stmt-next') {
        v.debate = stepStatement(v.debate, v.debateCase, act === 'stmt-prev' ? -1 : 1);
        v.speakerPortraitKey = undefined;
        v.speakerEmotion = undefined;
        v.dialogText = undefined;
        v.stampText = undefined;
        this.render();
      } else if (act === 'press') {
        const res = pressStatement(v.debate, v.debateCase, this.host.getJournal());
        v.debate = res.state;
        this.host.setJournal(res.journal);
        if (res.event.kind === 'press') {
          v.speakerPortraitKey = res.event.line.portraitKey;
          v.speakerEmotion = res.event.line.emotion as ExpressionSlot;
          v.dialogText = res.event.line.text;
          v.feedback = res.event.revealedStatementId ? '追问出隐藏证言！' : '已仔细追问该句。';
        }
        v.stampText = undefined;
        this.render();
      } else if (act === 'toggle-present') {
        v.presentOpen = !v.presentOpen;
        this.render();
      } else if (act === 'present-clue' && data.clueId) {
        const res = presentEvidence(v.debate, v.debateCase, this.host.getJournal(), data.clueId);
        v.debate = res.state;
        this.host.setJournal(res.journal);
        v.presentOpen = false;
        if (res.event.kind === 'objection') {
          v.stampText = '破绽在此！';
          v.speakerPortraitKey = res.event.reaction.portraitKey;
          v.speakerEmotion = res.event.reaction.emotion as ExpressionSlot;
          v.dialogText = `${res.event.objection.text}\n—— 证人动摇：「${res.event.reaction.text}」`;
          v.feedback = res.event.solved ? '全案击破！' : res.event.roundCleared ? '进入下一轮对质！' : '准确击中证言矛盾！';
          if (res.event.solved) {
            this.host.onDebateSolved(v.debateCase, res.state);
          }
        } else if (res.event.kind === 'penalty') {
          v.stampText = undefined;
          v.speakerPortraitKey = res.event.line.portraitKey;
          v.speakerEmotion = res.event.line.emotion as ExpressionSlot;
          v.dialogText = res.event.line.text;
          v.feedback = res.event.failed ? '心证印章耗尽，请重整证据再战！' : `此证与该句不符，心证印章 -1（余 ${res.event.credibility}）。`;
        }
        this.render();
      } else if (act === 'debate-retry') {
        v.debate = retryDebate(v.debate, v.debateCase);
        v.stampText = undefined;
        v.feedback = '已恢复本轮心证印章，请再次寻出证言破绽。';
        this.render();
      }
      return;
    }

    if (this.view.kind === 'layton') {
      const v = this.view;
      if (act === 'buy-hint') {
        const res = unlockNextHint(v.session, v.puzzle, this.host.getJournal());
        v.session = res.session;
        this.host.setJournal(res.journal);
        v.feedback = res.ok ? `已揭开第 ${v.session.hintLevel} 阶提示。` : res.reason === 'no-coins' ? '手账提示币不足！' : '提示已全部开启。';
        this.render();
      } else if (act === 'scale-cycle' && data.idx !== undefined) {
        const i = Number(data.idx);
        const cur = v.scaleAssign[i] ?? 'none';
        v.scaleAssign[i] = cur === 'none' ? 'left' : cur === 'left' ? 'right' : 'none';
        this.render();
      } else if (act === 'dial-step' && data.delta && v.puzzle.kind === 'astrolabe-dial') {
        v.dialValue = Math.max(v.puzzle.min, Math.min(v.puzzle.max, v.dialValue + Number(data.delta)));
        this.render();
      } else if (act === 'route-dir' && data.dir) {
        v.routeMoves = [...v.routeMoves, data.dir as CompassDir];
        this.render();
      } else if (act === 'route-undo') {
        v.routeMoves = v.routeMoves.slice(0, -1);
        this.render();
      } else if (act === 'route-clear') {
        v.routeMoves = [];
        this.render();
      } else if (act === 'pick-choice' && data.id) {
        v.choiceId = data.id;
        this.render();
      } else if (act === 'layton-submit') {
        const ans = buildLaytonAnswer(v);
        const res = submitAnswer(v.session, v.puzzle, ans);
        v.session = res.session;
        v.feedback = res.feedback + (res.suggestHint ? '（提示：可尝试开启一阶提示币线索）' : '');
        if (res.correct) {
          this.host.onPuzzleSolved(v.puzzle, res.session);
        }
        this.render();
      }
      return;
    }

    if (this.view.kind === 'expedition') {
      if (act === 'exp-move' && data.dir) {
        this.stepExpeditionMove(data.dir as ExpDir);
      } else if (act === 'exp-interact') {
        this.stepExpeditionInteract();
      } else if (act === 'exp-reset') {
        this.openExpedition(this.view.level.id);
      } else if (act === 'exp-diagram') {
        this.view.showDiagram = !this.view.showDiagram;
        this.render();
      } else if (act === 'exp-retry-escape') {
        this.view.state = retryEscape(this.view.state, this.view.level);
        this.view.qteCursor = 0;
        this.view.qteElapsed = 0;
        this.view.qteInputs = [];
        this.view.qteSeqIdx = 0;
        this.view.logText = '紧握秘宝重整呼吸，准备再次突破塌方！';
        this.render();
      } else if (act === 'exp-qte' && data.key) {
        const qte = currentEscapeChallenge(this.view.state);
        if (!qte) return;
        if (qte.kind === 'timing-bar') {
          this.submitEscapeGrade(judgeTimingBar(qte, this.view.qteCursor));
        } else {
          this.advanceSequenceKey(data.key);
        }
      }
    }
  }

  private render(): void {
    const v = this.view;
    if (!v) return;
    if (v.kind === 'journal') {
      this.renderJournalView(v.message);
    } else if (v.kind === 'debate') {
      this.renderDebateView(v);
    } else if (v.kind === 'layton') {
      this.renderLaytonView(v);
    } else {
      this.renderExpeditionView(v);
    }
  }

  private renderJournalView(message?: string): void {
    const journal = this.host.getJournal();
    const progress = this.host.getProgress();
    const cluesHtml = journal.clueIds.length
      ? journal.clueIds
          .map((id) => {
            const c = getClue(id);
            if (!c) return '';
            return `<div class="wf-box" style="margin-bottom:6px">
              <div style="display:flex;justify-content:space-between"><b>${escHtml(c.title)}</b><span class="wf-badge wf-badge-ok">${PORT_ZH[c.sourcePortId] ?? c.sourcePortId}</span></div>
              <div style="font-size:12px;margin-top:3px">${escHtml(c.zh)}</div>
            </div>`;
          })
          .join('')
      : '<div class="wf-box">尚未在各港取证或拾获手账线索。留意港务所/货栈/酒馆的「现场勘验」提示！</div>';

    const chartsHtml = CHART_TARGETS.map((tgt) => {
      const revealed = journal.revealedTargetIds.includes(tgt.id);
      const count = tgt.fragmentClueIds.filter((id) => hasClue(journal, id)).length;
      return `<div class="wf-box wf-box-clue">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
          <b>三角测绘 · ${escHtml(tgt.zh)} (${count}/${tgt.fragmentClueIds.length})</b>
          ${revealed
            ? `<span class="wf-badge wf-badge-sup">${tgt.lonLat[0].toFixed(2)}°, ${tgt.lonLat[1].toFixed(2)}°</span>`
            : `<button type="button" class="primary" data-act="merge-target" data-id="${escHtml(tgt.id)}" ${count < tgt.fragmentClueIds.length ? 'disabled' : ''}>三点交汇定标</button>`}
        </div>
        <div style="font-size:11.5px;margin-top:4px;opacity:.9">${revealed ? escHtml(tgt.note) : '集齐来自三港的方位碎片即可交汇定位遗迹。'}</div>
      </div>`;
    }).join('');

    const debateListHtml = DEBATE_CASES.map((c) => {
      const done = progress.solvedDebateCaseIds.includes(c.id);
      const have = c.requiredClueIds.filter((id) => hasClue(journal, id)).length;
      return `<div class="wf-box" style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <span><b>《${escHtml(c.zh)}》</b> · 证据 ${have}/${c.requiredClueIds.length} ${done ? '<span class="wf-badge wf-badge-sup">已结案</span>' : ''}</span>
        <button type="button" class="${done ? '' : 'primary'}" data-act="open-debate" data-id="${escHtml(c.id)}">公堂/案卷</button>
      </div>`;
    }).join('');

    const laytonHtml = LAYTON_PUZZLES.map((p) => {
      const done = progress.solvedPuzzleIds.includes(p.id);
      return `<button type="button" data-act="open-layton" data-id="${escHtml(p.id)}" class="${done ? '' : 'primary'}" style="margin:2px">${done ? '✓ ' : ''}${escHtml(p.title)}</button>`;
    }).join('');

    const expHtml = EXPEDITIONS.map((lvl) => {
      const done = progress.clearedExpeditionIds.includes(lvl.id);
      const hasDiag = lvl.journalDiagramClueId ? hasClue(journal, lvl.journalDiagramClueId) : true;
      return `<div class="wf-box" style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <div><b>${escHtml(lvl.zh)}</b> ${done ? '<span class="wf-badge wf-badge-sup">已勘探</span>' : ''}
          <div style="font-size:11.5px;opacity:.85">水闸/机关笔记：${hasDiag ? escHtml(lvl.journalDiagramHint) : '尚未抄录手绘图纸'}</div>
        </div>
        <button type="button" class="primary" data-act="open-expedition" data-id="${escHtml(lvl.id)}">前往遗迹</button>
      </div>`;
    }).join('');

    const unlockedHtml = `<div class="wf-box wf-box-clue">
      <div style="margin-bottom:6px"><b>已结缘核心航海士 (${progress.unlockedMateIds.length}/6)</b></div>
      <div class="wf-row">${progress.unlockedMateIds.length
        ? progress.unlockedMateIds
            .map((id) => {
              const zh = CORE_OFFICERS[id]?.zh ?? id;
              return `<div style="display:inline-flex;align-items:center;gap:6px;padding:2px 6px;border:1px solid #C8B388;border-radius:4px;background:#FFFDF7">${renderPortraitCardHtml(id, zh, 36)}<span style="font-size:12px"><b>${escHtml(zh)}</b></span></div>`;
            })
            .join('')
        : '<span style="font-size:12px;opacity:.8">尚未通过解谜/公堂/遗迹结识核心同伴。</span>'}</div>
    </div>`;

    const allTriggers = listAllPuzzleTriggers(progress);
    const pendingTriggers = allTriggers.filter((t) => !t.completed);
    const dirRows = (pendingTriggers.length ? pendingTriggers : allTriggers)
      .slice(0, 12)
      .map((t) => {
        const portName = PORT_ZH[t.portId] ?? t.portId;
        const bName = BUILDING_ZH[t.buildingKind] ?? t.buildingKind;
        const pName = PERIOD_ZH[t.period] ?? t.period;
        const stBadge = t.completed
          ? '<span class="wf-badge wf-badge-ok">已完成</span>'
          : t.availableNow
            ? '<span class="wf-badge wf-badge-sup">当前可触发</span>'
            : `<span class="wf-badge wf-badge-event" title="${escHtml(t.blockedReasonZh ?? '')}">需前置线索</span>`;
        return `<li style="margin-bottom:4px">
          <b>${escHtml(portName)}</b> · ${escHtml(bName)}（${escHtml(pName)}）：${escHtml(t.titleZh)} ${stBadge}
          ${!t.availableNow && t.blockedReasonZh ? `<div style="font-size:11px;opacity:.85">${escHtml(t.blockedReasonZh)}</div>` : ''}
        </li>`;
      })
      .join('');
    const dirHtml = `<div class="wf-box">
      <div style="margin-bottom:6px"><b>10 港解谜触发总表（已完成 ${allTriggers.length - pendingTriggers.length}/${allTriggers.length}）</b></div>
      <ul style="margin:0;padding-left:18px;max-height:175px;overflow-y:auto;font-size:11.5px">${dirRows}</ul>
    </div>`;

    this.card.innerHTML = `<div class="wf-modal-head">
        <h2>启明星 · 航海手账与三味解谜总览</h2>
        <div class="wf-row">
          <span class="wf-badge wf-badge-ok">提示币：<b>${journal.hintCoins}</b></span>
          <button type="button" data-act="close">合上手账 [Esc]</button>
        </div>
      </div>
      ${message ? `<div class="wf-box wf-badge-event">${escHtml(message)}</div>` : ''}
      <div class="qmx-spread">
        <div>
          <h3 style="margin:0 0 8px;color:#4C2314">左页 · 港内线索卡与三角测绘</h3>
          ${unlockedHtml}
          ${chartsHtml}
          <div style="max-height:280px;overflow-y:auto">${cluesHtml}</div>
        </div>
        <div>
          <h3 style="margin:0 0 8px;color:#4C2314">右页 · 公堂对质 / 巧思谜题 / 古墓遗迹</h3>
          ${debateListHtml}
          <div class="wf-box"><div style="margin-bottom:6px"><b>雷顿风航海巧思谜题 (${progress.solvedPuzzleIds.length}/${LAYTON_PUZZLES.length})</b></div>${laytonHtml}</div>
          ${expHtml}
          ${dirHtml}
        </div>
      </div>`;
  }

  private renderDebateView(v: Extract<PuzzleViewState, { kind: 'debate' }>): void {
    const journal = this.host.getJournal();
    if (!v.debate) {
      const spotList = v.debateCase.spots
        .map((sp) => {
          const got = hasClue(journal, sp.unlocksClueId);
          return `<li>${PORT_ZH[sp.portId] ?? sp.portId} · ${BUILDING_ZH[sp.buildingKind] ?? sp.buildingKind}（${PERIOD_ZH[sp.period] ?? sp.period}）— ${got ? '<b style="color:#245724">✓ 已取得</b>' : '<span style="color:#8C3424">尚未勘验</span>'}</li>`;
        })
        .join('');
      this.card.innerHTML = `<div class="wf-modal-head">
          <h2>对质案卷 · 《${escHtml(v.debateCase.zh)}》</h2>
          <div class="wf-row"><button type="button" data-act="go-journal">手账总览</button><button type="button" data-act="close">退出 [Esc]</button></div>
        </div>
        <div class="wf-box">${escHtml(v.debateCase.synopsis)}</div>
        <div class="wf-box wf-box-clue"><b>前置取证核查表</b>（需集齐全部证据方可升堂指证）<ul style="margin:6px 0 0;padding-left:18px">${spotList}</ul></div>`;
      return;
    }

    const dv = debateView(v.debate, v.debateCase);
    const activeKey = v.speakerPortraitKey ?? dv.statement.portraitKey;
    const activeEmotion: ExpressionSlot = v.speakerEmotion ?? (dv.statement.emotion as ExpressionSlot);
    const speakerName = speakerDisplayName(activeKey);
    const activeText = v.dialogText ?? dv.statement.text;
    const seals = Array.from({ length: dv.maxCredibility }, (_, i) =>
      `<span class="qmx-seal-dot ${i < dv.credibility ? 'on' : 'off'}">印</span>`,
    ).join('');

    const solved = dv.phase === 'solved';
    const failed = dv.phase === 'failed';
    const evidenceDeck = v.presentOpen
      ? `<div class="wf-box wf-box-clue" style="margin-top:10px">
          <div style="margin-bottom:6px"><b>选择手账证据呈堂「指证！」</b></div>
          <div class="wf-row">
            ${journal.clueIds
              .map((cid) => {
                const c = getClue(cid);
                return c ? `<button type="button" class="primary" data-act="present-clue" data-clue-id="${escHtml(cid)}" title="${escHtml(c.zh)}">${escHtml(c.title)}</button>` : '';
              })
              .join('') || '<span>手账内暂无可用证物</span>'}
          </div>
        </div>`
      : '';

    this.card.innerHTML = `<div class="wf-modal-head">
        <h2>《${escHtml(v.debateCase.zh)}》 · ${escHtml(dv.roundTitle)}</h2>
        <div class="wf-row">
          <div class="qmx-seal-hp" title="心证印章"><span style="font-size:12px">心证</span>${seals}</div>
          <button type="button" data-act="go-journal">手账</button>
          <button type="button" data-act="close">休庭 [Esc]</button>
        </div>
      </div>
      <div class="qmx-court-stage">
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px">
          ${renderExpressionAvatarHtml(activeKey, activeEmotion, speakerName, 148)}
          <div style="display:flex;gap:6px;align-items:center">${renderPortraitCardHtml(v.debateCase.playerPortraitKey, 'Qsir', 46)}<span style="font-size:11.5px;opacity:.85">证言 ${dv.statementIndex + 1}/${dv.statementCount}</span></div>
        </div>
        <div style="display:flex;flex-direction:column;justify-content:space-between;gap:10px">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;min-height:28px;margin-bottom:6px">
              <span style="font-size:12.5px;color:#5C4630">发言者：<b>${escHtml(speakerName)}</b> ${dv.statement.broken ? '<span class="wf-badge wf-badge-sup">已识破</span>' : ''}</span>
              ${v.stampText ? `<span class="qmx-stamp-objection">${escHtml(v.stampText)}</span>` : ''}
            </div>
            <div class="wf-box" style="min-height:92px;font-size:14px;white-space:pre-line;background:#FFFDF7">${escHtml(activeText)}</div>
            <div style="font-size:12px;color:#6E2418">${escHtml(v.feedback ?? '')}</div>
          </div>
          ${solved
            ? `<div class="wf-box" style="border-color:#245724;background:#DCEBD9"><b>案情大白！</b>${escHtml(speakerDisplayName(v.debateCase.rewards.unlocksMateId))}洗清疑云并加入舰队（声望 +${v.debateCase.rewards.fame}）。 <button type="button" class="primary" data-act="go-journal">返回手账</button></div>`
            : failed
              ? `<div class="wf-box"><button type="button" class="primary" data-act="debate-retry">重整本轮心证印章</button></div>`
              : `<div class="wf-row">
                  <button type="button" data-act="stmt-prev">◀ 上一句</button>
                  <button type="button" data-act="stmt-next">下一句 ▶</button>
                  <button type="button" data-act="press">追问 (Press)</button>
                  <button type="button" class="primary" data-act="toggle-present">指证 (Present)</button>
                </div>`}
          ${evidenceDeck}
        </div>
      </div>`;
  }

  private renderLaytonView(v: Extract<PuzzleViewState, { kind: 'layton' }>): void {
    const pv = puzzleView(v.session, v.puzzle, this.host.getJournal());
    let interactiveHtml = '';

    if (v.puzzle.kind === 'scale-balance') {
      const leftW = v.puzzle.weights.reduce((s, w, i) => s + (v.scaleAssign[i] === 'left' ? w : 0), 0);
      const rightW = v.puzzle.weights.reduce((s, w, i) => s + (v.scaleAssign[i] === 'right' ? w : 0), 0);
      const leftTotal = v.puzzle.leftLoad + leftW;
      const rightTotal = v.puzzle.rightLoad + rightW;
      const tilt = Math.max(-16, Math.min(16, (rightTotal - leftTotal) * 0.7));
      const chips = v.puzzle.weights
        .map((w, i) => {
          const side = v.scaleAssign[i] ?? 'none';
          const lbl = side === 'left' ? `左盘 (${w})` : side === 'right' ? `右盘 (${w})` : `未放 (${w})`;
          return `<button type="button" class="${side !== 'none' ? 'primary' : ''}" data-act="scale-cycle" data-idx="${i}">${lbl}</button>`;
        })
        .join('');
      interactiveHtml = `<div class="wf-box" style="text-align:center">
        <svg width="320" height="110" viewBox="0 0 320 110">
          <polygon points="150,96 170,96 160,42" fill="#5C4630"/>
          <g transform="rotate(${tilt.toFixed(1)} 160 44)">
            <line x1="50" y1="44" x2="270" y2="44" stroke="#4C2314" stroke-width="4" stroke-linecap="round"/>
            <rect x="26" y="48" width="52" height="24" rx="4" fill="#E6D9B8" stroke="#5C4630"/>
            <text x="52" y="64" text-anchor="middle" font-size="12" fill="#342314" font-weight="700">${leftTotal}</text>
            <rect x="242" y="48" width="52" height="24" rx="4" fill="#E6D9B8" stroke="#5C4630"/>
            <text x="268" y="64" text-anchor="middle" font-size="12" fill="#342314" font-weight="700">${rightTotal}</text>
          </g>
        </svg>
        <div style="font-size:12px;margin-bottom:6px">点击砝码切换存放位置（未放 → 左盘 → 右盘）</div>
        <div class="wf-row" style="justify-content:center">${chips}</div>
      </div>`;
    } else if (v.puzzle.kind === 'astrolabe-dial') {
      const frac = (v.dialValue - v.puzzle.min) / Math.max(1, v.puzzle.max - v.puzzle.min);
      const deg = frac * 300 - 150;
      interactiveHtml = `<div class="wf-box" style="text-align:center">
        <svg width="160" height="160" viewBox="0 0 160 160">
          <circle cx="80" cy="80" r="66" fill="#F7F3E8" stroke="#A77D22" stroke-width="5"/>
          <circle cx="80" cy="80" r="52" fill="none" stroke="#5C4630" stroke-width="1.5" stroke-dasharray="4 3"/>
          <line x1="80" y1="80" x2="${(80 + 54 * Math.sin((deg * Math.PI) / 180)).toFixed(1)}" y2="${(80 - 54 * Math.cos((deg * Math.PI) / 180)).toFixed(1)}" stroke="#8C3424" stroke-width="3.5" stroke-linecap="round"/>
          <circle cx="80" cy="80" r="6" fill="#4C2314"/>
        </svg>
        <div style="margin:6px 0">当前刻度：<b>${v.dialValue}</b> ${v.puzzle.unit === 'deg' ? '°' : '分'}</div>
        <div class="wf-row" style="justify-content:center">
          <button type="button" data-act="dial-step" data-delta="${-v.puzzle.step}">-${v.puzzle.step}</button>
          <input type="range" data-role="dial-slider" min="${v.puzzle.min}" max="${v.puzzle.max}" step="${v.puzzle.step}" value="${v.dialValue}" style="width:220px"/>
          <button type="button" data-act="dial-step" data-delta="${v.puzzle.step}">+${v.puzzle.step}</button>
        </div>
      </div>`;
    } else if (v.puzzle.kind === 'compass-route') {
      const p = v.puzzle;
      const w = p.rows[0]?.length ?? 1;
      const h = p.rows.length;
      const trace = new Set<string>();
      let cx = 0;
      let cy = 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (p.rows[y]![x] === 'S') {
            cx = x;
            cy = y;
          }
        }
      }
      trace.add(`${cx},${cy}`);
      for (const m of v.routeMoves) {
        if (m === 'n') cy--;
        else if (m === 's') cy++;
        else if (m === 'e') cx++;
        else if (m === 'w') cx--;
        trace.add(`${cx},${cy}`);
      }
      const gridCells = p.rows
        .map((row, y) =>
          [...row]
            .map((ch, x) => {
              const isHead = x === cx && y === cy;
              const visited = trace.has(`${x},${y}`);
              const bg = ch === '#' ? '#4C2314' : isHead ? '#C9A24C' : visited ? '#A2C2E0' : '#D9E8F2';
              const lbl = ch === '#' ? '礁' : ch === 'S' ? '始' : ch === 'P' ? '港' : isHead ? '船' : visited ? '·' : '';
              return `<span class="qmx-route-cell" style="background:${bg};color:${ch === '#' ? '#F7F3E8' : '#342314'}">${lbl}</span>`;
            })
            .join(''),
        )
        .join('');
      interactiveHtml = `<div class="wf-box" style="text-align:center">
        <div style="margin-bottom:6px">来风方向：<b>${DIR_ZH[p.windFrom]}</b>（不可逆此来风直行 · 须逐格走遍全部航道停于「港」）</div>
        <div class="qmx-route-grid" style="grid-template-columns:repeat(${w},34px)">${gridCells}</div>
        <div style="font-size:12px;margin:6px 0">当前航线（${v.routeMoves.length} 步）：${v.routeMoves.map((d) => DIR_ZH[d].slice(0, 1)).join(' → ') || '尚未起航'}</div>
        <div class="wf-row" style="justify-content:center">
          <button type="button" data-act="route-dir" data-dir="n">↑ 北</button>
          <button type="button" data-act="route-dir" data-dir="s">↓ 南</button>
          <button type="button" data-act="route-dir" data-dir="w">← 西</button>
          <button type="button" data-act="route-dir" data-dir="e">→ 东</button>
          <button type="button" data-act="route-undo">回退</button>
          <button type="button" data-act="route-clear">重置</button>
        </div>
      </div>`;
    } else if (v.puzzle.kind === 'cipher-ledger') {
      interactiveHtml = `<div class="wf-box">
        <div style="font-family:ui-monospace,monospace;background:#FFFDF7;padding:10px;border:1px dashed #BFA980;margin-bottom:8px">
          ${v.puzzle.material.map((line) => `<div>${escHtml(line)}</div>`).join('')}
        </div>
        <div class="wf-row">
          <label>破译明文：<input type="text" data-role="cipher-input" value="${escHtml(v.cipherText)}" placeholder="输入译出的关键字或句子..." style="width:260px;padding:4px 8px;border:1px solid #6b5239;border-radius:3px"/></label>
        </div>
      </div>`;
    } else {
      interactiveHtml = `<div class="wf-box">
        <div style="margin-bottom:8px">${v.puzzle.testimonies.map((t) => `<div style="margin-bottom:4px"><b>${escHtml(t.speaker)}</b>：「${escHtml(t.text)}」</div>`).join('')}</div>
        <div class="wf-row">${v.puzzle.options
          .map(
            (opt) => `<button type="button" class="${v.choiceId === opt.id ? 'primary' : ''}" data-act="pick-choice" data-id="${escHtml(opt.id)}">${escHtml(opt.label)}</button>`,
          )
          .join('')}</div>
      </div>`;
    }

    const hintsHtml = `<div class="wf-box">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <span><b>渐进提示袋</b>（持有提示币 <b>${this.host.getJournal().hintCoins}</b>）</span>
        <button type="button" data-act="buy-hint" ${!pv.canBuyHint ? 'disabled' : ''}>使用 1 提示币揭开下一阶 (${pv.unlockedHints.length}/3)</button>
      </div>
      ${pv.unlockedHints.length ? `<ol style="margin:6px 0 0;padding-left:18px">${pv.unlockedHints.map((h) => `<li>${escHtml(h)}</li>`).join('')}</ol>` : ''}
    </div>`;

    this.card.innerHTML = `<div class="wf-modal-head">
        <h2>巧思谜题 · ${escHtml(pv.title)} ${pv.solved ? '<span class="wf-badge wf-badge-sup">已解开</span>' : ''}</h2>
        <div class="wf-row"><button type="button" data-act="go-journal">手账总览</button><button type="button" data-act="close">离开 [Esc]</button></div>
      </div>
      <div class="wf-box" style="background:#FFFDF7">${escHtml(pv.prompt)}</div>
      ${interactiveHtml}
      ${hintsHtml}
      <div class="wf-row" style="justify-content:space-between;margin-top:10px">
        <span style="color:${pv.solved ? '#245724' : '#8C3424'};font-weight:700">${escHtml(v.feedback)}</span>
        ${pv.solved ? `<button type="button" class="primary" data-act="go-journal">收下感悟返回手账</button>` : `<button type="button" class="primary" data-act="layton-submit">提交答案</button>`}
      </div>`;
  }

  private renderExpeditionView(v: Extract<PuzzleViewState, { kind: 'expedition' }>): void {
    const ev = expeditionView(v.state, v.level);
    const hasDiagram = v.level.journalDiagramClueId ? hasClue(this.host.getJournal(), v.level.journalDiagramClueId) : true;
    const cellPx = Math.max(26, Math.min(40, Math.floor(420 / Math.max(ev.width, ev.height))));
    const cw = ev.width * cellPx;
    const ch = ev.height * cellPx;

    let actionStrip = '';
    if (ev.phase === 'escape' && ev.qte) {
      actionStrip = `<div data-role="exp-qte-slot">${renderQteFromExpedition(ev.qte, v.qteCursor, v.qteSeqIdx, v.qteElapsed, this.host.getDifficulty())}</div>`;
    } else if (ev.phase === 'failed') {
      actionStrip = `<div class="wf-box"><button type="button" class="primary" data-act="exp-retry-escape">重整态势再次冲出遗迹</button></div>`;
    } else if (ev.phase === 'escaped') {
      actionStrip = `<div class="wf-box" style="border-color:#245724;background:#DCEBD9">
        <b>成功脱险！</b>获得发现物「${escHtml(v.level.rewards.trinket.zh)}」，声望提升！
        <button type="button" class="primary" data-act="go-journal">返回航海手账</button>
      </div>`;
    } else {
      actionStrip = `<div class="wf-box">
        <div class="wf-row" style="margin-bottom:6px">
          <button type="button" data-act="exp-move" data-dir="n">↑ 北</button>
          <button type="button" data-act="exp-move" data-dir="s">↓ 南</button>
          <button type="button" data-act="exp-move" data-dir="w">← 西</button>
          <button type="button" data-act="exp-move" data-dir="e">→ 东</button>
          <button type="button" class="primary" data-act="exp-interact">交互水闸 / 铜镜 [E]</button>
          <button type="button" data-act="exp-reset">重置谜题 [R]</button>
        </div>
        <div style="font-size:12px">机关进度：水闸 <b>${ev.leverProgress}/${ev.leverTotal}</b> · 碎石警报 ${ev.rockfallWarnings} · 步数 ${v.state.steps}</div>
      </div>`;
    }

    this.card.innerHTML = `<div class="wf-modal-head">
        <h2>2D 古遗迹勘探 · 《${escHtml(v.level.zh)}》</h2>
        <div class="wf-row">
          <button type="button" data-act="exp-diagram">${v.showDiagram ? '收起手账图纸' : '翻看手账图纸'}</button>
          <button type="button" data-act="go-journal">手账</button>
          <button type="button" data-act="close">撤出 [Esc]</button>
        </div>
      </div>
      <div class="qmx-ruin-wrap">
        <canvas data-role="exp-canvas" width="${cw}" height="${ch}" style="border:2px solid #5C4630;border-radius:6px;background:#1C1510"></canvas>
        <div>
          <div class="wf-box" style="background:#FFFDF7">${escHtml(v.level.synopsis)}</div>
          ${v.showDiagram
            ? `<div class="wf-box wf-box-clue"><b>手账机关图纸对照：</b>${hasDiagram ? escHtml(v.level.journalDiagramHint) : '尚未抄录本遗迹的手绘水闸图纸，可前往港务所/公会查访或观察石渠流向推演。'}</div>`
            : ''}
          ${actionStrip}
          <div class="wf-box" style="margin-top:8px;color:#4C2314"><b>现场动态：</b>${escHtml(v.logText)}</div>
        </div>
      </div>`;

    this.drawExpeditionCanvas(ev, cellPx);
  }

  private updateExpeditionQteDom(): void {
    if (!this.view || this.view.kind !== 'expedition') return;
    const slot = this.card.querySelector('[data-role="exp-qte-slot"]');
    const qte = currentEscapeChallenge(this.view.state);
    if (!slot || !qte) return;
    slot.innerHTML = renderQteFromExpedition(qte, this.view.qteCursor, this.view.qteSeqIdx, this.view.qteElapsed, this.host.getDifficulty());
  }

  private drawExpeditionCanvas(ev: ReturnType<typeof expeditionView>, cellPx: number): void {
    const canvas = this.card.querySelector('[data-role="exp-canvas"]') as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let y = 0; y < ev.height; y++) {
      for (let x = 0; x < ev.width; x++) {
        const cell = ev.cells[y * ev.width + x]!;
        const px = x * cellPx;
        const py = y * cellPx;
        const pad = Math.max(2, Math.floor(cellPx * 0.14));

        // Ground base
        ctx.fillStyle = cell.tile === 'wall' ? '#5C4630' : cell.tile === 'water' ? '#1E4492' : cell.tile === 'shallow' ? '#95B5C7' : cell.tile === 'pit' ? '#1B1410' : '#E6D9B8';
        ctx.fillRect(px, py, cellPx, cellPx);
        ctx.strokeStyle = 'rgba(92,70,48,0.22)';
        ctx.strokeRect(px, py, cellPx, cellPx);

        if (cell.beam) {
          ctx.fillStyle = 'rgba(255, 210, 90, 0.36)';
          ctx.fillRect(px, py, cellPx, cellPx);
        }

        if (cell.tile === 'pressure-plate') {
          ctx.strokeStyle = '#A77D22';
          ctx.lineWidth = 2;
          ctx.strokeRect(px + pad, py + pad, cellPx - pad * 2, cellPx - pad * 2);
        } else if (cell.tile === 'movable-block') {
          ctx.fillStyle = '#8F7A5D';
          ctx.fillRect(px + pad, py + pad, cellPx - pad * 2, cellPx - pad * 2);
          ctx.strokeStyle = '#342314';
          ctx.strokeRect(px + pad, py + pad, cellPx - pad * 2, cellPx - pad * 2);
        } else if (cell.tile === 'lever') {
          ctx.fillStyle = '#A77D22';
          ctx.fillRect(px + cellPx * 0.35, py + cellPx * 0.25, cellPx * 0.3, cellPx * 0.5);
        } else if (cell.tile === 'water-gate') {
          ctx.fillStyle = '#4C2314';
          ctx.fillRect(px + 2, py + cellPx * 0.35, cellPx - 4, cellPx * 0.3);
        } else if (cell.tile === 'stone-door' && !cell.open) {
          ctx.fillStyle = '#735B44';
          ctx.fillRect(px + 2, py + 2, cellPx - 4, cellPx - 4);
        } else if (cell.tile === 'mirror') {
          ctx.strokeStyle = '#2A5C8F';
          ctx.lineWidth = 3;
          ctx.beginPath();
          if (cell.slant === '/') {
            ctx.moveTo(px + pad, py + cellPx - pad);
            ctx.lineTo(px + cellPx - pad, py + pad);
          } else {
            ctx.moveTo(px + pad, py + pad);
            ctx.lineTo(px + cellPx - pad, py + cellPx - pad);
          }
          ctx.stroke();
        } else if (cell.tile === 'sunbeam-source' || cell.tile === 'light-sensor') {
          ctx.fillStyle = cell.tile === 'sunbeam-source' || cell.lit ? '#C9A24C' : '#6B5C49';
          ctx.beginPath();
          ctx.arc(px + cellPx / 2, py + cellPx / 2, cellPx * 0.28, 0, Math.PI * 2);
          ctx.fill();
        } else if (cell.tile === 'treasure') {
          ctx.fillStyle = '#C9A24C';
          ctx.fillRect(px + pad, py + pad + 3, cellPx - pad * 2, cellPx - pad * 2 - 3);
        } else if (cell.tile === 'exit') {
          ctx.fillStyle = '#245724';
          ctx.fillRect(px + pad, py + pad, cellPx - pad * 2, cellPx - pad * 2);
        }
      }
    }

    // Player + warm lantern aura
    const plx = (ev.player.x + 0.5) * cellPx;
    const ply = (ev.player.y + 0.5) * cellPx;
    const grad = ctx.createRadialGradient(plx, ply, cellPx * 0.2, plx, ply, cellPx * 3.2);
    grad.addColorStop(0, 'rgba(255, 224, 140, 0.28)');
    grad.addColorStop(1, 'rgba(20, 14, 8, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#1E4492';
    ctx.beginPath();
    ctx.arc(plx, ply, cellPx * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#F7F3E8';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function renderQteFromExpedition(
  qte: NonNullable<ReturnType<typeof currentEscapeChallenge>>,
  cursor: number,
  seqIdx: number,
  elapsed: number,
  difficulty: QteDifficulty,
): string {
  return renderQteBarHtml({
    label: qte.prompt,
    kind: qte.kind,
    difficulty,
    cursor,
    greenStart: qte.greenStart,
    greenEnd: qte.greenEnd,
    perfectStart: qte.perfectStart,
    perfectEnd: qte.perfectEnd,
    keys: qte.keys,
    keyIndex: seqIdx,
    remainingSec: Math.max(0, qte.timeLimitSec - elapsed),
    timeLimitSec: qte.timeLimitSec,
    actPrefix: 'exp-qte',
  });
}

function buildLaytonAnswer(v: Extract<PuzzleViewState, { kind: 'layton' }>): PuzzleAnswer {
  switch (v.puzzle.kind) {
    case 'scale-balance': {
      const left: number[] = [];
      const right: number[] = [];
      v.puzzle.weights.forEach((_, i) => {
        if (v.scaleAssign[i] === 'left') left.push(i);
        else if (v.scaleAssign[i] === 'right') right.push(i);
      });
      return { left, right };
    }
    case 'astrolabe-dial':
      return { value: v.dialValue };
    case 'compass-route':
      return { moves: v.routeMoves };
    case 'cipher-ledger':
      return { text: v.cipherText };
    case 'logic-choice':
      return { choiceId: v.choiceId };
  }
}

function keyToCompass(k: string): CompassDir | null {
  if (k === 'ArrowUp' || k === 'w' || k === 'W') return 'n';
  if (k === 'ArrowDown' || k === 's' || k === 'S') return 's';
  if (k === 'ArrowRight' || k === 'd' || k === 'D') return 'e';
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') return 'w';
  return null;
}

function normalizeSeqKey(k: string): string | null {
  if (k === 'ArrowUp' || k === 'w' || k === 'W') return 'ArrowUp';
  if (k === 'ArrowDown' || k === 's' || k === 'S') return 'ArrowDown';
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') return 'ArrowLeft';
  if (k === 'ArrowRight' || k === 'd' || k === 'D') return 'ArrowRight';
  if (k === ' ' || k === 'Enter') return 'Space';
  return null;
}
