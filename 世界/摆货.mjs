// 每座城的铺子该摆哪些货：本地出的、本地做的，加上从这里运出去或运进来最赚的。node 世界/摆货.mjs [城]
// 游戏里 城.ts 的“铺”照这个来；货按行当归到铺子（分法在 游戏/src/命运/行当.ts），一家最多七样，一城最多十八样，太多了玩家看不过来。
import 本体 from './经济本体.mjs';
import { 量 } from './量平.mjs';
import { 活货 } from './经济.mjs';
const { 单, 价, 在 } = await 量(本体, { 趟: false }), 只 = process.argv[2];
for (const 地 of Object.keys(本体.地)) {
  if (只 && 只 !== 地) continue;
  const 自 = new Set([...Object.keys(本体.地[地].出产), ...本体.地[地].掌握.map((技) => 本体.技术[技].做)]), 分 = {};
  for (const q of 单) if (q.甲 === 地 || q.乙 === 地) for (const k of q.货) if (k.每季 > 0) 分[k.物] = Math.max(分[k.物] ?? 0, k.每季 * (q.甲 === 地 ? 1.2 : 1));
  const 外 = Object.entries(分).filter(([物]) => !自.has(物) && 物 !== '海船').sort((a, b) => b[1] - a[1]).map(([物]) => 物);
  const 己 = [...自].filter((物) => 物 !== '海船' && 物 !== '煤');
  const 写 = (物) => `${物}${价(地, 物).toFixed(0)}${在(地, 物) < 0.6 ? '缺' : ''}`;
  console.log(`${地}（${己.length}＋${Math.max(0, 18 - 己.length)}）本地：${己.map(写).join(' ')} ｜ 外来：${外.slice(0, Math.max(6, 17 - 己.length)).map(写).join(' ')}`);
}
