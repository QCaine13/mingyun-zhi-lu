// 从零画一头驮货的单峰骆驼：四个朝向，一帧站着、八帧走路（同侧的腿一起迈）。
// 用法：node tools/sprites/camel.mjs  → 写出 public/sprites/npc/camel.png/.json
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

const DIR = new URL('../../public/sprites/npc/', import.meta.url), W = 104, H = 84, 底 = 4, 地 = H - 底 - 1, 列 = 9;
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), ramp = (...s) => s.map(hex);
const 毛 = ramp('#4d3420', '#70502f', '#957043', '#b78f5b', '#d2ae78', '#e6cb98'), 暗 = ramp('#33220f', '#4a3219', '#644626', '#7c5a34'), 毯 = ramp('#4a1512', '#7a2119', '#a83324', '#c9533a'), 包 = ramp('#5b4a30', '#83704c', '#ab9668', '#cdb988', '#e2d3a8');
const 绳 = hex('#4a3320'), 黑 = hex('#1d140e'), 金 = hex('#d9a83c'), 蓝 = hex('#2f4f78'), 边 = hex('#2a1a10');
const out = new Uint8Array(W * 列 * H * 4 * 4), 全宽 = W * 列;

for (const [行, 向] of ['down', 'left', 'right', 'up'].entries()) for (let 帧 = 0; 帧 < 列; 帧++) {
  const 格 = new Map(), 放 = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x > 0 && x < W - 1 && y > 0 && y <= 地) 格.set(y * W + x, c); };
  const 阶 = (r, v, x, y) => r[Math.max(0, Math.min(r.length - 1, Math.floor(v * r.length + ((Math.round(x) + Math.round(y)) & 1 ? 0.18 : -0.18))))];
  const 圆 = (cx, cy, rx, ry, r, 亮 = 0) => { for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) { const u = (x - cx) / rx, v = (y - cy) / ry; if (u * u + v * v <= 1) 放(x, y, 阶(r, 0.58 + 亮 - v * 0.34 - u * 0.14, x, y)); } };
  const 肢 = (点, 粗, r, 亮 = 0) => { for (let i = 1; i < 点.length; i++) { const [a, b] = [点[i - 1], 点[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2); for (let k = 0; k <= n; k++) { const t = k / n, w = 粗[i - 1] + (粗[i] - 粗[i - 1]) * t, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; for (let j = -w; j <= w; j += 0.5) 放(x + j, y, 阶(r, 0.6 + 亮 - (j / (w || 1)) * 0.2, x + j, y)); } } };
  const 走 = 帧 > 0, 相 = ((帧 - 1) / 8) * Math.PI * 2, 颠 = 走 ? Math.round(Math.abs(Math.sin(相)) * 1.2) : 0;
  const 步 = (p) => 走 ? { 摆: Math.cos(相 + p) * 7, 抬: Math.max(0, Math.sin(相 + p)) * 5 } : { 摆: 0, 抬: 0 };
  if (向 === 'left' || 向 === 'right') { // 先朝右画，朝左再翻过来
    const 腿 = (x, 前, p, r, 亮) => { const { 摆, 抬 } = 步(p), 膝 = [x + 摆 * 0.45 + (前 ? 1.5 : -2), 61 - 抬 * 0.5], 脚 = [x + 摆, 地 - 抬]; 肢([[x, 44 + 颠], 膝, [脚[0], 脚[1] - 2]], [前 ? 4.4 : 5.4, 2.6, 2], r, 亮); 圆(膝[0], 膝[1], 3, 2.6, r, 亮); for (let j = -3; j <= 4; j++) { 放(脚[0] + j, 脚[1], r[0]); 放(脚[0] + j * 0.8, 脚[1] - 1, r[1]); 放(脚[0] + j * 0.7, 脚[1] - 2, r[1]); } };
    腿(36, false, Math.PI, 暗, 0); 腿(63, true, Math.PI, 暗, 0);
    肢([[24, 38 + 颠], [20.5, 45 + 颠], [20.5, 53 + 颠]], [1.4, 1, 1], 毛, -0.2); 圆(20.5, 55 + 颠, 1.8, 3, 暗);
    圆(46, 40 + 颠, 23, 11.5, 毛); 圆(30, 40 + 颠, 9, 10, 毛, 0.02); 圆(46, 28 + 颠, 11, 10, 毛, 0.12); 圆(64, 40 + 颠, 8, 9, 毛, 0.04);
    肢([[66, 40 + 颠], [73, 43 + 颠], [79, 36 + 颠], [81, 25 + 颠], [82, 18 + 颠]], [7, 5.6, 4.6, 3.6, 3.4], 毛, 0.04);
    for (let i = 0; i < 9; i++) 放(73 + i * 0.8, 49 + 颠 - i * 1.2, 暗[1]); // 颈下的长毛
    圆(85, 16 + 颠, 6, 4.4, 毛, 0.14); 圆(91, 18 + 颠, 4.4, 3.2, 毛, 0.08); 圆(80.5, 11.5 + 颠, 1.4, 2.4, 暗, 0.2);
    放(86, 14 + 颠, 黑); 放(87, 14 + 颠, 黑); 放(86, 13 + 颠, 暗[1]); 放(94, 17 + 颠, 黑); for (let x = 90; x < 95; x++) 放(x, 20 + 颠, 暗[0]);
    for (let y = 12; y < 21; y++) 放(88 - (y > 16 ? 1 : 0), y + 颠, 毯[2]); for (let x = 81; x < 88; x++) 放(x, 17 + 颠, 毯[2]); // 笼头
    腿(32, false, 0, 毛, 0.02); 腿(60, true, 0, 毛, 0.02);
    for (let y = 21; y < 46; y++) for (let x = 35; x < 58; x++) if (y > 24 - Math.sqrt(Math.max(0, 1 - ((x - 46) / 11.5) ** 2)) * 5) 放(x, y + 颠, y > 43 ? (x % 2 ? 金 : 毯[1]) : x < 37 || x > 55 ? 金 : (x + y) % 8 === 0 || (x - y + 80) % 8 === 0 ? 蓝 : 阶(毯, 0.72 - (y - 21) * 0.016, x, y)); // 鞍毯
    圆(46.5, 35 + 颠, 12.5, 7.8, 包, 0.06); for (const x of [40, 47, 53]) for (let y = 28; y < 43; y++) if (((x - 46.5) / 12.5) ** 2 + ((y - 35) / 7.8) ** 2 < 1) 放(x + (y > 32 && y < 38 ? 1 : 0), y + 颠, 绳); // 货包
    for (let x = 35; x < 59; x++) if (((x - 46.5) / 12.5) ** 2 < 0.97) 放(x, 35 + 颠, 绳);
  } else {
    const 前 = 向 === 'down', 腿 = (x, p, r, 顶) => { const { 摆, 抬 } = 步(p), yy = 地 - 抬 - (前 ? Math.max(0, 摆) : Math.max(0, -摆)) * 0; 肢([[x, 顶], [x, yy - 2]], [3.6, 2.2], r); 圆(x, 62 - 抬 * 0.5, 2.9, 2.4, r); for (let j = -3; j <= 3; j++) { 放(x + j, yy, r[0]); 放(x + j * 0.9, yy - 1, r[1]); } };
    腿(44, 前 ? 0.6 : Math.PI, 暗, 48); 腿(60, 前 ? Math.PI + 0.6 : 0, 暗, 48);
    if (!前) { 肢([[52, 30], [52, 14 + 颠]], [4, 3.4], 毛); 圆(52, 11 + 颠, 4.6, 5.4, 毛, 0.06); for (const s of [-1, 1]) 圆(52 + s * 5, 8 + 颠, 1.6, 2.2, 暗, 0.2); for (let x = 48; x < 57; x++) 放(x, 13 + 颠, 毯[2]); }
    圆(52, 27 + 颠, 9, 9.5, 毛, 0.12); 圆(52, 41 + 颠, 12.5, 13, 毛, 前 ? 0 : 0.04);
    for (let x = 38; x <= 66; x++) { const y0 = 20 + Math.abs(x - 52) * 0.62; for (let y = Math.round(y0); y < y0 + 6; y++) 放(x, y + 颠, (x + y) % 6 === 0 ? 金 : 阶(毯, 0.75 - Math.abs(x - 52) * 0.02, x, y)); }
    for (const s of [-1, 1]) { 圆(52 + s * 16, 37 + 颠, 7, 10, 包, s < 0 ? 0.1 : -0.02); for (const y of [32, 39]) for (let x = -6; x <= 6; x++) if ((x / 7) ** 2 + ((y - 37) / 10) ** 2 < 0.95) 放(52 + s * 16 + x, y + 颠 + (Math.abs(x) < 3 ? 1 : 0), 绳); }
    腿(47, 前 ? 0 : Math.PI + 0.6, 毛, 48); 腿(57, 前 ? Math.PI : 0.6, 毛, 48);
    if (前) {
      肢([[52, 48 + 颠], [52, 38 + 颠], [52, 20 + 颠]], [6, 5, 4], 毛, 0.08); for (let y = 40; y < 52; y++) 放(52 + (y & 1), y + 颠, 暗[2]);
      for (const s of [-1, 1]) 圆(52 + s * 6, 9 + 颠, 1.7, 2.4, 暗, 0.25);
      圆(52, 13 + 颠, 5.6, 6, 毛, 0.16); 圆(52, 20 + 颠, 4.2, 5, 毛, 0.1);
      for (const s of [-1, 1]) { 放(52 + s * 4, 13 + 颠, 黑); 放(52 + s * 4, 14 + 颠, 黑); 放(52 + s * 4, 12 + 颠, 暗[0]); 放(52 + s * 2, 21 + 颠, 黑); }
      for (let x = 50; x < 55; x++) 放(x, 23 + 颠, 暗[0]); for (let x = 48; x < 57; x++) 放(x, 17 + 颠, 毯[2]);
    } else { 肢([[52, 36 + 颠], [52 + (走 ? Math.round(Math.sin(相)) : 0), 50 + 颠]], [1.4, 1], 暗); 圆(52 + (走 ? Math.round(Math.sin(相)) : 0), 52 + 颠, 1.8, 3, 暗); }
  }
  const 描 = new Map(格); for (const i of 格.keys()) for (const d of [1, -1, W, -W]) if (!格.has(i + d) && (i + d) / W < 地 + 1 && i + d > 0) 描.set(i + d, 边);
  for (const [i, c] of 描) { const y = Math.floor(i / W), x = 向 === 'left' ? W - 1 - (i % W) : i % W, o = ((行 * H + y) * 全宽 + 帧 * W + x) * 4; out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 255; }
}

const h = H * 4, raw = Buffer.alloc(h * (全宽 * 4 + 1)); for (let y = 0; y < h; y++) Buffer.from(out.buffer, y * 全宽 * 4, 全宽 * 4).copy(raw, y * (全宽 * 4 + 1) + 1);
const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(全宽); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
writeFileSync(new URL('camel.png', DIR), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
const { source: _s, qa: _q, ...样 } = JSON.parse(readFileSync(new URL('dog.json', DIR))), 色 = new Set(); for (let i = 0; i < out.length; i += 4) if (out[i + 3]) 色.add((out[i] << 16) | (out[i + 1] << 8) | out[i + 2]);
writeFileSync(new URL('camel.json', DIR), JSON.stringify({ ...样, name: 'camel', image: 'camel.png', frameWidth: W, frameHeight: H, fps: { down: 7, left: 7, right: 7, up: 7 }, baseline: 底, anchorX: W / 2, figureHeight: 72, paletteSize: 色.size, generator: 'tools/sprites/camel.mjs' }, null, 2) + '\n');
