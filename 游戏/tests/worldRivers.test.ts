import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { loadBrowserFineIndex, loadBrowserFineTile } from '../src/world/browser.ts';
import {
  cellCenter, fineLandAt, fineTileId, fineWaterPosition, portById, portEndpoint, riverLocation, routeBetween,
  type RouteOptions,
} from '../src/world/index.ts';
import { ASSET_DIR, loadFineIndex, loadFineTile, loadWorld } from '../tools/world/load.ts';

test('a river destination preserves its fractional point and separates sea from river miles', () => {
  const { world } = loadWorld();
  const porto = portById(world, 'porto')!;
  const river = porto.riverEntry!;
  const start = cellCenter(world.grid, porto.approach);
  assert.deepEqual(portEndpoint(world, porto), river);
  const forward = routeBetween(world, start, river, { draft: 3 })!;
  const backward = routeBetween(world, river, start, { draft: 3 })!;
  assert.ok(forward.riverDistanceNm > 0);
  assert.ok(forward.seaDistanceNm > 0);
  assert.equal(forward.distanceNm, forward.seaDistanceNm + forward.riverDistanceNm);
  assert.equal(forward.distanceNm, backward.distanceNm);
  assert.deepEqual(forward.arrivalRiver.at(-1), riverLocation(world.rivers!, river));
  assert.deepEqual(forward.arrivalRiver, [...backward.departureRiver].reverse());
  assert.equal(routeBetween(world, start, { ...river, fraction: 1.01 }), null);
});

test('river routes share their downstream junction without going to sea', () => {
  const { world } = loadWorld();
  const rivers = world.rivers!;
  const reach = rivers.grades.findIndex(grade => grade === 1);
  assert.ok(reach >= 0);
  const a = { reach, edge: 0, fraction: 0.25 };
  const b = { reach, edge: 0, fraction: 0.75 };
  const route = routeBetween(world, a, b, { draft: 1 })!;
  assert.equal(route.seaDistanceNm, 0);
  assert.equal(route.riverDistanceNm, route.distanceNm);
  assert.ok(route.riverDistanceNm > 0);
  assert.deepEqual(route.cells, []);
  assert.equal(routeBetween(world, a, b, { draft: 2 }), null);
});

test('a closure on a fractional river segment is checked in travel order', () => {
  const { world } = loadWorld();
  const rivers = world.rivers!;
  const reach = rivers.grades.findIndex(grade => grade === 1);
  const a = { reach, edge: 0, fraction: 0.25 };
  const b = { reach, edge: 0, fraction: 0.75 };
  const aLocation = riverLocation(rivers, a);
  const bLocation = riverLocation(rivers, b);
  const options: RouteOptions = { blocked: edge => {
    assert.equal(edge.kind, 'river');
    assert.ok(edge.distanceNm > 0);
    return edge.from.every((value, axis) => value === aLocation[axis])
      && edge.to.every((value, axis) => value === bLocation[axis]);
  } };
  assert.equal(routeBetween(world, a, b, options), null);
  assert.ok(routeBetween(world, b, a, options));
  assert.equal(routeBetween(world, a, a, options)?.distanceNm, 0);
});

test('a mixed route can be closed by a river segment or the river mouth in either direction', () => {
  const { world } = loadWorld();
  const porto = portById(world, 'porto')!;
  const river = porto.riverEntry!;
  const sea = cellCenter(world.grid, porto.approach);
  assert.ok(routeBetween(world, sea, river));
  for (const kind of ['river', 'river-mouth']) {
    const options: RouteOptions = { blocked: edge => edge.kind === kind };
    assert.equal(routeBetween(world, sea, river, options), null);
    assert.equal(routeBetween(world, river, sea, options), null);
  }
});

test('browser loads only the chosen fine tile and agrees with the verified node decode', async t => {
  const { world, manifest } = loadWorld();
  const index = loadFineIndex(manifest.fine!);
  const ceuta = portById(world, 'ceuta')!;
  const center = cellCenter(world.grid, ceuta.entry);
  const id = fineTileId(index, center);
  const expected = loadFineTile(index, id);
  const fetch = t.mock.method(globalThis, 'fetch', async (url: URL) =>
    new Response(readFileSync(join(ASSET_DIR, url.pathname.replace('/world/', '')))));
  const directory = new URL('https://static.example.test/world/');
  const browserIndex = await loadBrowserFineIndex(directory);
  assert.equal(fetch.mock.callCount(), 2);
  const tile = await loadBrowserFineTile(directory, browserIndex, id);
  assert.equal(fetch.mock.callCount(), 3);
  assert.deepEqual(tile.riverReaches, expected.riverReaches);
  assert.deepEqual(tile.land, expected.land);
  const placed = fineWaterPosition(index, tile, center);
  assert.ok(placed);
  assert.equal(fineLandAt(tile, placed), false);
});
