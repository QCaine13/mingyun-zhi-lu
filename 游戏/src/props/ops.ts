// Pure, JSON-serialisable edit operations on prop definitions (prop-designer.md §3.5), in the
// style of src/port/ops.ts: immutable and atomic — every step is re-validated (so every
// intermediate definition is valid) and the first failing op aborts the whole batch with its index.
import { ids, PLACEMENT_KINDS, type PropCategory } from '../port/styles.ts';
import { propDefRaw } from './format.ts';
import { PropDefError, type PlacementDef, type PropAnimation, type PropDef, type PropPart, type StyleOverride } from './types.ts';
import { readyStyles, validatePropDef } from './validate.ts';

/** Top-level fields updatePropDef may patch (null clears an optional one). id / format / builder are fixed. */
export const DEF_PATCH_FIELDS = ['label', 'category', 'placement', 'traits', 'params', 'budget', 'showAt', 'sound', 'notes', 'styles'] as const;
export type PropDefPatch = { [K in (typeof DEF_PATCH_FIELDS)[number]]?: PropDef[K] | null };

export type PropDefOp =
  | { op: 'updatePropDef'; patch: PropDefPatch }
  /** insert a part (at `index`, default the end) */
  | { op: 'addPart'; part: PropPart; index?: number }
  /** change fields of a part; null clears an optional field; id / shape cannot change (remove + add) */
  | { op: 'updatePart'; id: string; patch: Record<string, unknown> }
  /** remove a part; fails while an animation or a style override still names it */
  | { op: 'removePart'; id: string }
  /** rename a part and every reference to it (animation targets, style tints / part overrides) */
  | { op: 'renamePart'; id: string; to: string }
  /** set (or with null remove) the motion of a part */
  | { op: 'setAnimation'; part: string; animation: Omit<PropAnimation, 'part'> | null }
  /** set (or with null remove) one style's override (from "styles": "any" the ready styles start as {}); style "any" with override null = "styles": "any" */
  | { op: 'setStyleOverride'; style: string; override: StyleOverride | null };
export type PropDefOpName = PropDefOp['op'];
export const PROP_DEF_OP_NAMES: readonly PropDefOpName[] = ['updatePropDef', 'addPart', 'updatePart', 'removePart', 'renamePart', 'setAnimation', 'setStyleOverride'];

export class PropDefOpError extends Error {
  readonly opIndex: number;
  readonly problems: string[];
  constructor(opIndex: number, problems: string[], opName?: string) {
    super(`op[${opIndex}]${opName ? ` (${opName})` : ''} failed:\n  - ${problems.join('\n  - ')}`);
    this.name = 'PropDefOpError';
    this.opIndex = opIndex;
    this.problems = problems;
  }
}
class Fail extends Error {
  readonly problems: string[];
  constructor(...problems: string[]) {
    super(problems.join('; '));
    this.problems = problems;
  }
}
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function partIndex(d: Record<string, unknown>, id: unknown): number {
  const parts = (d.parts ?? []) as PropPart[];
  const i = parts.findIndex((q) => q.id === id);
  if (i < 0) throw new Fail(`no part "${String(id)}" (parts: ${parts.map((q) => q.id).join(', ') || 'none'})`);
  return i;
}

function applyOne(def: PropDef, op: PropDefOp): Record<string, unknown> {
  if (!isObj(op)) throw new Fail('op must be an object');
  const d = clone(propDefRaw(def));
  switch (op.op) {
    case 'updatePropDef': {
      if (!isObj(op.patch)) throw new Fail('patch must be an object');
      for (const [k, v] of Object.entries(op.patch)) {
        if (!(DEF_PATCH_FIELDS as readonly string[]).includes(k)) throw new Fail(`"${k}" cannot be patched (fields: ${DEF_PATCH_FIELDS.join(', ')}; id, format and builder are fixed — duplicate the definition to rename it)`);
        if (v === null) delete d[k];
        else if (v !== undefined) d[k] = clone(v);
      }
      return d;
    }
    case 'addPart': {
      if (!isObj(op.part)) throw new Fail('part must be an object {id, shape, …}');
      const parts = ((d.parts ?? []) as unknown[]).slice();
      const at = op.index ?? parts.length;
      if (!Number.isInteger(at) || at < 0 || at > parts.length) throw new Fail(`index must be an integer 0..${parts.length}`);
      parts.splice(at, 0, clone(op.part));
      d.parts = parts;
      return d;
    }
    case 'updatePart': {
      const i = partIndex(d, op.id);
      if (!isObj(op.patch)) throw new Fail('patch must be an object');
      if ('id' in op.patch || 'shape' in op.patch) throw new Fail('a part id / shape cannot change: remove the part and add a new one');
      const parts = d.parts as Record<string, unknown>[];
      const next = { ...parts[i] };
      for (const [k, v] of Object.entries(op.patch)) {
        if (v === null) delete next[k];
        else if (v !== undefined) next[k] = clone(v);
      }
      parts[i] = next;
      return d;
    }
    case 'removePart': {
      const i = partIndex(d, op.id);
      const users: string[] = [];
      ((d.animation ?? []) as PropAnimation[]).forEach((a, k) => a.part === op.id && users.push(`animation[${k}]`));
      if (isObj(d.styles))
        for (const [st, o] of Object.entries(d.styles as Record<string, StyleOverride>)) if (o.tints?.[op.id] || o.parts?.[op.id]) users.push(`styles.${st}`);
      if (users.length) throw new Fail(`part "${op.id}" is still used by ${users.join(', ')}: remove those first (setAnimation null / setStyleOverride)`);
      (d.parts as unknown[]).splice(i, 1);
      return d;
    }
    case 'renamePart': {
      const i = partIndex(d, op.id);
      if (typeof op.to !== 'string' || !op.to) throw new Fail('to must be the new part id');
      if (op.to === op.id) throw new Fail('to equals the current id');
      if (((d.parts ?? []) as PropPart[]).some((q) => q.id === op.to)) throw new Fail(`a part "${op.to}" already exists`);
      (d.parts as PropPart[])[i] = { ...(d.parts as PropPart[])[i], id: op.to };
      for (const a of (d.animation ?? []) as PropAnimation[]) if (a.part === op.id) a.part = op.to;
      if (isObj(d.styles))
        for (const o of Object.values(d.styles as Record<string, StyleOverride>))
          for (const k of ['tints', 'parts'] as const) {
            const m = o[k] as Record<string, unknown> | undefined;
            if (m && op.id in m) {
              // keep the key order: the new key takes the old key's place
              o[k] = Object.fromEntries(Object.entries(m).map(([pk, v]) => [pk === op.id ? op.to : pk, v])) as never;
            }
          }
      return d;
    }
    case 'setAnimation': {
      partIndex(d, op.part);
      const list = ((d.animation ?? []) as PropAnimation[]).filter((a) => a.part !== op.part);
      if (op.animation !== null) {
        if (!isObj(op.animation)) throw new Fail('animation must be {motion, …} or null');
        list.push({ ...clone(op.animation), part: op.part } as PropAnimation);
      }
      d.animation = list;
      return d;
    }
    case 'setStyleOverride': {
      if (op.style === 'any') {
        if (op.override !== null) throw new Fail('style "any" takes override null (it sets "styles": "any")');
        d.styles = 'any';
        return d;
      }
      // from "any": every ready style starts as {} (the default look fits it), then this style changes
      const st = isObj(d.styles) ? { ...(d.styles as Record<string, unknown>) } : Object.fromEntries(readyStyles().map((r) => [r, {}]));
      if (op.override === null) delete st[op.style];
      else {
        if (!isObj(op.override)) throw new Fail('override must be an object ({} = the default look fits this style) or null');
        st[op.style] = clone(op.override);
      }
      d.styles = st;
      return d;
    }
    default:
      throw new Fail(`unknown op "${String((op as { op?: unknown }).op)}" (ops: ${PROP_DEF_OP_NAMES.join(', ')})`);
  }
}

/** Applies ops in order. Immutable + atomic; throws PropDefOpError (with opIndex) on the first failure. */
export function applyPropDefOps(def: PropDef, ops: readonly PropDefOp[]): PropDef {
  let d = def;
  ops.forEach((op, i) => {
    const name = isObj(op) && typeof op.op === 'string' ? op.op : undefined;
    try {
      const raw = applyOne(d, op);
      if (raw.id !== def.id) throw new Fail('the definition id cannot change');
      d = validatePropDef(raw);
    } catch (e) {
      if (e instanceof Fail || e instanceof PropDefError) throw new PropDefOpError(i, e.problems, name);
      throw e;
    }
  });
  return d;
}

/** Convenience single-op wrappers (each validated and atomic). */
export const updatePropDef = (d: PropDef, patch: PropDefPatch) => applyPropDefOps(d, [{ op: 'updatePropDef', patch }]);
export const addPart = (d: PropDef, part: PropPart, index?: number) => applyPropDefOps(d, [{ op: 'addPart', part, index }]);
export const updatePart = (d: PropDef, id: string, patch: Record<string, unknown>) => applyPropDefOps(d, [{ op: 'updatePart', id, patch }]);
export const removePart = (d: PropDef, id: string) => applyPropDefOps(d, [{ op: 'removePart', id }]);
export const renamePart = (d: PropDef, id: string, to: string) => applyPropDefOps(d, [{ op: 'renamePart', id, to }]);
export const setAnimation = (d: PropDef, part: string, animation: Omit<PropAnimation, 'part'> | null) => applyPropDefOps(d, [{ op: 'setAnimation', part, animation }]);
export const setStyleOverride = (d: PropDef, style: string, override: StyleOverride | null) => applyPropDefOps(d, [{ op: 'setStyleOverride', style, override }]);

export interface CreatePropDefOptions {
  id: string;
  label: string;
  category?: PropCategory;
  placement?: PlacementDef;
  /** start from this definition (parts, animation, styles, traits …) instead of the skeleton */
  fromTemplate?: PropDef;
  notes?: string;
}

/**
 * A fresh, valid definition. From a template: a copy with the new id / label (and category /
 * placement / notes when given; a code-core template becomes a parts definition with a placeholder
 * box, since code builders are not copyable). Without: a skeleton for the placement — one box part
 * sized to it, traits that fit it, "styles": "any", budget 12 triangles.
 */
export function createPropDef(o: CreatePropDefOptions): PropDef {
  const t = o.fromTemplate;
  if (t && t.builder === 'parts') {
    const raw = { ...clone(propDefRaw(t)), id: o.id, label: o.label } as Record<string, unknown>;
    if (o.category) raw.category = o.category;
    if (o.placement) raw.placement = clone(o.placement);
    if (o.notes !== undefined) raw.notes = o.notes;
    return validatePropDef(raw);
  }
  const placement: PlacementDef = o.placement ?? (t ? (t.placement as PlacementDef) : { kind: 'cell' });
  if (!(ids(PLACEMENT_KINDS) as string[]).includes(placement.kind)) throw new PropDefError([`placement.kind must be one of ${ids(PLACEMENT_KINDS).join('|')}`]);
  const kind = placement.kind;
  const anchored = kind === 'wall' || kind === 'roof' || kind === 'span';
  const size: [number, number, number] =
    kind === 'rect' ? [Math.max(0.5, placement.w - 0.2), 0.8, Math.max(0.5, placement.d - 0.2)] : kind === 'wall' ? [0.5, 0.5, 0.1] : kind === 'span' ? [0.3, 0.3, 0.3] : [0.6, 0.6, 0.6];
  const part: PropPart =
    kind === 'span'
      ? { id: 'rope', shape: 'catenary', material: 'timber', sag: 0.25, thickness: 0.04 }
      : { id: 'body', shape: 'box', material: 'timber', size, ...(kind === 'rect' ? { at: [placement.w / 2, 0, placement.d / 2] as [number, number, number] } : {}) };
  const raw: Record<string, unknown> = {
    format: 1,
    id: o.id,
    label: o.label,
    category: o.category ?? t?.category ?? 'clutter',
    placement: clone(placement),
    traits: kind === 'free-water' ? { surface: 'water', blocks: false, occluderHeight: null } : anchored ? { surface: 'land', blocks: false, occluderHeight: null } : { surface: 'land', blocks: true, occluderHeight: null },
    parts: [part],
    styles: 'any',
    budget: { triangles: 12 },
  };
  if (o.notes !== undefined) raw.notes = o.notes;
  return validatePropDef(raw);
}

/** A copy of a definition under a new id (and label). Code-core definitions cannot be duplicated (their builder belongs to one type). */
export function duplicatePropDef(d: PropDef, id: string, label?: string): PropDef {
  if (d.builder !== 'parts') throw new PropDefError([`${d.id} uses the code builder ${d.builder}, which belongs to that one type: start a new parts definition with create_prop_def (fromTemplate copies only parts definitions)`]);
  return validatePropDef({ ...clone(propDefRaw(d)), id, label: label ?? d.label });
}
