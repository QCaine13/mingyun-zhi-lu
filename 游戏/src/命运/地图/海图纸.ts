// 航海大地图的底：真实的海岸和山，画成一张旧海图。八分之一度一个像素，画一次就留着。
import type { World } from '../../world/world.ts';
import { hash2 } from '../../sea/coords.ts';
import { hex, pick, ramp, bayer } from '../../art/pixcore.ts';
import { 气候 } from '../海图/气候.ts';

export const 界 = { 西: -180, 东: 180, 北: 66, 南: -58 } as const;
export const 每度 = 8;
/** 海的名字：写在哪、多大字（按度） */
export const 海名: [string, number, number, number][] = [['大西洋', -34, 26, 3.4], ['南大西洋', -14, -22, 2.8], ['印度洋', 76, -14, 3.4], ['地中海', 19, 34.6, 1.1], ['加勒比海', -74, 15, 1.5], ['阿拉伯海', 64, 14.5, 1.7], ['孟加拉湾', 88, 14, 1.4], ['南海', 114, 14.5, 1.6], ['东海', 125.5, 28.6, 1.1], ['北海', 3, 56.2, 0.95], ['波罗的海', 19.6, 56.4, 0.62], ['太平洋', 152, 22, 3], ['太平洋', -140, 8, 3.8], ['南太平洋', -120, -28, 3.2], ['南大洋', 80, -48, 3]];

export function 画海图(w: Pick<World, 'grid' | 'mask' | 'relief'>): HTMLCanvasElement {
  const W = (界.东 - 界.西) * 每度, H = (界.北 - 界.南) * 每度, x0 = (界.西 + 180) * 每度, y0 = (90 - 界.北) * 每度, G = w.grid.width;
  const 陆 = new Uint8Array(W * H), 离 = new Uint8Array(W * H).fill(255);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (w.mask[(y + y0) * G + x + x0] === 0) { 陆[y * W + x] = 1; 离[y * W + x] = 0; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (x) 离[i] = Math.min(离[i], 离[i - 1] + 1); if (y) 离[i] = Math.min(离[i], 离[i - W] + 1); }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (x < W - 1) 离[i] = Math.min(离[i], 离[i + 1] + 1); if (y < H - 1) 离[i] = Math.min(离[i], 离[i + W] + 1); }
  const 布 = document.createElement('canvas'); 布.width = W; 布.height = H;
  const g = 布.getContext('2d')!, d = g.createImageData(W, H);
  const 海 = ramp('#7fa6a4', '#8db3ad', '#9cbfb5', '#aeccbd', '#c4d8c4'), 绿 = ramp('#a9ac6c', '#bdbb7e', '#d0c98f'), 黄 = ramp('#d3b878', '#e2ca8d', '#eed9a2'), 白 = ramp('#c9cdc0', '#dcddcd', '#ecebdc'), 墨 = hex('#4a2f1a'), 岸 = hex('#6d938f');
  const 干带 = new Set(['荒漠', '草原', '稀树', '地中海']);
  let 带 = '温带';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, 纹 = hash2(x >> 2, y >> 2, 5) * 0.16; let c;
    if (陆[i]) {
      if (x % 4 === 0) 带 = 气候(界.西 + x / 每度, 界.北 - (y & ~3) / 每度);
      const 临海 = (x && !陆[i - 1]) || (x < W - 1 && !陆[i + 1]) || (y && !陆[i - W]) || (y < H - 1 && !陆[i + W]);
      c = 临海 ? 墨 : pick(干带.has(带) ? 黄 : 带 === '苔原' || 带 === '冰雪' ? 白 : 绿, 0.62 + 纹 - w.relief[(y + y0) * G + x + x0] * 0.1, x, y, 0.8);
    } else {
      const l = 离[i]; // 贴岸一圈横线，是老海图画浅水的办法
      c = l < 7 && y % 3 === 0 && bayer(x, y) > l / 9 ? 岸 : pick(海, l < 3 ? 0.95 : 0.82 - w.relief[(y + y0) * G + x + x0] * 0.15 + 纹 * 0.5, x, y, 0.7);
    }
    d.data[i * 4] = c[0]; d.data[i * 4 + 1] = c[1]; d.data[i * 4 + 2] = c[2]; d.data[i * 4 + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  const 点 = (色: string, x: number, y: number, a = 1, b = 1) => { g.fillStyle = 色; g.fillRect(x, y, a, b); };
  // 经纬线十度一道，赤道和两条回归线用红
  for (let 纬 = -50; 纬 <= 60; 纬 += 10) for (let x = 0; x < W; x += 3) if (!陆[(界.北 - 纬) * 每度 * W + x]) 点(纬 ? '#5f878466' : '#a8432c99', x, (界.北 - 纬) * 每度, 纬 ? 1 : 2);
  for (let 经 = -170; 经 <= 170; 经 += 10) for (let y = 0; y < H; y += 3) if (!陆[y * W + (经 - 界.西) * 每度]) 点('#5f878466', (经 - 界.西) * 每度, y);
  for (const 纬 of [23.5, -23.5]) for (let x = 0; x < W; x += 6) if (!陆[(界.北 - 纬) * 每度 * W + x]) 点('#a8432c70', x, (界.北 - 纬) * 每度, 3);
  // 山一座座立着，树一丛丛站着：北边的先画，南边的压上去
  for (let y = 6; y < H - 2; y += 7) for (let x = 5; x < W - 6; x += 9) {
    const px = x + Math.floor(hash2(x, y, 1) * 6), py = y + Math.floor(hash2(x, y, 2) * 5); if (!陆[Math.min(H - 1, py) * W + px] || !陆[Math.min(H - 1, py) * W + Math.min(W - 1, px + 4)] || !陆[Math.min(H - 1, py) * W + Math.max(0, px - 4)]) continue;
    const 高 = w.relief[(py + y0) * G + px + x0], 运 = hash2(x, y, 3), 冷 = 气候(界.西 + px / 每度, 界.北 - py / 每度);
    if (高 >= 2 && 运 < 0.14 + 高 * 0.13) {
      const h = 3 + 高 + (运 * 10 | 0) % 2;
      for (let k = 0; k <= h; k++) { 点('#5a3b22', px - k - 1, py - h + k); 点('#5a3b22', px + k + 1, py - h + k); 点(高 > 2 && k < 3 ? '#fbf6e6' : '#e6d3a2', px - k, py - h + k, k + 1); 点(高 > 2 && k < 2 ? '#d9d6c8' : '#a5825a', px + 1, py - h + k, k); } 点('#5a3b22', px, py - h - 1);
    } else if (高 < 2 && 运 < 0.26 && !['荒漠', '草原', '苔原', '冰雪', '稀树'].includes(冷)) { 点('#4c5a2c', px - 1, py - 3, 3, 3); 点('#76873f', px - 1, py - 3, 2, 1); 点('#5a3b22', px, py); if (运 < 0.13) { 点('#4c5a2c', px + 3, py - 2, 3, 3); 点('#76873f', px + 3, py - 2, 2, 1); 点('#5a3b22', px + 4, py + 1); } }
    else if (冷 === '荒漠' && 高 < 2 && 运 < 0.2) { 点('#b8955a', px - 2, py, 2); 点('#b8955a', px, py - 1, 2); 点('#b8955a', px + 2, py, 2); }
  }
  return 布;
}
