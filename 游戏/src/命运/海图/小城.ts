// 大地图上的小城摆件：每种风格挑几栋最认得出的房子。宽深高都是城里的格子数，比 = 缩小多少。
import type { Building } from '../../port/layout.ts';

type 屋 = Partial<Building> & Pick<Building, 'x' | 'z' | 'w' | 'd'>;
export interface 城样 { 风格: string; 宽: number; 深: number; 高: number; 比: number; 屋: 屋[] }

export const 城样们: Record<string, 城样> = {
  泉州: { 风格: 'chinese', 宽: 22, 深: 16, 高: 15, 比: 0.15, 屋: [
    { x: 17, z: 1, w: 4, d: 4, kind: 'landmark', floors: 5, roof: 'hip', wall: 'stone', features: ['belltower'], variant: 11 },
    { x: 7, z: 0, w: 9, d: 8, kind: 'temple', wall: 'brick', variant: 11 },
    { x: 0, z: 2, w: 5, d: 5, kind: 'landmark', floors: 2, roof: 'hip', wall: 'brick', variant: 4 },
    { x: 1, z: 10, w: 5, d: 5, kind: 'guild', wall: 'brick', variant: 3 }, { x: 8, z: 11, w: 5, d: 4, kind: 'house', floors: 2, wall: 'brick', variant: 5 }, { x: 15, z: 10, w: 6, d: 5, kind: 'house', wall: 'brick', variant: 8 },
  ] },
  印度: { 风格: 'indian', 宽: 22, 深: 17, 高: 14, 比: 0.15, 屋: [
    { x: 11, z: 7, w: 6, d: 4, kind: 'landmark', floors: 4, floorHeight: 2.6, roof: 'hip', roofTile: 'glazed', wall: 'stone', features: ['belltower'], variant: 7 },
    { x: 9, z: 0, w: 9, d: 7, kind: 'temple', floors: 2, roof: 'hip', roofTile: 'glazed', wall: 'plaster', variant: 2 },
    { x: 1, z: 2, w: 6, d: 6, kind: 'palace', floors: 2, roof: 'hip', wall: 'whitewash', features: ['balcony'], variant: 12 },
    { x: 0, z: 12, w: 4, d: 4, roof: 'hip', wall: 'whitewash', variant: 10 }, { x: 6, z: 12, w: 4, d: 4, roof: 'hip', wall: 'plaster', variant: 4 }, { x: 18, z: 11, w: 4, d: 4, roof: 'hip', wall: 'whitewash', variant: 15 },
  ] },
  伦敦: { 风格: 'english', 宽: 24, 深: 17, 高: 16, 比: 0.15, 屋: [
    { x: 0, z: 0, w: 11, d: 9, kind: 'temple', floors: 2, floorHeight: 3, roof: 'dome', roofTile: 'plastered', wall: 'stone', variant: 3 },
    { x: 12, z: 1, w: 5, d: 8, kind: 'temple', floorHeight: 4, roofTile: 'slate', wall: 'stone', features: ['belltower'], variant: 1 },
    { x: 18, z: 1, w: 6, d: 6, kind: 'landmark', floors: 3, roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['crenellated'], variant: 2 },
    { x: 1, z: 12, w: 6, d: 4, kind: 'house', floors: 2, wall: 'brick', variant: 1 }, { x: 7, z: 12, w: 5, d: 4, kind: 'house', floors: 2, roofTile: 'slate', wall: 'brick', variant: 6 },
    { x: 14, z: 12, w: 3, d: 3, kind: 'landmark', floors: 5, floorHeight: 2.6, roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['belltower'], variant: 1 }, { x: 19, z: 11, w: 4, d: 5, kind: 'house', floors: 2, wall: 'timber', variant: 6 },
  ] },
  黎凡特港: { 风格: 'arabian', 宽: 16, 深: 12, 高: 9, 比: 0.13, 屋: [
    { x: 1, z: 0, w: 5, d: 5, kind: 'temple', roof: 'dome', roofTile: 'plastered', wall: 'stone', variant: 2 }, { x: 7, z: 1, w: 3, d: 3, kind: 'landmark', floors: 5, roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['belltower'], variant: 2 },
    { x: 11, z: 1, w: 5, d: 4, kind: 'house', floors: 2, roof: 'flat', roofTile: 'plastered', wall: 'plaster', variant: 6 }, { x: 0, z: 7, w: 5, d: 4, kind: 'house', roof: 'flat', roofTile: 'plastered', wall: 'whitewash', variant: 3 },
    { x: 6, z: 7, w: 5, d: 5, kind: 'market', roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['arcade'], variant: 8 }, { x: 12, z: 8, w: 4, d: 4, kind: 'house', roof: 'flat', roofTile: 'plastered', wall: 'stone', variant: 11 },
  ] },
  闽村: { 风格: 'chinese', 宽: 14, 深: 11, 高: 7, 比: 0.12, 屋: [{ x: 0, z: 0, w: 6, d: 5, kind: 'temple', wall: 'brick', variant: 2 }, { x: 8, z: 1, w: 5, d: 4, floors: 2, wall: 'brick', variant: 5 }, { x: 1, z: 7, w: 4, d: 4, wall: 'stone', variant: 6 }, { x: 7, z: 7, w: 5, d: 4, wall: 'brick', variant: 14 }] },
};
/** 站：引擎港口 id、岸上那座城的中文名、经纬、用哪个摆件。内陆的城写它的外港（阿勒颇的船停在伊斯肯德伦） */
export const 站: [string, string, number, number, string][] = [
  ['fujian', '泉州', 118.6, 24.88, '泉州'], ['coromandel', '马德拉斯', 80.27, 13.03, '印度'], ['london', '伦敦', 0.6, 51.66, '伦敦'], ['aleppo', '伊斯肯德伦', 36.17, 36.58, '黎凡特港'], ['yuegang', '月港', 117.85, 24.41, '闽村'], ['canton', '广州', 113.25, 23.12, '闽村'],
];
