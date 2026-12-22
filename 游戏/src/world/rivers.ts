import { distanceNm, wrapLongitude, type LonLat } from './grid.ts';

export const RIVER_GRADES = [
  { grade: 0, label: '不可航', widthM: 0 },
  { grade: 1, label: '小艇可行', widthM: 40 },
  { grade: 2, label: '中型帆船可行', widthM: 100 },
  { grade: 3, label: '大船可行', widthM: 240 },
] as const;

export type NavigableGrade = 1 | 2 | 3;

export interface RiverPosition {
  readonly reach: number;
  readonly edge: number;
  readonly fraction: number;
}

/** Edges run from the mouth to the headwaters. Parent reach indexes precede their children. */
export interface RiverNetwork {
  readonly scale: number;
  readonly grades: Uint8Array;
  readonly parents: Int32Array;
  readonly mouths: Uint32Array;
  readonly offsets: Uint32Array;
  readonly coordinates: Int32Array;
}

export function decodeRivers(bytes: Uint8Array, scale: number, count: number, mask: Uint8Array): RiverNetwork {
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (header.byteLength < 12 || header.getUint32(0) !== 0x52564731 || header.getUint32(4, true) !== count
      || !Number.isSafeInteger(scale) || scale <= 0 || count > bytes.length) {
    throw new Error('Invalid river graph header');
  }
  const pointCount = header.getUint32(8, true);
  if (pointCount < 2 * count || pointCount > bytes.length) throw new Error('Invalid river vertex count');
  const grades = new Uint8Array(count);
  const parents = new Int32Array(count);
  const mouths = new Uint32Array(count);
  const offsets = new Uint32Array(count + 1);
  const coordinates = new Int32Array(pointCount * 2);
  let cursor = 12;
  let vertex = 0;

  function read(): number {
    let result = 0;
    for (let shift = 0; shift <= 28 && cursor < bytes.length; shift += 7) {
      const value = bytes[cursor++];
      if (shift === 28 && value > 15) break;
      result += (value & 127) * 2 ** shift;
      if (value < 128) return result;
    }
    throw new Error('Invalid river graph integer');
  }
  function signed(): number {
    const value = read();
    return (value >>> 1) ^ -(value & 1);
  }

  for (let reach = 0; reach < count; reach++) {
    const descriptor = read();
    const vertices = descriptor >>> 2;
    const grade = descriptor & 3;
    const parentDelta = read();
    const parent = parentDelta ? reach - parentDelta : -1;
    if (vertices < 2 || vertex + vertices > pointCount || !grade
        || parentDelta > reach || (parent >= 0 && grade > grades[parent])) throw new Error('Invalid river reach');
    grades[reach] = grade;
    parents[reach] = parent;
    mouths[reach] = parent < 0 ? read() : mouths[parent];
    if (mask[mouths[reach]] !== 1) throw new Error('River outlet is outside the main ocean');
    offsets[reach] = vertex;
    const end = vertex + vertices;
    let x = 0;
    let y = 0;
    if (parent >= 0) {
      const joint = (offsets[parent + 1] - 1) * 2;
      x = coordinates[joint];
      y = coordinates[joint + 1];
      coordinates[vertex * 2] = x;
      coordinates[vertex * 2 + 1] = y;
      vertex++;
    }
    for (; vertex < end; vertex++) {
      x += signed();
      y += signed();
      if (Math.abs(x) > 180 * scale || Math.abs(y) > 90 * scale) throw new Error('Invalid river coordinate');
      coordinates[vertex * 2] = x;
      coordinates[vertex * 2 + 1] = y;
    }
  }
  if (cursor !== bytes.length || vertex !== pointCount) throw new Error('Unexpected river graph length');
  offsets[count] = pointCount;
  return { scale, grades, parents, mouths, offsets, coordinates };
}

export function riverVertex(rivers: RiverNetwork, vertex: number): LonLat {
  return [rivers.coordinates[vertex * 2] / rivers.scale, rivers.coordinates[vertex * 2 + 1] / rivers.scale];
}

export function riverPositionValid(rivers: RiverNetwork, position: RiverPosition): boolean {
  const { reach, edge, fraction } = position;
  return Number.isInteger(reach) && reach >= 0 && reach < rivers.grades.length
    && Number.isInteger(edge) && edge >= 0 && edge < rivers.offsets[reach + 1] - rivers.offsets[reach] - 1
    && fraction >= 0 && fraction <= 1;
}

export function riverLocation(rivers: RiverNetwork, position: RiverPosition): LonLat {
  const vertex = rivers.offsets[position.reach] + position.edge;
  const start = riverVertex(rivers, vertex);
  const end = riverVertex(rivers, vertex + 1);
  return [wrapLongitude(start[0] + wrapLongitude(end[0] - start[0]) * position.fraction),
    start[1] + (end[1] - start[1]) * position.fraction];
}

export function nearestRiver(rivers: RiverNetwork, point: LonLat, maximumNm: number, draft: NavigableGrade = 1): RiverPosition | null {
  const cosLat = Math.cos(point[1] * Math.PI / 180);
  let limit = maximumNm;
  let result: RiverPosition | null = null;
  for (let reach = 0; reach < rivers.grades.length; reach++) {
    if (rivers.grades[reach] < draft) continue;
    const start = rivers.offsets[reach];
    const end = rivers.offsets[reach + 1];
    let a = riverVertex(rivers, start);
    for (let vertex = start + 1; vertex < end; vertex++) {
      const b = riverVertex(rivers, vertex);
      if (point[1] >= Math.min(a[1], b[1]) - limit / 60 && point[1] <= Math.max(a[1], b[1]) + limit / 60) {
        const dx = wrapLongitude(b[0] - a[0]) * cosLat;
        const dy = b[1] - a[1];
        const square = dx * dx + dy * dy;
        const offsetX = wrapLongitude(point[0] - a[0]) * cosLat;
        const offsetY = point[1] - a[1];
        const fraction = square ? Math.max(0, Math.min(1, (offsetX * dx + offsetY * dy) / square)) : 0;
        const position = { reach, edge: vertex - start - 1, fraction };
        const distance = distanceNm(point, riverLocation(rivers, position));
        if (distance <= limit) {
          result = position;
          limit = distance;
        }
      }
      a = b;
    }
  }
  return result;
}

export function riverAncestors(rivers: RiverNetwork, position: RiverPosition): RiverPosition[] {
  const result = [position];
  for (let reach = rivers.parents[position.reach]; reach >= 0; reach = rivers.parents[reach]) {
    result.push({ reach, edge: rivers.offsets[reach + 1] - rivers.offsets[reach] - 2, fraction: 1 });
  }
  return result;
}

export function traceRiver(rivers: RiverNetwork, ancestors: readonly RiverPosition[], stop?: RiverPosition): LonLat[] {
  const path: LonLat[] = [];
  for (const position of ancestors) {
    const shared = stop?.reach === position.reach;
    path.push(riverLocation(rivers, position));
    const first = rivers.offsets[position.reach];
    for (let edge = position.edge; edge >= (shared ? stop.edge + 1 : 0); edge--) {
      path.push(riverVertex(rivers, first + edge));
    }
    if (shared) {
      path.push(riverLocation(rivers, stop));
      break;
    }
  }
  return path.filter((p, i) => !i || p[0] !== path[i - 1][0] || p[1] !== path[i - 1][1]);
}

export function polylineNm(path: readonly LonLat[]): number {
  let sum = 0;
  for (let i = 1; i < path.length; i++) sum += distanceNm(path[i - 1], path[i]);
  return sum;
}
