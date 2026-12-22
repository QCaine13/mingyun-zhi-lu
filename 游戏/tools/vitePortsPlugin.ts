// Dev-server-only port API (/__ports) + file watcher for the in-app port designer.
//   GET  /__ports                     -> 200 {ports: PortSummary[]}
//   GET  /__ports/:id                 -> 200 {id, rev, text, problems?}  | 404
//   PUT  /__ports/:id {raw, baseRev, create?}
//                                     -> 200 {rev, text} | 409 {error:'conflict', currentRev, message}
//                                        | 422 {error:'invalid', problems} | 400 {error:'bad-request', message}
//   POST /__ports/:id/screenshot {time?, view?, width?, height?, hero?, cutaway?}
//                                     -> 200 image/png rendered by a connected app tab | 503 {error} | 4xx
//        hero: {x, z, facing?: down|up|left|right} | true (view centre / spawn for 'overview');
//        cutaway: boolean (default false; needs hero) - the play-mode see-through ellipse around him
//        simTime: seconds (default 0) - the simulation clock to render at (same simTime = same pixels)
//        frames: 1..16, frameStep: seconds (default 0.25) - a contact sheet of consecutive frames
//   POST /__ports/:id/visibility {count?: 1..2000 (200), yaws?: (0|90|180|270)[] (all four), cutaway?: boolean}
//                                     -> 200 {port, rev, count, cutaway, byYaw, all, worst, ms} measured by a
//                                        connected app tab (offscreen) | 503 {error} | 404 | 400
//   POST /__ports/:id/perf {times?: (dawn|day|dusk|night)[], positions?: 0..64 (8), frames?: 1..600 (30),
//        warmup?: 0..120 (8), width?, height?: 64..4096 (1280x800), dpr?: 0.5..3 (1), yaw?: 0|90|180|270, lazyShadows?: boolean, motion?: 'stand'|'walk'}
//                                     -> 200 {port, rev, size, lazyShadows, positions, byTime, rows, visibility, gpu, ms}
//                                        measured by a connected app tab (offscreen) | 503 | 404 | 400
//   POST /__ports/__shot/:requestId   (the app tab posts the PNG, or {error} JSON, here)
//   POST /__ports/__answer/:requestId (the app tab posts a JSON answer {..} or {error, problems?} here)
//   HMR `ports:quiet` {on}: broadcast while a perf run is claimed - every app tab pauses its game loop
//   POST /__ports/__claim/:requestId  (a tab claims a perf / visibility request before running it: the
//                                      first claim gets 200, every other tab 409 and stays idle, so
//                                      heavy work never runs in two tabs at once)
// Content files (G4, tools/contentFiles.ts): /__content/<kind>[/<id>] (GET / PUT with baseRev, 409 / 422) and
// HMR `content:changed` {kind, id, rev|null}; the routes and the watcher are wired in portsPlugin below.
// HMR custom events: `ports:screenshot`, `ports:visibility` (server -> client), `ports:changed` {id, rev|null} on any
// change/add/remove of <id>.json in the ports directory. Port file changes never trigger Vite's own
// HMR / page reload. Node-only; the request handling is plain node http so tests can drive it.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { basename, dirname, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { checkLayout } from '../src/port/layout.ts';
import { readdirSync } from 'node:fs';
import { PortConflictError, isValidPortId, listPorts, revOf, writePort } from './portFiles.ts';
import { CONTENT_KINDS, contentIdOfFile, createContentMiddleware, syncPropRegistry, watchContent } from './contentFiles.ts';

export const TIMES = ['dawn', 'day', 'dusk', 'night'] as const;
const MAX_BODY = 32 * 1024 * 1024;
export const SHOT_TIMEOUT_MS = 8000;
/** a visibility survey renders 2 small passes per sample; 800 samples on a big port take seconds */
export const SURVEY_TIMEOUT_MS = 120000;
export const FACINGS = ['down', 'up', 'left', 'right'] as const;
/** most frames in one screenshot contact sheet */
export const MAX_FRAMES = 16;
export const SURVEY_YAWS = [0, 90, 180, 270] as const;

export type Send = (event: string, data: unknown) => void;

export interface PortsApiOptions {
  /** ports directory */
  dir: string;
  /** broadcast a custom HMR event to the app tabs */
  send: Send;
  /** how long to wait for a tab to answer a screenshot request (default 8000 ms) */
  shotTimeoutMs?: number;
  /** how long to wait for a tab to answer a visibility survey (default 120000 ms) */
  surveyTimeoutMs?: number;
}

type Next = (err?: unknown) => void;
type Reply = { status: number; type: string; body: string | Buffer };

const jsonReply = (status: number, v: unknown): Reply => ({ status, type: 'application/json; charset=utf-8', body: JSON.stringify(v) });
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((ok, fail) => {
    const chunks: Buffer[] = [];
    let n = 0;
    req.on('data', (c: Buffer) => {
      n += c.length;
      if (n > MAX_BODY) {
        fail(new Error('body too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => ok(Buffer.concat(chunks)));
    req.on('error', fail);
  });
}

function parseJson(buf: Buffer): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(buf.toString('utf8')) };
  } catch {
    return { ok: false };
  }
}

export type ShotHero = { x: number; z: number; facing?: (typeof FACINGS)[number] } | true;

export interface ShotRequestBody {
  time: (typeof TIMES)[number];
  view: 'overview' | { x: number; z: number; zoom?: number; yaw?: number };
  width: number;
  height: number;
  hero?: ShotHero;
  cutaway?: boolean;
  simTime?: number;
  frames?: number;
  frameStep?: number;
}

/** Validates a screenshot request body; returns the normalised request or an error message. */
export function parseShotOptions(v: unknown): ShotRequestBody | string {
  const o = v === undefined ? {} : v;
  if (!isObj(o)) return 'body must be an object';
  const time = o.time ?? 'dusk';
  if (!(TIMES as readonly unknown[]).includes(time)) return `time must be one of ${TIMES.join('|')}`;
  const dim = (k: 'width' | 'height', def: number) => {
    const x = o[k] ?? def;
    return typeof x === 'number' && Number.isInteger(x) && x >= 16 && x <= 4096 ? x : null;
  };
  const width = dim('width', 1280);
  const height = dim('height', 800);
  if (width === null || height === null) return 'width/height must be integers 16..4096';
  const extra: Pick<ShotRequestBody, 'hero' | 'cutaway' | 'simTime' | 'frames' | 'frameStep'> = {};
  if (o.simTime !== undefined) {
    if (typeof o.simTime !== 'number' || !Number.isFinite(o.simTime) || o.simTime < 0 || o.simTime > 1e6) return 'simTime must be a number of seconds 0..1e6';
    extra.simTime = o.simTime;
  }
  if (o.frames !== undefined) {
    if (typeof o.frames !== 'number' || !Number.isInteger(o.frames) || o.frames < 1 || o.frames > MAX_FRAMES) return `frames must be an integer 1..${MAX_FRAMES}`;
    extra.frames = o.frames;
  }
  if (o.frameStep !== undefined) {
    if (typeof o.frameStep !== 'number' || !Number.isFinite(o.frameStep) || o.frameStep <= 0 || o.frameStep > 60) return 'frameStep must be seconds in (0, 60]';
    extra.frameStep = o.frameStep;
  }
  if (o.hero !== undefined) {
    const h = o.hero;
    if (h === true) extra.hero = true;
    else if (isObj(h) && typeof h.x === 'number' && typeof h.z === 'number' && Number.isFinite(h.x) && Number.isFinite(h.z)) {
      if (h.facing !== undefined && !(FACINGS as readonly unknown[]).includes(h.facing)) return `hero.facing must be one of ${FACINGS.join('|')}`;
      extra.hero = { x: h.x, z: h.z, ...(h.facing !== undefined ? { facing: h.facing as (typeof FACINGS)[number] } : {}) };
    } else return 'hero must be true or {x, z, facing?}';
  }
  if (o.cutaway !== undefined) {
    if (typeof o.cutaway !== 'boolean') return 'cutaway must be a boolean';
    if (o.cutaway && extra.hero === undefined) return 'cutaway needs a hero';
    extra.cutaway = o.cutaway;
  }
  const view = o.view ?? 'overview';
  if (view !== 'overview') {
    if (!isObj(view) || typeof view.x !== 'number' || typeof view.z !== 'number' || !Number.isFinite(view.x) || !Number.isFinite(view.z)) return "view must be 'overview' or {x, z, zoom?, yaw?}";
    if (view.zoom !== undefined && !(typeof view.zoom === 'number' && view.zoom > 0 && Number.isFinite(view.zoom))) return 'view.zoom must be a positive number';
    if (view.yaw !== undefined && ![0, 90, 180, 270].includes(view.yaw as number)) return 'view.yaw must be 0|90|180|270';
    return { time: time as (typeof TIMES)[number], view: { x: view.x, z: view.z, ...(view.zoom !== undefined ? { zoom: view.zoom as number } : {}), ...(view.yaw !== undefined ? { yaw: view.yaw as number } : {}) }, width, height, ...extra };
  }
  return { time: time as (typeof TIMES)[number], view, width, height, ...extra };
}

export interface SurveyRequestBody {
  count: number;
  yaws: number[];
  cutaway: boolean;
}

export interface PerfRequestBody {
  times?: (typeof TIMES)[number][];
  positions?: number;
  frames?: number;
  warmup?: number;
  width?: number;
  height?: number;
  dpr?: number;
  yaw?: number;
  lazyShadows?: boolean;
  motion?: 'stand' | 'walk';
  npcLanternShadows?: boolean;
}

/** Validates a perf request body; returns the normalised request (defaults left to the tab) or an error. */
export function parsePerfOptions(v: unknown): PerfRequestBody | string {
  const o = v === undefined ? {} : v;
  if (!isObj(o)) return 'body must be an object';
  const out: PerfRequestBody = {};
  if (o.times !== undefined) {
    if (!Array.isArray(o.times) || o.times.length === 0 || o.times.some((t) => !(TIMES as readonly unknown[]).includes(t))) return `times must be a non-empty array of ${TIMES.join('|')}`;
    out.times = [...new Set(o.times as (typeof TIMES)[number][])];
  }
  const int = (k: 'positions' | 'frames' | 'warmup' | 'width' | 'height', lo: number, hi: number): string | null => {
    const x = o[k];
    if (x === undefined) return null;
    if (typeof x !== 'number' || !Number.isInteger(x) || x < lo || x > hi) return `${k} must be an integer ${lo}..${hi}`;
    out[k] = x;
    return null;
  };
  const e = int('positions', 0, 64) ?? int('frames', 1, 600) ?? int('warmup', 0, 120) ?? int('width', 64, 4096) ?? int('height', 64, 4096);
  if (e) return e;
  if (o.dpr !== undefined) {
    if (typeof o.dpr !== 'number' || !(o.dpr >= 0.5 && o.dpr <= 3)) return 'dpr must be a number 0.5..3';
    out.dpr = o.dpr;
  }
  if (o.yaw !== undefined) {
    if (![0, 90, 180, 270].includes(o.yaw as number)) return 'yaw must be 0|90|180|270';
    out.yaw = o.yaw as number;
  }
  if (o.lazyShadows !== undefined) {
    if (typeof o.lazyShadows !== 'boolean') return 'lazyShadows must be a boolean';
    out.lazyShadows = o.lazyShadows;
  }
  if (o.npcLanternShadows !== undefined) {
    if (typeof o.npcLanternShadows !== 'boolean') return 'npcLanternShadows must be a boolean';
    out.npcLanternShadows = o.npcLanternShadows;
  }
  if (o.motion !== undefined) {
    if (o.motion !== 'stand' && o.motion !== 'walk') return "motion must be 'stand' or 'walk'";
    out.motion = o.motion;
  }
  return out;
}

/** Validates a visibility survey request body; returns the normalised request or an error message. */
export function parseSurveyOptions(v: unknown): SurveyRequestBody | string {
  const o = v === undefined ? {} : v;
  if (!isObj(o)) return 'body must be an object';
  const count = o.count ?? 200;
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > 2000) return 'count must be an integer 1..2000';
  const yaws = o.yaws ?? [...SURVEY_YAWS];
  if (!Array.isArray(yaws) || yaws.length === 0 || yaws.some((y) => !(SURVEY_YAWS as readonly unknown[]).includes(y))) return 'yaws must be a non-empty array of 0|90|180|270';
  const cutaway = o.cutaway ?? false;
  if (typeof cutaway !== 'boolean') return 'cutaway must be a boolean';
  return { count, yaws: [...new Set(yaws as number[])].sort((a, b) => a - b), cutaway };
}

/** Connect-style middleware serving /__ports (pass-through for every other URL). */
export function createPortsMiddleware(opts: PortsApiOptions) {
  const { dir, send } = opts;
  const timeout = opts.shotTimeoutMs ?? SHOT_TIMEOUT_MS;
  const surveyTimeout = opts.surveyTimeoutMs ?? SURVEY_TIMEOUT_MS;
  const pending = new Map<string, (r: Reply) => void>();
  /** requests one tab has claimed (heavy work - surveys, perf runs - must run in one tab only) */
  const claimed = new Set<string>();
  /** perf runs: while one is claimed, every app tab pauses its game loop (`ports:quiet`) */
  const quietFor = new Set<string>();
  const perfIds = new Set<string>();

  const endQuiet = (requestId: string) => {
    perfIds.delete(requestId);
    if (quietFor.delete(requestId) && quietFor.size === 0) send('ports:quiet', { on: false });
  };

  /** broadcast a request to the app tabs; the first answer (posted to __shot / __answer) wins */
  const ask = (event: string, data: Record<string, unknown>, ms: number): Promise<Reply> => {
    const requestId = randomBytes(8).toString('hex');
    return new Promise<Reply>((ok) => {
      const timer = setTimeout(() => {
        pending.delete(requestId);
        claimed.delete(requestId);
        endQuiet(requestId);
        ok(jsonReply(503, { error: `no app tab answered within ${ms / 1000} s (open the game in a browser tab)` }));
      }, ms);
      pending.set(requestId, (r) => {
        clearTimeout(timer);
        claimed.delete(requestId);
        endQuiet(requestId);
        ok(r);
      });
      send(event, { requestId, ...data });
    });
  };

  const handle = async (method: string, path: string, req: IncomingMessage): Promise<Reply> => {
    const parts = path.split('/').filter(Boolean).map(decodeURIComponent); // ['__ports', ...]
    if (parts.length === 1) {
      if (method !== 'GET') return jsonReply(405, { error: 'method-not-allowed' });
      return jsonReply(200, { ports: listPorts(dir) });
    }
    // the tab's answer to a screenshot request (routed before id validation: "__shot" is not an id)
    if (parts[1] === '__shot' && parts.length === 3) {
      if (method !== 'POST') return jsonReply(405, { error: 'method-not-allowed' });
      const done = pending.get(parts[2]);
      if (!done) return jsonReply(410, { error: 'gone', message: 'unknown or already answered request' });
      pending.delete(parts[2]);
      const body = await readBody(req);
      const ct = String(req.headers['content-type'] ?? '');
      if (ct.startsWith('image/png')) done({ status: 200, type: 'image/png', body });
      else {
        const j = parseJson(body);
        const v = j.ok && isObj(j.value) ? j.value : { error: 'bad answer from the app tab' };
        done(jsonReply(Array.isArray(v.problems) ? 422 : 500, { error: 'render-failed', message: v.error, ...(Array.isArray(v.problems) ? { problems: v.problems } : {}) }));
      }
      return { status: 204, type: 'text/plain', body: '' };
    }
    // a tab asks to run a heavy request (perf, visibility): the first claim wins (200), others 409
    if (parts[1] === '__claim' && parts.length === 3) {
      if (method !== 'POST') return jsonReply(405, { error: 'method-not-allowed' });
      if (!pending.has(parts[2]) || claimed.has(parts[2])) return jsonReply(409, { error: 'taken' });
      claimed.add(parts[2]);
      if (perfIds.has(parts[2])) {
        if (quietFor.size === 0) send('ports:quiet', { on: true });
        quietFor.add(parts[2]);
      }
      return jsonReply(200, { ok: true });
    }
    // a tab's JSON answer (visibility survey): {..} -> 200, {error, problems?} -> 422 / 500
    if (parts[1] === '__answer' && parts.length === 3) {
      if (method !== 'POST') return jsonReply(405, { error: 'method-not-allowed' });
      const done = pending.get(parts[2]);
      if (!done) return jsonReply(410, { error: 'gone', message: 'unknown or already answered request' });
      pending.delete(parts[2]);
      const j = parseJson(await readBody(req));
      const v = j.ok && isObj(j.value) ? j.value : { error: 'bad answer from the app tab' };
      if (typeof v.error === 'string') done(jsonReply(Array.isArray(v.problems) ? 422 : 500, { error: 'survey-failed', message: v.error, ...(Array.isArray(v.problems) ? { problems: v.problems } : {}) }));
      else done(jsonReply(200, v));
      return { status: 204, type: 'text/plain', body: '' };
    }
    const id = parts[1];
    if (!isValidPortId(id)) return jsonReply(400, { error: 'bad-request', message: `invalid port id "${id}"` });
    const file = resolve(dir, `${id}.json`);

    if (parts.length === 2 && method === 'GET') {
      if (!existsSync(file)) return jsonReply(404, { error: 'not-found', message: `no port "${id}"` });
      const text = readFileSync(file, 'utf8');
      let raw: unknown;
      let problems: string[] = [];
      try {
        raw = JSON.parse(text);
        problems = checkLayout(raw).problems;
      } catch (e) {
        problems = [`invalid JSON: ${e instanceof Error ? e.message : String(e)}`];
      }
      return jsonReply(200, { id, rev: revOf(text), text, ...(problems.length ? { problems } : {}) });
    }

    if (parts.length === 2 && method === 'PUT') {
      const j = parseJson(await readBody(req));
      if (!j.ok || !isObj(j.value)) return jsonReply(400, { error: 'bad-request', message: 'body must be JSON {raw, baseRev, create?}' });
      const { raw, baseRev, create } = j.value;
      if (create !== undefined && typeof create !== 'boolean') return jsonReply(400, { error: 'bad-request', message: 'create must be a boolean' });
      if (create) {
        if (baseRev !== null && baseRev !== undefined) return jsonReply(400, { error: 'bad-request', message: 'create: true requires baseRev: null' });
      } else if (typeof baseRev !== 'string') return jsonReply(400, { error: 'bad-request', message: 'baseRev must be the rev string the edit is based on (null only with create: true)' });
      const { layout, problems } = checkLayout(raw);
      if (!layout) return jsonReply(422, { error: 'invalid', problems });
      try {
        const w = writePort(id, layout, create ? { dir, mustNotExist: true } : { dir, baseRev: baseRev as string });
        return jsonReply(200, w);
      } catch (e) {
        if (e instanceof PortConflictError) return jsonReply(409, { error: 'conflict', currentRev: e.currentRev, message: e.message });
        throw e;
      }
    }

    if (parts.length === 3 && parts[2] === 'screenshot') {
      if (method !== 'POST') return jsonReply(405, { error: 'method-not-allowed' });
      const buf = await readBody(req);
      const j = buf.length ? parseJson(buf) : ({ ok: true, value: undefined } as const);
      if (!j.ok) return jsonReply(400, { error: 'bad-request', message: 'body must be JSON' });
      const shot = parseShotOptions(j.value);
      if (typeof shot === 'string') return jsonReply(400, { error: 'bad-request', message: shot });
      if (!existsSync(file)) return jsonReply(404, { error: 'not-found', message: `no port "${id}"` });
      return ask('ports:screenshot', { id, ...shot }, timeout);
    }

    if (parts.length === 3 && parts[2] === 'perf') {
      if (method !== 'POST') return jsonReply(405, { error: 'method-not-allowed' });
      const buf = await readBody(req);
      const j = buf.length ? parseJson(buf) : ({ ok: true, value: undefined } as const);
      if (!j.ok) return jsonReply(400, { error: 'bad-request', message: 'body must be JSON' });
      const pv = parsePerfOptions(j.value);
      if (typeof pv === 'string') return jsonReply(400, { error: 'bad-request', message: pv });
      if (!existsSync(file)) return jsonReply(404, { error: 'not-found', message: `no port "${id}"` });
      // the request id is chosen inside ask(); mark it as a perf run when the tab claims it
      const before = new Set(pending.keys());
      const p = ask('ports:perf', { id, ...pv }, surveyTimeout);
      for (const k of pending.keys()) if (!before.has(k)) perfIds.add(k);
      return p;
    }

    if (parts.length === 3 && parts[2] === 'visibility') {
      if (method !== 'POST') return jsonReply(405, { error: 'method-not-allowed' });
      const buf = await readBody(req);
      const j = buf.length ? parseJson(buf) : ({ ok: true, value: undefined } as const);
      if (!j.ok) return jsonReply(400, { error: 'bad-request', message: 'body must be JSON' });
      const sv = parseSurveyOptions(j.value);
      if (typeof sv === 'string') return jsonReply(400, { error: 'bad-request', message: sv });
      if (!existsSync(file)) return jsonReply(404, { error: 'not-found', message: `no port "${id}"` });
      return ask('ports:visibility', { id, ...sv }, surveyTimeout);
    }
    return parts.length === 2 ? jsonReply(405, { error: 'method-not-allowed' }) : jsonReply(404, { error: 'not-found' });
  };

  return (req: IncomingMessage, res: ServerResponse, next: Next): void => {
    const path = (req.url ?? '').split('?')[0];
    if (path !== '/__ports' && !path.startsWith('/__ports/')) return next();
    handle((req.method ?? 'GET').toUpperCase(), path, req)
      .catch((e: unknown) => jsonReply(500, { error: 'internal', message: e instanceof Error ? e.message : String(e) }))
      .then((r) => {
        res.statusCode = r.status;
        res.setHeader('content-type', r.type);
        res.setHeader('cache-control', 'no-store');
        res.end(r.body);
      });
  };
}

export interface WatcherLike {
  on(event: 'add' | 'change' | 'unlink', cb: (file: string) => void): unknown;
}

/** `<dir>/<valid id>.json` -> id, else null (temp files of atomic writes etc. are ignored). */
export function portIdOfFile(dir: string, file: string): string | null {
  if (resolve(dirname(file)) !== resolve(dir)) return null;
  const b = basename(file);
  if (!b.endsWith('.json')) return null;
  const id = b.slice(0, -5);
  return isValidPortId(id) ? id : null;
}

/** Emits `ports:changed` {id, rev|null} (debounced per id, deduplicated by rev) for port file changes. */
export function watchPorts(watcher: WatcherLike, dir: string, send: Send, debounceMs = 60): void {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const last = new Map<string, string | null>();
  const fire = (id: string) => {
    timers.delete(id);
    const file = resolve(dir, `${id}.json`);
    let rev: string | null = null;
    try {
      rev = revOf(readFileSync(file, 'utf8'));
    } catch {
      rev = null;
    }
    if (last.has(id) && last.get(id) === rev) return;
    last.set(id, rev);
    send('ports:changed', { id, rev });
  };
  const on = (file: string) => {
    const id = portIdOfFile(dir, file);
    if (!id) return;
    clearTimeout(timers.get(id));
    timers.set(id, setTimeout(() => fire(id), debounceMs));
  };
  for (const ev of ['add', 'change', 'unlink'] as const) watcher.on(ev, on);
}

export function portsPlugin(opts: { dir?: string } = {}): Plugin {
  let dir = opts.dir ?? '';
  return {
    name: 'qimingxing-ports',
    apply: 'serve',
    configResolved(config) {
      dir = resolve(config.root, opts.dir ?? 'src/content/ports');
    },
    configureServer(server) {
      const send: Send = (event, data) => server.ws.send(event, data);
      server.middlewares.use(createPortsMiddleware({ dir, send }));
      server.watcher.add(dir);
      watchPorts(server.watcher, dir, send);
      installNpcSheetListing(server, resolve(server.config.root, 'public/sprites/npc'));
      // content files (prop definitions …): routes, watcher, and the node-side prop registry the port routes validate with
      syncPropRegistry();
      server.middlewares.use(createContentMiddleware());
      for (const k of Object.values(CONTENT_KINDS)) {
        server.watcher.add(k.dir());
        watchContent(server.watcher, k.kind, k.dir(), send);
      }
    },
    // port files are data for the designer, not modules: never HMR / full-reload on them
    hotUpdate({ file }) {
      if (portIdOfFile(dir, file) !== null || resolve(dirname(file)) === resolve(dir)) return [];
      // content files are data too: `content:changed` tells the app (see src/props/bundled.ts)
      if (Object.values(CONTENT_KINDS).some((k) => contentIdOfFile(k.dir(), file) !== null)) return [];
    },
  };
}

// ---------------------------------------------------------------- NPC sprite sheets (dev only)
//   GET /__sprites/npc -> 200 {sheets: string[]}: names of the *.json files in public/sprites/npc
//   HMR `sprites:npc-changed` {name} when a sheet's .json / .png is added, changed or removed
//   (debounced), so the game reloads its crowd atlas without a restart. Production builds use the
//   bundled index src/game/npcSheets.json written by `npm run sprites:check`.
export function npcSheetNames(dir: string): string[] {
  try {
    return readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => f.slice(0, -5))
      .sort();
  } catch {
    return [];
  }
}

function installNpcSheetListing(server: { middlewares: { use(fn: (req: IncomingMessage, res: ServerResponse, next: Next) => void): void }; watcher: WatcherLike & { add(p: string): unknown }; ws: { send(event: string, data: unknown): void } }, dir: string): void {
  server.middlewares.use((req, res, next) => {
    if ((req.url ?? '').split('?')[0] !== '/__sprites/npc') return next();
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    res.end(JSON.stringify({ sheets: npcSheetNames(dir) }));
  });
  server.watcher.add(dir);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const on = (file: string) => {
    if (resolve(dirname(file)) !== resolve(dir) || !/\.(json|png)$/.test(file)) return;
    clearTimeout(timer);
    timer = setTimeout(() => server.ws.send('sprites:npc-changed', { name: basename(file).replace(/\.(json|png)$/, '') }), 150);
  };
  for (const ev of ['add', 'change', 'unlink'] as const) server.watcher.on(ev, on);
}
