// 货物接到界面上：每种能买卖的货都有图、买得到，铺子都开在真的楼里。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { walkGraph } from '../src/port/analyze.ts';
import { parsePort } from '../src/port/format.ts';
import { 城们, 摆着 } from '../src/命运/城.ts';
import { syncNpcRegistry, syncPropRegistry } from '../tools/contentFiles.ts';

// 经济是纯 JS，画图标的文件要用到浏览器类型：这里按网址载入，不进 Node 这边的类型检查
const 载 = (路径: string) => import(new URL(路径, import.meta.url).href);
const { default: 本体 } = await 载('../../世界/经济本体.mjs');
const 货 = ((await 载('../../世界/经济.mjs')) as { 活货: (本体: unknown) => string[] }).活货(本体);
const { 有图 } = (await 载('../src/命运/物件.ts')) as { 有图: (名: string) => boolean };

test('每种活货都有自己的图', () => {
  for (const 物 of 货) assert.ok(有图(物), 物);
});

test('每种活货至少有一座城买得到', () => {
  const 有 = new Set(Object.keys(城们).flatMap(摆着));
  const 自己跑 = new Set(Object.values(本体.运具 as Record<string, { 用: string }>).map((具) => 具.用)); // 船卖给航线上的商人，不装进货舱
  for (const 物 of 货) assert.ok(有.has(物) !== 自己跑.has(物), 物);
});

test('铺子都在真的楼里，一家最多四样，一座城里不重样', () => {
  for (const [城, 定] of Object.entries(城们)) {
    const 楼 = new Set((JSON.parse(readFileSync(new URL(`../src/content/ports/${定.港}.json`, import.meta.url), 'utf8')) as { buildings: { id: string }[] }).buildings.map((b) => b.id));
    for (const [id, 卖] of Object.entries(定.铺)) {
      assert.ok(楼.has(id), `${城} ${id}`);
      assert.ok(卖.length >= 1 && 卖.length <= 4, `${城} ${id}`);
      for (const 物 of 卖) assert.ok(货.includes(物), `${城} ${物}`);
    }
    assert.equal(new Set(摆着(城)).size, 摆着(城).length, 城);
  }
});

test('每家铺子和客栈的门口，都能从码头走到看得清牌子的地方', () => {
  syncPropRegistry(); syncNpcRegistry();
  for (const [城, 定] of Object.entries(城们)) {
    const L = parsePort(readFileSync(new URL(`../src/content/ports/${定.港}.json`, import.meta.url), 'utf8'));
    const 到 = walkGraph(L).reach(Math.floor(L.spawn.x), Math.floor(L.spawn.z));
    for (const id of [...Object.keys(定.铺), 定.栈]) {
      const b = L.buildings.find((q) => q.id === id)!, x = b.x + b.w / 2, z = b.z + b.d + 0.6; // 和 main.ts 的“门”同一个点
      let 近 = 99;
      for (let j = 0; j < L.depth; j++) for (let i = 0; i < L.width; i++) if (到[j * L.width + i]) 近 = Math.min(近, Math.hypot(i + 0.5 - x, j + 0.5 - z));
      assert.ok(近 < 3, `${城} ${id} 最近只能走到 ${近.toFixed(1)} 格外`);
    }
  }
});

test('带信的人都真的站在城里，消息来的那座城有路相通；每条海路两头都有上船的地方', () => {
  for (const [城, 定] of Object.entries(城们)) {
    const L = JSON.parse(readFileSync(new URL(`../src/content/ports/${定.港}.json`, import.meta.url), 'utf8')) as { npcs: { id: string }[]; spots: { kind: string }[] };
    assert.ok(L.spots.some((s) => s.kind === 'berth'), `${城} 没有上船的地方`);
    for (const [来, 人] of Object.entries(定.信)) {
      assert.ok(L.npcs.some((n) => n.id === 人), `${城} 找不到 ${人}`);
      assert.ok(Object.values(本体.路 as Record<string, { 连着: string[] }>).some((路) => 路.连着.includes(城) && 路.连着.includes(来)), `${来}和${城}不相通`);
    }
  }
});
