// 每一处是什么气候，长什么树，走什么兽。粗线条的手写气候图：只求一眼认得出是哪里。
import { vnoise } from '../../sea/coords.ts';

export const 带们 = ['雨林', '季风', '温带', '地中海', '稀树', '荒漠', '草原', '针叶', '苔原', '冰雪'] as const;
export type 带 = (typeof 带们)[number];
export const 带号 = Object.fromEntries(带们.map((k, i) => [k, i])) as Record<带, number>;

// 干旱的地方：中心经纬、两个半径
const 旱: [number, number, number, number][] = [
  [12, 23, 34, 9.5], [47, 23, 14, 9], [59, 32, 10, 6], [71, 27, 4.5, 4], [61, 43, 13, 5.5], [84, 39.5, 11, 4], [105, 42.5, 12, 4.5], // 撒哈拉到戈壁
  [-114, 35, 7, 8], [-105, 28, 5, 5], [-70, -23, 3.5, 9], [-68, -45, 5, 7], [19, -24, 7, 7], [129, -25, 15, 8], [47, 6, 5, 7],
];
const 在 = (x: number, y: number, x0: number, y0: number, x1: number, y1: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1;

export function 气候(lon: number, lat: number): 带 {
  const x = lon + (vnoise(lon * 0.7, lat * 0.7, 81) - 0.5) * 3, y = lat + (vnoise(lon * 0.7, lat * 0.7, 82) - 0.5) * 3, a = Math.abs(y);
  if (y < -61 || y > 74 || 在(x, y, -56, 62, -22, 84)) return '冰雪';
  let 干 = 0;
  for (const [cx, cy, rx, ry] of 旱) 干 = Math.max(干, 1.35 - Math.hypot((x - cx) / rx, (y - cy) / ry));
  if (干 > 0.35) return '荒漠';
  if (干 > 0.12) return a < 24 ? '稀树' : '草原';
  const 西欧 = 在(x, y, -12, 35, 24, 64);
  if (y > (西欧 ? 65 : 63)) return '苔原';
  if (y > (西欧 ? 58 : 51)) return '针叶';
  if (在(x, y, -11, 30, 37, 43.5) || 在(x, y, -124, 32, -117, 40)) return '地中海';
  if (在(x, y, 60, 5, 91, 30)) return 在(x, y, 74.5, 14, 79, 23) ? '稀树' : '季风'; // 德干高原偏干
  if (a < 11 && (在(x, y, 92, -11, 156, 20) || 在(x, y, -82, -12, -46, 12) || 在(x, y, -14, -6, 31, 7))) return '雨林';
  if (在(x, y, 92, 8, 110, 21)) return '雨林';
  if (在(x, y, 97, 18, 125, 33.5)) return '季风';
  if (在(x, y, 25, 45, 100, 52) || 在(x, y, -106, 32, -95, 50)) return '草原';
  if (a < 24) return 在(x, y, -20, -24, 52, 17) || 在(x, y, 112, -20, 146, -10) ? '稀树' : '季风';
  return '温带';
}

export const 树种 = ['椰', '榕', '竹', '阔叶', '雨树', '松', '杉', '雪杉', '柏', '合欢', '枣椰', '灌木', '花树'] as const;
const 树 = Object.fromEntries(树种.map((k, i) => [k, i])) as Record<(typeof 树种)[number], number>;

/** 这个点种什么树；-1 = 不种。林 0..1 越大越密；甲乙是两个随机数 */
export function 种树(带名: 带, lon: number, lat: number, 岸: number, 林: number, 甲: number, 乙: number): number {
  if (岸 < 2) return -1;
  const 热 = Math.abs(lat) < 25;
  if (岸 < 9 && 热 && 带名 !== '荒漠') return 甲 < 0.22 ? 树.椰 : -1;
  const 密 = (少: number, 多: number) => 甲 < 少 + (多 - 少) * Math.min(1, Math.max(0, (林 - 0.42) * 4));
  switch (带名) {
    case '雨林': return 密(0.3, 0.95) ? (乙 < 0.5 ? 树.雨树 : 乙 < 0.8 ? 树.阔叶 : 树.椰) : -1;
    case '季风': return 密(0.03, 0.5) ? (lon > 95 ? (乙 < 0.13 ? 树.竹 : 乙 < 0.42 ? 树.松 : 乙 < 0.58 ? 树.榕 : 乙 < 0.61 ? 树.花树 : 树.阔叶) : 乙 < 0.3 ? 树.榕 : 乙 < 0.5 ? 树.椰 : 树.阔叶) : -1;
    case '温带': return 密(0.05, 0.6) ? (乙 < 0.16 ? 树.杉 : 乙 < 0.3 && lon > 100 ? 树.松 : 乙 < 0.36 && lon > 126 && lon < 146 ? 树.花树 : 树.阔叶) : -1;
    case '地中海': return 密(0.05, 0.34) ? (乙 < 0.4 ? 树.柏 : 乙 < 0.7 ? 树.松 : 树.灌木) : -1;
    case '稀树': return 密(0.03, 0.16) ? (乙 < 0.6 ? 树.合欢 : 树.灌木) : -1;
    case '荒漠': return 甲 < (岸 < 12 ? 0.05 : 0.006) ? 树.枣椰 : 甲 < 0.02 ? 树.灌木 : -1;
    case '草原': return 密(0.01, 0.09) ? 树.灌木 : -1;
    case '针叶': return 密(0.25, 0.9) ? (lat > 58 ? 树.雪杉 : 树.杉) : -1;
    case '苔原': return 甲 < 0.03 ? 树.灌木 : -1;
    default: return -1;
  }
}

export const 兽种 = ['水牛', '象', '虎', '鹿', '熊猫', '骆驼', '马', '羊', '狮', '长颈鹿', '袋鼠', '驼羊', '野牛', '企鹅', '白熊'] as const;
export type 兽名 = (typeof 兽种)[number];
const 兽 = Object.fromEntries(兽种.map((k, i) => [k, i])) as Record<兽名, number>;

export function 养兽(带名: 带, lon: number, lat: number, 甲: number): number {
  if (甲 > 0.5) return -1;
  const v = 甲 * 2, 选 = (...s: 兽名[]) => 兽[s[Math.min(s.length - 1, Math.floor(v * s.length))]];
  const 美洲 = lon < -30, 澳 = lon > 110 && lat < -10, 非 = lon > -20 && lon < 52 && lat < 20;
  if (澳) return 兽.袋鼠;
  if (美洲) return lat < 5 && lon < -64 ? 兽.驼羊 : 带名 === '草原' || 带名 === '温带' ? 选('野牛', '鹿') : 带名 === '冰雪' || 带名 === '苔原' ? 兽.白熊 : v < 0.4 ? 兽.鹿 : -1;
  if (带名 === '冰雪') return lat < 0 ? 兽.企鹅 : 兽.白熊;
  if (带名 === '荒漠') return v < 0.6 ? 兽.骆驼 : -1;
  if (非) return 带名 === '雨林' ? 选('象') : 选('长颈鹿', '狮', '象');
  if (带名 === '草原') return 选('马', '羊', '骆驼');
  if (带名 === '雨林') return 选('象', '虎', '水牛');
  if (带名 === '季风') return lon < 95 ? 选('象', '虎', '水牛') : lon < 107 && lat > 27 ? 选('熊猫', '水牛') : 选('水牛', '水牛', '鹿', '虎');
  if (带名 === '地中海' || 带名 === '温带') return 选('羊', '鹿', '马');
  if (带名 === '针叶' || 带名 === '苔原') return 兽.鹿;
  return -1;
}
