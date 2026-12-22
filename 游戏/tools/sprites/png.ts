// Minimal PNG reader for sprite sheets: 8-bit RGBA, non-interlaced (what convert_sheet.py writes).
import { inflateSync } from 'node:zlib';

export function readPngRgba(buf: Buffer): { w: number; h: number; px: Uint8Array } {
  if (buf.length < 33 || buf.toString('latin1', 1, 4) !== 'PNG') throw new Error('不是 PNG 文件');
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  if (buf[24] !== 8 || buf[25] !== 6) throw new Error(`需要 8 位 RGBA 的 PNG（这张是位深 ${buf[24]}、颜色类型 ${buf[25]}）`);
  if (buf[28] !== 0) throw new Error('PNG 不能是隔行扫描');
  const idat: Buffer[] = [];
  for (let o = 8; o + 8 <= buf.length; ) {
    const len = buf.readUInt32BE(o);
    const type = buf.toString('ascii', o + 4, o + 8);
    if (type === 'IDAT') idat.push(buf.subarray(o + 8, o + 8 + len));
    if (type === 'IEND') break;
    o += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * 4;
  if (raw.length < h * (stride + 1)) throw new Error('PNG 数据不完整（文件可能还没写完）');
  const px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x];
      const a = x >= 4 ? px[y * stride + x - 4] : 0;
      const b = y > 0 ? px[(y - 1) * stride + x] : 0;
      const c = x >= 4 && y > 0 ? px[(y - 1) * stride + x - 4] : 0;
      const p = a + b - c;
      const pa = Math.abs(p - a);
      const pb = Math.abs(p - b);
      const pc = Math.abs(p - c);
      const pred = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      px[y * stride + x] = (v + pred) & 255;
    }
  }
  return { w, h, px };
}
