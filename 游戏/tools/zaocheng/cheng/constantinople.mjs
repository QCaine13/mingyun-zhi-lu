// 君士坦丁堡（1700 年前后）：金角湾南岸，一层层往上的山城。运行：node tools/zaocheng/cheng/constantinople.mjs
import { 开城, 数 } from '../ku.mjs';

const 人 = {
  商: 'ot-merchant', 夫: 'ot-porter', 水手: 'ot-sailor', 民: 'ot-townsman', 贩: 'ot-vendor', 妇: 'ot-woman', 孩: 'ot-child', 兵: 'ot-janissary',
  意商: 'it-gentleman', 意水手: 'it-sailor', 叙商: 'sy-merchant', 也门商: 'ar-merchant', 英水手: 'en-sailor',
};

const 城 = 开城({
  id: 'constantinople', 名: '君士坦丁堡', 样式: 'ottoman', 宽: 80, 深: 72, 底: 28, 地: 'g', 边: { south: 'water' },
  说明:
    '1700 年前后的君士坦丁堡，金角湾南岸的码头和背后的山坡（合成布局，凭一般知识）。图的南 = 真实的北，也就是金角湾。岸边是新清真寺（1665 年完工）和埃及市集，坡分四层台地往上，坡顶的大清真寺照苏莱曼清真寺的意思画：四根细尖塔、前面一个庭院。为了好玩改过的地方：托普哈内铸炮场实际在金角湾对岸，挪到了西边；从码头直上坡顶的宽台阶是编的，真实的城是弯弯曲曲的陡巷子；山坡压缩了很多，大寺也比真的小；坡顶东边的宫殿厨房和凉亭借托普卡帕宫的样子，真的在城的东头尖角上；临水的城墙没有画。大船停在外港特内多斯，所以这里只有小船和中等帆船。',
});

// ---------------- 地：码头 4 级，往上四层台地 10、16、22、28 级 ----------------
// 坎[k](x) = 第 k 道坎：坎以北是上一层，z = 坎 这一行是下一层最北的一行。东西几段错开，免得像楼梯一样整齐
const 坎 = [
  (x) => (x < 30 ? 17 : x < 52 ? 16 : 14), // 坡顶（28）下到三层（22）
  (x) => (x < 30 ? 28 : x < 55 ? 27 : 25), // 三层下到二层（16）
  (x) => (x < 47 ? 38 : 36), // 二层下到一层（10）
  (x) => (x < 62 ? 49 : 47), // 一层下到码头（4）
];
const 级 = [28, 22, 16, 10, 4], 岸 = (x) => (x < 62 ? 59 : 57);
for (let x = 0; x < 80; x++) {
  const 边上 = x === 0 || x === 79; // 图边的地会往外无限延伸，留草地
  for (let k = 0; k < 4; k++) {
    const 从 = 坎[k](x), 到 = k < 3 ? 坎[k + 1](x) : 岸(x);
    城.铺(x, 从, 1, 到 - 从, 边上 ? 'g' : k === 3 ? 'Q' : 'e').抬(x, 从, 1, 到 - 从, 级[k + 1]);
    if (k < 3 && !边上) 城.铺(x, 从 + 4, 1, 到 - 从 - 4, 'c');
  }
  城.铺(x, 岸(x), 1, 72 - 岸(x), '~');
}
城.铺(1, 6, 78, 8, 'c').铺(1, 14, 29, 3, 'c'); // 坡顶的街
城.铺(3, 10, 8, 4, 'g').铺(18, 9, 11, 5, 'g').铺(56, 10, 7, 3, 'g').铺(70, 9, 8, 4, 'g'); // 坡顶的树荫地
城.铺(33, 1, 16, 15, 'f').抬(33, 1, 16, 12, 30); // 大寺的石台，前面是庭院
城.铺(29, 0, 4, 12, 'g').铺(49, 0, 4, 10, 'g'); // 两边的柏树园
城.铺(14, 47, 13, 2, 'f').铺(26, 38, 2, 11, 'f'); // 新清真寺前后
城.铺(40, 41, 7, 8, 'f').铺(39, 31, 7, 7, 'f').铺(37, 20, 8, 7, 'f'); // 中间一路往上的石板路
城.铺(14, 28, 11, 8, 'g'); // 新清真寺背后的花园
城.铺(38, 59, 3, 7, 'Q').抬(38, 59, 3, 7, 4).铺(12, 59, 3, 5, 'Q').抬(12, 59, 3, 5, 4).铺(65, 57, 3, 6, 'Q').抬(65, 57, 3, 6, 4);
// 台阶：每道坎三格，每格升两级
const 上 = (k, x, n) => { const e = 坎[k](x); for (let j = 0; j < 3; j++) { 城.铺(x, e + 2 - j, n, 1, 'f').抬(x, e + 2 - j, n, 1, 级[k + 1] + 2 * j); for (let i = 0; i < n; i++) 城.阶(x + i, e + 2 - j, { height: 0.5 }); } };
上(3, 17, 7); 上(3, 41, 6); 上(3, 65, 4); // 码头 → 一层
上(2, 11, 3); 上(2, 41, 5); 上(2, 70, 3); // 一层 → 二层
上(1, 7, 3); 上(1, 39, 5); 上(1, 61, 3); // 二层 → 三层
上(0, 12, 3); 上(0, 37, 8); 上(0, 66, 3); // 三层 → 坡顶
城.抬(36, 13, 10, 1, 28); for (let i = 0; i < 10; i++) 城.阶(36 + i, 13, { height: 0.5 }); // 大寺石台前的台阶

// ---------------- 楼 ----------------
const 木 = { roof: 'hip', wall: 'timber', floorHeight: 2.5 };
/** 靠着第 k 道坎的南边摆一栋：z 自己算 */
const 靠 = (k, id, 名, kind, x, w, d, floors, o = {}) => 城.楼(id, 名, kind, x, 坎[k](x), w, d, floors, { ...木, ...o });
let 号 = 0;
const 宅 = (k, x, w, d, floors, variant, o = {}) => 靠(k, `zhai-${++号}`, null, 'house', x, w, d, floors, { variant, ...o });

// 坡顶。大寺 10×10 已经占满一个 16×16 窗的四成，所以两边五六格里不放别的楼，“大”靠高度和石台
城.楼('dasi', '坡顶大清真寺', 'temple', 36, 0, 10, 10, 2, { roof: 'dome', roofTile: 'plastered', wall: 'stone', floorHeight: 4.4, features: ['belltower'], variant: 4 });
for (const [i, x] of [[1, 34], [2, 47]]) 城.楼(`jianta-${i}`, '宣礼塔', 'landmark', x, 11, 1, 1, 6, { roof: 'flat', wall: 'stone', floorHeight: 2.7, features: ['belltower'], variant: 1 });
城.楼('jingxueyuan', '经学院', 'guild', 17, 0, 9, 6, 1, { roof: 'dome', roofTile: 'plastered', wall: 'stone', floorHeight: 3, variant: 1 });
城.楼('lingmu', '圆顶陵墓', 'landmark', 27, 0, 3, 3, 1, { roof: 'dome', roofTile: 'plastered', wall: 'stone', floorHeight: 3, variant: 1 });
城.楼('gongdian', '宫里的凉亭和厨房', 'palace', 54, 0, 11, 5, 1, { roof: 'hip', roofTile: 'plastered', wall: 'whitewash', floorHeight: 3.2, features: ['chimney'], variant: 2 });
const 顶 = (x, w, d, f, variant, o = {}) => 城.楼(`zhai-${++号}`, null, 'house', x, 0, w, d, f, { ...木, variant, ...o });
顶(2, 4, 4, 2, 1); 顶(8, 5, 5, 3, 0); 顶(68, 4, 4, 3, 2); 顶(74, 4, 5, 2, 5);
// 三层：住家、街坊小寺、咖啡馆
宅(0, 2, 4, 4, 2, 2); 宅(0, 7, 4, 4, 1, 1, { wall: 'plaster' });
靠(0, 'xiaosi', '街坊小清真寺', 'temple', 17, 5, 5, 1, { wall: 'brick', floorHeight: 3.4, features: ['belltower'], variant: 2 });
宅(0, 24, 4, 4, 2, 0); 宅(0, 31, 4, 4, 1, 5, { wall: 'plaster' });
靠(0, 'kafeiguan', '坡上咖啡馆', 'tavern', 46, 5, 4, 1, { features: ['sign'], variant: 5 });
宅(0, 54, 4, 4, 2, 6); 宅(0, 60, 4, 4, 1, 4); 宅(0, 71, 4, 4, 2, 0, { features: ['belltower'] }); 宅(0, 75, 4, 4, 1, 7);
// 二层：地毯、丝绸羊毛、铁匠、洋货四家
宅(1, 1, 4, 4, 2, 5);
靠(1, 'yutang', '浴堂', 'house', 12, 4, 4, 1, { roof: 'dome', roofTile: 'plastered', wall: 'stone', floorHeight: 2.8, features: ['chimney'], variant: 1 });
靠(1, 'tiejiang', '铁匠街', 'shop', 25, 5, 4, 1, { wall: 'stone', features: ['sign', 'chimney'], variant: 3 });
宅(1, 32, 4, 3, 1, 2);
靠(1, 'ditan', '地毯行', 'shop', 46, 5, 4, 1, { features: ['sign'], variant: 0 });
靠(1, 'maohang', '羊毛丝行', 'shop', 55, 5, 4, 1, { wall: 'plaster', features: ['sign'], variant: 1 });
靠(1, 'zahuo', '洋货铺', 'shop', 66, 5, 4, 1, { wall: 'whitewash', features: ['sign'], variant: 2 });
宅(1, 74, 4, 4, 2, 4);
// 一层：铸炮场、新清真寺、埃及市集、大驿站
靠(2, 'zhupao', '托普哈内铸炮场', 'guild', 1, 9, 6, 1, { roof: 'dome', roofTile: 'plastered', wall: 'brick', floorHeight: 2.9, features: ['chimney'], variant: 2 });
靠(2, 'xinsi', '新清真寺', 'temple', 16, 9, 9, 2, { roof: 'dome', roofTile: 'plastered', wall: 'stone', floorHeight: 2.6, features: ['belltower'], variant: 3 });
靠(2, 'aiji', '埃及市集', 'market', 30, 10, 6, 1, { roof: 'flat', wall: 'stone', floorHeight: 2.9, features: ['arcade'], variant: 2 });
靠(2, 'kezhan', '石头大驿站', 'inn', 50, 10, 7, 1, { roof: 'dome', roofTile: 'plastered', wall: 'stone', floorHeight: 2.8, features: ['chimney', 'sign'], variant: 1 });
宅(2, 63, 4, 4, 2, 0); 宅(2, 75, 4, 4, 2, 6);
// 码头
靠(3, 'chuanfang', '船棚', 'shipyard', 2, 7, 4, 1, { floorHeight: 2.6, variant: 3 });
靠(3, 'huozhan', '木料货栈', 'warehouse', 34, 6, 4, 1, { floorHeight: 2.6, variant: 1 });
靠(3, 'liangshi', '粮码头', 'market', 49, 6, 4, 1, { floorHeight: 2.8, variant: 1 });
靠(3, 'haiguan', '海关', 'harbor', 71, 6, 4, 1, { wall: 'plaster', floorHeight: 2.7, variant: 2 });

// ---------------- 船：小船和中等帆船 ----------------
城.船('fan-1', 26.5, 65, 13, 3.8, 'caravel', { label: '黑海来的运粮船' });
城.船('fan-2', 53, 65, 14, 4, 'caravel', { label: '去特内多斯的帆船' });
城.船('fan-3', 46, 69.8, 11, 3.4, 'caravel', { sails: 'set' });
城.船('fan-4', 14, 69, 11, 3.4, 'caravel', { sails: 'set' });
城.船('fan-5', 73.5, 63, 9, 3, 'caravel');
城.船('yu-1', 5, 62, 7, 2.2, 'fishing').船('yu-2', 73, 58.8, 7, 2.2, 'fishing').船('yu-3', 62.5, 70, 7, 2.2, 'fishing', { sails: 'set' }).船('yu-4', 31, 70, 7, 2.2, 'fishing');
城.船('ting-1', 18.5, 60.4, 5, 1.4, 'skiff').船('ting-2', 34.5, 60.5, 5, 1.4, 'skiff').船('ting-3', 44.5, 60.5, 5, 1.4, 'skiff').船('ting-4', 61, 60.6, 5, 1.4, 'skiff').船('ting-5', 7, 60, 5, 1.4, 'skiff').船('ting-6', 25, 60.2, 5, 1.4, 'skiff').船('ting-7', 52, 60.2, 5, 1.4, 'skiff');

// ---------------- 摆设：占了的格子不许再放，撞上就报出来 ----------------
const 占 = new Set(城.stairs.map((s) => `${s.x},${s.z}`)), 格 = (x, z) => `${x},${z}`;
for (const b of 城.buildings) {
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) 占.add(格(x, z));
  const 门 = b.x + Math.floor((b.w - 1) / 2), 深 = b.kind === 'house' || b.kind === 'landmark' ? 2 : 4; for (let i = 0; i < 深; i++) for (const j of i < 2 ? [-1, 0, 1] : [0]) 占.add(格(门 + j, b.z + b.d + i)); // 门前空着：铺子四格，住家两格
}
for (const s of 城.stairs) for (const d of [-1, 1]) 占.add(格(s.x, s.z + d)); // 台阶两头空着
const 摆 = (type, 们, o = {}) => { for (const [x, z, 外 = {}] of 们) { if (占.has(格(x, z)) || 城.地面[z]?.[x] === '~') { console.warn(`没摆：${type} ${x},${z}`); continue; } 占.add(格(x, z)); 城.摆(type, x, z, { ...o, ...外 }); } };
const 摊 = (们, 前缀) => { const 好 = 们.filter(([x, z]) => { const 行 = !占.has(格(x, z)) && !占.has(格(x + 1, z)); if (!行) console.warn(`没摆：摊子 ${x},${z}`); return 行; }); for (const [x, z] of 好) 占.add(格(x, z)).add(格(x + 1, z)); 城.摊们(好, 前缀); };

摊([[27, 45, 'red'], [30, 46, 'green'], [36, 45, 'blue'], [38, 46, 'red'], [49, 44, 'green'], [57, 45, 'red'], [61, 44, 'blue']], 'shi');
摊([[22, 34, 'red'], [31, 34, 'blue'], [35, 33, 'green'], [46, 33, 'red'], [51, 33, 'blue'], [59, 32, 'green'], [64, 31, 'red'], [71, 32, 'blue']], 'er');
摊([[28, 23, 'green'], [33, 23, 'red'], [51, 22, 'blue'], [57, 20, 'red']], 'san');
摊([[26, 55, 'blue'], [31, 53, 'red'], [46, 55, 'green'], [57, 54, 'red']], 'an');
// 泉亭、井
摆('fountain', [[29, 14], [51, 12], [25, 24], [66, 21], [37, 34], [47, 46], [14, 45], [38, 55]]);
摆('well', [[4, 24], [73, 20], [7, 34], [66, 43]]);
// 柏树、梧桐、伞松、橄榄
摆('tree', [[30, 5], [30, 11], [32, 1], [50, 1], [52, 3], [50, 7], [49, 3], [26, 4], [15, 1], [14, 3], [66, 1], [67, 4], [73, 2], [0, 8], [79, 7], [79, 2], [0, 2], [1, 13], [22, 15], [32, 14], [49, 14],
  [21, 28], [23, 30], [22, 32], [16, 32], [74, 12], [5, 13], [59, 14], [70, 15], [6, 11], [60, 12], [36, 28], [53, 28], [26, 38], [14, 38], [10, 12], [61, 38], [48, 38], [27, 12]], { variant: 3 });
摆('tree', [[7, 10], [57, 10], [71, 9], [11, 24], [70, 20], [29, 35], [28, 46], [63, 45], [73, 43], [10, 55]], { variant: 0 });
摆('tree', [[1, 5], [66, 7], [77, 11], [77, 21], [16, 34], [9, 47], [78, 45]], { variant: 4 });
摆('tree', [[23, 19], [16, 37], [73, 27], [68, 37], [78, 32]], { variant: 2 });
// 灯
摆('lantern', [
  [5, 9], [14, 9], [24, 9], [34, 14], [47, 14], [55, 8], [64, 8], [73, 8], [10, 15],
  [3, 23], [11, 21], [21, 24], [29, 22], [36, 22], [45, 21], [54, 21], [64, 19], [76, 20],
  [4, 33], [11, 33], [24, 34], [33, 33], [38, 32], [46, 32], [54, 32], [65, 30], [74, 31],
  [8, 46], [13, 44], [27, 47], [35, 46], [40, 45], [47, 42], [56, 45], [64, 42], [73, 41],
  [8, 54], [15, 55], [25, 54], [33, 54], [47, 54], [57, 55], [64, 54], [78, 53], [38, 63], [40, 61], [12, 62], [67, 61],
]);
// 码头和街上的货
摆('bollard', [[3, 58], [9, 58], [18, 58], [24, 58], [30, 58], [35, 58], [43, 58], [49, 58], [55, 58], [60, 58], [70, 56], [76, 56], [38, 65], [40, 65], [12, 60], [14, 63], [65, 62], [67, 59]]);
摆('cargo-pile', [[3, 56], [11, 57], [21, 57], [28, 55], [31, 57], [32, 51], [45, 57], [51, 57], [56, 51], [59, 56], [69, 52], [75, 55], [61, 42], [40, 44], [12, 45], [24, 32], [61, 29]]);
摆('crate', [[2, 56], [22, 57], [29, 55], [44, 57], [52, 57], [56, 52], [70, 53], [76, 55], [61, 43], [11, 44], [52, 31], [31, 31], [60, 57]], { stack: 2 });
摆('crate', [[20, 57], [33, 57], [48, 52], [57, 52], [69, 54], [39, 44], [71, 28], [78, 50]]);
摆('barrel', [[10, 53], [11, 53], [27, 51], [33, 52], [48, 51], [55, 53], [70, 50], [10, 43], [1, 45], [24, 30], [30, 29], [78, 54]]);
摆('jars', [[29, 41], [29, 42], [28, 43], [28, 44], [49, 42], [60, 41], [52, 30], [54, 30], [65, 27], [71, 27], [5, 21], [12, 22], [23, 22], [35, 19], [45, 19], [51, 19], [64, 17], [16, 31], [6, 31], [36, 30], [67, 39], [7, 4], [24, 7]]);
摆('spice-baskets', [[31, 45], [32, 48], [37, 47], [29, 47], [39, 47], [60, 33], [28, 34], [55, 55], [36, 57], [52, 21], [46, 34]]);
摆('rope-anchor', [[7, 57], [17, 57], [26, 57], [54, 57], [62, 55], [77, 55]]);
摆('fish-rack', [[10, 50], [77, 52]]);
摆('net-rack', [[1, 54], [13, 53]]);
摆('handcart', [[23, 55], [59, 53], [29, 52], [62, 32], [30, 25]]);
摆('balustrade', [33, 34, 35, 46, 47, 48].map((x) => [x, 15])); // 庭院南沿的栏杆
城.拉('qi-1', 'bunting', [28, 44], [35, 44]).拉('qi-2', 'bunting', [47, 32], [54, 32]).拉('qi-3', 'bunting', [49, 54], [56, 54]);
const 绳 = (id, 甲, 乙) => 城.props.push({ id, type: 'laundry-line', span: [{ building: 甲, side: 'east', t: 0.5, h: 2.1 }, { building: 乙, side: 'west', t: 0.5, h: 2.1 }] });
绳('yi-1', 'xiaosi', 'zhai-7'); 绳('yi-2', 'zhai-7', 'zhai-8');
const 火 = (id, building, t, h = 2.2) => 城.props.push({ id, type: 'wall-torch', attach: { building, side: 'south', t, h } });
火('huo-1', 'zhupao', 0.2); 火('huo-2', 'zhupao', 0.8); 火('huo-3', 'haiguan', 0.15); 火('huo-4', 'huozhan', 0.15);

// ---------------- 人 ----------------
城.泊(39, 64).生(41.5, 57.5);
城.信('xin-livorno', '里窝那来的珊瑚商人', 33, 55, 人.意商).信('xin-corfu', '科孚来的船主', 24, 56, 'it-sailor', { palette: 'olive' }).信('xin-venice', '威尼斯来的商人', 30, 56, 人.意商, { palette: 'plum' })
  .信('xin-aleppo', '阿勒颇来的丝绸商', 48, 56, 人.叙商).信('xin-mocha', '摩卡来的咖啡商人', 54, 56, 人.也门商)
  .信('xin-smyrna', '士麦那来的丝绸商', 20, 56, 人.商, { palette: 'plum' }).信('xin-salonica', '萨洛尼卡来交粗呢的布商', 45, 55 - 1, 人.民, { palette: 'ochre' });
城.信('xin-cairo', '开罗来的粮船船主', 61, 53, 'ar-merchant', { palette: 'plum' });
// 地块从门口往外一格开始
城.块('matou', '金角湾码头', ['quay', 'work'], [[24, 54, 36, 5]])
  .块('ximatou', '西码头', ['quay', 'shipyard', 'work'], [[1, 54, 22, 5]])
  .块('dongmatou', '海关前', ['quay', 'official'], [[63, 52, 16, 5]])
  .块('xinsiqian', '新清真寺前', ['plaza', 'religious'], [[13, 48, 5, 1], [22, 48, 6, 1], [26, 41, 2, 7]])
  .块('shiji', '埃及市集口', ['market', 'street'], [[29, 45, 11, 4]])
  .块('yizhan', '驿站前', ['plaza', 'street'], [[48, 44, 14, 5]])
  .块('paochang', '铸炮场前', ['military', 'work'], [[1, 45, 12, 4]])
  .块('hangjie', '行家街', ['street', 'market'], [[24, 33, 14, 5], [46, 32, 14, 4]])
  .块('dongjie', '洋货街', ['street', 'market'], [[61, 30, 17, 6]])
  .块('huayuan', '寺后花园', ['garden', 'residential'], [[1, 33, 22, 4]])
  .块('sanjie', '半坡的街', ['street', 'residential'], [[2, 23, 34, 4]])
  .块('kafei', '咖啡馆门前', ['plaza', 'street'], [[45, 21, 8, 5]])
  .块('dongsan', '东半坡', ['street', 'residential'], [[54, 19, 24, 5]])
  .块('dasiqian', '大寺庭院', ['plaza', 'religious'], [[34, 14, 14, 2]])
  .块('podingxi', '坡顶西街', ['street', 'residential'], [[2, 8, 28, 6]])
  .块('gongqian', '宫门前', ['official', 'military'], [[54, 7, 24, 6]]);
城.点('gong-1', 'guard', '宫门站岗', 56, 6).点('gong-2', 'guard', '宫门站岗', 62, 6).点('pao-1', 'work', '修炮模', 3, 45).点('pao-2', 'work', '称铜', 7, 45).点('pao-3', 'work', '磨炮膛', 11, 47)
  .点('shui-1', 'fetch-water', '打水', 29, 15).点('shui-2', 'fetch-water', '打水', 37, 35).点('dao', 'pray', '在寺前祷告', 40, 12);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 巡 = (zone) => [{ when: '*', do: 'patrol', zone }], 卖 = (zone) => [{ when: '*', do: 'work', zone }];
城.群('tiaofu', 人.夫, 'matou', 数(1, 4, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:matou', to: 'door:liangshi', item: 'sack' }, 逛('matou')])
  .群('tiaofu-2', 人.夫, 'shiji', 数(1, 2, 1, 0), [{ when: 'day', do: 'carry', from: 'door:huozhan', to: 'zone:shiji', item: 'crate' }, 逛('shiji')])
  .群('shuishou', 人.水手, 'matou', 数(1, 3, 2, 2)).群('shuishou-2', 人.水手, 'ximatou', 数(1, 3, 1, 1)).群('yangren', [人.意水手, 人.英水手], 'matou', 数(0, 2, 1, 0)).群('haiguanren', 人.水手, 'dongmatou', 数(1, 2, 1, 0))
  .群('fan', 人.贩, 'shiji', 数(1, 3, 2, 0), 卖('shiji')).群('fan-2', 人.贩, 'hangjie', 数(1, 4, 2, 0), 卖('hangjie')).群('fan-3', 人.贩, 'dongjie', 数(0, 2, 1, 0), 卖('dongjie'))
  .群('kafeike', 人.民, 'kafei', 数(0, 4, 3, 0), 聊('kafei')).群('shang', 人.商, 'yizhan', 数(1, 3, 2, 0)).群('shang-2', 人.商, 'hangjie', 数(0, 2, 1, 0)).群('shang-3', 人.商, 'dongjie', 数(0, 2, 1, 0))
  .群('fu', 人.妇, 'shiji', 数(0, 2, 1, 0)).群('fu-2', 人.妇, 'huayuan', 数(1, 3, 1, 0)).群('fu-3', 人.妇, 'sanjie', 数(1, 2, 2, 0)).群('fu-4', 人.妇, 'dongsan', 数(0, 2, 1, 0))
  .群('min', 人.民, 'dasiqian', 数(1, 3, 2, 0)).群('min-2', 人.民, 'xinsiqian', 数(1, 3, 2, 0)).群('min-3', 人.民, 'podingxi', 数(1, 2, 2, 0))
  .群('hai', 人.孩, 'sanjie', 数(0, 3, 1, 0)).群('hai-2', 人.孩, 'podingxi', 数(0, 2, 1, 0))
  .群('gongjiang', 人.民, 'paochang', 数(1, 3, 1, 0), 卖('paochang'))
  .群('bing', 人.兵, 'gongqian', 数(1, 2, 2, 1), 巡('gongqian')).群('bing-2', 人.兵, 'hangjie', 数(0, 2, 1, 1), 巡('hangjie')).群('bing-3', 人.兵, 'matou', 数(1, 2, 1, 1), 巡('matou')).群('bing-4', 人.兵, 'paochang', 数(1, 1, 1, 0), 巡('paochang'))
  .群('gou', 'dog', 'sanjie', 数(1, 2, 2, 1)).群('gou-2', 'dog', 'shiji', 数(1, 1, 1, 1)).群('gezi', 'pigeon', 'xinsiqian', 数(1, 3, 2, 0)).群('ou', 'gull', 'matou', 数(1, 2, 1, 0));
// 刚铸好的铜炮，摆在场子上等着运走
城.摆多('cannon', [[1, 46], [12, 46], [14, 46]]);
城.写();
