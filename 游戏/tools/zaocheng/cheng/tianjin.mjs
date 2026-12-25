// 天津（1700 年前后）：三条河碰头，一城的盐。大清京畿势力的中心城。运行：node tools/zaocheng/cheng/tianjin.mjs
// 中心城，但只画一角：楼 16 栋加两座盖席的盐堆、摆设 230 上下、灯 22–26、白天的人 38–42，文件末尾自己先数一遍。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 56, 深 = 50;
const 城 = 开城({
  id: 'tianjin', 名: '天津', 样式: 'chinese', 宽, 深, 底: 6, 地: 'e',
  说明:
    '1700 年前后（康熙年间）的天津（合成布局，凭一般知识）。图的南 = 真实的东南，也就是河水往海里去的方向。左边伸进来的是南运河，右边伸进来的是北运河，两条在南边碰头，合成海河，这里就叫三岔河口。海船停在大沽口，人和货换小船跟着潮水上来。正中一条石板路从栈桥直通鼓楼；左边是天后宫和宫前街；右边河湾里垫高的一块是盐坨：长芦的盐堆成一座座白丘，有的盖上芦席，有的还敞着。为了好玩挪过、缩过的：真的卫城在南运河南岸、海河西岸，这里搬到了两条河中间；鼓楼真的在四方城的正当中，天后宫在东门外，两处隔着城墙，这里离得很近；四面城墙只留左上角一段和一座门；钞关真的在北门外的南运河边；盐坨真的多在海河东岸，这里搬到城这边，好走进去看；河面缩窄了；从河边往里慢慢垫高，好让后面的街看得见，真的城里是平地。两座浮桥是加的，好走到对岸去；盐堆没有现成的图，借了别处的圆顶和草顶来画。望海寺没有画。',
});

// ---------------- 地 ----------------
// 码头 4 级，往北一格只差一级：宫前街 5–6 级，鼓楼前和右边的盐坨都垫到 9 级，后面的街才看得见
const 级 = (z) => (z <= 12 ? 9 : z <= 14 ? 21 - z : z <= 22 ? 6 : z <= 29 ? 5 : 4);
for (let z = 0; z < 深; z++) 城.抬(0, z, 宽, 1, 级(z));
// 河：每一列从哪一行开始是水，到哪一行又上岸。左边南运河，右边北运河，中间合成一条宽河
const 北岸 = (x) => (x < 4 ? 34 : x < 8 ? 35 : x < 43 ? 36 : x < 46 ? 33 : x < 49 ? 30 : 27);
const 南岸 = (x) => (x < 4 ? 41 : x < 7 ? 42 : x < 10 ? 44 : x < 12 ? 47 : x < 42 ? 深 : x < 44 ? 47 : x < 46 ? 43 : x < 48 ? 39 : x < 50 ? 37 : x < 53 ? 35 : 34);
// 盐坨：南边一格低一级地缓到水边
for (let z = 0; z < 27; z++) for (let x = 41; x < 宽; x++) { const h = Math.max(级(z), 9 - Math.max(43 - x, z - 19, 0)); 城.抬(x, z, 1, 1, z >= 24 ? 4 : h); if (h === 9 || (z < 24 && x >= 43)) 城.铺(x, z, 1, 1, 's'); }
// 路和草地
城.铺(0, 0, 41, 4, 'g').铺(13, 0, 28, 7, 'g').铺(18, 12, 23, 4, 'g').铺(0, 11, 7, 4, 'g').铺(0, 4, 1, 30, 'g').铺(0, 22, 1, 2, 'e');
城.铺(20, 7, 15, 5, 'f').铺(25, 7, 5, 29, 'f'); // 鼓楼前的空地，和直通栈桥的石板路
城.铺(1, 22, 42, 2, 'f'); // 宫前街街心
城.铺(2, 30, 53, 6, 'Q').铺(43, 24, 13, 6, 'Q').铺(0, 30, 2, 4, 'g'); // 码头，往右一直连到盐坨脚下
城.铺(7, 20, 10, 1, 'f').抬(7, 20, 10, 1, 8).铺(6, 22, 12, 8, 'f').铺(9, 21, 6, 1, 'f').抬(9, 21, 6, 1, 6).抬(8, 12, 8, 8, 9); // 天后宫的石台和宫前的空地
for (let x = 9; x < 15; x++) 城.阶(x, 21, { height: 0.5 });
for (const [x, z, w] of [[31, 13, 9], [31, 15, 9], [18, 13, 6], [18, 15, 6], [1, 12, 5], [1, 14, 5]]) 城.铺(x, z, w, 1, 'e'); // 菜畦：一垄土一垄草
// 两条河和对岸
for (let x = 0; x < 宽; x++) {
  const a = 北岸(x), b = 南岸(x); 城.铺(x, a, 1, b - a, '~');
  for (let z = b; z < 深; z++) 城.铺(x, z, 1, 1, z === b ? 's' : 'g').抬(x, z, 1, 1, z === b ? 2 : 3);
}
for (const [x, z, w] of [[4, 46, 5], [4, 48, 6], [47, 44, 8], [47, 46, 8], [47, 48, 8]]) 城.铺(x, z, w, 1, 'e');
城.铺(26, 36, 3, 6, 'Q').抬(26, 36, 3, 6, 4); // 栈桥
// 两座浮桥的板道：一深一浅，像一块块木板
const 浮桥 = [[1, 34, 41], [50, 27, 35]]; // 左边桥头在 x=1，从 z=34 到 z=40；右边桥头在 x=50
for (const [x, z0, z1] of 浮桥) for (let z = z0; z < z1; z++) 城.铺(x, z, 3, 1, z % 2 ? 's' : 'e').抬(x, z, 3, 1, 2);
城.抬(1, 33, 3, 1, 3).抬(50, 26, 3, 1, 3);

// ---------------- 楼 ----------------
// 北方青砖硬山：砖墙、灰瓦、crenellated 三样缺一不可，少一样就变成闽南房子
const 青 = (variant, o = {}) => ({ wall: 'brick', roofTile: 'slate', variant, ...o, features: ['crenellated', ...(o.features ?? [])] });
const 平 = (variant, o = {}) => 青(variant, { roof: 'flat', floorHeight: 2.2, ...o }); // 灰土平顶：穷人家和仓房
城.楼('gulou', '鼓楼', 'landmark', 24, 0, 7, 7, 2, 青(0, { roof: 'hip', floorHeight: 3.1 }));
城.楼('tianhou', '天后宫', 'temple', 8, 12, 8, 8, 1, 青(1, { features: ['belltower'] })); // belltower：门前一对高旗杆
城.楼('dazhai', null, 'house', 32, 0, 6, 7, 1, 青(2)); // 盐商的宅子
城.楼('cheng-1', null, 'house', 0, 0, 5, 4, 2, 青(5, { floorHeight: 2.3 })); // 城里的房子，二楼高过城墙
城.楼('cheng-2', null, 'house', 8, 0, 4, 4, 1, 平(3));
城.楼('zhu-1', null, 'house', 16, 0, 5, 4, 1, 平(6));
// 店：皮货行写 warehouse 才是自家管事，绸布庄写 shop 才是自家掌柜；钞关写 harbor 是书办
城.楼('choubu', '绸布庄', 'shop', 1, 16, 5, 4, 1, 青(3, { floorHeight: 2.3, features: ['sign'] }));
城.楼('kezhan', '三岔口客栈', 'inn', 18, 16, 6, 4, 2, 青(4, { floorHeight: 2, features: ['sign'] }));
城.楼('liangdian', '粮店', 'shop', 31, 16, 5, 4, 1, 青(6));
城.楼('pihuo', '皮货行', 'warehouse', 37, 16, 4, 4, 1, 青(9));
城.楼('jiulou', '河沿酒楼', 'tavern', 1, 26, 5, 4, 1, 青(7, { floorHeight: 2.1, features: ['sign'] }));
城.楼('chaoguan', '天津钞关', 'harbor', 18, 26, 6, 4, 1, 青(3, { roof: 'hip', floorHeight: 2.1 }));
城.楼('tiepu', '铁铺', 'shop', 31, 26, 4, 4, 1, 青(8, { floorHeight: 2.1, features: ['chimney'] }));
城.楼('yanhao', '长芦盐号', 'shop', 36, 26, 6, 4, 1, 青(12, { floorHeight: 2.1 }));
城.楼('hexi', null, 'house', 3, 44, 4, 3, 1, 平(1));
城.楼('hedong', null, 'house', 51, 39, 4, 4, 1, 平(4));
const 本地 = 城.buildings.length;
// 盐坨。敞着的白盐是 salt-heap 道具（3×3 一堆，挨着摆就成一大片）；盖着芦席的拿 korean 的圆草顶来变：把房子沉进地里，只露出屋顶。
// 门开在背后，门口沉下去一格，旁边接台阶上来：检查要求每扇门都走得到
const 席堆 = (id, x, z, w, d) => {
  const 脚 = 5, 门 = x + Math.floor((w - 1) / 2); 城.抬(x, z, w, d, 脚).抬(门, z - 1, 1, 1, 脚);
  for (let k = 1, 高 = 脚; 高 < 9; k++, 高 += 4) { 城.抬(门 + k, z - 1, 1, 1, 高).阶(门 + k, z - 1, { rise: '+x' }); }
  城.楼(id, null, 'house', x, z, w, d, 1, { wall: 'whitewash', roofTile: 'plastered', floorHeight: 1.5, door: 'north', litWindows: false, style: 'korean', variant: 0 });
};
席堆('yan-3', 43, 5, 4, 4); 席堆('yan-4', 51, 9, 4, 4);
const 盐堆 = [[48, 1], [51, 2], [48, 4], [52, 5], [45, 13], [48, 13], [46, 16]];
for (const b of 城.buildings.slice(0, 本地)) if (b.wall !== 'brick' || b.roofTile !== 'slate' || !b.features.includes('crenellated')) console.warn(`${b.id} 不是北方房子`);

// ---------------- 船 ----------------
// 漕船一条挨一条，船头顶着码头，等着过关
for (const [i, x] of [11.6, 14.8, 18, 21.2, 32.6, 35.8].entries()) 城.船(`cao-${i + 1}`, x, 40.9, 8.6, 2.7, 'junk', { heading: 'z', label: '等着过关的漕船' });
城.船('cao-7', 31, 47, 10, 3.2, 'junk', { sails: 'set', label: '往大沽口去的船' }).船('shan-1', 7.2, 37, 5, 1.7, 'sampan').船('shan-2', 6.2, 39.6, 5, 1.7, 'sampan', { label: '卖鱼的小船' })
  .船('yan-c1', 46.6, 34.6, 6, 1.9, 'sampan', { label: '装盐的驳船' }).船('yan-c2', 41, 38.4, 6, 1.9, 'sampan', { label: '装盐的驳船' }).船('shan-3', 20, 47.6, 6, 1.9, 'sampan').船('yu', 40.4, 44.2, 6, 2, 'fishing', { sails: 'set' });
for (const [x, z0, z1] of 浮桥) for (let z = z0 + 1, i = 1; z < z1; z += 2, i++) for (const [边, 船x] of [['w', x - 1.65], ['e', x + 4.45]]) if (船x > 1 && [-1.3, 0, 1.3].every((d) => 城.地面[z][Math.floor(船x + d)] === '~')) 城.船(`fu-${x}${边}${i}`, 船x, z, 2.8, 1.3, 'sampan', { label: '浮桥的船' });

// ---------------- 摆设：占了的格子不许再放，撞上就报出来 ----------------
城.摆多('wall', [[0, 6], [1, 6], [7, 6], [8, 6], [9, 6], [10, 6], [11, 6]]).摆多('tower', [[2, 6], [6, 6], [12, 6]]).摆多('gate', [[3, 6], [4, 6], [5, 6]]);
const 格 = (x, z) => `${x},${z}`, 占 = new Set([...城.stairs, ...城.props.filter((p) => p.type !== 'boat')].map((s) => 格(s.x, s.z)));
for (const b of 城.buildings) {
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) 占.add(格(x, z));
  const 门 = b.x + Math.floor((b.w - 1) / 2); if (b.door === 'north') { for (let k = 0; k < 5; k++) 占.add(格(门 + k, b.z - 1)); continue; }
  const 空 = b.kind === 'house' || b.kind === 'landmark' ? 2 : 4; for (let i = 0; i < 空; i++) for (const j of i < 2 ? [-1, 0, 1] : [0]) 占.add(格(门 + j, b.z + b.d + i));
}
for (const s of 城.stairs) for (const d of [-1, 1]) if (!s.rise.endsWith('x')) 占.add(格(s.x, s.z + d));
for (const [x, z0, z1] of 浮桥) for (let z = z0 - 2; z < z1 + 1; z++) for (let i = 0; i < 3; i++) 占.add(格(x + i, z)); // 浮桥和两头不许放东西
const 摆 = (type, 们, o = {}, 长 = 1) => { for (const [x, z, 外 = {}] of 们) { const 格们 = Array.from({ length: 长 }, (_, i) => [x + i, z]); if (格们.some(([a, b]) => 占.has(格(a, b)) || (城.地面[b]?.[a] ?? '~') === '~')) { console.warn(`没摆：${type} ${x},${z}`); continue; } for (const [a, b] of 格们) 占.add(格(a, b)); 城.摆(type, x, z, { ...o, ...外 }); } };
for (const [i, [x, z]] of 盐堆.entries()) { 城.摆('salt-heap', x, z, { id: `yan-dui-${i + 1}`, label: '盐堆' }); for (let a = 0; a < 9; a++) 占.add(格(x + (a % 3), z + Math.floor(a / 3))); }
const 摊 = (们, 前缀) => { const 好 = 们.filter(([x, z]) => { const 行 = !占.has(格(x, z)) && !占.has(格(x + 1, z)); if (!行) console.warn(`没摆：摊子 ${x},${z}`); return 行; }); for (const [x, z] of 好) 占.add(格(x, z)).add(格(x + 1, z)); 城.摊们(好, 前缀); };
摊([[6, 24, 'red'], [6, 27, 'blue'], [15, 24, 'green'], [15, 27, 'red'], [9, 27, 'green']], 'gong'); // 宫前街摊子最多
摊([[22, 24, 'red'], [31, 24, 'blue'], [36, 24, 'red'], [41, 21, 'green'], [31, 9, 'blue']], 'jie'); 摊([[8, 31, 'green'], [23, 31, 'blue'], [35, 32, 'red']], 'an');
// 树：0–5 号是这个样式自己的，多半是南方树，北方城只用柏；13 樱当杏花，15 柳、16 白杨、17 阔叶（当槐树）
const 柏 = 3, 杏 = 13, 柳 = 15, 杨 = 16, 槐 = 17;
摆('tree', [[22, 3], [7, 13], [7, 17], [22, 0], [33, 12], [39, 12]], { variant: 柏 });
摆('tree', [[14, 4], [49, 43]], { variant: 杏 });
摆('tree', [[0, 49], [2, 48], [54, 35]], { variant: 柳 });
摆('tree', [[41, 1], [41, 4], [0, 4], [54, 49], [46, 49], [1, 47]], { variant: 杨 });
// 天后宫、客栈和店铺的后院、城墙根：这些地方本来就被屋顶挡着，堆上矮东西，人就不会走进去看不见自己。别种树，树又会挡住更北的一片
const 排 = (z, a, b) => Array.from({ length: b - a + 1 }, (_, i) => [a + i, z]), 错 = (们, k) => 们.filter((_, i) => i % 3 === k);
for (const 院 of [[...排(11, 8, 15), ...排(10, 8, 15), ...排(9, 8, 15)], 排(15, 1, 5), [...排(15, 18, 23), ...排(14, 18, 23)], 排(15, 32, 40), [[7, 5], [11, 5], [0, 5]], 排(25, 1, 5), 排(25, 18, 22), 排(25, 31, 34), 排(25, 37, 41)]) {
  摆('jars', 错(院, 0)); 摆('cargo-pile', 错(院, 1)); 摆('barrel', 错(院, 2));
}
摆('tree', [[12, 4], [0, 12], [0, 19]], { variant: 槐 });
摆('lantern', [[2, 8], [7, 8], [20, 10], [34, 10], [24, 14], [30, 14], [24, 23], [30, 21], [8, 21], [15, 21], [6, 30], [17, 30], [42, 23], [24, 30], [30, 30], [43, 25], [42, 32], [8, 33], [14, 33], [36, 34], [26, 41], [47, 10], [48, 19], [54, 19], [54, 25], [49, 38]]);
摆('balustrade', [[7, 20], [16, 20]]);
摆('bollard', [[10, 35], [13, 35], [16, 35], [19, 35], [22, 35], [31, 35], [34, 35], [37, 35], [47, 29]]);
摆('cargo-pile', [[9, 34], [12, 34], [15, 34], [18, 34], [21, 34], [33, 34], [38, 34], [40, 33], [44, 28], [44, 11], [44, 16], [47, 19], [53, 17], [55, 13], [47, 26]]);
摆('crate', [[18, 33], [19, 33], [39, 33]], { stack: 2 }); 摆('crate', [[10, 33], [34, 33], [45, 28], [30, 34]]);
摆('barrel', [[35, 30], [35, 29], [35, 28], [7, 33], [5, 33]]); 摆('jars', [[6, 29], [17, 18], [22, 5], [8, 45]]);
摆('spice-baskets', [[31, 20], [35, 20], [30, 24], [44, 20], [14, 24]]); 摆('handcart', [[45, 19], [51, 17, { rot: 90 }], [24, 25], [38, 7], [13, 31, { rot: 90 }]]);
摆('well', [[22, 9], [6, 11], [50, 45]]); 摆('rope-anchor', [[31, 33], [54, 26], [24, 34]]);
摆('net-rack', [[4, 49], [46, 43]], {}, 2); 摆('fish-rack', [[7, 47]], {}, 2); 摆('beached-canoe', [[4, 42], [53, 34]], {}, 3);
城.拉('qi-1', 'bunting', [7, 29], [15, 29], 3.4).拉('qi-2', 'bunting', [31, 25], [37, 25], 3.2).拉('qi-3', 'bunting', [21, 7], [21, 11], 3.2).拉('yi-1', 'laundry-line', [14, 6], [19, 6], 2.3).拉('yi-2', 'laundry-line', [50, 47], [54, 47], 2.3);

// ---------------- 人 ----------------
城.泊(27, 41).生(27.5, 33.5);
城.信('xin-suzhou', '苏州来的绸客', 22, 32, 'min-gentry', { palette: 'plum' }).信('xin-lushun', '旅顺来的船家', 33, 32, 'min-sailor', { palette: 'teal' });
城.块('matou', '三岔河口码头', ['quay', 'work'], [[7, 31, 35, 4]]).块('gongqian', '宫前街', ['street', 'market', 'religious'], [[6, 22, 12, 8]]).块('jie', '钞关前的大街', ['street', 'market'], [[18, 22, 24, 4]])
  .块('gulouqian', '鼓楼前', ['plaza'], [[20, 8, 15, 4]]).块('yantuo', '盐坨', ['work'], [[43, 9, 6, 2], [43, 18, 12, 2], [51, 14, 4, 4]]).块('yanbu', '盐码头', ['quay', 'work'], [[43, 24, 12, 3]])
  .块('chengmen', '城门口', ['gate', 'street'], [[1, 7, 11, 4]]).块('hedong', '河东的菜地', ['garden', 'residential'], [[47, 43, 8, 6]]).块('fuqiao', '浮桥', ['street'], [[50, 27, 3, 8]]);
城.点('chan', 'work', '铲盐', 48, 10).点('chan-2', 'work', '往袋里装盐', 50, 18).点('chan-3', 'work', '拢盐堆', 52, 16).点('xi', 'work', '盖芦席', 45, 10).点('jishu', 'work', '记盐引的数', 46, 25)
  .点('shou', 'guard', '守城门', 5, 8).点('shou-2', 'guard', '钞关站岗', 22, 30).点('bai', 'pray', '拜娘娘', 12, 24, { facing: 'up' }).点('kan', 'look-out', '看河上的船', 28, 39).点('ting', 'look-out', '听钟', 27, 9, { facing: 'up' })
  .点('shui', 'fetch-water', '打水', 23, 9).点('chu', 'work', '锄菜', 51, 44).点('liang', 'work', '量漕粮', 16, 33);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 巡 = (zone) => [{ when: '*', do: 'patrol', zone }], 搬 = (from, to, item, zone) => [{ when: 'day', do: 'carry', from, to, item }, 逛(zone)];
// 挑夫和小贩的原型都戴斗笠、像南方人，所以这里扛活、摆摊的都用剃头梳辫子的城里人和缠头巾的船工
城.群('yan-1', 'min-townsman', 'yantuo', 数(2, 3, 1, 0), 干('yantuo')).群('yan-2', 'min-sailor', 'yantuo', 数(1, 3, 1, 0), 搬('zone:yantuo', 'zone:yanbu', 'sack', 'yantuo')).群('yan-3', 'min-townsman', 'yanbu', 数(0, 1, 0, 0), 干('yanbu'))
  .群('cao-1', 'min-sailor', 'matou', 数(2, 3, 3, 1)).群('cao-2', 'min-townsman', 'matou', 数(1, 3, 1, 0), 搬('zone:matou', 'door:liangdian', 'sack', 'matou')).群('cao-3', 'min-sailor', 'matou', 数(1, 1, 0, 0), 干('matou'))
  .群('fan-1', 'min-townsman', 'gongqian', 数(1, 3, 2, 0), 干('gongqian')).群('fan-2', 'min-woman', 'gongqian', 数(0, 2, 1, 0), 干('gongqian')).群('fan-3', 'min-townsman', 'jie', 数(1, 3, 1, 0), 干('jie'))
  .群('xiang', 'min-woman', 'gongqian', 数(1, 2, 2, 0)).群('hai', 'min-child', 'gongqian', 数(0, 2, 1, 0)).群('shang', 'min-gentry', 'jie', 数(0, 2, 2, 0), 聊('jie')).群('min-1', 'min-townsman', 'jie', 数(1, 1, 2, 1)).群('niang', 'min-woman', 'gulouqian', 数(0, 1, 1, 0))
  .群('min-2', 'min-gentry', 'gulouqian', 数(1, 1, 1, 0)).群('hai-2', 'min-child', 'gulouqian', 数(0, 1, 0, 0)).群('bing', 'min-runner', 'chengmen', 数(1, 1, 1, 1), 巡('chengmen')).群('chai', 'min-runner', 'matou', 数(0, 1, 1, 0), 巡('matou'))
  .群('nong', 'min-townsman', 'hedong', 数(1, 1, 0, 0), 干('hedong')).群('qiao', 'min-townsman', 'fuqiao', 数(0, 1, 1, 0)).群('geng', 'min-watchman', 'jie', 数(0, 0, 1, 2), 巡('jie'))
  .群('luo', 'mule', 'chengmen', 数(1, 1, 1, 0)).群('luo-2', 'mule', 'yanbu', 数(0, 1, 0, 0)).群('gou', 'dog', 'jie', 数(1, 1, 1, 1)).群('gou-2', 'dog', 'hedong', 数(1, 1, 1, 1)).群('ou', 'gull', 'matou', 数(1, 1, 0, 0));

const 几 = (t) => 城.props.filter((p) => p.type === t).length, 人数 = (时) => 城.population.reduce((a, g) => a + g.count[时], 0);
console.log(`面积 ${宽 * 深}，楼 ${城.buildings.length}（16 栋真房子，盖席的盐堆 ${城.buildings.length - 本地}），摆设 ${城.props.length}（230 上下，盐堆七件），灯笼 ${几('lantern')}（22–26），人 黎明${人数('dawn')} 白天${人数('day')}（38–42） 黄昏${人数('dusk')} 夜里${人数('night')}`);
城.写();
