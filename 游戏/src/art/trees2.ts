// Tropical tree billboards (coconut palm, oil palm, mangrove, silk-cotton / kapok, baobab, banana
// clump, areca palm) and East Asian ones (banyan, bamboo, cherry, maple, willow, red pine): a SECOND alpha-cut
// atlas, so the first one (trees.ts) and every port that only uses it stay byte-identical; ports
// with these species draw one more tree mesh (+1 call per pass, +1 for the swaying variant). Same
// technique as trees.ts: 16 texels per unit, sprite bottom on the trunk foot, crossed cards built
// by buildPort's P.tree, swaying via the animated layer.
import { PixCore as Pix, type Ramp, clamp01, hex, pick, ramp, rng } from './pixcore.ts';
import { BARK, LEAF, type Blob, canopy, outline, trunk } from './trees.ts';
const softOutline = (p: Pix) => p.outline((c) => [c[0] * 0.8, c[1] * 0.82, c[2] * 0.8]);

export const TREE2_ATLAS_W = 976;
export const TREE2_ATLAS_H = 128;

const FROND = ramp('#33461f', '#4a6428', '#628233', '#7c9e3d', '#98b84b', '#b5cf5e');
const OILFROND = ramp('#2a4220', '#3a5a28', '#4c7332', '#5f8c3b', '#76a646', '#8fbd52');
const BANANA = ramp('#1d3315', '#2a4a1b', '#3a6322', '#4d7d2b', '#689a37', '#86b445');
const KAPOK_BARK = ramp('#34352b', '#47483b', '#5a5b4b', '#6c6d5a', '#7e7f69');
const PALM_TRUNK = ramp('#3a352c', '#544c3e', '#6e6550', '#878061', '#9f9873');
// grey-olive, low in red: a large light pinkish-grey trunk is what turned orange-red in the warm
// dusk light while the green crowns went dark
const BAOBAB_BARK = ramp('#34352b', '#47483b', '#5a5b4b', '#6c6d5a', '#7e7f69');

/** A frond from (x, y) at angle a (0 = right, -PI/2 = up), length len, arching down by droop. */
function frond(p: Pix, x: number, y: number, a: number, len: number, droop: number, pal: Ramp, leaflets = 2): void {
  for (let s = 0; s < len; s++) {
    const t = s / len;
    const fx = x + Math.cos(a) * s;
    const fy = y + Math.sin(a) * s * 0.8 + t * t * droop;
    const rx = Math.round(fx);
    const ry = Math.round(fy);
    // the rachis catches the light; leaflets hang below it, lighter than the shadowed underside
    p.put(rx, ry, pal[5]);
    p.put(rx, ry - 1, pal[4]);
    p.put(rx + 1, ry - 1, pal[4]);
    if (s > 1)
      for (let k = 1; k <= leaflets + 2; k++) {
        p.put(rx, ry + k, pal[Math.max(2, 5 - Math.floor(k / 2) - Math.floor(t * 1.5))]);
        p.put(rx + 1, ry + k, pal[Math.max(2, 4 - Math.floor(k / 2) - Math.floor(t * 1.5))]);
      }
  }
}

/** Curved, ringed palm trunk from the foot (cx, bottom) up to y = top, bowing by `bow` texels. */
function palmTrunk(p: Pix, cx: number, top: number, bottom: number, w: number, bow: number, pal: Ramp): { x: number; y: number } {
  let tx = cx;
  for (let y = top; y < bottom; y++) {
    const t = (bottom - y) / (bottom - top);
    const off = Math.round(Math.sin(t * Math.PI * 0.5) * bow);
    const ww = y > bottom - 3 ? w + 2 : w;
    const x0 = cx + off - Math.floor(ww / 2);
    for (let x = x0; x < x0 + ww; x++) p.put(x, y, pal[Math.max(0, (y % 3 === 0 ? 1 : 3) - (x === x0 + ww - 1 ? 1 : 0) + (x === x0 && y % 3 ? 1 : 0))]);
    if (y === top) tx = cx + off;
  }
  return { x: tx, y: top };
}

/** Coconut palm: tall leaning ringed trunk, long drooping fronds, a cluster of nuts. */
function coconut(): Pix {
  const p = new Pix(64, 112);
  const top = palmTrunk(p, 26, 22, 112, 3, 10, PALM_TRUNK);
  const n = 13;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI - 0.15 + (i / (n - 1)) * (Math.PI + 0.3);
    frond(p, top.x, top.y, a, 22 + (i % 3) * 3, 18, FROND);
  }
  for (const [dx, dy] of [[-2, 3], [1, 3], [-1, 5], [2, 5], [0, 4]]) {
    p.put(top.x + dx, top.y + dy, hex('#6a5a2a'));
    p.put(top.x + dx + 1, top.y + dy, hex('#4e421e'));
  }
  softOutline(p);
  return p;
}

/** Oil palm: stout trunk shaggy with old leaf bases, a dense round crown of arching dark fronds. */
function oilPalm(): Pix {
  const p = new Pix(64, 80);
  const cx = 32;
  for (let y = 30; y < 80; y++) {
    const w = y > 76 ? 7 : 5;
    for (let x = cx - Math.floor(w / 2); x < cx - Math.floor(w / 2) + w; x++) {
      const stub = (x + y * 2) % 5 === 0;
      p.put(x, y, stub ? PALM_TRUNK[4] : PALM_TRUNK[(y + x) % 3 === 0 ? 1 : 2]);
    }
    if (y % 4 === 0) for (const s of [-1, 1]) p.put(cx + s * 3, y, PALM_TRUNK[3]);
  }
  const n = 17;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI - 0.5 + (i / (n - 1)) * (Math.PI + 1.0);
    frond(p, cx, 30, a, 20 + (i % 4) * 2, 10, OILFROND, 3);
  }
  // fruit bunches in the crown
  for (const [dx, dy] of [[-3, 3], [3, 3], [0, 5]]) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) p.put(cx + dx + a, 30 + dy + b, hex(a + b ? '#8a2a14' : '#c2481a'));
  softOutline(p);
  return p;
}

/** Red mangrove: arching stilt roots from a short trunk, a low dense dark crown. */
function mangrove(): Pix {
  const p = new Pix(64, 56);
  trunk(p, 32, 26, 44, 3, BARK);
  // stilt roots: arcs from the trunk down to the ground
  for (const [dx, h] of [[-18, 14], [-11, 16], [-5, 14], [6, 15], [12, 17], [19, 13]]) {
    for (let k = 0; k <= 20; k++) {
      const t = k / 20;
      const x = 32 + dx * t;
      const y = 40 + (56 - 1 - 40) * t - Math.sin(t * Math.PI) * h * 0.5;
      p.put(Math.round(x), Math.round(y), BARK[(k % 3) + 1]);
      p.put(Math.round(x), Math.round(y) + 1, BARK[1]);
    }
  }
  canopy(p, [{ x: 32, y: 18, r: 20, ry: 11 }, { x: 18, y: 22, r: 12, ry: 8 }, { x: 46, y: 21, r: 12, ry: 8 }, { x: 30, y: 10, r: 12, ry: 7 }], LEAF.broad, 161, 0.4);
  outline(p);
  return p;
}

/** Silk-cotton (kapok): the landmark tree — plank buttresses fanning out at the foot, a straight
 *  pale trunk, a very broad, flat, layered crown spreading wider than the tree is tall. */
function kapok(): Pix {
  const p = new Pix(128, 112);
  const cx = 64;
  // buttress fins: lit and shadowed faces fanning out to both sides
  // outer fins first, inner ones over them; each fin a thin wedge with a dark crease on its far side
  const fins: [number, number, number][] = [[-26, 20, 4], [24, 18, 1], [-15, 28, 3], [14, 26, 2], [-6, 32, 4], [5, 30, 1]];
  for (const [dx, h, tone] of fins)
    for (let k = 0; k <= 30; k++) {
      const t = k / 30;
      const x = Math.round(cx + dx * t);
      const yTop = Math.round(112 - h * (1 - t) - 2);
      for (let w = 0; w < 3; w++) for (let y = yTop + w; y < 112; y++) p.put(x + (dx < 0 ? w : -w), y, KAPOK_BARK[Math.max(0, tone - (w === 2 ? 2 : 0))]);
    }
  trunk(p, cx, 40, 104, 7, KAPOK_BARK);
  // big horizontal limbs carrying the crown layers
  for (const [y, len] of [[44, 50], [36, 42]] as const) for (const s of [-1, 1]) for (let k = 0; k < len; k++) {
    p.put(cx + s * (3 + k), y - Math.round(k * 0.18), KAPOK_BARK[2]);
    p.put(cx + s * (3 + k), y + 1 - Math.round(k * 0.18), KAPOK_BARK[1]);
  }
  const blobs: Blob[] = [];
  for (let i = -5; i <= 5; i++) blobs.push({ x: cx + i * 11, y: 30 + Math.abs(i) * 0.8 - (Math.abs(i) > 3 ? 2 : 0), r: 12, ry: 8 });
  for (let i = -3; i <= 3; i++) blobs.push({ x: cx + i * 12, y: 18 + Math.abs(i), r: 11, ry: 7 });
  blobs.push({ x: cx, y: 10, r: 18, ry: 6 });
  canopy(p, blobs, LEAF.broad, 162, 0.45);
  outline(p);
  return p;
}

/** Baobab: a very fat, flat-topped bottle trunk, a small flat crown of stubby bare branches with
 *  sparse leaf tufts well above eye level. Grey-brown bark, darker than the old pink, so it sits in
 *  the same light as the other trees (a big light surface caught the dusk light). */
function baobab(): Pix {
  const p = new Pix(96, 96);
  const cx = 48;
  const top = 40;
  for (let y = top; y < 96; y++) {
    const t = (y - top) / 56;
    // a barrel: wide almost to the top, slight waist near the foot, a flared root at the ground
    const half = Math.round(15 + Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.5) * 7 - (t > 0.8 ? (t - 0.8) * 10 : 0) + (y > 92 ? 3 : 0));
    for (let x = cx - half; x <= cx + half; x++) {
      const lx = (x - cx) / half;
      // round shading across the trunk + vertical folds
      let v = 0.62 - lx * 0.32 - lx * lx * 0.18 + (Math.sin(x * 0.8) > 0.8 ? -0.12 : 0);
      if (y < top + 2) v -= 0.1;
      p.put(x, y, pick(BAOBAB_BARK, clamp01(v), x, y, 0.35));
    }
  }
  // stubby branches: thick short stems from the flat top, splitting once
  const r = rng(163);
  const tips: [number, number][] = [];
  for (let i = 0; i < 7; i++) {
    const x0 = cx - 13 + i * 4.3;
    const a = -Math.PI / 2 + (i - 3) * 0.32;
    const len = 9 + r() * 6;
    let x = x0;
    let y = top + 1;
    for (let k = 0; k < len; k++) {
      x += Math.cos(a) * 1.0;
      y += Math.sin(a) * 1.0;
      const w = k < len * 0.5 ? 3 : 2;
      for (let d = 0; d < w; d++) p.put(Math.round(x) + d - 1, Math.round(y), BAOBAB_BARK[d === 0 ? 3 : 2]);
    }
    for (const s of [-1, 1]) {
      let bx = x;
      let by = y;
      for (let k = 0; k < 6; k++) {
        bx += s * 0.9;
        by -= 0.6;
        p.put(Math.round(bx), Math.round(by), BAOBAB_BARK[2]);
      }
      tips.push([bx, by]);
    }
  }
  // sparse leaf tufts at the branch tips: a flat, broken crown
  const blobs: Blob[] = tips.filter((_, i) => i % 2 === 0 || r() < 0.4).map(([x, y]) => ({ x, y: y - 1, r: 4 + r() * 2, ry: 3 }));
  canopy(p, blobs, LEAF.broad, 164, 0.6);
  outline(p);
  return p;
}

/** Banana clump: several pseudo-stems, big torn paddle leaves arching out, a hanging bunch. */
function banana(): Pix {
  const p = new Pix(48, 48);
  for (const [cx, top] of [[20, 20], [28, 18], [24, 24]] as const) for (let y = top; y < 48; y++) for (let x = cx - 1; x <= cx + 1; x++) p.put(x, y, BANANA[x === cx - 1 ? 3 : 2]);
  const leaves: [number, number, number, number][] = [[20, 20, -2.6, 16], [20, 20, -1.9, 14], [28, 18, -0.6, 17], [28, 18, -1.2, 15], [24, 24, -2.9, 14], [24, 24, -0.2, 14], [28, 18, -2.2, 12]];
  for (const [x0, y0, a, len] of leaves)
    for (let s = 0; s < len; s++) {
      const t = s / len;
      const x = x0 + Math.cos(a) * s;
      const y = y0 + Math.sin(a) * s * 0.9 + t * t * 7;
      const half = Math.round(Math.sin(t * Math.PI) * 3.2);
      for (let k = -half; k <= half; k++) {
        if ((s + k) % 7 === 0 && Math.abs(k) > 1) continue; // tears
        const nx = -Math.sin(a);
        const ny = Math.cos(a);
        p.put(Math.round(x + nx * k), Math.round(y + ny * k * 0.8), BANANA[Math.min(5, Math.max(0, 3 + (k > 0 ? 1 : -1) - Math.floor(t * 2)))]);
      }
    }
  for (let y = 26; y < 31; y++) for (let x = 29; x < 32; x++) p.put(x, y, hex(y % 2 ? '#7a8a2a' : '#9aa634'));
  outline(p);
  return p;
}

/** Areca (betel-nut) palm: a very slender straight ringed trunk, a small tuft crown. */
function areca(): Pix {
  const p = new Pix(32, 112);
  const top = palmTrunk(p, 16, 26, 112, 2, 2, PALM_TRUNK);
  // the smooth green crownshaft
  for (let y = top.y - 2; y < top.y + 8; y++) for (let x = top.x - 1; x <= top.x + 1; x++) p.put(x, y, FROND[x === top.x - 1 ? 4 : 3]);
  for (let i = 0; i < 9; i++) frond(p, top.x, top.y - 2, -Math.PI - 0.2 + (i / 8) * (Math.PI + 0.4), 11 + (i % 2) * 2, 8, FROND, 1);
  softOutline(p);
  return p;
}

/** Banyan: a braided trunk of fused roots, a low wide crown, curtains of aerial roots. */
function banyan(): Pix {
  const p = new Pix(128, 104);
  const r = rng(171);
  for (let y = 50; y < 104; y++) {
    const t = (104 - y) / 54;
    const half = 7 + (1 - t) ** 3 * 13 + t * t * 5;
    for (let x = Math.floor(64 - half); x <= 64 + half; x++) {
      const s = Math.sin(x * 0.9 + Math.sin(y * 0.16) * 2.2);
      if (y > 92 && s < -0.7) continue;
      p.put(x, y, BARK_GREY2[Math.max(0, Math.min(4, Math.round(2 + s * 1.2 - (x - 64) / 14)))]);
    }
  }
  // limbs
  for (const [dx, len] of [[-1, 40], [-0.55, 30], [0.5, 32], [1, 42]] as const)
    for (let s = 0; s < len; s++) for (let k = -2; k <= 1; k++) p.put(Math.round(64 + dx * s), Math.round(58 - s * 0.55 + k), BARK_GREY2[k < 0 ? 3 : 1]);
  const blobs: Blob[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    blobs.push({ x: 64 + Math.cos(a) * (30 + r() * 20), y: 32 + Math.sin(a) * (10 + r() * 9), r: 11 + r() * 6, ry: 8 + r() * 4 });
  }
  blobs.push({ x: 64, y: 28, r: 36, ry: 20 });
  canopy(p, blobs, ramp('#1d3324', '#2b4a2e', '#3d6638', '#558246', '#749f55', '#96b968'), 171, 0.45);
  outline(p);
  // aerial roots hang in front of the trunk, below the leaves
  for (let i = 0; i < 34; i++) {
    const x = 18 + Math.floor(r() * 92);
    const len = 8 + Math.floor(r() * 26);
    let y = 46 + Math.floor(r() * 6);
    while (y > 30 && !p.alpha(x, y)) y--;
    for (let k = 0; k < len && y + k < 102; k++) if (k < len - 3 || k % 2 === 0) p.put(x, y + k, BARK_GREY2[i % 3 === 0 ? 3 : 1]);
  }
  return p;
}

/** Bamboo clump: jointed culms leaning out from one foot, light drooping leaf sprays. */
function bamboo(): Pix {
  const p = new Pix(48, 88);
  const r = rng(181);
  const culm = ramp('#3c4f26', '#566c33', '#728a43', '#91a657', '#adbd70');
  for (let i = 0; i < 9; i++) {
    const lean = (i - 4) * 0.085;
    const top = 8 + Math.abs(i - 4) * 4 + Math.floor(r() * 6);
    for (let y = 87; y > top; y--) {
      const t = (87 - y) / 80;
      const x = 24 + (i - 4) * 1.3 + lean * (87 - y) * (0.5 + t * 0.7);
      p.put(Math.round(x), y, y % 8 === 0 ? culm[4] : culm[1 + (i % 3)]);
      p.put(Math.round(x) + 1, y, y % 8 === 0 ? culm[2] : culm[i % 2]);
      if (t > 0.28 && r() < 0.5) {
        const s = r() < 0.5 ? -1 : 1;
        const n = 4 + Math.floor(r() * 5);
        for (let k = 1; k < n; k++) {
          p.put(Math.round(x + s * k), Math.round(y - 1 + k * k * 0.12), FROND[Math.min(5, 1 + Math.floor(r() * 4))]);
          if (k > 1) p.put(Math.round(x + s * k), Math.round(y + k * k * 0.12), FROND[1]);
        }
      }
    }
  }
  softOutline(p);
  return p;
}
const CHERRY_BARK = ramp('#241a1b', '#392a29', '#523d39', '#6c534b', '#856a5f');
const CHERRY_FLOWER = ramp('#9a6076', '#bd7f92', '#d79fac', '#e8bcc4', '#f3d5d8', '#fbeae9');
const MAPLE_RED = ramp('#3d1014', '#5f1a18', '#84291d', '#a83c22', '#c8562b', '#e07c3c');

/** A branch as a tapering line of bark. */
function branch(p: Pix, x0: number, y0: number, x1: number, y1: number, w: number, pal: Ramp): void {
  const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)));
  for (let i = 0; i <= n; i++) {
    const t = i / n, ww = Math.max(1, Math.round(w * (1 - t * 0.7))), x = Math.round(x0 + (x1 - x0) * t), y = Math.round(y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * 2);
    for (let k = 0; k < ww; k++) p.put(x + k, y, pal[k === 0 ? 3 : k === ww - 1 ? 1 : 2]);
  }
}

/** 0 spring, 1 summer, 2 autumn, 3 winter: only the trees in SEASONAL look different. */
export type TreeSeason = 0 | 1 | 2 | 3;
const CHERRY_LEAF = ramp('#20341f', '#304a28', '#446233', '#5b7d3e', '#78994d', '#98b562');
const CHERRY_RUST = ramp('#4a2618', '#6d3a20', '#92522a', '#b36e36', '#cb8d49', '#deac66');
const MAPLE_SPRING = ramp('#2c4420', '#42602a', '#5d7f35', '#7b9c42', '#9ab857', '#b9d073');
const MAPLE_SUMMER = ramp('#1c3220', '#2a4828', '#3b6031', '#507a3b', '#6b944a', '#89ae5e');

// weathered grey-brown, much lighter than the trunk: thin dark twigs vanish against roofs and evergreens
const TWIG = ramp('#4b4239', '#6a5f53', '#8a7d6e', '#a89a88', '#c0b3a0');
/** The same tree with its leaves down: each bough forks into finer and finer twigs. */
function bareTwigs(p: Pix, x: number, y: number, a: number, len: number, w: number, r: () => number): void {
  const x1 = x + Math.cos(a) * len, y1 = y + Math.sin(a) * len;
  branch(p, Math.round(x), Math.round(y), Math.round(x1), Math.round(y1), w, TWIG);
  if (len < 4) return;
  for (const s of [-1, 1]) bareTwigs(p, x1, y1, a + s * (0.32 + r() * 0.3), len * (0.62 + r() * 0.14), w > 2 ? 2 : 1, r);
}

/** Mountain cherry: dark forked trunk, wide loose clouds of pale pink with the boughs showing through, petals dropping; in leaf in summer, rust in autumn, bare in winter. */
function sakura(season: TreeSeason = 0): Pix {
  const p = new Pix(72, 72), r = rng(171), out = p.outline.bind(p);
  const trunkUp = () => { for (let y = 40; y < 72; y++) { const w = y > 68 ? 6 : 4, x0 = 34 + Math.round(Math.sin(y * 0.22) * 1.2) - (y > 68 ? 1 : 0); for (let k = 0; k < w; k++) p.put(x0 + k, y, CHERRY_BARK[y % 5 === 0 && k < w - 1 ? 1 : k === 0 ? 4 : k === w - 1 ? 0 : 2]); } };
  if (season === 3) {
    for (const [a, len] of [[-2.65, 13], [-2.05, 15], [-1.52, 13], [-1.05, 15], [-0.5, 13]] as const) bareTwigs(p, 36, 43, a, len, 4, r);
    trunkUp();
    return p;
  }
  const BLOSSOM = season === 0 ? CHERRY_FLOWER : season === 1 ? CHERRY_LEAF : CHERRY_RUST;
  canopy(p, [{ x: 36, y: 20, r: 17, ry: 12 }, { x: 18, y: 28, r: 13, ry: 9 }, { x: 54, y: 27, r: 13, ry: 9 }, { x: 26, y: 13, r: 12, ry: 8 }, { x: 47, y: 14, r: 12, ry: 8 }, { x: 11, y: 35, r: 8, ry: 5 }, { x: 62, y: 34, r: 8, ry: 5 }], BLOSSOM, 171, 0.6);
  // gaps between the clouds, then the boughs over them
  for (const [gx, gy] of [[29, 27], [45, 25], [21, 21], [51, 21]] as const) for (let k = 0; k < 7; k++) p.put(gx + Math.floor(r() * 6) - 3, gy + Math.floor(r() * 3) - 1, BLOSSOM[0]);
  out((c) => [c[0] * 0.68, c[1] * 0.58, c[2] * 0.66]);
  trunkUp();
  for (const [x, y, w] of [[17, 29, 3], [55, 28, 3], [28, 16, 3], [45, 17, 3]] as const) branch(p, 35, 43, x, y, w, CHERRY_BARK);
  for (let i = 0; i < 46; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()); const x = Math.round(36 + Math.cos(a) * d * 26), y = Math.round(24 + Math.sin(a) * d * 12); if (p.alpha(x, y)) { p.put(x, y, BLOSSOM[5]); p.put(x + 1, y, BLOSSOM[4]); } }
  if (season !== 1) for (const [x, y] of [[14, 46], [23, 52], [51, 47], [60, 55], [46, 60], [27, 63]] as const) p.put(x, y, BLOSSOM[4]); // petals, or the first leaves, coming down
  return p;
}

/** Japanese maple: low, several thin stems, flat layers of small leaves; fresh green, deep green, red, bare. */
function maple(season: TreeSeason = 2): Pix {
  const p = new Pix(52, 56), r = rng(172);
  const foot = () => { for (let y = 48; y < 56; y++) for (let k = 0; k < 4; k++) p.put(24 + k - (y > 53 && k === 0 ? 1 : 0), y, CHERRY_BARK[k === 0 ? 3 : k === 3 ? 0 : 2]); };
  if (season === 3) {
    for (const [a, len] of [[-2.35, 12], [-1.85, 14], [-1.4, 13], [-0.85, 12]] as const) bareTwigs(p, 26, 48, a, len, 3, r);
    foot();
    return p;
  }
  const MAPLE = season === 0 ? MAPLE_SPRING : season === 1 ? MAPLE_SUMMER : MAPLE_RED;
  const tiers: Blob[] = [{ x: 26, y: 11, r: 13, ry: 6 }, { x: 14, y: 20, r: 12, ry: 6 }, { x: 38, y: 19, r: 12, ry: 6 }, { x: 26, y: 26, r: 15, ry: 6 }, { x: 10, y: 31, r: 8, ry: 4 }, { x: 43, y: 30, r: 7, ry: 4 }];
  for (const [x1, y1, w] of [[13, 22, 3], [39, 21, 3], [26, 14, 3]] as const) branch(p, 25, 54, x1, y1, w, CHERRY_BARK);
  for (const [i, t] of tiers.entries()) {
    const layer = new Pix(52, 56);
    canopy(layer, [t], MAPLE, 172 + i * 7, 0.8);
    outline(layer);
    for (let y = 0; y < 56; y++) for (let x = 0; x < 52; x++) if (layer.alpha(x, y)) p.put(x, y, layer.get(x, y));
  }
  for (let i = 0; i < 40; i++) { const t = tiers[Math.floor(r() * tiers.length)], x = Math.round(t.x + (r() - 0.6) * t.r * 1.3), y = Math.round(t.y - r() * (t.ry ?? t.r) * 0.7); if (p.alpha(x, y)) p.put(x, y, MAPLE[5]); }
  foot();
  return p;
}
const WILLOW = ramp('#1f2e18', '#304a20', '#48662a', '#648535', '#86a647', '#abc663');

/** Weeping willow, the tree of canal banks (Suzhou, Edo's moats, the Grand Canal): a leaning forked trunk, a loose round head, and curtains of thin twigs hanging almost to the ground. */
function willow(): Pix {
  const p = new Pix(80, 80), r = rng(173);
  // the outline of the head at x; the twigs start at or inside it
  const crown = (x: number) => 7 + ((x - 40) / 33) ** 2 * 17;
  const twigs = (step: number, tone: number, drop: number, gap: number, inside: number) => {
    for (let x = 7; x <= 73; x += step) {
      if (r() < gap) continue;
      const y0 = crown(x) + inside * r(), out = (x - 40) / 33, len = drop * (0.66 + r() * 0.34) * (1 - Math.abs(out) * 0.2), swing = r() * 1.6 - 0.8;
      for (let i = 0; i < len; i++) {
        const t = i / len, px = Math.round(x + out * Math.sin(t * Math.PI * 0.5) * 4 + Math.sin(t * 3 + x) * swing), py = Math.round(y0 + i);
        if (py > 73) break;
        p.put(px, py, WILLOW[Math.max(0, Math.min(5, tone + (i % 5 === 0 ? 1 : 0) - (t > 0.8 ? 1 : 0) - (x > 54 ? 1 : 0)))]);
        // small leaves to one side of the twig, thinning out toward its tip
        if ((i + x) % 3 === 0 && t < 0.92) p.put(px + (i % 2 ? 1 : -1), py, WILLOW[Math.max(0, tone - (i % 2 ? 1 : 0))]);
      }
    }
  };
  twigs(2, 1, 54, 0.04, 10);
  for (let y = 30; y < 80; y++) { const w = y > 76 ? 7 : y > 60 ? 5 : 4, x0 = Math.round(41 - Math.sin((80 - y) * 0.05) * 4) - (y > 76 ? 1 : 0); for (let k = 0; k < w; k++) p.put(x0 + k, y, CHERRY_BARK[y % 6 === 0 && k < w - 1 ? 1 : k === 0 ? 3 : k === w - 1 ? 0 : 2]); }
  for (const [x, y, w] of [[20, 24, 3], [60, 25, 3], [33, 14, 3], [49, 15, 3]] as const) branch(p, 38, 38, x, y, w, CHERRY_BARK);
  canopy(p, [{ x: 40, y: 17, r: 22, ry: 11 }, { x: 24, y: 22, r: 13, ry: 9 }, { x: 57, y: 22, r: 13, ry: 9 }], WILLOW.slice(0, 5), 173, 0.9);
  twigs(2, 2, 46, 0.45, 12);
  twigs(3, 3, 42, 0.2, 7);
  twigs(4, 4, 30, 0.25, 4);
  softOutline(p);
  return p;
}
/** East Asian pine (black / red pine): a crooked trunk, foliage in flat separate layers with sky between them.
 * Needles lighter and bluer than grass, bark low in red (warm light turns a brown trunk brick-red). */
const PINE_NEEDLE = ramp('#1a3229', '#2a4d3c', '#3d6a4e', '#57875f', '#78a474', '#9fc08e');
const PINE_BARK = ramp('#282520', '#3c372e', '#524b3e', '#686050', '#7f7663');
function redPine(): Pix {
  const p = new Pix(64, 72);
  const mid = (y: number) => 33 + Math.sin((72 - y) * 0.085) * 5 - (72 - y) * 0.03; // the bend of the trunk
  for (const [y0, x, y, w] of [[52, 53, 44, 2], [44, 11, 38, 2], [34, 51, 28, 2], [27, 15, 22, 2]] as const) branch(p, Math.round(mid(y0)), y0, x, y, w, PINE_BARK);
  for (let y = 9; y < 72; y++) {
    const w = y > 69 ? 8 : y > 60 ? 5 : y > 34 ? 4 : 3, x0 = Math.round(mid(y)) - (w >> 1);
    for (let k = 0; k < w; k++) p.put(x0 + k, y, PINE_BARK[Math.max(0, (k === 0 ? 4 : k === w - 1 ? 1 : 3) - ((y * 7 + k * 3) % 5 === 0 ? 1 : 0))]);
  }
  const pads: Blob[][] = [
    [{ x: 52, y: 42, r: 10, ry: 4.4 }, { x: 45, y: 44, r: 7, ry: 3.2 }],
    [{ x: 12, y: 36, r: 11.5, ry: 4.8 }, { x: 22, y: 38, r: 8, ry: 3.6 }],
    [{ x: 50, y: 26, r: 13, ry: 5.2 }, { x: 40, y: 28, r: 8, ry: 3.8 }],
    [{ x: 14, y: 20, r: 13, ry: 5.4 }, { x: 25, y: 22, r: 8, ry: 3.8 }],
    [{ x: 34, y: 9, r: 17, ry: 6 }, { x: 23, y: 12, r: 10, ry: 4.4 }, { x: 47, y: 12, r: 10, ry: 4.4 }, { x: 35, y: 5, r: 9, ry: 4 }],
  ];
  pads.forEach((pad, i) => canopy(p, pad, PINE_NEEDLE, 181 + i, 0.5));
  softOutline(p);
  return p;
}
const BARK_GREY2 = ramp('#2e2a25', '#443e36', '#5c5448', '#776d5d', '#918674');

const SPRITES2: [string, () => Pix, [number, number]][] = [
  ['coconut', coconut, [64, 112]],
  ['oilpalm', oilPalm, [64, 80]],
  ['mangrove', mangrove, [64, 56]],
  ['kapok', kapok, [128, 112]],
  ['baobab', baobab, [96, 96]],
  ['banana', banana, [48, 48]],
  ['areca', areca, [32, 112]],
  ['banyan', banyan, [128, 104]],
  ['bamboo', bamboo, [48, 88]],
  ['sakura', sakura, [72, 72]],
  ['maple', maple, [52, 56]],
  ['willow', willow, [80, 80]],
  ['redpine', redPine, [64, 72]],
];

export interface TreeRect2 {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Left-to-right packing, bottoms on the atlas bottom. */
export const TREE2_RECTS: Record<string, TreeRect2> = (() => {
  const out: Record<string, TreeRect2> = {};
  let x = 0;
  for (const [id, , [w, h]] of SPRITES2) {
    out[id] = { x, y: TREE2_ATLAS_H - h, w, h };
    x += w + 2;
  }
  if (x - 2 > TREE2_ATLAS_W) throw new Error('tree atlas 2 overflow');
  return out;
})();

/** Trees that change with the season. The atlas starts with each one's best-known look (cherry in flower, maple in red); the game repaints them in place. */
const SEASONAL: Record<string, (season: TreeSeason) => Pix> = { sakura, maple };
/** The pictures to put over the atlas for a season, with the corner each one goes to. */
export const seasonalTrees = (season: TreeSeason): { id: string; x: number; y: number; pix: Pix }[] =>
  Object.entries(SEASONAL).map(([id, draw]) => ({ id, x: TREE2_RECTS[id].x, y: TREE2_RECTS[id].y, pix: draw(season) }));

export function paintTreeAtlas2(): Pix {
  const atlas = new Pix(TREE2_ATLAS_W, TREE2_ATLAS_H);
  for (const [id, fn] of SPRITES2) {
    const s = fn();
    const r = TREE2_RECTS[id];
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.alpha(x, y)) atlas.put(r.x + x, r.y + y, s.get(x, y));
  }
  return atlas;
}
