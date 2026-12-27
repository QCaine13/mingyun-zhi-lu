// 船长单挑：规矩公道、难易有别、每件兵器各有用处、一场总有个完；人和东西都对得上。
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { 开局, 走局, 按, 放, 亮着, 亮出, 舷, 拍, type 局, type 对手性 } from '../src/命运/单挑/规则.ts';
import { 兵器们, 护具们, 手上, 护着, 没护 } from '../src/命运/单挑/兵器.ts';
import { 船长们, 找船长, 船老大 } from '../src/命运/单挑/船长们.ts';
import { 手法们, 胜率 } from '../src/命运/单挑/机器人.ts';
import { 势们, 折中, 拆身, 摆, 换装, 幅 } from '../src/命运/单挑/架势.ts';
import { PixCore } from '../src/art/pixcore.ts';
import { readPngRgba } from '../tools/sprites/png.ts';
import { 是货 } from '../src/命运/舱.ts';
import { 该遇, 遇过, 要什么, 交货, 赢账, 输账, 有旗, 谁的海, 赢过, type 武人 } from '../src/命运/单挑/遇船.ts';
import { 打的们, 件工钱, 折价, 几时打好 } from '../src/命运/轶闻/兵器铺.ts';
import { 办事 } from '../src/命运/轶闻/轶闻.ts';
import { 有件 } from '../src/命运/身上.ts';
import type { 室世态, 室玩家 } from '../src/命运/室内/类型.ts';
import { 方案 } from '../src/命运/城.ts';

const 载 = (路径: string) => import(new URL(路径, import.meta.url).href);
const { default: 本体 } = (await 载('../../世界/经济本体.mjs')) as { default: { 物: Record<string, unknown> } };
const 剑 = 兵器们.旧腰剑!, 易 = 找船长('陈阿鲤')!.性, 难 = 找船长('源次')!.性;
const 图 = (名: string) => readPngRgba(readFileSync(new URL(`../public/sprites/${名}.png`, import.meta.url)));
/** 走到他出招、刀光闪了为止 */
const 等亮 = (q: 局) => { for (let i = 0; i < 1200 && !亮着(q); i++) 走局(q, 拍); assert.ok(亮着(q)); };

test('看清了按对就挡得住，按反了、太早、发呆都要退', () => {
  const 稳: 对手性 = { ...易, 虚: 0, 连: 0, 劈比: 1 };
  let q = 开局(3, 剑, 没护, 稳); 等亮(q); assert.equal(亮出(q), '劈'); assert.equal(按(q, '上'), '挡'); for (let i = 0; i < 20; i++) 走局(q, 拍); assert.equal(q.敌.态, '空'); assert.equal(q.位, 0);
  按(q, '上'); for (let i = 0; i < 30; i++) 走局(q, 拍); assert.equal(q.位, 剑.劈推, '空门里推足');
  q = 开局(3, 剑, 没护, 稳); 等亮(q); 按(q, '下'); for (let i = 0; i < 20; i++) 走局(q, 拍); assert.equal(q.位, -稳.推.劈);
  q = 开局(3, 剑, 没护, 稳); while (q.敌.态 !== '起') 走局(q, 拍); 走局(q, 拍); assert.equal(按(q, '上'), '早'); assert.equal(q.敌.定, null);
  q = 开局(3, 剑, 没护, 稳); for (let i = 0; i < 60 * 30 && !q.果; i++) 走局(q, 拍); assert.equal(q.果, '输', '站着不动，总要被逼下去');
});

test('护着哪边，打哪边就被架住；另一边才打得着', () => {
  for (const 线 of ['上', '下'] as const) for (const 打 of ['上', '下'] as const) { const q = 开局(5, 剑, 没护, 易); q.敌.护 = 线; q.敌.换剩 = 9; q.敌.剩 = 9; 按(q, 打); for (let i = 0; i < 30; i++) 走局(q, 拍); assert.equal(q.位 > 0, 线 !== 打, `${线}${打}`); }
});

test('逼到船舷还有一口气，再挨一下才下水', () => {
  const q = 开局(1, 剑, 没护, { ...难, 劈比: 1, 推: { 劈: 30, 刺: 30, 铳: 30 } }); while (q.位 === 0) 走局(q, 拍);
  assert.equal(q.位, -舷); assert.equal(q.果, null); assert.ok(q.事们.some((e) => e.事 === '靠舷' && e.谁 === '我')); for (let i = 0; i < 1200 && !q.果; i++) 走局(q, 拍); assert.equal(q.果, '输');
});

test('塔明沙里：头一回要下水的时候又站住了，第二回就真下去；别人手里没有这一下', () => {
  const 猛: 对手性 = { ...难, 劈比: 1, 虚: 0, 推: { 劈: 30, 刺: 30, 铳: 30 } }, 剑们 = 手上({ 身: { 手: '塔明沙里' } }), q = 开局(1, 剑们, 没护, 猛); let 站 = 0, 靠 = 0;
  for (let i = 0; i < 6000 && !q.果; i++) { q.事们.length = 0; 走局(q, 拍); for (const e of q.事们) { if (e.事 === '站住') { 站++; assert.equal(q.位, 3 - 舷); } if (e.事 === '靠舷') 靠++; } }
  assert.equal(q.果, '输'); assert.equal(站, 1); assert.equal(靠, 2); for (const [名, 兵] of Object.entries(兵器们)) assert.ok(!兵!.再站, 名);
});

test('同一粒骰子、同样的按法，打出来一模一样；画面卡了也不会替你挨一下', () => {
  const 打 = (dt: number) => { const q = 开局(77, 剑, 没护, 易); for (let t = 0; t < 12 && !q.果; t += dt) 走局(q, dt); return [q.位, q.果, q.rng]; };
  assert.deepEqual(打(1 / 60), 打(1 / 60)); const q = 开局(77, 剑, 没护, 易); 走局(q, 30); assert.ok(q.时 < 0.12);
});

test('难易有别：乱按多半输，看得清的人多半赢；谁也不能一直耗下去', () => {
  for (const 人 of 船长们) {
    const 乱 = 胜率(手法们.乱按, 剑, 没护, 人.性, 200), 常 = 胜率(手法们.常人, 剑, 没护, 人.性, 200), 熟 = 胜率(手法们.熟手, 剑, 没护, 人.性, 200);
    assert.ok(乱.胜 < 0.36, `${人.名} 乱按也赢 ${乱.胜}`); assert.ok(常.胜 > 0.65, `${人.名} 太难 ${常.胜}`); assert.ok(熟.胜 > 0.93, `${人.名} 熟手才 ${熟.胜}`);
    assert.ok(常.秒 > 11 && 常.秒 < 45, `${人.名} 一场 ${常.秒} 秒`); assert.ok(Math.max(乱.久, 常.久, 熟.久) < 90, `${人.名} 最久 ${常.久} 秒`);
  }
  const 新 = 船长们.map((人) => 胜率(手法们.新手, 剑, 没护, 人.性, 200).胜); assert.ok(Math.max(...新) > 0.75 && Math.min(...新) < 0.2, '有好打的，也有难打的');
  assert.ok(胜率(手法们.新手, 剑, 没护, 船老大(0).性, 200).胜 > 0.9); assert.ok(胜率(手法们.新手, 剑, 没护, 船老大(9).性, 200).胜 < 0.6, '船老大会越来越认真');
});

test('每件兵器都比旧腰剑多一样本事，谁也不是样样都强；护具都管用', () => {
  const 平均 = (兵: string, 护 = '', 雨 = 0) => 船长们.reduce((和, 人) => 和 + 胜率(手法们.新手, 兵器们[兵]!, 护具们[护] ?? 没护, 人.性, 120, 雨).胜, 0) / 船长们.length, 底 = 平均('旧腰剑');
  const 们 = Object.keys(兵器们).filter((n) => n !== '旧腰剑').map((n) => [n, 平均(n)] as const);
  for (const [n, k] of 们) assert.ok(k > 底 + 0.02 && k < 底 + 0.38, `${n} ${k.toFixed(2)}，旧腰剑 ${底.toFixed(2)}`);
  assert.ok(平均('堺短筒', '', 0.5) < 平均('堺短筒') - 0.03, '下雨天火绳铳打不响'); assert.ok(Math.abs(平均('里波尔手铳', '', 0.3) - 平均('里波尔手铳')) < 0.02, '小雨不碍事');
  for (const n of Object.keys(护具们)) assert.ok(平均('旧腰剑', n) >= 底, n);
  for (const [n, 护] of Object.entries(护具们)) assert.ok(护.水 !== '沉' || 护.劈减 >= 2, `${n}：落水要沉的，总得更经打`);
});

test('铳一场一发，下雨哑火；他正出手的时候放不了', () => {
  const q = 开局(9, 兵器们.堺短筒!, 没护, 易, 0); q.敌.剩 = 9; assert.ok(放(q)); assert.ok(!放(q)); for (let i = 0; i < 60; i++) 走局(q, 拍); assert.equal(q.位, 7); assert.ok(!放(q));
  const 雨 = 开局(9, 兵器们.堺短筒!, 没护, 易, 0.4); 雨.敌.剩 = 9; 放(雨); assert.ok(雨.事们.some((e) => e.事 === '哑火')); assert.ok(!放(开局(9, 剑, 没护, 易)));
});

test('空着手、披着披风，也打得起来', () => {
  assert.deepEqual(手上({ 身: {} } as never), 剑); assert.deepEqual(手上({} as never), 剑); assert.deepEqual(护着({ 身: { 身: '红披风' } } as never), 没护); assert.equal(护着({ 身: { 身: '胸甲' } } as never).水, '沉');
});

test('十一位船长：图、货、认得的人都真有；话干净；除了波罗的海，哪座港外头都有人', () => {
  assert.equal(new Set(船长们.map((q) => q.名)).size, 船长们.length);
  for (const 人 of [...船长们, 船老大(0)]) {
    assert.ok(existsSync(new URL(`../public/sprites/npc/${人.小人}.png`, import.meta.url)), 人.小人); for (const 货 of 人.得) assert.ok(是货(货) && 有图(货), `${人.名} 的 ${货}`); for (const 名 of 人.认) assert.ok(找船长(名) && 名 !== 人.名, 名);
    for (const 句 of Object.values(人.话)) assert.doesNotMatch(句, /奴|死|杀|1[67]\d\d/, 句);
  }
  const 位 = JSON.parse(readFileSync(new URL('../src/命运/海图/城位.json', import.meta.url), 'utf8')) as Record<string, number[]>, 静: string[] = [], 见 = new Set<string>();
  for (const [城, { 港 }] of Object.entries(方案)) { const [经, 纬] = 位[港]!, 人 = 谁的海(经!, 纬!); if (人) 见.add(人.名); else 静.push(城); }
  assert.deepEqual(静.sort(), ['但泽', '哥德堡', '哥本哈根', '斯德哥尔摩', '柯尼斯堡', '里加'].sort()); assert.equal(见.size, 船长们.length, '每位都守着至少一座港的外海');
  assert.equal(谁的海(12.5, 44.9)?.名, '哈桑'); assert.equal(谁的海(-3, 45)?.名, '雅克·德隆', '比斯开湾不归哈桑');
});

test('小人摆得出每个架势：不出画布、兵器都看得见；换装以后披风没了，人还在', () => {
  for (const 名 of ['qsir', ...船长们.map((q) => `npc/${q.小人}`)]) {
    const 原 = 图(名), 身 = 拆身(原), p = new PixCore(幅.w, 幅.h);
    for (const [势名, 势] of Object.entries(势们)) { const 尖 = 摆(p, 身, 势, '倭刀'); assert.ok(尖[0] > 0 && 尖[0] < 幅.w && 尖[1] > 0 && 尖[1] < 幅.h, `${名} ${势名}`); let n = 0; for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.alpha(x, y)) n++; assert.ok(n > 700 && n < 3200, `${名} ${势名} ${n}`); }
    摆(p, 身, 折中(势们.护上, 势们.劈下, 0.5), '直剑');
  }
  const 原 = 图('qsir'), 红 = (px: Uint8Array | Uint8ClampedArray) => { let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i + 3]! > 127 && px[i]! > 90 && px[i]! > px[i + 1]! * 2.1 && px[i]! > px[i + 2]! * 1.7) n++; return n; };
  assert.equal(换装(原, '红披风'), 原); for (const 护 of Object.keys(护具们)) { const 新 = 换装(原, 护); assert.equal(新.px.length, 原.px.length); assert.ok(红(新.px) < 红(原.px) * 0.12, `${护} ${红(新.px)}/${红(原.px)}`); }
});

// —— 铺子 ——
const { 有图 } = (await 载('../src/命运/物件.ts')) as { 有图: (名: string) => boolean };
const { 起始, 过一季 } = (await 载('../../世界/经济.mjs')) as { 起始: (b: unknown, s: number) => 室世态; 过一季: (b: unknown, w: 室世态) => 室世态 };
const 世 = 起始(本体, 5); for (let i = 0; i < 9; i++) 过一季(本体, 世);
const 客人 = (在: string, 多: Partial<室玩家> = {}): 室玩家 => ({ 在, 银: 900, 舱: [], 前: {}, 天种: 3, 身: { 手: '旧腰剑', 身: '红披风' }, 挂: [], ...多 });
const 做 = (我: 室玩家, 事: string) => 办事(`兵器铺/${事}`, { 我, 世, 季: 世.季, 仓位: 6 });

test('七件兵器、五件护具：有图，铺子真卖同行的货，打起来的脾气都写了，话不长也不带日期', () => {
  assert.equal(打的们.filter(([, q]) => q.类 === '兵器').length, 7); assert.equal(打的们.filter(([, q]) => q.类 === '护具').length, 5);
  for (const [名, 件] of 打的们) {
    assert.ok(有图(名), `${名} 没有图`); assert.ok(!是货(名)); assert.ok(方案[件.作坊.城]?.铺[件.作坊.楼]?.includes(件.同行), `${名} 的作坊不卖${件.同行}`);
    assert.ok(名 in (件.类 === '兵器' ? 兵器们 : 护具们), `${名} 没写脾气`); assert.equal(件.处, 件.类 === '兵器' ? '手' : '身');
    for (const 句 of [件.话, 件.样, 件.使]) { assert.ok(句.length >= 5 && 句.length <= 60, `${名}：${句}`); assert.doesNotMatch(句, /奴|今年|去年|前年|明年|1[67]\d\d/); }
  }
  assert.equal(Object.keys(兵器们).length, 8); assert.equal(Object.keys(护具们).length, 5);
});

test('买一件：银子对得上，换下来的回船长室；没打好、银子不够、已经有了都买不成；倒手只会亏', () => {
  for (const [名, 件] of 打的们) {
    const 我 = 客人(件.作坊.城, { 孤: { 出: { [名]: 0 } } } as Partial<室玩家>), 银 = 件工钱(世, 名), 旧 = 我.身![件.处]!;
    做(我, `买:${名}`); assert.equal(我.银, 900 - 银); assert.equal(我.身![件.处], 名); assert.deepEqual(我.挂, [旧]); assert.equal(几时打好(我, 名), 世.季 + 件.隔);
    做(我, `买:${名}`); assert.equal(我.银, 900 - 银, '不会买两件');
    for (const 城 of Object.keys(方案)) assert.ok(折价(世, 城, 名) < 银, `${名} 拿到 ${城} 能赚`);
    做(我, `卖:${名}`); assert.equal(我.银, 900 - 银 + 折价(世, 我.在, 名)); assert.equal(我.身![件.处], 旧); assert.deepEqual(我.挂, []); const 后 = 我.银; 做(我, `卖:${名}`); assert.equal(我.银, 后, '没有的东西卖不掉');
    做(我, `买:${名}`); assert.ok(!有件(我, 名), '下一件还没打好'); const 穷 = 客人(件.作坊.城, { 银: 银 - 1, 孤: { 出: { [名]: 0 } } } as Partial<室玩家>); 做(穷, `买:${名}`); assert.equal(穷.银, 银 - 1); assert.ok(!有件(穷, 名));
    const 远 = 客人('里加', { 孤: { 出: { [名]: 0 } } } as Partial<室玩家>); 做(远, `买:${名}`); assert.ok(!有件(远, 名), '人不在那座城，买不到');
  }
});

// —— 海上结账 ——
const 值 = (物: string) => ({ 绸缎: 90, 茶: 30, 丁香: 60, 漆器: 70, 铜: 40 })[物] ?? 20;
const 船 = (多: Partial<武人> = {}): 武人 => ({ 银: 200, 舱: [{ 物: '茶', 本: 20 }, { 物: '绸缎', 本: 60 }, { 物: '丁香', 本: 40 }], 身: { 手: '旧腰剑', 身: '红披风', 怀: '香灰袋' }, 挂: [], ...多 });
const 鲤 = 找船长('陈阿鲤')!, 源 = 找船长('源次')!, 名们 = (我: 武人) => 我.舱.map((q) => q.物);

test('头一年没人拦；遇过一回要隔两年；交了货隔得更久', () => {
  const 我 = 船(); for (let 季 = 0; 季 < 4; 季++) assert.equal(该遇(我, 季, 118, 24), null); assert.equal(该遇(我, 4, 118, 24), 鲤); assert.equal(该遇(我, 4, 18, 58), null);
  遇过(我, 4); assert.equal(该遇(我, 11, 118, 24), null); assert.equal(该遇(我, 12, 118, 24), 鲤);
  assert.deepEqual(要什么(我, 值), { 物: '绸缎' }); 交货(我, 12, 值); assert.deepEqual(名们(我), ['茶', '丁香']); assert.equal(我.银, 200); assert.equal(该遇(我, 23, 118, 24), null); assert.equal(该遇(我, 24, 118, 24), 鲤);
});

test('他只要货和一点银子：替人带的、孤品不碰；穷得什么都没有，就放你走', () => {
  const 我 = 船({ 舱: [{ 物: '绸缎', 本: 0, 托: '某人' }, { 物: '德化白瓷像', 本: 200 }, { 物: '茶', 本: 9 }] }); assert.deepEqual(要什么(我, 值), { 物: '茶' }); 交货(我, 5, 值); assert.equal(我.舱.length, 2);
  const 要 = 要什么(我, 值) as { 银: number }; assert.equal(要.银, 30); 交货(我, 5, 值); assert.equal(我.银, 170); assert.equal(我.舱.length, 2);
  assert.equal(要什么(船({ 舱: [], 银: 19 }), 值), null); assert.equal((要什么(船({ 舱: [], 银: 90000 }), 值) as { 银: number }).银, 60);
});

test('打赢：头一回得一箱货和一面旗，舱满就折银子；往后只是熟人；认得旗的让路', () => {
  const 我 = 船(); assert.equal(有旗(我, 源), null); assert.match(赢账(我, 鲤, 0, 值), /蔗糖.*旗/); assert.deepEqual(名们(我), ['茶', '绸缎', '丁香', '蔗糖']); assert.equal(我.舱[3]!.本, 0); assert.equal(我.银, 200);
  assert.equal(有旗(我, 源), '陈阿鲤'); assert.equal(赢过(我, '陈阿鲤'), 1); assert.equal(赢账(我, 鲤, 0.99, 值), ''); assert.equal(我.舱.length, 4); assert.equal(赢过(我, '陈阿鲤'), 2);
  const 满 = 船({ 舱: Array.from({ length: 6 }, () => ({ 物: '茶', 本: 1 })) }); assert.match(赢账(满, 源, 0.99, 值), /70两/); assert.equal(满.舱.length, 6); assert.equal(满.银, 270);
});

test('打输：先丢货，再丢手里的兵器，再丢银子；香灰袋、旧腰剑、红披风、替人带的都还在', () => {
  let 我 = 船(); 输账(我, 鲤, false, 值); assert.deepEqual(名们(我), ['茶']); assert.equal(我.银, 200);
  我 = 船({ 身: { 手: '腰刀', 身: '藤牌', 怀: '香灰袋' }, 挂: ['旧腰剑', '红披风'] }); 输账(我, 鲤, true, 值); assert.deepEqual(名们(我), ['茶', '丁香'], '会浮的护具，少丢一箱'); assert.equal(我.身!.身, '藤牌'); assert.equal(我.身!.手, '腰刀', '有货就不动兵器');
  我 = 船({ 舱: [{ 物: '绸缎', 本: 0, 托: '某人' }], 身: { 手: '腰刀', 身: '胸甲', 怀: '香灰袋' }, 挂: ['旧腰剑', '红披风'] });
  输账(我, 鲤, false, 值); assert.equal(我.身!.手, '旧腰剑'); assert.equal(我.身!.身, '胸甲', '没落水，铁甲还在'); assert.equal(我.舱.length, 1); assert.equal(我.银, 200);
  输账(我, 鲤, true, 值); assert.equal(我.身!.身, '红披风', '落了水，铁甲沉了'); assert.equal(我.银, 160); assert.deepEqual(我.身, { 手: '旧腰剑', 身: '红披风', 怀: '香灰袋' }); assert.deepEqual(我.挂, []);
  我 = 船({ 舱: [], 银: 0 }); const 话 = 输账(我, 鲤, true, 值); assert.ok(话.length > 5 && 我.银 === 0);
});

test('十一位船长各有自己的画像，画好的都有人用', () => {
  const 画着 = readdirSync(new URL('../public/interiors/captains/', import.meta.url)).filter((f) => f.endsWith('.webp')).map((f) => f.slice(0, -5)).sort();
  assert.deepEqual(船长们.map((人) => 人.像 ?? `${人.名}没有画像`).sort(), 画着);
});
