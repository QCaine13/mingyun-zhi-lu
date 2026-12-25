// 存档分两份。
// 大的一份：世界和人都在里面，写一遍要几十毫秒，画面会顿一下，所以只在港里写。
// 小的一份：海上只记人和船。世界还是出港时那一份，读回来照样再过几季就到了（掷骰子的种子在世界里，过出来是一样的）。

import { 打包, 拆包, 展价, type 名册 } from '../../../世界/打包.mjs';

export interface 仓库 { getItem(键: string): string | null; setItem(键: string, 值: string): void; removeItem(键: string): void }
type 有季 = { 季: number; 种子: number };

/** 小数留五位有效数字，存档小一半；整数（种子、季）一位也不能动 */
export const 短 = (_: string, v: unknown): unknown => typeof v === 'number' && !Number.isInteger(v) ? +v.toPrecision(5) : v;

/** 从前的存档里，每条行情的价目表单独压成一段；现在整个世界一起压（见 世界/打包.mjs） */
function* 行情们(世: unknown): Generator<{ 价: Record<string, number> | string }> {
  const { 信, 听闻 } = 世 as { 信?: { 闻?: Record<string, { 价: string }> }[]; 听闻?: Record<string, Record<string, { 价: string }>> };
  for (const 封 of 信 ?? []) yield* Object.values(封.闻 ?? {});
  for (const 听 of Object.values(听闻 ?? {})) yield* Object.values(听);
}

export class 档案<世型 extends 有季, 我型> {
  /** 大的那份里，世界走到哪儿了。小的那份要对得上它才作数 */
  private 底: 有季 | null = null;
  private 处: string; private 仓: 仓库;
  constructor(处: string, 仓: 仓库) { this.处 = 处; this.仓 = 仓; }

  /** 改文：旧存档里的老地名换成新的 */
  读(改文: (文: string) => string = (文) => 文): { 世: 世型; 我: 我型 } | null {
    const { 册, 货序, 紧, ...大 } = (JSON.parse(改文(this.仓.getItem(this.处) ?? 'null')) ?? {}) as { 世: 世型; 我: 我型; 册?: 名册; 货序?: string[][]; 紧?: 1 }; if (!大.世) return null;
    if (册) 拆包(大.世, 册);
    else for (const 闻 of 行情们(大.世)) if (typeof 闻.价 === 'string') 闻.价 = 展价(闻.价, 货序!, 0, !紧)[0];
    this.底 = { 季: 大.世.季, 种子: 大.世.种子 };
    try {
      const 小 = JSON.parse(this.仓.getItem(`${this.处}-海`) ?? 'null') as { 底: 有季; 我: 我型 } | null;
      if (小?.我 && 小.底.季 === 大.世.季 && 小.底.种子 === 大.世.种子) 大.我 = 小.我;
    } catch { /* 小的那份坏了，就从出港的时候接着来 */ }
    return 大;
  }
  /** 在港里：全写下来。写不下会抛错，那时原来的两份都还在 */
  全存(世: 世型, 我: 我型): void {
    const { 世: 包, 册 } = 打包(世);
    this.仓.setItem(this.处, JSON.stringify({ 世: 包, 我, 册 }, 短)); this.底 = { 季: 世.季, 种子: 世.种子 }; this.仓.removeItem(`${this.处}-海`);
  }
  /** 在海上：只写人和船 */
  轻存(我: 我型): void { if (this.底) this.仓.setItem(`${this.处}-海`, JSON.stringify({ 底: this.底, 我 }, 短)); }
}
