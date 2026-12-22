// The designer's activity spots (活动点, phase N4): what each kind is for, where a click puts one
// (a plain cell, or bound to the stall / wall beside it so it moves with it), how many people it
// holds, which spots a verb may use, a lamplighter's round, the live activity mix and the crowd
// check's N4 findings in Chinese. Pure: no DOM / three.js; unit-tested under node.
import { SPOT_KINDS_FOR, isAnchoredProp, propFootprint, spotPlace, type PortLayout, type Side, type Spot, type SpotKind, type SpotPlace } from '../port/layout.ts';
import { SPOT_KINDS, propInfo, propTraits } from '../port/styles.ts';
import { lanternsInZone, tour } from '../npc/spots.ts';

export type SpotVerb = 'work' | 'talk' | 'sit';

export const SPOT_KIND_LABEL: Record<string, string> = Object.fromEntries(SPOT_KINDS.map((k) => [k.id, k.label]));

/** One line per kind: what it is for and which routine verb uses it. */
export const SPOT_KIND_HELP: Record<SpotKind, string> = {
  load: '搬运工站着装卸货的地方（船边、货堆旁）。日程「干活」用它。',
  sell: '摊主站着卖货的地方，贴在摊位的一侧，面朝摊位。日程「干活」用它。',
  sit: '一个人坐着歇脚的地方（码头石沿、长凳、台阶）。日程「坐」用它，一点坐一人。',
  talk: '几个人聚着聊天的点：两三个人站在它的西、东、南边，面朝中间。日程「聊天」用它。',
  pray: '祈祷的地方（神龛、教堂门前）。日程「干活」用它。',
  'fetch-water': '打水的地方（井边、泉边）。日程「干活」用它。',
  work: '通用的干活点（补网、敲打、劈柴）。日程「干活」用它。',
  guard: '卫兵站岗的位置（城门、兵营墙边）。日程「干活」用它。',
  'look-out': '站着眺望的位置（望海、望街）。日程「干活」用它。',
  berth: '登船泊位：主角站在近处可触发登船出航。',
};

/** A one-glyph badge per kind for the map. */
export const SPOT_GLYPH: Record<SpotKind, string> = { load: '装', sell: '卖', sit: '坐', talk: '聊', pray: '祷', 'fetch-water': '水', work: '工', guard: '岗', 'look-out': '望', berth: '泊' };

/** The verb that uses a spot kind. */
export function verbOfKind(kind: SpotKind): SpotVerb {
  return kind === 'sit' ? 'sit' : kind === 'talk' ? 'talk' : 'work';
}

/** Spot kinds a verb may use (from the validator's table). */
export const kindsForVerb = (verb: SpotVerb): readonly SpotKind[] => SPOT_KINDS_FOR[verb];

const DIR: Record<Side, [number, number]> = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] };
const SIDE_ZH: Record<Side, string> = { north: '北侧', south: '南侧', west: '西侧', east: '东侧' };

/** May an agent stand on (x, z) by the layout alone: land in the grid, no building, blocking prop or stairs. */
export function freeCell(L: PortLayout, x: number, z: number): boolean {
  if (x < 0 || z < 0 || x >= L.width || z >= L.depth || L.ground[z][x] === 'water') return false;
  if (L.buildings.some((b) => x >= b.x && x < b.x + b.w && z >= b.z && z < b.z + b.d)) return false;
  if (L.stairs.some((s) => s.x === x && s.z === z)) return false;
  for (const p of L.props) {
    if (isAnchoredProp(p)) continue;
    const f = propFootprint(p);
    if (!f) continue;
    let blocks = true;
    try {
      blocks = propTraits(p.type).blocks;
    } catch {
      /* unknown type: assume it blocks */
    }
    if (blocks && x >= f.x && x < f.x + f.w && z >= f.z && z < f.z + f.d) return false;
  }
  return true;
}

/**
 * How many people a spot holds: work / sell / … and sit spots one; a talk spot one per free side of
 * west, east and south (same height within a step), and it needs two to work at all.
 */
export function spotCapacity(L: PortLayout, s: Spot): { holds: number; ok: boolean; text: string } {
  const at = spotPlace(s, L, (x, z) => freeCell(L, x, z));
  if (typeof at === 'string') return { holds: 0, ok: false, text: '放不下' };
  if (s.kind !== 'talk') return { holds: 1, ok: true, text: s.kind === 'sit' ? '坐 1 人' : '1 人' };
  const h = L.elevation[at.z]?.[at.x] ?? 0;
  const sides = (['west', 'east', 'south'] as Side[]).filter((sd) => {
    const x = at.x + DIR[sd][0];
    const z = at.z + DIR[sd][1];
    return freeCell(L, x, z) && Math.abs((L.elevation[z]?.[x] ?? 0) - h) <= 0.3;
  });
  const n = sides.length;
  return { holds: n, ok: n >= 2, text: n >= 2 ? `最多 ${n} 人聊天（${sides.map((sd) => SIDE_ZH[sd].slice(0, 1)).join('、')}边有空地）` : `只有 ${n} 边有空地：聊天点要在西、东、南三边里至少两边留出空地` };
}

/** Where each spot puts its agent (or the problem text). */
export function placeOf(L: PortLayout, s: Spot): SpotPlace | string {
  return spotPlace(s, L, (x, z) => freeCell(L, x, z));
}

/** The spot standing on cell (x, z), if any. */
export function spotAt(L: PortLayout, x: number, z: number): Spot | undefined {
  return L.spots.find((s) => {
    const p = placeOf(L, s);
    return typeof p !== 'string' && p.x === x && p.z === z;
  });
}

/** First unused id `<kind>-1`, `<kind>-2` … */
export function nextSpotId(L: PortLayout, kind: string): string {
  const used = new Set(L.spots.map((s) => s.id));
  let n = 1;
  while (used.has(`${kind}-${n}`)) n++;
  return `${kind}-${n}`;
}

export type SpotForm = Pick<Spot, 'x' | 'z' | 'prop' | 'building'>;

/**
 * What a spot on cell (x, z) binds to: the cell / rect prop it stands beside (it then moves with
 * the prop; a stall's selling side, a bench), else the building wall it stands in front of, else
 * the bare cell. `bind: false` always gives the bare cell. `what` describes it in Chinese.
 */
export function spotFormAt(L: PortLayout, x: number, z: number, bind = true): { form: SpotForm; what: string } {
  if (bind) {
    for (const p of L.props) {
      if (isAnchoredProp(p)) continue;
      const f = propFootprint(p);
      if (!f) continue;
      for (const side of ['south', 'east', 'west', 'north'] as Side[]) {
        const mid = (len: number) => Math.round(0.5 * (len - 1));
        const ox = side === 'west' ? f.x - 1 : side === 'east' ? f.x + f.w : f.x + mid(f.w);
        const oz = side === 'north' ? f.z - 1 : side === 'south' ? f.z + f.d : f.z + mid(f.d);
        if (ox !== x || oz !== z) continue;
        const ref = p.id !== undefined ? { id: p.id } : Number.isInteger(p.x) && Number.isInteger(p.z) ? { at: [p.x, p.z] as [number, number] } : null;
        if (!ref) continue;
        let name: string = p.type;
        try {
          name = propInfo(p.type).label;
        } catch {
          /* unknown type */
        }
        return { form: { prop: { ...ref, side } }, what: `贴在${name}${p.id ? ` ${p.id}` : ''}的${SIDE_ZH[side]}（跟着它移动）` };
      }
    }
    for (const b of L.buildings) {
      const t = (i: number, len: number) => (len > 1 ? Math.round((i / (len - 1)) * 1000) / 1000 : 0.5);
      let hit: { side: Side; t: number } | null = null;
      if (x >= b.x && x < b.x + b.w && z === b.z + b.d) hit = { side: 'south', t: t(x - b.x, b.w) };
      else if (x >= b.x && x < b.x + b.w && z === b.z - 1) hit = { side: 'north', t: t(x - b.x, b.w) };
      else if (z >= b.z && z < b.z + b.d && x === b.x - 1) hit = { side: 'west', t: t(z - b.z, b.d) };
      else if (z >= b.z && z < b.z + b.d && x === b.x + b.w) hit = { side: 'east', t: t(z - b.z, b.d) };
      if (hit) return { form: { building: { id: b.id, side: hit.side, t: hit.t } }, what: `贴在${b.name ?? b.id}的${SIDE_ZH[hit.side]}墙前（跟着建筑移动）` };
    }
  }
  return { form: { x, z }, what: `格子 ${x},${z}` };
}

/** zh description of where a spot is bound. */
export function spotWhere(L: PortLayout, s: Spot): string {
  if (s.building) {
    const b = L.buildings.find((q) => q.id === s.building!.id);
    return `${b?.name ?? s.building.id}的${SIDE_ZH[s.building.side]}墙前`;
  }
  if (s.prop) {
    const p = s.prop.id !== undefined ? L.props.find((q) => q.id === s.prop!.id) : L.props.find((q) => s.prop!.at && q.x === s.prop!.at[0] && q.z === s.prop!.at[1]);
    let name = p?.type ?? '道具';
    try {
      if (p) name = propInfo(p.type).label;
    } catch {
      /* unknown */
    }
    return `${name}${s.prop.id ? ` ${s.prop.id}` : ''}的${s.prop.side ? SIDE_ZH[s.prop.side] : '一侧（自动选空的一边）'}`;
  }
  return `格子 ${s.x},${s.z}`;
}

/** zh label of a spot: its own label, else kind + id. */
export const spotName = (s: Spot): string => (s.label ? `${s.label}（${s.id}）` : `${SPOT_KIND_LABEL[s.kind] ?? s.kind}点 ${s.id}`);

/** Spots whose cell lies inside a zone. */
export function spotsInZone(L: PortLayout, zoneId: string): Spot[] {
  const zn = L.zones.find((q) => q.id === zoneId);
  if (!zn) return [];
  return L.spots.filter((s) => {
    const p = placeOf(L, s);
    return typeof p !== 'string' && zn.rects.some((r) => p.x >= r.x && p.x < r.x + r.w && p.z >= r.z && p.z < r.z + r.d);
  });
}

/** Spots a verb may use (by kind), optionally only inside a zone. */
export function spotsForVerb(L: PortLayout, verb: SpotVerb, zoneId?: string): Spot[] {
  const pool = zoneId ? spotsInZone(L, zoneId) : L.spots;
  return pool.filter((s) => SPOT_KINDS_FOR[verb].includes(s.kind));
}

/** A lamplighter's round of a zone from (x, z): the zone's lanterns in the order he visits them. */
export function lanternRound(L: PortLayout, zoneId: string, from: [number, number]): { x: number; z: number; id?: string }[] {
  const idx = lanternsInZone(L, zoneId);
  const pts = idx.map((i) => ({ x: Math.floor(L.props[i].x) + 0.5, z: Math.floor(L.props[i].z) + 0.5, id: L.props[i].id }));
  return tour(pts, from[0] + 0.5, from[1] + 0.5).map((k) => pts[k]);
}

// ---------------- activity mix ----------------

export const ACTIVITY_ZH: Record<string, string> = { work: '干活', talk: '聊天', sit: '坐', carry: '搬运', patrol: '巡逻', lamps: '点灯', wander: '闲逛', other: '其他' };
const ACT_ORDER = ['work', 'talk', 'sit', 'carry', 'patrol', 'lamps', 'wander', 'other'];
const BUSY = new Set(['work', 'talk', 'sit', 'carry', 'lamps']);

/** Present agents by activity (the check's buckets: verb, lightLanterns = lamps; talking = in a formed group). */
export function liveMix(agents: readonly { present: boolean; verb: string | null; talkingTo?: readonly string[] }[]): { mix: Record<string, number>; talking: number } {
  const mix: Record<string, number> = Object.fromEntries(ACT_ORDER.map((a) => [a, 0]));
  let talking = 0;
  for (const a of agents) {
    if (!a.present) continue;
    const v = a.verb;
    const act = v === 'work' || v === 'talk' || v === 'sit' || v === 'carry' || v === 'patrol' || v === 'wander' ? v : v === 'lightLanterns' ? 'lamps' : 'other';
    mix[act]++;
    if (v === 'talk' && a.talkingTo?.length) talking++;
  }
  return { mix, talking };
}

/** "干活 3 · 聊天 4（在聊 2）· 闲逛 20 —— 有事做 26%": an activity mix in Chinese. */
export function mixText(mix: Readonly<Record<string, number>>, talking = 0, short = false): string {
  const r = (v: number) => (v >= 10 || Number.isInteger(v) ? Math.round(v) : Math.round(v * 10) / 10);
  const total = ACT_ORDER.reduce((t, a) => t + (mix[a] ?? 0), 0);
  if (!total) return short ? '' : '没有人';
  const busy = ACT_ORDER.filter((a) => BUSY.has(a)).reduce((t, a) => t + (mix[a] ?? 0), 0);
  const parts = ACT_ORDER.filter((a) => (mix[a] ?? 0) > 0.05).map((a) => `${ACTIVITY_ZH[a]} ${r(mix[a])}${a === 'talk' && !short ? `（在聊 ${r(talking)}）` : ''}`);
  return `${parts.join(' · ')}${short ? ` · 忙 ${Math.round((busy / total) * 100)}%` : ` —— 有事做 ${Math.round((busy / total) * 100)}%`}`;
}

// ---------------- crowd check findings (N4) in Chinese ----------------

const PER: Record<string, string> = { dawn: '黎明', day: '白昼', dusk: '黄昏', night: '夜晚' };

/** A plain zh version of a crowd check finding text (null when not recognised: show the original). */
export function zhFinding(text: string): string | null {
  const rules: [RegExp, (m: RegExpExecArray) => string][] = [
    [/spot (\S+) is held by (\S+) and (\S+) at once \((\w+)/, (m) => `活动点 ${m[1]} 在${PER[m[4]] ?? m[4]}同时被 ${m[2]} 和 ${m[3]} 占着（一个点只能一个人）`],
    [/spot (\S+) is booked by both (\S+) and (\S+) at (\w+)/, (m) => `座位 / 活动点 ${m[1]} 在${PER[m[4]] ?? m[4]}被 ${m[2]} 和 ${m[3]} 两个人的日程同时指定：给其中一人换个点`],
    [/talk spot (\S+) at (\S+) has room for (\d+) talker/, (m) => `聊天点 ${m[1]}（${m[2]}）旁边只站得下 ${m[3]} 人：西、东、南三边至少两边要留空地`],
    [/spot (\S+) cannot be placed on free ground/, (m) => `活动点 ${m[1]} 落不到空地上`],
    [/spot (\S+) at (\S+) cannot be reached/, (m) => `活动点 ${m[1]}（${m[2]}）从出生点走不到`],
    [/(\S+) spent (\d+)s of (\w+) \(seed \d+\) on a talk step without ever meeting anyone/, (m) => `${m[1]} 在${PER[m[3]] ?? m[3]}要聊天，等了 ${m[2]} 秒也没凑成一组：附近没有别的聊天的人（多放几个人，或换个聊天点）`],
    [/(\S+) talks standing in a doorway at (\S+)/, (m) => `${m[1]} 站在门口（${m[2]}）聊天，挡路：把聊天点挪开门口`],
    [/zone (\S+) has no lantern/, (m) => `点灯人的区域 ${m[1]} 里没有路灯`],
    [/the lantern at (\S+?)(?: \((\S+)\))? has no reachable cell beside it/, (m) => `路灯 ${m[2] ?? ''}（${m[1]}）旁边没有走得到的格子：点灯人够不着它`],
    // the older kinds, while at it
    [/(\d+) NPCs within ([\d.]+) of the spawn for more than (\d+)s \((\w+)/, (m) => `${PER[m[4]] ?? m[4]}有 ${m[1]} 人在出生点 ${m[2]} 格内待了超过 ${m[3]} 秒：把人群的区域或活动点挪离出生点`],
    [/^(\S+) \((\S+), (\w+)\) made no progress for (\d+)s at (\S+) \((\w+)/, (m) => `${m[1]}（${m[2]}，在${m[3]}）在 ${m[5]} 卡住了 ${m[4]} 秒（${PER[m[6]] ?? m[6]}）`],
    [/the door of (\S+) \((\S+)\) was occupied for more than (\d+)s \((\w+)/, (m) => `${m[1]} 的门口（${m[2]}）被人堵了超过 ${m[3]} 秒（${PER[m[4]] ?? m[4]}）`],
    [/zone (\S+) has no reachable (work|sit) spot/, (m) => `区域 ${m[1]} 里没有走得到的${m[2] === 'sit' ? '坐的点' : '干活点（干活、卖货、装卸、打水、站岗、眺望、祈祷）'}：先在区域里放活动点`],
  ];
  for (const [re, zh] of rules) {
    const m = re.exec(text);
    if (m) return zh(m);
  }
  return null;
}
