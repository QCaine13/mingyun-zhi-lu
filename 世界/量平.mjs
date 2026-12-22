// 量平：乱世里跑几局，看行情平不平衡。node 世界/量平.mjs [--细]
// 标准写在 板块.md 的“平衡”一节：每条能走的海路，最赚的货每季利润在一个带子里；每座城常年有两样以上能卖出去赚钱的货；反复跑一条线会越跑越薄，但不会跑死。
import 本体 from './经济本体.mjs';
import { 起始, 过一季, 活货, 标价 } from './经济.mjs';
export function 量(o, { 种子 = [77, 154, 231, 308], 季 = 60, 趟 = true } = {}) {
  const 货 = 活货(o).filter((物) => !o.物[物].不远运), 地名 = Object.keys(o.地), 底 = 起始(o), 开 = (种) => ({ ...structuredClone(底), 种子: 种 });
  const 和 = {}, 有 = {}; let 次 = 0;
  for (const 种 of 种子) { const 世 = 开(种); for (let i = 0; i < 季; i++) { 过一季(o, 世); 次++; for (const 地 of 地名) for (const 物 of 货) { const 键 = 地 + 物; 和[键] = (和[键] ?? 0) + 标价(o, 世.价[地][物]); 有[键] = (有[键] ?? 0) + (世.存货[地][物] >= 1); } } }
  const 价 = (地, 物) => 和[地 + 物] / 次, 在 = (地, 物) => 有[地 + 物] / 次;
  const 海 = Object.entries(o.路).filter(([, 路]) => 路.走 === '海' && !路.不搭客);
  const 单 = []; // 每条路每个方向，按每季利润排好的货
  for (const [路, { 连着, 几季 }] of 海) for (const [甲, 乙] of [连着, [...连着].reverse()]) 单.push({ 路, 甲, 乙, 几季, 货: 货.filter((物) => 在(甲, 物) > 0.6).map((物) => ({ 物, 本: 价(甲, 物), 卖: 价(乙, 物), 每季: (价(乙, 物) - 价(甲, 物)) / 几季 })).sort((a, b) => b.每季 - a.每季) });
  const 路赚 = 海.map(([路]) => { const [a, b] = 单.filter((q) => q.路 === 路); return { 路, 每季: ((a.货[0]?.每季 ?? 0) + (b.货[0]?.每季 ?? 0)) / 2 }; }).sort((a, b) => b.每季 - a.每季);
  const 出口 = Object.fromEntries(地名.map((地) => [地, [...new Set(单.filter((q) => q.甲 === 地).flatMap((q) => q.货.filter((k) => k.每季 * q.几季 > Math.max(2, k.本 * 0.25)).map((k) => k.物)))]]));
  const 进口 = Object.fromEntries(地名.map((地) => [地, [...new Set(单.filter((q) => q.乙 === 地).flatMap((q) => q.货.filter((k) => k.每季 * q.几季 > Math.max(2, k.本 * 0.25)).map((k) => k.物)))]]));
  // 一个人守着一条线来回跑，六格舱：照上回在那头看到的价挑货，每样最多两箱；头三趟和第八到十趟比
  const 磨 = !趟 ? [] : (() => {
    const 平 = structuredClone(o); for (const 事 of Object.values(平.事)) 事.几率 = 0;
    return 海.map(([路, { 连着: [甲, 乙], 几季 }]) => {
      const 世 = 开(5), 记 = { [乙]: { ...世.价[乙] } }, 赚 = [], 带 = {};
      const 走 = (从, 到) => {
        记[从] = { ...世.价[从] };
        const 挑 = 货.filter((物) => 世.存货[从][物] >= 1).map((物) => [标价(o, 记[到][物]) - 标价(o, 世.价[从][物]), 物]).filter(([差]) => 差 > 0).sort((a, b) => b[0] - a[0]), 舱 = [];
        for (const [, 物] of 挑) for (let k = 0; k < 2 && 舱.length < 6 && 世.存货[从][物] >= 1; k++) { 舱.push([物, 标价(o, 世.价[从][物])]); 世.存货[从][物]--; 带[物] = (带[物] ?? 0) + 1; }
        for (let i = 0; i < 几季; i++) 过一季(平, 世);
        let 得 = 0; for (const [物, 本] of 舱) { 得 += 标价(o, 世.价[到][物]) - 本; 世.存货[到][物]++; } return 得;
      };
      for (let i = 0; i < 10; i++) 赚.push((走(甲, 乙) + 走(乙, 甲)) / (2 * 几季));
      const 均 = (a) => a.reduce((x, y) => x + y, 0) / a.length, 头 = 均(赚.slice(0, 3)), 尾 = 均(赚.slice(-3));
      return { 路, 头, 尾, 比: 尾 / Math.max(1, 头), 带: Object.entries(带).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([物]) => 物) };
    });
  })();
  return { 价, 在, 单, 路赚, 出口, 进口, 磨 };
}
if (process.argv[1]?.endsWith('量平.mjs')) {
  const { 单, 路赚, 出口, 进口, 磨 } = 量(本体), 细 = process.argv.includes('--细');
  console.log('每条海路最赚的货，每季每箱（两），来回平均：\n ' + 路赚.map((q) => `${q.路} ${q.每季.toFixed(1)}`).join('  '));
  console.log(`最高是最低的 ${(路赚[0].每季 / 路赚.at(-1).每季).toFixed(2)} 倍`);
  console.log('守着一条线来回跑，满舱六箱每季赚（头三趟→第八到十趟）：\n ' + 磨.map((q) => `${q.路} ${q.头.toFixed(0)}→${q.尾.toFixed(0)}`).join('  '));
  const 头们 = 磨.map((q) => q.头).sort((a, b) => a - b), 尾们 = 磨.map((q) => q.尾).sort((a, b) => a - b), 说 = (a) => `最低 ${a[0].toFixed(0)} 中位 ${a[a.length >> 1].toFixed(0)} 最高 ${a.at(-1).toFixed(0)}`; console.log(`头：${说(头们)}；尾：${说(尾们)}；最薄剩 ${Math.min(...磨.map((q) => q.比)).toFixed(2)}`);
  for (const 地 of Object.keys(出口)) console.log(`${地} 出 ${出口[地].length}: ${出口[地].slice(0, 9).join(' ')} ｜ 进 ${进口[地].length}`);
  if (细) for (const q of 单) console.log(`${q.甲}→${q.乙} ${q.几季}季 ` + q.货.slice(0, 7).map((k) => `${k.物} ${k.本.toFixed(0)}→${k.卖.toFixed(0)}(${k.每季.toFixed(0)})`).join('  '));
}
