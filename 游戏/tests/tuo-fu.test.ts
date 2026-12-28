// 道具第四步：八件托付之物、其余的传奇。真的进门、上岛、点话题，一步步走到底：两头都走得通，东西不会多也不会丢，本事带在身上才管用。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import 物件本体 from '../../世界/物件本体.mjs';
import { 城们 } from '../src/命运/城.ts';
import { 构室 } from '../src/命运/室内/人物.ts';
import { 辨功能, 规风格 } from '../src/命运/室内/主题.ts';
import { 办事, 岛上事, 路上事, 水下事, 轶闻们, type 答复 } from '../src/命运/轶闻/轶闻.ts';
import { 线索 } from '../src/命运/轶闻/传闻.ts';
import { 数 } from '../src/命运/轶闻/托事.ts';
import { 还有剑 } from '../src/命运/轶闻/传奇.ts';
import { 岛们, 名沉船 } from '../src/命运/海图/见闻.ts';
import { 补身, 带上, 带着, 得件, 有件 } from '../src/命运/身上.ts';
import { 是货, 浪卷 } from '../src/命运/舱.ts';
import * as 本事 from '../src/命运/本事.ts';
import { 要什么, 输账 } from '../src/命运/单挑/遇船.ts';
import { 手上 } from '../src/命运/单挑/兵器.ts';
import { 船长们 } from '../src/命运/单挑/船长们.ts';
import type { 室内人物, 推演境, 话题项, 室本体, 室世态, 室玩家 } from '../src/命运/室内/类型.ts';

const 载 = (路径: string) => import(new URL(路径, import.meta.url).href);
const { default: 本体 } = (await 载('../../世界/经济本体.mjs')) as { default: 室本体 };
const { 起始, 标价 } = (await 载('../../世界/经济.mjs')) as { 起始: (b: 室本体, s: number) => 室世态; 标价: (b: 室本体, p: number) => number };
const { 有图 } = (await 载('../src/命运/物件.ts')) as { 有图: (名: string) => boolean };
const 母 = 起始(本体, 42), 港料 = new Map<string, { style?: string; buildings: { id: string; kind: string; name?: string; style?: string }[] }>();
const 港 = (城: string) => { let q = 港料.get(城); if (!q) 港料.set(城, (q = JSON.parse(readFileSync(new URL(`../src/content/ports/${城们[城]!.港}.json`, import.meta.url), 'utf8')))); return q!; };

type 玩 = 室玩家 & { 舱: { 物: string; 本: number; 托?: string }[] };
function 开局(舱: string[] = [], 银 = 1000) {
  const 世 = { ...母, 季: 100 }, 我: 玩 = { 在: '泉州', 银, 舱: 舱.map((物) => ({ 物, 本: 5 })), 前: {}, 见: {} }; 补身(我);
  const 手 = () => ({ 我, 世, 季: 世.季, 仓位: 6 });
  const 屋 = (处: string) => {
    const [城, id] = 处.split('/') as [string, string], 料 = 港(城), b = 料.buildings.find((q) => q.id === id); assert.ok(b, `${处} 没有这扇门`); 我.在 = 城;
    const 货架 = 城们[城]!.铺[id] ?? [];
    const 境: 推演境 = { 城, 楼: { id, kind: id === 城们[城]!.栈 ? 'inn' : b.kind, name: b.name ?? '', style: b.style }, 港风格: 规风格(料.style), 功能: 辨功能(id === 城们[城]!.栈 ? 'inn' : b.kind, 货架.length > 0, b.name ?? ''), 货架, 时辰: 'day', 本体, 世, 我, 标价: (c, w) => 标价(本体, 世.价[c]![w]!) };
    return 构室(境);
  };
  const 岛 = (id: string) => 岛上事({ 岛: id, 季: 世.季, 我, 世 });
  const 话们 = (处: string): 话题项[] => (处.startsWith('岛:') ? 岛(处.slice(2)).flatMap((q) => q.话题) : 屋(处).人物们.flatMap((q) => q.话题));
  const 有 = (处: string, 题: string) => 话们(处).some((t) => t.题.includes(题));
  const 点 = (处: string, 题: string): 答复 => {
    const t = 话们(处).find((q) => q.题.includes(题)); assert.ok(t, `${处} 没有「${题}」，只有：${话们(处).map((q) => q.题).join('、')}`);
    const 复 = t.办 ? 办事(t.办, 手()) : { 答: t.答 }; assert.ok(复 && 复.答.length > 5, 题); return 复;
  };
  return { 世, 我, 手, 屋, 岛, 话们, 有, 点, 过: (几: number) => { 世.季 += 几; }, 谁: (处: string, id: string): 室内人物 | undefined => 屋(处).人物们.find((q) => q.id === id) };
}
const 拿着 = (g: ReturnType<typeof 开局>, 物: string) => 有件(g.我, 物) || g.我.舱.some((q) => q.物 === 物);
/** 春 0 夏 1 秋 2 冬 3：从第 100 季（春）起算 */
const 到 = (g: ReturnType<typeof 开局>, 季: number) => { while (g.世.季 % 4 !== 季) g.过(1); };

// ── 八件托付之物 ──
interface 桩 { 物: string; 起: [string, string]; 费?: number; 头: { 处: string; 题: string; 银?: number; 后: [string, string][] }[] }
const 桩们: 桩[] = [
  { 物: '更路针簿', 起: ['泉州/kezhan', '谁在咳嗽'], 头: [
    { 处: '阿姆斯特丹/yinfang', 题: '针簿', 银: 240, 后: [['泉州/huiguan', '怎么都不在'], ['阿姆斯特丹/yinfang', '南海的图']] },
    { 处: '泉州/huiguan', 题: '针簿交给', 后: [['泉州/huiguan', '喝茶'], ['阿姆斯特丹/yinfang', '南海的图']] }] },
  { 物: '活咖啡苗', 起: ['摩卡/kezhan', '水桶'], 费: 12, 头: [
    { 处: '巴达维亚/xiangliao', 题: '树苗', 银: 200, 后: [['巴达维亚/xiangliao', '山上那些树'], ['摩卡/kafei', '买卖怎么样']] },
    { 处: '萨尔瓦多/liangshi', 题: '谁肯种', 后: [['萨尔瓦多/liangshi', '那几株苗'], ['摩卡/kafei', '买卖怎么样']] }] },
  { 物: '旧船尾木板', 起: ['岛:bermuda', '撬一块'], 头: [
    { 处: '伦敦/coffee', 题: '要不要木板', 银: 260, 后: [['伦敦/bank', '楼上怎么没有声音']] },
    { 处: '伦敦/bank', 题: '船尾板', 后: [['伦敦/bank', '楼上的孩子们'], ['伦敦/coffee', '靠窗那位']] }] },
  { 物: '剪边银币', 起: ['伦敦/old2', '卖什么'], 费: 60, 头: [
    { 处: '摩卡/xiangya', 题: '付账', 银: 190, 后: [['摩卡/xiangya', '价牌']] },
    { 处: '马尼拉/cihang', 题: '付账', 银: 190, 后: [['马尼拉/cihang', '价牌']] },
    { 处: '伦敦/customs', 题: '交出来', 银: 45, 后: [['伦敦/customs', '那家钱庄']] }] },
  { 物: '锡筒画稿', 起: ['岛:ambon', '老先生'], 头: [
    { 处: '巴达维亚/shizheng', 题: '锡筒', 银: 160, 后: [['岛:ambon', '木屋']] },
    { 处: '阿姆斯特丹/yinfang', 题: '锡筒', 银: 30, 后: [['岛:ambon', '木屋'], ['阿姆斯特丹/yinfang', '贝壳的书']] }] },
  { 物: '割鲍小刀', 起: ['阿姆斯特丹/kezhan', '老水手'], 头: [{ 处: '岛:jeju', 题: '小刀', 后: [['阿姆斯特丹/kezhan', '刀送到了'], ['岛:jeju', '看看婆婆']] }] },
  { 物: '女修士的诗册', 起: ['韦拉克鲁斯/kezhan', '抱着箱子'], 头: [
    { 处: '加的斯/aduana', 题: '这箱诗', 银: 140, 后: [['韦拉克鲁斯/kezhan', '书送到没有'], ['马尼拉/xiudaoyuan', '等什么']] },
    { 处: '马尼拉/xiudaoyuan', 题: '这箱诗', 后: [['韦拉克鲁斯/kezhan', '书送到了'], ['马尼拉/xiudaoyuan', '来读诗']] }] },
];
for (const 桩 of 桩们) for (const 头 of 桩.头) test(`${桩.物} → ${头.处}：接得到，交得掉，只能交一回；过些日子两头的人换了话`, () => {
  const g = 开局(['茶']); const 复 = g.点(...桩.起); assert.equal(复.得, 桩.物); assert.ok(拿着(g, 桩.物)); assert.equal(g.我.银, 1000 - (桩.费 ?? 0));
  assert.ok(!g.有(...桩.起), '不会再给一份'); assert.ok(!是货(桩.物));
  const 前银 = g.我.银; g.点(头.处, 头.题); assert.ok(!拿着(g, 桩.物)); assert.equal(g.我.银, 前银 + (头.银 ?? 0));
  for (const 别 of 桩.头) assert.ok(!g.有(别.处, 别.题), `${别.处} 还能再交一回`); assert.ok(!g.有(...桩.起));
  for (const [处, 题] of 头.后) assert.ok(!g.有(处, 题), `${处}「${题}」来得太早`); g.过(8);
  for (const [处, 题] of 头.后) g.点(处, 题);
  assert.deepEqual(g.我.舱.filter((q) => q.物 === '茶'), [{ 物: '茶', 本: 5 }], '自己的货一箱没动');
});

test('大件要占一格舱：船满了接不过来，也不白收钱；银子不够也接不过来', () => {
  for (const 桩 of 桩们) {
    const 件 = 物件本体[桩.物]!; assert.equal(件.类, '托付'); if (件.类 !== '托付' || !件.占舱) continue;
    const g = 开局(['茶', '茶', '茶', '茶', '茶', '茶']); g.点(...桩.起); assert.ok(!拿着(g, 桩.物), 桩.物); assert.equal(g.我.银, 1000); assert.ok(g.有(...桩.起), '腾出一格再来还接得到');
    if (桩.费) { const 穷 = 开局([], 桩.费 - 1); 穷.点(...桩.起); assert.ok(!拿着(穷, 桩.物)); assert.equal(穷.我.银, 桩.费 - 1); }
  }
});

test('金羊毛号：也可以喝了那杯酒，收一箱金砂当没看见；船满了抬不上来', () => {
  const g = 开局(); assert.ok(g.岛('bermuda')[0]!.景!.includes('刷')); g.点('岛:bermuda', '喝那位船长'); assert.deepEqual(g.我.舱.map((q) => q.物), ['金砂']); assert.ok(!g.有('岛:bermuda', '撬一块')); g.过(2); g.点('伦敦/bank', '楼上怎么没有声音');
  const 满 = 开局(['茶', '茶', '茶', '茶', '茶', '茶']); 满.点('岛:bermuda', '喝那位船长'); assert.equal(满.我.舱.length, 6); assert.ok(满.有('岛:bermuda', '喝那位船长'));
});

test('花了剪边的银币：过一季那家铺子不跟你做买卖，两年后又开门；别家照常', () => {
  const g = 开局(), 货 = (处: string) => g.屋(处).货架.length; g.点('伦敦/old2', '卖什么'); g.点('摩卡/xiangya', '付账'); assert.ok(货('摩卡/xiangya') > 0);
  const 平时 = g.屋('摩卡/xiangya').人物们[0]!.招呼; g.过(1); assert.equal(货('摩卡/xiangya'), 0); assert.ok(!g.屋('摩卡/xiangya').人物们[0]!.招呼.includes('货架')); assert.notEqual(g.屋('摩卡/xiangya').人物们[0]!.招呼, 平时); assert.ok(!g.屋('摩卡/xiangya').行动.some((q) => q.种 === '买卖')); assert.ok(货('马尼拉/cihang') > 0 && 货('摩卡/kafei') > 0); g.过(7); assert.ok(货('摩卡/xiangya') > 0);
});

test('路上分水：隔一季问一回；浇苗花酒钱，给人喝死一株，三株死光就没了，还能再去要几株', () => {
  const g = 开局(); assert.equal(路上事(g.手()), null); g.点('摩卡/kezhan', '水桶'); assert.equal(路上事(g.手()), null, '刚出门水还满着');
  g.过(1); const 问 = 路上事(g.手())!; assert.equal(问.选.length, 2); const 银 = g.我.银; 办事(问.选[0]!.办, g.手()); assert.ok(g.我.银 < 银 && 拿着(g, '活咖啡苗')); g.过(1); assert.equal(路上事(g.手()), null);
  for (let i = 0; i < 3; i++) { assert.ok(拿着(g, '活咖啡苗')); 办事('活咖啡苗/喝', g.手()); } assert.ok(!拿着(g, '活咖啡苗')); assert.equal(路上事(g.手()), null); g.点('摩卡/kezhan', '水桶'); assert.ok(拿着(g, '活咖啡苗'));
  办事('活咖啡苗/喝', g.手()); assert.ok(拿着(g, '活咖啡苗'), '新的三株从头算');
  const 穷 = 开局([], 12); 穷.点('摩卡/kezhan', '水桶'); 办事('活咖啡苗/浇', 穷.手()); assert.equal(穷.我.银, 0);
});

test('种下的咖啡过两年送你头一箱，只送一回；船满了给你留着', () => {
  const g = 开局(['茶', '茶', '茶', '茶', '茶']); g.点('摩卡/kezhan', '水桶'); g.点('萨尔瓦多/liangshi', '谁肯种'); g.过(8); g.我.舱.push({ 物: '茶', 本: 5 }); g.点('萨尔瓦多/liangshi', '那几株苗'); assert.ok(!拿着(g, '咖啡'));
  g.我.舱.pop(); g.点('萨尔瓦多/liangshi', '那几株苗'); assert.ok(拿着(g, '咖啡')); g.我.舱.pop(); 办事('活咖啡苗/后0', g.手()); assert.ok(!拿着(g, '咖啡'), '没有第二箱');
});

test('粗陶罐：头一只换一箱金砂；第二回装满一船再去，什么也换不到', () => {
  const g = 开局(); g.点('泉州/cipu', '粗陶罐'); assert.equal(g.我.银, 999); assert.ok(!g.有('泉州/cipu', '粗陶罐'), '头一回没有人会买两只'); 办事('粗陶罐/买', g.手()); assert.equal(g.我.舱.length, 1);
  g.点('岛:karimata', '粗陶罐'); assert.deepEqual(g.我.舱.map((q) => q.物), ['金砂']); g.我.舱 = [];
  for (let i = 0; i < 6; i++) g.点('泉州/cipu', '粗陶罐'); g.点('泉州/cipu', '粗陶罐'); assert.equal(g.我.舱.length, 6); const 银 = g.我.银; assert.ok(g.点('岛:karimata', '粗陶罐').答.includes('泥巴')); assert.equal(g.我.舱.length, 0); assert.equal(g.我.银, 银); assert.ok(!g.有('泉州/cipu', '粗陶罐')); assert.ok(g.有('岛:karimata', '听听长屋'));
});

// ── 传奇 ──
test('寒鸦号只有夏天在索科特拉：得银币和半页针经，指路到卡里马塔；粮食木材给了他，他给你寒鸦，也不能再去报官', () => {
  const g = 开局(['粮食', '木材']); 到(g, 0); assert.ok(!g.有('岛:socotra', '划过去')); 办事('身世/见鸦', g.手()); assert.ok(!有件(g.我, '锯齿银币')); 到(g, 1);
  g.点('岛:socotra', '划过去'); assert.ok(有件(g.我, '锯齿银币') && 有件(g.我, '半页针经')); assert.ok(g.我.见!['听:岛:karimata']); assert.ok(g.有('马德拉斯/shuiguan', '藏在哪儿'));
  g.点('岛:socotra', '一箱粮食'); assert.ok(有件(g.我, '寒鸦')); assert.equal(g.我.舱.length, 0); assert.ok(!g.有('马德拉斯/shuiguan', '藏在哪儿') && !g.有('岛:socotra', '一箱粮食')); g.过(4); g.点('苏拉特/shangguan', '告示');
});
test('也可以去报官：得赏银，没有寒鸦；舱里不够的时候他不开口', () => {
  const g = 开局(['粮食']); 到(g, 1); g.点('岛:socotra', '划过去'); g.点('岛:socotra', '一箱粮食'); assert.ok(!有件(g.我, '寒鸦')); assert.equal(g.我.舱.length, 1);
  g.点('马德拉斯/shuiguan', '藏在哪儿'); assert.equal(g.我.银, 1250); g.过(4); assert.ok(!g.有('岛:socotra', '一箱粮食')); 办事('身世/放走', g.手()); assert.ok(!有件(g.我, '寒鸦')); g.点('马德拉斯/shuiguan', '后来怎样');
});

test('红披风：认得它的人先开口；银币合上了才说真话，在海图上点两条沉船，往后肯讲行市。脱下来就没有人认得', () => {
  for (const [处, 认, 船] of [['里斯本/ribeira-das-naus', '料子', '沉:concepcion'], ['伦敦/bank', '想起了谁', '沉:girona'], ['马尼拉/balian', '沈老爹', '沉:sandiego']] as const) {
    const g = 开局(), 平 = 开局(); 得件(平.我, '羽毛斗篷'); 带上(平.我, '羽毛斗篷'); assert.ok(!平.有(处, 认)); assert.notEqual(g.屋(处).人物们[0]!.招呼, 平.屋(处).人物们[0]!.招呼, 处);
    assert.ok(!g.有(处, '银币放在桌上')); g.点(处, 认); assert.ok(!g.有(处, '银币放在桌上')); g.我.身!.怀 = '香灰袋'; 得件(g.我, '锯齿银币'); assert.ok(!带着(g.我, '锯齿银币') && !g.有(处, '银币放在桌上')); assert.ok(g.点(处, 认).答.includes('留在船上')); 带上(g.我, '锯齿银币'); g.点(处, '银币放在桌上'); assert.ok(g.我.见![`听:${船}`]); assert.ok(!g.有(处, '银币放在桌上')); g.点(处, '打听行市');
  }
  assert.ok(开局().有('泉州/tianhou', '哪天来泉州'));
});

test('沈老爹：没有半页针经，只有一杯温茶；带去了，两半拼成偏针秘记，往后坐下喝茶，问得到旧腰剑的来历', () => {
  const g = 开局(); assert.ok(g.岛('karimata').some((q) => q.景?.includes('白瓷杯'))); assert.ok(!g.有('岛:karimata', '叫他一声')); 得件(g.我, '半页针经'); assert.ok(g.点('岛:karimata', '叫他一声').答.includes('潮'));
  assert.ok(有件(g.我, '偏针秘记') && !有件(g.我, '半页针经')); assert.ok(!g.有('岛:karimata', '叫他一声')); g.点('岛:karimata', '旧腰剑'); const 茶 = new Set<string>(); for (let i = 0; i < 4; i++) { 茶.add(g.点('岛:karimata', '喝杯茶').答); g.过(1); } assert.equal(茶.size, 4);
});

test('浪平：只有春天捞得着；还给刀匠，过一季他递回给你；献给城里就没有了', () => {
  const g = 开局(); 到(g, 2); assert.equal(g.岛('miyako').length, 0); 办事('浪平/接', g.手()); assert.ok(!有件(g.我, '长珊瑚的刀')); 到(g, 0); g.点('岛:miyako', '下礁石'); g.点('鹿儿岛/daotie', '那把刀'); assert.ok(!有件(g.我, '长珊瑚的刀') && !g.有('鹿儿岛/daotie', '喝杯茶'));
  g.过(1); g.点('鹿儿岛/daotie', '喝杯茶'); assert.ok(有件(g.我, '浪平')); assert.ok(!g.有('鹿儿岛/daotie', '喝杯茶')); assert.ok(!g.岛('miyako').length);
  const 献 = 开局(); 到(献, 0); 献.点('岛:miyako', '下礁石'); 献.点('鹿儿岛/wuxing', '献给'); assert.equal(献.我.银, 1200); 献.过(4); assert.ok(!献.有('鹿儿岛/daotie', '喝杯茶')); 献.点('鹿儿岛/daotie', '古刀');
});

test('塔明沙里：头一回潜下去先碰见它，那箱货还在；老存档早把船捞空了也拿得到；还给讲古的老人，往后有好处', () => {
  const 老 = 开局(); Object.assign(老.我, { 用: ['沉:flordelamar'] }); assert.ok(还有剑(老.我, '沉:flordelamar'), '按钮还得出得来'); assert.equal(水下事('沉:flordelamar', 老.手())!.得, '塔明沙里'); assert.ok(!还有剑(老.我, '沉:flordelamar'));
  const g = 开局(); assert.ok(还有剑(g.我, '沉:flordelamar') && !还有剑(g.我, '沉:atocha')); assert.equal(水下事('沉:atocha', g.手()), null); assert.equal(水下事('沉:flordelamar', g.手())!.得, '塔明沙里'); assert.ok(有件(g.我, '塔明沙里')); assert.equal(水下事('沉:flordelamar', g.手()), null); assert.ok(!还有剑(g.我, '沉:flordelamar'));
  g.点('巴达维亚/kezhan', '短剑'); assert.ok(!有件(g.我, '塔明沙里')); assert.equal(水下事('沉:flordelamar', g.手()), null, '还了就没有第二把'); g.点('巴达维亚/kezhan', '讲古');
});

test('星盘：两头的账都看过，抄下来给卡塔琳娜；收了封口银子就没有星盘', () => {
  const 走 = () => { const g = 开局(); assert.ok(!g.有('加的斯/aduana', '保单')); g.点('加的斯/atarazana', '什么账'); g.点('韦拉克鲁斯/yinku', '报沉的银船'); g.点('加的斯/aduana', '保单'); return g; };
  const 她说 = (q: ReturnType<typeof 开局>, 处: string, 题: string) => q.谁(处, 'imp-catalina')?.话题.some((t) => t.题.includes(题)); assert.ok(她说(开局(), '加的斯/atarazana', '什么账') && 她说(开局(), '里斯本/ribeira-das-naus', '什么账'));
  const g = 走(); g.点('加的斯/aduana', '抄下来'); assert.ok(她说(g, '萨尔瓦多/tiepu', '抄来的那页')); assert.ok(g.点('萨尔瓦多/tiepu', '抄来的那页').得 === '星盘'); assert.ok(有件(g.我, '星盘')); assert.equal(g.我.银, 1000); assert.ok(!g.有('加的斯/aduana', '抄下来') && !g.有('加的斯/aduana', '收下银子'));
  const 坏 = 走(); 坏.点('加的斯/aduana', '收下银子'); assert.equal(坏.我.银, 1180); 坏.点('里斯本/ribeira-das-naus', '什么也没有查到'); assert.ok(!有件(坏.我, '星盘')); assert.ok(!坏.谁('加的斯/atarazana', 'imp-catalina')!.话题.some((t) => t.标 === '旧账'));
});

test('石子海图：住满一季，太平洋的岛都到了海图上；夏威夷的斗篷是白送一箱铁托你看着的，也还得回去', () => {
  const g = 开局(['铁']); assert.equal(g.点('岛:tahiti', '学着看').住, 1); assert.ok(有件(g.我, '石子海图')); for (const id of ['guam', 'hawaii', 'rapanui', 'galapagos', 'tahiti']) assert.ok(g.我.见![`听:岛:${id}`], id); assert.ok(!g.我.见!['听:岛:malta'] && !g.我.见!['听:岛:ternate']);
  assert.ok(!g.有('岛:hawaii', '送的东西')); g.点('岛:hawaii', '一箱铁'); assert.equal(g.我.舱.length, 0); 带上(g.我, '羽毛斗篷'); assert.ok(带着(g.我, '羽毛斗篷'));
  for (const id of 本事.太平洋岛) { g.点(`岛:${id}`, '送的东西'); assert.ok(!g.有(`岛:${id}`, '送的东西'), '一季一回'); } assert.equal(g.我.舱.length, 4); assert.ok(g.我.舱.every((q) => 是货(q.物)));
  g.点('岛:hawaii', '还给首领'); assert.ok(!有件(g.我, '羽毛斗篷')); assert.equal(g.我.身!.身, '红披风'); g.过(1); assert.ok(g.有('岛:hawaii', '送的东西') && !g.有('岛:guam', '送的东西')); assert.ok(!g.有('岛:hawaii', '一箱铁'));
});

test('手抄本：抄满两季才交得了；带着它，庙堂、书院、印坊的人肯讲行市，摘下来就不讲', () => {
  const g = 开局(); g.点('摩卡/qingzhensi', '抄什么书'); assert.ok(!g.有('摩卡/qingzhensi', '交给他')); 办事('抄书/交书', g.手()); assert.ok(!有件(g.我, '手抄本')); g.过(2); g.点('摩卡/qingzhensi', '交给他'); assert.ok(有件(g.我, '手抄本') && !有件(g.我, '待抄的书'));
  for (const 处 of ['泉州/shuyuan', '阿姆斯特丹/yinfang', '伦敦/paul']) assert.ok(g.有(处, '过了沙漠'), 处); assert.ok(!g.有('泉州/jiulou', '过了沙漠')); 得件(g.我, '香灰袋'); 带上(g.我, '香灰袋'); assert.ok(!g.有('伦敦/paul', '过了沙漠'));
});

test('每样本事都要带在身上才管用；浪、海盗、打输都拿不走托付和传奇', () => {
  const 对: [string, (我: 玩) => boolean][] = [['香灰袋', 本事.有蓝火], ['浪平', 本事.压得住浪], ['星盘', 本事.不偏航], ['寒鸦', 本事.有人认得], ['偏针秘记', 本事.看得见影子], ['济州老珠', 本事.不空手], ['锯齿银币', 本事.银币合上了], ['手抄本', 本事.读书人信得过], ['羽毛斗篷', (我) => 本事.是客人(我, 'guam')]];
  for (const [名, 有] of 对) { const { 我 } = 开局(); assert.ok(!有(我), 名); 得件(我, 名); 带上(我, 名); assert.ok(有(我), 名); for (const k of ['手', '身', '怀'] as const) if (我.身![k] === 名) { delete 我.身![k]; 我.挂!.push(名); } assert.ok(!有(我), `${名} 挂在墙上也管用了`); }
  assert.ok(手上({ 身: { 手: '塔明沙里' } }).再站 && !手上({ 身: { 手: '旧腰剑' } }).再站);
  const g = 开局(); for (const 名 of ['旧船尾木板', '剪边银币', '女修士的诗册']) g.我.舱.push({ 物: 名, 本: 0, 托: 名 }); 得件(g.我, '寒鸦'); 带上(g.我, '寒鸦'); g.我.银 = 0;
  assert.equal(浪卷(g.我.舱, 0.5), null); assert.equal(要什么(g.我, () => 50), null); for (let i = 0; i < 5; i++) 输账(g.我, 船长们[0]!, true, () => 50); assert.ok(带着(g.我, '寒鸦')); assert.equal(g.我.舱.length, 3);
  for (let i = 0; i < 40; i++) { const q = 本事.多潜一会儿(`沉:${i},7`); assert.ok(q.有 >= 8 && q.有 < 22 && q.话.length > 10); }
});

test('线索：每件传奇至少三座城有人说起，真的听得到；开了头就不再说；不报完成了几件', () => {
  for (const q of 线索) {
    assert.ok(物件本体[q.物]?.类 === '传奇', q.物); const 城 = Object.keys(q.句); assert.ok(城.length >= 3, q.物);
    for (const c of 城) {
      const 楼 = 港(c).buildings.filter((b) => b.name && (b.kind === 'tavern' || b.id === 城们[c]!.栈)).map((b) => String(b.id)); assert.ok(楼.length, c);
      const 句们 = 线索.filter((k) => k.句[c]).map((k) => k.句[c]); for (let i = 0; i < 12; i++) { const h = 开局(); h.过(i); for (const id of 楼) assert.ok(h.话们(`${c}/${id}`).some((t) => 句们.includes(t.答)), `${c}/${id} 第 ${i} 季没人说起海上的事`); }
      const g = 开局(), 听到 = () => { for (let i = 0; i < 12; i++) { for (const id of 楼) if (g.话们(`${c}/${id}`).some((t) => t.答 === q.句[c])) return true; g.过(1); } return false; };
      assert.ok(听到(), `${c} 听不到${q.物}`); g.我.事迹 = { [q.桩]: { 步: '开了头', 季: 100 } }; assert.ok(!听到(), `${c} 还在说${q.物}`);
    }
  }
  assert.ok(线索.filter((q) => q.句.泉州).length >= 2, '人人从泉州开局，出门前总要听到一两句');
  const 传奇们 = Object.keys(物件本体).filter((k) => 物件本体[k]!.类 === '传奇'); for (const k of 传奇们) if (!['红披风', '香灰袋', '锯齿银币'].includes(k)) assert.ok(线索.some((q) => q.物 === k), k);
});

test('船在海上的时候，世界还停在出港那一季：岛上、路上照船上的日子算', () => {
  const g = 开局(['粮食', '木材', '铁']); let 船 = 100; const 手 = () => ({ ...g.手(), 季: 船 }), 岛 = (id: string) => 岛上事({ 岛: id, 季: 船, 我: g.我, 世: g.世 }).flatMap((q) => q.话题), 做 = (id: string, 题: string) => { const t = 岛(id).find((q) => q.题.includes(题)); assert.ok(t, `${id} 第 ${船} 季没有「${题}」`); return t.办 ? 办事(t.办, 手())! : { 答: t.答 }; };
  assert.ok(岛('miyako').length && !岛('socotra').length); 做('miyako', '下礁石'); 船 = 101; assert.ok(!岛('miyako').length); 做('socotra', '划过去'); 做('socotra', '一箱粮食'); assert.ok(有件(g.我, '寒鸦')); assert.equal(g.我.事迹!.寒鸦!.季, 101);
  做('hawaii', '一箱铁'); 带上(g.我, '羽毛斗篷'); 做('guam', '送的东西'); assert.ok(!岛('guam').some((t) => t.题.includes('送的东西'))); 船 = 102; 做('guam', '送的东西'); 船 = 103; 做('tahiti', '学着看'); assert.equal(g.世.季, 100);
  g.我.舱 = []; 办事('活咖啡苗/起', 手()); if (!拿着(g, '活咖啡苗')) { g.我.舱.push({ 物: '活咖啡苗', 本: 0, 托: '活咖啡苗' }); g.我.事迹!.活咖啡苗 = { 步: '接了', 季: 船 }; } assert.equal(路上事(手()), null); 船 = 104; assert.ok(路上事(手())); 船 = 105; assert.equal(路上事(手()), null);
});

test('写给玩家看的话：不带公元年份和阿拉伯数字，图都有，标的收付和真的对得上', () => {
  const 文 = JSON.stringify(线索) + readFileSync(new URL('../src/命运/轶闻/托付.ts', import.meta.url), 'utf8').match(/答: '[^']*'/g)!.join('') + readFileSync(new URL('../src/命运/轶闻/身世.ts', import.meta.url), 'utf8').match(/[‘“][^”’]*[”’]/g)!.join('');
  assert.ok(!/\d/.test(文), 文.match(/.{8}\d.{8}/)?.[0] ?? ''); assert.deepEqual([12, 30, 45, 60, 105, 140, 240, 7, 200].map(数), ['十二', '三十', '四十五', '六十', '一百零五', '一百四十', '二百四十', '七', '二百']);
  for (const [k, q] of Object.entries(物件本体)) if (q!.类 === '托付' || q!.类 === '传奇') { assert.ok(有图(k), k); assert.ok(q!.出自 && q!.出自谁手 && q!.渴望, k); }
  for (const 岛 of ['bermuda', 'socotra', 'karimata', 'ambon', 'jeju', 'miyako', 'tahiti', 'hawaii']) assert.ok(岛们[岛], 岛); assert.ok(名沉船.flordelamar);
});

test('乱点一万下：舱不超、银子不成负的、传奇不会有两件、什么都不会凭空多出来', () => {
  let 种 = 7; const 掷 = (n: number) => { 种 = (Math.imul(种, 1103515245) + 12345) >>> 0; return (种 >>> 8) % n; };
  const 键们 = 轶闻们.filter((q) => q.id !== '孤品' && q.id !== '兵器铺').flatMap((q) => Object.keys(q.办).map((k) => `${q.id}/${k}`)); assert.ok(键们.length > 60);
  const 城单 = Object.keys(城们);
  for (let 局 = 0; 局 < 20; 局++) {
    const g = 开局(['铁', '粮食', '木材'], 80); let 最多 = 0;
    for (let i = 0; i < 500; i++) {
      if (掷(6) === 0) g.过(1); if (掷(5) === 0) g.我.在 = 城单[掷(城单.length)]!; if (掷(9) === 0) g.我.舱 = g.我.舱.filter((q) => q.托).concat(掷(2) ? [{ 物: '铁', 本: 5 }] : []); if (掷(20) === 0) 水下事('沉:flordelamar', g.手());
      办事(键们[掷(键们.length)]!, g.手()); assert.ok(g.我.舱.length <= 6 && g.我.银 >= 0);
      const 全 = [...Object.values(g.我.身!), ...g.我.挂!]; assert.equal(new Set(全).size, 全.length, '有两件一样的'); assert.ok(全.every((k) => 物件本体[k!])); 最多 = Math.max(最多, g.我.银);
    }
    assert.ok(最多 < 80 + 1700, `银子涨到了 ${最多}`);
  }
});

test('岛上八处的画像：图和岛一一对上，没有画了没人用的，故事点了名的岛上真有', () => {
  const 画着 = readdirSync(new URL('../public/interiors/isles/', import.meta.url)).filter((f) => f.endsWith('.webp')).map((f) => f.slice(0, -5)).sort();
  assert.deepEqual(Object.values(岛们).flatMap((q) => q.像 ?? []).sort(), 画着); assert.equal(画着.length, 9);
  const 源 = readFileSync(new URL('../src/命运/轶闻/托付.ts', import.meta.url), 'utf8') + readFileSync(new URL('../src/命运/轶闻/传奇.ts', import.meta.url), 'utf8');
  const 点名 = [...源.matchAll(/处: '岛:(\w+)'[^\n]*?露面: '([\w-]+)'/g)].map((m) => `${m[1]} ${m[2]}`), 另备 = Object.entries(岛们).flatMap(([id, q]) => (q.像 ?? []).slice(1).map((x) => `${id} ${x}`));
  assert.deepEqual(点名.sort(), 另备.sort()); assert.deepEqual(点名, ['ambon ambon-book']);
});

test('岛上五位：故事里露了脸才看得见，别人答话时不顶着他的脸', () => {
  const g = 开局(['粮食', '木材', '铁']), 在场 = (id: string) => g.岛(id).some((q) => q.露面), 他答 = (id: string, 题: string) => { const t = g.岛(id).flatMap((q) => q.话题).find((q) => q.题.includes(题)); assert.ok(t, `${id} 没有「${题}」`); return !!t.露面; };
  到(g, 1); assert.ok(!在场('socotra'), '还没划过去，看不见人'); assert.ok(他答('socotra', '划过去')); g.点('岛:socotra', '划过去'); assert.ok(在场('socotra') && 他答('socotra', '一箱粮食')); g.点('岛:socotra', '一箱粮食'); assert.ok(!在场('socotra'), '他走了');
  assert.ok(!在场('karimata'), '背对着你'); assert.ok(他答('karimata', '叫他一声')); g.点('岛:karimata', '叫他一声'); assert.ok(在场('karimata') && 他答('karimata', '喝杯茶') && 他答('karimata', '旧腰剑'));
  g.点('泉州/cipu', '粗陶罐'); assert.ok(!他答('karimata', '粗陶罐'), '罐子是长老收的');
  assert.ok(在场('tahiti') && 他答('tahiti', '学着看')); assert.ok(!在场('hawaii'), '斗篷还在他肩上，跟画对不上'); assert.ok(他答('hawaii', '一箱铁')); g.点('岛:hawaii', '一箱铁'); assert.ok(在场('hawaii')); 带上(g.我, '羽毛斗篷');
  assert.ok(!他答('hawaii', '送的东西') && !他答('tahiti', '送的东西') && !在场('guam')); assert.ok(他答('hawaii', '还给首领')); g.点('岛:hawaii', '还给首领'); assert.ok(在场('hawaii'));
  得件(g.我, '割鲍小刀'); assert.ok(!在场('jeju') && 他答('jeju', '小刀')); g.点('岛:jeju', '小刀'); g.过(1); assert.ok(他答('jeju', '看看婆婆')); assert.ok(!g.岛('miyako').some((q) => q.露面));
});

test('安汶、宫古、百慕大：老先生一上岸就看得见，书印成了换成父女俩那张；船长和婆婆只在那一刻露面', () => {
  const 开 = (货?: string[]) => { const g = 开局(货); return { g, 在场: (id: string) => g.岛(id).find((q) => q.露面)?.露面, 他答: (id: string, 题: string) => { const t = g.岛(id).flatMap((q) => q.话题).find((q) => q.题.includes(题)); assert.ok(t, `${id} 没有「${题}」`); return t.露面; } }; };
  const 印 = 开(); assert.equal(印.在场('ambon'), true); assert.equal(印.他答('ambon', '老先生'), true); 印.g.点('岛:ambon', '老先生'); assert.ok(!印.在场('ambon'), '出了门就不在眼前了');
  印.g.点('阿姆斯特丹/yinfang', '锡筒'); 印.g.过(2); assert.equal(印.他答('ambon', '木屋'), 'ambon-book');
  const 扣 = 开(); 扣.g.点('岛:ambon', '老先生'); 扣.g.点('巴达维亚/shizheng', '锡筒'); 扣.g.过(2); assert.equal(扣.他答('ambon', '木屋'), true);
  const 船 = 开(); assert.ok(!船.在场('bermuda'), '远远看见的是船，不是他'); assert.equal(船.他答('bermuda', '喝那位船长'), true); assert.ok(!船.他答('bermuda', '撬一块'), '摸黑去的，谁也没碰见');
  const 礁 = 开(); 到(礁.g, 0); assert.ok(!礁.在场('miyako')); assert.equal(礁.他答('miyako', '下礁石'), true);
});
