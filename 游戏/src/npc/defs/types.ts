// NPC archetype definitions (npc-designer.md §3.1-3.2, content kind `npcs`): who a kind of person
// or animal is, how it moves and what its crowd members do by default. One file per archetype:
// src/content/npcs/<id>.json. Pure data + types (plain node and the browser build).
import type { RoutineStep } from '../../port/layout.ts';

/** Format written by formatNpcDef; validateNpcDef reads this version only. */
export const NPC_DEF_FORMAT = 1;

/**
 * Stands for the spawner's zone in a default routine (`"zone": "$zone"`, `"target": "zone:$zone"`):
 * an archetype knows no port, so its default routine can only name the zone its spawner fills.
 */
export const ZONE_TOKEN = '$zone';

/** Numeric limits (validateNpcDef quotes them; core archetypes are tuned within the same limits). */
export const NPC_DEF_LIMITS = {
  /** walking speed, units / s (the hero walks 2.5) */
  speed: { min: 0.3, max: 3 },
  /** pause between wander / patrol moves, seconds */
  pause: { min: 0, max: 60 },
  /** figure height range, world units (soles to the top of the head) */
  height: { min: 0.1, max: 3 },
  notes: 2000,
} as const;

/** An archetype definition file (format 1). */
export interface NpcDef {
  format: 1;
  id: string;
  /** zh display name */
  label: string;
  kind: 'person' | 'animal';
  /** walking speed, units / s */
  speed: number;
  /** [min, max] seconds a wanderer / patroller pauses when its routine step gives no pause */
  pause: [number, number];
  /**
   * The routine a crowd member follows when its spawner has no routineOverride: the port routine
   * language (one step per period, '*' for the rest), every period covered, zones only as "$zone",
   * no door: / prop: / spot: targets (they belong to a port).
   */
  routine: RoutineStep[];
  /** CARRY_ITEMS ids it may hold (carry steps may only use these; animals hold nothing) */
  carries: string[];
  /** [min, max] sane figure height in world units: what a sprite sheet <id>[-n] must measure (sprites:check) */
  height: [number, number];
  notes?: string;
}

export class NpcDefError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`Invalid NPC archetype definition:\n  - ${problems.join('\n  - ')}`);
    this.name = 'NpcDefError';
    this.problems = problems;
  }
}
