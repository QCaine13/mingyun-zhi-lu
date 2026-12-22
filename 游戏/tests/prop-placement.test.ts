// Prop placement in the port format (format 3, phase P2): rect / wall / roof / span / free-water
// placements, their validation, the ops (addProp ids, address by id or any occupied cell,
// removeBuilding / erase cascade, renames, resize), and every place that used to assume "one prop
// per cell": walk map, occupancy, blockedWhy, occluder field, corridors, text map, preview.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeLayout, occluderField } from '../src/port/analyze.ts';
import { formatPort, parsePort } from '../src/port/format.ts';
import { anchorPoint, buildingBase, checkLayout, validateLayout, type PortLayout, type PropInput, type SpanAnchor } from '../src/port/layout.ts';
import { applyOps, createPort, occupancy, type PortOp } from '../src/port/ops.ts';
import { renderTextMap } from '../src/port/textmap.ts';
import { makeWalkMap } from '../src/port/walk.ts';
import { resolvePlacement } from '../src/props/placement.ts';
import { setPropDefs } from '../src/props/registry.ts';
import { validatePropDef } from '../src/props/validate.ts';
import { renderPreview } from '../tools/port-mcp/preview.ts';
import { ALL_TEST_DEFS } from './fixtures/prop-defs.ts';

setPropDefs(ALL_TEST_DEFS.map((d) => validatePropDef(d)));

/**
 * 20x16 grass (level 2), water rows 14-15. h1 4x3 at 4,4 (2 floors: wall 4.8) and h2 4x3 at 4,10
 * facing each other across rows 7-9; spawn 15.5,8.5.
 */
const base = (ops: PortOp[] = []) =>
  applyOps(createPort({ name: 'p2', width: 20, depth: 16 }), [
    { op: 'paint', rect: { x: 0, z: 14, w: 20, d: 2 }, ground: 'water', level: 0 },
    { op: 'setSpawn', x: 15.5, z: 8.5 },
    { op: 'addBuilding', building: { id: 'h1', x: 4, z: 4, w: 4, d: 3, floors: 2, roof: 'gable', wall: 'plaster' } },
    { op: 'addBuilding', building: { id: 'h2', x: 4, z: 10, w: 4, d: 3, floors: 2, roof: 'gable', wall: 'plaster' } },
    ...ops,
  ]);
const raw = (L: PortLayout) => JSON.parse(formatPort(L));
const problems = (L: PortLayout, props: unknown[]) => checkLayout({ ...raw(L), props }).problems.join('\n');
const SPAN: [SpanAnchor, SpanAnchor] = [{ building: 'h1', side: 'south', t: 0.5, h: 3 }, { building: 'h2', side: 'north', t: 0.5, h: 3 }];
const LINE: PropInput & { span: [SpanAnchor, SpanAnchor] } = { type: 'laundry-line', span: SPAN };

test('wall / roof / span / rect / free-water props validate, format byte-stably and resolve to world points', () => {
  const L = base([
    { op: 'addProp', prop: { type: 'shop-sign', attach: { building: 'h1', side: 'east', t: 0.5, h: 2.2 } } },
    { op: 'addProp', prop: { type: 'banner', attach: { building: 'h1', side: 'roof', t: 0.25, h: 6 } } },
    { op: 'addProp', prop: LINE },
    { op: 'addProp', prop: { type: 'treadwheel-crane', x: 12, z: 3, rot: 90, load: 'net' } },
    { op: 'addProp', prop: { type: 'buoy', x: 10.5, z: 14.5 } },
    { op: 'addProp', prop: { type: 'brazier', x: 10, z: 8 } },
  ]);
  // addProp gives wall / roof / span props an id; their x, z derive from the anchor and are not written
  assert.deepEqual(L.props.map((p) => p.id ?? '-'), ['shop-sign-1', 'banner-1', 'laundry-line-1', '-', '-', '-']);
  const text = formatPort(L);
  assert.equal(formatPort(parsePort(text)), text);
  assert.match(text, /\{ "id": "shop-sign-1", "type": "shop-sign", "attach": \{ "building": "h1", "side": "east", "t": 0\.5, "h": 2\.2 \} \}/);
  assert.match(text, /\{ "id": "laundry-line-1", "type": "laundry-line", "span": \[\{ "building": "h1", "side": "south", "t": 0\.5, "h": 3 \}, \{ "building": "h2", "side": "north", "t": 0\.5, "h": 3 \}\] \}/);
  assert.match(text, /\{ "type": "treadwheel-crane", "x": 12, "z": 3, "load": "net", "rot": 90 \}/);
  assert.match(text, /\{ "type": "brazier", "x": 10, "z": 8 \}/);
  assert.deepEqual([L.props[0].x, L.props[0].z], [8, 5], 'east wall of h1 at t 0.5: the cell in front of it');
  // anchor geometry: h1 stands on level 2 (0.5 units)
  const h1 = L.buildings[0];
  assert.equal(buildingBase(L, h1), 0.5);
  assert.deepEqual(anchorPoint(h1, { side: 'south', t: 0.25, h: 1 }, 0.5), { x: 5, y: 1.5, z: 7, nx: 0, nz: 1, cell: [5, 7] });
  const sign = resolvePlacement(L, L.props[0]);
  assert.deepEqual([sign.kind, sign.origin, sign.out, sign.right], ['wall', [8, 2.7, 5.5], [1, 0, 0], [0, 0, -1]]);
  const line = resolvePlacement(L, L.props[2]);
  assert.deepEqual([line.origin, line.out, line.ends?.[1].z], [[6, 3.5, 7], [0, 0, 1], 10]);
  const crane = resolvePlacement(L, L.props[3]);
  assert.deepEqual([crane.footprint, crane.origin], [{ x: 12, z: 3, w: 1, d: 2 }, [12.5, 0.5, 4]], 'rot 90 swaps the 2x1 footprint');
});

test('placement rules: the kind <-> fields matrix, anchors, lengths, footprints', () => {
  const L = base();
  const P = (o: object) => problems(L, [o]);
  // fields per kind
  assert.match(P({ type: 'shop-sign', x: 8, z: 5, attach: { building: 'h1', side: 'east', t: 0.5, h: 2 } }), /props\[0\] \(shop-sign\) is a wall prop: omit x and z/);
  assert.match(P({ type: 'shop-sign' }), /props\[0\] \(shop-sign\) needs attach: \{building, side, t, h\}/);
  assert.match(P({ type: 'shop-sign', span: LINE.span }), /is a wall prop: give attach \{building, side, t, h\}, not span/);
  assert.match(P({ type: 'laundry-line', attach: { building: 'h1', side: 'south', t: 0.5, h: 2 } }), /is a span prop: give span \[anchor, anchor\], not attach/);
  assert.match(P({ type: 'brazier', x: 10, z: 8, attach: { building: 'h1', side: 'south', t: 0.5, h: 2 } }), /props\[0\] \(brazier\) is a cell prop: attach and span are only for wall, roof and span props/);
  assert.match(P({ type: 'buoy', x: 10.5, z: 14.5, rot: 90 }), /props\[0\]\.rot: buoy cannot be rotated/);
  assert.match(P({ type: 'treadwheel-crane', x: 12, z: 3, load: 'gold' }), /props\[0\]\.load must be one of none\|net\|barrel/);
  assert.match(P({ type: 'treadwheel-crane', x: 12, z: 3, sag: 1 }), /"sag" is not a field of treadwheel-crane \(its parameters: load\)/);
  assert.match(P({ type: 'lantern', x: 10, z: 8, stack: 2 }), /"stack" is not a field of lantern \(its parameters: none\)/);
  assert.match(P({ type: 'dragon', x: 1, z: 1 }), /props\[0\]\.type must be one of lantern\|crate/);
  // wall anchors
  assert.match(P({ type: 'shop-sign', attach: { building: 'church', side: 'east', t: 0.5, h: 2 } }), /props\[0\]\.attach refers to building "church", which does not exist/);
  assert.match(P({ type: 'shop-sign', attach: { building: 'h1', side: 'roof', t: 0.5, h: 5 } }), /attach\.side must be a wall \(north\|south\|east\|west\), not "roof", for shop-sign/);
  assert.match(P({ type: 'shop-sign', attach: { building: 'h1', side: 'top', t: 0.5, h: 2 } }), /attach\.side must be one of north\|south\|east\|west\|roof/);
  assert.match(P({ type: 'shop-sign', attach: { building: 'h1', side: 'east', t: 1.5, h: 2 } }), /attach\.t must be <= 1/);
  assert.match(P({ type: 'shop-sign', attach: { building: 'h1', side: 'east', t: 0.5, h: 5 } }), /attach\.h 5 is above the top of the east wall of h1 \(wall height 4\.8\)/);
  assert.match(P({ type: 'banner', attach: { building: 'h1', side: 'south', t: 0.5, h: 5 } }), /attach\.side must be "roof" for a roof prop \(banner\)/);
  assert.match(P({ type: 'banner', attach: { building: 'h1', side: 'roof', t: 0.5, h: 2 } }), /attach\.h 2 must be on the roof of h1: 4\.8\.\.12\.8/);
  // a wall covered by an abutting building has no face to hang on
  const A = applyOps(L, [{ op: 'addBuilding', building: { id: 'h3', x: 8, z: 4, w: 2, d: 3, floors: 1, roof: 'flat', wall: 'plaster' } }]);
  assert.match(problems(A, [{ type: 'shop-sign', attach: { building: 'h1', side: 'east', t: 0.5, h: 2 } }]), /attach: the east wall of h1 at t=0\.5 is covered by building h3 \(no free face to hang on\)/);
  // spans: length range, facing, pole rules, anchor kinds
  assert.match(P({ ...LINE, span: [LINE.span[0], { building: 'h2', side: 'north', t: 0.5, h: 3 }].map((e, i) => (i ? { ...e, building: 'h1', side: 'east' } : e)) }), /span\[\d\] leaves the .* wall of h1 backwards or sideways/);
  assert.match(P({ type: 'laundry-line', span: [{ building: 'h1', side: 'south', t: 0.5, h: 3 }, { x: 6, z: 8, h: 2 }] }), /props\[0\] \(laundry-line\) spans 1\.581 units between its anchors; its definition allows 2\.\.7/);
  assert.match(P({ type: 'laundry-line', span: [{ building: 'h1', side: 'south', t: 0.5, h: 3 }, { x: 18, z: 13, h: 2 }] }), /spans 14\.089 units between its anchors; its definition allows 2\.\.7/);
  assert.match(P({ type: 'laundry-line', span: [{ building: 'h1', side: 'south', t: 0.5, h: 3 }, { x: 5, z: 11, h: 2 }] }), /span\[1\] pole is inside building h2 at 5,11/);
  assert.match(P({ type: 'laundry-line', span: [{ building: 'h1', side: 'south', t: 0.5, h: 3 }, { x: 6, z: 14, h: 2 }] }), /span\[1\] pole is on water at 6,14/);
  assert.match(P({ type: 'laundry-line', span: [{ building: 'h1', side: 'south', t: 0.5, h: 3 }, { x: 6, z: 9, h: 9 }] }), /span\[1\]\.h must be <= 6/);
  assert.match(P({ type: 'laundry-line', span: [LINE.span[0]] }), /props\[0\]\.span must be \[anchor, anchor\]/);
  assert.equal(P({ type: 'laundry-line', span: [{ building: 'h1', side: 'south', t: 0.5, h: 3 }, { x: 6, z: 9, h: 2 }] }), '', 'wall to a pole 2.5 away');
  // rect footprints: inside the grid, on land, not on buildings / stairs / other props
  assert.match(P({ type: 'treadwheel-crane', x: 19, z: 3 }), /props\[0\] \(treadwheel-crane\) is outside the grid at 20,3/);
  assert.match(P({ type: 'treadwheel-crane', x: 7, z: 3, rot: 90 }), /is inside a building \(h1\) at 7,4/);
  assert.match(P({ type: 'treadwheel-crane', x: 10, z: 14 }), /is on water at 10,14 \(2 cells\)/);
  assert.match(problems(L, [{ type: 'crate', x: 13, z: 3 }, { type: 'treadwheel-crane', x: 12, z: 3 }]), /props\[1\] \(treadwheel-crane\) shares cell 13,3 with another prop \(crate\)/);
  // blocked cells reach every rule that asks "is this cell free?": npc, spawn, functional door
  const N = raw(L);
  assert.match(checkLayout({ ...N, props: [{ type: 'treadwheel-crane', x: 14, z: 8 }] }).problems.join('\n'), /spawn must be on a free land cell .* 15,8 holds a prop \(treadwheel-crane\)/);
  assert.match(checkLayout({ ...N, props: [{ type: 'treadwheel-crane', x: 1, z: 1 }], npcs: [{ id: 'npc-1', x: 2, z: 1, facing: 'down', palette: 'teal' }] }).problems.join('\n'), /npcs\[0\] must stand on a free land cell .* 2,1 holds a prop \(treadwheel-crane\)/);
});

test('ops: ids, address by id or any occupied cell, removeBuilding / erase cascade, rename, resize', () => {
  const L = base([{ op: 'addProp', prop: LINE }, { op: 'addProp', prop: { type: 'shop-sign', attach: { building: 'h1', side: 'east', t: 0.5, h: 2 } } }, { op: 'addProp', prop: { type: 'treadwheel-crane', x: 12, z: 3 } }]);
  // rect: addressed by any cell it covers; anchored: by id only
  const U = applyOps(L, [{ op: 'updateProp', at: { x: 13, z: 3 }, patch: { load: 'barrel' } }, { op: 'updateProp', id: 'shop-sign-1', patch: { attach: { building: 'h1', side: 'east', t: 0.2, h: 2 } } }]);
  assert.deepEqual([U.props[2].load, U.props[1].attach?.t], ['barrel', 0.2]);
  assert.throws(() => applyOps(L, [{ op: 'removeProp', at: { x: 8, z: 5 } }]), /no cell prop at 8,5; wall \/ roof \/ span props there \(shop-sign-1\) are addressed by \{id\}/);
  // a type change drops parameters the new type does not declare
  const T = applyOps(L, [{ op: 'addProp', prop: { type: 'crate', x: 2, z: 2, stack: 3 } }, { op: 'updateProp', at: { x: 2, z: 2 }, patch: { type: 'barrel' } }]);
  assert.equal(T.props[3].stack, undefined);
  // removeBuilding cascades to the props hung on it and reports them
  const notes: string[] = [];
  const R = applyOps(L, [{ op: 'removeBuilding', id: 'h1' }], notes);
  assert.deepEqual(R.props.map((p) => p.type), ['treadwheel-crane']);
  assert.deepEqual(notes, ['op[0] removeBuilding: also removed 2 prop(s) hung on h1: laundry-line-1 (laundry-line), shop-sign-1 (shop-sign)']);
  const E: string[] = [];
  assert.deepEqual(applyOps(L, [{ op: 'erase', rect: { x: 3, z: 9, w: 6, d: 5 } }], E).props.map((p) => p.id ?? p.type), ['shop-sign-1', 'treadwheel-crane']);
  assert.match(E[0], /op\[0\] erase: also removed 1 prop\(s\) hung on h2: laundry-line-1/);
  // nothing is reported for a failing batch
  const F: string[] = [];
  assert.throws(() => applyOps(L, [{ op: 'removeBuilding', id: 'h1' }, { op: 'removeBuilding', id: 'nope' }], F));
  assert.deepEqual(F, []);
  // renaming a building keeps its anchors; moving it keeps them relative or fails clearly
  const M: string[] = [];
  const N = applyOps(L, [{ op: 'updateBuilding', id: 'h1', patch: { id: 'casa' } }], M);
  assert.deepEqual([N.props[0].span?.[0], (N.props[1].attach as { building?: string } | undefined)?.building], [{ building: 'casa', side: 'south', t: 0.5, h: 3 }, 'casa']);
  assert.match(M[0], /renamed building h1 -> casa: 2 prop anchor\(s\) follow it/);
  assert.throws(() => applyOps(L, [{ op: 'updateBuilding', id: 'h1', patch: { floors: 1 } }]), /attach\.h 2 is above|span\[0\]\.h 3 is above the top of the south wall of h1 \(wall height 2\.4\)/);
  assert.throws(() => applyOps(L, [{ op: 'updateBuilding', id: 'h2', patch: { z: 8 } }]), /spans 1 units between its anchors; its definition allows 2\.\.7/);
  // resize: rect footprints must fit; anchored props move with their buildings
  const S = applyOps(L, [{ op: 'resize', width: 24, depth: 18, dx: 2, dz: 1, ground: 'grass', level: 2 }]);
  assert.deepEqual([S.props[2].x, S.props[2].z, S.props[1].x, S.props[1].z], [14, 4, 10, 6]);
  assert.throws(() => applyOps(L, [{ op: 'resize', width: 13, depth: 16 }]), /props\[2\] \(treadwheel-crane at 12,3\) would fall outside the new grid/);
});

test('one-prop-per-cell assumptions: walk map, occupancy, occluder field, corridors, text map, preview', () => {
  const L = base([
    { op: 'addProp', prop: { type: 'treadwheel-crane', x: 12, z: 3 } },
    { op: 'addProp', prop: LINE },
    { op: 'addProp', prop: { type: 'shop-sign', attach: { building: 'h1', side: 'east', t: 0.5, h: 2 } } },
    { op: 'addProp', prop: { type: 'buoy', x: 10.5, z: 14.5 } },
  ]);
  // walk map: both crane cells blocked; the cells under the line and in front of the sign walkable
  const w = makeWalkMap(L);
  assert.deepEqual([w.heightAt(12.5, 3.5), w.heightAt(13.5, 3.5), w.heightAt(6.5, 8.5), w.heightAt(8.5, 5.5)], [null, null, 0.5, 0.5]);
  // occupancy: every rect cell names the crane; anchored props occupy nothing
  const occ = occupancy(L);
  assert.deepEqual([occ(12, 3).prop, occ(13, 3).prop, occ(6, 8).prop, occ(8, 5).prop, occ(10, 14).prop], [0, 0, undefined, undefined, 3]);
  // occluder field: both crane cells are occluders of height 4 (owner = the prop)
  const f = occluderField(L);
  assert.deepEqual([f.top[3 * 20 + 12], f.top[3 * 20 + 13], f.owner[3 * 20 + 13]], [4.5, 4.5, -2]);
  // the analysis runs and counts the props by type
  assert.deepEqual(analyzeLayout(L).stats.props, { 'treadwheel-crane': 1, 'laundry-line': 1, 'shop-sign': 1, buoy: 1 });
  // text map: the crane on both cells (category glyph), the line along its span, the sign mark, a legend of anchored props
  const m = renderTextMap(L, { layer: 'objects' });
  assert.match(m, /^ 3 g{12}!!g{6}$/m);
  assert.match(m, /^ 7 gggggg"g{13}$/m);
  assert.match(m, /^ 8 gggggg"g{8}@gggg$/m);
  assert.match(m, /^14 ~{10}\/~{9}$/m);
  assert.match(m, /^ 5 ggggAAAA'g/m);
  assert.match(m, /\/ buoy {2}! treadwheel-crane {2}' wall prop \(in front of its wall\) {2}" span prop \(its line\)/);
  assert.match(m, /^wall \/ roof \/ span props \(2\):$/m);
  assert.match(m, /^ {2}laundry-line-1 laundry-line span h1 south t=0\.5 h=3 -> h2 north t=0\.5 h=3 \(3u\)$/m);
  assert.match(m, /^ {2}shop-sign-1 shop-sign on h1 east t=0\.5 h=2$/m);
  // schematic preview renders them without throwing
  assert.ok(renderPreview(L, { scale: 6 }).png.length > 100);
});

test('a port using a type the registry does not know fails clearly; loading the definitions fixes it', () => {
  const text = formatPort(base([{ op: 'addProp', prop: LINE }]));
  setPropDefs([]);
  try {
    assert.match(checkLayout(JSON.parse(text)).problems.join('\n'), /props\[0\]\.type must be one of lantern\|.*\|gate \(got|props\[0\]\.type must be one of/);
  } finally {
    setPropDefs(ALL_TEST_DEFS.map((d) => validatePropDef(d)));
  }
  assert.equal(validateLayout(JSON.parse(text)).props[0].type, 'laundry-line');
});
