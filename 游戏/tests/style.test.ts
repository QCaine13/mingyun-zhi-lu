import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { formatPort, parsePort } from '../src/port/format.ts';
import { applyOps, createPort } from '../src/port/ops.ts';
import { renderTextMap } from '../src/port/textmap.ts';
import {
  BOAT_KINDS,
  BUILDING_FEATURES,
  BUILDING_KINDS,
  GROUND_TYPES,
  PROP_TYPES,
  ROOF_TILES,
  ROOF_TYPES,
  SAIL_STATES,
  STYLES,
  TREE_VARIANTS,
  WALL_STYLES,
  ids,
} from '../src/port/styles.ts';
import { buildingSeed, hashString, variantChoices } from '../src/port/build/seed.ts';

const port = (id: string) => parsePort(readFileSync(fileURLToPath(new URL(`../src/content/ports/${id}.json`, import.meta.url)), 'utf8'));

test('registries: unique ids, zh labels, glyphs that cannot collide with map chars', () => {
  for (const reg of [GROUND_TYPES, STYLES, BUILDING_KINDS, BUILDING_FEATURES, WALL_STYLES, ROOF_TYPES, ROOF_TILES, PROP_TYPES, TREE_VARIANTS]) {
    const list = ids(reg as readonly { id: unknown }[]);
    assert.equal(new Set(list).size, list.length);
    for (const r of reg as readonly { label: string }[]) assert.match(r.label, /[一-鿿]/);
  }
  const chars = GROUND_TYPES.map((g) => g.char);
  assert.equal(new Set(chars).size, chars.length);
  const glyphs = PROP_TYPES.map((p) => p.glyph);
  assert.equal(new Set(glyphs).size, glyphs.length);
  for (const g of glyphs) {
    assert.doesNotMatch(g, /[A-Za-z0-9]/);
    assert.ok(!chars.includes(g as never), `glyph ${g} is a ground char`);
    assert.ok(!['@', '^', 'v', '<', '>', '+', '?', 'N'].includes(g), `glyph ${g} is reserved by the text map`);
  }
});

test('every ready style has a renderer kit (styles/index.ts KITS)', () => {
  const src = readFileSync(fileURLToPath(new URL('../src/port/build/styles/index.ts', import.meta.url)), 'utf8');
  const m = /const KITS[^=]*=\s*\{([^}]*)\}/.exec(src);
  assert.ok(m, 'KITS literal not found');
  const kits = m[1].split(',').map((s) => s.trim()).filter(Boolean).sort();
  assert.deepEqual(kits, STYLES.filter((s) => s.ready).map((s) => s.id).sort());
});

test('legend: the original five always, appended ground types only when used; paint/format/parse round-trip', () => {
  const L0 = createPort({ name: 't', width: 6, depth: 5 });
  assert.match(formatPort(L0), /"legend": \{ "~": "water", "Q": "quay", "c": "cobble", "g": "grass", "s": "sand" \}/);
  const L1 = applyOps(L0, [
    { op: 'paint', rect: { x: 0, z: 0, w: 2, d: 2 }, ground: 'earth' },
    { op: 'paint', cells: [[4, 4]], ground: 'flagstone' },
  ]);
  const text = formatPort(L1);
  assert.match(text, /"s": "sand", "e": "earth", "f": "flagstone" \}/);
  const back = parsePort(text);
  assert.deepEqual(back, L1);
  assert.equal(formatPort(back), text);
  assert.equal(back.ground[0][0], 'earth');
  assert.equal(back.ground[4][4], 'flagstone');
  // painting the new type away drops it from the legend again
  const L2 = applyOps(L1, [{ op: 'paint', rect: { x: 0, z: 0, w: 6, d: 5 }, ground: 'grass' }]);
  assert.doesNotMatch(formatPort(L2), /earth|flagstone/);
});

test('new prop types validate, serialise and show their glyph on the text map', () => {
  let L = createPort({ name: 't', width: 8, depth: 4 });
  const types = ['wall', 'tower', 'fountain', 'well', 'jars'] as const;
  L = applyOps(L, types.map((type, i) => ({ op: 'addProp', prop: { type, x: i, z: 0 } })));
  L = applyOps(L, [{ op: 'addProp', prop: { type: 'tree', x: 6, z: 0, variant: 5 } }]);
  const back = parsePort(formatPort(L));
  assert.deepEqual(back.props, L.props);
  const map = renderTextMap(L, { layer: 'objects' });
  const row0 = map.split('\n').find((l) => l.startsWith('0 '));
  assert.ok(row0);
  for (const [i, t] of types.entries()) assert.equal(row0[2 + i], PROP_TYPES.find((p) => p.id === t)?.glyph);
});

test('showcase ports cover every wall, roof, tile, feature, kind, prop, ground type and ship', () => {
  for (const style of ['iberian', 'arabian'] as const) {
    // the original showcase (<= 48x36) + the kit-2 showcase (its copy with a harbour, terrace, gates, paving)
    const base = port(`style-test-${style}`);
    const kit2 = port(`style-test-kit2-${style}`);
    const id = `style-test(-kit2)-${style}`;
    assert.ok(base.width <= 48 && base.depth <= 36, `style-test-${style} must be <= 48x36`);
    assert.ok(kit2.width <= 48 && kit2.depth <= 52, `style-test-kit2-${style} must be <= 48x52`);
    for (const L of [base, kit2]) {
      assert.ok(Object.values(L.edges).includes('land'), `${id} needs a land edge`);
      assert.equal(L.style, style);
    }
    const all = [base, kit2];
    const has = <T>(xs: T[], want: readonly T[], what: string) => {
      for (const a of want) assert.ok(xs.includes(a), `${id} lacks ${what} ${String(a)}`);
    };
    const B = all.flatMap((L) => L.buildings);
    const props = all.flatMap((L) => L.props);
    has(B.map((b) => b.wall), ids(WALL_STYLES), 'wall');
    has(B.map((b) => b.roof), ids(ROOF_TYPES), 'roof');
    has(B.map((b) => b.roofTile), ids(ROOF_TILES), 'roofTile');
    has(B.flatMap((b) => b.features), ids(BUILDING_FEATURES), 'feature');
    has(B.map((b) => b.kind), ids(BUILDING_KINDS), 'kind');
    // every prop type and every ground type after the original five
    has(props.map((p) => p.type), ids(PROP_TYPES), 'prop');
    has(all.flatMap((L) => L.ground.flat()), ids(GROUND_TYPES).slice(5), 'ground');
    assert.ok(new Set(B.map((b) => b.variant)).size >= 8, `${id} should show several variants`);
    // every ship kind, each both furled and set
    const ships = props.flatMap((p) => (p.type === 'boat' ? [`${p.kind}/${p.sails}`] : []));
    // (the Iberian four here; the local and the visiting kinds in their own showcases, tests below)
    has(ships, ids(BOAT_KINDS).filter((k) => !LOCAL_BOATS.includes(k) && !VISITOR_BOATS.includes(k)).flatMap((k) => ids(SAIL_STATES).map((s) => `${k}/${s}`)), 'ship');
    // a 2-cell gate run in a wall line, and balustrades on a terrace edge that drops away
    const L = kit2;
    assert.ok(L.props.some((p) => p.type === 'gate' && L.props.some((q) => q.type === 'gate' && q.x === p.x && q.z === p.z + 1)), `${id}: a 2-cell gate`);
    assert.ok(
      L.props.some((p) => p.type === 'balustrade' && (L.ground[p.z + 1]?.[p.x] === 'water' || (L.elevation[p.z - 1]?.[p.x] ?? 99) < L.elevation[p.z][p.x] - 0.45)),
      `${id}: a balustrade on a dropping edge`,
    );
  }
});

const LOCAL_BOATS: string[] = ['mtepe', 'pattamar', 'dugout', 'junk', 'sampan'];
test('the tropical showcases sail every local boat kind furled and set, and plant the tropical trees', () => {
  // raw files (their data props need the definition registry, which this test file does not load)
  const all = ['swahili', 'indian', 'sahel', 'chinese'].map((s) => JSON.parse(readFileSync(fileURLToPath(new URL(`../src/content/ports/style-test-${s}.json`, import.meta.url)), 'utf8')) as { props: { type: string; kind?: string; sails?: string; variant?: number }[] });
  const ships = all.flatMap((L) => L.props.flatMap((p) => (p.type === 'boat' ? [`${p.kind}/${p.sails ?? 'furled'}`] : [])));
  for (const k of LOCAL_BOATS) for (const s of ids(SAIL_STATES)) assert.ok(ships.includes(`${k}/${s}`), `tropical showcases lack ship ${k}/${s}`);
  const trees = new Set(all.flatMap((L) => L.props.flatMap((p) => (p.type === 'tree' ? [p.variant] : []))));
  for (const v of [6, 7, 8, 9, 10, 11, 12]) assert.ok(trees.has(v), `tropical showcases lack tree variant ${v}`);
});

const VISITOR_BOATS: string[] = ['fluyt', 'indiaman', 'kaag', 'galley', 'tartana', 'gondola', 'bezaisen', 'wasen', 'raft', 'padewakang'];
test('the ship showcase holds every Dutch, Italian and Japanese ship, the timber raft and the Makassar padewakang furled and set, and a cannon facing each way', () => {
  const L = JSON.parse(readFileSync(fileURLToPath(new URL('../tools/zaocheng/样板/style-test-ships.json', import.meta.url)), 'utf8')) as { props: { type: string; kind?: string; sails?: string; rot?: number }[] };
  const ships = L.props.flatMap((p) => (p.type === 'boat' ? [`${p.kind}/${p.sails ?? 'furled'}`] : []));
  for (const k of VISITOR_BOATS) for (const s of ids(SAIL_STATES)) assert.ok(ships.includes(`${k}/${s}`), `ship showcase lacks ${k}/${s}`);
  assert.equal(new Set(L.props.flatMap((p) => (p.type === 'cannon' ? [p.rot ?? 0] : []))).size, 4);
});

test('building looks are seeded by id + variant, not array position', () => {
  assert.equal(buildingSeed('tavern', 3), buildingSeed('tavern', 3));
  assert.notEqual(buildingSeed('tavern', 3), buildingSeed('tavern', 4));
  assert.notEqual(buildingSeed('tavern', 3), buildingSeed('inn', 3));
  assert.equal(hashString('abc'), hashString('abc'));
  const combos = new Set(Array.from({ length: 16 }, (_, v) => JSON.stringify(variantChoices(v))));
  assert.equal(combos.size, 16, 'every variant is a distinct combination of look choices');
  for (let v = 0; v < 16; v++) {
    const c = variantChoices(v);
    assert.ok(c.tint >= 0 && c.tint < 4 && c.accent >= 0 && c.accent < 4);
  }
});

test('kit-2 prop traits: balustrade blocks and is low, gate is walk-through and tall', () => {
  const t = (id: string) => PROP_TYPES.find((p) => p.id === id);
  assert.deepEqual([t('balustrade')?.blocks, t('balustrade')?.occluderHeight], [true, 0.9]);
  const g = t('gate');
  assert.equal(g?.blocks, false);
  assert.ok((g?.occluderHeight ?? 0) >= 3, 'a gate joins wall lines (fortification = occluder >= 3)');
  // the passage is at least as tall as the 2.65 the builder guarantees, so the analysis treats it as an occluder above the hero
  assert.ok((g?.occluderHeight ?? 0) > 2.65);
  const nau = BOAT_KINDS.find((k) => k.id === 'nau');
  const caravel = BOAT_KINDS.find((k) => k.id === 'caravel');
  assert.ok(nau && caravel && nau.length > caravel.length && nau.beam > caravel.beam);
});
