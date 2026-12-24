// 室内背景（320×180）与 NPC 半身立绘（96×128 原画 → 384×512 墨线水彩平滑输出）绘制引擎
import { PixCore, clamp01, hex, pick, rng, type RGB, type Ramp } from '../../art/pixcore.ts';
import { 地域主题 } from './主题.ts';
import { 画女像 } from './女像.ts';
import { INK, mix, mkRamp, shade, 填矩, 平滑放大, 水彩带, 水彩挑, 画椭, 精描边 } from './像素笔.ts';
import type { 身份型, 背景来源, 表情型, 风格型, 时辰型, 立绘来源 } from './类型.ts';

const 背景缓存 = new Map<string, string>();
const 立绘缓存 = new Map<string, string>();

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

/** 将 96×128 立绘经两次 EPX 边缘感知墨线平滑放大至 384×512，与 1280×720 手绘水彩室内融为一体 */
function toPortraitUrl(p: PixCore): string {
  return toUrl(平滑放大(平滑放大(p)));
}

function 填梯(p: PixCore, x0: number, y0: number, w: number, h: number, r: Ramp, v0: number, v1: number, band = 0.45): void {
  for (let y = y0; y < y0 + h; y++) {
    const t = h <= 1 ? 0 : (y - y0) / (h - 1);
    const v = v0 + (v1 - v0) * t;
    for (let x = x0; x < x0 + w; x++) p.put(x, y, pick(r, v, x, y, band));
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
  填矩(p, x - 3, y - 2, w + 6, h + 5, 梁色[0]!);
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
        if (Math.abs(px - (x + w * 0.65)) < 1 && t < 0.72) c = hex('#2c1c12');
      } else if (时辰 === 'night' && rnd() > 0.992) {
        c = hex('#fff2c6');
      }
      p.put(px, py, c);
    }
  }
  if (型 === '格窗' || 型 === '障子') {
    for (let gx = x; gx <= x + w; gx += 7) 填矩(p, gx, y, 1, h, 梁色[1]!);
    for (let gy = y; gy <= y + h; gy += 7) 填矩(p, x, gy, w, 1, 梁色[1]!);
  } else if (型 === '铅格') {
    for (let gx = x + 6; gx < x + w; gx += 8) 填矩(p, gx, y, 1, h, 梁色[0]!);
    for (let gy = y + 6; gy < y + h; gy += 9) 填矩(p, x, gy, w, 1, 梁色[0]!);
  } else if (型 === '花雕窗') {
    for (let gy = y + 4; gy < y + h; gy += 5) {
      for (let gx = x + 2; gx < x + w - 2; gx += 5) {
        填矩(p, gx, gy, 2, 2, 梁色[1]!);
      }
    }
  } else {
    填矩(p, x + Math.floor(w / 2), y, 2, h, 梁色[1]!);
    填矩(p, x, y + Math.floor(h * 0.55), w, 2, 梁色[1]!);
  }
  填矩(p, x - 4, y + h, w + 8, 4, 梁色[2]!);
  填矩(p, x - 4, y + h + 3, w + 8, 1, 梁色[0]!);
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
          c = seam ? r[0]! : pick(r, 0.45 + ((bx * 7 + row * 13) % 5) * 0.08, x, y, 0.35);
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
          const pat = u === 0 || v === 0 ? 0 : Math.abs(u - 9) + Math.abs(v - 9) < 4 ? 3 : 2;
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
            c = border ? r[3]! : dia < 5 ? r[2]! : dia < 8 ? r[0]! : r[1]!;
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
          const seam = Math.abs((dx + 400) % 18) < 1;
          c = seam ? r[0]! : pick(r, 0.42 + ((plank * 11) % 7) * 0.06 + Math.sin(y * 0.5 + plank) * 0.05, x, y, 0.35);
          break;
        }
      }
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
    填矩(p, x + 2, y + 3, w - 4, h - 3, 主);
    填矩(p, x + 3, y + 1, w - 6, 3, shade(主, 1.2));
    填矩(p, x + 2, y + 5, w - 4, 2, shade(主, 1.35));
  } else if (种类 === 1) {
    填矩(p, x, y + h - 4, w, 4, 主);
    填矩(p, x + 1, y + h - 8, w - 2, 4, shade(主, 1.18));
    填矩(p, x + 2, y + h - 11, w - 4, 3, hex('#e5dac0'));
  } else {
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

  填梯(p, 0, 0, 320, yFloor, 墙, 0.45, 0.85, 0.5);
  填梯(p, 0, yDado, 320, yFloor - yDado, 护, 0.72, 0.25, 0.45);
  填矩(p, 0, yDado - 2, 320, 3, 梁[2]!);
  填矩(p, 0, yDado + 1, 320, 1, 梁[0]!);
  填矩(p, 0, yFloor - 3, 320, 3, 梁[0]!);

  if (题.屋顶型 === '拱顶') {
    for (let x = 0; x < 320; x++) {
      const arch = Math.floor(14 + Math.abs(Math.sin((x / 160) * Math.PI)) * 14);
      填矩(p, x, 0, 1, arch, 梁[0]!);
      p.put(x, arch, 梁[2]!);
    }
  } else if (题.屋顶型 === '梁椽') {
    填梯(p, 0, 0, 320, 16, 梁, 0.15, 0.55, 0.4);
    for (let x = 18; x < 320; x += 38) {
      填矩(p, x, 0, 8, 22, 梁[0]!);
      填矩(p, x + 2, 0, 4, 20, 梁[1]!);
    }
    填矩(p, 0, 16, 320, 5, 梁[1]!);
    填矩(p, 0, 20, 320, 2, 梁[0]!);
  } else {
    填梯(p, 0, 0, 320, 14, 梁, 0.2, 0.55, 0.35);
    填矩(p, 0, 13, 320, 3, 梁[0]!);
  }

  画地板(p, yFloor, 题);

  for (const cx of [10, 74, 238, 302]) {
    填矩(p, cx, 14, 10, yFloor - 14, 梁[0]!);
    填矩(p, cx + 2, 14, 5, yFloor - 14, 梁[1]!);
    填矩(p, cx + 2, 14, 2, yFloor - 14, 梁[2]!);
    填矩(p, cx - 2, yFloor - 6, 14, 6, 梁[0]!);
  }

  const 海景 = 来源.功能 === '船厂';
  画窗(p, 28, 32, 38, 46, 题.窗型, 梁, 饰, 时辰, 海景, rnd);
  画窗(p, 256, 32, 38, 46, 题.窗型, 梁, 饰, 时辰, 海景, rnd);

  if (来源.功能 === '商铺') {
    填矩(p, 92, 26, 136, 78, 梁[0]!);
    填矩(p, 96, 30, 128, 70, mix(梁[1]!, INK, 0.45));
    const 货们 = 来源.货类 && 来源.货类.length ? 来源.货类 : ['农产', '手工', '特产'];
    for (let row = 0; row < 3; row++) {
      const sy = 30 + row * 23;
      填矩(p, 94, sy + 20, 132, 3, 梁[2]!);
      for (let col = 0; col < 6; col++) {
        const 货类 = 货们[(row * 6 + col) % 货们.length]!;
        画货色(p, 101 + col * 20, sy + 5, 14, 15, 货类, 来源.种子 + row * 11 + col * 5, 饰);
      }
    }
    填矩(p, 122, 19, 76, 11, 梁[0]!);
    填矩(p, 124, 21, 72, 7, 织);
    填矩(p, 48, 102, 224, 28, 梁[0]!);
    填矩(p, 46, 98, 228, 6, 梁[2]!);
    填矩(p, 52, 108, 216, 18, 护[1]!);
    for (let x = 68; x < 260; x += 36) 填矩(p, x, 108, 2, 18, 梁[0]!);
    填矩(p, 108, 95, 16, 4, hex('#ede0c4'));
    填矩(p, 198, 91, 2, 8, hex('#d4a238'));
    填矩(p, 191, 91, 16, 2, hex('#d4a238'));
  } else if (来源.功能 === '酒馆') {
    填矩(p, 90, 28, 140, 62, 梁[0]!);
    填矩(p, 94, 32, 132, 54, mix(梁[0]!, INK, 0.3));
    for (let row = 0; row < 2; row++) {
      const sy = 50 + row * 22;
      填矩(p, 92, sy, 136, 3, 梁[2]!);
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
    if (来源.子类 === '酒') {
      for (const tx of [20, 274]) {
        填矩(p, tx, 92, 24, 28, hex('#5a3922'));
        填矩(p, tx - 1, 97, 26, 2, hex('#2c2e33'));
        填矩(p, tx - 1, 111, 26, 2, hex('#2c2e33'));
      }
    }
    填矩(p, 62, 102, 196, 26, 梁[0]!);
    填矩(p, 58, 97, 204, 6, 梁[2]!);
    填矩(p, 66, 108, 188, 16, 护[1]!);
    for (const tx of [18, 250]) {
      填矩(p, tx, 132, 52, 6, 梁[2]!);
      填矩(p, tx + 6, 138, 6, 20, 梁[0]!);
      填矩(p, tx + 40, 138, 6, 20, 梁[0]!);
      填矩(p, tx + 16, 125, 7, 7, 来源.子类 === '咖啡' ? hex('#e8e4da') : hex('#c89c52'));
    }
  } else if (来源.功能 === '客栈') {
    填矩(p, 96, 30, 128, 56, 梁[0]!);
    填矩(p, 100, 34, 120, 48, 墙[1]!);
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 6; col++) {
        填矩(p, 108 + col * 18, 40 + row * 14, 6, 9, hex('#d9a84e'));
        填矩(p, 110 + col * 18, 38 + row * 14, 2, 2, INK);
      }
    }
    填矩(p, 116, 22, 88, 10, 织);
    填矩(p, 66, 102, 188, 26, 梁[0]!);
    填矩(p, 62, 98, 196, 5, 梁[2]!);
    填矩(p, 150, 93, 18, 5, hex('#e8dec4'));
  } else if (来源.功能 === '船厂') {
    填矩(p, 106, 28, 108, 52, 梁[0]!);
    填矩(p, 110, 32, 100, 44, hex('#dcc99a'));
    填矩(p, 122, 42, 34, 18, hex('#6c8b64'));
    填矩(p, 166, 48, 26, 16, hex('#6c8b64'));
    for (let x = 112; x < 206; x += 6) p.put(x, 52, hex('#8c3024'));
    填矩(p, 58, 104, 204, 24, 梁[0]!);
    填矩(p, 54, 100, 212, 6, hex('#8d653a'));
    填矩(p, 120, 90, 80, 10, hex('#5a3920'));
    填矩(p, 159, 68, 2, 24, hex('#5a3920'));
    填矩(p, 146, 70, 26, 14, hex('#ede4ce'));
    for (let i = 0; i < 4; i++) 填矩(p, 16 + i * 2, 122 + i * 7, 38, 6, i % 2 ? hex('#8b6036') : hex('#6b4626'));
    填矩(p, 268, 20, 3, 64, hex('#b08d58'));
    填矩(p, 260, 84, 18, 14, hex('#8c6b3a'));
  } else if (来源.功能 === '货栈') {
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
    for (let i = 0; i < 3; i++) {
      画椭(p, 114 + i * 16, 116, 11, 8, (_x, _y, nx, ny) => pick(mkRamp(['#6b5536', '#9a7e50', '#c4aa76']), 0.68 - (nx + ny) * 0.25, _x, _y));
    }
  } else if (来源.功能 === '钱庄') {
    填矩(p, 96, 30, 128, 56, 梁[0]!);
    填矩(p, 100, 34, 120, 48, 护[0]!);
    for (let i = 0; i < 4; i++) 填矩(p, 110 + i * 28, 42, 20, 32, hex('#8d7248'));
    填矩(p, 58, 100, 204, 28, 梁[0]!);
    填矩(p, 54, 96, 212, 5, 梁[2]!);
    填矩(p, 18, 106, 36, 22, hex('#3a3d42'));
    填矩(p, 18, 114, 36, 2, hex('#d4a63c'));
    填矩(p, 33, 112, 6, 6, hex('#e5c15a'));
    for (let gx = 68; gx < 252; gx += 12) 填矩(p, gx, 66, 2, 30, hex('#c4983a'));
    填矩(p, 64, 66, 192, 3, hex('#a67c2c'));
  } else if (来源.功能 === '官署') {
    填矩(p, 102, 26, 116, 64, 梁[0]!);
    填矩(p, 108, 32, 104, 52, 织);
    填矩(p, 114, 38, 92, 40, mix(织, hex('#d9a944'), 0.25));
    画椭(p, 160, 58, 18, 14, () => hex('#d9a944'));
    画椭(p, 160, 58, 13, 9, () => 织);
    填矩(p, 74, 102, 172, 28, 梁[0]!);
    填矩(p, 70, 96, 180, 7, 梁[2]!);
    填矩(p, 128, 92, 24, 4, hex('#ede0c4'));
    填矩(p, 168, 90, 12, 6, hex('#b53924'));
  } else {
    填矩(p, 114, 24, 92, 74, 梁[0]!);
    填矩(p, 120, 30, 80, 64, mix(织, 梁[0]!, 0.35));
    画椭(p, 160, 58, 18, 22, (_x, _y, nx, ny) => mix(hex('#d4a23a'), hex('#fff0b5'), clamp01(1 - Math.hypot(nx, ny))));
    填矩(p, 84, 102, 152, 26, 梁[0]!);
    填矩(p, 80, 96, 160, 6, 饰);
    for (const cx of [104, 212]) {
      填矩(p, cx, 84, 4, 12, hex('#ede4ce'));
      填矩(p, cx + 1, 80, 2, 4, hex('#ffcf5e'));
    }
    填矩(p, 150, 88, 20, 8, hex('#c49638'));
  }

  画灯笼(p, 98, 28, 灯, 10);
  画灯笼(p, 222, 28, 灯, 10);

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

const 白麻 = 水彩带(['#8e806c', '#c7b89f', '#ede3cf', '#fbf6ea']);
const 金: RGB = hex('#dfa842');
const 亮金: RGB = hex('#f6d784');
const 暗金: RGB = hex('#8e6220');

/**
 * 1700 年代 12 地域男性掌柜/工匠/官吏半身像（96×128 原画，纯 Node 可导入）：
 * 真实肩袖结构、地域衣冠（马褂瓜皮帽、羽织月代头、假发三角帽与领巾、西欧斗篷、奥斯曼/印度层叠缠头巾、西非织锦披布）与手部持物。
 */
export function 画男像(
  风格: 风格型,
  身份: 身份型,
  种子: number,
  表情: 表情型,
  记号?: '老' | '疤',
): PixCore {
  const p = new PixCore(96, 128);
  const 题 = 地域主题[风格];
  const rnd = rng(种子);
  const 老 = 记号 === '老' || 身份 === '名士' || (身份 === '僧侣' && rnd() > 0.4);
  const cx = 48;

  const 肤 = 水彩带(题.肤色);
  const 肤暗 = 肤[2]!;
  const 底袍 = rnd() > 0.62 ? mix(hex(题.袍色[1]!), hex(题.织色), 0.42) : hex(题.袍色[1]!);
  const 袍主 = 老 ? mix(底袍, hex('#46484e'), 0.35) : 底袍;
  const 袍 = 水彩带([shade(袍主, 0.52), 袍主, mix(袍主, [245, 232, 210], 0.28)]);
  const 饰 = hex(题.饰色);
  const 饰带 = 水彩带([shade(饰, 0.56), 饰, mix(饰, [255, 238, 204], 0.3)]);
  const 帽主 = hex(题.帽色);
  const 帽带 = 水彩带([shade(帽主, 0.58), 帽主, mix(帽主, [250, 240, 220], 0.26)]);
  const 底发 = 老 ? hex('#96928a') : hex(题.发色);
  const 发带 = 水彩带([shade(底发, 0.58), 底发, mix(底发, [245, 224, 196], 0.22)]);

  const 西欧 = 风格 === 'english' || 风格 === 'french' || 风格 === 'northern';
  const 南欧 = 风格 === 'iberian' || 风格 === 'italian';
  const 缠头区 = 风格 === 'ottoman' || 风格 === 'arabian' || 风格 === 'indian';
  const 非洲 = 风格 === 'sahel' || 风格 === 'swahili';
  const 劳作 = 身份 === '船匠' || 身份 === '水手' || 身份 === '仓管' || 身份 === '酒保';
  const 假发 = 西欧 && !劳作 && 身份 !== '僧侣';

  // 肩袖宽度曲线：圆润肩头与自然垂落的双臂外轮廓（告别几何梯形）
  const 肩宽 = (y: number): number => {
    const t = Math.max(0, (y - 69) / 59);
    if (t < 0.19) return 11 + Math.sin((t / 0.19) * (Math.PI / 2)) * 18;
    return 29 + (t - 0.19) * 8.5;
  };

  // 1. 脑后发辫 / 假发后卷 / 斗篷后领
  if (风格 === 'chinese' && 身份 !== '僧侣') {
    for (let y = 62; y < 104; y++) {
      const qx = cx + 15 + Math.round((y - 62) * 0.14);
      填矩(p, qx, y, 3, 1, (y - 62) % 4 === 0 ? 发带[5]! : 发带[2]!);
    }
  }
  if (假发) {
    const 假发带 = 水彩带(['#7a6d5c', '#b8aa94', '#e5dac6']);
    for (const s of [-1, 1]) {
      for (let y = 34; y < 78; y++) {
        const curl = Math.sin(y * 0.55) * 1.4;
        const wx = cx + s * (19 + (y > 54 ? (y - 54) * 0.12 : 0)) + curl * 0.4;
        画椭(p, wx, y, 4.5, 3.2, (px, py, nx) => 水彩挑(假发带, 0.78 - nx * 0.18 - ((py >> 2) % 2 ? 0.12 : 0), px, py));
      }
    }
  }

  // 2. 粗壮自然脖颈与喉结暗影
  for (let y = 59; y < 75; y++) {
    const nw = 7.2 + Math.max(0, y - 66) * 0.5;
    for (let x = Math.ceil(cx - nw); x <= Math.floor(cx + nw); x++) {
      const nx = (x - cx) / nw;
      const underJaw = y < 66 ? (66 - y) * 0.05 : 0;
      p.put(x, y, 水彩挑(肤, 0.62 - nx * 0.16 - Math.abs(nx) * 0.14 - underJaw, x, y));
    }
  }

  // 3. 躯干与各地域 1700 年代衣袍结构
  for (let y = 69; y < 128; y++) {
    const 半 = 肩宽(y);
    for (let x = Math.ceil(cx - 半); x <= Math.floor(cx + 半); x++) {
      const nx = (x - cx) / 半;
      const fold = Math.abs(nx) > 0.52 ? Math.sin(nx * 10 + (y - 69) * 0.11) * 0.07 : 0;
      const v = 0.7 - nx * 0.15 - Math.abs(nx) * 0.34 - (y - 69) * 0.0025 + fold;
      p.put(x, y, 水彩挑(袍, v, x, y));
    }
    // 躯干与两袖分界衣褶暗线
    if (y > 88) {
      for (const s of [-1, 1]) {
        const ax = cx + s * 20;
        p.put(ax, y, shade(p.get(ax, y), 0.64));
        p.put(ax + s, y, shade(p.get(ax + s, y), 0.84));
      }
    }
  }

  if (西欧 || 南欧) {
    // 1700 西欧/南欧：亚麻白衬领巾（cravat / jabot）+ 背心（waistcoat）+ 排扣外衣；南欧加单肩斜披斗篷
    for (let y = 70; y < 128; y++) {
      const vw = Math.max(5, Math.min(13, 8 + (y - 70) * 0.11));
      for (let x = Math.ceil(cx - vw); x <= Math.floor(cx + vw); x++) {
        const nx = (x - cx) / vw;
        p.put(x, y, 水彩挑(饰带, 0.66 - nx * 0.14 - Math.abs(nx) * 0.22, x, y));
      }
      // 外套翻领镶边与铜扣
      const lx = Math.round(cx - vw - 1), rx = Math.round(cx + vw + 1);
      填矩(p, lx - 2, y, 3, 1, 袍[7]!);
      填矩(p, rx, y, 3, 1, 袍[3]!);
      if (y > 78 && (y - 78) % 7 === 0) {
        填矩(p, cx - 1, y, 2, 2, 金);
        p.put(rx + 2, y, 亮金);
      }
    }
    // 胸前层叠白亚麻领结（cravat）
    for (let y = 68; y < 92; y++) {
      const cw = y < 75 ? 9 - (y - 68) * 0.3 : Math.max(2.5, 7.5 - (y - 75) * 0.32);
      for (let x = Math.ceil(cx - cw); x <= Math.floor(cx + cw); x++) {
        const ripple = Math.sin((y - 68) * 0.9 + (x - cx) * 0.6) * 0.08;
        p.put(x, y, 水彩挑(白麻, 0.86 - Math.abs(x - cx) * 0.03 + ripple, x, y));
      }
    }
    if (南欧 && !劳作) {
      // 南欧（威尼斯/伊比利亚）左肩斜披暗红/深褐斗篷配铜扣，呼应 lorenzo 手绘风韵
      const 披 = 水彩带([ '#381418', '#6e242a', '#9c4244' ]);
      for (let y = 70; y < 128; y++) {
        const 半 = 肩宽(y);
        const edge = cx - 4 + Math.round((y - 70) * 0.24);
        for (let x = Math.ceil(cx - 半); x <= Math.min(Math.floor(cx + 半), edge); x++) {
          const u = (x - (cx - 半)) / Math.max(1, edge - (cx - 半));
          const pleat = Math.sin(u * 8 + y * 0.08) * 0.08;
          p.put(x, y, 水彩挑(披, 0.72 - u * 0.26 + pleat, x, y));
        }
      }
      画椭(p, cx - 5, 76, 2.6, 2.2, () => 亮金);
    }
  } else if (风格 === 'chinese') {
    // 清初闽南：立领白中衣 + 琵琶襟/右衽马褂或长衫 + 盘扣
    for (let y = 68; y < 76; y++) {
      for (let x = cx - 9; x <= cx + 9; x++) {
        p.put(x, y, y < 71 ? 水彩挑(肤, 0.65, x, y) : 水彩挑(白麻, 0.82 - Math.abs(x - cx) * 0.02, x, y));
      }
    }
    for (let y = 73; y < 77; y++) {
      for (let x = cx - 10; x <= cx + 10; x++) p.put(x, y, 袍[2]!);
    }
    if (!劳作) {
      // 商贾/官吏外罩缎面坎肩/马褂与一排金铜盘扣
      for (let y = 76; y < 128; y++) {
        for (let x = cx - 18; x <= cx + 18; x++) {
          const nx = (x - cx) / 18;
          p.put(x, y, 水彩挑(袍, 0.62 - nx * 0.12 - Math.abs(nx) * 0.2, x, y));
        }
        p.put(cx - 18, y, 饰带[5]!);
        p.put(cx + 18, y, 饰带[4]!);
        p.put(cx, y, 袍[1]!);
        if (y >= 80 && y <= 118 && (y - 80) % 8 === 0) {
          填矩(p, cx - 4, y, 9, 1, 金);
          填矩(p, cx - 1, y - 1, 2, 3, 亮金);
        }
      }
    } else {
      // 船匠/水手/掌柜斜襟短褐与布围腰
      for (let i = 0; i < 24; i++) {
        const y = 74 + i, x = cx - 6 + Math.round(i * 0.72);
        填矩(p, x, y, 2, 1, 白麻[6]!);
      }
    }
  } else if (风格 === 'japanese') {
    // 江户长崎：白小袖内领 + 交领和服 + 羽织（haori）与白色羽织纽
    for (let y = 70; y < 98; y++) {
      const d = Math.round((y - 70) * 0.42);
      for (let x = cx - 10 + d; x <= cx + 10 - d; x++) {
        p.put(x, y, y < 78 ? 水彩挑(肤, 0.68, x, y) : 白麻[7]!);
      }
      填矩(p, cx - 12 + d, y, 3, 1, 白麻[8]!);
      填矩(p, cx + 9 - d, y, 3, 1, 白麻[6]!);
    }
    if (!劳作) {
      const 羽 = 水彩带(['#1c2028', '#303644', '#4e5668']);
      for (let y = 73; y < 128; y++) {
        const 半 = 肩宽(y);
        for (let x = Math.ceil(cx - 半); x <= Math.floor(cx + 半); x++) {
          if (Math.abs(x - cx) < 10) continue;
          const nx = (x - cx) / 半;
          p.put(x, y, 水彩挑(羽, 0.66 - Math.abs(nx) * 0.3, x, y));
        }
        填矩(p, cx - 11, y, 2, 1, 羽[6]!);
        填矩(p, cx + 10, y, 2, 1, 羽[4]!);
      }
      // 胸前羽织纽白绳结
      填矩(p, cx - 9, 98, 19, 2, 白麻[7]!);
      填矩(p, cx - 2, 97, 4, 4, 白麻[8]!);
    }
    for (let y = 114; y < 124; y++) {
      for (let x = cx - 17; x <= cx + 17; x++) p.put(x, y, 水彩挑(饰带, 0.65 - Math.abs(x - cx) * 0.02, x, y));
    }
  } else if (缠头区) {
    // 奥斯曼/阿拉伯/莫卧儿：织金锦边长袍（kaftan / jama）叠搭细纹内衫与束腰阔带
    for (let y = 71; y < 128; y++) {
      const openW = 风格 === 'indian' ? Math.max(2, 9 - Math.floor((y - 71) * 0.25)) : Math.min(9, 4 + Math.floor((y - 71) * 0.12));
      for (let x = cx - openW; x <= cx + openW; x++) {
        const stripe = (x + cx) % 4 === 0 ? 0.1 : 0;
        p.put(x, y, y < 77 ? 水彩挑(肤, 0.66, x, y) : 水彩挑(白麻, 0.78 - Math.abs(x - cx) * 0.02 + stripe, x, y));
      }
      填矩(p, cx - openW - 2, y, 2, 1, y % 2 ? 亮金 : 金);
      填矩(p, cx + openW + 1, y, 2, 1, y % 2 ? 金 : 暗金);
    }
    for (let y = 110; y < 121; y++) {
      for (let x = cx - 19; x <= cx + 19; x++) {
        p.put(x, y, 水彩挑(饰带, 0.72 - Math.abs(x - cx) * 0.018 - Math.abs(y - 115) * 0.04, x, y));
      }
    }
  } else if (非洲) {
    // 黄金海岸阿坎/斯瓦希里：斜披肯特彩织长布或绣边长衫配金珠颈链
    for (let y = 74; y < 128; y++) {
      const 半 = 肩宽(y);
      const startX = 风格 === 'sahel' ? Math.ceil(cx - 半) : Math.ceil(cx - 半);
      for (let x = startX; x <= Math.floor(cx + 半); x++) {
        if (风格 === 'sahel' && x > cx + 8 && y < 86) {
          p.put(x, y, 水彩挑(肤, 0.64 - ((x - cx) / 半) * 0.2, x, y));
          continue;
        }
        const band = Math.floor((y - 74 + Math.round((x - cx) * 0.22)) / 6) % 3;
        const check = Math.floor((x + 96) / 6) % 2;
        const rUse = band === 0 ? 袍 : band === 1 ? (check ? 饰带 : 袍) : 白麻;
        const nx = (x - cx) / 半;
        p.put(x, y, 水彩挑(rUse, 0.72 - nx * 0.14 - Math.abs(nx) * 0.28, x, y));
      }
    }
    for (let i = -10; i <= 10; i++) {
      const ny = 77 - Math.round((i * i) / 18);
      填矩(p, cx + i, ny, 1, 2, i % 2 === 0 ? 亮金 : hex('#c83e2b'));
    }
  }

  // 工匠/酒保亚麻围裙（带柔和垂褶与皮挂带，告别死板大白块）
  if (劳作 && !非洲 && !缠头区) {
    for (let y = 94; y < 128; y++) {
      for (let x = cx - 15; x <= cx + 15; x++) {
        const pleat = Math.sin((x - cx) * 0.55) * 0.08;
        p.put(x, y, 水彩挑(白麻, 0.76 - Math.abs(x - cx) * 0.02 + pleat, x, y));
      }
    }
    填矩(p, cx - 15, 93, 31, 2, hex('#7d5c38'));
    for (const s of [-1, 1]) {
      for (let y = 73; y < 94; y++) 填矩(p, cx + s * 11 - 1, y, 2, 1, hex('#7d5c38'));
    }
  }

  // 4. 男士立体脸廓（方圆下颌、颧骨受光与双耳）
  const 脸半 = (y: number): number => {
    const ny = (y - 44) / 22;
    if (Math.abs(ny) > 1) return 0;
    const base = 18 * Math.sqrt(1 - ny * ny);
    // 太阳穴与腮部方正有骨相，下巴自然收拢
    return ny > 0.25 ? base * (1 - (ny - 0.25) * 0.16) : base;
  };
  for (let y = 22; y <= 66; y++) {
    const 半 = 脸半(y);
    for (let x = Math.ceil(cx - 半); x <= Math.floor(cx + 半); x++) {
      const nx = (x - cx) / 18;
      const ny = (y - 44) / 22;
      const browLight = Math.exp(-(((nx + 0.22) / 0.45) ** 2 + ((ny + 0.18) / 0.32) ** 2)) * 0.12;
      const jawShade = ny > 0.38 ? (ny - 0.38) * 0.22 : 0;
      p.put(x, y, 水彩挑(肤, 0.72 - nx * 0.16 - ny * 0.13 + browLight - jawShade, x, y));
    }
  }
  for (const s of [-1, 1]) {
    画椭(p, cx + s * 18, 46, 2.8, 4.8, () => (s < 0 ? 肤[5]! : 肤[3]!));
    p.put(cx + s * 18, 46, 肤暗);
  }

  if (表情 === '微醺') {
    for (const s of [-1, 1]) {
      画椭(p, cx + s * 10, 50, 4.8, 2.8, (x, y, nx, ny) =>
        mix(p.get(x, y), hex('#df5a48'), 0.46 * Math.max(0, 1 - Math.hypot(nx, ny))),
      );
    }
  }

  // 5. 骨相五官：剑眉、有神双眸、立体鼻梁与层次胡须（彻底告别方块鼻与黑三角口罩胡）
  const 眉色 = mix(底发, 肤[2]!, 0.12);
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 9; i++) {
      const lift = 表情 === '肃' ? Math.round((i - 4) * 0.28) : 表情 === '笑' ? -1 : 0;
      const arch = i >= 2 && i <= 6 ? -1 : 0;
      const by = 37 + lift + arch;
      const bx = cx + s * (3 + i);
      p.put(bx, by, i === 9 ? mix(眉色, 肤[4]!, 0.45) : 眉色);
      if (i <= 6) p.put(bx, by + 1, mix(眉色, 肤[3]!, 0.3));
    }
  }
  if (记号 === '疤') {
    for (let i = 0; i < 10; i++) {
      const sx = cx + 7 + Math.floor(i / 3), sy = 32 + i;
      p.put(sx, sy, hex('#8c4638'));
      p.put(sx + 1, sy, 肤[7]!);
    }
  }

  const 瞳 = 西欧 ? hex('#35566e') : hex('#382216');
  const 瞳亮 = mix(瞳, hex('#d9c49e'), 0.34);
  for (const s of [-1, 1]) {
    const ex = cx + s * 8;
    if (表情 === '笑' || 表情 === '微醺') {
      for (let i = -3; i <= 3; i++) {
        const ey = 44 - (Math.abs(i) < 2 ? 2 : Math.abs(i) < 3 ? 1 : 0);
        p.put(ex + i, ey, INK);
        p.put(ex + i, ey - 1, mix(INK, 肤[4]!, 0.6));
      }
    } else {
      填矩(p, ex - 3, 41, 7, 1, 肤暗);
      填矩(p, ex - 3, 43, 7, 3, hex('#f5efe4'));
      填矩(p, ex - 3, 42, 7, 1, INK);
      填矩(p, ex - 1, 43, 4, 3, 瞳);
      p.put(ex, 44, 瞳亮);
      填矩(p, ex, 43, 2, 2, INK);
      p.put(ex - 1, 43, hex('#ffffff'));
      p.put(ex - s * 3, 45, 肤[4]!);
    }
  }

  // 立体鼻梁高光 + 鼻翼微影（绝不用 2×6 黑方砖）
  for (let y = 43; y <= 50; y++) {
    p.put(cx - 1, y, 肤[7]!);
    p.put(cx + 1, y, mix(p.get(cx + 1, y), 肤暗, 0.35));
  }
  填矩(p, cx - 1, 51, 3, 1, 肤暗);
  p.put(cx - 2, 50, mix(肤暗, 肤[5]!, 0.4));
  p.put(cx + 2, 50, 肤暗);

  // 岁月的法令纹与额纹
  if (老) {
    for (let i = -6; i <= 6; i++) if (i % 4 !== 0) p.put(cx + i, 32, 肤暗);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) p.put(cx + s * (5 + Math.floor(i / 2)), 52 + i, 肤暗);
    }
  }

  // 嘴型（5 种表情清晰区分）
  const 唇 = mix(hex('#8c3c34'), 肤[3]!, 0.32);
  const 唇暗 = shade(唇, 0.68);
  if (表情 === '笑' || 表情 === '微醺') {
    for (let i = -4; i <= 4; i++) p.put(cx + i, 57 - (Math.abs(i) > 2 ? 1 : 0), 唇暗);
    填矩(p, cx - 3, 56, 7, 1, hex('#f3ece0'));
    填矩(p, cx - 2, 58, 5, 1, 唇);
  } else if (表情 === '谈') {
    画椭(p, cx, 57, 3.4, 2.3, () => 唇暗);
    填矩(p, cx - 2, 59, 5, 1, 唇);
  } else if (表情 === '肃') {
    填矩(p, cx - 4, 57, 9, 1, 唇暗);
    p.put(cx - 5, 58, 唇暗);
    p.put(cx + 5, 58, 唇暗);
    填矩(p, cx - 3, 58, 7, 1, 唇);
  } else {
    填矩(p, cx - 4, 57, 9, 1, 唇暗);
    填矩(p, cx - 3, 58, 7, 1, 唇);
  }

  // 层次胡须：八字须、山羊胡或络腮短髯（保留嘴部与脸颊过渡，带发丝明暗）
  const 须型: '无' | '八字' | '山羊' | '短髯' =
    风格 === 'japanese' && !老
      ? '无'
      : 风格 === 'chinese'
        ? 老 || 身份 === '掌柜' || 身份 === '账房' ? '山羊' : '无'
        : 缠头区 || 身份 === '船匠' || 身份 === '水手' || (身份 === '僧侣' && !南欧)
          ? '短髯'
          : 老 || 南欧 || rnd() > 0.45
            ? '八字'
            : '无';

  if (须型 !== '无') {
    for (const s of [-1, 1]) {
      for (let i = 1; i <= 6; i++) {
        const my = 54 + (i > 3 ? 1 : 0);
        p.put(cx + s * i, my, 发带[i % 2 ? 3 : 2]!);
        if (i <= 4) p.put(cx + s * i, my + 1, 发带[1]!);
      }
    }
    if (须型 === '山羊') {
      for (let y = 60; y < 68; y++) {
        const gw = Math.max(1, 3 - Math.floor((y - 60) * 0.35));
        for (let x = cx - gw; x <= cx + gw; x++) {
          const edge = Math.abs(x - cx) === gw || y >= 66;
          p.put(x, y, edge ? mix(发带[3]!, p.get(x, y), 0.42) : 发带[(x + y) % 2 ? 3 : 1]!);
        }
      }
    } else if (须型 === '短髯') {
      for (let y = 52; y <= 68; y++) {
        const 半 = y <= 65 ? 脸半(y) : Math.max(3, 10 - (y - 65) * 2.5);
        for (let x = Math.ceil(cx - 半); x <= Math.floor(cx + 半); x++) {
          const d = Math.abs(x - cx);
          // 留出脸颊高处与嘴唇呼吸区
          if (y < 59 && d < 12 - (y - 52) * 0.7) continue;
          if (y >= 55 && y <= 59 && d <= 5) continue;
          const tex = ((x * 3 + y * 2) % 5 === 0 ? 0.16 : 0) - (y > 63 ? 0.12 : 0);
          p.put(x, y, 水彩挑(发带, 0.36 - (x - cx) * 0.01 + tex, x, y));
        }
      }
    }
  }

  // 6. 1700 年代真实发式与地域冠帽（贴合头骨弧线，不再浮在头顶）
  if (缠头区) {
    // 层叠饱满的缠头巾（kavuk / imamah / pagri）：两侧包至太阳穴（y=36），中央露织锦帽芯与宝石扣
    const 巾色 = 风格 === 'indian' && rnd() > 0.4 ? 饰带 : 帽带;
    // 内层帽芯
    画椭(p, cx, 15, 11, 8, (x, y, nx) => 水彩挑(风格 === 'ottoman' ? 饰带 : 帽带, 0.66 - nx * 0.2, x, y));
    // 左右交叠缠布主冠
    画椭(p, cx, 24, 23.5, 13.5, (x, y, nx, ny) => {
      if (ny > 0.58 + Math.abs(nx) * 0.34) return null;
      const sideSign = x < cx ? 1 : -1;
      const fold = Math.sin((x - cx) * 0.32 * sideSign + y * 0.55) * 0.16;
      return 水彩挑(巾色, 0.78 - nx * 0.16 - ny * 0.12 + fold, x, y);
    });
    // 额前宝石羽扣（sarpech）
    画椭(p, cx, 25, 3.2, 4.2, (_x, _y, nx, ny) => (Math.hypot(nx, ny) < 0.55 ? 饰带[6]! : 亮金));
  } else if (风格 === 'japanese') {
    if (身份 === '僧侣') {
      // 僧侣圆顶或深色宗匠头巾
      画椭(p, cx, 25, 19.5, 11.5, (x, y, nx, ny) => (ny > 0.45 ? null : 水彩挑(帽带, 0.64 - nx * 0.2, x, y)));
    } else {
      // 江户月代头（chonmage）：自然U形微青剃额与额头衔接，两侧饱满黑鬓（bintsuke），顶冠短丁髻
      const 青皮 = mix(肤[6]!, hex('#8d9aa4'), 0.15);
      画椭(p, cx, 30, 20, 15.5, (x, y, nx) => {
        if (y > 32 && Math.abs(x - cx) < 15.5) return null;
        const inPate = ((x - cx) / 7.8) ** 2 + ((y - 25) / 8.5) ** 2 <= 1;
        if (inPate) return y >= 28 ? mix(青皮, 肤[6]!, (y - 27) * 0.22) : shade(青皮, 1 - Math.abs(nx) * 0.08);
        return 水彩挑(发带, 0.42 - Math.abs(nx) * 0.18 + Math.sin(x * 0.8) * 0.07, x, y);
      });
      // 顶冠向前折伏的紧凑丁髻与一点白元结
      画椭(p, cx, 17, 2.8, 4.5, (x, y, nx) => 水彩挑(发带, 0.52 - Math.abs(nx) * 0.2, x, y));
      填矩(p, cx - 2, 15, 5, 1, 白麻[8]!);
    }
  } else if (风格 === 'chinese') {
    if (身份 === '官吏') {
      // 清代红缨暖帽/凉帽
      for (let y = 14; y <= 31; y++) {
        const f = (y - 14) / 17;
        const hw = 4 + f * 22;
        for (let x = Math.round(cx - hw); x <= Math.round(cx + hw); x++) {
          const rim = y >= 28;
          p.put(x, y, rim ? 帽带[2]! : 水彩挑(饰带, 0.68 - ((x - cx) / hw) * 0.2, x, y));
        }
      }
      填矩(p, cx - 1, 10, 3, 4, 亮金);
    } else if (!劳作) {
      // 商贾/账房/掌柜：六合缎面瓜皮小帽配珊瑚/碧玉帽正
      画椭(p, cx, 27, 19.5, 12.5, (x, y, nx, ny) => {
        if (ny > 0.32) return null;
        const seam = Math.abs(x - cx) === 0 || Math.abs(Math.abs(x - cx) - 9) <= 0 ? -0.12 : 0;
        return 水彩挑(帽带, 0.56 - nx * 0.18 + seam, x, y);
      });
      填矩(p, cx - 19, 28, 39, 3, 帽带[1]!);
      画椭(p, cx, 14, 2.5, 2, () => hex('#c93b2b'));
      填矩(p, cx - 1, 28, 3, 3, hex('#7ec4ad'));
    } else {
      // 船匠/水手/酒保：青布包头巾或清初剃额
      画椭(p, cx, 28, 19.8, 13, (x, y, nx, ny) => {
        if (ny > 0.34 && Math.abs(x - cx) < 16) return null;
        const knot = Math.sin((x + y) * 0.45) * 0.08;
        return 水彩挑(袍, 0.66 - nx * 0.18 + knot, x, y);
      });
      画椭(p, cx + 15, 28, 3.5, 3, () => 袍[6]!);
    }
  } else if (西欧 || 南欧) {
    if (身份 === '僧侣' && 南欧) {
      // 修道士剃顶（tonsure）
      画椭(p, cx, 30, 19.5, 14, (x, y) => {
        if (y < 25 || (y > 31 && Math.abs(x - cx) < 15.5)) return null;
        return 水彩挑(发带, 0.46, x, y);
      });
    } else if (劳作) {
      // 水手/工匠：羊毛针织软帽（Monmouth cap）与额前碎发
      for (const s of [-1, 1]) 填矩(p, cx + s * 16 - 1, 30, 3, 11, 发带[3]!);
      画椭(p, cx, 25, 20.5, 12.5, (x, y, nx, ny) => (ny > 0.35 ? null : 水彩挑(饰带, 0.66 - nx * 0.2, x, y)));
      填矩(p, cx - 19, 27, 39, 4, 饰带[2]!);
    } else if (风格 === 'northern' || 南欧) {
      // 阿姆斯特丹/威尼斯/里斯本：宽檐毡帽配金扣帽带（南欧行商插羽饰）
      if (!假发) {
        for (const s of [-1, 1]) {
          for (let y = 30; y < 56; y++) 填矩(p, cx + s * 17 - 2, y, 4, 1, 发带[3]!);
        }
      }
      画椭(p, cx, 19, 17, 10, (x, y, nx) => 水彩挑(帽带, 0.62 - nx * 0.22, x, y));
      填矩(p, cx - 16, 24, 33, 3, 饰带[5]!);
      填矩(p, cx - 2, 24, 4, 3, 亮金);
      画椭(p, cx, 28, 28, 4.2, (x, y, nx) => 水彩挑(帽带, 0.48 - nx * 0.18, x, y));
      if (南欧) {
        for (let i = 0; i < 14; i++) {
          const fx = cx - 12 - i, fy = 23 - Math.round(Math.sin(i / 4) * 5);
          填矩(p, fx, fy, 2, 3, i % 3 === 0 ? 白麻[7]! : 饰带[6]!);
        }
      }
    } else {
      // 英法绅商/官吏：金边翻檐三角帽（tricorne）
      画椭(p, cx, 20, 16, 9, (x, y, nx) => 水彩挑(帽带, 0.58 - nx * 0.2, x, y));
      for (let x = cx - 26; x <= cx + 26; x++) {
        const u = (x - cx) / 26;
        const topY = Math.round(17 + 7 * (1 - u * u) - 3 * Math.cos(u * Math.PI));
        const botY = Math.round(29 - 2.5 * u * u);
        for (let y = topY; y <= botY; y++) {
          p.put(x, y, y === topY ? 亮金 : y === topY + 1 ? 金 : 水彩挑(帽带, 0.42 - u * 0.16, x, y));
        }
      }
    }
  } else {
    // 西非/东非：几何织纹圆顶帽（kufi / kofia）或紧贴短卷发
    画椭(p, cx, 30, 19.5, 14, (x, y, nx) => {
      if (y > 31 && Math.abs(x - cx) < 15.8) return null;
      return 水彩挑(发带, 0.35 + ((x * 3 + y * 2) % 4 === 0 ? 0.14 : 0) - Math.abs(nx) * 0.1, x, y);
    });
    if (!劳作 || 风格 === 'swahili') {
      画椭(p, cx, 23, 19.5, 10.5, (x, y, nx, ny) => {
        if (ny > 0.42) return null;
        const geo = (Math.abs(x - cx) + y) % 5 < 2;
        return 水彩挑(geo ? 饰带 : 帽带, 0.74 - nx * 0.18, x, y);
      });
      填矩(p, cx - 19, 26, 39, 2, 金);
    }
  }

  // 7. 带真实前臂、袖口与手指的身份道具（绝不悬空飘方块！）
  const 画右手 = (hx: number, hy: number) => {
    // 右小臂衣袖从右下自然抬向手腕
    for (let i = 0; i < 18; i++) {
      const sy = hy + 3 + i;
      const sx = hx + 3 + Math.round(i * 0.35);
      for (let w = -5; w <= 5; w++) {
        p.put(sx + w, sy, i < 3 ? 白麻[7]! : 水彩挑(袍, 0.62 - w * 0.04, sx + w, sy));
      }
    }
    画椭(p, hx, hy, 5.4, 4.2, (px, py, nx) => 水彩挑(肤, 0.72 - nx * 0.16, px, py));
    for (let f = -2; f <= 2; f += 2) p.put(hx - 3, hy + f, 肤暗);
  };

  if (身份 === '酒保') {
    const mx = cx + 21;
    if (缠头区) {
      // 黄铜长嘴咖啡壶（dallah）
      const 铜 = 水彩带(['#6e4816', '#bf8c32', '#f2cf78']);
      画椭(p, mx, 102, 7.5, 7.5, (px, py, nx) => 水彩挑(铜, 0.76 - nx * 0.32, px, py));
      填矩(p, mx - 2, 90, 5, 7, 铜[5]!);
      填矩(p, mx - 1, 87, 3, 3, 亮金);
      for (let i = 0; i < 6; i++) 填矩(p, mx - 8 - Math.floor(i / 2), 100 - i, 2, 2, 铜[6]!);
      画右手(mx + 2, 111);
    } else {
      // 麦酒锡杯 / 瓷酒盅
      const 杯 = 水彩带(['#5d626a', '#9aa0a8', '#dce0e4']);
      for (let y = 92; y < 109; y++) {
        for (let i = -6; i <= 6; i++) p.put(mx + i, y, 水彩挑(杯, 0.76 - i * 0.05, mx + i, y));
      }
      填矩(p, mx + 6, 95, 3, 9, 杯[3]!);
      画椭(p, mx, 91, 6.8, 3, () => hex('#fcf6e6'));
      画右手(mx + 1, 111);
    }
  } else if (身份 === '掌柜' || 身份 === '账房') {
    const bx = cx + 19;
    if (风格 === 'chinese' || 风格 === 'japanese') {
      // 红木算盘
      填矩(p, bx - 8, 95, 17, 13, hex('#4a2816'));
      填矩(p, bx - 6, 97, 13, 9, hex('#24140c'));
      填矩(p, bx - 6, 100, 13, 1, hex('#8c5832'));
      for (let col = -5; col <= 5; col += 2) {
        p.put(bx + col, 98, 亮金);
        p.put(bx + col, 102, 金);
        p.put(bx + col, 104, 金);
      }
    } else {
      // 羊皮账册与羽毛笔/黄铜小秤
      const 革 = 水彩带(['#422415', '#754428', '#a66b44']);
      for (let y = 93; y < 110; y++) {
        for (let i = -7; i <= 7; i++) p.put(bx + i, y, 水彩挑(革, 0.7 - i * 0.04, bx + i, y));
      }
      填矩(p, bx - 6, 92, 13, 2, 白麻[7]!);
      填矩(p, bx - 1, 95, 2, 13, 金);
    }
    画右手(bx + 1, 111);
  } else if (身份 === '船匠' || 身份 === '水手') {
    const tx = cx + 20;
    // 黄铜单筒望远镜或船匠分规
    const 镜 = 水彩带(['#6a4a1c', '#b58434', '#ebd07e']);
    for (let i = 0; i < 18; i++) {
      const px = tx - 5 + Math.floor(i * 0.55), py = 91 + i;
      for (let w = -2; w <= 2; w++) p.put(px + w, py, i % 6 === 0 ? 亮金 : 水彩挑(镜, 0.72 - w * 0.14, px + w, py));
    }
    画右手(tx + 2, 110);
  } else if (身份 === '官吏' || 身份 === '名士') {
    const sx = cx + 19;
    // 火漆封缄公文卷轴
    for (let y = 93; y < 110; y++) {
      for (let i = -3; i <= 3; i++) p.put(sx + i, y, 水彩挑(白麻, 0.86 - i * 0.06, sx + i, y));
    }
    画椭(p, sx, 101, 2.5, 2.5, () => hex('#b82e24'));
    画右手(sx + 2, 110);
  }

  精描边(p);
  return p;
}

export function 取立绘图(来源: 立绘来源, 表情: 表情型): string {
  if (来源.方式 === '图片') {
    return 来源.表情图?.[表情] ?? 来源.址;
  }
  const 键 = `${来源.风格}|${来源.身份}|${来源.女 ? '女' : ''}|${来源.记号 ?? ''}|${来源.种子}|${表情}`;
  const 存 = 立绘缓存.get(键);
  if (存) return 存;

  const 原画 = 来源.女
    ? 画女像(来源.风格, 来源.身份, 来源.种子, 表情, 来源.记号 === '老')
    : 画男像(来源.风格, 来源.身份, 来源.种子, 表情, 来源.记号);
  const url = toPortraitUrl(原画);
  立绘缓存.set(键, url);
  return url;
}
