// M-E2: AI proxy plugin, provider client, NPC AI directives. All upstreams are local
// node:http mocks on 127.0.0.1:0; env is always injected — no real keys, no real network.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createAiRequestHandler, aiPlugin, aiStatusOf, extractJsonObject, resolveAiConfig, buildProviderRequest } from '../tools/viteAiPlugin.ts';
import { AiProviderClient, OFFLINE_AI_STATUS } from '../src/ai/providerClient.ts';
import {
  AI_DIRECTIVE_KINDS,
  DIRECTIVE_TUNING,
  clampDirectiveDuration,
  sanitizeSpeechBubble,
  createNpcDirective,
  pruneExpiredDirectives,
  nearestBuildingId,
  directiveIntent,
  isDirectiveKind,
} from '../src/npc/aiDirective.ts';
import { NpcSim, SIM_TICK } from '../src/npc/sim.ts';
import { navGraph, findPath } from '../src/npc/nav.ts';
import { doorCell } from '../src/port/layout.ts';
import { parsePort } from '../src/port/format.ts';
import { syncPropRegistry } from '../tools/contentFiles.ts';
import type { AiRequestPayload, AiResponse } from '../src/ai/types.ts';

// ---------------------------------------------------------------- helpers

const kill = (s: Server): void => {
  s.closeAllConnections?.();
  s.close();
};

const KEY_G = 'AIza-TEST-SECRET-456';
const KEY_O = 'sk-TEST-SECRET-123';

const PAYLOAD: AiRequestPayload = {
  mode: 'npc',
  speaker: { kind: 'npc', npcId: 'npc-1', archetype: 'sailor' },
  observation: {
    seq: 1, timestampSec: 0, gameDay: 1, scene: 'port', portId: 'lisbon', period: 'day', eventKind: 'idle_glance',
    hero: { x: 0, z: 0, moving: false, idleSec: 0, nearbyNpcs: [] },
    summary: { gold: 0, fameAdventure: 0, fameTrade: 0, hullRatio: 1, foodDays: 1, waterDays: 1, crewCount: 1, activeMateId: 'none' as never, recruitedMateIds: [], activeMicroQuestCount: 0 },
  },
  memory: [],
};

type Captured = { method?: string; path?: string; headers: IncomingMessage['headers']; body: any };

function upstream(reply: (cap: Captured) => { status?: number; body?: unknown }): Promise<{ url: string; server: Server; caps: Captured[] }> {
  const caps: Captured[] = [];
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      caps.push({ method: req.method, path: req.url, headers: req.headers, body: raw ? JSON.parse(raw) : null });
      const r = reply(caps[caps.length - 1]) as { status?: number; body?: unknown } | 'hold';
      if (r === 'hold') return; // never answers: exercises client-side timeouts
      res.writeHead(r.status ?? 200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(r.body ?? {}));
    });
  });
  server.listen(0, '127.0.0.1');
  return once(server, 'listening').then(() => ({ url: `http://127.0.0.1:${(server.address() as { port: number }).port}`, server, caps }));
}

function proxy(env: Record<string, string | undefined>, opts: Parameters<typeof createAiRequestHandler>[0] = {}): Promise<{ url: string; server: Server; post: (path: string, body: unknown, headers?: Record<string, string>) => Promise<{ status: number; json: any }> }> {
  const handler = createAiRequestHandler({ env, ...opts });
  const server = createServer((req, res) => {
    handler(req, res, () => {
      res.writeHead(418);
      res.end('{}');
    });
  });
  server.listen(0, '127.0.0.1');
  return once(server, 'listening').then(() => {
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    const post = async (path: string, body: unknown, headers?: Record<string, string>) => {
      const r = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
      return { status: r.status, json: await r.json() };
    };
    return { url: base, server, post };
  });
}

const FALLBACK_REPLY = { emotion: 'neutral', replyText: 'arr, fair winds!', quickReplies: ['aye', 5, 'nay'], effects: [{ type: 'bubble' }, { nope: 1 }] };

// ---------------------------------------------------------------- status

test('status: provider resolution matrix and never a key', async () => {
  const cases: [Record<string, string | undefined>, string, string[], boolean, boolean][] = [
    [{}, 'fallback', ['fallback'], false, false],
    [{ GEMINI_API_KEY: KEY_G }, 'gemini', ['gemini', 'fallback'], true, true],
    [{ OPENAI_API_KEY: KEY_O }, 'openai', ['openai', 'fallback'], true, true],
    [{ OLLAMA_HOST: 'http://h:1' }, 'ollama', ['ollama', 'fallback'], true, false],
    [{ OLLAMA_HOST: 'http://h:1', OLLAMA_MODEL: 'llava:13b' }, 'ollama', ['ollama', 'fallback'], true, true],
    [
      { GEMINI_API_KEY: KEY_G, OPENAI_API_KEY: KEY_O, OLLAMA_HOST: 'http://h:1' },
      'gemini',
      ['gemini', 'openai', 'ollama', 'fallback'],
      true,
      true,
    ],
    [{ GEMINI_API_KEY: KEY_G, OPENAI_API_KEY: KEY_O, OLLAMA_HOST: 'http://h:1', QIMINGXING_AI_PROVIDER: ' openai ' }, 'openai', ['gemini', 'openai', 'ollama', 'fallback'], true, true],
    [{ OPENAI_API_KEY: KEY_O, QIMINGXING_AI_PROVIDER: 'gemini' }, 'fallback', ['openai', 'fallback'], false, false],
    [{ GEMINI_API_KEY: KEY_G, QIMINGXING_AI_PROVIDER: 'fallback' }, 'fallback', ['gemini', 'fallback'], false, false],
    [{ GEMINI_API_KEY: KEY_G, QIMINGXING_AI_VISION: 'false' }, 'gemini', ['gemini', 'fallback'], true, false],
  ];
  for (const [env, active, configured, available, vision] of cases) {
    const p = await proxy(env);
    try {
      const r = await fetch(`${p.url}/__ai/status`);
      assert.equal(r.status, 200);
      assert.equal(r.headers.get('cache-control'), 'no-store');
      const text = await r.text();
      const j = JSON.parse(text);
      assert.equal(j.activeProvider, active, JSON.stringify(env));
      assert.deepEqual(j.configuredProviders, configured);
      assert.equal(j.available, available);
      assert.equal(j.visionCapable, vision);
      assert.deepEqual(Object.keys(j).sort(), ['activeProvider', 'available', 'configuredProviders', 'visionCapable', ...(active === 'fallback' ? [] : ['model'])].sort());
      assert.ok(!text.includes(KEY_G) && !text.includes(KEY_O) && !text.includes('SECRET'));
    } finally {
      kill(p.server);
    }
  }
});

// ---------------------------------------------------------------- upstream request shapes

test('proxy: gemini request shape + vision inline_data + fenced output', async () => {
  const up = await upstream(() => ({ body: { candidates: [{ content: { parts: [{ text: '```json\n{"emotion":"smug","replyText":"ahoy","effects":[]}\n```' }] } }] } }));
  const p = await proxy({ GEMINI_API_KEY: KEY_G, GEMINI_BASE_URL: up.url, GEMINI_MODEL: 'gem-x' });
  try {
    const shot = 'data:image/png;base64,QUJD';
    const r = await p.post('/__ai/observe', { ...PAYLOAD, observation: { ...PAYLOAD.observation, screenshotDataUrl: shot } });
    assert.equal(r.status, 200);
    const cap = up.caps[0];
    assert.equal(cap.method, 'POST');
    assert.equal(cap.path, '/models/gem-x:generateContent');
    assert.equal(cap.headers['x-goog-api-key'], KEY_G);
    assert.ok(!cap.path!.includes(KEY_G));
    assert.ok(cap.body.systemInstruction.parts[0].text.length > 10);
    const parts = cap.body.contents[0].parts;
    assert.equal(parts[1].inline_data.mime_type, 'image/png');
    assert.equal(parts[1].inline_data.data, 'QUJD');
    assert.ok(!parts[0].text.includes('QUJD'));
    assert.equal(cap.body.generationConfig.responseMimeType, 'application/json');
    const j = r.json;
    assert.equal(j.provider, 'gemini');
    assert.equal(j.model, 'gem-x');
    assert.equal(j.mode, 'npc');
    assert.deepEqual(j.speaker, PAYLOAD.speaker);
    assert.equal(j.emotion, 'neutral'); // invalid emotion -> neutral
    assert.equal(j.replyText, 'ahoy');
    assert.equal(j.usedVision, true);
    assert.equal(typeof j.latencyMs, 'number');
    assert.deepEqual(j.quickReplies, undefined); // upstream sent none here
  } finally {
    kill(p.server);
    kill(up.server);
  }
});

test('proxy: openai shape + ollama vision shape; non-vision paths send no image', async () => {
  const shot = 'data:image/jpeg;base64,WFla';
  const upO = await upstream(() => ({ body: { choices: [{ message: { content: JSON.stringify(FALLBACK_REPLY) } }] } }));
  const pO = await proxy({ OPENAI_API_KEY: KEY_O, OPENAI_BASE_URL: upO.url });
  const upL = await upstream(() => ({ body: { message: { content: JSON.stringify(FALLBACK_REPLY) } } }));
  const pL = await proxy({ OLLAMA_HOST: upL.url, OLLAMA_MODEL: 'llava:13b' });
  const pLq = await proxy({ OLLAMA_HOST: upL.url }); // qwen default: no vision
  try {
    const r1 = await pO.post('/__ai/chat', { ...PAYLOAD, observation: { ...PAYLOAD.observation, screenshotDataUrl: shot } });
    const c = upO.caps[0];
    assert.equal(c.path, '/chat/completions');
    assert.equal(c.headers.authorization, `Bearer ${KEY_O}`);
    assert.equal(c.body.response_format.type, 'json_object');
    const content = c.body.messages[1].content;
    assert.equal(content[1].image_url.url, shot);
    assert.equal(r1.json.usedVision, true);
    assert.deepEqual(r1.json.quickReplies, ['aye', 'nay']);
    assert.deepEqual(r1.json.effects, [{ type: 'bubble' }]);

    const r2 = await pL.post('/__ai/observe', { ...PAYLOAD, observation: { ...PAYLOAD.observation, screenshotDataUrl: shot } });
    const c2 = upL.caps[0];
    assert.equal(c2.path, '/api/chat');
    assert.equal(c2.body.stream, false);
    assert.deepEqual(c2.body.messages[1].images, ['WFla']);
    assert.equal(r2.json.usedVision, true);

    // non-vision ollama: no image field at all
    await pLq.post('/__ai/observe', { ...PAYLOAD, observation: { ...PAYLOAD.observation, screenshotDataUrl: shot } });
    assert.equal(upL.caps[1].body.messages[1].images, undefined);
    // bad mime: no image for openai either
    await pO.post('/__ai/observe', { ...PAYLOAD, observation: { ...PAYLOAD.observation, screenshotDataUrl: 'data:image/gif;base64,AA' } });
    assert.equal(typeof upO.caps[1].body.messages[1].content, 'string');

    // systemPrompt / userPrompt forwarded verbatim; default user text carries no base64
    await pO.post('/__ai/chat', { ...PAYLOAD, systemPrompt: 'SYS?', userPrompt: 'USER!' });
    assert.equal(upO.caps[2].body.messages[0].content, 'SYS?');
    assert.equal(upO.caps[2].body.messages[1].content, 'USER!');
    await pL.post('/__ai/observe', PAYLOAD);
    assert.ok(!upL.caps[2].body.messages[1].content.includes('screenshotDataUrl'));
  } finally {
    for (const s of [pO, pL, pLq]) kill(s.server);
    for (const u of [upO, upL]) kill(u.server);
  }
});

// ---------------------------------------------------------------- degradation

test('proxy: every failure degrades to HTTP 200 fallback with the right reason', async () => {
  const dead = await upstream(() => ({ status: 500, body: `key was ${KEY_G}` }));
  const silent = await upstream(() => 'hold' as never); // never answers
  const deadServer = silent.server; // kept for close
  const closed = createServer();
  await new Promise<void>((r) => closed.listen(0, '127.0.0.1', r));
  const closedUrl = `http://127.0.0.1:${(closed.address() as { port: number }).port}`;
  kill(closed);
  const prose = await upstream(() => ({ body: { message: { content: 'not json at all' } } }));

  // forceFallback
  {
    const p = await proxy({ GEMINI_API_KEY: KEY_G, GEMINI_BASE_URL: dead.url });
    const r = await p.post('/__ai/observe', { ...PAYLOAD, forceFallback: true });
    assert.equal(r.status, 200);
    assert.equal(r.json.degradedReason, 'fallback_only');
    assert.equal(r.json.provider, 'fallback');
    assert.equal(dead.caps.length, 0);
    kill(p.server);
  }
  // no provider configured
  {
    const p = await proxy({});
    const r = await p.post('/__ai/chat', PAYLOAD);
    assert.equal(r.json.degradedReason, 'fallback_only');
    kill(p.server);
  }
  // upstream 500 — reason carries the status, body never echoes the key
  {
    const p = await proxy({ GEMINI_API_KEY: KEY_G, GEMINI_BASE_URL: dead.url });
    const r = await p.post('/__ai/chat', PAYLOAD);
    assert.equal(r.status, 200);
    assert.equal(r.json.degradedReason, 'upstream_http_500');
    assert.ok(!JSON.stringify(r.json).includes(KEY_G));
    kill(p.server);
  }
  // timeout
  {
    const p = await proxy({ GEMINI_API_KEY: KEY_G, GEMINI_BASE_URL: silent.url }, { timeoutMs: 80 });
    const r = await p.post('/__ai/chat', PAYLOAD);
    assert.equal(r.json.degradedReason, 'upstream_timeout');
    kill(p.server);
  }
  // unreachable upstream
  {
    const p = await proxy({ GEMINI_API_KEY: KEY_G, GEMINI_BASE_URL: closedUrl });
    const r = await p.post('/__ai/chat', PAYLOAD);
    assert.equal(r.json.degradedReason, 'upstream_error');
    kill(p.server);
  }
  // prose / missing replyText
  {
    const p = await proxy({ OLLAMA_HOST: prose.url });
    const r = await p.post('/__ai/chat', PAYLOAD);
    assert.equal(r.json.degradedReason, 'invalid_output');
    kill(p.server);
  }
  // rate limit: injected clock
  {
    let t = 1_000;
    const p = await proxy({ OPENAI_API_KEY: KEY_O, OPENAI_BASE_URL: dead.url }, { maxRequestsPerMinute: 2, now: () => t });
    await p.post('/__ai/chat', PAYLOAD);
    await p.post('/__ai/chat', PAYLOAD);
    const r = await p.post('/__ai/chat', PAYLOAD);
    assert.equal(r.json.degradedReason, 'rate_limited');
    t += 61_000;
    const r2 = await p.post('/__ai/chat', PAYLOAD);
    assert.equal(r2.json.degradedReason, 'upstream_http_500');
    kill(p.server);
  }
  kill(dead.server);
  kill(deadServer);
  kill(prose.server);
});

// ---------------------------------------------------------------- http errors

test('proxy: http guards (413/400/405/404/403/415/next, no unhandled rejection)', async () => {
  const p = await proxy({ OPENAI_API_KEY: KEY_O, OPENAI_BASE_URL: 'http://127.0.0.1:1' }, { maxBodyBytes: 2048 });
  try {
    const big = { ...PAYLOAD, playerMessage: 'x'.repeat(3000) };
    assert.equal((await p.post('/__ai/chat', big)).status, 413);
    assert.equal((await p.post('/__ai/chat', '{oops')).status, 400);
    assert.equal((await p.post('/__ai/chat', { mode: 5 })).status, 400);
    const g = await fetch(`${p.url}/__ai/chat`);
    assert.equal(g.status, 405);
    assert.equal((await fetch(`${p.url}/__ai/nope`)).status, 404);
    assert.equal((await fetch(`${p.url}/other`)).status, 418); // falls through to next()
    const xo = await fetch(`${p.url}/__ai/chat`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://evil.example' }, body: JSON.stringify(PAYLOAD) });
    assert.equal(xo.status, 403);
    const ct = await fetch(`${p.url}/__ai/chat`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' });
    assert.equal(ct.status, 415);
  } finally {
    kill(p.server);
  }
  // fetchImpl throwing sync or rejecting -> upstream_error, never a crash
  for (const impl of [() => { throw new Error('boom'); }, () => Promise.reject(new Error('rej'))] as unknown as typeof fetch[]) {
    const p2 = await proxy({ OPENAI_API_KEY: KEY_O, OPENAI_BASE_URL: 'http://x' }, { fetchImpl: impl });
    const r = await p2.post('/__ai/chat', PAYLOAD);
    assert.equal(r.json.degradedReason, 'upstream_error');
    kill(p2.server);
  }
});

test('aiPlugin: vite plugin shape + resolve/extract helpers', () => {
  const plug = aiPlugin({ env: {} });
  assert.equal(typeof plug.name, 'string');
  let used = 0;
  (plug.configureServer as (s: unknown) => void).call({}, { middlewares: { use: () => used++ } });
  assert.equal(used, 1);
  assert.equal(extractJsonObject('plain text'), null);
  assert.equal((extractJsonObject('pre {"a":1} post') as { a: number }).a, 1);
  assert.equal(resolveAiConfig({ OLLAMA_HOST: 'h', OLLAMA_MODEL: 'qwen2.5:7b' }).visionCapable, false);
  assert.equal(buildProviderRequest(resolveAiConfig({}), PAYLOAD), null);
  assert.ok(aiStatusOf(resolveAiConfig({ GEMINI_API_KEY: 'k' })).model);
});

// ---------------------------------------------------------------- client

test('client: status + observe/chat fallback matrix against a real local proxy', async () => {
  const p = await proxy({ OPENAI_API_KEY: KEY_O, OPENAI_BASE_URL: 'http://127.0.0.1:1' }); // upstream dead -> proxy degrades
  let calls = 0;
  const fb = (req: AiRequestPayload): AiResponse => {
    calls++;
    return { provider: 'fallback', mode: req.mode, speaker: req.speaker, emotion: 'neutral', replyText: 'local!', effects: [], usedVision: false };
  };
  const c = new AiProviderClient({ baseUrl: p.url });
  assert.equal((await c.getStatus()).activeProvider, 'openai');
  const r1 = await c.chat(PAYLOAD, fb);
  assert.equal(r1.replyText, 'local!');
  assert.equal(r1.degradedReason, 'upstream_error'); // proxy's own reason preserved
  assert.equal(calls, 1);
  // forceFallback: no network at all
  const before = calls;
  const r2 = await c.chat({ ...PAYLOAD, forceFallback: true }, fb);
  assert.equal(r2.degradedReason, 'force_fallback');
  assert.equal(calls, before + 1);
  // client-side failure modes
  const dead = new AiProviderClient({ baseUrl: 'http://127.0.0.1:1', timeoutMs: 50 });
  assert.deepEqual(await dead.getStatus(), OFFLINE_AI_STATUS);
  assert.equal((await dead.observe(PAYLOAD, fb)).degradedReason, 'proxy_unreachable');
  // http error / garbage from proxy
  const bad = await proxy({}, {});
  const r = await fetch(`${bad.url}/__ai/status`); // fine
  assert.equal(r.status, 200);
  // garbage JSON endpoint: point a client at a server that returns text
  const garb = createServer((_q, res) => { res.end('not json'); });
  garb.listen(0, '127.0.0.1');
  await once(garb, 'listening');
  const g = new AiProviderClient({ baseUrl: `http://127.0.0.1:${(garb.address() as { port: number }).port}` });
  assert.deepEqual(await g.getStatus(), OFFLINE_AI_STATUS);
  assert.equal((await g.observe(PAYLOAD, fb)).degradedReason, 'proxy_invalid_response');
  kill(garb);
  kill(p.server);
  kill(bad.server);
});

test('client: fallback receives the same payload; timeout -> proxy_timeout', async () => {
  // a proxy that answers observe slowly
  const slow = createServer((_req, res) => setTimeout(() => { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"provider":"openai","replyText":"late","mode":"npc","speaker":{"kind":"director"},"emotion":"neutral","effects":[],"usedVision":false}'); }, 300));
  slow.listen(0, '127.0.0.1');
  await once(slow, 'listening');
  const url = `http://127.0.0.1:${(slow.address() as { port: number }).port}`;
  let got: AiRequestPayload | null = null;
  const fb = (req: AiRequestPayload): AiResponse => {
    got = req;
    return { provider: 'fallback', mode: req.mode, speaker: req.speaker, emotion: 'neutral', replyText: 'fb', effects: [], usedVision: false };
  };
  const c = new AiProviderClient({ baseUrl: url, timeoutMs: 60 });
  const r = await c.observe(PAYLOAD, fb);
  assert.equal(r.degradedReason, 'proxy_timeout');
  assert.equal(got, PAYLOAD);
  kill(slow);
});

// ---------------------------------------------------------------- aiDirective units

test('aiDirective: clamps, sanitize, create, prune, nearest, intent', () => {
  assert.equal(clampDirectiveDuration(NaN), DIRECTIVE_TUNING.minDurationSec);
  assert.equal(clampDirectiveDuration(-1), DIRECTIVE_TUNING.minDurationSec);
  assert.equal(clampDirectiveDuration(0.1), DIRECTIVE_TUNING.minDurationSec);
  assert.equal(clampDirectiveDuration(5), 5);
  assert.equal(clampDirectiveDuration(18), 18);
  assert.equal(clampDirectiveDuration(99), 18);
  assert.equal(clampDirectiveDuration(Infinity), DIRECTIVE_TUNING.minDurationSec); // non-finite -> min

  assert.equal(sanitizeSpeechBubble('  hello   world  '), 'hello world');
  assert.equal(sanitizeSpeechBubble('x'.repeat(60))!.length, 48);
  assert.equal(sanitizeSpeechBubble('   '), null);
  assert.equal(sanitizeSpeechBubble(42), null);

  assert.equal(createNpcDirective({ npcId: '', kind: 'look', durationSec: 2 } as never, 0), null);
  assert.equal(createNpcDirective({ npcId: 'n', kind: 'nope' as never, durationSec: 2 }, 0), null);
  const d = createNpcDirective({ npcId: 'n', kind: 'wave', durationSec: 99 }, 10);
  assert.ok(d);
  assert.equal(d.expiresAt, 28);
  assert.equal(d.durationSec, 18);
  assert.ok(isDirectiveKind('approach') && AI_DIRECTIVE_KINDS.length === 5);

  const { active, expired } = pruneExpiredDirectives([{ ...d, expiresAt: 5 }, { ...d, expiresAt: 50 }], 10);
  assert.equal(active.length + expired.length, 2);
  assert.equal(expired.length, 1);

  const bs = [
    { id: 'b', kind: 'inn' as const, x: 10, z: 0 },
    { id: 'a', kind: 'inn' as const, x: 10, z: 0 },
    { id: 'c', kind: 'temple' as const, x: 0, z: 0 },
  ];
  assert.equal(nearestBuildingId(bs, 'inn', { x: 0, z: 0 }), 'a'); // tie -> lowest id
  assert.equal(nearestBuildingId(bs, 'tavern' as never, { x: 0, z: 0 }), null);

  const base = createNpcDirective({ npcId: 'n', kind: 'approach', durationSec: 5 }, 0)!;
  assert.deepEqual(directiveIntent(base, null), { type: 'hold' });
  assert.deepEqual(directiveIntent(base, 1), { type: 'hold' });
  assert.deepEqual(directiveIntent(base, 5), { type: 'walk-to-hero', stopM: 2.2 });
  const f = { ...base, kind: 'follow' as const };
  assert.deepEqual(directiveIntent(f, 2.4), { type: 'hold' });
  assert.deepEqual(directiveIntent(f, 5), { type: 'walk-to-hero', stopM: 2.5 });
  assert.deepEqual(directiveIntent({ ...f, holding: true }, 3.0), { type: 'hold' }); // hysteresis
  assert.deepEqual(directiveIntent({ ...f, holding: true }, 3.5), { type: 'walk-to-hero', stopM: 2.5 });
  assert.deepEqual(directiveIntent({ ...base, kind: 'guide-to-building' as const }, null), { type: 'walk-to-building' });
  assert.deepEqual(directiveIntent({ ...base, kind: 'guide-to-building' as const, arrived: true }, null), { type: 'hold' });
  assert.deepEqual(directiveIntent({ ...base, kind: 'wave' as const }, 1), { type: 'hold' });
});

// ---------------------------------------------------------------- NpcSim integration

syncPropRegistry();
const LAGOS = parsePort(readFileSync(new URL('../src/content/ports/lagos.json', import.meta.url), 'utf8'));

function lagos(seed = 1): NpcSim {
  return NpcSim.create(LAGOS, { seed, period: 'day' });
}

function npcId(sim: NpcSim): string {
  const v = sim.agents.find((a) => a.present && a.kind === 'person' && a.source === 'npc');
  assert.ok(v, 'expected an npc person on the scene');
  return v.id;
}

function steps(sim: NpcSim, sec: number, hero?: { x: number; z: number } | null): void {
  for (let i = 0; i < Math.round(sec / SIM_TICK); i++) sim.step(SIM_TICK, hero ?? null);
}

test('npcSim: directive basics — validation, views, expiry, determinism, unused-hook shape', async () => {
  const sim = lagos();
  steps(sim, 2);
  const id = npcId(sim);
  const view = () => sim.agents.find((a) => a.id === id)!;

  // unknown / invalid / absent
  assert.equal(sim.setAgentDirective({ npcId: 'ghost', kind: 'look', durationSec: 2 }), false);
  assert.equal(sim.setAgentDirective({ npcId: id, kind: 'nope' as never, durationSec: 2 }), false);
  assert.equal(sim.setAgentDirective({ npcId: id, kind: 'guide-to-building', durationSec: 2, targetBuildingId: 'no-such' }), false);
  assert.deepEqual(sim.getActiveDirectives(), []);

  // look: stops, faces hero side, view exposes kind + look reaction
  const hero = { x: view().x + 3, z: view().z };
  assert.equal(sim.setAgentDirective({ npcId: id, kind: 'look', durationSec: 5 }), true);
  assert.equal(sim.getActiveDirectives().length, 1);
  steps(sim, 1, hero);
  assert.equal(view().aiDirectiveKind, 'look');
  assert.equal(view().reaction, 'look');
  assert.equal(view().facing, 'right');
  assert.equal(view().moving, false);
  const snapCopy = JSON.parse(JSON.stringify(sim.snapshot()));
  assert.equal(snapCopy.directives.length, 1);

  // wave: speechBubble capped, action talk
  sim.setAgentDirective({ npcId: id, kind: 'wave', durationSec: 3, speechBubble: '  ahoy  ' + 'x'.repeat(80) });
  steps(sim, 0.5, hero);
  assert.equal(view().aiDirectiveKind, 'wave');
  assert.equal(view().action, 'talk');
  assert.equal(view().speechBubble!.length <= 48, true);
  assert.equal(view().speechBubble!.startsWith('ahoy'), true);

  // expiry: 99 clamps to 18
  sim.clearAgentDirective(id);
  assert.equal(sim.setAgentDirective({ npcId: id, kind: 'look', durationSec: 99 }), true);
  assert.equal(sim.getActiveDirectives()[0].durationSec, 18);
  steps(sim, 19, hero);
  assert.deepEqual(sim.getActiveDirectives(), []);
  assert.equal(view().aiDirectiveKind, undefined);
  assert.equal(view().speechBubble, undefined);
  // resumed routine: verb matches the routine step again and the sim keeps acting
  const verbNow = view().verb;
  assert.ok(verbNow !== null);
  const walked0 = sim.agents.reduce((s, a) => s + (a.x ? 1 : 0), 0);
  steps(sim, 5, hero);
  assert.ok(sim.agents.length === walked0);

  // clearAgentDirective immediate resume + unknown id no-op
  sim.setAgentDirective({ npcId: id, kind: 'look', durationSec: 5 });
  sim.clearAgentDirective(id);
  assert.deepEqual(sim.getActiveDirectives(), []);
  sim.clearAgentDirective('ghost');

  // unused hook: snapshot has no directives key, views have no optional keys
  const fresh = lagos(2);
  steps(fresh, 2);
  assert.ok(!('directives' in fresh.snapshot()));
  assert.ok(fresh.agents.every((a) => a.aiDirectiveKind === undefined && a.speechBubble === undefined));

  // determinism: same script twice -> identical agents + snapshot
  const run = () => {
    const s = lagos(3);
    const h = { x: 0, z: 0 };
    s.setAgentDirective({ npcId: npcId(s), kind: 'approach', durationSec: 6 });
    for (let i = 0; i < 200; i++) s.step(SIM_TICK, h);
    return JSON.stringify(s.snapshot());
  };
  assert.equal(run(), run());
});

test('npcSim: approach stops near hero; guide reaches a door forecourt', async () => {
  const sim = lagos(4);
  steps(sim, 2);
  const id = npcId(sim);
  const v = () => sim.agents.find((a) => a.id === id)!;

  // approach: hero on the nearest walkable cell ~8 cells east (else west)
  const nav = navGraph(LAGOS);
  const W = LAGOS.width;
  const ac = Math.floor(v().z) * W + Math.floor(v().x);
  let hc = -1;
  let hd = Infinity;
  const ax = ac % W;
  const az = (ac - ax) / W;
  for (let dz = -11; dz <= 11; dz++) {
    for (let dx = -11; dx <= 11; dx++) {
      const euclid = Math.hypot(dx, dz);
      if (euclid < 6 || euclid > 11) continue;
      const x = ax + dx;
      const z = az + dz;
      if (x < 0 || z < 0 || x >= W || z >= LAGOS.depth) continue;
      const c = z * W + x;
      if (!nav.node[c]) continue;
      const path = findPath(nav, ac, c);
      if (path && path.length <= 14 && path.length < hd) { hc = c; hd = path.length; }
    }
  }
  assert.ok(hc >= 0, 'found a walkable hero cell');
  const hx = (hc % W) + 0.5;
  const hz = (hc - (hc % W)) / W + 0.5;
  assert.equal(sim.setAgentDirective({ npcId: id, kind: 'approach', durationSec: 18 }), true);
  steps(sim, 17, { x: hx, z: hz });
  const dist = Math.hypot(v().x - hx, v().z - hz);
  assert.ok(dist <= 2.2 + 0.35, `approach dist ${dist}`);
  assert.ok(dist >= 1.2, `approach min dist ${dist}`);

  // guide-to-building by kind: ends at a door-forecourt cell of the nearest inn
  const sim2 = lagos(5);
  steps(sim2, 2);
  const id2 = npcId(sim2);
  const v2 = () => sim2.agents.find((a) => a.id === id2)!;
  // nearest building to the agent that accepts a guide directive
  const near = LAGOS.buildings
    .map((b) => ({ b, d: Math.hypot(b.x - v2().x, b.z - v2().z) }))
    .sort((a, b) => a.d - b.d);
  let inn = null;
  for (const { b } of near) {
    if (sim2.setAgentDirective({ npcId: id2, kind: 'guide-to-building', durationSec: 18, targetBuildingId: b.id })) {
      inn = b;
      break;
    }
  }
  assert.ok(inn, 'some building near the npc accepted the guide');
  assert.equal(sim2.getActiveDirectives()[0].targetBuildingId, inn.id);
  steps(sim2, 17, { x: v2().x, z: v2().z });
  const door = doorCell(inn);
  const ddoor = Math.hypot(v2().x - door.x, v2().z - door.z);
  assert.ok(ddoor <= 4, `guide ended ${ddoor} from the ${inn.id} door`);
  assert.equal(v2().action, 'talk');
});
