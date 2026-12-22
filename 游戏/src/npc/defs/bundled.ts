// Browser side of the NPC archetype registry: every src/content/npcs/*.json bundled with the app
// and registered at module load (imported for its side effect from src/props/bundled.ts, the
// content-registration entry the game loads before any port is parsed). Invalid files are skipped
// with a warning (npc:check reports them). Not importable from plain node (import.meta.glob).
import { setNpcDefs } from './registry.ts';
import type { NpcDef } from './types.ts';
import { checkNpcDef } from './validate.ts';

const files = import.meta.glob('../../content/npcs/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;
const defs: NpcDef[] = [];
for (const [path, raw] of Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1))) {
  const id = path.slice(path.lastIndexOf('/') + 1, -'.json'.length);
  const r = checkNpcDef(raw);
  if (!r.def) console.warn(`NPC archetype ${id}.json is invalid and was skipped:\n  - ${r.problems.join('\n  - ')}`);
  else if (r.def.id !== id) console.warn(`NPC archetype ${id}.json declares id "${r.def.id}" and was skipped`);
  else defs.push(r.def);
}
setNpcDefs(defs);

export const bundledNpcDefIds: readonly string[] = defs.map((d) => d.id);
