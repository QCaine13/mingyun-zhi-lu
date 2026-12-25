// 西班牙、葡萄牙在美洲和安哥拉的房子样图：利马、卡塔赫纳、累西腓、里约（罗安达）、棱堡，外加借 sahel 的阿卡普尔科草屋。只用来看图，不是城。
// 运行：node tools/zaocheng/样板/西葡美洲.mjs   先写到 src/content/ports/style-test-xipu.json，拍完照挪回本目录
import { 开城 } from '../ku.mjs';
const 城 = 开城({ id: 'style-test-xipu', 名: '西葡美洲样', 样式: 'iberian', 宽: 78, 深: 106, 底: 2, 地: 'e', 边: { south: 'water' }, 说明: '西班牙、葡萄牙在美洲和安哥拉的房子样板：每种一栋，供截图。不是城。' });
城.铺(0, 17, 78, 9, 'f').铺(0, 38, 78, 5, 'c').铺(0, 52, 78, 5, 'c').铺(0, 64, 78, 5, 'c').铺(0, 76, 78, 4, 'c').铺(0, 94, 78, 4, 'c').铺(0, 98, 78, 8, '~');
const 利马 = { wall: 'adobe', roofTile: 'plastered', roof: 'flat' }, 卡塔 = { wall: 'plaster', roofTile: 'slate' }, 里约 = { wall: 'whitewash', roofTile: 'slate' }, 累西 = { wall: 'brick', roofTile: 'slate' };
/** 一条街：[[id, 名, kind, 宽, 层, 额外, 后面空几格], …] 都朝南，南墙齐在 z */
const 街 = (x, z, 深, 样, 们) => { for (const [id, 名, kind, w, f, 外 = {}, 空 = 0] of 们) { 城.楼(id, 名, kind, x, z - (外.d ?? 深), w, 外.d ?? 深, f, { ...样, ...外 }); x += w + 空; } };
// 教堂
街(2, 17, 14, 利马, [['l-da', '利马大教堂', 'temple', 13, 1, { floorHeight: 5, features: ['belltower'], variant: 0 }, 2], ['l-xiao', '利马修院教堂', 'temple', 8, 1, { d: 10, floorHeight: 4.8, features: ['belltower'], variant: 1 }, 3]]);
街(28, 17, 12, 里约, [['r-jiao', '里约耶稣会教堂', 'temple', 8, 1, { floorHeight: 5, features: ['belltower'], variant: 0 }, 3], ['r-xiao', '里约小教堂', 'temple', 5, 1, { d: 7, floorHeight: 3.8, features: [], variant: 1 }, 3]]);
街(47, 17, 12, 卡塔, [['c-jiao', '卡塔赫纳教堂', 'temple', 9, 1, { floorHeight: 5, features: ['belltower'], variant: 2 }, 4]]);
街(60, 17, 12, 累西, [['e-jiao', '累西腓教堂', 'temple', 9, 1, { floorHeight: 5, features: ['belltower'], variant: 0 }, 2]]);
// 利马
街(2, 64, 5, 利马, [
  ['l1', null, 'house', 7, 2, { features: ['balcony'], variant: 0 }], ['l2', '利马客栈', 'inn', 9, 2, { features: ['balcony'], variant: 1 }], ['l3', null, 'house', 5, 2, { features: ['balcony'], variant: 2 }],
  ['l4', null, 'house', 6, 1, { variant: 3 }], ['l5', '利马铺子', 'shop', 5, 2, { features: ['balcony'], variant: 5 }], ['l6', null, 'house', 4, 1, { variant: 0 }, 2],
  ['l7', '利马总督府', 'palace', 13, 2, { floorHeight: 3.2, d: 6, variant: 9 }, 2], ['l8', '利马钱庄', 'bank', 7, 2, { floorHeight: 3, features: ['balcony'], variant: 4 }], ['l9', null, 'house', 5, 2, { features: ['balcony'], variant: 6 }], ['l10', null, 'house', 5, 1, { variant: 1 }]]);
// 卡塔赫纳
街(2, 52, 5, 卡塔, [
  ['c1', null, 'house', 7, 2, { floorHeight: 2.9, features: ['balcony'], variant: 0 }], ['c2', '卡塔赫纳酒馆', 'tavern', 6, 2, { floorHeight: 2.9, features: ['balcony'], variant: 1 }], ['c3', null, 'house', 5, 1, { variant: 2 }],
  ['c4', '卡塔赫纳客栈', 'inn', 9, 2, { floorHeight: 2.9, roof: 'hip', features: ['balcony'], variant: 4 }], ['c5', '卡塔赫纳铺子', 'shop', 6, 2, { floorHeight: 2.9, features: ['balcony'], variant: 7 }], ['c6', null, 'house', 6, 1, { variant: 1 }, 2],
  ['c7', '卡塔赫纳总督府', 'palace', 12, 2, { floorHeight: 3.2, d: 6, roof: 'hip', variant: 5 }, 2], ['c8', '海关', 'harbor', 8, 2, { floorHeight: 2.9, roof: 'hip', features: ['balcony'], variant: 3 }], ['c9', '卡塔赫纳货仓', 'warehouse', 7, 1, { floorHeight: 3.4, variant: 0 }]]);
// 累西腓
街(2, 38, 6, 累西, [
  ['e1', null, 'house', 4, 3, { variant: 0 }], ['e2', '累西腓铺子', 'shop', 3, 4, { variant: 1 }], ['e3', '累西腓客栈', 'inn', 5, 4, { features: ['balcony'], variant: 2 }], ['e4', null, 'house', 4, 3, { features: ['balcony'], variant: 3 }],
  ['e5', '累西腓钱庄', 'bank', 5, 3, { variant: 4 }], ['e6', null, 'house', 3, 3, { variant: 5 }], ['e7', '累西腓酒馆', 'tavern', 4, 4, { variant: 6 }], ['e8', null, 'house', 6, 3, { variant: 1 }, 2],
  ['e9', '累西腓总督府', 'palace', 12, 2, { floorHeight: 3.2, roof: 'hip', variant: 0 }, 2], ['e10', '糖仓', 'warehouse', 6, 2, { variant: 0 }], ['e11', '糖仓', 'warehouse', 6, 2, { variant: 2 }], ['e12', null, 'house', 4, 3, { variant: 7 }], ['e13', null, 'house', 4, 2, { variant: 2 }]]);
// 里约、罗安达上城；棱堡；阿卡普尔科
街(2, 76, 5, 里约, [
  ['r1', null, 'house', 6, 1, { variant: 0 }], ['r2', null, 'house', 5, 2, { variant: 1 }], ['r3', '里约酒馆', 'tavern', 6, 2, { features: ['balcony'], variant: 2 }], ['r4', '里约铺子', 'shop', 5, 1, { variant: 3 }], ['r5', null, 'house', 6, 1, { variant: 5 }, 2],
  ['r6', '罗安达总督府', 'palace', 13, 2, { floorHeight: 3, d: 6, roof: 'hip', variant: 0 }, 2], ['r7', '罗安达货仓', 'warehouse', 9, 1, { floorHeight: 3.2, variant: 1 }]]);
城.楼('bao', '大棱堡', 'landmark', 54, 80, 16, 11, 1, { ...卡塔, roof: 'flat', floorHeight: 3.2, wall: 'stone', variant: 0 });
城.楼('bao2', '小炮台', 'landmark', 41, 85, 7, 5, 1, { ...卡塔, roof: 'flat', floorHeight: 2.6, wall: 'plaster', variant: 1 });
[[3, 86, 4, 3, 'gable'], [9, 86, 4, 3, 'hip'], [15, 86, 5, 3, 'gable'], [22, 86, 3, 4, 'hip']].forEach(([x, z, w, d, roof], i) => 城.楼(`a${i + 1}`, null, 'house', x, z, w, d, 1, { style: 'sahel', wall: 'adobe', roof, variant: i }));
城.点('kan', 'look-out', '看', 36, 96).块('matou', '码头', ['quay'], [[0, 94, 78, 4]]).泊(36, 97).生(36, 95);
城.写();
