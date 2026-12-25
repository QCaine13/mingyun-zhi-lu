// 每一类怎么拍：图多大、一个模型单位几个像素。海图那边按同样的数取格子。
import { 拍, type 图 } from './diao.ts';
import { 云模 } from './yun.ts';
import { 兽模, 兽势 } from './shou.ts';
import { 树模 } from './shu.ts';
import { 添水, 物序, 物模, 鸟模 } from './hai.ts';
import { 兽种, 树种 } from '../../src/命运/海图/气候.ts';
import { 兽图, 树图, 物图, 鸟图, 云图, 云样 } from '../../src/命运/海图/图集.ts';

export const 名单: Record<string, readonly string[]> = { 兽: 兽种, 树: 树种, 物: 物序, 鸟: ['鸥', '鹤'], 云: Array.from({ length: 云样 }, (_, i) => String(i)) };
export const 拍兽 = (名: string, 帧: number): 图 => 拍(兽模[名](兽势[帧]), { 宽: 兽图.宽, 高: 兽图.高, 密: 兽图.密 * (名 === '长颈鹿' ? 0.88 : 1), 底: 兽图.底 });
export const 拍树 = (名: string, 样: number): 图 => 拍(树模[名](样 * 7 + 2), { 宽: 树图.宽, 高: 树图.高, 密: 树图.密, 底: 树图.底, 俯: 20, 侧: 0 });
export const 拍物 = (名: string, 帧: number): 图 => { const q = 物模[名], g = 拍(q.模(帧), { 宽: 物图.宽, 高: 物图.高, 密: 物图.密, 底: 物图.底, 俯: 24, 侧: 14, 水: q.水 ? 0 : undefined }); 添水(名, 帧, g, 物图.密, 物图.底); return g; };
export const 拍鸟 = (名: string, 帧: number): 图 => 拍(鸟模[名](帧 / 鸟图.帧), { 宽: 鸟图.宽, 高: 鸟图.高, 密: 鸟图.密, 底: 鸟图.高 / 2, 俯: 30, 侧: 24 });
export const 拍云 = (名: string): 图 => 拍(云模(+名), { 宽: 云图.宽, 高: 云图.高, 密: 云图.密, 底: 云图.底, 俯: 14, 侧: 0, 云: true, 细: 2, 光: [-0.45, 0.85, 0.4] });
