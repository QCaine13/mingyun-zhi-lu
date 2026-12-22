// 货物、银子、箭头的小像素图：和城市同一套画法（色带 + 抖动），画一次就缓存成图片。
import { PixCore as Pix, type RGB, hex, pick, ramp } from '../art/pixcore.ts';

const INK = hex('#1c120d');
const 缓存 = new Map<string, string>();

function 描边(p: Pix): void {
  const 边: [number, number][] = [];
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    if (p.alpha(x, y)) continue;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (x + a >= 0 && y + b >= 0 && x + a < p.w && y + b < p.h && p.alpha(x + a, y + b)) { 边.push([x, y]); break; }
  }
  for (const [x, y] of 边) p.put(x, y, INK);
}

const 画法: Record<string, (p: Pix) => void> = {
  粮食(p) { // 敞口的米袋
    const 袋 = ramp('#5a4424', '#80643a', '#a88954', '#cbb078', '#e4cf9c');
    for (let y = 8; y < 22; y++) for (let x = 2; x < 22; x++) {
      const u = (x - 12) / (7.2 + Math.sin((y - 8) / 14 * 2.6) * 2.4);
      if (Math.abs(u) < 1) p.put(x, y, pick(袋, 0.78 - (u + 1) * 0.26 - (y > 19 ? 0.15 : 0) - ((x * 3 + y) % 7 === 0 ? 0.14 : 0), x, y, 0.3));
    }
    const 米 = ramp('#b7a57c', '#ddd0a8', '#f3ead0');
    for (let y = 3; y < 10; y++) for (let x = 5; x < 20; x++) if (((x - 12) / 7) ** 2 + ((y - 8) / 5) ** 2 < 1) p.put(x, y, pick(米, 0.95 - (x - 5) * 0.045, x, y, 0.7));
    for (const x of [6, 7, 16, 17]) p.put(x, 10, 袋[1]);
  },
  棉花(p) { // 三朵裂开的棉桃
    const 白 = ramp('#8c93a0', '#b9bec6', '#dcdfe1', '#f3f3ef', '#ffffff');
    const 叶 = ramp('#2c3a1c', '#4a5d2a', '#6c823c');
    for (let y = 12; y < 23; y++) p.put(12, y, hex('#5a4326')), p.put(11, y, hex('#3c2c1a'));
    for (const [cx, cy, r] of [[7, 11, 5.4], [17, 12, 5], [12, 7, 5.8]]) {
      for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
        const dx = x - cx, dy = y - cy, 瓣 = Math.hypot(dx, dy) - r - Math.sin(Math.atan2(dy, dx) * 4 + cx) * 0.7;
        if (瓣 < 0) p.put(x, y, pick(白, 0.88 - (dx + dy) / r * 0.24 - (Math.abs(dx) < 0.6 || Math.abs(dy - 1) < 0.6 ? 0.22 : 0), x, y, 0.3));
      }
      for (let a = -3; a <= 3; a++) p.put(Math.round(cx + a), Math.round(cy + r - Math.abs(a) * 0.4), 叶[1 + (a & 1)]);
    }
  },
  茶(p) { // 贴红纸的锡茶箱，箱口露着叶子
    const 木 = ramp('#3a2412', '#5c3b1e', '#83582f', '#a87843', '#c99a5e');
    const 茶 = ramp('#1e2a16', '#33451f', '#50692f', '#789045');
    for (let y = 3; y < 9; y++) for (let x = 4; x < 21; x++) if (y > 7 - Math.sin((x - 3) / 18 * 3.14) * 4.4) p.put(x, y, pick(茶, ((x * 5 + y * 7) % 9) / 9, x, y, 0.4));
    for (let y = 9; y < 22; y++) for (let x = 3; x < 22; x++) p.put(x, y, x === 3 || y === 9 ? 木[4] : x > 19 || y > 20 ? 木[0] : (x - 3) % 6 === 0 ? 木[1] : pick(木, 0.62 - (y % 5 === 0 ? 0.18 : 0), x, y, 0.4));
    for (let y = 11; y < 20; y++) for (let x = 8; x < 17; x++) p.put(x, y, x === 8 || x === 16 || y === 11 || y === 19 ? hex('#e0b04a') : hex('#b23524'));
    for (const [x, y] of [[10, 13], [11, 13], [12, 13], [13, 13], [14, 13], [11, 12], [13, 12], [12, 15], [11, 16], [13, 16], [10, 17], [14, 17], [12, 16], [12, 17], [12, 18]]) p.put(x, y, INK);
  },
  印花棉布(p) { // 叠好的两匹：靛蓝底白花、茜红底小花
    const 蓝 = ramp('#17223f', '#24386a', '#365493', '#5478b8'), 红 = ramp('#4a1512', '#7d2a20', '#ae4531', '#d0694a');
    const 匹 = (y0: number, h: number, r: readonly RGB[], 花: RGB) => {
      for (let y = y0; y < y0 + h; y++) for (let x = 2; x < 22; x++) {
        const 端 = x > 17, v = 端 ? 0.35 - ((y - y0) % 2) * 0.22 : 0.72 - (y - y0) / h * 0.42;
        p.put(x, y, y === y0 ? r[3] : pick(r, v, x, y, 0.2));
        if (!端 && y > y0) { const a = (x + (Math.floor((y - y0) / 4) % 2) * 3) % 6, b = (y - y0) % 4; if ((a === 2 && b !== 0) || (b === 2 && a > 0 && a < 4)) p.put(x, y, a === 2 && b === 2 ? hex('#e3b04a') : 花); }
      }
    };
    匹(13, 9, 蓝, hex('#e6e9ea')); 匹(4, 9, 红, hex('#f0d9b8'));
    for (let x = 6; x < 14; x++) p.put(x, 3, 红[3]);
  },
  生丝(p) { // 三绞拧起来的丝，中间扎红绳
    const 丝 = ramp('#8f7a4a', '#c2ab72', '#e6d5a2', '#f8efcf', '#fffbea');
    for (const [cx, 底] of [[4, 20], [20, 20], [12, 22]]) for (let y = 3; y < 底; y++) {
      const 半 = 1.2 + 1.9 * Math.abs(Math.cos((y - 3) / (底 - 4) * Math.PI)) ** 0.8;
      for (let x = Math.ceil(cx - 半); x <= cx + 半; x++) p.put(x, y, pick(丝, 0.8 - (x - cx) / 半 * 0.22 - ((x + y) % 3 === 0 ? 0.3 : 0), x, y, 0.2));
    }
    for (const [cx, y] of [[4, 11], [20, 11], [12, 12]]) for (let x = cx - 1; x <= cx + 1; x++) p.put(x, y, hex('#b5392a')), p.put(x, y + 1, hex('#7d2019'));
  },
  羊毛(p) { // 一整张卷起来的羊毛，捆着麻绳
    const 毛 = ramp('#857a68', '#b3a78f', '#d6cbb2', '#eee6d2', '#fbf7ea');
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
      const a = Math.atan2(y - 13, x - 12), 边 = 1 + 0.09 * Math.sin(a * 9), u = (x - 12) / 10.4, v = (y - 13) / 8.4;
      if (Math.hypot(u, v) < 边) p.put(x, y, pick(毛, 0.78 - (u + v) * 0.24 + Math.sin(x * 1.7 + Math.sin(y * 1.3) * 2) * Math.cos(y * 1.5) * 0.24, x, y, 0.3));
    }
    for (let y = 5; y < 22; y++) for (const x of [8, 16]) p.put(x + (y < 8 || y > 19 ? (x < 12 ? 1 : -1) : 0), y, y % 2 ? hex('#7a5a30') : hex('#a37e48'));
  },
  铜(p) { // 三块粗铜锭
    const 铜 = ramp('#4d1f12', '#83391f', '#b85c33', '#dd8a58', '#f6bd90');
    const 锭 = (x0: number, y0: number) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 12; x++) { const 收 = y < 3 ? 2 - y : 0; if (x >= 收 && x < 12 - 收) p.put(x0 + x, y0 + y, y < 3 ? pick(铜, 0.96 - x * 0.02, x, y, 0.3) : pick(铜, 0.58 - (y - 3) * 0.08 - (x > 9 ? 0.2 : 0), x, y, 0.3)); } };
    锭(6, 4); 锭(0, 13); 锭(12, 13);
    for (const [x, y] of [[9, 9], [4, 18], [17, 19], [8, 17]]) p.put(x, y, hex('#5f9a80'));
  },
  木材(p) { // 三根剥了皮的原木，露着年轮
    const 皮 = ramp('#3b2412', '#5d3b1f', '#855a31', '#ab7c48'), 心 = ramp('#a8763f', '#d0a062', '#ecc88b');
    for (const [y0, x0] of [[4, 5], [13, 1], [13, 8]]) {
      const 长 = 14;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 长; x++) p.put(x0 + x, y0 + y, pick(皮, 0.86 - y * 0.1 - (y % 3 === 2 && (x * 5 + y) % 7 < 4 ? 0.22 : 0), x, y, 0.3));
      for (let y = -1; y < 9; y++) for (let x = -1; x < 8; x++) { const d = Math.hypot((x - 3) / 0.86, y - 3.5); if (d < 4.4) p.put(x0 + x, y0 + y, d > 3.7 ? 皮[1] : Math.floor(d * 1.3) % 2 ? 心[0] : pick(心, 0.85 - (x + y) * 0.03, x, y, 0.2)); }
    }
  },
  铁(p) { // 一摞生铁条
    const 铁 = ramp('#1f2329', '#383f48', '#59636e', '#87929d', '#b9c2c9');
    const 条 = (x0: number, y0: number) => { for (let y = 0; y < 6; y++) for (let x = 0; x < 11; x++) p.put(x0 + x + (y < 2 ? 1 - y : 0), y0 + y, y < 2 ? pick(铁, 0.9 - x * 0.03, x, y, 0.3) : pick(铁, 0.45 - (x > 8 ? 0.2 : 0) - (y - 2) * 0.05, x, y, 0.5)); };
    条(6, 3); 条(1, 10); 条(12, 10); 条(6, 17);
    for (const [x, y] of [[9, 7], [4, 14], [18, 13], [13, 21], [20, 15]]) p.put(x, y, hex('#8a4a2a'));
  },
  煤(p) { // 柳条筐里的煤
    const 煤 = ramp('#0d0d12', '#1e1f28', '#363946', '#6a7183'), 筐 = ramp('#4c3218', '#7a5429', '#a87c42', '#cfa566');
    for (let y = 2; y < 13; y++) for (let x = 2; x < 22; x++) if (((x - 12) / 9.6) ** 2 + ((y - 11) / 8) ** 2 < 1 + 0.12 * Math.sin(x * 2.1)) { const 块 = (Math.floor((x + (Math.floor(y / 4) % 2) * 2) / 4) * 5 + Math.floor(y / 4) * 3) % 4; p.put(x, y, (x % 4 === 1 && y % 4 === 0) ? 煤[3] : pick(煤, 0.2 + 块 * 0.16 - (y % 4) * 0.05, x, y, 0.3)); }
    for (let y = 12; y < 22; y++) { const 半 = 9.6 - (y - 12) * 0.28; for (let x = Math.ceil(11.5 - 半); x <= 11.5 + 半; x++) p.put(x, y, y === 12 ? 筐[3] : pick(筐, ((x >> 1) + (y >> 1)) % 2 ? 0.72 : 0.34, x, y, 0.2)); }
  },
  铁器(p) { // 锤子和锄头交叉
    const 铁 = ramp('#2a3038', '#4d5762', '#808c97', '#bcc6cd', '#eef2f4'), 柄 = ramp('#5a3a1c', '#8a5d30', '#b98a50');
    for (let i = 0; i < 18; i++) { for (let w = 0; w < 2; w++) { p.put(4 + i + w, 21 - i, 柄[w + 1]); p.put(19 - i + w, 21 - i, 柄[w]); } }
    for (let y = 1; y < 8; y++) for (let x = 13; x < 23; x++) { const u = (x - 18) + (y - 4), v = (x - 18) - (y - 4); if (Math.abs(u) < 5.2 && Math.abs(v) < 3.2) p.put(x, y, pick(铁, 0.75 - u * 0.05 - v * 0.08, x, y, 0.2)); }
    for (let y = 2; y < 11; y++) for (let x = 1; x < 10; x++) { const d = Math.hypot(x - 9, y - 10); if (d > 5.6 && d < 9 && x + y < 13) p.put(x, y, pick(铁, d > 8 ? 1 : 0.62 - (d - 5.6) * 0.06, x, y, 0.2)); }
  },
  绸缎(p) { // 斜搭着的一匹，发亮的褶
    const 青 = ramp('#0f3b3a', '#1b625d', '#2f9187', '#72c9b6', '#d6f7e6');
    for (let y = 2; y < 8; y++) for (let x = 2; x < 22; x++) if (Math.abs(y - 4.5) < 2.6 - (x < 3 || x > 20 ? 1 : 0)) p.put(x, y, pick(青, 0.9 - Math.abs(y - 4) * 0.2, x, y, 0.2));
    for (let y = 7; y < 22; y++) for (let x = 3; x < 21; x++) if (y < 20 + Math.sin(x * 0.9) * 1.6) p.put(x, y, pick(青, 0.45 + Math.sin(x * 0.95 + y * 0.28) * 0.48, x, y, 0.15));
    for (const [x, y] of [[7, 11], [14, 12], [10, 16], [17, 17], [5, 17]]) for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) p.put(x + a, y + b, a || b ? hex('#e2bd58') : hex('#fff0b4'));
  },
  呢绒(p) { // 一大卷厚呢，挂铅封
    const 红 = ramp('#3d0f12', '#66191c', '#8f2a28', '#b5443a', '#cf6a58');
    for (let y = 5; y < 20; y++) for (let x = 1; x < 23; x++) {
      const u = (y - 12.5) / 7.4; if (Math.abs(u) > 1) continue;
      const 口 = Math.hypot((x - 5) / 4, u);
      if (x < 5 && 口 > 1) continue;
      if (口 <= 1) p.put(x, y, Math.floor(口 * 7) % 2 ? 红[1] : 红[4]); else p.put(x, y, pick(红, 0.72 - (u + 1) * 0.3 + ((x * 7 + y * 5) % 5 === 0 ? 0.12 : 0), x, y, 0.5));
    }
    for (let y = 5; y < 20; y++) if (Math.abs((y - 12.5) / 7.4) < 1) p.put(16, y, hex('#d8c48e'));
    for (let y = 14; y < 19; y++) for (let x = 14; x < 19; x++) if (Math.hypot(x - 16, y - 16) < 2.5) p.put(x, y, pick(ramp('#4c545c', '#8a949c', '#c3cace'), 0.9 - (x + y - 30) * 0.2, x, y, 0.2));
  },
  黄铜(p) { // 南印度的圆腹水罐
    const 黄 = ramp('#5c3a0e', '#94661a', '#cb9a30', '#f0cb5e', '#fff3b8');
    for (let y = 2; y < 22; y++) {
      const 半 = y < 4 ? 5.6 : y < 8 ? 3.2 + (y === 7 ? 1 : 0) : y > 19 ? 4.5 : 9.4 * Math.sqrt(Math.max(0, 1 - ((y - 14) / 7.4) ** 2));
      for (let x = Math.ceil(12 - 半); x <= 12 + 半; x++) { const u = (x - 12) / 半; p.put(x, y, pick(黄, 0.62 - u * 0.36 - (y - 12) * 0.015 + (Math.abs(u + 0.45) < 0.13 ? 0.35 : 0) - (y === 4 || y === 13 ? 0.22 : 0), x, y, 0.2)); }
    }
  },
  绣品(p) { // 白缎上绣一只红鸟、一枝花
    const 缎 = ramp('#b9a888', '#ded0ae', '#f5ecd2', '#fffaea');
    for (let y = 2; y < 22; y++) for (let x = 3; x < 21; x++) p.put(x, y, x === 3 || x === 20 || y === 2 || y === 21 ? hex('#c0922f') : pick(缎, 0.8 - ((x + y) % 11) * 0.02 - (x > 17 ? 0.12 : 0), x, y, 0.3));
    for (let x = 5; x < 19; x++) p.put(x, Math.round(18 - (x - 5) * 0.25), hex('#6b4a28'));
    for (const [x, y] of [[6, 16], [9, 19], [16, 17], [18, 13], [14, 13]]) { p.put(x, y, hex('#3e7a4c')); p.put(x + 1, y, hex('#62a063')); }
    for (const [x, y, k] of [[17, 7, '#d4567a'], [7, 13, '#d4567a']] as [number, number, string][]) { for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.put(x + a, y + b, hex(k)); p.put(x, y, hex('#f4cf5a')); }
    const 鸟 = ['...rr....', '..rro....', '...rrr...', '...rbbr..', '....bbbg.', '.....rrgg', '......r.g'];
    const 色: Record<string, RGB> = { r: hex('#bf3427'), o: hex('#e9a63a'), b: hex('#2b5ea3'), g: hex('#2f8a78') };
    鸟.forEach((行, y) => [...行].forEach((c, x) => { if (色[c]) p.put(x + 6, y + 6, 色[c]); }));
  },
  花树帐(p) { // 挂起来的帐子：一棵开花的树
    const 布 = ramp('#c9b083', '#e8d8b0', '#f8eed2');
    for (let x = 1; x < 23; x++) p.put(x, 1, hex('#8a5c30')), p.put(x, 2, hex('#5b3a1c'));
    for (let y = 3; y < 23; y++) for (let x = 2; x < 22; x++) p.put(x, y, x < 4 || x > 19 || y > 20 ? ((x + y) % 3 ? hex('#a5372c') : hex('#e3b765')) : pick(布, 0.75, x, y, 0.4));
    for (let y = 8; y < 20; y++) p.put(12 + Math.round(Math.sin(y * 0.6)), y, hex('#5a3a22')), p.put(11 + Math.round(Math.sin(y * 0.6)), y, hex('#7c5432'));
    for (const [x, y] of [[8, 11], [9, 12], [10, 13], [15, 10], [14, 11], [13, 12], [16, 14], [15, 15], [14, 16]]) p.put(x, y, hex('#5a3a22'));
    for (const [x, y, k] of [[12, 6, '#b7352c'], [7, 9, '#2f5f9e'], [16, 8, '#c65a86'], [17, 13, '#b7352c'], [8, 15, '#c65a86']] as [number, number, string][]) { for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) p.put(x + a, y + b, hex(k)); p.put(x, y, hex('#f3cf62')); }
    for (const [x, y] of [[10, 8], [14, 7], [6, 12], [18, 10], [10, 17], [15, 18], [7, 18]]) p.put(x, y, hex('#3f7f58')), p.put(x + 1, y, hex('#3f7f58'));
    for (let x = 5; x < 19; x++) p.put(x, 20, x % 3 ? hex('#4d8a4a') : hex('#2f5f3a'));
  },
  自鸣钟(p) { // 尖顶座钟
    const 木 = ramp('#2b1209', '#4e2413', '#7c3f22', '#a8633a'), 金 = ramp('#7a5416', '#bd8c2a', '#ecc659', '#fff0b0');
    for (let y = 5; y < 22; y++) for (let x = 4; x < 20; x++) { if (y < 9 && Math.abs(x - 11.5) > (y - 4) * 2) continue; p.put(x, y, x === 4 || x === 19 || y > 19 ? 木[1] : pick(木, 0.75 - (x - 4) * 0.035, x, y, 0.3)); }
    for (let x = 3; x < 21; x++) p.put(x, 22, 金[1]);
    for (const [x, y] of [[11, 2], [12, 2], [11, 3], [12, 3], [11, 4], [12, 4], [5, 8], [18, 8]]) p.put(x, y, 金[2]);
    for (let y = 7; y < 20; y++) for (let x = 5; x < 19; x++) { const d = Math.hypot(x - 11.5, y - 13); if (d < 5.6) p.put(x, y, d > 4.5 ? pick(金, 0.95 - (x + y - 18) * 0.05, x, y, 0.2) : hex('#f6efda')); }
    for (const [x, y] of [[11, 13], [11, 12], [11, 11], [11, 10], [12, 13], [13, 14], [14, 14]]) p.put(x, y, INK);
    for (const [x, y] of [[11, 9], [15, 13], [8, 13], [11, 17]]) p.put(x, y, hex('#8a3a22'));
  },
  水晶杯(p) { // 高脚杯，盛着一点红酒
    const 晶 = ramp('#5d7f96', '#93b5c6', '#c5dde6', '#eef8fb', '#ffffff');
    for (let y = 2; y < 22; y++) {
      const 半 = y < 13 ? 6.4 * Math.sqrt(Math.max(0, 1 - Math.max(0, (y - 5) / 8.2) ** 2)) : y < 19 ? (y === 15 ? 2 : 1) : 3 + (y - 19) * 1.6;
      for (let x = Math.ceil(11.5 - 半); x <= 11.5 + 半; x++) {
        const u = (x - 11.5) / Math.max(1, 半);
        p.put(x, y, y > 6 && y < 12 && Math.abs(u) < 0.8 ? pick(ramp('#5a0f1c', '#8f1f30', '#c24a55'), 0.7 - u * 0.4, x, y, 0.2) : pick(晶, 0.62 - u * 0.25 + (Math.abs(u + 0.55) < 0.14 ? 0.4 : 0) - (Math.abs(u) > 0.85 ? 0.3 : 0), x, y, 0.2));
      }
    }
    for (const [x, y] of [[20, 3], [20, 4], [20, 5], [19, 4], [21, 4]]) p.put(x, y, 晶[4]);
  },
  白瓷(p) { // 德化观音：白瓷坐像
    const 瓷 = ramp('#a39a86', '#cfc7b3', '#ebe5d5', '#faf7ee', '#ffffff');
    for (let y = 2; y < 21; y++) {
      const 半 = y < 4 ? 1.6 + (y - 2) * 0.9 : y < 9 ? 3.1 - (y > 7 ? 0.8 : 0) : y < 15 ? 3.4 + (y - 9) * 0.62 : 7.2 + (y - 15) * 0.42;
      for (let x = Math.ceil(11.5 - 半); x <= 11.5 + 半; x++) { const u = (x - 11.5) / 半; p.put(x, y, pick(瓷, 0.78 - u * 0.24 - (y > 9 && Math.abs(Math.sin((y - 9) * 0.9 + Math.abs(u) * 3)) < 0.22 ? 0.34 : 0), x, y, 0.2)); }
    }
    for (let y = 21; y < 23; y++) for (let x = 3; x < 21; x++) p.put(x, y, pick(ramp('#4a2c18', '#7a5030', '#a5754a'), y === 21 ? 0.85 : 0.3, x, y, 0.2));
    for (const [x, y] of [[10, 6], [13, 6]]) p.put(x, y, hex('#6f6656'));
    for (const [x, y] of [[11, 8], [12, 8], [9, 13], [10, 14], [11, 14], [12, 14], [13, 14], [14, 13]]) p.put(x, y, 瓷[0]);
  },
  金刚石(p) { // 托在黑绒上的一颗
    const 绒 = ramp('#17111f', '#2a1f3a', '#43335a'), 光 = ramp('#6f9dbb', '#a9d0e2', '#d8eff6', '#ffffff');
    for (let y = 14; y < 23; y++) for (let x = 1; x < 23; x++) if (((x - 12) / 11) ** 2 + ((y - 18.5) / 4.4) ** 2 < 1) p.put(x, y, pick(绒, 0.7 - (y - 14) * 0.07, x, y, 0.4));
    for (let y = 3; y < 19; y++) for (let x = 3; x < 21; x++) {
      const 半 = y < 8 ? 5 + (y - 3) * 0.8 : 9 - (y - 8) * 0.88, u = x - 11.5; if (Math.abs(u) > 半) continue;
      const 面 = y < 8 ? (Math.floor((u + 20 + (y - 3) * (u < 0 ? 0.6 : -0.6)) / 4) % 2 ? 0.95 : 0.5) : Math.abs(u) < 半 * 0.36 ? 0.88 : u < 0 ? 0.6 : 0.22;
      p.put(x, y, y === 8 ? 光[3] : pick(光, 面, x, y, 0.12));
    }
    for (const [x, y] of [[20, 2], [19, 3], [20, 3], [21, 3], [20, 4]]) p.put(x, y, hex('#ffffff'));
  },
  月桂皂(p) { // 两块盖了印的绿皂，一枝月桂
    const 皂 = ramp('#3f4a1e', '#66752f', '#8f9d49', '#b8c273', '#dbe0a4');
    const 块 = (x0: number, y0: number) => { for (let y = 0; y < 9; y++) for (let x = 0; x < 14; x++) p.put(x0 + x, y0 + y, y < 3 ? pick(皂, 0.95 - x * 0.015, x, y, 0.3) : pick(皂, 0.56 - (y - 3) * 0.05 - (x > 11 ? 0.22 : 0), x, y, 0.4)); for (let x = 4; x < 9; x++) p.put(x0 + x, y0 + 5, 皂[0]), p.put(x0 + x, y0 + 7, 皂[0]); p.put(x0 + 4, y0 + 6, 皂[0]); p.put(x0 + 8, y0 + 6, 皂[0]); };
    块(8, 5); 块(2, 13);
    for (let i = 0; i < 7; i++) { p.put(2 + i, 10 - i, hex('#5a4326')); for (const [a, b] of [[-1, -1], [1, 1]]) if (i % 2 === 0) { p.put(2 + i + a, 10 - i + b, hex('#2f6b3a')); p.put(2 + i + a * 2, 10 - i + b, hex('#4f9150')); } }
  },
  银(p) { // 船形银锭
    const 银 = ramp('#59636e', '#87929c', '#b4bdc3', '#dbe0e2', '#f8f9f7');
    for (let y = 6; y < 20; y++) for (let x = 1; x < 23; x++) {
      const u = (x - 12) / 11, 上 = 12 - 6 * Math.abs(u) ** 1.7, 下 = 19 - 6.5 * Math.abs(u) ** 2.2;
      if (y >= 上 && y <= 下) p.put(x, y, pick(银, y < 上 + 2 ? 0.95 : 0.7 - (u + 1) * 0.2 - (y - 上) * 0.03, x, y, 0.3));
      if (((x - 12) / 5) ** 2 + ((y - 11) / 3.4) ** 2 < 1) p.put(x, y, pick(银, 0.95 - (x - 7) * 0.05, x, y, 0.3));
    }
  },
  月(p) {
    const 黄 = ramp('#a8772c', '#d9a83c', '#f5d576', '#fff1b8');
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) if (Math.hypot(x - 11, y - 12) < 9 && Math.hypot(x - 15.5, y - 9.5) > 7.6) p.put(x, y, pick(黄, 0.9 - (x + y) * 0.018, x, y, 0.3));
  },
  驼(p) { // 驮着货的骆驼剪影
    const 毛 = ramp('#70502f', '#957043', '#b78f5b', '#d2ae78', '#e6cb98'), 毯 = hex('#a83324');
    const 圆 = (cx: number, cy: number, rx: number, ry: number) => { for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) { const u = (x - cx) / rx, v = (y - cy) / ry; if (u * u + v * v <= 1) p.put(x, y, pick(毛, 0.62 - v * 0.34, x, y, 0.2)); } };
    for (const x of [4, 6, 13, 15]) for (let y = 13; y < 22; y++) { p.put(x, y, 毛[x % 4 === 0 || x === 15 ? 2 : 1]); p.put(x + 1, y, 毛[1]); }
    圆(10, 12, 7.5, 3.8); 圆(9.5, 7.5, 3.6, 3.6); for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) p.put(16 + Math.round(i * 0.35) + j, 13 - i, 毛[3 - (j >> 1)]); 圆(20.5, 4, 2.6, 1.7); p.put(20, 3, hex('#1d140e'));
    for (let y = 6; y < 13; y++) for (let x = 7; x < 13; x++) p.put(x, y, y === 9 || y === 12 ? hex('#d9a83c') : 毯);
  },
  船(p) { // 福船剪影
    const 木 = ramp('#3a2212', '#6b4224', '#96643a', '#bb8853'), 帆 = ramp('#8a5a34', '#b98452', '#dcae78');
    for (let y = 16; y < 22; y++) for (let x = 1; x < 23; x++) { const 上 = x < 6 ? 14 : x > 19 ? 15 : 17; if (y >= 上 && y < 22 - Math.max(0, (Math.abs(x - 11) - 7) * 0.9)) p.put(x, y, pick(木, 0.8 - (y - 14) * 0.09, x, y, 0.3)); }
    for (let y = 14; y < 17; y++) for (let x = 1; x < 6; x++) p.put(x, y, 木[y === 14 ? 3 : 1]);
    for (const [x0, w, y0, y1] of [[7, 8, 2, 15], [16, 5, 7, 15], [2, 3, 8, 13]]) for (let y = y0; y < y1; y++) for (let x = x0; x < x0 + w - (y - y0 < 2 ? 2 - (y - y0) : 0); x++) p.put(x, y, (y - y0) % 3 === 2 ? 帆[0] : 帆[x - x0 < w / 2 ? 2 : 1]);
  },
};

画法.海船 = 画法.船;

export const 有图 = (名: string): boolean => 名 in 画法;

export function 图(名: string): string {
  let u = 缓存.get(名);
  if (u) return u;
  const p = new Pix(24, 24);
  画法[名]?.(p);
  描边(p);
  const c = document.createElement('canvas');
  c.width = c.height = 24;
  const g = c.getContext('2d')!;
  const d = g.createImageData(24, 24);
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) { const i = (y * 24 + x) * 4; if (!p.alpha(x, y)) continue; const k = p.get(x, y); d.data[i] = k[0]; d.data[i + 1] = k[1]; d.data[i + 2] = k[2]; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0);
  缓存.set(名, (u = c.toDataURL()));
  return u;
}
