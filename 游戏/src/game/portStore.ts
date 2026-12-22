// Client-side port store. In dev it talks to the /__ports API of tools/vitePortsPlugin.ts and
// listens for `ports:changed`; in a production build it reads the ports bundled with the app
// (read-only). The production glob lives in ./bundledPorts.ts, loaded only in production builds,
// so the dev server never treats this module as a glob importer of the ports directory.
import { LayoutError, type PortLayout } from '../port/layout';
import { parsePort, toRaw } from '../port/format';

export interface PortSummary {
  id: string;
  name: string;
  width: number;
  depth: number;
  style: string;
  rev: string;
  /** the file is not a valid layout (other fields are placeholders) */
  error?: string;
}

export interface LoadedPort {
  id: string;
  layout: PortLayout;
  /** revision of the file text (sha1 prefix); pass it back as baseRev when saving */
  rev: string;
  text: string;
}

export interface PortChange {
  id: string;
  /** new revision, or null when the file was removed */
  rev: string | null;
}

/** Saving failed because the file on disk is not the revision the edit was based on. */
export class PortConflictError extends Error {
  readonly currentRev: string | null;
  constructor(message: string, currentRev: string | null) {
    super(message);
    this.name = 'PortConflictError';
    this.currentRev = currentRev;
  }
}

/** Saving failed because the layout is not valid (problems as reported by validateLayout). */
export class PortInvalidError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`invalid port layout:\n  - ${problems.join('\n  - ')}`);
    this.name = 'PortInvalidError';
    this.problems = problems;
  }
}

/** The port does not exist. */
export class PortNotFoundError extends Error {
  constructor(id: string) {
    super(`no such port: ${id}`);
    this.name = 'PortNotFoundError';
  }
}

export interface PortStore {
  /** false in production builds (save throws) */
  readonly writable: boolean;
  list(): Promise<PortSummary[]>;
  /** Throws PortNotFoundError, or LayoutError if the file is not a valid layout. */
  load(id: string): Promise<LoadedPort>;
  /**
   * Writes the layout (formatted by the server). `baseRev`: the rev it was loaded/saved at; null
   * only together with `create: true` for a new file. Throws PortConflictError / PortInvalidError.
   */
  save(id: string, layout: PortLayout, baseRev: string | null, opts?: { create?: boolean }): Promise<{ rev: string; text: string }>;
  /** Called when a port file is changed, added or removed on disk (by anyone, including our own saves). Returns an unsubscribe function. */
  onExternalChange(cb: (e: PortChange) => void): () => void;
}

async function json(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

class DevPortStore implements PortStore {
  readonly writable = true;
  private listeners = new Set<(e: PortChange) => void>();

  constructor() {
    import.meta.hot?.on('ports:changed', (e: PortChange) => {
      for (const cb of this.listeners) cb(e);
    });
  }

  async list(): Promise<PortSummary[]> {
    const res = await fetch('/__ports', { cache: 'no-store' });
    if (!res.ok) throw new Error(`GET /__ports: ${res.status}`);
    return ((await res.json()) as { ports: PortSummary[] }).ports;
  }

  async load(id: string): Promise<LoadedPort> {
    const res = await fetch(`/__ports/${encodeURIComponent(id)}`, { cache: 'no-store' });
    if (!(res.headers.get('content-type') ?? '').includes('json')) {
      // dev server started without the ports plugin (no vite.config.ts yet): read the file as a module
      console.info('[portStore] /__ports is not available; restart the dev server to enable the ports API');
      if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)) throw new PortNotFoundError(id);
      let text: string;
      try {
        text = ((await import(/* @vite-ignore */ `/src/content/ports/${id}.json?raw`)) as { default: string }).default;
      } catch {
        throw new PortNotFoundError(id);
      }
      return { id, layout: parsePort(text), rev: hashRev(text), text };
    }
    if (res.status === 404) throw new PortNotFoundError(id);
    const body = await json(res);
    if (!res.ok) throw new Error(`GET /__ports/${id}: ${res.status} ${String(body.error ?? '')}`);
    const text = String(body.text);
    return { id, layout: parsePort(text), rev: String(body.rev), text };
  }

  async save(id: string, layout: PortLayout, baseRev: string | null, opts: { create?: boolean } = {}): Promise<{ rev: string; text: string }> {
    const res = await fetch(`/__ports/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ raw: toRaw(layout), baseRev, ...(opts.create ? { create: true } : {}) }),
    });
    const body = await json(res);
    if (res.status === 409) throw new PortConflictError(String(body.message ?? `port "${id}" changed on disk`), (body.currentRev as string | null) ?? null);
    if (res.status === 422) throw new PortInvalidError((body.problems as string[]) ?? []);
    if (!res.ok) throw new Error(`PUT /__ports/${id}: ${res.status} ${String(body.error ?? '')}`);
    return { rev: String(body.rev), text: String(body.text) };
  }

  onExternalChange(cb: (e: PortChange) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
}

/** djb2-style text hash (production revs only need to be stable within one build). */
const hashRev = (t: string) => {
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
  return h.toString(16).padStart(12, '0');
};

class BundledPortStore implements PortStore {
  readonly writable = false;
  private files: Promise<Record<string, () => Promise<string>>> = import('./bundledPorts').then((m) => m.bundledPorts);

  async list(): Promise<PortSummary[]> {
    const files = await this.files;
    const out: PortSummary[] = [];
    for (const id of Object.keys(files).sort()) {
      const text = await files[id]();
      try {
        const L = parsePort(text);
        out.push({ id, name: L.name, width: L.width, depth: L.depth, style: L.style, rev: hashRev(text) });
      } catch (e) {
        out.push({ id, name: id, width: 0, depth: 0, style: '', rev: hashRev(text), error: e instanceof LayoutError ? e.problems.join('; ') : String(e) });
      }
    }
    return out;
  }

  async load(id: string): Promise<LoadedPort> {
    const f = (await this.files)[id];
    if (!f) throw new PortNotFoundError(id);
    const text = await f();
    return { id, layout: parsePort(text), rev: hashRev(text), text };
  }

  async save(): Promise<{ rev: string; text: string }> {
    throw new Error('ports are read-only in a production build');
  }

  onExternalChange(): () => void {
    return () => {};
  }
}

let store: PortStore | null = null;
export function portStore(): PortStore {
  return (store ??= import.meta.env.DEV ? new DevPortStore() : new BundledPortStore());
}
