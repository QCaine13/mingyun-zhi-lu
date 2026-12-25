// 小岛脚下的沙洲。别的树、兽、鸟、海物、云都由 tools/shengling 烤好了（见 图集.ts）。
import { hex, PixCore, ramp, type RGB } from '../../art/pixcore.ts';
import { vnoise } from '../../sea/coords.ts';

/** 平铺在水面上：外圈是浅水，中间长草，边缘半透明 */
export function 沙洲图(荒: boolean): PixCore {
  const n = 336, p = new PixCore(n, n), 沙 = ramp('#c9ab72', '#e0c991', '#eed9a8'), 草 = ramp('#4c7b37', '#649443', '#80ab54'), 沫 = hex('#eef6f0'), 混 = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], 滑 = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (x + 0.5) / n * 2 - 1, dy = (y + 0.5) / n * 2 - 1, a = Math.atan2(dy, dx), 粗 = vnoise(x / 26, y / 26, 荒 ? 5 : 6) - 0.5, 细 = vnoise(x / 5, y / 5, 8) - 0.5, d = Math.hypot(dx, dy) * (1 + 0.07 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 7)) + 粗 * 0.1 + 细 * 0.03;
    if (d > 0.93) continue;
    const v = Math.max(0, Math.min(1.99, 1 + 粗 * 1.6 + 细 * 1.1)), i = Math.floor(v), 地 = 混(混(草[i], 草[i + 1], v - i), 混(沙[i], 沙[i + 1], v - i), 滑(荒 ? 0.38 : 0.6, 荒 ? 0.44 : 0.66, d));
    p.put(x, y, 混(混(地, 沙[0], 滑(0.76, 0.84, d) * 0.8), 沫, 滑(0.86, 0.89, d)));
  }
  return p;
}
