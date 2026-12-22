// Dev-server-only AI proxy (M-E2): Gemini / OpenAI-compatible / Ollama with optional
// screenshot (vision) payloads. Keys are read server-side through `env` and are never
// serialised into any reply. Every failure degrades to an HTTP-200 `provider:'fallback'`
// AiResponse skeleton so the front end never sees a red console or a dev-server crash.
//
// Plain Node http handler + a thin Vite plugin (same pattern as vitePortsPlugin.ts).

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

import type { AiProviderKind, AiRequestPayload, AiResponse, AiStatusInfo } from '../src/ai/types.ts';
import { AI_GUARDRAIL_LIMITS } from '../src/ai/types.ts';
import type { Emotion } from '../src/puzzle/debate.ts';

export interface AiPluginOptions {
  /** default process.env */
  env?: Record<string, string | undefined>;
  /** default globalThis.fetch */
  fetchImpl?: typeof fetch;
  /** default 12_000 */
  timeoutMs?: number;
  /** default 30 */
  maxRequestsPerMinute?: number;
  /** default 2 * 1024 * 1024 */
  maxBodyBytes?: number;
  /** default Date.now — rate-limit window + latency; injectable for tests */
  now?: () => number;
}

/** Internal resolution detail; MAY hold the key — never serialised to a client. */
export interface AiResolvedConfig {
  provider: AiProviderKind;
  configuredProviders: AiProviderKind[];
  key?: string;
  base?: string;
  model?: string;
  visionCapable: boolean;
}

const DATA_URL_RE = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/;
const EMOTIONS = new Set(['neutral', 'confident', 'shocked', 'sweat']);
const OLLAMA_VISION_RE = /(llava|vision|-vl\b|vl:|minicpm-v|moondream|gemma3|bakllava)/i;

const DEFAULT_SYSTEM =
  'You are a character in a 1550s sailing game. Answer ONLY with one JSON object ' +
  '{ "emotion": "neutral|confident|shocked|sweat", "bubbleText"?: string, "replyText": string, ' +
  '"quickReplies"?: string[], "effects"?: [] }.';

const trim = (v: string | undefined): string => (v ?? '').trim();
const stripSlash = (v: string): string => v.replace(/\/+$/, '');

function visionOverride(env: Record<string, string | undefined>): boolean | null {
  const v = trim(env.QIMINGXING_AI_VISION).toLowerCase();
  if (v === '1' || v === 'true') return true;
  if (v === '0' || v === 'false') return false;
  return null;
}

export function resolveAiConfig(env: Record<string, string | undefined>): AiResolvedConfig {
  const providers: AiProviderKind[] = [];
  const cfg: AiResolvedConfig = { provider: 'fallback', configuredProviders: providers, visionCapable: false };
  const ov = visionOverride(env);

  if (trim(env.GEMINI_API_KEY)) providers.push('gemini');
  if (trim(env.OPENAI_API_KEY)) providers.push('openai');
  if (trim(env.OLLAMA_HOST)) providers.push('ollama');
  providers.push('fallback');

  const pick = (name: string): boolean => {
    switch (name) {
      case 'gemini':
        if (!trim(env.GEMINI_API_KEY)) return false;
        cfg.provider = 'gemini';
        cfg.key = trim(env.GEMINI_API_KEY);
        cfg.base = stripSlash(trim(env.GEMINI_BASE_URL) || 'https://generativelanguage.googleapis.com/v1beta');
        cfg.model = trim(env.GEMINI_MODEL) || 'gemini-2.5-flash';
        cfg.visionCapable = ov ?? true;
        return true;
      case 'openai':
        if (!trim(env.OPENAI_API_KEY)) return false;
        cfg.provider = 'openai';
        cfg.key = trim(env.OPENAI_API_KEY);
        cfg.base = stripSlash(trim(env.OPENAI_BASE_URL) || 'https://api.openai.com/v1');
        cfg.model = trim(env.OPENAI_MODEL) || 'gpt-4o-mini';
        cfg.visionCapable = ov ?? true;
        return true;
      case 'ollama':
        if (!trim(env.OLLAMA_HOST)) return false;
        cfg.provider = 'ollama';
        cfg.base = stripSlash(trim(env.OLLAMA_HOST));
        cfg.model = trim(env.OLLAMA_MODEL) || 'qwen2.5:7b';
        cfg.visionCapable = ov ?? OLLAMA_VISION_RE.test(cfg.model);
        return true;
      default:
        return false;
    }
  };

  const wanted = trim(env.QIMINGXING_AI_PROVIDER).toLowerCase();
  if (wanted === 'fallback') {
    cfg.provider = 'fallback';
    return cfg;
  }
  if (wanted === 'gemini' || wanted === 'openai' || wanted === 'ollama') {
    if (pick(wanted)) return cfg;
    cfg.provider = 'fallback';
    return cfg;
  }
  for (const p of ['gemini', 'openai', 'ollama'] as const) if (pick(p)) return cfg;
  cfg.provider = 'fallback';
  return cfg;
}

export function aiStatusOf(config: AiResolvedConfig): AiStatusInfo {
  return {
    available: config.provider !== 'fallback',
    activeProvider: config.provider,
    configuredProviders: [...config.configuredProviders],
    visionCapable: config.provider === 'fallback' ? false : config.visionCapable,
    ...(config.provider !== 'fallback' && config.model ? { model: config.model } : {}),
  };
}

/** Best-effort JSON object out of model output: bare, ```json fenced, or embedded. */
export function extractJsonObject(text: string): unknown | null {
  let s = text.trim();
  const fence = /^```(?:json)?\s*([\s\S]*?)```\s*$/m.exec(s);
  if (fence) s = fence[1].trim();
  let v: unknown = null;
  try {
    v = JSON.parse(s);
  } catch {
    const a = s.indexOf('{');
    const b = s.lastIndexOf('}');
    if (a >= 0 && b > a) {
      try {
        v = JSON.parse(s.slice(a, b + 1));
      } catch {
        return null;
      }
    }
  }
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? v : null;
}

export function buildProviderRequest(
  config: AiResolvedConfig,
  payload: AiRequestPayload,
): { url: string; init: { method: 'POST'; headers: Record<string, string>; body: string }; usedVision: boolean } | null {
  if (config.provider === 'fallback' || !config.base || !config.model) return null;

  const system = typeof payload.systemPrompt === 'string' && payload.systemPrompt.trim() ? payload.systemPrompt : DEFAULT_SYSTEM;
  const user =
    typeof payload.userPrompt === 'string' && payload.userPrompt.trim()
      ? payload.userPrompt
      : JSON.stringify({
          mode: payload.mode,
          speaker: payload.speaker,
          playerMessage: payload.playerMessage,
          observation: { ...payload.observation, screenshotDataUrl: undefined },
          memory: payload.memory,
        });

  const shot = payload.observation?.screenshotDataUrl;
  const m = config.visionCapable && typeof shot === 'string' ? DATA_URL_RE.exec(shot) : null;
  const usedVision = m !== null;
  const mime = m?.[1];
  const data = m?.[2];

  const headers: Record<string, string> = { 'content-type': 'application/json' };
  let url: string;
  let body: unknown;

  switch (config.provider) {
    case 'gemini':
      headers['x-goog-api-key'] = config.key ?? '';
      url = `${config.base}/models/${encodeURIComponent(config.model)}:generateContent`;
      body = {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: usedVision ? [{ text: user }, { inline_data: { mime_type: mime, data } }] : [{ text: user }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.8 },
      };
      break;
    case 'openai':
      headers.authorization = `Bearer ${config.key ?? ''}`;
      url = `${config.base}/chat/completions`;
      body = {
        model: config.model,
        temperature: 0.8,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          {
            role: 'user',
            content: usedVision ? [{ type: 'text', text: user }, { type: 'image_url', image_url: { url: shot } }] : user,
          },
        ],
      };
      break;
    case 'ollama':
      url = `${config.base}/api/chat`;
      body = {
        model: config.model,
        stream: false,
        format: 'json',
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user, ...(usedVision ? { images: [data] } : {}) },
        ],
      };
      break;
    default:
      return null;
  }
  return { url, init: { method: 'POST', headers, body: JSON.stringify(body) }, usedVision };
}

/** Model text per provider shape; null = unreadable body. */
function outputTextOf(provider: AiProviderKind, body: unknown): string | null {
  if (typeof body !== 'object' || body === null) return null;
  const o = body as Record<string, unknown>;
  if (provider === 'gemini') {
    const parts = (o.candidates as { content?: { parts?: { text?: string }[] } }[] | undefined)?.[0]?.content?.parts;
    if (!Array.isArray(parts)) return null;
    return parts.map((p) => p.text ?? '').join('');
  }
  if (provider === 'openai') return ((o.choices as { message?: { content?: string } }[] | undefined)?.[0]?.message?.content ?? null) as string | null;
  return ((o.message as { content?: string } | undefined)?.content ?? null) as string | null;
}

/** A valid payload: object with string mode, object speaker, object observation. */
function validPayload(v: unknown): v is AiRequestPayload {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return typeof o.mode === 'string' && typeof o.speaker === 'object' && o.speaker !== null && typeof o.observation === 'object' && o.observation !== null;
}

export function createAiRequestHandler(options?: AiPluginOptions): (req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void) => void {
  const env = options?.env ?? process.env;
  const fetchImpl = options?.fetchImpl ?? globalThis.fetch;
  const timeoutMs = options?.timeoutMs ?? 12_000;
  const maxRpm = options?.maxRequestsPerMinute ?? 30;
  const maxBody = options?.maxBodyBytes ?? 2 * 1024 * 1024;
  const now = options?.now ?? Date.now;
  const hits = new Map<string, number[]>();

  const send = (res: ServerResponse, status: number, body: unknown): void => {
    if (res.writableEnded) return;
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
  };

  const degraded = (res: ServerResponse, payload: AiRequestPayload, reason: string): void => {
    send(res, 200, {
      ok: false,
      provider: 'fallback',
      degradedReason: reason,
      mode: payload.mode,
      speaker: payload.speaker,
      emotion: 'neutral',
      replyText: '',
      effects: [],
      usedVision: false,
    } satisfies AiResponse & { ok: boolean });
  };

  const limited = (key: string): boolean => {
    const t = now();
    const w = (hits.get(key) ?? []).filter((x) => t - x < 60_000);
    if (w.length >= maxRpm) {
      hits.set(key, w);
      return true;
    }
    w.push(t);
    hits.set(key, w);
    return false;
  };

  const readBody = (req: IncomingMessage): Promise<{ ok: true; text: string } | { ok: false; reason: string }> =>
    new Promise((resolve) => {
      const len = Number(req.headers['content-length'] ?? 0);
      if (Number.isFinite(len) && len > maxBody) {
        req.pause();
        resolve({ ok: false, reason: 'payload_too_large' });
        return;
      }
      let n = 0;
      let over = false;
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => {
        n += c.length;
        if (n > maxBody && !over) {
          over = true;
          req.pause();
          resolve({ ok: false, reason: 'payload_too_large' });
          return;
        }
        if (!over) chunks.push(c);
      });
      req.on('end', () => resolve({ ok: true, text: Buffer.concat(chunks).toString('utf8') }));
      req.on('error', () => resolve({ ok: false, reason: 'invalid_json' }));
    });

  const post = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    // cross-site guard: a page on another origin must not spend the developer's quota
    const origin = req.headers.origin;
    if (origin) {
      try {
        if (new URL(origin).host !== req.headers.host) {
          send(res, 403, { error: 'cross_origin' });
          return;
        }
      } catch {
        send(res, 403, { error: 'cross_origin' });
        return;
      }
    }
    if (!(req.headers['content-type'] ?? '').startsWith('application/json')) {
      send(res, 415, { error: 'unsupported_media_type' });
      return;
    }
    const body = await readBody(req);
    if (!body.ok) {
      send(res, body.reason === 'payload_too_large' ? 413 : 400, { error: body.reason });
      res.on('finish', () => req.destroy());
      return;
    }
    let payload: unknown;
    try {
      payload = JSON.parse(body.text);
    } catch {
      send(res, 400, { error: 'invalid_json' });
      return;
    }
    if (!validPayload(payload)) {
      send(res, 400, { error: 'invalid_payload' });
      return;
    }
    if (limited(req.socket.remoteAddress ?? 'local')) {
      degraded(res, payload, 'rate_limited');
      return;
    }
    const config = resolveAiConfig(env);
    if (payload.forceFallback === true || config.provider === 'fallback') {
      degraded(res, payload, 'fallback_only');
      return;
    }
    const req0 = buildProviderRequest(config, payload);
    if (!req0) {
      degraded(res, payload, 'fallback_only');
      return;
    }
    const t0 = now();
    let upRes: Response;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      upRes = await fetchImpl(req0.url, { ...req0.init, signal: ctl.signal });
    } catch (e) {
      degraded(res, payload, e instanceof Error && e.name === 'AbortError' ? 'upstream_timeout' : 'upstream_error');
      return;
    } finally {
      clearTimeout(timer);
    }
    if (!upRes.ok) {
      degraded(res, payload, `upstream_http_${upRes.status}`);
      return;
    }
    let upBody: unknown;
    try {
      upBody = await upRes.json();
    } catch {
      degraded(res, payload, 'upstream_error');
      return;
    }
    const text = outputTextOf(config.provider, upBody);
    const obj = typeof text === 'string' ? extractJsonObject(text) : null;
    if (typeof obj !== 'object' || obj === null) {
      degraded(res, payload, 'invalid_output');
      return;
    }
    const o = obj as Record<string, unknown>;
    if (typeof o.replyText !== 'string' || !o.replyText) {
      degraded(res, payload, 'invalid_output');
      return;
    }
    const reply: AiResponse & { ok: boolean } = {
      ok: true,
      provider: config.provider,
      model: config.model,
      mode: payload.mode,
      speaker: payload.speaker,
      emotion: typeof o.emotion === 'string' && EMOTIONS.has(o.emotion) ? (o.emotion as Emotion) : 'neutral',
      replyText: o.replyText,
      effects: Array.isArray(o.effects) ? o.effects.filter((e) => typeof e === 'object' && e !== null && typeof (e as { type?: unknown }).type === 'string') : [],
      usedVision: req0.usedVision,
      latencyMs: now() - t0,
    };
    const final: AiResponse & { ok: boolean } = {
      ...reply,
      ...(typeof o.bubbleText === 'string' ? { bubbleText: o.bubbleText.slice(0, AI_GUARDRAIL_LIMITS.maxBubbleChars) } : {}),
      ...(Array.isArray(o.quickReplies) ? { quickReplies: o.quickReplies.filter((q): q is string => typeof q === 'string') } : {}),
    };
    send(res, 200, final);
  };

  return (req, res, next) => {
    void (async () => {
      const path = new URL(req.url ?? '/', 'http://x').pathname;
      if (!path.startsWith('/__ai/')) {
        next();
        return;
      }
      if (path === '/__ai/status' && req.method === 'GET') {
        send(res, 200, aiStatusOf(resolveAiConfig(env)));
        return;
      }
      if (path === '/__ai/observe' || path === '/__ai/chat' || path === '/__ai/status') {
        if (req.method !== (path === '/__ai/status' ? 'GET' : 'POST')) {
          send(res, 405, { error: 'method_not_allowed' });
          return;
        }
        await post(req, res);
        return;
      }
      send(res, 404, { error: 'not_found' });
    })().catch(() => send(res, 500, { error: 'internal' }));
  };
}

export function aiPlugin(options?: AiPluginOptions): Plugin {
  return {
    name: 'qimingxing-ai-proxy',
    configureServer(server) {
      server.middlewares.use(createAiRequestHandler(options));
    },
  };
}
