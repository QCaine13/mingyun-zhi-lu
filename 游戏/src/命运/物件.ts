// 货物、银子、箭头的小像素图：和城市同一套画法（色带 + 抖动），画一次就缓存成图片。
import { Pix, type RGB, hex, pick, ramp } from '../art/pixel';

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
  船(p) { // 福船剪影
    const 木 = ramp('#3a2212', '#6b4224', '#96643a', '#bb8853'), 帆 = ramp('#8a5a34', '#b98452', '#dcae78');
    for (let y = 16; y < 22; y++) for (let x = 1; x < 23; x++) { const 上 = x < 6 ? 14 : x > 19 ? 15 : 17; if (y >= 上 && y < 22 - Math.max(0, (Math.abs(x - 11) - 7) * 0.9)) p.put(x, y, pick(木, 0.8 - (y - 14) * 0.09, x, y, 0.3)); }
    for (let y = 14; y < 17; y++) for (let x = 1; x < 6; x++) p.put(x, y, 木[y === 14 ? 3 : 1]);
    for (const [x0, w, y0, y1] of [[7, 8, 2, 15], [16, 5, 7, 15], [2, 3, 8, 13]]) for (let y = y0; y < y1; y++) for (let x = x0; x < x0 + w - (y - y0 < 2 ? 2 - (y - y0) : 0); x++) p.put(x, y, (y - y0) % 3 === 2 ? 帆[0] : 帆[x - x0 < w / 2 ? 2 : 1]);
  },
};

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
