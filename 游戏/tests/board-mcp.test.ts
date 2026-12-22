// End to end: the real stdio server (tools/board/server.ts) with the MCP SDK client, one server
// process per identity like real clients; then the same round trip through the CLI.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const SERVER = fileURLToPath(new URL('../tools/board/server.ts', import.meta.url));
const CLI = fileURLToPath(new URL('../tools/board/cli.ts', import.meta.url));
type Block = { type: string; text?: string };
const textOf = (r: object) => (((r as { content?: unknown }).content ?? []) as Block[]).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
const revIn = (s: string) => /rev:? ([0-9a-f]{12})/.exec(s)?.[1] ?? '';

function baseEnv(dir: string, agent?: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined && k !== 'QIMINGXING_BOARD_AGENT') env[k] = v;
  env.QIMINGXING_BOARD_DIR = dir;
  if (agent) env.QIMINGXING_BOARD_AGENT = agent;
  return env;
}

function temp(t: { after: (fn: () => void) => void }) {
  const root = mkdtempSync(join(tmpdir(), 'board-e2e-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return { dir: join(root, 'board'), cwd: root };
}

test('stdio server: director creates and assigns → worker starts and asks → director answers → worker hands back → director accepts', { timeout: 60_000 }, async (t) => {
  const { dir, cwd } = temp(t);
  const connect = async (agent?: string) => {
    const client = new Client({ name: `board-e2e-${agent ?? 'anon'}`, version: '0.0.0' });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [SERVER], cwd, env: baseEnv(dir, agent), stderr: 'pipe' }));
    t.after(() => client.close());
    return async (name: string, args: Record<string, unknown> = {}) => {
      const r = await client.callTool({ name, arguments: args });
      return { text: textOf(r), isError: r.isError === true };
    };
  };
  const director = await connect('antigravity');
  const codex = await connect('codex');
  const owner = await connect('owner');
  const anon = await connect();
  // startup and reads do not create the board
  assert.match((await anon('list_tasks')).text, /没有符合条件/);
  assert.equal(existsSync(dir), false);

  const ok = (r: { text: string; isError: boolean }) => {
    assert.ok(!r.isError, r.text);
    return r.text;
  };
  let rev = revIn(ok(await director('create_task', { title: '看板烟雾测试', assignee: 'codex', workdir: '/tmp/clone', owns: ['tools/board/**'], acceptance: ['npm run verify'], brief: { ref: 'docs/brief.md' } })));
  assert.match(ok(await codex('my_inbox')), /可以开工[\s\S]*T-001/);
  rev = revIn(ok(await codex('start_task', { id: 'T-001', expectRev: rev })));
  rev = revIn(ok(await codex('ask_question', { id: 'T-001', expectRev: rev, text: '按钮用中文吗？' })));
  assert.match(ok(await director('list_tasks', { waiting: true })), /T-001 {2}进行中·等答复/);
  assert.match(ok(await director('my_inbox')), /待你回答[\s\S]*T-001 Q1 \[codex\]/);
  // the MCP channel never acts as owner; unknown identity is read-only
  for (const who of [owner, anon]) {
    const r = await who('add_comment', { id: 'T-001', expectRev: rev, text: 'x' });
    assert.ok(r.isError);
    assert.match(r.text, /\[denied\]/);
  }
  rev = revIn(ok(await director('answer_question', { id: 'T-001', expectRev: rev, questionId: 'Q1', answer: '是，全部中文' })));
  const hb = ok(await codex('hand_back', { id: 'T-001', expectRev: rev, report: '完成；verify 通过', commit: 'abc1234', proofs: ['/tmp/shot.png'] }));
  assert.equal(hb.split('\n').at(-1), '没有下一张，可以停了');
  rev = revIn(hb);
  // a worker cannot review
  assert.ok((await codex('review_task', { id: 'T-001', expectRev: rev, result: 'accepted' })).isError);
  const accepted = ok(await director('review_task', { id: 'T-001', expectRev: rev, result: 'accepted', notes: '好' }));
  assert.match(accepted, /已验收/);
  const card = ok(await director('get_task', { id: 'T-001' }));
  for (const re of [/status: accepted（已验收）/, /Q1 \[codex .*\] 按钮用中文吗？/, /→ \[antigravity via mcp .*\] 是，全部中文/, /commit abc1234/, /verdict: accepted by antigravity/]) assert.match(card, re);
  const ev = ok(await anon('list_events', { task: 'T-001' }));
  assert.deepEqual(ev.split('\n').map((l) => l.split(/\s{2}/)[3]), ['create', 'start', 'ask', 'answer', 'handback', 'review:accepted']);
  assert.ok(ev.split('\n').every((l) => /(antigravity|codex)\/mcp/.test(l)));
});

test('CLI: the same round trip, --file for long text, exit codes', { timeout: 60_000 }, (t) => {
  const { dir, cwd } = temp(t);
  const cli = (agent: string | undefined, ...args: string[]) => {
    const r = spawnSync(process.execPath, [CLI, ...args], { cwd, env: baseEnv(dir, agent), encoding: 'utf8' });
    return { out: r.stdout, err: r.stderr, code: r.status };
  };
  const ok = (r: { out: string; err: string; code: number | null }) => {
    assert.equal(r.code, 0, r.out + r.err);
    return r.out;
  };
  const report = join(cwd, 'report.md');
  writeFileSync(report, '## 交回\n- 做完了\n- 截图见 proofs');
  let rev = revIn(ok(cli('antigravity', 'create_task', JSON.stringify({ title: '命令行往返', assignee: 'codex' }))));
  rev = revIn(ok(cli('codex', 'start_task', JSON.stringify({ id: 'T-001', expectRev: rev }))));
  rev = revIn(ok(cli('codex', 'ask_question', JSON.stringify({ id: 'T-001', expectRev: rev, text: '要不要深色模式？' }))));
  assert.match(ok(cli(undefined, 'list_tasks')), /T-001 {2}进行中·等答复 {2}codex {2}命令行往返/);
  rev = revIn(ok(cli('antigravity', 'answer_question', JSON.stringify({ id: 'T-001', expectRev: rev, questionId: 'Q1', answer: '先不要' }))));
  rev = revIn(ok(cli('codex', 'hand_back', JSON.stringify({ id: 'T-001', expectRev: rev }), '--file', `report=${report}`)));
  const refused = cli('owner', 'review_task', JSON.stringify({ id: 'T-001', expectRev: rev, result: 'accepted' }));
  assert.equal(refused.code, 1);
  assert.match(refused.out, /\[denied\]/);
  assert.equal(cli('antigravity', 'add_comment', '{bad json').code, 2);
  ok(cli('antigravity', 'review_task', JSON.stringify({ id: 'T-001', expectRev: rev, result: 'accepted' })));
  const card = ok(cli(undefined, 'get_task', '{"id":"T-001"}'));
  assert.match(card, /status: accepted（已验收）/);
  assert.match(card, /## 交回\n {4}- 做完了/);
  assert.match(ok(cli(undefined, 'list_events')), /codex\/cli {2}T-001 {2}handback/);
});
