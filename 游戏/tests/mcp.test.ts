// Port MCP tool handlers against a temp ports directory (no protocol; see mcp-e2e.test.ts for that).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DENSITY_TARGETS } from '../src/port/analyze.ts';
import { MAX_FLOORS } from '../src/port/layout.ts';
import { parsePort } from '../src/port/format.ts';
import { BUILDING_KINDS, GROUND_TYPES, PROP_TYPES, STYLES } from '../src/port/styles.ts';
import { PORTS_DIR } from '../tools/portFiles.ts';
import { encodePng } from '../tools/port-mcp/png.ts';
import { TOOLS, callTool, changedRegion, type ToolContext, type ToolResult } from '../tools/port-mcp/tools.ts';

function tempCtx(t: { after: (fn: () => void) => void }, devUrl = 'http://127.0.0.1:9'): ToolContext {
  const dir = mkdtempSync(join(tmpdir(), 'port-mcp-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return { portsDir: dir, devUrl, screenshotTimeoutMs: 5000 };
}
const textOf = (r: ToolResult) => r.content.filter((c) => c.type === 'text').map((c) => (c as { text: string }).text).join('\n');
const revIn = (r: ToolResult) => /rev: ([0-9a-f]{12})/.exec(textOf(r))?.[1];
const fileOf = (ctx: ToolContext, id: string) => readFileSync(join(ctx.portsDir, `${id}.json`), 'utf8');

/** Checks PNG signature, IHDR and that the zlib stream inflates to the expected raw size. */
function checkPng(buf: Buffer): { width: number; height: number } {
  assert.deepEqual([...buf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(buf.toString('ascii', 12, 16), 'IHDR');
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  assert.equal(buf[24], 8); // bit depth
  assert.equal(buf[25], 2); // RGB
  const idat: Buffer[] = [];
  let off = 8;
  let sawEnd = false;
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    if (type === 'IDAT') idat.push(buf.subarray(off + 8, off + 8 + len));
    if (type === 'IEND') sawEnd = true;
    off += 12 + len;
  }
  assert.ok(sawEnd);
  const raw = inflateSync(Buffer.concat(idat));
  assert.equal(raw.length, (width * 3 + 1) * height);
  return { width, height };
}

test('tool table: every tool has a schema and description; registry-driven enums', () => {
  const names = TOOLS.map((t) => t.name);
  for (const n of ['list_registries', 'list_ports', 'get_port', 'render_map', 'create_port', 'duplicate_port', 'apply_ops', 'replace_port', 'validate_port', 'preview_port', 'screenshot_port', 'get_design_guide'])
    assert.ok(names.includes(n), n);
  // content definitions can be deleted (to a trash folder); ports cannot
  assert.ok(!names.some((n) => /delete/.test(n) && !/^delete_(prop|npc)_def$/.test(n)));
  for (const t of TOOLS) assert.ok(t.description.length > 20, t.name);
});

test('list_registries mirrors the registries', async (t) => {
  const ctx = tempCtx(t);
  const reg = JSON.parse(textOf(await callTool('list_registries', {}, ctx)));
  assert.deepEqual(reg.groundTypes, GROUND_TYPES);
  assert.deepEqual(reg.styles, STYLES);
  assert.deepEqual(reg.buildingKinds, BUILDING_KINDS);
  // the merged registry: the code core first (same traits), then the definition-file types
  for (const [i, p] of PROP_TYPES.entries()) {
    const { id, label, glyph, category, footprint, surface, blocks, occluderHeight } = reg.propTypes[i];
    assert.deepEqual({ id, label, glyph, category, footprint, surface, blocks, occluderHeight }, { ...p });
  }
  assert.equal(reg.limits.grid.max, 256);
});

test('create -> apply_ops (bulk paint, buildings, props) -> validate -> get_port', async (t) => {
  const ctx = tempCtx(t);
  const c = await callTool('create_port', { id: 'test-port', name: '测试港', width: 30, depth: 20, ground: 'cobble', notes: 'intent: test', edges: { north: 'land' } }, ctx);
  assert.ok(!c.isError, textOf(c));
  const rev0 = revIn(c);
  assert.ok(rev0);
  // creating again fails
  const again = await callTool('create_port', { id: 'test-port', name: 'x', width: 10, depth: 10 }, ctx);
  assert.equal(again.isError, true);
  assert.match(textOf(again), /already exists/);

  const ops = [
    { op: 'paint', rect: { x: 0, z: 16, w: 30, d: 4 }, ground: 'water', level: 0 },
    { op: 'paint', line: { x0: 0, z0: 15, x1: 29, z1: 15 }, ground: 'quay', level: 1 },
    { op: 'paint', cells: [[5, 5], [6, 5]], level: 3 },
    { op: 'addBuilding', building: { id: 'tavern', kind: 'tavern', x: 10, z: 8, w: 4, d: 3, door: 'south' } },
    { op: 'addBuilding', building: { x: 2, z: 2, w: 2, d: 2 } },
    { op: 'addProp', prop: { type: 'lantern', x: 12, z: 12 } },
    { op: 'addProp', prop: { type: 'boat', x: 15.5, z: 18, length: 5, beam: 1.6, heading: 'x' } },
    { op: 'setSpawn', x: 20.5, z: 12.5 },
  ];
  const a = await callTool('apply_ops', { id: 'test-port', ops, expectRev: rev0 }, ctx);
  assert.ok(!a.isError, textOf(a));
  const out = textOf(a);
  const rev1 = revIn(a);
  assert.ok(rev1 && rev1 !== rev0);
  assert.match(out, /applied 8 op\(s\)/);
  assert.match(out, /map of the affected region/);
  assert.match(out, /tavern tavern 4x3@10,8 door=S/);

  const L = parsePort(fileOf(ctx, 'test-port'));
  assert.equal(L.ground[17][3], 'water');
  assert.equal(L.ground[15][29], 'quay');
  assert.equal(L.levels[5][6], 3);
  assert.equal(L.buildings.length, 2);
  assert.equal(L.buildings[1].id, 'b1');
  assert.equal(L.notes, 'intent: test');
  assert.equal(L.edges.north, 'land');

  const v = await callTool('validate_port', { id: 'test-port' }, ctx);
  assert.match(textOf(v), /valid: yes/);
  assert.match(textOf(v), /buildings 2/);

  const g = await callTool('get_port', { id: 'test-port', include: ['json', 'levels', 'map', 'analysis'] }, ctx);
  const gt = textOf(g);
  assert.match(gt, new RegExp(`rev=${rev1}`));
  assert.match(gt, /\[levels\]/);
  assert.match(gt, /\[objects\]/);
  assert.ok(gt.includes(fileOf(ctx, 'test-port')));

  const m = await callTool('render_map', { id: 'test-port', layer: 'ground', region: { x: 0, z: 14, w: 5, d: 3 } }, ctx);
  assert.match(textOf(m), /region 0,14 5x3/);

  const ls = await callTool('list_ports', {}, ctx);
  assert.match(textOf(ls), /test-port {2}"测试港" 30x20/);
});

test('a failing batch reports the op index and leaves the file untouched', async (t) => {
  const ctx = tempCtx(t);
  await callTool('create_port', { id: 'p', name: 'p', width: 10, depth: 10 }, ctx);
  const before = fileOf(ctx, 'p');
  const r = await callTool(
    'apply_ops',
    {
      id: 'p',
      ops: [
        { op: 'paint', rect: { x: 0, z: 0, w: 3, d: 3 }, ground: 'sand' },
        { op: 'addBuilding', building: { id: 'a', x: 1, z: 1, w: 3, d: 3 } },
        { op: 'addBuilding', building: { id: 'b', x: 2, z: 2, w: 3, d: 3 } },
      ],
    },
    ctx,
  );
  assert.equal(r.isError, true);
  assert.match(textOf(r), /op\[2\] \(addBuilding\) failed/);
  assert.match(textOf(r), /overlaps another building/);
  assert.equal(fileOf(ctx, 'p'), before);
});

test('schema rejects unknown op fields and unknown registry ids', async (t) => {
  const ctx = tempCtx(t);
  await callTool('create_port', { id: 'p', name: 'p', width: 10, depth: 10 }, ctx);
  const typo = await callTool('apply_ops', { id: 'p', ops: [{ op: 'paint', rect: { x: 0, z: 0, w: 1, d: 1 }, groud: 'sand' }] }, ctx);
  assert.equal(typo.isError, true);
  assert.match(textOf(typo), /groud/);
  const bad = await callTool('apply_ops', { id: 'p', ops: [{ op: 'paint', rect: { x: 0, z: 0, w: 1, d: 1 }, ground: 'lava' }] }, ctx);
  assert.equal(bad.isError, true);
});

test('expectRev mismatch fails with the current rev; dryRun does not write', async (t) => {
  const ctx = tempCtx(t);
  const c = await callTool('create_port', { id: 'p', name: 'p', width: 10, depth: 10 }, ctx);
  const rev = revIn(c) as string;
  const before = fileOf(ctx, 'p');
  const op = { op: 'paint', rect: { x: 0, z: 0, w: 2, d: 2 }, ground: 'sand' };
  const stale = await callTool('apply_ops', { id: 'p', ops: [op], expectRev: '000000000000' }, ctx);
  assert.equal(stale.isError, true);
  assert.match(textOf(stale), new RegExp(`current rev is ${rev}`));
  assert.match(textOf(stale), /Re-read/);
  assert.equal(fileOf(ctx, 'p'), before);

  const dry = await callTool('apply_ops', { id: 'p', ops: [op], expectRev: rev, dryRun: true }, ctx);
  assert.ok(!dry.isError, textOf(dry));
  assert.match(textOf(dry), /DRY RUN/);
  assert.match(textOf(dry), /ss/); // the would-be map shows the sand
  assert.equal(fileOf(ctx, 'p'), before);

  // concurrent edit between our read and write: simulated by editing the file, then using the old rev
  writeFileSync(join(ctx.portsDir, 'p.json'), before.replace('"name": "p"', '"name": "q"'));
  const r = await callTool('apply_ops', { id: 'p', ops: [op], expectRev: rev }, ctx);
  assert.equal(r.isError, true);
});

test('replace_port rejects invalid JSON with all problems, accepts valid JSON reformatted', async (t) => {
  const ctx = tempCtx(t);
  await callTool('create_port', { id: 'p', name: 'p', width: 10, depth: 10 }, ctx);
  const before = fileOf(ctx, 'p');
  const syntax = await callTool('replace_port', { id: 'p', json: '{ nope' }, ctx);
  assert.equal(syntax.isError, true);
  assert.match(textOf(syntax), /invalid JSON/);
  const raw = JSON.parse(before);
  raw.width = 3; // too small + grids no longer match
  raw.buildings = [{ id: 'x', x: 0, z: 0, w: 2, d: 2, floors: 9, roof: 'no-such-roof', wall: 'plaster' }];
  const bad = await callTool('replace_port', { id: 'p', json: JSON.stringify(raw) }, ctx);
  assert.equal(bad.isError, true);
  const msg = textOf(bad);
  assert.match(msg, /width must be >= 4/);
  assert.match(msg, /floors must be <= 6/);
  assert.match(msg, /roof must be one of/);
  assert.match(msg, /ground\[0\] must be a string of length 3/);
  assert.equal(fileOf(ctx, 'p'), before);

  const good = JSON.parse(before);
  good.name = '新名';
  const ok = await callTool('replace_port', { id: 'p', json: JSON.stringify(good) }, ctx);
  assert.ok(!ok.isError, textOf(ok));
  assert.match(fileOf(ctx, 'p'), /"name": "新名"/);
  assert.match(fileOf(ctx, 'p'), /^\{\n {2}"format": 3,/); // house style, not single-line JSON
});

test('duplicate_port + changed region on a copy of sample-dock', async (t) => {
  const ctx = tempCtx(t);
  copyFileSync(join(PORTS_DIR, 'sample-dock.json'), join(ctx.portsDir, 'sample-dock.json'));
  const d = await callTool('duplicate_port', { id: 'sample-dock', newId: 'dock-copy', name: '副本' }, ctx);
  assert.ok(!d.isError, textOf(d));
  const r = await callTool('apply_ops', { id: 'dock-copy', ops: [{ op: 'addProp', prop: { type: 'barrel', x: 9, z: 12 } }] }, ctx);
  assert.ok(!r.isError, textOf(r));
  assert.match(textOf(r), /region 7,10 5x5/);
  const L = parsePort(fileOf(ctx, 'dock-copy'));
  assert.equal(changedRegion(L, L), null);
});

test('preview_port returns a valid PNG of the expected size', async (t) => {
  const ctx = tempCtx(t);
  copyFileSync(join(PORTS_DIR, 'sample-dock.json'), join(ctx.portsDir, 'sample-dock.json'));
  const r = await callTool('preview_port', { id: 'sample-dock', scale: 8, labels: false }, ctx);
  assert.ok(!r.isError, textOf(r));
  const img = r.content.find((c) => c.type === 'image') as { data: string; mimeType: string };
  assert.equal(img.mimeType, 'image/png');
  const L = parsePort(fileOf(ctx, 'sample-dock'));
  assert.deepEqual(checkPng(Buffer.from(img.data, 'base64')), { width: L.width * 8, height: L.depth * 8 });
  // region + labels
  const r2 = await callTool('preview_port', { id: 'sample-dock', region: { x: 5, z: 2, w: 10, d: 6 } }, ctx);
  const img2 = r2.content.find((c) => c.type === 'image') as { data: string };
  const dim = checkPng(Buffer.from(img2.data, 'base64'));
  assert.ok(dim.width > 10 * 20 && dim.height > 6 * 20);
  assert.match(textOf(r2), /buildings: /);
  // auto scale keeps big maps <= ~1600 px
  await callTool('create_port', { id: 'big', name: 'big', width: 256, depth: 200 }, ctx);
  const r3 = await callTool('preview_port', { id: 'big', labels: false }, ctx);
  const d3 = checkPng(Buffer.from((r3.content.find((c) => c.type === 'image') as { data: string }).data, 'base64'));
  assert.ok(d3.width <= 1600 && d3.width >= 256 * 4, String(d3.width));
});

test('encodePng round-trips a tiny image', () => {
  const px = new Uint8Array(3 * 2 * 3).fill(200);
  assert.deepEqual(checkPng(encodePng(3, 2, px)), { width: 3, height: 2 });
});

// ---------------- screenshot_port against a fake dev server ----------------
async function fakeServer(t: { after: (fn: () => void) => void }, handler: (req: IncomingMessage, body: string) => { status: number; type: string; body: Buffer | string }): Promise<string> {
  const srv: Server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const r = handler(req, body);
      res.writeHead(r.status, { 'content-type': r.type });
      res.end(r.body);
    });
  });
  await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok));
  t.after(() => srv.close());
  return `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
}

test('screenshot_port: success returns the PNG and posts the contract body', async (t) => {
  const png = encodePng(4, 4, new Uint8Array(48));
  let seen: { url?: string; method?: string; body?: unknown } = {};
  const url = await fakeServer(t, (req, body) => {
    seen = { url: req.url, method: req.method, body: JSON.parse(body) };
    return { status: 200, type: 'image/png', body: png };
  });
  const ctx = tempCtx(t, url);
  await callTool('create_port', { id: 'p', name: 'p', width: 10, depth: 10 }, ctx);
  const r = await callTool('screenshot_port', { id: 'p', time: 'night', view: { x: 5, z: 5, zoom: 2, yaw: 90 }, width: 640, height: 360 }, ctx);
  assert.ok(!r.isError, textOf(r));
  assert.equal(seen.method, 'POST');
  assert.equal(seen.url, '/__ports/p/screenshot');
  assert.deepEqual(seen.body, { time: 'night', view: { x: 5, z: 5, zoom: 2, yaw: 90 }, width: 640, height: 360 });
  const img = r.content.find((c) => c.type === 'image') as { data: string };
  assert.deepEqual(Buffer.from(img.data, 'base64'), png);
});

test('screenshot_port: simTime / frames / frameStep pass through (a motion sheet), validated', async (t) => {
  let seen: unknown = null;
  const url = await fakeServer(t, (_req, body) => ((seen = JSON.parse(body)), { status: 200, type: 'image/png', body: encodePng(2, 2, new Uint8Array(12)) }));
  const ctx = tempCtx(t, url);
  await callTool('create_port', { id: 'p', name: 'p', width: 10, depth: 10 }, ctx);
  const r = await callTool('screenshot_port', { id: 'p', simTime: 12.5, frames: 8, frameStep: 0.125 }, ctx);
  assert.ok(!r.isError, textOf(r));
  assert.deepEqual(seen, { time: 'day', simTime: 12.5, frames: 8, frameStep: 0.125 }); // no time given: day, not the tab's time
  assert.equal((await callTool('screenshot_port', { id: 'p', frames: 17 }, ctx)).isError, true);
  assert.equal((await callTool('screenshot_port', { id: 'p', simTime: -1 }, ctx)).isError, true);
  assert.match(textOf(await callTool('screenshot_port', { id: 'p', frameStep: 0.5 }, ctx)), /frameStep needs frames/);
});

test('simulate_npcs: defaults equal the CLI; acceptance = seeds 1-6 x 90 s', async (t) => {
  const ctx = tempCtx(t);
  await callTool('create_port', { id: 'q', name: 'q', width: 12, depth: 10 }, ctx);
  await callTool('apply_ops', { id: 'q', ops: [{ op: 'setSpawn', x: 10.5, z: 8.5 }, { op: 'addZone', zone: { id: 'z', label: 'z', rects: [{ x: 1, z: 1, w: 4, d: 4 }] } }, { op: 'addPopulation', population: { id: 'p', archetype: 'townsman', zone: 'z', count: { day: 2 } } }] }, ctx);
  const d = JSON.parse(/\n(\{.*\})$/s.exec(textOf(await callTool('simulate_npcs', { id: 'q', period: 'day', json: true }, ctx)))?.[1] ?? '{}');
  assert.deepEqual([d.seeds, d.secondsPerPeriod], [[1, 2], 90]);
  const a = JSON.parse(/\n(\{.*\})$/s.exec(textOf(await callTool('simulate_npcs', { id: 'q', period: 'day', acceptance: true, json: true }, ctx)))?.[1] ?? '{}');
  assert.deepEqual([a.seeds, a.secondsPerPeriod], [[1, 2, 3, 4, 5, 6], 90]);
  assert.match(textOf(await callTool('simulate_npcs', { id: 'q', acceptance: true, seconds: 10 }, ctx)), /acceptance: true fixes seeds and seconds/);
});

test('screenshot_port: 503 / 404 / connection refused give a clear, non-crashing message', async (t) => {
  const url503 = await fakeServer(t, () => ({ status: 503, type: 'application/json', body: JSON.stringify({ error: 'no app tab connected' }) }));
  const ctx = tempCtx(t, url503);
  await callTool('create_port', { id: 'p', name: 'p', width: 10, depth: 10 }, ctx);
  const r1 = await callTool('screenshot_port', { id: 'p' }, ctx);
  assert.equal(r1.isError, true);
  assert.match(textOf(r1), /503.*no app tab connected/);
  assert.match(textOf(r1), /npm run dev/);
  assert.match(textOf(r1), /preview_port/);

  const url404 = await fakeServer(t, () => ({ status: 404, type: 'text/plain', body: 'Not Found' }));
  const r2 = await callTool('screenshot_port', { id: 'p', view: 'overview' }, { ...ctx, devUrl: url404 });
  assert.equal(r2.isError, true);
  assert.match(textOf(r2), /404/);

  // a port that was just closed => connection refused
  const closed = createServer();
  await new Promise<void>((ok) => closed.listen(0, '127.0.0.1', ok));
  const port = (closed.address() as AddressInfo).port;
  await new Promise<void>((ok) => closed.close(() => ok()));
  const r3 = await callTool('screenshot_port', { id: 'p' }, { ...ctx, devUrl: `http://127.0.0.1:${port}` });
  assert.equal(r3.isError, true);
  assert.match(textOf(r3), /connection refused/);
  assert.match(textOf(r3), /preview_port/);

  const r4 = await callTool('screenshot_port', { id: 'nope' }, ctx);
  assert.equal(r4.isError, true);
  assert.match(textOf(r4), /not found/);
});

// ---------------- density / friction fixes ----------------
test('list_registries quotes the density targets, camera and limit constants', async (t) => {
  const reg = JSON.parse(textOf(await callTool('list_registries', {}, tempCtx(t))));
  assert.deepEqual(reg.densityTargets, DENSITY_TARGETS);
  assert.equal(reg.camera.pitchDeg, 38);
  assert.equal(reg.limits.building.floors.max, MAX_FLOORS);
  assert.equal(reg.limits.stairs.height.max, 1);
});

test('collision problems name the cell and the other building', async (t) => {
  const ctx = tempCtx(t);
  await callTool('create_port', { id: 'p', name: 'p', width: 12, depth: 12 }, ctx);
  await callTool('apply_ops', { id: 'p', ops: [{ op: 'setSpawn', x: 0.5, z: 0.5 }, { op: 'addBuilding', building: { id: 'home', x: 4, z: 4, w: 3, d: 3 } }] }, ctx);
  const prop = await callTool('apply_ops', { id: 'p', ops: [{ op: 'addProp', prop: { type: 'lantern', x: 5, z: 5 } }] }, ctx);
  assert.match(textOf(prop), /props\[0\] \(lantern\) is inside a building \(home\) at 5,5/);
  const over = await callTool('apply_ops', { id: 'p', ops: [{ op: 'addBuilding', building: { id: 'shed', x: 6, z: 6, w: 3, d: 3 } }] }, ctx);
  assert.match(textOf(over), /buildings\[1\] \(shed\) overlaps another building \(home\) at 6,6$/m);
  const big = await callTool('apply_ops', { id: 'p', ops: [{ op: 'addBuilding', building: { id: 'big', x: 3, z: 3, w: 5, d: 5 } }] }, ctx);
  assert.match(textOf(big), /overlaps another building \(home\) at 4,4 \(9 cells\)/);
  const npc = await callTool('apply_ops', { id: 'p', ops: [{ op: 'addNpc', npc: { x: 4, z: 6 } }] }, ctx);
  assert.match(textOf(npc), /npcs\[0\] must stand on a free land cell .*: 4,6 is inside building home/);
});

test('apply_ops skipInvalid applies the good ops, lists the skipped ones, writes once', async (t) => {
  const ctx = tempCtx(t);
  await callTool('create_port', { id: 'p', name: 'p', width: 12, depth: 12 }, ctx);
  const r = await callTool(
    'apply_ops',
    {
      id: 'p',
      skipInvalid: true,
      ops: [
        { op: 'addProp', prop: { type: 'lantern', x: 1, z: 1 } },
        { op: 'addProp', prop: { type: 'lantern', x: 1, z: 1 } },
        { op: 'removeBuilding', id: 'nope' },
        { op: 'addProp', prop: { type: 'lantern', x: 3, z: 1 } },
      ],
    },
    ctx,
  );
  assert.ok(!r.isError, textOf(r));
  const out = textOf(r);
  assert.match(out, /applied 2 of 4 op\(s\)/);
  assert.match(out, /skipped 2 op\(s\):\n {2}- op\[1\] \(addProp\): props\[1\] \(lantern\) shares cell 1,1 with another prop \(lantern\)\n {2}- op\[2\] \(removeBuilding\): no building with id "nope"/);
  assert.equal(parsePort(fileOf(ctx, 'p')).props.length, 2);
  // without the flag the same batch is rejected
  const before = fileOf(ctx, 'p');
  const strict = await callTool('apply_ops', { id: 'p', ops: [{ op: 'addProp', prop: { type: 'lantern', x: 1, z: 1 } }] }, ctx);
  assert.equal(strict.isError, true);
  assert.equal(fileOf(ctx, 'p'), before);
  // all failing => error, nothing written
  const none = await callTool('apply_ops', { id: 'p', skipInvalid: true, ops: [{ op: 'removeBuilding', id: 'nope' }] }, ctx);
  assert.equal(none.isError, true);
  assert.equal(fileOf(ctx, 'p'), before);
});

test('density stats and warnings appear in edit responses; preview overlays render', async (t) => {
  const ctx = tempCtx(t);
  await callTool('create_port', { id: 'p', name: 'p', width: 20, depth: 20 }, ctx);
  const r = await callTool(
    'apply_ops',
    {
      id: 'p',
      ops: [
        { op: 'setSpawn', x: 10.5, z: 2.5 },
        { op: 'addBuilding', building: { id: 'row', x: 0, z: 6, w: 20, d: 3, floors: 3, roof: 'gable' } },
      ],
    },
    ctx,
  );
  const out = textOf(r);
  assert.match(out, /density: coverage \d+%/);
  assert.match(out, /hidden from the camera .*yaw0 \d+% \(<= 25% OVER\)/);
  assert.match(out, /spawn cell 10,2 is hidden at yaw 0 behind row/);
  for (const overlay of ['hidden-yaw0', 'coverage'] as const) {
    const p = await callTool('preview_port', { id: 'p', overlay, scale: 6 }, ctx);
    assert.ok(!p.isError, textOf(p));
    assert.match(textOf(p), new RegExp(`overlay ${overlay}`));
    checkPng(Buffer.from((p.content.find((c) => c.type === 'image') as { data: string }).data, 'base64'));
  }
});

test('CLI: --ops-file and --args-file', async (t) => {
  const ctx = tempCtx(t);
  await callTool('create_port', { id: 'p', name: 'p', width: 12, depth: 12 }, ctx);
  const ops = join(ctx.portsDir, '..', `ops-${process.pid}.json`);
  const args = join(ctx.portsDir, '..', `args-${process.pid}.json`);
  writeFileSync(ops, JSON.stringify({ ops: [{ op: 'addProp', prop: { type: 'lantern', x: 2, z: 2 } }] }));
  writeFileSync(args, JSON.stringify({ id: 'p', layer: 'objects' }));
  t.after(() => {
    rmSync(ops, { force: true });
    rmSync(args, { force: true });
  });
  const cli = fileURLToPath(new URL('../tools/port-mcp/cli.ts', import.meta.url));
  const env = { ...process.env, QIMINGXING_PORTS_DIR: ctx.portsDir };
  const a = spawnSync(process.execPath, [cli, 'apply_ops', '{"id":"p"}', '--ops-file', ops], { env, encoding: 'utf8' });
  assert.equal(a.status, 0, a.stderr + a.stdout);
  assert.match(a.stdout, /applied 1 op\(s\)/);
  const m = spawnSync(process.execPath, [cli, 'render_map', '--args-file', args], { env, encoding: 'utf8' });
  assert.equal(m.status, 0, m.stderr);
  assert.match(m.stdout, /^ 2 gg\*g/m);
  const bad = spawnSync(process.execPath, [cli, 'apply_ops', '{"id":"p"}', '--ops-file'], { env, encoding: 'utf8' });
  assert.equal(bad.status, 2);
});

test('design guide: short digest for the server instructions, full guide by tool; camera numbers match src/render/camera.ts', async (t) => {
  const { guideDigest, designGuide, CAMERA } = await import('../tools/port-mcp/guide.ts');
  const d = guideDigest();
  assert.ok(d.length < 2000, String(d.length));
  for (const re of [/get_design_guide/, /coverage <= 25%/, /1\.28·h/, /per style: gable [a-z+]*iberian[a-z+]* \d+\/\d+\/\d+/, /indian[a-z+]* \d+\/\d+\/\d+/]) assert.match(d, re);
  const g = textOf(await callTool('get_design_guide', {}, tempCtx(t)));
  assert.equal(g, designGuide());
  for (const re of [/sahel: 1F gable \(top [\d.]+u\): \d+ cells/, /DENSITY TARGETS/, /zoom = 27 \/ camera distance/, /duplicate_port/, /up to height 1 .* is climbable/]) assert.match(g, re);
  assert.ok(!/climbable maxima/.test(g));
  const R = await import('../src/render/camera.ts');
  assert.equal(R.CAMERA_PITCH_DEG, 38);
  assert.equal(R.CAMERA_FOV, CAMERA.fovDeg);
  assert.equal(R.DEFAULT_DISTANCE, CAMERA.defaultDistance);
  assert.equal(R.MIN_DISTANCE, CAMERA.minDistance);
  assert.equal(R.MAX_DISTANCE, CAMERA.maxDistance);
});

test('MCP: boat kind/sails through apply_ops; registries expose traits and ship types', async (t) => {
  const ctx = tempCtx(t);
  const reg = JSON.parse(textOf(await callTool('list_registries', {}, ctx)));
  assert.deepEqual(reg.boatKinds.map((k: { id: string }) => k.id), ['skiff', 'fishing', 'caravel', 'nau', 'mtepe', 'pattamar', 'dugout', 'junk', 'sampan', 'fluyt', 'indiaman', 'kaag', 'galley', 'tartana', 'gondola', 'bezaisen', 'wasen', 'raft', 'padewakang']);
  assert.equal(reg.propTypes.find((p: { id: string }) => p.id === 'wall').occluderHeight, 3.85);
  assert.equal(reg.propTypes.find((p: { id: string }) => p.id === 'boat').footprint, 'free');
  await callTool('create_port', { id: 'p', name: 'p', width: 30, depth: 12 }, ctx);
  const r = await callTool(
    'apply_ops',
    { id: 'p', ops: [{ op: 'setSpawn', x: 2.5, z: 1.5 }, { op: 'paint', rect: { x: 0, z: 4, w: 30, d: 8 }, ground: 'water', level: 1 }, { op: 'addProp', prop: { type: 'boat', x: 15, z: 8, kind: 'caravel', sails: 'set' } }] },
    ctx,
  );
  assert.ok(!r.isError, textOf(r));
  assert.match(fileOf(ctx, 'p'), /"length": 14, "beam": 4\.2, "heading": "x", "kind": "caravel", "sails": "set"/);
  const bad = await callTool('apply_ops', { id: 'p', ops: [{ op: 'addProp', prop: { type: 'boat', x: 5, z: 8, kind: 'galleon' } }] }, ctx);
  assert.equal(bad.isError, true);
});

test('MCP: density_headroom, check_port, headroom overlay, screenshot hero/cutaway pass-through', async (t) => {
  const ctx = tempCtx(t);
  copyFileSync(join(PORTS_DIR, 'sample-dock.json'), join(ctx.portsDir, 'sample-dock.json'));
  const h = textOf(await callTool('density_headroom', { id: 'sample-dock', rect: { x: 0, z: 0, w: 8, d: 8 } }, ctx));
  assert.match(h, /rect 0,0 8x8: room \d+ footprint cell\(s\); free land \d+/);
  assert.match(h, /limiting window at \d+,\d+/);
  assert.match(textOf(await callTool('density_headroom', { id: 'sample-dock' }, ctx)), /room per 16x16 tile/);
  const c = await callTool('check_port', { id: 'sample-dock' }, ctx);
  assert.ok(!c.isError, textOf(c));
  assert.match(textOf(c), /PASS precise/);
  const v = textOf(await callTool('validate_port', { id: 'sample-dock' }, ctx));
  assert.match(v, /real-movement reachability: clean/);
  assert.match(v, /densest 16x16 windows/);
  const p = await callTool('preview_port', { id: 'sample-dock', overlay: 'headroom', scale: 4 }, ctx);
  assert.match(textOf(p), /overlay headroom/);
  let seen: unknown;
  const srv = createServer((req, res) => {
    let b = '';
    req.on('data', (d) => (b += d));
    req.on('end', () => {
      seen = JSON.parse(b);
      res.writeHead(200, { 'content-type': 'image/png' });
      res.end(encodePng(1, 1, new Uint8Array(3)));
    });
  });
  await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok));
  t.after(() => srv.close());
  const s = await callTool('screenshot_port', { id: 'sample-dock', view: { x: 5, z: 5 }, hero: { x: 5.5, z: 5.5, facing: 'up' }, cutaway: false }, { ...ctx, devUrl: `http://127.0.0.1:${(srv.address() as AddressInfo).port}` });
  assert.ok(!s.isError, textOf(s));
  assert.deepEqual(seen, { time: 'day', view: { x: 5, z: 5 }, hero: { x: 5.5, z: 5.5, facing: 'up' }, cutaway: false });
});

test('MCP format 3: zones, population, routines through apply_ops; registries; gated fields rejected', async (t) => {
  const ctx = tempCtx(t);
  await callTool('create_port', { id: 'p', name: 'p', width: 16, depth: 12 }, ctx);
  const reg = JSON.parse(textOf(await callTool('list_registries', {}, ctx)));
  assert.equal(reg.format.version, 3);
  assert.equal(reg.format.enabled.spots.enabled, true);
  assert.deepEqual(reg.routineVerbs.filter((v: { enabled: boolean }) => v.enabled).map((v: { id: string }) => v.id), ['idle', 'wander', 'goto', 'patrol', 'carry', 'absent', 'work', 'talk', 'sit', 'lightLanterns']);
  assert.ok(reg.npcArchetypes.some((a: { id: string }) => a.id === 'stevedore'));
  const r = await callTool(
    'apply_ops',
    {
      id: 'p',
      ops: [
        { op: 'addZone', zone: { id: 'square', label: '广场', tags: ['plaza'], rects: [{ x: 2, z: 2, w: 6, d: 4 }] } },
        { op: 'addPopulation', population: { id: 'crowd', archetype: ['townsman', 'child'], zone: 'square', count: { day: 6 } } },
        { op: 'addNpc', npc: { x: 10, z: 8, archetype: 'watchman', routine: [{ when: 'night', do: 'patrol', zone: 'square' }, { when: '*', do: 'idle' }] } },
      ],
    },
    ctx,
  );
  assert.ok(!r.isError, textOf(r));
  assert.match(fileOf(ctx, 'p'), /"zones": \[/);
  const v = textOf(await callTool('validate_port', { id: 'p' }, ctx));
  assert.match(v, /square "广场" \[plaza\] 6x4@2,2 — 24 walkable, 24 reachable/);
  assert.match(v, /crowd: townsman\/child in square — dawn 0, day 6, dusk 0, night 0/);
  assert.match(v, /headcount per period \(spawners \+ fixed npcs\): dawn 1, day 7, dusk 1, night 1/);
  assert.match(textOf(await callTool('get_port', { id: 'p' }, ctx)), /zones \(1\):/);
  assert.match(textOf(await callTool('render_map', { id: 'p', layer: 'zones' }, ctx)), /A square "广场"/);
  const pv = await callTool('preview_port', { id: 'p', overlay: 'zones', scale: 4 }, ctx);
  assert.match(textOf(pv), /overlay zones: 1=square/);
  // spots (phase N4): placed, listed by get_port, marked on the text map
  const sp = await callTool('apply_ops', { id: 'p', ops: [{ op: 'addSpot', spot: { id: 's', kind: 'sit', label: '石阶', x: 3, z: 3 } }] }, ctx);
  assert.ok(!sp.isError, textOf(sp));
  assert.match(textOf(await callTool('get_port', { id: 'p' }, ctx)), /spots \(1\):\n  s "石阶" sit on 3,3 facing down \(at 3,3\)/);
  const half = await callTool('apply_ops', { id: 'p', ops: [{ op: 'addSpot', spot: { id: 't', kind: 'load', x: 3.5, z: 3.5 } }] }, ctx);
  assert.equal(half.isError, true);
  const bad = await callTool('apply_ops', { id: 'p', ops: [{ op: 'addZone', zone: { id: 'x', label: 'x', rects: [{ x: 0, z: 0, w: 2, d: 2 }], color: 'red' } }] }, ctx);
  assert.equal(bad.isError, true);
});
