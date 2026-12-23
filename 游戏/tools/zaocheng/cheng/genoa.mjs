// 热那亚（1700 年前后）：山坡一层层压到海边，西头一座高白灯塔。运行：node tools/zaocheng/cheng/genoa.mjs
// 意大利诸邦的近港，处处要比里窝那小一圈：图 62×56，楼 20 栋（tests/shili.test.ts 会量）。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 62, 深 = 56, 岸 = 42;
const 城 = 开城({
  id: 'genoa', 名: '热那亚', 样式: 'italian', 宽, 深, 底: 4, 地: 'c', 边: { south: 'water' },
  说明:
    '1700 年前后的热那亚共和国（合成布局，凭一般知识）。图的南 = 真实的南：南边是老港。城贴着山，分三层台地：最上面是新街的府第，中间是圣洛伦佐大教堂和银匠、绸布铺子，下面是码头和沿岸的柱廊街。西头礁石上的白灯塔（Lanterna）真的在港湾西侧、离城有一段路，这里挪近了；圣乔治宫真的带柱廊、贴着码头，1700 年前后里面是银行。1684 年 5 月法国舰队炮轰过这座城，十几年后还有房子没修好，图里用搭着料的空地和裸石墙的房子表示，具体哪几栋是编的。大教堂正面黑白相间的条纹、新街府第的彩画没有画出来；山上的城墙和水道太远，没有画。',
});

// ---------------- 地：三层台地 ----------------
城.铺(0, 岸, 宽, 深 - 岸, '~');
城.抬(0, 0, 宽, 12, 12).抬(0, 12, 宽, 15, 8); // 上层 z 0–11，中层 12–26，下层是平地
城.铺(0, 0, 宽, 12, 'e').铺(3, 5, 48, 6, 'f').铺(16, 6, 14, 4, 'b'); // 新街
城.铺(20, 21, 18, 5, 'f').铺(24, 21, 10, 4, 'p'); // 大教堂前的广场
城.铺(3, 36, 58, 6, 'Q').铺(5, 32, 54, 4, 'f');
const 上 = (x, n, z, 级) => { for (let i = 0; i < n; i++) 城.铺(x + i, z, 1, 1, 'f').抬(x + i, z, 1, 1, 级).阶(x + i, z); };
上(9, 3, 11, 8); 上(42, 3, 11, 8); 上(15, 3, 26, 4); 上(42, 3, 26, 4);
城.铺(0, 0, 3, 27, 'g').铺(54, 0, 8, 27, 'g').铺(51, 5, 5, 6, 'e').铺(30, 0, 2, 5, 'g'); // 两头是山
for (let z = 0; z < 36; z++) { const 级 = Math.max(4, Math.min(14, 14 - Math.floor(z / 3))); 城.抬(61, z, 1, 1, 级).抬(0, z, 1, 1, 级); }
城.铺(0, 27, 3, 15, 'g').铺(61, 27, 1, 9, 'g').铺(61, 36, 1, 6, 's');
城.铺(0, 0, 宽, 1, 'g');
// 灯塔礁和两道防波堤
城.铺(0, 41, 9, 10, 'e').铺(0, 41, 3, 10, 'g').铺(3, 47, 6, 3, 'f').抬(0, 44, 9, 7, 6).铺(5, 41, 3, 3, 'f');
for (let x = 5; x < 8; x++) 城.抬(x, 43, 1, 1, 4).阶(x, 43, { rise: '+z', height: 0.5 });
城.铺(27, 岸, 3, 8, 'Q').铺(46, 岸, 3, 8, 'Q').铺(46, 47, 10, 3, 'Q');

// ---------------- 楼 ----------------
// 只用方窗绿百叶的 variant；公会、银庄、宽四格以上的府第会带威尼斯的飞狮，所以府第都用民居画
const 灰 = (variant, o = {}) => ({ roof: 'hip', wall: 'plaster', floorHeight: 2.3, variant, ...o }), 白 = (variant, o = {}) => 灰(variant, { wall: 'whitewash', ...o });
城.楼('dengta', '白灯塔', 'landmark', 1, 45, 4, 4, 5, { roof: 'flat', wall: 'whitewash', features: ['belltower'], floorHeight: 2.9, variant: 1 });
// 上层：新街的府第、山坡上的修道院
城.楼('fudi-1', '新街红府', 'house', 4, 0, 7, 5, 3, 灰(0, { floorHeight: 2.6, features: ['balcony'] }));
城.楼('fudi-2', '新街白府', 'house', 13, 0, 7, 5, 3, 白(1, { floorHeight: 2.6, features: ['arcade'] }));
城.楼('fudi-3', '新街黄府', 'house', 22, 0, 7, 5, 3, 灰(5, { floorHeight: 2.6, features: ['balcony'] }));
城.一排('shang', 0, [[33, 4, 5, 4, 灰(14)], [38, 4, 5, 3, 灰(1)]]);
城.楼('xiudao', '山坡修道院', 'temple', 45, 0, 7, 6, 1, { wall: 'plaster', floorHeight: 4.2, features: ['belltower'], variant: 5 });
// 中层：大教堂和铺子
城.楼('rongfang', '天鹅绒坊', 'shop', 3, 14, 6, 4, 2, 灰(5, { features: ['balcony'] }));
城.楼('buhang', '丝呢行', 'shop', 13, 14, 5, 4, 1, 白(1, { floorHeight: 2.6 }));
城.楼('datang', '圣洛伦佐大教堂', 'temple', 24, 12, 9, 8, 1, { wall: 'stone', floorHeight: 4.8, features: ['belltower'], variant: 1 });
城.楼('shanhu', '珊瑚铺', 'shop', 37, 14, 4, 4, 1, 灰(4, { floorHeight: 2.6 }));
城.楼('yaohang', '药材颜料行', 'shop', 47, 14, 5, 4, 1, 灰(11, { floorHeight: 2.6 }));
城.楼('canqiang', null, 'house', 55, 17, 4, 4, 1, { roof: 'shed', wall: 'stone', floorHeight: 2.4, variant: 10 }); // 挨过炮弹、只盖回来一层的房子
// 下层：靠码头
城.楼('zhu-1', null, 'house', 4, 28, 4, 4, 2, 灰(0));
城.楼('jiuliang', '酒粮行', 'shop', 9, 28, 5, 4, 1, 灰(10, { floorHeight: 2.6, features: ['arcade'] }));
城.楼('shengqiaozhi', '圣乔治宫', 'harbor', 20, 28, 7, 5, 2, { roof: 'hip', wall: 'plaster', floorHeight: 2.6, features: ['arcade', 'crenellated'], variant: 4 });
城.楼('kezhan', '灯塔客栈', 'inn', 30, 28, 6, 4, 1, 白(1, { floorHeight: 2.7 }));
城.楼('jiuguan', '八爪鱼酒馆', 'tavern', 37, 28, 4, 4, 1, 灰(14, { floorHeight: 2.6 }));
城.楼('tiemu', '铁木货栈', 'warehouse', 47, 28, 6, 4, 1, { roof: 'hip', wall: 'stone', floorHeight: 2.8, variant: 1 });
城.楼('zhu-2', null, 'house', 55, 28, 4, 4, 1, 灰(5));

// ---------------- 船 ----------------
城.船('jiang-1', 17.4, 53, 19, 3.2, 'galley', { label: '共和国的桨帆船' }).船('da-1', 39, 52.4, 15, 4.6, 'nau', { label: '往加的斯运天鹅绒的大船' })
  .船('ta-1', 36.6, 45.4, 10, 3, 'tartana', { label: '那不勒斯来的运丝船' }).船('ta-2', 20, 45, 11, 3.2, 'tartana', { label: '里窝那来的塔坦船' }).船('ta-3', 57, 53.4, 8, 2.6, 'tartana', { sails: 'set' })
  .船('ting-1', 31.2, 48, 5, 1.6, 'skiff', { heading: 'z' }).船('ting-2', 44.4, 44.6, 5, 1.6, 'skiff', { heading: 'z' }).船('ting-3', 53, 44.4, 5, 1.6, 'skiff').船('yu-1', 11.6, 45.6, 6, 2, 'fishing', { heading: 'z' }).船('yu-2', 58, 44.6, 4, 1.4, 'skiff');

// ---------------- 摆设 ----------------
城.摊们([[21, 22, 'red'], [35, 22, 'green'], [35, 24, 'blue'], [21, 24, 'red']], 'guang').摊们([[17, 37, 'green'], [33, 37, 'red'], [40, 37, 'blue']], 'an').摊们([[13, 8, 'red'], [36, 8, 'green']], 'jie');
城.摆('fountain', 23, 8).摆('well', 10, 21).摆('well', 52, 24).摆('well', 40, 9).摆('treadwheel-crane', 43, 39);
城.摆多('tree', [[1, 3], [2, 9], [1, 15], [2, 21], [1, 25], [55, 2], [58, 1], [59, 6], [56, 9], [60, 12], [58, 14], [60, 22], [55, 24], [59, 25], [53, 2], [1, 30]], { variant: 4 }); // 伞松
城.摆多('tree', [[30, 1], [31, 3], [44, 5], [52, 8], [54, 13], [57, 23]], { variant: 3 });
城.摆多('lantern', [[7, 7], [15, 6], [26, 6], [34, 7], [46, 8], [4, 20], [11, 19], [20, 19], [26, 25], [33, 25], [36, 19], [45, 19], [53, 20], [6, 25], [40, 25], [8, 34], [15, 33], [19, 34], [29, 34], [36, 33], [44, 33], [54, 33], [59, 34], [5, 40], [14, 41], [24, 41], [38, 41], [51, 41], [60, 40], [29, 47], [48, 45], [54, 48], [6, 46], [4, 50]]);
城.摆多('bollard', [[10, 41], [17, 41], [21, 41], [26, 41], [32, 41], [35, 41], [41, 41], [45, 41], [55, 41], [27, 46], [29, 49], [46, 45], [50, 49], [55, 47]]);
城.摆多('cargo-pile', [[12, 39], [13, 39], [20, 39], [36, 39], [47, 38], [48, 38], [53, 36], [54, 36], [57, 38], [9, 36], [52, 47], [11, 16], [44, 31], [54, 22], [56, 22]]);
城.摆多('crate', [[11, 39], [21, 39], [37, 39], [46, 38], [55, 38], [51, 47]], { stack: 2 }).摆多('crate', [[14, 40], [22, 40], [49, 39], [56, 36], [18, 16], [45, 31], [53, 15], [58, 22], [43, 16], [53, 23]]);
城.摆多('barrel', [[8, 36], [15, 29], [15, 30], [16, 38], [31, 39], [32, 39], [41, 32], [42, 30], [58, 39], [59, 38], [39, 39], [50, 38]]);
城.摆多('jars', [[14, 31], [36, 30], [36, 31], [9, 15], [19, 15], [41, 15], [52, 16], [12, 3], [21, 3], [46, 31], [8, 24], [48, 24], [60, 36]]);
城.摆多('spice-baskets', [[22, 25], [37, 23], [16, 21], [45, 22], [53, 19], [18, 39], [34, 39], [15, 9], [38, 9], [30, 38]]);
城.摆多('handcart', [[12, 22], [40, 21], [50, 9], [32, 9], [10, 38], [52, 39], [17, 24]]);
城.摆('net-rack', 56, 40).摆('net-rack', 4, 37).摆('fish-rack', 58, 36).摆多('rope-anchor', [[25, 39], [51, 36], [6, 38], [47, 48]]).摆('cannon', 7, 49).摆('cannon', 3, 42);
城.拉('qi-1', 'bunting', [24, 23], [33, 23], 3.4).拉('qi-2', 'bunting', [15, 35], [22, 35], 3).拉('yi-1', 'laundry-line', [33, 6], [38, 6], 2.4).拉('yi-2', 'laundry-line', [4, 23], [9, 23], 2.4).拉('yi-3', 'laundry-line', [55, 26], [59, 26], 2.3).拉('qi-3', 'bunting', [42, 35], [50, 35], 3);
const 挂 = (id, type, building, t, h) => 城.props.push({ id, type, attach: { building, side: 'south', t, h } });
挂('huo-1', 'wall-torch', 'jiuliang', 0.08, 2); 挂('huo-2', 'wall-torch', 'tiemu', 0.1, 2); 挂('huo-3', 'wall-torch', 'rongfang', 0.08, 2); 挂('huo-4', 'wall-torch', 'fudi-2', 0.06, 2.2);

// ---------------- 人 ----------------
城.泊(28, 49).生(28.5, 39.5);
城.信('xin-livorno', '里窝那来的塔坦船长', 24, 38, 'it-sailor', { palette: 'teal' }).信('xin-cadiz', '加的斯来的船队代办', 34, 40, 'ib-gentleman', { palette: 'plum' }).信('xin-naples', '那不勒斯来的丝商', 21, 37, 'it-gentleman', { palette: 'ochre' });
城.块('matou-x', '西码头', ['quay', 'work'], [[9, 36, 18, 5]]).块('matou-d', '东码头', ['quay', 'work'], [[31, 36, 28, 5]]).块('anjie', '沿岸街', ['street', 'market'], [[5, 33, 53, 2]])
  .块('guangchang', '大教堂广场', ['plaza', 'religious', 'market'], [[20, 21, 18, 5]]).块('xizhong', '绒匠街', ['street', 'market'], [[3, 19, 16, 5]]).块('dongzhong', '药铺街', ['street', 'residential'], [[39, 19, 15, 5]])
  .块('xinjie', '新街', ['street', 'residential'], [[4, 6, 46, 4]]).块('xinjie-2', '府第门前', ['street'], [[15, 6, 12, 4]]).块('dengqian', '灯塔下', ['work', 'quay'], [[5, 44, 3, 6]]);
城.点('jiao', 'work', '踩吊车', 45, 39).点('bu', 'work', '补帆', 14, 37).点('ji', 'work', '点货', 50, 40).点('shui', 'fetch-water', '打水', 11, 21).点('shui-2', 'fetch-water', '打水', 41, 9).点('zhi', 'work', '晒丝线', 6, 21).点('qi', 'work', '补墙', 52, 21).点('dao', 'pray', '进教堂前祷告', 28, 22).点('shou', 'guard', '看灯塔', 6, 48).点('kan', 'look-out', '看海', 8, 48);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 卖 = (zone) => [{ when: '*', do: 'work', zone }];
城.群('fu-1', 'it-porter', 'matou-x', 数(2, 4, 2, 0), [{ when: 'day', do: 'carry', from: 'zone:matou-x', to: 'door:jiuliang', item: 'barrel' }, 逛('matou-x')]).群('fu-2', 'it-porter', 'matou-d', 数(1, 5, 2, 0), [{ when: 'day', do: 'carry', from: 'zone:matou-d', to: 'door:tiemu', item: 'crate' }, 逛('matou-d')])
  .群('fu-3', 'it-porter', 'dongzhong', 数(1, 2, 1, 0), 干('dongzhong')).群('jiang', 'it-townsman', 'xizhong', 数(1, 3, 1, 0), 干('xizhong'))
  .群('shui-1', 'it-sailor', 'matou-x', 数(1, 3, 3, 1)).群('shui-2', 'it-sailor', 'matou-d', 数(1, 3, 2, 1)).群('shui-3', 'ib-sailor', 'matou-d', 数(0, 2, 1, 0)).群('shui-4', 'nl-sailor', 'matou-x', 数(0, 1, 1, 0))
  .群('fan-1', 'it-vendor', 'guangchang', 数(1, 4, 2, 0), 卖('guangchang')).群('fan-2', 'it-vendor', 'matou-d', 数(1, 2, 1, 0), 卖('matou-d')).群('fan-3', 'it-vendor', 'xinjie', 数(0, 2, 1, 0), 卖('xinjie'))
  .群('shen-1', 'it-gentleman', 'xinjie', 数(0, 4, 3, 0), 聊('xinjie-2')).群('shen-2', 'it-gentleman', 'anjie', 数(0, 3, 2, 0)).群('shen-3', 'ib-gentleman', 'guangchang', 数(0, 1, 1, 0))
  .群('nv-1', 'it-woman', 'guangchang', 数(1, 3, 2, 0)).群('nv-2', 'it-woman', 'xinjie', 数(0, 2, 1, 0)).群('nv-3', 'it-woman', 'dongzhong', 数(1, 2, 1, 0)).群('min-1', 'it-townsman', 'anjie', 数(1, 3, 2, 0)).群('min-2', 'it-townsman', 'dongzhong', 数(1, 2, 1, 0))
  .群('hai-1', 'it-child', 'guangchang', 数(0, 2, 1, 0)).群('hai-2', 'it-child', 'xizhong', 数(0, 1, 1, 0)).群('xiu', 'friar', 'guangchang', 数(1, 1, 1, 0))
  .群('deng', 'watchman', 'dengqian', 数(1, 1, 1, 1)).群('geng', 'watchman', 'anjie', 数(0, 0, 1, 2), [{ when: '*', do: 'patrol', zone: 'anjie' }])
  .群('gou', 'dog', 'xizhong', 数(1, 1, 1, 1)).群('ge', 'pigeon', 'guangchang', 数(1, 1, 1, 0)).群('ou', 'gull', 'matou-d', 数(1, 1, 0, 0));
城.写();
