// 樱树、枫树跟着季节变：春天樱花，夏天绿叶，秋天红叶，冬天光枝。图画在原来那一格里，不用重建城。
import test from 'node:test';
import assert from 'node:assert/strict';
import { TREE2_ATLAS_W, TREE2_RECTS, paintTreeAtlas2, seasonalTrees, type TreeSeason } from '../src/art/trees2.ts';

const 四季 = ([0, 1, 2, 3] as TreeSeason[]).map((s) => Object.fromEntries(seasonalTrees(s).map((q) => [q.id, q])));
/** 树冠的平均颜色（只看上半截） */
const 冠色 = (id: string, 季: number) => {
  const { pix } = 四季[季][id], 和 = [0, 0, 0]; let n = 0;
  for (let y = 0; y < pix.h / 2; y++) for (let x = 0; x < pix.w; x++) { const i = (y * pix.w + x) * 4; if (pix.data[i + 3] < 128) continue; n++; for (let k = 0; k < 3; k++) 和[k] += pix.data[i + k]; }
  return { r: 和[0] / n, g: 和[1] / n, b: 和[2] / n, n };
};

test('每一季的图正好盖住图集里自己那一格', () => {
  for (const 季 of 四季) for (const id of ['sakura', 'maple']) {
    const q = 季[id], r = TREE2_RECTS[id];
    assert.deepEqual([q.x, q.y, q.pix.w, q.pix.h], [r.x, r.y, r.w, r.h]);
  }
});

test('编辑器里的图集还是老样子：樱树开花，枫树红叶', () => {
  const 集 = paintTreeAtlas2();
  for (const q of [四季[0].sakura, 四季[2].maple]) for (let y = 0; y < q.pix.h; y++) for (let x = 0; x < q.pix.w; x++) {
    const a = (y * q.pix.w + x) * 4, b = ((q.y + y) * TREE2_ATLAS_W + q.x + x) * 4;
    assert.equal(集.data[b + 3], q.pix.data[a + 3]); if (q.pix.data[a + 3]) assert.equal(集.data[b], q.pix.data[a]);
  }
});

test('花开在春天，叶红在秋天，冬天落光', () => {
  const 粉 = 冠色('sakura', 0), 夏樱 = 冠色('sakura', 1), 冬樱 = 冠色('sakura', 3);
  assert.ok(粉.r > 粉.g && 粉.b > 粉.g, '春天是粉的'); assert.ok(夏樱.g > 夏樱.r && 夏樱.g > 夏樱.b, '夏天是绿的');
  assert.ok(冬樱.n < 粉.n / 2, '冬天只剩枝子');
  for (const 季 of [0, 1]) { const c = 冠色('maple', 季); assert.ok(c.g > c.r, '春夏的枫叶是绿的'); }
  const 红 = 冠色('maple', 2); assert.ok(红.r > 红.g * 1.6, '秋天是红的');
});
