// Validation of NPC archetype definition files: everything checkable without a port. Every
// problem names its field. Pure.
import { REF_ID_RE, checkRoutine } from '../../port/layout.ts';
import { CARRY_ITEMS, NPC_ARCHETYPES, PERIODS, ids } from '../../port/styles.ts';
import { CORE_ARCHETYPE_SIM, coreDefaultRoutine } from '../archetypes.ts';
import { NPC_DEF_FORMAT, NPC_DEF_LIMITS, NpcDefError, ZONE_TOKEN, type NpcDef } from './types.ts';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const KEYS = ['format', 'id', 'label', 'kind', 'speed', 'pause', 'routine', 'carries', 'height', 'notes'];

/** Validates raw JSON; returns the normalised definition or every problem. */
export function checkNpcDef(raw: unknown): { def?: NpcDef; problems: string[] } {
  const p: string[] = [];
  if (!isObj(raw)) return { problems: ['definition must be a JSON object'] };
  for (const k of Object.keys(raw)) if (!KEYS.includes(k)) p.push(`"${k}" is not a field of an archetype definition (fields: ${KEYS.join(', ')})`);
  if (raw.format !== NPC_DEF_FORMAT) p.push(`format must be ${NPC_DEF_FORMAT}`);
  const id = typeof raw.id === 'string' && REF_ID_RE.test(raw.id) ? raw.id : (p.push(`id must match ${REF_ID_RE.source} (lowercase a-z, 0-9, "-")`), 'invalid');
  const label = typeof raw.label === 'string' && raw.label.trim() ? raw.label : (p.push('label must be a non-empty string (the zh display name)'), id);
  const kind = raw.kind === 'person' || raw.kind === 'animal' ? raw.kind : (p.push('kind must be one of person|animal'), 'person');
  const num = (k: string, lim: { min: number; max: number }): number => {
    const v = raw[k];
    if (typeof v !== 'number' || !Number.isFinite(v)) return p.push(`${k} must be a number ${lim.min}..${lim.max}`), lim.min;
    if (v < lim.min || v > lim.max) p.push(`${k} ${v} is out of range ${lim.min}..${lim.max}`);
    return v;
  };
  const pair = (k: string, lim: { min: number; max: number }): [number, number] => {
    const v = raw[k];
    if (!Array.isArray(v) || v.length !== 2 || !v.every((n) => typeof n === 'number' && Number.isFinite(n))) return p.push(`${k} must be [min, max] numbers ${lim.min}..${lim.max}`), [lim.min, lim.min];
    if (v.some((n) => n < lim.min || n > lim.max)) p.push(`${k} ${JSON.stringify(v)} is out of range ${lim.min}..${lim.max}`);
    if (v[0] > v[1]) p.push(`${k} must be [min, max] with min <= max`);
    return [v[0], v[1]];
  };
  const speed = num('speed', NPC_DEF_LIMITS.speed);
  const pause = pair('pause', NPC_DEF_LIMITS.pause);
  const height = pair('height', NPC_DEF_LIMITS.height);
  // carries
  const carries: string[] = [];
  if (!Array.isArray(raw.carries)) p.push(`carries must be a list of ${ids(CARRY_ITEMS).join('|')} ([] = carries nothing)`);
  else
    raw.carries.forEach((c, i) => {
      if (!(ids(CARRY_ITEMS) as unknown[]).includes(c)) p.push(`carries[${i}] must be one of ${ids(CARRY_ITEMS).join('|')}`);
      else if (carries.includes(c as string)) p.push(`carries lists "${String(c)}" twice`);
      else carries.push(c as string);
    });
  if (kind === 'animal' && carries.length) p.push('an animal carries nothing: carries must be []');
  // default routine
  const r = checkRoutine(raw.routine, 'routine');
  p.push(...r.problems);
  for (const ref of r.refs) {
    if (ref.kind === 'zone' && ref.ref !== ZONE_TOKEN) p.push(`${ref.where}: a default routine knows no port: zones are "${ZONE_TOKEN}" (the spawner's zone), not "${ref.ref}"`);
    if (ref.kind !== 'zone') p.push(`${ref.where}: a default routine knows no port: ${ref.kind}:${ref.ref} names a port's ${ref.kind} (use zone:${ZONE_TOKEN} or edge:<side>)`);
  }
  const steps = r.steps ?? [];
  if (r.steps) {
    const covered = new Set(steps.map((s) => s.when));
    if (!covered.has('*') && ids(PERIODS).some((x) => !covered.has(x))) p.push(`routine must cover every period: give a "*" step or one for each of ${ids(PERIODS).join(', ')}`);
    steps.forEach((s, i) => {
      if (s.do === 'carry' && s.item !== undefined && !carries.includes(s.item)) p.push(`routine[${i}].item "${s.item}" is not in carries (${carries.join(', ') || 'none'})`);
      if (s.do === 'carry' && kind === 'animal') p.push(`routine[${i}]: an animal does not carry`);
    });
  }
  let notes: string | undefined;
  if (raw.notes !== undefined) {
    if (typeof raw.notes !== 'string' || raw.notes.length > NPC_DEF_LIMITS.notes) p.push(`notes must be a string of at most ${NPC_DEF_LIMITS.notes} chars`);
    else notes = raw.notes;
  }
  // a core archetype: its file tunes speed / pause / routine / carries / height, never label or kind
  const core = NPC_ARCHETYPES.find((a) => a.id === id);
  if (core) {
    if (label !== core.label) p.push(`label must match the code core for ${id} ("${core.label}")`);
    if (kind !== core.kind) p.push(`kind must match the code core for ${id} (${core.kind})`);
  }
  if (p.length) return { problems: p };
  const def: NpcDef = { format: 1, id, label, kind, speed, pause, routine: steps, carries, height };
  if (notes !== undefined) def.notes = notes;
  return { def, problems: [] };
}

/** Validates raw JSON and returns the normalised definition; throws NpcDefError listing every problem. */
export function validateNpcDef(raw: unknown): NpcDef {
  const r = checkNpcDef(raw);
  if (!r.def) throw new NpcDefError(r.problems);
  return r.def;
}

/** How a core archetype's file differs from the code values (empty = it reproduces the code core exactly). */
export function coreDifferences(d: NpcDef): string[] {
  const c = CORE_ARCHETYPE_SIM[d.id];
  if (!c) return [];
  const out: string[] = [];
  if (d.speed !== c.speed) out.push(`speed ${d.speed} (code ${c.speed})`);
  if (d.pause[0] !== c.pause[0] || d.pause[1] !== c.pause[1]) out.push(`pause ${JSON.stringify(d.pause)} (code ${JSON.stringify(c.pause)})`);
  if (JSON.stringify(d.routine) !== JSON.stringify(coreDefaultRoutine(d.id, ZONE_TOKEN))) out.push('routine (differs from the code default)');
  return out;
}
