// 运行：node --test 世界/*.test.mjs（几个文件会同时跑）
import test from 'node:test';
import assert from 'node:assert/strict';
import 本体 from './经济本体.mjs';
import { 补齐, 过一季, 发生, 做得起来 } from './经济.mjs';
import { 起始, 抄, 静世, 比 } from './测具.mjs';

// ── 工业的底：船决定运力，手艺有先后，以后加城加路不用动算法 ──
const 海路 = Object.keys(本体.路).filter((路) => 本体.运具[本体.路[路].走]);
test('船少了，远方的货就贵；删掉“运具”就没这回事', () => {
  const 沉 = (o, 世) => { for (const 路 of Object.keys(世.运具)) 世.运具[路] *= 0.3; };
  assert.ok(比(静世(), '伦敦', '茶', 24, 沉) > 1.12);
  assert.equal(比(静世((o) => { delete o.运具; }), '伦敦', '茶', 24, 沉), 1);
});
test('打仗会沉船，仗打完了船再一条一条造回来', () => {
  const o = 静世(), 世 = 起始(o), 路 = '茶叶航线', 原 = 世.运具[路]; 发生(o, 世, '战争', 路);
  assert.ok(世.运具[路] < 原 * 0.7);
  for (let i = 0; i < 160; i++) 过一季(o, 世);
  assert.ok(世.运具[路] > 原 * 0.85, `${世.运具[路]} 对 ${原}`);
});
test('没木头就造不起船：木材歉收，海船涨价，跑海的船变少', () => {
  const o = 静世(), 平 = 起始(o), 荒 = 起始(o), 荒本 = structuredClone(o); for (const 地 of Object.values(荒本.地)) if (地.出产.木材) 地.出产.木材 *= 0.3;
  for (let i = 0; i < 80; i++) { 过一季(o, 平); 过一季(荒本, 荒); }
  assert.ok(荒.价.泉州.海船 > 平.价.泉州.海船 * 1.1); const 条 = (世) => 海路.reduce((和, 路) => 和 + 世.运具[路], 0);
  assert.ok(条(荒) < 条(平) * 0.95, `${条(荒)} 对 ${条(平)}`);
});
test('没有运具的路照旧，运力不变；不远运的货从不上路', () => {
  const 世 = 起始(本体, 3); for (let i = 0; i < 60; i++) { 过一季(本体, 世); for (const 件 of 世.在途) assert.ok(!本体.物[件.物].不远运, 件.物); }
  assert.deepEqual(Object.keys(世.运具).sort(), [...海路].sort());
});
test('手艺有先后：没学会前一门、本地缺离不开的东西，就学不会', () => {
  const 世 = 起始(本体);
  世.掌握.伦敦 = 世.掌握.伦敦.filter((技) => 技 !== '黄铜坊'); assert.ok(!做得起来(本体, 世, '伦敦', '钟表坊')); 世.掌握.伦敦.push('黄铜坊'); assert.ok(做得起来(本体, 世, '伦敦', '钟表坊'));
  assert.ok(!做得起来(本体, 世, '泉州', '煤火铁坊')); const o = 抄((o) => { o.地.泉州.有 = ['煤']; }); assert.ok(做得起来(o, 世, '泉州', '煤火铁坊'), '写在“有”里也算');
  const 快学 = 静世((o) => { for (const 技 of Object.values(o.技术)) 技.难学 = 5; }), 后 = 起始(快学); for (let i = 0; i < 200; i++) 过一季(快学, 后);
  assert.ok(!后.掌握.泉州.includes('煤火铁坊') && !后.掌握.阿勒颇.includes('船坊') && 后.掌握.泉州.includes('钟表坊'));
});
test('开局会的手艺，都合乎自己的先后', () => { const 世 = 起始(本体); for (const [地, 定] of Object.entries(本体.地)) for (const 技 of 定.掌握) assert.ok(做得起来(本体, 世, 地, 技), `${地} ${技}`); });
test('以后加一座城、一条路：旧存档接得上，老城的价钱不动', () => {
  const 世 = 起始(本体, 9); for (let i = 0; i < 25; i++) 过一季(本体, 世);
  const 大 = 抄((o) => { o.地.亚丁 = { 板块: '阿拉伯海', 位置: [45.0, 12.8], 人口: 4, 学识: 1, 增长: 0.0006, 出产: { 粮食: 5, 木材: 3 }, 掌握: ['炭火铁坊'] }; o.物.粮食.想要.亚丁 = 1; o.路.香料航线 = { 连着: ['马德拉斯', '亚丁'], 走: '海', 几季: 2, 运力: 2 }; });
  const 前 = structuredClone(世.价); 补齐(大, 世);
  for (const 地 of Object.keys(前)) assert.deepEqual(世.价[地], 前[地]);
  assert.ok(世.运具.香料航线 > 0 && 世.听闻.马德拉斯.亚丁 && 世.听闻.亚丁.马德拉斯);
  for (let i = 0; i < 80; i++) 过一季(大, 世);
  for (const 表 of [世.价, 世.存货]) for (const 行 of Object.values(表)) for (const 数 of Object.values(行)) assert.ok(Number.isFinite(数));
});
test('路改宽了，旧存档的船照比例换算，不会凭空多出或少掉几成', () => {
  const 路 = '黎凡特航线', 窄 = 抄((o) => { o.路[路].运力 = 2; }), 世 = 起始(窄, 9);
  for (let i = 0; i < 12; i++) 过一季(窄, 世);
  const 几成 = 世.运具[路] / 世.运具底[路], 前 = structuredClone(世.价); delete 世.运力; // 更早的存档没记运力
  补齐(本体, 世);
  assert.ok(Math.abs(世.运具[路] / 世.运具底[路] - 几成) < 1e-9);
  assert.equal(世.运具底[路], 起始(本体, 9).运具底[路]); assert.deepEqual(世.价, 前);
  const 照 = JSON.stringify(世); 补齐(本体, 世); assert.equal(JSON.stringify(世), 照, '换算过就不再动');
});
