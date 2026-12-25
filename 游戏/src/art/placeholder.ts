// Procedural placeholder pixel art for every world surface. Deterministic (seeded),
// limited hand-tuned ramps, restrained ordered dithering, 16 texels per world unit.
import * as THREE from 'three';
import { Pix, type Ramp, type RGB, clamp01, hex, pick, ramp, rng, toTexture, valueNoise } from './pixel';
import type { PixCore } from './pixcore';

// ---------- palettes (dark -> light) ----------
const P = {
  cobble: ramp('#26232a', '#3d373d', '#574e4f', '#726660', '#8f8070', '#ab9a83', '#c6b498'),
  cobbleMortar: ramp('#18161b', '#221f25', '#2d2a2f'),
  moss: ramp('#1c2a1d', '#2b3f26', '#3e5530'),
  quay: ramp('#202128', '#33353e', '#4a4c54', '#63655f', '#7d7c72', '#999483', '#b4ad98'),
  wallStone: ramp('#1e1f25', '#30323a', '#454852', '#5d5f63', '#77766f', '#918d80'),
  algae: ramp('#10170f', '#1a2717', '#26381e', '#355026'),
  sandstone: ramp('#3d2f2a', '#5a4537', '#7a5e48', '#987657', '#b38f68', '#cba87d', '#ddc196'),
  plaster: ramp('#6a5649', '#8a705f', '#a98f79', '#c3aa90', '#d6c2a6', '#e6d6bb', '#efe5cf'),
  brick: ramp('#4a2420', '#6b3428', '#8a4632'),
  clapboard: ramp('#22191a', '#3a2622', '#55352a', '#714633', '#8d5a3f', '#a6714f'),
  timber: ramp('#1a1312', '#2c1f1b', '#423026', '#5a4232'),
  terracotta: ramp('#33171a', '#53231f', '#763425', '#97452c', '#b25a35', '#c97445', '#da9058'),
  slate: ramp('#161921', '#222632', '#303644', '#414958', '#56606c', '#6e7984', '#8893a0'),
  grass: ramp('#1b2d1f', '#264026', '#34572c', '#466f33', '#5c873b', '#76a046', '#93b85a'),
  sand: ramp('#6f5a44', '#8b7254', '#a68b66', '#bea27a', '#d2b98f', '#e2cda5'),
  earth: ramp('#1f1714', '#2f231d', '#433226', '#584331'),
  door: ramp('#1d1210', '#2f1d17', '#46291e', '#5e3826', '#764832'),
  iron: ramp('#0f1013', '#1b1c22', '#2a2c33', '#3e4048', '#5a5c64'),
  crate: ramp('#2b1d14', '#4a321f', '#6a4a2b', '#8a6239', '#a87c4b', '#c4985f'),
  hull: ramp('#141011', '#22191a', '#33241f', '#463128', '#5a4033'),
  leaf: ramp('#11201a', '#183021', '#22432a', '#2f5a31', '#43733a', '#5e8f43', '#7fab52'),
  bark: ramp('#1d1513', '#2e211b', '#433026', '#5a4232'),
};

import { paintAtlas } from './atlas';
import { crack, stoneBlocks } from './gen';
import { flameStrip, waterStrip } from './flipbooks';
import { paintPropAtlas } from './propAtlas';
import { sailcloth, shipHull } from './ships';
import { SP, adobe, brickPave, calcada, ashlar, azulejo, brick, canalTiles, bedrock, coralLime, coralRag, copperSheet, daub, laterite, makuti, matWeave, palisade, palmRib, panTile, salt, teakPanel, woodNeutral, earthBank, earthGround, flagstone, lattice, CN, cnBrick, cnRubble, enBrick, granite, tubeTile, limewash, pavers, poolWater, railing, screed, shutterWood, zellige } from './surfaces';
import { paintTreeAtlas } from './trees';
import { paintTreeAtlas2 } from './trees2';

// ---------- ground ----------
function cobble(): Pix {
  const S = 128;
  const p = new Pix(S, S);
  const r = rng(11);
  const G = 16; // stones per row (8 texels pitch)
  const pitch = S / G;
  const seeds: { x: number; y: number; tone: number; moss: boolean }[] = [];
  for (let j = 0; j < G; j++)
    for (let i = 0; i < G; i++)
      seeds.push({ x: (i + 0.5) * pitch + (r() - 0.5) * 3.2, y: (j + 0.5) * pitch + (r() - 0.5) * 3.2, tone: r(), moss: r() < 0.12 });
  const n = valueNoise(S, 4, 12);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      let d1 = 1e9;
      let d2 = 1e9;
      let best = 0;
      let bdx = 0;
      let bdy = 0;
      const ci = Math.floor(x / pitch);
      const cj = Math.floor(y / pitch);
      for (let dj = -2; dj <= 2; dj++)
        for (let di = -2; di <= 2; di++) {
          const ii = (ci + di + G) % G;
          const jj = (cj + dj + G) % G;
          const s = seeds[jj * G + ii];
          let dx = x + 0.5 - s.x;
          let dy = y + 0.5 - s.y;
          if (dx > S / 2) dx -= S;
          if (dx < -S / 2) dx += S;
          if (dy > S / 2) dy -= S;
          if (dy < -S / 2) dy += S;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < d1) {
            d2 = d1;
            d1 = d;
            best = jj * G + ii;
            bdx = dx;
            bdy = dy;
          } else if (d < d2) d2 = d;
        }
      const edge = d2 - d1;
      const s = seeds[best];
      if (edge < 1.3) {
        const m = s.moss && r() < 0.6 ? P.moss : P.cobbleMortar;
        p.set(x, y, pick(m, n(x, y) * 0.9, x, y));
        continue;
      }
      // light from upper-left (texture top = north): brighten toward (-x,-y)
      let v = 0.32 + s.tone * 0.38 + (n(x, y) - 0.5) * 0.12;
      v += (-bdx - bdy) * 0.028;
      if (edge < 2.4) v -= 0.12;
      if (edge > 4 && -bdx - bdy > 3) v += 0.08;
      p.set(x, y, pick(P.cobble, clamp01(v), x, y, 0.35));
    }
  return p;
}

function quayTop(): Pix {
  const p = stoneBlocks(128, 128, 16, 18, 34, P.quay, hex('#1a1b21'), 21, 0.5, 0.32);
  // a few iron rings / drain marks
  const r = rng(22);
  for (let i = 0; i < 6; i++) {
    const x = Math.floor(r() * 120) + 4;
    const y = Math.floor(r() * 120) + 4;
    p.set(x, y, P.quay[1]);
    p.set(x + 1, y, P.quay[1]);
  }
  return p;
}

/** Quay / retaining wall face; `wet` adds the algae band. v=0 (canvas bottom) = 0.6 below water. */
function wallStone(wet: boolean, seed: number): Pix {
  const W = 64;
  const H = 32;
  const p = stoneBlocks(W, H, 8, 10, 20, P.wallStone, hex('#16171c'), seed, 0.5, 0.36);
  if (wet) {
    const r = rng(seed + 5);
    const n = valueNoise(W, 8, seed + 6);
    for (let x = 0; x < W; x++) {
      const top = H - 11 - Math.floor(n(x, 0) * 3); // ragged waterline (≈ y = +0.05 world)
      for (let y = top; y < H; y++) {
        const k = (y - top) / (H - top);
        const old = p.get(x, y);
        const lum = (old[0] + old[1] + old[2]) / 765;
        p.set(x, y, pick(P.algae, clamp01(lum * 1.4 - k * 0.3 + (r() - 0.5) * 0.1), x, y, 0.5));
      }
      // drip streaks
      if (r() < 0.18) for (let y = top - 1 - Math.floor(r() * 5); y < top; y++) p.set(x, y, P.algae[2]);
    }
  }
  return p;
}

function grass(): Pix {
  const S = 64;
  const p = new Pix(S, S);
  const r = rng(31);
  const n = valueNoise(S, 4, 32);
  const m = valueNoise(S, 16, 33);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const v = 0.38 + (n(x, y) - 0.5) * 0.35 + (m(x, y) - 0.5) * 0.18;
      p.set(x, y, pick(P.grass, clamp01(v), x, y, 0.6));
    }
  // tufts: dark root + lighter blade tip
  for (let i = 0; i < 90; i++) {
    const x = Math.floor(r() * S);
    const y = Math.floor(r() * S);
    const h = 2 + Math.floor(r() * 2);
    for (let k = 0; k < h; k++) p.set(x, y - k, k === h - 1 ? P.grass[5] : P.grass[4]);
    p.set(x, y + 1, P.grass[1]);
    if (r() < 0.5) {
      p.set(x + 1, y - 1, P.grass[4]);
      p.set(x + 1, y, P.grass[1]);
    }
  }
  const flowers = [hex('#e8dfa8'), hex('#d9a1b0'), hex('#f1efe0')];
  for (let i = 0; i < 7; i++) {
    const x = Math.floor(r() * S);
    const y = Math.floor(r() * S);
    p.set(x, y, flowers[i % 3]);
    p.set(x, y + 1, P.grass[1]);
  }
  return p;
}

function sand(): Pix {
  const S = 64;
  const p = new Pix(S, S);
  const r = rng(41);
  const n = valueNoise(S, 4, 42);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const ripple = Math.sin(((x * 0.5 + y * 1.0) / S) * Math.PI * 2 * 5 + n(x, y) * 5);
      let v = 0.5 + (n(x, y) - 0.5) * 0.3 + (ripple > 0.75 ? 0.12 : ripple < -0.8 ? -0.1 : 0);
      if (r() < 0.03) v -= 0.25;
      if (r() < 0.015) v += 0.3;
      p.set(x, y, pick(P.sand, clamp01(v), x, y, 0.5));
    }
  return p;
}

/** Earth bank for grass/sand cell sides. v anchored at the top edge: top rows = turf lip. */
function earthSide(lip: Ramp): Pix {
  const W = 32;
  const H = 16;
  const p = new Pix(W, H);
  const r = rng(51);
  const n = valueNoise(W, 4, 52);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) p.set(x, y, pick(P.earth, clamp01(0.35 + (n(x, y) - 0.5) * 0.5 + (r() < 0.06 ? 0.4 : 0)), x, y, 0.5));
  for (let x = 0; x < W; x++) {
    const d = 2 + Math.floor(r() * 3);
    for (let y = 0; y < d; y++) p.set(x, y, y === 0 ? lip[lip.length - 2] : y === d - 1 ? lip[1] : lip[3]);
  }
  return p;
}

// ---------- building surfaces ----------
function plaster(): Pix {
  const S = 64;
  const p = new Pix(S, S);
  const r = rng(61);
  const n = valueNoise(S, 4, 62);
  const m = valueNoise(S, 16, 63);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const v = 0.62 + (n(x, y) - 0.5) * 0.22 + (m(x, y) - 0.5) * 0.1;
      p.set(x, y, pick(P.plaster, clamp01(v), x, y, 0.5));
    }
  // spalled patches revealing brick
  for (let k = 0; k < 2; k++) {
    const cx = Math.floor(r() * S);
    const cy = Math.floor(r() * S);
    for (let y = -4; y <= 4; y++)
      for (let x = -6; x <= 6; x++) {
        if ((x * x) / 36 + (y * y) / 16 > 1 - r() * 0.3) continue;
        const bx = cx + x;
        const by = cy + y;
        const mortar = by % 3 === 0 || (bx + (Math.floor(by / 3) % 2) * 3) % 6 === 0;
        p.set(bx, by, mortar ? P.plaster[2] : P.brick[(bx + by) % 3 === 0 ? 2 : 1]);
      }
  }
  for (let i = 0; i < 3; i++) crack(p, r, P.plaster[2], 5 + Math.floor(r() * 5));
  return p;
}

function sandstone(): Pix {
  return stoneBlocks(64, 64, 8, 12, 22, P.sandstone, hex('#2c221e'), 71, 0.55, 0.3);
}

function clapboard(): Pix {
  const S = 64;
  const p = new Pix(S, S);
  const r = rng(81);
  const plankH = 5;
  for (let y = 0; y < S; y++) {
    const row = Math.floor(y / plankH);
    const ly = y % plankH;
    const tone = rng(500 + row)();
    const seam = Math.floor(rng(900 + row)() * S);
    for (let x = 0; x < S; x++) {
      let v = 0.45 + (tone - 0.5) * 0.2 + Math.sin(x * 0.35 + row * 3) * 0.04;
      if (ly === 0) v += 0.18;
      if (ly === plankH - 1) v = 0.05;
      if (x === seam) v = 0.1;
      if (r() < 0.03) v -= 0.1;
      p.set(x, y, pick(P.clapboard, clamp01(v), x, y, 0.4));
    }
  }
  for (let i = 0; i < 5; i++) {
    const x = Math.floor(r() * S);
    const y = Math.floor(r() / plankH * S) * plankH + 2;
    p.set(x, y, P.clapboard[1]);
    p.set(x + 1, y, P.clapboard[0]);
  }
  return p;
}

function timberBeam(): Pix {
  const p = new Pix(16, 16);
  const r = rng(91);
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) p.set(x, y, pick(P.timber, clamp01(0.55 + Math.sin(y * 1.3 + x * 0.1) * 0.15 + (r() - 0.5) * 0.15), x, y, 0.4));
  return p;
}

function roofTiles(kind: 'terracotta' | 'slate'): Pix {
  const S = 64;
  const p = new Pix(S, S);
  const r = rng(kind === 'slate' ? 101 : 111);
  const pal = kind === 'slate' ? P.slate : P.terracotta;
  const tileW = kind === 'slate' ? 8 : 6;
  const rowH = kind === 'slate' ? 6 : 8;
  // canvas top = ridge side (v up the slope); rows overlap downward
  for (let y = 0; y < S; y++) {
    const row = Math.floor(y / rowH);
    const ly = y % rowH;
    const off = (row % 2) * Math.floor(tileW / 2);
    for (let x = 0; x < S; x++) {
      const col = Math.floor((x + off) / tileW);
      const lx = (x + off) % tileW;
      const tone = rng(row * 131 + col * 7 + (kind === 'slate' ? 3 : 0))();
      let v = 0.4 + (tone - 0.5) * 0.3;
      if (kind === 'terracotta') {
        // barrel profile: bright left-centre, dark right edge
        v += [0.02, 0.16, 0.2, 0.1, -0.04, -0.2][lx] ?? 0;
      } else {
        if (lx === 0) v -= 0.25;
        if (lx === 1) v += 0.08;
      }
      if (ly === rowH - 1) v -= 0.3; // shadow under the overlapping row
      if (ly === rowH - 2) v -= 0.08;
      if (ly === 0) v += 0.1;
      if (tone > 0.93) v -= 0.15;
      p.set(x, y, pick(pal, clamp01(v), x, y, 0.35));
    }
  }
  // lichen speckle
  const lichen = kind === 'slate' ? hex('#7d8460') : hex('#8a8a55');
  for (let i = 0; i < 14; i++) p.set(Math.floor(r() * S), Math.floor(r() * S), lichen);
  return p;
}

// ---------- decals ----------
export const DECAL = {
  door: { w: 16, h: 32 },
  window: { w: 12, h: 16 },
  shutteredWindow: { w: 20, h: 16 },
};

function door(): Pix {
  const { w, h } = DECAL.door;
  const p = new Pix(w, h);
  const frame = P.sandstone[2];
  const frameHi = P.sandstone[4];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const inside = x >= 2 && x < w - 2 && y >= 3;
      // arch top
      const ax = x - (w - 1) / 2;
      const archTop = 3 + Math.round(Math.max(0, Math.abs(ax) - 3) * 0.6);
      if (!inside || y < archTop) {
        p.set(x, y, x === 0 || y === 0 ? frameHi : frame);
        continue;
      }
      const plank = Math.floor((x - 2) / 3);
      let v = 0.5 + ((plank * 37) % 5) * 0.06;
      if ((x - 2) % 3 === 0) v = 0.12;
      if (y === 12 || y === 24) v = 0.0; // iron straps
      p.set(x, y, pick(P.door, clamp01(v), x, y, 0.3));
    }
  // straps highlight + handle
  for (let x = 3; x < w - 3; x++) {
    p.set(x, 11, P.iron[3]);
    p.set(x, 23, P.iron[3]);
  }
  p.set(w - 5, 18, hex('#c9a45a'));
  p.set(w - 5, 19, P.iron[1]);
  // threshold
  for (let x = 1; x < w - 1; x++) p.set(x, h - 1, P.sandstone[1]);
  return p;
}

/** Window decal + matching emissive mask (glass glows warm, frame stays dark). */
function windowDecal(shutters: boolean, shutterColor: string): { color: Pix; emissive: Pix } {
  const { w, h } = shutters ? DECAL.shutteredWindow : DECAL.window;
  const c = new Pix(w, h);
  const e = new Pix(w, h);
  e.fill([0, 0, 0]);
  const ox = shutters ? 4 : 0;
  const frame = P.timber[2];
  const frameHi = P.timber[3];
  const sill = P.sandstone[5];
  const glass = ramp('#121826', '#1c2638', '#2b3a52', '#41557a');
  const warm = ramp('#6b2e10', '#c2621f', '#f2a142', '#ffd58a');
  const sh = ramp(shutterColor, shutterColor);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (shutters && (x < ox || x >= w - ox)) {
        // louvred shutters
        const lx = x < ox ? x : w - 1 - x;
        const base = hex(shutterColor);
        const dark: RGB = [base[0] * 0.55, base[1] * 0.55, base[2] * 0.55];
        const hi: RGB = [Math.min(255, base[0] * 1.25), Math.min(255, base[1] * 1.25), Math.min(255, base[2] * 1.25)];
        const col = y === 0 || y === h - 1 || lx === 0 ? dark : y % 3 === 0 ? dark : y % 3 === 1 ? hi : sh[0];
        c.set(x, y, col);
        continue;
      }
      const lx = x - ox;
      const W = w - 2 * ox;
      if (y === h - 1 || y === h - 2) {
        c.set(x, y, y === h - 2 ? sill : P.sandstone[3]);
        continue;
      }
      if (lx === 0 || lx === W - 1 || y === 0 || y === 1) {
        c.set(x, y, y === 0 ? frameHi : frame);
        continue;
      }
      const mull = lx === Math.floor(W / 2) || y === 7;
      if (mull) {
        c.set(x, y, frame);
        continue;
      }
      // glass: diagonal sheen
      const sheen = (lx + y) % 7 === 0 && y < 7 ? 3 : y < 7 ? 1 : 0;
      c.set(x, y, glass[sheen]);
      // emissive: warm gradient, brighter near top-left, a curtain shadow at right edge
      let v = 0.75 - y * 0.03 + (lx < 3 ? 0.15 : 0);
      if (lx >= W - 3) v -= 0.35;
      e.set(x, y, pick(warm, clamp01(v), x, y, 0.5));
    }
  return { color: c, emissive: e };
}

// ---------- props ----------
function crate(): Pix {
  const S = 12;
  const p = new Pix(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const border = x < 2 || y < 2 || x >= S - 2 || y >= S - 2;
      const diag = Math.abs(x - (S - 1 - y)) <= 0;
      let v = 0.5 + (Math.floor(y / 3) % 2) * 0.08;
      if (!border && y % 3 === 0) v = 0.2;
      if (border) v = x === 0 || y === 0 ? 0.85 : x === S - 1 || y === S - 1 ? 0.25 : 0.7;
      if (diag && !border) v = 0.78;
      p.set(x, y, pick(P.crate, clamp01(v), x, y, 0.3));
    }
  for (const [x, y] of [[1, 1], [S - 2, 1], [1, S - 2], [S - 2, S - 2]]) p.set(x, y, P.iron[2]);
  return p;
}

function barrelSide(): Pix {
  const W = 32;
  const H = 12;
  const p = new Pix(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const stave = x % 4;
      let v = 0.5 + [0.1, 0.18, 0.05, -0.12][stave] + Math.sin(Math.floor(x / 4) * 2.1) * 0.06;
      if (y === 0 || y === H - 1) v -= 0.2;
      p.set(x, y, pick(P.crate, clamp01(v), x, y, 0.3));
      if (y === 2 || y === H - 3) p.set(x, y, P.iron[x % 4 === 1 ? 4 : 2]);
    }
  return p;
}

function barrelLid(): Pix {
  const S = 12;
  const p = new Pix(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const d = Math.hypot(x - 5.5, y - 5.5);
      const v = d > 5 ? 0.15 : 0.5 + (Math.floor(x / 3) % 2) * 0.1 - (x % 3 === 0 ? 0.15 : 0);
      p.set(x, y, d > 5.2 ? P.iron[2] : pick(P.crate, clamp01(v), x, y, 0.3));
    }
  return p;
}

function iron(): Pix {
  const p = new Pix(8, 8);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) p.set(x, y, P.iron[x === 1 ? 3 : x === 6 ? 0 : (x + y) % 5 === 0 ? 2 : 1]);
  return p;
}

function lanternGlass(): { color: Pix; emissive: Pix } {
  const c = new Pix(8, 8);
  const e = new Pix(8, 8);
  const warm = ramp('#a2451a', '#e98a33', '#ffc56b', '#fff0c4');
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const fr = x === 0 || x === 7 || y === 0 || y === 7;
      c.set(x, y, fr ? P.iron[1] : hex('#d8b878'));
      const d = Math.hypot(x - 3.5, y - 4);
      e.set(x, y, fr ? [0, 0, 0] : pick(warm, clamp01(1 - d / 4.5), x, y, 0.5));
    }
  return { color: c, emissive: e };
}

function awning(color: string): Pix {
  const S = 16;
  const p = new Pix(S, S);
  const a = hex(color);
  const aDark: RGB = [a[0] * 0.65, a[1] * 0.65, a[2] * 0.65];
  const cream = hex('#e7dcc2');
  const creamDark = hex('#b9ab8e');
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const stripe = Math.floor(x / 4) % 2 === 0;
      const fold = y % 8 === 7;
      p.set(x, y, stripe ? (fold ? aDark : a) : fold ? creamDark : cream);
    }
  // scalloped lower edge (canvas bottom rows) -> transparent
  for (let x = 0; x < S; x++) {
    const lx = x % 4;
    const cut = lx === 0 || lx === 3 ? 2 : 0;
    for (let y = S - cut; y < S; y++) p.set(x, y, [0, 0, 0], 0);
  }
  return p;
}

function hullPlanks(): Pix {
  const W = 32;
  const H = 32;
  const p = new Pix(W, H);
  const r = rng(131);
  const stripe = ramp('#1f4b52', '#2f6a6c', '#4b8a83');
  for (let y = 0; y < H; y++) {
    const row = Math.floor(y / 4);
    const tone = rng(row + 77)();
    for (let x = 0; x < W; x++) {
      // canvas top = gunwale (v anchored at deck)
      if (y < 4) {
        p.set(x, y, y === 0 ? stripe[2] : y === 3 ? stripe[0] : stripe[1]);
        continue;
      }
      let v = 0.4 + (tone - 0.5) * 0.3;
      if (y % 4 === 3) v = 0.05;
      if (y % 4 === 0) v += 0.15;
      if (r() < 0.04) v -= 0.15;
      p.set(x, y, pick(P.hull, clamp01(v), x, y, 0.4));
    }
  }
  return p;
}

function deck(): Pix {
  const S = 32;
  const p = new Pix(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const plank = Math.floor(y / 4);
      let v = 0.5 + (rng(plank + 300)() - 0.5) * 0.25;
      if (y % 4 === 3) v = 0.15;
      if ((x + plank * 11) % 32 === 0) v = 0.2;
      p.set(x, y, pick(P.crate, clamp01(v), x, y, 0.4));
    }
  return p;
}

// ---------- registry ----------
export interface ArtSet {
  cobble: THREE.Texture;
  quay: THREE.Texture;
  wallDry: THREE.Texture;
  wallWet: THREE.Texture;
  grass: THREE.Texture;
  sand: THREE.Texture;
  grassSide: THREE.Texture;
  sandSide: THREE.Texture;
  plaster: THREE.Texture;
  sandstone: THREE.Texture;
  clapboard: THREE.Texture;
  timber: THREE.Texture;
  terracotta: THREE.Texture;
  slate: THREE.Texture;
  door: THREE.Texture;
  window: THREE.Texture;
  windowEmissive: THREE.Texture;
  shuttered: THREE.Texture;
  shutteredEmissive: THREE.Texture;
  crate: THREE.Texture;
  barrelSide: THREE.Texture;
  barrelLid: THREE.Texture;
  iron: THREE.Texture;
  lanternGlass: THREE.Texture;
  lanternEmissive: THREE.Texture;
  awningRed: THREE.Texture;
  awningBlue: THREE.Texture;
  awningGreen: THREE.Texture;
  hull: THREE.Texture;
  deck: THREE.Texture;
  // regional surfaces
  limewash: THREE.Texture;
  ashlar: THREE.Texture;
  brick: THREE.Texture;
  adobe: THREE.Texture;
  canal: THREE.Texture;
  glazed: THREE.Texture;
  screed: THREE.Texture;
  pavers: THREE.Texture;
  earth: THREE.Texture;
  earthSide: THREE.Texture;
  flagstone: THREE.Texture;
  calcada: THREE.Texture;
  brickpave: THREE.Texture;
  sailcloth: THREE.Texture;
  shipHull: THREE.Texture;
  /** flipbook strips (src/art/flipbooks.ts): fountain water, brazier flame + its emissive */
  waterStrip: THREE.Texture;
  flameStrip: THREE.Texture;
  flameEmissive: THREE.Texture;
  /** shared atlas of prop definition parts (src/art/propAtlasLayout.ts) */
  propAtlas: THREE.Texture;
  shutter: THREE.Texture;
  railing: THREE.Texture;
  lattice: THREE.Texture;
  azulejo: THREE.Texture;
  zellige: THREE.Texture;
  /** Swahili coast: coral rag, weathered lime plaster, makuti thatch, plaited mat */
  coralRag: THREE.Texture;
  /** bare rock for cliffs and domes */
  bedrock: THREE.Texture;
  coralLime: THREE.Texture;
  salt: THREE.Texture;
  makuti: THREE.Texture;
  mat: THREE.Texture;
  /** Malabar coast: laterite, old flat pan tiles, copper sheet, carved teak panels */
  laterite: THREE.Texture;
  panTile: THREE.Texture;
  copper: THREE.Texture;
  teakPanel: THREE.Texture;
  /** forest coast of Guinea and Kongo: daub, palm-rib panels, stake palisade */
  daub: THREE.Texture;
  palmRib: THREE.Texture;
  palisade: THREE.Texture;
  /** southern Fujian: banded red brick, brick-and-granite rubble, granite slabs, tube tiles (red, grey) */
  cnBrick: THREE.Texture;
  cnRubble: THREE.Texture;
  granite: THREE.Texture;
  cnTile: THREE.Texture;
  cnTileGrey: THREE.Texture;
  /** London brick in Flemish bond */
  enBrick: THREE.Texture;
  /** neutral light wood for tinted woodwork (see surfaces.ts woodNeutral) */
  wood: THREE.Texture;
  pool: THREE.Texture;
  /** openings / ornament atlas (see art/atlas.ts) */
  openings: THREE.Texture;
  openingsEmissive: THREE.Texture;
  /** tree billboard atlas (see art/trees.ts) */
  trees: THREE.Texture;
  /** tropical tree atlas (see art/trees2.ts) */
  trees2: THREE.Texture;
}

export function makeArt(): ArtSet {
  const w = (p: Pix) => toTexture(p, { world: true });
  const d = (p: PixCore) => toTexture(p);
  const win = windowDecal(false, '#000000');
  const shut = windowDecal(true, '#3d6a6a');
  const lg = lanternGlass();
  const atlas = paintAtlas();
  const flame = flameStrip();
  return {
    cobble: w(cobble()),
    quay: w(quayTop()),
    wallDry: w(wallStone(false, 151)),
    wallWet: w(wallStone(true, 152)),
    grass: w(grass()),
    sand: w(sand()),
    grassSide: w(earthSide(P.grass)),
    sandSide: w(earthSide(P.sand)),
    plaster: w(plaster()),
    sandstone: w(sandstone()),
    clapboard: w(clapboard()),
    timber: w(timberBeam()),
    terracotta: w(roofTiles('terracotta')),
    slate: w(roofTiles('slate')),
    door: d(door()),
    window: d(win.color),
    windowEmissive: d(win.emissive),
    shuttered: d(shut.color),
    shutteredEmissive: d(shut.emissive),
    crate: d(crate()),
    barrelSide: w(barrelSide()),
    barrelLid: d(barrelLid()),
    iron: w(iron()),
    lanternGlass: d(lg.color),
    lanternEmissive: d(lg.emissive),
    awningRed: w(awning('#9c3a2e')),
    awningBlue: w(awning('#2f5577')),
    awningGreen: w(awning('#46683a')),
    hull: w(hullPlanks()),
    deck: w(deck()),
    limewash: w(limewash()),
    ashlar: w(ashlar()),
    brick: w(brick()),
    adobe: w(adobe()),
    canal: w(canalTiles(P.terracotta, 301)),
    glazed: w(canalTiles(SP.glazed, 302, true)),
    screed: w(screed()),
    pavers: w(pavers()),
    earth: w(earthGround()),
    earthSide: w(earthBank()),
    flagstone: w(flagstone()),
    calcada: w(calcada()),
    brickpave: w(brickPave()),
    sailcloth: w(sailcloth()),
    shipHull: w(shipHull()),
    waterStrip: d(waterStrip()),
    flameStrip: d(flame.color),
    flameEmissive: d(flame.emissive),
    propAtlas: toTexture(paintPropAtlas()),
    shutter: w(shutterWood()),
    railing: w(railing()),
    lattice: w(lattice()),
    azulejo: w(azulejo()),
    zellige: w(zellige()),
    coralRag: w(coralRag()),
    bedrock: w(bedrock()),
    coralLime: w(coralLime()),
    salt: w(salt()),
    makuti: w(makuti()),
    mat: w(matWeave()),
    laterite: w(laterite()),
    panTile: w(panTile()),
    copper: w(copperSheet()),
    teakPanel: w(teakPanel()),
    daub: w(daub()),
    palmRib: w(palmRib()),
    palisade: w(palisade()),
    cnBrick: w(cnBrick()),
    cnRubble: w(cnRubble()),
    enBrick: w(enBrick()),
    granite: w(granite()),
    cnTile: w(tubeTile(CN.tile, 1031)),
    cnTileGrey: w(tubeTile(CN.grey, 1041)),
    wood: w(woodNeutral()),
    pool: w(poolWater()),
    openings: d(atlas.color),
    openingsEmissive: d(atlas.emissive),
    trees: d(paintTreeAtlas()),
    trees2: d(paintTreeAtlas2()),
  };
}
