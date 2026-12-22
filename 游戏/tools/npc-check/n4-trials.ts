// Phase N4 trials: Lisbon and Ceuta with activity spots and the new verbs, built IN MEMORY (the port
// files are never written). Each port gets an ops file the lead can apply after review:
//   node tools/npc-check/n4-trials.ts [outDir] [--seconds 90] [--seeds 1,2]
// writes <outDir>/<port>-n4-ops.json ({"ops": [...]}, for apply_ops / `cli.ts apply_ops --ops-file`),
// and prints the npc:check of each port before and after (with the per-period activity mix).
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PortLayout, RoutineStep } from '../../src/port/layout.ts';
import { applyOps, type PortOp } from '../../src/port/ops.ts';
import { syncNpcRegistry, syncPropRegistry } from '../contentFiles.ts';
import { readPort } from '../portFiles.ts';
import { activityLine, checkNpcs, summarize } from './check.ts';

const spot = (id: string, kind: string, label: string, where: object, facing?: string): PortOp => ({ op: 'addSpot', spot: { id, kind, label, ...where, ...(facing ? { facing } : {}) } as never });
const beside = (x: number, z: number, side = 'north') => ({ prop: { at: [x, z], side } });
const cell = (x: number, z: number) => ({ x, z });
const routine = (r: RoutineStep[]) => r;

/** Lisbon: stall keepers on the Rossio and the Terreiro, gossips on the Rossio, sailors sitting on the quay edge, the lamplighter's round. */
export function lisbonN4Ops(): PortOp[] {
  return [
    // stall keepers behind the stalls (north side, facing the stall and the passers-by)
    spot('rossio-banca-1', 'sell', '罗西奥摊位一', beside(34, 12)),
    spot('rossio-banca-2', 'sell', '罗西奥摊位二', beside(36, 12)),
    spot('rossio-banca-3', 'sell', '罗西奥摊位三', beside(38, 12)),
    spot('rossio-banca-4', 'sell', '罗西奥摊位四', beside(34, 16)),
    spot('terreiro-banca-1', 'sell', '宫前广场摊位一', beside(40, 73)),
    spot('terreiro-banca-2', 'sell', '宫前广场摊位二', beside(44, 73)),
    spot('terreiro-banca-3', 'sell', '宫前广场摊位三', beside(57, 73)),
    spot('terreiro-banca-4', 'sell', '宫前广场摊位四', beside(61, 73)),
    // two places on the Rossio where people stop to talk
    spot('rossio-conversa-1', 'talk', '罗西奥喷泉边', cell(44, 17)),
    spot('rossio-conversa-2', 'talk', '罗西奥东头', cell(50, 15)),
    // the quay edge between the bollards: sailors sit facing the river
    ...[30, 34, 36, 40, 42, 60, 66, 72].map((x, i) => spot(`cais-assento-${i + 1}`, 'sit', `码头石沿${i + 1}`, cell(x, 85), 'down')),
    // crowds: vendors at the stalls, gossips on the Rossio (the plain crowd a little smaller), sailors sit by day
    { op: 'addPopulation', population: { id: 'rossio-vendedores', archetype: 'vendor', zone: 'rossio', count: { dawn: 2, day: 4, dusk: 2, night: 0 }, seed: 11, routineOverride: routine([{ when: '*', do: 'work', zone: 'rossio' }]) } },
    { op: 'addPopulation', population: { id: 'terreiro-vendedores', archetype: 'vendor', zone: 'terreiro', count: { dawn: 1, day: 4, dusk: 2, night: 0 }, seed: 12, routineOverride: routine([{ when: '*', do: 'work', zone: 'terreiro' }]) } },
    { op: 'addPopulation', population: { id: 'rossio-conversas', archetype: ['townswoman', 'townsman'], zone: 'rossio', count: { dawn: 0, day: 6, dusk: 4, night: 0 }, seed: 13, routineOverride: routine([{ when: '*', do: 'talk', zone: 'rossio', pause: [8, 18] }]) } },
    { op: 'updatePopulation', id: 'rossio-crowd', patch: { count: { dawn: 4, day: 10, dusk: 6, night: 0 } } },
    {
      op: 'updatePopulation',
      id: 'quay-sailors',
      patch: {
        routineOverride: routine([
          { when: 'dusk', do: 'goto', target: 'door:taberna-do-cais', then: 'enter' },
          { when: 'day', do: 'sit', zone: 'ribeira-quay', pause: [20, 45] },
          { when: '*', do: 'wander', zone: 'ribeira-quay', pause: [3, 10] },
        ]),
      },
    },
    // the lamplighter's rounds along the quay
    { op: 'updateNpc', id: 'lamplighter-1', patch: { routine: routine([{ when: 'dusk', do: 'lightLanterns', zone: 'ribeira-quay' }, { when: 'dawn', do: 'lightLanterns', zone: 'ribeira-quay' }, { when: '*', do: 'absent' }]) } },
  ];
}

/** Ceuta: suq stall keepers, a talk corner on the Praça with the beata, sailors sitting on the east quay, the sergeant on guard, the lamplighter's round. */
export function ceutaN4Ops(): PortOp[] {
  return [
    spot('suq-banca-1', 'sell', '集市摊位一', beside(42, 30)),
    spot('suq-banca-2', 'sell', '集市摊位二', beside(44, 30)),
    spot('suq-banca-3', 'sell', '集市摊位三', beside(46, 30)),
    spot('adro-conversa', 'talk', '大广场一角', cell(16, 14)),
    spot('porta-quartel', 'guard', '兵营门岗', cell(10, 13), 'right'),
    ...[29, 31, 35, 37].map((x, i) => spot(`cais-leste-assento-${i + 1}`, 'sit', `东码头石沿${i + 1}`, cell(x, 41), 'down')),
    // the suq vendor keeps his stall; one more vendor and a pair of gossips in the suq
    { op: 'updateNpc', id: 'vendedor-suq', patch: { routine: routine([{ when: 'dawn', do: 'goto', target: 'door:suq' }, { when: 'day', do: 'work', at: 'spot:suq-banca-1' }, { when: 'dusk', do: 'wander', zone: 'suq', pause: [6, 15] }, { when: 'night', do: 'absent' }]) } },
    { op: 'addPopulation', population: { id: 'suq-vendedores', archetype: 'vendor', zone: 'suq', count: { dawn: 0, day: 2, dusk: 1, night: 0 }, seed: 21, routineOverride: routine([{ when: '*', do: 'work', zone: 'suq' }]) } },
    // the beata waits at the talk corner by day; the Praça crowd stops there to talk
    { op: 'updateNpc', id: 'beata-se', patch: { routine: routine([{ when: 'dawn', do: 'goto', target: 'door:se' }, { when: 'day', do: 'talk', at: 'spot:adro-conversa' }, { when: 'dusk', do: 'goto', target: 'door:se', then: 'enter' }, { when: 'night', do: 'absent' }]) } },
    { op: 'updatePopulation', id: 'praca-gente', patch: { routineOverride: routine([{ when: 'day', do: 'talk', zone: 'praca-grande', pause: [8, 16] }, { when: '*', do: 'wander', zone: 'praca-grande' }]) } },
    // the sergeant stands guard at the barracks gate by day
    { op: 'updateNpc', id: 'sargento-praca', patch: { routine: routine([{ when: 'day', do: 'work', at: 'spot:porta-quartel' }, { when: 'dusk', do: 'patrol', zone: 'praca-armas' }, { when: '*', do: 'absent' }]) } },
    // sailors sit on the east quay by day
    { op: 'updatePopulation', id: 'marinheiros', patch: { routineOverride: routine([{ when: 'day', do: 'sit', zone: 'cais-leste', pause: [20, 45] }, { when: '*', do: 'wander', zone: 'cais-leste' }]) } },
    // the lamplighter's rounds of the Praça
    { op: 'updateNpc', id: 'acendedor', patch: { routine: routine([{ when: 'dusk', do: 'lightLanterns', zone: 'praca-grande' }, { when: 'dawn', do: 'lightLanterns', zone: 'praca-grande' }, { when: '*', do: 'absent' }]) } },
  ];
}

export const N4_TRIALS: Record<string, () => PortOp[]> = { lisbon: lisbonN4Ops, ceuta: ceutaN4Ops };

export function n4Trial(id: string): { before: PortLayout; after: PortLayout; ops: PortOp[] } {
  const before = readPort(id).layout;
  const ops = N4_TRIALS[id]();
  return { before, after: applyOps(before, ops), ops };
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  syncPropRegistry();
  syncNpcRegistry();
  const args = process.argv.slice(2);
  const opt = (n: string) => {
    const i = args.indexOf(n);
    if (i < 0) return undefined;
    const v = args[i + 1];
    args.splice(i, 2);
    return v;
  };
  const seconds = Number(opt('--seconds') ?? 90);
  const seeds = (opt('--seeds') ?? '1,2').split(',').map(Number);
  const out = args[0] ?? join(tmpdir(), 'qimingxing-n4-trials');
  mkdirSync(out, { recursive: true });
  let ok = true;
  for (const id of Object.keys(N4_TRIALS)) {
    const { before, after, ops } = n4Trial(id);
    writeFileSync(join(out, `${id}-n4-ops.json`), JSON.stringify({ ops }, null, 1) + '\n');
    const rb = checkNpcs(id, before, { seeds, seconds, heatmap: false });
    const ra = checkNpcs(`${id}+n4`, after, { seeds, seconds, heatmap: false });
    console.log(`==== ${id}: ${ops.length} ops -> ${join(out, `${id}-n4-ops.json`)}`);
    console.log('activity mix BEFORE:');
    for (const p of ['dawn', 'day', 'dusk', 'night'] as const) console.log(`  ${p.padEnd(5)} ${activityLine(rb.periods[p])}`);
    console.log(summarize(ra, 30, 'en'));
    ok &&= ra.pass;
  }
  process.exitCode = ok ? 0 : 1;
}
