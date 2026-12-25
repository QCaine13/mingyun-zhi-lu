// Prop atlas files: public/props/<id>.png = one region of the shared prop atlas (the same pixels the
// game texture shows: src/art/propAtlas.ts). `npm run prop:atlases` rewrites them; prop:check
// compares every file's size with the layout (src/art/propAtlasLayout.ts).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { paintPropAtlasStrip } from '../../src/art/propAtlas.ts';
import { PROP_ATLAS, atlasStripSize } from '../../src/art/propAtlasLayout.ts';

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td) >>> 0);
  return Buffer.concat([len, td, crc]);
}

/** RGBA PNG (8 bit, no interlace). */
export function encodePngRgba(width: number, height: number, rgba: Uint8Array | Uint8ClampedArray): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6; // truecolour + alpha
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** Width / height of a PNG file (from its IHDR), or null. */
export function pngSize(file: string): { w: number; h: number } | null {
  if (!existsSync(file)) return null;
  const b = readFileSync(file);
  if (b.length < 24 || b.toString('ascii', 12, 16) !== 'IHDR') return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

/** Writes every atlas region to dir/<id>.png; returns the ids written. */
export function writePropAtlases(dir: string): string[] {
  mkdirSync(dir, { recursive: true });
  const out: string[] = [];
  for (const id of Object.keys(PROP_ATLAS).sort()) {
    const p = paintPropAtlasStrip(id);
    const want = atlasStripSize(PROP_ATLAS[id]);
    if (p.w !== want.w || p.h !== want.h) throw new Error(`atlas ${id}: painted ${p.w}x${p.h}, layout says ${want.w}x${want.h}`);
    writeFileSync(join(dir, `${id}.png`), encodePngRgba(p.w, p.h, p.data));
    out.push(id);
  }
  return out;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const dir = fileURLToPath(new URL('../../public/props/', import.meta.url)); // .pathname keeps %E6… and writes to a folder of that name
  console.log(`wrote ${writePropAtlases(dir).map((id) => `public/props/${id}.png`).join(', ')}`);
}
