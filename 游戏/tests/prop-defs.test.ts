// Prop definitions (prop-designer.md §3.2 / §3.5): validation per shape and placement kind,
// byte-stable formatting, atomic ops, the merged registry, the 14 code-core definition files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PROP_TYPES, isPropType, propInfo, propTraits, propTypes } from '../src/port/styles.ts';
import { formatPropDef, parsePropDef } from '../src/props/format.ts';
import { PropDefOpError, addPart, applyPropDefOps, createPropDef, duplicatePropDef, removePart, setAnimation, setStyleOverride, updatePart, updatePropDef } from '../src/props/ops.ts';
import { defToInfo, propDef, setPropDefs } from '../src/props/registry.ts';
import { EMITTER_KINDS, PROP_MATERIALS, PROP_MOTIONS, PropDefError, type PropDef } from '../src/props/types.ts';
import { checkPropDef, validatePropDef } from '../src/props/validate.ts';
import { ALL_TEST_DEFS, BRAZIER, BUOY, CRANE, LAUNDRY_LINE, SHOP_SIGN } from './fixtures/prop-defs.ts';

const PROPS = fileURLToPath(new URL('../src/content/props/', import.meta.url));
const problems = (raw: unknown) => checkPropDef(raw).problems.join('\n');
const withPart = (d: Record<string, unknown>, i: number, patch: Record<string, unknown>) => ({ ...d, parts: (d.parts as Record<string, unknown>[]).map((p, k) => (k === i ? { ...p, ...patch } : p)) });

test('good definitions of every placement kind validate, round-trip byte-stably and fill defaults', () => {
  for (const raw of ALL_TEST_DEFS) {
    const d = validatePropDef(raw);
    const text = formatPropDef(d);
    assert.equal(formatPropDef(parsePropDef(text)), text, String(raw.id));
    assert.deepEqual(parsePropDef(text), d, String(raw.id));
  }
  const d = validatePropDef(SHOP_SIGN);
  assert.equal(d.builder, 'parts');
  assert.deepEqual(d.params, []);
  // canonical file: key order, one part / motion / style per line, builder "parts" omitted
  const text = formatPropDef(validatePropDef({ ...LAUNDRY_LINE, notes: undefined, label: '晾衣绳', id: 'laundry-line', budget: { triangles: 120 } }));
  assert.match(text, /^\{\n {2}"format": 1,\n {2}"id": "laundry-line",\n {2}"label": "晾衣绳",\n {2}"category": "motion",\n {2}"placement": \{ "kind": "span", "minLength": 2, "maxLength": 7, "anchors": \["wall", "pole"\] \},/);
  assert.match(text, /\n {2}"parts": \[\n {4}\{ "id": "rope", "shape": "catenary", "material": "timber", "sag": 0\.25, "thickness": 0\.04 \},\n/);
  assert.match(text, /\n {2}"styles": \{\n {4}"iberian": \{ "tints": \{ "cloth": \["#e8e1cf", "#c9d4e0", "#d8b0a0"\] \} \},\n {4}"arabian": /);
  assert.doesNotMatch(text, /"builder"/);
  // a messy but valid file (keys out of order, extra spaces) is valid yet formats differently
  const messy = JSON.stringify({ styles: 'any', ...(BUOY as object) }, null, 4);
  assert.notEqual(formatPropDef(parsePropDef(messy)), messy);
});

test('bad definitions: every problem names its field', () => {
  // top level
  assert.match(problems({ ...SHOP_SIGN, format: 2 }), /format must be 1/);
  assert.match(problems({ ...SHOP_SIGN, id: 'Shop Sign' }), /id must match/);
  assert.match(problems({ ...SHOP_SIGN, label: '' }), /label must be a non-empty string/);
  assert.match(problems({ ...SHOP_SIGN, category: 'junk' }), /definition\.category must be one of motion\|light/);
  assert.match(problems({ ...SHOP_SIGN, colour: 1 }), /"colour" is not a field of a prop definition/);
  assert.match(problems({ ...SHOP_SIGN, builder: 'code:crate' }), /builder "code:crate" belongs to the core type crate/);
  assert.match(problems({ ...SHOP_SIGN, builder: 'code:sign' }), /names no code builder/);
  assert.match(problems({ ...SHOP_SIGN, id: 'crate' }), /id "crate" is a code-core prop type: its definition must use "builder": "code:crate"/);
  assert.match(problems({ ...SHOP_SIGN, budget: undefined }), /budget is required for a parts definition/);
  assert.match(problems({ ...SHOP_SIGN, budget: { triangles: 5000 } }), /budget\.triangles 5000 is out of range 1\.\.3000/);
  assert.match(problems({ ...SHOP_SIGN, showAt: ['noon'] }), /showAt must be a non-empty list of dawn\|day\|dusk\|night/);
  assert.match(problems({ ...SHOP_SIGN, glyph: '%' }), /glyph: only code-core definitions/);
  // placement kinds
  assert.match(problems({ ...SHOP_SIGN, placement: { kind: 'floor' } }), /placement\.kind must be one of cell\|rect\|free-water\|wall\|roof\|span/);
  assert.match(problems({ ...CRANE, placement: { kind: 'rect', w: 0, d: 2 } }), /placement\.w 0 is out of range 1\.\.8/);
  assert.match(problems({ ...CRANE, placement: { kind: 'rect', w: 2 } }), /placement\.d is required/);
  assert.match(problems({ ...SHOP_SIGN, placement: { kind: 'wall', rotatable: true } }), /placement\.rotatable is not a field of a wall placement/);
  assert.match(problems({ ...LAUNDRY_LINE, placement: { kind: 'span', minLength: 5, maxLength: 3, anchors: ['wall'] } }), /minLength 5 must be <= maxLength 3/);
  assert.match(problems({ ...LAUNDRY_LINE, placement: { kind: 'span', minLength: 2, maxLength: 3, anchors: ['rope'] } }), /placement\.anchors must be a non-empty list of "wall" \| "pole"/);
  // traits per placement
  assert.match(problems({ ...BUOY, traits: { surface: 'land', blocks: false, occluderHeight: null } }), /a free-water placement needs traits\.surface "water"/);
  assert.match(problems({ ...SHOP_SIGN, traits: { surface: 'land', blocks: true, occluderHeight: null } }), /a wall placement occupies no cell: traits must be/);
  assert.match(problems({ ...LAUNDRY_LINE, traits: { surface: 'land', blocks: false, occluderHeight: 2 } }), /a span placement occupies no cell/);
  assert.match(problems({ ...CRANE, traits: { surface: 'land', blocks: true, occluderHeight: 40 } }), /traits\.occluderHeight 40 is out of range/);
  // parts: required fields per shape, ranges, references
  assert.match(problems(withPart(SHOP_SIGN, 0, { size: undefined })), /parts\[0\] \(bracket\): a box part needs "size"/);
  assert.match(problems(withPart(SHOP_SIGN, 0, { size: [1, 1] })), /parts\[0\] \(bracket\)\.size must be \[w, h, d\]/);
  assert.match(problems(withPart(SHOP_SIGN, 0, { size: [1, 9, 1] })), /size \[1,9,1\] is out of range 0\.01\.\.8/);
  assert.match(problems(withPart(SHOP_SIGN, 0, { material: 'gold' })), /parts\[0\] \(bracket\)\.material must be one of cobble\|quay/);
  assert.match(problems(withPart(SHOP_SIGN, 0, { atlas: 'signs' })), /needs exactly one of material .* or atlas/);
  assert.match(problems(withPart(SHOP_SIGN, 0, { radius: 1 })), /"radius" is not a field of a box part/);
  assert.match(problems(withPart(SHOP_SIGN, 1, { id: 'bracket' })), /parts\[1\]\.id "bracket" is used by more than one part/);
  assert.match(problems(withPart(SHOP_SIGN, 0, { shape: 'sphere' })), /shape must be one of box\|cylinder/);
  assert.match(problems(withPart(SHOP_SIGN, 0, { tint: 'red' })), /tint must be "#rrggbb"/);
  assert.match(problems(withPart(SHOP_SIGN, 0, { at: [0, 20, 0] })), /at \[0,20,0\] is out of range/);
  assert.match(problems(withPart(BRAZIER, 0, { radius: undefined })), /a cylinder part needs "radius"/);
  assert.match(problems(withPart(BRAZIER, 2, { emitter: 'fog' })), /emitter must be one of smoke\|steam\|sparks/);
  assert.match(problems(withPart(BRAZIER, 2, { material: 'iron' })), /a emitter part has no material or atlas/);
  assert.match(problems(withPart(BRAZIER, 3, { color: undefined })), /a light part needs "color"/);
  assert.match(problems(withPart(LAUNDRY_LINE, 0, { sag: 3 })), /sag 3 is out of range 0\.\.2/);
  assert.match(problems(withPart(LAUNDRY_LINE, 1, { spacing: [0.9, 0.5] })), /spacing must be \[min, max\] with min <= max/);
  assert.match(problems({ ...SHOP_SIGN, parts: [{ id: 'rope', shape: 'catenary', material: 'timber', sag: 0.2, thickness: 0.03 }], animation: [] }), /a catenary part only works in a span placement \(this definition is wall\)/);
  assert.match(problems(withPart(BRAZIER, 1, { normal: 'out' })), /"normal" is not a field of a cross-card part/);
  assert.match(problems({ ...BUOY, parts: [{ id: 'd', shape: 'decal', material: 'ornament', size: [0.5, 0.5], normal: 'out' }], animation: [] }), /normal "out" \(the wall normal\) needs a wall placement/);
  assert.match(problems({ ...SHOP_SIGN, parts: [{ id: 'sparks', shape: 'emitter', emitter: 'smoke', rate: 1 }], animation: [] }), /needs at least one geometry part/);
  // animation: targets, fields per motion, one motion per part
  assert.match(problems({ ...SHOP_SIGN, animation: [{ part: 'sign', motion: 'sway', amplitude: 0.1, frequency: 0.4 }] }), /animation\[0\]\.part "sign" is not a part of this definition \(parts: bracket, board\)/);
  assert.match(problems({ ...SHOP_SIGN, animation: [{ part: 'board', motion: 'spin', frequency: 1 }] }), /motion must be one of sway\|flutter\|rotate\|bob\|flipbook/);
  assert.match(problems({ ...SHOP_SIGN, animation: [{ part: 'board', motion: 'sway', frequency: 0.4 }] }), /animation\[0\] \(board sway\) needs "amplitude"/);
  assert.match(problems({ ...SHOP_SIGN, animation: [{ part: 'board', motion: 'sway', amplitude: 0.9, frequency: 0.4 }] }), /amplitude 0\.9 is out of range 0\.005\.\.0\.5/);
  assert.match(problems({ ...SHOP_SIGN, animation: [{ part: 'board', motion: 'rotate', frequency: 0.4, amplitude: 0.1 }] }), /"amplitude" is not a field of rotate/);
  assert.match(problems({ ...SHOP_SIGN, animation: [{ part: 'board', motion: 'sway', amplitude: 0.1, frequency: 0.4, axis: 'y' }] }), /axis must be horizontal/);
  assert.match(problems({ ...SHOP_SIGN, animation: [{ part: 'board', motion: 'sway', amplitude: 0.1, frequency: 0.4 }, { part: 'board', motion: 'bob', amplitude: 0.1, frequency: 0.4 }] }), /part board already has a motion/);
  assert.match(problems({ ...SHOP_SIGN, animation: [{ part: 'board', motion: 'flipbook', frames: 4, fps: 8 }] }), /a flipbook needs a frame-strip texture/);
  assert.match(problems({ ...BRAZIER, animation: [{ part: 'sparks', motion: 'bob', amplitude: 0.1, frequency: 1 }] }), /a emitter part has no geometry to move/);
  // styles: coverage of the ready styles, references
  assert.match(problems({ ...SHOP_SIGN, styles: { iberian: {} } }), /styles must cover every ready style: no entry for "arabian"/);
  assert.match(problems({ ...SHOP_SIGN, styles: { iberian: {}, arabian: {}, atlantis: {} } }), /styles\.atlantis: "atlantis" is not a style/);
  assert.match(problems({ ...SHOP_SIGN, styles: { iberian: {}, arabian: { tints: { flag: ['#ffffff'] } } } }), /styles\.arabian\.tints\.flag: no part "flag"/);
  assert.match(problems({ ...SHOP_SIGN, styles: { iberian: {}, arabian: { parts: { board: { size: [0.6] } } } } }), /styles\.arabian\.parts\.board.*size must be \[w, h\]/);
  assert.match(problems({ ...SHOP_SIGN, styles: { iberian: {}, arabian: { occluderHeight: 3 } } }), /the prop is not an occluder/);
  assert.match(problems({ ...SHOP_SIGN, styles: 'some' }), /styles must be "any"/);
  // params
  assert.match(problems({ ...CRANE, params: [{ id: 'x', label: 'x', type: 'int', min: 0, max: 3, default: 0, write: 'always' }] }), /params\[0\]\.id "x" is reserved/);
  assert.match(problems({ ...CRANE, params: [{ id: 'load', label: '吊货', type: 'enum', values: ['a', 'b'], default: 'c', write: 'always' }] }), /params\[0\]\.default must be one of its values/);
  assert.match(problems({ ...CRANE, params: [{ id: 'n', label: 'n', type: 'int', min: 0, max: 3, default: 5, write: 'always' }] }), /params\[0\]\.default 5 must be an integer within 0\.\.3/);
});

test('code-core definition files: one per core type, agreeing with the core, byte-stable', () => {
  const files = readdirSync(PROPS).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
  for (const p of PROP_TYPES) assert.ok(files.includes(p.id), `src/content/props/${p.id}.json`);
  for (const id of PROP_TYPES.map((p) => p.id)) {
    const text = readFileSync(`${PROPS}${id}.json`, 'utf8');
    const d = parsePropDef(text);
    assert.equal(formatPropDef(d), text, id);
    assert.equal(d.builder, `code:${id}`);
    const info = defToInfo(d);
    const core = propInfo(id);
    for (const k of ['footprint', 'surface', 'blocks', 'occluderHeight', 'category', 'glyph', 'label'] as const) assert.deepEqual(info[k], core[k], `${id}.${k}`);
    assert.deepEqual(info.occluderByStyle, core.occluderByStyle, `${id} per-style occluder`);
  }
  // a disagreeing core file is rejected, naming the field
  const wall = JSON.parse(readFileSync(`${PROPS}wall.json`, 'utf8'));
  assert.match(problems({ ...wall, traits: { ...wall.traits, blocks: false } }), /traits must match the code core/);
  assert.match(problems({ ...wall, styles: { iberian: {}, arabian: {} } }), /per-style occluderHeight must match the code core/);
  const crate = JSON.parse(readFileSync(`${PROPS}crate.json`, 'utf8'));
  assert.match(problems({ ...crate, params: [] }), /params must match the code core/);
  assert.match(problems({ ...crate, parts: [{ id: 'b', shape: 'box', material: 'crate', size: [1, 1, 1] }] }), /a code builder \(code:crate\) has no parts/);
});

test('vocabulary matches the code it describes: MAT_DEFS, kit motions and emitters', () => {
  const mats = readFileSync(fileURLToPath(new URL('../src/port/build/materials.ts', import.meta.url)), 'utf8');
  const body = mats.slice(mats.indexOf('export const MAT_DEFS'), mats.indexOf('});', mats.indexOf('export const MAT_DEFS')));
  const keys = [...body.matchAll(/^\s+(\w+): \{/gm)].map((m) => m[1]);
  assert.deepEqual([...PROP_MATERIALS], keys);
  const kit = readFileSync(fileURLToPath(new URL('../src/port/kit.ts', import.meta.url)), 'utf8');
  const codes = /ANIM_CODE = \{([^}]*)\}/.exec(kit)?.[1] ?? '';
  assert.deepEqual(PROP_MOTIONS.map((m) => m.id), [...codes.matchAll(/(\w+):/g)].map((m) => m[1]));
  const em = /kind: ('[^;]+');/.exec(kit.slice(kit.indexOf('export interface Emitter')))?.[1] ?? '';
  assert.deepEqual(EMITTER_KINDS.map((e) => e.id), [...em.matchAll(/'(\w+)'/g)].map((m) => m[1]));
});

test('ops: atomic batches, each step validated; create / duplicate', () => {
  const d = validatePropDef(SHOP_SIGN);
  // a valid batch
  const e = applyPropDefOps(d, [
    { op: 'updatePropDef', patch: { label: '酒馆招牌', notes: '酒馆门口' } },
    { op: 'addPart', part: { id: 'chain', shape: 'box', material: 'iron', at: [0, -0.1, 0.5], size: [0.02, 0.2, 0.02] }, index: 1 },
    { op: 'updatePart', id: 'board', patch: { size: [0.7, 0.5], tint: '#ffe0b0' } },
    { op: 'setAnimation', part: 'chain', animation: { motion: 'sway', amplitude: 0.05, frequency: 0.4 } },
    { op: 'setStyleOverride', style: 'arabian', override: { tints: { board: ['#3f5f7a'] }, parts: { board: { size: [0.5, 0.7] } } } },
  ]);
  assert.deepEqual(e.parts.map((q) => q.id), ['bracket', 'chain', 'board']);
  assert.equal(e.label, '酒馆招牌');
  assert.deepEqual(e.parts[2].size, [0.7, 0.5]);
  assert.equal(e.animation.length, 2);
  assert.equal(d.label, '店招', 'the input is not mutated');
  // atomic: the 2nd op fails -> nothing of the batch applies, the error names op[1]
  assert.throws(
    () => applyPropDefOps(d, [{ op: 'updatePropDef', patch: { label: 'x' } }, { op: 'updatePart', id: 'board', patch: { size: [99, 1] } }]),
    (err: unknown) => err instanceof PropDefOpError && err.opIndex === 1 && /size \[99,1\] is out of range/.test(err.message),
  );
  assert.throws(() => removePart(d, 'board'), /part "board" is still used by animation\[0\], styles\.arabian/);
  const noAnim = setAnimation(setStyleOverride(d, 'arabian', {}), 'board', null);
  assert.deepEqual(removePart(noAnim, 'board').parts.map((q) => q.id), ['bracket']);
  assert.throws(() => updatePropDef(d, { id: 'x' } as never), /"id" cannot be patched/);
  assert.throws(() => updatePart(d, 'board', { shape: 'box' }), /id \/ shape cannot change/);
  assert.throws(() => updatePart(d, 'nope', {}), /no part "nope" \(parts: bracket, board\)/);
  assert.throws(() => addPart(d, { id: 'x', shape: 'card', material: 'iron' } as never), /a card part needs "size"/);
  assert.throws(() => setStyleOverride(d, 'arabian', null), /no entry for "arabian"/);
  assert.equal(setStyleOverride(d, 'any', null).styles, 'any');
  assert.throws(() => applyPropDefOps(d, [{ op: 'explode' } as never]), /unknown op "explode"/);
  // create: skeletons for each placement are valid; from a template; duplicate
  for (const placement of [{ kind: 'cell' }, { kind: 'rect', w: 3, d: 2 }, { kind: 'free-water' }, { kind: 'wall' }, { kind: 'roof' }, { kind: 'span', minLength: 1, maxLength: 4, anchors: ['pole'] }] as const) {
    const c = createPropDef({ id: 'new-prop', label: '新道具', placement: placement as PropDef['placement'] });
    assert.equal(c.placement.kind, placement.kind);
    assert.equal(formatPropDef(parsePropDef(formatPropDef(c))), formatPropDef(c));
  }
  const t = createPropDef({ id: 'awning-line', label: '彩旗串', fromTemplate: validatePropDef(LAUNDRY_LINE), category: 'motion' });
  assert.deepEqual([t.id, t.label, t.parts.length, t.styles === 'any'], ['awning-line', '彩旗串', 2, false]);
  assert.equal(duplicatePropDef(d, 'shop-sign-2').id, 'shop-sign-2');
  const core = parsePropDef(readFileSync(`${PROPS}crate.json`, 'utf8'));
  assert.throws(() => duplicatePropDef(core, 'crate-2'), /uses the code builder code:crate/);
  assert.throws(() => createPropDef({ id: 'crate', label: 'x' }), PropDefError);
});

test('merged registry: code core + definition files; replace, query, traits', () => {
  assert.equal(isPropType('laundry-line'), false);
  assert.throws(() => propTraits('laundry-line'), /unknown prop type "laundry-line"/);
  const defs = ALL_TEST_DEFS.map((r) => validatePropDef(r));
  const core = parsePropDef(readFileSync(`${PROPS}wall.json`, 'utf8'));
  setPropDefs([...defs, core]);
  try {
    const all = propTypes();
    assert.deepEqual(all.slice(0, PROP_TYPES.length).map((p) => p.id), PROP_TYPES.map((p) => p.id), 'the core first, in registry order');
    assert.deepEqual(all.slice(PROP_TYPES.length).map((p) => p.id), ['banner', 'brazier', 'buoy', 'laundry-line', 'shop-sign', 'treadwheel-crane']);
    assert.equal(propInfo('wall').source, 'code');
    assert.deepEqual(propTraits('laundry-line'), propInfo('laundry-line'));
    const l = propInfo('laundry-line');
    assert.deepEqual([l.footprint, l.placement, l.glyph, l.spanLength, l.spanAnchors, l.rotatable, l.source], ['span', 'span', '/', [2, 7], ['wall', 'pole'], false, 'file']);
    const c = propInfo('treadwheel-crane');
    assert.deepEqual([c.footprint, c.size, c.rotatable, c.glyph, c.blocks, c.occluderHeight], ['rect', [2, 1], true, '!', true, 4]);
    assert.deepEqual([propInfo('buoy').footprint, propInfo('banner').footprint, propInfo('shop-sign').footprint, propInfo('brazier').glyph], ['free', 'roof', 'wall', '*']);
    assert.equal(propDef('laundry-line')?.parts.length, 2);
    // replaced as a whole
    setPropDefs([validatePropDef(BUOY)]);
    assert.equal(isPropType('laundry-line'), false);
    assert.equal(isPropType('buoy'), true);
  } finally {
    setPropDefs([]);
  }
  assert.equal(propTypes().length, PROP_TYPES.length);
});
