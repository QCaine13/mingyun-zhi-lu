// 室内背景（320×180）与 NPC 半身立绘（96×128）像素绘制引擎（复用 PixCore，支持外部图片直通）
import { PixCore, clamp01, hex, pick, rng, type RGB, type Ramp } from '../../art/pixcore.ts';
import { 地域主题 } from './主题.ts';
import type { 背景来源, 表情型, 风格型, 时辰型, 立绘来源 } from './类型.ts';

const 背景缓存 = new Map<string, string>();
const 立绘缓存 = new Map<string, string>();

const INK = hex('#19110c');

const mix = (a: RGB, b: RGB, t: number): RGB => {
  const k = clamp01(t);
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
};

const shade = (c: RGB, k: number): RGB => [
  Math.max(0, Math.min(255, Math.round(c[0] * k))),
  Math.max(0, Math.min(255, Math.round(c[1] * k))),
  Math.max(0, Math.min(255, Math.round(c[2] * k))),
];

const mkRamp = (cs: readonly string[]): Ramp => cs.map(hex);

function toUrl(p: PixCore): string {
  const c = document.createElement('canvas');
  c.width = p.w;
  c.height = p.h;
  const g = c.getContext('2d')!;
  const img = g.createImageData(p.w, p.h);
  img.data.set(p.data);
  g.putImageData(img, 0, 0);
  return c.toDataURL();
}

function 填矩(p: PixCore, x0: number, y0: number, w: number, h: number, c: RGB, a = 255): void {
  const xi = Math.max(0, Math.floor(x0));
  const yi = Math.max(0, Math.floor(y0));
  const xe = Math.min(p.w, Math.floor(x0 + w));
  const ye = Math.min(p.h, Math.floor(y0 + h));
  for (let y = yi; y < ye; y++) for (let x = xi; x < xe; x++) p.put(x, y, c, a);
}

function 填梯(p: PixCore, x0: number, y0: number, w: number, h: number, r: Ramp, v0: number, v1: number, band = 0.45): void {
  for (let y = y0; y < y0 + h; y++) {
    const t = h <= 1 ? 0 : (y - y0) / (h - 1);
    const v = v0 + (v1 - v0) * t;
    for (let x = x0; x < x0 + w; x++) p.put(x, y, pick(r, v, x, y, band));
  }
}

function 画椭(p: PixCore, cx: number, cy: number, rx: number, ry: number, fn: (x: number, y: number, nx: number, ny: number) => RGB | null): void {
  const x0 = Math.max(0, Math.floor(cx - rx - 1));
  const x1 = Math.min(p.w - 1, Math.ceil(cx + rx + 1));
  const y0 = Math.max(0, Math.floor(cy - ry - 1));
  const y1 = Math.min(p.h - 1, Math.ceil(cy + ry + 1));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny <= 1) {
        const c = fn(x, y, nx, ny);
        if (c) p.put(x, y, c);
      }
    }
  }
}

function 加光晕(p: PixCore, cx: number, cy: number, rad: number, color: RGB, 强: number): void {
  const x0 = Math.max(0, Math.floor(cx - rad));
  const x1 = Math.min(p.w - 1, Math.ceil(cx + rad));
  const y0 = Math.max(0, Math.floor(cy - rad));
  const y1 = Math.min(p.h - 1, Math.ceil(cy + rad));
  const r2 = rad * rad;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
      if (d2 >= r2 || !p.alpha(x, y)) continue;
      const k = (1 - Math.sqrt(d2) / rad) ** 1.7 * 强;
      p.put(x, y, mix(p.get(x, y), color, k));
    }
  }
}

function 描边(p: PixCore, 色: RGB = INK): void {
  const 边: [number, number][] = [];
  for (let y = 0; y < p.h; y++) {
    for (let x = 0; x < p.w; x++) {
      if (p.alpha(x, y)) continue;
      if (
        (x > 0 && p.alpha(x - 1, y)) ||
        (x + 1 < p.w && p.alpha(x + 1, y)) ||
        (y > 0 && p.alpha(x, y - 1)) ||
        (y + 1 < p.h && p.alpha(x, y + 1))
      ) {
        边.push([x, y]);
      }
    }
  }
  for (const [x, y] of 边) p.put(x, y, 色);
}

const 时辰天光: Record<时辰型, { 顶: RGB; 底: RGB; 室内压: number; 暖: number }> = {
  dawn: { 顶: hex('#566c94'), 底: hex('#e8a77b'), 室内压: 0.84, 暖: 0.25 },
  day: { 顶: hex('#5a92c9'), 底: hex('#cbe3f2'), 室内压: 0.98, 暖: 0.1 },
  dusk: { 顶: hex('#433866'), 底: hex('#de7a4b'), 室内压: 0.72, 暖: 0.45 },
  night: { 顶: hex('#0f162c'), 底: hex('#233252'), 室内压: 0.48, 暖: 0.65 },
};

function 画窗(
  p: PixCore,
  x: number,
  y: number,
  w: number,
  h: number,
  型: string,
  梁色: Ramp,
  饰色: RGB,
  时辰: 时辰型,
  海景: boolean,
  rnd: () => number,
): void {
  const 天 = 时辰天光[时辰];
  // 窗框外深影
  填矩(p, x - 3, y - 2, w + 6, h + 5, 梁色[0]);
  const 在窗 = (px: number, py: number): boolean => {
    const lx = px - x;
    const ly = py - y;
    if (lx < 0 || lx >= w || ly < 0 || ly >= h) return false;
    if (型 === '拱窗' || 型 === '彩窗') {
      if (ly < w * 0.45) {
        const rx = w / 2;
        const dx = lx - rx + 0.5;
        const dy = ly - w * 0.45;
        return (dx * dx) / (rx * rx) + (dy * dy) / ((w * 0.45) ** 2) <= 1;
      }
    }
    return true;
  };
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      if (!在窗(px, py)) continue;
      const t = (py - y) / Math.max(1, h - 1);
      let c = mix(天.顶, 天.底, t);
      if (型 === '障子') {
        c = mix(c, hex('#f3e8cf'), 0.62);
      } else if (型 === '彩窗') {
        const band = ((px - x) * 3 + (py - y) * 2) % 21;
        c = mix(c, band < 7 ? 饰色 : band < 14 ? hex('#e0a63a') : hex('#3f8f7a'), 0.42);
      } else if (海景 && t > 0.62) {
        c = mix(hex('#1e4f70'), hex('#3d85a8'), (t - 0.62) / 0.38);
        if (Math.abs(px - (x + w * 0.65)) < 1 && t < 0.72) c = hex('#2c1c12'); // 远方桅杆
      } else if (时辰 === 'night' && rnd() > 0.992) {
        c = hex('#fff2c6');
      }
      p.put(px, py, c);
    }
  }
  // 窗棂
  if (型 === '格窗' || 型 === '障子') {
    for (let gx = x; gx <= x + w; gx += 7) 填矩(p, gx, y, 1, h, 梁色[1]);
    for (let gy = y; gy <= y + h; gy += 7) 填矩(p, x, gy, w, 1, 梁色[1]);
  } else if (型 === '铅格') {
    for (let gx = x + 6; gx < x + w; gx += 8) 填矩(p, gx, y, 1, h, 梁色[0]);
    for (let gy = y + 6; gy < y + h; gy += 9) 填矩(p, x, gy, w, 1, 梁色[0]);
  } else if (型 === '花雕窗') {
    for (let gy = y + 4; gy < y + h; gy += 5) {
      for (let gx = x + 2; gx < x + w - 2; gx += 5) {
        填矩(p, gx, gy, 2, 2, 梁色[1]);
      }
    }
  } else {
    填矩(p, x + Math.floor(w / 2), y, 2, h, 梁色[1]);
    填矩(p, x, y + Math.floor(h * 0.55), w, 2, 梁色[1]);
  }
  // 窗台
  填矩(p, x - 4, y + h, w + 8, 4, 梁色[2]);
  填矩(p, x - 4, y + h + 3, w + 8, 1, 梁色[0]);
}

function 画地板(p: PixCore, yTop: number, 主题: (typeof 地域主题)[风格型]): void {
  const r = mkRamp(主题.地色);
  const h = p.h - yTop;
  for (let y = yTop; y < p.h; y++) {
    const t = (y - yTop) / Math.max(1, h - 1);
    for (let x = 0; x < p.w; x++) {
      const dx = (x - p.w / 2) / (0.35 + t * 1.15);
      let c: RGB;
      switch (主题.地面型) {
        case '棋盘格': {
          const tile = (Math.floor(dx / 22) + Math.floor(t * 7)) & 1;
          c = pick(r, tile ? 0.85 : 0.25, x, y, 0.25);
          break;
        }
        case '青砖': {
          const row = Math.floor(t * 8);
          const bx = Math.floor((dx + (row & 1 ? 14 : 0)) / 28);
          const seam = Math.abs(((dx + (row & 1 ? 14 : 0)) % 28 + 28) % 28) < 1 || (t * 8) % 1 < 0.08;
          c = seam ? r[0] : pick(r, 0.45 + ((bx * 7 + row * 13) % 5) * 0.08, x, y, 0.35);
          break;
        }
        case '榻榻米': {
          const row = Math.floor(t * 5);
          const seamY = (t * 5) % 1 < 0.08;
          const seamX = Math.abs(((dx + (row & 1 ? 26 : 0)) % 52 + 52) % 52) < 2;
          c = seamY || seamX ? hex('#2b3320') : pick(r, 0.52 + ((x + y) % 3 === 0 ? 0.14 : -0.06), x, y, 0.3);
          break;
        }
        case '花砖': {
          const u = ((Math.floor(dx) % 18) + 18) % 18;
          const v = Math.floor(t * 48) % 18;
          const pat = (u === 0 || v === 0) ? 0 : (Math.abs(u - 9) + Math.abs(v - 9) < 4 ? 3 : 2);
          c = pick(r, pat / 3, x, y, 0.3);
          break;
        }
        case '地毯': {
          const inRug = x > 38 && x < p.w - 38 && t > 0.12 && t < 0.94;
          if (!inRug) {
            c = pick(r, 0.16, x, y, 0.25);
          } else {
            const border = x < 48 || x > p.w - 48 || t < 0.2 || t > 0.86;
            const dia = Math.abs(((x - 160) % 24 + 24) % 24 - 12) + Math.abs(((y - yTop) % 16 + 16) % 16 - 8);
            c = border ? r[3] : dia < 5 ? r[2] : dia < 8 ? r[0] : r[1];
          }
          break;
        }
        case '夯土': {
          const grain = Math.sin(x * 0.19 + y * 0.13) * 0.12 + Math.cos(x * 0.07 - y * 0.27) * 0.1;
          c = pick(r, 0.52 + grain, x, y, 0.45);
          break;
        }
        case '木板':
        default: {
          const plank = Math.floor((dx + 400) / 18);
          const seam = Math.abs(((dx + 400) % 18)) < 1;
          c = seam ? r[0] : pick(r, 0.42 + ((plank * 11) % 7) * 0.06 + (Math.sin(y * 0.5 + plank) * 0.05), x, y, 0.35);
          break;
        }
      }
      // 远近明暗渐变
      c = shade(c, 0.72 + t * 0.28);
      p.put(x, y, c);
    }
  }
}

function 画货色(p: PixCore, x: number, y: number, w: number, h: number, 货类: string, 种子: number, 饰色: RGB): void {
  const 调色: Record<string, RGB> = {
    农产: hex('#b9975c'),
    手工: hex('#3b6096'),
    矿产: hex('#6c747e'),
    特产: 饰色,
  };
  const 主 = 调色[货类] ?? hex('#8f6942');
  const 种类 = (种子 + x) % 3;
  if (种类 === 0) {
    // 瓷罐 / 陶瓶
    填矩(p, x + 2, y + 3, w - 4, h - 3, 主);
    填矩(p, x + 3, y + 1, w - 6, 3, shade(主, 1.2));
    填矩(p, x + 2, y + 5, w - 4, 2, shade(主, 1.35));
  } else if (种类 === 1) {
    // 堆叠布匹 / 丝卷
    填矩(p, x, y + h - 4, w, 4, 主);
    填矩(p, x + 1, y + h - 8, w - 2, 4, shade(主, 1.18));
    填矩(p, x + 2, y + h - 11, w - 4, 3, hex('#e5dac0'));
  } else {
    // 木箱 / 茶箱
    填矩(p, x, y + 2, w, h - 2, hex('#7d542e'));
    填矩(p, x, y + 2, w, 2, hex('#a87846'));
    填矩(p, x + 2, y + 5, w - 4, h - 7, 主);
  }
}

function 画灯笼(p: PixCore, x: number, y: number, 色: RGB, 链长: number): void {
  填矩(p, x, y - 链长, 1, 链长, INK);
  填矩(p, x - 3, y, 7, 1, hex('#3a2416'));
  填矩(p, x - 4, y + 1, 9, 8, 色);
  填矩(p, x - 2, y + 2, 5, 6, mix(色, hex('#fff6d6'), 0.55));
  填矩(p, x - 3, y + 9, 7, 1, hex('#3a2416'));
  填矩(p, x, y + 10, 1, 3, hex('#8c261c'));
}

export function 取背景图(来源: 背景来源, 时辰: 时辰型): string {
  if (来源.方式 === '图片') return 来源.址;
  const 键 = `${来源.风格}|${来源.功能}|${来源.子类 ?? ''}|${(来源.货类 ?? []).join(',')}|${来源.种子}|${时辰}`;
  const 存 = 背景缓存.get(键);
  if (存) return 存;

  const p = new PixCore(320, 180);
  const 题 = 地域主题[来源.风格];
  const 墙 = mkRamp(题.墙色);
  const 护 = mkRamp(题.护墙色);
  const 梁 = mkRamp(题.梁色);
  const 饰 = hex(题.饰色);
  const 织 = hex(题.织色);
  const 灯 = hex(题.灯色);
  const rnd = rng(来源.种子);
  const 天 = 时辰天光[时辰];

  const yFloor = 118;
  const yDado = 84;

  // 1. 墙壁底色 + 护墙板
  填梯(p, 0, 0, 320, yFloor, 墙, 0.45, 0.85, 0.5);
  填梯(p, 0, yDado, 320, yFloor - yDado, 护, 0.72, 0.25, 0.45);
  填矩(p, 0, yDado - 2, 320, 3, 梁[2]);
  填矩(p, 0, yDado + 1, 320, 1, 梁[0]);
  // 踢脚线
  填矩(p, 0, yFloor - 3, 320, 3, 梁[0]);

  // 2. 屋顶结构
  if (题.屋顶型 === '拱顶') {
    for (let x = 0; x < 320; x++) {
      const arch = Math.floor(14 + Math.abs(Math.sin((x / 160) * Math.PI)) * 14);
      填矩(p, x, 0, 1, arch, 梁[0]);
      p.put(x, arch, 梁[2]);
    }
  } else if (题.屋顶型 === '梁椽') {
    填梯(p, 0, 0, 320, 16, 梁, 0.15, 0.55, 0.4);
    for (let x = 18; x < 320; x += 38) {
      填矩(p, x, 0, 8, 22, 梁[0]);
      填矩(p, x + 2, 0, 4, 20, 梁[1]);
    }
    填矩(p, 0, 16, 320, 5, 梁[1]);
    填矩(p, 0, 20, 320, 2, 梁[0]);
  } else {
    填梯(p, 0, 0, 320, 14, 梁, 0.2, 0.55, 0.35);
    填矩(p, 0, 13, 320, 3, 梁[0]);
  }

  // 3. 地板
  画地板(p, yFloor, 题);

  // 4. 两侧木柱与窗
  for (const cx of [10, 74, 238, 302]) {
    填矩(p, cx, 14, 10, yFloor - 14, 梁[0]);
    填矩(p, cx + 2, 14, 5, yFloor - 14, 梁[1]);
    填矩(p, cx + 2, 14, 2, yFloor - 14, 梁[2]);
    填矩(p, cx - 2, yFloor - 6, 14, 6, 梁[0]);
  }

  const 海景 = 来源.功能 === '船厂';
  画窗(p, 28, 32, 38, 46, 题.窗型, 梁, 饰, 时辰, 海景, rnd);
  画窗(p, 256, 32, 38, 46, 题.窗型, 梁, 饰, 时辰, 海景, rnd);

  // 5. 功能专属陈设
  if (来源.功能 === '商铺') {
    // 大货架
    填矩(p, 92, 26, 136, 78, 梁[0]);
    填矩(p, 96, 30, 128, 70, mix(梁[1], INK, 0.45));
    const 货们 = 来源.货类 && 来源.货类.length ? 来源.货类 : ['农产', '手工', '特产'];
    for (let row = 0; row < 3; row++) {
      const sy = 30 + row * 23;
      填矩(p, 94, sy + 20, 132, 3, 梁[2]);
      for (let col = 0; col < 6; col++) {
        const 货类 = 货们[(row * 6 + col) % 货们.length]!;
        画货色(p, 101 + col * 20, sy + 5, 14, 15, 货类, 来源.种子 + row * 11 + col * 5, 饰);
      }
    }
    // 顶部匾额与布帘
    填矩(p, 122, 19, 76, 11, 梁[0]);
    填矩(p, 124, 21, 72, 7, 织);
    // 长柜台
    填矩(p, 48, 102, 224, 28, 梁[0]);
    填矩(p, 46, 98, 228, 6, 梁[2]);
    填矩(p, 52, 108, 216, 18, 护[1]);
    for (let x = 68; x < 260; x += 36) 填矩(p, x, 108, 2, 18, 梁[0]);
    // 柜台上的账本和铜秤
    填矩(p, 108, 95, 16, 4, hex('#ede0c4'));
    填矩(p, 198, 91, 2, 8, hex('#d4a238'));
    填矩(p, 191, 91, 16, 2, hex('#d4a238'));
  } else if (来源.功能 === '酒馆') {
    // 吧台后架
    填矩(p, 90, 28, 140, 62, 梁[0]);
    填矩(p, 94, 32, 132, 54, mix(梁[0], INK, 0.3));
    for (let row = 0; row < 2; row++) {
      const sy = 50 + row * 22;
      填矩(p, 92, sy, 136, 3, 梁[2]);
      for (let col = 0; col < 8; col++) {
        const bx = 99 + col * 16;
        if (来源.子类 === '咖啡') {
          填矩(p, bx, sy - 12, 8, 12, col % 2 ? hex('#c78d3a') : hex('#5a321a'));
          填矩(p, bx + 1, sy - 15, 6, 3, hex('#d9a84a'));
        } else if (来源.子类 === '茶') {
          填矩(p, bx, sy - 11, 9, 11, col % 2 ? hex('#b53924') : hex('#2f6148'));
          填矩(p, bx + 2, sy - 13, 5, 2, hex('#d9b25f'));
        } else {
          填矩(p, bx, sy - 14, 7, 14, col % 3 === 0 ? hex('#3f6b36') : col % 3 === 1 ? hex('#6b3222') : hex('#b88946'));
          填矩(p, bx + 2, sy - 18, 3, 4, hex('#d8c8a6'));
        }
      }
    }
    // 挂幔或橡木桶
    if (来源.子类 === '酒') {
      for (const tx of [20, 274]) {
        填矩(p, tx, 92, 24, 28, hex('#5a3922'));
        填矩(p, tx - 1, 97, 26, 2, hex('#2c2e33'));
        填矩(p, tx - 1, 111, 26, 2, hex('#2c2e33'));
      }
    }
    // 吧台
    填矩(p, 62, 102, 196, 26, 梁[0]);
    填矩(p, 58, 97, 204, 6, 梁[2]);
    填矩(p, 66, 108, 188, 16, 护[1]);
    // 前排木桌与酒杯
    for (const tx of [18, 250]) {
      填矩(p, tx, 132, 52, 6, 梁[2]);
      填矩(p, tx + 6, 138, 6, 20, 梁[0]);
      填矩(p, tx + 40, 138, 6, 20, 梁[0]);
      填矩(p, tx + 16, 125, 7, 7, 来源.子类 === '咖啡' ? hex('#e8e4da') : hex('#c89c52'));
    }
  } else if (来源.功能 === '客栈') {
    // 钥匙墙与布幔
    填矩(p, 96, 30, 128, 56, 梁[0]);
    填矩(p, 100, 34, 120, 48, 墙[1]);
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 6; col++) {
        填矩(p, 108 + col * 18, 40 + row * 14, 6, 9, hex('#d9a84e'));
        填矩(p, 110 + col * 18, 38 + row * 14, 2, 2, INK);
      }
    }
    // 暖帘与前台
    填矩(p, 116, 22, 88, 10, 织);
    填矩(p, 66, 102, 188, 26, 梁[0]);
    填矩(p, 62, 98, 196, 5, 梁[2]);
    填矩(p, 150, 93, 18, 5, hex('#e8dec4')); // 投宿簿
  } else if (来源.功能 === '船厂') {
    // 大海图卷轴
    填矩(p, 106, 28, 108, 52, 梁[0]);
    填矩(p, 110, 32, 100, 44, hex('#dcc99a'));
    填矩(p, 122, 42, 34, 18, hex('#6c8b64'));
    填矩(p, 166, 48, 26, 16, hex('#6c8b64'));
    for (let x = 112; x < 206; x += 6) p.put(x, 52, hex('#8c3024'));
    // 长木工作台与船模龙骨
    填矩(p, 58, 104, 204, 24, 梁[0]);
    填矩(p, 54, 100, 212, 6, hex('#8d653a'));
    填矩(p, 120, 90, 80, 10, hex('#5a3920'));
    填矩(p, 159, 68, 2, 24, hex('#5a3920'));
    填矩(p, 146, 70, 26, 14, hex('#ede4ce'));
    // 木料堆
    for (let i = 0; i < 4; i++) 填矩(p, 16 + i * 2, 122 + i * 7, 38, 6, i % 2 ? hex('#8b6036') : hex('#6b4626'));
    // 绳索
    填矩(p, 268, 20, 3, 64, hex('#b08d58'));
    填矩(p, 260, 84, 18, 14, hex('#8c6b3a'));
  } else if (来源.功能 === '货栈') {
    // 高叠木箱与麻袋
    for (const [cx, cy, cw, ch] of [
      [88, 64, 34, 54],
      [124, 50, 40, 68],
      [168, 68, 36, 50],
      [206, 80, 28, 38],
      [28, 86, 36, 34],
      [254, 82, 38, 38],
    ]) {
      填矩(p, cx, cy, cw, ch, hex('#6c4828'));
      填矩(p, cx + 2, cy + 2, cw - 4, ch - 4, hex('#8f643a'));
      填矩(p, cx + 2, cy + Math.floor(ch / 2), cw - 4, 2, hex('#4a301a'));
    }
    // 麻袋堆
    for (let i = 0; i < 3; i++) {
      画椭(p, 114 + i * 16, 116, 11, 8, (_x, _y, nx, ny) => pick(mkRamp(['#6b5536', '#9a7e50', '#c4aa76']), 0.68 - (nx + ny) * 0.25, _x, _y));
    }
  } else if (来源.功能 === '钱庄') {
    // 栅栏木柜
    填矩(p, 96, 30, 128, 56, 梁[0]);
    填矩(p, 100, 34, 120, 48, 护[0]);
    for (let i = 0; i < 4; i++) 填矩(p, 110 + i * 28, 42, 20, 32, hex('#8d7248'));
    填矩(p, 58, 100, 204, 28, 梁[0]);
    填矩(p, 54, 96, 212, 5, 梁[2]);
    // 铁皮银箱
    填矩(p, 18, 106, 36, 22, hex('#3a3d42'));
    填矩(p, 18, 114, 36, 2, hex('#d4a63c'));
    填矩(p, 33, 112, 6, 6, hex('#e5c15a'));
    // 铜栅栏
    for (let gx = 68; gx < 252; gx += 12) 填矩(p, gx, 66, 2, 30, hex('#c4983a'));
    填矩(p, 64, 66, 192, 3, hex('#a67c2c'));
  } else if (来源.功能 === '官署') {
    // 挂毯 / 屏风
    填矩(p, 102, 26, 116, 64, 梁[0]);
    填矩(p, 108, 32, 104, 52, 织);
    填矩(p, 114, 38, 92, 40, mix(织, hex('#d9a944'), 0.25));
    画椭(p, 160, 58, 18, 14, () => hex('#d9a944'));
    画椭(p, 160, 58, 13, 9, () => 织);
    // 公案
    填矩(p, 74, 102, 172, 28, 梁[0]);
    填矩(p, 70, 96, 180, 7, 梁[2]);
    填矩(p, 128, 92, 24, 4, hex('#ede0c4'));
    填矩(p, 168, 90, 12, 6, hex('#b53924')); // 官印匣
  } else {
    // 庙堂：神龛 / 彩窗光柱与香案
    填矩(p, 114, 24, 92, 74, 梁[0]);
    填矩(p, 120, 30, 80, 64, mix(织, 梁[0], 0.35));
    画椭(p, 160, 58, 18, 22, (_x, _y, nx, ny) => mix(hex('#d4a23a'), hex('#fff0b5'), clamp01(1 - Math.hypot(nx, ny))));
    // 香案与烛台
    填矩(p, 84, 102, 152, 26, 梁[0]);
    填矩(p, 80, 96, 160, 6, 饰);
    for (const cx of [104, 212]) {
      填矩(p, cx, 84, 4, 12, hex('#ede4ce'));
      填矩(p, cx + 1, 80, 2, 4, hex('#ffcf5e'));
    }
    填矩(p, 150, 88, 20, 8, hex('#c49638'));
  }

  // 6. 悬挂暖灯
  画灯笼(p, 98, 28, 灯, 10);
  画灯笼(p, 222, 28, 灯, 10);

  // 7. 时辰氛围调色与暖光晕
  for (let y = 0; y < p.h; y++) {
    for (let x = 0; x < p.w; x++) {
      const c = p.get(x, y);
      const v = shade(c, 天.室内压);
      p.put(x, y, v);
    }
  }
  加光晕(p, 100, 34, 46, 灯, 0.28 + 天.暖 * 0.24);
  加光晕(p, 224, 34, 46, 灯, 0.28 + 天.暖 * 0.24);
  if (时辰 === 'day' || 时辰 === 'dawn' || 时辰 === 'dusk') {
    加光晕(p, 47, 56, 48, 天.底, 0.16);
    加光晕(p, 275, 56, 48, 天.底, 0.16);
  }
  // 边缘暗角
  for (let y = 0; y < p.h; y++) {
    for (let x = 0; x < p.w; x++) {
      const dx = (x - 160) / 160;
      const dy = (y - 90) / 90;
      const d = Math.hypot(dx, dy);
      if (d > 0.72) p.put(x, y, shade(p.get(x, y), clamp01(1 - (d - 0.72) * 0.42)));
    }
  }

  const url = toUrl(p);
  背景缓存.set(键, url);
  return url;
}

export function 取立绘图(来源: 立绘来源, 表情: 表情型): string {
  if (来源.方式 === '图片') {
    return 来源.表情图?.[表情] ?? 来源.址;
  }
  const 键 = `${来源.风格}|${来源.身份}|${来源.种子}|${表情}`;
  const 存 = 立绘缓存.get(键);
  if (存) return 存;

  const p = new PixCore(96, 128);
  const 题 = 地域主题[来源.风格];
  const rnd = rng(来源.种子);
  const 肤 = mkRamp(题.肤色);
  const 发 = hex(题.发色);
  const 袍 = mkRamp(题.袍色);
  const 帽 = hex(题.帽色);
  const 饰 = hex(题.饰色);

  // 身份微调
  const 有胡 = 来源.身份 === '名士' || 来源.身份 === '僧侣' || 来源.身份 === '船匠' || rnd() > 0.55;
  const 戴帽 = 来源.身份 === '官吏' || 来源.身份 === '水手' || 来源.身份 === '行商' || 来源.风格 === 'ottoman' || 来源.风格 === 'arabian' || 来源.风格 === 'indian';
  const 围裙 = 来源.身份 === '掌柜' || 来源.身份 === '酒保' || 来源.身份 === '船匠';
  const cx = 48;

  // 1. 身体与肩袍
  for (let y = 70; y < 128; y++) {
    const t = (y - 70) / 58;
    const 半 = 20 + t * 18;
    for (let x = Math.floor(cx - 半); x <= Math.ceil(cx + 半); x++) {
      const nx = (x - cx) / 半;
      p.put(x, y, pick(袍, 0.72 - Math.abs(nx) * 0.42 - t * 0.14, x, y, 0.35));
    }
  }
  // 领口与衣襟
  for (let y = 70; y < 104; y++) {
    const w = Math.max(2, Math.floor(14 - (y - 70) * 0.35));
    for (let x = cx - w; x <= cx + w; x++) {
      if (y < 86) p.put(x, y, pick(肤, 0.65 - Math.abs(x - cx) * 0.03, x, y, 0.25));
      else if (Math.abs(x - cx) <= 2) p.put(x, y, 饰);
    }
  }
  // 围裙 / 佩带
  if (围裙) {
    填矩(p, cx - 15, 92, 30, 36, hex('#d9cdb2'));
    填矩(p, cx - 15, 92, 30, 3, hex('#8c6d46'));
    填矩(p, cx - 12, 74, 3, 20, hex('#8c6d46'));
    填矩(p, cx + 9, 74, 3, 20, hex('#8c6d46'));
  } else if (来源.身份 === '官吏' || 来源.身份 === '账房') {
    填矩(p, cx - 10, 74, 20, 4, 饰);
    填矩(p, cx - 2, 78, 4, 26, hex('#d9a944'));
  } else if (来源.身份 === '行商') {
    // 斜肩披带
    for (let y = 72; y < 126; y++) {
      const sx = Math.floor(cx - 20 + (y - 72) * 0.7);
      填矩(p, sx, y, 8, 2, 饰);
    }
  }

  // 2. 颈部
  填矩(p, cx - 7, 62, 14, 14, 肤[0]);
  填矩(p, cx - 5, 62, 10, 12, 肤[1]);

  // 3. 后发（长发或发髻）
  if (!戴帽 && (来源.风格 === 'chinese' || 来源.风格 === 'japanese')) {
    画椭(p, cx, 42, 22, 24, () => 发);
  }

  // 4. 脸部
  画椭(p, cx, 44, 19, 23, (x, y, nx, ny) => {
    const shadeV = 0.74 - (nx + 0.15) * 0.25 - ny * 0.22;
    return pick(肤, shadeV, x, y, 0.3);
  });
  // 耳朵
  画椭(p, cx - 19, 46, 3.2, 5.2, () => 肤[0]);
  画椭(p, cx + 19, 46, 3.2, 5.2, () => 肤[1]);

  // 5. 微醺红晕
  if (表情 === '微醺') {
    画椭(p, cx - 10, 50, 5, 3, (x, y) => mix(p.get(x, y), hex('#df5e4c'), 0.52));
    画椭(p, cx + 10, 50, 5, 3, (x, y) => mix(p.get(x, y), hex('#df5e4c'), 0.52));
  }

  // 6. 眉眼口（随表情变化）
  const 眉偏 = 表情 === '肃' ? 2 : 表情 === '笑' ? -1 : 0;
  // 眉毛
  for (let i = -5; i <= 5; i++) {
    const drop = 表情 === '肃' ? Math.round((Math.abs(i) / 5) * -眉偏) : 0;
    p.put(cx - 8 + i, 37 + drop, 发);
    p.put(cx - 8 + i, 38 + drop, 发);
    p.put(cx + 8 + i, 37 + drop, 发);
    p.put(cx + 8 + i, 38 + drop, 发);
  }
  // 眼睛
  const 弯眼 = 表情 === '笑' || 表情 === '微醺';
  if (弯眼) {
    for (const ex of [cx - 8, cx + 8]) {
      p.put(ex - 2, 44, INK);
      p.put(ex - 1, 43, INK);
      p.put(ex, 43, INK);
      p.put(ex + 1, 43, INK);
      p.put(ex + 2, 44, INK);
    }
  } else {
    for (const ex of [cx - 8, cx + 8]) {
      填矩(p, ex - 2, 42, 5, 4, hex('#f3efe6'));
      填矩(p, ex - 1, 42, 3, 4, INK);
      p.put(ex - 1, 42, hex('#ffffff'));
    }
  }
  // 鼻子
  填矩(p, cx - 1, 47, 2, 6, 肤[0]);
  // 嘴
  if (表情 === '笑' || 表情 === '微醺') {
    for (let i = -4; i <= 4; i++) p.put(cx + i, 57 - (Math.abs(i) > 2 ? 1 : 0), hex('#6e2c24'));
    填矩(p, cx - 3, 56, 6, 1, hex('#ede4d4'));
  } else if (表情 === '谈') {
    画椭(p, cx, 57, 3.6, 2.5, () => hex('#59201a'));
  } else if (表情 === '肃') {
    填矩(p, cx - 4, 57, 8, 2, hex('#6e342c'));
  } else {
    填矩(p, cx - 4, 56, 8, 1, hex('#6e342c'));
  }

  // 胡须
  if (有胡) {
    const 须色 = 来源.身份 === '名士' ? hex('#7c766e') : 发;
    for (let y = 55; y < 74; y++) {
      const w = Math.max(2, Math.floor(14 - (y - 55) * 0.55));
      for (let x = cx - w; x <= cx + w; x++) {
        if (y === 57 && Math.abs(x - cx) < 5) continue;
        p.put(x, y, 须色);
      }
    }
  }

  // 7. 头发与地域头饰
  if (来源.风格 === 'ottoman' || 来源.风格 === 'arabian' || 来源.风格 === 'indian') {
    // 缠头巾
    画椭(p, cx, 23, 24, 15, (x, y, nx, ny) => {
      const ridge = Math.sin(x * 0.25 + y * 0.35) > 0.3 ? 1.1 : 0.92;
      return shade(帽, ridge * (0.95 - Math.abs(nx) * 0.15 - ny * 0.1));
    });
    画椭(p, cx, 24, 3.5, 4.5, () => 饰);
  } else if (戴帽 && (来源.风格 === 'english' || 来源.风格 === 'northern' || 来源.风格 === 'french' || 来源.风格 === 'iberian' || 来源.风格 === 'italian')) {
    // 三角帽 / 宽檐呢帽
    填矩(p, cx - 28, 26, 56, 6, 帽);
    画椭(p, cx, 21, 21, 12, (_x, _y, nx) => shade(帽, 1.1 - Math.abs(nx) * 0.25));
    填矩(p, cx - 19, 25, 38, 3, 饰);
  } else if (戴帽 && 来源.风格 === 'chinese') {
    // 瓜皮帽 / 官帽
    画椭(p, cx, 23, 20, 10, () => 帽);
    填矩(p, cx - 19, 27, 38, 3, 饰);
    if (来源.身份 === '官吏') {
      填矩(p, cx - 34, 24, 16, 4, 帽);
      填矩(p, cx + 18, 24, 16, 4, 帽);
    }
  } else if (戴帽 && (来源.风格 === 'sahel' || 来源.风格 === 'swahili')) {
    // 彩纹小帽
    画椭(p, cx, 24, 20, 11, (x, y) => ((x + y) % 6 < 2 ? 饰 : 帽));
  } else {
    // 露发
    画椭(p, cx, 24, 21, 13, (x, y, nx) => shade(发, 1.12 - Math.abs(nx) * 0.25 + ((x + y) % 5 === 0 ? 0.08 : 0)));
    填矩(p, cx - 18, 28, 5, 16, 发);
    填矩(p, cx + 13, 28, 5, 16, 发);
  }

  // 8. 身份小道具（酒馆举杯 / 掌柜算盘）
  if (来源.身份 === '酒保') {
    填矩(p, cx + 22, 92, 12, 14, hex('#c49844'));
    填矩(p, cx + 24, 90, 8, 4, hex('#f3ebd6'));
  }

  描边(p);
  const url = toUrl(p);
  立绘缓存.set(键, url);
  return url;
}
