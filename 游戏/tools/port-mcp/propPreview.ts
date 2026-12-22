// preview_prop: an offline schematic of one prop definition, built with the game's part builder
// (src/port/build/propDef.ts via tools/prop-check/geometry.ts buildDef) and rasterised in node —
// no dev server, no WebGL. Five orthographic panels (top-down + four elevations) with a 0.5-unit
// grid, rulers, the footprint / wall plane / ground line, the occluder height, and the overall
// dimensions. Atlas cards are drawn with their real cell pixels (alpha-tested); other materials in
// a flat schematic colour times their tint, lit from one fixed direction.
import { paintPropAtlas } from '../../src/art/propAtlas.ts';
import { ANIM_SUFFIX } from '../../src/port/kit.ts';
import type { PropDef } from '../../src/props/types.ts';
import { readyStyles } from '../../src/props/validate.ts';
import { buildDef } from '../prop-check/geometry.ts';
import { encodePng } from './png.ts';

type RGB = [number, number, number];
type V3 = readonly [number, number, number];

// 3x5 font: digits, a few signs, upper-case letters (rows top -> bottom, MSB = left)
const FONT: Record<string, number[]> = {
  '0': [7, 5, 5, 5, 7], '1': [2, 6, 2, 2, 7], '2': [7, 1, 7, 4, 7], '3': [7, 1, 7, 1, 7], '4': [5, 5, 7, 1, 1],
  '5': [7, 4, 7, 1, 7], '6': [7, 4, 7, 5, 7], '7': [7, 1, 1, 1, 1], '8': [7, 5, 7, 5, 7], '9': [7, 5, 7, 1, 7],
  '.': [0, 0, 0, 0, 2], '-': [0, 0, 7, 0, 0], '+': [0, 2, 7, 2, 0], ':': [0, 2, 0, 2, 0], '=': [0, 7, 0, 7, 0], '(': [1, 2, 2, 2, 1], ')': [4, 2, 2, 2, 4], '/': [1, 1, 2, 4, 4], ' ': [0, 0, 0, 0, 0],
  A: [2, 5, 7, 5, 5], B: [6, 5, 6, 5, 6], C: [3, 4, 4, 4, 3], D: [6, 5, 5, 5, 6], E: [7, 4, 6, 4, 7], F: [7, 4, 6, 4, 4], G: [3, 4, 5, 5, 3], H: [5, 5, 7, 5, 5],
  I: [7, 2, 2, 2, 7], J: [1, 1, 1, 5, 2], K: [5, 5, 6, 5, 5], L: [4, 4, 4, 4, 7], M: [5, 7, 7, 5, 5], N: [6, 5, 5, 5, 5], O: [2, 5, 5, 5, 2], P: [6, 5, 6, 4, 4],
  Q: [2, 5, 5, 6, 3], R: [6, 5, 6, 5, 5], S: [3, 4, 2, 1, 6], T: [7, 2, 2, 2, 2], U: [5, 5, 5, 5, 7], V: [5, 5, 5, 5, 2], W: [5, 5, 7, 7, 5], X: [5, 5, 2, 5, 5],
  Y: [5, 5, 2, 2, 2], Z: [7, 1, 2, 4, 7],
};

const MAT_RGB: Record<string, RGB> = {
  timber: [128, 90, 58], iron: [72, 72, 80], clapboard: [150, 108, 70], deck: [168, 128, 84], canvas: [222, 212, 190], plaster: [226, 220, 204],
  limewash: [236, 232, 220], ashlar: [182, 170, 150], crate: [160, 116, 66], barrelSide: [140, 96, 56], barrelLid: [150, 110, 66], ornament: [190, 160, 80],
  flame: [255, 168, 40], poolFlip: [90, 150, 210], sail: [230, 222, 200], trees: [80, 130, 60],
};
const hashRGB = (id: string): RGB => {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return [96 + ((h >>> 0) % 128), 96 + ((h >>> 8) % 128), 96 + ((h >>> 16) % 128)];
};

class Img {
  readonly w: number;
  readonly h: number;
  readonly px: Uint8Array;
  readonly zb: Float32Array;
  constructor(w: number, h: number, bg: RGB) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h * 3);
    this.zb = new Float32Array(w * h).fill(Infinity);
    for (let i = 0; i < w * h; i++) this.px.set(bg, i * 3);
  }
  set(x: number, y: number, c: RGB, a = 1): void {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 3;
    for (let k = 0; k < 3; k++) this.px[i + k] = Math.round(this.px[i + k] * (1 - a) + c[k] * a);
  }
  rect(x: number, y: number, w: number, h: number, c: RGB, a = 1): void {
    for (let yy = Math.floor(y); yy < Math.ceil(y + h); yy++) for (let xx = Math.floor(x); xx < Math.ceil(x + w); xx++) this.set(xx, yy, c, a);
  }
  hline(x0: number, x1: number, y: number, c: RGB, dash = 0, a = 1): void {
    for (let x = Math.floor(Math.min(x0, x1)); x <= Math.max(x0, x1); x++) if (!dash || Math.floor(x / dash) % 2 === 0) this.set(x, y, c, a);
  }
  vline(x: number, y0: number, y1: number, c: RGB, dash = 0, a = 1): void {
    for (let y = Math.floor(Math.min(y0, y1)); y <= Math.max(y0, y1); y++) if (!dash || Math.floor(y / dash) % 2 === 0) this.set(x, y, c, a);
  }
  text(x: number, y: number, s: string, k: number, c: RGB): void {
    let cx = x;
    for (const ch of s.toUpperCase()) {
      const g = FONT[ch];
      if (g) for (let r = 0; r < 5; r++) for (let b = 0; b < 3; b++) if (g[r] & (4 >> b)) this.rect(cx + b * k, y + r * k, k, k, c);
      cx += 4 * k;
    }
  }
}
const textW = (s: string, k: number) => s.length * 4 * k - k;

interface Tri {
  p: [V3, V3, V3];
  uv: [readonly [number, number], readonly [number, number], readonly [number, number]];
  col: V3;
  mat: string;
  anim: boolean;
}

/** One view: screen x / y / depth (smaller = nearer) from a local point. */
interface View {
  label: string;
  sx: (p: V3) => number;
  sy: (p: V3) => number;
  depth: (p: V3) => number;
  /** horizontal / vertical axis names for the rulers */
  axes: [string, string];
}

const VIEWS: View[] = [
  { label: 'TOP (OUT DOWN)', sx: (p) => p[0], sy: (p) => p[2], depth: (p) => -p[1], axes: ['RIGHT', 'OUT'] },
  { label: 'FRONT (FROM OUT)', sx: (p) => p[0], sy: (p) => -p[1], depth: (p) => -p[2], axes: ['RIGHT', 'UP'] },
  { label: 'RIGHT SIDE', sx: (p) => -p[2], sy: (p) => -p[1], depth: (p) => -p[0], axes: ['-OUT', 'UP'] },
  { label: 'BACK', sx: (p) => -p[0], sy: (p) => -p[1], depth: (p) => p[2], axes: ['-RIGHT', 'UP'] },
  { label: 'LEFT SIDE', sx: (p) => p[2], sy: (p) => -p[1], depth: (p) => p[0], axes: ['OUT', 'UP'] },
];

const LIGHT: V3 = (() => {
  const l = [0.45, 0.8, 0.55];
  const n = Math.hypot(l[0], l[1], l[2]);
  return [l[0] / n, l[1] / n, l[2] / n] as const;
})();

export interface PropPreview {
  png: Buffer;
  text: string;
}

/**
 * The style a prop preview builds by default: the first ready style (registry order) in which the
 * definition is not `absent` (a style-specific prop such as temple-tank exists only in its own
 * style); the first ready style when it is absent everywhere.
 */
export function defaultPropStyle(def: PropDef): string {
  const ready = readyStyles();
  return ready.find((st) => def.styles === 'any' || !def.styles[st]?.absent) ?? ready[0] ?? 'iberian';
}

/** Ready styles in which the definition builds nothing (styles[st].absent). */
export const absentStyles = (def: PropDef): string[] => (def.styles === 'any' ? [] : readyStyles().filter((st) => def.styles !== 'any' && def.styles[st]?.absent));

export function renderPropPreview(def: PropDef, opts: { style?: string; spanLength?: number; params?: Record<string, unknown>; scale?: number } = {}): PropPreview {
  const style = opts.style ?? defaultPropStyle(def);
  const spanLength = def.placement.kind === 'span' ? (opts.spanLength ?? Math.min(def.placement.maxLength, Math.max(def.placement.minLength, 4))) : undefined;
  const { kit, report } = buildDef(def, style, spanLength, opts.params ?? {});
  // span placements are built along world +x from 0 to L (their cards face +z): centre the span on
  // the panels' horizontal axis; +z then faces the FRONT viewer like `out` of every other kind
  const span = def.placement.kind === 'span';
  const toLocal = (p: V3): V3 => (span ? [p[0] - (spanLength ?? 0) / 2, p[1], p[2]] : p);
  const tris: Tri[] = [];
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const [key, g] of kit.parts) {
    const mat = key.endsWith(ANIM_SUFFIX) ? key.slice(0, -ANIM_SUFFIX.length) : key;
    for (let i = 0; i + 2 < g.vertexCount; i += 3) {
      const p = [toLocal(g.position(i)), toLocal(g.position(i + 1)), toLocal(g.position(i + 2))] as [V3, V3, V3];
      for (const v of p) for (let k = 0; k < 3; k++) (min[k] = Math.min(min[k], v[k])), (max[k] = Math.max(max[k], v[k]));
      tris.push({ p, uv: [g.uvOf(i), g.uvOf(i + 1), g.uvOf(i + 2)], col: g.colourOf(i), mat, anim: key.endsWith(ANIM_SUFFIX) && report.motions.length > 0 });
    }
  }
  if (!tris.length) for (let k = 0; k < 3; k++) (min[k] = -0.5), (max[k] = 0.5);
  // the reference box every panel shows: the geometry plus the footprint / occluder height
  const pl = def.placement;
  const foot = pl.kind === 'cell' ? { x0: -0.5, x1: 0.5, z0: -0.5, z1: 0.5 } : pl.kind === 'rect' ? { x0: -pl.w / 2, x1: pl.w / 2, z0: -pl.d / 2, z1: pl.d / 2 } : null;
  const occ = def.traits.occluderHeight;
  const lo = [Math.min(min[0], foot?.x0 ?? Infinity), Math.min(min[1], 0), Math.min(min[2], foot?.z0 ?? Infinity)];
  const hi = [Math.max(max[0], foot?.x1 ?? -Infinity), Math.max(max[1], occ ?? -Infinity, 0.5), Math.max(max[2], foot?.z1 ?? -Infinity)];
  const ext = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const k = opts.scale ?? Math.max(24, Math.min(160, Math.floor(300 / ext)));
  const PAD = 34;
  const panelW = Math.ceil(Math.max(hi[0] - lo[0], hi[2] - lo[2]) * k) + PAD * 2;
  const panelH = Math.ceil(Math.max(hi[1] - lo[1], hi[2] - lo[2]) * k) + PAD * 2 + 10;
  const HEAD = 30;
  const W = panelW * VIEWS.length;
  const H = panelH + HEAD;
  const img = new Img(W, H, [244, 241, 232]);
  const atlas = tris.some((t) => t.mat === 'propAtlas') ? paintPropAtlas() : null;
  const ink: RGB = [40, 40, 48];
  const grid: RGB = [214, 208, 194];
  const accent: RGB = [214, 112, 40];
  const blue: RGB = [60, 110, 190];
  const r2 = (v: number) => (Math.round(v * 100) / 100).toFixed(2);

  img.text(6, 6, `${def.id}  ${style}  ${pl.kind}${spanLength ? ` ${spanLength}` : ''}`, 2, ink);
  img.text(6, 18, `W ${r2(max[0] - min[0])}  H ${r2(max[1] - min[1])}  D ${r2(max[2] - min[2])}  TOP ${r2(max[1])}  TRIS ${tris.length}${occ !== null ? `  OCC ${r2(occ)}` : ''}`, 2, ink);

  VIEWS.forEach((v, vi) => {
    const ox = vi * panelW;
    const oy = HEAD;
    // panel bounds in screen units
    const corners: V3[] = [];
    for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]]) corners.push([x, y, z]);
    const sx0 = Math.min(...corners.map(v.sx));
    const sy0 = Math.min(...corners.map(v.sy));
    const sx1 = Math.max(...corners.map(v.sx));
    const sy1 = Math.max(...corners.map(v.sy));
    const cx = ox + PAD + (panelW - 2 * PAD - (sx1 - sx0) * k) / 2;
    const cy = oy + PAD + 4;
    const X = (s: number) => cx + (s - sx0) * k;
    const Y = (s: number) => cy + (s - sy0) * k;
    // grid every 0.5 unit, rulers with whole-unit numbers
    for (let s = Math.ceil(sx0 * 2) / 2; s <= sx1 + 1e-9; s += 0.5) {
      img.vline(Math.round(X(s)), Y(sy0), Y(sy1), grid);
      if (Math.abs(s - Math.round(s)) < 1e-9) img.text(Math.round(X(s)) - 2, Math.round(Y(sy1)) + 4, String(Math.round(s)), 1, ink);
    }
    for (let s = Math.ceil(sy0 * 2) / 2; s <= sy1 + 1e-9; s += 0.5) {
      img.hline(X(sx0), X(sx1), Math.round(Y(s)), grid);
      if (Math.abs(s - Math.round(s)) < 1e-9) img.text(Math.round(X(sx0)) - 10, Math.round(Y(s)) - 2, String(Math.round(vi === 0 ? s : -s)), 1, ink);
    }
    // reference lines: footprint (top), ground (elevations), wall plane, occluder height
    if (vi === 0) {
      if (foot) {
        img.hline(X(foot.x0), X(foot.x1), Math.round(Y(foot.z0)), blue, 4);
        img.hline(X(foot.x0), X(foot.x1), Math.round(Y(foot.z1)), blue, 4);
        img.vline(Math.round(X(foot.x0)), Y(foot.z0), Y(foot.z1), blue, 4);
        img.vline(Math.round(X(foot.x1)), Y(foot.z0), Y(foot.z1), blue, 4);
      }
      if (pl.kind === 'wall') img.hline(X(sx0), X(sx1), Math.round(Y(0)), ink, 0);
    } else {
      img.hline(X(sx0), X(sx1), Math.round(Y(0)), ink);
      if (pl.kind !== 'wall' && pl.kind !== 'span' && occ !== null) img.hline(X(sx0), X(sx1), Math.round(Y(-occ)), accent, 5);
      if (pl.kind === 'wall' && (vi === 2 || vi === 4)) img.vline(Math.round(X(0)), Y(sy0), Y(sy1), ink);
    }
    // triangles (z-buffered, atlas cells alpha-tested)
    for (const t of tris) {
      const P = t.p.map((p) => [X(v.sx(p)), Y(v.sy(p)), v.depth(p)] as const);
      const e1 = [t.p[1][0] - t.p[0][0], t.p[1][1] - t.p[0][1], t.p[1][2] - t.p[0][2]];
      const e2 = [t.p[2][0] - t.p[0][0], t.p[2][1] - t.p[0][1], t.p[2][2] - t.p[0][2]];
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const nl = Math.hypot(n[0], n[1], n[2]) || 1;
      const lit = 0.55 + 0.45 * Math.abs((n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]) / nl);
      const area = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1]);
      if (Math.abs(area) < 1e-9) continue;
      const bx0 = Math.max(ox, Math.floor(Math.min(P[0][0], P[1][0], P[2][0])));
      const bx1 = Math.min(ox + panelW - 1, Math.ceil(Math.max(P[0][0], P[1][0], P[2][0])));
      const by0 = Math.max(0, Math.floor(Math.min(P[0][1], P[1][1], P[2][1])));
      const by1 = Math.min(H - 1, Math.ceil(Math.max(P[0][1], P[1][1], P[2][1])));
      const base = MAT_RGB[t.mat] ?? hashRGB(t.mat);
      for (let y = by0; y <= by1; y++)
        for (let x = bx0; x <= bx1; x++) {
          const px = x + 0.5;
          const py = y + 0.5;
          const w0 = ((P[1][0] - px) * (P[2][1] - py) - (P[2][0] - px) * (P[1][1] - py)) / area;
          const w1 = ((P[2][0] - px) * (P[0][1] - py) - (P[0][0] - px) * (P[2][1] - py)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
          const z = w0 * P[0][2] + w1 * P[1][2] + w2 * P[2][2];
          const zi = y * W + x;
          if (z >= img.zb[zi] - 1e-5) continue;
          let c: RGB;
          if (atlas && t.mat === 'propAtlas') {
            const u = w0 * t.uv[0][0] + w1 * t.uv[1][0] + w2 * t.uv[2][0];
            const vv = w0 * t.uv[0][1] + w1 * t.uv[1][1] + w2 * t.uv[2][1];
            const tx = Math.min(atlas.w - 1, Math.max(0, Math.floor(u * atlas.w)));
            const ty = Math.min(atlas.h - 1, Math.max(0, Math.floor((1 - vv) * atlas.h)));
            const ti = (ty * atlas.w + tx) * 4;
            if (atlas.data[ti + 3] < 128) continue;
            c = [atlas.data[ti] * t.col[0] * lit, atlas.data[ti + 1] * t.col[1] * lit, atlas.data[ti + 2] * t.col[2] * lit];
          } else c = [base[0] * t.col[0] * lit, base[1] * t.col[1] * lit, base[2] * t.col[2] * lit];
          img.zb[zi] = z;
          img.set(x, y, [Math.min(255, c[0]), Math.min(255, c[1]), Math.min(255, c[2])]);
        }
    }
    img.text(ox + 6, oy + 2, v.label, 1, ink);
    img.text(ox + panelW - 6 - textW(`${v.axes[0]} / ${v.axes[1]}`, 1), oy + 2, `${v.axes[0]} / ${v.axes[1]}`, 1, ink);
    if (vi > 0) img.vline(ox, 0, H - 1, [200, 194, 180]);
  });

  const lines = [
    `${def.id} (${style}, ${pl.kind}${spanLength ? `, span ${spanLength}` : ''}): ${tris.length} triangles, materials ${[...kit.parts.keys()].sort().join(', ')}`,
    ...(absentStyles(def).includes(style) ? [`NOTE: ${def.id} is absent in ${style} (styles.${style}.absent) — nothing is built there; it exists in ${readyStyles().filter((st) => !absentStyles(def).includes(st)).join(', ') || 'no ready style'}`] : []),
    `bounds (local, units): right ${r2(min[0])}..${r2(max[0])}, up ${r2(min[1])}..${r2(max[1])}, out ${r2(min[2])}..${r2(max[2])}${span ? ' (span centred on 0, out toward the viewer)' : ''}`,
    `footprint ${foot ? `${r2(foot.x1 - foot.x0)} x ${r2(foot.z1 - foot.z0)} (blue dashes in TOP)` : 'none (anchored)'}; occluderHeight ${occ ?? 'null'}${occ !== null && pl.kind !== 'wall' ? ' (orange dashes)' : ''}; scale ${k} px/unit, grid 0.5`,
    report.motions.length
      ? `motions: ${[...new Set(report.motions.map((m) => `${m.part} ${m.motion} amp ${m.amplitude}`))].map((key) => {
          const ms = report.motions.filter((m) => `${m.part} ${m.motion} amp ${m.amplitude}` === key);
          return `${key} reach ${r2(Math.max(...ms.map((m) => m.reach)))}${ms.length > 1 ? ` (x${ms.length})` : ''}`;
        }).join('; ')}`
      : 'motions: none',
    report.emitters.length || report.lights ? `emitters ${report.emitters.map((e) => `${e.kind} ${e.rate}/s`).join(', ') || 'none'}; lights ${report.lights} (pooled ${report.pooled})` : '',
    report.problems.length ? `PROBLEMS: ${report.problems.join('; ')}` : '',
  ].filter(Boolean);
  return { png: encodePng(W, H, img.px), text: lines.join('\n') };
}
