// NPC archetypes as content files (content kind `npcs`): validation, byte-stable formatting, atomic
// ops, the merged registry, identical simulation with the 16 core files, the npc-def check step,
// the browser-safe npc-check core, prop enum value labels and the content routes for npcs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatPort, parsePort } from '../src/port/format.ts';
import { checkLayout } from '../src/port/layout.ts';
import { applyOps, createPort } from '../src/port/ops.ts';
import { NPC_ARCHETYPES, isNpcArchetype, npcArchetypes, propInfo } from '../src/port/styles.ts';
import { CORE_ARCHETYPE_SIM, archetypeSim, defaultSpawnerRoutine } from '../src/npc/archetypes.ts';
import { formatNpcDef, parseNpcDef } from '../src/npc/defs/format.ts';
import { NpcDefOpError, applyNpcDefOps, createNpcDef, duplicateNpcDef } from '../src/npc/defs/ops.ts';
import { npcDef, setNpcDefs } from '../src/npc/defs/registry.ts';
import { checkNpcDef, coreDifferences, validateNpcDef } from '../src/npc/defs/validate.ts';
import { NpcSim } from '../src/npc/sim.ts';
import { checkPropDef } from '../src/props/validate.ts';
import { npcDefStep } from '../tools/npc-check/check.ts';
import { syncPropRegistry } from '../tools/contentFiles.ts';

syncPropRegistry(); // the repo ports place definition-file props

const NPCS = fileURLToPath(new URL('../src/content/npcs/', import.meta.url));
const PORTS = fileURLToPath(new URL('../src/content/ports/', import.meta.url));
const problems = (raw: unknown) => checkNpcDef(raw).problems.join('\n');
const FISHWIFE = { format: 1, id: 'fishwife', label: '卖鱼妇', kind: 'person', speed: 1.2, pause: [5, 15], carries: ['fish'], height: [1.5, 2.1], routine: [{ when: 'night', do: 'absent' }, { when: '*', do: 'wander', zone: '$zone' }], notes: '鱼市里的女人。' };
const coreDefs = () => NPC_ARCHETYPES.map((a) => parseNpcDef(readFileSync(`${NPCS}${a.id}.json`, 'utf8')));
/** ports peopled by file-only archetypes cannot be simulated with the code core alone */
const coreOnly = (text: string) => [...text.matchAll(/"archetype": "([^"]+)"/g)].every((m) => NPC_ARCHETYPES.some((a) => a.id === m[1]));

test('archetype files: one per core archetype, byte-stable, reproducing the code values', () => {
  const files = readdirSync(NPCS).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
  const core = new Set<string>(NPC_ARCHETYPES.map((a) => a.id));
  assert.deepEqual(files.filter((f) => core.has(f)), [...core].sort());
  for (const id of files) {
    const text = readFileSync(`${NPCS}${id}.json`, 'utf8');
    const d = parseNpcDef(text);
    assert.equal(formatNpcDef(d), text, id);
    // the people of other coasts (min-*, in-*) are files only: no code values to agree with
    if (core.has(id)) assert.deepEqual(coreDifferences(d), [], id);
  }
});

test('validation: every field, the routine rules, core label / kind', () => {
  assert.equal(problems(FISHWIFE), '');
  assert.match(problems({ ...FISHWIFE, format: 2 }), /format must be 1/);
  assert.match(problems({ ...FISHWIFE, id: 'Fish Wife' }), /id must match/);
  assert.match(problems({ ...FISHWIFE, kind: 'ghost' }), /kind must be one of person\|animal/);
  assert.match(problems({ ...FISHWIFE, speed: 9 }), /speed 9 is out of range 0\.3\.\.3/);
  assert.match(problems({ ...FISHWIFE, pause: [9, 2] }), /pause must be \[min, max\] with min <= max/);
  assert.match(problems({ ...FISHWIFE, carries: ['gold'] }), /carries\[0\] must be one of crate\|sack/);
  assert.match(problems({ ...FISHWIFE, kind: 'animal' }), /an animal carries nothing/);
  assert.match(problems({ ...FISHWIFE, mood: 1 }), /"mood" is not a field/);
  assert.match(problems({ ...FISHWIFE, routine: [{ when: '*', do: 'wander', zone: 'ribeira' }] }), /zones are "\$zone" \(the spawner's zone\), not "ribeira"/);
  assert.match(problems({ ...FISHWIFE, routine: [{ when: '*', do: 'goto', target: 'door:taberna' }] }), /door:taberna names a port's door/);
  assert.match(problems({ ...FISHWIFE, routine: [{ when: 'day', do: 'wander', zone: '$zone' }] }), /routine must cover every period/);
  assert.match(problems({ ...FISHWIFE, routine: [{ when: '*', do: 'carry', from: 'zone:$zone', to: 'edge:south', item: 'crate' }] }), /routine\[0\]\.item "crate" is not in carries \(fish\)/);
  assert.match(problems({ ...FISHWIFE, routine: [{ when: '*', do: 'dance' }] }), /routine\[0\]\.do must be one of/);
  const sailor = JSON.parse(readFileSync(`${NPCS}sailor.json`, 'utf8'));
  assert.match(problems({ ...sailor, label: '海员' }), /label must match the code core for sailor \("水手"\)/);
  assert.match(problems({ ...sailor, kind: 'animal', carries: [] }), /kind must match the code core for sailor \(person\)/);
  assert.equal(problems({ ...sailor, speed: 1.6 }), '', 'a core archetype may be tuned within the limits');
});

test('ops: atomic, validated; create from template / skeleton; duplicate', () => {
  const d = validateNpcDef(FISHWIFE);
  const e = applyNpcDefOps(d, [{ op: 'updateNpcDef', patch: { speed: 1.4, notes: null } }, { op: 'setRoutine', routine: [{ when: '*', do: 'patrol', zone: '$zone' }] }]);
  assert.deepEqual([e.speed, e.notes, e.routine[0].do], [1.4, undefined, 'patrol']);
  assert.throws(() => applyNpcDefOps(d, [{ op: 'updateNpcDef', patch: { speed: 2 } }, { op: 'updateNpcDef', patch: { speed: 99 } }]), (x: unknown) => x instanceof NpcDefOpError && x.opIndex === 1 && /speed 99 is out of range/.test(x.message));
  assert.throws(() => applyNpcDefOps(d, [{ op: 'updateNpcDef', patch: { id: 'x' } as never }]), /"id" cannot be patched/);
  const t = createNpcDef({ id: 'beggar', label: '乞丐', fromTemplate: parseNpcDef(readFileSync(`${NPCS}townsman.json`, 'utf8')) });
  assert.deepEqual([t.id, t.label, t.speed, t.notes], ['beggar', '乞丐', 1.4, undefined]);
  assert.deepEqual(createNpcDef({ id: 'goat', label: '山羊', kind: 'animal' }).carries, []);
  assert.equal(duplicateNpcDef(d, 'fishwife-2').id, 'fishwife-2');
  assert.equal(formatNpcDef(parseNpcDef(formatNpcDef(d))), formatNpcDef(d));
});

test('merged registry: a file adds an archetype ports may use; a core file tunes the simulation', () => {
  const core = coreDefs();
  const fishwife = validateNpcDef(FISHWIFE);
  setNpcDefs([...core, fishwife]);
  try {
    assert.equal(isNpcArchetype('fishwife'), true);
    assert.deepEqual(npcArchetypes().slice(NPC_ARCHETYPES.length).map((a) => [a.id, a.label, a.source]), [['fishwife', '卖鱼妇', 'file']]);
    assert.deepEqual(archetypeSim('fishwife'), { speed: 1.2, pause: [5, 15], defaultVerb: 'wander', kind: 'person' });
    assert.deepEqual(defaultSpawnerRoutine('fishwife', 'fish-market'), [{ when: 'night', do: 'absent' }, { when: '*', do: 'wander', zone: 'fish-market' }]);
    assert.equal(npcDef('fishwife')?.label, '卖鱼妇');
    const L = applyOps(createPort({ name: 'f', width: 12, depth: 10 }), [
      { op: 'setSpawn', x: 10.5, z: 8.5 },
      { op: 'addZone', zone: { id: 'market', label: '鱼市', rects: [{ x: 1, z: 1, w: 5, d: 5 }] } },
      { op: 'addPopulation', population: { id: 'wives', archetype: 'fishwife', zone: 'market', count: { day: 3 } } },
    ]);
    assert.equal(NpcSim.create(L, { seed: 1, period: 'day' }).agents.filter((a) => a.present).length, 3);
    // a check notice for an archetype without sprite sheets
    const step = npcDefStep(L, undefined, { sync: false });
    assert.equal(step.status, 'pass');
    assert.match(step.en, /NOTICE: no sprite sheet for fishwife — drawn as the placeholder figure/);
    assert.match(step.detail, /fishwife 还没有行走图，会画成占位小人/);
    // tuning a core archetype changes its simulation values
    setNpcDefs([...core.filter((d) => d.id !== 'dog'), validateNpcDef({ ...JSON.parse(readFileSync(`${NPCS}dog.json`, 'utf8')), speed: 2.5 })]);
    assert.equal(archetypeSim('dog').speed, 2.5);
  } finally {
    setNpcDefs([]);
  }
  assert.equal(isNpcArchetype('fishwife'), false);
  assert.match(checkLayout({ ...JSON.parse(formatPort(createPort({ name: 'x', width: 8, depth: 8 }))), npcs: [{ id: 'n', x: 1, z: 1, archetype: 'fishwife' }] }).problems.join('\n'), /npcs\[0\]\.archetype must be one of sailor\|/);
});

test('identical simulation: every port with the 16 core files loaded = with the code core alone', () => {
  const hash = () => {
    const h = createHash('sha1');
    for (const f of readdirSync(PORTS).filter((x) => x.endsWith('.json')).sort()) {
      const text = readFileSync(PORTS + f, 'utf8');
      if (!coreOnly(text)) continue;
      const L = parsePort(text);
      const sim = NpcSim.create(L, { seed: 1, period: 'dawn' });
      for (const p of ['dawn', 'day', 'dusk', 'night'] as const) {
        sim.setPeriod(p);
        for (let i = 0; i < 100; i++) sim.step(0.1);
        h.update(JSON.stringify(sim.snapshot()));
      }
    }
    return h.digest('hex');
  };
  setNpcDefs([]);
  const codeOnly = hash();
  setNpcDefs(coreDefs());
  try {
    assert.equal(hash(), codeOnly);
    for (const id of Object.keys(CORE_ARCHETYPE_SIM)) assert.deepEqual(defaultSpawnerRoutine(id, 'z'), [{ when: '*', do: CORE_ARCHETYPE_SIM[id].defaultVerb, zone: 'z' }]);
  } finally {
    setNpcDefs([]);
  }
});

test('npc-check core imports nothing from node (the designer runs it in the browser)', () => {
  const seen = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    const src = readFileSync(file, 'utf8');
    assert.doesNotMatch(src, /from ['"]node:/, `${file} imports a node module`);
    for (const m of src.matchAll(/^import (?!type )[^;]*?from ['"](\.[^'"]+)['"]/gm)) visit(fileURLToPath(new URL(m[1], `file://${file}`)));
  };
  visit(fileURLToPath(new URL('../tools/npc-check/core.ts', import.meta.url)));
  assert.ok(seen.size > 5);
});

test('prop enum parameters carry zh value labels, validated and exposed by propInfo', () => {
  assert.deepEqual(propInfo('stall').params[0].valueLabels, ['红', '蓝', '绿']);
  const sign = JSON.parse(readFileSync(fileURLToPath(new URL('../src/content/props/shop-sign.json', import.meta.url)), 'utf8'));
  assert.equal(sign.params[0].valueLabels[0], '酒馆');
  assert.match(checkPropDef({ ...sign, params: [{ ...sign.params[0], valueLabels: ['酒馆'] }] }).problems.join('\n'), /params\[0\]\.valueLabels must be 8 non-empty strings/);
});

test('content routes serve npcs; a temp dir keeps the repo untouched', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'npc-defs-'));
  try {
    const { createContentMiddleware } = await import('../tools/contentFiles.ts');
    const { createServer } = await import('node:http');
    const mw = createContentMiddleware({ dirs: { npcs: dir } });
    const server = createServer((req, res) => mw(req, res, () => res.end()));
    await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
    t.after(() => server.close());
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    const put = (body: unknown) => fetch(`${base}/__content/npcs/fishwife`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal((await put({ raw: FISHWIFE, baseRev: null, create: true })).status, 200);
    assert.equal(isNpcArchetype('fishwife'), true, 'the write re-synced the node registry');
    assert.equal((await put({ raw: { ...FISHWIFE, speed: 1.6 }, baseRev: 'stale' })).status, 409);
    const bad = await put({ raw: { ...FISHWIFE, speed: 7 }, baseRev: (JSON.parse(await (await fetch(`${base}/__content/npcs/fishwife`)).text()) as { rev: string }).rev });
    assert.equal(bad.status, 422);
    writeFileSync(join(dir, 'x.json'), '{}');
    assert.deepEqual(((await (await fetch(`${base}/__content/npcs`)).json()) as { items: { id: string; error?: string }[] }).items.map((i) => [i.id, !!i.error]), [['fishwife', false], ['x', true]]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    setNpcDefs([]);
  }
});
