// The acceptance check (tools/port-check): offline steps, allow lists, live steps against a fake dev server, CLI exit codes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WARNING_KEYS } from '../src/port/analyze.ts';
import { formatPort, parsePort } from '../src/port/format.ts';
import { validateLayout } from '../src/port/layout.ts';
import { encodePng } from '../tools/port-mcp/png.ts';
import { ALLOW_FILE, VISIBILITY_THRESHOLDS, checkPort, readAllowList, shotPlan, summarize } from '../tools/port-check/check.ts';
import { PORTS_DIR, listPorts } from '../tools/portFiles.ts';

function tempPorts(t: { after: (fn: () => void) => void }): string {
  const dir = mkdtempSync(join(tmpdir(), 'port-check-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  copyFileSync(join(PORTS_DIR, 'sample-dock.json'), join(dir, 'sample-dock.json'));
  return dir;
}
const status = (r: Awaited<ReturnType<typeof checkPort>>) => Object.fromEntries(r.steps.map((s) => [s.name, s.status]));

test('offline: the bundled sample passes; live steps are skipped, never passed', async (t) => {
  const dir = tempPorts(t);
  const r = await checkPort('sample-dock', { portsDir: dir, devUrl: null, allowList: {} });
  assert.equal(r.pass, true, summarize(r));
  assert.deepEqual(status(r), { validate: 'pass', roundtrip: 'pass', attachments: 'pass', analysis: 'pass', precise: 'pass', visibility: 'skip' });
  assert.match(summarize(r), /^port:check sample-dock rev [0-9a-f]{12}: PASS \(some checks skipped\)/);
});

test('offline failures: invalid file, non-house formatting, warnings (allowable) and hard reachability findings (not allowable)', async (t) => {
  const dir = tempPorts(t);
  const text = readFileSync(join(dir, 'sample-dock.json'), 'utf8');
  writeFileSync(join(dir, 'bad.json'), text.replace('"width": 28', '"width": 2'));
  const bad = await checkPort('bad', { portsDir: dir, devUrl: null, allowList: {} });
  assert.equal(bad.pass, false);
  assert.deepEqual(status(bad), { validate: 'fail' });
  assert.ok(bad.problems?.some((p) => /width must be >= 4/.test(p)));

  writeFileSync(join(dir, 'messy.json'), JSON.stringify(JSON.parse(text)));
  assert.deepEqual(status(await checkPort('messy', { portsDir: dir, devUrl: null, allowList: {} })).roundtrip, 'fail');

  // a crate on the tavern's forecourt: one door-forecourt warning
  const raw = JSON.parse(text);
  raw.props.push({ type: 'crate', x: 16, z: 7 });
  writeFileSync(join(dir, 'warn.json'), formatOf(raw));
  const w = await checkPort('warn', { portsDir: dir, devUrl: null, allowList: {} });
  assert.equal(w.pass, false);
  assert.deepEqual(w.findings.map((f) => [f.key, f.allowed]), [['door-forecourt', false]]);
  const ok = await checkPort('warn', { portsDir: dir, devUrl: null, allowList: { warn: { allow: ['door-forecourt'], reason: 'test' } } });
  assert.equal(ok.pass, true);
  assert.match(summarize(ok), /allowed keys: door-forecourt — test/);
  const cli = await checkPort('warn', { portsDir: dir, devUrl: null, allowList: {}, allow: ['door-forecourt'] });
  assert.equal(cli.pass, true);

  // fence the harbour office's door off with barrels: real movement cannot reach it — hard, not allowable
  const hard = JSON.parse(text);
  hard.props = hard.props.filter((p: { x: number; z: number }) => !(p.z === 13 && p.x >= 22 && p.x <= 26));
  for (const [x, z] of [[23, 12], [25, 12], [23, 13], [24, 13], [25, 13]]) hard.props.push({ type: 'barrel', x, z });
  writeFileSync(join(dir, 'hard.json'), formatOf(hard));
  const h = await checkPort('hard', { portsDir: dir, devUrl: null, allowList: { hard: { allow: [...WARNING_KEYS], reason: 'everything' } } });
  assert.equal(h.pass, false, summarize(h));
  assert.ok(h.findings.some((f) => f.key === 'precise-door' && !f.allowed), summarize(h));
});

/** house formatting through the real formatter */
const formatOf = (raw: unknown) => formatPort(validateLayout(raw));

async function fakeDev(t: { after: (fn: () => void) => void }, handler: (req: IncomingMessage, body: string) => { status: number; type: string; body: Buffer | string }) {
  const seen: { url: string; body: unknown }[] = [];
  const srv = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      seen.push({ url: req.url ?? '', body: body ? JSON.parse(body) : null });
      const r = handler(req, body);
      res.writeHead(r.status, { 'content-type': r.type });
      res.end(r.body);
    });
  });
  await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok));
  t.after(() => srv.close());
  return { url: `http://127.0.0.1:${(srv.address() as AddressInfo).port}`, seen };
}

const survey = (below05: number) => ({ byYaw: { '0': { n: 200, median: 0.9, p10: 0.3, min: 0, below05, mean: 0.8 }, '90': { n: 200, median: 1, p10: 0.6, min: 0, below05: 0.05, mean: 0.9 } }, all: {}, worst: [] });

test('live: visibility survey passes / fails on the threshold; 404, 503 and no server are skipped', async (t) => {
  const dir = tempPorts(t);
  const good = await fakeDev(t, () => ({ status: 200, type: 'application/json', body: JSON.stringify(survey(0.1)) }));
  const r = await checkPort('sample-dock', { portsDir: dir, devUrl: good.url, allowList: {} });
  assert.equal(status(r).visibility, 'pass');
  assert.deepEqual(good.seen[0], { url: '/__ports/sample-dock/visibility', body: { count: VISIBILITY_THRESHOLDS.count, yaws: [0, 90, 180, 270], cutaway: false } });
  assert.match(summarize(r), /yaw0: 10% of 200 positions show < half the hero \(limit 20%, cut-away off\); yaw90 5%/);

  const bad = await fakeDev(t, () => ({ status: 200, type: 'application/json', body: JSON.stringify(survey(0.35)) }));
  const rb = await checkPort('sample-dock', { portsDir: dir, devUrl: bad.url, allowList: {} });
  assert.deepEqual([status(rb).visibility, rb.pass], ['fail', false]);

  for (const code of [404, 503]) {
    const s = await fakeDev(t, () => ({ status: code, type: 'application/json', body: JSON.stringify({ error: 'no app tab connected' }) }));
    const rs = await checkPort('sample-dock', { portsDir: dir, devUrl: s.url, allowList: {} });
    assert.deepEqual([status(rs).visibility, rs.pass], ['skip', true]);
    assert.match(summarize(rs), /SKIP visibility dev server not available/);
  }
  const closed = createServer();
  await new Promise<void>((ok) => closed.listen(0, '127.0.0.1', ok));
  const port = (closed.address() as AddressInfo).port;
  await new Promise<void>((ok) => closed.close(() => ok()));
  const rc = await checkPort('sample-dock', { portsDir: dir, devUrl: `http://127.0.0.1:${port}`, allowList: {} });
  assert.equal(status(rc).visibility, 'skip');
  assert.match(summarize(rc), /connection refused/);
});

test('live: the standard screenshot set is saved', async (t) => {
  const dir = tempPorts(t);
  const shots = mkdtempSync(join(tmpdir(), 'port-shots-'));
  t.after(() => rmSync(shots, { recursive: true, force: true }));
  const png = encodePng(2, 2, new Uint8Array(12));
  const dev = await fakeDev(t, (req) => (req.url?.endsWith('/screenshot') ? { status: 200, type: 'image/png', body: png } : { status: 200, type: 'application/json', body: JSON.stringify(survey(0)) }));
  const r = await checkPort('sample-dock', { portsDir: dir, devUrl: dev.url, shotsDir: shots, allowList: {} });
  const L = parsePort(readFileSync(join(dir, 'sample-dock.json'), 'utf8'));
  const plan = shotPlan(L);
  // overview + spawn day/dusk + 2 functional doors day/dusk + 3 rotations
  assert.equal(plan.length, 1 + 2 + 2 * 2 + 3);
  assert.equal(r.shots?.length, plan.length);
  assert.equal(readdirSync(shots).length, plan.length);
  assert.ok(readdirSync(shots).includes('sample-dock-door-tavern-dusk.png'));
  const shotBodies = dev.seen.filter((s) => s.url.endsWith('/screenshot')).map((s) => s.body);
  assert.deepEqual(shotBodies[0], { time: 'day', view: 'overview' });
  assert.deepEqual(shotBodies.at(-1), { time: 'day', view: { x: 12.5, z: 12.5, zoom: 1, yaw: 270 }, hero: true });
  assert.equal(status(r).shots, 'pass');
});

test('allow list: every port has a reason, keys are known, archived ports are marked', () => {
  const list = readAllowList(ALLOW_FILE);
  const ids = listPorts().map((p) => p.id);
  for (const [id, e] of Object.entries(list)) {
    assert.ok(ids.includes(id), `allow.json names a port that does not exist: ${id}`);
    assert.ok(e.reason.length > 10, id);
    for (const k of e.allow) assert.ok((WARNING_KEYS as readonly string[]).includes(k), `${id}: unknown key ${k}`);
  }
  assert.equal(list['lisbon-v1']?.archived, true);
  assert.equal(list['sample-dock'], undefined); // the bundled sample needs no exceptions
});

test('CLI: exit codes for one port and for --all', (t) => {
  const dir = tempPorts(t);
  const cli = fileURLToPath(new URL('../tools/port-check/cli.ts', import.meta.url));
  const env = { ...process.env, QIMINGXING_PORTS_DIR: dir };
  const report = join(dir, '..', `pc-${process.pid}.json`);
  t.after(() => rmSync(report, { force: true }));
  const one = spawnSync(process.execPath, [cli, 'sample-dock', '--offline', '--report', report], { env, encoding: 'utf8' });
  assert.equal(one.status, 0, one.stdout + one.stderr);
  assert.match(one.stdout, /PASS validate/);
  assert.equal(JSON.parse(readFileSync(report, 'utf8')).pass, true);
  const live = spawnSync(process.execPath, [cli, 'sample-dock', '--offline', '--require-live', '--report', report], { env, encoding: 'utf8' });
  assert.equal(live.status, 1);
  writeFileSync(join(dir, 'broken.json'), '{');
  const all = spawnSync(process.execPath, [cli, '--all', '--report', report], { env, encoding: 'utf8' });
  assert.equal(all.status, 1, all.stdout);
  assert.match(all.stdout, /^FAIL broken/m);
  assert.match(all.stdout, /^PASS sample-dock {12}clean$/m);
  assert.match(all.stdout, /1\/2 ports pass/);
  assert.equal(spawnSync(process.execPath, [cli], { env, encoding: 'utf8' }).status, 2);
});
