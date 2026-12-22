// Browser side of the prop registry: every definition file src/content/props/*.json, bundled with
// the app (dev and production) and registered at module load, before any port is parsed (this
// module is imported for its side effect by src/port/buildPort.ts, which the game imports
// statically). Invalid files are skipped with a console warning (prop:check reports them).
// In dev, edits to these files do not hot-reload the running game (tools/vitePortsPlugin.ts
// suppresses Vite's HMR for content files and broadcasts `content:changed` instead): reload the
// page, or listen to `content:changed` and call setPropDefs again (the P3 workshop will).
// Not importable from plain node (import.meta.glob): node tools use tools/contentFiles.ts syncPropRegistry.
// the NPC archetype files register from here too (this module is the game's content-registration entry)
import '../npc/defs/bundled.ts';
import { setPropDefs } from './registry.ts';
import type { PropDef } from './types.ts';
import { checkPropDef } from './validate.ts';

const files = import.meta.glob('../content/props/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;

const defs: PropDef[] = [];
for (const [path, raw] of Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1))) {
  const id = path.slice(path.lastIndexOf('/') + 1, -'.json'.length);
  const r = checkPropDef(raw);
  if (!r.def) console.warn(`prop definition ${id}.json is invalid and was skipped:\n  - ${r.problems.join('\n  - ')}`);
  else if (r.def.id !== id) console.warn(`prop definition ${id}.json declares id "${r.def.id}" and was skipped`);
  else defs.push(r.def);
}
setPropDefs(defs);

/** Ids of the definitions registered from the bundle. */
export const bundledPropDefIds: readonly string[] = defs.map((d) => d.id);
