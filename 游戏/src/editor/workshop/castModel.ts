// The archetype workshop's pure side: the stage a figure is shown on, "try it in a port", which
// ports use an archetype, a generic undo stack, and plain-Chinese archetype messages. No DOM.
import { applyOps, createPort, type PortOp } from '../../port/ops.ts';
import type { PortLayout, StyleId } from '../../port/layout.ts';
import type { NpcDef } from '../../npc/defs/types.ts';
import { tryOps } from '../edit.ts';

export interface CastStage {
  layout: PortLayout;
  focus: { x: number; z: number };
  hero: { x: number; z: number };
  problem: string | null;
}

/**
 * A 16 x 12 cobbled tile with three of the archetype: one standing beside the hero (height), one
 * walking a loop round the tile (every facing, the pace), one carrying its first item between two
 * zones (people that carry) or wandering. The definition must be registered (setNpcDefs) first.
 */
export function buildCastStage(def: NpcDef, style: StyleId): CastStage {
  let L = createPort({ name: '角色工坊转台', width: 16, depth: 12, ground: 'cobble', style });
  L = applyOps(L, [
    { op: 'setSpawn', x: 1.5, z: 10.5 },
    { op: 'addZone', zone: { id: 'west', label: '西', rects: [{ x: 2, z: 2, w: 3, d: 4 }] } },
    { op: 'addZone', zone: { id: 'east', label: '东', rects: [{ x: 11, z: 2, w: 3, d: 4 }] } },
  ]);
  const a = def.id;
  const item = def.kind === 'person' ? def.carries[0] : undefined;
  const ops: PortOp[] = [
    { op: 'addNpc', npc: { id: 'stand', x: 7, z: 8, facing: 'down', archetype: a } },
    { op: 'addNpc', npc: { id: 'walk', x: 3, z: 9, facing: 'right', archetype: a, routine: [{ when: '*', do: 'patrol', path: [[3, 9], [12, 9], [12, 7], [3, 7]], pause: [0, 0] }] } },
    { op: 'addNpc', npc: { id: 'work', x: 8, z: 3, facing: 'down', archetype: a, routine: [item ? { when: '*', do: 'carry', from: 'zone:west', to: 'zone:east', item: item as never } : { when: '*', do: 'wander', zone: 'east', pause: [1, 3] }] } },
  ];
  const r = tryOps(L, ops as never);
  return r.ok ? { layout: r.layout, focus: { x: 7.5, z: 7 }, hero: { x: 6.2, z: 8.5 }, problem: null } : { layout: L, focus: { x: 7.5, z: 7 }, hero: { x: 6.2, z: 8.5 }, problem: r.problem };
}

/**
 * A port with a few of the archetype walking near (cx, cz): a spawner in the zone containing that
 * point (or the nearest zone), or a new 9 x 9 zone round it when the port has none there.
 */
export function crowdNear(L: PortLayout, archetype: string, cx: number, cz: number, count = 5): { layout: PortLayout; at: { x: number; z: number } } | null {
  const dist = (r: { x: number; z: number; w: number; d: number }) => Math.hypot(Math.max(r.x - cx, 0, cx - (r.x + r.w)), Math.max(r.z - cz, 0, cz - (r.z + r.d)));
  const zones = [...L.zones].sort((p, q) => Math.min(...p.rects.map(dist)) - Math.min(...q.rects.map(dist)));
  const count4 = { dawn: count, day: count, dusk: count, night: count };
  const tries: PortOp[][] = [];
  for (const z of zones.slice(0, 3)) tries.push([{ op: 'addPopulation', population: { id: 'workshop-try', archetype, zone: z.id, count: count4, seed: 7 } }]);
  const x = Math.max(0, Math.min(L.width - 9, Math.floor(cx) - 4));
  const z = Math.max(0, Math.min(L.depth - 9, Math.floor(cz) - 4));
  tries.push([
    { op: 'addZone', zone: { id: 'workshop-try-zone', label: '试走', rects: [{ x, z, w: 9, d: 9 }] } },
    { op: 'addPopulation', population: { id: 'workshop-try', archetype, zone: 'workshop-try-zone', count: count4, seed: 7 } },
  ]);
  for (const ops of tries) {
    const r = tryOps(L, ops);
    if (!r.ok) continue;
    const zn = r.layout.zones.find((q) => q.id === (ops[0].op === 'addZone' ? 'workshop-try-zone' : (ops[0] as { population: { zone: string } }).population.zone))!;
    const rect = [...zn.rects].sort((p, q) => dist(p) - dist(q))[0];
    return { layout: r.layout, at: { x: Math.min(rect.x + rect.w - 0.5, Math.max(rect.x + 0.5, cx)), z: Math.min(rect.z + rect.d - 0.5, Math.max(rect.z + 0.5, cz)) } };
  }
  return null;
}

/** Ports whose people use an archetype (fixed NPCs or spawners naming it), from raw port files. */
export function portsUsing(id: string, ports: readonly { id: string; raw: unknown }[]): { port: string; npcs: number; spawners: number }[] {
  const out: { port: string; npcs: number; spawners: number }[] = [];
  for (const p of ports) {
    const raw = p.raw as { npcs?: { archetype?: unknown }[]; population?: { archetype?: unknown }[] };
    const npcs = (raw.npcs ?? []).filter((n) => (n.archetype ?? 'sailor') === id).length;
    const spawners = (raw.population ?? []).filter((q) => (Array.isArray(q.archetype) ? q.archetype : [q.archetype]).includes(id)).length;
    if (npcs || spawners) out.push({ port: p.id, npcs, spawners });
  }
  return out;
}

/** Undo / redo of immutable values; same key within 1.2 s merges. */
export class UndoStack<T> {
  private list: { v: T; label: string }[];
  private i = 0;
  private lastKey: string | null = null;
  private lastT = -Infinity;
  private now: () => number;
  constructor(initial: T, now: () => number = () => Date.now()) {
    this.now = now;
    this.list = [{ v: initial, label: '打开' }];
  }
  get current(): T {
    return this.list[this.i].v;
  }
  get canUndo(): boolean {
    return this.i > 0;
  }
  get canRedo(): boolean {
    return this.i < this.list.length - 1;
  }
  get undoLabel(): string | null {
    return this.canUndo ? this.list[this.i].label : null;
  }
  commit(v: T, label: string, key?: string): void {
    const t = this.now();
    if (key && key === this.lastKey && t - this.lastT < 1200 && this.i > 0) this.list[this.i] = { v, label };
    else {
      this.list = this.list.slice(0, this.i + 1);
      this.list.push({ v, label });
      if (this.list.length > 200) this.list.shift();
      this.i = this.list.length - 1;
    }
    this.lastKey = key ?? null;
    this.lastT = t;
  }
  undo(): T | null {
    if (!this.canUndo) return null;
    this.i--;
    this.lastKey = null;
    return this.current;
  }
  redo(): T | null {
    if (!this.canRedo) return null;
    this.i++;
    this.lastKey = null;
    return this.current;
  }
  /** JSON-safe snapshot (for surviving a page reload) and its restore. */
  snapshot(): { list: { v: T; label: string }[]; i: number } {
    return { list: this.list, i: this.i };
  }
  restore(s: { list: { v: T; label: string }[]; i: number }): void {
    if (!Array.isArray(s.list) || !s.list.length || !Number.isInteger(s.i) || s.i < 0 || s.i >= s.list.length) return;
    this.list = s.list;
    this.i = s.i;
    this.lastKey = null;
  }
}

/** The archetype validator's message with a plain zh version first. */
export function zhNpcProblem(p: string): string {
  const rules: [RegExp, string | ((m: RegExpExecArray) => string)][] = [
    [/label must match the code core/, '这个原型的中文名写在程序代码里，不能改'],
    [/kind must match the code core/, '这个原型是人还是动物写在程序代码里，不能改'],
    [/an animal carries nothing/, '动物不能搬东西'],
    [/an animal does not carry/, '动物不能搬东西'],
    [/routine must cover every period/, '默认日程要覆盖每个时段：加一步「其余时段」'],
    [/item "([^"]+)" is not in carries/, (m) => `日程里搬的「${m[1]}」不在「会搬的东西」里：先勾上它`],
    [/a default routine knows no port/, '默认日程不知道是哪个港口：区域只能是「人群所在的区域」，目标只能是区域或地图边'],
    [/speed .* out of range ([\d.]+)\.\.([\d.]+)/, (m) => `速度要在 ${m[1]}–${m[2]} 之间`],
    [/pause .* out of range|pause must be/, '停顿要在 0–60 秒之间，且最短 ≤ 最长'],
    [/height .* out of range|height must be/, '身高范围要在 0.1–3 之间，且最矮 ≤ 最高'],
    [/a second step for/, '同一时段只能有一步'],
    [/^id must match/, '编号只能用小写字母、数字和连字符'],
  ];
  const head = p.replace(/^op\[\d+\] \(\w+\) failed:\s*-\s*/, '');
  for (const [re, zh] of rules) {
    const m = re.exec(head);
    if (m) return `${typeof zh === 'string' ? zh : zh(m)}（原文：${head}）`;
  }
  return head;
}

/** The sheet file name a new look of an archetype must have (its next free look number). */
export function nextLookName(id: string, looks: readonly number[]): string {
  if (!looks.length) return id;
  let n = 2;
  while (looks.includes(n)) n++;
  return `${id}-${n}`;
}
