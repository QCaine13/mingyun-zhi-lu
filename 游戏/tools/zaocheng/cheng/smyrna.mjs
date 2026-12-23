// 士麦那（1700 年前后）：地震以后重盖的海湾商港，领事们住在水边的法兰克街。运行：node tools/zaocheng/cheng/smyrna.mjs
// 奥斯曼势力的近港，处处要比君士坦丁堡小一圈（tests/shili.test.ts 会量）。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 68, 深 = 64, 岸 = 46;
const 城 = 开城({
  id: 'smyrna', 名: '士麦那', 样式: 'ottoman', 宽, 深, 底: 4, 地: 'c', 边: { south: 'water' },
  说明:
    '1700 年前后的士麦那，今天的伊兹密尔（合成布局，凭一般知识）。1688 年 7 月一场大地震和火灾毁了大半座城，这时已经重新盖好。图的南 = 真实的西，也就是海湾。西边水边一排是法兰克街：荷兰、英国、法国的领事各住一栋，门口就能装船。中间是海关和一小片内港，守着内港口的是港口堡；背后是石头大驿站、希萨尔清真寺和有顶市场。东北坡上是土耳其人的街坊，坡顶是帕戈斯山的老城堡。一条小河从城后面流过，西北角是商队桥，波斯的丝由骆驼从这里驮来。为了好玩挪过、缩过的：老城堡真的在更高更远的山上，商队桥在城外；领事馆的旗比真的显眼。',
});

// ---------------- 地 ----------------
城.铺(0, 岸, 宽, 深 - 岸, '~').铺(0, 36, 宽, 10, 'Q');
城.铺(48, 38, 8, 8, '~'); // 内港
城.铺(0, 0, 13, 12, 'g').铺(0, 5, 40, 3, 'e').铺(26, 0, 14, 4, 'g').铺(13, 8, 27, 4, 'g'); // 商队路和墓园
城.铺(4, 0, 3, 12, '~').铺(0, 9, 40, 3, '~').铺(3, 5, 5, 3, 'f').铺(15, 8, 3, 5, 'f').铺(29, 8, 2, 5, 'f'); // 小河从城后面流过，三座桥；最西那座是商队桥
// 东北坡：一层坡地 10 级，坡顶 16 级
城.铺(40, 0, 28, 13, 'e').抬(40, 0, 28, 13, 10).铺(41, 6, 26, 5, 'c').铺(52, 0, 16, 6, 'g').抬(52, 0, 16, 6, 16);
const 上 = (x, n, 坎, 低) => { for (let j = 0; j < 3; j++) { 城.铺(x, 坎 + 2 - j, n, 1, 'f').抬(x, 坎 + 2 - j, n, 1, 低 + 2 * j); for (let i = 0; i < n; i++) 城.阶(x + i, 坎 + 2 - j, { height: 0.5 }); } };
上(43, 3, 13, 4); 上(57, 3, 6, 10);
城.铺(35, 20, 8, 7, 'f').铺(17, 17, 12, 5, 'f'); // 清真寺和驿站前
城.铺(11, 岸, 3, 7, 'Q').抬(11, 岸, 3, 7, 4).铺(33, 岸, 3, 7, 'Q').抬(33, 岸, 3, 7, 4);

// ---------------- 楼 ----------------
const 木 = (variant, o = {}) => ({ roof: 'hip', wall: 'timber', floorHeight: 2.4, variant, ...o });
let 号 = 0; const 宅 = (x, z, w, d, f, v, o = {}) => 城.楼(`zhai-${++号}`, null, 'house', x, z, w, d, f, 木(v, o));
宅(8, 0, 4, 4, 2, 1); 
城.楼('shengtang', '圣福蒂尼教堂', 'temple', 15, 0, 6, 4, 1, { style: 'italian', wall: 'whitewash', floorHeight: 3.6, features: ['belltower'], variant: 1 });
城.楼('lingmu', '圆顶陵墓', 'landmark', 30, 0, 3, 3, 1, { roof: 'dome', roofTile: 'plastered', wall: 'stone', floorHeight: 2.8, variant: 1 });
宅(41, 0, 4, 4, 2, 0); 宅(46, 0, 5, 4, 1, 2, { wall: 'plaster' });
城.楼('laobao', '山上的老城堡', 'landmark', 54, 0, 10, 5, 2, { roof: 'flat', wall: 'stone', floorHeight: 2.6, features: ['crenellated'], variant: 1 });
// 驿站这一排
宅(2, 13, 4, 4, 2, 5); 
城.楼('yancao', '烟草铺', 'shop', 8, 13, 5, 4, 1, 木(2, { wall: 'plaster', features: ['sign'] }));
城.楼('kezhan', '大维齐尔驿站', 'inn', 18, 12, 10, 5, 1, { roof: 'dome', roofTile: 'plastered', wall: 'stone', floorHeight: 2.8, features: ['chimney', 'sign'], variant: 1 });
城.楼('sihang', '波斯丝行', 'shop', 31, 23, 5, 4, 1, 木(1, { features: ['sign'] }));
宅(48, 13, 4, 4, 1, 6); 
城.楼('tiejiang', '铜铁匠街', 'shop', 53, 13, 5, 4, 1, 木(3, { wall: 'stone', features: ['sign', 'chimney'] }));
宅(61, 13, 5, 4, 1, 4, { wall: 'plaster' });
// 市集这一排
城.铺(0, 22, 7, 6, 'g'); // 街坊的菜园和井

城.楼('shangguan', '法兰克洋货铺', 'shop', 12, 23, 5, 4, 1, 木(8, { wall: 'whitewash', features: ['sign'] }));
城.楼('buhang', '呢绒羊毛行', 'shop', 21, 23, 5, 4, 1, 木(5, { wall: 'plaster', features: ['sign'] }));
城.楼('qingzhensi', '希萨尔清真寺', 'temple', 34, 13, 8, 7, 2, { roof: 'dome', roofTile: 'plastered', wall: 'stone', floorHeight: 2.6, features: ['belltower'], variant: 2 });
城.楼('kafeiguan', '橄榄树咖啡馆', 'tavern', 46, 23, 5, 4, 1, 木(5, { features: ['sign'] }));
城.楼('shichang', null, 'market', 53, 23, 8, 4, 1, { roof: 'flat', wall: 'stone', floorHeight: 2.8, features: ['arcade'], variant: 2 });
// 水边这一排：法兰克街、粮果行、海关、内港
城.楼('heling', '荷兰领事馆', 'harbor', 1, 32, 5, 4, 2, 木(2, { wall: 'whitewash', floorHeight: 2.1 }));
城.楼('yingling', '英国领事馆', 'harbor', 7, 32, 5, 4, 2, 木(1, { wall: 'plaster', floorHeight: 2.1 }));
城.楼('faling', '法国领事馆', 'harbor', 16, 32, 5, 4, 2, 木(3, { wall: 'plaster', floorHeight: 2.1 }));
城.楼('liangguo', '粮果行', 'market', 24, 32, 6, 4, 1, 木(1, { floorHeight: 2.8 }));
城.楼('haiguan', '海关', 'harbor', 36, 32, 6, 4, 1, 木(2, { wall: 'stone', floorHeight: 2.7 }));
城.楼('gangbao', '港口堡', 'landmark', 58, 34, 7, 6, 1, { roof: 'flat', wall: 'stone', floorHeight: 3.4, features: ['crenellated'], variant: 2 });

// ---------------- 船 ----------------
城.船('he-1', 22.5, 56.5, 19, 5.4, 'fluyt', { label: '荷兰来的大船' }).船('ying-1', 49, 59, 17, 5, 'caravel', { label: '英国公司的船' }).船('yi-1', 24, 49, 11, 3.2, 'tartana', { label: '里窝那来的塔坦船' })
  .船('fan-1', 42.5, 52.6, 12, 3.6, 'caravel', { label: '往君士坦丁堡运粮的船' }).船('fan-2', 5.5, 58.5, 9, 3, 'caravel', { sails: 'set' }).船('yu-1', 5, 48.6, 7, 2.2, 'fishing').船('yu-2', 62.5, 48.8, 7, 2.2, 'fishing').船('yu-3', 62, 54, 7, 2.2, 'fishing', { sails: 'set' })
  .船('ting-1', 51.5, 40, 5, 1.4, 'skiff').船('ting-2', 51, 44.6, 5, 1.4, 'skiff').船('ting-3', 39.5, 48, 5, 1.4, 'skiff').船('ting-4', 16.8, 47.8, 5, 1.4, 'skiff');

// ---------------- 摆设：占了的格子不许再放，撞上就报出来 ----------------
const 格 = (x, z) => `${x},${z}`, 占 = new Set(城.stairs.map((s) => 格(s.x, s.z)));
for (const b of 城.buildings) {
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) 占.add(格(x, z));
  const 门 = b.x + Math.floor((b.w - 1) / 2), 空 = b.kind === 'house' || b.kind === 'landmark' ? 2 : 4; for (let i = 0; i < 空; i++) for (const j of i < 2 ? [-1, 0, 1] : [0]) 占.add(格(门 + j, b.z + b.d + i));
}
for (const s of 城.stairs) for (const d of [-1, 1]) 占.add(格(s.x, s.z + d));
const 摆 = (type, 们, o = {}) => { for (const [x, z, 外 = {}] of 们) { if (占.has(格(x, z)) || 城.地面[z]?.[x] === '~') { console.warn(`没摆：${type} ${x},${z}`); continue; } 占.add(格(x, z)); 城.摆(type, x, z, { ...o, ...外 }); } };
const 摊 = (们, 前缀) => { const 好 = 们.filter(([x, z]) => { const 行 = !占.has(格(x, z)) && !占.has(格(x + 1, z)); if (!行) console.warn(`没摆：摊子 ${x},${z}`); return 行; }); for (const [x, z] of 好) 占.add(格(x, z)).add(格(x + 1, z)); 城.摊们(好, 前缀); };
摊([[53, 28, 'red'], [58, 29, 'green'], [63, 28, 'blue'], [26, 28, 'green'], [44, 29, 'red']], 'shi');
摊([[15, 22, 'red'], [29, 22, 'blue'], [59, 19, 'green'], [49, 19, 'red']], 'jie');
摊([[22, 38, 'red'], [31, 38, 'green'], [43, 39, 'blue']], 'an');
摊([[47, 7, 'green'], [63, 9, 'red']], 'po');
摆('fountain', [[38, 24], [45, 20], [51, 8]]); 摆('well', [[14, 14], [3, 24], [65, 20], [16, 29]]);
// 柏树（墓园和寺边）、橄榄、梧桐、伞松
摆('tree', [[27, 1], [28, 3], [34, 1], [35, 3], [37, 1], [38, 3], [26, 3], [33, 0], [38, 0], [22, 0], [13, 0], [66, 0], [65, 0], [52, 0], [53, 0], [24, 0], [28, 0]], { variant: 3 });
摆('tree', [[1, 0], [2, 0], [0, 12], [40, 0], [45, 0], [67, 6], [3, 0]], { variant: 2 });
摆('tree', [[31, 12]], { variant: 0 }); 摆('tree', [[67, 8], [23, 0]], { variant: 4 });
摆('lantern', [[8, 4 + 4], [16, 8], [28, 7], [38, 7], [45, 6], [55, 8], [64, 7], [7, 18], [16, 18], [29, 18], [44, 22], [46, 18], [58, 18], [66, 18],
  [8, 30], [17, 28], [6, 24], [25, 29], [32, 29], [43, 29], [52, 29], [60, 30], [66, 31], [2, 41], [9, 41], [16, 41], [23, 41], [30, 41], [37, 41], [45, 41], [57, 42], [66, 42], [11, 51], [35, 51]]);
摆('bollard', [[2, 45], [6, 45], [10, 45], [17, 45], [21, 45], [26, 45], [31, 45], [38, 45], [42, 45], [46, 45], [57, 45], [62, 45], [13, 49], [33, 49], [13, 52], [47, 40]]);
摆('cargo-pile', [[4, 40], [6, 41], [13, 40], [19, 40], [20, 40], [29, 41], [40, 41], [44, 36], [53, 37], [55, 36], [21, 20], [26, 20], [29, 21], [2, 19], [11, 7], [13, 7], [1, 6]]);
摆('crate', [[5, 40], [14, 41], [41, 41], [54, 37], [20, 20], [64, 19], [18, 29]], { stack: 2 });
摆('crate', [[3, 40], [7, 41], [21, 41], [29, 41], [39, 41], [45, 36], [52, 19], [61, 29], [19, 30], [31, 28], [45, 10], [12, 8]]);
摆('barrel', [[24, 40], [25, 40], [25, 41], [32, 37], [31, 33], [31, 34], [1, 31], [2, 31], [5, 31], [8, 31], [9, 31], [17, 31], [18, 31], [25, 31], [26, 31], [40, 31], [43, 33], [54, 33], [18, 25], [10, 25], [9, 25], [50, 34], [47, 33]]);
摆('jars', [[23, 33], [23, 34], [2, 26], [3, 26], [5, 26], [1, 24], [30, 33], [51, 24], [51, 25], [45, 24], [42, 20], [16, 14], [16, 15], [36, 25], [36, 26], [59, 14], [59, 15], [46, 5], [40, 8], [52, 8 + 2], [54, 30], [64, 25]]);
摆('spice-baskets', [[22, 37], [34, 38], [59, 30], [62, 30], [52, 27], [28, 28], [40, 29], [16, 19 + 1], [30, 20], [50, 30], [57, 19], [48, 8]]);
摆('rope-anchor', [[8, 42], [23, 44], [36, 42], [60, 42]]); 摆('fish-rack', [[1, 38 + 1], [66, 38]]); 摆('net-rack', [[1, 42], [65, 41]]);
摆('handcart', [[5, 23], [44, 31], [54, 20], [10, 20], [26, 31]]); 摆('cannon', [[59, 42], [63, 41], [57, 40]]); 摆('treadwheel-crane', [[31, 40]]);
城.拉('qi-1', 'bunting', [47, 29], [52, 29]).拉('qi-2', 'bunting', [17, 30], [25, 30]).拉('yi-a', 'laundry-line', [41, 9], [46, 9], 2.4).拉('yi-b', 'laundry-line', [60, 20], [64, 20], 2.4);
const 火 = (id, building, t, h = 2.1) => 城.props.push({ id, type: 'wall-torch', attach: { building, side: 'south', t, h } });
火('huo-1', 'haiguan', 0.12); 火('huo-2', 'gangbao', 0.2); 火('huo-3', 'kezhan', 0.1);

// ---------------- 人 ----------------
城.泊(12, 51).生(12.5, 43.5);
城.信('xin-constantinople', '君士坦丁堡来的粮官', 16, 38, 'ot-merchant').信('xin-livorno', '里窝那来的珊瑚商人', 7, 39, 'it-gentleman', { palette: 'plum' });
城.块('matou', '法兰克街码头', ['quay', 'work'], [[1, 38, 21, 6]]).块('dongmatou', '海关码头', ['quay', 'work', 'official'], [[23, 39, 23, 6]]).块('neigang', '内港', ['quay', 'work'], [[44, 36, 13, 2]])
  .块('hangjie', '行家街', ['street', 'market'], [[1, 28, 30, 3]]).块('shiji', '市场口', ['market', 'plaza'], [[44, 28, 22, 3]]).块('yizhan', '驿站前', ['plaza', 'street'], [[14, 18, 17, 4]])
  .块('siqian', '清真寺前', ['plaza', 'religious'], [[36, 21, 8, 6]]).块('dongjie', '铜匠街', ['street', 'market'], [[45, 18, 21, 4]]).块('shangdui', '商队桥头', ['gate', 'work'], [[8, 5, 31, 3]]).块('poshang', '坡上街坊', ['street', 'residential'], [[41, 5, 10, 6], [52, 9, 14, 2]]);
城.点('jiao', 'work', '踩吊车', 33, 40).点('bao', 'guard', '守港口堡', 61, 42).点('cheng', 'work', '称丝', 36, 28).点('dao', 'pray', '在寺前祷告', 39, 23).点('shui', 'fetch-water', '打水', 45, 21).点('kan', 'look-out', '望海湾', 65, 8);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 卖 = (zone) => [{ when: '*', do: 'work', zone }], 巡 = (zone) => [{ when: '*', do: 'patrol', zone }];
城.群('fu-1', 'ot-porter', 'matou', 数(1, 5, 2, 0), [{ when: 'day', do: 'carry', from: 'door:liangguo', to: 'zone:matou', item: 'sack' }, 逛('matou')]).群('fu-2', 'ot-porter', 'dongmatou', 数(1, 4, 1, 0), [{ when: 'day', do: 'carry', from: 'door:haiguan', to: 'zone:dongmatou', item: 'crate' }, 逛('dongmatou')])
  .群('shui-1', 'ot-sailor', 'dongmatou', 数(1, 3, 2, 1)).群('shui-2', ['nl-sailor', 'en-sailor', 'it-sailor'], 'matou', 数(1, 4, 3, 1)).群('shui-3', 'ot-sailor', 'neigang', 数(1, 2, 1, 1))
  .群('yang-1', ['nl-gentleman', 'en-gentleman', 'it-gentleman'], 'matou', 数(0, 3, 2, 0)).群('yang-2', 'it-gentleman', 'hangjie', 数(0, 2, 1, 0))
  .群('tuofu', 'sy-bedouin', 'shangdui', 数(1, 2, 1, 1)).群('tuo', 'camel', 'shangdui', 数(2, 4, 3, 2)).群('tuo-2', 'camel', 'yizhan', 数(0, 1, 1, 0))
  .群('shang-1', 'ot-merchant', 'yizhan', 数(1, 3, 2, 0)).群('shang-2', 'ot-merchant', 'shiji', 数(0, 2, 1, 0)).群('fan-1', 'ot-vendor', 'shiji', 数(1, 4, 2, 0), 卖('shiji')).群('fan-2', 'ot-vendor', 'dongjie', 数(0, 2, 1, 0), 卖('dongjie'))
  .群('fu-3', 'ot-woman', 'poshang', 数(1, 2, 1, 0)).群('fu-4', 'ot-woman', 'shiji', 数(0, 2, 1, 0)).群('min-1', 'ot-townsman', 'siqian', 数(1, 3, 2, 0)).群('min-2', 'ot-townsman', 'hangjie', 数(1, 3, 2, 0)).群('min-3', 'ot-townsman', 'dongjie', 数(1, 2, 1, 0))
  .群('hai', 'ot-child', 'poshang', 数(0, 2, 1, 0)).群('bing-1', 'ot-janissary', 'dongmatou', 数(1, 1, 1, 1), 巡('dongmatou')).群('bing-2', 'ot-janissary', 'shiji', 数(0, 1, 1, 1), 巡('shiji'))
  .群('gou', 'dog', 'dongjie', 数(1, 1, 1, 1)).群('ge', 'pigeon', 'siqian', 数(1, 2, 1, 0)).群('ou', 'gull', 'matou', 数(1, 1, 0, 0));
城.写();
