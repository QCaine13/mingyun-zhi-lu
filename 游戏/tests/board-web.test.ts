// The owner's web page server (tools/board/web/server.ts) against a temp board on an ephemeral port.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { askQuestion, closeRequest, createTask, getTask, handBack, listRequests, startTask, type Session } from '../tools/board/store.ts';
import { startWebServer, type WebServer } from '../tools/board/web/server.ts';
import { callTool } from '../tools/board/tools.ts';

async function setup(t: { after: (fn: () => unknown) => void }): Promise<{ dir: string; w: WebServer; origin: string }> {
  const root = mkdtempSync(join(tmpdir(), 'board-web-'));
  const dir = join(root, 'board');
  const d: Session = { dir, actor: 'antigravity', channel: 'cli' };
  const c: Session = { dir, actor: 'codex', channel: 'cli' };
  createTask(d, { title: '港口设计器', assignee: 'codex', workdir: '/w', owns: ['tools/port-mcp/**'] });
  createTask(d, { title: '设计器图标', assignee: 'devin', workdir: '/w', owns: ['tools/port-mcp/icons/*.png'] });
  startTask(c, 'T-001', getTask(dir, 'T-001').rev);
  askQuestion(c, 'T-001', getTask(dir, 'T-001').rev, '按钮放左边还是右边？');
  const w = await startWebServer({ dir, port: 0, pollMs: 50 });
  t.after(async () => {
    await w.close();
    rmSync(root, { recursive: true, force: true });
  });
  return { dir, w, origin: `http://127.0.0.1:${w.port}` };
}
const postJson = (w: WebServer, path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(new URL(path, w.url), { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

test('web: static page and the board snapshot (labels, waiting, collision warnings)', async (t) => {
  const { w } = await setup(t);
  const html = await (await fetch(w.url)).text();
  assert.match(html, /启明星 · 协调看板/);
  assert.match(html, /不会通知任何人/);
  assert.match(html, /提交、推送、合并、派工具干活/);
  for (const p of ['app.js', 'app.css']) assert.equal((await fetch(new URL(p, w.url))).status, 200);
  const r = await fetch(new URL('api/board', w.url));
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-security-policy') ?? '', /default-src 'self'/);
  const b = (await r.json()) as { tasks: { id: string; waiting: boolean; warnings: string[]; rev: string }[]; agents: { id: string; label: string }[]; events: unknown[] };
  assert.deepEqual(b.agents.map((a) => a.label), ['Claude', 'Codex', '总监·Antigravity', '负责人', 'Devin']);
  const [t1, t2] = b.tasks;
  assert.equal(t1.waiting, true);
  assert.match(t1.warnings[0], /T-002/);
  assert.match(t2.warnings[0], /T-001/);
  assert.equal(b.events.length, 4);
  assert.equal((await fetch(new URL('nope', w.url))).status, 404);
});

test('web: the three owner writes, recorded as owner via web', async (t) => {
  const { dir, w, origin } = await setup(t);
  const rev = () => getTask(dir, 'T-001').rev;
  let r = await postJson(w, '/api/tasks/T-001/answers', { expectRev: rev(), questionId: 'Q1', answer: '右边' }, { origin });
  assert.equal(r.status, 200, await r.clone().text());
  const q = getTask(dir, 'T-001').task.questions[0];
  assert.deepEqual([q.answer, q.answeredBy, q.channel], ['右边', 'owner', 'web']);
  r = await postJson(w, '/api/tasks/T-001/comments', { expectRev: rev(), text: '颜色再暖一点' }, { origin });
  assert.equal(r.status, 200);
  assert.equal(getTask(dir, 'T-001').task.comments.at(-1)!.by, 'owner');
  r = await postJson(w, '/api/requests', { text: '先做里斯本', task: 'T-001' }, { origin: `http://localhost:${w.port}` });
  assert.equal(r.status, 200);
  assert.equal(((await r.json()) as { id: string }).id, 'R-001');
  // the director closes it with close_request; the page shows the note
  const req = listRequests(dir)[0];
  const closed = await callTool('close_request', { id: 'R-001', expectRev: req.rev, note: '已排在下周' }, { dir, actor: 'antigravity', channel: 'mcp', identityNote: '' });
  assert.ok(!closed.isError, closed.content[0].text);
  const b = (await (await fetch(new URL('api/board', w.url))).json()) as { requests: { closed?: { note?: string } }[] };
  assert.equal(b.requests[0].closed?.note, '已排在下周');
  // stale rev => 409 with code stale
  r = await postJson(w, '/api/tasks/T-001/comments', { expectRev: 'aaaaaaaaaaaa', text: 'x' }, { origin });
  assert.equal(r.status, 409);
  assert.equal(((await r.json()) as { code: string }).code, 'stale');
  // a worker's question cannot be answered twice
  r = await postJson(w, '/api/tasks/T-001/answers', { expectRev: rev(), questionId: 'Q1', answer: '左边' }, { origin });
  assert.equal(r.status, 409);
});

test('web: cross-origin, missing origin, non-JSON and foreign Host are refused; non-owner actions do not exist', async (t) => {
  const { dir, w, origin } = await setup(t);
  const rev = getTask(dir, 'T-001').rev;
  const body = { expectRev: rev, text: 'x' };
  for (const headers of [{ origin: 'http://evil.example' }, { origin: 'http://127.0.0.1:1' }, {}, { origin: 'null' }] as Record<string, string>[]) {
    const r = await postJson(w, '/api/tasks/T-001/comments', body, headers);
    assert.equal(r.status, 403, JSON.stringify(headers));
  }
  const form = await fetch(new URL('/api/requests', w.url), { method: 'POST', headers: { origin, 'content-type': 'text/plain' }, body: JSON.stringify({ text: 'x' }) });
  assert.equal(form.status, 415);
  // DNS-rebinding style Host header
  const status = await new Promise<number>((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: w.port, path: '/api/board', headers: { host: `evil.example:${w.port}` } }, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on('error', reject);
    req.end();
  });
  assert.equal(status, 403);
  // director / worker actions have no route on the page
  const r1 = await postJson(w, '/api/tasks/T-001/review', { expectRev: rev, result: 'accepted' }, { origin });
  assert.equal(r1.status, 404);
  assert.match(((await r1.json()) as { error: string }).error, /总监在对话里做/);
  // and nothing was written by any refused request
  assert.equal(getTask(dir, 'T-001').rev, rev);
  assert.equal(listRequests(dir).length, 0);
  // the page cannot hand back for codex either (store refuses owner on worker actions)
  assert.throws(() => handBack({ dir, actor: 'owner', channel: 'web' }, 'T-001', rev, { report: 'x' }), /派给的是 codex/);
  assert.throws(() => closeRequest({ dir, actor: 'owner', channel: 'web' }, 'R-001', 'x'), /R-001/);
});

test('web: SSE stream announces a change after a board write', { timeout: 10_000 }, async (t) => {
  const { dir, w } = await setup(t);
  const ac = new AbortController();
  t.after(() => ac.abort());
  const res = await fetch(new URL('api/stream', w.url), { signal: ac.signal });
  assert.equal(res.headers.get('content-type'), 'text/event-stream; charset=utf-8');
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = '';
  const until = async (re: RegExp) => {
    while (!re.test(buf)) {
      const { value, done } = await reader.read();
      if (done) throw new Error('stream ended');
      buf += dec.decode(value);
    }
  };
  await until(/event: hello/);
  createTask({ dir, actor: 'antigravity', channel: 'cli' }, { title: '新任务' });
  await until(/event: change/);
});
