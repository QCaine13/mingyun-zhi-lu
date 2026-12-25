// 海上怎么走：全球坐标、离岸有余地的水、两港之间的航线。纯计算，不碰画面。
import { routeBetween } from '../../world/route.ts';
import { SEA, type World } from '../../world/world.ts';
import type { LonLat } from '../../world/grid.ts';

export type 点 = { x: number; z: number }; // 全球坐标，一单位八分之一度
export const 点到 = ([lon, lat]: LonLat): 点 => ({ x: (lon + 180) * 8, z: (90 - lat) * 8 });
export const 到点 = (p: 点): LonLat => [((p.x / 8) % 360 + 360) % 360 - 180, 90 - p.z / 8];
/** 地图东西相接，隔着太平洋的 180 度线也按近的那边算 */
export const 距 = (a: 点, b: 点) => { const d = Math.abs(a.x - b.x) % 2880; return Math.hypot(d > 1440 ? 2880 - d : d, a.z - b.z); };

export const 是海 = (w: World, x: number, z: number) => w.mask[Math.max(0, Math.min(w.grid.height - 1, Math.floor(z))) * w.grid.width + ((Math.floor(x) % w.grid.width) + w.grid.width) % w.grid.width] === SEA;
/** 大船绕着走的浅滩和碎岛 [西, 南, 东, 北]：航线按八分之一度算，太碎的岛它看不清 */
const 绕开: [number, number, number, number][] = [
  [78.8, 8.8, 80.2, 9.6], // 亚当桥：印度和锡兰之间一串浅滩，得从锡兰南边绕
  [-79.2, 24.2, -75.6, 27.4], // 巴哈马的浅滩：出哈瓦那的船顺着海流往北，过了它才往东
  [18.6, 57.8, 19.7, 58.7], // 哥得兰岛北头的沙岛
  [26.7, 36.35, 28.4, 37.6], [25.9, 37.35, 27.4, 37.95], // 罗得岛西北和萨摩斯岛边上的碎岛
  [26.0, 38.95, 27.0, 39.55], [24.8, 37.45, 25.5, 37.95], // 莱斯沃斯岛北边、安德罗斯和蒂诺斯两岛之间的窄缝
  [138.9, 34.62, 139.62, 35.35], // 伊豆大岛和相模湾：去江户的船从大岛外头绕，到浦贺口
  [-75.9, -54.4, -68.3, -50.4], [-73.5, -56.1, -66, -54.4], // 麦哲伦海峡和火地岛的碎岛：大船绕合恩角外头
  [-70.75, 41.05, -69.7, 42.15], // 科德角湾和楠塔基特的浅滩：出波士顿往南，从外头绕
  [124.2, -2.6, 126.4, -1.6], // 苏拉群岛中间的窄缝：从东头绕
  [129.32, 32.83, 129.95, 33.48], // 平户到西彼杵一串碎岛：从长崎去博多的船走外头，不钻进角力滩那个兜里
];
const 浅滩 = ([x, z]: readonly [number, number]) => 绕开.some(([西, 南, 东, 北]) => x > (180 + 西) * 8 && x < (180 + 东) * 8 && z > (90 - 北) * 8 && z < (90 - 南) * 8);
/** 两点之间直着走，一路是不是都离岸有余地 */
export function 通(w: World, a: 点, b: 点): boolean {
  const n = Math.ceil(距(a, b) / 0.35), dx = (b.x - a.x) / n, dz = (b.z - a.z) / n, 里 = 浅滩([a.x, a.z]); // 已经在浅滩里头了，就先让它出来
  for (let i = 0; i <= n; i++) { const x = a.x + dx * i, z = a.z + dz * i; if (!是海(w, x, z) || !是海(w, x + 0.8, z) || !是海(w, x - 0.8, z) || !是海(w, x, z + 0.8) || !是海(w, x, z - 0.8) || (!里 && 浅滩([x, z]))) return false; }
  return true;
}
/** 离这儿最近、能走船的水 */
export function 近水(w: World, ll: LonLat, 宽 = 1): 点 {
  const p = 点到(ll);
  for (let r = 0; r < 24; r++) for (let a = 0; a < Math.max(1, r * 8); a++) {
    const t = (a / Math.max(1, r * 8)) * Math.PI * 2, x = Math.floor(p.x + Math.cos(t) * r) + 0.5, z = Math.floor(p.z + Math.sin(t) * r) + 0.5;
    let 好 = true; for (let i = -宽; i <= 宽 && 好; i++) for (let j = -宽; j <= 宽 && 好; j++) 好 = 是海(w, x + i, z + j);
    if (好) return { x, z };
  }
  return p;
}
/** 极地的冰海不走船：北纬 66 度以北、南纬 58 度以南不通（不然伦敦去泉州会抄北极近路） */
export const 北界 = (90 - 66) * 8, 南界 = (90 + 58) * 8;
/** 要绕着走的圆圈（风暴） */
export interface 圈 { x: number; z: number; 半径: number }
const 圈里 = (们: readonly 圈[], x: number, z: number) => { let k = 0; for (const c of 们) { const d = Math.hypot(((((x - c.x + 1440) % 2880) + 2880) % 2880) - 1440, z - c.z) / c.半径; if (d < 1) k = Math.max(k, 1 - d * 0.5); } return k; };
/** 一段直路会不会从外头扎进圈里。起点已经在圈里的不算：总得让它出来 */
const 扎进 = (们: readonly 圈[], a: 点, b: 点) => { if (!们.length || 圈里(们, a.x, a.z)) return false; const n = Math.ceil(距(a, b) / 3); for (let i = 1; i <= n; i++) if (圈里(们, a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n) > 0) return true; return false; };
export function 找路(w: World, 从: 点, 到: 点, 躲圈: readonly 圈[] = []): 点[] | null {
  const r = routeBetween(w, 到点(从), 到点(到), { blocked: (e) => e.kind === 'sea' && (e.to[1] < 北界 || e.to[1] > 南界 || (浅滩(e.to) && !浅滩(e.from))),
    ...(躲圈.length ? { edgeCost: (e: { to: readonly [number, number]; distanceNm: number }) => e.distanceNm * (1 + 5 * 圈里(躲圈, e.to[0] + 0.5, e.to[1] + 0.5)), minimumCostPerNm: 1 } : {}) }); if (!r) return null;
  const 格 = [从, ...r.cells.map((c) => ({ x: c[0] + 0.5, z: c[1] + 0.5 })), { ...到 }], 出 = [从];
  for (let i = 1; i < 格.length; i++) 格[i].x += Math.round((格[i - 1].x - 格[i].x) / 2880) * 2880; // 过 180 度线时坐标接着往下数，不跳回去
  for (let i = 0; i < 格.length - 1;) { let j = Math.min(格.length - 1, i + 90); while (j > i + 1 && (!通(w, 格[i], 格[j]) || 扎进(躲圈, 格[i], 格[j]))) j--; 出.push(格[j]); i = j; }
  return 出;
}
/** 沿着航线往前看，多远处会撞进圈里；撞不上返回 null */
export function 前头撞(路: 点[], 段: number, 处: 点, 看远: number, 深: (p: 点, 走了: number) => number): number | null {
  let 走 = 0, a = 处;
  for (let i = 段 + 1; i < 路.length && 走 < 看远; i++) { const b = 路[i], L = 距(a, b); for (let d = 0; d < L && 走 + d < 看远; d += 4) if (深({ x: a.x + ((b.x - a.x) * d) / L, z: a.z + ((b.z - a.z) * d) / L }, 走 + d) > 0.3) return 走 + d; 走 += L; a = b; }
  return null;
}
export const 长 = (路: 点[]) => 路.reduce((s, p, i) => s + (i ? 距(p, 路[i - 1]) : 0), 0);

/** 前头有小岛就偏一偏：航线按八分之一度算，太小的岛它看不见 */
export function 躲(处: 点, 向: number, 水: (p: 点) => boolean, 远 = 3.2): number {
  // 先往远处看；四面都不通（钻进小湾里了）就看近一点，连身后也看
  for (const 看远 of [远, Math.min(远, 1.6), Math.min(远, 0.8)]) for (const 偏 of [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.4, -1.4, ...(看远 < 远 ? [1.9, -1.9, 2.4, -2.4, 3.1] : [])]) {
    const a = 向 + 偏, dx = Math.sin(a), dz = -Math.cos(a); let 好 = true;
    for (let d = 0.4; d <= 看远 && 好; d += 0.4) 好 = 水({ x: 处.x + dx * d, z: 处.z + dz * d }) && 水({ x: 处.x + dx * d - dz * 0.35, z: 处.z + dz * d + dx * 0.35 }) && 水({ x: 处.x + dx * d + dz * 0.35, z: 处.z + dz * d - dx * 0.35 });
    if (好) return a;
  }
  return 向;
}
/** 走一小步：前头是岸就贴着岸滑，实在走不动返回 null */
export function 挪(处: 点, 航: number, l: number, 水: (p: 点) => boolean): 点 | null {
  for (const 偏 of [0, 0.9, -0.9, 1.7, -1.7]) {
    const a = 航 + 偏, p = { x: 处.x + Math.sin(a) * l, z: 处.z - Math.cos(a) * l };
    if (p.z > 60 && p.z < 1340 && [0, 0.2, 0.4].every((d) => 水({ x: p.x + Math.sin(a) * d, z: p.z - Math.cos(a) * d }))) return p;
  }
  return null;
}
/** 出港时船头朝哪：看航线上稍远一点的那个转角，别看脚下 */
export function 起航向(路: 点[]): number {
  const p = 路[0], q = 路.find((r) => 距(p, r) > 1) ?? 路.at(-1)!;
  return Math.atan2(q.x - p.x, p.z - q.z);
}
/** 走到航线的第几段了：近了、或者能直接看见再下一个转角，就往前翻 */
export function 翻段(w: World, 路: 点[], 段: number, 处: 点): number {
  while (段 < 路.length - 2 && (距(处, 路[段 + 1]) < 1.6 || (距(处, 路[段 + 1]) < 5 && 通(w, 处, 路[段 + 2])))) 段++;
  return 段;
}

/** 松手后先试着接回原来的航线：往后看几个转角，能直着过去就接上（重新找一条远路要零点几秒，会顿一下） */
export function 接回(w: World, 路: 点[], 段: number, 处: 点): 点[] | null {
  for (let i = Math.min(路.length - 1, 段 + 10); i > 段; i--) if (距(处, 路[i]) < 240 && 通(w, 处, 路[i])) return [处, ...路.slice(i)];
  return null;
}
/** 这儿有多开阔：0 贴着岸，1 四周十六个单位都是海 */
export function 敞(w: World, p: 点): number {
  let r = 16;
  for (let a = 0; a < 16; a++) { const x = Math.sin(a * 0.3927), z = Math.cos(a * 0.3927); for (let d = 2; d < r; d += 1.5) if (!是海(w, p.x + x * d, p.z + z * d)) { r = d; break; } }
  return Math.max(0, (r - 4) / 12);
}
/** 外海该开多快：路越远开得越快，好让每一季在海上过得差不多久（泉州到马德拉斯是八） */
export const 外海速 = (全长: number, 几季: number) => Math.min(20, Math.max(8, (全长 / 几季 / 226) * 8));
