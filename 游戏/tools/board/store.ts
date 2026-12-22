// The coordination board's task store: plain files outside every clone, safe for several
// processes at once (one MCP server per client, the CLI, the web server of package B).
//
// Layout of the board directory (default ~/.qimingxing-board, env QIMINGXING_BOARD_DIR):
//   schema.json            {"version": N}; a process whose SCHEMA_VERSION < N refuses to write
//   tasks/T-001.json       one file per task (rev = first 12 hex of the sha1 of the file text)
//   requests/R-001.json    owner -> director requests (a light inbox item, not a task)
//   events.jsonl           append-only audit: one line per successful write
//   .lock/                 board-wide write lock (mkdir is atomic); readers never lock
//
// Every write: take the lock -> check schema -> read -> compare expectRev -> check permission ->
// write a temp file + rename -> append one event line -> release. Ids are allocated under the lock.
// Permissions are enforced here (not only in the tool layer) so every channel gets the same rules.
// Reads never create the directory: a missing board reads as empty.
import { createHash, randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { AGENTS, STATUSES, agentLabel, isAgentId, roleOf, statusInfo, type AgentId, type ChannelId, type RoleId, type StatusId } from './registry.ts';

export const SCHEMA_VERSION = 1;
export const DEFAULT_BOARD_DIR = join(homedir(), '.qimingxing-board');
export const boardDir = (env: NodeJS.ProcessEnv = process.env): string => env.QIMINGXING_BOARD_DIR || DEFAULT_BOARD_DIR;

// ---------------- model ----------------
export interface Brief {
  /** repo path or URL of the brief */
  ref?: string;
  /** optional inline markdown */
  text?: string;
}
export interface Note {
  at: string;
  by: AgentId;
  channel: ChannelId;
  text: string;
}
export interface Question {
  id: string;
  text: string;
  askedBy: AgentId;
  askedAt: string;
  answer?: string;
  answeredBy?: AgentId;
  answeredAt?: string;
  channel?: ChannelId;
}
export interface Handback {
  at: string;
  by: AgentId;
  report: string;
  commit?: string;
  branch?: string;
  proofs: string[];
  /** set when the director recorded this hand-back on behalf of the assignee (代记); `by` is then the director */
  onBehalfOf?: AgentId;
}
export interface Verdict {
  by: AgentId;
  at: string;
  result: 'accepted' | 'rework';
  notes?: string;
}
export interface Task {
  id: string;
  title: string;
  assignee: AgentId | null;
  /** free text: a director sub-agent such as "引擎手下" */
  worker?: string;
  status: StatusId;
  brief?: Brief;
  workdir?: string;
  branch?: string;
  owns: string[];
  forbidden: string[];
  acceptance: string[];
  dependsOn: string[];
  progress: Note[];
  questions: Question[];
  handback?: Handback;
  verdict?: Verdict;
  comments: Note[];
  createdAt: string;
  createdBy: AgentId;
  updatedAt: string;
  /** when the current assignee was set (tasks from before this field: createdAt) */
  assignedAt?: string;
}
export interface Request {
  id: string;
  text: string;
  by: AgentId;
  at: string;
  channel: ChannelId;
  /** optional task the request is about */
  task?: string;
  closed?: { by: AgentId; at: string; note?: string };
}
export interface BoardEvent {
  at: string;
  actor: AgentId;
  channel: ChannelId;
  /** task id (T-…) or request id (R-…) */
  task: string;
  action: string;
  revBefore: string | null;
  revAfter: string;
  /** the director wrote this on behalf of that assignee (代记) */
  onBehalfOf?: AgentId;
}

/** Who is calling and through which channel. actor null = read-only. */
export interface Session {
  dir: string;
  actor: AgentId | null;
  channel: ChannelId;
}

export type ErrorCode = 'denied' | 'stale' | 'not_found' | 'invalid' | 'schema' | 'busy' | 'state';
export class BoardError extends Error {
  readonly code: ErrorCode;
  /** for 'stale': the rev currently on disk */
  readonly currentRev?: string;
  constructor(code: ErrorCode, message: string, currentRev?: string) {
    super(message);
    this.name = 'BoardError';
    this.code = code;
    this.currentRev = currentRev;
  }
}

export interface WriteResult<T> {
  value: T;
  rev: string;
  /** non-fatal notices, e.g. ownership collisions */
  warnings: string[];
}

// ---------------- identity ----------------
/**
 * Actor of a process from env QIMINGXING_BOARD_AGENT. Unknown / missing => read-only (actor null).
 * The MCP server and CLI never act as the owner: owner writes come only through the web page.
 */
export function actorFromEnv(env: NodeJS.ProcessEnv, channel: ChannelId): { actor: AgentId | null; note: string } {
  const raw = (env.QIMINGXING_BOARD_AGENT ?? '').trim();
  if (!raw) return { actor: null, note: '未设置 QIMINGXING_BOARD_AGENT：只读' };
  if (!isAgentId(raw)) return { actor: null, note: `未知身份 "${raw}"（可选：${AGENTS.map((a) => a.id).join(', ')}）：只读` };
  if (roleOf(raw) === 'owner' && channel !== 'web') return { actor: null, note: '负责人只能通过网页写入；此进程只读' };
  return { actor: raw, note: `身份：${raw}` };
}

function writerRole(s: Session): { actor: AgentId; role: RoleId } {
  if (!s.actor) throw new BoardError('denied', '只读：本进程没有身份（QIMINGXING_BOARD_AGENT 未设置、未知，或是 owner 却不在网页通道）');
  if (!isAgentId(s.actor)) throw new BoardError('denied', `未知身份 "${String(s.actor)}"：只读`);
  const role = roleOf(s.actor);
  if (role === 'owner' && s.channel !== 'web') throw new BoardError('denied', '负责人（owner）只能通过网页写入，MCP / 命令行不能以负责人身份写');
  return { actor: s.actor, role };
}
const deny = (msg: string): never => {
  throw new BoardError('denied', msg);
};

// ---------------- files ----------------
export const revOf = (text: string): string => createHash('sha1').update(text, 'utf8').digest('hex').slice(0, 12);
const serialize = (v: unknown): string => `${JSON.stringify(v, null, 2)}\n`;
const nowIso = (): string => new Date().toISOString();
const TASK_ID_RE = /^T-\d{3,}$/;
const REQUEST_ID_RE = /^R-\d{3,}$/;
const tasksDir = (dir: string) => join(dir, 'tasks');
const requestsDir = (dir: string) => join(dir, 'requests');

function writeAtomic(file: string, text: string): void {
  const tmp = `${file}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  writeFileSync(tmp, text);
  renameSync(tmp, file);
}

function sleepMs(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/** Lock older than this is considered abandoned (a crashed writer) and broken. */
const STALE_LOCK_MS = 15_000;
const LOCK_TIMEOUT_MS = 20_000;

function withLock<T>(dir: string, fn: () => T): T {
  mkdirSync(tasksDir(dir), { recursive: true });
  mkdirSync(requestsDir(dir), { recursive: true });
  const lock = join(dir, '.lock');
  const start = Date.now();
  for (;;) {
    try {
      mkdirSync(lock);
      break;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
      try {
        if (Date.now() - statSync(lock).mtimeMs > STALE_LOCK_MS) {
          // rename is atomic: only one breaker wins
          const away = `${lock}.stale-${process.pid}-${randomBytes(4).toString('hex')}`;
          renameSync(lock, away);
          rmSync(away, { recursive: true, force: true });
          continue;
        }
      } catch {
        // lock vanished meanwhile: retry
      }
      if (Date.now() - start > LOCK_TIMEOUT_MS) throw new BoardError('busy', `看板忙：${LOCK_TIMEOUT_MS / 1000} 秒内拿不到写锁（${lock}）。稍后重试`);
      sleepMs(2 + Math.floor(Math.random() * 12));
    }
  }
  try {
    return fn();
  } finally {
    rmSync(lock, { recursive: true, force: true });
  }
}

/** Version recorded in the board's schema.json (0 if the board has none yet). */
export function storeSchemaVersion(dir: string): number {
  const f = join(dir, 'schema.json');
  if (!existsSync(f)) return 0;
  const v = (JSON.parse(readFileSync(f, 'utf8')) as { version?: unknown }).version;
  return typeof v === 'number' ? v : 0;
}

function checkSchema(dir: string, ours: number): void {
  const theirs = storeSchemaVersion(dir);
  if (theirs > ours)
    throw new BoardError('schema', `看板数据格式是 v${theirs}，本程序只认识 v${ours}：拒绝写入（读取仍可用）。请先更新仓库里的 tools/board 再写`);
  if (theirs < ours) writeAtomic(join(dir, 'schema.json'), serialize({ version: ours })); // v1: nothing to migrate
}

function appendEvent(dir: string, e: BoardEvent): void {
  appendFileSync(join(dir, 'events.jsonl'), `${JSON.stringify(e)}\n`);
}

function readJson<T>(file: string): { value: T; rev: string } | null {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
  return { value: JSON.parse(text) as T, rev: revOf(text) };
}

function listIds(sub: string, re: RegExp): string[] {
  if (!existsSync(sub)) return [];
  return readdirSync(sub)
    .filter((f) => f.endsWith('.json') && re.test(f.slice(0, -5)))
    .map((f) => f.slice(0, -5))
    .sort((a, b) => Number(a.slice(2)) - Number(b.slice(2)));
}

function nextId(sub: string, prefix: 'T' | 'R', re: RegExp): string {
  const n = listIds(sub, re).reduce((m, id) => Math.max(m, Number(id.slice(2))), 0) + 1;
  return `${prefix}-${String(n).padStart(3, '0')}`;
}

/** Test hook: lets a test pretend to be an older program. */
export interface StoreOptions {
  schemaVersion?: number;
}

/**
 * The one write path: lock, schema, read, expectRev, mutate, atomic write, event.
 * `mutate` may throw (nothing is written) and returns warnings.
 */
function writeRecord<T extends { id: string }>(
  s: Session,
  file: (id: string) => string,
  id: string | (() => string),
  expectRev: string | undefined,
  action: string,
  mutate: (current: T | null, actor: AgentId, role: RoleId, id: string) => { next: T; warnings?: string[]; onBehalfOf?: AgentId },
  opts: StoreOptions = {},
): WriteResult<T> {
  const { actor, role } = writerRole(s);
  return withLock(s.dir, () => {
    checkSchema(s.dir, opts.schemaVersion ?? SCHEMA_VERSION);
    const realId = typeof id === 'function' ? id() : id;
    const cur = typeof id === 'function' ? null : readJson<T>(file(realId));
    if (typeof id !== 'function') {
      if (!cur) throw new BoardError('not_found', `${realId} 不存在。用 list_tasks 看现有的编号`);
      if (expectRev === undefined) throw new BoardError('invalid', `修改 ${realId} 需要 expectRev（get_task 返回的 rev）`);
      if (expectRev !== cur.rev)
        throw new BoardError('stale', `${realId} 已被别人改过（你给的 rev ${expectRev}，现在是 ${cur.rev}）。先 get_task 重新读取，再按新内容重做这次修改`, cur.rev);
    }
    const { next, warnings = [], onBehalfOf } = mutate(cur ? structuredClone(cur.value) : null, actor, role, realId);
    const text = serialize(next);
    writeAtomic(file(realId), text);
    const rev = revOf(text);
    appendEvent(s.dir, { at: nowIso(), actor, channel: s.channel, task: realId, action, revBefore: cur?.rev ?? null, revAfter: rev, ...(onBehalfOf ? { onBehalfOf } : {}) });
    return { value: next, rev, warnings };
  });
}

const taskFile = (dir: string) => (id: string) => {
  if (!TASK_ID_RE.test(id)) throw new BoardError('invalid', `任务编号格式不对："${id}"（应如 T-012）`);
  return join(tasksDir(dir), `${id}.json`);
};
const requestFile = (dir: string) => (id: string) => {
  if (!REQUEST_ID_RE.test(id)) throw new BoardError('invalid', `请求编号格式不对："${id}"（应如 R-003）`);
  return join(requestsDir(dir), `${id}.json`);
};

// ---------------- reads ----------------
export interface TaskWithRev {
  task: Task;
  rev: string;
}
export const isWaiting = (t: Task): boolean => t.questions.some((q) => q.answer === undefined);

export function getTask(dir: string, id: string): TaskWithRev {
  const r = readJson<Task>(taskFile(dir)(id));
  if (!r) throw new BoardError('not_found', `${id} 不存在。用 list_tasks 看现有的编号`);
  return { task: r.value, rev: r.rev };
}

export function getRequest(dir: string, id: string): { request: Request; rev: string } {
  const r = readJson<Request>(requestFile(dir)(id));
  if (!r) throw new BoardError('not_found', `${id} 不存在。用 my_inbox 看未处理的请求`);
  return { request: r.value, rev: r.rev };
}

export interface TaskFilter {
  assignee?: AgentId;
  status?: StatusId[];
  waiting?: boolean;
  /** include accepted / cancelled tasks (default: only when status asks for them) */
  includeDone?: boolean;
}
export function listTasks(dir: string, f: TaskFilter = {}): TaskWithRev[] {
  const out: TaskWithRev[] = [];
  for (const id of listIds(tasksDir(dir), TASK_ID_RE)) {
    let r: TaskWithRev;
    try {
      r = getTask(dir, id);
    } catch {
      continue; // vanished between readdir and read
    }
    const t = r.task;
    if (f.assignee && t.assignee !== f.assignee) continue;
    if (f.status?.length) {
      if (!f.status.includes(t.status)) continue;
    } else if (!f.includeDone && statusInfo(t.status).done) continue;
    if (f.waiting !== undefined && isWaiting(t) !== f.waiting) continue;
    out.push(r);
  }
  return out;
}

export function listRequests(dir: string, opts: { open?: boolean } = {}): { request: Request; rev: string }[] {
  const out: { request: Request; rev: string }[] = [];
  for (const id of listIds(requestsDir(dir), REQUEST_ID_RE)) {
    const r = readJson<Request>(requestFile(dir)(id));
    if (!r) continue;
    if (opts.open !== undefined && !r.value.closed !== opts.open) continue;
    out.push({ request: r.value, rev: r.rev });
  }
  return out;
}

/** Most recent events last. Broken lines are skipped (and reported by `bad`). */
export function listEvents(dir: string, opts: { limit?: number; task?: string } = {}): { events: BoardEvent[]; bad: number } {
  const f = join(dir, 'events.jsonl');
  if (!existsSync(f)) return { events: [], bad: 0 };
  let bad = 0;
  const events: BoardEvent[] = [];
  for (const line of readFileSync(f, 'utf8').split('\n')) {
    if (!line) continue;
    try {
      const e = JSON.parse(line) as BoardEvent;
      if (!opts.task || e.task === opts.task) events.push(e);
    } catch {
      bad++;
    }
  }
  return { events: opts.limit ? events.slice(-opts.limit) : events, bad };
}

export interface NextUp {
  /** assigned / rework, every dependency accepted, no unanswered question; lowest id first */
  startable: TaskWithRev[];
  /** assigned / rework but blocked, with the reasons (zh) */
  waiting: { task: TaskWithRev; reasons: string[] }[];
}
/**
 * What a worker may pick up next on its own: only tasks already assigned to it on the board.
 * Lowest id first. A task waits while a dependency is not accepted or one of its questions is unanswered.
 */
export function nextUp(dir: string, actor: AgentId): NextUp {
  const out: NextUp = { startable: [], waiting: [] };
  const all = listTasks(dir, { includeDone: true });
  const byId = new Map(all.map((r) => [r.task.id, r.task]));
  for (const r of all) {
    const t = r.task;
    if (t.assignee !== actor || (t.status !== 'assigned' && t.status !== 'rework')) continue;
    const reasons: string[] = [];
    for (const d of t.dependsOn) {
      const o = byId.get(d);
      if (!o) reasons.push(`前置任务 ${d} 不存在`);
      else if (o.status !== 'accepted') reasons.push(`等前置任务 ${d}「${o.title}」验收（现在：${statusInfo(o.status).label}）`);
    }
    for (const q of t.questions) if (q.answer === undefined) reasons.push(`等问题 ${q.id} 的答复：${q.text}`);
    if (reasons.length) out.waiting.push({ task: r, reasons });
    else out.startable.push(r);
  }
  return out;
}

export interface Inbox {
  /** what this actor may start next (see nextUp) */
  next: NextUp;
  /** assigned to me, not started yet */
  toStart: TaskWithRev[];
  /** sent back to me for rework */
  rework: TaskWithRev[];
  /** in progress on my side (for reference; answers to my questions show up here) */
  inProgress: TaskWithRev[];
  /** unanswered questions I may answer */
  questions: { task: TaskWithRev; question: Question }[];
  /** handed back, waiting for my review (director) */
  toReview: TaskWithRev[];
  /** open owner requests (director) */
  requests: { request: Request; rev: string }[];
  /** director: assigned to a worker, nobody has started it for more than UNSTARTED_AFTER_MIN minutes */
  unstarted: TaskWithRev[];
}
/** A worker that has not started its card after this long shows up in the director's inbox. */
export const UNSTARTED_AFTER_MIN = 30;
export function inbox(s: Session, now: number = Date.now()): Inbox {
  const box: Inbox = { next: { startable: [], waiting: [] }, toStart: [], rework: [], inProgress: [], questions: [], toReview: [], requests: [], unstarted: [] };
  if (!s.actor) return box;
  box.next = nextUp(s.dir, s.actor);
  const role = roleOf(s.actor);
  for (const r of listTasks(s.dir)) {
    const t = r.task;
    if (t.assignee === s.actor) {
      if (t.status === 'assigned') box.toStart.push(r);
      else if (t.status === 'rework') box.rework.push(r);
      else if (t.status === 'in_progress') box.inProgress.push(r);
    }
    if (role === 'director' && t.status === 'handed_back') box.toReview.push(r);
    if (role === 'director' && t.status === 'assigned' && t.assignee && roleOf(t.assignee) === 'worker' && now - Date.parse(t.assignedAt ?? t.createdAt) > UNSTARTED_AFTER_MIN * 60_000)
      box.unstarted.push(r);
    for (const q of t.questions)
      if (q.answer === undefined && q.askedBy !== s.actor && canAnswer(role, q)) box.questions.push({ task: r, question: q });
  }
  if (role === 'director') box.requests = listRequests(s.dir, { open: true });
  return box;
}
/** director answers workers' questions; the owner may answer any question. */
function canAnswer(role: RoleId, q: Question): boolean {
  if (role === 'owner') return true;
  return role === 'director' && roleOf(q.askedBy) !== 'director';
}

// ---------------- validation helpers ----------------
const str = (v: unknown, what: string, max = 20_000): string => {
  if (typeof v !== 'string' || !v.trim()) throw new BoardError('invalid', `${what} 不能为空`);
  if (v.length > max) throw new BoardError('invalid', `${what} 太长（>${max} 字符）`);
  return v;
};
const optStr = (v: unknown, what: string): string | undefined => (v === undefined || v === null || v === '' ? undefined : str(v, what));
const strList = (v: unknown, what: string): string[] => {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new BoardError('invalid', `${what} 应是字符串数组`);
  return v.map((x, i) => str(x, `${what}[${i}]`, 2000));
};
function assigneeOf(v: unknown): AgentId {
  if (!isAgentId(v) || roleOf(v) === 'owner')
    throw new BoardError('invalid', `assignee 必须是 ${AGENTS.filter((a) => a.role !== 'owner').map((a) => a.id).join(' / ')}`);
  return v;
}
function depList(v: unknown): string[] {
  const l = strList(v, 'dependsOn');
  for (const d of l) if (!TASK_ID_RE.test(d)) throw new BoardError('invalid', `dependsOn 里的 "${d}" 不是任务编号（如 T-012）`);
  return [...new Set(l)];
}
function briefOf(v: unknown): Brief | undefined {
  if (v === undefined || v === null) return undefined;
  const b = v as Brief;
  const out: Brief = {};
  if (b.ref) out.ref = str(b.ref, 'brief.ref', 2000);
  if (b.text) out.text = str(b.text, 'brief.text', 100_000);
  return out.ref || out.text ? out : undefined;
}
const isDone = (t: Task) => statusInfo(t.status).done;
function needStatus(t: Task, allowed: StatusId[], doing: string): void {
  if (!allowed.includes(t.status)) {
    const label = (x: StatusId) => STATUSES.find((s) => s.id === x)!.label;
    throw new BoardError('state', `${t.id} 现在是「${label(t.status)}」，不能${doing}（需要：${allowed.map(label).join(' / ')}）`);
  }
}
function needAssignee(t: Task, actor: AgentId, doing: string): void {
  if (t.assignee !== actor) deny(`${t.id} 派给的是 ${t.assignee ?? '（无人）'}，不是你（${actor}），不能${doing}`);
}
const needDirector = (role: RoleId, doing: string) => {
  if (role !== 'director') deny(`只有总监能${doing}`);
};

// ---------------- ownership collisions ----------------
interface GlobShape {
  segs: string[];
  /** literal start of the first wildcard segment; null = exact path */
  wild: string | null;
}
const normPath = (p: string): string => p.trim().replace(/^\.\//, '').replace(/\/{2,}/g, '/').replace(/\/+$/, '');
export const normWorkdir = (w: string | undefined): string => (w ? normPath(w) : '');
function shape(glob: string): GlobShape {
  const parts = normPath(glob).split('/').filter(Boolean);
  const i = parts.findIndex((p) => /[*?[{]/.test(p));
  if (i < 0) return { segs: parts, wild: null };
  return { segs: parts.slice(0, i), wild: parts[i].slice(0, parts[i].search(/[*?[{]/)) };
}
/**
 * Heuristic overlap of two path globs by their static prefix, segment-aware
 * ("src/port/**" vs "src/portal/x" do not overlap; "*.ts" vs "*.png" in one dir do).
 */
export function globsOverlap(a: string, b: string): boolean {
  const A = shape(a);
  const B = shape(b);
  const k = Math.min(A.segs.length, B.segs.length);
  for (let i = 0; i < k; i++) if (A.segs[i] !== B.segs[i]) return false;
  if (A.segs.length === B.segs.length) {
    if (A.wild === null || B.wild === null) return true; // same path, or a dir vs a glob inside it
    return A.wild.startsWith(B.wild) || B.wild.startsWith(A.wild);
  }
  const [short, long] = A.segs.length < B.segs.length ? [A, B] : [B, A];
  if (short.wild === null) return true; // the shorter one is a directory containing the other
  return long.segs[k].startsWith(short.wild);
}

/** Warnings for every other active task in the same workdir whose `owns` overlaps this one's. */
export function collisionWarnings(dir: string, t: Task, all?: Task[]): string[] {
  if (!statusInfo(t.status).active || !t.owns.length) return [];
  const out: string[] = [];
  for (const o of all ?? listTasks(dir).map((r) => r.task)) {
    if (o.id === t.id || !statusInfo(o.status).active || normWorkdir(o.workdir) !== normWorkdir(t.workdir)) continue;
    const pairs: string[] = [];
    for (const a of t.owns) for (const b of o.owns) if (globsOverlap(a, b)) pairs.push(`${a} ↔ ${b}`);
    if (pairs.length)
      out.push(`文件归属可能冲突：与 ${o.id}「${o.title}」（${o.assignee ?? '无人'}，${statusInfo(o.status).label}）重叠：${pairs.join('；')}（静态前缀比较，仅供参考）`);
  }
  return out;
}

// ---------------- task writes ----------------
export interface TaskFields {
  title?: string;
  worker?: string | null;
  brief?: Brief | null;
  workdir?: string | null;
  branch?: string | null;
  owns?: string[] | null;
  forbidden?: string[] | null;
  acceptance?: string[] | null;
  dependsOn?: string[] | null;
}
export interface CreateTaskInput extends TaskFields {
  title: string;
  /** set => the task starts as assigned; omitted => draft */
  assignee?: AgentId;
}

function missingDeps(dir: string, t: Task): string[] {
  return t.dependsOn.filter((d) => d === t.id || !existsSync(taskFile(dir)(d))).map((d) => (d === t.id ? `dependsOn 包含自己（${d}）` : `dependsOn 里的 ${d} 不存在`));
}

function applyFields(t: Task, f: TaskFields): void {
  if (f.title !== undefined) t.title = str(f.title, 'title', 200);
  const setOpt = (k: 'worker' | 'workdir' | 'branch', v: string | null | undefined) => {
    if (v === undefined) return;
    const x = optStr(v, k);
    if (x === undefined) delete t[k];
    else t[k] = x;
  };
  setOpt('worker', f.worker);
  setOpt('workdir', f.workdir);
  setOpt('branch', f.branch);
  if (f.brief !== undefined) {
    const b = briefOf(f.brief);
    if (b) t.brief = b;
    else delete t.brief;
  }
  if (f.owns !== undefined) t.owns = strList(f.owns, 'owns').map(normPath);
  if (f.forbidden !== undefined) t.forbidden = strList(f.forbidden, 'forbidden').map(normPath);
  if (f.acceptance !== undefined) t.acceptance = strList(f.acceptance, 'acceptance');
  if (f.dependsOn !== undefined) t.dependsOn = depList(f.dependsOn);
}

export function createTask(s: Session, input: CreateTaskInput, opts?: StoreOptions): WriteResult<Task> {
  return writeRecord<Task>(
    s,
    taskFile(s.dir),
    () => nextId(tasksDir(s.dir), 'T', TASK_ID_RE),
    undefined,
    'create',
    (_cur, actor, role, newId) => {
      needDirector(role, '建任务');
      const at = nowIso();
      const t: Task = {
        id: newId,
        title: '',
        assignee: null,
        status: 'draft',
        owns: [],
        forbidden: [],
        acceptance: [],
        dependsOn: [],
        progress: [],
        questions: [],
        comments: [],
        createdAt: at,
        createdBy: actor,
        updatedAt: at,
      };
      str(input.title, 'title');
      applyFields(t, input);
      if (input.assignee !== undefined) {
        t.assignee = assigneeOf(input.assignee);
        t.status = 'assigned';
        t.assignedAt = t.createdAt;
      }
      return { next: t, warnings: [...missingDeps(s.dir, t), ...collisionWarnings(s.dir, t)] };
    },
    opts,
  );
}

/** Director edits the descriptive fields (not status, assignee, answers, hand-back or verdict). */
export function updateTask(s: Session, id: string, expectRev: string, fields: TaskFields, opts?: StoreOptions): WriteResult<Task> {
  return writeRecord<Task>(s, taskFile(s.dir), id, expectRev, 'update', (t, _actor, role) => {
    needDirector(role, '修改任务内容');
    const before = JSON.stringify([t!.owns, normWorkdir(t!.workdir)]);
    applyFields(t!, fields);
    t!.updatedAt = nowIso();
    const moved = JSON.stringify([t!.owns, normWorkdir(t!.workdir)]) !== before;
    return { next: t!, warnings: [...missingDeps(s.dir, t!), ...(moved ? collisionWarnings(s.dir, t!) : [])] };
  }, opts);
}

export function assignTask(s: Session, id: string, expectRev: string, assignee: AgentId, worker?: string | null, opts?: StoreOptions): WriteResult<Task> {
  return writeRecord<Task>(s, taskFile(s.dir), id, expectRev, 'assign', (t, _actor, role) => {
    needDirector(role, '派发任务');
    if (isDone(t!)) needStatus(t!, ['draft', 'assigned', 'in_progress', 'handed_back', 'rework'], '派发');
    const who = assigneeOf(assignee);
    const changed = t!.assignee !== who;
    t!.assignee = who;
    if (worker !== undefined) {
      const w = optStr(worker, 'worker');
      if (w === undefined) delete t!.worker;
      else t!.worker = w;
    }
    if (changed || t!.status === 'draft') {
      t!.status = 'assigned';
      t!.assignedAt = nowIso();
    }
    t!.updatedAt = nowIso();
    return { next: t!, warnings: collisionWarnings(s.dir, t!) };
  }, opts);
}

/**
 * The assignee starts its task. `onBehalf` (director only): record that a worker which cannot reach
 * the board has started; the progress log and the event say 代记.
 */
export function startTask(s: Session, id: string, expectRev: string, opts?: StoreOptions & { onBehalf?: boolean }): WriteResult<Task> {
  return writeRecord<Task>(s, taskFile(s.dir), id, expectRev, opts?.onBehalf ? '代记:start' : 'start', (t, actor, role) => {
    let onBehalfOf: AgentId | undefined;
    if (opts?.onBehalf) {
      needDirector(role, '代记开工');
      if (!t!.assignee) throw new BoardError('state', `${id} 还没派给任何人，不能代记开工`);
      if (t!.assignee !== actor) onBehalfOf = t!.assignee;
    } else needAssignee(t!, actor, '开工');
    needStatus(t!, ['assigned', 'rework'], '开工');
    const at = nowIso();
    t!.status = 'in_progress';
    if (onBehalfOf) t!.progress.push({ at, by: actor, channel: s.channel, text: `代记：${agentLabel(actor)} 记录 ${agentLabel(onBehalfOf)} 已开工（对方连不上看板）` });
    t!.updatedAt = at;
    return { next: t!, onBehalfOf };
  }, opts);
}

export interface OutcomeInput {
  /** what the assignee did, written by the director */
  report: string;
  commit?: string;
  branch?: string;
  proofs?: string[];
  result: 'accepted' | 'rework';
  notes?: string;
}
/**
 * Director closes a task on behalf of its assignee (代记): for work done outside the board
 * (e.g. a run started before the board existed). Records the hand-back (by = director,
 * onBehalfOf = assignee) and the verdict in one write. Not for tasks the worker already handed back
 * (use review_task) and not for finished tasks.
 */
export function recordOutcome(s: Session, id: string, expectRev: string, o: OutcomeInput, opts?: StoreOptions): WriteResult<Task> {
  return writeRecord<Task>(s, taskFile(s.dir), id, expectRev, `代记:handback+review:${o.result}`, (t, actor, role) => {
    needDirector(role, '代记交回和验收');
    if (t!.status === 'handed_back') throw new BoardError('state', `${id} 已由执行方交回，请用 review_task 验收或退回`);
    needStatus(t!, ['assigned', 'in_progress', 'rework'], '代记交回和验收');
    if (!t!.assignee) throw new BoardError('state', `${id} 还没派给任何人，不能代记`);
    if (o.result !== 'accepted' && o.result !== 'rework') throw new BoardError('invalid', 'result 只能是 accepted 或 rework');
    if (o.result === 'rework' && !o.notes?.trim()) throw new BoardError('invalid', '退回返工时必须写 notes（要改什么）');
    const at = nowIso();
    const onBehalfOf = t!.assignee !== actor ? t!.assignee : undefined;
    t!.handback = {
      at,
      by: actor,
      report: str(o.report, 'report', 100_000),
      ...(optStr(o.commit, 'commit') ? { commit: o.commit } : {}),
      ...(optStr(o.branch, 'branch') ? { branch: o.branch } : {}),
      proofs: strList(o.proofs, 'proofs'),
      ...(onBehalfOf ? { onBehalfOf } : {}),
    };
    t!.verdict = { by: actor, at, result: o.result, ...(o.notes?.trim() ? { notes: o.notes } : {}) };
    t!.status = o.result;
    t!.updatedAt = at;
    return { next: t!, onBehalfOf };
  }, opts);
}

export function postProgress(s: Session, id: string, expectRev: string, text: string, opts?: StoreOptions): WriteResult<Task> {
  return writeRecord<Task>(s, taskFile(s.dir), id, expectRev, 'progress', (t, actor) => {
    needAssignee(t!, actor, '写进度');
    needStatus(t!, ['in_progress'], '写进度（先 start_task）');
    const at = nowIso();
    t!.progress.push({ at, by: actor, channel: s.channel, text: str(text, 'text') });
    t!.updatedAt = at;
    return { next: t! };
  }, opts);
}

export function askQuestion(s: Session, id: string, expectRev: string, text: string, opts?: StoreOptions): WriteResult<Task> {
  return writeRecord<Task>(s, taskFile(s.dir), id, expectRev, 'ask', (t, actor, role) => {
    if (role !== 'director') needAssignee(t!, actor, '提问');
    if (role === 'owner') deny('负责人不在任务上提问；用评论或给总监的请求');
    if (isDone(t!)) needStatus(t!, ['assigned', 'in_progress', 'rework', 'handed_back', 'draft'], '提问');
    const at = nowIso();
    const n = t!.questions.reduce((m, q) => Math.max(m, Number(q.id.slice(1)) || 0), 0) + 1;
    t!.questions.push({ id: `Q${n}`, text: str(text, 'text'), askedBy: actor, askedAt: at, channel: s.channel });
    t!.updatedAt = at;
    return { next: t! };
  }, opts);
}

/** Director answers workers' questions; the owner (web) answers any. An answer is information, never an authorisation. */
export function answerQuestion(s: Session, id: string, expectRev: string, questionId: string, answer: string, opts?: StoreOptions): WriteResult<Task> {
  return writeRecord<Task>(s, taskFile(s.dir), id, expectRev, 'answer', (t, actor, role) => {
    if (role === 'worker') deny('执行方不能回答问题；问题由总监或负责人回答');
    const q = t!.questions.find((x) => x.id === questionId);
    if (!q) throw new BoardError('not_found', `${id} 没有问题 ${questionId}（有：${t!.questions.map((x) => x.id).join(', ') || '无'}）`);
    if (q.answer !== undefined) throw new BoardError('state', `${id} 的 ${questionId} 已由 ${q.answeredBy} 回答过；补充请用 add_comment`);
    if (q.askedBy === actor) deny('不能回答自己提的问题');
    const at = nowIso();
    q.answer = str(answer, 'answer');
    q.answeredBy = actor;
    q.answeredAt = at;
    q.channel = s.channel;
    t!.updatedAt = at;
    return { next: t! };
  }, opts);
}

export interface HandbackInput {
  report: string;
  commit?: string;
  branch?: string;
  proofs?: string[];
}
export function handBack(s: Session, id: string, expectRev: string, h: HandbackInput, opts?: StoreOptions): WriteResult<Task> {
  return writeRecord<Task>(s, taskFile(s.dir), id, expectRev, 'handback', (t, actor) => {
    needAssignee(t!, actor, '交回');
    needStatus(t!, ['in_progress'], '交回（先 start_task）');
    const at = nowIso();
    t!.handback = { at, by: actor, report: str(h.report, 'report', 100_000), commit: optStr(h.commit, 'commit'), branch: optStr(h.branch, 'branch'), proofs: strList(h.proofs, 'proofs') };
    if (t!.handback.commit === undefined) delete t!.handback.commit;
    if (t!.handback.branch === undefined) delete t!.handback.branch;
    t!.status = 'handed_back';
    t!.updatedAt = at;
    const open = t!.questions.filter((q) => q.answer === undefined).map((q) => q.id);
    return { next: t!, warnings: open.length ? [`交回时仍有未答复的问题：${open.join(', ')}`] : [] };
  }, opts);
}

export function reviewTask(s: Session, id: string, expectRev: string, result: 'accepted' | 'rework', notes?: string, opts?: StoreOptions): WriteResult<Task> {
  return writeRecord<Task>(s, taskFile(s.dir), id, expectRev, `review:${result}`, (t, actor, role) => {
    needDirector(role, '验收或退回');
    needStatus(t!, ['handed_back'], '验收或退回');
    if (result !== 'accepted' && result !== 'rework') throw new BoardError('invalid', 'result 只能是 accepted 或 rework');
    if (result === 'rework' && !notes?.trim()) throw new BoardError('invalid', '退回返工时必须写 notes（要改什么）');
    const at = nowIso();
    t!.verdict = { by: actor, at, result, ...(notes?.trim() ? { notes } : {}) };
    t!.status = result;
    t!.updatedAt = at;
    return { next: t!, warnings: result === 'rework' ? collisionWarnings(s.dir, t!) : [] };
  }, opts);
}

export function cancelTask(s: Session, id: string, expectRev: string, reason?: string, opts?: StoreOptions): WriteResult<Task> {
  return writeRecord<Task>(s, taskFile(s.dir), id, expectRev, 'cancel', (t, actor, role) => {
    needDirector(role, '取消任务');
    if (isDone(t!)) needStatus(t!, ['draft', 'assigned', 'in_progress', 'handed_back', 'rework'], '取消');
    const at = nowIso();
    t!.status = 'cancelled';
    if (reason?.trim()) t!.comments.push({ at, by: actor, channel: s.channel, text: `取消原因：${reason}` });
    t!.updatedAt = at;
    return { next: t! };
  }, opts);
}

/** Anyone with an identity may comment on any task. */
export function addComment(s: Session, id: string, expectRev: string, text: string, opts?: StoreOptions): WriteResult<Task> {
  return writeRecord<Task>(s, taskFile(s.dir), id, expectRev, 'comment', (t, actor) => {
    const at = nowIso();
    t!.comments.push({ at, by: actor, channel: s.channel, text: str(text, 'text') });
    t!.updatedAt = at;
    return { next: t! };
  }, opts);
}

// ---------------- owner requests (web) ----------------
/** Owner (web only) leaves a request for the director: a light inbox item, not a task. */
export function addRequest(s: Session, text: string, task?: string, opts?: StoreOptions): WriteResult<Request> {
  return writeRecord<Request>(
    s,
    requestFile(s.dir),
    () => nextId(requestsDir(s.dir), 'R', REQUEST_ID_RE),
    undefined,
    'request',
    (_cur, actor, role, newId) => {
      if (role !== 'owner') deny('只有负责人（网页）能给总监留请求');
      if (task !== undefined && !TASK_ID_RE.test(task)) throw new BoardError('invalid', `task "${task}" 不是任务编号`);
      return { next: { id: newId, text: str(text, 'text'), by: actor, at: nowIso(), channel: s.channel, ...(task ? { task } : {}) } };
    },
    opts,
  );
}

/** Director marks a request handled (tool close_request). */
export function closeRequest(s: Session, id: string, expectRev: string, note?: string, opts?: StoreOptions): WriteResult<Request> {
  return writeRecord<Request>(s, requestFile(s.dir), id, expectRev, 'close-request', (r, actor, role) => {
    needDirector(role, '处理负责人的请求');
    if (r!.closed) throw new BoardError('state', `${id} 已处理过`);
    r!.closed = { by: actor, at: nowIso(), ...(note?.trim() ? { note } : {}) };
    return { next: r! };
  }, opts);
}
