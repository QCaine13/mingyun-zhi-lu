// Seeded randomness for the NPC simulation. No Math.random anywhere in src/npc: every random choice
// comes from a 32-bit state that lives in the (snapshot-able) simulation state, so the same seed and
// the same calls always give the same crowd. Plain-node importable.

/** 32-bit FNV-1a hash of a string, mixed with an integer seed. */
export function hashSeed(seed: number, ...parts: (string | number)[]): number {
  let h = (0x811c9dc5 ^ (seed >>> 0)) >>> 0;
  for (const p of parts) {
    const s = String(p);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    h ^= 0x2f; // part separator
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return mix(h);
}

/** Finaliser (murmur3 fmix32): spreads every input bit over the output. */
export function mix(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Holder of a generator state (an agent, the simulation). */
export interface RngState {
  rng: number;
}

/** Next float in [0, 1) from `s.rng` (mulberry32 step; mutates the state). */
export function rand(s: RngState): number {
  let t = (s.rng = (s.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Float in [a, b). */
export const randRange = (s: RngState, a: number, b: number): number => a + (b - a) * rand(s);

/** Integer in [0, n). */
export const randInt = (s: RngState, n: number): number => Math.min(n - 1, Math.floor(rand(s) * n));

/** A random element (undefined for an empty list). */
export function pick<T>(s: RngState, list: readonly T[]): T | undefined {
  return list.length ? list[randInt(s, list.length)] : undefined;
}
