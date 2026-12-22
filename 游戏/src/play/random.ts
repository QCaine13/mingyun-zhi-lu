/** Independent streams for market windows and convoy months, keyed by game seed. */
export function seededRoll(worldSeed: number, period: number, key: string): () => number {
  let seed = (worldSeed ^ Math.imul(period, 0x9e3779b1)) >>> 0;
  for (let i = 0; i < key.length; i++) seed = Math.imul(seed ^ key.charCodeAt(i), 16777619) >>> 0;
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(seed ^ (seed >>> 15), seed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
