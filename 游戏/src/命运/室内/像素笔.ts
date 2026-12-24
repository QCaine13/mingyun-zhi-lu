// 室内像素与水彩插画共用的画笔：9 阶柔和色带、自适应暖墨描边与 2x 边缘平滑墨线放大（纯 Node 可导入，无 DOM 依赖）
import { bayer, clamp01, hex, PixCore, type RGB, type Ramp } from '../../art/pixcore.ts';

export const INK: RGB = hex('#21150e');

export const mix = (a: RGB, b: RGB, t: number): RGB => {
  const k = clamp01(t);
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
};

export const shade = (c: RGB, k: number): RGB => [
  Math.max(0, Math.min(255, Math.round(c[0] * k))),
  Math.max(0, Math.min(255, Math.round(c[1] * k))),
  Math.max(0, Math.min(255, Math.round(c[2] * k))),
];

export const mkRamp = (cs: readonly string[]): Ramp => cs.map(hex);

/** 把 2~4 色的基础色板扩成 9 阶暖调水彩色带，消除脸部与衣料上的生硬棋盘格麻点 */
export function 水彩带(cs: readonly (string | RGB)[]): Ramp {
  const base: RGB[] = cs.map((c) => (typeof c === 'string' ? hex(c) : c));
  const lo = mix(shade(base[0]!, 0.72), hex('#1e120c'), 0.22);
  const hi = mix(base[base.length - 1]!, hex('#fff6e5'), 0.24);
  const knots: RGB[] = [lo, ...base, hi];
  const out: RGB[] = [];
  const steps = 8;
  for (let i = 0; i <= steps; i++) {
    const pos = (i / steps) * (knots.length - 1);
    const idx = Math.min(knots.length - 2, Math.floor(pos));
    out.push(mix(knots[idx]!, knots[idx + 1]!, pos - idx));
  }
  return out;
}

/** 细腻纸纹取色：只在过渡窄带做极轻纸纹抖动，大面保持温润水彩晕染 */
export function 水彩挑(r: Ramp, v: number, x: number, y: number, band = 0.18): RGB {
  const n = r.length;
  const t = Math.min(n - 1, Math.max(0, v * (n - 1)));
  const i = Math.floor(t);
  const f = t - i;
  if (i >= n - 1) return r[n - 1]!;
  const lo = 0.5 - band / 2;
  const g = band <= 0 ? (f < 0.5 ? 0 : 1) : Math.min(1, Math.max(0, (f - lo) / band));
  return g > bayer(x, y) ? r[i + 1]! : r[i]!;
}

export function 填矩(p: PixCore, x0: number, y0: number, w: number, h: number, c: RGB, a = 255): void {
  const xi = Math.max(0, Math.floor(x0));
  const yi = Math.max(0, Math.floor(y0));
  const xe = Math.min(p.w, Math.floor(x0 + w));
  const ye = Math.min(p.h, Math.floor(y0 + h));
  for (let y = yi; y < ye; y++) for (let x = xi; x < xe; x++) p.put(x, y, c, a);
}

export function 画椭(p: PixCore, cx: number, cy: number, rx: number, ry: number, fn: (x: number, y: number, nx: number, ny: number) => RGB | null): void {
  const x0 = Math.max(0, Math.floor(cx - rx - 1));
  const x1 = Math.min(p.w - 1, Math.ceil(cx + rx + 1));
  const y0 = Math.max(0, Math.floor(cy - ry - 1));
  const y1 = Math.min(p.h - 1, Math.ceil(cy + ry + 1));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny <= 1) {
        const c = fn(x, y, nx, ny);
        if (c) p.put(x, y, c);
      }
    }
  }
}

export function 描边(p: PixCore, 色: RGB = INK): void {
  const 边: [number, number][] = [];
  for (let y = 0; y < p.h; y++) {
    for (let x = 0; x < p.w; x++) {
      if (p.alpha(x, y)) continue;
      if (
        (x > 0 && p.alpha(x - 1, y)) ||
        (x + 1 < p.w && p.alpha(x + 1, y)) ||
        (y > 0 && p.alpha(x, y - 1)) ||
        (y + 1 < p.h && p.alpha(x, y + 1))
      ) {
        边.push([x, y]);
      }
    }
  }
  for (const [x, y] of 边) p.put(x, y, 色);
}

/** 绘本暖墨自适应描边：浅色头巾衣领配温润深褐墨线，深色衣袍配浓墨线 */
export function 精描边(p: PixCore): void {
  const 边: [number, number, RGB][] = [];
  for (let y = 0; y < p.h; y++) {
    for (let x = 0; x < p.w; x++) {
      if (p.alpha(x, y)) continue;
      let r = 0, g = 0, b = 0, n = 0;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
        if (p.alpha(x + dx, y + dy)) {
          const c = p.get(x + dx, y + dy);
          r += c[0]; g += c[1]; b += c[2]; n++;
        }
      }
      if (n > 0) {
        const avg: RGB = [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
        边.push([x, y, mix(avg, INK, 0.76)]);
      }
    }
  }
  for (const [x, y, c] of 边) p.put(x, y, c);
}

const 色近 = (a: [number, number, number, number], b: [number, number, number, number]): boolean => {
  if (a[3] === 0 && b[3] === 0) return true;
  if ((a[3] === 0) !== (b[3] === 0)) return false;
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) <= 34;
};

const 混四 = (
  a: [number, number, number, number],
  b: [number, number, number, number],
  t = 0.5,
): [number, number, number, number] => {
  if (a[3] === 0) return b;
  if (b[3] === 0) return a;
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
    Math.round(a[3] + (b[3] - a[3]) * t),
  ];
};

/**
 * EPX / Scale2x 边缘感知墨线平滑 2× 放大：
 * 连续调用两次可将 96×128 像素立绘平滑为 384×512 水彩墨线插画质感，消除大屏锯齿方块。
 */
export function 平滑放大(src: PixCore): PixCore {
  const w = src.w, h = src.h;
  const dst = new PixCore(w * 2, h * 2);
  const 取 = (x: number, y: number): [number, number, number, number] => {
    const cx = Math.max(0, Math.min(w - 1, x));
    const cy = Math.max(0, Math.min(h - 1, y));
    const a = src.alpha(cx, cy);
    if (!a) return [0, 0, 0, 0];
    const i = (cy * w + cx) * 4;
    return [src.data[i]!, src.data[i + 1]!, src.data[i + 2]!, a];
  };
  const 写 = (x: number, y: number, c: [number, number, number, number]) => {
    if (!c[3]) return;
    dst.put(x, y, [c[0], c[1], c[2]], c[3]);
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const P = 取(x, y);
      const A = 取(x, y - 1), B = 取(x + 1, y), C = 取(x - 1, y), D = 取(x, y + 1);
      const ab = !色近(A, D) && !色近(C, B);
      let p0 = P, p1 = P, p2 = P, p3 = P;
      if (ab) {
        if (色近(C, A)) p0 = 混四(P, 混四(C, A), 0.75);
        if (色近(A, B)) p1 = 混四(P, 混四(A, B), 0.75);
        if (色近(C, D)) p2 = 混四(P, 混四(C, D), 0.75);
        if (色近(D, B)) p3 = 混四(P, 混四(D, B), 0.75);
      }
      写(x * 2, y * 2, p0);
      写(x * 2 + 1, y * 2, p1);
      写(x * 2, y * 2 + 1, p2);
      写(x * 2 + 1, y * 2 + 1, p3);
    }
  }
  return dst;
}
