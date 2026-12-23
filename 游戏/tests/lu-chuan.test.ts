import assert from 'node:assert/strict';
import { test } from 'node:test';
import { 海上的船 } from '../src/命运/海图/路船.ts';

const 载 = (p: string): Promise<Record<string, unknown>> => import(new URL(p, import.meta.url).href);
const 本体 = (await 载('../../世界/经济本体.mjs')).default as { 地: Record<string, { 位置: [number, number] }> };

test('每座城外的海上都有船可遇，最多四种，不重样', () => {
  for (const [城, q] of Object.entries(本体.地)) {
    const 船 = 海上的船(q.位置);
    assert.ok(船.length >= 2 && 船.length <= 4, `${城}：${船.length} 种`);
    assert.equal(new Set(船).size, 船.length, 城);
  }
});

test('到了哪片海，看船就知道', () => {
  const 有 = (处: [number, number], ...种: string[]) => { const 船: string[] = 海上的船(处); for (const k of 种) assert.ok(船.includes(k), `${处} 没有${k}：${船}`); };
  const 无 = (处: [number, number], ...种: string[]) => { const 船: string[] = 海上的船(处); for (const k of 种) assert.ok(!船.includes(k), `${处} 不该有${k}`); };
  有([4, 53], '笛形船', '公司大船'); 有([19, 55], '笛形船'); 无([19, 55], '公司大船', '桨帆船');
  有([13, 44.5], '桨帆船', '塔坦船'); 有([28, 38], '桨帆船'); 无([-4, 45], '桨帆船'); 无([-9.5, 38.5], '桨帆船');
  有([129.7, 32.5], '弁才船'); 无([129.7, 32.5], '大帆船'); 无([118.9, 24.5], '弁才船');
  有([107, -5.5], '公司大船'); 有([80, -30], '公司大船'); 有([-1.3, 4.8], '笛形船'); 有([-85, 24], '大帆船');
});
