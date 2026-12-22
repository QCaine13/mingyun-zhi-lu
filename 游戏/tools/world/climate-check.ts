import { currentAt, doldrumsAt, windAt } from '../../src/world/flow.ts';
import { cellCenter, DEGREES, type LonLat } from '../../src/world/grid.ts';
import { hasSeaIceAt, shoreDistanceAt, surfaceAt, type World } from '../../src/world/world.ts';
import type { Bounds, Finding } from './topology-check.ts';

interface Fact {
  id: string;
  label: string;
  months: number[];
}
type FlowFact = Fact & {
  kind: 'wind' | 'current';
  directions: readonly (readonly [east: number, north: number])[];
  minComponent: number;
  minOpposition?: number;
  aggregate?: 'annual';
} & ({ box: Bounds; shoreMaxNm?: number } | { at: LonLat; day?: number });
interface DoldrumsFact extends Fact {
  kind: 'doldrums';
  longitude: readonly [number, number];
  minShift: number;
}
interface IceFact extends Fact {
  kind: 'ice';
  minRatio: number;
}

export type ClimateFact = FlowFact | DoldrumsFact | IceFact;

function flowFinding(world: World, fact: FlowFact): Finding {
  const minSamples = 'at' in fact ? 1 : 6;
  const sampleFlow = fact.kind === 'wind' ? windAt : currentAt;
  const means = fact.months.map(month => {
    if ('at' in fact) {
      const result = surfaceAt(world, fact.at) === 'sea'
        ? sampleFlow(world, fact.at, { month, day: fact.day ?? 16 }) : null;
      return result ? [result.east, result.north, 1] as const : [NaN, NaN, 0] as const;
    }
    const [west, south, east, north] = fact.box;
    let u = 0, v = 0, count = 0;
    for (let lat = south + 0.5; lat < north; lat += 1) {
      for (let lon = west + 0.5; lon < east; lon += 1) {
        const position: LonLat = [lon, lat];
        if (surfaceAt(world, position) !== 'sea') continue;
        if (fact.shoreMaxNm !== undefined && (shoreDistanceAt(world, position) ?? Infinity) > fact.shoreMaxNm) continue;
        const date = { month, day: 16 };
        const result = sampleFlow(world, position, date);
        if (!result) continue;
        u += result.east;
        v += result.north;
        count++;
      }
    }
    return [u / count, v / count, count] as const;
  });
  const annual = means.reduce(([u, v, count], [nextU, nextV, nextCount]) =>
    [u + nextU / means.length, v + nextV / means.length, Math.min(count, nextCount)] as const,
  [0, 0, Infinity] as readonly [number, number, number]);
  const samples = fact.aggregate === 'annual' ? [annual] : means;
  const directions = samples.every(([u, v, count], i) => {
    const [du, dv] = fact.directions[i];
    return count >= minSamples && (!du || u * du >= fact.minComponent) && (!dv || v * dv >= fact.minComponent);
  });
  let opposition = true;
  if (fact.minOpposition !== undefined) {
    const [[u1, v1], [u2, v2]] = means;
    opposition = -((u1 * u2 + v1 * v2) / (Math.hypot(u1, v1) * Math.hypot(u2, v2))) >= fact.minOpposition;
  }
  return {
    id: fact.id,
    pass: directions && opposition,
    detail: `${fact.label} · ${samples.map(([u, v, count], i) =>
      `${fact.aggregate === 'annual' ? '年均' : fact.months[i] + ' 月'} (东 ${u.toFixed(2)}，北 ${v.toFixed(2)}，n=${count})`).join(' / ')} m/s`,
  };
}

function doldrumsFinding(world: World, fact: DoldrumsFact): Finding {
  const means = fact.months.map(month => {
    let total = 0, count = 0;
    for (let lon = fact.longitude[0]; lon <= fact.longitude[1]; lon++) {
      const lat = doldrumsAt(world, lon, { month, day: 16 });
      if (lat === null) continue;
      total += lat;
      count++;
    }
    return count >= 5 ? total / count : NaN;
  });
  return { id: fact.id, pass: means[1] - means[0] >= fact.minShift,
    detail: `${fact.label} · ${means[0].toFixed(1)}° → ${means[1].toFixed(1)}°` };
}

function iceFinding(world: World, fact: IceFact): Finding {
  const grid = world.ice.grid;
  const hemispheres = fact.months.map(month => {
    const date = { month, day: 16 };
    const weighted = [0, 0];
    for (let y = 0; y < grid.height; y++) {
      const latitude = cellCenter(grid, [0, y])[1];
      if (Math.abs(latitude) < 45) continue;
      const hemisphere = latitude > 0 ? 0 : 1;
      const weight = Math.cos(latitude * DEGREES);
      for (let x = 0; x < grid.width; x++) {
        if (hasSeaIceAt(world, cellCenter(grid, [x, y]), date)) weighted[hemisphere] += weight;
      }
    }
    return weighted;
  });
  const north = hemispheres[0][0] / hemispheres[1][0];
  const south = hemispheres[1][1] / hemispheres[0][1];
  return { id: fact.id, pass: north >= fact.minRatio && south >= fact.minRatio,
    detail: `${fact.label} · 北极 3月/9月 ${north.toFixed(2)}，南极 9月/3月 ${south.toFixed(2)}` };
}

export function climateFindings(world: World, facts: ClimateFact[]): Finding[] {
  return facts.map(fact => {
    if (fact.kind === 'ice') return iceFinding(world, fact);
    if (fact.kind === 'doldrums') return doldrumsFinding(world, fact);
    return flowFinding(world, fact);
  });
}
