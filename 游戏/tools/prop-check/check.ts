// Acceptance check of one prop definition (prop-designer.md §3.7), node entry: `npm run prop:check`
// (cli.ts) and the MCP check_prop tool. Reads the definition file, the atlas PNG sizes and the port
// files from disk and runs the browser-safe core (./core.ts, which the workshop imports directly).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROPS_DIR, isValidContentId, revOf, syncNpcRegistry, syncPropRegistry } from '../contentFiles.ts';
import { PORTS_DIR } from '../portFiles.ts';
import { pngSize } from './atlases.ts';
import { GEOMETRY_STEPS, NOT_IMPLEMENTED, propCheckSteps, type PropCheckReport, type PropCheckStep } from './core.ts';

export * from './core.ts';

/** Atlases of parts: public/props/<atlas>.png */
export const ATLAS_DIR = fileURLToPath(new URL('../../public/props/', import.meta.url)).replace(/[\\/]$/, '');

export interface PropCheckOptions {
  propsDir?: string;
  portsDir?: string;
  atlasDir?: string;
}

/** Runs the checks of one definition file. */
export function checkProp(id: string, opts: PropCheckOptions = {}): PropCheckReport {
  const dir = opts.propsDir ?? (process.env.QIMINGXING_PROPS_DIR || PROPS_DIR);
  const file = join(dir, `${id}.json`);
  if (!isValidContentId(id) || !existsSync(file)) {
    const steps: PropCheckStep[] = [
      { name: '1-structure', status: 'fail', detail: `没有定义文件 ${file}`, en: `no definition file ${file}` },
      ...GEOMETRY_STEPS.map((name) => ({ name, status: 'fail' as const, detail: '未运行：没有定义', en: 'not run: no definition' })),
      ...NOT_IMPLEMENTED,
    ];
    return { id, rev: null, pass: false, steps };
  }
  const text = readFileSync(file, 'utf8');
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    const m = `invalid JSON: ${e instanceof Error ? e.message : String(e)}`;
    return { id, rev: revOf(text), pass: false, problems: [m], steps: [{ name: '1-structure', status: 'fail', detail: `JSON 读不出来：${m}`, en: m }, ...NOT_IMPLEMENTED] };
  }
  syncPropRegistry(dir);
  syncNpcRegistry(); // ports are peopled by definition-file archetypes too
  const atlasDir = opts.atlasDir ?? ATLAS_DIR;
  const portsDir = opts.portsDir ?? (process.env.QIMINGXING_PORTS_DIR || PORTS_DIR);
  const ports: { id: string; raw: unknown }[] = [];
  if (existsSync(portsDir))
    for (const f of readdirSync(portsDir).filter((x) => x.endsWith('.json') && !x.startsWith('.')).sort())
      try {
        ports.push({ id: f.slice(0, -5), raw: JSON.parse(readFileSync(join(portsDir, f), 'utf8')) });
      } catch {
        /* unreadable ports are port:check's business */
      }
  const r = propCheckSteps({ raw, text, fileId: id, atlasSize: (a) => pngSize(join(atlasDir, `${a}.png`)), ports });
  return { id, rev: revOf(text), pass: r.pass, steps: r.steps, ...(r.problems.length ? { problems: r.problems } : {}) };
}

/** Every definition file in the directory, sorted by id. */
export function listPropFiles(dir: string = process.env.QIMINGXING_PROPS_DIR || PROPS_DIR): string[] {
  return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json') && !f.startsWith('.')).map((f) => f.slice(0, -5)).sort() : [];
}

