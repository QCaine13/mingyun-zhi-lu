// 韦拉克鲁斯（1700 年前后）：墨西哥的银子从这里出海。运行：node tools/zaocheng/cheng/veracruz.mjs
import { 开城, 数 } from '../ku.mjs';

// ---- 人物原型都在这里换 ----
const 人 = {
  民: 'mx-townsman', 妇: 'mx-woman', 孩: 'mx-child', 贩: 'mx-vendor', 夫: 'mx-porter', 骡夫: 'mx-muleteer',
  绅: 'ib-gentleman', 教士: 'ib-friar', 水手: 'ib-sailor', 兵: 'watchman',
};

const 城 = 开城({
  id: 'veracruz', 名: '韦拉克鲁斯', 样式: 'iberian', 宽: 74, 深: 66, 底: 6, 地: 's', 边: { south: 'water' },
  说明:
    '1700 年前后的韦拉克鲁斯，新西班牙唯一准许和西班牙通商的大西洋口岸（合成布局，凭一般知识）。图的南 = 真实的东北，也就是海；北边的城门 = 真实的西南，去墨西哥城的路。为了好玩改过的地方：圣胡安·德·乌鲁阿堡真实在离岸一公里左右的礁石上，只能坐船去，这里挪近了，加了一道能走的浅滩石堤；船队的大船拴在堡墙铜环上，这里贴着堡的北墙停；临海那一面城墙没有画，免得挡住街；城墙和棱堡只画了一圈里的几座；骡队场真实多在城外，这里放进了陆门里面。圣方济各修道院、堂区教堂、市政厅的相对位置只是大概。海边棕榈叶棚屋借用斯瓦希里样式。没有秃鹫和仙人掌的图，用灌木似的矮橄榄代替。',
});

// ---------------- 地 ----------------
const 岸 = 45; // 水从 z=45 起
// 沙丘：城墙外两边几个圆包，相邻两格最多差一级，人走得上去；到图边落平，不然会往外拖成一条条长埂
const 包 = [[5, 5, 7, 3], [4, 16, 9, 4], [6, 27, 8, 3], [69, 4, 7, 3], [69, 15, 9, 4], [68, 26, 8, 3]];
const 丘 = Array.from({ length: 36 }, (_, z) => Array.from({ length: 74 }, (_, x) => (x > 8 && x < 65 ? 6 : 6 + Math.round(Math.max(0, ...包.map(([a, b, 高, 宽]) => 高 * Math.exp(-((x - a) ** 2 + (z - b) ** 2) / (2 * 宽 * 宽))))))));
for (let 遍 = 0; 遍 < 8; 遍++) 丘.forEach((行, z) => 行.forEach((_, x) => { if (x < 9 || x > 64) for (const [a, b] of [[x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]]) { const 邻 = b > 34 || a < 1 || a > 72 ? 6 : 丘[b]?.[a]; if (邻 !== undefined && 行[x] > 邻 + 1) 行[x] = 邻 + 1; } }));
丘.forEach((行, z) => 行.forEach((级, x) => { if (级 !== 6) 城.抬(x, z, 1, 1, 级); }));
// 城里
城.铺(20, 10, 23, 12, 'f').铺(29, 22, 7, 18, 'f').铺(23, 14, 17, 1, 'b').铺(23, 18, 17, 1, 'b').铺(23, 14, 1, 5, 'b').铺(39, 14, 1, 5, 'b'); // 大广场和下到码头的大街
城.铺(44, 6, 20, 16, 'e').铺(55, 0, 3, 22, 'e').铺(10, 27, 54, 5, 'e').铺(29, 27, 7, 5, 'f').铺(11, 9, 8, 3, 'f'); // 骡队场、陆门路、铺子街、修道院门前
城.铺(15, 36, 37, 4, 'c').铺(29, 36, 7, 4, 'f');
// 海边：中间一段石码头，两头是沙滩，一级一级斜进水里
城.铺(0, 岸, 74, 21, '~');
[[39, 5], [40, 4], [41, 3], [42, 3], [43, 2], [44, 1]].forEach(([z, 级]) => 城.抬(0, z, 74, 1, 级));
城.抬(15, 39, 37, 1, 6).铺(15, 40, 37, 5, 'Q').抬(15, 40, 37, 5, 4);
for (const [x, n] of [[18, 4], [29, 7], [43, 4]]) for (let i = 0; i < n; i++) 城.阶(x + i, 40, { height: 0.5 });
城.铺(31, 岸, 3, 7, 'Q').抬(31, 岸, 3, 7, 4); // 主栈桥
// 礁石岛：石堤 → 堡前石坪 → 台阶 → 堡台
[[37, 61, 8, 3], [39, 64, 5, 1], [36, 62, 1, 1]].forEach(([x, z, w, d]) => 城.铺(x, z, w, d, 's').抬(x, z, w, d, 1));
城.铺(40, 60, 6, 1, 'Q').抬(40, 60, 6, 1, 4);
for (const x of [41, 42, 43]) 城.抬(x, 61, 1, 1, 1).阶(x, 61, { height: 0.75 }); // 石坪下到礁石滩
城.铺(40, 岸, 3, 12, 'Q').抬(40, 岸, 3, 12, 4).铺(40, 54, 6, 7, 'Q').抬(40, 54, 6, 7, 4);
const 台 = 9, 堡块 = [[48, 54, 20, 9], [47, 53, 5, 4], [64, 53, 5, 4], [47, 60, 5, 4], [64, 60, 5, 4]];
for (const [x, z, w, d] of 堡块) 城.铺(x, z, w, d, 'f').抬(x, z, w, d, 台);
const 在台 = (x, z) => 堡块.some(([a, b, w, d]) => x >= a && x < a + w && z >= b && z < b + d);
城.铺(46, 57, 2, 3, 'Q').抬(46, 57, 1, 3, 4).抬(47, 57, 1, 3, 6);
for (const z of [57, 58, 59]) 城.阶(46, z, { rise: '+x', height: 0.5 }).阶(47, z, { rise: '+x', height: 0.75 });
// 堡台一圈女墙：隔一格一段矮石栏，看着就是垛口
const 四 = [[1, 0], [-1, 0], [0, 1], [0, -1]], 沿 = (x, z) => 在台(x, z) && !(x < 49 && z > 56 && z < 60) && [...四, [1, 1], [1, -1], [-1, 1], [-1, -1]].some(([a, b]) => !在台(x + a, z + b));
for (let z = 53; z < 64; z++) for (let x = 47; x < 69; x++) {
  if (!沿(x, z) || (z < 57 && (x < 51 || x > 63))) continue; // 塔楼和堡楼自己就是墙
  // 垛口那格要能从堡台里面走到，走不到的（拐角）也放石栏
  if ((x + z) % 2 || !四.some(([a, b]) => 在台(x + a, z + b) && !沿(x + a, z + b))) 城.摆('balustrade', x, z);
}

// ---------------- 城墙：东西两面和北面，留陆门 ----------------
const 墙 = (x, z) => 城.摆('wall', x, z), 塔 = (x, z) => 城.摆('tower', x, z);
for (let x = 9; x < 65; x++) if (x === 56) 城.摆('gate', x, 0, { id: 'lumen', label: '去墨西哥城的陆门' }); else if ([9, 21, 34, 45, 54, 58, 64].includes(x)) 塔(x, 0); else 墙(x, 0);
for (let z = 1; z < 34; z++) for (const x of [9, 64]) if (z % 11 === 0) 塔(x, z); else 墙(x, z);

// ---------------- 楼 ----------------
// 平顶白墙：variant 0 1 4 5 10 11 14 15 屋顶才是平的（别的会长出红瓦小阁）；屋顶颜色跟着边线走：0/1 黄、4/5 蓝、10/11 灰白、14/15 粉，所以大多用 10、11
const 白 = { roof: 'flat', roofTile: 'plastered', wall: 'whitewash', floorHeight: 2.7 }, 石 = { roof: 'flat', roofTile: 'plastered', wall: 'stone' };
城.楼('dajiaotang', '圣母升天堂区教堂', 'temple', 25, 1, 9, 8, 2, { ...白, roof: 'dome', features: ['belltower'], floorHeight: 2.6, variant: 5 });
城.楼('xiudaoyuan', '圣方济各修道院', 'temple', 12, 1, 6, 7, 1, { ...白, features: ['belltower'], floorHeight: 3.6, variant: 10 });
城.楼('shizhengting', '市政厅', 'palace', 36, 1, 8, 5, 2, { ...白, roof: 'hip', roofTile: 'terracotta', features: ['arcade', 'balcony'], floorHeight: 2.7, variant: 4 });
城.楼('kezhan', '骡夫客栈', 'inn', 47, 1, 7, 5, 2, { roof: 'hip', wall: 'timber', features: ['sign', 'balcony'], floorHeight: 2.6, variant: 9 });
城.楼('muliao', '骡队货栈', 'shop', 59, 1, 5, 5, 1, { ...白, features: ['sign', 'arcade'], variant: 10 });
城.楼('luopeng', '骡棚', 'shipyard', 59, 19, 5, 4, 1, { roof: 'shed', wall: 'timber', floorHeight: 2.4, variant: 0, door: 'west' });
// 修道院旁边和广场西边
城.楼('xi-1', null, 'house', 11, 14, 4, 4, 1, { ...白, variant: 11 }).楼('xi-2', null, 'house', 19, 1, 4, 5, 2, { wall: 'timber', roof: 'hip', features: ['balcony'], floorHeight: 2.5, variant: 1 });
// 铺子街
城.楼('yanzhi', '胭脂行', 'shop', 11, 23, 6, 4, 1, { ...白, features: ['sign', 'arcade'], variant: 10 });
城.楼('zahuo', '大帆船货铺', 'shop', 18, 23, 5, 4, 1, { ...白, features: ['sign', 'arcade'], variant: 5 });
城.楼('tangyan', '烟草铺', 'shop', 24, 23, 5, 4, 1, { ...白, features: ['sign', 'arcade'], variant: 11 });
城.楼('shuiyin', '王家水银仓', 'warehouse', 37, 23, 6, 4, 1, { ...石, floorHeight: 2.9, variant: 0 });
城.楼('yinku', '王家银锭库房', 'bank', 45, 23, 7, 4, 1, { ...石, features: ['crenellated'], floorHeight: 3, variant: 4 });
城.楼('dong-1', null, 'house', 54, 23, 4, 4, 1, { ...白, variant: 4 }).楼('dong-2', null, 'house', 59, 23, 4, 4, 1, { ...白, variant: 11 });
// 临海一排
城.楼('liangshi', '粮市', 'market', 13, 32, 7, 4, 1, { ...白, features: ['arcade'], variant: 10 });
城.楼('nan-1', null, 'house', 22, 32, 4, 4, 1, { ...白, variant: 0 });
城.楼('haiguan', '王家海关', 'harbor', 37, 32, 7, 4, 1, { ...白, features: ['arcade'], floorHeight: 3, variant: 10 });
城.楼('duizhan', '船队货仓', 'warehouse', 46, 32, 5, 4, 1, { ...白, variant: 11 });
城.楼('nan-2', null, 'house', 54, 32, 4, 4, 1, { ...白, roof: 'gable', roofTile: 'terracotta', variant: 5 });
// 棱堡
const 堡 = { ...石, features: ['crenellated'] };
城.楼('shengdiyage', '圣地亚哥棱堡', 'landmark', 62, 34, 5, 4, 1, { ...堡, floorHeight: 3.6, variant: 1 });
城.楼('shengtai', '感孕圣母棱堡', 'landmark', 7, 34, 4, 4, 1, { ...堡, floorHeight: 3.4, variant: 0 });
// 圣胡安·德·乌鲁阿堡
城.楼('wuluya-ta', '乌鲁阿堡·高塔', 'landmark', 48, 53, 3, 3, 4, { ...堡, floorHeight: 1.7, variant: 0 });
城.楼('wuluya', '圣胡安·德·乌鲁阿堡', 'landmark', 64, 53, 5, 4, 1, { ...堡, floorHeight: 2.8, variant: 1 });
// 城外海边的棕榈叶棚屋
const 棚 = { style: 'swahili', wall: 'adobe', roof: 'hip' };
城.楼('yu-1', '渔夫棚屋', 'house', 1, 36, 4, 3, 1, 棚).楼('yu-2', '渔夫棚屋', 'house', 69, 36, 4, 3, 1, 棚);

// ---------------- 船 ----------------
城.船('chuandui-1', 57.5, 50.3, 17, 5, 'nau', { label: '船队旗舰（拴在堡墙铜环上）' }).船('chuandui-2', 23, 58, 18, 6, 'nau', { label: '等风的船队大船' }).船('kala', 7, 54, 14, 4.2, 'caravel', { sails: 'set', label: '哈瓦那来的快船' })
  .船('bo-1', 36.8, 47.5, 5, 1.6, 'skiff').船('bo-2', 37, 51, 5, 1.6, 'skiff', { label: '驳银箱的小艇' }).船('bo-3', 28, 47, 5, 1.6, 'skiff').船('yu-a', 22, 47.4, 7, 2.2, 'fishing').船('yu-b', 27, 50.5, 7, 2.2, 'fishing').船('du-1', 4, 46.2, 6, 0.9, 'dugout').船('du-2', 70.8, 48, 6, 0.9, 'dugout', { heading: 'z' });

// ---------------- 摆设 ----------------
城.摊们([[22, 12, 'red'], [22, 16, 'blue'], [25, 16, 'green'], [22, 20, 'red'], [26, 20, 'blue'], [36, 20, 'green'], [40, 20, 'red'], [37, 16, 'red'], [41, 16, 'blue']], 'guang');
城.摊们([[15, 30, 'green'], [23, 31, 'red'], [25, 30, 'blue'], [38, 30, 'red'], [44, 30, 'green']], 'jie');
城.摊们([[19, 37, 'blue'], [22, 38, 'red'], [26, 37, 'green']], 'hai');
城.摆('fountain', 31, 16);
城.摆多('well', [[50, 13], [14, 20], [56, 29], [57, 60]]);
城.摆多('tree', [[1, 3], [4, 9], [6, 14], [2, 21], [7, 23], [4, 31], [0, 12], [67, 7], [70, 10], [73, 20], [66, 19], [69, 29], [72, 1], [6, 2], [73, 34]], { variant: 2 }); // 沙丘上的矮灌木（借橄榄）
城.摆多('tree', [[34, 4], [62, 11], [11, 20], [17, 19], [5, 40], [67, 41], [0, 35], [59, 38]], { variant: 6 }); // 椰子
城.摆多('tree', [[8, 40], [60, 41]], { variant: 5 });
城.摆多('lantern', [
  [11, 11], [19, 10], [23, 11], [35, 11], [43, 8], [20, 14], [42, 14], [20, 21], [31, 21], [42, 21], [28, 16], [34, 16],
  [46, 9], [54, 9], [58, 9], [46, 19], [54, 19], [62, 17], [17, 28], [23, 28], [30, 28], [36, 29], [44, 28], [53, 28], [61, 28],
  [12, 39], [21, 37], [28, 37], [36, 37], [45, 37], [52, 37], [16, 43], [25, 43], [38, 43], [46, 43], [31, 50], [40, 49], [40, 56], [45, 55], [52, 58], [61, 61], [4, 41], [64, 40],
]);
城.摆多('bollard', [[17, 44], [23, 44], [28, 44], [36, 44], [45, 44], [50, 44], [31, 47], [33, 49], [42, 47], [42, 51], [40, 53], [55, 55], [59, 55]]);
城.摆多('cargo-pile', [[47, 9], [48, 10], [51, 9], [49, 16], [50, 17], [52, 16], [47, 14], [60, 15], [61, 14], [53, 13], [48, 19], [57, 14], [24, 42], [27, 41], [38, 41], [48, 42], [20, 43], [45, 29], [54, 38], [42, 59]]);
城.摆多('crate', [[60, 9], [47, 17], [52, 12], [39, 42], [49, 42], [26, 42], [36, 28], [43, 28], [52, 28], [46, 38], [43, 58], [54, 60]], { stack: 2 });
城.摆多('crate', [[49, 11], [62, 10], [40, 41], [21, 42], [50, 38], [47, 38], [41, 59], [59, 61]]);
城.摆多('barrel', [[51, 14], [44, 38], [36, 42], [28, 41], [26, 31], [24, 38], [47, 43], [53, 61], [57, 61], [62, 60], [29, 30], [58, 14], [46, 12]]);
城.摆多('jars', [[49, 14], [17, 29], [28, 28], [37, 21], [24, 20], [33, 20], [12, 37], [42, 30], [57, 28], [14, 38], [20, 17], [2, 40], [58, 28]]);
城.摆多('spice-baskets', [[11, 28], [18, 28], [24, 28], [20, 12], [24, 18], [39, 18], [38, 20], [13, 38], [21, 38], [28, 30], [40, 30]]);
城.摆多('handcart', [[45, 14], [56, 17], [30, 42], [42, 42], [36, 31], [47, 30]]);
城.摆多('rope-anchor', [[18, 42], [44, 42], [34, 43], [43, 54], [61, 55]]);
城.摆('treadwheel-crane', 48, 40).摆('net-rack', 3, 42).摆('net-rack', 56, 42).摆('fish-rack', 6, 42).摆('fish-rack', 65, 42).摆('fish-rack', 11, 41).摆('beached-canoe', 0, 43).摆('beached-canoe', 60, 43).摆('beached-canoe', 9, 43).摆('beached-canoe', 55, 40).摆('net-rack', 60, 37);
城.拉('qi-1', 'bunting', [21, 15], [29, 15]).拉('qi-2', 'bunting', [33, 15], [41, 15]).拉('qi-3', 'bunting', [29, 25], [36, 25]).拉('qi-4', 'bunting', [21, 29], [29, 29]);
城.拉('shai-2', 'laundry-line', [12, 20], [16, 20], 2.2).拉('shai-3', 'laundry-line', [54, 30], [60, 30], 2.2).拉('shai-4', 'laundry-line', [5, 40], [10, 40], 2.2);
const 挂 = (type, id, building, t, h) => 城.props.push({ id, type, attach: { building, side: 'south', t, h } });
挂('wall-torch', 'huo-1', 'yinku', 0.25, 2.1); 挂('wall-torch', 'huo-2', 'yinku', 0.75, 2.1); 挂('wall-torch', 'huo-3', 'shuiyin', 0.2, 2.1); 挂('wall-torch', 'huo-4', 'wuluya', 0.25, 1.9); 挂('wall-torch', 'huo-5', 'shengdiyage', 0.2, 2.2);
挂('wall-flag', 'qi-ta', 'wuluya-ta', 0.5, 5.6); 挂('wall-flag', 'qi-bao', 'shengdiyage', 0.5, 3);

// ---------------- 人 ----------------
城.泊(32, 51, '登船出航（大船在堡墙下）').生(32.5, 43.5);
城.信('xin-cadiz', '加的斯船队的代理商', 35, 42, 人.绅).信('xin-havana', '哈瓦那来的领航员', 28, 43, 人.水手);
城.信('xin-acapulco', '阿卡普尔科来的骡夫头', 41, 44, 'mx-muleteer', { palette: 'olive' });
城.信('luo-you', '等着上路的骡子', 48, 11, 'mule', { facing: 'right' }).信('luo-zuo', '刚卸下银箱的骡子', 56, 13, 'mule', { facing: 'left' });
城.块('matou', '石码头', ['quay', 'work'], [[15, 41, 37, 4]])
  .块('haibian', '海关前的临海街', ['street', 'market'], [[13, 37, 39, 3]])
  .块('guangchang', '大广场', ['plaza', 'market'], [[20, 11, 23, 11]])
  .块('jiaotangqian', '教堂门前', ['plaza', 'religious'], [[25, 11, 8, 3]])
  .块('puzijie', '铺子街', ['street', 'market'], [[11, 28, 52, 4]])
  .块('yinjie', '银库门前', ['official', 'military'], [[38, 28, 14, 2]]).块('yinjiebian', '银库街边', ['street'], [[38, 29, 14, 2]]) // 绅士在街边聊，不堵卫兵守着的门
  .块('luodui', '骡队场', ['work', 'market'], [[45, 8, 18, 14]])
  .块('lumenqian', '陆门里', ['gate', 'military'], [[55, 1, 3, 7]])
  .块('xiyuan', '修道院门前', ['street', 'religious'], [[10, 10, 9, 4], [16, 14, 4, 4]])
  .块('shatan-xi', '西沙滩', ['work'], [[1, 40, 13, 4]]).块('shatan-dong', '东沙滩', ['work'], [[53, 39, 19, 5]])
  .块('dadao', '海边大街', ['street'], [[30, 22, 5, 16]])
  .块('baotai', '乌鲁阿堡台', ['military'], [[52, 58, 12, 4]]).块('baoqian', '堡前石坪', ['quay', 'military'], [[41, 54, 4, 6]]);
城.点('luo-1', 'work', '捆驮包', 50, 10).点('luo-2', 'work', '卸银箱', 50, 15).点('luo-3', 'work', '点驮包', 53, 17).点('luo-4', 'work', '修驮鞍', 57, 17).点('luo-5', 'work', '过秤', 61, 9).点('shui-1', 'fetch-water', '饮骡子的井', 50, 12).点('shui-2', 'fetch-water', '打水', 15, 20)
  .点('gang-1', 'guard', '银库站岗', 46, 28).点('gang-2', 'guard', '银库站岗', 50, 28).点('gang-3', 'guard', '陆门站岗', 55, 2).点('gang-4', 'guard', '堡门站岗', 50, 57).点('gang-5', 'guard', '瞭望', 56, 61)
  .点('dao-1', 'pray', '在教堂门前祷告', 27, 12).点('dao-2', 'pray', '在教堂门前祷告', 31, 12).点('wang-1', 'work', '补网', 5, 41).点('wang-2', 'work', '晒鱼', 12, 42).点('wang-3', 'work', '补网', 58, 41).点('wang-4', 'work', '晒鱼', 67, 43);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: '*', do: 'work', zone }], 搬 = (from, to, item) => [{ when: 'day', do: 'carry', from, to, item }, 逛(to.startsWith('zone:') ? to.slice(5) : from.slice(5))];
城.群('tiaofu', 人.夫, 'matou', 数(2, 5, 2, 0), 搬('zone:matou', 'zone:haibian', 'crate')).群('tiaofu-2', 人.夫, 'haibian', 数(1, 3, 1, 0), 搬('zone:haibian', 'door:liangshi', 'sack'))
  .群('yinxiang', 人.骡夫, 'luodui', 数(1, 3, 1, 0), 搬('zone:luodui', 'door:yinku', 'crate')).群('luofu', 人.骡夫, 'luodui', 数(2, 5, 3, 1), [{ when: 'day', do: 'work', zone: 'luodui' }, 逛('luodui')]).群('luofu-2', 人.骡夫, 'luodui', 数(1, 3, 3, 0)).群('luofu-3', 人.骡夫, 'lumenqian', 数(1, 1, 0, 0))
  .群('shuishou', 人.水手, 'matou', 数(2, 4, 4, 2)).群('shuishou-2', 人.水手, 'baoqian', 数(1, 2, 1, 1))
  .群('fan', 人.贩, 'guangchang', 数(2, 6, 4, 0), 干('guangchang')).群('fan-2', 人.贩, 'puzijie', 数(1, 4, 2, 0), 干('puzijie')).群('fan-3', 人.贩, 'haibian', 数(1, 2, 1, 0), 干('haibian'))
  .群('min', 人.民, 'guangchang', 数(1, 5, 4, 0)).群('min-2', 人.民, 'puzijie', 数(1, 3, 2, 0)).群('min-3', 人.民, 'dadao', 数(0, 2, 2, 0)).群('fu', 人.妇, 'guangchang', 数(1, 4, 3, 0)).群('fu-2', 人.妇, 'puzijie', 数(1, 3, 2, 0)).群('fu-3', 人.妇, 'xiyuan', 数(1, 2, 1, 0))
  .群('hai', 人.孩, 'guangchang', 数(0, 2, 1, 0)).群('hai-2', 人.孩, 'shatan-xi', 数(0, 2, 1, 0)).群('yufu', 人.民, 'shatan-xi', 数(1, 2, 1, 0), 干('shatan-xi')).群('yufu-2', 人.民, 'shatan-dong', 数(1, 2, 1, 0), 干('shatan-dong'))
  .群('shen', 人.绅, 'yinjiebian', 数(0, 3, 1, 0), 聊('yinjiebian')).群('shen-2', 人.绅, 'guangchang', 数(0, 2, 2, 0)).群('jiaoshi', 人.教士, 'jiaotangqian', 数(1, 2, 1, 0)).群('jiaoshi-2', 人.教士, 'xiyuan', 数(1, 2, 1, 0))
  .群('bing', 人.兵, 'yinjie', 数(1, 2, 2, 2), 干('yinjie')).群('bing-2', 人.兵, 'lumenqian', 数(1, 1, 1, 1), 干('lumenqian')).群('bing-3', 人.兵, 'baotai', 数(1, 3, 1, 1), [{ when: '*', do: 'patrol', zone: 'baotai' }]).群('gengfu', 人.兵, 'puzijie', 数(0, 0, 1, 1), [{ when: '*', do: 'patrol', zone: 'puzijie' }])
  .群('gou', 'dog', 'luodui', 数(1, 2, 1, 1)).群('gou-2', 'dog', 'shatan-dong', 数(0, 1, 1, 0)).群('gezi', 'pigeon', 'guangchang', 数(1, 3, 1, 0)).群('ou', 'gull', 'matou', 数(2, 2, 1, 0)).群('ou-2', 'gull', 'shatan-xi', 数(1, 2, 0, 0))
  .群('luozi', 'mule', 'luodui', 数(1, 2, 2, 1)).群('luozi-2', 'mule', 'lumenqian', 数(1, 1, 1, 0));
// 炮口伸在堡台石栏的垛口里
城.摆多('cannon', [[52, 61], [54, 61], [58, 61], [60, 61], [62, 61]]);
城.写();
