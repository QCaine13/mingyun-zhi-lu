import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { formatPort, toRaw } from '../src/port/format.ts';
import { applyOps, createPort } from '../src/port/ops.ts';
import { revOf } from '../tools/portFiles.ts';
import { createPortsMiddleware, portIdOfFile, watchPorts } from '../tools/vitePortsPlugin.ts';

async function serve(t: { after(fn: () => void): void }, opts: { shotTimeoutMs?: number; onSend?: (e: string, d: unknown) => void } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ports-api-'));
  const sent: [string, unknown][] = [];
  const mw = createPortsMiddleware({
    dir,
    shotTimeoutMs: opts.shotTimeoutMs,
    send: (e, d) => {
      sent.push([e, d]);
      opts.onSend?.(e, d);
    },
  });
  const server = createServer((req, res) =>
    mw(req, res, () => {
      res.statusCode = 299;
      res.end('next');
    }),
  );
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(() => {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return { dir, base, sent };
}

const put = (base: string, id: string, body: unknown) => fetch(`${base}/__ports/${id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('list / get / create / update / conflict / invalid', async (t) => {
  const { dir, base } = await serve(t);
  const L = createPort({ name: '测试', width: 8, depth: 6 });

  assert.deepEqual(await (await fetch(`${base}/__ports`)).json(), { ports: [] });
  assert.equal((await fetch(`${base}/__ports/nope`)).status, 404);
  assert.equal((await fetch(`${base}/__ports/Bad_Id`)).status, 400);
  assert.equal((await fetch(`${base}/other`)).status, 299, 'non-API urls pass through');

  // baseRev null without create is refused; create with a rev is refused
  assert.equal((await put(base, 'p1', { raw: toRaw(L), baseRev: null })).status, 400);
  assert.equal((await put(base, 'p1', { raw: toRaw(L), baseRev: 'abc', create: true })).status, 400);

  const c = await put(base, 'p1', { raw: toRaw(L), baseRev: null, create: true });
  assert.equal(c.status, 200);
  const cj = (await c.json()) as { rev: string; text: string };
  assert.equal(cj.text, formatPort(L));
  assert.equal(cj.rev, revOf(cj.text));
  assert.equal(readFileSync(join(dir, 'p1.json'), 'utf8'), cj.text);

  // creating again conflicts
  const again = await put(base, 'p1', { raw: toRaw(L), baseRev: null, create: true });
  assert.equal(again.status, 409);
  assert.deepEqual(await again.json(), { error: 'conflict', currentRev: cj.rev, message: 'port "p1" already exists' });

  const g = (await (await fetch(`${base}/__ports/p1`)).json()) as Record<string, unknown>;
  assert.deepEqual(g, { id: 'p1', rev: cj.rev, text: cj.text });

  const list = (await (await fetch(`${base}/__ports`)).json()) as { ports: { id: string; rev: string; width: number }[] };
  assert.deepEqual(list.ports.map((p) => [p.id, p.rev, p.width]), [['p1', cj.rev, 8]]);

  // update with the right base rev
  const L2 = applyOps(L, [{ op: 'setMeta', name: '改名' }]);
  const u = await put(base, 'p1', { raw: toRaw(L2), baseRev: cj.rev });
  assert.equal(u.status, 200);
  const uj = (await u.json()) as { rev: string };
  assert.notEqual(uj.rev, cj.rev);

  // stale base rev -> conflict with the current rev, file untouched
  const stale = await put(base, 'p1', { raw: toRaw(L), baseRev: cj.rev });
  assert.equal(stale.status, 409);
  assert.equal(((await stale.json()) as { currentRev: string }).currentRev, uj.rev);
  assert.equal(revOf(readFileSync(join(dir, 'p1.json'), 'utf8')), uj.rev);

  // invalid layout -> 422 with problems
  const bad = await put(base, 'p1', { raw: { ...toRaw(L2), width: 3 }, baseRev: uj.rev });
  assert.equal(bad.status, 422);
  const bj = (await bad.json()) as { error: string; problems: string[] };
  assert.equal(bj.error, 'invalid');
  assert.ok(bj.problems.length > 0 && bj.problems.some((p) => p.includes('width')));

  // malformed JSON body
  const mal = await fetch(`${base}/__ports/p1`, { method: 'PUT', body: '{nope' });
  assert.equal(mal.status, 400);

  // update of a missing file with a rev -> conflict, currentRev null
  const gone = await put(base, 'p2', { raw: toRaw(L), baseRev: cj.rev });
  assert.equal(gone.status, 409);
  assert.equal(((await gone.json()) as { currentRev: null }).currentRev, null);

  // an invalid file on disk is still readable, with its problems
  writeFileSync(join(dir, 'broken.json'), '{"width": 2}');
  const br = (await (await fetch(`${base}/__ports/broken`)).json()) as { problems: string[]; text: string };
  assert.equal(br.text, '{"width": 2}');
  assert.ok(br.problems.length > 0);
  assert.equal(((await (await fetch(`${base}/__ports`)).json()) as { ports: { id: string; error?: string }[] }).ports.find((p) => p.id === 'broken')?.error !== undefined, true);
});

test('screenshot: broadcast, first answer wins, errors, timeout', async (t) => {
  let answer: ((rid: string) => void) | null = null;
  const { base, sent } = await serve(t, {
    shotTimeoutMs: 300,
    onSend: (e, d) => {
      if (e === 'ports:screenshot') setTimeout(() => answer?.((d as { requestId: string }).requestId), 10);
    },
  });
  const L = createPort({ name: 's', width: 8, depth: 6 });
  await put(base, 's', { raw: toRaw(L), baseRev: null, create: true });

  assert.equal((await fetch(`${base}/__ports/missing/screenshot`, { method: 'POST' })).status, 404);
  assert.equal((await fetch(`${base}/__ports/s/screenshot`, { method: 'POST', body: JSON.stringify({ time: 'noon' }) })).status, 400);
  assert.equal((await fetch(`${base}/__ports/s/screenshot`, { method: 'POST', body: JSON.stringify({ view: { x: 1 } }) })).status, 400);

  // nobody answers -> 503
  const r503 = await fetch(`${base}/__ports/s/screenshot`, { method: 'POST' });
  assert.equal(r503.status, 503);
  const [ev, req] = sent.at(-1) as [string, Record<string, unknown>];
  assert.equal(ev, 'ports:screenshot');
  assert.deepEqual({ ...req, requestId: undefined }, { requestId: undefined, id: 's', time: 'dusk', view: 'overview', width: 1280, height: 800 });

  // two tabs answer: the first PNG is returned, the second gets 410
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
  const codes: number[] = [];
  answer = async (rid) => {
    for (let i = 0; i < 2; i++) {
      const r = await fetch(`${base}/__ports/__shot/${rid}`, { method: 'POST', headers: { 'content-type': 'image/png' }, body: png });
      codes.push(r.status);
    }
  };
  const ok = await fetch(`${base}/__ports/s/screenshot`, { method: 'POST', body: JSON.stringify({ time: 'night', view: { x: 3, z: 2, zoom: 2, yaw: 90 }, width: 640, height: 400 }) });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await ok.arrayBuffer()), png);
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(codes, [204, 410]);
  assert.deepEqual((sent.at(-1) as [string, Record<string, unknown>])[1].view, { x: 3, z: 2, zoom: 2, yaw: 90 });

  // the tab reports a render error
  answer = (rid) => void fetch(`${base}/__ports/__shot/${rid}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ error: 'boom' }) });
  const err = await fetch(`${base}/__ports/s/screenshot`, { method: 'POST' });
  assert.equal(err.status, 500);
  assert.deepEqual(await err.json(), { error: 'render-failed', message: 'boom' });
});

test('watcher: ports:changed for change/add/unlink of <id>.json only, debounced and deduplicated', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ports-watch-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const w = new EventEmitter();
  const sent: unknown[] = [];
  watchPorts(w as never, dir, (e, d) => sent.push([e, d]), 10);
  const f = join(dir, 'a.json');
  writeFileSync(f, 'one');
  // an atomic write: temp file add/unlink + rename onto the target
  w.emit('add', join(dir, '.a.123.abcd.tmp'));
  w.emit('unlink', join(dir, '.a.123.abcd.tmp'));
  w.emit('change', f);
  w.emit('change', f);
  w.emit('change', join(dir, 'sub', 'x.json'));
  await new Promise((r) => setTimeout(r, 40));
  assert.deepEqual(sent, [['ports:changed', { id: 'a', rev: revOf('one') }]]);
  w.emit('change', f); // same content: deduplicated
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(sent.length, 1);
  unlinkSync(f);
  w.emit('unlink', f);
  await new Promise((r) => setTimeout(r, 40));
  assert.deepEqual(sent.at(-1), ['ports:changed', { id: 'a', rev: null }]);
  assert.equal(portIdOfFile(dir, join(dir, 'Bad.json')), null);
  assert.equal(portIdOfFile(dir, join(dir, 'ok-1.json')), 'ok-1');
});
