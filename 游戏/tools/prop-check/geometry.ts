// Geometry checks of prop:check (prop-designer.md §3.7 items 2-5): builds a parts definition in
// node with the game's part builder (src/port/build/propDef.ts, no WebGL needed) in a synthetic
// placement of its kind, once per ready style, and measures what it built.
import { FLAME_FRAMES, FLAME_H, FLAME_W } from '../../src/art/flipbookSizes.ts';
import { PROP_ATLAS, atlasStripSize } from '../../src/art/propAtlasLayout.ts';
import { ANIM_SUFFIX, Kit, type Geo, type Tint, type V3 } from '../../src/port/kit.ts';
import type { Prop } from '../../src/port/layout.ts';
import { buildPropFromDef, emptyReport, type PropBuildReport } from '../../src/port/build/propDef.ts';
import type { ResolvedPlacement } from '../../src/props/placement.ts';
import { PROP_BUDGETS, type PropDef } from '../../src/props/types.ts';
import { readyStyles } from '../../src/props/validate.ts';

/** A check step: `detail` in Chinese (what the owner reads), `en` the same in English (agents: --en / lang "en"). */
export interface GeoStep {
  name: string;
  status: 'pass' | 'fail';
  detail: string;
  en: string;
}
/** Size of public/props/<atlas>.png (null = missing): node reads the PNG header, the workshop loads the image. */
export type AtlasSize = (atlas: string) => { w: number; h: number } | null;

/** frame sizes (texels) of the flipbook materials */
const FLIPBOOK_FRAME: Record<string, [number, number]> = { flame: [FLAME_W, FLAME_H], poolFlip: [16, 16] };
void FLAME_FRAMES;

/** Materials every port already draws (an animated variant or a new key costs +1 call per pass port-wide). */
const PORT_STATIC = new Set(['timber', 'iron', 'canvas', 'clapboard', 'deck', 'crate', 'ornament', 'flame', 'barrelSide', 'barrelLid', 'ashlar', 'limewash', 'sail', 'trees']);

export interface Measured {
  style: string;
  triangles: number;
  materials: string[];
  /** world bounds relative to the placement origin, in the local axes: right / up / out */
  min: V3;
  max: V3;
  report: PropBuildReport;
  /** vertices of animated parts: lowest y relative to the origin */
  animMinY: number;
}

/** The synthetic placement a definition is measured in (origin at 0; span: maxLength long). */
export function syntheticPlacement(def: PropDef, style: string, spanLength?: number): ResolvedPlacement {
  const pl = def.placement;
  const base = { right: [1, 0, 0] as [number, number, number], out: [0, 0, 1] as [number, number, number], footprint: null, ends: null, style: style as ResolvedPlacement['style'], seed: 12345 };
  switch (pl.kind) {
    case 'cell':
      return { ...base, kind: 'cell', origin: [0, 0, 0], footprint: { x: -0.5, z: -0.5, w: 1, d: 1 } } as ResolvedPlacement;
    case 'rect':
      return { ...base, kind: 'rect', origin: [0, 0, 0], footprint: { x: -pl.w / 2, z: -pl.d / 2, w: pl.w, d: pl.d } } as ResolvedPlacement;
    case 'free-water':
      return { ...base, kind: 'free-water', origin: [0, 0, 0] } as ResolvedPlacement;
    case 'wall':
      return { ...base, kind: 'wall', origin: [0, 0, 0] } as ResolvedPlacement;
    case 'roof':
      return { ...base, kind: 'roof', origin: [0, 0, 0] } as ResolvedPlacement;
    case 'span': {
      const L = spanLength ?? pl.maxLength;
      const a = { x: 0, y: 0, z: 0, nx: 0, nz: 1, cell: [0, 1] as [number, number] };
      const b = { x: L, y: 0, z: 0, nx: 0, nz: 1, cell: [Math.floor(L), 1] as [number, number] };
      return { ...base, kind: 'span', origin: [0, 0, 0], right: [0, 0, -1], out: [1, 0, 0], ends: [a, b] } as ResolvedPlacement;
    }
  }
}

/** Builds one definition in its synthetic placement (params: the defaults, overridden by `params`). */
export function buildDef(def: PropDef, style: string, spanLength?: number, params: Record<string, unknown> = {}): { kit: Kit; place: ResolvedPlacement; report: PropBuildReport } {
  const kit = new Kit();
  const lanterns: unknown[] = [];
  const ctx = { kit, K: (m: string, t?: Tint): Geo => kit.tinted(m, t ?? [1, 1, 1]), lanterns: { push: (...v: unknown[]) => lanterns.push(...v) } };
  const place = syntheticPlacement(def, style, spanLength);
  const p = { type: def.id, x: 0, z: 0 } as unknown as Prop;
  for (const q of def.params) (p as unknown as Record<string, unknown>)[q.id] = params[q.id] ?? q.default;
  const report = emptyReport();
  buildPropFromDef(ctx, def, place, p, report);
  return { kit, place, report };
}

/** Builds one definition in one style; measures it (local axes = world axes of the synthetic placement). */
export function measure(def: PropDef, style: string, spanLength?: number): Measured {
  const { kit, report } = buildDef(def, style, spanLength);
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  let animMinY = Infinity;
  let triangles = 0;
  for (const [key, g] of kit.parts) {
    triangles += g.triangles;
    for (let i = 0; i < g.vertexCount; i++) {
      const v = g.position(i);
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], v[k]);
        max[k] = Math.max(max[k], v[k]);
      }
      if (key.endsWith(ANIM_SUFFIX)) animMinY = Math.min(animMinY, v[1]);
    }
  }
  return { style, triangles, materials: [...kit.parts.keys()].sort(), min, max, report, animMinY };
}

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Checks 2-5 of one parts definition (browser-safe: atlas file sizes come from `atlasSize`). */
export function geometryChecks(def: PropDef, atlasSize: AtlasSize): GeoStep[] {
  const styles = readyStyles();
  const runs = styles.map((s) => measure(def, s));
  if (def.placement.kind === 'span') runs.push(...styles.map((s) => measure(def, s, (def.placement as { minLength: number }).minLength)));
  const steps: GeoStep[] = [];
  type Msg = { zh: string; en: string };
  const M = (zh: string, en: string): Msg => ({ zh, en });
  const join2 = (ms: Msg[], k: 'zh' | 'en', sep: string) => ms.map((m) => m[k]).join(sep);

  // 2 texel density: atlas cards at their cells' size, flipbook cards at their frame size, atlas files as laid out
  const bad: Msg[] = [];
  for (const m of runs) for (const c of m.report.atlasCards) if (Math.abs(c.w - c.cellW) > 1e-6 || Math.abs(c.h - c.cellH) > 1e-6) bad.push(M(`${c.part}（${m.style}）是 ${r2(c.w)}×${r2(c.h)}，图集格 ${c.atlas} 是 ${c.cellW}×${c.cellH}（像素 / 16）`, `${c.part} (${m.style}) is ${r2(c.w)}x${r2(c.h)}, its atlas cell ${c.atlas} is ${c.cellW}x${c.cellH} (texels / 16)`));
  for (const part of def.parts)
    if (part.material && FLIPBOOK_FRAME[part.material] && (part.shape === 'card' || part.shape === 'cross-card')) {
      const [fw, fh] = FLIPBOOK_FRAME[part.material];
      const sz = part.size ?? [0, 0];
      if (Math.abs(sz[0] - fw / 16) > 1e-6 || Math.abs(sz[1] - fh / 16) > 1e-6) bad.push(M(`${part.id} 是 ${sz.join('×')}，${part.material} 的一帧是 ${fw / 16}×${fh / 16}`, `${part.id} is ${sz.join('x')}, a ${part.material} frame is ${fw / 16}x${fh / 16}`));
    }
  const atlases = [...new Set(def.parts.map((q) => q.atlas).filter((a): a is string => !!a))];
  for (const a of atlases) {
    const r = PROP_ATLAS[a];
    if (!r) {
      bad.push(M(`图集 ${a} 不在道具图集布局里（src/art/propAtlasLayout.ts）`, `atlas ${a} is not in the prop atlas layout (src/art/propAtlasLayout.ts)`));
      continue;
    }
    const want = atlasStripSize(r);
    const got = atlasSize(a);
    if (!got || got.w !== want.w || got.h !== want.h) bad.push(M(`public/props/${a}.png ${got ? `是 ${got.w}×${got.h}` : '缺失'}，布局要求 ${want.w}×${want.h}（npm run prop:atlases）`, `public/props/${a}.png is ${got ? `${got.w}x${got.h}` : 'missing'}, the layout says ${want.w}x${want.h} (npm run prop:atlases)`));
  }
  for (const m of runs) for (const q of m.report.problems) bad.push(M(`${q}（${m.style}）`, `${q} (${m.style})`));
  const cards = runs.reduce((n, m) => n + m.report.atlasCards.length, 0);
  steps.push({
    name: '2-texel-density',
    status: bad.length ? 'fail' : 'pass',
    detail: bad.length ? join2(bad.slice(0, 4), 'zh', '；') : `每单位 16 像素：${cards} 张图集卡片与图集格同大，材质部件按世界坐标贴图${atlases.length ? `；图集文件 ${atlases.join('、')} 与布局一致` : ''}`,
    en: bad.length ? join2(bad.slice(0, 4), 'en', '; ') : `16 texels / unit: ${cards} atlas card(s) at their cell size, world-UV parts by construction${atlases.length ? `; atlas files ${atlases.join(', ')} as laid out` : ''}`,
  });

  // 3 footprint vs placement and traits
  const foot: Msg[] = [];
  const kind = def.placement.kind;
  for (const m of runs) {
    if (!Number.isFinite(m.min[0])) continue;
    if (kind === 'cell' || kind === 'rect') {
      const w = kind === 'rect' ? (def.placement as { w: number }).w : 1;
      const d = kind === 'rect' ? (def.placement as { d: number }).d : 1;
      if (m.min[0] < -w / 2 - 0.25 || m.max[0] > w / 2 + 0.25 || m.min[2] < -d / 2 - 0.25 || m.max[2] > d / 2 + 0.25)
        foot.push(M(`${m.style}：x ${r2(m.min[0])}..${r2(m.max[0])}，z ${r2(m.min[2])}..${r2(m.max[2])} 超出 ${w}×${d} 占地 + 0.25`, `${m.style}: x ${r2(m.min[0])}..${r2(m.max[0])}, z ${r2(m.min[2])}..${r2(m.max[2])} leaves the ${w}x${d} footprint + 0.25`));
      if (m.min[1] < -0.05) foot.push(M(`${m.style}：低于地面 ${r2(-m.min[1])}`, `${m.style}: goes ${r2(-m.min[1])} below the ground`));
    }
    if (kind === 'wall') {
      if (m.max[2] > 1.2) foot.push(M(`${m.style}：伸出墙面 ${r2(m.max[2])}（应 ≤ 1.2）`, `${m.style}: reaches ${r2(m.max[2])} out of the wall (<= 1.2)`));
      if (m.min[2] < -0.05) foot.push(M(`${m.style}：嵌进墙里 ${r2(-m.min[2])}`, `${m.style}: goes ${r2(-m.min[2])} into the wall`));
    }
    if (kind === 'span' && (m.min[0] < -0.3 || m.max[0] > (def.placement as { maxLength: number }).maxLength + 0.3))
      foot.push(M(`${m.style}：x ${r2(m.min[0])}..${r2(m.max[0])} 超出两点之间`, `${m.style}: x ${r2(m.min[0])}..${r2(m.max[0])} leaves the span`));
  }
  const occ = def.traits.occluderHeight;
  const top = Math.max(...runs.map((m) => (Number.isFinite(m.max[1]) ? m.max[1] : 0)));
  if (occ !== null && Math.abs(top - occ) > 0.1) foot.push(M(`遮挡高度 ${occ} 与实际顶高 ${r2(top)} 相差超过 0.1`, `occluderHeight ${occ} vs built top ${r2(top)} (must agree within 0.1)`));
  const walkThrough = (kind === 'cell' || kind === 'rect') && !def.traits.blocks && runs.some((m) => m.min[1] < 1.8 && m.max[1] > 0.1);
  steps.push({
    name: '3-footprint',
    status: foot.length ? 'fail' : 'pass',
    detail: foot.length ? join2(foot.slice(0, 4), 'zh', '；') : `包围盒在「${kind}」摆法范围内${kind === 'span' ? '（按最短和最长距离各建一次）' : ''}；顶高 ${r2(top)}${occ !== null ? `，与遮挡高度 ${occ} 相差 ≤ 0.1` : ''}${walkThrough ? '；提醒：不挡路（blocks false），但在人身高范围 0.1–1.8 内占了本格（人物会穿过它）' : ''}`,
    en: foot.length ? join2(foot.slice(0, 4), 'en', '; ') : `bounds within the ${kind} placement${kind === 'span' ? ' (built at min and max length)' : ''}; top ${r2(top)}${occ !== null ? ` = occluderHeight ${occ} ± 0.1` : ''}${walkThrough ? '; warning: blocks false, but the prop stands in the 0.1-1.8 body range of its cell (characters walk through it)' : ''}`,
  });

  // 4 budget: triangles per placement, materials, particles, pooled lights
  const tris = Math.max(...runs.map((m) => m.triangles));
  const declared = def.budget?.triangles ?? PROP_BUDGETS.large;
  const cls = declared <= PROP_BUDGETS.small ? 'small' : declared <= PROP_BUDGETS.medium ? 'medium' : 'large';
  const clsZh = { small: '小件', medium: '中件', large: '大件' }[cls];
  const mats = [...new Set(runs.flatMap((m) => m.materials))].sort();
  const extra = mats.filter((k) => k.endsWith(ANIM_SUFFIX) || !PORT_STATIC.has(k));
  const rate = Math.max(...runs.map((m) => m.report.emitters.reduce((s, e) => s + e.rate, 0)));
  const pooled = Math.max(...runs.map((m) => m.report.pooled));
  const over = tris > declared;
  steps.push({
    name: '4-budget',
    status: over || tris > PROP_BUDGETS.large ? 'fail' : 'pass',
    detail: `${tris} 个三角形（声明 ${declared}，${clsZh} ≤ ${PROP_BUDGETS[cls]}）${over ? '，超出声明的预算' : ''}；材质 ${mats.join('、')}${extra.length ? `——其中 ${extra.join('、')} 不在全城常用材质里（每个在港口首次用到时，全港每个渲染通道 +1 个绘制调用）` : ''}；粒子 ${rate}/秒；进灯池的光源 ${pooled}`,
    en: `${tris} triangles (declared ${declared}, ${cls} <= ${PROP_BUDGETS[cls]})${over ? ' OVER the declared budget' : ''}; materials ${mats.join(', ')}${extra.length ? ` — beyond the town's usual set: ${extra.join(', ')} (+1 draw call per pass port-wide each, the first time a port uses it)` : ''}; particles ${rate}/s; pooled lights ${pooled}`,
  });

  // 5 motion: amplitude honest (the kit moves no vertex farther than it), no ground penetration, loops close
  const mot: Msg[] = [];
  const motions = runs.flatMap((m) => m.report.motions);
  if ((kind === 'cell' || kind === 'rect') && def.animation.length)
    for (const m of runs) {
      const amp = Math.max(0, ...def.animation.map((a) => a.amplitude ?? 0));
      if (Number.isFinite(m.animMinY) && m.animMinY - amp < -0.05) mot.push(M(`${m.style}：会动的部件最低到 ${r2(m.animMinY - amp)}（钻到地下）`, `${m.style}: an animated part reaches ${r2(m.animMinY - amp)} (below the ground)`));
    }
  for (const a of def.animation) if (a.motion === 'flipbook' && !Number.isInteger(a.frames ?? 0)) mot.push(M(`${a.part}：帧数必须是整数（循环才能闭合）`, `${a.part}: frames must be whole (the loop must close)`));
  const list = def.animation.map((a) => `${a.part} ${a.motion}${a.amplitude !== undefined ? ` ${a.amplitude}` : ''}`);
  const radius = r2(Math.max(0, ...motions.filter((q) => q.motion === 'rotate').map((q) => q.reach)));
  steps.push({
    name: '5-motion',
    status: mot.length ? 'fail' : 'pass',
    detail: mot.length ? join2(mot, 'zh', '；') : def.animation.length ? `${list.join('、')}：位移由着色器限制在摆幅内（摆角 = 摆幅 / 半径；转动半径 ${radius}）；不钻地；周期闭合` : '没有动作',
    en: mot.length ? join2(mot, 'en', '; ') : def.animation.length ? `${list.join(', ')}: displacement capped at the amplitude by the shader (sway angle = amplitude / reach; rotate: radius ${radius}); no ground penetration; periodic (sin / whole turns / whole frames)` : 'no animation',
  });
  return steps;
}
