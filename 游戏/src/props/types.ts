// Prop definitions (prop-designer.md §3.1-3.2): what a prop type looks like, how it moves, how it
// is placed and how it changes per region. One file per type: src/content/props/<id>.json.
// Pure data + types: importable from plain node (tools, tests) and the browser build.
import type { PlacementKind, PropCategory, PropParamSpec } from '../port/styles.ts';

/** Format written by formatPropDef; validatePropDef reads this version only. */
export const PROP_DEF_FORMAT = 1;

/**
 * Part shapes (v1, prop-designer.md §3.2). Sizes are world units (1 cell = 1); textures are 16
 * texels per unit. `fields`: shape-specific fields, `required` among them; `placements`: the
 * placement kinds a shape may be used with (absent = any). `geometry` false = the part emits no
 * triangles (emitter, light) and needs no material.
 * Common fields of every part: id, shape, material | atlas (geometry parts), at [x, y, z], yaw, tint.
 * `origin`: where the part's `at` sits on the shape (the pivot of yaw / pitch / roll, see
 * src/props/orient.ts). Shapes with `pitch` / `roll` in their fields may be tilted.
 * Atlas parts (`atlas` instead of `material`) follow ATLAS_RULES below.
 */
export const PART_SHAPES = [
  { id: 'box', label: '方块', geometry: true, fields: ['size', 'pitch', 'roll'], required: ['size'], origin: 'bottom centre (w along right, h up, d along out)' },
  { id: 'cylinder', label: '圆柱', geometry: true, fields: ['radius', 'topRadius', 'height', 'segments', 'capMaterial', 'pitch', 'roll'], required: ['radius', 'height'], origin: 'base centre (axis up)' },
  { id: 'card', label: '单片贴图', geometry: true, fields: ['size', 'pitch', 'roll'], required: ['size'], origin: 'bottom centre (w along right, h up, facing out)' },
  { id: 'cross-card', label: '十字双片', geometry: true, fields: ['size', 'pitch', 'roll'], required: ['size'], origin: 'bottom centre of both cards' },
  { id: 'decal', label: '贴花', geometry: true, fields: ['size', 'normal'], required: ['size'], origin: 'centre, 0.02 off the surface it faces (normal)' },
  { id: 'catenary', label: '下垂的绳', geometry: true, fields: ['sag', 'thickness'], required: ['sag', 'thickness'], placements: ['span'], origin: 'offset of both rope ends from the span anchors' },
  { id: 'cards-along', label: '沿绳挂片', geometry: true, fields: ['spacing', 'height', 'seedVariants'], required: ['spacing', 'height'], placements: ['span'], origin: 'offset of the rope the cards hang from (top of each card)' },
  { id: 'cloth', label: '布面', geometry: true, fields: ['size', 'segments', 'pitch', 'roll'], required: ['size'], origin: 'bottom centre (like a card)' },
  { id: 'sprite-stack', label: '叠放卡片', geometry: true, fields: ['size', 'count'], required: ['size', 'count'], origin: 'bottom centre of the heap' },
  { id: 'emitter', label: '粒子发射点', geometry: false, fields: ['emitter', 'rate'], required: ['emitter', 'rate'], origin: 'the emission point' },
  { id: 'light', label: '光源点', geometry: false, fields: ['color', 'intensity', 'radius', 'pool'], required: ['color'], origin: 'the light point' },
] as const satisfies readonly { id: string; label: string; geometry: boolean; fields: readonly string[]; required: readonly string[]; placements?: readonly PlacementKind[]; origin: string }[];

/**
 * Atlas rules (validated by checkPropDef). An atlas part shows one cell of a region of the shared
 * prop atlas (src/art/propAtlasLayout.ts PROP_ATLAS: every `atlas` id must be a region there):
 * - card / cross-card / decal / cloth / sprite-stack: the card is exactly the cell (texels / 16
 *   world units). `size` may be omitted (= the cell); when given it must equal the cell.
 * - cards-along: each card is the cell; `height` is not allowed (it is the cell's).
 * - which cell: a parameter named `icon` (enum: the index of its value) or `variant` (int: its
 *   value) picks the cell of every atlas part (CELL_PARAMS; at most one of the two; an enum may
 *   not have more values, an int not a larger max, than any multi-cell atlas part has cells);
 *   without one the placement seed picks (cards-along / sprite-stack: per card, capped by
 *   `seedVariants`).
 * - no flipbook on atlas parts: the animated layer steps a flipbook by whole-texture frames (frame k
 *   at u + k / frames); atlas cells sit with gutters inside the one shared texture, so stepping
 *   them needs a per-vertex step attribute and a shader change in src/render/animation.ts —
 *   use a flipbook material (FLIPBOOK_MATERIALS) instead.
 */
export const ATLAS_SIZED_SHAPES: readonly string[] = ['card', 'cross-card', 'decal', 'cloth', 'sprite-stack'];
/** Parameter ids that pick an atlas cell (see the atlas rules above). */
export const CELL_PARAMS: readonly string[] = ['icon', 'variant'];
export type PartShape = (typeof PART_SHAPES)[number]['id'];

/**
 * Motions of the animated layer (G3, the doc block in src/port/kit.ts: Motion / ANIM_CODE). The
 * ids are kit.ts's motion kinds (tests/prop-defs.test.ts checks them against ANIM_CODE).
 * `fields` the animation entry may carry, `required` among them.
 */
export const PROP_MOTIONS = [
  { id: 'sway', label: '摆动', fields: ['amplitude', 'frequency', 'pivot', 'axis', 'followsWind'], required: ['amplitude', 'frequency'] },
  { id: 'flutter', label: '飘动', fields: ['amplitude', 'frequency', 'pivot', 'followsWind'], required: ['amplitude', 'frequency'] },
  { id: 'rotate', label: '转动', fields: ['frequency', 'pivot', 'axis'], required: ['frequency'] },
  { id: 'bob', label: '浮动', fields: ['amplitude', 'frequency', 'axis', 'followsWind'], required: ['amplitude', 'frequency'] },
  { id: 'flipbook', label: '帧动画', fields: ['frames', 'fps'], required: ['frames', 'fps'] },
] as const;
export type PropMotion = (typeof PROP_MOTIONS)[number]['id'];

/** Particle emitter kinds (src/port/kit.ts Emitter.kind). */
export const EMITTER_KINDS = [
  { id: 'smoke', label: '烟' },
  { id: 'steam', label: '蒸汽' },
  { id: 'sparks', label: '火星' },
] as const;
export type EmitterKind = (typeof EMITTER_KINDS)[number]['id'];

/** Named pivots of an animation (the part's own box): the fixed edge / point it moves about. */
export const PIVOTS = [
  { id: 'top', label: '上缘' },
  { id: 'bottom', label: '下缘' },
  { id: 'left', label: '左缘' },
  { id: 'right', label: '右缘' },
  { id: 'centre', label: '中心' },
] as const;
export type Pivot = (typeof PIVOTS)[number]['id'];

/** Decal facing (a wall prop's decal defaults to the wall's outward normal: 'out'). */
export const DECAL_NORMALS = [
  { id: 'out', label: '朝外（墙面法线）' },
  { id: 'up', label: '朝上' },
  { id: 'north', label: '朝北' },
  { id: 'south', label: '朝南' },
  { id: 'east', label: '朝东' },
  { id: 'west', label: '朝西' },
] as const;

/**
 * Material keys a part may use: the kit's material table (src/port/build/materials.ts MAT_DEFS —
 * that module imports three.js, so the names are listed here; tests/prop-defs.test.ts checks the
 * two lists are equal). Flipbook materials hold horizontal frame strips (`flipbook: true`).
 */
export const PROP_MATERIALS = [
  'cobble', 'quay', 'wallDry', 'wallWet', 'grass', 'sand', 'grassSide', 'sandSide', 'earth', 'earthSide', 'flagstone', 'calcada', 'brickpave',
  'plaster', 'sandstone', 'clapboard', 'timber', 'terracotta', 'slate', 'limewash', 'ashlar', 'brick', 'adobe', 'canal', 'glazed', 'screed', 'pavers',
  'shutter', 'lattice', 'azulejo', 'zellige', 'coralRag', 'bedrock', 'coralLime', 'salt', 'makuti', 'mat', 'laterite', 'panTile', 'copper', 'teakPanel', 'daub', 'palmRib', 'palisade', 'cnBrick', 'cnRubble', 'granite', 'cnTile', 'cnTileGrey', 'enBrick', 'wood', 'pool', 'railing', 'open', 'openLit', 'ornament',
  'crate', 'barrelSide', 'barrelLid', 'iron', 'lanternIron', 'lanternGlass', 'awningRed', 'awningBlue', 'awningGreen', 'hull', 'deck', 'canvas', 'trees', 'trees2', 'shipHull', 'sail',
  'poolFlip', 'flame', 'propAtlas',
] as const;
export type PropMaterial = (typeof PROP_MATERIALS)[number];
/** Materials whose texture is a horizontal flipbook strip (a flipbook animation needs one, or an atlas). */
export const FLIPBOOK_MATERIALS: readonly string[] = ['poolFlip', 'flame'];

/**
 * Triangle budgets per placed prop (prop-designer.md §3.7 check 4: "数字待实测" — chosen here and
 * to be revisited after the kit artist measures real parts): a definition's `budget.triangles`
 * names its class; above `large` is invalid.
 */
export const PROP_BUDGETS = { small: 200, medium: 800, large: 3000 } as const;

/** Numeric ranges of definition fields (validatePropDef quotes them in its messages). */
export const DEF_LIMITS = {
  /** part size / height / radius (world units) */
  size: { min: 0.01, max: 8 },
  /** part offset `at` from the placement origin, per axis */
  at: { min: -8, max: 12 },
  radius: { min: 0.01, max: 4 },
  segments: { min: 3, max: 32 },
  sag: { min: 0, max: 2 },
  thickness: { min: 0.005, max: 0.3 },
  spacing: { min: 0.05, max: 4 },
  seedVariants: { min: 1, max: 16 },
  count: { min: 1, max: 12 },
  rate: { min: 0.1, max: 20 },
  intensity: { min: 0, max: 4 },
  lightRadius: { min: 0.5, max: 12 },
  /** animation amplitude (world units of the largest vertex movement; widens occluder boxes) */
  amplitude: { min: 0.005, max: 0.5 },
  /** part tilt (degrees) */
  pitch: { min: -90, max: 90 },
  roll: { min: -180, max: 180 },
  /** sway / flutter / bob cycles per second; rotate: turns per second */
  frequency: { min: 0.01, max: 3 },
  frames: { min: 2, max: 16 },
  fps: { min: 1, max: 30 },
  /** rect placement footprint per side (cells) */
  rectSide: { min: 1, max: 8 },
  /** span placement length (world units) */
  spanLength: { min: 0.5, max: 16 },
  occluderHeight: { min: 0.1, max: 12 },
  parts: 32,
  params: 8,
  tints: 8,
  notes: 2000,
} as const;

/** A part (geometry or a point). Shape-specific fields are optional here; validatePropDef enforces them per shape. */
export interface PropPart {
  id: string;
  shape: PartShape;
  /** MAT_DEFS key (geometry parts; one of material / atlas) */
  material?: string;
  /** pixel atlas public/props/<atlas>.png (geometry parts; one of material / atlas) */
  atlas?: string;
  /** offset of the part's origin from the placement origin: x east, y up, z south (wall props: +z = out of the wall) */
  at?: [number, number, number];
  /** turn about the vertical axis, degrees (0 / 90 / 180 / 270) */
  yaw?: number;
  /** tilt about the part's own right axis after yaw, degrees -90..90 (+ lifts its out end); box, cylinder, card, cross-card, cloth */
  pitch?: number;
  /** tilt about the part's own out axis after pitch, degrees -180..180 (+ leans its top toward right) */
  roll?: number;
  /** vertex colour multiplier '#rrggbb' */
  tint?: string;
  size?: number[];
  radius?: number;
  /** a cylinder that narrows (a heap, a cone): the radius of its top; default = radius. Upright cylinders only */
  topRadius?: number;
  height?: number | [number, number];
  segments?: number | [number, number];
  capMaterial?: string;
  normal?: string;
  sag?: number;
  thickness?: number;
  spacing?: [number, number];
  seedVariants?: number;
  count?: number;
  emitter?: EmitterKind;
  rate?: number;
  color?: string;
  intensity?: number;
  pool?: boolean;
}

/** One animation entry: one motion of one part (a part moves with at most one motion). */
export interface PropAnimation {
  part: string;
  motion: PropMotion;
  amplitude?: number;
  frequency?: number;
  pivot?: Pivot;
  axis?: 'x' | 'y' | 'z';
  followsWind?: boolean;
  frames?: number;
  fps?: number;
}

/** A regional override (styles[<style id>]). `{}` = this style uses the default look (an explicit statement). */
export interface StyleOverride {
  /** per part: colours to pick from (by seed) */
  tints?: Record<string, string[]>;
  /** per part: shape fields replacing the default ones */
  parts?: Record<string, Partial<PropPart>>;
  /** occluder height in this style (when the solid height differs) */
  occluderHeight?: number;
  /** the prop does not exist in this style's ports (e.g. a windmill in arabian ports) */
  absent?: true;
}

export type PlacementDef =
  | { kind: 'cell'; rotatable?: boolean }
  | { kind: 'rect'; w: number; d: number; rotatable?: boolean }
  | { kind: 'free-water' }
  | { kind: 'wall' }
  | { kind: 'roof'; rotatable?: boolean }
  | { kind: 'span'; minLength: number; maxLength: number; anchors: ('wall' | 'pole')[] };

/** A prop definition file (format 1). */
export interface PropDef {
  format: 1;
  id: string;
  label: string;
  category: PropCategory;
  /** 'parts' (default) = built from `parts`; 'code:<id>' = a code builder (the code core, src/port/build) */
  builder: string;
  placement: PlacementDef;
  traits: { surface: 'land' | 'water'; blocks: boolean; occluderHeight: number | null };
  /** parameters a placed prop of this type may set (top-level keys in the port file) */
  params: PropParamSpec[];
  parts: PropPart[];
  animation: PropAnimation[];
  /** 'any' = deliberately the same in every style; else every ready style (styles.ts STYLES ready) has an entry */
  styles: 'any' | Record<string, StyleOverride>;
  budget?: { triangles: number };
  /** periods the prop is shown in (omitted = all) */
  showAt?: string[];
  /** the code core's text-map glyph (code builders only; other types use their category's) */
  glyph?: string;
  /** reserved, not implemented: {loop, radius} */
  sound?: { loop: string; radius: number };
  notes?: string;
}

/** Thrown by parsePropDef / validatePropDef callers; lists every problem. */
export class PropDefError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`Invalid prop definition:\n  - ${problems.join('\n  - ')}`);
    this.name = 'PropDefError';
    this.problems = problems;
  }
}
