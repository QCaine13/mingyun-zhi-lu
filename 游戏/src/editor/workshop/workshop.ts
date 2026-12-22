// 道具工坊: the place where prop DEFINITIONS are made and edited (prop-designer.md §3.4), as opposed
// to placing them in a port (the port designer). Reached from the designer's top bar (道具工坊) or
// by URL (?edit=1&workshop=1, or workshop=<id>).
//
// It borrows the running game's view: while open, the app shows a small stage port with the prop
// being edited (stage.ts) and the hero beside it for scale; the designer's own layout comes back on
// exit. Every edit is a validated definition op (src/props/ops.ts) and one undo step; nothing is
// written until Save (content API, with the conflict banner and a local draft like the designer).
import * as THREE from 'three';
import type { App } from '../../game/app';
import { isTyping, button, checkbox, el, numberInput, row, select, textInput, type Option } from '../ui';
import { PROP_CATEGORIES, PERIODS, STYLES, type PropParamSpec } from '../../port/styles';
import type { PortLayout, Prop, StyleId } from '../../port/layout';
import { TIME_NAMES, type TimeName } from '../../render/lighting';
import { DEFAULT_WIND } from '../../render/animation';
import { PROP_ATLAS } from '../../art/propAtlasLayout';
import { applyPropDefOps, PropDefOpError, type PropDefOp } from '../../props/ops';
import { propDefRaw } from '../../props/format';
import { partBounds } from '../../props/orient';
import { resolvePlacement } from '../../props/placement';
import { checkPropDef, readyStyles } from '../../props/validate';
import { PROP_MATERIALS, PROP_MOTIONS, type PropDef, type PropPart, type StyleOverride } from '../../props/types';
import { rayBox } from '../picking';
import { BLANKS, CATEGORY_ZH, CHECK_ZH, atlasName, materialName, DefHistory, ID_RE, MOTION_ZH, PLACEMENT_ZH, SHAPE_ZH, enumLabel, fieldSpec, motionFields, newDefinition, newMotion, newPart, shapeFields, shapeHasGeometry, shapesFor, zhProblem, type FieldSpec } from './model';
import { ContentConflict, ContentInvalid, PropLibrary } from './content';
import { checkDefinition, measureDef, budgetClass, type CheckReport } from './check';
import { atlasCell, materialSwatch, thumbnail } from './swatches';
import { buildStage, placeNear, type Stage } from './stage';
import { CastWorkshop } from './cast';

export interface WorkshopHost {
  /** leave the workshop: the designer shows its own layout again */
  exit(): void;
  /** the designer's working layout and port id (for "try it in a port") */
  layout(): PortLayout;
  portId(): string;
  /** a definition changed on disk while the workshop is closed: rebuild the designer's view */
  refresh(): void;
}

const TIME_ZH: Record<TimeName, string> = { dawn: '黎', day: '白', dusk: '黄', night: '夜' };
const STYLE_ZH = (id: string) => STYLES.find((s) => s.id === id)?.label ?? id;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

export const WORKSHOP_CSS = /* css */ `
.ws-right { width: 280px; max-width: 55vw; }
.ws-right.collapsed { display: none !important; }
.ws-fold { right: 8px; bottom: 30px; z-index: 13; height: 24px !important; padding: 0 8px !important; border-radius: 4px; }
.pd .ws-fold { position: fixed; }
.ws-figure { display: flex; align-items: flex-end; justify-content: center; height: 84px; background: #1a1d24; border-radius: 4px; }
.ws-looks { display: flex; flex-direction: column; gap: 4px; }
.ws-look-row { display: flex; align-items: flex-end; gap: 3px; }
.ws-look-row small { width: 40px; color: var(--dim); }
.ws-look-row canvas { background: rgba(255,255,255,.04); border-radius: 3px; image-rendering: pixelated; }
@media (max-width: 700px) {
  .pd-right.ws-right { top: auto; left: 0; right: 0; bottom: 26px; width: auto; max-width: none; height: 46vh; border-width: 1px 0 0; }
  .ws-fold { bottom: calc(46vh + 30px); }
  .ws-folded .ws-fold { bottom: 30px; }
}
.ws-lib { position: fixed; left: 0; right: 0; top: 36px; bottom: 26px; overflow-y: auto; padding: 10px; z-index: 11; background: rgba(12,14,20,.94); }
.ws-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; }
.ws-card { border: 1px solid var(--line); border-radius: 6px; padding: 6px; cursor: pointer; background: rgba(255,255,255,.03); display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.ws-card:hover { border-color: rgba(255,217,160,.45); }
.ws-card img, .ws-card .ws-noimg { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 4px; background: #1a1d24; image-rendering: pixelated; }
.ws-card b { color: var(--acc); }
.ws-card small { color: var(--dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ws-parts > div { display: flex; align-items: center; gap: 3px; padding: 1px 2px; border-radius: 4px; cursor: pointer; }
.ws-parts > div.on { background: rgba(255,217,160,.16); }
.ws-parts > div span.n { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ws-parts button { height: 20px !important; padding: 0 4px !important; }
.ws-sw { display: grid; grid-template-columns: repeat(auto-fill, 30px); gap: 3px; margin: 3px 0; }
.ws-sw button { width: 30px; height: 30px !important; padding: 0 !important; border: 1px solid var(--line) !important; background-size: cover; image-rendering: pixelated; font-size: 9px; overflow: hidden; }
.ws-sw button.on { outline: 2px solid var(--acc); }
.ws-cells { display: flex; flex-wrap: wrap; gap: 3px; margin: 3px 0; }
.ws-cells button { height: auto !important; padding: 2px !important; border: 1px solid var(--line) !important; }
.ws-cells button.on { outline: 2px solid var(--acc); }
.ws-cells img { display: block; image-rendering: pixelated; }
.ws-vec { display: flex; gap: 2px; align-items: center; width: 100%; }
.ws-vec input { width: 0 !important; min-width: 0; flex: 1; padding: 2px 3px !important; -moz-appearance: textfield; }
.ws-vec input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
.ws-wide { margin: 3px 0; }
.ws-wide > label { color: var(--dim); display: block; margin-bottom: 1px; }
.ws-vec small { color: var(--dim); }
.ws-nudge button { height: 20px !important; padding: 0 3px !important; font-size: 11px; }
.ws-step { padding: 2px 0; border-bottom: 1px solid var(--line); }
.ws-step .dim { font-size: 11px; }
.ws-back { position: fixed; right: 10px; top: 10px; z-index: 20; padding: 6px 12px; border-radius: 6px; }
.ws-tints { display: flex; gap: 3px; flex-wrap: wrap; align-items: center; }
.ws-tints input[type=color] { width: 26px; height: 22px; padding: 0; border: 1px solid var(--line); background: none; }
`;

type View = 'library' | 'editor';

export class Workshop {
  isOpen = false;
  /** which library: props (道具工坊) or archetypes (角色工坊) */
  section: 'props' | 'cast' = 'props';
  readonly cast: CastWorkshop;
  private view: View = 'library';
  private lib = new PropLibrary();
  private def: PropDef | null = null;
  private history: DefHistory | null = null;
  /** rev the working copy is based on (null: not on disk yet) */
  private baseRev: string | null = null;
  private savedDef: PropDef | null = null;
  private selPart: string | null = null;
  private style: StyleId = 'iberian';
  private stage: Stage | null = null;
  private measured: { triangles: number; top: number } | null = null;
  private report: CheckReport | null = null;
  private reportFor: PropDef | null = null;
  private checking = false;
  private autoTurn = false;
  private turnT = 0;
  private trying = false;
  private portsCache: { id: string; raw: unknown }[] | null = null;
  private prevMode: { yaw: number; pitch: number; target: THREE.Vector3; distance: number } | null = null;
  private outline: THREE.LineSegments;
  private raycaster = new THREE.Raycaster();
  // DOM
  private root: HTMLDivElement;
  private top!: HTMLDivElement;
  private right!: HTMLDivElement;
  private bottom!: HTMLDivElement;
  private msgEl!: HTMLSpanElement;
  private libEl: HTMLDivElement | null = null;
  private banner: HTMLDivElement | null = null;
  private dialog: HTMLDivElement | null = null;
  private backBtn: HTMLButtonElement | null = null;
  private tip!: HTMLDivElement;
  private tipTimer = 0;
  private fold!: HTMLButtonElement;

  private toggleFold(): void {
    this.right.classList.toggle('collapsed');
    const c = this.right.classList.contains('collapsed');
    this.fold.textContent = c ? '◂ 展开面板' : '▸ 收起面板';
    this.root.classList.toggle('ws-folded', c);
    this.camSet = false;
    if (this.section === 'cast') this.cast.renderAfterTry();
    else if (this.def) this.showStage(this.def, true);
  }

  constructor(
    private app: App,
    private host: WorkshopHost,
  ) {
    document.head.append(el('style', {}, WORKSHOP_CSS));
    this.root = el('div', { class: 'pd', style: 'display:none' });
    document.body.append(this.root);
    this.top = el('div', { class: 'pd-panel pd-top' });
    this.right = el('div', { class: 'pd-panel pd-right ws-right' });
    this.bottom = el('div', { class: 'pd-panel pd-bottom' });
    this.msgEl = el('span');
    this.tip = el('div', { class: 'pd-tip', style: 'display:none' });
    this.bottom.append(this.msgEl);
    // panel toggle: beside the view on wide panes, a sheet under it on narrow ones; either can fold away
    this.fold = button('▸ 收起面板', () => this.toggleFold(), { class: 'pd-panel ws-fold', title: '收起 / 展开右侧（窄屏时是下方）的面板，让 3D 视图更大' });
    this.root.append(this.top, this.right, this.bottom, this.tip, this.fold);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24 * 3), 3));
    this.outline = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffd9a0, depthTest: false, transparent: true, opacity: 0.95, fog: false, toneMapped: false }));
    this.outline.renderOrder = 30;
    this.outline.frustumCulled = false;
    this.outline.visible = false;
    this.lib.onExternal = (id) => {
      if (!this.isOpen) return this.host.refresh();
      if (this.def && id === this.def.id && !this.dirty) void this.openDef(id);
      else if (this.def && id === this.def.id) this.setBanner(el('span', {}, `「${this.def.label}」的文件刚被别处修改，而你有未保存的修改。`), button('载入磁盘版本', () => void this.openDef(id, true)), button('继续编辑', () => this.hideBanner()));
      if (this.view === 'library') this.renderLibrary();
    };
    const self = this;
    this.cast = new CastWorkshop({
      app,
      root: this.root,
      panel: this.right,
      ports: () => this.ports(),
      hostLayout: () => host.layout(),
      hostPortId: () => host.portId(),
      renderTop: () => this.renderTop(),
      setBanner: (...k: Node[]) => this.setBanner(...k),
      hideBanner: () => this.hideBanner(),
      msg: (t: string) => this.msg(t),
      problem: (t: string) => this.problem(t),
      showStage: (L, hero, focus, distance, reset) => this.showLayout(L, hero, focus, distance, reset),
      startTry: (L, at) => this.startTry(L, at),
      style: () => self.style,
      setUrl: (id) => {
        const u = new URL(location.href);
        u.searchParams.set('workshop', id ?? 'cast');
        history.replaceState(null, '', u);
      },
    });
    const canvas = app.renderer.domElement;
    canvas.addEventListener('pointerdown', (e) => this.isOpen && !this.trying && this.section === 'props' && this.view === 'editor' && e.button === 0 && this.pickPart(e));
    canvas.addEventListener('wheel', (e) => {
      if (!this.isOpen || this.trying) return;
      e.preventDefault();
      app.cam.wheel(e.deltaY);
    }, { passive: false });
    window.addEventListener('keydown', (e) => this.onKey(e), true);
    app.beforeCamera.add((dt) => this.tick(dt));
  }

  get dirty(): boolean {
    return !!this.history && !!this.savedDef && this.history.current !== this.savedDef;
  }

  // ======================================================================= open / close
  open(id?: string): void {
    if (this.isOpen) return;
    this.isOpen = true;
    void this.probeDelete();
    const c = this.app.cam;
    this.prevMode = { yaw: c.yawDegrees, pitch: c.goalPitchDegrees, target: c.goal.clone(), distance: c.goalDistance };
    this.root.style.display = '';
    this.app.view.scene.add(this.outline);
    this.renderTop();
    if (id === 'cast' || id?.startsWith('cast:')) return this.switchSection('cast', id === 'cast' ? undefined : id.slice(5));
    this.section = 'props';
    if (id && this.lib.get(id)) void this.openDef(id);
    else if (id && this.unsavedDraft(id)) {
      // a new definition that was never saved: its draft is all there is
      this.startEditing(this.unsavedDraft(id)!, null);
      this.msg('已恢复还没保存过的新道具（本机草稿）');
    } else this.showLibrary();
    this.setUrl();
  }

  close(): void {
    if (!this.isOpen) return;
    if (this.trying) this.endTry();
    this.saveDraftNow();
    this.isOpen = false;
    this.cast.leave();
    this.section = 'props';
    this.root.style.display = 'none';
    this.libEl?.remove();
    this.libEl = null;
    this.outline.removeFromParent();
    this.lib.register(null);
    this.app.view.simPaused = false;
    const p = this.prevMode;
    if (p) {
      const c = this.app.cam;
      c.setYawSteps(Math.round(p.yaw / 90), true);
      c.setPitch(p.pitch, true);
      c.setDistance(p.distance, true);
      c.setTarget(p.target.x, p.target.z, p.target.y, true);
    }
    this.host.exit();
    const u = new URL(location.href);
    u.searchParams.delete('workshop');
    history.replaceState(null, '', u);
  }

  /** Whether the content API can delete (DELETE /__content/<kind>/<id>; being added by the tools): null = not known yet. */
  deleteSupported: boolean | null = null;
  private async probeDelete(): Promise<void> {
    if (this.deleteSupported !== null) return;
    try {
      // a DELETE without a body: 400 (it wants {baseRev}) when the route exists, 405 when it does not
      const r = await fetch('/__content/props/scratch-workshop-probe', { method: 'DELETE' });
      this.deleteSupported = r.status !== 405;
    } catch {
      this.deleteSupported = false;
    }
    this.renderTop();
  }

  /**
   * Deletes a definition through the content API (DELETE {baseRev, dryRun}: the file moves to a
   * .trash folder, recoverable): a dry run first (refused when a port uses it, or it is a code-core
   * type), then the real move after the owner confirms.
   */
  async deleteDef(kind: 'props' | 'npcs', id: string, label: string, baseRev: string | null, done: () => void): Promise<void> {
    if (!baseRev) return this.problem('还没保存过：没有文件可删（丢弃本机草稿即可）');
    const url = `/__content/${kind}/${encodeURIComponent(id)}`;
    const call = async (dryRun: boolean) => {
      const r = await fetch(url, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ baseRev, dryRun }) });
      return { r, j: (await r.json().catch(() => ({}))) as { message?: string; users?: string[]; trashed?: string; error?: string } };
    };
    const why = (x: { r: Response; j: { message?: string; users?: string[]; error?: string } }) =>
      x.j.error === 'in-use' ? (x.j.users?.length ? `这些港口在用它：${x.j.users.join('、')}（先在那些港口里删掉它的摆放 / 人群）` : '它属于程序代码里的内置项，文件不能删') : x.r.status === 409 ? '文件已经被别处改过：先载入磁盘版本再删' : (x.j.message ?? `HTTP ${x.r.status}`);
    let dry;
    try {
      dry = await call(true);
    } catch (e) {
      return this.problem(`删除没能进行：${e instanceof Error ? e.message : String(e)}`);
    }
    if (!dry.r.ok) return this.setBanner(el('span', {}, `不能删除「${label}」：${why(dry)}`), button('知道了', () => this.hideBanner()));
    this.setBanner(
      el('span', {}, `删除「${label}」（${id}）？文件会移到 ${dry.j.trashed ?? '.trash'}，以后可以挪回来找回。`),
      button('删除', async () => {
        this.hideBanner();
        const x = await call(false);
        if (!x.r.ok) return this.setBanner(el('span', {}, `没有删除：${why(x)}`), button('知道了', () => this.hideBanner()));
        try {
          localStorage.removeItem(this.draftKey(id));
        } catch {
          /* ignore */
        }
        this.msg(`已删除 ${id}（在 ${x.j.trashed ?? '.trash'}）`);
        done();
      }, { class: 'danger' }),
      button('取消', () => this.hideBanner()),
    );
  }

  /** Switches between the prop library and the cast library. */
  private switchSection(s: 'props' | 'cast', id?: string): void {
    if (s === 'cast') {
      this.saveDraftNow();
      this.libEl?.remove();
      this.libEl = null;
      this.def = null;
      this.history = null;
      this.selPart = null;
      this.outline.visible = false;
      this.lib.register(null);
      this.section = 'cast';
      this.hideBanner();
      this.cast.enter(id);
      this.renderTop();
      return;
    }
    this.cast.leave();
    this.section = 'props';
    this.hideBanner();
    this.showLibrary();
  }

  private setUrl(): void {
    if (this.section === 'cast') return;
    const u = new URL(location.href);
    u.searchParams.set('workshop', this.view === 'editor' && this.def ? this.def.id : '1');
    history.replaceState(null, '', u);
  }

  // ======================================================================= library
  private showLibrary(): void {
    if (this.section === 'cast') return this.cast.showLibrary();
    this.saveDraftNow();
    this.view = 'library';
    this.def = null;
    this.history = null;
    this.selPart = null;
    this.outline.visible = false;
    this.lib.register(null);
    this.right.style.display = 'none';
    this.renderTop();
    this.renderLibrary();
    this.setUrl();
    // a neutral stage behind the library
    this.showStage(null);
  }

  private renderLibrary(): void {
    if (this.view !== 'library') return;
    if (!this.libEl) {
      this.libEl = el('div', { class: 'pd-panel ws-lib' });
      this.root.append(this.libEl);
    }
    const lib = this.libEl;
    const defs = this.lib.list();
    const grid = el('div', { class: 'ws-grid' });
    lib.replaceChildren(
      el('div', { style: 'display:flex;gap:8px;align-items:center;margin-bottom:8px;flex-wrap:wrap' }, el('h3', { style: 'margin:0' }, `道具库（${defs.length}）`), button('＋新道具', () => this.newDialog(), { class: 'primary' }), el('span', { class: 'dim' }, '点一张卡片打开编辑。小图是真实的道具外形（游戏的部件构建器画的）。')),
      grid,
    );
    // new definitions that were never saved live only in this browser's drafts: list them first
    let draftKeys: string[] = [];
    try {
      draftKeys = Object.keys(localStorage).filter((x) => x.startsWith('qimingxing:propdraft:'));
    } catch {
      /* no storage */
    }
    for (const k of draftKeys) {
      const id = k.slice('qimingxing:propdraft:'.length);
      if (this.lib.get(id)) continue;
      const dd = this.unsavedDraft(id);
      if (!dd) continue;
      const card = el('div', { class: 'ws-card', style: 'border-style:dashed' }, el('div', { class: 'ws-noimg' }), el('b', {}, dd.label), el('small', {}, id), el('small', { class: 'acc' }, '还没保存（只在本机草稿里）'), button('丢弃这份草稿', () => (localStorage.removeItem(k), this.renderLibrary()), { class: 'danger' }));
      card.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).tagName === 'BUTTON') return;
        this.startEditing(dd, null);
      });
      grid.append(card);
    }
    for (const d of defs) {
      const img = el('div', { class: 'ws-noimg' });
      const status = el('small', {}, '检查中…');
      const tris = el('small', {}, d.builder === 'parts' ? '三角形 …' : '外形：程序代码');
      const styles = d.styles === 'any' ? '各地一样' : readyStyles().map((s) => `${STYLE_ZH(s)}${d.styles !== 'any' && s in d.styles ? (d.styles[s].absent ? '✕' : '✓') : '？'}`).join(' ');
      const card = el('div', { class: 'ws-card', title: d.notes ?? '' }, img, el('b', {}, d.label), el('small', {}, d.id), el('small', {}, `${CATEGORY_ZH[d.category] ?? d.category} · ${PLACEMENT_ZH[d.placement.kind] ?? d.placement.kind}`), tris, el('small', {}, `地域：${styles}`), status);
      card.addEventListener('click', () => void this.openDef(d.id));
      grid.append(card);
      void thumbnail(this.app.art, d).then((url) => {
        if (!url) return;
        const im = el('img', { src: url, alt: d.label });
        img.replaceWith(im);
      });
      void measureDef(d).then((m) => m && (tris.textContent = `三角形 ${m.triangles}（${budgetClass(m.triangles)}）`)).catch(() => (tris.textContent = '三角形 ?'));
      void checkDefinition(d, () => this.ports())
        .then((r) => {
          status.textContent = r.pass ? '检查 ✓ 通过' : `检查 ✗ ${r.steps.filter((s) => s.status === 'fail').map((s) => CHECK_ZH[s.name]?.name ?? s.name).join('、')}`;
          status.className = r.pass ? 'ok' : 'bad';
        })
        .catch((e) => (status.textContent = `检查没能运行：${e instanceof Error ? e.message : e}`));
    }
  }

  private async ports(): Promise<{ id: string; raw: unknown }[]> {
    if (this.portsCache) return this.portsCache;
    const list = await this.app.store.list();
    const out: { id: string; raw: unknown }[] = [];
    for (const p of list) {
      try {
        const r = await fetch(`/__ports/${encodeURIComponent(p.id)}`, { cache: 'no-store' });
        const j = (await r.json()) as { text: string };
        out.push({ id: p.id, raw: JSON.parse(j.text) });
      } catch {
        /* skip unreadable */
      }
    }
    this.portsCache = out;
    setTimeout(() => (this.portsCache = null), 30000);
    return out;
  }

  // ======================================================================= new
  private newDialog(): void {
    const f = { label: '', id: '', start: 'blank:cell' };
    const parts = this.lib.list().filter((d) => d.builder === 'parts');
    const startOpts: Option<string>[] = [
      ...BLANKS.map((b) => ({ value: `blank:${b.kind}`, label: `空白 · ${b.label}（${b.hint}）` })),
      ...parts.map((d) => ({ value: `copy:${d.id}`, label: `复制 · ${d.label}（${d.id}）` })),
    ];
    const err = el('div', { class: 'bad', style: 'min-height:18px' });
    const labelIn = textInput('', (v) => (f.label = v), { placeholder: '如 鱼篓堆' });
    const idIn = textInput('', (v) => (f.id = v.trim()), { placeholder: '如 fish-baskets（小写字母、数字、-）' });
    const ok = button('创建', () => {
      f.label = labelIn.value.trim();
      f.id = idIn.value.trim();
      if (!f.label) return void (err.textContent = '请填中文名');
      if (!ID_RE.test(f.id)) return void (err.textContent = '编号只能用小写字母、数字和连字符，以字母或数字开头');
      if (this.lib.get(f.id)) return void (err.textContent = `编号 ${f.id} 已经有了`);
      let d: PropDef;
      try {
        d = f.start.startsWith('blank:') ? newDefinition(f.id, f.label, { blank: f.start.slice(6) }) : newDefinition(f.id, f.label, { template: this.lib.get(f.start.slice(5))! });
      } catch (e) {
        return void (err.textContent = zhProblem(e instanceof Error ? e.message : String(e)));
      }
      this.closeDialog();
      this.startEditing(d, null);
      this.msg(`新道具「${d.label}」：还没保存。加部件，检查通过后点「保存」。`);
    }, { class: 'primary' });
    this.dialog?.remove();
    this.dialog = el(
      'div',
      { class: 'pd-panel pd-dialog', style: 'width:380px' },
      el('h3', {}, '新道具'),
      row('从哪开始', select(startOpts, f.start, (v) => (f.start = v))),
      row('中文名', labelIn),
      row('编号', idIn),
      el('div', { class: 'dim' }, '编号写进港口文件，以后不能改（复制一份可以换编号）。'),
      err,
      el('div', { style: 'display:flex;gap:6px;justify-content:flex-end' }, button('取消', () => this.closeDialog()), ok),
    );
    this.root.append(this.dialog);
    labelIn.focus();
  }

  private closeDialog(): void {
    this.dialog?.remove();
    this.dialog = null;
  }

  // ======================================================================= editor
  private async openDef(id: string, fromDisk = false): Promise<void> {
    const d = fromDisk ? await this.lib.reload(id) : (this.lib.get(id) ?? (await this.lib.reload(id)));
    if (!d) return this.problem(`打不开「${id}」：文件不存在或无效（npm run prop:check -- ${id} 会说明原因）`);
    if (this.lib.rev(id) === undefined) await this.lib.reload(id);
    this.startEditing(this.lib.get(id) ?? d, this.lib.rev(id) ?? null);
    this.hideBanner();
    this.checkDraft();
  }

  private startEditing(d: PropDef, rev: string | null): void {
    this.view = 'editor';
    this.libEl?.remove();
    this.libEl = null;
    this.def = d;
    this.savedDef = rev === null ? null : d;
    this.baseRev = rev;
    this.history = new DefHistory(d);
    this.restoreHistory(d, rev);
    if (rev === null) this.savedDef = null;
    this.selPart = d.parts[0]?.id ?? null;
    this.report = null;
    this.msg('');
    this.right.style.display = '';
    this.afterChange(true);
    this.setUrl();
  }

  private get cur(): PropDef {
    return this.history!.current;
  }

  /** Validated definition ops as one undo step; false (with the reason) if refused. */
  private apply(ops: PropDefOp[], label: string, key?: string): boolean {
    if (!this.history) return false;
    let next: PropDef;
    try {
      next = applyPropDefOps(this.cur, ops);
    } catch (e) {
      const probs = e instanceof PropDefOpError ? e.problems : [e instanceof Error ? e.message : String(e)];
      this.problem(zhProblem(probs[0]));
      return false;
    }
    this.history.commit(next, label, key);
    this.msg(label);
    this.afterChange(false);
    return true;
  }

  private undo(): void {
    if (this.history?.undo()) (this.afterChange(false), this.msg('已撤销'));
  }
  private redo(): void {
    if (this.history?.redo()) (this.afterChange(false), this.msg('已重做'));
  }

  private afterChange(resetCam: boolean): void {
    const d = this.cur;
    this.def = d;
    if (this.selPart && !d.parts.some((p) => p.id === this.selPart)) this.selPart = d.parts[0]?.id ?? null;
    this.lib.register(d);
    this.showStage(d, resetCam);
    this.renderTop();
    this.renderRight();
    this.scheduleDraft();
    this.saveHistory();
    this.measured = null;
    void measureDef(d).then((m) => {
      if (this.def !== d) return;
      this.measured = m;
      this.renderRight();
    }).catch(() => {});
  }

  /** Builds and shows the stage of a definition (or an empty tile). */
  private showStage(d: PropDef | null, resetCam = false): void {
    let st: Stage;
    try {
      st = d ? buildStage(d, { style: this.style, params: this.stageParams() }) : buildStage(BLANKS_DEF, { style: this.style });
    } catch (e) {
      return this.problem(`转台搭不起来：${e instanceof Error ? e.message : String(e)}`);
    }
    if (d && st.problem) this.problem(`转台上放不下：${zhProblem(st.problem)}`);
    this.stage = d ? st : null;
    try {
      this.app.setLayout(st.layout, { keepPlayer: false });
    } catch (e) {
      return this.problem(`重建失败：${e instanceof Error ? e.message : String(e)}`);
    }
    this.app.teleport(st.hero.x, st.hero.z);
    if (resetCam || !this.camSet) this.placeCamera(st.focus, d && (d.placement.kind === 'rect' || d.placement.kind === 'span') ? 22 : 17);
    this.updateOutline();
  }
  private camSet = false;

  /** Narrow panes: the panel is a sheet under the view instead of a column beside it. */
  private get sheetMode(): boolean {
    return matchMedia('(max-width: 700px)').matches;
  }

  /** Aims the turntable camera at `focus`, centred in the part of the canvas the panel leaves free. */
  placeCamera(focus: { x: number; z: number }, distance: number): void {
    const c = this.app.cam;
    const y = this.app.view.walk.heightAt(focus.x, focus.z) ?? 0.5;
    c.setPitch('game', true);
    c.setDistance(distance, true);
    c.setTarget(focus.x, focus.z, y + 0.8, true);
    const shown = this.right.style.display !== 'none' && !this.right.classList.contains('collapsed');
    if (innerWidth > 0 && innerHeight > 0 && shown) {
      const halfH = c.goalDistance * Math.tan(THREE.MathUtils.degToRad(c.camera.fov / 2));
      if (this.sheetMode) {
        // the sheet covers the bottom: move the target down the screen so the subject sits in the top part
        const dy = (this.right.offsetHeight / innerHeight) * halfH / Math.sin(THREE.MathUtils.degToRad(c.goalPitchDegrees));
        if (Number.isFinite(dy)) c.pan(0, -dy);
      } else {
        const dx = (this.right.offsetWidth / innerWidth) * halfH * c.camera.aspect;
        if (Number.isFinite(dx)) c.pan(dx, 0);
      }
    }
    c.snap();
    this.camSet = true;
  }

  /** Shows any layout on the turntable (the cast workshop's stage). */
  private showLayout(L: PortLayout, hero: { x: number; z: number }, focus: { x: number; z: number }, distance: number, resetCam: boolean): void {
    this.stage = null;
    this.outline.visible = false;
    try {
      this.app.setLayout(L, { keepPlayer: false });
    } catch (e) {
      return this.problem(`重建失败：${e instanceof Error ? e.message : String(e)}`);
    }
    this.app.teleport(hero.x, hero.z);
    if (resetCam || !this.camSet) this.placeCamera(focus, distance);
  }

  /** Parameter values the stage prop shows (the definition's defaults). */
  private stageParams(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const p of this.def?.params ?? []) out[p.id] = p.default;
    return out;
  }

  // ---------------------------------------------------------------- 3D: part picking + outline
  private stageProp(): Prop | null {
    const st = this.stage;
    return st && st.index >= 0 ? st.layout.props[st.index] : null;
  }

  /** World AABB of a part on the stage (null for parts without a fixed extent). */
  private partBox(part: PropPart): { min: [number, number, number]; max: [number, number, number] } | null {
    const p = this.stageProp();
    if (!p || !this.stage) return null;
    let q = part;
    if (part.atlas && !part.size && PROP_ATLAS[part.atlas]) q = { ...part, size: [PROP_ATLAS[part.atlas].w / 16, PROP_ATLAS[part.atlas].h / 16] };
    const b = partBounds(q);
    if (!b) return null;
    const pl = resolvePlacement(this.stage.layout, p);
    const min: [number, number, number] = [Infinity, Infinity, Infinity];
    const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    for (const x of [b.min[0], b.max[0]])
      for (const y of [b.min[1], b.max[1]])
        for (const z of [b.min[2], b.max[2]]) {
          const w = [pl.origin[0] + pl.right[0] * x + pl.out[0] * z, pl.origin[1] + y, pl.origin[2] + pl.right[2] * x + pl.out[2] * z];
          for (let k = 0; k < 3; k++) {
            min[k] = Math.min(min[k], w[k]);
            max[k] = Math.max(max[k], w[k]);
          }
        }
    return { min, max };
  }

  private updateOutline(): void {
    const part = this.def?.parts.find((p) => p.id === this.selPart);
    const b = part && this.view === 'editor' ? this.partBox(part) : null;
    if (!b) return void (this.outline.visible = false);
    const [x0, y0, z0] = b.min.map((v) => v - 0.02);
    const [x1, y1, z1] = b.max.map((v) => v + 0.02);
    const c = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]];
    const e = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];
    const a = this.outline.geometry.getAttribute('position') as THREE.BufferAttribute;
    e.forEach((k, i) => a.setXYZ(i, c[k][0], c[k][1], c[k][2]));
    a.needsUpdate = true;
    this.outline.visible = true;
    if (!this.outline.parent) this.app.view.scene.add(this.outline);
  }

  private pickPart(e: PointerEvent): void {
    if (!this.def) return;
    const rect = this.app.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.app.cam.camera);
    const { origin: o, direction: d } = this.raycaster.ray;
    const ray = { ox: o.x, oy: o.y, oz: o.z, dx: d.x, dy: d.y, dz: d.z };
    let best: { t: number; id: string; vol: number } | null = null;
    for (const part of this.def.parts) {
      const b = this.partBox(part);
      if (!b) continue;
      const t = rayBox(ray, b);
      const vol = (b.max[0] - b.min[0]) * (b.max[1] - b.min[1]) * (b.max[2] - b.min[2]);
      // nearest; among boxes the ray starts inside / ties, the smaller one (a small part inside a big one)
      if (t !== null && (!best || t < best.t - 0.05 || (Math.abs(t - best.t) <= 0.05 && vol < best.vol))) best = { t, id: part.id, vol };
    }
    if (!best) return;
    const already = this.selPart === best.id;
    this.selPart = best.id;
    this.updateOutline();
    this.renderRight();
    this.msg(already ? `拖动可以挪 ${best.id}（按住拖，松开放下）` : `选中部件 ${best.id}；再按住它拖动可以挪动`);
    // pressing the already selected part starts a drag on its base plane
    const part = this.def.parts.find((q) => q.id === best!.id);
    const b = part && this.partBox(part);
    const p = this.stageProp();
    if (!already || !part || !b || !p || !this.stage || this.readOnly) return;
    const pl = resolvePlacement(this.stage.layout, p);
    const planeY = b.min[1];
    const hit = (ev: PointerEvent) => {
      const nd = new THREE.Vector2(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
      this.raycaster.setFromCamera(nd, this.app.cam.camera);
      const rr = this.raycaster.ray;
      if (Math.abs(rr.direction.y) < 1e-6) return null;
      const t = (planeY - rr.origin.y) / rr.direction.y;
      return t > 0 ? { x: rr.origin.x + rr.direction.x * t, z: rr.origin.z + rr.direction.z * t } : null;
    };
    const start = hit(e);
    if (!start) return;
    const at0 = part.at ?? [0, 0, 0];
    const snap = (v: number) => Math.round(v * 16) / 16;
    const move = (ev: PointerEvent) => {
      const h = hit(ev);
      if (!h) return;
      const dx = h.x - start.x;
      const dz = h.z - start.z;
      const at: [number, number, number] = [snap(at0[0] + dx * pl.right[0] + dz * pl.right[2]), at0[1], snap(at0[2] + dx * pl.out[0] + dz * pl.out[2])];
      const cur = this.def?.parts.find((q) => q.id === part.id)?.at ?? [0, 0, 0];
      if (at[0] !== cur[0] || at[2] !== cur[2]) this.apply([{ op: 'updatePart', id: part.id, patch: { at } }], `拖动 ${part.id}`, `drag:${part.id}`);
    };
    const upH = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', upH);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', upH);
  }

  // ---------------------------------------------------------------- try it in a port
  private tryDialog(): void {
    const cast = this.section === 'cast';
    if (!cast && !this.def) return;
    const f = { port: this.host.portId() };
    void this.app.store.list().then((list) => {
      const opts: Option<string>[] = [...(cast ? [] : [{ value: '__stage', label: '转台（只有这个道具和主角）' }]), ...list.map((p) => ({ value: p.id, label: `${p.name}（${p.id}）${p.id === this.host.portId() ? ' · 设计器里正在编辑的版本' : ''}` }))];
      f.port = this.host.portId();
      this.dialog?.remove();
      this.dialog = el(
        'div',
        { class: 'pd-panel pd-dialog' },
        el('h3', {}, '在港口里试'),
        row('港口', select(opts, f.port, (v) => (f.port = v))),
        el('div', { class: 'dim' }, cast ? '在出生点附近的区域里放一组（5 个）这种人，按当前（未保存的）设置走动，你以游戏的视角看。港口文件不会被改动。按 Tab 回到工坊。' : '道具（当前未保存的样子）放在出生点附近，你以游戏的视角走过去看。港口文件不会被改动。按 Tab 或右上角按钮回到工坊。'),
        el('div', { style: 'display:flex;gap:6px;justify-content:flex-end;margin-top:8px' }, button('取消', () => this.closeDialog()), button('去试', () => (this.closeDialog(), void (cast ? this.cast.tryIn(f.port) : this.tryIn(f.port))), { class: 'primary' })),
      );
      this.root.append(this.dialog);
    });
  }

  private async tryIn(portId: string): Promise<void> {
    const d = this.def;
    if (!d) return;
    this.lib.register(d);
    let L: PortLayout;
    let at: { x: number; z: number };
    if (portId === '__stage') {
      const st = buildStage(d, { style: this.style, params: this.stageParams() });
      L = st.layout;
      at = st.hero;
    } else {
      const base = portId === this.host.portId() ? this.host.layout() : (await this.app.store.load(portId)).layout;
      const r = placeNear(base, d, Math.floor(base.spawn.x), Math.floor(base.spawn.z), this.stageParams());
      if (!r) return this.problem(`在 ${portId} 的出生点附近找不到能放它的地方`);
      L = r.layout;
      at = r.at;
    }
    this.startTry(L, at);
  }

  /** Play-test a layout at gameplay view with the hero beside `at`; Tab comes back. */
  private startTry(L: PortLayout, at: { x: number; z: number }): void {
    this.trying = true;
    this.root.style.display = 'none';
    this.outline.visible = false;
    this.app.setLayout(L, { keepPlayer: false });
    this.app.view.simPaused = false;
    this.app.setMode('play');
    // stand beside it (west), not in front of it: from the default camera the hero would hide it
    if (!this.app.teleport(at.x - 1.3, at.z - 1)) this.app.teleport(at.x, at.z);
    this.app.input.enabled = true;
    this.backBtn = button(this.section === 'cast' ? '回到角色工坊 · Tab' : '回到道具工坊 · Tab', () => this.endTry(), { class: 'pd-panel ws-back primary' });
    this.backBtn.classList.add('pd');
    document.body.append(this.backBtn);
  }

  private endTry(): void {
    if (!this.trying) return;
    this.trying = false;
    this.backBtn?.remove();
    this.backBtn = null;
    this.app.input.enabled = false;
    this.app.setMode('edit');
    this.root.style.display = '';
    this.camSet = false;
    if (this.section === 'cast') this.cast.renderAfterTry();
    else if (this.def) this.showStage(this.def, true);
    else this.showStage(null);
  }

  // ---------------------------------------------------------------- check
  private async runCheck(): Promise<void> {
    const d = this.def;
    if (!d || this.checking) return;
    this.checking = true;
    this.renderRight();
    this.msg('检查中…');
    try {
      this.lib.register(d);
      this.portsCache = null;
      this.report = await checkDefinition(d, () => this.ports());
      this.reportFor = d;
      this.msg(this.report.pass ? '检查通过' : '检查没有通过：看右侧「检查」一节');
    } catch (e) {
      this.problem(`检查没能运行：${e instanceof Error ? e.message : String(e)}`);
    }
    this.checking = false;
    this.renderTop();
    this.renderRight();
  }

  // ---------------------------------------------------------------- undo history across a page reload
  // (a dev-server reload happens whenever another agent edits source): sessionStorage, per definition + rev
  private saveHistory(): void {
    const d = this.def;
    if (!d || !this.history) return;
    try {
      sessionStorage.setItem(`qimingxing:prophist:${d.id}`, JSON.stringify({ baseRev: this.baseRev, snap: this.history.snapshot() }));
    } catch {
      /* storage full / unavailable */
    }
  }
  private restoreHistory(d: PropDef, rev: string | null): void {
    try {
      const rec = JSON.parse(sessionStorage.getItem(`qimingxing:prophist:${d.id}`) ?? 'null') as { baseRev: string | null; snap: { list: { def: PropDef; label: string }[]; i: number } } | null;
      if (!rec || rec.baseRev !== rev || !rec.snap?.list?.length) return;
      // the opened state must still be the file (or, for a new one, the blank it started from)
      if (rev !== null && JSON.stringify(propDefRaw(rec.snap.list[0].def as PropDef)) !== JSON.stringify(propDefRaw(d))) return;
      const list = rec.snap.list.map((e) => ({ def: checkPropDef(propDefRaw(e.def)).def, label: e.label }));
      if (list.some((e) => !e.def)) return;
      list[0].def = d;
      this.history!.restore({ list: list as { def: PropDef; label: string }[], i: rec.snap.i });
      if (this.history!.current !== d) this.msg('已恢复刷新前的编辑和撤销记录');
    } catch {
      /* ignore */
    }
  }

  // ---------------------------------------------------------------- save / drafts
  private draftKey(id: string): string {
    return `qimingxing:propdraft:${id}`;
  }
  private draftTimer = 0;
  private scheduleDraft(): void {
    clearTimeout(this.draftTimer);
    this.draftTimer = window.setTimeout(() => this.saveDraftNow(), 300);
  }
  private saveDraftNow(): void {
    const d = this.def;
    if (!d || !this.history) return;
    try {
      if (this.history.current !== this.savedDef) localStorage.setItem(this.draftKey(d.id), JSON.stringify({ baseRev: this.baseRev, at: Date.now(), raw: propDefRaw(d) }));
      else localStorage.removeItem(this.draftKey(d.id));
    } catch {
      /* no storage */
    }
  }
  /** The local draft of a definition that has no file yet. */
  private unsavedDraft(id: string): PropDef | null {
    try {
      const rec = JSON.parse(localStorage.getItem(this.draftKey(id)) ?? 'null') as { baseRev: string | null; raw: unknown } | null;
      return rec && rec.baseRev === null ? (checkPropDef(rec.raw).def ?? null) : null;
    } catch {
      return null;
    }
  }

  private checkDraft(): void {
    const d = this.def;
    if (!d) return;
    let rec: { baseRev: string | null; at: number; raw: unknown } | null = null;
    try {
      rec = JSON.parse(localStorage.getItem(this.draftKey(d.id)) ?? 'null');
    } catch {
      rec = null;
    }
    if (!rec) return;
    const c = checkPropDef(rec.raw);
    if (!c.def) return void localStorage.removeItem(this.draftKey(d.id));
    // the restored undo history already holds it
    if (this.history && JSON.stringify(propDefRaw(c.def)) === JSON.stringify(propDefRaw(this.history.current))) return;
    const when = new Date(rec.at).toLocaleString('zh-CN', { hour12: false });
    const restore = () => {
      this.history!.commit(c.def!, '恢复未保存的草稿');
      this.hideBanner();
      this.afterChange(false);
      this.msg(`已恢复 ${when} 的未保存修改`);
    };
    if (rec.baseRev === this.baseRev) return restore();
    this.setBanner(
      el('span', {}, `发现 ${when} 未保存的草稿，但文件之后被改过。`),
      button('恢复草稿', () => {
        this.baseRev = rec!.baseRev;
        restore();
      }, { class: 'primary' }),
      button('丢弃草稿', () => (localStorage.removeItem(this.draftKey(d.id)), this.hideBanner()), { class: 'danger' }),
    );
  }

  private async save(force = false, currentRev?: string | null): Promise<void> {
    const d = this.def;
    if (!d || !this.history) return;
    if (!force && this.savedDef === this.history.current) return this.msg('没有需要保存的修改');
    const base = force && currentRev !== undefined ? currentRev : this.baseRev;
    try {
      const rev = await this.lib.save(d, propDefRaw(d), base);
      this.baseRev = rev;
      this.savedDef = this.history.current;
      this.hideBanner();
      this.saveDraftNow();
      this.msg(`已保存 ${d.id}（${rev}）`);
      this.lib.register(d);
    } catch (e) {
      if (e instanceof ContentConflict)
        this.setBanner(
          el('span', {}, e.currentRev ? `「${d.label}」的文件已被别处修改（${e.currentRev}），你的保存没有写入。` : `编号 ${d.id} 的文件已经存在。`),
          button('用我的覆盖', () => void this.save(true, e.currentRev), { class: 'danger' }),
          ...(e.currentRev ? [button('载入磁盘版本', () => void this.openDef(d.id, true))] : []),
          button('继续编辑', () => this.hideBanner()),
        );
      else if (e instanceof ContentInvalid) this.setBanner(el('span', {}, `没有保存：${e.problems.map(zhProblem).slice(0, 3).join('；')}`), button('知道了', () => this.hideBanner()));
      else this.problem(`保存失败：${e instanceof Error ? e.message : String(e)}`);
    }
    this.renderTop();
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

  // ---------------------------------------------------------------- status
  private msg(t: string): void {
    this.msgEl.textContent = t;
    this.msgEl.className = '';
  }
  private problem(t: string): void {
    this.msgEl.textContent = `✗ ${t}`;
    this.msgEl.className = 'bad';
    this.tip.textContent = t;
    this.tip.style.display = '';
    this.tip.style.left = '70px';
    this.tip.style.top = '44px';
    clearTimeout(this.tipTimer);
    this.tipTimer = window.setTimeout(() => (this.tip.style.display = 'none'), 4000);
  }

  // ======================================================================= frame + keys
  private tick(dt: number): void {
    if (!this.isOpen || this.trying) return;
    if (this.autoTurn) {
      this.turnT += dt;
      if (this.turnT > 2.5) {
        this.turnT = 0;
        this.app.cam.rotate(1);
      }
    }
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.isOpen) return;
    if (this.trying) {
      if (e.code === 'Tab' || e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.endTry();
      }
      return;
    }
    if (isTyping(e.target)) return;
    const ctrl = e.ctrlKey || e.metaKey;
    e.stopPropagation();
    if (this.dialog) {
      if (e.key === 'Escape') this.closeDialog();
      return;
    }
    if (ctrl) {
      const c = this.section === 'cast' ? this.cast : null;
      if (e.code === 'KeyZ') (e.shiftKey ? (c ? c.redo() : this.redo()) : c ? c.undo() : this.undo(), e.preventDefault());
      else if (e.code === 'KeyY') (c ? c.redo() : this.redo(), e.preventDefault());
      else if (e.code === 'KeyS') (void (c ? c.save() : this.save()), e.preventDefault());
      return;
    }
    if (e.code === 'Tab') return void e.preventDefault();
    if (/^Digit[1-4]$/.test(e.code)) return this.setTime(TIME_NAMES[Number(e.code.slice(5)) - 1]);
    switch (e.code) {
      case 'KeyQ':
        return this.app.cam.rotate(-1);
      case 'KeyE':
        return this.app.cam.rotate(1);
      case 'Space':
        e.preventDefault();
        this.app.view.simPaused = !this.app.view.simPaused;
        return this.renderTop();
      case 'Escape':
        if (this.view === 'editor') {
          this.selPart = null;
          this.updateOutline();
          return this.renderRight();
        }
        return;
    }
    const part = this.def?.parts.find((p) => p.id === this.selPart);
    if (!part || this.section !== 'props' || this.view !== 'editor' || this.readOnly) return;
    const step = e.shiftKey ? 0.25 : 1 / 16;
    const axis: Record<string, [number, number]> = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [2, -1], ArrowDown: [2, 1], PageUp: [1, 1], PageDown: [1, -1] };
    const a = axis[e.code];
    if (a) {
      e.preventDefault();
      this.nudge(part, a[0], a[1] * step);
      return;
    }
    if (e.code === 'Delete' || e.code === 'Backspace') {
      e.preventDefault();
      this.removePart(part.id);
    }
  }

  private nudge(part: PropPart, axis: number, d: number): void {
    const at: [number, number, number] = [...(part.at ?? [0, 0, 0])] as [number, number, number];
    at[axis] = r3(at[axis] + d);
    this.apply([{ op: 'updatePart', id: part.id, patch: { at } }], `挪动 ${part.id}`, `nudge:${part.id}`);
  }

  private removePart(id: string): void {
    const d = this.cur;
    const ops: PropDefOp[] = [];
    if (d.animation.some((a) => a.part === id)) ops.push({ op: 'setAnimation', part: id, animation: null });
    if (d.styles !== 'any')
      for (const [st, o] of Object.entries(d.styles))
        if (o.tints?.[id] || o.parts?.[id]) {
          const n: StyleOverride = JSON.parse(JSON.stringify(o));
          if (n.tints) delete n.tints[id];
          if (n.parts) delete n.parts[id];
          if (n.tints && !Object.keys(n.tints).length) delete n.tints;
          if (n.parts && !Object.keys(n.parts).length) delete n.parts;
          ops.push({ op: 'setStyleOverride', style: st, override: n });
        }
    ops.push({ op: 'removePart', id });
    this.apply(ops, `删除部件 ${id}`);
  }

  private setTime(t: TimeName): void {
    this.app.view.lighting.setTime(t);
    setTimeout(() => this.renderTop(), 0);
  }

  private get readOnly(): boolean {
    return !!this.def && this.def.builder !== 'parts';
  }

  // ======================================================================= top bar
  private renderTop(): void {
    const v = this.app.view;
    const wind = v.windState.strength > 0;
    const kids: Node[] = [
      button('← 港口设计器', () => this.close(), { title: '回到港口设计器（未保存的道具修改留在本机草稿里）' }),
      button('道具库', () => (this.section === 'cast' ? this.switchSection('props') : this.showLibrary()), { class: this.section === 'props' && this.view === 'library' ? 'on' : '' }),
      button('角色库', () => (this.section === 'cast' ? this.cast.showLibrary() : this.switchSection('cast')), { class: this.section === 'cast' && this.cast.view === 'library' ? 'on' : '', title: '角色工坊：人和动物的原型（速度、日程、人物图）' }),
      el('span', { class: 'sep' }),
    ];
    const c = this.cast;
    if (this.section === 'cast' && c.view === 'editor' && c.def && c.history) {
      const dirty = c.dirty;
      kids.push(
        el('b', { class: 'acc', style: 'max-width:120px;overflow:hidden;text-overflow:ellipsis' }, c.def.label),
        button(dirty ? '保存 ●' : '保存', () => void c.save(), { class: dirty ? 'primary' : '', title: 'Ctrl+S（写入 src/content/npcs/）' }),
        button('撤销', () => c.undo(), { disabled: !c.history.canUndo, title: `Ctrl+Z${c.history.undoLabel ? `：${c.history.undoLabel}` : ''}` }),
        button('重做', () => c.redo(), { disabled: !c.history.canRedo, title: 'Ctrl+Shift+Z' }),
        button('去港口试', () => this.tryDialog(), { title: '在港口里放一组这种人走给你看' }),
        ...(this.deleteSupported && c.def.id && !c.isCore ? [button('删除', () => void this.deleteDef('npcs', c.def!.id, c.def!.label, c.rev, () => c.afterDelete()), { class: 'danger', title: '删除这个原型文件（港口在用时会被拒绝）' })] : []),
        el('span', { class: 'sep' }),
      );
    }
    if (this.section === 'props' && this.view === 'editor' && this.def) {
      const dirty = this.savedDef !== this.history?.current;
      kids.push(
        el('b', { class: 'acc', style: 'max-width:120px;overflow:hidden;text-overflow:ellipsis' }, this.def.label),
        button(dirty ? '保存 ●' : '保存', () => void this.save(), { class: dirty ? 'primary' : '', title: 'Ctrl+S（写入 src/content/props/）' }),
        button('撤销', () => this.undo(), { disabled: !this.history?.canUndo, title: `Ctrl+Z${this.history?.undoLabel ? `：${this.history.undoLabel}` : ''}` }),
        button('重做', () => this.redo(), { disabled: !this.history?.canRedo, title: 'Ctrl+Shift+Z' }),
        button(this.checking ? '检查中…' : '检查', () => void this.runCheck(), { title: '按 npm run prop:check 的规则检查（含未保存的修改）' }),
        button('去港口试', () => this.tryDialog(), { title: '把它放进转台或港口，以游戏视角看' }),
        ...(this.deleteSupported && !this.readOnly && this.savedDef ? [button('删除', () => void this.deleteDef('props', this.def!.id, this.def!.label, this.baseRev, () => void this.lib.reload(this.def!.id).then(() => this.showLibrary())), { class: 'danger', title: '删除这个道具定义（港口在用时会被拒绝）' })] : []),
        el('span', { class: 'sep' }),
      );
    }
    kids.push(
      ...TIME_NAMES.map((t, i) => button(TIME_ZH[t], () => this.setTime(t), { class: v.lighting.timeName === t ? 'on' : '', title: `${t}（${i + 1}）` })),
      button(wind ? '风' : '无风', () => (v.setWind(wind ? { ...v.windState, strength: 0 } : { ...DEFAULT_WIND }), this.renderTop()), { class: wind ? 'on' : '', title: '风：开 / 关（随风的部件看得出差别）' }),
      button(v.simPaused ? '▶' : '⏸', () => ((v.simPaused = !v.simPaused), this.renderTop()), { title: '动作：播放 / 暂停（空格）' }),
      button('⟲', () => this.app.cam.rotate(-1), { title: '转台向左转 90°（Q）' }),
      button('⟳', () => this.app.cam.rotate(1), { title: '向右转 90°（E）' }),
      button('自动转', () => ((this.autoTurn = !this.autoTurn), this.renderTop()), { class: this.autoTurn ? 'on' : '', title: '每 2.5 秒转 90°（游戏里只有这四个朝向）' }),
    );
    this.top.replaceChildren(...kids);
    this.fold.style.display = this.right.style.display === 'none' ? 'none' : '';
  }

  // ======================================================================= right panel
  private renderRight(): void {
    if (this.section === 'cast') return;
    if (this.view !== 'editor' || !this.def) return;
    const d = this.def;
    const st = this.right.scrollTop;
    const out: Node[] = [];
    out.push(el('h3', {}, `${d.label} · ${d.id}`));
    if (this.readOnly)
      out.push(el('div', { class: 'pd-card', style: 'margin-bottom:6px' }, `「${d.label}」的外形写在程序代码里（${d.builder}），不由部件拼成。它的中文名、摆法、特征和参数都必须和代码一致（校验会拒绝不一致的文件），所以工坊里只能改备注；它在各地域的样子由风格包画。要改它，请程序那边改代码；想要一个能自己拼的类似道具，用「新道具 → 空白」照着做一个。`));
    out.push(
      this.readOnly ? row('中文名', el('span', {}, d.label)) : row('中文名', textInput(d.label, (v) => v.trim() && this.apply([{ op: 'updatePropDef', patch: { label: v.trim() } }], '改中文名'))),
      ...(this.readOnly ? [] : [row('类别', select(PROP_CATEGORIES.map((c) => ({ value: c.id as string, label: c.label })), d.category, (v) => this.apply([{ op: 'updatePropDef', patch: { category: v as PropDef['category'] } }], '改类别')))]),
    );
    out.push(...this.checkSection());
    if (!this.readOnly) out.push(...this.partsSection(), ...this.placementSection(), ...this.styleSection(), ...this.paramsSection());
    else out.push(...this.styleNote());
    out.push(el('h4', {}, '备注'));
    const notes = el('textarea', {}, d.notes ?? '');
    notes.addEventListener('change', () => this.apply([{ op: 'updatePropDef', patch: { notes: notes.value.trim() ? notes.value : null } }], '改备注'));
    out.push(notes);
    this.right.replaceChildren(...out);
    this.right.scrollTop = st;
  }

  private checkSection(): Node[] {
    const d = this.def!;
    const out: Node[] = [el('h4', {}, '检查')];
    const c = checkPropDef(propDefRaw(d));
    for (const p of c.problems) out.push(el('div', { class: 'bad' }, `✗ ${zhProblem(p)}`));
    for (const n of c.notices) out.push(el('div', { class: 'dim' }, `提示：${n.startsWith('showAt') ? '「只在某些时段出现」还没实现：道具全天都在。' : n}`));
    const r = this.report;
    if (!r) out.push(el('div', { class: 'dim' }, '定义本身有效。点顶部「检查」跑完整检查（贴图密度、占地、预算、动作、用到它的港口）。'));
    else {
      if (this.reportFor !== d) out.push(el('div', { class: 'acc' }, '之后又改过：结果可能过时，再点一次「检查」。'));
      out.push(el('div', { class: r.pass ? 'ok' : 'bad' }, r.pass ? '✓ 检查通过' : '✗ 检查没有通过'));
      for (const s of r.steps) {
        if (s.status === 'note') continue;
        const z = CHECK_ZH[s.name];
        const mark = s.status === 'pass' ? '✓' : s.status === 'fail' ? '✗' : s.status === 'skip' ? '—' : '…';
        out.push(el('div', { class: 'ws-step' }, el('div', { class: s.status === 'fail' ? 'bad' : s.status === 'pass' ? 'ok' : 'dim' }, `${mark} ${z?.name ?? s.name}`), ...(s.status === 'fail' && z?.fix ? [el('div', {}, `怎么改：${z.fix}`)] : []), el('div', { class: 'dim', title: (s as { en?: string }).en ?? '' }, s.detail)));
      }
    }
    return out;
  }

  // ---------------------------------------------------------------- parts
  private partsSection(): Node[] {
    const d = this.def!;
    const out: Node[] = [el('h4', {}, `部件（${d.parts.length}）· 在 3D 里点部件也能选中`)];
    const list = el('div', { class: 'ws-parts' });
    d.parts.forEach((p, i) => {
      const anim = d.animation.find((a) => a.part === p.id);
      const rowEl = el(
        'div',
        { class: p.id === this.selPart ? 'on' : '' },
        el('span', { class: 'n' }, `${p.id} · ${SHAPE_ZH[p.shape] ?? p.shape}${anim ? ` · ${MOTION_ZH[anim.motion]}` : ''}`),
        button('▲', () => this.movePart(i, -1), { title: '往前（先画）', disabled: i === 0 }),
        button('▼', () => this.movePart(i, 1), { title: '往后', disabled: i === d.parts.length - 1 }),
        button('×', () => this.removePart(p.id), { class: 'danger', title: '删除这个部件（Delete）' }),
      );
      rowEl.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).tagName === 'BUTTON') return;
        this.selPart = p.id;
        this.updateOutline();
        this.renderRight();
      });
      list.append(rowEl);
    });
    out.push(list);
    out.push(
      row(
        '加部件',
        select([{ value: '', label: '＋选一种形状…' }, ...shapesFor(d.placement.kind).map((s) => ({ value: s.id, label: s.label }))], '', (shape) => {
          if (!shape) return;
          const part = newPart(this.cur, shape);
          if (this.apply([{ op: 'addPart', part }], `加部件 ${part.id}`)) {
            this.selPart = part.id;
            this.updateOutline();
            this.renderRight();
          }
        }),
      ),
    );
    const part = d.parts.find((p) => p.id === this.selPart);
    if (part) out.push(...this.partEditor(part));
    return out;
  }

  /** renamePart {id, to}: renames the part and every reference to it (animation, style overrides). */
  private renamePart(id: string, to: string): void {
    if (!to || to === id) return;
    try {
      const next = applyPropDefOps(this.cur, [{ op: 'renamePart', id, to }]);
      this.history!.commit(next, `部件改名 ${id} → ${to}`);
      if (this.selPart === id) this.selPart = to;
      this.afterChange(false);
    } catch (e) {
      this.problem(zhProblem(e instanceof PropDefOpError ? e.problems[0] : String(e)));
    }
  }

  private movePart(i: number, dir: number): void {
    const d = this.cur;
    const p = d.parts[i];
    const j = i + dir;
    if (j < 0 || j >= d.parts.length) return;
    const parts = d.parts.slice();
    parts.splice(i, 1);
    parts.splice(j, 0, p);
    // reorder = remove + add at the new index, keeping animation / styles (they refer by id)
    const raw = propDefRaw(d) as Record<string, unknown>;
    raw.parts = parts;
    const c = checkPropDef(raw);
    if (!c.def) return this.problem(zhProblem(c.problems[0]));
    this.history!.commit(c.def, `调整部件顺序 ${p.id}`);
    this.afterChange(false);
  }

  private partEditor(p: PropPart): Node[] {
    const d = this.def!;
    const up = (patch: Record<string, unknown>, label: string, key?: string) => this.apply([{ op: 'updatePart', id: p.id, patch }], label, key);
    const out: Node[] = [el('h4', {}, `部件 ${p.id} · ${SHAPE_ZH[p.shape]}`)];
    out.push(row('部件名', textInput(p.id, (v) => this.renamePart(p.id, v.trim())), el('span', { class: 'dim' }, '小写字母、数字、-')));
    if (shapeHasGeometry(p.shape)) out.push(...this.textureEditor(p, up));
    // position + nudges
    if (p.shape !== 'catenary') {
      const at = p.at ?? [0, 0, 0];
      const vec = el('div', { class: 'ws-vec' });
      ['左右', '上下', '前后'].forEach((n, k) => {
        vec.append(el('small', {}, n), numberInput(at[k], (v) => up({ at: at.map((q, j) => (j === k ? r3(v) : q)) }, `挪动 ${p.id}`, `at:${p.id}`), { step: 1 / 16 }));
      });
      out.push(el('div', { class: 'ws-wide' }, el('label', {}, '位置（格；1/16 = 一个像素）'), vec));
      const nudge = el('div', { class: 'pd-chips ws-nudge' }, ...([['←', 0, -1], ['→', 0, 1], ['↑后', 2, -1], ['↓前', 2, 1], ['升', 1, 1], ['降', 1, -1]] as [string, number, number][]).map(([l, ax, s]) => button(l, () => this.nudge(p, ax, s / 16), { title: '一个像素（1/16 格）；键盘：方向键、PageUp/PageDown，按住 Shift = 1/4 格' })));
      out.push(row('微调', nudge));
      out.push(row('转向', el('div', { class: 'pd-chips' }, ...[0, 90, 180, 270].map((y) => button(`${y}°`, () => up({ yaw: y || null }, `转向 ${p.id}`), { class: (p.yaw ?? 0) === y ? 'on' : '' })))));
    }
    for (const f of shapeFields(p.shape)) out.push(this.fieldRow(p, f, fieldSpec(p.shape, f), up));
    // animation
    if (shapeHasGeometry(p.shape)) out.push(...this.animEditor(p));
    void d;
    return out;
  }

  private fieldRow(p: PropPart, f: string, spec: FieldSpec, up: (patch: Record<string, unknown>, label: string, key?: string) => void): Node {
    const v = (p as unknown as Record<string, unknown>)[f];
    const label = `改${spec.label}`;
    const key = `f:${p.id}:${f}`;
    let ctl: Node;
    switch (spec.kind) {
      case 'vec': {
        if (p.atlas && f === 'size') return row(spec.label, el('span', { class: 'dim' }, `= 图集格子大小（${(PROP_ATLAS[p.atlas]?.w ?? 0) / 16} × ${(PROP_ATLAS[p.atlas]?.h ?? 0) / 16}），不用填`));
        const cur = (v as number[] | undefined) ?? Array(spec.n).fill(0.5);
        const box = el('div', { class: 'ws-vec' });
        spec.names.forEach((n, k) => box.append(el('small', {}, n), numberInput(cur[k], (x) => up({ [f]: cur.map((q, j) => (j === k ? r3(x) : q)) }, label, key), { min: spec.min, max: spec.max, step: spec.step })));
        return el('div', { class: 'ws-wide', title: spec.hint ?? '' }, el('label', {}, spec.label), box);
      }
      case 'range': {
        if (p.atlas && f === 'height') return row(spec.label, el('span', { class: 'dim' }, '= 图集格子高，不用填'));
        const cur = Array.isArray(v) ? (v as number[]) : [Number(v ?? spec.min), Number(v ?? spec.min)];
        const fix = (x: number) => (spec.int ? Math.round(x) : r3(x));
        ctl = el('div', { class: 'ws-vec' }, numberInput(cur[0], (x) => up({ [f]: [fix(x), Math.max(fix(x), cur[1])] }, label, key), { min: spec.min, max: spec.max, step: spec.step }), el('small', {}, '–'), numberInput(cur[1], (x) => up({ [f]: [Math.min(cur[0], fix(x)), fix(x)] }, label, key), { min: spec.min, max: spec.max, step: spec.step }));
        break;
      }
      case 'num':
        ctl = numberInput(Number(v ?? (f === 'pitch' || f === 'roll' ? 0 : spec.min)), (x) => up({ [f]: (f === 'pitch' || f === 'roll') && x === 0 ? null : r3(x) }, label, key), { min: spec.min, max: spec.max, step: spec.step });
        break;
      case 'enum':
        ctl = select(spec.options, (v as string | number | undefined) ?? spec.options[0]?.value, (x) => up({ [f]: x === '' ? null : x }, label));
        break;
      case 'bool':
        ctl = checkbox(spec.label, v === true, (on) => up({ [f]: on ? true : null }, label));
        break;
      case 'color': {
        const c = el('input', { type: 'color', value: (v as string) ?? '#ffffff' });
        c.addEventListener('change', () => up({ [f]: c.value.toLowerCase() }, label));
        ctl = c;
        break;
      }
      case 'material':
        ctl = select([{ value: '', label: '（与侧面相同）' }, ...PROP_MATERIALS.map((m) => ({ value: m as string, label: materialName(m) }))], (v as string) ?? '', (x) => up({ [f]: x || null }, label));
        break;
    }
    const r = row(spec.kind === 'bool' ? '' : spec.label, ctl);
    if (spec.hint) r.title = spec.hint;
    return r;
  }

  private textureEditor(p: PropPart, up: (patch: Record<string, unknown>, label: string, key?: string) => void): Node[] {
    const art = this.app.art;
    const out: Node[] = [];
    const usesAtlas = !!p.atlas;
    out.push(
      row(
        '贴图',
        el(
          'div',
          { class: 'pd-chips' },
          button('材质', () => usesAtlas && up({ atlas: null, material: 'timber' }, `${p.id} 改用材质`), { class: usesAtlas ? '' : 'on', title: '整块重复的材质（木头、铁、帆布…），按每格 16 像素铺' }),
          button('图集格子', () => !usesAtlas && up({ material: null, atlas: Object.keys(PROP_ATLAS)[0], size: null, height: null }, `${p.id} 改用图集`), { class: usesAtlas ? 'on' : '', title: '一张画好的小图（招牌、货物、旗…），大小固定' }),
        ),
      ),
    );
    if (!usesAtlas) {
      const sw = el('div', { class: 'ws-sw' });
      for (const m of PROP_MATERIALS) {
        const url = materialSwatch(art, m);
        const b = button(url ? '' : m.slice(0, 4), () => up({ material: m }, `${p.id} 材质 ${m}`), { class: p.material === m ? 'on' : '', title: materialName(m) });
        if (url) b.style.backgroundImage = `url(${url})`;
        sw.append(b);
      }
      out.push(sw);
      const tint = el('input', { type: 'color', value: p.tint ?? '#ffffff' });
      tint.addEventListener('change', () => up({ tint: tint.value.toLowerCase() === '#ffffff' ? null : tint.value.toLowerCase() }, `${p.id} 染色`));
      out.push(row('染色', tint, button('不染', () => up({ tint: null }, `${p.id} 不染色`))));
    } else {
      out.push(row('图集', select(Object.entries(PROP_ATLAS).map(([id, r]) => ({ value: id, label: `${atlasName(id)} · ${r.variants} 格` })), p.atlas, (a) => up({ atlas: a, size: null, height: null }, `${p.id} 图集 ${a}`))));
      const r = PROP_ATLAS[p.atlas!];
      if (r) {
        const cellParam = this.def!.params.find((q) => q.id === 'icon' || q.id === 'variant');
        const cur = cellParam ? (cellParam.type === 'enum' ? (cellParam.values ?? []).indexOf(cellParam.default) : Number(cellParam.default)) : -1;
        const cells = el('div', { class: 'ws-cells' });
        for (let i = 0; i < r.variants; i++) {
          const url = atlasCell(art, p.atlas!, i);
          const b = button('', () => this.pickCell(p.atlas!, i), { class: i === cur ? 'on' : '', title: r.variants > 1 ? `第 ${i + 1} 格：设为默认格子` : r.label });
          b.append(url ? el('img', { src: url }) : el('span', {}, String(i + 1)));
          cells.append(b);
        }
        out.push(row('格子', cells));
        out.push(el('div', { class: 'dim' }, r.variants > 1 ? (cellParam ? `用哪一格由参数「${cellParam.label}」决定（港口里每个摆放可以换）；点一格把它设成默认。` : '这个图集有好几格：不设参数时每个摆放随机用一格。点一格 = 加一个「变体」参数并以它为默认，港口里可以换。') : '这个图集只有一格。'));
      }
    }
    return out;
  }

  /** Picks the default atlas cell: through the definition's icon / variant parameter (added if missing). */
  private pickCell(atlas: string, i: number): void {
    const d = this.cur;
    const r = PROP_ATLAS[atlas];
    const cp = d.params.find((q) => q.id === 'icon' || q.id === 'variant');
    let params: PropParamSpec[];
    if (!cp) params = [...d.params, { id: 'variant', label: '变体', type: 'int', min: 0, max: r.variants - 1, default: i, write: 'non-default' }];
    else params = d.params.map((q) => (q !== cp ? q : q.type === 'enum' ? { ...q, default: (q.values ?? [])[i] ?? q.default } : { ...q, default: i }));
    this.apply([{ op: 'updatePropDef', patch: { params } }], `默认格子 ${i + 1}`);
  }

  private animEditor(p: PropPart): Node[] {
    const d = this.def!;
    const a = d.animation.find((q) => q.part === p.id);
    const out: Node[] = [];
    const motions = PROP_MOTIONS.filter((m) => m.id !== 'flipbook' || p.material === 'flame' || p.material === 'poolFlip');
    out.push(
      row(
        '动作',
        select([{ value: '', label: '不动' }, ...motions.map((m) => ({ value: m.id as string, label: m.label }))], a?.motion ?? '', (m) =>
          this.apply([{ op: 'setAnimation', part: p.id, animation: m ? (newMotion(m) as never) : null }], m ? `${p.id} ${MOTION_ZH[m]}` : `${p.id} 不动`),
        ),
      ),
    );
    if (a) {
      const set = (patch: Record<string, unknown>, label: string, key?: string) => {
        const next: Record<string, unknown> = { ...a };
        delete next.part;
        for (const [k, v] of Object.entries(patch)) if (v === null || v === '') delete next[k];
        else next[k] = v;
        this.apply([{ op: 'setAnimation', part: p.id, animation: next as never }], label, key);
      };
      for (const { field, spec } of motionFields(a.motion)) {
        const v = (a as unknown as Record<string, unknown>)[field];
        if (spec.kind === 'num') out.push(row(spec.label, numberInput(Number(v ?? spec.min), (x) => set({ [field]: r3(x) }, `${p.id} ${spec.label}`, `anim:${p.id}:${field}`), { min: spec.min, max: spec.max, step: spec.step })));
        else if (spec.kind === 'enum') out.push(row(spec.label, select(spec.options, (v as string) ?? '', (x) => set({ [field]: x }, `${p.id} ${spec.label}`))));
        else if (spec.kind === 'bool') out.push(row('', checkbox(spec.label, v === true, (on) => set({ [field]: on ? true : null }, `${p.id} ${spec.label}`))));
      }
      out.push(el('div', { class: 'dim' }, '动作在转台上实时播放（顶部 ▶ / ⏸，风开关）。'));
    }
    return out;
  }

  // ---------------------------------------------------------------- placement + traits
  private placementSection(): Node[] {
    const d = this.def!;
    const pl = d.placement;
    const setPl = (next: Record<string, unknown>, label: string, key?: string) => {
      const kind = next.kind as string;
      const anchored = kind === 'wall' || kind === 'roof' || kind === 'span';
      const traits = anchored ? { surface: 'land', blocks: false, occluderHeight: null } : kind === 'free-water' ? { ...d.traits, surface: 'water', blocks: false } : { ...d.traits, surface: 'land' };
      if (this.apply([{ op: 'updatePropDef', patch: { placement: next as never, traits: traits as never } }], label, key) && kind !== pl.kind) this.camSet = false;
    };
    const out: Node[] = [el('h4', {}, '摆法与特征')];
    out.push(
      row(
        '摆法',
        select(BLANKS.map((b) => ({ value: b.kind, label: `${b.label}` })), pl.kind, (k) => setPl(BLANKS.find((b) => b.kind === k)!.placement as never, `摆法改成${PLACEMENT_ZH[k]}`)),
      ),
    );
    const hint = BLANKS.find((b) => b.kind === pl.kind)?.hint;
    if (hint) out.push(el('div', { class: 'dim' }, hint));
    if (pl.kind === 'rect')
      out.push(row('占地', el('div', { class: 'ws-vec' }, el('small', {}, '宽'), numberInput(pl.w, (v) => setPl({ ...pl, w: Math.round(v) }, '改占地'), { min: 1, max: 8 }), el('small', {}, '深'), numberInput(pl.d, (v) => setPl({ ...pl, d: Math.round(v) }, '改占地'), { min: 1, max: 8 }))));
    if (pl.kind === 'cell' || pl.kind === 'rect' || pl.kind === 'roof') out.push(row('', checkbox('可以旋转（港口里按 R 转 90°）', pl.rotatable !== false, (on) => setPl({ ...pl, rotatable: on ? undefined : false }, on ? '允许旋转' : '不许旋转'))));
    if (pl.kind === 'span') {
      out.push(
        row('长度', el('div', { class: 'ws-vec' }, el('small', {}, '最短'), numberInput(pl.minLength, (v) => setPl({ ...pl, minLength: r3(v) }, '改长度范围', 'span-len'), { min: 0.5, max: 16, step: 0.5 }), el('small', {}, '最长'), numberInput(pl.maxLength, (v) => setPl({ ...pl, maxLength: r3(v) }, '改长度范围', 'span-len'), { min: 0.5, max: 16, step: 0.5 }))),
        row('两端挂在', el('div', { class: 'pd-chips' }, checkbox('墙面', pl.anchors.includes('wall'), (on) => setPl({ ...pl, anchors: on ? [...pl.anchors, 'wall'] : pl.anchors.filter((a) => a !== 'wall') }, '改挂点')), checkbox('立杆', pl.anchors.includes('pole'), (on) => setPl({ ...pl, anchors: on ? [...pl.anchors, 'pole'] : pl.anchors.filter((a) => a !== 'pole') }, '改挂点')))),
      );
    }
    const anchored = pl.kind === 'wall' || pl.kind === 'roof' || pl.kind === 'span';
    const m = this.measured;
    if (!anchored) {
      out.push(row('', checkbox('挡路（人走不过去）', d.traits.blocks, (on) => this.apply([{ op: 'updatePropDef', patch: { traits: { ...d.traits, blocks: on } } }], on ? '挡路' : '不挡路'))));
      const occ = d.traits.occluderHeight;
      out.push(
        row(
          '遮挡高',
          checkbox('算遮挡', occ !== null, (on) => this.apply([{ op: 'updatePropDef', patch: { traits: { ...d.traits, occluderHeight: on ? Math.max(0.1, r3(m?.top ?? 1)) : null } } }], on ? '算遮挡' : '不算遮挡')),
          ...(occ !== null ? [numberInput(occ, (v) => this.apply([{ op: 'updatePropDef', patch: { traits: { ...d.traits, occluderHeight: r3(v) } } }], '改遮挡高', 'occ'), { min: 0.1, max: 12, step: 0.05 })] : []),
        ),
      );
      const mismatch = m && occ !== null && Math.abs(m.top - occ) > 0.1;
      out.push(el('div', { class: mismatch ? 'bad' : 'dim' }, m ? `实测顶高 ${r3(m.top)}${occ !== null ? `（遮挡高要和它相差 0.1 以内）` : '（高的道具应「算遮挡」，镜头会据此判断挡不挡主角）'}` : '实测顶高：计算中…'));
      if (mismatch) out.push(button(`遮挡高设为实测的 ${r3(m!.top)}`, () => this.apply([{ op: 'updatePropDef', patch: { traits: { ...d.traits, occluderHeight: r3(m!.top) } } }], '遮挡高 = 实测')));
    } else out.push(el('div', { class: 'dim' }, '挂墙 / 屋顶 / 两点之间的道具不占格：不挡路，也不算遮挡。'));
    const declared = d.budget?.triangles ?? 0;
    out.push(row('预算', numberInput(declared, (v) => this.apply([{ op: 'updatePropDef', patch: { budget: { triangles: Math.max(1, Math.round(v)) } } }], '改预算', 'budget'), { min: 1, max: 3000 }), el('span', { class: 'dim' }, '个三角形')));
    const over = m && m.triangles > declared;
    out.push(el('div', { class: over ? 'bad' : 'dim' }, m ? `实测 ${m.triangles} 个三角形（${budgetClass(m.triangles)}：小件 ≤ 200，中件 ≤ 800）` : '实测：计算中…'));
    if (over) out.push(button(`预算设为实测的 ${m!.triangles}`, () => this.apply([{ op: 'updatePropDef', patch: { budget: { triangles: m!.triangles } } }], '预算 = 实测')));
    out.push(
      row(
        '出现时段',
        el('div', { class: 'pd-chips' }, ...PERIODS.map((pp) => checkbox(pp.label, !d.showAt || d.showAt.includes(pp.id), (on) => {
          const cur = d.showAt ?? PERIODS.map((q) => q.id as string);
          const next = on ? [...new Set([...cur, pp.id])] : cur.filter((x) => x !== pp.id);
          this.apply([{ op: 'updatePropDef', patch: { showAt: next.length === PERIODS.length ? null : next } }], '改出现时段');
        }))),
      ),
    );
    return out;
  }

  // ---------------------------------------------------------------- styles
  private styleSwitcher(): Node {
    return row('看哪种地域', el('div', { class: 'pd-chips' }, ...readyStyles().map((s) => button(STYLE_ZH(s), () => ((this.style = s as StyleId), this.showStage(this.def), this.renderRight()), { class: this.style === s ? 'on' : '' }))));
  }
  private styleNote(): Node[] {
    return [el('h4', {}, '地域'), this.styleSwitcher(), el('div', { class: 'dim' }, '代码道具在各地域的样子由风格包决定。')];
  }

  private styleSection(): Node[] {
    const d = this.def!;
    const out: Node[] = [el('h4', {}, '地域'), this.styleSwitcher()];
    const setO = (style: string, o: StyleOverride | null, label: string) => this.apply([{ op: 'setStyleOverride', style, override: o }], label);
    out.push(row('', checkbox('各地一样（不分地域）', d.styles === 'any', (on) => (on ? setO('any', null, '各地一样') : setO(this.style, {}, '分地域')))));
    if (d.styles === 'any') {
      out.push(el('div', { class: 'dim' }, '取消勾选后，每个地域可以有自己的颜色、图集，或者干脆不出现。'));
      return out;
    }
    const st = this.style;
    const o: StyleOverride | undefined = d.styles[st];
    const mode = !o ? 'missing' : o.absent ? 'absent' : 'present';
    out.push(
      row(
        `${STYLE_ZH(st)}港`,
        select<string>([{ value: 'missing', label: '（还没设：检查会不过）' }, { value: 'present', label: '有这个道具' }, { value: 'absent', label: '这个地域没有它' }], mode, (v) =>
          setO(st, v === 'missing' ? null : v === 'absent' ? { absent: true } : {}, `${STYLE_ZH(st)}：${v === 'absent' ? '没有它' : '有它'}`),
        ),
      ),
    );
    if (mode !== 'present' || !o) return out;
    for (const p of d.parts.filter((q) => shapeHasGeometry(q.shape))) {
      const tints = o.tints?.[p.id] ?? [];
      const setT = (list: string[]) => {
        const n: StyleOverride = JSON.parse(JSON.stringify(o));
        n.tints = { ...(n.tints ?? {}) };
        if (list.length) n.tints[p.id] = list;
        else delete n.tints[p.id];
        if (!Object.keys(n.tints).length) delete n.tints;
        setO(st, n, `${STYLE_ZH(st)} ${p.id} 颜色`);
      };
      const box = el('div', { class: 'ws-tints' });
      tints.forEach((c, i) => {
        const inp = el('input', { type: 'color', value: c });
        inp.addEventListener('change', () => setT(tints.map((q, j) => (j === i ? inp.value.toLowerCase() : q))));
        box.append(inp, button('×', () => setT(tints.filter((_, j) => j !== i)), { title: '去掉这个颜色' }));
      });
      if (tints.length < 8) box.append(button('＋颜色', () => setT([...tints, '#c08040'])));
      const r = row(`${p.id} 颜色`, box);
      r.title = '每个摆放从这些颜色里挑一个（按位置固定），乘在贴图上';
      out.push(r);
      if (p.atlas) {
        const cur = (o.parts?.[p.id] as { atlas?: string } | undefined)?.atlas ?? '';
        out.push(
          row(
            `${p.id} 图集`,
            select([{ value: '', label: `（同默认：${atlasName(p.atlas)}）` }, ...Object.keys(PROP_ATLAS).map((a) => ({ value: a, label: atlasName(a) }))], cur, (a) => {
              const n: StyleOverride = JSON.parse(JSON.stringify(o));
              n.parts = { ...(n.parts ?? {}) };
              if (a) n.parts[p.id] = { ...(n.parts[p.id] ?? {}), atlas: a };
              else if (n.parts[p.id]) {
                delete (n.parts[p.id] as { atlas?: string }).atlas;
                if (!Object.keys(n.parts[p.id]).length) delete n.parts[p.id];
              }
              if (!Object.keys(n.parts).length) delete n.parts;
              setO(st, n, `${STYLE_ZH(st)} ${p.id} 图集`);
            }),
          ),
        );
      }
    }
    out.push(el('div', { class: 'dim' }, `其他地域：${readyStyles().filter((s) => s !== st).map((s) => `${STYLE_ZH(s)}${d.styles !== 'any' && s in d.styles ? (d.styles[s].absent ? '（没有）' : '（已设）') : '（还没设）'}`).join('、')}。上面切换「看哪种地域」去设置。`));
    return out;
  }

  // ---------------------------------------------------------------- params
  private paramsSection(): Node[] {
    const d = this.def!;
    const out: Node[] = [el('h4', {}, '参数（港口里每个摆放可以单独改的选项）')];
    const setParams = (params: PropParamSpec[], label: string, key?: string) => this.apply([{ op: 'updatePropDef', patch: { params } }], label, key);
    d.params.forEach((q, i) => {
      const upd = (patch: Partial<PropParamSpec>, label: string, key?: string) => setParams(d.params.map((x, j) => (j === i ? ({ ...x, ...patch } as PropParamSpec) : x)), label, key);
      const box = el('div', { class: 'pd-step' }, el('div', { class: 'pd-step-head' }, el('b', {}, `${q.label}（${q.id}）`), el('span', { style: 'flex:1' }), button('×', () => setParams(d.params.filter((_, j) => j !== i), `删除参数 ${q.id}`), { class: 'danger' })));
      box.append(row('名称', textInput(q.label, (v) => v.trim() && upd({ label: v.trim() }, '改参数名称'))));
      if (q.type === 'enum') {
        box.append(
          row('选项', textInput((q.values ?? []).join(', '), (v) => {
            const values = v.split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean);
            const old = q.values ?? [];
            const labels = q.valueLabels ? values.map((x) => q.valueLabels![old.indexOf(x)] ?? x) : undefined;
            upd({ values, default: values.includes(String(q.default)) ? q.default : values[0], ...(labels ? { valueLabels: labels } : {}) }, '改参数选项');
          }), el('span', { class: 'dim' }, '逗号分隔')),
          row('中文', textInput((q.valueLabels ?? []).join(', '), (v) => {
            const labels = v.split(/[,，]+/).map((x) => x.trim()).filter(Boolean);
            upd({ valueLabels: labels.length ? labels : undefined } as Partial<PropParamSpec>, '改选项中文名');
          }), el('span', { class: 'dim' }, '与选项一一对应')),
          row('默认', select((q.values ?? []).map((v) => ({ value: v, label: enumLabel(q, v) })), q.default, (v) => upd({ default: v }, '改默认值'))),
        );
      } else
        box.append(
          row('范围', el('div', { class: 'ws-vec' }, numberInput(q.min ?? 0, (v) => upd({ min: v }, '改范围', `pr:${q.id}`)), el('small', {}, '–'), numberInput(q.max ?? 1, (v) => upd({ max: v }, '改范围', `pr:${q.id}`)))),
          row('默认', numberInput(Number(q.default), (v) => upd({ default: q.type === 'int' ? Math.round(v) : v }, '改默认值', `pd:${q.id}`))),
        );
      out.push(box);
    });
    if (d.params.length < 8 && !d.params.some((q) => q.id === 'icon' || q.id === 'variant'))
      out.push(
        el(
          'div',
          { class: 'pd-chips' },
          button('＋图案参数（选项）', () => setParams([...d.params, { id: 'icon', label: '图案', type: 'enum', values: ['a', 'b'], default: 'a', write: 'always' }], '加图案参数'), { title: '比如招牌的图案：每个选项对应图集里的一格' }),
          button('＋变体参数（数字）', () => setParams([...d.params, { id: 'variant', label: '变体', type: 'int', min: 0, max: 3, default: 0, write: 'non-default' }], '加变体参数'), { title: '数字 0、1、2…：图集里的第几格' }),
        ),
      );
    if (!d.params.length) out.push(el('div', { class: 'dim' }, '没有参数：港口里每个摆放都一样（图集有几格时随位置挑一格）。'));
    return out;
  }
}

/** The definition shown behind the library: none (an empty tile). */
const BLANKS_DEF = newDefinition('ws-empty-tile', '空', { blank: 'cell' });

