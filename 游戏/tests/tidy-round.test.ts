// The tidy-up round: browser-safe prop:check core, content delete to a trash folder, carry items
// validated against the archetype, npc:check --file with parts-built props, NPC labels, renamePart,
// zh / en check details.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatPort, parsePort } from '../src/port/format.ts';
import { checkLayout } from '../src/port/layout.ts';
import { applyOps, createPort, type PortOp } from '../src/port/ops.ts';
import { renderTextMap } from '../src/port/textmap.ts';
import { setNpcDefs } from '../src/npc/defs/registry.ts';
import { parseNpcDef } from '../src/npc/defs/format.ts';
import { formatPropDef } from '../src/props/format.ts';
import { PropDefOpError, renamePart } from '../src/props/ops.ts';
import { validatePropDef } from '../src/props/validate.ts';
import { ContentConflictError, ContentInUseError, PROPS_DIR, TRASH, createContentMiddleware, deleteContent, listContent, syncPropRegistry, writeContent } from '../tools/contentFiles.ts';
import { propCheckSteps } from '../tools/prop-check/core.ts';
import { checkProp } from '../tools/prop-check/check.ts';
import { BUOY, SHOP_SIGN } from './fixtures/prop-defs.ts';

const NPCS = fileURLToPath(new URL('../src/content/npcs/', import.meta.url));
const ROOT = fileURLToPath(new URL('../', import.meta.url));

/** Every relative module a file imports, transitively (type-only imports skipped). */
function importGraph(entry: string): string[] {
  const seen = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(/^import (?!type )[^;]*?from ['"](\.[^'"]+)['"]/gm)) {
      let p = fileURLToPath(new URL(m[1], `file://${file}`));
      if (!existsSync(p) && existsSync(`${p}.ts`)) p = `${p}.ts`;
      visit(p);
    }
  };
  visit(entry);
  return [...seen];
}

test('prop:check core imports nothing from node; it runs the same steps as the node entry', () => {
  const files = importGraph(fileURLToPath(new URL('../tools/prop-check/core.ts', import.meta.url)));
  assert.ok(files.some((f) => f.endsWith('geometry.ts')) && files.some((f) => f.endsWith('propDef.ts')));
  for (const f of files) assert.doesNotMatch(readFileSync(f, 'utf8'), /from ['"]node:/, f);
  const workshop = readFileSync(fileURLToPath(new URL('../src/editor/workshop/check.ts', import.meta.url)), 'utf8');
  assert.doesNotMatch(workshop, /fetch\(|Blob|__workshopPngSize/, 'the workshop imports the core instead of rewriting a fetched module');
  // same verdict and steps as the node entry for a repo definition
  syncPropRegistry(PROPS_DIR, true);
  const node = checkProp('handcart');
  const text = readFileSync(join(ROOT, 'src/content/props/handcart.json'), 'utf8');
  const core = propCheckSteps({ raw: JSON.parse(text), text, fileId: 'handcart', atlasSize: () => ({ w: 12, h: 12 }), ports: [] });
  assert.deepEqual(core.steps.map((s) => s.name), node.steps.map((s) => s.name));
  for (const s of node.steps) {
    assert.ok(s.detail && s.en, s.name);
    assert.doesNotMatch(s.detail, /\b(valid|bounds within|triangles \(declared|used by)\b/, `${s.name} detail is Chinese`);
  }
  assert.match(node.steps.find((s) => s.name === '3-footprint')?.detail ?? '', /包围盒在「cell」摆法范围内；顶高 [\d.]+/);
  assert.match(node.steps.find((s) => s.name === '3-footprint')?.en ?? '', /bounds within the cell placement; top [\d.]+/);
});

test('delete: content moves to .trash (recoverable), refused for core ids, used items and stale revs; route + event', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'tidy-del-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const props = join(root, 'props');
  const ports = join(root, 'ports');
  mkdirSync(props);
  mkdirSync(ports);
  const w = writeContent('props', 'buoy', validatePropDef(BUOY), { dir: props, portsDir: ports });
  writeContent('props', 'shop-sign', validatePropDef(SHOP_SIGN), { dir: props, portsDir: ports });
  syncPropRegistry(props, true);
  const L = applyOps(createPort({ name: 'p', width: 10, depth: 8 }), [
    { op: 'setSpawn', x: 8.5, z: 6.5 },
    { op: 'addBuilding', building: { id: 'h', x: 2, z: 2, w: 3, d: 3, floors: 1, roof: 'flat', wall: 'plaster' } },
    { op: 'addProp', prop: { type: 'shop-sign', attach: { building: 'h', side: 'east', t: 0.5, h: 2 } } },
  ]);
  writeFileSync(join(ports, 'p.json'), formatPort(L));
  assert.throws(() => deleteContent('props', 'crate', { dir: props, portsDir: ports }), (e: unknown) => e instanceof ContentInUseError && /belongs to the code core/.test(e.message));
  assert.throws(() => deleteContent('props', 'shop-sign', { dir: props, portsDir: ports }), (e: unknown) => e instanceof ContentInUseError && e.users[0] === 'p (1)');
  assert.throws(() => deleteContent('props', 'buoy', { dir: props, portsDir: ports, baseRev: 'stale' }), ContentConflictError);
  const dry = deleteContent('props', 'buoy', { dir: props, portsDir: ports, dryRun: true });
  assert.ok(dry.dryRun && existsSync(join(props, 'buoy.json')));
  const r = deleteContent('props', 'buoy', { dir: props, portsDir: ports, baseRev: w.rev, now: new Date('2026-11-21T10:00:00Z') });
  assert.equal(r.trashed, `${TRASH}/buoy.20261121T100000Z.json`);
  assert.ok(!existsSync(join(props, 'buoy.json')) && existsSync(join(props, r.trashed)));
  assert.match(readFileSync(join(props, TRASH, '.gitignore'), 'utf8'), /^\*$/m);
  assert.deepEqual(listContent('props', props).map((x) => x.id), ['shop-sign'], 'the loaders ignore the trash');
  // the route
  const mw = createContentMiddleware({ dirs: { props }, portsDir: ports });
  const server = createServer((req, res) => mw(req, res, () => res.end()));
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/__content/props`;
  const del = (id: string, body: unknown) => fetch(`${base}/${id}`, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await del('shop-sign', {})).status, 400);
  const used = await del('shop-sign', { baseRev: (JSON.parse(await (await fetch(`${base}/shop-sign`)).text()) as { rev: string }).rev });
  assert.equal(used.status, 422);
  assert.deepEqual(((await used.json()) as { users: string[] }).users, ['p (1)']);
  assert.equal((await del('crate', { baseRev: 'x' })).status, 422);
  // the npcs kind: core archetypes stay
  assert.throws(() => deleteContent('npcs', 'sailor', { dir: NPCS }), /belongs to the code core/);
});

test('carry items: routines may only name what the archetype carries (definition files loaded)', () => {
  setNpcDefs(readdirSync(NPCS).filter((f) => f.endsWith('.json')).map((f) => parseNpcDef(readFileSync(NPCS + f, 'utf8'))));
  try {
    const base: PortOp[] = [{ op: 'setSpawn', x: 10.5, z: 8.5 }, { op: 'addZone', zone: { id: 'q', label: 'q', rects: [{ x: 1, z: 1, w: 5, d: 5 }] } }];
    const L = applyOps(createPort({ name: 'c', width: 12, depth: 10 }), base);
    const raw = JSON.parse(formatPort(L));
    const P = (o: object) => checkLayout({ ...raw, ...o }).problems.join('\n');
    const carry = { when: 'day', do: 'carry', from: 'zone:q', to: 'edge:south', item: 'crate' };
    assert.equal(P({ npcs: [{ id: 'n', x: 7, z: 7, facing: 'down', palette: 'teal', archetype: 'stevedore', routine: [carry, { when: '*', do: 'idle' }] }] }), '');
    assert.match(P({ npcs: [{ id: 'n', x: 7, z: 7, facing: 'down', palette: 'teal', archetype: 'dog', routine: [carry, { when: '*', do: 'idle' }] }] }), /npcs\[0\]\.routine\[0\]\.item "crate" is not something a dog \(狗\) carries \(its carries: nothing\)/);
    assert.match(P({ population: [{ id: 'g', archetype: ['stevedore', 'gull'], zone: 'q', count: { day: 2 }, routineOverride: [carry, { when: '*', do: 'wander', zone: 'q' }] }] }), /population\[0\] \(g\)\.routineOverride\[0\]\.item "crate" is not something a gull \(海鸥\) carries/);
  } finally {
    setNpcDefs([]);
  }
});

test('npc:check --file loads the prop and archetype registries (a port with a parts-built prop)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tidy-file-'));
  try {
    syncPropRegistry(PROPS_DIR, true);
    const L = applyOps(createPort({ name: 'f', width: 12, depth: 10 }), [{ op: 'setSpawn', x: 10.5, z: 8.5 }, { op: 'addProp', prop: { type: 'handcart', x: 2, z: 2 } }]);
    const file = join(dir, 'x.json');
    writeFileSync(file, formatPort(L));
    const out = execFileSync(process.execPath, [join(ROOT, 'tools/npc-check/cli.ts'), 'x', '--file', file, '--seconds', '5', '--report', join(dir, 'r.json'), '--heatmap', join(dir, 'h.png')], { encoding: 'utf8' });
    assert.match(out, /npc:check x: PASS/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('NPC labels: optional, validated, written after the id, listed on the text map', () => {
  const L = applyOps(createPort({ name: 'l', width: 10, depth: 8 }), [{ op: 'setSpawn', x: 8.5, z: 6.5 }, { op: 'addNpc', npc: { id: 'joao', label: '点灯人若昂', x: 2, z: 2, archetype: 'lamplighter' } }, { op: 'addNpc', npc: { x: 4, z: 2 } }]);
  const text = formatPort(L);
  assert.match(text, /\{ "id": "joao", "label": "点灯人若昂", "x": 2, "z": 2, "facing": "down", "palette": "teal", "archetype": "lamplighter" \}/);
  assert.match(text, /\{ "id": "npc-1", "x": 4, "z": 2, "facing": "down", "palette": "teal" \}/);
  assert.equal(formatPort(parsePort(text)), text);
  assert.equal(applyOps(L, [{ op: 'updateNpc', id: 'joao', patch: { label: null } }]).npcs[0].label, undefined);
  assert.throws(() => applyOps(L, [{ op: 'updateNpc', id: 'joao', patch: { label: '' } }]), /npcs\[0\]\.label must be a non-empty string of at most 40 chars/);
  assert.match(renderTextMap(L, { layer: 'objects' }), /^ {2}N joao "点灯人若昂" lamplighter at 2,2$/m);
});

test('renamePart renames the part and every reference to it, atomically', () => {
  const d = validatePropDef(SHOP_SIGN);
  const e = renamePart(d, 'board', 'sign-board');
  assert.deepEqual(e.parts.map((q) => q.id), ['bracket', 'sign-board']);
  assert.equal(e.animation[0].part, 'sign-board');
  assert.deepEqual(e.styles !== 'any' && Object.keys(e.styles.arabian.tints ?? {}), ['sign-board']);
  assert.equal(formatPropDef(renamePart(e, 'sign-board', 'board')), formatPropDef(d), 'renaming back restores the file byte for byte');
  assert.throws(() => renamePart(d, 'board', 'bracket'), (x: unknown) => x instanceof PropDefOpError && /a part "bracket" already exists/.test(x.message));
  assert.throws(() => renamePart(d, 'nope', 'x'), /no part "nope"/);
  assert.throws(() => renamePart(d, 'board', 'Bad Id'), /id must match/);
});
