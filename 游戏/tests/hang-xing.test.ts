// 把一整趟航行空跑一遍：画面换成假的，其余全是真的。
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld } from '../tools/world/load.ts';
import { 天候, type 天气表 } from '../src/命运/海图/天候.ts';
import { 见闻册 } from '../src/命运/海图/见闻.ts';
import { 点到, 是海, 距, 近水 } from '../src/命运/海图/航线.ts';
import { 泊水 } from '../src/命运/海图/小城.ts';

// 航行要用到画面的类型，经济本体没有类型声明：照别的测试的办法动态引进来
type 点 = { x: number; z: number }; type 去处 = { 点: 点; 港?: string }; type 航单 = { 处: 点; 航?: number; 到: 去处 | null; T: number; 几季?: number };
interface 船 { 处: 点; 航: number; T: number; 到了: string | null; 终: 去处 | null; 几季: number | null; 舵: { x: number; y: number } | null; 转: number; 加: number; 帆: number; 速: number; 催: boolean; 泊着: boolean; 近港: string | null; 天气: { 深: number }; 大浪: { dx: number; dz: number; 离: number } | null; 夜: number; 走(dt: number): void; 去(到: 去处 | null): boolean; 转自由(留终?: boolean): void; 等风(): void }
const 载 = (p: string): Promise<Record<string, unknown>> => import(new URL(p, import.meta.url).href);
const 航行 = (await 载('../src/命运/海图/航行.ts')).航行 as new (...a: unknown[]) => 船;
const 本体 = (await 载('../../世界/经济本体.mjs')).default as { 天气: 天气表 };

const { world: w } = loadWorld(), 天 = new 天候(w, 本体.天气, 1234), 册 = new 见闻册(w, 1234);
const 假图 = () => ({ 望: 1, 远: 24, 风: { x: 0, z: 0, k: 0 }, 浪向: { x: 0, z: 0 }, 路船: [] as object[], scene: { remove() {} }, cam: { setDistance() {} }, 光: { setContinuousDaylight() {} }, 画() {}, 加路船(this: { 路船: object[] }, 种: string) { this.路船.push({ 影: { 种, 牌: null }, 经: 0, 纬: 89, 航: 0 }); }, 是水: (_: unknown, 粗: () => boolean) => 粗() });
const 起 = (单: Partial<航单>, 用: { 丢?: number } = {}) => {
  const 换: number[] = [], 话: string[] = [], 见: string[] = [];
  const 程 = new 航行(假图(), w, 天, 册, [{ 港: 'fujian', 点: 泊水(w, 'fujian') }, { 港: 'manila', 点: 泊水(w, 'manila') }, { 港: 'london', 点: 泊水(w, 'london') }], { 处: 泊水(w, 'fujian'), 到: null, T: 20, ...单 }, { 说: (s: string) => void 话.push(s), 丢货: () => { 用.丢 = (用.丢 ?? 0) + 1; return '茶'; }, 换季: (n: number) => void 换.push(n), 见: (q: { id: string }) => void 见.push(q.id), 用过: () => false });
  return { 程, 换, 话, 见, 用 };
};
const 开 = (程: 船, 秒: number, 做?: (t: number) => void) => { let t = 0; for (; t < 秒 && !程.到了; t += 1 / 30) { 做?.(t); 程.走(1 / 30); assert.ok(Number.isFinite(程.处.x + 程.处.z + 程.T)); } return t; };

test('照商路走：长短四条路都开得到，过的季数不超过说好的', () => {
  for (const [从, 到, n] of [['fujian', 'manila', 1], ['lisbon', 'salvador', 2], ['london', 'amsterdam', 1], ['havana', 'cadiz', 2]] as const) for (const 催 of [false, true]) {
    const { 程, 换 } = 起({ 处: 泊水(w, 从), 到: { 点: 泊水(w, 到), 港: 到 }, 几季: n, T: 21 }); 程.催 = 催; const 秒 = 开(程, 400);
    assert.equal(程.到了, 到, `${从}→${到} ${秒.toFixed(0)} 秒还没到`); assert.ok(程.T < 21 + n); assert.ok(换.every((q) => q > 21 && q < 21 + n)); assert.equal(程.几季, n);
  }
});

test('自由航行：不掌舵就照船头直走，时间照实过，跨季只报一次', () => {
  const { 程, 换 } = 起({ 处: 点到([-30, 5]), 航: Math.PI, T: 20.9 }), 前 = { ...程.处 }; 开(程, 30);
  assert.ok(距(程.处, 前) > 60, `只走了 ${距(程.处, 前).toFixed(0)}`); assert.ok(程.处.z - 前.z > 50); assert.deepEqual(换, [21]); assert.ok(程.T > 21.5 && 程.T < 21.8);
});

test('掌着舵往哪按就往哪走，撞不上岸；到了港口边上才能进港', () => {
  const { 程 } = 起({}); assert.equal(程.近港, 'fujian');
  开(程, 60, (t) => { const a = t * 0.7; 程.舵 = { x: Math.sin(a), y: Math.cos(a) }; assert.ok(是海(w, 程.处.x, 程.处.z)); });
  程.舵 = null; assert.ok(程.去({ 点: 泊水(w, 'manila'), 港: 'manila' })); 开(程, 200); assert.equal(程.到了, 'manila');
});

test('键盘开船：上加速，下减速到停，左右转舵；松手保持原来的快慢和方向', () => {
  const { 程 } = 起({ 处: 点到([-30, 5]), 航: 0, T: 20.2 }); 开(程, 4); const 满速 = 程.速; assert.ok(满速 > 3);
  程.加 = -1; 开(程, 0.5); 程.加 = 0; 开(程, 3); assert.ok(程.帆 > 0.3 && 程.帆 < 0.8 && 程.速 < 满速 * 0.8 && 程.速 > 0.5, `半帆 ${程.帆} ${程.速}`);
  程.加 = -1; 开(程, 1.5); 程.加 = 0; 开(程, 2); assert.ok(程.泊着); assert.equal(程.速, 0);
  const 停 = { ...程.处 }, 向 = 程.航; 程.转 = 1; 开(程, 1); 程.转 = 0; 开(程, 1); assert.ok(程.航 - 向 > 0.6 && 程.航 - 向 < 1.6, '停着也能往右掉头'); assert.ok(距(程.处, 停) < 0.01, '停着不挪窝');
  程.加 = 1; 开(程, 1.5); 程.加 = 0; 开(程, 3); assert.equal(程.帆, 1); assert.ok(程.速 > 满速 * 0.7);
  const 前 = 程.航; 程.转 = -1; 开(程, 1); 程.转 = 0; 开(程, 1); const 后 = 程.航; assert.ok(前 - 后 > 1 && 前 - 后 < 2, `一秒转了 ${前 - 后}`); 开(程, 3); assert.ok(Math.abs(程.航 - 后) < 0.02, '松了舵就照直走');
});

test('照商路走时也能减速停船、转舵：松了舵自己找回航线，停太久就改成照实过日子', () => {
  const { 程 } = 起({ 处: 泊水(w, 'lisbon'), 到: { 点: 泊水(w, 'salvador'), 港: 'salvador' }, 几季: 2 }); 开(程, 12); 程.转 = 1; 开(程, 1.2); 程.转 = 0; 开(程, 300); assert.equal(程.到了, 'salvador'); assert.equal(程.几季, 2);
  const 乙 = 起({ 处: 泊水(w, 'lisbon'), 到: { 点: 泊水(w, 'salvador'), 港: 'salvador' }, 几季: 2 }).程; 开(乙, 8); 乙.加 = -1; 开(乙, 2); 乙.加 = 0; const 停 = { ...乙.处 }; 开(乙, 20); assert.ok(距(乙.处, 停) < 0.5, '停了船不会被挪走');
  开(乙, 150); assert.equal(乙.几季, null); 乙.加 = 1; 开(乙, 2); 乙.加 = 0; 开(乙, 400); assert.equal(乙.到了, 'salvador');
});

test('下了锚就停住；点海面开过去，到了停下', () => {
  const { 程 } = 起({ 处: 点到([-30, 5]) }); 程.泊着 = true; 开(程, 3); const 前 = { ...程.处 }; 开(程, 10); assert.ok(距(程.处, 前) < 0.5);
  const 去 = 点到([-24, 2]); assert.ok(程.去({ 点: 去 })); 开(程, 60); assert.equal(程.终, null); assert.ok(程.泊着 && 距(程.处, 去) < 3);
});

test('跨过 180 度线：目标在那一边也开得到', () => {
  const { 程 } = 起({ 处: 点到([176, -20]) }), 去 = 近水(w, [-173, -22], 0); 程.去({ 点: 去 }); 开(程, 120); assert.equal(程.终, null); assert.ok(距(程.处, 去) < 3);
});

test('商路走一半改自己开：停在原处附近，日子接着过', () => {
  const { 程 } = 起({ 处: 泊水(w, 'lisbon'), 到: { 点: 泊水(w, 'salvador'), 港: 'salvador' }, 几季: 2 }); 开(程, 15); const T = 程.T, 处 = { ...程.处 }; 程.转自由(); 开(程, 1);
  assert.equal(程.几季, null); assert.equal(程.终, null); assert.ok(程.T > T && 程.T < T + 0.1 && 距(程.处, 处) < 20);
});

/** 找一团够大的风暴，把船放进正中间 */
const 进风暴 = (用: { 丢?: number }) => {
  let 时 = 0, 团 = null as ReturnType<typeof 天.风暴们>[0] | null; for (let T = 20; T < 40 && !团; T += 0.05) { 团 = 天.风暴们(T).find((b) => b.强 > 0.8 && 是海(w, Math.floor(b.x), Math.floor(b.z))) ?? null; 时 = T; } assert.ok(团);
  const q = 起({ 处: { x: 团.x, z: 团.z }, T: 时 }, 用); assert.ok(q.程.天气.深 > 0.7); return q;
};

test('待在风暴里，横着挨浪会丢货，等一等就过去了', () => {
  const 用 = { 丢: 0 }, { 程, 话 } = 进风暴(用); let 见浪 = 0;
  开(程, 6, () => { if (程.大浪) { 见浪++; 程.舵 = { x: 程.大浪.dz, y: 程.大浪.dx }; } }); // 船身横过来
  assert.ok(见浪 > 90, '浪扑上来之前看得见三秒以上'); assert.ok(用.丢 >= 1); assert.ok(话.some((s) => s.includes('船头迎着浪'))); assert.ok(程.天气.深 > 0.2);
  程.等风(); assert.ok(程.天气.深 <= 0.05, `等完还有 ${程.天气.深}`); assert.equal(程.大浪, null);
});

test('风暴里船头迎着浪就不丢货；看见浪再转舵也来得及', () => {
  const 用 = { 丢: 0 }, { 程, 话 } = 进风暴(用); let 起 = 0;
  开(程, 6, (t) => { const q = 程.大浪; if (!q) return; 起 ||= t; // 看见浪一秒以后才动手，用键盘转
    if (t - 起 < 1) return; const 差 = Math.atan2(-q.dx, q.dz) - 程.航, d = Math.atan2(Math.sin(差), Math.cos(差)); 程.转 = q.离 > 0 && Math.abs(d) > 0.2 ? Math.sign(d) : 0; });
  assert.ok(起 > 0); assert.equal(用.丢, 0); assert.ok(话.some((s) => s.includes('船头顶了上去')));
});

test('夜看钟点，不看风暴：白天在风暴里不算夜，半夜晴着也是夜', () => {
  const 里 = 进风暴({}).程; (里 as unknown as { 时: number }).时 = 12; 开(里, 0.1); assert.ok(里.天气.深 > 0.7 && 里.夜 < 0.05, `${里.夜}`);
  const 外 = 起({ 处: 点到([-30, 5]) }).程; (外 as unknown as { 时: number }).时 = 0; 开(外, 0.1); assert.ok(外.夜 > 0.95); (外 as unknown as { 时: number }).时 = 12; 开(外, 0.1); assert.ok(外.夜 < 0.05);
});

test('照商路走，绝大多数时候躲得开风暴', () => {
  let 遇 = 0, 趟 = 0; for (let k = 0; k < 14; k++) { const { 程 } = 起({ 处: 泊水(w, k % 2 ? 'lisbon' : 'fujian'), 到: { 点: 泊水(w, k % 2 ? 'salvador' : 'manila'), 港: 'x' }, 几季: k % 2 ? 2 : 1, T: 20 + k }); let 深 = 0; 开(程, 200, () => { 深 = Math.max(深, 程.天气.深); }); 趟++; if (深 > 0.45) 遇++; assert.equal(程.到了, 'x'); }
  assert.ok(遇 <= 趟 * 0.3, `${趟} 趟里有 ${遇} 趟扎进了风暴`);
});
