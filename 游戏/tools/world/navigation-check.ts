import { cellCenter, cellIndex, DEGREES, distanceNm, EARTH_RADIUS_NM, toCell, type LonLat } from '../../src/world/grid.ts';
import { APPROACH_SHORE_NM, MAX_PORT_ENTRY_NM, type Port } from '../../src/world/ports.ts';
import { routeBetween } from '../../src/world/route.ts';
import { areaAt, SEA, shoreDistanceAt, type World } from '../../src/world/world.ts';
import { flood, type Finding } from './topology-check.ts';

export interface RouteFact {
  id: string;
  label: string;
  from: LonLat;
  to: LonLat;
  minRatio: number;
  minNm: number;
}

export interface Measurement {
  id: string;
  label: string;
  from: LonLat;
  to: LonLat;
  elapsedMs: number;
  steps: number | null;
  distanceNm: number | null;
  directNm: number;
  seaDistanceNm?: number;
  riverDistanceNm?: number;
}

function nearestEntry(world: World, port: Port, distance: number): boolean {
  const width = world.grid.width;
  const latitude = toCell(world.grid, port.location)[1];
  const span = Math.ceil(distance / (EARTH_RADIUS_NM * DEGREES * world.grid.step)) + 1;
  for (let row = Math.max(0, latitude - span); row < Math.min(world.grid.height, latitude + span + 1); row++) {
    for (let column = 0; column < width; column++) {
      if (world.mask[row * width + column] !== SEA) continue;
      if (distanceNm(port.location, cellCenter(world.grid, [column, row])) < distance - 1e-9) return false;
    }
  }
  return true;
}

function checkPort(world: World, port: Port, oceanAnchor: LonLat): Finding {
  const grid = world.grid;
  const position = cellCenter(grid, port.entry);
  const approach = cellCenter(grid, port.approach);
  const distance = distanceNm(port.location, position);
  const connected = flood(world, cellIndex(grid, port.entry), cellIndex(grid, toCell(grid, oceanAnchor)));
  const offshore = shoreDistanceAt(world, approach) ?? 0;
  const approachRoute = routeBetween(world, position, approach);
  const firstOffshore = approachRoute?.cells.slice(0, -1).every(
    cell => (shoreDistanceAt(world, cellCenter(grid, cell)) ?? 0) < APPROACH_SHORE_NM,
  );
  const pass = connected && distance <= MAX_PORT_ENTRY_NM && nearestEntry(world, port, distance)
    && offshore >= APPROACH_SHORE_NM && firstOffshore === true && areaAt(world, position)?.id === port.areaId;
  return {
    id: `port-${port.id}`,
    pass,
    detail: `${port.zh} · 入口距城市 ${distance.toFixed(1)} 海里 · 接近格离岸 ${offshore.toFixed(1)} 海里 · ${port.areaId}`,
  };
}

function timedRoute(world: World, { id, label, from, to }: Pick<RouteFact, 'id' | 'label' | 'from' | 'to'>): Measurement {
  const start = performance.now();
  const route = routeBetween(world, from, to);
  const elapsedMs = performance.now() - start;
  const directNm = distanceNm(cellCenter(world.grid, toCell(world.grid, from)), cellCenter(world.grid, toCell(world.grid, to)));
  return { id, label, from, to, elapsedMs, directNm, distanceNm: route?.distanceNm ?? null, steps: route?.steps ?? null };
}

export function checkNavigation(world: World, routes: RouteFact[], oceanAnchor: LonLat) {
  const findings = world.ports.filter(port => !port.water || port.water === 'sea').map(port => checkPort(world, port, oceanAnchor));
  const measurements = routes.map(fact => {
    const result = timedRoute(world, fact);
    const { distanceNm: distance, directNm, steps } = result;
    const pass = distance !== null && distance >= fact.minNm && distance + 1e-7 >= directNm * fact.minRatio;
    findings.push({
      id: fact.id, pass,
      detail: `${fact.label} · ${distance?.toFixed(1) ?? '无航路'} 海里 / 直线 ${directNm.toFixed(1)} · ${steps ?? '—'} 步`,
    });
    return result;
  });

  for (let i = 0; !world.rivers && i < world.ports.length; i++) {
    for (let j = i + 1; j < world.ports.length; j++) {
      const a = world.ports[i], b = world.ports[j];
      const id = `${a.id}-${b.id}`;
      const forward = timedRoute(world, { id, label: `${a.zh} → ${b.zh}`, from: cellCenter(world.grid, a.entry), to: cellCenter(world.grid, b.entry) });
      const reverse = timedRoute(world, { id: `${b.id}-${a.id}`, label: `${b.zh} → ${a.zh}`, from: forward.to, to: forward.from });
      measurements.push(forward, reverse);
      const pass = forward.distanceNm !== null && reverse.distanceNm !== null && Math.abs(forward.distanceNm - reverse.distanceNm) < 1e-7;
      findings.push({ id, pass, detail: `${forward.label} · 双向海路长度一致` });
    }
  }
  const durations = measurements.map(result => result.elapsedMs).sort((a, b) => a - b);
  const middle = (durations.length - 1) / 2;
  const typicalMs = (durations[Math.floor(middle)] + durations[Math.ceil(middle)]) / 2;
  const worstMs = durations[durations.length - 1];
  return { findings, measurements, typicalMs, worstMs };
}
