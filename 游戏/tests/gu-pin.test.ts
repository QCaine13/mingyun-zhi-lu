// 孤品和“有人想要”：听得到、赶得上、晚了就不值钱；银子和东西对得上，不进市场。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { 构室 } from '../src/命运/室内/人物.ts';
import { 辨功能 } from '../src/命运/室内/主题.ts';
import { 办事 } from '../src/命运/轶闻/轶闻.ts';
import { 传闻们, 出价, 几时好, 孤品们, 工钱, 是孤品, 正想要, 记得, type 传闻 } from '../src/命运/轶闻/孤品.ts';
import { 串味, 浪卷, 最贱, 件价, 是货 } from '../src/命运/舱.ts';
import { 找程 } from '../src/命运/地图/航程.ts';
import { 方案 } from '../src/命运/城.ts';
import type { 推演境, 室本体, 室世态, 室玩家 } from '../src/命运/室内/类型.ts';

const 载 = (路径: string) => import(new URL(路径, import.meta.url).href);
const { default: 本体 } = (await 载('../../世界/经济本体.mjs')) as { default: 室本体 };
const { 起始, 过一季, 标价 } = (await 载('../../世界/经济.mjs')) as { 起始: (b: 室本体, s: number) => 室世态; 过一季: (b: 室本体, w: 室世态) => 室世态; 标价: (b: 室本体, p: number) => number };
const { 有图 } = (await 载('../src/命运/物件.ts')) as { 有图: (名: string) => boolean };

// 走十五年，每年留一份：消息、行市、天灾都是真的
const 年年: 室世态[] = []; { const 世 = 起始(本体, 5); for (let i = 0; i < 60; i++) { if (i % 4 === 0) 年年.push(structuredClone(世)); 过一季(本体, 世); } }
const 程表 = new Map<string, number>(), 程 = (甲: string, 乙: string): number => { if (甲 === 乙) return 0; const k = `${甲}>${乙}`; if (!程表.has(k)) 程表.set(k, 找程(甲, 乙)!.reduce((和, q) => 和 + 本体.路[q.路]!.几季, 0)); return 程表.get(k)!; };
const 人们 = 孤品们.flatMap(([物, 件]) => 件.渴望.map((人) => ({ 物, 件, 人 })));
const 新人 = (在: string, 天种: number, 多: Partial<室玩家> = {}): 室玩家 => ({ 在, 银: 5000, 舱: [], 前: {}, 天种, ...多 });
const 港们 = new Map<string, { style?: string; buildings: { id: string; kind: string; name?: string; style?: string }[] }>();
const 港 = (城: string) => { if (!港们.has(城)) 港们.set(城, JSON.parse(readFileSync(new URL(`../src/content/ports/${方案[城]!.港}.json`, import.meta.url), 'utf8'))); return 港们.get(城)!; };
const 进 = (我: 室玩家, 世: 室世态, 楼: string) => { const b = 港(我.在).buildings.find((q) => q.id === 楼)!, 货架 = 方案[我.在]!.铺[楼] ?? []; const 境: 推演境 = { 城: 我.在, 楼: { id: 楼, kind: b.kind, name: b.name ?? '', style: b.style }, 港风格: 'chinese', 功能: 辨功能(b.kind, 货架.length > 0, b.name), 货架, 时辰: 'day', 本体, 世, 我, 标价: (c, w) => 标价(本体, 世.价[c]![w]!) }; return 构室(境).人物们[0]!; };
/** 进门、找到这句话、点下去 */
const 点 = (我: 室玩家, 世: 室世态, 楼: string, 题: string): string => { const t = 进(我, 世, 楼).话题.find((q) => q.题.includes(题)); assert.ok(t, `${我.在}/${楼} 没有「${题}」`); if (!t.办) return t.答; const 复 = 办事(t.办, { 我, 世, 季: 世.季, 仓位: 6 }); assert.ok(复 && 复.答.length > 5, 题); return 复.答; };
const 有题 = (我: 室玩家, 世: 室世态, 楼: string, 题: string) => 进(我, 世, 楼).话题.some((q) => q.题.includes(题));
/** 换一局：这户人家这一季正想要（或者正歇着） */
const 找局 = (物: string, 人: (typeof 人们)[number]['人'], 季: number, 合: (q: ReturnType<typeof 正想要>) => boolean) => { for (let 种 = 1; 种 < 4000; 种++) if (合(正想要(物, 人, 种, 季))) return 种; throw new Error(`${物} 没有合适的局`); };

test('十件都对得上：有图，不是货；作坊真卖同行的货；人家真有这扇门；路程是真的', () => {
  assert.equal(孤品们.length, 10); const 坊城 = new Set<string>();
  for (const [物, 件] of 孤品们) {
    assert.ok(有图(物), `${物} 没有图`); assert.ok(!是货(物) && 是孤品(物)); assert.ok(件.同行 in 本体.物, 物); assert.equal(件.渴望.length, 2);
    if (件.作坊) { const { 城, 楼 } = 件.作坊; assert.ok(方案[城]!.铺[楼]!.includes(件.同行), `${物} 的作坊不卖${件.同行}`); assert.ok(!坊城.has(城), `${城} 有两件`); 坊城.add(城); assert.ok(件.样.length > 20); }
    for (const 人 of 件.渴望) {
      assert.ok(人.门.length > 1 && 港(人.城).buildings.find((b) => b.id === 人.楼)?.name?.startsWith(人.门), `${物}：${人.城}的 ${人.楼} 招牌对不上`); assert.ok(人.传.length > 8 && 人.收.length > 15, 物);
      if (件.作坊) assert.equal(程(件.作坊.城, 人.城), 人.程, `${物} 到 ${人.城}，路改过了，程要跟着改`);
      for (const 句 of [人.传, 人.收, 件.话]) assert.doesNotMatch(句, /奴|今年|去年|前年|明年|1[67]\d\d/);
    }
  }
});

test('消息慢慢传：没传到的城说不出，传到了的说的是当时的事；讲旧了酒馆里就没人提', () => {
  let 见过期 = 0;
  for (const 世 of 年年) for (let 种 = 1; 种 < 60; 种++) for (const 此 of ['泉州', '里斯本']) for (const q of 传闻们(世, 新人(此, 种), 此)) {
    const 知 = 世.季 - q.晚; assert.ok(q.始 <= 知, '还没想要，就有人知道了'); assert.ok(正想要(q.物, q.人, 种, 知)); assert.ok(知 - q.始 <= 8);
    if (q.人.城 === 此) assert.equal(q.晚, 0); if (!正想要(q.物, q.人, 种, 世.季)) 见过期++;
  }
  assert.ok(见过期 > 0, '该有传得慢、已经落空的消息');
});

test('世界的骰子每季都在变，谁想要什么不跟着乱：听说的那桩，过了季还在', () => {
  const 世 = structuredClone(年年[2]!), 我 = 新人('泉州', 77), 前 = 传闻们(世, 我, '泉州', true), 种子 = (世 as unknown as { 种子: number }).种子;
  过一季(本体, 世); assert.notEqual((世 as unknown as { 种子: number }).种子, 种子);
  const 后 = 传闻们(世, 我, '泉州', true), 同 = 前.filter((q) => 后.some((p) => p.物 === q.物 && p.人 === q.人 && p.始 === q.始)); assert.ok(前.length > 3 && 同.length >= 前.length - 2, `${前.length} 桩只剩 ${同.length}`);
});

test('听到了直奔着去，多半赶得上头一件；磨蹭两年半，多半晚了', () => {
  let 近 = 0, 近准 = 0, 拖准 = 0; const 走 = (世: 室世态, 我: 室玩家, q: 传闻) => { const 坊 = q.件.作坊!; return Math.max(世.季 + 程(我.在, 坊.城), 几时好(我, q.物)) + 程(坊.城, q.人.城); };
  for (const 世 of 年年) for (const 城 of ['泉州', '伦敦', '里斯本', '君士坦丁堡', '长崎', '巴达维亚']) for (let 种 = 1; 种 < 40; 种++) {
    const 我 = 新人(城, 种 * 977); for (const q of 传闻们(世, 我, 城).slice(0, 2)) { if (!q.件.作坊) continue; const t = 走(世, 我, q), 在 = (季: number) => 正想要(q.物, q.人, 我.天种!, 季)?.始 === q.始; 近++; if (在(t)) 近准++; if (在(t + 10)) 拖准++; }
  }
  assert.ok(近 > 500 && 近准 / 近 > 0.8, `赶得上 ${(近准 / 近).toFixed(2)}`); assert.ok(拖准 / 近 < 0.45, `磨蹭还赶得上 ${(拖准 / 近).toFixed(2)}`);
});

test('开局在泉州，几乎总有一桩听得到', () => {
  const 世 = 年年[0]!; let 无 = 0; for (let 种 = 1; 种 <= 1000; 种++) if (!传闻们(世, 新人('泉州', 种 * 61), '泉州').length) 无++; assert.ok(无 < 15, `一千局里 ${无} 局听不到`);
});

test('头一件最值钱：明显好过同一条路上一箱同行的货；第二件、来晚了都差多了；富的城给得多', () => {
  const 世 = 年年[3]!;
  for (const { 物, 件, 人 } of 人们) {
    const 种 = 找局(物, 人, 世.季, (q) => !!q && 世.季 - q.始 <= 2), 我 = 新人(人.城, 种), 头 = 出价(我, 世, 物, 人);
    const 本 = 工钱(世, 物), 箱 = 件.作坊 ? 标价(本体, 世.价[人.城]![件.同行]!) - 标价(本体, 世.价[件.作坊.城]![件.同行]!) : 0;
    assert.ok(头 - 本 > Math.max(80, 箱 * 2), `${物} 到 ${人.城}：赚 ${头 - 本}，一箱 ${箱}`);
    const 再 = 出价({ ...我, 孤: { 卖: { [`${人.城}/${物}`]: [世.季] } } }, 世, 物, 人); assert.ok(再 < 头 * 0.35 && 再 > 0, `${物} 第二件还值 ${再}/${头}`);
    const 晚 = 出价(新人(人.城, 找局(物, 人, 世.季, (q) => !q)), 世, 物, 人); assert.ok(晚 < 头 * 0.72, `${物} 晚了还值 ${晚}/${头}`);
    const 富 = 出价(我, { ...世, 兴旺: { ...世.兴旺, [人.城]: 1.25 } }, 物, 人), 穷 = 出价(我, { ...世, 兴旺: { ...世.兴旺, [人.城]: 0.8 } }, 物, 人); assert.ok(富 > 穷 * 1.4);
  }
});

test('从头走一遍：泉州听说、请回观音、送到长崎；银子和船舱一两不差', () => {
  const 世 = structuredClone(年年[1]!), [物, 件] = 孤品们.find(([k]) => k === '德化白瓷观音')!, 人 = 件.渴望[0]!;
  const 我 = 新人('泉州', 找局(物, 人, 世.季, (q) => !!q && 世.季 - q.始 >= 2 && 世.季 - q.始 < 5), { 银: 70, 孤: { 出: { [物]: 0 } } });
  assert.match(点(我, 世, 'cipu', '问谁会要'), /长崎有位老妇人/); assert.deepEqual(记得(世, 我).filter((q) => q.城 === '长崎'), [{ 城: '长崎', 物, 门: '寺町的佛寺' }]);
  assert.ok(点(我, 世, 'cipu', '收在里屋').length > 20); const 工 = 工钱(世, 物); 点(我, 世, 'cipu', '请回'); assert.equal(我.银, 70 - 工); assert.deepEqual(我.舱, [{ 物, 本: 工 }]);
  assert.ok(!有题(我, 世, 'cipu', '请回') && 有题(我, 世, 'cipu', '几时做得好'), '隔几季才有下一件');
  过一季(本体, 世); 我.在 = '长崎'; assert.match(点(我, 世, 'dera', '打开给人看看'), /总算有人送来/); const 价 = 出价(我, 世, 物, 人), 前 = 我.银;
  assert.match(进(我, 世, 'dera').话题.find((q) => q.题.includes('让出去'))!.签!, new RegExp(`^${价} 两$`)); assert.equal(点(我, 世, 'dera', '让出去'), 人.收);
  assert.equal(我.银, 前 + 价); assert.deepEqual(我.舱, []); assert.ok(!有题(我, 世, 'dera', '让出去') && !记得(世, 我).some((q) => q.城 === '长崎')); assert.ok(!传闻们(世, 我, '长崎', true).some((q) => q.物 === 物 && q.人 === 人), '刚收过，不会又在找');
});

test('银子不够、船满了、还没做好、东西不在手里：什么也不改', () => {
  const 世 = 年年[1]!, 不变 = (我: 室玩家, 做: string) => { const 前 = JSON.stringify(我); assert.ok(办事(`孤品/${做}`, { 我, 世, 季: 世.季, 仓位: 6 })); assert.equal(JSON.stringify({ ...我, 孤: JSON.parse(前).孤 }), 前, 做); };
  const 好 = { 孤: { 出: { 德化白瓷观音: 0 } } };
  不变(新人('泉州', 3, { ...好, 银: 10 }), '买:德化白瓷观音'); 不变(新人('泉州', 3, { ...好, 舱: Array.from({ length: 6 }, () => ({ 物: '茶', 本: 5 })) }), '买:德化白瓷观音');
  不变(新人('泉州', 3, { 孤: { 出: { 德化白瓷观音: 世.季 + 1 } } }), '买:德化白瓷观音'); 不变(新人('威尼斯', 3, 好), '买:德化白瓷观音'); 不变(新人('长崎', 3), '卖:德化白瓷观音'); 不变(新人('泉州', 3, { 舱: [{ 物: '德化白瓷观音', 本: 50 }] }), '卖:德化白瓷观音');
});

test('想要的人家只说自己那桩，说送到这儿；别处说的有门牌', () => {
  const 世 = 年年[6]!;
  for (const { 物, 件, 人 } of 人们) {
    const 种 = 找局(物, 人, 世.季, (q) => !!q && 世.季 - q.始 < 3), 我 = 新人(人.城, 种), 另 = 人们.find((q) => q.人 !== 人 && q.人.城 === 人.城 && q.人.楼 === 人.楼); if (另) 我.孤 = { 听: { [`${人.城}/${另.物}`]: 正想要(另.物, 另.人, 种, 世.季)?.始 ?? 0 } }; // 一扇门里另有一桩：当作听过了
    assert.equal(进(我, 世, 人.楼).话题.filter((q) => q.题.includes('是不是在寻')).length, 1); const 门里 = 点(我, 世, 人.楼, '是不是在寻'); assert.match(门里, /^“正是。.*送到这儿就成。/); assert.ok(门里.length < 100, 门里);
    assert.ok(!件.渴望.some((k) => k !== 人 && 门里.includes(k.传))); assert.ok(记得(世, 我).some((q) => q.城 === 人.城 && q.物 === 物 && q.门 === 人.门));
    const 外 = 办事(`孤品/问:${物}`, { 我, 世, 季: 世.季, 仓位: 6 }) as { 答: string }; assert.ok(外.答.includes(`送到${人.门}就成`)); assert.doesNotMatch(外.答, /城里宫里|的的/);
  }
});

test('酒馆一季只讲一桩新鲜的，讲过的不再讲；带着孤品能问谁想要它', () => {
  const 世 = structuredClone(年年[2]!), 我 = 新人('泉州', [...Array(500).keys()].find((k) => k > 0 && 传闻们(世, 新人('泉州', k), '泉州').length >= 3)!), 听 = new Set<string>();
  听.add(点(我, 世, 'jiulou', '寻稀罕东西')); assert.ok(!有题(我, 世, 'jiulou', '寻稀罕东西') && !有题(我, 世, 'kezhan', '寻稀罕东西'), '这一季问过了');
  过一季(本体, 世); if (有题(我, 世, 'kezhan', '寻稀罕东西')) { const 句 = 点(我, 世, 'kezhan', '寻稀罕东西'); assert.ok(!听.has(句)); }
  assert.ok(!有题(我, 世, 'jiulou', '问谁想要')); 我.舱.push({ 物: '等身大镜', 本: 160 }); assert.ok(点(我, 世, 'jiulou', '问谁想要「等身大镜」').length > 10);
});

test('老存档没有这几栏，每扇门照样进得去，听得到，也买得到', () => {
  const 世 = 年年[0]!, 我: 室玩家 = { 在: '泉州', 银: 60, 舱: [], 前: {} };
  for (const { 件, 人 } of 人们) { 我.在 = 人.城; assert.ok(进(我, 世, 人.楼)); if (件.作坊) { 我.在 = 件.作坊.城; assert.ok(进(我, 世, 件.作坊.楼).话题.some((q) => /收在里屋|几时做得好/.test(q.题))); } }
  assert.equal(我.孤, undefined, '看看不算，点了才记');
});

test('龙涎香同舱：茶和绸缎串味，只串一回，折价卖；别的货不受影响', () => {
  const 舱: 室玩家['舱'] = [{ 物: '茶', 本: 9 }, { 物: '铁', 本: 5 }, { 物: '绸缎', 本: 20 }]; assert.deepEqual(串味(舱), []); 舱.push({ 物: '龙涎香', 本: 0 });
  assert.deepEqual(串味(舱), ['茶', '绸缎']); assert.deepEqual(串味(舱), []); assert.deepEqual(舱.map((q) => !!q.味), [true, false, true, false]); assert.equal(件价(舱[0]!, 100), 70); assert.equal(件价(舱[1]!, 100), 100); assert.equal(件价(舱[0]!, 1), 1);
});

test('大浪只卷货：替人带的和孤品卷不走；非扔一箱不可时，扔最不值钱的那箱货', () => {
  const 舱: { 物: string; 味?: true }[] = [{ 物: '龙涎香' }, { 物: '铜' }, { 物: '德化白瓷观音' }, { 物: '茶', 味: true }, { 物: '香灰袋' }];
  const 价 = (物: string) => { assert.ok(是货(物), `${物} 不该去查价`); return { 铜: 22, 茶: 30 }[物]!; };
  assert.equal(最贱(舱, 价)?.物, '茶', '串了味的茶只值二十一两');
  assert.equal(浪卷(舱, 0.99)?.物, '茶'); assert.equal(浪卷(舱, 0)?.物, '铜');
  for (const 掷 of [0, 0.5, 0.999]) assert.equal(浪卷(舱, 掷), null);
  assert.deepEqual(舱.map((q) => q.物), ['龙涎香', '德化白瓷观音', '香灰袋']); assert.equal(最贱(舱, 价), null);
});
