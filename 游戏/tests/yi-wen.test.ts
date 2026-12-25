// 轶闻「过番十年的死活信」：每条路都走得通，箱子不当货物，事后两座城的人换了话。
import test from 'node:test';
import assert from 'node:assert/strict';
import { 构室 } from '../src/命运/室内/人物.ts';
import { 办事, 轶闻们 } from '../src/命运/轶闻/轶闻.ts';
import { 箱子, 袋 } from '../src/命运/轶闻/死活信.ts';
import type { 功能型, 室内人物, 推演境, 室本体, 室世态, 室玩家 } from '../src/命运/室内/类型.ts';

const 载 = (路径: string) => import(new URL(路径, import.meta.url).href);
const { default: 本体 } = (await 载('../../世界/经济本体.mjs')) as { default: 室本体 };
const { 起始, 标价 } = (await 载('../../世界/经济.mjs')) as { 起始: (b: 室本体, s: number) => 室世态; 标价: (b: 室本体, p: number) => number };
const { 有图 } = (await 载('../src/命运/物件.ts')) as { 有图: (名: string) => boolean };

const 门 = { 宫: ['泉州', 'tianhou', 'temple', '天后宫', '庙堂'], 楼: ['泉州', 'jiulou', 'tavern', '醉仙楼', '酒馆'], 亭: ['巴达维亚', 'guanyin', 'temple', '观音亭', '庙堂'], 铺: ['巴达维亚', 'huaren', 'shop', '华人街瓷茶铺', '商铺'] } as const;
const 母 = 起始(本体, 42); // 造一个世界要几秒，造一次、每局复制一份
function 开局(舱: 室玩家['舱'] = []) {
  const 世 = structuredClone(母), 我: 室玩家 = { 在: '泉州', 银: 60, 舱, 前: {} };
  const 进 = (哪: keyof typeof 门): 室内人物[] => {
    const [城, id, kind, name, 功能] = 门[哪];
    const 境: 推演境 = { 城, 楼: { id, kind, name, style: 'chinese' }, 港风格: 'chinese', 功能: 功能 as 功能型, 货架: 哪 === '铺' ? ['白瓷', '茶'] : [], 时辰: 'day', 本体, 世, 我, 标价: (c, w) => 标价(本体, 世.价[c]![w]!) };
    return 构室(境).人物们;
  };
  /** 进门、找到这句话、点下去：真的像玩家那样一步步来 */
  const 点 = (哪: keyof typeof 门, 题: string) => {
    const 话 = 进(哪).flatMap((p) => p.话题).find((t) => t.题.includes(题));
    assert.ok(话?.办, `${哪} 没有「${题}」，或者点了没用`);
    const 复 = 办事(话.办, { 我, 世, 季: 世.季, 仓位: 6 });
    assert.ok(复 && 复.答.length > 5, 题);
    return 复.答;
  };
  const 有 = (哪: keyof typeof 门, 题: string) => 进(哪).some((p) => p.话题.some((t) => t.题.includes(题)));
  const 谁 = (哪: keyof typeof 门, 名: string) => 进(哪).find((p) => p.名字 === 名);
  const 到见人 = () => { 点('宫', '答应'); 点('亭', '许天送'); 点('铺', '他娘在等'); };
  return { 世, 我, 进, 点, 有, 谁, 到见人 };
}

test('老存档没有事迹也照常；没答应之前巴达维亚没有这个人', () => {
  const g = 开局();
  assert.equal(g.我.事迹, undefined);
  assert.ok(g.谁('宫', '许阿婆') && g.有('楼', '街上的闲话'));
  assert.ok(!g.谁('铺', '许天送') && !g.有('亭', '许天送'));
});

test('照他说的：箱子交给阿婆，两季后她有话说，天送肯讲行市', () => {
  const g = 开局([{ 物: '茶', 本: 9 }]);
  g.到见人(); g.点('铺', '接下箱子');
  assert.deepEqual(g.我.舱.map((q) => q.托), [undefined, '死活信']);
  g.点('宫', '船沉在昆仑岛');
  assert.deepEqual(g.我.舱, [{ 物: '茶', 本: 9 }], '只拿走箱子，货不动');
  assert.equal(g.我.银, 60, '两条路都不白给银子');
  assert.ok(!g.有('宫', '船沉在昆仑岛') && !g.有('宫', '箱子里的东西') && g.有('铺', '打听行市'));
  g.世.季 += 2;
  assert.ok(g.有('宫', '箱子里的东西'));
  assert.match(g.谁('铺', '许天送')!.招呼, /改嫁/);
});

test('说实话：天送从此躲着你，泉州的水手肯跟你讲行市', () => {
  const g = 开局();
  g.到见人(); g.点('铺', '接下箱子');
  assert.match(g.点('宫', '说实话'), /银子/);
  assert.equal(g.我.舱.length, 0); assert.equal(g.我.银, 60);
  assert.ok(!g.谁('铺', '许天送') && g.有('铺', '许天送在不在') && g.有('楼', '水手们怎么说'));
  g.世.季 += 2;
  assert.match(g.谁('宫', '许阿婆')!.招呼, /信/);
});

test('不带箱子也能说实话，或者说没打听到；箱子接了还能还', () => {
  const g = 开局(); g.到见人();
  assert.ok(!g.有('宫', '船沉在昆仑岛'), '没带箱子就没法圆这个谎');
  g.点('铺', '接下箱子'); g.点('铺', '还给他');
  assert.equal(g.我.舱.length, 0);
  assert.doesNotMatch(g.点('宫', '说实话'), /银子/);
  const h = 开局(); h.到见人(); h.点('宫', '没打听到');
  assert.ok(h.谁('铺', '许天送') && !h.有('铺', '接下箱子'));
});

test('船满了接不了箱子，腾出一格就行', () => {
  const g = 开局(Array.from({ length: 6 }, () => ({ 物: '茶', 本: 9 })));
  g.到见人();
  assert.match(g.点('铺', '接下箱子'), /满/);
  assert.equal(g.我.舱.length, 6);
  g.我.舱.pop(); g.点('铺', '接下箱子');
  assert.equal(g.我.舱.length, 6);
});

test('做过的事不能再做一遍，乱来的键什么也不改', () => {
  const g = 开局(); g.到见人(); g.点('铺', '接下箱子'); g.点('宫', '船沉在昆仑岛');
  const 扫 = (季: number) => { for (const 做 of Object.keys(轶闻们[0]!.办)) 办事(`死活信/${做}`, { 我: g.我, 世: g.世, 季, 仓位: 6 }); return JSON.stringify(g.我); };
  const 前 = JSON.stringify(g.我);
  assert.equal(扫(g.世.季 + 1), 前, '还没过两季，香灰袋也要不到');
  g.世.季 += 2; g.点('宫', '手里缝的是什么');
  const 后 = JSON.stringify(g.我); assert.notEqual(后, 前);
  assert.equal(扫(g.世.季 + 9), 后, '袋子只给一回');
  assert.equal(办事('没有的事/x', { 我: g.我, 世: g.世, 季: 9, 仓位: 6 }), null);
});

test('箱子有图，不在货物表里', () => {
  assert.ok(有图(箱子)); assert.ok(!(箱子 in 本体.物));
});

test('三种了结都能得到香灰袋：要过两季，回去看她，只给一回，别的话不受影响', () => {
  for (const [怎么, 句] of [['船沉在昆仑岛', /冰糖/], ['说实话', /天送/], ['没打听到', /十年/]] as const) {
    const g = 开局(); g.到见人(); if (怎么 === '船沉在昆仑岛') g.点('铺', '接下箱子'); g.点('宫', 怎么);
    g.世.季 += 1; assert.ok(!g.有('宫', '缝的是什么'), '才过一季');
    g.世.季 += 1; const 迹 = JSON.stringify(g.我.事迹), 铺 = JSON.stringify(g.进('铺').map((p) => p.招呼));
    assert.match(g.点('宫', '缝的是什么'), 句);
    assert.equal(g.我.身?.怀, 袋); assert.deepEqual(g.我.舱, [], '不占船舱');
    assert.ok(!g.有('宫', '缝的是什么'));
    assert.equal(JSON.stringify(g.我.事迹), 迹, '故事走到哪一步不变'); assert.equal(JSON.stringify(g.进('铺').map((p) => p.招呼)), 铺);
  }
});
