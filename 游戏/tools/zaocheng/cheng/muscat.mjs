// 马斯喀特（1700 年前后）：石头山围着的小海湾，两座圆塔堡垒夹着湾口。运行：node tools/zaocheng/cheng/muscat.mjs
import { 开城, 数 } from '../ku.mjs';

// 高度（级，一级 0.25 格）：码头 4，海边场子 5，市集街 8，宫前街 11；山一层层是 20、25、30、35；堡垒岩顶 16；椰枣园 3。
const 码级 = 4, 场级 = 5, 市级 = 8, 宫级 = 11, 园级 = 3, 堡级 = 16, 山级 = [0, 20, 25, 30, 35];
const 宽 = 70, 深 = 64;

const 城 = 开城({
  id: 'muscat', 名: '马斯喀特', 样式: 'arabian', 宽, 深, 底: 场级, 地: 'e', 边: { south: 'water' },
  说明:
    '1700 年前后的马斯喀特，阿曼伊玛目的海港（合成布局，凭一般知识）。图的南 = 真实的北，也就是湾口；所以图的西 = 真实的东：西边岩顶是贾拉里堡，东边岩顶是米拉尼堡，两座都是葡萄牙人留下、1650 年起归阿曼人的。为了好玩挪过、缩过的：真实的石山高得多，这里最高不到九格，堡垒的岩顶四格；湾口收窄了；椰枣园和水渠真实里要出城往内陆走，这里放在西门外；伊玛目平时住在内陆，港里的宫楼画得比实际气派；清真寺照当地习惯不立高塔。城墙只画了西门两边一小段，别处靠山。圆塔是平顶炮台，垛口和炮位的样子凭一般知识。样式借用：棕榈叶棚屋用斯瓦希里样式的茅草屋，阿曼战船用欧洲式的 nau，三角帆船用 pattamar 和 mtepe 代替。没有岩石地面，用卵石地代替。',
});

// ---------------- 地 ----------------
// 几条正弦叠起来的起伏：每次运行都一样，山脚线又不是直的
const 弯 = (t, a, b) => Math.round(Math.sin(t * 0.55 + a) * 0.9 + Math.sin(t * 1.27 + b) * 0.9);
const 西岬 = (z) => (z < 47 ? 16 : z < 50 ? 15 : z < 52 ? 14 : z < 54 ? 11 : z < 56 ? 7 : 0); // 西岬角这一行宽到哪一格（不含）
const 东岬 = (z) => (z < 46 ? 57 : z < 48 ? 58 : z < 51 ? 59 : z < 54 ? 60 : z < 56 ? 63 : 70); // 东岬角从哪一格起
const 岸 = (x) => (x < 22 ? 46 : x < 44 ? 45 : x < 48 ? 46 : 47); // 海湾里水从哪一行起
const 定 = (x, z, 料, 级) => 城.铺(x, z, 1, 1, 料).抬(x, z, 1, 1, 级);
for (let z = 0; z < 深; z++) for (let x = 0; x < 宽; x++) {
  const 西堡 = z >= 33 && x < 西岬(z), 东堡 = z >= 33 && x >= 东岬(z);
  // 进山多深（格）：北山、西山、东山取最深的
  const 山 = Math.max(9 + (x > 16 && x < 53 ? 0 : 弯(x, 0, 2)) - z, z < 33 ? 5 + 弯(z, 1, 4) - x : -9, z < 33 ? x - 52 - (z < 9 ? 0 : 弯(z, 3, 0)) : -9);
  if (西堡 || 东堡) {
    const 边 = 西堡 ? Math.min(西岬(z) - x, (x < 7 ? 56 : x < 11 ? 54 : 52) - z) : Math.min(x - 东岬(z) + 1, (x >= 63 ? 56 : 54) - z); // 离崖边几格
    定(x, z, 'c', 边 <= 1 ? 6 : 边 <= 2 ? 11 : z > 35 || 边 <= 3 ? 堡级 : x < 6 || x > 64 ? 山级[3] : 20); // 堡垒背后的岩石接着往上，和大山连成一条脊
  } else if (z > 27 && z < 33 && x < 17) 定(x, z, 'c', x < 6 ? 山级[3] : z < 30 ? 8 : z < 32 ? 14 : 20); // 园子南头的矮坡：往南才慢慢高起来，免得挡住西门外的坡道
  else if (山 > 0) 定(x, z, 'c', 山级[Math.min(4, 1 + Math.floor((山 - 1) / 3))]);
  else if (z >= 岸(x)) 城.铺(x, z, 1, 1, '~');
  else if (x < 17 && z < 33) 定(x, z, 'g', 园级);
  else if (z >= 40 && (x < 22 || x >= 44)) 定(x, z, 's', Math.min(码级, 岸(x) - z)); // 沙滩一级一级低下去
  else 定(x, z, 'e', z < 19 ? 宫级 : z < 28 ? 市级 : z < 40 ? 场级 : 码级);
}
城.铺(22, 39, 22, 6, 'Q').抬(22, 39, 22, 6, 码级).铺(31, 45, 3, 8, 'Q').抬(31, 45, 3, 8, 码级); // 码头和栈桥
城.铺(29, 15, 9, 4, 'f').铺(39, 15, 8, 2, 'f').抬(29, 15, 18, 4, 宫级); // 宫前石板地
// 城门外的坡：从市集街一格低一级，走到椰枣园
for (let x = 12; x < 17; x++) 城.铺(x, 23, 1, 4, 'e').抬(x, 23, 1, 4, 市级 - 17 + x);
// 水渠：从山脚引下来，石板过渠，中间一方池子
城.铺(9, 11, 1, 16, '~').铺(10, 13, 2, 2, '~').铺(9, 17, 1, 2, 'Q').抬(9, 17, 1, 2, 园级).铺(9, 24, 1, 2, 'Q').抬(9, 24, 1, 2, 园级).铺(10, 24, 2, 2, 'e').抬(10, 24, 2, 2, 园级);
// 台阶
for (let i = 0; i < 3; i++) {
  for (const x of [24, 37]) 城.铺(x + i, 19, 1, 1, 'Q').抬(x + i, 19, 1, 1, 市级).阶(x + i, 19, { height: 0.75 });
  for (const x of [20, 36, 48]) 城.铺(x + i, 28, 1, 1, 'Q').抬(x + i, 28, 1, 1, 场级).阶(x + i, 28, { height: 0.75 });
  // 上两座堡垒的石阶，贴着崖往外伸，从海上看得见
  for (let k = 0; k < 6; k++) for (const [x, rise] of [[18 - k, '-x'], [54 + k, '+x']]) 城.铺(x, 40 + i, 1, 1, 'Q').抬(x, 40 + i, 1, 1, 码级 + 2 * k).阶(x, 40 + i, { rise, height: 0.5 });
}
城.抬(9, 40, 4, 3, 堡级).抬(60, 40, 4, 3, 堡级);

// ---------------- 楼 ----------------
const 平 = { roof: 'flat', roofTile: 'plastered' };
const 土 = { ...平, wall: 'adobe' }, 灰 = { ...平, wall: 'plaster' }, 白 = { ...平, wall: 'whitewash' }, 石 = { ...平, wall: 'stone' };
const 台 = ['balcony'], 垛 = ['balcony', 'crenellated'], 铺面 = ['sign', 'arcade'];
// 两座堡垒：平顶的石头圆塔（landmark + crenellated + plastered + 方底四层以上），中间一段带垛口的石墙楼
const 塔 = { wall: 'stone', roof: 'flat', roofTile: 'plastered', features: ['crenellated'] };
城.楼('xibao-da', '贾拉里堡大圆塔', 'landmark', 1, 36, 4, 4, 4, { ...塔, floorHeight: 2 }).楼('xibao', '贾拉里堡', 'landmark', 5, 37, 4, 3, 1, { ...石, features: ['crenellated'], floorHeight: 3.6 }).楼('xibao-xiao', '贾拉里堡小圆塔', 'landmark', 9, 37, 3, 3, 4, { ...塔, floorHeight: 1.6 });
城.楼('dongbao-da', '米拉尼堡大圆塔', 'landmark', 66, 36, 4, 4, 4, { ...塔, floorHeight: 2 }).楼('dongbao', '米拉尼堡', 'landmark', 63, 37, 3, 3, 1, { ...石, features: ['crenellated'], floorHeight: 3.6 }).楼('dongbao-xiao', '米拉尼堡小圆塔', 'landmark', 60, 37, 3, 3, 4, { ...塔, floorHeight: 1.6 });
// 山顶的两座瞭望塔：先把塔脚下铲平，门口也留一块
城.抬(59, 0, 4, 5, 35).抬(11, 0, 4, 5, 30); // 贴着图的北边，背后就不挡路了
城.楼('wang-dong', '瞭望塔', 'landmark', 60, 0, 2, 2, 4, { ...塔, floorHeight: 1.5 }).楼('wang-bei', '瞭望塔', 'landmark', 12, 0, 2, 2, 4, { ...塔, floorHeight: 1.5 });
// 山脚第一排
城.一排('shan', 9, [[18, 4, 4, 2, { ...土, features: 台 }], [23, 5, 4, 2, { ...灰, features: 垛 }], [48, 5, 4, 2, { ...土, features: 台 }]]);
城.楼('gonglou', '伊玛目的宫楼', 'palace', 29, 9, 9, 5, 2, { floorHeight: 3, ...灰, features: ['arcade', 'balcony', 'crenellated'], variant: 2 });
城.楼('qingzhensi', '清真寺', 'temple', 40, 9, 6, 5, 1, { ...白, roof: 'dome', floorHeight: 3.2 }); // 当地的寺朴素，没有高塔（凭一般知识）
// 第二排
城.楼('ruxiang', '乳香铺', 'shop', 18, 19, 5, 4, 1, { ...土, features: 铺面, variant: 14 });
城.楼('xiangya', '象牙行', 'shop', 28, 19, 5, 4, 1, { ...灰, features: 铺面, variant: 11 });
城.楼('buhang', '布行', 'shop', 41, 19, 5, 4, 1, { ...灰, features: 铺面, variant: 4 });
城.楼('min-1', null, 'house', 47, 20, 4, 3, 1, 土);
// 第三排
城.楼('kafei', '咖啡铺', 'tavern', 24, 28, 5, 4, 1, { ...土, features: ['sign'], variant: 5 });
城.楼('liangshi', '枣粮市', 'market', 30, 28, 5, 4, 1, { ...灰, features: ['arcade'], variant: 1 });
城.楼('kezhan', '枣椰客栈', 'inn', 40, 28, 7, 4, 1, { ...白, features: 铺面, variant: 10 });
// 海边
城.楼('shuiguan', '税关', 'harbor', 18, 35, 5, 4, 1, 白);
城.楼('cang', '枣子仓', 'warehouse', 37, 35, 5, 4, 1, { ...土, variant: 4 });
城.楼('chuanchang', '船料铁铺', 'shipyard', 46, 33, 7, 4, 1, { wall: 'timber', roof: 'gable' });
const 棚 = { style: 'swahili', wall: 'adobe', roof: 'gable' };
城.楼('peng-1', null, 'house', 53, 34, 4, 3, 1, 棚).楼('peng-3', null, 'house', 12, 18, 4, 3, 1, 棚);

// 图边不用收尾：图外接着是石头山（src/port/build/styles/index.ts 的 CITY 里给这座城定的 country）

// ---------------- 船 ----------------
城.船('zhan-1', 22, 59, 18, 5.4, 'nau', { label: '阿曼战船' }).船('zhan-2', 47, 59.5, 17, 5.2, 'nau', { label: '阿曼战船' });
城.船('dao-1', 23, 50.6, 13, 3.4, 'pattamar', { label: '沿岸三角帆船' }).船('dao-2', 41.5, 54, 13, 3.4, 'pattamar', { sails: 'set', label: '进港的三角帆船' }).船('dao-3', 42.5, 49.6, 12, 3.1, 'mtepe', { label: '东非来的缝合帆船' });
[[19, 47.2, 'fishing', 5.6, 1.9], [27, 46.4, 'skiff', 5, 1.6], [37.5, 46.2, 'skiff', 5, 1.6], [46, 47.2, 'dugout', 5, 0.9], [54, 48.6, 'fishing', 6, 2], [8, 60, 'fishing', 6.5, 2], [35.5, 60.5, 'skiff', 5, 1.6]].forEach(([x, z, k, l, b], i) => 城.船(`xiao-${i + 1}`, x, z, l, b, k));

// ---------------- 摆设 ----------------
// 宫门、海滩上不种东西；椰枣只在园子里和几户人家门前
城.摊们([[23, 25, 'red'], [27, 24, 'blue'], [28, 27, 'green'], [35, 24, 'red'], [33, 27, 'blue'], [40, 24, 'green'], [40, 27, 'red'], [46, 25, 'blue'], [45, 27, 'green']], 'shi');
城.摊们([[23, 33, 'blue'], [28, 34, 'red'], [29, 37, 'green'], [34, 34, 'blue'], [33, 37, 'red'], [24, 37, 'green']], 'hai');
const 塔位 = new Set([19, 22, 26]);
for (let z = 19; z < 28; z++) 城.摆(塔位.has(z) ? 'tower' : z > 22 && z < 26 ? 'gate' : 'wall', 17, z); // 城墙只画西门这一小段，别处靠山
// 椰枣园：一棵一棵错开，让开水渠、棚屋、坡道和它们的门口
const 园树 = [];
for (let z = 9; z < 33; z += 2) for (let x = 5 + ((z >> 1) % 2) * 2; x < 17; x += 3) {
  const 楼上 = 城.buildings.some((b) => x >= b.x - 1 && x <= b.x + b.w && z >= b.z - 1 && z <= b.z + b.d + 1);
  if (城.地面[z][x] === 'g' && !楼上 && !(z > 20 && z < 28 && x > 9) && !(z > 30 && x > 9) && !(z < 13 && x > 14)) 园树.push([x, z]);
}
城.摆多('tree', 园树, { variant: 5 });
城.摆多('tree', [[38, 11], [47, 11], [51, 18], [51, 21], [17, 33], [44, 33], [22, 41], [45, 40], [53, 38]], { variant: 5 });
城.摆多('well', [[27, 17], [35, 26], [14, 26]]);
城.摆多('lantern', [[19, 15], [23, 17], [28, 15], [38, 15], [47, 15], [50, 16], [18, 27], [24, 23], [35, 23], [46, 23], [51, 25], [29, 25], [39, 26], [23, 32], [29, 33], [35, 32], [47, 32], [17, 38], [24, 39], [36, 39], [43, 39], [52, 45], [21, 45], [23, 44], [29, 44], [35, 44], [42, 44], [31, 48], [33, 51], [51, 44], [11, 22], [12, 44], [4, 47], [5, 50], [11, 50], [60, 44], [62, 51], [67, 51]]);
城.摆多('bollard', [[25, 44], [27, 44], [38, 44], [40, 44], [31, 46], [33, 46], [31, 51], [33, 49]]);
城.摆多('cargo-pile', [[23, 41], [25, 40], [26, 42], [28, 40], [37, 41], [38, 42], [41, 40], [41, 42], [42, 36], [42, 37], [36, 36], [35, 40], [29, 42], [23, 35], [24, 35], [31, 38], [35, 37], [33, 21], [34, 21], [27, 21], [46, 21], [19, 32]]);
城.摆多('crate', [[24, 41], [36, 41], [42, 42], [36, 37], [40, 33], [33, 20], [47, 30]], { stack: 2 });
城.摆多('crate', [[27, 40], [39, 42], [40, 41], [43, 37], [45, 37], [34, 22], [51, 41]]);
城.摆多('jars', [[23, 21], [27, 22], [40, 22], [46, 22], [35, 30], [35, 31], [39, 31], [23, 31], [47, 13], [11, 19], [44, 24], [22, 33], [17, 36], [53, 37]]);
城.摆多('spice-baskets', [[17, 28], [23, 22], [22, 24], [24, 26], [28, 25], [32, 25], [34, 26], [39, 24], [41, 26], [47, 26], [27, 33], [30, 34], [28, 36], [35, 35], [34, 38], [25, 38]]);
城.摆多('barrel', [[23, 39], [45, 35], [36, 42], [27, 32], [47, 31], [13, 46], [60, 45], [64, 50], [6, 45]]);
城.摆多('handcart', [[30, 41], [25, 34], [36, 25], [44, 34]]);
城.摆多('rope-anchor', [[30, 43], [46, 44], [53, 45], [34, 43], [50, 42]]);
城.摆多('beached-canoe', [[18, 45], [49, 45], [47, 42]]).摆多('net-rack', [[45, 43]]).摆多('fish-rack', [[56, 45]]);
// 船木场外堆的木料，用货堆和木桶凑
城.摆多('cargo-pile', [[46, 39], [47, 39], [52, 38], [52, 39], [51, 38], [56, 38]]);
城.拉('peng-qi-1', 'bunting', [23, 24], [27, 27], 3).拉('peng-qi-2', 'bunting', [33, 23], [39, 27], 3).拉('peng-qi-3', 'bunting', [28, 33], [35, 33], 3).拉('peng-qi-4', 'bunting', [41, 23], [47, 27], 3);
城.拉('yi-1', 'laundry-line', [23, 15], [28, 17], 2.4).拉('yi-2', 'laundry-line', [48, 14], [51, 17], 2.4);
const 挂 = (id, type, building, t, h) => 城.props.push({ id, type, attach: { building, side: 'south', t, h } });
挂('huo-1', 'wall-torch', 'xibao', 0.12, 2.2); 挂('huo-2', 'wall-torch', 'dongbao', 0.12, 2.2); 挂('huo-3', 'wall-torch', 'shuiguan', 0.15, 2.2); 挂('huo-4', 'wall-torch', 'cang', 0.1, 2.2); 挂('huo-5', 'wall-torch', 'buhang', 0.06, 2.4);
挂('qi-xi', 'wall-flag', 'xibao', 0.85, 2.9); 挂('qi-dong', 'wall-flag', 'dongbao', 0.85, 2.9);

// ---------------- 山上的小路 ----------------
// 放在摆设后面，因为小路要绕开树和灯。每层岩台都要走得到：碎块并进旁边的台子，整层的台子开一条一格升一级的山沟接到下面
{
  const 占 = new Set(), 阶格 = new Map(城.stairs.map((s) => [s.z * 宽 + s.x, s]));
  for (const b of 城.buildings) for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) 占.add(z * 宽 + x);
  for (const p of 城.props) if (Number.isInteger(p.x) && Number.isInteger(p.z) && !['boat', 'gate'].includes(p.type)) 占.add(p.z * 宽 + p.x);
  const 料 = (k) => 城.地面[Math.floor(k / 宽)][k % 宽], 高 = (k) => 城.高度[Math.floor(k / 宽)][k % 宽], 设 = (k, h) => { 城.高度[Math.floor(k / 宽)][k % 宽] = h; };
  const 邻 = (k) => [k % 宽 ? k - 1 : -1, k % 宽 < 宽 - 1 ? k + 1 : -1, k - 宽, k + 宽 < 宽 * 深 ? k + 宽 : -1].filter((n) => n >= 0 && 料(n) !== '~' && !占.has(n));
  const 通 = (a, b) => 阶格.has(a) && 阶格.has(b) ? true : 阶格.has(a) || 阶格.has(b) ? (() => { const s = 阶格.get(a) ?? 阶格.get(b), g = 阶格.has(a) ? b : a, 顺 = s.rise === '-z' ? g % 宽 === s.x : Math.floor(g / 宽) === s.z; return 顺 && (Math.abs(高(g) - 城.高度[s.z][s.x]) <= 1 || Math.abs(高(g) - 城.高度[s.z][s.x] - s.height * 4) <= 1); })() : Math.abs(高(a) - 高(b)) <= 1;
  const 漫 = (起) => { const 见 = new Set([起]); for (const k of 见) for (const n of 邻(k)) if (!见.has(n) && 通(k, n)) 见.add(n); return 见; };
  for (let 轮 = 0; 轮 < 200; 轮++) {
    const 到 = 漫(42 * 宽 + 32); let 块 = null;
    const 看过 = new Set(到);
    for (let k = 0; k < 宽 * 深; k++) if (!看过.has(k) && 料(k) !== '~' && !占.has(k)) { const r = 漫(k); for (const n of r) 看过.add(n); if ((料(k) !== 'g' || r.size < 8) && (!块 || r.size < 块.size) && [...r].some((q) => 邻(q).some((n) => 到.has(n)))) 块 = r; }
    if (!块) break;
    let 好 = null; // 落差最小、又不挤在图边上、瞭望塔脚下的一处接口
    for (const q of 块) for (const n of 邻(q)) if (到.has(n) && !阶格.has(n)) { const x = q % 宽, 差 = Math.abs(高(q) - 高(n)), 分 = 差 * 10 + (x < 3 || x > 66 || q < 7 * 宽 && (Math.abs(x - 13) < 8 || Math.abs(x - 61) < 8) ? 60 : 0) + ((q * 7919) % 13); if (!好 || 分 < 好.分) 好 = { 分, q, n }; }
    const 底高 = 高(好.n), 离 = new Map([[好.q, 1]]), 队 = [好.q];
    if (块.size < 8) { for (const q of 块) { 设(q, 底高); if (料(q) !== 's') 城.地面[Math.floor(q / 宽)][q % 宽] = 'c'; } continue; }
    for (const k of 队) for (const n of 邻(k)) if (块.has(n) && !离.has(n)) { 离.set(n, 离.get(k) + 1); 队.push(n); }
    for (const [k, d] of 离) 设(k, 高(k) > 底高 ? Math.min(高(k), 底高 + d) : Math.max(高(k), 底高 - d));
  }
}

// ---------------- 人 ----------------
城.泊(32, 52).生(32.5, 42.5);
城.信('xin-mocha', '摩卡来的咖啡商人', 27, 43, 'ar-merchant').信('xin-surat', '苏拉特来的巴尼亚布商', 36, 43, 'mg-merchant').信('xin-aleppo', '阿勒颇来的驼队商人', 31, 35, 'sy-merchant');
城.信('xin-mombasa', '蒙巴萨来的象牙商', 21, 43, 'sw-merchant', { palette: 'teal' });
城.信('tuo-1', '刚穿过沙漠的骆驼', 15, 21, 'camel', { facing: 'left' }).信('tuo-2', '卸货的骆驼', 11, 27, 'camel', { facing: 'right' });
城.块('matou', '石码头', ['quay', 'work'], [[23, 40, 20, 4]])
  .块('xitan', '西沙滩', ['work'], [[17, 43, 4, 3]])
  .块('dongtan', '东沙滩', ['work'], [[44, 41, 9, 4]])
  .块('chuangong', '船木场前', ['shipyard', 'work'], [[45, 38, 9, 3]])
  .块('haishi', '海边场子', ['plaza', 'market'], [[23, 33, 14, 5]])
  .块('shiji', '窄市集', ['street', 'market'], [[18, 24, 33, 3]])
  .块('jiage', '谈象牙价的地方', ['market'], [[28, 25, 6, 2]])
  .块('gongqian', '宫楼前', ['plaza', 'official'], [[28, 15, 18, 3]])
  .块('shanjiao', '山脚人家', ['street', 'residential'], [[18, 15, 9, 3], [47, 14, 5, 4]])
  .块('zaoyuan', '椰枣园', ['garden'], [[7, 12, 9, 6]])
  .块('menwai', '西门外', ['gate', 'work'], [[10, 23, 4, 4]])
  .块('xibaotai', '贾拉里堡岩顶', ['military'], [[3, 42, 9, 8]])
  .块('dongbaotai', '米拉尼堡岩顶', ['military'], [[61, 43, 7, 8]]);
城.点('ma-1', 'work', '数象牙', 28, 42).点('ma-2', 'work', '过秤', 40, 42).点('tan-1', 'work', '补渔网', 18, 44).点('tan-2', 'work', '修船底', 50, 44).点('tan-3', 'work', '缝船板', 48, 43)
  .点('chuan-1', 'work', '刨木料', 47, 38).点('chuan-2', 'work', '锯木头', 50, 39).点('chuan-3', 'work', '捻麻丝', 48, 40).点('hai-1', 'work', '晒枣子', 30, 36).点('hai-2', 'work', '装枣子', 36, 34)
  .点('yuan-1', 'work', '摘枣子', 12, 12).点('yuan-2', 'work', '清水渠', 10, 16).点('yuan-3', 'work', '浇园子', 14, 14).点('shui-1', 'fetch-water', '打水', 27, 18).点('shui-2', 'fetch-water', '饮骆驼', 13, 26)
  .点('men-1', 'guard', '西门站岗', 18, 23).点('gong-1', 'guard', '宫门站岗', 31, 14).点('gong-2', 'guard', '宫门站岗', 35, 14).点('bao-1', 'guard', '望海', 9, 50).点('bao-2', 'guard', '望海', 63, 52).点('dao', 'pray', '礼拜前歇脚', 41, 15);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 巡 = (zone) => [{ when: '*', do: 'patrol', zone }];
城.群('tiaofu', 'ar-porter', 'matou', 数(2, 5, 2, 0), [{ when: 'day', do: 'carry', from: 'zone:matou', to: 'door:cang', item: 'sack' }, 逛('matou')])
  .群('tiaofu-2', 'ar-porter', 'haishi', 数(1, 4, 2, 0), [{ when: 'day', do: 'carry', from: 'door:liangshi', to: 'zone:matou', item: 'sack' }, 逛('haishi')])
  .群('shuishou', 'ar-sailor', 'matou', 数(2, 4, 3, 1)).群('shuishou-2', 'ar-sailor', 'xitan', 数(1, 2, 1, 0), 干('xitan')).群('shuishou-3', ['mg-sailor', 'ar-sailor'], 'dongtan', 数(1, 3, 2, 0), 干('dongtan'))
  .群('jiang', 'shipwright', 'chuangong', 数(1, 4, 1, 0), 干('chuangong'))
  .群('fan', 'ar-vendor', 'shiji', 数(2, 6, 3, 0), [{ when: '*', do: 'work', zone: 'shiji' }]).群('fan-2', ['ar-vendor', 'ba-vendor'], 'haishi', 数(1, 4, 2, 0), [{ when: '*', do: 'work', zone: 'haishi' }])
  .群('shang', ['ar-merchant', 'mg-merchant'], 'jiage', 数(0, 4, 2, 0), 聊('jiage')).群('shang-2', ['ar-merchant', 'sy-merchant'], 'gongqian', 数(0, 3, 2, 0), 聊('gongqian'))
  .群('fu', 'ar-woman', 'shiji', 数(1, 4, 2, 0)).群('fu-2', 'ar-woman', 'shanjiao', 数(1, 3, 2, 0)).群('nong', 'ar-townsman', 'zaoyuan', 数(1, 3, 1, 0), 干('zaoyuan'))
  .群('min', 'ar-townsman', 'gongqian', 数(1, 3, 3, 0)).群('min-2', ['ar-townsman', 'ba-townsman'], 'haishi', 数(1, 4, 3, 1))
  .群('hai', 'ar-child', 'shanjiao', 数(0, 2, 1, 0)).群('hai-2', 'ar-child', 'haishi', 数(0, 2, 1, 0))
  .群('bing-xi', 'ar-guard', 'xibaotai', 数(1, 2, 1, 1), 巡('xibaotai')).群('bing-dong', 'ar-guard', 'dongbaotai', 数(1, 2, 1, 1), 巡('dongbaotai')).群('bing', 'ar-guard', 'gongqian', 数(1, 2, 1, 1), 巡('gongqian')).群('gengfu', 'ar-guard', 'shiji', 数(0, 0, 1, 1), 巡('shiji'))
  .群('tuofu', 'sy-bedouin', 'menwai', 数(1, 2, 1, 1)).群('luotuo', 'camel', 'menwai', 数(1, 2, 2, 1))
  .群('gou', 'dog', 'haishi', 数(1, 1, 1, 1)).群('gezi', 'pigeon', 'gongqian', 数(1, 3, 1, 0)).群('ou', 'gull', 'dongtan', 数(1, 3, 1, 0));
console.log('人数', ['dawn', 'day', 'dusk', 'night'].map((t) => 城.population.reduce((s, p) => s + p.count[t], 0)).join(' / '));
// 两边岩顶的炮，一半对着湾口、一半对着外海
城.摆多('cannon', [[3, 52], [8, 52], [12, 45, { rot: 90 }], [12, 48, { rot: 90 }], [60, 48, { rot: 270 }], [60, 51, { rot: 270 }], [66, 52], [69, 52]]);
城.写();
