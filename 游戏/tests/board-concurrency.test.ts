// Board store under real parallel processes (not async tasks in one process): several node
// processes create tasks and update one shared task against one temp board.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createTask, getTask, listEvents, type Session } from '../tools/board/store.ts';

const STORE = pathToFileURL(fileURLToPath(new URL('../tools/board/store.ts', import.meta.url))).href;

// Child: wait for a shared start time, then do its work and print a JSON summary.
const CHILD = `
import { addComment, createTask, getTask, BoardError } from ${JSON.stringify(STORE)};
const [mode, dir, startAt, n, m, rev] = process.argv.slice(1);
const s = { dir, actor: 'antigravity', channel: 'cli' };
while (Date.now() < Number(startAt)) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1);
const out = { ok: 0, stale: 0, ids: [] };
if (mode === 'race') {
  try { addComment(s, 'T-001', rev, 'race ' + process.pid); out.ok++; }
  catch (e) { if (e instanceof BoardError && e.code === 'stale') out.stale++; else throw e; }
} else {
  for (let i = 0; i < Number(n); i++) { out.ids.push(createTask(s, { title: 'p' + process.pid + '-' + i }).value.id); out.ok++; }
  for (let i = 0; i < Number(m); i++) {
    for (;;) {
      const { rev } = getTask(dir, 'T-001');
      try { addComment(s, 'T-001', rev, 'c ' + process.pid + ' ' + i); out.ok++; break; }
      catch (e) { if (e instanceof BoardError && e.code === 'stale') { out.stale++; continue; } throw e; }
    }
  }
}
console.log(JSON.stringify(out));
`;

function runChild(args: string[]): Promise<{ ok: number; stale: number; ids: string[] }> {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, ['--input-type=module', '-e', CHILD, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('error', reject);
    p.on('close', (code) => {
      if (code !== 0) reject(new Error(`child exited ${code}: ${err}`));
      else resolve(JSON.parse(out.trim().split('\n').pop()!));
    });
  });
}

function board(t: { after: (fn: () => void) => void }): Session {
  const root = mkdtempSync(join(tmpdir(), 'board-conc-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return { dir: join(root, 'board'), actor: 'antigravity', channel: 'cli' };
}
const eventLines = (dir: string) => readFileSync(join(dir, 'events.jsonl'), 'utf8').split('\n').filter(Boolean);

test('parallel processes: same expectRev => exactly one write wins, the rest are rejected as stale', { timeout: 30_000 }, async (t) => {
  const s = board(t);
  const { rev } = createTask(s, { title: '共享任务' });
  const N = 8;
  const startAt = String(Date.now() + 700);
  const res = await Promise.all(Array.from({ length: N }, () => runChild(['race', s.dir, startAt, '0', '0', rev])));
  assert.equal(res.reduce((a, r) => a + r.ok, 0), 1);
  assert.equal(res.reduce((a, r) => a + r.stale, 0), N - 1);
  assert.equal(getTask(s.dir, 'T-001').task.comments.length, 1);
  assert.equal(eventLines(s.dir).length, 2); // create + the one comment
});

test('parallel processes: creates and retried updates lose nothing, ids are unique, one event line per write', { timeout: 30_000 }, async (t) => {
  const s = board(t);
  createTask(s, { title: '共享任务' });
  const N = 8;
  const CREATES = 4;
  const COMMENTS = 6;
  const startAt = String(Date.now() + 700);
  const res = await Promise.all(Array.from({ length: N }, () => runChild(['work', s.dir, startAt, String(CREATES), String(COMMENTS)])));
  const ok = res.reduce((a, r) => a + r.ok, 0);
  assert.equal(ok, N * (CREATES + COMMENTS));
  // no lost updates
  const shared = getTask(s.dir, 'T-001').task;
  assert.equal(shared.comments.length, N * COMMENTS);
  assert.equal(new Set(shared.comments.map((c) => c.text)).size, N * COMMENTS);
  // no duplicate ids: every child got distinct ids, and every id is a file
  const ids = res.flatMap((r) => r.ids);
  assert.equal(new Set(ids).size, N * CREATES);
  const files = readdirSync(join(s.dir, 'tasks')).filter((f) => f.endsWith('.json'));
  assert.equal(files.length, 1 + N * CREATES);
  assert.ok(!readdirSync(join(s.dir, 'tasks')).some((f) => f.endsWith('.tmp')), 'no temp files left');
  // exactly one intact event line per successful write (+1 for the first create)
  const lines = eventLines(s.dir);
  assert.equal(lines.length, ok + 1);
  for (const l of lines) JSON.parse(l);
  const { events, bad } = listEvents(s.dir);
  assert.equal(bad, 0);
  // the rev chain of T-001 is unbroken: each write's revBefore is the previous write's revAfter
  const chain = events.filter((e) => e.task === 'T-001');
  for (let i = 1; i < chain.length; i++) assert.equal(chain[i].revBefore, chain[i - 1].revAfter);
});
