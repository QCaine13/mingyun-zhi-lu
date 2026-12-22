// Seeded PRNG (mulberry32) for all combat randomness — no Math.random anywhere.
// The generator state is a bare uint32 kept inside the serialisable battle/QTE state.

export interface RngHolder {
  rng: number;
}

/** Normalise any seed to a uint32 state. */
export function seedRng(seed: number): number {
  return seed >>> 0;
}

/** Advance the holder and return the next value in [0, 1). */
export function nextRandom(holder: RngHolder): number {
  holder.rng = (holder.rng + 0x6d2b79f5) >>> 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Uniform value in [lo, hi). */
export function randRange(holder: RngHolder, lo: number, hi: number): number {
  return lo + (hi - lo) * nextRandom(holder);
}

/** Uniform pick from a non-empty list. */
export function randPick<T>(holder: RngHolder, items: readonly T[]): T {
  if (items.length === 0) throw new RangeError('randPick of empty list');
  return items[Math.floor(nextRandom(holder) * items.length)];
}

/** Pick an index by weight (weights need not sum to 1). Returns −1 when all weights are 0. */
export function weightedPick(holder: RngHolder, weights: readonly number[]): number {
  const total = weights.reduce((a, w) => a + Math.max(0, w), 0);
  if (total <= 0) return -1;
  let roll = nextRandom(holder) * total;
  for (let i = 0; i < weights.length; i++) {
    roll -= Math.max(0, weights[i]);
    if (roll < 0) return i;
  }
  return weights.length - 1;
}
