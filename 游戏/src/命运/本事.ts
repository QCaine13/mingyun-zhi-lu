// 传奇各有一样本事：多一样能做的事，不是数字变大。带在身上才管用，挂在墙上就只是挂着。
// 只有石子海图不一样：学会了就是你的，岛都已经写到海图上了。
// 海上、岛上、屋里、单挑各处都来这里问，不要自己去比名字。（纯 Node 可导入）
import { hash2 } from '../sea/coords.ts';
import { 带着, type 带着的 } from './身上.ts';

/** 风暴夜里桅尖亮起蓝火，照得见扑过来的大浪 */
export const 有蓝火 = (我: 带着的): boolean => 带着(我, '香灰袋');
/** 浪卷不走船上的货 */
export const 压得住浪 = (我: 带着的): boolean => 带着(我, '浪平');
/** 风暴里船不偏航 */
export const 不偏航 = (我: 带着的): boolean => 带着(我, '星盘');
/** 拦路的船认得这支铳，不拦你 */
export const 有人认得 = (我: 带着的): boolean => 带着(我, '寒鸦');
/** 海图上看得见沉船的影子 */
export const 看得见影子 = (我: 带着的): boolean => 带着(我, '偏针秘记');
/** 下水打捞不会空手上来 */
export const 不空手 = (我: 带着的): boolean => 带着(我, '济州老珠');
/** 认得披风的人会先开口 */
export const 披着红披风 = (我: 带着的): boolean => 带着(我, '红披风');
/** 生父的旧友见了合上的银币，才肯说真话 */
export const 银币合上了 = (我: 带着的): boolean => 带着(我, '锯齿银币');
/** 读书人肯跟你说真行情 */
export const 读书人信得过 = (我: 带着的): boolean => 带着(我, '手抄本');

/** 太平洋上住着人的几座岛 */
export const 太平洋岛 = ['guam', 'tahiti', 'hawaii', 'rapanui'] as const;
/** 披着羽毛斗篷，这几座岛拿你当客人。斗篷还给了夏威夷的首领，那座岛往后仍旧认得你 */
export const 是客人 = (我: 带着的 & { 事迹?: Record<string, { 步: string; 季: number }> }, 岛: string): boolean =>
  (太平洋岛 as readonly string[]).includes(岛) && (带着(我, '羽毛斗篷') || (岛 === 'hawaii' && 我.事迹?.斗篷?.步 === '还了'));

/** 沉船、货箱里本来是空的，握着济州老珠的人还能再潜深一点。同一条船捞几回都一样 */
export function 多潜一会儿(id: string): { 话: string; 有: number } {
  let h = 0; for (const c of id) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
  return { 话: '看着是空的。你握着珠子，多憋了一口气，往下又摸了一臂深，沙里埋着一把银币。', 有: 8 + Math.floor(hash2(h, 3, 911) * 14) };
}
