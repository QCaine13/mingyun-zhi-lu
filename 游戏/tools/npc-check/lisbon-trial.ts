// Trial: Lisbon with a working population, built IN MEMORY (the port file is never written).
//   node tools/npc-check/lisbon-trial.ts [outDir] [--seconds 90] [--seeds 1,2]
//   node tools/npc-check/lisbon-trial.ts --emit-ops <file.json>   (only write the ops: {"ops": [...]})
// The ops file is what apply_ops / `node tools/port-mcp/cli.ts apply_ops '{"id":"lisbon"}' --ops-file <file>`
// takes, for when the crowd should go into the real lisbon.json.
// Adds zones, crowd spawners and a few routine NPCs through applyOps (real building ids from
// lisbon.json), runs the NPC check on the result, and writes the heatmap, the report and the variant
// port text into outDir (default: the system temp dir). Used to tune the N1 simulation on a real town.
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { formatPort } from '../../src/port/format.ts';
import type { PortLayout } from '../../src/port/layout.ts';
import { applyOps, type PortOp } from '../../src/port/ops.ts';
import { readPort } from '../portFiles.ts';
import { checkNpcs, summarize } from './check.ts';

/** The trial's zones, spawners and routine NPCs (coordinates from the lisbon.json objects map). */
export function lisbonTrialOps(): PortOp[] {
  return [
    // ---- zones
    { op: 'addZone', zone: { id: 'ribeira-quay', label: '里贝拉码头', tags: ['quay', 'work'], rects: [{ x: 22, z: 80, w: 66, d: 6 }] } },
    { op: 'addZone', zone: { id: 'terreiro', label: '宫前广场', tags: ['plaza', 'market'], rects: [{ x: 38, z: 66, w: 26, d: 14 }] } },
    { op: 'addZone', zone: { id: 'rossio', label: '罗西奥广场', tags: ['plaza', 'market'], rects: [{ x: 30, z: 8, w: 27, d: 14 }] } },
    { op: 'addZone', zone: { id: 'rua-nova', label: '新街', tags: ['street', 'market'], rects: [{ x: 0, z: 50, w: 88, d: 9 }] } },
    { op: 'addZone', zone: { id: 'alfama', label: '阿尔法玛', tags: ['residential'], rects: [{ x: 88, z: 24, w: 40, d: 56 }] } },
    { op: 'addZone', zone: { id: 'castle-ward', label: '城堡内院', tags: ['military'], rects: [{ x: 97, z: 1, w: 24, d: 20 }] } },
    // ---- crowds
    {
      op: 'addPopulation',
      population: {
        id: 'quay-stevedores', archetype: 'stevedore', zone: 'ribeira-quay', count: { dawn: 3, day: 8, dusk: 3, night: 0 }, seed: 1,
        routineOverride: [
          { when: 'day', do: 'carry', from: 'door:armazem-cais-1', to: 'door:alfandega', item: 'crate' },
          { when: '*', do: 'wander', zone: 'ribeira-quay', pause: [1, 4] },
        ],
      },
    },
    {
      op: 'addPopulation',
      population: {
        id: 'sack-porters', archetype: 'stevedore', zone: 'ribeira-quay', count: { dawn: 0, day: 5, dusk: 2, night: 0 }, seed: 2,
        routineOverride: [{ when: '*', do: 'carry', from: 'door:armazem-cais-2', to: 'door:ribeira-velha', item: 'sack' }],
      },
    },
    {
      op: 'addPopulation',
      population: {
        id: 'quay-sailors', archetype: 'sailor', zone: 'ribeira-quay', count: { dawn: 2, day: 6, dusk: 8, night: 3 }, seed: 3,
        routineOverride: [
          { when: 'dusk', do: 'goto', target: 'door:taberna-do-cais', then: 'enter' },
          { when: '*', do: 'wander', zone: 'ribeira-quay', pause: [3, 10] },
        ],
      },
    },
    { op: 'addPopulation', population: { id: 'quay-gulls', archetype: 'gull', zone: 'ribeira-quay', count: { dawn: 3, day: 5, dusk: 3, night: 0 }, seed: 4 } },
    { op: 'addPopulation', population: { id: 'quay-dogs', archetype: 'dog', zone: 'ribeira-quay', count: { dawn: 1, day: 2, dusk: 2, night: 1 }, seed: 5 } },
    { op: 'addPopulation', population: { id: 'terreiro-crowd', archetype: ['merchant', 'townsman', 'townswoman'], zone: 'terreiro', count: { dawn: 3, day: 12, dusk: 6, night: 0 }, seed: 6 } },
    { op: 'addPopulation', population: { id: 'rossio-crowd', archetype: ['townsman', 'townswoman', 'child'], zone: 'rossio', count: { dawn: 4, day: 14, dusk: 8, night: 0 }, seed: 7 } },
    { op: 'addPopulation', population: { id: 'rossio-pigeons', archetype: 'pigeon', zone: 'rossio', count: { dawn: 4, day: 6, dusk: 2, night: 0 }, seed: 8 } },
    { op: 'addPopulation', population: { id: 'rua-nova-merchants', archetype: ['merchant', 'townsman'], zone: 'rua-nova', count: { dawn: 2, day: 8, dusk: 4, night: 0 }, seed: 9 } },
    { op: 'addPopulation', population: { id: 'alfama-folk', archetype: ['townswoman', 'child', 'water-carrier'], zone: 'alfama', count: { dawn: 3, day: 10, dusk: 6, night: 0 }, seed: 10 } },
    // ---- individuals with routines
    {
      op: 'addNpc',
      npc: {
        id: 'friar-1', x: 70, z: 11, archetype: 'friar', palette: 'olive',
        routine: [
          { when: 'dawn', do: 'goto', target: 'door:se' },
          { when: 'day', do: 'patrol', path: [[70, 11], [72, 33], [58, 52]], pause: [5, 12] },
          { when: 'dusk', do: 'goto', target: 'door:sao-domingos', then: 'enter' },
          { when: 'night', do: 'absent' },
        ],
      },
    },
    {
      op: 'addNpc',
      npc: {
        id: 'watch-castle', x: 108, z: 12, archetype: 'watchman', palette: 'plum',
        routine: [
          { when: 'night', do: 'patrol', zone: 'castle-ward' },
          { when: 'dusk', do: 'patrol', zone: 'castle-ward' },
          { when: '*', do: 'idle', at: 'door:castelo-sao-jorge', facing: 'down' },
        ],
      },
    },
    {
      op: 'addNpc',
      npc: {
        id: 'watch-quay', x: 70, z: 82, archetype: 'watchman', palette: 'teal',
        routine: [
          { when: 'night', do: 'patrol', zone: 'ribeira-quay' },
          { when: '*', do: 'absent' },
        ],
      },
    },
    {
      op: 'addNpc',
      npc: {
        id: 'lamplighter-1', x: 45, z: 81, archetype: 'lamplighter', palette: 'ochre',
        routine: [
          { when: 'dusk', do: 'patrol', zone: 'ribeira-quay', pause: [1, 2] },
          { when: 'dawn', do: 'patrol', zone: 'ribeira-quay', pause: [1, 2] },
          { when: '*', do: 'absent' },
        ],
      },
    },
  ];
}

export function lisbonTrial(): PortLayout {
  // the crowd was applied to src/content/ports/lisbon.json on 2026-11-21; once the port carries it,
  // the "trial" is the port itself (the ops below stay as the record of how it was built)
  const L = readPort('lisbon').layout;
  return L.zones.length || L.population.length ? L : applyOps(L, lisbonTrialOps());
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const args = process.argv.slice(2);
  const opt = (n: string) => {
    const i = args.indexOf(n);
    if (i < 0) return undefined;
    const v = args[i + 1];
    args.splice(i, 2);
    return v;
  };
  const emit = opt('--emit-ops');
  if (emit) {
    writeFileSync(emit, JSON.stringify({ ops: lisbonTrialOps() }, null, 1) + '\n');
    console.log(`wrote ${lisbonTrialOps().length} ops to ${emit} (apply with apply_ops on "lisbon"; the port file is untouched)`);
    process.exit(0);
  }
  const seconds = Number(opt('--seconds') ?? 90);
  const seeds = (opt('--seeds') ?? '1,2').split(',').map(Number);
  const out = args[0] ?? join(tmpdir(), 'qimingxing-npc-trial');
  mkdirSync(out, { recursive: true });
  const L = lisbonTrial();
  writeFileSync(join(out, 'lisbon-npc-trial.json'), formatPort(L));
  writeFileSync(join(out, 'lisbon-npc-trial-ops.json'), JSON.stringify({ ops: lisbonTrialOps() }, null, 1) + '\n');
  const r = checkNpcs('lisbon-npc-trial', L, { seconds, seeds, measureLod: true });
  console.log(summarize(r, 30));
  if (r.heatmap) writeFileSync(join(out, 'lisbon-npc-trial-heatmap.png'), r.heatmap);
  writeFileSync(join(out, 'lisbon-npc-trial-report.json'), JSON.stringify({ ...r, heatmap: undefined }, null, 1) + '\n');
  console.log(`wrote ${out}/lisbon-npc-trial{.json,-ops.json,-heatmap.png,-report.json} (the port file in src/content/ports is untouched)`);
  process.exitCode = r.pass ? 0 : 1;
}
