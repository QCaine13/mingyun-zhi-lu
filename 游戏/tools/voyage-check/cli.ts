// npm run voyage:check                                   default suite: Lisbon ⇄ Ceuta, January and July
// npm run voyage:check -- <from> <to> [--date MM-DD] [--year 1550] [--seed 1|--seeds 1,2,3] [--ship caravel|carrack]
//                         [--known all|start] [--limit-days 30] [--report <file.json>]
// Offline, deterministic: sails each leg twice under the autopilot (tools/voyage-check/check.ts) and
// applies VOYAGE_CRITERIA. Exit code 0 only if every criterion passed.
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { SHIP_KINDS, type ShipKind } from '../../src/sail/config.ts';
import { Voyage } from '../../src/sail/voyage.ts';
import { loadWorld } from '../world/load.ts';
import { checkVoyages, DEFAULT_SUITE, summarize, VOYAGE_CRITERIA, type LegOptions, type LegSpec } from './check.ts';

function usage(): string {
  return 'usage: npm run voyage:check [-- <from> <to>] [--date MM-DD] [--year 1550] [--seed 1|--seeds 1,2,3] [--ship caravel|carrack] [--known all|start] [--limit-days 30] [--report <file.json>]';
}

function main(argv: string[]): number {
  const args = [...argv];
  const flag = (name: string): string | undefined => {
    const i = args.indexOf(name);
    if (i < 0) return undefined;
    const v = args[i + 1];
    args.splice(i, 2);
    if (v === undefined || v.startsWith('--')) throw new Error(`${name} needs a value`);
    return v;
  };
  if (args.includes('--help') || args.includes('-h')) {
    console.log(usage());
    return 0;
  }
  let options: LegOptions;
  let date: string | undefined;
  let year: number;
  let reportFile: string | undefined;
  let seeds: number[];
  try {
    const seedList = flag('--seeds');
    const single = flag('--seed');
    seeds = seedList ? seedList.split(',').map(Number) : single !== undefined ? [Number(single)] : [...VOYAGE_CRITERIA.seeds];
    date = flag('--date');
    year = Number(flag('--year') ?? 1550);
    const ship = (flag('--ship') ?? 'caravel') as ShipKind;
    const known = flag('--known') ?? 'all';
    options = { seed: seeds[0], ship, known: known as 'all' | 'start', limitDays: Number(flag('--limit-days') ?? 30) };
    reportFile = flag('--report');
    if (!SHIP_KINDS.some((k) => k.id === ship)) throw new Error(`unknown ship: ${ship}`);
    if (known !== 'all' && known !== 'start') throw new Error('--known must be all or start');
    if (!seeds.length || seeds.some((x) => !Number.isInteger(x) || x < 0)) throw new Error('--seed/--seeds must be non-negative integers');
    if (!Number.isInteger(year)) throw new Error('--year must be an integer');
    if (!(options.limitDays > 0)) throw new Error('--limit-days must be positive');
  } catch (e) {
    console.error((e as Error).message);
    console.error(usage());
    return 2;
  }
  if (args.length !== 0 && args.length !== 2) {
    console.error(usage());
    return 2;
  }
  const { world } = loadWorld();
  let legs: LegSpec[];
  if (args.length === 2) {
    for (const id of args) {
      if (!world.portsById.has(id)) {
        console.error(`unknown port: ${id}`);
        return 2;
      }
    }
    const m = /^(\d{1,2})-(\d{1,2})$/.exec(date ?? '03-15');
    if (!m) {
      console.error('--date must be MM-DD');
      return 2;
    }
    legs = [{ from: args[0], to: args[1], month: Number(m[1]), day: Number(m[2]), year }];
  } else {
    legs = DEFAULT_SUITE.map((l) => ({ ...l, year }));
  }
  const t0 = performance.now();
  const result = checkVoyages(world, legs, options, seeds);
  if (args.length === 0) {
    // What a new game allows: the autopilot must refuse a course to the undiscovered Ceuta.
    const v = Voyage.create(world, { seed: options.seed, port: 'lisbon', known: 'start' });
    v.leavePort();
    const plan = v.setCourse({ port: 'ceuta' });
    result.notes.push(`开局已知海域下 里斯本 → 休达：${plan.ok ? '未拒绝（应拒绝）' : `拒绝（${plan.label}）`}，开局已知 ${v.discovery.count} 格`);
    if (plan.ok) {
      result.failures.push('开局已知海域下自动航行没有拒绝未发现的休达');
      result.pass = false;
    }
  }
  console.log(summarize(result, options));
  console.log(`用时 ${((performance.now() - t0) / 1000).toFixed(2)} 秒（含两次运行）`);
  const rep = reportFile ?? join(tmpdir(), 'qimingxing-voyage-check', 'report.json');
  mkdirSync(dirname(rep), { recursive: true });
  writeFileSync(rep, JSON.stringify({ options, ...result }, null, 1) + '\n');
  console.log(`报告：${rep}`);
  return result.pass ? 0 : 1;
}

process.exitCode = main(process.argv.slice(2));
