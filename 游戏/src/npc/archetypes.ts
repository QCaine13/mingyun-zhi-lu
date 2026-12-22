// Simulation defaults per NPC archetype: walking speed, pause range and the default routine a
// population spawner uses when it has no override. The code core (CORE_ARCHETYPE_SIM, the 16
// archetypes of NPC_ARCHETYPES in src/port/styles.ts) + the archetype definition files
// (src/content/npcs/<id>.json, registered through src/npc/defs/registry.ts): a file of a core id
// overrides its values (the 16 shipped files reproduce the code values exactly), a file with a new
// id adds an archetype. Everything else (the sim, the guide, the checks) reads archetypeSim().
import type { NpcArchetype, RoutineStep } from '../port/layout.ts';
import { npcArchetypeInfo } from '../port/styles.ts';

export interface ArchetypeSim {
  /** walking speed in units/s (the hero walks 2.5) */
  speed: number;
  /** wander / patrol pause range in seconds when the routine step gives none */
  pause: [number, number];
  /** what its default routine's catch-all step does in the spawner's zone (summary for tools) */
  defaultVerb: 'wander' | 'patrol';
  kind: 'person' | 'animal';
}

type Core = { speed: number; pause: [number, number]; defaultVerb: 'wander' | 'patrol' };
const P = (speed: number, pause: [number, number], defaultVerb: 'wander' | 'patrol' = 'wander'): Core => ({ speed, pause, defaultVerb });

/** The code core's values (the archetype files of the 16 core ids reproduce them). */
export const CORE_ARCHETYPE_SIM: Readonly<Record<string, Core>> = {
  sailor: P(1.4, [3, 10]),
  stevedore: P(1.5, [1, 4]),
  vendor: P(1.2, [6, 20]),
  merchant: P(1.25, [4, 12]),
  friar: P(1.1, [4, 10]),
  watchman: P(1.1, [1, 3], 'patrol'),
  lamplighter: P(1.3, [1, 3], 'patrol'),
  'water-carrier': P(1.3, [1, 4]),
  townsman: P(1.4, [2, 9]),
  townswoman: P(1.35, [2, 9]),
  child: P(1.9, [0.5, 4]),
  clerk: P(1.15, [5, 15]),
  shipwright: P(1.3, [2, 8]),
  dog: P(2.0, [1, 6]),
  pigeon: P(0.7, [0.5, 3]),
  gull: P(1.0, [1, 5]),
};

/** The code core's default routine of an archetype inside `zone`. */
export function coreDefaultRoutine(a: string, zone: string): RoutineStep[] {
  return CORE_ARCHETYPE_SIM[a]?.defaultVerb === 'patrol' ? [{ when: '*', do: 'patrol', zone }] : [{ when: '*', do: 'wander', zone }];
}

/** What a definition file contributes (src/npc/defs/types.ts NpcDef). */
export interface ArchetypeDefValues {
  id: string;
  kind: 'person' | 'animal';
  speed: number;
  pause: [number, number];
  /** default routine with "$zone" for the spawner's zone */
  routine: RoutineStep[];
}
let fileDefs: ReadonlyMap<string, ArchetypeDefValues> = new Map();
/** Replaces the definition-file values (src/npc/defs/registry.ts setNpcDefs calls it with validated definitions). */
export function setArchetypeDefs(defs: readonly ArchetypeDefValues[]): void {
  fileDefs = new Map(defs.map((d) => [d.id, d]));
}

const ZONE = '$zone';
const verbOf = (r: readonly RoutineStep[]): 'wander' | 'patrol' => ((r.find((s) => s.when === '*') ?? r[0])?.do === 'patrol' ? 'patrol' : 'wander');

export function archetypeSim(a: NpcArchetype): ArchetypeSim {
  const f = fileDefs.get(a);
  if (f) return { speed: f.speed, pause: [f.pause[0], f.pause[1]], defaultVerb: verbOf(f.routine), kind: f.kind };
  const c = CORE_ARCHETYPE_SIM[a] ?? CORE_ARCHETYPE_SIM.townsman;
  return { speed: c.speed, pause: [c.pause[0], c.pause[1]], defaultVerb: c.defaultVerb, kind: npcArchetypeInfo(a)?.kind ?? 'person' };
}

/** The routine a spawner member follows when its spawner has no routineOverride ("$zone" = the spawner's zone). */
export function defaultSpawnerRoutine(a: NpcArchetype, zone: string): RoutineStep[] {
  const f = fileDefs.get(a);
  if (!f) return coreDefaultRoutine(a, zone);
  const sub = (s: string | undefined) => (s === ZONE ? zone : s === `zone:${ZONE}` ? `zone:${zone}` : s);
  return f.routine.map((s) => {
    const o: RoutineStep = { ...s };
    for (const k of ['zone', 'target', 'at', 'from', 'to'] as const) if (o[k] !== undefined) o[k] = sub(o[k]);
    if (s.pause) o.pause = [s.pause[0], s.pause[1]];
    if (s.path) o.path = s.path.map((c) => [c[0], c[1]] as [number, number]);
    return o;
  });
}
