// The designer's people helpers: zones (rect unions), crowd spawners and budgets, routine steps
// built from the registries, and routine targets picked on the map. Pure: no DOM / three.js;
// unit-tested under node. Every rule quoted here comes from layout.ts (NPC_BUDGETS, ROUTINE_LIMITS,
// v3 gates) so the UI offers only what validation accepts.
import { NPC_BUDGETS, ROUTINE_LIMITS, SPOT_KINDS_FOR, v3Enabled, type Npc, type Period, type PortLayout, type RoutineStep, type Zone, type ZoneRect } from '../port/layout.ts';
import { populationSummary } from '../port/analyze.ts';
import { PERIODS, ROUTINE_VERBS, SIDES, TARGET_KINDS, npcArchetypeInfo, propInfo } from '../port/styles.ts';
import type { PortOp } from '../port/ops.ts';
import { nextPropId } from '../port/ops.ts';
import type { Pickable } from './picking.ts';
import { spotAt } from './spots.ts';

export type When = Period | '*';
export const WHEN_LABEL: Record<string, string> = { dawn: '黎明', day: '白昼', dusk: '黄昏', night: '夜晚', '*': '其余时段' };
export const ALL_WHEN: When[] = [...PERIODS.map((p) => p.id), '*'];

/** Routine verbs validation accepts now (phase gates), with zh labels. */
export function enabledVerbs(): { id: string; label: string }[] {
  return ROUTINE_VERBS.filter((v) => v3Enabled(`verb:${v.phase}`)).map((v) => ({ id: v.id, label: v.label }));
}
/** Target kinds the designer can pick now (spots wait for their phase). */
export function enabledTargetKinds(): { id: string; label: string }[] {
  return TARGET_KINDS.filter((k) => k.id !== 'spot' || v3Enabled('spots')).map((k) => ({ id: k.id, label: k.label }));
}

/** Plain explanation of each verb (for the help line under a step). */
export const VERB_HELP: Record<string, string> = {
  idle: '走到某处站着（不选地点 = 站在自己的位置）',
  wander: '在一个区域里随意走走停停',
  goto: '走到目标处站着；勾选「进门」则在门口消失，下个时段再从门里出来',
  patrol: '绕区域一圈巡逻，或沿你在地图上点出的路线来回走',
  carry: '在两处之间来回搬东西（拿起 → 走 → 放下）',
  absent: '这个时段不在场（走到最近的出口离开）',
  work: '在活动点上干活：选区域 = 区域里任一空着的干活 / 卖货 / 装卸 / 打水 / 站岗 / 眺望 / 祈祷点（一点一人，没空位就先逛逛再找）；选活动点 = 只用那一个（给固定人物，人群不会去抢）',
  talk: '聊天：选区域 = 在区域里逛，碰到也想聊的人就面对面聊一会儿（停顿 = 聊多久），再分开；选聊天点 = 站到那个点旁边等人来聊（最多 3 人）',
  sit: '坐下歇脚：选区域 = 找区域里空着的「坐」点坐一会儿（停顿 = 坐多久），起来走走再坐；选活动点 = 整个时段坐在那一个点上',
  lightLanterns: '点灯：按最近顺序走遍区域里的每一盏路灯，黄昏和夜里点亮、黎明和白天熄灭，然后在区域里走走',
};

// ---------------- zones ----------------

const CLAMP = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Zones whose rects contain cell (x, z) (first = topmost = last in the list). */
export function zonesAt(L: PortLayout, x: number, z: number): Zone[] {
  return L.zones.filter((zn) => zn.rects.some((r) => x >= r.x && z >= r.z && x < r.x + r.w && z < r.z + r.d)).reverse();
}

/** First unused id `zone-1`, `zone-2` … */
export function nextZoneId(L: PortLayout): string {
  const used = new Set(L.zones.map((z) => z.id));
  let n = 1;
  while (used.has(`zone-${n}`)) n++;
  return `zone-${n}`;
}

/** First unused spawner id `<zone>-crowd`, `<zone>-crowd-2` … */
export function nextSpawnerId(L: PortLayout, zone: string): string {
  const used = new Set(L.population.map((p) => p.id));
  const base = `${zone}-crowd`.slice(0, 58);
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

/** Rect between two corner cells, clipped to the grid (null if it misses the grid). */
export function rectBetween(L: PortLayout, a: [number, number], b: [number, number]): ZoneRect | null {
  const x0 = CLAMP(Math.min(a[0], b[0]), 0, L.width - 1);
  const z0 = CLAMP(Math.min(a[1], b[1]), 0, L.depth - 1);
  const x1 = CLAMP(Math.max(a[0], b[0]), 0, L.width - 1);
  const z1 = CLAMP(Math.max(a[1], b[1]), 0, L.depth - 1);
  return { x: x0, z: z0, w: x1 - x0 + 1, d: z1 - z0 + 1 };
}

/** Cells of a zone (clipped), as [x, z]. */
export function zoneCellList(L: PortLayout, zn: Zone): [number, number][] {
  const seen = new Set<number>();
  const out: [number, number][] = [];
  for (const r of zn.rects)
    for (let z = Math.max(0, r.z); z < Math.min(L.depth, r.z + r.d); z++)
      for (let x = Math.max(0, r.x); x < Math.min(L.width, r.x + r.w); x++) {
        const k = z * L.width + x;
        if (!seen.has(k)) (seen.add(k), out.push([x, z]));
      }
  return out;
}

/** Edge of a zone rect under a world point (for resizing), within `tol` cells. */
export function rectEdgeAt(r: ZoneRect, px: number, pz: number, tol: number): { l: boolean; r: boolean; t: boolean; b: boolean } | null {
  const inX = px > r.x - tol && px < r.x + r.w + tol;
  const inZ = pz > r.z - tol && pz < r.z + r.d + tol;
  const e = { l: inZ && Math.abs(px - r.x) < tol, r: inZ && Math.abs(px - (r.x + r.w)) < tol, t: inX && Math.abs(pz - r.z) < tol, b: inX && Math.abs(pz - (r.z + r.d)) < tol };
  return e.l || e.r || e.t || e.b ? e : null;
}

/** A rect moved / resized by a drag (edges: which edges follow the pointer; none = move). */
export function dragRect(r: ZoneRect, edges: { l: boolean; r: boolean; t: boolean; b: boolean } | null, dx: number, dz: number, px: number, pz: number): ZoneRect {
  if (!edges) return { x: r.x + dx, z: r.z + dz, w: r.w, d: r.d };
  let x0 = r.x;
  let x1 = r.x + r.w;
  let z0 = r.z;
  let z1 = r.z + r.d;
  if (edges.l) x0 = Math.min(x1 - 1, Math.round(px));
  if (edges.r) x1 = Math.max(x0 + 1, Math.round(px));
  if (edges.t) z0 = Math.min(z1 - 1, Math.round(pz));
  if (edges.b) z1 = Math.max(z0 + 1, Math.round(pz));
  return { x: x0, z: z0, w: x1 - x0, d: z1 - z0 };
}

/** Distinct, stable colour per zone (hue from its id). */
export function zoneHue(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return (h % 360) / 360;
}

/** Where to put a zone's name: the centre of its largest rect. */
export function zoneLabelCell(zn: Zone): [number, number] {
  const r = [...zn.rects].sort((a, b) => b.w * b.d - a.w * a.d)[0];
  return r ? [r.x + r.w / 2, r.z + r.d / 2] : [0, 0];
}

// ---------------- budgets ----------------

export interface BudgetRow {
  period: Period;
  label: string;
  zone: number;
  port: number;
  /** most agents in one default view (from the last crowd check), if known */
  view?: number;
}

/** Headcounts per period: this zone's spawners vs NPC_BUDGETS.perZone, the whole port vs perPort. */
export function zoneBudget(L: PortLayout, zoneId: string, view?: Partial<Record<Period, number>>): BudgetRow[] {
  const s = populationSummary(L);
  return PERIODS.map((p) => ({ period: p.id, label: p.label, zone: s.byZone[zoneId]?.[p.id] ?? 0, port: s.byPeriod[p.id], ...(view?.[p.id] !== undefined ? { view: view[p.id] } : {}) }));
}
export const BUDGETS = NPC_BUDGETS;

/** Analysis warnings about a zone or one of its spawners (validator text, for inline display). */
export function zoneWarnings(warnings: readonly string[], L: PortLayout, zoneId: string): string[] {
  const ids = [zoneId, ...L.population.filter((p) => p.zone === zoneId).map((p) => p.id)];
  return warnings.filter((w) => ids.some((id) => new RegExp(`\\b${id.replace(/[-]/g, '\\-')}\\b`).test(w)));
}

/** Archetype label (zh). */
export const archetypeLabel = (id: string) => npcArchetypeInfo(id)?.label ?? id;
export const archetypeKind = (id: string) => npcArchetypeInfo(id)?.kind ?? 'person';

// ---------------- routine steps ----------------

/** A fresh step of a verb, with defaults that validate (zone: the given zone or the first). */
export function defaultStep(L: PortLayout, when: When, verb: string, zone?: string): RoutineStep {
  const z = zone ?? L.zones[0]?.id;
  const zt = z ? `zone:${z}` : 'edge:south';
  switch (verb) {
    case 'wander':
      return { when, do: 'wander', zone: z ?? '' } as RoutineStep;
    case 'goto':
      return { when, do: 'goto', target: zt };
    case 'patrol':
      return z ? { when, do: 'patrol', zone: z } : { when, do: 'patrol', path: [[0, 0], [1, 0]] };
    case 'carry':
      return { when, do: 'carry', from: zt, to: zt };
    case 'absent':
      return { when, do: 'absent' };
    case 'work':
    case 'talk':
    case 'sit':
    case 'lightLanterns':
      // a place is required: the crowd's own zone (else the first zone, else a spot that suits the verb)
      if (z) return { when, do: verb, zone: z } as RoutineStep;
      if (verb !== 'lightLanterns') {
        const sp = L.spots.find((q) => SPOT_KINDS_FOR[verb as 'work'].includes(q.kind));
        if (sp) return { when, do: verb, at: `spot:${sp.id}` } as RoutineStep;
      }
      return { when, do: verb, zone: '' } as RoutineStep;
    default:
      return { when, do: verb as RoutineStep['do'] };
  }
}

/** The periods a new step can take (one step per period, one '*'). */
export function freeWhens(steps: readonly RoutineStep[], except?: When): When[] {
  const used = new Set(steps.map((s) => s.when).filter((w) => w !== except));
  return ALL_WHEN.filter((w) => !used.has(w));
}

/** Replace step i (or append when i === steps.length); null removes it. Returns the new list. */
export function setStep(steps: readonly RoutineStep[], i: number, s: RoutineStep | null): RoutineStep[] {
  const out = [...steps];
  if (s === null) out.splice(i, 1);
  else out[i] = s;
  return out;
}

export const MAX_STEPS = ROUTINE_LIMITS.maxSteps;
export const MAX_PATH = ROUTINE_LIMITS.maxPathPoints;

/** zh text of a target "<kind>:<ref>". */
export function targetLabel(L: PortLayout, t: string | undefined): string {
  if (!t) return '（未选）';
  const m = /^([a-z]+):(.+)$/.exec(t);
  if (!m) return t;
  const [, kind, ref] = m;
  if (kind === 'zone') return `区域 ${L.zones.find((z) => z.id === ref)?.label ?? ref}`;
  if (kind === 'door') {
    const b = L.buildings.find((q) => q.id === ref);
    return `${b?.name ?? ref} 门口`;
  }
  if (kind === 'prop') {
    const p = L.props.find((q) => q.id === ref);
    let label = ref;
    try {
      if (p) label = `${propInfo(p.type).label} ${ref}`;
    } catch {
      /* unknown type */
    }
    return `道具 ${label}`;
  }
  if (kind === 'edge') return `地图${SIDES.find((s) => s.id === ref)?.label ?? ref}边`;
  if (kind === 'spot') {
    const sp = L.spots.find((q) => q.id === ref);
    return sp ? `活动点 ${sp.label ?? ref}` : `活动点 ${ref}`;
  }
  return t;
}

/** Options of a target select: zones, building doors (named ones first), props with ids, map edges. */
export function targetOptions(L: PortLayout, kinds: readonly string[] = ['zone', 'door', 'prop', 'edge'], spotKinds?: readonly string[]): { group: string; value: string; label: string }[] {
  const out: { group: string; value: string; label: string }[] = [];
  if (kinds.includes('zone')) for (const z of L.zones) out.push({ group: '区域', value: `zone:${z.id}`, label: z.label });
  if (kinds.includes('door'))
    for (const b of [...L.buildings].sort((a, c) => (a.name ? 0 : 1) - (c.name ? 0 : 1)))
      out.push({ group: '建筑门口', value: `door:${b.id}`, label: b.name ? `${b.name}（${b.id}）` : b.id });
  if (kinds.includes('prop'))
    for (const p of L.props)
      if (p.id) {
        let label = p.id;
        try {
          label = `${propInfo(p.type).label} ${p.id}`;
        } catch {
          /* unknown type */
        }
        out.push({ group: '道具', value: `prop:${p.id}`, label });
      }
  if (kinds.includes('edge')) for (const s of SIDES) out.push({ group: '地图边', value: `edge:${s.id}`, label: `${s.label}边` });
  if (kinds.includes('spot')) for (const sp of L.spots) if (!spotKinds || spotKinds.includes(sp.kind)) out.push({ group: '活动点', value: `spot:${sp.id}`, label: sp.label ? `${sp.label}（${sp.id}）` : sp.id });
  return out;
}

/**
 * The target a map click means: a building -> its door; a prop -> prop:<id> (a prop without an
 * id gets one: `ops` holds the updateProp that gives it, to run in the same batch); else the
 * topmost zone under the cell; else a map edge when the cell is on the border. `kinds` limits it.
 */
export function targetFromPick(L: PortLayout, target: Pickable | null, cell: [number, number] | null, kinds: readonly string[], spotKinds?: readonly string[]): { target: string; ops: PortOp[] } | null {
  if (cell && kinds.includes('spot')) {
    const sp = spotAt(L, cell[0], cell[1]);
    if (sp && (!spotKinds || spotKinds.includes(sp.kind))) return { target: `spot:${sp.id}`, ops: [] };
  }
  if (target?.kind === 'building' && kinds.includes('door')) return { target: `door:${target.id}`, ops: [] };
  if (target?.kind === 'prop' && kinds.includes('prop')) {
    const p = L.props[target.index];
    if (p.id) return { target: `prop:${p.id}`, ops: [] };
    const id = nextPropId(L, p.type);
    return { target: `prop:${id}`, ops: [{ op: 'updateProp', at: { x: Math.floor(p.x), z: Math.floor(p.z) }, patch: { id } }] };
  }
  if (cell && kinds.includes('zone')) {
    const z = zonesAt(L, cell[0], cell[1])[0];
    if (z) return { target: `zone:${z.id}`, ops: [] };
  }
  if (cell && kinds.includes('edge')) {
    const [x, z] = cell;
    const side = z <= 0 ? 'north' : z >= L.depth - 1 ? 'south' : x <= 0 ? 'west' : x >= L.width - 1 ? 'east' : null;
    if (side) return { target: `edge:${side}`, ops: [] };
  }
  return null;
}

/** One-line summary of a routine ("黎明 前往 海关门口 · 白昼 搬运 …"). */
export function routineSummary(L: PortLayout, steps: readonly RoutineStep[] | undefined): string {
  if (!steps?.length) return '没有日程：整天站在原地';
  const verb = (v: string) => ROUTINE_VERBS.find((q) => q.id === v)?.label ?? v;
  return steps
    .map((s) => {
      const where = s.target ? targetLabel(L, s.target) : s.zone ? targetLabel(L, `zone:${s.zone}`) : s.from ? `${targetLabel(L, s.from)} → ${targetLabel(L, s.to)}` : s.path ? `${s.path.length} 个路点` : s.at ? targetLabel(L, s.at) : '';
      return `${WHEN_LABEL[s.when] ?? s.when} ${verb(s.do)}${where ? ` ${where}` : ''}`;
    })
    .join(' · ');
}

/** The NPC a selection points at (by id first, else by cell). */
export function npcOf(L: PortLayout, s: { x: number; z: number; id?: string }): Npc | undefined {
  return (s.id !== undefined ? L.npcs.find((n) => n.id === s.id) : undefined) ?? L.npcs.find((n) => n.x === s.x && n.z === s.z);
}
