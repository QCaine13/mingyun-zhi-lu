// 女子的像素半身像（96×128）：女招待、女将这些人用。发式、头饰和衣裳按地区分（纯 Node 可导入）
import { PixCore, hex, pick, rng, type RGB } from '../../art/pixcore.ts';
import { 地域主题 } from './主题.ts';
import { INK, mix, mkRamp, shade, 描边, 填矩, 画椭 } from './像素笔.ts';
import type { 表情型, 身份型, 风格型 } from './类型.ts';

type 发式 = '高髻' | '岛田' | '低髻' | '双辫' | '披发';
type 头饰 = '簪' | '梳' | '褶帽' | '白头巾' | '花' | '发带' | '披头巾' | '纱丽' | '缠布';
type 衣式 = '交领' | '紧身衣' | '长袍' | '纱丽' | '裹布';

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
};

const 白布 = mkRamp(['#a89a86', '#d6cab4', '#f2ead8']);
const 金: RGB = hex('#e0b04a');
const 暗金: RGB = hex('#a87a2c');
const cx = 48;

export function 画女像(风格: 风格型, 身份: 身份型, 种子: number, 表情: 表情型, 老 = false): PixCore {
  const p = new PixCore(96, 128);
  const 题 = 地域主题[风格];
  const 扮 = 打扮表[风格];
  const rnd = rng(种子);
  const 色 = hex(扮.色[Math.floor(rnd() * 扮.色.length)]!), 主 = 老 ? mix(色, hex('#4a4c50'), 0.72) : 色; // 上了年纪，衣裳素净
  const 衣 = [shade(主, 0.62), 主, mix(主, [255, 240, 215], 0.24)];
  const 肤 = mkRamp(题.肤色);
  const 肤暗 = mix(肤[0]!, 肤[1]!, 0.35);
  const 底发 = 老 ? hex('#a9a69e') : hex(题.发色);
  const 发 = 扮.饰 === '褶帽' || 风格 === 'northern' ? mix(底发, hex('#a85c30'), rnd() * 0.5) : 底发;
  const 发亮 = mix(发, [255, 214, 170], 0.2);
  const 饰 = 老 ? mix(主, hex('#2c2a2c'), 0.45) : hex(题.饰色);
  const 缠头 = 扮.饰 === '缠布';
  const 蒙头 = 扮.饰 === '披头巾' || 扮.饰 === '纱丽';
  const 巾 = 扮.饰 === '纱丽' ? 衣 : 白布;

  const 画发 = (x: number, y: number): RGB => {
    const 丝 = (x * 2 + Math.floor(y / 3)) % 9 === 0;
    return 丝 ? 发亮 : shade(发, 1.12 - Math.abs(x - cx) * 0.012);
  };
  const 肩宽 = (y: number) => {
    const t = (y - 76) / 52;
    return t < 0.2 ? 12 + (t / 0.2) * 11 : 23 + (t - 0.2) * 11;
  };

  // 1. 背后的头发、披巾
  if (蒙头) {
    for (let y = 22; y < 128; y++) {
      const 半 = y < 50 ? 24 : 24 + (y - 50) * 0.13;
      if (y < 44) continue;
      for (let x = Math.ceil(cx - 半); x <= cx + 半; x++) p.put(x, y, pick(巾, 0.42 - Math.abs(x - cx) * 0.008, x, y, 0.3));
    }
  } else if (扮.发 === '披发') {
    画椭(p, cx, 56, 22, 32, 画发);
  } else if (扮.发 === '高髻' && !缠头) {
    画椭(p, cx, 16, 11, 9, 画发);
    画椭(p, cx, 24, 7, 5, 画发);
  } else if (扮.发 === '岛田') {
    画椭(p, cx, 16, 13, 8, 画发);
    画椭(p, cx, 44, 22, 17, 画发);
  } else if (扮.发 === '低髻') {
    画椭(p, cx, 58, 17, 13, 画发);
  }

  // 2. 颈
  填矩(p, cx - 6, 60, 12, 20, 肤[1]!);
  填矩(p, cx - 6, 64, 12, 5, 肤暗);
  填矩(p, cx - 6, 60, 2, 18, 肤暗);

  // 3. 衣裳
  const 袖 = 扮.衣 === '紧身衣' ? 白布 : 衣;
  const 袒肩 = 扮.衣 === '裹布';
  for (let y = 76; y < 128; y++) {
    const 半 = 肩宽(y);
    for (let x = Math.ceil(cx - 半); x <= cx + 半; x++) {
      const nx = (x - cx) / 半;
      const v = 0.86 - Math.abs(nx) * 0.5 - (y - 76) * 0.004;
      p.put(x, y, 袒肩 && y < 88 ? pick(肤, v, x, y, 0.25) : pick(袖, v, x, y, 0.35));
    }
    // 两臂与身子之间的暗线
    if (y > 96) for (const s of [-1, 1]) p.put(cx + s * 19, y, shade(p.get(cx + s * 19, y), 0.62));
  }
  if (扮.衣 === '紧身衣') {
    // 方领口、束胸、系带
    for (let y = 76; y < 88; y++) for (let x = cx - 10; x <= cx + 10; x++) if (Math.abs(x - cx) < 11 - (y > 84 ? y - 84 : 0)) p.put(x, y, pick(肤, 0.8 - Math.abs(x - cx) * 0.02, x, y, 0.25));
    for (let x = cx - 11; x <= cx + 11; x++) p.put(x, 88 - (Math.abs(x - cx) > 8 ? Math.abs(x - cx) - 8 : 0) + (x % 3 === 0 ? 1 : 0), 白布[2]!);
    for (let y = 90; y < 128; y++) {
      const 半 = 16 - Math.min(3, (y - 90) * 0.12);
      for (let x = Math.ceil(cx - 半); x <= cx + 半; x++) p.put(x, y, pick(衣, 0.86 - Math.abs(x - cx) * 0.035, x, y, 0.35));
      if ((y - 90) % 4 === 1) for (let i = -3; i <= 3; i++) p.put(cx + i, y, 白布[1]!);
    }
    for (const s of [-1, 1]) for (let y = 78; y < 91; y++) 填矩(p, cx + s * 14 - 2, y, 4, 1, 衣[1]!);
  } else if (扮.衣 === '交领') {
    for (let y = 72; y < 100; y++) {
      const d = Math.round((y - 74) * 0.42);
      for (let x = cx - 11 + d; x <= cx + 11 - d; x++) if (y >= 76 && y < 104) p.put(x, y, y < 83 ? pick(肤, 0.75, x, y, 0.2) : 白布[1]!);
    }
    for (let y = 74; y < 108; y++) {
      const d = Math.round((y - 74) * 0.42);
      填矩(p, cx + 9 - d, y, 3, 1, 白布[2]!);
      填矩(p, cx + 12 - d, y, 3, 1, 饰);
    }
    for (let y = 74; y < 116; y++) {
      const d = Math.round((y - 74) * 0.42);
      填矩(p, cx - 12 + d, y, 3, 1, 白布[2]!);
      填矩(p, cx - 15 + d, y, 3, 1, 饰);
    }
    填矩(p, cx - 18, 110, 37, 14, 风格 === 'japanese' ? 暗金 : 饰);
    填矩(p, cx - 18, 116, 37, 2, 老 ? shade(饰, 1.5) : 风格 === 'japanese' ? 饰 : 金);
  } else if (扮.衣 === '长袍') {
    for (let y = 76; y < 128; y++) {
      const 半 = y < 88 ? 9 : 7;
      for (let x = cx - 半; x <= cx + 半; x++) p.put(x, y, y < 80 ? 肤[1]! : pick(白布, 0.75 - Math.abs(x - cx) * 0.03, x, y, 0.3));
      填矩(p, cx - 半 - 2, y, 2, 1, 金);
      填矩(p, cx + 半 + 1, y, 2, 1, 金);
    }
    填矩(p, cx - 18, 112, 37, 5, 饰);
  } else if (扮.衣 === '纱丽') {
    // 短衫，外面斜披一幅镶边的布
    for (let y = 76; y < 86; y++) for (let x = cx - 9; x <= cx + 9; x++) p.put(x, y, pick(肤, 0.7, x, y, 0.2));
    for (let y = 84; y < 128; y++) for (let x = cx - 17; x <= cx + 17; x++) if (x - cx > (y - 104) * 0.8) p.put(x, y, pick(mkRamp(['#a8762c', '#d49a3c', '#ecc674']), 0.6 - Math.abs(x - cx) * 0.015, x, y, 0.3));
    for (let y = 80; y < 128; y++) {
      const x = Math.round(cx + (y - 104) * 0.8);
      if (Math.abs(x - cx) < 肩宽(y) - 1) { 填矩(p, x - 2, y, 3, 1, 金); p.put(x - 3, y, 暗金); }
    }
  } else {
    // 裹布：横条与小方块的织纹
    for (let y = 88; y < 128; y++) {
      const 半 = y < 96 ? 18 : 肩宽(y);
      for (let x = Math.ceil(cx - 半); x <= cx + 半; x++) {
        const 条 = Math.floor((y - 88) / 5) % 3;
        const 格 = Math.floor((x + 96) / 5) % 2;
        const c = 条 === 0 ? 衣[1]! : 条 === 1 ? (格 ? 饰 : 衣[0]!) : 格 ? 衣[2]! : hex('#2a4a3a');
        p.put(x, y, shade(c, 1.06 - Math.abs(x - cx) * 0.012));
      }
    }
    填矩(p, cx - 18, 87, 37, 2, 金);
    for (let i = -9; i <= 9; i++) {
      const y = 82 - Math.round((i * i) / 16);
      填矩(p, cx + i, y, 1, 2, i % 2 ? hex('#c8402c') : 金);
    }
  }
  // 围裙
  if (扮.衣 === '紧身衣' && 身份 === '酒保') {
    for (let y = 114; y < 128; y++) for (let x = cx - 15; x <= cx + 15; x++) p.put(x, y, pick(白布, 0.8 - Math.abs(x - cx) * 0.025, x, y, 0.3));
    填矩(p, cx - 15, 113, 31, 2, 白布[0]!);
  }

  // 4. 脸：额宽颌窄
  const 脸半 = (y: number) => {
    const ny = (y - 45) / 21;
    if (Math.abs(ny) > 1) return 0;
    return 17 * Math.sqrt(1 - ny * ny) * (ny > 0.1 ? 1 - (ny - 0.1) * 0.2 : 1);
  };
  for (let y = 24; y <= 66; y++) {
    const 半 = 脸半(y);
    for (let x = Math.ceil(cx - 半); x <= cx + 半; x++) p.put(x, y, pick(肤, 0.9 - ((x - cx) / 17) * 0.16 - ((y - 45) / 21) * 0.14, x, y, 0.25));
  }
  if (!蒙头) for (const s of [-1, 1]) {
    画椭(p, cx + s * 17, 47, 2.4, 4, () => (s < 0 ? 肤暗 : 肤[1]!));
    填矩(p, cx + s * 17 - (s < 0 ? 1 : 0), 52, 2, 3, 老 ? 肤暗 : 金); // 耳坠
  }
  // 腮红
  const 红 = 表情 === '微醺' ? 0.5 : 老 ? 0.06 : 0.2;
  for (const s of [-1, 1]) 画椭(p, cx + s * 10, 53, 4, 2.4, (x, y) => mix(p.get(x, y), hex('#dc5a4e'), 红));

  // 5. 眉眼口鼻
  const 眉 = mix(发, 肤[1]!, 0.15);
  const 眉高 = 表情 === '笑' || 表情 === '微醺' ? 36 : 37;
  for (const s of [-1, 1]) for (let i = 0; i <= 8; i++) {
    const y = 表情 === '肃' ? 38 - Math.round((i - 4) * 0.3) : 眉高 + (i < 2 ? 1 : i > 6 ? 1 : 0);
    p.put(cx + s * (4 + i), y, 眉);
  }
  const 瞳 = 风格 === 'northern' || 风格 === 'english' ? hex('#3a5a72') : hex('#3a2418');
  for (const s of [-1, 1]) {
    const ex = cx + s * 8;
    if (表情 === '笑' || 表情 === '微醺') {
      for (let i = -3; i <= 3; i++) p.put(ex + i, 45 - (Math.abs(i) < 2 ? 2 : Math.abs(i) < 3 ? 1 : 0), INK);
      p.put(ex + s * 4, 44, INK);
    } else {
      填矩(p, ex - 3, 43, 7, 4, hex('#f6f0e6'));
      填矩(p, ex - 3, 42, 7, 1, INK);
      p.put(ex + s * 4, 42, INK); // 睫毛
      p.put(ex + s * 4, 41, INK);
      填矩(p, ex - 1, 42, 4, 5, 瞳);
      填矩(p, ex, 43, 2, 3, INK);
      p.put(ex, 43, hex('#ffffff'));
      p.put(ex - s * 3, 43, 肤[1]!);
      p.put(ex - s * 3, 46, 肤[1]!);
      p.put(ex + s * 3, 46, 肤[1]!);
    }
  }
  填矩(p, cx, 51, 2, 1, 肤暗);
  p.put(cx + 1, 50, 肤暗);
  const 唇 = mix(hex('#b03c3a'), 肤[0]!, 0.22);
  const 唇暗 = shade(唇, 0.7);
  if (表情 === '笑' || 表情 === '微醺') {
    for (let i = -4; i <= 4; i++) p.put(cx + i, 58 - (Math.abs(i) > 2 ? 1 : 0), 唇暗);
    填矩(p, cx - 2, 57, 5, 1, hex('#f4ece0'));
    填矩(p, cx - 2, 59, 5, 1, 唇);
  } else if (表情 === '谈') {
    画椭(p, cx, 58, 3, 2, () => 唇暗);
    填矩(p, cx - 1, 60, 3, 1, 唇);
  } else {
    填矩(p, cx - 3, 57, 7, 1, 唇暗);
    if (表情 !== '肃') { p.put(cx - 4, 56, 唇暗); p.put(cx + 4, 56, 唇暗); }
    填矩(p, cx - 2, 58, 5, 1, 唇);
  }

  if (老) { // 额头、眼角、嘴边的皱纹
    for (const [y, 半] of [[33, 7], [35, 5]] as const) for (let i = -半; i <= 半; i++) if (i % 5) p.put(cx + i, y + (Math.abs(i) > 半 - 2 ? 1 : 0), 肤暗);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) p.put(cx + s * (5 + i), 49 + (i > 1 && i < 5 ? 1 : 0), 肤暗);
      for (let i = 0; i < 7; i++) p.put(cx + s * (5 + Math.floor(i / 2)), 53 + i, 肤暗);
      p.put(cx + s * 14, 45, 肤暗); p.put(cx + s * 14, 47, 肤暗);
    }
  }

  // 6. 前发：中分或斜分，两鬓垂下
  const 分 = 扮.发 === '高髻' || 扮.发 === '岛田' ? 0 : rnd() > 0.5 ? -5 : 5;
  if (!缠头) {
    画椭(p, cx, 42, 19.5, 22, (x, y) => {
      const d = Math.abs(x - cx - 分);
      const 际 = 扮.发 === '岛田' || 扮.发 === '高髻' ? 31 + Math.max(0, d - 9) * 1.1 : 29 + d * 0.62;
      const 鬓 = Math.abs(x - cx) > 15.5 && y < 56;
      return y < 际 || 鬓 ? 画发(x, y) : null;
    });
    if (!蒙头 && 扮.发 !== '高髻' && 扮.发 !== '岛田') for (let y = 21; y < 29; y++) p.put(cx + 分, y, shade(发, 0.6));
  }
  if (扮.发 === '披发' && !蒙头) for (const s of [-1, 1]) for (let y = 52; y < 90; y++) {
    const x = cx + s * (18 + Math.sin(y * 0.22) * 1.6);
    for (let i = -3; i <= 3; i++) p.put(Math.round(x + i), y, 画发(Math.round(x + i), y));
  }
  if (扮.发 === '双辫') for (const s of [-1, 1]) for (let y = 54; y < 104; y++) {
    const 节 = (y - 54) % 8;
    const x = cx + s * (18 - Math.max(0, 70 - y) * 0.05);
    const w = 节 < 1 ? 2 : 节 < 6 ? 4 : 3;
    for (let i = -w; i <= w; i++) p.put(Math.round(x + i), y, y > 98 ? 饰 : (i + 节) % 5 === 0 ? 发亮 : shade(发, 节 === 0 ? 0.7 : 1));
  }

  // 7. 头饰
  if (扮.饰 === '簪') {
    for (let i = 0; i < 22; i++) p.put(cx - 15 + i + 5, 21 - Math.floor(i / 4), 老 ? 暗金 : 金);
    if (!老) { 画椭(p, cx - 12, 21, 3, 3, () => 饰);
    p.put(cx - 12, 21, 金);
    for (let y = 25; y < 33; y += 2) p.put(cx - 13, y, 金);
    画椭(p, cx + 12, 25, 3, 2.6, () => hex('#e6a0a0')); }
  } else if (扮.饰 === '梳') {
    填矩(p, cx - 9, 21, 18, 3, hex('#b8452e'));
    填矩(p, cx - 9, 21, 18, 1, 金);
    for (let i = 0; i < 12; i++) p.put(cx + 10 + i, 17 - Math.floor(i / 3), 金);
    画椭(p, cx + 15, 23, 3.4, 3, () => hex('#eec0c4'));
    p.put(cx + 15, 23, 金);
  } else if (扮.饰 === '褶帽') {
    // 白布软帽：鼓起的帽身、一圈绸带、一圈荷叶边
    画椭(p, cx, 25, 21, 12, (x, y, nx, ny) => (ny < 0.3 ? pick(白布, 0.95 - Math.abs(nx) * 0.35 - (Math.abs(x - cx) % 6 === 0 ? 0.2 : 0), x, y, 0.25) : null));
    for (let x = cx - 20; x <= cx + 20; x++) 填矩(p, x, 26 + Math.round(((x - cx) * (x - cx)) / 90), 1, 3, 衣[1]!);
    for (let x = cx - 22; x <= cx + 22; x++) {
      const 垂 = Math.round(((x - cx) * (x - cx)) / 90);
      填矩(p, x, 28 + 垂, 1, 3 + (((x + 96) >> 1) % 2), 白布[((x + 96) >> 1) % 2 ? 1 : 2]!);
    }
  } else if (扮.饰 === '白头巾') {
    画椭(p, cx, 26, 21, 16, (x, y, nx, ny) => (y < 27 + Math.abs(nx) * 14 ? pick(白布, 0.95 - Math.abs(nx) * 0.4 - Math.max(0, ny) * 0.2, x, y, 0.25) : null));
    for (const s of [-1, 1]) for (let y = 38; y < 50; y++) 填矩(p, cx + s * 20 - 2 + (s > 0 ? Math.floor((y - 38) / 5) : -Math.floor((y - 38) / 5)), y, 4, 1, 白布[s < 0 ? 1 : 2]!);
    for (let x = cx - 18; x <= cx + 18; x++) p.put(x, Math.round(26 + (Math.abs(x - cx) / 21) * 14), 饰);
  } else if (扮.饰 === '花') {
    // 高梳与鬓边花
    for (let x = cx - 9; x <= cx + 9; x++) 填矩(p, x, 14 + Math.round((x - cx) ** 2 / 22), 1, 7, (x - cx) % 3 === 0 ? 暗金 : hex('#5a3420'));
    for (const [dx, dy] of [[0, -3], [3, 0], [0, 3], [-3, 0]] as const) 画椭(p, cx + 16 + dx, 33 + dy, 2.6, 2.6, () => hex('#d03a34'));
    画椭(p, cx + 16, 33, 1.5, 1.5, () => 金);
  } else if (扮.饰 === '发带') {
    for (let x = cx - 19; x <= cx + 19; x++) {
      const y = 24 + Math.round(((x - cx) * (x - cx)) / 60);
      填矩(p, x, y, 1, 4, 衣[1]!);
      p.put(x, y, 衣[2]!);
    }
  } else if (蒙头) {
    // 布从头顶搭下来，露出一线头发
    画椭(p, cx, 40, 24, 29, (x, y, nx) => {
      const 内 = ((x - cx) / 18.5) ** 2 + ((y - 48) / 24) ** 2 < 1;
      return 内 || y > 62 ? null : pick(巾, 0.9 - Math.abs(nx) * 0.4 - ((x + y) % 11 === 0 ? 0.16 : 0), x, y, 0.3);
    });
    for (const s of [-1, 1]) for (let y = 60; y < 128; y++) {
      const 内 = Math.max(9, 17 - Math.max(0, y - 62) * 0.12) + (扮.饰 === '纱丽' ? 6 : 0);
      const 外 = 24 + (y - 50) * 0.13;
      if (扮.饰 === '纱丽' && s > 0 && y > 84) continue;
      for (let k = 内; k <= 外; k++) p.put(Math.round(cx + s * k), y, pick(巾, 0.85 - (k - 内) * 0.05, Math.round(cx + s * k), y, 0.3));
      p.put(Math.round(cx + s * 内), y, 扮.饰 === '纱丽' ? 金 : 白布[0]!);
    }
    if (扮.饰 === '纱丽') {
      for (let a = 0.12; a < 3.02; a += 0.02) 填矩(p, Math.round(cx + Math.cos(a) * 18.5), Math.round(48 - Math.sin(a) * 24), 2, 2, 金);
      填矩(p, cx, 34, 2, 2, hex('#c0302c'));
      p.put(cx + 3, 51, 金);
    } else if (风格 === 'ottoman') {
      for (let x = cx - 13; x <= cx + 13; x += 3) 画椭(p, x, 29 + Math.round(((x - cx) ** 2) / 42), 1.3, 1.6, () => 金);
    }
  } else if (缠头) {
    画椭(p, cx, 20, 23, 16, (x, y, nx, ny) => {
      if (ny > 0.62 - Math.abs(nx) * 0.1) return null;
      const 褶 = Math.floor((x * 0.6 + y + 96) / 5) % 4;
      return shade(褶 === 0 ? 饰 : 褶 === 2 ? 衣[2]! : 衣[1]!, 1.08 - Math.abs(nx) * 0.25);
    });
    画椭(p, cx + 13, 8, 7, 5.5, (x, y) => ((x + y) % 5 === 0 ? 饰 : 衣[1]!));
    for (let x = cx - 18; x <= cx + 18; x++) 填矩(p, x, 28 + Math.round(((x - cx) ** 2) / 70), 1, 2, 衣[0]!);
  }

  // 8. 手里的东西：酒馆端杯壶，客栈拿钥匙
  const 手 = (x: number, y: number) => {
    画椭(p, x, y, 5, 4, (px, py) => pick(肤, 0.75, px, py, 0.2));
    for (let i = -2; i <= 2; i += 2) p.put(x + i, y + 2, 肤暗);
  };
  if (身份 === '酒保') {
    const x = cx + 20;
    if (风格 === 'english' || 风格 === 'northern') {
      const 锡 = mkRamp(['#6a6c70', '#9a9da2', '#cfd2d4']);
      填矩(p, x + 7, 96, 4, 10, 锡[0]!);
      填矩(p, x + 7, 98, 2, 6, 衣[0]!);
      for (let y = 92; y < 110; y++) for (let i = -6; i <= 6; i++) p.put(x + i, y, pick(锡, 0.75 - i * 0.06, x + i, y, 0.25));
      画椭(p, x, 91, 7.5, 3.6, () => hex('#fbf4e2'));
      画椭(p, x - 3, 89, 3, 2.4, () => hex('#ffffff'));
      手(x - 2, 111);
    } else if (扮.衣 === '裹布') {
      画椭(p, x, 104, 9, 7, (_x, py, nx) => (py < 103 ? null : shade(hex('#a8702e'), 1.15 - Math.abs(nx) * 0.4)));
      填矩(p, x - 8, 102, 17, 2, hex('#f0e6cc'));
      手(x - 2, 112);
    } else {
      // 细颈壶
      const 壶 = 风格 === 'chinese' || 风格 === 'japanese' ? mkRamp(['#7c94b4', '#c4d2e0', '#f4f6f4']) : 扮.衣 === '紧身衣' ? mkRamp(['#7a3c24', '#b0603a', '#d89468']) : mkRamp(['#7a4e1c', '#b8822e', '#e8c06a']);
      画椭(p, x, 104, 8, 7, (px, py, nx) => pick(壶, 0.75 - nx * 0.4, px, py, 0.25));
      填矩(p, x - 2, 91, 5, 8, 壶[1]!);
      填矩(p, x - 3, 90, 7, 2, 壶[2]!);
      for (let i = 0; i < 7; i++) 填矩(p, x + 7 + Math.floor(i / 2), 103 - i, 2, 2, 壶[1]!);
      手(x - 2, 112);
    }
  } else if (身份 === '客栈主') {
    手(cx + 15, 112);
    画椭(p, cx + 15, 117, 4, 4, (_x, _y, nx, ny) => (nx * nx + ny * ny > 0.4 ? 金 : null));
    填矩(p, cx + 13, 120, 2, 8, 金);
    填矩(p, cx + 15, 125, 3, 2, 暗金);
    填矩(p, cx + 17, 119, 2, 8, 暗金);
  }

  描边(p);
  return p;
}
