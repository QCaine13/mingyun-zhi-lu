// NPC acceptance check of one port (offline): "do the people in this town work?". The PURE core:
// no node APIs, importable by the designer in the browser (src/editor/crowdCheck.ts). The node
// entry ./check.ts wraps it with the heatmap PNG writer and the archetype-definition step (npc-def);
// `npm run npc:check` (cli.ts), the MCP tools and tests use that one. Steps:
//   nav       the NPC graph is real movement (every cell it reaches, preciseReach reaches too)
//   targets   every routine target / zone / patrol path resolves to cells real movement reaches
//   budget    headcounts per period / zone (NPC_BUDGETS) and, while simulating, per camera view
//   simulate  every period for a fixed time with several seeds: nobody stuck, nobody inside a
//             building / blocking prop / water, no functional door blocked, no crowd on the spawn
// plus per-period headcounts, distance walked, congestion, cost, and a heatmap PNG.
import { NPC_BUDGETS, doorCell, isFunctionalKind, type Period, type PortLayout, type RoutineStep } from '../../src/port/layout.ts';
import { populationSummary } from '../../src/port/analyze.ts';
import { DEFAULT_VIEW_CELLS } from '../../src/port/camera.ts';
import { PERIODS } from '../../src/port/styles.ts';
import { preciseReach } from '../../src/port/walk.ts';
import { defaultSpawnerRoutine } from '../../src/npc/archetypes.ts';
import { navGraph, navOnlyCells } from '../../src/npc/nav.ts';
import { NpcSim, SIM_TICK, type HeroInput } from '../../src/npc/sim.ts';
import { targetCells, zoneCells, zonePatrol } from '../../src/npc/targets.ts';
import { lanternStands, lanternsInZone, resolveSpots, spotsFor, talkSlots } from '../../src/npc/spots.ts';
import { TALK } from '../../src/npc/sim.ts';

const TALK_NEVER_RADIUS = TALK.joinRadius;
import type { NavGraph } from '../../src/npc/nav.ts';

/** Defaults of one npc:check run (CLI and simulate_npcs alike). */
export const NPC_CHECK_DEFAULTS = { seeds: [1, 2], seconds: 90 } as const;
/** The acceptance run (definition of done for a port's people): six seeds x 90 s per period. */
export const NPC_CHECK_ACCEPTANCE = { seeds: [1, 2, 3, 4, 5, 6], seconds: 90 } as const;

/** Limits of the simulation check. */
export const NPC_CHECK_LIMITS = {
  /** an agent walking without progress for longer than this (s) fails */
  stuckSeconds: 5,
  /** a functional door cell occupied (not passed through) continuously longer than this (s) fails */
  doorSeconds: 2,
  /** this many agents within SPAWN_RADIUS of the spawn for longer than spawnSeconds fails */
  spawnCrowd: 3,
  spawnRadius: 2,
  spawnSeconds: 3,
  /** the default gameplay camera view in cells (src/port/camera.ts) */
  view: { w: DEFAULT_VIEW_CELLS.across, d: DEFAULT_VIEW_CELLS.deep },
} as const;

export type NpcCheckKey =
  | 'npc-nav-not-real'
  | 'npc-target-unreachable'
  | 'npc-zone-unreachable'
  | 'npc-budget'
  | 'npc-stuck'
  | 'npc-illegal-position'
  | 'npc-door-blocked'
  | 'npc-spawn-crowd'
  // phase N4: spots, talk groups, lamplighters
  | 'npc-spot-unreachable'
  | 'npc-spot-double-booked'
  | 'npc-talk-never'
  | 'npc-talk-doorway'
  | 'npc-lantern-unreachable';

/** Activities counted per period (average agents present doing each). */
export const ACTIVITIES = ['work', 'talk', 'sit', 'carry', 'patrol', 'lamps', 'wander', 'other'] as const;
export type Activity = (typeof ACTIVITIES)[number];
const ACTIVITY_ZH: Record<Activity, string> = { work: '干活', talk: '聊天', sit: '坐', carry: '搬运', patrol: '巡逻', lamps: '点灯', wander: '闲逛', other: '其他' };
/** A talker present this long in a period without ever joining a conversation fails (npc-talk-never). */
export const TALK_NEVER_SECONDS = 60;

export interface NpcFinding {
  key: NpcCheckKey;
  text: string;
}

export type Status = 'pass' | 'fail';
export interface NpcCheckStep {
  name: 'npc-def' | 'nav' | 'targets' | 'budget' | 'simulate';
  status: Status;
  /** Chinese (what the owner reads in the designer and the CLI) */
  detail: string;
  /** English (agents: --en / simulate_npcs {lang: "en"}; always in the JSON report) */
  en: string;
}
/** zh names of the steps. */
export const NPC_STEP_ZH: Readonly<Record<string, string>> = { 'npc-def': '原型文件', nav: '行走网格', targets: '日程目标都走得到', budget: '人数预算', simulate: '模拟走动' };

export interface PeriodStats {
  /** present agents at the end of the period (steady state) */
  headcount: number;
  /** most agents present at any moment (includes leavers walking out) */
  maxPresent: number;
  /** most agents inside one default camera view at any sample */
  maxInView: number;
  /** total distance walked (units, summed over seeds) */
  walked: number;
  /** longest no-progress stretch of any agent (s) */
  worstStall: number;
  teleports: number;
  /** longest continuous occupation of a functional door cell (s) */
  worstDoor: number;
  /** average agents present doing each activity (by routine verb; summed over seeds / seeds) */
  mix: Record<Activity, number>;
  /** of those talking: average in a formed conversation; of those working / sitting: average at their spot */
  talking: number;
  atSpot: number;
  /** managed lanterns lit at the end of the period (seed average) / managed lanterns (0 = no lamplighter) */
  lampsLit: number;
  lamps: number;
}

export interface NpcCheckReport {
  id: string;
  pass: boolean;
  steps: NpcCheckStep[];
  findings: NpcFinding[];
  seeds: number[];
  /** periods simulated, in order */
  simulated: Period[];
  secondsPerPeriod: number;
  agents: number;
  periods: Record<Period, PeriodStats>;
  /** cells with the most agents at once, then the most agent-seconds */
  congestion: { x: number; z: number; maxAgents: number; agentSeconds: number }[];
  cost: { navMs: number; preciseMs: number; simulatedSeconds: number; simMs: number; msPerSimSecond: number; ticks: number; msPerTick: number; avgPresent: number; lodMsPerSimSecond?: number };
  /** PNG bytes (only when a heatmapWriter is given: ./check.ts passes the node writer) */
  heatmap?: Uint8Array;
}

export interface NpcCheckOptions {
  seeds?: number[];
  /** simulated seconds per period (default 90) */
  seconds?: number;
  /** also measure the cost with a hero walking the quay (LOD on) */
  measureLod?: boolean;
  heatmap?: boolean;
  /** renders the heatmap PNG (node: ./heatmap.ts via ./check.ts); without one no heatmap is made */
  heatmapWriter?: (L: PortLayout, nav: NavGraph, heat: Float64Array) => Uint8Array;
  /** simulate only these periods (in this order; default all four). The first starts instantly. */
  periods?: Period[];
}

const now = () => performance.now();

/** Every routine a layout's agents can run: [where, steps]. */
function routines(L: PortLayout): [string, readonly RoutineStep[]][] {
  const out: [string, readonly RoutineStep[]][] = [];
  for (const n of L.npcs) if (n.routine) out.push([`npc ${n.id}`, n.routine]);
  for (const sp of L.population) {
    if (sp.routineOverride) out.push([`spawner ${sp.id}`, sp.routineOverride]);
    else for (const a of Array.isArray(sp.archetype) ? sp.archetype : [sp.archetype]) out.push([`spawner ${sp.id} (${a} default)`, defaultSpawnerRoutine(a, sp.zone)]);
  }
  return out;
}

export function checkNpcs(id: string, L: PortLayout, opts: NpcCheckOptions = {}): NpcCheckReport {
  const seeds = opts.seeds ?? [1, 2];
  const seconds = opts.seconds ?? 90;
  const perList: Period[] = opts.periods?.length ? opts.periods : PERIODS.map((p) => p.id);
  const lim = NPC_CHECK_LIMITS;
  const findings: NpcFinding[] = [];
  const steps: NpcCheckStep[] = [];
  const add = (key: NpcCheckKey, text: string) => findings.push({ key, text });
  const W = L.width;
  const cx = (i: number) => i % W;
  const cz = (i: number) => (i - (i % W)) / W;

  // ---- nav
  const nav = navGraph(L);
  const t0 = now();
  const pr = preciseReach(L);
  const preciseMs = now() - t0;
  const navOnly = navOnlyCells(nav, pr.cells);
  let navReach = 0;
  let precise = 0;
  for (let i = 0; i < nav.reach.length; i++) {
    navReach += nav.reach[i];
    precise += pr.cells[i];
  }
  for (const i of navOnly.slice(0, 5)) add('npc-nav-not-real', `cell ${cx(i)},${cz(i)}: the NPC graph reaches it, real movement does not`);
  steps.push({ name: 'nav', status: navOnly.length ? 'fail' : 'pass', detail: `NPC 行走网格 ${navReach} 格，真实移动走得到 ${precise} 格${navOnly.length ? `；${navOnly.length} 格只在网格上` : ''}（${precise - navReach} 格只能偏离格心走到）（网格 ${Math.round(nav.ms)} 毫秒，精确 ${Math.round(preciseMs)} 毫秒）`, en: `${navReach} cells on the NPC graph, ${precise} by real movement${navOnly.length ? `; ${navOnly.length} graph-only` : ''} (${precise - navReach} only by off-centre real moves) (${Math.round(nav.ms)} ms graph, ${Math.round(preciseMs)} ms precise)` });

  // ---- targets
  const nT = findings.length;
  for (const sp of L.population) if (!zoneCells(L, nav, sp.zone).length) add('npc-zone-unreachable', `spawner ${sp.id}: zone ${sp.zone} has no cell an NPC can reach and stand on`);
  for (const [where, rs] of routines(L))
    rs.forEach((s, i) => {
      const w = `${where} step ${i} (${s.when} ${s.do})`;
      for (const k of ['target', 'at', 'from', 'to'] as const) {
        const t = s[k];
        if (t && !targetCells(L, nav, t, k === 'target' && s.then === 'enter' ? 'enter' : 'stand').length) add('npc-target-unreachable', `${w}: ${k} ${t} cannot be reached by real movement from the spawn`);
      }
      if ((s.do === 'wander' || s.do === 'patrol') && s.zone && !zoneCells(L, nav, s.zone).length) add('npc-zone-unreachable', `${w}: zone ${s.zone} has no reachable cell`);
      if (s.do === 'patrol' && s.zone && zonePatrol(L, nav, s.zone).length < 2) add('npc-target-unreachable', `${w}: zone ${s.zone} gives fewer than 2 patrol points`);
      if (s.path)
        for (const [x, z] of s.path) if (!nav.reach[z * W + x]) add('npc-target-unreachable', `${w}: patrol point ${x},${z} cannot be reached by real movement`);
    });
  for (const n of L.npcs) if (!nav.reach[Math.floor(n.z) * W + Math.floor(n.x)]) add('npc-target-unreachable', `npc ${n.id}: its cell ${n.x},${n.z} cannot be reached by real movement`);
  staticN4(L, nav, add);
  steps.push({ name: 'targets', status: findings.length > nT ? 'fail' : 'pass', detail: findings.length > nT ? `${findings.length - nT} 个目标走不到或活动点有问题` : `${routines(L).length} 条日程，目标都走得到${L.spots.length ? `；${L.spots.length} 个活动点都可用` : ''}`, en: findings.length > nT ? `${findings.length - nT} unreachable target(s) / spot problem(s)` : `${routines(L).length} routine(s), all targets reachable${L.spots.length ? `; ${L.spots.length} spot(s) usable` : ''}` });

  // ---- budget (static part)
  const nB = findings.length;
  const pop = populationSummary(L);
  for (const p of PERIODS) {
    if (pop.byPeriod[p.id] > NPC_BUDGETS.perPort) add('npc-budget', `${pop.byPeriod[p.id]} NPCs at ${p.id} (budget ${NPC_BUDGETS.perPort} per port)`);
    for (const [z, c] of Object.entries(pop.byZone)) if (c[p.id] > NPC_BUDGETS.perZone) add('npc-budget', `zone ${z}: ${c[p.id]} NPCs at ${p.id} (budget ${NPC_BUDGETS.perZone} per zone)`);
  }

  // ---- simulate
  const zeroMix = () => Object.fromEntries(ACTIVITIES.map((a) => [a, 0])) as Record<Activity, number>;
  const periods = Object.fromEntries(PERIODS.map((p) => [p.id, { headcount: 0, maxPresent: 0, maxInView: 0, walked: 0, worstStall: 0, teleports: 0, worstDoor: 0, mix: zeroMix(), talking: 0, atSpot: 0, lampsLit: 0, lamps: 0 } satisfies PeriodStats])) as Record<Period, PeriodStats>;
  const anyDoor = new Set<number>();
  for (const b of L.buildings) {
    const d = doorCell(b);
    anyDoor.add(d.z * W + d.x);
  }
  const n4Seen = new Set<string>();
  const heat = new Float64Array(W * L.depth);
  const cellMax = new Uint16Array(W * L.depth);
  const cellSec = new Float64Array(W * L.depth);
  const doors = new Map<number, string>();
  for (const b of L.buildings)
    if (isFunctionalKind(b.kind)) {
      const d = doorCell(b);
      if (d.x >= 0 && d.z >= 0 && d.x < W && d.z < L.depth) doors.set(d.z * W + d.x, b.id);
    }
  const stuckSeen = new Set<string>();
  const illegalSeen = new Set<string>();
  const doorSeen = new Set<string>();
  let simMs = 0;
  let ticks = 0;
  let presentSum = 0;
  let agentsN = 0;
  const count = new Uint16Array(W * L.depth);
  for (const seed of seeds) {
    const sim = NpcSim.create(L, { seed, period: perList[0] });
    agentsN = sim.agents.length;
    for (let pi = 0; pi < perList.length; pi++) {
      const per = perList[pi];
      const ps = periods[per];
      if (pi > 0) sim.setPeriod(per);
      const walked0 = sim.diagnostics().reduce((s, d) => s + d.walked, 0);
      const doorRun = new Map<number, number>();
      let spawnRun = 0;
      const talkTime = new Map<string, number>();
      const talked = new Set<string>();
      const nTicks = Math.round(seconds / SIM_TICK);
      for (let k = 0; k < nTicks; k++) {
        const a0 = now();
        sim.step(SIM_TICK);
        simMs += now() - a0;
        ticks++;
        const views = sim.agents;
        const diag = sim.diagnostics();
        count.fill(0);
        let present = 0;
        let nearSpawn = 0;
        const occupied = new Set<number>();
        views.forEach((v, j) => {
          if (!v.present) return;
          present++;
          const c = Math.floor(v.z) * W + Math.floor(v.x);
          count[c]++;
          cellSec[c] += SIM_TICK;
          if (v.moving) heat[c] += SIM_TICK;
          if (nav.walk.heightAt(v.x, v.z) === null && !illegalSeen.has(v.id)) {
            illegalSeen.add(v.id);
            add('npc-illegal-position', `${v.id} at ${v.x.toFixed(2)},${v.z.toFixed(2)} (${per}, seed ${seed}, t ${sim.time.toFixed(1)}s) stands in a building, a blocking prop or water`);
          }
          if (doors.has(c) && diag[j].passDoor !== c) occupied.add(c);
          if (Math.hypot(v.x - L.spawn.x, v.z - L.spawn.z) < lim.spawnRadius) nearSpawn++;
          const st = diag[j].stalled;
          if (st > ps.worstStall) ps.worstStall = st;
          if (st > lim.stuckSeconds && !stuckSeen.has(v.id)) {
            stuckSeen.add(v.id);
            add('npc-stuck', `${v.id} (${v.archetype}, ${v.verb}) made no progress for ${lim.stuckSeconds}s at ${v.x.toFixed(1)},${v.z.toFixed(1)} (${per}, seed ${seed}, t ${sim.time.toFixed(1)}s)`);
          }
        });
        for (const [c, n] of count.entries()) if (n > cellMax[c]) cellMax[c] = n;
        // phase N4: activity mix, spots held once, conversations
        const held = new Map<string, string>();
        for (const v of views) {
          if (!v.present) continue;
          const act: Activity = v.verb === 'work' || v.verb === 'talk' || v.verb === 'sit' || v.verb === 'carry' || v.verb === 'patrol' || v.verb === 'wander' ? v.verb : v.verb === 'lightLanterns' ? 'lamps' : 'other';
          ps.mix[act] += 1 / (seeds.length * nTicks);
          if ((v.action === 'work' || v.action === 'sit') && v.spot) {
            ps.atSpot += 1 / (seeds.length * nTicks);
            const other = held.get(v.spot);
            if (other && !n4Seen.has(`dbl|${v.spot}`)) {
              n4Seen.add(`dbl|${v.spot}`);
              add('npc-spot-double-booked', `spot ${v.spot} is held by ${other} and ${v.id} at once (${per}, seed ${seed}, t ${sim.time.toFixed(1)}s)`);
            }
            held.set(v.spot, v.id);
          }
          if (v.verb === 'talk') {
            talkTime.set(v.id, (talkTime.get(v.id) ?? 0) + SIM_TICK);
            if (v.talkingTo?.length) {
              talked.add(v.id);
              ps.talking += 1 / (seeds.length * nTicks);
              const c = Math.floor(v.z) * W + Math.floor(v.x);
              if (anyDoor.has(c) && !n4Seen.has(`door|${v.id}`)) {
                n4Seen.add(`door|${v.id}`);
                add('npc-talk-doorway', `${v.id} talks standing in a doorway at ${cx(c)},${cz(c)} (${per}, seed ${seed})`);
              }
            }
          }
        }
        presentSum += present;
        ps.maxPresent = Math.max(ps.maxPresent, present);
        for (const [c, id2] of doors) {
          const run = occupied.has(c) ? (doorRun.get(c) ?? 0) + SIM_TICK : 0;
          doorRun.set(c, run);
          if (run > ps.worstDoor) ps.worstDoor = run;
          if (run > lim.doorSeconds && !doorSeen.has(`${c}`)) {
            doorSeen.add(`${c}`);
            add('npc-door-blocked', `the door of ${id2} (${cx(c)},${cz(c)}) was occupied for more than ${lim.doorSeconds}s (${per}, seed ${seed}, t ${sim.time.toFixed(1)}s)`);
          }
        }
        spawnRun = nearSpawn >= lim.spawnCrowd ? spawnRun + SIM_TICK : 0;
        if (spawnRun > lim.spawnSeconds && !findings.some((f) => f.key === 'npc-spawn-crowd')) add('npc-spawn-crowd', `${nearSpawn} NPCs within ${lim.spawnRadius} of the spawn for more than ${lim.spawnSeconds}s (${per}, seed ${seed})`);
        if (k % 20 === 0) ps.maxInView = Math.max(ps.maxInView, maxWindow(count, W, L.depth, lim.view.w, lim.view.d));
        if (k === nTicks - 1) ps.headcount = Math.max(ps.headcount, present);
      }
      for (const e of sim.drainEvents()) if (e.type === 'teleport') ps.teleports++;
      for (const [aid, tt] of talkTime)
        if (tt >= TALK_NEVER_SECONDS && !talked.has(aid) && !n4Seen.has(`never|${aid}`)) {
          n4Seen.add(`never|${aid}`);
          add('npc-talk-never', `${aid} spent ${Math.round(tt)}s of ${per} (seed ${seed}) on a talk step without ever meeting anyone (a lone talker at a spot, or no partner within ${TALK_NEVER_RADIUS} cells in its zone)`);
        }
      const lamps = sim.lanterns();
      ps.lamps = lamps.length;
      ps.lampsLit += lamps.filter((l) => l.lit).length / seeds.length;
      ps.walked += sim.diagnostics().reduce((s, d) => s + d.walked, 0) - walked0;
    }
  }
  for (const p of PERIODS) if (periods[p.id].maxInView > NPC_BUDGETS.perView) add('npc-budget', `${periods[p.id].maxInView} NPCs inside one ${lim.view.w}x${lim.view.d} camera view at ${p.id} (budget ${NPC_BUDGETS.perView})`);
  steps.push({ name: 'budget', status: findings.slice(nB).some((f) => f.key === 'npc-budget') ? 'fail' : 'pass', detail: PERIODS.map((p) => `${p.label} ${pop.byPeriod[p.id]} 人（一个镜头内最多 ${periods[p.id].maxInView}）`).join('，') + `——预算：全港 ${NPC_BUDGETS.perPort}、每区 ${NPC_BUDGETS.perZone}、一个镜头 ${NPC_BUDGETS.perView}`, en: PERIODS.map((p) => `${p.id} ${pop.byPeriod[p.id]} (view max ${periods[p.id].maxInView})`).join(', ') + ` — budget ${NPC_BUDGETS.perPort}/port, ${NPC_BUDGETS.perZone}/zone, ${NPC_BUDGETS.perView}/view` });
  const simKeys: NpcCheckKey[] = ['npc-stuck', 'npc-illegal-position', 'npc-door-blocked', 'npc-spawn-crowd', 'npc-talk-never', 'npc-talk-doorway'];
  if (findings.some((f) => f.key === 'npc-spot-double-booked' && / at once /.test(f.text))) simKeys.push('npc-spot-double-booked');
  const simBad = findings.filter((f) => simKeys.includes(f.key));
  steps.push({
    name: 'simulate',
    status: simBad.length ? 'fail' : 'pass',
    detail: `${seeds.length} 个种子 × ${perList.length === PERIODS.length ? `${PERIODS.length} 个时段` : perList.join('+')} × ${seconds} 秒，${agentsN} 人：${simBad.length ? `${simBad.length} 个问题` : '没有人卡住、站进墙里、堵门或挤在出生点'}；最长停滞 ${Math.max(...PERIODS.map((p) => periods[p.id].worstStall)).toFixed(1)} 秒，最长占门 ${Math.max(...PERIODS.map((p) => periods[p.id].worstDoor)).toFixed(1)} 秒，瞬移 ${PERIODS.reduce((s, p) => s + periods[p.id].teleports, 0)} 次`,
    en: `${seeds.length} seed(s) x ${perList.length === PERIODS.length ? `${PERIODS.length} periods` : perList.join('+')} x ${seconds}s, ${agentsN} agents: ${simBad.length ? `${simBad.length} problem(s)` : 'nobody stuck, inside walls, on a door or crowding the spawn'}; worst stall ${Math.max(...PERIODS.map((p) => periods[p.id].worstStall)).toFixed(1)}s, worst door ${Math.max(...PERIODS.map((p) => periods[p.id].worstDoor)).toFixed(1)}s, teleports ${PERIODS.reduce((s, p) => s + periods[p.id].teleports, 0)}`,
  });

  const congestion = [...cellMax.keys()]
    .filter((c) => cellMax[c] > 1)
    .sort((a, b) => cellMax[b] - cellMax[a] || cellSec[b] - cellSec[a])
    .slice(0, 8)
    .map((c) => ({ x: cx(c), z: cz(c), maxAgents: cellMax[c], agentSeconds: Math.round(cellSec[c]) }));

  const simulatedSeconds = seeds.length * perList.length * seconds;
  const cost: NpcCheckReport['cost'] = {
    navMs: Math.round(nav.ms * 10) / 10,
    preciseMs: Math.round(preciseMs),
    simulatedSeconds,
    simMs: Math.round(simMs),
    msPerSimSecond: Math.round((simMs / simulatedSeconds) * 100) / 100,
    ticks,
    msPerTick: Math.round((simMs / Math.max(1, ticks)) * 1000) / 1000,
    avgPresent: Math.round(presentSum / Math.max(1, ticks)),
  };
  if (opts.measureLod) cost.lodMsPerSimSecond = measureLod(L, seeds[0]);

  const report: NpcCheckReport = {
    id,
    pass: steps.every((s) => s.status === 'pass'),
    steps,
    findings,
    seeds,
    simulated: perList,
    secondsPerPeriod: seconds,
    agents: agentsN,
    periods,
    congestion,
    cost,
  };
  if (opts.heatmap !== false && opts.heatmapWriter) report.heatmap = opts.heatmapWriter(L, nav, heat);
  return report;
}

/** Most agents in any w x d window (prefix sums over the per-cell counts). */
function maxWindow(count: Uint16Array, W: number, D: number, w: number, d: number): number {
  const S = new Int32Array((W + 1) * (D + 1));
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) S[(z + 1) * (W + 1) + x + 1] = count[z * W + x] + S[z * (W + 1) + x + 1] + S[(z + 1) * (W + 1) + x] - S[z * (W + 1) + x];
  let best = 0;
  const ww = Math.min(w, W);
  const dd = Math.min(d, D);
  for (let z = 0; z + dd <= D; z++)
    for (let x = 0; x + ww <= W; x++) {
      const v = S[(z + dd) * (W + 1) + x + ww] - S[z * (W + 1) + x + ww] - S[(z + dd) * (W + 1) + x] + S[z * (W + 1) + x];
      if (v > best) best = v;
    }
  return best;
}

/** Cost with LOD on: a hero standing at the spawn, one simulated day period of 60 s. */
function measureLod(L: PortLayout, seed: number): number {
  const sim = NpcSim.create(L, { seed, period: 'day' });
  const hero: HeroInput = { x: L.spawn.x, z: L.spawn.z };
  const t0 = now();
  for (let k = 0; k < 60 / SIM_TICK; k++) sim.step(SIM_TICK, hero);
  return Math.round(((now() - t0) / 60) * 100) / 100;
}

const MARK: Record<Status, string> = { pass: 'PASS', fail: 'FAIL' };

/** "work 4 (at spot 4) · talk 6 (in conversation 4) · sit 2 · carry 9 · wander 31 · other 3 · lamps lit 12/14": the activity mix of a period. */
export function activityLine(s: PeriodStats, lang: 'zh' | 'en' = 'en'): string {
  const r = (v: number) => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
  const name = (a: Activity) => (lang === 'zh' ? ACTIVITY_ZH[a] : a);
  const total = ACTIVITIES.reduce((t, a) => t + s.mix[a], 0);
  const busy = s.mix.work + s.mix.talk + s.mix.sit + s.mix.carry + s.mix.lamps;
  const parts = ACTIVITIES.filter((a) => s.mix[a] > 0.05).map((a) => `${name(a)} ${r(s.mix[a])}${a === 'talk' ? (lang === 'zh' ? `（在聊 ${r(s.talking)}）` : ` (in conversation ${r(s.talking)})`) : ''}`);
  if (s.lamps) parts.push(lang === 'zh' ? `路灯亮 ${r(s.lampsLit)}/${s.lamps}` : `lamps lit ${r(s.lampsLit)}/${s.lamps}`);
  const share = total ? Math.round((busy / total) * 100) : 0;
  return `${parts.join(' · ') || '-'}${total ? (lang === 'zh' ? `  —— 有事做 ${share}%` : `  — busy ${share}%`) : ''}`;
}

/** Static checks of the phase-N4 features: spots usable, spots booked once, lamplighter rounds reachable. */
function staticN4(L: PortLayout, nav: NavGraph, add: (k: NpcCheckKey, t: string) => void): void {
  const W = L.width;
  const spots = resolveSpots(L, nav);
  const byId = new Map(spots.map((q) => [q.id, q]));
  for (const s of L.spots) {
    const q = byId.get(s.id);
    if (!q) add('npc-spot-unreachable', `spot ${s.id} cannot be placed on free ground`);
    else if (!q.reach) add('npc-spot-unreachable', `spot ${s.id} at ${q.x - 0.5},${q.z - 0.5} cannot be reached by real movement from the spawn`);
    else if (s.kind === 'talk' && talkSlots(L, nav, q.cell).length < 2) add('npc-spot-unreachable', `talk spot ${s.id} at ${q.x - 0.5},${q.z - 0.5} has room for ${talkSlots(L, nav, q.cell).length} talker(s): it needs free cells on two of its west, east and south sides`);
  }
  // who holds which spot when (fixed NPCs with an at step): one per spot and period
  for (const p of PERIODS) {
    const holder = new Map<string, string>();
    for (const n of L.npcs) {
      const st = n.routine?.find((x) => x.when === p.id) ?? n.routine?.find((x) => x.when === '*');
      if (!st || (st.do !== 'work' && st.do !== 'sit') || !st.at?.startsWith('spot:')) continue;
      const id = st.at.slice(5);
      const other = holder.get(id);
      if (other) add('npc-spot-double-booked', `spot ${id} is booked by both ${other} and ${n.id} at ${p.id}`);
      holder.set(id, n.id);
    }
  }
  for (const [where, rs] of routines(L))
    rs.forEach((st, i) => {
      const w = `${where} step ${i} (${st.when} ${st.do})`;
      if ((st.do === 'work' || st.do === 'sit') && st.zone && !spotsFor(L, spots, st.do, st.zone, W).length) add('npc-spot-unreachable', `${w}: zone ${st.zone} has no reachable ${st.do} spot (${st.do === 'work' ? 'work / sell / load / fetch-water / guard / look-out / pray' : 'sit'})`);
      if (st.do === 'lightLanterns' && st.zone) {
        const ls = lanternsInZone(L, st.zone);
        if (!ls.length) add('npc-lantern-unreachable', `${w}: zone ${st.zone} has no lantern`);
        for (const li of ls) if (!lanternStands(L, nav, li).length) add('npc-lantern-unreachable', `${w}: the lantern at ${L.props[li].x},${L.props[li].z}${L.props[li].id ? ` (${L.props[li].id})` : ''} has no reachable cell beside it`);
      }
    });
}

/** Text report; `lang` picks the step-detail language ('zh' default; 'en' for agents). Findings stay English (keyed: UIs translate the keys). */
export function summarize(r: NpcCheckReport, maxFindings = 12, lang: 'zh' | 'en' = 'zh'): string {
  const out = [`npc:check ${r.id}: ${r.pass ? 'PASS' : 'FAIL'}`];
  for (const s of r.steps) out.push(`  ${MARK[s.status]} ${s.name.padEnd(9)} ${lang === 'zh' ? `${NPC_STEP_ZH[s.name] ?? ''}：${s.detail}` : s.en}`);
  for (const f of r.findings.slice(0, maxFindings)) out.push(`    - [${f.key}] ${f.text}`);
  if (r.findings.length > maxFindings) out.push(`    … +${r.findings.length - maxFindings} more (see the JSON report)`);
  out.push('  per period (steady headcount / max present / max in one view / walked / worst stall / worst door):');
  for (const p of PERIODS) {
    const s = r.periods[p.id];
    if (!r.simulated.includes(p.id)) {
      out.push(`    ${p.id.padEnd(5)} (not simulated)`);
      continue;
    }
    out.push(`    ${p.id.padEnd(5)} ${String(s.headcount).padStart(4)} / ${String(s.maxPresent).padStart(4)} / ${String(s.maxInView).padStart(3)} / ${Math.round(s.walked).toString().padStart(6)}u / ${s.worstStall.toFixed(1)}s / ${s.worstDoor.toFixed(1)}s${s.teleports ? ` / ${s.teleports} teleport(s)` : ''}`);
  }
  out.push(lang === 'zh' ? '  各时段在做什么（平均人数）：' : '  what they do, per period (average agents present):');
  for (const p of PERIODS) {
    if (!r.simulated.includes(p.id)) continue;
    out.push(`    ${p.id.padEnd(5)} ${activityLine(r.periods[p.id], lang)}`);
  }
  if (r.congestion.length) out.push(`  busiest cells: ${r.congestion.map((c) => `${c.x},${c.z} (${c.maxAgents} at once, ${c.agentSeconds} agent-s)`).join('; ')}`);
  const c = r.cost;
  out.push(`  cost: ${c.msPerSimSecond} ms per simulated second (${c.msPerTick} ms per ${SIM_TICK}s tick, ~${c.avgPresent} agents present)${c.lodMsPerSimSecond !== undefined ? `, ${c.lodMsPerSimSecond} ms/s with LOD (hero at the spawn)` : ''}; graph ${c.navMs} ms, precise reach ${c.preciseMs} ms`);
  return out.join('\n');
}
