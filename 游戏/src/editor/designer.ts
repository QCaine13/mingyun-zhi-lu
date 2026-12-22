// In-app port designer (dev only). Every edit is a PortOp batch through applyOps (same semantics
// as the agents' MCP tools); one user action = one undo step; the file on disk is the shared truth.
import * as THREE from 'three';
import type { App } from '../game/app';
import { PortConflictError, PortInvalidError, type PortSummary } from '../game/portStore';
import { analyzeLayout, type Analysis } from '../port/analyze';
import { LayoutError, NPC_BUDGETS, MAX_GRID, MAX_LEVEL, MAX_VARIANT, doorCell, isAnchoredProp, isFreeProp, isFunctionalKind, propFootprint, type Building, type BuildingInput, type CellType, type Period, type PortLayout, type Prop, type PropType, type Side, type SpotKind, type StyleId } from '../port/layout';
import { applyOps, createPort, type PortOp } from '../port/ops';
import { DEFAULT_VIEW_CELLS } from '../port/camera';
import { toRaw } from '../port/format';
import { validateLayout } from '../port/layout';
import {
  BUILDING_FEATURES, BUILDING_KINDS, EDGE_TYPES, FACINGS, GROUND_TYPES, NPC_PALETTES, npcArchetypes, PROP_ROTATIONS, RISES, ROOF_TILES, ROOF_TYPES, SIDES, STYLES, WALL_STYLES, isPropType, propInfo, propTraits, propTypes, type PropParamSpec,
} from '../port/styles';
import { TIME_NAMES, type TimeName } from '../render/lighting';
import { brushCells, clipCells, groundEdit, lineCells, runCells, shapeCells, strokeOp, type Cell, type ElevationMode, type StrokeShape } from './brush';
import { applyLenient, deleteOps, describeCell, duplicate, footprint, friendly, moveOps, movedSel, npcIndex, presetFor, propsLost, resolveSel, sameSel, selOf, tryOps, warningTarget, type Sel } from './edit';
import { anchorForOp, describeAnchor, endPoint, faceHit, isPole, nearerEnd, poleAt, propsOnBuilding, sagPoints, spanLen, spanSag, type EndAnchor } from './anchors';
import { CATEGORY_HUE, PLACEMENT_BADGE, coerceParam, enumOptions, paramPatch, paramValues, propPalette } from './props';
import { dragRect, nextZoneId, rectBetween, rectEdgeAt, targetFromPick, zoneHue, zoneLabelCell, zonesAt } from './people';
import { archetypeGrid, archetypeThumb, routineEditor, zonePanel, type PickRequest, type UiCtx } from './peopleUi';
import { FINDING_ZH, STEP_ZH, runCrowdCheck, type CrowdReport } from './crowdCheck';
import { SPOT_GLYPH, SPOT_KIND_HELP, SPOT_KIND_LABEL, lanternRound, liveMix, mixText, nextSpotId, placeOf, spotAt, spotFormAt, spotName, verbOfKind, zhFinding } from './spots';
import { spotKindChips, spotPanel } from './peopleUi';
import { Workshop } from './workshop/workshop';
import { History } from './history';
import { Overlays } from './overlays';
import { boxOf, buildingBase, pick, rayPlaneY, type GroundHit, type Pickable, type Ray } from './picking';
import { CSS, button, checkbox, el, isTyping, numberInput, regOptions, row, select, stepper, textInput, type Option } from './ui';

type ToolId = 'select' | 'ground' | 'elevation' | 'fill' | 'building' | 'prop' | 'stairs' | 'npc' | 'zone' | 'spot' | 'spawn' | 'eraser';

const TOOLS: { id: ToolId; label: string; key: string; tip: string }[] = [
  { id: 'select', label: '选择', key: 'V', tip: '点击选择，拖动移动，方向键微调，Delete 删除，Ctrl+D 复制' },
  { id: 'ground', label: '地面', key: 'G', tip: '拖动涂地面；Shift 拖矩形，Alt 拖直线；[ ] 改笔刷大小' },
  { id: 'elevation', label: '高程', key: 'L', tip: '拖动抬高/降低/设为某层；Shift 矩形，Alt 直线' },
  { id: 'fill', label: '填充', key: 'K', tip: '点击填充同类地面区域' },
  { id: 'building', label: '建筑', key: 'B', tip: '拖出占地创建建筑（点击用模板尺寸）' },
  { id: 'prop', label: '道具', key: 'P', tip: '点击放置；拖动按间距放一排；船放在水面；挂墙的点墙面；拉绳的先后点两个挂点；R 旋转' },
  { id: 'stairs', label: '楼梯', key: 'T', tip: '点击放楼梯（自动朝向较高的邻格）' },
  { id: 'npc', label: '人物', key: 'N', tip: '点击放一个固定人物（选好人物种类）；选中后在右侧编日程' },
  { id: 'zone', label: '区域', key: 'Z', tip: '拖出矩形新建区域；点区域选中；拖选中区域的边调大小、拖中间挪动；Shift 拖动给选中区域加一块' },
  { id: 'spot', label: '活动点', key: 'H', tip: '点一格放活动点（人在那里卖货、坐、聊天、干活）；挨着摊位 / 墙放会自动贴附；拖动已有的点换位置' },
  { id: 'spawn', label: '出生', key: 'O', tip: '点击设出生点' },
  { id: 'eraser', label: '橡皮', key: 'X', tip: '点击删除物体；拖动框选删除' },
];

const TIME_LABEL: Record<TimeName, string> = { dawn: '黎明', day: '白昼', dusk: '黄昏', night: '夜晚' };
const lab = <T extends { id: unknown; label: string }>(reg: readonly T[], id: unknown) => reg.find((r) => r.id === id)?.label ?? String(id);

interface Drag {
  kind: 'stroke' | 'move' | 'resize' | 'footprint' | 'propRun' | 'eraseRect' | 'pan' | 'slide' | 'zoneNew' | 'zoneEdit' | 'spotMove';
  /** slide: screen point of the press (sliding starts after a few pixels) */
  sx?: number;
  sy?: number;
  /** slide: which span end (0 / 1) or the attach (-1); zoneEdit: rect index */
  end?: number;
  zone?: string;
  base: PortLayout;
  start: Cell;
  last: Cell;
  shape?: StrokeShape;
  /** move/resize: plane height + starting point */
  planeY?: number;
  p0?: { x: number; z: number };
  sel?: Sel;
  edges?: { l: boolean; r: boolean; t: boolean; b: boolean };
  /** pan: grabbed world point */
  grab?: THREE.Vector3;
  preview?: PortLayout | null;
  problem?: string;
  moved?: boolean;
  dx?: number;
  dz?: number;
  newSel?: Sel | null;
  button: number;
}

const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

export class Designer {
  active = false;
  private history: History;
  private saved: PortLayout;
  private sel: Sel | null = null;
  private tool: ToolId = 'select';
  private drag: Drag | null = null;
  private hover: { ground: GroundHit | null; target: Pickable | null } | null = null;
  private mouse = { x: 0, y: 0, inside: false };
  private keys = new Set<string>();
  private overlays = new Overlays();
  private analysis: Analysis | null = null;
  private ports: PortSummary[] = [];
  private conflict: { rev: string | null; reason: 'save' | 'external' } | null = null;
  private returnCam: { target: THREE.Vector3; distance: number; yawSteps: number; pitch: number } | null = null;
  private prevDof = true;
  private time = 0;
  // tool options
  private o = {
    ground: 'cobble' as CellType,
    size: 1,
    elev: 'raise' as ElevationMode,
    level: 2,
    fillSame: false,
    prop: 'lantern' as PropType,
    spacing: 3,
    /** per prop type: parameter values chosen in the tool panel (others take their defaults) */
    params: {} as Record<string, Record<string, string | number>>,
    rot: 0,
    /** wall props / wall span ends: height above the building base */
    wallH: 2.6,
    /** roof props: height above the wall top */
    roofH: 1,
    /** span poles: height */
    poleH: 3,
    propFilter: '',
    npcArchetype: 'townsman',
    spotKind: 'sell' as SpotKind,
    /** a new / moved spot binds to the stall or wall beside it */
    spotBind: true,
    rise: 'auto' as string,
    stairsHeight: 0.5,
    npcFacing: 'down',
    npcPalette: 'teal',
    tpl: { kind: 'house', w: 3, d: 3, floors: 2, roof: 'gable', roofTile: 'terracotta', wall: 'plaster', door: 'south', litWindows: true } as Omit<BuildingInput, 'x' | 'z'>,
    tplStyle: '' as string,
  };
  // preview throttling
  private lastBuildMs = 0;
  private lastBuildAt = 0;
  private pendingPreview: PortLayout | null = null;
  private previewTimer = 0;
  // DOM
  private root: HTMLDivElement;
  private top!: HTMLDivElement;
  private left!: HTMLDivElement;
  private right!: HTMLDivElement;
  private bottom!: HTMLDivElement;
  private labels!: HTMLDivElement;
  private tip!: HTMLDivElement;
  private toastEl!: HTMLDivElement;
  private banner: HTMLDivElement | null = null;
  private issuesEl: HTMLDivElement | null = null;
  private helpEl: HTMLDivElement | null = null;
  private dialog: HTMLDivElement | null = null;
  private toggleBtn!: HTMLDivElement;
  private statusCell!: HTMLSpanElement;
  private statusMsg!: HTMLSpanElement;
  private statusIssues!: HTMLButtonElement;
  private tipTimer = 0;
  private toastTimer = 0;
  private labelPool: HTMLDivElement[] = [];
  private lvPool: HTMLDivElement[] = [];
  private raycaster = new THREE.Raycaster();
  /** span tool: the first end, waiting for the second click */
  private spanStart: { type: string; anchor: EndAnchor } | null = null;
  /** hover preview of the prop tool (wall / roof / span): cache key + result */
  private propHoverKey = '';
  /** picking a routine target / patrol path on the map */
  private picker: (PickRequest & { cells?: [number, number][] }) | null = null;
  private pickEl: HTMLDivElement | null = null;
  /** crowd preview + check */
  private crowd: { report: CrowdReport | null; for: PortLayout | null; running: boolean; error: string | null } = { report: null, for: null, running: false, error: null };
  private checkEl: HTMLDivElement | null = null;
  private previewEl!: HTMLSpanElement;
  private headEl!: HTMLSpanElement;
  private mixEl!: HTMLSpanElement;
  private headT = 0;
  private lastRay: Ray | null = null;
  private panelKey = '';
  private cellTone: 'ok' | 'bad' = 'ok';
  private hoverLines: { pts: [number, number, number][]; color?: number }[] = [];
  private zonePool: HTMLDivElement[] = [];
  private spotPool: HTMLDivElement[] = [];
  /** the prop workshop (道具工坊): borrows the view while open */
  readonly workshop: Workshop;
  /** the port file changed on disk while the workshop was open (reload it on the way back) */
  private pendingReload = false;

  constructor(private app: App) {
    this.history = new History(app.layout);
    this.saved = app.layout;
    const style = el('style', {}, CSS);
    document.head.append(style);
    this.root = el('div', { class: 'pd' });
    document.body.append(this.root);
    this.buildChrome();
    this.installEvents();
    app.externalChangeGuard = () => !this.dirty && !this.drag && !this.workshop?.isOpen;
    this.workshop = new Workshop(app, {
      exit: () => this.leaveWorkshop(),
      layout: () => this.layout,
      portId: () => this.app.portId,
      refresh: () => {
        // a prop definition changed on disk: rebuild the view so the port shows its new look
        if (this.workshop.isOpen) return;
        this.app.setLayout(this.layout, { keepPlayer: true });
      },
    });
    app.on('layout', (e) => {
      if (e.source !== 'external') return;
      // a clean external change was reloaded by the app: make it an undoable step and the new saved state
      const L = this.history.commit(e.layout, '外部修改（磁盘）');
      this.saved = L;
      this.revalidateSel();
      this.toast(`已载入磁盘上的修改：${this.app.portId}（${this.app.rev ?? '?'}）`);
      this.afterChange(false);
    });
    app.on('external-change', (e) => {
      if (this.workshop?.isOpen && e.current && !e.reloaded && e.rev !== this.app.rev) this.pendingReload = true;
      if (!e.current || e.reloaded || e.rev === this.app.rev) {
        if (!e.current) this.refreshPorts();
        return;
      }
      if (this.dirty || this.drag) {
        this.conflict = { rev: e.rev, reason: 'external' };
        this.showConflict();
      }
    });
    app.beforeCamera.add((dt) => this.tick(dt));
    app.beforeRender.add(() => this.positionLabels());
    window.addEventListener('beforeunload', (e) => {
      if (this.dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
    this.refreshPorts();
    this.checkDraft();
  }

  // ======================================================================= drafts
  // Unsaved work survives page reloads (e.g. a dev-server full reload): the working layout is
  // mirrored to localStorage while dirty and offered back on the next load of the same port.
  private draftTimer = 0;
  private draftKey(id = this.app.portId): string {
    return `qimingxing:draft:${id}`;
  }
  private scheduleDraft(): void {
    clearTimeout(this.draftTimer);
    const id = this.app.portId;
    this.draftTimer = window.setTimeout(() => {
      try {
        if (this.dirty) localStorage.setItem(this.draftKey(id), JSON.stringify({ baseRev: this.app.rev, at: Date.now(), raw: toRaw(this.layout) }));
        else localStorage.removeItem(this.draftKey(id));
      } catch {
        /* storage unavailable: no drafts */
      }
    }, 300);
  }
  private checkDraft(): void {
    let d: { baseRev: string | null; at: number; raw: unknown } | null = null;
    try {
      d = JSON.parse(localStorage.getItem(this.draftKey()) ?? 'null');
    } catch {
      d = null;
    }
    if (!d) return;
    let L: PortLayout;
    try {
      L = validateLayout(d.raw);
    } catch {
      return void localStorage.removeItem(this.draftKey());
    }
    const when = new Date(d.at).toLocaleString('zh-CN', { hour12: false });
    const restore = () => {
      this.history.commit(L, '恢复未保存的草稿');
      this.hideBanner();
      this.afterChange(true);
      this.toast(`已恢复 ${when} 的未保存修改`);
    };
    if (d.baseRev === this.app.rev) return restore();
    this.setBanner(
      el('span', {}, `发现 ${when} 未保存的草稿，但磁盘上的文件之后被修改过（${d.baseRev ?? '?'} → ${this.app.rev ?? '?'}）。`),
      button('恢复草稿', () => {
        this.app.rev = d.baseRev; // so the next save reports the conflict instead of overwriting silently
        restore();
        this.msg('草稿基于旧版本：保存时会提示冲突，可选择覆盖');
      }, { class: 'primary' }),
      button('丢弃草稿', () => {
        localStorage.removeItem(this.draftKey());
        this.hideBanner();
      }, { class: 'danger' }),
    );
  }

  // ======================================================================= state
  get layout(): PortLayout {
    return this.history.current;
  }
  get dirty(): boolean {
    return this.history.current !== this.saved;
  }

  /** Apply ops to the working layout as one undo step. Returns false (and shows why) if rejected. */
  private commitOps(ops: PortOp[], label: string, coalesce?: string, newSel?: Sel | null): boolean {
    const r = tryOps(this.layout, ops);
    if (!r.ok) {
      this.problem(friendly(r.problem));
      return false;
    }
    const direct = new Set(ops.flatMap((o) => (o.op === 'removeProp' && o.id !== undefined ? [o.id] : [])));
    const lost = propsLost(this.layout, r.layout, direct);
    this.commitLayout(r.layout, label, coalesce, newSel);
    if (lost.length) this.toast(`同时删除了挂在上面的 ${lost.length} 个道具：${lost.map((q) => `${this.typeLabel(q.type)} ${q.id}`).join('、')}（可撤销）`);
    return true;
  }

  private commitLayout(L: PortLayout, label: string, coalesce?: string, newSel?: Sel | null): void {
    if (L === this.layout || sameContent(L, this.layout)) {
      this.show(this.layout, true);
      if (newSel !== undefined) this.sel = newSel;
      this.afterSelect();
      this.msg(`${label}：没有变化`);
      return;
    }
    this.history.commit(L, label, coalesce);
    if (newSel !== undefined) this.sel = newSel;
    this.revalidateSel();
    this.afterChange(true);
    this.msg(`${label}`);
  }

  private afterChange(rebuild: boolean): void {
    if (rebuild) this.show(this.layout, true);
    this.scheduleDraft();
    this.overlays.setLayout(this.layout);
    this.propHoverKey = '';
    this.refreshZones();
    this.refreshLines();
    this.scheduleAnalysis();
    this.renderTop();
    this.renderRight();
    this.updateSelectionBox();
  }

  private revalidateSel(): void {
    const s = this.sel;
    if (s?.kind === 'zone') {
      if (!this.layout.zones.some((z) => z.id === s.id)) this.sel = null;
    } else if (s?.kind === 'spot') {
      if (!this.layout.spots.some((q) => q.id === s.id)) this.sel = null;
    } else if (s && !resolveSel(this.layout, s)) this.sel = null;
  }

  private typeLabel(type: string): string {
    return isPropType(type) ? propInfo(type).label : type;
  }

  /** Show a layout in the 3D view (throttled while dragging unless `now`). */
  private show(L: PortLayout, now = false): void {
    if (now) {
      this.pendingPreview = null;
      clearTimeout(this.previewTimer);
      this.previewTimer = 0;
    }
    if (L === this.app.view.layout) return;
    const t = performance.now();
    const gap = Math.max(16, this.lastBuildMs * 2.5);
    // slow rebuilds (big maps): while dragging, rebuild only once the pointer rests (overlays still follow live)
    if (!now && this.lastBuildMs > 50) {
      this.pendingPreview = L;
      clearTimeout(this.previewTimer);
      this.previewTimer = window.setTimeout(() => {
        this.previewTimer = 0;
        const p = this.pendingPreview;
        this.pendingPreview = null;
        if (p && this.drag) this.show(p, true);
      }, 260);
      return;
    }
    if (!now && t - this.lastBuildAt < gap) {
      this.pendingPreview = L;
      if (!this.previewTimer) this.previewTimer = window.setTimeout(() => {
        this.previewTimer = 0;
        const p = this.pendingPreview;
        this.pendingPreview = null;
        if (p) this.show(p, true);
      }, gap - (t - this.lastBuildAt));
      return;
    }
    this.pendingPreview = null;
    clearTimeout(this.previewTimer);
    this.previewTimer = 0;
    try {
      const s = this.app.setLayout(L, { keepPlayer: true });
      this.lastBuildMs = s.ms;
    } catch (e) {
      this.problem(`重建失败：${e instanceof Error ? e.message : String(e)}`);
    }
    this.lastBuildAt = performance.now();
    this.overlays.setLayout(L);
  }

  private undo(): void {
    if (this.drag) return;
    const label = this.history.undoLabel;
    const L = this.history.undo();
    if (!L) return this.msg('没有可撤销的操作');
    this.revalidateSel();
    this.afterChange(true);
    this.msg(`已撤销：${label}`);
  }
  private redo(): void {
    if (this.drag) return;
    const L = this.history.redo();
    if (!L) return this.msg('没有可重做的操作');
    this.revalidateSel();
    this.afterChange(true);
    this.msg(`已重做：${this.history.undoLabel}`);
  }

  // ======================================================================= open / close
  open(): void {
    if (this.active) return;
    this.active = true;
    const app = this.app;
    app.input.enabled = false;
    this.prevDof = app.post.settings.dof;
    app.post.settings.dof = false;
    // the designer always shows the working layout
    this.show(this.layout, true);
    app.setMode('edit');
    app.view.scene.add(this.overlays.group);
    if (this.returnCam) {
      const c = this.returnCam;
      app.cam.setYawSteps(c.yawSteps, true);
      app.cam.setPitch(c.pitch, true);
      app.cam.setDistance(c.distance, true);
      app.cam.setTarget(c.target.x, c.target.z, c.target.y, true);
    } else {
      app.cam.setYawSteps(0, true);
      app.cam.setPitch('edit', true);
      this.root.style.display = '';
      this.frame(true);
      app.cam.snap();
    }
    this.root.style.display = '';
    this.toggleBtn.style.display = 'none';
    const hint = document.getElementById('hint');
    if (hint) hint.style.display = 'none';
    this.overlays.setLayout(this.layout);
    this.afterChange(false);
    this.setUrl();
  }

  /** Leave the designer for play mode (play-test the working layout). */
  close(from: 'spawn' | 'cursor' = 'spawn'): void {
    if (!this.active) return;
    this.cancelDrag();
    const app = this.app;
    const c = app.cam;
    this.returnCam = { target: c.goal, distance: c.goalDistance, yawSteps: Math.round(c.yawDegrees / 90), pitch: c.goalPitchDegrees };
    this.active = false;
    this.root.style.display = 'none';
    this.toggleBtn.style.display = '';
    this.overlays.group.removeFromParent();
    this.labels.replaceChildren();
    this.labelPool = [];
    this.lvPool = [];
    this.zonePool = [];
    this.spotPool = [];
    app.post.settings.dof = this.prevDof;
    app.setMode('play'); // restores the play camera's own yaw and zoom
    const L = this.layout;
    const g = this.hover?.ground;
    const ok = from === 'cursor' && g && g.inGrid && app.teleport(g.cx + 0.5, g.cz + 0.5);
    if (!ok) app.teleport(L.spawn.x, L.spawn.z);
    c.snap(app.focusPoint());
    app.input.enabled = true;
    const hint = document.getElementById('hint');
    if (hint) hint.style.display = '';
    this.setUrl();
  }

  private setUrl(): void {
    const u = new URL(location.href);
    u.searchParams.set('port', this.app.portId);
    if (this.active) u.searchParams.set('edit', '1');
    else u.searchParams.delete('edit');
    history.replaceState(null, '', u);
  }

  // ======================================================================= workshop
  /** Opens the prop workshop (optionally on one definition): the designer steps aside and lends it the view. */
  openWorkshop(id?: string): void {
    if (this.workshop.isOpen) return;
    if (!this.active) this.open();
    this.cancelDrag();
    if (this.picker) this.endPick();
    this.active = false;
    this.root.style.display = 'none';
    this.overlays.group.removeFromParent();
    this.labels.replaceChildren();
    this.labelPool = [];
    this.lvPool = [];
    this.zonePool = [];
    this.spotPool = [];
    this.workshop.open(id);
  }

  private leaveWorkshop(): void {
    this.active = true;
    this.root.style.display = '';
    this.app.view.scene.add(this.overlays.group);
    this.app.setLayout(this.layout, { keepPlayer: true });
    this.lastBuildAt = performance.now();
    this.afterChange(false);
    if (this.pendingReload) {
      this.pendingReload = false;
      if (!this.dirty) void this.loadDisk();
      else {
        this.conflict = { rev: this.app.rev, reason: 'external' };
        this.showConflict();
      }
    }
  }

  // ======================================================================= chrome
  private buildChrome(): void {
    this.top = el('div', { class: 'pd-panel pd-top' });
    this.left = el('div', { class: 'pd-panel pd-left' });
    this.right = el('div', { class: 'pd-panel pd-right' });
    this.bottom = el('div', { class: 'pd-panel pd-bottom' });
    this.labels = el('div', { class: 'pd-labels' });
    this.tip = el('div', { class: 'pd-tip', style: 'display:none' });
    this.toastEl = el('div', { class: 'pd-panel pd-toast', style: 'opacity:0' });
    this.statusCell = el('span', { class: 'dim' });
    this.statusMsg = el('span');
    this.statusIssues = button('', () => this.toggleIssues());
    this.statusIssues.style.marginLeft = 'auto';
    this.previewEl = el('span', { class: 'pd-preview' });
    this.headEl = el('span', { class: 'dim', title: '现在场上的人数 / 这个时段应有的人数' });
    this.mixEl = el('span', { class: 'dim pd-mix', title: '现在场上的人在做什么（按日程动作）：干活 / 聊天 / 坐 / 搬运 / 巡逻 / 点灯 / 闲逛；「忙」= 不是闲逛和巡逻的人所占比例。全是闲逛 = 一个只有路人的港口。' });
    this.bottom.append(this.previewEl, this.statusCell, this.statusMsg, this.statusIssues);
    this.renderPreview();
    this.root.append(this.labels, this.top, this.left, this.right, this.bottom, this.tip, this.toastEl);
    this.root.style.display = 'none';
    this.toggleBtn = el('div', { class: 'pd pd-panel pd-toggle', title: 'Tab' }, '设计 · Tab');
    this.toggleBtn.addEventListener('click', () => this.open());
    document.body.append(this.toggleBtn);
    this.renderLeft();
    this.renderTop();
    this.renderRight();
  }

  private renderTop(): void {
    const app = this.app;
    const portOpts: Option<string>[] = this.ports.map((p) => ({ value: p.id, label: `${p.error ? '⚠ ' : ''}${p.name}（${p.id}）${p.width}×${p.depth}` }));
    if (!portOpts.some((o) => o.value === app.portId)) portOpts.unshift({ value: app.portId, label: `${this.layout.name}（${app.portId}）` });
    const picker = select(portOpts, app.portId, (id) => this.switchTo(id));
    picker.classList.add('pd-port');
    picker.title = '切换港口';
    const save = button(this.dirty ? '保存 ●' : '保存', () => void this.save(), { class: this.dirty ? 'primary' : '', title: 'Ctrl+S' });
    const rev = el('span', { class: 'dim pd-wide', title: '磁盘版本 (rev)' }, app.rev ?? '—');
    const undo = button('撤销', () => this.undo(), { title: `Ctrl+Z${this.history.undoLabel ? `：${this.history.undoLabel}` : ''}`, disabled: !this.history.canUndo });
    const redo = button('重做', () => this.redo(), { title: `Ctrl+Shift+Z / Ctrl+Y${this.history.redoLabel ? `：${this.history.redoLabel}` : ''}`, disabled: !this.history.canRedo });
    const times = TIME_NAMES.map((t, i) => button(TIME_LABEL[t].slice(0, 1), () => this.setTime(t), { class: app.view.lighting.timeName === t ? 'on' : '', title: `${TIME_LABEL[t]}（${i + 1}）` }));
    const pitchEdit = Math.round(app.cam.goalPitchDegrees) !== 38;
    this.top.replaceChildren(
      picker,
      button('新建', () => this.newDialog(), { title: '新建港口' }),
      button('复制', () => this.copyDialog(), { title: '另存为新港口' }),
      el('span', { class: 'sep' }),
      save,
      rev,
      undo,
      redo,
      el('span', { class: 'sep' }),
      ...times,
      el('span', { class: 'sep' }),
      button('⟲', () => this.app.cam.rotate(-1), { title: '向左转 90°（Q）' }),
      button('⟳', () => this.app.cam.rotate(1), { title: '向右转 90°（E）' }),
      button(pitchEdit ? '俯视' : '平视', () => this.togglePitch(), { title: '切换俯角 60° / 38°（R）' }),
      button('全览', () => this.frame(true), { title: '框住整个港口（Shift+F）' }),
      el('span', { class: 'sep' }),
      button('道具工坊', () => this.openWorkshop(), { title: '做 / 改道具的样子（道具定义）' }),
      el('span', { class: 'sep' }),
      button('试玩', () => this.close('spawn'), { title: '在当前（未保存）布局上试玩，从出生点开始；Tab 返回' }),
      button('▶光标', () => this.close('cursor'), { class: 'pd-wide', title: '从光标所在格开始试玩' }),
      el('span', { style: 'flex:1' }),
      button('？', () => this.toggleHelp(), { title: '快捷键' }),
      button('游玩 · Tab', () => this.close('spawn'), { title: '回到游玩模式（Tab）', class: 'pd-wide' }),
    );
  }

  private renderLeft(): void {
    const kids: Node[] = TOOLS.map((t) => {
      const b = button('', () => this.setTool(t.id), { class: `pd-tool ${this.tool === t.id ? 'on' : ''}`, title: `${t.label}（${t.key}）：${t.tip}` });
      b.append(el('span', {}, t.label), el('small', {}, t.key));
      return b;
    });
    kids.push(el('div', { style: 'flex:1' }));
    const tg = this.overlays.toggles;
    const mini = (k: keyof typeof tg, label: string, title: string) =>
      button(label, () => {
        tg[k] = !tg[k];
        this.overlays.setLayout(this.layout);
        this.refreshZones();
        this.renderLeft();
      }, { class: `pd-mini ${tg[k] ? 'on' : ''}`, title });
    kids.push(
      el('div', { class: 'dim', style: 'font-size:10px;text-align:center' }, '图层'),
      mini('grid', '网格', '格线'),
      mini('doors', '门格', '功能建筑的门前格'),
      mini('unreachable', '不可达', '从出生点走不到的格子'),
      mini('labels', '标签', '功能建筑名称'),
      mini('levels', '层数', '光标附近每格的高程层数'),
      mini('zones', '区域', '命名的区域（人群在里面活动）'),
      mini('spots', '活动点', '人干活、坐、聊天的点（只在设计器里显示）'),
      button('？键', () => this.toggleHelp(), { class: 'pd-mini', title: '快捷键一览（?）' }),
    );
    this.left.replaceChildren(...kids);
  }

  private setTool(t: ToolId): void {
    this.cancelDrag();
    if (this.picker) this.endPick();
    this.spanStart = null;
    this.overlays.setMarker(null);
    this.hoverLines = [];
    this.tool = t;
    this.refreshZones();
    this.refreshLines();
    this.renderLeft();
    this.renderRight();
    this.updateHoverOverlay();
    this.msg(TOOLS.find((q) => q.id === t)?.tip ?? '');
  }

  // ---------------------------------------------------------------- inspector
  private renderRight(): void {
    if (!this.active && this.right.childElementCount) return;
    const collapse = button(this.right.classList.contains('collapsed') ? '◀' : '▶', () => {
      this.right.classList.toggle('collapsed');
      this.renderRight();
    }, { class: 'pd-collapse', title: '收起/展开面板', style: 'position:absolute;right:4px;top:4px;height:20px;padding:0 4px' });
    const body: Node[] = [collapse];
    const target = this.sel && this.sel.kind !== 'zone' ? resolveSel(this.layout, this.sel) : null;
    const zsel = this.sel?.kind === 'zone' ? this.layout.zones.find((z) => z.id === (this.sel as { id: string }).id) : undefined;
    const ssel = this.sel?.kind === 'spot' ? this.layout.spots.find((q) => q.id === (this.sel as { id: string }).id) : undefined;
    const tools = this.tool !== 'select' && this.tool !== 'eraser' ? this.toolOptions() : [];
    // the selection first (what was just placed / clicked), the tool's options after it
    if (ssel) body.push(...spotPanel(this.ui, ssel, [button('聚焦', () => this.focusSpot(ssel.id), { title: 'F' }), button('删除', () => this.deleteSelection(), { class: 'danger', title: 'Delete' })]));
    else if (zsel) body.push(...zonePanel(this.ui, zsel, [button('聚焦', () => this.frame(false), { title: 'F' }), button('删除区域', () => this.deleteSelection(), { class: 'danger', title: 'Delete' })]));
    else if (target) body.push(...this.selectionPanel(target));
    if ((zsel || target || ssel) && tools.length) body.push(el('div', { class: 'pd-sepline' }));
    body.push(...tools);
    if (!zsel && !target && this.tool === 'zone') body.push(...this.zoneList());
    else if (!ssel && !target && this.tool === 'spot') body.push(...this.spotList());
    else if (!zsel && !target && (this.tool === 'select' || this.tool === 'eraser')) body.push(...this.portPanel());
    // keep scroll position across re-renders of the same panel; start at the top for a new one
    const panelKey = `${this.tool}|${JSON.stringify(this.sel)}`;
    const st = panelKey === this.panelKey ? this.right.scrollTop : 0;
    this.panelKey = panelKey;
    this.right.replaceChildren(...body);
    this.right.scrollTop = st;
  }

  private toolOptions(): Node[] {
    const o = this.o;
    const t = TOOLS.find((q) => q.id === this.tool);
    const out: Node[] = [el('h3', {}, `${t?.label ?? ''}工具`), el('div', { class: 'dim', style: 'margin-bottom:6px' }, t?.tip ?? '')];
    const sizeRow = () => row('笔刷大小', stepper(o.size, 1, 7, (v) => ((o.size = v), this.renderRight(), this.updateHoverOverlay())), el('span', { class: 'dim' }, '[ ]'));
    const chips = <T extends string | number>(opts: Option<T>[], v: T, set: (x: T) => void) =>
      el('div', { class: 'pd-chips' }, ...opts.map((op) => button(op.label, () => (set(op.value), this.renderRight(), this.updateHoverOverlay()), { class: op.value === v ? 'on' : '' })));
    switch (this.tool) {
      case 'ground':
        out.push(chips(regOptions(GROUND_TYPES), o.ground, (v) => (o.ground = v)), sizeRow());
        break;
      case 'elevation':
        out.push(
          chips<ElevationMode>([{ value: 'raise', label: '抬高 +1' }, { value: 'lower', label: '降低 −1' }, { value: 'set', label: '设为层' }], o.elev, (v) => (o.elev = v)),
          row('目标层', numberInput(o.level, (v) => (o.level = Math.max(0, Math.min(MAX_LEVEL, Math.round(v)))), { min: 0, max: MAX_LEVEL }), el('span', { class: 'dim' }, `×${this.layout.elevationStep}`)),
          sizeRow(),
          el('div', { class: 'dim' }, '提示：一次拖动每格只改一层；左侧“层数”图层显示附近各格层数。'),
        );
        break;
      case 'fill':
        out.push(chips(regOptions(GROUND_TYPES), o.ground, (v) => (o.ground = v)), checkbox('只填充同一高程', o.fillSame, (v) => (o.fillSame = v)));
        break;
      case 'building': {
        const tp = o.tpl;
        const upd = (p: Partial<BuildingInput>) => (Object.assign(tp, p), this.renderRight());
        out.push(
          el('h4', {}, '快速预设'),
          el('div', { class: 'pd-chips' }, ...BUILDING_KINDS.map((k) => button(k.label, () => upd(presetFor(k.id)), { class: tp.kind === k.id ? 'on' : '' }))),
          el('h4', {}, '模板'),
          row('类型', select(regOptions(BUILDING_KINDS), tp.kind, (v) => upd({ kind: v }))),
          row('风格', select([{ value: '', label: '继承港口风格' }, ...regOptions(STYLES)], o.tplStyle as string, (v) => ((o.tplStyle = v), this.renderRight()))),
          row('墙', select(regOptions(WALL_STYLES), tp.wall, (v) => upd({ wall: v }))),
          row('屋顶', select(regOptions(ROOF_TYPES), tp.roof, (v) => upd({ roof: v }))),
          row('瓦', select(regOptions(ROOF_TILES), tp.roofTile, (v) => upd({ roofTile: v }))),
          row('层数', stepper(tp.floors, 1, 6, (v) => upd({ floors: v }))),
          row('门朝向', select(regOptions(SIDES), tp.door, (v) => upd({ door: v }))),
          row('点击尺寸', numberInput(tp.w, (v) => upd({ w: Math.max(1, Math.min(32, Math.round(v))) }), { min: 1, max: 32 }), '×', numberInput(tp.d, (v) => upd({ d: Math.max(1, Math.min(32, Math.round(v))) }), { min: 1, max: 32 })),
          checkbox('夜间亮窗', !!tp.litWindows, (v) => upd({ litWindows: v })),
        );
        break;
      }
      case 'prop':
        out.push(...this.propToolOptions());
        break;
      case 'stairs':
        out.push(
          row('上升方向', select<string>([{ value: 'auto', label: '自动（朝较高邻格）' }, ...RISES.map((r) => ({ value: r.id as string, label: r.label }))], o.rise, (v) => (o.rise = v))),
          row('高度', numberInput(o.stairsHeight, (v) => (o.stairsHeight = Math.max(0.05, Math.min(1, v))), { min: 0.05, max: 1, step: 0.05 }), el('span', { class: 'dim' }, '自动时按高差')),
        );
        break;
      case 'npc':
        out.push(
          el('h4', {}, '放什么人'),
          archetypeGrid(o.npcArchetype, (id) => ((o.npcArchetype = id), this.renderRight())),
          row('朝向', select(regOptions(FACINGS), o.npcFacing, (v) => (o.npcFacing = v))),
          row('配色', select(regOptions(NPC_PALETTES), o.npcPalette, (v) => (o.npcPalette = v)), el('span', { class: 'dim' }, '无人物图时')),
          el('div', { class: 'dim' }, '点一块空地放下（每格一人，不能站在门口、楼梯上）。放下后在右侧给他编日程；没有日程 = 整天站着。成群的路人请用「区域」工具里的人群。'),
        );
        break;
      case 'zone':
        out.push(el('div', { class: 'dim' }, '区域 = 地图上命名的一片地方（码头、广场、街区）。人群在区域里活动，日程可以「去某个区域」。区域要画在能走到的空地上。'));
        break;
      case 'spot':
        out.push(
          el('h4', {}, '放什么点'),
          spotKindChips(o.spotKind, (k) => ((o.spotKind = k as SpotKind), this.renderRight())),
          el('div', { class: 'dim pd-help-line' }, SPOT_KIND_HELP[o.spotKind]),
          checkbox('挨着摊位 / 道具 / 墙时贴附上去（跟着它移动）', o.spotBind, (v) => ((o.spotBind = v), this.updateHoverOverlay())),
          el('div', { class: 'dim' }, '点空地放一个点；点已有的点选中它，拖动换位置。卖货点放在摊位旁边那一格，坐的点沿码头边隔一格放一排，聊天点四周留空地。'),
        );
        break;
      case 'spawn':
        out.push(el('div', {}, `当前出生点：${this.layout.spawn.x}, ${this.layout.spawn.z}`));
        break;
    }
    return out;
  }

  // ---------------------------------------------------------------- props: palette, params, placement
  /** Parameter rows of a prop type from its declared params (registry), any type. */
  private paramRows(type: string, values: Record<string, unknown>, set: (spec: PropParamSpec, v: string | number) => void): Node[] {
    return propInfo(type).params.map((spec) => {
      const v = values[spec.id] as string | number;
      const ctl =
        spec.type === 'enum'
          ? select(enumOptions(spec), v, (x) => set(spec, x))
          : numberInput(Number(v), (x) => set(spec, coerceParam(spec, x)), { min: spec.min, max: spec.max, step: spec.type === 'int' ? 1 : 0.1 });
      const range = spec.type !== 'enum' && spec.min !== undefined ? el('span', { class: 'dim' }, `${spec.min}–${spec.max}`) : '';
      return row(spec.label, ctl, range);
    });
  }

  /** Parameter values the prop tool will place (defaults unless changed in the panel) + rot. */
  private propExtra(type: string): Record<string, unknown> {
    const info = propInfo(type);
    return { ...paramValues(type, this.o.params[type]), ...(info.rotatable && this.o.rot ? { rot: this.o.rot } : {}) };
  }

  private setToolParam(type: string, spec: PropParamSpec, v: string | number): void {
    const cur = { ...(this.o.params[type] ?? {}), [spec.id]: v };
    for (const q of propInfo(type).params) if (q.defaultBy?.param === spec.id) delete cur[q.id];
    this.o.params[type] = cur;
    this.propHoverKey = '';
    this.renderRight();
  }

  private rotChips(cur: number, on: (v: number) => void): HTMLElement {
    return el('div', { class: 'pd-chips' }, ...PROP_ROTATIONS.map((r) => button(r.label, () => on(r.id), { class: r.id === cur ? 'on' : '' })));
  }

  private pickPropType(id: string): void {
    this.o.prop = id;
    this.spanStart = null;
    this.propHoverKey = '';
    this.hoverLines = [];
    this.overlays.setMarker(null);
    this.refreshLines();
    this.renderRight();
    this.updateHoverOverlay();
  }

  private propToolOptions(): Node[] {
    const o = this.o;
    const L = this.layout;
    if (!isPropType(o.prop)) o.prop = propTypes()[0].id;
    const info = propInfo(o.prop);
    const out: Node[] = [];
    const pal: Node[] = [];
    const search = textInput(o.propFilter, (v) => ((o.propFilter = v), this.renderRight()), { placeholder: '搜索道具（中文名或编号）', class: 'pd-search' });
    pal.push(el('h4', {}, '换一种道具'), search);
    const groups = propPalette(L.style, o.propFilter);
    for (const g of groups) {
      pal.push(el('div', { class: 'pd-cat' }, `${g.label}（${g.items.length}）`));
      pal.push(
        el(
          'div',
          { class: 'pd-palette' },
          ...g.items.map((it) => {
            const b = button('', () => this.pickPropType(it.id), { class: o.prop === it.id ? 'on' : '', title: `${it.tip}${it.absent ? '\n本港的地域风格没有这种道具' : ''}`, disabled: it.absent });
            b.append(el('span', { class: 'pd-ico', style: `background:hsl(${CATEGORY_HUE[g.id] ?? 0} 40% 30%)` }, PLACEMENT_BADGE[it.placement] ?? '?'), el('span', { class: 'pd-pl' }, it.label));
            return b;
          }),
        ),
      );
    }
    if (!groups.length) pal.push(el('div', { class: 'dim' }, '没有匹配的道具'));
    out.push(el('div', { class: 'pd-cur' }, el('span', { class: 'pd-ico', style: `background:hsl(${CATEGORY_HUE[info.category] ?? 0} 40% 30%)` }, PLACEMENT_BADGE[info.placement] ?? '?'), el('b', {}, info.label), el('span', { class: 'dim' }, `${this.placementZh(info.placement)} · ${info.id}`)));
    out.push(...this.paramRows(o.prop, paramValues(o.prop, o.params[o.prop]), (spec, v) => this.setToolParam(o.prop, spec, v)));
    if (info.rotatable) out.push(row('朝向（R）', this.rotChips(o.rot, (v) => ((o.rot = v), (this.propHoverKey = ''), this.renderRight(), this.updateHoverOverlay()))));
    const spacing = () => row('拖动间距', stepper(o.spacing, 1, 12, (v) => ((o.spacing = v), this.renderRight())), el('span', { class: 'dim' }, '格'));
    const num = (label: string, v: number, set: (x: number) => void, min: number, max: number, hint: string) =>
      row(label, numberInput(v, (x) => (set(Math.max(min, Math.min(max, x))), (this.propHoverKey = ''), this.renderRight()), { min, max, step: 0.1 }), el('span', { class: 'dim' }, hint));
    switch (info.placement) {
      case 'rect': {
        const [w, d] = info.size ?? [1, 1];
        out.push(el('div', { class: 'dim' }, `占 ${w}×${d} 格（转 90° 时宽深互换）；点到的格子是它的西北角，绿色 = 放得下。`), spacing());
        break;
      }
      case 'cell':
        out.push(spacing());
        break;
      case 'free-water':
        out.push(el('div', { class: 'dim' }, '点水面放置（位置可以不在格子正中）。'));
        break;
      case 'wall':
        out.push(num('挂高', o.wallH, (x) => (o.wallH = x), 0, 30, '离墙脚'), el('div', { class: 'dim' }, '把鼠标移到建筑的墙面上：小菱形沿墙滑动，绿色时点击挂上，红色时看提示。东西两面墙从正面看不到：指向屋顶靠近那一侧的边。挂高：一层楼约 2.4。'));
        break;
      case 'roof':
        out.push(num('高出屋檐', o.roofH, (x) => (o.roofH = x), 0, 8, '0–8'), el('div', { class: 'dim' }, '把鼠标移到建筑的屋顶上，点击放上。'));
        break;
      case 'span': {
        const anchors = info.spanAnchors ?? ['wall'];
        const [lo, hi] = info.spanLength ?? [0, 0];
        out.push(el('div', { class: 'dim' }, `两端可以挂在：${anchors.map((a) => (a === 'wall' ? '墙面' : '立杆（点空地）')).join('、')}；两端相距 ${lo}–${hi} 格；挂在墙上的一端，另一端要在那面墙的前方。东西两面墙：指向屋顶靠近那一侧的边。`));
        if (anchors.includes('wall')) out.push(num('墙上挂高', o.wallH, (x) => (o.wallH = x), 0, 30, '离墙脚'));
        if (anchors.includes('pole')) out.push(num('立杆高', o.poleH, (x) => (o.poleH = x), 0.1, 6, '0.1–6'));
        out.push(
          this.spanStart
            ? el('div', { class: 'acc' }, `已挂第一端：${describeAnchor(L, this.spanStart.anchor)}。再点第二个挂点（Esc 取消）。`, button('取消', () => ((this.spanStart = null), (this.hoverLines = []), this.refreshLines(), this.renderRight())))
            : el('div', { class: 'acc' }, '先点第一个挂点。'),
        );
        break;
      }
    }
    out.push(...pal);
    return out;
  }

  private placementZh(k: string): string {
    return { cell: '单格', rect: '多格', 'free-water': '水面', wall: '挂墙', roof: '屋顶', span: '两点之间' }[k] ?? k;
  }

  /** A span end under the ray: a wall face if the type allows walls, else a pole on the land cell. */
  private spanEndAt(L: PortLayout, r: Ray, anchors: readonly string[], wallH: number, poleH: number): EndAnchor | null {
    const g = pick(L, r).ground;
    if (anchors.includes('wall')) {
      const f = faceHit(L, r, 'wall', wallH, 0, g?.t ?? Infinity);
      if (f) return f.anchor;
    }
    if (anchors.includes('pole') && g?.inGrid && L.ground[g.cz][g.cx] !== 'water') return poleAt(g.cx, g.cz, poleH);
    return null;
  }

  /** The anchored placement of the prop tool under the ray (wall / roof / span end), or null. */
  private propCandidate(r: Ray, groundT: number): EndAnchor | null {
    const L = this.layout;
    const info = propInfo(this.o.prop);
    if (info.placement === 'wall') return faceHit(L, r, 'wall', this.o.wallH, 0, groundT)?.anchor ?? null;
    if (info.placement === 'roof') return faceHit(L, r, 'roof', 0, this.o.roofH, groundT)?.anchor ?? null;
    if (info.placement === 'span') return this.spanEndAt(L, r, info.spanAnchors ?? ['wall'], this.o.wallH, this.o.poleH);
    return null;
  }

  private propAddOp(type: string, a: EndAnchor, b?: EndAnchor): PortOp {
    const L = this.layout;
    const extra = this.propExtra(type);
    if (b) return { op: 'addProp', prop: { type, span: [anchorForOp(L, a), anchorForOp(L, b)], ...extra } as never };
    return { op: 'addProp', prop: { type, attach: anchorForOp(L, a), ...extra } as never };
  }

  /** Hover of the wall / roof / span tools: marker, sagging line, the validator's verdict. */
  private previewAnchored(): void {
    const r = this.lastRay;
    const L = this.layout;
    const type = this.o.prop;
    const info = propInfo(type);
    this.overlays.setBrush(L, []);
    const cand = r ? this.propCandidate(r, this.hover?.ground?.t ?? Infinity) : null;
    const key = JSON.stringify([type, cand, this.spanStart?.anchor ?? null]);
    if (key === this.propHoverKey) return;
    this.propHoverKey = key;
    if (!cand) {
      this.overlays.setMarker(null);
      this.hoverLines = [];
      this.refreshLines();
      return;
    }
    const pt = endPoint(L, cand);
    let ok = true;
    if (info.placement === 'span' && this.spanStart) {
      const a = endPoint(L, this.spanStart.anchor);
      const res = tryOps(L, [this.propAddOp(type, this.spanStart.anchor, cand)]);
      ok = res.ok;
      const len = a && pt ? spanLen(a, pt) : 0;
      this.hoverLines = a && pt ? [{ pts: sagPoints(a, pt, spanSag(type)), color: ok ? 0x8fe08a : 0xff6a5a }] : [];
      const [lo, hi] = info.spanLength ?? [0, 0];
      this.showTip(`两端相距 ${len.toFixed(1)} 格（可 ${lo}–${hi}）${ok ? ' · 点击拉上' : `\n${friendly(res.ok ? '' : res.problem)}`}`, ok ? 'info' : 'bad', 5000);
    } else if (info.placement === 'span') {
      this.hoverLines = [];
      this.showTip(`第一端：${describeAnchor(L, cand)}`, 'info', 2500);
    } else {
      const res = tryOps(L, [this.propAddOp(type, cand)]);
      ok = res.ok;
      this.showTip(ok ? `${describeAnchor(L, cand)} · 点击挂上` : friendly(res.ok ? '' : res.problem), ok ? 'info' : 'bad', 5000);
    }
    this.overlays.setMarker(pt, ok ? 'ok' : 'bad');
    this.refreshLines();
  }

  /** Click of the wall / roof / span tools. */
  private placeAnchored(r: Ray, g: GroundHit | null): void {
    const type = this.o.prop;
    const info = propInfo(type);
    const L = this.layout;
    const cand = this.propCandidate(r, g?.t ?? Infinity);
    if (!cand)
      return this.problem(
        info.placement === 'span' ? `指向一面墙${(info.spanAnchors ?? []).includes('pole') ? '或一块空地（立杆）' : ''}再点` : info.placement === 'roof' ? '指向一栋建筑的屋顶再点' : '指向一栋建筑的墙面（出现小菱形的地方）再点',
      );
    if (info.placement === 'span' && !this.spanStart) {
      this.spanStart = { type, anchor: cand };
      this.propHoverKey = '';
      this.renderRight();
      this.msg(`第一端：${describeAnchor(L, cand)}。再点第二个挂点（Esc 取消）`);
      return;
    }
    const op = info.placement === 'span' && this.spanStart ? this.propAddOp(type, this.spanStart.anchor, cand) : this.propAddOp(type, cand);
    if (this.commitNewProp([op], `${info.placement === 'span' ? '拉上' : '挂上'}${info.label}`)) {
      this.spanStart = null;
      this.hoverLines = [];
      this.refreshLines();
      this.renderRight();
    }
  }

  /** Commit ops that add one prop at the end of the list and select it. */
  private commitNewProp(ops: PortOp[], label: string): boolean {
    const r = tryOps(this.layout, ops);
    if (!r.ok) {
      this.problem(friendly(r.problem));
      return false;
    }
    const L = r.layout;
    this.commitLayout(L, label, undefined, selOf(L, { kind: 'prop', index: L.props.length - 1 }));
    return true;
  }

  /** Address of a placed prop for its ops: id when it has one, else its cell. */
  private propOp(p: Prop, patch: Record<string, unknown>): PortOp {
    return p.id !== undefined ? { op: 'updateProp', id: p.id, patch } : { op: 'updateProp', at: { x: Math.floor(p.x), z: Math.floor(p.z) }, patch };
  }

  /** R: rotate the prop tool's next prop, or the selected rotatable prop; otherwise toggle the pitch. */
  private rotateKey(): void {
    if (this.tool === 'prop' && isPropType(this.o.prop) && propInfo(this.o.prop).rotatable) {
      this.o.rot = (this.o.rot + 90) % 360;
      this.propHoverKey = '';
      this.renderRight();
      this.updateHoverOverlay();
      return this.msg(`朝向 ${this.o.rot}°`);
    }
    const t = this.sel && this.sel.kind !== 'zone' ? resolveSel(this.layout, this.sel) : null;
    if (t?.kind === 'prop') {
      const p = this.layout.props[t.index];
      if (propInfo(p.type).rotatable) {
        const rot = ((p.rot ?? 0) + 90) % 360;
        this.commitOps([this.propOp(p, { rot: rot || null })], `旋转${propInfo(p.type).label}`, undefined, this.sel);
        return;
      }
    }
    this.togglePitch();
  }

  private selectionPanel(p: Pickable): Node[] {
    const L = this.layout;
    const out: Node[] = [];
    const del = button('删除', () => this.deleteSelection(), { class: 'danger', title: 'Delete' });
    const dup = button('复制', () => this.duplicateSelection(), { title: 'Ctrl+D' });
    const frame = button('聚焦', () => this.frame(false), { title: 'F' });
    switch (p.kind) {
      case 'building': {
        const b = L.buildings.find((q) => q.id === p.id) as Building;
        const up = (patch: Record<string, unknown>, label = '修改建筑', key?: string) => this.commitOps([{ op: 'updateBuilding', id: b.id, patch }], label, key ?? `b:${b.id}:${Object.keys(patch).join(',')}`, patch.id ? { kind: 'building', id: String(patch.id) } : undefined);
        out.push(
          el('h3', {}, `建筑 · ${b.name || b.id}`),
          el('div', { class: 'pd-chips' }, frame, dup, del),
          row('编号', textInput(b.id, (v) => v !== b.id && up({ id: v.trim() }, '重命名建筑编号'))),
          row('名称', textInput(b.name ?? '', (v) => up({ name: v.trim() ? v : null }, '修改建筑名称'))),
          row('类型', select(regOptions(BUILDING_KINDS), b.kind, (v) => up({ kind: v }))),
          row('风格', select([{ value: '', label: `继承港口风格（${lab(STYLES, L.style)}）` }, ...regOptions(STYLES)], b.style ?? '', (v) => up({ style: v || null }))),
          row('墙', select(regOptions(WALL_STYLES), b.wall, (v) => up({ wall: v }))),
          row('屋顶', select(regOptions(ROOF_TYPES), b.roof, (v) => up({ roof: v }))),
          row('屋脊', select<'x' | 'z'>([{ value: 'x', label: '东西向' }, { value: 'z', label: '南北向' }], b.ridge, (v) => up({ ridge: v }))),
          row('瓦', select(regOptions(ROOF_TILES), b.roofTile, (v) => up({ roofTile: v }))),
          row('层数', stepper(b.floors, 1, 6, (v) => up({ floors: v }))),
          row('层高', numberInput(b.floorHeight, (v) => up({ floorHeight: v }), { min: 1.5, max: 5, step: 0.1 })),
          row('门朝向', select(regOptions(SIDES), b.door, (v) => up({ door: v }))),
          row('', checkbox('夜间亮窗', b.litWindows, (v) => up({ litWindows: v }))),
          row('变体', stepper(b.variant, 0, MAX_VARIANT, (v) => up({ variant: v }, '切换变体', `b:${b.id}:variant`)), el('span', { class: 'dim' }, `/ ${MAX_VARIANT}`)),
          el('h4', {}, '装饰'),
          el('div', { class: 'pd-checks' }, ...BUILDING_FEATURES.map((f) => checkbox(f.label, b.features.includes(f.id), (on) => up({ features: on ? [...b.features, f.id] : b.features.filter((x) => x !== f.id) })))),
          el('h4', {}, '位置与尺寸'),
          row('x, z', numberInput(b.x, (v) => up({ x: Math.round(v) }, '移动建筑')), numberInput(b.z, (v) => up({ z: Math.round(v) }, '移动建筑'))),
          row('宽 × 深', numberInput(b.w, (v) => up({ w: Math.round(v) }, '调整占地'), { min: 1, max: 32 }), numberInput(b.d, (v) => up({ d: Math.round(v) }, '调整占地'), { min: 1, max: 32 })),
          el('div', { class: 'dim' }, '拖动选中建筑的边或角可调整占地。'),
        );
        {
          const hung = propsOnBuilding(L, b.id);
          if (hung.length)
            out.push(
              el('h4', {}, `挂在这栋楼上的道具（${hung.length}）`),
              el('div', { class: 'pd-chips' }, ...hung.map((q) => button(`${this.typeLabel(q.type)} ${q.id ?? ''}`, () => ((this.sel = { kind: 'prop', x: q.x, z: q.z, id: q.id }), this.afterSelect()), { title: '选中它' }))),
              el('div', { class: 'dim' }, '删除这栋楼会连同它们一起删除；挪动或改尺寸时它们按位置比例跟着走。'),
            );
        }
        break;
      }
      case 'prop': {
        const pr = L.props[p.index];
        const info = propInfo(pr.type);
        const anchored = isAnchoredProp(pr);
        const up = (patch: Record<string, unknown>, label = '修改道具', key?: string) => {
          const nx = (patch.x as number | undefined) ?? pr.x;
          const nz = (patch.z as number | undefined) ?? pr.z;
          // props with an id (wall / roof / span props always have one) are addressed by it
          this.commitOps([this.propOp(pr, patch)], label, key ?? `p:${pr.id ?? `${Math.floor(pr.x)},${Math.floor(pr.z)}`}:${Object.keys(patch).join(',')}`, { kind: 'prop', x: Math.floor(nx), z: Math.floor(nz), ...(pr.id !== undefined ? { id: pr.id } : {}) });
        };
        out.push(el('h3', {}, `道具 · ${info.label}`), el('div', { class: 'pd-chips' }, frame, ...(anchored ? [] : [dup]), del));
        out.push(row('摆法', el('span', {}, `${this.placementZh(info.placement)}${pr.id ? ` · 编号 ${pr.id}` : ''}`)));
        out.push(...this.paramRows(pr.type, pr, (spec, v) => up(paramPatch(pr.type, spec.id, v), `修改${spec.label}`)));
        if (info.rotatable) out.push(row('朝向（R）', this.rotChips(pr.rot ?? 0, (v) => up({ rot: v || null }, '旋转道具'))));
        if (anchored) out.push(...this.anchorRows(pr));
        else if (isFreeProp(pr)) out.push(row('x, z', numberInput(pr.x, (v) => up({ x: v }, '移动'), { step: 0.25 }), numberInput(pr.z, (v) => up({ z: v }, '移动'), { step: 0.25 })));
        else out.push(row('x, z', numberInput(pr.x, (v) => up({ x: Math.round(v) }, '移动道具')), numberInput(pr.z, (v) => up({ z: Math.round(v) }, '移动道具'))), el('div', { class: 'dim' }, info.placement === 'rect' ? 'x, z 是西北角那一格。' : ''));
        break;
      }
      case 'npc': {
        const n = L.npcs[p.index];
        const arch = n.archetype ?? 'sailor';
        const up = (patch: Record<string, unknown>, label = '修改人物', key?: string) =>
          this.commitOps([{ op: 'updateNpc', id: n.id, patch }], label, key ?? `n:${n.id}:${Object.keys(patch).join(',')}`, { kind: 'npc', x: (patch.x as number | undefined) ?? n.x, z: (patch.z as number | undefined) ?? n.z, id: n.id });
        out.push(
          el('h3', {}, `人物 · ${npcArchetypes().find((a) => a.id === arch)?.label ?? arch}`),
          el('div', { class: 'pd-chips' }, frame, dup, del),
          el(
            'div',
            { class: 'pd-npchead' },
            archetypeThumb(arch, 60),
            el('div', { style: 'flex:1;min-width:0' }, select(npcArchetypes().map((a) => ({ value: a.id as string, label: a.label })), arch, (v) => up({ archetype: v }, '换人物种类')), el('div', { class: 'dim' }, `编号 ${n.id}`)),
          ),
          row('名字', textInput(n.label ?? '', (v) => up({ label: v.trim() ? v.trim() : null }, '改人物名字')), el('span', { class: 'dim' }, '如 点灯人若昂')),
          row('朝向', select(regOptions(FACINGS), n.facing, (v) => up({ facing: v }))),
          row('配色', select(regOptions(NPC_PALETTES), n.palette, (v) => up({ palette: v })), el('span', { class: 'dim' }, '无人物图时')),
          row('家（站位）', numberInput(n.x, (v) => up({ x: Math.round(v) }, '移动人物')), numberInput(n.z, (v) => up({ z: Math.round(v) }, '移动人物'))),
          el('h4', {}, '日程：每个时段做什么'),
          ...routineEditor(this.ui, { steps: n.routine, allowEmpty: true, home: [n.x, n.z], save: (steps, ops, label) => this.commitOps([...ops, { op: 'updateNpc', id: n.id, patch: { routine: steps } }], label, undefined, { kind: 'npc', x: n.x, z: n.z, id: n.id }) }),
          el('div', { class: 'dim', style: 'margin-top:6px' }, '地图上的彩线连着他每一步要去的地方。底部 ▶ / ⏸ 和顶部的 黎白黄夜 可以预览他一天的走动。'),
        );
        break;
      }
      case 'stairs': {
        const s = L.stairs[p.index];
        const at = { x: s.x, z: s.z };
        const up = (patch: Record<string, unknown>, label = '修改楼梯') =>
          this.commitOps([{ op: 'updateStairs', at, patch }], label, `s:${s.x},${s.z}`, { kind: 'stairs', x: (patch.x as number | undefined) ?? s.x, z: (patch.z as number | undefined) ?? s.z });
        out.push(
          el('h3', {}, '楼梯'),
          el('div', { class: 'pd-chips' }, frame, dup, del),
          row('上升方向', select(regOptions(RISES), s.rise, (v) => up({ rise: v }))),
          row('高度', numberInput(s.height, (v) => up({ height: v }), { min: 0.05, max: 1, step: 0.05 }), el('span', { class: 'dim' }, `≈ ${+(s.height / L.elevationStep).toFixed(2)} 层`)),
          row('x, z', numberInput(s.x, (v) => up({ x: Math.round(v) }, '移动楼梯')), numberInput(s.z, (v) => up({ z: Math.round(v) }, '移动楼梯'))),
        );
        break;
      }
      case 'spawn':
        out.push(
          el('h3', {}, '出生点'),
          el('div', { class: 'pd-chips' }, frame),
          row('x, z', numberInput(L.spawn.x, (v) => this.commitOps([{ op: 'setSpawn', x: v, z: L.spawn.z }], '移动出生点', 'spawn'), { step: 0.5 }), numberInput(L.spawn.z, (v) => this.commitOps([{ op: 'setSpawn', x: L.spawn.x, z: v }], '移动出生点', 'spawn'), { step: 0.5 })),
        );
        break;
    }
    return out;
  }

  /** Inspector rows of a wall / roof / span prop: what it hangs on, editable t / h, the span length. */
  private anchorRows(pr: Prop): Node[] {
    const L = this.layout;
    const info = propInfo(pr.type);
    const id = pr.id as string;
    const upd = (patch: Record<string, unknown>, label: string, key?: string) => this.commitOps([{ op: 'updateProp', id, patch }], label, key, { kind: 'prop', x: pr.x, z: pr.z, id });
    const out: Node[] = [el('h4', {}, '挂在哪里')];
    const t01 = (v: number) => Math.max(0, Math.min(1, Math.round(v * 100) / 100));
    const faceRows = (a: EndAnchor & { side: string; t: number; h: number }, set: (a: Record<string, unknown>, label: string, key: string) => void, k: string): Node[] => [
      ...(a.side !== 'roof'
        ? [row('哪面墙', select(SIDES.map((q) => ({ value: q.id as string, label: `${q.label}墙` })), a.side, (v) => set({ ...a, side: v }, '换一面墙', `${k}:side`)))]
        : []),
      row('位置', numberInput(a.t, (v) => set({ ...a, t: t01(v) }, '沿墙移动', `${k}:t`), { min: 0, max: 1, step: 0.05 }), el('span', { class: 'dim', title: a.side === 'roof' ? '沿屋脊，0–1' : '0 = 西端（东西墙为北端），1 = 东端（南端）' }, '0–1')),
      row('高度', numberInput(a.h, (v) => set({ ...a, h: Math.max(0, Math.round(v * 100) / 100) }, '改挂高', `${k}:h`), { min: 0, step: 0.1 }), el('span', { class: 'dim' }, '离墙脚')),
    ];
    if (pr.attach) {
      const a = pr.attach as unknown as EndAnchor & { side: string; t: number; h: number };
      out.push(el('div', { class: 'acc' }, describeAnchor(L, a)), ...faceRows(a, (na, label, key) => upd({ attach: na }, label, key), `a:${id}`));
      out.push(el('div', { class: 'dim' }, '在「选择」工具里按住它拖动：沿墙滑动，或拖到另一面墙 / 另一栋楼。'));
    } else if (pr.span) {
      const ends = pr.span as unknown as EndAnchor[];
      ends.forEach((e, k) => {
        const setEnd = (na: Record<string, unknown>, label: string, key: string) => upd({ span: ends.map((q, j) => (j === k ? na : q)) }, label, key);
        const box = el('div', { class: 'pd-step' }, el('div', { class: 'acc' }, `第 ${k + 1} 端：${describeAnchor(L, e)}`));
        if (isPole(e))
          box.append(
            row('立杆格 x, z', numberInput(e.x, (v) => setEnd({ ...e, x: Math.round(v) }, '挪立杆', `s:${id}:${k}:x`)), numberInput(e.z, (v) => setEnd({ ...e, z: Math.round(v) }, '挪立杆', `s:${id}:${k}:z`))),
            row('立杆高', numberInput(e.h, (v) => setEnd({ ...e, h: Math.max(0.1, Math.min(6, v)) }, '改立杆高', `s:${id}:${k}:h`), { min: 0.1, max: 6, step: 0.1 })),
          );
        else box.append(...faceRows(e as EndAnchor & { side: string; t: number; h: number }, setEnd, `s:${id}:${k}`));
        out.push(box);
      });
      const a = endPoint(L, ends[0]);
      const b = endPoint(L, ends[1]);
      const [lo, hi] = info.spanLength ?? [0, 0];
      if (a && b) {
        const len = spanLen(a, b);
        out.push(el('div', { class: len < lo || len > hi ? 'bad' : 'dim' }, `两端相距 ${len.toFixed(1)} 格（这种道具可 ${lo}–${hi} 格）`));
      }
      out.push(el('div', { class: 'dim' }, '在「选择」工具里按住绳子靠近某一端的地方拖动，可把那一端挂到别的墙（或别的空地）上。'));
    }
    return out;
  }

  // ---------------------------------------------------------------- people: zones, picking, preview
  /** Context the people panels use to edit (validated ops, picking on the map). */
  private readonly ui: UiCtx = (() => {
    const self = this;
    return {
      get layout() {
        return self.layout;
      },
      commit: (ops: PortOp[], label: string, coalesce?: string, sel?: Sel | null) => self.commitOps(ops, label, coalesce, sel),
      pick: (req: PickRequest) => self.startPick(req),
      select: (s: Sel | null) => ((self.sel = s), self.afterSelect()),
      focus: (x: number, z: number) => self.app.cam.setTarget(x + 0.5, z + 0.5, self.layout.elevation[z]?.[x] ?? 0),
      warnings: () => self.analysis?.warnings ?? [],
      viewCounts: () => self.viewCounts(),
    };
  })();

  /** Most agents in one view per period from the last crowd check (any layout: it is labelled as such). */
  private viewCounts(): Partial<Record<Period, number>> | undefined {
    const r = this.crowd.report;
    if (!r) return undefined;
    const out: Partial<Record<Period, number>> = {};
    for (const [k, v] of Object.entries(r.periods)) out[k as Period] = v.maxInView;
    return out;
  }

  /** Zone tool panel without a selection: every zone, click to select. */
  private zoneList(): Node[] {
    const L = this.layout;
    return [
      el('h3', {}, `区域（${L.zones.length}）`),
      ...L.zones.map((z) => {
        const n = L.population.filter((p) => p.zone === z.id).length;
        const b = button('', () => {
          this.sel = { kind: 'zone', id: z.id };
          this.afterSelect();
          this.frame(false);
        }, { class: 'pd-zrow', title: '选中并聚焦' });
        b.append(el('span', { class: 'pd-swatch', style: `background:hsl(${Math.round(zoneHue(z.id) * 360)} 70% 50%)` }), el('span', {}, z.label), el('small', { class: 'dim' }, `${n} 组人群`));
        return b;
      }),
      el('div', { class: 'dim', style: 'margin-top:6px' }, '区域上的颜色只在设计器里显示，游戏里看不到。'),
    ];
  }

  /** Spot tool panel without a selection: every spot by kind, click to select. */
  private spotList(): Node[] {
    const L = this.layout;
    return [
      el('h3', {}, `活动点（${L.spots.length}）`),
      ...L.spots.map((sp) => {
        const b = button('', () => ((this.sel = { kind: 'spot', id: sp.id }), this.afterSelect(), this.focusSpot(sp.id)), { class: 'pd-zrow', title: SPOT_KIND_HELP[sp.kind] });
        b.append(el('span', { class: 'pd-spotglyph' }, SPOT_GLYPH[sp.kind]), el('span', {}, spotName(sp)), el('small', { class: 'dim' }, SPOT_KIND_LABEL[sp.kind]));
        return b;
      }),
    ];
  }

  private focusSpot(id: string): void {
    const sp = this.layout.spots.find((q) => q.id === id);
    const at = sp ? placeOf(this.layout, sp) : null;
    if (at && typeof at !== 'string') this.app.cam.setTarget(at.x + 0.5, at.z + 0.5, this.layout.elevation[at.z]?.[at.x] ?? 0);
  }

  /** Are spots drawn now (layer on, spot tool, a spot selected, picking one, editing a character's routine, a zone)? */
  private spotsShown(): boolean {
    const pk = this.picker;
    return this.overlays.toggles.spots || this.tool === 'spot' || this.sel?.kind === 'spot' || this.sel?.kind === 'npc' || this.sel?.kind === 'zone' || (!!pk && 'kinds' in pk && pk.kinds.includes('spot'));
  }

  private refreshZones(): void {
    const pk = this.picker;
    const on = this.overlays.toggles.zones || this.tool === 'zone' || this.sel?.kind === 'zone' || (!!pk && 'kinds' in pk && pk.kinds.includes('zone'));
    this.overlays.setZones(this.layout, zoneHue, this.sel?.kind === 'zone' ? this.sel.id : null, null, on);
  }

  /** World point a routine target points at (for route lines), or null. */
  private targetPoint(t: string | undefined): [number, number, number] | null {
    const L = this.layout;
    const m = t ? /^([a-z]+):(.+)$/.exec(t) : null;
    if (!m) return null;
    const y = (x: number, z: number) => (L.elevation[Math.floor(z)]?.[Math.floor(x)] ?? 0) + 0.15;
    if (m[1] === 'door') {
      const b = L.buildings.find((q) => q.id === m[2]);
      if (!b) return null;
      const d = doorCell(b);
      return [d.x + 0.5, y(d.x, d.z), d.z + 0.5];
    }
    if (m[1] === 'zone') {
      const z = L.zones.find((q) => q.id === m[2]);
      if (!z) return null;
      const [cx, cz] = zoneLabelCell(z);
      return [cx, y(cx, cz), cz];
    }
    if (m[1] === 'spot') {
      const sp = L.spots.find((q) => q.id === m[2]);
      const at = sp ? placeOf(L, sp) : null;
      return at && typeof at !== 'string' ? [at.x + 0.5, y(at.x, at.z), at.z + 0.5] : null;
    }
    if (m[1] === 'prop') {
      const p = L.props.find((q) => q.id === m[2]);
      return p ? [Math.floor(p.x) + 0.5, y(p.x, p.z), Math.floor(p.z) + 0.5] : null;
    }
    return null;
  }

  /** Lines on the map: hover previews, the selected NPC's routine, a path being picked, NPC homes. */
  private refreshLines(): void {
    const L = this.layout;
    const lines: { pts: [number, number, number][]; color?: number }[] = [...this.hoverLines];
    const cellPt = (x: number, z: number): [number, number, number] => [x + 0.5, (L.elevation[z]?.[x] ?? 0) + 0.15, z + 0.5];
    const COLORS = [0xffd36b, 0x7fd0ff, 0xff9ec7, 0xa6f08a, 0xc9a6ff];
    const sel = this.sel;
    if (sel?.kind === 'npc') {
      const n = L.npcs[npcIndex(L, sel)];
      n?.routine?.forEach((st, k) => {
        const home = cellPt(n.x, n.z);
        const color = COLORS[k % COLORS.length];
        for (const t of [st.target, st.at, st.from, st.to, st.zone ? `zone:${st.zone}` : undefined]) {
          const p = this.targetPoint(t);
          if (p) lines.push({ pts: [home, [(home[0] + p[0]) / 2, Math.max(home[1], p[1]) + 1.5, (home[2] + p[2]) / 2], p], color });
        }
        if (st.path) lines.push({ pts: [...st.path, st.path[0]].map(([x, z]) => cellPt(x, z)), color });
        // a lamplighter's round: his lanterns in visiting order
        if (st.do === 'lightLanterns' && st.zone) {
          const round = lanternRound(L, st.zone, [n.x, n.z]);
          if (round.length) lines.push({ pts: [home, ...round.map((p) => cellPt(Math.floor(p.x), Math.floor(p.z)))].map((q) => [q[0], q[1] + 0.6, q[2]] as [number, number, number]), color: 0xffe27a });
        }
      });
    }
    // activity spots: a ring on the cell and a tick toward the facing (colour by verb)
    if (this.spotsShown()) {
      const pk2 = this.picker;
      const only = pk2 && 'kinds' in pk2 && pk2.kinds.includes('spot') ? pk2.spotKinds : undefined;
      const FC: Record<string, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
      const VC: Record<string, number> = { work: 0xffb347, sit: 0x8fd16a, talk: 0x6fc3ff };
      for (const sp of L.spots) {
        const at = placeOf(L, sp);
        if (typeof at === 'string') continue;
        const [cx, cy, cz] = cellPt(at.x, at.z);
        const on = this.sel?.kind === 'spot' && this.sel.id === sp.id;
        const color = only && !only.includes(sp.kind) ? 0x667080 : on ? 0xffffff : VC[verbOfKind(sp.kind)];
        const r = on ? 0.36 : 0.3;
        const ring: [number, number, number][] = [];
        for (let k = 0; k <= 12; k++) ring.push([cx + r * Math.cos((k / 12) * Math.PI * 2), cy, cz + r * Math.sin((k / 12) * Math.PI * 2)]);
        lines.push({ pts: ring, color });
        const [fx, fz] = FC[at.facing] ?? [0, 1];
        lines.push({ pts: [[cx + fx * r, cy, cz + fz * r], [cx + fx * 0.5, cy, cz + fz * 0.5]], color });
      }
    }
    const pk = this.picker;
    if (pk && 'path' in pk && pk.cells?.length) lines.push({ pts: pk.cells.map(([x, z]) => cellPt(x, z)), color: 0xffffff });
    // fixed NPC homes (people tools): a small square at each
    if (this.tool === 'npc' || sel?.kind === 'npc' || this.tool === 'zone')
      for (const n of L.npcs) {
        const [cx, cy, cz] = cellPt(n.x, n.z);
        const r = 0.42;
        lines.push({ pts: [[cx - r, cy, cz - r], [cx + r, cy, cz - r], [cx + r, cy, cz + r], [cx - r, cy, cz + r], [cx - r, cy, cz - r]], color: n.routine ? 0x7fd0ff : 0xaab8d8 });
      }
    this.overlays.setLines(lines);
  }

  private startPick(req: PickRequest): void {
    this.cancelDrag();
    this.picker = 'path' in req ? { ...req, cells: [...req.path] } : req;
    this.renderPickBar();
    this.refreshZones();
    this.refreshLines();
  }

  private endPick(): void {
    this.picker = null;
    this.renderPickBar();
    this.refreshZones();
    this.refreshLines();
    this.overlays.setHover(null);
  }

  private renderPickBar(): void {
    this.pickEl?.remove();
    this.pickEl = null;
    const pk = this.picker;
    if (!pk) return;
    const kids: Node[] = [el('span', {}, pk.hint)];
    if ('path' in pk) kids.push(el('span', { class: 'acc' }, `已点 ${pk.cells?.length ?? 0} 个`), button('完成', () => this.finishPath(), { class: 'primary', title: '回车' }));
    kids.push(button('取消', () => this.endPick(), { title: 'Esc' }));
    this.pickEl = el('div', { class: 'pd-panel pd-pickbar' }, ...kids);
    this.root.append(this.pickEl);
  }

  private finishPath(): void {
    const pk = this.picker;
    if (!pk || !('path' in pk)) return;
    const cells = pk.cells ?? [];
    if (cells.length < 2) return this.problem('路线至少要 2 个路点');
    this.endPick();
    pk.onPath(cells);
  }

  /** A click while picking: a target (building door / prop / zone / map edge) or a path cell. */
  private pickAt(hit: { ground: GroundHit | null; target: Pickable | null }): void {
    const pk = this.picker;
    if (!pk) return;
    const g = hit.ground;
    const cell: [number, number] | null = g && g.inGrid ? [g.cx, g.cz] : null;
    if ('path' in pk) {
      if (!cell) return this.problem('点地图里面的格子');
      (pk.cells ??= []).push(cell);
      if (pk.cells.length >= 32) return this.finishPath();
      this.renderPickBar();
      this.refreshLines();
      return;
    }
    const t = targetFromPick(this.layout, hit.target, cell, pk.kinds, pk.spotKinds);
    if (!t) return this.problem(`这里没有可选的东西：请点${pk.kinds.map((k) => ({ zone: '区域', door: '建筑', prop: '道具', edge: '地图边上的格子', spot: pk.spotKinds ? `${pk.spotKinds.map((q) => SPOT_KIND_LABEL[q] ?? q).join(' / ')}活动点` : '活动点' })[k] ?? k).join(' / ')}`);
    this.endPick();
    pk.onPick(t.target, t.ops);
  }

  private renderPreview(): void {
    const v = this.app.view;
    const c = this.crowd;
    const stale = c.report && c.for !== this.layout;
    this.previewEl.replaceChildren(
      button(v.simPaused ? '▶' : '⏸', () => ((v.simPaused = !v.simPaused), this.renderPreview()), { title: '播放 / 暂停人群和动画（空格）', class: v.simPaused ? 'on' : '' }),
      ...[1, 4, 16].map((k) => button(`×${k}`, () => ((v.simScale = k), (v.simPaused = false), this.renderPreview()), { class: v.simScale === k && !v.simPaused ? 'on' : '', title: `${k} 倍速` })),
      this.headEl,
      this.mixEl,
      button(c.running ? '检查中…' : c.report ? `人群检查${stale ? '（旧）' : c.report.pass ? ' ✓' : ' ✗'}` : '人群检查', () => (c.report && !stale && !this.checkEl ? this.showCheck() : void this.runCheck()), {
        class: c.report && !stale ? (c.report.pass ? 'ok' : 'bad') : '',
        title: '按 npm run npc:check 的规则检查当前（未保存的）布局：人走不走得到、会不会卡住、有没有超预算。约需几秒。',
        disabled: c.running,
      }),
    );
  }

  private async runCheck(): Promise<void> {
    const c = this.crowd;
    if (c.running) return;
    const L = this.layout;
    c.running = true;
    c.error = null;
    this.renderPreview();
    this.msg('人群检查中…（按 npc:check 的规则模拟四个时段，约几秒）');
    await new Promise((r) => setTimeout(r, 40));
    try {
      c.report = await runCrowdCheck(this.app.portId, L);
      c.for = L;
      this.msg(`人群检查${c.report.pass ? '通过' : '没有通过'}（${(c.report.ms / 1000).toFixed(1)} 秒）`);
    } catch (e) {
      c.error = e instanceof Error ? e.message : String(e);
      this.problem(`人群检查没能运行：${c.error}`);
    }
    c.running = false;
    this.renderPreview();
    if (c.report || c.error) this.showCheck(true);
    this.renderRight();
  }

  private showCheck(open = false): void {
    if (this.checkEl && !open) {
      this.checkEl.remove();
      this.checkEl = null;
      return;
    }
    this.checkEl?.remove();
    const c = this.crowd;
    const r = c.report;
    const kids: Node[] = [el('div', { style: 'display:flex;justify-content:space-between;align-items:center' }, el('h3', {}, !r ? '人群检查' : r.pass ? '人群检查：通过 ✓' : '人群检查：没有通过'), button('×', () => this.showCheck()))];
    if (c.error) kids.push(el('div', { class: 'bad' }, c.error));
    if (r) {
      if (c.for !== this.layout) kids.push(el('div', { class: 'acc' }, '之后又改过布局：结果可能已经过时，点「人群检查」重跑。'));
      kids.push(el('div', { class: 'dim' }, `与 npm run npc:check 同一套代码：${r.seeds.length} 组随机 × 四个时段 × 各 ${r.seconds} 秒，${r.agents} 人，用时 ${(r.ms / 1000).toFixed(1)} 秒。检查的是当前未保存的布局。`));
      for (const st of r.steps) kids.push(el('div', { class: st.status === 'pass' ? 'ok' : 'bad' }, `${st.status === 'pass' ? '✓' : '✗'} ${STEP_ZH[st.name] ?? st.name}`), el('div', { class: 'dim pd-detail' }, st.detail));
      if (r.findings.length) kids.push(el('h4', {}, `问题（${r.findings.length}，点击定位）`));
      for (const f of r.findings.slice(0, 40)) {
        const zh = zhFinding(f.text);
        const d = el('div', { class: 'pd-finding' }, el('span', { class: 'bad' }, `• ${FINDING_ZH[f.key] ?? f.key}：`), zh ? el('span', {}, zh) : el('span', { class: 'dim' }, f.text));
        if (zh) d.title = f.text;
        d.addEventListener('click', () => this.focusWarning(f.text));
        kids.push(d);
      }
      kids.push(
        el(
          'table',
          { class: 'pd-budget' },
          el('tr', {}, el('th', {}, ''), el('th', {}, '场上人数'), el('th', {}, '一个画面最多'), el('th', {}, '最久停住（秒）')),
          ...Object.entries(r.periods).map(([k, v]) => el('tr', {}, el('td', {}, ({ dawn: '黎明', day: '白昼', dusk: '黄昏', night: '夜晚' } as Record<string, string>)[k] ?? k), el('td', {}, String(v.headcount)), el('td', { class: v.maxInView > 40 ? 'bad' : '' }, String(v.maxInView)), el('td', {}, v.worstStall.toFixed(1)))),
        ),
      );
      // what they do: the check's activity mix per period (average agents present doing each)
      if (Object.values(r.periods).some((v) => v.mix)) {
        kids.push(el('h4', {}, '在做什么（平均人数）'));
        for (const [k, v] of Object.entries(r.periods)) {
          if (!v.mix) continue;
          const line = mixText(v.mix, v.talking ?? 0) + (v.lamps ? ` · 路灯亮 ${Math.round(v.lampsLit ?? 0)}/${v.lamps}` : '');
          const busy = /有事做 (\d+)%/.exec(line);
          kids.push(el('div', { class: busy && Number(busy[1]) < 10 && v.headcount > 5 ? 'acc' : 'dim', style: 'margin:2px 0' }, el('b', {}, `${({ dawn: '黎明', day: '白昼', dusk: '黄昏', night: '夜晚' } as Record<string, string>)[k] ?? k} `), line));
        }
        kids.push(el('div', { class: 'dim' }, '有事做 = 干活、聊天、坐、搬运、点灯的人。白天 25–50% 像个干活的城镇；不到 10% 就是一群闲逛的路人。'));
      }
    }
    this.checkEl = el('div', { class: 'pd-panel pd-issues pd-check' }, ...kids);
    this.root.append(this.checkEl);
  }

  private resizeDraft = { w: 0, d: 0, ax: 1, az: 1 };
  private portPanel(): Node[] {
    const L = this.layout;
    const meta = (p: Record<string, unknown>, label = '修改港口设置', key?: string) => this.commitOps([{ op: 'setMeta', ...p } as PortOp], label, key);
    const rd = this.resizeDraft;
    if (!rd.w) Object.assign(rd, { w: L.width, d: L.depth });
    const anchors = el('div', { class: 'pd-grid3', title: '锚点：保持不动的一侧' });
    for (let az = 0; az < 3; az++)
      for (let ax = 0; ax < 3; ax++) anchors.append(button(ax === rd.ax && az === rd.az ? '●' : '·', () => (Object.assign(rd, { ax, az }), this.renderRight()), { class: ax === rd.ax && az === rd.az ? 'on' : '' }));
    const stats = this.analysis?.stats;
    return [
      el('h3', {}, '港口设置'),
      row('名称', textInput(L.name, (v) => meta({ name: v }, '修改港口名称'))),
      row('风格', select(regOptions(STYLES), L.style, (v) => meta({ style: v as StyleId }))),
      el('h4', {}, '四边之外'),
      ...SIDES.map((s) => row(`${s.label}侧`, select(regOptions(EDGE_TYPES), L.edges[s.id as Side], (v) => meta({ edges: { [s.id]: v } })))),
      el('h4', {}, '高程'),
      row('每层高度', numberInput(L.elevationStep, (v) => meta({ elevationStep: v }), { min: 0.01, max: 2, step: 0.05 })),
      el('h4', {}, '备注'),
      (() => {
        const t = el('textarea', {}, L.notes);
        t.addEventListener('change', () => meta({ notes: t.value }, '修改备注'));
        return t;
      })(),
      el('h4', {}, `调整尺寸（当前 ${L.width}×${L.depth}）`),
      row('新尺寸', numberInput(rd.w, (v) => (rd.w = Math.round(v)), { min: 4, max: MAX_GRID }), '×', numberInput(rd.d, (v) => (rd.d = Math.round(v)), { min: 4, max: MAX_GRID })),
      row('锚点', anchors),
      row('', button('应用尺寸', () => this.applyResize(), { class: 'primary' })),
      el('div', { class: 'dim' }, '新增的格子为水面；被裁掉的物体会阻止调整。'),
      ...(stats
        ? [
            el('h4', {}, '统计'),
            el('div', { class: 'dim' }, `建筑 ${stats.buildings} · 路灯 ${stats.lanterns} · 人物 ${stats.npcs} · 楼梯 ${stats.stairs}`),
            el('div', { class: 'dim' }, `可行走 ${stats.walkableCells} 格，可到达 ${Math.round(stats.reachableFraction * 100)}%`),
          ]
        : []),
    ];
  }

  private applyResize(): void {
    const L = this.layout;
    const { w, d, ax, az } = this.resizeDraft;
    const dx = ax === 0 ? 0 : ax === 1 ? Math.floor((w - L.width) / 2) : w - L.width;
    const dz = az === 0 ? 0 : az === 1 ? Math.floor((d - L.depth) / 2) : d - L.depth;
    if (this.commitOps([{ op: 'resize', width: w, depth: d, dx, dz, ground: 'water', level: 0 }], `调整尺寸 ${w}×${d}`)) {
      this.resizeDraft.w = 0;
      this.frame(true);
    }
  }

  // ======================================================================= analysis / status
  private analysisTimer = 0;
  private scheduleAnalysis(): void {
    clearTimeout(this.analysisTimer);
    this.analysisTimer = window.setTimeout(() => {
      this.analysis = analyzeLayout(this.layout);
      const n = this.analysis.warnings.length;
      this.statusIssues.textContent = n ? `⚠ ${n} 个问题` : '✓ 无问题';
      this.statusIssues.className = n ? 'bad' : 'ok';
      if (this.issuesEl) this.renderIssues();
      if (!this.sel && (this.tool === 'select' || this.tool === 'eraser')) this.renderRight();
    }, 120);
  }

  private toggleIssues(): void {
    if (this.issuesEl) {
      this.issuesEl.remove();
      this.issuesEl = null;
      return;
    }
    this.issuesEl = el('div', { class: 'pd-panel pd-issues' });
    this.root.append(this.issuesEl);
    this.renderIssues();
  }

  private renderIssues(): void {
    if (!this.issuesEl) return;
    const w = this.analysis?.warnings ?? [];
    this.issuesEl.replaceChildren(
      el('h3', {}, w.length ? `验证：${w.length} 个问题（点击定位）` : '验证：没有问题'),
      ...w.map((text) => {
        const d = el('div', {}, `• ${text}`);
        d.addEventListener('click', () => this.focusWarning(text));
        return d;
      }),
    );
  }

  private focusWarning(w: string): void {
    const t = warningTarget(w);
    if (t.building && this.layout.buildings.some((b) => b.id === t.building)) {
      this.setTool('select');
      this.sel = { kind: 'building', id: t.building };
      this.afterSelect();
      this.frame(false);
      return;
    }
    if (t.cell) {
      const [x, z] = t.cell;
      const y = this.layout.elevation[z]?.[x] ?? 0;
      this.app.cam.setTarget(x + 0.5, z + 0.5, y);
      if (this.app.cam.goalDistance > 40) this.app.cam.setDistance(30);
      this.overlays.setBrush(this.layout, [[x, z]], 'bad');
      this.msg(`定位到 ${x},${z}`);
    }
  }

  private msg(text: string): void {
    this.statusMsg.textContent = text;
    this.statusMsg.className = '';
  }

  /** A rejected edit: status line + a tip near the cursor (never a modal). */
  private problem(text: string): void {
    this.statusMsg.textContent = `✗ ${text}`;
    this.statusMsg.className = 'bad';
    this.showTip(text, 'bad');
  }

  private showTip(text: string, tone: 'bad' | 'info' = 'bad', ms = 2600): void {
    this.tip.textContent = text;
    this.tip.className = `pd-tip ${tone === 'info' ? 'info' : ''}`;
    this.tip.style.display = '';
    this.placeTip();
    clearTimeout(this.tipTimer);
    this.tipTimer = window.setTimeout(() => (this.tip.style.display = 'none'), ms);
  }

  private placeTip(): void {
    const w = this.tip.offsetWidth || 200;
    this.tip.style.left = `${Math.min(innerWidth - w - 8, this.mouse.x + 16)}px`;
    this.tip.style.top = `${Math.min(innerHeight - 60, this.mouse.y + 18)}px`;
  }

  private toast(text: string): void {
    this.toastEl.textContent = text;
    this.toastEl.style.opacity = '1';
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => (this.toastEl.style.opacity = '0'), 3200);
  }

  private updateStatusCell(): void {
    const g = this.hover?.ground;
    if (!g || !g.inGrid) {
      this.statusCell.textContent = g ? `(${g.cx}, ${g.cz}) 地图外` : '';
      return;
    }
    const d = describeCell(this.layout, g.cx, g.cz);
    if (!d) return;
    const zs = zonesAt(this.layout, g.cx, g.cz).map((z) => `区域 ${z.label}`);
    const things = [...d.things, ...zs];
    this.statusCell.textContent = `(${g.cx}, ${g.cz}) ${d.ground} · 第 ${d.level} 层 · 高 ${+d.height.toFixed(2)}${things.length ? ` · ${things.join('，')}` : ''}`;
  }

  // ======================================================================= save / load / ports
  private async refreshPorts(): Promise<void> {
    try {
      this.ports = await this.app.store.list();
    } catch {
      this.ports = [];
    }
    if (this.active) this.renderTop();
  }

  async save(force = false): Promise<void> {
    if (this.drag) return;
    const app = this.app;
    if (!this.dirty && !force && app.rev) return this.toast('没有需要保存的修改');
    const L = this.layout;
    try {
      if (this.conflict?.rev === null && force) {
        const r = await app.store.save(app.portId, L, null, { create: true });
        app.rev = r.rev;
      } else await app.save(L);
      this.saved = L;
      this.conflict = null;
      this.hideBanner();
      this.scheduleDraft();
      this.toast(`已保存 ${app.portId}（${app.rev}）`);
      this.msg('已保存');
      this.refreshPorts();
    } catch (e) {
      if (e instanceof PortConflictError) {
        this.conflict = { rev: e.currentRev, reason: 'save' };
        this.showConflict();
      } else if (e instanceof PortInvalidError) this.problem(`无法保存：${friendly(e.problems[0] ?? '布局无效')}`);
      else this.problem(`保存失败：${e instanceof Error ? e.message : String(e)}`);
    }
    this.renderTop();
  }

  private showConflict(): void {
    const c = this.conflict;
    if (!c) return;
    const gone = c.rev === null;
    const text =
      c.reason === 'save'
        ? gone
          ? '磁盘上的文件已被删除，无法按原版本保存。'
          : `磁盘上的文件已被其他人修改（${c.rev}），你的保存没有写入。`
        : gone
          ? '磁盘上的文件已被删除。你有未保存的修改。'
          : `磁盘上的文件刚被修改（${c.rev}），而你有未保存的修改。`;
    this.setBanner(
      el('span', {}, text),
      button(gone ? '保存为新文件' : '覆盖磁盘', () => this.overwrite(), { class: 'danger', title: '用我的版本覆盖磁盘上的文件' }),
      ...(gone ? [] : [button('载入磁盘版本', () => void this.loadDisk(), { title: '放弃我的修改（可撤销）' })]),
      button('继续编辑', () => this.hideBanner(), { title: '暂不处理；下次保存时会再提示' }),
    );
  }

  private async overwrite(): Promise<void> {
    const c = this.conflict;
    if (!c) return;
    if (c.rev !== null) this.app.rev = c.rev;
    await this.save(true);
  }

  private async loadDisk(): Promise<void> {
    const app = this.app;
    try {
      const loaded = await app.store.load(app.portId);
      app.rev = loaded.rev;
      const L = this.history.commit(loaded.layout, '载入磁盘版本');
      this.saved = L;
      this.conflict = null;
      this.hideBanner();
      this.revalidateSel();
      this.afterChange(true);
      this.toast(`已载入磁盘版本（${loaded.rev}）；可撤销回到你的版本`);
    } catch (e) {
      this.problem(`载入失败：${e instanceof LayoutError ? e.problems[0] : e instanceof Error ? e.message : String(e)}`);
    }
  }

  private setBanner(...kids: Node[]): void {
    this.hideBanner();
    this.banner = el('div', { class: 'pd-panel pd-banner' }, ...kids);
    this.root.append(this.banner);
  }
  private hideBanner(): void {
    this.banner?.remove();
    this.banner = null;
  }

  /** Switch to another port, asking first when there are unsaved changes. */
  switchTo(id: string, force = false): void {
    if (id === this.app.portId && !force) return;
    if (this.dirty && !force) {
      this.renderTop(); // put the picker back
      this.setBanner(
        el('span', {}, `「${this.layout.name}」有未保存的修改。`),
        button('保存后切换', async () => {
          await this.save();
          if (!this.dirty) this.switchTo(id, true);
        }, { class: 'primary' }),
        button('放弃修改并切换', () => {
          try {
            localStorage.removeItem(this.draftKey());
          } catch {
            /* ignore */
          }
          this.switchTo(id, true);
        }, { class: 'danger' }),
        button('取消', () => this.hideBanner()),
      );
      return;
    }
    this.hideBanner();
    void this.app
      .loadPort(id)
      .then(() => {
        this.history.reset(this.app.layout);
        this.saved = this.app.layout;
        this.sel = null;
        this.conflict = null;
        this.resizeDraft.w = 0;
        this.afterChange(false);
        this.frame(true);
        this.setUrl();
        this.msg('');
        this.toast(`已打开 ${this.layout.name}（${id}）`);
        this.checkDraft();
      })
      .catch((e) => this.problem(`打开失败：${e instanceof LayoutError ? e.problems[0] : e instanceof Error ? e.message : String(e)}`));
  }

  private closeDialog(): void {
    this.dialog?.remove();
    this.dialog = null;
  }

  private dialogShell(title: string, body: Node[], okLabel: string, onOk: (err: (m: string) => void) => Promise<void> | void): void {
    this.closeDialog();
    const err = el('div', { class: 'bad', style: 'min-height:18px;margin-top:6px' });
    const ok = button(okLabel, () => void onOk((m) => (err.textContent = m)), { class: 'primary' });
    this.dialog = el('div', { class: 'pd-panel pd-dialog' }, el('h3', {}, title), ...body, err, el('div', { style: 'display:flex;gap:6px;justify-content:flex-end;margin-top:6px' }, button('取消', () => this.closeDialog()), ok));
    this.dialog.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeDialog();
      if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'TEXTAREA') ok.click();
    });
    this.root.append(this.dialog);
    (this.dialog.querySelector('input') as HTMLInputElement | null)?.focus();
  }

  private validId(id: string): string | null {
    if (!ID_RE.test(id)) return '编号只能用小写字母、数字和连字符，且以字母或数字开头（最多 64 个字符）';
    if (this.ports.some((p) => p.id === id)) return `编号 ${id} 已存在`;
    return null;
  }

  private newDialog(): void {
    const f = { id: '', name: '', w: 48, d: 36, ground: 'grass' as CellType, level: 2, style: this.layout.style as StyleId, edges: { north: 'water', south: 'water', east: 'water', west: 'water' } as Record<Side, string> };
    const land = GROUND_TYPES.filter((g) => g.id !== 'water');
    this.dialogShell(
      '新建港口',
      [
        row('编号', textInput('', (v) => (f.id = v.trim()), { placeholder: '如 lisbon' })),
        row('名称', textInput('', (v) => (f.name = v), { placeholder: '如 里斯本' })),
        row('宽 × 深', numberInput(f.w, (v) => (f.w = Math.round(v)), { min: 4, max: MAX_GRID }), '×', numberInput(f.d, (v) => (f.d = Math.round(v)), { min: 4, max: MAX_GRID })),
        row('基础地面', select(regOptions(land), f.ground, (v) => (f.ground = v as CellType))),
        row('基础层', numberInput(f.level, (v) => (f.level = Math.round(v)), { min: 0, max: MAX_LEVEL })),
        row('风格', select(regOptions(STYLES), f.style, (v) => (f.style = v))),
        ...SIDES.map((s) => row(`${s.label}侧`, select(regOptions(EDGE_TYPES), f.edges[s.id as Side], (v) => (f.edges[s.id as Side] = v)))),
      ],
      '创建',
      async (err) => {
        // inputs commit on change; read the live values too
        const inputs = this.dialog?.querySelectorAll('input[type=text]') as NodeListOf<HTMLInputElement>;
        f.id = inputs[0].value.trim();
        f.name = inputs[1].value.trim() || f.id;
        const bad = this.validId(f.id);
        if (bad) return err(bad);
        try {
          let L = createPort({ name: f.name, width: f.w, depth: f.d, ground: f.ground, level: f.level, style: f.style });
          L = applyOps(L, [{ op: 'setMeta', edges: f.edges as never }]);
          await this.app.store.save(f.id, L, null, { create: true });
        } catch (e) {
          return err(e instanceof LayoutError ? e.problems.join('；') : e instanceof Error ? e.message : String(e));
        }
        this.closeDialog();
        await this.refreshPorts();
        this.switchTo(f.id);
      },
    );
  }

  private copyDialog(): void {
    const f = { id: `${this.app.portId}-copy`, name: `${this.layout.name} 副本` };
    this.dialogShell(
      '复制为新港口',
      [row('新编号', textInput(f.id, (v) => (f.id = v.trim()))), row('新名称', textInput(f.name, (v) => (f.name = v))), el('div', { class: 'dim' }, '复制当前编辑中的布局（含未保存的修改）。原港口不变。')],
      '复制',
      async (err) => {
        const inputs = this.dialog?.querySelectorAll('input[type=text]') as NodeListOf<HTMLInputElement>;
        f.id = inputs[0].value.trim();
        f.name = inputs[1].value.trim() || f.id;
        const bad = this.validId(f.id);
        if (bad) return err(bad);
        try {
          const L = applyOps(this.layout, [{ op: 'setMeta', name: f.name }]);
          await this.app.store.save(f.id, L, null, { create: true });
        } catch (e) {
          return err(e instanceof Error ? e.message : String(e));
        }
        this.closeDialog();
        await this.refreshPorts();
        // "save as": the unsaved edits now live in the copy; the original stays as it is on disk
        try {
          localStorage.removeItem(this.draftKey());
        } catch {
          /* ignore */
        }
        this.switchTo(f.id, true);
      },
    );
  }

  private toggleHelp(): void {
    if (this.helpEl) {
      this.helpEl.remove();
      this.helpEl = null;
      return;
    }
    const rows: [string, string][] = [
      ['Tab', '设计 ⇄ 游玩（试玩当前布局）'],
      ...TOOLS.map((t): [string, string] => [t.key, `${t.label}：${t.tip}`]),
      ['[ / ]', '笔刷变小 / 变大'],
      ['左键', '使用当前工具'],
      ['中键 / 右键拖动', '平移视角'],
      ['滚轮', '朝光标缩放'],
      ['WASD', '平移视角'],
      ['方向键', '有选中物体时微调位置，否则平移'],
      ['Q / E', '旋转视角 90°'],
      ['R', '道具工具选了可旋转的道具、或选中了可旋转的道具时：旋转 90°；否则切换俯角'],
      ['空格', '预览：播放 / 暂停人群和动画'],
      ['回车', '点巡逻路线时：完成'],
      ['拖动挂着的道具', '选择工具：招牌、旗等沿墙滑动或换一面墙；晾衣绳拖靠近的一端改挂'],
      ['F / Shift+F', '聚焦选中物体 / 全览'],
      ['1 2 3 4', '黎明 白昼 黄昏 夜晚'],
      ['Ctrl+Z', '撤销'],
      ['Ctrl+Shift+Z / Ctrl+Y', '重做'],
      ['Ctrl+S', '保存'],
      ['Ctrl+D', '复制选中物体'],
      ['Delete', '删除选中物体'],
      ['Esc', '取消拖动 / 取消地图点选 / 取消拉绳的第一端 / 取消选择'],
      ['Shift 拖动（区域）', '给选中的区域加一块矩形'],
      ['Shift 拖动', '笔刷：矩形'],
      ['Alt 拖动', '笔刷：直线'],
    ];
    this.helpEl = el(
      'div',
      { class: 'pd-panel pd-help' },
      el('div', { style: 'display:flex;justify-content:space-between;align-items:center' }, el('h3', {}, '快捷键'), button('×', () => this.toggleHelp())),
      el('table', {}, ...rows.map(([k, v]) => el('tr', {}, el('td', {}, k), el('td', {}, v)))),
    );
    this.root.append(this.helpEl);
  }

  // ======================================================================= camera helpers
  private setTime(t: TimeName): void {
    this.app.view.lighting.setTime(t);
    setTimeout(() => this.renderTop(), 0);
  }

  private togglePitch(): void {
    const c = this.app.cam;
    c.setPitch(Math.round(c.goalPitchDegrees) === 38 ? 'edit' : 'game');
    setTimeout(() => this.renderTop(), 0);
  }

  /** F: frame the selection (or the whole port); all = always the whole port. Frames into the area not covered by panels. */
  private frame(all: boolean): void {
    if (!all && this.sel?.kind === 'spot') return this.focusSpot(this.sel.id);
    const c = this.app.cam;
    const zs = !all && this.sel?.kind === 'zone' ? this.layout.zones.find((z) => z.id === (this.sel as { id: string }).id) : undefined;
    const t = !all && this.sel && this.sel.kind !== 'zone' ? resolveSel(this.layout, this.sel) : null;
    const b = zs?.rects.length
      ? { min: [Math.min(...zs.rects.map((r) => r.x)), 0, Math.min(...zs.rects.map((r) => r.z))] as [number, number, number], max: [Math.max(...zs.rects.map((r) => r.x + r.w)), 3, Math.max(...zs.rects.map((r) => r.z + r.d))] as [number, number, number] }
      : t
        ? boxOf(this.layout, t)
        : null;
    const box = b ? new THREE.Box3(new THREE.Vector3(...b.min), new THREE.Vector3(...b.max)).expandByScalar(2.5) : this.app.view.bounds();
    const W = innerWidth;
    const H = innerHeight;
    // narrow panes: the inspector is a sheet under the map (ui.ts CSS), not a column beside it
    const sheet = matchMedia('(max-width: 700px)').matches;
    const lw = this.active ? this.left.offsetWidth : 0;
    const rw = this.active && !sheet ? this.right.offsetWidth : 0;
    const sh = this.active && sheet ? this.right.offsetHeight : 0;
    const fx = Math.max(0.3, (W - lw - rw) / W);
    const fy = Math.max(0.3, (H - 62 - sh) / H);
    const k = b ? 0.85 : 0.94;
    c.frameBox(box, 1 - fx * k, false, 1 - fy * k);
    // shift so the box is centred in the uncovered area
    const aspect = c.camera.aspect;
    const fit = Math.min(1.8, Math.max(1, 1.25 / aspect));
    const halfW = c.goalDistance * fit * Math.tan(THREE.MathUtils.degToRad(c.camera.fov / 2)) * aspect;
    c.pan(((rw - lw) / W) * halfW, sheet ? -((sh / H) * (halfW / aspect)) / Math.sin(THREE.MathUtils.degToRad(c.goalPitchDegrees)) : 0);
  }

  // ======================================================================= picking
  private rayAt(x: number, y: number): Ray {
    const rect = this.app.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.app.cam.camera);
    const { origin: o, direction: d } = this.raycaster.ray;
    return { ox: o.x, oy: o.y, oz: o.z, dx: d.x, dy: d.y, dz: d.z };
  }

  private cellOf(g: GroundHit | null): Cell | null {
    return g ? [g.cx, g.cz] : null;
  }

  // ======================================================================= events
  private installEvents(): void {
    const canvas = this.app.renderer.domElement;
    canvas.addEventListener('contextmenu', (e) => this.active && e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => this.active && this.onDown(e));
    window.addEventListener('pointermove', (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.mouse.inside = e.target === canvas;
      if (this.active) this.onMove(e);
    });
    window.addEventListener('pointerup', (e) => this.active && this.onUp(e));
    canvas.addEventListener('pointerleave', () => {
      if (!this.active || this.drag) return;
      this.hover = null;
      this.updateHoverOverlay();
      this.updateStatusCell();
    });
    canvas.addEventListener('wheel', (e) => this.active && this.onWheel(e), { passive: false });
    window.addEventListener('keydown', (e) => this.onKey(e), true);
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  private onWheel(e: WheelEvent): void {
    e.preventDefault();
    const c = this.app.cam;
    const r = this.rayAt(e.clientX, e.clientY);
    const g = pick(this.layout, r).ground;
    const d0 = c.goalDistance;
    c.wheel(e.deltaY);
    const d1 = c.goalDistance;
    if (g && d0 > 0) {
      const t = c.goal;
      const k = d1 / d0;
      c.setTarget(g.x + (t.x - g.x) * k, g.z + (t.z - g.z) * k, t.y + (g.y - t.y) * (1 - k));
    }
  }

  private onKey(e: KeyboardEvent): void {
    // the workshop handles its own keys while it is open
    if (this.workshop?.isOpen) return;
    const typing = isTyping(e.target);
    const ctrl = e.ctrlKey || e.metaKey;
    // Tab toggles design / play everywhere except inside form fields
    if (e.code === 'Tab' && !typing && !ctrl && !e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      if (this.active) this.close('spawn');
      else this.open();
      return;
    }
    if (!this.active || typing || this.dialog) {
      if (this.active && e.key === 'Escape' && this.dialog) this.closeDialog();
      return;
    }
    e.stopPropagation();
    const k = e.code;
    if (ctrl) {
      if (k === 'KeyZ') (e.shiftKey ? this.redo() : this.undo(), e.preventDefault());
      else if (k === 'KeyY') (this.redo(), e.preventDefault());
      else if (k === 'KeyS') (void this.save(), e.preventDefault());
      else if (k === 'KeyD') (this.duplicateSelection(), e.preventDefault());
      return;
    }
    if (e.altKey) return;
    if (k.startsWith('Arrow') && this.sel && !this.drag) {
      e.preventDefault();
      const [dx, dz] = this.screenDelta(k);
      this.nudge(dx, dz);
      return;
    }
    if (k.startsWith('Arrow') || k === 'Space') e.preventDefault();
    this.keys.add(k);
    if (e.repeat) return;
    if (e.key === '?') return this.toggleHelp();
    const tool = TOOLS.find((t) => `Key${t.key}` === k);
    if (tool) return this.setTool(tool.id);
    if (/^Digit[1-4]$/.test(k)) return this.setTime(TIME_NAMES[Number(k.slice(5)) - 1]);
    switch (k) {
      case 'KeyQ':
        return this.app.cam.rotate(-1);
      case 'KeyE':
        return this.app.cam.rotate(1);
      case 'KeyR':
        return this.rotateKey();
      case 'Space':
        this.app.view.simPaused = !this.app.view.simPaused;
        this.renderPreview();
        return this.msg(this.app.view.simPaused ? '预览暂停' : '预览播放');
      case 'Enter':
        if (this.picker && 'path' in this.picker) return this.finishPath();
        return;
      case 'KeyF':
        return this.frame(e.shiftKey);
      case 'BracketLeft':
      case 'BracketRight':
        this.o.size = Math.max(1, Math.min(7, this.o.size + (k === 'BracketRight' ? 1 : -1)));
        this.renderRight();
        this.updateHoverOverlay();
        return this.msg(`笔刷大小 ${this.o.size}`);
      case 'Delete':
      case 'Backspace':
        e.preventDefault();
        return this.deleteSelection();
      case 'Escape':
        if (this.drag) return this.cancelDrag();
        if (this.picker) return (this.endPick(), this.msg('已取消点选'));
        if (this.spanStart) {
          this.spanStart = null;
          this.hoverLines = [];
          this.overlays.setMarker(null);
          this.refreshLines();
          this.renderRight();
          return this.msg('已取消拉绳');
        }
        if (this.helpEl) return this.toggleHelp();
        this.sel = null;
        return this.afterSelect();
      case 'Slash':
        return this.toggleHelp();
    }
  }

  /** Arrow key -> world cell delta relative to the camera yaw. */
  private screenDelta(code: string): [number, number] {
    const c = this.app.cam;
    const f = c.forward(new THREE.Vector3());
    const r = c.right(new THREE.Vector3());
    const v = code === 'ArrowUp' ? f : code === 'ArrowDown' ? f.negate() : code === 'ArrowRight' ? r : r.negate();
    return [Math.round(v.x), Math.round(v.z)];
  }

  private tick(dt: number): void {
    this.time += dt;
    if (!this.active) return;
    this.headT -= dt;
    if (this.headT <= 0) {
      this.headT = 0.5;
      const h = this.app.view.headcount();
      const t = `人 ${h.present}/${h.byPeriod[this.app.view.lighting.timeName]}`;
      if (this.headEl.textContent !== t) this.headEl.textContent = t;
      const lm = liveMix(this.app.view.agents);
      const mt = mixText(lm.mix, lm.talking, true);
      if (this.mixEl.textContent !== mt) this.mixEl.textContent = mt;
      // live "most people in one default view" for the current period (zone panels show it)
      const cells = this.right.querySelectorAll<HTMLTableCellElement>(`td[data-view-period="${this.app.view.lighting.timeName}"]`);
      if (cells.length) {
        const n = maxInView(this.app.view.agents);
        for (const c of cells) {
          c.textContent = `${n} 实时`;
          c.className = n > NPC_BUDGETS.perView ? 'bad' : '';
        }
      }
    }
    this.overlays.animate(this.time);
    // WASD (and arrows without a selection) pan the camera
    const k = this.keys;
    const ax = (k.has('KeyD') || (!this.sel && k.has('ArrowRight')) ? 1 : 0) - (k.has('KeyA') || (!this.sel && k.has('ArrowLeft')) ? 1 : 0);
    const ay = (k.has('KeyW') || (!this.sel && k.has('ArrowUp')) ? 1 : 0) - (k.has('KeyS') || (!this.sel && k.has('ArrowDown')) ? 1 : 0);
    if ((ax || ay) && !isTyping(document.activeElement)) {
      const c = this.app.cam;
      const s = Math.max(6, c.distance) * 0.9 * dt;
      c.pan(ax * s, ay * s);
    }
  }

  // ----------------------------------------------------------------- pointer
  private onDown(e: PointerEvent): void {
    (document.activeElement as HTMLElement | null)?.blur?.();
    const canvas = this.app.renderer.domElement;
    canvas.setPointerCapture(e.pointerId);
    const r = this.rayAt(e.clientX, e.clientY);
    const hit = pick(this.layout, r);
    this.hover = hit;
    this.lastRay = r;
    if (this.picker && e.button === 0) return this.pickAt(hit);
    if (e.button === 1 || e.button === 2) {
      const c = this.app.cam;
      const p = rayPlaneY(r, c.target.y);
      if (p) this.drag = { kind: 'pan', base: this.layout, start: [0, 0], last: [0, 0], grab: new THREE.Vector3(p.x, c.target.y, p.z), button: e.button };
      e.preventDefault();
      return;
    }
    if (e.button !== 0) return;
    const g = hit.ground;
    const cell = this.cellOf(g);
    const L = this.layout;
    const base = { base: L, button: 0 };
    switch (this.tool) {
      case 'select': {
        // resize handles of the selected building
        const sb = this.sel?.kind === 'building' ? L.buildings.find((b) => b.id === (this.sel as { id: string }).id) : undefined;
        if (sb) {
          const y = buildingBase(L, sb);
          const p = rayPlaneY(r, y);
          if (p) {
            const tol = Math.max(0.22, this.app.cam.distance * 0.006);
            const inX = p.x > sb.x - tol && p.x < sb.x + sb.w + tol;
            const inZ = p.z > sb.z - tol && p.z < sb.z + sb.d + tol;
            const edges = { l: inZ && Math.abs(p.x - sb.x) < tol, r: inZ && Math.abs(p.x - (sb.x + sb.w)) < tol, t: inX && Math.abs(p.z - sb.z) < tol, b: inX && Math.abs(p.z - (sb.z + sb.d)) < tol };
            if (edges.l || edges.r || edges.t || edges.b) {
              this.drag = { ...base, kind: 'resize', start: [0, 0], last: [0, 0], planeY: y, p0: p, sel: this.sel as Sel, edges };
              return;
            }
          }
        }
        if (!hit.target) {
          const sp = cell ? spotAt(L, cell[0], cell[1]) : undefined;
          this.sel = sp ? { kind: 'spot', id: sp.id } : null;
          this.afterSelect();
          return;
        }
        const s = selOf(L, hit.target);
        if (!sameSel(s, this.sel)) {
          this.sel = s;
          this.history.breakCoalescing();
          this.afterSelect();
        }
        // wall / roof / span props slide along walls (or move to another wall) instead of by cells
        const tp = hit.target.kind === 'prop' ? L.props[hit.target.index] : null;
        if (tp && isAnchoredProp(tp)) {
          this.drag = { ...base, kind: 'slide', start: [0, 0], last: [0, 0], sel: s, end: tp.span ? nearerEnd(L, tp, r) : -1, moved: false, sx: e.clientX, sy: e.clientY };
          return;
        }
        const box = boxOf(L, hit.target);
        const y = box ? box.min[1] : (g?.y ?? 0);
        const p = rayPlaneY(r, Math.max(y, -0.5));
        if (p) this.drag = { ...base, kind: 'move', start: [0, 0], last: [0, 0], planeY: Math.max(y, -0.5), p0: p, sel: s, dx: 0, dz: 0 };
        return;
      }
      case 'ground':
      case 'elevation': {
        if (!cell) return;
        const shape: StrokeShape = e.shiftKey ? { kind: 'rect', a: cell, b: cell } : e.altKey ? { kind: 'line', a: cell, b: cell, size: this.o.size } : { kind: 'cells', cells: brushCells(cell[0], cell[1], this.o.size) };
        this.drag = { ...base, kind: 'stroke', start: cell, last: cell, shape };
        this.previewStroke();
        return;
      }
      case 'fill': {
        if (!g?.inGrid || !cell) return;
        this.commitOps([{ op: 'fill', x: cell[0], z: cell[1], ground: this.o.ground, sameLevel: this.o.fillSame, skipOccupied: true }], `填充 ${lab(GROUND_TYPES, this.o.ground)}`);
        return;
      }
      case 'building':
        if (!cell) return;
        this.drag = { ...base, kind: 'footprint', start: cell, last: cell, moved: false };
        this.previewFootprint();
        return;
      case 'prop': {
        const pl = isPropType(this.o.prop) ? propInfo(this.o.prop).placement : 'cell';
        if (pl === 'wall' || pl === 'roof' || pl === 'span') return this.placeAnchored(r, g);
        if (!g) return;
        if (propTraits(this.o.prop).footprint === 'free') {
          const q = (v: number) => Math.round(v * 4) / 4;
          const type = this.o.prop;
          this.commitOps([{ op: 'addProp', prop: { type, x: q(g.x), z: q(g.z), ...this.propExtra(type) } }], `放置${this.typeLabel(type)}`, undefined, { kind: 'prop', x: Math.floor(q(g.x)), z: Math.floor(q(g.z)) });
          return;
        }
      }
        if (!cell) return;
        this.drag = { ...base, kind: 'propRun', start: cell, last: cell };
        this.previewPropRun();
        return;
      case 'stairs':
        if (!cell) return;
        return this.placeStairs(cell);
      case 'npc': {
        if (!cell) return;
        const res = tryOps(L, [{ op: 'addNpc', npc: { x: cell[0], z: cell[1], facing: this.o.npcFacing as never, palette: this.o.npcPalette as never, archetype: this.o.npcArchetype as never } }]);
        if (!res.ok) return this.problem(friendly(res.problem));
        this.commitLayout(res.layout, '放置人物', undefined, selOf(res.layout, { kind: 'npc', index: res.layout.npcs.length - 1 }));
        return;
      }
      case 'zone': {
        if (!cell || !g) return;
        const sz = this.sel?.kind === 'zone' ? L.zones.find((z) => z.id === (this.sel as { id: string }).id) : undefined;
        if (sz && !e.shiftKey) {
          const tol = Math.max(0.3, this.app.cam.distance * 0.006);
          for (let k = 0; k < sz.rects.length; k++) {
            const edges = rectEdgeAt(sz.rects[k], g.x, g.z, tol);
            if (edges) {
              this.drag = { ...base, kind: 'zoneEdit', start: cell, last: cell, zone: sz.id, end: k, edges, moved: false, sx: e.clientX, sy: e.clientY };
              return;
            }
          }
          const k = sz.rects.findIndex((q) => cell[0] >= q.x && cell[1] >= q.z && cell[0] < q.x + q.w && cell[1] < q.z + q.d);
          if (k >= 0) {
            this.drag = { ...base, kind: 'zoneEdit', start: cell, last: cell, zone: sz.id, end: k, moved: false, sx: e.clientX, sy: e.clientY };
            return;
          }
        }
        this.drag = { ...base, kind: 'zoneNew', start: cell, last: cell, moved: false, zone: sz && e.shiftKey ? sz.id : undefined };
        this.previewZone();
        return;
      }
      case 'spot': {
        if (!cell) return;
        const sp = spotAt(L, cell[0], cell[1]);
        if (sp) {
          // select it; dragging moves it
          if (!(this.sel?.kind === 'spot' && this.sel.id === sp.id)) {
            this.sel = { kind: 'spot', id: sp.id };
            this.history.breakCoalescing();
            this.afterSelect();
          }
          this.drag = { ...base, kind: 'spotMove', start: cell, last: cell, zone: sp.id, moved: false };
          return;
        }
        const id = nextSpotId(L, this.o.spotKind);
        const { form, what } = spotFormAt(L, cell[0], cell[1], this.o.spotBind);
        const res = tryOps(L, [{ op: 'addSpot', spot: { id, kind: this.o.spotKind, ...form } }]);
        if (!res.ok) return this.problem(friendly(res.problem));
        this.commitLayout(res.layout, `放置${SPOT_KIND_LABEL[this.o.spotKind]}点`, undefined, { kind: 'spot', id });
        this.msg(`放置${SPOT_KIND_LABEL[this.o.spotKind]}点 ${id}：${what}`);
        return;
      }
      case 'spawn':
        if (!cell) return;
        this.commitOps([{ op: 'setSpawn', x: cell[0] + 0.5, z: cell[1] + 0.5 }], '设置出生点');
        return;
      case 'eraser':
        if (!cell) return;
        this.drag = { ...base, kind: 'eraseRect', start: cell, last: cell, moved: false };
        this.overlays.setBrush(L, [cell], 'bad');
        return;
    }
  }

  private onMove(e: PointerEvent): void {
    const r = this.rayAt(e.clientX, e.clientY);
    const d = this.drag;
    if (d?.kind === 'pan') {
      const c = this.app.cam;
      const p = rayPlaneY(r, (d.grab as THREE.Vector3).y);
      if (p) {
        const g = d.grab as THREE.Vector3;
        const t = c.target;
        c.setTarget(t.x + (g.x - p.x), t.z + (g.z - p.z), t.y, true);
      }
      return;
    }
    if (e.target !== this.app.renderer.domElement && !d) return;
    const hit = pick(d ? d.base : this.layout, r);
    this.hover = hit;
    this.lastRay = r;
    const cell = this.cellOf(hit.ground);
    if (this.tip.style.display !== 'none') this.placeTip();
    if (d && cell && (cell[0] !== d.last[0] || cell[1] !== d.last[1])) {
      const prev = d.last;
      d.last = cell;
      d.moved = true;
      if (d.kind === 'stroke' && d.shape) {
        if (d.shape.kind === 'cells') d.shape.cells.push(...lineCells(prev, cell, this.o.size));
        else d.shape.b = cell;
        this.previewStroke();
      } else if (d.kind === 'footprint') this.previewFootprint();
      else if (d.kind === 'propRun') this.previewPropRun();
      else if (d.kind === 'eraseRect') this.overlays.setBrush(d.base, shapeCells({ kind: 'rect', a: d.start, b: cell }), 'bad');
      else if (d.kind === 'zoneNew' || d.kind === 'zoneEdit') this.previewZone();
      else if (d.kind === 'spotMove') this.previewSpotMove();
    }
    if (d && (d.kind === 'move' || d.kind === 'resize')) this.previewMove(r);
    // a click on a hung prop only selects it: sliding starts after the pointer travels 6 px
    if (d?.kind === 'slide' && (d.moved || Math.hypot(e.clientX - (d.sx ?? e.clientX), e.clientY - (d.sy ?? e.clientY)) > 6)) this.previewSlide(r);
    if (!d) this.updateHoverOverlay();
    this.updateStatusCell();
    this.positionLevelLabels();
  }

  private onUp(e: PointerEvent): void {
    const d = this.drag;
    if (!d) return;
    if (d.kind === 'pan' && e.button !== d.button) return;
    if (d.kind !== 'pan' && e.button !== 0) return;
    this.drag = null;
    switch (d.kind) {
      case 'stroke':
      case 'footprint':
      case 'propRun':
      case 'move':
      case 'resize':
      case 'slide':
      case 'zoneEdit':
      case 'spotMove':
        if (d.kind === 'spotMove' && !d.moved) break;
        if (d.kind === 'slide') this.overlays.setMarker(null);
        if (d.preview && d.preview !== d.base) this.commitLayout(d.preview, this.dragLabel(d), undefined, d.newSel);
        else {
          if (d.problem && (d.moved || d.kind !== 'move')) this.problem(friendly(d.problem));
          this.show(this.layout, true);
        }
        break;
      case 'zoneNew': {
        if (!d.moved) {
          // a click: select the zone under the cell (or nothing)
          const z = zonesAt(this.layout, d.start[0], d.start[1])[0];
          this.sel = z ? { kind: 'zone', id: z.id } : null;
          this.afterSelect();
          this.refreshZones();
        } else if (d.preview) this.commitLayout(d.preview, d.zone ? '给区域加一块' : '新建区域', undefined, d.newSel);
        else {
          if (d.problem) this.problem(friendly(d.problem));
          this.refreshZones();
        }
        break;
      }
      case 'eraseRect': {
        if (!d.moved) {
          const t = this.hover?.target;
          if (t) this.commitOps(deleteOps(selOf(this.layout, t)), '删除物体');
          else this.msg('这里没有可删除的物体');
        } else {
          const rect = shapeCells({ kind: 'rect', a: d.start, b: d.last });
          const xs = rect.map((c) => c[0]);
          const zs = rect.map((c) => c[1]);
          const x = Math.min(...xs);
          const z = Math.min(...zs);
          this.commitOps([{ op: 'erase', rect: { x, z, w: Math.max(...xs) - x + 1, d: Math.max(...zs) - z + 1 } }], '框选删除');
          // erase does not touch zones (they are areas, not objects)
        }
        break;
      }
    }
    this.updateHoverOverlay();
  }

  private dragLabel(d: Drag): string {
    switch (d.kind) {
      case 'stroke':
        return this.tool === 'ground' ? `涂 ${lab(GROUND_TYPES, this.o.ground)}` : this.o.elev === 'raise' ? '抬高地面' : this.o.elev === 'lower' ? '降低地面' : `设为第 ${this.o.level} 层`;
      case 'footprint':
        return '新建建筑';
      case 'propRun':
        return `放置${this.typeLabel(this.o.prop)}`;
      case 'move':
        return '移动';
      case 'resize':
        return '调整占地';
      case 'slide':
        return '改挂道具';
      case 'zoneEdit':
        return '调整区域';
      case 'spotMove':
        return '移动活动点';
      default:
        return '编辑';
    }
  }

  private cancelDrag(): void {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    this.show(this.layout, true);
    this.overlays.setMarker(null);
    this.refreshZones();
    this.updateHoverOverlay();
    this.msg('已取消');
  }

  // ----------------------------------------------------------------- tool previews
  private stroke(): { op: PortOp; cells: Cell[] } | null {
    const d = this.drag;
    if (!d?.shape) return null;
    const edit = this.tool === 'ground' ? groundEdit('ground', this.o.ground) : groundEdit('elevation', this.o.elev, this.o.level);
    let shape = d.shape;
    if (shape.kind === 'cells') shape = { kind: 'cells', cells: clipCells(shape.cells, d.base.width, d.base.depth) };
    return { op: strokeOp(shape, edit), cells: shapeCells(shape) };
  }

  private previewStroke(): void {
    const d = this.drag as Drag;
    const s = this.stroke();
    if (!s) return;
    const r = tryOps(d.base, [s.op]);
    this.overlays.setBrush(d.base, s.cells, r.ok ? 'neutral' : 'bad');
    if (r.ok) {
      d.preview = r.layout;
      d.problem = undefined;
      this.show(r.layout);
    } else {
      d.problem = r.problem;
      this.showTip(friendly(r.problem));
    }
  }

  private buildingOp(a: Cell, b: Cell, dragged: boolean): PortOp {
    const tp = this.o.tpl;
    const fp = dragged ? footprint(a, b) : { x: a[0], z: a[1], w: tp.w, d: tp.d };
    const bi: BuildingInput = { ...tp, ...fp };
    if (this.o.tplStyle) bi.style = this.o.tplStyle as StyleId;
    return { op: 'addBuilding', building: bi };
  }

  private previewFootprint(): void {
    const d = this.drag as Drag;
    const dragged = d.start[0] !== d.last[0] || d.start[1] !== d.last[1];
    const op = this.buildingOp(d.start, d.last, dragged);
    const b = (op as { building: BuildingInput }).building;
    const cells = shapeCells({ kind: 'rect', a: [b.x, b.z], b: [b.x + b.w - 1, b.z + b.d - 1] });
    const r = tryOps(d.base, [op]);
    this.overlays.setBrush(d.base, cells, r.ok ? 'ok' : 'bad');
    if (r.ok) {
      d.preview = r.layout;
      d.problem = undefined;
      d.newSel = { kind: 'building', id: r.layout.buildings[r.layout.buildings.length - 1].id };
      this.show(r.layout);
      this.showTip(`${b.w}×${b.d} ${lab(BUILDING_KINDS, b.kind)}`, 'info', 1200);
    } else {
      d.preview = null;
      d.problem = r.problem;
      this.show(d.base);
      this.showTip(`${b.w}×${b.d}：${friendly(r.problem)}`);
    }
  }

  private previewPropRun(): void {
    const d = this.drag as Drag;
    const cells = runCells(d.start, d.last, this.o.spacing);
    const type = this.o.prop;
    const ops: PortOp[] = cells.map(([x, z]) => ({ op: 'addProp', prop: { type, x, z, ...this.propExtra(type) } }));
    const r = applyLenient(d.base, ops);
    const extra = this.propExtra(type);
    const fp = cells.flatMap(([x, z]): Cell[] => {
      const f = propFootprint({ type, x, z, rot: extra.rot as never });
      return f ? shapeCells({ kind: 'rect', a: [f.x, f.z], b: [f.x + f.w - 1, f.z + f.d - 1] }) : [[x, z]];
    });
    this.overlays.setBrush(d.base, fp, r.applied === cells.length ? 'ok' : r.applied ? 'neutral' : 'bad');
    d.preview = r.applied ? r.layout : null;
    d.problem = r.skipped[0];
    this.show(r.applied ? r.layout : d.base);
    if (r.skipped.length) this.showTip(`${r.applied} 个可放置，${r.skipped.length} 个跳过：${friendly(r.skipped[0])}`, r.applied ? 'info' : 'bad');
  }

  /** Dragging a spot: the cell under the pointer, bound to what is beside it (spot tool's 贴附 option). */
  private previewSpotMove(): void {
    const d = this.drag as Drag;
    const id = d.zone as string;
    const { form, what } = spotFormAt(d.base, d.last[0], d.last[1], this.o.spotBind);
    const patch = { x: null, z: null, prop: null, building: null, ...form };
    const r = tryOps(d.base, [{ op: 'updateSpot', id, patch }]);
    this.overlays.setBrush(d.base, [d.last], r.ok ? 'ok' : 'bad');
    if (r.ok) {
      d.preview = r.layout;
      d.problem = undefined;
      d.newSel = { kind: 'spot', id };
      this.showTip(what, 'info', 1200);
    } else {
      d.preview = null;
      d.problem = r.problem;
      this.showTip(friendly(r.problem));
    }
  }

  private previewMove(r: Ray): void {
    const d = this.drag as Drag;
    const p = rayPlaneY(r, d.planeY ?? 0);
    if (!p || !d.p0 || !d.sel) return;
    const L = d.base;
    if (d.kind === 'move') {
      let dx = Math.round(p.x - d.p0.x);
      let dz = Math.round(p.z - d.p0.z);
      if (d.sel.kind === 'prop') {
        const pr = L.props.find((q) => Math.floor(q.x) === (d.sel as { x: number }).x && Math.floor(q.z) === (d.sel as { z: number }).z);
        if (pr && isFreeProp(pr)) {
          dx = Math.round((p.x - d.p0.x) * 4) / 4;
          dz = Math.round((p.z - d.p0.z) * 4) / 4;
        }
      }
      if (dx === d.dx && dz === d.dz) return;
      d.dx = dx;
      d.dz = dz;
      d.moved = true;
      if (!dx && !dz) {
        d.preview = null;
        this.show(L);
        return;
      }
      const res = tryOps(L, moveOps(L, d.sel, dx, dz));
      if (res.ok) {
        d.preview = res.layout;
        d.problem = undefined;
        d.newSel = movedSel(d.sel, Math.floor(dx), Math.floor(dz));
        if (d.sel.kind === 'prop') {
          const t = resolveSel(L, d.sel);
          if (t?.kind === 'prop') {
            const pr = L.props[t.index];
            d.newSel = { kind: 'prop', x: Math.floor(pr.x + dx), z: Math.floor(pr.z + dz) };
          }
        }
        this.show(res.layout);
        this.overlays.setSelection(boxOf(res.layout, resolveSel(res.layout, d.newSel) as Pickable));
      } else {
        d.problem = res.problem;
        this.showTip(friendly(res.problem));
      }
      return;
    }
    // resize
    const b = L.buildings.find((q) => q.id === (d.sel as { id: string }).id);
    if (!b) return;
    const e = d.edges as NonNullable<Drag['edges']>;
    let x0 = b.x;
    let x1 = b.x + b.w;
    let z0 = b.z;
    let z1 = b.z + b.d;
    if (e.l) x0 = Math.min(x1 - 1, Math.round(p.x));
    if (e.r) x1 = Math.max(x0 + 1, Math.round(p.x));
    if (e.t) z0 = Math.min(z1 - 1, Math.round(p.z));
    if (e.b) z1 = Math.max(z0 + 1, Math.round(p.z));
    const key = `${x0},${z0},${x1},${z1}`;
    if (key === `${d.dx}`) return;
    (d as { dx: unknown }).dx = key;
    const patch = { x: x0, z: z0, w: x1 - x0, d: z1 - z0 };
    if (patch.x === b.x && patch.z === b.z && patch.w === b.w && patch.d === b.d) {
      d.preview = null;
      this.show(L);
      return;
    }
    d.moved = true;
    const res = tryOps(L, [{ op: 'updateBuilding', id: b.id, patch }]);
    const cells = shapeCells({ kind: 'rect', a: [x0, z0], b: [x1 - 1, z1 - 1] });
    this.overlays.setBrush(L, cells, res.ok ? 'ok' : 'bad');
    if (res.ok) {
      d.preview = res.layout;
      d.problem = undefined;
      d.newSel = d.sel;
      this.show(res.layout);
      this.showTip(`${patch.w}×${patch.d}`, 'info', 900);
    } else {
      d.problem = res.problem;
      this.showTip(`${patch.w}×${patch.d}：${friendly(res.problem)}`);
    }
  }

  /** Zone tool drag: a new rect (or a rect added to the selected zone), or a rect resized / moved. */
  private previewZone(): void {
    const d = this.drag as Drag;
    const L = d.base;
    let ops: PortOp[];
    let rect: { x: number; z: number; w: number; d: number } | null;
    let id: string;
    if (d.kind === 'zoneNew') {
      rect = rectBetween(L, d.start, d.last);
      if (!rect) return;
      if (!d.moved) return this.overlays.setZones(L, zoneHue, this.sel?.kind === 'zone' ? this.sel.id : null, { rect, tone: 'ok' }, true);
      const zn = d.zone ? L.zones.find((z) => z.id === d.zone) : undefined;
      id = zn ? zn.id : nextZoneId(L);
      ops = zn ? [{ op: 'updateZone', id: zn.id, patch: { rects: [...zn.rects, rect] } }] : [{ op: 'addZone', zone: { id, label: `新区域 ${L.zones.length + 1}`, tags: [], rects: [rect] } }];
    } else {
      const zn = L.zones.find((z) => z.id === d.zone);
      const g = this.hover?.ground;
      if (!zn || !g || d.end === undefined) return;
      // a click inside the selected zone must not nudge it: editing starts after 6 px of travel
      if (!d.moved && Math.hypot(this.mouse.x - (d.sx ?? this.mouse.x), this.mouse.y - (d.sy ?? this.mouse.y)) <= 6) return;
      id = zn.id;
      rect = dragRect(zn.rects[d.end], d.edges ?? null, d.last[0] - d.start[0], d.last[1] - d.start[1], g.x, g.z);
      d.moved = true;
      const rects = zn.rects.map((q, k) => (k === d.end ? rect! : q));
      ops = [{ op: 'updateZone', id: zn.id, patch: { rects } }];
    }
    const res = tryOps(L, ops);
    d.preview = res.ok ? res.layout : null;
    d.problem = res.ok ? undefined : res.problem;
    d.newSel = { kind: 'zone', id };
    this.overlays.setZones(res.ok ? res.layout : L, zoneHue, id, { rect, tone: res.ok ? 'ok' : 'bad' }, true);
    this.showTip(res.ok ? `${rect.w}×${rect.d} 格` : `${rect.w}×${rect.d}：${friendly(res.problem)}`, res.ok ? 'info' : 'bad', 1500);
  }

  /** Select-tool drag of a wall / roof / span prop: slide it along walls or re-anchor a span end. */
  private previewSlide(r: Ray): void {
    const d = this.drag as Drag;
    const L = d.base;
    const t = d.sel ? resolveSel(L, d.sel) : null;
    if (t?.kind !== 'prop') return;
    const p = L.props[t.index];
    if (p.id === undefined) return;
    const info = propInfo(p.type);
    const cur = (d.end !== undefined && d.end >= 0 && p.span ? p.span[d.end] : p.attach) as EndAnchor | undefined;
    if (!cur) return;
    const h = (cur as { h: number }).h;
    const g = pick(L, r).ground;
    let cand: EndAnchor | null;
    if (info.placement === 'span') cand = this.spanEndAt(L, r, info.spanAnchors ?? ['wall'], h, h);
    else if (info.placement === 'roof') {
      const f = faceHit(L, r, 'roof', 0, 0, g?.t ?? Infinity);
      cand = f ? ({ ...f.anchor, h } as EndAnchor) : null;
    } else cand = faceHit(L, r, 'wall', h, 0, g?.t ?? Infinity)?.anchor ?? null;
    if (!cand) return;
    const key = JSON.stringify(cand);
    if (key === JSON.stringify(cur) && !d.moved) return;
    if ((d as { slideKey?: string }).slideKey === key) return;
    (d as { slideKey?: string }).slideKey = key;
    d.moved = true;
    const patch = d.end !== undefined && d.end >= 0 && p.span ? { span: p.span.map((a, k) => (k === d.end ? anchorForOp(L, cand) : a)) } : { attach: anchorForOp(L, cand) };
    const res = tryOps(L, [{ op: 'updateProp', id: p.id, patch } as PortOp]);
    this.overlays.setMarker(endPoint(L, cand), res.ok ? 'ok' : 'bad');
    if (res.ok) {
      d.preview = res.layout;
      d.problem = undefined;
      d.newSel = d.sel;
      this.show(res.layout);
      const nt = resolveSel(res.layout, d.sel as Sel);
      if (nt) this.overlays.setSelection(boxOf(res.layout, nt));
      this.showTip(describeAnchor(res.layout, cand), 'info', 1500);
    } else {
      d.preview = null;
      d.problem = res.problem;
      this.show(L);
      this.showTip(friendly(res.problem));
    }
  }

  private placeStairs(cell: Cell): void {
    const L = this.layout;
    const [x, z] = cell;
    const existing = L.stairs.find((s) => s.x === x && s.z === z);
    if (existing) {
      this.sel = { kind: 'stairs', x, z };
      return this.afterSelect();
    }
    if (x < 0 || z < 0 || x >= L.width || z >= L.depth) return;
    let rise = this.o.rise;
    let height = this.o.stairsHeight;
    if (rise === 'auto') {
      const h = L.elevation[z][x];
      let best: { r: string; dh: number } | null = null;
      for (const [r, nx, nz] of [['+x', x + 1, z], ['-x', x - 1, z], ['+z', x, z + 1], ['-z', x, z - 1]] as const) {
        if (nx < 0 || nz < 0 || nx >= L.width || nz >= L.depth || L.ground[nz][nx] === 'water') continue;
        const dh = L.elevation[nz][nx] - h;
        if (dh > 0 && (!best || dh > best.dh)) best = { r, dh };
      }
      if (!best) return this.problem('周围没有更高的格子：楼梯要放在低处、朝向较高的一侧（或在面板里手动选方向）');
      rise = best.r;
      height = Math.min(1, Math.max(0.05, best.dh));
    }
    if (this.commitOps([{ op: 'addStairs', stairs: { x, z, rise: rise as never, height } }], '放置楼梯', undefined, { kind: 'stairs', x, z })) this.afterSelect();
  }

  // ----------------------------------------------------------------- selection actions
  private afterSelect(): void {
    this.renderRight();
    this.updateSelectionBox();
    this.refreshZones();
    this.refreshLines();
  }

  private updateSelectionBox(): void {
    const t = this.sel && this.sel.kind !== 'zone' ? resolveSel(this.layout, this.sel) : null;
    this.overlays.setSelection(t ? boxOf(this.layout, t) : null);
  }

  private nudge(dx: number, dz: number): void {
    const s = this.sel;
    if (!s || (!dx && !dz)) return;
    // one coalescing run per selected object (clicking another object breaks the run)
    this.commitOps(moveOps(this.layout, s, dx, dz), '微调位置', `nudge:${s.kind}:${s.kind === 'building' ? s.id : ''}`, movedSel(s, dx, dz));
  }

  private deleteSelection(): void {
    const s = this.sel;
    if (!s) return this.msg('没有选中物体');
    if (s.kind === 'spawn') return this.problem('出生点不能删除（用“出生”工具移动它）');
    const L = this.layout;
    if (s.kind === 'zone') {
      // its spawners go with it (they cannot live without their zone); routine targets still pointing at it make the validator refuse
      const crowd = L.population.filter((p) => p.zone === s.id);
      const ops: PortOp[] = [...crowd.map((p): PortOp => ({ op: 'removePopulation', id: p.id })), { op: 'removeZone', id: s.id }];
      const go = () => this.commitOps(ops, crowd.length ? `删除区域和它的 ${crowd.length} 组人群` : '删除区域', undefined, null);
      if (!crowd.length) return void go();
      this.setBanner(el('span', {}, `区域「${L.zones.find((z) => z.id === s.id)?.label ?? s.id}」里有 ${crowd.length} 组人群（${crowd.map((p) => p.id).join('、')}），会一起删除。`), button('一起删除', () => (this.hideBanner(), go()), { class: 'danger' }), button('取消', () => this.hideBanner()));
      return;
    }
    if (s.kind === 'building') {
      const hung = propsOnBuilding(L, s.id);
      if (hung.length) {
        this.setBanner(
          el('span', {}, `删除建筑 ${s.id} 会同时删除挂在它上面的 ${hung.length} 个道具：${hung.map((q) => `${this.typeLabel(q.type)} ${q.id ?? ''}`).join('、')}。`),
          button('一起删除', () => (this.hideBanner(), this.commitOps(deleteOps(s), '删除建筑和挂在上面的道具', undefined, null)), { class: 'danger' }),
          button('取消', () => this.hideBanner()),
        );
        return;
      }
    }
    this.commitOps(deleteOps(s), '删除', undefined, null);
  }

  private duplicateSelection(): void {
    if (!this.sel) return this.msg('没有选中物体');
    const r = duplicate(this.layout, this.sel);
    if (!r) return this.problem('附近没有空位可以放副本');
    this.commitLayout(r.layout, '复制物体', undefined, r.sel);
  }

  // ----------------------------------------------------------------- hover overlay + labels
  private updateHoverOverlay(): void {
    const L = this.layout;
    const h = this.hover;
    const g = h?.ground;
    if (this.drag || !this.active) return;
    // picking a routine target: outline what a click would choose
    if (this.picker) {
      this.overlays.setBrush(L, g?.inGrid ? [[g.cx, g.cz]] : [], 'neutral');
      const t = h?.target;
      this.overlays.setHover(t && (t.kind === 'building' || t.kind === 'prop') ? boxOf(L, t) : null);
      return;
    }
    if (this.tool === 'prop' && isPropType(this.o.prop)) {
      const pl = propInfo(this.o.prop).placement;
      if (pl === 'wall' || pl === 'roof' || pl === 'span') return this.previewAnchored();
      this.overlays.setMarker(null);
    }
    if (!g) {
      this.overlays.setBrush(L, []);
      this.overlays.setHover(null);
      return;
    }
    let cells: Cell[] = [];
    let tone: 'ok' | 'bad' | 'neutral' = 'neutral';
    this.overlays.setHover(null);
    switch (this.tool) {
      case 'ground':
      case 'elevation':
        cells = brushCells(g.cx, g.cz, this.o.size);
        break;
      case 'building': {
        const op = this.buildingOp([g.cx, g.cz], [g.cx, g.cz], false);
        const b = (op as { building: BuildingInput }).building;
        cells = shapeCells({ kind: 'rect', a: [b.x, b.z], b: [b.x + b.w - 1, b.z + b.d - 1] });
        tone = tryOps(L, [op]).ok ? 'ok' : 'bad';
        break;
      }
      case 'select':
      case 'eraser': {
        const t = h?.target;
        const sel = this.sel ? resolveSel(L, this.sel) : null;
        if (t && JSON.stringify(t) !== JSON.stringify(sel)) this.overlays.setHover(boxOf(L, t));
        if (this.tool === 'eraser') {
          cells = [[g.cx, g.cz]];
          tone = 'bad';
        }
        break;
      }
      case 'prop': {
        const type = this.o.prop;
        if (propTraits(type).footprint === 'free') {
          cells = [[g.cx, g.cz]];
          break;
        }
        const extra = this.propExtra(type);
        const f = propFootprint({ type, x: g.cx, z: g.cz, rot: extra.rot as never }) ?? { x: g.cx, z: g.cz, w: 1, d: 1 };
        cells = shapeCells({ kind: 'rect', a: [f.x, f.z], b: [f.x + f.w - 1, f.z + f.d - 1] });
        const key = JSON.stringify([type, g.cx, g.cz, extra]);
        if (key !== this.propHoverKey) {
          this.propHoverKey = key;
          const res = tryOps(L, [{ op: 'addProp', prop: { type, x: g.cx, z: g.cz, ...extra } as never }]);
          this.cellTone = res.ok ? 'ok' : 'bad';
          if (!res.ok && propInfo(type).placement === 'rect') this.showTip(friendly(res.problem), 'bad', 1500);
        }
        tone = this.cellTone;
        break;
      }
      case 'spot': {
        cells = [[g.cx, g.cz]];
        if (!g.inGrid) break;
        const key = JSON.stringify(['spot', g.cx, g.cz, this.o.spotKind, this.o.spotBind]);
        if (key !== this.propHoverKey) {
          this.propHoverKey = key;
          const sp = spotAt(L, g.cx, g.cz);
          if (sp) {
            this.cellTone = 'ok';
            this.showTip(`${spotName(sp)}：点击选中，拖动换位置`, 'info', 1500);
          } else {
            const { form, what } = spotFormAt(L, g.cx, g.cz, this.o.spotBind);
            const res = tryOps(L, [{ op: 'addSpot', spot: { id: nextSpotId(L, this.o.spotKind), kind: this.o.spotKind, ...form } }]);
            this.cellTone = res.ok ? 'ok' : 'bad';
            this.showTip(res.ok ? `${SPOT_KIND_LABEL[this.o.spotKind]}点：${what}` : friendly(res.problem), res.ok ? 'info' : 'bad', 1500);
          }
        }
        tone = this.cellTone;
        break;
      }
      default:
        cells = [[g.cx, g.cz]];
    }
    this.overlays.setBrush(L, g.inGrid || this.tool === 'prop' ? cells : [], tone);
  }

  private v = new THREE.Vector3();
  private project(x: number, y: number, z: number): { x: number; y: number } | null {
    const v = this.v.set(x, y, z).project(this.app.cam.camera);
    if (v.z > 1 || v.z < -1) return null;
    const rect = this.app.renderer.domElement.getBoundingClientRect();
    return { x: rect.left + (v.x * 0.5 + 0.5) * rect.width, y: rect.top + (1 - (v.y * 0.5 + 0.5)) * rect.height };
  }

  private positionLabels(): void {
    if (!this.active) return;
    const L = this.layout;
    let n = 0;
    if (this.overlays.toggles.labels && this.app.cam.distance < 260)
      for (const b of L.buildings) {
        if (!isFunctionalKind(b.kind)) continue;
        const top = buildingBase(L, b) + b.floors * b.floorHeight + 1.2;
        const p = this.project(b.x + b.w / 2, top, b.z + b.d / 2);
        if (!p) continue;
        let e = this.labelPool[n];
        if (!e) {
          e = el('div', { class: 'pd-label' });
          this.labelPool.push(e);
          this.labels.append(e);
        }
        const text = `${lab(BUILDING_KINDS, b.kind)}${b.name ? ` · ${b.name}` : ''}`;
        if (e.textContent !== text) e.textContent = text;
        e.style.display = '';
        e.style.left = `${p.x}px`;
        e.style.top = `${p.y}px`;
        n++;
      }
    for (let i = n; i < this.labelPool.length; i++) this.labelPool[i].style.display = 'none';
    // zone names while zones are shown
    let zn = 0;
    const pk = this.picker;
    const zonesOn = this.overlays.toggles.zones || this.tool === 'zone' || this.sel?.kind === 'zone' || (!!pk && 'kinds' in pk && pk.kinds.includes('zone'));
    if (zonesOn && this.app.cam.distance < 300)
      for (const z of L.zones) {
        const [cx, cz] = zoneLabelCell(z);
        const p = this.project(cx, (L.elevation[Math.floor(cz)]?.[Math.floor(cx)] ?? 0) + 0.3, cz);
        if (!p) continue;
        let e = this.zonePool[zn];
        if (!e) {
          e = el('div', { class: 'pd-label pd-zlabel' });
          this.zonePool.push(e);
          this.labels.append(e);
        }
        const text = z.label;
        if (e.textContent !== text) e.textContent = text;
        e.style.borderColor = `hsl(${Math.round(zoneHue(z.id) * 360)} 70% 55%)`;
        e.style.display = '';
        e.style.left = `${p.x}px`;
        e.style.top = `${p.y}px`;
        zn++;
      }
    for (let i = zn; i < this.zonePool.length; i++) this.zonePool[i].style.display = 'none';
    // activity spots: a glyph badge (and its name) on each
    let sn = 0;
    if (this.spotsShown() && this.app.cam.distance < 140) {
      const pk2 = this.picker;
      const only = pk2 && 'kinds' in pk2 && pk2.kinds.includes('spot') ? pk2.spotKinds : undefined;
      for (const sp of L.spots) {
        const at = placeOf(L, sp);
        if (typeof at === 'string') continue;
        const p = this.project(at.x + 0.5, (L.elevation[at.z]?.[at.x] ?? 0) + 0.2, at.z + 0.5);
        if (!p) continue;
        let e = this.spotPool[sn];
        if (!e) {
          e = el('div', { class: 'pd-label pd-spotlabel' });
          this.spotPool.push(e);
          this.labels.append(e);
        }
        const text = `${SPOT_GLYPH[sp.kind]}${sp.label && this.app.cam.distance < 60 ? ` ${sp.label}` : ''}`;
        if (e.textContent !== text) e.textContent = text;
        e.dataset.verb = verbOfKind(sp.kind);
        e.classList.toggle('on', this.sel?.kind === 'spot' && this.sel.id === sp.id);
        e.classList.toggle('off', !!only && !only.includes(sp.kind));
        e.style.display = '';
        e.style.left = `${p.x}px`;
        e.style.top = `${p.y}px`;
        sn++;
      }
    }
    for (let i = sn; i < this.spotPool.length; i++) this.spotPool[i].style.display = 'none';
    this.positionLevelLabels();
  }

  private positionLevelLabels(): void {
    const L = this.layout;
    const g = this.hover?.ground;
    let n = 0;
    const show = this.active && (this.overlays.toggles.levels || this.tool === 'elevation') && g && g.inGrid && this.app.cam.distance < 120;
    if (show && g) {
      const R = 4;
      for (let z = g.cz - R; z <= g.cz + R; z++)
        for (let x = g.cx - R; x <= g.cx + R; x++) {
          if (x < 0 || z < 0 || x >= L.width || z >= L.depth || L.ground[z][x] === 'water') continue;
          const p = this.project(x + 0.5, L.elevation[z][x] + 0.05, z + 0.5);
          if (!p) continue;
          let e = this.lvPool[n];
          if (!e) {
            e = el('div', { class: 'pd-lv' });
            this.lvPool.push(e);
            this.labels.append(e);
          }
          const t = String(L.levels[z][x]);
          if (e.textContent !== t) e.textContent = t;
          e.style.display = '';
          e.style.left = `${p.x}px`;
          e.style.top = `${p.y}px`;
          n++;
        }
    }
    for (let i = n; i < this.lvPool.length; i++) this.lvPool[i].style.display = 'none';
  }
}

/** Most present agents inside one default camera view (DEFAULT_VIEW_CELLS window, anchored at each agent). */
function maxInView(agents: readonly { present: boolean; x: number; z: number }[]): number {
  const a = agents.filter((q) => q.present);
  const W = DEFAULT_VIEW_CELLS.across;
  const D = DEFAULT_VIEW_CELLS.deep;
  let best = 0;
  for (const o of a) {
    // windows whose west / north edge passes through one agent: one of them is the fullest
    let n = 0;
    for (const q of a) if (q.x >= o.x && q.x < o.x + W && Math.abs(q.z - o.z) < D / 2) n++;
    best = Math.max(best, n);
  }
  return best;
}

/** Same file content (cheap row checks first, then the normalised raw form). */
function sameContent(a: PortLayout, b: PortLayout): boolean {
  if (a.width !== b.width || a.depth !== b.depth || a.buildings.length !== b.buildings.length || a.props.length !== b.props.length) return false;
  return JSON.stringify(toRaw(a)) === JSON.stringify(toRaw(b));
}

/** Installs the designer when the port store is writable (dev server). */
export function installDesigner(app: App, openNow: boolean): Designer | null {
  if (!app.store.writable) return null;
  const d = new Designer(app);
  const ws = new URLSearchParams(location.search).get('workshop');
  if (ws) d.openWorkshop(ws === '1' ? undefined : ws);
  else if (openNow) d.open();
  (window as unknown as { __designer: Designer }).__designer = d;
  return d;
}
