// Paper doors, painted beams, lanterns and the flag of the korean kit (styles/korean.ts). Same format as
// openings/japanese.ts. Ids start with `kr.` (flag: `flag.kr`), so the packer puts this kit after the older
// ones. The atlas is nearly full: everything here fits on one shelf (widths + 2 each < 254, height 30); shop
// goods and sign boards are borrowed from the chinese and japanese kits. Drawn from general knowledge.
import { type Pix, type RGB, clamp01, hex, pick, ramp } from '../pixel';
import type { Openings } from './japanese';

type Draw = Openings[string][2];

/** the character for wine, 14x14 (# full, + half), the same drawing as on the japanese sign board */
const WINE = '...........+#./..#++++#+#+##+/..##..+#+#..../....#++#+#.#+./.#++#########./.##+##+#+#.##./...+##+#+#.##./..#.###.+####./.##.##...+###./.+#.#########./.+#.##.....##./.##.#########./.##.##.....##./..............'.split('/');

const WOOD = ramp('#1c120c', '#33211a', '#4d3324', '#6d4a32', '#8c6444', '#a98058');
const PAPER = ramp('#9a8c6c', '#c0b38f', '#dccfac', '#eee4c8', '#f8f1dd');
const GREEN = ramp('#0f2e2a', '#17463d', '#226354', '#33856c', '#55a98a');
const RED = ramp('#4a120c', '#7a1f14', '#a52f1c', '#c8482a', '#e06f45');
const BLUE = ramp('#14264a', '#1f3d74', '#2f5ba0', '#5383c4');
const WARM = ramp('#5a280e', '#a8581c', '#e2963e', '#ffcf86');
const WHITE = hex('#f3eee0');
const OCHRE = hex('#d8a040');
const DARK = hex('#0e0b0a');

const each = (f: (c: Pix, e: Pix, x: number, y: number, w: number, h: number) => void): Draw => (c, e, w, h) => {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) f(c, e, x, y, w, h);
};
const glow = (e: Pix, x: number, y: number, v: number) => e.set(x, y, pick(WARM, clamp01(v), x, y, 0.35));
const wood = (x: number, y: number, v: number): RGB => pick(WOOD, clamp01(v), x, y, 0.3);

/**
 * Leaves of white paper behind thin upright laths, crossed by bundles of rails at the top, the middle and the
 * foot (`rails` = rows from the top); `foot` rows of board below.
 */
const lattice = (leaf: number, rails: number[], foot: number, lath: RGB[], frame: (x: number, y: number, v: number) => RGB): Draw => each((c, e, x, y, w, h) => {
  if (y === 0 || y === h - 1 || x === 0 || x === w - 1) return c.set(x, y, frame(x, y, y === 0 ? 0.8 : 0.35));
  const lx = (x - 1) % leaf, in1 = lx === 0 || lx === leaf - 1 || y === 1;
  if (in1) return c.set(x, y, frame(x, y, lx === leaf - 1 ? 0.4 : 0.72));
  if (y >= h - 1 - foot) return c.set(x, y, frame(x, y, y === h - 1 - foot ? 0.9 : lx === 1 || lx === leaf - 2 ? 0.4 : 0.62));
  if (rails.includes(y)) return c.set(x, y, lath[1]);
  if (lx % 3 === 0) { c.set(x, y, lath[0]); return glow(e, x, y, 0.1); }
  c.set(x, y, pick(PAPER, clamp01(0.98 - y * 0.008), x, y, 0.3));
  glow(e, x, y, 0.84 - Math.abs(y - h * 0.45) * 0.02);
});
const dark = [WOOD[2], WOOD[3]];

export const koreanOpenings: Openings = {
  // two paper leaves with three bundles of rails: the door of every living room
  'kr.door': [22, 28, lattice(10, [4, 6, 13, 15, 22], 3, dark, wood)],
  // the same leaf, low: a window that is also a way to look out
  'kr.win': [16, 14, lattice(7, [4, 6, 9], 0, dark, wood)],
  // folding leaves of halls and offices: green laths, red frame, a carved foot board
  'kr.hall': [18, 28, lattice(8, [5, 7, 12, 14, 19], 5, [GREEN[2], GREEN[3]], (x, y, v) => pick(RED, clamp01(v * 0.75), x, y, 0.25))],
  // plank door of stores, kitchens and gates
  'kr.plank': [22, 28, each((c, _e, x, y, w, h) => {
    const m = Math.min(x, y, w - 1 - x), s = x % 5;
    if (m === 0 || y === h - 1) return c.set(x, y, wood(x, y, y === 0 ? 0.8 : 0.3));
    if (x === 10 || x === 11) return c.set(x, y, x === 10 ? DARK : wood(x, y, 0.35));
    if ((y === 7 || y === 20)) return c.set(x, y, wood(x, y, 0.95));
    if ((y === 8 || y === 21)) return c.set(x, y, wood(x, y, 0.15));
    if (Math.hypot(x - (x < 11 ? 8 : 13), y - 14) < 1.2) return c.set(x, y, hex('#1b1c20'));
    c.set(x, y, s === 0 ? WOOD[1] : wood(x, y, 0.5 + ((Math.floor(x / 5) * 3) % 4) * 0.06));
  })],
  // painted beam: green ground, a flower at each end and in the middle, bands of red, white, blue and ochre
  'kr.dan': [32, 7, each((c, _e, x, y, _w, h) => {
    const u = x % 32, d = Math.min(u, 32 - u), v = Math.abs(y - (h - 1) / 2);
    if (y === 0) return c.set(x, y, RED[3]);
    if (y === h - 1) return c.set(x, y, RED[1]);
    const m = Math.hypot(d - 16, v), a = Math.hypot(d, v);
    if (m < 1.2 || a < 1.2) return c.set(x, y, OCHRE);
    if (m < 2.7 || a < 2.7) return c.set(x, y, (x + y) % 2 ? RED[3] : RED[2]);
    if (m < 3.5 || a < 3.5) return c.set(x, y, WHITE);
    const s = d + v * 0.8;
    c.set(x, y, s < 5.5 ? BLUE[2] : s < 6.5 ? WHITE : s < 8 ? RED[2] : s < 9 ? OCHRE : pick(GREEN, 0.75, x, y, 0.3));
  })],
  // gauze lantern, red above and blue below, in a dark wire frame
  'kr.deung': [9, 13, each((c, e, x, y, w, h) => {
    const m = Math.min(x, w - 1 - x);
    if ((y === 0 || y === h - 1) && m > 1) return c.set(x, y, WOOD[2]);
    if (y === 0 || y === h - 1 || (m === 0 && (y < 2 || y > h - 3))) return;
    if (m === 0) return c.set(x, y, WOOD[1]);
    const up = y < 7, v = clamp01(0.95 - Math.abs(x - (w - 1) / 2) * 0.15);
    c.set(x, y, pick(up ? RED : BLUE, v, x, y, 0.25));
    e.set(x, y, up ? pick(ramp('#4a1006', '#7c230e', '#a8401c'), v, x, y, 0.3) : pick(ramp('#0a1644', '#142c70', '#234896'), v, x, y, 0.3));
  })],
  // paper lantern of a wine house
  'kr.sul': [16, 19, (c, e, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const m = Math.min(x, w - 1 - x), edge = y < 2 || y > h - 3;
      if (edge) { if (m > 1) c.set(x, y, WOOD[y === 0 ? 4 : 2]); continue; }
      if (m === 0) { c.set(x, y, WOOD[2]); continue; }
      const g = WINE[y - 3]?.[x - 1];
      if (g === '#') { c.set(x, y, hex('#1b120e')); e.set(x, y, hex('#140802')); continue; }
      c.set(x, y, g === '+' ? hex('#8d7a5c') : pick(PAPER, 0.9, x, y, 0.25));
      glow(e, x, y, g === '+' ? 0.12 : 0.48);
    }
  }],
  // a commander's banner: blue field, a red border cut into flames on the free edges
  'flag.kr': [24, 17, each((c, _e, x, y, w, h) => {
    const t = (k: number) => [0, 1, 2, 1][k % 4], top = y - t(x), bot = h - 1 - y - t(x + 2), fly = w - 1 - x - t(y);
    const m = Math.min(top, bot, fly);
    if (m < 0) return;
    c.set(x, y, x < 1 ? WHITE : m < 2 ? RED[m === 0 ? 3 : 2] : pick(BLUE, 0.62, x, y, 0.15));
  })],
};
