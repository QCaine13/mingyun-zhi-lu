// 货物归类：每样货有且只有一个行当；一座城里同一行的货只在一家；名产作坊一城最多一家。
import test from 'node:test';
import assert from 'node:assert/strict';
import { 方案 } from '../src/命运/城.ts';
import { 归行, 行当, 行们, 铺行 } from '../src/命运/行当.ts';

test('摆在铺子里的货都有行当，一样货不归两行', () => {
  const 全 = 行们.flatMap((行) => 行当[行].货);
  assert.equal(new Set(全).size, 全.length);
  for (const [城, 定] of Object.entries(方案)) for (const 物 of Object.values(定.铺).flat()) assert.ok(归行(物), `${城} 的 ${物} 没有行当`);
  for (const 行 of 行们) assert.ok(行当[行].货.includes(行当[行].图), `${行} 的图案要用自己的货`);
});

test('一座城里，同一行的货只在一家铺子，一样货也不摆两处', () => {
  for (const [城, 定] of Object.entries(方案)) {
    const 家 = new Map<string, string>(), 见 = new Set<string>();
    for (const [楼, 货] of Object.entries(定.铺)) {
      for (const 物 of 货) { assert.ok(!见.has(物), `${城} 的 ${物} 摆了两处`); 见.add(物); }
      if (楼 === 定.名产) { assert.equal(货.length, 1, `${城} 的名产作坊只卖一样`); continue; }
      const 做 = 铺行(货);
      assert.ok(做.length >= 1 && 做.length <= 2, `${城}/${楼} 做了 ${做.join('、')}，一家最多兼两行`);
      for (const 行 of 做) { assert.ok(!家.has(行), `${城} 的${行}分在 ${家.get(行)} 和 ${楼} 两家`); 家.set(行, 楼); }
    }
    if (定.名产) assert.ok(定.铺[定.名产], `${城} 的名产作坊没有货`);
  }
});
