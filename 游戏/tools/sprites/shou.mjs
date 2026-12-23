// 画驮兽的共用工具：四个朝向、九帧（一帧站着、八帧走路），画笔和写文件。骆驼、骡子都用它。
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

const DIR = new URL('../../public/sprites/npc/', import.meta.url), 列 = 9, 边 = [0x2a, 0x1a, 0x10];
export const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), ramp = (...s) => s.map(hex);

/** 画(笔, 向, 相, 走)：侧面先朝右画，朝左自动翻。相是走路的相位，走是不是在走 */
export function 画兽({ 名, W, H, 底 = 4, 身高, 步长 = 7, 画 }) {
  const 地 = H - 底 - 1, 全宽 = W * 列, out = new Uint8Array(全宽 * H * 4 * 4);
  for (const [行, 向] of ['down', 'left', 'right', 'up'].entries()) for (let 帧 = 0; 帧 < 列; 帧++) {
    const 格 = new Map(), 放 = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x > 0 && x < W - 1 && y > 0 && y <= 地) 格.set(y * W + x, c); };
    const 阶 = (r, v, x, y) => r[Math.max(0, Math.min(r.length - 1, Math.floor(v * r.length + ((Math.round(x) + Math.round(y)) & 1 ? 0.18 : -0.18))))];
    const 圆 = (cx, cy, rx, ry, r, 亮 = 0) => { for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) { const u = (x - cx) / rx, v = (y - cy) / ry; if (u * u + v * v <= 1) 放(x, y, 阶(r, 0.58 + 亮 - v * 0.34 - u * 0.14, x, y)); } };
    const 肢 = (点, 粗, r, 亮 = 0) => { for (let i = 1; i < 点.length; i++) { const [a, b] = [点[i - 1], 点[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2); for (let k = 0; k <= n; k++) { const t = k / n, w = 粗[i - 1] + (粗[i] - 粗[i - 1]) * t, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; for (let j = -w; j <= w; j += 0.5) 放(x + j, y, 阶(r, 0.6 + 亮 - (j / (w || 1)) * 0.2, x + j, y)); } } };
    const 走 = 帧 > 0, 相 = ((帧 - 1) / 8) * Math.PI * 2, 颠 = 走 ? Math.round(Math.abs(Math.sin(相)) * 1.2) : 0;
    const 步 = (p) => 走 ? { 摆: Math.cos(相 + p) * 步长, 抬: Math.max(0, Math.sin(相 + p)) * 5 } : { 摆: 0, 抬: 0 };
    画({ 放, 阶, 圆, 肢, 步, 颠, 走, 相, 地 }, 向);
    const 描 = new Map(格); for (const i of 格.keys()) for (const d of [1, -1, W, -W]) if (!格.has(i + d) && (i + d) / W < 地 + 1 && i + d > 0) 描.set(i + d, 边);
    for (const [i, c] of 描) { const y = Math.floor(i / W), x = 向 === 'left' ? W - 1 - (i % W) : i % W, o = ((行 * H + y) * 全宽 + 帧 * W + x) * 4; out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 255; }
  }
  const h = H * 4, raw = Buffer.alloc(h * (全宽 * 4 + 1)); for (let y = 0; y < h; y++) Buffer.from(out.buffer, y * 全宽 * 4, 全宽 * 4).copy(raw, y * (全宽 * 4 + 1) + 1);
  const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(全宽); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  writeFileSync(new URL(`${名}.png`, DIR), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
  const { source: _s, qa: _q, ...样 } = JSON.parse(readFileSync(new URL('dog.json', DIR))), 色 = new Set(); for (let i = 0; i < out.length; i += 4) if (out[i + 3]) 色.add((out[i] << 16) | (out[i + 1] << 8) | out[i + 2]);
  writeFileSync(new URL(`${名}.json`, DIR), JSON.stringify({ ...样, name: 名, image: `${名}.png`, frameWidth: W, frameHeight: H, fps: { down: 7, left: 7, right: 7, up: 7 }, baseline: 底, anchorX: W / 2, figureHeight: 身高, paletteSize: 色.size, generator: `tools/sprites/${名}.mjs` }, null, 2) + '\n');
}
