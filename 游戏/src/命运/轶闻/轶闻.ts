// 轶闻：跨着几座城的小故事。每桩一个文件，说清楚谁在哪扇门里、能问什么、做了什么决定（纯 Node 可导入）
import type { 推演境, 室内人物, 话题项, 室世态, 室玩家, 表情型, 露面型 } from '../室内/类型.ts';
import { 死活信 } from './死活信.ts';
import { 孤品 } from './孤品.ts';
import { 兵器铺 } from './兵器铺.ts';
import { 托付们 } from './托付.ts';
import { 身世 } from './身世.ts';
import { 浪平, 塔明沙里, 星盘, 抄书 } from './传奇.ts';
import { 太平洋 } from './太平洋.ts';
import { 传闻 } from './传闻.ts';

export interface 手 { 我: 室玩家; 世: 室世态; 季: number; 仓位: number }
export interface 答复 { 答: string; 表情?: 表情型; /** 到手的那样东西，画出来给人看 */ 得?: string; /** 在岛上一住就是几季 */ 住?: number }
/** 站在哪座岛上。海上的日子走在世界前头，所以季另外给 */
export interface 岛境 { 岛: string; 季: number; 我: 室玩家; 世: 室世态 }
export interface 岛事 { /** 看见什么 */ 景?: string; 话题: 话题项[]; /** 岛上有画像的那位，这会儿就在你面前 */ 露面?: 露面型 }
/** 故事里用得上的本事，由 人物.ts 递进来 */
export interface 帮手 { /** 这一带最赚的几条路，现成的一句话 */ 肥路: (境: 推演境) => string }

export interface 轶闻型 {
  id: string;
  /** 这间屋里原来的主人，多出哪几句可问的 */
  添话: (境: 推演境, 帮: 帮手) => 话题项[];
  /** 这间屋里多出来的人 */
  客: (境: 推演境, 帮: 帮手) => 室内人物[];
  /** 话题上写了「办」的，点下去做什么。东西和银子只在这里动 */
  办: Record<string, (手: 手) => 答复>;
  /** 别处也会登场的重要人物（人物.ts 里的 id），跟他多说几句 */
  插话?: (境: 推演境, 帮: 帮手) => { 谁: string; 话题: 话题项[] } | null;
  /** 一进门，人家先开了口：换掉平常那句招呼。谁不写就是屋里的主人 */
  开口?: (境: 推演境) => { 谁?: string; 句: string } | null;
  /** 这家不跟你做买卖了 */
  闭门?: (境: 推演境) => boolean;
  /** 靠上一座岛，看见什么、能做什么 */
  岛?: (境: 岛境) => 岛事 | null;
  /** 在海上过了一季：船上出了事，要你拿主意 */
  路上?: (手: 手) => { 句: string; 选: { 字: string; 办: string }[] } | null;
  /** 潜到这条沉船里（沉:…），先碰见的不是货 */
  水下?: (沉船: string, 手: 手) => 答复 | null;
}

export const 轶闻们: readonly 轶闻型[] = [死活信, ...托付们, 身世, 浪平, 塔明沙里, 星盘, 太平洋, 抄书, 传闻, 孤品, 兵器铺];

/** 键写作「故事/做什么」。认不出来的返回 null，什么也不改 */
export function 办事(键: string, 手: 手): 答复 | null {
  const [id, 做] = 键.split('/');
  return 轶闻们.find((q) => q.id === id)?.办[做 ?? '']?.(手) ?? null;
}

export const 岛上事 = (境: 岛境): 岛事[] => 轶闻们.flatMap((q) => q.岛?.(境) ?? []);
export const 路上事 = (手: 手): { 句: string; 选: { 字: string; 办: string }[] } | null => { for (const q of 轶闻们) { const 出 = q.路上?.(手); if (出) return 出; } return null; };
export const 水下事 = (沉船: string, 手: 手): 答复 | null => { for (const q of 轶闻们) { const 出 = q.水下?.(沉船, 手); if (出) return 出; } return null; };
