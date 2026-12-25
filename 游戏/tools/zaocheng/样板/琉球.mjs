// 琉球房子的样图：每种房子一栋，只用来看图，不是城。
// 运行：node tools/zaocheng/样板/琉球.mjs   先写到 src/content/ports/style-test-ryukyuan.json，拍完照挪回本目录
import { 开城 } from '../ku.mjs';
const 城 = 开城({ id: 'style-test-ryukyuan', 名: '琉球样', 样式: 'ryukyuan', 宽: 66, 深: 70, 底: 3, 地: 'g', 边: { south: 'water' }, 说明: '琉球建筑样板：每种房子一栋，供截图。不是城。' });
城.铺(0, 15, 66, 4, 'e').铺(0, 28, 66, 4, 'e').铺(0, 42, 66, 4, 'e').铺(0, 55, 66, 15, '~').铺(0, 52, 66, 3, 'Q').铺(44, 52, 4, 10, 'Q').铺(38, 58, 16, 11, 'Q');
// 官家、寺、门楼
城.楼('guan', '天使馆', 'palace', 2, 6, 12, 7, 1, { floorHeight: 2.9, variant: 0 });
城.楼('si', '护国寺', 'temple', 17, 6, 7, 6, 1, { floorHeight: 2.7, variant: 1 });
城.楼('zhong', '钟亭', 'landmark', 26, 8, 4, 4, 1, { floorHeight: 2.8, features: ['belltower'], variant: 2 });
城.楼('menlou', '门楼', 'landmark', 33, 7, 7, 5, 2, { floorHeight: 2.6, variant: 3 });
城.楼('shimen', '石门楼', 'landmark', 43, 7, 6, 5, 2, { floorHeight: 2.8, wall: 'stone', variant: 4 });
城.楼('ta', '高门楼', 'landmark', 52, 7, 4, 4, 4, { floorHeight: 2.4, features: ['belltower'], variant: 5 });
城.楼('jiuwa', '旧瓦殿', 'temple', 58, 6, 6, 5, 1, { floorHeight: 2.6, roofTile: 'slate', roof: 'hip', wall: 'whitewash', variant: 6 });
// 街面
[['p1', '壶屋', 'shop', 5, 4, 1, 'gable', 'plaster', 0], ['p2', '黑糖店', 'shop', 5, 4, 1, 'hip', 'timber', 1], ['p3', '芭蕉布店', 'shop', 5, 4, 2, 'gable', 'plaster', 2], ['j1', '泡盛酒家', 'tavern', 6, 4, 1, 'gable', 'timber', 3], ['k1', '客店', 'inn', 7, 5, 2, 'gable', 'plaster', 4], ['q1', '钱铺', 'bank', 5, 4, 1, 'hip', 'whitewash', 5], ['s1', '那霸市', 'market', 8, 4, 1, 'gable', 'timber', 6], ['h1', '首里会所', 'guild', 8, 5, 1, 'gable', 'plaster', 7], ['z1', null, 'house', 5, 4, 1, 'hip', 'stone', 8]]
  .reduce((x, [id, 名, kind, w, d, f, roof, wall, variant]) => { 城.楼(id, 名, kind, x, 27 - d, w, d, f, { roof, wall, variant }); return x + w + 1; }, 2);
// 茅顶
[['m1', 'house', 5, 4, 'plaster', 'hip', 0], ['m2', 'house', 4, 4, 'plaster', 'hip', 1], ['m3', 'house', 6, 4, 'timber', 'gable', 6], ['m4', 'shop', 5, 4, 'plaster', 'hip', 9], ['m5', 'tavern', 6, 4, 'adobe', 'hip', 11], ['m6', 'market', 7, 4, 'timber', 'hip', 12], ['m7', 'house', 4, 3, 'adobe', 'shed', 5], ['m8', 'house', 6, 5, 'stone', 'hip', 14], ['m9', 'inn', 7, 4, 'plaster', 'hip', 3]]
  .reduce((x, [id, kind, w, d, wall, roof, variant], i) => { 城.楼(id, { shop: '杂货铺', tavern: '酒铺', market: '鱼市', inn: '渔家店' }[kind] ?? null, kind, x, 41 - d, w, d, 1, { roofTile: 'plastered', floorHeight: 2.3, roof, wall, variant, features: i % 4 === 2 ? ['chimney'] : [] }); return x + w + 1; }, 2);
// 水边
城.楼('qinjian', '亲见世', 'harbor', 2, 46, 9, 5, 1, { floorHeight: 2.8, variant: 2 });
城.楼('gao1', '高仓', 'warehouse', 13, 47, 4, 4, 1, { floorHeight: 3.2, wall: 'timber', roofTile: 'plastered', roof: 'hip', variant: 1 });
城.楼('gao2', '高仓', 'warehouse', 18, 47, 4, 4, 1, { floorHeight: 3.2, wall: 'adobe', roofTile: 'terracotta', roof: 'hip', variant: 2 });
城.楼('cang1', '石仓', 'warehouse', 24, 46, 7, 5, 1, { floorHeight: 3, wall: 'stone', variant: 3 });
城.楼('cang2', '灰仓', 'warehouse', 32, 46, 5, 5, 2, { wall: 'plaster', roofTile: 'slate', variant: 4 });
城.楼('chuan', '船厂', 'shipyard', 52, 45, 9, 6, 1, { floorHeight: 3.2, roofTile: 'plastered', roof: 'hip', variant: 5 });
城.楼('pao', '三重城', 'landmark', 40, 59, 12, 9, 1, { floorHeight: 2.2, wall: 'stone', features: ['crenellated'], variant: 6 });
城.楼('tai', '小石台', 'landmark', 39, 46, 4, 4, 4, { floorHeight: 1.6, wall: 'stone', features: ['crenellated'], variant: 7 });
// 门、墙、小件
城.摆多('gate', [[31, 30], [32, 30]]);
for (let x = 2; x < 24; x++) 城.摆(x === 12 || x === 13 ? 'gate' : 'wall', x, 2);
城.摆('tower', 1, 2).摆('wall', 24, 2).摆('wall', 24, 3).摆('wall', 24, 4);
for (const [a, b, z] of [[2, 14, 14]]) for (let x = a; x < b; x++) if (Math.abs(x - (a + b) / 2) > 1.2) 城.摆('balustrade', x, z);
for (const x of [1, 7, 12, 25, 45]) 城.摆多('balustrade', [[x, 41], [x, 40], [x, 39]]);
城.摆多('lantern', [[2, 16], [16, 16], [26, 16], [42, 16], [54, 16], [9, 29], [21, 29], [36, 29], [50, 29], [6, 43], [24, 43], [48, 43], [62, 43]]).摆多('well', [[28, 30], [46, 43]]).摆多('jars', [[4, 29], [20, 43], [59, 29]]).摊们([[14, 29, 'red'], [40, 29, 'green'], [30, 43, 'blue']]);
城.摆多('tree', [[1, 11, { variant: 0 }], [15, 10, { variant: 1 }], [31, 5, { variant: 3 }], [50, 5, { variant: 4 }], [57, 13, { variant: 2 }], [64, 20, { variant: 5 }], [1, 34, { variant: 1 }], [13, 34, { variant: 2 }], [38, 34, { variant: 1 }], [58, 35, { variant: 0 }], [38, 48, { variant: 3 }], [63, 49, { variant: 5 }]]);
城.船('chuan1', 6, 57, 10, 3, 'junk').船('chuan2', 22, 58, 5, 2);
城.点('kan', 'look-out', '看', 31, 44).块('matou', '码头', ['quay'], [[0, 52, 44, 3]]).泊(20, 54).生(30, 44);
城.写();
