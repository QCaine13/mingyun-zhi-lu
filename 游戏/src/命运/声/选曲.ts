// 什么时候放哪首曲子、脚下踩着什么、离水多远。纯计算，不碰网页，测试直接跑。
import type { PortLayout } from '../../port/layout.ts';

export type 曲名 = '清晨港口' | '市井' | '逛街' | '茶馆' | '夜泊';
export type 时名 = 'dawn' | 'day' | 'dusk' | 'night';
/** 街: 在外头走；歇: 酒馆、客栈、茶屋；店: 别的屋子 */
export type 处名 = '街' | '歇' | '店';

/** 响: 这首录得多响（LUFS，用 ffmpeg 的 ebur128 量的），播放时拉平，换曲子不会忽大忽小 */
export const 曲们: Record<曲名, { 响: number }> = { 清晨港口: { 响: -19 }, 市井: { 响: -18.6 }, 逛街: { 响: -18.7 }, 茶馆: { 响: -18.5 }, 夜泊: { 响: -17.6 } };
const 齐 = -20;
export const 拉平 = (曲: 曲名) => 10 ** ((齐 - 曲们[曲].响) / 20);

/** 每座城的曲子。没写的城只有环境声：泉州的调子放到伦敦不合适 */
const 城曲: Record<string, { 街: Record<时名, 曲名[]>; 歇: 曲名[] }> = {
  泉州: { 街: { dawn: ['清晨港口'], day: ['市井', '逛街'], dusk: ['逛街', '市井'], night: ['夜泊'] }, 歇: ['茶馆'] },
};
export const 选曲 = (城: string, 时: 时名, 处: 处名): 曲名[] => { const q = 城曲[城]; return !q ? [] : 处 === '歇' ? q.歇 : q.街[时]; };
export const 屋处 = (类: string): 处名 => (类 === 'tavern' || 类 === 'inn' ? '歇' : '店');

export type 脚感 = '石' | '土' | '沙' | '草';
const 地脚: Record<string, 脚感> = { quay: '石', cobble: '石', flagstone: '石', calcada: '石', brickpave: '石', earth: '土', sand: '沙', grass: '草', water: '石' };
export function 脚下(L: Pick<PortLayout, 'ground' | 'stairs'>, x: number, z: number): 脚感 {
  const a = Math.floor(x), b = Math.floor(z);
  return L.stairs.some((s) => s.x === a && s.z === b) ? '石' : 地脚[L.ground[b]?.[a] ?? 'quay'] ?? '石';
}

/** 每一格到最近的水有几格远，最多数到 远。图外不算水：城边的河海本来就画在图里 */
export function 离水图(L: Pick<PortLayout, 'ground' | 'width' | 'depth'>, 远 = 14): Uint8Array {
  const W = L.width, D = L.depth, 图 = new Uint8Array(W * D).fill(远), 队: number[] = [];
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) if (L.ground[z][x] === 'water') { 图[z * W + x] = 0; 队.push(z * W + x); }
  for (let h = 0; h < 队.length; h++) {
    const k = 队[h], x = k % W, z = (k - x) / W, d = 图[k] + 1; if (d >= 远) continue;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + dx, b = z + dz, n = b * W + a; if (a >= 0 && b >= 0 && a < W && b < D && 图[n] > d) { 图[n] = d; 队.push(n); } }
  }
  return 图;
}

/** 一直响着的几层声，各多大（0..1）。它们是垫底的，要比配乐小一截：太响就只听见沙沙声 */
export type 层名 = '岸水' | '浪' | '风' | '雨' | '火';
export type 层量 = Record<层名, number>;
const 夹 = (v: number) => Math.max(0, Math.min(1, v));
/** 城里：离水越近水声越大，夜里静些；火把跟着火苗走 */
export const 城声 = (离水: number, 夜: number, 火: number): 层量 => ({ 岸水: 0.5 * 夹(1 - (离水 - 1) / 10) ** 1.6 * (1 - 0.2 * 夜), 浪: 0, 风: 0.05 + 0.04 * 夹(1 - 离水 / 10), 雨: 0, 火: 夹(火) });
/** 海上：船越快浪越响，风越大风越响；进了风暴，雨也下来 */
export const 海声 = (速: number, 风力: number, 深: number): 层量 => ({ 岸水: 0, 浪: 夹(0.24 + Math.min(速, 16) * 0.012 + 深 * 0.25), 风: 夹(0.1 + 风力 * 0.15 + 深 * 0.4), 雨: 0.6 * 夹(深 * 1.2), 火: 0 });
