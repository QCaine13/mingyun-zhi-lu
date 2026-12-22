// 运行：node --test 世界/经济.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import 本体 from './经济本体.mjs';
import { 起始, 补齐, 过一季, 发生, 活货, 灵通, 做得起来 } from './经济.mjs';

const 抄 = (改 = () => {}) => { const o = structuredClone(本体); 改(o); return o; };
const 太平 = (o) => { for (const 事 of Object.values(o.事)) 事.几率 = 0; return o; };
const 无新技术 = (o) => { for (const 技 of Object.values(o.技术)) delete 技.兴起; return o; };
const 不长学识 = (o) => { delete o.知识; return o; };
const 静世 = (改 = () => {}) => 抄((o) => { 太平(o); 无新技术(o); 不长学识(o); for (const 地 of Object.values(o.地)) 地.增长 = 0; 改(o); });
// 走 n 季，取某地某物的平均价
function 均价(o, 地, 物, n, 先 = () => {}) { const 世 = 起始(o); 先(o, 世); let 和 = 0; for (let i = 0; i < n; i++) { 过一季(o, 世); 和 += 世.价[地][物]; } return 和 / n; }
const 比 = (o, 地, 物, n, 先) => 均价(o, 地, 物, n, 先) / 均价(o, 地, 物, n);

test('人口变多，粮价上涨', () => assert.ok(比(静世(), '泉州', '粮食', 40, (o, 世) => { 世.人口.泉州 *= 1.3; }) > 1.1));
test('有技术优势的地方，做出来的东西更便宜', () => assert.ok(比(静世(), '伦敦', '印花棉布', 60, (o, 世) => 世.掌握.伦敦.push('纺织机')) < 0.85));
test('旱灾让粮价上涨；删掉“减产”就不涨', () => {
  const 旱 = (o, 世) => 发生(o, 世, '旱灾', '马德拉斯');
  assert.ok(比(静世(), '马德拉斯', '粮食', 8, 旱) > 1.3);
  assert.ok(Math.abs(比(静世((o) => { delete o.事.旱灾.减产; }), '马德拉斯', '粮食', 8, 旱) - 1) < 0.001);
});
test('人为灾害：仓库被烧，价格上涨；删掉“毁存货”就不涨', () => {
  const 烧 = (o, 世) => 发生(o, 世, '焚仓', '伦敦');
  assert.ok(比(静世(), '伦敦', '茶', 8, 烧) > 1.1);
  assert.ok(Math.abs(比(静世((o) => { delete o.事.焚仓.毁存货; }), '伦敦', '茶', 8, 烧) - 1) < 0.001);
});
test('战争断了航路：买的一头涨，产的一头跌；删掉“阻断”和“毁运具”就不变', () => {
  const 战 = (o, 世) => { 发生(o, 世, '战争', '茶叶航线'); 发生(o, 世, '战争', '季风航线'); };
  assert.ok(比(静世(), '伦敦', '茶', 10, 战) > 1.3);
  assert.ok(比(静世(), '泉州', '茶', 10, 战) < 0.9);
  assert.ok(Math.abs(比(静世((o) => { delete o.事.战争.阻断; delete o.事.战争.毁运具; }), '伦敦', '茶', 10, 战) - 1) < 0.001);
});
test('新技术兴起，原料跟着涨价；删掉“用”这条关系就不涨', () => {
  const 学 = (o, 世) => 世.掌握.伦敦.push('纺织机');
  assert.ok(比(静世(), '伦敦', '棉花', 60, 学) > 1.5);
  assert.ok(比(静世(), '马德拉斯', '棉花', 60, 学) > 1.2, '产地也要涨');
  assert.ok(比(静世((o) => { o.技术.纺织机.用 = {}; }), '马德拉斯', '棉花', 60, 学) < 1.01);
});
test('只改本体、不改算法，就能加一门新技术和它的原料', () => {
  const o = 静世((o) => {
    o.物.锡 = { 类: '矿产', 想要: { 伦敦: 0.1 } }; o.物.锡器 = { 类: '手工', 想要: { 伦敦: 0.2, 泉州: 0.2 } };
    o.地.伦敦.出产.锡 = 1.5; o.技术.锡坊 = { 做: '锡器', 用: { 锡: 1 }, 顶几人: 3, 难学: 200 };
  });
  assert.ok(比(o, '伦敦', '锡', 60, (o, 世) => 世.掌握.伦敦.push('锡坊')) > 1.3);
});
test('同样的种子，得到同样的世界', () => { const 走 = () => { const 世 = 起始(本体, 7); for (let i = 0; i < 100; i++) 过一季(本体, 世); return JSON.stringify(世); }; assert.equal(走(), 走()); });
test('算法里没有写任何货名、地名、技术名、事件名', () => {
  const 码 = readFileSync(new URL('./经济.mjs', import.meta.url), 'utf8');
  for (const 类 of ['地', '路', '技术', '事', '物']) for (const 名 of Object.keys(本体[类])) assert.ok(!码.includes(名), 名);
});
test('每件货都答得出四个问题', () => { for (const [名, 物] of Object.entries(本体.物)) assert.ok(物.出自 && 物.出自谁手 && 物.渴望.谁 && 物.渴望.缘由 && 物.引发, 名); });

// ── 消息 ──
const 学会季 = (o) => { const 世 = 起始(o); 世.掌握.伦敦.push('纺织机'); for (let i = 1; i < 2000; i++) { 过一季(o, 世); if (世.掌握.马德拉斯.includes('纺织机')) return i; } return 2000; };
test('有间谍，手艺传得更快', () => { const 有 = 学会季(静世()), 无 = 学会季(静世((o) => { delete o.消息.间谍; })); assert.ok(有 < 无 * 0.7, `${有} 对 ${无}`); });
test('没有任何消息，手艺就传不出去', () => assert.equal(学会季(静世((o) => { o.消息 = {}; })), 2000));
test('有飞鸽，陆上那头知道得更早', () => {
  const 旧 = (o) => { const 世 = 起始(o); let 和 = 0; for (let i = 0; i < 200; i++) { 过一季(o, 世); 和 += 世.季 - 世.听闻.阿勒颇.马德拉斯.季; } return 和 / 200; };
  assert.ok(旧(静世()) < 旧(静世((o) => { delete o.消息.飞鸽传书; })) - 0.8);
});
test('战争切断航路，消息也跟着变旧，港口生意变淡', () => {
  const 跑 = (战) => { const o = 静世(), 世 = 起始(o); if (战) for (const 路 of ['胡椒航线', '茶叶航线', '黎凡特航线']) 发生(o, 世, '战争', 路); let 和 = 0; for (let i = 0; i < 8; i++) { 过一季(o, 世); 和 += 灵通(世, '伦敦'); } return 和 / 8; }; // 看整场战争的平均，偶尔会有船漏过封锁
  assert.ok(跑(true) < 跑(false) * 0.9);
});
test('消息要走一段路：远处出事，当季没人知道', () => {
  const o = 静世(), 甲 = 起始(o), 乙 = 起始(o); 发生(o, 乙, '旱灾', '泉州'); 过一季(o, 甲); 过一季(o, 乙);
  assert.notEqual(甲.价.泉州.粮食, 乙.价.泉州.粮食); assert.equal(甲.价.伦敦.粮食, 乙.价.伦敦.粮食);
});

// ── 人口、知识、生产 ──
const 活世 = (改 = () => {}) => 抄((o) => { 太平(o); 无新技术(o); 改(o); });
const 走完 = (o, n, 先 = () => {}) => { const 世 = 起始(o); 先(世); for (let i = 0; i < n; i++) 过一季(o, 世); return 世; };
test('人多的地方学识攒得快；删掉“知识”就不会', () => {
  const 多 = (世) => { 世.人口.泉州 *= 1.5; };
  assert.ok(走完(活世(), 80, 多).学识.泉州 > 走完(活世(), 80).学识.泉州 * 1.05);
  assert.equal(走完(活世((o) => { delete o.知识; }), 80, 多).学识.泉州, 本体.地.泉州.学识);
});
test('学识涨了，原料和手工都产得更多，价格更低', () => {
  const 学 = (世) => { 世.学识.马德拉斯 *= 1.6; }, 甲 = 走完(活世(), 24), 乙 = 走完(活世(), 24, 学);
  for (const 物 of ['粮食', '棉花', '印花棉布']) assert.ok(乙.价.马德拉斯[物] < 甲.价.马德拉斯[物] * 0.97, 物);
});
test('生意兴旺会引来人口；删掉“兴旺引人”就不会', () => {
  const 旺 = (世) => { 世.兴旺.伦敦 = 2; };
  assert.ok(走完(活世(), 20, 旺).人口.伦敦 > 走完(活世(), 20).人口.伦敦 * 1.01);
  const 无 = 活世((o) => { o.知识.兴旺引人 = 0; });
  assert.ok(Math.abs(走完(无, 20, 旺).人口.伦敦 / 走完(无, 20).人口.伦敦 - 1) < 0.001);
});
test('换个开局，发明的地方也会换：算法没有偏心谁', () => {
  const o = 抄(太平); o.地.伦敦.掌握 = ['手织机']; o.地.伦敦.出产.棉花 = 9; o.地.阿勒颇.出产.棉花 = 0; o.地.马德拉斯.出产.棉花 = 1; o.物.印花棉布.想要.阿勒颇 = 1;
  const 世 = 起始(o); let 谁; for (let i = 0; i < 1200 && !谁; i++) { 过一季(o, 世); 谁 = Object.keys(o.地).find((地) => 世.掌握[地].includes('纺织机')); }
  console.log('换开局后先发明的是', 谁); assert.ok(谁 && 谁 !== '伦敦');
});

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
  const 大 = 抄((o) => { o.地.巴达维亚 = { 在: '亚洲', 位置: [106.8, -6.1], 人口: 4, 学识: 1, 增长: 0.0006, 出产: { 粮食: 5, 木材: 3 }, 掌握: ['炭火铁坊'] }; o.物.粮食.想要.巴达维亚 = 1; o.路.香料航线 = { 连着: ['马德拉斯', '巴达维亚'], 走: '海', 几季: 2, 运力: 2 }; });
  const 前 = structuredClone(世.价); 补齐(大, 世);
  for (const 地 of Object.keys(前)) assert.deepEqual(世.价[地], 前[地]);
  assert.ok(世.运具.香料航线 > 0 && 世.听闻.马德拉斯.巴达维亚 && 世.听闻.巴达维亚.马德拉斯);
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
// 一箱货按常年的价钱跑一趟，每季赚多少（只算那头常年买得到的货）
test('没有哪条海路特别赚：最赚的一条，每季不超过最不赚的一条的两倍', () => {
  const 和 = {}, 有 = {}; let 次 = 0;
  for (const 种 of [77, 154, 231, 308]) { const 世 = 起始(本体, 种); for (let i = 0; i < 60; i++) { 过一季(本体, 世); 次++; for (const 地 of Object.keys(本体.地)) for (const 物 of 活货(本体)) { const 键 = 地 + 物; 和[键] = (和[键] ?? 0) + 世.价[地][物]; 有[键] = (有[键] ?? 0) + (世.存货[地][物] >= 1); } } }
  const 最好 = (甲, 乙) => Math.max(...活货(本体).filter((物) => !本体.物[物].不远运 && 有[甲 + 物] / 次 > 0.5).map((物) => (和[乙 + 物] - 和[甲 + 物]) / 次));
  const 赚 = 海路.map((路) => { const { 连着: [甲, 乙], 几季 } = 本体.路[路]; return [路, (最好(甲, 乙) + 最好(乙, 甲)) / (2 * 几季)]; }).sort((a, b) => b[1] - a[1]);
  assert.ok(赚[0][1] < 赚.at(-1)[1] * 2, 赚.map(([路, 值]) => `${路} ${值.toFixed(2)}`).join('，'));
});
