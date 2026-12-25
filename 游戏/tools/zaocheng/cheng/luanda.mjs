// 罗安达（1700 年前后）：贝壳当钱的城。运行：node tools/zaocheng/cheng/luanda.mjs
// 从北到南：上城（总督府、教堂，左边崖顶是堡）→ 红土陡坡 → 下城的街 → 海滩和码头 → 海湾 → 沙洲岛 → 外海。
// 安哥拉势力的中心城：楼 21–23，摆设 180–200，灯 28–31，白天的人 42–46，文件末尾自己先数一遍。
import { 开城, 数 } from '../ku.mjs';

// 高度（级，一级 0.25 格）：崖顶 17，上城 16，坡上一格降一级，铺子那排 7，街 6，码头 4，沙洲 1
const 宽 = 56, 深 = 50, 堡级 = 17, 上 = 16, 铺级 = 7, 街级 = 6, 码 = 4;
const 城 = 开城({
  id: 'luanda', 名: '罗安达', 样式: 'sahel', 宽, 深, 底: 上, 地: 'e', 边: { south: 'water' },
  说明:
    '1700 年前后的罗安达，葡萄牙人在安哥拉的首府（合成布局，凭一般知识）。图的南 = 真实的北，也就是海湾和外面那条长沙洲岛；左右跟真的反过来，圣米格尔堡真在西头，图上画在左边。上城在坡顶：总督府、耶稣会的教堂和学院；下城在水边：抹白灰的草顶矮屋、商人的货栈、集市。为了好玩挪过、缩过的：真的坡高五六十米，路绕得远，这里缩成一面红土陡坡；真的堡大得多，形状不方，这里是一座四方棱堡；沙洲真的有好几公里长、离岸一两公里，这里挪近了，退潮时左边露出一道沙嘴，能走过去；水真的从南边的宽扎河和北边的本戈河用船运来，这里画成码头边一排水缸和几条运水船；岩盐真的产在南边的基萨马，这里只有铺子。没画：别的几座教堂和修院、岸边的小堡、沙洲上的整座村子。不能加：十九世纪以后的房子（粉红色的银行大楼一类）。下城海滩东头的小石台是安静的角落：一棵猴面包树、一盏灯、两只坛子、一个人，别的什么都不要放。',
});

// ---------------- 水和岸 ----------------
const 岸 = (x) => (x < 2 ? 36 : x < 7 ? 38 : x < 12 ? 37 : x < 19 ? 38 : x < 42 ? 38 : x < 46 ? 37 : x < 55 ? 36 : 35); // 水从哪一行起
const 洲北 = (x) => (x < 7 ? 99 : x < 10 ? 47 : x < 23 ? 46 : x < 41 ? 47 : x < 48 ? 46 : 47), 洲南 = (x) => (x < 9 ? 48 : x < 24 ? 50 : x < 34 ? 49 : x < 37 ? 49 : x < 50 ? 50 : 49); // 沙洲：从哪一行到哪一行
for (let x = 0; x < 宽; x++) for (let z = 岸(x); z < 深; z++) 城.铺(x, z, 1, 1, z >= 洲北(x) && z < 洲南(x) ? 's' : '~');
// 退潮露出来的沙嘴：从崖脚通到沙洲
for (let z = 36; z < 48; z++) { const 中 = 3.6 + Math.max(0, z - 38) * 0.42 + 0.4 * Math.sin(z * 0.9); for (let x = Math.round(中 - 1); x <= Math.round(中 + 1); x++) 城.铺(x, z, 1, 1, 's'); }
城.铺(50, 35, 4, 4, 'Q'); // 东头朝海的小石台
城.铺(20, 35, 22, 3, 'Q').铺(29, 38, 3, 6, 'Q'); // 短短一段石岸和栈桥
const 水 = (x, z) => 城.地面[z]?.[x] === '~';

// ---------------- 楼：id、名、种类、x、z、宽、深、层、地基几级、额外 ----------------
const 白 = { style: 'iberian', wall: 'whitewash', roofTile: 'slate', roof: 'gable', floorHeight: 2.8 }; // 上城和商人货栈：白墙、灰石门框、红筒瓦
const 草 = { wall: 'whitewash', roof: 'hip', floorHeight: 2.3 }, 坡草 = { ...草, roof: 'gable' }; // 下城：白灰墙、草顶
const 楼们 = [
  // 上城
  ['shengmige', '圣米格尔堡', 'landmark', 2, 9, 10, 8, 1, 堡级, { ...白, roof: 'flat', floorHeight: 2.9, variant: 0 }],
  ['bing', null, 'house', 3, 0, 4, 3, 1, 上, { ...白, variant: 1 }],
  ['shang-1', null, 'house', 15, 0, 4, 4, 1, 上, { ...白, roof: 'hip', variant: 5 }],
  ['xueyuan', null, 'house', 20, 0, 6, 4, 2, 上, { ...白, floorHeight: 2.6, variant: 0 }],
  ['jiaotang', '耶稣会教堂', 'temple', 26, 0, 7, 8, 1, 上, { ...白, floorHeight: 4.8, features: ['belltower'], variant: 1 }],
  ['zongdufu', '总督府', 'palace', 39, 0, 13, 6, 2, 上, { ...白, roof: 'hip', floorHeight: 3, variant: 0 }],
  // 坡上的台地
  ['po-1', null, 'house', 17, 14, 5, 3, 1, 12, { ...草, variant: 2 }],
  ['po-2', null, 'house', 45, 14, 5, 3, 1, 12, { ...坡草, variant: 4 }],
  // 下城街
  ['yanyan', '岩盐行', 'shop', 15, 23, 5, 3, 1, 铺级, { ...坡草, variant: 3 }],
  ['zahuo', '烟草花砖铺', 'shop', 23, 22, 5, 3, 1, 铺级, { ...草, variant: 0 }],
  ['xiangya', '象牙行', 'shop', 33, 21, 5, 4, 1, 铺级, { ...白, floorHeight: 2.6, variant: 4 }],
  ['liangjiu', '粮酒铺', 'shop', 39, 22, 6, 3, 1, 铺级, { ...坡草, variant: 6 }],
  ['qianzhuang', '贝壳钱庄', 'bank', 46, 23, 5, 3, 1, 铺级, { ...草, variant: 5 }],
  ['min-1', null, 'house', 51, 18, 4, 3, 1, 10, { ...草, variant: 1 }],
  // 水边
  ['jishi', null, 'market', 15, 31, 6, 3, 1, 5, { ...草, wall: 'adobe', floorHeight: 2.4, variant: 2 }],
  ['pimu', '皮木货栈', 'shop', 23, 31, 5, 3, 1, 5, { ...白, floorHeight: 2.6, variant: 8 }],
  ['kezhan', '下城客栈', 'inn', 33, 31, 6, 3, 1, 5, { ...草, variant: 7 }],
  ['huocang', '码头货仓', 'warehouse', 40, 31, 6, 3, 1, 5, { ...白, floorHeight: 2.6, variant: 3 }],
  ['min-2', null, 'house', 49, 28, 5, 3, 1, 5, { ...坡草, variant: 9 }],
  ['jiuguan', '沙洲酒馆', 'tavern', 9, 26, 5, 3, 1, 5, { ...草, variant: 10 }],
  ['chuanpeng', '补船棚', 'shipyard', 2, 28, 5, 3, 1, 4, { roof: 'gable', wall: 'timber', floorHeight: 2.3, variant: 0 }],
  // 沙洲岛上露出来的一角村子
  ['dao-1', null, 'house', 12, 46, 4, 3, 1, 1, { wall: 'timber', roof: 'gable', floorHeight: 2.2, variant: 3 }],
  ['dao-2', null, 'house', 18, 46, 4, 3, 1, 1, { wall: 'timber', roof: 'hip', floorHeight: 2.2, variant: 6 }],
];

// ---------------- 高低：先定平地基，别处一格最多差一级（这样画出来是土坡，差两级就成石头墙了）；只有堡底下那面崖是直的 ----------------
const 键 = (x, z) => z * 宽 + x, 定 = new Map(), 内 = (x, z) => x >= 0 && z >= 0 && x < 宽 && z < 深;
const 平 = (x, z, w, d, 级) => { for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) if (内(i, j) && !水(i, j)) 定.set(键(i, j), 级); };
const 崖南 = (x) => (x < 12 ? 20 : x === 12 ? 19 : x === 13 ? 18 : 16); // 崖顶最南的一行（x 0–14）；往下是直的
const 石棱 = [[0, 21, 12], [1, 21, 13], [2, 21, 10], [8, 21, 11], [9, 21, 12], [13, 19, 12], [12, 20, 10], [13, 20, 9]]; // 崖腰上凸出来的几块，长着树
/** 0 平常，1 崖顶，2 崖腰的石棱 */
const 区 = (x, z) => (石棱.some(([a, b]) => a === x && b === z) ? 2 : x < 15 && z > 12 && z <= 崖南(x) ? 1 : 0);
for (const [x, z, 级] of 石棱) 定.set(键(x, z), 级);
for (const [, , , x, z, w, d, , 级] of 楼们) 平(x, z, w, d + 1, 级);
平(0, 0, 宽, 1, 上); for (let x = 0; x < 15; x++) 平(x, 9, 1, 崖南(x) - 8, 堡级); 平(39, 6, 13, 5, 上); 平(24, 8, 11, 3, 上); 平(20, 23, 3, 3, 铺级); 平(0, 21, 14, 4, 5); // 最北一行、崖顶、府前、堂前
平(20, 35, 22, 3, 码); 平(29, 38, 3, 6, 码); 平(50, 35, 4, 4, 码);
const 想 = (x, z) => {
  if (z > 44 || (z > 岸(x) - 1 && x < 10)) return 1;
  if (z < 12) return 上;
  if (z <= 21) return 上 - (z - 11) + 0.9 * Math.sin(x * 0.42) + 0.5 * Math.sin(x * 0.9 + z * 0.7);
  if (z < 26) return x < 15 ? 5 : 铺级; if (z < 30) return 街级; if (z < 34) return 5;
  return Math.max(1, Math.min(码, 岸(x) - z));
};
const 四邻 = [[1, 0], [-1, 0], [0, 1], [0, -1]], 陆 = []; for (let z = 0; z < 深; z++) for (let x = 0; x < 宽; x++) if (!水(x, z)) 陆.push([x, z]);
const 台 = (x, z) => x > 49 && x < 54 && z > 35 && z < 39;
const 断 = (x, z, a, b) => 区(x, z) !== 区(a, b) || 区(x, z) === 2 || (城.地面[z][x] === 'Q') !== (城.地面[b][a] === 'Q') && z > 35 || 台(x, z) !== 台(a, b);
const 摊开 = (起, 向) => { const 图 = [...起]; for (let 动 = true; 动; ) { 动 = false; for (const [x, z] of 陆) for (const [i, j] of 四邻) { const a = x + i, b = z + j; if (!内(a, b) || 水(a, b) || 断(x, z, a, b)) continue; const 可 = 图[键(a, b)] + 向; if (向 > 0 ? 可 < 图[键(x, z)] : 可 > 图[键(x, z)]) { 图[键(x, z)] = 可; 动 = true; } } } return 图; };
const 起 = (n) => Array.from({ length: 宽 * 深 }, (_, k) => 定.get(k) ?? n), 顶 = 摊开(起(99), 1), 低 = 摊开(起(-99), -1);
for (const [k, 级] of 定) if (顶[k] < 级 || 低[k] > 级) console.warn(`两块平地离得太近，接不上：${k % 宽},${Math.floor(k / 宽)} 定 ${级}，只能 ${低[k]}–${顶[k]}`);
const 高 = 摊开(起(0).map((_, k) => 定.get(k) ?? Math.max(1, Math.min(顶[k], Math.max(低[k], Math.round(想(k % 宽, Math.floor(k / 宽))))))), 1);
for (const [x, z] of 陆) 城.抬(x, z, 1, 1, 高[键(x, z)]);

// ---------------- 地面：红土打底，草是一片一片的；路是踩出来的，边是毛的 ----------------
const 乱 = (x, z) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); }; // 每次都一样的“随便”
const 料 = (x, z, w, d, 字, 只) => { for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) if (内(i, j) && !水(i, j) && 城.地面[j][i] !== 'Q' && (!只 || 只.includes(城.地面[j][i]))) 城.地面[j][i] = 字; };
for (const [x, z] of 陆) {
  if (城.地面[z][x] === 'Q') continue;
  const 草处 = Math.sin(x * 0.55 + z * 0.31) + Math.sin(z * 0.8 - x * 0.27) + (乱(x, z) - 0.5) * 1.1;
  城.地面[z][x] = z >= 34 || (x < 15 && z >= 23) ? 's' : z < 22 && x > 0 && x < 宽 - 1 && z > 0 && 草处 > (z > 11 ? 0.7 : 1.05) ? 'g' : 'e';
}
const 路 = (点们, 粗 = 1.5) => 点们.slice(1).forEach(([bx, bz], i) => { const [ax, az] = 点们[i], 长 = Math.hypot(bx - ax, bz - az); for (let t = 0; t <= 长; t += 0.4) { const px = ax + ((bx - ax) * t) / 长, pz = az + ((bz - az) * t) / 长; for (let z = Math.floor(pz - 粗 - 1); z <= pz + 粗 + 1; z++) for (let x = Math.floor(px - 粗 - 1); x <= px + 粗 + 1; x++) if (Math.hypot(x + 0.5 - px, z + 0.5 - pz) < 粗 + (乱(x, z) - 0.5) * 0.5) 料(x, z, 1, 1, 'e'); } });
路([[30.5, 34], [30, 25], [28, 20], [31, 15.5], [29.5, 9]], 1.8); // 从栈桥一直上到教堂门口的红土坡路
路([[29.5, 10], [45, 8.5]], 2); 路([[29.5, 10.5], [13.5, 10.5], [13.5, 18], [3, 18.5]], 1.4); // 去总督府、去堡门

for (const [x, z, 几] of [[42, 17, 7], [41, 19, 9], [42, 21, 8], [15, 18, 8], [16, 20, 7], [8, 1, 5], [8, 3, 5], [53, 13, 2], [52, 15, 3]]) 料(x, z, 几, 1, 'g'), 料(x, z + 1, 几, 1, 'e'); // 木薯地、菜地：一垄绿一垄土
// ---------------- 楼 ----------------
for (const [id, 名, kind, x, z, w, d, f, , 外] of 楼们) 城.楼(id, 名, kind, x, z, w, d, f, { features: [], ...外 });

// ---------------- 摆设：占了的格子不许再放，撞上就报出来 ----------------
const 格 = (x, z) => `${x},${z}`, 占 = new Set();
const 留 = (们) => { for (const [x, z] of 们) 占.add(格(x, z)); };
for (const b of 城.buildings) {
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) 占.add(格(x, z));
  const 门 = b.x + Math.floor((b.w - 1) / 2), 空 = b.name ? 4 : 2; for (let i = 0; i < 空; i++) for (const j of i < 2 ? [-1, 0, 1] : [0]) 占.add(格(门 + j, b.z + b.d + i));
}
留([[27, 36], [27, 37], [33, 36], [33, 37], [30, 36], [30, 35], [30, 37], [30, 38], [30, 39], [30, 40], [30, 41], [30, 42], [30, 43], [51, 34], [51, 35], [51, 36], [51, 37], [51, 38], [52, 36], [50, 36]]); // 带信人、出生点、老妇人和身前
const 大 = { 'beached-canoe': [3, 1], 'net-rack': [2, 1], 'fish-rack': [2, 1], cannon: [1, 2], 'salt-heap': [3, 3] };
const 摆 = (type, 们, o = {}) => {
  for (const [x, z, 外 = {}] of 们) {
    const [a, b] = 大[type] ?? [1, 1], [w, d] = 外.rot === 90 || 外.rot === 270 ? [b, a] : [a, b], 脚 = Array.from({ length: w * d }, (_, k) => [x + (k % w), z + Math.floor(k / w)]);
    if (脚.some(([i, j]) => 占.has(格(i, j)) || !内(i, j) || 水(i, j))) { console.warn(`没摆：${type} ${x},${z}`); continue; }
    if (脚.some(([i, j]) => 高[键(i, j)] !== 高[键(x, z)])) console.warn(`不平：${type} ${x},${z}`);
    for (const [i, j] of 脚) 占.add(格(i, j));
    城.摆(type, x, z, { ...(o.label ? { id: `wu-${城.props.length}` } : {}), ...o, ...外 }); // 有名字的摆设要有 id
  }
};
const 摊 = (们, 前缀) => { const 好 = 们.filter(([x, z]) => { const 行 = !占.has(格(x, z)) && !占.has(格(x + 1, z)); if (!行) console.warn(`没摆：摊子 ${x},${z}`); return 行; }); for (const [x, z] of 好) 占.add(格(x, z)).add(格(x + 1, z)); 城.摊们(好, 前缀); };

// 安静的角落：一棵猴面包树、一盏灯、两只坛子，别的什么都不放
摆('tree', [[54, 33]], { variant: 10 }); 摆('lantern', [[53, 37]]); 摆('jars', [[50, 35], [53, 35]]);
// 猴面包树：坡路两边各一棵，堡后面一棵
摆('tree', [[24, 18], [37, 18], [11, 5]], { variant: 10 });
// 别的树：0 阔叶，1 油棕，2 芭蕉，6 椰子
摆('tree', [[0, 21], [9, 21], [13, 19]], { variant: 0 }); 摆('tree', [[1, 21], [2, 21], [8, 21], [12, 20], [13, 20]], { variant: 2 }); // 崖腰
摆('tree', [[36, 1], [54, 2], [13, 2], [43, 18], [22, 13], [55, 23]], { variant: 0 }); 摆('tree', [[34, 5], [18, 6], [54, 10]], { variant: 1 }); 摆('tree', [[23, 13], [50, 16], [16, 15], [38, 22]], { variant: 2 });
摆('tree', [[1, 25], [0, 30], [7, 33], [22, 46], [43, 47], [55, 48], [16, 46], [47, 34]], { variant: 6 });
// 盐：山里来的岩盐，在铺子边堆成一大堆
摆('salt-heap', [[20, 23]], { label: '岩盐堆' });
// 摊子
摊([[19, 28], [14, 28], [12, 31], [21, 32], [21, 34], [12, 34]], 'shi'); 摊([[27, 27], [32, 28], [38, 27], [44, 28], [51, 26]], 'jie');
// 卖水的：码头边一排水缸
摆('jars', [[20, 36], [21, 36], [22, 36], [23, 36], [24, 36]], { label: '水缸' });
摆('jars', [[14, 26], [22, 26], [38, 24], [32, 32], [46, 26], [52, 23], [8, 27], [11, 47], [17, 46], [16, 17], [43, 16], [33, 4], [20, 5], [44, 35]]);
// 铺子边
摆('barrel', [[45, 22], [45, 23], [38, 23], [14, 27], [39, 31], [46, 31], [28, 33], [1, 28]]); 摆('crate', [[28, 23], [32, 23], [39, 33], [46, 33], [28, 32], [39, 35]], { stack: 2 }); 摆('crate', [[28, 24], [46, 32], [38, 35], [22, 35]]);
摆('cargo-pile', [[22, 33], [28, 31], [39, 32], [40, 36], [44, 36], [38, 37], [32, 24], [19, 21]]);
摆('spice-baskets', [[18, 28], [21, 29], [13, 32], [21, 31], [26, 27], [37, 27], [43, 28], [21, 27], [14, 33]]);
摆('spice-baskets', [[27, 48], [31, 48], [41, 46]], { label: '装贝壳的筐' });
// 码头和海滩
摆('bollard', [[29, 40], [31, 42], [29, 43], [34, 37], [41, 37]]); 摆('rope-anchor', [[26, 37], [40, 37], [7, 36]]);
摆('beached-canoe', [[8, 31], [3, 35], [8, 35], [1, 29, { rot: 90 }], [42, 48], [35, 48]]); 摆('net-rack', [[1, 26], [5, 26], [12, 36], [28, 48], [39, 48], [46, 47]], { label: '晾着的渔网' }); 摆('fish-rack', [[5, 24], [9, 24], [45, 49], [32, 48], [15, 36]]);
// 崖顶的炮
摆('cannon', [[2, 19], [8, 19], [10, 19]]);
// 席子栏杆：坡路外边、教堂前的坡沿、菜园边
摆('balustrade', [[25, 11], [24, 11], [23, 11], [34, 11], [35, 11], [36, 11], [37, 11], [33, 15], [33, 16], [26, 19], [26, 20], [49, 13], [49, 12], [8, 4], [9, 4], [12, 4], [13, 4]]);
// 灯
摆('lantern', [[14, 6], [14, 12], [12, 19], [14, 16], [19, 9], [25, 9], [33, 9], [37, 8], [53, 8], [45, 10], [26, 15], [33, 13], [27, 20], [33, 19],
  [21, 26], [28, 26], [37, 25], [44, 25], [51, 24], [14, 25], [13, 30], [21, 33], [28, 34], [39, 34], [47, 31], [32, 37], [31, 40], [6, 32], [20, 37], [24, 48]]);
城.拉('yi-1', 'laundry-line', [9, 23], [13, 23], 2.1).拉('yi-2', 'laundry-line', [39, 16], [43, 16], 2.1).拉('yi-3', 'laundry-line', [22, 15], [25, 15], 2.1);
城.拉('qi-1', 'bunting', [14, 29], [22, 30], 3.1).拉('qi-2', 'bunting', [32, 26], [38, 26], 3.1);
const 挂 = (id, type, building, t, h) => 城.props.push({ id, type, attach: { building, side: 'south', t, h } });
挂('huo-1', 'wall-torch', 'shengmige', 0.25, 2); 挂('huo-2', 'wall-torch', 'shengmige', 0.75, 2); 挂('huo-3', 'wall-torch', 'zongdufu', 0.42, 2.1); 挂('huo-4', 'wall-torch', 'zongdufu', 0.58, 2.1); 挂('huo-5', 'wall-torch', 'huocang', 0.2, 2);

// ---------------- 船：石台前面的水空着 ----------------
城.船('chuan-1', 15.8, 42.4, 13, 3.8, 'caravel', { label: '沿岸跑的三角帆船' }).船('dachuan', 41.4, 42.6, 12.6, 4.4, 'nau', { label: '等顺风的大船' });
城.船('shui-1', 23.4, 39, 5, 1.6, 'skiff', { label: '运水船' }).船('shui-2', 26.6, 41.2, 5, 1.6, 'skiff', { label: '运水船' });
[[9.6, 38.8, 5], [17, 39.4, 5], [27.4, 45.2, 5], [34, 45.8, 5.5], [36.6, 38.8, 5], [50.5, 45, 5]].forEach(([x, z, l], i) => 城.船(`du-${i + 1}`, x, z, l, 0.9, 'dugout'));

// ---------------- 人 ----------------
城.泊(30, 43).生(30.5, 36.5);
城.信('xin-rio', '里约来的船长', 27, 36, 'ib-sailor', { palette: 'teal' }).信('xin-recife', '累西腓来的商人', 33, 36, 'br-townsman', { palette: 'ochre' }).信('jiushi', '卖水的老妇人', 51, 36, 'wa-woman', { palette: 'plum' });
城.块('matou', '石岸', ['quay', 'work'], [[36, 35, 6, 3], [32, 35, 3, 1]])
  .块('shuigang', '卖水的地方', ['quay', 'market'], [[20, 35, 4, 1], [20, 37, 4, 1]])
  .块('shatan', '补船晒网的沙滩', ['shipyard', 'work'], [[1, 33, 11, 3], [7, 31, 4, 2]])
  .块('yadi', '崖底下的滩', ['work'], [[1, 23, 8, 4]])
  .块('jishi', '集市', ['market', 'plaza'], [[12, 27, 11, 3], [11, 30, 4, 5], [21, 30, 2, 5]])
  .块('xiajie', '下城街', ['street', 'market'], [[23, 26, 27, 4]])
  .块('hangqian', '象牙行前说话的地方', ['market'], [[36, 28, 5, 2]])
  .块('polu', '红土坡路', ['street'], [[28, 12, 4, 13]])
  .块('potian', '坡上的木薯地', ['garden', 'residential'], [[15, 17, 9, 5], [43, 17, 8, 4]])
  .块('tangqian', '教堂前', ['plaza', 'religious'], [[25, 8, 9, 3]])
  .块('fuqian', '总督府前', ['official', 'plaza'], [[38, 7, 14, 4]])
  .块('shangjie', '上城的路', ['street', 'residential'], [[13, 5, 11, 6]])
  .块('baoqian', '堡门前', ['military', 'gate'], [[2, 17, 11, 2]])
  .块('dao-xi', '岛上筛贝壳的滩', ['work'], [[24, 47, 4, 2], [28, 48, 5, 1]]).块('dao-cun', '岛上的渔村', ['residential', 'work'], [[10, 49, 14, 1]]).块('dao-dong', '岛的东头', ['work'], [[41, 46, 7, 3]]);
城.点('shai-1', 'work', '筛贝壳', 26, 47).点('shai-2', 'work', '筛贝壳', 30, 48).点('shai-3', 'work', '拣贝壳', 42, 46)
  .点('wang-1', 'work', '补网', 5, 25).点('wang-2', 'work', '翻晒鱼', 9, 25).点('chuan-1', 'work', '刮船底', 6, 34).点('chuan-2', 'work', '捻船缝', 4, 32)
  .点('shui-1', 'work', '舀水卖', 21, 35).点('shui-2', 'work', '往缸里倒水', 23, 37).点('yan-1', 'work', '码岩盐', 22, 27)
  .点('gang-1', 'guard', '守堡门', 5, 18).点('gang-2', 'guard', '守堡门', 8, 18).点('gang-3', 'guard', '府门站岗', 43, 7).点('gang-4', 'guard', '府门站岗', 47, 7)
  .点('di-1', 'work', '锄木薯地', 20, 19).点('di-2', 'work', '起木薯', 47, 19).点('dao-1', 'pray', '在堂前祷告', 28, 10).点('kan-1', 'look-out', '看湾里的船', 32, 11);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 卖 = (zone) => [{ when: '*', do: 'work', zone }];
const 巡 = (zone) => [{ when: '*', do: 'patrol', zone }], 搬 = (from, to, item, zone) => [{ when: 'day', do: 'carry', from, to, item }, 逛(zone)], 站 = (spot) => [{ when: '*', do: 'work', at: `spot:${spot}` }];
城.群('shaibei', 'wa-woman', 'dao-xi', 数(1, 2, 1, 0), 干('dao-xi')).群('shaibei-2', 'wa-woman', 'dao-dong', 数(0, 1, 0, 0), 干('dao-dong')).群('dao-ren', 'wa-fisherman', 'dao-cun', 数(1, 1, 1, 0)).群('dao-hai', 'wa-child', 'dao-cun', 数(0, 1, 1, 0))
  .群('yufu', 'wa-fisherman', 'yadi', 数(1, 2, 1, 0), 干('yadi')).群('xiuchuan', 'wa-fisherman', 'shatan', 数(1, 2, 1, 1), 干('shatan'))
  .群('maishui', 'wa-woman', 'shuigang', 数(1, 2, 1, 0), 干('shuigang')).群('tiaoshui', 'wa-porter', 'polu', 数(1, 2, 1, 0), 搬('zone:shuigang', 'door:zongdufu', 'barrel', 'polu'))
  .群('kangyan', 'wa-porter', 'jishi', 数(1, 2, 1, 0), 搬('door:yanyan', 'zone:matou', 'sack', 'jishi')).群('kangya', 'wa-porter', 'shangjie', 数(1, 2, 1, 0), 搬('zone:shangjie', 'door:xiangya', 'sack', 'shangjie')).群('zhuang', 'br-porter', 'matou', 数(1, 2, 1, 0), 搬('door:huocang', 'zone:matou', 'crate', 'matou'))
  .群('fan', 'wa-vendor', 'jishi', 数(1, 5, 2, 0), 卖('jishi')).群('fan-2', 'wa-vendor', 'xiajie', 数(1, 2, 2, 0), 卖('xiajie'))
  .群('fu', 'wa-woman', 'jishi', 数(0, 1, 1, 0)).群('min', 'wa-townsman', 'xiajie', 数(1, 2, 2, 0)).群('zhong', 'wa-townsman', 'potian', 数(1, 1, 0, 0), 干('potian')).群('hai', 'wa-child', 'polu', 数(0, 1, 1, 0))
  .群('shang', ['wa-merchant', 'br-townsman'], 'hangqian', 数(0, 2, 2, 0), 聊('hangqian')).群('ba-1', 'br-townsman', 'matou', 数(0, 1, 1, 0)).群('ba-2', 'br-woman', 'xiajie', 数(0, 1, 1, 0))
  .群('shuishou', 'ib-sailor', 'matou', 数(1, 1, 2, 1)).群('guan', 'ib-gentleman', 'fuqian', 数(0, 2, 1, 0), 聊('fuqian')).群('shenfu', 'ib-friar', 'tangqian', 数(1, 1, 1, 0)).群('xintu', 'wa-townsman', 'tangqian', 数(1, 1, 1, 0))
  .群('bing-1', 'watchman', 'baoqian', 数(1, 1, 1, 1), 站('gang-1')).群('bing-2', 'watchman', 'fuqian', 数(1, 1, 1, 1), 站('gang-3')).群('gengfu', 'watchman', 'xiajie', 数(0, 0, 1, 1), 巡('xiajie')).群('gengfu-2', 'watchman', 'jishi', 数(0, 0, 0, 1), 巡('jishi'))
  .群('gou', 'dog', 'jishi', 数(1, 1, 1, 1)).群('gou-2', 'dog', 'shatan', 数(0, 1, 0, 0)).群('ou', 'gull', 'shatan', 数(1, 1, 1, 0)).群('gezi', 'pigeon', 'tangqian', 数(0, 1, 1, 0));

// ---------------- 自己先数一遍 ----------------
const 人数 = (时) => 城.population.reduce((和, 群) => 和 + 群.count[时], 0), 灯 = 城.props.filter((p) => p.type === 'lantern').length;
console.log(`楼 ${城.buildings.length}，摆设 ${城.props.length}，灯 ${灯}，人 黎明${人数('dawn')} 白天${人数('day')} 黄昏${人数('dusk')} 夜里${人数('night')}`);
for (const [样, 几, 少, 多] of [['楼', 城.buildings.length, 21, 23], ['摆设', 城.props.length, 180, 200], ['灯', 灯, 28, 31], ['白天的人', 人数('day'), 42, 46]]) if (几 < 少 || 几 > 多) console.warn(`${样} ${几} 不在 ${少}–${多} 里`);
城.写();
