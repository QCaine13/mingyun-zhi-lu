// 运行：node --test 世界/*.test.mjs（几个文件会同时跑）
import test from 'node:test';
import assert from 'node:assert/strict';
import 本体 from './经济本体.mjs';
import { 补齐, 过一季, 活货 } from './经济.mjs';
import { 起始, 抄, 静世, 均价 } from './测具.mjs';

test('存档读回来，往后的世界一模一样', () => {
  for (const 种子 of [1, 7, 99]) {
    const 世 = 起始(本体, 种子);
    for (let i = 0; i < 9; i++) 过一季(本体, 世);
    const 读回 = JSON.parse(JSON.stringify(世));
    for (let i = 0; i < 40; i++) { 过一季(本体, 世); 过一季(本体, 读回); }
    assert.deepEqual(JSON.parse(JSON.stringify(读回)), JSON.parse(JSON.stringify(世)));
  }
});

// ── 四级货：级别是从“出产”和“技术”里长出来的，不是贴上去的标签 ──
const 会做 = (物) => Object.values(本体.技术).filter((技) => 技.做 === 物), 产地 = (物) => Object.keys(本体.地).filter((地) => 本体.地[地].出产[物]);
const 该是哪级 = (物) => {
  const 法 = 会做(物);
  if (法.length) return 法.some((技) => Object.keys(技.用).some((料) => 会做(料).length)) ? '精加工' : '初加工';
  return 产地(物).length === 1 && !Object.values(本体.技术).some((技) => 技.用[物]) ? '特产' : '原料';
};
test('每件活货的级别，都和它的来路对得上', () => { for (const 物 of 活货(本体)) { assert.ok(本体.级[本体.物[物].级], 物); assert.equal(本体.物[物].级, 该是哪级(物), 物); } });
test('四级都有货；有人要的货一定有人产，原料一定有人用或有人要', () => {
  for (const 级 of Object.keys(本体.级)) assert.ok(活货(本体).filter((物) => 本体.物[物].级 === 级).length >= 3, 级);
  for (const 物 of 活货(本体)) {
    assert.ok(产地(物).length || Object.values(本体.地).some((地) => 地.掌握.some((技) => 本体.技术[技].做 === 物)), `${物}没有来路`);
    assert.ok(Object.values(本体.物[物].想要).some((量) => 量 > 0) || Object.values(本体.技术).some((技) => 技.用[物]) || Object.values(本体.运具).some((具) => 具.用 === 物), `${物}没有去处`);
  }
  for (const 技 of Object.values(本体.技术)) for (const 物 of [技.做, ...Object.keys(技.用)]) assert.ok(活货(本体).includes(物), 物);
});
test('越加工越贵：每门手艺的成品，在当地都比它吃掉的料贵；精加工比特产之外的别的级都贵', () => {
  const 世 = 起始(本体);
  for (const [地, 定] of Object.entries(本体.地)) for (const 技 of 定.掌握) { const { 做, 用 } = 本体.技术[技]; assert.ok(世.价[地][做] > Object.entries(用).reduce((和, [料, 量]) => 和 + 世.价[地][料] * 量, 0), `${地} ${做}`); }
  const 最低 = (物) => Math.min(...Object.values(世.价).map((价) => 价[物])), 中 = (级) => { const a = 活货(本体).filter((物) => 本体.物[物].级 === 级).map(最低).sort((x, y) => x - y); return a[a.length >> 1]; };
  assert.ok(中('原料') < 中('初加工') && 中('初加工') < 中('精加工'), `${中('原料')} ${中('初加工')} ${中('精加工')}`);
});
test('特产离家就贵：别处的价至少是产地的一倍半', () => {
  const 世 = 起始(本体);
  for (const 物 of 活货(本体).filter((物) => 本体.物[物].级 === '特产')) { const [家] = 产地(物); for (const 地 of Object.keys(本体.地)) if (地 !== 家) assert.ok(世.价[地][物] > 世.价[家][物] * 1.5, `${物} ${地}`); }
});
test('断了原料，下游跟着涨：生丝歉收，绸缎和绣品都贵', () => {
  const 断 = (o, 世) => { 世.存货.泉州.生丝 = 0; o.地.泉州.出产.生丝 = 1; };
  for (const 物 of ['绸缎', '绣品']) { const 平 = 均价(静世(), '泉州', 物, 40), 荒 = 均价(静世(), '泉州', 物, 40, 断); assert.ok(荒 > 平 * 1.15, `${物} ${平} ${荒}`); }
});
test('旧存档补货：缺的补齐，原有的价钱一分不动，往后也走得下去', () => {
  const 旧货 = ['粮食', '棉花', '茶', '印花棉布'], 旧技 = ['手织机', '纺织机'];
  const 旧本体 = 抄((o) => { for (const 物 of 活货(o)) if (!旧货.includes(物)) delete o.物[物]; for (const 技 of Object.keys(o.技术)) if (!旧技.includes(技)) delete o.技术[技]; for (const 地 of Object.values(o.地)) { 地.掌握 = 地.掌握.filter((技) => 旧技.includes(技)); for (const 物 of Object.keys(地.出产)) if (!旧货.includes(物)) delete 地.出产[物]; } });
  const 世 = 起始(旧本体, 5); for (let i = 0; i < 30; i++) 过一季(旧本体, 世);
  const 前 = structuredClone(世); 补齐(本体, 世);
  for (const 地 of Object.keys(本体.地)) { for (const 物 of 旧货) assert.equal(世.价[地][物], 前.价[地][物]); for (const 物 of 活货(本体)) assert.ok(世.价[地][物] > 0 && 世.存货[地][物] >= 0); }
  assert.equal(世.季, 前.季);
  for (let i = 0; i < 80; i++) 过一季(本体, 世);
  for (const 表 of [世.价, 世.存货]) for (const 行 of Object.values(表)) for (const 数 of Object.values(行)) assert.ok(Number.isFinite(数));
  for (const 地 of Object.keys(本体.地)) assert.ok(世.人口[地] > 0 && 世.兴旺[地] < 2, `${地} ${世.兴旺[地]}`);
  const 齐 = 起始(本体, 3), 照 = JSON.stringify(齐); 补齐(本体, 齐); assert.equal(JSON.stringify(齐), 照, '不缺就什么也不动');
});
