// 身上三处和船长室：老存档补得上，东西不会多出来也不会丢，钉子位置不打架。
import test from 'node:test';
import assert from 'node:assert/strict';
import 物件本体, { 传奇钉, 兵器位 } from '../../世界/物件本体.mjs';
import 本体 from '../../世界/经济本体.mjs';
import { 补身, 得件, 带上, 挂回, 有件, type 带着的 } from '../src/命运/身上.ts';

const { 有图 } = (await import(new URL('../src/命运/物件.ts', import.meta.url).href)) as { 有图: (名: string) => boolean };
const 全 = (我: 带着的) => [...Object.values(我.身 ?? {}), ...(我.挂 ?? [])].sort();

test('老存档没有这两栏：补上旧腰剑和红披风；补过的再读不会变', () => {
  const 我: 带着的 = {}; 补身(我); assert.deepEqual(我, { 身: { 手: '旧腰剑', 身: '红披风' }, 挂: [] });
  得件(我, '香灰袋'); 挂回(我, '怀'); const 前 = JSON.stringify(我); 补身(我); assert.equal(JSON.stringify(我), 前, '自己摘下来的不会又戴回去');
});

test('到手就带上，摘下来挂墙上，再取回来；全世界只有一件', () => {
  const 我: 带着的 = {}; 补身(我);
  assert.ok(!有件(我, '香灰袋') && 得件(我, '香灰袋')); assert.equal(我.身!.怀, '香灰袋'); assert.ok(!得件(我, '香灰袋'), '没有第二件');
  const 有 = 全(我);
  assert.ok(挂回(我, '怀')); assert.deepEqual(我.挂, ['香灰袋']); assert.equal(我.身!.怀, undefined); assert.ok(有件(我, '香灰袋') && !得件(我, '香灰袋')); assert.ok(!挂回(我, '怀'));
  assert.ok(带上(我, '香灰袋')); assert.deepEqual(我.挂, []); assert.ok(!带上(我, '香灰袋')); assert.deepEqual(全(我), 有);
  assert.ok(!挂回(我, '手') && !挂回(我, '身'), '手里和身上的没有别的可换，摘不下来'); assert.ok(!得件(我, '没有的东西')); assert.deepEqual(全(我), 有);
});

test('还没带过什么的人（没有那两栏）直接得到东西，也不会丢了开局的两样', () => {
  const 我: 带着的 = {}; assert.ok(得件(我, '香灰袋')); assert.deepEqual(全(我), ['旧腰剑', '红披风', '香灰袋'].sort());
});

test('每件都有图、有一句话；不是货；钉子一件一枚，不重不超', () => {
  const 用 = new Set<string>();
  for (const [名, 件] of Object.entries(物件本体)) {
    assert.ok(件 && 有图(名), 名); assert.ok(!(名 in 本体.物), `${名} 不该在货里`); assert.ok(件.话.length > 5 && 件.话.length < 30, 名);
    if (件.类 === '孤品') { const 我: 带着的 = {}; 补身(我); assert.ok(!得件(我, 名) && !带上(我, 名), `${名} 占船舱，不上身`); continue; }
    assert.ok(件.钉 >= 0 && 件.钉 < (件.类 === '传奇' ? 传奇钉 : 兵器位), 名); const 键 = `${件.类}${件.钉}`; assert.ok(!用.has(键), `${名} 和别的挂在同一枚钉子上`); 用.add(键);
  }
});
