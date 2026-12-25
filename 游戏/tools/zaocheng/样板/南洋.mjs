// 南洋竹木房的样图：每种房子一栋，只用来看图，不是城。
// 运行：node tools/zaocheng/样板/南洋.mjs   先写到 src/content/ports/style-test-malay.json，拍完照挪回本目录
import { 开城 } from '../ku.mjs';
const 城 = 开城({ id: 'style-test-malay', 名: '南洋样', 样式: 'malay', 宽: 66, 深: 70, 底: 3, 地: 'g', 边: { south: 'water' }, 说明: '南洋竹木房样板：每种房子一栋，供截图。不是城。' });
城.铺(0, 15, 66, 4, 'e').铺(0, 28, 66, 4, 'e').铺(0, 40, 66, 13, 's').铺(0, 53, 66, 17, '~').铺(28, 53, 3, 7, 'Q');
// 大屋、礼拜屋、公廨、仓、瞭望架
城.楼('da', '大屋', 'palace', 2, 7, 11, 7, 1, { floorHeight: 3.3, wall: 'timber', variant: 0 });
城.楼('libai', '礼拜屋', 'temple', 16, 8, 6, 6, 1, { floorHeight: 2.7, variant: 1 });
城.楼('yishi', '议事棚', 'guild', 25, 8, 8, 6, 1, { floorHeight: 2.9, variant: 2 });
城.楼('liao1', '竹瞭望架', 'landmark', 36, 11, 3, 3, 2, { floorHeight: 2.5, variant: 3 });
城.楼('ku', '银货仓', 'bank', 42, 9, 5, 5, 1, { floorHeight: 3.4, wall: 'timber', roofTile: 'slate', variant: 4 });
城.楼('kezhan', '长屋', 'inn', 50, 9, 12, 5, 1, { floorHeight: 3.1, wall: 'adobe', variant: 5 });
// 住家：竹篾、编席、木板；人字、四坡、单坡；一层、两层
[['a1', 5, 5, 'plaster', 'gable', 1, 0], ['a2', 4, 5, 'adobe', 'gable', 1, 1], ['a3', 5, 4, 'timber', 'gable', 1, 2], ['a4', 6, 5, 'adobe', 'hip', 1, 7], ['a5', 4, 4, 'plaster', 'shed', 1, 4], ['a6', 5, 5, 'timber', 'gable', 2, 8], ['a7', 9, 5, 'plaster', 'gable', 1, 14], ['a8', 4, 4, 'timber', 'gable', 1, 11], ['a9', 5, 5, 'plaster', 'gable', 1, 3]]
  .reduce((x, [id, w, d, wall, roof, f, variant], i) => { 城.楼(id, null, 'house', x, 27 - d, w, d, f, { roof, wall, variant, floorHeight: f > 1 ? 2.5 : 3, roofTile: ['terracotta', 'terracotta', 'slate', 'plastered', 'terracotta', 'glazed', 'terracotta', 'plastered', 'terracotta'][i], features: i === 1 || i === 3 ? ['chimney'] : [] }); return x + w + 2; }, 2);
// 棚子
城.楼('jiaoyi', '交易棚', 'market', 2, 34, 9, 5, 1, { floorHeight: 2.9, variant: 2 });
城.楼('huotang', '火塘棚', 'tavern', 13, 35, 6, 4, 1, { floorHeight: 2.8, variant: 6 });
城.楼('huo', '杂货棚', 'shop', 21, 35, 5, 4, 1, { floorHeight: 2.8, wall: 'adobe', variant: 9 });
城.楼('huo2', '布棚', 'shop', 28, 36, 4, 3, 1, { floorHeight: 2.7, roof: 'shed', variant: 12 });
城.楼('jiaoyi2', '鱼市', 'market', 34, 34, 6, 5, 1, { floorHeight: 2.8, roof: 'hip', variant: 5 });
// 海滩：船帮头领、熏房、修船棚、树皮棚
城.楼('touling', '船帮头领', 'harbor', 2, 43, 6, 5, 1, { floorHeight: 3.3, wall: 'timber', variant: 1 });
城.楼('xun1', '熏房', 'warehouse', 12, 43, 9, 4, 1, { floorHeight: 2.5, variant: 2 });
城.楼('xun2', '熏房', 'warehouse', 23, 42, 4, 6, 1, { floorHeight: 2.5, variant: 5 });
城.楼('xiuchuan', '修船棚', 'shipyard', 33, 43, 8, 5, 1, { floorHeight: 3, variant: 3 });
[['s1', 46, 42, 4, 4, 0], ['s2', 52, 44, 4, 4, 2], ['s3', 58, 42, 4, 3, 5]].forEach(([id, x, z, w, d, variant]) => 城.楼(id, null, 'house', x, z, w, d, 1, { wall: 'brick', floorHeight: 2.2, litWindows: false, variant }));
// 篱笆、门、小件
for (let x = 2; x < 24; x++) 城.摆(x === 12 || x === 13 ? 'gate' : 'wall', x, 2);
城.摆('tower', 1, 2).摆('wall', 24, 2).摆('wall', 24, 3).摆('wall', 24, 4).摆('gate', 30, 41);
for (const [a, b, z] of [[15, 23, 15], [42, 62, 41]]) for (let x = a; x < b; x++) if (Math.abs(x + 0.5 - (a + b) / 2) > 1.2) 城.摆('balustrade', x, z);
城.摆多('lantern', [[8, 15], [24, 16], [40, 16], [49, 16], [6, 29], [20, 29], [34, 29], [50, 29], [12, 40], [31, 48], [11, 49], [44, 49]]).摆多('well', [[28, 30], [44, 44]]).摆多('jars', [[4, 29], [20, 41], [60, 29]]).摆多('fountain', [[46, 17]]).摊们([[14, 29, 'red'], [40, 29, 'green'], [22, 40, 'blue']]);
城.摆多('tree', [[14, 12, { variant: 0 }], [34, 9, { variant: 1 }], [48, 7, { variant: 5 }], [64, 12, { variant: 4 }], [40, 5, { variant: 3 }], [43, 36, { variant: 0 }], [48, 35, { variant: 5 }], [53, 37, { variant: 4 }], [58, 34, { variant: 5 }], [63, 38, { variant: 1 }], [8, 50, { variant: 1 }], [64, 48, { variant: 2 }], [28, 50, { variant: 7 }]]);
// 海参灶；海上两条帕德瓦康帆船（一条收帆、一条张帆）和两条独木舟
城.摆多('trepang-pots', [[17, 49], [23, 49]]).摆多('beached-canoe', [[50, 50]]);
城.船('pa-shou', 38, 60, 12, 3.8, 'padewakang').船('pa-zhang', 15, 62, 13, 4, 'padewakang', { sails: 'set' }).船('mu1', 52, 57, 6, 0.9, 'dugout').船('mu2', 58, 62, 5, 0.9, 'dugout', { sails: 'set' });
城.点('kan', 'look-out', '看', 31, 42).块('matou', '木桥', ['quay'], [[28, 53, 3, 7]]).泊(29, 57).生(30, 44);
城.写();
