// G4 content-file interface (tools/contentFiles.ts): read / write with base revision, 409 on
// conflict, 422 on invalid, the /__content routes, the file watcher's change events and the
// node-side prop registry sync.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isPropType } from '../src/port/styles.ts';
import { formatPropDef } from '../src/props/format.ts';
import { setPropDefs } from '../src/props/registry.ts';
import { validatePropDef } from '../src/props/validate.ts';
import { ContentConflictError, ContentInvalidError, contentIdOfFile, createContentMiddleware, listContent, propSyncProblems, readContent, revOf, syncPropRegistry, watchContent, writeContent } from '../tools/contentFiles.ts';
import { BUOY, SHOP_SIGN } from './fixtures/prop-defs.ts';

function tempDir(t: { after(fn: () => void): void }) {
  const dir = mkdtempSync(join(tmpdir(), 'content-'));
  // the write guard checks ports using the definition; the committed ports place catalogue props
  // whose definitions this test does not load, so point it at an empty ports dir (tests that
  // exercise the guard pass their own portsDir)
  const prevPorts = process.env.QIMINGXING_PORTS_DIR;
  process.env.QIMINGXING_PORTS_DIR = mkdtempSync(join(tmpdir(), 'content-ports-'));
  const emptyPorts = process.env.QIMINGXING_PORTS_DIR;
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
    rmSync(emptyPorts, { recursive: true, force: true });
    if (prevPorts === undefined) delete process.env.QIMINGXING_PORTS_DIR;
    else process.env.QIMINGXING_PORTS_DIR = prevPorts;
    setPropDefs([]);
  });
  return dir;
}

test('read / write: canonical text, base revision, conflict, invalid, id = file name', (t) => {
  const dir = tempDir(t);
  const d = validatePropDef(SHOP_SIGN);
  const w = writeContent('props', 'shop-sign', d, { dir, mustNotExist: true });
  assert.equal(w.text, formatPropDef(d));
  assert.equal(w.rev, revOf(readFileSync(join(dir, 'shop-sign.json'), 'utf8')));
  assert.throws(() => writeContent('props', 'shop-sign', d, { dir, mustNotExist: true }), (e: unknown) => e instanceof ContentConflictError && e.currentRev === w.rev && /props "shop-sign" already exists/.test(e.message));
  const r = readContent('props', 'shop-sign', dir);
  assert.deepEqual([r.rev, r.text], [w.rev, w.text]);
  const d2 = validatePropDef({ ...SHOP_SIGN, label: '新招牌' });
  const w2 = writeContent('props', 'shop-sign', d2, { dir, baseRev: w.rev });
  assert.throws(() => writeContent('props', 'shop-sign', d, { dir, baseRev: w.rev }), (e: unknown) => e instanceof ContentConflictError && e.currentRev === w2.rev && /changed on disk/.test(e.message));
  assert.throws(() => writeContent('props', 'other', d, { dir }), (e: unknown) => e instanceof ContentInvalidError && /must equal the file name "other"/.test(e.message));
  assert.throws(() => writeContent('props', 'Bad', d, { dir }), /invalid props id "Bad"/);
  // listing: valid entries summarised, invalid files carry their problems
  writeFileSync(join(dir, 'broken.json'), '{"format": 1, "id": "broken"}');
  writeFileSync(join(dir, 'wrong-name.json'), formatPropDef(validatePropDef(BUOY)));
  const list = listContent('props', dir);
  assert.deepEqual(list.map((x) => [x.id, x.error ? 'error' : x.label]), [['broken', 'error'], ['shop-sign', '新招牌'], ['wrong-name', 'error']]);
  assert.match(String(list[2].error), /the file's id "buoy" differs from its file name "wrong-name"/);
  // registry sync: valid files register, invalid ones are listed and skipped
  syncPropRegistry(dir, true);
  assert.equal(isPropType('shop-sign'), true);
  assert.deepEqual(Object.keys(propSyncProblems).sort(), ['broken.json', 'wrong-name.json']);
});

async function serve(t: { after(fn: () => void): void }, dir: string) {
  const mw = createContentMiddleware({ dirs: { props: dir } });
  const server = createServer((req, res) => mw(req, res, () => ((res.statusCode = 299), res.end('next'))));
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  t.after(() => server.close());
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
const put = (base: string, path: string, body: unknown) => fetch(`${base}${path}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('/__content routes: list / get / create / update / 409 conflict / 422 invalid', async (t) => {
  const dir = tempDir(t);
  const base = await serve(t, dir);
  assert.deepEqual(((await (await fetch(`${base}/__content`)).json()) as { kinds: { kind: string }[] }).kinds.map((k) => k.kind), ['props', 'npcs']);
  assert.deepEqual(await (await fetch(`${base}/__content/props`)).json(), { items: [] });
  assert.equal((await fetch(`${base}/__content/beggars`)).status, 404);
  assert.equal((await fetch(`${base}/__content/props/nope`)).status, 404);
  assert.equal((await fetch(`${base}/__content/props/Bad_Id`)).status, 400);
  assert.equal((await fetch(`${base}/other`)).status, 299, 'non-API urls pass through');
  assert.equal((await fetch(`${base}/__ports`)).status, 299, 'the port routes are not this middleware');

  assert.equal((await put(base, '/__content/props/shop-sign', { raw: SHOP_SIGN, baseRev: null })).status, 400);
  const c = await put(base, '/__content/props/shop-sign', { raw: SHOP_SIGN, baseRev: null, create: true });
  assert.equal(c.status, 200);
  const cj = (await c.json()) as { rev: string; text: string };
  assert.equal(cj.text, formatPropDef(validatePropDef(SHOP_SIGN)));
  assert.equal(readFileSync(join(dir, 'shop-sign.json'), 'utf8'), cj.text);
  assert.equal((await put(base, '/__content/props/shop-sign', { raw: SHOP_SIGN, baseRev: null, create: true })).status, 409);

  const g = (await (await fetch(`${base}/__content/props/shop-sign`)).json()) as { rev: string; text: string; problems?: string[] };
  assert.deepEqual([g.rev, g.problems], [cj.rev, undefined]);
  const u = await put(base, '/__content/props/shop-sign', { raw: { ...SHOP_SIGN, label: '酒馆招牌' }, baseRev: cj.rev });
  assert.equal(u.status, 200);
  const stale = await put(base, '/__content/props/shop-sign', { raw: SHOP_SIGN, baseRev: cj.rev });
  assert.equal(stale.status, 409);
  const sj = (await stale.json()) as { error: string; currentRev: string };
  assert.deepEqual([sj.error, sj.currentRev], ['conflict', ((await u.json()) as { rev: string }).rev]);

  const bad = await put(base, '/__content/props/shop-sign', { raw: { ...SHOP_SIGN, styles: { iberian: {} } }, baseRev: sj.currentRev });
  assert.equal(bad.status, 422);
  assert.match(((await bad.json()) as { problems: string[] }).problems.join('\n'), /no entry for "arabian"/);
  const other = await put(base, '/__content/props/other-sign', { raw: SHOP_SIGN, baseRev: null, create: true });
  assert.equal(other.status, 422);
  // a broken file on disk is served with its problems
  writeFileSync(join(dir, 'broken.json'), '{"format": 1, "id": "broken"}');
  const b = (await (await fetch(`${base}/__content/props/broken`)).json()) as { problems: string[] };
  assert.ok(b.problems.length > 3);
});

test('watcher: content:changed per file (debounced, deduplicated by rev) and the registry follows', async (t) => {
  const dir = tempDir(t);
  const w = new EventEmitter();
  const sent: [string, unknown][] = [];
  watchContent(w, 'props', dir, (e, d) => sent.push([e, d]), 10);
  const file = join(dir, 'buoy.json');
  writeFileSync(file, formatPropDef(validatePropDef(BUOY)));
  w.emit('add', file);
  w.emit('change', file);
  w.emit('change', join(dir, '.buoy.123.abcd.tmp'));
  w.emit('change', join(dir, 'sub', 'x.json'));
  await new Promise((ok) => setTimeout(ok, 40));
  assert.deepEqual(sent, [['content:changed', { kind: 'props', id: 'buoy', rev: revOf(readFileSync(file, 'utf8')) }]]);
  assert.equal(isPropType('buoy'), true, 'onChange re-synced the registry');
  w.emit('change', file); // same rev: no event
  await new Promise((ok) => setTimeout(ok, 30));
  assert.equal(sent.length, 1);
  rmSync(file);
  w.emit('unlink', file);
  await new Promise((ok) => setTimeout(ok, 30));
  assert.deepEqual(sent[1], ['content:changed', { kind: 'props', id: 'buoy', rev: null }]);
  assert.equal(isPropType('buoy'), false);
  assert.equal(contentIdOfFile(dir, join(dir, 'a-b.json')), 'a-b');
  assert.equal(contentIdOfFile(dir, join(dir, 'A.json')), null);
});

test('a definition write that would break a port using the type is refused (422 on the route)', async (t) => {
  const dir = tempDir(t);
  const ports = mkdtempSync(join(tmpdir(), 'content-ports-'));
  t.after(() => rmSync(ports, { recursive: true, force: true }));
  const { applyOps, createPort } = await import('../src/port/ops.ts');
  const { formatPort } = await import('../src/port/format.ts');
  const w = writeContent('props', 'shop-sign', validatePropDef(SHOP_SIGN), { dir, portsDir: ports });
  syncPropRegistry(dir, true);
  const L = applyOps(createPort({ name: 'p', width: 12, depth: 10 }), [
    { op: 'setSpawn', x: 10.5, z: 8.5 },
    { op: 'addBuilding', building: { id: 'h', x: 2, z: 2, w: 3, d: 3, floors: 1, roof: 'flat', wall: 'plaster' } },
    { op: 'addProp', prop: { type: 'shop-sign', attach: { building: 'h', side: 'east', t: 0.5, h: 2 } } },
  ]);
  writeFileSync(join(ports, 'p.json'), formatPort(L));
  const roof = validatePropDef({ ...SHOP_SIGN, placement: { kind: 'roof' } });
  assert.throws(() => writeContent('props', 'shop-sign', roof, { dir, baseRev: w.rev, portsDir: ports }), (e: unknown) => e instanceof ContentInvalidError && /port p would stop validating: props\[0\]\.attach\.side must be "roof" for a roof prop \(shop-sign\)/.test(e.message));
  const mw = createContentMiddleware({ dirs: { props: dir }, portsDir: ports });
  const server = createServer((req, res) => mw(req, res, () => res.end()));
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  t.after(() => server.close());
  const r = await put(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, '/__content/props/shop-sign', { raw: { ...SHOP_SIGN, placement: { kind: 'roof' } }, baseRev: w.rev });
  assert.equal(r.status, 422);
  assert.match(((await r.json()) as { problems: string[] }).problems[0], /port p would stop validating/);
  assert.equal(readFileSync(join(dir, 'shop-sign.json'), 'utf8'), w.text, 'nothing written');
});
