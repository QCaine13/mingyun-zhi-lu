// 地形的计算：真实海岸线 + 河 + 海深（引自引擎的 sea/terrain.ts），按气候带上色，再决定哪里有山、树、田、鸟兽。
// 只算数组，不碰画面，所以能放到后台线程里做（见 地工.ts）。
import { hex, pick, ramp, type Ramp, type RGB } from '../../art/pixcore.ts';
import type { FineTile } from '../../world/fine.ts';
import { riverVertex } from '../../world/rivers.ts';
import type { World } from '../../world/world.ts';
import { FINE_PER_UNIT, frameOf, hash2, vnoise, type Frame } from '../../sea/coords.ts';
import { 带号, 气候, 种树, 养兽, type 带 } from './气候.ts';

export const STEP = 0.1;
export const ELEV_HEIGHT = [0.1, 0.26, 0.44, 0.62, 0.8] as const; // 地面只微微起伏，高处交给立体的山
const SEA_FLOOR = -0.15;
export const BLOCK = 120;
export const DEPTH_MARGIN = 8;
export const Kind = { Sea: 0, Land: 1, Inland: 2 } as const;
export type Kind = (typeof Kind)[keyof typeof Kind];

export interface 面 { pos: Float32Array; nor: Float32Array; uv: Float32Array; col: Float32Array; idx: Uint32Array; 边: Uint32Array }
export interface 地料 {
  frame: Frame; side: number;
  kind: Uint8Array; level: Uint8Array;
  tex: Uint8Array; texSide: number;
  shore: Uint8Array; shoreSide: number;
  depth: Uint8Array; depthSide: number;
  blocks: { bx: number; bz: number; 面: 面 }[];
  river: 面 | null;
  /** 每 8 个数一座山：x y z 宽 高 转 样 气候带 */
  山: Float32Array;
  /** 每 6 个数一棵树：x y z 大小 种 相位 */
  树: Float32Array;
  /** 每 5 个数一群兽：x y z 种 相位 */
  兽: Float32Array;
}
interface T { side: number; kind: Uint8Array; level: Uint8Array }

function surface(t: T, i: number): number {
  const k = t.kind[i];
  if (k === Kind.Land) return t.level[i] * STEP;
  if (k === Kind.Inland) return t.level[i] * STEP - 0.04;
  return SEA_FLOOR;
}

const 草色: Record<带, Ramp> = {
  雨林: ramp('#12291c', '#1a3a24', '#23502c', '#2f6634', '#3f7d3c', '#549447', '#6fac56'),
  季风: ramp('#1d3520', '#294a27', '#39622e', '#4c7b37', '#649443', '#80ab54', '#9dc06c'),
  温带: ramp('#1f3322', '#2c4829', '#3c5f30', '#517739', '#6a9045', '#87a857', '#a4be70'),
  地中海: ramp('#34381f', '#4b5029', '#656a35', '#808343', '#989953', '#b0ad68', '#c6c083'),
  稀树: ramp('#3d3a1c', '#585324', '#766c2e', '#95863a', '#b09d49', '#c7b35e', '#dac87b'),
  荒漠: ramp('#6b4a2c', '#8a6238', '#a87b47', '#c29357', '#d5aa6b', '#e4c084', '#f0d5a2'),
  草原: ramp('#3a4322', '#505c2b', '#697636', '#828f43', '#9ba653', '#b3bb69', '#c9cf86'),
  针叶: ramp('#1a2b26', '#243b32', '#30503f', '#40654c', '#547b5a', '#6c906a', '#88a67f'),
  苔原: ramp('#3e4238', '#55584a', '#6d6e5b', '#86866e', '#9e9c84', '#b5b29b', '#cbc8b4'),
  冰雪: ramp('#8592a3', '#a9b5c3', '#cbd4de', '#dde5ec', '#e9eff4', '#f5f7f9'),
};
const SAND = ramp('#8b7254', '#a68b66', '#bea27a', '#d2b98f', '#e2cda5', '#efdfbd');
const ROCK = ramp('#2c2a2e', '#403d40', '#575254', '#706968', '#8a817c', '#a39a92');
const WET = ramp('#2b3d48', '#3b5361', '#4f6a78');
const 田色: RGB[] = ['#6f9f45', '#86b04e', '#a9bd58', '#c9b95a', '#5c9087', '#78a94a', '#8fa94a'].map(hex);
const 埂 = hex('#4c6a34');

export function 算地(world: World, tile: FineTile): 地料 {
  const opts = { minRiverGrade: 2, reliefNoise: true };
  const frame = frameOf(tile);
  const S = tile.side;
  const N = S * S;
  const kind = new Uint8Array(N);
  const inland = new Uint8Array(N);
  const riverPix = new Uint8Array(N);
  const level = new Uint8Array(N);
  const h = new Float32Array(N);
  const W = world.grid.width;
  const gpx0 = frame.cellX0 * FINE_PER_UNIT;
  const gpy0 = frame.cellY0 * FINE_PER_UNIT;

  if (tile.fill === 'mixed') for (let i = 0; i < N; i++) kind[i] = (tile.land[i >> 3] >> (i & 7)) & 1;
  else kind.fill(tile.fill === 'land' ? 1 : 0);

  if (tile.fill !== 'water') {
    for (let py = 0; py < S; py++) {
      const gy = Math.min(world.grid.height - 1, Math.max(0, frame.cellY0 + Math.floor(py / FINE_PER_UNIT)));
      for (let px = 0; px < S; px++) {
        const i = py * S + px;
        if (kind[i] !== Kind.Sea) continue;
        const gx = (frame.cellX0 + Math.floor(px / FINE_PER_UNIT) + W) % W;
        if (world.mask[gy * W + gx] !== 1) {
          kind[i] = Kind.Inland;
          inland[i] = 1;
        }
      }
    }

    const queue = new Int32Array(N);
    let head = 0;
    let tail = 0;
    const seen = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (kind[i] === Kind.Sea) (seen[i] = 1), (queue[tail++] = i);
    while (head < tail) {
      const i = queue[head++];
      const x = i % S;
      const y = (i - x) / S;
      const visit = (j: number) => {
        if (seen[j] || kind[j] !== Kind.Inland) return;
        seen[j] = 1;
        kind[j] = Kind.Sea;
        inland[j] = 0;
        queue[tail++] = j;
      };
      if (x > 0) visit(i - 1);
      if (x < S - 1) visit(i + 1);
      if (y > 0) visit(i - S);
      if (y < S - 1) visit(i + S);
    }

    const R = world.rivers;
    if (R) {
      for (const reach of tile.riverReaches) {
        const g = R.grades[reach];
        if (g < opts.minRiverGrade) continue;
        const w = g === 3 ? 3 : g === 2 ? 2 : 1;
        for (let v = R.offsets[reach]; v < R.offsets[reach + 1] - 1; v++) {
          const a = riverVertex(R, v);
          const b = riverVertex(R, v + 1);
          const ax = (a[0] - frame.west) * 120;
          const ay = (frame.north - a[1]) * 120;
          const bx = (b[0] - frame.west) * 120;
          const by = (frame.north - b[1]) * 120;
          const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.35));
          for (let s = 0; s <= n; s++) {
            const x = ax + ((bx - ax) * s) / n;
            const y = ay + ((by - ay) * s) / n;
            const x0 = Math.floor(x - (w - 1) / 2);
            const y0 = Math.floor(y - (w - 1) / 2);
            for (let yy = y0; yy < y0 + w; yy++) {
              for (let xx = x0; xx < x0 + w; xx++) {
                if (xx < 0 || yy < 0 || xx >= S || yy >= S) continue;
                const i = yy * S + xx;
                if (kind[i] === Kind.Land) {
                  kind[i] = Kind.Inland;
                  inland[i] = 1;
                  riverPix[i] = 1;
                }
              }
            }
          }
        }
      }
    }

    const CN = frame.units + 2;
    const cellH = new Float32Array(CN * CN);
    for (let cy = -1; cy <= frame.units; cy++) {
      for (let cx = -1; cx <= frame.units; cx++) {
        const gy = Math.min(world.grid.height - 1, Math.max(0, frame.cellY0 + cy));
        const gx = (frame.cellX0 + cx + W) % W;
        const gi = gy * W + gx;
        cellH[(cy + 1) * CN + (cx + 1)] = world.mask[gi] === 0 ? ELEV_HEIGHT[world.relief[gi]] : 0;
      }
    }
    for (let py = 0; py < S; py++) {
      const v = (py + 0.5) / FINE_PER_UNIT - 0.5;
      const iy = Math.floor(v);
      const fy = v - iy;
      for (let px = 0; px < S; px++) {
        const u = (px + 0.5) / FINE_PER_UNIT - 0.5;
        const ix = Math.floor(u);
        const fx = u - ix;
        const r0 = (iy + 1) * CN + (ix + 1);
        const r1 = r0 + CN;
        let hv = (cellH[r0] * (1 - fx) + cellH[r0 + 1] * fx) * (1 - fy) + (cellH[r1] * (1 - fx) + cellH[r1 + 1] * fx) * fy;
        if (opts.reliefNoise && hv > 0.05) {
          const gpx = gpx0 + px;
          const gpy = gpy0 + py;
          hv = Math.max(0.05, hv + (vnoise(gpx / 37, gpy / 37, 3) - 0.5) * 0.2 * Math.min(1, hv * 2));
        }
        const i = py * S + px;
        h[i] = hv;
        const q = Math.round(hv / STEP);
        if (kind[i] === Kind.Land) level[i] = Math.max(1, q);
        else if (kind[i] === Kind.Inland) {
          level[i] = Math.max(0, q - 1);
          if (level[i] === 0) kind[i] = Kind.Sea;
        }
      }
    }
    for (let py = 0; py < S; py++) {
      for (let px = 0; px < S; px++) {
        const i = py * S + px;
        if (kind[i] !== Kind.Inland) continue;
        let m = level[i];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const x = px + dx;
          const y = py + dy;
          if (x < 0 || y < 0 || x >= S || y >= S) continue;
          const j = y * S + x;
          if (kind[j] === Kind.Land) m = Math.min(m, Math.max(0, level[j] - 1));
        }
        level[i] = m;
        if (m === 0) kind[i] = Kind.Sea;
      }
    }
  }

  // 离海多远（沙滩、椰树用），算到 12 像素为止
  const 岸距 = new Uint8Array(N).fill(255);
  if (tile.fill !== 'water') {
    let 前: number[] = [];
    for (let i = 0; i < N; i++) if (kind[i] === Kind.Sea) 岸距[i] = 0;
    for (let i = 0; i < N; i++) {
      if (岸距[i] !== 0) continue;
      const x = i % S;
      if ((x > 0 && 岸距[i - 1] === 255) || (x < S - 1 && 岸距[i + 1] === 255) || (i >= S && 岸距[i - S] === 255) || (i < N - S && 岸距[i + S] === 255)) 前.push(i);
    }
    for (let r = 1; r <= 12; r++) {
      const 后: number[] = [];
      for (const i of 前) {
        const x = i % S;
        for (const j of [x > 0 ? i - 1 : -1, x < S - 1 ? i + 1 : -1, i - S, i + S]) if (j >= 0 && j < N && 岸距[j] === 255) { 岸距[j] = r; 后.push(j); }
      }
      前 = 后;
    }
  }

  // 气候带：每 5 像素算一次，取色时抖一抖，两带之间就自然掺在一起
  const G = 5, GN = S / G;
  const 带图: 带[] = new Array(GN * GN);
  if (tile.fill !== 'water') for (let y = 0; y < GN; y++) for (let x = 0; x < GN; x++) 带图[y * GN + x] = 气候(frame.west + (x + 0.5) * G / 120, frame.north - (y + 0.5) * G / 120);
  const 带在 = (px: number, py: number): 带 => 带图[Math.max(0, Math.min(GN - 1, Math.floor(py / G))) * GN + Math.max(0, Math.min(GN - 1, Math.floor(px / G)))];

  const texSide = tile.fill === 'water' ? 1 : S;
  const tex = tile.fill === 'water' ? new Uint8Array([0, 0, 0, 255]) : new Uint8Array(N * 4);
  if (tile.fill !== 'water') {
    for (let py = 0; py < S; py++) {
      const gpy = gpy0 + py;
      for (let px = 0; px < S; px++) {
        const gpx = gpx0 + px, i = py * S + px;
        let c: RGB;
        if (kind[i] !== Kind.Land) c = pick(WET, 0.5 + (hash2(gpx, gpy, 2) - 0.5) * 0.4, gpx, gpy, 0.5);
        else {
          const L = level[i], 带名 = 带在(px + (hash2(gpx, gpy, 7) - 0.5) * 22, py + (hash2(gpx, gpy, 8) - 0.5) * 22);
          let r = 草色[带名];
          // 大块明暗 + 草丛 + 细碎，三层叠出来的地面
          let v = 0.5 + (vnoise(gpx / 26, gpy / 26, 5) - 0.5) * 0.34 + (vnoise(gpx / 5, gpy / 5, 15) - 0.5) * 0.2 + (hash2(gpx, gpy, 6) - 0.5) * 0.1;
          const 低 = (x: number, y: number) => x >= 0 && y >= 0 && x < S && y < S && (kind[y * S + x] !== Kind.Land || level[y * S + x] < L);
          const 岸 = 岸距[i];
          if (岸 <= 1 || (岸 <= 3 && 带名 !== '冰雪' && hash2(gpx >> 1, gpy >> 1, 21) < 0.75 - 岸 * 0.2)) {
            r = L <= 2 ? SAND : ROCK;
            v = L <= 2 ? 0.78 - 岸 * 0.08 + (hash2(gpx, gpy, 8) - 0.5) * 0.2 : 0.5;
            c = pick(r, v, gpx, gpy, 0.5);
          } else {
            const 高处 = h[i] - 0.5 + (vnoise(gpx / 8, gpy / 8, 31) - 0.5) * 0.3;
            if (高处 > 0.08 && 带名 !== '冰雪' && 带名 !== '荒漠') { r = ROCK; v = 0.62 + (v - 0.5) * 0.8; }
            if (低(px, py + 1)) v += 0.18;
            else if (py > 0 && kind[i - S] === Kind.Land && level[i - S] > L) v -= 0.14;
            c = pick(r, Math.min(1, Math.max(0, v)), gpx, gpy, 0.5);
            // 田：平地上一格一格，颜色各不相同
            if (h[i] < 0.24 && (带名 === '季风' || 带名 === '温带' || 带名 === '地中海') && vnoise(gpx / 48, gpy / 48, 41) > 0.63) {
              const 行 = Math.floor(gpy / 6), 错 = Math.floor(hash2(行, 0, 42) * 9), 列 = Math.floor((gpx + 错) / 9);
              if (gpy % 6 === 0 || (gpx + 错) % 9 === 0) c = 埂;
              else if (hash2(列, 行, 43) < 0.86) { const 号 = Math.floor(hash2(列, 行, 44) * 田色.length), f = 田色[号 === 4 && 带名 !== '季风' ? 2 : 号], /* 水田只在季风带，别处是麦地 */ s = gpy % 2 ? 1 : 0.92; c = [f[0] * s, f[1] * s, f[2] * s]; }
            }
          }
        }
        tex[i * 4] = c[0]; tex[i * 4 + 1] = c[1]; tex[i * 4 + 2] = c[2]; tex[i * 4 + 3] = 255;
      }
    }
  }

  // 离岸多远（海浪拍岸用）
  let shore: Uint8Array = new Uint8Array([255, 0]);
  let shoreSide = 1;
  if (tile.fill !== 'water') {
    shoreSide = S;
    const d = new Float32Array(N);
    for (let i = 0; i < N; i++) d[i] = kind[i] === Kind.Land ? 0 : 1e6;
    const A = 1;
    const B = Math.SQRT2;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = y * S + x;
        let v = d[i];
        if (v === 0) continue;
        if (x > 0) v = Math.min(v, d[i - 1] + A);
        if (y > 0) v = Math.min(v, d[i - S] + A);
        if (x > 0 && y > 0) v = Math.min(v, d[i - S - 1] + B);
        if (x < S - 1 && y > 0) v = Math.min(v, d[i - S + 1] + B);
        d[i] = v;
      }
    }
    for (let y = S - 1; y >= 0; y--) {
      for (let x = S - 1; x >= 0; x--) {
        const i = y * S + x;
        let v = d[i];
        if (v === 0) continue;
        if (x < S - 1) v = Math.min(v, d[i + 1] + A);
        if (y < S - 1) v = Math.min(v, d[i + S] + A);
        if (x < S - 1 && y < S - 1) v = Math.min(v, d[i + S + 1] + B);
        if (x > 0 && y < S - 1) v = Math.min(v, d[i + S - 1] + B);
        d[i] = v;
      }
    }
    shore = new Uint8Array(N * 2);
    for (let i = 0; i < N; i++) {
      shore[i * 2] = Math.min(255, Math.round(Math.min(d[i], 31.9) * 8));
      shore[i * 2 + 1] = kind[i] === Kind.Inland || riverPix[i] ? 255 : 0;
    }
  }

  // Bathymetry depth field (smoothed across tile halo so adjacent tiles align cleanly)
  const DN = frame.units + DEPTH_MARGIN * 2;
  const dep = new Uint8Array(DN * DN);
  for (let cy = 0; cy < DN; cy++) {
    for (let cx = 0; cx < DN; cx++) {
      const gy = Math.min(world.grid.height - 1, Math.max(0, frame.cellY0 + cy - DEPTH_MARGIN));
      const gx = (frame.cellX0 + cx - DEPTH_MARGIN + W) % W;
      const gi = gy * W + gx;
      dep[cy * DN + cx] = world.mask[gi] === 1 ? world.relief[gi] * 63 : 0;
    }
  }
  const UP = 4;
  const DS = DN * UP;
  let up = new Float32Array(DS * DS);
  for (let y = 0; y < DS; y++) {
    for (let x = 0; x < DS; x++) {
      const u = (x + 0.5) / UP - 0.5;
      const v = (y + 0.5) / UP - 0.5;
      const ix = Math.max(0, Math.min(DN - 2, Math.floor(u)));
      const iy = Math.max(0, Math.min(DN - 2, Math.floor(v)));
      const fx = Math.max(0, Math.min(1, u - ix));
      const fy = Math.max(0, Math.min(1, v - iy));
      const a = dep[iy * DN + ix];
      const b = dep[iy * DN + ix + 1];
      const c = dep[(iy + 1) * DN + ix];
      const e = dep[(iy + 1) * DN + ix + 1];
      up[y * DS + x] = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + e * fx) * fy;
    }
  }
  for (let pass = 0; pass < 2; pass++) {
    const R = 3;
    const tmp = new Float32Array(DS * DS);
    for (let y = 0; y < DS; y++) {
      for (let x = 0; x < DS; x++) {
        let sum = 0;
        let n = 0;
        for (let k = -R; k <= R; k++) {
          const xx = x + k;
          if (xx < 0 || xx >= DS) continue;
          sum += up[y * DS + xx];
          n++;
        }
        tmp[y * DS + x] = sum / n;
      }
    }
    for (let y = 0; y < DS; y++) {
      for (let x = 0; x < DS; x++) {
        let sum = 0;
        let n = 0;
        for (let k = -R; k <= R; k++) {
          const yy = y + k;
          if (yy < 0 || yy >= DS) continue;
          sum += tmp[yy * DS + x];
          n++;
        }
        up[y * DS + x] = sum / n;
      }
    }
  }
  const depBytes = new Uint8Array(DS * DS);
  for (let i = 0; i < DS * DS; i++) depBytes[i] = Math.round(up[i]);
  up = new Float32Array(0);

  const t: T = { side: S, kind, level };
  const blocks: 地料['blocks'] = [];
  let river: 面 | null = null;
  const 山: number[] = [], 树: number[] = [], 兽: number[] = [];
  if (tile.fill !== 'water') {
    const nb = S / BLOCK;
    for (let bz = 0; bz < nb; bz++) for (let bx = 0; bx < nb; bx++) {
      const 面 = blockGeometry(t, bx * BLOCK, bz * BLOCK, BLOCK, Kind.Land, true);
      if (面) blocks.push({ bx, bz, 面 });
    }
    river = blockGeometry(t, 0, 0, S, Kind.Inland, false);

    const U = FINE_PER_UNIT;
    const 陆 = (px: number, py: number) => px >= 0 && py >= 0 && px < S && py < S && kind[py * S + px] === Kind.Land;
    // 山：地势越高，山越密越大。格子加抖动，全球统一编号，跨图块也不会重
    const 山格 = 17;
    const 有山 = new Uint8Array(N);
    for (let gy = Math.ceil(gpy0 / 山格); gy * 山格 < gpy0 + S; gy++) for (let gx = Math.ceil(gpx0 / 山格); gx * 山格 < gpx0 + S; gx++) {
      const px = Math.floor(gx * 山格 + (hash2(gx, gy, 51) - 0.5) * 14) - gpx0, py = Math.floor(gy * 山格 + (hash2(gx, gy, 52) - 0.5) * 12) - gpy0;
      if (!陆(px, py)) continue;
      const cy = Math.min(world.grid.height - 1, Math.max(0, frame.cellY0 + Math.floor(py / U))), cx = (frame.cellX0 + Math.floor(px / U) + W) % W;
      const 级 = world.relief[cy * W + cx];
      if (级 < 1 || hash2(gx, gy, 53) > [0, 0.42, 0.8, 0.92, 1][级]) continue;
      const 乱 = hash2(gx, gy, 54);
      const 高 = [0, 0.6, 1.25, 1.9, 2.5][级] * (0.72 + 0.6 * 乱), 宽 = [0, 0.95, 1.2, 1.4, 1.55][级] * (0.85 + 0.35 * hash2(gx, gy, 55));
      const 脚 = Math.ceil(宽 * U * 0.8);
      if (!陆(px + 脚, py) || !陆(px - 脚, py) || !陆(px, py + 脚) || !陆(px, py - 脚)) continue;
      const 带名 = 带在(px, py);
      山.push((px + 0.5) / U, level[py * S + px] * STEP - 0.05, (py + 0.5) / U, 宽, 高, hash2(gx, gy, 56) * 6.283, Math.floor(hash2(gx, gy, 57) * 6), 带号[带名]);
      const 占 = Math.floor(宽 * U * 0.8);
      for (let y = Math.max(0, py - 占); y <= Math.min(S - 1, py + 占); y++) for (let x = Math.max(0, px - 占); x <= Math.min(S - 1, px + 占); x++) if ((x - px) ** 2 + (y - py) ** 2 < 占 * 占) 有山[y * S + x] = 1;
    }
    const 树格 = 5;
    for (let gy = Math.ceil(gpy0 / 树格); gy * 树格 < gpy0 + S; gy++) for (let gx = Math.ceil(gpx0 / 树格); gx * 树格 < gpx0 + S; gx++) {
      const px = Math.floor(gx * 树格 + hash2(gx, gy, 61) * 树格) - gpx0, py = Math.floor(gy * 树格 + hash2(gx, gy, 62) * 树格) - gpy0;
      if (!陆(px, py) || 有山[py * S + px]) continue;
      const i = py * S + px, 林 = vnoise((gpx0 + px) / 30, (gpy0 + py) / 30, 9) * 0.7 + vnoise((gpx0 + px) / 9, (gpy0 + py) / 9, 10) * 0.3;
      if (h[i] < 0.24 && vnoise((gpx0 + px) / 48, (gpy0 + py) / 48, 41) > 0.6) continue; // 田里不长树
      const 种 = 种树(带在(px, py), frame.west + px / 120, frame.north - py / 120, 岸距[i], 林, hash2(gx, gy, 63), hash2(gx, gy, 64));
      if (种 < 0) continue;
      树.push((px + 0.5) / U, level[i] * STEP, (py + 0.5) / U, 0.8 + 0.45 * hash2(gx, gy, 65), 种, hash2(gx, gy, 66));
    }
    const 兽格 = 34;
    for (let gy = Math.ceil(gpy0 / 兽格); gy * 兽格 < gpy0 + S; gy++) for (let gx = Math.ceil(gpx0 / 兽格); gx * 兽格 < gpx0 + S; gx++) {
      const px = Math.floor(gx * 兽格 + hash2(gx, gy, 71) * 30) - gpx0, py = Math.floor(gy * 兽格 + hash2(gx, gy, 72) * 30) - gpy0;
      if (!陆(px, py) || 有山[py * S + px] || 岸距[py * S + px] < 4) continue;
      const 种 = 养兽(带在(px, py), frame.west + px / 120, frame.north - py / 120, hash2(gx, gy, 73));
      if (种 >= 0) 兽.push((px + 0.5) / U, level[py * S + px] * STEP, (py + 0.5) / U, 种, hash2(gx, gy, 74));
    }
  }
  return { frame, side: S, kind, level, tex, texSide, shore, shoreSide, depth: depBytes, depthSide: DS, blocks, river, 山: new Float32Array(山), 树: new Float32Array(树), 兽: new Float32Array(兽) };
}

function blockGeometry(t: T, x0: number, y0: number, n: number, want: Kind, walls: boolean): 面 | null {
  const S = t.side;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const 边: number[] = []; // 图块最外一圈的立面：只画，不投影子（不然接缝处会有一道黑线）
  let 外 = false;
  const U = 1 / FINE_PER_UNIT;
  const quad = (p: number[][], nn: number[], uvs: number[][], c: number[]) => {
    const b = pos.length / 3;
    for (let k = 0; k < 4; k++) {
      pos.push(p[k][0], p[k][1], p[k][2]);
      nor.push(nn[0], nn[1], nn[2]);
      uv.push(uvs[k][0], uvs[k][1]);
      col.push(c[k], c[k], c[k]);
    }
    (外 ? 边 : idx).push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  const done = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (done[y * n + x]) continue;
      const i = (y0 + y) * S + x0 + x;
      if (t.kind[i] !== want) continue;
      const L = t.level[i];
      const same = (xx: number, yy: number) => {
        if (done[yy * n + xx]) return false;
        const j = (y0 + yy) * S + x0 + xx;
        return t.kind[j] === want && t.level[j] === L;
      };
      let w = 1;
      while (x + w < n && same(x + w, y)) w++;
      let hgt = 1;
      outer: while (y + hgt < n) {
        for (let k = 0; k < w; k++) if (!same(x + k, y + hgt)) break outer;
        hgt++;
      }
      for (let yy = y; yy < y + hgt; yy++) for (let xx = x; xx < x + w; xx++) done[yy * n + xx] = 1;
      const yv = surface(t, i);
      const ax = (x0 + x) * U;
      const bx = (x0 + x + w) * U;
      const az = (y0 + y) * U;
      const bz = (y0 + y + hgt) * U;
      const u0 = (x0 + x) / S;
      const u1 = (x0 + x + w) / S;
      const v0 = (y0 + y) / S;
      const v1 = (y0 + y + hgt) / S;
      quad([[ax, yv, bz], [bx, yv, bz], [bx, yv, az], [ax, yv, az]], [0, 1, 0], [[u0, v1], [u1, v1], [u1, v0], [u0, v0]], [1, 1, 1, 1]);
    }
  }
  if (walls) {
    const hAt = (px: number, py: number) => (px < 0 || py < 0 || px >= S || py >= S ? SEA_FLOOR : surface(t, py * S + px));
    const solid = (i: number) => t.kind[i] !== Kind.Sea;
    const TOP = 0.82;
    const BOT = 0.5;
    for (const dir of [1, -1]) {
      for (let y = 0; y < n; y++) {
        const py = y0 + y;
        外 = py + dir < 0 || py + dir >= S;
        let run = -1;
        let rh0 = 0;
        let rh1 = 0;
        const flush = (endX: number) => {
          if (run < 0) return;
          const z = (dir > 0 ? py + 1 : py) * U;
          const ax = (x0 + run) * U;
          const bx = (x0 + endX) * U;
          const vv = (py + 0.5) / S;
          const ua = (x0 + run) / S;
          const ub = (x0 + endX) / S;
          if (dir > 0) quad([[ax, rh0, z], [bx, rh0, z], [bx, rh1, z], [ax, rh1, z]], [0, 0, 1], [[ua, vv], [ub, vv], [ub, vv], [ua, vv]], [BOT, BOT, TOP, TOP]);
          else quad([[bx, rh0, z], [ax, rh0, z], [ax, rh1, z], [bx, rh1, z]], [0, 0, -1], [[ub, vv], [ua, vv], [ua, vv], [ub, vv]], [BOT, BOT, TOP, TOP]);
          run = -1;
        };
        for (let x = 0; x < n; x++) {
          const px = x0 + x;
          const i = py * S + px;
          let h0 = 0;
          let h1 = 0;
          let on = false;
          if (solid(i)) {
            h1 = surface(t, i);
            h0 = hAt(px, py + dir);
            on = h1 > h0 + 1e-6;
          }
          if (on && run >= 0 && h0 === rh0 && h1 === rh1) continue;
          flush(x);
          if (on) {
            run = x;
            rh0 = h0;
            rh1 = h1;
          }
        }
        flush(n);
      }
    }
    for (const dir of [1, -1]) {
      for (let x = 0; x < n; x++) {
        const px = x0 + x;
        外 = px + dir < 0 || px + dir >= S;
        let run = -1;
        let rh0 = 0;
        let rh1 = 0;
        const flush = (endY: number) => {
          if (run < 0) return;
          const xw = (dir > 0 ? px + 1 : px) * U;
          const az = (y0 + run) * U;
          const bz = (y0 + endY) * U;
          const uu = (px + 0.5) / S;
          const va = (y0 + run) / S;
          const vb = (y0 + endY) / S;
          if (dir > 0) quad([[xw, rh0, bz], [xw, rh0, az], [xw, rh1, az], [xw, rh1, bz]], [1, 0, 0], [[uu, vb], [uu, va], [uu, va], [uu, vb]], [BOT, BOT, TOP, TOP]);
          else quad([[xw, rh0, az], [xw, rh0, bz], [xw, rh1, bz], [xw, rh1, az]], [-1, 0, 0], [[uu, va], [uu, vb], [uu, vb], [uu, va]], [BOT, BOT, TOP, TOP]);
          run = -1;
        };
        for (let y = 0; y < n; y++) {
          const py = y0 + y;
          const i = py * S + px;
          let h0 = 0;
          let h1 = 0;
          let on = false;
          if (solid(i)) {
            h1 = surface(t, i);
            h0 = hAt(px + dir, py);
            on = h1 > h0 + 1e-6;
          }
          if (on && run >= 0 && h0 === rh0 && h1 === rh1) continue;
          flush(y);
          if (on) {
            run = y;
            rh0 = h0;
            rh1 = h1;
          }
        }
        flush(n);
      }
    }
  }
  if (!idx.length && !边.length) return null;
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), col: new Float32Array(col), idx: new Uint32Array(idx), 边: new Uint32Array(边) };
}
