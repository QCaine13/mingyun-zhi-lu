// The prop workshop's pure side: what a non-programmer can choose for every field of a definition
// (labels, ranges, defaults, all read from the schema registries in src/props/types.ts and
// src/port/styles.ts), fresh parts and blanks that validate, an undo stack for definitions, and
// plain-Chinese versions of the validator's and the check's messages. No DOM / three.js.
import { PLACEMENT_KINDS, PROP_CATEGORIES, PERIODS, type PropParamSpec } from '../../port/styles.ts';
import { PROP_ATLAS } from '../../art/propAtlasLayout.ts';
import { createPropDef } from '../../props/ops.ts';
import { DECAL_NORMALS, DEF_LIMITS, EMITTER_KINDS, PART_SHAPES, PIVOTS, PROP_MOTIONS, type PlacementDef, type PropDef, type PropPart } from '../../props/types.ts';

export const CATEGORY_ZH: Record<string, string> = Object.fromEntries(PROP_CATEGORIES.map((c) => [c.id, c.label]));
export const PLACEMENT_ZH: Record<string, string> = Object.fromEntries(PLACEMENT_KINDS.map((k) => [k.id, k.label]));
export const SHAPE_ZH: Record<string, string> = Object.fromEntries(PART_SHAPES.map((s) => [s.id, s.label]));
export const MOTION_ZH: Record<string, string> = Object.fromEntries(PROP_MOTIONS.map((m) => [m.id, m.label]));
export const PERIOD_ZH: Record<string, string> = Object.fromEntries(PERIODS.map((p) => [p.id, p.label]));

/** How one field of a part is edited. */
export type FieldSpec =
  | { kind: 'num'; label: string; min: number; max: number; step: number; hint?: string }
  | { kind: 'vec'; label: string; n: number; names: string[]; min: number; max: number; step: number; hint?: string }
  | { kind: 'range'; label: string; min: number; max: number; step: number; int?: boolean; hint?: string }
  | { kind: 'enum'; label: string; options: { value: string | number; label: string }[]; hint?: string }
  | { kind: 'bool'; label: string; hint?: string }
  | { kind: 'color'; label: string; hint?: string }
  | { kind: 'material'; label: string; hint?: string };

const L = DEF_LIMITS;
/** Shapes whose `size` is [w, h] (cards) instead of [w, h, d] (box). */
const SIZE2 = new Set(['card', 'cross-card', 'decal', 'cloth', 'sprite-stack']);

/** The editor of a shape field (fields come from PART_SHAPES[].fields; unknown ones get a number box). */
export function fieldSpec(shape: string, field: string): FieldSpec {
  switch (field) {
    case 'size':
      return SIZE2.has(shape)
        ? { kind: 'vec', label: '尺寸', n: 2, names: ['宽', '高'], min: L.size.min, max: L.size.max, step: 1 / 16, hint: '世界单位：1 = 一格；贴图每单位 16 像素' }
        : { kind: 'vec', label: '尺寸', n: 3, names: ['宽', '高', '深'], min: L.size.min, max: L.size.max, step: 1 / 16, hint: '宽 = 左右，高 = 上下，深 = 前后' };
    case 'radius':
      return shape === 'light' ? { kind: 'num', label: '照亮半径', min: L.lightRadius.min, max: L.lightRadius.max, step: 0.5 } : { kind: 'num', label: '半径', min: L.radius.min, max: L.radius.max, step: 1 / 16 };
    case 'topRadius':
      return { kind: 'num', label: '顶端半径', min: 0, max: L.radius.max, step: 1 / 16, hint: '比半径小就收成一堆或一个尖；不写 = 与半径相同' };
    case 'height':
      return shape === 'cards-along' ? { kind: 'range', label: '挂片高（最小–最大）', min: L.size.min, max: L.size.max, step: 0.05 } : { kind: 'num', label: '高度', min: L.size.min, max: L.size.max, step: 1 / 16 };
    case 'segments':
      return shape === 'cloth' ? { kind: 'range', label: '细分（横 × 竖）', min: 1, max: L.segments.max, step: 1, int: true, hint: '越细飘得越柔，三角形越多' } : { kind: 'num', label: '边数', min: L.segments.min, max: L.segments.max, step: 1, hint: '越多越圆，三角形越多' };
    case 'capMaterial':
      return { kind: 'material', label: '顶盖材质', hint: '不选 = 与侧面相同' };
    case 'normal':
      return { kind: 'enum', label: '朝向', options: DECAL_NORMALS.map((n) => ({ value: n.id, label: n.label })) };
    case 'sag':
      return { kind: 'num', label: '下垂', min: L.sag.min, max: L.sag.max, step: 0.05, hint: '绳子中间比两端低多少' };
    case 'thickness':
      return { kind: 'num', label: '粗细', min: L.thickness.min, max: L.thickness.max, step: 0.01 };
    case 'spacing':
      return { kind: 'range', label: '间距（最小–最大）', min: L.spacing.min, max: L.spacing.max, step: 0.05 };
    case 'seedVariants':
      return { kind: 'num', label: '花样数', min: L.seedVariants.min, max: L.seedVariants.max, step: 1 };
    case 'count':
      return { kind: 'num', label: '张数', min: L.count.min, max: L.count.max, step: 1 };
    case 'emitter':
      return { kind: 'enum', label: '粒子', options: EMITTER_KINDS.map((e) => ({ value: e.id, label: e.label })) };
    case 'rate':
      return { kind: 'num', label: '每秒粒子', min: L.rate.min, max: L.rate.max, step: 0.5 };
    case 'color':
      return { kind: 'color', label: '光色' };
    case 'intensity':
      return { kind: 'num', label: '亮度', min: L.intensity.min, max: L.intensity.max, step: 0.1 };
    case 'pool':
      return { kind: 'bool', label: '真的照亮周围（进入路灯灯池，少用）' };
    case 'pitch':
      return { kind: 'num', label: '俯仰（度）', min: L.pitch.min, max: L.pitch.max, step: 5, hint: '正数 = 前端抬起' };
    case 'roll':
      return { kind: 'num', label: '侧倾（度）', min: L.roll.min, max: L.roll.max, step: 5, hint: '正数 = 顶部倒向右边' };
    default:
      return { kind: 'num', label: field, min: -1000, max: 1000, step: 0.1 };
  }
}

/** Fields of a shape in display order (from the schema registry). */
export const shapeFields = (shape: string): readonly string[] => PART_SHAPES.find((s) => s.id === shape)?.fields ?? [];
export const shapeHasGeometry = (shape: string): boolean => PART_SHAPES.find((s) => s.id === shape)?.geometry ?? false;
/** Placements a shape is limited to (catenary / cards-along: span), or null = any. */
export const shapePlacements = (shape: string): readonly string[] | null => (PART_SHAPES.find((s) => s.id === shape) as { placements?: readonly string[] } | undefined)?.placements ?? null;

/** Shapes a part of this placement may have. */
export function shapesFor(kind: string): { id: string; label: string }[] {
  return PART_SHAPES.filter((s) => {
    const pl = (s as { placements?: readonly string[] }).placements;
    return !pl || pl.includes(kind);
  }).map((s) => ({ id: s.id, label: s.label }));
}

/** First unused part id `<base>`, `<base>-2` … */
export function nextPartId(def: PropDef, base: string): string {
  const used = new Set(def.parts.map((p) => p.id));
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) if (!used.has(`${base}-${n}`)) return `${base}-${n}`;
}

const PART_BASE: Record<string, string> = { box: 'box', cylinder: 'drum', card: 'card', 'cross-card': 'tuft', decal: 'decal', catenary: 'rope', 'cards-along': 'cards', cloth: 'cloth', 'sprite-stack': 'heap', emitter: 'smoke', light: 'glow' };

/** A fresh part of a shape that validates on its own (sizes a hand high, a plain material). */
export function newPart(def: PropDef, shape: string): PropPart {
  const id = nextPartId(def, PART_BASE[shape] ?? 'part');
  const wall = def.placement.kind === 'wall';
  const at: [number, number, number] = wall ? [0, 0, 0.3] : [0, 0, 0];
  switch (shape) {
    case 'box':
      return { id, shape: 'box', material: 'timber', at, size: [0.5, 0.5, 0.5] };
    case 'cylinder':
      return { id, shape: 'cylinder', material: 'timber', at, radius: 0.25, height: 0.5, segments: 8 };
    case 'card':
      return { id, shape: 'card', material: 'canvas', at, size: [0.5, 0.5] };
    case 'cross-card':
      return { id, shape: 'cross-card', material: 'trees', at, size: [0.75, 0.75] };
    case 'decal':
      return { id, shape: 'decal', material: 'ornament', at: wall ? [0, -0.25, 0] : [0, 0.5, 0.5], size: [0.5, 0.5], normal: wall ? 'out' : 'south' };
    case 'catenary':
      return { id, shape: 'catenary', material: 'timber', sag: 0.25, thickness: 0.04 };
    case 'cards-along':
      return { id, shape: 'cards-along', atlas: 'bunting', spacing: [0.6, 0.9], seedVariants: 4 };
    case 'cloth':
      return { id, shape: 'cloth', material: 'canvas', at, size: [0.75, 0.5], segments: [4, 2] };
    case 'sprite-stack':
      return { id, shape: 'sprite-stack', atlas: 'cargo', at, count: 3 };
    case 'emitter':
      return { id, shape: 'emitter', at: [0, 1, 0], emitter: 'smoke', rate: 2 };
    case 'light':
      return { id, shape: 'light', at: [0, 1, 0], color: '#ffc880', intensity: 1, radius: 4 };
    default:
      return { id, shape: shape as PropPart['shape'], material: 'timber', at };
  }
}

/** The motion fields of a motion (from PROP_MOTIONS) with their editors. */
export function motionFields(motion: string): { field: string; spec: FieldSpec }[] {
  const m = PROP_MOTIONS.find((q) => q.id === motion);
  if (!m) return [];
  return m.fields.map((f) => ({
    field: f,
    spec:
      f === 'amplitude'
        ? { kind: 'num', label: '幅度', min: L.amplitude.min, max: L.amplitude.max, step: 0.01, hint: '最远移动多少（世界单位），宁小勿大' }
        : f === 'frequency'
          ? { kind: 'num', label: motion === 'rotate' ? '每秒圈数' : '每秒次数', min: L.frequency.min, max: L.frequency.max, step: 0.05 }
          : f === 'pivot'
            ? { kind: 'enum', label: '固定在', options: [{ value: '', label: '（默认）' }, ...PIVOTS.map((p) => ({ value: p.id, label: p.label }))] }
            : f === 'axis'
              ? { kind: 'enum', label: '绕哪个轴', options: [{ value: '', label: '（默认）' }, { value: 'x', label: '左右轴' }, { value: 'y', label: '竖轴' }, { value: 'z', label: '前后轴' }] }
              : f === 'followsWind'
                ? { kind: 'bool', label: '随风（全港同一阵风）' }
                : f === 'frames'
                  ? { kind: 'num', label: '帧数', min: L.frames.min, max: L.frames.max, step: 1 }
                  : f === 'fps'
                    ? { kind: 'num', label: '每秒帧', min: L.fps.min, max: L.fps.max, step: 1 }
                    : { kind: 'num', label: f, min: 0, max: 100, step: 0.1 },
  }));
}

/** A fresh animation entry of a motion that validates (its required fields filled). */
export function newMotion(motion: string): Record<string, unknown> {
  const m: Record<string, unknown> = { motion };
  const req = PROP_MOTIONS.find((q) => q.id === motion)?.required ?? [];
  for (const f of req) m[f] = f === 'amplitude' ? 0.08 : f === 'frequency' ? (motion === 'rotate' ? 0.1 : 0.5) : f === 'frames' ? 4 : f === 'fps' ? 8 : 1;
  if (motion === 'sway' || motion === 'flutter') m.followsWind = true;
  return m;
}

// ---------------- blanks ----------------

/** Starting points of a new definition: one blank per placement kind. */
export const BLANKS: { kind: string; label: string; hint: string; placement: PlacementDef }[] = [
  { kind: 'cell', label: '单格', hint: '占一格地面（货箱、木桶、水井）', placement: { kind: 'cell' } },
  { kind: 'rect', label: '多格', hint: '占 2×2 等几格（吊车、船台）', placement: { kind: 'rect', w: 2, d: 2 } },
  { kind: 'wall', label: '挂墙', hint: '挂在建筑墙上（招牌、火把）', placement: { kind: 'wall' } },
  { kind: 'roof', label: '屋顶', hint: '放在屋顶上（旗、风向标）', placement: { kind: 'roof' } },
  { kind: 'span', label: '两点之间', hint: '拉在两面墙 / 立杆之间（晾衣绳、彩旗）', placement: { kind: 'span', minLength: 2, maxLength: 7, anchors: ['wall', 'pole'] } },
  { kind: 'free-water', label: '水面', hint: '浮在水上（浮标、小舢板）', placement: { kind: 'free-water' } },
];

export const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** A new definition: a blank of a placement kind, or a copy of a template (parts definitions copy their parts). */
export function newDefinition(id: string, label: string, start: { blank: string } | { template: PropDef }): PropDef {
  if ('blank' in start) {
    const b = BLANKS.find((q) => q.kind === start.blank) ?? BLANKS[0];
    return createPropDef({ id, label, placement: b.placement });
  }
  return createPropDef({ id, label, fromTemplate: start.template });
}

// ---------------- enum labels (optional in definitions; shown when present) ----------------

/** zh label of an enum parameter's value: the definition's valueLabels (same order as values) when given, else the value. */
export function enumLabel(spec: PropParamSpec, v: string | number): string {
  const i = (spec.values ?? []).indexOf(v);
  const l = i >= 0 ? spec.valueLabels?.[i] : undefined;
  return typeof l === 'string' && l ? l : String(v);
}

/** Cells of an atlas region (for the cell picker). */
export const atlasCells = (atlas: string): number => PROP_ATLAS[atlas]?.variants ?? 0;

// ---------------- undo ----------------

/** Undo / redo of immutable definitions; same coalesce key within 1.2 s merges (nudges, typing). */
export class DefHistory {
  private list: { def: PropDef; label: string }[];
  private i = 0;
  private lastKey: string | null = null;
  private lastT = -Infinity;
  private now: () => number;
  constructor(initial: PropDef, now: () => number = () => Date.now()) {
    this.now = now;
    this.list = [{ def: initial, label: '打开' }];
  }
  get current(): PropDef {
    return this.list[this.i].def;
  }
  get canUndo(): boolean {
    return this.i > 0;
  }
  get canRedo(): boolean {
    return this.i < this.list.length - 1;
  }
  get undoLabel(): string | null {
    return this.canUndo ? this.list[this.i].label : null;
  }
  get redoLabel(): string | null {
    return this.canRedo ? this.list[this.i + 1].label : null;
  }
  commit(def: PropDef, label: string, key?: string): PropDef {
    const t = this.now();
    if (key && key === this.lastKey && t - this.lastT < 1200 && this.i > 0) {
      this.list[this.i] = { def, label };
    } else {
      this.list = this.list.slice(0, this.i + 1);
      this.list.push({ def, label });
      if (this.list.length > 200) this.list.shift();
      this.i = this.list.length - 1;
    }
    this.lastKey = key ?? null;
    this.lastT = t;
    return def;
  }
  undo(): PropDef | null {
    if (!this.canUndo) return null;
    this.i--;
    this.lastKey = null;
    return this.current;
  }
  redo(): PropDef | null {
    if (!this.canRedo) return null;
    this.i++;
    this.lastKey = null;
    return this.current;
  }
  /** JSON-safe snapshot (to survive a page reload) and its restore. */
  snapshot(): { list: { def: PropDef; label: string }[]; i: number } {
    return { list: this.list, i: this.i };
  }
  restore(s: { list: { def: PropDef; label: string }[]; i: number }): void {
    if (!Array.isArray(s?.list) || !s.list.length || !Number.isInteger(s.i) || s.i < 0 || s.i >= s.list.length) return;
    this.list = s.list;
    this.i = s.i;
    this.lastKey = null;
  }
  reset(def: PropDef): void {
    this.list = [{ def, label: '打开' }];
    this.i = 0;
    this.lastKey = null;
  }
}

// ---------------- plain Chinese ----------------

/** The validator's / server's message with a plain zh version first (the original kept in brackets). */
export function zhProblem(p: string): string {
  const rules: [RegExp, string | ((m: RegExpExecArray) => string)][] = [
    [/^(?:op\[\d+\] \(\w+\) failed:\s*-\s*)?/, ''],
    [/parts\[\d+\] \(([^)]+)\)\.size .* must equal its atlas cell ([\w-]+): \[([\d.]+), ([\d.]+)\]/, (m) => `部件 ${m[1]} 用了图集「${m[2]}」，尺寸必须正好是格子大小 ${m[3]}×${m[4]}（或者不填）`],
    [/a (\S+) part only works in a (\S+) placement/, (m) => `「${SHAPE_ZH[m[1]] ?? m[1]}」只能用在「${PLACEMENT_ZH[m[2]] ?? m[2]}」摆法的道具里`],
    [/needs exactly one of material .* or atlas/, '部件要选一种材质或一个图集（二选一）'],
    [/\.at .* is out of range/, '位置超出范围（每个方向 -8 到 12 格）'],
    [/\.size .* is out of range/, '尺寸超出范围（0.01 到 8）'],
    [/is out of range ([-\d.]+)\.\.([-\d.]+)/, (m) => `数值超出范围（${m[1]} 到 ${m[2]}）`],
    [/must be a number ([-\d.]+)\.\.([-\d.]+)/, (m) => `要填 ${m[1]} 到 ${m[2]} 之间的数`],
    [/already has a motion/, '一个部件只能有一种动作'],
    [/has no geometry to move/, '这个部件没有外形，不能动'],
    [/a sway swings about a horizontal axis/, '摆动只能绕水平的轴（左右轴或前后轴）'],
    [/a flipbook/, '帧动画需要帧条贴图（火焰、水花材质）'],
    [/part "([^"]+)" is still used by/, (m) => `部件 ${m[1]} 还被动作或地域设置用着：先去掉那些`],
    [/must match the code core/, '代码道具的这一项写在程序代码里，必须和代码一致，改不了'],
    [/is a code-core prop type|code builder/, '这种道具的外形写在程序代码里，工坊不能改它的部件'],
    [/occupies no cell: traits must be/, '挂墙 / 屋顶 / 两点之间的道具不占格：不挡路、不算遮挡'],
    [/placement\.minLength .* must be <= maxLength/, '最短长度不能大于最长长度'],
    [/\.values must be 2\+ distinct/, '选项至少要两个，且不能重复'],
    [/\.default must be one of its values/, '默认值必须是选项之一'],
    [/\.id must be a camelCase name/, '参数编号只能用小写字母开头的英文字母和数字'],
    [/is reserved/, '这个参数编号被港口文件占用了，换一个'],
    [/styles must be "any"/, '地域设置要么「各地一样」，要么每个已就绪的地域都写一项'],
    [/must be "#rrggbb"/, '颜色要是 #rrggbb 格式'],
    [/^id must match/, '编号只能用小写字母、数字和连字符'],
    [/port (\S+) would stop validating/, (m) => `会让港口 ${m[1]} 里用到它的摆放变得无效，所以没有保存：先到那个港口里挪开或删掉它们，或者改回去`],
  ];
  const head = p.replace(rules[0][0], '');
  for (const [re, zh] of rules.slice(1)) {
    const m = re.exec(head);
    if (m) return `${typeof zh === 'string' ? zh : zh(m)}（${head}）`;
  }
  return head;
}

/** zh names of the check steps and what to do when one fails. */
export const CHECK_ZH: Record<string, { name: string; fix: string }> = {
  '1-structure': { name: '1 结构', fix: '定义本身有错：看上面的红字，逐条改掉。' },
  notice: { name: '提示', fix: '' },
  '6-regions': { name: '6 地域', fix: '在「地域」里给每个已就绪的地域（伊比利亚、阿拉伯）各写一项，或选「各地一样」。' },
  atlases: { name: '图集文件', fix: '图集的 PNG 文件缺了：请美术运行 npm run prop:atlases。' },
  'budget-declared': { name: '预算已写', fix: '' },
  ports: { name: '用到它的港口', fix: '改动让某个港口里的摆放变得无效：到那个港口里挪开或删掉它。' },
  '2-texel-density': { name: '2 贴图密度', fix: '图集部件的尺寸要正好是格子大小（不填尺寸最省事）；帧动画卡片要正好是一帧大小。' },
  '3-footprint': { name: '3 占地与遮挡高', fix: '部件伸出了格子（最多 0.25）或钻到地下 / 墙里；或者「遮挡高」和实际顶高差了 0.1 以上：把遮挡高改成右边显示的实测高度。' },
  '4-budget': { name: '4 预算', fix: '三角形比写的预算多：在「摆法与特征」里把预算调到实测数（小件 ≤ 200，中件 ≤ 800），或减少圆柱边数 / 布面细分。' },
  '5-motion': { name: '5 动作', fix: '会动的部件会钻到地下：调小幅度，或把部件抬高。' },
  '7-9-live': { name: '7–9 现场检查', fix: '四朝向、夜间、联系表还没有自动检查，请看转台自己判断。' },
};

// ---------------- zh names of ids the data gives only in English ----------------

/** zh names of the shared prop atlas regions (src/art/propAtlasLayout.ts labels are English). */
export const ATLAS_ZH: Record<string, string> = {
  laundry: '晾晒的衣物', bunting: '彩旗', 'shop-signs': '店招木牌', 'flag-iberian': '伊比利亚旗', 'flag-arabian': '阿拉伯旗', 'flag-swahili': '斯瓦希里旗',
  cargo: '货物（麻袋、货包、小箱）', wheel: '车轮', anchor: '铁锚', 'rope-coil': '一盘缆绳', net: '渔网', treadwheel: '吊车踏轮',
};
/** zh names of the kit materials (src/port/build/materials.ts keys). */
export const MATERIAL_ZH: Record<string, string> = {
  cobble: '卵石路', quay: '码头石', wallDry: '干墙脚', wallWet: '湿墙脚', grass: '草地', sand: '沙地', grassSide: '草坡侧面', sandSide: '沙坡侧面', earth: '夯土', earthSide: '土坡侧面', flagstone: '石板', calcada: '花纹石铺地', brickpave: '砖铺地',
  plaster: '白灰墙', sandstone: '砂岩', clapboard: '木板', timber: '木头', terracotta: '陶瓦', slate: '石板瓦', limewash: '石灰刷墙', ashlar: '方石', brick: '砖', adobe: '土坯', canal: '水渠', glazed: '琉璃瓦', screed: '抹灰屋面', pavers: '方砖',
  shutter: '百叶窗', lattice: '格栅 / 编筐', azulejo: '蓝瓷砖', zellige: '马赛克瓷砖', pool: '水池', railing: '栏杆', open: '门洞', openLit: '亮着的门窗', ornament: '雕饰',
  crate: '货箱', barrelSide: '桶身', barrelLid: '桶盖', iron: '铁', lanternIron: '灯架铁', lanternGlass: '灯罩玻璃', awningRed: '红篷布', awningBlue: '蓝篷布', awningGreen: '绿篷布', hull: '船身', deck: '甲板', canvas: '帆布', trees: '树叶', shipHull: '大船船身', sail: '船帆',
  poolFlip: '水花（帧动画）', flame: '火焰（帧动画）', propAtlas: '道具图集',
};
export const atlasName = (id: string): string => (ATLAS_ZH[id] ? `${ATLAS_ZH[id]}（${id}）` : id);
export const materialName = (id: string): string => (MATERIAL_ZH[id] ? `${MATERIAL_ZH[id]}（${id}）` : id);
