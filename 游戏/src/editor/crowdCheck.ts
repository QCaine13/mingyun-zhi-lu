// "Run the crowd check" for the designer: the real `npm run npc:check` code run in the browser on
// the current, unsaved layout. tools/npc-check/core.ts is the pure check (no node APIs; the node
// entry tools/npc-check/check.ts adds the heatmap writer and the archetype-file step), so it is
// imported as an ordinary module and sees the same prop / archetype registries as the app.
import type { PortLayout } from '../port/layout';

export interface CheckStep {
  name: string;
  status: 'pass' | 'fail';
  /** Chinese */
  detail: string;
  /** English */
  en?: string;
}
export interface CheckFinding {
  key: string;
  text: string;
}
export interface CrowdReport {
  pass: boolean;
  steps: CheckStep[];
  findings: CheckFinding[];
  periods: Record<string, { headcount: number; maxInView: number; worstStall: number; mix?: Record<string, number>; talking?: number; lampsLit?: number; lamps?: number }>;
  agents: number;
  ms: number;
  seeds: number[];
  seconds: number;
}

type CheckFn = (id: string, L: PortLayout, opts: { seeds?: number[]; seconds?: number; heatmap?: boolean }) => CrowdReport;
let loaded: Promise<CheckFn> | null = null;

async function load(): Promise<CheckFn> {
  const m = (await import('../../tools/npc-check/core.ts')) as unknown as { checkNpcs?: CheckFn };
  if (typeof m.checkNpcs !== 'function') throw new Error('tools/npc-check/core.ts 不再导出 checkNpcs');
  return m.checkNpcs;
}

/** Runs the NPC check (2 seeds x 30 s per period, like npm run npc:check:all in verify). */
export async function runCrowdCheck(id: string, L: PortLayout, opts: { seeds?: number[]; seconds?: number } = {}): Promise<CrowdReport> {
  loaded ??= load().catch((e) => {
    loaded = null;
    throw e;
  });
  const check = await loaded;
  const seeds = opts.seeds ?? [1, 2];
  const seconds = opts.seconds ?? 30;
  const t0 = performance.now();
  const r = check(id, L, { seeds, seconds, heatmap: false });
  return { ...r, ms: Math.round(performance.now() - t0), seeds, seconds };
}

export const STEP_ZH: Record<string, string> = { 'npc-def': '原型文件', nav: '行走网格', targets: '日程目标都走得到', budget: '人数预算', simulate: '模拟走动' };
export const FINDING_ZH: Record<string, string> = {
  'npc-nav-not-real': '行走网格与真实移动不一致',
  'npc-target-unreachable': '日程目标走不到',
  'npc-zone-unreachable': '区域里没有走得到的空地',
  'npc-budget': '人数超出预算',
  'npc-stuck': '有人卡住',
  'npc-illegal-position': '有人站进了建筑 / 道具 / 水里',
  'npc-door-blocked': '有人堵在功能建筑门口',
  'npc-spawn-crowd': '出生点附近挤了太多人',
  'npc-spot-unreachable': '活动点用不了（走不到 / 没地方站 / 区域里没有合适的点）',
  'npc-spot-double-booked': '一个座位 / 活动点被两人同时占用',
  'npc-talk-never': '聊天的人一直凑不成一组',
  'npc-talk-doorway': '有人站在门口聊天',
  'npc-lantern-unreachable': '点灯人够不着路灯',
};
