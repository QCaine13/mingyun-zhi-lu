// 看各城的货架合不合实情：摆着却常年没货的（平均不到 0.6 箱），和存货够（平均 1 箱以上）却没摆的。
// 用法：node tools/zaocheng/huojia.mjs [城,城…]    括号里是平均价和平均存货
import 本体 from '../../../世界/经济本体.mjs';
import { 起始, 过一季, 标价, 活货 } from '../../../世界/经济.mjs';
import { 方案 } from '../../src/命运/城.ts';
const 只 = process.argv[2]?.split(','), 和 = {}, 货 = 活货(本体), 次 = 3 * 24, 运具 = new Set(Object.values(本体.运具).map((q) => q.用));
for (const 种 of [777, 12, 4001]) { const 世 = 起始(本体, 种); for (let i = 0; i < 24; i++) { 过一季(本体, 世); for (const c in 方案) for (const w of 货) { const q = (和[c + w] ??= { 价: 0, 存: 0 }); q.价 += 标价(本体, 世.价[c][w]) / 次; q.存 += 世.存货[c][w] / 次; } } }
const 写 = (c, w) => `${w}（${和[c + w].价.toFixed(0)}/${和[c + w].存.toFixed(1)}）`;
for (const [c, 定] of Object.entries(方案)) {
  if (只 && !只.includes(c)) continue;
  const 摆 = Object.values(定.铺).flat(), 空 = 摆.filter((w) => 和[c + w].存 < 0.6), 漏 = 货.filter((w) => !摆.includes(w) && !运具.has(w) && 和[c + w].存 >= 1);
  console.log(`${c}  摆 ${摆.length} 样\n  常缺：${空.map((w) => 写(c, w)).join(' ') || '无'}\n  漏摆：${漏.map((w) => 写(c, w)).join(' ') || '无'}`);
}
