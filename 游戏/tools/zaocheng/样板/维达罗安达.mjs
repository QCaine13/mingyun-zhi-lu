// 样板港：sahel 里给西非奴隶海岸和安哥拉用的房子（1700 年前后，凭一般知识画的）。
// 商馆堡垒 = landmark + crenellated；蟒神庙 = temple + dome；大户院落 = palace + gable；罗安达下城的矮屋用现成的 whitewash 写法。
// 跑一遍写出 src/content/ports/style-test-whydah.json，拍完照把 json 挪回这个文件夹。
import { 开城 } from '../ku.mjs';
const 城 = 开城({ id: 'style-test-whydah', 名: '样板·维达罗安达', 样式: 'sahel', 宽: 60, 深: 46, 底: 2, 地: 'g', 边: { south: 'water' }, 说明: '样板港：维达的土墙商馆、蟒神庙、大户院落，罗安达下城的白灰矮屋，没有进游戏。' });
城.铺(0, 40, 60, 3, 's').铺(0, 43, 60, 3, '~').铺(0, 14, 60, 4, 'e').铺(0, 27, 60, 3, 'e').铺(0, 36, 60, 4, 'e');
const 屋 = (id, 名, kind, x, z, w, d, o = {}) => 城.楼(id, 名, kind, x, z, w, d, 1, { roof: 'hip', wall: 'adobe', features: [], ...o });
屋('fr', '法国堡', 'landmark', 2, 3, 13, 11, { roof: 'gable', wall: 'whitewash', features: ['crenellated'], variant: 1, floorHeight: 2.6 });
屋('en', '英国堡', 'landmark', 18, 4, 11, 10, { roof: 'gable', wall: 'whitewash', features: ['crenellated'], variant: 2 });
屋('pt', '葡萄牙堡', 'landmark', 32, 6, 9, 8, { roof: 'gable', wall: 'adobe', features: ['crenellated'], variant: 3 });
屋('she', '蟒神庙', 'temple', 45, 7, 5, 6, { roof: 'dome', wall: 'whitewash', variant: 0 });
屋('she2', '小神屋', 'temple', 53, 9, 4, 4, { roof: 'dome', wall: 'whitewash', variant: 0 });
屋('yuan1', '头人院落', 'palace', 2, 18, 10, 9, { roof: 'gable', wall: 'stone', variant: 1 });
屋('yuan2', '酋长院', 'palace', 15, 18, 9, 8, { wall: 'whitewash', variant: 2 });
屋('chang1', null, 'house', 27, 21, 6, 3, { roof: 'gable', variant: 4 });
屋('chang2', null, 'house', 27, 25, 5, 2, { roof: 'gable', wall: 'stone', variant: 6 });
屋('yuan3', null, 'house', 36, 20, 3, 3, { wall: 'plaster', variant: 1 });
屋('yuan4', null, 'house', 40, 21, 4, 4, { wall: 'adobe', variant: 3 });
屋('peng', '集市棚', 'market', 46, 20, 7, 5, { variant: 2 });
屋('cang', '货仓', 'warehouse', 55, 21, 4, 4, { variant: 2 });
for (const [i, [x, w, d, roof, wall]] of [[2, 5, 3, 'hip', 'whitewash'], [8, 6, 3, 'gable', 'whitewash'], [15, 4, 3, 'hip', 'whitewash'], [20, 6, 4, 'hip', 'whitewash'], [27, 5, 3, 'shed', 'whitewash'], [33, 6, 3, 'hip', 'plaster'], [40, 5, 4, 'gable', 'whitewash'], [46, 5, 3, 'flat', 'whitewash'], [52, 6, 3, 'hip', 'whitewash']].entries())
  屋(`lu${i + 1}`, null, ['house', 'house', 'house', 'shop', 'house', 'house', 'tavern', 'house', 'house'][i], x, 33 + (3 - d), w, d, { roof, wall, variant: i, floorHeight: 2.3 });
城.点('kan', 'look-out', '看', 30, 29).块('matou', '海滩', ['quay'], [[0, 40, 60, 3]]).泊(30, 42).生(30, 29);
城.写();
