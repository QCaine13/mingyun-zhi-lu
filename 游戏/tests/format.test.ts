import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { formatPort, parsePort, toRaw } from '../src/port/format.ts';
import { LayoutError, validateLayout } from '../src/port/layout.ts';
import { createPort } from '../src/port/ops.ts';

const SAMPLE = fileURLToPath(new URL('../src/content/ports/sample-dock.json', import.meta.url));
const sampleText = readFileSync(SAMPLE, 'utf8');

test('sample file is already in canonical form and round-trips stably', () => {
  const L = parsePort(sampleText);
  const once = formatPort(L);
  assert.equal(once, sampleText);
  assert.equal(formatPort(parsePort(once)), once);
  assert.ok(once.endsWith('}\n'));
});

test('sample normalises to the expected model (format 3)', () => {
  const L = parsePort(sampleText);
  assert.equal(L.format, 3);
  assert.equal(L.style, 'iberian');
  assert.deepEqual(L.edges, { north: 'water', south: 'water', east: 'water', west: 'water' });
  assert.equal(L.notes, '');
  assert.deepEqual(
    L.buildings.map((b) => [b.id, b.kind]),
    [['warehouse', 'warehouse'], ['narrow-house', 'house'], ['tavern', 'tavern'], ['cottage', 'house'], ['hill-house', 'house'], ['harbour-office', 'harbor']],
  );
  assert.equal(L.elevation[0][21], 1.0);
  assert.equal(L.levels[0][21], 4);
});

test('toRaw is lossless: validateLayout(toRaw(L)) deep-equals L', () => {
  const L = parsePort(sampleText);
  assert.deepEqual(validateLayout(toRaw(L)), L);
  const M = validateLayout({
    ...toRaw(L),
    edges: { north: 'land' },
    notes: 'line one\nline two',
    buildings: [{ id: 'x', name: '港务所', kind: 'harbor', style: 'ottoman', x: 22, z: 9, w: 5, d: 3, floors: 1, floorHeight: 3, roof: 'gable', ridge: 'z', roofTile: 'slate', wall: 'stone', door: 'south', litWindows: true, features: ['arcade', 'sign'], variant: 7 }],
  });
  assert.deepEqual(validateLayout(toRaw(M)), M);
  const text = formatPort(M);
  assert.equal(formatPort(parsePort(text)), text);
  assert.match(text, /"edges": \{ "north": "land", "south": "water", "east": "water", "west": "water" \}/);
  assert.match(text, /"features": \["arcade", "sign"\], "variant": 7 \}/);
});

test('toRaw omits defaults', () => {
  const L = createPort({ name: 'p', width: 6, depth: 5 });
  const raw = toRaw(L);
  assert.equal('edges' in raw, false);
  assert.equal('notes' in raw, false);
  const sample = toRaw(parsePort(sampleText));
  const wh = sample.buildings[0];
  assert.equal('ridge' in wh, false); // 5x5 gable with ridge x = automatic
  assert.equal('floorHeight' in wh, false);
  assert.equal('variant' in wh, false);
  assert.equal('features' in wh, false);
  assert.equal('style' in wh, false);
  assert.deepEqual(sample.props.find((p) => p.type === 'crate' && p.x === 14 && p.z === 10), { type: 'crate', x: 14, z: 10 });
});

test('a v1 file (no format/style/edges/notes, custom legend) normalises', () => {
  const v1 = {
    name: 'old',
    width: 4,
    depth: 4,
    legend: { '.': 'grass', w: 'water' },
    ground: ['....', '....', '....', 'wwww'],
    elevation: ['2222', '2222', '2222', '0000'],
    buildings: [{ x: 0, z: 0, w: 2, d: 1, floors: 1, roof: 'flat', wall: 'plaster' }],
    props: [],
    spawn: { x: 2.5, z: 2.5 },
  };
  const L = validateLayout(v1);
  assert.equal(L.format, 3); // the normalised model is always the current format
  assert.equal(L.style, 'iberian');
  assert.equal(L.notes, '');
  assert.equal(L.elevationStep, 0.25);
  assert.deepEqual(L.stairs, []);
  assert.deepEqual(L.npcs, []);
  assert.equal(L.buildings[0].id, 'b0');
  assert.equal(L.buildings[0].kind, 'house');
  assert.deepEqual(L.buildings[0].features, []);
  assert.equal(L.buildings[0].variant, 0);
  const text = formatPort(L);
  assert.match(text, /"format": 3/);
  assert.match(text, /"legend": \{ "~": "water", "Q": "quay", "c": "cobble", "g": "grass", "s": "sand" \}/);
  assert.match(text, /"gggg",\n {4}"~~~~"/);
});

test('base-36 elevation levels', () => {
  const L = validateLayout({
    width: 4,
    depth: 4,
    elevationStep: 0.5,
    legend: { g: 'grass' },
    ground: ['gggg', 'gggg', 'gggg', 'gggg'],
    elevation: ['09az', '0000', '0000', '0000'],
    buildings: [],
    props: [],
    spawn: { x: 0.5, z: 2.5 },
  });
  assert.deepEqual(L.levels[0], [0, 9, 10, 35]);
  assert.deepEqual(L.elevation[0], [0, 4.5, 5, 17.5]);
  assert.match(formatPort(L), /"09az"/);
  assert.throws(
    () => validateLayout({ ...toRaw(L), elevation: ['09A0', '0000', '0000', '0000'] }),
    (e: unknown) => e instanceof LayoutError && e.problems.some((p) => p.includes('elevation[0]')),
  );
});

test('parsePort turns JSON syntax errors into LayoutError', () => {
  assert.throws(() => parsePort('{ nope'), (e: unknown) => e instanceof LayoutError && /invalid JSON/.test(e.problems[0]));
});
