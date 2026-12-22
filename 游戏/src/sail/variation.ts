// Seeded, stateless variation source: a hash of (seed, channel, lattice point, day) gives a value in
// [-1, 1]; values are interpolated between lattice points and between days, so the swing is smooth in
// space and time. No Math.random and no mutable generator: the same inputs always give the same value.
import type { LonLat } from '../world/index.ts';

/** 32-bit hash of integers (FNV-1a over the words, murmur3 finaliser). */
export function hashInts(...parts: number[]): number {
  let h = 0x811c9dc5;
  for (const p of parts) {
    let v = p | 0;
    for (let i = 0; i < 4; i++) {
      h ^= v & 0xff;
      h = Math.imul(h, 0x01000193) >>> 0;
      v >>>= 8;
    }
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

function lattice(seed: number, channel: number, x: number, y: number, day: number): number {
  return (hashInts(seed, channel, x, y, day) / 4294967295) * 2 - 1;
}

/** Smooth seeded noise in [-1, 1] at a position and a (fractional, absolute) day. */
export function swingNoise(seed: number, channel: number, [lon, lat]: LonLat, day: number, latticeDeg: number): number {
  const columns = Math.round(360 / latticeDeg);
  const gx = (((lon + 180) % 360) + 360) % 360 / latticeDeg;
  const gy = (90 - lat) / latticeDeg;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const d0 = Math.floor(day);
  const fd = day - d0;
  const x1 = (x0 + 1) % columns;
  const at = (d: number) => {
    const top = lattice(seed, channel, x0 % columns, y0, d) * (1 - fx) + lattice(seed, channel, x1, y0, d) * fx;
    const bottom = lattice(seed, channel, x0 % columns, y0 + 1, d) * (1 - fx) + lattice(seed, channel, x1, y0 + 1, d) * fx;
    return top * (1 - fy) + bottom * fy;
  };
  return at(d0) * (1 - fd) + at(d0 + 1) * fd;
}
