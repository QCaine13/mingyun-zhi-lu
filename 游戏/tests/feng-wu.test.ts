// 城里人的话：每扇有人的门都有自己的招呼，每座城都有听得到的风物，且守住留白、不写会过期的话。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { 城们 } from '../src/命运/城.ts';
import { 港套表, 异乡人 } from '../src/命运/室内/港套.ts';
import { 铺话, 风物们 } from '../src/命运/室内/风物.ts';
import { 行当 } from '../src/命运/行当.ts';
import { 辨功能, 规风格 } from '../src/命运/室内/主题.ts';
import { 构室 } from '../src/命运/室内/人物.ts';
import type { 室内人物, 推演境, 室本体, 室世态 } from '../src/命运/室内/类型.ts';

const 载 = (路: string) => import(new URL(路, import.meta.url).href);
const { default: 本体 } = (await 载('../../世界/经济本体.mjs')) as { default: 室本体 };
const { 起始, 标价 } = (await 载('../../世界/经济.mjs')) as { 起始: (b: 室本体, s: number) => 室世态; 标价: (b: 室本体, p: number) => number };
const 可入 = new Set(['tavern', 'inn', 'shipyard', 'bank', 'guild', 'harbor', 'palace', 'temple', 'warehouse', 'shop', 'market']);
const 功能们 = ['商铺', '酒馆', '客栈', '船厂', '货栈', '钱庄', '官署', '庙堂'];

const 门们: { 城: string; id: string; 名: string; 功能: string; 主: 室内人物; 世: 室世态 }[] = [];
const 走 = (世: 室世态) => Object.entries(城们).flatMap(([城, 定]) => {
  const 港 = JSON.parse(readFileSync(new URL(`../src/content/ports/${定.港}.json`, import.meta.url), 'utf8')) as { style?: string; buildings: { id: string; kind: string; name?: string; style?: string }[] };
  return 港.buildings.flatMap((b) => {
    const 货架 = 定.铺[b.id] ?? [];
    if (!货架.length && b.id !== 定.栈 && !(b.name && 可入.has(b.kind))) return [];
    const kind = b.id === 定.栈 ? 'inn' : b.kind, 功能 = 辨功能(kind, 货架.length > 0, b.name ?? '');
    const 境: 推演境 = { 城, 楼: { id: b.id, kind, name: b.name ?? '', style: b.style }, 港风格: 规风格(b.style ?? 港.style), 功能, 货架, 时辰: 'day', 本体, 世, 我: { 在: 城, 银: 60, 舱: [], 前: {} }, 标价: (c, w) => 标价(本体, 世.价[c]![w]!) };
    return [{ 城, id: b.id, 名: b.name ?? '', 功能, 主: 构室(境).人物们[0]!, 世 }];
  });
});
门们.push(...走(起始(本体, 42)));
if (process.env.MEN) for (const m of 门们) if (!process.env.MEN.trim() || process.env.MEN.includes(m.城)) console.log(`${m.城}/${m.id} ${m.名}｜${m.功能}｜${m.主.称呼} ${m.主.名字}｜${m.主.招呼}｜${m.主.话题.filter((t) => t.id === 'lore').map((t) => t.题 + t.答).join('') || '—'}`);

test('每座城的常驻角色都有自己的招呼，没有两句一样', () => {
  const 见 = new Map<string, string>();
  const 记 = (处: string, 话: string | undefined) => {
    assert.ok(话, `${处} 没有招呼`);
    assert.ok(!见.has(话), `${处} 和 ${见.get(话)} 说了同一句：${话}`);
    见.set(话, 处);
  };
  for (const 城 of Object.keys(城们)) for (const f of 功能们) 记(`${城}:${f}`, 港套表[城]!.角色[f as '商铺'].招呼);
  for (const [处, 人] of Object.entries(异乡人)) 记(处, 人.招呼);
  for (const [处, 话] of Object.entries(铺话)) 记(处, 话);
});

test('铺子的招呼和换了人的门，都真有这扇门，也真说出来了', () => {
  const 有 = new Map(门们.map((m) => [`${m.城}/${m.id}`, m]));
  for (const [处, 话] of [...Object.entries(铺话), ...Object.entries(异乡人).map(([k, 人]) => [k, 人.招呼!] as const)]) {
    assert.ok(有.has(处), `没有这扇门：${处}`);
    assert.ok(有.get(处)!.主.招呼.startsWith(话), `${处} 说的是：${有.get(处)!.主.招呼}`);
  }
});

test('铺子掌柜不说行当的通用话，同城没有两个人叫一个名字', () => {
  const 通用 = new Set(Object.values(行当).map((q) => q.招呼));
  const 见 = new Map<string, string>();
  for (const m of 门们) {
    assert.ok(![...通用].some((话) => m.主.招呼.startsWith(话)), `${m.城}/${m.id} ${m.名} 还在说通用话`);
    const 键 = `${m.城}:${m.主.名字}`;
    // 城里有名有姓的人可以管好几扇门；铺子掌柜一人只守一家
    const 有名有姓 = Object.values(港套表[m.城]!.角色).some((人) => 人.名字 === m.主.名字);
    assert.ok(!见.has(键) || (有名有姓 && 见.get(键) === m.主.称呼), `${键} 既是${见.get(键)}又是${m.主.称呼}`);
    见.set(键, m.主.称呼);
  }
});

test('新教的城里守堂的是牧师，天主教的城里是神父', () => {
  const 新教 = ['伦敦', '布里斯托尔', '利物浦', '阿姆斯特丹', '鹿特丹', '米德尔堡', '斯德哥尔摩', '哥德堡', '里加', '但泽', '柯尼斯堡', '哥本哈根', '卑尔根', '巴达维亚', '波士顿', '纽约', '查尔斯顿', '开普敦'];
  for (const 城 of 新教) assert.match(港套表[城]!.角色.庙堂.称呼, /牧师/, 城);
  for (const 城 of ['巴黎', '南特', '里斯本', '波尔图', '丰沙尔', '加的斯', '马拉加', '巴塞罗那', '威尼斯', '里窝那', '热那亚', '那不勒斯', '扎达尔', '马尼拉', '萨尔瓦多', '哈瓦那', '韦拉克鲁斯', '利马', '卡塔赫纳', '阿卡普尔科', '罗安达']) assert.match(港套表[城]!.角色.庙堂.称呼, /神父/, 城);
});

test('每座城至少两样风物，扇扇听得到，同城不重样', () => {
  assert.deepEqual(Object.keys(风物们).sort(), Object.keys(城们).sort());
  for (const [城, 们] of Object.entries(风物们)) {
    assert.ok(们.length >= 2, 城);
    assert.equal(new Set(们.map((f) => f.题)).size, 们.length, 城);
    for (const f of 们) {
      assert.ok(门们.some((m) => m.城 === 城 && m.主.话题.some((t) => t.id === 'lore' && t.答 === f.答)), `${城}「${f.题}」没有一扇门听得到`);
      assert.ok(f.题.length <= 12 && f.答.length <= 110, `${城}「${f.题}」太长：${f.题.length}/${f.答.length}`);
    }
  }
});

test('新写的话守住留白，也不写会过期的话', () => {
  const 句们 = [...Object.values(港套表).flatMap((套) => Object.values(套.角色).map((人) => 人.招呼!)), ...Object.values(异乡人).map((人) => 人.招呼!), ...Object.values(铺话), ...Object.values(风物们).flat().flatMap((f) => [f.题, f.答])];
  for (const 句 of 句们) assert.doesNotMatch(句, /奴|贩人|黑人|几内亚|种植园|今年|去年|前年|明年|一七〇|1[67]\d\d|巴洛克|文艺复兴/, 句);
});

test('城里出了事，先说事，风物还在；没事不拿太平话凑数', () => {
  const 馆 = (m: { 城: string; 功能: string }) => m.城 === '但泽' && m.功能 === '酒馆';
  assert.deepEqual(门们.find(馆)!.主.话题.map((t) => t.id).filter((x) => x === 'news' || x === 'lore'), ['lore']);
  const 名 = Object.entries((本体 as unknown as { 事: Record<string, { 减口?: unknown }> }).事 ?? {}).find(([, q]) => q.减口)?.[0];
  assert.ok(名, '本体里没有闹疫病的事');
  const 世 = 起始(本体, 42);
  世.事 = [{ 类: 名, 处: '但泽', 剩: 2 }] as unknown as 室世态['事'];
  assert.deepEqual(走(世).find(馆)!.主.话题.map((t) => t.id).filter((x) => x === 'news' || x === 'lore'), ['news', 'lore']);
});
