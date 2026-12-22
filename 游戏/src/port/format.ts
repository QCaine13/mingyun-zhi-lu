// Layout <-> file text. toRaw() produces the on-disk shape; formatPort() prints it as stable,
// diff-friendly JSON (one grid row / one object per line). parsePort() is the inverse.
// Array order is always preserved (buildings are seeded by id + variant, so order does not change looks).
import {
  DEFAULT_FLOOR_HEIGHT,
  FORMAT_VERSION,
  LEVEL_CHARS,
  LayoutError,
  autoRidge,
  isAnchoredProp,
  validateLayout,
  type BuildingInput,
  type CellType,
  type NpcInput,
  type PortLayout,
  type PopulationInput,
  type Prop,
  type PropInput,
  type RoutineStep,
  type RawPort,
  type StairsInput,
} from './layout.ts';
import { GROUND_TYPES, propInfo, type PropParamSpec } from './styles.ts';

const CHAR_OF = new Map<string, string>(GROUND_TYPES.map((g) => [g.id, g.char]));
/** Ground types that every formatted file lists in its legend, used or not. */
const CORE_GROUND_TYPES = 5;
const levelChar = (l: number): string => LEVEL_CHARS[l] ?? '?';

/** Back to the file shape, omitting fields that equal their defaults. */
export function toRaw(L: PortLayout): RawPort {
  const legend: Record<string, CellType> = {};
  for (const g of GROUND_TYPES) legend[g.char] = g.id;
  const allWater = Object.values(L.edges).every((e) => e === 'water');
  const raw: RawPort = {
    format: FORMAT_VERSION,
    name: L.name,
    style: L.style,
    ...(allWater ? {} : { edges: { north: L.edges.north, south: L.edges.south, east: L.edges.east, west: L.edges.west } }),
    ...(L.notes ? { notes: L.notes } : {}),
    width: L.width,
    depth: L.depth,
    legend,
    ground: L.ground.map((row) => row.map((t) => CHAR_OF.get(t) ?? '?').join('')),
    elevationStep: L.elevationStep,
    elevation: L.levels.map((row) => row.map(levelChar).join('')),
    stairs: L.stairs.map((s): StairsInput => ({ x: s.x, z: s.z, rise: s.rise, height: s.height })),
    buildings: L.buildings.map((b): BuildingInput => {
      const o: BuildingInput = { id: b.id } as BuildingInput;
      if (b.name !== undefined) o.name = b.name;
      o.kind = b.kind;
      if (b.style !== undefined) o.style = b.style;
      o.x = b.x;
      o.z = b.z;
      o.w = b.w;
      o.d = b.d;
      o.floors = b.floors;
      if (b.floorHeight !== DEFAULT_FLOOR_HEIGHT) o.floorHeight = b.floorHeight;
      o.roof = b.roof;
      if (b.ridge !== autoRidge(b.w, b.d)) o.ridge = b.ridge;
      o.roofTile = b.roofTile;
      o.wall = b.wall;
      o.door = b.door;
      o.litWindows = b.litWindows;
      if (b.features.length) o.features = [...b.features];
      if (b.variant !== 0) o.variant = b.variant;
      return o;
    }),
    props: L.props.map(propRaw),
    npcs: L.npcs.map((n): NpcInput => {
      // label right after the id (absent = not written: older files stay byte-identical)
      const o: NpcInput = n.label !== undefined ? { id: n.id, label: n.label, x: n.x, z: n.z, facing: n.facing, palette: n.palette } : { id: n.id, x: n.x, z: n.z, facing: n.facing, palette: n.palette };
      if (n.archetype !== undefined) o.archetype = n.archetype;
      if (n.routine) o.routine = n.routine.map(stepRaw);
      return o;
    }),
    ...(L.zones.length ? { zones: L.zones.map((z) => ({ id: z.id, label: z.label, tags: [...z.tags], rects: z.rects.map((r) => ({ x: r.x, z: r.z, w: r.w, d: r.d })) })) } : {}),
    ...(L.spots.length ? { spots: L.spots.map((s) => ({ id: s.id, kind: s.kind, ...(s.label ? { label: s.label } : {}), ...(s.prop ? { prop: { ...s.prop, ...(s.prop.at ? { at: [s.prop.at[0], s.prop.at[1]] as [number, number] } : {}) } } : s.building ? { building: { ...s.building } } : { x: s.x, z: s.z }), ...(s.facing ? { facing: s.facing } : {}) })) } : {}),
    ...(L.population.length
      ? {
          population: L.population.map((q): PopulationInput => {
            const o: PopulationInput = { id: q.id, archetype: Array.isArray(q.archetype) ? [...q.archetype] : q.archetype, zone: q.zone, count: { ...q.count } };
            if (q.seed !== 0) o.seed = q.seed;
            if (q.routineOverride) o.routineOverride = q.routineOverride.map(stepRaw);
            return o;
          }),
        }
      : {}),
    spawn: { x: L.spawn.x, z: L.spawn.z },
  };
  return raw;
}

/** A routine step in file key order (when, do, then the verb's fields). */
function stepRaw(s: RoutineStep): RoutineStep {
  const o: RoutineStep = { when: s.when, do: s.do };
  for (const k of ['target', 'then', 'zone', 'at', 'from', 'to', 'item', 'pause', 'path', 'facing'] as const) if (s[k] !== undefined) (o as unknown as Record<string, unknown>)[k] = Array.isArray(s[k]) ? JSON.parse(JSON.stringify(s[k])) : s[k];
  return o;
}

/**
 * File shape of a prop: id first, type, x, z (not for wall / roof / span props, whose anchors
 * place them), the declared parameters in declaration order (PropParamSpec.write decides whether a
 * default value is written), then rot / attach / span.
 */
function propRaw(p: Prop): PropInput {
  const info = propInfo(p.type);
  const out: Record<string, unknown> = {};
  if (p.id !== undefined) out.id = p.id;
  if (p.label !== undefined) out.label = p.label;
  out.type = p.type;
  if (!isAnchoredProp(p)) {
    out.x = p.x;
    out.z = p.z;
  }
  for (const s of info.params) {
    const v = p[s.id];
    if (v === undefined || (s.write === 'non-default' && v === paramDefault(s, p))) continue;
    out[s.id] = v;
  }
  if (p.rot !== undefined) out.rot = p.rot;
  if (p.attach !== undefined) out.attach = { ...p.attach };
  if (p.span !== undefined) out.span = [{ ...p.span[0] }, { ...p.span[1] }];
  return out as PropInput;
}

/** Default of a declared parameter for this prop (defaultBy reads the other parameter's value). */
export function paramDefault(s: PropParamSpec, p: Record<string, unknown>): string | number {
  if (s.defaultBy) {
    const v = s.defaultBy.values[String(p[s.defaultBy.param])];
    if (v !== undefined) return v;
  }
  return s.default;
}

/** Single-line JSON in the house style: `{ "a": 1, "b": [1, 2] }`. */
function inline(v: unknown): string {
  if (Array.isArray(v)) return v.length ? `[${v.map(inline).join(', ')}]` : '[]';
  if (v !== null && typeof v === 'object') {
    const e = Object.entries(v).filter(([, x]) => x !== undefined);
    return e.length ? `{ ${e.map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(', ')} }` : '{}';
  }
  return JSON.stringify(v);
}

/** Stable, diff-friendly pretty JSON with a trailing newline. */
export function formatPort(L: PortLayout): string {
  const raw = toRaw(L) as unknown as Record<string, unknown>;
  // legend: the original five ground types always (stable files), later registry additions only when used
  const used = new Set(L.ground.flat());
  raw.legend = Object.fromEntries(GROUND_TYPES.filter((g, i) => i < CORE_GROUND_TYPES || used.has(g.id)).map((g) => [g.char, g.id]));
  const lines: string[] = [];
  const entries = Object.entries(raw).filter(([, v]) => v !== undefined);
  entries.forEach(([k, v], i) => {
    const comma = i < entries.length - 1 ? ',' : '';
    const head = `  ${JSON.stringify(k)}: `;
    if (Array.isArray(v) && v.length) {
      lines.push(`${head}[`);
      v.forEach((item, j) => lines.push(`    ${inline(item)}${j < v.length - 1 ? ',' : ''}`));
      lines.push(`  ]${comma}`);
    } else lines.push(`${head}${inline(v)}${comma}`);
  });
  return `{\n${lines.join('\n')}\n}\n`;
}

/** JSON.parse + validateLayout. JSON syntax errors are reported as a LayoutError. */
export function parsePort(text: string): PortLayout {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new LayoutError([`invalid JSON: ${e instanceof Error ? e.message : String(e)}`]);
  }
  return validateLayout(raw);
}
