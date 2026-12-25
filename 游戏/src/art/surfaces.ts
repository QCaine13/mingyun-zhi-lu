// Regional building / ground surfaces (world textures, 16 texels per unit, tileable).
// Neutral-light bases (limewash, shutter wood) are tinted per building with vertex colours,
// so one texture serves every tint without extra materials.
import { crack, layBlocks, stoneBlocks } from './gen';
import { Pix, type Ramp, type RGB, clamp01, hex, pick, ramp, rng, valueNoise } from './pixel';

export const SP = {
  lime: ramp('#7d786f', '#a29c90', '#c2bcae', '#d8d3c6', '#e7e3d8', '#f2efe7', '#faf8f2'),
  rubble: ramp('#4b4640', '#6c655b', '#8a8274'),
  ashlar: ramp('#3f3b35', '#615b51', '#857e70', '#a39b8a', '#bdb5a2', '#d2cbb8', '#e4dfcf'),
  brick: ramp('#3b1d17', '#5a2b1f', '#7a3b28', '#965034', '#ad6642', '#c27e56'),
  brickMortar: ramp('#9b8f80', '#b3a897', '#c8bfae'),
  adobe: ramp('#4f3125', '#6c4532', '#8a5b40', '#a5704f', '#bb8560', '#cd9a72', '#dcb08a'),
  earthGround: ramp('#4a3a2b', '#625039', '#7b6649', '#937c5a', '#a8916c', '#bba57f'),
  flag: ramp('#3a3a3a', '#55534e', '#716e66', '#8d897e', '#a6a194', '#bdb8aa', '#d0ccbe'),
  glazed: ramp('#0f2a22', '#1b4436', '#28604a', '#3a7d5c', '#5a9b70', '#86bb8c'),
  screed: ramp('#7a746a', '#958f83', '#ada79b', '#c2bdb1', '#d4d0c5'),
  pavers: ramp('#4a2318', '#683223', '#86442e', '#a0573a', '#b66a48', '#c98056'),
  wood: ramp('#5d5852', '#7a756d', '#96918a', '#b0aca5', '#c6c3bd'),
  iron: ramp('#0f1013', '#1b1c22', '#2a2c33', '#3e4048'),
  water: ramp('#123445', '#1b4b5e', '#2a6578', '#4b8d9b', '#8cc2c6'),
};

/** Heaped sea salt: coarse white grains, damp grey runnels down the slope, a few glints. */
export function salt(): Pix {
  const S = 64, p = new Pix(S, S), r = rng(211), n = valueNoise(S, 8, 212);
  const pal = ramp('#9aa3aa', '#b4bbbf', '#cbd0d0', '#dfe1dd', '#eeeeea', '#fbfaf6');
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const run = Math.sin(x * 0.59 + Math.sin(y * 0.2) * 1.4) > 0.86 ? -0.16 : 0;
      p.set(x, y, pick(pal, clamp01(0.66 + (n(x, y) - 0.5) * 0.34 + (r() - 0.5) * 0.3 + run), x, y, 0.5));
    }
  for (let i = 0; i < 90; i++) p.set(Math.floor(r() * S), Math.floor(r() * S), pal[i % 3 ? 5 : 1]);
  return p;
}

/** Lime-washed rubble wall: near-white neutral (tinted by vertex colour), soft blotches, brush marks. */
export function limewash(): Pix {
  const S = 64;
  const p = new Pix(S, S);
  const r = rng(201);
  const n = valueNoise(S, 4, 202);
  const m = valueNoise(S, 16, 203);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const stroke = Math.sin((y + Math.sin(x * 0.21) * 1.5) * 0.9) > 0.92 ? -0.05 : 0;
      const v = 0.72 + (n(x, y) - 0.5) * 0.2 + (m(x, y) - 0.5) * 0.08 + stroke;
      p.set(x, y, pick(SP.lime, clamp01(v), x, y, 0.45));
    }
  // a few spots where the wash has flaked off the rubble core
  for (let k = 0; k < 3; k++) {
    const cx = Math.floor(r() * S);
    const cy = Math.floor(r() * S);
    const rx = 2 + Math.floor(r() * 3);
    for (let y = -2; y <= 2; y++)
      for (let x = -rx; x <= rx; x++) {
        if ((x * x) / (rx * rx) + (y * y) / 4 > 1 - r() * 0.4) continue;
        p.set(cx + x, cy + y, SP.rubble[(x + y + 9) % 3]);
      }
  }
  for (let i = 0; i < 2; i++) crack(p, r, SP.lime[2], 4 + Math.floor(r() * 4));
  return p;
}

/** Pale dressed limestone (quoins, surrounds, ashlar walls). */
export function ashlar(): Pix {
  return stoneBlocks(64, 64, 8, 14, 26, SP.ashlar, hex('#5b554b'), 211, 0.6, 0.22);
}

/** Thin Mudéjar brick in running bond with wide light mortar. */
export function brick(): Pix {
  const W = 64;
  const H = 64;
  const p = new Pix(W, H);
  const r = rng(221);
  const { blocks, idAt } = layBlocks(W, H, 4, 10, 14, r);
  const n = valueNoise(W, 8, 222);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const b = blocks[idAt[y * W + x]];
      const lx = (x - b.x + W) % W;
      const ly = y - b.y;
      if (lx === 0 || ly === 0) {
        p.set(x, y, pick(SP.brickMortar, n(x, y), x, y, 0.5));
        continue;
      }
      let v = 0.35 + (b.tone - 0.5) * 0.45 + (n(x, y) - 0.5) * 0.1;
      if (ly === 1) v += 0.1;
      if (ly === b.h - 1) v -= 0.1;
      p.set(x, y, pick(SP.brick, clamp01(v), x, y, 0.4));
    }
  return p;
}

const row = (y: number) => Math.floor(y / 16) * 5;

/** Rammed-earth / mud plaster with formwork lifts and putlog holes. */
export function adobe(): Pix {
  const S = 64;
  const p = new Pix(S, S);
  const r = rng(231);
  const n = valueNoise(S, 4, 232);
  const m = valueNoise(S, 16, 233);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      let v = 0.55 + (n(x, y) - 0.5) * 0.25 + (m(x, y) - 0.5) * 0.12;
      const ly = y % 16;
      if (ly === 15 && (x + row(y)) % 9 > 1) v -= 0.08; // faint, broken lift joint

      if (r() < 0.05) v += 0.15; // straw / grit
      p.set(x, y, pick(SP.adobe, clamp01(v), x, y, 0.5));
    }
  // putlog holes along the lift joints
  for (let row = 0; row < 4; row++)
    for (let k = 0; k < 2; k++) {
      const x = (row * 23 + k * 32 + 7) % S;
      const y = row * 16 + 13;
      p.rect(x, y, 2, 2, SP.adobe[0]);
      p.set(x, y - 1, SP.adobe[2]);
    }
  return p;
}

/** Roof covering generator shared by the canal-tile looks: columns run down the slope. */
export function canalTiles(pal: Ramp, seed: number, glaze = false): Pix {
  const S = 64;
  const p = new Pix(S, S);
  const r = rng(seed);
  const tileW = 4;
  const rowH = 7;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const col = Math.floor(x / tileW);
      // cover rows are offset half a tile against channel rows
      const cover = col % 2 === 0;
      const yy = cover ? y : y + 3;
      const row = Math.floor(yy / rowH);
      const ly = ((yy % rowH) + rowH) % rowH;
      const lx = x % tileW;
      const tone = rng(row * 131 + col * 7 + seed)();
      let v = 0.46 + (tone - 0.5) * 0.24;
      v += cover ? ([0.04, 0.24, 0.16, -0.12][lx] ?? 0) : ([-0.36, -0.22, -0.22, -0.36][lx] ?? 0);
      if (cover && ly === rowH - 1) v -= 0.14; // lip of the overlapping tile
      if (cover && ly === 0) v += 0.06;
      if (glaze && cover && lx === 1 && ly < 3) v += 0.25;
      p.set(x, y, pick(pal, clamp01(v), x, y, 0.3));
    }
  }
  const lichen = glaze ? hex('#a9c79a') : hex('#8a8a55');
  for (let i = 0; i < 14; i++) p.set(Math.floor(r() * S), Math.floor(r() * S), lichen);
  return p;
}

/** Lime screed for flat roofs, roof terraces and plastered domes. */
export function screed(): Pix {
  const S = 32;
  const p = new Pix(S, S);
  const r = rng(241);
  const n = valueNoise(S, 4, 242);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) p.set(x, y, pick(SP.screed, clamp01(0.6 + (n(x, y) - 0.5) * 0.4 + (r() < 0.04 ? -0.2 : 0)), x, y, 0.5));
  crack(p, r, SP.screed[1], 6);
  return p;
}

/** Square baked-clay pavers (roof terraces, floors). */
export function pavers(): Pix {
  const S = 32;
  const p = new Pix(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const tx = Math.floor(x / 8);
      const ty = Math.floor(y / 8);
      const tone = rng(tx * 17 + ty * 131 + 5)();
      let v = 0.55 + (tone - 0.5) * 0.14 + (rng(x * 31 + y * 7)() - 0.5) * 0.08;
      if (x % 8 === 0 || y % 8 === 0) v = 0.3;
      else if (x % 8 === 1 || y % 8 === 1) v += 0.05;
      p.set(x, y, pick(SP.pavers, clamp01(v), x, y, 0.4));
    }
  return p;
}

/** Packed-earth street with cart ruts and pebbles. */
export function earthGround(): Pix {
  const S = 64;
  const p = new Pix(S, S);
  const r = rng(251);
  const n = valueNoise(S, 4, 252);
  const m = valueNoise(S, 16, 253);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      let v = 0.5 + (n(x, y) - 0.5) * 0.3 + (m(x, y) - 0.5) * 0.15;
      if (r() < 0.05) v -= 0.18;
      p.set(x, y, pick(SP.earthGround, clamp01(v), x, y, 0.5));
    }
  for (let i = 0; i < 40; i++) {
    const x = Math.floor(r() * S);
    const y = Math.floor(r() * S);
    p.set(x, y, SP.earthGround[5]);
    p.set(x, y + 1, SP.earthGround[1]);
  }
  return p;
}

/** Large limestone flags for plazas / church squares. */
export function flagstone(): Pix {
  return stoneBlocks(64, 64, 16, 14, 30, SP.flag, hex('#2e2d2a'), 261, 0.55, 0.3);
}

/** Vertical shutter boards, neutral light grey (tinted per building). */
export function shutterWood(): Pix {
  const p = new Pix(16, 16);
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      let v = 0.6 + Math.sin(x * 2.1) * 0.05;
      if (x % 4 === 0) v = 0.2;
      if (x % 4 === 1) v += 0.15;
      if (y % 8 === 7) v -= 0.25; // ledge
      p.set(x, y, pick(SP.wood, clamp01(v), x, y, 0.4));
    }
  return p;
}

/** Wrought-iron balcony railing (alpha cutout), 16 x 16: rails + bars + a scroll. */
export function railing(): Pix {
  const p = new Pix(16, 16);
  const c = (x: number, y: number, k: number) => p.put(x, y, SP.iron[k]);
  for (let x = 0; x < 16; x++) {
    c(x, 0, 3);
    c(x, 1, 1);
    c(x, 14, 2);
    c(x, 15, 1);
  }
  for (let y = 2; y < 14; y++) for (const x of [1, 5, 9, 13]) c(x, y, y % 5 === 0 ? 3 : 1);
  // small C-scrolls between bars
  for (const [x, y] of [[3, 4], [2, 5], [3, 6], [11, 9], [12, 10], [11, 11]]) c(x, y, 2);
  return p;
}

/** Turned-wood lattice (mashrabiya) with dark gaps; opaque. */
export function lattice(): Pix {
  const p = new Pix(16, 16);
  const wood = ramp('#2c1c12', '#4a3020', '#6a462c', '#8a5e3a');
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const gx = x % 4;
      const gy = y % 4;
      const bead = gx === 0 || gy === 0;
      const knob = gx === 0 && gy === 0;
      p.set(x, y, knob ? wood[3] : bead ? wood[gx === 0 ? 2 : 1] : (gx + gy) % 3 === 0 ? wood[0] : hex('#140c08'));
    }
  return p;
}

/** Polychrome glazed tile (Iberian azulejo, cuerda-seca style geometric). */
export function azulejo(): Pix {
  const p = new Pix(16, 16);
  const white = hex('#e8e2cf');
  const blue = hex('#2c4f86');
  const green = hex('#3c7a52');
  const amber = hex('#c98a2e');
  const line = hex('#3a2a20');
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const lx = x % 8;
      const ly = y % 8;
      const dx = Math.abs(lx - 3.5);
      const dy = Math.abs(ly - 3.5);
      let c: RGB = white;
      if (dx + dy < 2) c = amber;
      else if (dx + dy < 2.8) c = line;
      else if (dx + dy < 4.6) c = blue;
      else if (dx > 3 && dy > 3) c = green;
      if (lx === 0 || ly === 0) c = hex('#cfc8b4');
      p.set(x, y, c);
    }
  return p;
}

/** Cut-tile mosaic (zellige): eight-pointed stars on a white ground. */
export function zellige(): Pix {
  const p = new Pix(16, 16);
  const cols = [hex('#1f5e57'), hex('#2a3f78'), hex('#b8792c'), hex('#7a2a24')];
  const ground = hex('#e6e0cc');
  const grout = hex('#a9a28e');
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const lx = (x % 8) - 3.5;
      const ly = (y % 8) - 3.5;
      const cell = (Math.floor(x / 8) + Math.floor(y / 8) * 2) % 4;
      const sq = Math.max(Math.abs(lx), Math.abs(ly));
      const dia = (Math.abs(lx) + Math.abs(ly)) / 1.41;
      const star = Math.min(sq, dia);
      let c = ground;
      if (star < 2.2) c = cols[cell];
      else if (star < 2.9) c = grout;
      if (sq > 3.2 && Math.abs(Math.abs(lx) - Math.abs(ly)) < 0.6) c = cols[(cell + 2) % 4];
      p.set(x, y, c);
    }
  return p;
}

/** Still basin water (fountains, wells). */
export function poolWater(): Pix {
  const p = new Pix(16, 16);
  const n = valueNoise(16, 4, 271);
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const ripple = Math.sin((x + y * 0.5) * 0.9 + n(x, y) * 4);
      p.set(x, y, pick(SP.water, clamp01(0.45 + ripple * 0.12 + (ripple > 0.93 ? 0.35 : 0)), x, y, 0.5));
    }
  return p;
}

/** Earth bank for packed-earth cell sides (v anchored at the top edge). */
export function earthBank(): Pix {
  const W = 32;
  const H = 16;
  const p = new Pix(W, H);
  const r = rng(281);
  const n = valueNoise(W, 4, 282);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) p.set(x, y, pick(SP.adobe, clamp01(0.3 + (n(x, y) - 0.5) * 0.4 + (r() < 0.06 ? 0.3 : 0) + (y < 2 ? 0.3 : 0)), x, y, 0.5));
  return p;
}

/**
 * Two-tone sett paving for squares: small cream limestone setts with a sparse diagonal lattice of
 * grey basalt setts (one lozenge every 2 units). Subtle at gameplay zoom, clearly not cobble.
 */
export function calcada(): Pix {
  const S = 64;
  const p = new Pix(S, S);
  const n = valueNoise(S, 4, 291);
  const light = ramp('#6f685c', '#968e7e', '#b5ad9b', '#cbc4b2', '#dcd6c6');
  const dark = ramp('#4a4c50', '#5c5e61', '#6e6f70', '#808080');
  const joint = hex('#7d766a');
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = x >> 2;
      const j = y >> 2;
      const lx = x & 3;
      const ly = y & 3;
      if (lx === 3 || ly === 3) {
        p.set(x, y, joint);
        continue;
      }
      const basalt = (i + j) % 8 === 0 || (((i - j) % 8) + 8) % 8 === 0;
      const tone = rng(i * 37 + j * 101 + 7)();
      let v = 0.6 + (tone - 0.5) * 0.22 + (n(x, y) - 0.5) * 0.15;
      if (lx === 0 || ly === 0) v += 0.08;
      if (lx === 2 && ly === 2) v -= 0.08;
      p.set(x, y, pick(basalt ? dark : light, clamp01(v), x, y, 0.4));
    }
  return p;
}

/** Brick paving laid basket-weave in 2x2-unit panels framed by limestone kerb strips. */
export function brickPave(): Pix {
  const S = 32;
  const p = new Pix(S, S);
  const n = valueNoise(S, 4, 301);
  const kerb = ramp('#6d675b', '#8f8878', '#aca492', '#c4bca8');
  const mortar = hex('#5d4e42');
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      // kerb strip (3 texels) along the panel's west and north edges
      if (x < 3 || y < 3) {
        const edge = x === 0 || y === 0 ? 0.25 : x === 2 || y === 2 ? 0.85 : 0.6;
        p.set(x, y, pick(kerb, clamp01(edge + (n(x, y) - 0.5) * 0.2), x, y, 0.4));
        continue;
      }
      const px = x - 3;
      const py = y - 3;
      // 29x29 inner area: basket weave of 8x4 bricks in 8x8 blocks (last row/col trimmed)
      const bx = Math.floor(px / 8);
      const by = Math.floor(py / 8);
      const lx = px % 8;
      const ly = py % 8;
      const horiz = (bx + by) % 2 === 0;
      const a = horiz ? ly % 4 : lx % 4;
      const b = horiz ? lx : ly;
      if (a === 3 || b === 7) {
        p.set(x, y, mortar);
        continue;
      }
      const brickId = horiz ? bx * 7 + by * 13 + Math.floor(ly / 4) : bx * 7 + by * 13 + 3 + Math.floor(lx / 4);
      const tone = rng(brickId * 31 + 11)();
      let v = 0.48 + (tone - 0.5) * 0.4 + (n(x, y) - 0.5) * 0.1;
      if (a === 0) v += 0.1;
      p.set(x, y, pick(SP.brick, clamp01(v), x, y, 0.4));
    }
  return p;
}

// ---------------- Swahili coast (c. 1500) ----------------
// Coral rag walls, lime plaster weathered by the monsoons, makuti palm thatch, woven mats.
// Neutral-light bases where buildings tint them per variant (coral rag, lime); thatch and mats
// carry their own colour.
export const SW = {
  coral: ramp('#4e4a42', '#6c675c', '#8b8576', '#a7a090', '#bfb8a6', '#d3ccba', '#e3ddcd'),
  lime: ramp('#5f5d55', '#86837a', '#a9a59a', '#c6c2b6', '#dcd8cc', '#ebe8de', '#f6f4ec'),
  thatch: ramp('#2c2418', '#43382a', '#5c4d38', '#766449', '#8f7c5b', '#a8946d', '#bfab83'),
  mat: ramp('#4d3b22', '#6e5631', '#907244', '#ad8d58', '#c6a86e', '#dbc186'),
  dye: ramp('#3a1730', '#5a2443', '#7a3458'),
};

/** Living rock: one bare weathered face, no joints. Rain streaks run down it, a few cracks cross it. */
export function bedrock(): Pix {
  const S = 64;
  const p = new Pix(S, S);
  const r = rng(631);
  const broad = valueNoise(S, 16, 632);
  const fine = valueNoise(S, 4, 633);
  const pal = ramp('#47443f', '#5f5b55', '#77726a', '#8f8a80', '#a6a095', '#bab4a8', '#cbc6ba');
  // one tone per column, wandering a little: water stains
  const streak = valueNoise(S, 8, 634);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const w = Math.round(Math.sin((y / S) * Math.PI * 2) * 2);
      const v = 0.56 + (broad(x, y) - 0.5) * 0.42 + (fine(x, y) - 0.5) * 0.16 + (streak((x + w + S) % S, 5) - 0.5) * 0.3 + (r() < 0.04 ? -0.12 : 0);
      p.set(x, y, pick(pal, clamp01(v), x, y, 0.45));
    }
  // cracks: long, mostly upright, lit on one lip
  for (let i = 0; i < 5; i++) {
    let x = Math.floor(r() * S);
    const y0 = Math.floor(r() * S);
    const len = 18 + Math.floor(r() * 22);
    const lean = r() < 0.5 ? -1 : 1;
    for (let k = 0; k < len; k++) {
      if (r() < 0.32) x += lean;
      const px = ((x % S) + S) % S;
      const py = (y0 + k) % S;
      p.set(px, py, pal[0]);
      if (r() < 0.7) p.set((px + 1) % S, py, pal[5]);
    }
  }
  return p;
}

/** Coral rag: rounded lumps of fossil coral bedded in lime mortar, pitted faces, unplastered. */
export function coralRag(): Pix {
  const S = 64;
  const p = new Pix(S, S);
  const r = rng(611);
  const n = valueNoise(S, 8, 612);
  // mortar bed
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) p.set(x, y, pick(SW.lime, clamp01(0.62 + (n(x, y) - 0.5) * 0.2), x, y, 0.5));
  // irregular lumps in loose courses (wrapping), each lit from the top-left
  for (let row = 0; row < 8; row++) {
    let x = Math.floor(r() * 6);
    const yc = row * 8 + 4;
    while (x < S + 4) {
      const rx = 3 + Math.floor(r() * 3);
      const ry = 2.6 + r() * 1.2;
      const cy = yc + (r() - 0.5) * 2;
      const tone = 0.35 + r() * 0.3;
      for (let dy = -4; dy <= 4; dy++)
        for (let dx = -rx - 1; dx <= rx + 1; dx++) {
          const e = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
          if (e > 1) continue;
          let v = tone + (e < 0.35 ? 0.08 : 0) - (dy > ry * 0.5 ? 0.12 : 0) + (dy < -ry * 0.5 ? 0.1 : 0);
          if (r() < 0.12) v -= 0.18; // coral pores
          const px = (((x + dx) % S) + S) % S;
          const py = (((Math.round(cy) + dy) % S) + S) % S;
          p.set(px, py, pick(SW.coral, clamp01(v), px, py, 0.35));
        }
      x += rx * 2 + 1 + Math.floor(r() * 2);
    }
  }
  return p;
}

/** Lime plaster over coral rag, weathered: grey rain streaks under every ledge, blotches, a few
 *  patches where the plaster has fallen and the rag shows. Neutral near-white (tinted per building). */
export function coralLime(): Pix {
  const S = 64;
  const p = new Pix(S, S);
  const r = rng(621);
  const n = valueNoise(S, 4, 622);
  const m = valueNoise(S, 16, 623);
  // streak columns: a soft vertical darkening that varies along x
  const streak = Array.from({ length: S }, (_, x) => {
    const a = Math.sin(x * 0.37 + 1.3) * 0.5 + Math.sin(x * 0.91) * 0.3 + Math.sin(x * 2.3) * 0.2;
    return a > 0.45 ? (a - 0.45) * 0.35 : 0;
  });
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const v = 0.74 + (n(x, y) - 0.5) * 0.18 + (m(x, y) - 0.5) * 0.1 - streak[x] * (0.6 + 0.4 * Math.sin(y * 0.2 + x));
      p.set(x, y, pick(SW.lime, clamp01(v), x, y, 0.45));
    }
  for (let k = 0; k < 3; k++) {
    const cx = Math.floor(r() * S);
    const cy = Math.floor(r() * S);
    const rx = 2 + Math.floor(r() * 3);
    for (let y = -2; y <= 2; y++)
      for (let x = -rx; x <= rx; x++) {
        if ((x * x) / (rx * rx) + (y * y) / 4 > 1 - r() * 0.4) continue;
        const px = (cx + x + S) % S;
        const py = (cy + y + S) % S;
        p.set(px, py, pick(SW.coral, 0.35 + ((x + y + 9) % 3) * 0.12, px, py, 0.3));
      }
  }
  for (let i = 0; i < 3; i++) crack(p, r, SW.lime[2], 4 + Math.floor(r() * 5));
  return p;
}

/** Makuti: coconut-leaf thatch laid in overlapping courses; y runs down the slope. */
export function makuti(): Pix {
  const S = 64;
  const p = new Pix(S, S);
  const r = rng(631);
  const n = valueNoise(S, 8, 632);
  const course = 8;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const ly = y % course;
      const c = Math.floor(y / course);
      // leaflets hang down the slope: thin vertical strands, staggered per course
      const strand = (x * 3 + c * 5 + Math.floor((x + c * 2) / 3)) % 4;
      let v = 0.5 + (n(x, y) - 0.5) * 0.25 + (strand === 0 ? -0.12 : strand === 2 ? 0.06 : 0);
      v += (ly / course) * 0.18 - 0.06; // each course lightens toward its ragged lower edge
      if (ly === 0) v -= 0.2; // shadow line under the course above
      if (ly === course - 1 && (x + c) % 3 === 0) v -= 0.14; // ragged tips
      if (r() < 0.03) v += 0.15;
      p.set(x, y, pick(SW.thatch, clamp01(v), x, y, 0.4));
    }
  return p;
}

/** Mkeka: plaited palm-leaf mat in twill, natural with two dyed bands per repeat. */
export function matWeave(): Pix {
  const S = 32;
  const p = new Pix(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const over = Math.floor((x + y) / 2) % 2 === 0;
      const band = y % 16 >= 10 && y % 16 < 13;
      const along = over ? (x + y) % 2 : (x - y + 64) % 2;
      let v = 0.62 + (over ? 0.1 : -0.08) + (along ? -0.06 : 0) + (rng(x * 13 + y * 71)() - 0.5) * 0.06;
      if (band && over) {
        p.set(x, y, pick(SW.dye, clamp01(v), x, y, 0.4));
        continue;
      }
      if (x % 8 === 0 && y % 4 === 0) v -= 0.15;
      p.set(x, y, pick(SW.mat, clamp01(v), x, y, 0.4));
    }
  return p;
}

// ---------------- Malabar coast (c. 1500) ----------------
// Laterite blocks, old flat clay pan tiles (temples and the king's houses only, per Barbosa),
// copper sheet (sanctum and mosque roofs), carved teak wall panels. Lime plaster and palm thatch
// reuse the Swahili coralLime / makuti textures (tinted per building).
export const IN = {
  laterite: ramp('#32170f', '#4a2316', '#62301d', '#7a3e26', '#8f4e31', '#a2603f', '#b4744f'),
  tile: ramp('#2c140e', '#452014', '#62301e', '#7c4028', '#955034', '#a96442'),
  copper: ramp('#2a3a33', '#36504a', '#44665c', '#55796d', '#66897c', '#7a9a8a', '#8fae9a'),
  teak: ramp('#1c100a', '#2e1b10', '#432816', '#5a361e', '#714528', '#885634'),
};

/** Laterite: soft red blocks cut in the quarry, pitted and porous, thin lime joints. */
export function laterite(): Pix {
  // large, soft-edged blocks, joints barely lighter than the stone: laterite, not brick
  const p = stoneBlocks(64, 64, 11, 18, 30, IN.laterite, hex('#6e4430'), 711, 0.5, 0.22);
  const r = rng(712);
  // vesicular pits
  for (let k = 0; k < 420; k++) {
    const x = Math.floor(r() * 64);
    const y = Math.floor(r() * 64);
    p.set(x, y, IN.laterite[r() < 0.5 ? 0 : 1]);
    if (r() < 0.3) p.set((x + 1) % 64, y, IN.laterite[1]);
  }
  return p;
}

/** Old flat clay pan tiles laid in overlapping courses (y down the slope), weathered dark. */
export function panTile(): Pix {
  const S = 32;
  const p = new Pix(S, S);
  const n = valueNoise(S, 4, 722);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const row = Math.floor(y / 4);
      const lx = (x + (row % 2) * 3) % 6;
      const ly = y % 4;
      let v = 0.55 + (n(x, y) - 0.5) * 0.3 + (rng(row * 31 + Math.floor((x + (row % 2) * 3) / 6) * 7)() - 0.5) * 0.2;
      if (ly === 0) v -= 0.3; // shadow of the course above
      else if (ly === 3) v += 0.12;
      if (lx === 0) v -= 0.18;
      if (rng(x * 131 + y * 17 + 5)() < 0.05) v -= 0.2; // moss / soot spots
      p.set(x, y, pick(IN.tile, clamp01(v), x, y, 0.4));
    }
  return p;
}

/** Copper sheet roofing: standing seams down the slope, verdigris in streaks over warm copper. */
export function copperSheet(): Pix {
  const S = 32;
  const p = new Pix(S, S);
  const n = valueNoise(S, 4, 732);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const seam = x % 8 === 0;
      // an even verdigris patina, darker streaks running down the slope, raised seams catching light
      let v = 0.5 + (n(x, y) - 0.5) * 0.22 + (Math.sin(x * 1.7 + 0.4) > 0.85 ? -0.12 : 0);
      if (seam) v = 0.85;
      else if (x % 8 === 1) v -= 0.12;
      p.set(x, y, pick(IN.copper, clamp01(v), x, y, 0.35));
    }
  return p;
}

/** Carved teak wall panels (arayum): framed boards, a carved frieze band every storey-ish. */
export function teakPanel(): Pix {
  const S = 32;
  const p = new Pix(S, S);
  const n = valueNoise(S, 8, 742);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const post = x % 16 < 2;
      const rail = y % 16 < 2;
      let v = 0.5 + (n(x, y) - 0.5) * 0.2 + (x % 4 === 0 ? -0.08 : 0);
      if (post || rail) v = 0.72 - (x % 16 === 1 || y % 16 === 1 ? 0.2 : 0);
      // carved lozenge frieze in the upper band of each panel
      const ly = y % 16;
      if (!post && !rail && ly >= 3 && ly <= 5) {
        const lx = x % 16;
        v = Math.abs((lx % 4) - 2) + Math.abs(ly - 4) <= 1 ? 0.85 : 0.25;
      }
      p.set(x, y, pick(IN.teak, clamp01(v), x, y, 0.35));
    }
  return p;
}

// ---------------- Forest coast of Guinea and Kongo (c. 1500) ----------------
// Clay daub over wattle (hand-smoothed, neutral, tinted per building: red earth, grey, kaolin white),
// raffia / palm-rib panels lashed in a frame, and a stake palisade with lashed rails. Thatch, mats and
// timber reuse the Swahili makuti / mat and the shared timber textures.
export const FC = {
  daub: ramp('#5d5248', '#776a5d', '#8f8273', '#a69887', '#bbae9c', '#cec2b0', '#ddd2c1'),
  rib: ramp('#3e3220', '#5a4930', '#776241', '#927b53', '#a99067', '#bea77d'),
  stake: ramp('#22180f', '#352619', '#4a3523', '#5f442e', '#75553a', '#8a6747'),
};

/** Daub: clay pressed onto wattle and smoothed by hand — soft swirls, finger strokes, a few cracks. */
export function daub(): Pix {
  const S = 64;
  const p = new Pix(S, S);
  const r = rng(811);
  const n = valueNoise(S, 4, 812);
  const m = valueNoise(S, 16, 813);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const stroke = Math.sin((x + y * 0.6) * 0.45 + Math.sin(y * 0.3) * 2) > 0.8 ? 0.06 : 0;
      const v = 0.6 + (n(x, y) - 0.5) * 0.22 + (m(x, y) - 0.5) * 0.1 + stroke;
      p.set(x, y, pick(FC.daub, clamp01(v), x, y, 0.45));
    }
  for (let i = 0; i < 6; i++) crack(p, r, FC.daub[1], 5 + Math.floor(r() * 6));
  return p;
}

/** Raffia / palm-rib walling: vertical ribs lashed to horizontal battens every half unit. */
export function palmRib(): Pix {
  const S = 32;
  const p = new Pix(S, S);
  const n = valueNoise(S, 8, 822);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const rib = x % 3;
      let v = 0.55 + (n(x, y) - 0.5) * 0.2 + (rib === 0 ? -0.3 : rib === 1 ? 0.12 : 0);
      if (y % 8 === 3 || y % 8 === 4) v = y % 8 === 3 ? 0.78 : 0.3; // batten + its shadow
      if (y % 8 === 3 && x % 6 === 2) v = 0.15; // lashing
      p.set(x, y, pick(FC.rib, clamp01(v), x, y, 0.35));
    }
  return p;
}

/** Palisade: rough round stakes with dark gaps between them, two lashed rails per repeat. */
export function palisade(): Pix {
  const S = 32;
  const p = new Pix(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const lx = x % 4;
      const stake = Math.floor(x / 4);
      let v = lx === 0 ? 0.1 : lx === 1 ? 0.45 : lx === 2 ? 0.7 : 0.5;
      v += (rng(stake * 31 + y * 3)() - 0.5) * 0.12;
      if (y % 16 === 6 || y % 16 === 7) v = y % 16 === 6 ? 0.8 : 0.25; // rail
      p.set(x, y, pick(FC.stake, clamp01(v), x, y, 0.35));
    }
  return p;
}

/**
 * Neutral light wood grain, meant to be TINTED (like limewash for walls): the shared `timber`
 * texture is a finished dark beam (sRGB 0.10-0.35, i.e. 1-10 % linear), so a tint below 1 —
 * which multiplies in linear space — drives it to near black. Tinted woodwork (poles, panels,
 * pillars, rails) uses this base instead; the tint then reads as the wood's colour.
 */
export function woodNeutral(): Pix {
  const S = 32;
  const p = new Pix(S, S);
  const n = valueNoise(S, 8, 912);
  const pal = ramp('#7d766c', '#968f84', '#aca598', '#c0b9ab', '#d2ccbe', '#e0dbcf');
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      // grain runs along y (the length of a pole / board); knots now and then
      const grain = Math.sin(x * 1.7 + Math.sin(y * 0.35) * 1.4) * 0.12;
      let v = 0.6 + grain + (n(x, y) - 0.5) * 0.18;
      if (x % 8 === 0) v -= 0.22; // board / split line
      const kx = (x % 16) - 8;
      const ky = (y % 32) - 12;
      if (kx * kx + ky * ky * 0.4 < 3) v -= 0.25;
      p.set(x, y, pick(pal, clamp01(v), x, y, 0.4));
    }
  return p;
}

// ---------------- Southern Fujian (18th c.) ----------------
// Orange-red bricks fired with dark slanting bands, round tube tiles over flat pans, pale granite,
// and walls of broken brick laid round granite blocks.
export const CN = {
  brick: ramp('#5c3529', '#7d4c3b', '#97604a', '#ab745a', '#bd8a6e', '#cda188'),
  band: ramp('#33201d', '#472923', '#5a332a'),
  mortar: ramp('#8f7c6c', '#a59382', '#b9a998'),
  tile: ramp('#2f1b15', '#4d2f24', '#6b4332', '#855640', '#9b6a50', '#b08165', '#c59b7f'),
  grey: ramp('#1c1f22', '#2c3034', '#3f4448', '#54595c', '#6a6f70', '#828685', '#9b9d99'),
  granite: ramp('#77756f', '#92908a', '#a9a7a0', '#bdbbb3', '#cfcdc5', '#dedcd4', '#ebe9e2'),
};

/** Red facing brick: long thin courses, each brick crossed by two dark slanting smoke bands. */
export function cnBrick(): Pix {
  const W = 64;
  const H = 48;
  const p = new Pix(W, H);
  const n = valueNoise(W, 8, 1002);
  const bw = 8;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const row = Math.floor(y / 3);
      const ly = y % 3;
      const sx = x + (row % 2) * 4;
      const id = Math.floor(sx / bw) % 8;
      const lx = sx % bw;
      const tone = rng(row * 37 + id * 101 + 9)();
      if (ly === 0 || lx === 0) {
        p.set(x, y, pick(CN.mortar, 0.35 + n(x, y) * 0.4, x, y, 0.4));
        continue;
      }
      const s = lx + ly;
      const dark = (s === 4 || s === 5) && tone > 0.3;
      let v = 0.56 + (tone - 0.5) * 0.4 + (n(x, y) - 0.5) * 0.15 + (ly === 1 ? 0.1 : 0);
      if (dark) v -= 0.36;
      p.set(x, y, pick(CN.brick, clamp01(v), x, y, 0.3));
    }
  return p;
}

/** Granite blocks set at random in stacks of broken red brick and tile. */
export function cnRubble(): Pix {
  const S = 64;
  const p = cnBrick2(S);
  const r = rng(1011);
  const n = valueNoise(S, 4, 1012);
  const rows = [[0, 14], [18, 12], [34, 15], [52, 10]];
  rows.forEach(([y0, h], k) => {
    let x = k * 9;
    const end = x + S - 8;
    while (x < end) {
      const w = 9 + Math.floor(r() * 11);
      const tone = r();
      const dy = Math.floor(r() * 3);
      if (x + w <= end)
        for (let y = 0; y < h - dy; y++)
          for (let i = 0; i < w; i++) {
            const corner = (i < 1 || i > w - 2) && (y < 1 || y > h - dy - 2);
            if (corner) continue;
            const edge = i === 0 || y === h - dy - 1;
            const v = 0.5 + (tone - 0.5) * 0.35 + (n(x + i, y0 + y) - 0.5) * 0.25 + (y === 0 ? 0.15 : 0) - (edge ? 0.3 : 0);
            p.set((x + i) % S, (y0 + dy + y) % S, pick(CN.granite, clamp01(v), i, y, 0.4));
          }
      x += w + 3 + Math.floor(r() * 7);
    }
  });
  return p;
}
function cnBrick2(S: number): Pix {
  const p = new Pix(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const row = Math.floor(y / 3);
      const lx = (x + (row % 3) * 3) % 8;
      const tone = rng(row * 53 + Math.floor((x + (row % 3) * 3) / 8) * 17)();
      p.set(x, y, y % 3 === 0 || lx === 0 ? CN.mortar[0] : pick(CN.brick, clamp01(0.4 + tone * 0.45), x, y, 0.35));
    }
  return p;
}

/** Pale granite in long slabs with a fine dark fleck. */
export function granite(): Pix {
  const p = stoneBlocks(64, 64, 16, 22, 40, CN.granite, hex('#6d6a63'), 1021, 0.35, 0.18);
  const r = rng(1022);
  for (let k = 0; k < 300; k++) p.set(Math.floor(r() * 64), Math.floor(r() * 64), CN.granite[r() < 0.5 ? 1 : 6]);
  return p;
}

/** Round tube tiles in lines down the slope over shallow pans; soot and moss gather in the gullies. */
export function tubeTile(pal: Ramp, seed: number): Pix {
  const W = 48;
  const H = 64;
  const p = new Pix(W, H);
  const n = valueNoise(48, 8, seed);
  const m = valueNoise(48, 16, seed + 1);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const col = Math.floor(x / 6);
      const lx = x % 6;
      const tone = rng(col * 71 + Math.floor((y + col * 3) / 8) * 13 + seed)();
      let v = 0.5 + (tone - 0.5) * 0.26 + (n(x, y % 48) - 0.5) * 0.16 + (m(x, y % 48) - 0.5) * 0.2;
      if (lx < 3) {
        v += [0.06, 0.24, 0.02][lx];
        const ly = (y + col * 3) % 8;
        if (ly === 7) v -= 0.26; // joint between two tubes
        if (ly === 0) v += 0.08;
      } else {
        v += [-0.4, -0.24, -0.32][lx - 3];
        if (y % 4 === 3) v += 0.12; // lip of each pan
      }
      p.set(x, y, pick(pal, clamp01(v), x, y, 0.3));
    }
  const r = rng(seed + 2);
  const moss = hex('#6f7148');
  for (let k = 0; k < 26; k++) p.set(Math.floor(r() * 8) * 6 + 3 + Math.floor(r() * 3), Math.floor(r() * H), moss);
  return p;
}

// ---------------- English kit (styles/english.ts) ----------------
const EN_BRICK = ramp('#43201a', '#613026', '#7b4032', '#92513f', '#a5634e', '#b77964');
const EN_HEAD = ramp('#2f2226', '#443236', '#5a4344', '#704f49');
const EN_MORTAR = ramp('#75614f', '#8e7a66', '#a4917b');
/** London brick in Flemish bond: long and short bricks take turns, the short ends burnt darker, thin lime joints. */
export function enBrick(): Pix {
  const S = 48;
  const p = new Pix(S, S);
  const n = valueNoise(S, 8, 1701);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const row = Math.floor(y / 3);
      const ly = y % 3;
      const sx = (x + (row % 2) * 6) % S;
      const unit = Math.floor(sx / 12);
      const lx = sx % 12;
      const head = lx >= 8;
      if (ly === 0 || lx === 0 || lx === 8) {
        p.set(x, y, pick(EN_MORTAR, 0.3 + n(x, y) * 0.5, x, y, 0.4));
        continue;
      }
      const tone = rng(row * 53 + unit * 211 + (head ? 7 : 0) + 3)();
      const v = 0.52 + (tone - 0.5) * 0.45 + (n(x, y) - 0.5) * 0.2 + (ly === 1 ? 0.08 : 0);
      p.set(x, y, pick(head && tone > 0.45 ? EN_HEAD : EN_BRICK, clamp01(v), x, y, 0.3));
    }
  return p;
}
