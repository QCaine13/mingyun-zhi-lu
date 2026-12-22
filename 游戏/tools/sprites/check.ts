// NPC sprite sheet acceptance: `npm run sprites:check` (and `--ci` inside `npm run verify`).
// Validates every sheet in public/sprites/npc the way the game reads it (src/render/crowdArt.ts):
// name = <archetype> or <archetype>-<n>, metadata (src/spriteSheet.ts normalizeSheetMeta), image
// size = cols x rows cells, hard alpha (no semi-transparent texels), feet of every frame on the
// declared baseline, figure height sane for the archetype. Prints one line per sheet (Chinese).
// Default (the admission gate, run by hand): checks every sheet in the folder and rewrites
// src/game/npcSheets.json (the index bundled into production builds) with the valid ones.
// --ci (inside `npm run verify`): checks ONLY the sheets listed in that index and writes nothing; a
// listed sheet that is missing or now fails is a failure; anything else in the folder (new, broken,
// half-written - the artist may be mid-delivery) is a one-line notice, never a failure.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkNpcDef } from '../../src/npc/defs/validate.ts';
import { npcDef, setNpcDefs } from '../../src/npc/defs/registry.ts';
import type { NpcDef } from '../../src/npc/defs/types.ts';
import { npcArchetypeInfo, npcArchetypes } from '../../src/port/styles.ts';
import { SheetMetaError, figureRange, measureSheetFrames, normalizeSheetMeta, parseNpcSheetName } from '../../src/spriteSheet.ts';
import { readPngRgba } from './png.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DIR = join(ROOT, 'public/sprites/npc');
const INDEX = join(ROOT, 'src/game/npcSheets.json');
const ci = process.argv.includes('--ci');

const NPCS = join(ROOT, 'src/content/npcs');

/**
 * Registers the archetype files of `dir` (default src/content/npcs) so a sheet named after a
 * file-only archetype is known, and every sheet is judged by its archetype file's `height`. Invalid
 * files are left out (npc:check reports them). Returns the ids registered.
 */
export function useNpcArchetypeFiles(dir: string = NPCS): string[] {
  const defs: NpcDef[] = [];
  for (const f of existsSync(dir) ? readdirSync(dir).filter((x) => x.endsWith('.json') && !x.startsWith('.')).sort() : []) {
    try {
      const r = checkNpcDef(JSON.parse(readFileSync(join(dir, f), 'utf8')));
      if (r.def && r.def.id === f.slice(0, -5)) defs.push(r.def);
    } catch {
      /* unreadable: npc:check's business */
    }
  }
  setNpcDefs(defs);
  return defs.map((d) => d.id);
}

/** Figure-height range of an archetype: its file's `height`, else the built-in table. */
export const sheetHeightRange = (archetype: string): readonly [number, number] => npcDef(archetype)?.height ?? figureRange(archetype);
const label = (archetype: string) => npcArchetypeInfo(archetype)?.label ?? archetype;
const FACING_CN: Record<number, string> = { 0: '朝下', 1: '朝左', 2: '朝右', 3: '朝上' };

export interface SheetReport {
  name: string;
  ok: boolean;
  line: string;
}

export function checkSheet(dir: string, name: string): SheetReport {
  const errs: string[] = [];
  const known = npcArchetypes().map((a) => a.id);
  const id = parseNpcSheetName(name, known);
  if (!id) return { name, ok: false, line: `✗ ${name}：文件名不对应任何已知人物/动物种类（应为「种类」或「种类-编号」，种类有：${known.join('、')}）` };
  const who = `${label(id.archetype)}${id.look > 1 ? `·第 ${id.look} 款` : ''}`;
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8')) as Record<string, unknown>;
  } catch (e) {
    return { name, ok: false, line: `✗ ${name}（${who}）：JSON 读不出来（${e instanceof Error ? e.message : String(e)}）` };
  }
  let meta;
  try {
    meta = normalizeSheetMeta(raw, { frameW: 64, frameH: 76, cols: 9, rows: 4, texelsPerUnit: 32, fps: 10 });
  } catch (e) {
    return { name, ok: false, line: `✗ ${name}（${who}）：元数据有误：${e instanceof SheetMetaError ? e.problems.join('；') : String(e)}` };
  }
  const imgName = typeof raw.image === 'string' ? raw.image : `${name}.png`;
  const imgPath = join(dir, imgName);
  if (!existsSync(imgPath)) return { name, ok: false, line: `✗ ${name}（${who}）：找不到图片 ${imgName}` };
  let img;
  try {
    img = readPngRgba(readFileSync(imgPath));
  } catch (e) {
    return { name, ok: false, line: `✗ ${name}（${who}）：图片读不出来（${e instanceof Error ? e.message : String(e)}）` };
  }
  const W = meta.cols * meta.frameW;
  const H = meta.rows * meta.frameH;
  if (img.w !== W || img.h !== H) errs.push(`图片尺寸 ${img.w}×${img.h}，元数据要求 ${W}×${H}（${meta.cols} 列 × ${meta.rows} 行，每格 ${meta.frameW}×${meta.frameH}）`);
  let height = 0;
  if (!errs.length) {
    const frames = measureSheetFrames(img.px, img.w, meta);
    const semi = frames.reduce((s, f) => s + f.semi, 0);
    if (semi) errs.push(`有 ${semi} 个半透明像素（只允许全透明或全不透明）`);
    const empty = frames.filter((f) => f.opaque === 0);
    if (empty.length) errs.push(`空帧：${empty.map((f) => `${FACING_CN[f.row] ?? `第${f.row}行`}第${f.col}列`).join('、')}`);
    const off = frames.filter((f) => f.opaque > 0 && f.sole !== meta.baseline);
    if (off.length) errs.push(`脚底不在基线 ${meta.baseline} 上：${off.slice(0, 6).map((f) => `${FACING_CN[f.row] ?? `第${f.row}行`}第${f.col}列（${f.sole}）`).join('、')}${off.length > 6 ? ` 等 ${off.length} 帧` : ''}`);
    const idle = new Set(Object.values(meta.idle));
    height = Math.max(0, ...frames.filter((f) => idle.has(f.col)).map((f) => f.height));
    const units = height / meta.texelsPerUnit;
    const [lo, hi] = sheetHeightRange(id.archetype);
    if (units < lo || units > hi) errs.push(`身高 ${units.toFixed(2)} 单位（${height} 像素），${label(id.archetype)}应在 ${lo}–${hi} 单位（${Math.round(lo * meta.texelsPerUnit)}–${Math.round(hi * meta.texelsPerUnit)} 像素）`);
  }
  if (errs.length) return { name, ok: false, line: `✗ ${name}（${who}）：${errs.join('；')}` };
  return {
    name,
    ok: true,
    line: `✓ ${name}（${who}）：每格 ${meta.frameW}×${meta.frameH}，${meta.cols} 列 × ${meta.rows} 行，身高 ${(height / meta.texelsPerUnit).toFixed(2)} 单位（${height} 像素），脚底都在基线 ${meta.baseline} 上`,
  };
}

/** --ci: check the indexed sheets only; unindexed files are notices. */
export function checkIndexed(dir: string, indexed: readonly string[]): { reports: SheetReport[]; notices: string[] } {
  const files = existsSync(dir) ? readdirSync(dir) : [];
  const reports = indexed.map((n) => (existsSync(join(dir, `${n}.json`)) ? checkSheet(dir, n) : { name: n, ok: false, line: `✗ ${n}：打包索引里有，但文件夹里找不到 ${n}.json` }));
  const notices = files
    .filter((f) => f.endsWith('.json') && !indexed.includes(f.slice(0, -5)))
    .map((f) => `· ${f.slice(0, -5)}：不在打包索引里（可能正在交付），本次不检查；验收请运行 npm run sprites:check`);
  return { reports, notices };
}

export function checkFolder(dir: string): { reports: SheetReport[]; orphans: string[] } {
  const files = existsSync(dir) ? readdirSync(dir) : [];
  const names = files.filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
  const reports = names.map((n) => checkSheet(dir, n));
  const used = new Set(names.map((n) => `${n}.png`));
  for (const n of names) {
    try {
      const raw = JSON.parse(readFileSync(join(dir, `${n}.json`), 'utf8')) as { image?: unknown };
      if (typeof raw.image === 'string') used.add(raw.image);
    } catch {
      /* reported above */
    }
  }
  const orphans = files.filter((f) => f.endsWith('.png') && !used.has(f));
  return { reports, orphans };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  useNpcArchetypeFiles();
  const current = existsSync(INDEX) ? readFileSync(INDEX, 'utf8') : '';
  if (ci) {
    let indexed: string[] = [];
    try {
      indexed = (JSON.parse(current) as { sheets: string[] }).sheets;
    } catch {
      console.log('✗ 打包索引 src/game/npcSheets.json 读不出来：请运行 npm run sprites:check');
      process.exitCode = 1;
    }
    const { reports, notices } = checkIndexed(DIR, indexed);
    console.log(`精灵图检查（只查打包索引里的 ${indexed.length} 张）：${DIR}`);
    for (const r of reports) console.log(r.line);
    for (const n of notices) console.log(n);
    const bad = reports.filter((r) => !r.ok).length;
    console.log(`合计：${reports.length - bad} 张合格${bad ? `，${bad} 张有问题（索引里的图坏了或不见了）` : ''}`);
    if (bad) process.exitCode = 1;
  } else {
    const { reports, orphans } = checkFolder(DIR);
    console.log(`人物/动物精灵图检查：${DIR}`);
    if (!reports.length) console.log('（文件夹里还没有精灵图；所有种类都用占位小人）');
    for (const r of reports) console.log(r.line);
    for (const o of orphans) console.log(`⚠ ${o}：只有图片，没有同名 .json，游戏不会使用`);
    const good = reports.filter((r) => r.ok).map((r) => r.name);
    const bad = reports.length - good.length;
    const index = `${JSON.stringify({ sheets: good }, null, 2)}\n`;
    if (current !== index) {
      writeFileSync(INDEX, index);
      console.log(`已更新打包索引 src/game/npcSheets.json（${good.length} 张）`);
    }
    console.log(`合计：${good.length} 张合格${bad ? `，${bad} 张有问题（有问题的不会被游戏使用，对应种类继续用占位小人或该种类的其他款式）` : ''}`);
    if (bad) process.exitCode = 1;
  }
}
