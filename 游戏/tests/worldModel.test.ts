import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bracketDate, type ClimateRaster } from '../src/world/climate.ts';
import {
  areaAt, cellCenter, cellIndex, currentAt, depthAt, distanceNm, doldrumsAt, elevationAt, hasSeaIceAt,
  isSeaConnected, nearestPort, portById, portsInArea, routeBetween, shoreDistanceAt, surfaceAt,
  toCell, windAt, type Cell, type Grid, type RouteOptions, type World,
} from '../src/world/index.ts';
import { loadWorld } from '../tools/world/load.ts';

const grid: Grid = { width: 8, height: 4, west: -180, north: 90, step: 45 };
const at = (cell: Cell) => cellCenter(grid, cell);

function smallWorld(water: readonly Cell[] = []): World {
  const count = grid.width * grid.height;
  const mask = new Uint8Array(count);
  for (const cell of water) mask[cellIndex(grid, cell)] = 1;
  const climate = <T extends Uint8Array | Int8Array>(values: T, scale: number): ClimateRaster<T> => ({ grid, values, scale });
  return {
    grid, mask, overrides: [], relief: new Uint8Array(count), shore: new Uint16Array(count),
    areas: new Uint16Array(count), areaNames: [], waterways: { coordinateScale: 1000, rivers: [], mouths: [] },
    ice: climate(new Uint8Array(12 * count), 0.01),
    wind: climate(new Int8Array(12 * count * 2), 0.125),
    currents: climate(new Int8Array(12 * count * 2).fill(-128), 0.02),
    doldrums: climate(new Int8Array(12 * grid.width).fill(-128), 0.25),
    ports: [], portsByArea: new Map(), portsById: new Map(),
  };
}

const january = { month: 1, day: 16 };

test('world grid wraps 180° and assigns exact poles to the outermost rows', () => {
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) assert.deepEqual(toCell(grid, at([x, y])), [x, y]);
  }
  assert.deepEqual(toCell(grid, [180, 90]), [0, 0]);
  assert.deepEqual(toCell(grid, [-900, -90]), [0, 3]);
  assert.throws(() => toCell(grid, [0, 90.001]), RangeError);
  assert.throws(() => toCell(grid, [Infinity, 0]), RangeError);
  assert.ok(distanceNm([179, 0], [-179, 0]) < 121);
});

test('point classification distinguishes land, open ocean and lake', () => {
  const world = smallWorld([[1, 1]]);
  world.mask[cellIndex(grid, [3, 1])] = 2;
  world.shore[cellIndex(grid, [1, 1])] = 90;
  world.relief[cellIndex(grid, [1, 1])] = 4;
  assert.equal(surfaceAt(world, at([3, 1])), 'lake');
  assert.equal(shoreDistanceAt(world, at([1, 1])), 22.5);
  assert.equal(depthAt(world, at([1, 1])), 'abyss');
  assert.equal(depthAt(world, at([3, 1])), null);
  assert.equal(elevationAt(world, at([4, 1])), 'plain');
  assert.equal(elevationAt(world, at([1, 1])), null);
  assert.equal(isSeaConnected(world, at([1, 1]), at([3, 1])), false);
});

test('seasonal interpolation wraps December and compares a 15% ice boundary', () => {
  const world = smallWorld([[1, 1]]);
  const ice = world.ice.values;
  const cells = world.mask.length;
  ice.fill(20, 11 * cells);
  ice.fill(20, 0, cells);
  ice.fill(10, cells, 2 * cells);
  const water = at([1, 1]);
  assert.equal(hasSeaIceAt(world, water, { month: 12, day: 31 }), true);
  assert.equal(hasSeaIceAt(world, water, { month: 1, day: 1 }), true);
  assert.equal(hasSeaIceAt(world, water, { month: 2, day: 15 }), false);
  assert.equal(hasSeaIceAt(world, at([0, 0]), january), false);
  assert.deepEqual(bracketDate(january), [0, 1, 0]);
  assert.throws(() => bracketDate({ month: 2, day: 29 }), RangeError);
});

test('wind interpolates east/north components through the longitude seam, with opposite from-bearings', () => {
  const world = smallWorld([[0, 1]]);
  const u = world.wind.values;
  const target = cellIndex(grid, [0, 1]) * 2;
  u[target] = 32;
  u[target + (grid.width - 1) * 2] = 16;
  const a = windAt(world, [180, at([0, 1])[1]], january);
  const b = windAt(world, [-180, at([0, 1])[1]], january);
  assert.deepEqual(a, b);
  assert.equal(a.east, 3);
  assert.equal(a.towardDegrees, 90);
  assert.equal(a.fromDegrees, 270);
  assert.equal(a.force, 2);
  assert.equal(currentAt(world, at([0, 1]), january), null);
  assert.equal(doldrumsAt(world, -180, january), null);
});

test('a sea route crosses the longitude seam, respects ice, and cannot cross a blocked corner', () => {
  const seam = smallWorld([[7, 1], [0, 1]]);
  const a = at([7, 1]), b = at([0, 1]);
  const route = routeBetween(seam, a, b)!;
  assert.deepEqual(route.cells, [[7, 1], [0, 1]]);
  assert.equal(route.steps, 1);
  assert.ok(Math.abs(route.distanceNm - distanceNm(a, b)) < 1e-8);
  seam.ice.values[cellIndex(grid, [0, 1])] = 15;
  assert.equal(routeBetween(seam, a, b, { date: january }), null);

  const diagonal = smallWorld([[1, 1], [2, 2]]);
  assert.equal(routeBetween(diagonal, at([1, 1]), at([2, 2])), null);
  diagonal.mask[cellIndex(grid, [1, 2])] = 1;
  assert.equal(routeBetween(diagonal, at([1, 1]), at([2, 2]))?.steps, 2);
});

test('an edge-cost hook changes the chosen route and rejects costs below its claimed bound', () => {
  const world = smallWorld([[1, 1], [2, 1], [3, 1], [1, 2], [2, 2], [3, 2]]);
  const start = at([1, 1]), end = at([3, 1]);
  assert.ok(routeBetween(world, start, end)!.cells.some(([x, y]) => x === 2 && y === 1));
  const diversion = routeBetween(world, start, end, {
    edgeCost: edge => edge.distanceNm * (edge.to[0] === 2 && edge.to[1] === 1 ? 10 : 1),
    minimumCostPerNm: 1,
  });
  assert.deepEqual(diversion?.cells, [[1, 1], [2, 2], [3, 1]]);
  assert.throws(() => routeBetween(world, start, end, { edgeCost: () => 0.5, minimumCostPerNm: 1 }), RangeError);
});

test('a directed sea closure permits a detour or returns null when no edge can reach the goal', () => {
  const world = smallWorld([[1, 1], [2, 1], [3, 1], [1, 2], [2, 2], [3, 2]]);
  const start = at([1, 1]), end = at([3, 1]);
  const detour = routeBetween(world, start, end, {
    blocked: edge => edge.kind === 'sea' && edge.to[0] === 2 && edge.to[1] === 1,
    edgeCost: edge => edge.to[0] === 2 && edge.to[1] === 1 ? Infinity : edge.distanceNm,
    minimumCostPerNm: 1,
  });
  assert.deepEqual(detour?.cells, [[1, 1], [2, 2], [3, 1]]);

  const options: RouteOptions = { blocked: edge =>
    edge.kind === 'sea' && edge.to[0] === 3 && edge.to[1] === 1 };
  assert.equal(routeBetween(world, start, end, options), null);
  assert.deepEqual(routeBetween(world, end, start, options)?.cells, [[3, 1], [2, 1], [1, 1]]);
});

test('generated ports resolve to named areas and are queryable by area ancestry', () => {
  const { world } = loadWorld();
  const lisbon = portById(world, 'lisbon')!;
  const ceuta = portById(world, 'ceuta')!;
  assert.equal(portById(world, 'not-registered'), null);
  assert.equal(nearestPort(world, lisbon.location), lisbon);
  assert.equal(nearestPort(world, ceuta.location), ceuta);
  assert.equal(areaAt(world, cellCenter(world.grid, ceuta.entry))?.id, 'gibraltar');
  assert.ok(portsInArea(world, 'atlantic').includes(lisbon));
  assert.ok(portsInArea(world, 'atlantic').includes(ceuta));
});
