// Board store and tool table against a temp board (QIMINGXING_BOARD_DIR-style override; never the default).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AGENTS, STATUSES } from '../tools/board/registry.ts';
import {
  BoardError,
  DEFAULT_BOARD_DIR,
  SCHEMA_VERSION,
  actorFromEnv,
  addComment,
  addRequest,
  answerQuestion,
  askQuestion,
  assignTask,
  boardDir,
  cancelTask,
  closeRequest,
  createTask,
  getTask,
  globsOverlap,
  handBack,
  inbox,
  listEvents,
  listRequests,
  postProgress,
  recordOutcome,
  reviewTask,
  startTask,
  updateTask,
  type Session,
} from '../tools/board/store.ts';
import { TOOLS, callTool, contextFromEnv, type ToolResult } from '../tools/board/tools.ts';
import { boardGuide, guideDigest } from '../tools/board/guide.ts';
import type { AgentId, ChannelId } from '../tools/board/registry.ts';

function tempDir(t: { after: (fn: () => void) => void }): string {
  const root = mkdtempSync(join(tmpdir(), 'board-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return join(root, 'board');
}
const as = (dir: string, actor: AgentId | null, channel: ChannelId = 'mcp'): Session => ({ dir, actor, channel });
const textOf = (r: ToolResult) => r.content.map((c) => c.text).join('\n');
function throwsCode(fn: () => unknown, code: string, re?: RegExp): void {
  assert.throws(fn, (e: unknown) => {
    assert.ok(e instanceof BoardError, String(e));
    assert.equal(e.code, code, e.message);
    if (re) assert.match(e.message, re);
    return true;
  });
}

test('registries: agents with roles and zh labels; statuses with zh labels', () => {
  assert.deepEqual(AGENTS.map((a) => [a.id, a.role]), [['claude', 'worker'], ['codex', 'worker'], ['antigravity', 'director'], ['owner', 'owner'], ['devin', 'worker']]);
  assert.equal(AGENTS[2].label, '总监·Antigravity');
  assert.deepEqual(STATUSES.map((s) => s.label), ['草稿', '已派发', '进行中', '已交回', '返工', '已验收', '已取消']);
});

test('board dir: env override, default under home; reads never create it', (t) => {
  assert.equal(boardDir({ QIMINGXING_BOARD_DIR: '/x/y' }), '/x/y');
  assert.match(boardDir({}), /\.qimingxing-board$/);
  assert.equal(boardDir({}), DEFAULT_BOARD_DIR);
  const dir = tempDir(t);
  const ctx = contextFromEnv({ QIMINGXING_BOARD_DIR: dir, QIMINGXING_BOARD_AGENT: 'codex' }, 'mcp');
  return Promise.all(['list_tasks', 'my_inbox', 'list_events'].map((n) => callTool(n, {}, ctx))).then((rs) => {
    for (const r of rs) assert.ok(!r.isError, textOf(r));
    assert.equal(existsSync(dir), false);
  });
});

test('identity: unknown or missing actor is read-only; MCP and CLI refuse owner; web accepts owner', (t) => {
  assert.equal(actorFromEnv({}, 'mcp').actor, null);
  assert.equal(actorFromEnv({ QIMINGXING_BOARD_AGENT: 'mallory' }, 'cli').actor, null);
  assert.equal(actorFromEnv({ QIMINGXING_BOARD_AGENT: 'owner' }, 'mcp').actor, null);
  assert.equal(actorFromEnv({ QIMINGXING_BOARD_AGENT: 'owner' }, 'cli').actor, null);
  assert.equal(actorFromEnv({ QIMINGXING_BOARD_AGENT: 'owner' }, 'web').actor, 'owner');
  assert.equal(actorFromEnv({ QIMINGXING_BOARD_AGENT: 'codex' }, 'cli').actor, 'codex');
  const dir = tempDir(t);
  const { rev } = createTask(as(dir, 'antigravity'), { title: '任务' });
  throwsCode(() => addComment(as(dir, null), 'T-001', rev, 'x'), 'denied', /只读/);
  // even if a caller hands the store owner directly, non-web channels are refused
  throwsCode(() => addComment(as(dir, 'owner', 'mcp'), 'T-001', rev, 'x'), 'denied', /网页/);
  throwsCode(() => addComment(as(dir, 'owner', 'cli'), 'T-001', rev, 'x'), 'denied', /网页/);
  throwsCode(() => addComment(as(dir, 'mallory' as AgentId), 'T-001', rev, 'x'), 'denied');
  assert.equal(addComment(as(dir, 'owner', 'web'), 'T-001', rev, '负责人留言').value.comments[0].channel, 'web');
});

test('permission matrix: worker, director, owner', (t) => {
  const dir = tempDir(t);
  const dirc = as(dir, 'antigravity');
  const codex = as(dir, 'codex');
  const claude = as(dir, 'claude');
  const devin = as(dir, 'devin');
  const owner = as(dir, 'owner', 'web');
  const rev = (id = 'T-001') => getTask(dir, id).rev;

  // workers and owner cannot create
  throwsCode(() => createTask(codex, { title: 'x' }), 'denied', /总监/);
  throwsCode(() => createTask(owner, { title: 'x' }), 'denied');
  createTask(dirc, { title: '给 codex', assignee: 'codex' });
  createTask(dirc, { title: '给 claude', assignee: 'claude' });
  createTask(dirc, { title: '给 devin', assignee: 'devin' });
  // devin is a worker like the others: no create, nothing on another worker's task, its own task works
  throwsCode(() => createTask(devin, { title: 'x' }), 'denied');
  throwsCode(() => startTask(devin, 'T-001', rev()), 'denied', /codex/);
  throwsCode(() => assignTask(devin, 'T-003', rev('T-003'), 'codex'), 'denied');
  throwsCode(() => startTask(codex, 'T-003', rev('T-003')), 'denied', /devin/);
  startTask(devin, 'T-003', rev('T-003'));
  handBack(devin, 'T-003', rev('T-003'), { report: '完成' });
  throwsCode(() => reviewTask(devin, 'T-003', rev('T-003'), 'accepted'), 'denied');
  throwsCode(() => answerQuestion(devin, 'T-003', rev('T-003'), 'Q1', 'x'), 'denied');

  // worker cannot act on another worker's task, nor change assignee / ownership / verdict
  throwsCode(() => startTask(claude, 'T-001', rev()), 'denied', /codex/);
  throwsCode(() => assignTask(codex, 'T-001', rev(), 'claude'), 'denied');
  throwsCode(() => updateTask(codex, 'T-001', rev(), { owns: ['**'] }), 'denied');
  throwsCode(() => cancelTask(codex, 'T-001', rev()), 'denied');
  startTask(codex, 'T-001', rev());
  postProgress(codex, 'T-001', rev(), '一半了');
  throwsCode(() => postProgress(claude, 'T-001', rev(), '冒充'), 'denied');
  askQuestion(codex, 'T-001', rev(), '用哪个颜色？');
  throwsCode(() => answerQuestion(claude, 'T-001', rev(), 'Q1', '红'), 'denied');
  throwsCode(() => answerQuestion(codex, 'T-001', rev(), 'Q1', '红'), 'denied');
  handBack(codex, 'T-001', rev(), { report: '做完了' });
  throwsCode(() => reviewTask(codex, 'T-001', rev(), 'accepted'), 'denied', /总监/);
  throwsCode(() => reviewTask(owner, 'T-001', rev(), 'accepted'), 'denied');
  // any identity may comment on any task
  addComment(claude, 'T-001', rev(), '我看到了');
  // "write as someone else" is impossible: identity is not an argument, and the schemas are strict
  return callTool('add_comment', { id: 'T-001', expectRev: rev(), text: 'x', actor: 'antigravity' }, { dir, actor: 'codex', channel: 'mcp', identityNote: '' }).then((r) => {
    assert.equal(r.isError, true);
    assert.match(textOf(r), /actor/);
    // owner: answer + comment + request; nothing else
    answerQuestion(owner, 'T-001', rev(), 'Q1', '蓝色');
    const q = getTask(dir, 'T-001').task.questions[0];
    assert.deepEqual([q.answer, q.answeredBy, q.channel], ['蓝色', 'owner', 'web']);
    throwsCode(() => askQuestion(owner, 'T-002', rev('T-002'), '?'), 'denied');
    throwsCode(() => startTask(owner, 'T-002', rev('T-002')), 'denied');
    const req = addRequest(owner, '请先做里斯本', 'T-002');
    assert.equal(req.value.id, 'R-001');
    throwsCode(() => addRequest(dirc, 'x'), 'denied');
    throwsCode(() => addRequest(as(dir, 'owner', 'mcp'), 'x'), 'denied');
    assert.deepEqual(inbox(dirc).requests.map((r) => r.request.id), ['R-001']);
    throwsCode(() => closeRequest(codex, 'R-001', req.rev), 'denied');
    closeRequest(dirc, 'R-001', req.rev, '已安排');
    assert.equal(listRequests(dir, { open: true }).length, 0);
    // director reviews and cancels
    reviewTask(dirc, 'T-001', rev(), 'accepted', '好');
    cancelTask(dirc, 'T-002', rev('T-002'), '不要了');
    assert.equal(getTask(dir, 'T-002').task.status, 'cancelled');
    // every write recorded actor and channel
    const ev = listEvents(dir).events;
    assert.ok(ev.some((e) => e.actor === 'owner' && e.channel === 'web' && e.action === 'answer'));
    assert.ok(ev.every((e) => e.actor && e.channel));
  });
});

test('state rules: start only when assigned/rework; hand back only in progress; rework needs notes', (t) => {
  const dir = tempDir(t);
  const d = as(dir, 'antigravity');
  const c = as(dir, 'codex');
  const rev = () => getTask(dir, 'T-001').rev;
  createTask(d, { title: '草稿' });
  throwsCode(() => startTask(c, 'T-001', rev()), 'denied'); // draft has no assignee
  assignTask(d, 'T-001', rev(), 'codex');
  throwsCode(() => handBack(c, 'T-001', rev(), { report: 'x' }), 'state');
  startTask(c, 'T-001', rev());
  throwsCode(() => startTask(c, 'T-001', rev()), 'state');
  handBack(c, 'T-001', rev(), { report: 'x' });
  throwsCode(() => reviewTask(d, 'T-001', rev(), 'rework'), 'invalid', /notes/);
  reviewTask(d, 'T-001', rev(), 'rework', '再改改');
  assert.equal(inbox(c).rework.length, 1);
  startTask(c, 'T-001', rev());
  assert.equal(getTask(dir, 'T-001').task.status, 'in_progress');
});

test('stale expectRev is rejected with the current rev; a missing expectRev too', (t) => {
  const dir = tempDir(t);
  const d = as(dir, 'antigravity');
  const first = createTask(d, { title: '任务' });
  const second = addComment(d, 'T-001', first.rev, 'one');
  assert.notEqual(first.rev, second.rev);
  assert.throws(
    () => addComment(d, 'T-001', first.rev, 'two'),
    (e: unknown) => e instanceof BoardError && e.code === 'stale' && e.currentRev === second.rev && /get_task/.test(e.message),
  );
  throwsCode(() => addComment(d, 'T-001', undefined as unknown as string, 'x'), 'invalid', /expectRev/);
  assert.equal(getTask(dir, 'T-001').task.comments.length, 1);
  return callTool('add_comment', { id: 'T-001', expectRev: first.rev, text: 'x' }, { dir, actor: 'antigravity', channel: 'mcp', identityNote: '' }).then((r) => {
    assert.equal(r.isError, true);
    assert.match(textOf(r), /\[stale\][\s\S]*current rev: [0-9a-f]{12}/);
  });
});

test('schema: an older program refuses to write a newer store; reads still work', (t) => {
  const dir = tempDir(t);
  const d = as(dir, 'antigravity');
  const { rev } = createTask(d, { title: '任务' });
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'schema.json'), 'utf8')), { version: SCHEMA_VERSION });
  writeFileSync(join(dir, 'schema.json'), JSON.stringify({ version: SCHEMA_VERSION + 1 }));
  throwsCode(() => addComment(d, 'T-001', rev, 'x'), 'schema', /拒绝写入/);
  throwsCode(() => createTask(d, { title: 'y' }), 'schema');
  assert.equal(getTask(dir, 'T-001').rev, rev);
  // and the same program pretending to be older (test hook) against a current store
  writeFileSync(join(dir, 'schema.json'), JSON.stringify({ version: SCHEMA_VERSION }));
  throwsCode(() => addComment(d, 'T-001', rev, 'x', { schemaVersion: SCHEMA_VERSION - 1 }), 'schema');
  addComment(d, 'T-001', rev, 'ok');
});

test('glob overlap heuristic is segment-aware', () => {
  const yes = [
    ['tools/board/**', 'tools/board/store.ts'],
    ['tools/board', 'tools/board/store.ts'],
    ['src/port/**', 'src/port/*.ts'],
    ['./src/a/', 'src/a/b.ts'],
    ['src/p*', 'src/port/x.ts'],
    ['**', 'anything/at/all'],
  ];
  const no = [
    ['src/port/**', 'src/portal/x.ts'],
    ['tools/board/**', 'tools/port-mcp/**'],
    ['a/b.ts', 'a/bc.ts'],
    ['src/a*', 'src/b*'],
  ];
  for (const [a, b] of yes) assert.ok(globsOverlap(a, b) && globsOverlap(b, a), `${a} ~ ${b}`);
  for (const [a, b] of no) assert.ok(!globsOverlap(a, b) && !globsOverlap(b, a), `${a} !~ ${b}`);
});

test('collision warning on assign and on owns change, only among active tasks in the same workdir', (t) => {
  const dir = tempDir(t);
  const d = as(dir, 'antigravity');
  const W = '/Users/x/qimingxing';
  createTask(d, { title: '看板', assignee: 'codex', workdir: W, owns: ['tools/board/**'] });
  // other workdir: no warning
  assert.deepEqual(createTask(d, { title: '另一克隆', assignee: 'codex', workdir: '/Users/x/qimingxing-world', owns: ['tools/board/**'] }).warnings, []);
  // draft: no check yet; assigning it warns and names the other task
  const draft = createTask(d, { title: '网页', workdir: `${W}/`, owns: ['tools/board/web/**', 'src/web/**'] });
  assert.deepEqual(draft.warnings, []);
  const a = assignTask(d, 'T-003', draft.rev, 'claude');
  assert.equal(a.warnings.length, 1);
  assert.match(a.warnings[0], /T-001「看板」.*tools\/board\/web\/\*\* ↔ tools\/board\/\*\*/);
  // moving owns away clears it; moving back warns again
  const u = updateTask(d, 'T-003', a.rev, { owns: ['src/web/**'] });
  assert.deepEqual(u.warnings, []);
  assert.equal(updateTask(d, 'T-003', u.rev, { owns: ['tools/board/server.ts'] }).warnings.length, 1);
  // finished tasks do not count
  cancelTask(d, 'T-001', getTask(dir, 'T-001').rev);
  assert.deepEqual(updateTask(d, 'T-003', getTask(dir, 'T-003').rev, { owns: ['tools/board/**'] }).warnings, []);
});

test('inbox: per role', (t) => {
  const dir = tempDir(t);
  const d = as(dir, 'antigravity');
  const c = as(dir, 'codex');
  const rev = (id: string) => getTask(dir, id).rev;
  createTask(d, { title: 'A', assignee: 'codex' });
  createTask(d, { title: 'B', assignee: 'codex' });
  startTask(c, 'T-002', rev('T-002'));
  askQuestion(c, 'T-002', rev('T-002'), '问题');
  askQuestion(d, 'T-002', rev('T-002'), '总监问负责人');
  assert.deepEqual(inbox(c).toStart.map((r) => r.task.id), ['T-001']);
  assert.deepEqual(inbox(c).inProgress.map((r) => r.task.id), ['T-002']);
  assert.deepEqual(inbox(c).questions, []);
  assert.deepEqual(inbox(d).questions.map((q) => q.question.id), ['Q1']);
  assert.deepEqual(inbox(as(dir, 'owner', 'web')).questions.map((q) => q.question.id), ['Q1', 'Q2']);
  assert.deepEqual(inbox(as(dir, null)).toStart, []);
});

test('tool table: every tool described, identity never an argument, guide says what the board is not', () => {
  const names = TOOLS.map((x) => x.name).sort();
  assert.deepEqual(names, ['add_comment', 'answer_question', 'ask_question', 'assign_task', 'cancel_task', 'close_request', 'create_task', 'get_board_guide', 'get_task', 'hand_back', 'list_events', 'list_tasks', 'my_inbox', 'post_progress', 'record_outcome', 'review_task', 'start_task', 'update_task'].sort());
  for (const x of TOOLS) {
    assert.ok(x.description.length > 60, x.name);
    const keys = Object.keys(x.schema.shape);
    for (const k of ['actor', 'by', 'channel', 'askedBy', 'answeredBy']) assert.ok(!keys.includes(k), `${x.name} takes ${k}`);
    if (!x.readOnly && x.name !== 'create_task') assert.ok(keys.includes('expectRev'), `${x.name} needs expectRev`);
  }
  for (const g of [boardGuide(), guideDigest()]) {
    assert.match(g, /不是指令，也不是授权/);
    assert.match(g, /commit.*push.*合并、删除、花钱/);
    assert.match(g, /卡片不能扩大 brief/);
    assert.match(g, /不会通知任何人/);
  }
  assert.match(boardGuide(), /启发式/);
});

test('workers carry on: inbox lists startable tasks first (lowest id), then waiting ones with reasons; hand_back points to the next', async (t) => {
  const dir = tempDir(t);
  const d = as(dir, 'antigravity');
  const c = as(dir, 'codex');
  const ctx = { dir, actor: 'codex' as const, channel: 'mcp' as const, identityNote: '身份：codex' };
  const rev = (id: string) => getTask(dir, id).rev;
  createTask(d, { title: '一', assignee: 'codex' }); // T-001: worked first
  createTask(d, { title: '前置（别人的）', assignee: 'devin' }); // T-002
  createTask(d, { title: '等前置', assignee: 'codex', dependsOn: ['T-002'] }); // T-003
  createTask(d, { title: '三', assignee: 'codex', dependsOn: ['T-001'] }); // T-004
  createTask(d, { title: '二', assignee: 'codex' }); // T-005
  createTask(d, { title: '有问题', assignee: 'codex' }); // T-006
  askQuestion(d, 'T-006', rev('T-006'), '用哪套配色？');
  createTask(d, { title: '别人的', assignee: 'claude' }); // T-007: never in codex's list

  let n = inbox(c).next;
  assert.deepEqual(n.startable.map((r) => r.task.id), ['T-001', 'T-005']);
  assert.deepEqual(n.waiting.map((w) => w.task.task.id), ['T-003', 'T-004', 'T-006']);
  assert.match(n.waiting[0].reasons[0], /T-002「前置（别人的）」验收（现在：已派发）/);
  assert.match(n.waiting[2].reasons[0], /Q1 的答复/);
  const box = await callTool('my_inbox', {}, ctx);
  const s = textOf(box);
  assert.ok(s.indexOf('可以开工') < s.indexOf('还在等') && s.indexOf('T-001') < s.indexOf('T-005') && s.indexOf('T-005') < s.indexOf('T-003'), s);
  assert.match(s, /等：等问题 Q1 的答复/);

  startTask(c, 'T-001', rev('T-001'));
  let h = await callTool('hand_back', { id: 'T-001', expectRev: rev('T-001'), report: '完成' }, ctx);
  assert.match(textOf(h).split('\n').at(-1)!, /^下一张：T-005「二」（已派发，rev [0-9a-f]{12}）/);
  // T-004 needs T-001 accepted, not just handed back
  assert.deepEqual(inbox(c).next.startable.map((r) => r.task.id), ['T-005']);
  reviewTask(d, 'T-001', rev('T-001'), 'accepted');
  n = inbox(c).next;
  assert.deepEqual(n.startable.map((r) => r.task.id), ['T-004', 'T-005']);
  for (const id of ['T-004', 'T-005']) {
    startTask(c, id, rev(id));
    h = await callTool('hand_back', { id, expectRev: rev(id), report: '完成' }, ctx);
  }
  // only waiting tasks left: stop, and say what the first one waits on
  assert.match(textOf(h).split('\n').at(-1)!, /^没有下一张，可以停了（T-003 还在等：等前置任务 T-002/);
  cancelTask(d, 'T-003', rev('T-003'));
  cancelTask(d, 'T-006', rev('T-006'));
  assert.equal(textOf(await callTool('my_inbox', {}, ctx)).includes('T-007'), false);
  const { nextPointer } = await import('../tools/board/tools.ts');
  assert.equal(nextPointer(ctx), '没有下一张，可以停了');
});

test('guide and digest: workers carry on, one task many deliverables, never widens a brief, 30-minute patrol', () => {
  for (const g of [boardGuide(), guideDigest()]) {
    assert.match(g, /按编号从小到大/);
    assert.match(g, /11 张精灵图/);
    assert.match(g, /永远不扩大 brief/);
    assert.match(g, /30 分钟/);
  }
});

test('代记: director records start and outcome on behalf of the assignee; workers cannot; the record says so', async (t) => {
  const dir = tempDir(t);
  const d = as(dir, 'antigravity');
  const c = as(dir, 'codex');
  const rev = (id: string) => getTask(dir, id).rev;
  createTask(d, { title: '看板之前的活', assignee: 'codex' });
  createTask(d, { title: '连不上看板', assignee: 'devin' });
  createTask(d, { title: '自己交回的', assignee: 'codex' });
  const outcome = { report: 'Codex 已完成；总监复查通过', commit: '5e70d84', branch: 'world-rivers', result: 'accepted' as const };
  // workers (even the assignee) and the owner cannot
  throwsCode(() => recordOutcome(c, 'T-001', rev('T-001'), outcome), 'denied', /总监/);
  throwsCode(() => recordOutcome(as(dir, 'owner', 'web'), 'T-001', rev('T-001'), outcome), 'denied');
  throwsCode(() => startTask(c, 'T-002', rev('T-002'), { onBehalf: true }), 'denied');
  throwsCode(() => recordOutcome(d, 'T-001', rev('T-001'), { ...outcome, result: 'rework' }), 'invalid', /notes/);
  // close on behalf straight from 已派发
  const r = recordOutcome(d, 'T-001', rev('T-001'), outcome);
  const tk = r.value;
  assert.equal(tk.status, 'accepted');
  assert.deepEqual([tk.handback!.by, tk.handback!.onBehalfOf, tk.handback!.commit, tk.handback!.branch], ['antigravity', 'codex', '5e70d84', 'world-rivers']);
  assert.deepEqual([tk.verdict!.by, tk.verdict!.result], ['antigravity', 'accepted']);
  throwsCode(() => recordOutcome(d, 'T-001', r.rev, outcome), 'state'); // finished
  // start on behalf
  const s1 = startTask(d, 'T-002', rev('T-002'), { onBehalf: true });
  assert.equal(s1.value.status, 'in_progress');
  assert.match(s1.value.progress[0].text, /^代记：总监·Antigravity 记录 Devin 已开工/);
  // a real hand-back goes through review_task, not record_outcome
  startTask(c, 'T-003', rev('T-003'));
  handBack(c, 'T-003', rev('T-003'), { report: '完成' });
  throwsCode(() => recordOutcome(d, 'T-003', rev('T-003'), outcome), 'state', /review_task/);
  // the audit trail says 代记 and on whose behalf
  const ev = listEvents(dir).events.filter((e) => e.action.startsWith('代记'));
  assert.deepEqual(ev.map((e) => [e.task, e.action, e.actor, e.onBehalfOf]), [
    ['T-001', '代记:handback+review:accepted', 'antigravity', 'codex'],
    ['T-002', '代记:start', 'antigravity', 'devin'],
  ]);
  const ctx = { dir, actor: 'antigravity' as const, channel: 'mcp' as const, identityNote: '' };
  assert.match(textOf(await callTool('get_task', { id: 'T-001' }, ctx)), /handback: \[antigravity 代记，替 codex /);
  assert.equal((await callTool('record_outcome', { id: 'T-002', expectRev: rev('T-002'), report: 'x', result: 'accepted' }, { ...ctx, actor: 'codex' })).isError, true);
  const ok = await callTool('record_outcome', { id: 'T-002', expectRev: rev('T-002'), report: 'Devin 做完了', result: 'accepted' }, ctx);
  assert.match(textOf(ok), /代记/);
});

test('director inbox: tasks assigned to a worker and not started for more than 30 minutes', (t) => {
  const dir = tempDir(t);
  const d = as(dir, 'antigravity');
  createTask(d, { title: '早派的', assignee: 'codex' });
  createTask(d, { title: '总监自己的', assignee: 'antigravity' });
  const draft = createTask(d, { title: '后派的' });
  assignTask(d, 'T-003', draft.rev, 'devin');
  startTask(as(dir, 'codex'), 'T-001', getTask(dir, 'T-001').rev);
  createTask(d, { title: '又一个', assignee: 'claude' });
  const soon = Date.now() + 10 * 60_000;
  const later = Date.now() + 31 * 60_000;
  assert.deepEqual(inbox(d, soon).unstarted, []);
  assert.deepEqual(inbox(d, later).unstarted.map((r) => r.task.id), ['T-003', 'T-004']); // not T-001 (started), not T-002 (director's own)
  assert.deepEqual(inbox(as(dir, 'codex'), later).unstarted, []);
  assert.equal(getTask(dir, 'T-003').task.assignedAt !== undefined, true);
});
