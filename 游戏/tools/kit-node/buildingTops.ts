// Build one building with the real style kit in plain node (import ./register.ts first — node --import
// ./tools/kit-node/register.ts, or register before a dynamic import of this module) and measure the solid top of every footprint cell: the highest point of the
// built triangles inside the cell's column (each triangle clipped to x0..x1, z0..z1). Decals,
// glass, flames and animated geometry (flags, signs) are left out; everything else counts — so a
// chimney or a flagstaff standing in a cell raises that cell (`thin` lists what the analysis
// deliberately ignores: see src/port/heights.ts).
import { ANIM_SUFFIX, Kit, type Tint } from '../../src/port/kit.ts';
import type { Building, PortLayout } from '../../src/port/layout.ts';

// The kits use extensionless imports (bundler style), so they stay out of the node type graph
// (tsconfig.node.json): loaded at run time through a computed specifier, typed locally.
type StyleKitLike = object;
interface KitModules {
  runBuilding: (P: never, b: Building, S: StyleKitLike) => void;
  styleKit: (id: string) => StyleKitLike;
}
const kitUrl = (p: string) => new URL(`../../src/port/build/${p}`, import.meta.url).href;
const load = (p: string): Promise<Record<string, unknown>> => import(kitUrl(p));
const [common, styles] = await Promise.all([load('common.ts'), load('styles/index.ts')]);
const { runBuilding } = common as unknown as Pick<KitModules, 'runBuilding'>;
const { styleKit } = styles as unknown as Pick<KitModules, 'styleKit'>;
import { MIN_TOP_AREA } from '../../src/port/heights.ts';

/** materials that are not solid occluders (decals, openings, glass, fire, water) */
const NOT_SOLID = new Set(['open', 'openLit', 'ornament', 'lanternGlass', 'lanternIron', 'flame', 'poolFlip', 'trees', 'pool', 'railing', 'canvas', 'sail']);

type P3 = [number, number, number];
/** Sutherland-Hodgman clip of a polygon against axis plane `k` (0 = x, 2 = z) keeping side `sign*(p[k]-v) >= 0`. */
function clip(poly: P3[], k: 0 | 2, v: number, sign: 1 | -1): P3[] {
  const out: P3[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = sign * (a[k] - v);
    const db = sign * (b[k] - v);
    if (da >= 0) out.push(a);
    if (da * db < 0) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
  }
  return out;
}

/** Area of a polygon projected on the ground plane (x, z). */
function xzArea(p: P3[]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i][0] * q[2] - q[0] * p[i][2];
  }
  return Math.abs(a) / 2;
}

// MIN_TOP_AREA: smallest ground-plane area a piece inside a cell must cover to count as its top
// (flagstaffs, finials and pole caps fall below it; merlons, chimney caps, roof slopes and dome
// facets are above it) — shared with the analysis model.
export { MIN_TOP_AREA } from '../../src/port/heights.ts';

/** Solid top (world y) of every cell of the building's footprint, keyed "x,z" (see MIN_TOP_AREA). */
export function builtCellTops(L: PortLayout, b: Building): Map<string, number> {
  const kit = new Kit();
  const W = L.width;
  const clampX = (x: number) => Math.max(0, Math.min(W - 1, x));
  const clampZ = (z: number) => Math.max(0, Math.min(L.depth - 1, z));
  const P = {
    L,
    kit,
    mats: null,
    K: (m: string, t: Tint = [1, 1, 1]) => kit.tinted(m, t),
    inGrid: (x: number, z: number) => x >= 0 && z >= 0 && x < W && z < L.depth,
    cell: (x: number, z: number) => L.ground[clampZ(z)][clampX(x)],
    elev: (x: number, z: number) => L.elevation[clampZ(z)][clampX(x)],
    buildingAt: (x: number, z: number) => L.buildings.find((q) => x >= q.x && x < q.x + q.w && z >= q.z && z < q.z + q.d),
    propAt: () => undefined,
    lanterns: { push: () => 0 },
    tree: () => {},
    port: styleKit(L.style),
  };
  kit.occluders.scope(() => runBuilding(P as never, b, styleKit(b.style ?? L.style)));
  /** horizontal pieces per cell: level, clipped area, the source triangle's vertex keys */
  const flat = new Map<string, { y: number; area: number; v: string[]; id: string }[]>();
  const single = new Map<string, number>();
  for (const [key, g] of kit.parts) {
    if (key.endsWith(ANIM_SUFFIX) || NOT_SOLID.has(key.split('#')[0])) continue;
    for (let t = 0; t < g.triangles; t++) {
      const tri: P3[] = [g.position(t * 3) as P3, g.position(t * 3 + 1) as P3, g.position(t * 3 + 2) as P3];
      const x0 = Math.max(b.x, Math.floor(Math.min(tri[0][0], tri[1][0], tri[2][0])));
      const x1 = Math.min(b.x + b.w - 1, Math.floor(Math.max(tri[0][0], tri[1][0], tri[2][0]) - 1e-9));
      const z0 = Math.max(b.z, Math.floor(Math.min(tri[0][2], tri[1][2], tri[2][2])));
      const z1 = Math.min(b.z + b.d - 1, Math.floor(Math.max(tri[0][2], tri[1][2], tri[2][2]) - 1e-9));
      for (let z = z0; z <= z1; z++)
        for (let x = x0; x <= x1; x++) {
          let p = clip(tri, 0, x, 1);
          p = clip(p, 0, x + 1, -1);
          p = clip(p, 2, z, 1);
          p = clip(p, 2, z + 1, -1);
          if (p.length < 3) continue;
          const area = xzArea(p);
          if (area < 1e-6) continue;
          const k = `${x},${z}`;
          const ys = p.map((q) => q[1]);
          const top = Math.max(...ys);
          if (top - Math.min(...ys) > 1e-4) {
            // a sloped piece counts on its own
            if (area >= MIN_TOP_AREA) single.set(k, Math.max(single.get(k) ?? -Infinity, top));
            continue;
          }
          // horizontal triangles of one face (a box top, a disc fan) add up: grouped below by shared vertices
          const list = flat.get(k) ?? [];
          flat.set(k, list);
          const v = tri.map((q) => `${q[0].toFixed(4)},${q[1].toFixed(4)},${q[2].toFixed(4)}`);
          const id = [...v].sort().join(' ');
          // the same triangle twice (two runs placing a post at the same corner) is one piece
          if (list.some((o) => o.id === id && o.area === area)) continue;
          list.push({ y: Math.round(top * 1000), area, v, id });
        }
    }
  }
  const tops = new Map<string, number>(single);
  for (const [k, list] of flat) {
    // union triangles at the same level that share a vertex (same face), sum their areas
    const parent = list.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const owner = new Map<string, number>();
    list.forEach((t, i) => {
      for (const v of t.v) {
        const key = `${t.y}|${v}`;
        const j = owner.get(key);
        if (j === undefined) owner.set(key, i);
        else parent[find(i)] = find(j);
      }
    });
    const sum = new Map<number, number>();
    list.forEach((t, i) => sum.set(find(i), (sum.get(find(i)) ?? 0) + t.area));
    let top = tops.get(k) ?? -Infinity;
    for (const [i, area] of sum) if (area >= MIN_TOP_AREA && list[i].y / 1000 > top) top = list[i].y / 1000;
    if (top > -Infinity) tops.set(k, top);
  }
  return tops;
}
