// 室内场景纯逻辑测试：11 地域主题、8 建筑功能、各港全覆盖、背景覆写优先级、重要 NPC 注册、请客情报、埃尔米纳禁提检查。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { 城们 } from '../src/命运/城.ts';
import { 异乡人, 港套表 } from '../src/命运/室内/港套.ts';
import { 城图册, 已画人像, 换角度, 收集图册资源 } from '../src/命运/室内/图册.ts';
import { 取灯位, 有灯的画 } from '../src/命运/室内/灯位.ts';
import { 画女像 } from '../src/命运/室内/女像.ts';
import {
  地域主题,
  辨功能,
  辨饮品子类,
  解析背景,
  注册背景覆写,
  清除背景覆写,
  规风格,
  楼风格,
} from '../src/命运/室内/主题.ts';
import {
  构室,
  算请客情报,
  注册重要人物,
  移除重要人物,
  重置重要人物,
  待画重要人物,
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

test('全部 16 种地域风格都有完整主题与三档饮品菜单', () => {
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
    'korean',
    'ryukyuan',
    'malay',
    'newworld',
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

test('三级背景覆写优先级：手动覆写(城/楼id > 城:功能 > 风格:功能) > 图册插画 > 港套插画 > 默认生成', () => {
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
  assert.deepEqual(解析背景(长崎推), { 方式: '图片', 址: 'interiors/japanese/tavern.webp' });

  const 未知推 = 造推演('无名小岛', { id: 'jiuwu', kind: 'tavern', name: '小酒棚' }, 'japanese', []);
  assert.equal(解析背景(未知推).方式, '生成');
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
  for (const npc of ['chen-sanye', 'lorenzo', 'vanderbeek', 'marco', 'hassan']) 验(`interiors/npcs/${npc}.webp`);
});

/** 走遍每座城每一扇能进的门 */
function 走遍各门(看: (城: string, b: { id: string; name?: string }, 室: ReturnType<typeof 构室>) => void) {
  for (const [城, 定] of Object.entries(城们)) {
    const 港 = JSON.parse(
      readFileSync(new URL(`../src/content/ports/${定.港}.json`, import.meta.url), 'utf8'),
    ) as { style?: string; buildings: { id: string; kind: string; name?: string; style?: string }[] };
    const 港风格 = 规风格(港.style);
    const 重要楼 = new Set([...Object.keys(定.铺), 定.栈]);
    for (const b of 港.buildings) {
      if (!重要楼.has(b.id) && !(b.name && 可入类.has(b.kind))) continue;
      看(城, b, 构室(造推演(城, { id: b.id, kind: b.kind, name: b.name ?? '', style: b.style }, 港风格, 定.铺[b.id] ?? [])));
    }
  }
}

test('所有城里可进入建筑都有手绘背景，用到的图都真实存在', () => {
  const 验文件 = new Set<string>(收集图册资源());
  走遍各门((城, b, 室) => {
    assert.equal(室.背景.方式, '图片', `${城}/${b.id} (${b.name}) 背景应为图片`);
    if (室.背景.方式 === '图片') 验文件.add(室.背景.址);
    for (const 人 of 室.人物们) if (人.立绘.方式 === '图片') 验文件.add(人.立绘.址);
  });
  for (const rel of 验文件) {
    const st = statSync(new URL(`../public/${rel}`, import.meta.url));
    assert.ok(st.size > 5000, `${rel} 文件缺失或过小 (${st.size})`);
  }
});

test('掌柜的脸合当地：没有本地画像就用像素像，不借别处的人；同屋不会有两张一样的脸', () => {
  const 遇到的外乡脸 = new Set<string>();
  const 荷兰人的 = new Set(['长崎/chudao', '埃尔米纳/baolei', '巴达维亚/shizheng', '巴达维亚/gangwu', '巴达维亚/chuanchang', '巴达维亚/jiaotang']);
  const 谁的脸 = new Map<string, string>();
  走遍各门((城, b, 室) => {
    const 主 = 室.人物们[0]!.立绘;
    if (主.方式 === '图片') {
      const 来自 = 主.址.split('/')[1]!;
      const { 区, 商 } = 城图册[城]!;
      // 维达和埃尔米纳同一片海岸，摆摊的共用一套画像；头人、守庙人、数贝壳的另画
      const 同岸 = 商 === 'sahel' && 来自 === 'sahel' && !['官署', '庙堂', '钱庄'].includes(室.功能);
      const 本地 = 来自 === (区 === 'arabian' ? 'aleppo' : 区) || 主.址.startsWith(`interiors/npcs/trade/${商}-`) || 同岸;
      if (!本地) {
        const 华人的 = ['huaren', 'balian', 'cihang', 'tanghang', 'ba-7', 'ba-9'].includes(b.id);
        const 同道 =
          (/清真寺/.test(b.name ?? '') && (来自 === 'ottoman' || 来自 === 'aleppo')) || // 印度的教长
          (城 === '马尼拉' && 来自 === 'iberian') || // 西班牙的官、神父和船匠
          (区 === 'newworld' && 主.址 === 'interiors/london/npc-shop.webp') || // 英国来的布商、烟草商
          主.址 === 'interiors/italian/npc-orthodox.webp'; // 希腊神父
        assert.ok(异乡人[`${城}/${b.id}`] || 华人的 || 荷兰人的.has(`${城}/${b.id}`) || 同道, `${城}/${b.name} 借了 ${来自} 的脸`);
        遇到的外乡脸.add(`${城}/${b.id}`);
      }
    }
    // 同城同名是同一个人，走进哪扇门都得是同一张脸
    const 人 = `${城}/${室.人物们[0]!.名字}`, 址 = 主.方式 === '图片' ? 主.址 : '像素';
    assert.equal(谁的脸.get(人) ?? 址, 址, `${人} 有两张脸`);
    谁的脸.set(人, 址);
    const 脸 = 室.人物们.flatMap((p) => (p.立绘.方式 === '图片' ? [p.立绘.址] : []));
    assert.equal(new Set(脸).size, 脸.length, `${城}/${b.name} 有两个人同一张脸`);
  });
  assert.ok(遇到的外乡脸.has('巴达维亚/guanyin') && 遇到的外乡脸.has('苏拉特/shangguan'));
});

test('画好的人像都登记在册，登记的都真有图', () => {
  const 根 = new URL('../public/interiors/', import.meta.url);
  const 有 = readdirSync(根, { recursive: true, encoding: 'utf8' })
    .map((p) => `interiors/${p.replaceAll('\\', '/').normalize('NFC')}`)
    .filter((p) => p.endsWith('.webp') && (/\/npc-/.test(p) || p.startsWith('interiors/npcs/')));
  assert.deepEqual(有.sort(), [...已画人像].sort());
});

test('新画的掌柜都站在自己那一行的铺子里，没有画好了却没人用的', () => {
  const 用过 = new Set<string>(), 脸 = new Map<string, string>();
  走遍各门((城, b, 室) => {
    for (const p of 室.人物们) if (p.立绘.方式 === '图片') 用过.add(p.立绘.址);
    const 主 = 室.人物们[0]!.立绘;
    脸.set(`${城}/${b.id}`, 主.方式 === '图片' ? 主.址.replace(/^interiors\/|\.webp$/g, '') : '像素');
  });
  for (const 区 of ['newworld', 'swahili', 'malay', 'egypt', 'tunis', 'angola', 'benin', 'americas', 'korean', 'ryukyuan', 'fujian'])
    for (const 像 of 已画人像) if (像.startsWith(`interiors/${区}/`)) assert.ok(用过.has(像), `${像} 没人用`);
  // 拿象牙的卖象牙，拿珊瑚的卖珊瑚，拿斧头的卖铁器，端着米饭的管米
  for (const [处, 像] of Object.entries({
    '罗安达/xiangya': 'angola/npc-shop', '罗安达/zahuo': 'angola/npc-curios', '罗安达/yanyan': 'angola/npc-salt', '罗安达/qianzhuang': 'angola/npc-bank', '蒙巴萨/xiangya': 'swahili/npc-shop', '蒙巴萨/bupu': 'indian/npc-shop',
    '桑给巴尔/xiangya': 'swahili/npc-shop', '桑给巴尔/kadian': 'swahili/npc-spice', '桑给巴尔/shuzhi': 'swahili/npc-resin', '开罗/kafei': 'egypt/npc-shop', '开罗/hanhali': 'egypt/npc-cloth', '开罗/zaofang': 'egypt/npc-soap',
    '突尼斯/shanhu': 'tunis/npc-shop', '突尼斯/hongmao': 'tunis/npc-chechia', '突尼斯/simao': 'tunis/npc-silk', '达尔文/tiebu': 'malay/npc-shop', '达尔文/mipeng': 'malay/npc-tavern', '达尔文/haishen': 'malay/npc-trepang', '达尔文/beike': 'malay/npc-pearl',
    '那霸/heitang': 'ryukyuan/npc-sugar', '那霸/tanghuo': 'ryukyuan/npc-curios', '那霸/tiemu': 'ryukyuan/npc-forge', '鹿儿岛/liuqiuguan': 'ryukyuan/npc-envoy',
    '釜山/kaishi': 'korean/npc-forge', '釜山/sihang': 'korean/npc-silk', '釜山/mianbu': 'korean/npc-cloth', '釜山/jiumu': 'korean/npc-tavern',
    '利马/qiqia': 'americas/npc-chicha', '累西腓/jiuguan': 'americas/npc-tavern', '广州/huaisheng': 'fujian/npc-imam',
    '波士顿/tiejiang': 'npcs/trade/eu-blacksmith', '波士顿/buhang': 'london/npc-shop', '纽约/tiepu': 'newworld/npc-shop', '维达/jiupeng': 'sahel/npc-tavern',
  })) assert.equal(脸.get(处), 像, 处);
});

test('还没有画像的重要人物不登场；画好的只在自己的地盘露面', () => {
  const 待 = new Set(待画重要人物.map((p) => p.id));
  for (const p of 待画重要人物) assert.ok(p.立绘.方式 === '图片' && !已画人像.has(p.立绘.址));
  const 露面 = new Map<string, Set<string>>();
  走遍各门((城, b, 室) => {
    for (const 人 of 室.人物们) {
      assert.ok(!待.has(人.id), `${城}/${b.name} 不该有 ${人.名字}`);
      if (人.id.startsWith('imp-')) 露面.set(人.id, (露面.get(人.id) ?? new Set()).add(城));
    }
  });
  // 锁国年间日本人不许出海；夸梅是埃尔米纳的长老
  assert.deepEqual([...(露面.get('imp-yoshio') ?? [])], ['长崎']);
  assert.deepEqual([...(露面.get('imp-kwame') ?? [])], ['埃尔米纳']);
  assert.ok(露面.get('imp-catalina')?.has('哈瓦那') && 露面.get('imp-sigurd')?.has('斯德哥尔摩'));
  assert.ok(!露面.get('imp-catalina')!.has('埃尔米纳'));
});

test('掌柜名字里没有拿称谓当名字的', () => {
  走遍各门((城, b, 室) => {
    const 名 = 室.人物们[0]!.名字;
    assert.doesNotMatch(名, /掌柜|老爷|先生|船长|师傅|老大|大叔|老兄|老爹/, `${城}/${b.name} 掌柜叫「${名}」`);
  });
  const 见 = new Set(Object.values(港套表).flatMap((套) => Object.values(套.角色).map((人) => 人.名字)));
  for (const [处, 人] of Object.entries(异乡人)) {
    assert.ok(!见.has(人.名字), `${处} 的「${人.名字}」重名`);
    见.add(人.名字);
  }
});

test('同城不同行当商铺的背景全部彼此区分，本地画像也有行当分流', () => {
  const 测区分 = (城: string, ids: string[]) => {
    const 定 = 城们[城]!;
    const 港 = JSON.parse(readFileSync(new URL(`../src/content/ports/${定.港}.json`, import.meta.url), 'utf8')) as {
      style?: string;
      buildings: { id: string; kind: string; name?: string; style?: string }[];
    };
    const 港风 = 规风格(港.style);
    const 背景集 = new Set<string>();
    const 立绘集 = new Set<string>();
    for (const id of ids) {
      const b = 港.buildings.find((x) => x.id === id)!;
      const 室 = 构室(造推演(城, { id: b.id, kind: b.kind, name: b.name ?? '', style: b.style }, 港风, 定.铺[id] ?? []));
      assert.equal(室.背景.方式, '图片');
      assert.equal(室.人物们[0]!.立绘.方式, '图片');
      背景集.add((室.背景 as { 址: string }).址);
      立绘集.add((室.人物们[0]!.立绘 as { 址: string }).址);
    }
    assert.equal(背景集.size, ids.length, `${城} ${ids.join(',')} 背景应各不相同`);
    assert.ok(立绘集.size >= 2, `${城} ${ids.join(',')} 立绘应按行当分流（当前 ${立绘集.size}）`);
  };
  测区分('泉州', ['mianhang', 'chazhuang', 'mipu', 'cipu']);
  测区分('伦敦', ['mianhang', 'buhang', 'bank', 'mipu']);
});

test('跨文化地标建筑匹配专属背景与立绘，没有合适画像的用像素像', () => {
  const 查 = (城: string, id: string, kind: string, name: string, 港风: 风格型, 期望背景: string, 目标立绘: string) => {
    const 室 = 构室(造推演(城, { id, kind, name }, 港风, 城们[城]?.铺[id] ?? []));
    assert.equal((室.背景 as { 址: string }).址, 期望背景, `${城}/${name} 背景`);
    const 像 = 室.人物们[0]!.立绘;
    assert.equal(像.方式 === '图片' ? 像.址 : null, 已画人像.has(目标立绘) ? 目标立绘 : null, `${城}/${name} 立绘`);
  };
  查('巴黎', 'kafei', 'tavern', '普罗科普咖啡馆', 'french', 'interiors/french/coffee.webp', 'interiors/french/npc-tavern.webp');
  查('长崎', 'chawu', 'tavern', '望海茶屋', 'japanese', 'interiors/japanese/teahouse.webp', 'interiors/japanese/npc-tavern.webp');
  查('长崎', 'dera', 'temple', '寺町的佛寺', 'japanese', 'interiors/japanese/buddhist.webp', 'interiors/japanese/npc-monk.webp');
  查('长崎', 'jinja', 'temple', '诹访神社', 'japanese', 'interiors/japanese/temple.webp', 'interiors/japanese/npc-temple.webp');
  查('科孚', 'jiaotang', 'temple', '圣斯皮里东教堂', 'italian', 'interiors/italian/orthodox.webp', 'interiors/italian/npc-orthodox.webp');
  查('里窝那', 'huitang', 'temple', '犹太会堂', 'italian', 'interiors/italian/synagogue.webp', 'interiors/italian/npc-rabbi.webp');
  查('巴达维亚', 'guanyin', 'temple', '观音亭', 'northern', 'interiors/fujian/temple.webp', 'interiors/fujian/npc-temple.webp');
  查('马尼拉', 'chalou', 'tavern', '丝绸街茶楼', 'iberian', 'interiors/fujian/teahouse.webp', 'interiors/fujian/npc-tavern.webp');
  查('马德拉斯', 'qing', 'temple', '清真寺', 'indian', 'interiors/ottoman/temple.webp', 'interiors/ottoman/npc-temple.webp');
  查('马德拉斯', 'miao', 'temple', '湿婆神庙', 'indian', 'interiors/indian/temple.webp', 'interiors/indian/npc-temple.webp');
});

test('苏拉特城堡外形借北欧石堡，进去是本地守备和官署大厅', () => {
  let 见 = false;
  走遍各门((城, b, 室) => {
    if (城 !== '苏拉特' || b.id !== 'chengbao') return;
    见 = true;
    assert.equal(室.功能, '官署');
    assert.equal(室.风格, 'indian');
    assert.equal(楼风格(城, { id: b.id, style: 'northern' }, 'indian'), 'indian', '开门时先换算一遍，也得还是本地样子');
    const 像 = 室.人物们[0]!.立绘;
    assert.ok(像.方式 !== '像素' || 像.风格 === 'indian');
    assert.match(室.人物们[0]!.称呼, /守备/);
    assert.equal(室.背景.方式 === '图片' && 室.背景.址, 'interiors/indian/guild.webp');
  });
  assert.ok(见);
});

test('石拱船坞借集市的拱廊画，进去见到的还是船匠；卖货的集市照旧是商铺', () => {
  assert.equal(辨功能('market', false, '王家船坞'), '船厂');
  assert.equal(辨功能('market', false, '旧船厂'), '船厂');
  assert.equal(辨功能('market', true, '船坞市'), '商铺');
  assert.equal(辨功能('market', false, '糖市'), '商铺');
});

test('女招待没有本地画像时，像素像也是女子；每个地域五种表情都画得出、各不相同', () => {
  // 手绘像一张张补上来，这里只查还没补到的；全补齐了就没有可查的
  for (const [城, 定] of Object.entries(城们)) {
    const 港 = JSON.parse(readFileSync(new URL(`../src/content/ports/${定.港}.json`, import.meta.url), 'utf8'));
    for (const 楼 of 港.buildings as { kind: string; name?: string }[]) {
      if (!['tavern', 'inn'].includes(楼.kind) || !楼.name) continue;
      const 主 = 构室(造推演(城, 楼 as Parameters<typeof 造推演>[1], 规风格(港.style), [])).人物们[0]!;
      if (主.立绘.方式 === '像素') assert.equal(主.立绘.女, true, `${城}/${楼.name} ${主.称呼}`);
    }
  }
  for (const 风 of Object.keys(地域主题) as 风格型[]) {
    const 样 = new Set<string>();
    for (const 情 of ['平常', '笑', '谈', '肃', '微醺'] as const) {
      const p = 画女像(风, '酒保', 7, 情);
      let 指 = '', 实 = 0;
      for (let y = 0; y < 128; y++) for (let x = 0; x < 96; x++) if (p.alpha(x, y)) { 实++; 指 += p.get(x, y).join(); }
      assert.ok(实 > 96 * 128 * 0.25, `${风}/${情} 画得太空`);
      样.add(指);
    }
    assert.equal(样.size, 5, `${风} 有两种表情一模一样`);
  }
});

test('那霸、釜山和怀圣寺用自己的屋子，不借福建、日本和土耳其的', () => {
  const 屋 = new Map<string, string>();
  走遍各门((城, b, 室) => {
    if (室.背景.方式 === '图片') 屋.set(`${城}/${b.id}`, 室.背景.址.replace(/^interiors\/|\.webp$/g, ''));
  });
  for (const [门, 画] of 屋) {
    if (门.startsWith('那霸/')) assert.match(画, /^ryukyuan\//, 门);
    if (门.startsWith('釜山/') && 门 !== '釜山/dongxiang') assert.match(画, /^korean\//, 门);
    if (/^(korean|ryukyuan)\/|^fujian\/mosque/.test(画)) assert.ok(取灯位(`interiors/${画}.webp`).length >= 2, `${画} 没点灯`);
  }
  assert.equal(屋.get('釜山/dongxiang'), 'japanese/buddhist'); // 倭馆里对马人的寺
  assert.equal(屋.get('广州/huaisheng'), 'fujian/mosque');
  assert.equal(屋.get('鹿儿岛/liuqiuguan'), 'ryukyuan/guild');
});

test('灯位都点在真有的画上，坐标落在画里', () => {
  for (const 址 of 有灯的画) {
    assert.ok(statSync(new URL(`../public/${址}`, import.meta.url)).size > 0, 址);
    for (const d of 取灯位(址)) {
      assert.ok(d.x > 0 && d.x < 1 && d.y > 0 && d.y < 1, `${址} ${d.x},${d.y}`);
      assert.ok([1, 2, 3, 4].includes(d.类), `${址} 类 ${d.类}`);
    }
  }
  assert.deepEqual(取灯位('interiors/italian/shipyard.webp'), []);
});

test('同城几家铺子用同一张画时，看的角度各不相同；角度表里没有多余的行', () => {
  const 用过 = new Set<string>();
  for (const [城, 定] of Object.entries(城们)) {
    const 港 = JSON.parse(readFileSync(new URL(`../src/content/ports/${定.港}.json`, import.meta.url), 'utf8'));
    const 见 = new Map<string, string>();
    const 换了: string[] = [];
    for (const [id, 货] of Object.entries(定.铺)) {
      const 楼 = 港.buildings.find((b: { id: string }) => b.id === id);
      if (!楼 || !货.length) continue;
      const 景 = 构室(造推演(城, 楼, 规风格(港.style), 货)).背景;
      if (景.方式 !== '图片') continue;
      const 键 = `${景.址}#${景.角度 ?? 0}`;
      assert.ok(!见.has(键), `${城} ${楼.name} 与 ${见.get(键)} 一模一样`);
      见.set(键, 楼.name);
      if (景.角度) {
        用过.add(`${城}/${id}`);
        换了.push(景.址);
      }
    }
    for (const 址 of 换了) assert.ok(见.has(`${址}#0`), `${城} 有铺子换了角度，可没有别家用 ${址}`);
  }
  assert.deepEqual(Object.keys(换角度).filter((k) => !用过.has(k)), []);
});
