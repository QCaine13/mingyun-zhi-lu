// 给大地图上的小城找落脚处：离港口近、城脚全在陆地上，跨图块也算得对。结果写进 src/命运/海图/城位.json
// 用法（先开着开发服务器）：node tools/dingcheng/cli.ts [http://localhost:5198/world/]
import { writeFileSync } from 'node:fs';
import { loadBrowserFineIndex, loadBrowserFineTile, loadBrowserWorld } from '../../src/world/browser.ts';
import { tileCoordsOf } from '../../src/sea/coords.ts';
import { 算地, Kind, STEP, type 地料 } from '../../src/命运/海图/地.ts';
import { 城样们, 站 } from '../../src/命运/海图/小城.ts';
import { 岛们, 名沉船 } from '../../src/命运/海图/见闻.ts';
import { 是海 } from '../../src/命运/海图/航线.ts';

const u = new URL(process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:5198/world/');
const [world, idx] = await Promise.all([loadBrowserWorld(u), loadBrowserFineIndex(u)]);
const 存 = new Map<string, 地料>();
const 块 = async (id: string) => { let t = 存.get(id); if (!t) 存.set(id, (t = 算地(world, await loadBrowserFineTile(u, idx, id)))); return t; };
if (process.argv.includes('--缝')) {
  const a = await 块('25-7'), b = await 块('26-7'); let 差 = 0;
  for (let y = 0; y < 1200; y++) if (a.level[y * 1200 + 1199] !== b.level[y * 1200] || a.kind[y * 1200 + 1199] !== b.kind[y * 1200]) 差++;
  console.log('接缝处高低或水陆不同的格子', 差, '/1200');
}
const 出: Record<string, number[]> = {};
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
  // 岛比城还窄（那霸）：找遍了也有大半只脚踩在水里，就照海岛的办法，留在原处，垫一圈沙洲
  const 窄 = 最 < -300; if (窄) { bx = gx + 4; by = gy; }
  出[id] = [+((bx + 0.5) / 120 - 180).toFixed(4), +(90 - (by + 0.5) / 120).toFixed(4), 窄 ? 0.1 : +(看(bx, by)[1] * STEP).toFixed(2), ...(窄 ? [Math.round(样.宽 * 样.比 * 65) / 100] : [])];
  console.log(id, 出[id], '挪了', Math.round(Math.hypot(bx - gx, by - gy)), '像素，分', Math.round(最));
}
writeFileSync(new URL('../../src/命运/海图/城位.json', import.meta.url), JSON.stringify(出, null, 1) + '\n');

/** 在细海岸线上找一处开阔的水：周围一圈（半径 r，地图单位）全是海。价：离得多远、偏不偏，越小越好 */
async function 开阔水(lon: number, lat: number, r: number, 价: (dx: number, dz: number) => number): Promise<[number, number]> {
  const gx = Math.round((lon + 180) * 120), gy = Math.round((90 - lat) * 120), R = 120, n = r * 15;
  for (const dx of [-R - n, 0, R + n]) for (const dy of [-R - n, 0, R + n]) await 块(tileCoordsOf([((gx + dx) / 120) - 180, 90 - (gy + dy) / 120]).id);
  const 是水 = (X: number, Y: number) => { const t = 存.get(`${Math.floor(X / 1200)}-${Math.floor(Y / 1200)}`); return !!t && t.kind[(Y % 1200) * 1200 + (X % 1200)] === Kind.Sea; };
  let 最 = 1e9, 出: [number, number] | null = null;
  for (let y = -R; y <= R; y += 3) for (let x = -R; x <= R; x += 3) {
    const v = 价(x / 15, y / 15); if (v >= 最 || !是海(world, (gx + x) / 15, (gy + y) / 15)) continue;
    let 全 = 是水(gx + x, gy + y); for (let k = 1; k <= 2 && 全; k++) for (let i = 0; i < 16 && 全; i++) 全 = 是水(Math.round(gx + x + Math.cos(i * 0.3927) * n * k / 2), Math.round(gy + y + Math.sin(i * 0.3927) * n * k / 2));
    if (全) { 最 = v; 出 = [+((gx + x) / 120 - 180).toFixed(4), +(90 - (gy + y) / 120).toFixed(4)]; }
  }
  if (!出) throw new Error(`${lon},${lat} 附近找不到开阔的水`); return 出;
}

// 海岛：不许挪到隔壁的大岛上去；地比村子还小的，记一个沙洲的大小（地图单位），画图时垫在底下
const 岛出: Record<string, [number, number, number, number, number, number]> = {};
for (const [id, q] of Object.entries(岛们)) {
  const 样 = 城样们[q.样 ?? '棕村'], 半宽 = 样.宽 * 样.比 * 7, 半深 = 样.深 * 样.比 * 6, gx = Math.round((q.处[0] + 180) * 120), gy = Math.round((90 - q.处[1]) * 120);
  for (const dx of [-60, 60]) for (const dy of [-60, 60]) await 块(tileCoordsOf([(gx + dx) / 120 - 180, 90 - (gy + dy) / 120]).id);
  const 看 = (X: number, Y: number): [number, number] => { const t = 存.get(`${Math.floor(X / 1200)}-${Math.floor(Y / 1200)}`); if (!t) return [0, 0]; const i = (Y % 1200) * 1200 + (X % 1200); return [t.kind[i], t.level[i]]; };
  const 湿 = (x: number, y: number) => { let n = 0; for (let v = -4; v <= 4; v++) for (let w = -4; w <= 4; w++) if (看(Math.round(x + (w / 4) * 半宽), Math.round(y + (v / 4) * 半深))[0] === Kind.Sea) n++; return n / 81; };
  let 最 = 1e9, bx = gx, by = gy;
  for (let y = gy - 24; y <= gy + 24; y++) for (let x = gx - 24; x <= gx + 24; x++) { const 分 = 湿(x, y) * 40 + Math.hypot(x - gx, y - gy); if (分 < 最) { 最 = 分; bx = x; by = y; } }
  const 沙 = 湿(bx, by) > 0.16 ? (q.样 ? 1.15 : 0.95) : 0;
  // 船停哪儿：离村子最近的开阔水，紧挨着正南的那一小片不要（船身会挡住房子）
  const 经 = (bx + 0.5) / 120 - 180, 纬 = 90 - (by + 0.5) / 120;
  岛出[id] = [+((bx + 0.5) / 120 - 180).toFixed(4), +(90 - (by + 0.5) / 120).toFixed(4), 沙 ? 0.1 : +(看(bx, by)[1] * STEP).toFixed(2), 沙, ...(await 开阔水(经, 纬, 0.8, (dx, dz) => { const d = Math.hypot(dx, dz); return d < 沙 + 1.3 ? 1e9 : d + (dz < 0 ? 0.6 : dz < 1.8 && Math.abs(dx) < 2.2 ? (1.8 - dz) * 1.2 : 0); }))];
  console.log(id, 岛出[id], '挪了', Math.round(Math.hypot(bx - gx, by - gy)), '湿', 湿(bx, by).toFixed(2));
}
writeFileSync(new URL('../../src/命运/海图/岛位.json', import.meta.url), JSON.stringify(岛出, null, 1) + '\n');
const 沉出: Record<string, [number, number]> = {};
for (const [id, q] of Object.entries(名沉船)) { 沉出[id] = await 开阔水(q.处[0], q.处[1], 1, (dx, dz) => Math.hypot(dx, dz)); console.log(id, 沉出[id], '挪了', (Math.hypot(沉出[id][0] - q.处[0], 沉出[id][1] - q.处[1])).toFixed(2), '度'); }
writeFileSync(new URL('../../src/命运/海图/沉位.json', import.meta.url), JSON.stringify(沉出, null, 1) + '\n');
