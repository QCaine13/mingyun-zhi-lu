// 运行：node --test 世界/走势.test.mjs   许多局、每局八十年，看价格会不会失控
import test from 'node:test';
import assert from 'node:assert/strict';
import 本体 from './经济本体.mjs';
import { 起始, 过一季, 活货 } from './经济.mjs';
const 分位 = (a, p) => a.sort((x, y) => x - y)[Math.floor(a.length * p)];
function 走(o, 种子们) {
  const 底 = 起始(o), 每季 = [], 最高 = {}; let 低 = 999;
  for (const 种子 of 种子们) { const 世 = { ...structuredClone(底), 种子 }; for (let i = 0; i < 320; i++) { const 前 = structuredClone(世.价); 过一季(o, 世); for (const 地 in 世.价) for (const 物 of 活货(o)) { const 价 = 世.价[地][物]; 低 = Math.min(低, 价); 最高[o.物[物].级] = Math.max(最高[o.物[物].级] ?? 0, 价); 每季.push(Math.abs(Math.log(价 / 前[地][物]))); } } }
  return { 每季, 低, 最高 };
}
const 太平 = structuredClone(本体); for (const 事 of Object.values(太平.事)) 事.几率 = 0; for (const 技 of Object.values(太平.技术)) delete 技.兴起;
test('太平年月，价格只慢慢漂移', () => { const { 每季 } = 走(太平, [1, 2, 3, 4]); console.log('太平 中位', 分位(每季, .5).toFixed(4), '九成', 分位(每季, .9).toFixed(4), '最急', 分位(每季, .9999).toFixed(3)); assert.ok(分位(每季, .9) < 0.04); });
test('一百局乱世，价格会急但不失控', () => { const { 每季, 低, 最高 } = 走(本体, Array.from({ length: 100 }, (_, i) => i + 1)); console.log('乱世 九成', 分位(每季, .9).toFixed(4), '最急百分之一', 分位(每季, .99).toFixed(3), '低', 低.toFixed(2), '高', JSON.stringify(最高)); assert.ok(低 > 0.06, `${低}`); for (const [级, 顶] of Object.entries({ 原料: 30, 初加工: 39, 精加工: 80, 特产: 80 })) assert.ok(最高[级] < 顶, `${级} ${最高[级]}`); /* 算法封顶在 100，谁也不该碰到 */ assert.ok(分位(每季, .99) > 0.08); });
