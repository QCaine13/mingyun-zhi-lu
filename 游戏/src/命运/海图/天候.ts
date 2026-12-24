// 海上的天气：风暴在自己的海区、自己的月份生出来，顺着真实的风场走，长大、消散；平时的风和洋流也是真实的逐月数据。
// 纯计算，不碰画面。同一个种子、同一个时刻，永远是同一片天：船、寻路、海图问到的是同一场风暴，存档也不用记天气。
import { currentAt, doldrumsAt, windAt } from '../../world/flow.ts';
import type { WorldDate } from '../../world/climate.ts';
import type { World } from '../../world/world.ts';
import { hash2 } from '../../sea/coords.ts';
import { 到点, 点到, 是海, type 点 } from './航线.ts';

export type 天气表 = Record<string, { 范围: [number, number, number, number]; 月: number[]; 常见: number }>;
/** 一团风暴此刻的样子。位置用全球坐标（一单位八分之一度），强 0..1 */
export interface 风暴 { id: string; 名: string; x: number; z: number; 半径: number; 强: number; /** 正往哪边走，每季几个单位 */ 走: 点; 北: boolean }
/** 风：往哪边吹（东 x、南 z），长度约等于风力 0..1.6 */
export interface 海况 { 风: 点; 力: number; 流: 点; /** 离风暴中心多深 0..1 */ 深: number; 雨: number; 阴: number }

/** 时刻用“季”记：世界第几季 ＋ 这一季过了几成。开局是三月 */
export const 几月 = (T: number): number => Math.floor((2 + 3 * T) % 12) + 1;
export const 日子 = (T: number): WorldDate => { const m = (((2 + 3 * T) % 12) + 12) % 12, 月 = Math.floor(m); return { month: 月 + 1, day: 1 + (m - 月) * 27.9 }; };
const 阶 = (v: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const 圈 = 2880;
/** 东西向绕地球一圈以后的最近距离 */
export const 差经 = (dx: number) => ((((dx + 圈 / 2) % 圈) + 圈) % 圈) - 圈 / 2;
/** 离中心 d 的地方，风暴有多厉害：里头三成五是满的，往外慢慢弱到零 */
export const 风暴深 = (b: Pick<风暴, 'x' | 'z' | '半径' | '强'>, p: 点): number => { const d = Math.hypot(差经(p.x - b.x), p.z - b.z); return d >= b.半径 ? 0 : b.强 * (1 - 阶(d, b.半径 * 0.35, b.半径)); };

interface 轨 { id: string; 名: string; 生: number; 灭: number; 半径: number; 北: boolean; 点: { x: number; z: number; 强: number }[] }
const 段数 = 28;

export class 天候 {
  private 轨们 = new Map<string, 轨 | null>();
  private w: World; private 表: 天气表; private 种: number;
  constructor(w: World, 表: 天气表, 种: number) { this.w = w; this.表 = 表; this.种 = 种; }

  /** 一团风暴的一生：生在哪、怎么走、什么时候散。算一次就记住 */
  private 造(名: string, 序: number, 月: number, 个: number): 轨 | null {
    const id = `${名}:${月}:${个}`, 旧 = this.轨们.get(id); if (旧 !== undefined) return 旧;
    const q = this.表[名], 掷 = (k: number) => hash2(月 * 31 + 个 * 7 + 序 * 1009, k, this.种 % 65521);
    const 出 = ((): 轨 | null => {
      if (!q.月.includes(((2 + 月) % 12 + 12) % 12 + 1) || 掷(1) >= q.常见 * (个 ? 0.45 : 1)) return null;
      const [西, 南, 东, 北] = q.范围, 纬中 = (南 + 北) / 2, 热带 = Math.abs(纬中) < 25;
      let p: 点 | null = null; // 生在开阔的海上
      for (let i = 0; i < 12 && !p; i++) {
        const c = 点到([西 + (东 - 西) * (热带 ? 0.25 + 0.7 * 掷(10 + i) : 0.05 + 0.55 * 掷(10 + i)), 南 + (北 - 南) * (0.15 + 0.7 * 掷(30 + i))]);
        if ([[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]].every(([a, b]) => 是海(this.w, c.x + a, c.z + b))) p = c;
      }
      if (!p) return null;
      const 生 = (月 + 掷(2)) / 3, 寿 = (热带 ? 0.85 : 0.75) + 0.5 * 掷(3), 半径 = 热带 ? 20 + 13 * 掷(4) : 28 + 16 * 掷(4), 猛 = 0.7 + 0.3 * 掷(5), 点们: 轨['点'] = [];
      let 伤 = 1;
      for (let i = 0; i <= 段数; i++) {
        const t = i / 段数, 海 = 是海(this.w, p.x, p.z);
        伤 = 海 ? Math.min(1, 伤 + 0.03) : 伤 * 0.8; // 上了岸，没有海水喂它，很快就弱
        点们.push({ x: p.x, z: p.z, 强: 猛 * 伤 * 阶(t, 0, 0.18) * (1 - 阶(t, 0.72, 1)) });
        const [lon, lat] = 到点(p), 风 = windAt(this.w, [lon, Math.max(-80, Math.min(80, lat))], 日子(生 + t * 寿)), 偏极 = 热带 ? (lat >= 0 ? -1 : 1) * 40 : 0, k = (寿 / 段数) * (热带 ? 27 : 25);
        p = { x: p.x + 风.east * k + (热带 ? 0 : 34 * (寿 / 段数)), z: p.z - 风.north * k * 0.7 + 偏极 * (寿 / 段数) + (掷(50 + i) - 0.5) * 1.6 };
      }
      return { id, 名, 生, 灭: 生 + 寿, 半径, 北: 纬中 > 0, 点: 点们 };
    })();
    this.轨们.set(id, 出); return 出;
  }

  private 此刻: { T: number; 们: 风暴[] } = { T: NaN, 们: [] };
  /** 这一刻全世界的风暴 */
  风暴们(T: number): 风暴[] {
    if (T === this.此刻.T) return this.此刻.们;
    const 本月 = Math.floor(T * 3), 们: 风暴[] = [];
    Object.keys(this.表).forEach((名, 序) => { for (let 月 = 本月 - 5; 月 <= 本月; 月++) for (let 个 = 0; 个 < 2; 个++) {
      const g = this.造(名, 序, 月, 个); if (!g || T <= g.生 || T >= g.灭) continue;
      const u = ((T - g.生) / (g.灭 - g.生)) * 段数, i = Math.min(段数 - 1, Math.floor(u)), f = u - i, a = g.点[i], b = g.点[i + 1], 每 = 段数 / (g.灭 - g.生), 强 = a.强 + (b.强 - a.强) * f;
      if (强 < 0.04) continue;
      们.push({ id: g.id, 名, x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, 半径: g.半径 * (0.55 + 0.45 * Math.min(1, 强 * 1.3)), 强, 走: { x: (b.x - a.x) * 每, z: (b.z - a.z) * 每 }, 北: g.北 });
    } });
    this.此刻 = { T, 们 }; return 们;
  }
  深(p: 点, T: number): number { let d = 0; for (const b of this.风暴们(T)) d = Math.max(d, 风暴深(b, p)); return d; }

  /** 会动的一片片云雨：格子上的噪声，跟着时间漂 */
  private 噪(x: number, z: number, t: number, 种: number): number {
    const 层 = (a: number, b: number, s: number) => { const i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, f = u * u * (3 - 2 * u), g = v * v * (3 - 2 * v), h = (p: number, q: number) => hash2(p, q, s); return (h(i, j) * (1 - f) + h(i + 1, j) * f) * (1 - g) + (h(i, j + 1) * (1 - f) + h(i + 1, j + 1) * f) * g; };
    const k = Math.floor(t), f = t - k, 时 = (s: number) => 层(x, z, s) * 0.68 + 层(x * 2.3 + 7, z * 2.3, s + 90) * 0.32;
    return 时(种 + k * 3) * (1 - f) + 时(种 + k * 3 + 3) * f;
  }

  看(p: 点, T: number): 海况 {
    const ll = 到点(p), 日 = 日子(T), lat = Math.max(-80, Math.min(80, ll[1])), 处: [number, number] = [ll[0], lat], w = windAt(this.w, 处, 日), 种 = this.种 % 4093;
    // 平时的风：气候平均值上加一阵一阵的起伏
    const 阵 = this.噪(p.x / 34, p.z / 34, T * 7, 种 + 11) - 0.5, 转 = (this.噪(p.x / 60, p.z / 60, T * 5, 种 + 401) - 0.5) * 1.1, c = Math.cos(转), s = Math.sin(转), k = (1 + 阵 * 0.9) / 11;
    let x = (w.east * c + w.north * s) * k, z = (w.east * s - w.north * c) * k, 深 = 0, 外 = 0;
    const 变 = 0.95 * 阶(Math.abs(lat), 22, 42); // 中纬度的风说变就变，逐月平均下来看着像没风，补上
    x += (this.噪(p.x / 40, p.z / 40, T * 8, 种 + 1201) - 0.5) * 变; z += (this.噪(p.x / 40, p.z / 40, T * 8, 种 + 1601) - 0.5) * 变;
    for (const b of this.风暴们(T)) {
      const dx = 差经(p.x - b.x), dz = p.z - b.z, d = Math.hypot(dx, dz) || 1e-3, R = b.半径; if (d > R * 1.5) continue;
      const 眼 = R * 0.28, v = b.强 * 1.5 * (d < 眼 ? d / 眼 : 1 - 阶(d, R * 0.5, R * 1.5) ), 旋 = b.北 ? 1 : -1; // 北半球逆时针，南半球顺时针，同时往里吸
      x += ((dz * 旋 - dx * 0.35) / d) * v; z += ((-dx * 旋 - dz * 0.35) / d) * v;
      深 = Math.max(深, 风暴深(b, p)); 外 = Math.max(外, b.强 * (1 - 阶(d, R * 0.8, R * 1.4)));
    }
    // 赤道低压带、中纬度多雨；副热带少雨
    const 低压 = doldrumsAt(this.w, ll[0], 日), 湿 = (低压 === null ? 0 : 0.16 * (1 - 阶(Math.abs(lat - 低压), 2, 9))) + 0.09 * (阶(Math.abs(lat), 38, 48)) - 0.12 * (1 - 阶(Math.abs(Math.abs(lat) - 24), 4, 12));
    const 云 = this.噪(p.x / 46 - T * 1.3, p.z / 46, T * 6, 种 + 801) + 湿, 流 = currentAt(this.w, 处, 日);
    return { 风: { x, z }, 力: Math.hypot(x, z), 流: 流 ? { x: 流.east, z: -流.north } : { x: 0, z: 0 }, 深, 雨: Math.max(阶(深, 0.02, 0.4), 0.55 * 阶(云, 0.66, 0.8)), 阴: Math.max(阶(外, 0, 0.5), 阶(云, 0.52, 0.72) * 0.75) };
  }

  /** 从 T0 到 T1 这段时间里，哪些圆圈会被风暴扫过（给寻路用）：离得越远看得越模糊，圈就略收一点 */
  扫过(T0: number, T1: number): { x: number; z: number; 半径: number }[] {
    const 出: { x: number; z: number; 半径: number }[] = [];
    for (let i = 0; i <= 4; i++) for (const b of this.风暴们(T0 + ((T1 - T0) * i) / 4)) if (b.强 > 0.3) 出.push({ x: b.x, z: b.z, 半径: b.半径 * 0.85 });
    return 出;
  }
}

const 八方 = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
/** 风从哪边来 */
export const 风名 = (风: 点): string => 八方[Math.round(((Math.atan2(-风.x, 风.z) / (Math.PI * 2)) * 8 + 8)) % 8] + '风';
export const 风级 = (力: number): string => 力 < 0.16 ? '无风' : 力 < 0.42 ? '微风' : 力 < 0.8 ? '好风' : 力 < 1.15 ? '大风' : '狂风';
/** 这会儿的天，一句话 */
export const 天话 = (h: 海况): string => `${h.力 < 0.16 ? '' : 风名(h.风) + ' · '}${h.深 > 0.3 ? '风暴' : h.力 < 0.16 ? '无风' : 风级(h.力)}${h.深 > 0.3 ? '' : h.雨 > 0.25 ? ' · 有雨' : h.阴 > 0.45 ? ' · 阴' : ' · 晴'}`;
