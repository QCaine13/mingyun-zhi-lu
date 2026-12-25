// 利马（1700 年前后）：不下雨的王城，秘鲁总督的都城。运行：node tools/zaocheng/cheng/lima.mjs
// 势力的中心城：图 66×58，楼 28–31，摆设 250–280，灯 42–46，白天的人 58–64；文件末尾自己先数一遍，出了格就报出来。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 66, 深 = 58;
const 城 = 开城({
  id: 'lima', 名: '利马', 样式: 'iberian', 宽, 深, 底: 5, 地: 's',
  说明:
    '1700 年前后的利马（合成布局，凭一般知识）。图的南 = 真实的北，也就是里马克河那边；大船停在两个时辰路外的卡亚俄，骡车进城，上船点就是河边的骡车场。为了好玩挪过、缩过的：真实的总督府在广场靠河的一边，大教堂在广场东边，这里为了让正脸朝着人，把两座都放到广场北边，总督府靠西、大教堂在当中；石桥真的从总督府背后过河，这里挪到东边；骡车场真的在城外的路口；城墙真的把河南岸整座城都围住，这里只画东西两道和东北角的一座角堡；造币厂离广场没有这么近。城墙真的是土坯，城门是石头门脸。墙外的秃山太大，图里只画了沙地。1687 年的大地震以后，楼上改用芦苇抹泥，屋顶是平的泥顶，因为这里从不下雨。画着基督的那堵土墙真的在城西的帕查卡米利亚，不在桥头；墙上的画引擎里没有，用拱龛里的十字代替。城里有许多非洲人和他们的后代，有自由的，也有被奴役的：石匠、泥瓦匠、铜匠、小贩、脚夫里都有他们。',
});

// ---------------- 地：从不下雨，全是土和沙，一棵草也没有 ----------------
// 往河边低下去：广场 11 级，商人街 5 级，骡车场 3 级，河滩 2 级、1 级。广场南沿齐着铺子的后墙，只在两条街口缓缓下坡，一格一级走得上去；广场高了，铺子就挡不住人
const 级 = (z) => (z < 19 ? 11 : z < 25 ? 29 - z : z < 34 ? 5 : z < 35 ? 4 : 3);
for (let z = 0; z < 深; z++) 城.抬(0, z, 宽, 1, 级(z));
城.抬(6, 19, 23, 5, 11).抬(33, 19, 17, 5, 11).抬(57, 19, 6, 5, 11);
for (let z = 19; z < 27; z++) 城.抬(0, z, 6, 1, z < 21 ? 11 : 31 - z); // 西头晚两格再下坡，那栋二层楼的墙脚才是平的
城.铺(1, 4, 62, 19, 'e').铺(5, 23, 59, 12, 'e').铺(6, 35, 42, 11, 'e'); // 城里的土街、骡车场
城.铺(7, 6, 47, 3, 'f'); // 总督府、大教堂、粮摊门前一条石板路
城.铺(6, 29, 58, 5, 'c').铺(29, 22, 4, 13, 'c').铺(50, 22, 4, 7, 'c').铺(50, 29, 5, 17, 'c').铺(54, 1, 3, 23, 'c').铺(54, 0, 3, 1, 'e'); // 商人街、下河的大街、去石桥的街、去城门的街
// 大教堂的台基：三级石阶
城.铺(25, 8, 12, 3, 'f').抬(26, 0, 10, 9, 13).抬(26, 9, 10, 1, 12);
// 广场当中：砖铺的十字路，喷泉立在两级石台上
城.铺(29, 11, 3, 11, 'b').铺(8, 14, 35, 3, 'b').铺(27, 12, 7, 7, 'f').抬(28, 13, 5, 5, 12).抬(29, 14, 3, 3, 13);
城.抬(6, 24, 23, 5, 5).抬(33, 24, 17, 5, 5).抬(54, 24, 10, 4, 5); // 商人街的楼脚下铺平
// 里马克河：从东流到西，岸线弯弯曲曲
const 弯 = (x, a) => Math.round(Math.sin(x * 0.21 + a) * 0.8 + Math.sin(x * 0.47 + a * 2) * 0.5);
const 北岸 = (x) => 48 + (x > 47 && x < 57 ? 0 : 弯(x, 0.6)), 南岸 = (x) => Math.min(北岸(x) + 6, Math.max(北岸(x) + 4, 53 + (x > 47 && x < 57 ? 0 : 弯(x, 2.4)))); // 河宽 4–6 格
for (let x = 0; x < 宽; x++) {
  const n = 北岸(x), m = 南岸(x), 桥头 = x > 47 && x < 57, 坎 = 桥头 ? 46 : Math.min(n - 2, 北岸(x - 1) - 1, 北岸(x + 1) - 1, 46 + 弯(x * 0.8, 4)), 南坎 = 桥头 ? m + 1 : m + 1 + Math.max(0, 弯(x * 1.6, 1)); // 高低几道坎各弯各的，不排成一级级的台阶；坎离水至少两格，旁边也不许差两级，不然画成黑石墙
  城.抬(x, 坎, 1, n - 坎, 2).抬(x, n - 1, 1, 1, 1).铺(x, 坎, 1, n - 坎, 's').铺(x, n, 1, m - n, '~').抬(x, m, 1, 南坎 - m, 1).抬(x, 南坎, 1, 深 - 南坎, 2);
}
// 石桥：桥面拱起来，两边石栏；引擎画不出桥洞，侧面看是实心的
const 栏们 = [], 桥格 = new Set();
for (let i = 0; i < 10; i++) {
  const h = Math.min(4 + i, 7, 12 - i);
  for (let j = 0; j < 5; j++) { 城.铺(50 + j, 46 + i, 1, 1, 'f').抬(50 + j, 46 + i, 1, 1, h); 桥格.add(`${50 + j},${46 + i}`); }
  if (h > 3) 栏们.push([50, 46 + i], [54, 46 + i]);
}
城.铺(50, 56, 5, 2, 'e');
// 引河水浇的菜地：一垄土一垄沙
for (let i = 0; i < 6; i++) 城.铺(1, 23 + i * 2, 4, 1, 'e');
for (const [x, z, w] of [[14, 54, 13], [14, 56, 13], [33, 54, 14], [33, 56, 14], [2, 55, 5]]) 城.铺(x, z, w, 1, 'e');

// ---------------- 楼：每栋都要写齐土坯、泥顶、平顶三样，漏一样就变回欧洲房子 ----------------
const 土 = { wall: 'adobe', roofTile: 'plastered', roof: 'flat' }; // variant 除以 4 的余数：0 赭黄 1 赭红 2 淡蓝 3 白
const 二 = (variant, o = {}) => ({ ...土, variant, floorHeight: 2.45, features: ['balcony'], ...o });
const 一 = (variant, o = {}) => ({ ...土, variant, floorHeight: 2.6, features: [], ...o });
const 楼 = 城.楼;
// 北排：从西到东一溜木箱阳台，当中是大教堂
楼('bei-1', null, 'house', 2, 0, 5, 4, 2, 二(2, { floorHeight: 2.6 }));
楼('zongdufu', '总督府', 'palace', 7, 0, 13, 6, 2, { ...土, variant: 9, floorHeight: 3.2, features: ['arcade', 'balcony'] });
楼('bei-2', null, 'house', 20, 0, 5, 4, 2, 二(3, { floorHeight: 2.6 }));
楼('dajiaotang', '利马大教堂', 'temple', 26, 0, 10, 8, 1, { ...土, variant: 0, floorHeight: 5, features: ['belltower'] });
楼('bei-3', null, 'house', 37, 0, 5, 4, 2, 二(1, { floorHeight: 2.6 }));
楼('liangshi', '大广场粮摊', 'market', 42, 0, 6, 5, 2, 二(3, { floorHeight: 2.6, features: ['arcade', 'balcony'] }));
楼('zaobi', '王家造币厂', 'bank', 48, 0, 6, 5, 2, 二(4, { floorHeight: 2.7, features: [] }));
// 广场两边
楼('xi-1', null, 'house', 2, 13, 4, 4, 1, 一(1, { door: 'east' })); // 前后挨着：高的挡的是矮的，不挡街
楼('xi-2', null, 'house', 2, 17, 4, 4, 2, 二(3, { door: 'east' }));
楼('dong-1', null, 'house', 45, 11, 5, 4, 1, 一(2, { door: 'west' }));
楼('dong-2', null, 'house', 58, 14, 5, 4, 1, 一(1));
// 商人街：铺子和客栈连成一排
楼('yangtuo', '羊驼毛布庄', 'shop', 6, 24, 6, 5, 2, 二(1));
楼('zhenzhu', '商人街珠宝铺', 'shop', 12, 24, 5, 5, 2, 二(3));
楼('yancao', '烟草铺', 'shop', 17, 24, 5, 5, 1, 一(4));
楼('kezhan', '商人街客栈', 'inn', 22, 24, 7, 5, 2, 二(2));
楼('jiuhang', '伊卡酒行', 'shop', 33, 24, 7, 5, 2, 二(0));
楼('tongjiang', '铜匠铺', 'shop', 40, 24, 5, 5, 1, 一(5));
楼('nan-1', null, 'house', 45, 24, 5, 5, 2, 二(7));
楼('qiqia', '奇恰酒馆', 'tavern', 54, 24, 5, 4, 1, 一(2));
楼('nan-3', null, 'house', 59, 24, 5, 4, 1, 一(12));
// 骡车场两边
楼('pimu', '皮木货栈', 'warehouse', 10, 35, 5, 4, 1, 一(12, { floorHeight: 2.8 }));
楼('shuiyin', '水银官栈', 'warehouse', 40, 35, 5, 4, 1, 一(3, { floorHeight: 2.8 }));
楼('xi-3', null, 'house', 1, 37, 5, 4, 1, 一(1));
// 河对岸
楼('dui-1', null, 'house', 8, 53, 5, 3, 1, 一(4, { floorHeight: 2.4 }));
楼('dui-2', null, 'house', 28, 54, 4, 3, 1, 一(3, { floorHeight: 2.4 }));
楼('dui-3', null, 'house', 59, 54, 5, 3, 1, 一(1, { floorHeight: 2.4 }));
// 城墙：东北角一座尖角的角堡，东西各一道矮土墙（借棱堡的画法：斜脚、淡黄的泥面）
const 墙 = { wall: 'plaster', roofTile: 'slate', roof: 'flat', variant: 0, features: [] };
楼('jiaobao', null, 'landmark', 58, 0, 7, 5, 1, { ...墙, floorHeight: 2.6 });
楼('qiang-dong', null, 'landmark', 64, 5, 1, 14, 1, { ...墙, floorHeight: 2 });
楼('qiang-xi', null, 'landmark', 0, 5, 1, 14, 1, { ...墙, floorHeight: 2 });
// 安静的角落：大地震没震倒的那堵土墙。借老教堂的门脸：拱龛里一个十字，墙头也立着一个
楼('tuqiang', null, 'temple', 57, 38, 7, 1, 1, { wall: 'adobe', roofTile: 'terracotta', roof: 'flat', floorHeight: 3.3, variant: 0, features: [] });

// ---------------- 摆设：占了的格子不许再放，撞上就报出来 ----------------
let 错 = 0; const 报 = (s) => { 错++; console.warn(s); };
城.摆多('balustrade', 栏们).摆('gate', 55, 0, { id: 'chengmen', label: '北城门' }).摆多('wall', [[54, 0], [56, 0], [57, 0]]);
const 格 = (x, z) => `${x},${z}`, 占 = new Set([...桥格, ...城.props.map((p) => 格(p.x, p.z))]);
for (const b of 城.buildings) {
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) 占.add(格(x, z));
  const 门x = b.x + Math.floor((b.w - 1) / 2), 门z = b.z + Math.floor((b.d - 1) / 2), 空 = b.kind === 'house' || b.kind === 'landmark' ? 2 : 4; // 铺子一律空 4 格
  for (let i = 0; i < 空; i++) for (const j of i < 2 ? [-1, 0, 1] : [0]) 占.add(b.door === 'east' ? 格(b.x + b.w + i, 门z + j) : b.door === 'west' ? 格(b.x - 1 - i, 门z + j) : 格(门x + j, b.z + b.d + i));
}
const 泊处 = [31, 43], 信们 = [[27, 42], [36, 41], [23, 39], [58, 40], [58, 41], [58, 42]];
for (const [x, z] of [泊处, [31, 40], [31, 41], [31, 42], ...信们]) 占.add(格(x, z));
const 两格 = { 'net-rack': 2, 'fish-rack': 2, 'beached-canoe': 3 };
const 摆 = (type, 们, o = {}) => { for (const [x, z, 外 = {}] of 们) {
  const 格们 = Array.from({ length: 两格[type] ?? 1 }, (_, i) => [x + i, z]);
  if (格们.some(([a, b]) => 占.has(格(a, b)) || (城.地面[b]?.[a] ?? '~') === '~')) { 报(`没摆：${type} ${x},${z}`); continue; }
  for (const [a, b] of 格们) 占.add(格(a, b)); 城.摆(type, x, z, { ...o, ...外 });
} };
const 摊 = (们, 前缀) => { const 好 = 们.filter(([x, z]) => { const 行 = !占.has(格(x, z)) && !占.has(格(x + 1, z)); if (!行) 报(`没摆：摊子 ${x},${z}`); return 行; }); for (const [x, z] of 好) 占.add(格(x, z)).add(格(x + 1, z)); 城.摊们(好, 前缀); };
// 总督府拱廊前的一溜小摊；广场上两片集市；商人街和骡车场各几个
摊([[7, 8, 'red'], [9, 8, 'blue'], [15, 8, 'green'], [17, 8, 'red'], [19, 8, 'blue'], [21, 8, 'red']], 'lang');
摊([[10, 12, 'green'], [14, 12, 'red'], [18, 12, 'blue'], [22, 12, 'green'], [11, 18, 'blue'], [15, 18, 'green'], [19, 18, 'red'], [23, 18, 'blue']], 'guang');
摊([[37, 11, 'red'], [41, 11, 'blue'], [36, 18, 'green'], [40, 18, 'red'], [46, 18, 'blue']], 'dong');
摊([[10, 33, 'green'], [17, 33, 'red'], [38, 33, 'blue'], [45, 33, 'green']], 'jie');
// 树只在河边和院子里：2 橄榄，5 椰枣，15 柳，0 阔叶。柳树多半种在南岸水边，挡的是水，不挡人
const 南 = (x, 退 = 0) => [x, 南岸(x) + 退];
摆('tree', [[15, 46], [46, 46], 南(14), 南(23), 南(37), 南(45), 南(56)], { variant: 15 });
摆('tree', [[1, 22], [3, 26], [1, 29], [4, 31], 南(3, 1), 南(18, 1), 南(26, 1), 南(33, 1), 南(41, 1)], { variant: 2 });
摆('tree', [[65, 41], [65, 56], [1, 35]], { variant: 0 });
摆('tree', [[3, 6], [2, 10], [62, 8], [62, 22], [25, 0], [36, 0], [62, 30]], { variant: 5 });
摆('lantern', [
  [6, 7], [14, 10], [24, 9], [37, 9], [43, 8], [53, 8], [57, 7],
  [27, 12], [33, 12], [27, 18], [33, 18], [8, 15], [17, 15], [41, 15], [7, 21], [13, 21], [21, 21], [28, 21], [33, 21], [43, 20],
  [57, 13], [53, 18], [57, 21], [62, 21],
  [6, 33], [13, 33], [21, 33], [28, 33], [33, 33], [41, 33], [49, 33], [56, 33], [63, 33],
  [18, 37], [38, 37], [18, 44], [25, 45], [37, 45], [47, 41], [7, 42],
  [49, 45], [55, 45], [56, 39], [49, 56], [55, 56], [26, 56],
]);
// 骡车场：等着上路的货、骡车、拴骡桩、饮水的井
摆('handcart', [[21, 36, { rot: 90 }], [25, 36], [35, 36, { rot: 90 }], [20, 42], [40, 42], [34, 45], [48, 36], [59, 9], [12, 30], [51, 14]]);
摆('cargo-pile', [[19, 39], [19, 40], [20, 39], [22, 37], [28, 36], [29, 36], [36, 38], [37, 39], [38, 40], [37, 43], [8, 40], [9, 41], [8, 36], [47, 38], [47, 39], [46, 43], [39, 39], [42, 6], [47, 6], [47, 7], [34, 31], [28, 31], [48, 16], [49, 16]]);
摆('crate', [[21, 39], [23, 36], [30, 36], [36, 39], [38, 41], [9, 40], [46, 42], [39, 40], [33, 30], [47, 44]], { stack: 2 });
摆('crate', [[20, 40], [24, 37], [38, 39], [9, 36], [48, 39], [39, 43], [45, 31], [10, 13], [22, 45]]);
摆('bollard', [[20, 45], [23, 44], [28, 45], [33, 45], [35, 43], [26, 38], [34, 39]]);
摆('barrel', [[33, 31], [34, 30], [40, 30], [40, 31], [39, 31], [30, 45], [17, 40], [17, 41], [8, 41], [49, 38], [16, 30], [56, 9], [15, 40]]);
摆('jars', [[33, 29], [40, 29], [29, 12], [31, 12], [34, 15], [26, 15], [28, 32], [21, 31], [11, 14], [15, 14], [38, 13], [42, 13], [59, 11], [44, 16], [6, 23], [5, 35], [6, 40], [57, 40], [57, 41], [63, 40], [14, 57], [33, 56], [1, 7], [62, 19], [44, 31], [49, 19]]);
摆('spice-baskets', [[13, 13], [17, 11], [21, 13], [10, 19], [14, 19], [18, 19], [22, 19], [39, 12], [38, 19], [42, 19], [46, 7], [45, 7], [8, 9], [16, 9], [20, 9], [12, 33], [40, 34], [56, 56], [48, 18], [16, 55], [36, 57], [3, 24]]);
摆('well', [[23, 42], [59, 21], [3, 34], [25, 57]]);
摆('fountain', [[30, 15]]);
城.拉('qi-1', 'bunting', [28, 23], [33, 23], 3.4).拉('qi-2', 'bunting', [9, 17], [17, 17], 3.2).拉('qi-3', 'bunting', [35, 13], [43, 13], 3.2).拉('qi-4', 'bunting', [18, 17], [26, 17], 3.2);
城.拉('yi-1', 'laundry-line', [58, 19], [63, 19], 2.2).拉('yi-2', 'laundry-line', [1, 43], [6, 43], 2.2).拉('yi-3', 'laundry-line', [33, 55], [37, 55], 2.2).拉('yi-4', 'laundry-line', [1, 11], [5, 11], 2.2);
const 挂 = (type, id, building, t, h) => 城.props.push({ id, type, attach: { building, side: 'south', t, h } });
挂('wall-torch', 'zhu-1', 'tuqiang', 0.16, 1.5); 挂('wall-torch', 'zhu-2', 'tuqiang', 0.84, 1.5);
挂('wall-torch', 'huo-1', 'zongdufu', 0.04, 2.3); 挂('wall-torch', 'huo-2', 'zongdufu', 0.96, 2.3); 挂('wall-torch', 'huo-3', 'shuiyin', 0.12, 2);
挂('wall-flag', 'q-1', 'zongdufu', 0.1, 6); 挂('wall-flag', 'q-2', 'zongdufu', 0.9, 6); 挂('wall-flag', 'q-3', 'zaobi', 0.5, 5);

// ---------------- 人 ----------------
城.泊(...泊处, '坐骡车下卡亚俄').生(31.5, 37.5);
城.信('xin-cartagena', '翻山来的信差', 27, 42, 'pe-porter', { palette: 'olive' }).信('xin-acapulco', '阿卡普尔科来的绸缎商', 36, 41, 'mx-townsman', { palette: 'ochre' }).信('xin-rio', '绕过合恩角来的船长', 23, 39, 'ib-sailor', { palette: 'teal' });
城.信('jiushi', '点蜡烛的妇人', 58, 40, 'br-woman', { palette: 'plum' });
城.块('luochang', '骡车场', ['work'], [[17, 36, 22, 9]]).块('zhanqian', '货栈门前', ['work', 'street'], [[8, 40, 8, 4], [39, 40, 8, 4]])
  .块('langxia', '总督府拱廊前', ['market', 'official'], [[7, 7, 16, 3]]).块('fumen', '总督府门口', ['official', 'military'], [[11, 7, 5, 2]])
  .块('guangchang', '大广场', ['plaza', 'market'], [[8, 11, 18, 10]]).块('dongguang', '粮摊前', ['plaza', 'market'], [[34, 10, 10, 11], [44, 16, 6, 4]]).块('quan', '喷泉边', ['plaza'], [[27, 12, 7, 7]])
  .块('jiaotangqian', '大教堂门前', ['plaza', 'religious'], [[26, 9, 10, 3]]).块('beilang', '北排阳台底下', ['street'], [[37, 6, 17, 2]])
  .块('shangjie-xi', '商人街西头', ['street', 'market'], [[6, 30, 23, 4]]).块('shangjie-dong', '商人街东头', ['street', 'market'], [[33, 30, 17, 4]]).块('dajie', '下河的大街', ['street'], [[29, 22, 4, 13]])
  .块('chengmen', '城门里', ['gate', 'military'], [[54, 1, 3, 7]]).块('chenggen', '城墙根', ['work'], [[57, 6, 7, 6]]).块('dongxiang', '东巷', ['street', 'residential'], [[54, 18, 9, 5], [55, 29, 8, 4]])
  .块('shiqiao', '石桥', ['street'], [[51, 47, 3, 9]]).块('hetan', '河滩', ['work'], [[18, 45, 28, 2]]).块('nanan', '河南岸', ['residential', 'garden'], [[14, 55, 34, 3]]).块('xiyuan', '城西的橄榄园', ['garden', 'work'], [[1, 23, 5, 12]]);
城.点('bao', 'work', '捆驮包', 22, 39).点('xie', 'work', '修骡车', 26, 36).点('cheng', 'work', '过秤', 35, 38).点('yin', 'fetch-water', '饮骡子', 24, 42).点('ding', 'work', '点货', 9, 42).点('ding-2', 'work', '点铁瓶', 45, 41)
  .点('tu-1', 'work', '打土坯', 60, 8).点('tu-2', 'work', '和泥', 62, 10).点('tu-3', 'work', '搬土坯', 59, 6)
  .点('shao-1', 'guard', '府门站岗', 11, 7).点('shao-2', 'guard', '府门站岗', 15, 7).点('shao-3', 'guard', '守城门', 54, 2)
  .点('dao', 'pray', '在大教堂前祷告', 28, 10, { facing: 'up' }).点('shui', 'fetch-water', '接喷泉的水', 30, 17, { facing: 'up' }).点('shui-2', 'fetch-water', '接喷泉的水', 32, 15, { facing: 'left' })
  .点('xi', 'work', '在河边洗衣', 30, 46).点('kan', 'look-out', '桥顶看河', 51, 51, { facing: 'left' }).点('cai', 'work', '收橄榄', 3, 27);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: '*', do: 'work', zone }], 白干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 巡 = (zone) => [{ when: '*', do: 'patrol', zone }];
const 搬 = (from, to, item, zone) => [{ when: 'day', do: 'carry', from, to, item }, 逛(zone)];
城.群('luofu', 'mx-muleteer', 'luochang', 数(2, 4, 3, 1), 白干('luochang')).群('jiaofu', 'pe-porter', 'luochang', 数(1, 2, 1, 0), 搬('zone:luochang', 'door:shuiyin', 'crate', 'luochang')).群('jiaofu-2', 'pe-porter', 'luochang', 数(1, 2, 1, 0), 搬('door:pimu', 'zone:luochang', 'sack', 'luochang'))
  .群('jiufu', 'br-porter', 'shangjie-dong', 数(0, 1, 1, 0), 搬('zone:luochang', 'door:jiuhang', 'jar', 'shangjie-dong')).群('dianhuo', 'ib-townsman', 'zhanqian', 数(0, 1, 1, 0), 白干('zhanqian'))
  .群('fan-1', 'pe-vendor', 'guangchang', 数(1, 4, 2, 0), 干('guangchang')).群('fan-2', 'br-vendor', 'langxia', 数(0, 3, 2, 0), 干('langxia')).群('fan-3', 'pe-vendor', 'dongguang', 数(1, 2, 1, 0), 干('dongguang')).群('fan-4', 'ib-vendor', 'shangjie-xi', 数(0, 1, 1, 0), 干('shangjie-xi')).群('fan-5', 'pe-vendor', 'shangjie-dong', 数(0, 1, 1, 0), 干('shangjie-dong'))
  .群('furen-1', 'pe-lady', 'shangjie-xi', 数(0, 1, 1, 0)).群('furen-2', 'pe-lady', 'beilang', 数(0, 1, 1, 0)).群('furen-3', 'pe-lady', 'shangjie-dong', 数(0, 1, 1, 0))
  .群('min-1', 'pe-townsman', 'guangchang', 数(1, 2, 3, 0)).群('min-2', 'pe-woman', 'guangchang', 数(1, 3, 2, 0)).群('min-3', 'pe-townsman', 'shangjie-xi', 数(1, 2, 2, 0)).群('min-4', 'pe-woman', 'dongguang', 数(0, 2, 1, 0)).群('min-5', 'pe-townsman', 'nanan', 数(1, 1, 1, 0)).群('min-6', 'pe-woman', 'dongxiang', 数(1, 1, 1, 0)).群('min-7', 'pe-townsman', 'dajie', 数(0, 1, 1, 0))
  .群('hai-1', 'pe-child', 'guangchang', 数(0, 2, 1, 0)).群('hai-2', 'br-child', 'dongxiang', 数(0, 1, 1, 0)).群('dashui', 'pe-woman', 'quan', 数(1, 1, 1, 0))
  .群('guan', 'ib-gentleman', 'fumen', 数(0, 2, 1, 0), 聊('fumen')).群('guan-2', 'ib-gentleman', 'shangjie-dong', 数(0, 1, 1, 0)).群('xiushi', 'ib-friar', 'jiaotangqian', 数(1, 2, 1, 0)).群('xiushi-2', 'ib-friar', 'shiqiao', 数(1, 1, 0, 0)).群('fu', 'ib-woman', 'jiaotangqian', 数(1, 1, 1, 0))
  .群('niwa', 'br-townsman', 'chenggen', 数(1, 3, 1, 0), 白干('chenggen')).群('xiyi', 'br-woman', 'hetan', 数(0, 1, 0, 0), 白干('hetan')).群('nong', 'pe-townsman', 'xiyuan', 数(1, 1, 0, 0), 白干('xiyuan'))
  .群('bing', 'watchman', 'fumen', 数(1, 2, 1, 1), 干('fumen')).群('bing-2', 'watchman', 'chengmen', 数(1, 1, 1, 1), 干('chengmen')).群('geng', 'watchman', 'shangjie-xi', 数(0, 0, 0, 1), 巡('shangjie-xi')).群('geng-2', 'watchman', 'guangchang', 数(0, 0, 0, 1), 巡('guangchang'))
  .群('luozi', 'mule', 'luochang', 数(2, 3, 2, 2)).群('luozi-2', 'mule', 'dongxiang', 数(0, 1, 0, 0)).群('gou', 'dog', 'dajie', 数(1, 1, 1, 1)).群('gou-2', 'dog', 'nanan', 数(0, 1, 1, 0)).群('gezi', 'pigeon', 'jiaotangqian', 数(1, 2, 0, 0));

// ---------------- 自己先数一遍 ----------------
for (const b of 城.buildings) if (b.roof !== 'flat' || (b.id !== 'tuqiang' && b.roofTile !== (b.kind === 'landmark' ? 'slate' : 'plastered'))) 报(`${b.id} 的墙瓦顶没写对，会变回欧洲房子`);
const 灯 = 城.props.filter((p) => p.type === 'lantern').length, 人数 = (时) => 城.population.reduce((和, 群) => 和 + 群.count[时], 0), 非裔 = 城.population.filter((群) => 群.archetype.startsWith('br-')).reduce((和, 群) => 和 + 群.count.day, 0);
console.log(`楼 ${城.buildings.length}，摆设 ${城.props.length}，灯 ${灯}，人 黎明${人数('dawn')} 白天${人数('day')} 黄昏${人数('dusk')} 夜里${人数('night')}，白天的 br-* ${非裔}`);
for (const [样, 几, 少, 多] of [['楼', 城.buildings.length, 28, 31], ['摆设', 城.props.length, 250, 280], ['灯', 灯, 42, 46], ['白天的人', 人数('day'), 58, 64], ['br-*', 非裔, 8, 10]]) if (几 < 少 || 几 > 多) 报(`${样} ${几} 不在 ${少}–${多} 里`);
if (错) console.warn(`有 ${错} 处没摆好`);
城.写();
