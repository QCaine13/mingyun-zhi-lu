// Port layout data model + runtime validator.
// A port is entirely described by one of these files; buildPort() turns it into geometry.
// Plain-node importable: erasable TS only, no DOM / three.js, imports only from src/port.
import {
  AWNINGS,
  BOAT_KINDS,
  BUILDING_FEATURES,
  BUILDING_KINDS,
  EDGE_TYPES,
  FACINGS,
  GROUND_TYPES,
  NPC_PALETTES,
  RISES,
  ROOF_TILES,
  SAIL_STATES,
  ROOF_TYPES,
  SIDES,
  STYLES,
  TREE_VARIANTS,
  WALL_STYLES,
  ids as idsOf,
  propTraits,
  propInfo,
  propTypes,
  isPropType,
  CORE_PARAM_LIMITS,
  propOccluderHeight,
  type PropTypeInfo,
  ATTACH_SIDES,
  CARRY_ITEMS,
  npcArchetypes,
  npcArchetypeInfo,
  PERIODS,
  PROP_ROTATIONS,
  ROUTINE_VERBS,
  SPOT_KINDS,
  TARGET_KINDS,
  ZONE_TAGS,
} from './styles.ts';

// ---------------- enumerated types (derived from the registries) ----------------
export type CellType = (typeof GROUND_TYPES)[number]['id'];
export const CELL_TYPES: readonly CellType[] = GROUND_TYPES.map((g) => g.id);
export type StyleId = (typeof STYLES)[number]['id'];
export type BuildingKind = (typeof BUILDING_KINDS)[number]['id'];
export type FeatureId = (typeof BUILDING_FEATURES)[number]['id'];
export type WallStyle = (typeof WALL_STYLES)[number]['id'];
export type RoofType = (typeof ROOF_TYPES)[number]['id'];
export type RoofTile = (typeof ROOF_TILES)[number]['id'];
/**
 * A prop type id: a runtime-validated string, checked against the merged registry (styles.ts
 * propInfo / isPropType: the code core PROP_TYPES + the definition files src/content/props).
 * CorePropType (styles.ts) names the code core.
 */
export type PropType = string;
export type TreeVariant = (typeof TREE_VARIANTS)[number]['id'];
export type NpcPalette = (typeof NPC_PALETTES)[number]['id'];
export type Awning = (typeof AWNINGS)[number]['id'];
export type Side = (typeof SIDES)[number]['id'];
export type Facing = (typeof FACINGS)[number]['id'];
export type Rise = (typeof RISES)[number]['id'];
export type EdgeType = (typeof EDGE_TYPES)[number]['id'];
export type BoatKind = (typeof BOAT_KINDS)[number]['id'];
export type SailState = (typeof SAIL_STATES)[number]['id'];
export const DEFAULT_BOAT_KIND: BoatKind = 'skiff';
export const DEFAULT_SAILS: SailState = 'furled';
export type Period = (typeof PERIODS)[number]['id'];
export type RoutineVerb = (typeof ROUTINE_VERBS)[number]['id'];
export type ZoneTag = (typeof ZONE_TAGS)[number]['id'];
export type SpotKind = (typeof SPOT_KINDS)[number]['id'];
export type AttachSide = (typeof ATTACH_SIDES)[number]['id'];
export type PropRotation = (typeof PROP_ROTATIONS)[number]['id'];
/** An NPC archetype id: a runtime-validated string (styles.ts npcArchetypes(): the code core NPC_ARCHETYPES + definition files). */
export type NpcArchetype = string;
export type CarryItem = (typeof CARRY_ITEMS)[number]['id'];
export type TargetKind = (typeof TARGET_KINDS)[number]['id'];
/** archetype of an NPC that names none: the static figures of format 1/2 */
export const DEFAULT_NPC_ARCHETYPE: NpcArchetype = 'sailor';

/** Format written by formatPort. validateLayout reads 1, 2 and 3 (v3: docs/6-design README §G5). */
export const FORMAT_VERSION = 3;

/**
 * Format v3 features and whether validation accepts them yet. Every v3 field is specified and
 * parsed now; a disabled one is rejected with a message naming the phase that enables it, so later
 * packages flip a flag here instead of bumping the format. Routine verbs are gated by their
 * registry phase (ROUTINE_VERBS[].phase) through the `verb:<phase>` entries.
 */
export const V3_ENABLED = {
  zones: { enabled: true, phase: 'G2', label: 'named zones' },
  npcIds: { enabled: true, phase: 'G5', label: 'NPC ids' },
  npcArchetype: { enabled: true, phase: 'N1', label: 'NPC archetypes' },
  npcRoutine: { enabled: true, phase: 'N1', label: 'NPC routines' },
  npcFractional: { enabled: false, phase: 'N1', label: 'fractional NPC positions' },
  population: { enabled: true, phase: 'N1', label: 'population spawners' },
  spots: { enabled: true, phase: 'N4', label: 'activity spots' },
  propId: { enabled: true, phase: 'G5', label: 'prop ids' },
  propRot: { enabled: true, phase: 'P2', label: 'prop rotation (rot)' },
  propAttach: { enabled: true, phase: 'P2', label: 'wall-attached props (attach)' },
  propSpan: { enabled: true, phase: 'P2', label: 'spanned props (span)' },
  placementRect: { enabled: true, phase: 'P2', label: "placement kind 'rect'" },
  placementWall: { enabled: true, phase: 'P2', label: "placement kind 'wall'" },
  placementSpan: { enabled: true, phase: 'P2', label: "placement kind 'span'" },
  placementRoof: { enabled: true, phase: 'P2', label: "placement kind 'roof'" },
  'verb:N1': { enabled: true, phase: 'N1', label: 'routine verbs idle/wander/goto/patrol/carry/absent' },
  'verb:N4': { enabled: true, phase: 'N4', label: 'routine verbs work/talk/sit/lightLanterns' },
} as const satisfies Record<string, { enabled: boolean; phase: string; label: string }>;
export type V3Feature = keyof typeof V3_ENABLED;
/** Mutable view for tests and later packages (production flips the literal above). */
const v3State: Record<string, boolean> = Object.fromEntries(Object.entries(V3_ENABLED).map(([k, v]) => [k, v.enabled]));
export const v3Enabled = (f: V3Feature | string): boolean => v3State[f] === true;
/** TEST ONLY: run `fn` with some v3 gates flipped (restored afterwards). */
export function withV3Enabled<T>(flags: Partial<Record<V3Feature, boolean>>, fn: () => T): T {
  const prev = { ...v3State };
  Object.assign(v3State, flags);
  try {
    return fn();
  } finally {
    for (const k of Object.keys(v3State)) delete v3State[k];
    Object.assign(v3State, prev);
  }
}
const gateMsg = (f: V3Feature) => `${V3_ENABLED[f].label}: specified in format 3 but not supported yet (enabled by phase ${V3_ENABLED[f].phase})`;

/** NPC headcount budgets (npc-designer.md §3.8 / §6 Q4; to be tuned after measurement). */
export const NPC_BUDGETS = {
  /** NPCs visible at once in one default camera view (~18 x 19 cells) */
  perView: 40,
  /** active NPCs in the whole port in one period */
  perPort: 150,
  /** a zone's crowd in one period: it may all stand inside one view */
  perZone: 40,
  /** largest count one spawner may ask for in one period */
  perSpawner: 60,
} as const;
/** Upper bounds of routine fields. */
export const ROUTINE_LIMITS = { maxSteps: 16, maxPause: 600, maxPathPoints: 32 } as const;
/** Longest fixed-NPC label. */
export const NPC_LABEL_MAX = 40;
/** Id syntax for zones, npcs, spawners, spots and prop ids (same as port and building ids). */
export const REF_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const DEFAULT_STYLE: StyleId = 'iberian';
export const DEFAULT_ELEVATION_STEP = 0.25;
export const DEFAULT_FLOOR_HEIGHT = 2.4;
export const MIN_GRID = 4;
export const MAX_GRID = 256;
export const MAX_BUILDING_SIZE = 32;
export const MAX_LEVEL = 35;
export const MAX_VARIANT = 15;
/** Numeric limits enforced by validateLayout (exported so tools and UIs quote the same values). */
export const MAX_FLOORS = 6;
export const MIN_FLOOR_HEIGHT = 1.5;
export const MAX_FLOOR_HEIGHT = 5;
export const MIN_ELEVATION_STEP = 0.01;
export const MAX_ELEVATION_STEP = 2;
export const MIN_STAIRS_HEIGHT = 0.05;
export const MAX_STAIRS_HEIGHT = 1;
export const DEFAULT_STAIRS_HEIGHT = 0.5;
export const MAX_CRATE_STACK = CORE_PARAM_LIMITS.crateStack.max;
export const BOAT_LENGTH = CORE_PARAM_LIMITS.boatLength;
export const BOAT_BEAM = CORE_PARAM_LIMITS.boatBeam;
/**
 * Limits of anchored props (wall / roof / span placements):
 * - poleMaxHeight: a span's free-standing pole end, height above its cell's ground;
 * - roofAboveEave: a roof anchor's h lies between the wall top (floors x floorHeight) and that + this.
 * A wall anchor's h lies in 0..wall top. All heights are above the building base (the highest
 * ground under its footprint, the level the building stands on).
 */
export const ANCHOR_LIMITS = { poleMaxHeight: 6, roofAboveEave: 8 } as const;
/** Elevation row alphabet: one base-36 char per cell, index = level. */
export const LEVEL_CHARS = '0123456789abcdefghijklmnopqrstuvwxyz';

export const isFunctionalKind = (kind: string): boolean => BUILDING_KINDS.some((k) => k.id === kind && k.functional);
/** Automatic gable ridge axis: along the longer side (x on ties). */
export const autoRidge = (w: number, d: number): 'x' | 'z' => (w >= d ? 'x' : 'z');

// ---------------- normalised model ----------------
export interface Building {
  id: string;
  /** optional display label */
  name?: string;
  /** function type (default 'house') */
  kind: BuildingKind;
  /** architectural style override; omitted => inherits PortLayout.style */
  style?: StyleId;
  /** footprint origin cell + size in cells */
  x: number;
  z: number;
  w: number;
  d: number;
  floors: number;
  /** world units per floor (default 2.4) */
  floorHeight: number;
  roof: RoofType;
  /** ridge axis for gable roofs (default: along the longer side) */
  ridge: 'x' | 'z';
  roofTile: RoofTile;
  wall: WallStyle;
  door: Side;
  litWindows: boolean;
  /** decorative features from BUILDING_FEATURES (default []) */
  features: FeatureId[];
  /** 0..15 seed for per-building variation (default 0) */
  variant: number;
}

export interface Stairs {
  x: number;
  z: number;
  rise: Rise;
  height: number;
}

/**
 * Wall anchor of an attached/spanned prop: building id, side, position t 0..1 and height h above
 * the building base. Walls (north/south/east/west): t runs west->east along north/south walls and
 * north->south along east/west walls; 0 <= h <= wall top (floors x floorHeight). Roof: t runs
 * along the building's ridge axis through the middle of the footprint; wall top <= h <= wall top +
 * ANCHOR_LIMITS.roofAboveEave. See anchorPoint().
 */
export interface BuildingAnchor {
  building: string;
  side: AttachSide;
  t: number;
  h: number;
}
/**
 * Anchor on a face of a fortification prop (a type with `faces`: wall, gate, tower) addressed by
 * the prop's id. The faces are the sides of a square of half-size faces.half around the prop's
 * cell centre; t runs west->east / north->south along a face, h is above the prop cell's ground,
 * 0..the type's occluder height in the port style (roof: that height .. + roofAboveEave, t along
 * x). A face is usable only when the neighbouring cell on that side holds no building and no
 * other fortification piece. See propAnchorPoint().
 */
export interface PropAnchor {
  prop: string;
  side: AttachSide;
  t: number;
  h: number;
}
/** What a wall / roof prop (attach) or a span end hangs on: a building wall or roof, or a face of a fortification prop. */
export type WallAnchor = BuildingAnchor | PropAnchor;
/** A free-standing pole at a cell (x, z), h above that cell's ground (span ends only). */
export interface PoleAnchor {
  x: number;
  z: number;
  h: number;
}
/** A span end: a wall anchor (building or prop) or a pole. */
export type SpanAnchor = WallAnchor | PoleAnchor;
export const isPoleAnchor = (a: SpanAnchor): a is PoleAnchor => !('building' in a) && !('prop' in a);
export const isPropAnchor = (a: SpanAnchor): a is PropAnchor => 'prop' in a;
export const isBuildingAnchor = (a: SpanAnchor): a is BuildingAnchor => 'building' in a;
/** Short text of an anchor for maps and tool output: "b1 south t=0.5 h=2", "prop gate-1 south …", "pole 3,4 h=2". */
export const anchorText = (a: SpanAnchor): string =>
  isPoleAnchor(a) ? `pole ${a.x},${a.z} h=${a.h}` : `${isPropAnchor(a) ? `prop ${a.prop}` : a.building} ${a.side} t=${a.t} h=${a.h}`;
/** v3 placement fields every prop may carry. */
export interface PropPlacement {
  /** unique prop id (needed when something references the prop or to address it; addProp gives wall/roof/span props one) */
  id?: string;
  /** zh display name (needs an id): "北门", "海关吊车" — get_port and the designer show it */
  label?: string;
  rot?: PropRotation;
  attach?: WallAnchor;
  span?: [SpanAnchor, SpanAnchor];
}

/** A parameter value of a prop (int / number / enum value). */
export type PropParamValue = string | number;
/**
 * A placed prop: generic fields + the parameters its type declares (PropTypeInfo.params), stored
 * flat like in the file (crate `stack`, tree `variant`, stall `awning`, boat `length` … and any
 * parameter a definition file declares). Validation fills every declared parameter (defaults
 * included); keys a type does not declare are rejected.
 * x, z: 'cell' the cell; 'rect' the north-west cell of the (rotated) footprint; 'free' the float
 * centre; 'wall' / 'roof' / 'span' the cell derived from the anchor (anchorCell, not written to
 * the file: the anchor is the source of truth).
 */
export interface Prop extends PropPlacement {
  type: PropType;
  x: number;
  z: number;
  /** code-core parameters (typed for the builders; undefined on types that do not declare them) */
  stack?: number;
  variant?: TreeVariant;
  awning?: Awning;
  length?: number;
  beam?: number;
  heading?: 'x' | 'z';
  kind?: BoatKind;
  sails?: SailState;
  /** any other declared parameter */
  [param: string]: unknown;
}
/** Kept name: every prop has the same shape now (a cell / rect prop is a Prop with x, z its cell). */
export type CellProp = Prop;
/** A `boat` (code:boat builder) with its parameters filled in by validation. */
export type BoatProp = Prop & { length: number; beam: number; heading: 'x' | 'z'; kind: BoatKind; sails: SailState };
/** True for props with the 'free' footprint trait (float centre on water, no cell): boats, and definition props placed 'free-water'. */
export const isFreeProp = (p: Prop): boolean => propTraits(p.type).footprint === 'free';
/** True for boats (the code:boat builder), whose hull fields are always present after validation. */
export const isBoatProp = (p: Prop): p is BoatProp => p.type === 'boat';
/** True for wall / roof / span props (positioned by their anchors, no cell of their own). */
export const isAnchoredProp = (p: Prop): boolean => {
  const f = propTraits(p.type).footprint;
  return f === 'wall' || f === 'roof' || f === 'span';
};

/**
 * Cells a prop occupies: 'cell' its cell, 'rect' its w x d footprint (definition size; rot 90 /
 * 270 swap w and d; x, z = north-west cell); null for free / wall / roof / span props.
 */
export function propFootprint(p: Pick<Prop, 'type' | 'x' | 'z' | 'rot'>): { x: number; z: number; w: number; d: number } | null {
  const f = propTraits(p.type).footprint;
  if (f === 'cell') return { x: p.x, z: p.z, w: 1, d: 1 };
  if (f !== 'rect') return null;
  const [w, d] = rectSize(propInfo(p.type), p.rot);
  return { x: p.x, z: p.z, w, d };
}
/** Footprint size of a rect type at a rotation. */
export const rectSize = (info: PropTypeInfo, rot: number | undefined): [number, number] => {
  const [w, d] = info.size ?? [1, 1];
  return rot === 90 || rot === 270 ? [d, w] : [w, d];
};

/** Wall top of a building above its base: floors x floorHeight. */
export const wallHeight = (b: Pick<Building, 'floors' | 'floorHeight'>): number => b.floors * b.floorHeight;
/** Base of a building: the highest ground under its footprint (what it stands on). */
export function buildingBase(L: Pick<PortLayout, 'elevation' | 'width' | 'depth'>, b: Pick<Building, 'x' | 'z' | 'w' | 'd'>): number {
  let base = -Infinity;
  for (let z = Math.max(0, b.z); z < Math.min(L.depth, b.z + b.d); z++) for (let x = Math.max(0, b.x); x < Math.min(L.width, b.x + b.w); x++) base = Math.max(base, L.elevation[z][x]);
  return base === -Infinity ? 0 : base;
}

/** World position of an anchor on a building (see WallAnchor). */
export interface AnchorPoint {
  /** world point: x east, y up (base + h), z south */
  x: number;
  y: number;
  z: number;
  /** outward unit normal of the wall in the ground plane ([0, 0] for a roof anchor) */
  nx: number;
  nz: number;
  /** wall: the cell just outside the wall at t; roof: the footprint cell under the point */
  cell: [number, number];
}
/** Resolves a wall / roof anchor to a world point (pure: building geometry + its base). */
export function anchorPoint(b: Building, a: Pick<WallAnchor, 'side' | 't' | 'h'>, base: number): AnchorPoint {
  const along = (n: number) => Math.min(n - 1, Math.max(0, Math.floor(a.t * n)));
  const y = base + a.h;
  switch (a.side) {
    case 'north':
      return { x: b.x + a.t * b.w, y, z: b.z, nx: 0, nz: -1, cell: [b.x + along(b.w), b.z - 1] };
    case 'south':
      return { x: b.x + a.t * b.w, y, z: b.z + b.d, nx: 0, nz: 1, cell: [b.x + along(b.w), b.z + b.d] };
    case 'west':
      return { x: b.x, y, z: b.z + a.t * b.d, nx: -1, nz: 0, cell: [b.x - 1, b.z + along(b.d)] };
    case 'east':
      return { x: b.x + b.w, y, z: b.z + a.t * b.d, nx: 1, nz: 0, cell: [b.x + b.w, b.z + along(b.d)] };
    case 'roof':
      return b.ridge === 'x'
        ? { x: b.x + a.t * b.w, y, z: b.z + b.d / 2, nx: 0, nz: 0, cell: [b.x + along(b.w), b.z + Math.floor((b.d - 1) / 2)] }
        : { x: b.x + b.w / 2, y, z: b.z + a.t * b.d, nx: 0, nz: 0, cell: [b.x + Math.floor((b.w - 1) / 2), b.z + along(b.d)] };
  }
}
/**
 * Resolves an anchor on a face of a fortification prop standing on cell (px, pz) whose faces have
 * half-size `half`; `ground` = the cell's elevation. cell = the neighbouring cell on that side
 * (roof: the prop's own cell).
 */
export function propAnchorPoint(px: number, pz: number, half: number, a: Pick<PropAnchor, 'side' | 't' | 'h'>, ground: number): AnchorPoint {
  const cx = px + 0.5;
  const cz = pz + 0.5;
  const along = -half + a.t * 2 * half;
  const y = ground + a.h;
  switch (a.side) {
    case 'north':
      return { x: cx + along, y, z: cz - half, nx: 0, nz: -1, cell: [px, pz - 1] };
    case 'south':
      return { x: cx + along, y, z: cz + half, nx: 0, nz: 1, cell: [px, pz + 1] };
    case 'west':
      return { x: cx - half, y, z: cz + along, nx: -1, nz: 0, cell: [px - 1, pz] };
    case 'east':
      return { x: cx + half, y, z: cz + along, nx: 1, nz: 0, cell: [px + 1, pz] };
    case 'roof':
      return { x: cx + along, y, z: cz, nx: 0, nz: 0, cell: [px, pz] };
  }
}
/**
 * World point of an anchor: a building wall / roof (anchorPoint), a face of a fortification prop
 * (propAnchorPoint) or a pole top at the centre of its cell. Null if the building / prop does not
 * exist or the prop type has no faces.
 */
export function spanEndPoint(L: Pick<PortLayout, 'buildings' | 'props' | 'elevation' | 'width' | 'depth'>, a: SpanAnchor): AnchorPoint | null {
  if (isPoleAnchor(a)) {
    const g = L.elevation[a.z]?.[a.x] ?? 0;
    return { x: a.x + 0.5, y: g + a.h, z: a.z + 0.5, nx: 0, nz: 0, cell: [a.x, a.z] };
  }
  if (isPropAnchor(a)) {
    const q = L.props.find((r) => r.id === a.prop);
    const half = q ? propInfo(q.type).faces?.half : undefined;
    return q && half !== undefined ? propAnchorPoint(q.x, q.z, half, a, L.elevation[q.z]?.[q.x] ?? 0) : null;
  }
  const b = L.buildings.find((q) => q.id === a.building);
  return b ? anchorPoint(b, a, buildingBase(L, b)) : null;
}
/** Horizontal length of a span between its two end points. */
export const spanLength = (a: AnchorPoint, b: AnchorPoint): number => Math.hypot(b.x - a.x, b.z - a.z);

/**
 * One routine step (npc-designer.md §3.2). Targets are "<kind>:<ref>" strings (TARGET_KINDS):
 * zone:<zone id>, spot:<spot id>, door:<building id>, prop:<prop id>, edge:<north|south|east|west>.
 * Fields by verb: idle {at?, facing?}; wander {zone, pause?}; goto {target, then?}; patrol
 * {zone | path}; carry {from, to, item?}; absent {}; work/talk/sit {at}; lightLanterns {zone}.
 */
export interface RoutineStep {
  when: Period | '*';
  do: RoutineVerb;
  target?: string;
  then?: 'enter';
  zone?: string;
  at?: string;
  from?: string;
  to?: string;
  item?: CarryItem;
  /** wander: seconds to stop between walks [min, max] */
  pause?: [number, number];
  /** patrol: waypoint cells */
  path?: [number, number][];
  facing?: Facing;
}

export interface Npc {
  /** unique id (format 3; files 1/2 get npc-1, npc-2 … in array order) */
  id: string;
  /**
   * Cell coordinates: the NPC stands at (x + 0.5, z + 0.5). Integers in format 1/2; format 3 allows
   * fractions (same anchor) once V3_ENABLED.npcFractional is on.
   */
  x: number;
  z: number;
  facing: Facing;
  palette: NpcPalette;
  /** optional zh display name of this character (format 3; e.g. "点灯人若昂"): who they are lives here, not only in the port notes */
  label?: string;
  /** omitted = DEFAULT_NPC_ARCHETYPE */
  archetype?: NpcArchetype;
  /** omitted = stands here all day (the format 1/2 behaviour) */
  routine?: RoutineStep[];
}

export interface ZoneRect {
  x: number;
  z: number;
  w: number;
  d: number;
}
/** A named area: union of rects (docs/6-design README §G2). */
export interface Zone {
  id: string;
  label: string;
  tags: ZoneTag[];
  rects: ZoneRect[];
}

/** A zone as written in a file / passed to addZone (tags default to []). */
export type ZoneInput = Omit<Zone, 'tags'> & { tags?: ZoneTag[] };

/**
 * An activity point (npc-designer.md §3.2, phase N4): where a `work`, `talk` or `sit` step happens.
 * Exactly one of: a free cell {x, z} (the agent stands at x + 0.5, z + 0.5); beside a cell / rect prop
 * {prop: {id | at, side?}} (the cell on that side of its footprint; default for sell spots the first
 * free of east / west (by the prop's column parity), south, north, for other kinds south, east, west,
 * north); in front of a building face {building: {id, side, t?}} (the cell just outside
 * that wall, t = 0 west / north end .. 1, default 0.5). See spotPlace().
 */
export interface Spot {
  id: string;
  kind: SpotKind;
  /** optional zh display name ("鱼摊", "码头石沿") */
  label?: string;
  x?: number;
  z?: number;
  prop?: { at?: [number, number]; id?: string; side?: Side };
  building?: { id: string; side: Side; t?: number };
  /** which way the agent faces there (default: toward the prop, away from the wall; a seat faces away from its prop; a free cell faces down) */
  facing?: Facing;
}

/** Where a spot puts its agent: the cell (integer x, z) and the facing. */
export interface SpotPlace {
  x: number;
  z: number;
  facing: Facing;
}
const FACING_OF_SIDE: Record<Side, Facing> = { north: 'up', south: 'down', east: 'right', west: 'left' };
const OPPOSITE: Record<Side, Side> = { north: 'south', south: 'north', east: 'west', west: 'east' };
/** The cell just outside the middle of footprint `f`'s side (t = position along it, 0..1). */
function outside(f: { x: number; z: number; w: number; d: number }, side: Side, t = 0.5): [number, number] {
  const i = (len: number) => Math.round(Math.min(1, Math.max(0, t)) * (len - 1));
  switch (side) {
    case 'north':
      return [f.x + i(f.w), f.z - 1];
    case 'south':
      return [f.x + i(f.w), f.z + f.d];
    case 'west':
      return [f.x - 1, f.z + i(f.d)];
    case 'east':
      return [f.x + f.w, f.z + i(f.d)];
  }
}

/**
 * Resolves a spot to its cell and facing (pure geometry; `free(x, z)` = may an agent stand there,
 * used to pick a prop's side when none is given). Returns a problem text when it cannot be placed.
 */
export function spotPlace(s: Spot, L: Pick<PortLayout, 'buildings' | 'props'>, free: (x: number, z: number) => boolean = () => true): SpotPlace | string {
  if (s.building) {
    const b = L.buildings.find((q) => q.id === s.building!.id);
    if (!b) return `building "${s.building.id}" does not exist`;
    const [x, z] = outside(b, s.building.side, s.building.t ?? 0.5);
    return { x, z, facing: s.facing ?? FACING_OF_SIDE[s.building.side] };
  }
  if (s.prop) {
    const pr = s.prop;
    const q = pr.id !== undefined ? L.props.find((r) => r.id === pr.id) : L.props.find((r) => pr.at && Math.floor(r.x) === pr.at[0] && Math.floor(r.z) === pr.at[1] && propFootprint(r));
    if (!q) return pr.id !== undefined ? `prop "${pr.id}" does not exist` : `no cell or rect prop stands on ${pr.at?.[0]},${pr.at?.[1]}`;
    const f = propFootprint(q);
    if (!f) return `prop ${q.id ?? q.type} has no cells of its own (bind the spot to a building face or a cell instead)`;
    // default side: a seller stands east or west of the stall (alternating with the stall's column
    // along a row), facing it — south he would stand between the camera and his goods, north the
    // awning hides him; other kinds try south first
    const ew: Side[] = Math.floor(q.x) % 2 === 0 ? ['east', 'west'] : ['west', 'east'];
    const sides: Side[] = pr.side ? [pr.side] : s.kind === 'sell' ? [...ew, 'south', 'north'] : ['south', 'east', 'west', 'north'];
    const side = sides.find((sd) => free(...outside(f, sd))) ?? sides[0];
    const [x, z] = outside(f, side);
    return { x, z, facing: s.facing ?? (s.kind === 'sit' ? FACING_OF_SIDE[side] : FACING_OF_SIDE[OPPOSITE[side]]) };
  }
  return { x: s.x ?? 0, z: s.z ?? 0, facing: s.facing ?? 'down' };
}

/** A crowd spawner: per period headcount of one or several archetypes inside a zone. */
export interface Population {
  id: string;
  archetype: NpcArchetype | NpcArchetype[];
  zone: string;
  count: Record<Period, number>;
  seed: number;
  /** replaces the archetypes' default routine */
  routineOverride?: RoutineStep[];
}

export type Edges = Record<Side, EdgeType>;

export interface PortLayout {
  format: 3;
  name: string;
  /** port-level default architectural style */
  style: StyleId;
  /** what lies beyond each side of the grid */
  edges: Edges;
  /** free-text design intent / sources */
  notes: string;
  width: number;
  depth: number;
  /** ground[z][x] */
  ground: CellType[][];
  /** world units per elevation level */
  elevationStep: number;
  /** levels[z][x], integers 0..35: the source of truth for heights */
  levels: number[][];
  /** elevation[z][x] in world units (top of ground surface) = levels * elevationStep (derived) */
  elevation: number[][];
  stairs: Stairs[];
  buildings: Building[];
  props: Prop[];
  npcs: Npc[];
  /** v3 (empty for older files) */
  zones: Zone[];
  spots: Spot[];
  population: Population[];
  spawn: { x: number; z: number };
}

// ---------------- raw (file) shapes ----------------
/** A building as written in a file / passed to ops. Optional fields take their defaults. */
export interface BuildingInput {
  id?: string;
  name?: string;
  kind?: BuildingKind;
  style?: StyleId;
  x: number;
  z: number;
  w: number;
  d: number;
  floors: number;
  floorHeight?: number;
  roof: RoofType;
  ridge?: 'x' | 'z';
  roofTile?: RoofTile;
  wall: WallStyle;
  door?: Side;
  litWindows?: boolean;
  features?: FeatureId[];
  variant?: number;
}

/** A prop as written in a file / passed to ops: generic fields + the type's declared parameters (top-level keys). */
export interface PropInput {
  type: PropType;
  /** cell / rect / free props; wall, roof and span props omit x, z (their anchors place them) */
  x?: number;
  z?: number;
  stack?: number;
  variant?: number;
  awning?: Awning;
  length?: number;
  beam?: number;
  heading?: 'x' | 'z';
  /** boat: ship type (default skiff; sets the default length/beam) */
  kind?: BoatKind;
  /** boat: sail state (default furled) */
  sails?: SailState;
  /** v3 placement (see PropPlacement) */
  id?: string;
  rot?: PropRotation;
  attach?: WallAnchor;
  span?: [SpanAnchor, SpanAnchor];
  /** parameters declared by a definition file */
  [param: string]: unknown;
}

export interface StairsInput {
  x: number;
  z: number;
  rise: Rise;
  height?: number;
}

export interface NpcInput {
  /** required in format 3 files; addNpc generates one */
  id?: string;
  /** optional zh display name */
  label?: string;
  x: number;
  z: number;
  facing?: Facing;
  palette?: NpcPalette;
  archetype?: NpcArchetype;
  routine?: RoutineStep[];
}

export interface PopulationInput {
  id: string;
  archetype: NpcArchetype | NpcArchetype[];
  zone: string;
  count: Partial<Record<Period, number>>;
  seed?: number;
  routineOverride?: RoutineStep[];
}

/** The on-disk file shape (format 3). validateLayout also accepts v1/v2 files (no format/style/zones/ids …). */
export interface RawPort {
  format?: number;
  name?: string;
  style?: StyleId;
  edges?: Partial<Edges>;
  notes?: string;
  width: number;
  depth: number;
  legend: Record<string, CellType>;
  ground: string[];
  elevationStep?: number;
  elevation: string[];
  stairs?: StairsInput[];
  buildings: BuildingInput[];
  props: PropInput[];
  npcs?: NpcInput[];
  zones?: ZoneInput[];
  spots?: Spot[];
  population?: PopulationInput[];
  spawn: { x: number; z: number };
}

export class LayoutError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`Invalid port layout:\n  - ${problems.join('\n  - ')}`);
    this.name = 'LayoutError';
    this.problems = problems;
  }
}

/**
 * The cell directly outside the middle of the building's door side.
 * For even side lengths the lower-index of the two middle cells is used.
 */
export function doorCell(b: Pick<Building, 'x' | 'z' | 'w' | 'd' | 'door'>): { x: number; z: number } {
  const mx = b.x + Math.floor((b.w - 1) / 2);
  const mz = b.z + Math.floor((b.d - 1) / 2);
  switch (b.door) {
    case 'north':
      return { x: mx, z: b.z - 1 };
    case 'south':
      return { x: mx, z: b.z + b.d };
    case 'east':
      return { x: b.x + b.w, z: mz };
    case 'west':
      return { x: b.x - 1, z: mz };
  }
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Validates raw JSON (v1 or v2) and returns a normalised layout. Throws LayoutError listing every problem. */
export function validateLayout(raw: unknown): PortLayout {
  const p: string[] = [];
  if (!isObj(raw)) throw new LayoutError(['root must be an object']);

  const num = (o: Obj, k: string, where: string, opt?: { min?: number; max?: number; int?: boolean; def?: number }): number => {
    const v = o[k];
    if (v === undefined && opt?.def !== undefined) return opt.def;
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      p.push(`${where}.${k} must be a number`);
      return opt?.def ?? 0;
    }
    if (opt?.int && !Number.isInteger(v)) p.push(`${where}.${k} must be an integer`);
    if (opt?.min !== undefined && v < opt.min) p.push(`${where}.${k} must be >= ${opt.min}`);
    if (opt?.max !== undefined && v > opt.max) p.push(`${where}.${k} must be <= ${opt.max}`);
    return v;
  };
  const oneOf = <T extends string | number>(o: Obj, k: string, where: string, allowed: readonly T[], def?: T): T => {
    const v = o[k];
    if (v === undefined && def !== undefined) return def;
    if (!(allowed as readonly unknown[]).includes(v)) {
      p.push(`${where}.${k} must be one of ${allowed.join('|')}`);
      return def ?? allowed[0];
    }
    return v as T;
  };

  if (raw.format !== undefined && raw.format !== 1 && raw.format !== 2 && raw.format !== 3) p.push('layout.format must be 1, 2 or 3 (absent = 1)');
  const v3 = raw.format === 3;
  const name = typeof raw.name === 'string' ? raw.name : 'port';
  const style = oneOf(raw, 'style', 'layout', idsOf(STYLES), DEFAULT_STYLE);
  const edges: Edges = { north: 'water', south: 'water', east: 'water', west: 'water' };
  if (raw.edges !== undefined) {
    if (!isObj(raw.edges)) p.push('layout.edges must be an object of side -> water|land');
    else
      for (const k of Object.keys(raw.edges)) {
        if (!(idsOf(SIDES) as string[]).includes(k)) p.push(`layout.edges has unknown side "${k}" (expected ${idsOf(SIDES).join('|')})`);
        else edges[k as Side] = oneOf(raw.edges, k, 'layout.edges', idsOf(EDGE_TYPES));
      }
  }
  let notes = '';
  if (raw.notes !== undefined) {
    if (typeof raw.notes !== 'string') p.push('layout.notes must be a string');
    else notes = raw.notes;
  }
  const width = num(raw, 'width', 'layout', { min: MIN_GRID, max: MAX_GRID, int: true });
  const depth = num(raw, 'depth', 'layout', { min: MIN_GRID, max: MAX_GRID, int: true });

  // legend + ground grid
  const legend = new Map<string, CellType>();
  if (!isObj(raw.legend)) p.push('layout.legend must be an object of char -> cell type');
  else {
    for (const [ch, t] of Object.entries(raw.legend)) {
      if (ch.length !== 1) p.push(`legend key "${ch}" must be a single character`);
      if (typeof t !== 'string' || !(CELL_TYPES as readonly string[]).includes(t)) p.push(`legend["${ch}"] must be one of ${CELL_TYPES.join('|')}`);
      else legend.set(ch, t as CellType);
    }
  }
  const ground: CellType[][] = [];
  if (!Array.isArray(raw.ground) || raw.ground.length !== depth) p.push(`layout.ground must be an array of ${depth} strings`);
  else
    raw.ground.forEach((row, z) => {
      if (typeof row !== 'string' || row.length !== width) {
        p.push(`ground[${z}] must be a string of length ${width}`);
        ground.push(new Array<CellType>(width).fill('grass'));
        return;
      }
      ground.push(
        [...row].map((ch, x) => {
          const t = legend.get(ch);
          if (!t) p.push(`ground[${z}][${x}] uses unknown legend char "${ch}"`);
          return t ?? 'grass';
        }),
      );
    });

  const step = num(raw, 'elevationStep', 'layout', { min: MIN_ELEVATION_STEP, max: MAX_ELEVATION_STEP, def: DEFAULT_ELEVATION_STEP });
  const levels: number[][] = [];
  if (!Array.isArray(raw.elevation) || raw.elevation.length !== depth) p.push(`layout.elevation must be an array of ${depth} strings of base-36 level chars (0-9a-z)`);
  else
    raw.elevation.forEach((row, z) => {
      if (typeof row !== 'string' || row.length !== width || !/^[0-9a-z]+$/.test(row)) {
        p.push(`elevation[${z}] must be ${width} base-36 level chars (0-9a-z)`);
        levels.push(new Array<number>(width).fill(0));
        return;
      }
      levels.push([...row].map((ch) => LEVEL_CHARS.indexOf(ch)));
    });
  const elevation = levels.map((row) => row.map((l) => l * step));

  const inGrid = (x: number, z: number) => x >= 0 && z >= 0 && x < width && z < depth;
  const cellAt = (x: number, z: number): CellType | undefined => ground[z]?.[x];
  const key = (x: number, z: number) => `${x},${z}`;

  // stairs
  const stairs: Stairs[] = [];
  const stairCells = new Set<string>();
  if (raw.stairs !== undefined && !Array.isArray(raw.stairs)) p.push('layout.stairs must be an array');
  (Array.isArray(raw.stairs) ? raw.stairs : []).forEach((s, i) => {
    const w = `stairs[${i}]`;
    if (!isObj(s)) return void p.push(`${w} must be an object`);
    const st: Stairs = {
      x: num(s, 'x', w, { int: true }),
      z: num(s, 'z', w, { int: true }),
      rise: oneOf(s, 'rise', w, idsOf(RISES)),
      height: num(s, 'height', w, { min: MIN_STAIRS_HEIGHT, max: MAX_STAIRS_HEIGHT, def: DEFAULT_STAIRS_HEIGHT }),
    };
    if (!inGrid(st.x, st.z)) p.push(`${w} is outside the grid at ${st.x},${st.z}`);
    else if (cellAt(st.x, st.z) === 'water') p.push(`${w} is on water at ${st.x},${st.z}`);
    if (stairCells.has(key(st.x, st.z))) p.push(`${w} shares cell ${st.x},${st.z} with other stairs`);
    stairCells.add(key(st.x, st.z));
    stairs.push(st);
  });

  // buildings
  const occupied = new Map<string, string>(); // cell -> building id
  const buildings: Building[] = [];
  const idCount = new Map<string, number>();
  if (!Array.isArray(raw.buildings)) p.push('layout.buildings must be an array');
  const rawBuildings = Array.isArray(raw.buildings) ? raw.buildings : [];
  for (const b of rawBuildings) if (isObj(b) && typeof b.id === 'string') idCount.set(b.id, (idCount.get(b.id) ?? 0) + 1);
  rawBuildings.forEach((b, i) => {
    const w = `buildings[${i}]`;
    if (!isObj(b)) return void p.push(`${w} must be an object`);
    const bw = num(b, 'w', w, { int: true, min: 1, max: MAX_BUILDING_SIZE });
    const bd = num(b, 'd', w, { int: true, min: 1, max: MAX_BUILDING_SIZE });
    let id: string;
    if (b.id === undefined) {
      id = `b${i}`;
      if (idCount.has(id)) p.push(`${w} has no id and its automatic id "${id}" collides with an explicit building id`);
    } else if (typeof b.id !== 'string' || b.id === '') {
      p.push(`${w}.id must be a non-empty string`);
      id = `b${i}`;
    } else {
      id = b.id;
      if ((idCount.get(id) ?? 0) > 1) p.push(`${w}.id "${id}" is used by more than one building`);
    }
    const features: FeatureId[] = [];
    if (b.features !== undefined) {
      if (!Array.isArray(b.features)) p.push(`${w}.features must be an array of feature ids`);
      else
        b.features.forEach((f, k) => {
          if (!(idsOf(BUILDING_FEATURES) as unknown[]).includes(f)) p.push(`${w}.features[${k}] must be one of ${idsOf(BUILDING_FEATURES).join('|')}`);
          else if (features.includes(f as FeatureId)) p.push(`${w}.features lists "${f}" twice`);
          else features.push(f as FeatureId);
        });
    }
    const bl: Building = {
      id,
      kind: oneOf(b, 'kind', w, idsOf(BUILDING_KINDS), 'house'),
      x: num(b, 'x', w, { int: true }),
      z: num(b, 'z', w, { int: true }),
      w: bw,
      d: bd,
      floors: num(b, 'floors', w, { int: true, min: 1, max: MAX_FLOORS }),
      floorHeight: num(b, 'floorHeight', w, { min: MIN_FLOOR_HEIGHT, max: MAX_FLOOR_HEIGHT, def: DEFAULT_FLOOR_HEIGHT }),
      roof: oneOf(b, 'roof', w, idsOf(ROOF_TYPES)),
      ridge: oneOf(b, 'ridge', w, ['x', 'z'] as const, autoRidge(bw, bd)),
      roofTile: oneOf(b, 'roofTile', w, idsOf(ROOF_TILES), 'terracotta'),
      wall: oneOf(b, 'wall', w, idsOf(WALL_STYLES)),
      door: oneOf(b, 'door', w, idsOf(SIDES), 'south'),
      litWindows: b.litWindows === true,
      features,
      variant: num(b, 'variant', w, { int: true, min: 0, max: MAX_VARIANT, def: 0 }),
    };
    if (b.style !== undefined) bl.style = oneOf(b, 'style', w, idsOf(STYLES));
    if (b.name !== undefined) {
      if (typeof b.name !== 'string') p.push(`${w}.name must be a string`);
      else bl.name = b.name;
    }
    // one problem per kind of collision (first cell + cell count), naming the other building
    const hits = new Map<string, { first: string; n: number }>();
    const hit = (what: string, x: number, z: number) => {
      const h = hits.get(what);
      if (h) h.n++;
      else hits.set(what, { first: `${x},${z}`, n: 1 });
    };
    const newCells: string[] = [];
    for (let z = bl.z; z < bl.z + bl.d; z++)
      for (let x = bl.x; x < bl.x + bl.w; x++) {
        if (!inGrid(x, z)) {
          hit('footprint leaves the grid', x, z);
          continue;
        }
        if (cellAt(x, z) === 'water') hit('footprint is on water', x, z);
        const other = occupied.get(key(x, z));
        if (other !== undefined) hit(`overlaps another building (${other})`, x, z);
        if (stairCells.has(key(x, z))) p.push(`${w} (${bl.id}) footprint covers stairs at ${x},${z}`);
        newCells.push(key(x, z));
      }
    for (const [what, h] of hits) p.push(`${w} (${bl.id}) ${what} at ${h.first}${h.n > 1 ? ` (${h.n} cells)` : ''}`);
    for (const k of newCells) occupied.set(k, bl.id);
    buildings.push(bl);
  });

  // ---------------- props ----------------
  // Placement by the type's footprint trait (styles.ts PLACEMENT_KINDS): cell / rect occupy cells
  // (at most one such prop per cell), free = float centre on water, wall / roof = `attach`,
  // span = `span`. Every type declares its parameters (PropTypeInfo.params); other keys are errors.
  const buildingById = new Map(buildings.map((b) => [b.id, b]));
  const baseOf = new Map<string, number>();
  const baseOfB = (b: Building) => {
    let v = baseOf.get(b.id);
    if (v === undefined) baseOf.set(b.id, (v = buildingBase({ elevation, width, depth }, b)));
    return v;
  };
  const GEN_KEYS = ['type', 'id', 'label', 'x', 'z', 'rot', 'attach', 'span'];
  const kindGate: Record<string, V3Feature> = { rect: 'placementRect', wall: 'placementWall', span: 'placementSpan', roof: 'placementRoof' };
  /** declared parameters of a type, defaults filled in (defaultBy after the parameters it reads), in declaration order */
  const paramsOf = (r: Obj, w: string, info: PropTypeInfo): Record<string, PropParamValue> => {
    const got: Record<string, PropParamValue> = {};
    for (const s of [...info.params.filter((q) => !q.defaultBy), ...info.params.filter((q) => q.defaultBy)]) {
      let def = s.default;
      if (s.defaultBy) {
        const by = got[s.defaultBy.param];
        if (by !== undefined && s.defaultBy.values[String(by)] !== undefined) def = s.defaultBy.values[String(by)];
      }
      got[s.id] = s.type === 'enum' ? oneOf(r, s.id, w, s.values ?? [], def) : num(r, s.id, w, { int: s.type === 'int', min: s.min, max: s.max, def: def as number });
    }
    return Object.fromEntries(info.params.map((s) => [s.id, got[s.id]]));
  };
  // fortification props with faces (wall / tower / gate) others may hang on, found before the
  // props are validated in order (an anchor may name a prop later in the list)
  const rawProps = Array.isArray(raw.props) ? raw.props : [];
  const facedById = new Map<string, { type: string; x: number; z: number; half: number }>();
  const facedCells = new Map<string, string>(); // cell -> type of the faced prop there
  const rawPropIds = new Map<string, string>(); // id -> type
  for (const r of rawProps) {
    if (!isObj(r) || !isPropType(r.type)) continue;
    if (typeof r.id === 'string') rawPropIds.set(r.id, r.type);
    const half = propInfo(r.type).faces?.half;
    if (half === undefined || !Number.isInteger(r.x) || !Number.isInteger(r.z)) continue;
    facedCells.set(key(r.x as number, r.z as number), r.type);
    if (typeof r.id === 'string') facedById.set(r.id, { type: r.type, x: r.x as number, z: r.z as number, half });
  }
  /** an anchor on a face of a fortification prop */
  const propAnchor = (a: Obj, where: string, want: 'wall' | 'roof', type: string, side: AttachSide, t: number, h: number): { anchor: WallAnchor; at: AnchorPoint } | null => {
    if (a.building !== undefined) return void p.push(`${where} gives both building and prop (give one)`), null;
    if (typeof a.prop !== 'string' || !a.prop) return void p.push(`${where}.prop must be a prop id`), null;
    const q = facedById.get(a.prop);
    if (!q) {
      const other = rawPropIds.get(a.prop);
      const faced = propTypes().filter((x) => x.faces).map((x) => x.id).join(', ');
      return void p.push(other ? `${where}.prop "${a.prop}" is a ${other}, which has no faces to hang on (types with faces: ${faced})` : `${where} refers to prop "${a.prop}", which does not exist`), null;
    }
    if (want === 'roof' && side !== 'roof') return void p.push(`${where}.side must be "roof" for a roof prop (${type})`), null;
    if (want === 'wall' && side === 'roof') return void p.push(`${where}.side must be a wall (north|south|east|west), not "roof", for ${type}`), null;
    const anchor: PropAnchor = { prop: a.prop, side, t, h };
    const top = propOccluderHeight(q.type, style) ?? 0;
    const what = `${q.type} ${a.prop}`;
    if (side === 'roof') {
      if (h < top - 1e-9 || h > top + ANCHOR_LIMITS.roofAboveEave + 1e-9) p.push(`${where}.h ${h} must be on top of ${what}: ${+top.toFixed(3)}..${+(top + ANCHOR_LIMITS.roofAboveEave).toFixed(3)}`);
    } else if (h > top + 1e-9) p.push(`${where}.h ${h} is above the top of the ${side} face of ${what} (height ${+top.toFixed(3)})`);
    const at = propAnchorPoint(q.x, q.z, q.half, anchor, elevation[q.z]?.[q.x] ?? 0);
    if (side !== 'roof') {
      const k = key(at.cell[0], at.cell[1]);
      const cover = occupied.get(k) !== undefined ? `building ${occupied.get(k)}` : facedCells.has(k) ? `the ${facedCells.get(k)} at ${at.cell[0]},${at.cell[1]}` : null;
      if (cover) p.push(`${where}: the ${side} face of ${what} is covered by ${cover} (no free face to hang on)`);
    }
    return { anchor, at };
  };
  /** a wall / roof anchor ('wall' = a wall side for a wall prop or a span end, 'roof' = the roof) */
  const wallAnchor = (a: unknown, where: string, want: 'wall' | 'roof', type: string): { anchor: WallAnchor; at: AnchorPoint } | null => {
    if (!isObj(a)) return void p.push(`${where} must be {building, side, t, h} or {prop, side, t, h}`), null;
    const side = oneOf(a, 'side', where, idsOf(ATTACH_SIDES));
    const t = num(a, 't', where, { min: 0, max: 1 });
    const h = num(a, 'h', where, { min: 0 });
    if (a.prop !== undefined) return propAnchor(a, where, want, type, side, t, h);
    if (typeof a.building !== 'string' || !a.building) return void p.push(`${where}.building must be a building id`), null;
    const anchor: WallAnchor = { building: a.building, side, t, h };
    const b = buildingById.get(a.building);
    if (!b) return void p.push(`${where} refers to building "${a.building}", which does not exist`), null;
    if (want === 'roof' && side !== 'roof') return void p.push(`${where}.side must be "roof" for a roof prop (${type})`), null;
    if (want === 'wall' && side === 'roof') return void p.push(`${where}.side must be a wall (north|south|east|west), not "roof", for ${type}`), null;
    const top = wallHeight(b);
    if (side === 'roof') {
      if (h < top - 1e-9 || h > top + ANCHOR_LIMITS.roofAboveEave + 1e-9) p.push(`${where}.h ${h} must be on the roof of ${b.id}: ${+top.toFixed(3)}..${+(top + ANCHOR_LIMITS.roofAboveEave).toFixed(3)} (wall top ${+top.toFixed(3)} + up to ${ANCHOR_LIMITS.roofAboveEave})`);
    } else if (h > top + 1e-9) p.push(`${where}.h ${h} is above the top of the ${side} wall of ${b.id} (wall height ${+top.toFixed(3)})`);
    const at = anchorPoint(b, anchor, baseOfB(b));
    if (side !== 'roof') {
      const other = occupied.get(key(at.cell[0], at.cell[1]));
      if (other !== undefined) p.push(`${where}: the ${side} wall of ${b.id} at t=${t} is covered by building ${other} (no free face to hang on)`);
    }
    return { anchor, at };
  };
  /** a type whose definition says `absent` in the style the prop would be built in (a building's own style for anchors on it, else the port's) */
  const absentCheck = (wt: string, type: string, fields: PropPlacement) => {
    const absent = propInfo(type).absentIn;
    if (!absent?.length) return;
    const a = fields.attach ?? fields.span?.[0];
    const st = (a && isBuildingAnchor(a) ? buildingById.get(a.building)?.style : undefined) ?? style;
    if (absent.includes(st)) p.push(`${wt} is absent in style ${st}: its definition says styles.${st}.absent (pick another prop for this region)`);
  };
  const props: Prop[] = [];
  const propCells = new Map<string, string>(); // cell -> prop type (cell / rect footprints)
  const blockingCells = new Map<string, string>(); // cell -> prop type (cell / rect footprints with the `blocks` trait)
  if (!Array.isArray(raw.props)) p.push('layout.props must be an array');
  (Array.isArray(raw.props) ? raw.props : []).forEach((r, i) => {
    const w = `props[${i}]`;
    if (!isObj(r)) return void p.push(`${w} must be an object`);
    if (!isPropType(r.type)) return void oneOf(r, 'type', w, propTypes().map((q) => q.id));
    const type = r.type;
    const info = propInfo(type);
    const t = propTraits(type);
    const fp = t.footprint;
    const wt = `${w} (${type})`;
    if (kindGate[fp] && !v3Enabled(kindGate[fp])) p.push(`${wt}: ${gateMsg(kindGate[fp])}`);
    for (const k of Object.keys(r))
      if (!GEN_KEYS.includes(k) && !info.params.some((s) => s.id === k))
        p.push(`${wt}: "${k}" is not a field of ${type} (its parameters: ${info.params.map((s) => s.id).join(', ') || 'none'})`);
    const fields: PropPlacement = {};
    if (r.id !== undefined) {
      if (typeof r.id !== 'string' || !REF_ID_RE.test(r.id)) p.push(`${w}.id must match ${REF_ID_RE.source}`);
      else if (!v3Enabled('propId')) p.push(`${w}.id: ${gateMsg('propId')}`);
      else fields.id = r.id;
    }
    if (r.label !== undefined) {
      if (typeof r.label !== 'string' || !r.label.trim() || r.label.length > NPC_LABEL_MAX) p.push(`${w}.label must be a non-empty string of at most ${NPC_LABEL_MAX} chars (a zh display name)`);
      else if (r.id === undefined) p.push(`${w}.label needs an id (a named prop is one you can address)`);
      else fields.label = r.label;
    }
    if (r.rot !== undefined) {
      const rot = oneOf(r, 'rot', w, idsOf(PROP_ROTATIONS));
      if (!v3Enabled('propRot')) p.push(`${w}.rot: ${gateMsg('propRot')}`);
      else if (!info.rotatable) p.push(`${w}.rot: ${type} cannot be rotated (its definition does not allow rot${fp === 'cell' || fp === 'rect' || fp === 'roof' ? '' : ` for a ${info.placement} placement`})`);
      else fields.rot = rot;
    }
    if (r.attach !== undefined && !v3Enabled('propAttach')) p.push(`${w}.attach: ${gateMsg('propAttach')}`);
    if (r.span !== undefined && !v3Enabled('propSpan')) p.push(`${w}.span: ${gateMsg('propSpan')}`);
    const params = paramsOf(r, w, info);

    // ---- wall / roof / span: positioned by anchors, no cell of their own ----
    if (fp === 'wall' || fp === 'roof' || fp === 'span') {
      if (r.x !== undefined || r.z !== undefined) p.push(`${wt} is a ${info.placement} prop: omit x and z (its ${fp === 'span' ? 'span' : 'attach'} places it)`);
      let cell: [number, number] = [0, 0];
      if (fp === 'span') {
        if (r.attach !== undefined) p.push(`${wt} is a span prop: give span [anchor, anchor], not attach`);
        if (r.span === undefined) p.push(`${wt} needs span: [anchor, anchor] (each {building, side, t, h} or a pole {x, z, h})`);
        else if (!Array.isArray(r.span) || r.span.length !== 2) p.push(`${w}.span must be [anchor, anchor]`);
        else if (v3Enabled('propSpan')) {
          const ends = (r.span as unknown[]).map((a, k): { anchor: SpanAnchor; at: AnchorPoint } | null => {
            const where = `${w}.span[${k}]`;
            if (isObj(a) && a.building === undefined && a.prop === undefined) {
              // a free-standing pole on a land cell
              if (!info.spanAnchors?.includes('pole')) return void p.push(`${where} is a pole, but ${type} only hangs between walls (anchors: ${info.spanAnchors?.join('|') ?? 'wall'})`), null;
              const pole = { x: num(a, 'x', where, { int: true }), z: num(a, 'z', where, { int: true }), h: num(a, 'h', where, { min: 0, max: ANCHOR_LIMITS.poleMaxHeight }) };
              if (pole.h <= 0) p.push(`${where}.h must be > 0`);
              if (!inGrid(pole.x, pole.z)) p.push(`${where} pole is outside the grid at ${pole.x},${pole.z}`);
              else if (cellAt(pole.x, pole.z) === 'water') p.push(`${where} pole is on water at ${pole.x},${pole.z}`);
              else if (occupied.has(key(pole.x, pole.z))) p.push(`${where} pole is inside building ${occupied.get(key(pole.x, pole.z))} at ${pole.x},${pole.z}`);
              const g = elevation[pole.z]?.[pole.x] ?? 0;
              return { anchor: pole, at: { x: pole.x + 0.5, y: g + pole.h, z: pole.z + 0.5, nx: 0, nz: 0, cell: [pole.x, pole.z] } };
            }
            if (info.spanAnchors && !info.spanAnchors.includes('wall')) return void p.push(`${where} is a wall anchor, but ${type} only spans between poles`), null;
            return wallAnchor(a, where, 'wall', type);
          });
          const [e0, e1] = ends;
          if (e0 && e1) {
            fields.span = [e0.anchor, e1.anchor];
            const len = spanLength(e0.at, e1.at);
            const [lo, hi] = info.spanLength ?? [0, Infinity];
            if (len < lo - 1e-9 || len > hi + 1e-9) p.push(`${wt} spans ${+len.toFixed(3)} units between its anchors; its definition allows ${lo}..${hi}`);
            // a wall end must leave its wall outward, or the line runs through the building
            for (const [k, a, o] of [[0, e0, e1], [1, e1, e0]] as const)
              if (!isPoleAnchor(a.anchor) && (o.at.x - a.at.x) * a.at.nx + (o.at.z - a.at.z) * a.at.nz <= 1e-9)
                p.push(`${w}.span[${k}] leaves the ${a.anchor.side} ${isPropAnchor(a.anchor) ? `face of ${a.anchor.prop}` : `wall of ${a.anchor.building}`} backwards or sideways: the other end is not in front of that ${isPropAnchor(a.anchor) ? 'face' : 'wall'} (the line would run through or along the building)`);
            cell = [Math.floor((e0.at.x + e1.at.x) / 2), Math.floor((e0.at.z + e1.at.z) / 2)];
          }
        }
      } else {
        if (r.span !== undefined) p.push(`${wt} is a ${info.placement} prop: give attach {building, side, t, h}, not span`);
        if (r.attach === undefined) p.push(`${wt} needs attach: {building, side${fp === 'roof' ? ': "roof"' : ''}, t, h}`);
        else if (v3Enabled('propAttach')) {
          const a = wallAnchor(r.attach, `${w}.attach`, fp, type);
          if (a) {
            fields.attach = a.anchor;
            cell = a.at.cell;
          }
        }
      }
      absentCheck(wt, type, fields);
      props.push({ type, x: cell[0], z: cell[1], ...params, ...fields });
      return;
    }
    if (r.attach !== undefined || r.span !== undefined) p.push(`${wt} is a ${info.placement} prop: attach and span are only for wall, roof and span props`);

    // ---- free: float centre on the trait's surface ----
    if (fp === 'free') {
      const prop: Prop = { type, x: num(r, 'x', w), z: num(r, 'z', w), ...params, ...fields };
      const bc = cellAt(Math.floor(prop.x), Math.floor(prop.z));
      if (t.surface === 'water' ? bc !== 'water' : !bc || bc === 'water') p.push(`${wt} centre must be on ${t.surface} (${prop.x},${prop.z} is ${bc ?? 'outside the grid'})`);
      absentCheck(wt, type, fields);
      props.push(prop);
      return;
    }

    // ---- cell / rect: integer cells, at most one cell-occupying prop per cell ----
    const x = num(r, 'x', w, { int: true });
    const z = num(r, 'z', w, { int: true });
    const [fw, fd] = fp === 'rect' ? rectSize(info, fields.rot) : [1, 1];
    const hits = new Map<string, { first: string; n: number }>();
    const hit = (what: string, cx: number, cz: number) => {
      const h = hits.get(what);
      if (h) h.n++;
      else hits.set(what, { first: `${cx},${cz}`, n: 1 });
    };
    for (let cz = z; cz < z + fd; cz++)
      for (let cx = x; cx < x + fw; cx++) {
        const k = key(cx, cz);
        if (!inGrid(cx, cz)) hit('is outside the grid', cx, cz);
        else if (t.surface === 'land' && cellAt(cx, cz) === 'water') hit('is on water', cx, cz);
        else if (t.surface === 'water' && cellAt(cx, cz) !== 'water') hit('must be on water', cx, cz);
        else if (occupied.has(k)) hit(`is inside a building (${occupied.get(k)})`, cx, cz);
        if (stairCells.has(k)) hit('is on a stairs cell', cx, cz);
        if (propCells.has(k)) hit(`shares cell ${cx},${cz} with another prop (${propCells.get(k)})`, cx, cz);
        else propCells.set(k, type);
        if (t.blocks && !blockingCells.has(k)) blockingCells.set(k, type);
      }
    for (const [what, h] of hits) p.push(what.startsWith('shares cell') ? `${wt} ${what}${h.n > 1 ? ` (and ${h.n - 1} more cell(s))` : ''}` : `${wt} ${what} at ${h.first}${h.n > 1 ? ` (${h.n} cells)` : ''}`);
    absentCheck(wt, type, fields);
    props.push({ type, x, z, ...params, ...fields });
  });
  const propIds = new Set<string>();
  props.forEach((q, i) => {
    if (q.id === undefined) return;
    if (propIds.has(q.id)) p.push(`props[${i}].id "${q.id}" is used by more than one prop`);
    propIds.add(q.id);
  });

  /** why a cell is not free land (undefined if it is) */
  const blockedWhy = (x: number, z: number): string | undefined => {
    const c = cellAt(x, z);
    const k = key(x, z);
    if (!c) return 'is outside the grid';
    if (c === 'water') return 'is water';
    if (occupied.has(k)) return `is inside building ${occupied.get(k)}`;
    if (blockingCells.has(k)) return `holds a prop (${blockingCells.get(k)})`;
    return undefined;
  };
  const routineOf = (v: unknown, where: string, refs: RoutineRef[]) => routineSteps(v, where, (m) => p.push(m), refs, width, depth);
  const npcs: Npc[] = [];
  const npcCells = new Set<string>();
  if (raw.npcs !== undefined && !Array.isArray(raw.npcs)) p.push('layout.npcs must be an array');
  const npcIds = new Set<string>();
  const routineRefs: RoutineRef[] = [];
  (Array.isArray(raw.npcs) ? raw.npcs : []).forEach((n, i) => {
    const w = `npcs[${i}]`;
    if (!isObj(n)) return void p.push(`${w} must be an object`);
    // id: required in v3; older files get npc-1, npc-2 … in array order
    let id = `npc-${i + 1}`;
    if (n.id !== undefined || v3) {
      if (typeof n.id !== 'string' || !REF_ID_RE.test(n.id)) p.push(v3 && n.id === undefined ? `${w}.id is required in format 3 (e.g. "npc-${i + 1}")` : `${w}.id must match ${REF_ID_RE.source}`);
      else id = n.id;
    }
    if (npcIds.has(id)) p.push(`${w}.id "${id}" is used by more than one npc`);
    npcIds.add(id);
    const x = num(n, 'x', w);
    const z = num(n, 'z', w);
    const fractional = !Number.isInteger(x) || !Number.isInteger(z);
    const npc: Npc = { id, x, z, facing: oneOf(n, 'facing', w, idsOf(FACINGS), 'down'), palette: oneOf(n, 'palette', w, idsOf(NPC_PALETTES), 'teal') };
    if (n.label !== undefined) {
      if (typeof n.label !== 'string' || !n.label.trim() || n.label.length > NPC_LABEL_MAX) p.push(`${w}.label must be a non-empty string of at most ${NPC_LABEL_MAX} chars (the character's zh name)`);
      else npc.label = n.label;
    }
    if (n.archetype !== undefined) {
      const a = oneOf(n, 'archetype', w, npcArchetypes().map((q) => q.id));
      if (!v3Enabled('npcArchetype')) p.push(`${w}.archetype: ${gateMsg('npcArchetype')}`);
      else npc.archetype = a;
    }
    if (n.routine !== undefined) {
      const steps = routineOf(n.routine, `${w}.routine`, routineRefs);
      if (!v3Enabled('npcRoutine')) p.push(`${w}.routine: ${gateMsg('npcRoutine')}`);
      else if (steps) npc.routine = steps;
    }
    if (fractional) {
      if (!v3Enabled('npcFractional')) p.push(`${w} at ${x},${z}: ${gateMsg('npcFractional')}`);
      else {
        // the standing point (x + 0.5, z + 0.5): every body probe (radius 0.3) on a free land cell
        for (const [ox, oz] of [[-0.3, -0.18], [0.3, -0.18], [-0.3, 0.18], [0.3, 0.18], [0, 0]]) {
          const cx = Math.floor(x + 0.5 + ox);
          const cz = Math.floor(z + 0.5 + oz);
          const why = blockedWhy(cx, cz) ?? (stairCells.has(key(cx, cz)) ? 'is a stairs cell' : undefined);
          if (why) {
            p.push(`${w} must stand on free land (body radius 0.3): ${cx},${cz} ${why}`);
            break;
          }
        }
        for (const o of npcs) if (Math.hypot(o.x - x, o.z - z) < 0.6) p.push(`${w} stands within 0.6 of ${o.id}`);
      }
      npcs.push(npc);
      return;
    }
    const k = key(npc.x, npc.z);
    const why = blockedWhy(npc.x, npc.z);
    if (why) p.push(`${w} must stand on a free land cell (no water, building or prop): ${npc.x},${npc.z} ${why}`);
    if (stairCells.has(k)) p.push(`${w} must not stand on a stairs cell`);
    if (npcCells.has(k)) p.push(`${w} shares cell ${npc.x},${npc.z} with another npc`);
    npcCells.add(k);
    npcs.push(npc);
  });

  let spawn = { x: width / 2, z: depth / 2 };
  if (isObj(raw.spawn)) spawn = { x: num(raw.spawn, 'x', 'spawn'), z: num(raw.spawn, 'z', 'spawn') };
  else p.push('layout.spawn must be {x, z}');
  const sk = key(Math.floor(spawn.x), Math.floor(spawn.z));
  const swhy = blockedWhy(Math.floor(spawn.x), Math.floor(spawn.z));
  if (swhy) p.push(`spawn must be on a free land cell (no water, building or prop): ${Math.floor(spawn.x)},${Math.floor(spawn.z)} ${swhy}`);
  if (stairCells.has(sk)) p.push('spawn must not be on a stairs cell');

  // functional buildings need a usable door cell
  buildings.forEach((b, i) => {
    if (!isFunctionalKind(b.kind)) return;
    const dc = doorCell(b);
    const k = key(dc.x, dc.z);
    const w = `buildings[${i}] (${b.id}, ${b.kind}) door cell ${dc.x},${dc.z}`;
    if (!inGrid(dc.x, dc.z)) p.push(`${w} is outside the grid`);
    else if (cellAt(dc.x, dc.z) === 'water') p.push(`${w} is on water`);
    else if (occupied.has(k)) p.push(`${w} is inside building ${occupied.get(k)}`);
    else if (blockingCells.has(k)) p.push(`${w} is blocked by a prop (${blockingCells.get(k)})`);
    else {
      // a fixed NPC would stand in the doorway all day (the NPC stands at (x + 0.5, z + 0.5))
      const n = npcs.find((q) => Math.floor(q.x + 0.5) === dc.x && Math.floor(q.z + 0.5) === dc.z);
      if (n) p.push(`${w} is occupied by npc ${n.id} (move the npc off the doorway)`);
    }
  });

  // ---------------- v3: zones ----------------
  const zones: Zone[] = [];
  const zoneIds = new Set<string>();
  if (raw.zones !== undefined && !Array.isArray(raw.zones)) p.push('layout.zones must be an array');
  (Array.isArray(raw.zones) ? raw.zones : []).forEach((zr, i) => {
    const w = `zones[${i}]`;
    if (!isObj(zr)) return void p.push(`${w} must be an object`);
    if (!v3Enabled('zones')) return void p.push(`${w}: ${gateMsg('zones')}`);
    const id = typeof zr.id === 'string' && REF_ID_RE.test(zr.id) ? zr.id : (p.push(`${w}.id must match ${REF_ID_RE.source}`), `zone-${i}`);
    const wid = `${w} (${id})`;
    if (zoneIds.has(id)) p.push(`${w}.id "${id}" is used by more than one zone`);
    zoneIds.add(id);
    const label = typeof zr.label === 'string' && zr.label.trim() ? zr.label : (p.push(`${wid}.label must be a non-empty string`), id);
    const tags: ZoneTag[] = [];
    if (zr.tags !== undefined && !Array.isArray(zr.tags)) p.push(`${wid}.tags must be an array of zone tags`);
    (Array.isArray(zr.tags) ? zr.tags : []).forEach((tg, k) => {
      if (!(idsOf(ZONE_TAGS) as unknown[]).includes(tg)) p.push(`${wid}.tags[${k}] must be one of ${idsOf(ZONE_TAGS).join('|')}`);
      else if (tags.includes(tg as ZoneTag)) p.push(`${wid}.tags lists "${tg}" twice`);
      else tags.push(tg as ZoneTag);
    });
    const rects: ZoneRect[] = [];
    if (!Array.isArray(zr.rects) || zr.rects.length === 0 || zr.rects.length > 64) p.push(`${wid}.rects must be an array of 1..64 {x, z, w, d}`);
    (Array.isArray(zr.rects) ? zr.rects : []).forEach((rr, k) => {
      const rw = `${wid}.rects[${k}]`;
      if (!isObj(rr)) return void p.push(`${rw} must be {x, z, w, d}`);
      const rc = { x: num(rr, 'x', rw, { int: true }), z: num(rr, 'z', rw, { int: true }), w: num(rr, 'w', rw, { int: true, min: 1 }), d: num(rr, 'd', rw, { int: true, min: 1 }) };
      if (rc.x < 0 || rc.z < 0 || rc.x + rc.w > width || rc.z + rc.d > depth) p.push(`${rw} ${rc.x},${rc.z} ${rc.w}x${rc.d} leaves the ${width}x${depth} grid`);
      rects.push(rc);
    });
    let free = false;
    for (const rc of rects) for (let z = Math.max(0, rc.z); z < Math.min(depth, rc.z + rc.d) && !free; z++) for (let x = Math.max(0, rc.x); x < Math.min(width, rc.x + rc.w) && !free; x++) if (!blockedWhy(x, z)) free = true;
    if (rects.length && !free) p.push(`${wid} has no walkable cell (every cell is water, a building or a blocking prop)`);
    zones.push({ id, label, tags, rects });
  });

  // ---------------- v3: spots ----------------
  const spots: Spot[] = [];
  const spotIds = new Set<string>();
  if (raw.spots !== undefined && !Array.isArray(raw.spots)) p.push('layout.spots must be an array');
  const spotDoorCells = new Map<string, string>();
  for (const b of buildings) if (isFunctionalKind(b.kind)) spotDoorCells.set(key(doorCell(b).x, doorCell(b).z), b.id);
  const spotCells = new Map<string, string>();
  const spotFree = (x: number, z: number) => inGrid(x, z) && !blockedWhy(x, z) && !stairCells.has(key(x, z)) && !spotDoorCells.has(key(x, z));
  (Array.isArray(raw.spots) ? raw.spots : []).forEach((sr, i) => {
    const w = `spots[${i}]`;
    if (!isObj(sr)) return void p.push(`${w} must be an object`);
    if (!v3Enabled('spots')) return void p.push(`${w}: ${gateMsg('spots')}`);
    const id = typeof sr.id === 'string' && REF_ID_RE.test(sr.id) ? sr.id : (p.push(`${w}.id must match ${REF_ID_RE.source}`), `spot-${i}`);
    const wid = `${w} (${id})`;
    if (spotIds.has(id)) p.push(`${w}.id "${id}" is used by more than one spot`);
    spotIds.add(id);
    for (const k of Object.keys(sr)) if (!['id', 'kind', 'label', 'x', 'z', 'prop', 'building', 'facing'].includes(k)) p.push(`${wid}: unknown field "${k}"`);
    const spot: Spot = { id, kind: oneOf(sr, 'kind', wid, idsOf(SPOT_KINDS)) };
    if (sr.label !== undefined) {
      if (typeof sr.label !== 'string' || !sr.label.trim() || sr.label.length > 40) p.push(`${wid}.label must be a non-empty string of at most 40 characters`);
      else spot.label = sr.label;
    }
    const forms = [sr.prop !== undefined, sr.building !== undefined, sr.x !== undefined || sr.z !== undefined].filter(Boolean).length;
    if (forms !== 1) p.push(`${wid} needs exactly one of {x, z}, prop or building`);
    if (sr.prop !== undefined) {
      const pr = sr.prop;
      if (!isObj(pr) || (pr.at === undefined) === (pr.id === undefined)) p.push(`${wid}.prop must be {at: [x, z]} or {id}, with an optional side`);
      else {
        const b: NonNullable<Spot['prop']> = {};
        if (pr.id !== undefined) {
          if (typeof pr.id !== 'string' || !propIds.has(pr.id)) p.push(`${wid}.prop.id "${String(pr.id)}" is not a prop id`);
          b.id = String(pr.id);
        } else {
          const at = pr.at;
          if (!Array.isArray(at) || at.length !== 2 || !at.every(Number.isInteger) || !props.some((q) => q.x === at[0] && q.z === at[1])) p.push(`${wid}.prop.at must be the [x, z] cell of a prop`);
          else b.at = [at[0], at[1]];
        }
        if (pr.side !== undefined) b.side = oneOf(pr, 'side', `${wid}.prop`, idsOf(SIDES));
        for (const k of Object.keys(pr)) if (!['id', 'at', 'side'].includes(k)) p.push(`${wid}.prop: unknown field "${k}"`);
        spot.prop = b;
      }
    } else if (sr.building !== undefined) {
      const bd = sr.building;
      if (!isObj(bd) || typeof bd.id !== 'string') p.push(`${wid}.building must be {id, side, t?}`);
      else {
        if (!buildings.some((q) => q.id === bd.id)) p.push(`${wid}.building.id "${bd.id}" is not a building id`);
        const b: NonNullable<Spot['building']> = { id: bd.id, side: oneOf(bd, 'side', `${wid}.building`, idsOf(SIDES)) };
        if (bd.t !== undefined) b.t = num(bd, 't', `${wid}.building`, { min: 0, max: 1 });
        for (const k of Object.keys(bd)) if (!['id', 'side', 't'].includes(k)) p.push(`${wid}.building: unknown field "${k}"`);
        spot.building = b;
      }
    } else {
      spot.x = num(sr, 'x', wid, { int: true });
      spot.z = num(sr, 'z', wid, { int: true });
    }
    if (sr.facing !== undefined) spot.facing = oneOf(sr, 'facing', wid, idsOf(FACINGS));
    // where it puts its agent: a free land cell (no water, building, blocking prop, stairs or functional doorway)
    const at = spotPlace(spot, { buildings, props }, spotFree);
    if (typeof at === 'string') p.push(`${wid}: ${at}`);
    else {
      const k = key(at.x, at.z);
      const why = !inGrid(at.x, at.z) ? 'is outside the grid' : (blockedWhy(at.x, at.z) ?? (stairCells.has(k) ? 'is a stairs cell' : spotDoorCells.has(k) ? `is the doorway of ${spotDoorCells.get(k)}` : undefined));
      if (why) p.push(`${wid} stands on ${at.x},${at.z}, which ${why}`);
      else if (spotCells.has(k)) p.push(`${wid} stands on ${at.x},${at.z} like spot ${spotCells.get(k)} (one spot per cell)`);
      spotCells.set(k, id);
      const n = npcs.find((q) => !q.routine && Math.floor(q.x + 0.5) === at.x && Math.floor(q.z + 0.5) === at.z);
      if (n) p.push(`${wid} stands on ${at.x},${at.z}, where npc ${n.id} stands all day`);
    }
    spots.push(spot);
  });

  // ---------------- v3: population ----------------
  const population: Population[] = [];
  const popIds = new Set<string>();
  if (raw.population !== undefined && !Array.isArray(raw.population)) p.push('layout.population must be an array');
  (Array.isArray(raw.population) ? raw.population : []).forEach((pr, i) => {
    const w = `population[${i}]`;
    if (!isObj(pr)) return void p.push(`${w} must be an object`);
    if (!v3Enabled('population')) return void p.push(`${w}: ${gateMsg('population')}`);
    const id = typeof pr.id === 'string' && REF_ID_RE.test(pr.id) ? pr.id : (p.push(`${w}.id must match ${REF_ID_RE.source}`), `population-${i}`);
    const wid = `${w} (${id})`;
    if (popIds.has(id)) p.push(`${w}.id "${id}" is used by more than one spawner`);
    popIds.add(id);
    let archetype: NpcArchetype | NpcArchetype[] = DEFAULT_NPC_ARCHETYPE;
    const known = npcArchetypes().map((q) => q.id) as unknown[];
    if (Array.isArray(pr.archetype)) {
      if (!pr.archetype.length || pr.archetype.some((a) => !known.includes(a))) p.push(`${wid}.archetype must be one or a non-empty list of ${known.join('|')}`);
      else archetype = [...new Set(pr.archetype as NpcArchetype[])];
    } else archetype = oneOf(pr, 'archetype', wid, npcArchetypes().map((q) => q.id));
    const zone = typeof pr.zone === 'string' ? pr.zone : (p.push(`${wid}.zone must be a zone id`), '');
    if (zone) routineRefs.push({ where: `${wid}.zone`, kind: 'zone', ref: zone });
    const count = Object.fromEntries(idsOf(PERIODS).map((k) => [k, 0])) as Record<Period, number>;
    if (!isObj(pr.count)) p.push(`${wid}.count must be {dawn?, day?, dusk?, night?} headcounts`);
    else
      for (const k of Object.keys(pr.count)) {
        if (!(idsOf(PERIODS) as string[]).includes(k)) p.push(`${wid}.count has unknown period "${k}" (expected ${idsOf(PERIODS).join('|')})`);
        else count[k as Period] = num(pr.count, k, `${wid}.count`, { int: true, min: 0, max: NPC_BUDGETS.perSpawner });
      }
    const pop: Population = { id, archetype, zone, count, seed: num(pr, 'seed', wid, { int: true, min: 0, def: 0 }) };
    if (pr.routineOverride !== undefined) {
      const steps = routineOf(pr.routineOverride, `${wid}.routineOverride`, routineRefs);
      if (steps) pop.routineOverride = steps;
    }
    population.push(pop);
  });

  // ---------------- carry items the archetypes may hold (their definition files' carries) ----------------
  const carryCheck = (where: string, archetypes: readonly string[], steps: readonly RoutineStep[] | undefined) =>
    (steps ?? []).forEach((st, k) => {
      if (st.do !== 'carry' || st.item === undefined) return;
      for (const a of archetypes) {
        const info = npcArchetypeInfo(a);
        if (info?.carries && !info.carries.includes(st.item)) p.push(`${where}[${k}].item "${st.item}" is not something a ${a} (${info.label}) carries (its carries: ${info.carries.join(', ') || 'nothing'})`);
      }
    });
  npcs.forEach((n, i) => carryCheck(`npcs[${i}].routine`, [n.archetype ?? DEFAULT_NPC_ARCHETYPE], n.routine));
  population.forEach((q, i) => carryCheck(`population[${i}] (${q.id}).routineOverride`, Array.isArray(q.archetype) ? q.archetype : [q.archetype], q.routineOverride));

  // ---------------- references (routines, spawners, attached props) ----------------
  const buildingIds = new Set(buildings.map((b) => b.id));
  for (const r of routineRefs) {
    const missing =
      r.kind === 'zone' ? !zoneIds.has(r.ref) : r.kind === 'door' ? !buildingIds.has(r.ref) : r.kind === 'prop' ? !propIds.has(r.ref) : r.kind === 'spot' ? !spotIds.has(r.ref) : false;
    if (missing) p.push(`${r.where} refers to ${r.kind} "${r.ref}", which does not exist`);
    else if (r.kind === 'spot' && (r.verb === 'work' || r.verb === 'talk' || r.verb === 'sit')) {
      const sp = spots.find((q) => q.id === r.ref);
      if (sp && !SPOT_KINDS_FOR[r.verb].includes(sp.kind)) p.push(`${r.where}: spot ${r.ref} is a ${sp.kind} spot; ${r.verb} uses ${SPOT_KINDS_FOR[r.verb].join(' / ')} spots`);
    }
  }

  if (p.length) throw new LayoutError(p);
  return { format: 3, name, style, edges, notes, width, depth, ground, elevationStep: step, levels, elevation, stairs, buildings, props, npcs, zones, spots, population, spawn };
}

interface RoutineRef {
  where: string;
  kind: TargetKind;
  ref: string;
  /** the verb of the step (spot kinds are checked against it) */
  verb?: RoutineVerb;
}

/** Spot kinds a verb may use (`at: "spot:<id>"`, or the spots a zone-form step looks for). */
export const SPOT_KINDS_FOR: Readonly<Record<'work' | 'talk' | 'sit', readonly SpotKind[]>> = {
  work: ['work', 'sell', 'load', 'fetch-water', 'guard', 'look-out', 'pray'],
  talk: ['talk'],
  sit: ['sit'],
};

const STEP_FIELDS: Record<string, { required: string[]; optional: string[] }> = {
  idle: { required: [], optional: ['at', 'facing', 'pause'] },
  wander: { required: ['zone'], optional: ['pause'] },
  goto: { required: ['target'], optional: ['then'] },
  patrol: { required: [], optional: ['zone', 'path', 'pause'] },
  carry: { required: ['from', 'to'], optional: ['item'] },
  absent: { required: [], optional: [] },
  work: { required: [], optional: ['at', 'zone', 'facing', 'pause'] },
  talk: { required: [], optional: ['at', 'zone', 'pause'] },
  sit: { required: [], optional: ['at', 'zone', 'pause'] },
  lightLanterns: { required: ['zone'], optional: [] },
};

/**
 * Validates a routine (array of steps) and returns the normalised steps (null on a shape error).
 * Problems go to `p` through the closure-free `push`; references are collected for the final check.
 * Rules: when = a period or '*', at most one step per period (and one '*'); verb from
 * ROUTINE_VERBS, gated by its phase; the verb's required fields, no fields of other verbs.
 */
function routineSteps(v: unknown, where: string, push: (m: string) => void, refs: RoutineRef[], width: number, depth: number): RoutineStep[] | null {
  if (!Array.isArray(v) || v.length === 0 || v.length > ROUTINE_LIMITS.maxSteps) return push(`${where} must be an array of 1..${ROUTINE_LIMITS.maxSteps} steps`), null;
  const out: RoutineStep[] = [];
  const seen = new Set<string>();
  v.forEach((st, i) => {
    const w = `${where}[${i}]`;
    if (typeof st !== 'object' || st === null || Array.isArray(st)) return void push(`${w} must be {when, do, …}`);
    const o = st as Record<string, unknown>;
    const when = o.when;
    if (when !== '*' && !(idsOf(PERIODS) as unknown[]).includes(when)) push(`${w}.when must be one of ${idsOf(PERIODS).join('|')}|*`);
    else if (seen.has(String(when))) push(`${w}: a second step for "${String(when)}" (one step per period)`);
    else seen.add(String(when));
    const verb = ROUTINE_VERBS.find((r) => r.id === o.do);
    if (!verb) return void push(`${w}.do must be one of ${idsOf(ROUTINE_VERBS).join('|')}`);
    const gate = `verb:${verb.phase}`;
    if (!v3Enabled(gate)) push(`${w}.do "${verb.id}": routine verb ${verb.id}: specified in format 3 but not supported yet (enabled by phase ${verb.phase})`);
    const spec = STEP_FIELDS[verb.id];
    for (const k of Object.keys(o)) if (k !== 'when' && k !== 'do' && !spec.required.includes(k) && !spec.optional.includes(k)) push(`${w}: "${k}" is not a field of ${verb.id}`);
    for (const k of spec.required) if (o[k] === undefined) push(`${w}: ${verb.id} needs "${k}"`);
    const step: RoutineStep = { when: when as Period | '*', do: verb.id };
    const target = (k: 'target' | 'at' | 'from' | 'to') => {
      const t = o[k];
      if (t === undefined) return;
      const m = typeof t === 'string' ? /^([a-z]+):(.+)$/.exec(t) : null;
      const kind = TARGET_KINDS.find((tk) => tk.id === m?.[1]);
      if (!m || !kind) return void push(`${w}.${k} must be "<kind>:<ref>" with kind ${idsOf(TARGET_KINDS).join('|')}`);
      if (kind.id === 'edge') {
        if (!(idsOf(SIDES) as string[]).includes(m[2])) push(`${w}.${k}: edge must be ${idsOf(SIDES).join('|')}`);
      } else if (kind.id === 'spot' && !v3Enabled('spots')) push(`${w}.${k}: ${gateMsg('spots')}`);
      else refs.push({ where: `${w}.${k}`, kind: kind.id, ref: m[2], verb: verb.id });
      if (k === 'at' && (verb.id === 'work' || verb.id === 'talk' || verb.id === 'sit') && kind.id !== 'spot') push(`${w}.at: ${verb.id} happens at a spot ("spot:<id>"); for any spot in a zone give zone instead`);
      step[k] = t as string;
    };
    target('target');
    target('at');
    target('from');
    target('to');
    if (o.then !== undefined) {
      if (o.then !== 'enter') push(`${w}.then must be "enter"`);
      else if (typeof o.target !== 'string' || !o.target.startsWith('door:')) push(`${w}.then "enter" needs a door: target`);
      else step.then = 'enter';
    }
    if (o.zone !== undefined) {
      if (typeof o.zone !== 'string') push(`${w}.zone must be a zone id`);
      else {
        refs.push({ where: `${w}.zone`, kind: 'zone', ref: o.zone });
        step.zone = o.zone;
      }
    }
    if (o.item !== undefined) {
      if (!(idsOf(CARRY_ITEMS) as unknown[]).includes(o.item)) push(`${w}.item must be one of ${idsOf(CARRY_ITEMS).join('|')}`);
      else step.item = o.item as CarryItem;
    }
    if (o.facing !== undefined) {
      if (!(idsOf(FACINGS) as unknown[]).includes(o.facing)) push(`${w}.facing must be one of ${idsOf(FACINGS).join('|')}`);
      else step.facing = o.facing as Facing;
    }
    if (o.pause !== undefined) {
      const pa = o.pause;
      if (!Array.isArray(pa) || pa.length !== 2 || !pa.every((n) => typeof n === 'number' && n >= 0 && n <= ROUTINE_LIMITS.maxPause) || pa[0] > pa[1]) push(`${w}.pause must be [min, max] seconds, 0..${ROUTINE_LIMITS.maxPause}, min <= max`);
      else step.pause = [pa[0], pa[1]];
    }
    if ((verb.id === 'work' || verb.id === 'talk' || verb.id === 'sit') && (o.at === undefined) === (o.zone === undefined)) push(`${w}: ${verb.id} needs exactly one of at (a spot) or zone (any free ${verb.id} spot / partner there)`);
    if (verb.id === 'patrol') {
      if ((o.zone === undefined) === (o.path === undefined)) push(`${w}: patrol needs exactly one of zone, path`);
      if (o.path !== undefined) {
        const pa = o.path;
        if (!Array.isArray(pa) || pa.length < 2 || pa.length > ROUTINE_LIMITS.maxPathPoints || !pa.every((c) => Array.isArray(c) && c.length === 2 && Number.isInteger(c[0]) && Number.isInteger(c[1]) && c[0] >= 0 && c[1] >= 0 && c[0] < width && c[1] < depth))
          push(`${w}.path must be 2..${ROUTINE_LIMITS.maxPathPoints} [x, z] cells inside the grid`);
        else step.path = pa.map((c) => [c[0], c[1]] as [number, number]);
      }
    }
    out.push(step);
  });
  return out;
}

/**
 * Validates a routine outside a port (an archetype's default routine, src/npc/defs): the same rules
 * as in a port (verbs and their phase gates, one step per period, fields per verb, target syntax),
 * without resolving references. Returns the normalised steps and every problem, plus the
 * references (kind:ref) the routine makes, for the caller to judge.
 */
export function checkRoutine(v: unknown, where: string): { steps: RoutineStep[] | null; problems: string[]; refs: { where: string; kind: string; ref: string }[] } {
  const problems: string[] = [];
  const refs: RoutineRef[] = [];
  const steps = routineSteps(v, where, (m) => problems.push(m), refs, MAX_GRID, MAX_GRID);
  return { steps: problems.length ? null : steps, problems, refs };
}

/** Non-throwing variant of validateLayout. */
export function checkLayout(raw: unknown): { layout?: PortLayout; problems: string[] } {
  try {
    return { layout: validateLayout(raw), problems: [] };
  } catch (e) {
    if (e instanceof LayoutError) return { problems: e.problems };
    throw e;
  }
}
