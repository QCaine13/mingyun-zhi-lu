// 大地图上的小城摆件：每种风格挑几栋最认得出的房子。宽深高都是城里的格子数，比 = 缩小多少。
import type { Building } from '../../port/layout.ts';
import type { World } from '../../world/world.ts';
import { 点到, 近水, type 点 } from './航线.ts';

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
  布里斯托尔: { 风格: 'english', 宽: 20, 深: 15, 高: 13, 比: 0.14, 屋: [
    { x: 1, z: 0, w: 6, d: 8, kind: 'temple', floorHeight: 4, roofTile: 'slate', wall: 'stone', features: ['belltower'], variant: 3 },
    { x: 9, z: 1, w: 5, d: 5, kind: 'house', floors: 3, wall: 'timber', variant: 4 }, { x: 15, z: 2, w: 5, d: 5, kind: 'house', floors: 2, wall: 'brick', variant: 6 },
    { x: 1, z: 10, w: 5, d: 4, kind: 'house', floors: 2, wall: 'brick', variant: 1 }, { x: 8, z: 9, w: 5, d: 4, kind: 'house', floors: 2, wall: 'timber', variant: 2 }, { x: 15, z: 10, w: 5, d: 4, kind: 'warehouse', floors: 2, wall: 'brick', variant: 5 },
  ] },
  利物浦: { 风格: 'english', 宽: 16, 深: 12, 高: 9, 比: 0.13, 屋: [
    { x: 9, z: 0, w: 6, d: 5, kind: 'landmark', floors: 2, roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['crenellated'], variant: 3 },
    { x: 1, z: 1, w: 4, d: 6, kind: 'temple', floorHeight: 3, roofTile: 'slate', wall: 'stone', features: ['belltower'], variant: 1 },
    { x: 1, z: 8, w: 4, d: 4, kind: 'house', floors: 1, wall: 'whitewash', variant: 2 }, { x: 7, z: 8, w: 4, d: 4, kind: 'house', floors: 2, wall: 'timber', variant: 5 }, { x: 12, z: 8, w: 4, d: 4, kind: 'house', floors: 1, wall: 'whitewash', variant: 7 },
  ] },
  // 巴黎的船停在塞纳河口的勒阿弗尔：圆塔城堡、带尖塔的教堂、石头和木架相间的房子
  勒阿弗尔: { 风格: 'french', 宽: 23, 深: 16, 高: 15, 比: 0.135, 屋: [
    { x: 2, z: 2, w: 8, d: 6, kind: 'landmark', floors: 2, floorHeight: 3, roof: 'flat', roofTile: 'slate', wall: 'stone', features: ['crenellated'], variant: 1 },
    { x: 13, z: 0, w: 6, d: 8, kind: 'temple', floorHeight: 4.5, roofTile: 'slate', wall: 'stone', features: ['belltower'], variant: 1 },
    { x: 0, z: 11, w: 5, d: 4, kind: 'house', floors: 3, roofTile: 'slate', wall: 'stone', variant: 2 }, { x: 5, z: 11, w: 4, d: 4, kind: 'house', floors: 2, wall: 'timber', variant: 5 },
    { x: 11, z: 11, w: 6, d: 5, kind: 'harbor', floors: 2, floorHeight: 2.8, roof: 'hip', roofTile: 'slate', wall: 'stone', variant: 3 }, { x: 19, z: 11, w: 4, d: 4, kind: 'house', floors: 3, roofTile: 'slate', wall: 'brick', variant: 6 },
  ] },
  南特: { 风格: 'french', 宽: 20, 深: 15, 高: 14, 比: 0.14, 屋: [
    { x: 1, z: 0, w: 8, d: 7, kind: 'temple', floorHeight: 4.5, roofTile: 'slate', wall: 'stone', features: ['belltower'], variant: 2 },
    { x: 12, z: 2, w: 6, d: 5, kind: 'landmark', floors: 2, floorHeight: 2.8, roof: 'flat', roofTile: 'slate', wall: 'stone', features: ['crenellated'], variant: 1 },
    { x: 1, z: 10, w: 5, d: 4, kind: 'house', floors: 2, roofTile: 'slate', wall: 'stone', variant: 3 }, { x: 8, z: 10, w: 4, d: 4, kind: 'house', floors: 2, wall: 'timber', variant: 4 }, { x: 14, z: 10, w: 5, d: 4, kind: 'house', floors: 2, roofTile: 'slate', wall: 'plaster', variant: 1 },
  ] },
  马赛: { 风格: 'italian', 宽: 17, 深: 12, 高: 10, 比: 0.13, 屋: [
    { x: 0, z: 1, w: 3, d: 3, kind: 'landmark', floors: 4, floorHeight: 2, roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['crenellated'], variant: 1 },
    { x: 11, z: 0, w: 6, d: 5, kind: 'landmark', floors: 2, floorHeight: 2.2, roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['crenellated'], variant: 1 },
    { x: 5, z: 0, w: 4, d: 5, kind: 'temple', floorHeight: 3, wall: 'stone', variant: 4 },
    { x: 1, z: 8, w: 4, d: 4, kind: 'house', floors: 2, roof: 'hip', wall: 'plaster', variant: 1 }, { x: 7, z: 8, w: 4, d: 4, kind: 'house', floors: 2, roof: 'hip', wall: 'whitewash', variant: 4 }, { x: 13, z: 8, w: 4, d: 4, kind: 'house', floors: 1, roof: 'hip', wall: 'plaster', variant: 10 },
  ] },
  黎凡特港: { 风格: 'arabian', 宽: 16, 深: 12, 高: 9, 比: 0.13, 屋: [
    { x: 1, z: 0, w: 5, d: 5, kind: 'temple', roof: 'dome', roofTile: 'plastered', wall: 'stone', variant: 2 }, { x: 7, z: 1, w: 3, d: 3, kind: 'landmark', floors: 5, roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['belltower'], variant: 2 },
    { x: 11, z: 1, w: 5, d: 4, kind: 'house', floors: 2, roof: 'flat', roofTile: 'plastered', wall: 'plaster', variant: 6 }, { x: 0, z: 7, w: 5, d: 4, kind: 'house', roof: 'flat', roofTile: 'plastered', wall: 'whitewash', variant: 3 },
    { x: 6, z: 7, w: 5, d: 5, kind: 'market', roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['arcade'], variant: 8 }, { x: 12, z: 8, w: 4, d: 4, kind: 'house', roof: 'flat', roofTile: 'plastered', wall: 'stone', variant: 11 },
  ] },
  阿姆斯特丹: { 风格: 'northern', 宽: 22, 深: 16, 高: 15, 比: 0.15, 屋: [
    { x: 1, z: 1, w: 4, d: 4, kind: 'landmark', floors: 4, roof: 'flat', roofTile: 'slate', wall: 'brick', features: ['belltower'], variant: 3 }, { x: 7, z: 0, w: 10, d: 7, kind: 'palace', floors: 3, roof: 'hip', roofTile: 'slate', wall: 'stone', variant: 2 }, { x: 1, z: 11, w: 4, d: 5, kind: 'house', floors: 3, wall: 'brick', variant: 1 }, { x: 5, z: 11, w: 4, d: 5, kind: 'house', floors: 3, wall: 'brick', variant: 4 }, { x: 9, z: 11, w: 4, d: 5, kind: 'house', floors: 3, wall: 'brick', variant: 7 }, { x: 13, z: 11, w: 4, d: 5, kind: 'house', floors: 3, wall: 'brick', variant: 10 }, { x: 17, z: 11, w: 4, d: 5, kind: 'house', floors: 3, wall: 'brick', variant: 13 },
  ] },
  鹿特丹: { 风格: 'northern', 宽: 20, 深: 15, 高: 13, 比: 0.14, 屋: [
    { x: 1, z: 1, w: 4, d: 4, kind: 'landmark', floors: 4, floorHeight: 2.7, roof: 'flat', roofTile: 'slate', wall: 'stone', features: ['crenellated'], variant: 2, style: 'english' }, { x: 5, z: 0, w: 8, d: 6, kind: 'temple', floors: 1, floorHeight: 4, roof: 'gable', ridge: 'x', roofTile: 'slate', wall: 'brick', variant: 2 },
    { x: 15, z: 1, w: 4, d: 5, kind: 'warehouse', floors: 3, wall: 'brick', variant: 5 }, { x: 1, z: 10, w: 4, d: 4, kind: 'house', floors: 2, wall: 'brick', variant: 1 }, { x: 6, z: 10, w: 4, d: 4, kind: 'house', floors: 3, wall: 'brick', variant: 6 }, { x: 11, z: 10, w: 4, d: 4, kind: 'house', floors: 2, wall: 'timber', variant: 9 }, { x: 16, z: 10, w: 4, d: 4, kind: 'house', floors: 2, wall: 'brick', variant: 12 },
  ] },
  米德尔堡: { 风格: 'northern', 宽: 16, 深: 12, 高: 12, 比: 0.13, 屋: [
    { x: 1, z: 1, w: 3, d: 3, kind: 'landmark', floors: 5, floorHeight: 2.4, roof: 'flat', roofTile: 'slate', wall: 'brick', features: ['belltower'], variant: 2 }, { x: 6, z: 0, w: 9, d: 5, kind: 'palace', floors: 2, roof: 'hip', roofTile: 'slate', wall: 'stone', variant: 1 },
    { x: 0, z: 8, w: 4, d: 4, kind: 'house', floors: 2, wall: 'brick', variant: 5 }, { x: 6, z: 8, w: 4, d: 4, kind: 'house', floors: 2, wall: 'brick', variant: 0 }, { x: 12, z: 8, w: 4, d: 4, kind: 'house', floors: 1, wall: 'whitewash', variant: 7 },
  ] },
  斯德哥尔摩: { 风格: 'northern', 宽: 20, 深: 16, 高: 15, 比: 0.14, 屋: [
    { x: 2, z: 1, w: 4, d: 4, kind: 'landmark', floors: 4, roof: 'flat', roofTile: 'slate', wall: 'brick', features: ['belltower'], variant: 2 }, { x: 9, z: 1, w: 8, d: 6, kind: 'landmark', floors: 3, roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['crenellated'], variant: 1 }, { x: 1, z: 11, w: 4, d: 5, kind: 'house', floors: 3, wall: 'plaster', variant: 1 }, { x: 5, z: 11, w: 4, d: 5, kind: 'house', floors: 3, wall: 'plaster', variant: 3 }, { x: 9, z: 11, w: 4, d: 5, kind: 'house', floors: 3, wall: 'plaster', variant: 5 }, { x: 13, z: 11, w: 4, d: 5, kind: 'house', floors: 3, wall: 'plaster', variant: 7 },
  ] },
  哥德堡: { 风格: 'northern', 宽: 18, 深: 13, 高: 12, 比: 0.13, 屋: [
    { x: 0, z: 0, w: 4, d: 4, kind: 'landmark', floors: 3, floorHeight: 2.8, roof: 'flat', roofTile: 'slate', wall: 'stone', features: ['crenellated'], variant: 1 }, { x: 7, z: 0, w: 8, d: 6, kind: 'temple', floors: 1, floorHeight: 4.2, roofTile: 'plastered', wall: 'brick', features: ['belltower'], variant: 3 },
    { x: 0, z: 9, w: 4, d: 4, kind: 'house', floors: 1, wall: 'timber', variant: 4 }, { x: 5, z: 9, w: 4, d: 4, kind: 'house', floors: 2, wall: 'timber', variant: 2 }, { x: 10, z: 9, w: 4, d: 4, kind: 'house', floors: 1, wall: 'timber', variant: 8 }, { x: 14, z: 9, w: 4, d: 4, kind: 'house', floors: 1, wall: 'timber', variant: 12 },
  ] },
  里加: { 风格: 'northern', 宽: 16, 深: 12, 高: 17, 比: 0.13, 屋: [
    { x: 0, z: 0, w: 7, d: 6, kind: 'temple', floors: 1, floorHeight: 4, wall: 'brick', variant: 2 }, { x: 8, z: 1, w: 3, d: 3, kind: 'landmark', floors: 6, floorHeight: 2.8, roof: 'flat', roofTile: 'plastered', wall: 'brick', features: ['belltower'], variant: 0 }, { x: 12, z: 2, w: 4, d: 4, kind: 'landmark', floors: 2, floorHeight: 2.8, roof: 'flat', roofTile: 'terracotta', wall: 'brick', features: ['crenellated'], variant: 2 },
    { x: 0, z: 8, w: 4, d: 4, kind: 'house', floors: 1, wall: 'plaster', variant: 5 }, { x: 6, z: 8, w: 4, d: 4, kind: 'house', floors: 2, wall: 'brick', variant: 0 }, { x: 12, z: 8, w: 4, d: 4, kind: 'house', floors: 1, wall: 'plaster', variant: 8 },
  ] },
  但泽: { 风格: 'northern', 宽: 20, 深: 16, 高: 15, 比: 0.14, 屋: [
    { x: 1, z: 0, w: 8, d: 9, kind: 'temple', floors: 2, floorHeight: 3, wall: 'brick', features: ['belltower'], variant: 3 }, { x: 12, z: 2, w: 3, d: 3, kind: 'landmark', floors: 5, roof: 'flat', roofTile: 'slate', wall: 'brick', features: ['belltower'], variant: 6 }, { x: 1, z: 11, w: 4, d: 5, kind: 'house', floors: 3, wall: 'brick', variant: 2 }, { x: 5, z: 11, w: 4, d: 5, kind: 'house', floors: 3, wall: 'brick', variant: 5 }, { x: 9, z: 11, w: 4, d: 5, kind: 'house', floors: 3, wall: 'brick', variant: 8 }, { x: 13, z: 11, w: 4, d: 5, kind: 'house', floors: 3, wall: 'brick', variant: 11 },
  ] },
  柯尼斯堡: { 风格: 'northern', 宽: 18, 深: 14, 高: 16, 比: 0.13, 屋: [
    { x: 0, z: 1, w: 10, d: 5, kind: 'palace', floors: 2, floorHeight: 2.5, roof: 'gable', roofTile: 'terracotta', wall: 'brick', variant: 1 }, { x: 11, z: 0, w: 3, d: 3, kind: 'landmark', floors: 6, floorHeight: 2.5, roof: 'flat', roofTile: 'terracotta', wall: 'brick', features: ['belltower'], variant: 2 },
    { x: 0, z: 10, w: 4, d: 4, kind: 'warehouse', floors: 2, wall: 'timber', variant: 3 }, { x: 4, z: 10, w: 4, d: 4, kind: 'warehouse', floors: 2, wall: 'timber', variant: 4 }, { x: 9, z: 10, w: 4, d: 4, kind: 'house', floors: 2, wall: 'plaster', variant: 2 }, { x: 14, z: 10, w: 4, d: 4, kind: 'house', floors: 2, wall: 'brick', variant: 9 },
  ] },
  哥本哈根: { 风格: 'northern', 宽: 20, 深: 15, 高: 15, 比: 0.14, 屋: [
    { x: 0, z: 0, w: 11, d: 5, kind: 'guild', floors: 1, floorHeight: 3.2, roof: 'hip', roofTile: 'plastered', wall: 'brick', variant: 0 }, { x: 12, z: 1, w: 3, d: 3, kind: 'landmark', floors: 5, floorHeight: 2.6, roof: 'flat', roofTile: 'plastered', wall: 'plaster', features: ['belltower'], variant: 1 }, { x: 16, z: 1, w: 4, d: 4, kind: 'landmark', floors: 4, floorHeight: 2.6, roof: 'flat', roofTile: 'slate', wall: 'brick', variant: 3 },
    { x: 0, z: 10, w: 4, d: 4, kind: 'house', floors: 3, wall: 'plaster', variant: 7 }, { x: 4, z: 10, w: 4, d: 4, kind: 'house', floors: 3, wall: 'brick', variant: 1 }, { x: 8, z: 10, w: 4, d: 4, kind: 'house', floors: 2, wall: 'plaster', variant: 14 }, { x: 15, z: 10, w: 4, d: 4, kind: 'house', floors: 3, wall: 'plaster', variant: 5 },
  ] },
  卑尔根: { 风格: 'northern', 宽: 16, 深: 12, 高: 11, 比: 0.13, 屋: [
    { x: 0, z: 0, w: 6, d: 5, kind: 'landmark', floors: 3, floorHeight: 2.4, roof: 'flat', roofTile: 'slate', wall: 'stone', features: ['crenellated'], variant: 2 }, { x: 9, z: 0, w: 6, d: 5, kind: 'temple', floors: 1, floorHeight: 3.6, roofTile: 'slate', wall: 'stone', features: ['belltower'], variant: 1 },
    { x: 0, z: 8, w: 4, d: 4, kind: 'house', floors: 2, wall: 'timber', variant: 1 }, { x: 4, z: 8, w: 4, d: 4, kind: 'house', floors: 2, wall: 'timber', variant: 5 }, { x: 8, z: 8, w: 4, d: 4, kind: 'house', floors: 2, wall: 'timber', variant: 9 }, { x: 12, z: 8, w: 4, d: 4, kind: 'house', floors: 2, wall: 'timber', variant: 3 },
  ] },
  里斯本: { 风格: 'iberian', 宽: 22, 深: 16, 高: 14, 比: 0.15, 屋: [
    { x: 1, z: 0, w: 7, d: 6, kind: 'landmark', floors: 4, roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['crenellated'], variant: 1 }, { x: 11, z: 1, w: 7, d: 7, kind: 'temple', floors: 3, wall: 'stone', features: ['belltower'], variant: 3 }, { x: 1, z: 10, w: 5, d: 5, kind: 'house', floors: 2, wall: 'whitewash', variant: 1 }, { x: 7, z: 10, w: 5, d: 5, kind: 'house', floors: 2, wall: 'plaster', variant: 6 }, { x: 13, z: 11, w: 4, d: 4, kind: 'house', floors: 1, wall: 'whitewash', variant: 4 }, { x: 18, z: 10, w: 4, d: 5, kind: 'house', floors: 2, wall: 'plaster', variant: 9 },
  ] },
  波尔图: { 风格: 'iberian', 宽: 20, 深: 15, 高: 14, 比: 0.14, 屋: [
    { x: 2, z: 0, w: 7, d: 7, kind: 'temple', floors: 2, floorHeight: 3, wall: 'stone', features: ['belltower'], variant: 1 }, { x: 12, z: 1, w: 6, d: 5, kind: 'palace', floors: 2, roof: 'hip', wall: 'stone', variant: 2 },
    { x: 0, z: 10, w: 4, d: 4, kind: 'house', floors: 3, wall: 'plaster', variant: 0 }, { x: 4, z: 10, w: 4, d: 4, kind: 'house', floors: 2, wall: 'stone', variant: 5 }, { x: 8, z: 10, w: 4, d: 4, kind: 'house', floors: 3, wall: 'plaster', variant: 9 }, { x: 15, z: 10, w: 5, d: 5, kind: 'warehouse', floors: 1, wall: 'stone', variant: 3 },
  ] },
  // 马德拉岛窄，摆件小一号，不然半座城泡在海里
  丰沙尔: { 风格: 'iberian', 宽: 12, 深: 7, 高: 8, 比: 0.125, 屋: [
    { x: 0, z: 0, w: 4, d: 4, kind: 'temple', floors: 1, floorHeight: 3.2, wall: 'whitewash', features: ['belltower'], variant: 0 }, { x: 7, z: 0, w: 5, d: 3, kind: 'landmark', floors: 2, floorHeight: 2, roof: 'flat', roofTile: 'plastered', wall: 'whitewash', features: ['crenellated'], variant: 1 },
    { x: 4, z: 4, w: 3, d: 3, kind: 'house', floors: 1, wall: 'whitewash', variant: 3 }, { x: 9, z: 4, w: 3, d: 3, kind: 'house', floors: 1, wall: 'plaster', variant: 2 },
  ] },
  加的斯: { 风格: 'iberian', 宽: 18, 深: 14, 高: 13, 比: 0.14, 屋: [
    { x: 2, z: 1, w: 3, d: 3, kind: 'landmark', floors: 5, roof: 'flat', roofTile: 'terracotta', wall: 'stone', features: ['belltower'], variant: 2 }, { x: 7, z: 0, w: 7, d: 7, kind: 'temple', floors: 2, wall: 'stone', variant: 4 }, { x: 0, z: 9, w: 4, d: 4, kind: 'house', floors: 3, wall: 'whitewash', variant: 2 }, { x: 5, z: 9, w: 4, d: 4, kind: 'house', floors: 2, wall: 'whitewash', variant: 7 }, { x: 10, z: 9, w: 3, d: 4, kind: 'house', floors: 3, wall: 'whitewash', variant: 10 }, { x: 14, z: 9, w: 4, d: 4, kind: 'house', floors: 2, wall: 'whitewash', variant: 12 },
  ] },
  马拉加: { 风格: 'iberian', 宽: 18, 深: 13, 高: 12, 比: 0.13, 屋: [
    { x: 0, z: 0, w: 7, d: 5, kind: 'landmark', floors: 2, floorHeight: 2.6, roof: 'flat', roofTile: 'plastered', wall: 'adobe', features: ['crenellated'], variant: 1 }, { x: 10, z: 0, w: 7, d: 7, kind: 'temple', floors: 2, floorHeight: 3, wall: 'stone', variant: 2 },
    { x: 0, z: 9, w: 4, d: 4, kind: 'house', floors: 2, wall: 'whitewash', variant: 4 }, { x: 7, z: 9, w: 4, d: 4, kind: 'house', floors: 1, wall: 'whitewash', variant: 9 }, { x: 13, z: 9, w: 4, d: 4, kind: 'house', floors: 2, wall: 'plaster', variant: 2 },
  ] },
  巴塞罗那: { 风格: 'iberian', 宽: 16, 深: 12, 高: 11, 比: 0.13, 屋: [
    { x: 1, z: 0, w: 7, d: 6, kind: 'temple', floors: 2, floorHeight: 2.8, wall: 'stone', features: ['belltower'], variant: 1 }, { x: 11, z: 1, w: 4, d: 4, kind: 'landmark', floors: 3, roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['crenellated'], variant: 2 },
    { x: 0, z: 8, w: 4, d: 4, kind: 'house', floors: 2, wall: 'stone', variant: 5 }, { x: 6, z: 8, w: 4, d: 4, kind: 'house', floors: 2, wall: 'plaster', variant: 2 }, { x: 12, z: 8, w: 4, d: 4, kind: 'house', floors: 1, wall: 'stone', variant: 8 },
  ] },
  里窝那: { 风格: 'italian', 宽: 18, 深: 14, 高: 12, 比: 0.14, 屋: [
    { x: 1, z: 1, w: 6, d: 6, kind: 'landmark', floors: 3, roof: 'flat', roofTile: 'plastered', wall: 'brick', features: ['crenellated'], variant: 2 }, { x: 9, z: 0, w: 6, d: 7, kind: 'temple', floors: 2, wall: 'plaster', variant: 3 }, { x: 0, z: 9, w: 5, d: 5, kind: 'house', floors: 3, wall: 'plaster', variant: 1 }, { x: 6, z: 9, w: 5, d: 5, kind: 'house', floors: 2, wall: 'plaster', variant: 5 }, { x: 12, z: 9, w: 5, d: 5, kind: 'house', floors: 3, wall: 'plaster', variant: 8 },
  ] },
  热那亚: { 风格: 'italian', 宽: 18, 深: 13, 高: 15, 比: 0.13, 屋: [
    { x: 0, z: 1, w: 3, d: 3, kind: 'landmark', floors: 5, floorHeight: 2.6, roof: 'flat', wall: 'whitewash', features: ['belltower'], variant: 1 }, { x: 8, z: 0, w: 7, d: 7, kind: 'temple', floors: 1, floorHeight: 5, wall: 'stone', features: ['belltower'], variant: 1 },
    { x: 1, z: 9, w: 4, d: 4, kind: 'house', floors: 3, wall: 'plaster', variant: 4 }, { x: 7, z: 9, w: 4, d: 4, kind: 'house', floors: 4, wall: 'plaster', variant: 1 }, { x: 13, z: 9, w: 5, d: 4, kind: 'house', floors: 3, wall: 'plaster', variant: 10 },
  ] },
  那不勒斯: { 风格: 'italian', 宽: 16, 深: 12, 高: 13, 比: 0.13, 屋: [
    { x: 0, z: 0, w: 7, d: 6, kind: 'landmark', style: 'northern', floors: 3, floorHeight: 2.4, roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['crenellated'], variant: 1 }, { x: 9, z: 0, w: 6, d: 6, kind: 'temple', floors: 2, floorHeight: 2.6, roof: 'dome', wall: 'plaster', variant: 1 },
    { x: 0, z: 8, w: 4, d: 4, kind: 'house', floors: 3, wall: 'plaster', variant: 5 }, { x: 6, z: 8, w: 4, d: 4, kind: 'house', floors: 2, wall: 'plaster', variant: 14 }, { x: 12, z: 8, w: 4, d: 4, kind: 'house', floors: 3, wall: 'plaster', variant: 0 },
  ] },
  威尼斯: { 风格: 'italian', 宽: 22, 深: 16, 高: 17, 比: 0.11, 屋: [
    { x: 1, z: 3, w: 4, d: 4, kind: 'landmark', floors: 6, roof: 'flat', roofTile: 'terracotta', wall: 'brick', features: ['belltower'], variant: 1 }, { x: 7, z: 0, w: 8, d: 8, kind: 'temple', floors: 2, roof: 'dome', roofTile: 'plastered', wall: 'stone', variant: 1 }, { x: 16, z: 1, w: 6, d: 7, kind: 'palace', floors: 2, wall: 'plaster', features: ['arcade'], variant: 2 }, { x: 1, z: 11, w: 5, d: 5, kind: 'house', floors: 2, wall: 'plaster', variant: 1 }, { x: 8, z: 11, w: 5, d: 5, kind: 'house', floors: 3, wall: 'plaster', variant: 5 }, { x: 15, z: 11, w: 5, d: 5, kind: 'house', floors: 2, wall: 'brick', variant: 9 },
  ] },
  扎达尔: { 风格: 'italian', 宽: 17, 深: 12, 高: 11, 比: 0.13, 屋: [
    { x: 1, z: 1, w: 5, d: 5, kind: 'landmark', style: 'ottoman', floors: 2, floorHeight: 2.8, roof: 'dome', wall: 'stone', variant: 1 }, { x: 8, z: 0, w: 6, d: 6, kind: 'temple', floors: 1, floorHeight: 4.6, wall: 'stone', variant: 2 },
    { x: 0, z: 8, w: 4, d: 4, kind: 'house', floors: 2, wall: 'stone', variant: 2 }, { x: 6, z: 8, w: 4, d: 4, kind: 'house', floors: 2, wall: 'plaster', variant: 6 }, { x: 12, z: 8, w: 4, d: 4, kind: 'house', floors: 1, wall: 'whitewash', variant: 9 },
  ] },
  // 科孚岛细长，摆件小一号，不然会摆到海峡对岸去
  科孚: { 风格: 'italian', 宽: 12, 深: 7, 高: 8, 比: 0.12, 屋: [
    { x: 0, z: 0, w: 5, d: 3, kind: 'landmark', floors: 2, floorHeight: 2.4, roof: 'flat', wall: 'stone', features: ['crenellated'], variant: 1 }, { x: 7, z: 0, w: 5, d: 3, kind: 'temple', floors: 1, floorHeight: 3, wall: 'plaster', features: ['belltower'], variant: 1 },
    { x: 1, z: 4, w: 4, d: 3, kind: 'house', floors: 2, wall: 'plaster', variant: 6 }, { x: 7, z: 4, w: 4, d: 3, kind: 'house', floors: 1, wall: 'plaster', variant: 9 },
  ] },
  奥斯曼港: { 风格: 'ottoman', 宽: 20, 深: 15, 高: 14, 比: 0.14, 屋: [
    { x: 5, z: 0, w: 9, d: 8, kind: 'temple', floors: 2, roof: 'dome', roofTile: 'plastered', wall: 'stone', variant: 1 }, { x: 1, z: 3, w: 3, d: 3, kind: 'landmark', floors: 5, roof: 'flat', roofTile: 'slate', wall: 'stone', features: ['belltower'], variant: 2 }, { x: 16, z: 3, w: 3, d: 3, kind: 'landmark', floors: 5, roof: 'flat', roofTile: 'slate', wall: 'stone', features: ['belltower'], variant: 2 }, { x: 0, z: 10, w: 5, d: 4, kind: 'house', floors: 2, wall: 'timber', variant: 1 }, { x: 7, z: 10, w: 5, d: 4, kind: 'house', floors: 2, wall: 'timber', variant: 6 }, { x: 14, z: 10, w: 5, d: 4, kind: 'house', floors: 2, wall: 'plaster', variant: 11 },
  ] },
  士麦那: { 风格: 'ottoman', 宽: 18, 深: 13, 高: 12, 比: 0.13, 屋: [
    { x: 0, z: 0, w: 7, d: 5, kind: 'landmark', floors: 2, floorHeight: 2.6, roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['crenellated'], variant: 1 }, { x: 9, z: 0, w: 8, d: 7, kind: 'temple', floors: 2, floorHeight: 2.6, roof: 'dome', roofTile: 'plastered', wall: 'stone', features: ['belltower'], variant: 2 },
    { x: 0, z: 9, w: 4, d: 4, kind: 'house', floors: 2, wall: 'timber', variant: 2 }, { x: 6, z: 9, w: 4, d: 4, kind: 'house', floors: 2, wall: 'whitewash', variant: 1 }, { x: 12, z: 9, w: 4, d: 4, kind: 'house', floors: 2, wall: 'plaster', variant: 3 },
  ] },
  萨洛尼卡: { 风格: 'ottoman', 宽: 16, 深: 12, 高: 14, 比: 0.12, 屋: [
    { x: 11, z: 2, w: 5, d: 5, kind: 'landmark', floors: 4, floorHeight: 2.6, roof: 'hip', roofTile: 'slate', wall: 'stone', variant: 1 }, { x: 1, z: 0, w: 7, d: 6, kind: 'temple', floors: 2, floorHeight: 2.6, roof: 'dome', roofTile: 'terracotta', wall: 'brick', features: ['belltower'], variant: 1 },
    { x: 0, z: 8, w: 4, d: 4, kind: 'house', floors: 2, wall: 'timber', variant: 0 }, { x: 6, z: 8, w: 4, d: 4, kind: 'house', floors: 1, wall: 'plaster', variant: 2 },
  ] },
  摩卡: { 风格: 'arabian', 宽: 18, 深: 13, 高: 11, 比: 0.13, 屋: [
    { x: 2, z: 0, w: 6, d: 6, kind: 'temple', roof: 'dome', roofTile: 'plastered', wall: 'whitewash', variant: 1 }, { x: 10, z: 1, w: 3, d: 3, kind: 'landmark', floors: 5, roof: 'flat', roofTile: 'plastered', wall: 'whitewash', features: ['belltower'], variant: 1 }, { x: 0, z: 8, w: 5, d: 4, kind: 'house', floors: 2, wall: 'whitewash', variant: 1, roof: 'flat', roofTile: 'plastered' }, { x: 6, z: 8, w: 5, d: 4, kind: 'house', floors: 3, wall: 'whitewash', variant: 5, roof: 'flat', roofTile: 'plastered' }, { x: 12, z: 8, w: 5, d: 4, kind: 'house', floors: 2, wall: 'whitewash', variant: 9, roof: 'flat', roofTile: 'plastered' },
  ] },
  马斯喀特: { 风格: 'arabian', 宽: 18, 深: 13, 高: 11, 比: 0.13, 屋: [
    { x: 0, z: 0, w: 6, d: 5, kind: 'landmark', floors: 3, roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['crenellated'], variant: 2 }, { x: 12, z: 0, w: 6, d: 5, kind: 'landmark', floors: 3, roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['crenellated'], variant: 5 }, { x: 0, z: 8, w: 5, d: 4, kind: 'house', floors: 2, wall: 'whitewash', variant: 3, roof: 'flat', roofTile: 'plastered' }, { x: 6, z: 8, w: 5, d: 4, kind: 'house', floors: 2, wall: 'whitewash', variant: 7, roof: 'flat', roofTile: 'plastered' }, { x: 12, z: 8, w: 5, d: 4, kind: 'house', floors: 2, wall: 'whitewash', variant: 11, roof: 'flat', roofTile: 'plastered' },
  ] },
  苏拉特: { 风格: 'indian', 宽: 20, 深: 15, 高: 12, 比: 0.14, 屋: [
    { x: 0, z: 1, w: 7, d: 6, kind: 'landmark', floors: 3, roof: 'flat', roofTile: 'plastered', wall: 'brick', features: ['crenellated'], variant: 1 }, { x: 10, z: 0, w: 8, d: 7, kind: 'palace', floors: 2, roof: 'hip', wall: 'plaster', features: ['balcony'], variant: 4 }, { x: 0, z: 10, w: 5, d: 4, kind: 'house', floors: 2, wall: 'plaster', variant: 2, roof: 'hip' }, { x: 7, z: 10, w: 5, d: 4, kind: 'house', floors: 2, wall: 'timber', variant: 7, roof: 'hip' }, { x: 14, z: 10, w: 5, d: 4, kind: 'house', floors: 1, wall: 'whitewash', variant: 12, roof: 'hip' },
  ] },
  埃尔米纳: { 风格: 'iberian', 宽: 18, 深: 13, 高: 11, 比: 0.14, 屋: [
    { x: 3, z: 0, w: 9, d: 7, kind: 'landmark', floors: 3, roof: 'flat', roofTile: 'plastered', wall: 'whitewash', features: ['crenellated'], variant: 1 }, { x: 13, z: 2, w: 3, d: 3, kind: 'landmark', floors: 4, roof: 'flat', roofTile: 'plastered', wall: 'whitewash', features: ['crenellated'], variant: 2 }, { x: 1, z: 9, w: 4, d: 3, kind: 'house', floors: 1, wall: 'adobe', variant: 1 }, { x: 7, z: 9, w: 4, d: 3, kind: 'house', floors: 1, wall: 'adobe', variant: 4 }, { x: 13, z: 9, w: 4, d: 3, kind: 'house', floors: 1, wall: 'adobe', variant: 7 },
  ] },
  巴达维亚: { 风格: 'northern', 宽: 20, 深: 15, 高: 13, 比: 0.14, 屋: [
    { x: 0, z: 1, w: 6, d: 6, kind: 'landmark', floors: 2, roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['crenellated'], variant: 1 }, { x: 9, z: 0, w: 8, d: 7, kind: 'palace', floors: 2, roof: 'hip', roofTile: 'terracotta', wall: 'whitewash', variant: 2 }, { x: 0, z: 10, w: 4, d: 5, kind: 'house', floors: 2, wall: 'whitewash', variant: 1, roofTile: 'terracotta' }, { x: 5, z: 10, w: 4, d: 5, kind: 'house', floors: 2, wall: 'whitewash', variant: 4, roofTile: 'terracotta' }, { x: 10, z: 10, w: 4, d: 5, kind: 'house', floors: 2, wall: 'whitewash', variant: 7, roofTile: 'terracotta' }, { x: 15, z: 10, w: 4, d: 5, kind: 'house', floors: 2, wall: 'whitewash', variant: 10, roofTile: 'terracotta' },
  ] },
  马尼拉: { 风格: 'iberian', 宽: 20, 深: 15, 高: 13, 比: 0.14, 屋: [
    { x: 1, z: 0, w: 8, d: 8, kind: 'temple', floors: 2, wall: 'stone', features: ['belltower'], variant: 2 }, { x: 12, z: 1, w: 6, d: 5, kind: 'landmark', floors: 3, roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['crenellated'], variant: 4 }, { x: 0, z: 10, w: 5, d: 4, kind: 'house', floors: 2, wall: 'whitewash', variant: 1 }, { x: 7, z: 10, w: 5, d: 4, kind: 'house', floors: 2, wall: 'timber', variant: 6 }, { x: 14, z: 10, w: 5, d: 4, kind: 'house', floors: 1, wall: 'whitewash', variant: 11 },
  ] },
  // 福州：白塔、天后宫、马鞍形防火墙的白房子；比泉州小一圈
  福州: { 风格: 'chinese', 宽: 20, 深: 15, 高: 13, 比: 0.14, 屋: [
    { x: 15, z: 1, w: 4, d: 4, kind: 'landmark', floors: 5, floorHeight: 2, roof: 'hip', roofTile: 'slate', wall: 'whitewash', features: ['belltower'], variant: 11 },
    { x: 5, z: 0, w: 8, d: 7, kind: 'temple', roofTile: 'slate', wall: 'whitewash', variant: 11 },
    { x: 0, z: 9, w: 5, d: 4, kind: 'house', floors: 2, roofTile: 'plastered', wall: 'whitewash', features: ['crenellated'], variant: 1 }, { x: 7, z: 10, w: 5, d: 4, kind: 'warehouse', roofTile: 'plastered', wall: 'whitewash', features: ['crenellated'], variant: 1 }, { x: 14, z: 9, w: 5, d: 4, kind: 'house', floors: 2, roofTile: 'plastered', wall: 'whitewash', features: ['crenellated'], variant: 6 },
  ] },
  // 宁波：木檐的天封塔和几栋阶梯马头墙的房子
  宁波: { 风格: 'chinese', 宽: 16, 深: 12, 高: 12, 比: 0.13, 屋: [
    { x: 1, z: 0, w: 4, d: 4, kind: 'landmark', floors: 5, floorHeight: 1.8, roof: 'hip', roofTile: 'slate', wall: 'brick', features: ['belltower'], variant: 11 },
    { x: 8, z: 1, w: 6, d: 4, kind: 'house', floors: 2, roofTile: 'slate', wall: 'whitewash', features: ['crenellated'], variant: 1 },
    { x: 1, z: 7, w: 5, d: 4, kind: 'house', roofTile: 'slate', wall: 'whitewash', features: ['crenellated'], variant: 6 }, { x: 9, z: 7, w: 6, d: 4, kind: 'warehouse', roofTile: 'slate', wall: 'whitewash', features: ['crenellated'], variant: 1 },
  ] },
  长崎: { 风格: 'japanese', 宽: 20, 深: 15, 高: 12, 比: 0.14, 屋: [
    { x: 1, z: 1, w: 4, d: 4, kind: 'landmark', floors: 4, roof: 'flat', roofTile: 'slate', wall: 'timber', features: ['belltower'], variant: 1 }, { x: 8, z: 0, w: 8, d: 7, kind: 'temple', floors: 1, roof: 'hip', roofTile: 'slate', wall: 'timber', variant: 2 }, { x: 0, z: 10, w: 5, d: 4, kind: 'house', floors: 1, wall: 'timber', variant: 1, roofTile: 'slate' }, { x: 7, z: 10, w: 5, d: 4, kind: 'warehouse', floors: 2, roofTile: 'slate', wall: 'whitewash', variant: 3 }, { x: 14, z: 10, w: 5, d: 4, kind: 'house', floors: 2, wall: 'timber', variant: 8, roofTile: 'slate' },
  ] },
  // 博多：朱红柱子的神社、寺院大殿和一片町家
  博多: { 风格: 'japanese', 宽: 18, 深: 14, 高: 9, 比: 0.14, 屋: [
    { x: 0, z: 0, w: 8, d: 6, kind: 'temple', roof: 'hip', roofTile: 'slate', wall: 'timber', variant: 2 }, { x: 11, z: 1, w: 6, d: 5, kind: 'temple', roof: 'gable', wall: 'plaster', variant: 1 },
    { x: 0, z: 9, w: 5, d: 4, kind: 'house', floors: 2, roofTile: 'slate', wall: 'plaster', variant: 1 }, { x: 6, z: 9, w: 5, d: 4, kind: 'house', roofTile: 'slate', wall: 'whitewash', variant: 3 }, { x: 12, z: 9, w: 5, d: 4, kind: 'house', floors: 2, roofTile: 'slate', wall: 'timber', variant: 8 },
  ] },
  // 大坂：河口的高灯笼和一排白墙土藏
  大坂: { 风格: 'japanese', 宽: 16, 深: 12, 高: 9, 比: 0.13, 屋: [
    { x: 12, z: 1, w: 3, d: 3, kind: 'landmark', floors: 4, floorHeight: 1.7, roof: 'hip', roofTile: 'slate', wall: 'timber', variant: 1 }, { x: 0, z: 0, w: 5, d: 4, kind: 'warehouse', floors: 2, roofTile: 'slate', wall: 'whitewash', variant: 3 }, { x: 6, z: 0, w: 5, d: 4, kind: 'warehouse', floors: 2, roofTile: 'slate', wall: 'whitewash', variant: 5 },
    { x: 0, z: 7, w: 5, d: 4, kind: 'house', floors: 2, roofTile: 'slate', wall: 'timber', variant: 1 }, { x: 6, z: 7, w: 4, d: 4, kind: 'house', roofTile: 'slate', wall: 'whitewash', variant: 8 }, { x: 11, z: 7, w: 5, d: 4, kind: 'warehouse', floors: 1, roofTile: 'slate', wall: 'whitewash', variant: 2 },
  ] },
  // 台湾府：天妃宫的红瓦庙，海边一座荷兰人留下的旧砖台，几间茅草竹屋
  台湾府: { 风格: 'chinese', 宽: 18, 深: 13, 高: 10, 比: 0.13, 屋: [
    { x: 1, z: 0, w: 7, d: 6, kind: 'temple', wall: 'brick', variant: 2 }, { x: 11, z: 1, w: 6, d: 5, kind: 'landmark', style: 'northern', floors: 2, roof: 'flat', roofTile: 'plastered', wall: 'brick', features: ['crenellated'], variant: 1 },
    { x: 0, z: 9, w: 5, d: 4, kind: 'house', roofTile: 'plastered', wall: 'adobe', variant: 1 }, { x: 7, z: 9, w: 4, d: 4, kind: 'house', wall: 'brick', variant: 5 }, { x: 13, z: 9, w: 5, d: 4, kind: 'house', roofTile: 'plastered', wall: 'timber', variant: 3 },
  ] },
  // 广州：越秀山上的五层楼、怀圣寺的光塔，几间锅耳山墙的青砖屋
  广州: { 风格: 'chinese', 宽: 16, 深: 12, 高: 11, 比: 0.12, 屋: [
    { x: 6, z: 0, w: 8, d: 5, kind: 'landmark', floors: 5, floorHeight: 1.8, roof: 'hip', roofTile: 'glazed', wall: 'brick', variant: 1 }, { x: 1, z: 1, w: 3, d: 3, kind: 'landmark', floors: 5, floorHeight: 1.7, roof: 'dome', wall: 'plaster', features: ['belltower'], variant: 1 },
    { x: 1, z: 8, w: 5, d: 4, kind: 'house', roofTile: 'plastered', wall: 'brick', features: ['crenellated'], variant: 1 }, { x: 9, z: 8, w: 5, d: 4, kind: 'house', roofTile: 'plastered', wall: 'brick', features: ['crenellated'], variant: 6 },
  ] },
  // 苏州：北寺塔、水城门一样的城楼、一片马头墙
  苏州: { 风格: 'chinese', 宽: 22, 深: 16, 高: 15, 比: 0.14, 屋: [
    { x: 1, z: 0, w: 4, d: 4, kind: 'landmark', floors: 6, floorHeight: 2, roof: 'hip', roofTile: 'slate', wall: 'whitewash', features: ['belltower'], variant: 11 }, { x: 8, z: 1, w: 7, d: 5, kind: 'temple', roofTile: 'slate', wall: 'whitewash', variant: 11 }, { x: 17, z: 1, w: 5, d: 4, kind: 'landmark', floors: 2, floorHeight: 2.6, roof: 'hip', roofTile: 'slate', wall: 'brick', features: ['crenellated'], variant: 1 },
    { x: 0, z: 10, w: 5, d: 4, kind: 'house', floors: 2, roofTile: 'slate', wall: 'whitewash', features: ['crenellated'], variant: 1 }, { x: 7, z: 11, w: 6, d: 4, kind: 'warehouse', roofTile: 'slate', wall: 'whitewash', features: ['crenellated'], variant: 1 }, { x: 15, z: 10, w: 6, d: 4, kind: 'house', floors: 2, roofTile: 'slate', wall: 'whitewash', features: ['crenellated'], variant: 6 },
  ] },
  // 天津：鼓楼的砖台、天后宫，几栋青砖硬山房
  天津: { 风格: 'chinese', 宽: 18, 深: 14, 高: 11, 比: 0.13, 屋: [
    { x: 1, z: 0, w: 6, d: 6, kind: 'landmark', floors: 2, floorHeight: 3, roof: 'hip', roofTile: 'slate', wall: 'brick', features: ['crenellated'], variant: 1 }, { x: 10, z: 0, w: 7, d: 6, kind: 'temple', roofTile: 'slate', wall: 'brick', features: ['crenellated'], variant: 11 },
    { x: 0, z: 9, w: 5, d: 4, kind: 'house', roofTile: 'slate', wall: 'brick', features: ['crenellated'], variant: 1 }, { x: 6, z: 9, w: 5, d: 4, kind: 'warehouse', roofTile: 'slate', wall: 'brick', features: ['crenellated'], variant: 1 }, { x: 13, z: 9, w: 5, d: 4, kind: 'house', roofTile: 'slate', wall: 'brick', features: ['crenellated'], variant: 6 },
  ] },
  // 旅顺：小庙和几间海草顶的石头屋
  旅顺: { 风格: 'chinese', 宽: 14, 深: 10, 高: 6, 比: 0.11, 屋: [
    { x: 8, z: 0, w: 5, d: 4, kind: 'temple', roofTile: 'slate', wall: 'brick', features: ['crenellated'], variant: 11 }, { x: 0, z: 1, w: 5, d: 4, kind: 'house', roofTile: 'plastered', wall: 'stone', variant: 1 }, { x: 2, z: 6, w: 4, d: 4, kind: 'house', roofTile: 'plastered', wall: 'stone', variant: 3 }, { x: 8, z: 6, w: 5, d: 4, kind: 'house', roofTile: 'plastered', wall: 'stone', variant: 5 },
  ] },
  // 鹿儿岛：没有天守的藩主屋形、神社，几间町家
  鹿儿岛: { 风格: 'japanese', 宽: 16, 深: 13, 高: 8, 比: 0.13, 屋: [
    { x: 0, z: 0, w: 8, d: 5, kind: 'palace', roof: 'hip', roofTile: 'slate', wall: 'whitewash', variant: 1 }, { x: 10, z: 0, w: 6, d: 5, kind: 'temple', roof: 'hip', roofTile: 'slate', wall: 'timber', variant: 2 },
    { x: 0, z: 8, w: 5, d: 4, kind: 'house', roofTile: 'slate', wall: 'timber', variant: 1 }, { x: 6, z: 8, w: 5, d: 4, kind: 'warehouse', roofTile: 'slate', wall: 'whitewash', variant: 2 }, { x: 12, z: 8, w: 4, d: 4, kind: 'house', roofTile: 'slate', wall: 'timber', variant: 8 },
  ] },
  // 江户：白墙的城楼和御门、寺院大殿，一大片町家
  江户: { 风格: 'japanese', 宽: 22, 深: 16, 高: 13, 比: 0.14, 屋: [
    { x: 1, z: 0, w: 6, d: 5, kind: 'landmark', floors: 3, floorHeight: 2.4, roof: 'hip', roofTile: 'slate', wall: 'whitewash', features: ['crenellated'], variant: 1 }, { x: 9, z: 0, w: 8, d: 7, kind: 'temple', roof: 'hip', roofTile: 'slate', wall: 'timber', variant: 2 }, { x: 18, z: 1, w: 4, d: 4, kind: 'warehouse', floors: 2, roofTile: 'slate', wall: 'whitewash', variant: 3 },
    { x: 0, z: 10, w: 5, d: 4, kind: 'house', floors: 2, roofTile: 'slate', wall: 'timber', variant: 1 }, { x: 6, z: 11, w: 5, d: 4, kind: 'house', floors: 2, roofTile: 'slate', wall: 'plaster', variant: 3 }, { x: 12, z: 11, w: 4, d: 4, kind: 'warehouse', floors: 2, roofTile: 'slate', wall: 'whitewash', variant: 5 }, { x: 17, z: 10, w: 5, d: 4, kind: 'house', floors: 2, roofTile: 'slate', wall: 'timber', variant: 8 },
  ] },
  // 那霸：山上的王城、海口的石垒，几间草顶屋
  那霸: { 风格: 'ryukyuan', 宽: 18, 深: 13, 高: 9, 比: 0.12, 屋: [
    { x: 5, z: 0, w: 9, d: 6, kind: 'palace', roof: 'hip', wall: 'timber', variant: 1 }, { x: 0, z: 2, w: 4, d: 4, kind: 'landmark', floors: 1, roof: 'flat', wall: 'stone', features: ['crenellated'], variant: 1 },
    { x: 0, z: 9, w: 5, d: 4, kind: 'house', roofTile: 'plastered', wall: 'timber', variant: 1 }, { x: 7, z: 9, w: 5, d: 4, kind: 'house', roofTile: 'terracotta', wall: 'timber', variant: 2 }, { x: 13, z: 9, w: 4, d: 4, kind: 'house', roofTile: 'plastered', wall: 'timber', variant: 3 },
  ] },
  // 釜山：石头城门、海边的楼亭、一片草顶屋
  釜山: { 风格: 'korean', 宽: 18, 深: 13, 高: 9, 比: 0.13, 屋: [
    { x: 0, z: 0, w: 7, d: 5, kind: 'landmark', floors: 2, floorHeight: 3, roof: 'hip', roofTile: 'slate', wall: 'stone', features: ['crenellated'], variant: 1 }, { x: 10, z: 0, w: 7, d: 5, kind: 'palace', roof: 'hip', roofTile: 'slate', wall: 'plaster', variant: 1 },
    { x: 0, z: 8, w: 5, d: 4, kind: 'house', roofTile: 'plastered', wall: 'adobe', variant: 1 }, { x: 7, z: 9, w: 4, d: 4, kind: 'house', roofTile: 'plastered', wall: 'adobe', variant: 3 }, { x: 13, z: 8, w: 5, d: 4, kind: 'house', roofTile: 'slate', wall: 'plaster', variant: 5 },
  ] },
  萨尔瓦多: { 风格: 'iberian', 宽: 20, 深: 15, 高: 14, 比: 0.14, 屋: [
    { x: 6, z: 0, w: 8, d: 8, kind: 'temple', floors: 2, wall: 'stone', features: ['belltower'], variant: 6 }, { x: 0, z: 3, w: 5, d: 4, kind: 'house', floors: 2, wall: 'plaster', variant: 1 }, { x: 15, z: 3, w: 5, d: 4, kind: 'house', floors: 2, wall: 'whitewash', variant: 6 }, { x: 0, z: 10, w: 5, d: 4, kind: 'house', floors: 2, wall: 'plaster', variant: 9 }, { x: 7, z: 10, w: 5, d: 4, kind: 'house', floors: 1, wall: 'whitewash', variant: 12 }, { x: 14, z: 10, w: 5, d: 4, kind: 'house', floors: 2, wall: 'plaster', variant: 14 },
  ] },
  哈瓦那: { 风格: 'iberian', 宽: 20, 深: 15, 高: 13, 比: 0.14, 屋: [
    { x: 0, z: 0, w: 8, d: 6, kind: 'landmark', floors: 3, roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['crenellated'], variant: 3 }, { x: 10, z: 1, w: 3, d: 3, kind: 'landmark', floors: 5, roof: 'flat', roofTile: 'terracotta', wall: 'stone', features: ['belltower'], variant: 2 }, { x: 15, z: 2, w: 5, d: 4, kind: 'house', floors: 2, wall: 'plaster', variant: 3 }, { x: 0, z: 10, w: 5, d: 4, kind: 'house', floors: 1, wall: 'plaster', variant: 1 }, { x: 7, z: 10, w: 5, d: 4, kind: 'house', floors: 2, wall: 'whitewash', variant: 8 }, { x: 14, z: 10, w: 5, d: 4, kind: 'house', floors: 1, wall: 'plaster', variant: 12 },
  ] },
  韦拉克鲁斯: { 风格: 'iberian', 宽: 20, 深: 15, 高: 12, 比: 0.14, 屋: [
    { x: 0, z: 0, w: 9, d: 6, kind: 'landmark', floors: 2, roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['crenellated'], variant: 2 }, { x: 11, z: 1, w: 3, d: 3, kind: 'landmark', floors: 4, roof: 'flat', roofTile: 'terracotta', wall: 'stone', features: ['belltower'], variant: 3 }, { x: 15, z: 2, w: 5, d: 4, kind: 'house', floors: 1, wall: 'timber', variant: 4 }, { x: 0, z: 10, w: 5, d: 4, kind: 'house', floors: 1, wall: 'whitewash', variant: 2 }, { x: 7, z: 10, w: 5, d: 4, kind: 'house', floors: 1, wall: 'timber', variant: 9 }, { x: 14, z: 10, w: 5, d: 4, kind: 'house', floors: 1, wall: 'whitewash', variant: 13 },
  ] },
  // 英属北美：灰木板房、聚会堂的小钟亭、海边的木架风车
  波士顿: { 风格: 'newworld', 宽: 20, 深: 15, 高: 14, 比: 0.14, 屋: [
    { x: 0, z: 0, w: 7, d: 6, kind: 'temple', floors: 1, floorHeight: 4.6, roof: 'hip', wall: 'timber', variant: 1 }, { x: 9, z: 1, w: 6, d: 5, kind: 'house', floors: 3, roof: 'gable', roofTile: 'slate', wall: 'brick', features: ['chimney'], variant: 2 }, { x: 16, z: 1, w: 3, d: 3, kind: 'landmark', floors: 4, floorHeight: 2.4, roof: 'flat', wall: 'stone', features: ['belltower'], variant: 0 },
    { x: 0, z: 10, w: 6, d: 5, kind: 'market', floors: 2, roof: 'gable', wall: 'timber', variant: 4 }, { x: 8, z: 10, w: 5, d: 5, kind: 'house', floors: 2, roof: 'gable', ridge: 'z', wall: 'timber', features: ['chimney'], variant: 1 }, { x: 15, z: 10, w: 5, d: 4, kind: 'warehouse', floors: 2, roof: 'gable', wall: 'timber', variant: 3 },
  ] },
  // 纽约：南头的风车、荷兰人留下的阶梯山墙，夹着几栋英国木板房
  纽约: { 风格: 'newworld', 宽: 18, 深: 13, 高: 12, 比: 0.13, 屋: [
    { x: 2, z: 0, w: 4, d: 4, kind: 'landmark', floors: 3, roof: 'gable', wall: 'timber', variant: 1 }, { x: 9, z: 0, w: 5, d: 6, kind: 'temple', floors: 1, floorHeight: 4, roof: 'gable', wall: 'stone', features: ['belltower'], variant: 1 },
    { x: 0, z: 8, w: 4, d: 5, kind: 'house', floors: 3, wall: 'brick', variant: 0, style: 'northern' }, { x: 5, z: 8, w: 4, d: 5, kind: 'house', floors: 2, wall: 'brick', variant: 4, style: 'northern' }, { x: 11, z: 9, w: 5, d: 4, kind: 'house', floors: 2, roof: 'gable', wall: 'timber', features: ['chimney'], variant: 5 },
  ] },
  // 查尔斯顿：带两层游廊的白房子，宽街尽头的法国教堂
  查尔斯顿: { 风格: 'newworld', 宽: 16, 深: 11, 高: 9, 比: 0.12, 屋: [
    { x: 0, z: 0, w: 6, d: 5, kind: 'house', floors: 2, roof: 'hip', wall: 'whitewash', features: ['arcade', 'balcony'], variant: 0 }, { x: 9, z: 0, w: 4, d: 5, kind: 'temple', floors: 1, roof: 'gable', wall: 'whitewash', features: ['belltower'], variant: 0 },
    { x: 2, z: 7, w: 5, d: 4, kind: 'house', floors: 2, roof: 'gable', wall: 'plaster', variant: 1 }, { x: 10, z: 7, w: 5, d: 4, kind: 'house', floors: 1, roof: 'gable', wall: 'timber', variant: 3 },
  ] },
  // 阿卡普尔科：山头的圣迭戈堡，底下一片草屋，一座小教堂
  阿卡普尔科: { 风格: 'iberian', 宽: 16, 深: 11, 高: 9, 比: 0.12, 屋: [
    { x: 0, z: 0, w: 8, d: 6, kind: 'landmark', floors: 1, floorHeight: 2.8, roof: 'flat', roofTile: 'slate', wall: 'stone', variant: 2 }, { x: 11, z: 0, w: 4, d: 6, kind: 'temple', floorHeight: 3.2, roofTile: 'slate', wall: 'whitewash', features: ['belltower'], variant: 1 },
    { x: 1, z: 8, w: 4, d: 3, kind: 'house', wall: 'adobe', variant: 1, style: 'sahel' }, { x: 6, z: 8, w: 4, d: 3, kind: 'house', wall: 'adobe', variant: 4, style: 'sahel' }, { x: 11, z: 8, w: 5, d: 3, kind: 'house', wall: 'adobe', variant: 7, style: 'sahel' },
  ] },
  // 利马的船停在卡亚俄：平泥顶、双塔的教堂、临街的木箱阳台
  卡亚俄: { 风格: 'iberian', 宽: 21, 深: 16, 高: 14, 比: 0.14, 屋: [
    { x: 0, z: 0, w: 9, d: 9, kind: 'temple', floorHeight: 4.8, roof: 'flat', roofTile: 'plastered', wall: 'adobe', features: ['belltower'], variant: 0 }, { x: 12, z: 0, w: 8, d: 6, kind: 'landmark', floors: 1, floorHeight: 2.8, roof: 'flat', roofTile: 'slate', wall: 'stone', variant: 1 },
    { x: 0, z: 12, w: 6, d: 4, kind: 'house', floors: 2, floorHeight: 2.6, roof: 'flat', roofTile: 'plastered', wall: 'adobe', features: ['balcony'], variant: 1 }, { x: 8, z: 11, w: 6, d: 5, kind: 'house', floors: 2, floorHeight: 2.6, roof: 'flat', roofTile: 'plastered', wall: 'adobe', features: ['balcony'], variant: 2 }, { x: 16, z: 11, w: 5, d: 5, kind: 'house', floors: 1, floorHeight: 2.6, roof: 'flat', roofTile: 'plastered', wall: 'adobe', variant: 4 },
  ] },
  // 卡塔赫纳：红瓦、长木阳台，海边一座带岗亭的棱堡
  卡塔赫纳: { 风格: 'iberian', 宽: 19, 深: 14, 高: 14, 比: 0.13, 屋: [
    { x: 0, z: 0, w: 8, d: 6, kind: 'landmark', floors: 1, floorHeight: 2.8, roof: 'flat', roofTile: 'slate', wall: 'stone', variant: 3 }, { x: 11, z: 0, w: 6, d: 8, kind: 'temple', floorHeight: 4.4, roofTile: 'slate', wall: 'plaster', features: ['belltower'], variant: 0 },
    { x: 0, z: 9, w: 5, d: 5, kind: 'house', floors: 2, floorHeight: 2.9, roofTile: 'slate', wall: 'plaster', features: ['balcony'], variant: 0 }, { x: 6, z: 9, w: 5, d: 5, kind: 'house', floors: 2, floorHeight: 2.9, roofTile: 'slate', wall: 'plaster', features: ['balcony'], variant: 6 }, { x: 13, z: 10, w: 5, d: 4, kind: 'house', floors: 2, floorHeight: 2.9, roofTile: 'slate', wall: 'plaster', features: ['balcony'], variant: 9 },
  ] },
  // 累西腓：窄高的彩色楼房一栋挨一栋，礁石后头一座小堡
  累西腓: { 风格: 'iberian', 宽: 18, 深: 13, 高: 13, 比: 0.13, 屋: [
    { x: 0, z: 0, w: 7, d: 5, kind: 'landmark', floors: 1, floorHeight: 2.6, roof: 'flat', roofTile: 'slate', wall: 'whitewash', variant: 1 }, { x: 10, z: 0, w: 6, d: 7, kind: 'temple', floorHeight: 4.2, roofTile: 'slate', wall: 'brick', features: ['belltower'], variant: 4 },
    { x: 0, z: 8, w: 4, d: 5, kind: 'house', floors: 3, roofTile: 'slate', wall: 'brick', features: ['balcony'], variant: 1 }, { x: 4, z: 8, w: 4, d: 5, kind: 'house', floors: 4, roofTile: 'slate', wall: 'brick', variant: 2 }, { x: 8, z: 8, w: 4, d: 5, kind: 'house', floors: 3, roofTile: 'slate', wall: 'brick', features: ['balcony'], variant: 3 }, { x: 13, z: 9, w: 5, d: 4, kind: 'warehouse', floors: 2, roofTile: 'slate', wall: 'brick', variant: 0 },
  ] },
  // 里约热内卢：山脚几栋白墙红瓦，一座方塔教堂
  里约热内卢: { 风格: 'iberian', 宽: 16, 深: 11, 高: 12, 比: 0.12, 屋: [
    { x: 1, z: 0, w: 6, d: 7, kind: 'temple', floorHeight: 4.2, roofTile: 'slate', wall: 'whitewash', features: ['belltower'], variant: 0 }, { x: 9, z: 1, w: 6, d: 4, kind: 'house', floors: 2, roof: 'hip', roofTile: 'slate', wall: 'whitewash', features: ['balcony'], variant: 1 },
    { x: 0, z: 8, w: 5, d: 3, kind: 'house', floors: 1, roofTile: 'slate', wall: 'whitewash', variant: 4 }, { x: 8, z: 7, w: 5, d: 4, kind: 'house', floors: 1, roofTile: 'slate', wall: 'whitewash', variant: 9 },
  ] },
  // 维达：低土墙的商馆堡，红土草顶屋，蟒神庙的尖锥顶
  维达: { 风格: 'sahel', 宽: 17, 深: 12, 高: 8, 比: 0.12, 屋: [
    { x: 0, z: 0, w: 9, d: 7, kind: 'landmark', roof: 'gable', wall: 'adobe', features: ['crenellated'], variant: 1 }, { x: 12, z: 1, w: 4, d: 4, kind: 'temple', roof: 'dome', wall: 'whitewash', variant: 1 },
    { x: 0, z: 9, w: 5, d: 3, kind: 'house', roof: 'hip', wall: 'stone', variant: 2 }, { x: 6, z: 9, w: 4, d: 3, kind: 'house', roof: 'gable', wall: 'brick', variant: 5 }, { x: 12, z: 8, w: 5, d: 4, kind: 'house', roof: 'hip', wall: 'stone', variant: 8 },
  ] },
  // 罗安达：上城的总督府和堡，下城的草顶屋
  罗安达: { 风格: 'iberian', 宽: 17, 深: 13, 高: 10, 比: 0.13, 屋: [
    { x: 0, z: 0, w: 7, d: 5, kind: 'landmark', floors: 1, floorHeight: 2.8, roof: 'flat', roofTile: 'slate', wall: 'whitewash', variant: 2 }, { x: 9, z: 0, w: 8, d: 5, kind: 'palace', floors: 2, roof: 'hip', roofTile: 'slate', wall: 'whitewash', variant: 1 },
    { x: 0, z: 9, w: 5, d: 3, kind: 'house', wall: 'whitewash', roof: 'hip', variant: 1, style: 'sahel' }, { x: 6, z: 9, w: 5, d: 3, kind: 'house', wall: 'whitewash', roof: 'gable', variant: 4, style: 'sahel' }, { x: 12, z: 8, w: 5, d: 4, kind: 'house', roofTile: 'slate', wall: 'whitewash', variant: 4 },
  ] },
  // 开普敦：五角堡和它的黄门楼，草顶白山墙的房子
  开普敦: { 风格: 'northern', 宽: 18, 深: 13, 高: 9, 比: 0.12, 屋: [
    { x: 1, z: 1, w: 9, d: 6, kind: 'landmark', floors: 1, floorHeight: 2.8, roof: 'flat', wall: 'stone', features: ['crenellated', 'belltower'], variant: 1 }, { x: 13, z: 0, w: 5, d: 6, kind: 'temple', floorHeight: 3.4, roofTile: 'plastered', wall: 'whitewash', variant: 1 },
    { x: 0, z: 10, w: 7, d: 3, kind: 'house', floorHeight: 2.6, roofTile: 'plastered', wall: 'whitewash', variant: 0 }, { x: 9, z: 9, w: 7, d: 4, kind: 'house', floorHeight: 2.6, roofTile: 'plastered', wall: 'whitewash', variant: 5 },
  ] },
  // 蒙巴萨：礁石上的耶稣堡，平顶的珊瑚石房子，几间棕榈顶
  蒙巴萨: { 风格: 'swahili', 宽: 18, 深: 13, 高: 8, 比: 0.13, 屋: [
    { x: 0, z: 0, w: 9, d: 7, kind: 'landmark', floors: 1, floorHeight: 3, roof: 'flat', roofTile: 'slate', wall: 'plaster', variant: 1, style: 'iberian' }, { x: 12, z: 0, w: 5, d: 5, kind: 'house', floors: 2, roof: 'flat', roofTile: 'plastered', wall: 'whitewash', variant: 1 },
    { x: 0, z: 9, w: 5, d: 4, kind: 'house', floors: 1, roof: 'flat', roofTile: 'plastered', wall: 'stone', variant: 3 }, { x: 7, z: 9, w: 4, d: 3, kind: 'house', wall: 'timber', roof: 'hip', variant: 1 }, { x: 13, z: 8, w: 5, d: 4, kind: 'house', floors: 1, roof: 'flat', roofTile: 'plastered', wall: 'whitewash', variant: 6 },
  ] },
  // 桑给巴尔：海滩上的渔村，一栋女王的石头房子，其余都是棕榈顶
  桑给巴尔: { 风格: 'swahili', 宽: 15, 深: 11, 高: 7, 比: 0.115, 屋: [
    { x: 0, z: 0, w: 6, d: 5, kind: 'house', floors: 2, roof: 'flat', roofTile: 'plastered', wall: 'whitewash', variant: 2 }, { x: 9, z: 1, w: 4, d: 3, kind: 'house', wall: 'timber', roof: 'hip', variant: 3 },
    { x: 0, z: 8, w: 4, d: 3, kind: 'house', wall: 'timber', roof: 'hip', variant: 5 }, { x: 6, z: 7, w: 4, d: 4, kind: 'house', wall: 'timber', roof: 'hip', variant: 7 }, { x: 11, z: 7, w: 4, d: 3, kind: 'house', wall: 'timber', roof: 'hip', variant: 1 },
  ] },
  // 开罗的船停在亚历山大：海角上的盖特贝堡，横条石的宣礼塔，挑出木格窗的楼
  亚历山大: { 风格: 'arabian', 宽: 20, 深: 14, 高: 14, 比: 0.14, 屋: [
    { x: 0, z: 0, w: 7, d: 6, kind: 'landmark', floors: 2, floorHeight: 2.8, roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['crenellated'], variant: 1 }, { x: 9, z: 0, w: 7, d: 7, kind: 'temple', floorHeight: 3.2, roof: 'dome', roofTile: 'slate', wall: 'brick', variant: 1 }, { x: 17, z: 1, w: 3, d: 3, kind: 'landmark', floors: 5, floorHeight: 2.5, roof: 'flat', roofTile: 'slate', wall: 'stone', features: ['belltower'], variant: 1 },
    { x: 0, z: 9, w: 5, d: 5, kind: 'house', floors: 2, floorHeight: 2.6, roof: 'flat', roofTile: 'slate', wall: 'stone', variant: 2 }, { x: 7, z: 10, w: 5, d: 4, kind: 'house', floors: 3, floorHeight: 2.6, roof: 'flat', roofTile: 'slate', wall: 'brick', variant: 5 }, { x: 14, z: 9, w: 6, d: 5, kind: 'house', floors: 2, floorHeight: 2.6, roof: 'flat', roofTile: 'slate', wall: 'stone', variant: 7 },
  ] },
  // 突尼斯的船停在古莱特：海口的堡，一片白房子，八角塔和绿瓦小墓
  古莱特: { 风格: 'arabian', 宽: 18, 深: 13, 高: 13, 比: 0.13, 屋: [
    { x: 0, z: 0, w: 7, d: 5, kind: 'landmark', floors: 2, floorHeight: 2.4, roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['crenellated'], variant: 2 }, { x: 9, z: 0, w: 3, d: 3, kind: 'landmark', floors: 5, floorHeight: 2.4, roof: 'flat', roofTile: 'glazed', wall: 'whitewash', features: ['belltower'], variant: 2 }, { x: 14, z: 1, w: 4, d: 4, kind: 'landmark', floors: 1, floorHeight: 3, roof: 'hip', roofTile: 'glazed', wall: 'whitewash', variant: 1 },
    { x: 0, z: 8, w: 6, d: 5, kind: 'house', floors: 2, roof: 'flat', roofTile: 'glazed', wall: 'whitewash', variant: 1 }, { x: 7, z: 8, w: 5, d: 5, kind: 'house', floors: 1, roof: 'flat', roofTile: 'glazed', wall: 'whitewash', variant: 4 }, { x: 13, z: 8, w: 5, d: 4, kind: 'house', floors: 1, roof: 'flat', roofTile: 'glazed', wall: 'whitewash', variant: 7 },
  ] },
  // 达尔文：沙滩上一座熏海参的长棚，两间干栏屋。全图最小的一处
  达尔文: { 风格: 'malay', 宽: 11, 深: 7, 高: 6, 比: 0.115, 屋: [
    { x: 0, z: 0, w: 7, d: 3, kind: 'warehouse', floorHeight: 2.5, wall: 'adobe', variant: 1 }, { x: 1, z: 4, w: 4, d: 3, kind: 'house', floorHeight: 3, wall: 'plaster', roofTile: 'plastered', variant: 2 }, { x: 7, z: 4, w: 4, d: 3, kind: 'house', floorHeight: 3, wall: 'timber', variant: 5 },
  ] },
  闽村: { 风格: 'chinese', 宽: 14, 深: 11, 高: 7, 比: 0.12, 屋: [{ x: 0, z: 0, w: 6, d: 5, kind: 'temple', wall: 'brick', variant: 2 }, { x: 8, z: 1, w: 5, d: 4, floors: 2, wall: 'brick', variant: 5 }, { x: 1, z: 7, w: 4, d: 4, wall: 'stone', variant: 6 }, { x: 7, z: 7, w: 5, d: 4, wall: 'brick', variant: 14 }] },
  // 海岛上的村子：几间房、一小片，比哪座城都小
  英岛: { 风格: 'english', 宽: 11, 深: 8, 高: 7, 比: 0.1, 屋: [{ x: 0, z: 0, w: 4, d: 4, kind: 'landmark', floors: 2, roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['crenellated'], variant: 2 }, { x: 6, z: 0, w: 4, d: 3, wall: 'whitewash', variant: 2 }, { x: 3, z: 5, w: 4, d: 3, wall: 'whitewash', roofTile: 'slate', variant: 7 }] },
  白村: { 风格: 'iberian', 宽: 12, 深: 8, 高: 8, 比: 0.1, 屋: [{ x: 0, z: 0, w: 4, d: 5, kind: 'temple', wall: 'whitewash', features: ['belltower'], variant: 1 }, { x: 6, z: 0, w: 4, d: 3, wall: 'whitewash', variant: 4 }, { x: 5, z: 5, w: 3, d: 3, wall: 'whitewash', variant: 2 }, { x: 9, z: 5, w: 3, d: 3, wall: 'whitewash', variant: 6 }] },
  石村: { 风格: 'northern', 宽: 11, 深: 8, 高: 6, 比: 0.1, 屋: [{ x: 0, z: 0, w: 4, d: 3, wall: 'stone', roofTile: 'slate', variant: 1 }, { x: 6, z: 0, w: 4, d: 3, wall: 'timber', variant: 3 }, { x: 3, z: 5, w: 4, d: 3, wall: 'stone', roofTile: 'slate', variant: 5 }] },
  石屋: { 风格: 'italian', 宽: 13, 深: 9, 高: 9, 比: 0.1, 屋: [{ x: 0, z: 0, w: 5, d: 5, kind: 'landmark', floors: 2, roof: 'flat', roofTile: 'plastered', wall: 'stone', features: ['crenellated'], variant: 3 }, { x: 7, z: 0, w: 5, d: 4, floors: 2, wall: 'plaster', variant: 2 }, { x: 1, z: 6, w: 4, d: 3, wall: 'stone', variant: 4 }, { x: 8, z: 6, w: 4, d: 3, wall: 'plaster', variant: 6 }] },
  棕村: { 风格: 'swahili', 宽: 11, 深: 8, 高: 5, 比: 0.1, 屋: [{ x: 0, z: 0, w: 4, d: 3, wall: 'timber', roof: 'hip', variant: 1 }, { x: 6, z: 0, w: 4, d: 3, wall: 'timber', roof: 'hip', variant: 3 }, { x: 3, z: 5, w: 4, d: 3, wall: 'timber', roof: 'hip', variant: 5 }] },
  琉村: { 风格: 'ryukyuan', 宽: 11, 深: 8, 高: 5, 比: 0.1, 屋: [{ x: 0, z: 0, w: 4, d: 3, kind: 'house', roofTile: 'plastered', wall: 'timber', variant: 1 }, { x: 6, z: 0, w: 4, d: 3, kind: 'house', roofTile: 'plastered', wall: 'timber', variant: 3 }, { x: 3, z: 5, w: 4, d: 3, kind: 'house', roofTile: 'plastered', wall: 'timber', variant: 5 }] },
  韩村: { 风格: 'korean', 宽: 11, 深: 8, 高: 5, 比: 0.1, 屋: [{ x: 0, z: 0, w: 4, d: 3, kind: 'house', roofTile: 'plastered', wall: 'stone', variant: 1 }, { x: 6, z: 0, w: 4, d: 3, kind: 'house', roofTile: 'plastered', wall: 'adobe', variant: 3 }, { x: 3, z: 5, w: 4, d: 3, kind: 'house', roofTile: 'plastered', wall: 'stone', variant: 5 }] },
};
/** 站：引擎港口 id、岸上那座城的中文名、经纬、用哪个摆件。内陆的城写它的外港（阿勒颇的船停在伊斯肯德伦） */
export const 站: [string, string, number, number, string][] = [
  ['fujian', '泉州', 118.6, 24.88, '泉州'], ['coromandel', '马德拉斯', 80.27, 13.03, '印度'], ['london', '伦敦', 0.6, 51.66, '伦敦'], ['aleppo', '伊斯肯德伦', 36.17, 36.58, '黎凡特港'],
  ['amsterdam', '阿姆斯特丹', 4.9, 52.38, '阿姆斯特丹'],
  ['rotterdam', '鹿特丹', 4.48, 51.92, '鹿特丹'],
  ['middelburg', '米德尔堡', 3.61, 51.5, '米德尔堡'],
  ['bristol', '布里斯托尔', -2.72, 51.5, '布里斯托尔'],
  ['liverpool', '利物浦', -3.03, 53.41, '利物浦'],
  ['paris', '勒阿弗尔', 0.11, 49.49, '勒阿弗尔'],
  ['nantes', '南特', -1.55, 47.21, '南特'],
  ['marseille', '马赛', 5.36, 43.29, '马赛'],
  ['stockholm', '斯德哥尔摩', 18.07, 59.33, '斯德哥尔摩'],
  ['gothenburg', '哥德堡', 11.93, 57.7, '哥德堡'],
  ['riga', '里加', 24.1, 56.96, '里加'],
  ['danzig', '但泽', 18.68, 54.38, '但泽'],
  ['konigsberg', '柯尼斯堡', 20.5, 54.71, '柯尼斯堡'],
  ['copenhagen', '哥本哈根', 12.58, 55.68, '哥本哈根'],
  ['bergen', '卑尔根', 5.32, 60.39, '卑尔根'],
  ['lisbon', '里斯本', -9.15, 38.71, '里斯本'],
  ['porto', '波尔图', -8.62, 41.15, '波尔图'],
  ['funchal-1700', '丰沙尔', -16.91, 32.66, '丰沙尔'],
  ['cadiz', '加的斯', -6.29, 36.53, '加的斯'],
  ['malaga', '马拉加', -4.42, 36.73, '马拉加'],
  ['barcelona', '巴塞罗那', 2.17, 41.39, '巴塞罗那'],
  ['livorno', '里窝那', 10.29, 43.55, '里窝那'],
  ['genoa', '热那亚', 8.92, 44.41, '热那亚'],
  ['naples', '那不勒斯', 14.26, 40.84, '那不勒斯'],
  ['venice', '威尼斯', 12.4, 45.42, '威尼斯'],
  ['zadar', '扎达尔', 15.22, 44.12, '扎达尔'],
  ['corfu', '科孚', 19.92, 39.63, '科孚'],
  ['constantinople', '特内多斯', 26.02, 39.83, '奥斯曼港'],
  ['smyrna', '士麦那', 27.13, 38.43, '士麦那'],
  ['salonica', '萨洛尼卡', 22.94, 40.63, '萨洛尼卡'],
  ['mocha', '摩卡', 43.25, 13.32, '摩卡'],
  ['muscat', '马斯喀特', 58.59, 23.62, '马斯喀特'],
  ['surat', '苏拉特', 72.7, 21.1, '苏拉特'],
  ['batavia', '巴达维亚', 106.82, -6.12, '巴达维亚'],
  ['manila', '马尼拉', 120.95, 14.58, '马尼拉'],
  ['nagasaki', '长崎', 129.86, 32.74, '长崎'],
  ['fuzhou', '福州', 119.32, 26.05, '福州'],
  ['ningbo', '宁波', 121.56, 29.87, '宁波'],
  ['hakata', '博多', 130.41, 33.6, '博多'],
  ['osaka', '大坂', 135.47, 34.68, '大坂'],
  ['taiwanfu', '台湾府', 120.2, 22.99, '台湾府'],
  ['guangzhou', '广州', 113.25, 23.12, '广州'],
  ['suzhou', '刘河口', 121.28, 31.51, '苏州'],
  ['tianjin', '大沽口', 117.7, 38.97, '天津'],
  ['lushun', '旅顺', 121.25, 38.81, '旅顺'],
  ['kagoshima', '鹿儿岛', 130.56, 31.59, '鹿儿岛'],
  ['edo', '江户', 139.77, 35.68, '江户'],
  ['naha', '那霸', 127.68, 26.21, '那霸'],
  ['busan', '釜山', 129.03, 35.1, '釜山'],
  ['elmina', '埃尔米纳', -1.35, 5.08, '埃尔米纳'],
  ['salvador', '萨尔瓦多', -38.51, -12.97, '萨尔瓦多'],
  ['havana', '哈瓦那', -82.35, 23.15, '哈瓦那'],
  ['veracruz', '韦拉克鲁斯', -96.13, 19.2, '韦拉克鲁斯'],
  ['boston', '波士顿', -71.06, 42.36, '波士顿'],
  ['new-york', '纽约', -74.01, 40.71, '纽约'],
  ['charleston', '查尔斯顿', -79.94, 32.78, '查尔斯顿'],
  ['acapulco', '阿卡普尔科', -99.9, 16.85, '阿卡普尔科'],
  ['cartagena', '卡塔赫纳', -75.55, 10.42, '卡塔赫纳'],
  ['lima', '卡亚俄', -77.14, -12.05, '卡亚俄'],
  ['recife', '累西腓', -34.88, -8.06, '累西腓'],
  ['rio', '里约热内卢', -43.18, -22.9, '里约热内卢'],
  ['ouidah', '维达', 2.09, 6.35, '维达'],
  ['luanda', '罗安达', 13.24, -8.81, '罗安达'],
  ['cape-town', '开普敦', 18.43, -33.93, '开普敦'],
  ['mombasa', '蒙巴萨', 39.67, -4.06, '蒙巴萨'],
  ['zanzibar', '桑给巴尔', 39.2, -6.16, '桑给巴尔'],
  ['cairo', '亚历山大', 29.9, 31.19, '亚历山大'],
  ['tunis-1700', '古莱特', 10.3, 36.82, '古莱特'],
  ['darwin', '达尔文', 130.85, -12.46, '达尔文'],
  ['yuegang', '月港', 117.85, 24.41, '闽村'],
];
/** 船从哪儿下水：港口本来的经纬。摆件可能为了站稳挪到半岛另一侧，不能拿它找水 */
export const 泊处 = (id: string): [number, number] => { const q = 站.find((s) => s[0] === id); if (!q) throw new Error(`站 表里没有 ${id}`); return [q[2], q[3]]; };
/** 海湾太窄、按“近处找宽水”会找到半岛另一边去的，直接写船停在哪：布里斯托尔的船进布里斯托尔湾，不停在英吉利海峡；南特的大船停在卢瓦尔河口；阿姆斯特丹的大船在北边特塞尔锚地等风，鹿特丹的停在马斯河口外，米德尔堡的停在瓦尔赫伦岛西南的水道口——照近水找，三座城的船会挤在一起，一出港就到；江户的停在浦贺口外、广州的停在虎门外、鹿儿岛的停在锦江湾口，里头的湾弯来弯去，船自己钻不进去 */
const 湾里: Record<string, [number, number]> = { bristol: [-3.31, 51.35], nantes: [-2.35, 47.17], amsterdam: [4.5, 52.97], rotterdam: [3.95, 51.97], middelburg: [3.3, 51.4], osaka: [135.25, 34.52], taiwanfu: [120.08, 22.99], guangzhou: [113.55, 22.4], suzhou: [121.6, 31.4], tianjin: [117.85, 38.93], lushun: [121.25, 38.72], kagoshima: [130.65, 31.0], edo: [139.7, 34.9], naha: [127.45, 26.1], busan: [129.06, 35.05] };
export const 泊水 = (w: World, id: string): 点 => (湾里[id] ? 点到(湾里[id]) : 近水(w, 泊处(id)));
