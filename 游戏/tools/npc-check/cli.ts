// npm run npc:check -- <portId> [--acceptance] [--seeds 1,2] [--seconds 90] [--heatmap <file.png>] [--report <file.json>] [--file <port.json>] [--lod]
// npm run npc:check:all   (every port in the ports directory, 2 seeds x 30 s per period; part of `npm run verify`)
// Offline NPC acceptance check (tools/npc-check/check.ts). --file checks a port file outside the ports
// directory (e.g. a scratch variant) under the given id. Exit code 0 only if every step passed.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { parsePort } from '../../src/port/format.ts';
import { LayoutError } from '../../src/port/layout.ts';
import { listPorts, readPort } from '../portFiles.ts';
import { syncNpcRegistry, syncPropRegistry } from '../contentFiles.ts';
import { NPC_CHECK_ACCEPTANCE, NPC_CHECK_DEFAULTS, checkNpcs, summarize } from './check.ts';

function usage(): string {
  return 'usage: npm run npc:check -- <portId> [--acceptance (= seeds 1-6 x 90 s, the definition of done)] [--seeds 1,2] [--seconds 90] [--heatmap <file.png>] [--report <file.json>] [--file <port.json>] [--lod]\n       npm run npc:check:all [--seeds 1,2] [--seconds 30]\nenv: QIMINGXING_PORTS_DIR (ports directory)';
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
  const bool = (name: string) => {
    const i = args.indexOf(name);
    if (i >= 0) args.splice(i, 1);
    return i >= 0;
  };
  const all = bool('--all');
  const lang = bool('--en') ? 'en' : 'zh';
  const acceptance = bool('--acceptance');
  let seeds: number[] = [...(acceptance ? NPC_CHECK_ACCEPTANCE : NPC_CHECK_DEFAULTS).seeds];
  let seconds: number = all ? 30 : (acceptance ? NPC_CHECK_ACCEPTANCE : NPC_CHECK_DEFAULTS).seconds;
  let heatmap: string | undefined;
  let reportFile: string | undefined;
  let file: string | undefined;
  try {
    const s = flag('--seeds');
    if (s) seeds = s.split(',').map((x) => Number.parseInt(x, 10));
    const sec = flag('--seconds');
    if (sec) seconds = Number(sec);
    heatmap = flag('--heatmap');
    reportFile = flag('--report');
    file = flag('--file');
  } catch (e) {
    console.error((e as Error).message);
    return 2;
  }
  const lod = bool('--lod');
  if (all) {
    const t0 = performance.now();
    const dir = process.env.QIMINGXING_PORTS_DIR || undefined;
    let bad = 0;
    const ports = listPorts(dir);
    for (const p of ports) {
      let r;
      try {
        r = checkNpcs(p.id, readPort(p.id, dir).layout, { seeds, seconds, heatmap: false });
      } catch (e) {
        bad++;
        console.log(`FAIL ${p.id.padEnd(24)} ${e instanceof LayoutError ? `invalid port: ${e.problems.slice(0, 3).join('; ')}` : (e as Error).message}`);
        continue;
      }
      if (!r.pass) bad++;
      const d = r.periods.day;
      console.log(`${r.pass ? 'PASS' : 'FAIL'} ${p.id.padEnd(24)} ${r.agents} agents, day ${d.headcount}, worst stall ${Math.max(...Object.values(r.periods).map((q) => q.worstStall)).toFixed(1)}s, ${r.cost.msPerSimSecond} ms/sim-s`);
      if (!r.pass) console.log(summarize(r, 12, lang).split('\n').slice(1).join('\n'));
    }
    console.log(`${ports.length - bad}/${ports.length} ports pass npc:check (${seeds.length} seed(s) x 4 periods x ${seconds}s) in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
    return bad ? 1 : 0;
  }
  if (bool('--help') || bool('-h') || args.length !== 1 || seeds.some((s) => !Number.isInteger(s) || s < 0) || !(seconds > 0)) {
    console.log(usage());
    return args.length === 1 ? 2 : 0;
  }
  const id = args[0];
  let layout;
  try {
    // a file outside the ports directory: load the prop and archetype registries first (parts-built props, file archetypes)
    if (file) {
      syncPropRegistry();
      syncNpcRegistry();
    }
    layout = file ? parsePort(readFileSync(file, 'utf8')) : readPort(id, process.env.QIMINGXING_PORTS_DIR || undefined).layout;
  } catch (e) {
    console.error(e instanceof LayoutError ? `invalid port: ${e.problems.slice(0, 5).join('; ')}` : (e as Error).message);
    return 1;
  }
  const r = checkNpcs(id, layout, { seeds, seconds, measureLod: lod });
  console.log(summarize(r, 12, lang));
  const outDir = join(tmpdir(), 'qimingxing-npc-check');
  const png = heatmap ?? join(outDir, `${id}-heatmap.png`);
  if (r.heatmap) {
    mkdirSync(dirname(png), { recursive: true });
    writeFileSync(png, r.heatmap);
    console.log(`heatmap: ${png}`);
  }
  const rep = reportFile ?? join(outDir, `${id}.json`);
  mkdirSync(dirname(rep), { recursive: true });
  writeFileSync(rep, JSON.stringify({ ...r, heatmap: undefined }, null, 1) + '\n');
  console.log(`report: ${rep}`);
  return r.pass ? 0 : 1;
}

process.exitCode = main(process.argv.slice(2));
