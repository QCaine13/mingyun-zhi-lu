// Offline voyage check (node only): sail legs under the autopilot and measure them.
// Shared by `npm run voyage:check` (cli.ts) and tests. Results are deterministic; wall-clock cost is
// reported but kept out of the hash.
import { createHash } from 'node:crypto';
import type { World } from '../../src/world/index.ts';
import { SAIL_CONFIG, type ShipKind } from '../../src/sail/config.ts';
import { Voyage, type VoyageEvent } from '../../src/sail/voyage.ts';

/**
 * Structural criteria fail the check; durations are tuning (day length, turn rate, wind floor…) and are
 * only compared with the proposal's worked numbers (§3.1) as a notice: within ±tolerance "符合提案",
 * otherwise "偏离提案 ±x%". Sea days = river exit → arrival in the destination's entry zone.
 */
export const VOYAGE_CRITERIA = {
  expectedSeaDays: {
    'lisbon>ceuta@1': 3.5,
    'lisbon>ceuta@7': 2.9,
    'ceuta>lisbon@1': 5.6,
    'ceuta>lisbon@7': 6.4,
  } as Record<string, number>,
  tolerance: 0.25,
  /** Default seeds: the suite prints the spread across them. */
  seeds: [1, 2, 3],
  /** Every leg must arrive within this many days (proposal §7: over 10 days is an alarm). */
  maxDays: 10,
  /** Time aground must be zero. */
  maxAgroundMinutes: 0,
  /** Distance sailed at sea over the router's sea distance. */
  maxDistanceRatio: 2.0,
  /** Proposal §1.1 step 7: in summer the way back (against the northerly) is slower than the way out. */
  julyReturnSlower: true,
  /** Wall-clock cost per simulated day (ms). */
  maxMsPerDay: 50,
} as const;

export const DEFAULT_SUITE: readonly LegSpec[] = [
  { from: 'lisbon', to: 'ceuta', month: 1, day: 15 },
  { from: 'lisbon', to: 'ceuta', month: 7, day: 15 },
  { from: 'ceuta', to: 'lisbon', month: 1, day: 15 },
  { from: 'ceuta', to: 'lisbon', month: 7, day: 15 },
];

export interface LegSpec {
  from: string;
  to: string;
  month: number;
  day: number;
  year?: number;
  hour?: number;
}

export interface LegOptions {
  seed: number;
  ship: ShipKind;
  known: 'all' | 'start';
  /** Give up after this many days. */
  limitDays: number;
}

export interface LegReport {
  key: string;
  from: string;
  to: string;
  date: string;
  seed: number;
  ship: ShipKind;
  known: 'all' | 'start';
  refused: string | null;
  arrived: boolean;
  docked: boolean;
  /** River exit (or departure from a sea port) → arrival in the destination's entry zone. */
  seaDays: number | null;
  /** Departure → docked (includes the river pilot legs). */
  totalDays: number | null;
  realSecondsSea: number | null;
  realSecondsTotal: number | null;
  routerSeaNm: number | null;
  sailedSeaNm: number;
  distanceRatio: number | null;
  riverNm: number;
  tacks: number;
  gybes: number;
  replans: number;
  slideMinutes: number;
  agroundMinutes: number;
  longestStallMinutes: number;
  discoveredCells: number;
  hash: string;
  msPerDay: number;
}

export function legKey(spec: LegSpec): string {
  return `${spec.from}>${spec.to}@${spec.month}`;
}

export function sailLeg(world: World, spec: LegSpec, options: LegOptions): LegReport {
  const t0 = performance.now();
  const v = Voyage.create(world, {
    seed: options.seed, ship: options.ship, port: spec.from, known: options.known,
    date: { year: spec.year ?? 1550, month: spec.month, day: spec.day, hour: spec.hour ?? 6 },
  });
  const left = v.leavePort();
  const startMinute = v.minute;
  const trail: string[] = [];
  const base = {
    key: legKey(spec), from: spec.from, to: spec.to,
    date: `${spec.year ?? 1550}-${String(spec.month).padStart(2, '0')}-${String(spec.day).padStart(2, '0')}`,
    seed: options.seed, ship: options.ship, known: options.known,
  };
  const plan = left.ok ? v.setCourse({ port: spec.to }) : null;
  const refused = !left.ok ? left.label : plan && !plan.ok ? plan.label : null;
  let seaStart = 'atSea' in v.where && v.where.atSea.mode === 'sea' ? startMinute : -1;
  let arrivedAt = -1;
  let dockedAt = -1;
  const record = (events: VoyageEvent[]) => {
    for (const e of events) {
      if (e.type !== 'newDay') trail.push(`${e.minute}:${e.type}${'port' in e && e.port ? `:${e.port}` : ''}`);
      if (e.type === 'riverExit') seaStart = e.minute;
      if (e.type === 'arrived') arrivedAt = e.minute;
      if (e.type === 'docked') dockedAt = e.minute;
    }
  };
  record(v.drainEvents());
  const limit = options.limitDays * 1440;
  while (!refused && dockedAt < 0 && v.minute - startMinute < limit) {
    record(v.tick());
    if (arrivedAt >= 0 && 'atSea' in v.where && v.where.atSea.mode === 'sea') {
      const entered = v.enterPort(spec.to);
      if (!entered.ok) break;
      record(v.drainEvents());
    }
  }
  const stats = v.stats;
  const snapshot = JSON.stringify(v.snapshot());
  const hash = createHash('sha256').update(snapshot).update(trail.join('\n')).digest('hex').slice(0, 16);
  const simDays = (v.minute - startMinute) / 1440;
  const seaDays = arrivedAt >= 0 && seaStart >= 0 ? (arrivedAt - seaStart) / 1440 : null;
  const totalDays = dockedAt >= 0 ? (dockedAt - startMinute) / 1440 : null;
  const routerSeaNm = plan && plan.ok ? plan.distanceNm : null;
  return {
    ...base, refused,
    arrived: arrivedAt >= 0, docked: dockedAt >= 0, seaDays, totalDays,
    realSecondsSea: seaDays === null ? null : seaDays * SAIL_CONFIG.realSecondsPerDay,
    realSecondsTotal: totalDays === null ? null : totalDays * SAIL_CONFIG.realSecondsPerDay,
    routerSeaNm, sailedSeaNm: stats.seaNm, distanceRatio: routerSeaNm ? stats.seaNm / routerSeaNm : null,
    riverNm: stats.riverNm, tacks: stats.tacks, gybes: stats.gybes, replans: stats.replans,
    slideMinutes: stats.slideMinutes, agroundMinutes: stats.agroundMinutes, longestStallMinutes: stats.longestStallMinutes,
    discoveredCells: v.discovery.count, hash,
    msPerDay: simDays > 0 ? (performance.now() - t0) / simDays : 0,
  };
}

export interface CheckResult {
  legs: LegReport[];
  deterministic: boolean;
  failures: string[];
  notes: string[];
  pass: boolean;
}

/** Proposal comparison for a leg: null when the proposal has no number for it. */
export function proposalNotice(r: LegReport): { deviation: number; within: boolean; label: string } | null {
  const expected = VOYAGE_CRITERIA.expectedSeaDays[r.key];
  if (expected === undefined || r.seaDays === null) return null;
  const deviation = r.seaDays / expected - 1;
  const within = Math.abs(deviation) <= VOYAGE_CRITERIA.tolerance;
  const pct = `${deviation >= 0 ? '+' : ''}${Math.round(deviation * 100)}%`;
  return { deviation, within, label: within ? `符合提案 ${pct}` : `偏离提案 ${pct}` };
}

/** Sail every leg for every seed twice (determinism), then apply the structural criteria. */
export function checkVoyages(world: World, legs: readonly LegSpec[], options: LegOptions, seeds: readonly number[] = [options.seed]): CheckResult {
  const reports: LegReport[] = [];
  const failures: string[] = [];
  let deterministic = true;
  for (const spec of legs) {
    for (const seed of seeds) {
      const o = { ...options, seed };
      const a = sailLeg(world, spec, o);
      const b = sailLeg(world, spec, o);
      if (a.hash !== b.hash) {
        deterministic = false;
        failures.push(`${a.key} 种子 ${seed} 两次运行结果不一致（${a.hash} ≠ ${b.hash}）`);
      }
      reports.push(a);
    }
  }
  const c = VOYAGE_CRITERIA;
  for (const r of reports) {
    const id = `${r.key} 种子 ${r.seed}`;
    if (r.refused) {
      failures.push(`${id} 自动航行拒绝：${r.refused}`);
      continue;
    }
    if (!r.arrived || r.seaDays === null) failures.push(`${id} ${options.limitDays} 天内未到达`);
    else if (r.seaDays > c.maxDays) failures.push(`${id} 海上 ${r.seaDays.toFixed(2)} 天，超过 ${c.maxDays} 天警戒`);
    if (r.agroundMinutes > c.maxAgroundMinutes) failures.push(`${id} 搁浅 ${r.agroundMinutes} 分钟`);
    if (r.distanceRatio !== null && r.distanceRatio > c.maxDistanceRatio) failures.push(`${id} 实际航程是航线的 ${r.distanceRatio.toFixed(2)} 倍（上限 ${c.maxDistanceRatio}）`);
    if (r.msPerDay > c.maxMsPerDay) failures.push(`${id} 每模拟日耗时 ${r.msPerDay.toFixed(1)} ms（上限 ${c.maxMsPerDay}）`);
  }
  for (const seed of seeds) {
    const out = reports.find((r) => r.key === 'lisbon>ceuta@7' && r.seed === seed);
    const back = reports.find((r) => r.key === 'ceuta>lisbon@7' && r.seed === seed);
    if (c.julyReturnSlower && out?.seaDays != null && back?.seaDays != null && !(back.seaDays > out.seaDays)) {
      failures.push(`种子 ${seed}：7 月回程（${back.seaDays.toFixed(2)} 天）不比去程（${out.seaDays.toFixed(2)} 天）慢`);
    }
  }
  return { legs: reports, deterministic, failures, notes: [], pass: failures.length === 0 };
}

const PORT_ZH: Record<string, string> = { lisbon: '里斯本', ceuta: '休达' };
const name = (id: string) => PORT_ZH[id] ?? id;
const f = (x: number | null, digits = 2) => (x === null ? '—' : x.toFixed(digits));

export function summarize(result: CheckResult, options: LegOptions): string {
  const lines: string[] = [];
  const seeds = [...new Set(result.legs.map((r) => r.seed))];
  lines.push(`航行检查 · ${options.ship} · 种子 ${seeds.join('/')} · 已知海域 ${options.known === 'all' ? '全部（检查模式）' : '开局'} · 每天 ${SAIL_CONFIG.realSecondsPerDay} 秒 · 步长 ${SAIL_CONFIG.tickMinutes} 分钟`);
  lines.push(`规则：风力下限 ${SAIL_CONFIG.wind.forceFloor} 级、每日摆动 ±${SAIL_CONFIG.wind.swingDirectionDeg}°/±${SAIL_CONFIG.wind.swingForce} 级；洋流 ×${SAIL_CONFIG.currentFactor}；河道引航 ${SAIL_CONFIG.riverPilotKn} 节`);
  lines.push('航段           日期        种子 海上天数 真实秒 全程天数  实际/航线海里   比值 换舷 顺风换舷 重规划 贴岸分 搁浅分 最长停滞分 ms/日  与提案');
  for (const r of result.legs) {
    const leg = `${name(r.from)} → ${name(r.to)}`.padEnd(12);
    if (r.refused) {
      lines.push(`${leg} ${r.date} ${String(r.seed).padStart(4)}  拒绝：${r.refused}`);
      continue;
    }
    lines.push([
      leg, r.date, String(r.seed).padStart(4), f(r.seaDays).padStart(8), f(r.realSecondsSea, 0).padStart(6), f(r.totalDays).padStart(8),
      `${r.sailedSeaNm.toFixed(1)}/${f(r.routerSeaNm, 1)}`.padStart(13), f(r.distanceRatio).padStart(6),
      String(r.tacks).padStart(4), String(r.gybes).padStart(8), String(r.replans).padStart(6),
      String(r.slideMinutes).padStart(6), String(r.agroundMinutes).padStart(6), String(r.longestStallMinutes).padStart(10),
      r.msPerDay.toFixed(1).padStart(6), ` ${proposalNotice(r)?.label ?? '—'}`,
    ].join(' '));
  }
  const c = VOYAGE_CRITERIA;
  lines.push('各航段海上天数分布（仅作通知，不判失败）：');
  for (const key of [...new Set(result.legs.map((r) => r.key))]) {
    const days = result.legs.filter((r) => r.key === key && r.seaDays !== null).map((r) => r.seaDays!);
    if (!days.length) continue;
    const lo = Math.min(...days);
    const hi = Math.max(...days);
    const expected = c.expectedSeaDays[key];
    const sec = SAIL_CONFIG.realSecondsPerDay;
    lines.push(`  ${key.padEnd(15)} ${lo.toFixed(2)}–${hi.toFixed(2)} 天（${Math.round(lo * sec)}–${Math.round(hi * sec)} 秒）${expected === undefined ? '' : `；提案 ${expected} 天，±${c.tolerance * 100}% 为 ${(expected * (1 - c.tolerance)).toFixed(2)}–${(expected * (1 + c.tolerance)).toFixed(2)}`}`);
  }
  lines.push(`判定标准（结构性）：${c.maxDays} 天内到达；搁浅 0；航程比 ≤ ${c.maxDistanceRatio}；7 月回程慢于去程；每模拟日 ≤ ${c.maxMsPerDay} ms；两次运行哈希一致`);
  lines.push(`确定性：${result.deterministic ? '两次运行一致' : '不一致'}`);
  for (const n of result.notes) lines.push(n);
  if (result.pass) lines.push('结果：通过');
  else {
    lines.push(`结果：未通过（${result.failures.length} 项）`);
    for (const x of result.failures) lines.push(`  - ${x}`);
  }
  return lines.join('\n');
}
