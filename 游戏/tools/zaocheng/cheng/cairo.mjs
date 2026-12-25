// 开罗（1700 年前后）：天下的货在这里换骆驼。运行：node tools/zaocheng/cheng/cairo.mjs
// 埃及势力的中心，这一批里最大。房子全用 arabian 的 slate 那一半（马穆鲁克条石、木格窗、天井）。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 72, 深 = 64;
const 城 = 开城({
  id: 'cairo', 名: '开罗', 样式: 'arabian', 宽, 深, 底: 5, 地: 'e', 边: { south: 'water' },
  说明:
    '1700 年前后的开罗（合成布局，凭一般知识）。图的南 = 真实的西，也就是尼罗河；图的北 = 真实的东，城堡和穆卡塔姆山那边。最南是布拉克的河港：粮仓、皮木货栈、商栈、税关，三角帆小船靠岸卸粮。往北过哈里杰运河上的三座桥，西头的水面是象湖；桥北一条长街是买卖街，西半条是咖啡、铜匠、香药、印花布，东半条是汗哈利利：两座商栈夹一座有顶的市街。再上一层台地，大街到祖韦拉门为止，门西边挨着穆阿亚德清真寺，东边是苏丹哈桑清真寺，东北角高坡上是城堡。为了好玩挪过、缩过的：布拉克真的离城有两三里，中间是田；祖韦拉门是城的南门，汗哈利利在它北边，这里把门挪到了大街尽头，好让人一上岸就望得见；苏丹哈桑清真寺真的在城堡脚下，比这里大得多；三层台地是为了不挡眼睛加的，真的开罗除了城堡都是平地；湖和运河只有涨水的几个月才有水。象湖真的离城堡更近、离运河也有一段路，爱资拜基亚湖在运河另一边，没画。样式借用：码头上量粮的草棚用西非样式的敞棚；城堡的圆塔和主楼用阿拉伯老样式（开罗那套的城堡和祖韦拉门是同一个样子）；尼罗河的三角帆船用渔船的船型放长。穆阿亚德清真寺的宣礼塔真的就立在祖韦拉门的两座塔上，所以寺里没有另画塔。',
});

// ---------------- 地 ----------------
const 北 = 12, 中 = 5, 南 = 3, 坡 = 22; // 台地的高度级（一级 0.25 格）
城.抬(0, 0, 宽, 17, 北).抬(0, 33, 宽, 31, 南);
// 沙、土、草的边都弄得参差一点，不要一刀切
const 齿 = (n, k) => [0, 1, 1, 0, 2, 1, 0, 1, 2, 0, 1, 0, 2, 2, 1, 0][(n * 5 + k) % 16];
for (let x = 0; x < 宽; x++) 城.铺(x, 0, 1, x < 53 ? 5 + 齿(x, 1) : 8, 's');
for (let z = 6; z < 17; z++) { const x = 53 + 齿(z, 3); 城.铺(x, z, 宽 - x, 1, 's'); }
for (let z = 37; z < 50; z++) { const 西 = 11 + 齿(z, 2), 东 = 59 + 齿(z, 7); 城.铺(0, z, 西, 1, 'g').铺(东, z, 宽 - 东, 1, 'g'); } // 布拉克两头是菜地和枣椰林
城.铺(2, 45, 3, 1, 'e').铺(6, 47, 4, 1, 'e').铺(61, 48, 4, 1, 'e').铺(66, 47, 4, 1, 'e').铺(1, 39, 5, 1, 'e'); // 田埂
城.铺(0, 30, 宽, 3, '~').铺(17, 29, 37, 1, '~').铺(2, 25, 10, 5, '~'); // 哈里杰运河和象湖
// 河岸：中间是石码头，两头是一级一级低下去的泥滩
const 水线 = (x) => (x < 5 ? 52 : x < 9 ? 51 : x < 13 ? 50 : x < 57 ? 49 : x < 61 ? 50 : x < 67 ? 51 : 52);
for (let x = 0; x < 宽; x++) {
  const w = 水线(x), 石 = x >= 17 && x < 55;
  城.铺(x, w, 1, 深 - w, '~');
  if (石) 城.铺(x, w - 4, 1, 4, 'Q').抬(x, w - 4, 1, 4, 南); else 城.铺(x, w - 3, 1, 3, 's').抬(x, w - 3, 1, 3, 2).抬(x, w - 1, 1, 1, 1);
}
城.铺(34, 49, 3, 8, 'Q').抬(34, 49, 3, 8, 南);
/** 台阶：顶上那一格的 z、从低到高每格升几级 */
const 上 = (x, n, 顶, 级们, 低) => { let 级 = 低; 级们.forEach((升, k) => { const z = 顶 + 级们.length - 1 - k; 城.铺(x, z, n, 1, 'f').抬(x, z, n, 1, 级); for (let i = 0; i < n; i++) 城.阶(x + i, z, { height: 升 / 4 }); 级 += 升; }); };
for (const [x, n] of [[13, 3], [33, 5], [51, 3]]) { 城.铺(x, 29, n, 4, 'f').抬(x, 29, n, 4, 中); 上(x, n, 33, [2], 南); } // 三座桥
城.抬(57, 0, 15, 8, 坡);
上(12, 3, 17, [3, 2, 2], 中); 上(33, 5, 17, [3, 2, 2], 中); 上(51, 3, 17, [3, 2, 2], 中); 上(58, 3, 8, [4, 4, 2], 北);
城.铺(29, 5, 13, 6, 'f').铺(33, 11, 5, 6, 'f').铺(33, 20, 5, 10, 'f').铺(33, 34, 5, 11, 'f').铺(43, 9, 11, 3, 'f').铺(20, 6, 9, 3, 'f');
城.铺(44, 23, 27, 3, 'f').铺(38, 20, 6, 6, 'f');
// 台地和山的边一直伸到图外：在图边上一级一级收，免得拖出一条长坎。城堡那面山崖不收，它就是穆卡塔姆山
for (let z = 11; z < 17; z++) 城.抬(0, z, 1, 1, 22 - z);
for (let z = 11; z < 17; z++) 城.抬(71, z, 1, 1, 22 - z);

// ---------------- 楼 ----------------
const 开 = (id, 名, kind, x, z, w, d, f, o = {}) => 城.楼(id, 名, kind, x, z, w, d, f, { roof: 'flat', roofTile: 'slate', wall: 'stone', floorHeight: 2.6, features: [], ...o });
let 号 = 0; const 宅 = (x, z, w, d, f, o = {}) => 开(`zhai-${++号}`, null, 'house', x, z, w, d, f, o);
// 北排：三层的大宅、清真寺、祖韦拉门、城堡
宅(1, 0, 4, 5, 3, { wall: 'brick' });
开('dazhai', null, 'palace', 6, 0, 7, 6, 3, { variant: 5 });
宅(14, 0, 4, 5, 3, { variant: 4 });
开('xiaosi', '穆阿亚德清真寺', 'temple', 21, 0, 7, 6, 2, { roof: 'dome', wall: 'brick', variant: 6, floorHeight: 2.9 });
开('zuweila', '祖韦拉门', 'landmark', 31, 0, 9, 5, 3, { wall: 'brick', features: ['crenellated', 'belltower'], variant: 1 });
开('dasi', '苏丹哈桑清真寺', 'temple', 44, 0, 9, 9, 2, { roof: 'dome', features: ['belltower'], variant: 0, floorHeight: 2.9 });
开('chengta', null, 'landmark', 57, 0, 4, 4, 4, { roofTile: 'plastered', features: ['crenellated'], variant: 0, floorHeight: 2 });
开('chengbao', '城堡', 'palace', 61, 0, 6, 5, 3, { roofTile: 'plastered', features: ['crenellated'], variant: 2 });
开('chengsi', null, 'landmark', 68, 0, 3, 3, 5, { features: ['belltower'], variant: 0, floorHeight: 2.4 });
开('lingmu', null, 'landmark', 67, 11, 4, 4, 1, { variant: 4, floorHeight: 3.2 });
// 中间一条买卖街
宅(2, 17, 4, 4, 2, { variant: 3 });
开('kafei', '咖啡商栈', 'shop', 7, 17, 5, 4, 2, { wall: 'brick', variant: 2, floorHeight: 2.4 });
开('tongjiang', '铜匠街', 'shop', 16, 17, 5, 4, 2, { variant: 6, floorHeight: 2.4 });
开('xiangyao', '香药市', 'shop', 22, 17, 4, 4, 2, { wall: 'plaster', variant: 11, floorHeight: 2.4 });
开('yinhua', '印花布坊', 'shop', 27, 17, 5, 5, 2, { wall: 'brick', variant: 1, floorHeight: 2.4 });
开('shuifang', '水房学堂', 'landmark', 39, 17, 4, 4, 2, { features: ['arcade'], variant: 0, floorHeight: 2.9 });
开('zhan-1', null, 'inn', 44, 17, 7, 6, 2, { variant: 2, floorHeight: 2.4 });
开('hanhali', '汗哈利利布市', 'market', 54, 17, 8, 5, 2, { variant: 1, floorHeight: 2.4 });
开('zhan-2', null, 'inn', 63, 17, 7, 6, 2, { wall: 'brick', variant: 5, floorHeight: 2.4 });
// 布拉克
宅(1, 33, 3, 4, 2, { variant: 4, floorHeight: 2.4 });
开('gucang', '布拉克粮仓', 'warehouse', 5, 33, 7, 5, 2, { wall: 'adobe', variant: 8, floorHeight: 2.4 });
开('zaofang', '香皂铺', 'shop', 18, 33, 5, 4, 2, { wall: 'plaster', variant: 3, floorHeight: 2.4 });
开('pimu', '皮木货栈', 'warehouse', 25, 33, 6, 5, 2, { variant: 4, floorHeight: 2.4 });
开('kezhan', '布拉克商栈', 'inn', 40, 33, 8, 6, 2, { wall: 'brick', variant: 3, floorHeight: 2.4 });
开('shuiguan', '布拉克税关', 'harbor', 55, 33, 6, 4, 2, { variant: 9, floorHeight: 2.4 });
宅(63, 33, 4, 4, 2, { wall: 'plaster', variant: 7, floorHeight: 2.4 }); 宅(68, 33, 3, 4, 2, { variant: 12, floorHeight: 2.4 });
const 泥 = { wall: 'adobe', floorHeight: 2.2 }; 宅(1, 42, 4, 3, 1, 泥); 宅(7, 41, 4, 3, 1, 泥); 开('chuanchang', '布拉克船场', 'shipyard', 61, 42, 5, 3, 1, 泥); 宅(67, 43, 4, 3, 1, 泥);
开('maipeng', null, 'landmark', 19, 42, 5, 3, 1, { style: 'sahel', roof: 'hip', roofTile: 'terracotta', wall: 'adobe', floorHeight: 2.2 });
开('kafeiguan', '说书咖啡馆', 'tavern', 49, 42, 4, 3, 1, { wall: 'plaster', variant: 3, floorHeight: 2.3 });

// ---------------- 船 ----------------
// 尼罗河上的三角帆小船：用渔船的船型放长，阿拉伯样式下就是翘头、白棉布大三角帆
const 帆 = (id, x, z, l, b, label) => 城.船(id, x, z, l, b, 'fishing', { sails: 'set', label });
帆('he-1', 24, 53.6, 10, 2.8, '运麦子的尼罗河船'); 帆('he-2', 48.5, 53.4, 10, 2.8, '从达米埃塔来的船'); 帆('he-3', 9.5, 57.6, 11, 3, '往上游去的船'); 帆('he-4', 62, 57.8, 11, 3, '从亚历山大上来的船'); 帆('he-5', 42.5, 59.6, 12, 3.2, '运蔗糖的船'); 帆('he-6', 27, 60, 9, 2.6, '摆渡到吉萨的船');
[[20.5, 50.6, 'fishing', 7, 2.1], [28.5, 50.6, 'skiff', 5.5, 1.7], [40.5, 50.6, 'fishing', 7, 2.1], [51.5, 50.4, 'skiff', 5.5, 1.7], [60, 52.2, 'skiff', 5, 1.6], [12.5, 52, 'skiff', 5, 1.6], [67, 54, 'skiff', 5, 1.6], [3.5, 54, 'fishing', 6, 1.9]].forEach(([x, z, k, l, b], i) => 城.船(`xiao-${i + 1}`, x, z, l, b, k));
城.船('hu-1', 6.5, 27.4, 5, 1.5, 'skiff', { label: '湖上的游船' }).船('hu-2', 28, 31.4, 5, 1.4, 'skiff', { label: '运河里的小船' }).船('hu-3', 63.5, 31.4, 5, 1.4, 'skiff');

// ---------------- 摆设：占了的格子不许再放，撞上就报出来 ----------------
const 格 = (x, z) => `${x},${z}`, 占 = new Set(城.stairs.map((s) => 格(s.x, s.z)));
let 撞 = 0; const 报 = (话) => { 撞++; console.warn(`没摆：${话}`); };
for (const b of 城.buildings) {
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) 占.add(格(x, z));
  const 门 = b.x + Math.floor((b.w - 1) / 2), 空 = b.kind === 'house' || b.kind === 'landmark' ? 2 : 4; for (let i = 0; i < 空; i++) for (const j of i < 2 ? [-1, 0, 1] : [0]) 占.add(格(门 + j, b.z + b.d + i));
}
for (const s of 城.stairs) for (const d of [-1, 1]) 占.add(格(s.x, s.z + d));
const 留 = (x, z) => { if (占.has(格(x, z)) || 城.地面[z]?.[x] === '~') 报(`留 ${x},${z}`); 占.add(格(x, z)); };
const 摆 = (type, 们, o = {}) => { for (const [x, z, 外 = {}] of 们) {
  const 大 = type === 'cannon' ? [1, 2] : type === 'fish-rack' || type === 'net-rack' ? [2, 1] : [1, 1], [w, d] = 外.rot === 90 || 外.rot === 270 ? [大[1], 大[0]] : 大, 们格 = [];
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) 们格.push([x + i, z + j]);
  if (们格.some(([a, b]) => 占.has(格(a, b)) || (城.地面[b]?.[a] ?? '~') === '~')) { 报(`${type} ${x},${z}`); continue; }
  for (const [a, b] of 们格) 占.add(格(a, b));
  城.摆(type, x, z, { ...o, ...外 });
} };
const 摊 = (们, 前缀) => { const 好 = 们.filter(([x, z]) => { const 行 = !占.has(格(x, z)) && !占.has(格(x + 1, z)); if (!行) 报(`摊子 ${x},${z}`); else 占.add(格(x, z)).add(格(x + 1, z)); return 行; }); 城.摊们(好, 前缀); };

// 先把人站的地方占住
const 信们 = [['xin-constantinople', '从伊斯坦布尔来的咖啡商', 11, 23, 'ot-merchant', { palette: 'plum' }], ['xin-marseille', '马赛来的靛蓝商', 31, 46, 'en-gentleman', { palette: 'teal' }], ['xin-tunis', '朝觐路过的突尼斯人', 31, 8, 'tn-townsman', { palette: 'olive' }], ['xin-mocha', '跟骆驼队来的摩卡商人', 49, 25, 'ar-merchant', { palette: 'ochre' }]];
for (const [, , x, z] of 信们) 留(x, z);
const 骆驼们 = [['tuo-1', '卸香料的骆驼', 56, 13, 'right'], ['tuo-2', '要去苏伊士的骆驼', 62, 14, 'left'], ['tuo-3', '歇脚的骆驼', 47, 27, 'right']];
for (const [, , x, z] of 骆驼们) 留(x, z);
const 点们 = [['liang', 'work', '量麦子', 25, 42], ['liang-2', 'work', '缝麻袋', 26, 44], ['shuihou', 'fetch-water', '接一碗水', 42, 21], ['hushui', 'fetch-water', '湖边打水', 8, 24], ['dao', 'pray', '寺前祷告', 45, 10], ['dao-2', 'pray', '寺前祷告', 26, 7],
  ['men-1', 'guard', '守门', 33, 6], ['men-2', 'guard', '守门', 37, 6], ['bao', 'guard', '守城堡', 60, 6], ['shuo', 'work', '听说书', 53, 44], ['chuan', 'work', '补帆', 21, 47], ['xie', 'work', '给骆驼上驮子', 57, 14], ['kan', 'look-out', '望尼罗河', 35, 53]];
for (const [, , , x, z] of 点们) 留(x, z);
留(35, 43); 留(35, 55);

摊([[17, 25, 'red'], [21, 26, 'blue'], [25, 25, 'green'], [29, 26, 'red']], 'xi');
摊([[40, 26, 'green'], [44, 26, 'red'], [55, 25, 'blue'], [59, 26, 'red'], [63, 26, 'green'], [68, 25, 'blue']], 'dong');
摊([[27, 42, 'green'], [30, 43, 'red'], [39, 42, 'blue'], [45, 42, 'red']], 'an');
摊([[20, 10, 'blue'], [43, 13, 'green']], 'men');

摆('fountain', [[8, 10], [40, 8]]); 摆('well', [[17, 9], [57, 15], [60, 39], [11, 39]]);
// 椰枣树：楼背后、湖边、河边（楼背后本来就看不见人，树种在那儿不挡事）
摆('tree', [[3, 16], [6, 16], [10, 15], [15, 16], [18, 15], [21, 16], [24, 15], [28, 16], [31, 15], [39, 16], [42, 15], [45, 16], [49, 16], [54, 16], [58, 16], [61, 15], [71, 15], [55, 2], 
  [0, 0], [5, 0], [13, 0], [19, 1], [29, 1], [41, 1], [0, 9], [2, 12], [70, 9], [63, 9], [65, 10], [53, 0], [55, 0], 
  [0, 26], [1, 28], [12, 25], [12, 28], [71, 25], [0, 33], [0, 35], [4, 38], [12, 41], [14, 38], [61, 41], [67, 39], [70, 40], [60, 45], [66, 43], [2, 47], [11, 46], [70, 47]], { variant: 5 });
摆('tree', [[5, 12], [8, 14], [12, 12], [54, 0], [56, 0], [4, 14], [16, 37]], { variant: 0 }); // 香橼、苦橙
摆('tree', [[4, 24], [0, 40], [64, 39], [69, 41]], { variant: 17 }); // 湖边、地头的无花果树
摆('tree', [[0, 43], [6, 43], [12, 44], [59, 42], [66, 42], [5, 48], [3, 41]], { variant: 11 }); // 芭蕉
摆('tree', [[52, 13], [49, 13], [28, 9]], { variant: 2 });
摆('lantern', [[2, 8], [10, 8], [16, 7], [22, 9], [30, 6], [40, 6], [46, 11], [51, 11], [56, 7], [32, 13], [38, 13], [11, 16], [66, 7], [57, 11], [65, 13],
  [1, 22], [6, 23], [14, 23], [21, 23], [27, 24], [32, 22], [38, 25], [43, 24], [52, 24], [62, 24], [70, 23], [17, 28], [30, 28], [46, 28], [57, 28],
  [3, 39], [12, 37], [17, 39], [24, 39], [32, 39], [38, 39], [49, 40], [54, 39], [61, 38], [67, 41], [19, 46], [27, 46], [32, 46], [39, 46], [47, 46], [36, 51],
  [6, 46], [12, 47], [61, 47], [65, 47]]); // 末四盏照两头的泥屋和河滩
// 运河北岸东头、城堡坡沿的石栏
摆('balustrade', [...Array(17)].map((_, i) => [i + 54, 29]));
摆('balustrade', [67, 68, 69, 70].map((x) => [x, 7]));
// 粮堆、麻包：码头、粮棚四周、货栈门口、街上、驼队场
摆('cargo-pile', [[18, 42], [24, 42], [26, 43], [24, 44], [24, 46], [29, 47], [40, 47], [42, 45], [43, 46], [52, 46], [13, 42], [56, 43], [57, 43], [61, 34],
  [19, 28], [28, 28], [41, 28], [48, 28], [60, 28], [12, 22], [16, 23],
  [55, 11], [55, 14], [59, 13], [60, 16], [56, 16], [63, 13], [64, 15], [17, 16], [30, 16], [47, 16], [66, 16]]);
摆('crate', [[23, 35], [26, 45], [41, 45], [46, 47], [53, 45], [58, 42], [20, 28], [58, 28], [57, 12]], { stack: 2 });
摆('crate', [[17, 35], [31, 35], [30, 45], [22, 16], [41, 16], [57, 16]]);
摆('jars', [[5, 21], [0, 23], [15, 21], [20, 21], [38, 23], [27, 28], [42, 28], [64, 28], [24, 33], [48, 36], [61, 33], [6, 39], [5, 43], [11, 42], [66, 44], [41, 5], [55, 16], [0, 34]]);
摆('spice-baskets', [[22, 24], [24, 23], [20, 24], [28, 24], [56, 24], [61, 25], [48, 26], [65, 25], [42, 25], [44, 11], [22, 11], [46, 41], [40, 41]]);
摆('barrel', [[62, 37], [49, 47], [28, 45], [17, 36]]);
摆('bollard', [[18, 48], [22, 48], [26, 48], [30, 48], [39, 48], [43, 48], [47, 48], [52, 48], [34, 52], [36, 54]]);
摆('rope-anchor', [[33, 47], [48, 48], [15, 47], [57, 47]]); 摆('net-rack', [[8, 48], [64, 48]]); 摆('fish-rack', [[3, 49], [67, 49]]);
摆('cannon', [[61, 6], [65, 6]]);
const 拉 = (id, type, 甲, 乙, h) => { 留(...甲); 留(...乙); 城.拉(id, type, 甲, 乙, h); };
拉('peng-1', 'bunting', [20, 23], [26, 23], 3.2); 拉('peng-2', 'bunting', [45, 24], [51, 24], 3.2); 拉('peng-3', 'bunting', [54, 23], [62, 23], 3.4); 拉('peng-4', 'bunting', [32, 19], [38, 19], 3.6);
const 绳 = (id, type, 甲, 乙, h) => 城.props.push({ id, type, span: [{ building: 甲, side: 'east', t: 0.5, h }, { building: 乙, side: 'west', t: 0.5, h }] });
绳('yi-1', 'laundry-line', 'zaofang', 'pimu', 2.8); 绳('yi-2', 'laundry-line', 'shuiguan', 'zhai-6', 2.8); 绳('yi-3', 'laundry-line', 'kafei', 'tongjiang', 3); 绳('yi-4', 'bunting', 'zhan-1', 'hanhali', 3.2);
拉('yi-5', 'laundry-line', [5, 40], [10, 40], 2.2); 拉('yi-6', 'laundry-line', [66, 48], [70, 48], 2.2);
const 火 = (id, building, t, h = 2.1) => 城.props.push({ id, type: 'wall-torch', attach: { building, side: 'south', t, h } });
火('huo-1', 'gucang', 0.12); 火('huo-2', 'kezhan', 0.12); 火('huo-3', 'shuiguan', 0.12); 火('huo-4', 'zuweila', 0.4, 2.4); 火('huo-5', 'zuweila', 0.6, 2.4); 火('huo-6', 'dasi', 0.3, 2.4); 火('huo-7', 'dasi', 0.7, 2.4);

// ---------------- 人 ----------------
城.块('matou', '布拉克码头', ['quay', 'work'], [[18, 45, 15, 4], [38, 45, 16, 4]]).块('liangpeng', '粮棚前', ['work', 'market'], [[25, 40, 8, 5], [13, 39, 6, 6]]).块('zhanqian', '商栈门前', ['street', 'market'], [[38, 40, 11, 5]]).块('shuiqian', '税关前', ['work', 'official'], [[53, 38, 7, 7]])
  .块('xitian', '西边菜地', ['garden', 'residential'], [[1, 39, 10, 2], [1, 45, 11, 4]]).块('dongtian', '东边菜地', ['garden', 'residential'], [[60, 38, 10, 4], [60, 46, 10, 4]])
  .块('huban', '湖边', ['street', 'residential'], [[0, 21, 13, 4]]).块('xijie', '铜匠香药街', ['street', 'market'], [[13, 22, 19, 6]]).块('dongjie', '汗哈利利', ['street', 'market'], [[39, 23, 31, 5]])
  .块('dajie', '大街', ['street'], [[33, 20, 5, 9], [33, 34, 5, 6]]).块('menqian', '祖韦拉门前', ['plaza', 'gate'], [[29, 5, 13, 7]]).块('siqian', '苏丹哈桑清真寺前', ['plaza', 'religious'], [[43, 9, 11, 4]]).块('xiaosiqian', '穆阿亚德清真寺前', ['plaza', 'religious'], [[19, 6, 10, 6]])
  .块('beijie', '大宅街', ['street', 'residential'], [[1, 6, 17, 6]]).块('tuochang', '驼队场', ['work', 'gate'], [[54, 11, 12, 5]]).块('chengshang', '城堡前', ['military'], [[57, 5, 13, 2]]);
for (const 点 of 点们) 城.点(...点);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 卖 = (zone) => [{ when: '*', do: 'work', zone }], 巡 = (zone) => [{ when: '*', do: 'patrol', zone }];
const 扛 = (from, to, item, zone) => [{ when: 'day', do: 'carry', from, to, item }, 逛(zone)];
城.群('gang-1', 'eg-porter', 'matou', 数(2, 5, 2, 0), 扛('zone:matou', 'door:gucang', 'sack', 'matou')).群('gang-2', 'eg-porter', 'matou', 数(1, 3, 1, 0), 扛('door:pimu', 'zone:matou', 'crate', 'matou')).群('gang-3', 'ar-porter', 'zhanqian', 数(1, 2, 1, 0), 扛('door:kezhan', 'zone:matou', 'sack', 'zhanqian')).群('gang-4', 'ar-porter', 'xijie', 数(1, 2, 1, 0), 扛('door:kafei', 'zone:dajie', 'sack', 'xijie'))
  .群('liang-gong', 'eg-porter', 'liangpeng', 数(1, 2, 1, 0), 卖('liangpeng')).群('nong-1', 'eg-porter', 'xitian', 数(1, 2, 1, 0)).群('nong-2', 'eg-porter', 'dongtian', 数(1, 2, 1, 0))
  .群('fu-1', 'eg-woman', 'huban', 数(1, 2, 1, 0)).群('fu-2', 'eg-woman', 'xijie', 数(1, 2, 1, 0)).群('fu-3', 'eg-woman', 'dongjie', 数(0, 2, 1, 0)).群('fu-4', 'eg-woman', 'xitian', 数(0, 1, 1, 0)).群('fu-5', 'eg-woman', 'dajie', 数(1, 1, 1, 0)).群('fu-6', 'ar-woman', 'beijie', 数(0, 2, 1, 0))
  .群('fan-1', 'ar-vendor', 'xijie', 数(1, 4, 2, 0), 卖('xijie')).群('fan-2', 'ar-vendor', 'dongjie', 数(1, 4, 3, 0), 卖('dongjie')).群('fan-3', 'ar-vendor', 'zhanqian', 数(0, 2, 1, 0), 卖('zhanqian'))
  .群('shang-1', ['ar-merchant', 'ot-merchant'], 'dongjie', 数(0, 3, 2, 0), 聊('dongjie')).群('shang-2', 'sy-merchant', 'shuiqian', 数(0, 2, 1, 0), 聊('shuiqian'))
  .群('min-1', 'ar-townsman', 'siqian', 数(1, 3, 3, 0)).群('min-2', 'ar-townsman', 'menqian', 数(1, 3, 2, 1)).群('min-3', 'ar-townsman', 'dajie', 数(1, 2, 2, 0)).群('hai-1', 'ar-child', 'xiaosiqian', 数(0, 2, 1, 0))
  .群('shui', 'ar-sailor', 'matou', 数(1, 2, 2, 1)).群('bing-1', 'ot-janissary', 'chengshang', 数(1, 1, 1, 1), 巡('chengshang')).群('bing-2', 'ot-janissary', 'menqian', 数(1, 1, 1, 1), 巡('menqian')).群('gengfu', 'ar-guard', 'dongjie', 数(0, 0, 1, 1), 巡('dongjie'))
  .群('tuofu', 'sy-bedouin', 'tuochang', 数(1, 2, 1, 1)).群('luotuo', 'camel', 'tuochang', 数(1, 2, 2, 1)).群('luo', 'mule', 'xijie', 数(0, 1, 1, 0)).群('luo-2', 'mule', 'shuiqian', 数(0, 1, 0, 0))
  .群('gou', 'dog', 'liangpeng', 数(1, 1, 1, 1)).群('ge-1', 'pigeon', 'siqian', 数(1, 3, 1, 0)).群('ge-2', 'pigeon', 'xiaosiqian', 数(0, 2, 0, 0)).群('ou', 'gull', 'matou', 数(1, 1, 0, 0));
城.泊(35, 55).生(35.5, 43.5);
for (const [id, 名, x, z, 型, o] of 信们) 城.信(id, 名, x, z, 型, o);
for (const [id, 名, x, z, facing] of 骆驼们) 城.信(id, 名, x, z, 'camel', { facing });
城.写();
const 灯 = 城.props.filter((p) => p.type === 'lantern').length, 人 = ['dawn', 'day', 'dusk', 'night'].map((t) => 城.population.reduce((s, p) => s + p.count[t], 0));
const 泊处 = 城.spots.find((s) => s.kind === 'berth'), 远 = ['yinhua', 'gucang', 'hanhali', 'kafei', 'xiangyao', 'pimu', 'tongjiang', 'zaofang', 'kezhan'].map((id) => { const b = 城.buildings.find((b) => b.id === id); return [id, Math.round(Math.hypot(b.x + b.w / 2 - 泊处.x, b.z + b.d - 泊处.z))]; });
console.log(`楼占 ${城.buildings.reduce((s, b) => s + b.w * b.d, 0)} 格，灯 ${灯}，人 ${人.join(' / ')}，离上船点 ${远.map((r) => r.join(' ')).join('，')}`);
if (撞 || 城.buildings.length < 32 || 城.buildings.length > 35 || 城.props.length < 270 || 城.props.length > 300 || 灯 < 46 || 灯 > 50 || 人[1] < 64 || 人[1] > 70 || 远.some(([, n]) => n > 45)) console.warn('数不对，再改');
