# src/npc — NPC simulation core (phase N1)

Pure, deterministic simulation of a port's people and animals (design: `docs/6-design/npc-designer.md` §3.2–3.3, §3.8).
Plain-node importable: erasable TypeScript only, no three.js, no DOM, no `Math.random`, no wall-clock time.
Time advances only through `step(dt)`; every random choice comes from 32-bit states kept in the simulation state.

| file | what |
| --- | --- |
| `sim.ts` | `NpcSim`: population, routines, movement, avoidance, stuck recovery, LOD, snapshots |
| `nav.ts` | navigation graph (one node per cell centre; every edge is a real `stepMove` move), A*, distance fields, path smoothing |
| `targets.ts` | routine targets (`zone:` `door:` `prop:` `edge:`) → candidate cells; exits |
| `archetypes.ts` | per-archetype speed / pauses / default spawner routine (code stand-in for the archetype files of G4) |
| `rng.ts` | seeded hash + generator |

Acceptance: `npm run npc:check -- <portId>` (`tools/npc-check/`). Lisbon trial (in memory, the port file is never written): `node tools/npc-check/lisbon-trial.ts [outDir]`.

## Runtime interface

```ts
import { NpcSim, SIM_TICK, type NpcAgentView } from '../npc/sim.ts';

const sim = NpcSim.create(layout, { seed: 1, period: 'dusk' }); // present agents start at their homes
sim.setPeriod('night');                  // leavers walk to an exit and fade; arrivals fade in at an exit (staggered over 8 s)
sim.setPeriod('day', { instant: true }); // place everyone directly (scene start, screenshots)
sim.step(dt, { x: hero.x, z: hero.z });  // every frame; any dt (fixed 0.05 s ticks inside, views interpolated)
for (const a of sim.agents) { /* draw a */ }
const snap = sim.snapshot();             // JSON-safe; sim.restore(snap) on a sim of the same layout repeats a moment exactly
```

`sim.agents` is a stable array of view objects (same objects every frame, mutated in place):

| field | meaning |
| --- | --- |
| `id` | NPC id from the port file, or `<spawnerId>-<n>` for crowd members (stable for a layout) |
| `source`, `spawner` | `'npc'` (layout.npcs) / `'population'` (a spawner; `spawner` = its id) |
| `archetype`, `kind` | NPC_ARCHETYPES id; `'person'` or `'animal'` |
| `palette`, `look` | NPC_PALETTES id (from the file for fixed NPCs, seeded for crowds); a 32-bit seed for look variation |
| `x, y, z` | feet position in world units (y = ground height incl. stairs), interpolated between ticks |
| `facing` | world facing `down/up/left/right` (`down` = +z); turn into a sprite row with `screenFacing` like the hero |
| `moving`, `speed` | walking this tick; units/s (drive the walk cycle; the hero walks 2.5) |
| `action` | `'stand' \| 'walk' \| 'lift' \| 'putdown'` (lift / put-down last `ACTION_TIME` = 1.4 s) |
| `carrying` | `CARRY_ITEMS` id held (`crate`, `sack`, …) or `null` — draw the carry pose / item |
| `verb` | routine verb being executed (`idle wander goto patrol carry`, `leave` while walking out), null when hidden |
| `present` | false = draw nothing (absent, inside a building, beyond an exit) |
| `fade` | 0..1 opacity: < 1 for 0.6 s while passing through a door or a map exit |
| `lod` | `'near'` (within 16 units of the hero: full simulation — draw with shadows), `'far'` (coarse: glides along its path), `'hidden'` |

Also: `sim.time`, `sim.period`, `sim.nav` (the graph), `sim.drainEvents()` (teleports, unreachable goals), `sim.diagnostics()` (stall time, walked distance — for checks).

### What the runtime must do
- Movement rule (owner decision "walking NPCs do not block the hero"): pass only **standing** NPCs (`!moving`) to the hero's collision (`moveCharacter` others), or none; walkers already steer around the hero and standing NPCs step aside when he comes within 0.9.
- Pass the hero every frame (`step(dt, hero)`); without a hero every agent is simulated fully (fine for ~150, just not needed).
- Use `fade` for door/exit transitions, `present` to skip drawing, `lod` to drop point-light shadows of far agents.
- Contact shadows, sprite rows, the carry pose and the cut-away slots are the renderer's (see the phase N2 notes in the design doc).

## Phase N4: spots, work / talk / sit, lamplighters, reactions — what the renderer must draw

New in `NpcAgentView` (always set by the sim; typed optional only so hand-made views elsewhere stay valid):

| field | values | draw |
| --- | --- | --- |
| `action` | adds `'work'`, `'talk'`, `'sit'` to `stand / walk / lift / putdown` | `work`: a work loop (hammer, scoop, haggle) driven by `actionPhase`; `talk`: a gesture loop; `sit`: a sitting pose — no sitting art yet: stand in (idle frame, maybe lowered 0.3 u) until a sheet row exists |
| `actionPhase` | 0..1 over `WORK_BEAT` (1.2 s) for work, `TALK_BEAT` (2.4 s) for talk, else 0 | pick the frame of the work / talk loop; offsets differ per agent (it starts when the action starts) |
| `lookAt` | a `Facing` or null | the head turned to the hero while the body walks on (a walker glancing). For a STANDING agent `facing` itself already turns to the hero, so drawing `facing` is enough; `lookAt` only matters if you have head-turn frames |
| `talkingTo` | ids of the agents in its conversation (empty when not in one) | optional: a speech-bubble tick, or nothing — the facing already shows it (partners stand ~1.1 apart face to face; a third stands south facing up) |
| `spot` | id of the spot it holds (work / sit / talk at a spot) | not needed to draw; useful for debugging overlays |
| `reaction` | `'look' \| 'scatter' \| 'follow' \| null` | `scatter`: pigeons / gulls fleeing at speed 2.6 — a hop / flutter cycle; `follow`: a dog trotting after the hero |

Lanterns. A lantern prop (type `lantern`) inside a zone of any `lightLanterns` step is MANAGED by the simulation:
- `sim.lanternLit(propIndexOrId)` → `true` / `false` for a managed lantern, `null` for any other (keep today's behaviour: on by the lantern level of the time of day). `sim.lanterns()` lists the managed ones `{prop, id, x, z, lit}`; `drainEvents()` emits `{type: 'lantern', prop, lit, agent}` each time the lamplighter switches one (and on a period change with `agent: 'period'`).
- States: dark by day, lit at night; at dusk the lamplighter lights them one by one as he reaches them (≈ 1.2 s each), at dawn he puts them out. `setPeriod('night')` lights any he had not reached, `setPeriod('day')` puts all out. `setPeriod(p, {instant: true})`: dawn / night lit, day / dusk dark. Snapshots carry the states.
- The renderer / lighting must: give a managed lantern its glass emissive and its pooled point light only while `lanternLit()` is true (times the lantern level as now), and leave unmanaged lanterns as they are. A lantern the lighting pool covers but the sim says dark should drop out of the pool (or have intensity 0).

Seats and spots: `sim.spots` (resolved: `{id, kind, cell, x, z, facing, reach}`) and `sim.spotHolders()` (`{spotId: agentId | null}`) for overlays. One agent per work / sit spot, always.

Reactions (config block `REACTIONS` in `sim.ts`: ranges, odds, times) run only when `step()` gets a hero and the sim was created with `reactions` on (default). `NpcSim.create(L, {reactions: false})` keeps the N1 hero behaviour exactly (checks without a hero never run them). Every roll comes from the agent's own seeded state: the same hero path gives the same reactions.

## Behaviour summary
- **Population**: `layout.npcs` (routine or none = stands at its cell all day) + each spawner's members `0..max(count)-1`; member k is present in a period when `k < count[period]` and its step is not `absent`. Homes are distinct zone cells (seeded shuffle) on reachable ground, never on stairs, door cells or within 2.5 of the spawn.
- **Steps**: one per period, `*` as fallback (format rule). A spawner without `routineOverride` uses its archetype's default (`wander` in the zone; `patrol` for watchman / lamplighter).
- **N4 verbs**: `work {at: spot | zone, facing?, pause?}` hold a work / sell / load / fetch-water / guard / look-out / pray spot (zone form: any free one there, else stroll and look again; spots named by a present character's `at` step are reserved for it), face its way, work in beats — for `pause` s, else all period; `sit` the same with sit spots (zone form sits `pause` or 20–60 s, gets up, strolls, sits again); `talk {at: spot}` take a slot round a talk spot (west, east, south of it) and wait for company all period; `talk {zone, pause?}` stroll and stay open for a partner: pairs meet face to face (west / east slots of a free cell between them), a third may join, they hold for `pause` (default 6–15 s), part and cool down 10–25 s; a lone talker gives up after 20 s; `lightLanterns {zone}` the lamplighter's nearest-neighbour round of the zone's lanterns, lighting at dusk / night, putting out at dawn / day, then strolling the zone.
- **Verbs**: `idle {at?, facing?}` walk there (default: home), stand; `wander {zone, pause?}` random standable zone cells with pauses; `goto {target, then?}` walk there and stand, or fade out at the door (`then: "enter"`) and re-emerge there next period; `patrol {zone | path, pause?}` loop over the path or 8 points around the zone; `carry {from, to, item?}` walk empty to `from`, lift, walk loaded to `to`, put down, repeat (ends re-picked each trip so a gang spreads); `absent` leave.
- **Targets**: `door:` = the forecourt (cells within ~2 of the door cell, never the door cell) unless entering; `prop:` = cells around a cell prop or the quay nearest a boat; `edge:` = reachable border cells; `zone:` = its standable cells. Standing goals avoid cells someone else stands on or is heading for.
- **Movement**: A* over the nav graph (8-neighbour, octile), straight shortcuts over flat open ground, steering + `stepMove` (the hero's movement: 0.3 body, 0.3 step limit). Walkers separate softly (sideways only), go round standing NPCs and the hero; standing NPCs step aside for the hero and for walkers heading at them and drift back to their post. No sideways steering on stairs.
- **Stuck recovery** (seconds without progress): 1 sidestep, 2 re-plan around standing NPCs, 2.5 back to the cell centre, 3 ghost through NPCs for 3 s, 6 teleport to the next waypoint — never while within the LOD radius of the hero (the stages repeat instead).
- **LOD**: with a hero, agents beyond 16 units glide along their path (every path segment is a real move) without avoidance.
