// 扎达尔（1700 年前后）：半岛上的石头小城，威尼斯在达尔马提亚的首府。运行：node tools/zaocheng/cheng/zadar.mjs
// 威尼斯势力的近港，处处要比威尼斯小一圈：图 60×54，楼 21 栋（tests/shili.test.ts 会量）。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 60, 深 = 54, 岸 = 42;
const 城 = 开城({
  id: 'zadar', 名: '扎达尔', 样式: 'italian', 宽, 深, 底: 4, 地: 'c', 边: { south: 'water', east: 'water' },
  说明:
    '1700 年前后的扎达尔，那时归威尼斯，是达尔马提亚总督驻的地方（合成布局，凭一般知识）。图的南 = 真实的东北：南边是半岛背后的港湾，东边是半岛的尖。西边是陆门和一段城墙，门里是五口井的广场和上尉塔；东头是罗马广场的旧址，留着一根石柱，旁边是圆的圣多纳图教堂和大教堂。大教堂的钟楼十五世纪只盖了下面一截，到十九世纪末才盖完，所以画成矮矮的一截。真的城墙绕整个半岛一圈，这里只画了陆门这边，别处会挡住街；港口的海门、海上的岛都没有画。陆门外赶骡子的是内地来的山民，带羊毛、铁器来换盐和布。',
});

// ---------------- 地 ----------------
城.铺(0, 岸, 宽, 深 - 岸, '~').铺(55, 0, 5, 深, '~');
城.铺(8, 35, 47, 7, 'Q').铺(53, 0, 2, 35, 'Q');
城.铺(0, 0, 6, 岸, 'g').铺(6, 34, 2, 8, 's').铺(0, 38, 6, 4, 's').铺(1, 23, 5, 3, 'e').铺(1, 26, 4, 5, 'e'); // 陆门外
城.铺(9, 9, 14, 7, 'f').铺(31, 9, 22, 8, 'f').铺(33, 11, 14, 4, 'p'); // 五井广场、罗马广场
城.铺(7, 24, 46, 3, 'f'); // 横街
城.铺(27, 岸, 3, 7, 'Q').铺(43, 岸, 3, 5, 'Q');

// ---------------- 楼 ----------------
const 灰 = (variant, o = {}) => ({ roof: 'hip', wall: 'plaster', floorHeight: 2.3, variant, ...o }), 石 = (variant, o = {}) => 灰(variant, { wall: 'stone', ...o }), 白 = (variant, o = {}) => 灰(variant, { wall: 'whitewash', ...o });
城.一排('bei', 0, [[8, 4, 5, 3, 石(2)], [12, 4, 5, 3, 灰(5)], [28, 4, 5, 2, 石(6)]]);
城.楼('keerxiewan', '圣克尔舍万教堂', 'temple', 19, 0, 6, 7, 1, { wall: 'stone', floorHeight: 4, features: ['belltower'], variant: 2 });
城.楼('yuantang', '圣多纳图圆教堂', 'landmark', 34, 1, 6, 6, 4, { style: 'ottoman', roof: 'hip', wall: 'stone', floorHeight: 2, variant: 1 });
城.楼('datang', '圣阿纳斯塔西娅大教堂', 'temple', 42, 0, 7, 8, 1, { wall: 'stone', floorHeight: 4.6, features: ['arcade'], variant: 6 });
城.楼('banzhong', '没盖完的钟楼', 'landmark', 50, 3, 3, 3, 2, { roof: 'flat', roofTile: 'plastered', wall: 'stone', floorHeight: 2.8, variant: 2 });
城.楼('shangwei', '上尉塔', 'landmark', 24, 10, 3, 3, 4, { roof: 'flat', roofTile: 'plastered', wall: 'stone', floorHeight: 2, features: ['crenellated'], variant: 1 });
城.楼('shizhu', '罗马石柱', 'landmark', 36, 12, 1, 1, 3, { roof: 'flat', wall: 'stone', variant: 1 });
城.楼('buhang', '羊毛布行', 'shop', 9, 19, 5, 4, 1, 灰(9, { floorHeight: 2.7 }));
城.楼('zhu-1', null, 'house', 16, 19, 4, 4, 1, 石(12));
城.楼('zongdu', '总督府', 'palace', 23, 18, 8, 5, 2, { roof: 'hip', wall: 'stone', floorHeight: 2.4, features: ['balcony'], variant: 6 });
城.楼('daopu', '刀铁铺', 'shop', 41, 19, 5, 4, 1, 石(2, { floorHeight: 2.6, features: ['chimney'] }));
城.一排('dong', 19, [[34, 4, 4, 1, 灰(7, { floorHeight: 2.6 })], [48, 4, 4, 1, 白(4, { floorHeight: 2.5 })]]);
城.楼('yancang', '盐仓', 'warehouse', 9, 29, 8, 4, 1, { roof: 'gable', wall: 'stone', floorHeight: 3, variant: 2 });
城.楼('jiuliang', '酒粮铺', 'shop', 20, 29, 5, 4, 1, 白(10, { floorHeight: 2.6 }));
城.楼('haiguan', '海关', 'harbor', 28, 29, 5, 4, 1, { roof: 'hip', wall: 'stone', floorHeight: 2.8, features: ['arcade'], variant: 2 });
城.楼('kezhan', '五井客栈', 'inn', 36, 29, 6, 4, 1, 灰(1, { floorHeight: 2.8 }));
城.楼('jiuguan', '无花果酒馆', 'tavern', 43, 29, 4, 4, 1, 白(3, { floorHeight: 2.6 }));
城.楼('zhu-2', null, 'house', 49, 29, 4, 4, 1, 石(8, { floorHeight: 2.5 }));
for (let z = 15; z <= 33; z++) 城.摆([15, 21, 27, 33].includes(z) ? 'tower' : z >= 23 && z <= 25 ? 'gate' : 'wall', 6, z);

// ---------------- 船 ----------------
城.船('jiang-1', 15, 51.4, 18, 3.2, 'galley', { label: '威尼斯的桨帆船' }).船('yan-1', 19, 44.8, 12, 3.4, 'tartana', { label: '往威尼斯运盐的船' }).船('shang-1', 37, 50.4, 12, 3.8, 'caravel', { label: '科孚来的货船' })
  .船('dao-1', 36.4, 44.4, 9, 2.6, 'tartana', { label: '岛上来的小帆船' }).船('yu-1', 50, 44.4, 7, 2.2, 'fishing').船('yu-2', 11, 44.4, 5, 1.6, 'fishing').船('yu-3', 57.2, 20, 7, 2.2, 'fishing', { heading: 'z', sails: 'set' }).船('ting-1', 31.2, 47, 5, 1.6, 'skiff', { heading: 'z' }).船('ting-2', 57, 34, 5, 1.6, 'skiff', { heading: 'z' });

// ---------------- 摆设 ----------------
城.摆多('well', [[11, 12], [13, 12], [15, 12], [17, 12], [19, 12]]); // 五口井
城.摊们([[33, 10, 'red'], [48, 10, 'green'], [48, 14, 'blue'], [39, 15, 'red']], 'guang').摊们([[21, 37, 'red'], [40, 37, 'green']], 'an').摊们([[17, 25, 'green'], [48, 25, 'blue']], 'jie');
城.摆多('tree', [[1, 2], [3, 7], [1, 12], [4, 17], [2, 21], [2, 33], [4, 36]], { variant: 2 }).摆多('tree', [[4, 3], [0, 8], [3, 14], [5, 11], [0, 18], [0, 35], [18, 1], [26, 1], [33, 0]], { variant: 3 }).摆多('tree', [[10, 14], [21, 14]], { variant: 0 });
城.摆多('lantern', [[7, 7], [17, 7], [27, 7], [9, 10], [22, 10], [28, 12], [32, 16], [42, 16], [52, 9], [8, 17], [15, 23], [22, 24], [32, 23], [40, 23], [47, 23], [8, 27], [18, 28], [27, 28], [34, 28], [48, 28], [52, 27], [40, 35], [9, 36], [18, 35], [26, 35], [34, 35], [47, 35], [53, 35], [27, 45], [45, 45], [4, 25]]);
城.摆多('bollard', [[10, 41], [16, 41], [23, 41], [31, 41], [37, 41], [42, 41], [48, 41], [29, 46], [43, 45], [54, 12], [54, 24]]);
城.摆多('cargo-pile', [[11, 38], [12, 38], [13, 38], [16, 38], [17, 38], [33, 39], [47, 38], [48, 38], [50, 37], [2, 27], [3, 29], [18, 31], [27, 25]]);
城.摆多('crate', [[34, 39], [46, 38], [51, 38]], { stack: 2 }).摆多('crate', [[14, 39], [18, 39], [49, 39], [40, 20], [40, 21], [15, 20], [32, 20], [2, 28], [53, 31], [32, 39]]);
城.摆多('barrel', [[26, 30], [26, 31], [19, 31], [24, 37], [25, 37], [47, 31], [48, 31], [31, 37], [43, 39], [44, 39], [12, 5], [52, 22]]);
城.摆多('jars', [[25, 34], [19, 34], [48, 34], [14, 22], [33, 21], [47, 22], [18, 5], [27, 4], [32, 5], [41, 5], [53, 21], [54, 33]]);
城.摆多('spice-baskets', [[35, 10], [50, 12], [40, 17], [20, 26], [45, 26], [23, 38], [42, 38], [31, 14], [12, 24], [10, 17]]);
城.摆多('handcart', [[20, 23], [38, 26], [14, 36], [30, 39], [50, 25], [22, 17], [1, 24]]);
城.摆('net-rack', 51, 40).摆('net-rack', 11, 36).摆('fish-rack', 52, 36).摆('fish-rack', 7, 38).摆('beached-canoe', 3, 40).摆('rope-anchor', 20, 40).摆('rope-anchor', 39, 40).摆('treadwheel-crane', 24, 39).摆('cannon', 54, 39).摆('cannon', 53, 6);
城.拉('qi-1', 'bunting', [38, 10], [46, 10], 3.2).拉('qi-2', 'bunting', [24, 27], [33, 27], 3).拉('yi-1', 'laundry-line', [8, 6], [13, 6], 2.4).拉('yi-2', 'laundry-line', [28, 6], [32, 6], 2.4).拉('yi-3', 'laundry-line', [34, 24], [39, 24], 2.4);
const 挂 = (id, type, building, t, h) => 城.props.push({ id, type, attach: { building, side: 'south', t, h } });
挂('huo-1', 'wall-torch', 'yancang', 0.08, 2); 挂('huo-2', 'wall-torch', 'daopu', 0.08, 2); 挂('huo-3', 'wall-torch', 'zongdu', 0.1, 2.2); 挂('huo-4', 'wall-torch', 'kezhan', 0.06, 2);

// ---------------- 人 ----------------
城.泊(28, 48).生(28.5, 38.5);
城.信('xin-venice', '威尼斯来的盐务官', 22, 40, 'it-gentleman', { palette: 'plum' }).信('xin-corfu', '科孚来的船主', 35, 37, 'it-sailor', { palette: 'olive' });
城.块('matou-x', '盐码头', ['quay', 'work'], [[9, 35, 17, 6]]).块('matou-d', '东码头', ['quay', 'work'], [[31, 35, 22, 6]]).块('luoma', '罗马广场', ['plaza', 'religious', 'market'], [[32, 9, 20, 8]]).块('wujing', '五井广场', ['plaza', 'residential'], [[9, 10, 14, 6]])
  .块('hengjie', '横街', ['street', 'market'], [[8, 24, 45, 3]]).块('beijie', '北街', ['street', 'residential'], [[8, 6, 10, 3]]).块('menwai', '陆门外', ['gate', 'work'], [[1, 23, 4, 7]]).块('dongan', '东岸', ['quay'], [[53, 8, 2, 20]]).块('fuqian', '总督府前', ['official', 'street'], [[20, 25, 14, 2]]);
城.点('yan-1', 'work', '称盐', 15, 37).点('jiao', 'work', '踩吊车', 26, 39).点('bu', 'work', '补网', 50, 40).点('mai', 'work', '卸羊毛', 4, 28).点('shui', 'fetch-water', '打水', 13, 13).点('shui-2', 'fetch-water', '打水', 17, 13).点('shou', 'guard', '守陆门', 7, 26).点('dao', 'pray', '进大教堂前祷告', 45, 10).点('kan', 'look-out', '看海', 54, 14);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 卖 = (zone) => [{ when: '*', do: 'work', zone }];
城.群('fu-1', 'it-porter', 'matou-x', 数(2, 6, 2, 0), [{ when: 'day', do: 'carry', from: 'door:yancang', to: 'zone:matou-x', item: 'sack' }, 逛('matou-x')]).群('fu-2', 'it-porter', 'matou-d', 数(1, 4, 2, 0), [{ when: 'day', do: 'carry', from: 'zone:matou-d', to: 'door:jiuliang', item: 'barrel' }, 逛('matou-d')])
  .群('shui-1', 'it-sailor', 'matou-x', 数(1, 3, 2, 1)).群('shui-2', 'it-sailor', 'matou-d', 数(1, 4, 3, 1)).群('shan', 'it-townsman', 'menwai', 数(1, 3, 1, 0), 干('menwai')).群('luo', 'mule', 'menwai', 数(1, 2, 1, 0))
  .群('fan-1', 'it-vendor', 'luoma', 数(1, 4, 2, 0), 卖('luoma')).群('fan-2', 'it-vendor', 'matou-d', 数(0, 1, 1, 0), 卖('matou-d')).群('fan-3', 'it-vendor', 'hengjie', 数(0, 2, 1, 0), 卖('hengjie'))
  .群('shen-1', 'it-gentleman', 'luoma', 数(0, 3, 2, 0)).群('shen-2', 'it-gentleman', 'fuqian', 数(0, 3, 2, 0), 聊('fuqian')).群('nv-1', 'it-woman', 'wujing', 数(2, 4, 2, 0)).群('nv-2', 'it-woman', 'hengjie', 数(1, 3, 2, 0))
  .群('min-1', 'it-townsman', 'hengjie', 数(1, 4, 3, 1)).群('min-2', 'it-townsman', 'beijie', 数(1, 1, 1, 0)).群('hai-1', 'it-child', 'wujing', 数(0, 3, 1, 0)).群('xiu', 'friar', 'luoma', 数(1, 1, 1, 0))
  .群('bing', 'watchman', 'fuqian', 数(1, 1, 1, 2), [{ when: '*', do: 'patrol', zone: 'fuqian' }]).群('gou', 'dog', 'hengjie', 数(1, 1, 1, 1)).群('ge', 'pigeon', 'luoma', 数(1, 1, 1, 0)).群('ou', 'gull', 'matou-d', 数(1, 1, 0, 0));
城.写();
