// Flipbook strips for the animated layer (kind 'flipbook', src/render/animation.ts): frames side by
// side in one horizontal strip; a card's UVs cover frame 0 and the shader steps through the rest.
// 16 texels per world unit like every other texture.
import { FLAME_FRAMES, FLAME_H, FLAME_W, WATER_FRAME, WATER_FRAMES } from './flipbookSizes.ts';
import { Pix, clamp01, pick, ramp } from './pixel';

export { FLAME_FRAMES, FLAME_H, FLAME_W, WATER_FRAME, WATER_FRAMES };

/** Fountain water: 4 frames of 16 x 16 texels (one world unit) of rings travelling outward from the jet. */

export function waterStrip(): Pix {
  const F = WATER_FRAMES;
  const S = WATER_FRAME;
  const p = new Pix(S * F, S);
  const pal = ramp('#123445', '#1b4b5e', '#2a6578', '#4b8d9b', '#8cc2c6', '#d6eef0');
  for (let f = 0; f < F; f++)
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const dx = x + 0.5 - S / 2;
        const dy = y + 0.5 - S / 2;
        const d = Math.hypot(dx, dy);
        // rings move outward one quarter wavelength per frame; a brighter splash ring near the jet
        const ring = Math.sin(d * 1.35 - (f / F) * Math.PI * 2);
        let v = 0.42 + ring * 0.12;
        if (ring > 0.82) v += 0.28;
        if (d < 2.2) v += 0.3 + 0.15 * Math.sin(f * 1.7 + d);
        // a few glints that hop around frame to frame
        if ((x * 7 + y * 13 + f * 5) % 23 === 0) v += 0.35;
        p.set(f * S + x, y, pick(pal, clamp01(v), x, y, 0.4));
      }
  return p;
}

/** Brazier flame: 6 frames of 8 x 12 texels (0.5 x 0.75 units), alpha-cut, with a matching emissive strip. */

export function flameStrip(): { color: Pix; emissive: Pix } {
  const F = FLAME_FRAMES;
  const W = FLAME_W;
  const H = FLAME_H;
  const color = new Pix(W * F, H);
  const emissive = new Pix(W * F, H);
  emissive.fill([0, 0, 0]);
  const fire = ramp('#5a1408', '#a3290c', '#e0561a', '#f79a2c', '#ffd56a', '#fff4c8');
  const coal = ramp('#1a0d08', '#3a160c', '#7a2610');
  // per-frame flicker: height, lean and width of the tongue (fixed numbers: deterministic)
  const height = [10.5, 9.5, 11.5, 10, 8.8, 11];
  const lean = [0, 0.5, -0.4, 0.8, -0.6, 0.3];
  const width = [3.3, 3.6, 3.0, 3.4, 3.8, 3.1];
  for (let f = 0; f < F; f++) {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const ox = f * W + x;
        const yy = H - 1 - y; // 0 = bottom row
        if (yy < 2) {
          // glowing coals in the bowl
          const c = coal[(x + f + yy) % 3];
          color.put(ox, y, c);
          emissive.put(ox, y, yy === 1 && (x + f) % 3 === 0 ? fire[2] : fire[0]);
          continue;
        }
        const t = (yy - 2) / Math.max(1, height[f] - 2); // 0 bottom .. 1 tip
        if (t > 1) continue;
        const cx = W / 2 - 0.5 + lean[f] * t * t * 2 + Math.sin((yy + f * 2) * 0.9) * 0.35 * t;
        const half = width[f] * Math.pow(1 - t, 0.65) * (t < 0.15 ? 0.7 + t * 2 : 1);
        const dxn = Math.abs(x - cx) / Math.max(0.5, half);
        if (dxn > 1) continue;
        const v = clamp01(1 - t * 0.85 - dxn * 0.55 + (yy % 2 === f % 2 ? 0.05 : 0));
        const c = pick(fire, v, ox, y, 0.4);
        color.put(ox, y, c);
        emissive.put(ox, y, c);
      }
  }
  return { color, emissive };
}
