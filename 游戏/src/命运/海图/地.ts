// 地形的计算：真实海岸线 + 河 + 海深（引自引擎的 sea/terrain.ts），按气候带上色，再决定哪里有山、树、田、鸟兽。
// 只算数组，不碰画面，所以能放到后台线程里做（见 地工.ts）。
import { ramp, type Ramp } from '../../art/pixcore.ts';
import type { FineTile } from '../../world/fine.ts';
import { riverVertex } from '../../world/rivers.ts';
import type { World } from '../../world/world.ts';
import { FINE_PER_UNIT, frameOf, hash2, vnoise, type Frame } from '../../sea/coords.ts';
import { 带号, 气候, 种树, 养兽, type 带 } from './气候.ts';

export const STEP = 0.1;
export const ELEV_HEIGHT = [0.1, 0.26, 0.44, 0.62, 0.8] as const; // 地面只微微起伏，高处交给立体的山
export const BLOCK = 120;
export const DEPTH_MARGIN = 8;
export const Kind = { Sea: 0, Land: 1, Inland: 2 } as const;
export type Kind = (typeof Kind)[keyof typeof Kind];

export interface 面 { pos: Float32Array; nor: Float32Array; idx: Uint32Array }
/** 地面网格：每 5 个细像素一个点（一个地图单位三格） */
export const 格距 = 5;
/** 岸线往隔壁图块多看几个细像素 */
const 圈宽 = 36;
export interface 地料 {
  frame: Frame; side: number;
  kind: Uint8Array; level: Uint8Array;
  /** 地面底色，半精度就够：细节都在着色器里 */
  tex: Uint8Array; texSide: number;
  /** 岸：离海岸线多远（细像素，陆地为负，−8..32）、离河岸多远（水里为负，−4..4）、是不是田、是不是水田 */
  岸图: Uint8Array; 岸图边: number;
  /** 地面高低，每 格距 个细像素一个数；没有陆地就是空的 */
  高: Float32Array; 高边: number;
  depth: Uint8Array; depthSide: number;
  blocks: { bx: number; bz: number; 面: 面 }[];
  /** 每 8 个数一座山：x y z 宽 高 转 样 气候带 */
  山: Float32Array;
  /** 每 6 个数一棵树：x y z 大小 种 相位 */
  树: Float32Array;
  /** 每 5 个数一群兽：x y z 种 相位 */
  兽: Float32Array;
}
/** 图块里一点（地图单位）的地面多高 */
export function 地面高(t: Pick<地料, '高' | '高边'>, x: number, z: number): number {
  const n = t.高边; if (!n) return 0;
  const u = Math.max(0, Math.min(n - 1.001, (x * FINE_PER_UNIT) / 格距)), v = Math.max(0, Math.min(n - 1.001, (z * FINE_PER_UNIT) / 格距)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * n + i, h = t.高;
  return (h[o] * (1 - a) + h[o + 1] * a) * (1 - b) + (h[o + n] * (1 - a) + h[o + n + 1] * a) * b;
}
/** 每个点离最近的「是」有多远（八方向近似） */
function 量距(是: Uint8Array, S: number): Float32Array {
  const d = new Float32Array(S * S), B = Math.SQRT2; for (let i = 0; i < d.length; i++) d[i] = 是[i] ? 0 : 1e4;
  for (let y = 0; y < S; y++) for (let x = 0, i = y * S; x < S; x++, i++) { let v = d[i]; if (v === 0) continue; if (x > 0) v = Math.min(v, d[i - 1] + 1); if (y > 0) { v = Math.min(v, d[i - S] + 1); if (x > 0) v = Math.min(v, d[i - S - 1] + B); if (x < S - 1) v = Math.min(v, d[i - S + 1] + B); } d[i] = v; }
  for (let y = S - 1; y >= 0; y--) for (let x = S - 1, i = y * S + x; x >= 0; x--, i--) { let v = d[i]; if (v === 0) continue; if (x < S - 1) v = Math.min(v, d[i + 1] + 1); if (y < S - 1) { v = Math.min(v, d[i + S] + 1); if (x < S - 1) v = Math.min(v, d[i + S + 1] + B); if (x > 0) v = Math.min(v, d[i + S - 1] + B); } d[i] = v; }
  return d;
}
/** 「是」的边线，里负外正，抹顺了楼梯角；小岛、窄水道不会被抹没 */
function 顺边(是: Uint8Array, S: number, 最: number): Float32Array {
  const 非 = new Uint8Array(是.length); for (let i = 0; i < 非.length; i++) 非[i] = 是[i] ? 0 : 1;
  const 外 = 量距(是, S), 里 = 量距(非, S), s = new Float32Array(S * S), t = new Float32Array(S * S);
  for (let i = 0; i < s.length; i++) s[i] = 是[i] ? Math.max(-最, 0.5 - 里[i]) : Math.min(最, 外[i] - 0.5);
  for (let 遍 = 0; 遍 < 2; 遍++) {
    for (let y = 0; y < S; y++) { const o = y * S; for (let x = 0; x < S; x++) t[o + x] = (s[o + Math.max(0, x - 2)] + s[o + Math.min(S - 1, x + 2)] + 4 * (s[o + Math.max(0, x - 1)] + s[o + Math.min(S - 1, x + 1)]) + 6 * s[o + x]) / 16; }
    for (let y = 0; y < S; y++) { const a = Math.max(0, y - 2) * S, b = Math.max(0, y - 1) * S, c = y * S, d = Math.min(S - 1, y + 1) * S, e = Math.min(S - 1, y + 2) * S; for (let x = 0; x < S; x++) s[c + x] = (t[a + x] + t[e + x] + 4 * (t[b + x] + t[d + x]) + 6 * t[c + x]) / 16; }
  }
  for (let i = 0; i < s.length; i++) s[i] = 是[i] ? Math.min(s[i], -0.7) : Math.max(s[i], 0.4);
  return s;
}

const 草色: Record<带, Ramp> = {
  雨林: ramp('#12291c', '#1a3a24', '#23502c', '#2f6634', '#3f7d3c', '#549447', '#6fac56'),
  季风: ramp('#1d3520', '#294a27', '#39622e', '#4c7b37', '#649443', '#80ab54', '#9dc06c'),
  温带: ramp('#1f3322', '#2c4829', '#3c5f30', '#517739', '#6a9045', '#87a857', '#a4be70'),
  地中海: ramp('#34381f', '#4b5029', '#656a35', '#808343', '#989953', '#b0ad68', '#c6c083'),
  稀树: ramp('#3b3d22', '#54552b', '#706d37', '#8d8547', '#a89a58', '#c0b06c', '#d5c686'),
  荒漠: ramp('#6b4a2c', '#8a6238', '#a87b47', '#c29357', '#d5aa6b', '#e4c084', '#f0d5a2'),
  草原: ramp('#3a4322', '#505c2b', '#697636', '#828f43', '#9ba653', '#b3bb69', '#c9cf86'),
  针叶: ramp('#1a2b26', '#243b32', '#30503f', '#40654c', '#547b5a', '#6c906a', '#88a67f'),
  苔原: ramp('#3e4238', '#55584a', '#6d6e5b', '#86866e', '#9e9c84', '#b5b29b', '#cbc8b4'),
  冰雪: ramp('#8592a3', '#a9b5c3', '#cbd4de', '#dde5ec', '#e9eff4', '#f5f7f9'),
};
const ROCK = ramp('#2c2a2e', '#403d40', '#575254', '#706968', '#8a817c', '#a39a92');

/** 邻：隔壁的图块（dx、dy 是 −1、0、1），给了岸边才接得严 */
export function 算地(world: World, tile: FineTile, 邻?: (dx: number, dy: number) => FineTile | undefined): 地料 {
  const opts = { minRiverGrade: 2, reliefNoise: true };
  const frame = frameOf(tile);
  const S = tile.side;
  const N = S * S;
  const kind = new Uint8Array(N);
  const inland = new Uint8Array(N);
  const level = new Uint8Array(N);
  const h = new Float32Array(N);
  const W = world.grid.width;
  const gpx0 = frame.cellX0 * FINE_PER_UNIT;
  const gpy0 = frame.cellY0 * FINE_PER_UNIT;

  const CN = frame.units + 2;
  let cellH = new Float32Array(0);
  /** 地面高低（细像素坐标，可以稍稍出界）：只看全球坐标，相邻图块接得上 */
  const 高函 = (px: number, py: number): number => {
    const u = px / FINE_PER_UNIT - 0.5, v = py / FINE_PER_UNIT - 0.5, ix = Math.floor(u), iy = Math.floor(v), fx = u - ix, fy = v - iy, r0 = (iy + 1) * CN + ix + 1, r1 = r0 + CN;
    const hv = (cellH[r0] * (1 - fx) + cellH[r0 + 1] * fx) * (1 - fy) + (cellH[r1] * (1 - fx) + cellH[r1 + 1] * fx) * fy;
    return 0.014 + Math.max(0, hv * 1.1 + (vnoise((gpx0 + px) / 37, (gpy0 + py) / 37, 3) - 0.5) * 0.26 * Math.min(1, hv * 2));
  };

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
                }
              }
            }
          }
        }
      }
    }

    cellH = new Float32Array(CN * CN);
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

  // 底色：气候带的草色揉开了过渡，加大块明暗；高处露石头，坡面朝西北的亮、背着的暗
  const texSide = tile.fill === 'water' ? 1 : S / 2;
  const tex = tile.fill === 'water' ? new Uint8Array([0, 0, 0, 255]) : new Uint8Array(texSide * texSide * 4);
  if (tile.fill !== 'water') {
    const 平 = new Map<带, Float32Array>(), 取 = (b: 带) => { let r = 平.get(b); if (!r) 平.set(b, (r = Float32Array.from(草色[b].flat()))); return r; };
    const 揉: Float32Array[] = new Array(GN * GN), R = 3;
    for (let y = 0; y < GN; y++) for (let x = 0; x < GN; x++) {
      const 己 = 带图[y * GN + x]; let 同 = true; for (const [a, b] of [[-R, -R], [R, -R], [-R, R], [R, R], [0, -R], [0, R], [-R, 0], [R, 0]]) if (带图[Math.max(0, Math.min(GN - 1, y + b)) * GN + Math.max(0, Math.min(GN - 1, x + a))] !== 己) { 同 = false; break; }
      if (同) { 揉[y * GN + x] = 取(己); continue; }
      const c = new Float32Array(21); for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const r = 取(带图[Math.max(0, Math.min(GN - 1, y + b)) * GN + Math.max(0, Math.min(GN - 1, x + a))]); for (let k = 0; k < 21; k++) c[k] += r[k] / 49; } 揉[y * GN + x] = c;
    }
    const 石 = Float32Array.from(ROCK.flat()), 色在 = (r: Float32Array, n: number, v: number, k: number) => { const t = Math.max(0, Math.min(n - 1.001, v * (n - 1))), i = Math.floor(t); return r[i * 3 + k] + (r[i * 3 + 3 + k] - r[i * 3 + k]) * (t - i); };
    for (let ty = 0; ty < texSide; ty++) for (let tx = 0; tx < texSide; tx++) {
      const px = tx * 2 + 1, py = ty * 2 + 1, gpx = gpx0 + px, gpy = gpy0 + py, i = py * S + px, o = (ty * texSide + tx) * 4, 坡 = h[Math.max(0, py - 7) * S + Math.max(0, px - 7)] - h[Math.min(S - 1, py + 7) * S + Math.min(S - 1, px + 7)];
      const v = 0.5 + (vnoise(gpx / 26, gpy / 26, 5) - 0.5) * 0.4 + (vnoise(gpx / 7, gpy / 7, 15) - 0.5) * 0.22 - Math.max(-0.16, Math.min(0.16, 坡 * 0.9));
      const u = Math.max(0, Math.min(GN - 1.001, px / G - 0.5)), w = Math.max(0, Math.min(GN - 1.001, py / G - 0.5)), a = Math.floor(u), b = Math.floor(w), fu = u - a, fw = w - b, q = b * GN + a, c0 = 揉[q], c1 = 揉[q + 1], c2 = 揉[q + GN], c3 = 揉[q + GN + 1], 一色 = c0 === c1 && c0 === c2 && c0 === c3, 带名 = 带图[q];
      const 露 = 带名 === '冰雪' || 带名 === '荒漠' ? 0 : Math.max(0, Math.min(1, (h[i] - 0.56 + (vnoise(gpx / 8, gpy / 8, 31) - 0.5) * 0.3) * 5));
      for (let k = 0; k < 3; k++) { let c = 一色 ? 色在(c0, 7, v, k) : (色在(c0, 7, v, k) * (1 - fu) + 色在(c1, 7, v, k) * fu) * (1 - fw) + (色在(c2, 7, v, k) * (1 - fu) + 色在(c3, 7, v, k) * fu) * fw; if (露) c += (色在(石, 6, 0.62 + (v - 0.5) * 0.8, k) - c) * 露; tex[o + k] = c; }
      tex[o + 3] = 带名 === '冰雪' ? 0 : 255; // 冰岸没有沙滩
    }
  }

  // 岸线、河岸、田
  let 岸图: Uint8Array = new Uint8Array([255, 255, 0, 0]), 岸图边 = 1, 岸线: Float32Array | null = null;
  // 四周多算一圈隔壁图块的陆地，岸边的浅水、沙滩、坡脚过了图块边界也接得上
  const 大边 = S + 圈宽 * 2, 大陆 = new Uint8Array(大边 * 大边); let 有陆 = tile.fill !== 'water', 有海 = false, 有河 = false;
  for (let py = 0; py < S; py++) for (let px = 0, i = py * S, o = (py + 圈宽) * 大边 + 圈宽; px < S; px++, i++, o++) { if (kind[i] === Kind.Sea) 有海 = true; else 大陆[o] = 1; if (kind[i] === Kind.Inland) 有河 = true; }
  for (let py = -圈宽; py < S + 圈宽; py++) for (let px = -圈宽; px < S + 圈宽; px++) {
    if (px === 0 && py >= 0 && py < S) px = S;
    const dx = px < 0 ? -1 : px >= S ? 1 : 0, dy = py < 0 ? -1 : py >= S ? 1 : 0, 隔 = 邻?.(dx, dy), o = (py + 圈宽) * 大边 + px + 圈宽;
    if (!隔) { 大陆[o] = 大陆[(Math.max(0, Math.min(S - 1, py)) + 圈宽) * 大边 + Math.max(0, Math.min(S - 1, px)) + 圈宽]; continue; }
    if (隔.fill === 'mixed') { const j = (py - dy * S) * S + px - dx * S; 大陆[o] = (隔.land[j >> 3] >> (j & 7)) & 1; } else 大陆[o] = 隔.fill === 'land' ? 1 : 0;
    if (!大陆[o]) { const gy = Math.min(world.grid.height - 1, Math.max(0, frame.cellY0 + Math.floor(py / FINE_PER_UNIT))), gx = frame.cellX0 + Math.floor(px / FINE_PER_UNIT) + W; let 湖 = true; for (let b = -1; b <= 1 && 湖; b++) for (let a = -1; a <= 1; a++) if (world.mask[Math.min(world.grid.height - 1, Math.max(0, gy + b)) * W + ((gx + a) % W)] === 1) { 湖 = false; break; } if (湖) 大陆[o] = 1; }
    if (大陆[o]) 有陆 = true; else 有海 = true;
  }
  if (有陆) {
    岸图边 = S; 岸图 = new Uint8Array(N * 4);
    const 陆 = new Uint8Array(N), 岸 = (岸线 = 有海 ? 顺边(大陆, 大边, 34) : null); let 河: Float32Array | null = null; if (有河) { for (let i = 0; i < N; i++) 陆[i] = kind[i] === Kind.Inland ? 1 : 0; 河 = 顺边(陆, S, 6); }
    for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
      const i = py * S + px, o = i * 4; 岸图[o] = 岸 ? Math.max(0, Math.min(255, Math.round(((岸[(py + 圈宽) * 大边 + px + 圈宽] + 8) / 40) * 255))) : 0; 岸图[o + 1] = 河 ? Math.max(0, Math.min(255, Math.round(((河[i] + 4) / 8) * 255))) : 255;
      if (kind[i] !== Kind.Land || h[i] > 0.27) continue; const 带名 = 带图[Math.floor(py / G) * GN + Math.floor(px / G)];
      if (带名 !== '季风' && 带名 !== '温带' && 带名 !== '地中海') continue;
      岸图[o + 2] = Math.max(0, Math.min(255, ((vnoise((gpx0 + px) / 48, (gpy0 + py) / 48, 41) - 0.63) * 9 + 0.5) * 255 * Math.min(1, (0.27 - h[i]) * 20))); 岸图[o + 3] = 带名 === '季风' ? 255 : 0;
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

  const blocks: 地料['blocks'] = [];
  const 山: number[] = [], 树: number[] = [], 兽: number[] = [];
  const 高边 = tile.fill === 'water' ? 0 : S / 格距 + 1, 高 = new Float32Array(高边 * 高边);
  if (tile.fill !== 'water') {
    const n = 高边, 宽格 = BLOCK / 格距, 大 = n + 2, 圈 = new Float32Array(大 * 大), 要 = new Uint8Array((n - 1) * (n - 1));
    for (let y = 0; y < 大; y++) for (let x = 0; x < 大; x++) { // 到了海边就平下去，不留悬空的边
      const px = (x - 1) * 格距, py = (y - 1) * 格距, 离 = 岸线 ? -岸线[(py + 圈宽) * 大边 + px + 圈宽] : 99, t = Math.max(0, Math.min(1, 离 / 11)); 圈[y * 大 + x] = 0.012 + (高函(px, py) - 0.012) * t * t * (3 - 2 * t);
    }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) 高[y * n + x] = 圈[(y + 1) * 大 + x + 1];
    for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) if (kind[py * S + px] !== Kind.Sea) { // 岸外多铺两个细像素，岸线由着色器裁
      const x0 = Math.floor(Math.max(0, px - 2) / 格距), x1 = Math.floor(Math.min(S - 1, px + 2) / 格距), y0 = Math.floor(Math.max(0, py - 2) / 格距), y1 = Math.floor(Math.min(S - 1, py + 2) / 格距); 要[y0 * (n - 1) + x0] = 要[y0 * (n - 1) + x1] = 要[y1 * (n - 1) + x0] = 要[y1 * (n - 1) + x1] = 1; }
    for (let bz = 0; bz < S / BLOCK; bz++) for (let bx = 0; bx < S / BLOCK; bx++) {
      const 号 = new Int32Array((宽格 + 1) ** 2).fill(-1), pos: number[] = [], nor: number[] = [], idx: number[] = [];
      const 点 = (a: number, b: number): number => { const k = b * (宽格 + 1) + a; if (号[k] >= 0) return 号[k]; const x = bx * 宽格 + a, y = bz * 宽格 + b, o = (y + 1) * 大 + x + 1, 斜 = (2 * 格距) / FINE_PER_UNIT / 1.7, nx = 圈[o - 1] - 圈[o + 1], nz = 圈[o - 大] - 圈[o + 大], l = Math.hypot(nx, 斜, nz); pos.push((x * 格距) / FINE_PER_UNIT, 圈[o], (y * 格距) / FINE_PER_UNIT); nor.push(nx / l, 斜 / l, nz / l); return (号[k] = pos.length / 3 - 1); };
      const 裙 = (u: number, v: number) => { const o = pos.length / 3; for (const k of [u, v]) { pos.push(pos[k * 3], -0.3, pos[k * 3 + 2]); nor.push(nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2]); } idx.push(o, o + 1, v, o, v, u); };
      for (let b = 0; b < 宽格; b++) for (let a = 0; a < 宽格; a++) if (要[(bz * 宽格 + b) * (n - 1) + bx * 宽格 + a]) { const p = 点(a, b), q = 点(a + 1, b), r = 点(a + 1, b + 1), t = 点(a, b + 1); idx.push(p, t, r, p, r, q);
        const X = bx * 宽格 + a, Y = bz * 宽格 + b; // 图块边上往下垂一道裙边，两块高低差一丝也不露缝
        if (Y === n - 2) 裙(t, r); if (X === n - 2) 裙(r, q); if (X === 0) 裙(p, t);
      }
      if (idx.length) blocks.push({ bx, bz, 面: { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint32Array(idx) } });
    }

    const U = FINE_PER_UNIT;
    const 陆 = (px: number, py: number) => px >= 0 && py >= 0 && px < S && py < S && kind[py * S + px] === Kind.Land;
    // 山：地势越高，山越密越大。格子加抖动，全球统一编号，跨图块也不会重
    const 面高 = (px: number, py: number) => 地面高({ 高, 高边 }, (px + 0.5) / U, (py + 0.5) / U);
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
      山.push((px + 0.5) / U, 面高(px, py) - 0.05, (py + 0.5) / U, 宽, 高, hash2(gx, gy, 56) * 6.283, Math.floor(hash2(gx, gy, 57) * 6), 带号[带名]);
      const 占 = Math.floor(宽 * U * 0.8);
      for (let y = Math.max(0, py - 占); y <= Math.min(S - 1, py + 占); y++) for (let x = Math.max(0, px - 占); x <= Math.min(S - 1, px + 占); x++) if ((x - px) ** 2 + (y - py) ** 2 < 占 * 占) 有山[y * S + x] = 1;
    }
    // 兽：左右能走动，身边、身前留一小块空地，不让树挡住
    const 兽格 = 38, 空地 = new Uint8Array(N);
    for (let gy = Math.ceil(gpy0 / 兽格); gy * 兽格 < gpy0 + S; gy++) for (let gx = Math.ceil(gpx0 / 兽格); gx * 兽格 < gpx0 + S; gx++) {
      const px = Math.floor(gx * 兽格 + hash2(gx, gy, 71) * 30) - gpx0, py = Math.floor(gy * 兽格 + hash2(gx, gy, 72) * 30) - gpy0;
      if (!陆(px, py) || !陆(px - 10, py) || !陆(px + 10, py) || 有山[py * S + px] || 岸距[py * S + px] < 4) continue;
      const 种 = 养兽(带在(px, py), frame.west + px / 120, frame.north - py / 120, hash2(gx, gy, 73));
      if (种 < 0) continue;
      兽.push((px + 0.5) / U, 面高(px, py), (py + 0.5) / U, 种, hash2(gx, gy, 74));
      for (let y = Math.max(0, py - 3); y <= Math.min(S - 1, py + 15); y++) for (let x = Math.max(0, px - 15); x <= Math.min(S - 1, px + 15); x++) 空地[y * S + x] = 1;
    }
    const 树格 = 5;
    for (let gy = Math.ceil(gpy0 / 树格); gy * 树格 < gpy0 + S; gy++) for (let gx = Math.ceil(gpx0 / 树格); gx * 树格 < gpx0 + S; gx++) {
      const px = Math.floor(gx * 树格 + hash2(gx, gy, 61) * 树格) - gpx0, py = Math.floor(gy * 树格 + hash2(gx, gy, 62) * 树格) - gpy0;
      if (!陆(px, py) || 有山[py * S + px] || 空地[py * S + px]) continue;
      const i = py * S + px, 林 = vnoise((gpx0 + px) / 30, (gpy0 + py) / 30, 9) * 0.7 + vnoise((gpx0 + px) / 9, (gpy0 + py) / 9, 10) * 0.3;
      if (h[i] < 0.24 && vnoise((gpx0 + px) / 48, (gpy0 + py) / 48, 41) > 0.6) continue; // 田里不长树
      const 种 = 种树(带在(px, py), frame.west + px / 120, frame.north - py / 120, 岸距[i], 林, hash2(gx, gy, 63), hash2(gx, gy, 64));
      if (种 < 0) continue;
      树.push((px + 0.5) / U, 面高(px, py), (py + 0.5) / U, 0.8 + 0.45 * hash2(gx, gy, 65), 种, hash2(gx, gy, 66));
    }
  }
  return { frame, side: S, kind, level, tex, texSide, 岸图, 岸图边, 高, 高边, depth: depBytes, depthSide: DS, blocks, 山: new Float32Array(山), 树: new Float32Array(树), 兽: new Float32Array(兽) };
}
