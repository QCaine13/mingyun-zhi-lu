import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { formatPort } from '../src/port/format.ts';
import { applyOps, createPort } from '../src/port/ops.ts';
import { callTool, type ToolContext, type ToolResult } from '../tools/port-mcp/tools.ts';
import { designGuide, npcSection } from '../tools/port-mcp/guide.ts';

function ctxWith(t: { after: (fn: () => void) => void }, ports: Record<string, string>): ToolContext {
  const dir = mkdtempSync(join(tmpdir(), 'npc-mcp-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [id, text] of Object.entries(ports)) writeFileSync(join(dir, `${id}.json`), text);
  return { portsDir: dir, devUrl: 'http://127.0.0.1:9' };
}
const textOf = (r: ToolResult) => r.content.filter((c) => c.type === 'text').map((c) => (c as { text: string }).text).join('\n');

function town(count: number) {
  const L = createPort({ name: 't', width: 30, depth: 20, ground: 'cobble', level: 2 });
  return applyOps(L, [
    { op: 'setMeta', edges: { west: 'land' } },
    { op: 'addBuilding', building: { id: 'inn', kind: 'inn', x: 20, z: 2, w: 4, d: 3, floors: 1, roof: 'gable', wall: 'plaster', door: 'south' } },
    { op: 'addZone', zone: { id: 'plaza', label: 'plaza', rects: [{ x: 2, z: 8, w: 10, d: 8 }] } },
    { op: 'addPopulation', population: { id: 'folk', archetype: ['townsman', 'child'], zone: 'plaza', count: { dawn: 2, day: count, dusk: 3 }, seed: 1 } },
  ]);
}

test('MCP simulate_npcs: verdict, per-period table, busiest cells and a heatmap; failing crowds are errors', async (t) => {
  const ctx = ctxWith(t, { ok: formatPort(town(8)), mob: formatPort(town(45)) });
  const r = await callTool('simulate_npcs', { id: 'ok', seconds: 10, seeds: [1] }, ctx);
  assert.ok(!r.isError, textOf(r));
  const s = textOf(r);
  assert.match(s, /npc:check ok: PASS/);
  assert.match(s, /^\s+day\s+8 \//m);
  assert.ok(r.content.some((c) => c.type === 'image' && (c as { mimeType: string }).mimeType === 'image/png'));
  const one = await callTool('simulate_npcs', { id: 'ok', seconds: 5, seeds: [1], period: 'dusk' }, ctx);
  assert.match(textOf(one), /dawn\s+\(not simulated\)/);
  const bad = await callTool('simulate_npcs', { id: 'mob', seconds: 12, seeds: [1] }, ctx);
  assert.equal(bad.isError, true);
  assert.match(textOf(bad), /\[npc-budget\] zone plaza: 45 NPCs at day/);
  const missing = await callTool('simulate_npcs', { id: 'nope' }, ctx);
  assert.equal(missing.isError, true);
});

test('design guide: the PEOPLE section explains zones, spawners, routines, budgets, defaults and verification', () => {
  const g = designGuide();
  assert.ok(g.includes(npcSection()));
  for (const re of [/ZONES/, /Spawners/, /routineOverride/, /patrol \{zone\}/, /<= 150 in the port, <= 40 per zone, <= 40 inside one default camera view \(18x19 cells\)/, /watchman 1\.1 u\/s, patrol/, /simulate_npcs/, /overlay "zones"/, /never on a functional door cell/])
    assert.match(npcSection(), re);
  assert.match(g, /simulate_npcs until it passes/);
});
