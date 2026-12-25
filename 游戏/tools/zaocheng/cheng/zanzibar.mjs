// 桑给巴尔（1700 年前后）：还没有丁香的岛，沙滩上的渔村。运行：node tools/zaocheng/cheng/zanzibar.mjs
// 斯瓦希里势力的近港，样样都比蒙巴萨少：楼 13–15，摆设 115–130，灯 17–19，白天的人 24–28（动物也算在内），文件末尾自己先数一遍。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 44, 深 = 40;
const 城 = 开城({
  id: 'zanzibar', 名: '桑给巴尔', 样式: 'swahili', 宽, 深, 底: 4, 地: 'g', 边: { south: 'water' },
  说明:
    '1700 年前后的桑给巴尔，还是个渔村（合成布局，凭一般知识）。图的南 = 真实的西，图的左 = 真实的北。正中一条沙路从海滩通到女王的宅子，宅子左边是小清真寺。右边是盖到一半的方堡：阿曼人拆了葡萄牙人的小教堂，拿石头砌墙，只剩教堂的门脸还立着。为了好玩挪过、缩过的：真的宅子、教堂和堡都贴着海边，这里把宅子退到村子北头，好让它和清真寺并排；堡小了一半多；先起好一座圆炮塔、哪一面墙先砌、教堂的门脸立到什么时候，都是示意。稻田真的在岛中间，离海边要走半天，这里挪到村后。铺子也比真的渔村多。清真寺、缝船棚、铺子都不是哪一座真的房子。海里那一片沙洲是退潮的样子，真的要退出去一里多。芒果树用阔叶树代替；红树杆子岸上用一排排挨着的木料、水里用小木排代替；真的沙子比图上白得多。',
});

// ---------------- 楼 ----------------
const 平 = { roof: 'flat', roofTile: 'plastered', features: [], wall: 'whitewash' };
const 茅 = (wall, roof, variant, o = {}) => ({ wall, roof, features: [], floorHeight: 2.4, variant, ...o }); // 再矮门框就从茅顶里戳出来
const 楼们 = [
  // 最北一排
  ['peng-1', null, 'house', 12, 0, 4, 3, 1, 茅('adobe', 'hip', 1)],
  ['qingzhensi', '清真寺', 'temple', 17, 0, 6, 5, 1, { ...平, floorHeight: 2.8, variant: 0 }],
  ['nvwang', '女王的宅子', 'palace', 25, 0, 7, 5, 1, { ...平, floorHeight: 3.6, variant: 2 }],
  ['yezi', '椰子棚', 'tavern', 35, 0, 4, 3, 1, 茅('stone', 'gable', 4)],
  ['peng-3', null, 'house', 40, 5, 3, 3, 1, 茅('timber', 'gable', 9)],
  // 街
  ['kadian', '咖啡靛蓝铺', 'shop', 2, 12, 5, 3, 1, 茅('plaster', 'gable', 1)],
  ['daotang', '稻米甘蔗摊', 'shop', 8, 10, 4, 3, 1, 茅('adobe', 'hip', 6)],
  ['shuzhi', '树脂铺', 'shop', 15, 11, 6, 4, 1, 茅('stone', 'gable', 8)],
  ['xiangya', '象牙金砂铺', 'shop', 34, 10, 5, 3, 1, 茅('whitewash', 'hip', 5)],
  // 沙滩边
  ['chuanpeng', '缝船棚', 'shipyard', 1, 21, 6, 3, 1, 茅('adobe', 'gable', 6, { floorHeight: 2 })],
  ['ganbu', '杆子布匹铺', 'shop', 9, 19, 5, 3, 1, 茅('adobe', 'gable', 3)],
  ['kezhan', '椰影客舍', 'inn', 16, 20, 6, 3, 1, 茅('stone', 'hip', 7)],
  // 方堡：先起好的一座圆炮塔；拆剩的小教堂只有一面带门的墙
  ['paota', null, 'landmark', 40, 17, 3, 3, 4, { style: 'arabian', wall: 'whitewash', roof: 'flat', roofTile: 'plastered', features: ['crenellated'], floorHeight: 1.5, door: 'north', variant: 1 }],
  ['jiaotang', null, 'temple', 33, 21, 4, 1, 1, { style: 'iberian', wall: 'whitewash', roof: 'flat', roofTile: 'plastered', features: [], floorHeight: 3.4, litWindows: false, variant: 1 }],
];
for (const [id, 名, kind, x, z, w, d, f, o] of 楼们) 城.楼(id, 名, kind, x, z, w, d, f, o);

// ---------------- 高低：村子低低的，往海边慢慢降；一级一级走得下去 ----------------
const 弯 = (x, k) => Math.round(Math.sin(x * 0.33 + k * 2.1) + 0.5 * Math.sin(x * 0.71 + k));
const 楼北 = (x, 从, 到) => 城.buildings.find((b) => x >= b.x && x < b.x + b.w && b.z >= 从 && b.z <= 到)?.z;
const 村级 = (x, z) => {
  const 里 = z < (楼北(x, 9, 12) ?? 10 + (x < 24 ? 弯(x, 1) : 0)) ? 5 : z < (楼北(x, 19, 21) ?? 19) ? 4 : Math.max(1, 3 - Math.max(0, z - (23 + Math.max(0, 弯(x, 3)))));
  return Math.min(里, 3 + x, 3 + 宽 - 1 - x); // 东西两头一样高，图外才不会接出一道道坎
};
// 退潮的滩：z 27 起，每行 44 格，s 沙洲，~ 水。水道只留一格宽，颜色才浅
const 滩图 = [
  'ssssssssssssssssssssssssssssssssssssssssssss',
  '~~~~ssss~~~~~~~sss~~~~~~ssssssss~~~~~~sss~~~',
  '~ssssssssss~~sssssssss~~ssssss~~sssssssssss~',
  '~~sss~sssss~sssss~~ss~~~ssssss~~~~sss~~~ss~~',
  '~ssss~~~~ss~~sss~~sssss~~ssss~~sssssss~sss~~',
  '~ssssss~~ssssssss~~sssss~~~sss~~sssss~~ssss~',
  '~~sssss~sssssss~~sss~sss~~~sss~~~ssss~~~sss~',
  '~sssss~~~~~~ssss~~sssss~~~~sss~~~~~~~~~~~~~~',
  '~~sss~~~~~~~~~~~~~~~~~~~~~~sss~~~~~~~~~~~~~~',
];
for (let z = 0; z < 深; z++) for (let x = 0; x < 宽; x++) {
  if (z >= 27) { const 字 = 滩图[z - 27]?.[x] ?? '~'; 城.铺(x, z, 1, 1, 字); if (字 !== '~') 城.抬(x, z, 1, 1, 1); continue; }
  城.铺(x, z, 1, 1, z >= 23 + 弯(x, 5) ? 's' : 'g').抬(x, z, 1, 1, 村级(x, z));
}
// 稻田：村后洼下去一块，田里一行水一行秧
for (let z = 0; z < 12; z++) for (let x = 0; x < 12; x++) 城.抬(x, z, 1, 1, Math.min(城.高度[z][x], 2 + Math.max(0, x - 9, z - (x < 7 ? 9 : 7), 1 - x)));
for (const [x, z, w] of [[1, 1, 4], [6, 1, 4], [1, 5, 4]]) 城.铺(x, z, w, 1, '~').铺(x, z + 1, w, 1, 'g').抬(x, z + 1, w, 1, 1).铺(x, z + 2, w, 1, '~');
城.铺(2, 9, 4, 2, '~');
城.铺(6, 5, 3, 3, 'e').抬(6, 5, 3, 3, 1); // 放干了水，等着插秧
// 路：正中一条沙路从海滩通到女王的院门，两条土街
const 料 = (x, z, w, d, 字) => { for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) if (城.地面[j][i] !== '~') 城.地面[j][i] = 字; };
for (let x = 1; x < 41; x++) { const a = 弯(x, 7) > 0 ? 1 : 0, b = 弯(x, 8) > 0 ? 1 : 0; 料(x, 14 + (x > 14 && x < 21 ? 1 : 0), 1, 4 + a, 'e'); if (x > 11 && x < 34) 料(x, 6 - a, 1, 3 + b, 'e'); }
料(12, 3, 4, 3, 'e'); for (let z = 9; z < 27; z++) { const a = 弯(z, 2) > 0 ? 1 : 0, b = 弯(z, 4) > 0 ? 1 : 0; 料(25 + a, z, 6 - a - b, 1, 's'); } 料(31, 12, 1, 5, 's'); 料(24, 5, 9, 4, 's'); 料(17, 5, 6, 2, 'f'); 料(22, 9, 2, 6, 'e'); 料(6, 13, 2, 8, 'e'); 料(35, 3, 4, 7, 'e'); 料(8, 13, 4, 1, 'e'); 料(34, 13, 5, 1, 'e'); 料(8, 22, 7, 2, 's'); 料(14, 18, 2, 6, 'e');
料(31, 19, 10, 7, 'e');
for (let z = 19; z < 23; z++) 料(23, z, 3, 1, z % 2 ? 'e' : 'g'); // 客舍边上一小块菜地
// 半截堡墙：靠炮塔的先砌好、刷白，往西一层层矮下去，西墙才露出地基
[5, 6, 7, 7, 8, 9, 10].forEach((级, i) => 城.铺(31 + i, 18, 1, 1, 'f').抬(31 + i, 18, 1, 1, 级));
for (const [z, 级] of [[19, 5], [20, 5], [23, 4], [24, 4]]) 城.铺(30, z, 1, 1, 'f').抬(30, z, 1, 1, 级);
for (const [x, z, 级] of [[32, 24, 4], [33, 24, 5], [34, 24, 4]]) 城.铺(x, z, 1, 1, 'f').抬(x, z, 1, 1, 级); // 码好的石料
城.铺(0, 0, 宽, 1, 'g'); // 北边一行是草，图外才接得上
for (const b of 城.buildings) 城.抬(b.x, b.z, b.w, b.d, 城.高度[b.z + b.d]?.[b.x + Math.floor((b.w - 1) / 2)]); // 楼底下铺平
城.抬(40, 17, 3, 3, 4);

// ---------------- 摆设：占了的格子不许再放，撞上就报出来 ----------------
const 格 = (x, z) => `${x},${z}`, 占 = new Set();
const 留 = (们) => { for (const [x, z] of 们) 占.add(格(x, z)); };
for (const b of 城.buildings) {
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) 占.add(格(x, z));
  const 门 = b.x + Math.floor((b.w - 1) / 2), 空 = b.name ? 4 : 2; for (let i = 0; i < 空; i++) for (const j of i < 2 ? [-1, 0, 1] : [0]) 占.add(格(门 + j, b.door === 'north' ? b.z - 1 - i : b.z + b.d + i));
}
留([[25, 28], [25, 29], [30, 16], [30, 17], [28, 28], [28, 29], [28, 30], [28, 34], [28, 35]]); // 带信人和他们身前，出生点，上船点
const 大 = { 'beached-canoe': [3, 1], 'net-rack': [2, 1], 'fish-rack': [2, 1], 'salt-heap': [3, 3] };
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

// 方堡：砌好的几段墙，和垒高了还没收口的
摆('wall', [[39, 18], [38, 18], [41, 20], [41, 21], [41, 22]]);
[8, 7, 5].forEach((级, i) => { 城.抬(41, 23 + i, 1, 1, 级); 摆('balustrade', [[41, 23 + i]]); });
城.抬(37, 21, 1, 1, 6).抬(32, 21, 1, 1, 4); 摆('balustrade', [[37, 21], [32, 21]]); // 教堂旁边断掉的墙
摆('salt-heap', [[38, 21]], { label: '烧墙灰的珊瑚' });
摆('beached-canoe', [[36, 24], [36, 25]], { label: '搭架子的木料' }); 摆('net-rack', [[37, 19]], { label: '砌墙的木架' });
摆('barrel', [[37, 23]]);
// 女王的院子：一圈矮墙，院门朝南
摆('balustrade', [[24, 5], [24, 6], [24, 7], [24, 8], [25, 8], [26, 8], [30, 8], [31, 8], [32, 8], [32, 7], [32, 6], [32, 5]]);
摆('jars', [[25, 5], [31, 5]]);

// 树：0 阔叶（当芒果），1 椰子，2 橘子，8 红树，11 芭蕉
摆('tree', [[31, 7], [26, 7]], { variant: 2 });
摆('tree', [[24, 11], [0, 12]], { variant: 0 });
摆('tree', [[1, 0], [9, 0], [16, 0], [23, 0], [24, 2], [32, 0], [33, 2], [39, 0], [41, 1], [43, 3], [39, 4], [0, 0], [0, 16]], { variant: 1 });
摆('tree', [[42, 11], [40, 11], [41, 13], [42, 14], [40, 14], [43, 15]], { variant: 1 }); // 炮塔后面的椰子林，挤一点
摆('tree', [[7, 11], [6, 11], [13, 11], [33, 5], [25, 21], [2, 20], [4, 20], [16, 10], [19, 10], [10, 18], [12, 18], [20, 19], [36, 9]], { variant: 11 }); // 芭蕉种在屋后，本来就看不见人的地方
摆('tree', [[0, 27], [43, 27]], { variant: 8 });

// 灯：两条街、沙路、海滩、沙洲边上都有
摆('lantern', [[10, 8], [15, 6], [23, 9], [33, 8], [39, 11], [1, 16], [7, 15], [13, 17], [22, 17], [31, 14], [38, 16], [8, 24], [15, 25], [23, 24], [31, 22], [31, 27], [41, 27], [27, 32], [14, 31]]);
// 摊子
摊([[24, 14], [22, 15], [11, 15], [31, 12]], 'jie');

// 红树杆子：岸上几垛，水边泡着几捆
摆('beached-canoe', [[13, 24], [13, 26], [7, 20, { rot: 90 }], [8, 20, { rot: 90 }]], { label: '红树杆子' });
// 补网、晒章鱼、缝船
摆('beached-canoe', [[4, 27], [20, 34], [40, 33]]); 摆('net-rack', [[5, 26], [20, 27], [33, 27]]); 摆('fish-rack', [[9, 26], [21, 26], [37, 27]]);
摆('cargo-pile', [[14, 17], [24, 25], [33, 16], [20, 17]]); 摆('crate', [[22, 24], [7, 18]]); 摆('barrel', [[15, 18]]);
摆('jars', [[12, 13], [21, 15], [33, 14], [38, 4], [4, 32], [14, 32]]); 摆('spice-baskets', [[14, 15], [21, 12], [39, 13]]);
摆('well', [[33, 10]]); 摆('rope-anchor', [[24, 27]]);
城.拉('yi-2', 'laundry-line', [12, 5], [14, 5], 2.2);

// ---------------- 船 ----------------
城.船('mtepe', 37.8, 36.4, 12, 3.2, 'mtepe', { label: '缝合帆船' });
城.船('dugout-1', 11.4, 28.5, 5, 0.9, 'dugout').船('dugout-2', 18.4, 36.8, 5.5, 0.9, 'dugout', { sails: 'set' });
城.船('gan-1', 21, 28.5, 4.6, 1.1, 'raft', { label: '泡着的红树杆子' }).船('gan-2', 9, 35.4, 5, 1.6, 'raft', { label: '浮着的红树杆子' }).船('gan-3', 35, 28.5, 4.4, 1.1, 'raft', { label: '泡着的红树杆子' });

// ---------------- 人 ----------------
const 出生 = { x: 28.5, z: 28.5 }; // 比上船点靠北 5 格以上，出海的牌子才不会盖在主角身上
城.泊(28, 35).生(出生.x, 出生.z);
城.信('xin-mombasa', '蒙巴萨来的船夫', 25, 28, 'sw-sailor', { palette: 'olive' }).信('xin-mocha', '摩卡来的咖啡商', 30, 16, 'ar-merchant', { palette: 'plum' });
城.块('tan', '退潮的沙洲', ['work'], [[2, 29, 8, 1], [10, 32, 6, 2], [19, 31, 3, 2]])
  .块('haitan', '沙滩', ['quay', 'work'], [[1, 25, 22, 3]])
  .块('shazui', '上船的沙嘴', ['quay'], [[24, 27, 6, 3]])
  .块('jie', '街', ['street', 'market'], [[2, 15, 29, 2]])
  .块('siqian', '清真寺前', ['plaza', 'religious'], [[17, 6, 6, 3]])
  .块('yuanzi', '女王的院子', ['residential'], [[25, 6, 7, 2]])
  .块('yuanwai', '院门外的沙路', ['street', 'plaza'], [[25, 9, 6, 5]])
  .块('baotai', '盖到一半的堡', ['work'], [[31, 22, 7, 4]]).块('baokou', '堡的口子', ['military', 'gate'], [[30, 21, 1, 2]])
  .块('daotian', '稻田', ['garden', 'work'], [[1, 4, 10, 1], [6, 5, 3, 3]])
  .块('yelin', '椰子林', ['residential'], [[35, 4, 4, 5]]);
城.点('jian-1', 'work', '捡贝壳', 6, 29).点('jian-2', 'work', '捡章鱼', 12, 32).点('jian-3', 'work', '捡贝壳', 20, 31)
  .点('feng-1', 'work', '缝船板', 5, 25).点('feng-2', 'work', '搓椰棕绳', 1, 25).点('bu', 'work', '补网', 7, 26).点('kun', 'work', '捆杆子', 16, 26)
  .点('qi-1', 'work', '砌墙', 34, 23).点('qi-2', 'work', '凿石头', 35, 24).点('qi-3', 'work', '和墙灰', 36, 23).点('shou', 'guard', '看工地', 30, 22)
  .点('cha', 'work', '插秧', 7, 6).点('shui', 'fetch-water', '打水', 33, 11);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 卖 = (zone) => [{ when: '*', do: 'work', zone }], 巡 = (zone) => [{ when: '*', do: 'patrol', zone }], 搬 = (from, to, item, zone) => [{ when: 'day', do: 'carry', from, to, item }, 逛(zone)];
城.群('jian', 'sw-woman', 'tan', 数(0, 3, 1, 0), 干('tan')).群('feng', 'sw-sailor', 'haitan', 数(1, 3, 1, 0), 干('haitan')).群('tiaofu', 'sw-porter', 'haitan', 数(1, 1, 1, 0), 搬('door:shuzhi', 'zone:shazui', 'sack', 'haitan'))
  .群('qi', 'sw-porter', 'baotai', 数(0, 2, 0, 0), 干('baotai')).群('bing', 'ar-guard', 'baokou', 数(1, 1, 1, 1), [{ when: '*', do: 'work', at: 'spot:shou' }])
  .群('fan', 'sw-vendor', 'jie', 数(1, 2, 2, 0), 卖('jie')).群('min', 'sw-townsman', 'siqian', 数(1, 2, 3, 0), 聊('siqian')).群('fu', 'sw-woman', 'yuanwai', 数(1, 1, 2, 0)).群('hai', 'sw-child', 'yuanwai', 数(0, 1, 2, 0))
  .群('nong', 'sw-woman', 'daotian', 数(1, 1, 0, 0), 干('daotian')).群('shang', 'ar-merchant', 'jie', 数(0, 1, 1, 0)).群('hai-2', 'sw-child', 'yelin', 数(0, 1, 0, 0)).群('gengfu', 'sw-townsman', 'jie', 数(0, 0, 0, 1), 巡('jie'))
  .群('gezi', 'pigeon', 'yuanzi', 数(3, 4, 2, 0)).群('gezi-2', 'pigeon', 'siqian', 数(0, 3, 0, 0)).群('shuishou', 'sw-sailor', 'shazui', 数(0, 0, 2, 1)).群('gou', 'dog', 'haitan', 数(1, 1, 1, 1)).群('ou', 'gull', 'shazui', 数(1, 1, 1, 0));

// ---------------- 自己先数一遍 ----------------
const 人数 = (时) => 城.population.reduce((和, 群) => 和 + 群.count[时], 0), 几 = (t) => 城.props.filter((p) => p.type === t).length;
console.log(`楼 ${城.buildings.length}，摆设 ${城.props.length}，灯 ${几('lantern')}，树 ${几('tree')}，人 黎明${人数('dawn')} 白天${人数('day')} 黄昏${人数('dusk')} 夜里${人数('night')}`);
for (const [样, 有, 少, 多] of [['楼', 城.buildings.length, 13, 15], ['摆设', 城.props.length, 115, 130], ['灯', 几('lantern'), 17, 19], ['白天的人', 人数('day'), 24, 28]]) if (有 < 少 || 有 > 多) console.warn(`${样} ${有} 不在 ${少}–${多} 里`);
const 泊 = 城.spots.find((s) => s.kind === 'berth'), 近 = (甲, 乙) => Math.hypot(甲.x - 乙.x, 甲.z - 乙.z), [甲, 乙] = 城.npcs;
if (泊.z - 出生.z < 5) console.warn('出生点要比上船点靠北至少 5 格');
if (近(甲, 乙) < 3 || 甲.palette === 乙.palette) console.warn('两个带信人站得太近，或者穿一个颜色');
城.写();
