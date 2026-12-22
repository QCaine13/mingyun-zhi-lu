import { cellCenter, cellIndex, toCell, type Grid, type LonLat } from '../../src/world/grid.ts';
import { SEA, depthAt, isSeaConnected, surfaceAt, type World } from '../../src/world/world.ts';

export type Bounds = readonly [west: number, south: number, east: number, north: number];

export interface PassageFact {
  id: string;
  label: string;
  from: LonLat;
  to: LonLat;
  bounds: Bounds;
  open: boolean;
}

export interface PointFact {
  id: string;
  label: string;
  at: LonLat;
  expect: 'land' | 'lake' | 'deep';
}

export interface LakeFact {
  id: string;
  lake: string;
  ocean: string;
}

export interface GateFact {
  id: string;
  label: string;
  inside: LonLat;
  outside: LonLat;
  cuts: Bounds[];
}

export interface TopologyFacts {
  localPassages: PassageFact[];
  points: PointFact[];
  isolatedLakes: LakeFact[];
  exclusiveGates: GateFact[];
}

export interface Finding {
  id: string;
  pass: boolean;
  detail: string;
}

function gridBounds(grid: Grid, [west, south, east, north]: Bounds): Bounds {
  return [
    Math.ceil((west - grid.west) / grid.step - 0.5),
    Math.ceil((grid.north - north) / grid.step - 0.5),
    Math.floor((east - grid.west) / grid.step - 0.5),
    Math.floor((grid.north - south) / grid.step - 0.5),
  ];
}

export function flood(
  world: World, start: number, goal: number, bounds?: Bounds, cut = new Uint8Array(0),
): boolean {
  const { width, height } = world.grid;
  const [left, top, right, bottom] = bounds ? gridBounds(world.grid, bounds) : [0, 0, width - 1, height - 1];
  function allowed(index: number): boolean {
    const x = index % width;
    const y = Math.floor(index / width);
    return world.mask[index] === SEA && !cut[index] && x >= left && x <= right && y >= top && y <= bottom;
  }
  if (!allowed(start) || !allowed(goal)) return false;
  const seen = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let tail = 1;
  queue[0] = start;
  seen[start] = 1;
  function visit(index: number) {
    if (seen[index] || !allowed(index)) return;
    seen[index] = 1;
    queue[tail++] = index;
  }
  for (let head = 0; head < tail; head++) {
    const index = queue[head];
    if (index === goal) return true;
    const x = index % width;
    visit(x === 0 ? index + width - 1 : index - 1);
    visit(x === width - 1 ? index - width + 1 : index + 1);
    if (index >= width) visit(index - width);
    if (index + width < seen.length) visit(index + width);
  }
  return false;
}

export function topologyFindings(world: World, facts: TopologyFacts): Finding[] {
  const grid = world.grid;
  const indexOf = (location: LonLat) => cellIndex(grid, toCell(grid, location));
  const findings: Finding[] = [];
  for (const p of facts.points) {
    const actual = p.expect === 'deep' ? depthAt(world, p.at) : surfaceAt(world, p.at);
    const expected = p.expect === 'deep' ? 'abyss' : p.expect;
    findings.push({ id: p.id, pass: actual === expected, detail: `${p.label} ${actual}，预期 ${expected}` });
  }
  for (const p of facts.localPassages) {
    const start = indexOf(p.from);
    const goal = indexOf(p.to);
    const bothSea = isSeaConnected(world, p.from, p.to);
    const connected = bothSea && flood(world, start, goal, p.bounds);
    findings.push({
      id: p.id, pass: bothSea && connected === p.open,
      detail: `${p.label} ${surfaceAt(world, p.from)} → ${surfaceAt(world, p.to)} ${connected ? '通' : '断'}，预期${p.open ? '通' : '断'}`,
    });
  }
  for (const p of facts.isolatedLakes) {
    const lake = facts.points.find(point => point.id === p.lake);
    const ocean = facts.points.find(point => point.id === p.ocean);
    if (!lake || !ocean) throw new Error(`Invalid lake fact ${p.id}`);
    findings.push({ id: p.id, pass: !isSeaConnected(world, lake.at, ocean.at), detail: `${lake.label}与外海隔绝` });
  }
  for (const p of facts.exclusiveGates) {
    const start = indexOf(p.inside);
    const goal = indexOf(p.outside);
    const cut = new Uint8Array(world.mask.length);
    for (const bounds of p.cuts) {
      const [left, top, right, bottom] = gridBounds(grid, bounds);
      for (let y = top; y <= bottom; y++) cut.fill(1, y * grid.width + left, y * grid.width + right + 1);
    }
    const connected = isSeaConnected(world, p.inside, p.outside);
    const bypass = connected && flood(world, start, goal, undefined, cut);
    findings.push({ id: p.id, pass: connected && !bypass, detail: `${p.label}，屏蔽前 ${connected}，屏蔽后 ${bypass}` });
  }
  for (const lat of [-65, -35, 0, 35, 65]) {
    const a = cellCenter(grid, toCell(grid, [-180, lat]));
    const b = cellCenter(grid, toCell(grid, [180, lat]));
    const pass = a[0] === b[0] && a[1] === b[1]
      && surfaceAt(world, [-180.01, lat]) === surfaceAt(world, [179.99, lat]);
    findings.push({ id: `seam-${lat}`, pass, detail: `${lat}° 处经度环绕` });
  }
  return findings;
}
