// 北美英国殖民地房子的样图：每种房子一栋，只用来看图，不是城。
// 运行：node tools/zaocheng/样板/北美.mjs   先写到 src/content/ports/style-test-newworld.json，拍完照挪回本目录
import { 开城 } from '../ku.mjs';
const 城 = 开城({ id: 'style-test-newworld', 名: '北美样', 样式: 'newworld', 宽: 72, 深: 84, 底: 2, 地: 'g', 边: { south: 'water' }, 说明: '北美英国殖民地建筑样板：每种房子一栋，供截图。不是城。' });
城.铺(0, 17, 72, 4, 'e').铺(0, 32, 72, 4, 'e').铺(0, 47, 72, 4, 'e').铺(0, 64, 72, 5, 'e').铺(0, 69, 72, 15, '~');
// 后排：聚会堂、尖塔教堂、镇公所、官邸、碉房、灯标、风车
城.楼('hui', '聚会堂', 'temple', 2, 7, 9, 8, 2, { floorHeight: 2.5, roof: 'hip', wall: 'timber', variant: 0 });
城.楼('jiao', '尖塔教堂', 'temple', 14, 4, 7, 11, 1, { floorHeight: 4.6, wall: 'timber', features: ['belltower'], variant: 2 });
城.楼('gong', '镇公所', 'market', 25, 8, 9, 6, 2, { floorHeight: 2.8, wall: 'timber', variant: 4 });
城.楼('guan', '总督宅', 'palace', 38, 8, 9, 6, 3, { floorHeight: 2.6, roof: 'hip', wall: 'brick', roofTile: 'slate', variant: 0 });
城.楼('diao', '碉房', 'landmark', 50, 9, 5, 5, 2, { floorHeight: 2.6, wall: 'timber', features: ['crenellated'], variant: 3 });
城.楼('biao', '灯标', 'landmark', 58, 10, 3, 3, 3, { floorHeight: 3, wall: 'timber', features: ['belltower'] });
城.楼('mo', '风车', 'landmark', 64, 8, 5, 5, 3, { floorHeight: 2.8, wall: 'timber', variant: 1 });
// 第二排：木板房
城.楼('a0', '银灰木板房', 'house', 2, 25, 6, 5, 2, { wall: 'timber', variant: 0 });
城.楼('a1', '出挑木板房', 'house', 10, 25, 6, 5, 2, { wall: 'timber', variant: 3 });
城.楼('a2', '深褐双山头', 'house', 18, 25, 7, 5, 2, { wall: 'timber', variant: 13 });
城.楼('a3', '盐盒子', 'house', 27, 25, 6, 6, 2, { wall: 'timber', roof: 'shed', variant: 2 });
城.楼('a4', '小屋', 'house', 35, 26, 4, 4, 1, { wall: 'timber', variant: 6 });
城.楼('a5', '折腰顶', 'house', 41, 24, 5, 6, 2, { wall: 'timber', ridge: 'z', features: ['chimney'], variant: 2 });
城.楼('a6', '折腰顶砖房', 'house', 49, 25, 6, 5, 2, { wall: 'brick', features: ['chimney'], variant: 5 });
城.楼('a7', '三层砖楼', 'house', 57, 25, 6, 5, 3, { wall: 'brick', roofTile: 'slate', variant: 0 });
城.楼('a8', '砖楼', 'bank', 65, 25, 5, 5, 2, { wall: 'brick', roof: 'hip', roofTile: 'slate', variant: 6 });
// 第三排：店铺、酒馆、旅店，南方的白房子
城.楼('b0', '布店', 'shop', 2, 40, 5, 5, 2, { wall: 'timber', variant: 3 });
城.楼('b1', '鱼干铺', 'shop', 9, 40, 5, 5, 2, { wall: 'timber', variant: 4 });
城.楼('b2', '皮货店', 'shop', 16, 40, 5, 5, 2, { wall: 'brick', features: ['chimney'], variant: 9 });
城.楼('b3', '酒馆', 'tavern', 23, 40, 7, 5, 2, { wall: 'timber', variant: 9 });
城.楼('b4', '旅店', 'inn', 32, 40, 8, 5, 2, { wall: 'timber', variant: 2 });
城.楼('b5', '白木板游廊房', 'house', 43, 40, 7, 6, 2, { wall: 'whitewash', roof: 'hip', features: ['arcade', 'balcony'], variant: 0 });
城.楼('b6', '抹灰挂廊房', 'house', 52, 40, 6, 5, 2, { wall: 'plaster', features: ['balcony'], roofTile: 'glazed', variant: 1 });
城.楼('b7', '廊下铺', 'shop', 60, 40, 5, 5, 2, { wall: 'plaster', roof: 'hip', features: ['arcade'], variant: 7 });
城.楼('b8', '卫舍', 'house', 66, 41, 4, 4, 2, { wall: 'timber', features: ['crenellated'], variant: 5 });
// 水边：货仓、船坊、海关、公会
城.楼('c0', '木货仓', 'warehouse', 2, 55, 6, 8, 3, { floorHeight: 2.4, wall: 'timber', variant: 0 });
城.楼('c1', '长货仓', 'warehouse', 11, 56, 11, 6, 2, { wall: 'timber', variant: 5 });
城.楼('c2', '船厂', 'shipyard', 25, 55, 11, 8, 1, { floorHeight: 3.4, wall: 'timber', variant: 2 });
城.楼('c3', '海关', 'harbor', 39, 56, 7, 6, 2, { wall: 'brick', roof: 'hip', roofTile: 'slate', variant: 1 });
城.楼('c4', '商会', 'guild', 49, 56, 7, 6, 2, { wall: 'timber', features: ['belltower'], variant: 6 });
城.楼('c5', '塔', 'house', 60, 58, 3, 3, 4, { wall: 'timber', features: ['belltower'], variant: 0 });
城.楼('c6', '望楼', 'house', 66, 58, 3, 3, 4, { wall: 'timber', features: ['crenellated'], variant: 5 });
// 木桩墙、寨门、角楼
城.摆('tower', 1, 2);
for (let x = 2; x < 68; x++) if (x !== 34 && x !== 35) 城.摆('wall', x, 2);
for (const x of [34, 35]) 城.摆('gate', x, 2);
城.摆('tower', 68, 2);
for (const [i, x] of [4, 14, 24, 34, 44, 54, 64].entries()) { 城.摆('lantern', x, 34); 城.摆('tree', x + 4, 48, { variant: [0, 1, 2, 3, 14, 5, 0][i] }); 城.摆('lantern', x, 66); }
for (let x = 2; x < 9; x++) 城.摆('balustrade', x, 31);
for (let z = 26; z < 31; z++) 城.摆('balustrade', 1, z);
城.摆('well', 39, 32).摆('fountain', 48, 20).摆('jars', 21, 45).摆('stall', 36, 17).摆('stall', 22, 17).摆('barrel', 24, 61);
城.点('kan', 'look-out', '看', 36, 34).块('matou', '码头', ['quay'], [[0, 64, 72, 5]]).泊(36, 68).生(36, 34);
城.写();
