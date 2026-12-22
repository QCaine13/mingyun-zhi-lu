import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { SheetMetaError, advanceWalkPhase, figureTop, frameUV, normalizeSheetMeta, planeRect, validSpriteName, walkColumn } from '../src/spriteSheet.ts';

const D = { frameW: 24, frameH: 32, cols: 4, rows: 4, texelsPerUnit: 16, fps: 8 };

test('empty metadata falls back to the placeholder layout at world density', () => {
  const m = normalizeSheetMeta({}, D);
  assert.equal(m.frameW, 24);
  assert.equal(m.texelsPerUnit, 16);
  assert.deepEqual(m.dirRows, { down: 0, left: 1, right: 2, up: 3 });
  assert.deepEqual(m.walk.left, [0, 1, 2, 3]);
  assert.deepEqual(m.idle, { down: 0, left: 0, right: 0, up: 0 });
  assert.equal(m.stride, null);
  assert.equal(m.baseline, 0);
  assert.equal(m.anchorX, 12);
  assert.deepEqual(planeRect(m), { width: 1.5, height: 2, left: -0.75, bottom: -0 });
});

test('a 64-texel figure at 32 texels/unit still stands 2 units tall with feet on the ground', () => {
  const m = normalizeSheetMeta({ frameWidth: 52, frameHeight: 69, columns: 8, rows: 4, texelsPerUnit: 32, baseline: 1, anchorX: 26 }, D);
  const r = planeRect(m);
  assert.equal(r.width, 52 / 32);
  assert.equal(r.height, 69 / 32);
  assert.equal(r.bottom, -1 / 32); // gutter row below the soles
  assert.equal(r.left, -26 / 32);
  assert.ok(Math.abs(figureTop(m) - 68 / 32) < 1e-12);
  assert.deepEqual(m.walk.down, [0, 1, 2, 3, 4, 5, 6, 7]);
});

test('worldHeight is an alternative to texelsPerUnit (texelsPerUnit wins)', () => {
  assert.equal(normalizeSheetMeta({ frameHeight: 64, worldHeight: 2 }, D).texelsPerUnit, 32);
  assert.equal(normalizeSheetMeta({ frameHeight: 64, worldHeight: 2, texelsPerUnit: 16 }, D).texelsPerUnit, 16);
});

test('per-facing walk / idle / stride maps and scalar shorthands', () => {
  const m = normalizeSheetMeta({ columns: 8, walk: { down: [0, 1, 2, 3] }, idle: { left: 3, up: 5 }, stride: { down: 2, left: 1, right: 1, up: 2 } }, D);
  assert.deepEqual(m.walk.down, [0, 1, 2, 3]);
  assert.deepEqual(m.walk.up, [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(m.idle, { down: 0, left: 3, right: 0, up: 5 });
  assert.deepEqual(m.stride, { down: 2, left: 1, right: 1, up: 2 });
  const s = normalizeSheetMeta({ walk: [1, 3], idle: 2, stride: 1.5 }, D);
  assert.deepEqual(s.walk.right, [1, 3]);
  assert.equal(s.idle.down, 2);
  assert.equal(s.stride?.up, 1.5);
  assert.equal(normalizeSheetMeta({ idle: null }, D).idle.left, 0);
  assert.deepEqual(normalizeSheetMeta({ fps: { down: 4, left: 8 } }, D).fps, { down: 4, left: 8, right: 8, up: 8 });
  assert.equal(normalizeSheetMeta({ fps: 6 }, D).fps.up, 6);
});

test('invalid metadata lists every problem', () => {
  assert.throws(() => normalizeSheetMeta(null, D), SheetMetaError);
  try {
    normalizeSheetMeta({ columns: 4, frameWidth: -3, fps: 0, walk: [0, 9], directions: { down: 7, sideways: 1 }, stride: { down: 1 }, baseline: 40 }, D);
    assert.fail('should throw');
  } catch (e) {
    assert.ok(e instanceof SheetMetaError);
    const t = e.problems.join('\n');
    for (const k of ['frameWidth', 'fps', 'walk', 'directions.down', 'directions.sideways', 'stride', 'baseline']) assert.match(t, new RegExp(k));
  }
});

test('frame -> UV: row 0 is the top of the (flipY) image', () => {
  assert.deepEqual(frameUV(0, 0, 4, 4), { offsetX: 0, offsetY: 0.75, repeatX: 0.25, repeatY: 0.25 });
  assert.deepEqual(frameUV(3, 3, 4, 4), { offsetX: 0.75, offsetY: 0, repeatX: 0.25, repeatY: 0.25 });
  const u = frameUV(5, 2, 8, 4);
  assert.equal(u.offsetX, 0.625);
  assert.equal(u.offsetY, 0.25);
  // every cell's texel window stays inside its own cell
  for (let c = 0; c < 8; c++) for (let r = 0; r < 4; r++) {
    const f = frameUV(c, r, 8, 4);
    assert.ok(f.offsetX >= 0 && f.offsetX + f.repeatX <= 1 + 1e-12);
    assert.ok(f.offsetY >= -1e-12 && f.offsetY + f.repeatY <= 1 + 1e-12);
  }
});

test('walk phase: distance-driven with a stride, time-driven without', () => {
  const m = normalizeSheetMeta({ columns: 8, stride: { down: 2, left: 1, right: 1, up: 2 }, idle: { left: 3 } }, D);
  let p = 0;
  // 3.4 u/s at 60 fps for exactly one stride (1 unit) walking left -> one full pass
  const frames: number[] = [];
  for (let i = 0; i < 60; i++) {
    p = advanceWalkPhase(m, 'left', p, 1 / 60, 1 / 60);
    frames.push(walkColumn(m, 'left', true, p));
  }
  assert.ok(Math.abs(p) < 1e-9 || Math.abs(p - 1) < 1e-9);
  assert.deepEqual([...new Set(frames)].sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
  // the same distance facing down only covers half the list
  assert.ok(Math.abs(advanceWalkPhase(m, 'down', 0, 1, 1) - 0.5) < 1e-12);
  assert.equal(walkColumn(m, 'left', false, 0.7), 3);
  const t = normalizeSheetMeta({ fps: { down: 8, left: 4 } }, D);
  assert.equal(advanceWalkPhase(t, 'down', 0, 0.25, 99), 0.5); // 2 of 4 frames
  assert.equal(advanceWalkPhase(t, 'left', 0, 0.25, 99), 0.25); // per-facing fps
  assert.equal(walkColumn(t, 'down', true, 0.5), 2);
  assert.equal(walkColumn(t, 'down', true, 0.999999), 3);
});

test('sprite ids', () => {
  assert.ok(validSpriteName('qsir'));
  assert.ok(validSpriteName('qsir-native'));
  assert.ok(!validSpriteName('../etc'));
  assert.ok(!validSpriteName(''));
  assert.ok(!validSpriteName('a/b'));
});

test('the shipped hero sheets validate and stand ~2 units tall', () => {
  for (const name of ['qsir', 'qsir-v1']) {
    const raw = JSON.parse(readFileSync(new URL(`../public/sprites/${name}.json`, import.meta.url), 'utf8')) as Record<string, unknown>;
    const m = normalizeSheetMeta(raw, D);
    const top = figureTop(m);
    assert.ok(top > 1.9 && top < 2.4, `${name}: frame top ${top}`);
    assert.equal(raw.figureHeight, m.texelsPerUnit * 2, `${name}: figure is 2 units`);
    // the image matches the declared grid
    const png = readFileSync(new URL(`../public/sprites/${String(raw.image)}`, import.meta.url));
    assert.equal(png.readUInt32BE(16), m.cols * m.frameW, `${name}: image width`);
    assert.equal(png.readUInt32BE(20), m.rows * m.frameH, `${name}: image height`);
    for (const f of ['down', 'left', 'right', 'up'] as const) assert.ok(m.walk[f].every((c) => c < m.cols) && m.idle[f] < m.cols);
  }
});

/** Minimal PNG reader for the shipped sheets: 8-bit RGBA, non-interlaced. */
function readPngRgba(buf: Buffer): { w: number; h: number; px: Uint8Array } {
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  assert.equal(buf[24], 8, 'bit depth 8');
  assert.equal(buf[25], 6, 'colour type RGBA');
  assert.equal(buf[28], 0, 'not interlaced');
  const idat: Buffer[] = [];
  for (let o = 8; o < buf.length; ) {
    const len = buf.readUInt32BE(o);
    const type = buf.toString('ascii', o + 4, o + 8);
    if (type === 'IDAT') idat.push(buf.subarray(o + 8, o + 8 + len));
    o += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * 4;
  const px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x];
      const a = x >= 4 ? px[y * stride + x - 4] : 0;
      const b = y > 0 ? px[(y - 1) * stride + x] : 0;
      const c = x >= 4 && y > 0 ? px[(y - 1) * stride + x - 4] : 0;
      const p = a + b - c;
      const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      px[y * stride + x] = (v + pred) & 255;
    }
  }
  return { w, h, px };
}

/**
 * Light fringe pixels: opaque, light (luma > 0.6), unsaturated (< 0.25) texels on the silhouette rim
 * (an 8-neighbour is transparent) with no light 8-neighbour and no skin 8-neighbour — the isolated
 * matte specks a rough background cut-out leaves on boots, legs, cape hems and hair. Legitimate
 * whites (lace, slashes, eye whites) come in groups or touch skin.
 */
function lightFringeCount(img: { w: number; h: number; px: Uint8Array }): number {
  const { w, h, px } = img;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : (y * w + x) * 4);
  const opaque = (i: number) => i >= 0 && px[i + 3] > 0;
  const hsv = (i: number) => {
    const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    return { r, g, b, mx, sat: mx > 0 ? (mx - mn) / mx : 0, lum: 0.2126 * r + 0.7152 * g + 0.0722 * b };
  };
  const light = (i: number) => opaque(i) && hsv(i).lum > 0.6 && hsv(i).sat < 0.25;
  const skin = (i: number) => {
    if (!opaque(i)) return false;
    const c = hsv(i);
    return c.r > c.g && c.g > c.b && c.mx > 0.7 && c.sat > 0.25 && c.sat < 0.5;
  };
  let n = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = at(x, y);
      if (!light(i)) continue;
      let rim = false, lightN = false, skinN = false;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const j = at(x + dx, y + dy);
          if (!opaque(j)) rim = true;
          else if (light(j)) lightN = true;
          else if (skin(j)) skinN = true;
        }
      if (rim && !lightN && !skinN) n++;
    }
  return n;
}

test('shipped hero sheets: hard alpha, no colour in transparent texels, no light matte fringe', () => {
  for (const name of ['qsir']) {
    const raw = JSON.parse(readFileSync(new URL(`../public/sprites/${name}.json`, import.meta.url), 'utf8')) as Record<string, unknown>;
    const img = readPngRgba(readFileSync(new URL(`../public/sprites/${String(raw.image)}`, import.meta.url)));
    let semi = 0, coloured = 0;
    for (let i = 0; i < img.px.length; i += 4) {
      if (img.px[i + 3] > 0 && img.px[i + 3] < 255) semi++;
      if (img.px[i + 3] === 0 && (img.px[i] | img.px[i + 1] | img.px[i + 2])) coloured++;
    }
    assert.equal(semi, 0, `${name}: semi-transparent texels`);
    assert.equal(coloured, 0, `${name}: transparent texels carrying colour`);
    const fringe = lightFringeCount(img);
    // The raw 16:40 hand-off has 110 of these; the cleaned sheet keeps ~19 that are drawn on purpose
    // (collar ends at the nape, lace-cuff tips, a blade glint) and recur frame after frame.
    assert.ok(fringe <= 24, `${name}: ${fringe} isolated light matte pixels on the silhouette rim (re-run tools/sprites/build_qsir.sh with --defringe on, or ask for a clean cut-out)`);
    const qa = raw.qa as { lightFringeRemaining?: number } | undefined;
    if (qa) assert.ok((qa.lightFringeRemaining ?? 0) <= 2, `${name}: converter still flags ${qa.lightFringeRemaining} fringe pixels`);
  }
});
