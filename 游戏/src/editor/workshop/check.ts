// The workshop's 检查: `npm run prop:check`'s own steps (tools/prop-check/core.ts, the browser-safe
// core: structure, notices, regions, atlas files, ports using the type, geometry 2-5 with the game's
// part builder) run in the browser on the definition being edited, saved or not. This module only
// supplies what the node entry reads from disk: the atlas PNG sizes (loaded over HTTP) and the port
// files (the caller's PortSource). Step details are Chinese (`detail`; `en` holds the English).
import type { PropDef } from '../../props/types';
import { propDefRaw } from '../../props/format';
import { readyStyles } from '../../props/validate';
import { PROP_BUDGETS } from '../../props/types';
import { propCheckSteps, type PropCheckStep, type Status } from '../../../tools/prop-check/core.ts';
import { measure } from '../../../tools/prop-check/geometry.ts';

export type StepStatus = Status;
export type CheckStep = PropCheckStep;
export interface CheckReport {
  pass: boolean;
  steps: CheckStep[];
  problems: string[];
  ms: number;
}

const pngSizes: Record<string, { w: number; h: number } | null> = {};
/** Size of public/props/<atlas>.png (null = missing), loaded once per atlas. */
async function atlasPng(atlas: string): Promise<{ w: number; h: number } | null> {
  if (atlas in pngSizes) return pngSizes[atlas];
  const size = await new Promise<{ w: number; h: number } | null>((ok) => {
    const img = new Image();
    img.onload = () => ok({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => ok(null);
    img.src = `/props/${atlas}.png?v=${Date.now()}`;
  });
  pngSizes[atlas] = size;
  return size;
}

/** Raw port files (validated with the current registry). */
export type PortSource = () => Promise<{ id: string; raw: unknown }[]>;

/** The full check of one definition (the draft must be registered first so ports validate against it). */
export async function checkDefinition(def: PropDef, ports: PortSource): Promise<CheckReport> {
  const t0 = performance.now();
  const atlases = [...new Set([...def.parts.map((q) => q.atlas), ...(def.styles === 'any' ? [] : Object.values(def.styles).flatMap((o) => Object.values(o.parts ?? {}).map((q) => q.atlas)))].filter((a): a is string => !!a))];
  await Promise.all(atlases.map(atlasPng));
  const r = propCheckSteps({ raw: propDefRaw(def), atlasSize: (a) => pngSizes[a] ?? null, ports: await ports() });
  return { pass: r.pass, steps: r.steps, problems: r.problems, ms: performance.now() - t0 };
}

/** Triangles and built top height per ready style (null for code builders). */
export async function measureDef(def: PropDef): Promise<{ triangles: number; top: number; byStyle: Record<string, number> } | null> {
  if (def.builder !== 'parts') return null;
  const runs = readyStyles().map((s) => measure(def, s));
  const tops = runs.map((m) => (Number.isFinite(m.max[1]) ? m.max[1] : 0));
  return { triangles: Math.max(...runs.map((m) => m.triangles)), top: Math.max(...tops), byStyle: Object.fromEntries(runs.map((m) => [m.style, m.triangles])) };
}

export const budgetClass = (t: number): string => (t <= PROP_BUDGETS.small ? '小件' : t <= PROP_BUDGETS.medium ? '中件' : '大件');
