// G4 content-file interface (docs/6-design README): one mechanism for every kind of content file
// that is edited by humans (the in-app designers) and agents (MCP / CLI) at the same time.
//   files       src/content/<kind>/<id>.json, canonical text written by the kind's formatter
//   rev         first 12 hex chars of the sha1 of the file text (same as port files)
//   read        readContent(kind, id) -> {value, text, rev}; listContent(kind) -> summaries (invalid files carry `error`)
//   write       writeContent(kind, id, value, {baseRev | mustNotExist}) -> formats, validates the text it is
//               about to write, refuses a stale baseRev (ContentConflictError, carries the current rev),
//               writes atomically (temp file + rename)
//   dev server  createContentMiddleware(): /__content/<kind>[/<id>] next to /__ports (tools/vitePortsPlugin.ts)
//                 GET  /__content                 -> 200 {kinds: [{kind, label, dir}]}
//                 GET  /__content/<kind>          -> 200 {items: summaries}                 | 404 unknown kind
//                 GET  /__content/<kind>/<id>     -> 200 {kind, id, rev, text, problems?}   | 404 | 400 bad id
//                 DELETE /__content/<kind>/<id> {baseRev, dryRun?}
//                                                 -> 200 {trashed, rev, dryRun, message}: the file MOVES to <dir>/.trash/ (recoverable)
//                                                    | 409 conflict / missing | 422 {error:'in-use', users} (a port uses it, or a code-core id)
//                 PUT  /__content/<kind>/<id> {raw, baseRev, create?}
//                                                 -> 200 {rev, text} | 409 {error:'conflict', currentRev, message}
//                                                    | 422 {error:'invalid', problems} | 400 {error:'bad-request', message}
//               watchContent(): HMR custom event `content:changed` {kind, id, rev|null} (debounced per file,
//               deduplicated by rev) on add / change / unlink; Vite's own HMR is suppressed for these files.
//   production  src/<kind>/bundled.ts: import.meta.glob('../content/<kind>/*.json', {eager: true}) (props: src/props/bundled.ts)
//
// ADDING A KIND is one registration (npcs below was added exactly this way):
//   1. pure modules for it (like src/props/{types,validate,format}.ts): check(raw) -> {value?, problems},
//      parse(text) (throws an error with .problems), format(value) -> canonical text;
//   2. one entry in CONTENT_KINDS below: { kind: 'npcs', label: 'NPC 原型', dir: () => process.env.QIMINGXING_NPCS_DIR || join(CONTENT_ROOT, 'npcs'),
//      check, parse, format, idOf: (v) => v.id, summary: (v) => ({ id: v.id, label: v.label, … }) };
//      optionally `onChange(dir)` to refresh a runtime registry when files change (props: syncPropRegistry) and
//      `guard(value, {portsDir})` to refuse a write that would break other content (props: ports using the type);
//   3. a bundling module (src/npc/defs/bundled.ts) with import.meta.glob('../../content/npcs/*.json', …), imported
//      for its side effect where the game registers content (src/props/bundled.ts).
//   The routes, the watcher, conflict / invalid handling and the MCP-side read / write come for free.
// Node-only.
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { NPC_ARCHETYPES, PROP_TYPES } from '../src/port/styles.ts';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatPropDef, parsePropDef } from '../src/props/format.ts';
import { checkLayout } from '../src/port/layout.ts';
import { propDefs, setPropDefs } from '../src/props/registry.ts';
import type { PropDef } from '../src/props/types.ts';
import { checkPropDef } from '../src/props/validate.ts';
import { formatNpcDef, parseNpcDef } from '../src/npc/defs/format.ts';
import { setNpcDefs } from '../src/npc/defs/registry.ts';
import type { NpcDef } from '../src/npc/defs/types.ts';
import { checkNpcDef } from '../src/npc/defs/validate.ts';

/** <repo>/src/content */
export const CONTENT_ROOT = fileURLToPath(new URL('../src/content/', import.meta.url)).replace(/[\\/]$/, '');
/** <repo>/src/content/props (override: env QIMINGXING_PROPS_DIR) */
export const PROPS_DIR = join(CONTENT_ROOT, 'props');

const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const isValidContentId = (id: unknown): id is string => typeof id === 'string' && ID_RE.test(id);
/** Revision of a file text: first 12 hex chars of its sha1. */
export const revOf = (text: string): string => createHash('sha1').update(text, 'utf8').digest('hex').slice(0, 12);

/** The base rev given with a write no longer matches the file (or the file must not exist but does). */
export class ContentConflictError extends Error {
  /** rev of the file currently on disk, or null if it does not exist */
  readonly currentRev: string | null;
  constructor(message: string, currentRev: string | null) {
    super(message);
    this.name = 'ContentConflictError';
    this.currentRev = currentRev;
  }
}
/** The content is not valid for its kind (every problem listed). */
export class ContentInvalidError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`invalid content:\n  - ${problems.join('\n  - ')}`);
    this.name = 'ContentInvalidError';
    this.problems = problems;
  }
}

/**
 * Writes `text` to `file` atomically (temp file in the same directory + rename), refusing a stale
 * base: `baseRev` = the rev the caller last read (a different or missing file -> conflict);
 * `mustNotExist` = fail if the file exists. Shared by port files (tools/portFiles.ts) and content files.
 */
export function atomicWrite(file: string, text: string, opts: { baseRev?: string; mustNotExist?: boolean; what: string }): string {
  const exists = existsSync(file);
  const current = exists ? revOf(readFileSync(file, 'utf8')) : null;
  if (opts.mustNotExist && exists) throw new ContentConflictError(`${opts.what} already exists`, current);
  if (opts.baseRev !== undefined && opts.baseRev !== current)
    throw new ContentConflictError(current === null ? `${opts.what} no longer exists` : `${opts.what} changed on disk (rev ${current}, expected ${opts.baseRev})`, current);
  const tmp = join(dirname(file), `.${basename(file, '.json')}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`);
  try {
    writeFileSync(tmp, text, 'utf8');
    renameSync(tmp, file);
  } catch (e) {
    try {
      unlinkSync(tmp);
    } catch {
      /* already gone */
    }
    throw e;
  }
  return revOf(text);
}

/** One kind of content file (see "ADDING A KIND" above). */
export interface ContentKind<T> {
  kind: string;
  /** zh label for UIs */
  label: string;
  /** default directory (absolute) */
  dir: () => string;
  /** validate raw JSON -> the normalised value or every problem */
  check(raw: unknown): { value?: T; problems: string[] };
  /** text -> value (throws an error with `problems` when invalid) */
  parse(text: string): T;
  /** canonical file text (byte-stable) */
  format(value: T): string;
  /** the id stored inside the value (must equal the file name) */
  idOf(value: T): string;
  /** short listing entry */
  summary(value: T): Record<string, unknown>;
  /** called after files of this kind changed (dev server watcher, and right after a write through the routes) */
  onChange?(dir: string): void;
  /** problems a write would cause elsewhere (props: ports that would stop validating); a write with problems is refused */
  guard?(value: T, opts: { portsDir?: string }): string[];
  /** ids that belong to the code core (their files are never deleted) */
  isCore?(id: string): boolean;
  /** ports (in portsDir) that use the item, one text each (a used item is never deleted) */
  usedBy?(id: string, portsDir?: string): string[];
}

const propsKind: ContentKind<PropDef> = {
  kind: 'props',
  label: '道具定义',
  dir: () => process.env.QIMINGXING_PROPS_DIR || PROPS_DIR,
  check: (raw) => {
    const r = checkPropDef(raw);
    return { value: r.def, problems: r.problems };
  },
  parse: parsePropDef,
  format: formatPropDef,
  idOf: (d) => d.id,
  summary: (d) => ({ id: d.id, label: d.label, category: d.category, placement: d.placement.kind, builder: d.builder, styles: d.styles === 'any' ? 'any' : Object.keys(d.styles), triangles: d.budget?.triangles ?? null }),
  onChange: (dir) => syncPropRegistry(dir, true),
  guard: (d, opts) => portsBrokenByDef(d, opts.portsDir),
  isCore: (id) => PROP_TYPES.some((p) => p.id === id),
  usedBy: (id, portsDir) => portsUsingPropType(id, portsDir),
};

/** <repo>/src/content/ports (override: env QIMINGXING_PORTS_DIR) */
const portsDirDefault = () => process.env.QIMINGXING_PORTS_DIR || join(CONTENT_ROOT, 'ports');

/**
 * Ports (in portsDir) using the definition's type that would stop validating if `def` replaced
 * the loaded definition of that id — one line per port with its first problems. Restores the
 * registry afterwards.
 */
export function portsBrokenByDef(def: PropDef, portsDir: string = portsDirDefault()): string[] {
  if (!existsSync(portsDir)) return [];
  const users: { id: string; raw: unknown }[] = [];
  for (const f of readdirSync(portsDir).filter((x) => x.endsWith('.json') && !x.startsWith('.')).sort()) {
    try {
      const raw = JSON.parse(readFileSync(join(portsDir, f), 'utf8')) as { props?: { type?: unknown }[] };
      if ((raw.props ?? []).some((q) => q?.type === def.id)) users.push({ id: f.slice(0, -5), raw });
    } catch {
      /* unreadable ports are reported by port:check, not here */
    }
  }
  if (!users.length) return [];
  const before = propDefs();
  const out: string[] = [];
  // only problems the candidate introduces count (a port broken for other reasons is not blamed on it)
  // problem texts that list the registered types ("…type must be one of a|b|c") change with the
  // registry itself: compare them without the list, or every old unknown-type problem looks new
  const norm = (m: string) => m.replace(/ must be one of \S+/g, ' must be one of <registered types>');
  const was = new Map(users.map((u) => [u.id, new Set(checkLayout(u.raw).problems.map(norm))]));
  try {
    setPropDefs([...before.filter((d) => d.id !== def.id), def]);
    for (const u of users) {
      const pr = checkLayout(u.raw).problems.filter((m) => !was.get(u.id)?.has(norm(m)));
      if (pr.length) out.push(`port ${u.id} would stop validating: ${pr.slice(0, 3).join('; ')}${pr.length > 3 ? ` (+${pr.length - 3} more)` : ''}`);
    }
  } finally {
    setPropDefs(before);
  }
  return out;
}

/** Registered content kinds (routes, watcher and tools iterate this table). */
/** <repo>/src/content/npcs (override: env QIMINGXING_NPCS_DIR) */
export const NPCS_DIR = join(CONTENT_ROOT, 'npcs');

const npcsKind: ContentKind<NpcDef> = {
  kind: 'npcs',
  label: 'NPC 原型',
  dir: () => process.env.QIMINGXING_NPCS_DIR || NPCS_DIR,
  check: (raw) => {
    const r = checkNpcDef(raw);
    return { value: r.def, problems: r.problems };
  },
  parse: parseNpcDef,
  format: formatNpcDef,
  idOf: (d) => d.id,
  summary: (d) => ({ id: d.id, label: d.label, kind: d.kind, speed: d.speed, pause: d.pause, routine: d.routine.map((st) => `${st.when}:${st.do}`).join(' ') }),
  onChange: (dir) => syncNpcRegistry(dir, true),
  isCore: (id) => NPC_ARCHETYPES.some((a) => a.id === id),
  usedBy: (id, portsDir) => portsUsingArchetype(id, portsDir).map((u) => `${u.port} (${u.npcs} npc, ${u.spawners} spawner)`),
};

/** Ports (in portsDir) whose people use an archetype: fixed NPCs or spawners naming it — one entry per port with counts. */
export function portsUsingArchetype(id: string, portsDir: string = portsDirDefault()): { port: string; npcs: number; spawners: number }[] {
  if (!existsSync(portsDir)) return [];
  const out: { port: string; npcs: number; spawners: number }[] = [];
  for (const f of readdirSync(portsDir).filter((x) => x.endsWith('.json') && !x.startsWith('.')).sort()) {
    try {
      const raw = JSON.parse(readFileSync(join(portsDir, f), 'utf8')) as { npcs?: { archetype?: unknown }[]; population?: { archetype?: unknown }[] };
      const npcs = (raw.npcs ?? []).filter((n) => (n.archetype ?? 'sailor') === id).length;
      const spawners = (raw.population ?? []).filter((q) => (Array.isArray(q.archetype) ? q.archetype : [q.archetype]).includes(id)).length;
      if (npcs || spawners) out.push({ port: f.slice(0, -5), npcs, spawners });
    } catch {
      /* unreadable ports are port:check's business */
    }
  }
  return out;
}

export const CONTENT_KINDS: Record<string, ContentKind<unknown>> = { props: propsKind as ContentKind<unknown>, npcs: npcsKind as ContentKind<unknown> };
export function contentKind(kind: string): ContentKind<unknown> {
  const k = CONTENT_KINDS[kind];
  if (!k) throw new Error(`unknown content kind "${kind}" (kinds: ${Object.keys(CONTENT_KINDS).join(', ')})`);
  return k;
}

function pathOf(kind: string, id: string, dir: string): string {
  if (!isValidContentId(id)) throw new Error(`invalid ${kind} id "${id}" (expected ${ID_RE.source})`);
  return join(dir, `${id}.json`);
}

export interface ContentSummary {
  id: string;
  rev: string;
  /** set when the file could not be read or is invalid (other fields then missing) */
  error?: string;
  [k: string]: unknown;
}

/** Every <id>.json of a kind, sorted by id; invalid files carry an `error`. */
export function listContent(kind: string, dir?: string): ContentSummary[] {
  const k = contentKind(kind);
  const d = dir ?? k.dir();
  if (!existsSync(d)) return [];
  const out: ContentSummary[] = [];
  for (const f of readdirSync(d).sort()) {
    if (!f.endsWith('.json') || f.startsWith('.')) continue;
    const id = f.slice(0, -5);
    let text = '';
    try {
      text = readFileSync(join(d, f), 'utf8');
      if (!isValidContentId(id)) throw new Error(`file name is not a valid id (expected ${ID_RE.source})`);
      const v = k.parse(text);
      if (k.idOf(v) !== id) throw new Error(`the file's id "${k.idOf(v)}" differs from its file name "${id}"`);
      out.push({ ...k.summary(v), id, rev: revOf(text) });
    } catch (e) {
      const pr = (e as { problems?: string[] }).problems;
      out.push({ id, rev: text ? revOf(text) : '', error: pr ? pr.join('\n') : e instanceof Error ? e.message : String(e) });
    }
  }
  return out;
}

/** Reads and validates one file. Throws ENOENT if missing, an error with `problems` if invalid. */
export function readContent<T = unknown>(kind: string, id: string, dir?: string): { value: T; text: string; rev: string } {
  const k = contentKind(kind);
  const text = readFileSync(pathOf(kind, id, dir ?? k.dir()), 'utf8');
  const value = k.parse(text) as T;
  if (k.idOf(value) !== id) throw new ContentInvalidError([`the file's id "${k.idOf(value)}" differs from its file name "${id}"`]);
  return { value, text, rev: revOf(text) };
}

/**
 * Formats, re-validates and writes one file atomically. The value's id must equal `id`.
 * `baseRev`: the rev last read (stale -> ContentConflictError); `mustNotExist`: create only.
 * The kind's guard runs first: a prop definition that would make a port (in `portsDir`, default
 * env QIMINGXING_PORTS_DIR or src/content/ports) stop validating is refused (ContentInvalidError).
 */
/** Ports (in portsDir) placing a prop type, "<port> (<count>)" each. */
export function portsUsingPropType(id: string, portsDir: string = portsDirDefault()): string[] {
  if (!existsSync(portsDir)) return [];
  const out: string[] = [];
  for (const f of readdirSync(portsDir).filter((x) => x.endsWith('.json') && !x.startsWith('.')).sort()) {
    try {
      const n = ((JSON.parse(readFileSync(join(portsDir, f), 'utf8')) as { props?: { type?: unknown }[] }).props ?? []).filter((q) => q?.type === id).length;
      if (n) out.push(`${f.slice(0, -5)} (${n})`);
    } catch {
      /* unreadable ports are port:check's business */
    }
  }
  return out;
}

/** Folder (inside a kind's directory) deleted files are moved to; it holds its own .gitignore and no loader reads it. */
export const TRASH = '.trash';

/** A delete that is not allowed: a code-core id, or the item is still used (`users` lists by whom). */
export class ContentInUseError extends Error {
  readonly users: string[];
  constructor(message: string, users: string[]) {
    super(message);
    this.name = 'ContentInUseError';
    this.users = users;
  }
}

/**
 * Deletes a content file by MOVING it to <dir>/.trash/<id>.<UTC timestamp>.json (recoverable: move it
 * back). Refused for code-core ids and for items a port uses (ContentInUseError, with the ports);
 * `baseRev` (the rev the caller read) guards against deleting a newer version (ContentConflictError).
 * `dryRun` checks everything and moves nothing. Returns the trash path (relative to the kind's dir).
 */
export function deleteContent(kind: string, id: string, opts: { baseRev?: string; dir?: string; portsDir?: string; dryRun?: boolean; now?: Date } = {}): { trashed: string; rev: string; dryRun: boolean } {
  const k = contentKind(kind);
  const dir = opts.dir ?? k.dir();
  const file = pathOf(kind, id, dir);
  if (k.isCore?.(id)) throw new ContentInUseError(`${kind} "${id}" belongs to the code core: its file cannot be deleted`, []);
  if (!existsSync(file)) throw new ContentConflictError(`${kind} "${id}" does not exist`, null);
  const rev = revOf(readFileSync(file, 'utf8'));
  if (opts.baseRev !== undefined && opts.baseRev !== rev) throw new ContentConflictError(`${kind} "${id}" changed on disk (rev ${rev}, expected ${opts.baseRev})`, rev);
  const users = k.usedBy?.(id, opts.portsDir) ?? [];
  if (users.length) throw new ContentInUseError(`${kind} "${id}" is used by ${users.join(', ')}: remove it from those ports first`, users);
  const stamp = (opts.now ?? new Date()).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const trashed = `${TRASH}/${id}.${stamp}.json`;
  if (!opts.dryRun) {
    const tdir = join(dir, TRASH);
    mkdirSync(tdir, { recursive: true });
    if (!existsSync(join(tdir, '.gitignore'))) writeFileSync(join(tdir, '.gitignore'), '# deleted content files (recoverable: move one back up a folder); never committed\n*\n');
    renameSync(file, join(dir, trashed));
    k.onChange?.(dir);
  }
  return { trashed, rev, dryRun: !!opts.dryRun };
}

export function writeContent(kind: string, id: string, value: unknown, opts: { baseRev?: string; mustNotExist?: boolean; dir?: string; portsDir?: string } = {}): { rev: string; text: string } {
  const k = contentKind(kind);
  const dir = opts.dir ?? k.dir();
  const file = pathOf(kind, id, dir);
  if (k.idOf(value) !== id) throw new ContentInvalidError([`id "${k.idOf(value)}" must equal the file name "${id}"`]);
  const broken = k.guard?.(value, { portsDir: opts.portsDir }) ?? [];
  if (broken.length) throw new ContentInvalidError(broken);
  const text = k.format(value);
  k.parse(text); // never write a file we could not read back
  const rev = atomicWrite(file, text, { baseRev: opts.baseRev, mustNotExist: opts.mustNotExist, what: `${kind} "${id}"` });
  return { rev, text };
}

// ---------------- the prop registry on the node side ----------------
let syncedDir: string | null = null;
/** the directory last passed explicitly (an MCP context, a CLI flag); later implicit syncs keep using it */
let selectedDir: string | null = null;
let syncedSig = '';
/** Problems of the definition files skipped by the last sync (file -> problems). */
export let propSyncProblems: Record<string, string[]> = {};

/**
 * Loads every valid definition in `dir` into the runtime registry (src/props/registry.ts
 * setPropDefs). Without `dir`: the directory last passed explicitly, else env
 * QIMINGXING_PROPS_DIR, else src/content/props. Cheap when nothing changed (file names + mtimes +
 * sizes); invalid files are skipped and listed in propSyncProblems. Called by port file
 * reads/writes (tools/portFiles.ts), the MCP tools, port:check, prop:check and the dev server.
 */
export function syncPropRegistry(dirArg?: string, force = false): void {
  if (dirArg !== undefined) selectedDir = dirArg;
  const dir = dirArg ?? selectedDir ?? propsKind.dir();
  let sig = dir;
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json') && !f.startsWith('.')).sort() : [];
  for (const f of files) {
    const st = statSync(join(dir, f));
    sig += `|${f}:${st.mtimeMs}:${st.size}`;
  }
  if (!force && dir === syncedDir && sig === syncedSig) return;
  const defs: PropDef[] = [];
  const problems: Record<string, string[]> = {};
  for (const f of files) {
    const id = f.slice(0, -5);
    try {
      const d = parsePropDef(readFileSync(join(dir, f), 'utf8'));
      if (d.id !== id) throw new ContentInvalidError([`the file's id "${d.id}" differs from its file name "${id}"`]);
      defs.push(d);
    } catch (e) {
      problems[f] = (e as { problems?: string[] }).problems ?? [e instanceof Error ? e.message : String(e)];
    }
  }
  setPropDefs(defs);
  propSyncProblems = problems;
  syncedDir = dir;
  syncedSig = sig;
}

// ---------------- the NPC archetype registry on the node side ----------------
let npcSyncedDir: string | null = null;
let npcSelectedDir: string | null = null;
let npcSyncedSig = '';
/** Problems of the archetype files skipped by the last sync (file -> problems). */
export let npcSyncProblems: Record<string, string[]> = {};

/**
 * Loads every valid archetype definition in `dir` into the runtime registry (src/npc/defs/registry.ts
 * setNpcDefs). Same rules as syncPropRegistry: default = the directory last passed, else env
 * QIMINGXING_NPCS_DIR, else src/content/npcs; cheap when unchanged; invalid files skipped and listed.
 */
export function syncNpcRegistry(dirArg?: string, force = false): void {
  if (dirArg !== undefined) npcSelectedDir = dirArg;
  const dir = dirArg ?? npcSelectedDir ?? npcsKind.dir();
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json') && !f.startsWith('.')).sort() : [];
  let sig = dir;
  for (const f of files) {
    const st = statSync(join(dir, f));
    sig += `|${f}:${st.mtimeMs}:${st.size}`;
  }
  if (!force && dir === npcSyncedDir && sig === npcSyncedSig) return;
  const defs: NpcDef[] = [];
  const problems: Record<string, string[]> = {};
  for (const f of files) {
    const id = f.slice(0, -5);
    try {
      const d = parseNpcDef(readFileSync(join(dir, f), 'utf8'));
      if (d.id !== id) throw new ContentInvalidError([`the file's id "${d.id}" differs from its file name "${id}"`]);
      defs.push(d);
    } catch (e) {
      problems[f] = (e as { problems?: string[] }).problems ?? [e instanceof Error ? e.message : String(e)];
    }
  }
  setNpcDefs(defs);
  npcSyncProblems = problems;
  npcSyncedDir = dir;
  npcSyncedSig = sig;
}

// ---------------- dev server ----------------
export type Send = (event: string, data: unknown) => void;
type Reply = { status: number; body: string };
const json = (status: number, v: unknown): Reply => ({ status, body: JSON.stringify(v) });
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const MAX_BODY = 4 * 1024 * 1024;

function readBody(req: IncomingMessage): Promise<string> {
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
    req.on('end', () => ok(Buffer.concat(chunks).toString('utf8')));
    req.on('error', fail);
  });
}

/** Connect-style middleware serving /__content (pass-through for every other URL). `dirs` overrides a kind's directory, `portsDir` the ports the prop guard checks (tests). */
export function createContentMiddleware(opts: { dirs?: Record<string, string>; portsDir?: string } = {}) {
  const dirOf = (kind: string) => opts.dirs?.[kind] ?? contentKind(kind).dir();
  // the node-side registries start from the files (the watcher keeps them current)
  for (const k of Object.values(CONTENT_KINDS))
    try {
      k.onChange?.(dirOf(k.kind));
    } catch {
      /* a broken file is reported by the routes and the checks */
    }
  const handle = async (method: string, parts: string[], req: IncomingMessage): Promise<Reply> => {
    if (parts.length === 1) return method === 'GET' ? json(200, { kinds: Object.values(CONTENT_KINDS).map((k) => ({ kind: k.kind, label: k.label, dir: dirOf(k.kind) })) }) : json(405, { error: 'method-not-allowed' });
    const kind = parts[1];
    const k = CONTENT_KINDS[kind];
    if (!k) return json(404, { error: 'not-found', message: `unknown content kind "${kind}" (kinds: ${Object.keys(CONTENT_KINDS).join(', ')})` });
    const dir = dirOf(kind);
    if (parts.length === 2) return method === 'GET' ? json(200, { items: listContent(kind, dir) }) : json(405, { error: 'method-not-allowed' });
    if (parts.length !== 3) return json(404, { error: 'not-found' });
    const id = parts[2];
    if (!isValidContentId(id)) return json(400, { error: 'bad-request', message: `invalid ${kind} id "${id}"` });
    const file = join(dir, `${id}.json`);
    if (method === 'GET') {
      if (!existsSync(file)) return json(404, { error: 'not-found', message: `no ${kind} "${id}"` });
      const text = readFileSync(file, 'utf8');
      let problems: string[] = [];
      try {
        const raw = JSON.parse(text) as unknown;
        problems = k.check(raw).problems;
        if (!problems.length && isObj(raw) && raw.id !== id) problems = [`the file's id "${String(raw.id)}" differs from its file name "${id}"`];
      } catch (e) {
        problems = [`invalid JSON: ${e instanceof Error ? e.message : String(e)}`];
      }
      return json(200, { kind, id, rev: revOf(text), text, ...(problems.length ? { problems } : {}) });
    }
    if (method === 'PUT') {
      let body: unknown;
      try {
        body = JSON.parse(await readBody(req));
      } catch {
        return json(400, { error: 'bad-request', message: 'body must be JSON {raw, baseRev, create?}' });
      }
      if (!isObj(body)) return json(400, { error: 'bad-request', message: 'body must be JSON {raw, baseRev, create?}' });
      const { raw, baseRev, create } = body;
      if (create !== undefined && typeof create !== 'boolean') return json(400, { error: 'bad-request', message: 'create must be a boolean' });
      if (create) {
        if (baseRev !== null && baseRev !== undefined) return json(400, { error: 'bad-request', message: 'create: true requires baseRev: null' });
      } else if (typeof baseRev !== 'string') return json(400, { error: 'bad-request', message: 'baseRev must be the rev string the edit is based on (null only with create: true)' });
      const c = k.check(raw);
      if (!c.value) return json(422, { error: 'invalid', problems: c.problems });
      if (k.idOf(c.value) !== id) return json(422, { error: 'invalid', problems: [`id "${k.idOf(c.value)}" must equal the file name "${id}"`] });
      try {
        const w = writeContent(kind, id, c.value, create ? { dir, mustNotExist: true, portsDir: opts.portsDir } : { dir, baseRev: baseRev as string, portsDir: opts.portsDir });
        k.onChange?.(dir); // the registry is current before the watcher's debounce fires
        return json(200, w);
      } catch (e) {
        if (e instanceof ContentConflictError) return json(409, { error: 'conflict', currentRev: e.currentRev, message: e.message });
        if (e instanceof ContentInvalidError) return json(422, { error: 'invalid', problems: e.problems });
        throw e;
      }
    }
    if (method === 'DELETE') {
      let body: unknown = {};
      const text = await readBody(req);
      if (text.trim()) {
        try {
          body = JSON.parse(text);
        } catch {
          return json(400, { error: 'bad-request', message: 'body must be JSON {baseRev, dryRun?}' });
        }
      }
      if (!isObj(body) || typeof body.baseRev !== 'string') return json(400, { error: 'bad-request', message: 'baseRev must be the rev string the delete is based on' });
      try {
        const r = deleteContent(kind, id, { dir, baseRev: body.baseRev, portsDir: opts.portsDir, dryRun: body.dryRun === true });
        return json(200, { ...r, message: r.dryRun ? `would move ${id}.json to ${r.trashed}` : `moved ${id}.json to ${r.trashed} (recoverable: move it back)` });
      } catch (e) {
        if (e instanceof ContentConflictError) return json(409, { error: 'conflict', currentRev: e.currentRev, message: e.message });
        if (e instanceof ContentInUseError) return json(422, { error: 'in-use', users: e.users, message: e.message });
        throw e;
      }
    }
    return json(405, { error: 'method-not-allowed' });
  };
  return (req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void): void => {
    const path = (req.url ?? '').split('?')[0];
    if (path !== '/__content' && !path.startsWith('/__content/')) return next();
    let parts: string[];
    try {
      parts = path.split('/').filter(Boolean).map(decodeURIComponent);
    } catch {
      parts = [];
    }
    handle((req.method ?? 'GET').toUpperCase(), parts, req)
      .catch((e: unknown) => json(500, { error: 'internal', message: e instanceof Error ? e.message : String(e) }))
      .then((r) => {
        res.statusCode = r.status;
        res.setHeader('content-type', 'application/json; charset=utf-8');
        res.setHeader('cache-control', 'no-store');
        res.end(r.body);
      });
  };
}

export interface WatcherLike {
  on(event: 'add' | 'change' | 'unlink', cb: (file: string) => void): unknown;
}

/** `<dir>/<valid id>.json` -> id, else null (temp files of atomic writes etc. are ignored). */
export function contentIdOfFile(dir: string, file: string): string | null {
  if (resolve(dirname(file)) !== resolve(dir)) return null;
  const b = basename(file);
  if (!b.endsWith('.json') || b.startsWith('.')) return null;
  const id = b.slice(0, -5);
  return isValidContentId(id) ? id : null;
}

/** Emits `content:changed` {kind, id, rev|null} (debounced per id, deduplicated by rev) and calls the kind's onChange. */
export function watchContent(watcher: WatcherLike, kind: string, dir: string, send: Send, debounceMs = 60): void {
  const k = contentKind(kind);
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const last = new Map<string, string | null>();
  const fire = (id: string) => {
    timers.delete(id);
    let rev: string | null = null;
    try {
      rev = revOf(readFileSync(join(dir, `${id}.json`), 'utf8'));
    } catch {
      rev = null;
    }
    if (last.has(id) && last.get(id) === rev) return;
    last.set(id, rev);
    try {
      k.onChange?.(dir);
    } catch {
      /* a broken file is reported by the routes and the checks, never by the watcher */
    }
    send('content:changed', { kind, id, rev });
  };
  const on = (file: string) => {
    const id = contentIdOfFile(dir, file);
    if (!id) return;
    clearTimeout(timers.get(id));
    timers.set(id, setTimeout(() => fire(id), debounceMs));
  };
  for (const ev of ['add', 'change', 'unlink'] as const) watcher.on(ev, on);
}
