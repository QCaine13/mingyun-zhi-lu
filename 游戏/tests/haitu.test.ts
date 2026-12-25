// 大地图：航线不上岸，城不下海，山和树不长在水里。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { loadFineIndex, loadFineTile, loadWorld } from '../tools/world/load.ts';
import { tileCoordsOf } from '../src/sea/coords.ts';
import { 算地, Kind, type 地料 } from '../src/命运/海图/地.ts';
import { 找路, 到点, 点到, 距, 长, 躲, 挪, 翻段, 起航向 } from '../src/命运/海图/航线.ts';
import { 城样们, 泊水, 站 } from '../src/命运/海图/小城.ts';

const { world, manifest } = loadWorld(), idx = loadFineIndex(manifest.fine!), 存 = new Map<string, 地料>();
const 位: Record<string, [number, number, number, number?]> = JSON.parse(readFileSync(new URL('../src/命运/海图/城位.json', import.meta.url), 'utf8'));
const 块 = (id: string) => { let t = 存.get(id); if (!t) 存.set(id, (t = 算地(world, loadFineTile(idx, id)))); return t; };
const 是啥 = (lon: number, lat: number) => { const t = 块(tileCoordsOf([lon, lat]).id); return t.kind[Math.min(1199, Math.floor((t.frame.north - lat) * 120)) * 1200 + Math.min(1199, Math.floor((lon - t.frame.west) * 120))]; };

test('泉州和马德拉斯之间，来回的航线全程在海上，长短合适', () => {
  for (const [a, b] of [['fujian', 'coromandel'], ['coromandel', 'fujian']]) {
    const 路 = 找路(world, 泊水(world, a), 泊水(world, b));
    assert.ok(路, '找得到航线');
    assert.ok(长(路) > 380 && 长(路) < 520, `长 ${长(路)}`);
    // 照船的走法走一遍：小岛要躲开，一步都不能踩上陆地
    const 水 = (p: { x: number; z: number }) => { const [lon, lat] = 到点(p); return 是啥(lon, lat) === Kind.Sea; };
    let 处 = 路[0], 段 = 0, 步 = 0, 航 = 起航向(路); const 终 = 路.at(-1)!;
    while (距(处, 终) > 1.5 && 步 < 9000) {
      段 = 翻段(world, 路, 段, 处); const q = 路[段 + 1], 向 = 躲(处, Math.atan2(q.x - 处.x, 处.z - q.z), 水, Math.min(3.2, 距(处, 终)));
      航 += Math.atan2(Math.sin(向 - 航), Math.cos(向 - 航)) * 0.08;
      处 = 挪(处, 航, 0.12, 水) ?? 处; 步++;
      assert.ok(水(处), `${到点(处)} 压上了陆地`);
    }
    assert.ok(距(处, 终) <= 1.5, `没走到，停在 ${到点(处)}`);
    assert.ok(步 * 0.12 < 长(路) * 1.12, `绕得太远 ${步 * 0.12}`);
  }
});
test('伦敦的船绕好望角，不钻北极，一步也不压陆地', () => {
  const 水 = (p: { x: number; z: number }) => { const [lon, lat] = 到点(p); return 是啥(lon, lat) === Kind.Sea; };
  for (const [a, b, 短, 远] of [['london', 'coromandel', 1450, 1620], ['coromandel', 'london', 1450, 1620], ['london', 'fujian', 1850, 2050], ['fujian', 'london', 1850, 2050]] as const) {
    const 路 = 找路(world, 泊水(world, a), 泊水(world, b));
    assert.ok(路, '找得到航线');
    assert.ok(长(路) > 短 && 长(路) < 远, `${a}→${b} 长 ${长(路)}`);
    const 纬 = 路.map((p) => 到点(p)[1]);
    assert.ok(Math.max(...纬) < 62 && Math.min(...纬) < -34 && Math.min(...纬) > -50, `${a}→${b} 纬度 ${Math.min(...纬)}～${Math.max(...纬)}`);
    if (b === 'coromandel' || a === 'coromandel') assert.ok(路.some((p) => { const [x, y] = 到点(p); return x > 79 && x < 83 && y < 6.5; }), '绕锡兰南边，不穿亚当桥');
    let 处 = 路[0], 段 = 0, 步 = 0, 航 = 起航向(路); const 终 = 路.at(-1)!;
    while (距(处, 终) > 1.5 && 步 < 30000) {
      段 = 翻段(world, 路, 段, 处); const q = 路[段 + 1], 向 = 躲(处, Math.atan2(q.x - 处.x, 处.z - q.z), 水, Math.min(3.2, 距(处, 终)));
      航 += Math.atan2(Math.sin(向 - 航), Math.cos(向 - 航)) * 0.08;
      处 = 挪(处, 航, 0.12, 水) ?? 处; 步++;
      assert.ok(水(处), `${到点(处)} 压上了陆地`);
    }
    assert.ok(距(处, 终) <= 1.5, `没走到，停在 ${到点(处)}`);
  }
});
test('去阿勒颇的船穿直布罗陀，停在伊斯肯德伦，来回一步也不压陆地', () => {
  const 水 = (p: { x: number; z: number }) => { const [lon, lat] = 到点(p); return 是啥(lon, lat) === Kind.Sea; };
  for (const [a, b] of [['london', 'aleppo'], ['aleppo', 'london']]) {
    const 路 = 找路(world, 泊水(world, a), 泊水(world, b));
    assert.ok(路, '找得到航线');
    assert.ok(长(路) > 480 && 长(路) < 600, `${a}→${b} 长 ${长(路)}`);
    assert.ok(路.some((p) => { const [x, y] = 到点(p); return x > -6.2 && x < -5 && y > 35.7 && y < 36.3; }), '走直布罗陀');
    let 处 = 路[0], 段 = 0, 步 = 0, 航 = 起航向(路); const 终 = 路.at(-1)!;
    while (距(处, 终) > 1.5 && 步 < 12000) {
      段 = 翻段(world, 路, 段, 处); const q = 路[段 + 1], 向 = 躲(处, Math.atan2(q.x - 处.x, 处.z - q.z), 水, Math.min(3.2, 距(处, 终)));
      航 += Math.atan2(Math.sin(向 - 航), Math.cos(向 - 航)) * 0.08;
      处 = 挪(处, 航, 0.12, 水) ?? 处; 步++;
      assert.ok(水(处), `${到点(处)} 压上了陆地`);
    }
    assert.ok(距(处, 终) <= 1.5, `没走到，停在 ${到点(处)}`);
  }
});
test('每座小城都站在陆地上，离自己的港口不远', () => {
  for (const [id, 名, lon, lat, 样名] of 站) {
    // 那霸的岛比城还窄，脚下垫了一圈沙洲：沙洲上算陆地，但船不许停在沙洲里
    const [x, y, , 沙 = 0] = 位[id], 样 = 城样们[样名], 在沙上 = (a: number, b: number) => Math.hypot(a - x, b - y) * 8 < 沙; let 海 = 0;
    if (沙) assert.ok(距(泊水(world, id), 点到([x, y])) > 沙 + 0.5, `${名} 的船停到沙洲上去了`);
    assert.ok(距(点到([x, y]), 点到([lon, lat])) < 4, `${名} 挪得太远`);
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const a = x + ((u / 2) * 样.宽 * 样.比) / 2 / 8, b = y - ((v / 2) * 样.深 * 样.比) / 2 / 8; if (是啥(a, b) === Kind.Sea && !在沙上(a, b)) 海++; }
    assert.ok(海 <= 4, `${名} 有 ${海}/25 在海里`);
  }
});
test('山、树、兽都在陆地上；赤道有雨林没有雪杉', () => {
  for (const id of ['29-6', '28-8']) {
    const t = 块(id), 地 = (x: number, z: number) => t.kind[Math.floor(z * 15) * 1200 + Math.floor(x * 15)];
    assert.ok(t.山.length > 80 && t.树.length > 6000 && t.兽.length > 50, `${id} 该有山有树有兽`);
    for (const [d, 步] of [[t.山, 8], [t.树, 6], [t.兽, 5]] as const) for (let i = 0; i < d.length; i += 步) assert.equal(地(d[i], d[i + 2]), Kind.Land);
  }
});
test('往岸上硬撞，船也不会压上陆地', () => {
  const 水 = (p: { x: number; z: number }) => { const [lon, lat] = 到点(p); return 是啥(lon, lat) === Kind.Sea; };
  for (const [id] of 站) for (let k = 0; k < 16; k++) {
    let 处 = 泊水(world, id); if (!水(处)) continue;
    for (let i = 0; i < 400; i++) { 处 = 挪(处, (k / 16) * Math.PI * 2, 0.12, 水) ?? 处; assert.ok(水(处), `${id} 朝 ${k} 压上了陆地 ${到点(处)}`); }
  }
});
