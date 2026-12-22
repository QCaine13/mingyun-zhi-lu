// NPC sheet intake: name -> archetype/look, look choice, frame measurement, carry anchors, and the
// sprites:check tool on a temporary folder (tools/sprites/check.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { carryAnchors, figureRange, measureSheetFrames, parseNpcSheetName, pickLook } from '../src/spriteSheet.ts';
import { checkFolder, checkIndexed, checkSheet, useNpcArchetypeFiles } from '../tools/sprites/check.ts';

const A = ['stevedore', 'water-carrier', 'child', 'dog'];

test('sheet names: <archetype> and <archetype>-<n>; unknown names are rejected', () => {
  assert.deepEqual(parseNpcSheetName('stevedore', A), { archetype: 'stevedore', look: 1 });
  assert.deepEqual(parseNpcSheetName('stevedore-2', A), { archetype: 'stevedore', look: 2 });
  assert.deepEqual(parseNpcSheetName('water-carrier', A), { archetype: 'water-carrier', look: 1 });
  assert.deepEqual(parseNpcSheetName('water-carrier-3', A), { archetype: 'water-carrier', look: 3 });
  for (const bad of ['stevedore-1', 'stevedore-x', 'pirate', 'stevedore-', 'dog-100']) assert.equal(parseNpcSheetName(bad, A), null, bad);
});

test('pickLook: stable, spreads looks, one look -> 0', () => {
  assert.equal(pickLook(12345, 1), 0);
  const seen = new Set<number>();
  for (let s = 0; s < 64; s++) seen.add(pickLook(Math.imul(s + 1, 2654435761) >>> 0, 3));
  assert.deepEqual([...seen].sort(), [0, 1, 2]);
  assert.equal(pickLook(987654321, 3), pickLook(987654321, 3));
});

/** an RGBA sheet image (cols x rows cells of fw x fh) with a box figure of height `fig` standing on `base` */
function sheet(cols: number, rows: number, fw: number, fh: number, base: number, fig: number, semi = 0): Uint8Array {
  const w = cols * fw;
  const px = new Uint8Array(w * rows * fh * 4);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      for (let y = fh - base - fig; y < fh - base; y++)
        for (let x = (fw >> 1) - 3; x < (fw >> 1) + 3; x++) px[((r * fh + y) * w + c * fw + x) * 4 + 3] = 255;
  for (let i = 0; i < semi; i++) px[i * 4 + 3] = 128;
  return px;
}

test('measureSheetFrames: sole row and figure height per frame, semi-transparent count; any cell size', () => {
  const m = { cols: 9, rows: 4, frameW: 20, frameH: 14 };
  const f = measureSheetFrames(sheet(9, 4, 20, 14, 2, 10), 9 * 20, m);
  assert.equal(f.length, 36);
  assert.ok(f.every((x) => x.sole === 2 && x.height === 10 && x.semi === 0));
});

test('carryAnchors: sheet anchors win, else the measured figure; a child carries lower', () => {
  assert.deepEqual(carryAnchors({}, 64, 32), { head: 2, hands: 1.1 });
  assert.deepEqual(carryAnchors({ anchors: { head: 60, hands: 30 } }, 64, 32), { head: 1.875, hands: 0.9375 });
  assert.ok(carryAnchors({}, 50, 32).head < carryAnchors({}, 64, 32).head);
  assert.deepEqual(figureRange('pigeon'), [0.2, 0.4]);
  assert.deepEqual(figureRange('merchant'), figureRange('person'));
});

function png(w: number, h: number, px: Uint8Array): Buffer {
  const crcT = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b: Buffer) => {
    let c = 0xffffffff;
    for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (t: string, d: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(d.length);
    const td = Buffer.concat([Buffer.from(t, 'ascii'), d]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) Buffer.from(px.subarray(y * w * 4, (y + 1) * w * 4)).copy(raw, y * (w * 4 + 1) + 1);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

test('sprites:check: a good person sheet, a small dog sheet, and the usual mistakes', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'npc-sheets-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const meta = (fw: number, fh: number, base: number) => ({ frameWidth: fw, frameHeight: fh, columns: 9, rows: 4, texelsPerUnit: 32, baseline: base, anchorX: fw / 2, idle: 0, walk: [1, 2, 3, 4, 5, 6, 7, 8] });
  const put = (name: string, fw: number, fh: number, base: number, fig: number, opts: { semi?: number; w?: number } = {}) => {
    writeFileSync(join(dir, `${name}.json`), JSON.stringify(meta(fw, fh, base)));
    writeFileSync(join(dir, `${name}.png`), png(opts.w ?? 9 * fw, 4 * fh, sheet(9, 4, fw, fh, base, fig, opts.semi)));
  };
  put('stevedore', 64, 76, 4, 64);
  put('dog', 32, 28, 3, 21);
  put('stevedore-2', 64, 76, 4, 64, { semi: 5 });
  put('child', 64, 76, 4, 70); // too tall for a child
  put('pirate', 64, 76, 4, 64);
  writeFileSync(join(dir, 'gull.png'), Buffer.from('x'));
  const { reports, orphans } = checkFolder(dir);
  const by = Object.fromEntries(reports.map((r) => [r.name, r]));
  assert.equal(by.stevedore.ok, true, by.stevedore.line);
  assert.equal(by.dog.ok, true, by.dog.line);
  assert.match(by['stevedore-2'].line, /半透明/);
  assert.match(by.child.line, /身高/);
  assert.match(by.pirate.line, /文件名/);
  assert.deepEqual(orphans, ['gull.png']);
});

test('sprites:check --ci: only indexed sheets count; unindexed broken files are notices', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'npc-sheets-ci-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const meta = { frameWidth: 64, frameHeight: 76, columns: 9, rows: 4, texelsPerUnit: 32, baseline: 4, anchorX: 32, idle: 0, walk: [1, 2, 3, 4, 5, 6, 7, 8] };
  writeFileSync(join(dir, 'stevedore.json'), JSON.stringify(meta));
  writeFileSync(join(dir, 'stevedore.png'), png(576, 304, sheet(9, 4, 64, 76, 4, 64)));
  writeFileSync(join(dir, 'sailor.json'), '{"frameWidth": 64'); // half-written, not indexed
  const ok = checkIndexed(dir, ['stevedore']);
  assert.ok(ok.reports.every((r) => r.ok));
  assert.equal(ok.notices.length, 1);
  assert.match(ok.notices[0], /sailor/);
  // the same broken file, once indexed, fails; an indexed sheet that disappeared fails too
  const bad = checkIndexed(dir, ['stevedore', 'sailor', 'vendor']);
  assert.deepEqual(bad.reports.map((r) => r.ok), [true, false, false]);
  assert.match(bad.reports[2].line, /找不到/);
});

test('sprites:check: a file-only archetype is known, and judged by the height in its own file', (t) => {
  const npcs = mkdtempSync(join(tmpdir(), 'npc-defs-'));
  const dir = mkdtempSync(join(tmpdir(), 'npc-sheets-fw-'));
  t.after(() => {
    useNpcArchetypeFiles(join(npcs, 'none')); // back to the code core only
    rmSync(npcs, { recursive: true, force: true });
    rmSync(dir, { recursive: true, force: true });
  });
  const def = (height: [number, number]) => ({ format: 1, id: 'fishwife', label: '卖鱼妇', kind: 'person', speed: 1.2, pause: [2, 6], carries: ['fish'], height, routine: [{ when: '*', do: 'wander', zone: '$zone' }] });
  const meta = { frameWidth: 64, frameHeight: 76, columns: 9, rows: 4, texelsPerUnit: 32, baseline: 4, anchorX: 32, idle: 0, walk: [1, 2, 3, 4, 5, 6, 7, 8] };
  writeFileSync(join(dir, 'fishwife.json'), JSON.stringify(meta));
  writeFileSync(join(dir, 'fishwife.png'), png(576, 304, sheet(9, 4, 64, 76, 4, 48))); // 1.5 units tall
  assert.match(checkSheet(dir, 'fishwife').line, /不对应任何已知/); // no file registered yet
  writeFileSync(join(npcs, 'fishwife.json'), JSON.stringify(def([1.3, 1.7])));
  assert.deepEqual(useNpcArchetypeFiles(npcs), ['fishwife']);
  const ok = checkSheet(dir, 'fishwife');
  assert.ok(ok.ok, ok.line);
  assert.match(ok.line, /卖鱼妇/);
  writeFileSync(join(npcs, 'fishwife.json'), JSON.stringify(def([1.8, 2.3]))); // a taller archetype: the same sheet is too short
  useNpcArchetypeFiles(npcs);
  const short = checkSheet(dir, 'fishwife');
  assert.equal(short.ok, false);
  assert.match(short.line, /应在 1\.8–2\.3 单位/);
});
