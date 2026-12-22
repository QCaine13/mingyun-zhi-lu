// 角色工坊: the cast library and the archetype editor, inside the workshop (next to the prop
// library). An archetype (src/content/npcs/<id>.json) is who a kind of person or animal is: name,
// speed, pauses, what it carries, its sane figure height and the default routine its crowd members
// follow. Its looks are the sprite sheets public/sprites/npc/<id>[-n] (made by the artist).
// Every edit is a validated archetype op (src/npc/defs/ops.ts), one undo step; Save writes the file
// through the content API (/__content/npcs) after showing which ports' crowds change.
import type { App } from '../../game/app';
import type { PortLayout, RoutineStep, StyleId } from '../../port/layout';
import { CARRY_ITEMS, npcArchetypeInfo, npcArchetypes } from '../../port/styles';
import { applyNpcDefOps, createNpcDef, NpcDefOpError, type NpcDefOp } from '../../npc/defs/ops';
import { npcDefs, setNpcDefs } from '../../npc/defs/registry';
import { parseNpcDef } from '../../npc/defs/format';
import { checkNpcDef } from '../../npc/defs/validate';
import { NPC_DEF_LIMITS, ZONE_TOKEN, type NpcDef } from '../../npc/defs/types';
import { loadedSheets, reloadCrowdSheets, type PackedSheet } from '../../render/crowdArt';
import { SHEET_FACINGS, advanceWalkPhase, walkColumn } from '../../spriteSheet';
import { button, checkbox, el, numberInput, row, select, textInput, type Option } from '../ui';
import { archetypeThumb, routineEditor, type UiCtx } from '../peopleUi';
import { routineSummary } from '../people';
import { ID_RE } from './model';
import { UndoStack, buildCastStage, crowdNear, nextLookName, portsUsing, zhNpcProblem } from './castModel';
import { checkArchetypeSheets, type SheetStatus } from './sheetCheck';

export interface CastHost {
  readonly app: App;
  readonly root: HTMLElement;
  /** the right panel element the editor fills */
  readonly panel: HTMLDivElement;
  ports(): Promise<{ id: string; raw: unknown }[]>;
  hostLayout(): PortLayout;
  hostPortId(): string;
  renderTop(): void;
  setBanner(...kids: Node[]): void;
  hideBanner(): void;
  msg(t: string): void;
  problem(t: string): void;
  /** shows a layout on the turntable, the hero at `hero`, the camera on `focus` (reset when asked) */
  showStage(L: PortLayout, hero: { x: number; z: number }, focus: { x: number; z: number }, distance: number, resetCam: boolean): void;
  /** play-test a layout at gameplay view, the hero at `at` */
  startTry(L: PortLayout, at: { x: number; z: number }): void;
  style(): StyleId;
  setUrl(id: string | null): void;
}

const FACING_ZH: Record<string, string> = { down: '朝下', left: '朝左', right: '朝右', up: '朝上' };
const r2 = (v: number) => Math.round(v * 100) / 100;

/** Archetype files on disk as this tab knows them; keeps the game's archetype registry equal to them (+ the draft). */
class NpcLibrary {
  saved = new Map<string, NpcDef>();
  revs = new Map<string, string>();
  draft: NpcDef | null = null;
  onExternal: ((id: string) => void) | null = null;
  constructor() {
    for (const d of npcDefs()) this.saved.set(d.id, d);
    import.meta.hot?.on('content:changed', (e: { kind: string; id: string; rev: string | null }) => {
      if (e.kind !== 'npcs') return;
      if (e.rev !== null && this.revs.get(e.id) === e.rev) return;
      void this.reload(e.id).then(() => this.onExternal?.(e.id));
    });
  }
  register(draft: NpcDef | null = this.draft): void {
    this.draft = draft;
    const list = [...this.saved.values()].filter((d) => d.id !== draft?.id);
    setNpcDefs(draft ? [...list, draft] : list);
  }
  async reload(id: string): Promise<NpcDef | null> {
    const r = await fetch(`/__content/npcs/${encodeURIComponent(id)}`, { cache: 'no-store' });
    if (r.status === 404) {
      this.saved.delete(id);
      this.revs.delete(id);
      this.register();
      return null;
    }
    const j = (await r.json()) as { rev: string; text: string; problems?: string[] };
    this.revs.set(id, j.rev);
    if (j.problems?.length) return null;
    try {
      const d = parseNpcDef(j.text);
      this.saved.set(id, d);
      this.register();
      return d;
    } catch {
      return null;
    }
  }
  async save(d: NpcDef, baseRev: string | null): Promise<{ rev?: string; conflict?: string | null; problems?: string[] }> {
    const body = baseRev === null ? { raw: d, baseRev: null, create: true } : { raw: d, baseRev };
    const r = await fetch(`/__content/npcs/${encodeURIComponent(d.id)}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = (await r.json().catch(() => ({}))) as { rev?: string; currentRev?: string | null; problems?: string[]; message?: string };
    if (r.status === 409) return { conflict: j.currentRev ?? null };
    if (r.status === 422) return { problems: j.problems ?? ['invalid'] };
    if (!r.ok || !j.rev) return { problems: [j.message ?? `HTTP ${r.status}`] };
    this.revs.set(d.id, j.rev);
    this.saved.set(d.id, d);
    this.register();
    return { rev: j.rev };
  }
}

export class CastWorkshop {
  view: 'library' | 'editor' = 'library';
  private lib = new NpcLibrary();
  def: NpcDef | null = null;
  history: UndoStack<NpcDef> | null = null;
  private baseRev: string | null = null;
  private savedDef: NpcDef | null = null;
  private sheets: SheetStatus[] | null = null;
  private libEl: HTMLDivElement | null = null;
  private anim: { canvas: HTMLCanvasElement; sheet: PackedSheet; facing: (typeof SHEET_FACINGS)[number]; img: HTMLImageElement; phase: number; ground: number }[] = [];
  private raf = 0;
  private lastT = 0;
  private camSet = false;

  constructor(private host: CastHost) {
    this.lib.onExternal = (id) => {
      if (this.view === 'library') this.renderLibrary();
      else if (this.def?.id === id && !this.dirty) void this.openDef(id);
      else if (this.def?.id === id) this.host.setBanner(el('span', {}, `「${this.def.label}」的文件刚被别处修改，而你有未保存的修改。`), button('载入磁盘版本', () => void this.openDef(id, true)), button('继续编辑', () => this.host.hideBanner()));
    };
  }

  get dirty(): boolean {
    return !!this.history && this.history.current !== this.savedDef;
  }

  // ---------------------------------------------------------------- enter / leave
  enter(id?: string): void {
    if (id && (this.lib.saved.has(id) || npcArchetypeInfo(id))) void this.openDef(id);
    else this.showLibrary();
  }
  leave(): void {
    this.stopAnim();
    this.libEl?.remove();
    this.libEl = null;
    this.lib.register(null);
    this.view = 'library';
    this.def = null;
    this.history = null;
  }

  /** rev of the file the editor is based on (null: never saved) */
  get rev(): string | null {
    return this.baseRev;
  }
  /** A core archetype (label / kind in code; its file cannot be deleted). */
  get isCore(): boolean {
    return !!this.def && npcArchetypeInfo(this.def.id)?.source === 'code';
  }
  /** After the file was deleted: forget it and show the library. */
  afterDelete(): void {
    if (this.def) void this.lib.reload(this.def.id).then(() => this.showLibrary());
  }

  /** Back from a play-test: the turntable again. */
  renderAfterTry(): void {
    this.camSet = false;
    if (this.def && this.history) this.afterChange();
    else this.showLibrary();
  }

  // ---------------------------------------------------------------- library
  showLibrary(): void {
    this.view = 'library';
    this.def = null;
    this.history = null;
    this.stopAnim();
    this.lib.register(null);
    this.host.panel.style.display = 'none';
    this.host.setUrl(null);
    this.host.renderTop();
    this.renderLibrary();
  }

  private renderLibrary(): void {
    if (this.view !== 'library') return;
    if (!this.libEl) {
      this.libEl = el('div', { class: 'pd-panel ws-lib' });
      this.host.root.append(this.libEl);
    }
    const grid = el('div', { class: 'ws-grid' });
    const all = npcArchetypes();
    this.libEl.replaceChildren(
      el('div', { style: 'display:flex;gap:8px;align-items:center;margin-bottom:8px;flex-wrap:wrap' }, el('h3', { style: 'margin:0' }, `角色库（${all.length}）`), button('＋新角色', () => this.newDialog(), { class: 'primary' }), el('span', { class: 'dim' }, '每张卡片是一种人或动物；小图是它真实的人物图（没有图的用占位图）。')),
      grid,
    );
    const sheets = loadedSheets();
    for (const a of all) {
      const d = this.lib.saved.get(a.id);
      const looks = sheets.filter((s) => s.archetype === a.id).length;
      const ports = el('small', {}, '用到它的港口：…');
      const thumb = el('div', { class: 'ws-figure' }, archetypeThumb(a.id, 72));
      const card = el(
        'div',
        { class: 'ws-card', title: d?.notes ?? '' },
        thumb,
        el('b', {}, a.label),
        el('small', {}, a.id),
        el('small', {}, `${a.kind === 'animal' ? '动物' : '人'}${d ? ` · 每秒 ${d.speed} 格` : ' · 没有定义文件'}`),
        el('small', { class: looks ? '' : 'acc' }, looks ? `${looks} 款人物图` : '还没有人物图（游戏里用占位图）'),
        ports,
      );
      card.addEventListener('click', () => void this.openDef(a.id));
      grid.append(card);
      void this.host.ports().then((ps) => {
        const u = portsUsing(a.id, ps);
        ports.textContent = u.length ? `用到它的港口：${u.map((x) => x.port).join('、')}` : '还没有港口用它';
      });
    }
  }

  private newDialog(): void {
    const tpls: Option<string>[] = [
      { value: '', label: '空白 · 人（每秒 1.3 格，在区域里闲逛）' },
      { value: ':animal', label: '空白 · 动物' },
      ...[...this.lib.saved.values()].map((d) => ({ value: d.id, label: `复制 · ${d.label}（${d.id}）` })),
    ];
    let tpl = '';
    const err = el('div', { class: 'bad', style: 'min-height:18px' });
    const labelIn = textInput('', () => {}, { placeholder: '如 渔妇' });
    const idIn = textInput('', () => {}, { placeholder: '如 fishwife（小写字母、数字、-）' });
    const dlg = el('div', { class: 'pd-panel pd-dialog', style: 'width:380px' });
    const ok = button('创建', () => {
      const label = labelIn.value.trim();
      const id = idIn.value.trim();
      if (!label) return void (err.textContent = '请填中文名');
      if (!ID_RE.test(id)) return void (err.textContent = '编号只能用小写字母、数字和连字符，以字母或数字开头');
      if (this.lib.saved.has(id) || npcArchetypeInfo(id)) return void (err.textContent = `编号 ${id} 已经有了`);
      let d: NpcDef;
      try {
        d = tpl === '' ? createNpcDef({ id, label }) : tpl === ':animal' ? createNpcDef({ id, label, kind: 'animal' }) : createNpcDef({ id, label, fromTemplate: this.lib.saved.get(tpl)! });
      } catch (e) {
        return void (err.textContent = zhNpcProblem(e instanceof Error ? e.message : String(e)));
      }
      dlg.remove();
      this.startEditing(d, null);
      this.host.msg(`新角色「${label}」：还没保存。人物图请美术画好后放到 public/sprites/npc/${id}.json + ${id}.png。`);
    }, { class: 'primary' });
    dlg.append(
      el('h3', {}, '新角色'),
      row('从哪开始', select(tpls, '', (v) => (tpl = v))),
      row('中文名', labelIn),
      row('编号', idIn),
      el('div', { class: 'dim' }, '编号写进港口文件（人群、固定人物），以后不能改；人物图的文件名也用它。'),
      err,
      el('div', { style: 'display:flex;gap:6px;justify-content:flex-end' }, button('取消', () => dlg.remove()), ok),
    );
    this.host.root.append(dlg);
    labelIn.focus();
  }

  // ---------------------------------------------------------------- editor
  async openDef(id: string, fromDisk = false): Promise<void> {
    let d = fromDisk ? await this.lib.reload(id) : (this.lib.saved.get(id) ?? null);
    if (!this.lib.revs.has(id)) d = (await this.lib.reload(id)) ?? d;
    if (!d) return this.host.problem(`「${id}」没有有效的定义文件（npm run npc:check 会说明原因）`);
    this.host.hideBanner();
    this.startEditing(d, this.lib.revs.get(id) ?? null);
  }

  private startEditing(d: NpcDef, rev: string | null): void {
    this.view = 'editor';
    this.libEl?.remove();
    this.libEl = null;
    this.def = d;
    this.baseRev = rev;
    this.savedDef = rev === null ? null : d;
    this.history = new UndoStack(d);
    this.restoreHistory();
    this.host.panel.style.display = '';
    this.camSet = false;
    this.sheets = null;
    void checkArchetypeSheets(d.id).then((s) => {
      if (this.def?.id !== d.id) return;
      this.sheets = s;
      this.renderPanel();
    }).catch((e) => this.host.problem(`读人物图失败：${e instanceof Error ? e.message : e}`));
    this.host.setUrl(`cast:${d.id}`);
    this.afterChange();
  }

  private apply(ops: NpcDefOp[], label: string, key?: string): boolean {
    if (!this.history) return false;
    let next: NpcDef;
    try {
      next = applyNpcDefOps(this.history.current, ops);
    } catch (e) {
      const p = e instanceof NpcDefOpError ? e.problems[0] : e instanceof Error ? e.message : String(e);
      this.host.problem(zhNpcProblem(p));
      return false;
    }
    this.history.commit(next, label, key);
    this.host.msg(label);
    this.afterChange();
    return true;
  }
  undo(): void {
    if (this.history?.undo()) this.afterChange();
  }
  redo(): void {
    if (this.history?.redo()) this.afterChange();
  }

  private afterChange(): void {
    const d = this.history!.current;
    this.def = d;
    this.lib.register(d);
    const st = buildCastStage(d, this.host.style());
    if (st.problem) this.host.problem(`转台上放不下：${st.problem}`);
    this.host.showStage(st.layout, st.hero, st.focus, 14, !this.camSet);
    this.camSet = true;
    this.saveHistory();
    this.host.renderTop();
    this.renderPanel();
  }

  // undo history survives a dev-server page reload (sessionStorage; the draft of the definition with it)
  private histKey(): string {
    return `qimingxing:casthist:${this.def?.id ?? ''}`;
  }
  private saveHistory(): void {
    try {
      if (this.history && this.def) sessionStorage.setItem(this.histKey(), JSON.stringify({ baseRev: this.baseRev, snap: this.history.snapshot(), saved: this.savedDef === null ? null : JSON.stringify(this.savedDef) }));
    } catch {
      /* storage full / unavailable */
    }
  }
  private restoreHistory(): void {
    try {
      const rec = JSON.parse(sessionStorage.getItem(this.histKey()) ?? 'null') as { baseRev: string | null; snap: { list: { v: NpcDef; label: string }[]; i: number } } | null;
      if (rec && rec.baseRev === this.baseRev && rec.snap.list.every((e) => checkNpcDef(e.v).def)) {
        // the first entry is the file as it was opened: it must still be what is on disk
        if (this.savedDef && JSON.stringify(rec.snap.list[0].v) !== JSON.stringify(this.savedDef)) return;
        rec.snap.list[0].v = this.savedDef ?? rec.snap.list[0].v;
        this.history!.restore(rec.snap);
        if (this.history!.current !== this.savedDef) this.host.msg('已恢复刷新前的编辑和撤销记录');
      }
    } catch {
      /* ignore */
    }
  }

  // ---------------------------------------------------------------- save
  async save(force = false, rev?: string | null): Promise<void> {
    const d = this.def;
    if (!d || !this.history) return;
    if (!force && this.history.current === this.savedDef) return this.host.msg('没有需要保存的修改');
    if (!force) {
      const u = portsUsing(d.id, await this.host.ports());
      if (u.length) {
        this.host.setBanner(
          el('span', {}, `保存后这些港口里的「${d.label}」会跟着变：${u.map((x) => `${x.port}（${x.spawners ? `人群 ${x.spawners} 组` : ''}${x.spawners && x.npcs ? '，' : ''}${x.npcs ? `固定人物 ${x.npcs} 个` : ''}）`).join('、')}。`),
          button('保存', () => (this.host.hideBanner(), void this.save(true, this.baseRev)), { class: 'primary' }),
          button('取消', () => this.host.hideBanner()),
        );
        return;
      }
    }
    const r = await this.lib.save(d, rev !== undefined ? rev : this.baseRev);
    if (r.rev) {
      this.baseRev = r.rev;
      this.savedDef = this.history.current;
      this.host.hideBanner();
      this.host.msg(`已保存 ${d.id}（${r.rev}）`);
      this.saveHistory();
    } else if (r.conflict !== undefined)
      this.host.setBanner(
        el('span', {}, r.conflict ? `「${d.label}」的文件已被别处修改（${r.conflict}），你的保存没有写入。` : `编号 ${d.id} 的文件已经存在。`),
        button('用我的覆盖', () => void this.save(true, r.conflict), { class: 'danger' }),
        ...(r.conflict ? [button('载入磁盘版本', () => void this.openDef(d.id, true))] : []),
        button('继续编辑', () => this.host.hideBanner()),
      );
    else this.host.setBanner(el('span', {}, `没有保存：${(r.problems ?? []).map(zhNpcProblem).join('；')}`), button('知道了', () => this.host.hideBanner()));
    this.host.renderTop();
  }

  /** Play-test: a few of this archetype walking in a port near its spawn. */
  async tryIn(portId: string): Promise<void> {
    const d = this.def;
    if (!d) return;
    this.lib.register(d);
    const base = portId === this.host.hostPortId() ? this.host.hostLayout() : (await this.host.app.store.load(portId)).layout;
    const r = crowdNear(base, d.id, base.spawn.x, base.spawn.z);
    if (!r) return this.host.problem(`在 ${portId} 里放不下一组「${d.label}」`);
    this.host.startTry(r.layout, r.at);
  }

  // ---------------------------------------------------------------- panel
  renderPanel(): void {
    const d = this.def;
    if (this.view !== 'editor' || !d) return;
    const core = npcArchetypeInfo(d.id)?.source === 'code';
    const p = this.host.panel;
    const st = p.scrollTop;
    const up = (patch: Record<string, unknown>, label: string, key?: string) => this.apply([{ op: 'updateNpcDef', patch: patch as never }], label, key);
    const out: Node[] = [el('div', { class: 'ws-panel-head' }, el('h3', {}, `${d.label} · ${d.id}`))];
    if (core) out.push(el('div', { class: 'dim' }, '内置原型：中文名和「人 / 动物」写在程序代码里，不能改；速度、停顿、会搬的东西、身高范围和默认日程都可以调。'));
    out.push(
      core ? row('中文名', el('span', {}, d.label)) : row('中文名', textInput(d.label, (v) => v.trim() && up({ label: v.trim() }, '改中文名'))),
      core ? row('是', el('span', {}, d.kind === 'animal' ? '动物' : '人')) : row('是', select<string>([{ value: 'person', label: '人' }, { value: 'animal', label: '动物' }], d.kind, (v) => up({ kind: v, ...(v === 'animal' ? { carries: [] } : {}) }, '改人 / 动物'))),
    );
    // speed + pace
    out.push(el('h4', {}, '走路'));
    const slider = el('input', { type: 'range', min: NPC_DEF_LIMITS.speed.min, max: NPC_DEF_LIMITS.speed.max, step: 0.05, value: d.speed, style: 'flex:1' });
    slider.addEventListener('change', () => up({ speed: r2(Number(slider.value)) }, '改速度', 'speed'));
    out.push(row('速度', slider, numberInput(d.speed, (v) => up({ speed: r2(v) }, '改速度', 'speed'), { min: NPC_DEF_LIMITS.speed.min, max: NPC_DEF_LIMITS.speed.max, step: 0.05 }), el('span', { class: 'dim' }, '格/秒')));
    out.push(el('div', { class: 'dim' }, `主角每秒走 2.5 格。下面的小图按这个速度走（地面线条按速度移动，脚步跟不上 = 滑步）；转台上的人也按这个速度走。`));
    out.push(row('停顿（秒）', el('div', { class: 'ws-vec' }, numberInput(d.pause[0], (v) => up({ pause: [v, Math.max(v, d.pause[1])] }, '改停顿', 'pause'), { min: 0, max: 60 }), el('small', {}, '–'), numberInput(d.pause[1], (v) => up({ pause: [Math.min(d.pause[0], v), v] }, '改停顿', 'pause'), { min: 0, max: 60 }))));
    out.push(el('div', { class: 'dim' }, '闲逛 / 巡逻时每走一段停多久（日程里没写停顿时用这个）。'));
    // looks
    out.push(el('h4', {}, '人物图（每一款 × 四个朝向）'));
    out.push(this.looksGrid(d));
    // sheet status
    out.push(...this.sheetSection(d));
    // carries
    if (d.kind === 'person') {
      out.push(el('h4', {}, '会搬的东西'));
      out.push(el('div', { class: 'pd-checks' }, ...CARRY_ITEMS.map((c) => checkbox(c.label, d.carries.includes(c.id), (on) => up({ carries: on ? [...d.carries, c.id] : d.carries.filter((x) => x !== c.id) }, '改会搬的东西')))));
      out.push(el('div', { class: 'dim' }, '人群日程里的「搬运」只能搬这些。转台上第三个人搬着勾选的第一样走来走去。'));
    }
    // default routine
    out.push(el('h4', {}, '默认日程（人群没写日程时每个人做什么）'));
    out.push(...routineEditor(this.routineCtx(), {
      steps: d.routine,
      allowEmpty: false,
      zone: ZONE_TOKEN,
      targetKinds: ['zone', 'edge'],
      noMapPick: true,
      carries: d.carries,
      save: (steps, _ops, label) => (steps ? this.apply([{ op: 'setRoutine', routine: steps as RoutineStep[] }], label) : this.host.problem('默认日程至少要一步')),
    }));
    out.push(el('div', { class: 'dim' }, `「人群所在的区域」= 用到这个原型的人群所在的那个区域（原型不知道是哪个港口）。现在：${routineSummary(this.fakeLayout(), d.routine)}`));
    // height + notes
    out.push(el('h4', {}, '身高范围（检查人物图用）'));
    out.push(row('身高', el('div', { class: 'ws-vec' }, numberInput(d.height[0], (v) => up({ height: [v, Math.max(v, d.height[1])] }, '改身高范围', 'height'), { min: 0.1, max: 3, step: 0.05 }), el('small', {}, '–'), numberInput(d.height[1], (v) => up({ height: [Math.min(d.height[0], v), v] }, '改身高范围', 'height'), { min: 0.1, max: 3, step: 0.05 }), el('small', {}, '单位'))));
    out.push(el('div', { class: 'dim' }, '主角约 2 单位高。人物图站立帧的高度要落在这个范围里，否则「人物图检查」不通过。'));
    out.push(el('h4', {}, '备注'));
    const notes = el('textarea', {}, d.notes ?? '');
    notes.addEventListener('change', () => up({ notes: notes.value.trim() ? notes.value : null }, '改备注'));
    out.push(notes);
    p.replaceChildren(...out);
    p.scrollTop = st;
    this.startAnim();
  }

  private fakeLayout(): PortLayout {
    return { zones: [{ id: ZONE_TOKEN, label: '人群所在的区域', tags: [], rects: [] }], buildings: [], props: [], npcs: [], population: [] } as unknown as PortLayout;
  }
  private routineCtx(): UiCtx {
    const L = this.fakeLayout();
    return {
      layout: L,
      commit: () => false,
      pick: () => {},
      select: () => {},
      focus: () => {},
      warnings: () => [],
      viewCounts: () => undefined,
    };
  }

  private sheetSection(d: NpcDef): Node[] {
    const out: Node[] = [el('h4', {}, '人物图检查（与 npm run sprites:check 同一套规则）')];
    const s = this.sheets;
    if (!s) return [...out, el('div', { class: 'dim' }, '检查中…')];
    if (!s.length) out.push(el('div', { class: 'acc' }, '还没有人物图：游戏里用占位图（彩色小人 / 小动物）。'));
    for (const x of s)
      out.push(
        el(
          'div',
          { class: 'ws-step' },
          el('div', { class: x.ok ? 'ok' : 'bad' }, `${x.ok ? '✓' : '✗'} ${x.name}（第 ${x.look} 款）`),
          ...x.lines.map((l) => el('div', { class: 'dim' }, `· ${l}`)),
          ...(x.advice.length ? [el('div', {}, `告诉美术：${x.advice.join('；')}`)] : []),
        ),
      );
    const looks = s.map((x) => x.look);
    const next = nextLookName(d.id, looks);
    out.push(el('div', { class: 'dim' }, `${looks.length ? '再加一款' : '第一款'}人物图的文件名：public/sprites/npc/${next}.json 和 ${next}.png（64×76 一格，9 列 × 4 行：朝下、朝左、朝右、朝上）。放进去后点「重新读取」。`));
    out.push(button('重新读取人物图', () => void reloadCrowdSheets().then(() => checkArchetypeSheets(d.id)).then((ss) => ((this.sheets = ss), this.renderPanel(), this.afterChange()))));
    return out;
  }

  // ---------------------------------------------------------------- looks: walk cycles on a treadmill
  private looksGrid(d: NpcDef): Node {
    const sheets = loadedSheets().filter((s) => s.archetype === d.id).sort((a, b) => a.look - b.look);
    this.anim = [];
    if (!sheets.length) return el('div', { class: 'dim' }, '（没有人物图：转台上是占位图）');
    const wrap = el('div', { class: 'ws-looks' });
    for (const s of sheets) {
      const img = new Image();
      img.src = `/sprites/npc/${s.name}.png`;
      const rowEl = el('div', { class: 'ws-look-row' }, el('small', {}, `第 ${s.look} 款`));
      for (const f of SHEET_FACINGS) {
        const c = el('canvas', { width: 48, height: 64, title: `${s.name} ${FACING_ZH[f]}` });
        rowEl.append(c);
        this.anim.push({ canvas: c, sheet: s, facing: f, img, phase: 0, ground: 0 });
      }
      wrap.append(rowEl);
    }
    return wrap;
  }

  private startAnim(): void {
    cancelAnimationFrame(this.raf);
    this.lastT = performance.now();
    const loop = (t: number) => {
      const dt = Math.min(0.1, (t - this.lastT) / 1000);
      this.lastT = t;
      const speed = this.def?.speed ?? 1;
      for (const a of this.anim) {
        const s = a.sheet;
        a.phase = advanceWalkPhase(s, a.facing, a.phase, dt, speed * dt);
        a.ground = (a.ground + speed * dt * s.texelsPerUnit) % 12;
        const g = a.canvas.getContext('2d')!;
        g.imageSmoothingEnabled = false;
        g.clearRect(0, 0, 48, 64);
        // ground lines moving at the walking speed (texels / s at the sheet's scale): left / right scroll sideways, down / up vertically
        g.fillStyle = 'rgba(255,217,160,.35)';
        const k = 48 / s.frameW;
        for (let i = -1; i < 6; i++) {
          if (a.facing === 'left' || a.facing === 'right') {
            const x = (i * 12 + (a.facing === 'right' ? -a.ground : a.ground)) * k;
            g.fillRect(((x % 60) + 60) % 60 - 6, 60, 3, 3);
          } else {
            const y = (i * 12 + (a.facing === 'down' ? -a.ground : a.ground)) * k;
            g.fillRect(4, ((y % 72) + 72) % 72 - 8, 2, 2);
            g.fillRect(42, ((y % 72) + 72) % 72 - 8, 2, 2);
          }
        }
        if (!a.img.complete || !a.img.naturalWidth) continue;
        const col = walkColumn(s, a.facing, true, a.phase);
        const rowN = s.dirRows[a.facing];
        const h = s.frameH * k;
        g.drawImage(a.img, col * s.frameW, rowN * s.frameH, s.frameW, s.frameH, 0, 64 - h, 48, h);
      }
      this.raf = requestAnimationFrame(loop);
    };
    if (this.anim.length) this.raf = requestAnimationFrame(loop);
  }
  stopAnim(): void {
    cancelAnimationFrame(this.raf);
    this.anim = [];
  }
}

/** For the library / editor: does a definition validate (raw from a draft)? */
export const validNpc = (raw: unknown): NpcDef | undefined => checkNpcDef(raw).def;
