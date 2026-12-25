// 运行：node --test 世界/走势.test.mjs   许多局、每局八十年，看价格会不会失控
import test from 'node:test';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import 本体 from './经济本体.mjs';
import { 起始, 过一季, 活货 } from './经济.mjs';
const 分位 = (a, p) => (a.排过 ? a : Object.assign(a.sort((x, y) => x - y), { 排过: true }))[Math.floor(a.length * p)];
function 走(o, 种子们) {
  const 底 = 起始(o), 每季 = [], 最高 = {}; let 低 = 999;
  for (const 种子 of 种子们) { const 世 = { ...structuredClone(底), 种子 }; for (let i = 0; i < 320; i++) { const 前 = structuredClone(世.价); 过一季(o, 世); for (const 地 in 世.价) for (const 物 of 活货(o)) { const 价 = 世.价[地][物]; 低 = Math.min(低, 价); const 类 = 物 === '金砂' ? 物 : o.物[物].级; 最高[类] = Math.max(最高[类] ?? 0, 价); 每季.push(Math.abs(Math.log(价 / 前[地][物]))); } } }
  return { 每季: Float64Array.from(每季), 低, 最高 };
}
const 太平 = structuredClone(本体); for (const 事 of Object.values(太平.事)) 事.几率 = 0; for (const 技 of Object.values(太平.技术)) delete 技.兴起;
// 一百局拆给几个线程一起跑，种子一个不少
const 分头走 = async (太平年, 种子们, 份 = Math.min(12, Math.max(4, availableParallelism() - 4))) => {
  const 果 = await Promise.all(Array.from({ length: 份 }, (_, i) => new Promise((成, 败) => new Worker(fileURLToPath(import.meta.url), { workerData: { 太平年, 种子们: 种子们.filter((_, k) => k % 份 === i) } }).once('message', 成).once('error', 败))));
  const 每季 = new Float64Array(果.reduce((和, q) => 和 + q.每季.length, 0)), 最高 = {}; let 到 = 0; for (const q of 果) { 每季.set(q.每季, 到); 到 += q.每季.length; for (const [级, 价] of Object.entries(q.最高)) 最高[级] = Math.max(最高[级] ?? 0, 价); }
  return { 每季, 低: Math.min(...果.map((q) => q.低)), 最高 };
};
if (!isMainThread) parentPort.postMessage(走(workerData.太平年 ? 太平 : 本体, workerData.种子们));
else {
test('太平年月，价格只慢慢漂移', async () => { const { 每季 } = await 分头走(true, [1, 2, 3, 4], 4); console.log('太平 中位', 分位(每季, .5).toFixed(4), '九成', 分位(每季, .9).toFixed(4), '最急', 分位(每季, .9999).toFixed(3)); assert.ok(分位(每季, .9) < 0.04); });
test('一百局乱世，价格会急但不失控', async () => { const { 每季, 低, 最高 } = await 分头走(false, Array.from({ length: 100 }, (_, i) => i + 1)); console.log('乱世 九成', 分位(每季, .9).toFixed(4), '最急百分之一', 分位(每季, .99).toFixed(3), '低', 低.toFixed(2), '高', JSON.stringify(最高)); assert.ok(低 > 0.06, `${低}`); for (const [级, 顶] of Object.entries({ 原料: 30, 金砂: 80 /* 好几处都出，按来路算原料，可它本来就贵，线和特产一样 */, 初加工: 60 /* 火炮也算初加工，本来就比布贵 */, 精加工: 80, 特产: 80 })) assert.ok(最高[级] < 顶, `${级} ${最高[级]}`); /* 算法封顶在 100，谁也不该碰到 */ assert.ok(分位(每季, .99) > 0.08); });
}
