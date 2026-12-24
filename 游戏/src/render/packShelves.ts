// Shelf packing of the crowd atlas (pure, no three: tests/crowd-atlas.test.ts runs it over the real sheets).
//
// A texture wider or taller than the GPU's limit is silently scaled down by three, which blurs every
// sprite in it. Limits are 16384 on desktop GPUs and often 8192 on older and mobile ones, so the atlas
// is kept roughly square: the smallest power-of-two side that holds everything.

export interface Packed {
  /** top-left of each item, in input order */
  at: { x: number; y: number }[];
  w: number;
  h: number;
}

/** Pack `sizes` in order into rows at most `maxW` wide, around a `corner` block kept free at the top left. */
export function packShelves(sizes: readonly { w: number; h: number }[], corner: { w: number; h: number }, maxW: number): Packed {
  let x = corner.w;
  let y = 0;
  let shelf = 0;
  let w = corner.w;
  const at = sizes.map((s) => {
    if (x + s.w > maxW && shelf > 0) {
      y += shelf;
      shelf = 0;
      x = y < corner.h ? corner.w : 0;
    }
    const p = { x, y };
    x += s.w;
    shelf = Math.max(shelf, s.h);
    w = Math.max(w, x);
    return p;
  });
  return { at, w, h: Math.max(corner.h, y + shelf) };
}

/** The packing with the smallest power-of-two side that holds everything. */
export function packSquare(sizes: readonly { w: number; h: number }[], corner: { w: number; h: number }): Packed {
  for (let side = 1024; ; side *= 2) {
    const p = packShelves(sizes, corner, side);
    if (p.w <= side && p.h <= side) return p;
  }
}
