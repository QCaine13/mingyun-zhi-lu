import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { 城们 } from '../src/命运/城.ts';
import { 旧事人, 旧事们 } from '../src/命运/旧事.ts';

test('说旧事的人真站在城里，话短，一句一句说得完', () => {
  const 说过 = new Set<string>();
  for (const [城, { 谁, 话 }] of Object.entries(旧事们)) {
    assert.ok(话.length >= 3 && 话.length <= 4, `${城} 说 ${话.length} 句`);
    for (const 句 of 话) {
      assert.ok(句.length <= 52, `${城}：“${句}”太长（${句.length}）`);
      assert.ok(!说过.has(句)); 说过.add(句);
    }
    const 定 = 城们[城];
    if (!定) continue; // 这座城还没开
    const 港 = JSON.parse(readFileSync(new URL(`../src/content/ports/${定.港}.json`, import.meta.url), 'utf8')) as { npcs: { id: string; label?: string }[] };
    const 人 = 港.npcs.find((n) => n.id === 旧事人);
    assert.ok(人, `${城} 的城图里没有说旧事的人`);
    assert.equal(人.label ?? 谁, 谁, `${城} 两处写的称呼不一样`);
  }
});

const { default: 本体 } = (await import(new URL('../../世界/经济本体.mjs', import.meta.url).href)) as { default: { 物: Record<string, unknown> } };

test('人不是货：买卖的单子里没有这一项', () => {
  for (const 物 of Object.keys(本体.物)) assert.ok(!/奴|人口|仆/.test(物), 物);
  for (const [名, 城] of Object.entries(城们)) for (const 货 of Object.values(城.铺).flat()) assert.ok(本体.物[货], `${名} 卖 ${货}`);
});
