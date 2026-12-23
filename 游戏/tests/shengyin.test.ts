// 声音：合成出来的不爆、不哑、循环接得上；曲子和脚步按地方、时辰选对。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsePort } from '../src/port/format.ts';
import { syncNpcRegistry, syncPropRegistry } from '../tools/contentFiles.ts';
import { 方案 } from '../src/命运/城.ts';
import { 时辰 } from '../src/命运/时日.ts';
import { 率, 层声, 脚步, 脚样, 响们, 响声 } from '../src/命运/声/合成.ts';
import { 城声, 屋处, 拉平, 曲们, 海声, 离水图, 脚下, 选曲, type 曲名, type 脚感 } from '../src/命运/声/选曲.ts';

syncPropRegistry(); syncNpcRegistry();
const 均 = (a: Float32Array, 从 = 0, 到 = a.length) => { let s = 0; for (let i = 从; i < 到; i++) s += a[i] ** 2; return Math.sqrt(s / (到 - 从)); };
const 好 = (a: Float32Array, 名: string) => {
  let 峰 = 0, 和 = 0; for (const v of a) { assert.ok(Number.isFinite(v), `${名} 有坏数`); 峰 = Math.max(峰, Math.abs(v)); 和 += v; }
  assert.ok(峰 <= 1, `${名} 爆音 ${峰}`); assert.ok(均(a) > 0.02, `${名} 几乎没声`); assert.ok(Math.abs(和 / a.length) < 0.02, `${名} 偏到一边`);
};

test('每一种合成的声音都不爆、不哑', () => {
  for (const [名, 做] of Object.entries(层声)) 好(做(), 名);
  for (const 地 of ['石', '土', '沙', '草'] as 脚感[]) for (let i = 0; i < 脚样; i++) { const a = 脚步(地, i); 好(a, `脚步${地}`); assert.ok(a.length < 率 * 0.7); }
  for (const 名 of 响们) { const a = 响声(名); 好(a, 名); assert.ok(Math.abs(a.at(-1)!) < 0.01, `${名} 末尾会“嗒”一下`); }
});

test('循环的几层，接缝处和别处一样平顺', () => {
  for (const [名, 做] of Object.entries(层声)) {
    const a = 做(), 差 = (i: number) => Math.abs(a[(i + 1) % a.length] - a[i]); let 大 = 0; for (let i = 0; i < a.length - 1; i++) 大 = Math.max(大, 差(i));
    assert.ok(差(a.length - 1) <= 大, `${名} 接缝跳了一下`);
    const n = Math.round(率 * 0.25), 头 = 均(a, 0, n), 尾 = 均(a, a.length - n); assert.ok(头 / 尾 < 3 && 尾 / 头 < 3, `${名} 接缝前后一大一小：${头.toFixed(3)} ${尾.toFixed(3)}`);
  }
});

test('泉州按时辰和地点换曲，五首都用得上；别的城先只有环境声', () => {
  const 用 = new Set<曲名>(); for (const { 名 } of 时辰) for (const 处 of ['街', '歇', '店'] as const) { const 单 = 选曲('泉州', 名, 处); assert.ok(单.length, `泉州 ${名} ${处}`); 单.forEach((q) => 用.add(q)); }
  assert.deepEqual([...用].sort(), Object.keys(曲们).sort());
  assert.equal(屋处('tavern'), '歇'); assert.equal(屋处('inn'), '歇'); assert.equal(屋处('shop'), '店');
  for (const 城 of Object.keys(方案)) if (城 !== '泉州') assert.deepEqual(选曲(城, 'day', '街'), []);
  for (const 曲 of Object.keys(曲们) as 曲名[]) assert.ok(拉平(曲) > 0.5 && 拉平(曲) < 1.5);
});

test('每座城出生的地方踩得出声；码头听得见水，走远了就听不见', () => {
  for (const [城, 定] of Object.entries(方案)) {
    const L = parsePort(readFileSync(new URL(`../src/content/ports/${定.港}.json`, import.meta.url), 'utf8'));
    assert.ok(['石', '土', '沙', '草'].includes(脚下(L, L.spawn.x + 0.5, L.spawn.z + 0.5)), 城);
    const 图 = 离水图(L), 泊 = L.spots.find((s) => s.kind === 'berth') as unknown as { x: number; z: number };
    if (!定.外港) assert.ok(图[Math.floor(泊.z) * L.width + Math.floor(泊.x)] <= 3, `${城} 的泊位离水太远`);
  }
  assert.ok(城声(1, 0, 0).岸水 > 0.4); assert.equal(城声(14, 0, 0).岸水, 0);
});

test('海上：快了浪响，进风暴才下雨；城里没有浪和雨', () => {
  assert.ok(海声(12, 0.4, 0).浪 > 海声(2, 0.4, 0).浪); assert.equal(海声(8, 0.4, 0).雨, 0); assert.ok(海声(8, 0.4, 0.8).雨 > 0.4); assert.ok(海声(8, 0.4, 1).风 > 海声(8, 0.4, 0).风);
  const c = 城声(3, 1, 1); assert.equal(c.浪 + c.雨, 0); assert.equal(c.火, 1);
});
