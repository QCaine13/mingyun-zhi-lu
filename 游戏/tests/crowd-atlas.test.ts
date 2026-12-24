// The crowd atlas: sheets never overlap, and the real sheets fit a texture every common GPU can hold.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { packShelves, packSquare, type Packed } from '../src/render/packShelves.ts';

const DIR = new URL('../public/sprites/npc/', import.meta.url);
/** the placeholder block (crowdArt.ts: 6 x 29 cells of 24 x 32) */
const CORNER = { w: 144, h: 928 };

function assertPacked(sizes: { w: number; h: number }[], p: Packed): void {
  const boxes = [{ x: 0, y: 0, ...CORNER }, ...sizes.map((s, i) => ({ ...p.at[i], ...s }))];
  boxes.forEach((a, i) => {
    assert.ok(a.x + a.w <= p.w && a.y + a.h <= p.h, `box ${i} leaves the atlas`);
    for (const b of boxes.slice(i + 1)) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `box ${i} overlaps another`);
  });
}

test('the real NPC sheets fit an 8192 texture without overlapping', () => {
  const sizes = readdirSync(DIR).filter((f) => f.endsWith('.png')).sort().map((f) => {
    const b = readFileSync(new URL(f, DIR));
    return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  });
  assert.ok(sizes.length > 200);
  const p = packSquare(sizes, CORNER);
  assertPacked(sizes, p);
  assert.ok(p.w <= 8192 && p.h <= 8192, `atlas is ${p.w} x ${p.h}: three scales it down on GPUs limited to 8192, blurring everyone`);
});

test('packing keeps mixed sizes apart, and no sheets leaves the placeholder block', () => {
  const sizes = Array.from({ length: 60 }, (_, i) => ({ w: 40 + ((i * 97) % 500), h: 30 + ((i * 61) % 320) }));
  assertPacked(sizes, packShelves(sizes, CORNER, 1024));
  assertPacked(sizes, packSquare(sizes, CORNER));
  assert.deepEqual(packSquare([], CORNER), { at: [], ...CORNER });
});
