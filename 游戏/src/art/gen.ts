// Shared procedural generators used by several art modules.
import { Pix, type Ramp, type RGB, clamp01, pick, rng, valueNoise } from './pixel';

type Block = { x: number; y: number; w: number; h: number; tone: number; id: number };

/** Running-bond block layout that tiles seamlessly. */
export function layBlocks(W: number, H: number, rowH: number, minW: number, maxW: number, r: () => number): { blocks: Block[]; idAt: Int32Array } {
  const blocks: Block[] = [];
  const idAt = new Int32Array(W * H).fill(-1);
  for (let y0 = 0; y0 < H; y0 += rowH) {
    const widths: number[] = [];
    let total = 0;
    while (total < W) {
      const w = minW + Math.floor(r() * (maxW - minW + 1));
      widths.push(w);
      total += w;
    }
    // shrink/grow last to fit exactly
    widths[widths.length - 1] -= total - W;
    if (widths[widths.length - 1] < 3 && widths.length > 1) {
      const extra = widths.pop() ?? 0;
      widths[widths.length - 1] += extra;
    }
    let x = Math.floor(r() * W);
    for (const w of widths) {
      const b: Block = { x, y: y0, w, h: Math.min(rowH, H - y0), tone: r(), id: blocks.length };
      blocks.push(b);
      for (let yy = 0; yy < b.h; yy++) for (let xx = 0; xx < w; xx++) idAt[(y0 + yy) * W + ((x + xx) % W)] = b.id;
      x = (x + w) % W;
    }
  }
  return { blocks, idAt };
}

export function crack(p: Pix, r: () => number, c: RGB, len: number) {
  let x = Math.floor(r() * p.w);
  let y = Math.floor(r() * p.h);
  for (let i = 0; i < len; i++) {
    p.set(x, y, c);
    x += r() < 0.6 ? 1 : 0;
    y += r() < 0.5 ? (r() < 0.5 ? -1 : 1) : 0;
  }
}

/** Generic dressed-stone surface. */
export function stoneBlocks(W: number, H: number, rowH: number, minW: number, maxW: number, pal: Ramp, mortar: RGB, seed: number, base = 0.45, spread = 0.3): Pix {
  const p = new Pix(W, H);
  const r = rng(seed);
  const n = valueNoise(W, 8, seed + 1);
  const { blocks, idAt } = layBlocks(W, H, rowH, minW, maxW, r);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const b = blocks[idAt[y * W + x]];
      const lx = (x - b.x + W) % W;
      const ly = y - b.y;
      if (lx === 0 || ly === 0) {
        p.set(x, y, mortar);
        continue;
      }
      let v = base + (b.tone - 0.5) * spread + (n(x, y) - 0.5) * 0.18;
      if (ly === 1) v += 0.16;
      else if (lx === 1) v += 0.08;
      if (ly === b.h - 1) v -= 0.16;
      else if (lx === b.w - 1) v -= 0.1;
      if (r() < 0.04) v -= 0.12; // pitting
      p.set(x, y, pick(pal, clamp01(v), x, y, 0.4));
    }
  for (let i = 0; i < 3; i++) crack(p, r, pal[1], 4 + Math.floor(r() * 6));
  return p;
}

