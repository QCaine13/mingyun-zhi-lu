// 离势力中心越远的港，看上去也越小、越朴素：玩家不看数字，看的是城有多大、铺子有多少、街上有多少人。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { 城们, 摆着 } from '../src/命运/城.ts';
import { 城样们, 站 } from '../src/命运/海图/小城.ts';

const 载 = (p: string) => import(new URL(p, import.meta.url).href);
const { default: 本体 } = await 载('../../世界/经济本体.mjs');
const { 由近到远 } = (await 载('../../世界/势力.mjs')) as { 由近到远: (本体: unknown, 势: string) => string[] };
type 图型 = { width: number; depth: number; buildings: { name?: string }[]; props: { type: string }[]; population?: { count: { day: number } }[] };

const 样子 = (城: string): Record<string, number> => {
  const 定 = 城们[城], L = JSON.parse(readFileSync(new URL(`../src/content/ports/${定.港}.json`, import.meta.url), 'utf8')) as 图型, 小 = 城样们[站.find(([id]) => id === 定.港)![4]];
  return { 图: L.width * L.depth, 楼: L.buildings.length, 摆设: L.props.length, 灯: L.props.filter((p) => p.type === 'lantern').length, 白天的人: (L.population ?? []).reduce((和, 群) => 和 + 群.count.day, 0), 铺子: Object.keys(定.铺).length, 货: 摆着(城).length, 海图上的样子: 小.宽 * 小.深 * 小.比 ** 2 };
};
test('一方势力的港，由近到远：城更小、铺子更少、街上人更少', () => {
  for (const 势 of Object.keys(本体.势力)) {
    const 们 = 由近到远(本体, 势).filter((城) => 城们[城]);
    for (let i = 1; i < 们.length; i++) {
      const 前 = 样子(们[i - 1]), 后 = 样子(们[i]);
      for (const 样 of Object.keys(前)) assert.ok(后[样] < 前[样], `${们[i]} 的${样}（${后[样]}）该比 ${们[i - 1]}（${前[样]}）少`);
    }
  }
});
