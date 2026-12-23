// 马拉加（1700 年前后）：摩尔城堡脚下的酒港，秋天满港是等葡萄干的船。运行：node tools/zaocheng/cheng/malaga.mjs
// 西班牙势力的近港，处处要比加的斯小一圈：图 68×58，楼 26 栋（tests/shili.test.ts 会量）。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 68, 深 = 58, 岸 = 44, 低 = 4;
const 城 = 开城({
  id: 'malaga', 名: '马拉加', 样式: 'iberian', 宽, 深, 底: 低, 地: 'c', 边: { south: 'water' },
  说明:
    '1700 年前后的马拉加（合成布局，凭一般知识）。图的南 = 真实的南：南边是地中海。东北坡上是摩尔人留下的阿尔卡萨瓦城堡，再往上的希布拉尔法罗堡太高太远，图里只收进来一座塔；城中间是大教堂，1588 年没盖完就先用了，塔和正立面都比 1700 年晚，没有画；西边是旧船厂的大拱门，真实离海更近也大得多。港口的白灯塔比 1700 年晚，没有画；城墙挡住街面，没有画。',
});

// ---------------- 地 ----------------
城.铺(0, 岸, 宽, 深 - 岸, '~');
城.铺(12, 38, 40, 6, 'Q').铺(0, 38, 12, 6, 's').铺(52, 36, 16, 8, 's'); // 码头，两头是海滩
城.抬(0, 41, 12, 3, 3).抬(52, 41, 16, 3, 3);
城.铺(30, 岸, 3, 8, 'Q').铺(46, 岸, 3, 5, 'Q'); // 石堤、短栈桥
城.铺(24, 14, 20, 8, 'f').铺(28, 15, 10, 4, 'p').铺(20, 30, 26, 3, 'f'); // 大教堂前的广场、酒街
城.铺(47, 0, 21, 13, 'e').抬(47, 0, 21, 13, 12).铺(47, 13, 21, 6, 'g').抬(47, 13, 21, 6, 8).铺(48, 14, 14, 3, 'e'); // 城堡的坡
城.铺(0, 0, 1, 38, 'g').铺(67, 13, 1, 23, 'g').铺(1, 0, 6, 5, 'g');
const 上 = (x, n, z, 级) => { for (let i = 0; i < n; i++) 城.铺(x + i, z, 1, 1, 'f').抬(x + i, z, 1, 1, 级).阶(x + i, z); };
上(55, 3, 13, 8); 上(49, 3, 19, 低);
for (let z = 0; z < 19; z++) 城.抬(67, z, 1, 1, Math.max(低, 12 - Math.floor(z / 2)));

// ---------------- 楼 ----------------
const 白 = (variant, o = {}) => ({ wall: 'whitewash', floorHeight: 2.2, variant, ...o }), 泥 = (variant, o = {}) => ({ wall: 'plaster', floorHeight: 2.2, variant, ...o });
const 摩 = { style: 'arabian', wall: 'adobe', roof: 'flat', roofTile: 'plastered', features: ['crenellated'] };
// 坡上：阿尔卡萨瓦
城.楼('chengbao', '阿尔卡萨瓦城堡', 'landmark', 51, 1, 9, 6, 2, { ...摩, floorHeight: 2.4, variant: 1 });
城.楼('chengbao-xi', '城堡西塔', 'landmark', 48, 3, 3, 3, 3, { ...摩, floorHeight: 2.1, variant: 2 });
城.楼('gaota', '山上的塔', 'landmark', 62, 0, 4, 4, 4, { ...摩, floorHeight: 2.1, variant: 0 });
// 大教堂和北排
城.楼('datang', '没盖完的大教堂', 'temple', 27, 1, 11, 8, 1, { wall: 'stone', floorHeight: 5, variant: 2 });
城.一排('bei', 1, [[8, 4, 4, 2, 白(3)], [12, 4, 4, 1, 泥(6)], [17, 4, 4, 2, 白(8)], [41, 4, 4, 2, 泥(1)]]);
城.楼('zhujiao', '主教府', 'palace', 14, 12, 7, 4, 2, { wall: 'plaster', roof: 'hip', floorHeight: 2.5, features: ['balcony'], variant: 1 });
城.一排('xi', 13, [[2, 4, 4, 1, 白(10)], [8, 4, 4, 1, 泥(9)]]);
// 中排
城.楼('sihang', '格拉纳达丝行', 'shop', 22, 24, 6, 4, 1, 白(1, { roof: 'hip', floorHeight: 2.8 }));
城.楼('buzhuang', '绸布庄', 'shop', 31, 24, 5, 4, 1, 泥(11, { floorHeight: 2.6 }));
城.楼('yaoyan', '药材烟铺', 'shop', 39, 24, 5, 4, 1, 白(5, { floorHeight: 2.6 }));
城.楼('yanghuo', '花砖铺', 'shop', 56, 23, 5, 4, 1, 白(2, { floorHeight: 2.6 }));
城.一排('zhong', 24, [[2, 4, 4, 1, 白(7)], [8, 3, 4, 2, 泥(4)], [14, 4, 4, 1, 白(12)], [48, 4, 4, 1, 泥(13)], [62, 4, 4, 1, 白(0)]]);
// 海边一排
城.楼('chuanchang', '旧船厂', 'market', 2, 32, 8, 4, 1, { wall: 'stone', roof: 'hip', floorHeight: 3.6, variant: 2 });
城.楼('tiemu', '铁木行', 'warehouse', 13, 32, 5, 4, 1, { wall: 'stone', floorHeight: 2.6, variant: 1 });
城.楼('kezhan', '石榴客栈', 'inn', 44, 32, 6, 4, 1, 白(4, { roof: 'hip', floorHeight: 2.5 }));
城.楼('haiguan', '海关', 'harbor', 27, 33, 6, 4, 1, 泥(2, { roof: 'hip', floorHeight: 2.6 }));
城.楼('jiuliang', '酒粮行', 'shop', 36, 33, 5, 4, 1, 泥(8, { floorHeight: 2.6 }));
城.楼('jiuguan', '葡萄架酒馆', 'tavern', 53, 30, 4, 4, 1, 白(9, { floorHeight: 2.5 }));

// ---------------- 船 ----------------
城.船('da-1', 19, 50.5, 16, 4.6, 'fluyt', { label: '等葡萄干的荷兰船' }).船('da-2', 42, 52, 15, 4.6, 'nau', { label: '加的斯来的船' });
城.船('tan-1', 60, 50.5, 10, 3, 'tartana', { sails: 'set', label: '往巴塞罗那去的塔坦船' }).船('yu-1', 5, 46.2, 7, 2, 'fishing').船('yu-2', 57, 45.6, 7, 2, 'fishing').船('yu-3', 8, 55, 7, 2.2, 'fishing', { sails: 'set' });
[[28.6, 47], [34.4, 47], [44.6, 46.8]].forEach(([x, z], i) => 城.船(`ting-${i + 1}`, x, z, 5, 1.6, 'skiff', { heading: 'z' }));

// ---------------- 摆设 ----------------
城.摊们([[24, 16, 'red'], [40, 16, 'green'], [41, 19, 'blue'], [25, 20, 'red']], 'guang').摊们([[24, 38, 'green'], [42, 38, 'red']], 'an').摊们([[6, 19, 'blue'], [61, 29, 'red']], 'jie');
城.摆('fountain', 33, 18).摆('well', 12, 20).摆('well', 60, 32).摆('treadwheel-crane', 21, 41);
城.摆多('tree', [[26, 12], [39, 12], [45, 15], [22, 18], [45, 22], [11, 30], [65, 30], [1, 21]], { variant: 5 }); // 棕榈
城.摆多('tree', [[49, 17], [59, 16], [62, 15], [65, 16], [64, 7], [59, 9], [2, 2], [5, 3], [2, 8], [53, 21], [63, 21]], { variant: 2 }).摆多('tree', [[47, 9], [66, 5], [6, 10], [24, 3]], { variant: 3 }).摆多('tree', [[19, 21], [52, 27]], { variant: 0 });
城.摆多('lantern', [[7, 7], [20, 7], [40, 8], [54, 9], [12, 18], [22, 13], [44, 13], [27, 21], [43, 21], [6, 22], [58, 20], [21, 29], [29, 29], [37, 29], [46, 29], [12, 31], [55, 28], [11, 38], [19, 38], [34, 38], [26, 43], [40, 43], [51, 37], [16, 43], [51, 42], [30, 49], [32, 46], [47, 47], [63, 37]]);
城.摆多('bollard', [[13, 43], [18, 43], [25, 43], [28, 43], [35, 43], [41, 43], [50, 43], [32, 50], [30, 46], [48, 48]]);
城.摆多('barrel', [[35, 34], [35, 35], [41, 34], [41, 35], [26, 41], [27, 41], [26, 42], [35, 41], [36, 42], [51, 31], [57, 32], [57, 31], [47, 42], [48, 42]]);
城.摆多('jars', [[42, 35], [42, 41], [24, 41], [38, 28], [28, 26], [61, 25], [1, 15], [13, 15], [56, 35], [46, 26]]); // 装葡萄干和油的坛子
城.摆多('cargo-pile', [[15, 41], [16, 40], [33, 41], [40, 42], [49, 41], [18, 34], [11, 33], [20, 27], [47, 26], [48, 40]]).摆多('crate', [[14, 41], [34, 41], [49, 42], [22, 40]], { stack: 2 }).摆多('crate', [[17, 41], [29, 41], [41, 41], [18, 35], [36, 26], [44, 26], [55, 25], [12, 26]]);
城.摆多('spice-baskets', [[27, 19], [38, 19], [25, 31], [35, 31], [8, 20], [50, 15], [45, 38], [36, 40]]).摆多('handcart', [[20, 24], [30, 31], [52, 34], [10, 22], [23, 9], [64, 32]]);
城.摆多('fish-rack', [[3, 39], [6, 39], [59, 38], [62, 40]]).摆多('net-rack', [[8, 41], [56, 41], [65, 38]]).摆('beached-canoe', 4, 42).摆('beached-canoe', 60, 42).摆('rope-anchor', 23, 43).摆('rope-anchor', 45, 43).摆('cannon', 61, 11).摆('cannon', 52, 11);
城.拉('qi-1', 'bunting', [28, 14], [38, 14], 3.4).拉('qi-2', 'bunting', [22, 30], [31, 30], 3).拉('yi-1', 'laundry-line', [2, 19], [5, 19], 2.3).拉('yi-2', 'laundry-line', [14, 29], [18, 29], 2.3).拉('yi-3', 'laundry-line', [9, 7], [15, 7], 2.3);
const 挂 = (id, type, building, t, h) => 城.props.push({ id, type, attach: { building, side: 'south', t, h } });
挂('huo-1', 'wall-torch', 'jiuliang', 0.1, 2); 挂('huo-2', 'wall-torch', 'tiemu', 0.85, 2); 挂('q-1', 'wall-flag', 'haiguan', 0.14, 2.2);

// ---------------- 人 ----------------
城.泊(31, 50).生(31.5, 41.5);
城.信('xin-cadiz', '加的斯来的船队代办', 28, 39, 'ib-gentleman', { palette: 'olive' }).信('xin-amsterdam', '阿姆斯特丹来的果干商', 38, 39, 'nl-gentleman', { palette: 'plum' }).信('xin-barcelona', '巴塞罗那来的塔坦船长', 50, 39, 'ib-sailor', { palette: 'teal' });
城.块('matou-x', '西码头', ['quay', 'work'], [[12, 39, 17, 4]]).块('matou-d', '东码头', ['quay', 'work'], [[34, 39, 18, 4]]).块('guangchang', '大教堂广场', ['plaza', 'religious', 'market'], [[24, 14, 20, 7]]).块('jiujie', '酒街', ['street', 'market'], [[20, 29, 27, 3]])
  .块('xijie', '西街', ['street', 'residential'], [[2, 18, 18, 4]]).块('beijie', '北街', ['street', 'residential'], [[7, 7, 17, 4]]).块('dongjie', '东街', ['street', 'residential'], [[48, 28, 17, 2]]).块('po', '城堡坡', ['street', 'official'], [[49, 14, 13, 3]]).块('tan', '东海滩', ['work', 'quay'], [[54, 37, 12, 4]]);
城.点('gun', 'work', '滚酒桶', 28, 42).点('zhuang', 'work', '装葡萄干', 38, 41).点('diao', 'work', '踩吊车', 23, 42).点('bu', 'work', '补渔网', 57, 39).点('mai', 'work', '翻晒葡萄干', 24, 30).点('mai-2', 'work', '称葡萄干', 42, 30).点('shui', 'fetch-water', '打水', 13, 20).点('dao', 'pray', '进教堂前祷告', 32, 10).点('shou', 'guard', '城堡前站岗', 56, 9).点('kan', 'look-out', '看海', 58, 36);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: '*', do: 'work', zone }];
城.群('gong-1', 'ib-porter', 'matou-d', 数(2, 5, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:matou-d', to: 'door:jiuliang', item: 'barrel' }, 逛('matou-d')]).群('gong-2', 'ib-porter', 'matou-x', 数(1, 4, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:matou-x', to: 'door:tiemu', item: 'crate' }, 逛('matou-x')])
  .群('shui-1', 'ib-sailor', 'matou-x', 数(1, 3, 2, 1)).群('shui-2', 'nl-sailor', 'matou-d', 数(0, 3, 2, 0)).群('yu', 'ib-porter', 'tan', 数(2, 2, 1, 0), 干('tan'))
  .群('fan-1', 'ib-vendor', 'guangchang', 数(1, 4, 2, 0), 干('guangchang')).群('fan-2', 'ib-vendor', 'jiujie', 数(1, 2, 1, 0), 干('jiujie')).群('fan-3', 'ib-vendor', 'xijie', 数(0, 1, 1, 0), 干('xijie'))
  .群('shen-1', 'ib-gentleman', 'jiujie', 数(0, 3, 2, 0), 聊('jiujie')).群('shen-2', 'nl-gentleman', 'jiujie', 数(0, 1, 1, 0)).群('xiu', 'ib-friar', 'guangchang', 数(1, 2, 1, 0)).群('bing', 'ib-gentleman', 'po', 数(1, 1, 1, 1))
  .群('fu-1', 'ib-woman', 'guangchang', 数(1, 3, 2, 0)).群('fu-2', 'ib-woman', 'xijie', 数(1, 2, 1, 0)).群('fu-3', 'ib-woman', 'dongjie', 数(0, 1, 1, 0)).群('min-1', 'ib-townsman', 'beijie', 数(1, 2, 1, 0)).群('min-2', 'ib-townsman', 'dongjie', 数(1, 2, 2, 1))
  .群('hai-1', 'ib-child', 'xijie', 数(0, 2, 1, 0)).群('hai-2', 'ib-child', 'tan', 数(0, 1, 1, 0)).群('geng', 'watchman', 'jiujie', 数(0, 0, 1, 1), [{ when: '*', do: 'patrol', zone: 'jiujie' }])
  .群('gou', 'dog', 'xijie', 数(1, 1, 1, 1)).群('ge', 'pigeon', 'guangchang', 数(1, 1, 1, 0)).群('ou', 'gull', 'matou-x', 数(1, 1, 1, 0));
城.写();
