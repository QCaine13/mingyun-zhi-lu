// 轶闻：跨着几座城的小故事。每桩一个文件，说清楚谁在哪扇门里、能问什么、做了什么决定（纯 Node 可导入）
import type { 推演境, 室内人物, 话题项, 室世态, 室玩家, 表情型 } from '../室内/类型.ts';
import { 死活信 } from './死活信.ts';
import { 孤品 } from './孤品.ts';
import { 兵器铺 } from './兵器铺.ts';

export interface 手 { 我: 室玩家; 世: 室世态; 季: number; 仓位: number }
export interface 答复 { 答: string; 表情?: 表情型 }
/** 故事里用得上的本事，由 人物.ts 递进来 */
export interface 帮手 { /** 这一带最赚的几条路，现成的一句话 */ 肥路: (境: 推演境) => string }

export interface 轶闻型 {
  id: string;
  /** 这间屋里原来的主人，多出哪几句可问的 */
  添话: (境: 推演境, 帮: 帮手) => 话题项[];
  /** 这间屋里多出来的人 */
  客: (境: 推演境, 帮: 帮手) => 室内人物[];
  /** 话题上写了「办」的，点下去做什么 */
  办: Record<string, (手: 手) => 答复>;
}

export const 轶闻们: readonly 轶闻型[] = [死活信, 孤品, 兵器铺];

/** 键写作「故事/做什么」。认不出来的返回 null，什么也不改 */
export function 办事(键: string, 手: 手): 答复 | null {
  const [id, 做] = 键.split('/');
  return 轶闻们.find((q) => q.id === id)?.办[做 ?? '']?.(手) ?? null;
}
