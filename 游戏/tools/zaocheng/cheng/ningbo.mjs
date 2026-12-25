// 宁波（1700 年前后）：三条江碰头的丝港，大清的远港。运行：node tools/zaocheng/cheng/ningbo.mjs
// 每一样都要比福州少（tests/shili.test.ts 会量），文件末尾把几个数打出来对着看。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 56, 深 = 48, 岸 = 33, 东岸 = 47; // 南边的水从 z=33 起，东边的水从 x=47 起
const 城 = 开城({
  id: 'ningbo', 名: '宁波', 样式: 'chinese', 宽, 深, 底: 5, 地: 'g',
  说明:
    '1700 年前后的宁波（合成布局，凭一般知识）。图的南 = 真实的东，图的东 = 真实的北。南边横着的是奉化江，东边竖着的是姚江，两条江在东南角碰头，合成甬江流到海里去，这里就叫三江口。奉化江上的灵桥是一排并起来的船，上面铺木板；过了桥是江东，姚江那边是江北，那时都还是田地和人家。湖州的生丝走运河进姚江，在江边的丝行过秤；去长崎的唐船在码头外等顺风。为了好玩挪过、缩过的：江面缩窄了；天封塔真的在城里偏南，这里挪到城门正后面，隔着门洞就看得见；天后宫和税关都收拢到码头边上；天后宫背后停丝船的小河埠是添的；真的城里是平地，这里从江边往城里慢慢垫高，好让后面的街看得见；城墙只画了城门两边一小段；天一阁、月湖没有画。',
});

// ---------------- 地 ----------------
// 从江边往城里慢慢高上去：码头 3 级，江边街 5 级，横街 7 级，城门里慢慢升到 12 级；一格只差一级，到处走得上去
城.铺(0, 岸, 宽, 深 - 岸, '~').铺(东岸, 0, 宽 - 东岸, 深, '~');
for (let z = 0; z < 11; z++) for (let x = 0; x < 东岸; x++) 城.抬(x, z, 1, 1, Math.max(7, Math.min(12, 18 - z) - Math.max(0, x - 29))); // 城里高、江边低，往东也慢慢低下去
城.抬(0, 11, 东岸, 8, 7).抬(0, 19, 东岸, 1, 6).抬(0, 20, 东岸, 8, 5).抬(0, 28, 东岸, 5, 3);
城.铺(1, 15, 44, 13, 'e').铺(1, 6, 31, 2, 'e'); // 横街、江边街和两街中间；城门里的小路
城.铺(1, 16, 37, 2, 'f').铺(1, 25, 44, 2, 'f').铺(11, 4, 3, 24, 'f'); // 街心铺石板；从江边穿过城门直通塔下
城.铺(38, 23, 9, 5, 'f').铺(45, 16, 2, 12, 'Q'); // 庙前空地和姚江边的石岸
城.铺(2, 28, 45, 5, 'Q').铺(0, 28, 2, 3, 'g').铺(0, 31, 2, 2, 's').抬(0, 32, 2, 1, 2); // 西头是江滩
for (const [x, n] of [[3, 3], [11, 3], [24, 5], [39, 5]]) { 城.铺(x, 28, n, 1, 'f'); for (let i = 0; i < n; i++) 城.阶(x + i, 28, { height: 0.5 }); }
城.抬(38, 14, 9, 1, 6).抬(37, 15, 1, 4, 6).抬(38, 15, 9, 13, 5); // 天后宫坐在江边街那一层
城.铺(39, 9, 8, 7, '~'); // 庙后的小河埠，丝船从姚江拐进来停
城.铺(27, 岸, 3, 5, 'Q').抬(27, 岸, 3, 5, 3); // 栈桥
城.铺(0, 43, 25, 5, 'g').抬(0, 43, 25, 5, 3).铺(11, 43, 3, 5, 'e'); // 江东
for (let z = 岸; z < 43; z++) 城.铺(11, z, 3, 1, z % 2 ? 's' : 'e').抬(11, z, 3, 1, 2); // 浮桥的板道：一深一浅，像一块块木板
for (const z of [9, 11, 13]) 城.铺(33, z, 5, 1, 'e'); // 大宅前的菜地：一垄土一垄草
for (const z of [44, 46]) 城.铺(7, z, 3, 1, 'e').铺(22, z, 3, 1, 'e');
城.铺(55, 0, 1, 9, 'g').抬(55, 0, 1, 9, 3); // 江北的岸，只露一条边

// ---------------- 楼 ----------------
const 白 = (variant, o = {}) => ({ wall: 'whitewash', roofTile: 'slate', features: ['crenellated'], variant, ...o });
const 木 = (variant, o = {}) => 白(variant, { wall: 'timber', ...o });
城.楼('ta', '天封塔', 'landmark', 10, 0, 4, 4, 5, { roof: 'hip', wall: 'brick', roofTile: 'slate', features: ['belltower'], floorHeight: 2.4, variant: 11 });
城.楼('zhai-1', null, 'house', 2, 0, 5, 4, 2, 白(6, { floorHeight: 2.2 }));
城.楼('zhai-2', null, 'house', 17, 0, 4, 4, 1, 白(1));
城.楼('zhai-3', null, 'house', 24, 0, 5, 4, 2, 木(4, { floorHeight: 2.2 }));
城.楼('dazhai', '丝商大宅', 'house', 34, 0, 8, 7, 1, 白(2));
城.楼('kezhan', '三江客栈', 'inn', 1, 11, 6, 4, 2, 木(4, { floorHeight: 2, features: ['crenellated', 'sign'] }));
城.楼('buzhuang', '绣布庄', 'shop', 18, 11, 5, 4, 2, 白(3, { floorHeight: 2, features: ['crenellated', 'sign'] }));
城.楼('nanbei', '南北货行', 'shop', 26, 11, 5, 4, 1, 白(9, { floorHeight: 2.4 }));
// 楼的种类也管屋里是谁：丝行、铜木行写 warehouse 才是自家管事，写 shop 会成绣布庄掌柜和铁匠，写 guild 会成税关书办
城.楼('yanliang', '盐粮行', 'shop', 2, 20, 6, 4, 1, 白(1, { floorHeight: 2.4 }));
城.楼('tongmu', '铜木行', 'warehouse', 16, 20, 5, 4, 1, 木(5, { floorHeight: 2.4 }));
城.楼('haiguan', '浙海关', 'harbor', 23, 20, 6, 4, 1, 白(3, { roof: 'hip', floorHeight: 2.4 }));
城.楼('husi', '湖丝行', 'warehouse', 31, 20, 6, 4, 1, 白(1, { floorHeight: 2.4 }));
城.楼('tianhou', '天后宫', 'temple', 39, 16, 6, 7, 1, { wall: 'whitewash', variant: 11 });
城.楼('jiangdong-1', null, 'house', 3, 43, 4, 3, 1, 白(1));
城.楼('jiangdong-2', null, 'house', 18, 43, 4, 3, 1, 木(6));

// ---------------- 船 ----------------
城.船('tangchuan', 40.2, 38.9, 16, 5, 'junk', { label: '等风去长崎的唐船' }).船('fuchuan', 46.4, 45, 14, 4.4, 'junk', { label: '福州来的木材船', sails: 'set' });
for (const [i, z] of [34, 36, 38, 40, 42].entries()) 城.船(`qiao-w${i + 1}`, 9.35, z, 3.2, 1.4, 'sampan', { label: '灵桥的船' }).船(`qiao-e${i + 1}`, 15.65, z, 3.2, 1.4, 'sampan', { label: '灵桥的船' });
城.船('si-1', 43, 10.6, 6, 1.9, 'sampan', { label: '湖州来的丝船' }).船('si-2', 48.6, 23, 6, 1.9, 'sampan', { heading: 'z', label: '湖州来的丝船' }).船('shan-1', 22.4, 34.6, 6, 1.9, 'sampan').船('shan-2', 3.6, 35, 6, 1.9, 'sampan')
  .船('yu-1', 21.6, 39.8, 7, 2.2, 'fishing', { sails: 'set' }).船('yu-3', 51.6, 30, 7, 2.2, 'fishing', { sails: 'set' }).船('yu-2', 31, 44.6, 7, 2.2, 'fishing').船('du', 51.2, 6.5, 6, 1.9, 'sampan', { label: '去江北的渡船' });

// ---------------- 摆设：占了的格子不许再放，撞上就报出来 ----------------
城.摆多('wall', [[7, 11], [9, 11], [10, 11], [14, 11], [15, 11], [17, 11]]).摆多('tower', [[8, 11], [16, 11]]).摆多('gate', [[11, 11], [12, 11], [13, 11]]);
const 格 = (x, z) => `${x},${z}`, 占 = new Set([...城.stairs, ...城.props.filter((p) => p.type !== 'boat')].map((s) => 格(s.x, s.z)));
for (const b of 城.buildings) {
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) 占.add(格(x, z));
  const 门 = b.x + Math.floor((b.w - 1) / 2), 空 = b.kind === 'house' || b.kind === 'landmark' ? 2 : 4; for (let i = 0; i < 空; i++) for (const j of i < 2 ? [-1, 0, 1] : [0]) 占.add(格(门 + j, b.z + b.d + i));
}
for (const s of 城.stairs) for (const d of [-1, 1]) 占.add(格(s.x, s.z + d));
for (let z = 岸 - 1; z < 45; z++) for (const x of [11, 12, 13]) 占.add(格(x, z)); // 浮桥和两头不许放东西
const 摆 = (type, 们, o = {}) => { for (const [x, z, 外 = {}] of 们) { if (占.has(格(x, z)) || 城.地面[z]?.[x] === '~') { console.warn(`没摆：${type} ${x},${z}`); continue; } 占.add(格(x, z)); 城.摆(type, x, z, { ...o, ...外 }); } };
const 摊 = (们, 前缀) => { const 好 = 们.filter(([x, z]) => { const 行 = !占.has(格(x, z)) && !占.has(格(x + 1, z)); if (!行) console.warn(`没摆：摊子 ${x},${z}`); return 行; }); for (const [x, z] of 好) 占.add(格(x, z)).add(格(x + 1, z)); 城.摊们(好, 前缀); };
摊([[8, 15], [15, 15], [24, 15], [33, 16]], 'heng'); 摊([[9, 24], [29, 24]], 'jiang'); 摊([[17, 30], [36, 30]], 'an');
// 中式的树：0 大榕（当樟树用），1 竹，2 橘，13 樱（当桃花用），14 红枫（当乌桕用）
const 樟 = 0, 竹 = 1, 橘 = 2, 桃 = 13, 乌桕 = 14;
摆('tree', Array.from({ length: 9 }, (_, z) => [55, z]), { variant: 竹 }); // 江北岸边的竹林
摆('tree', [[1, 0], [44, 1]], { variant: 樟 });
摆('tree', [[8, 1], [15, 1], [32, 1], [0, 43], [24, 43], [2, 10], [5, 10], [20, 10], [7, 0], [16, 0]], { variant: 竹 });
摆('tree', [[22, 1], [43, 3], [2, 43]], { variant: 桃 });
摆('tree', [[30, 1], [45, 5], [22, 43]], { variant: 乌桕 });
摆('tree', [[29, 0], [23, 0], [33, 0], [0, 12]], { variant: 橘 });
摆('lantern', [[8, 5], [15, 5], [7, 17], [15, 18], [24, 18], [32, 15], [9, 27], [15, 27], [22, 27], [30, 27], [38, 24], [45, 24], [3, 30], [10, 31], [15, 31], [24, 31], [33, 29], [43, 30], [29, 36], [14, 43]]);
摆('bollard', [[7, 32], [18, 32], [25, 32], [32, 32], [40, 32], [46, 21], [27, 35]]);
摆('cargo-pile', [[5, 31], [19, 29], [21, 31], [31, 32], [35, 32], [39, 30], [44, 29], [38, 26], [21, 23], [46, 25]]);
摆('crate', [[6, 31], [22, 31], [34, 32], [45, 29]], { stack: 2 }); 摆('crate', [[20, 29], [38, 30], [30, 32], [22, 23]]);
摆('barrel', [[1, 23], [1, 22], [8, 23], [8, 22]]);
摆('jars', [[1, 15], [7, 15], [17, 15], [23, 14], [25, 14], [31, 14], [16, 47], [30, 23]]);
摆('spice-baskets', [[26, 16], [31, 16]]); 摆('handcart', [[14, 25], [23, 30]]); 摆('well', [[23, 8], [37, 10]]); 摆('rope-anchor', [[8, 30], [42, 32]]);
城.摆('net-rack', 0, 31).摆('net-rack', 7, 47).摆('fish-rack', 0, 29);
城.拉('qi-1', 'bunting', [38, 27], [46, 27], 3.2).拉('qi-2', 'bunting', [16, 19], [22, 19], 3.2).拉('si-xian', 'laundry-line', [33, 14], [38, 14], 2.3).拉('yi-1', 'laundry-line', [17, 6], [22, 6], 2.3);

// ---------------- 人 ----------------
城.泊(28, 37).生(28.5, 30.5);
城.信('xin-fuzhou', '福州来的木客', 31, 30, 'min-sailor', { palette: 'ochre' }).信('xin-nagasaki', '跑长崎的唐船主', 25, 30, 'min-gentry', { palette: 'plum' }).信('xin-suzhou', '苏州来的绸布客', 21, 30, 'min-gentry', { palette: 'teal' });
城.块('matou', '三江口码头', ['quay', 'work'], [[2, 29, 43, 4]]).块('jiangjie', '江边街', ['street', 'market'], [[1, 25, 37, 3], [9, 24, 2, 1], [29, 24, 2, 1]]).块('hengjie', '横街', ['street', 'market'], [[1, 16, 36, 3], [8, 15, 2, 1], [15, 15, 2, 1], [24, 15, 2, 1]])
  .块('miaoqian', '天后宫前', ['plaza', 'religious'], [[39, 24, 7, 4]]).块('taxia', '天封塔下', ['religious', 'residential'], [[1, 5, 30, 4]]).块('caiyuan', '大宅前的菜地', ['garden', 'work'], [[32, 8, 7, 6]])
  .块('lingqiao', '灵桥', ['street'], [[11, 33, 3, 10]]).块('jiangdong', '江东人家', ['residential'], [[7, 45, 11, 3]]);
城.点('cheng', 'work', '称生丝', 34, 25).点('shou', 'guard', '守税关', 23, 25).点('shui', 'fetch-water', '打水', 23, 9).点('bai', 'pray', '拜天后', 43, 25, { facing: 'up' }).点('kan', 'look-out', '看风向', 27, 37).点('chu', 'work', '锄菜', 35, 10).点('ta', 'look-out', '看塔', 14, 7, { facing: 'up' });
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 搬 = (from, to, item) => [{ when: 'day', do: 'carry', from, to, item }, 逛('matou')], 卖 = (zone) => [{ when: '*', do: 'work', zone }];
城.群('fu-1', 'min-porter', 'matou', 数(1, 3, 1, 0), 搬('prop:si-2', 'door:husi', 'sack')).群('fu-2', 'min-porter', 'matou', 数(1, 2, 1, 0), 搬('door:haiguan', 'prop:tangchuan', 'crate'))
  .群('shui-1', 'min-sailor', 'matou', 数(1, 2, 2, 1)).群('fan-1', 'min-vendor', 'hengjie', 数(1, 4, 1, 0), 卖('hengjie')).群('fan-2', 'min-vendor', 'matou', 数(0, 2, 1, 0), 卖('matou')).群('fan-3', 'min-vendor', 'jiangjie', 数(0, 1, 0, 0), 卖('jiangjie'))
  .群('min-1', 'min-townsman', 'jiangjie', 数(1, 1, 1, 0)).群('min-2', 'min-townsman', 'lingqiao', 数(0, 1, 1, 0)).群('min-3', 'min-townsman', 'caiyuan', 数(1, 1, 0, 0), 卖('caiyuan'))
  .群('niang-1', 'min-woman', 'hengjie', 数(0, 1, 1, 0)).群('niang-2', 'min-woman', 'miaoqian', 数(1, 1, 1, 0)).群('hai', 'min-child', 'taxia', 数(0, 2, 1, 0))
  .群('shang', 'min-gentry', 'jiangjie', 数(0, 1, 1, 0)).群('chai', 'min-runner', 'jiangjie', 数(0, 1, 1, 1)).群('geng', 'min-watchman', 'hengjie', 数(1, 0, 1, 1)).群('gou', 'dog', 'jiangdong', 数(1, 1, 1, 1)).群('ou', 'gull', 'matou', 数(1, 1, 0, 0));
城.写();
const 几 = (t) => 城.props.filter((p) => p.type === t).length, 人数 = (时) => 城.population.reduce((a, g) => a + g.count[时], 0);
console.log(`面积 ${宽 * 深}，楼 ${城.buildings.length}（14–16），摆设 ${城.props.length}（130–145），灯笼 ${几('lantern')}（17–20），人 黎明${人数('dawn')} 白天${人数('day')}（21–25） 黄昏${人数('dusk')} 夜里${人数('night')}`);
