// NPC acceptance check, node entry (`npm run npc:check`, the MCP simulate_npcs tool, tests): the
// pure check of ./core.ts + the heatmap PNG writer (node:zlib, ./heatmap.ts) + the npc-def step
// (the archetype definition files: valid, every archetype the port uses registered, sprite sheets).
// The designer imports ./core.ts directly in the browser.
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { PortLayout } from '../../src/port/layout.ts';
import { npcArchetypeInfo } from '../../src/port/styles.ts';
import { parseNpcSheetName } from '../../src/spriteSheet.ts';
import { npcSyncProblems, syncNpcRegistry } from '../contentFiles.ts';
import { checkNpcs as coreCheck, type NpcCheckOptions, type NpcCheckReport as CoreReport, type NpcCheckStep } from './core.ts';
import { heatmapPng } from './heatmap.ts';

export * from './core.ts';

/** Where the crowd renderer looks for sheets (public/sprites/npc/<archetype>[-n].json). */
export const SHEETS_DIR = fileURLToPath(new URL('../../public/sprites/npc/', import.meta.url)).replace(/[\\/]$/, '');

export type NpcCheckReport = Omit<CoreReport, 'heatmap'> & { heatmap?: Buffer };

/** Archetypes a port's people use (fixed NPCs default to sailor). */
export function archetypesUsed(L: PortLayout): string[] {
  const out = new Set<string>();
  for (const n of L.npcs) out.add(n.archetype ?? 'sailor');
  for (const sp of L.population) for (const a of Array.isArray(sp.archetype) ? sp.archetype : [sp.archetype]) out.add(a);
  return [...out].sort();
}

/**
 * The npc-def step: the archetype files are valid (an invalid file fails: its archetype silently
 * falls back to the code values or disappears), every archetype the port uses is registered, and an
 * archetype without any sprite sheet is a NOTICE (it draws as the placeholder figure), never a failure.
 */
export function npcDefStep(L: PortLayout, sheetsDir: string = SHEETS_DIR, opts: { sync?: boolean } = {}): NpcCheckStep {
  if (opts.sync !== false) syncNpcRegistry();
  const bad = Object.entries(npcSyncProblems).map(([f, p]) => `${f}: ${p[0]}`);
  const used = archetypesUsed(L);
  const unknown = used.filter((a) => !npcArchetypeInfo(a));
  const sheets = existsSync(sheetsDir) ? readdirSync(sheetsDir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)) : [];
  const drawn = new Set(sheets.map((n) => parseNpcSheetName(n, used)?.archetype).filter((a): a is string => !!a));
  const placeholder = used.filter((a) => !drawn.has(a));
  const fail = bad.length > 0 || unknown.length > 0;
  const en = [
    bad.length ? `invalid archetype file(s): ${bad.join('; ')}` : 'archetype files valid',
    unknown.length ? `not registered: ${unknown.join(', ')}` : `${used.length} archetype(s) used, all registered`,
    placeholder.length ? `NOTICE: no sprite sheet for ${placeholder.join(', ')} — drawn as the placeholder figure (add public/sprites/npc/<id>.json + .png, npm run sprites:check)` : '',
  ].filter(Boolean);
  const zh = [
    bad.length ? `原型文件无效：${bad.join('；')}` : '原型文件都有效',
    unknown.length ? `未登记的原型：${unknown.join('、')}` : `用到 ${used.length} 种原型，都已登记`,
    placeholder.length ? `提示：${placeholder.join('、')} 还没有行走图，会画成占位小人（加 public/sprites/npc/<id>.json + .png，跑 npm run sprites:check）` : '',
  ].filter(Boolean);
  return { name: 'npc-def', status: fail ? 'fail' : 'pass', detail: zh.join('；'), en: en.join('; ') };
}

export function checkNpcs(id: string, L: PortLayout, opts: NpcCheckOptions & { sheetsDir?: string } = {}): NpcCheckReport {
  const def = npcDefStep(L, opts.sheetsDir);
  const r = coreCheck(id, L, { ...opts, heatmapWriter: (l, nav, heat) => heatmapPng(l, nav, heat) });
  r.steps.unshift(def);
  r.pass = r.pass && def.status === 'pass';
  return r as NpcCheckReport;
}
