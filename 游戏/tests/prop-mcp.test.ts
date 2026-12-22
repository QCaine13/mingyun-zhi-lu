// The prop-definition MCP tools through the real stdio server (temp ports + props dirs): create a
// wall-hung and a span definition, edit them atomically, place them in a port with apply_ops,
// read them back, check them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { LAUNDRY_LINE, SHOP_SIGN } from './fixtures/prop-defs.ts';

const SERVER = fileURLToPath(new URL('../tools/port-mcp/server.ts', import.meta.url));
type Block = { type: string; text?: string };
const textOf = (r: object) => (((r as { content?: unknown }).content ?? []) as Block[]).filter((c) => c.type === 'text').map((c) => c.text).join('\n');

test('stdio server: prop definition tools + placing wall / span props', { timeout: 60_000 }, async (t) => {
  const ports = mkdtempSync(join(tmpdir(), 'prop-mcp-ports-'));
  const props = mkdtempSync(join(tmpdir(), 'prop-mcp-props-'));
  t.after(() => {
    rmSync(ports, { recursive: true, force: true });
    rmSync(props, { recursive: true, force: true });
  });
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined) env[k] = v;
  Object.assign(env, { QIMINGXING_PORTS_DIR: ports, QIMINGXING_PROPS_DIR: props });
  const client = new Client({ name: 'prop-mcp-test', version: '0.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [SERVER], env, stderr: 'pipe' }));
  t.after(() => client.close());
  const call = (name: string, args: Record<string, unknown>) => client.callTool({ name, arguments: args });

  const names = (await client.listTools()).tools.map((x) => x.name);
  for (const n of ['list_prop_defs', 'get_prop_def', 'create_prop_def', 'apply_prop_def_ops', 'check_prop']) assert.ok(names.includes(n), n);
  assert.match(textOf(await call('get_design_guide', {})), /PROPS \/ 道具/);

  // create: a complete definition, and a skeleton
  const sign = await call('create_prop_def', { id: 'shop-sign', def: SHOP_SIGN });
  assert.ok(!sign.isError, textOf(sign));
  assert.match(textOf(sign), /created prop definition shop-sign rev=[0-9a-f]{12}/);
  assert.match(textOf(sign), /PASS shop-sign .*离线检查通过/);
  const line = await call('create_prop_def', { id: 'laundry-line', label: '晾衣绳', category: 'motion', placement: { kind: 'span', minLength: 2, maxLength: 7, anchors: ['wall', 'pole'] } });
  assert.ok(!line.isError, textOf(line));
  assert.equal(readFileSync(join(props, 'laundry-line.json'), 'utf8').includes('"kind": "span"'), true);
  assert.equal((await call('create_prop_def', { id: 'laundry-line', label: 'x' })).isError, true);
  const badDef = await call('create_prop_def', { id: 'broken', def: { ...SHOP_SIGN, id: 'broken', styles: { iberian: {} } } });
  assert.equal(badDef.isError, true);
  assert.match(textOf(badDef), /no entry for "arabian"/);

  // edit atomically; expectRev; dryRun
  const rev = /rev=([0-9a-f]{12})/.exec(textOf(await call('get_prop_def', { id: 'laundry-line' })))?.[1];
  const ops = [
    { op: 'updatePart', id: 'rope', patch: { sag: 0.3 } },
    { op: 'addPart', part: (LAUNDRY_LINE.parts as object[])[1] },
    { op: 'setAnimation', part: 'cloth', animation: { motion: 'sway', pivot: 'top', amplitude: 0.1, frequency: 0.6, followsWind: true } },
    { op: 'setStyleOverride', style: 'iberian', override: { tints: { cloth: ['#e8e1cf'] } } },
    { op: 'setStyleOverride', style: 'arabian', override: { tints: { cloth: ['#d8c39a'] } } },
    { op: 'updatePropDef', patch: { budget: { triangles: 240 } } },
  ];
  const dry = await call('apply_prop_def_ops', { id: 'laundry-line', ops, dryRun: true, expectRev: rev });
  assert.match(textOf(dry), /DRY RUN/);
  const bad = await call('apply_prop_def_ops', { id: 'laundry-line', ops: [...ops.slice(0, 2), { op: 'removePart', id: 'nope' }] });
  assert.equal(bad.isError, true);
  assert.match(textOf(bad), /op\[2\] \(removePart\) failed:\n {2}- no part "nope"/);
  const ok = await call('apply_prop_def_ops', { id: 'laundry-line', ops, expectRev: rev });
  assert.ok(!ok.isError, textOf(ok));
  const stale = await call('apply_prop_def_ops', { id: 'laundry-line', ops: [ops[0]], expectRev: rev });
  assert.match(textOf(stale), /changed since you read it/);
  const listed = textOf(await call('list_prop_defs', { category: 'motion' }));
  assert.match(listed, /laundry-line "晾衣绳" motion span 2\.\.7 \(wall\/pole\) parts/);
  assert.match(listed, /shop-sign "店招" motion wall parts/);
  assert.doesNotMatch(listed, /crate/);
  const reg = JSON.parse(textOf(await call('list_registries', {})));
  assert.ok(reg.propTypes.some((p: { id: string; placement: string }) => p.id === 'laundry-line' && p.placement === 'span'));

  // place them in a port (the server's registry now knows the new types)
  await call('create_port', { id: 'alley', name: '小巷', width: 16, depth: 14 });
  const placed = await call('apply_ops', {
    id: 'alley',
    ops: [
      { op: 'setSpawn', x: 12.5, z: 7.5 },
      { op: 'addBuilding', building: { id: 'a', x: 2, z: 2, w: 4, d: 3, floors: 2 } },
      { op: 'addBuilding', building: { id: 'b', x: 2, z: 9, w: 4, d: 3, floors: 2 } },
      { op: 'addProp', prop: { type: 'laundry-line', span: [{ building: 'a', side: 'south', t: 0.5, h: 3 }, { building: 'b', side: 'north', t: 0.5, h: 3 }] } },
      { op: 'addProp', prop: { type: 'shop-sign', attach: { building: 'a', side: 'east', t: 0.5, h: 2.2 } } },
    ],
  });
  assert.ok(!placed.isError, textOf(placed));
  const port = textOf(await call('get_port', { id: 'alley', include: ['map', 'props'] }));
  assert.match(port, /laundry-line-1 laundry-line \(span\) span a\.south t=0\.5 h=3 -> b\.north t=0\.5 h=3/);
  assert.match(port, /shop-sign-1 shop-sign \(wall\) on a\.east t=0\.5 h=2\.2/);
  assert.match(port, /^ 6 gggg"/m);
  // a definition change that would break a placed span is refused, naming the port (dryRun shows it)
  const shrink = [{ op: 'updatePropDef', patch: { placement: { kind: 'span', minLength: 2, maxLength: 2.5, anchors: ['wall', 'pole'] } } }];
  assert.match(textOf(await call('apply_prop_def_ops', { id: 'laundry-line', ops: shrink, dryRun: true })), /would be REFUSED:\n {2}- port alley would stop validating: props\[0\] \(laundry-line\) spans 4 units between its anchors; its definition allows 2\.\.2\.5/);
  const refused = await call('apply_prop_def_ops', { id: 'laundry-line', ops: shrink });
  assert.equal(refused.isError, true);
  assert.match(textOf(refused), /port alley would stop validating/);
  assert.doesNotMatch(readFileSync(join(props, 'laundry-line.json'), 'utf8'), /"maxLength": 2\.5/);
  const removed = await call('apply_ops', { id: 'alley', ops: [{ op: 'removeBuilding', id: 'b' }] });
  assert.match(textOf(removed), /also:\n {2}- op\[0\] removeBuilding: also removed 1 prop\(s\) hung on b: laundry-line-1 \(laundry-line\)/);
  const chk = await call('check_port', { id: 'alley' });
  assert.match(textOf(chk), /PASS attachments 1 wall \/ roof \/ span prop\(s\), every anchor resolves/);
  const cp = await call('check_prop', { id: 'shop-sign', lang: 'en' });
  assert.ok(!cp.isError, textOf(cp));
  assert.match(textOf(cp), /ports: used by alley \(1\); all validate/);
  assert.match(textOf(cp), /ok   3-footprint: bounds within the wall placement/);
  assert.match(textOf(cp), /TODO 7-9-live: .*not implemented/);
});
