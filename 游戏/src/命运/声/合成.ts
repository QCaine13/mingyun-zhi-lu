// 用算式做出来的声音：海浪、岸边的水、风、雨、火把、脚步，还有翻图、落银这类小响动。
// 只出一串数，不碰网页：测试能量它响不响、有没有爆音、首尾接不接得上。
import type { 层名, 脚感 } from './选曲.ts';

export const 率 = 24000;
type 串 = Float32Array;
const 串长 = (秒: number) => Math.round(秒 * 率);
const 签 = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const 沙声 = (秒: number, 子: number): 串 => { const r = 签(子), a = new Float32Array(串长(秒)); for (let i = 0; i < a.length; i++) a[i] = r() * 2 - 1; return a; };

/** 状态变量滤波：频率可以边走边变。出: 低 / 带 / 高 */
function 滤(a: 串, 出: '低' | '带' | '高', 频: number | ((秒: number) => number), 尖 = 0.7): 串 {
  const o = new Float32Array(a.length); let 低 = 0, 带 = 0, g = 0, k = 1 / 尖;
  for (let i = 0; i < a.length; i++) {
    if (i % 32 === 0) g = Math.tan((Math.PI * Math.min(率 * 0.45, typeof 频 === 'number' ? 频 : 频(i / 率))) / 率);
    const 高 = (a[i] - (k + g) * 带 - 低) / (1 + g * (g + k)), b = g * 高 + 带, l = g * b + 低;
    带 = g * 高 + b; 低 = g * b + l; o[i] = 出 === '低' ? l : 出 === '带' ? b * k : 高;
  }
  return o;
}
const 乘 = (a: 串, 形: (秒: number) => number): 串 => { for (let i = 0; i < a.length; i++) a[i] *= 形(i / 率); return a; };
const 叠 = (...们: 串[]): 串 => { const o = new Float32Array(Math.max(...们.map((a) => a.length))); for (const a of 们) for (let i = 0; i < a.length; i++) o[i] += a[i]; return o; };
/** 把一小段声音加到长串的某一刻上，过了尾就绕回开头 */
const 放 = (到: 串, 段: 串, 秒: number, 量: number): void => { const s = 串长(秒); for (let i = 0; i < 段.length; i++) 到[(s + i) % 到.length] += 段[i] * 量; };
/** 尾巴叠到开头上，循环时听不出接缝 */
function 接环(a: 串, 叠秒: number): 串 {
  const n = 串长(叠秒), o = a.slice(0, a.length - n);
  for (let i = 0; i < n; i++) { const t = i / n; o[i] = a[i] * Math.sqrt(t) + a[o.length + i] * Math.sqrt(1 - t); }
  return o;
}
const 有效 = (a: 串) => { let s = 0; for (const v of a) s += v * v; return Math.sqrt(s / a.length); };
const 定响 = (a: 串, 响: number): 串 => { const k = 响 / (有效(a) || 1); for (let i = 0; i < a.length; i++) a[i] = Math.tanh(a[i] * k); return a; };
const 定峰 = (a: 串, 峰: number): 串 => { let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); for (let i = 0; i < a.length; i++) a[i] *= 峰 / (m || 1); return a; };
/** 一记会自己散掉的音：几个不成倍的频率叠在一起 */
const 敲 = (秒: number, 音: [频: number, 量: number, 散: number][]): 串 => {
  const o = new Float32Array(串长(秒));
  for (const [频, 量, 散] of 音) for (let i = 0; i < o.length; i++) { const t = i / 率; o[i] += Math.sin(2 * Math.PI * 频 * t) * 量 * Math.exp(-t / 散) * Math.min(1, t * 900); }
  return o;
};
const 收尾 = (a: 串, 秒 = 0.012): 串 => { const n = Math.min(a.length, 串长(秒)); for (let i = 0; i < n; i++) a[a.length - 1 - i] *= i / n; return a; };
const 圈 = 2 * Math.PI;

// ── 一直响着的 ──
/** 一起一落的涌：涌周期都能整除全长，绕回来正好接上 */
const 浪 = (): 串 => {
  const 长 = 16, 叠秒 = 2, 涌 = (t: number) => 0.5 + 0.28 * Math.sin((圈 * t * 3) / 长) + 0.22 * Math.sin((圈 * t * 5) / 长 + 1.3);
  const 底 = 乘(滤(滤(沙声(长 + 叠秒, 11), '低', 420), '低', 700), (t) => 0.35 + 0.65 * 涌(t)), 沫 = 乘(滤(沙声(长 + 叠秒, 12), '带', (t) => 700 + 600 * 涌(t), 0.6), (t) => 0.12 * 涌(t) ** 3);
  return 定响(接环(滤(叠(底, 沫), '低', 1500), 叠秒), 0.13); // 压掉高处的沙沙声：听久了吵
};
/** 小水拍在石头上：一层很轻的底，加上高高低低的拍 */
const 岸水 = (): 串 => {
  const r = 签(21), 长 = 13, o = 接环(乘(滤(沙声(长 + 1.5, 22), '低', 520), () => 0.12), 1.5);
  for (let t = 0; t < 长; t += 0.35 + r() * 0.75) { // 拍一下：声音往上卷一点再散
    const 久 = 0.25 + r() * 0.4, 频 = 210 + r() * 300; 放(o, 收尾(乘(滤(沙声(久, 100 + Math.floor(t * 50)), '带', (s) => 频 * (1 + (s / 久) * 0.5), 1.4), (s) => Math.sin(Math.PI * Math.min(1, s / 久) ** 0.55) ** 2)), t, 0.3 + r() * 0.5);
    if (r() < 0.5) { const 滴 = 520 + r() * 700, 段 = new Float32Array(串长(0.07)); let 相 = 0; for (let i = 0; i < 段.length; i++) { const s = i / 段.length; 相 += (圈 * 滴 * (1 + s * 0.7)) / 率; 段[i] = Math.sin(相) * Math.sin(Math.PI * s) ** 2; } 放(o, 段, t + r() * 0.3, 0.05 + r() * 0.07); }
  }
  return 定响(滤(o, '低', 1300), 0.09);
};
const 风 = (): 串 => {
  const 长 = 18, 叠秒 = 2.5, 阵 = (t: number) => 0.5 + 0.3 * Math.sin((圈 * t * 2) / 长) + 0.2 * Math.sin((圈 * t * 5) / 长 + 2);
  return 定响(接环(叠(乘(滤(沙声(长 + 叠秒, 31), '带', (t) => 170 + 190 * 阵(t), 1.8), (t) => 0.3 + 0.7 * 阵(t)), 乘(滤(沙声(长 + 叠秒, 32), '低', 180), () => 0.5)), 叠秒), 0.09);
};
const 雨 = (): 串 => {
  const r = 签(41), 长 = 7, o = 接环(乘(滤(滤(沙声(长 + 1, 42), '高', 400), '低', 2600), () => 0.35), 1);
  for (let i = 0; i < 260; i++) 放(o, 收尾(敲(0.03, [[900 + r() * 2600, 1, 0.006]])), r() * 长, 0.12 + r() * 0.3); // 近处的大点子
  return 定响(o, 0.1);
};
const 火 = (): 串 => {
  const r = 签(51), 长 = 9, o = 接环(乘(滤(沙声(长 + 1, 52), '低', 260), (t) => 0.5 + 0.2 * Math.sin(t * 7.1) + 0.14 * Math.sin(t * 11.7)), 1);
  for (let i = 0; i < 70; i++) { const 久 = 0.006 + r() * 0.018; 放(o, 收尾(乘(滤(沙声(久, 500 + i), '带', 1300 + r() * 2600, 1.8), (t) => Math.exp(-t / (久 * 0.3))), 0.003), r() * 长, 0.25 + r() ** 3 * 1.4); } // 噼啪
  return 定响(o, 0.07);
};
export const 层声: Record<层名, () => 串> = { 浪, 岸水, 风, 雨, 火 };

// ── 脚步：每种地四个样，轮着来 ──
export const 脚样 = 4;
const 脚性: Record<脚感, { 闷: number; 闷量: number; 频: number; 尖: number; 久: number; 沙量: number }> = {
  石: { 闷: 150, 闷量: 1, 频: 850, 尖: 0.9, 久: 0.03, 沙量: 0.5 }, 土: { 闷: 95, 闷量: 1, 频: 450, 尖: 0.7, 久: 0.05, 沙量: 0.5 },
  沙: { 闷: 75, 闷量: 0.7, 频: 900, 尖: 0.5, 久: 0.08, 沙量: 0.5 }, 草: { 闷: 85, 闷量: 0.7, 频: 1100, 尖: 0.6, 久: 0.07, 沙量: 0.45 },
};
export function 脚步(地: 脚感, 样: number): 串 {
  const q = 脚性[地], r = 签(600 + 样 * 17 + 地.charCodeAt(0)), 软 = 地 === '沙' || 地 === '草';
  const 蹭 = 乘(滤(沙声(q.久 * 4, 700 + 样 * 13 + 地.charCodeAt(0)), '带', q.频 * (0.85 + r() * 0.3), q.尖), (t) => (软 ? Math.min(1, t / 0.03) : Math.min(1, t * 1200)) * Math.exp(-t / q.久) * q.沙量);
  return 收尾(定峰(叠(蹭, 敲(q.久 * 4, [[q.闷 * (0.9 + r() * 0.2), q.闷量, 0.035]])), 0.5));
}

// ── 一下一下的 ──
const 磨纸 = (秒: number, 子: number, 频: number): 串 => { const r = 签(子), 折 = Array.from({ length: 7 }, () => [r() * 秒 * 0.8, 0.02 + r() * 0.05, 0.4 + r() * 0.6]); return 乘(滤(滤(沙声(秒, 子 + 1), '带', 频, 0.6), '高', 700), (t) => Math.sin(Math.PI * Math.min(1, t / 秒)) * (0.25 + 折.reduce((s, [a, 宽, 量]) => s + 量 * Math.exp(-(((t - a) / 宽) ** 2)), 0))); };
const 落银 = (下: number, 子: number): 串 => { const r = 签(子), o = new Float32Array(串长(0.32 + 下 * 0.075)); for (let i = 0; i < 下; i++) { const f = 2300 + r() * 700; 放(o, 敲(0.3, [[f, 1, 0.055], [f * 1.51, 0.6, 0.04], [f * 2.27, 0.35, 0.025]]), i * (0.055 + r() * 0.035), 0.55 + r() * 0.45); } return o; };
const 做响 = {
  点: () => 敲(0.09, [[620, 1, 0.014], [1380, 0.5, 0.008], [240, 0.6, 0.02]]),
  闷: () => 敲(0.22, [[150, 1, 0.05], [233, 0.4, 0.03]]),
  展图: () => 磨纸(0.55, 811, 2600),
  收图: () => 磨纸(0.34, 821, 1900),
  旗: () => 叠(敲(0.2, [[310, 1, 0.03], [520, 0.5, 0.018]]), 乘(滤(沙声(0.42, 831), '带', 900, 0.8), (t) => (t < 0.06 ? 0 : Math.max(0, Math.sin((t - 0.06) * 46)) * Math.exp(-(t - 0.06) / 0.12) * 0.9))),
  买: () => 落银(2, 841),
  卖: () => 落银(5, 851),
  门: () => { const o = 叠(敲(0.5, [[92, 1, 0.09], [171, 0.5, 0.05]]), 乘(滤(沙声(0.3, 861), '低', 700), (t) => Math.exp(-t / 0.035) * 0.8)), 出 = new Float32Array(串长(0.62)); 放(出, 敲(0.06, [[1150, 1, 0.008], [1900, 0.5, 0.005]]), 0, 0.35); 放(出, o, 0.1, 1); return 出; }, // 先拨门闩，再推门
  信: () => { const o = new Float32Array(串长(1.1)); 放(o, 敲(0.9, [[587, 1, 0.22], [1174, 0.3, 0.12], [1762, 0.12, 0.06]]), 0, 0.8); 放(o, 敲(0.9, [[880, 1, 0.25], [1760, 0.25, 0.12]]), 0.13, 0.7); return o; },
  更: () => { const o = new Float32Array(串长(1.9)); for (const [t, 量] of [[0, 1], [0.62, 0.8]]) 放(o, 叠(敲(1.1, [[78, 1, 0.24], [131, 0.45, 0.12]]), 乘(滤(沙声(0.12, 871), '低', 500), (s) => Math.exp(-s / 0.02) * 0.5)), t, 量); return o; }, // 更鼓两下
  季: () => 敲(3.6, [[146, 1, 1.1], [219.6, 0.5, 0.8], [351, 0.35, 0.55], [488, 0.22, 0.35], [733, 0.1, 0.2]]), // 远处一声钟
  点火: () => 乘(滤(沙声(0.7, 881), '带', (t) => 300 + 1500 * Math.min(1, t / 0.18), 0.6), (t) => Math.min(1, t / 0.07) * Math.exp(-t / 0.2)),
};
export type 响名 = keyof typeof 做响;
export const 响们 = Object.keys(做响) as 响名[];
export const 响声 = (名: 响名): 串 => 收尾(定峰(做响[名](), 0.6), 0.03);
