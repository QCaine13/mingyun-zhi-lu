// The designer's prop palette and parameter rows, generated from the merged prop registry (code
// core + definition files): nothing here names a prop type. Pure: no DOM / three.js; node-tested.
import { PLACEMENT_KINDS, PROP_CATEGORIES, propInfo, propTypes, type PropParamSpec, type PropTypeInfo } from '../port/styles.ts';
import { AWNINGS, BOAT_KINDS, NPC_PALETTES, SAIL_STATES, TREE_VARIANTS } from '../port/styles.ts';
import { propDef } from '../props/registry.ts';

export interface PaletteEntry {
  id: string;
  label: string;
  placement: PropTypeInfo['placement'];
  /** short zh name of the placement kind */
  how: string;
  rotatable: boolean;
  /** rect: w x d at rot 0 */
  size?: readonly [number, number];
  /** absent in the port's style (the definition says so) */
  absent: boolean;
  /** hover text: label, placement, notes of the definition */
  tip: string;
}

export interface PaletteGroup {
  id: string;
  label: string;
  glyph: string;
  items: PaletteEntry[];
}

/** One-character badge per placement kind (palette icons). */
export const PLACEMENT_BADGE: Record<string, string> = { cell: '格', rect: '▦', 'free-water': '水', wall: '墙', roof: '顶', span: '绳' };
/** Hue per category (palette icons). */
export const CATEGORY_HUE: Record<string, number> = { motion: 200, light: 42, sound: 280, clutter: 28, harbor: 190, structure: 0, civic: 160, nature: 110 };

const placementLabel = (k: string) => PLACEMENT_KINDS.find((p) => p.id === k)?.label ?? k;

/** Every prop type of the registry grouped by category (registry order inside a group). `style` marks types absent there. */
export function propPalette(style: string, filter = ''): PaletteGroup[] {
  const q = filter.trim().toLowerCase();
  const groups = new Map<string, PaletteGroup>();
  for (const c of PROP_CATEGORIES) groups.set(c.id, { id: c.id, label: c.label, glyph: c.glyph, items: [] });
  for (const t of propTypes()) {
    if (q && !t.id.toLowerCase().includes(q) && !t.label.includes(filter.trim())) continue;
    const absentIn = (t as PropTypeInfo & { absentIn?: readonly string[] }).absentIn ?? [];
    const def = propDef(t.id);
    const how = placementLabel(t.placement);
    const extra = t.placement === 'rect' && t.size ? ` ${t.size[0]}×${t.size[1]} 格` : t.placement === 'span' && t.spanLength ? ` ${t.spanLength[0]}–${t.spanLength[1]} 格长` : '';
    const g = groups.get(t.category) ?? groups.set(t.category, { id: t.category, label: t.category, glyph: '?', items: [] }).get(t.category)!;
    g.items.push({
      id: t.id,
      label: t.label,
      placement: t.placement,
      how,
      rotatable: t.rotatable,
      size: t.size,
      absent: absentIn.includes(style),
      tip: `${t.label}（${t.id}）· ${how}${extra}${t.rotatable ? ' · 可旋转（R）' : ''}${def?.notes ? `\n${def.notes}` : ''}`,
    });
  }
  return [...groups.values()].filter((g) => g.items.length);
}

/** Known labels for enum values of the code-core parameters (by parameter id, when the values match). */
const ENUM_LABELS: Record<string, readonly { id: string | number; label: string }[]> = {
  variant: TREE_VARIANTS,
  awning: AWNINGS,
  kind: BOAT_KINDS,
  sails: SAIL_STATES,
  palette: NPC_PALETTES,
  heading: [
    { id: 'x', label: '东西' },
    { id: 'z', label: '南北' },
  ],
};

/** Options of an enum parameter: registry labels where known, else the value itself. */
export function enumOptions(spec: PropParamSpec): { value: string | number; label: string }[] {
  const known = ENUM_LABELS[spec.id];
  return (spec.values ?? []).map((v, i) => ({ value: v, label: spec.valueLabels?.[i] ?? known?.find((k) => k.id === v)?.label ?? String(v) }));
}

/** Default value of a parameter given the other values (defaultBy, e.g. a boat's length by its kind). */
export function paramDefault(spec: PropParamSpec, values: Record<string, unknown>): string | number {
  if (spec.defaultBy) {
    const by = values[spec.defaultBy.param];
    const v = by !== undefined ? spec.defaultBy.values[String(by)] : undefined;
    if (v !== undefined) return v;
  }
  return spec.default;
}

/** Full parameter values of a type: given values, else defaults (in declaration order). */
export function paramValues(type: string, given: Record<string, unknown> = {}): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  const specs = propInfo(type).params;
  // first the parameters others default by
  for (const s of specs) if (!s.defaultBy) out[s.id] = (given[s.id] as string | number | undefined) ?? s.default;
  for (const s of specs) if (s.defaultBy) out[s.id] = (given[s.id] as string | number | undefined) ?? paramDefault(s, out);
  return out;
}

/**
 * Patch for changing one parameter of a placed prop: parameters whose default depends on it are
 * cleared (null) so they take the new default (a new boat kind takes its own hull size).
 */
export function paramPatch(type: string, id: string, value: string | number): Record<string, unknown> {
  const patch: Record<string, unknown> = { [id]: value };
  for (const s of propInfo(type).params) if (s.defaultBy?.param === id) patch[s.id] = null;
  return patch;
}

/** Clamp / coerce a typed value for a numeric parameter. */
export function coerceParam(spec: PropParamSpec, v: number): number {
  let x = spec.type === 'int' ? Math.round(v) : v;
  if (spec.min !== undefined) x = Math.max(spec.min, x);
  if (spec.max !== undefined) x = Math.min(spec.max, x);
  return x;
}

/** The text-friendly zh name of a placement kind. */
export const howPlaced = (type: string): string => placementLabel(propInfo(type).placement);
