// One-off migration: upgrade every port file to format 3 (docs/6-design README §G5).
//   npm run ports:migrate-v3 [-- --check]      (--check: report only, write nothing)
// Changes nothing but the format number and the NPC ids format 3 requires (npc-1, npc-2 … in
// array order, exactly what validateLayout assigns to a format 1/2 file). Verifies that for every
// file and refuses to write otherwise; files already at format 3 are left alone.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { formatPort, parsePort } from '../../src/port/format.ts';
import { PORTS_DIR, listPorts, writePort } from '../portFiles.ts';

/** The raw file minus what the migration may change (format, npc ids). */
function comparable(raw: Record<string, unknown>): string {
  const o: Record<string, unknown> = { ...raw };
  delete o.format;
  o.npcs = ((raw.npcs as Record<string, unknown>[] | undefined) ?? []).map(({ id: _id, ...rest }) => rest);
  return JSON.stringify(o);
}

export function migrateText(text: string): { text: string; from: number; changed: boolean } {
  const before = JSON.parse(text) as Record<string, unknown>;
  const from = typeof before.format === 'number' ? before.format : 1;
  const L = parsePort(text);
  const out = formatPort(L);
  if (out === text) return { text, from, changed: false };
  // only format + npc ids may differ from the old file (it must already be in house form)
  const now = JSON.parse(out) as Record<string, unknown>;
  if (comparable(before) !== comparable(now)) throw new Error('migration would change more than the format and npc ids (format the file first)');
  if (out.replace(/^ {2}"format": 3,$/m, `  "format": ${from},`).replace(/\{ "id": "npc-\d+", /g, '{ ') !== text) throw new Error('migration would change the file beyond the format line and npc ids');
  return { text: out, from, changed: out !== text };
}

const check = process.argv.includes('--check');
const dir = process.env.QIMINGXING_PORTS_DIR || PORTS_DIR;
let failed = 0;
for (const p of listPorts(dir)) {
  if (p.error) {
    console.log(`SKIP ${p.id}: invalid file (${p.error.split('\n')[0]})`);
    failed++;
    continue;
  }
  const text = readFileSync(join(dir, `${p.id}.json`), 'utf8');
  const m = migrateText(text);
  const L = parsePort(text);
  if (!m.changed) {
    console.log(`ok   ${p.id}: already format 3`);
    continue;
  }
  if (!check) writePort(p.id, L, { dir, baseRev: p.rev });
  console.log(`${check ? 'would' : 'done'} ${p.id}: format ${m.from} -> 3, ${L.npcs.length} npc id(s) added`);
}
process.exitCode = failed ? 1 : 0;
