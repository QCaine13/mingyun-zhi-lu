// Deterministic per-object seeding. DOM/three-free (node tests import it).
// A building's look depends only on its own id + variant + fields, never on its array index,
// so adding/removing/reordering other buildings never changes it.

/** FNV-1a 32-bit hash of a string. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32 (same generator as art/pixel.ts rng). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seed for a building: id hash mixed with the variant. */
export const buildingSeed = (id: string, variant: number): number => (hashString(id) ^ Math.imul(variant + 1, 0x9e3779b1)) >>> 0;

/** Seed for a grid cell (props, scatter). */
export const cellSeed = (x: number, z: number, salt = 0): number => (Math.imul(x + 4099, 0x85ebca6b) ^ Math.imul(z + 7919, 0xc2b2ae35) ^ Math.imul(salt + 1, 0x27d4eb2f)) >>> 0;

/**
 * Discrete look choices derived from `variant` (0..15). Each choice reads different bits so the
 * 16 variants are 16 distinct combinations: tint (bits 0-1), accent (bits 2-3), rhythm (bit 0^2),
 * ornament (bit 1^3). Styles index their own palettes with these.
 */
export function variantChoices(variant: number): { tint: number; accent: number; rhythm: number; ornament: number } {
  const v = variant & 15;
  return { tint: v & 3, accent: (v >> 2) & 3, rhythm: (v & 1) ^ ((v >> 2) & 1), ornament: ((v >> 1) & 1) ^ ((v >> 3) & 1) };
}
