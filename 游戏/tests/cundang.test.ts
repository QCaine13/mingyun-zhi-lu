import test from 'node:test';
import assert from 'node:assert/strict';
import 本体 from '../../世界/经济本体.mjs';
import { 起始, 补齐, 过一季, 分步过一季, 标价 } from '../../世界/经济.mjs';
import { 档案, 短 } from '../src/命运/存档.ts';

const 假仓 = () => { const 存 = new Map<string, string>(); return { 存, getItem: (k: string) => 存.get(k) ?? null, setItem: (k: string, v: string) => void 存.set(k, v), removeItem: (k: string) => void 存.delete(k) }; };
const 世 = 起始(本体, 7); for (let i = 0; i < 5; i++) 过一季(本体, 世);
const 出港文 = JSON.stringify(世);

test('在港里存的那一份：价目表压过，读回来和从前的写法一模一样，连货的次序都不变；从前的存档照样能读', () => {
  const 仓 = 假仓(), 我 = { 在: '泉州', 银: 60.123456 }, 从前 = JSON.stringify({ 世, 我 }, 短); new 档案('档', 仓).全存(世, 我);
  assert.equal(仓.存.size, 1); assert.equal(JSON.stringify(new 档案('档', 仓).读()), 从前); assert.equal(JSON.stringify(世), 出港文, '存一回不能动到世界');
  仓.存.set('档', 从前); assert.equal(JSON.stringify(new 档案('档', 仓).读()), 从前);
});
test('存档装得进浏览器：玩几年也不过一百五十万字（最紧的手机浏览器大约装二百六十万）', () => {
  const 活 = structuredClone(世), 仓 = 假仓(), 柜 = new 档案('档', 仓);
  for (const 名 of ['出港', '两年后', '五年后']) { 柜.全存(活, {}); const 长 = 仓.存.get('档')!.length; assert.ok(长 < 1.5e6, `${名} ${长}`); for (let i = 0; i < 10; i++) 过一季(本体, 活); }
});
test('再小再大、是零、压不了的价钱，存一回都不走样', () => {
  const 价 = { 甲: 0, 乙: 3, 丙: 0.000012345678, 丁: 99999.96, 戊: 9.99996, 己: 1e-30, 庚: 123456.7 };
  const 造 = (挑: string[]) => ({ 季: 1, 种子: 2, 信: [{ 闻: { 某: { 价: Object.fromEntries(挑.map((k) => [k, 价[k as keyof typeof 价]])), 季: 0 } } }], 听闻: {} });
  for (const 挑 of [['甲', '乙', '丙', '戊'], ['丁'], ['己'], ['庚', '甲'], []]) { const 仓 = 假仓(), w = 造(挑); new 档案('档', 仓).全存(w, {}); assert.equal(JSON.stringify(new 档案('档', 仓).读()!.世), JSON.stringify(w, 短), 挑.join()); }
});
test('海上只写人和船：小得多；读回来人是新的，世界还是出港时的，补过几季就和没关过一样', () => {
  const 仓 = 假仓(), 柜 = new 档案<typeof 世, { 银: number; 海?: { T: number } }>('档', 仓); 柜.全存(世, { 银: 60 });
  const 活 = 柜.读()!.世; for (let i = 0; i < 6; i++) 过一季(本体, 活); 柜.轻存({ 银: 99, 海: { T: 活.季 + 0.4 } });
  assert.ok(仓.存.get('档-海')!.length < 200);
  const 回 = new 档案<typeof 世, { 银: number; 海?: { T: number } }>('档', 仓).读()!; assert.equal(回.我.银, 99); assert.equal(回.世.季, 世.季);
  while (回.世.季 < Math.floor(回.我.海!.T)) 过一季(本体, 回.世);
  assert.deepEqual(回.世, 活);
});
test('到港全存以后，海上那一份就没了；对不上号的、坏了的小份都不作数', () => {
  const 仓 = 假仓(), 柜 = new 档案<typeof 世, { 银: number }>('档', 仓); 柜.全存(世, { 银: 1 }); 柜.轻存({ 银: 2 }); 柜.全存(世, { 银: 3 }); assert.equal(仓.存.has('档-海'), false);
  柜.轻存({ 银: 4 }); const 小 = 仓.存.get('档-海')!; 仓.存.set('档-海', 小.replace(/"种子":-?\d+/, '"种子":1')); assert.equal(柜.读()!.我.银, 3);
  仓.存.set('档-海', '{坏'); assert.equal(柜.读()!.我.银, 3);
});
test('写不下的时候，原来的两份都还在', () => {
  const 仓 = 假仓(), 柜 = new 档案<typeof 世, { 银: number }>('档', 仓); 柜.全存(世, { 银: 1 }); 柜.轻存({ 银: 2 });
  仓.setItem = () => { throw new Error('满了'); }; assert.throws(() => 柜.全存(世, { 银: 5 })); assert.equal(柜.读()!.我.银, 2);
});
test('一季分几十步算完，和一口气算完一模一样', () => {
  const 甲 = JSON.parse(出港文), 乙 = JSON.parse(出港文); let 步数 = 0;
  for (let i = 0; i < 4; i++) { 过一季(本体, 甲); for (const _ of 分步过一季(本体, 乙)) 步数++; }
  assert.deepEqual(甲, 乙); assert.ok(步数 / 4 > 100, `每季只停 ${步数 / 4} 回`);
});
const 九港 = ['台湾府', '广州', '苏州', '天津', '旅顺', '鹿儿岛', '江户', '那霸', '釜山'];
const 十六港 = ['波士顿', '纽约', '查尔斯顿', '阿卡普尔科', '卡塔赫纳', '利马', '累西腓', '里约热内卢', '开罗', '突尼斯', '维达', '罗安达', '开普敦', '蒙巴萨', '桑给巴尔', '达尔文'];
for (const 新城 of [十六港, ['福州', '宁波', '博多', '大坂', ...九港, ...十六港]]) test(`缺${新城.length}座新城和海参的旧存档接着玩：老城一分不动，新城新路补上，再过两年也没有坏数`, () => {
  const 旧 = structuredClone(本体);
  for (const 城 of 新城) delete 旧.地[城];
  for (const [名, 路] of Object.entries(旧.路)) if (路.连着.some((城) => 新城.includes(城))) delete 旧.路[名];
  delete 旧.物['海参']; for (const 定 of Object.values(旧.地)) if (定.出产) delete 定.出产['海参'];
  const 老 = 起始(旧, 11); for (let i = 0; i < 9; i++) 过一季(旧, 老);
  const 仓 = 假仓(); new 档案('档', 仓).全存(老, { 在: '长崎', 银: 80 });
  const 读 = new 档案<typeof 老, { 在: string; 银: number }>('档', 仓).读()!.世, 前 = structuredClone(读.价); for (const 城 of 新城) assert.equal(读.价[城], undefined);
  补齐(本体, 读);
  for (const 地 of Object.keys(前)) { const { 海参, ...别的 } = 读.价[地]!; assert.deepEqual(别的, 前[地], 地); assert.ok(海参 === undefined || 海参 > 0, `${地}的海参`); }
  for (const 城 of 新城) assert.ok(读.人口[城]! > 0 && 标价(本体, 读.价[城]!['粮食']!) > 0, 城);
  for (let i = 0; i < 8; i++) 过一季(本体, 读);
  const 找坏 = (v: unknown, 处: string): void => { if (typeof v === 'number') assert.ok(Number.isFinite(v), 处); else if (v && typeof v === 'object') for (const [k, w] of Object.entries(v)) 找坏(w, `${处}.${k}`); };
  找坏(读, '世'); for (const 城 of 新城) assert.ok(Object.entries(读.听闻).some(([听的, 闻]) => !新城.includes(听的) && 闻[城]), `${城}的消息没传到老城`);
});
