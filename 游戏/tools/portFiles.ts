// Node-only port file storage, shared by the Vite dev-server plugin and the MCP server.
// Every function takes an optional `dir` (defaults to PORTS_DIR) so tests can use a temp dir.
// Revisions and the atomic, conflict-checked write are the shared content-file machinery
// (tools/contentFiles.ts); reading a port first syncs the prop registry with the definition files
// (src/content/props, or env QIMINGXING_PROPS_DIR) so ports may use definition-file prop types.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatPort, parsePort } from '../src/port/format.ts';
import type { PortLayout } from '../src/port/layout.ts';
import { ContentConflictError, atomicWrite, revOf, syncNpcRegistry, syncPropRegistry } from './contentFiles.ts';

export { revOf };

/** Absolute path of <repo>/src/content/ports. */
export const PORTS_DIR = fileURLToPath(new URL('../src/content/ports/', import.meta.url)).replace(/[\\/]$/, '');

const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const isValidPortId = (id: unknown): id is string => typeof id === 'string' && ID_RE.test(id);

export class PortConflictError extends Error {
  /** rev of the file currently on disk, or null if it does not exist */
  readonly currentRev: string | null;
  constructor(message: string, currentRev: string | null) {
    super(message);
    this.name = 'PortConflictError';
    this.currentRev = currentRev;
  }
}

export interface PortSummary {
  id: string;
  name: string;
  width: number;
  depth: number;
  style: string;
  rev: string;
  /** set when the file could not be read or is not a valid layout (other fields are then placeholders) */
  error?: string;
}

function pathOf(id: string, dir: string): string {
  if (!isValidPortId(id)) throw new Error(`invalid port id "${id}" (expected ${ID_RE.source})`);
  return join(dir, `${id}.json`);
}

/** All `<id>.json` files in the directory, sorted by id. Invalid files carry an `error`. */
export function listPorts(dir: string = PORTS_DIR): PortSummary[] {
  syncPropRegistry();
  syncNpcRegistry();
  const out: PortSummary[] = [];
  for (const f of readdirSync(dir).sort()) {
    if (!f.endsWith('.json')) continue;
    const id = f.slice(0, -5);
    let text = '';
    try {
      text = readFileSync(join(dir, f), 'utf8');
      if (!isValidPortId(id)) throw new Error(`file name is not a valid port id (expected ${ID_RE.source})`);
      const L = parsePort(text);
      out.push({ id, name: L.name, width: L.width, depth: L.depth, style: L.style, rev: revOf(text) });
    } catch (e) {
      out.push({ id, name: id, width: 0, depth: 0, style: '', rev: text ? revOf(text) : '', error: e instanceof Error ? e.message : String(e) });
    }
  }
  return out;
}

/** Reads and validates a port. Throws if it does not exist (ENOENT) or is invalid (LayoutError). */
export function readPort(id: string, dir: string = PORTS_DIR): { layout: PortLayout; text: string; rev: string } {
  syncPropRegistry();
  syncNpcRegistry();
  const text = readFileSync(pathOf(id, dir), 'utf8');
  return { layout: parsePort(text), text, rev: revOf(text) };
}

/**
 * Formats and writes a port atomically (temp file in the same directory + rename).
 * `baseRev`: the rev the caller last read; if the file on disk differs (or is gone) => PortConflictError.
 * `mustNotExist`: fail with PortConflictError if the file already exists.
 */
export function writePort(id: string, layout: PortLayout, opts: { baseRev?: string; mustNotExist?: boolean; dir?: string } = {}): { rev: string; text: string } {
  syncPropRegistry();
  syncNpcRegistry();
  const file = pathOf(id, opts.dir ?? PORTS_DIR);
  const text = formatPort(layout);
  parsePort(text); // never write a file we could not read back
  try {
    return { rev: atomicWrite(file, text, { baseRev: opts.baseRev, mustNotExist: opts.mustNotExist, what: `port "${id}"` }), text };
  } catch (e) {
    if (e instanceof ContentConflictError) throw new PortConflictError(e.message, e.currentRev);
    throw e;
  }
}
