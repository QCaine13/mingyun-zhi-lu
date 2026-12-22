// Sheet status for the archetype workshop: the rules of `npm run sprites:check`
// (tools/sprites/check.ts checkSheet), run in the browser on the files the dev server serves from
// public/sprites/npc. The checks themselves are the shared pure ones in src/spriteSheet.ts
// (normalizeSheetMeta, measureSheetFrames, parseNpcSheetName); only reading the PNG differs (a
// canvas here, a PNG decoder in node). Messages are the same Chinese lines the tool prints.
import { npcDef } from '../../npc/defs/registry';
import { npcArchetypeInfo, npcArchetypes } from '../../port/styles';
import { SheetMetaError, figureRange, measureSheetFrames, normalizeSheetMeta, parseNpcSheetName } from '../../spriteSheet';

export interface SheetStatus {
  name: string;
  look: number;
  ok: boolean;
  /** what passed (ok) or every problem (not ok), Chinese */
  lines: string[];
  /** what to tell the artist (not ok) */
  advice: string[];
}

const FACING_CN: Record<number, string> = { 0: '朝下', 1: '朝左', 2: '朝右', 3: '朝上' };

/** Names of the sheets in public/sprites/npc (dev server listing). */
export async function sheetNames(): Promise<string[]> {
  const r = await fetch('/__sprites/npc', { cache: 'no-store' });
  if (!r.ok) throw new Error(`读取人物图列表失败（HTTP ${r.status}）`);
  return ((await r.json()) as { sheets: string[] }).sheets;
}

async function pixels(url: string): Promise<{ w: number; h: number; px: Uint8ClampedArray } | null> {
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch {
    return null;
  }
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0);
  return { w: c.width, h: c.height, px: g.getImageData(0, 0, c.width, c.height).data };
}

/** The sheets of one archetype with their status. */
export async function checkArchetypeSheets(archetype: string): Promise<SheetStatus[]> {
  const known = npcArchetypes().map((a) => a.id);
  const names = (await sheetNames()).filter((n) => parseNpcSheetName(n, known)?.archetype === archetype);
  const out: SheetStatus[] = [];
  for (const name of names.sort()) out.push(await checkOne(name, known));
  return out.sort((a, b) => a.look - b.look);
}

async function checkOne(name: string, known: string[]): Promise<SheetStatus> {
  const id = parseNpcSheetName(name, known)!;
  const label = npcArchetypeInfo(id.archetype)?.label ?? id.archetype;
  const errs: string[] = [];
  const advice: string[] = [];
  let raw: Record<string, unknown>;
  try {
    raw = (await (await fetch(`/sprites/npc/${name}.json`, { cache: 'no-store' })).json()) as Record<string, unknown>;
  } catch (e) {
    return { name, look: id.look, ok: false, lines: [`JSON 读不出来（${e instanceof Error ? e.message : String(e)}）`], advice: ['请美术重新导出这张图的 JSON'] };
  }
  let meta;
  try {
    meta = normalizeSheetMeta(raw, { frameW: 64, frameH: 76, cols: 9, rows: 4, texelsPerUnit: 32, fps: 10 });
  } catch (e) {
    return { name, look: id.look, ok: false, lines: [`元数据有误：${e instanceof SheetMetaError ? e.problems.join('；') : String(e)}`], advice: ['JSON 的字段要按工具 convert_sheet.py 的格式写'] };
  }
  const imgName = typeof raw.image === 'string' ? raw.image : `${name}.png`;
  const img = await pixels(`/sprites/npc/${imgName}?v=${Date.now()}`);
  if (!img) return { name, look: id.look, ok: false, lines: [`找不到图片 ${imgName}`], advice: [`把图片放到 public/sprites/npc/${imgName}`] };
  const W = meta.cols * meta.frameW;
  const H = meta.rows * meta.frameH;
  if (img.w !== W || img.h !== H) {
    errs.push(`图片尺寸 ${img.w}×${img.h}，元数据要求 ${W}×${H}（${meta.cols} 列 × ${meta.rows} 行，每格 ${meta.frameW}×${meta.frameH}）`);
    advice.push('图片大小要正好是 列数×格宽、行数×格高');
  }
  let height = 0;
  if (!errs.length) {
    const frames = measureSheetFrames(img.px, img.w, meta);
    const semi = frames.reduce((s, f) => s + f.semi, 0);
    if (semi) (errs.push(`有 ${semi} 个半透明像素（只允许全透明或全不透明）`), advice.push('导出时关掉抗锯齿 / 羽化，边缘只能是全透明或全不透明'));
    const empty = frames.filter((f) => f.opaque === 0);
    if (empty.length) (errs.push(`空帧：${empty.map((f) => `${FACING_CN[f.row] ?? `第${f.row}行`}第${f.col}列`).join('、')}`), advice.push('每一格都要画上人物'));
    const off = frames.filter((f) => f.opaque > 0 && f.sole !== meta.baseline);
    if (off.length) (errs.push(`脚底不在基线 ${meta.baseline} 上：${off.slice(0, 6).map((f) => `${FACING_CN[f.row] ?? `第${f.row}行`}第${f.col}列（${f.sole}）`).join('、')}${off.length > 6 ? ` 等 ${off.length} 帧` : ''}`), advice.push(`每一帧的脚底都要踩在离格子底边 ${meta.baseline} 像素的那一行上`));
    const idle = new Set(Object.values(meta.idle));
    height = Math.max(0, ...frames.filter((f) => idle.has(f.col)).map((f) => f.height));
    const units = height / meta.texelsPerUnit;
    const [lo, hi] = npcDef(id.archetype)?.height ?? figureRange(id.archetype);
    if (units < lo || units > hi) (errs.push(`身高 ${units.toFixed(2)} 单位（${height} 像素），${label}应在 ${lo}–${hi} 单位（${Math.round(lo * meta.texelsPerUnit)}–${Math.round(hi * meta.texelsPerUnit)} 像素）`), advice.push(`站立帧的人物高度要在 ${Math.round(lo * meta.texelsPerUnit)}–${Math.round(hi * meta.texelsPerUnit)} 像素之间（或者改原型的「身高范围」）`));
  }
  if (errs.length) return { name, look: id.look, ok: false, lines: errs, advice };
  return {
    name,
    look: id.look,
    ok: true,
    lines: [`每格 ${meta.frameW}×${meta.frameH}，${meta.cols} 列 × ${meta.rows} 行`, `身高 ${(height / meta.texelsPerUnit).toFixed(2)} 单位（${height} 像素）`, `脚底都在基线 ${meta.baseline} 上`, meta.stride ? '按步幅走：脚步跟着速度，不会滑步' : '按帧率走：速度改了脚步不跟，会滑步（请美术在 JSON 里加 stride）'],
    advice: [],
  };
}
