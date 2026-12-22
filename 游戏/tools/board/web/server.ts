// The owner's web page for the coordination board: a small node HTTP server (127.0.0.1 only)
// serving static files from this directory and a JSON API over store.ts (actor owner, channel web).
//   npm run board            (env QIMINGXING_BOARD_PORT, default 5180; QIMINGXING_BOARD_DIR)
// Live updates: the server polls the event log (every write appends one line) and pushes an SSE
// "change" event; the page then re-fetches /api/board.
// Writes are limited to the owner's three actions. Every request must carry a loopback Host header
// (against DNS rebinding); every POST must carry a same-origin Origin header and a JSON content type
// (against other local pages posting as the owner). This is a guardrail, not authentication.
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AGENTS, CHANNELS, STATUSES, WAITING_LABEL } from '../registry.ts';
import { BoardError, addComment, addRequest, answerQuestion, boardDir, collisionWarnings, isWaiting, listEvents, listRequests, listTasks, storeSchemaVersion, SCHEMA_VERSION, type Session } from '../store.ts';

const WEB_DIR = fileURLToPath(new URL('.', import.meta.url));
const STATIC: Record<string, { file: string; type: string }> = {
  '/': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/app.js': { file: 'app.js', type: 'text/javascript; charset=utf-8' },
  '/app.css': { file: 'app.css', type: 'text/css; charset=utf-8' },
};
export const DEFAULT_PORT = 5180;
const MAX_BODY = 1_000_000;

export interface WebOptions {
  dir?: string;
  port?: number;
  /** how often the event log is checked for changes (ms) */
  pollMs?: number;
}
export interface WebServer {
  url: string;
  port: number;
  server: Server;
  close: () => Promise<void>;
}

/** A cheap fingerprint of the board: changes on every successful write (one event line each). */
function versionOf(dir: string): string {
  try {
    const s = statSync(join(dir, 'events.jsonl'));
    return `${s.size}-${s.mtimeMs}`;
  } catch {
    return '0';
  }
}

/** Everything the page shows, in one payload. */
export function snapshot(dir: string) {
  const rows = listTasks(dir, { includeDone: true });
  const all = rows.map((r) => r.task);
  return {
    version: versionOf(dir),
    now: new Date().toISOString(),
    schema: { store: storeSchemaVersion(dir), program: SCHEMA_VERSION },
    agents: AGENTS,
    statuses: STATUSES,
    channels: CHANNELS,
    waitingLabel: WAITING_LABEL,
    tasks: rows.map(({ task, rev }) => ({ ...task, rev, waiting: isWaiting(task), warnings: collisionWarnings(dir, task, all) })),
    requests: listRequests(dir).map(({ request, rev }) => ({ ...request, rev })),
    events: listEvents(dir, { limit: 80 }).events,
  };
}

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
const STATUS_OF: Record<string, number> = { denied: 403, stale: 409, state: 409, not_found: 404, invalid: 400, schema: 503, busy: 503 };

function send(res: ServerResponse, status: number, body: string, type = 'application/json; charset=utf-8'): void {
  res.writeHead(status, {
    'content-type': type,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'content-security-policy': "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    'referrer-policy': 'no-referrer',
  });
  res.end(body);
}
const json = (res: ServerResponse, status: number, v: unknown) => send(res, status, JSON.stringify(v));

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let n = 0;
  for await (const c of req) {
    n += (c as Buffer).length;
    if (n > MAX_BODY) throw new HttpError(413, '内容太长');
    chunks.push(c as Buffer);
  }
  try {
    const v = JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error();
    return v as Record<string, unknown>;
  } catch {
    throw new HttpError(400, '请求内容不是 JSON 对象');
  }
}
const field = (b: Record<string, unknown>, k: string): string => {
  const v = b[k];
  if (typeof v !== 'string') throw new HttpError(400, `缺少 ${k}`);
  return v;
};

export function startWebServer(opts: WebOptions = {}): Promise<WebServer> {
  const dir = opts.dir ?? boardDir();
  const owner: Session = { dir, actor: 'owner', channel: 'web' };
  let port = opts.port ?? DEFAULT_PORT;
  const allowedHosts = () => [`127.0.0.1:${port}`, `localhost:${port}`];
  const streams = new Set<ServerResponse>();

  const handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const host = req.headers.host ?? '';
    if (!allowedHosts().includes(host)) throw new HttpError(403, '只接受本机地址（127.0.0.1 / localhost）的访问');
    const url = new URL(req.url ?? '/', `http://${host}`);
    const path = url.pathname;

    if (req.method === 'GET' || req.method === 'HEAD') {
      const st = STATIC[path];
      if (st) return send(res, 200, readFileSync(join(WEB_DIR, st.file), 'utf8'), st.type);
      if (path === '/api/board') return json(res, 200, snapshot(dir));
      if (path === '/api/stream') {
        res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' });
        res.write(`retry: 3000\nevent: hello\ndata: ${JSON.stringify({ version: versionOf(dir) })}\n\n`);
        streams.add(res);
        req.on('close', () => streams.delete(res));
        return;
      }
      throw new HttpError(404, '没有这个页面');
    }
    if (req.method !== 'POST') throw new HttpError(405, '不支持的请求方式');

    // owner writes: same-origin JSON only
    const origin = req.headers.origin;
    if (!origin || !allowedHosts().some((h) => origin === `http://${h}`)) throw new HttpError(403, '拒绝：只接受看板网页自己发出的提交（Origin 不符）');
    if (!(req.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) throw new HttpError(415, '提交必须是 JSON');

    let m: RegExpExecArray | null;
    if ((m = /^\/api\/tasks\/(T-\d{3,})\/comments$/.exec(path))) {
      const b = await readBody(req);
      const r = addComment(owner, m[1], field(b, 'expectRev'), field(b, 'text'));
      return json(res, 200, { ok: true, rev: r.rev });
    }
    if ((m = /^\/api\/tasks\/(T-\d{3,})\/answers$/.exec(path))) {
      const b = await readBody(req);
      const r = answerQuestion(owner, m[1], field(b, 'expectRev'), field(b, 'questionId'), field(b, 'answer'));
      return json(res, 200, { ok: true, rev: r.rev });
    }
    if (path === '/api/requests') {
      const b = await readBody(req);
      const task = typeof b.task === 'string' && b.task ? b.task : undefined;
      const r = addRequest(owner, field(b, 'text'), task);
      return json(res, 200, { ok: true, id: r.value.id, rev: r.rev });
    }
    throw new HttpError(404, '网页只能评论、回答问题、给总监留话；建任务、派发、验收都由总监在对话里做');
  };

  const server = createServer((req, res) => {
    handle(req, res).catch((e: unknown) => {
      if (res.headersSent) return res.end();
      if (e instanceof BoardError) return json(res, STATUS_OF[e.code] ?? 400, { error: e.message, code: e.code, currentRev: e.currentRev });
      if (e instanceof HttpError) return json(res, e.status, { error: e.message });
      console.error('[board-web]', e);
      json(res, 500, { error: '服务器出错了，请看终端日志' });
    });
  });

  let last = versionOf(dir);
  const poll = setInterval(() => {
    const v = versionOf(dir);
    if (v === last) return;
    last = v;
    for (const s of streams) s.write(`event: change\ndata: ${JSON.stringify({ version: v })}\n\n`);
  }, opts.pollMs ?? 1000);
  const ping = setInterval(() => {
    for (const s of streams) s.write(': ping\n\n');
  }, 20_000);

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      port = (server.address() as AddressInfo).port;
      resolve({
        url: `http://127.0.0.1:${port}/`,
        port,
        server,
        close: () =>
          new Promise<void>((done) => {
            clearInterval(poll);
            clearInterval(ping);
            for (const s of streams) s.end();
            server.close(() => done());
            server.closeAllConnections();
          }),
      });
    });
  });
}

const isMain = process.argv[1] !== undefined && pathToFileURL(realpathSync(process.argv[1])).href === pathToFileURL(realpathSync(fileURLToPath(import.meta.url))).href;
if (isMain) {
  const dir = boardDir();
  const port = Number(process.env.QIMINGXING_BOARD_PORT) || DEFAULT_PORT;
  try {
    const w = await startWebServer({ dir, port });
    console.log(`启明星协调看板：${w.url}`);
    console.log(`看板目录：${dir}${existsSync(dir) ? '' : '（还不存在；第一次有人写入时创建）'}`);
  } catch (e) {
    const err = e as NodeJS.ErrnoException;
    console.error(err.code === 'EADDRINUSE' ? `端口 ${port} 已被占用：看板可能已经在运行，或用 QIMINGXING_BOARD_PORT 换一个端口` : String(e));
    process.exitCode = 1;
  }
}
