// 室内场景纯逻辑测试：11 地域主题、8 建筑功能、各港全覆盖、背景覆写优先级、重要 NPC 注册、请客情报、埃尔米纳禁提检查。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { 城们 } from '../src/命运/城.ts';
import { 港套表 } from '../src/命运/室内/港套.ts';
import {
  地域主题,
  辨功能,
  辨饮品子类,
  解析背景,
  注册背景覆写,
  清除背景覆写,
  规风格,
} from '../src/命运/室内/主题.ts';
import {
  构室,
  算请客情报,
  注册重要人物,
  移除重要人物,
  重置重要人物,
} from '../src/命运/室内/人物.ts';
import type { 功能型, 风格型, 推演境, 室本体, 室世态 } from '../src/命运/室内/类型.ts';

const 载 = (路径: string) => import(new URL(路径, import.meta.url).href);
const { default: 本体原 } = (await 载('../../世界/经济本体.mjs')) as { default: 室本体 };
const { 起始, 标价 } = (await 载('../../世界/经济.mjs')) as {
  起始: (b: 室本体, s: number) => 室世态;
  标价: (b: 室本体, p: number) => number;
};

const 世 = 起始(本体原, 42);
const 算价 = (城: string, 物: string) => 标价(本体原, 世.价[城]![物]!);

const 造推演 = (
  城: string,
  楼: { id: string; kind: string; name: string; style?: string },
  港风格: 风格型,
  货架: string[],
): 推演境 => ({
  城,
  楼,
  港风格,
  功能: 辨功能(楼.kind, 货架.length > 0, 楼.name),
  货架,
  时辰: 'day',
  本体: 本体原,
  世,
  我: { 在: 城, 银: 100, 舱: [], 前: {} },
  标价: 算价,
});

const 可入类 = new Set([
  'tavern',
  'shipyard',
  'bank',
  'guild',
  'harbor',
  'palace',
  'temple',
  'warehouse',
  'shop',
  'market',
  'inn',
]);

test('全部 12 种地域风格都有完整主题与三档饮品菜单', () => {
  const 风格列表: 风格型[] = [
    'chinese',
    'japanese',
    'english',
    'northern',
    'french',
    'iberian',
    'italian',
    'ottoman',
    'arabian',
    'indian',
    'sahel',
    'swahili',
  ];
  const 功能列表: 功能型[] = ['商铺', '酒馆', '客栈', '船厂', '货栈', '钱庄', '官署', '庙堂'];
  for (const s of 风格列表) {
    const t = 地域主题[s];
    assert.ok(t, s);
    for (const f of 功能列表) assert.ok(t.主理称谓[f], `${s}:${f}`);
    for (const d of ['酒', '茶', '咖啡'] as const) {
      assert.equal(t.饮品菜单[d].length, 3, `${s}:${d}`);
      for (const tier of t.饮品菜单[d]) assert.ok(tier.价 > 0 && tier.名 && tier.饮品);
    }
  }
  assert.equal(辨饮品子类('爱德华咖啡馆', 'english'), '咖啡');
  assert.equal(辨饮品子类('望海茶屋', 'japanese'), '茶');
  assert.equal(辨饮品子类('老酒馆', 'english'), '酒');
  assert.equal(辨饮品子类('咖啡馆', 'arabian'), '咖啡');
});

test('每座港口所有铺子、客栈与具名公共建筑都能构造完整室内场景', () => {
  let 计数 = 0;
  for (const [城, 定] of Object.entries(城们)) {
    const 港 = JSON.parse(
      readFileSync(new URL(`../src/content/ports/${定.港}.json`, import.meta.url), 'utf8'),
    ) as { style?: string; buildings: { id: string; kind: string; name?: string; style?: string }[] };
    const 港风格 = 规风格(港.style);
    const 重要楼 = new Set([...Object.keys(定.铺), 定.栈]);
    for (const b of 港.buildings) {
      if (!重要楼.has(b.id) && !(b.name && 可入类.has(b.kind))) continue;
      const 货架 = 定.铺[b.id] ?? [];
      const 推 = 造推演(城, { id: b.id, kind: b.kind, name: b.name ?? '', style: b.style }, 港风格, 货架);
      const 室 = 构室(推);
      计数++;
      assert.ok(室.楼名.length > 0, `${城}/${b.id} 缺楼名`);
      assert.ok(室.人物们.length >= 1, `${城}/${b.id} 缺人物`);
      assert.ok(室.人物们[0]!.话题.length >= 1, `${城}/${b.id} 缺话题`);
      if (货架.length > 0) {
        assert.ok(室.行动.some((a) => a.种 === '买卖'), `${城}/${b.id} 应有买卖`);
      }
      if (室.功能 === '酒馆' || 室.功能 === '客栈') {
        assert.equal(室.请客菜单.length, 3, `${城}/${b.id} 应有三档请客`);
        assert.ok(室.行动.some((a) => a.种 === '请客'), `${城}/${b.id} 应有请客`);
      }
      if (室.功能 === '客栈') {
        assert.ok(室.行动.some((a) => a.种 === '投宿'), `${城}/${b.id} 应有投宿`);
      }
    }
  }
  assert.ok(计数 > 200, `可进入建筑数量应大于 200，实际 ${计数}`);
});

test('三级背景覆写优先级：手动覆写(城/楼id > 城:功能 > 风格:功能) > 港套插画 > 默认生成', () => {
  清除背景覆写();
  const 泉州推 = 造推演('泉州', { id: 'jiulou', kind: 'tavern', name: '醉仙楼' }, 'chinese', []);
  assert.deepEqual(解析背景(泉州推), { 方式: '图片', 址: 'interiors/fujian/tavern.webp' });

  注册背景覆写('chinese:酒馆', { 方式: '图片', 址: '/bg/style.png' });
  assert.deepEqual(解析背景(泉州推), { 方式: '图片', 址: '/bg/style.png' });

  注册背景覆写('泉州:酒馆', { 方式: '图片', 址: '/bg/city.png' });
  assert.deepEqual(解析背景(泉州推), { 方式: '图片', 址: '/bg/city.png' });

  注册背景覆写('泉州/jiulou', { 方式: '图片', 址: '/bg/building.png' });
  assert.deepEqual(解析背景(泉州推), { 方式: '图片', 址: '/bg/building.png' });

  清除背景覆写('泉州/jiulou');
  assert.deepEqual(解析背景(泉州推), { 方式: '图片', 址: '/bg/city.png' });
  清除背景覆写();
  assert.deepEqual(解析背景(泉州推), { 方式: '图片', 址: 'interiors/fujian/tavern.webp' });

  const 长崎推 = 造推演('长崎', { id: 'jiuwu', kind: 'tavern', name: '居酒屋' }, 'japanese', []);
  assert.equal(解析背景(长崎推).方式, '生成');
});

test('重要 NPC 支持动态注册、图片立绘与移除', () => {
  重置重要人物();
  const 推 = 造推演('泉州', { id: 'jiulou', kind: 'tavern', name: '醉仙楼' }, 'chinese', []);
  const 初 = 构室(推);
  assert.ok(初.人物们.some((p) => p.id === 'imp-chen-sanye'), '泉州酒馆应能遇到陈三爷');
  assert.ok(初.人物们.some((p) => p.id === 'imp-traveling-merchant'), '酒馆应能遇到远洋行商');

  注册重要人物({
    id: 'imp-test-guest',
    称呼: '测试来客',
    名字: '艾伦',
    名: '测试来客 艾伦',
    衔: '外部立绘测试',
    身份: '名士',
    立绘: { 方式: '图片', 址: '/portraits/qsir-portrait.png' },
    在哪: (ctx) => ctx.城 === '泉州' && ctx.功能 === '酒馆',
    招呼: () => '你好，我是动态登场的。',
    话题: () => [{ id: 't1', 题: '问候', 标: '闲谈', 答: '欢迎来到醉仙楼。' }],
  });
  const 后 = 构室(推);
  const 客 = 后.人物们.find((p) => p.id === 'imp-test-guest');
  assert.ok(客);
  assert.equal(客.立绘.方式, '图片');

  移除重要人物('imp-test-guest');
  assert.ok(!构室(推).人物们.some((p) => p.id === 'imp-test-guest'));
  重置重要人物();
});

test('请客喝酒 1/2/3 档情报引擎在多港返回真实内容', () => {
  for (const [城, 港风, id, 名] of [
    ['泉州', 'chinese', 'jiulou', '醉仙楼'],
    ['伦敦', 'english', 'coffee', '爱德华咖啡馆'],
    ['摩卡', 'arabian', 'kafei', '咖啡馆'],
  ] as const) {
    const 推 = 造推演(城, { id, kind: 'tavern', name: 名 }, 港风, []);
    for (const 档 of [1, 2, 3] as const) {
      const 情 = 算请客情报(推, 档);
      assert.ok(情.句.length > 10, `${城} 档${档}`);
    }
  }
});

test('埃尔米纳室内招呼与话题不提及奴隶贸易', () => {
  const 定 = 城们['埃尔米纳']!;
  const 港 = JSON.parse(
    readFileSync(new URL(`../src/content/ports/${定.港}.json`, import.meta.url), 'utf8'),
  ) as { style?: string; buildings: { id: string; kind: string; name?: string; style?: string }[] };
  const 港风格 = 规风格(港.style);
  for (const b of 港.buildings) {
    if (!定.铺[b.id] && b.id !== 定.栈 && !(b.name && 可入类.has(b.kind))) continue;
    const 室 = 构室(造推演('埃尔米纳', { id: b.id, kind: b.kind, name: b.name ?? '', style: b.style }, 港风格, 定.铺[b.id] ?? []));
    for (const p of 室.人物们) {
      assert.ok(!/奴/.test(p.招呼), `埃尔米纳 ${b.id} 招呼不应提奴隶`);
      for (const t of p.话题) {
        assert.ok(!/奴/.test(t.题) && !/奴/.test(t.答), `埃尔米纳 ${b.id} 话题不应提奴隶`);
      }
    }
  }
});

test('每座港口都有独立「称呼 + 名字」阵容且不跨港重名', () => {
  const 功能列表: 功能型[] = ['商铺', '酒馆', '客栈', '船厂', '货栈', '钱庄', '官署', '庙堂'];
  const 已见名字 = new Map<string, string>();
  for (const 城 of Object.keys(城们)) {
    const 套 = 港套表[城];
    assert.ok(套, `${城} 缺少港套配置`);
    for (const f of 功能列表) {
      const 人 = 套.角色[f];
      assert.ok(人?.称呼 && 人?.名字, `${城}:${f} 缺少称呼或名字`);
      const 前 = 已见名字.get(人.名字);
      assert.ok(!前, `名字「${人.名字}」在 ${前} 与 ${城}:${f} 重复`);
      已见名字.set(人.名字, `${城}:${f}`);
    }
  }
});

test('每座港口酒馆与客栈均由女招待接待', () => {
  for (const 城 of Object.keys(城们)) {
    const 套 = 港套表[城]!;
    for (const f of ['酒馆', '客栈'] as const) {
      const 称 = 套.角色[f].称呼;
      assert.ok(/女招待|女郎|女将/.test(称), `${城}:${f} 称呼「${称}」应为女招待/女郎/女将`);
    }
  }
});

test('泉州、伦敦与阿勒颇配置的所有室内背景与立绘 WebP 资源真实存在', () => {
  const 验 = (rel: string) => {
    const p = new URL(`../public/${rel}`, import.meta.url);
    const st = statSync(p);
    assert.ok(st.size > 1000, `${rel} 文件过小或为空 (${st.size})`);
  };
  for (const 城 of ['泉州', '伦敦', '阿勒颇']) {
    const 套 = 港套表[城]!;
    for (const bg of Object.values(套.背景 ?? {})) if (bg) 验(bg);
    for (const bg of Object.values(套.楼背景 ?? {})) if (bg) 验(bg);
    for (const 人 of Object.values(套.角色)) if (人.立绘) 验(人.立绘);
  }
  验('interiors/npcs/chen-sanye.webp');
  验('interiors/npcs/lorenzo.webp');
  验('interiors/npcs/vanderbeek.webp');
  验('interiors/npcs/marco.webp');
  验('interiors/npcs/hassan.webp');
});

test('石拱船坞借集市的拱廊画，进去见到的还是船匠；卖货的集市照旧是商铺', () => {
  assert.equal(辨功能('market', false, '王家船坞'), '船厂');
  assert.equal(辨功能('market', false, '旧船厂'), '船厂');
  assert.equal(辨功能('market', true, '船坞市'), '商铺');
  assert.equal(辨功能('market', false, '糖市'), '商铺');
});
