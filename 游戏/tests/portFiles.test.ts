import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatPort } from '../src/port/format.ts';
import { LayoutError } from '../src/port/layout.ts';
import { applyOps, createPort } from '../src/port/ops.ts';
import { PORTS_DIR, PortConflictError, isValidPortId, listPorts, readPort, writePort } from '../tools/portFiles.ts';

test('PORTS_DIR points at src/content/ports and lists the sample', () => {
  assert.equal(PORTS_DIR, fileURLToPath(new URL('../src/content/ports', import.meta.url)));
  const sample = listPorts().find((p) => p.id === 'sample-dock');
  assert.ok(sample && !sample.error);
  assert.deepEqual([sample.width, sample.depth, sample.style], [28, 20, 'iberian']);
});

test('isValidPortId', () => {
  for (const ok of ['a', 'sample-dock', '0lisbon', 'a'.repeat(64)]) assert.equal(isValidPortId(ok), true, ok);
  for (const bad of ['', '-a', 'A', 'a_b', 'a.json', '../x', 'a'.repeat(65), 5]) assert.equal(isValidPortId(bad), false, String(bad));
});

test('write / read / list / conflicts in a temp directory', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ports-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const L = createPort({ name: '里斯本', width: 8, depth: 6 });

  const w1 = writePort('lisbon', L, { dir, mustNotExist: true });
  const text = readFileSync(join(dir, 'lisbon.json'), 'utf8');
  assert.equal(w1.text, text);
  assert.equal(text, formatPort(L));
  assert.equal(w1.rev, createHash('sha1').update(text).digest('hex').slice(0, 12));
  assert.match(w1.rev, /^[0-9a-f]{12}$/);
  assert.deepEqual(readdirSync(dir), ['lisbon.json']); // no temp files left behind

  const r = readPort('lisbon', dir);
  assert.equal(r.rev, w1.rev);
  assert.deepEqual(r.layout, L);

  assert.throws(() => writePort('lisbon', L, { dir, mustNotExist: true }), (e: unknown) => e instanceof PortConflictError && e.currentRev === w1.rev);

  const L2 = applyOps(L, [{ op: 'setMeta', notes: 'v2' }]);
  const w2 = writePort('lisbon', L2, { dir, baseRev: w1.rev });
  assert.notEqual(w2.rev, w1.rev);
  // a stale writer still holding w1.rev is rejected and told the current rev
  assert.throws(() => writePort('lisbon', L, { dir, baseRev: w1.rev }), (e: unknown) => e instanceof PortConflictError && e.currentRev === w2.rev);
  assert.equal(readPort('lisbon', dir).layout.notes, 'v2');
  // baseRev for a file that does not exist
  assert.throws(() => writePort('ghost', L, { dir, baseRev: w1.rev }), (e: unknown) => e instanceof PortConflictError && e.currentRev === null);

  writeFileSync(join(dir, 'broken.json'), '{ "width": 2 }');
  writeFileSync(join(dir, 'Bad_Name.json'), formatPort(L));
  writeFileSync(join(dir, 'notes.txt'), 'ignored');
  const list = listPorts(dir);
  assert.deepEqual(list.map((p) => p.id), ['Bad_Name', 'broken', 'lisbon']);
  assert.match(list[0].error ?? '', /not a valid port id/);
  assert.match(list[1].error ?? '', /Invalid port layout/);
  assert.deepEqual(list[2], { id: 'lisbon', name: '里斯本', width: 8, depth: 6, style: 'iberian', rev: w2.rev });

  assert.throws(() => readPort('broken', dir), LayoutError);
  assert.throws(() => readPort('missing', dir), /ENOENT/);
  assert.throws(() => readPort('../etc', dir), /invalid port id/);
  assert.throws(() => writePort('../etc', L, { dir }), /invalid port id/);
  assert.equal(existsSync(join(dir, '..', 'etc.json')), false);
});
