// 波尔图（1700 年前后）：杜罗河边一层一层往上码的石头城。运行：node tools/zaocheng/cheng/porto.mjs
// 葡萄牙势力的近港：图 70×62，楼 30 栋上下（tests/shili.test.ts 会量，里斯本是旧图，特别大）。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 70, 深 = 62, 岸 = 45, 低 = 4, 中 = 8, 高 = 12;
const 城 = 开城({
  id: 'porto', 名: '波尔图', 样式: 'iberian', 宽, 深, 底: 低, 地: 'c', 边: { south: 'water' },
  说明:
    '1700 年前后的波尔图（合成布局，凭一般知识）。图的南 = 真实的南：南边是杜罗河。真实的坡陡得多、街巷窄得多，这里收成三层台地：下层是里贝拉广场和码头，中层是坡上的街，顶上是带城垛的大教堂和主教府。河滩东头的船台真实在城外。教士塔、河上的桥都比 1700 年晚，没有画；对岸加亚的酒窖也没有画；河边原来有一整道旧城墙，会挡住街面，只在东头留一座塔。',
});

// ---------------- 地：三层台地 ----------------
城.铺(0, 岸, 宽, 深 - 岸, '~');
城.铺(0, 39, 宽, 6, 'Q'); // 河边码头
城.铺(33, 岸, 3, 7, 'Q').铺(11, 岸, 3, 5, 'Q'); // 栈桥
城.铺(28, 30, 14, 9, 'f').铺(31, 33, 8, 4, 'p'); // 里贝拉广场
城.铺(0, 13, 宽, 12, 'c').抬(0, 13, 宽, 12, 中); // 中层
城.铺(0, 0, 宽, 13, 'c').抬(0, 0, 宽, 13, 高).铺(20, 8, 30, 5, 'f').铺(28, 8, 10, 3, 'p'); // 顶上，大教堂前的空场
城.铺(58, 36, 12, 9, 's').铺(1, 8, 7, 5, 'g').铺(62, 8, 7, 5, 'g').铺(1, 20, 5, 5, 'g').铺(64, 20, 5, 5, 'g');
城.铺(0, 0, 1, 岸, 'g').铺(69, 0, 1, 36, 'g');
// 台阶：一格升一层（四级）
const 上 = (x, n, z, 级) => { for (let i = 0; i < n; i++) 城.铺(x + i, z, 1, 1, 'f').抬(x + i, z, 1, 1, 级).阶(x + i, z); };
上(16, 4, 13, 中); 上(44, 4, 13, 中);
上(8, 3, 25, 低); 上(30, 6, 25, 低); 上(56, 3, 25, 低);
// 东西两边临图边的一格一格压低，图外就不拖出直直的陡坎
for (let z = 0; z < 25; z++) 城.抬(0, z, 1, 1, Math.max(低, 高 - (z >> 1))).抬(69, z, 1, 1, Math.max(低, 高 - (z >> 1)));

// ---------------- 楼 ----------------
const 泥 = (variant, o = {}) => ({ wall: 'plaster', floorHeight: 2.1, variant, ...o }), 石 = (variant, o = {}) => ({ wall: 'stone', floorHeight: 2.1, variant, ...o }), 白 = (variant, o = {}) => ({ wall: 'whitewash', floorHeight: 2.1, variant, ...o });
const 台 = { features: ['balcony'] };
// 顶层
城.楼('datang', '大教堂', 'temple', 27, 0, 10, 7, 1, { wall: 'stone', floorHeight: 5, features: ['belltower', 'crenellated'], variant: 2 });
城.楼('beita', '大教堂北塔', 'landmark', 23, 0, 3, 3, 4, { wall: 'stone', roof: 'flat', floorHeight: 2.2, features: ['belltower'], variant: 2 });
城.楼('zhujiao', '主教府', 'palace', 40, 0, 9, 5, 2, { wall: 'whitewash', roof: 'hip', floorHeight: 2.6, features: ['balcony'], variant: 2 });
城.一排('ding', 0, [[2, 4, 4, 1, 白(4)], [9, 4, 5, 2, 泥(1)], [13, 3, 5, 3, 石(5)], [17, 4, 5, 2, 泥(8, 台)], [51, 4, 5, 2, 石(6)], [56, 4, 5, 2, 泥(11)]]);
城.楼('chengqiang', '旧城墙的塔', 'landmark', 63, 0, 4, 4, 3, { wall: 'stone', roof: 'flat', floorHeight: 2.3, features: ['crenellated'], variant: 1 });
// 中层
城.一排('zhong', 15, [[3, 4, 4, 2, 石(2)], [8, 4, 4, 1, 泥(5)], [12, 3, 4, 2, 泥(12)], [28, 4, 4, 1, 白(9)], [38, 4, 4, 1, 泥(3)], [58, 4, 4, 1, 石(7)], [63, 4, 4, 1, 泥(14)]]);
城.楼('cishan', '慈悲堂', 'temple', 20, 14, 6, 6, 1, { wall: 'plaster', floorHeight: 3.4, variant: 6 });
城.楼('buhang', '布行', 'shop', 50, 15, 5, 4, 1, 泥(9, { floorHeight: 2.6 }));
// 下层，坡脚
城.楼('yanghuo', '花砖洋货铺', 'shop', 56, 27, 5, 4, 1, 白(1, { floorHeight: 2.6 }));
城.楼('yaoyan', '药材烟铺', 'shop', 25, 27, 5, 4, 1, 泥(4, { floorHeight: 2.6 }));
城.楼('tangliang', '糖粮行', 'shop', 38, 27, 6, 4, 1, 石(1, { roof: 'hip', floorHeight: 2.6 }));
城.一排('po', 27, [[2, 4, 4, 1, 泥(0)], [15, 4, 4, 1, 白(13)], [47, 4, 4, 1, 石(4)], [63, 4, 4, 1, 石(10)]]);
// 河边一排
城.楼('tiemu', '铁木行', 'warehouse', 3, 34, 6, 4, 1, { wall: 'stone', floorHeight: 2.6, variant: 1 });
城.楼('haiguan', '河口税关', 'harbor', 12, 34, 5, 4, 1, 石(3, { roof: 'hip', floorHeight: 2.6 }));
城.楼('jiuku', '杜罗酒窖', 'shop', 20, 34, 6, 4, 1, 石(5, { floorHeight: 2.8 }));
城.楼('kezhan', '海鸥客栈', 'inn', 43, 34, 6, 4, 1, 白(6, { roof: 'hip', floorHeight: 2.5 }));
城.楼('jiuguan', '酒桶酒馆', 'tavern', 52, 34, 4, 4, 1, 泥(7, { floorHeight: 2.5 }));
城.楼('chuantai', '河滩船台', 'shipyard', 62, 33, 6, 4, 1, { wall: 'timber', floorHeight: 2.6, variant: 0 });

// ---------------- 船 ----------------
城.船('da-1', 21, 51.5, 16, 5, 'nau', { label: '跑巴西的糖船' }).船('da-2', 49, 52, 14, 4.2, 'caravel', { label: '布里斯托尔来的酒船' });
城.船('jiu-1', 24.5, 46.2, 7, 2, 'fishing', { label: '上游放下来的酒船' }).船('jiu-2', 40.5, 46.2, 7, 2, 'fishing', { label: '上游放下来的酒船' }).船('jiu-3', 34, 57, 8, 2.4, 'fishing', { sails: 'set', label: '杜罗河上的酒船' }).船('jiu-4', 8, 57.6, 8, 2.4, 'fishing', { sails: 'set' }).船('xin', 63.6, 50, 9, 3, 'caravel', { label: '刚下水的新船' });
[[31.8, 47.4], [37.4, 48.4], [9.6, 47.4], [15.4, 47.6]].forEach(([x, z], i) => 城.船(`ting-${i + 1}`, x, z, 5, 1.6, 'skiff', { heading: 'z' }));

// ---------------- 摆设 ----------------
城.摊们([[29, 32, 'red'], [29, 36, 'green'], [32, 38, 'blue'], [39, 36, 'red']], 'guang').摊们([[24, 10, 'blue'], [47, 10, 'red']], 'ding').摊们([[12, 21, 'green'], [48, 21, 'red'], [40, 21, 'blue']], 'zhong').摊们([[19, 40, 'red'], [46, 40, 'green']], 'he');
城.摆('fountain', 35, 32).摆('well', 25, 21).摆('well', 59, 32).摆('treadwheel-crane', 26, 42).摆('treadwheel-crane', 50, 42);
城.摆多('tree', [[3, 10], [6, 11], [64, 10], [67, 9], [2, 22], [4, 23], [65, 22], [67, 23], [35, 2 + 9]], { variant: 2 }).摆多('tree', [[21, 6], [50, 6], [56, 20], [18, 22], [42, 17]], { variant: 0 }).摆多('tree', [[8, 2], [61, 2], [1, 16], [67, 14]], { variant: 3 }).摆多('tree', [[1, 32], [67, 30], [57, 36]], { variant: 2 });
城.摆多('lantern', [[12, 8], [22, 9], [39, 9], [50, 9], [59, 8], [7, 20], [19, 19], [34, 21], [46, 19], [57, 21], [28, 24], [37, 24], [11, 32], [19, 32], [28, 34], [37, 31], [50, 32], [60, 31], [10, 39], [18, 39], [27, 39], [42, 39], [51, 39], [60, 40], [5, 42], [22, 44], [44, 44], [33, 49], [35, 46], [11, 48]]);
城.摆多('bollard', [[3, 44], [8, 44], [16, 44], [20, 44], [28, 44], [38, 44], [47, 44], [53, 44], [57, 44], [35, 50], [33, 47], [13, 48]]);
城.摆多('barrel', [[19, 35], [19, 36], [26, 35], [26, 36], [19, 41], [19, 42], [22, 42], [18, 43], [29, 42], [30, 42], [30, 41], [38, 42], [39, 42], [39, 41], [44, 41], [45, 42], [55, 42], [51, 36], [56, 35], [24, 30], [52, 30], [18, 42], [2, 41]]); // 到处是酒桶
城.摆多('cargo-pile', [[5, 41], [6, 42], [9, 41], [10, 42], [17, 42], [41, 42], [47, 42], [54, 41], [56, 41], [12, 29], [45, 29], [52, 28], [10, 35], [56, 17]]);
城.摆多('crate', [[3, 42], [15, 41], [42, 41], [53, 42], [24, 29], [49, 17], [37, 41]], { stack: 2 }).摆多('crate', [[7, 41], [12, 42], [46, 42], [27, 41], [20, 28], [55, 29], [45, 30], [21, 30], [62, 38]]);
城.摆多('jars', [[20, 30], [12, 30], [50, 36], [7, 17], [27, 17], [45, 6], [34, 17], [62, 28]]).摆多('spice-baskets', [[31, 30], [37, 32], [32, 37], [26, 11], [49, 10]]);
城.摆多('handcart', [[23, 32], [47, 32], [8, 32], [38, 38], [36, 20], [54, 21], [14, 10]]).摆多('rope-anchor', [[6, 44], [55, 44], [24, 44]]);
城.摆('net-rack', 60, 43).摆('net-rack', 64, 43).摆('fish-rack', 58, 42).摆('fish-rack', 2, 39).摆('beached-canoe', 66, 41);
城.拉('qi-1', 'bunting', [30, 31], [40, 31], 3.4).拉('qi-2', 'bunting', [27, 12], [36, 12], 3).拉('yi-1', 'laundry-line', [2, 20], [7, 20], 2.4).拉('yi-2', 'laundry-line', [59, 20], [64, 20], 2.4).拉('yi-3', 'laundry-line', [51, 32], [56, 32], 2.4).拉('yi-4', 'laundry-line', [12, 7], [17, 7], 2.4);
const 挂 = (id, type, building, t, h) => 城.props.push({ id, type, attach: { building, side: 'south', t, h } });
挂('huo-1', 'wall-torch', 'jiuku', 0.12, 2); 挂('huo-2', 'wall-torch', 'tiemu', 0.85, 2); 挂('q-1', 'wall-flag', 'haiguan', 0.14, 2.2);

// ---------------- 人 ----------------
城.泊(34, 50).生(34.5, 42.5);
城.信('xin-lisbon', '里斯本来的船主', 31, 40, 'ib-gentleman', { palette: 'olive' }).信('xin-bristol', '布里斯托尔来的酒商', 48, 40, 'en-gentleman', { palette: 'plum' });
城.块('matou-x', '西码头', ['quay', 'work'], [[2, 40, 24, 4]]).块('matou-d', '东码头', ['quay', 'work'], [[37, 40, 20, 4]]).块('guangchang', '里贝拉广场', ['plaza', 'market'], [[28, 31, 13, 8]])
  .块('pojie-x', '坡脚西街', ['street', 'market'], [[2, 32, 24, 1]]).块('pojie-d', '坡脚东街', ['street', 'market'], [[44, 31, 16, 2]]).块('zhongjie-x', '坡上西街', ['street', 'residential'], [[6, 20, 24, 4]]).块('zhongjie-d', '坡上东街', ['street', 'residential'], [[37, 20, 26, 4]])
  .块('datangqian', '大教堂前', ['plaza', 'religious'], [[20, 9, 30, 3]]).块('hetan', '河滩船台', ['shipyard', 'work'], [[59, 38, 9, 5]]);
城.点('jiu-g', 'work', '滚酒桶', 23, 42).点('jiu-g2', 'work', '数酒桶', 40, 41).点('diao', 'work', '踩吊车', 28, 43).点('zao-1', 'work', '捻船缝', 61, 41).点('zao-2', 'work', '刨船板', 65, 39).点('shui', 'fetch-water', '打水', 26, 21).点('shui-2', 'fetch-water', '打水', 35, 34).点('dao', 'pray', '进教堂前祷告', 32, 10).点('kan', 'look-out', '看河上的船', 53, 43);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: '*', do: 'work', zone }];
城.群('gong-1', 'ib-porter', 'matou-x', 数(2, 5, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:matou-x', to: 'door:jiuku', item: 'barrel' }, 逛('matou-x')])
  .群('gong-2', 'ib-porter', 'matou-d', 数(1, 4, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:matou-d', to: 'door:tangliang', item: 'crate' }, 逛('matou-d')])
  .群('jiang', 'ib-townsman', 'hetan', 数(1, 3, 1, 0), [{ when: 'day', do: 'work', zone: 'hetan' }, 逛('hetan')])
  .群('shui-1', 'ib-sailor', 'matou-x', 数(1, 3, 3, 1)).群('shui-2', 'ib-sailor', 'matou-d', 数(1, 3, 2, 1)).群('shui-3', 'en-sailor', 'matou-d', 数(0, 2, 2, 0))
  .群('fan-1', 'ib-vendor', 'guangchang', 数(1, 4, 2, 0), 干('guangchang')).群('fan-2', 'ib-vendor', 'datangqian', 数(0, 2, 1, 0), 干('datangqian')).群('fan-3', 'ib-vendor', 'zhongjie-d', 数(1, 2, 1, 0), 干('zhongjie-d')).群('fan-4', 'ib-vendor', 'zhongjie-x', 数(0, 1, 1, 0), 干('zhongjie-x'))
  .群('shen-1', 'ib-gentleman', 'guangchang', 数(0, 3, 2, 0), 聊('guangchang')).群('shen-2', 'en-gentleman', 'guangchang', 数(0, 1, 1, 0)).群('shen-3', 'ib-gentleman', 'pojie-d', 数(0, 1, 1, 0)).群('xiu', 'ib-friar', 'datangqian', 数(2, 2, 1, 0))
  .群('fu-1', 'ib-woman', 'guangchang', 数(1, 3, 2, 0)).群('fu-2', 'ib-woman', 'zhongjie-x', 数(1, 2, 1, 0)).群('fu-3', 'ib-woman', 'zhongjie-d', 数(1, 2, 1, 0)).群('fu-4', 'ib-woman', 'pojie-x', 数(0, 1, 1, 0))
  .群('min-1', 'ib-townsman', 'zhongjie-x', 数(1, 2, 2, 0)).群('min-2', 'ib-townsman', 'pojie-d', 数(1, 2, 2, 1)).群('min-3', 'ib-townsman', 'datangqian', 数(1, 1, 1, 0))
  .群('hai-1', 'ib-child', 'zhongjie-d', 数(0, 2, 1, 0)).群('hai-2', 'ib-child', 'guangchang', 数(0, 1, 1, 0))
  .群('geng', 'watchman', 'guangchang', 数(0, 0, 1, 1), [{ when: '*', do: 'patrol', zone: 'guangchang' }]).群('geng-2', 'watchman', 'zhongjie-x', 数(0, 0, 0, 1), [{ when: '*', do: 'patrol', zone: 'zhongjie-x' }])
  .群('gou', 'dog', 'pojie-x', 数(1, 1, 1, 1)).群('ge', 'pigeon', 'datangqian', 数(1, 1, 1, 0)).群('ou', 'gull', 'matou-d', 数(1, 1, 1, 0));
城.写();
