// npm run port:check -- <id> [--shots <dir>] [--dev-url <url>] [--offline] [--allow key,key] [--report <file>] [--require-live]
// npm run port:check:all            (every port, offline parts only)
// Exit code 0 only if every check passed (skipped live checks do not fail unless --require-live).
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { listPorts } from '../portFiles.ts';
import { checkPort, readAllowList, summarize, type CheckReport } from './check.ts';

function usage(): string {
  return [
    'usage: npm run port:check -- <id> [--shots <dir>] [--dev-url <url>] [--offline] [--allow <key,key>] [--report <file>] [--require-live]',
    '       npm run port:check:all   (all ports, offline)',
    'env: QIMINGXING_PORTS_DIR (ports directory), QIMINGXING_DEV_URL (default http://127.0.0.1:5173)',
  ].join('\n');
}

async function main(argv: string[]): Promise<number> {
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
  let shots: string | undefined;
  let devUrlArg: string | undefined;
  let allow: string[] = [];
  let reportFile: string | undefined;
  try {
    shots = flag('--shots');
    devUrlArg = flag('--dev-url');
    allow = (flag('--allow') ?? '').split(',').filter(Boolean);
    reportFile = flag('--report');
  } catch (e) {
    console.error((e as Error).message);
    return 2;
  }
  const all = bool('--all');
  const offline = bool('--offline') || all;
  const requireLive = bool('--require-live');
  if (bool('--help') || bool('-h') || (!all && args.length !== 1)) {
    console.log(usage());
    return all || args.length === 1 ? 0 : 2;
  }
  const portsDir = process.env.QIMINGXING_PORTS_DIR || undefined;
  const devUrl = offline ? null : (devUrlArg ?? process.env.QIMINGXING_DEV_URL ?? 'http://127.0.0.1:5173');
  const allowList = readAllowList();

  if (all) {
    const reports: CheckReport[] = [];
    for (const p of listPorts(portsDir)) {
      const r = await checkPort(p.id, { portsDir, devUrl: null, allow, allowList });
      reports.push(r);
      const allowedN = r.findings.filter((f) => f.allowed).length;
      const failed = r.steps.filter((s) => s.status === 'fail').map((s) => s.name);
      console.log(`${r.pass ? 'PASS' : 'FAIL'} ${p.id.padEnd(22)} ${failed.length ? `failed: ${failed.join(', ')}` : allowedN ? `${allowedN} allowed finding(s) [${[...new Set(r.findings.filter((f) => f.allowed).map((f) => f.key))].join(', ')}]${r.allowed.archived ? ' (archived)' : ''}` : 'clean'}`);
      if (!r.pass) console.log(summarize(r).split('\n').slice(1).join('\n'));
    }
    const file = reportFile ?? join(tmpdir(), 'qimingxing-port-check', 'all.json');
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(reports, null, 1) + '\n');
    const bad = reports.filter((r) => !r.pass).length;
    console.log(`${reports.length - bad}/${reports.length} ports pass; report: ${file}`);
    return bad ? 1 : 0;
  }

  const id = args[0];
  const r = await checkPort(id, { portsDir, devUrl, shotsDir: shots, allow, allowList });
  console.log(summarize(r));
  const file = reportFile ?? join(shots ?? join(tmpdir(), 'qimingxing-port-check'), `${id}.json`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(r, null, 1) + '\n');
  console.log(`report: ${file}`);
  if (requireLive && r.steps.some((s) => s.status === 'skip' && (s.name === 'visibility' || s.name === 'shots'))) {
    console.log('FAIL: --require-live and a live check was skipped');
    return 1;
  }
  return r.pass ? 0 : 1;
}

process.exitCode = await main(process.argv.slice(2));
