// The definition-file half of the NPC archetype registry (like src/props/registry.ts): the code
// core is NPC_ARCHETYPES (src/port/styles.ts) + CORE_ARCHETYPE_SIM (../archetypes.ts); setNpcDefs()
// adds / tunes from validated files. Called by src/npc/defs/bundled.ts (browser) and
// tools/contentFiles.ts syncNpcRegistry (node). Pure.
import { setFileNpcArchetypes } from '../../port/styles.ts';
import { setArchetypeDefs } from '../archetypes.ts';
import type { NpcDef } from './types.ts';

let defs: ReadonlyMap<string, NpcDef> = new Map();

/** Replaces the archetype definition library (validated definitions only). */
export function setNpcDefs(list: readonly NpcDef[]): void {
  defs = new Map(list.map((d) => [d.id, d]));
  setFileNpcArchetypes(list);
  setArchetypeDefs(list);
}
export const npcDef = (id: string): NpcDef | undefined => defs.get(id);
export const npcDefs = (): NpcDef[] => [...defs.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
