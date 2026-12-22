import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAMERA_PITCH_DEG } from '../src/port/analyze.ts';
import { CAMERA_VIEW, DEFAULT_VIEW_CELLS, viewCells } from '../src/port/camera.ts';
import * as R from '../src/render/camera.ts';

test('camera facts: the browser camera and the analysis pitch use src/port/camera.ts', () => {
  assert.equal(CAMERA_PITCH_DEG, CAMERA_VIEW.pitchDeg);
  assert.equal(R.CAMERA_PITCH_DEG, CAMERA_VIEW.pitchDeg);
  assert.equal(R.EDIT_PITCH_DEG, CAMERA_VIEW.editPitchDeg);
  assert.equal(R.CAMERA_FOV, CAMERA_VIEW.fovDeg);
  assert.equal(R.DEFAULT_DISTANCE, CAMERA_VIEW.defaultDistance);
  assert.equal(R.MIN_DISTANCE, CAMERA_VIEW.minDistance);
  assert.equal(R.MAX_DISTANCE, CAMERA_VIEW.maxDistance);
});

test('view cells: the default gameplay view is about 18 x 19 cells; closer zoom sees less', () => {
  assert.deepEqual(DEFAULT_VIEW_CELLS, { across: 18, deep: 19 });
  assert.deepEqual(viewCells(CAMERA_VIEW.defaultDistance), DEFAULT_VIEW_CELLS);
  const near = viewCells(CAMERA_VIEW.minDistance);
  const far = viewCells(CAMERA_VIEW.maxDistance);
  assert.ok(near.across < 18 && far.across > 18 && far.deep > near.deep);
});
