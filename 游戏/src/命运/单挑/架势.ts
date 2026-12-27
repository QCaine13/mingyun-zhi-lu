// 打架的架势：从街上走路的小人图里取侧身，照骨架摆出来。手臂、兵器现画，腰以上能往前压、往后仰。
// 谁的图都能用，不用给每个人另画一套。只管像素，不碰网页（纯 Node 可导入）。
import { PixCore as Pix, hex, pick, ramp, type RGB } from '../../art/pixcore.ts';
import type { 刃形 } from './船长们.ts';

/** 一帧画布：脚底中间在 (脚.x, 脚.y) */
export const 幅 = { w: 128, h: 104 }, 脚 = { x: 58, y: 98 };
const 格 = { w: 64, h: 76, 底: 72, 中: 32 }, 腰 = 49, 肩高 = 33, 墨 = hex('#1a1210');
type 图块 = { w: number; h: number; px: Uint8Array | Uint8ClampedArray };

/** 一个人能打架的身子：腰以上一份，九种步子的腿 */
export interface 身子 { 上: Pix; 腿: Pix[]; 袖: RGB[]; 肤: RGB[] }
export interface 势 {
  /** 往前压几格像素，负的是往后仰 */ 倾: number; /** 蹲下去几格 */ 蹲: number; /** 身子往前送几格 */ 前: number;
  /** 手在肩的哪边 */ 手: [number, number]; /** 兵器指哪儿：0 朝前，−90 朝天，90 朝地 */ 角: number;
  /** 腿用第几帧步子 */ 步: number;
  /** 挥过去留下的一道光：从哪个角到哪个角 */ 弧?: [number, number]; /** 刺出去留下的一道光，多长 */ 线?: number;
}
export const 势们 = {
  护上: { 倾: 0, 蹲: 0, 前: 0, 手: [11, -9], 角: -112, 步: 1 }, 护下: { 倾: 1, 蹲: 1, 前: 0, 手: [10, 9], 角: 40, 步: 1 },
  // 出手以前
  要劈: { 倾: -4, 蹲: 0, 前: -1, 手: [-6, -14], 角: -146, 步: 2 }, 要刺: { 倾: 4, 蹲: 7, 前: -3, 手: [-9, 8], 角: 2, 步: 1 }, 要放: { 倾: -1, 蹲: 0, 前: 0, 手: [15, -4], 角: -3, 步: 0 },
  // 出手
  劈下: { 倾: 7, 蹲: 3, 前: 5, 手: [14, 5], 角: 44, 步: 1, 弧: [-120, 40] }, 刺出: { 倾: 8, 蹲: 4, 前: 8, 手: [16, 1], 角: 1, 步: 1, 线: 26 }, 放响: { 倾: -4, 蹲: 0, 前: -3, 手: [14, -8], 角: -24, 步: 1 },
  // 对付
  架: { 倾: 2, 蹲: 2, 前: 1, 手: [12, -8], 角: -58, 步: 1 }, 让: { 倾: -9, 蹲: 4, 前: -7, 手: [2, 11], 角: 62, 步: 5 },
  // 吃亏
  挨: { 倾: -8, 蹲: 2, 前: -5, 手: [4, 12], 角: 78, 步: 4 }, 空: { 倾: -5, 蹲: 1, 前: -2, 手: [-3, 12], 角: 118, 步: 3 }, 被架: { 倾: -3, 蹲: 0, 前: -2, 手: [7, -13], 角: -128, 步: 2 },
  礼: { 倾: 0, 蹲: 0, 前: 0, 手: [8, -6], 角: -90, 步: 0 }, 垂: { 倾: 0, 蹲: 0, 前: 0, 手: [5, 14], 角: 66, 步: 0 }, 扬: { 倾: -2, 蹲: 0, 前: 0, 手: [4, -15], 角: -78, 步: 0 },
} satisfies Record<string, 势>;
export type 势名 = keyof typeof 势们;
/** 两个架势之间 */
export const 折中 = (a: 势, b: 势, k: number): 势 => { const m = (x: number, y: number) => x + (y - x) * k; return { 倾: m(a.倾, b.倾), 蹲: m(a.蹲, b.蹲), 前: m(a.前, b.前), 手: [m(a.手[0], b.手[0]), m(a.手[1], b.手[1])], 角: m(a.角, b.角), 步: k < 0.5 ? a.步 : b.步, 弧: k > 0.35 ? b.弧 : undefined, 线: k > 0.35 ? b.线 : undefined }; };

const 暗 = (c: RGB) => c[0] + c[1] + c[2] < 105, 调 = (c: RGB, k: number): RGB => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)] as unknown as RGB;
/** 这一片里最多的颜色，墨线不算 */
function 多色(p: Pix, x0: number, y0: number, x1: number, y1: number, 要: (c: RGB) => boolean = () => true): RGB | null {
  const 数 = new Map<number, number>(); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { if (!p.alpha(x, y)) continue; const c = p.get(x, y); if (暗(c) || !要(c)) continue; const k = (c[0] << 16) | (c[1] << 8) | c[2]; 数.set(k, (数.get(k) ?? 0) + 1); }
  const 头 = [...数].sort((a, b) => b[1] - a[1])[0]; return 头 ? [(头[0] >> 16) & 255, (头[0] >> 8) & 255, 头[0] & 255] : null;
}
const 是手 = (c: RGB) => c[0] > 130 && c[0] > c[2] * 1.4 && c[1] > c[2];
function 取格(图: 图块, 列: number, 行: number): Pix { const p = new Pix(格.w, 格.h); for (let y = 0; y < 格.h; y++) for (let x = 0; x < 格.w; x++) { const i = ((行 * 格.h + y) * 图.w + 列 * 格.w + x) * 4; if (图.px[i + 3]! > 127) p.put(x, y, [图.px[i]!, 图.px[i + 1]!, 图.px[i + 2]!]); } return p; }
const 中线 = (p: Pix) => { let s = 0, n = 0; for (let y = 腰 - 5; y < 腰; y++) for (let x = 0; x < p.w; x++) if (p.alpha(x, y)) { s += x; n++; } return n ? s / n : 格.中; };

/** 去掉没连着身子的碎点 */
function 去碎(p: Pix, 小: number): void {
  const 看 = new Uint8Array(p.w * p.h); for (let k = 0; k < 看.length; k++) {
    if (看[k] || !p.alpha(k % p.w, Math.floor(k / p.w))) continue; const 群 = [k]; 看[k] = 1;
    for (let i = 0; i < 群.length; i++) { const x = 群[i]! % p.w, y = Math.floor(群[i]! / p.w); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const a = x + dx, b = y + dy, j = b * p.w + a; if (a < 0 || b < 0 || a >= p.w || b >= p.h || 看[j] || !p.alpha(a, b)) continue; 看[j] = 1; 群.push(j); } }
    if (群.length < 小) for (const j of 群) p.set(j % p.w, Math.floor(j / p.w), [0, 0, 0], 0);
  }
}
/** 从走路的图（九列四行，第三行朝右）拆出身子。换过装的，袖子的颜色照原来那张取 */
export function 拆身(图: 图块, 原: 图块 = 图): 身子 {
  const 站 = 取格(图, 0, 2), 上 = new Pix(格.w, 格.h), 中 = 中线(站);
  for (let y = 0; y < 腰; y++) for (let x = 0; x < 格.w; x++) if (站.alpha(x, y)) 上.put(x + Math.round(格.中 - 中), y, 站.get(x, y));
  // 迈步的时候手甩在腰两边：腰那几行只留站着时那么宽
  const 半 = Array.from({ length: 格.h }, (_, y) => { let n = 0; for (let x = 0; x < 格.w; x++) if (站.alpha(x, y) && !(y < 腰 + 9 && 是手(站.get(x, y)))) n = Math.max(n, Math.abs(x + Math.round(格.中 - 中) - 格.中)); return y < 腰 + 9 ? Math.min(n, 9) : n + 12; });
  const 腿 = Array.from({ length: 9 }, (_, i) => { const f = 取格(图, i, 2), o = new Pix(格.w, 格.h), d = Math.round(格.中 - 中线(f)); for (let y = 腰; y < 格.h; y++) for (let x = 0; x < 格.w; x++) if (f.alpha(x, y) && Math.abs(x + d - 格.中) <= 半[y]! + 1 + (y - 腰) * 0.9) o.put(x + d, y, f.get(x, y)); 去碎(o, 30); return o; }); 去碎(上, 40);
  const 袖源 = 原 === 图 ? 上 : 取格(原, 0, 2), 袖色 = 多色(袖源, 27, 34, 35, 42) ?? hex('#5a4a3a'), 肤色 = 多色(上, 34, 18, 42, 27, (c) => c[0] > c[2] * 1.15 && c[0] > 70) ?? hex('#c98a5e');
  return { 上, 腿, 袖: [调(袖色, 0.62), 袖色, 调(袖色, 1.28)], 肤: [调(肤色, 0.7), 肤色, 调(肤色, 1.15)] };
}

const 钢 = ramp('#4a545e', '#8f9ba5', '#d3dce2', '#ffffff'), 铜 = ramp('#6a4a1c', '#c08e3c', '#f0d080'), 木 = ramp('#4a2c16', '#8a5a30', '#bc8a50'), 铁 = ramp('#22272d', '#4c555f', '#8b97a2');
/** 长、弯（正的刃口朝下弯）、粗 */
const 刃样: Record<刃形, { 长: number; 弯: number; 粗: number; 色: readonly RGB[]; 格: number; 格色: RGB }> = {
  直剑: { 长: 25, 弯: 0, 粗: 1.1, 色: 钢, 格: 3.4, 格色: 铜[1]! }, 腰刀: { 长: 24, 弯: -2.6, 粗: 1.55, 色: 钢, 格: 2.6, 格色: 铜[1]! }, 弯刀: { 长: 24, 弯: -6, 粗: 1.35, 色: 钢, 格: 2.8, 格色: 铜[2]! },
  倭刀: { 长: 29, 弯: -3.4, 粗: 1.05, 色: 钢, 格: 2.2, 格色: 铁[1]! }, 刺剑: { 长: 30, 弯: 0, 粗: 0.72, 色: 钢, 格: 3.2, 格色: 铜[2]! }, 短弯刀: { 长: 19, 弯: -3.4, 粗: 1.8, 色: 钢, 格: 3.4, 格色: 铁[2]! },
  木棍: { 长: 25, 弯: 0, 粗: 1.25, 色: 木, 格: 0, 格色: 木[0]! }, 短铳: { 长: 12, 弯: 0, 粗: 1.5, 色: 铁, 格: 0, 格色: 木[1]! }, 火绳铳: { 长: 14, 弯: 0, 粗: 2, 色: 铁, 格: 0, 格色: hex('#a83a28') },
};
type 点 = [number, number];
const 粗段 = (p: Pix, a: 点, b: 点, ra: number, rb: number, 色: (侧: number, x: number, y: number) => RGB): void => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, r = Math.max(ra, rb) + 1;
  for (let y = Math.floor(Math.min(a[1], b[1]) - r); y <= Math.max(a[1], b[1]) + r; y++) for (let x = Math.floor(Math.min(a[0], b[0]) - r); x <= Math.max(a[0], b[0]) + r; x++) {
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (l * l))), px = x - a[0] - dx * t, py = y - a[1] - dy * t; if (Math.hypot(px, py) <= ra + (rb - ra) * t) p.put(x, y, 色((px * dy - py * dx) / l, x, y));
  }
};
/** 把画好的一层描上墨边，盖到底下去 */
function 盖(到: Pix, 层: Pix): void {
  for (let y = 0; y < 层.h; y++) for (let x = 0; x < 层.w; x++) { if (层.alpha(x, y)) continue; if (层.alpha(x + 1, y) || 层.alpha(x - 1, y) || 层.alpha(x, y + 1) || 层.alpha(x, y - 1)) 到.put(x, y, 墨); }
  for (let y = 0; y < 层.h; y++) for (let x = 0; x < 层.w; x++) if (层.alpha(x, y)) 到.put(x, y, 层.get(x, y));
}

/** 摆一个架势，脸朝右。返回兵器尖在画布上的位置（刀光闪在那儿） */
export function 摆(p: Pix, 身: 身子, 势: 势, 刃: 刃形, 牌?: Pix): 点 {
  p.data.fill(0); const 蹲 = Math.max(0, Math.round(势.蹲)), 移 = (y: number) => Math.round(势.前 * 0.6 + (势.倾 * (腰 - y)) / (腰 - 10)), ox = 脚.x - 格.中, oy = 脚.y - 格.底;
  const 腿 = 身.腿[势.步 % 9]!; // 蹲：大腿那一截抽掉几行
  for (let y = 腰; y < 格.h; y++) { const 抽 = y < 腰 + 2 ? 0 : 蹲, 源 = y; if (y >= 腰 + 2 && y < 腰 + 2 + 蹲) continue; const 落 = y < 腰 + 2 ? y + 蹲 : y, 斜 = Math.round(势.前 * 0.6 * Math.max(0, 1 - (y - 腰) / 10)); void 抽; for (let x = 0; x < 格.w; x++) if (腿.alpha(x, 源)) p.put(ox + x + 斜, oy + 落, 腿.get(x, 源)); }
  for (let y = 0; y < 腰; y++) for (let x = 0; x < 格.w; x++) if (身.上.alpha(x, y)) p.put(ox + x + 移(y), oy + y + 蹲, 身.上.get(x, y));
  const 肩: 点 = [ox + 格.中 + 移(肩高), oy + 肩高 + 蹲], 远 = Math.hypot(...势.手), k = 远 > 17 ? 17 / 远 : 1, 手: 点 = [肩[0] + 势.手[0] * k, 肩[1] + 势.手[1] * k];
  if (牌) { const x0 = Math.round(肩[0] + 6), y0 = Math.round(肩[1] - 5); for (let y = 0; y < 牌.h; y++) for (let x = 0; x < 牌.w; x++) if (牌.alpha(x, y)) p.put(x0 + x, y0 + y, 牌.get(x, y)); }
  // 兵器在手后面，手臂压在上头
  const 样 = 刃样[刃], a = (势.角 * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), 沿 = (t: number, 偏 = 0): 点 => [手[0] + c * t - s * 偏, 手[1] + s * t + c * 偏], 层 = new Pix(p.w, p.h);
  if (势.弧) { // 挥过去的一道白光
    const [a0, a1] = 势.弧, 心: 点 = [肩[0] + 2, 肩[1] + 1], R = 样.长 + 13; for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) { const dx = x - 心[0], dy = y - 心[1], d = Math.hypot(dx, dy), g = (Math.atan2(dy, dx) * 180) / Math.PI, t = (g - a0) / (a1 - a0); if (t < 0 || t > 1) continue; const 厚 = 9 * t ** 1.6; if (d < R && d > R - 厚) p.put(x, y, d > R - 2 ? hex('#ffffff') : t > 0.6 ? hex('#e8f2f6') : hex('#b9d0dc')); }
  }
  if (势.线) for (let i = 0; i < 势.线; i++) { const [x, y] = 沿(样.长 - 4 + i * 0.2 - i, -3), q = 沿(样.长 - i * 1.1, 3); p.put(Math.round(x), Math.round(y), hex('#dcebf2')); if (i % 3) p.put(Math.round(q[0]), Math.round(q[1]), hex('#b9d0dc')); }
  const 铳 = 刃 === '短铳' || 刃 === '火绳铳';
  if (铳) { 粗段(层, 沿(-2, 2.4), 沿(4, 0.6), 1.5, 1.6, (d) => (d > 0 ? 样.格色 : 调(样.格色, 0.7))); 粗段(层, 沿(1), 沿(样.长), 样.粗, 样.粗, (d) => 铁[d < -0.4 ? 2 : 1]!); }
  else {
    let 前点 = 沿(1); const N = 8; for (let i = 1; i <= N; i++) { const t = i / N, 点 = 沿(1 + t * (样.长 - 1), 样.弯 * t * t); 粗段(层, 前点, 点, 样.粗 * (t > 0.86 ? 0.7 : 1), 样.粗 * (t > 0.86 ? 0.45 : 1), (d) => (刃 === '木棍' ? 木[d < 0 ? 2 : 1]! : 钢[d < -0.3 ? 3 : d < 0.5 ? 2 : 1]!)); 前点 = 点; }
    粗段(层, 沿(-3.4), 沿(0.4), 1, 1, () => (刃 === '木棍' ? 木[1]! : hex('#5a3a22'))); if (样.格) 粗段(层, 沿(0.8, -样.格), 沿(0.8, 样.格), 0.7, 0.7, () => 样.格色);
  }
  盖(p, 层); 层.data.fill(0);
  // 手臂：两截，胳膊肘往下往后弯
  const dx = 手[0] - 肩[0], dy = 手[1] - 肩[1], d = Math.max(3, Math.hypot(dx, dy)), 截 = 9, h = Math.sqrt(Math.max(0, 截 * 截 - (d / 2) ** 2)), 肘: 点 = [肩[0] + dx / 2 - (dy / d) * h * (dx >= 0 ? 1 : -1), 肩[1] + dy / 2 + (dx / d) * h * (dx >= 0 ? 1 : -1)];
  const 袖 = (边: number): RGB => 身.袖[边 < -0.7 ? 2 : 边 < 1 ? 1 : 0]!; 粗段(层, 肩, 肘, 2.5, 2.2, 袖); 粗段(层, 肘, [肘[0] + (手[0] - 肘[0]) * 0.72, 肘[1] + (手[1] - 肘[1]) * 0.72], 2.2, 1.9, 袖); 粗段(层, [手[0] - 0.4, 手[1]], [手[0] + 0.4, 手[1]], 1.8, 1.8, (_, x, y) => 身.肤[y < 手[1] ? 2 : x > 手[0] + 0.8 ? 0 : 1]!);
  盖(p, 层); return 铳 ? 沿(样.长 + 1) : 沿(样.长 * 0.82, 样.弯 * 0.67);
}

// ── 换装：披风摘了，身上换成护具。走路的图整张改，城里也看得见 ──
const 是红 = (c: RGB) => c[0] > 40 && c[0] > c[1] * 2.1 && c[0] > c[2] * 1.7, 是蓝 = (c: RGB) => c[2] > 38 && c[2] > c[0] * 1.35 && c[2] >= c[1] * 1.08, 亮度 = (c: RGB) => (c[0] * 0.3 + c[1] * 0.5 + c[2] * 0.2) / 150;
const 衣样: Record<string, { 色: readonly RGB[]; 到: number; 纹?: (x: number, y: number) => number; 袖?: boolean }> = {
  鹿皮褂: { 色: ramp('#5a3216', '#935a28', '#c08444', '#e2b478'), 到: 50, 纹: (x, y) => ((x * 5 + y * 7) % 17 === 0 ? 0.6 : 0) }, 藤牌: { 色: [], 到: 0 },
  牛皮大衣: { 色: ramp('#6a4a20', '#a07a3e', '#cda562', '#f0d49a'), 到: 57, 袖: true }, 锁子甲: { 色: ramp('#262b31', '#58626c', '#94a0aa', '#d8e1e6'), 到: 52, 袖: true, 纹: (x, y) => ((x + y) % 2 ? 0.16 : -0.16) },
  胸甲: { 色: ramp('#262e36', '#56626d', '#93a0ab', '#dbe4ea'), 到: 46 },
};
/** 羽毛斗篷：红披风的样子不变，红的上头排开一弯一弯的黄羽毛 */
function 换羽(图: 图块): 图块 {
  const 出 = { w: 图.w, h: 图.h, px: new Uint8ClampedArray(图.px) }, 黄 = ramp('#7a4a10', '#c08a1c', '#eac040', '#fbe38a'), 赤 = ramp('#4a0c10', '#8e1a18', '#c8321f', '#ea5a34');
  for (let y = 0; y < 图.h; y++) for (let x = 0; x < 图.w; x++) {
    const i = (y * 图.w + x) * 4, c: RGB = [图.px[i]!, 图.px[i + 1]!, 图.px[i + 2]!]; if (!图.px[i + 3] || y % 格.h < 24 || !是红(c)) continue;
    const u = (x % 格.w) - 32, v = y % 格.h, 弯 = (v + Math.round(Math.abs(u) * 0.55)) % 9 < 4, 新 = pick(弯 ? 黄 : 赤, 0.1 + 亮度(c) * 1.15 + ((u + v) % 3 === 0 ? 0.1 : 0), x, y, 0.2); 出.px[i] = 新[0]; 出.px[i + 1] = 新[1]; 出.px[i + 2] = 新[2];
  }
  return 出;
}
export function 换装(图: 图块, 护具: string, 背 = true): 图块 {
  if (护具 === '羽毛斗篷') return 换羽(图); const 样 = 衣样[护具]; if (!样) return 图; const 出 = { w: 图.w, h: 图.h, px: new Uint8ClampedArray(图.px) }, 藤 = ramp('#5a3a18', '#8a6028', '#b98a42', '#e2bc74');
  for (let 行 = 0; 行 < 4; 行++) for (let 列 = 0; 列 < 9; 列++) {
    const p = 取格(图, 列, 行), 去 = new Set<number>(), 键 = (x: number, y: number) => y * 格.w + x, 侧 = 行 === 1 || 行 === 2, 后 = 行 === 3;
    for (let y = 24; y < 格.h; y++) for (let x = 0; x < 格.w; x++) { // 披风：贴着身子的当衣裳，飘在外头的摘掉
      if (!p.alpha(x, y)) continue; const c = p.get(x, y); if (!是红(c)) continue; const 身上 = y < 50 && (侧 ? Math.abs(x - 32) <= 6 : Math.abs(x - 32) <= 8);
      if (身上) p.put(x, y, 调([40, 68, 138], 0.6 + 亮度(c) * 1.1)); else 去.add(键(x, y));
    }
    for (let 遍 = 0; 遍 < 3; 遍++) for (let y = 24; y < 格.h; y++) for (let x = 0; x < 格.w; x++) { // 披风的墨边跟着去掉
      if (!p.alpha(x, y) || 去.has(键(x, y)) || !暗(p.get(x, y))) continue; let 挨 = false, 实 = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const k = 键(x + dx, y + dy); if (去.has(k)) 挨 = true; else if (p.alpha(x + dx, y + dy) && !暗(p.get(x + dx, y + dy))) 实 = true; } if (挨 && !实) 去.add(键(x, y));
    }
    if (后) for (const k of [...去]) { const x = k % 格.w, y = Math.floor(k / 格.w), 镜 = 64 - x; if (y >= 49 && y < 62 && Math.abs(x - 32) <= 7 && p.alpha(镜, y) && !是红(p.get(镜, y))) { p.put(x, y, p.get(镜, y)); 去.delete(k); } } // 披风底下那条腿，照着另一条补
    for (const k of 去) p.set(k % 格.w, Math.floor(k / 格.w), [0, 0, 0], 0);
    for (let y = 26; y < 样.到; y++) for (let x = 0; x < 格.w; x++) { // 上衣换料子
      if (!p.alpha(x, y)) continue; const c = p.get(x, y); if (!是蓝(c)) continue; if (!样.袖 && Math.abs(x - 32) > (侧 ? 5 : 6)) continue; p.put(x, y, pick(样.色, 0.06 + 亮度(c) * 1.05 + (样.纹?.(x, y) ?? 0), x, y, 0.3));
    }
    if (护具 === '藤牌' && 背) { // 背在背上：背后看见一整面，侧面看见一道边
      const cx = 后 ? 32 : 行 === 1 ? 41 : 行 === 2 ? 23 : 32, rx = 后 ? 10 : 侧 ? 3.4 : 11.5, ry = 10.5, cy = 38; for (let y = 26; y < 50; y++) for (let x = 14; x < 50; x++) { const u = (x - cx) / rx, v = (y - cy) / ry, d = Math.hypot(u, v); if (d > 1 || (!后 && p.alpha(x, y))) continue; p.put(x, y, d > 0.9 ? 墨 : pick(藤, 0.8 - (Math.floor(d * 8) % 2) * 0.25 - u * 0.12, x, y, 0.2)); }
    }
    去碎(p, 16); const 补: number[] = []; for (let y = 0; y < 格.h; y++) for (let x = 0; x < 格.w; x++) if (!p.alpha(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => p.alpha(x + a!, y + b!) && !暗(p.get(x + a!, y + b!)))) 补.push(键(x, y));
    for (const k of 补) p.put(k % 格.w, Math.floor(k / 格.w), 墨);
    for (let y = 0; y < 格.h; y++) for (let x = 0; x < 格.w; x++) { const i = ((行 * 格.h + y) * 图.w + 列 * 格.w + x) * 4, c = p.get(x, y), a = p.alpha(x, y); 出.px[i] = c[0]; 出.px[i + 1] = c[1]; 出.px[i + 2] = c[2]; 出.px[i + 3] = a ? 255 : 0; }
  }
  return 出;
}
/** 拿在手里的藤牌（打架时） */
export function 手牌(): Pix { const 藤 = ramp('#5a3a18', '#8a6028', '#b98a42', '#e2bc74'), p = new Pix(12, 24); for (let y = 0; y < 24; y++) for (let x = 0; x < 12; x++) { const d = Math.hypot((x - 5.5) / 5.8, (y - 11.5) / 11.8); if (d <= 1) p.put(x, y, d > 0.88 ? 墨 : pick(藤, 0.85 - (Math.floor(d * 7) % 2) * 0.28 - (x - 5) * 0.03, x, y, 0.2)); } return p; }
