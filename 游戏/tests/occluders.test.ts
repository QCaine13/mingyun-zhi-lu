// Occluder selection + fade easing for the play-mode cut-away (src/render/occluders.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_SELECT, FADE_IN, FADE_OUT, coreSamples, heroSamples, segmentHitsBox, selectOccluders, stepFades, terrainBlocks, type HeroShape, type Vec3 } from '../src/render/occluders.ts';

const PITCH = (38 * Math.PI) / 180;
const DIST = 27;

/** camera eye for a quarter-turn yaw (0 = south of the target looking north), as DioramaCamera.place */
function eyeFor(target: Vec3, yawSteps: number): Vec3 {
  const yaw = (yawSteps * Math.PI) / 2;
  const c = Math.cos(PITCH) * DIST;
  return { x: target.x + Math.sin(yaw) * c, y: target.y + Math.sin(PITCH) * DIST, z: target.z + Math.cos(yaw) * c };
}
const rightFor = (yawSteps: number) => {
  const yaw = (yawSteps * Math.PI) / 2;
  return { x: Math.cos(yaw), z: -Math.sin(yaw) };
};

const hero: HeroShape = { x: 10.5, y: 0, z: 10.5, width: 1.6, height: 2.15 };
const focus = { x: hero.x, y: hero.y + 0.9, z: hero.z };

/** boxes array with id 0 unused, then the given boxes */
function boxes(...bs: number[][]): Float32Array {
  return new Float32Array([0, 0, 0, 0, 0, 0, ...bs.flat()]);
}
const house = (x0: number, z0: number, w: number, d: number, h: number) => [x0, 0, z0, x0 + w, h, z0 + d];

function select(b: Float32Array, yawSteps = 0, opt = DEFAULT_SELECT): number[] {
  const t = new Uint8Array(b.length / 6);
  selectOccluders(b, b.length / 6, eyeFor(focus, yawSteps), heroSamples(hero, rightFor(yawSteps)), hero.y, t, opt);
  return [...t].flatMap((v, i) => (v ? [i] : []));
}

test('segmentHitsBox: hit, miss, stops at tMax', () => {
  const b = [0, 0, 0, 1, 1, 1];
  assert.equal(segmentHitsBox({ x: -1, y: 0.5, z: 0.5 }, { x: 2, y: 0.5, z: 0.5 }, 1, b), true);
  assert.equal(segmentHitsBox({ x: -1, y: 1.5, z: 0.5 }, { x: 2, y: 1.5, z: 0.5 }, 1, b), false);
  // segment ends before the box
  assert.equal(segmentHitsBox({ x: -3, y: 0.5, z: 0.5 }, { x: -1, y: 0.5, z: 0.5 }, 1, b), false);
  assert.equal(segmentHitsBox({ x: -1, y: 0.5, z: 0.5 }, { x: 2, y: 0.5, z: 0.5 }, 0.2, b), false);
  // axis-parallel segment outside the slab
  assert.equal(segmentHitsBox({ x: 5, y: 0.5, z: -1 }, { x: 5, y: 0.5, z: 2 }, 1, b), false);
});

test('a two-floor house just south of the hero hides him at yaw 0 and is selected', () => {
  const b = boxes(house(8, 11.2, 5, 4, 6.5));
  assert.deepEqual(select(b, 0), [1]);
});

test('the same house is not in the way when the camera looks from the north (yaw 180)', () => {
  const b = boxes(house(8, 11.2, 5, 4, 6.5));
  assert.deepEqual(select(b, 2), []);
});

test('a tall building far in front still counts; a house behind the hero does not', () => {
  const tallFar = house(8, 20, 6, 4, 14); // 10 cells south, 14 high
  const behind = house(8, 6, 5, 4, 6.5); // north of the hero
  assert.deepEqual(select(boxes(tallFar, behind), 0), [1]);
});

test('houses beside the hero and the rest of the row are not selected', () => {
  const left = house(3, 11.2, 4, 4, 6.5); // ends 3.5 units west of him
  const right = house(14, 11.2, 4, 4, 6.5);
  const front = house(9, 11.2, 3, 4, 6.5);
  assert.deepEqual(select(boxes(left, front, right), 0), [2]);
});

test('a low crate at his feet in front of him does not count; a stack of three does', () => {
  const crate = [10.1, 0, 11.2, 10.9, 0.75, 12];
  const stack = [10.1, 0, 11.2, 10.9, 2.25, 12];
  assert.deepEqual(select(boxes(crate), 0), []);
  assert.deepEqual(select(boxes(stack), 0), [1]);
});

test('coreSamples: he is lost from view behind a house, not beside its corner nor above a low roof', () => {
  const lost = (b: number[]) => selectOccluders(boxes(b), 2, eyeFor(focus, 0), coreSamples(hero), 0, new Uint8Array(2)) > 0;
  assert.equal(lost(house(8, 11.2, 5, 4, 6.5)), true, 'right behind it');
  // covers one shoulder: a side ray crosses it, his midline is free
  const corner = house(10.9, 11.2, 5, 4, 6.5);
  assert.deepEqual(select(boxes(corner), 0), [1]);
  assert.equal(lost(corner), false, 'half of him shows');
  // pressed against three stacked crates only his hair shows; two crates, or a step back, leave his chest free
  assert.equal(lost([10.1, 0, 11, 10.9, 2.25, 11.8]), true, 'three crates right in front');
  assert.equal(lost([10.1, 0, 11, 10.9, 1.5, 11.8]), false, 'two crates');
  assert.equal(lost([10.1, 0, 12.2, 10.9, 2.25, 13]), false, 'three crates, a step back');
  // far enough in front that only his legs are behind the roof line
  const low = house(8, 13.4, 5, 4, 3.2);
  assert.deepEqual(select(boxes(low), 0), [1]);
  assert.equal(lost(low), false, 'only his feet are covered');
});

test('a house wall the hero stands against is selected only when it is between him and the camera', () => {
  // its south face is 0.3 north of his centre (he touches it)
  const wall = house(8, 5, 5, 5.2, 6.5);
  assert.deepEqual(select(boxes(wall), 0), [], 'behind him at yaw 0');
  assert.deepEqual(select(boxes(wall), 2), [1], 'in front of him at yaw 180');
});

test('selection follows the yaw: a house east of the hero only counts at yaw 90', () => {
  const east = house(11.2, 8, 4, 5, 6.5);
  for (const [y, want] of [[0, []], [1, [1]], [2, []], [3, []]] as const) assert.deepEqual(select(boxes(east), y), want, `yaw ${y * 90}`);
});

test('skipId is never selected by its box', () => {
  const b = boxes(house(8, 11.2, 5, 4, 6.5));
  const t = new Uint8Array(2);
  selectOccluders(b, 2, eyeFor(focus, 0), heroSamples(hero, rightFor(0)), 0, t, DEFAULT_SELECT, 1);
  assert.equal(t[1], 0);
});

test('terrainBlocks: a terrace in front hides him, flat ground does not', () => {
  const eye = eyeFor(focus, 0);
  const s = heroSamples(hero, rightFor(0));
  assert.equal(terrainBlocks(() => 0, eye, s, DEFAULT_SELECT.endGap), false);
  // a 2-unit terrace starting one cell south of him (toward the camera)
  const terrace = (_x: number, z: number) => (z >= 11.5 ? 2 : 0);
  assert.equal(terrainBlocks(terrace, eye, s, DEFAULT_SELECT.endGap), true);
  // the same terrace behind him (north) never blocks
  const behind = (_x: number, z: number) => (z < 9.5 ? 2 : 0);
  assert.equal(terrainBlocks(behind, eye, s, DEFAULT_SELECT.endGap), false);
});

test('stepFades eases in over FADE_IN and out over FADE_OUT, then holds', () => {
  const f = new Float32Array(3);
  const t = new Uint8Array([0, 1, 0]);
  assert.equal(stepFades(f, t, FADE_IN / 2), true);
  assert.ok(Math.abs(f[1] - 0.5) < 1e-6);
  stepFades(f, t, FADE_IN);
  assert.equal(f[1], 1);
  assert.equal(stepFades(f, t, 0.1), false, 'nothing changes at the target');
  t[1] = 0;
  stepFades(f, t, FADE_OUT / 4);
  assert.ok(Math.abs(f[1] - 0.75) < 1e-6);
  stepFades(f, t, Infinity);
  assert.equal(f[1], 0);
  assert.equal(f[0], 0);
});

test('accumulate keeps earlier marks (union over several views) and skips re-testing them', () => {
  const south = house(8, 11.2, 5, 4, 6.5);
  const east = house(11.2, 8, 4, 5, 6.5);
  const b = boxes(south, east);
  const t = new Uint8Array(3);
  const n0 = selectOccluders(b, 3, eyeFor(focus, 0), heroSamples(hero, rightFor(0)), 0, t);
  assert.equal(n0, 1);
  const n1 = selectOccluders(b, 3, eyeFor(focus, 1), heroSamples(hero, rightFor(1)), 0, t, DEFAULT_SELECT, 0, true);
  assert.equal(n1, 1, 'only the newly marked one is counted');
  assert.deepEqual([...t], [0, 1, 1]);
  // without accumulate the second view replaces the first
  selectOccluders(b, 3, eyeFor(focus, 1), heroSamples(hero, rightFor(1)), 0, t);
  assert.deepEqual([...t], [0, 0, 1]);
});
