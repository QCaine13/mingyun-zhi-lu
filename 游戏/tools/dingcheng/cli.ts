// 给大地图上的小城找落脚处：离港口近、城脚全在陆地上，跨图块也算得对。结果写进 src/命运/海图/城位.json
// 用法（先开着开发服务器）：node tools/dingcheng/cli.ts [http://localhost:5198/world/]
import { writeFileSync } from 'node:fs';
import { loadBrowserFineIndex, loadBrowserFineTile, loadBrowserWorld } from '../../src/world/browser.ts';
import { tileCoordsOf } from '../../src/sea/coords.ts';
import { 算地, Kind, STEP, type 地料 } from '../../src/命运/海图/地.ts';
import { 城样们, 站 } from '../../src/命运/海图/小城.ts';

const u = new URL(process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:5198/world/');
const [world, idx] = await Promise.all([loadBrowserWorld(u), loadBrowserFineIndex(u)]);
const 存 = new Map<string, 地料>();
const 块 = async (id: string) => { let t = 存.get(id); if (!t) 存.set(id, (t = 算地(world, await loadBrowserFineTile(u, idx, id)))); return t; };
if (process.argv.includes('--缝')) {
  const a = await 块('25-7'), b = await 块('26-7'); let 差 = 0;
  for (let y = 0; y < 1200; y++) if (a.level[y * 1200 + 1199] !== b.level[y * 1200] || a.kind[y * 1200 + 1199] !== b.kind[y * 1200]) 差++;
  console.log('接缝处高低或水陆不同的格子', 差, '/1200');
}
const 出: Record<string, [number, number, number]> = {};
for (const [id, , lon, lat, 样名] of 站) {
  const 样 = 城样们[样名], 半宽 = 样.宽 * 样.比 * 7, 半深 = 样.深 * 样.比 * 6, gx = Math.round((lon + 180) * 120), gy = Math.round((90 - lat) * 120);
  for (const dx of [-90, 90]) for (const dy of [-90, 90]) await 块(tileCoordsOf([(gx + dx) / 120 - 180, 90 - (gy + dy) / 120]).id);
  const 看 = (X: number, Y: number): [number, number] => { const t = 存.get(`${Math.floor(X / 1200)}-${Math.floor(Y / 1200)}`); if (!t) return [0, 0]; const i = (Y % 1200) * 1200 + (X % 1200); return [t.kind[i], t.level[i]]; };
  let 最 = -1e9, bx = gx, by = gy;
  for (let y = gy - 60; y <= gy + 60; y += 2) for (let x = gx - 60; x <= gx + 60; x += 2) {
    let 扣 = 0; const L = 看(x, y)[1];
    for (let v = -4; v <= 4; v++) for (let w = -4; w <= 4; w++) { const [k, l] = 看(Math.round(x + (w / 4) * 半宽), Math.round(y + (v / 4) * 半深)); 扣 += k === Kind.Sea ? 12 : k === Kind.Inland ? 1.5 : Math.abs(l - L) * 0.5; }
    const 分 = -扣 - Math.hypot(x - gx, y - gy) * 1.6; if (分 > 最) { 最 = 分; bx = x; by = y; }
  }
  出[id] = [+((bx + 0.5) / 120 - 180).toFixed(4), +(90 - (by + 0.5) / 120).toFixed(4), +(看(bx, by)[1] * STEP).toFixed(2)];
  console.log(id, 出[id], '挪了', Math.round(Math.hypot(bx - gx, by - gy)), '像素，分', Math.round(最));
}
writeFileSync(new URL('../../src/命运/海图/城位.json', import.meta.url), JSON.stringify(出, null, 1) + '\n');
