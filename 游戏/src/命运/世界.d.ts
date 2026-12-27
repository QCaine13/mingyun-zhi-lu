// ../世界 里的经济是纯 JS；这里只写界面用得到的那几样。
declare module '*/经济本体.mjs' {
  const 本体: 本体型;
  export default 本体;
}
declare module '*/经济.mjs' {
  export function 起始(本体: 本体型, 种子?: number): 世型;
  /** 旧存档缺了后来添的货：补上，已有的不动 */
  export function 补齐(本体: 本体型, 世: 世型): 世型;
  export function 过一季(本体: 本体型, 世: 世型): 世型;
  /** 过一季，分几十小步；走完之前世界是半截的 */
  export function 分步过一季(本体: 本体型, 世: 世型): Generator<undefined, 世型>;
  export function 标价(本体: 本体型, 价: number): number;
  export function 年份(本体: 本体型, 世: 世型): number;
  export function 活货(本体: 本体型): string[];
}
declare module '*/打包.mjs' {
  /** 压短的世界里，字对应的名字 */
  export interface 名册 { 货序: string[][]; 名: string[]; 表?: string[] }
  export function 打包<世>(世: 世, 怎么压?: { 合并?: boolean }): { 世: unknown; 册: 名册 };
  export function 拆包<世>(世: 世, 册: 名册): 世;
  export function 展价(文: string, 货序: string[][], 起?: number, 疏?: boolean): [Record<string, number>, number];
}
interface 本体型 {
  开始年: number;
  天气: Record<string, { 范围: [number, number, number, number]; 月: number[]; 常见: number }>;
  地: Record<string, { 板块: string; 位置: [number, number]; 人口: number; 学识: number; 增长: number; 出产: Record<string, number>; 掌握: string[]; 有?: string[] }>;
  技术: Record<string, { 做: string; 用: Record<string, number>; 顶几人: number; 难学: number; 要先会?: string[]; 要有?: string[] }>;
  物: Record<string, { 类?: string; 级?: string; 不远运?: boolean; 缺不得?: boolean; 出自?: string; 出自谁手?: string; 渴望?: { 谁: string; 缘由: string }; 引发?: string; 伤痛?: string }>;
  路: Record<string, { 连着: string[]; 走: string; 几季: number; 运力?: number; 不搭客?: boolean }>;
  事: Record<string, { 落在: string; 减产?: Record<string, number>; 减口?: number; 毁存货?: number; 阻断?: number; 几季?: number }>;
}
interface 世型 {
  季: number;
  种子: number;
  人口: Record<string, number>;
  掌握: Record<string, string[]>;
  价: Record<string, Record<string, number>>;
  常价: Record<string, Record<string, number>>;
  存货: Record<string, Record<string, number>>;
  听闻: Record<string, Record<string, { 价: Record<string, number>; 季: number }>>;
  /** 比平常年景富几成，平常是 1 */
  兴旺: Record<string, number>;
  事: { 类: string; 处: string; 余: number }[];
}
/** 一件一件的东西，规矩见 世界/道具.md */
declare module '*/物件本体.mjs' {
  interface 有来历 { 话: string; 出自: string; 出自谁手: string; 引发?: string; 伤痛?: string }
  /** 带在身上、挂在船长室里的 */
  export interface 随身型 extends 有来历 { 类: '兵器' | '护具' | '传奇'; 处: '手' | '身' | '怀'; 钉: number; 渴望: { 谁: string; 缘由: string }; /** 匠人打的兵器、护具才有下面这几栏 */ 作坊?: { 城: string; 楼: string }; 同行?: string; 工?: number; 隔?: number; 样?: string; 使?: string }
  /** 想要一件孤品的人家 */
  export interface 人家 { 城: string; 楼: string; 门: string; 传: string; 收: string; 值: number; 程: number }
  /** 占一格船舱的孤品：名匠做的，或者海里捞的 */
  export type 孤品型 = 有来历 & { 类: '孤品'; 同行: string; 渴望: 人家[] } & ({ 作坊: { 城: string; 楼: string }; 工: number; 隔: number; 样: string; 捞?: undefined } | { 捞: true; 作坊?: undefined });
  /** 替人带的。揣得下的进怀里、枕头底下，大件占一格船舱 */
  export type 托付型 = 有来历 & { 类: '托付'; 渴望: { 谁: string; 缘由: string }[] } & ({ 处: '怀'; 占舱?: undefined } | { 占舱: true; 处?: undefined });
  export type 物件型 = 随身型 | 托付型 | 孤品型;
  export const 传奇钉: number;
  export const 兵器位: number;
  export const 护具位: number;
  const 物件本体: Record<string, 物件型 | undefined>;
  export default 物件本体;
}
