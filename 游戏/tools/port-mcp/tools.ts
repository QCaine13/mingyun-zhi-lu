// The tool table shared by the MCP server (server.ts) and the CLI (cli.ts).
// Each tool = name + description + zod input schema (built from the registries at load time)
// + an async handler(args, ctx) returning MCP content blocks. No stdout output here.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { CAMERA_PITCH_DEG, DENSITY_TARGETS, HERO_HEIGHT, HIDE_PER_UNIT, STEP_LIMIT, WARNING_KEYS, analyzeLayout, densityHeadroom, headroomGrid, preciseFindings, type Analysis, type DensityStats, type LayoutStats } from '../../src/port/analyze.ts';
import { parsePort } from '../../src/port/format.ts';
import {
  BOAT_BEAM,
  spotPlace,
  BOAT_LENGTH,
  DEFAULT_ELEVATION_STEP,
  DEFAULT_FLOOR_HEIGHT,
  DEFAULT_STAIRS_HEIGHT,
  MAX_CRATE_STACK,
  MAX_ELEVATION_STEP,
  MAX_FLOORS,
  MAX_FLOOR_HEIGHT,
  MAX_STAIRS_HEIGHT,
  MIN_ELEVATION_STEP,
  MIN_FLOOR_HEIGHT,
  MIN_STAIRS_HEIGHT,
  LayoutError,
  MAX_BUILDING_SIZE,
  MAX_GRID,
  MAX_LEVEL,
  MAX_VARIANT,
  MIN_GRID,
  type CellType,
  type PortLayout,
  type StyleId,
  type Edges,
  NPC_BUDGETS,
  REF_ID_RE,
  ROUTINE_LIMITS,
  FORMAT_VERSION,
  V3_ENABLED,
  v3Enabled,
  type V3Feature,
  ANCHOR_LIMITS,
  NPC_LABEL_MAX,
  isAnchoredProp,
  isPoleAnchor,
  isPropAnchor,
  type Prop,
} from '../../src/port/layout.ts';
import { OpError, applyOps, createPort, occupancy, type PortOp } from '../../src/port/ops.ts';
import {
  AWNINGS,
  BOAT_KINDS,
  BUILDING_FEATURES,
  BUILDING_KINDS,
  EDGE_TYPES,
  FACINGS,
  GROUND_TYPES,
  NPC_PALETTES,
  PROP_CATEGORIES,
  PLACEMENT_KINDS,
  propTypes,
  RISES,
  ROOF_TILES,
  ROOF_TYPES,
  PROP_OCCLUDER_BY_STYLE,
  SAIL_STATES,
  SIDES,
  STYLES,
  TREE_VARIANTS,
  WALL_STYLES,
  ids,
  ATTACH_SIDES,
  CARRY_ITEMS,
  npcArchetypes,
  PERIODS,
  PROP_ROTATIONS,
  ROUTINE_VERBS,
  SPOT_KINDS,
  TARGET_KINDS,
  ZONE_TAGS,
} from '../../src/port/styles.ts';
import { renderTextMap, spotWhere } from '../../src/port/textmap.ts';
import { MAX_FRAMES } from '../vitePortsPlugin.ts';
import { formatPropDef } from '../../src/props/format.ts';
import { PROP_DEF_OP_NAMES, PropDefOpError, applyPropDefOps, createPropDef, duplicatePropDef, type PropDefOp } from '../../src/props/ops.ts';
import { PROP_ATLAS } from '../../src/art/propAtlasLayout.ts';
import { ATLAS_SIZED_SHAPES, CELL_PARAMS, DECAL_NORMALS, DEF_LIMITS, EMITTER_KINDS, PART_SHAPES, PIVOTS, PROP_BUDGETS, PROP_MATERIALS, PROP_MOTIONS, PropDefError, type PlacementDef, type PropDef } from '../../src/props/types.ts';
import { checkPropDef } from '../../src/props/validate.ts';
import { ContentInUseError, NPCS_DIR, deleteContent, portsUsingArchetype, syncNpcRegistry } from '../contentFiles.ts';
import { formatNpcDef } from '../../src/npc/defs/format.ts';
import { NPC_DEF_OP_NAMES, NpcDefOpError, applyNpcDefOps, createNpcDef, duplicateNpcDef, type NpcDefOp } from '../../src/npc/defs/ops.ts';
import { NPC_DEF_LIMITS, NpcDefError, ZONE_TOKEN, type NpcDef } from '../../src/npc/defs/types.ts';
import { checkNpcDef, coreDifferences } from '../../src/npc/defs/validate.ts';
import { ContentConflictError, ContentInvalidError, PROPS_DIR, listContent, portsBrokenByDef, propSyncProblems, readContent, syncPropRegistry, writeContent } from '../contentFiles.ts';
import { checkProp, summarize as summarizeProp } from '../prop-check/check.ts';
import { measure } from '../prop-check/geometry.ts';
import { PORTS_DIR, PortConflictError, isValidPortId, listPorts, readPort, revOf, writePort } from '../portFiles.ts';
import { checkPort, summarize } from '../port-check/check.ts';
import { NPC_CHECK_ACCEPTANCE, NPC_CHECK_DEFAULTS, checkNpcs, summarize as summarizeNpcs } from '../npc-check/check.ts';
import { designGuide } from './guide.ts';
import { renderPreview } from './preview.ts';
import { absentStyles, defaultPropStyle, renderPropPreview } from './propPreview.ts';
import { propDef } from '../../src/props/registry.ts';
import { STAGE_ID, buildStage } from './propStage.ts';

// ---------------- context / results ----------------
export interface ToolContext {
  /** directory holding <id>.json port files */
  portsDir: string;
  /** directory holding <id>.json prop definition files (default src/content/props) */
  propsDir?: string;
  /** directory holding <id>.json NPC archetype files (default src/content/npcs) */
  npcsDir?: string;
  /** base URL of the Vite dev server (for screenshot_port) */
  devUrl: string;
  /** screenshot request timeout in ms */
  screenshotTimeoutMs?: number;
}

/** Context from the environment: QIMINGXING_PORTS_DIR, QIMINGXING_PROPS_DIR, QIMINGXING_DEV_URL. */
export function contextFromEnv(env: NodeJS.ProcessEnv = process.env): ToolContext {
  return {
    portsDir: env.QIMINGXING_PORTS_DIR || PORTS_DIR,
    propsDir: env.QIMINGXING_PROPS_DIR || PROPS_DIR,
    npcsDir: env.QIMINGXING_NPCS_DIR || NPCS_DIR,
    devUrl: (env.QIMINGXING_DEV_URL || 'http://127.0.0.1:5173').replace(/\/+$/, ''),
  };
}

export type Content = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string };
export interface ToolResult {
  [key: string]: unknown;
  content: Content[];
  isError?: boolean;
}
const text = (t: string): ToolResult => ({ content: [{ type: 'text', text: t }] });
const fail = (t: string): ToolResult => ({ content: [{ type: 'text', text: `ERROR: ${t}` }], isError: true });

export interface ToolDef {
  name: string;
  description: string;
  schema: z.ZodObject;
  readOnly: boolean;
  run: (args: Record<string, unknown>, ctx: ToolContext) => Promise<ToolResult>;
}
function tool<S extends z.ZodObject>(d: { name: string; description: string; schema: S; readOnly: boolean; run: (args: z.output<S>, ctx: ToolContext) => Promise<ToolResult> | ToolResult }): ToolDef {
  return {
    name: d.name,
    description: d.description,
    schema: d.schema,
    readOnly: d.readOnly,
    run: async (args, ctx) => {
      try {
        // the prop registry = code core + the definition files of this context (cheap when unchanged)
        syncPropRegistry(ctx.propsDir ?? PROPS_DIR);
        syncNpcRegistry(ctx.npcsDir ?? NPCS_DIR);
        return await d.run(args as z.output<S>, ctx);
      } catch (e) {
        return errorResult(e);
      }
    },
  };
}

// ---------------- schemas (from the registries) ----------------
type NonEmpty<T> = [T, ...T[]];
const enumOf = <R extends { readonly id: string }>(reg: readonly R[], what: string) =>
  z.enum(ids(reg) as unknown as NonEmpty<string>).describe(what);
const numEnumOf = <R extends { readonly id: number; readonly label: string }>(reg: readonly R[], what: string) =>
  z.union(reg.map((r) => z.literal(r.id)) as unknown as NonEmpty<z.ZodLiteral<number>>).describe(`${what}: ${reg.map((r) => `${r.id}=${r.label}`).join(', ')}`);

const int = () => z.number().int();
/** styles with a kit (registry `ready`): what preview_prop / animate_prop can build */
const readyStyleIds = () => STYLES.filter((x) => x.ready).map((x) => x.id);
const READY_STYLE_IDS = readyStyleIds() as [string, ...string[]];
const RegionSchema = z
  .strictObject({ x: int(), z: int(), w: int().min(1), d: int().min(1) })
  .describe('cell rectangle: columns x..x+w-1, rows z..z+d-1 (x east, z south, row 0 = north edge)');
const portId = () => z.string().describe('port id = file name without .json: lowercase a-z, 0-9 and "-", starting with a letter/digit, max 64 chars');

const Ground = () => enumOf(GROUND_TYPES, 'ground type');
const groundEdit = {
  ground: Ground().optional(),
  level: int().min(0).max(MAX_LEVEL).optional().describe(`absolute level 0..${MAX_LEVEL} (height = level * elevationStep)`),
  levelDelta: int().optional().describe('relative level change (result clamped to 0..35); exclusive with level'),
  skipOccupied: z
    .boolean()
    .optional()
    .describe('skip (instead of failing on) cells that would become invalid: water under a building/prop/npc/stairs/spawn/functional door cell, or land under a boat centre'),
};
const CellRef = z.strictObject({ x: int(), z: int() }).describe('the cell {x, z} where the object is (boats: the cell containing the centre)');

const buildingFields = {
  id: z.string().min(1).describe('unique id (default: first free b1, b2, ...)'),
  name: z.string().describe('display label'),
  kind: enumOf(BUILDING_KINDS, `building kind (functional: ${BUILDING_KINDS.filter((k) => k.functional).map((k) => k.id).join(',')}) default house`),
  style: enumOf(STYLES, 'architectural style override (omit to inherit the port style)'),
  x: int().describe('footprint west column'),
  z: int().describe('footprint north row'),
  w: int().min(1).max(MAX_BUILDING_SIZE).describe('footprint width in cells (east-west)'),
  d: int().min(1).max(MAX_BUILDING_SIZE).describe('footprint depth in cells (north-south)'),
  floors: int().describe(`1..${MAX_FLOORS} (addBuilding default 2); each floor ~${DEFAULT_FLOOR_HEIGHT} units hides ~${(DEFAULT_FLOOR_HEIGHT * HIDE_PER_UNIT).toFixed(1)} more cells north of the building at yaw 0`),
  floorHeight: z.number().describe(`world units per floor ${MIN_FLOOR_HEIGHT}..${MAX_FLOOR_HEIGHT} (default ${DEFAULT_FLOOR_HEIGHT})`),
  roof: enumOf(ROOF_TYPES, 'roof (addBuilding default gable)'),
  ridge: z.enum(['x', 'z']).describe('gable ridge axis (default: along the longer side)'),
  roofTile: enumOf(ROOF_TILES, 'roof tile (default terracotta)'),
  wall: enumOf(WALL_STYLES, 'wall material (addBuilding default plaster)'),
  door: enumOf(SIDES, 'door side (default south = visible to the camera)'),
  litWindows: z.boolean().describe('windows glow at night (default false)'),
  features: z.array(enumOf(BUILDING_FEATURES, 'feature')).describe('decorative features, no duplicates'),
  variant: int().min(0).max(MAX_VARIANT).describe(`0..${MAX_VARIANT} variation seed`),
};
type Shape = Record<string, z.ZodType>;
const optionalAll = (s: Shape) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.optional()]));
const patchAll = (s: Shape) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.nullable().optional()]));
const BuildingInputSchema = z.strictObject({
  ...optionalAll(buildingFields),
  x: buildingFields.x,
  z: buildingFields.z,
  w: buildingFields.w,
  d: buildingFields.d,
});
/** zone / npc / spawner / spot / prop ids */
const refId = (what: string) => z.string().regex(REF_ID_RE).describe(`${what}: lowercase a-z, 0-9, "-"`);
const anchorFields = { side: enumOf(ATTACH_SIDES, 'wall side'), t: z.number().min(0).max(1).describe('0..1 along the wall / face (west->east / north->south)'), h: z.number().min(0).describe('height above the building base (prop faces: above the piece\'s ground)') };
const WallAnchorSchema = z.union([
  z.strictObject({ building: z.string(), ...anchorFields }).describe('a building wall / roof'),
  z.strictObject({ prop: z.string().describe('id of a wall / gate / tower piece'), ...anchorFields }).describe('a face of a fortification prop'),
  z.strictObject({ at: z.array(int()).length(2).describe('[x, z] of a wall / gate / tower piece (ops turn it into {prop: id}, giving the piece an id if it has none)'), ...anchorFields }),
]);
const SpanAnchorSchema = z.union([WallAnchorSchema, z.strictObject({ x: int(), z: int(), h: z.number().min(0) }).describe('a pole on cell x,z')]);
const TargetSchema = z.string().describe(`"<kind>:<ref>", kind ${TARGET_KINDS.map((k) => k.id).join('|')} (zone:<zone id>, door:<building id>, prop:<prop id>, spot:<spot id>, edge:<side>)`);
const RoutineStepSchema = z
  .strictObject({
    when: z.enum([...ids(PERIODS), '*'] as unknown as NonEmpty<string>).describe(`period ${ids(PERIODS).join('|')} or * (every period without its own step); one step per period`),
    do: enumOf(ROUTINE_VERBS, `verb (enabled now: ${ROUTINE_VERBS.filter((v) => V3_ENABLED[`verb:${v.phase}` as V3Feature]?.enabled).map((v) => v.id).join(', ')})`),
    target: TargetSchema.optional().describe('goto'),
    then: z.literal('enter').optional().describe('goto a door: then disappear inside'),
    zone: z.string().optional().describe('wander / patrol / lightLanterns; work / talk / sit: any free spot (talk: a partner) in this zone'),
    at: TargetSchema.optional().describe('idle (any target); work / talk / sit: "spot:<id>"'),
    from: TargetSchema.optional().describe('carry'),
    to: TargetSchema.optional().describe('carry'),
    item: enumOf(CARRY_ITEMS, 'carry: item').optional(),
    pause: z.array(z.number().min(0)).length(2).optional().describe('[min, max] seconds between moves'),
    path: z.array(z.array(int()).length(2)).optional().describe('patrol waypoints [[x, z], …]'),
    facing: enumOf(FACINGS, 'facing').optional(),
  })
  .describe('idle {at?, facing?, pause?}; wander {zone, pause?}; goto {target, then?}; patrol {zone | path, pause?}; carry {from, to, item?}; absent {}; work {at spot | zone, facing?, pause?}; talk {at spot | zone, pause?}; sit {at spot | zone, pause?}; lightLanterns {zone}');
const RoutineSchema = z.array(RoutineStepSchema).min(1).max(ROUTINE_LIMITS.maxSteps);
const ZoneSchema = z.strictObject({
  id: refId('zone id'),
  label: z.string().min(1).describe('display name (Chinese is fine)'),
  tags: z.array(enumOf(ZONE_TAGS, 'zone tag')).optional(),
  rects: z.array(RegionSchema).min(1).max(64).describe('union of cell rectangles, inside the grid'),
});
const periodCounts = z.strictObject(Object.fromEntries(ids(PERIODS).map((k) => [k, int().min(0).max(NPC_BUDGETS.perSpawner).optional()])));
const PopulationSchema = z.strictObject({
  id: refId('spawner id'),
  archetype: z.union([z.string().describe('archetype id (list_npc_defs)'), z.array(z.string()).min(1)]).describe('one archetype or a list (list_npc_defs: the code core + archetype files)'),
  zone: z.string().describe('zone id'),
  count: periodCounts.describe('headcount per period (missing = 0)'),
  seed: int().min(0).optional(),
  routineOverride: RoutineSchema.optional(),
});
const SpotSchema = z
  .strictObject({
    id: refId('spot id'),
    kind: enumOf(SPOT_KINDS, 'spot kind (work uses work/sell/load/fetch-water/guard/look-out/pray, talk uses talk, sit uses sit)'),
    label: z.string().min(1).max(40).optional().describe('zh display name'),
    x: int().optional().describe('a free cell (with z): the agent stands at x + 0.5, z + 0.5'),
    z: int().optional(),
    prop: z
      .strictObject({ at: z.array(int()).length(2).optional().describe('[x, z] of a cell / rect prop'), id: z.string().optional().describe('prop id'), side: enumOf(SIDES, 'which side of the prop (default: sell spots the first free of east / west (alternating with the prop column), south, north; other kinds south, east, west, north)').optional() })
      .optional()
      .describe('beside a cell / rect prop (a stall keeper, a bench seat): the cell on that side; faces the prop (a seat faces away)'),
    building: z.strictObject({ id: z.string(), side: enumOf(SIDES, 'wall'), t: z.number().min(0).max(1).optional().describe('0..1 along the wall (default 0.5)') }).optional().describe('in front of a building face: the cell just outside that wall; faces away from it'),
    facing: enumOf(FACINGS, 'facing (default: see prop / building)').optional(),
  })
  .describe('an activity point: exactly one of {x, z}, prop, building');
const propFields = {
  type: z.string().describe('prop type: a code-core type or a definition file (list_registries propTypes / list_prop_defs)'),
  x: z.number().describe('cell column (integer; rect: the north-west cell) — free-water props / boats: float centre x; wall / roof / span props: omit'),
  z: z.number().describe('cell row (integer; rect: the north-west cell) — free-water props / boats: float centre z; wall / roof / span props: omit'),
  stack: int().min(1).max(MAX_CRATE_STACK).describe(`crate: stack height 1..${MAX_CRATE_STACK}`),
  variant: numEnumOf(TREE_VARIANTS, 'tree variant'),
  awning: enumOf(AWNINGS, 'stall awning colour'),
  length: z.number().describe(`boat length ${BOAT_LENGTH.min}..${BOAT_LENGTH.max} (default: from kind)`),
  beam: z.number().describe(`boat beam ${BOAT_BEAM.min}..${BOAT_BEAM.max} (default: from kind)`),
  heading: z.enum(['x', 'z']).describe('boat long axis (default x)'),
  kind: enumOf(BOAT_KINDS, `boat ship type (default skiff); sets the default length/beam: ${BOAT_KINDS.map((k) => `${k.id} ${k.length}x${k.beam}`).join(', ')}`),
  sails: enumOf(SAIL_STATES, 'boat sails (default furled)'),
  id: refId('prop id (format 3; lets routines and spots refer to the prop, addressable as {id})'),
  label: z.string().min(1).max(NPC_LABEL_MAX).describe('zh display name of a prop with an id (e.g. "北门", "海关吊车"; optional; shown by get_port and the designer)'),
  rot: z.union(PROP_ROTATIONS.map((r) => z.literal(r.id)) as unknown as NonEmpty<z.ZodLiteral<number>>).describe('rotation in degrees (cell / rect / roof types whose definition allows it; rect 90/270 swap w and d)'),
  attach: WallAnchorSchema.describe('wall / roof props: {building | prop | at, side, t 0..1, h} (omit x, z; addProp gives the prop an id)'),
  span: z.array(SpanAnchorSchema).length(2).describe('span props: two anchors, each a wall {building | prop | at, side, t, h} or a pole {x, z, h} (omit x, z)'),
};
/** loose: any parameter a definition declares is a top-level field too (validation checks them) */
const PropInputSchema = z.looseObject({ ...optionalAll(propFields), type: propFields.type }).describe('a prop: type, placement fields and the parameters its type declares (list_prop_defs / get_prop_def show them)');
const stairsFields = {
  x: int(),
  z: int(),
  rise: enumOf(RISES, 'uphill direction'),
  height: z.number().describe(`total rise in world units ${MIN_STAIRS_HEIGHT}..${MAX_STAIRS_HEIGHT} (default ${DEFAULT_STAIRS_HEIGHT}); every valid staircase is climbable`),
};
const StairsInputSchema = z.strictObject({ ...stairsFields, height: stairsFields.height.optional() });
const npcFields = {
  id: refId('npc id (addNpc generates npc-N when omitted)'),
  label: z.string().min(1).max(NPC_LABEL_MAX).describe('zh display name of this character (e.g. "点灯人若昂"; optional)'),
  x: z.number().describe('cell column (stands at x + 0.5); fractions GATED until N1'),
  z: z.number().describe('cell row (stands at z + 0.5)'),
  facing: enumOf(FACINGS, 'facing (default down)'),
  palette: enumOf(NPC_PALETTES, 'palette (default teal)'),
  archetype: z.string().describe('archetype id (list_npc_defs; default sailor)'),
  routine: RoutineSchema.describe('what the NPC does per period; omit = stands here all day'),
};
const NpcInputSchema = z.strictObject({ ...optionalAll(npcFields), x: npcFields.x, z: npcFields.z });
const Address = { at: CellRef.optional(), id: z.string().optional().describe('address by id instead of at') };
const EdgesSchema = z.strictObject(Object.fromEntries(ids(SIDES).map((s) => [s, enumOf(EDGE_TYPES, 'edge').optional()]))).describe('what lies beyond each side: water|land');

const OpSchema = z.discriminatedUnion('op', [
  z
    .strictObject({
      op: z.literal('paint'),
      rect: RegionSchema.optional(),
      line: z
        .strictObject({ x0: int(), z0: int(), x1: int(), z1: int(), width: int().min(1).optional().describe('square brush size (default 1)') })
        .optional()
        .describe('Bresenham line from (x0,z0) to (x1,z1)'),
      cells: z.array(z.array(int()).length(2)).optional().describe('explicit list of [x, z] pairs'),
      ...groundEdit,
    })
    .describe('BULK: set ground and/or level on exactly one of rect | line | cells (clipped to the grid). Needs ground, level or levelDelta.'),
  z
    .strictObject({ op: z.literal('fill'), x: int(), z: int(), sameLevel: z.boolean().optional().describe('also require the start cell level'), ...groundEdit })
    .describe('BULK: flood fill (4-connected) from x,z over cells of the same ground type, applying ground/level'),
  z.strictObject({ op: z.literal('addBuilding'), building: BuildingInputSchema }),
  z.strictObject({ op: z.literal('updateBuilding'), id: z.string(), patch: z.strictObject(patchAll(buildingFields)).describe('fields to change; null clears an optional field') }),
  z.strictObject({ op: z.literal('removeBuilding'), id: z.string() }).describe('also removes every prop hung on the building (attach / span); the result lists them'),
  z.strictObject({ op: z.literal('addProp'), prop: PropInputSchema }),
  z.strictObject({ op: z.literal('updateProp'), ...Address, patch: z.looseObject(patchAll(propFields)).describe('fields to change (null clears); a type change drops the parameters the new type does not declare') }).describe('address a cell / rect / free prop by at (any cell it occupies) or id; wall / roof / span props by id'),
  z.strictObject({ op: z.literal('removeProp'), ...Address }),
  z.strictObject({ op: z.literal('addStairs'), stairs: StairsInputSchema }),
  z.strictObject({ op: z.literal('updateStairs'), at: CellRef, patch: z.strictObject(patchAll(stairsFields)) }),
  z.strictObject({ op: z.literal('removeStairs'), at: CellRef }),
  z.strictObject({ op: z.literal('addNpc'), npc: NpcInputSchema }),
  z.strictObject({ op: z.literal('updateNpc'), ...Address, patch: z.strictObject(patchAll(npcFields)) }),
  z.strictObject({ op: z.literal('removeNpc'), ...Address }),
  z.strictObject({ op: z.literal('addZone'), zone: ZoneSchema }).describe('named area (format 3): union of rects with tags'),
  z.strictObject({ op: z.literal('updateZone'), id: z.string(), patch: z.strictObject(patchAll(ZoneSchema.shape)) }),
  z.strictObject({ op: z.literal('removeZone'), id: z.string() }).describe('fails while a spawner or routine still refers to the zone'),
  z.strictObject({ op: z.literal('addPopulation'), population: PopulationSchema }).describe('crowd spawner: headcount per period of archetypes inside a zone'),
  z.strictObject({ op: z.literal('updatePopulation'), id: z.string(), patch: z.strictObject(patchAll(PopulationSchema.shape)) }),
  z.strictObject({ op: z.literal('removePopulation'), id: z.string() }),
  z.strictObject({ op: z.literal('addSpot'), spot: SpotSchema }).describe('activity point for work / talk / sit steps (removed with the building or prop it is bound to)'),
  z.strictObject({ op: z.literal('updateSpot'), id: z.string(), patch: z.strictObject(patchAll(SpotSchema.shape)) }),
  z.strictObject({ op: z.literal('removeSpot'), id: z.string() }),
  z.strictObject({ op: z.literal('setSpawn'), x: z.number(), z: z.number() }).describe('player spawn (floats; x.5 = cell centre) on a free land cell'),
  z.strictObject({ op: z.literal('erase'), rect: RegionSchema }).describe('BULK: remove every building overlapping rect and every prop/npc/stairs inside it (ground untouched)'),
  z
    .strictObject({
      op: z.literal('resize'),
      width: int(),
      depth: int(),
      dx: int().optional().describe('shift existing content east by dx (negative = crop west)'),
      dz: int().optional().describe('shift existing content south by dz'),
      ground: Ground().optional().describe('ground for new cells (default water)'),
      level: int().optional().describe('level for new cells (default 0)'),
    })
    .describe(`BULK: change grid size (${MIN_GRID}..${MAX_GRID}); objects falling outside make it fail`),
  z.strictObject({
    op: z.literal('setMeta'),
    name: z.string().optional(),
    style: enumOf(STYLES, 'port style').optional(),
    edges: EdgesSchema.optional(),
    notes: z.string().optional().describe('design intent, sources, todo'),
    elevationStep: z.number().optional().describe(`world units per level (default ${DEFAULT_ELEVATION_STEP})`),
  }),
]);

// ---------------- helpers ----------------
function errorResult(e: unknown): ToolResult {
  if (e instanceof NpcDefOpError) return fail(`${e.message}\nThe whole batch was rejected and nothing was written. Fix op[${e.opIndex}] and resend the batch.`);
  if (e instanceof NpcDefError) return fail(`invalid archetype definition (${e.problems.length} problem(s)), nothing written:\n  - ${e.problems.join('\n  - ')}`);
  if (e instanceof PropDefOpError) return fail(`${e.message}\nThe whole batch was rejected and nothing was written. Fix op[${e.opIndex}] and resend the batch.`);
  if (e instanceof PropDefError || e instanceof ContentInvalidError) return fail(`invalid prop definition (${e.problems.length} problem(s)), nothing written:\n  - ${e.problems.join('\n  - ')}`);
  if (e instanceof ContentConflictError) return fail(`${e.message}. Current rev: ${e.currentRev ?? '(none)'}. Someone else changed the file: re-read it (get_prop_def) and redo your edit against the new rev.`);
  if (e instanceof OpError) {
    return fail(`${e.message}\nThe whole batch was rejected and nothing was written (ops before op[${e.opIndex}] are not kept either). Fix op[${e.opIndex}] and resend the batch.`);
  }
  if (e instanceof PortConflictError)
    return fail(`${e.message}. Current rev: ${e.currentRev ?? '(none)'}. Someone else (e.g. the designer UI) changed the file: re-read it with get_port and redo your edit against the new rev.`);
  if (e instanceof LayoutError) return fail(`invalid layout (${e.problems.length} problem(s)):\n  - ${e.problems.join('\n  - ')}`);
  if (e instanceof z.ZodError) return fail(`invalid arguments:\n${z.prettifyError(e)}`);
  const err = e as NodeJS.ErrnoException;
  if (err?.code === 'ENOENT') return fail(`port not found (${err.path ?? ''}). Use list_ports to see existing ids, or create_port.`);
  return fail(e instanceof Error ? e.message : String(e));
}

function checkId(id: string) {
  if (!isValidPortId(id)) throw new Error(`invalid port id "${id}": use lowercase a-z, 0-9 and "-" (max 64 chars, not starting with "-")`);
}

function load(id: string, ctx: ToolContext) {
  checkId(id);
  return readPort(id, ctx.portsDir);
}

const MAP_CAP_EDIT = { w: 80, d: 50 };
const MAP_CAP_READ = { w: 128, d: 96 };
type Region = { x: number; z: number; w: number; d: number };

function clip(L: PortLayout, r: Region): Region | null {
  const x0 = Math.max(0, r.x);
  const z0 = Math.max(0, r.z);
  const x1 = Math.min(L.width, r.x + r.w);
  const z1 = Math.min(L.depth, r.z + r.d);
  return x1 > x0 && z1 > z0 ? { x: x0, z: z0, w: x1 - x0, d: z1 - z0 } : null;
}

/**
 * Text map with absolute rulers. The objects layer only lists (and letters) buildings that touch
 * the region, so the legend stays short and letters do not run out on big maps.
 */
export function textMap(L: PortLayout, layer: 'ground' | 'levels' | 'objects' | 'zones', region?: Region, cap = MAP_CAP_READ): string {
  const full = { x: 0, z: 0, w: L.width, d: L.depth };
  const r = clip(L, region ?? full);
  if (!r) return `(region ${region?.x},${region?.z} ${region?.w}x${region?.d} is outside the ${L.width}x${L.depth} grid)\n`;
  let note = '';
  const shown = { ...r, w: Math.min(r.w, cap.w), d: Math.min(r.d, cap.d) };
  if (shown.w < r.w || shown.d < r.d)
    note = `(truncated: showing ${shown.w}x${shown.d} of ${r.w}x${r.d} cells from ${r.x},${r.z}; call render_map with a smaller region for the rest)\n`;
  const isFull = shown.x === 0 && shown.z === 0 && shown.w === L.width && shown.d === L.depth;
  // renderTextMap letters (and lists) only the buildings inside the printed region
  return renderTextMap(L, { layer, region: isFull ? undefined : shown }) + note;
}

/** Bounding box of cells whose content differs; null = nothing changed; 'all' = grid size changed. */
export function changedRegion(a: PortLayout, b: PortLayout): Region | 'all' | null {
  if (a.width !== b.width || a.depth !== b.depth) return 'all';
  const sig = (L: PortLayout) => {
    const occ = occupancy(L);
    // wall / roof / span props occupy no cell: they count at the cell their anchor derives (x, z)
    const hung = new Map<string, string[]>();
    for (const p of L.props) if (isAnchoredProp(p)) hung.set(`${p.x},${p.z}`, [...(hung.get(`${p.x},${p.z}`) ?? []), JSON.stringify(p)]);
    return (x: number, z: number) => {
      const o = occ(x, z);
      const parts: (string | number)[] = [L.ground[z][x], L.levels[z][x], ...(hung.get(`${x},${z}`) ?? [])];
      if (o.building !== undefined) parts.push(JSON.stringify(L.buildings.find((bb) => bb.id === o.building)));
      if (o.prop !== undefined) parts.push(JSON.stringify(L.props[o.prop]));
      if (o.npc !== undefined) parts.push(JSON.stringify(L.npcs[o.npc]));
      if (o.stairs !== undefined) parts.push(JSON.stringify(L.stairs[o.stairs]));
      if (o.spawn) parts.push(`spawn${L.spawn.x},${L.spawn.z}`);
      return parts.join('|');
    };
  };
  const sa = sig(a);
  const sb = sig(b);
  let x0 = Infinity;
  let z0 = Infinity;
  let x1 = -1;
  let z1 = -1;
  for (let z = 0; z < a.depth; z++)
    for (let x = 0; x < a.width; x++)
      if (sa(x, z) !== sb(x, z)) {
        x0 = Math.min(x0, x);
        z0 = Math.min(z0, z);
        x1 = Math.max(x1, x);
        z1 = Math.max(z1, z);
      }
  return x1 < 0 ? null : { x: x0, z: z0, w: x1 - x0 + 1, d: z1 - z0 + 1 };
}

function levelsChanged(a: PortLayout, b: PortLayout): boolean {
  if (a.width !== b.width || a.depth !== b.depth) return true;
  for (let z = 0; z < a.depth; z++) for (let x = 0; x < a.width; x++) if (a.levels[z][x] !== b.levels[z][x]) return true;
  return false;
}

function statsLine(s: LayoutStats): string {
  const kinds = Object.entries(s.buildingKinds).map(([k, n]) => `${k} ${n}`).join(', ');
  const props = Object.entries(s.props).map(([k, n]) => `${k} ${n}`).join(', ');
  const ground = Object.entries(s.ground).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`).join(', ');
  return [
    `stats: ${s.width}x${s.depth} (${s.cells} cells; ${ground})`,
    `  levels ${s.levelMin ?? '-'}..${s.levelMax ?? '-'}; buildings ${s.buildings}${kinds ? ` (${kinds})` : ''}; props ${props || 'none'}; npcs ${s.npcs}; stairs ${s.stairs}`,
    `  walkable ${s.walkableCells}, reachable from spawn ${s.reachableCells} (${(s.reachableFraction * 100).toFixed(1)}%), unreachable ${s.unreachableCells}`,
    densityLine(s.density),
  ].join('\n');
}

/**
 * skipInvalid: applies ops one at a time against the evolving layout (applyOps per op, so each is
 * still validated and atomic on its own); failing ops are skipped and reported. applyOps itself
 * stays all-or-nothing.
 */
function applyLenient(L: PortLayout, ops: readonly PortOp[], notes: string[] = []): { layout: PortLayout; skipped: string[] } {
  const skipped: string[] = [];
  let cur = L;
  ops.forEach((op, i) => {
    try {
      const got: string[] = [];
      cur = applyOps(cur, [op], got);
      notes.push(...got.map((n) => n.replace(/^op\[0\]/, `op[${i}]`)));
    } catch (e) {
      if (!(e instanceof OpError)) throw e;
      skipped.push(`  - op[${i}] (${op.op}): ${e.problems.join('; ')}`);
    }
  });
  return { layout: cur, skipped };
}
const listCapped = (lines: string[], max: number) => (lines.length > max ? [...lines.slice(0, max), `  ... and ${lines.length - max} more`] : lines).join('\n');

function denseLines(d: DensityStats): string {
  if (!d.denseWindows.length) return 'densest windows: none (no buildings)';
  return [
    `densest ${DENSITY_TARGETS.windowSize}x${DENSITY_TARGETS.windowSize} windows (non-overlapping; cap ${Math.round(DENSITY_TARGETS.windowCoverageMax * 100)}%):`,
    ...d.denseWindows.map((w) => `  ${w.x},${w.z}: ${Math.round(w.coverage * 100)}% (${w.footprint}/${w.land}) ${w.buildings.join(', ')}`),
  ].join('\n');
}

const pc = (v: number) => `${Math.round(v * 100)}%`;
function densityLine(d: DensityStats): string {
  const T = DENSITY_TARGETS;
  const mark = (ok: boolean) => (ok ? 'ok' : 'OVER');
  const w = d.worstWindow;
  const doorsHidden = d.doors.filter((x) => x.hiddenYaw0).length;
  const shallow = d.doors.filter((x) => x.forecourt < T.forecourtMin).length;
  const narrow = d.doors.filter((x) => x.corridor < T.corridorMin).length;
  return [
    `density: coverage ${pc(d.coverage)} (target <= ${pc(T.coverageMax)} ${mark(d.coverage <= T.coverageMax + 1e-9)})` +
      (w ? `; worst ${w.w}x${w.d} window ${pc(w.coverage)} at ${w.x},${w.z} (<= ${pc(T.windowCoverageMax)} ${mark(w.coverage <= T.windowCoverageMax + 1e-9)})` : ''),
    `  hidden from the camera (reachable ground): yaw0 ${pc(d.hidden[0])} (<= ${pc(T.hiddenYaw0Max)} ${mark(d.hidden[0] <= T.hiddenYaw0Max + 1e-9)}), yaw90 ${pc(d.hidden[90])}, yaw180 ${pc(d.hidden[180])}, yaw270 ${pc(d.hidden[270])}; half-hero point at yaw0 ${pc(d.heroHiddenYaw0)}`,
    `  functional doors ${d.doors.length}: hidden at yaw0 ${doorsHidden}, forecourt < ${T.forecourtMin}: ${shallow}, corridor < ${T.corridorMin}: ${narrow}; spawn ${d.spawn.hiddenYaw0 ? 'HIDDEN' : 'visible'} at yaw0, corridor ${d.spawn.corridor}${d.tallest ? `; tallest ${d.tallest.id} ${d.tallest.height}u` : ''}`,
  ].join('\n');
}

function warningsText(a: Analysis, max = 15): string {
  if (!a.warnings.length) return 'warnings: none';
  const shown = a.warnings.slice(0, max).map((w) => `  - ${w}`);
  const more = a.warnings.length > max ? `\n  ... and ${a.warnings.length - max} more (validate_port lists all)` : '';
  return `warnings (${a.warnings.length}):\n${shown.join('\n')}${more}`;
}

/** Common tail of every mutating tool: rev, problems/warnings, stats, map of the affected region. */
function editReport(head: string, before: PortLayout | null, after: PortLayout, rev: string): string {
  const a = analyzeLayout(after);
  const out = [head, `rev: ${rev}`, 'problems: none (layout is valid)', warningsText(a), statsLine(a.stats)];
  const changed = before ? changedRegion(before, after) : 'all';
  if (changed === null) out.push('map: no cell content changed (metadata only)');
  else {
    const margin = 2;
    const reg = changed === 'all' ? undefined : { x: changed.x - margin, z: changed.z - margin, w: changed.w + 2 * margin, d: changed.d + 2 * margin };
    out.push(`map of the affected region (objects layer${reg ? ', +2 cell margin' : ''}):`);
    out.push(textMap(after, 'objects', reg, MAP_CAP_EDIT).trimEnd());
    if (before && levelsChanged(before, after)) out.push('levels in that region:', textMap(after, 'levels', reg, MAP_CAP_EDIT).trimEnd());
  }
  return out.join('\n');
}

function portHeader(id: string, L: PortLayout, rev: string): string {
  const edges = Object.entries(L.edges).map(([k, v]) => `${k}=${v}`).join(' ');
  const notes = L.notes ? (L.notes.length > 600 ? `${L.notes.slice(0, 600)}… (${L.notes.length} chars; include json for all)` : L.notes) : '(none)';
  return `port ${id} "${L.name}" ${L.width}x${L.depth} style=${L.style} elevationStep=${L.elevationStep} rev=${rev}\nedges: ${edges}\nnotes: ${notes}\nspawn: ${L.spawn.x},${L.spawn.z}\n${zonesText(L)}`;
}

/** Zones, spawners and fixed NPCs (format 3), compact. */
function zonesText(L: PortLayout, stats?: LayoutStats): string {
  const out: string[] = [];
  if (!L.zones.length) out.push('zones: none');
  else {
    out.push(`zones (${L.zones.length}):`);
    for (const zn of L.zones.slice(0, 40)) {
      const zs = stats?.zones.find((x) => x.id === zn.id);
      out.push(`  ${zn.id} "${zn.label}"${zn.tags.length ? ` [${zn.tags.join(',')}]` : ''} ${zn.rects.map((r) => `${r.w}x${r.d}@${r.x},${r.z}`).join(' + ')}${zs ? ` — ${zs.walkable} walkable, ${zs.reachable} reachable, coverage ${pc(zs.coverage)}` : ''}`);
    }
    if (L.zones.length > 40) out.push(`  … +${L.zones.length - 40} more`);
  }
  if (L.population.length) {
    out.push(`population (${L.population.length} spawner(s)):`);
    for (const q of L.population.slice(0, 40))
      out.push(`  ${q.id}: ${Array.isArray(q.archetype) ? q.archetype.join('/') : q.archetype} in ${q.zone} — ${PERIODS.map((pp) => `${pp.id} ${q.count[pp.id]}`).join(', ')}${q.routineOverride ? `; routine ${q.routineOverride.map((st) => `${st.when}:${st.do}`).join(' ')}` : ''}`);
  }
  // named props (a gate, a crane: props with an id and a zh label)
  const namedProps = L.props.filter((q) => q.label);
  if (namedProps.length) out.push(`named props (${namedProps.length}):`, ...namedProps.slice(0, 40).map((q) => `  ${q.id} "${q.label}" ${q.type}${isAnchoredProp(q) ? '' : ` at ${q.x},${q.z}`}`));
  const withRoutine = L.npcs.filter((n) => n.routine).length;
  if (stats) out.push(`headcount per period (spawners + fixed npcs): ${PERIODS.map((pp) => `${pp.id} ${stats.population.byPeriod[pp.id]}`).join(', ')} (budget ${NPC_BUDGETS.perPort} per port, ${NPC_BUDGETS.perZone} per zone)`);
  out.push(`npcs: ${L.npcs.length} fixed${withRoutine ? `, ${withRoutine} with a routine` : ''}`);
  // the named characters (fixed NPCs with a label)
  for (const n of L.npcs.filter((q) => q.label).slice(0, 40)) out.push(`  ${n.id} "${n.label}" ${n.archetype ?? 'sailor'} at ${n.x},${n.z}${n.routine ? ` — ${n.routine.map((st) => `${st.when}:${st.do}`).join(' ')}` : ''}`);
  // activity spots (phase N4): where work / talk / sit happen
  if (L.spots.length) {
    out.push(`spots (${L.spots.length}):`);
    for (const sp of L.spots.slice(0, 60)) {
      const at = spotPlace(sp, L);
      out.push(`  ${sp.id}${sp.label ? ` "${sp.label}"` : ''} ${sp.kind} ${typeof at === 'string' ? `(${at})` : `on ${at.x},${at.z} facing ${at.facing}`} (${spotWhere(sp)})`);
    }
    if (L.spots.length > 60) out.push(`  … +${L.spots.length - 60} more`);
  }
  return out.join('\n');
}

/** Every prop (optionally those touching a region), one per line: index, id, type, placement, parameters. */
function propsText(L: PortLayout, region?: Region): string {
  const inR = (x: number, z: number) => !region || (x >= region.x && z >= region.z && x < region.x + region.w && z < region.z + region.d);
  const lines: string[] = [];
  L.props.forEach((p: Prop, i) => {
    if (!inR(Math.floor(p.x), Math.floor(p.z))) return;
    const info = propTypes().find((t) => t.id === p.type);
    const params = (info?.params ?? []).map((q) => `${q.id}=${String(p[q.id])}`).join(' ');
    const end = (a: NonNullable<Prop['span']>[number]) => (isPoleAnchor(a) ? `pole ${a.x},${a.z} h=${a.h}` : `${isPropAnchor(a) ? `prop ${a.prop}` : a.building}.${a.side} t=${a.t} h=${a.h}`);
    const where = isAnchoredProp(p) ? (p.attach ? `on ${end(p.attach)}` : p.span ? `span ${end(p.span[0])} -> ${end(p.span[1])}` : '?') : `at ${p.x},${p.z}${p.rot !== undefined ? ` rot ${p.rot}` : ''}`;
    lines.push(`  [${i}]${p.id ? ` ${p.id}` : ''} ${p.type} (${info?.placement ?? '?'}) ${where}${params ? ` ${params}` : ''}`);
  });
  return `props (${lines.length}${region ? ' in region' : ''} of ${L.props.length}; wall / roof / span props are addressed by id):\n${listCapped(lines, 400)}`;
}

// ---------------- registries / limits ----------------
export function registries() {
  return {
    groundTypes: GROUND_TYPES,
    styles: STYLES,
    buildingKinds: BUILDING_KINDS,
    buildingFeatures: BUILDING_FEATURES,
    wallStyles: WALL_STYLES,
    roofTypes: ROOF_TYPES,
    roofTiles: ROOF_TILES,
    /** the merged runtime registry: code core + definition files (traits, placement, params, glyph) */
    propTypes: propTypes(),
    propOccluderByStyle: PROP_OCCLUDER_BY_STYLE,
    propCategories: PROP_CATEGORIES,
    placementKinds: PLACEMENT_KINDS,
    /** prop definition files (format 1): part shapes, motions, emitters, materials, pivots, decal normals, budgets, numeric limits */
    propDefinition: { atlasRegions: PROP_ATLAS, atlasSizedShapes: ATLAS_SIZED_SHAPES, cellParams: CELL_PARAMS, partShapes: PART_SHAPES, motions: PROP_MOTIONS, emitterKinds: EMITTER_KINDS, materials: PROP_MATERIALS, pivots: PIVOTS, decalNormals: DECAL_NORMALS, budgets: PROP_BUDGETS, limits: DEF_LIMITS, ops: PROP_DEF_OP_NAMES },
    propDefs: listContent('props').map((d) => ({ id: d.id, label: d.label, category: d.category, placement: d.placement, builder: d.builder, ...(d.error ? { error: d.error.split('\n')[0] } : {}) })),
    anchorLimits: ANCHOR_LIMITS,
    boatKinds: BOAT_KINDS,
    sailStates: SAIL_STATES,
    treeVariants: TREE_VARIANTS,
    npcPalettes: NPC_PALETTES,
    awnings: AWNINGS,
    sides: SIDES,
    facings: FACINGS,
    rises: RISES,
    edgeTypes: EDGE_TYPES,
    limits: {
      grid: { min: MIN_GRID, max: MAX_GRID },
      level: { min: 0, max: MAX_LEVEL, chars: '0-9a-z (base 36)' },
      elevationStep: { default: DEFAULT_ELEVATION_STEP, min: MIN_ELEVATION_STEP, max: MAX_ELEVATION_STEP },
      walkStepLimit: STEP_LIMIT,
      building: { size: { min: 1, max: MAX_BUILDING_SIZE }, floors: { min: 1, max: MAX_FLOORS }, floorHeight: { min: MIN_FLOOR_HEIGHT, max: MAX_FLOOR_HEIGHT, default: DEFAULT_FLOOR_HEIGHT }, variant: { min: 0, max: MAX_VARIANT } },
      stairs: { height: { min: MIN_STAIRS_HEIGHT, max: MAX_STAIRS_HEIGHT, default: DEFAULT_STAIRS_HEIGHT }, note: 'every valid staircase is climbable' },
      crateStack: { min: 1, max: MAX_CRATE_STACK },
      boat: { length: BOAT_LENGTH, beam: BOAT_BEAM },
      /** LANTERN_RANGE in src/render/lighting.ts (not importable in node: it imports three) */
      lanternLightRange: 10,
    },
    camera: { pitchDeg: CAMERA_PITCH_DEG, hiddenCellsPerUnitHeight: Number(HIDE_PER_UNIT.toFixed(3)), heroHeight: HERO_HEIGHT, yaws: [0, 90, 180, 270] },
    densityTargets: DENSITY_TARGETS,
    // format 3 (docs/6-design): zones, NPC routines, spots, prop placement
    format: { version: FORMAT_VERSION, reads: [1, 2, 3], enabled: V3_ENABLED },
    periods: PERIODS,
    routineVerbs: ROUTINE_VERBS.map((v) => ({ ...v, enabled: v3Enabled(`verb:${v.phase}`) })),
    targetKinds: TARGET_KINDS,
    carryItems: CARRY_ITEMS,
    zoneTags: ZONE_TAGS,
    spotKinds: SPOT_KINDS,
    attachSides: ATTACH_SIDES,
    propRotations: PROP_ROTATIONS,
    /** the merged archetype registry (code core + src/content/npcs files) */
    npcArchetypes: npcArchetypes(),
    npcBudgets: NPC_BUDGETS,
    routineLimits: ROUTINE_LIMITS,
  };
}

// ---------------- screenshot ----------------
const SHOT_HELP =
  'screenshot_port needs the Vite dev server (`npm run dev`, default http://127.0.0.1:5173, override with env QIMINGXING_DEV_URL) AND the game open in a browser tab connected to it. preview_port (schematic PNG) works without them.';

async function screenshot(id: string, body: Record<string, unknown>, ctx: ToolContext): Promise<ToolResult> {
  const url = `${ctx.devUrl}/__ports/${encodeURIComponent(id)}/screenshot`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(ctx.screenshotTimeoutMs ?? 60_000),
    });
  } catch (e) {
    const cause = (e as { cause?: { code?: string } }).cause?.code ?? (e instanceof Error ? e.name : '');
    const why = cause === 'ECONNREFUSED' ? 'connection refused (dev server not running?)' : cause === 'TimeoutError' ? 'timed out' : `request failed (${cause || String(e)})`;
    return fail(`screenshot unavailable: ${url} ${why}. ${SHOT_HELP}`);
  }
  const type = res.headers.get('content-type') ?? '';
  if (res.ok && type.startsWith('image/png')) {
    const buf = Buffer.from(await res.arrayBuffer());
    return { content: [{ type: 'image', data: buf.toString('base64'), mimeType: 'image/png' }, { type: 'text', text: `screenshot of ${id}: ${JSON.stringify(body)} (${buf.length} bytes)` }] };
  }
  let detail = '';
  try {
    const t = await res.text();
    try {
      const j = JSON.parse(t) as { error?: unknown };
      detail = typeof j.error === 'string' ? j.error : t.slice(0, 300);
    } catch {
      detail = t.slice(0, 300);
    }
  } catch {
    /* ignore */
  }
  if (res.status === 503) return fail(`screenshot unavailable (503): ${detail || 'no app tab connected'}. ${SHOT_HELP}`);
  if (res.status === 404) return fail(`screenshot unavailable (404 from ${url}): ${detail || 'endpoint or port not found'}. The dev server may predate the screenshot endpoint, or it does not know this port. ${SHOT_HELP}`);
  return fail(`screenshot failed: HTTP ${res.status} ${type || ''} ${detail}. ${SHOT_HELP}`);
}

// ---------------- the tools ----------------
const COORDS = 'Coordinates: x = column (0 = west edge, grows east), z = row (0 = north edge, grows south); 1 cell = 1 world unit.';
const LayerSchema = z.enum(['ground', 'levels', 'objects', 'zones']);

export const TOOLS: ToolDef[] = [
  tool({
    name: 'get_design_guide',
    description: 'The port design guide: coordinate system, levels/walkability/stairs rules, buildings, props, lanterns, recommended workflow. Read it before your first edit.',
    schema: z.strictObject({}),
    readOnly: true,
    run: () => text(designGuide()),
  }),
  tool({
    name: 'list_registries',
    description: 'All enumerations a layout may use (ground types, styles incl. ready flag, building kinds incl. functional flag, features, wall/roof/tile, prop types = the merged registry (code core + definition files) with placement, traits, parameters and text-map glyphs, prop categories, placement kinds, the prop-definition vocabulary (part shapes, motions, emitters, materials, budgets, limits), the definition library, tree variants, npc palettes, awnings, sides, facings, stairs rises, edge types, all with zh labels) plus numeric limits (grid, levels, building size/floors, stairs heights, boat sizes). JSON.',
    schema: z.strictObject({}),
    readOnly: true,
    run: () => text(JSON.stringify(registries(), null, 1)),
  }),
  tool({
    name: 'list_ports',
    description: 'List port files: id, name, size, style, rev (and an error if a file is invalid).',
    schema: z.strictObject({}),
    readOnly: true,
    run: (_a, ctx) => {
      const ps = listPorts(ctx.portsDir);
      if (!ps.length) return text('no ports yet (create_port)');
      return text(ps.map((p) => (p.error ? `${p.id}  INVALID rev=${p.rev}: ${p.error.split('\n').slice(0, 4).join(' ')}` : `${p.id}  "${p.name}" ${p.width}x${p.depth} style=${p.style} rev=${p.rev}`)).join('\n'));
    },
  }),
  tool({
    name: 'get_port',
    description: `Read a port. include (default ["map","analysis"]): "map" = objects text map (buildings as letters with a legend, prop glyphs, ^v<> stairs uphill, N npc, @ spawn), "levels" = level map (0-9a-z, ~ water), "analysis" = warnings + stats, "props" = every prop (in region) with its placement, anchors and parameters, "json" = the formatted file text (use it as a base for replace_port). region limits the maps (large maps are truncated to ${MAP_CAP_READ.w}x${MAP_CAP_READ.d}). Returns rev — pass it as expectRev when editing. ${COORDS}`,
    schema: z.strictObject({ id: portId(), include: z.array(z.enum(['json', 'map', 'levels', 'analysis', 'props'])).optional(), region: RegionSchema.optional() }),
    readOnly: true,
    run: ({ id, include, region }, ctx) => {
      const { layout: L, text: file, rev } = load(id, ctx);
      const inc = new Set(include?.length ? include : ['map', 'analysis']);
      const out = [portHeader(id, L, rev)];
      if (inc.has('analysis')) {
        const a = analyzeLayout(L);
        out.push(warningsText(a, 30), statsLine(a.stats));
      }
      if (inc.has('map')) out.push(textMap(L, 'objects', region).trimEnd());
      if (inc.has('levels')) out.push(textMap(L, 'levels', region).trimEnd());
      if (inc.has('props')) out.push(propsText(L, region));
      if (inc.has('json')) out.push(`file (${id}.json):\n${file}`);
      return text(out.join('\n'));
    },
  }),
  tool({
    name: 'render_map',
    description: `Monospace text map of one layer: "ground" (legend chars), "levels" (base-36 level per cell, ~ water), "objects" (ground + buildings/props/stairs/npcs/spawn), "zones" (a letter per named zone). Rulers show absolute coordinates; optional region (truncated to ${MAP_CAP_READ.w}x${MAP_CAP_READ.d}). ${COORDS}`,
    schema: z.strictObject({ id: portId(), layer: LayerSchema, region: RegionSchema.optional() }),
    readOnly: true,
    run: ({ id, layer, region }, ctx) => {
      const { layout: L, rev } = load(id, ctx);
      return text(`rev: ${rev}\n${textMap(L, layer, region)}`);
    },
  }),
  tool({
    name: 'create_port',
    description: `Create a new port file (fails if the id exists). Uniform ground (land, default grass) at one level (default 2), no objects, spawn at the centre. Then shape it with apply_ops (e.g. paint water along the south edge). width/depth ${MIN_GRID}..${MAX_GRID}. ${COORDS}`,
    schema: z.strictObject({
      id: portId(),
      name: z.string().min(1).describe('display name (Chinese is fine)'),
      width: int().min(MIN_GRID).max(MAX_GRID).describe('cells east-west'),
      depth: int().min(MIN_GRID).max(MAX_GRID).describe('cells north-south'),
      ground: Ground().optional().describe('initial land ground (not water; default grass)'),
      level: int().min(0).max(MAX_LEVEL).optional().describe('initial level (default 2)'),
      style: enumOf(STYLES, 'port style').optional(),
      edges: EdgesSchema.optional(),
      notes: z.string().optional().describe('design intent and sources'),
    }),
    readOnly: false,
    run: ({ id, name, width, depth, ground, level, style, edges, notes }, ctx) => {
      checkId(id);
      let L = createPort({ name, width, depth, ground: ground as CellType | undefined, level, style: style as StyleId | undefined });
      if (edges || notes !== undefined) L = applyOps(L, [{ op: 'setMeta', edges: edges as Partial<Edges> | undefined, notes }]);
      const w = writePort(id, L, { dir: ctx.portsDir, mustNotExist: true });
      return text(editReport(`created port ${id} "${name}" ${width}x${depth}`, null, L, w.rev));
    },
  }),
  tool({
    name: 'duplicate_port',
    description: 'Copy an existing port to a new id (fails if newId exists), optionally renaming it. Good for experimenting on a copy.',
    schema: z.strictObject({ id: portId(), newId: portId(), name: z.string().min(1).optional() }),
    readOnly: false,
    run: ({ id, newId, name }, ctx) => {
      checkId(newId);
      let { layout: L } = load(id, ctx);
      if (name !== undefined) L = applyOps(L, [{ op: 'setMeta', name }]);
      const w = writePort(newId, L, { dir: ctx.portsDir, mustNotExist: true });
      return text(editReport(`duplicated ${id} -> ${newId} "${L.name}"`, null, L, w.rev));
    },
  }),
  tool({
    name: 'apply_ops',
    description: [
      'Apply a batch of edit ops atomically (all or nothing; every intermediate state must be a valid layout, so order matters: paint land before placing a building on it, remove props before painting water or use skipOccupied).',
      'Bulk ops for big maps: paint {rect:{x,z,w,d} | line:{x0,z0,x1,z1,width?} | cells:[[x,z],...], ground?, level?|levelDelta?, skipOccupied?}; fill {x,z, ground?, level?, sameLevel?} (flood fill); erase {rect} (removes objects); resize {width,depth,dx?,dz?,ground?,level?}.',
      'Objects: addBuilding {building:{x,z,w,d,kind?,floors?,roof?,wall?,door?,...}} (default id b1,b2,…), updateBuilding {id,patch} (null clears a field), removeBuilding {id}; addProp/updateProp {at:{x,z}}/removeProp; addStairs/updateStairs/removeStairs; addNpc/updateNpc/removeNpc; setSpawn {x,z}; setMeta {name?,style?,edges?,notes?,elevationStep?}.',
      'expectRev: the rev you last read; if the file changed since (e.g. a human in the designer), the call fails with the current rev — re-read and redo. Without it the server reads, applies and writes guarding against changes in between.',
      'dryRun: validate and show the result without writing.',
      'skipInvalid: apply every op that succeeds against the evolving layout and skip the ones that fail (listed with index and reason); still one atomic write at the end. Default: all or nothing.',
      `Returns new rev, warnings (capped), stats and a text map of the changed region + 2 cells (capped ${MAP_CAP_EDIT.w}x${MAP_CAP_EDIT.d}). On failure: the failing op index and every problem; the file is untouched. ${COORDS}`,
    ].join(' '),
    schema: z.strictObject({
      id: portId(),
      ops: z.array(OpSchema).min(1).describe('ops applied in order'),
      expectRev: z.string().optional().describe('rev you last read (from get_port / previous edit)'),
      dryRun: z.boolean().optional().describe('validate + report, do not write'),
      skipInvalid: z.boolean().optional().describe('skip failing ops instead of rejecting the batch (default false)'),
    }),
    readOnly: false,
    run: ({ id, ops, expectRev, dryRun, skipInvalid }, ctx) => {
      const { layout: before, rev } = load(id, ctx);
      if (expectRev !== undefined && expectRev !== rev)
        return fail(`port "${id}" changed since you read it: expectRev ${expectRev} but current rev is ${rev}. Re-read it (get_port) and redo your edit against rev ${rev}. Nothing was written.`);
      let after: PortLayout;
      let skipped: string[] = [];
      const notes: string[] = [];
      if (skipInvalid) ({ layout: after, skipped } = applyLenient(before, ops as PortOp[], notes));
      else after = applyOps(before, ops as PortOp[], notes);
      const applied = ops.length - skipped.length;
      const skipNote = (skipped.length ? `\nskipped ${skipped.length} op(s):\n${listCapped(skipped, 30)}` : '') + (notes.length ? `\nalso:\n${listCapped(notes.map((n) => `  - ${n}`), 30)}` : '');
      if (dryRun) return text(editReport(`DRY RUN: ${skipped.length ? `${applied} of ${ops.length}` : ops.length} op(s) on ${id} would apply; nothing was written${skipNote}`, before, after, `${rev} (unchanged)`));
      if (applied === 0) return fail(`all ${ops.length} op(s) failed; nothing was written${skipNote}`);
      const w = writePort(id, after, { dir: ctx.portsDir, baseRev: rev });
      return text(editReport(`applied ${skipped.length ? `${applied} of ${ops.length}` : ops.length} op(s) to ${id} (rev ${rev} -> ${w.rev})${skipNote}`, before, after, w.rev));
    },
  }),
  tool({
    name: 'replace_port',
    description:
      'Replace a whole existing port from JSON text (the file format: get_port include ["json"] shows it). Validated (all problems are listed on failure, nothing written) and reformatted to the house style. Use expectRev to guard against concurrent edits.',
    schema: z.strictObject({ id: portId(), json: z.string().describe('complete port file JSON text'), expectRev: z.string().optional() }),
    readOnly: false,
    run: ({ id, json, expectRev }, ctx) => {
      checkId(id);
      let next: PortLayout;
      try {
        next = parsePort(json);
      } catch (e) {
        if (e instanceof LayoutError) return fail(`json rejected, nothing written (${e.problems.length} problem(s)):\n  - ${e.problems.join('\n  - ')}`);
        throw e;
      }
      const cur = load(id, ctx);
      if (expectRev !== undefined && expectRev !== cur.rev)
        return fail(`port "${id}" changed since you read it: expectRev ${expectRev} but current rev is ${cur.rev}. Re-read it and redo. Nothing was written.`);
      const w = writePort(id, next, { dir: ctx.portsDir, baseRev: cur.rev });
      return text(editReport(`replaced ${id} (rev ${cur.rev} -> ${w.rev})`, cur.layout, next, w.rev));
    },
  }),
  tool({
    name: 'validate_port',
    description:
      'Validate a port file: problems (hard errors that make the file unloadable), warnings with their keys (reachability, door heights and blocked doors, density, camera visibility), real-movement reachability (the game\'s own movement; slower), the 5 densest 16x16 windows with their buildings, and stats. For the full acceptance verdict use check_port.',
    schema: z.strictObject({ id: portId() }),
    readOnly: true,
    run: ({ id }, ctx) => {
      checkId(id);
      let r: ReturnType<typeof readPort>;
      try {
        r = readPort(id, ctx.portsDir);
      } catch (e) {
        if (e instanceof LayoutError) {
          const rev = revOf(readFileSync(join(ctx.portsDir, `${id}.json`), 'utf8'));
          return text(`port ${id} rev=${rev}\nvalid: NO\nproblems (${e.problems.length}):\n  - ${e.problems.join('\n  - ')}`);
        }
        throw e;
      }
      const a = analyzeLayout(r.layout);
      const p = preciseFindings(r.layout);
      const keyed = a.findings.map((f) => `  - [${f.key}] ${f.text}`);
      const pre = p.findings.length ? `real-movement reachability (${Math.round(p.ms)} ms):\n${p.findings.map((f) => `  - [${f.key}] ${f.text}`).join('\n')}` : `real-movement reachability: clean (${Math.round(p.ms)} ms)`;
      return text(
        [`port ${id} rev=${r.rev}`, 'valid: yes', 'problems: none', a.findings.length ? `warnings (${a.findings.length}):\n${listCapped(keyed, 200)}` : 'warnings: none', pre, denseLines(a.stats.density), zonesText(r.layout, a.stats), statsLine(a.stats)].join('\n'),
      );
    },
  }),
  tool({
    name: 'density_headroom',
    description: `How many more building footprint cells fit before a ${DENSITY_TARGETS.windowSize}x${DENSITY_TARGETS.windowSize} window exceeds the ${Math.round(DENSITY_TARGETS.windowCoverageMax * 100)}% density cap (the cap that bounds coverage in practice). With rect: room in that rectangle (conservative: assumes all new cells fall into its tightest overlapping window), its free land and the limiting window. Without rect: a coarse ${DENSITY_TARGETS.windowSize}-cell grid of the whole map. ${COORDS}`,
    schema: z.strictObject({ id: portId(), rect: RegionSchema.optional() }),
    readOnly: true,
    run: ({ id, rect }, ctx) => {
      const { layout: L, rev } = load(id, ctx);
      const T = DENSITY_TARGETS;
      if (rect) {
        const h = densityHeadroom(L, rect);
        const lw = h.limitingWindow;
        return text(
          [
            `rev: ${rev}`,
            `rect ${h.rect.x},${h.rect.z} ${h.rect.w}x${h.rect.d}: room ${h.room} footprint cell(s); free land ${h.freeCells}`,
            lw ? `limiting window at ${lw.x},${lw.z}: ${lw.footprint}/${lw.land} = ${pc(lw.coverage)} (cap ${pc(T.windowCoverageMax)}), room ${lw.room}${lw.room < 0 ? ' (already over the cap)' : ''}` : 'no capped window overlaps the rect (mostly water)',
            `whole map: ${h.overallRoom >= 0 ? `${h.overallRoom} more footprint cells under` : `${-h.overallRoom} footprint cells over`} the overall ${pc(T.coverageMax)} target`,
          ].join('\n'),
        );
      }
      const g = headroomGrid(L);
      const cols = Math.ceil(L.width / T.windowSize);
      const rows: string[] = [`rev: ${rev}`, `room per ${T.windowSize}x${T.windowSize} tile (row = z origin, column = x origin; '-' = no capped window):`];
      rows.push('      ' + Array.from({ length: cols }, (_, i) => String(i * T.windowSize).padStart(5)).join(''));
      for (let r = 0; r * T.windowSize < L.depth; r++) rows.push(String(r * T.windowSize).padStart(5) + ' ' + g.slice(r * cols, r * cols + cols).map((h) => (h.limitingWindow ? String(h.room) : '-').padStart(5)).join(''));
      rows.push(`whole map: ${g[0]?.overallRoom ?? 0} footprint cells left under the overall ${pc(T.coverageMax)} target. Use rect for one area, preview_port overlay "headroom" to see it.`);
      return text(rows.join('\n'));
    },
  }),
  tool({
    name: 'check_port',
    description:
      'The acceptance check (same as `npm run port:check -- <id>`): the file validates, formatting is byte-stable, no analysis warnings except allow-listed keys (tools/port-check/allow.json + allow), real-movement reachability is clean, and — with live: true and the dev server + an open app tab — the in-game visibility survey passes; shotsDir also saves the standard screenshot set there. A map is done when this passes. Writes files only when shotsDir is given.',
    schema: z.strictObject({
      id: portId(),
      live: z.boolean().optional().describe('also run the live checks against the dev server (default false)'),
      shotsDir: z.string().optional().describe('save the standard screenshot set here (needs live)'),
      allow: z.array(z.enum(WARNING_KEYS as unknown as NonEmpty<string>)).optional().describe('extra warning keys to accept for this run'),
      json: z.boolean().optional().describe('append the full JSON report'),
    }),
    readOnly: true,
    run: async ({ id, live, shotsDir, allow, json }, ctx) => {
      checkId(id);
      const r = await checkPort(id, { portsDir: ctx.portsDir, devUrl: live ? ctx.devUrl : null, shotsDir, allow });
      const body = summarize(r, 30) + (json ? `\n${JSON.stringify(r)}` : '');
      return r.pass ? text(body) : { content: [{ type: 'text', text: body }], isError: true };
    },
  }),
  tool({
    name: 'simulate_npcs',
    description:
      'The NPC acceptance check (same as `npm run npc:check -- <id>`), offline: simulates the port\'s people (fixed NPCs with routines + population spawners) through every period (or one), with several seeds, using the game\'s own movement. FAILS when an agent stalls > 5 s, stands in a building/prop/water, occupies a functional door > 2 s, crowds the spawn, a routine target or zone is unreachable by real movement, or a headcount budget is exceeded. Returns the verdict, a per-period table (headcount at the end of the period / most present / most inside one camera view / distance walked / worst stall / worst door), the busiest cells, the cost and a heatmap PNG of where people walked (cyan = zones, magenta = functional doors, green = spawn). Defaults: seeds 1,2 x 90 s per period (same as the CLI); acceptance: true = the definition of done (seeds 1-6 x 90 s, = npm run npc:check -- <id> --acceptance). Reads the saved file; writes nothing.',
    schema: z.strictObject({
      id: portId(),
      acceptance: z.boolean().optional().describe(`the acceptance run (definition of done): seeds ${NPC_CHECK_ACCEPTANCE.seeds.join(',')} x ${NPC_CHECK_ACCEPTANCE.seconds} s per period; seeds / seconds then must be omitted`),
      seeds: z.array(int().min(0)).min(1).max(6).optional().describe(`random seeds (default [${NPC_CHECK_DEFAULTS.seeds.join(', ')}])`),
      seconds: z.number().min(5).max(600).optional().describe(`simulated seconds per period (default ${NPC_CHECK_DEFAULTS.seconds})`),
      period: enumOf(PERIODS, 'simulate only this period (starts with everyone in place; default: all four in order, with the walks between them)').optional(),
      json: z.boolean().optional().describe('append the full JSON report'),
      lang: z.enum(['zh', 'en']).optional().describe('language of the step details (default zh; en for English; the JSON report has both)'),
    }),
    readOnly: true,
    run: ({ id, acceptance, seeds, seconds, period, json, lang }, ctx) => {
      if (acceptance && (seeds || seconds !== undefined)) return fail('acceptance: true fixes seeds and seconds; omit them');
      const preset = acceptance ? NPC_CHECK_ACCEPTANCE : NPC_CHECK_DEFAULTS;
      const { layout: L, rev } = load(id, ctx);
      const r = checkNpcs(id, L, { seeds: seeds ?? [...preset.seeds], seconds: seconds ?? preset.seconds, periods: period ? [period as (typeof PERIODS)[number]['id']] : undefined });
      const body = `rev: ${rev}\n${summarizeNpcs(r, 30, lang ?? 'zh')}${json ? `\n${JSON.stringify({ ...r, heatmap: undefined })}` : ''}`;
      const content: ToolResult['content'] = [{ type: 'text', text: body }];
      if (r.heatmap) content.push({ type: 'image', data: r.heatmap.toString('base64'), mimeType: 'image/png' });
      return r.pass ? { content } : { content, isError: true };
    },
  }),
  tool({
    name: 'preview_port',
    description:
      'Top-down schematic PNG (north up, rendered offline — no dev server needed): ground colours, brighter = higher, thin edge lines = walkable 1-step slopes, thick dark lines = ledges/waterfront, stairs, buildings coloured by kind (white frame = functional, yellow notch = door, numbers = legend), props (lantern yellow dot, tree green disc, …), npcs, spawn ring, grid every 10 cells with coordinate labels. scale = px per cell (default auto, image <= ~1600 px). region crops (cells). overlay: "hidden-yaw0" tints walkable cells the default gameplay camera cannot see (behind buildings/terrain) — use it to find where the town reads as a sea of roofs; "coverage" tints over-dense 16x16 neighbourhoods and frames the densest window; "headroom" shades every cell by how many more footprint cells its tightest 16x16 window can take (green = room, red = none).',
    schema: z.strictObject({ id: portId(), scale: int().min(1).max(32).optional(), region: RegionSchema.optional(), labels: z.boolean().optional().describe('rulers + building numbers (default true)'),
      overlay: z.enum(['none', 'hidden-yaw0', 'coverage', 'headroom', 'zones']).optional().describe('density/visibility/zones overlay (default none)'),
    }),
    readOnly: true,
    run: ({ id, scale, region, labels, overlay }, ctx) => {
      const { layout: L, rev } = load(id, ctx);
      const p = renderPreview(L, { scale, region, labels, overlay });
      return { content: [{ type: 'image', data: p.png.toString('base64'), mimeType: 'image/png' }, { type: 'text', text: `rev: ${rev}\n${p.legend}` }] };
    },
  }),
  tool({
    name: 'screenshot_port',
    description: `Real in-game 3D render of a port (PNG) from the running dev server. time: dawn|day|dusk|night (default day). view: "overview" (whole port) or {x, z, zoom?, yaw?: 0|90|180|270} centred on a cell (yaw 0 = the game camera, south of the target looking north). ${SHOT_HELP} The port must be saved (apply_ops writes it).`,
    schema: z.strictObject({
      id: portId(),
      time: z.enum(['dawn', 'day', 'dusk', 'night']).optional().describe('time of day of the shot (default day, whatever the open tab shows)'),
      view: z
        .union([
          z.literal('overview'),
          z.strictObject({
            x: z.number(),
            z: z.number(),
            zoom: z.number().optional(),
            yaw: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).optional(),
          }),
        ])
        .optional(),
      width: int().min(64).max(4096).optional(),
      height: int().min(64).max(4096).optional(),
      hero: z
        .union([z.literal(true), z.strictObject({ x: z.number(), z: z.number(), facing: enumOf(FACINGS, 'facing').optional() })])
        .optional()
        .describe('draw the player character for scale: true = at the view target, or at {x, z}'),
      cutaway: z.boolean().optional().describe('apply the play-mode see-through cut-away around the hero (default false; needs hero)'),
      simTime: z.number().min(0).max(1e6).optional().describe('simulation clock in seconds to render at (default 0): same simTime = same pixels; moving props and people are posed at it'),
      frames: int().min(1).max(MAX_FRAMES).optional().describe(`1..${MAX_FRAMES}: a contact sheet of consecutive frames (a motion sheet: flags, laundry, wheels, people walking)`),
      frameStep: z.number().gt(0).max(60).optional().describe('seconds between the frames of a contact sheet (default 0.25)'),
    }),
    readOnly: true,
    run: ({ id, time, view, width, height, hero, cutaway, simTime, frames, frameStep }, ctx) => {
      if (frameStep !== undefined && frames === undefined) return fail('frameStep needs frames (a contact sheet)');
      load(id, ctx); // clear error for unknown / invalid ports before going to the network
      const body: Record<string, unknown> = {};
      body.time = time ?? 'day'; // the open tab's own time of day must not leak into a shot
      if (view !== undefined) body.view = view;
      if (width !== undefined) body.width = width;
      if (height !== undefined) body.height = height;
      if (hero !== undefined) body.hero = hero;
      if (cutaway !== undefined) body.cutaway = cutaway;
      if (simTime !== undefined) body.simTime = simTime;
      if (frames !== undefined) body.frames = frames;
      if (frameStep !== undefined) body.frameStep = frameStep;
      return screenshot(id, body, ctx);
    },
  }),
  // ---------------- prop definitions (src/content/props/<id>.json; prop-designer.md §3.5-3.7) ----------------
  tool({
    name: 'list_prop_defs',
    description: 'The prop definition library: every src/content/props/<id>.json with label, category, placement (cell / rect WxD / free-water / wall / roof / span min..max), builder (code:<id> = geometry in code, parts = built from its parts), traits, parameters, regional styles and declared triangles; invalid files with their first problem. Read get_design_guide (PROPS) first.',
    schema: z.strictObject({ category: enumOf(PROP_CATEGORIES, 'only this category').optional(), placement: enumOf(PLACEMENT_KINDS, 'only this placement kind').optional() }),
    readOnly: true,
    run: ({ category, placement }, ctx) => {
      const items = listContent('props', ctx.propsDir);
      const lines: string[] = [];
      for (const it of items) {
        if (it.error) {
          lines.push(`${it.id}  INVALID rev=${it.rev}: ${it.error.split('\n').slice(0, 3).join(' | ')}`);
          continue;
        }
        const d = readContent<PropDef>('props', it.id, ctx.propsDir).value;
        if ((category && d.category !== category) || (placement && d.placement.kind !== placement)) continue;
        const pl = d.placement;
        const plText = pl.kind === 'rect' ? `rect ${pl.w}x${pl.d}` : pl.kind === 'span' ? `span ${pl.minLength}..${pl.maxLength} (${pl.anchors.join('/')})` : pl.kind;
        const t = d.traits;
        lines.push(
          `${d.id} "${d.label}" ${d.category} ${plText} ${d.builder} — ${t.surface}${t.blocks ? ' blocks' : ''}${t.occluderHeight !== null ? ` occluder ${t.occluderHeight}` : ''}; params ${d.params.map((q) => q.id).join(',') || 'none'}; styles ${d.styles === 'any' ? 'any' : Object.keys(d.styles).join(',')}; ${d.parts.length} part(s), ${d.animation.length} motion(s)${d.budget ? `, budget ${d.budget.triangles} tris` : ''} rev=${it.rev}`,
        );
      }
      return text(`prop definitions in ${ctx.propsDir ?? PROPS_DIR} (${lines.length}):\n${lines.join('\n') || '(none)'}`);
    },
  }),
  tool({
    name: 'get_prop_def',
    description: 'Read one prop definition: its file text (canonical JSON — the definition format is in get_design_guide PROPS), rev (pass it as expectRev to apply_prop_def_ops), and how the port registry sees it (placement, footprint, glyph, parameters).',
    schema: z.strictObject({ id: z.string().describe('definition id = file name without .json') }),
    readOnly: true,
    run: ({ id }, ctx) => {
      const r = readContent<PropDef>('props', id, ctx.propsDir);
      const info = propTypes().find((t) => t.id === id);
      const reg = info ? `registry: ${info.placement} (footprint ${info.footprint}${info.size ? ` ${info.size.join('x')}` : ''}${info.spanLength ? ` length ${info.spanLength.join('..')}` : ''}), glyph '${info.glyph}', rotatable ${info.rotatable}, source ${info.source}` : 'registry: NOT LOADED (see list_prop_defs)';
      return text(`prop definition ${id} rev=${r.rev}\n${reg}\nfile (${id}.json):\n${r.text}`);
    },
  }),
  tool({
    name: 'create_prop_def',
    description: 'Create a new prop definition file (fails if the id exists). Either a complete definition (def: the whole JSON object, validated) or a start: {label, category?, placement?, fromTemplate?: an existing parts definition to copy, notes?} — without a template you get a skeleton (one placeholder part, "styles": "any", budget 12) to refine with apply_prop_def_ops. Code-core types (code:<id>) cannot be created or copied. dryRun validates and shows the file without writing. Returns the file, rev and the offline check_prop verdict.',
    schema: z.strictObject({
      id: refId('definition id (= file name; also the prop type id ports use)'),
      def: z.looseObject({}).optional().describe('a complete definition object (format 1); its id must equal id'),
      label: z.string().min(1).optional().describe('zh display name (required without def)'),
      category: enumOf(PROP_CATEGORIES, 'category').optional(),
      placement: z.looseObject({ kind: enumOf(PLACEMENT_KINDS, 'placement kind') }).optional().describe('{kind: cell|rect|free-water|wall|roof|span, …}: rect {w, d}, span {minLength, maxLength, anchors: ["wall","pole"]}, cell/rect/roof {rotatable?}'),
      fromTemplate: z.string().optional().describe('id of an existing parts definition to copy'),
      notes: z.string().optional(),
      dryRun: z.boolean().optional(),
    }),
    readOnly: false,
    run: ({ id, def, label, category, placement, fromTemplate, notes, dryRun }, ctx) => {
      let d: PropDef;
      if (def) {
        if (def.id !== id) return fail(`def.id "${String(def.id)}" must equal id "${id}"`);
        const c = checkPropDef(def);
        if (!c.def) return fail(`invalid prop definition (${c.problems.length} problem(s)), nothing written:\n  - ${c.problems.join('\n  - ')}`);
        d = c.def;
      } else {
        if (!label) return fail('give label (or a complete def)');
        const tmpl = fromTemplate ? readContent<PropDef>('props', fromTemplate, ctx.propsDir).value : undefined;
        d = tmpl && tmpl.builder === 'parts' && !category && !placement && notes === undefined ? duplicatePropDef(tmpl, id, label) : createPropDef({ id, label, category: category as PropDef['category'] | undefined, placement: placement as PlacementDef | undefined, fromTemplate: tmpl, notes });
      }
      if (propTypes().some((t) => t.id === id && t.source === 'code')) return fail(`"${id}" is a code-core prop type; its definition file already exists (get_prop_def)`);
      if (dryRun) return text(`DRY RUN: ${id} would be created; nothing was written\nfile (${id}.json):\n${formatPropDef(d)}`);
      const w = writeContent('props', id, d, { dir: ctx.propsDir, mustNotExist: true, portsDir: ctx.portsDir });
      syncPropRegistry(ctx.propsDir ?? PROPS_DIR);
      const chk = checkProp(id, { propsDir: ctx.propsDir, portsDir: ctx.portsDir });
      return text(`created prop definition ${id} rev=${w.rev}\n${summarizeProp(chk)}\nfile (${id}.json):\n${w.text}`);
    },
  }),
  tool({
    name: 'apply_prop_def_ops',
    description: [
      'Edit a prop definition with a batch of ops, atomically (every intermediate definition must validate; the first failing op rejects the batch and names its index).',
      'Ops: updatePropDef {patch: {label?, category?, placement?, traits?, params?, budget?, showAt?, sound?, notes?, styles?} (null clears an optional field)}; addPart {part: {id, shape, material|atlas, at?, yaw?, tint?, …shape fields}, index?}; updatePart {id, patch} (id/shape fixed); removePart {id} (fails while an animation or style override names it); setAnimation {part, animation: {motion, amplitude?, frequency?, pivot?, axis?, followsWind?, frames?, fps?} | null}; setStyleOverride {style, override: {tints?, parts?, occluderHeight?, absent?} | null} (style "any" + null = "styles": "any").',
      'expectRev: the rev you last read (conflict -> re-read). dryRun: validate and show the result without writing. A change that would make a port using the type stop validating (e.g. a shorter maxLength than a placed span) is refused and names the port; fix the port first. Returns the new file, rev, and the offline check_prop verdict; ports using the type are re-validated by it.',
    ].join(' '),
    schema: z.strictObject({
      id: z.string(),
      ops: z.array(z.looseObject({ op: z.enum(PROP_DEF_OP_NAMES as unknown as NonEmpty<string>) })).min(1).describe('ops applied in order'),
      expectRev: z.string().optional(),
      dryRun: z.boolean().optional(),
    }),
    readOnly: false,
    run: ({ id, ops, expectRev, dryRun }, ctx) => {
      const cur = readContent<PropDef>('props', id, ctx.propsDir);
      if (expectRev !== undefined && expectRev !== cur.rev) return fail(`prop definition "${id}" changed since you read it: expectRev ${expectRev} but current rev is ${cur.rev}. Re-read it (get_prop_def) and redo your edit. Nothing was written.`);
      const next = applyPropDefOps(cur.value, ops as unknown as PropDefOp[]);
      if (dryRun) {
        const broken = portsBrokenByDef(next, ctx.portsDir);
        return text(`DRY RUN: ${ops.length} op(s) on ${id} would apply; nothing was written${broken.length ? `\nbut the write would be REFUSED:\n  - ${broken.join('\n  - ')}` : '\nports using it: still valid'}\nfile (${id}.json):\n${formatPropDef(next)}`);
      }
      const w = writeContent('props', id, next, { dir: ctx.propsDir, baseRev: cur.rev, portsDir: ctx.portsDir });
      syncPropRegistry(ctx.propsDir ?? PROPS_DIR);
      const chk = checkProp(id, { propsDir: ctx.propsDir, portsDir: ctx.portsDir });
      const body = `applied ${ops.length} op(s) to ${id} (rev ${cur.rev} -> ${w.rev})\n${summarizeProp(chk)}\nfile (${id}.json):\n${w.text}`;
      return chk.pass ? text(body) : { content: [{ type: 'text', text: `${body}\nWARNING: written, but an offline check fails (see above).` }], isError: true };
    },
  }),
  tool({
    name: 'check_prop',
    description: 'The prop acceptance check (same as `npm run prop:check -- <id>`), offline: 1 structure (valid, id = file name, byte-stable formatting), 6 regional coverage (every ready style has an override, {} or "any"), atlas files present, declared budget, every port using the type still validates, and for parts definitions the geometry checks 2-5 built in node with the game\'s part builder (texel density, footprint vs traits incl. occluderHeight vs the real top, triangle and material budget, motion bounds). The live checks 7-9 (readability) are NOT IMPLEMENTED and never count as passed — look with preview_prop / animate_prop.',
    schema: z.strictObject({ id: z.string(), lang: z.enum(['zh', 'en']).optional().describe('language of the step details (default zh, what the owner reads; en for English)') }),
    readOnly: true,
    run: ({ id, lang }, ctx) => {
      const r = checkProp(id, { propsDir: ctx.propsDir, portsDir: ctx.portsDir });
      const skipped = Object.entries(propSyncProblems);
      const body = summarizeProp(r, 20, lang ?? 'zh') + (skipped.length ? `\nlibrary: ${skipped.length} invalid definition file(s) not loaded: ${skipped.map(([f]) => f).join(', ')}` : '');
      return r.pass ? text(body) : { content: [{ type: 'text', text: body }], isError: true };
    },
  }),
  tool({
    name: 'preview_prop',
    description:
      'Offline schematic PNG of ONE prop definition, built with the game\'s part builder (no dev server, no port needed): five orthographic panels — TOP (out toward the bottom) and the four elevations FRONT (seen from `out`), RIGHT SIDE, BACK, LEFT SIDE — on a 0.5-unit grid with whole-unit rulers, the footprint (blue dashes), the ground line, the wall plane (wall props), the occluder height (orange dashes) and the overall W / H / D. Atlas cards show their real cell pixels; other materials a flat schematic colour. The text lists triangles, materials, bounds, motions and builder problems. Use it while shaping parts (tilts, sizes, pivots); use animate_prop to judge the real look and motion.',
    schema: z.strictObject({
      id: z.string().describe('prop definition id'),
      style: z.enum(READY_STYLE_IDS).optional().describe('which ready style\'s overrides to build (default: the first ready style in which the prop is not absent)'),
      params: z.record(z.string(), z.union([z.string(), z.number()])).optional().describe('parameter values (e.g. {"icon": "inn"}); defaults otherwise'),
      spanLength: z.number().positive().optional().describe('span props: the span to build (default 4, clamped to the definition)'),
      scale: int().min(8).max(240).optional().describe('px per unit (default: fits ~300 px)'),
    }),
    readOnly: true,
    run: ({ id, style, params, spanLength, scale }) => {
      const def = propDef(id);
      if (!def) return fail(`no prop definition "${id}" (list_prop_defs)`);
      if (def.builder !== 'parts') return fail(`${id} is built by code (${def.builder}); preview_prop draws parts definitions only — use screenshot_port on a port that places it`);
      const r = renderPropPreview(def, { style, params, spanLength, scale });
      return { content: [{ type: 'image', data: r.png.toString('base64'), mimeType: 'image/png' }, { type: 'text', text: r.text }] };
    },
  }),
  tool({
    name: 'animate_prop',
    description: `Live contact sheet of ONE prop definition from the running game (needs the dev server and an open app tab, like screenshot_port): the prop is placed alone on a temporary stage port "${STAGE_ID}" (a host house for wall / roof props, poles or two facing walls for spans, two lanterns, the hero parked in a corner), shot four ways by day (yaw 0 / 90 / 180 / 270), once at night (yaw 0) and as a motion strip (consecutive frames, yaw 0), and the stage file is deleted again. Returns the six images (and writes them to outDir when given). One animate_prop at a time per dev server: the stage id is shared. NOTE: the running game reads the definition files when its page loads (src/props/bundled.ts) — after editing a definition, reload the game tab before animate_prop, or it shows the previous version (preview_prop always reads the file).`,
    schema: z.strictObject({
      id: z.string().describe('prop definition id'),
      style: z.enum(READY_STYLE_IDS).optional().describe('the stage port style (default: the first ready style in which the prop is not absent)'),
      params: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
      rot: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).optional().describe('cell / rect props: rotation'),
      spanLength: int().min(1).max(32).optional(),
      h: z.number().optional().describe('wall / roof / span props: anchor height (default 2.4 wall, 5.4 roof, 3 span)'),
      zoom: z.number().min(0.5).max(6).optional().describe('camera zoom (default: fitted to the prop\'s height, 1..2.6; the motion strip uses 1.3x)'),
      frames: int().min(2).max(16).optional().describe('motion strip frames (default 6)'),
      frameStep: z.number().min(0.05).max(2).optional().describe('seconds between strip frames (default 0.25)'),
      simTime: z.number().min(0).optional().describe('the simulation clock of the shots (default 5)'),
      outDir: z.string().optional().describe('also write the PNGs here as <id>-day-<yaw>.png, <id>-night.png, <id>-motion.png'),
    }),
    readOnly: false,
    run: async ({ id, style, params, rot, spanLength, h, zoom, frames, frameStep, simTime, outDir }, ctx) => {
      const def = propDef(id);
      if (!def) return fail(`no prop definition "${id}" (list_prop_defs)`);
      const st = style ?? defaultPropStyle(def);
      if (absentStyles(def).includes(st)) return fail(`${id} is absent in ${st} (styles.${st}.absent): the stage would be empty — pick one of ${readyStyleIds().filter((x) => !absentStyles(def).includes(x)).join(', ')}`);
      let stage;
      try {
        stage = buildStage(def, { style: st as never, params, rot, spanLength, h });
      } catch (e) {
        return fail(e instanceof Error ? e.message : String(e));
      }
      const file = join(ctx.portsDir, `${STAGE_ID}.json`);
      writePort(STAGE_ID, stage.layout, { dir: ctx.portsDir });
      // frame the whole prop: zoom out for tall ones and aim a little above the ground (the
      // camera looks north and down, so height shows as distance up the image)
      const pl = def.placement;
      const top = measure(def, st).max[1] + (pl.kind === 'wall' || pl.kind === 'roof' ? (h ?? (pl.kind === 'wall' ? 2.4 : 5.4)) : pl.kind === 'span' ? (h ?? 3) : 0);
      const z0 = zoom ?? Math.max(1, Math.min(2.6, 5.7 / (top + 0.6)));
      const t = simTime ?? 5;
      const view = (yaw: number, zm = z0) => {
        const k = top * 0.3;
        const off = yaw === 0 ? [0, -k] : yaw === 90 ? [-k, 0] : yaw === 180 ? [0, k] : [k, 0];
        return { x: stage.focus.x + off[0], z: stage.focus.z + off[1], yaw, zoom: zm };
      };
      const shots: { name: string; body: Record<string, unknown> }[] = [
        ...[0, 90, 180, 270].map((yaw) => ({ name: `day-${yaw}`, body: { time: 'day', view: view(yaw), width: 480, height: 360, simTime: t, hero: stage.hero } })),
        { name: 'night', body: { time: 'night', view: view(0), width: 480, height: 360, simTime: t, hero: stage.hero } },
        { name: 'motion', body: { time: 'day', view: view(0, z0 * 1.3), width: 320, height: 260, simTime: t, hero: stage.hero, frames: frames ?? 6, frameStep: frameStep ?? 0.25 } },
      ];
      const content: Content[] = [];
      const written: string[] = [];
      try {
        // the app tab hears about the new stage file through the watcher: give it a moment, and
        // retry a shot once (a tab still loading the stage does not answer in time)
        const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
        await pause(2500);
        for (const s of shots) {
          let r = await screenshot(STAGE_ID, s.body, ctx);
          if (r.isError) {
            await pause(3000);
            r = await screenshot(STAGE_ID, s.body, ctx);
          }
          if (r.isError) return r;
          const img = r.content.find((c) => c.type === 'image') as { type: 'image'; data: string; mimeType: string };
          content.push(img);
          if (outDir) {
            mkdirSync(outDir, { recursive: true });
            const f = join(outDir, `${id}-${s.name}.png`);
            writeFileSync(f, Buffer.from(img.data, 'base64'));
            written.push(f);
          }
        }
      } finally {
        rmSync(file, { force: true });
      }
      content.push({
        type: 'text',
        text: `animate_prop ${id}: ${stage.setup}; images in order: day yaw 0, 90, 180, 270; night yaw 0; motion strip (${frames ?? 6} frames x ${frameStep ?? 0.25} s, yaw 0). Stage port ${STAGE_ID} removed.${written.length ? `\nwritten:\n  ${written.join('\n  ')}` : ''}`,
      });
      return { content };
    },
  }),
  // ---------------- NPC archetypes (src/content/npcs/<id>.json; npc-designer.md §3.1-3.2, §3.6-3.7) ----------------
  tool({
    name: 'list_npc_defs',
    description: 'The NPC archetype library: every archetype (code core + src/content/npcs/<id>.json) with label, kind, speed, pause range, default routine, carry items, figure height range and where it comes from; invalid files with their first problem. Ports name archetypes in npcs[].archetype and population[].archetype.',
    schema: z.strictObject({ kind: z.enum(['person', 'animal']).optional() }),
    readOnly: true,
    run: ({ kind }, ctx) => {
      const lines: string[] = [];
      for (const it of listContent('npcs', ctx.npcsDir)) {
        if (it.error) {
          lines.push(`${it.id}  INVALID rev=${it.rev}: ${it.error.split('\n').slice(0, 3).join(' | ')}`);
          continue;
        }
        const d = readContent<NpcDef>('npcs', it.id, ctx.npcsDir).value;
        if (kind && d.kind !== kind) continue;
        const diff = coreDifferences(d);
        lines.push(`${d.id} "${d.label}" ${d.kind} ${d.speed} u/s, pause ${d.pause.join('..')} s, routine ${d.routine.map((s) => `${s.when}:${s.do}`).join(' ')}; carries ${d.carries.join(',') || 'nothing'}; height ${d.height.join('..')}; ${npcArchetypes().find((a) => a.id === d.id)?.source === 'code' ? `core${diff.length ? ` TUNED (${diff.join('; ')})` : ''}` : 'file-only'} rev=${it.rev}`);
      }
      const files = new Set(listContent('npcs', ctx.npcsDir).map((x) => x.id));
      const noFile = npcArchetypes().filter((a) => !files.has(a.id)).map((a) => a.id);
      return text(`NPC archetypes in ${ctx.npcsDir ?? NPCS_DIR} (${lines.length}):\n${lines.join('\n') || '(none)'}${noFile.length ? `\ncode core without a file (code values): ${noFile.join(', ')}` : ''}`);
    },
  }),
  tool({
    name: 'get_npc_def',
    description: 'Read one NPC archetype definition: the file text (canonical JSON), rev (expectRev for apply_npc_def_ops), whether it is a code-core archetype and how it differs from the code values, and the ports whose people use it.',
    schema: z.strictObject({ id: z.string() }),
    readOnly: true,
    run: ({ id }, ctx) => {
      const r = readContent<NpcDef>('npcs', id, ctx.npcsDir);
      const used = portsUsingArchetype(id, ctx.portsDir);
      const src = npcArchetypes().find((a) => a.id === id)?.source;
      const diff = coreDifferences(r.value);
      return text(`NPC archetype ${id} rev=${r.rev}\nregistry: ${src === 'code' ? `code core${diff.length ? `, tuned: ${diff.join('; ')}` : ', reproduces the code values'}` : 'definition file only'}\nused by: ${used.map((u) => `${u.port} (${u.npcs} npc, ${u.spawners} spawner)`).join(', ') || 'no port'}\nfile (${id}.json):\n${r.text}`);
    },
  }),
  tool({
    name: 'create_npc_def',
    description: `Create a new NPC archetype file (fails if the id exists): a complete definition (def), a copy of an existing archetype (fromTemplate) or a skeleton ({label, kind?}: a person at 1.3 u/s wandering its zone). Fields: label (zh), kind person|animal, speed ${NPC_DEF_LIMITS.speed.min}..${NPC_DEF_LIMITS.speed.max} u/s, pause [min, max] s, carries (carry items), height [min, max] (figure height its sprite sheets must measure), routine (the port routine language; zones only as "${ZONE_TOKEN}" = the spawner's zone; every period covered), notes. Then draw it: sprite sheets public/sprites/npc/<id>.json/.png (more looks <id>-2, <id>-3 …) admitted by npm run sprites:check; without a sheet it draws as a placeholder figure. dryRun validates without writing.`,
    schema: z.strictObject({ id: refId('archetype id (= file name; what ports write in archetype)'), def: z.looseObject({}).optional(), label: z.string().min(1).optional(), kind: z.enum(['person', 'animal']).optional(), fromTemplate: z.string().optional(), notes: z.string().optional(), dryRun: z.boolean().optional() }),
    readOnly: false,
    run: ({ id, def, label, kind, fromTemplate, notes, dryRun }, ctx) => {
      let d: NpcDef;
      if (def) {
        if (def.id !== id) return fail(`def.id "${String(def.id)}" must equal id "${id}"`);
        const c = checkNpcDef(def);
        if (!c.def) return fail(`invalid archetype definition (${c.problems.length} problem(s)), nothing written:\n  - ${c.problems.join('\n  - ')}`);
        d = c.def;
      } else {
        if (!label) return fail('give label (or a complete def)');
        const tmpl = fromTemplate ? readContent<NpcDef>('npcs', fromTemplate, ctx.npcsDir).value : undefined;
        d = tmpl && !kind && notes === undefined ? duplicateNpcDef(tmpl, id, label) : createNpcDef({ id, label, kind, fromTemplate: tmpl, notes });
      }
      if (dryRun) return text(`DRY RUN: ${id} would be created; nothing was written\nfile (${id}.json):\n${formatNpcDef(d)}`);
      const w = writeContent('npcs', id, d, { dir: ctx.npcsDir, mustNotExist: true });
      syncNpcRegistry(ctx.npcsDir ?? NPCS_DIR);
      return text(`created NPC archetype ${id} rev=${w.rev}\nfile (${id}.json):\n${w.text}`);
    },
  }),
  tool({
    name: 'apply_npc_def_ops',
    description: 'Edit an NPC archetype atomically: ops updateNpcDef {patch: {label?, kind?, speed?, pause?, carries?, height?, notes?}} (null clears notes) and setRoutine {routine}; every intermediate definition must validate (a code-core archetype keeps its label and kind). expectRev: the rev you read. dryRun: validate, show the new file and which ports\' people would change (every port with fixed NPCs or spawners of the archetype — its simulation changes, its file does not).',
    schema: z.strictObject({ id: z.string(), ops: z.array(z.looseObject({ op: z.enum(NPC_DEF_OP_NAMES as unknown as NonEmpty<string>) })).min(1), expectRev: z.string().optional(), dryRun: z.boolean().optional() }),
    readOnly: false,
    run: ({ id, ops, expectRev, dryRun }, ctx) => {
      const cur = readContent<NpcDef>('npcs', id, ctx.npcsDir);
      if (expectRev !== undefined && expectRev !== cur.rev) return fail(`NPC archetype "${id}" changed since you read it: expectRev ${expectRev} but current rev is ${cur.rev}. Re-read it (get_npc_def) and redo your edit. Nothing was written.`);
      const next = applyNpcDefOps(cur.value, ops as unknown as NpcDefOp[]);
      const used = portsUsingArchetype(id, ctx.portsDir);
      const affected = `ports whose people change: ${used.map((u) => `${u.port} (${u.npcs} npc, ${u.spawners} spawner)`).join(', ') || 'none'}${used.length ? ' — re-run simulate_npcs on them' : ''}`;
      if (dryRun) return text(`DRY RUN: ${ops.length} op(s) on ${id} would apply; nothing was written\n${affected}\nfile (${id}.json):\n${formatNpcDef(next)}`);
      const w = writeContent('npcs', id, next, { dir: ctx.npcsDir, baseRev: cur.rev });
      syncNpcRegistry(ctx.npcsDir ?? NPCS_DIR);
      return text(`applied ${ops.length} op(s) to ${id} (rev ${cur.rev} -> ${w.rev})\n${affected}\nfile (${id}.json):\n${w.text}`);
    },
  }),
  tool({
    name: 'delete_prop_def',
    description: 'Delete a prop definition file: it is MOVED to src/content/props/.trash/<id>.<time>.json (recoverable — move it back), never unlinked. Refused for the code-core ids and while any port uses it (the result lists those ports). expectRev: the rev you read (get_prop_def); dryRun: check and report without moving anything.',
    schema: z.strictObject({ id: z.string(), expectRev: z.string().optional(), dryRun: z.boolean().optional() }),
    readOnly: false,
    run: ({ id, expectRev, dryRun }, ctx) => {
      try {
        const r = deleteContent('props', id, { dir: ctx.propsDir, baseRev: expectRev, portsDir: ctx.portsDir, dryRun });
        syncPropRegistry(ctx.propsDir ?? PROPS_DIR, true);
        return text(r.dryRun ? `DRY RUN: ${id} (rev ${r.rev}) can be deleted; it would move to ${r.trashed}. Nothing was moved.` : `deleted prop ${id} (rev ${r.rev}): moved to ${r.trashed} in its folder — recoverable by moving it back`);
      } catch (e) {
        if (e instanceof ContentInUseError) return fail(e.users.length ? `${e.message}\nused by:\n  - ${e.users.join('\n  - ')}` : e.message);
        throw e;
      }
    },
  }),
  tool({
    name: 'delete_npc_def',
    description: 'Delete a NPC archetype definition file: it is MOVED to src/content/npcs/.trash/<id>.<time>.json (recoverable — move it back), never unlinked. Refused for the code-core ids and while any port uses it (the result lists those ports). expectRev: the rev you read (get_npc_def); dryRun: check and report without moving anything.',
    schema: z.strictObject({ id: z.string(), expectRev: z.string().optional(), dryRun: z.boolean().optional() }),
    readOnly: false,
    run: ({ id, expectRev, dryRun }, ctx) => {
      try {
        const r = deleteContent('npcs', id, { dir: ctx.npcsDir, baseRev: expectRev, portsDir: ctx.portsDir, dryRun });
        syncNpcRegistry(ctx.npcsDir ?? NPCS_DIR, true);
        return text(r.dryRun ? `DRY RUN: ${id} (rev ${r.rev}) can be deleted; it would move to ${r.trashed}. Nothing was moved.` : `deleted NPC archetype ${id} (rev ${r.rev}): moved to ${r.trashed} in its folder — recoverable by moving it back`);
      } catch (e) {
        if (e instanceof ContentInUseError) return fail(e.users.length ? `${e.message}\nused by:\n  - ${e.users.join('\n  - ')}` : e.message);
        throw e;
      }
    },
  }),
];

export const TOOL_BY_NAME = new Map(TOOLS.map((t) => [t.name, t]));

/** Validates args with the tool's schema and runs it (used by the CLI and tests). */
export async function callTool(name: string, args: unknown, ctx: ToolContext = contextFromEnv()): Promise<ToolResult> {
  const t = TOOL_BY_NAME.get(name);
  if (!t) return fail(`unknown tool "${name}". Tools: ${TOOLS.map((x) => x.name).join(', ')}`);
  const parsed = t.schema.safeParse(args ?? {});
  if (!parsed.success) return fail(`invalid arguments for ${name}:\n${z.prettifyError(parsed.error)}`);
  return t.run(parsed.data as Record<string, unknown>, ctx);
}
