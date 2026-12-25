// Registries of every enumerated value a port layout can use, with zh labels.
// UIs, the MCP server and the renderer build their dropdowns / schemas from these arrays;
// never hardcode the lists elsewhere. Append new entries at the end (ids are stored in files).
// Plain data only: this module is imported by node tools as well as the browser build.

/** Ground cell types. `char` is the canonical legend character the formatter writes. */
export const GROUND_TYPES = [
  { id: 'water', char: '~', label: '水面' },
  { id: 'quay', char: 'Q', label: '码头石' },
  { id: 'cobble', char: 'c', label: '卵石路' },
  { id: 'grass', char: 'g', label: '草地' },
  { id: 'sand', char: 's', label: '沙地' },
  { id: 'earth', char: 'e', label: '夯土路' },
  { id: 'flagstone', char: 'f', label: '石板广场' },
  { id: 'calcada', char: 'p', label: '花纹石铺地' },
  { id: 'brickpave', char: 'b', label: '砖铺地·石框' },
] as const;

/** Regional architectural styles. `ready` = the renderer has a dedicated look for it. */
export const STYLES = [
  { id: 'iberian', label: '伊比利亚', ready: true },
  { id: 'northern', label: '北欧·荷兰', ready: true },
  { id: 'ottoman', label: '奥斯曼', ready: true },
  { id: 'arabian', label: '阿拉伯·北非', ready: true },
  { id: 'swahili', label: '斯瓦希里', ready: true },
  { id: 'sahel', label: '西非·萨赫勒', ready: true },
  { id: 'indian', label: '印度', ready: true },
  { id: 'malay', label: '东南亚', ready: true },
  { id: 'chinese', label: '中国·闽南', ready: true },
  { id: 'japanese', label: '日本', ready: true },
  { id: 'newworld', label: '北美', ready: true },
  { id: 'english', label: '英格兰·伦敦', ready: true },
  { id: 'italian', label: '意大利', ready: true },
  { id: 'french', label: '法国', ready: true },
  { id: 'korean', label: '朝鲜', ready: true },
  { id: 'ryukyuan', label: '琉球', ready: true },
] as const;

/** Building function types. `functional` buildings must have a free, reachable door cell. */
export const BUILDING_KINDS = [
  { id: 'house', label: '民居', functional: false },
  { id: 'warehouse', label: '仓库', functional: false },
  { id: 'market', label: '交易所', functional: true },
  { id: 'tavern', label: '酒馆', functional: true },
  { id: 'shipyard', label: '造船厂', functional: true },
  { id: 'harbor', label: '港务所', functional: true },
  { id: 'inn', label: '旅馆', functional: true },
  { id: 'bank', label: '银行', functional: true },
  { id: 'shop', label: '商店', functional: true },
  { id: 'guild', label: '公会', functional: true },
  { id: 'palace', label: '官邸', functional: true },
  { id: 'temple', label: '宗教建筑', functional: true },
  { id: 'landmark', label: '地标', functional: false },
] as const;

export const BUILDING_FEATURES = [
  { id: 'arcade', label: '拱廊' },
  { id: 'belltower', label: '钟楼' },
  { id: 'balcony', label: '阳台' },
  { id: 'crenellated', label: '雉堞' },
  { id: 'chimney', label: '烟囱' },
  { id: 'sign', label: '招牌' },
] as const;

export const WALL_STYLES = [
  { id: 'plaster', label: '灰泥' },
  { id: 'stone', label: '石砌' },
  { id: 'timber', label: '木构' },
  { id: 'whitewash', label: '白灰墙' },
  { id: 'brick', label: '砖砌' },
  { id: 'adobe', label: '土坯/夯土' },
] as const;

export const ROOF_TYPES = [
  { id: 'gable', label: '双坡顶' },
  { id: 'hip', label: '四坡顶' },
  { id: 'flat', label: '平顶' },
  { id: 'dome', label: '穹顶' },
  { id: 'shed', label: '单坡顶' },
] as const;

export const ROOF_TILES = [
  { id: 'terracotta', label: '陶瓦' },
  { id: 'slate', label: '石板瓦' },
  { id: 'glazed', label: '釉面瓦' },
  { id: 'plastered', label: '灰泥抹面' },
] as const;

/**
 * Prop categories (prop-designer.md §3.2 / appendix): group the definition library and give the
 * text-map glyph of every prop type that has no glyph of its own (the definition-file types; the
 * code core below keeps its historic one-per-type glyphs). Glyphs are never letters, digits or
 * ground legend chars.
 */
export const PROP_CATEGORIES = [
  { id: 'motion', label: '会动的', glyph: '/' },
  { id: 'light', label: '光源', glyph: '*' },
  { id: 'sound', label: '声音（以后）', glyph: ')' },
  { id: 'clutter', label: '杂物', glyph: '#' },
  { id: 'harbor', label: '码头营生', glyph: '!' },
  { id: 'structure', label: '城防与结构', glyph: '|' },
  { id: 'civic', label: '公共设施', glyph: ':' },
  { id: 'nature', label: '植物', glyph: '&' },
] as const;
export type PropCategory = (typeof PROP_CATEGORIES)[number]['id'];

/**
 * How a prop is placed (prop-designer.md §3.2). `footprint` is the trait value the walk map and
 * the analysis read: 'cell' one integer cell; 'rect' w x d cells (from the definition, rot 90/270
 * swaps them), at most one cell-occupying prop per cell; 'free' a float centre on water that
 * occupies no cell; 'wall' hung on a building wall, 'roof' on a building top, 'span' between two
 * anchors (walls or poles) — these three occupy no cell and never block walking.
 */
export const PLACEMENT_KINDS = [
  { id: 'cell', label: '单格', footprint: 'cell' },
  { id: 'rect', label: '多格矩形', footprint: 'rect' },
  { id: 'free-water', label: '水面浮动', footprint: 'free' },
  { id: 'wall', label: '挂墙', footprint: 'wall' },
  { id: 'roof', label: '屋顶', footprint: 'roof' },
  { id: 'span', label: '两点之间', footprint: 'span' },
] as const;
export type PlacementKind = (typeof PLACEMENT_KINDS)[number]['id'];

/**
 * The CODE CORE of the prop registry: types whose geometry is built by code (src/port/build,
 * `"builder": "code:<id>"` in their definition files src/content/props/<id>.json). The runtime
 * registry is this core + the definition files (see propTypes() below and src/props/registry.ts);
 * the core is what every module sees before any definition file is loaded, so the walk map, the
 * analysis and all existing ports work from it alone. A definition file of a core type must agree
 * with its core entry (src/props/validate.ts checks it).
 * `glyph` is the character used by the text map. Behaviour comes from the traits below, never from
 * the type name:
 * - `footprint`: 'cell' = sits on one integer cell (x, z), at most one cell prop per cell;
 *   'free' = float centre (x, z), may overlap cells, never occupies a cell (boats).
 * - `surface`: what its cell / centre must be: 'land' or 'water'.
 * - `blocks`: occupies its cell for walking (not walkable; door cells, NPCs and the spawn need a
 *   cell without a blocking prop). Only meaningful for footprint 'cell' / 'rect'.
 * - `occluderHeight`: solid height in world units above its cell's ground used by the camera
 *   visibility analysis (null = ignored). A blocking prop with a height also bounds street
 *   corridors. Per-style overrides live in PROP_OCCLUDER_BY_STYLE.
 */
export const PROP_TYPES = [
  { id: 'lantern', label: '路灯', glyph: '*', category: 'light', footprint: 'cell', surface: 'land', blocks: true, occluderHeight: null },
  { id: 'crate', label: '货箱', glyph: '#', category: 'clutter', footprint: 'cell', surface: 'land', blocks: true, occluderHeight: null },
  { id: 'barrel', label: '木桶', glyph: '%', category: 'clutter', footprint: 'cell', surface: 'land', blocks: true, occluderHeight: null },
  { id: 'bollard', label: '系缆桩', glyph: '!', category: 'harbor', footprint: 'cell', surface: 'land', blocks: true, occluderHeight: null },
  { id: 'tree', label: '树', glyph: '&', category: 'nature', footprint: 'cell', surface: 'land', blocks: true, occluderHeight: null },
  { id: 'stall', label: '摊位', glyph: '$', category: 'clutter', footprint: 'cell', surface: 'land', blocks: true, occluderHeight: null },
  { id: 'boat', label: '小船', glyph: '=', category: 'harbor', footprint: 'free', surface: 'water', blocks: false, occluderHeight: null },
  // curtain wall 3.4 + merlons 0.45 / wall tower 4.6 + merlons 0.45 (src/port/build/props.ts, iberian kit)
  { id: 'wall', label: '城墙', glyph: '|', category: 'structure', footprint: 'cell', surface: 'land', blocks: true, occluderHeight: 3.4 + 0.45 },
  { id: 'tower', label: '城塔', glyph: ']', category: 'structure', footprint: 'cell', surface: 'land', blocks: true, occluderHeight: 4.6 + 0.45 },
  { id: 'fountain', label: '喷泉', glyph: ':', category: 'civic', footprint: 'cell', surface: 'land', blocks: true, occluderHeight: null },
  { id: 'well', label: '水井', glyph: ';', category: 'civic', footprint: 'cell', surface: 'land', blocks: true, occluderHeight: null },
  { id: 'jars', label: '陶罐', glyph: ',', category: 'clutter', footprint: 'cell', surface: 'land', blocks: true, occluderHeight: null },
  // stone parapet 0.9 high (src/port/build/props.ts balustrade)
  { id: 'balustrade', label: '栏杆', glyph: '-', category: 'structure', footprint: 'cell', surface: 'land', blocks: true, occluderHeight: 0.9 },
  // walk-through gate arch in a wall line: gatehouse 4.2 + merlons 0.45 (src/port/build/props.ts gateArch)
  { id: 'gate', label: '城门', glyph: '(', category: 'structure', footprint: 'cell', surface: 'land', blocks: false, occluderHeight: 4.2 + 0.45 },
] as const satisfies readonly PropTraitsEntry[];
/** Ids of the code core (the types with a code builder). */
export type CorePropType = (typeof PROP_TYPES)[number]['id'];

export interface PropTraits {
  /** placement footprint (PLACEMENT_KINDS[].footprint) */
  readonly footprint: 'cell' | 'free' | 'rect' | 'wall' | 'span' | 'roof';
  readonly surface: 'land' | 'water';
  readonly blocks: boolean;
  readonly occluderHeight: number | null;
}
interface PropTraitsEntry extends PropTraits {
  readonly id: string;
  readonly label: string;
  readonly glyph: string;
  readonly category: PropCategory;
}

/** Per-style occluder heights for props whose solid height differs by style (styles not listed use PROP_TYPES). */
export const PROP_OCCLUDER_BY_STYLE: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  // arabian kit: curtainWall(..., 3.6) and wallTower(..., 5.0), + merlons 0.45
  arabian: { wall: 3.6 + 0.45, tower: 5.0 + 0.45, gate: 4.4 + 0.45 },
  malay: { wall: 1.4 }, // a bamboo fence, not a town wall
};

/**
 * A parameter a prop type declares (its own fields in a port file, next to type/x/z: crate
 * `stack`, boat `kind` …). Validation, formatting and the tools read these specs; a port file
 * stores the values as top-level keys of the prop, in declaration order.
 * - `type`: 'int' | 'number' (min..max) or 'enum' (`values`).
 * - `default`: value when the file omits it; `defaultBy` takes it from another (earlier or later)
 *   parameter's value instead (boat length/beam by kind).
 * - `write`: 'always' = the formatter always writes it, 'non-default' = only when it differs from
 *   the default (keeps existing files byte-identical).
 */
export interface PropParamSpec {
  readonly id: string;
  readonly label: string;
  readonly type: 'int' | 'number' | 'enum';
  readonly min?: number;
  readonly max?: number;
  readonly values?: readonly (string | number)[];
  /** enum: a zh label per value (same order as values), for UIs; optional */
  readonly valueLabels?: readonly string[];
  readonly default: string | number;
  readonly defaultBy?: { readonly param: string; readonly values: Readonly<Record<string, number>> };
  readonly write: 'always' | 'non-default';
}

/** One entry of the merged runtime registry (code core + definition files). */
export interface PropTypeInfo extends PropTraits {
  readonly id: string;
  readonly label: string;
  /** text-map glyph: the core type's own, else its category's */
  readonly glyph: string;
  readonly category: PropCategory;
  readonly placement: PlacementKind;
  /** 'code:<id>' (geometry built by src/port/build) or 'parts' (built from the definition's parts) */
  readonly builder: string;
  /** may carry `rot` (cell / rect / roof placements whose definition allows it) */
  readonly rotatable: boolean;
  /** rect placement: footprint w x d at rot 0 */
  readonly size?: readonly [number, number];
  /** span placement: allowed horizontal length between the two anchors */
  readonly spanLength?: readonly [number, number];
  /** span placement: anchor kinds allowed at either end */
  readonly spanAnchors?: readonly ('wall' | 'pole')[];
  readonly params: readonly PropParamSpec[];
  /** occluder height per port style where it differs from occluderHeight */
  readonly occluderByStyle: Readonly<Record<string, number>>;
  /**
   * Props of this type carry wall / roof / span anchors on their faces (`{prop: <id>, side, t, h}`):
   * the faces are the sides of a square of half-size `half` around the cell centre, as tall as the
   * type's occluder height in the port style. Only code-core fortification pieces today.
   */
  readonly faces?: { readonly half: number };
  /** styles whose definition says `absent: true`: the type cannot be placed in ports of those styles */
  readonly absentIn?: readonly string[];
  /** 'code' = in the code core (whether or not a definition file exists), 'file' = definition file only */
  readonly source: 'code' | 'file';
}

/**
 * Half-size of the anchorable faces of the code-core fortification pieces (src/port/build/props.ts):
 * curtain wall 0.42 thick each side of the centre line, wall tower 0.5 + 0.16, gatehouse 0.5 + 0.1.
 */
export const CORE_FACES: Readonly<Record<string, number>> = { wall: 0.42, tower: 0.66, gate: 0.6 };

let coreInfo: ReadonlyMap<string, PropTypeInfo> | null = null;
/** The code core as registry entries (built on first use: the param specs use registries defined further down). */
function core(): ReadonlyMap<string, PropTypeInfo> {
  if (coreInfo) return coreInfo;
  const params = coreParams();
  coreInfo = new Map(
    PROP_TYPES.map((p): [string, PropTypeInfo] => {
      const occ: Record<string, number> = {};
      for (const [st, o] of Object.entries(PROP_OCCLUDER_BY_STYLE)) if (o[p.id] !== undefined) occ[st] = o[p.id];
      return [
        p.id,
        {
          id: p.id,
          label: p.label,
          glyph: p.glyph,
          category: p.category,
          placement: p.footprint === 'free' ? 'free-water' : 'cell',
          builder: `code:${p.id}`,
          rotatable: false,
          footprint: p.footprint,
          surface: p.surface,
          blocks: p.blocks,
          occluderHeight: p.occluderHeight,
          params: params[p.id] ?? [],
          occluderByStyle: occ,
          ...(CORE_FACES[p.id] !== undefined ? { faces: { half: CORE_FACES[p.id] } } : {}),
          source: 'code',
        },
      ];
    }),
  );
  return coreInfo;
}

/** Definition-file layer of the registry (replaced as a whole by setFilePropTypes). */
let fileLayer: ReadonlyMap<string, PropTypeInfo> = new Map();
let traitOverrides: ReadonlyMap<string, PropTraits> | null = null;

/**
 * Replaces the definition-file layer of the merged registry. Called by src/props/registry.ts
 * (setPropDefs) with entries converted from validated definition files — never call it with
 * unvalidated data. Entries whose id is in the code core are ignored here (the core wins; the
 * definition validator already requires them to agree with it).
 */
export function setFilePropTypes(entries: readonly PropTypeInfo[]): void {
  fileLayer = new Map(entries.filter((e) => !core().has(e.id)).map((e) => [e.id, { ...e, source: 'file' as const }]));
  // a core type's definition file may still say it is absent in some style
  coreAbsent = new Map(entries.filter((e) => core().has(e.id) && e.absentIn?.length).map((e) => [e.id, e.absentIn ?? []]));
}
let coreAbsent: ReadonlyMap<string, readonly string[]> = new Map();

/** The merged registry: the code core in registry order, then the definition-file types by id. */
export function propTypes(): PropTypeInfo[] {
  return [...core().values(), ...[...fileLayer.values()].sort((a, b) => (a.id < b.id ? -1 : 1))];
}
/** True if `type` is a prop type of the merged registry. */
export const isPropType = (type: unknown): type is string => typeof type === 'string' && (core().has(type) || fileLayer.has(type));
/** Registry entry of a prop type. Throws for an unknown id. */
export function propInfo(type: string): PropTypeInfo {
  const c = core().get(type);
  if (c) return coreAbsent.has(type) ? { ...c, absentIn: coreAbsent.get(type) } : c;
  const t = fileLayer.get(type);
  if (!t) throw new Error(`unknown prop type "${type}"`);
  return t;
}

/** Traits of a prop type (merged registry; test overrides first). Throws for an unknown id. */
export function propTraits(type: string): PropTraits {
  const t = traitOverrides?.get(type) ?? core().get(type) ?? fileLayer.get(type);
  if (!t) throw new Error(`unknown prop type "${type}"`);
  return t;
}
/** True for footprints that occupy grid cells ('cell', 'rect'); only those can block walking. */
export const occupiesCells = (t: PropTraits): boolean => t.footprint === 'cell' || t.footprint === 'rect';
/** True if props of this type make the cells they occupy unwalkable. */
export const blocksCells = (type: string): boolean => {
  const t = propTraits(type);
  return occupiesCells(t) && t.blocks;
};

/** Occluder height of a prop type in a port style (null = not an occluder). */
export function propOccluderHeight(type: string, style: string): number | null {
  const t = propTraits(type);
  if (t.occluderHeight === null || traitOverrides?.has(type)) return t.occluderHeight;
  return propInfo(type).occluderByStyle[style] ?? t.occluderHeight;
}

/** TEST ONLY: replace the traits of some prop types while `fn` runs (restored afterwards). */
export function withPropTraits<T>(overrides: Record<string, PropTraits>, fn: () => T): T {
  const prev = traitOverrides;
  traitOverrides = new Map(Object.entries(overrides));
  try {
    return fn();
  } finally {
    traitOverrides = prev;
  }
}

/** Ship types for `boat` props: default hull size when length/beam are omitted. `skiff` is the default. */
export const BOAT_KINDS = [
  { id: 'skiff', label: '小艇', length: 5, beam: 1.6 },
  { id: 'fishing', label: '渔船', length: 7, beam: 2.2 },
  { id: 'caravel', label: '卡拉维尔帆船', length: 14, beam: 4.2 },
  { id: 'nau', label: '卡拉克帆船', length: 20, beam: 6 },
  // local craft (src/port/build/ships.ts localSpec): the same in every style
  { id: 'mtepe', label: '缝合帆船（斯瓦希里）', length: 12, beam: 3.2 },
  { id: 'pattamar', label: '双桅三角帆船（马拉巴尔）', length: 13, beam: 3.6 },
  { id: 'dugout', label: '独木舟', length: 6, beam: 0.9 },
  { id: 'junk', label: '福船', length: 16, beam: 5 },
  { id: 'sampan', label: '舢板', length: 6, beam: 1.9 },
  { id: 'fluyt', label: '笛形船（荷兰）', length: 16, beam: 4.6 },
  { id: 'indiaman', label: '东印度公司大船（荷兰）', length: 20, beam: 6 },
  { id: 'kaag', label: '披水板小帆船（荷兰）', length: 7, beam: 2.4 },
  { id: 'galley', label: '桨帆船（意大利）', length: 20, beam: 3.2 },
  { id: 'tartana', label: '塔坦船（意大利）', length: 11, beam: 3.2 },
  { id: 'gondola', label: '贡多拉', length: 7, beam: 1 },
  { id: 'bezaisen', label: '弁才船（日本）', length: 14, beam: 4.6 },
  { id: 'wasen', label: '小和船（日本）', length: 6, beam: 1.5 },
  { id: 'raft', label: '木排', length: 12, beam: 3.4 },
  { id: 'padewakang', label: '帕德瓦康帆船（望加锡）', length: 12, beam: 3.8 },
] as const;

/** Sail state of a boat (default furled). */
export const SAIL_STATES = [
  { id: 'furled', label: '收帆' },
  { id: 'set', label: '张帆' },
] as const;

export const TREE_VARIANTS = [
  { id: 0, label: '阔叶树' },
  { id: 1, label: '棕榈/针叶' },
  { id: 2, label: '橄榄树' },
  { id: 3, label: '柏树' },
  { id: 4, label: '伞松' },
  { id: 5, label: '椰枣树' },
  // tropical species (art/trees2.ts): the same tree in every style
  { id: 6, label: '椰子树' },
  { id: 7, label: '油棕' },
  { id: 8, label: '红树' },
  { id: 9, label: '木棉（吉贝）' },
  { id: 10, label: '猴面包树' },
  { id: 11, label: '芭蕉丛' },
  { id: 12, label: '槟榔树' },
  { id: 13, label: '樱树' },
  { id: 14, label: '红枫' },
  { id: 15, label: '柳树' },
  { id: 16, label: '白杨' },
  { id: 17, label: '阔叶树（各处一样）' },
  { id: 18, label: '松树（各处一样）' },
] as const;

/** NPC sprite palettes (names match src/art/placeholderCharacter.ts PALETTES). */
export const NPC_PALETTES = [
  { id: 'teal', label: '青绿' },
  { id: 'ochre', label: '赭黄' },
  { id: 'plum', label: '梅紫' },
  { id: 'olive', label: '橄榄' },
] as const;

/** Market stall awning colours. */
export const AWNINGS = [
  { id: 'red', label: '红' },
  { id: 'blue', label: '蓝' },
  { id: 'green', label: '绿' },
] as const;

/** Limits of the code-core prop parameters (layout.ts re-exports them as MAX_CRATE_STACK, BOAT_LENGTH, BOAT_BEAM). */
export const CORE_PARAM_LIMITS = {
  crateStack: { min: 1, max: 3, default: 1 },
  boatLength: { min: 2, max: 20, default: 5 },
  boatBeam: { min: 0.8, max: 6, default: 1.6 },
} as const;

/** Parameters of the code-core prop types (the field order is the file order; keeps existing files byte-identical). */
function coreParams(): Record<string, PropParamSpec[]> {
  const L = CORE_PARAM_LIMITS;
  const kinds = Object.fromEntries(BOAT_KINDS.map((k) => [k.id, k]));
  return {
    crate: [{ id: 'stack', label: '叠放', type: 'int', min: L.crateStack.min, max: L.crateStack.max, default: L.crateStack.default, write: 'non-default' }],
    tree: [{ id: 'variant', label: '树种', type: 'enum', values: ids(TREE_VARIANTS), valueLabels: TREE_VARIANTS.map((t) => t.label), default: 0, write: 'always' }],
    stall: [{ id: 'awning', label: '篷布', type: 'enum', values: ids(AWNINGS), valueLabels: AWNINGS.map((t) => t.label), default: 'red', write: 'always' }],
    boat: [
      { id: 'length', label: '船长', type: 'number', min: L.boatLength.min, max: L.boatLength.max, default: L.boatLength.default, defaultBy: { param: 'kind', values: Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, v.length])) }, write: 'always' },
      { id: 'beam', label: '船宽', type: 'number', min: L.boatBeam.min, max: L.boatBeam.max, default: L.boatBeam.default, defaultBy: { param: 'kind', values: Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, v.beam])) }, write: 'always' },
      { id: 'heading', label: '朝向', type: 'enum', values: ['x', 'z'], valueLabels: ['东西', '南北'], default: 'x', write: 'always' },
      { id: 'kind', label: '船型', type: 'enum', values: ids(BOAT_KINDS), valueLabels: BOAT_KINDS.map((t) => t.label), default: 'skiff', write: 'non-default' },
      { id: 'sails', label: '帆', type: 'enum', values: ids(SAIL_STATES), valueLabels: SAIL_STATES.map((t) => t.label), default: 'furled', write: 'non-default' },
    ],
  };
}

/** Small fixed enumerations (not expected to grow), exported with labels for UIs. */
export const SIDES = [
  { id: 'north', label: '北' },
  { id: 'south', label: '南' },
  { id: 'east', label: '东' },
  { id: 'west', label: '西' },
] as const;

export const FACINGS = [
  { id: 'down', label: '下' },
  { id: 'up', label: '上' },
  { id: 'left', label: '左' },
  { id: 'right', label: '右' },
] as const;

/** Stairs rise direction: the direction in which the stairs go uphill. */
export const RISES = [
  { id: '+x', label: '向东上升' },
  { id: '-x', label: '向西上升' },
  { id: '+z', label: '向南上升' },
  { id: '-z', label: '向北上升' },
] as const;

/** What lies beyond a side of the grid. */
export const EDGE_TYPES = [
  { id: 'water', label: '水域' },
  { id: 'land', label: '陆地' },
] as const;

// ---------------- format v3: zones, NPC routines, spots, prop placement (docs/6-design) ----------------

/** Times of day a routine step / population count refers to (the four lighting presets). '*' in a routine = every period without its own step. */
export const PERIODS = [
  { id: 'dawn', label: '黎明' },
  { id: 'day', label: '白昼' },
  { id: 'dusk', label: '黄昏' },
  { id: 'night', label: '夜晚' },
] as const;

/**
 * Routine verbs (npc-designer.md §3.2). `phase` = the implementation phase that enables the verb;
 * validation rejects verbs whose phase is not enabled yet (V3_ENABLED in layout.ts).
 */
export const ROUTINE_VERBS = [
  { id: 'idle', label: '站立', phase: 'N1' },
  { id: 'wander', label: '闲逛', phase: 'N1' },
  { id: 'goto', label: '前往', phase: 'N1' },
  { id: 'patrol', label: '巡逻', phase: 'N1' },
  { id: 'carry', label: '搬运', phase: 'N1' },
  { id: 'absent', label: '不在场', phase: 'N1' },
  { id: 'work', label: '干活', phase: 'N4' },
  { id: 'talk', label: '聊天', phase: 'N4' },
  { id: 'sit', label: '坐', phase: 'N4' },
  { id: 'lightLanterns', label: '点灯', phase: 'N4' },
] as const;

/** Routine target kinds: written "<kind>:<ref>" (zone:ribeira-quay, door:alfandega, edge:west …). */
export const TARGET_KINDS = [
  { id: 'zone', label: '区域' },
  { id: 'spot', label: '活动点' },
  { id: 'door', label: '建筑门口' },
  { id: 'prop', label: '道具' },
  { id: 'edge', label: '地图边' },
] as const;

/** What a `carry` step carries. */
export const CARRY_ITEMS = [
  { id: 'crate', label: '货箱' },
  { id: 'sack', label: '麻袋' },
  { id: 'barrel', label: '木桶' },
  { id: 'jar', label: '陶罐' },
  { id: 'water', label: '水' },
  { id: 'fish', label: '鱼' },
] as const;

/** Zone tags (what a named area is for; NPC routines and later prop dressing rules read them). */
export const ZONE_TAGS = [
  { id: 'quay', label: '码头' },
  { id: 'work', label: '劳作' },
  { id: 'market', label: '市场' },
  { id: 'plaza', label: '广场' },
  { id: 'street', label: '街道' },
  { id: 'residential', label: '住宅区' },
  { id: 'religious', label: '宗教' },
  { id: 'official', label: '官署' },
  { id: 'military', label: '城防' },
  { id: 'shipyard', label: '造船' },
  { id: 'garden', label: '园地' },
  { id: 'gate', label: '城门' },
] as const;

/** Activity point kinds (npc-designer.md §3.1). */
export const SPOT_KINDS = [
  { id: 'load', label: '装卸' },
  { id: 'sell', label: '卖货' },
  { id: 'sit', label: '坐' },
  { id: 'talk', label: '聊天' },
  { id: 'pray', label: '祈祷' },
  { id: 'fetch-water', label: '打水' },
  { id: 'work', label: '干活' },
  { id: 'guard', label: '站岗' },
  { id: 'look-out', label: '眺望' },
  { id: 'berth', label: '泊位' },
] as const;

/** Wall sides a prop can be attached to (`attach` / `span` anchors); 'roof' = on the building top. */
export const ATTACH_SIDES = [
  { id: 'north', label: '北墙' },
  { id: 'south', label: '南墙' },
  { id: 'east', label: '东墙' },
  { id: 'west', label: '西墙' },
  { id: 'roof', label: '屋顶' },
] as const;

/** Prop rotations in degrees (counter-clockwise seen from above, like the camera yaw). */
export const PROP_ROTATIONS = [
  { id: 0, label: '0°' },
  { id: 90, label: '90°' },
  { id: 180, label: '180°' },
  { id: 270, label: '270°' },
] as const;

/**
 * NPC archetypes (generic historical trades and animals; npc-designer.md appendix, first batch +
 * the crowd types its examples use). Today a code registry; G4 adds archetype content files that
 * merge into it at runtime. `sailor` is the archetype of an NPC without one (the static figures).
 */
export const NPC_ARCHETYPES = [
  { id: 'sailor', label: '水手', kind: 'person' },
  { id: 'stevedore', label: '码头搬运工', kind: 'person' },
  { id: 'vendor', label: '摊贩', kind: 'person' },
  { id: 'merchant', label: '商人', kind: 'person' },
  { id: 'friar', label: '修士', kind: 'person' },
  { id: 'watchman', label: '守夜人', kind: 'person' },
  { id: 'lamplighter', label: '点灯人', kind: 'person' },
  { id: 'water-carrier', label: '挑水夫', kind: 'person' },
  { id: 'townsman', label: '市民（男）', kind: 'person' },
  { id: 'townswoman', label: '市民（女）', kind: 'person' },
  { id: 'child', label: '孩童', kind: 'person' },
  { id: 'clerk', label: '书记', kind: 'person' },
  { id: 'shipwright', label: '船匠', kind: 'person' },
  { id: 'dog', label: '狗', kind: 'animal' },
  { id: 'pigeon', label: '鸽子', kind: 'animal' },
  { id: 'gull', label: '海鸥', kind: 'animal' },
] as const;

/**
 * The merged NPC archetype registry: the code core NPC_ARCHETYPES + archetype definition files
 * (src/content/npcs/<id>.json, registered by src/npc/defs/registry.ts setNpcDefs). A file of a core
 * id tunes its simulation values (src/npc/archetypes.ts) but never its label or kind (validated);
 * a file with a new id adds an archetype.
 */
export interface NpcArchetypeInfo {
  readonly id: string;
  readonly label: string;
  readonly kind: 'person' | 'animal';
  /** 'code' = in NPC_ARCHETYPES (whether or not a file exists), 'file' = definition file only */
  readonly source: 'code' | 'file';
  /** CARRY_ITEMS ids its carry steps may name (from its definition file; undefined = no file loaded, no restriction) */
  readonly carries?: readonly string[];
}
let npcFileLayer: ReadonlyMap<string, NpcArchetypeInfo> = new Map();
const npcCore = (id: string) => NPC_ARCHETYPES.find((a) => a.id === id);
/** Replaces the definition-file layer (validated definitions only; core ids are ignored here). */
export function setFileNpcArchetypes(entries: readonly { id: string; label: string; kind: 'person' | 'animal'; carries?: readonly string[] }[]): void {
  npcFileLayer = new Map(entries.filter((e) => !npcCore(e.id)).map((e) => [e.id, { id: e.id, label: e.label, kind: e.kind, source: 'file' as const, ...(e.carries ? { carries: [...e.carries] } : {}) }]));
  npcCoreCarries = new Map(entries.filter((e) => npcCore(e.id) && e.carries).map((e) => [e.id, [...(e.carries ?? [])]]));
}
let npcCoreCarries: ReadonlyMap<string, readonly string[]> = new Map();
/** Every archetype: the code core in registry order, then the file-only ones by id. */
export function npcArchetypes(): NpcArchetypeInfo[] {
  return [...NPC_ARCHETYPES.map((a): NpcArchetypeInfo => ({ id: a.id, label: a.label, kind: a.kind, source: 'code', ...(npcCoreCarries.has(a.id) ? { carries: npcCoreCarries.get(a.id) } : {}) })), ...[...npcFileLayer.values()].sort((a, b) => (a.id < b.id ? -1 : 1))];
}
export const isNpcArchetype = (id: unknown): id is string => typeof id === 'string' && (npcCore(id) !== undefined || npcFileLayer.has(id));
/** Registry entry of an archetype, or undefined. */
export function npcArchetypeInfo(id: string): NpcArchetypeInfo | undefined {
  const c = npcCore(id);
  return c ? { id: c.id, label: c.label, kind: c.kind, source: 'code', ...(npcCoreCarries.has(id) ? { carries: npcCoreCarries.get(id) } : {}) } : npcFileLayer.get(id);
}

/** Convenience: the list of ids of a registry. */
export const ids = <T extends { readonly id: unknown }>(reg: readonly T[]): T['id'][] => reg.map((r) => r.id);
