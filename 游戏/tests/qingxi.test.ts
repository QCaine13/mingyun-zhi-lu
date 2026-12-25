import assert from 'node:assert/strict';
import test from 'node:test';
import { 清晰度 } from '../src/命运/海图/清晰.ts';

const 跑 = (q: 清晰度, n: number, 毫秒: (值: number) => number) => { const 出: number[] = []; for (let i = 0; i < n; i++) { const v = q.记(毫秒(q.值) / 1000); if (v) 出.push(v); } return 出; };

test('照屏幕的精度来，最高两倍', () => { assert.deepEqual([1, 1.25, 2, 3].map((d) => new 清晰度(d).值), [1, 1.25, 2, 2]); });
test('跑得动就一直用原生精度', () => { const q = new 清晰度(2); assert.deepEqual(跑(q, 2000, () => 16.7), []); assert.equal(q.值, 2); });
test('跟不上就一档一档降，够快了就停在那里', () => { const q = new 清晰度(3); assert.deepEqual(跑(q, 3000, (v) => 9 * v * v), [1.5]); assert.equal(q.值, 1.5); });
test('最低一档还慢，就不再动', () => { const q = new 清晰度(2); assert.deepEqual(跑(q, 5000, (v) => 40 + 30 * v), [1.5, 1]); assert.equal(q.值, 1); });
test('省电模式锁住帧数：降了也不会快，退回原来的精度', () => { const q = new 清晰度(3); assert.deepEqual(跑(q, 5000, () => 33.3), [1.5, 1, 2]); assert.equal(q.值, 2); });
test('机器慢、降一档还看不出快：接着降，不弹回去', () => { const q = new 清晰度(2); assert.deepEqual(跑(q, 5000, (v) => (v === 2 ? 45 : v === 1.5 ? 41 : 36)), [1.5, 1]); assert.equal(q.值, 1); });
test('垂直同步把快慢凑成整帧：两档都是 33 毫秒，最低一档才到 16.7', () => { const q = new 清晰度(2); assert.deepEqual(跑(q, 5000, (v) => (v > 1 ? 33.3 : 16.7)), [1.5, 1]); });
test('装地块时偶尔卡一下不算；别的程序忙上一两秒也不算', () => {
  const q = new 清晰度(2); let i = 0; assert.deepEqual(跑(q, 3000, () => (i++ % 12 === 0 ? 90 : 16.7)), []);
  assert.deepEqual(跑(q, 85, () => 40), []); assert.deepEqual(跑(q, 1000, () => 16.7), []);
});
test('一帧要画 20 毫秒：60 赫兹上是三快一慢，看着一直抖，要降', () => { const q = new 清晰度(2); let i = 0; assert.deepEqual(跑(q, 3000, (v) => (v === 2 && i++ % 4 === 3 ? 33.4 : 16.7)), [1.5]); });
