// Tree billboard sprites, all packed into one alpha-cut atlas so every tree in a port is one
// merged mesh (one draw call per pass). Sprite bottoms sit on the trunk foot.
import { PixCore as Pix, type Ramp, clamp01, hex, pick, ramp, rng } from './pixcore.ts';

export const TREE_ATLAS_W = 352;
export const TREE_ATLAS_H = 88;

export const LEAF = {
  broad: ramp('#11201a', '#183021', '#22432a', '#2f5a31', '#43733a', '#5e8f43', '#7fab52'),
  olive: ramp('#1e2621', '#2f3a31', '#45524a', '#5f6d5f', '#7d8b77', '#9daa92', '#bcc6ad'),
  dark: ramp('#0b1712', '#10221a', '#173023', '#20402c', '#2c5436', '#3d6a40'),
  pine: ramp('#111c14', '#182a1c', '#223a24', '#2f4e2d', '#426637', '#5a7f44'),
  palm: ramp('#1a2414', '#2a3a1c', '#3d5426', '#567031', '#728c3e', '#91a74f'),
  citrus: ramp('#0e1d12', '#152b19', '#1e3d22', '#2a522c', '#3a6a36', '#4f8241'),
};
export const BARK = ramp('#1d1513', '#2e211b', '#433026', '#5a4232', '#6f5541');
export const BARK_GREY = ramp('#2a2522', '#3e3833', '#57504a', '#726a61', '#8d847a');

export interface Blob {
  x: number;
  y: number;
  r: number;
  ry?: number;
}

export function canopy(p: Pix, blobs: Blob[], pal: Ramp, seed: number, rough = 0.25) {
  const lx = -0.55;
  const ly = -0.75;
  for (let y = 0; y < p.h; y++)
    for (let x = 0; x < p.w; x++) {
      let best = -1e9;
      let shade = 0;
      for (const b of blobs) {
        const dx = (x + 0.5 - b.x) / b.r;
        const dy = (y + 0.5 - b.y) / (b.ry ?? b.r);
        const d = dx * dx + dy * dy;
        const jag = (rng(x * 977 + y * 131 + seed)() - 0.5) * rough;
        if (d < 1 + jag && 1 - d > best) {
          best = 1 - d;
          const nz = Math.sqrt(Math.max(0, 1 - d));
          shade = clamp01(0.45 + (dx * lx + dy * ly) * 0.45 + nz * 0.15);
        }
      }
      if (best === -1e9) continue;
      const cl = Math.sin(x * 1.7 + Math.sin(y * 0.9) * 2) * Math.sin(y * 1.3 + x * 0.4);
      shade = clamp01(shade + (cl > 0.55 ? 0.12 : cl < -0.6 ? -0.12 : 0));
      p.put(x, y, pick(pal, shade, x, y, 0.45));
    }
}

export function trunk(p: Pix, cx: number, top: number, bottom: number, w: number, pal: Ramp, lean = 0) {
  for (let y = top; y < bottom; y++) {
    const off = lean * (bottom - y);
    const tw = y > bottom - 3 ? w + 2 : w;
    const x0 = Math.round(cx + off - tw / 2);
    for (let x = x0; x < x0 + tw; x++) p.put(x, y, pal[x - x0 === 0 ? 3 : x - x0 === tw - 1 ? 1 : 2]);
  }
}

export const outline = (p: Pix) => p.outline((c) => [c[0] * 0.55, c[1] * 0.6, c[2] * 0.6]);

function broadleaf(): Pix {
  const p = new Pix(48, 64);
  trunk(p, 24, 34, 64, 2, BARK);
  canopy(p, [{ x: 24, y: 22, r: 15 }, { x: 14, y: 28, r: 10 }, { x: 34, y: 27, r: 10 }, { x: 20, y: 12, r: 10 }, { x: 30, y: 14, r: 9 }], LEAF.broad, 141);
  outline(p);
  return p;
}

function poplar(): Pix {
  const p = new Pix(32, 64);
  const r = rng(142);
  trunk(p, 16, 44, 64, 2, BARK);
  const blobs: Blob[] = [];
  for (let i = 0; i < 6; i++) blobs.push({ x: 16 + (r() - 0.5) * 4, y: 8 + i * 6.5, r: 7 + Math.sin((i / 5) * Math.PI) * 4 });
  canopy(p, blobs, LEAF.broad, 142);
  outline(p);
  return p;
}

/** Olive: split, twisted grey trunk; loose silvery clumps. */
function olive(): Pix {
  const p = new Pix(48, 48);
  const r = rng(143);
  for (let y = 26; y < 48; y++) {
    const t = (48 - y) / 22;
    const spread = Math.round(t * 6);
    for (const s of [-1, 1]) {
      const cx = 24 + s * spread + Math.round(Math.sin(y * 0.6) * 1);
      for (let x = cx - 1; x <= cx + 1; x++) p.put(x, y, BARK_GREY[x === cx - 1 ? 3 : x === cx + 1 ? 1 : 2]);
    }
    if (y > 40) for (let x = 21; x <= 27; x++) p.put(x, y, BARK_GREY[(x + y) % 3 === 0 ? 1 : 2]);
  }
  const blobs: Blob[] = [];
  for (let i = 0; i < 9; i++) blobs.push({ x: 8 + r() * 32, y: 8 + r() * 18, r: 5 + r() * 4, ry: 4 + r() * 3 });
  canopy(p, blobs, LEAF.olive, 143, 0.6);
  outline(p);
  return p;
}

/** Italian cypress: tall dark flame. */
function cypress(): Pix {
  const p = new Pix(20, 80);
  trunk(p, 10, 70, 80, 2, BARK);
  const blobs: Blob[] = [];
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    blobs.push({ x: 10, y: 6 + i * 7.6, r: 2.5 + Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62) * 5.2, ry: 6 });
  }
  canopy(p, blobs, LEAF.dark, 144, 0.5);
  outline(p);
  return p;
}

/** Stone (umbrella) pine: tall bare leaning trunk, flat parasol crown. */
function stonePine(): Pix {
  const p = new Pix(64, 72);
  trunk(p, 30, 20, 72, 3, BARK, 0.08);
  for (let y = 22; y < 30; y++) {
    p.put(30 + Math.round((y - 22) * -0.8) + 6, y, BARK[2]);
    p.put(30 + Math.round((y - 22) * 0.7) + 2, y, BARK[2]);
  }
  canopy(p, [{ x: 34, y: 16, r: 27, ry: 8 }, { x: 20, y: 19, r: 14, ry: 6 }, { x: 46, y: 18, r: 14, ry: 6 }, { x: 33, y: 11, r: 16, ry: 6 }], LEAF.pine, 145, 0.35);
  outline(p);
  return p;
}

/** Date palm: ringed slender trunk, drooping fronds, date clusters. */
function datePalm(): Pix {
  const p = new Pix(56, 88);
  const cx = 28;
  for (let y = 22; y < 88; y++) {
    const off = Math.round(Math.sin((88 - y) / 70) * 4);
    const w = y > 84 ? 5 : 3;
    for (let x = cx + off - Math.floor(w / 2); x < cx + off - Math.floor(w / 2) + w; x++) p.put(x, y, BARK[(y % 3 === 0 ? 1 : 3) - (x === cx + off + 1 ? 1 : 0)]);
  }
  const top = { x: cx + Math.round(Math.sin(66 / 70) * 4), y: 22 };
  const fronds = 11;
  for (let i = 0; i < fronds; i++) {
    const a = -Math.PI + (i / (fronds - 1)) * Math.PI; // left .. right, through up
    const len = 20 + (i % 3) * 3;
    for (let s = 0; s < len; s++) {
      const t = s / len;
      const x = top.x + Math.cos(a) * s * 1.05;
      const y = top.y + Math.sin(a) * s * 0.75 + t * t * 14;
      const pal = LEAF.palm;
      const rx = Math.round(x);
      const ry = Math.round(y);
      p.put(rx, ry, pal[Math.max(0, 5 - Math.floor(t * 3) - (i % 2))]);
      p.put(rx, ry - 1, pal[Math.max(0, 4 - Math.floor(t * 3))]);
      // drooping leaflets on both sides of the rachis
      if (s > 2) {
        const drop = 1 + Math.floor(t * 3);
        for (let k = 1; k <= drop; k++) p.put(rx + (s % 2 ? 1 : -1) * (k > 2 ? 1 : 0), ry + k, pal[Math.max(0, 3 - Math.floor(k / 2))]);
      }
    }
  }
  for (const [dx, dy] of [[-3, 3], [3, 3], [-2, 5], [2, 5], [0, 4], [-1, 6], [1, 6]]) p.put(top.x + dx, top.y + dy, hex('#c0702a'));
  outline(p);
  return p;
}

/** Citrus (orange) tree: dense rounded crown with fruit. */
function citrus(): Pix {
  const p = new Pix(40, 48);
  const r = rng(147);
  trunk(p, 20, 32, 48, 2, BARK);
  canopy(p, [{ x: 20, y: 20, r: 15, ry: 14 }, { x: 12, y: 24, r: 8 }, { x: 28, y: 23, r: 8 }], LEAF.citrus, 147, 0.2);
  for (let i = 0; i < 14; i++) {
    const x = Math.floor(8 + r() * 24);
    const y = Math.floor(9 + r() * 22);
    if (p.alpha(x, y) && p.alpha(x + 1, y)) {
      p.put(x, y, hex('#e08a2a'));
      p.put(x + 1, y, hex('#b8641c'));
    }
  }
  outline(p);
  return p;
}

const SPRITES: [string, () => Pix][] = [
  ['broadleaf', broadleaf],
  ['poplar', poplar],
  ['olive', olive],
  ['cypress', cypress],
  ['pine', stonePine],
  ['palm', datePalm],
  ['citrus', citrus],
];
const SIZES: Record<string, [number, number]> = { broadleaf: [48, 64], poplar: [32, 64], olive: [48, 48], cypress: [20, 80], pine: [64, 72], palm: [56, 88], citrus: [40, 48] };

export interface TreeRect {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Left-to-right packing, bottoms aligned to the atlas bottom. */
export const TREE_RECTS: Record<string, TreeRect> = (() => {
  const out: Record<string, TreeRect> = {};
  let x = 0;
  for (const [id] of SPRITES) {
    const [w, h] = SIZES[id];
    out[id] = { x, y: TREE_ATLAS_H - h, w, h };
    x += w + 2;
  }
  if (x - 2 > TREE_ATLAS_W) throw new Error('tree atlas overflow');
  return out;
})();
export type TreeSpriteId = keyof typeof SIZES;

export function paintTreeAtlas(): Pix {
  const atlas = new Pix(TREE_ATLAS_W, TREE_ATLAS_H);
  for (const [id, fn] of SPRITES) {
    const s = fn();
    const r = TREE_RECTS[id];
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.alpha(x, y)) atlas.put(r.x + x, r.y + y, s.get(x, y));
  }
  return atlas;
}
