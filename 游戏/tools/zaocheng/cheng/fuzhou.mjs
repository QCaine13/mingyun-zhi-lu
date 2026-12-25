// 福州（1700 年前后）：闽江放下来的杉木在城南的南台上岸。运行：node tools/zaocheng/cheng/fuzhou.mjs
// 大清势力的近港：每一样都要比泉州小一圈、比宁波大一圈（tests/shili.test.ts 会量），文件末尾自己先数一遍。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 64, 深 = 56, 岸 = 37; // 江水从 z=37 起
const 城 = 开城({
  id: 'fuzhou', 名: '福州', 样式: 'chinese', 宽, 深, 底: 4, 地: 'e', 边: { south: 'water' },
  说明:
    '1700 年前后（康熙年间）的福州城南，闽江北岸的南台（合成布局，凭一般知识）。图的南 = 真实的南，南边是闽江。船不进城，都停在这儿。西边一块是木场：上游放下来的杉木排停在江边，拖上滩，堆在棚子前面。一条小河浜从江里进来，绕过木场和大街背后，代表南台通江的几条内河。大街北边是琉球馆（柔远驿），琉球来的贡船停在东边码头外。河浜北边是天后宫；最远处西边乌山脚下是乌塔，东边于山脚下是白塔。为了好玩挪过、缩过的：两座塔真的在城墙里面，离江边有好几里路，这里拉近了；城墙、衙门、三坊七巷都没画；琉球馆和天后宫真的在更东边的河口；万寿桥真的有几十个桥墩、一百多丈长，这里只画一小段，落在江心的中洲上，亭子和榕树是配的；天后宫的绿琉璃瓦也是为了好认。',
});

// ---------------- 地 ----------------
// 江边平地 4 级；河浜北边是一级缓坡台地，6 级；天后宫的石台 8 级；东西两座小山 8 级。一格只升 1 级的坡不用台阶就走得上去
const 缓 = (x0, z0, x1, z1, 级) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) 城.高度[z][x] = 级(x, z); };
/** 一条南北向的路或桥，从北往南每格几级 */
const 坡 = (x, z, w, 们, 料 = 'f') => 们.forEach((级, i) => 城.铺(x, z + i, w, 1, 料).抬(x, z + i, w, 1, 级));
城.铺(0, 0, 宽, 12, 'g').抬(0, 0, 39, 12, 6).抬(39, 0, 25, 8, 6);
缓(0, 0, 12, 8, (x, z) => Math.max(6, Math.min(8, 17 - x, 13 - z))); // 乌山脚
缓(51, 0, 63, 7, (x, z) => Math.max(6, Math.min(8, x - 45, 12 - z))); // 于山脚
城.铺(0, 岸, 宽, 深 - 岸, '~');
城.铺(13, 12, 3, 25, '~').铺(0, 12, 42, 3, '~').铺(39, 8, 3, 7, '~').铺(39, 8, 25, 3, '~'); // 河浜：从江里往北，再贴着大街背后往东西两头流出去
// 天后宫的石台和台阶
城.铺(25, 0, 10, 9, 'f').抬(25, 0, 10, 9, 8).铺(27, 9, 5, 1, 'f').铺(24, 10, 12, 2, 'f');
for (let x = 27; x < 32; x++) 城.阶(x, 9, { height: 0.5 });
// 路
城.铺(8, 7, 17, 2, 'e').铺(36, 5, 21, 2, 'e').铺(54, 7, 3, 1, 'e').铺(36, 7, 3, 4, 'e').铺(54, 11, 3, 8, 'e'); // 山脚的土路
城.铺(16, 19, 41, 6, 'f').铺(16, 25, 41, 5, 'e').铺(30, 25, 4, 5, 'f').铺(44, 25, 5, 5, 'f'); // 南台大街和通码头的两条路
城.铺(0, 15, 2, 15, 'g').铺(2, 15, 11, 4, 'g').铺(61, 11, 3, 19, 'g').铺(43, 11, 15, 8, 'g').铺(16, 15, 6, 4, 'e').铺(43, 18, 14, 1, 'f');
城.铺(16, 30, 40, 7, 'Q');
// 西边木场的滩、东边的渔滩：一步一步低到水边
for (const [x, w] of [[0, 13], [56, 8]]) 坡(x, 30, w, [4, 4, 3, 3, 2, 2, 1], 's');
// 桥：天后宫前、去乌山、去于山，大街上的石拱桥，码头那头的平石板桥
坡(27, 12, 5, [6, 6, 5, 4]); 城.铺(28, 15, 3, 4, 'f');
坡(10, 12, 2, [6, 5, 5]); 坡(54, 8, 3, [6, 5, 5]);
城.铺(12, 19, 5, 5, 'f'); [4, 5, 6, 5, 4].forEach((级, i) => 城.抬(12 + i, 19, 1, 5, 级));
城.铺(13, 30, 3, 2, 'f').抬(13, 30, 3, 2, 5);
城.铺(31, 岸, 3, 7, 'Q'); // 主栈桥
// 中洲：外圈低的沙滩，往里慢慢高
const 洲 = { x: 44, z: 52.4, rx: 9, rz: 4.6 };
for (let z = 46; z < 深; z++) for (let x = 30; x < 58; x++) {
  const r = Math.hypot((x + 0.5 - 洲.x) / 洲.rx, (z + 0.5 - 洲.z) / 洲.rz); if (r > 1) continue;
  const 级 = r > 0.86 ? 2 : r > 0.7 ? 3 : 4; 城.铺(x, z, 1, 1, 级 < 4 ? 's' : 'g').抬(x, z, 1, 1, 级);
}
// 万寿桥：中间走三格，两边各一格栏杆；每隔几格是一个桥墩，栏杆往外鼓一格
坡(42, 岸, 5, [5, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 5]);
const 墩 = [39, 43, 47];
for (const z of 墩) 坡(41, z, 7, [6]);
城.铺(43, 49, 3, 3, 'f').铺(41, 51, 7, 2, 'f');

// ---------------- 楼 ----------------
const 鞍 = { roof: 'gable', roofTile: 'plastered', wall: 'whitewash' }; // 白灰墙、灰瓦、马鞍形防火墙
const 楼 = (id, 名, kind, x, z, w, d, f, v, o = {}) => 城.楼(id, 名, kind, x, z, w, d, f, { ...鞍, variant: v, ...o, features: ['crenellated', ...(o.features ?? [])] });
const 塔 = (id, 名, x, wall) => 城.楼(id, 名, 'landmark', x, 0, 4, 4, 5, { roof: 'hip', wall, roofTile: 'slate', features: ['belltower'], floorHeight: 2.5, variant: 11 });
// 河浜北边：两座塔，中间是天后宫和几户人家
塔('wuta', '乌塔', 5, 'stone'); 塔('baita', '白塔', 56, 'whitewash');
楼('dacuo', '陈家大厝', 'house', 12, 0, 7, 7, 1, 8);
城.楼('tianhou', '天后宫', 'temple', 26, 0, 8, 7, 1, { roof: 'gable', wall: 'whitewash', roofTile: 'glazed', features: ['crenellated'], variant: 11 }); // 只有它盖琉璃瓦，灰瓦堆里一眼认得出；马鞍墙，不起闽南的燕尾脊
楼('shan-1', null, 'house', 39, 0, 5, 4, 1, 6);
// 大街北边
楼('muhang', '杉木行', 'shop', 4, 15, 6, 4, 1, 4, { wall: 'timber' });
楼('chalou', '桥头茶楼', 'tavern', 17, 15, 4, 4, 2, 7, { wall: 'timber', floorHeight: 2.3, features: ['sign'] });
楼('dianqing', '靛青行', 'shop', 22, 15, 5, 4, 1, 5);
楼('kezhan', '台江客栈', 'inn', 32, 15, 6, 4, 2, 4, { wall: 'timber', features: ['sign'] });
楼('choubu', '绸布庄', 'shop', 39, 15, 4, 4, 2, 3, { floorHeight: 2.2, features: ['sign'] });
楼('liuqiu', '琉球馆', 'guild', 46, 11, 8, 7, 1, 1, { floorHeight: 3.2, features: ['belltower'] }); // 墙高门小，门前一对旗杆
楼('jie-1', null, 'house', 57, 15, 4, 4, 1, 1);
// 大街南边，背朝街、门朝江，都是一层
楼('mupeng', '木料棚', 'shipyard', 1, 25, 8, 4, 1, 1, { wall: 'timber' });
楼('shuiguan', '南台税关', 'harbor', 17, 26, 6, 4, 1, 13);
楼('mitang', '米糖行', 'shop', 25, 25, 5, 4, 1, 14, { features: ['sign'] });
楼('tiepu', '铁器铺', 'shop', 35, 26, 4, 4, 1, 9, { wall: 'stone', features: ['chimney'] });
楼('chaci', '茶瓷行', 'shop', 40, 25, 4, 4, 1, 12, { features: ['sign'] });
楼('jiang-1', null, 'house', 50, 25, 4, 4, 1, 2);
楼('yujia', null, 'house', 57, 26, 4, 4, 1, 8, { wall: 'timber' });
城.楼('ting', '中洲亭', 'landmark', 48, 50, 3, 3, 1, { roof: 'dome', wall: 'timber', roofTile: 'slate', variant: 2 });

// ---------------- 船和江上的杉木排 ----------------
城.船('fuchuan-1', 21.5, 42.4, 16, 5, 'junk', { label: '装杉木的福船' }).船('fuchuan-2', 19.6, 52.9, 15, 4.8, 'junk', { sails: 'set', label: '往宁波去的福船' }).船('gongchuan', 56.2, 42.4, 14, 4.6, 'junk', { label: '琉球来的贡船' });
// 木排：几根大杉木并排扎成一片。引擎里没有木排，用独木舟的船型拉长、贴着放（长到 10 就会多出货舱，所以都短一点）
城.船('pai-1', 5.8, 41, 9.6, 3.8, 'raft', { label: '杉木排' }).船('pai-2', 31.2, 49, 9, 3, 'raft', { label: '杉木排' }).船('pai-3', 5.2, 45.2, 9, 3, 'raft', { label: '杉木排' });
城.船('ting-1', 14.5, 27, 5, 1.6, 'sampan', { heading: 'z' }).船('ting-2', 37.6, 39.6, 6, 1.9, 'sampan').船('ting-3', 36.8, 44, 6, 1.9, 'sampan').船('ting-4', 32, 52.4, 5, 1.8, 'sampan', { label: '撑排的小船' }).船('ting-5', 60, 38.4, 5, 1.7, 'sampan')
  .船('yu-1', 59.4, 48, 7, 2.2, 'fishing').船('yu-2', 6, 49.4, 7, 2.2, 'fishing', { sails: 'set' });

// ---------------- 摆设：占了的格子不许再放，撞上就报出来 ----------------
const 格 = (x, z) => `${x},${z}`, 占 = new Set(城.stairs.map((s) => 格(s.x, s.z)));
for (const b of 城.buildings) {
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) 占.add(格(x, z));
  const 门 = b.x + Math.floor((b.w - 1) / 2), 空 = b.kind === 'house' || b.kind === 'landmark' ? 2 : 4; for (let i = 0; i < 空; i++) for (const j of i < 2 ? [-1, 0, 1] : [0]) 占.add(格(门 + j, b.z + b.d + i));
}
for (const s of 城.stairs) for (const d of [-1, 1]) 占.add(格(s.x, s.z + d));
const 摆 = (type, 们, o = {}, 长 = 1) => { for (const [x, z, 外 = {}] of 们) { const 格们 = Array.from({ length: 长 }, (_, i) => [x + i, z]); if (格们.some(([a, b]) => 占.has(格(a, b)) || (城.地面[b]?.[a] ?? '~') === '~')) { console.warn(`没摆：${type} ${x},${z}`); continue; } for (const [a, b] of 格们) 占.add(格(a, b)); 城.摆(type, x, z, { ...o, ...外 }); } };
const 摊 = (们, 前缀) => { const 好 = 们.filter(([x, z]) => { const 行 = !占.has(格(x, z)) && !占.has(格(x + 1, z)); if (!行) console.warn(`没摆：摊子 ${x},${z}`); return 行; }); for (const [x, z] of 好) 占.add(格(x, z)).add(格(x + 1, z)); 城.摊们(好, 前缀); };
// 桥栏：万寿桥两边（桥墩处往外鼓）、大街上的石拱桥、天后宫前的桥
for (let z = 岸 + 1; z < 48; z++) { const 鼓 = 墩.includes(z) ? 1 : 0; 摆('balustrade', [[42 - 鼓, z], [46 + 鼓, z]]); }
摆('balustrade', [[13, 19], [14, 19], [15, 19], [13, 23], [14, 23], [15, 23], [27, 12], [27, 13], [27, 14], [31, 12], [31, 13], [31, 14]]);
摊([[20, 21, 'red'], [36, 20, 'blue'], [43, 21, 'green'], [54, 21, 'red'], [31, 23, 'blue']], 'jie');
摊([[23, 33, 'red'], [33, 31, 'green'], [47, 33, 'blue'], [53, 32, 'red']], 'an');
摊([[24, 11, 'red']], 'miao'); 摊([[45, 53, 'green']], 'zhou');
const 榕 = 0, 竹 = 1, 橘 = 2, 柏 = 3, 蕉 = 5; // chinese 样式的树种，和别的样式不一样
摆('tree', [[12, 29], [22, 3], [36, 2], [2, 3], [62, 3], [50, 1], [61, 13], [55, 30], [38, 54], [1, 17]], { variant: 榕 });
摆('tree', [[44, 14], [44, 13], [45, 12], [57, 12], [58, 13], [0, 7], [10, 0], [54, 0], [46, 0]], { variant: 竹 });
摆('tree', [[45, 1], [20, 0]], { variant: 橘 }); 摆('tree', [[24, 0], [35, 0]], { variant: 柏 }); 摆('tree', [[12, 16], [45, 16]], { variant: 蕉 });
摆('lantern', [[21, 20], [27, 19], [31, 19], [38, 20], [44, 19], [55, 19], [24, 25], [34, 26], [48, 25], [2, 20], [11, 20],
  [23, 31], [31, 31], [39, 31], [46, 31], [54, 31], [16, 32], [31, 42], [42, 39], [46, 43], [42, 47], [47, 53], [26, 8], [32, 8], [21, 8], [45, 7]]);
// 靛青行门前的大染缸
摆('jars', [[22, 19], [22, 20], [22, 21], [26, 19], [26, 20], [27, 20], [23, 21], [55, 26], [24, 29], [47, 50]]);
// 木场：拖上滩的杉木，一根占三格；锯好的料堆在棚子两边
摆('beached-canoe', [[0, 31], [0, 32], [0, 33], [6, 32], [6, 33], [6, 34], [9, 34], [9, 35]], {}, 3);
摆('beached-canoe', [[57, 35]], {}, 3); 摆('net-rack', [[60, 32], [57, 33]], {}, 2); 摆('fish-rack', [[61, 34]], {}, 2);
摆('cargo-pile', [[10, 26], [20, 34], [21, 34], [29, 34], [36, 34], [50, 34], [51, 34], [40, 34]]);
摆('crate', [[19, 34], [52, 34], [30, 34], [11, 26]], { stack: 2 }); 摆('crate', [[22, 35], [37, 35], [16, 28]]);
摆('barrel', [[30, 29], [31, 29], [54, 28], [44, 28]]); 摆('spice-baskets', [[28, 20], [27, 21]]);
摆('bollard', [[19, 36], [24, 36], [36, 36], [39, 36], [49, 36], [54, 36]]); 摆('rope-anchor', [[26, 35], [48, 35]]);
摆('handcart', [[9, 21, { rot: 90 }], [42, 23], [34, 33, { rot: 90 }]]); 摆('well', [[10, 23], [37, 9]]); 摆('fountain', [[34, 11]]);
城.拉('qi-1', 'bunting', [30, 24], [34, 24], 3.4).拉('qi-2', 'bunting', [44, 27], [48, 27], 3.4).拉('yi-1', 'laundry-line', [58, 22], [61, 22], 2.3).拉('yi-2', 'laundry-line', [45, 3], [48, 3], 2.3);

// ---------------- 人 ----------------
城.泊(32, 43).生(32.5, 34.5);
城.信('xin-quanzhou', '泉州来的船主', 28, 33, 'min-gentry', { palette: 'plum' }).信('xin-ningbo', '宁波来的丝客', 38, 33, 'min-gentry', { palette: 'ochre' }).信('xin-naha', '那霸来的进贡船官', 42, 33, 'ry-townsman', { palette: 'teal' });
城.块('matou', '南台码头', ['quay', 'work'], [[17, 31, 38, 5]]).块('muchang', '木场', ['work', 'quay'], [[1, 30, 11, 6]]).块('mujie', '杉木行门前', ['street', 'work'], [[2, 20, 10, 4]])
  .块('dajie', '南台大街', ['street', 'market'], [[17, 20, 39, 4]]).块('liuqiuqian', '琉球馆门前', ['street', 'official'], [[46, 19, 8, 3]]).块('miaoqian', '天后宫前', ['religious', 'plaza'], [[24, 10, 12, 2]])
  .块('shanjiao', '塔下的小路', ['residential', 'garden'], [[8, 8, 14, 1], [36, 5, 19, 2]]).块('zhongzhou', '中洲', ['garden', 'quay'], [[38, 50, 9, 5], [43, 38, 3, 10]]).块('yutan', '渔滩', ['work', 'quay'], [[56, 30, 7, 5]]);
城.点('ju', 'work', '锯木头', 5, 31).点('ju-2', 'work', '量木头', 10, 31).点('ju-3', 'work', '扎木排', 4, 35).点('ran', 'work', '搅靛青', 24, 21).点('bu', 'work', '补渔网', 59, 32)
  .点('shui', 'fetch-water', '打水', 11, 23).点('bai', 'pray', '拜天后', 30, 8, { facing: 'up' }).点('kan', 'look-out', '看江上的船', 43, 54).点('kan-2', 'look-out', '桥上看木排', 43, 43, { facing: 'left' }).点('shou', 'guard', '税关站岗', 22, 32);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 卖 = (zone) => [{ when: '*', do: 'work', zone }], 巡 = (zone) => [{ when: '*', do: 'patrol', zone }];
城.群('mugong', 'min-porter', 'muchang', 数(2, 3, 1, 0), [{ when: 'day', do: 'work', zone: 'muchang' }, 逛('muchang')])
  .群('tiaofu', 'min-porter', 'matou', 数(2, 3, 1, 0), [{ when: 'day', do: 'carry', from: 'door:mitang', to: 'zone:matou', item: 'sack' }, 逛('matou')])
  .群('tiaofu-2', 'min-porter', 'matou', 数(1, 2, 1, 0), [{ when: 'day', do: 'carry', from: 'door:shuiguan', to: 'zone:matou', item: 'crate' }, 逛('matou')])
  .群('chuangong', 'min-sailor', 'matou', 数(2, 3, 3, 1)).群('yufu', 'min-sailor', 'yutan', 数(1, 1, 1, 1), [{ when: 'day', do: 'work', zone: 'yutan' }, 逛('yutan')])
  .群('xiaofan', 'min-vendor', 'dajie', 数(1, 4, 2, 0), 卖('dajie')).群('xiaofan-2', 'min-vendor', 'matou', 数(0, 2, 1, 0), 卖('matou'))
  .群('jieren', 'min-townsman', 'dajie', 数(1, 2, 2, 1)).群('furen', 'min-woman', 'dajie', 数(1, 2, 2, 0)).群('haizi', 'min-child', 'dajie', 数(0, 2, 1, 0))
  .群('dongjia', 'min-gentry', 'liuqiuqian', 数(0, 2, 2, 0), 聊('liuqiuqian')).群('xiangke', 'min-woman', 'miaoqian', 数(1, 1, 1, 0)).群('muke', 'min-townsman', 'mujie', 数(0, 1, 0, 0))
  .群('xiaofan-3', 'min-vendor', 'zhongzhou', 数(0, 1, 1, 0), 卖('zhongzhou')).群('youren', 'min-townsman', 'zhongzhou', 数(0, 1, 1, 0)).群('shanren', 'min-woman', 'shanjiao', 数(1, 1, 0, 0)).群('chaiyi', 'min-runner', 'matou', 数(0, 1, 1, 0), 巡('matou')).群('gengfu', 'min-watchman', 'dajie', 数(0, 0, 1, 2), 巡('dajie'))
  .群('gou', 'dog', 'dajie', 数(1, 1, 1, 1)).群('ou', 'gull', 'matou', 数(1, 1, 0, 0)).群('gezi', 'pigeon', 'miaoqian', 数(1, 1, 0, 0));

// ---------------- 自己先数一遍：样样要小于泉州（4608 格、24 栋、196 件、31 盏、39 人） ----------------
const 灯 = 城.props.filter((p) => p.type === 'lantern').length, 人 = 城.population.reduce((和, 群) => 和 + 群.count.day, 0);
console.log(`面积 ${宽 * 深}，楼 ${城.buildings.length}，摆设 ${城.props.length}，灯 ${灯}，白天的人 ${人}`);
for (const [样, 几, 少, 多] of [['面积', 宽 * 深, 3300, 3700], ['楼', 城.buildings.length, 19, 21], ['摆设', 城.props.length, 160, 175], ['灯', 灯, 25, 27], ['白天的人', 人, 32, 35]]) if (几 < 少 || 几 > 多) console.warn(`${样} ${几} 不在 ${少}–${多} 里`);
城.写();
