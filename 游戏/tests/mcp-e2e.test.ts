// End to end: spawn tools/port-mcp/server.ts over stdio with the SDK client (from a foreign cwd).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { GROUND_TYPES } from '../src/port/styles.ts';

const SERVER = fileURLToPath(new URL('../tools/port-mcp/server.ts', import.meta.url));
type Block = { type: string; text?: string; data?: string; mimeType?: string };
const textOf = (r: object) => (((r as { content?: unknown }).content ?? []) as Block[]).filter((c) => c.type === 'text').map((c) => c.text).join('\n');

test('stdio server: list tools, create / apply / get round trip, preview image', { timeout: 60_000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'port-mcp-e2e-'));
  const cwd = mkdtempSync(join(tmpdir(), 'port-mcp-cwd-'));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
    rmSync(cwd, { recursive: true, force: true });
  });
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined) env[k] = v;
  env.QIMINGXING_PORTS_DIR = dir;
  const transport = new StdioClientTransport({ command: process.execPath, args: [SERVER], cwd, env, stderr: 'pipe' });
  const client = new Client({ name: 'e2e-test', version: '0.0.0' });
  await client.connect(transport);
  t.after(() => client.close());

  assert.match(client.getInstructions() ?? '', /CALL get_design_guide BEFORE EDITING/);
  assert.match(client.getInstructions() ?? '', /coverage <= 25%/);
  const { tools } = await client.listTools();
  const names = tools.map((x) => x.name).sort();
  assert.ok(names.includes('apply_ops') && names.includes('preview_port') && names.includes('screenshot_port'));
  const schema = JSON.stringify(tools.find((x) => x.name === 'apply_ops')?.inputSchema);
  for (const s of ['paint', 'fill', 'erase', 'resize', 'addBuilding', GROUND_TYPES[GROUND_TYPES.length - 1].id]) assert.ok(schema.includes(`"${s}"`), s);

  const c = await client.callTool({ name: 'create_port', arguments: { id: 'e2e', name: '端到端', width: 16, depth: 12 } });
  assert.ok(!c.isError, textOf(c));
  const rev = /rev: ([0-9a-f]{12})/.exec(textOf(c))?.[1];
  const a = await client.callTool({
    name: 'apply_ops',
    arguments: {
      id: 'e2e',
      expectRev: rev,
      ops: [
        { op: 'paint', rect: { x: 0, z: 9, w: 16, d: 3 }, ground: 'water', level: 0 },
        { op: 'addBuilding', building: { id: 'inn', kind: 'inn', x: 3, z: 3, w: 3, d: 2 } },
        { op: 'addProp', prop: { type: 'lantern', x: 7, z: 5 } },
      ],
    },
  });
  assert.ok(!a.isError, textOf(a));
  assert.match(textOf(a), /applied 3 op\(s\)/);

  const g = await client.callTool({ name: 'get_port', arguments: { id: 'e2e' } });
  assert.match(textOf(g), /inn inn 3x2@3,3 door=S/);
  assert.match(textOf(g), /端到端 16x12/);

  const bad = await client.callTool({ name: 'apply_ops', arguments: { id: 'e2e', ops: [{ op: 'nope' }] } });
  assert.equal(bad.isError, true);

  // city scale over the protocol: a 100x80 port, a few hundred ops and a few thousand cells
  await client.callTool({ name: 'create_port', arguments: { id: 'city', name: 'city', width: 100, depth: 80 } });
  const cells: [number, number][] = [];
  for (let z = 0; z < 40; z++) for (let x = 0; x < 100; x++) cells.push([x, z]);
  const big: unknown[] = [{ op: 'paint', cells, ground: 'cobble', level: 3 }];
  for (let i = 0; i < 300; i++) big.push({ op: 'addProp', prop: { type: i % 2 ? 'barrel' : 'crate', x: i % 100, z: 50 + Math.floor(i / 100) * 2 } });
  const bigRes = await client.callTool({ name: 'apply_ops', arguments: { id: 'city', ops: big } });
  assert.ok(!bigRes.isError, textOf(bigRes));
  assert.match(textOf(bigRes), /applied 301 op\(s\)/);
  assert.match(textOf(bigRes), /truncated/); // the changed area exceeds the edit map cap

  const p = await client.callTool({ name: 'preview_port', arguments: { id: 'e2e', scale: 4 } });
  const img = (p.content as Block[]).find((b) => b.type === 'image');
  assert.equal(img?.mimeType, 'image/png');
  assert.ok(Buffer.from(img?.data ?? '', 'base64').subarray(1, 4).toString() === 'PNG');
});
