// 蒙巴萨（1700 年前后）：刚换了主人的城堡，底下是白珊瑚石的窄巷子。运行：node tools/zaocheng/cheng/mombasa.mjs
// 斯瓦希里势力的中心城：楼 21–23，摆设 180–200，灯 28–31，白天的人 44–48，文件末尾自己先数一遍。
import { 开城, 数 } from '../ku.mjs';

// 高度（级，一级 0.25 格）：堡垒台地 12；城从北往南低下来：清真寺街 10，上街 8，下街 6，码头 4
const 宽 = 56, 深 = 50, 堡级 = 12, 上 = 10, 中 = 8, 下 = 6, 码 = 4;
const 城 = 开城({
  id: 'mombasa', 名: '蒙巴萨', 样式: 'swahili', 宽, 深, 底: 上, 地: 'e',
  说明:
    '1700 年前后的蒙巴萨，东非海岸的大港（合成布局，凭一般知识）。图的南 = 真实的东：一条窄水道，对岸是大陆，长着红树和椰子；图的左 = 真实的南，海口在那一头。左边珊瑚崖上是耶稣堡，葡萄牙人 1593 年起造的，阿曼人围了三十三个月，1698 年冬天才打下来，墙脚还堆着打下来的石头和旧炮。右边是城：白珊瑚石的平顶房、雕花木门、窄巷子、一座圆锥塔的清真寺。为了好玩挪过、缩过的：真的堡垒大得多，四角是伸出去的棱堡，图上是一座方台；堡门真的朝城那一面，这里转过来朝海，好看见；真的城和堡隔着一片空地，这里挤近了；清真寺的圆锥塔照曼德里清真寺的意思画，塔身画成了方的；柱墓是这一带海岸常见的样子，不是蒙巴萨哪一座；缝船棚、红树杆子场都放在了一条街上。对岸只画了水边一线。样式里没有成捆的杆子，用一排排挨着的木料代替；没有芒果树，用阔叶树代替；没有驴，用骡子代替。',
});

// ---------------- 楼：先列出来，地跟着楼走 ----------------
const 平 = { roof: 'flat', roofTile: 'plastered', features: [] };
const 白 = { ...平, wall: 'whitewash' }, 灰 = { ...平, wall: 'plaster' }, 石 = { ...平, wall: 'stone' }, 暖 = { ...平, wall: 'brick' }, 草 = { wall: 'adobe', roof: 'hip', features: [] };
const 楼们 = [
  ['yesu-bao', '耶稣堡', 'landmark', 2, 20, 11, 9, 1, { style: 'iberian', wall: 'brick', roof: 'flat', roofTile: 'slate', features: [], floorHeight: 3.2, variant: 1 }],
  // 最北一排：高的都在这儿
  ['peng-1', null, 'house', 2, 0, 4, 3, 1, { ...草, variant: 1 }],
  ['peng-2', null, 'house', 9, 1, 5, 3, 1, { ...草, roof: 'gable', variant: 4 }],
  ['zhumu', '柱墓', 'landmark', 15, 0, 3, 3, 1, { ...平, wall: 'plaster', floorHeight: 2, variant: 0 }],
  ['qingzhensi', '清真寺', 'temple', 20, 0, 7, 5, 1, { ...白, floorHeight: 3.2, variant: 0 }],
  ['ta', null, 'landmark', 27, 0, 2, 2, 4, { ...白, floorHeight: 1.7, features: ['belltower'], variant: 0 }],
  ['dazhai', null, 'palace', 34, 0, 6, 5, 2, { ...灰, floorHeight: 2.6, features: ['balcony'], variant: 2 }],
  ['min-1', null, 'house', 40, 0, 4, 4, 3, { ...白, features: ['balcony'], variant: 5 }],
  ['min-2', null, 'house', 47, 0, 5, 4, 2, { ...暖, features: ['balcony'], variant: 3 }],
  // 上街
  ['jintie', '金匠铁匠铺', 'shop', 18, 11, 5, 4, 1, { ...石, variant: 4 }],
  ['xiangka', '香料咖啡行', 'shop', 23, 10, 5, 4, 1, { ...灰, variant: 10 }],
  ['bupu', '古吉拉特布铺', 'shop', 31, 11, 5, 4, 1, { ...白, floorHeight: 2.6, variant: 4 }],
  ['kafei', '咖啡棚', 'tavern', 36, 10, 4, 4, 1, { ...石, floorHeight: 2.2, variant: 14 }],
  ['min-4', null, 'house', 42, 12, 4, 3, 1, { ...灰, variant: 7 }],
  ['min-7', null, 'house', 49, 11, 4, 3, 1, { ...草, roof: 'gable', variant: 2 }],
  // 下街
  ['min-5', null, 'house', 20, 19, 3, 3, 1, { ...灰, variant: 5 }],
  ['kezhan', '三桅客舍', 'inn', 25, 20, 6, 4, 1, { ...白, variant: 1 }],
  ['xiangya', '象牙行', 'shop', 34, 19, 5, 4, 1, { ...白, floorHeight: 2.6, variant: 11 }],
  ['liangtang', '粮糖铺', 'shop', 39, 20, 5, 4, 1, { ...暖, floorHeight: 2.2, variant: 0 }],
  ['min-6', null, 'house', 46, 18, 4, 4, 2, { ...白, floorHeight: 2.2, features: ['balcony'], variant: 11 }],
  // 水边
  ['shuiguan', '税关', 'harbor', 24, 28, 5, 4, 1, { ...白, variant: 10 }],
  ['hongshu', '红树杆子场', 'shop', 37, 28, 5, 3, 1, { wall: 'adobe', roof: 'gable', features: [], variant: 3 }],
  ['chuanpeng', '缝船棚', 'shipyard', 47, 27, 7, 4, 1, { wall: 'adobe', roof: 'gable', features: [], variant: 6 }],
];
for (const [id, 名, kind, x, z, w, d, f, o] of 楼们) 城.楼(id, 名, kind, x, z, w, d, f, o);

// ---------------- 高低 ----------------
// 城里三道坎：每一列的坎落在那排楼的北墙根，楼就低着头坐在后面那条街的下边，挡得少；巷子里缓缓下去，中间的直街走石阶，上头一段往西错开三格
const 直街 = (x, 默认) => (默认 === 10 ? x >= 28 && x <= 30 : x >= 31 && x <= 33);
const 坎 = (x, 默认, 从, 到) => { const b = 城.buildings.find((b) => b.id !== 'yesu-bao' && x >= b.x && x < b.x + b.w && b.z >= 从 && b.z <= 到); return b ? { z: b.z, 陡: true } : { z: 默认, 陡: false }; };
const 城级 = (x, z) => {
  let h = 上;
  for (const [默认, 从, 到, 低] of [[10, 9, 13, 中], [19, 18, 21, 下], [28, 26, 29, 码]]) {
    const k = 坎(x, 默认, 从, 到);
    if (z >= k.z) h = !k.陡 && !直街(x, 默认) && z === k.z ? 低 + 1 : 低;
  }
  return h;
};
// 西边是坡：z 16 往南全是堡垒的台地，往东一格低一级接到街上；z 28 往南是陡崖
const 台级 = (x, z) => { const 顶 = z <= 14 ? 上 : z === 15 ? 11 : z >= 17 && z <= 19 && x < 13 ? 13 : 堡级, 起 = z <= 22 ? 14 : z === 23 ? 15 : 16; return 顶 - Math.max(0, x - 起); };
const 崖 = (x) => (x < 2 ? 31 : x < 5 ? 32 : 33); // 台地最南的一行
const 岸 = (x) => (x < 3 ? 36 : x < 8 ? 35 : x < 13 ? 36 : x < 17 ? 37 : x < 44 ? 37 : x < 48 ? 38 : x < 53 ? 37 : 36); // 水从哪一行起
const 南岸 = (x) => (x > 53 ? 48 : 49); // 对岸从哪一行起
for (let z = 0; z < 深; z++) for (let x = 0; x < 宽; x++) {
  const 定 = (料, 级) => 城.铺(x, z, 1, 1, 料).抬(x, z, 1, 1, 级);
  if (z >= 南岸(x)) 定('g', 1);
  else if (z >= 岸(x)) 城.铺(x, z, 1, 1, '~');
  else if (x <= 16 && z > 崖(x)) 定((x * 5 + z * 3) % 7 === 0 ? 'c' : 's', x === 16 ? 3 : Math.min(2, 岸(x) - z)); // 崖脚的礁石滩
  else if (x <= 16 && z >= 28) 定('g', 堡级);
  else if (x >= 44 && z >= 32) 定('s', Math.min(码, 岸(x) - z)); // 东头的沙滩
  else 定(x < 18 || x > 53 ? 'g' : 'e', z < 28 ? Math.max(城级(x, z), x < 24 ? 台级(x, z) : 0) : 城级(x, z));
}
for (const [x, z, 高] of [[1, 28, 1], [1, 29, 2], [2, 29, 2], [3, 29, 1], [2, 30, 1], [11, 29, 1], [12, 29, 2], [12, 30, 1], [13, 29, 1]]) 城.铺(x, z, 1, 1, 'c').抬(x, z, 1, 1, 堡级 + 高); // 墙脚打下来的碎石
// 石阶：直街三处，和从码头上堡垒台地的一处
for (const [z, 从] of [[10, 28], [19, 31], [28, 31]]) for (let i = 从; i < 从 + 3; i++) 城.铺(i, z, 1, 1, 'Q').阶(i, z, { height: 0.5 });
for (let k = 0; k < 4; k++) for (let z = 31; z <= 33; z++) 城.铺(20 - k, z, 1, 1, 'Q').抬(20 - k, z, 1, 1, 码 + 2 * k).阶(20 - k, z, { rise: '-x', height: 0.5 });

// ---------------- 地面 ----------------
城.铺(0, 0, 宽, 1, 'g'); // 北边一行是草，图外才接得上
for (let z = 0; z < 36; z++) for (let x = 0; x < 宽; x++) if (城.地面[z][x] === 'e' && (x < 1 || x > 52 + ((z * 5 + (z >> 2) * 3) % 4) - (z > 5 && z < 11 ? 2 : 0))) 城.地面[z][x] = 'g'; // 东头的地边弯一点
const 料 = (x, z, w, d, 字) => { for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) if (城.地面[j][i] !== '~' && !城.stairs.some((s) => s.x === i && s.z === j)) 城.地面[j][i] = 字; };
料(28, 5, 3, 12, 's'); 料(31, 16, 3, 18, 's'); 料(19, 5, 9, 3, 'f'); // 直街铺珊瑚沙；清真寺门前石板
料(22, 34, 22, 3, 'Q'); 城.铺(31, 37, 3, 6, 'Q').抬(31, 37, 3, 6, 码); // 短短一段石岸和栈桥
料(17, 28, 7, 9, 's'); 料(29, 32, 15, 2, 's'); 料(22, 33, 9, 1, 's');
料(14, 16, 6, 2, 'e'); 料(13, 16, 2, 14, 'e'); 料(4, 29, 7, 2, 'e'); 料(13, 30, 1, 1, 'e'); // 从上街绕到堡门的土路
料(1, 8, 18, 2, 'e'); // 往西去菜园的土路
for (let z = 11; z < 15; z++) 料(1, z, 8, 1, z % 2 ? 'e' : 'g'); // 菜园一垄一垄
for (let z = 4; z < 7; z++) 料(1, z, 6, 1, z % 2 ? 'g' : 'e');

// ---------------- 摆设：占了的格子不许再放，撞上就报出来 ----------------
const 格 = (x, z) => `${x},${z}`, 占 = new Set();
const 留 = (们) => { for (const [x, z] of 们) 占.add(格(x, z)); };
for (const b of 城.buildings) {
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) 占.add(格(x, z));
  const 门 = b.x + Math.floor((b.w - 1) / 2), 空 = b.name ? 4 : 2; for (let i = 0; i < 空; i++) for (const j of i < 2 ? [-1, 0, 1] : [0]) 占.add(格(门 + j, b.z + b.d + i));
}
for (const s of 城.stairs) for (const [i, j] of s.rise === '-z' ? [[0, 0], [0, 1], [0, -1]] : [[0, 0], [1, 0], [-1, 0]]) 占.add(格(s.x + i, s.z + j));
留([[29, 34], [29, 35], [29, 36], [36, 34], [36, 35], [36, 36], [40, 34], [15, 31], [15, 32], [15, 33], [32, 34], [32, 35], [32, 36], [32, 37], [32, 38], [32, 39]]); // 带信人、老人和他们身前，出生点
const 大 = { 'beached-canoe': [3, 1], 'net-rack': [2, 1], 'fish-rack': [2, 1], cannon: [1, 2], 'salt-heap': [3, 3] };
const 摆 = (type, 们, o = {}) => {
  for (const [x, z, 外 = {}] of 们) {
    const [a, b] = 大[type] ?? [1, 1], [w, d] = 外.rot === 90 || 外.rot === 270 ? [b, a] : [a, b], 脚 = Array.from({ length: w * d }, (_, k) => [x + (k % w), z + Math.floor(k / w)]);
    if (脚.some(([i, j]) => 占.has(格(i, j)) || (城.地面[j]?.[i] ?? '~') === '~')) { console.warn(`没摆：${type} ${x},${z}`); continue; }
    if (脚.some(([i, j]) => 城.高度[j][i] !== 城.高度[z][x])) console.warn(`不平：${type} ${x},${z}`);
    for (const [i, j] of 脚) 占.add(格(i, j));
    城.摆(type, x, z, { ...(o.label ? { id: `wu-${城.props.length}` } : {}), ...o, ...外 }); // 有名字的摆设要有 id
  }
};
const 摊 = (们, 前缀) => { const 好 = 们.filter(([x, z]) => { const 行 = !占.has(格(x, z)) && !占.has(格(x + 1, z)); if (!行) console.warn(`没摆：摊子 ${x},${z}`); return 行; }); for (const [x, z] of 好) 占.add(格(x, z)).add(格(x + 1, z)); 城.摊们(好, 前缀); };

// 对岸：一线红树和椰子，夹着几条拖上岸的独木舟和渔网，站满了才不会报“走不到”
{
  摆('beached-canoe', [[1, 49], [6, 49], [18, 49], [32, 49], [45, 49]]); 摆('net-rack', [[11, 49], [28, 49], [41, 49]]); 摆('fish-rack', [[15, 49], [24, 49], [38, 49], [50, 49]]);
  for (let x = 0; x < 宽; x++) for (let z = 南岸(x); z < 深; z++) if (!占.has(格(x, z))) 摆('tree', [[x, z, { variant: (x * 7 + z * 3) % 5 === 0 ? 1 : 8 }]]);
}
// 树：0 阔叶（当芒果），1 椰子，2 橘子，3 猴面包树，8 红树，11 芭蕉
摆('tree', [[15, 30]], { variant: 3 }); // 朝海的那一棵：老人就在树底下
摆('tree', [[7, 3], [1, 16]], { variant: 3 });
摆('tree', [[10, 11], [1, 7], [15, 8], [11, 14], [54, 17], [53, 6]], { variant: 0 });
摆('tree', [[0, 3], [14, 5], [18, 3], [30, 0], [32, 2], [45, 1], [53, 2], [0, 14], [54, 9], [54, 23], [0, 29], [17, 12]], { variant: 1 });
摆('tree', [[9, 0], [7, 6], [54, 13]], { variant: 11 }); 摆('tree', [[45, 5], [32, 0]], { variant: 2 });
摆('tree', [[0, 35], [2, 35], [55, 34]], { variant: 8 });

// 耶稣堡：墙脚的碎石和旧炮，堡后面烧石灰的珊瑚堆
摆('salt-heap', [[2, 17], [6, 17], [10, 17]], { label: '补墙用的珊瑚石灰' });
摆('cannon', [[4, 31], [11, 31]], { label: '堡里抬出来的旧炮' }); 摆('cannon', [[3, 33, { rot: 90 }], [8, 35, { rot: 270 }]], { label: '掉在滩上的旧炮' });
摆('barrel', [[12, 31]]);

// 灯：街上匀着摆，水边、坡上、角落也有
摆('lantern', [[14, 7], [19, 9], [27, 8], [32, 6], [38, 6], [45, 7], [51, 6], [6, 7], [17, 16], [22, 16], [29, 15], [35, 16], [41, 16], [48, 15], [18, 24], [24, 25], [30, 25], [34, 24], [44, 25], [50, 23],
  [23, 32], [30, 32], [35, 32], [43, 31], [46, 32], [54, 32], [31, 40], [13, 33], [2, 31], [21, 35]]);

// 摊子：上街四个，下街四个，石岸两个
摊([[22, 17], [26, 16], [46, 16]], 'shang'); 摊([[23, 27], [37, 26], [42, 26], [45, 24]], 'xia'); 摊([[22, 33], [41, 33]], 'an');

// 红树杆子：一垛一垛，等着装船
摆('beached-canoe', [[43, 28], [43, 29], [43, 30], [44, 33], [44, 34], [38, 35], [38, 36]], { label: '红树杆子' });
摆('beached-canoe', [[35, 29, { rot: 90 }], [36, 29, { rot: 90 }]], { label: '红树杆子' });
// 船木和岸上的小船
摆('beached-canoe', [[49, 35], [18, 35], [10, 35], [47, 25], [50, 25]]); 摆('net-rack', [[51, 34], [14, 35]]); 摆('fish-rack', [[52, 32]]);
摆('cargo-pile', [[22, 34], [23, 35], [27, 35], [29, 24], [43, 24], [40, 14], [35, 33], [24, 18], [30, 18], [52, 15]]);
摆('crate', [[25, 35], [42, 35], [34, 18]], { stack: 2 }); 摆('crate', [[22, 35], [41, 18], [40, 9]]);
摆('jars', [[14, 31], [16, 30], [18, 5], [19, 5], [17, 22], [39, 18], [46, 11], [8, 5], [5, 4], [52, 4], [29, 28]]);
摆('spice-baskets', [[28, 14], [28, 16], [30, 14], [44, 21]]);
摆('barrel', [[39, 24], [30, 31], [46, 31]]);
摆('bollard', [[30, 36], [34, 36], [31, 42], [33, 39]]); 摆('rope-anchor', [[24, 36], [42, 36], [48, 34]]);
摆('well', [[8, 10], [47, 6]]);
城.拉('yi-1', 'laundry-line', [44, 6], [44, 10], 2.2).拉('yi-2', 'laundry-line', [6, 1], [8, 1], 2.2).拉('yi-3', 'laundry-line', [50, 18], [53, 18], 2.2);
城.拉('qi-1', 'bunting', [21, 16], [27, 16], 3.1).拉('qi-2', 'bunting', [34, 25], [41, 25], 3.1);
const 挂 = (id, type, building, t, h) => 城.props.push({ id, type, attach: { building, side: 'south', t, h } });
挂('huo-1', 'wall-torch', 'yesu-bao', 0.3, 2); 挂('huo-2', 'wall-torch', 'yesu-bao', 0.7, 2); 挂('huo-3', 'wall-torch', 'shuiguan', 0.12, 2.1);

// ---------------- 船 ----------------
城.船('mtepe-1', 24.6, 40.4, 12, 3.2, 'mtepe', { label: '缝合帆船' }).船('mtepe-2', 40.4, 40.4, 12, 3.2, 'mtepe', { label: '装杆子的缝合帆船' }).船('mtepe-3', 45, 45.4, 11, 3, 'mtepe', { sails: 'set', label: '进港的缝合帆船' });
城.船('dao', 21.5, 45.2, 14, 4.2, 'caravel', { label: '马斯喀特来的三角帆船' });
城.船('pai-1', 51, 40.6, 8, 2.4, 'raft', { label: '红树杆子扎的排' });
[[8, 40, 'fishing', 6.4, 2], [3.5, 38.4, 'dugout', 5, 0.9], [15.5, 39.4, 'dugout', 5, 0.9], [11, 45, 'dugout', 5.5, 0.9, { sails: 'set' }], [37, 45.6, 'skiff', 5, 1.6]].forEach(([x, z, k, l, b, o = {}], i) => 城.船(`xiao-${i + 1}`, x, z, l, b, k, o));

// ---------------- 人 ----------------
城.泊(32, 42).生(32.5, 36.5);
城.信('xin-muscat', '马斯喀特来的水手', 29, 34, 'ar-sailor', { palette: 'teal' }).信('xin-surat', '苏拉特来的布商', 36, 34, 'in-merchant', { palette: 'ochre' }).信('xin-zanzibar', '桑给巴尔来的船夫', 40, 34, 'sw-sailor', { palette: 'olive' });
城.信('jiushi', '树底下的老人', 15, 31, 'sw-townsman', { palette: 'plum' });
城.块('matou', '石岸', ['quay', 'work'], [[22, 33, 22, 4]])
  .块('ganchang', '红树杆子场', ['work'], [[35, 31, 11, 3]])
  .块('dongtan', '缝船的沙滩', ['shipyard', 'work'], [[45, 32, 9, 4]])
  .块('xitan', '崖底下的滩', ['work'], [[6, 34, 13, 2]])
  .块('xiajie', '下街', ['street', 'market'], [[23, 24, 27, 3]])
  .块('shangjie', '上街', ['street', 'market'], [[19, 15, 32, 3]])
  .块('buqian', '布铺前谈价的地方', ['market'], [[31, 16, 4, 2]])
  .块('siqian', '清真寺前', ['plaza', 'religious'], [[19, 6, 11, 3]])
  .块('beijie', '高房子底下', ['street', 'residential'], [[32, 6, 19, 3]])
  .块('caiyuan', '城外的菜园', ['garden', 'residential'], [[1, 8, 15, 6]])
  .块('baomen', '耶稣堡门前', ['military', 'gate'], [[4, 29, 2, 2]])
  .块('baomen-2', '耶稣堡门前的东半边', ['military', 'gate'], [[9, 29, 2, 2]]);
城.点('bao-1', 'guard', '守堡门', 5, 30).点('bao-2', 'guard', '守堡门', 9, 30)
  .点('gan-1', 'work', '捆杆子', 42, 32).点('gan-2', 'work', '量杆子', 36, 32).点('gan-3', 'work', '点数', 42, 30).点('feng-1', 'work', '缝船板', 48, 33).点('feng-2', 'work', '搓椰棕绳', 51, 33).点('feng-3', 'work', '修独木舟', 50, 34)
  .点('ma', 'work', '过秤', 34, 34).点('wang', 'work', '补网', 14, 34).点('cai-1', 'work', '浇菜', 4, 12).点('cai-2', 'work', '摘豆子', 7, 13).点('shui', 'fetch-water', '打水', 9, 10).点('shui-2', 'fetch-water', '打水', 48, 6).点('dao-1', 'pray', '洗脚', 22, 8);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 卖 = (zone) => [{ when: '*', do: 'work', zone }], 巡 = (zone) => [{ when: '*', do: 'patrol', zone }], 搬 = (from, to, item, zone) => [{ when: 'day', do: 'carry', from, to, item }, 逛(zone)], 站 = (spot) => [{ when: '*', do: 'work', at: `spot:${spot}` }];
城.群('tiaofu', 'sw-porter', 'matou', 数(1, 3, 1, 0), 搬('door:liangtang', 'zone:matou', 'sack', 'matou')).群('ganfu', 'sw-porter', 'ganchang', 数(1, 3, 1, 0), 干('ganchang'))
  .群('shuishou', 'sw-sailor', 'matou', 数(2, 3, 2, 1)).群('shuishou-2', 'ar-sailor', 'matou', 数(0, 2, 1, 0)).群('feng', 'sw-sailor', 'dongtan', 数(1, 3, 1, 0), 干('dongtan')).群('yu', 'sw-townsman', 'xitan', 数(1, 1, 0, 0), 干('xitan'))
  .群('fan', 'sw-vendor', 'shangjie', 数(1, 3, 2, 0), 卖('shangjie')).群('fan-2', 'sw-vendor', 'xiajie', 数(1, 3, 2, 0), 卖('xiajie')).群('fan-3', 'sw-vendor', 'matou', 数(0, 1, 1, 0), 卖('matou'))
  .群('shang', 'in-merchant', 'buqian', 数(0, 2, 1, 0), 聊('buqian')).群('shang-sw', 'sw-merchant', 'buqian', 数(0, 1, 1, 0), 聊('buqian')).群('shang-ar', 'ar-merchant', 'xiajie', 数(0, 2, 2, 0)).群('yin', 'in-townsman', 'shangjie', 数(0, 1, 1, 0)).群('yin-2', 'in-porter', 'shangjie', 数(0, 1, 0, 0))
  .群('fu', 'sw-woman', 'shangjie', 数(1, 2, 2, 0)).群('fu-2', 'sw-woman', 'beijie', 数(1, 2, 1, 0)).群('fu-3', 'sw-woman', 'caiyuan', 数(1, 1, 0, 0), 干('caiyuan'))
  .群('min', 'sw-townsman', 'siqian', 数(1, 2, 3, 0), 聊('siqian')).群('min-xia', 'sw-townsman', 'xiajie', 数(1, 2, 2, 0)).群('hai', 'sw-child', 'beijie', 数(0, 2, 1, 0)).群('hai-2', 'sw-child', 'dongtan', 数(0, 1, 1, 0))
  .群('bing-1', 'ar-guard', 'baomen', 数(1, 1, 1, 1), 站('bao-1')).群('bing-2', 'ar-guard', 'baomen-2', 数(1, 1, 1, 1), 站('bao-2')).群('gengfu', 'sw-townsman', 'xiajie', 数(0, 0, 1, 1), 巡('xiajie')).群('gengfu-2', 'sw-townsman', 'shangjie', 数(0, 0, 0, 1), 巡('shangjie'))
  .群('luo', 'mule', 'xiajie', 数(1, 1, 1, 0)).群('gou', 'dog', 'matou', 数(1, 1, 1, 1)).群('gezi', 'pigeon', 'siqian', 数(0, 2, 1, 0)).群('ou', 'gull', 'xitan', 数(1, 1, 1, 0));

// ---------------- 自己先数一遍 ----------------
const 人数 = (时) => 城.population.reduce((和, 群) => 和 + 群.count[时], 0), 灯 = 城.props.filter((p) => p.type === 'lantern').length;
console.log(`楼 ${城.buildings.length}，摆设 ${城.props.length}，灯 ${灯}，人 黎明${人数('dawn')} 白天${人数('day')} 黄昏${人数('dusk')} 夜里${人数('night')}`);
for (const [样, 几, 少, 多] of [['楼', 城.buildings.length, 21, 23], ['摆设', 城.props.length, 180, 200], ['灯', 灯, 28, 31], ['白天的人', 人数('day'), 44, 48]]) if (几 < 少 || 几 > 多) console.warn(`${样} ${几} 不在 ${少}–${多} 里`);
城.写();
