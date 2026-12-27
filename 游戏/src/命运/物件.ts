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

type 里 = (x: number, y: number) => boolean;
/** 填一个形状；压在已画的东西上时，交界处先勾一圈深色，免得糊在一起。 */
function 形(p: Pix, 在: 里, 色: (x: number, y: number) => RGB, 勾: RGB | null = INK): void {
  if (勾) for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) if (!在(x, y) && p.alpha(x, y) && (在(x + 1, y) || 在(x - 1, y) || 在(x, y + 1) || 在(x, y - 1))) p.put(x, y, 勾);
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) if (在(x, y)) p.put(x, y, 色(x, y));
}
const 椭 = (cx: number, cy: number, rx: number, ry: number): 里 => (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
const 多边 = (...点: [number, number][]): 里 => (x, y) => {
  let 内 = false;
  for (let i = 0, j = 点.length - 1; i < 点.length; j = i++) {
    const [a, b] = 点[i], [c, d] = 点[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) 内 = !内;
  }
  return 内;
};
/** 粗线：两头可以不一样粗。 */
const 粗线 = (x0: number, y0: number, x1: number, y1: number, r0: number, r1 = r0): 里 => (x, y) => {
  const dx = x1 - x0, dy = y1 - y0, t = Math.min(1, Math.max(0, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - x0 - dx * t, y - y0 - dy * t) <= r0 + (r1 - r0) * t;
};
/** 一道弯：从头到尾粗细可以变。 */
const 弧 = ([x0, y0]: [number, number], [cx, cy]: [number, number], [x1, y1]: [number, number], r: (t: number) => number): 里 => {
  const 点 = Array.from({ length: 41 }, (_, i): [number, number, number] => { const t = i / 40, u = 1 - t; return [u * u * x0 + 2 * t * u * cx + t * t * x1, u * u * y0 + 2 * t * u * cy + t * t * y1, r(t)]; });
  return (x, y) => 点.some(([a, b, c]) => Math.hypot(x - a, y - b) <= c);
};
/** 左上受光的圆东西的颜色。 */
const 圆光 = (r: readonly RGB[], cx: number, cy: number, rx: number, ry: number, 亮 = 0.6) => (x: number, y: number): RGB => pick(r, 亮 - ((x - cx) / rx + (y - cy) / ry) * 0.32, x, y, 0.25);
/** 照字画点：每个字母一种颜色，点号留空。 */
function 字画(p: Pix, x0: number, y0: number, 行: string[], 色: Record<string, RGB>): void {
  行.forEach((s, y) => [...s].forEach((c, x) => { if (色[c]) p.put(x0 + x, y0 + y, 色[c]); }));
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
  托带的箱子(p) { // 旧木箱，捆着两道麻绳，中间打了结
    const 木 = ramp('#3a2a1c', '#5a4430', '#7a6044', '#9a7e5c'), 绳 = ramp('#8a7040', '#c8ac6c', '#ecd8a0');
    for (let y = 6; y < 21; y++) for (let x = 2; x < 22; x++) p.put(x, y, x === 2 || y === 6 ? 木[3] : x > 19 || y > 19 || y === 10 ? 木[0] : pick(木, 0.6 - (y === 15 ? 0.2 : 0), x, y, 0.4));
    for (const x of [7, 15]) for (let y = 5; y < 22; y++) { p.put(x, y, 绳[2]); p.put(x + 1, y, 绳[y % 3 ? 1 : 0]); }
    for (let x = 1; x < 23; x++) { p.put(x, 13, 绳[2]); p.put(x, 14, 绳[x % 3 ? 1 : 0]); }
    for (const [x, y] of [[11, 11], [12, 11], [10, 12], [13, 12], [11, 12], [12, 12], [10, 15], [9, 16], [13, 15], [14, 16], [8, 17]]) p.put(x, y, 绳[2]);
  },
  旧腰剑(p) { // 斜挂着的直剑：旧皮鞘，黄铜护手，剑柄缠着线
    const 皮 = ramp('#24160e', '#422a1a', '#644228', '#87603c'), 铜 = ramp('#5e4218', '#96702c', '#cda14a', '#f2d488'), 线 = ramp('#2c2620', '#574a3c', '#8a7860');
    形(p, 粗线(9.6, 9.6, 20.6, 20.6, 1.75, 1.1), (x, y) => 皮[x - y > 0 ? 3 : x - y === 0 ? 2 : 1]); // 鞘
    for (const [x, y] of [[13, 14], [14, 13], [13, 13], [14, 14], [20, 21], [21, 20], [21, 21], [20, 20], [22, 22], [22, 21]]) p.put(x, y, 铜[x > y ? 3 : x === y ? 2 : 1]); // 鞘上的箍和鞘头
    形(p, 粗线(3.6, 3.6, 8.2, 8.2, 1.35), (x, y) => 线[(x + y) % 3 === 0 ? 0 : x >= y ? 2 : 1]); // 柄
    形(p, 粗线(5.2, 12.4, 12.4, 5.2, 0.95), (x, y) => 铜[x > y ? 3 : 1]); // 护手
    形(p, 椭(4.6, 13, 1.5, 1.5), 圆光(铜, 4.6, 13, 1.5, 1.5)); 形(p, 椭(13, 4.6, 1.5, 1.5), 圆光(铜, 13, 4.6, 1.5, 1.5, 0.8));
    形(p, 椭(2.8, 2.8, 1.9, 1.9), 圆光(铜, 2.8, 2.8, 1.9, 1.9, 0.75)); // 柄头
  },
  红披风(p) { // 搭着的半边披风：领口一条细链，下摆垂出几道褶
    const 红 = ramp('#3c0d12', '#6a1619', '#982523', '#c03c31', '#dd6147'), 里 = ramp('#2a0a10', '#4a1216'), 金 = ramp('#8a6424', '#d6a848', '#f6de96');
    形(p, (x, y) => { const 左 = y < 6 ? 7.5 - (y - 2) * 0.5 : 5.6 - (y - 6) * 0.24, 右 = y < 6 ? 15.5 + (y - 2) * 0.55 : 17.7 + (y - 6) * 0.2, 底 = 20.4 + Math.sin(x * 1.25 + 0.6) * 1.1; return y >= 2.4 && y <= 底 && x >= 左 && x <= 右; }, (x, y) => {
      const u = (x - 11.5) / (6 + (y - 4) * 0.24), 褶 = Math.sin(u * 7.4 + 0.5 + y * 0.035) * 0.34 * Math.min(1, (y - 3) / 7); return pick(红, 0.6 - u * 0.2 + 褶 - (y > 18 ? 0.1 : 0), x, y, 0.18);
    });
    形(p, (x, y) => ((x - 11.5) / 3.6) ** 2 + ((y - 2.6) / 2.1) ** 2 <= 1, (_, y) => 里[y < 3 ? 0 : 1], null); // 领口里子
    for (let x = 8; x <= 15; x++) p.put(x, 4 + Math.round(1.5 * (1 - ((x - 11.5) / 4) ** 2)), 金[x % 2 ? 2 : 1]);
    for (const x of [7, 16]) { p.put(x, 4, 金[2]); p.put(x, 5, 金[1]); p.put(x + 1, 4, 金[1]); p.put(x + 1, 5, 金[0]); }
  },
  香灰袋(p) { // 巴掌大的红布袋，袋口扎着黄绳，当中绣一个“平”字
    const 红 = ramp('#5a1412', '#8e2119', '#bd3a27', '#dc6142', '#f08e66'), 绳 = ramp('#8c6420', '#d2a03c', '#f4d680');
    形(p, (x, y) => { const v = (y - 9) / 12; return v >= 0 && v <= 1 && Math.abs(x - 11.5) <= 5.4 + Math.sin(Math.min(1, v * 1.25) * 1.9) * 3.1 - Math.max(0, v - 0.8) * 9; }, (x, y) => pick(红, 0.66 - (x - 11.5) * 0.045 - (y - 14) * 0.03, x, y, 0.3));
    形(p, (x, y) => y >= 2 && y <= 7 && Math.abs(x - 11.5) <= 5.6 - (y - 2) * 0.62 + (y === 2 && x % 3 === 0 ? -1 : 0), (x, y) => 红[(x + (y > 4 ? 1 : 0)) % 3 === 0 ? 1 : y < 4 ? 4 : 3]); // 袋口的褶
    for (let x = 8; x <= 15; x++) { p.put(x, 8, 绳[x < 12 ? 2 : 1]); p.put(x, 9, 绳[0]); }
    for (const [x, y] of [[16, 9], [17, 10], [17, 11], [18, 12], [18, 13], [17, 14], [6, 9], [5, 10], [5, 11], [4, 12]]) p.put(x, y, 绳[y % 2 ? 2 : 1]);
    字画(p, 8, 12, ['ggggggg', '...g...', '.g.g.g.', '..ggg..', 'ggggggg', '...g...', '...g...'], { g: 绳[2] });
  },
  银(p) { // 船形银锭
    const 银 = ramp('#59636e', '#87929c', '#b4bdc3', '#dbe0e2', '#f8f9f7');
    for (let y = 6; y < 20; y++) for (let x = 1; x < 23; x++) {
      const u = (x - 12) / 11, 上 = 12 - 6 * Math.abs(u) ** 1.7, 下 = 19 - 6.5 * Math.abs(u) ** 2.2;
      if (y >= 上 && y <= 下) p.put(x, y, pick(银, y < 上 + 2 ? 0.95 : 0.7 - (u + 1) * 0.2 - (y - 上) * 0.03, x, y, 0.3));
      if (((x - 12) / 5) ** 2 + ((y - 11) / 3.4) ** 2 < 1) p.put(x, y, pick(银, 0.95 - (x - 7) * 0.05, x, y, 0.3));
    }
  },
  声(p) { // 一枚音符
    const 木 = ramp('#4a2413', '#7a3f1f', '#a9602f', '#d08a4a');
    形(p, (x, y) => (x >= 8 && x <= 9 && y >= 4 && y <= 18) || (x >= 18 && x <= 19 && y >= 2 && y <= 16) || (x >= 8 && x <= 19 && y >= 4 - (x - 8) * 0.18 && y <= 8 - (x - 8) * 0.18), (x) => 木[x < 12 ? 2 : 1]);
    for (const [cx, cy] of [[6.4, 18.4], [16.4, 16.4]]) 形(p, 椭(cx, cy, 4, 3), 圆光(木, cx, cy, 4, 3, 0.62));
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
  骡(p) { // 驮着两只口袋的骡子，耳朵长，脖子上挂个铜铃
    const 毛 = ramp('#2e2018', '#4c3626', '#6d4f38', '#8e6c4e', '#b39474'), 袋 = ramp('#9a7a44', '#c9a866', '#eed79c');
    const 圆 = (cx: number, cy: number, rx: number, ry: number) => { for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) { const u = (x - cx) / rx, v = (y - cy) / ry; if (u * u + v * v <= 1) p.put(x, y, pick(毛, 0.62 - v * 0.34, x, y, 0.2)); } };
    for (const x of [4, 6, 13, 15]) for (let y = 14; y < 22; y++) { p.put(x, y, y > 20 ? 毛[0] : 毛[x === 4 || x === 15 ? 2 : 1]); p.put(x + 1, y, 毛[y > 20 ? 0 : 1]); }
    for (let y = 11; y < 18; y++) p.put(y < 13 ? 2 : 1, y, 毛[y > 15 ? 0 : 1]);
    圆(9.8, 12.6, 7.6, 3.4);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) p.put(14 + i + (j >> 1), 13 - i + (j & 1), 毛[j === 0 ? 0 : 3 - (j >> 1)]);
    圆(20, 8, 2.9, 2); 圆(21.8, 9.2, 1.5, 1.4); p.put(22, 9, 毛[0]); p.put(20, 7, hex('#1d140e'));
    for (const [x, y] of [[17, 2], [17, 3], [18, 3], [18, 4], [18, 5], [20, 2], [20, 3], [19, 4], [19, 5]]) p.put(x, y, 毛[x < 19 ? 1 : 3]);
    for (let y = 9; y < 15; y++) for (let x = 5; x < 14; x++) if (!((y === 9 || y === 14) && (x === 5 || x === 9 || x === 13))) p.put(x, y, x === 9 ? 毛[0] : y === 11 ? hex('#a83324') : pick(袋, 0.9 - (y - 9) * 0.12, x, y, 0.3));
    p.put(16, 15, hex('#f3cd63')); p.put(16, 16, hex('#c08a2a'));
  },
  船(p) { // 福船剪影
    const 木 = ramp('#3a2212', '#6b4224', '#96643a', '#bb8853'), 帆 = ramp('#8a5a34', '#b98452', '#dcae78');
    for (let y = 16; y < 22; y++) for (let x = 1; x < 23; x++) { const 上 = x < 6 ? 14 : x > 19 ? 15 : 17; if (y >= 上 && y < 22 - Math.max(0, (Math.abs(x - 11) - 7) * 0.9)) p.put(x, y, pick(木, 0.8 - (y - 14) * 0.09, x, y, 0.3)); }
    for (let y = 14; y < 17; y++) for (let x = 1; x < 6; x++) p.put(x, y, 木[y === 14 ? 3 : 1]);
    for (const [x0, w, y0, y1] of [[7, 8, 2, 15], [16, 5, 7, 15], [2, 3, 8, 13]]) for (let y = y0; y < y1; y++) for (let x = x0; x < x0 + w - (y - y0 < 2 ? 2 - (y - y0) : 0); x++) p.put(x, y, (y - y0) % 3 === 2 ? 帆[0] : 帆[x - x0 < w / 2 ? 2 : 1]);
  },
  地图册(p) { // 翻开的铜版海图，陆地手工上了色
    const 皮 = ramp('#3a1410', '#6b241c', '#943a2c'), 纸 = ramp('#b59f72', '#dfcda0', '#f6ebcb'), 海 = ramp('#6fa3a6', '#93c2bd', '#b4d8cc');
    形(p, 多边([0.5, 5], [23.5, 5], [23.5, 21.5], [0.5, 21.5]), (x, y) => 皮[y > 20 ? 0 : x < 12 ? 2 : 1]);
    for (let x = 1; x < 23; x++) { const d = x < 12 ? 11 - x : x - 12, 顶 = Math.round(4.6 - 1.8 * Math.sin(Math.min(1, d / 7) * 2.2)); for (let y = 顶; y < 顶 + 17; y++) p.put(x, y, y === 顶 ? 纸[2] : y > 顶 + 14 ? 纸[y % 2] : d === 0 ? 纸[0] : d === 10 || y < 顶 + 2 || y > 顶 + 13 ? 纸[2] : pick(海, x < 12 ? 0.8 : 0.55, x, y, 0.3)); }
    const 色 = { g: hex('#7fa04a'), y: hex('#e3b448'), r: hex('#cf6a52'), k: hex('#5a4326'), w: hex('#b23524') };
    字画(p, 2, 5, ['..kk.....', '.kggk.kk.', 'kggggkyyk', 'krrgkyyk.', '.krrkkk..', '..kk...w.', '......www', '.kyk...w.', '..kk.....'], 色);
    字画(p, 13, 5, ['.kkkk....', 'krrrrkk..', 'krryyyyk.', '.kkyyyk..', '...kggk..', '...kggk.k', '...kgk..k', '....k....', '.........'], 色);
  },
  焦油(p) { // 敞口木桶，黑亮的焦油漫出桶沿往下淌
    const 木 = ramp('#4a2c14', '#754a24', '#a0703c', '#c99a5c', '#e2bd80'), 铁 = ramp('#2a2f36', '#5b6570', '#8d98a2'), 油 = ramp('#08080b', '#15151c', '#3a3d4c', '#9aa3ba');
    for (let y = 5; y < 22; y++) { const 半 = 7.6 + 2 * Math.sin((y - 5) / 16 * Math.PI); for (let x = Math.ceil(11.5 - 半); x <= 11.5 + 半; x++) { const u = (x - 11.5) / 半; p.put(x, y, y === 9 || y === 18 ? pick(铁, 0.8 - (u + 1) * 0.4, x, y, 0.3) : pick(木, 0.88 - (u + 1) * 0.33 - (x % 4 === 0 ? 0.24 : 0), x, y, 0.3)); } }
    形(p, 椭(11.5, 5, 8.2, 3.4), () => 木[4], null);
    形(p, 椭(11.5, 5, 7, 2.6), (x, y) => 油[y < 4 && x < 11 ? 2 : 1], null);
    for (const [x, 底] of [[6, 13], [7, 15], [8, 14], [9, 9], [10, 10], [11, 17], [12, 19], [13, 18], [14, 11], [15, 9]]) for (let y = 6; y <= 底; y++) p.put(x, y, 油[y === 底 ? 0 : 1]);
    for (const [x, y] of [[7, 4], [8, 4], [9, 3], [7, 9], [7, 10], [7, 12], [12, 9], [12, 10], [12, 11], [12, 16]]) p.put(x, y, 油[3]);
  },
  琥珀(p) { // 三块蜜色半透明的石头，大的里面困着一只虫
    const 蜜 = ramp('#7a3206', '#b2580c', '#dd8a1c', '#f6b940', '#ffe592');
    const 光 = (cx: number, cy: number, r: number) => (x: number, y: number): RGB => { const s = (x - cx + y - cy) / r, 棱 = (x - cx) * 0.4 - (y - cy); return pick(蜜, (棱 > r * 0.42 ? 0.86 : s > 0.75 ? 0.8 : x - cx > r * 0.55 ? 0.3 : 0.5) + (s > 0 ? s * 0.1 : 0), x, y, 0.35); };
    形(p, 多边([7, 1.5], [14, 0.6], [19.6, 3.4], [21.4, 9], [17, 14.6], [9, 15.4], [3.4, 12.4], [2.4, 6]), 光(11.5, 8, 9));
    形(p, 多边([1.4, 18], [4, 15.4], [9, 16], [10.6, 19.4], [8, 22.4], [2.6, 22.4]), 光(6, 19, 4.4));
    形(p, 多边([14, 17], [18, 14.6], [22.4, 17], [21.6, 21.4], [17, 22.6], [13, 20.6]), 光(17.8, 18.6, 4.8));
    字画(p, 6, 5, ['...k.k.k...', 'k..k.k..kk.', '.kk.kkkkkkk', '.kkkkk.kkkk', '...k.k.kkk.', '..k..k..k..'], { k: hex('#3a1604') });
    for (const [x, y] of [[6, 4], [7, 3], [8, 3], [5, 5], [5, 6], [4, 18], [5, 17], [17, 17], [18, 16]]) p.put(x, y, hex('#fffbe0'));
  },
  葡萄酒(p) { // 草编套的细颈瓶，旁边一串紫葡萄
    const 瓶 = ramp('#14261a', '#254a30', '#3f7549', '#8fc08a'), 草 = ramp('#7a5a26', '#ab8238', '#d5ae5a', '#f0d690'), 紫 = ramp('#2a0f36', '#54205f', '#87409a', '#cf9ade');
    for (let y = 3; y < 11; y++) for (let x = 6; x < 10; x++) p.put(x, y, 瓶[x === 6 ? 2 : x === 7 ? 3 : x === 8 ? 1 : 0]);
    for (let x = 5; x < 11; x++) p.put(x, 4, 瓶[1]);
    for (const x of [6, 7, 8, 9]) for (const y of [1, 2]) p.put(x, y, hex(x < 8 ? '#d9b07a' : '#a8784a'));
    形(p, 椭(7.5, 15.5, 6.6, 6.6), (x, y) => y < 11 ? 瓶[x < 7 ? 2 : 1] : pick(草, 0.72 - (x - 7.5) / 6.6 * 0.3 - ((y * 2 + (x >> 1)) % 4 < 1 ? 0.35 : 0) - (y % 3 === 0 ? 0.2 : 0), x, y, 0.2), null);
    形(p, 粗线(17, 7, 18, 3, 0.7), () => hex('#6b4a28'));
    for (const [x, y] of [[14, 10], [21, 10], [17.5, 9], [15.5, 13], [19.5, 13], [17.5, 16.5], [17.5, 20]]) 形(p, 椭(x, y, 2.1, 2.1), 圆光(紫, x, y, 2.1, 2.1, 0.5), 紫[0]);
    for (const [x, y] of [[13, 9], [20, 9], [17, 8], [15, 12], [19, 12], [17, 15], [17, 19]]) p.put(x, y, 紫[3]);
    形(p, 椭(20, 5, 2.8, 1.9), (x, y) => hex(x + y < 25 ? '#8bb352' : '#557a34'));
  },
  海盐(p) { // 盐田边耙成堆的白盐，插着木耙
    const 盐 = ramp('#7f93a6', '#aebfcb', '#d7e1e6', '#f4f8f9', '#ffffff'), 水 = ramp('#2f6f80', '#4f9aa6', '#86c6c6'), 木 = ramp('#5c3b1e', '#8a5d30', '#bb8b50');
    形(p, 椭(11.5, 19, 11.2, 3.6), (x, y) => (x * 2 + y * 5) % 13 < 2 ? 水[2] : 水[y > 20 ? 0 : 1]);
    形(p, 多边([0.5, 19.5], [4, 14], [8, 9.5], [10, 8.4], [12, 9.5], [16, 14], [20.5, 19.5]), (x, y) => pick(盐, (x < 10 + (y - 9) * 0.25 ? 0.9 : 0.42) - ((x * 7 + y * 3) % 11 === 0 ? 0.28 : 0) + ((x * 3 + y * 5) % 13 === 0 ? 0.25 : 0), x, y, 0.3), null);
    形(p, 粗线(21, 1.5, 13.4, 14.6, 0.8), (x, y) => 木[(x + y) % 5 ? 2 : 1]);
    形(p, 粗线(8.6, 13.4, 17.4, 16.6, 0.8), (x) => 木[x < 13 ? 2 : 1]);
    for (const [x, y] of [[8, 15], [8, 16], [11, 16], [11, 17], [14, 17], [14, 18], [17, 18], [17, 19]]) p.put(x, y, 木[0]);
  },
  水银(p) { // 斜着的铁壶倒出银亮的珠子
    const 铁 = ramp('#1d2127', '#353c45', '#56616c', '#8a96a1'), 汞 = ramp('#5f6f80', '#9fb0be', '#dbe6ec', '#ffffff');
    形(p, 粗线(12, 9.4, 16.6, 11.6, 1.8), (_x, y) => 铁[y < 10 ? 3 : 1]);
    形(p, 粗线(5.6, 5.8, 9.6, 7.8, 4.7, 4.5), (x, y) => { const v = (y - 5.8) - (x - 5.6) * 0.5; return pick(铁, 0.62 - v * 0.13, x, y, 0.25); }, null);
    形(p, 粗线(16.6, 9.6, 15.4, 12.8, 1), () => 铁[2]);
    for (let y = 13; y < 19; y++) for (const x of [17, 18]) p.put(x, y, 汞[x === 17 ? 3 : 1]);
    形(p, 椭(16, 19.8, 6, 2.5), (x, y) => 汞[y < 19 || (x + y < 34 && y < 21) ? 3 : y > 20 ? 0 : 2], null);
    for (const [x, y, r] of [[6, 19, 2.3], [2.5, 15.5, 1.5], [10, 15, 1.6]]) { 形(p, 椭(x, y, r, r), 圆光(汞, x, y, r, r, 0.45)); p.put(Math.round(x - r * 0.4), Math.round(y - r * 0.4), 汞[3]); }
  },
  玻璃镜(p) { // 雕金框的镜子，玻璃上两道斜光
    const 金 = ramp('#6e4710', '#a87420', '#dba63a', '#f7d877', '#fff6c8'), 镜 = ramp('#4c7088', '#7ea6b8', '#b5d3dc', '#ffffff');
    形(p, 椭(11.5, 13, 8.4, 9.6), (x, y) => pick(金, 0.72 - (x - 11.5 + y - 13) * 0.032 - ((x + y) % 3 === 0 ? 0.24 : 0), x, y, 0.2));
    for (const [x, y] of [[8, 3], [9, 2], [10, 2], [11, 1], [12, 1], [13, 2], [14, 2], [15, 3], [10, 3], [13, 3], [11, 2], [12, 2], [11, 3], [12, 3], [2, 12], [2, 13], [2, 14], [21, 12], [21, 13], [21, 14], [9, 22], [10, 22], [13, 22], [14, 22]]) p.put(x, y, 金[x < 12 ? 3 : 2]);
    形(p, 椭(11.5, 13, 6, 7.2), (x, y) => { const s = x + y; return s > 19 && s < 23 ? 镜[3] : s === 25 ? 镜[3] : 镜[s < 24 ? 2 : s < 30 ? 1 : 0]; }, 金[0]);
  },
  红珊瑚(p) { // 一枝红珊瑚，脚下一小串珠子
    const 红 = ramp('#7a1216', '#b3241f', '#e24a36', '#ff9a7c');
    const 枝: [number, number, number, number, number, number][] = [[11, 21, 10.5, 13, 2, 1.7], [10.5, 14, 5, 9, 1.6, 1.2], [5, 9, 2.5, 4.5, 1.2, 0.9], [5.5, 9.5, 7, 4, 1.1, 0.8], [10.5, 13, 12.5, 7, 1.6, 1.2], [12.5, 7, 10.8, 2.4, 1.1, 0.8], [12.5, 7.5, 15.5, 3, 1.1, 0.8], [11, 16, 17, 11.5, 1.4, 1.1], [17, 11.5, 20.5, 6, 1.1, 0.8], [17, 11.5, 21.5, 11, 1, 0.8], [6, 11, 2, 12, 1, 0.8]];
    const 线 = 枝.map((a) => 粗线(...a)), 在: 里 = (x, y) => 线.some((f) => f(x, y));
    形(p, 在, (x, y) => !在(x - 1, y) || !在(x, y - 1) ? 红[(x + y) % 4 ? 2 : 3] : !在(x + 1, y) ? 红[0] : 红[1]);
    形(p, 椭(9.5, 21, 5, 1.6), (_x, y) => hex(y < 21 ? '#b7a98e' : '#7c6f5a'));
    for (const [x, y] of [[15.5, 17.5], [18.5, 16.5], [21, 18.5], [19.5, 21], [16.5, 21]]) { 形(p, 椭(x, y, 1.5, 1.5), 圆光(红, x, y, 1.5, 1.5, 0.55), 红[0]); p.put(Math.floor(x), Math.floor(y), 红[3]); }
  },
  地毯(p) { // 上半边卷起的红地毯，中间一朵团花
    const 红 = ramp('#5a1016', '#8c1d20', '#b8332c', '#d8574a'), 蓝 = hex('#223a6e'), 金 = hex('#e8bf5c'), 白 = hex('#f6e8c4');
    for (let y = 7; y < 21; y++) for (let x = 2; x < 22; x++) {
      const 边 = Math.min(x - 2, 21 - x, 20 - y), d = Math.abs(x - 11.5) / 5.6 + Math.abs(y - 13) / 4.4;
      p.put(x, y, 边 === 0 ? 红[1] : 边 === 1 ? ((x + y) % 2 ? 金 : 蓝) : 边 === 2 ? 蓝 : d < 0.3 ? 红[2] : d < 0.55 ? 白 : d < 0.85 ? 蓝 : d < 1.08 ? 金 : pick(红, 0.62, x, y, 0.3));
    }
    for (const [x, y] of [[6, 16], [17, 16], [6, 10], [17, 10]]) p.put(x, y, 金);
    for (let x = 2; x < 22; x += 2) p.put(x, 21, 白), p.put(x, 22, hex('#cdb88a'));
    形(p, (x, y) => x > 0 && x < 23 && y > 1 && y < 8, (x, y) => pick(红, [1, 0.8, 0.55, 0.35, 0.2, 0.05][y - 2], x, y, 0.3));
    for (let x = 5; x < 22; x += 4) p.put(x, 3, 金), p.put(x, 4, 金), p.put(x + 1, 5, 蓝);
    形(p, 椭(3, 4.6, 2.6, 3.3), (x, y) => (Math.floor(Math.hypot(x - 3, (y - 4.6) * 0.8) * 1.2) % 2 ? 白 : 红[1]), null);
  },
  乳香(p) { // 陶碗里一堆淡黄的泪滴树脂，冒着一缕烟
    const 陶 = ramp('#3c1e18', '#6d3527', '#9d5239', '#cc8059'), 香 = ramp('#a8904a', '#dcc87c', '#f5ebb0', '#fffce0'), 烟 = ramp('#aeb2bd', '#d5d8de', '#f2f3f5');
    [[17, 1], [18, 2], [18, 3], [17, 4], [16, 5], [15, 6], [15, 7], [16, 8], [17, 9], [17, 10]].forEach(([x, y]) => { p.put(x, y, 烟[y < 4 ? 1 : 2]); p.put(x + 1, y, 烟[y < 4 ? 0 : 1]); });
    for (const [x, y] of [[8, 8.6], [17.4, 12.6], [12.6, 10.4], [4.6, 12.4], [9, 13], [13.6, 14]]) {
      形(p, (a, b) => 椭(x, y, 2.5, 2.4)(a, b) || (Math.abs(a - x) < 0.9 && b < y && b > y - 3.6) || (Math.abs(a - x) < 0.4 + (b - y + 4.4) * 0.5 && b < y && b > y - 4), 圆光(香, x, y, 2.5, 2.8, 0.66), hex('#6f5820'));
      p.put(Math.round(x - 1), Math.round(y - 0.6), 香[3]);
    }
    for (let y = 14; y < 23; y++) { const 半 = y === 14 ? 9.8 : y > 20 ? 4.5 : 9.4 * Math.sqrt(1 - ((y - 14) / 8.2) ** 2); for (let x = Math.ceil(11.5 - 半); x <= 11.5 + 半; x++) p.put(x, y, y === 14 ? 陶[3] : y === 17 ? ((x >> 1) % 2 ? hex('#ecd9ae') : 陶[1]) : pick(陶, 0.72 - (x - 11.5) / 9.4 * 0.38 - (y - 14) * 0.03, x, y, 0.3)); }
  },
  象牙(p) { // 两根交叉的象牙
    const 牙 = ramp('#8d744c', '#c6ad7e', '#ebdcb6', '#fbf4de', '#ffffff');
    const 根 = (左: boolean) => {
      const 点: [number, number, number][] = [];
      for (let i = 0; i <= 40; i++) { const t = i / 40, x = (1 - t) ** 2 * 20 + 2 * t * (1 - t) * 14.5 + t * t * 2, y = (1 - t) ** 2 * 20.5 + 2 * t * (1 - t) * 6 + t * t * 3; 点.push([左 ? 23 - x : x, y + 0.2, 2.7 - 2.2 * t ** 1.3]); }
      const 在: 里 = (x, y) => 点.some(([a, b, r]) => Math.hypot(x - a, y - b) <= r);
      形(p, 在, (x, y) => y > 20 ? 牙[0] : !在(x + 1, y) || !在(x, y + 1) ? 牙[1] : !在(x - 1, y) || !在(x, y - 1) ? 牙[4] : (x * 3 + y * 2) % 9 === 0 ? 牙[2] : 牙[3]);
    };
    根(true); 根(false);
  },
  靛蓝(p) { // 三块深蓝的方染料饼，前面一块掰开了
    const 蓝 = ramp('#0e1540', '#1a2a6e', '#2a48a4', '#4c74d0', '#8fb0f2');
    const 饼 = (x0: number, y0: number, w: number, h: number) => 形(p, 多边([x0 + 2.5, y0 - 0.5], [x0 + w + 2.5, y0 - 0.5], [x0 + w + 2.5, y0 + h - 3.5], [x0 + w - 0.5, y0 + h - 0.5], [x0 - 0.5, y0 + h - 0.5], [x0 - 0.5, y0 + 2.5]), (x, y) => { const a = x - x0, b = y - y0; return a >= w && a - w >= 3 - b ? 蓝[0] : b < 3 ? 蓝[b === 0 || a + b < 4 ? 4 : 3] : b === 3 ? 蓝[3] : (a * 5 + b * 3) % 11 === 0 ? 蓝[1] : 蓝[2]; });
    饼(6, 2, 10, 9); 饼(1, 12, 9, 10);
    形(p, 多边([15.6, 11.5], [22.5, 11.5], [22.5, 21.5], [13.4, 21.5], [15.6, 19], [13.6, 16.4], [15.4, 14]), (x, y) => y < 14 ? 蓝[y === 12 ? 4 : 3] : x < 18 + [0, 1, -1][y % 3] ? 蓝[(x + y * 2) % 4 === 0 ? 3 : 4] : 蓝[(x * 5 + y * 3) % 11 === 0 ? 1 : 2]);
    p.put(12, 22, 蓝[3]);
  },
  珍珠(p) { // 张开的贝壳里一颗大珠
    const 壳 = ramp('#8a5560', '#c08d92', '#e6bfb8', '#fbe6da'), 外 = ramp('#50383e', '#80605f', '#b3948a', '#d8bfae'), 珠 = ramp('#8a90aa', '#c0c4d6', '#e9e8f2', '#ffffff');
    const 扇: 里 = (x, y) => { const a = Math.atan2(y - 17, x - 11.5) + Math.PI; return y < 17 && Math.hypot((x - 11.5) / 11, (y - 17) / 16) < 0.9 + 0.1 * Math.abs(Math.sin(a * 3.5)); };
    形(p, 扇, (x, y) => { const a = Math.atan2(y - 17, x - 11.5) + Math.PI; return Math.abs(Math.sin(a * 3.5)) < 0.28 ? 壳[0] : !扇(x, y - 1) || !扇(x - 1, y) || !扇(x + 1, y) ? 外[2] : pick(壳, 0.95 - (x - 3) * 0.02 - (y > 11 ? 0.2 : 0), x, y, 0.2); });
    形(p, (x, y) => y > 15 && Math.hypot((x - 11.5) / 11, (y - 16) / 6.4) < 0.94 + (x % 3 === 1 ? 0.06 : 0), (x, y) => y === 16 ? 壳[3] : (x - 11) % 4 === 0 ? 外[0] : pick(外, 0.95 - (x - 1) * 0.028 - (y - 17) * 0.06, x, y, 0.2));
    形(p, (x, y) => Math.hypot(x - 11.5, y - 12.5) < 4.75, (x, y) => { const d = Math.hypot(x - 10, y - 10.8); return d < 1.3 ? 珠[3] : x + y > 28 ? 珠[1] : pick(珠, 1 - d * 0.13, x, y, 0.2); });
  },
  鹿皮(p) { // 摊开的一张花鹿皮
    const 皮 = ramp('#6e3f1c', '#9c602c', '#c58748', '#e0ad70'), 半边: [number, number][] = [[11.5, 0.5], [13.6, 1], [14, 4.4], [17, 4], [20.5, 2], [22.6, 4], [19.6, 7.6], [18.4, 11], [18.8, 14.5], [22.6, 18.6], [20.6, 20.8], [16, 18.4], [13, 19.4], [12.4, 22.6], [11.5, 22.6]];
    const 在 = 多边(...半边, ...半边.slice().reverse().map(([x, y]): [number, number] => [23 - x, y]));
    形(p, 在, (x, y) => !在(x + 1, y) || !在(x, y + 1) ? 皮[0] : !在(x - 1, y) || !在(x, y - 1) ? 皮[3] : pick(皮, 0.38 + Math.min(1, Math.abs(x - 11.5) / 4) * 0.32 - (x > 15 ? 0.08 : 0), x, y, 0.4));
    for (const [x, y] of [[9, 5], [6, 7], [8, 9], [6, 12], [9, 13], [7, 16], [14, 7], [17, 6], [16, 10], [14, 12], [17, 14], [14, 16]]) p.put(x, y, hex('#fff3d6')), p.put(x + 1, y, hex('#fff3d6')), p.put(x, y + 1, hex('#ecd0a0'));
    for (const [x, y] of [[4, 4], [11, 7], [12, 14], [19, 4], [4, 18], [19, 17], [10, 17], [16, 16]]) p.put(x, y, hex('#ecd0a0'));
  },
  漆器(p) { // 黑底描金的扁盒，盖上画着月亮和梅枝
    const 漆 = ramp('#0b080c', '#1d161e', '#362b36', '#8a7b8a'), 金 = ramp('#a87420', '#e2ad3c', '#ffe48c');
    形(p, 多边([4.5, 2.5], [18.5, 2.5], [22.5, 13.5], [0.5, 13.5]), (x, y) => y === 3 ? 金[2] : y === 13 ? 金[1] : x * 2 + y > 34 && x * 2 + y < 38 ? 漆[3] : 漆[2]);
    字画(p, 4, 5, ['..........gG...', '....g....gGG...', '...gGg...gGG...', '....g.b...gG.g.', '..g...b.b...gGg', '.gGg..bb..b..g.', '..g.bbb.bb.....', '..bb...........'], { g: 金[1], G: 金[2], b: hex('#c8683a') });
    for (let y = 14; y < 22; y++) for (let x = y > 20 ? 2 : 1; x < (y > 20 ? 22 : 23); x++) p.put(x, y, y === 14 ? 漆[0] : y === 15 ? hex('#b8301f') : x === 2 && y < 20 ? 漆[3] : 漆[x > 17 ? 0 : 1]);
    字画(p, 4, 17, ['..gg....gg....g', '.g..g..g..g..g.', 'g....gg....gg..'], { g: 金[1] });
  },
  金砂(p) { // 倒下的皮袋淌出金砂，后面一只小秤盘
    const 皮 = ramp('#3d2412', '#6b4322', '#9c6a3a', '#c99a62'), 金 = ramp('#94600e', '#d1921c', '#f7c530', '#ffec86', '#fffbe0'), 铜 = ramp('#6a5a3a', '#a8946a', '#d9c89a');
    const 粒 = (x: number, y: number): RGB => 金[[2, 3, 1, 2, 4, 2, 1, 3, 2][(x * 5 + y * 7) % 9]];
    for (let i = 0; i < 7; i++) p.put(17 - Math.round(i * 0.7), 1 + i, 铜[1]), p.put(17 + Math.round(i * 0.7), 1 + i, 铜[1]);
    形(p, 椭(17, 7.2, 3.6, 2.2), 粒, null);
    形(p, (x, y) => y > 7 && 椭(17, 8, 5.6, 3)(x, y), (x, y) => 铜[y === 8 ? 2 : x < 17 ? 1 : 0], null);
    const 袋 = 多边([0.5, 16], [1.4, 12], [4, 9.6], [7, 10], [10, 13], [13.4, 11.4], [14.4, 13], [14, 18], [13, 20.4], [10, 18.4], [7, 22.6], [3, 22.6], [0.8, 20]);
    形(p, 袋, (x, y) => (x + y * 2) % 9 === 0 && x > 3 ? 皮[1] : pick(皮, 0.95 - (y - 9.6) * 0.06 - (x > 11 ? -0.1 : 0), x, y, 0.3));
    for (let y = 13; y < 19; y++) p.put(10, y, hex(y < 16 ? '#e0523a' : '#a02c20'));
    形(p, 多边([10.5, 22.5], [13, 17], [14.4, 14.6], [17, 16.6], [22.9, 22.5]), 粒);
    p.put(8, 22, 金[2]); p.put(9, 22, 金[3]);
  },
  胭脂虫红(p) { // 白碗里深红的粉，后面一片带白虫的仙人掌
    const 绿 = ramp('#26451f', '#3f6d2f', '#639a45', '#97c468'), 粉 = ramp('#5a0420', '#960c33', '#cf1f4c', '#f0587a'), 碗 = ramp('#8b8478', '#c4bba8', '#ebe4d2', '#fffdf2');
    形(p, 椭(20, 4, 2.8, 3.3), 圆光(绿, 20, 4, 2.8, 3.3));
    形(p, 椭(15.5, 9.6, 5.6, 7.8), 圆光(绿, 15.5, 9.6, 5.6, 7.8));
    for (const [x, y] of [[14, 4], [18, 6], [12, 7], [18, 11], [20, 3]]) p.put(x, y, hex('#f4efcf'));
    for (const [x, y] of [[15, 7], [14, 10], [19, 8]]) p.put(x, y, hex('#ffffff')), p.put(x + 1, y, 粉[2]), p.put(x, y + 1, 粉[1]);
    形(p, 多边([1.5, 16], [4, 12.4], [8, 9.6], [10, 9.6], [14, 12.6], [16.5, 16]), (x, y) => pick(粉, 0.74 - (x - 4) * 0.05 + ((x * 5 + y * 3) % 7 === 0 ? 0.2 : 0), x, y, 0.4));
    形(p, (x, y) => (y === 15 && x > 0 && x < 18) || (y > 15 && y < 22 && Math.abs(x - 9) < 8 * Math.sqrt(1 - ((y - 15) / 8) ** 2)) || (y === 22 && x > 4 && x < 14), (x, y) => y === 15 ? 碗[3] : pick(碗, 0.8 - (x - 2) * 0.05, x, y, 0.3));
  },
  海参(p) { // 晒干的海参，斜放两条：背上一排排肉刺，肚皮颜色浅些
    const 身 = ramp('#1a1210', '#33261f', '#503d31', '#75594a', '#a3836c');
    const 条 = (x0: number, y0: number, x1: number, y1: number, r: number, 亮: number) => {
      const 长 = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / 长, uy = (y1 - y0) / 长, 在 = 粗线(x0, y0, x1, y1, r);
      const 刺: [number, number][] = [];
      for (let t = -0.5; t < 长 + 1; t += 2.9) 刺.push([x0 + ux * t + uy * r, y0 + uy * t - ux * r]);
      形(p, (x, y) => 在(x, y) || 刺.some(([a, b]) => Math.hypot(x - a, y - b) < 1.25), (x, y) => pick(身, 亮 - ((x - x0) * -uy + (y - y0) * ux) / r * 0.3, x, y, 0.3));
      for (let t = 1; t < 长; t += 2.9) for (const h of [0.45, -0.35]) { const a = Math.round(x0 + ux * (t + h) + uy * r * h), b = Math.round(y0 + uy * (t + h) - ux * r * h); p.put(a, b, 身[4]); p.put(a, b + 1, 身[0]); }
      for (const [a, b] of 刺) if (p.alpha(Math.round(a), Math.round(b))) p.put(Math.round(a), Math.round(b), 身[4]);
    };
    条(6, 10.5, 15.5, 4.5, 2.8, 0.42); 条(5, 18.5, 18.5, 11.5, 3.6, 0.55);
  },
  烟草(p) { // 一把扎好的褐色烟叶，斜放着
    const 叶 = ramp('#3a200e', '#6a3f1c', '#94602a', '#bd8944', '#e2b974');
    const 片 = (x1: number, y1: number, w: number, 亮: number) => {
      const 长 = Math.hypot(x1 - 5, y1 - 5), ux = (x1 - 5) / 长, uy = (y1 - 5) / 长;
      const 位 = (x: number, y: number) => [((x - 5) * ux + (y - 5) * uy) / 长, (x - 5) * uy - (y - 5) * ux];
      形(p, (x, y) => { const [t, s] = 位(x, y); return t >= 0 && t <= 1 && Math.abs(s) <= 0.6 + w * Math.sin(Math.PI * t ** 1.4) ** 0.8; }, (x, y) => { const [t, s] = 位(x, y); return Math.abs(s) < 0.6 ? 叶[4] : pick(叶, 亮 + (s > 0 ? 0.1 : -0.1) - ((t * 长 + Math.abs(s) + 40) % 4 < 1 ? 0.22 : 0), x, y, 0.1); });
    };
    片(22.6, 7, 2.6, 0.5); 片(7, 22.6, 2.6, 0.36); 片(22.4, 14, 2.8, 0.62); 片(13.4, 22.6, 2.8, 0.44); 片(21.6, 21.6, 3.2, 0.56);
    形(p, 粗线(1.6, 3.6, 5, 5, 0.9), () => 叶[2]); 形(p, 粗线(3.8, 1.6, 5, 5, 0.9), () => 叶[3]);
    形(p, 粗线(8.4, 4, 4, 8.4, 1.5), (x, y) => hex((x - y + 24) % 3 === 0 ? '#a47c3c' : x > y ? '#f6e6b8' : '#dcbc78'));
  },
  蔗糖(p) { // 白糖锥，底下包着蓝纸
    const 糖 = ramp('#9aa0ae', '#c9ccd4', '#ebebec', '#ffffff'), 纸 = ramp('#1c3370', '#2f52a4', '#4b78cf', '#86aaf0');
    for (let y = 1; y < 23; y++) {
      const 半 = y < 3 ? 1 + y * 0.6 : 2.4 + (y - 3) * 0.29;
      for (let x = Math.ceil(11.5 - 半); x <= 11.5 + 半; x++) { const u = (x - 11.5) / 半; p.put(x, y, pick(糖, 0.92 - (u + 1) * 0.3, x, y, 0.3)); }
    }
    for (let y = 12; y < 23; y++) { const 半 = 3.4 + (y - 3) * 0.29; for (let x = Math.ceil(11.5 - 半); x <= 11.5 + 半; x++) { const u = (x - 11.5) / 半, 顶 = 13 + [0, 1, 2, 1][((x % 4) + 4) % 4]; if (y >= 顶) p.put(x, y, y === 顶 ? 纸[3] : y === 19 ? hex('#ecd9ae') : pick(纸, 0.72 - (u + 1) * 0.3 - (x % 4 === 2 ? 0.12 : 0), x, y, 0.3)); } }
    for (const [x, y] of [[11, 18], [12, 20], [13, 21], [10, 20], [10, 21], [12, 18]]) p.put(x, y, hex('#ecd9ae'));
  },
  火炮(p) { // 架在四轮木炮架上的舰炮，侧面
    const 铁 = ramp('#15181d', '#2b3139', '#4a545f', '#7d8a96', '#b4bfc8'), 木 = ramp('#4a2412', '#7c4220', '#a96534', '#d0905a');
    形(p, 多边([1.5, 12], [6, 12], [6, 13.5], [17.5, 13.5], [17.5, 18.5], [1.5, 18.5]), (x, y) => 木[y > 17 ? 0 : y < 14 ? 3 : (x * 3 + y) % 7 === 0 ? 1 : 2]);
    形(p, 椭(2, 8.6, 1.7, 1.7), (_x, y) => 铁[y < 9 ? 3 : 2]);
    形(p, 多边([3, 4.4], [12, 4.6], [21, 5.6], [21, 10.4], [12, 12], [3, 12.6]), (x, y) => { const 顶 = x < 12 ? 4.5 : 4.6 + (x - 12) * 0.11, v = (y - 顶) / (8 - x * 0.16); return x === 7 || x === 14 ? 铁[v < 0.4 ? 4 : v < 0.7 ? 2 : 0] : pick(铁, v < 0.14 ? 0.62 : v < 0.32 ? 0.95 : 0.6 - v * 0.5, x, y, 0.2); });
    形(p, (x, y) => (x > 19 && x < 22 && y > 3 && y < 13) || (x === 22 && y > 4 && y < 12), (_x, y) => 铁[y < 5 ? 3 : y < 7 ? 4 : y < 9 ? 2 : 1], null);
    形(p, 椭(11, 11.6, 1.6, 1.6), (x, y) => 铁[x + y < 22 ? 4 : 2]);
    for (const x of [5, 14.5]) 形(p, 椭(x, 19.4, 3.3, 3.3), (a, b) => { const d = Math.hypot(a - x, b - 19.4); return d < 1 ? 铁[3] : d > 2.5 ? 铁[2] : pick(木, 0.85 - (a - x + b - 19.4) * 0.1, a, b, 0.2); });
  },
  火枪(p) { // 斜放的一杆燧发枪
    const 木 = ramp('#4a2612', '#7d4a22', '#ab6f38', '#d49c5c'), 钢 = ramp('#3a424c', '#727f8b', '#b3bfc8', '#f2f6f8'), 铜 = hex('#e8b944');
    形(p, 粗线(7, 15.4, 19.6, 4.8, 1.2, 0.9), (x, y) => 木[(x + y) % 5 ? 2 : 1]);
    形(p, 多边([0.4, 16.6], [6.4, 13.8], [9.6, 15], [6.4, 18.4], [4.4, 22.8], [1.6, 22.4]), (x, y) => x < 2 ? 铜 : pick(木, 0.9 - (y - 14) * 0.07, x, y, 0.3), null);
    形(p, 粗线(8, 12.8, 22, 1.2, 0.95, 0.8), (x, y) => 钢[(x - 8) * 0.83 + (y - 12.8) < 0 ? 3 : 1]);
    for (const [x, y] of [[13, 10], [14, 11], [17, 7], [18, 8]]) p.put(x, y, 铜);
    字画(p, 5, 7, ['.kk...', 'kwwk..', 'kwsk..', '.kssk.', '..kssk', '...kk.'], { k: INK, w: 钢[3], s: 钢[1] });
    for (const [x, y] of [[9, 18], [10, 19], [11, 19], [12, 18], [13, 17], [13, 16], [12, 15]]) p.put(x, y, 铜);
    for (const [x, y] of [[10, 16], [10, 17]]) p.put(x, y, 钢[1]);
  },
  刀剑(p) { // 出鞘的弯刀压着刀鞘
    const 刃 = ramp('#6a7682', '#a9b6c0', '#dfe7eb', '#ffffff'), 鞘 = ramp('#2f0d18', '#5e1a2c', '#8e2f40', '#bd5a62'), 金 = ramp('#94661a', '#d9a636', '#ffe28a');
    const 弯 = (左: boolean, r: (t: number) => number, 从 = 0, 到 = 1): 里 => {
      const 点: [number, number, number][] = [];
      for (let i = 0; i <= 50; i++) { const t = 从 + (到 - 从) * i / 50, x = (1 - t) ** 2 * 18.6 + 2 * t * (1 - t) * 14 + t * t * 1.8, y = (1 - t) ** 2 * 18.6 + 2 * t * (1 - t) * 6.4 + t * t * 2; 点.push([左 ? 23 - x : x, y, r(t)]); }
      return (x, y) => 点.some(([a, b, c]) => Math.hypot(x - a, y - b) <= c);
    };
    形(p, 弯(true, () => 1.7), (x, y) => 鞘[x - y > 1 - 1 && x < 14 ? 3 : (x + y) % 3 ? 2 : 1]);
    for (const [a, b] of [[0, 0.12], [0.45, 0.53], [0.92, 1]]) 形(p, 弯(true, () => 1.8, a, b), (x, y) => 金[(x + y) % 3 ? 1 : 2], null);
    const 身 = 弯(false, (t) => 0.7 + 1.5 * Math.sin(Math.PI * Math.min(1, 0.35 + t * 0.62)));
    形(p, 身, (x, y) => !身(x + 1, y) || !身(x, y - 1) ? 刃[3] : !身(x - 1, y) || !身(x, y + 1) ? 刃[0] : 刃[2]);
    形(p, 粗线(19, 19, 21, 21.6, 1.2), (x, y) => hex((x + y) % 2 ? '#5a3a22' : '#2b1a10'));
    形(p, 粗线(15.8, 20.4, 21.4, 16.6, 0.9), (x) => 金[x < 19 ? 2 : 1]);
    形(p, 椭(21.6, 22, 1.2, 1), () => 金[2], null);
  },
  花砖(p) { // 三块蓝白花砖错开叠着
    const 白 = ramp('#b9c2cf', '#e6ebf0', '#fbfcfb'), 蓝 = hex('#2450a8'), 浅 = hex('#7fa3dc'), 坯 = hex('#b06a42'), 坯暗 = hex('#74402a');
    const 花 = ['BBL.B', 'BL.BB', 'L.BL.', '.BLB.', 'BB..Y'];
    const 砖 = (x0: number, y0: number) => {
      形(p, (x, y) => x >= x0 && x < x0 + 12 && y >= y0 && y < y0 + 12, (x, y) => {
        const a = x - x0, b = y - y0;
        if (a === 11 || b === 11) return b === 11 ? 坯暗 : 坯;
        if (a === 0 || b === 0 || a === 10 || b === 10) return 白[a === 0 || b === 0 ? 2 : 1];
        const c = 花[Math.min(b - 1, 9 - b)][Math.min(a - 1, 9 - a)];
        return c === 'B' ? 蓝 : c === 'L' ? 浅 : c === 'Y' ? hex('#e8b944') : 白[2];
      });
    };
    砖(11, 1); 砖(1, 4); 砖(9, 11);
  },
  巴西木(p) { // 锯断的红心木：上面一截露着断面，下面一块劈开的露着红木纹
    const 皮 = ramp('#2c1a12', '#4e3022', '#775040'), 心 = ramp('#7c1212', '#b3261c', '#d9472e', '#f27c50'), 边 = hex('#ecc890');
    const 纹 = (x: number, y: number): RGB => 心[(y + Math.round(Math.sin(x * 0.45) * 0.8)) % 3 === 0 ? 1 : (x * 7 + y * 5) % 17 === 0 ? 0 : x < 12 ? 3 : 2];
    形(p, (x, y) => x > 6 && x < 22 && y > 1 && y < 12, (x, y) => 皮[(x * 3 + (y >> 1) * 5) % 8 < 2 ? 0 : y < 5 ? 2 : 1]);
    for (let y = 2; y < 12; y++) p.put(21, y, 边);
    形(p, 椭(7, 6.5, 5.6, 5.6), (x, y) => { const d = Math.hypot(x - 7, y - 6.5); return d > 4.7 ? 边 : d < 0.8 ? 心[0] : d > 2 && d < 2.9 ? 心[1] : d > 3.8 ? 心[2] : 心[x + y < 13 ? 3 : 2]; });
    形(p, 多边([3.5, 12.5], [22.5, 12.5], [20.5, 18.5], [0.5, 18.5]), (x, y) => y === 13 || y === 18 ? 边 : 纹(x, y));
    形(p, 多边([0.5, 18.5], [20.5, 18.5], [22.5, 13], [22.5, 17], [20.5, 22.5], [2, 22.5]), (x, y) => 皮[(x * 3 + y * 5) % 8 < 2 ? 0 : y < 20 ? 2 : 1]);
  },
  丁香(p) { // 一小撮丁香，两颗大的看得清圆花头和托着它的尖爪
    const 褐 = ramp('#34160a', '#642f15', '#96562a', '#c4884a', '#ecc284');
    const 色 = { d: 褐[1], m: 褐[2], l: 褐[3], b: 褐[4], k: 褐[0] };
    for (const [x, y, a] of [[4, 20, 0.15], [11, 18, -0.5], [19, 20.4, 0.2], [11.6, 21, 0]]) {
      形(p, 粗线(x - 3 * Math.cos(a), y - 3 * Math.sin(a), x + 2.4 * Math.cos(a), y + 2.4 * Math.sin(a), 0.6, 0.8), (u, v) => 褐[(u + v) % 3 ? 2 : 1]);
      形(p, 椭(x + 3 * Math.cos(a), y + 3 * Math.sin(a), 1.2, 1.2), () => 褐[3], null);
    }
    const 颗 = (x0: number, y0: number, 字: string[]) => { 形(p, (x, y) => !!字[y - y0]?.[x - x0] && 字[y - y0][x - x0] !== '.', (x, y) => 色[字[y - y0][x - x0] as keyof typeof 色]); };
    const 头 = ['...bbb...', '..bbbll..', 'm.bblll.m', 'mmkbllkmm', '.mmkkkmd.', '..mmmdd..', '...mdd...'];
    颗(2, 1, [...头, '...lmd...', '...mdd...', '...lmd...', '...mmd...', '...ldd...', '...mmd...', '....md...', '....md...', '....d....']);
    颗(12, 2, [...头, '...lmd...', '...mdd...', '...lmd...', '...mmd...', '...ldd...', '...mmd...', '...md....', '...md....', '....d....']);
  },
  咖啡(p) { // 一小杯咖啡，前面几颗咖啡豆
    const 瓷 = ramp('#8f9bab', '#c9d2da', '#eef2f3', '#ffffff'), 豆 = ramp('#2a130a', '#5a2f18', '#8a5230', '#c0875a'), 蓝 = hex('#2c56a6');
    形(p, (x, y) => 椭(19, 7.4, 3.6, 3.8)(x, y) && !椭(18.6, 7.4, 1.7, 1.9)(x, y), (x) => 瓷[x < 20 ? 2 : 1]);
    for (let y = 4; y < 16; y++) { const 半 = y < 6 ? 8 : 8 * Math.sqrt(1 - ((y - 5) / 12.6) ** 2); for (let x = Math.ceil(9.5 - 半); x <= 9.5 + 半; x++) p.put(x, y, y === 8 || y === 13 ? 蓝 : y > 9 && y < 12 && (x + (y === 10 ? 0 : 1)) % 4 < 2 ? 蓝 : pick(瓷, 0.85 - (x - 2) * 0.045, x, y, 0.3)); }
    形(p, 椭(9.5, 4.2, 8.2, 2.9), () => 瓷[3], null);
    形(p, 椭(9.5, 4.4, 6.8, 2), (x, y) => y === 3 && x < 10 ? hex('#a8703c') : 豆[y < 5 ? 1 : 0], null);
    for (const [cx, cy] of [[4, 19], [19, 18], [11.5, 19.6]]) {
      形(p, 椭(cx, cy, 3.4, 2.9), 圆光(豆, cx, cy, 3.4, 2.9, 0.66));
      for (const [a, b] of [[-3, 0], [-2, 0], [-1, 0], [0, 0], [0, 1], [1, 1], [2, 1], [3, 1]]) p.put(Math.floor(cx) + a, Math.floor(cy) + b, 豆[0]);
    }
  },
  // ── 孤品：和同行的货并排放着，也要一眼分得出 ──
  双面绣屏(p) { // 立在木架上的绣屏：青缎子，水边两只白鹭
    const 木 = ramp('#2c150b', '#55301a', '#86522c', '#b5794a'), 缎 = ramp('#5f8f88', '#7fada2', '#a3c9ba', '#c4e0d0'), 白 = hex('#ffffff'), 影 = hex('#d3dedd'), 黑 = hex('#2a2f38'), 黄 = hex('#e2a23a'), 苇 = hex('#4b7a45');
    for (const x of [4, 18]) { for (let y = 18; y < 22; y++) { p.put(x, y, 木[2]); p.put(x + 1, y, 木[1]); } for (let k = -2; k < 4; k++) p.put(x + k, 22, 木[k < 0 ? 2 : 1]); }
    for (let y = 1; y < 19; y++) for (let x = 1; x < 23; x++) { const 边 = Math.min(x - 1, 22 - x, y - 1, 18 - y); p.put(x, y, 边 === 0 ? 木[y === 1 || x === 1 ? 3 : 1] : 边 === 1 ? 木[y === 2 || x === 2 ? 2 : 0] : pick(缎, 0.95 - (y - 3) * 0.06, x, y, 0.4)); }
    for (let x = 3; x < 21; x++) if ((x * 5) % 7 < 4) p.put(x, 15, hex('#e8f4ee'));
    for (const [x, y0] of [[4, 8], [18, 6], [19, 9]]) for (let y = y0; y < 15; y++) p.put(x, y, 苇); for (const [x, y] of [[4, 7], [5, 8], [18, 5], [19, 7], [17, 7]]) p.put(x, y, hex('#b98a4a'));
    字画(p, 5, 3, ['.ww.......', 'ywk.......', '..w.......', '..w....ww.', '.ww...ywk.', '.www....w.', '.wwws...w.', '..wwss.ww.', '...ws..wws', '...k....ws', '...k....k.', '...k....k.'], { w: 白, s: 影, k: 黑, y: 黄 });
  },
  等身大镜(p) { // 立地的长镜，照出一个披红披风的人
    const 金 = ramp('#6e4710', '#a87420', '#dba63a', '#f7d877', '#fff6c8'), 镜 = ramp('#54788c', '#86adbb', '#b9d6de', '#e6f4f6');
    形(p, 多边([4.5, 22.9], [6, 18.5], [17.5, 18.5], [19, 22.9], [16, 22.9], [15, 21.4], [8.5, 21.4], [7.5, 22.9]), (x) => 金[x < 9 ? 2 : 1]);
    形(p, (x, y) => (y >= 5 && y <= 20 && x >= 5 && x <= 18) || 椭(11.5, 5.4, 6.9, 4.4)(x, y), (x, y) => pick(金, 0.8 - (x - 5) * 0.035 - ((x + y) % 3 === 0 ? 0.24 : 0), x, y, 0.2));
    形(p, (x, y) => (y >= 5 && y <= 18 && x >= 7 && x <= 16) || 椭(11.5, 5.6, 4.9, 2.9)(x, y), (x, y) => (x + y > 13 && x + y < 17) || x + y === 18 ? 镜[3] : pick(镜, 0.62 - (y - 3) * 0.025, x, y, 0.3), 金[0]);
    for (const [x, y] of [[11, 0], [12, 0], [10, 1], [11, 1], [12, 1], [13, 1]]) p.put(x, y, 金[4]);
    字画(p, 9, 7, ['.hhhh.', '..ff..', '..ff..', '.rrrr.', 'rrrRrr', 'rrrRrr', 'rrrRRr', '.rrRR.', '..bb..', '..bb..', '..bb..'], { h: hex('#3a2618'), f: hex('#e8b98c'), r: hex('#c03c31'), R: hex('#8a2520'), b: hex('#3f3a48') });
  },
  会唱曲的钟(p) { // 蓝珐琅的钟，顶上一只张着嘴的小鸟
    const 蓝 = ramp('#13264f', '#24478a', '#3f70be', '#7ba6e2'), 金 = ramp('#7a5416', '#bd8c2a', '#ecc659', '#fff0b0'), 羽 = ramp('#a8481c', '#e0782c', '#f7b04e');
    形(p, (x, y) => y >= 9 && y <= 20 && Math.abs(x - 11.5) <= 6.4 + Math.max(0, y - 16) * 0.55, (x, y) => pick(蓝, 0.8 - (x - 5) * 0.05, x, y, 0.3));
    形(p, (x, y) => y >= 6 && 椭(11.5, 10, 6.6, 3.6)(x, y) && y < 10, (x, y) => pick(金, 0.95 - (x - 6) * 0.06, x, y, 0.2));
    for (let x = 2; x < 22; x++) { p.put(x, 21, 金[x < 9 ? 3 : 2]); p.put(x, 22, 金[1]); }
    形(p, 椭(11.5, 14.6, 4.9, 4.9), (x, y) => { const d = Math.hypot(x - 11.5, y - 14.6); return d > 3.8 ? 金[x + y < 25 ? 3 : 1] : hex('#fbf6e4'); }, 金[0]);
    for (const [x, y] of [[11, 15], [11, 14], [11, 13], [11, 12], [12, 15], [13, 16]]) p.put(x, y, INK); for (const [x, y] of [[11, 11], [15, 15], [8, 15], [11, 18]]) p.put(x, y, hex('#24478a'));
    字画(p, 7, 0, ['....bbb...', '...bbkbyy.', '...bbbb...', '..abbbbyy.', '.aabbcc...', 'aaabcc....', '...y.y....'], { a: 羽[0], b: 羽[1], c: 羽[2], k: INK, y: hex('#f6d25a') });
    for (const [x, y] of [[19, 1], [19, 2], [19, 3], [20, 1], [18, 4], [22, 4], [22, 5], [21, 6]]) p.put(x, y, hex('#fff0b0'));
  },
  德化白瓷观音(p) { // 朱漆小龛里立着的白瓷观音，臂弯里一个孩子
    const 朱 = ramp('#4a0f0e', '#7c1c18', '#a83226'), 金 = ramp('#a87420', '#e2ad3c', '#ffe48c'), 瓷 = ramp('#9d9684', '#cfc9b8', '#efeadd', '#ffffff');
    const 龛 = (w: number, 顶: number): 里 => (x, y) => y <= 22 && Math.abs(x - 11.5) <= w && (y >= 顶 + w * 0.72 || 椭(11.5, 顶 + w * 0.72, w + 0.4, w * 0.76)(x, y));
    形(p, 龛(9.6, 0), (x, y) => (y > 20 ? 朱[1] : 金[x < 8 ? 2 : x < 16 ? 1 : 0])); 形(p, (x, y) => y < 21 && 龛(8, 1.7)(x, y), (x, y) => pick(朱, 0.55 - (y - 3) * 0.03 + (x > 14 ? 0.12 : 0), x, y, 0.3), 金[0]);
    形(p, 椭(11, 6.5, 5.1, 5.1), (x, y) => (Math.hypot(x - 11, y - 6.5) > 4 ? 金[2] : 朱[0]), null); // 背光
    字画(p, 7, 3, ['...www....', '..wwwww...', '.wwsssww..', '.wsfffsw..', '.wsfffsw..', '.wwsfsww..', 'wwwwwwww..', 'wwwwwwsff.', 'wwwwwwsffs', 'wwsswwwwws', '.wwwssssss', '.wwwwwwws.', '.wwswwsws.', '.wwswwsws.', '.wwswwsws.', '.wwswwswws', 'wwwswwswws'], { w: 瓷[3], s: 瓷[1], f: hex('#f0d9ba') });
    for (let x = 6; x < 17; x++) p.put(x, 20, 瓷[x % 3 === 0 ? 1 : 3]);
  },
  琥珀匣(p) { // 拼成的琥珀匣子，从里头透出光来
    const 蜜 = ramp('#7a3206', '#b2580c', '#dd8a1c', '#f6b940', '#ffe592', '#fff8d8'), 金 = ramp('#7a5416', '#c8952e', '#f4d272');
    const 片 = (x: number, y: number, 底: number): RGB => { const i = Math.floor((x + (Math.floor(y / 4) % 2) * 2) / 4), j = Math.floor(y / 4), v = ((i * 7 + j * 5) % 5) / 10; return (x + (j % 2) * 2) % 4 === 0 || y % 4 === 0 ? 蜜[1] : pick(蜜, 底 + v - Math.hypot(x - 11.5, y - 14) * 0.022, x, y, 0.25); };
    形(p, 多边([4.5, 2.6], [18.5, 2.6], [22.6, 9.4], [0.4, 9.4]), (x, y) => (y === 3 ? 金[2] : 片(x, y, 0.62)));
    for (let y = 10; y < 21; y++) for (let x = 1; x < 23; x++) p.put(x, y, x === 1 || x === 22 || y === 20 ? 金[1] : y === 10 ? 金[2] : 片(x, y, 0.56));
    for (let x = 2; x < 22; x++) p.put(x, 9, 蜜[5]); // 盖缝里漏出来的光
    for (const x of [2, 3, 20, 21]) { p.put(x, 21, 金[2]); p.put(x, 22, 金[0]); }
    形(p, 椭(11.5, 11.4, 1.9, 2.2), (x, y) => 金[x + y < 23 ? 2 : 1], 蜜[0]); p.put(11, 12, INK); p.put(12, 12, INK);
  },
  莳绘书箱(p) { // 立着的黑漆箱：金粉洒的浪，包铜的角，当中一把锁
    const 漆 = ramp('#0b080c', '#1b1520', '#302638', '#7a6c86'), 金 = ramp('#a87420', '#e2ad3c', '#ffe48c'), 铜 = ramp('#6a4416', '#b98a34', '#f0cc72');
    for (const [x, y] of [[8, 2], [8, 1], [9, 0], [10, 0], [11, 0], [12, 0], [13, 0], [14, 0], [15, 1], [15, 2]]) p.put(x, y, 铜[1]);
    for (let y = 3; y < 23; y++) for (let x = 3; x < 21; x++) p.put(x, y, y === 3 ? 漆[3] : x === 3 ? 漆[2] : x > 18 ? 漆[0] : 漆[1]);
    for (let x = 4; x < 19; x++) { p.put(x, 9, 漆[0]); p.put(x, 10, 金[0]); for (let r = 0; r < 3; r++) { const k = (x + r * 3) % 6, y = 13 + r * 3 + [1, 0, 0, 1, 1, 1][k]; p.put(x, y, 金[k === 1 || k === 2 ? 2 : k === 0 || k === 3 ? 1 : 0]); } } // 一层层的浪
    形(p, 椭(14.6, 6, 2.4, 2.4), (x, y) => 金[x + y < 21 ? 2 : 1], null); for (const [x, y] of [[5, 7], [7, 5], [8, 8], [10, 6], [6, 8]]) p.put(x, y, 金[(x + y) % 3]); // 月亮和洒的金粉
    for (const [x, y, a, b] of [[3, 3, 1, 1], [20, 3, -1, 1], [3, 22, 1, -1], [20, 22, -1, -1]]) for (const [m, n] of [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2], [1, 1]]) p.put(x + a * m, y + b * n, 铜[m + n === 0 ? 1 : 2]);
    形(p, (x, y) => x >= 10 && x <= 13 && y >= 9 && y <= 12, (x, y) => 铜[x + y < 22 ? 2 : 1], 漆[0]); p.put(11, 11, INK); p.put(12, 11, INK);
  },
  红珊瑚树(p) { // 整株的红珊瑚，立在青花盆里，枝子张开像一把扇
    const 红 = ramp('#6d0e14', '#ab1c1c', '#e0402f', '#ff8f72'), 瓷 = ramp('#8f9bab', '#d3dbe2', '#f7fafb'), 蓝 = hex('#2c56a6');
    const 枝: [number, number, number, number, number, number][] = [[11.5, 18, 11.5, 11, 1.7, 1.4], [11.5, 14, 6, 10, 1.4, 1], [6, 10, 2, 8.5, 1, 0.75], [6, 10, 4.4, 4, 1, 0.7], [11.5, 11, 9, 5.5, 1.2, 0.9], [9, 5.5, 7.6, 1, 0.9, 0.65], [9, 5.5, 11.4, 1.4, 0.8, 0.6], [11.5, 11, 15, 6, 1.2, 0.9], [15, 6, 15, 1, 0.9, 0.65], [15, 6, 19, 3, 0.9, 0.65], [11.5, 14.4, 17.4, 11, 1.4, 1], [17.4, 11, 21.6, 7.6, 1, 0.7], [17.4, 11, 22, 12.4, 0.8, 0.6]];
    const 线 = 枝.map((a) => 粗线(...a)), 在: 里 = (x, y) => 线.some((f) => f(x, y));
    形(p, 在, (x, y) => (!在(x - 1, y) || !在(x, y - 1) ? 红[(x * 3 + y) % 5 ? 2 : 3] : !在(x + 1, y) ? 红[0] : 红[1]));
    形(p, (x, y) => y >= 17 && y <= 22 && Math.abs(x - 11.5) <= (y === 17 ? 7.5 : 6.6 - (y - 18) * 0.7), (x, y) => (y === 17 ? 瓷[2] : y === 19 || (y === 20 && x % 3 === 0) ? 蓝 : 瓷[x < 9 ? 2 : x < 15 ? 1 : 0]));
  },
  墙上大地图(p) { // 挂着的一整幅：两个半球并排，上下黑木轴
    const 纸 = ramp('#b99a62', '#dcc48c', '#f2e2b4'), 海 = ramp('#5d9aa8', '#86bfc4', '#aedad6'), 地 = [hex('#7f9c48'), hex('#d9a83e'), hex('#c9694c')], 轴 = ramp('#1d120c', '#4a2c18', '#8a5a34');
    for (const [x, y] of [[11, 0], [12, 0], [9, 1], [10, 1], [13, 1], [14, 1]]) p.put(x, y, hex('#b3301c'));
    for (let y = 3; y < 21; y++) for (let x = 2; x < 22; x++) p.put(x, y, pick(纸, 0.85 - (y - 3) * 0.02 - (x === 2 || x === 21 ? 0.35 : 0), x, y, 0.3));
    for (const y of [2, 21]) for (let x = 0; x < 24; x++) { p.put(x, y, x === 0 || x === 23 ? hex('#e0b04a') : 轴[2]); p.put(x, y + 1, x === 0 || x === 23 ? hex('#a87420') : 轴[1]); }
    for (const cx of [6.9, 16.1]) 形(p, 椭(cx, 11.6, 4.6, 5), (x, y) => (Math.hypot((x - cx) / 4.6, (y - 11.6) / 5) > 0.84 ? hex('#8a5a34') : pick(海, 0.8 - (x - cx + y - 11.6) * 0.06, x, y, 0.2)), null);
    字画(p, 4, 8, ['.gg...', 'gggg..', '.gg...', '..y...', '..yy..', '..yy..', '..y...'], { g: 地[0], y: 地[1] }); 字画(p, 13, 8, ['.rgggg', 'rrgggg', '.yygg.', 'yyy.g.', '.yy...', '.yy.r.', '..y...'], { g: 地[0], y: 地[1], r: 地[2] });
    for (let x = 7; x < 17; x++) p.put(x, 4, x % 2 ? hex('#7a5030') : 纸[1]); for (const [x, y] of [[4, 18], [5, 18], [11, 18], [12, 18], [11, 17], [12, 19], [18, 18], [19, 18]]) p.put(x, y, hex('#b3301c'));
  },
  宫样地毯(p) { // 整幅摊开：深蓝地子，当中一朵象牙白的团花，两头垂着穗
    const 红 = ramp('#6a1418', '#a02824', '#cf4a38'), 蓝 = ramp('#101f4a', '#1d3672', '#2f56a4'), 金 = hex('#eec45e'), 白 = hex('#faf0d2'), 青 = hex('#5fb0a4');
    for (let x = 3; x < 21; x++) for (const y of [0, 1, 22, 23]) if (x % 2 || y === 1 || y === 22) p.put(x, y, x % 2 ? hex('#f3e6c4') : hex('#cbb68a'));
    for (let y = 2; y < 22; y++) for (let x = 3; x < 21; x++) {
      const 边 = Math.min(x - 3, 20 - x, y - 2, 21 - y), d = Math.abs(x - 11.5) / 5 + Math.abs(y - 11.5) / 7, 角 = (Math.min(x - 6, 17 - x) + Math.min(y - 5, 18 - y)) <= 2;
      p.put(x, y, 边 === 0 ? 红[0] : 边 === 1 ? ((x + y) % 3 ? 红[2] : 金) : 边 === 2 ? 金 : d < 0.26 ? 红[2] : d < 0.42 ? 金 : d < 0.72 ? 白 : d < 0.92 ? 红[1] : 角 ? 青 : pick(蓝, 0.6, x, y, 0.4));
    }
    for (const [x, y] of [[11, 9], [12, 9], [11, 14], [12, 14], [9, 11], [9, 12], [14, 11], [14, 12]]) p.put(x, y, 蓝[2]);
    for (const [x, y] of [[8, 6], [15, 6], [8, 17], [15, 17]]) p.put(x, y, 金);
  },
  龙涎香(p) { // 灰白的一大块，断面一圈圈，搁在一角蓝帆布上，冒着香气
    const 灰 = ramp('#4e4a48', '#807a74', '#b0a99f', '#d8d1c4', '#f4efe4'), 布 = ramp('#1f3a56', '#34597c', '#5681a6'), 气 = hex('#f0dcb0');
    形(p, 多边([0.6, 20], [5, 15.6], [19, 15], [23.4, 19], [17, 22.9], [6, 22.9]), (x, y) => pick(布, 0.8 - (x - 2) * 0.02 - ((x + y) % 6 === 0 ? 0.35 : 0), x, y, 0.3));
    形(p, 多边([3.4, 17], [2.8, 12], [6, 8], [11, 6.4], [16.6, 7.2], [20.6, 11], [21, 16], [17, 19.6], [8, 20]), (x, y) => { const d = Math.hypot(x - 9.4, (y - 13) * 1.15); return x > 14 ? pick(灰, 0.42 - (x - 14) * 0.03 - (y - 8) * 0.015 + ((x * 5 + y * 3) % 7 === 0 ? 0.2 : 0), x, y, 0.4) : pick(灰, 0.86 - (Math.floor(d * 0.95) % 2) * 0.24 - (y > 17 ? 0.2 : 0), x, y, 0.35); });
    for (const [x, y] of [[7, 11], [11, 15], [6, 15], [12, 10], [17, 12]]) { p.put(x, y, hex('#2c2522')); p.put(x + 1, y, hex('#5a4a40')); }
    for (const [x0, k] of [[7, 0], [12, 1.6], [17, 3]]) for (let y = 0; y < 6 - (x0 === 12 ? 1 : 0); y++) p.put(Math.round(x0 + Math.sin(y * 1.1 + k) * 1.2), y, 气);
  },
  // ── 兵器：柄在左上、尖在右下，跟旧腰剑一个方向，挂上架子转一转就竖起来 ──
  腰刀(p) { // 宽背单刃，刀头往上挑一点；柄尾一个铁环，拴着红布条
    const 钢 = ramp('#4c5660', '#838f99', '#bcc7ce', '#f0f5f7'), 柄 = ramp('#2a1a10', '#5c3a22', '#8a5c36'), 铜 = ramp('#6e4e1c', '#b98a38', '#ecca78'), 红 = ramp('#6e1a16', '#a83026', '#d65a44');
    形(p, 弧([8, 8], [15.4, 14], [21.6, 19.4], (t) => 1.5 + 1.1 * Math.sin(Math.min(1, t * 1.15) * 2.6) * (t > 0.86 ? (1 - t) * 6 : 1)), (x, y) => 钢[x - y > 1 ? 3 : x - y > -1 ? 2 : (x + y) % 5 ? 1 : 0]);
    形(p, 粗线(3.4, 3.4, 7.4, 7.4, 1.4), (x, y) => 柄[(x + y) % 3 === 0 ? 0 : x >= y ? 2 : 1]); 形(p, 粗线(5.2, 10.4, 10.4, 5.2, 1), (x, y) => 铜[x > y ? 2 : 1]);
    形(p, (x, y) => { const d = Math.hypot(x - 2.4, y - 2.4); return d <= 2.2 && d > 0.9; }, () => 铜[1], null); for (const [x, y] of [[1, 5], [1, 6], [2, 7], [1, 8], [2, 9], [2, 10], [0, 7], [3, 9]]) p.put(x, y, 红[y % 3]);
  },
  水手短弯刀(p) { // 短、宽、弯，一只铁蚌壳似的大护手
    const 钢 = ramp('#454e58', '#7b8791', '#b0bcc4', '#e8eef1'), 铁 = ramp('#1e2328', '#3c454d', '#687480', '#9aa6b0'), 柄 = ramp('#2c1c12', '#5e4028');
    形(p, 弧([9, 9], [17.4, 11.6], [19.6, 20.4], (t) => 2.1 + 0.9 * Math.sin(t * 2.7) - (t > 0.82 ? (t - 0.82) * 12 : 0)), (x, y) => 钢[x - y > 3 ? 3 : x - y > 0 ? 2 : (x * 3 + y) % 7 ? 1 : 0]);
    形(p, 粗线(3, 3, 8, 8, 1.4), (x, y) => 柄[(x + y) % 3 ? 1 : 0]);
    形(p, 弧([2.6, 3.4], [1.4, 11.4], [6, 12.4], () => 0.75), () => 铁[2]); 形(p, (x, y) => ((x + y - 17.4) / 3.2) ** 2 + ((x - y) / 8.4) ** 2 <= 1, (x, y) => pick(铁, 0.8 - (x + y - 15) * 0.1 + (x - y) * 0.03, x, y, 0.3));
  },
  萨摩刀(p) { // 黑漆鞘，浅浅一道弯，白绳缠柄
    const 漆 = ramp('#0c0b10', '#1f1d28', '#3c3a4c', '#77758e'), 绳 = ramp('#8f866f', '#cfc6ac', '#f4eed8'), 金 = ramp('#7a5a20', '#c69a40', '#f0d484'), 绦 = ramp('#1f3e5c', '#3d6c94');
    形(p, 弧([8.6, 7.6], [16.6, 12.4], [22, 21.4], () => 1.45), (x, y) => 漆[x - y > 2 ? 3 : x - y > 0 ? 2 : 1]);
    形(p, 弧([1.6, 2.4], [4.6, 4], [7.8, 7], () => 1.5), (x, y) => (x + y) % 3 === 0 ? 漆[1] : 绳[x >= y ? 2 : 1]); 形(p, 椭(8.2, 7.4, 2.2, 2.2), 圆光(金, 8.2, 7.4, 2.2, 2.2)); p.put(8, 7, 漆[0]); p.put(9, 8, 漆[0]);
    for (const [x, y] of [[13, 10], [14, 11], [12, 11], [13, 12], [12, 13], [11, 14], [11, 15], [12, 16], [13, 12]]) p.put(x, y, 绦[y % 2]); p.put(21, 21, 金[1]); p.put(22, 21, 金[2]); p.put(21, 22, 金[0]);
  },
  托莱多刺剑(p) { // 细得像一条线，柄上一只透雕的圆碗
    const 钢 = ramp('#5c6670', '#a4b0b9', '#e4ebee', '#ffffff'), 铜 = ramp('#5e4218', '#a87e34', '#dcb158', '#fae6a6');
    形(p, 粗线(8, 8, 22.6, 22.6, 0.95, 0.35), (x, y) => 钢[x > y ? 3 : x === y ? 2 : 1]);
    形(p, 粗线(2.8, 2.8, 6, 6, 0.9), (x, y) => ((x + y) % 2 ? 铜[1] : 铜[0])); 形(p, 粗线(2.6, 10.6, 10.6, 2.6, 0.6), (x, y) => 钢[x > y ? 2 : 1]);
    形(p, (x, y) => ((x - 7.4) / 4) ** 2 + ((y - 7.4) / 4) ** 2 <= 1 && x + y > 12.2, 圆光(铜, 7.4, 7.4, 4, 4, 0.7)); for (const [x, y] of [[8, 9], [9, 7], [7, 10], [10, 9]]) p.put(x, y, 铜[0]);
    形(p, 椭(2, 2, 1.5, 1.5), 圆光(铜, 2, 2, 1.5, 1.5, 0.8)); 形(p, 弧([2.8, 1.6], [9, 0.4], [11, 5.4], () => 0.55), () => 铜[2], null);
  },
  大马士革弯刀(p) { // 弯得厉害，刀面上一道道水纹，金十字护手
    const 钢 = ramp('#3e444e', '#6a727c', '#a3abb2', '#dadfe2'), 金 = ramp('#7e5a18', '#c8983a', '#f4d480'), 角 = ramp('#1a1614', '#3a312a', '#6a5c4e');
    形(p, 弧([7.6, 7.2], [18.8, 7.6], [21.4, 21], (t) => 1.6 + 0.55 * Math.sin(t * 3) - (t > 0.8 ? (t - 0.8) * 7 : 0)), (x, y) => (Math.sin(x * 1.7 + Math.sin(y * 1.3) * 1.6) > 0.35 ? 钢[1] : x - y > 5 ? 钢[3] : 钢[2]));
    形(p, 弧([1.4, 5.4], [3.4, 3], [6.6, 6.4], () => 1.45), (x, y) => 角[x >= y ? 2 : 1]); 形(p, 粗线(4.4, 9.6, 9.8, 4.2, 0.85), (x, y) => 金[x > y ? 2 : 1]); 形(p, 椭(7, 7, 1.5, 1.5), () => 金[2], null); p.put(1, 6, 金[2]); p.put(2, 6, 金[1]);
  },
  里波尔手铳(p) { // 短铳，机子露在外头，柄尾一只黄铜圆球
    const 木 = ramp('#3e200f', '#6e4020', '#9c6434', '#c48c54'), 钢 = ramp('#38404a', '#6e7a86', '#aab6bf', '#eef3f5'), 铜 = ramp('#7a5818', '#c4963a', '#f2d482');
    形(p, 弧([4.6, 6.6], [8.6, 7.2], [12, 11.6], (t) => 1.8 - t * 0.2), (x, y) => 木[x - y > 0 ? 3 : (x + y) % 5 ? 2 : 1]); 形(p, 粗线(11, 11.6, 18, 18.4, 1.5, 1.2), (x, y) => 木[x > y ? 2 : 1]);
    形(p, 粗线(11.4, 10.4, 21.4, 20.2, 1.15), (x, y) => 钢[x - y > 1 ? 3 : x - y > 0 ? 2 : 1]); 形(p, 椭(3.6, 6, 2.6, 2.6), 圆光(铜, 3.6, 6, 2.6, 2.6, 0.75));
    字画(p, 11, 5, ['.kk..', 'kwwk.', 'kswkk', '.ksswk', '..kkk.'], { k: INK, w: 钢[3], s: 钢[1] }); for (const [x, y] of [[8, 11], [7, 12], [8, 13], [9, 13], [10, 13]]) p.put(x, y, 铜[1]); for (const [x, y] of [[15, 16], [16, 17], [15, 14], [19, 20]]) p.put(x, y, 铜[2]);
  },
  堺短筒(p) { // 又短又粗的铁筒，朱漆托，一截火绳头上红红的
    const 铁 = ramp('#14161a', '#30363e', '#5a646e', '#96a2ac'), 朱 = ramp('#4c1410', '#8a2a1e', '#bc4a34', '#de7a58'), 绳 = ramp('#7c6a48', '#c2ae82'), 金 = hex('#e2b650');
    形(p, 弧([3, 5.4], [6.4, 5.6], [11, 11], (t) => 1.7 + t * 0.7), (x, y) => 朱[x - y > 0 ? 3 : (x + y) % 6 ? 2 : 1]); 形(p, 粗线(10.4, 12.4, 17.6, 19.4, 1.7), (x, y) => 朱[x > y ? 2 : 1]);
    形(p, 粗线(10.6, 10, 20, 19.4, 2.2, 2.4), (x, y) => 铁[x - y > 2 ? 3 : x - y > 0 ? 2 : 1]); 形(p, 椭(20.4, 19.8, 1.7, 1.7), (x, y) => (Math.hypot(x - 20.6, y - 20) < 1.1 ? 铁[0] : 铁[3])); p.put(14, 12, 金); p.put(15, 13, 金); p.put(13, 13, 金);
    形(p, 弧([12, 8], [18, 1], [20.6, 6.4], () => 0.7), (x) => 绳[x % 2]); 形(p, 椭(20.6, 7.2, 1, 1), () => hex('#ff8a3c'), null); p.put(20, 8, hex('#ffd27a')); for (const [x, y] of [[21, 4], [22, 2], [21, 1]]) p.put(x, y, hex('#b9b4ac'));
  },
  // ── 护具 ──
  鹿皮褂(p) { // 没袖子的褂子，花鹿皮，下摆一排穗子
    const 皮 = ramp('#6e3f1c', '#9c602c', '#c58748', '#e0ad70'), 里 = ramp('#3c2010', '#5c3418');
    形(p, 多边([4, 3], [8.6, 1.4], [11.5, 5], [14.4, 1.4], [19, 3], [18, 9], [19.6, 18.6], [3.4, 18.6], [5, 9]), (x, y) => pick(皮, 0.76 - (x - 4) * 0.028 - (y > 15 ? 0.12 : 0), x, y, 0.35));
    形(p, 多边([9, 1.6], [14, 1.6], [11.5, 6]), () => 里[1]); for (let y = 6; y < 19; y++) p.put(11, y, y % 3 === 0 ? hex('#f0dcb0') : 里[0]);
    for (const [x, y] of [[6, 5], [8, 8], [6, 11], [9, 13], [14, 6], [17, 5], [15, 9], [17, 12], [14, 14], [7, 15], [17, 16]]) { p.put(x, y, hex('#fff3d6')); p.put(x + 1, y, hex('#ecd0a0')); }
    for (let x = 4; x < 20; x++) for (let y = 19; y < 21 + (x % 2) * 2; y++) if (x % 3) p.put(x, y, 皮[y > 20 ? 1 : 2]);
  },
  藤牌(p) { // 圆的，一圈圈编出来，当中鼓起一块，画着虎脸
    const 藤 = ramp('#5a3a18', '#8a6028', '#b98a42', '#dcb46a', '#f2d898'), 红 = hex('#b23a26');
    形(p, 椭(11.5, 11.5, 10.8, 10.8), (x, y) => { const d = Math.hypot(x - 11.5, y - 11.5), a = Math.atan2(y - 11.5, x - 11.5); return pick(藤, 0.74 - (x + y - 23) * 0.018 - (Math.floor(d) % 2 ? 0.2 : 0) - (Math.floor(a * d * 0.55 + Math.floor(d)) % 2 ? 0.08 : 0), x, y, 0.2); });
    形(p, 椭(11.5, 11.5, 4.4, 4.4), 圆光(藤, 11.5, 11.5, 4.4, 4.4, 0.85), 藤[0]); for (const [x, y] of [[9, 10], [10, 10], [13, 10], [14, 10], [11, 8], [12, 8], [11, 7], [12, 7]]) p.put(x, y, INK); for (const [x, y] of [[9, 13], [10, 14], [11, 14], [12, 14], [13, 14], [14, 13]]) p.put(x, y, 红);
  },
  牛皮大衣(p) { // 厚牛皮，长到膝盖，两个补过的洞
    const 皮 = ramp('#6a4a20', '#9a7238', '#c89c58', '#e6c484', '#f6e0ac'), 线 = hex('#4a3216');
    形(p, 粗线(5, 5, 2.4, 14.6, 2.1, 1.9), (x, y) => 皮[(x + y) % 6 ? 1 : 0]); 形(p, 粗线(18, 5, 20.8, 14.6, 2.1, 1.9), (x, y) => 皮[(x + y) % 6 ? 1 : 0]);
    形(p, 多边([5.4, 2.4], [9, 0.8], [14, 0.8], [17.6, 2.4], [16.6, 11], [20.4, 22.8], [2.6, 22.8], [6.4, 11]), (x, y) => pick(皮, 0.82 - (x - 4) * 0.03 - (y === 11 ? 0.3 : 0) - (y > 11 && Math.abs(x - 11.5) > 4 && x % 4 === 0 ? 0.2 : 0), x, y, 0.3));
    for (let y = 2; y < 23; y++) p.put(11, y, y > 11 ? 线 : y % 2 ? 皮[0] : hex('#e0b04a')); for (const [x, y] of [[14, 7], [15, 7], [14, 8], [15, 8], [8, 16], [9, 16], [8, 17], [9, 17]]) p.put(x, y, 皮[0]); for (const [x, y] of [[13, 7], [16, 8], [7, 16], [10, 17]]) p.put(x, y, 线); 形(p, 多边([8.4, 0.6], [14.6, 0.6], [11.5, 4]), () => hex('#3e2a14'), null);
  },
  锁子甲(p) { // 一件铁环编的短袖衫，下摆垂着
    const 铁 = ramp('#252a30', '#4a535c', '#808c96', '#b8c3cb', '#eaf0f3');
    形(p, 多边([8, 1.6], [15, 1.6], [22.4, 6], [20.4, 11.6], [17.4, 10], [18, 21], [5, 21], [5.6, 10], [2.6, 11.6], [0.6, 6]), (x, y) => { const 环 = (x + (y % 4 < 2 ? 0 : 1)) % 2 === 0; return pick(铁, (环 ? 0.74 : 0.3) - (x - 11.5) * 0.02 + (y < 6 ? 0.08 : 0), x, y, 0.15); });
    for (let x = 5; x < 19; x++) if (x % 3 !== 1) p.put(x, 21, 铁[x % 3 ? 2 : 1]); 形(p, 多边([8.6, 1.2], [14.4, 1.2], [11.5, 5]), () => hex('#181c20'), null); for (const [x, y] of [[9, 3], [10, 4], [11, 5], [12, 5], [13, 4], [14, 3]]) p.put(x, y, hex('#d2a648'));
  },
  胸甲(p) { // 一块鼓起来的铁，胸口一个凹坑，两根皮带
    const 钢 = ramp('#2c333b', '#56616b', '#8e9aa4', '#c6d0d7', '#f6fafb'), 皮 = ramp('#3c2212', '#6e4424'), 铜 = hex('#deb050');
    形(p, 粗线(5.6, 5, 8, 0.8, 1.2), () => 皮[1]); 形(p, 粗线(17.4, 5, 15, 0.8, 1.2), () => 皮[1]);
    形(p, 多边([5, 4], [8.4, 5.6], [14.6, 5.6], [18, 4], [20.6, 9.4], [19.4, 16], [21.4, 21.6], [16, 22.8], [7, 22.8], [1.6, 21.6], [3.6, 16], [2.4, 9.4]), (x, y) => pick(钢, 0.86 - Math.abs(x - 9) * 0.07 - (y > 16 ? 0.22 : 0) + (x === 11 ? 0.16 : 0), x, y, 0.3));
    for (let x = 4; x < 20; x++) p.put(x, 16, 钢[0]); for (const [x, y] of [[14, 9], [15, 9], [14, 10]]) p.put(x, y, 钢[0]); for (const [x, y] of [[15, 10], [16, 10], [15, 11], [16, 9]]) p.put(x, y, 钢[4]); for (const [x, y] of [[5, 6], [17, 6], [4, 20], [18, 20], [11, 20]]) p.put(x, y, 铜);
  },
  // ── 传奇 ──
  锯齿银币(p) { // 一枚合起来的大银币，当中一道锯齿缝
    const 银 = ramp('#4a5058', '#838c94', '#b9c1c7', '#e4e9ec', '#ffffff'), 暗 = hex('#5c646c');
    形(p, 椭(11.5, 11.5, 10.4, 10.4), 圆光(银, 11.5, 11.5, 10.4, 10.4, 0.66)); 形(p, (x, y) => { const d = Math.hypot(x - 11.5, y - 11.5); return d > 8 && d < 9; }, (x, y) => 银[(x + y) % 2 ? 1 : 2], null);
    for (const [x, y, w, h] of [[5, 5, 5, 5], [14, 5, 4, 5], [5, 14, 5, 4], [14, 14, 4, 4]]) for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) if (Math.hypot(x + a - 11.5, y + b - 11.5) < 7.6 && (a === 0 || b === 0 || a === w - 1 || b === h - 1 || (a + b) % 3 === 0)) p.put(x + a, y + b, 暗);
    for (let y = 1; y < 23; y++) { const x = 11 + [0, 1, 2, 1, 0, -1][y % 6]; p.put(x, y, hex('#23282e')); p.put(x + 1, y, 银[4]); }
  },
  浪平(p) { // 一把长刀，刃上一道水波，柄上裹白布
    const 钢 = ramp('#3e5564', '#7f9cac', '#bfd4de', '#f4fbfd'), 布 = ramp('#a89e86', '#d8d0ba', '#f8f4e6'), 金 = ramp('#6a4e1c', '#b98e3a', '#ecd080');
    形(p, 弧([7.6, 7], [16.4, 11.8], [22.2, 21.8], (t) => 1.75 - (t > 0.86 ? (t - 0.86) * 9 : 0)), (x, y) => { const d = x - y - 1.6 * Math.sin((x + y) * 0.24); return d > 3 + Math.sin((x + y) * 0.9) * 0.9 ? 钢[1] : d > 1 ? 钢[2] : 钢[3]; });
    形(p, 弧([1.2, 2], [4, 3.4], [7, 6.4], () => 1.5), (x, y) => 布[(x + y) % 4 === 0 ? 0 : x >= y ? 2 : 1]); 形(p, 粗线(5.4, 9, 9, 5.4, 0.9), (x, y) => 金[x > y ? 2 : 1]);
    for (const [x, y] of [[3, 15], [4, 14], [5, 14], [6, 15], [7, 16], [8, 16], [9, 15], [2, 19], [3, 18], [4, 18], [5, 19], [6, 20], [7, 20], [8, 19], [9, 19], [10, 20], [11, 21], [12, 21]]) p.put(x, y, hex(y < 17 ? '#8fbccb' : '#5f97ab'));
  },
  塔明沙里(p) { // 弯弯曲曲的短剑，柄像一只低头的鸟
    const 铁 = ramp('#23262e', '#4c5260', '#868e9c', '#c8ced6'), 金 = ramp('#6e4a12', '#c08e2c', '#f0cc62', '#fff0b4'), 木 = ramp('#3a1a0c', '#743a1c', '#a8622e');
    形(p, (x, y) => { const t = (x + y - 17) / 28.5, w = (x - y) - Math.sin(t * 17) * 1.7; return t > 0 && t < 1 && Math.abs(w) < 3 * (1 - t) ** 0.4 + 0.5; }, (x, y) => (Math.sin(x * 2.1 - y * 1.4) > 0.3 ? 铁[1] : x > y ? 铁[3] : 铁[2]));
    形(p, 多边([3.2, 11.6], [6.4, 9.8], [9.8, 6.4], [13.6, 2.4], [12, 7.8], [8.4, 11.6]), (x, y) => 金[x > y ? 3 : (x + y) % 3 ? 2 : 1]);
    形(p, 弧([7, 7.4], [2.6, 5.6], [4.8, 1.6], (t) => 1.9 - t * 0.5), (x, y) => 木[x + y > 9 ? 1 : 2]); 形(p, 椭(7, 7.2, 1.4, 1.4), () => 金[2], null); p.put(6, 1, 金[2]); p.put(7, 2, 金[1]);
  },
  寒鸦(p) { // 长管短铳，柄上嵌着一只银寒鸦
    const 木 = ramp('#1e1210', '#3c2620', '#5e3e32', '#8a6250'), 钢 = ramp('#262c34', '#525e6a', '#8c9aa6', '#d4dee4'), 银 = ramp('#8a949c', '#ccd4da', '#ffffff');
    形(p, 弧([5, 8], [8.4, 7.6], [12.4, 12], (t) => 3.6 - t * 1.9), (x, y) => 木[x - y > 1 ? 3 : (x + y) % 6 ? 2 : 1]); 形(p, 粗线(11.4, 12, 18.6, 19, 1.5, 1.2), (x, y) => 木[x > y ? 2 : 1]);
    形(p, 粗线(12, 10.8, 22, 20.8, 1.15), (x, y) => 钢[x - y > 1 ? 3 : x - y > 0 ? 2 : 1]); 字画(p, 12, 5, ['.kk..', 'kwwk.', 'kswkk', '.ksswk', '..kkk.'], { k: INK, w: 钢[3], s: 钢[1] });
    字画(p, 2, 6, ['..ww..', 'wwkww.', '..wwww', '..swww', '...ssw', '...w.s'], { w: 银[2], s: 银[0], k: INK }); for (const [x, y] of [[9, 13], [8, 14], [9, 15], [10, 15], [11, 15]]) p.put(x, y, 钢[2]);
  },
  星盘(p) { // 黄铜圆盘，四格透空，当中一根活动的尺
    const 铜 = ramp('#4c3310', '#8c6420', '#c6963a', '#ecc868', '#fff0b8');
    形(p, (x, y) => { const d = Math.hypot(x - 11.5, y - 3); return d <= 2.5 && d > 1.1; }, () => 铜[2], null);
    形(p, (x, y) => { const dx = x - 11.5, dy = y - 13.6, d = Math.hypot(dx, dy); return d <= 9.2 && (d > 6.6 || d < 2 || Math.abs(dx) < 1.2 || Math.abs(dy) < 1.2); }, (x, y) => { const d = Math.hypot(x - 11.5, y - 13.6), a = Math.atan2(y - 13.6, x - 11.5); return d > 7.6 && Math.floor(a * 9) % 2 ? 铜[1] : pick(铜, 0.72 - ((x - 11.5) + (y - 13.6)) * 0.03, x, y, 0.2); });
    形(p, 粗线(5.4, 19.4, 17.6, 7.8, 0.8), (x, y) => 铜[(x + y) % 2 ? 4 : 3]); 形(p, 椭(11.5, 13.6, 1.2, 1.2), () => 铜[4]);
  },
  偏针秘记(p) { // 两半张纸拼成一张，接缝弯弯曲曲，上头一只罗盘
    const 纸 = ramp('#9a8152', '#c6ab74', '#e4cd98', '#f6e8c2'), 旧 = ramp('#7e643a', '#ab8d58', '#cdb27c', '#e2cd9c'), 墨 = hex('#3a2a1e'), 朱 = hex('#b3301c');
    形(p, 多边([1.6, 3], [22, 1.6], [22.6, 21], [2.4, 22.6]), (x, y) => { const 缝 = 11.4 + Math.sin(y * 1.1) * 1.3; return pick(x < 缝 ? 旧 : 纸, 0.78 - (Math.abs(x - 缝) < 1 ? 0.55 : 0) - (y > 19 ? 0.14 : 0), x, y, 0.3); });
    for (const y of [5, 7, 9, 16, 18]) for (let x = 4; x < 9; x++) if ((x * 3 + y) % 5) p.put(x, y, 墨); for (const y of [5, 17, 19]) for (let x = 14; x < 20; x++) if ((x * 5 + y) % 4) p.put(x, y, 墨);
    形(p, (x, y) => { const d = Math.hypot(x - 16, y - 11); return d <= 4.4 && d > 3.4; }, () => 墨, null); for (let i = -3; i <= 3; i++) p.put(16 + Math.round(i * 0.5), 11 - i, i > 0 ? 朱 : 墨); for (const [x, y] of [[5, 12], [6, 13], [7, 12], [5, 14], [7, 14], [6, 12]]) p.put(x, y, 朱);
  },
  石子海图(p) { // 沙上摆开的小石子，手指划出的浪纹
    const 沙 = ramp('#b08f58', '#d0b078', '#e8cf9c', '#f6e6c0'), 黑 = ramp('#1e2226', '#3e464c', '#6e7a80'), 白 = ramp('#8e9698', '#cfd4d2', '#ffffff'), 红 = ramp('#5e2a1c', '#9a4a30', '#cc7a54');
    形(p, 椭(11.5, 12.5, 11, 9.4), (x, y) => { const w = Math.sin(Math.hypot(x - 3, y - 20) * 1.35); return pick(沙, 0.7 - (y - 12) * 0.02 + (w > 0.55 ? -0.32 : 0), x, y, 0.3); });
    for (const [cx, cy, r, 色] of [[6, 8, 2, 黑], [12, 6, 1.6, 白], [18, 9, 2, 红], [9, 13, 1.6, 白], [15, 14, 2.3, 黑], [6, 17, 1.7, 红], [11.5, 18.6, 1.8, 黑], [19, 16, 1.5, 白]] as const) 形(p, 椭(cx, cy, r, r * 0.86), 圆光(色, cx, cy, r, r, 0.75), 沙[0]);
  },
  羽毛斗篷(p) { // 红羽毛的底，一弯一弯的黄
    const 红 = ramp('#4e0c0c', '#8e1c16', '#c8341e', '#ee6238'), 黄 = ramp('#8a5a10', '#d49a20', '#f6cc48', '#fff0a0');
    形(p, 多边([7.4, 2.4], [15.6, 2.4], [19, 8], [23, 21], [17.6, 22.8], [5.4, 22.8], [0, 21], [4, 8]), (x, y) => { const u = x - 11.5, 边 = Math.abs(u) * 0.62; const 带 = (y + 边) % 10 < 4 && y > 5; return pick(带 ? 黄 : 红, 0.72 - u * 0.02 - ((x * 2 + y) % 3 === 0 ? 0.22 : 0), x, y, 0.3); });
    形(p, 粗线(7, 3, 16, 3, 1.3), (x) => 黄[x % 2 ? 2 : 1]); for (let y = 5; y < 23; y++) p.put(11, y, 红[0]); 形(p, 弧([7.6, 4], [11.5, 8], [15.4, 4], () => 0.5), () => hex('#f0dcb0'), null);
  },
  济州老珠(p) { // 一颗大珠，托在鲍鱼壳里
    const 壳 = ramp('#2c3a3c', '#4e6a68', '#88a89c', '#c4d8c4', '#f2f4e2'), 珠 = ramp('#8c8a9c', '#c4c0cc', '#e8e2e4', '#fbf6f0', '#ffffff');
    形(p, 椭(11.5, 15.4, 11, 7.4), (x, y) => { const d = Math.hypot((x - 11.5) / 11, (y - 15.4) / 7.4); return d > 0.86 ? 壳[(x + y) % 3 ? 1 : 0] : pick(壳, 0.7 + Math.sin(x * 0.9 + y * 0.7) * 0.28 - d * 0.2, x, y, 0.35); });
    for (const [x, y] of [[4, 19], [6, 20], [8, 21], [11, 21]]) p.put(x, y, INK); for (const [x, y] of [[5, 15], [17, 17], [7, 17], [19, 14]]) p.put(x, y, hex('#e4a8b4'));
    形(p, 椭(12, 10, 6.6, 6.6), 圆光(珠, 12, 10, 6.6, 6.6, 0.7)); for (const [x, y] of [[9, 6], [10, 6], [8, 7], [9, 7], [8, 8]]) p.put(x, y, 珠[4]); for (const [x, y] of [[15, 13], [14, 14], [16, 12]]) p.put(x, y, hex('#d8b4c4'));
  },
  手抄本(p) { // 皮封面，压着一朵金花，一条皮带绕着
    const 皮 = ramp('#3c140e', '#6e2a1a', '#9c4428', '#c86c42'), 纸 = ramp('#a08a5c', '#d8c494', '#f4e8c6'), 金 = ramp('#8a6218', '#d8a636', '#fae08c');
    形(p, 多边([4, 5], [20.4, 3], [21.6, 19.6], [5, 21.8]), (x, y) => 纸[(y + (x > 18 ? x : 0)) % 2 ? 2 : 1]); 形(p, 多边([2.4, 3.6], [18.6, 1.8], [19.8, 18.4], [3.4, 20.4]), (x, y) => pick(皮, 0.7 - (x - 3) * 0.018 - (x < 5 ? 0.25 : 0), x, y, 0.3));
    形(p, (x, y) => { const dx = x - 11.6, dy = y - 11, a = Math.atan2(dy, dx); return Math.hypot(dx, dy * 0.8) < 3.4 + Math.cos(a * 6) * 0.9; }, (x, y) => 金[(x + y) % 3 ? 1 : 2], null); 形(p, 椭(11.6, 11, 1.2, 1.4), () => 皮[1], null);
    for (const [x, y] of [[6, 5], [7, 5], [6, 6], [16, 4], [17, 4], [17, 5], [7, 18], [7, 17], [8, 18], [17, 16], [16, 17], [17, 17]]) p.put(x, y, 金[1]); 形(p, 粗线(15.2, 2.2, 16.2, 19, 0.55), () => 皮[0], null);
  },
  // ── 替人带的 ──
  更路针簿(p) { // 油布里半露的一本手写簿子，一行一行竖着写
    const 布 = ramp('#22342c', '#3e5a48', '#648268', '#90a888'), 纸 = ramp('#a88f60', '#d8c290', '#f4e6be'), 墨 = hex('#2c211a');
    形(p, 多边([1, 9], [7, 6.4], [17, 6.4], [23, 9.4], [21.6, 22.4], [2.4, 22.4]), (x, y) => pick(布, 0.62 - (x - 4) * 0.018 - ((x + y) % 7 === 0 ? 0.25 : 0), x, y, 0.3));
    形(p, 多边([5, 2], [18.6, 1.4], [19, 16.6], [5.4, 17.4]), (x, y) => pick(纸, 0.8 - (y > 14 ? 0.2 : 0) - (x < 7 ? 0.1 : 0), x, y, 0.3)); for (const x of [16, 13, 10]) for (let y = 4; y < 15; y++) if ((y * 5 + x) % 7 > 1) { p.put(x, y, 墨); if ((y + x) % 3 === 0) p.put(x + 1, y, 墨); }
    for (const y of [4, 8, 12]) p.put(6, y, hex('#a83026')); 形(p, 多边([1.6, 15], [12, 18.4], [22.2, 15], [21.6, 22.4], [2.4, 22.4]), (x, y) => pick(布, 0.8 - (y - 15) * 0.06, x, y, 0.3)); 形(p, 粗线(2.4, 19.4, 21.6, 19.4, 0.6), (x) => hex(x % 2 ? '#c8a468' : '#8a6a38'), null);
  },
  活咖啡苗(p) { // 木桶里三株油亮的绿苗
    const 木 = ramp('#3e2612', '#6e4826', '#9c703e', '#c49a60'), 叶 = ramp('#12301a', '#245a2c', '#3e8a3e', '#78bc58'), 土 = ramp('#2a1a10', '#4a3020'), 铁 = hex('#59626a');
    for (const [x0, 顶] of [[6, 5], [12, 1], [18, 6]]) { 形(p, 粗线(x0, 顶 + 1, x0, 14, 0.5), () => hex('#5a6a2c'), null); for (const [k, 边] of [[2, 1], [2, -1], [6, 1], [6, -1], [10, 1], [10, -1]]) if (顶 + k < 13) 形(p, 弧([x0, 顶 + k], [x0 + 边 * 2.6, 顶 + k - 2.4], [x0 + 边 * 4.2, 顶 + k + 0.6], (t) => 1.1 * Math.sin(t * 3) + 0.3), (x, y) => 叶[(x + y) % 4 === 0 ? 3 : 边 > 0 ? 1 : 2], 叶[0]); }
    形(p, 多边([3, 13], [21, 13], [19.4, 22.8], [4.6, 22.8]), (x, y) => (y === 16 || y === 20 ? 铁 : x % 4 === 0 ? 木[0] : pick(木, 0.72 - (x - 4) * 0.026, x, y, 0.3))); 形(p, 粗线(4, 13, 20, 13, 0.8), (x) => 土[x % 3 ? 0 : 1], null);
  },
  旧船尾木板(p) { // 一块带钉眼的弯木板，半边新刷了白漆，底下金字还在
    const 木 = ramp('#2e1c10', '#5c3c20', '#8a6034', '#b48a54'), 漆 = ramp('#b4b2a4', '#dcdacc', '#f8f6ec'), 金 = ramp('#8a621a', '#d6a438', '#f8dc80');
    形(p, 多边([0.8, 8], [8, 5.6], [22.8, 5], [22, 10], [23, 17], [9, 18.4], [1.6, 19.6], [2.6, 14]), (x, y) => (x + Math.sin(y * 1.2) * 1.6 > 13.4 ? pick(漆, 0.8 - (y - 5) * 0.03, x, y, 0.25) : pick(木, 0.7 - (y % 4 === 0 ? 0.35 : 0) - ((x * 3 + y * 7) % 11 === 0 ? 0.2 : 0), x, y, 0.3)));
    for (const [x, y] of [[4, 10], [5, 9], [6, 10], [3, 12], [4, 12], [5, 12], [6, 12], [7, 12], [5, 11], [5, 13], [5, 14], [3, 15], [4, 15], [6, 15], [7, 15], [9, 9], [10, 9], [11, 9], [9, 11], [10, 11], [11, 11], [10, 10], [10, 12], [10, 13], [9, 14], [11, 14], [10, 15]]) p.put(x, y, 金[(x + y) % 3 ? 1 : 2]);
    for (const [x, y] of [[15, 10], [16, 11], [17, 10], [16, 13]]) p.put(x, y, 漆[0]); for (const [x, y] of [[2, 9], [21, 7], [21, 15], [3, 18]]) p.put(x, y, INK);
  },
  剪边银币(p) { // 一口开着的箱子，满满的薄银币，边上缺一块少一块
    const 木 = ramp('#2e1e14', '#573a24', '#80593a', '#a87e54'), 银 = ramp('#565e66', '#8e979e', '#c2cacf', '#f2f5f6'), 铁 = hex('#3a4048');
    形(p, 多边([2, 3], [20.4, 1], [22, 7.6], [2.6, 9.4]), (x, y) => pick(木, 0.4 - (y - 3) * 0.04, x, y, 0.3)); for (const [cx, cy] of [[5, 10], [18.4, 9.6], [9, 8], [14, 7.6], [11.6, 10.4], [16, 11], [7, 11.6]]) 形(p, (x, y) => { const a = Math.atan2(y - cy, x - cx); return Math.hypot(x - cx, (y - cy) * 1.25) < 3 - (Math.sin(a * 3 + cx) > 0.55 ? 0.9 : 0); }, 圆光(银, cx, cy, 3, 2.6, 0.72));
    形(p, 多边([1, 12], [23, 12], [22, 22.8], [2, 22.8]), (x, y) => (x === 6 || x === 17 ? 铁 : pick(木, 0.68 - (y - 12) * 0.03 - (y % 4 === 0 ? 0.25 : 0), x, y, 0.3))); 形(p, 多边([10, 12], [14, 12], [14, 16.4], [10, 16.4]), () => 铁); p.put(12, 14, hex('#d8b048')); 形(p, (x, y) => Math.hypot(x - 20.6, (y - 21) * 1.2) < 2.4 && x + y < 43, 圆光(银, 20.6, 21, 2.4, 2, 0.75));
  },
  锡筒画稿(p) { // 一只锡筒，封口的红蜡，露出半卷画着贝壳的纸
    const 锡 = ramp('#3e464e', '#6e7a84', '#a2aeb6', '#d6dee2', '#ffffff'), 纸 = ramp('#b09868', '#e0cc9c', '#fbf0d0'), 朱 = ramp('#6a1812', '#a82c20', '#d85a44');
    形(p, 多边([12, 1.6], [22.6, 5], [20, 13.6], [9.6, 10]), (x, y) => pick(纸, 0.85 - (x - 10) * 0.02, x, y, 0.25)); 形(p, 椭(16.4, 7.4, 2.8, 2.3), (x, y) => hex(['#d8785a', '#f0b08a', '#b8523c'][(Math.floor(Math.hypot(x - 14.6, y - 8.6) * 1.2)) % 3]), hex('#6e4a30')); p.put(14, 9, hex('#8a4a38')); p.put(13, 9, hex('#6e4a30'));
    形(p, 粗线(5, 19, 14.6, 9.4, 3.5), (x, y) => { const d = (x + y - 24) / 1.41; return 锡[d > 1.8 ? 0 : d > 0.4 ? 1 : d > -0.8 ? 2 : d > -2 ? 4 : 3]; }); for (const k of [0, 6]) 形(p, 粗线(4 + k, 14.6 - k, 9.4 + k, 20 - k, 0.55), () => 锡[1], null); 形(p, 椭(4.2, 19.8, 2.5, 2.5), 圆光(朱, 4.2, 19.8, 2.5, 2.5, 0.7));
  },
  割鲍小刀(p) { // 短短一把，刃磨窄了，木柄上刻着一只粥碗
    const 钢 = ramp('#58646e', '#98a6b0', '#d4dee3', '#ffffff'), 木 = ramp('#4e2e16', '#82552c', '#b48448', '#deb478');
    形(p, 多边([10.6, 12.6], [13, 10.2], [22.2, 17.4], [22.8, 21.6], [18.6, 20.4]), (x, y) => 钢[x - y > 1 ? 1 : x - y > -1 ? 2 : 3]); 形(p, 粗线(4.4, 4.4, 11, 11, 3.4, 2.4), (x, y) => pick(木, 0.72 + (x - y) * 0.04 - ((x + y) % 7 === 0 ? 0.2 : 0), x, y, 0.3)); 形(p, 粗线(9.4, 13, 13, 9.4, 0.8), () => hex('#c8a048'));
    for (const [x, y] of [[4, 6], [5, 7], [6, 8], [7, 7], [8, 6], [7, 5], [6, 4], [5, 5], [6, 6], [6, 7], [7, 6]]) p.put(x, y, 木[0]); for (const [x, y] of [[8, 3], [9, 4]]) p.put(x, y, 木[1]);
  },
  女修士的诗册(p) { // 三本捆在一起的书，顶上压着一枝玫瑰
    const 皮 = ramp('#2a2018', '#4e3c2a', '#7a6044', '#a68a64'), 蓝 = ramp('#1c2438', '#34446a', '#5a70a0'), 纸 = ramp('#b8a276', '#ecdcb0'), 红 = ramp('#6a1420', '#b02c3a', '#e0606a'), 绳 = hex('#d8c08a');
    for (const [y0, r, x0] of [[17, 皮, 2], [12, 蓝, 3], [7, 皮, 2]] as const) { 形(p, 多边([x0, y0], [x0 + 19, y0], [x0 + 19, y0 + 5], [x0, y0 + 5]), (x, y) => (x > x0 + 16 && y > y0 && y < y0 + 4 ? 纸[y % 2] : r[y === y0 ? r.length - 1 : y > y0 + 3 ? 0 : 1])); for (const k of [3, 7]) { p.put(x0 + k, y0 + 2, hex('#d2a648')); p.put(x0 + k, y0 + 3, hex('#d2a648')); } }
    for (let y = 7; y < 22; y++) p.put(13, y, 绳); 形(p, 粗线(9, 6, 17, 4.4, 0.45), () => hex('#3e6a34'), null); 形(p, 椭(8, 4.4, 3, 2.9), (x, y) => 红[Math.floor(Math.hypot(x - 8.6, y - 4) * 1.4) % 3]); for (const [x, y] of [[14, 3], [15, 3], [13, 6], [14, 6]]) p.put(x, y, hex('#5a9048'));
  },
  粗陶罐(p) { // 歪底的小口罐，肩上淌着一道酱釉
    const 陶 = ramp('#3a2010', '#6a4022', '#9a6638', '#c4925c', '#e0ba86'), 釉 = ramp('#1e0e08', '#42200f', '#74401e', '#b07840');
    形(p, (x, y) => { const t = (y - 5) / 17, 半 = 4.2 + Math.sin(Math.min(1, t * 1.05) * 2.75) * 6; return y >= 5 && y <= 22 && Math.abs(x - 11.5 - (y > 18 ? (y - 18) * 0.18 : 0)) < 半; }, (x, y) => (y < 11 + Math.sin(x * 1.1) * 1.5 + (x === 8 || x === 9 ? 4 : x === 15 ? 3 : 0) ? pick(釉, 0.78 - (x - 5) * 0.045, x, y, 0.25) : pick(陶, 0.72 - (x - 5) * 0.04 - (y % 5 === 0 ? 0.08 : 0), x, y, 0.35)));
    形(p, 椭(11.5, 4.6, 5.4, 2.1), () => 釉[1]); 形(p, 椭(11.5, 4.4, 3.6, 1.1), () => hex('#120805'), null); for (const [x0, k] of [[4, -1], [19, 1]]) 形(p, (x, y) => { const d = Math.hypot(x - x0, y - 9.4); return d < 2 && d > 0.9; }, () => 釉[k > 0 ? 1 : 2]); for (const [x, y] of [[7, 8], [7, 9], [8, 7]]) p.put(x, y, hex('#e8c090'));
  },
  长珊瑚的刀(p) { // 看不出模样的一条黑铁，长满了珊瑚和藤壶
    const 锈 = ramp('#16181a', '#33302c', '#5a4a3c', '#80664c'), 珊 = ramp('#8a2e2a', '#cc5a4a', '#f29a80'), 白 = ramp('#8c9088', '#cdd0c4', '#f6f6ec'), 绿 = ramp('#2a4a3a', '#5a8a68');
    形(p, 弧([1.8, 2.6], [12, 8], [21.8, 21.4], (t) => 1.7 + Math.sin(t * 23) * 0.5), (x, y) => 锈[(x * 5 + y * 3) % 7 === 0 ? 3 : x > y ? 2 : 1]); for (const [x0, y0, x1, y1] of [[8, 7, 6, 13], [7, 11, 3.6, 13], [6.6, 12, 7.6, 16], [16, 13, 20.6, 9], [18, 11.4, 18, 7]]) 形(p, 粗线(x0, y0, x1, y1, 0.95, 0.6), (x, y) => 珊[(x + y) % 3 ? 1 : 2]);
    for (const [cx, cy, r] of [[12.4, 9.4, 2], [14.6, 12, 1.5], [18.6, 18, 1.9], [4.6, 4.4, 1.6]]) 形(p, 椭(cx, cy, r, r), (x, y) => (Math.hypot(x - cx, y - cy) < 0.8 ? 锈[0] : 白[x < cx ? 2 : 1])); 形(p, 弧([14, 14], [12, 17], [14, 20], () => 0.7), (_x, y) => 绿[y % 2]);
  },
  半页针经(p) { // 半张撕过的纸，旁边一截竹筒，封口的蜡还在
    const 纸 = ramp('#9a8152', '#cdb27c', '#ecd8a6', '#fbeec8'), 竹 = ramp('#4a4a1c', '#7e7e34', '#b0ac58', '#dcd68c'), 墨 = hex('#33251a'), 朱 = ramp('#7a1c14', '#c23c2a');
    形(p, (x, y) => x >= 3 && y >= 1.6 && y <= 18 && x < 14.4 + Math.sin(y * 1.3) * 1.5, (x, y) => pick(纸, 0.82 - (x > 12 ? 0.2 : 0) - (y > 15 ? 0.15 : 0), x, y, 0.3)); for (const x of [5, 8, 11]) for (let y = 4; y < 16; y++) if ((y * 3 + x) % 5 > 1) { p.put(x, y, 墨); if ((x + y) % 4 === 0) p.put(x + 1, y, 墨); }
    形(p, 粗线(6, 21, 20, 13.4, 2.5), (x, y) => { const d = x * 0.48 + y * 0.88 - 21.2; return 竹[d > 1 ? 0 : d > -0.4 ? 1 : d > -1.6 ? 3 : 2]; }); 形(p, 粗线(12, 15.4, 14, 19.4, 0.5), () => 竹[0], null); 形(p, 椭(20.4, 13, 2.4, 2.6), 圆光(朱, 20.4, 13, 2.4, 2.6, 0.7));
  },
  待抄的书(p) { // 翻开的旧书，纸边碎了，一支芦苇笔搁在上头
    const 纸 = ramp('#8e7446', '#c2a468', '#e2ca92', '#f6e8c0'), 皮 = ramp('#3a1a10', '#6e3420'), 墨 = hex('#3a281c'), 金 = hex('#d8a636'), 笔 = ramp('#6e4a1c', '#c89a4a', '#ecca80');
    形(p, 多边([0.6, 7.4], [11.5, 9], [23, 7.4], [23, 21], [11.5, 22.8], [0.6, 21]), () => 皮[1]); 形(p, (x, y) => { const u = Math.abs(x - 11.5), 顶 = 7.4 - Math.sin(u / 10 * 3) * 2.4, 底 = 20.4 - Math.sin(u / 10 * 3) * 1.6 - ((x * 7) % 5 === 0 ? 1 : 0); return u < 10.2 && y > 顶 && y < 底; }, (x, y) => pick(纸, 0.82 - (Math.abs(x - 11.5) < 1.2 ? 0.5 : 0) - (Math.abs(x - 11.5) > 8.8 ? 0.25 : 0), x, y, 0.3));
    for (const y of [8, 10, 12, 14, 16]) for (const [a, b] of [[3, 9], [14, 20]]) for (let x = a; x < b; x++) if ((x * 3 + y * 5) % 7 > 1) p.put(x, y, 墨); for (const x of [15, 16, 17, 18]) p.put(x, 6, 金); 形(p, 粗线(10, 17.6, 21.6, 1.6, 0.7), (x, y) => 笔[(x + y) % 5 ? 1 : 2]); p.put(9, 19, 墨); p.put(9, 18, 墨);
  },
};

画法.海船 = 画法.船;

export const 有图 = (名: string): boolean => 名 in 画法;
/** 24×24 的像素，描好了边（测试和看样用，不碰网页） */
export function 像素(名: string): Pix { const p = new Pix(24, 24); 画法[名]?.(p); 描边(p); return p; }

export function 图(名: string): string {
  let u = 缓存.get(名);
  if (u) return u;
  const p = 像素(名);
  const c = document.createElement('canvas');
  c.width = c.height = 24;
  const g = c.getContext('2d')!;
  const d = g.createImageData(24, 24);
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) { const i = (y * 24 + x) * 4; if (!p.alpha(x, y)) continue; const k = p.get(x, y); d.data[i] = k[0]; d.data[i + 1] = k[1]; d.data[i + 2] = k[2]; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0);
  缓存.set(名, (u = c.toDataURL()));
  return u;
}
