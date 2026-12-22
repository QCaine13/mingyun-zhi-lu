// Pure, atomic edit operations on NPC archetype definitions (npc-designer.md §3.6), in the style
// of src/props/ops.ts: every step re-validated; the first failing op aborts the batch with its index.
import type { RoutineStep } from '../../port/layout.ts';
import { NpcDefError, ZONE_TOKEN, type NpcDef } from './types.ts';
import { validateNpcDef } from './validate.ts';

/** Fields updateNpcDef may patch (null clears notes). id / format are fixed; kind is fixed for core archetypes (validated). */
export const NPC_PATCH_FIELDS = ['label', 'kind', 'speed', 'pause', 'carries', 'height', 'notes'] as const;
export type NpcDefPatch = { [K in (typeof NPC_PATCH_FIELDS)[number]]?: NpcDef[K] | null };

export type NpcDefOp = { op: 'updateNpcDef'; patch: NpcDefPatch } | { op: 'setRoutine'; routine: RoutineStep[] };
export const NPC_DEF_OP_NAMES = ['updateNpcDef', 'setRoutine'] as const;

export class NpcDefOpError extends Error {
  readonly opIndex: number;
  readonly problems: string[];
  constructor(opIndex: number, problems: string[], opName?: string) {
    super(`op[${opIndex}]${opName ? ` (${opName})` : ''} failed:\n  - ${problems.join('\n  - ')}`);
    this.name = 'NpcDefOpError';
    this.opIndex = opIndex;
    this.problems = problems;
  }
}
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Applies ops in order. Immutable + atomic; throws NpcDefOpError (with opIndex) on the first failure. */
export function applyNpcDefOps(def: NpcDef, ops: readonly NpcDefOp[]): NpcDef {
  let d = def;
  ops.forEach((op, i) => {
    const name = isObj(op) && typeof op.op === 'string' ? op.op : undefined;
    try {
      const raw = clone(d) as unknown as Record<string, unknown>;
      if (!isObj(op)) throw new NpcDefError(['op must be an object']);
      if (op.op === 'updateNpcDef') {
        if (!isObj(op.patch)) throw new NpcDefError(['patch must be an object']);
        for (const [k, v] of Object.entries(op.patch)) {
          if (!(NPC_PATCH_FIELDS as readonly string[]).includes(k)) throw new NpcDefError([`"${k}" cannot be patched (fields: ${NPC_PATCH_FIELDS.join(', ')}; routine: use setRoutine; id: duplicate)`]);
          if (v === null) delete raw[k];
          else if (v !== undefined) raw[k] = clone(v);
        }
      } else if (op.op === 'setRoutine') raw.routine = clone(op.routine);
      else throw new NpcDefError([`unknown op "${String((op as { op?: unknown }).op)}" (ops: ${NPC_DEF_OP_NAMES.join(', ')})`]);
      d = validateNpcDef(raw);
    } catch (e) {
      if (e instanceof NpcDefError) throw new NpcDefOpError(i, e.problems, name);
      throw e;
    }
  });
  return d;
}

export const updateNpcDef = (d: NpcDef, patch: NpcDefPatch) => applyNpcDefOps(d, [{ op: 'updateNpcDef', patch }]);
export const setRoutine = (d: NpcDef, routine: RoutineStep[]) => applyNpcDefOps(d, [{ op: 'setRoutine', routine }]);

/**
 * A fresh, valid archetype: a copy of `fromTemplate` under the new id / label (kind and values
 * kept; notes replaced when given), or a skeleton (a person walking 1.3 u/s, wandering its zone).
 */
export function createNpcDef(o: { id: string; label: string; kind?: 'person' | 'animal'; fromTemplate?: NpcDef; notes?: string }): NpcDef {
  const base: Record<string, unknown> = o.fromTemplate
    ? { ...clone(o.fromTemplate), id: o.id, label: o.label }
    : { format: 1, id: o.id, label: o.label, kind: o.kind ?? 'person', speed: 1.3, pause: [2, 8], carries: [], height: o.kind === 'animal' ? [0.3, 0.9] : [1.5, 2.3], routine: [{ when: '*', do: 'wander', zone: ZONE_TOKEN }] };
  if (o.kind) base.kind = o.kind;
  if (o.notes !== undefined) base.notes = o.notes;
  else if (o.fromTemplate) delete base.notes;
  return validateNpcDef(base);
}

/** A copy of a definition under a new id (and label). */
export function duplicateNpcDef(d: NpcDef, id: string, label?: string): NpcDef {
  return validateNpcDef({ ...clone(d), id, label: label ?? d.label });
}
