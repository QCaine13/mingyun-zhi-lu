// Prop schema round two: part orientation (pitch / roll), atlas rules, anchors on fortification
// props, `absent` styles enforced at placement, showAt notices, and the portsBrokenByDef fix.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { formatPort, parsePort } from '../src/port/format.ts';
import { checkLayout, spanEndPoint, type PortLayout } from '../src/port/layout.ts';
import { applyOps, createPort, type PortOp } from '../src/port/ops.ts';
import { renderTextMap } from '../src/port/textmap.ts';
import { formatPropDef, parsePropDef } from '../src/props/format.ts';
import { partAxes, partBounds } from '../src/props/orient.ts';
import { resolvePlacement } from '../src/props/placement.ts';
import { setPropDefs } from '../src/props/registry.ts';
import { checkPropDef, validatePropDef } from '../src/props/validate.ts';
import { portsBrokenByDef } from '../tools/contentFiles.ts';
import { checkProp } from '../tools/prop-check/check.ts';
import { BUOY, LAUNDRY_LINE, SHOP_SIGN } from './fixtures/prop-defs.ts';

const problems = (raw: unknown) => checkPropDef(raw).problems.join('\n');
const close = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9);
const JIB = { ...BUOY, id: 'jib-test', placement: { kind: 'cell' }, traits: { surface: 'land', blocks: true, occluderHeight: null }, animation: [], parts: [{ id: 'jib', shape: 'box', material: 'timber', at: [0, 3, 0], pitch: 30, size: [0.14, 0.14, 1.6] }] };

test('orientation: pitch / roll on the shapes that take them; axes and bounds; byte-stable', () => {
  const d = validatePropDef(JIB);
  assert.equal(d.parts[0].pitch, 30);
  const text = formatPropDef(d);
  assert.match(text, /\{ "id": "jib", "shape": "box", "material": "timber", "at": \[0, 3, 0\], "pitch": 30, "size": \[0\.14, 0\.14, 1\.6\] \}/);
  assert.equal(formatPropDef(parsePropDef(text)), text);
  assert.match(problems({ ...JIB, parts: [{ ...JIB.parts[0], pitch: 120 }] }), /parts\[0\] \(jib\)\.pitch 120 is out of range -90\.\.90/);
  assert.match(problems({ ...JIB, parts: [{ id: 'd', shape: 'decal', material: 'ornament', size: [0.5, 0.5], roll: 10 }] }), /"roll" is not a field of a decal part/);
  assert.equal(problems({ ...JIB, parts: [{ id: 'drum', shape: 'cylinder', material: 'timber', radius: 1, height: 0.4, roll: 90 }] }), '');
  // axes: yaw then pitch about the new right, then roll about the new out
  const a = partAxes(0, 90, 0);
  assert.ok(close(a.out, [0, 1, 0]) && close(a.up, [0, 0, -1]) && close(a.right, [1, 0, 0]));
  const r = partAxes(90, 0, 90);
  assert.ok(close(r.right, [0, -1, 0]) && close(r.out, [1, 0, 0]));
  assert.ok(close(r.up, [0, 0, -1]), JSON.stringify(r));
  // the jib rises toward out: its far end is 1.6 * sin 30 = 0.8 higher
  const b = partBounds(d.parts[0]);
  // pivot = its bottom centre: the out end rises 0.8 * sin 30, the top edge adds 0.14 * cos 30
  assert.ok(b && Math.abs(b.max[1] - (3 + 0.4 + 0.14 * Math.cos(Math.PI / 6))) < 1e-9 && Math.abs(b.min[1] - 2.6) < 1e-9 && Math.abs(b.max[2] - 0.8 * Math.cos(Math.PI / 6)) < 1e-9, JSON.stringify(b));
  // the 24 repo definitions keep their text (no orientation defaults written)
});

test('atlas rules: regions exist, cards are their cell, no height on atlas cards-along, no atlas flipbook, one cell parameter', () => {
  const sign = SHOP_SIGN as Record<string, unknown>;
  const card = (o: object) => ({ ...sign, parts: [{ id: 'board', shape: 'card', atlas: 'shop-signs', ...o }], animation: [] });
  assert.equal(problems(card({ size: [0.875, 0.625] })), '');
  assert.equal(problems(card({})), '', 'size may be omitted: the cell');
  assert.match(problems(card({ size: [0.6, 0.5] })), /parts\[0\] \(board\)\.size \[0\.6,0\.5\] must equal its atlas cell shop-signs: \[0\.875, 0\.625\]/);
  assert.match(problems(card({ atlas: 'signz' })), /atlas "signz" is not a region of the prop atlas/);
  assert.match(problems({ ...card({}), animation: [{ part: 'board', motion: 'flipbook', frames: 4, fps: 8 }] }), /a flipbook cannot step atlas cells/);
  const line = LAUNDRY_LINE as Record<string, unknown>;
  const along = (o: object) => ({ ...line, parts: [(line.parts as object[])[0], { id: 'cloth', shape: 'cards-along', atlas: 'laundry', spacing: [0.75, 1.1], ...o }], styles: 'any' });
  assert.equal(problems(along({})), '');
  assert.match(problems(along({ height: [0.6, 0.9] })), /height is not allowed on an atlas part: each card is its atlas cell, 0\.625 x 0\.875/);
  const icon = (values: string[]) => ({ id: 'icon', label: '图案', type: 'enum', values, default: values[0], write: 'always' });
  assert.equal(problems({ ...card({}), params: [icon(['a', 'b', 'c'])] }), '');
  assert.match(problems({ ...card({}), params: [icon(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'])] }), /params icon picks among 9 cells, but atlas shop-signs of part board has 8/);
  assert.match(problems({ ...card({}), params: [icon(['a', 'b']), { id: 'variant', label: 'v', type: 'int', min: 0, max: 1, default: 0, write: 'always' }] }), /give at most one of icon \/ variant/);
});

test('showAt: valid, but a notice (never an error) in validation and check_prop', () => {
  const r = checkPropDef(LAUNDRY_LINE);
  assert.deepEqual(r.problems, []);
  assert.match(r.notices[0], /showAt \[dawn, day, dusk\] is not implemented by the part builder yet/);
  const dir = mkdtempSync(join(tmpdir(), 'schema2-'));
  try {
    writeFileSync(join(dir, 'laundry-line.json'), formatPropDef(validatePropDef(LAUNDRY_LINE)));
    const c = checkProp('laundry-line', { propsDir: dir, portsDir: dir });
    const n = c.steps.find((s) => s.name === 'notice');
    assert.equal(n?.status, 'note');
    assert.ok(!c.steps.some((s) => s.status === 'fail' && s.name === 'notice'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** the registry these tests place from (checkProp above re-syncs it from its own directory) */
const useDefs = () => setPropDefs([validatePropDef(SHOP_SIGN), validatePropDef(LAUNDRY_LINE), validatePropDef({ ...SHOP_SIGN, id: 'palm-mat', styles: { iberian: {}, arabian: { absent: true }, swahili: {}, indian: {}, sahel: {}, chinese: {}, english: {}, northern: {}, italian: {}, ottoman: {}, japanese: {}, french: {}, korean: {}, ryukyuan: {}, malay: {}, newworld: {} } })]);

/** 20x16 grass; an east-west curtain wall on row 6 (x 4..11) with a gate at 8,6; spawn 15.5,12.5 */
const walled = (ops: PortOp[] = [], style: 'iberian' | 'arabian' = 'iberian') => {
  useDefs();
  const wall: PortOp[] = [];
  for (let x = 4; x <= 11; x++) wall.push({ op: 'addProp', prop: { type: x === 8 ? 'gate' : 'wall', x, z: 6 } });
  return applyOps(createPort({ name: 'w', width: 20, depth: 16, style }), [{ op: 'setSpawn', x: 15.5, z: 12.5 }, ...wall, ...ops]);
};

test('anchors on fortification props: {at} gives the piece an id, faces, heights, covering, cascade, rename, text map', () => {
  const notes: string[] = [];
  const L = applyOps(walled(), [{ op: 'addProp', prop: { type: 'shop-sign', attach: { at: [8, 6], side: 'south', t: 0.1, h: 2.6 } } as never }], notes);
  const gate = L.props.find((p) => p.type === 'gate');
  assert.equal(gate?.id, 'gate-1');
  assert.deepEqual(L.props.at(-1)?.attach, { prop: 'gate-1', side: 'south', t: 0.1, h: 2.6 });
  assert.match(notes[0], /gave the gate at 8,6 the id gate-1/);
  const text = formatPort(L);
  assert.match(text, /\{ "id": "gate-1", "type": "gate", "x": 8, "z": 6 \}/);
  assert.match(text, /"attach": \{ "prop": "gate-1", "side": "south", "t": 0\.1, "h": 2\.6 \}/);
  assert.equal(formatPort(parsePort(text)), text);
  // the anchor resolves on the gate's south face (half 0.6) at its ground (level 2 = 0.5)
  const at = spanEndPoint(L, { prop: 'gate-1', side: 'south', t: 0.1, h: 2.6 });
  assert.ok(at && close([at.x, at.y, at.z], [8.5 - 0.6 + 0.12, 3.1, 7.1]), JSON.stringify(at));
  assert.deepEqual(resolvePlacement(L, L.props.at(-1)!).out, [0, 0, 1]);
  const raw = JSON.parse(text);
  const P = (attach: object) => checkLayout({ ...raw, props: [...raw.props.slice(0, -1), { type: 'shop-sign', attach }] }).problems.join('\n');
  assert.match(P({ prop: 'gate-1', side: 'east', t: 0.5, h: 2 }), /the east face of gate gate-1 is covered by the wall at 9,6/);
  assert.match(P({ prop: 'gate-1', side: 'south', t: 0.5, h: 9 }), /attach\.h 9 is above the top of the south face of gate gate-1 \(height 4\.65\)/);
  assert.match(P({ prop: 'gate-9', side: 'south', t: 0.5, h: 2 }), /attach refers to prop "gate-9", which does not exist/);
  assert.match(P({ prop: 'gate-1', building: 'x', side: 'south', t: 0.5, h: 2 }), /gives both building and prop/);
  const withLamp = applyOps(L, [{ op: 'addProp', prop: { type: 'lantern', x: 2, z: 2, id: 'lamp' } }]);
  assert.match(checkLayout({ ...JSON.parse(formatPort(withLamp)), props: [...JSON.parse(formatPort(withLamp)).props, { type: 'shop-sign', attach: { prop: 'lamp', side: 'south', t: 0.5, h: 1 } }] }).problems.join('\n'), /attach\.prop "lamp" is a lantern, which has no faces to hang on \(types with faces: wall, tower, gate\)/);
  assert.throws(() => applyOps(L, [{ op: 'addProp', prop: { type: 'shop-sign', attach: { at: [2, 2], side: 'south', t: 0.5, h: 1 } } as never }]), /anchor at 2,2: no prop stands there/);
  // a span from a wall piece to a pole
  const S = applyOps(L, [{ op: 'addProp', prop: { type: 'laundry-line', span: [{ at: [5, 6], side: 'south', t: 0.5, h: 2.5 }, { x: 5, z: 10, h: 2 }] } as never }]);
  assert.deepEqual(S.props.at(-1)?.span?.[0], { prop: 'wall-1', side: 'south', t: 0.5, h: 2.5 });
  // text map lists them by prop
  assert.match(renderTextMap(S, { layer: 'objects' }), /shop-sign-1 shop-sign on prop gate-1 south t=0\.1 h=2\.6/);
  // cascade: removing (by cell) or erasing the piece removes what hangs on it; renaming keeps it
  const R: string[] = [];
  assert.equal(applyOps(S, [{ op: 'removeProp', at: { x: 8, z: 6 } }], R).props.some((p) => p.type === 'shop-sign'), false);
  assert.match(R[0], /also removed 1 prop\(s\) hung on gate-1: shop-sign-1 \(shop-sign\)/);
  const E: string[] = [];
  assert.equal(applyOps(S, [{ op: 'erase', rect: { x: 5, z: 6, w: 1, d: 1 } }], E).props.some((p) => p.type === 'laundry-line'), false);
  assert.match(E[0], /hung on wall-1: laundry-line-1/);
  const N: string[] = [];
  const M = applyOps(S, [{ op: 'updateProp', id: 'gate-1', patch: { id: 'porta-do-mar' } }], N);
  assert.equal((M.props.find((p) => p.type === 'shop-sign')?.attach as { prop?: string }).prop, 'porta-do-mar');
  assert.match(N[0], /renamed prop gate-1 -> porta-do-mar: 1 prop anchor\(s\) follow it/);
});

test('absent styles are refused at placement', () => {
  const sign = { type: 'palm-mat', attach: { at: [8, 6], side: 'south', t: 0.5, h: 2 } } as never;
  assert.ok(applyOps(walled(), [{ op: 'addProp', prop: sign }]).props.some((p) => p.type === 'palm-mat'));
  assert.throws(() => applyOps(walled([], 'arabian'), [{ op: 'addProp', prop: sign }]), /props\[8\] \(palm-mat\) is absent in style arabian: its definition says styles\.arabian\.absent/);
});

test('portsBrokenByDef: problems that only list the registered types are not new', () => {
  const dir = mkdtempSync(join(tmpdir(), 'schema2-ports-'));
  try {
    const L: PortLayout = applyOps(walled(), [{ op: 'addProp', prop: { type: 'shop-sign', attach: { at: [8, 6], side: 'south', t: 0.5, h: 2 } } as never }]);
    const raw = JSON.parse(formatPort(L));
    // the port also uses a type the (partial) registry does not know: an old problem
    raw.props.push({ type: 'not-loaded-yet', x: 1, z: 1 });
    writeFileSync(join(dir, 'p.json'), JSON.stringify(raw));
    assert.deepEqual(portsBrokenByDef(validatePropDef(SHOP_SIGN), dir), []);
    assert.match(portsBrokenByDef(validatePropDef({ ...SHOP_SIGN, placement: { kind: 'roof' } }), dir).join('\n'), /port p would stop validating: .*side must be "roof"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
