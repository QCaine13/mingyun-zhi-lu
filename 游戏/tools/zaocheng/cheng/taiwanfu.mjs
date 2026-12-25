// 台湾府（1700 年前后）：过了黑水沟，糖和鹿皮的城。运行：node tools/zaocheng/cheng/taiwanfu.mjs
// 大清势力的中圈港：每一样都要比福州小、比广州大（tests/shili.test.ts 会量），文件末尾自己先数一遍。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 58, 深 = 50;
const 城 = 开城({
  id: 'taiwanfu', 名: '台湾府', 样式: 'chinese', 宽, 深, 底: 4, 地: 'g', 边: { south: 'water' },
  说明:
    '1700 年前后（康熙年间，设府才十几年）的台湾府（合成布局，凭一般知识）。图的南 = 真实的西，南边是又浅又平的潟湖，叫台江。大船停在外头，货换上竹筏、舢板，靠到沙滩上再用车拉进城。右边近岸是赤嵌楼：荷兰人留下的旧砖堡，长满了草，上面还没有中式的楼阁。左下角的沙洲（一鲲身）上露一角安平旧城，也是荷兰人的旧堡。天妃宫是全城最体面的房子，从前是王爷的府第。左上是甘蔗田，田边是糖廍：石磨榨汁，大锅熬糖，陶漏沥糖。街上红砖橙瓦和竹泥茅草房各一半。为了好玩挪过、缩过的：赤嵌楼真的就在天妃宫旁边，这里把它挪到水边、天妃宫留在北头；安平真的隔着六七里宽的水，要坐船去，这里拉得很近，还让沙洲接到岸上，走得过去；甘蔗田和糖廍真的在城外；街道比真的少得多；文庙、万寿宫没画；北边的缓坡和赤嵌楼背后的埤塘是添的。左边滩上四口方塘是鱼塭和盐埕。这时没有城墙，也没有木栅。甘蔗没有现成的图，用密密的竹丛代替；牛车用手推车代替；石磨用石井圈代替；晾的鹿皮用晒架代替。',
});

// ---------------- 地 ----------------
// 平地 4 级；沙滩一格一级低到水边；天妃宫的石台 9 级，赤嵌楼的土坡 6 级
const 岸们 = [[0, 37], [12, 37], [14, 36], [25, 36], [31, 37], [36, 38], [41, 37], [46, 36], [52, 36], [57, 35]];
/** 这一列水从哪一行起：几个点之间连线，再加一点弯 */
const 岸 = (x) => {
  const i = Math.max(0, 岸们.findIndex(([a]) => a >= x) - 1), [a, p] = 岸们[i], [b, q] = 岸们[i + 1];
  return Math.round(p + ((q - p) * (x - a)) / (b - a) + (x > 24 ? Math.sin(x * 0.9) * 0.45 : 0));
};
for (let x = 0; x < 宽; x++) for (let z = 28; z < 深; z++) {
  if (z >= 岸(x)) 城.铺(x, z, 1, 1, '~');
  else if (z >= (x > 46 ? 33 : x < 12 ? 29 : 30)) 城.铺(x, z, 1, 1, 's').抬(x, z, 1, 1, x < 14 ? Math.max(1, 32 - z) : Math.min(4, 岸(x) - z)); // 西头的滩特别低平，好修鱼塭
}
// 北边是一道缓坡，高三级：坡藏在大街那排房子背后，田和庙就从屋顶上露出来
for (let z = 0; z < 13; z++) for (let x = 0; x < 宽; x++) 城.抬(x, z, 1, 1, Math.max(4, Math.min(7, 17 - z - (x < 14 ? 1 : x < 47 ? 0 : x === 47 ? 1 : 2))));
// 甘蔗田：一垄土一垄草；竹屋前的菜地
for (let z = 0; z < 9; z++) if (z === 1 || z === 2 || z === 4 || z === 6 || z === 8) 城.铺(z < 3 ? 1 : 0, z, z < 3 ? 14 : 15, 1, 'e');
for (const z of [5, 7]) 城.铺(17, z, 6, 1, 'e').铺(49, z, 7, 1, 'e');
// 土街、土路
城.铺(1, 9, 24, 2, 'e').铺(1, 17, 46, 6, 'e').铺(13, 11, 2, 6, 'e'); // 田边的路、大街、糖廍旁的小巷
城.铺(1, 27, 46, 3, 'e').铺(16, 23, 4, 4, 'e').铺(36, 9, 14, 2, 'e'); // 沿滩的路、通码头的巷、大厝前的路
城.铺(47, 19, 1, 3, 'e').铺(9, 23, 1, 4, 'e');
// 天妃宫：石台、台阶、红砖铺的庙埕和大路
城.铺(25, 0, 11, 9, 'f').抬(25, 0, 11, 9, 9).铺(29, 9, 3, 1, 'f').铺(25, 10, 11, 3, 'b').抬(25, 10, 11, 3, 7).铺(29, 13, 3, 10, 'b').铺(28, 23, 5, 5, 'e').铺(32, 19, 3, 3, 'f');
for (let x = 29; x < 32; x++) 城.阶(x, 9, { height: 0.5 });
for (const x of [28, 29, 30, 31, 32, 33]) 城.抬(x, 13, 1, 1, 6).抬(x, 14, 1, 1, 5);
// 赤嵌楼的土坡：四边各缓缓两级；楼背后是一口埤塘
for (let z = 12; z < 32; z++) for (let x = 46; x < 宽; x++) 城.抬(x, z, 1, 1, Math.max(z < 21 && x > 46 ? 3 : 4, Math.min(6, x - 42, 60 - x, z - 17, 36 - z)));
for (const [z, x, w] of [[16, 50, 5], [17, 49, 7], [18, 48, 7], [19, 48, 9], [20, 48, 9], [21, 48, 9], [22, 48, 9]]) 城.铺(x, z, w, 1, '~');
城.铺(50, 28, 3, 5, 'e');
// 码头：只有栈桥根上铺了一小块石头
城.铺(14, 29, 10, 3, 'Q').抬(14, 29, 10, 3, 4).铺(17, 32, 3, 10, 'Q').抬(17, 32, 3, 10, 4);
for (let x = 14; x < 24; x++) if (x < 17 || x > 19) for (let z = 32; z < 36; z++) 城.铺(x, z, 1, 1, 's').抬(x, z, 1, 1, Math.min(3, 36 - z));
// 左下角的沙洲：一条浅滩接到岸上，往西一直伸出图外
for (let x = 0; x < 15; x++) for (let z = 42; z < 49; z++) {
  const 边 = Math.min(z - 41, 49 - z, 15 - x), 尖 = x > 10 ? (x - 10) * 0.7 : 0;
  if (Math.abs(z - 45.3) < 3.8 - 尖 && (z > 42 || x < 4)) 城.铺(x, z, 1, 1, 边 > 2 && x < 11 ? 'g' : 's').抬(x, z, 1, 1, Math.max(1, Math.min(2, 边)));
}
for (let z = 37; z < 43; z++) 城.铺(1, z, 3, 1, 's').抬(1, z, 3, 1, 1);
// 西头滩上的鱼塭和盐埕：一格宽的土埂围着四方的浅水
for (const [x, z, w] of [[4, 31, 3], [8, 31, 4], [4, 34, 3], [8, 34, 4]]) 城.铺(x, z, w, 2, '~');

// ---------------- 楼 ----------------
const 砖 = (variant, o = {}) => ({ wall: 'brick', variant, ...o }); // 红砖、橙瓦、燕尾脊（不写 crenellated，写了就成北方房）
const 草 = (variant, o = {}) => ({ wall: 'adobe', roofTile: 'plastered', floorHeight: 2.1, variant, ...o }); // 竹骨抹泥、黄茅草
const 篾 = (variant, o = {}) => 草(variant, { wall: 'timber', ...o }); // 竹篾墙
const 荷 = (variant, o = {}) => ({ style: 'northern', wall: 'brick', roof: 'flat', roofTile: 'slate', features: ['crenellated'], variant, ...o }); // 荷兰旧砖堡：借北欧样式，四角圆塔；默认的白平顶太刺眼，两座都改用深灰的尖帽
// 北头
城.楼('zhu-1', null, 'house', 17, 0, 5, 4, 1, 草(0));
城.楼('tianfei', '天妃宫', 'temple', 26, 0, 9, 7, 1, 砖(11, { floorHeight: 3 }));
城.楼('dacuo', '颜家大厝', 'house', 42, 0, 6, 7, 1, 砖(8));
城.楼('zhu-3', null, 'house', 50, 0, 4, 4, 1, 篾(3));
// 大街北边
城.楼('mofang', null, 'shipyard', 1, 12, 6, 5, 1, 篾(2, { floorHeight: 2.3 })); // 石磨棚：四面敞着的茅草大棚；没起名字，不开门
城.楼('tangbu', '糖廍', 'warehouse', 8, 12, 5, 5, 1, 草(1, { ridge: 'z', floorHeight: 2.1, features: ['chimney'] })); // 熬糖
城.楼('miyan', '米盐行', 'shop', 16, 13, 5, 4, 1, 草(4, { features: ['sign'] }));
城.楼('buzhuang', '布庄', 'shop', 22, 13, 6, 4, 1, 砖(5, { floorHeight: 2.3, features: ['sign'] }));
城.楼('kezhan', '大井头客栈', 'inn', 34, 13, 6, 4, 2, 砖(4, { floorHeight: 1.95, features: ['sign'] }));
城.楼('zahuo', '唐山杂货铺', 'shop', 41, 13, 6, 4, 1, 砖(1, { floorHeight: 2.3 }));
// 大街南边，门朝沙滩，都是一层
城.楼('lupi', '鹿皮行', 'warehouse', 3, 23, 5, 4, 1, 篾(6, { ridge: 'x' }));
城.楼('jiuliao', '海口酒寮', 'tavern', 11, 23, 5, 4, 1, 草(7));
城.楼('haifang', '海防厅', 'harbor', 21, 23, 6, 4, 1, 砖(13, { roof: 'hip', floorHeight: 2.3 }));
城.楼('zhu-2', null, 'house', 34, 23, 4, 4, 1, 草(9));
城.楼('chuanliao', '船寮', 'shipyard', 39, 25, 5, 4, 1, 篾(12, { floorHeight: 2.4 }));
城.楼('chikan', '赤嵌楼', 'landmark', 48, 23, 7, 5, 2, 荷(1, { floorHeight: 2 }));
城.楼('anping', '安平旧城', 'landmark', 4, 43, 5, 4, 1, 荷(2, { floorHeight: 2.4 }));

// ---------------- 船 ----------------
城.船('fuchuan-1', 45.5, 46.2, 15, 4.8, 'junk', { label: '泉州来的福船' }).船('fuchuan-2', 28.5, 47, 13, 4.2, 'junk', { sails: 'set', label: '往苏州去的糖船' });
城.船('fa-1', 24.8, 38.4, 7.5, 2.6, 'raft', { label: '竹筏' }).船('fa-2', 11.6, 37.8, 7, 2.4, 'raft', { label: '竹筏' }).船('fa-3', 39, 41.4, 7.5, 2.6, 'raft', { label: '载糖的竹筏' });
城.船('shan-1', 21.4, 41, 5.5, 1.8, 'sampan', { heading: 'z' }).船('shan-2', 32, 40, 5.5, 1.8, 'sampan').船('shan-3', 47, 38.4, 5.5, 1.8, 'sampan').船('shan-4', 9.4, 40.4, 5, 1.7, 'sampan')
  .船('yu-1', 54, 40.6, 6.5, 2.1, 'fishing', { sails: 'set' });

// ---------------- 摆设：占了的格子不许再放，撞上就报出来 ----------------
const 格 = (x, z) => `${x},${z}`, 占 = new Set(城.stairs.map((s) => 格(s.x, s.z)));
for (const b of 城.buildings) {
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) 占.add(格(x, z));
  const 门 = b.x + Math.floor((b.w - 1) / 2), 空 = b.kind === 'house' || b.kind === 'landmark' ? 2 : 4; for (let i = 0; i < 空; i++) for (const j of i < 2 ? [-1, 0, 1] : [0]) 占.add(格(门 + j, b.z + b.d + i));
}
for (const s of 城.stairs) for (const d of [-1, 1]) 占.add(格(s.x, s.z + d));
const 摆 = (type, 们, o = {}, 长 = 1) => { for (const [x, z, 外 = {}] of 们) { const 格们 = Array.from({ length: 长 }, (_, i) => [x + i, z]); if (格们.some(([a, b]) => 占.has(格(a, b)) || (城.地面[b]?.[a] ?? '~') === '~')) { console.warn(`没摆：${type} ${x},${z}`); continue; } for (const [a, b] of 格们) 占.add(格(a, b)); 城.摆(type, x, z, { ...o, ...外 }); } };
const 摊 = (们, 前缀) => { const 好 = 们.filter(([x, z]) => { const 行 = !占.has(格(x, z)) && !占.has(格(x + 1, z)); if (!行) console.warn(`没摆：摊子 ${x},${z}`); return 行; }); for (const [x, z] of 好) 占.add(格(x, z)).add(格(x + 1, z)); 城.摊们(好, 前缀); };
摊([[20, 20, 'red'], [26, 20, 'blue'], [41, 21, 'green']], 'jie'); 摊([[22, 31, 'blue'], [33, 30, 'red']], 'an'); 摊([[27, 11, 'green']], 'miao');
const 榕 = 0, 竹 = 1, 橘 = 2, 蕉 = 5, 红树 = 8, 槟榔 = 12; // chinese 样式的树种；红树、槟榔是各样式共用的
// 甘蔗：北头还没砍的一片，密得走不进去；南边几垄已经砍倒，正在捆。树都贴着北边沿或楼的侧面，才不挡路
摆('tree', [[0, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]], [1, [0, 1, 2, 3, 6, 7, 8, 9, 12, 13]], [2, [1, 2, 8]]].flatMap(([z, 们]) => 们.map((x) => [x, z])), { variant: 竹 });
摆('tree', [[23, 4], [38, 1]], { variant: 榕 });
摆('tree', [[49, 0], [54, 0], [55, 0], [56, 0], [57, 0]], { variant: 竹 });
摆('tree', [[16, 2], [55, 1], [38, 12], [38, 23], [55, 23], [46, 12], [56, 23], [49, 28], [54, 28], [9, 43]], { variant: 蕉 });
摆('tree', [[24, 5], [51, 12], [36, 1], [40, 1], [47, 22], [55, 30], [0, 22], [57, 23], [12, 44]], { variant: 槟榔 });
摆('tree', [[47, 27], [47, 23]], { variant: 橘 });
摆('tree', [[0, 42], [57, 34], [10, 43], [12, 43]], { variant: 红树 });
摆('lantern', [[28, 8], [32, 8], [25, 12], [35, 12], [7, 17], [2, 21], [14, 18], [21, 18], [28, 18], [33, 17], [41, 18], [46, 18], [10, 28], [20, 26], [27, 27], [33, 27], [38, 28], [47, 30], [15, 31], [24, 31], [17, 35], [17, 40]]);
// 糖廍前的院子：甘蔗堆、沥糖的陶漏
摆('well', [[6, 19], [33, 20], [40, 10]]);
摆('jars', [[8, 18], [8, 19], [9, 19], [12, 18], [12, 19], [13, 19], [21, 17], [46, 17], [10, 27], [15, 27]]);
摆('cargo-pile', [[4, 4], [8, 5], [12, 3], [1, 18], [1, 19], [2, 19], [16, 31], [23, 32], [34, 31], [27, 31]]);
摆('crate', [[14, 30], [28, 31], [40, 17]], { stack: 2 }); 摆('crate', [[35, 31], [27, 22]]); 摆('barrel', [[27, 24], [37, 28], [21, 22]]); 摆('spice-baskets', [[47, 18], [22, 18]]);
// 牛车下到滩上接货；鹿皮晾在架子上；船寮前的小船
摆('handcart', [[26, 34], [28, 34, { rot: 270 }], [31, 35], [5, 18, { rot: 90 }], [16, 20, { rot: 90 }], [24, 22, { rot: 90 }]]);
摆('fish-rack', [[2, 28], [7, 28], [1, 26], [1, 24]], {}, 2); 摆('net-rack', [[45, 30], [11, 29]], {}, 2); 摆('beached-canoe', [[42, 33], [38, 34]], {}, 3);
摆('bollard', [[19, 38], [19, 34]]); 摆('rope-anchor', [[44, 34]]);
城.拉('qi-1', 'bunting', [28, 14], [32, 14], 3.2).拉('yi-1', 'laundry-line', [18, 6], [21, 6], 2.3).拉('yi-2', 'laundry-line', [50, 6], [53, 6], 2.3);

// ---------------- 人 ----------------
城.泊(18, 41).生(18.5, 33.5);
城.信('xin-quanzhou', '泉州来的船主', 16, 29, 'min-gentry', { palette: 'plum' }).信('xin-suzhou', '苏州来买糖的客商', 21, 29, 'min-gentry', { palette: 'teal' });
城.块('matou', '栈桥码头', ['quay', 'work'], [[14, 29, 10, 3], [17, 32, 3, 8]]).块('tan', '卸货的沙滩', ['quay', 'work'], [[24, 30, 14, 5]]).块('yuwen', '鱼塭和盐埕', ['work'], [[2, 29, 11, 2], [7, 31, 1, 6]])
  .块('dajie', '大街', ['street', 'market'], [[14, 19, 32, 3]]).块('tangyuan', '糖廍前', ['work', 'street'], [[1, 18, 12, 4]]).块('zhetian', '甘蔗田', ['work', 'garden'], [[0, 3, 15, 5]])
  .块('miaocheng', '天妃宫庙埕', ['plaza', 'religious'], [[25, 10, 11, 3]]).块('piqian', '鹿皮行门前', ['work', 'street'], [[2, 27, 8, 3]]).块('cunzi', '竹屋人家', ['residential'], [[37, 8, 15, 3], [46, 5, 8, 3]])
  .块('chikanxia', '赤嵌楼下', ['military', 'garden'], [[47, 28, 10, 4]]).块('anping', '安平沙洲', ['military', 'quay'], [[1, 47, 11, 2], [2, 38, 2, 5]]);
城.点('mo', 'work', '看石磨', 4, 18).点('lou', 'work', '沥糖', 10, 19).点('kan-zhe', 'work', '砍甘蔗', 5, 3).点('kan-zhe-2', 'work', '捆甘蔗', 10, 4).点('pi', 'work', '晾鹿皮', 9, 29).点('yan', 'work', '耙盐', 7, 33).点('bu', 'work', '补船', 41, 34)
  .点('shui', 'fetch-water', '大井打水', 33, 21, { facing: 'up' }).点('bai', 'pray', '拜妈祖', 30, 8, { facing: 'up' }).点('kan', 'look-out', '望对岸的船', 19, 39).点('shou', 'guard', '查船牌', 24, 29);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 卖 = (zone) => [{ when: '*', do: 'work', zone }], 巡 = (zone) => [{ when: '*', do: 'patrol', zone }], 搬 = (from, to, item, zone) => [{ when: 'day', do: 'carry', from, to, item }, 逛(zone)];
城.群('zhenong', 'min-porter', 'zhetian', 数(1, 1, 0, 0), 搬('zone:zhetian', 'door:tangbu', 'sack', 'zhetian')).群('tanggong', 'min-townsman', 'tangyuan', 数(1, 2, 1, 0), [{ when: 'day', do: 'work', zone: 'tangyuan' }, 逛('tangyuan')])
  .群('tuiche', 'min-porter', 'tan', 数(1, 2, 1, 0), 搬('zone:tan', 'door:zahuo', 'crate', 'tan')).群('tiaotang', 'min-porter', 'matou', 数(1, 2, 1, 0), 搬('door:tangbu', 'zone:matou', 'sack', 'matou'))
  .群('chuangong', 'min-sailor', 'matou', 数(2, 2, 2, 1)).群('yanding', 'min-porter', 'yuwen', 数(1, 1, 0, 0), [{ when: 'day', do: 'work', zone: 'yuwen' }, 逛('yuwen')])
  .群('xiaofan', 'min-vendor', 'dajie', 数(1, 3, 2, 0), 卖('dajie')).群('xiaofan-2', 'min-vendor', 'matou', 数(0, 1, 1, 0), 卖('matou')).群('xiaofan-3', 'min-vendor', 'tan', 数(0, 1, 0, 0), 卖('tan')).群('xiaofan-4', 'min-vendor', 'miaocheng', 数(0, 1, 1, 0), 卖('miaocheng'))
  .群('jieren', 'min-townsman', 'dajie', 数(1, 2, 2, 1)).群('furen', 'min-woman', 'dajie', 数(1, 1, 1, 0)).群('xiangke', 'min-woman', 'miaocheng', 数(1, 1, 1, 0)).群('haizi', 'min-child', 'miaocheng', 数(0, 2, 1, 0)).群('dongjia', 'min-gentry', 'dajie', 数(0, 1, 1, 0))
  .群('pijiang', 'min-townsman', 'piqian', 数(0, 1, 0, 0), [{ when: 'day', do: 'work', zone: 'piqian' }, 逛('piqian')]).群('cunfu', 'min-woman', 'cunzi', 数(1, 1, 1, 0)).群('chaiyi', 'min-runner', 'matou', 数(0, 1, 1, 0), 巡('matou')).群('xunding', 'min-runner', 'anping', 数(0, 1, 1, 1), 巡('anping')).群('gengfu', 'min-watchman', 'dajie', 数(1, 0, 1, 1), 巡('dajie'))
  .群('gou', 'dog', 'tangyuan', 数(1, 1, 1, 1)).群('ou', 'gull', 'tan', 数(1, 2, 0, 0));

// ---------------- 自己先数一遍：样样要小于福州（3584 格、20 栋、168 件、26 盏、35 人），大于广州（2484 格、14 栋、130 件、17 盏、22 人） ----------------
const 灯 = 城.props.filter((p) => p.type === 'lantern').length, 人 = 城.population.reduce((和, 群) => 和 + 群.count.day, 0);
console.log(`面积 ${宽 * 深}，楼 ${城.buildings.length}，摆设 ${城.props.length}，灯 ${灯}，白天的人 ${人}`);
for (const [样, 几, 少, 多] of [['面积', 宽 * 深, 2800, 3000], ['楼', 城.buildings.length, 17, 17], ['摆设', 城.props.length, 148, 155], ['灯', 灯, 21, 23], ['白天的人', 人, 27, 30]]) if (几 < 少 || 几 > 多) console.warn(`${样} ${几} 不在 ${少}–${多} 里`);
城.写();
