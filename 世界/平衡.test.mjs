// 平衡的验收线，和 设计.md 里写的一样。改了城、路、货以后先跑 调平.mjs，再跑这个
import test from 'node:test';
import assert from 'node:assert/strict';
import 本体 from './经济本体.mjs';
import { 量 } from './量平.mjs';
import { 指纹 } from './经济.mjs';
import 静底 from './静底.mjs';
// 静底.mjs 是算好的开局。本体改了它没跟着重算，游戏照样能开，只是开局要多等好几秒
test('算好的开局没过期（过期了就跑 node 世界/算底.mjs）', () => assert.equal(静底.指纹, 指纹(本体)));
const { 路赚, 出口, 进口, 磨 } = await 量(本体);
test('没有哪条海路特别赚：单箱每季的利润，最高不超过最低的两倍半', () => assert.ok(路赚[0].每季 < 路赚.at(-1).每季 * 2.5, 路赚.map((q) => `${q.路} ${q.每季.toFixed(1)}`).join('，')));
test('满舱六格来回跑：最厚的线不超过最薄的三倍半，每季至少三十两', () => { const 头 = 磨.map((q) => q.头).sort((a, b) => a - b); assert.ok(头.at(-1) < 头[0] * 3.5 && 头[0] >= 30, 磨.map((q) => `${q.路} ${q.头.toFixed(0)}`).join('，')); });
test('守着一条线会越跑越薄，但跑不死：第十趟还剩头几趟的三分之一以上', () => { for (const q of 磨) assert.ok(q.比 > 1 / 3, `${q.路} ${q.头.toFixed(0)}→${q.尾.toFixed(0)}`); });
test('每座城都有两样以上能赚钱的出口、四样以上能赚钱的进口、两条以上的海路', () => {
  for (const 地 of Object.keys(本体.地)) { assert.ok(出口[地].length >= 2, `${地} 出口 ${出口[地]}`); assert.ok(进口[地].length >= 4, `${地} 进口 ${进口[地]}`); assert.ok(Object.values(本体.路).filter((路) => 路.走 === '海' && !路.不搭客 && 路.连着.includes(地)).length >= 2, 地); }
});
