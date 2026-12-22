// Prop definitions through the dev server's content API (/__content/props) and the running game's
// prop registry.
//
// Keeping the running view current. The game registers the bundled definition files at page load
// (src/props/bundled.ts) and does not hot-reload them. The workshop keeps the registry equal to
// the files on disk instead: after its own saves, and on every `content:changed` event for props
// (an agent or another tab saved a definition) it fetches the file, re-registers the library
// (setPropDefs) and asks its host to rebuild whatever is shown, so a port in the designer shows the
// new look without a page reload. While a definition is being edited, the registry holds the
// draft on top of the saved library (the turntable and "try it in a port" build it); leaving the
// workshop puts the saved library back.
import { parsePropDef } from '../../props/format';
import { propDefs, setPropDefs } from '../../props/registry';
import type { PropDef } from '../../props/types';

export interface ContentSummary {
  id: string;
  label?: string;
  error?: string;
  [k: string]: unknown;
}

export class ContentConflict extends Error {
  constructor(readonly currentRev: string | null, message: string) {
    super(message);
  }
}
export class ContentInvalid extends Error {
  constructor(readonly problems: string[]) {
    super(problems.join('; '));
  }
}

/** The saved library (what is on disk, as far as this tab knows) + the draft being edited. */
export class PropLibrary {
  private saved = new Map<string, PropDef>();
  private revs = new Map<string, string>();
  private draft: PropDef | null = null;
  /** called after the registry changed because a file changed on disk (id, or null when removed) */
  onExternal: ((id: string, def: PropDef | null) => void) | null = null;

  constructor() {
    for (const d of propDefs()) this.saved.set(d.id, d);
    import.meta.hot?.on('content:changed', (e: { kind: string; id: string; rev: string | null }) => {
      if (e.kind !== 'props') return;
      if (e.rev !== null && this.revs.get(e.id) === e.rev) return; // our own save
      void this.reload(e.id).then((d) => this.onExternal?.(e.id, d));
    });
  }

  list(): PropDef[] {
    return [...this.saved.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
  }
  get(id: string): PropDef | undefined {
    return this.saved.get(id);
  }
  rev(id: string): string | undefined {
    return this.revs.get(id);
  }

  /** Puts the saved library (plus the draft, if any) into the game's registry. */
  register(draft: PropDef | null = this.draft): void {
    this.draft = draft;
    const list = [...this.saved.values()].filter((d) => d.id !== draft?.id);
    setPropDefs(draft ? [...list, draft] : list);
  }

  /** Summaries of every file (invalid files carry `error`). */
  async summaries(): Promise<ContentSummary[]> {
    const r = await fetch('/__content/props', { cache: 'no-store' });
    if (!r.ok) throw new Error(`读取道具列表失败（HTTP ${r.status}）`);
    return ((await r.json()) as { items: ContentSummary[] }).items;
  }

  /** Reads one file from disk into the library (null if it is gone or invalid). */
  async reload(id: string): Promise<PropDef | null> {
    const r = await fetch(`/__content/props/${encodeURIComponent(id)}`, { cache: 'no-store' });
    if (r.status === 404) {
      this.saved.delete(id);
      this.revs.delete(id);
      this.register();
      return null;
    }
    const j = (await r.json()) as { rev: string; text: string; problems?: string[] };
    this.revs.set(id, j.rev);
    if (j.problems?.length) return null;
    try {
      const d = parsePropDef(j.text);
      this.saved.set(id, d);
      this.register();
      return d;
    } catch {
      return null;
    }
  }

  /** Writes a definition (create when it has no rev yet). Throws ContentConflict / ContentInvalid. */
  async save(def: PropDef, raw: unknown, baseRev: string | null): Promise<string> {
    const body = baseRev === null ? { raw, baseRev: null, create: true } : { raw, baseRev };
    const r = await fetch(`/__content/props/${encodeURIComponent(def.id)}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = (await r.json().catch(() => ({}))) as { rev?: string; currentRev?: string | null; message?: string; problems?: string[] };
    if (r.status === 409) throw new ContentConflict(j.currentRev ?? null, j.message ?? 'conflict');
    if (r.status === 422) throw new ContentInvalid(j.problems ?? ['invalid']);
    if (!r.ok || !j.rev) throw new Error(j.message ?? `保存失败（HTTP ${r.status}）`);
    this.revs.set(def.id, j.rev);
    this.saved.set(def.id, def);
    this.register();
    return j.rev;
  }
}
