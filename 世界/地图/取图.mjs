// 从 qimingxing 的世界数据取三层：海陆、地形、逐月的风。运行：node 世界/地图/取图.mjs [qimingxing 路径]
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, deflateSync, crc32 } from 'node:zlib';
import { homedir } from 'node:os';
const 源 = (process.argv[2] ?? homedir() + '/qimingxing') + '/src/content/world/', 读 = (名) => gunzipSync(readFileSync(源 + 名 + '.bin.gz'));
const W = 2880, H = 1440, 掩 = 读('mask'), 高 = 读('relief'), 风 = 读('wind');
const 计 = {}; for (const v of 掩) 计[v] = (计[v] ?? 0) + 1; console.log('海陆取值', 计, '地形最大', 高.reduce((a, b) => Math.max(a, b), 0));
const 海 = (i) => 掩[i] !== 0; // 0 陆 1 海 2 湖
// 离岸多远：海里为正，陆上为负，每格 8 级，截到 ±15 格
const 远 = (是) => { const d = new Float32Array(W * H).fill(99); for (let i = 0; i < d.length; i++) if (是(i)) d[i] = 0;
  const 走 = (y, x, dy, dx, c) => { const yy = y + dy; if (yy < 0 || yy >= H) return; const v = d[yy * W + (x + dx + W) % W] + c; if (v < d[y * W + x]) d[y * W + x] = v; };
  for (let k = 0; k < 2; k++) { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { 走(y, x, 0, -1, 1); 走(y, x, -1, 0, 1); 走(y, x, -1, -1, 1.41); 走(y, x, -1, 1, 1.41); }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { 走(y, x, 0, 1, 1); 走(y, x, 1, 0, 1); 走(y, x, 1, 1, 1.41); 走(y, x, 1, -1, 1.41); } } return d; };
const 离陆 = 远((i) => !海(i)), 离海 = 远(海);
function png(w, h, 道, 取) { const 行 = w * 道 + 1, 生 = Buffer.alloc(行 * h); for (let y = 0; y < h; y++) { 生[y * 行] = 1; for (let x = 0; x < w; x++) for (let c = 0; c < 道; c++) 生[y * 行 + 1 + x * 道 + c] = (取(x, y, c) - (x ? 取(x - 1, y, c) : 0)) & 255; }
  const 块 = (名, 体) => { const b = Buffer.concat([Buffer.from(名), 体]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(体.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([l, b, c]); };
  const 头 = Buffer.alloc(13); 头.writeUInt32BE(w); 头.writeUInt32BE(h, 4); 头[8] = 8; 头[9] = 2; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), 块('IHDR', 头), 块('IDAT', deflateSync(生, { level: 9 })), 块('IEND', Buffer.alloc(0))]); }
const 夹 = (x) => Math.max(0, Math.min(255, Math.round(x)));
writeFileSync(new URL('./海陆.png', import.meta.url), png(W, H, 3, (x, y, c) => { const i = y * W + x; return c === 0 ? 夹(128 + (海(i) ? 离陆[i] - 0.5 : 0.5 - 离海[i]) * 8) : c === 1 ? 高[i] * 60 : 0; }));
// 风：12 个月竖着排，每格 2 度；红=向东，绿=向北，128 为静，8 级 = 1 米每秒
const 有 = new Int8Array(风.buffer, 风.byteOffset, 风.length);
writeFileSync(new URL('./风.png', import.meta.url), png(180, 90 * 12, 3, (x, y, c) => c < 2 ? 夹(128 + (有[(y * 180 + x) * 2 + c] === -128 ? 0 : 有[(y * 180 + x) * 2 + c])) : 0));
