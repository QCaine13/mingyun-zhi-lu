// The NPC archetype tools through the real stdio server (temp ports / props / npcs dirs): create a
// new archetype, edit it, see which ports it affects, use it in a port, simulate it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const SERVER = fileURLToPath(new URL('../tools/port-mcp/server.ts', import.meta.url));
const NPCS = fileURLToPath(new URL('../src/content/npcs/', import.meta.url));
type Block = { type: string; text?: string };
const textOf = (r: object) => (((r as { content?: unknown }).content ?? []) as Block[]).filter((c) => c.type === 'text').map((c) => c.text).join('\n');

test('stdio server: archetype tools + a port using a new archetype', { timeout: 120_000 }, async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'npc-mcp-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(NPCS, join(root, 'npcs'), { recursive: true });
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined) env[k] = v;
  Object.assign(env, { QIMINGXING_PORTS_DIR: join(root, 'ports'), QIMINGXING_PROPS_DIR: join(root, 'props'), QIMINGXING_NPCS_DIR: join(root, 'npcs') });
  for (const d of ['ports', 'props']) mkdirSync(join(root, d));
  const client = new Client({ name: 'npc-mcp-test', version: '0.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [SERVER], env, stderr: 'pipe' }));
  t.after(() => client.close());
  const call = (name: string, args: Record<string, unknown>) => client.callTool({ name, arguments: args });

  const names = (await client.listTools()).tools.map((x) => x.name);
  for (const n of ['list_npc_defs', 'get_npc_def', 'create_npc_def', 'apply_npc_def_ops']) assert.ok(names.includes(n), n);
  assert.match(textOf(await call('get_design_guide', {})), /A NEW KIND OF PERSON OR ANIMAL/);
  const created = await call('create_npc_def', { id: 'fishwife', label: '卖鱼妇', fromTemplate: 'townswoman' });
  assert.ok(!created.isError, textOf(created));
  const rev = /rev=([0-9a-f]{12})/.exec(textOf(created))?.[1];
  const edited = await call('apply_npc_def_ops', { id: 'fishwife', expectRev: rev, ops: [{ op: 'updateNpcDef', patch: { speed: 1.2, carries: ['fish'], notes: '鱼市里的女人。' } }, { op: 'setRoutine', routine: [{ when: 'night', do: 'absent' }, { when: '*', do: 'wander', zone: '$zone' }] }] });
  assert.ok(!edited.isError, textOf(edited));
  assert.match(textOf(edited), /ports whose people change: none/);
  const bad = await call('apply_npc_def_ops', { id: 'fishwife', ops: [{ op: 'updateNpcDef', patch: { speed: 9 } }] });
  assert.match(textOf(bad), /op\[0\] \(updateNpcDef\) failed:\n {2}- speed 9 is out of range 0\.3\.\.3/);
  assert.match(textOf(await call('list_npc_defs', { kind: 'person' })), /fishwife "卖鱼妇" person 1\.2 u\/s, pause 2\.\.9 s, routine night:absent \*:wander; carries fish; .* file-only/);

  await call('create_port', { id: 'fishmarket', name: '鱼市', width: 14, depth: 10 });
  const placed = await call('apply_ops', { id: 'fishmarket', ops: [{ op: 'setSpawn', x: 12.5, z: 8.5 }, { op: 'addZone', zone: { id: 'market', label: '鱼市', rects: [{ x: 1, z: 1, w: 6, d: 5 }] } }, { op: 'addPopulation', population: { id: 'wives', archetype: 'fishwife', zone: 'market', count: { dawn: 2, day: 4 } } }] });
  assert.ok(!placed.isError, textOf(placed));
  assert.match(textOf(await call('get_npc_def', { id: 'fishwife' })), /used by: fishmarket \(0 npc, 1 spawner\)/);
  assert.match(textOf(await call('apply_npc_def_ops', { id: 'fishwife', dryRun: true, ops: [{ op: 'updateNpcDef', patch: { speed: 1.1 } }] })), /ports whose people change: fishmarket \(0 npc, 1 spawner\) — re-run simulate_npcs/);
  // delete: refused while a port uses it; then (after the spawner goes) moved to the trash, recoverable
  assert.match(textOf(await call('delete_npc_def', { id: 'fishwife' })), /is used by fishmarket \(0 npc, 1 spawner\)/);
  assert.match(textOf(await call('delete_npc_def', { id: 'sailor', dryRun: true })), /belongs to the code core/);
  assert.match(textOf(await call('delete_prop_def', { id: 'crate' })), /belongs to the code core/);
  await call('create_npc_def', { id: 'beggar', label: '乞丐', fromTemplate: 'townsman' });
  assert.match(textOf(await call('delete_npc_def', { id: 'beggar', dryRun: true })), /DRY RUN: beggar .* would move to \.trash\/beggar\.\d{8}T\d{6}Z\.json/);
  assert.match(textOf(await call('delete_npc_def', { id: 'beggar' })), /moved to \.trash\/beggar\..*recoverable/);
  assert.doesNotMatch(textOf(await call('list_npc_defs', {})), /beggar/);
  const sim = await call('simulate_npcs', { id: 'fishmarket', seconds: 20, lang: 'en' });
  assert.match(textOf(await call('simulate_npcs', { id: 'fishmarket', seconds: 20 })), /原型文件：原型文件都有效；用到 1 种原型，都已登记；提示：fishwife 还没有行走图，会画成占位小人/);
  assert.match(textOf(sim), /npc-def\s+archetype files valid; 1 archetype\(s\) used, all registered; NOTICE: no sprite sheet for fishwife/);
});
