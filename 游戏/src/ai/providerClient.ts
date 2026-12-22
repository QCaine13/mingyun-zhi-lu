// Universal AI client for the dev-server /__ai proxy (M-E2). Browser + Node pure:
// imports ONLY ./types.ts — no Node built-ins, no DOM beyond fetch/AbortController/setTimeout.
// The fallback generator is injected per call so this module stays decoupled from M-E4.

import type { AiRequestPayload, AiResponse, AiStatusInfo } from './types.ts';

export type FallbackGenerator = (req: AiRequestPayload) => AiResponse;

export interface AiProviderClientOptions {
  /** default '' (same origin); a trailing '/' is stripped */
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  /** default 15_000 */
  timeoutMs?: number;
}

export const OFFLINE_AI_STATUS: AiStatusInfo = {
  available: false,
  activeProvider: 'fallback',
  configuredProviders: ['fallback'],
  visionCapable: false,
};

const PROVIDERS = new Set(['gemini', 'openai', 'ollama', 'fallback']);

function isStatus(v: unknown): v is AiStatusInfo {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.available === 'boolean' &&
    typeof o.activeProvider === 'string' &&
    PROVIDERS.has(o.activeProvider) &&
    Array.isArray(o.configuredProviders) &&
    o.configuredProviders.every((p) => PROVIDERS.has(p)) &&
    typeof o.visionCapable === 'boolean'
  );
}

/** Looks like a proxy answer: an object with a provider (a 'fallback' must carry degradedReason) and a string replyText. */
function isResponse(v: unknown): v is AiResponse {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  if (typeof o.provider !== 'string' || !PROVIDERS.has(o.provider)) return false;
  if (o.provider === 'fallback' && typeof o.degradedReason !== 'string') return false;
  return typeof o.replyText === 'string';
}

function reduceStatus(v: AiStatusInfo): AiStatusInfo {
  return {
    available: v.available,
    activeProvider: v.activeProvider,
    configuredProviders: [...v.configuredProviders],
    visionCapable: v.visionCapable,
    ...(typeof v.model === 'string' ? { model: v.model } : {}),
  };
}

export class AiProviderClient {
  private readonly baseUrl: string;
  private readonly fetchImpl?: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options?: AiProviderClientOptions) {
    this.baseUrl = (options?.baseUrl ?? '').replace(/\/+$/, '');
    this.fetchImpl = options?.fetchImpl;
    this.timeoutMs = options?.timeoutMs ?? 15_000;
  }

  /** GET /__ai/status; any failure -> a fresh copy of OFFLINE_AI_STATUS. */
  async getStatus(): Promise<AiStatusInfo> {
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), this.timeoutMs);
      let res: Response;
      try {
        res = await (this.fetchImpl ?? globalThis.fetch)(`${this.baseUrl}/__ai/status`, { signal: ctl.signal });
      } finally {
        clearTimeout(timer);
      }
      if (!res.ok) return { ...OFFLINE_AI_STATUS, configuredProviders: [...OFFLINE_AI_STATUS.configuredProviders] };
      const body: unknown = await res.json();
      if (!isStatus(body)) return { ...OFFLINE_AI_STATUS, configuredProviders: [...OFFLINE_AI_STATUS.configuredProviders] };
      return reduceStatus(body);
    } catch {
      return { ...OFFLINE_AI_STATUS, configuredProviders: [...OFFLINE_AI_STATUS.configuredProviders] };
    }
  }

  observe(payload: AiRequestPayload, fallbackFn: FallbackGenerator): Promise<AiResponse> {
    return this.post('/__ai/observe', payload, fallbackFn);
  }

  chat(payload: AiRequestPayload, fallbackFn: FallbackGenerator): Promise<AiResponse> {
    return this.post('/__ai/chat', payload, fallbackFn);
  }

  /**
   * POST the payload; on any transport/contract failure (or the proxy's own fallback
   * answer) use `fallbackFn(payload)` and tag the result with the degraded reason.
   * Our reason wins over one the fallback result may already carry. Only errors
   * thrown by fallbackFn itself propagate — the class never throws for network reasons.
   */
  private async post(path: string, payload: AiRequestPayload, fallbackFn: FallbackGenerator): Promise<AiResponse> {
    const degraded = async (reason: string): Promise<AiResponse> => ({ ...fallbackFn(payload), degradedReason: reason });
    if (payload.forceFallback === true) return degraded('force_fallback');
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), this.timeoutMs);
    let res: Response;
    try {
      res = await (this.fetchImpl ?? globalThis.fetch)(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        signal: ctl.signal,
      });
    } catch (e) {
      return degraded(e instanceof Error && e.name === 'AbortError' ? 'proxy_timeout' : 'proxy_unreachable');
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) return degraded(`proxy_http_${res.status}`);
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      return degraded('proxy_invalid_response');
    }
    if (!isResponse(body)) return degraded('proxy_invalid_response');
    if (body.provider === 'fallback') return degraded(body.degradedReason ?? 'proxy_invalid_response');
    const { ok: _ok, ...rest } = body as AiResponse & { ok?: unknown };
    return rest;
  }
}
