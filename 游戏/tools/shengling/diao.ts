// 捏小模型、打光、拍成小图。模型是一堆圆滚滚的块（椭球、两头粗细不同的圆柱），挨着的地方自己融在一起。
// 坐标：x 朝前（头在右），y 朝上，z 朝着看的人。
import { deflateSync } from 'node:zlib';

export type 三 = [number, number, number];
export type 色 = [number, number, number];
/** 花纹：模型上一点 → 换成什么颜色，不换就返回 null */
export type 纹 = (p: 三) => string | null;
export interface 块 { 心: 三; 径: 三; /** 绕 z、绕 y、绕 x 转多少度 */ 转?: 三; 尾?: 三; 尾径?: number; 色: string; 纹?: 纹; /** 和别的块融得多软，0 是硬接 */ 软?: number; /** 自己发亮（眼睛的高光） */ 亮?: boolean; /** 不是球，是方的：径是半长宽高，数是棱角多圆 */ 方?: number; /** 面上毛糙多少 */ 糙?: number; 糙密?: number }
export const 球 = (心: 三, 径: number | 三, 色: string, 别: Partial<块> = {}): 块 => ({ 心, 径: typeof 径 === 'number' ? [径, 径, 径] : 径, 色, ...别 });
export const 柱 = (头: 三, 尾: 三, 粗: number, 细: number, 色: string, 别: Partial<块> = {}): 块 => ({ 心: 头, 尾, 径: [粗, 粗, 粗], 尾径: 细, 色, ...别 });
/** 一串点连成的弯条：尾巴、鼻子、棕榈叶 */
export const 弯 = (点: 三[], 粗: number, 细: number, 色: string, 别: Partial<块> = {}): 块[] => 点.slice(1).map((q, i) => { const n = 点.length - 1; return 柱(点[i], q, 粗 + ((细 - 粗) * i) / n, 粗 + ((细 - 粗) * (i + 1)) / n, 色, 别); });

const 解 = (h: string): 色 => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const 哈 = (x: number, y: number, z: number) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647 ^ 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** 三维的柔和噪声，0..1 */
export function 噪(x: number, y: number, z: number): number {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), s = (t: number) => t * t * (3 - 2 * t), a = s(x - X), b = s(y - Y), c = s(z - Z), m = (p: number, q: number, t: number) => p + (q - p) * t;
  return m(m(m(哈(X, Y, Z), 哈(X + 1, Y, Z), a), m(哈(X, Y + 1, Z), 哈(X + 1, Y + 1, Z), a), b), m(m(哈(X, Y, Z + 1), 哈(X + 1, Y, Z + 1), a), m(哈(X, Y + 1, Z + 1), 哈(X + 1, Y + 1, Z + 1), a), b), c);
}
/** 一种颜色的明暗七阶：暗处偏冷，亮处偏暖 */
const 阶存 = new Map<string, 色[]>();
function 阶(h: string): 色[] {
  let r = 阶存.get(h); if (r) return r; const c = 解(h), 混 = (a: 色, b: 色, t: number): 色 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], 暗: 色 = [c[0] * 0.3 + 8, c[1] * 0.3 + 8, c[2] * 0.36 + 20], 明: 色 = [Math.min(255, c[0] * 1.22 + 34), Math.min(255, c[1] * 1.2 + 30), Math.min(255, c[2] * 1.12 + 16)];
  r = [混(c, 暗, 1), 混(c, 暗, 0.68), 混(c, 暗, 0.36), 混(c, 暗, 0.1), 混(c, 明, 0.2), 混(c, 明, 0.55), 混(c, 明, 0.95)]; 阶存.set(h, r); return r;
}

interface 备块 { q: 块; 型: 0 | 1; m: number[] | null; r2: 三; ba: 三; baba: number; 界: 三; 界径: number }
const 度 = Math.PI / 180;
function 备(们: 块[]): 备块[] {
  return 们.map((q) => {
    if (q.尾) { const ba: 三 = [q.尾[0] - q.心[0], q.尾[1] - q.心[1], q.尾[2] - q.心[2]]; return { q, 型: 1, m: null, r2: [0, 0, 0], ba, baba: ba[0] ** 2 + ba[1] ** 2 + ba[2] ** 2 || 1e-9, 界: [(q.心[0] + q.尾[0]) / 2, (q.心[1] + q.尾[1]) / 2, (q.心[2] + q.尾[2]) / 2], 界径: Math.hypot(...ba) / 2 + Math.max(q.径[0], q.尾径!) }; }
    let m: number[] | null = null;
    if (q.转) { const [a, b, c] = q.转.map((v) => v * 度), ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c); // R = Rz·Ry·Rx，求点用转置
      m = [ca * cb, sa * cb, -sb, ca * sb * sc - sa * cc, sa * sb * sc + ca * cc, cb * sc, ca * sb * cc + sa * sc, sa * sb * cc - ca * sc, cb * cc]; }
    return { q, 型: 0, m, r2: [q.径[0] ** 2, q.径[1] ** 2, q.径[2] ** 2], ba: [0, 0, 0], baba: 1, 界: q.心, 界径: q.方 === undefined ? Math.max(...q.径) : Math.hypot(...q.径) };
  });
}
function 离(b: 备块, x: number, y: number, z: number): number {
  const q = b.q; let px = x - q.心[0], py = y - q.心[1], pz = z - q.心[2], d: number;
  if (b.型 === 1) { const t = Math.max(0, Math.min(1, (px * b.ba[0] + py * b.ba[1] + pz * b.ba[2]) / b.baba)); d = Math.hypot(px - b.ba[0] * t, py - b.ba[1] * t, pz - b.ba[2] * t) - (q.径[0] + (q.尾径! - q.径[0]) * t); }
  else {
    if (b.m) { const m = b.m, X = m[0] * px + m[1] * py + m[2] * pz, Y = m[3] * px + m[4] * py + m[5] * pz; pz = m[6] * px + m[7] * py + m[8] * pz; px = X; py = Y; }
    if (q.方 !== undefined) { const r = q.方, a = Math.abs(px) - q.径[0] + r, b = Math.abs(py) - q.径[1] + r, c = Math.abs(pz) - q.径[2] + r; d = Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - r; }
    else { const k0 = Math.hypot(px / q.径[0], py / q.径[1], pz / q.径[2]), k1 = Math.hypot(px / b.r2[0], py / b.r2[1], pz / b.r2[2]); d = k1 < 1e-9 ? -Math.min(...q.径) : (k0 * (k0 - 1)) / k1; }
  }
  if (q.糙 && d < q.糙 * 3) { const f = q.糙密 ?? 14; d -= (噪(x * f, y * f, z * f) - 0.5) * 2 * q.糙; }
  return d;
}

export interface 拍法 { 宽: number; 高: number; /** 一个模型单位几个像素 */ 密: number; /** 脚底离图底多少像素 */ 底: number; /** 从上往下看多少度 */ 俯?: number; /** 头朝看的人转多少度 */ 侧?: number; 光?: 三; /** 水面高度，下面的不画 */ 水?: number; /** 描不描边 */ 边?: boolean; 细?: number; 软?: number; /** 云：边缘半透明，明暗柔和，不描边 */ 云?: boolean }
export interface 图 { 宽: number; 高: number; 数: Uint8ClampedArray }
export const 空图 = (宽: number, 高: number): 图 => ({ 宽, 高, 数: new Uint8ClampedArray(宽 * 高 * 4) });

export function 拍(们: 块[], f: 拍法): 图 {
  const { 宽: W, 高: H, 密 } = f, 细 = f.细 ?? 3, 出 = 空图(W, H), 俯 = (f.俯 ?? 16) * 度, 侧 = (f.侧 ?? 22) * 度, bs = 备(们), 通软 = f.软 ?? 0.03;
  const cs = Math.cos(侧), ss = Math.sin(侧), cp = Math.cos(俯), sp = Math.sin(俯);
  // 看过去的三根轴（在模型坐标里）：右、上、往里
  const 转回 = (x: number, y: number, z: number): 三 => [x * cs + z * ss, y, -x * ss + z * cs]; // 世界 → 模型
  const 右 = 转回(1, 0, 0), 上 = 转回(0, cp, -sp), 里 = 转回(0, -sp, -cp);
  const L0 = f.光 ?? [-0.15, 0.82, 0.55], Ll = Math.hypot(...L0), 光 = 转回(L0[0] / Ll, L0[1] / Ll, L0[2] / Ll), 水 = f.水 ?? -1e9;
  // 每块在图上的影子框，光线先挑可能碰到的
  const 框 = bs.map((b) => ({ u: b.界[0] * 右[0] + b.界[1] * 右[1] + b.界[2] * 右[2], v: b.界[0] * 上[0] + b.界[1] * 上[1] + b.界[2] * 上[2], r: b.界径 + 通软 + (b.q.糙 ?? 0) * 2 + 0.01 }));
  const 场 = (用: 备块[], x: number, y: number, z: number): number => { let d = 1e9; for (const b of 用) { const e = 离(b, x, y, z), k = b.q.软 ?? 通软; if (k > 0 && d < 1e8) { const h = Math.max(0, k - Math.abs(d - e)) / k; d = Math.min(d, e) - h * h * k * 0.25; } else d = Math.min(d, e); } return d; };
  const 深 = new Float32Array(W * H).fill(1e9), 亮 = new Float32Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let R = 0, G = 0, B = 0, A = 0, 近 = 1e9;
    for (let sy = 0; sy < 细; sy++) for (let sx = 0; sx < 细; sx++) {
      const u = (x + (sx + 0.5) / 细 - W / 2) / 密, v = (H - f.底 - y - (sy + 0.5) / 细) / 密, 用: 备块[] = []; for (let i = 0; i < bs.length; i++) if ((u - 框[i].u) ** 2 + (v - 框[i].v) ** 2 < 框[i].r ** 2) 用.push(bs[i]); if (!用.length) continue;
      const ox = 右[0] * u + 上[0] * v - 里[0] * 4, oy = 右[1] * u + 上[1] * v - 里[1] * 4, oz = 右[2] * u + 上[2] * v - 里[2] * 4;
      let t = 0, 中 = false; { let 始 = 1e9; for (const b of 用) 始 = Math.min(始, (b.界[0] - ox) * 里[0] + (b.界[1] - oy) * 里[1] + (b.界[2] - oz) * 里[2] - b.界径 - 0.05); t = Math.max(0, 始); }
      for (let i = 0; i < 90 && t < 9; i++) { const d = 场(用, ox + 里[0] * t, oy + 里[1] * t, oz + 里[2] * t); if (d < 0.0016) { 中 = true; break; } t += d * 0.8; }
      if (!中) continue; const p: 三 = [ox + 里[0] * t, oy + 里[1] * t, oz + 里[2] * t]; if (p[1] < 水) continue;
      const e = 0.004, 差 = (a: number, b: number, c: number) => 场(用, p[0] + a * e, p[1] + b * e, p[2] + c * e), d1 = 差(1, -1, -1), d2 = 差(-1, -1, 1), d3 = 差(-1, 1, -1), d4 = 差(1, 1, 1);
      let nx = d1 - d2 - d3 + d4, ny = -d1 - d2 + d3 + d4, nz = -d1 + d2 - d3 + d4; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      let 选 = 用[0], 小 = 1e9; for (const b of 用) { const d = 离(b, ...p); if (d < 小) { 小 = d; 选 = b; } }
      const h = 选.q.纹?.(p) ?? 选.q.色; let 调: number;
      if (选.q.亮) 调 = 5;
      else {
        const 照 = nx * 光[0] + ny * 光[1] + nz * 光[2], 蔽 = (1 - Math.min(1, Math.max(0, 场(用, p[0] + nx * 0.05, p[1] + ny * 0.05, p[2] + nz * 0.05) / 0.05))) * 0.6 + (1 - Math.min(1, Math.max(0, 场(用, p[0] + nx * 0.14, p[1] + ny * 0.14, p[2] + nz * 0.14) / 0.14))) * 0.4, 沿 = Math.abs(nx * 里[0] + ny * 里[1] + nz * 里[2]);
        调 = f.云 ? 3 + 照 * 2.2 + ny * 0.5 - 蔽 * 0.7 + p[1] * 1.1 : 2.35 + 照 * 2.7 + ny * 0.5 - 蔽 * 2 - (1 - 沿) ** 3 * 0.9 + (噪(p[0] * 26, p[1] * 26, p[2] * 26) - 0.5) * 0.35;
      }
      const r = 阶(h), i = Math.max(0, Math.min(5.999, 调)), k = Math.floor(i), 滑 = f.云 ? Math.max(0, Math.min(1, (i - k - 0.15) / 0.7)) : Math.max(0, Math.min(1, (i - k - 0.3) / 0.4)); // 一阶一阶的，边上略微过渡
      R += r[k][0] + (r[k + 1][0] - r[k][0]) * 滑; G += r[k][1] + (r[k + 1][1] - r[k][1]) * 滑; B += r[k][2] + (r[k + 1][2] - r[k][2]) * 滑; A++; 近 = Math.min(近, t);
    }
    if (A) { 亮.set([R / A, G / A, B / A, A / 细 / 细], (y * W + x) * 4); 深[y * W + x] = 近; }
  }
  if (f.云) { for (let o = 0; o < W * H * 4; o += 4) if (亮[o + 3]) 出.数.set([亮[o], 亮[o + 1], 亮[o + 2], 亮[o + 3] * 255], o); return 出; }
  // 收成小图：里头前后错开的地方压一道暗线，外头描一圈深色边
  const 有 = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && 亮[(y * W + x) * 4 + 3] >= 0.5;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, o = i * 4;
    if (有(x, y)) { let k = 1; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (有(x + a, y + b) && 深[i] - 深[(y + b) * W + x + a] > 0.075) k = 0.62; 出.数.set([亮[o] * k, 亮[o + 1] * k, 亮[o + 2] * k, 255], o); }
    else if (f.边 !== false) {
      let R = 0, G = 0, B = 0, n = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (有(x + a, y + b)) { const j = ((y + b) * W + x + a) * 4; R += 亮[j]; G += 亮[j + 1]; B += 亮[j + 2]; n++; }
      if (n && !(f.水 !== undefined && !有(x, y + 1) && 有(x, y - 1) && y > H - f.底 - 2)) 出.数.set([R / n * 0.2 + 10, G / n * 0.2 + 7, B / n * 0.2 + 8, 255], o);
    }
  }
  return 出;
}

export const 点 = (g: 图, x: number, y: number, h: string, a = 255) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= g.宽 || y >= g.高) return; const o = (y * g.宽 + x) * 4, c = 解(h), k = a / 255, 旧 = g.数[o + 3] / 255, 新 = k + 旧 * (1 - k); for (let i = 0; i < 3; i++) g.数[o + i] = (c[i] * k + g.数[o + i] * 旧 * (1 - k)) / (新 || 1); g.数[o + 3] = 新 * 255; };
/** 一张张小图排成大图 */
export function 拼(们: 图[], 列: number): 图 {
  const { 宽, 高 } = 们[0], 出 = 空图(宽 * 列, 高 * Math.ceil(们.length / 列));
  们.forEach((g, k) => { for (let y = 0; y < 高; y++) 出.数.set(g.数.subarray(y * 宽 * 4, (y + 1) * 宽 * 4), ((Math.floor(k / 列) * 高 + y) * 出.宽 + (k % 列) * 宽) * 4); });
  return 出;
}
/** 透明的地方也填上邻近的颜色：缩小时边上才不会发黑发白 */
export function 渗(g: 图, 圈 = 6): 图 {
  const { 宽: W, 高: H, 数 } = g; let 有 = Uint8Array.from({ length: W * H }, (_, i) => (数[i * 4 + 3] ? 1 : 0));
  for (let r = 0; r < 圈; r++) { const 新 = 有.slice(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (有[i]) continue; let R = 0, G = 0, B = 0, n = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= W || Y >= H || !有[Y * W + X]) continue; const j = (Y * W + X) * 4; R += 数[j]; G += 数[j + 1]; B += 数[j + 2]; n++; } if (n) { 数[i * 4] = R / n; 数[i * 4 + 1] = G / n; 数[i * 4 + 2] = B / n; 新[i] = 1; } } 有 = 新; }
  return g;
}
const 表 = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const 校 = (b: Uint8Array) => { let c = 0xffffffff; for (const v of b) c = 表[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function 成png(g: 图): Buffer {
  const 段 = (名: string, 体: Buffer) => { const a = Buffer.concat([Buffer.from(名, 'latin1'), 体]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(体.length); c.writeUInt32BE(校(a)); return Buffer.concat([l, a, c]); };
  const 头 = Buffer.alloc(13); 头.writeUInt32BE(g.宽, 0); 头.writeUInt32BE(g.高, 4); 头.set([8, 6, 0, 0, 0], 8);
  const 行 = Buffer.alloc((g.宽 * 4 + 1) * g.高); for (let y = 0; y < g.高; y++) 行.set(g.数.subarray(y * g.宽 * 4, (y + 1) * g.宽 * 4), y * (g.宽 * 4 + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), 段('IHDR', 头), 段('IDAT', deflateSync(行)), 段('IEND', Buffer.alloc(0))]);
}
