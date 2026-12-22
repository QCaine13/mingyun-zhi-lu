// DOM-free half of the pixel-art toolkit (seeded PRNG, RGBA buffer, ramp picking with ordered
// dither, tileable value noise): importable from plain node, so tools can paint the same art the
// game textures show (prop atlases -> public/props/*.png). src/art/pixel.ts adds the canvas / texture half.
export type RGB = readonly [number, number, number];
export type Ramp = readonly RGB[];

export function hex(h: string): RGB {
  const n = parseInt(h.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const ramp = (...hs: string[]): Ramp => hs.map(hex);

/** mulberry32 — small, fast, deterministic. */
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

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
export const bayer = (x: number, y: number) => (BAYER4[y & 3][x & 3] + 0.5) / 16;

/**
 * Pick a ramp entry for a continuous value v (0..1). Only the middle of each
 * step is dithered (`band`), so flat areas stay clean instead of noisy.
 */
export function pick(r: Ramp, v: number, x: number, y: number, band = 0.5): RGB {
  const n = r.length;
  const t = Math.min(n - 1, Math.max(0, v * (n - 1)));
  const i = Math.floor(t);
  const f = t - i;
  if (i >= n - 1) return r[n - 1];
  const lo = 0.5 - band / 2;
  const g = band <= 0 ? (f < 0.5 ? 0 : 1) : Math.min(1, Math.max(0, (f - lo) / band));
  return g > bayer(x, y) ? r[i + 1] : r[i];
}

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export class PixCore {
  readonly data: Uint8ClampedArray;
  readonly w: number;
  readonly h: number;
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
  }
  set(x: number, y: number, c: RGB, a = 255): void {
    x = ((x % this.w) + this.w) % this.w;
    y = ((y % this.h) + this.h) % this.h;
    const i = (y * this.w + x) * 4;
    this.data[i] = c[0];
    this.data[i + 1] = c[1];
    this.data[i + 2] = c[2];
    this.data[i + 3] = a;
  }
  /** set without wrapping; ignores out-of-bounds */
  put(x: number, y: number, c: RGB, a = 255): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.set(x, y, c, a);
  }
  get(x: number, y: number): RGB {
    x = ((x % this.w) + this.w) % this.w;
    y = ((y % this.h) + this.h) % this.h;
    const i = (y * this.w + x) * 4;
    return [this.data[i], this.data[i + 1], this.data[i + 2]];
  }
  alpha(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.data[(y * this.w + x) * 4 + 3];
  }
  fill(c: RGB, a = 255): void {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) this.set(x, y, c, a);
  }
  rect(x0: number, y0: number, w: number, h: number, c: RGB): void {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) this.put(x, y, c);
  }
  /** Darken every opaque pixel that borders a transparent one (sprite outline in-colour). */
  outline(map: (c: RGB) => RGB): void {
    const src = new Uint8ClampedArray(this.data);
    const a = (x: number, y: number) => (x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : src[(y * this.w + x) * 4 + 3]);
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (a(x, y) === 0) continue;
        if (a(x - 1, y) === 0 || a(x + 1, y) === 0 || a(x, y - 1) === 0 || a(x, y + 1) === 0) this.put(x, y, map(this.get(x, y)));
      }
  }

}

/** Tileable smooth value noise in [0,1] with the given lattice period (must divide the size). */
export function valueNoise(size: number, cells: number, seed: number): (x: number, y: number) => number {
  const r = rng(seed);
  const lat = Array.from({ length: cells * cells }, () => r());
  const L = (i: number, j: number) => lat[(((j % cells) + cells) % cells) * cells + (((i % cells) + cells) % cells)];
  const s = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    const fx = (x / size) * cells;
    const fy = (y / size) * cells;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const u = s(fx - i);
    const v = s(fy - j);
    const a = L(i, j) + (L(i + 1, j) - L(i, j)) * u;
    const b = L(i, j + 1) + (L(i + 1, j + 1) - L(i, j + 1)) * u;
    return a + (b - a) * v;
  };
}

