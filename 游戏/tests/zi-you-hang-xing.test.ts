// 自由航行、会移动的风暴、海上见闻：全是纯计算，不开画面。
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld } from '../tools/world/load.ts';
import { shoreDistanceAt } from '../src/world/world.ts';
import { 天候, 几月, 差经, 风暴深, type 天气表 } from '../src/命运/海图/天候.ts';
import { 见闻册, 岛们, 名沉船, 初见 } from '../src/命运/海图/见闻.ts';
import { 找路, 前头撞, 点到, 到点, 长, 距, 是海 } from '../src/命运/海图/航线.ts';
import { 泊水, 站, 城样们 } from '../src/命运/海图/小城.ts';
import 岛位 from '../src/命运/海图/岛位.json' with { type: 'json' };

const 载 = (p: string): Promise<Record<string, unknown>> => import(new URL(p, import.meta.url).href);
type 世型 = { 价: Record<string, Record<string, number>> };
const 本体 = (await 载('../../世界/经济本体.mjs')).default as { 天气: 天气表; 物: Record<string, unknown> };
const { 起始, 过一季, 标价 } = (await 载('../../世界/经济.mjs')) as unknown as { 起始: (b: unknown, n: number) => 世型; 过一季: (b: unknown, s: 世型) => void; 标价: (b: unknown, v: number) => number };

const { world: w } = loadWorld(), 天 = new 天候(w, 本体.天气, 1234), 册 = new 见闻册(w, 1234);
const 时刻 = Array.from({ length: 160 }, (_, i) => 20 + i / 10);

test('同一局的天气处处一致，换一局就不同', () => {
  const 又 = new 天候(w, 本体.天气, 1234), 另 = new 天候(w, 本体.天气, 99);
  for (const T of [20.3, 21.7, 23.1]) assert.deepEqual(又.风暴们(T), 天.风暴们(T));
  assert.ok(时刻.some((T) => JSON.stringify(另.风暴们(T).map((b) => b.id + b.x)) !== JSON.stringify(天.风暴们(T).map((b) => b.id + b.x))));
});

test('风暴够大、会走，几处海上能同时有', () => {
  const 路 = new Map<string, { x: number; z: number }[]>(); let 最多 = 0;
  for (const T of 时刻) { const 们 = 天.风暴们(T); 最多 = Math.max(最多, 们.length); for (const b of 们) { if (b.强 > 0.6) assert.ok(b.半径 >= 14, `${b.id} 半径 ${b.半径}`); (路.get(b.id) ?? 路.set(b.id, []).get(b.id)!).push(b); } }
  assert.ok(最多 >= 3, `最多同时 ${最多} 团`);
  const 走得远 = [...路.values()].filter((p) => p.length > 5).map((p) => Math.hypot(差经(p.at(-1)!.x - p[0].x), p.at(-1)!.z - p[0].z));
  assert.ok(走得远.length > 10 && 走得远.filter((d) => d > 10).length > 走得远.length * 0.7, 走得远.map(Math.round).join(' '));
});

test('风暴只在该有的月份生出来，两个半球转向相反', () => {
  const 首 = new Map<string, { 名: string; T: number }>();
  for (let T = 20; T < 36; T += 0.05) for (const b of 天.风暴们(T)) { if (!首.has(b.id)) 首.set(b.id, { 名: b.名, T }); assert.equal(b.北, b.z < 720); }
  for (const { 名, T } of 首.values()) if (T > 20.1) { const 月 = 几月(T), 准 = 本体.天气[名].月; assert.ok(准.includes(月) || 准.includes((月 + 10) % 12 + 1), `${名} 在 ${月} 月生出来`); }
});

test('风暴横在航线上，就绕开它；绕过去的路真的不进风暴', () => {
  const a = 泊水(w, 'lisbon'), b = 泊水(w, 'salvador'), 直 = 找路(w, a, b)!, 中 = 直[Math.floor(直.length / 2)];
  const 圈 = { ...中, 半径: 26 }, 深 = (p: { x: number; z: number }) => 风暴深({ ...圈, 强: 1 }, p);
  assert.notEqual(前头撞(直, 0, a, 1e4, 深), null);
  const 绕 = 找路(w, a, b, [圈])!; assert.equal(前头撞(绕, 0, a, 1e4, 深), null); assert.ok(长(绕) < 长(直) * 1.4);
});

test('太平洋走得过去，坐标在 180 度线上不跳', () => {
  const 路 = 找路(w, 泊水(w, 'manila'), 点到([-100, 16.5]))!; assert.ok(路); assert.ok(长(路) < 1500, `${长(路)}`);
  for (let i = 1; i < 路.length; i++) assert.ok(Math.abs(路[i].x - 路[i - 1].x) < 400);
});

test('每座岛都在自己的位置上，船能从港口开到', () => {
  assert.equal(Object.keys(岛位).length, Object.keys(岛们).length);
  for (const s of 册.岛水) {
    const q = 岛们[s.id], [经, 纬, , 半] = (岛位 as unknown as Record<string, number[]>)[s.id];
    assert.ok(Math.hypot(经 - q.处[0], 纬 - q.处[1]) < 0.35, `${q.名} 的摆件挪太远`); assert.ok(是海(w, s.x, s.z)); assert.ok(距(s, 点到([经, 纬])) < 6, `${q.名} 的泊处离岸 ${距(s, 点到([经, 纬])).toFixed(1)}`);
    assert.ok(距(s, 点到([经, 纬])) > 半 + 0.5, `${q.名} 的船停到沙洲上去了`);
    assert.ok(找路(w, 泊水(w, 'lisbon'), s), `${q.名} 开不到`); if (q.样) assert.ok(城样们[q.样]);
    for (const [, , 经2, 纬2] of 站) assert.ok(Math.hypot(经 - 经2, 纬 - 纬2) > 0.5, `${q.名} 压着一座城`);
  }
});

test('有名的沉船都在海里，离说的地方不远', () => {
  for (const [id, q] of Object.entries(名沉船)) { const h = 册.附近(点到(q.处), 20, 12).find((o) => o.id === `沉:${id}`); assert.ok(h, `${q.名} 不在附近`); assert.ok(是海(w, h.x, h.z)); }
});

test('海里到处有东西，每一种都碰得着', () => {
  const 数: Record<string, number> = {}; let 空 = 0, 总 = 0;
  for (let lon = -170; lon < 180; lon += 9) for (let lat = -54; lat < 66; lat += 6) { const p = 点到([lon, lat]); if (!是海(w, p.x, p.z)) continue; 总++; const 们 = 册.附近(p, 21.4); if (!们.length) 空++; for (const q of 们) { 数[q.种] = (数[q.种] ?? 0) + 1; assert.ok(q.现 >= 0 && q.现 <= 1); if (q.种 === '飞鱼') assert.ok(Math.abs(到点(q)[1]) < 30); } }
  for (const 种 of Object.keys(初见)) assert.ok(数[种] > 3, `${种} 只有 ${数[种]}`); assert.ok(空 < 总 * 0.45, `${空}/${总} 处什么也没有`);
});

test('捞上来的、岛上换的都是市面上有的货；换货占不了大便宜', () => {
  const 世 = 起始(本体, 7); for (let i = 0; i < 24; i++) 过一季(本体, 世);
  const 中 = (k: string) => { const a = Object.keys(世.价).map((c) => 标价(本体, 世.价[c][k])).sort((x, y) => x - y); return a[a.length >> 1]; };
  const 真货 = (k: string) => assert.ok(k in 本体.物 && Number.isFinite(中(k)), `没有这种货：${k}`);
  for (const q of Object.values(岛们)) for (const [给, 得] of q.换 ?? []) { 真货(给); 真货(得); const 比 = 中(得) / 中(给); assert.ok(比 > 0.45 && 比 < 2.1, `${q.名}：${给}换${得} ${比.toFixed(2)}`); }
  for (const id of Object.keys(名沉船)) { const { 有 } = 册.捞(`沉:${id}`); if (typeof 有 === 'string') 真货(有); }
  for (let i = 0; i < 200; i++) for (const id of [`沉:${i},7`, `货箱:${i},3,20,0`]) { const { 有 } = 册.捞(id); if (typeof 有 === 'string') 真货(有); else assert.ok(有 >= 0 && 有 < 40); assert.deepEqual(册.捞(id), 册.捞(id)); }
  assert.equal(册.捞('龙涎:3,9,20,1').有, '龙涎香');
});

test('龙涎香只漂在离岸远的暖海里，比货箱难遇得多', () => {
  let 香 = 0, 箱 = 0; const 看过 = new Set<string>();
  for (let 种 = 1; 种 <= 14; 种++) { const 局 = new 见闻册(w, 种 * 733); for (let 经 = -180; 经 < 180; 经 += 8) for (let 纬 = -48; 纬 <= 48; 纬 += 8) for (const q of 局.附近(点到([经, 纬]), 20.5, 34)) {
    if (q.种 === '货箱') 箱++; if (q.种 !== '龙涎') continue; 香++; 看过.add(q.id); const ll = 到点(q); assert.ok(Math.abs(ll[1]) < 43 && (shoreDistanceAt(w, ll) ?? 0) > 50, `${ll} 离岸太近`);
  } }
  assert.ok(看过.size >= 5 && 香 < 箱 * 0.1, `龙涎香 ${香}，货箱 ${箱}`);
});

test('打听到的是没见过的，问完就没有了', () => {
  const 见 = new Set<string>(); for (let q; (q = 册.打听(点到([0, 0]), (id) => 见.has(id)));) { assert.ok(!见.has(q.id)); 见.add(q.id); } assert.ok(见.size > 40);
});
