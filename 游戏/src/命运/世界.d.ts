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
  export function 标价(本体: 本体型, 价: number): number;
  export function 年份(本体: 本体型, 世: 世型): number;
  export function 活货(本体: 本体型): string[];
}
interface 本体型 {
  天气: Record<string, { 范围: [number, number, number, number]; 月: number[]; 常见: number }>;
  物: Record<string, { 级?: string; 不远运?: boolean }>;
  路: Record<string, { 连着: string[]; 走: string; 几季: number; 不搭客?: boolean }>;
  事: Record<string, { 落在: string; 减产?: Record<string, number>; 减口?: number; 毁存货?: number; 阻断?: number }>;
}
interface 世型 {
  季: number;
  价: Record<string, Record<string, number>>;
  常价: Record<string, Record<string, number>>;
  存货: Record<string, Record<string, number>>;
  听闻: Record<string, Record<string, { 价: Record<string, number>; 季: number }>>;
  事: { 类: string; 处: string; 余: number }[];
}
