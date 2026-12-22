// Inspector panels for the port's people: a zone (name, tags, rects, its crowd spawners with the
// budget and the validator's warnings), routine steps (when -> do -> where, targets picked on the
// map) and archetype thumbnails (the real character sheet when one exists). Plain DOM; every edit
// goes through ctx.commit (validated ops, one undo step each).
import { zoneSummary } from '../port/analyze';
import type { Period, PortLayout, RoutineStep, Zone } from '../port/layout';
import type { PortOp } from '../port/ops';
import { CARRY_ITEMS, FACINGS, PERIODS, ZONE_TAGS, npcArchetypes } from '../port/styles';
import { defaultSpawnerRoutine } from '../npc/archetypes';
import { realSheet } from '../render/crowdArt';
import type { Sel } from './edit';
import {
  BUDGETS, MAX_PATH, MAX_STEPS, VERB_HELP, WHEN_LABEL, archetypeKind, archetypeLabel, defaultStep, enabledVerbs, freeWhens, nextSpawnerId, routineSummary, setStep, targetLabel, targetOptions, zoneBudget, zoneWarnings, type When,
} from './people';
import { button, checkbox, el, numberInput, row, select, textInput } from './ui';
import { zoneLabelCell } from './people';
import { SPOT_GLYPH, SPOT_KIND_HELP, SPOT_KIND_LABEL, kindsForVerb, lanternRound, placeOf, spotCapacity, spotFormAt, spotName, spotWhere, spotsForVerb, spotsInZone, verbOfKind, type SpotVerb } from './spots';
import type { Spot } from '../port/layout';

export type PickRequest =
  | { hint: string; kinds: string[]; spotKinds?: readonly string[]; onPick: (target: string, ops: PortOp[]) => void }
  | { hint: string; path: [number, number][]; onPath: (cells: [number, number][]) => void };

export interface UiCtx {
  readonly layout: PortLayout;
  /** validated ops as one undo step; false (and the reason shown) if rejected */
  commit(ops: PortOp[], label: string, coalesce?: string, sel?: Sel | null): boolean;
  /** start picking a target (or a path) on the map */
  pick(req: PickRequest): void;
  select(sel: Sel | null): void;
  focus(x: number, z: number): void;
  /** analysis warnings of the current layout (validator text) */
  warnings(): readonly string[];
  /** most agents in one view per period, from the last crowd check of this layout */
  viewCounts(): Partial<Record<Period, number>> | undefined;
}

// ---------------- thumbnails ----------------

/** A small picture of an archetype: frame 0 of its character sheet facing down, else a lettered badge. */
export function archetypeThumb(id: string, size = 28): HTMLElement {
  const s = realSheet(id);
  if (s) {
    const k = size / s.frameH;
    return el('span', {
      class: 'pd-thumb',
      title: archetypeLabel(id),
      style: `width:${Math.round(s.frameW * k)}px;height:${size}px;background-image:url(/sprites/npc/${s.name}.png);background-size:${Math.round(s.cols * s.frameW * k)}px ${Math.round(s.rows * s.frameH * k)}px;background-position:0 0`,
    });
  }
  const animal = archetypeKind(id) === 'animal';
  return el('span', { class: `pd-thumb pd-badge ${animal ? 'animal' : ''}`, title: `${archetypeLabel(id)}（还没有人物图，游戏里用占位图）`, style: `width:${Math.round(size * 0.75)}px;height:${size}px` }, archetypeLabel(id).slice(0, 1));
}

/** Archetype grid (pick one). */
export function archetypeGrid(current: string, onPick: (id: string) => void): HTMLElement {
  return el(
    'div',
    { class: 'pd-archs' },
    ...npcArchetypes().map((a) => {
      const b = button('', () => onPick(a.id), { class: a.id === current ? 'on' : '', title: a.label });
      b.append(archetypeThumb(a.id, 30), el('small', {}, a.label));
      return b;
    }),
  );
}

// ---------------- target fields ----------------

const KIND_ZH: Record<string, string> = { zone: '区域', door: '建筑（门口）', prop: '道具', edge: '地图边', spot: '活动点' };

function targetSelect(L: PortLayout, value: string | undefined, kinds: string[], optional: string | null, onChange: (v: string | undefined) => void, spotKinds?: readonly string[]): HTMLSelectElement {
  const s = el('select');
  const opts = targetOptions(L, kinds, spotKinds);
  if (value && !opts.some((o) => o.value === value)) opts.unshift({ group: '当前', value, label: targetLabel(L, value) });
  if (optional !== null) s.append(el('option', { value: '' }, optional));
  let group: HTMLOptGroupElement | null = null;
  for (const o of opts) {
    if (!group || group.label !== o.group) s.append((group = el('optgroup', { label: o.group })));
    const opt = el('option', { value: o.value }, o.label);
    if (o.value === value) opt.selected = true;
    group.append(opt);
  }
  if (!value && optional !== null) s.value = '';
  s.addEventListener('change', () => onChange(s.value || undefined));
  return s;
}

// ---------------- routine editor ----------------

export interface RoutineHost {
  steps: readonly RoutineStep[] | undefined;
  /** save the new steps (null = no routine) with extra ops first (ids given to picked props) */
  save: (steps: RoutineStep[] | null, ops: PortOp[], label: string) => void;
  /** the zone a new step defaults to (a spawner's zone) */
  zone?: string;
  /** an empty routine is allowed (fixed NPC: stands still) */
  allowEmpty: boolean;
  /** only these target kinds may be offered (an archetype's default routine: zone and edge) */
  targetKinds?: readonly string[];
  /** no map to click on (an archetype knows no port): no 点选 buttons, no patrol paths */
  noMapPick?: boolean;
  /** what a carry step may carry (an archetype's carries), else every item */
  carries?: readonly string[];
  /** where a fixed NPC starts (a lamplighter's round is shown from there) */
  home?: [number, number];
}

export function routineEditor(ctx: UiCtx, h: RoutineHost): Node[] {
  const L = ctx.layout;
  const steps = [...(h.steps ?? [])];
  const out: Node[] = [];
  const put = (i: number, s: RoutineStep | null, label: string, ops: PortOp[] = []) => {
    const next = setStep(steps, i, s);
    h.save(next.length ? next : null, ops, label);
  };
  const verbs = enabledVerbs();
  steps.forEach((st, i) => {
    const box = el('div', { class: 'pd-step' });
    const whens = [st.when, ...freeWhens(steps, st.when).filter((w) => w !== st.when)];
    const head = el(
      'div',
      { class: 'pd-step-head' },
      select(whens.map((w) => ({ value: w, label: WHEN_LABEL[w] ?? w })), st.when, (w) => put(i, { ...st, when: w as When }, '修改日程时段')),
      el('span', { class: 'dim' }, '→'),
      select(verbs.map((v) => ({ value: v.id, label: v.label })), st.do, (v) => put(i, defaultStep(L, st.when, v, h.zone ?? st.zone), '修改日程动作')),
      button('×', () => put(i, null, '删除日程一步'), { class: 'danger', title: '删除这一步' }),
    );
    box.append(head);
    const set = (patch: Partial<RoutineStep>, label = '修改日程', ops: PortOp[] = []) => {
      const s = { ...st, ...patch } as Record<string, unknown>;
      for (const [k, v] of Object.entries(patch)) if (v === undefined) delete s[k];
      put(i, s as unknown as RoutineStep, label, ops);
    };
    const target = (key: 'target' | 'from' | 'to' | 'at', label: string, allKinds: string[], optional: string | null) => {
      const kinds = h.targetKinds ? allKinds.filter((k) => h.targetKinds!.includes(k)) : allKinds;
      if (h.noMapPick) return row(label, targetSelect(L, st[key], kinds, optional, (v) => set({ [key]: v } as Partial<RoutineStep>, `日程：选「${label}」`)));
      const pickBtn = button('点选', () =>
        ctx.pick({ hint: `在地图上点选${label}：${kinds.map((k) => KIND_ZH[k]).join(' / ')}（Esc 取消）`, kinds, onPick: (t, ops) => set({ [key]: t } as Partial<RoutineStep>, `日程：选「${label}」`, ops) }),
      { title: `在地图上点一个${kinds.map((k) => KIND_ZH[k]).join('、')}` });
      return row(label, targetSelect(L, st[key], kinds, optional, (v) => set({ [key]: v } as Partial<RoutineStep>, `日程：选「${label}」`)), pickBtn);
    };
    const zoneField = () => {
      const opts = L.zones.map((z) => ({ value: z.id, label: z.label }));
      if (st.zone && !opts.some((o) => o.value === st.zone)) opts.unshift({ value: st.zone, label: st.zone });
      if (h.noMapPick) return row('区域', select(opts, st.zone, (v) => set({ zone: v }, '日程：选区域')));
      return row(
        '区域',
        select(opts, st.zone, (v) => set({ zone: v }, '日程：选区域')),
        button('点选', () => ctx.pick({ hint: '在地图上点一个区域（Esc 取消）', kinds: ['zone'], onPick: (t) => set({ zone: t.slice(5) }, '日程：选区域') }), { title: '在地图上点一个区域' }),
      );
    };
    const pause = (label = '停顿秒', lo = 3, hi = 10) =>
      row(
        label,
        numberInput(st.pause?.[0] ?? lo, (v) => set({ pause: [Math.max(0, v), Math.max(v, st.pause?.[1] ?? hi)] }, '日程：停顿')),
        '–',
        numberInput(st.pause?.[1] ?? hi, (v) => set({ pause: [Math.min(v, st.pause?.[0] ?? lo), Math.max(0, v)] }, '日程：停顿')),
        st.pause ? '' : el('span', { class: 'dim' }, '（默认）'),
      );
    // work / talk / sit: a zone (any suitable free spot there) or one named spot
    const placeField = (verb: SpotVerb): Node[] => {
      const kinds = kindsForVerb(verb);
      const kindsZh = kinds.map((k) => SPOT_KIND_LABEL[k] ?? k).join(' / ');
      const allowSpot = !h.targetKinds || h.targetKinds.includes('spot');
      const bySpot = st.at !== undefined;
      const nodes: Node[] = [];
      const pickSpot = () =>
        ctx.pick({ hint: `在地图上点一个${kindsZh}活动点（Esc 取消）`, kinds: ['spot'], spotKinds: kinds, onPick: (t) => set({ at: t, zone: undefined }, '日程：选活动点') });
      if (allowSpot)
        nodes.push(
          row(
            '在哪',
            select<string>([{ value: 'zone', label: verb === 'talk' ? '区域里（和碰到的人聊）' : `区域里任一空着的${kindsZh}点` }, { value: 'spot', label: '指定一个活动点' }], bySpot ? 'spot' : 'zone', (v) => {
              if (v === 'zone') return set({ zone: h.zone ?? L.zones[0]?.id ?? '', at: undefined }, '日程：用区域');
              const first = spotsForVerb(L, verb)[0];
              if (first) set({ at: `spot:${first.id}`, zone: undefined }, '日程：选活动点');
              else if (!h.noMapPick) pickSpot();
            }),
          ),
        );
      if (bySpot) {
        const sel = targetSelect(L, st.at, ['spot'], null, (v) => set({ at: v, zone: undefined }, '日程：选活动点'), kinds);
        nodes.push(h.noMapPick ? row('活动点', sel) : row('活动点', sel, button('点选', pickSpot, { title: `在地图上点一个${kindsZh}点` })));
        if (!spotsForVerb(L, verb).length) nodes.push(el('div', { class: 'bad' }, `港口里还没有${kindsZh}点：先用「活动点」工具（H）放一个。`));
      } else {
        nodes.push(zoneField());
        if (!h.noMapPick && st.zone) {
          const n = spotsForVerb(L, verb, st.zone).length;
          if (verb === 'talk') nodes.push(el('div', { class: 'dim' }, n ? `区域里有 ${n} 个聊天点，也会去那里凑一组` : '区域里没有聊天点也行：他们在路上碰到就聊'));
          else nodes.push(el('div', { class: n ? 'dim' : 'bad' }, n ? `区域里有 ${n} 个${kindsZh}点（一点一人；人比点多时，多出的人先逛逛再找空位）` : `区域里没有${kindsZh}点：用「活动点」工具（H）在区域里放几个，否则人群检查不通过`));
        }
      }
      return nodes;
    };
    switch (st.do) {
      case 'idle':
        box.append(
          target('at', '站在', ['zone', 'door', 'prop'], '自己的位置'),
          row('朝向', select([{ value: '', label: '不限' }, ...FACINGS.map((f) => ({ value: f.id as string, label: f.label }))], st.facing ?? '', (v) => set({ facing: (v || undefined) as RoutineStep['facing'] }, '日程：朝向'))),
        );
        break;
      case 'wander':
        box.append(zoneField(), pause());
        break;
      case 'goto':
        box.append(target('target', '目标', ['door', 'zone', 'prop', 'edge'], null));
        if (st.target?.startsWith('door:')) box.append(row('', checkbox('到门口后进门消失', st.then === 'enter', (on) => set({ then: on ? 'enter' : undefined }, '日程：进门'))));
        break;
      case 'patrol': {
        const byPath = st.path !== undefined;
        box.append(
          row(
            '方式',
            select<string>([{ value: 'zone', label: '绕区域一圈' }, ...(h.noMapPick && !byPath ? [] : [{ value: 'path', label: '沿路线' }])], byPath ? 'path' : 'zone', (v) =>
              v === 'path'
                ? ctx.pick({ hint: `依次点路线上的格子（至少 2 个，最多 ${MAX_PATH} 个）；回车或「完成」结束，Esc 取消`, path: [], onPath: (cells) => set({ path: cells, zone: undefined }, '日程：巡逻路线') })
                : set({ zone: h.zone ?? L.zones[0]?.id, path: undefined }, '日程：巡逻区域'),
            ),
          ),
        );
        if (byPath)
          box.append(
            row(
              '路线',
              el('span', { class: 'dim' }, `${st.path?.length ?? 0} 个路点`),
              button('重画', () => ctx.pick({ hint: `依次点路线上的格子（至少 2 个，最多 ${MAX_PATH} 个）；回车或「完成」结束，Esc 取消`, path: [], onPath: (cells) => set({ path: cells }, '日程：巡逻路线') })),
            ),
          );
        else box.append(zoneField());
        box.append(pause());
        break;
      }
      case 'work':
        box.append(
          ...placeField('work'),
          row('朝向', select([{ value: '', label: '按活动点' }, ...FACINGS.map((f) => ({ value: f.id as string, label: f.label }))], st.facing ?? '', (v) => set({ facing: (v || undefined) as RoutineStep['facing'] }, '日程：朝向'))),
          row('干多久', select<string>([{ value: 'all', label: '整个时段' }, { value: 'some', label: '一阵子，然后换个点' }], st.pause ? 'some' : 'all', (v) => set({ pause: v === 'some' ? [20, 60] : undefined }, '日程：干多久'))),
        );
        if (st.pause) box.append(pause('每次秒数', 20, 60));
        break;
      case 'talk':
        box.append(...placeField('talk'), pause('聊多久秒', 6, 15));
        break;
      case 'sit':
        box.append(...placeField('sit'), pause('坐多久秒', 20, 60));
        break;
      case 'lightLanterns': {
        box.append(zoneField());
        if (!h.noMapPick && st.zone) {
          const zn = L.zones.find((z) => z.id === st.zone);
          const from: [number, number] = h.home ?? (zn ? (zoneLabelCell(zn).map(Math.floor) as [number, number]) : [0, 0]);
          const round = lanternRound(L, st.zone, from);
          box.append(
            round.length
              ? el('div', { class: 'dim' }, `他的路线：依次走过 ${round.length} 盏路灯 —— ${round.slice(0, 8).map((p, k) => `${k + 1}. ${p.id ?? `${Math.floor(p.x)},${Math.floor(p.z)}`}`).join(' → ')}${round.length > 8 ? ' …' : ''}（地图上的黄线）`)
              : el('div', { class: 'bad' }, '这个区域里没有路灯（道具「路灯」）：点灯人没事可做，人群检查不通过。'),
          );
        }
        break;
      }
      case 'carry':
        box.append(
          target('from', '从', ['door', 'prop', 'zone', 'edge'], null),
          target('to', '到', ['door', 'prop', 'zone', 'edge'], null),
          row('搬什么', select([{ value: '', label: '（默认：货箱）' }, ...CARRY_ITEMS.filter((c) => !h.carries || h.carries.includes(c.id)).map((c) => ({ value: c.id as string, label: c.label }))], st.item ?? '', (v) => set({ item: (v || undefined) as RoutineStep['item'] }, '日程：货物'))),
        );
        break;
    }
    box.append(el('div', { class: 'dim pd-help-line' }, VERB_HELP[st.do] ?? ''));
    out.push(box);
  });
  const free = freeWhens(steps);
  const kids: Node[] = [];
  if (free.length && steps.length < MAX_STEPS)
    kids.push(
      select([{ value: '', label: '＋添加一步…' }, ...free.map((w) => ({ value: w, label: `${WHEN_LABEL[w]}` }))], '', (w) => {
        if (w) put(steps.length, defaultStep(L, w as When, steps.length ? 'goto' : 'wander', h.zone), '添加日程一步');
      }),
    );
  if (h.allowEmpty && steps.length) kids.push(button('清空日程', () => h.save(null, [], '清空日程'), { class: 'danger', title: '没有日程的人物整天站在原地' }));
  if (kids.length) out.push(el('div', { class: 'pd-chips', style: 'margin-top:4px' }, ...kids));
  if (!steps.length) out.push(el('div', { class: 'dim' }, h.allowEmpty ? '没有日程：整天站在原地。加一步让他动起来。' : '（还没有步骤）'));
  else out.push(el('div', { class: 'dim', style: 'margin-top:4px' }, '「其余时段」= 没有单独写的时段都做这件事。'));
  return out;
}

// ---------------- zone panel ----------------

function budgetTable(ctx: UiCtx, zoneId: string): HTMLElement {
  const rows = zoneBudget(ctx.layout, zoneId, ctx.viewCounts());
  const cell = (v: number | undefined, max: number) => el('td', { class: v === undefined ? 'dim' : v > max ? 'bad' : '' }, v === undefined ? '—' : `${v}`);
  return el(
    'table',
    { class: 'pd-budget', title: `预算：每区域 ${BUDGETS.perZone}、每个画面 ${BUDGETS.perView}、全港 ${BUDGETS.perPort}（每个时段）。画面一列来自上一次「人群检查」。` },
    el('tr', {}, el('th', {}, ''), el('th', {}, `本区 /${BUDGETS.perZone}`), el('th', {}, `画面 /${BUDGETS.perView}`), el('th', {}, `全港 /${BUDGETS.perPort}`)),
    ...rows.map((r) => {
      // the view column: the last crowd check's number; the current period's cell is kept live by the designer (data-view-period)
      const vc = cell(r.view, BUDGETS.perView);
      vc.dataset.viewPeriod = r.period;
      return el('tr', {}, el('td', {}, r.label), cell(r.zone, BUDGETS.perZone), vc, cell(r.port, BUDGETS.perPort));
    }),
  );
}

/** The inspector of a zone: name, tags, rects, crowd. */
export function zonePanel(ctx: UiCtx, zn: Zone, actions: Node[]): Node[] {
  const L = ctx.layout;
  const up = (patch: Record<string, unknown>, label: string, key?: string) => ctx.commit([{ op: 'updateZone', id: zn.id, patch }], label, key);
  const sum = zoneSummary(L, zn);
  const out: Node[] = [
    el('h3', {}, `区域 · ${zn.label}`),
    el('div', { class: 'pd-chips' }, ...actions),
    row('名称', textInput(zn.label, (v) => v.trim() && up({ label: v.trim() }, '重命名区域'))),
    row('编号', el('span', { class: 'dim', title: '日程和人群用编号引用区域，所以编号不能改' }, zn.id)),
    el('h4', {}, '用途标签'),
    el('div', { class: 'pd-checks' }, ...ZONE_TAGS.map((t) => checkbox(t.label, zn.tags.includes(t.id), (on) => up({ tags: on ? [...zn.tags, t.id] : zn.tags.filter((x) => x !== t.id) }, '修改区域标签')))),
    el('h4', {}, `范围（${zn.rects.length} 块矩形，${sum.cells} 格，可走 ${sum.walkable} 格）`),
    ...zn.rects.map((r, k) => {
      const setR = (p: Partial<typeof r>) => up({ rects: zn.rects.map((q, j) => (j === k ? { ...q, ...p } : q)) }, '调整区域范围', `z:${zn.id}:r${k}`);
      return el(
        'div',
        { class: 'pd-rect' },
        numberInput(r.x, (v) => setR({ x: Math.round(v) }), { min: 0 }),
        numberInput(r.z, (v) => setR({ z: Math.round(v) }), { min: 0 }),
        el('span', { class: 'dim' }, '宽'),
        numberInput(r.w, (v) => setR({ w: Math.max(1, Math.round(v)) }), { min: 1 }),
        el('span', { class: 'dim' }, '深'),
        numberInput(r.d, (v) => setR({ d: Math.max(1, Math.round(v)) }), { min: 1 }),
        zn.rects.length > 1 ? button('×', () => up({ rects: zn.rects.filter((_, j) => j !== k) }, '删除区域的一块'), { class: 'danger', title: '删掉这一块' }) : el('span'),
      );
    }),
    el('div', { class: 'dim' }, '在「区域」工具里：拖边调大小，拖中间挪位置，按住 Shift 拖出新矩形 = 给这个区域加一块。'),
  ];
  if (sum.walkable === 0) out.push(el('div', { class: 'bad' }, '这个区域里没有可走的格子：放在这里的人没有地方站。'));
  // ---- crowd
  const spawners = L.population.filter((p) => p.zone === zn.id);
  out.push(...zoneSpots(ctx, zn.id));
  out.push(el('h4', {}, `人群（${spawners.length} 组）`), budgetTable(ctx, zn.id));
  const warns = zoneWarnings(ctx.warnings(), L, zn.id);
  for (const w of warns) out.push(el('div', { class: 'bad' }, `⚠ ${w}`));
  for (const sp of spawners) out.push(spawnerCard(ctx, sp.id));
  out.push(
    el(
      'div',
      { class: 'pd-chips', style: 'margin-top:6px' },
      button('＋添加人群', () => {
        const id = nextSpawnerId(L, zn.id);
        ctx.commit([{ op: 'addPopulation', population: { id, archetype: ['townsman', 'townswoman'], zone: zn.id, count: { dawn: 2, day: 6, dusk: 4, night: 0 }, seed: L.population.length + 1 } }], '添加人群');
      }, { class: 'primary', title: '在这个区域里加一组按时段出现的人' }),
    ),
    el('div', { class: 'dim' }, '人群：每个时段在这个区域里出现多少人，他们做什么。人数为 0 的时段他们走到出口离开。'),
  );
  return out;
}

function spawnerCard(ctx: UiCtx, id: string): HTMLElement {
  const L = ctx.layout;
  const sp = L.population.find((p) => p.id === id)!;
  const archs = Array.isArray(sp.archetype) ? sp.archetype : [sp.archetype];
  const up = (patch: Record<string, unknown>, label: string, key?: string, ops: PortOp[] = []) => ctx.commit([...ops, { op: 'updatePopulation', id, patch }], label, key);
  const setArchs = (list: string[]) => up({ archetype: list.length === 1 ? list[0] : list }, '修改人群的人物');
  const card = el('div', { class: 'pd-card' });
  card.append(
    el('div', { class: 'pd-step-head' }, el('b', {}, '人群'), el('span', { class: 'dim', style: 'flex:1' }, id), button('删除', () => ctx.commit([{ op: 'removePopulation', id }], '删除人群'), { class: 'danger' })),
    row(
      '人物',
      el(
        'div',
        { class: 'pd-chips' },
        ...archs.map((a) => {
          const chip = el('span', { class: 'pd-chip' }, archetypeThumb(a, 22), archetypeLabel(a));
          if (archs.length > 1) chip.append(button('×', () => setArchs(archs.filter((x) => x !== a)), { title: '去掉' }));
          return chip;
        }),
        select([{ value: '', label: '＋' }, ...npcArchetypes().filter((a) => !archs.includes(a.id)).map((a) => ({ value: a.id as string, label: a.label }))], '', (v) => v && setArchs([...archs, v])),
      ),
    ),
    row(
      '每时段人数',
      ...PERIODS.map((p) => {
        const i = numberInput(sp.count[p.id], (v) => up({ count: { ...sp.count, [p.id]: Math.max(0, Math.round(v)) } }, '修改人数', `pop:${id}:count`), { min: 0, max: BUDGETS.perSpawner });
        i.title = p.label;
        return el('span', { class: 'pd-count' }, el('small', {}, p.label.slice(0, 1)), i);
      }),
    ),
  );
  const custom = sp.routineOverride !== undefined;
  const def = defaultSpawnerRoutine(archs[0] as never, sp.zone);
  card.append(
    row(
      '做什么',
      el(
        'div',
        { class: 'pd-chips' },
        button('原型默认', () => custom && up({ routineOverride: null }, '人群用默认日程'), { class: custom ? '' : 'on', title: '每种人物自带的日程（多数是在区域里闲逛，守夜人和点灯人巡逻）' }),
        button('自定义', () => !custom && up({ routineOverride: def }, '人群用自定义日程'), { class: custom ? 'on' : '' }),
      ),
    ),
  );
  if (!custom) card.append(el('div', { class: 'dim' }, `默认：${routineSummary(L, def)}`));
  else card.append(...routineEditor(ctx, { steps: sp.routineOverride, zone: sp.zone, allowEmpty: false, save: (steps, ops, label) => up({ routineOverride: steps }, label, undefined, ops) }));
  card.append(el('div', { class: 'dim', style: 'margin-top:2px' }, '变化种子：换个数 = 换一批长相和站位。'), row('变化种子', numberInput(sp.seed, (v) => up({ seed: Math.max(0, Math.round(v)) }, '换一批人', `pop:${id}:seed`), { min: 0 })));
  return card;
}

// ---------------- activity spots ----------------

/** Who uses a spot: characters / spawners naming it, and crowds whose zone-form step can take it. */
function spotUsers(L: PortLayout, sp: Spot): string[] {
  const out: string[] = [];
  const verb = verbOfKind(sp.kind);
  const inZones = new Set(L.zones.filter((z) => spotsInZone(L, z.id).some((q) => q.id === sp.id)).map((z) => z.id));
  for (const n of L.npcs) if (n.routine?.some((s) => s.at === `spot:${sp.id}`)) out.push(`人物 ${n.label ?? n.id}（指定用它）`);
  for (const p of L.population) {
    const steps = p.routineOverride ?? [];
    if (steps.some((s) => s.at === `spot:${sp.id}`)) out.push(`人群 ${p.id}（指定用它）`);
    else if (steps.some((s) => s.do === verb && s.zone && inZones.has(s.zone))) out.push(`人群 ${p.id}（在区域里找空位）`);
  }
  return out;
}

/** The inspector of an activity spot: kind, name, where it is bound, facing, capacity, users. */
export function spotPanel(ctx: UiCtx, sp: Spot, actions: Node[]): Node[] {
  const L = ctx.layout;
  const up = (patch: Record<string, unknown>, label: string, key?: string) => ctx.commit([{ op: 'updateSpot', id: sp.id, patch }], label, key, { kind: 'spot', id: sp.id });
  const at = placeOf(L, sp);
  const cap = spotCapacity(L, sp);
  const out: Node[] = [
    el('h3', {}, `活动点 · ${spotName(sp)}`),
    el('div', { class: 'pd-chips' }, ...actions),
    el('h4', {}, '种类'),
    spotKindChips(sp.kind, (k) => up({ kind: k }, '改活动点种类')),
    el('div', { class: 'dim pd-help-line' }, SPOT_KIND_HELP[sp.kind]),
    row('名字', textInput(sp.label ?? '', (v) => up({ label: v.trim() ? v.trim() : null }, '改活动点名字')), el('span', { class: 'dim' }, '如 鱼摊、码头石沿')),
    row('编号', el('span', { class: 'dim', title: '日程用编号引用活动点（spot:编号），所以编号不能改' }, sp.id)),
    row('位置', el('span', {}, spotWhere(L, sp)), typeof at === 'string' ? '' : el('span', { class: 'dim' }, `（站在 ${at.x},${at.z}）`)),
  ];
  if (typeof at === 'string') out.push(el('div', { class: 'bad' }, `放不下：${at}`));
  if (sp.prop || sp.building) {
    out.push(
      el(
        'div',
        { class: 'pd-chips' },
        ...(sp.prop ? (['south', 'east', 'west', 'north'] as const).map((side) => button({ south: '南', east: '东', west: '西', north: '北' }[side], () => up({ prop: { ...sp.prop, side } }, '换到道具另一侧'), { class: sp.prop?.side === side ? 'on' : '', title: `站到道具的${{ south: '南', east: '东', west: '西', north: '北' }[side]}边` })) : []),
        typeof at === 'string' ? '' : button('解除贴附', () => up({ x: at.x, z: at.z, prop: null, building: null }, '活动点改为固定格子'), { title: '只按格子放：道具 / 建筑挪动时它不跟着动' }),
      ),
    );
  } else if (typeof at !== 'string') {
    const b = spotFormAt(L, at.x, at.z, true);
    if (!('x' in b.form)) out.push(el('div', { class: 'pd-chips' }, button(`贴附：${b.what}`, () => up({ x: null, z: null, ...b.form }, '活动点贴到旁边'), { title: '贴附后它跟着道具 / 建筑移动，删除道具 / 建筑时一起删除' })));
  }
  out.push(
    row('朝向', select([{ value: '', label: '默认（面朝道具 / 背对墙）' }, ...FACINGS.map((f) => ({ value: f.id as string, label: f.label }))], sp.facing ?? '', (v) => up({ facing: v || null }, '改活动点朝向')), typeof at === 'string' ? '' : el('span', { class: 'dim' }, `现在：${FACINGS.find((f) => f.id === at.facing)?.label ?? at.facing}`)),
    row('容量', el('span', { class: cap.ok ? '' : 'bad' }, cap.text)),
  );
  const users = spotUsers(L, sp);
  out.push(el('h4', {}, `谁会用它（${users.length}）`));
  out.push(users.length ? el('div', { class: 'dim' }, users.join('；')) : el('div', { class: 'dim' }, `还没有人用：给人物或人群加一步「${{ work: '干活', talk: '聊天', sit: '坐' }[verbOfKind(sp.kind)]}」，选这个点或它所在的区域。`));
  out.push(el('div', { class: 'dim', style: 'margin-top:6px' }, '在「活动点」工具（H）里拖动它换位置；点格子放新的，靠着摊位 / 墙放会自动贴附。'));
  return out;
}

/** Kind picker: zh label + glyph per kind, the help of each as a tooltip. */
export function spotKindChips(current: string, onPick: (k: string) => void): HTMLElement {
  return el('div', { class: 'pd-chips' }, ...Object.entries(SPOT_KIND_HELP).map(([k, help]) => button(`${SPOT_GLYPH[k as Spot['kind']]} ${SPOT_KIND_LABEL[k]}`, () => onPick(k), { class: k === current ? 'on' : '', title: help })));
}

/** The spots of a zone (people panel): one row each, click to select. */
function zoneSpots(ctx: UiCtx, zoneId: string): Node[] {
  const L = ctx.layout;
  const list = spotsInZone(L, zoneId);
  const out: Node[] = [el('h4', {}, `活动点（${list.length}）`)];
  for (const sp of list) {
    const cap = spotCapacity(L, sp);
    const b = button('', () => ctx.select({ kind: 'spot', id: sp.id }), { class: 'pd-zrow', title: SPOT_KIND_HELP[sp.kind] });
    b.append(el('span', { class: 'pd-spotglyph' }, SPOT_GLYPH[sp.kind]), el('span', {}, spotName(sp)), el('small', { class: cap.ok ? 'dim' : 'bad' }, cap.text));
    out.push(b);
  }
  if (!list.length) out.push(el('div', { class: 'dim' }, '没有活动点：人群只会闲逛。用「活动点」工具（H）放卖货、坐、聊天的点，再让人群「干活 / 坐 / 聊天」。'));
  return out;
}
