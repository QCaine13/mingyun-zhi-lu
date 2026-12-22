// NPC archetype definition <-> file text: canonical, byte-stable house style (fixed key order; one
// routine step per line). format(parse(format(d))) === format(d).
import { NpcDefError, type NpcDef } from './types.ts';
import { validateNpcDef } from './validate.ts';

const KEY_ORDER = ['format', 'id', 'label', 'kind', 'speed', 'pause', 'carries', 'height', 'routine', 'notes'] as const;
const STEP_ORDER = ['when', 'do', 'target', 'then', 'zone', 'at', 'from', 'to', 'item', 'pause', 'path', 'facing'];

function inline(v: unknown): string {
  if (Array.isArray(v)) return v.length ? `[${v.map(inline).join(', ')}]` : '[]';
  if (v !== null && typeof v === 'object') {
    const e = Object.entries(v).filter(([, x]) => x !== undefined);
    return e.length ? `{ ${e.map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(', ')} }` : '{}';
  }
  return JSON.stringify(v);
}
const ordered = (o: Record<string, unknown>, order: readonly string[]) => Object.fromEntries(order.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

/** Stable, diff-friendly pretty JSON with a trailing newline. */
export function formatNpcDef(d: NpcDef): string {
  const raw = ordered({ ...d, routine: d.routine.map((s) => ordered({ ...s }, STEP_ORDER)) } as Record<string, unknown>, KEY_ORDER);
  const entries = Object.entries(raw);
  const lines: string[] = [];
  entries.forEach(([k, v], i) => {
    const comma = i < entries.length - 1 ? ',' : '';
    if (k === 'routine' && Array.isArray(v) && v.length) {
      lines.push(`  "routine": [`);
      v.forEach((s, j) => lines.push(`    ${inline(s)}${j < v.length - 1 ? ',' : ''}`));
      lines.push(`  ]${comma}`);
    } else lines.push(`  ${JSON.stringify(k)}: ${inline(v)}${comma}`);
  });
  return `{\n${lines.join('\n')}\n}\n`;
}

/** JSON.parse + validateNpcDef; JSON syntax errors are reported as an NpcDefError. */
export function parseNpcDef(text: string): NpcDef {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new NpcDefError([`invalid JSON: ${e instanceof Error ? e.message : String(e)}`]);
  }
  return validateNpcDef(raw);
}
