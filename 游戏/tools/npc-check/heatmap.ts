// Top-down heatmap of where NPCs walked (pure Node; PNG via tools/port-mcp/png.ts).
import type { PortLayout } from '../../src/port/layout.ts';
import type { NavGraph } from '../../src/npc/nav.ts';
import { encodePng } from '../port-mcp/png.ts';

/** heat: agent-seconds per cell (any non-negative weights). */
export function heatmapPng(L: PortLayout, nav: NavGraph, heat: Float64Array, scale = 4): Buffer {
  const W = L.width;
  const D = L.depth;
  const w = W * scale;
  const h = D * scale;
  const rgb = new Uint8Array(w * h * 3);
  let max = 0;
  for (const v of heat) max = Math.max(max, v);
  const lmax = Math.log1p(max) || 1;
  const set = (px: number, pz: number, c: readonly number[]) => {
    if (px < 0 || pz < 0 || px >= w || pz >= h) return;
    const o = (pz * w + px) * 3;
    rgb[o] = c[0];
    rgb[o + 1] = c[1];
    rgb[o + 2] = c[2];
  };
  const ramp = (t: number): number[] => {
    // dark red -> orange -> yellow -> white
    const stops = [[90, 10, 20], [220, 60, 20], [250, 200, 40], [255, 255, 230]];
    const f = Math.min(0.999, Math.max(0, t)) * (stops.length - 1);
    const i = Math.floor(f);
    const u = f - i;
    return stops[i].map((a, k) => Math.round(a + (stops[i + 1][k] - a) * u));
  };
  for (let z = 0; z < D; z++)
    for (let x = 0; x < W; x++) {
      const i = z * W + x;
      let c: number[];
      if (L.ground[z][x] === 'water') c = [28, 44, 70];
      else if (!nav.node[i]) c = [52, 48, 46];
      else {
        const g = Math.min(200, 95 + L.levels[z][x] * 6);
        c = [g, g, g - 6];
        if (!nav.reach[i]) c = [g * 0.6, g * 0.5, g * 0.5];
      }
      const v = heat[i];
      if (v > 0) {
        const t = Math.log1p(v) / lmax;
        const hc = ramp(t);
        const a = 0.35 + 0.65 * t;
        c = c.map((q, k) => Math.round(q * (1 - a) + hc[k] * a));
      }
      for (let dz = 0; dz < scale; dz++) for (let dx = 0; dx < scale; dx++) set(x * scale + dx, z * scale + dz, c);
    }
  // zone outlines (cyan), functional doors (magenta), spawn (green)
  for (const zn of L.zones)
    for (const r of zn.rects) {
      for (let px = r.x * scale; px < (r.x + r.w) * scale; px++) {
        set(px, r.z * scale, [60, 220, 230]);
        set(px, (r.z + r.d) * scale - 1, [60, 220, 230]);
      }
      for (let pz = r.z * scale; pz < (r.z + r.d) * scale; pz++) {
        set(r.x * scale, pz, [60, 220, 230]);
        set((r.x + r.w) * scale - 1, pz, [60, 220, 230]);
      }
    }
  for (let i = 0; i < nav.door.length; i++)
    if (nav.door[i] === 2) {
      const x = i % W;
      const z = (i - x) / W;
      for (let d = 1; d < scale - 1; d++) {
        set(x * scale + d, z * scale + d, [230, 60, 220]);
        set(x * scale + scale - 1 - d, z * scale + d, [230, 60, 220]);
      }
    }
  const sx = Math.round(L.spawn.x * scale);
  const sz = Math.round(L.spawn.z * scale);
  for (let d = -scale; d <= scale; d++) {
    set(sx + d, sz, [40, 240, 80]);
    set(sx, sz + d, [40, 240, 80]);
  }
  return encodePng(w, h, rgb);
}
