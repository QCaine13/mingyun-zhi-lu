// Tiny pixel-art toolkit: seeded PRNG, RGBA buffer, ramp picking with ordered dither,
// tileable value noise, and conversion to a nearest-filtered three.js texture.
import * as THREE from 'three';

import { TEXELS_PER_UNIT } from './density.ts';
export { TEXELS_PER_UNIT };

import { PixCore } from './pixcore.ts';
export { type RGB, type Ramp, hex, ramp, rng, bayer, pick, clamp01, valueNoise } from './pixcore.ts';

/** A PixCore that can become a canvas (browser only). */
export class Pix extends PixCore {
  toCanvas(): HTMLCanvasElement {
    return pixCanvas(this);
  }
}

/** A canvas holding the pixels (browser only). */
export function pixCanvas(p: PixCore): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = p.w;
  c.height = p.h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2d canvas unavailable');
  ctx.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.w, p.h), 0, 0);
  return c;
}

export interface TexOpts {
  /** repeat in world units (uv = world metres). false = decal/sprite with uv 0..1 */
  world?: boolean;
}

/** Nearest-filtered, unmipmapped sRGB texture. World textures get repeat = 16/size so uv can be in world units. */
export function toTexture(p: PixCore, opts: TexOpts = {}): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(pixCanvas(p));
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.anisotropy = 1;
  if (opts.world) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(TEXELS_PER_UNIT / p.w, TEXELS_PER_UNIT / p.h);
  } else {
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  }
  t.userData.texelsW = p.w;
  t.userData.texelsH = p.h;
  t.needsUpdate = true;
  return t;
}
