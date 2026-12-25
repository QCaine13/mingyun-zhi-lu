// Prop definition <-> file text. formatPropDef() prints the canonical, byte-stable house style
// (fixed key order; one parameter / part / animation / style entry per line); parsePropDef() is
// the inverse (JSON.parse + validatePropDef). format(parse(format(d))) === format(d).
import { PropDefError, type PropDef } from './types.ts';
import { validatePropDef } from './validate.ts';

/** Canonical key order of a definition file. */
const KEY_ORDER = ['format', 'id', 'label', 'category', 'builder', 'placement', 'traits', 'params', 'parts', 'animation', 'styles', 'budget', 'showAt', 'glyph', 'sound', 'notes'] as const;
const PART_ORDER = ['id', 'shape', 'material', 'atlas', 'at', 'yaw', 'pitch', 'roll', 'tint', 'size', 'radius', 'topRadius', 'height', 'segments', 'capMaterial', 'normal', 'sag', 'thickness', 'spacing', 'seedVariants', 'count', 'emitter', 'rate', 'color', 'intensity', 'pool'];
const ANIM_ORDER = ['part', 'motion', 'amplitude', 'frequency', 'pivot', 'axis', 'followsWind', 'frames', 'fps'];
const PARAM_ORDER = ['id', 'label', 'type', 'min', 'max', 'values', 'valueLabels', 'default', 'defaultBy', 'write'];

const ordered = (o: Record<string, unknown>, order: readonly string[]): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const k of order) if (o[k] !== undefined) out[k] = o[k];
  for (const k of Object.keys(o).sort()) if (!(k in out) && o[k] !== undefined) out[k] = o[k];
  return out;
};

/** Single-line JSON in the house style: `{ "a": 1, "b": [1, 2] }`. */
function inline(v: unknown): string {
  if (Array.isArray(v)) return v.length ? `[${v.map(inline).join(', ')}]` : '[]';
  if (v !== null && typeof v === 'object') {
    const e = Object.entries(v).filter(([, x]) => x !== undefined);
    return e.length ? `{ ${e.map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(', ')} }` : '{}';
  }
  return JSON.stringify(v);
}

/** The file shape of a (validated) definition in canonical key order; empty params / parts / animation are omitted. */
export function propDefRaw(d: PropDef): Record<string, unknown> {
  const o: Record<string, unknown> = { ...d };
  if (d.builder === 'parts') delete o.builder;
  if (!d.params.length) delete o.params;
  if (!d.parts.length) delete o.parts;
  if (!d.animation.length) delete o.animation;
  o.params = d.params.length ? d.params.map((s) => ordered({ ...s }, PARAM_ORDER)) : undefined;
  o.parts = d.parts.length ? d.parts.map((q) => ordered({ ...q }, PART_ORDER)) : undefined;
  o.animation = d.animation.length ? d.animation.map((a) => ordered({ ...a }, ANIM_ORDER)) : undefined;
  if (d.styles !== 'any') {
    const st: Record<string, unknown> = {};
    for (const k of Object.keys(d.styles)) {
      const so = d.styles[k];
      st[k] = ordered({ ...so, parts: so.parts ? Object.fromEntries(Object.entries(so.parts).map(([pid, pp]) => [pid, ordered({ ...pp }, PART_ORDER)])) : undefined }, ['tints', 'parts', 'occluderHeight', 'absent']);
    }
    o.styles = st;
  }
  return ordered(o, KEY_ORDER);
}

/** Stable, diff-friendly pretty JSON with a trailing newline. */
export function formatPropDef(d: PropDef): string {
  const raw = propDefRaw(d);
  const lines: string[] = [];
  const entries = Object.entries(raw).filter(([, v]) => v !== undefined);
  entries.forEach(([k, v], i) => {
    const comma = i < entries.length - 1 ? ',' : '';
    const head = `  ${JSON.stringify(k)}: `;
    if (Array.isArray(v) && v.length && (k === 'params' || k === 'parts' || k === 'animation')) {
      lines.push(`${head}[`);
      v.forEach((item, j) => lines.push(`    ${inline(item)}${j < v.length - 1 ? ',' : ''}`));
      lines.push(`  ]${comma}`);
    } else if (k === 'styles' && v !== null && typeof v === 'object' && Object.keys(v).length) {
      const se = Object.entries(v as Record<string, unknown>);
      lines.push(`${head}{`);
      se.forEach(([sk, sv], j) => lines.push(`    ${JSON.stringify(sk)}: ${inline(sv)}${j < se.length - 1 ? ',' : ''}`));
      lines.push(`  }${comma}`);
    } else lines.push(`${head}${inline(v)}${comma}`);
  });
  return `{\n${lines.join('\n')}\n}\n`;
}

/** JSON.parse + validatePropDef; JSON syntax errors are reported as a PropDefError. */
export function parsePropDef(text: string): PropDef {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new PropDefError([`invalid JSON: ${e instanceof Error ? e.message : String(e)}`]);
  }
  return validatePropDef(raw);
}
