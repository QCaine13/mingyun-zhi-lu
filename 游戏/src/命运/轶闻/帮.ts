// 写故事常用的几样：走到哪一步了、过了几季、东西从谁手里到了谁手里。（纯 Node 可导入）
import 物件本体 from '../../../../世界/物件本体.mjs';
import type { 室玩家, 推演境, 话题项, 表情型 } from '../室内/类型.ts';
import { 有件, 得件, 交出 } from '../身上.ts';
import { 岛们, 名沉船 } from '../海图/见闻.ts';
import type { 手 } from './轶闻.ts';

export const 步在 = (我: 室玩家, id: string): string | undefined => 我.事迹?.[id]?.步;
/** 走到这一步以后，过了几季 */
export const 过了 = (我: 室玩家, id: string, 季: number): number => 季 - (我.事迹?.[id]?.季 ?? 季);
export const 记步 = (手: 手, id: string, 步: string): void => { (手.我.事迹 ??= {})[id] = { 步, 季: 手.季 }; };
export const 处在 = (境: 推演境): string => `${境.城}/${境.楼.id}`;
/** 点下去要做一件事 */
export const 问 = (id: string, 做: string, 题: string, 标: string, 签?: string): 话题项 => ({ id: `${id}-${做}`, 题, 标, 答: '', 办: `${id}/${做}`, ...(签 ? { 签 } : {}) });
/** 只是听一句 */
export const 说 = (id: string, 名: string, 题: string, 标: string, 答: string, 表情: 表情型 = '谈'): 话题项 => ({ id: `${id}-${名}`, 题, 标, 答, 表情 });

/** 岛上有画像的那位来答这几句 */
export const 他来答 = (们: 话题项[]): 话题项[] => 们.map((t) => ({ ...t, 露面: true }));

// ── 托付的东西：揣得下的在身上，大件占一格船舱 ──
const 占舱 = (物: string): boolean => { const 件 = 物件本体[物]; return 件?.类 === '托付' && !!件.占舱; };
export const 拿着 = (我: 室玩家, 物: string): boolean => (占舱(物) ? 我.舱.some((q) => q.物 === 物) : 有件(我, 物));
export const 装得下 = (手: 手, 物: string): boolean => !占舱(物) || 手.我.舱.length < 手.仓位;
/** id：哪一桩故事的。装不下、已经有了都返回 false，什么也不改 */
export function 收下(手: 手, 物: string, id: string): boolean {
  if (!占舱(物)) return 得件(手.我, 物);
  if (手.我.舱.length >= 手.仓位) return false; 手.我.舱.push({ 物, 本: 0, 托: id }); return true;
}
export function 交给(手: 手, 物: string): boolean {
  if (!占舱(物)) return 交出(手.我, 物);
  const i = 手.我.舱.findIndex((q) => q.物 === 物); if (i >= 0) 手.我.舱.splice(i, 1); return i >= 0;
}
/** 得一箱货。舱满了返回 false */
export function 得货(手: 手, 物: string): boolean { if (手.我.舱.length >= 手.仓位) return false; 手.我.舱.push({ 物, 本: 0 }); return true; }
/** 在你的海图上点一点：岛:哪座、沉:哪条。见过的不动 */
export function 点上海图(我: 室玩家, 们: readonly string[]): void {
  const 见 = (我.见 ??= {}); for (const id of 们) { const 处 = (id.startsWith('岛:') ? 岛们 : 名沉船)[id.slice(2)]?.处; if (处 && !(id in 见)) 见[`听:${id}`] ??= [...处]; }
}
/** 照季节轮着来：同一座城，一季换一样 */
export const 点得中 = (季: number, 城: string, 几: number): number => { let h = 0; for (const c of 城) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h + 季) % 几; };
