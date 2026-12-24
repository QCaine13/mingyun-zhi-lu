// 室内像素画共用的几样小笔（纯 Node 可导入，无 DOM 依赖）
import { clamp01, hex, type PixCore, type RGB, type Ramp } from '../../art/pixcore.ts';

export const INK = hex('#19110c');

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
