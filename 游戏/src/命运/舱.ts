// 船舱里的一格：是按行市卖的一箱货，还是没有价牌的一件（替人带的、孤品）。
import 本体 from '../../../世界/经济本体.mjs';

/** 只有货才有价、才卖得掉、才会叫浪卷走。替人带的和孤品都捆在铺位底下 */
/** 有类别的才上市：白银、番薯这些只在故事里说起，不当货 */
export const 是货 = (物: string): boolean => !!本体.物[物]?.类;

// ── 龙涎香的味道：同舱走一程，茶和绸缎就染上了 ──
const 怕味 = ['茶', '绸缎'];
/** 照行市该卖多少，串了味的打折 */
export const 件价 = (件: { 味?: true }, 价: number): number => (件.味 ? Math.max(1, Math.round(价 * 0.7)) : 价);
/** 返回这回染上的是哪几样 */
export function 串味(舱: { 物: string; 味?: true }[]): string[] {
  if (!舱.some((q) => q.物 === '龙涎香')) return [];
  const 染 = 舱.filter((q) => 怕味.includes(q.物) && !q.味); for (const q of 染) q.味 = true;
  return [...new Set(染.map((q) => q.物))];
}

/** 一个大浪卷走一箱，掷 0–1。只卷货：替人带的和孤品卷不走。没有货就什么也不丢 */
export function 浪卷<T extends { 物: string }>(舱: T[], 掷: number): T | null {
  const 货 = 舱.filter((q) => 是货(q.物)), 件 = 货[Math.floor(掷 * 货.length)] ?? null;
  if (件) 舱.splice(舱.indexOf(件), 1);
  return 件;
}

/** 非扔一箱不可时扔哪箱：眼下最不值钱的那箱货 */
export const 最贱 = <T extends { 物: string; 味?: true }>(舱: T[], 价: (物: string) => number): T | null =>
  舱.filter((q) => 是货(q.物)).sort((a, b) => 件价(a, 价(a.物)) - 件价(b, 价(b.物)))[0] ?? null;
