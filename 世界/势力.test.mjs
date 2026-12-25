// 运行：node --test 世界/势力.test.mjs   越靠近势力中心，开局越兴旺
import test from 'node:test';
import assert from 'node:assert/strict';
import 本体 from './经济本体.mjs';
import { 千米, 照到, 由近到远, 辐射 } from './势力.mjs';
test('每方势力都有中心，中心在自己的地盘上', () => { for (const [势, 定] of Object.entries(本体.势力)) { assert.equal(本体.地[定.中心]?.势力, 势); assert.equal(由近到远(本体, 势)[0], 定.中心); } });
test('由近到远，人口、学识、会的手艺都不会反过来变多；外圈总比中心差一截', () => {
  for (const 势 of Object.keys(本体.势力)) {
    const 们 = 由近到远(本体, 势).map((地) => [地, 本体.地[地]]), [, 心] = 们[0];
    for (let i = 1; i < 们.length; i++) {
      const [名, 定] = 们[i], [前名, 前] = 们[i - 1];
      assert.ok(定.人口 < 前.人口 && 定.学识 <= 前.学识 && 定.掌握.length <= 前.掌握.length, `${名} 不该比 ${前名} 兴旺`);
      assert.ok(定.人口 < 心.人口 * 0.75, `${名} 和中心差不多大`);
    }
  }
});
test('挪近一点就更兴旺，范围大一点也更兴旺：是算出来的，不是写死的', () => {
  const 算 = (改) => { const o = structuredClone(本体); delete o.地.利物浦.人口; delete o.地.利物浦.学识; 改(o); return 辐射(o).地.利物浦.人口; }, 原 = 算(() => {});
  assert.equal(原, 本体.地.利物浦.人口); assert.ok(算((o) => { o.地.利物浦.位置 = [-1, 52]; }) > 原 && 算((o) => { o.势力.英国.够得着 *= 2; }) > 原);
  assert.ok(Math.abs(千米([0, 0], [1, 0]) - 111.2) < 0.2); assert.equal(照到(本体, '阿勒颇'), null);
});
