// Dev-only Vite plugin for S1 Sea QA endpoints:
//   POST /__sea/screenshot  -> 200 image/png rendered by connected app tab
//   GET  /__sea/perf        -> 200 JSON { mode, drawCalls, triangles, loadedTiles, ... }
//   POST /__sea/__shot/:id   (tab uploads PNG or JSON error)
//   POST /__sea/__answer/:id (tab uploads JSON perf report)
import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

const MAX_BODY = 32 * 1024 * 1024;
const SHOT_TIMEOUT_MS = 15000;
const PERF_TIMEOUT_MS = 10000;

export type Send = (event: string, data: unknown) => void;

interface Pending<T> {
  resolve: (v: T) => void;
  reject: (e: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let len = 0;
    req.on('data', (c: Buffer) => {
      len += c.length;
      if (len > MAX_BODY) {
        req.destroy();
        reject(new Error('body too large'));
      } else {
        chunks.push(c);
      }
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function json(res: ServerResponse, code: number, body: unknown): void {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

export function createSeaMiddleware(send: Send) {
  const pending = new Map<string, Pending<{ type: string; data: Buffer }>>();

  function request(event: string, payload: Record<string, unknown>, timeoutMs: number): Promise<{ type: string; data: Buffer }> {
    const requestId = randomBytes(8).toString('hex');
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(requestId);
        reject(new Error(`No connected browser tab responded for ${event} (${timeoutMs} ms)`));
      }, timeoutMs);
      pending.set(requestId, { resolve, reject, timer });
      send(event, { requestId, ...payload });
    });
  }

  return async (req: IncomingMessage, res: ServerResponse, next: () => void): Promise<void> => {
    const url = (req.url ?? '').split('?')[0];
    if (!url.startsWith('/__sea/')) return next();

    const sub = url.slice('/__sea/'.length);
    if (sub.startsWith('__shot/') && req.method === 'POST') {
      const id = decodeURIComponent(sub.slice('__shot/'.length));
      const p = pending.get(id);
      if (!p) return json(res, 410, { error: 'expired' });
      clearTimeout(p.timer);
      pending.delete(id);
      const data = await readBody(req);
      p.resolve({ type: String(req.headers['content-type'] ?? ''), data });
      return json(res, 200, { ok: true });
    }

    if (sub.startsWith('__answer/') && req.method === 'POST') {
      const id = decodeURIComponent(sub.slice('__answer/'.length));
      const p = pending.get(id);
      if (!p) return json(res, 410, { error: 'expired' });
      clearTimeout(p.timer);
      pending.delete(id);
      const data = await readBody(req);
      p.resolve({ type: 'application/json', data });
      return json(res, 200, { ok: true });
    }

    if (sub === 'screenshot' && req.method === 'POST') {
      try {
        const raw = await readBody(req);
        const body = raw.length ? (JSON.parse(raw.toString('utf8')) as Record<string, unknown>) : {};
        const r = await request('sea:screenshot', body, SHOT_TIMEOUT_MS);
        if (r.type.includes('application/json')) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(r.data);
          return;
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', 'image/png');
        res.end(r.data);
      } catch (e) {
        json(res, 503, { error: e instanceof Error ? e.message : String(e) });
      }
      return;
    }

    if (sub === 'perf' && req.method === 'GET') {
      try {
        const r = await request('sea:perf', {}, PERF_TIMEOUT_MS);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(r.data);
      } catch (e) {
        json(res, 503, { error: e instanceof Error ? e.message : String(e) });
      }
      return;
    }

    json(res, 404, { error: 'unknown sea endpoint' });
  };
}

export function seaPlugin(): Plugin {
  return {
    name: 'qimingxing-sea-dev',
    configureServer(server) {
      const send: Send = (event, data) => server.ws.send(event, data);
      server.middlewares.use(createSeaMiddleware(send));
    },
  };
}
