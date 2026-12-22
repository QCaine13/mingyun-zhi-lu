import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toRaw } from '../src/port/format.ts';
import { LayoutError, checkLayout, doorCell, validateLayout, type RawPort } from '../src/port/layout.ts';
import { createPort } from '../src/port/ops.ts';

/** 10x8 grass port, bottom row water, spawn at 5.5,4.5 */
function base(): RawPort {
  const raw = toRaw(createPort({ name: 't', width: 10, depth: 8 }));
  raw.ground[7] = '~'.repeat(10);
  return raw;
}
const house = { x: 1, z: 1, w: 3, d: 2, floors: 1, roof: 'gable', wall: 'plaster' } as const;

function problems(mutate: (r: RawPort) => void): string[] {
  const r = base();
  mutate(r);
  const res = checkLayout(r);
  assert.equal(res.layout, undefined, 'expected the layout to be rejected');
  return res.problems;
}
function expectProblem(mutate: (r: RawPort) => void, re: RegExp) {
  const p = problems(mutate);
  assert.ok(p.some((x) => re.test(x)), `expected a problem matching ${re}, got:\n${p.join('\n')}`);
}

test('base fixture is valid', () => {
  assert.deepEqual(checkLayout(base()).problems, []);
});

test('unknown port style / building style / kind / feature', () => {
  expectProblem((r) => ((r as { style: string }).style = 'gothic'), /layout\.style must be one of/);
  expectProblem((r) => r.buildings.push({ ...house, style: 'gothic' as never }), /buildings\[0\]\.style must be one of/);
  expectProblem((r) => r.buildings.push({ ...house, kind: 'castle' as never }), /buildings\[0\]\.kind must be one of/);
  expectProblem((r) => r.buildings.push({ ...house, features: ['moat' as never] }), /buildings\[0\]\.features\[0\] must be one of/);
  expectProblem((r) => r.buildings.push({ ...house, features: ['sign', 'sign'] }), /lists "sign" twice/);
});

test('non-ready styles are valid ids', () => {
  const r = base();
  r.style = 'japanese';
  r.buildings.push({ ...house, style: 'chinese' });
  assert.deepEqual(checkLayout(r).problems, []);
});

test('format, edges, notes, variant, size limits', () => {
  expectProblem((r) => (r.format = 4), /format must be 1, 2 or 3/);
  expectProblem((r) => (r.edges = { up: 'land' } as never), /unknown side "up"/);
  expectProblem((r) => (r.edges = { north: 'lava' } as never), /edges\.north must be one of/);
  expectProblem((r) => (r.notes = 5 as never), /notes must be a string/);
  expectProblem((r) => r.buildings.push({ ...house, variant: 16 }), /variant must be <= 15/);
  const big = createPort({ name: 'big', width: 40, depth: 40 });
  const ok = toRaw(big);
  ok.spawn = { x: 35.5, z: 35.5 };
  ok.buildings.push({ x: 0, z: 0, w: 32, d: 32, floors: 1, roof: 'flat', wall: 'stone' });
  assert.deepEqual(checkLayout(ok).problems, []);
  ok.buildings[0].w = 33;
  assert.ok(checkLayout(ok).problems.some((p) => /\.w must be <= 32/.test(p)));
});

test('building ids must be unique, including automatic ids', () => {
  expectProblem((r) => r.buildings.push({ ...house, id: 'a' }, { ...house, x: 5, id: 'a' }), /id "a" is used by more than one building/);
  // buildings[0] has no id => automatic "b0", which an explicit id already uses
  expectProblem((r) => r.buildings.push({ ...house }, { ...house, x: 5, id: 'b0' }), /automatic id "b0" collides/);
});

test('at most one cell prop per cell (boats are not cell props)', () => {
  expectProblem((r) => r.props.push({ type: 'barrel', x: 6, z: 6 }, { type: 'crate', x: 6, z: 6 }), /shares cell 6,6 with another prop/);
  const r = base();
  r.props.push({ type: 'boat', x: 6.5, z: 7.5, length: 3, beam: 1, heading: 'x' }, { type: 'boat', x: 6.2, z: 7.3, length: 3, beam: 1, heading: 'x' });
  assert.deepEqual(checkLayout(r).problems, []);
});

test('nothing on stairs cells, no stairs inside buildings', () => {
  const st = { x: 7, z: 2, rise: '+x' as const, height: 0.5 };
  expectProblem((r) => (r.stairs = [st]) && r.props.push({ type: 'lantern', x: 7, z: 2 }), /props\[0\] \(lantern\) is on a stairs cell/);
  expectProblem((r) => (r.stairs = [st]) && (r.npcs = [{ x: 7, z: 2, facing: 'down', palette: 'teal' }]), /npcs\[0\] must not stand on a stairs cell/);
  expectProblem((r) => (r.stairs = [st]) && (r.spawn = { x: 7.5, z: 2.5 }), /spawn must not be on a stairs cell/);
  expectProblem((r) => (r.stairs = [{ ...st, x: 2, z: 1 }]) && r.buildings.push(house), /footprint covers stairs at 2,1/);
});

test('functional buildings need a usable door cell', () => {
  // door outside grid: north side of a building on row 0
  expectProblem((r) => r.buildings.push({ ...house, z: 0, kind: 'tavern', door: 'north' }), /door cell 2,-1 is outside the grid/);
  // door on water: building on row 5..6 with door south => row 7 is water
  expectProblem((r) => r.buildings.push({ ...house, z: 5, kind: 'market' }), /door cell 2,7 is on water/);
  // door inside another building
  expectProblem((r) => r.buildings.push({ ...house, kind: 'inn' }, { ...house, id: 'x', z: 3 }), /door cell 2,3 is inside building x/);
  // door blocked by a prop
  expectProblem((r) => r.buildings.push({ ...house, kind: 'bank' }) && r.props.push({ type: 'barrel', x: 2, z: 3 }), /door cell 2,3 is blocked by a prop/);
  // non-functional kinds are exempt
  const r = base();
  r.buildings.push({ ...house, z: 5, kind: 'warehouse' });
  assert.deepEqual(checkLayout(r).problems, []);
});

test('doorCell picks the lower-index middle cell on even sides', () => {
  const b = { x: 2, z: 3, w: 4, d: 3 };
  assert.deepEqual(doorCell({ ...b, door: 'south' }), { x: 3, z: 6 });
  assert.deepEqual(doorCell({ ...b, door: 'north' }), { x: 3, z: 2 });
  assert.deepEqual(doorCell({ ...b, door: 'east' }), { x: 6, z: 4 });
  assert.deepEqual(doorCell({ ...b, door: 'west' }), { x: 1, z: 4 });
  assert.deepEqual(doorCell({ x: 0, z: 0, w: 5, d: 2, door: 'east' }), { x: 5, z: 0 });
});

test('npc palettes come from the registry', () => {
  expectProblem((r) => (r.npcs = [{ x: 1, z: 1, palette: 'hero' as never }]), /palette must be one of teal\|ochre\|plum\|olive/);
});

test('every problem is reported at once; validateLayout throws LayoutError', () => {
  const r = base();
  r.style = 'nope' as never;
  r.buildings.push({ ...house, kind: 'nope' as never });
  r.props.push({ type: 'barrel', x: 9, z: 7 });
  try {
    validateLayout(r);
    assert.fail('should throw');
  } catch (e) {
    assert.ok(e instanceof LayoutError);
    assert.equal(e.name, 'LayoutError');
    assert.equal(e.problems.length, 3, e.problems.join('\n'));
  }
});
