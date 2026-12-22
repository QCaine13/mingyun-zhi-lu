// /__ports screenshot hero/cutaway fields and the visibility survey endpoint (tools/vitePortsPlugin.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { toRaw } from '../src/port/format.ts';
import { createPort } from '../src/port/ops.ts';
import { createPortsMiddleware, parsePerfOptions, parseShotOptions, parseSurveyOptions } from '../tools/vitePortsPlugin.ts';

async function serve(t: { after(fn: () => void): void }, onSend: (e: string, d: Record<string, unknown>) => void) {
  const dir = mkdtempSync(join(tmpdir(), 'ports-vis-'));
  const sent: [string, Record<string, unknown>][] = [];
  const mw = createPortsMiddleware({
    dir,
    shotTimeoutMs: 300,
    surveyTimeoutMs: 300,
    send: (e, d) => {
      sent.push([e, d as Record<string, unknown>]);
      onSend(e, d as Record<string, unknown>);
    },
  });
  const server = createServer((req, res) => mw(req, res, () => res.end('next')));
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(() => {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const L = createPort({ name: 'v', width: 8, depth: 6 });
  const r = await fetch(`${base}/__ports/v`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ raw: toRaw(L), baseRev: null, create: true }) });
  assert.equal(r.status, 200);
  return { base, sent };
}

test('parseShotOptions: hero and cutaway', () => {
  const ok = (v: unknown) => {
    const r = parseShotOptions(v);
    assert.notEqual(typeof r, 'string', String(r));
    return r as Exclude<ReturnType<typeof parseShotOptions>, string>;
  };
  assert.equal(ok({ hero: true }).hero, true);
  assert.deepEqual(ok({ hero: { x: 3.5, z: 2 } }).hero, { x: 3.5, z: 2 });
  assert.deepEqual(ok({ hero: { x: 1, z: 2, facing: 'left' }, cutaway: true }), { time: 'dusk', view: 'overview', width: 1280, height: 800, hero: { x: 1, z: 2, facing: 'left' }, cutaway: true });
  assert.equal(ok({}).hero, undefined);
  assert.equal(ok({ hero: true, cutaway: false }).cutaway, false);
  for (const bad of [{ hero: false }, { hero: { x: 1 } }, { hero: { x: 1, z: Infinity } }, { hero: { x: 1, z: 1, facing: 'north' } }, { hero: 'spawn' }, { cutaway: 'yes', hero: true }, { cutaway: true }])
    assert.equal(typeof parseShotOptions(bad), 'string', JSON.stringify(bad));
});

test('parseShotOptions: simTime, frames, frameStep', () => {
  const r = parseShotOptions({ simTime: 12.5, frames: 8, frameStep: 0.1 });
  assert.notEqual(typeof r, 'string');
  const o = r as Exclude<typeof r, string>;
  assert.deepEqual([o.simTime, o.frames, o.frameStep], [12.5, 8, 0.1]);
  assert.equal((parseShotOptions({}) as Exclude<typeof r, string>).simTime, undefined);
  for (const bad of [{ simTime: -1 }, { simTime: 'x' }, { simTime: Infinity }, { frames: 0 }, { frames: 17 }, { frames: 2.5 }, { frameStep: 0 }, { frameStep: 61 }])
    assert.equal(typeof parseShotOptions(bad), 'string', JSON.stringify(bad));
});

test('parseSurveyOptions: defaults and validation', () => {
  assert.deepEqual(parseSurveyOptions(undefined), { count: 200, yaws: [0, 90, 180, 270], cutaway: false });
  assert.deepEqual(parseSurveyOptions({ count: 50, yaws: [270, 0, 0], cutaway: true }), { count: 50, yaws: [0, 270], cutaway: true });
  for (const bad of [[], { count: 0 }, { count: 1.5 }, { count: 5000 }, { yaws: [] }, { yaws: [45] }, { yaws: 90 }, { cutaway: 1 }])
    assert.equal(typeof parseSurveyOptions(bad), 'string', JSON.stringify(bad));
});

test('screenshot: hero/cutaway are forwarded to the tab; bad ones are 400', async (t) => {
  const { base, sent } = await serve(t, () => {});
  assert.equal((await fetch(`${base}/__ports/v/screenshot`, { method: 'POST', body: JSON.stringify({ cutaway: true }) })).status, 400);
  assert.equal((await fetch(`${base}/__ports/v/screenshot`, { method: 'POST', body: JSON.stringify({ hero: { x: 1, z: 1, facing: 'up' }, cutaway: true }) })).status, 503);
  const [ev, req] = sent.at(-1)!;
  assert.equal(ev, 'ports:screenshot');
  assert.deepEqual(req.hero, { x: 1, z: 1, facing: 'up' });
  assert.equal(req.cutaway, true);
});

test('visibility: 400 / 404 / 503, forwards the request, relays the JSON answer, first answer wins', async (t) => {
  let answer: ((rid: string) => Promise<void>) | null = null;
  const { base, sent } = await serve(t, (e, d) => {
    if (e === 'ports:visibility') setTimeout(() => void answer?.(d.requestId as string), 10);
  });
  const post = (id: string, body?: unknown) => fetch(`${base}/__ports/${id}/visibility`, { method: 'POST', ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  assert.equal((await post('v', { count: -1 })).status, 400);
  assert.equal((await post('v', { yaws: [45] })).status, 400);
  assert.equal((await fetch(`${base}/__ports/v/visibility`, { method: 'POST', body: '{' })).status, 400);
  assert.equal((await post('missing')).status, 404);
  assert.equal((await fetch(`${base}/__ports/v/visibility`)).status, 405);

  const r503 = await post('v');
  assert.equal(r503.status, 503);
  const [ev, req] = sent.at(-1)!;
  assert.equal(ev, 'ports:visibility');
  assert.deepEqual({ ...req, requestId: undefined }, { requestId: undefined, id: 'v', count: 200, yaws: [0, 90, 180, 270], cutaway: false });

  const result = { port: 'v', rev: 'abc', count: 3, cutaway: true, byYaw: {}, all: { n: 0 }, worst: [] };
  const codes: number[] = [];
  answer = async (rid) => {
    for (let i = 0; i < 2; i++) codes.push((await fetch(`${base}/__ports/__answer/${rid}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(result) })).status);
  };
  const ok = await post('v', { count: 3, cutaway: true });
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), result);
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(codes, [204, 410]);

  answer = async (rid) => void (await fetch(`${base}/__ports/__answer/${rid}`, { method: 'POST', body: JSON.stringify({ error: 'boom' }) }));
  const err = await post('v');
  assert.equal(err.status, 500);
  assert.deepEqual(await err.json(), { error: 'survey-failed', message: 'boom' });
});

test('parsePerfOptions: defaults left to the tab, validation', () => {
  assert.deepEqual(parsePerfOptions(undefined), {});
  assert.deepEqual(parsePerfOptions({ times: ['night', 'day', 'night'], positions: 4, frames: 20, warmup: 5, width: 800, height: 900, dpr: 2, yaw: 90, lazyShadows: false }), {
    times: ['night', 'day'],
    positions: 4,
    frames: 20,
    warmup: 5,
    width: 800,
    height: 900,
    dpr: 2,
    yaw: 90,
    lazyShadows: false,
  });
  assert.deepEqual(parsePerfOptions({ motion: 'walk' }), { motion: 'walk' });
  for (const bad of [[], { motion: 'run' }, { times: [] }, { times: ['noon'] }, { positions: -1 }, { positions: 65 }, { frames: 0 }, { warmup: 1.5 }, { width: 10 }, { dpr: 4 }, { yaw: 45 }, { lazyShadows: 'yes' }])
    assert.equal(typeof parsePerfOptions(bad), 'string', JSON.stringify(bad));
});

test('perf: 400 / 404 / 503 and forwarding; the JSON answer is relayed', async (t) => {
  let answer: ((rid: string) => Promise<void>) | null = null;
  const { base, sent } = await serve(t, (e, d) => {
    if (e === 'ports:perf') setTimeout(() => void answer?.(d.requestId as string), 10);
  });
  const post = (id: string, body?: unknown) => fetch(`${base}/__ports/${id}/perf`, { method: 'POST', ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  assert.equal((await post('v', { frames: 0 })).status, 400);
  assert.equal((await post('missing')).status, 404);
  assert.equal((await post('v', { times: ['night'], positions: 2 })).status, 503);
  const [ev, req] = sent.at(-1)!;
  assert.equal(ev, 'ports:perf');
  assert.deepEqual({ ...req, requestId: undefined }, { requestId: undefined, id: 'v', times: ['night'], positions: 2 });
  const claims: number[] = [];
  answer = async (rid) => {
    for (let i = 0; i < 2; i++) claims.push((await fetch(`${base}/__ports/__claim/${rid}`, { method: 'POST' })).status);
    await fetch(`${base}/__ports/__answer/${rid}`, { method: 'POST', body: JSON.stringify({ port: 'v', byTime: {} }) });
  };
  const ok = await post('v');
  assert.deepEqual(claims, [200, 409], 'only the first tab runs it');
  const quiet = sent.filter(([e]) => e === 'ports:quiet').map(([, d]) => d.on);
  assert.deepEqual(quiet, [true, false], 'all tabs pause their game loop while it runs');
  assert.equal((await fetch(`${base}/__ports/__claim/nope`, { method: 'POST' })).status, 409);
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { port: 'v', byTime: {} });
});
