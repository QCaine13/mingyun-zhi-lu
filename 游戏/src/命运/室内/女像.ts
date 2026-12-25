// 女子的半身立绘（96×128）：女招待、女将与客栈老板娘用。9 阶水彩柔和晕染，发式、头饰和衣裳按地区分（纯 Node 可导入）
import { PixCore, hex, rng, type RGB } from '../../art/pixcore.ts';
import { 地域主题 } from './主题.ts';
import { INK, mix, shade, 填矩, 水彩带, 水彩挑, 画椭, 精描边 } from './像素笔.ts';
import type { 表情型, 身份型, 风格型 } from './类型.ts';

type 发式 = '高髻' | '岛田' | '低髻' | '双辫' | '披发' | '盘髻';
type 头饰 = '簪' | '梳' | '褶帽' | '白头巾' | '花' | '发带' | '披头巾' | '纱丽' | '缠布' | '横簪' | '长簪' | '软帽' | '小梳';
type 衣式 = '交领' | '紧身衣' | '长袍' | '纱丽' | '裹布' | '袄裙' | '宽衣' | '方巾衣' | '短纱衣';

interface 打扮 {
  发: 发式;
  饰: 头饰;
  衣: 衣式;
  /** 衣裳可选的几种主色，按种子挑 */
  色: readonly string[];
}

const 打扮表: Record<风格型, 打扮> = {
  chinese: { 发: '高髻', 饰: '簪', 衣: '交领', 色: ['#a8433c', '#3f6e78', '#7d5a86'] },
  japanese: { 发: '岛田', 饰: '梳', 衣: '交领', 色: ['#3f5684', '#8a4a5c', '#55704e'] },
  english: { 发: '披发', 饰: '褶帽', 衣: '紧身衣', 色: ['#7a3238', '#3f5a48', '#4a5474'] },
  french: { 发: '低髻', 饰: '褶帽', 衣: '紧身衣', 色: ['#4a648c', '#8a4c5e', '#6e5a86'] },
  northern: { 发: '双辫', 饰: '白头巾', 衣: '紧身衣', 色: ['#365a84', '#8a3f34', '#48684c'] },
  iberian: { 发: '低髻', 饰: '花', 衣: '紧身衣', 色: ['#963222', '#2f4a72', '#5c3650'] },
  italian: { 发: '披发', 饰: '发带', 衣: '紧身衣', 色: ['#7d2a34', '#48663e', '#a0662c'] },
  ottoman: { 发: '披发', 饰: '披头巾', 衣: '长袍', 色: ['#8f3040', '#2c6480', '#5a4480'] },
  arabian: { 发: '披发', 饰: '披头巾', 衣: '长袍', 色: ['#34507a', '#7a3c30', '#3c665a'] },
  indian: { 发: '低髻', 饰: '纱丽', 衣: '纱丽', 色: ['#a6332c', '#22706a', '#8a3672'] },
  sahel: { 发: '高髻', 饰: '缠布', 衣: '裹布', 色: ['#c4822a', '#2c5885', '#9c3a22'] },
  swahili: { 发: '高髻', 饰: '缠布', 衣: '裹布', 色: ['#266156', '#a8482c', '#c79338'] },
  korean: { 发: '盘髻', 饰: '横簪', 衣: '袄裙', 色: ['#e2dbca', '#a3bcae', '#cf9a94'] },
  malay: { 发: '低髻', 饰: '小梳', 衣: '短纱衣', 色: ['#a8433a', '#3d6a5c', '#b8862e'] },
  newworld: { 发: '低髻', 饰: '软帽', 衣: '方巾衣', 色: ['#6a5442', '#3f5668', '#7a3c34'] },
  ryukyuan: { 发: '高髻', 饰: '长簪', 衣: '宽衣', 色: ['#c8963c', '#3f6e86', '#a2543f'] },
};

const 白布 = 水彩带(['#8f816d', '#c5b79f', '#ece3cf', '#fbf6ea']);
const 金: RGB = hex('#e0b04a');
const 亮金: RGB = hex('#f6d786');
const 暗金: RGB = hex('#966a24');
const cx = 48;

export function 画女像(风格: 风格型, 身份: 身份型, 种子: number, 表情: 表情型, 老 = false): PixCore {
  const p = new PixCore(96, 128);
  const 题 = 地域主题[风格];
  const 扮 = 打扮表[风格];
  const rnd = rng(种子);
  const 色 = hex(扮.色[Math.floor(rnd() * 扮.色.length)]!);
  const 主 = 老 ? mix(色, hex('#4a4c50'), 0.7) : 色;
  const 衣 = 水彩带([shade(主, 0.56), 主, mix(主, [255, 240, 215], 0.3)]);
  const 肤 = 水彩带(题.肤色);
  const 肤暗 = 肤[2]!;
  const 肤影 = 肤[1]!;
  const 底发 = 老 ? hex('#a9a69e') : hex(题.发色);
  const 发 = 扮.饰 === '褶帽' || 风格 === 'northern' ? mix(底发, hex('#a85c30'), rnd() * 0.48) : 底发;
  const 发带 = 水彩带([shade(发, 0.65), 发, mix(发, [255, 222, 184], 0.24)]);
  const 饰 = 老 ? mix(主, hex('#2c2a2c'), 0.45) : hex(题.饰色);
  const 饰带 = 水彩带([shade(饰, 0.6), 饰, mix(饰, [255, 238, 200], 0.28)]);
  const 缠头 = 扮.饰 === '缠布';
  const 蒙头 = 扮.饰 === '披头巾' || 扮.饰 === '纱丽';
  const 巾 = 扮.饰 === '纱丽' ? 衣 : 白布;

  const 画发 = (x: number, y: number): RGB => {
    const 丝 = Math.sin(x * 0.75 + y * 0.18) * 0.12;
    const 光 = Math.exp(-(((y - 30) / 11) ** 2)) * 0.18;
    return 水彩挑(发带, 0.46 - Math.abs(x - cx) * 0.012 + 丝 + 光, x, y, 0.14);
  };
  // 收短脖颈（y=72 起肩），圆润肩头与外袖自然垂落，消除“长颈鹿脖子”
  const 肩宽 = (y: number) => {
    const t = Math.max(0, (y - 72) / 56);
    if (t < 0.18) return 10 + Math.sin((t / 0.18) * (Math.PI / 2)) * 15;
    return 25 + (t - 0.18) * 9.5;
  };

  // 1. 背后的头发与披巾
  if (蒙头) {
    for (let y = 42; y < 128; y++) {
      const 半 = 24 + Math.max(0, y - 48) * 0.14;
      for (let x = Math.ceil(cx - 半); x <= cx + 半; x++) {
        p.put(x, y, 水彩挑(巾, 0.36 - Math.abs(x - cx) * 0.007, x, y));
      }
    }
  } else if (扮.发 === '披发') {
    画椭(p, cx, 55, 22.5, 33, 画发);
  } else if (扮.发 === '高髻' && !缠头) {
    画椭(p, cx, 16, 11.5, 9, 画发);
    画椭(p, cx, 24, 7.5, 5, 画发);
  } else if (扮.发 === '岛田') {
    画椭(p, cx, 16, 13.5, 8, 画发);
    画椭(p, cx, 43, 22.5, 17, 画发);
  } else if (扮.发 === '低髻') {
    画椭(p, cx, 57, 17.5, 13, 画发);
  } else if (扮.发 === '盘髻') {
    // 朝鲜妇人：头发拢到脑后盘成一团，一根长簪横穿过去，两头露在脖子两边
    画椭(p, cx, 57, 16.5, 10.5, 画发);
    for (let x = cx - 20; x <= cx + 20; x++) {
      p.put(x, 59, 老 ? 暗金 : 亮金);
      p.put(x, 60, 老 ? shade(暗金, 0.7) : 金);
    }
    画椭(p, cx + 20, 60, 2.6, 2.6, (_x, _y, nx, ny) => (nx + ny < -0.4 ? hex('#f0a08c') : hex('#c0392b')));
    画椭(p, cx - 20, 60, 1.4, 1.4, () => 金);
  }

  // 2. 脖颈与锁骨光影
  for (let y = 60; y < 77; y++) {
    const nw = 5.6 + Math.max(0, y - 68) * 0.45;
    for (let x = Math.ceil(cx - nw); x <= Math.floor(cx + nw); x++) {
      const nx = (x - cx) / nw;
      const chinShadow = y < 67 ? (67 - y) * 0.045 : 0;
      p.put(x, y, 水彩挑(肤, 0.64 - nx * 0.16 - Math.abs(nx) * 0.14 - chinShadow, x, y));
    }
  }

  // 3. 衣裳与衣袖褶皱
  const 袖 = 扮.衣 === '紧身衣' ? 白布 : 衣; // 方巾衣、短纱衣的袖子和衣身一样料
  const 袒肩 = 扮.衣 === '裹布';
  for (let y = 72; y < 128; y++) {
    const 半 = 肩宽(y);
    for (let x = Math.ceil(cx - 半); x <= cx + 半; x++) {
      const nx = (x - cx) / 半;
      const fold = Math.abs(nx) > 0.56 ? Math.sin((nx * 9 + (y - 72) * 0.12)) * 0.06 : 0;
      const v = 0.72 - nx * 0.14 - Math.abs(nx) * 0.34 - (y - 72) * 0.003 + fold;
      p.put(x, y, 袒肩 && y < 86 ? 水彩挑(肤, v + 0.05, x, y) : 水彩挑(袖, v, x, y));
    }
    if (y > 92) {
      for (const s of [-1, 1]) {
        const ax = cx + s * 18;
        p.put(ax, y, shade(p.get(ax, y), 0.68));
        p.put(ax + s, y, shade(p.get(ax + s, y), 0.85));
      }
    }
  }
  // 锁骨微光
  for (const s of [-1, 1]) {
    for (let i = 3; i <= 7; i++) {
      if (p.alpha(cx + s * i, 74)) p.put(cx + s * i, 74, 肤[7]!);
    }
  }

  if (扮.衣 === '紧身衣') {
    // 欧式方领衬裙、束胸马甲与交叉系带
    for (let y = 73; y < 86; y++) {
      for (let x = cx - 10; x <= cx + 10; x++) {
        if (Math.abs(x - cx) < 10.5 - Math.max(0, y - 82)) {
          p.put(x, y, 水彩挑(肤, 0.74 - Math.abs(x - cx) * 0.022, x, y));
        }
      }
    }
    // 蕾丝白荷叶领边
    for (let x = cx - 11; x <= cx + 11; x++) {
      const ly = 86 - Math.max(0, Math.abs(x - cx) - 8);
      p.put(x, ly, 白布[8]!);
      p.put(x, ly + 1, (x + 96) % 2 === 0 ? 白布[7]! : 白布[5]!);
    }
    for (let y = 88; y < 128; y++) {
      const 半 = 16.5 - Math.min(3.2, (y - 88) * 0.11);
      for (let x = Math.ceil(cx - 半); x <= cx + 半; x++) {
        const nx = (x - cx) / 半;
        p.put(x, y, 水彩挑(衣, 0.74 - nx * 0.14 - Math.abs(nx) * 0.3, x, y));
      }
      // 胸前系带
      if (y < 114 && (y - 88) % 4 === 1) {
        for (let i = -3; i <= 3; i++) p.put(cx + i, y, Math.abs(i) === 3 ? 金 : 白布[6]!);
      }
    }
    for (const s of [-1, 1]) {
      for (let y = 74; y < 89; y++) {
        填矩(p, cx + s * 13 - 2, y, 4, 1, 衣[5]!);
        p.put(cx + s * 13 - (s > 0 ? 2 : -1), y, 金);
      }
    }
  } else if (扮.衣 === '交领') {
    // 东亚交领袄衫 / 小袖：中衣白领 + 织锦缘边 + 柔和束腰带
    for (let y = 72; y < 98; y++) {
      const d = Math.round((y - 72) * 0.42);
      for (let x = cx - 10 + d; x <= cx + 10 - d; x++) {
        p.put(x, y, y < 81 ? 水彩挑(肤, 0.72 - Math.abs(x - cx) * 0.02, x, y) : 白布[6]!);
      }
    }
    for (let y = 72; y < 106; y++) {
      const d = Math.round((y - 72) * 0.42);
      填矩(p, cx + 8 - d, y, 3, 1, 白布[7]!);
      填矩(p, cx + 11 - d, y, 3, 1, 饰带[5]!);
      p.put(cx + 14 - d, y, 金);
    }
    for (let y = 72; y < 112; y++) {
      const d = Math.round((y - 72) * 0.42);
      if (y < 91) {
        填矩(p, cx - 10 + d, y, 3, 1, 白布[7]!);
        填矩(p, cx - 13 + d, y, 3, 1, 饰带[5]!);
      }
    }
    // 束腰织带（带立体阴影与金丝暗花）
    for (let y = 108; y < 122; y++) {
      const vy = (y - 108) / 14;
      for (let x = cx - 17; x <= cx + 17; x++) {
        const vx = Math.abs(x - cx) / 17;
        const pat = (x + y) % 6 === 0 && y > 110 && y < 119 ? 0.14 : 0;
        p.put(x, y, 水彩挑(饰带, 0.68 - vx * 0.25 - Math.abs(vy - 0.4) * 0.22 + pat, x, y));
      }
    }
    填矩(p, cx - 17, 108, 35, 1, 老 ? 饰带[6]! : 金);
    填矩(p, cx - 17, 114, 35, 2, 老 ? 饰带[7]! : 风格 === 'japanese' ? 白布[7]! : 金);
  } else if (扮.衣 === '袄裙') {
    // 朝鲜短袄高腰长裙：深色领子压一道白领边，衣带在胸前打半个结，带尾垂到裙上
    const 裙主 = hex(['#33507c', '#9c3a34', '#3f6c66'][Math.floor(rnd() * 3)]!);
    const 裙底 = 老 ? mix(裙主, hex('#6a6c70'), 0.55) : 裙主;
    const 裙 = 水彩带([shade(裙底, 0.56), 裙底, mix(裙底, [255, 240, 220], 0.24)]);
    for (let y = 105; y < 128; y++) {
      const 半 = 17 + (y - 105) * 0.12;
      for (let x = Math.ceil(cx - 半); x <= cx + 半; x++) {
        const 褶 = (x - cx + 48) % 5 === 0 ? -0.2 : (x - cx + 48) % 5 === 1 ? 0.08 : 0;
        p.put(x, y, y === 105 ? shade(衣[1]!, 0.8) : y < 110 ? 水彩挑(白布, 0.8 - Math.abs(x - cx) * 0.02 + 褶 * 0.4, x, y) : 水彩挑(裙, 0.72 - ((x - cx) / 半) * 0.2 + 褶, x, y));
      }
    }
    const 领主 = 老 ? mix(主, hex('#4c4a50'), 0.4) : 饰;
    const 领 = 水彩带([shade(领主, 0.6), 领主, mix(领主, [255, 238, 210], 0.26)]);
    const 襟 = (s: number, 到: number) => {
      for (let y = 72; y <= 到; y++) {
        const x0 = Math.round(cx + s * (10 - (y - 72) * 0.6));
        for (let i = 0; i < 8; i++) p.put(x0 + s * i, y, i < 3 ? 白布[s > 0 ? 8 : 6]! : i === 7 ? 领[1]! : 水彩挑(领, 0.7 - s * 0.08 - i * 0.02, x0 + s * i, y));
      }
    };
    for (let y = 72; y < 90; y++) {
      const 半 = 10 - (y - 72) * 0.6;
      for (let x = Math.ceil(cx - 半); x <= cx + 半; x++) p.put(x, y, y < 80 ? 水彩挑(肤, 0.7 - Math.abs(x - cx) * 0.02, x, y) : 白布[7]!);
    }
    襟(-1, 89);
    襟(1, 98);
    for (const [dx, 到] of [[-9, 122], [-4, 127]] as const) {
      for (let y = 98; y <= 到; y++) {
        const x = cx + dx + Math.floor((y - 98) / 12);
        for (let i = 0; i < 4; i++) p.put(x + i, y, y === 到 || i === 3 ? 领[1]! : 水彩挑(领, 0.78 - i * 0.1, x + i, y));
      }
    }
    画椭(p, cx - 12, 98, 5.4, 2.8, (x, y, nx, ny) => (Math.hypot(nx, ny) > 0.82 ? 领[1]! : 水彩挑(领, 0.76 - nx * 0.2, x, y)));
    填矩(p, cx - 8, 95, 6, 6, 领[5]!);
    填矩(p, cx - 8, 95, 6, 1, 领[7]!);
    填矩(p, cx - 8, 100, 6, 1, 领[1]!);
  } else if (扮.衣 === '宽衣') {
    // 琉球宽袖衣：不系腰带，宽领子一直垂下去；布上印小花或织飞白
    const 花色 = 老 ? mix(主, hex('#d8d2c4'), 0.4) : 主[2] > 主[0] ? hex('#efe9d8') : 主[1] < 110 ? hex('#f0d8a4') : hex('#a8322c');
    const 副 = 老 ? 花色 : 主[2] > 主[0] ? hex('#e2b84c') : hex('#2f6a78');
    const 式 = rnd() > 0.5;
    for (let y = 76; y < 128; y++) {
      const 半 = 肩宽(y) - 1;
      for (let x = Math.ceil(cx - 半); x <= cx + 半; x++) {
        const 行 = Math.floor(y / 9), u = (x + 96 + (行 % 2) * 6) % 12, v = y % 9;
        const 花 = 式 ? Math.abs(u - 5) + Math.abs(v - 4) : (v === 3 || v === 5) && u > 2 && u < 8 ? 1 : (u === 4 || u === 6) && v > 1 && v < 7 ? 1 : 9;
        if (花 === 0) p.put(x, y, mix(p.get(x, y), 副, 0.8));
        else if (花 === 1) p.put(x, y, mix(p.get(x, y), 花色, 式 ? 0.72 : 0.5));
      }
    }
    const 领主 = 老 ? mix(主, hex('#33302e'), 0.4) : mix(主, 主[2] > 主[0] ? hex('#1a2c40') : hex('#7a2420'), 0.55);
    const 领 = 水彩带([shade(领主, 0.6), 领主, mix(领主, [255, 236, 208], 0.26)]);
    for (let y = 72; y < 97; y++) {
      const 半 = 11 - (y - 72) * 0.44;
      for (let x = Math.ceil(cx - 半); x <= cx + 半; x++) p.put(x, y, y < 82 ? 水彩挑(肤, 0.7 - Math.abs(x - cx) * 0.02, x, y) : 白布[7]!);
    }
    const 襟 = (s: number, 到: number) => {
      for (let y = 72; y <= 到; y++) {
        const x0 = Math.round(cx + s * Math.max(-6, 11 - (y - 72) * 0.44));
        for (let i = 0; i < 9; i++) p.put(x0 + s * i, y, i < 2 ? 白布[s > 0 ? 8 : 6]! : i === 8 ? 领[1]! : 水彩挑(领, 0.72 - s * 0.08 - i * 0.025, x0 + s * i, y));
      }
    };
    襟(-1, 98);
    襟(1, 127);
  } else if (扮.衣 === '方巾衣') {
    // 北美殖民地妇人：素呢长袖衣，肩上对折披一块白方巾，胸前用别针收住，腰下系白围裙
    for (let y = 86; y < 128; y++) {
      for (const s of [-1, 1]) p.put(cx + s * (15 - Math.min(3, Math.floor((y - 86) / 9))), y, 衣[1]!);
      p.put(cx, y, 衣[2]!);
    }
    for (let y = 70; y < 105; y++) {
      const 外 = y < 76 ? 8 + (y - 70) * 1.9 : y < 88 ? 19.5 + (y - 76) * 0.24 : 22 - (y - 88) * 1.24;
      const 内 = Math.max(0, 6.5 - (y - 70) * 0.5);
      for (let x = Math.ceil(cx - 外); x <= Math.floor(cx + 外); x++) {
        const d = Math.abs(x - cx);
        if (d < 内) { p.put(x, y, 水彩挑(肤, 0.7 - d * 0.02, x, y)); continue; }
        const 折 = Math.sin((d + y * 0.72) * 0.62) * 0.07;
        p.put(x, y, d > 外 - 1.2 ? 白布[3]! : d < 内 + 1.2 ? 白布[4]! : 水彩挑(白布, 0.88 - ((x - cx) / 24) * 0.14 + 折 - (x === cx ? 0.3 : 0), x, y));
      }
    }
    填矩(p, cx - 1, 84, 3, 3, hex('#8c8e92'));
    p.put(cx - 1, 84, hex('#eef0f0'));
    for (let y = 110; y < 128; y++) {
      const 半 = 13 + (y - 110) * 0.12;
      for (let x = Math.ceil(cx - 半); x <= cx + 半; x++) p.put(x, y, y < 112 ? 白布[3]! : 水彩挑(白布, 0.82 - ((x - cx) / 半) * 0.14 - ((x + 96) % 5 === 0 ? 0.16 : 0), x, y));
    }
  } else if (扮.衣 === '短纱衣') {
    // 望加锡妇人：圆领短袖的薄纱衣，隐约透出里头的布；腰下格子纱笼，胳膊露着，戴一圈金镯
    const 线 = 老 ? hex('#cfc6ae') : hex('#ecd79a');
    for (let y = 72; y < 128; y++) {
      const 半 = 肩宽(y);
      for (let x = Math.ceil(cx - 半); x <= cx + 半; x++) {
        const nx = (x - cx) / 半, 臂 = Math.abs(x - cx) > 18;
        if (臂 && y > 103) p.put(x, y, y > 112 && y < 116 ? (y === 113 ? 亮金 : y === 115 ? 暗金 : 金) : 水彩挑(肤, 0.66 - nx * 0.14 - Math.abs(nx) * 0.22, x, y));
        else if (!臂 && y > 86 && y < 112) p.put(x, y, mix(p.get(x, y), 饰带[2]!, 0.24 + ((x + y) % 2) * 0.06)); // 纱底下透出的深色
        else if (臂 && y > 88) p.put(x, y, mix(p.get(x, y), 肤[4]!, 0.3 + ((x + y) % 2) * 0.08));
        if (臂 && y === 103) p.put(x, y, 衣[8]!);
      }
      if (y > 100) for (const s of [-1, 1]) p.put(cx + s * 18, y, 衣[1]!);
    }
    for (let y = 72; y < 81; y++) {
      const 半 = 11 * Math.sqrt(Math.max(0, 1 - ((y - 72) / 9) ** 2));
      for (let x = Math.ceil(cx - 半); x <= cx + 半; x++) p.put(x, y, 水彩挑(肤, 0.7 - Math.abs(x - cx) * 0.018, x, y));
    }
    for (let i = -11; i <= 11; i++) 填矩(p, cx + i, 72 + Math.round(9 * Math.sqrt(1 - (i / 11.5) ** 2)), 1, 2, 衣[8]!);
    // 细金链坠一枚圆片
    for (let i = -8; i <= 8; i++) p.put(cx + i, 82 + Math.round(6 * (1 - (i / 8) ** 2)), i % 2 ? 金 : 亮金);
    画椭(p, cx, 90, 2.8, 2.8, (_x, _y, nx, ny) => (nx + ny < 0 ? 亮金 : 金));
    const 纱笼 = 水彩带(主[0] > 主[2] + 40 ? ['#1e2c42', '#38527a', '#6c8ab0'] : ['#4c1a1a', '#8e3630', '#bc6a56']);
    for (let y = 110; y < 128; y++) {
      const 半 = 17 + (y - 110) * 0.08;
      for (let x = Math.ceil(cx - 半); x <= cx + 半; x++) {
        const a = (x + 96) % 9, b = y % 9;
        p.put(x, y, y === 110 ? 衣[1]! : a === 0 || b === 0 ? 线 : 水彩挑(纱笼, 0.68 - ((x - cx) / 半) * 0.18 - (a < 5 !== b < 5 ? 0.22 : 0), x, y));
      }
    }
  } else if (扮.衣 === '长袍') {
    for (let y = 73; y < 128; y++) {
      const 半 = y < 86 ? 9 : 7;
      for (let x = cx - 半; x <= cx + 半; x++) {
        p.put(x, y, y < 79 ? 水彩挑(肤, 0.68, x, y) : 水彩挑(白布, 0.76 - Math.abs(x - cx) * 0.03, x, y));
      }
      填矩(p, cx - 半 - 2, y, 2, 1, y % 3 === 0 ? 亮金 : 金);
      填矩(p, cx + 半 + 1, y, 2, 1, y % 3 === 0 ? 亮金 : 暗金);
    }
    for (let y = 110; y < 117; y++) {
      for (let x = cx - 17; x <= cx + 17; x++) {
        p.put(x, y, 水彩挑(饰带, 0.72 - Math.abs(x - cx) * 0.02, x, y));
      }
    }
  } else if (扮.衣 === '纱丽') {
    const 金纱 = 水彩带(['#8c5e1e', '#c98e32', '#ecc46e']);
    for (let y = 73; y < 84; y++) for (let x = cx - 9; x <= cx + 9; x++) p.put(x, y, 水彩挑(肤, 0.7, x, y));
    for (let y = 81; y < 128; y++) {
      for (let x = cx - 18; x <= cx + 18; x++) {
        if (x - cx > (y - 103) * 0.78) {
          const pleat = Math.sin((x - (y - 103) * 0.78) * 0.7) * 0.08;
          p.put(x, y, 水彩挑(金纱, 0.66 - Math.abs(x - cx) * 0.014 + pleat, x, y));
        }
      }
    }
    for (let y = 77; y < 128; y++) {
      const x = Math.round(cx + (y - 103) * 0.78);
      if (Math.abs(x - cx) < 肩宽(y) - 1) {
        填矩(p, x - 2, y, 3, 1, y % 2 ? 亮金 : 金);
        p.put(x - 3, y, 暗金);
      }
    }
  } else {
    // 西非/东非织锦裹布（柔和弧形垂褶肯特纹，避免僵直方格）
    for (let y = 86; y < 128; y++) {
      const 半 = y < 94 ? 19 : 肩宽(y);
      for (let x = Math.ceil(cx - 半); x <= cx + 半; x++) {
        const sag = Math.round(2 * Math.cos(((x - cx) / Math.max(1, 半)) * 1.4));
        const yy = y - sag;
        const 条 = Math.floor((yy - 86) / 5) % 3;
        const 格 = Math.floor((x + 96) / 5) % 2;
        const baseC = 条 === 0 ? 衣[5]! : 条 === 1 ? (格 ? 饰带[6]! : 衣[2]!) : 格 ? 衣[7]! : hex('#284c3c');
        const nx = (x - cx) / 半;
        p.put(x, y, shade(baseC, 1.08 - nx * 0.1 - Math.abs(nx) * 0.26));
      }
    }
    for (let x = cx - 18; x <= cx + 18; x++) {
      const sag = Math.round(1.5 * Math.cos(((x - cx) / 18) * 1.4));
      填矩(p, x, 85 + sag, 1, 2, 金);
    }
    for (let i = -9; i <= 9; i++) {
      const y = 80 - Math.round((i * i) / 16);
      填矩(p, cx + i, y, 1, 2, i % 2 ? hex('#c8402c') : 亮金);
    }
  }
  if (扮.衣 === '紧身衣' && 身份 === '酒保') {
    for (let y = 112; y < 128; y++) {
      for (let x = cx - 15; x <= cx + 15; x++) {
        const pleat = (x - cx) % 6 === 0 ? -0.08 : 0;
        p.put(x, y, 水彩挑(白布, 0.8 - Math.abs(x - cx) * 0.02 + pleat, x, y));
      }
    }
    填矩(p, cx - 15, 111, 31, 2, 白布[3]!);
  }

  // 4. 脸庞：柔和鹅蛋颌线与立体颊骨受光
  const 脸半 = (y: number) => {
    const ny = (y - 45) / 21;
    if (Math.abs(ny) > 1) return 0;
    return 17 * Math.sqrt(1 - ny * ny) * (ny > 0.08 ? 1 - (ny - 0.08) * 0.21 : 1);
  };
  for (let y = 24; y <= 66; y++) {
    const 半 = 脸半(y);
    for (let x = Math.ceil(cx - 半); x <= cx + 半; x++) {
      const nx = (x - cx) / 17;
      const ny = (y - 45) / 21;
      const cheekLight = Math.exp(-(((nx + 0.26) / 0.42) ** 2 + ((ny - 0.04) / 0.36) ** 2)) * 0.12;
      const rimShade = Math.abs(nx) > 0.78 ? (Math.abs(nx) - 0.78) * 0.55 : 0;
      p.put(x, y, 水彩挑(肤, 0.74 - nx * 0.14 - ny * 0.12 + cheekLight - rimShade, x, y));
    }
  }
  if (!蒙头 && 扮.饰 !== '软帽') {
    for (const s of [-1, 1]) {
      画椭(p, cx + s * 17, 47, 2.5, 4.2, () => (s < 0 ? 肤[5]! : 肤[3]!));
      填矩(p, cx + s * 17 - (s < 0 ? 1 : 0), 52, 2, 3, 老 ? 肤暗 : 金);
      if (!老) p.put(cx + s * 17 - (s < 0 ? 1 : 0), 53, 亮金);
    }
  }
  const 红 = 表情 === '微醺' ? 0.46 : 老 ? 0.06 : 0.18;
  for (const s of [-1, 1]) {
    画椭(p, cx + s * 10, 52, 4.5, 2.6, (x, y, nx, ny) => {
      const falloff = Math.max(0, 1 - Math.hypot(nx, ny));
      return mix(p.get(x, y), hex('#dc5a4e'), 红 * falloff);
    });
  }

  // 5. 精致五官（弯眉、杏眼双阶虹膜、鼻梁高光、饱满双唇）
  const 眉 = mix(发, 肤[3]!, 0.18);
  const 眉淡 = mix(眉, 肤[5]!, 0.42);
  const 眉高 = 表情 === '笑' || 表情 === '微醺' ? 36 : 37;
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 8; i++) {
      const y = 表情 === '肃' ? 38 - Math.round((i - 4) * 0.3) : 眉高 + (i < 2 ? 1 : i > 6 ? 1 : 0);
      p.put(cx + s * (4 + i), y, i === 0 || i === 8 ? 眉淡 : 眉);
      if (i >= 1 && i <= 4) p.put(cx + s * (4 + i), y + 1, mix(眉, 肤[5]!, 0.55));
    }
  }
  const 瞳 = 风格 === 'northern' || 风格 === 'english' ? hex('#355872') : hex('#3b2316');
  const 瞳亮 = mix(瞳, hex('#d8c4a0'), 0.35);
  for (const s of [-1, 1]) {
    const ex = cx + s * 8;
    if (表情 === '笑' || 表情 === '微醺') {
      for (let i = -3; i <= 3; i++) {
        const ey = 45 - (Math.abs(i) < 2 ? 2 : Math.abs(i) < 3 ? 1 : 0);
        p.put(ex + i, ey, INK);
        p.put(ex + i, ey - 1, mix(INK, 肤[5]!, 0.65));
      }
      p.put(ex + s * 4, 44, INK);
    } else {
      // 柔和眼睑阴影与眼白
      填矩(p, ex - 3, 41, 7, 1, mix(肤暗, 肤[5]!, 0.45));
      填矩(p, ex - 3, 43, 7, 4, hex('#f7f1e6'));
      填矩(p, ex - 3, 42, 7, 1, INK);
      p.put(ex + s * 4, 42, INK);
      p.put(ex + s * 4, 41, mix(INK, 肤[4]!, 0.3));
      // 虹膜与高光点
      填矩(p, ex - 1, 43, 4, 4, 瞳);
      填矩(p, ex, 45, 2, 2, 瞳亮);
      填矩(p, ex, 43, 2, 2, INK);
      p.put(ex - 1, 43, hex('#ffffff'));
      p.put(ex - s * 3, 43, 肤[4]!);
      p.put(ex - s * 3, 46, 肤[5]!);
      p.put(ex + s * 3, 46, 肤[4]!);
    }
  }
  // 鼻梁高光与鼻尖微影
  for (let y = 44; y <= 50; y++) p.put(cx - 1, y, mix(p.get(cx - 1, y), hex('#fff7ea'), 0.28));
  p.put(cx, 51, 肤暗);
  p.put(cx + 1, 51, 肤影);
  p.put(cx - 1, 51, mix(肤暗, 肤[5]!, 0.4));

  const 唇 = mix(hex('#b5423e'), 肤[3]!, 0.2);
  const 唇暗 = shade(唇, 0.72);
  const 唇亮 = mix(唇, hex('#ffe8dc'), 0.35);
  if (表情 === '笑' || 表情 === '微醺') {
    for (let i = -4; i <= 4; i++) p.put(cx + i, 58 - (Math.abs(i) > 2 ? 1 : 0), 唇暗);
    填矩(p, cx - 2, 57, 5, 1, hex('#f6efe2'));
    填矩(p, cx - 2, 59, 5, 1, 唇);
    p.put(cx, 59, 唇亮);
  } else if (表情 === '谈') {
    画椭(p, cx, 58, 3, 2, () => 唇暗);
    填矩(p, cx - 1, 57, 3, 1, 唇);
    填矩(p, cx - 1, 60, 3, 1, 唇亮);
  } else {
    填矩(p, cx - 3, 57, 7, 1, 唇暗);
    if (表情 !== '肃') {
      p.put(cx - 4, 56, mix(唇暗, 肤[5]!, 0.35));
      p.put(cx + 4, 56, mix(唇暗, 肤[5]!, 0.35));
    }
    填矩(p, cx - 2, 56, 5, 1, mix(唇, 肤[5]!, 0.35));
    填矩(p, cx - 2, 58, 5, 1, 唇);
    p.put(cx - 1, 58, 唇亮);
  }

  if (老) {
    for (const [y, 半] of [[33, 7], [35, 5]] as const) {
      for (let i = -半; i <= 半; i++) if (i % 5) p.put(cx + i, y + (Math.abs(i) > 半 - 2 ? 1 : 0), 肤暗);
    }
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) p.put(cx + s * (5 + i), 49 + (i > 1 && i < 5 ? 1 : 0), 肤暗);
      for (let i = 0; i < 7; i++) p.put(cx + s * (5 + Math.floor(i / 2)), 53 + i, 肤暗);
      p.put(cx + s * 14, 45, 肤暗);
      p.put(cx + s * 14, 47, 肤暗);
    }
  }

  // 6. 前发与鬓丝
  const 分 = 扮.发 === '高髻' || 扮.发 === '岛田' || 扮.发 === '盘髻' ? 0 : rnd() > 0.5 ? -5 : 5;
  if (!缠头) {
    画椭(p, cx, 42, 19.5, 22, (x, y) => {
      const d = Math.abs(x - cx - 分);
      const 际 = 扮.发 === '岛田' || 扮.发 === '高髻' ? 31 + Math.max(0, d - 9) * 1.1 : 29 + d * 0.62;
      const 鬓 = Math.abs(x - cx) > 15.5 && y < 56;
      return y < 际 || 鬓 ? 画发(x, y) : null;
    });
    if (!蒙头 && 扮.发 !== '高髻' && 扮.发 !== '岛田') {
      for (let y = 21; y < 29; y++) p.put(cx + 分, y, 发带[1]!);
    }
  }
  if (扮.发 === '披发' && !蒙头) {
    for (const s of [-1, 1]) {
      for (let y = 52; y < 88; y++) {
        const x = cx + s * (18 + Math.sin(y * 0.22) * 1.5);
        for (let i = -3; i <= 3; i++) p.put(Math.round(x + i), y, 画发(Math.round(x + i), y));
      }
    }
  }
  if (扮.发 === '双辫') {
    for (const s of [-1, 1]) {
      for (let y = 54; y < 102; y++) {
        const 节 = (y - 54) % 8;
        const x = cx + s * (18 - Math.max(0, 70 - y) * 0.05);
        const w = 节 < 1 ? 2 : 节 < 6 ? 3.5 : 2.5;
        for (let i = -Math.floor(w); i <= Math.floor(w); i++) {
          p.put(Math.round(x + i), y, y > 96 ? 饰带[5]! : 节 === 0 ? 发带[1]! : 画发(Math.round(x + i), y));
        }
      }
    }
  }

  // 7. 地域头饰
  if (扮.饰 === '簪') {
    for (let i = 0; i < 22; i++) p.put(cx - 10 + i, 21 - Math.floor(i / 4), 老 ? 暗金 : 金);
    if (!老) {
      画椭(p, cx - 12, 21, 3, 3, () => 饰带[6]!);
      p.put(cx - 12, 21, 亮金);
      for (let y = 25; y < 33; y += 2) p.put(cx - 13, y, 亮金);
      画椭(p, cx + 12, 25, 3, 2.6, () => hex('#e89e9e'));
      p.put(cx + 12, 25, 亮金);
    }
  } else if (扮.饰 === '长簪') {
    // 琉球长簪：一头像小勺，从发髻左下斜穿到右上，两头都露出来
    const 银 = 种子 % 3 === 0 && !老;
    const 杆 = 银 ? hex('#c4c8cc') : 老 ? 暗金 : 金, 亮 = 银 ? hex('#f4f6f6') : 老 ? 金 : 亮金;
    for (let i = 0; i < 40; i++) {
      const x = cx - 20 + i, y = 23 - Math.floor(i / 3);
      if (i > 9 && i < 29) continue; // 中间穿在头发里
      填矩(p, x, y, 1, 2, 杆);
      p.put(x, y, 亮);
    }
    画椭(p, cx - 21, 24, 3.2, 2.6, (_x, _y, nx, ny) => (Math.hypot(nx, ny) < 0.5 ? 杆 : 亮));
    for (let a = 0.3; a < 2.9; a += 0.05) p.put(Math.round(cx + Math.cos(a) * 8), Math.round(18 - Math.sin(a) * 6.5), 发带[7]!); // 髻上的一圈亮
  } else if (扮.饰 === '梳') {
    填矩(p, cx - 9, 21, 18, 3, hex('#b8452e'));
    填矩(p, cx - 9, 21, 18, 1, 亮金);
    for (let i = 0; i < 12; i++) p.put(cx + 10 + i, 17 - Math.floor(i / 3), 金);
    画椭(p, cx + 15, 23, 3.4, 3, () => hex('#eec0c4'));
    p.put(cx + 15, 23, 亮金);
  } else if (扮.饰 === '褶帽') {
    画椭(p, cx, 25, 21, 12, (x, y, nx, ny) =>
      ny < 0.3 ? 水彩挑(白布, 0.92 - Math.abs(nx) * 0.32 - (Math.abs(x - cx) % 6 === 0 ? 0.14 : 0), x, y) : null,
    );
    for (let x = cx - 20; x <= cx + 20; x++) 填矩(p, x, 26 + Math.round(((x - cx) * (x - cx)) / 90), 1, 3, 衣[5]!);
    for (let x = cx - 22; x <= cx + 22; x++) {
      const 垂 = Math.round(((x - cx) * (x - cx)) / 90);
      填矩(p, x, 28 + 垂, 1, 3 + (((x + 96) >> 1) % 2), 白布[((x + 96) >> 1) % 2 ? 6 : 8]!);
    }
  } else if (扮.饰 === '白头巾') {
    画椭(p, cx, 26, 21, 16, (x, y, nx, ny) =>
      y < 27 + Math.abs(nx) * 14 ? 水彩挑(白布, 0.92 - Math.abs(nx) * 0.36 - Math.max(0, ny) * 0.18, x, y) : null,
    );
    for (const s of [-1, 1]) {
      for (let y = 38; y < 50; y++) {
        填矩(p, cx + s * 20 - 2 + (s > 0 ? Math.floor((y - 38) / 5) : -Math.floor((y - 38) / 5)), y, 4, 1, 白布[s < 0 ? 5 : 7]!);
      }
    }
    for (let x = cx - 18; x <= cx + 18; x++) p.put(x, Math.round(26 + (Math.abs(x - cx) / 21) * 14), 饰带[5]!);
  } else if (扮.饰 === '软帽') {
    // 贴头的白麻软帽：包住两耳，帽边一道细褶，带子系在颏下
    画椭(p, cx, 36, 21.5, 25, (x, y, nx, ny) => {
      const 内 = ((x - cx) / 16.4) ** 2 + ((y - 49) / 22) ** 2 < 1;
      return 内 || y > 58 ? null : 水彩挑(白布, 0.9 - nx * 0.16 - Math.abs(nx) * 0.2 - Math.max(0, ny) * 0.1 - (y < 24 && (x + y * 2 + 96) % 9 === 0 ? 0.12 : 0), x, y);
    });
    for (let a = -0.36; a < 3.5; a += 0.02) {
      const x = Math.round(cx + Math.cos(a) * 17.2), y = Math.round(49 - Math.sin(a) * 23);
      if (y < 58) p.put(x, y, (x + y + 96) % 3 === 0 ? 白布[4]! : 白布[8]!);
      const u = Math.round(cx + Math.cos(a) * 19), v = Math.round(49 - Math.sin(a) * 25.4);
      if (v < 58) p.put(u, v, 白布[3]!);
    }
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) 填矩(p, Math.round(cx + s * (16.5 - i * 1.7)), 58 + i, 2, 1, 白布[s < 0 ? 7 : 5]!);
    for (const s of [-1, 1]) { 画椭(p, cx + s * 3, 68, 3, 1.8, () => 白布[s < 0 ? 8 : 6]!); for (let i = 0; i < 6; i++) p.put(cx + s * (1 + Math.floor(i / 2)), 70 + i, 白布[6]!); }
  } else if (扮.饰 === '小梳') {
    // 髻上插一把小金梳，鬓边两朵白茉莉，耳下一粒金坠
    for (let x = cx - 8; x <= cx + 8; x++) {
      const y = 17 + Math.round((x - cx) ** 2 / 30);
      填矩(p, x, y, 1, 3, (x - cx + 48) % 3 === 0 ? 暗金 : 金);
      p.put(x, y, 亮金);
    }
    for (const [dx, dy] of [[17, 36], [18, 42]] as const) {
      for (const [a, b] of [[0, -2], [2, 0], [0, 2], [-2, 0]] as const) 画椭(p, cx + dx + a, dy + b, 1.7, 1.7, () => 白布[a + b < 0 ? 8 : 7]!);
      p.put(cx + dx, dy, 亮金);
    }
  } else if (扮.饰 === '花') {
    for (let x = cx - 9; x <= cx + 9; x++) 填矩(p, x, 14 + Math.round((x - cx) ** 2 / 22), 1, 7, (x - cx) % 3 === 0 ? 金 : hex('#5a3420'));
    for (const [dx, dy] of [[0, -3], [3, 0], [0, 3], [-3, 0]] as const) 画椭(p, cx + 16 + dx, 33 + dy, 2.6, 2.6, () => hex('#d03a34'));
    画椭(p, cx + 16, 33, 1.5, 1.5, () => 亮金);
  } else if (扮.饰 === '发带') {
    for (let x = cx - 19; x <= cx + 19; x++) {
      const y = 24 + Math.round(((x - cx) * (x - cx)) / 60);
      填矩(p, x, y, 1, 4, 衣[5]!);
      p.put(x, y, 亮金);
    }
  } else if (蒙头) {
    画椭(p, cx, 40, 24, 29, (x, y, nx) => {
      const 内 = ((x - cx) / 18.5) ** 2 + ((y - 48) / 24) ** 2 < 1;
      return 内 || y > 62 ? null : 水彩挑(巾, 0.86 - Math.abs(nx) * 0.36 - ((x + y) % 11 === 0 ? 0.12 : 0), x, y);
    });
    for (const s of [-1, 1]) {
      for (let y = 60; y < 128; y++) {
        const 内 = Math.max(9, 17 - Math.max(0, y - 62) * 0.12) + (扮.饰 === '纱丽' ? 6 : 0);
        const 外 = 24 + (y - 50) * 0.14;
        if (扮.饰 === '纱丽' && s > 0 && y > 84) continue;
        for (let k = 内; k <= 外; k++) {
          const px = Math.round(cx + s * k);
          p.put(px, y, 水彩挑(巾, 0.82 - (k - 内) * 0.045, px, y));
        }
        p.put(Math.round(cx + s * 内), y, 扮.饰 === '纱丽' ? 金 : 白布[3]!);
      }
    }
    if (扮.饰 === '纱丽') {
      for (let a = 0.12; a < 3.02; a += 0.02) 填矩(p, Math.round(cx + Math.cos(a) * 18.5), Math.round(48 - Math.sin(a) * 24), 2, 2, 金);
      填矩(p, cx, 34, 2, 2, hex('#c0302c'));
      p.put(cx + 3, 51, 亮金);
    } else if (风格 === 'ottoman') {
      for (let x = cx - 13; x <= cx + 13; x += 3) 画椭(p, x, 29 + Math.round((x - cx) ** 2 / 42), 1.3, 1.6, () => 亮金);
    }
  } else if (缠头) {
    画椭(p, cx, 20, 22.5, 15.5, (x, y, nx, ny) => {
      if (ny > 0.62 - Math.abs(nx) * 0.1) return null;
      const 褶 = Math.floor((x * 0.6 + y + 96) / 5) % 4;
      const baseC = 褶 === 0 ? 饰带[6]! : 褶 === 2 ? 衣[7]! : 衣[5]!;
      return shade(baseC, 1.06 - Math.abs(nx) * 0.24);
    });
    画椭(p, cx + 12, 8, 6.5, 5, (x, y) => ((x + y) % 5 === 0 ? 饰带[6]! : 衣[5]!));
    for (let x = cx - 18; x <= cx + 18; x++) 填矩(p, x, 28 + Math.round((x - cx) ** 2 / 70), 1, 2, 衣[2]!);
  }

  // 8. 手部与持物（酒馆端酒壶/锡杯，客栈持铜钥匙）
  const 手 = (x: number, y: number) => {
    画椭(p, x, y, 5.2, 4, (px, py, nx) => 水彩挑(肤, 0.72 - nx * 0.14, px, py));
    for (let i = -2; i <= 2; i += 2) p.put(x + i, y + 2, 肤暗);
  };
  if (身份 === '酒保') {
    const x = cx + 20;
    if (风格 === 'english' || 风格 === 'northern' || 风格 === 'newworld') {
      const 锡 = 水彩带(['#5c6066', '#94989e', '#d5d8dc']);
      填矩(p, x + 7, 96, 4, 10, 锡[2]!);
      填矩(p, x + 7, 98, 2, 6, 衣[2]!);
      for (let y = 92; y < 110; y++) {
        for (let i = -6; i <= 6; i++) p.put(x + i, y, 水彩挑(锡, 0.76 - i * 0.055, x + i, y));
      }
      画椭(p, x, 91, 7.5, 3.6, () => hex('#fbf4e2'));
      画椭(p, x - 3, 89, 3, 2.4, () => hex('#ffffff'));
      手(x - 2, 111);
    } else if (扮.衣 === '裹布' || 风格 === 'malay') {
      const 瓢 = 水彩带(['#6e4316', '#a8702e', '#d8a258']);
      画椭(p, x, 104, 9, 7, (px, py, nx) => (py < 103 ? null : 水彩挑(瓢, 0.76 - nx * 0.25, px, py)));
      填矩(p, x - 8, 102, 17, 2, hex('#f0e6cc'));
      手(x - 2, 112);
    } else {
      const 壶 = ['chinese', 'japanese', 'korean', 'ryukyuan'].includes(风格)
        ? 水彩带(['#6a82a4', '#b8cae0', '#f4f7f8'])
        : 扮.衣 === '紧身衣'
          ? 水彩带(['#6e341e', '#ac5e38', '#dc986c'])
          : 水彩带(['#724818', '#b8822e', '#ecc670']);
      画椭(p, x, 104, 8, 7, (px, py, nx) => 水彩挑(壶, 0.76 - nx * 0.34, px, py));
      填矩(p, x - 2, 91, 5, 8, 壶[5]!);
      填矩(p, x - 3, 90, 7, 2, 壶[7]!);
      for (let i = 0; i < 7; i++) 填矩(p, x + 7 + Math.floor(i / 2), 103 - i, 2, 2, 壶[5]!);
      手(x - 2, 112);
    }
  } else if (身份 === '客栈主') {
    手(cx + 15, 112);
    画椭(p, cx + 15, 117, 4, 4, (_x, _y, nx, ny) => (nx * nx + ny * ny > 0.4 ? 金 : null));
    填矩(p, cx + 13, 120, 2, 8, 金);
    填矩(p, cx + 15, 125, 3, 2, 暗金);
    填矩(p, cx + 17, 119, 2, 8, 暗金);
  }

  精描边(p);
  return p;
}
