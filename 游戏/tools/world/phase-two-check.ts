import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Manifest } from '../../src/world/assets.ts';
import {
  areaAt, cellCenter, cellIndex, distanceNm, elevationAt, fineLandAt, fineTileId, fineWaterPosition,
  nearestRiver, portEndpoint, riverLocation, routeBetween, SEA, surfaceAt, toCell, type LonLat,
  type NavigableGrade, type World, type WorldRoute,
} from '../../src/world/index.ts';
import { ASSET_DIR, loadFineIndex, loadFineTile } from './load.ts';
import type { Measurement } from './navigation-check.ts';
import type { Finding } from './topology-check.ts';

interface NearbyFact {
  near: LonLat;
  maxKm: number;
}

export interface PhaseTwoFacts {
  portAreas: { port: string; areas: string[] }[];
  riverPorts: { port: string; river: string; minGrade: NavigableGrade }[];
  mouths: (NearbyFact & { port: string; river: string })[];
  riverReachability: (NearbyFact & {
    id: string; label: string; minGrade: NavigableGrade; minRiverNm?: number; reachable: boolean;
  })[];
  coastalAreas: { id: string; near: LonLat; area: string }[];
  historicalWaters: { id: string; near: LonLat }[];
  relief: { id: string; near: LonLat; maxClass: number };
  riverGrades: Record<string, unknown>;
}

const PORT_FIELDS = ['id', 'zh', 'en', 'kind', 'water', 'tier', 'wave', 'style', 'from', 'zhPeriod'] as const;

interface RosterRow extends Record<string, unknown> {
  id: string;
  lon: number;
  lat: number;
  wave: number;
}

interface MileageFact {
  from: string;
  to: string;
  referenceNm: number;
  source: string;
}

export function checkFine(world: World, manifest: Manifest, directory = ASSET_DIR) {
  const reference = manifest.fine;
  if (!reference || !world.rivers) throw new Error('Missing phase two assets');
  const index = loadFineIndex(reference, directory);
  const expected = new Set(['index.json']);
  const timings: number[] = [];
  const { grid } = world;
  let totalBytes = reference.bytes;
  let invalidPlacement = 0;
  let missingRiver = 0;
  const references = new Uint8Array(world.rivers.grades.length);

  for (const [id, entry] of Object.entries(index.tiles)) {
    if (entry.file) expected.add(entry.file);
    totalBytes += entry.storedBytes ?? 0;
    const start = performance.now();
    const tile = loadFineTile(index, id, directory);
    timings.push(performance.now() - start);
    for (const reach of tile.riverReaches) {
      if (reach >= references.length) missingRiver++;
      else references[reach] = 1;
    }
    if (tile.fill === 'water') continue;
    const cells = index.side / index.subdivisions;
    const left = Math.round((tile.west - grid.west) / grid.step);
    const top = Math.round((grid.north - tile.north) / grid.step);
    for (let row = top; row < top + cells; row++) {
      for (let col = left; col < left + cells; col++) {
        if (world.mask[row * grid.width + col] !== SEA) continue;
        const center = cellCenter(grid, [col, row]);
        if (fineTileId(index, center) !== id) {
          invalidPlacement++;
          continue;
        }
        const shifted = fineWaterPosition(index, tile, center);
        if (!shifted || fineLandAt(tile, shifted) !== false
            || cellIndex(grid, toCell(grid, shifted)) !== row * grid.width + col) invalidPlacement++;
      }
    }
  }
  const actual = readdirSync(join(directory, 'fine'));
  const validFiles = actual.length === expected.size && actual.every(file => expected.has(file));
  const unindexed = references.reduce((missing, listed) => missing + 1 - listed, 0);
  const sorted = timings.sort((a, b) => a - b);
  const worstMs = sorted.at(-1)!;
  const typicalMs = sorted[Math.floor(sorted.length / 2)];

  return {
    findings: [
      { id: 'fine-files', pass: validFiles && totalBytes === reference.storedBytes,
        detail: `细海岸 ${Object.keys(index.tiles).length} 瓦片，${totalBytes} 字节，解压内容全部校验` },
      { id: 'fine-placement', pass: invalidPlacement === 0,
        detail: `导航海格的船位可投影到本格细海水像素，错误 ${invalidPlacement}` },
      { id: 'fine-rivers', pass: missingRiver === 0 && unindexed === 0,
        detail: `细层索引引用同一河网，错误引用 ${missingRiver}，漏索引 ${unindexed}` },
      { id: 'fine-load-time', pass: worstMs <= 20,
        detail: `细层瓦片加载中位 ${typicalMs.toFixed(2)} ms / 最慢 ${worstMs.toFixed(2)} ms` },
    ],
    metrics: index.metrics, typicalMs, worstMs,
  };
}

function measurement(id: string, label: string, from: LonLat, to: LonLat, elapsedMs: number, route: WorldRoute | null): Measurement {
  return {
    id, label, from, to, elapsedMs, directNm: distanceNm(from, to),
    steps: route?.steps ?? null, distanceNm: route?.distanceNm ?? null,
    seaDistanceNm: route?.seaDistanceNm, riverDistanceNm: route?.riverDistanceNm,
  };
}

export function checkPhaseTwo(world: World, facts: PhaseTwoFacts, oceanAnchor: LonLat) {
  const rivers = world.rivers;
  const lisbon = world.portsById.get('lisbon');
  if (!rivers || !lisbon) throw new Error('Missing phase two river or port data');
  const roster = JSON.parse(readFileSync(new URL('../../docs/8-world/port-roster.json', import.meta.url), 'utf8')) as RosterRow[];
  const gradeConfig = JSON.parse(readFileSync(new URL('./river-grades.json', import.meta.url), 'utf8'));
  const findings: Finding[] = [];
  const measurements: Measurement[] = [];
  const coordinates: { id: string; km: number; recordId: number }[] = [];
  const outlet = (port: string) => {
    const entry = world.portsById.get(port)?.entry;
    return entry ? cellCenter(world.grid, entry) : null;
  };
  const portGrade = (port: string): NavigableGrade => world.portsById.get(port)?.tier === 'S' ? 2 : 3;
  const matched = roster.filter(row => {
    const port = world.portsById.get(row.id);
    if (!port) return false;
    const km = distanceNm(port.location, [row.lon, row.lat]) * 1.852;
    if (km > 10) coordinates.push({ id: row.id, km, recordId: port.source.recordId });
    return PORT_FIELDS.every(field => port[field] === row[field])
      && Number.isSafeInteger(port.source.recordId) && port.source.recordId > 0;
  });
  findings.push({ id: 'port-roster', pass: matched.length === 131 && world.ports.length === 131,
    detail: `港口名单 131 项，原字段与地名记录符合 ${matched.length} 项，坐标差 >10 km ${coordinates.length} 项` });
  const sameGrades = ['freshWater', 'tidal'].every(key => JSON.stringify(facts.riverGrades[key]) === JSON.stringify(gradeConfig[key]));
  findings.push({ id: 'river-grades-frozen', pass: sameGrades, detail: '河网生成使用提前冻结的流量和高程门槛' });

  for (const fact of facts.portAreas) {
    const point = outlet(fact.port);
    const area = point ? areaAt(world, point) : null;
    findings.push({ id: `port-area-${fact.port}`, pass: area !== null && fact.areas.some(id => area.path.includes(id)),
      detail: `${area?.zh ?? '无入口'} · ${area?.id ?? '—'} · 预期 ${fact.areas.join('/')}` });
  }

  const lisbonPoint = portEndpoint(world, lisbon);
  for (const port of world.ports) {
    const endpoint = portEndpoint(world, port);
    const start = performance.now();
    const route = lisbonPoint && endpoint ? routeBetween(world, endpoint, lisbonPoint, { draft: portGrade(port.id) }) : null;
    const elapsed = performance.now() - start;
    const id = `lisbon-route-${port.id}`;
    measurements.push(measurement(id, `${port.zh} → 里斯本`, port.location, lisbon.location, elapsed, route));
    findings.push({ id, pass: route !== null, detail: route
      ? `海 ${route.seaDistanceNm.toFixed(1)} / 河 ${route.riverDistanceNm.toFixed(1)} 海里`
      : `${port.zh} · ${port.riverEntry ? `入口档位 ${rivers.grades[port.riverEntry.reach]}` : '缺少河道入口'} · 预期 ${portGrade(port.id)}` });
  }

  for (const fact of facts.riverPorts) {
    const port = world.portsById.get(fact.port);
    const entry = port?.riverEntry;
    const grade = entry ? rivers.grades[entry.reach] : 0;
    const maxOffsetKm = 12;
    const offsetKm = entry ? distanceNm(port!.location, riverLocation(rivers, entry)) * 1.852 : Infinity;
    const sea = outlet(fact.port);
    const route = entry && sea ? routeBetween(world, sea, entry, { draft: fact.minGrade }) : null;
    findings.push({ id: `river-port-${fact.port}`, pass: route !== null && route.riverDistanceNm > 0 && offsetKm <= maxOffsetKm,
      detail: `${fact.river} · ${grade}/${fact.minGrade} 档，入口偏移 ${Number.isFinite(offsetKm) ? offsetKm.toFixed(1) : '无'} km · 河段 ${route?.riverDistanceNm.toFixed(1) ?? '—'} 海里` });
  }

  for (const fact of facts.mouths) {
    const port = world.portsById.get(fact.port);
    const actual = port?.riverEntry ? outlet(fact.port) : null;
    const offset = actual ? distanceNm(actual, fact.near) * 1.852 : Infinity;
    findings.push({ id: `river-mouth-${fact.port}`, pass: offset <= fact.maxKm,
      detail: `${fact.river} · ${Number.isFinite(offset) ? offset.toFixed(1) : '无'} / ${fact.maxKm} km` });
  }
  for (const fact of facts.riverReachability) {
    const river = nearestRiver(rivers, fact.near, fact.maxKm / 1.852, fact.minGrade);
    const route = river ? routeBetween(world, oceanAnchor, river, { draft: fact.minGrade }) : null;
    const found = route !== null && route.riverDistanceNm >= (fact.minRiverNm ?? 0);
    findings.push({ id: `river-reach-${fact.id}`, pass: fact.reachable === found,
      detail: `${fact.label} · ${route ? `${route.riverDistanceNm.toFixed(1)} 海里` : '外海不可达'}` });
  }
  for (const fact of facts.coastalAreas) {
    const found = areaAt(world, fact.near)?.id;
    findings.push({ id: `coast-area-${fact.id}`, pass: found === fact.area, detail: `${found ?? '无'} · ${fact.area}` });
  }
  for (const fact of facts.historicalWaters) {
    findings.push({ id: `historical-water-${fact.id}`, pass: surfaceAt(world, fact.near) === 'sea',
      detail: `${fact.id} · ${surfaceAt(world, fact.near)}` });
  }
  const relief = elevationAt(world, facts.relief.near);
  const actualClass = world.relief[cellIndex(world.grid, toCell(world.grid, facts.relief.near))];
  findings.push({ id: 'relief-madrid', pass: relief !== null && actualClass <= facts.relief.maxClass,
    detail: `马德里 · ${relief ?? '无陆地高程'}` });

  const references = JSON.parse(readFileSync(new URL('./wave-one-routes.json', import.meta.url), 'utf8')) as MileageFact[];
  const covered = new Set(references.flatMap(fact => [fact.from, fact.to]));
  const waveOne = roster.filter(port => port.wave === 1);
  findings.push({ id: 'wave-one-coverage', pass: references.length >= 24 && covered.size === 25 && waveOne.every(port => covered.has(port.id)),
    detail: `首批港口里程表覆盖 ${covered.size} 港 / ${references.length} 相邻段` });
  const waveRoutes = references.map(fact => {
    const from = world.portsById.get(fact.from)!;
    const to = world.portsById.get(fact.to)!;
    const a = portEndpoint(world, from);
    const b = portEndpoint(world, to);
    const start = performance.now();
    const route = a && b ? routeBetween(world, a, b, { draft: Math.max(portGrade(from.id), portGrade(to.id)) as NavigableGrade }) : null;
    const elapsed = performance.now() - start;
    measurements.push(measurement(`wave-one-${from.id}-${to.id}`, `${from.zh} → ${to.zh}`, from.location, to.location, elapsed, route));
    return { ...fact, label: `${from.zh} → ${to.zh}`, nm: route?.distanceNm ?? null, seaNm: route?.seaDistanceNm,
      riverNm: route?.riverDistanceNm, steps: route?.steps, differencePct: route ? (route.distanceNm / fact.referenceNm - 1) * 100 : null };
  });
  // Cross-basin routes cover long detours and dateline crossings absent from the first wave.
  for (const [from, to] of [
    ['valparaiso', 'alexandria'], ['guayaquil', 'havana'], ['funchal', 'manila'],
    ['arkhangelsk', 'hormuz'], ['acapulco', 'chittagong'], ['nagasaki', 'recife'],
  ]) {
    const a = world.portsById.get(from)!;
    const b = world.portsById.get(to)!;
    const startPoint = portEndpoint(world, a);
    const endPoint = portEndpoint(world, b);
    const start = performance.now();
    const draft = Math.min(portGrade(from), portGrade(to)) as NavigableGrade;
    const route = startPoint && endPoint ? routeBetween(world, startPoint, endPoint, { draft }) : null;
    const id = `long-route-${from}-${to}`;
    measurements.push(measurement(id, `${a.zh} → ${b.zh}`, a.location, b.location, performance.now() - start, route));
    findings.push({ id, pass: route !== null, detail: route ? `${route.distanceNm.toFixed(1)} 海里` : '无航路' });
  }
  const times = measurements.filter(result => result.distanceNm !== null).map(result => result.elapsedMs).sort((a, b) => a - b);
  const typicalMs = times[Math.floor(times.length / 2)] ?? Infinity;
  const worstMs = times.at(-1) ?? Infinity;
  findings.push({ id: 'phase-two-route-time', pass: typicalMs <= 500 && worstMs <= 2000,
    detail: `港间航线中位 ${typicalMs.toFixed(1)} ms / 最慢 ${worstMs.toFixed(1)} ms` });
  return { findings, measurements, coordinates, waveRoutes, typicalMs, worstMs };
}
