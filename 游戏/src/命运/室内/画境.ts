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
 * 1700 年代 14 地域男性掌柜/工匠/官吏半身像（96×128 原画，纯 Node 可导入）：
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
  // 朝鲜平民穿白、浅青，琉球平民穿黄褐或蓝灰的芭蕉布；官服和僧衣另有定色（凭一般知识画，没有逐件查出处）
  const 朝 = 风格 === 'korean';
  const 琉 = 风格 === 'ryukyuan';
  const 东海 = 朝 || 琉;
  const 换染 = 东海 && rng(种子 + 77)() > (朝 ? 0.66 : 0.5);
  const 东海色 = 身份 === '官吏' ? (朝 ? '#2f628c' : '#285a6c') : 身份 === '僧侣' ? (朝 ? '#918f89' : '#35323a') : 朝 ? (换染 ? '#b4cbc6' : '#e0d9c7') : 换染 ? '#637d92' : '#a98a4c';
  // 北美人穿素色呢外套，牧师穿黑；望加锡人穿短衣，念经人穿白（凭一般知识画，没有逐件查出处）。另开一串随机数，别的地域不受影响
  const 北美 = 风格 === 'newworld';
  const 南洋 = 风格 === 'malay';
  const 另 = rng(种子 + 77);
  const 挑 = (表: readonly string[]) => 表[Math.floor(另() * 表.length)]!;
  const 新袍 = 北美
    ? 身份 === '僧侣' ? '#2a292d' : 身份 === '官吏' ? '#3c4a5e' : 挑(['#5f5646', '#4a5661', '#6c4b3a', '#4f5844'])
    : 南洋
      ? 身份 === '僧侣' ? '#ded7c4' : 身份 === '官吏' ? '#74242a' : 挑(['#7a3a30', '#33565a', '#434668', '#80602e'])
      : '';
  const 袍主 = 新袍 ? (老 && 身份 !== '僧侣' ? mix(hex(新袍), hex('#5e5e60'), 0.16) : hex(新袍)) : 东海 ? (老 && !['官吏', '僧侣'].includes(身份) ? mix(hex(东海色), hex('#6a665e'), 0.07) : hex(东海色)) : 老 ? mix(底袍, hex('#46484e'), 0.35) : 底袍;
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
  const 假发 = (西欧 && !劳作 && 身份 !== '僧侣') || (北美 && 身份 === '官吏');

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

  // 朝鲜、琉球共用的右衽交领：看画的人眼里，右边那条襟压在左边上面，斜到左下
  const 画交襟 = (底: number, 宽: number, 领: Ramp, 白: number) => {
    const 斜 = 16 / (底 - 69);
    const 襟 = (s: number, y0: number, 到: number) => {
      for (let y = y0; y <= 到; y++) {
        const x0 = Math.round(cx + s * (10 - (y - 69) * 斜));
        for (let i = 0; i < 白 + 宽 + 1; i++) p.put(x0 + s * i, y, i < 白 ? 白麻[s > 0 ? 8 : 6]! : i === 白 + 宽 ? 领[0]! : 水彩挑(领, 0.66 - s * 0.1 - i * 0.03, x0 + s * i, y));
      }
    };
    for (let y = 69; y <= 底; y++) {
      const 半 = 10 - (y - 69) * 斜;
      for (let x = Math.ceil(cx - 半); x <= Math.floor(cx + 半); x++) p.put(x, y, y < 76 ? 水彩挑(肤, 0.62 - (76 - y) * 0.02, x, y) : 白麻[y === 76 ? 5 : 7]!);
    }
    襟(-1, 69, 69 + Math.ceil(10.5 / 斜));
    襟(1, 69, 底);
  };
  // 僧人的袈裟：从看画人右边的肩头斜搭到左下，一格一格拼缝
  const 画袈裟 = (料: Ramp, 缝: RGB) => {
    for (let y = 70; y < 128; y++) {
      const 半 = 肩宽(y);
      for (let x = Math.ceil(cx - 半); x <= Math.floor(cx + 半); x++) {
        const d = x - cx + (y - 70) * 0.62;
        if (d < 13) continue;
        const 格 = Math.floor(d) % 9 === 4 || (y + Math.floor(d / 9) * 5) % 13 === 0;
        p.put(x, y, d < 15 ? 缝 : 格 ? 料[2]! : 水彩挑(料, 0.7 - ((x - cx) / 半) * 0.24 + Math.sin(d * 0.35) * 0.05, x, y));
      }
    }
  };
  if (朝) {
    if (身份 === '官吏') {
      // 团领官服：圆领口露一线白中衣，胸前仙鹤补子，角带横在补子下面
      for (let x = cx - 12; x <= cx + 12; x++) {
        const y0 = Math.round(77 - ((x - cx) / 12) ** 2 * 8);
        for (let y = 69; y < y0 - 1; y++) p.put(x, y, 水彩挑(肤, 0.58, x, y));
        填矩(p, x, y0 - 1, 1, 2, 白麻[8]!);
        for (let i = 1; i <= 4; i++) p.put(x, y0 + i, i === 4 ? 袍[1]! : 水彩挑(袍, 0.86 - (x - cx) * 0.012, x, y0 + i));
      }
      const 蓝 = 水彩带(['#142338', '#20395a', '#35587e']);
      for (let y = 85; y <= 105; y++) {
        for (let x = cx - 12; x <= cx + 12; x++) {
          const 框 = y === 85 || y === 105 || Math.abs(x - cx) === 12;
          const 浪 = y > 99 && (y + Math.round(Math.sin((x - cx) * 0.9) * 1.2)) % 2 === 0;
          p.put(x, y, 框 ? (x < cx ? 亮金 : 金) : 浪 ? hex('#7fb0b4') : 水彩挑(蓝, 0.6 - (x - cx) * 0.012, x, y));
        }
      }
      for (const [dx, dy, w] of [[-9, 88, 5], [4, 87, 6], [5, 96, 5], [-10, 96, 4]] as const) {
        填矩(p, cx + dx, dy, w, 1, hex('#c9583c'));
        填矩(p, cx + dx + 1, dy + 1, w - 1, 1, hex('#e0c06a'));
      }
      画椭(p, cx + 1, 93, 4.6, 2.2, () => 白麻[8]!);
      for (let i = 0; i < 5; i++) 填矩(p, cx - 3 - Math.floor(i / 2), 92 - i, 2, 1, 白麻[7]!);
      p.put(cx - 5, 87, hex('#c93b2b'));
      p.put(cx - 7, 88, 暗金);
      for (let i = 0; i < 6; i++) {
        填矩(p, cx + i - 1, 91 - i, 3, 1, 白麻[i > 3 ? 4 : 8]!);
        填矩(p, cx + 3 + i, 93 + Math.floor(i / 3), 2, 1, i > 3 ? INK : 白麻[7]!);
      }
      for (let i = 0; i < 5; i++) p.put(cx + 1 + Math.floor(i / 3), 95 + i, hex('#2a2a30'));
      for (let y = 111; y < 117; y++) {
        for (let x = cx - 22; x <= cx + 22; x++) {
          const 块 = (x - cx + 44) % 8;
          p.put(x, y, 块 < 5 && y > 111 && y < 116 ? (y === 112 ? 亮金 : 块 === 4 ? 暗金 : 金) : hex('#1c1a20'));
        }
      }
    } else if (身份 === '僧侣') {
      画交襟(99, 5, 水彩带(['#4e4d4a', '#77756f', '#a19e96']), 2);
      画袈裟(水彩带(['#5c1c18', '#98382a', '#c0604a']), hex('#d8a24a'));
    } else {
      // 白道袍（或短袄）：领口一道白领边，衣带在胸前打半个结，两条带尾垂下来
      const 领色 = mix(袍主, hex('#6f7f80'), 0.28);
      const 领 = 水彩带([shade(领色, 0.6), 领色, mix(领色, [255, 250, 238], 0.3)]);
      if (劳作) {
        const 背 = 水彩带(rnd() > 0.5 ? ['#2c3a46', '#4d6272', '#73899a'] : ['#40301e', '#6f5636', '#977a52']);
        for (let y = 72; y < 128; y++) {
          for (const s of [-1, 1]) {
            for (let i = 9; i <= 19; i++) {
              const x = cx + s * i;
              p.put(x, y, i === 9 || i === 19 ? 背[1]! : 水彩挑(背, 0.68 - s * 0.1 - (i - 9) * 0.02, x, y));
            }
          }
        }
      }
      画交襟(97, 4, 领, 3);
      const 带 = 劳作 ? 领 : 水彩带(['#22344a', '#3c5876', '#6484a2']);
      画椭(p, cx - 11, 97, 4.6, 2.4, (x, y, nx) => 水彩挑(带, 0.7 - nx * 0.2, x, y));
      for (const [dx, 到] of [[-9, 121], [-5, 125]] as const) {
        for (let y = 98; y < 到; y++) {
          const x = cx + dx + Math.floor((y - 98) / 14);
          for (let i = 0; i < 3; i++) p.put(x + i, y, i === 2 ? 带[1]! : 水彩挑(带, 0.74 - i * 0.14, x + i, y));
        }
      }
      填矩(p, cx - 8, 95, 5, 5, 带[5]!);
      填矩(p, cx - 8, 99, 5, 1, 带[1]!);
      if (劳作) {
        for (let y = 115; y < 120; y++) for (let x = cx - 19; x <= cx + 19; x++) if (Math.abs(x - cx + 6) > 4) p.put(x, y, 水彩挑(领, 0.6 - (x - cx) * 0.012, x, y));
      } else {
        // 胸下系一根丝绦，穗子垂在右边
        for (let x = cx - 20; x <= cx + 20; x++) {
          p.put(x, 107, 饰带[x % 2 ? 6 : 4]!);
          p.put(x, 108, 饰带[1]!);
        }
        for (const [dx, 到] of [[5, 119], [9, 123]] as const) {
          for (let y = 108; y < 到; y++) p.put(cx + dx, y, 饰带[y % 2 ? 6 : 3]!);
          for (let y = 到; y < Math.min(128, 到 + 6); y++) 填矩(p, cx + dx - 1, y, 3, 1, 饰带[y === 到 ? 7 : 4]!);
        }
      }
    }
  } else if (琉) {
    if (身份 === '僧侣') {
      画交襟(101, 5, 水彩带(['#16151a', '#28262d', '#454250']), 3);
      画袈裟(水彩带(['#5e3c16', '#9a6a2c', '#c69450']), hex('#e2c074'));
    } else {
      // 芭蕉布：平民织细条或“井”字飞白，官员素面
      const 纹 = 身份 === '官吏' ? 0 : rnd() > 0.5 ? 1 : 2;
      const 纹色 = 换染 ? hex('#e6e2d2') : hex('#5c3a20');
      for (let y = 71; 纹 && y < 128; y++) {
        const 半 = 肩宽(y) - 1;
        for (let x = Math.ceil(cx - 半); x <= Math.floor(cx + 半); x++) {
          const a = x + 96, b = y + (Math.floor(a / 11) % 2) * 5, u = a % 11, v = b % 11;
          const 中 = 纹 === 1 ? a % 7 === 3 : (u > 2 && u < 8 && (v === 4 || v === 6)) || (v > 2 && v < 8 && (u === 4 || u === 6));
          if (中) p.put(x, y, mix(p.get(x, y), 纹色, 纹 === 1 ? 0.42 : 0.5));
        }
      }
      const 领主 = mix(袍主, 身份 === '官吏' ? hex('#16222e') : hex('#3c2a1c'), 0.34);
      画交襟(105, 6, 水彩带([shade(领主, 0.6), 领主, mix(领主, [255, 240, 214], 0.24)]), 3);
      // 腰带系在身前：官员用织锦大带，平民用素布带，干活的人带子窄
      const 官 = 身份 === '官吏' || 身份 === '名士';
      const 腰 = 官 ? 水彩带(['#7c4c14', '#c08c30', '#e8c266']) : 换染 ? 水彩带(['#4c1c20', '#8c3a3c', '#b8645c']) : 水彩带(['#1e2a42', '#3a5072', '#647ea0']);
      const y0 = 劳作 ? 111 : 108, 高 = 官 ? 13 : 劳作 ? 6 : 10;
      for (let y = y0; y < y0 + 高; y++) {
        for (let x = cx - 21; x <= cx + 21; x++) {
          const 花 = 官 && (Math.abs(((x + 96) % 8) - 4) + Math.abs(((y - y0) % 8) - 4)) === 2;
          p.put(x, y, y === y0 || y === y0 + 高 - 1 ? 腰[1]! : 花 ? hex('#a8342c') : 水彩挑(腰, 0.72 - ((x - cx) / 21) * 0.16, x, y));
        }
      }
      for (const s of [-1, 1]) {
        画椭(p, cx + s * 6, y0 + 高 / 2 - 0.5, 6, 高 / 2 + 1, (x, y, nx, ny) => (Math.hypot(nx, ny) > 0.84 ? 腰[1]! : 水彩挑(腰, 0.82 - s * 0.12 - ny * 0.2, x, y)));
        for (let y = y0 + 高 - 1; y < 128; y++) {
          for (let i = -2; i <= 2; i++) p.put(cx + s * 4 + i, y, Math.abs(i) === 2 ? 腰[1]! : 水彩挑(腰, 0.7 - i * 0.08, cx + s * 4 + i, y));
        }
      }
      填矩(p, cx - 2, y0, 5, 高, 腰[4]!);
      填矩(p, cx - 2, y0, 1, 高, 腰[7]!);
      填矩(p, cx + 3, y0, 1, 高, 腰[1]!);
      if (劳作) {
        // 肩头搭一条蓝条手巾
        for (let y = 72; y < 98; y++) {
          for (let x = cx - 21; x <= cx - 14; x++) p.put(x, y, y === 97 ? 白麻[2]! : y > 88 && y % 3 === 0 ? hex('#4a6a92') : 水彩挑(白麻, 0.84 - (x - cx + 21) * 0.03, x, y));
        }
      }
    }
  }

  // 望加锡的大格子布：宽条套细线，纱笼、搭肩布、头巾都用它
  const 格布 = (底: Ramp, 副: Ramp, 线: RGB, 块 = 9) => (x: number, y: number, v: number): RGB => {
    const a = (x + 96) % 块, b = y % 块;
    if (a === 0 || b === 0) return mix(线, 底[2]!, Math.max(0, 0.62 - v) * 0.9);
    return 水彩挑(a < 块 / 2 !== b < 块 / 2 ? 副 : 底, v, x, y);
  };
  const 望布 = 格布(
    水彩带(另() > 0.5 ? ['#4e1a18', '#8e342a', '#bc6450'] : ['#1c2c44', '#36527a', '#6684a8']),
    水彩带(另() > 0.5 ? ['#341216', '#5c2428', '#8a4a48'] : ['#20242c', '#3c4450', '#667080']),
    身份 === '官吏' ? hex('#e6bc58') : hex('#e2d3a8'),
  );
  if (北美) {
    if (身份 === '僧侣') {
      // 牧师：黑袍一排小扣，颈下垂两片白领带
      for (let y = 74; y < 128; y++) {
        p.put(cx, y, 袍[0]!);
        for (const s of [-1, 1]) p.put(cx + s * (12 + Math.floor((y - 74) / 9)), y, 袍[s < 0 ? 6 : 1]!);
        if (y > 94 && y % 6 === 0) 填矩(p, cx + 2, y, 2, 2, 袍[8]!);
      }
      for (let y = 67; y < 73; y++) for (let x = cx - 10; x <= cx + 10; x++) p.put(x, y, 水彩挑(白麻, 0.9 - (x - cx) * 0.014 - (y === 72 ? 0.3 : 0), x, y));
      for (const s of [-1, 1]) {
        for (let y = 72; y < 92; y++) {
          const w = 5 + Math.floor((y - 72) / 6);
          for (let i = 1; i <= w; i++) p.put(cx + s * i, y, y === 91 || i === w ? 白麻[3]! : 水彩挑(白麻, 0.94 - i * 0.02 - (s > 0 ? 0.08 : 0), cx + s * i, y));
        }
      }
    } else if (身份 === '官吏') {
      // 呢外套敞着，里头一件背心，白领巾打结垂下来
      const 背 = 水彩带(['#4a3a22', '#8a7040', '#bca468']);
      for (let y = 70; y < 128; y++) {
        const w = Math.round(9 + (y - 70) * 0.08);
        for (let x = cx - w; x <= cx + w; x++) p.put(x, y, x === cx ? 背[2]! : 水彩挑(背, 0.7 - ((x - cx) / w) * 0.16, x, y));
        if (y > 92 && y % 6 === 0) 填矩(p, cx + 1, y, 2, 2, hex('#e4dcc4'));
        for (const s of [-1, 1]) {
          填矩(p, s < 0 ? cx - w - 3 : cx + w + 1, y, 3, 1, 袍[s < 0 ? 7 : 5]!);
          p.put(cx + s * (w + 4), y, 袍[1]!);
          if (y > 80 && y % 9 < 2) 填矩(p, cx + s * (w + 2) - 1, y, 2, 1, hex(y % 9 ? '#8c8a80' : '#cfccc0'));
        }
      }
      for (let y = 67; y < 98; y++) {
        const w = y < 74 ? 9 - (y - 67) * 0.4 : 3.4 + (y - 74) * 0.13;
        for (let x = Math.ceil(cx - w); x <= Math.floor(cx + w); x++) p.put(x, y, y === 97 ? 白麻[3]! : 水彩挑(白麻, 0.9 - Math.abs(x - cx) * 0.03 + Math.sin((x - cx) * 1.4) * 0.07 - (y === 75 ? 0.3 : 0), x, y));
      }
    } else if (劳作) {
      // 做活的人：短呢褂敞着，里头亚麻衬衫；水手系花领巾，别的人围一条皮围裙
      for (let y = 69; y < 128; y++) {
        const w = Math.round(9 + (y - 69) * 0.06), 肉 = 69 + 10 - y;
        for (let x = cx - w; x <= cx + w; x++) p.put(x, y, Math.abs(x - cx) < 肉 * 0.7 ? 水彩挑(肤, 0.6, x, y) : 水彩挑(白麻, 0.8 - ((x - cx) / w) * 0.12 - ((x - cx + 40) % 6 === 0 && y > 82 ? 0.16 : 0), x, y));
        for (const s of [-1, 1]) {
          填矩(p, s < 0 ? cx - w - 2 : cx + w + 1, y, 2, 1, 袍[s < 0 ? 7 : 4]!);
          p.put(cx + s * (w + 3), y, 袍[1]!);
        }
      }
      if (身份 === '水手') {
        const 巾 = 水彩带(['#6a1e1c', '#aa3a30', '#d4705a']);
        for (let y = 86; y < 124; y += 5) for (let x = cx - 9; x <= cx + 9; x++) p.put(x, y, mix(p.get(x, y), hex('#3f5c86'), 0.72));
        for (let y = 69; y < 77; y++) {
          const w = 11 - Math.max(0, y - 74) * 2;
          for (let x = cx - w; x <= cx + w; x++) p.put(x, y, (x + y * 2 + 96) % 7 === 0 ? 白麻[7]! : 水彩挑(巾, 0.7 - (x - cx) * 0.02 - (y === 72 ? 0.16 : 0), x, y));
        }
        for (const s of [-1, 1]) for (let i = 0; i < 11; i++) 填矩(p, cx + s * (1 + Math.floor(i / 3)) - 1, 78 + i, 3, 1, 巾[i === 10 ? 1 : s < 0 ? 6 : 4]!);
        填矩(p, cx - 2, 76, 5, 4, 巾[5]!);
      } else {
        const 皮 = 水彩带(['#442a16', '#7c5230', '#aa7c4c']);
        for (const s of [-1, 1]) for (let y = 72; y < 90; y++) 填矩(p, cx + s * (9 + Math.floor((y - 72) / 8)) - 1, y, 2, 1, 皮[2]!);
        for (let y = 90; y < 128; y++) {
          const w = y < 106 ? 13 : 19;
          for (let x = cx - w; x <= cx + w; x++) p.put(x, y, Math.abs(x - cx) === w || y === 90 ? 皮[1]! : 水彩挑(皮, 0.74 - ((x - cx) / w) * 0.2 + Math.sin((x - cx) * 0.5) * 0.05 - (y === 92 && (x + 96) % 3 !== 0 ? 0.24 : 0), x, y));
        }
        for (let x = cx - 20; x <= cx + 20; x++) 填矩(p, x, 106, 1, 2, 皮[1]!);
        填矩(p, cx - 8, 114, 17, 1, 皮[1]!);
        if (身份 === '船匠') for (const [dx, 高, 色] of [[-5, 7, '#c89c5c'], [0, 5, '#a8743c'], [4, 8, '#d8b274']] as const) { 填矩(p, cx + dx, 114 - 高, 3, 高, hex(色)); 填矩(p, cx + dx, 114 - 高, 3, 1, hex('#6a4420')); } // 围裙兜里插着凿子
      }
    } else {
      // 素呢外套一排扣子扣到底，脖子下平铺一块白方领，两根细领绳
      for (let y = 80; y < 128; y++) {
        p.put(cx + 1, y, 袍[1]!);
        p.put(cx, y, 袍[7]!);
        if (y > 90 && y % 7 === 0) { 填矩(p, cx - 3, y, 2, 2, hex('#c2b698')); p.put(cx - 2, y + 1, hex('#7c7058')); }
      }
      for (let y = 68; y < 88; y++) {
        const w = Math.min(18, 9 + (y - 68) * 0.8);
        for (let x = Math.ceil(cx - w); x <= Math.floor(cx + w); x++) {
          const 缝 = Math.max(0, (y - 72) * 0.13);
          if (y > 73 && Math.abs(x - cx) < 缝) continue;
          p.put(x, y, y === 87 || (y > 73 && Math.abs(x - cx) < 缝 + 1) ? 白麻[3]! : y === 70 ? 白麻[4]! : 水彩挑(白麻, 0.94 - ((x - cx) / w) * 0.12 - Math.abs(x - cx) * 0.006, x, y));
        }
        if (y === 87) for (let x = cx - 17; x <= cx + 17; x++) p.put(x, 88, 袍[1]!);
      }
      for (const s of [-1, 1]) { for (let i = 0; i < 12; i++) p.put(cx + s * (1 + Math.floor(i / 5)), 75 + i, 白麻[s < 0 ? 5 : 3]!); 填矩(p, cx + s * 3 - 1, 87, 2, 3, 白麻[7]!); }
    }
  } else if (南洋) {
    const 赤膊 = 身份 === '水手' || 身份 === '船匠';
    // 肩头搭一幅叠好的格子布
    const 搭布 = (s: number, 到: number) => {
      for (let y = 70; y < 到; y++) {
        for (let i = 0; i <= 11; i++) {
          const x = cx + s * (11 + i);
          if (y < 70 + i * 0.5) continue;
          p.put(x, y, i === 0 || i === 11 || y === 到 - 1 ? hex('#2a1414') : 望布(x, y, 0.76 - i * 0.02 - (i === 5 ? 0.2 : 0)));
        }
      }
    };
    if (劳作) {
      // 船工赤膊，或穿一件短袖短衣；晒黑的肩膀和胳膊露着
      for (let y = 69; y < 128; y++) {
        const 半 = 肩宽(y);
        for (let x = Math.ceil(cx - 半); x <= Math.floor(cx + 半); x++) {
          const nx = (x - cx) / 半, 臂 = Math.abs(x - cx) > 19;
          if (!赤膊 && !(臂 && y > 96)) continue;
          const 胸 = 臂 ? 0 : Math.exp(-(((Math.abs(x - cx) - 9) / 7) ** 2 + ((y - 86) / 7) ** 2)) * 0.1;
          p.put(x, y, 水彩挑(肤, 0.66 - nx * 0.14 - Math.abs(nx) * 0.26 + 胸 - (y - 69) * 0.001, x, y));
        }
        if (y > 86) for (const s of [-1, 1]) p.put(cx + s * 20, y, 肤[0]!);
      }
      if (赤膊) {
        for (const s of [-1, 1]) {
          for (let i = 3; i < 15; i++) { p.put(cx + s * i, 75 + Math.floor(i / 6), 肤[7]!); p.put(cx + s * i, 76 + Math.floor(i / 6), 肤[3]!); }
          for (let i = 3; i < 15; i++) p.put(cx + s * i, 95 - Math.floor((i - 3) ** 2 / 34), 肤[2]!);
        }
        for (let y = 80; y < 108; y++) p.put(cx, y, 肤[y < 97 ? 3 : 2]!);
        搭布(1, 100);
      } else {
        for (let y = 69; y < 84; y++) { const w = 6 - (y - 69) * 0.4; for (let x = Math.ceil(cx - w); x <= Math.floor(cx + w); x++) p.put(x, y, 水彩挑(肤, 0.6, x, y)); for (const s of [-1, 1]) 填矩(p, Math.round(cx + s * (w + 1)) - (s < 0 ? 1 : 0), y, 2, 1, 袍[s < 0 ? 7 : 2]!); }
        for (const s of [-1, 1]) for (let i = 20; i < 40; i++) if (p.alpha(cx + s * i, 96)) p.put(cx + s * i, 96, 袍[0]!);
      }
    } else {
      // 短外衣：窄领口开到胸前，一排圆扣；肩头搭一幅格子布
      const 边 = 身份 === '官吏' ? 水彩带(['#8a5e18', '#d8a63c', '#f6dc8c']) : 身份 === '僧侣' ? 白麻 : 饰带;
      for (let y = 69; y < 106; y++) {
        const w = Math.max(0, 7 - (y - 69) * 0.42);
        for (let x = Math.ceil(cx - w); x <= Math.floor(cx + w); x++) p.put(x, y, 水彩挑(肤, 0.62 - (x - cx) * 0.02, x, y));
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) p.put(Math.round(cx + s * (w + 1)) + s * i, y, i === 2 ? 边[1]! : 边[s < 0 ? 7 : 5]!);
        if (y > 86 && y % 6 === 0) 画椭(p, cx, y, 1.6, 1.6, (_x, _y, nx, ny) => (nx + ny < 0 ? 亮金 : 金));
      }
      if (身份 === '官吏') for (const s of [-1, 1]) for (let y = 74; y < 106; y += 1) if (y % 5 < 2) p.put(cx + s * (12 + (y % 2)), y, 边[6]!);
      if (身份 !== '官吏') 搭布(身份 === '客栈主' ? -1 : 1, 身份 === '僧侣' ? 118 : 104);
      if (身份 === '僧侣') 搭布(-1, 118);
    }
    // 腰带以下是格子纱笼
    const 腰 = 身份 === '官吏' ? 水彩带(['#8a5e18', '#d8a63c', '#f6dc8c']) : 水彩带(['#6a5a34', '#b8a468', '#e4d6a4']);
    for (let y = 107; y < 128; y++) {
      const w = 19 + (y - 107) * 0.05;
      for (let x = Math.ceil(cx - w); x <= Math.floor(cx + w); x++) p.put(x, y, y < 113 ? (y === 112 ? 腰[1]! : 水彩挑(腰, 0.78 - ((x - cx) / w) * 0.18 - ((x + y) % 7 === 0 ? 0.16 : 0), x, y)) : 望布(x, y, 0.72 - ((x - cx) / w) * 0.2 - (Math.abs(x - cx - 4) < 1 ? 0.24 : 0)));
    }
    if (身份 === '官吏') {
      // 头领的短剑斜插在腰带里：弯角柄、金箍，鞘头横着一块木托
      const 角 = 水彩带(['#8a744c', '#d8c89c', '#f8f0da']), 鞘 = 水彩带(['#2e180c', '#6a3c1e', '#a06a3c']), 边 = hex('#22100e');
      for (let i = 0; i < 21; i++) {
        const x = cx - 14 - Math.floor(i * 0.3);
        填矩(p, x - 3, 107 + i, 7, 1, 边);
        填矩(p, x - 2, 107 + i, 5, 1, i % 7 === 5 ? 金 : 鞘[4]!);
        p.put(x - 2, 107 + i, i % 7 === 5 ? 亮金 : 鞘[7]!);
      }
      画椭(p, cx - 12, 105, 10, 3.6, () => 边);
      画椭(p, cx - 12, 105, 9, 2.6, (x, y, nx, ny) => 水彩挑(鞘, 0.84 - nx * 0.2 - ny * 0.24, x, y));
      // 柄：一截直的，到头往外弯成鸟头样
      const 柄 = (粗: number, 色: (x: number, y: number, w: number) => RGB) => {
        for (let i = 0; i < 12; i++) { const x = cx - 11 + Math.round(i * 0.2); for (let w = -粗; w <= 粗; w++) p.put(x + w, 100 - i, 色(x + w, 100 - i, w / 粗)); }
        画椭(p, cx - 11, 87, 粗 + 3.4, 粗 + 1, (x, y, nx, ny) => 色(x, y, nx * 0.7 + ny * 0.5));
      };
      柄(3, () => 边);
      柄(2, (x, y, w) => 水彩挑(角, 0.78 - w * 0.22, x, y));
      填矩(p, cx - 15, 99, 8, 4, 边);
      填矩(p, cx - 14, 100, 6, 1, 亮金);
      填矩(p, cx - 14, 101, 6, 1, 金);
      填矩(p, cx - 14, 102, 6, 1, 暗金);
    }
  }

  // 工匠/酒保亚麻围裙（带柔和垂褶与皮挂带，告别死板大白块）
  if (劳作 && !非洲 && !缠头区 && !东海 && !北美 && !南洋) {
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
  const 须型: '无' | '八字' | '山羊' | '短髯' = 北美
    ? (身份 === '船匠' || 身份 === '水手') && 另() > 0.35
      ? '短髯'
      : '无'
    : 南洋
    ? 老 || 身份 === '僧侣'
      ? '山羊'
      : 另() > 0.45
        ? '八字'
        : '无'
    : 东海
    ? 身份 === '僧侣'
      ? '无'
      : 老 || (!劳作 && 身份 !== '客栈主')
        ? '山羊'
        : rnd() > 0.5
          ? '八字'
          : '无'
    : 风格 === 'japanese' && !老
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
  } else if (北美) {
    if (身份 === '官吏') {
      // 官吏只戴假发：当中一道头路，两边一卷一卷
      const 卷 = 水彩带(['#7a6d5c', '#b8aa94', '#e5dac6']);
      画椭(p, cx, 31, 21.5, 17.5, (x, y, nx) => {
        const d = Math.abs(x - cx);
        if (y > 28 + d * 0.16 && d < 15.5) return null;
        return d < 1 && y < 28 ? 卷[1]! : 水彩挑(卷, 0.72 - nx * 0.18 + Math.sin(d * 0.7 + y * 0.5) * 0.12 - (d < 3 ? 0.1 : 0), x, y);
      });
    } else {
      // 自己的头发，齐到耳下
      const 长 = 身份 === '僧侣' ? 62 : 劳作 ? 46 : 56;
      for (const s of [-1, 1]) for (let y = 28; y < 长; y++) for (let i = -3; i <= 2; i++) if (!(y > 长 - 3 && Math.abs(i) > 1)) p.put(cx + s * (18 + (y > 48 ? 1 : 0)) + i, y, 水彩挑(发带, 0.46 + Math.sin(y * 0.35 + i) * 0.1 - s * 0.06, cx + s * 18 + i, y));
      if (身份 === '僧侣') {
        // 头发当中分开，头顶一只黑布小帽
        画椭(p, cx, 30, 20, 15, (x, y) => (y > 27 + Math.abs(x - cx) * 0.4 && Math.abs(x - cx) < 16 ? null : 水彩挑(发带, 0.48 + Math.sin((x - cx) * 0.8) * 0.08, x, y)));
        画椭(p, cx, 23, 17.5, 10.5, (x, y, nx, ny) => (ny > 0.1 ? null : 水彩挑(帽带, 0.58 - nx * 0.2, x, y)));
        for (let x = cx - 17; x <= cx + 17; x++) p.put(x, 24, 帽带[1]!);
      } else if (劳作) {
        // 毛线帽：一道道竖罗纹，翻一圈厚边
        const 线 = 水彩带([['#4e1a16', '#8c342a', '#bc6450'], ['#1c2e44', '#365474', '#6484a2'], ['#3a3a2c', '#66664c', '#939272']][Math.floor(另() * 3)]!);
        画椭(p, cx, 22, 19.5, 14, (x, y, nx, ny) => (ny > 0.42 ? null : 水彩挑(线, 0.7 - nx * 0.22 - ((x - cx + 60) % 4 === 0 ? 0.2 : 0) - (y % 3 === 0 ? 0.05 : 0), x, y)));
        for (let y = 24; y < 31; y++) for (let x = cx - 20; x <= cx + 20; x++) if (!((y === 24 || y === 30) && Math.abs(x - cx) === 20)) p.put(x, y, y === 30 ? 线[1]! : 水彩挑(线, 0.82 - ((x - cx) / 20) * 0.2 - ((x + y + 96) % 3 === 0 ? 0.18 : 0), x, y));
        画椭(p, cx + 2, 8, 3.4, 2.8, (x, y, nx) => 水彩挑(线, 0.84 - nx * 0.2, x, y));
      } else {
        const 毡 = 水彩带([['#141210', '#2c2622', '#544c44'], ['#2e2216', '#584430', '#86704e'], ['#202428', '#40464c', '#6c747a']][Math.floor(另() * 3)]!);
        if (另() > 0.45) {
          // 宽檐毡帽：平顶矮筒，只系一根细带
          for (let y = 9; y < 27; y++) { const w = 13.5 + (y - 9) * 0.14 - (y === 9 ? 2 : 0); for (let x = Math.ceil(cx - w); x <= Math.floor(cx + w); x++) p.put(x, y, y > 22 && y < 26 ? (y === 23 ? hex('#a89a7c') : hex('#6e6048')) : 水彩挑(毡, 0.66 - ((x - cx) / w) * 0.24 + (y < 12 ? 0.12 : 0), x, y)); }
          画椭(p, cx, 28, 33, 4.6, (x, y, nx, ny) => 水彩挑(毡, 0.6 - nx * 0.2 - ny * 0.24, x, y));
        } else {
          // 素三角帽：檐边不镶金，只有一道呢边
          画椭(p, cx, 20, 16, 9, (x, y, nx) => 水彩挑(毡, 0.6 - nx * 0.2, x, y));
          for (let x = cx - 27; x <= cx + 27; x++) {
            const u = (x - cx) / 27, 上 = Math.round(16 + 7 * (1 - u * u) - 3 * Math.cos(u * Math.PI)), 下 = Math.round(29.5 - 3 * u * u);
            for (let y = 上; y <= 下; y++) p.put(x, y, y <= 上 + 1 ? 毡[7]! : 水彩挑(毡, 0.46 - u * 0.18, x, y));
          }
        }
      }
    }
  } else if (南洋) {
    画椭(p, cx, 30, 19.6, 14, (x, y, nx) => (y > 30 && Math.abs(x - cx) < 16 ? null : 水彩挑(发带, 0.4 - Math.abs(nx) * 0.14 + Math.sin((x - cx) * 0.9 + y * 0.3) * 0.08, x, y)));
    for (const s of [-1, 1]) for (let y = 30; y < 41; y++) 填矩(p, cx + s * 17 - 1, y, 3, 1, 发带[3]!);
    if (身份 === '僧侣') {
      // 念经人：白布小圆帽
      画椭(p, cx, 22, 18.8, 13, (x, y, nx, ny) => (ny > 0.42 ? null : 水彩挑(白麻, 0.88 - nx * 0.18 - (Math.abs(x - cx) % 9 === 4 ? 0.1 : 0), x, y)));
      for (let y = 24; y < 29; y++) for (let x = cx - 19; x <= cx + 19; x++) p.put(x, y, y === 28 ? 白麻[2]! : 水彩挑(白麻, 0.84 - ((x - cx) / 19) * 0.18 - ((x + y + 96) % 4 === 0 ? 0.14 : 0), x, y));
    } else {
      // 头巾：叠成一道宽边绕头一圈，侧边翘起一个尖角；船工的只松松缠一道，露出头顶
      const 高 = 劳作 ? 22 : 13;
      for (let x = cx - 20; x <= cx + 20; x++) {
        const u = (x - cx) / 20, 底 = Math.round(29 - (1 - u * u) * 2), 尖 = 劳作 ? 0 : Math.max(0, 1 - Math.abs(x - cx - 9) / 7) * 10, 顶 = Math.round(高 + u * u * (劳作 ? 1 : 5) - 尖);
        for (let y = 顶; y <= 底; y++) p.put(x, y, y === 顶 || y === 底 ? hex('#2a1214') : y >= 底 - 2 && !劳作 ? (身份 === '官吏' ? (y === 底 - 2 ? 亮金 : 金) : 饰带[6]!) : 望布(x, y + Math.round(u * 5), 0.8 - u * 0.2 - ((y - 顶 + Math.round(u * 6) + 60) % 6 === 0 ? 0.2 : 0)));
      }
      if (劳作) {
        画椭(p, cx + 18, 25, 4, 3.4, (x, y, nx) => 望布(x, y, 0.86 - nx * 0.2));
        for (let i = 0; i < 10; i++) 填矩(p, cx + 19 + Math.floor(i / 3), 27 + i, 3, 1, i === 9 ? hex('#2a1214') : 望布(cx + 19 + Math.floor(i / 3), 27 + i, 0.7));
      } else for (let i = 0; i < 12; i++) p.put(cx + 2 + Math.floor(i * 0.6), 24 - i, hex('#2a1214')); // 折痕
    }
  } else if (东海 && 身份 === '僧侣') {
    // 僧人剃净的头：头皮上一层淡青
    for (let y = 22; y < 34; y++) {
      const 半 = 脸半(y);
      for (let x = Math.ceil(cx - 半); x <= Math.floor(cx + 半); x++) p.put(x, y, mix(p.get(x, y), hex('#7f8d96'), Math.max(0, 0.34 - Math.max(0, y - 28) * 0.06)));
    }
  } else if (东海) {
    // 不剃头：头发全往上梳，两鬓贴着耳朵
    画椭(p, cx, 31, 19.8, 14.5, (x, y, nx) => {
      if (y > 29 + Math.max(0, Math.abs(x - cx) - 10) * 0.5 && Math.abs(x - cx) < 16.5) return null;
      return 水彩挑(发带, 0.44 - Math.abs(nx) * 0.16 + Math.sin((x - cx) * 0.9) * 0.08, x, y);
    });
    if (朝 && 身份 === '官吏') {
      // 黑纱帽：前低后高两层，左右伸出两只展翅
      for (const s of [-1, 1]) 画椭(p, cx + s * 27, 21, 9.5, 4.4, (x, y, nx, ny) => (Math.hypot(nx, ny) > 0.8 ? 帽带[1]! : 水彩挑(帽带, 0.62 - ny * 0.2 + ((x + y) % 2 ? 0.1 : 0), x, y)));
      画椭(p, cx, 15, 14.5, 11, (x, y, nx) => 水彩挑(帽带, 0.62 - nx * 0.22 + ((x + y) % 2 ? 0.05 : 0), x, y));
      画椭(p, cx, 23, 20, 8.5, (x, y, nx, ny) => (ny > 0.72 ? null : 水彩挑(帽带, 0.44 - nx * 0.2 - ny * 0.1 + ((x + y) % 2 ? 0.05 : 0), x, y)));
      for (let x = cx - 16; x <= cx + 16; x++) p.put(x, Math.round(15 + ((x - cx) / 16) ** 2 * 5), 帽带[7]!);
      填矩(p, cx - 19, 28, 39, 2, 帽带[1]!);
    } else if (朝 && 劳作) {
      // 头缠白布带，露出头顶的发髻
      画椭(p, cx, 11, 4.8, 6.5, (x, y, nx) => 水彩挑(发带, 0.52 - nx * 0.26, x, y));
      填矩(p, cx - 4, 15, 9, 2, 白麻[5]!);
      for (let x = cx - 20; x <= cx + 20; x++) {
        const y0 = Math.round(24 + ((x - cx) / 20) ** 2 * 3);
        for (let i = 0; i < 6; i++) p.put(x, y0 + i, i === 5 ? 白麻[2]! : 水彩挑(白麻, 0.88 - ((x - cx) / 20) * 0.16 - (i === 2 || (x + i * 3) % 13 === 0 ? 0.16 : 0), x, y0 + i));
      }
      画椭(p, cx + 17, 26, 3.6, 3, () => 白麻[6]!);
      for (let i = 0; i < 8; i++) 填矩(p, cx + 18 + Math.floor(i / 2), 28 + i, 3, 1, 白麻[i % 3 === 2 ? 4 : 7]!);
    } else if (朝) {
      // 黑笠：额上勒网巾，窄高的帽筒，宽平的薄檐，帽带系到颏下
      for (let y = 25; y < 32; y++) {
        for (let x = cx - 19; x <= cx + 19; x++) if (p.alpha(x, y)) p.put(x, y, (x + y) % 2 ? 帽带[1]! : mix(p.get(x, y), 帽带[1]!, 0.72));
      }
      for (const s of [-1, 1]) {
        for (let y = 30; y < 66; y++) {
          const x = Math.round(cx + s * (Math.max(5, 脸半(y)) - 1.4));
          p.put(x, y, 帽带[2]!);
        }
        for (let i = 0; i < 8; i++) p.put(cx + s * (8 - i), 65 + Math.floor(i / 2), 帽带[2]!);
      }
      for (let y = 3; y <= 25; y++) {
        const hw = 10.5 + (y - 3) * 0.12;
        for (let x = Math.ceil(cx - hw); x <= Math.floor(cx + hw); x++) p.put(x, y, y === 3 ? 帽带[7]! : y > 21 ? 帽带[1]! : 水彩挑(帽带, 0.62 - ((x - cx) / hw) * 0.26 + ((x + y) % 2 ? 0.07 : -0.03), x, y));
      }
      画椭(p, cx, 27, 39, 4.6, (x, y, nx, ny) => 水彩挑(帽带, 0.52 - nx * 0.22 - ny * 0.22 + ((x + (y >> 1)) % 2 ? 0.08 : 0), x, y));
      for (let x = cx - 34; x <= cx + 34; x++) p.put(x, Math.round(23.4 + ((x - cx) / 34) ** 2 * 2.6), 帽带[7]!);
      const 珠 = 身份 === '名士' || 身份 === '掌柜' ? hex('#c98a3a') : 帽带[3]!;
      for (let y = 69; y < 90; y++) 填矩(p, cx + 2 + Math.round(Math.sin(y * 0.2)), y, 2, 1, y % 3 ? 帽带[2]! : 珠);
    } else if (身份 === '官吏') {
      // 帕冠：扁圆的布帽，正面一层压一层斜裹；黄色，年长的紫色
      const 帕 = 老 ? 水彩带(['#3e2150', '#74498a', '#a67fb8']) : 水彩带(['#8c5f16', '#d3a032', '#f2d070']);
      画椭(p, cx, 19, 22, 12, (x, y, nx, ny) => {
        if (y < 10 || y > 28) return null;
        const 层 = (y - 10 + Math.floor((x - cx + 22) * 0.24)) % 5;
        return 水彩挑(帕, 0.76 - nx * 0.22 - ny * 0.08 - (层 === 0 ? 0.26 : 层 === 1 ? -0.1 : 0), x, y);
      });
      画椭(p, cx, 10, 17, 3.2, (x, y, nx) => 水彩挑(帕, 0.9 - nx * 0.16, x, y));
      for (let x = cx - 16; x <= cx + 16; x++) p.put(x, Math.round(13 - ((x - cx) / 16) ** 2 * 3), 帕[2]!);
      填矩(p, cx - 18, 28, 37, 1, 帕[0]!);
    } else {
      // 头顶偏一边挽个小髻，横插一根长簪；干活的人再扎一条手巾
      const 簪 = 劳作 ? 水彩带(['#6a4420', '#a87440', '#d2a468']) : 换染 ? 水彩带(['#7c8086', '#b8bcc0', '#eef0f0']) : 水彩带(['#8e6220', '#dfa842', '#f6d784']);
      画椭(p, cx - 6, 17, 7.5, 4.5, (x, y, nx) => 水彩挑(发带, 0.4 - nx * 0.18, x, y));
      for (let i = 0; i < 32; i++) 填矩(p, cx - 23 + i, 14 - Math.floor(i / 7), 1, 2, i % 5 === 0 ? 簪[7]! : 簪[4]!);
      画椭(p, cx - 24, 14, 2.8, 2.8, (_x, _y, nx, ny) => (Math.hypot(nx, ny) < 0.5 ? 簪[2]! : 簪[7]!));
      画椭(p, cx - 7, 10.5, 7, 6, (x, y, nx, ny) => (Math.abs(ny - nx * 0.4) < 0.12 ? 发带[1]! : 水彩挑(发带, 0.56 - nx * 0.24 - ny * 0.12 + Math.sin((x + y) * 0.9) * 0.07, x, y)));
      if (劳作) {
        const 巾 = 水彩带(rnd() > 0.5 ? ['#6e1c18', '#b43a2c', '#dc6c54'] : ['#8c5f16', '#cf9c34', '#eecb70']);
        for (let x = cx - 20; x <= cx + 20; x++) {
          const y0 = Math.round(23 + ((x - cx) / 20) ** 2 * 4);
          for (let i = 0; i < 5; i++) p.put(x, y0 + i, i === 4 ? 巾[1]! : 水彩挑(巾, 0.8 - ((x - cx) / 20) * 0.2 - (i === 2 ? 0.12 : 0), x, y0 + i));
        }
        画椭(p, cx + 18, 27, 3.4, 2.8, () => 巾[5]!);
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
  const 袖料 = 劳作 ? 肤 : 袍; // 望加锡船工光着胳膊
  const 画右手 = (hx: number, hy: number) => {
    // 右小臂衣袖从右下自然抬向手腕
    for (let i = 0; i < 18; i++) {
      const sy = hy + 3 + i;
      const sx = hx + 3 + Math.round(i * 0.35);
      for (let w = -5; w <= 5; w++) {
        p.put(sx + w, sy, 南洋 ? (Math.abs(w) === 5 ? 袖料[1]! : 水彩挑(袖料, 0.64 - w * 0.04, sx + w, sy)) : i < 3 ? 白麻[7]! : 水彩挑(袍, 0.62 - w * 0.04, sx + w, sy));
      }
    }
    画椭(p, hx, hy, 5.4, 4.2, (px, py, nx) => 水彩挑(肤, 0.72 - nx * 0.16, px, py));
    for (let f = -2; f <= 2; f += 2) p.put(hx - 3, hy + f, 肤暗);
  };

  if (身份 === '酒保') {
    const mx = cx + 21;
    if (南洋) {
      // 椰壳长勺：半个椰壳，一根竹柄
      const 壳 = 水彩带(['#2c1a0e', '#66401f', '#9c6c3c']), 竹 = 水彩带(['#7c5c24', '#c09a4c', '#e6cc84']);
      for (let y = 88; y < 116; y++) for (let i = 0; i < 3; i++) p.put(mx + i, y, y % 9 === 0 ? 竹[2]! : 竹[7 - i * 2]!);
      画椭(p, mx + 1, 82, 9, 8, (x, y, nx, ny) => (ny < -0.1 ? null : 水彩挑(壳, 0.78 - nx * 0.3 - ny * 0.2, x, y)));
      画椭(p, mx + 1, 81.5, 9, 2.4, (_x, _y, nx, ny) => (Math.hypot(nx, ny) > 0.74 ? hex('#d8b880') : hex('#e8dcc0')));
      画右手(mx + 1, 110);
    } else if (缠头区) {
      // 黄铜长嘴咖啡壶（dallah）
      const 铜 = 水彩带(['#6e4816', '#bf8c32', '#f2cf78']);
      画椭(p, mx, 102, 7.5, 7.5, (px, py, nx) => 水彩挑(铜, 0.76 - nx * 0.32, px, py));
      填矩(p, mx - 2, 90, 5, 7, 铜[5]!);
      填矩(p, mx - 1, 87, 3, 3, 亮金);
      for (let i = 0; i < 6; i++) 填矩(p, mx - 8 - Math.floor(i / 2), 100 - i, 2, 2, 铜[6]!);
      画右手(mx + 2, 111);
    } else if (东海) {
      // 朝鲜白瓷酒瓶 / 琉球泡盛的褐陶瓶
      const 瓷 = 朝 ? 水彩带(['#8f9ca4', '#d6dedd', '#f8faf6']) : 水彩带(['#3c2416', '#744a2c', '#a87a50']);
      画椭(p, mx, 101, 7.6, 8, (px, py, nx) => 水彩挑(瓷, 0.76 - nx * 0.32, px, py));
      for (let y = 86; y < 96; y++) for (let i = -2; i <= 2; i++) p.put(mx + i, y, 水彩挑(瓷, 0.78 - i * 0.1, mx + i, y));
      填矩(p, mx - 3, 85, 7, 2, 瓷[8]!);
      if (琉) 填矩(p, mx - 7, 99, 14, 1, 瓷[2]!);
      画右手(mx + 1, 111);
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
  } else if (南洋 && (身份 === '掌柜' || 身份 === '账房' || 身份 === '名士')) {
    // 棕榈叶账册：一片片长叶条叠齐，两道线绳捆住
    const bx = cx + 18, 叶 = 水彩带(['#7c5c2c', '#c4a25c', '#eed79c']);
    for (let y = 94; y < 108; y++) {
      const 露 = y % 3 === 0 ? 1 : 0;
      for (let i = -11 + 露; i <= 11 - 露; i++) p.put(bx + i, y, y % 2 ? 叶[2]! : 水彩挑(叶, 0.8 - i * 0.016, bx + i, y));
    }
    for (let i = -9; i <= 9; i++) if (i % 3 !== 0) p.put(bx + i, 95, hex('#4a3018'));
    for (const i of [-6, 6]) 填矩(p, bx + i, 93, 2, 16, hex('#a03a2c'));
    画右手(bx + 2, 111);
  } else if (南洋 && 身份 === '僧侣') {
    // 念经人手里一串木珠
    for (let a = 0; a < 6.28; a += 0.42) 画椭(p, cx + 17 + Math.cos(a) * 7, 112 + Math.sin(a) * 9, 1.7, 1.7, (_x, _y, nx, ny) => (nx + ny < 0 ? hex('#b8783c') : hex('#6a3a18')));
    画右手(cx + 18, 104);
  } else if (南洋 && (身份 === '官吏' || 身份 === '水手')) {
    if (身份 === '水手') {
      // 一盘缆绳挎在手里
      const 绳 = 水彩带(['#6e5426', '#b08e4c', '#dcc084']);
      画椭(p, cx + 20, 101, 11, 13, (x, y, nx, ny) => { const e = Math.hypot(nx, ny); return e < 0.52 ? null : (Math.floor(e * 9) + ((x + y) >> 1)) % 3 === 0 ? 绳[1]! : 水彩挑(绳, 0.78 - nx * 0.22, x, y); });
      画右手(cx + 20, 112);
    }
  } else if (北美 && 身份 === '僧侣') {
    // 牧师抱一本黑皮书，书口是白的
    const bx = cx + 18;
    for (let y = 91; y < 111; y++) for (let i = -8; i <= 8; i++) p.put(bx + i, y, i > 6 ? 白麻[y % 2 ? 7 : 4]! : i === -8 || y === 91 || y === 110 ? 帽带[0]! : 水彩挑(帽带, 0.66 - i * 0.03, bx + i, y));
    填矩(p, bx - 5, 95, 9, 1, 暗金);
    填矩(p, bx - 5, 106, 9, 1, 暗金);
    画右手(bx + 2, 112);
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
    } else if (东海) {
      // 线装账本：蓝布皮，白签条，右边一溜线脚
      const 皮 = 朝 ? 水彩带(['#6e5626', '#b4924c', '#d8bc7c']) : 水彩带(['#1c2f4c', '#34537c', '#5c7ea6']);
      for (let y = 91; y < 110; y++) for (let i = -8; i <= 7; i++) p.put(bx + i, y, i === -8 ? 白麻[6]! : 水彩挑(皮, 0.74 - i * 0.03, bx + i, y));
      填矩(p, bx - 5, 93, 4, 11, 白麻[8]!);
      for (let y = 95; y < 103; y += 2) 填矩(p, bx - 4, y, 2, 1, INK);
      for (let y = 92; y < 110; y += 4) 填矩(p, bx + 4, y, 4, 1, hex('#c8452e'));
      填矩(p, bx + 4, 91, 1, 19, 皮[2]!);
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
  } else if ((东海 || 北美 || 南洋) && 身份 === '船匠') {
    // 木槌：硬木槌头，长柄握在手里
    const tx = cx + 20;
    const 木 = 水彩带(['#4a2e16', '#8a5c30', '#bc8c54']);
    for (let y = 94; y < 118; y++) for (let i = 0; i < 3; i++) p.put(tx + i, y, 木[6 - i * 2]!);
    for (let y = 86; y < 96; y++) for (let i = -8; i <= 10; i++) p.put(tx + i, y, Math.abs(i - 1) === 9 ? 木[1]! : 水彩挑(木, 0.76 - (y - 86) * 0.05 - (i === -5 || i === 7 ? 0.2 : 0), tx + i, y));
    画右手(tx + 2, 111);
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
    if (['chinese', 'japanese', 'korean', 'ryukyuan'].includes(风格)) {
      // 东亚的公文是折子：竖写几行墨字，左下角盖一方小印（当中一个红圆点会像面旗）
      for (const i of [3, 1, -1]) for (let y = 95; y < 107; y++) if ((y * 5 + i) % 4 !== 0) p.put(sx + i, y, hex('#2e2a2c'));
      for (let y = 95; y < 101; y++) if (y % 4 !== 2) p.put(sx - 3, y, hex('#2e2a2c'));
      for (let y = 103; y < 107; y++) for (let i = -3; i <= -1; i++) p.put(sx + i, y, hex('#b82e24'));
    } else 画椭(p, sx, 101, 2.5, 2.5, () => hex('#b82e24'));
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
