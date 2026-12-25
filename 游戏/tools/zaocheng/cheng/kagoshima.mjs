// 鹿儿岛（1700 年前后）：萨摩人和琉球人碰头的海湾。运行：node tools/zaocheng/cheng/kagoshima.mjs
// 日本势力的外圈港，每一样都要比博多小（tests/shili.test.ts 会量），所以脚本末尾自己先数一遍，出了格就报错。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 54, 深 = 50;
const 岸 = 4, 街 = 6, 馆 = 8, 上街 = 9, 院 = 11, 台 = 17; // 一层层地面各是第几级（一级 0.25 格）：码头、主街、琉球馆、城前的路、神社和武士小院、石垣台
const 城 = 开城({
  id: 'kagoshima', 名: '鹿儿岛', 样式: 'japanese', 宽, 深, 底: 街, 地: 'e', 边: { south: 'water' },
  说明:
    '1700 年前后（元禄年间）的鹿儿岛（合成布局，凭一般知识）。图的南 = 真实的东南，也就是锦江湾；对岸冒烟的樱岛在图外。鹤丸城没有天守，只有石垣、护城河、御楼门和藩主的屋形，背后就是城山，这些都是真的；为了好玩挪过、缩过的：御楼门真的在正面当中，门后右转才进本丸，这里把门挪到左边，屋形放到右边，好让两样都看得见，上台的石阶也改在门旁边；真的护城河和石垣长得多。琉球馆真的离城更近、离海稍远，房子多半和城里的町家差不多，这里为了一眼认得出，借了那霸的红瓦白缝。祇园社离码头没有这么远。烟叶真的长在国分，坐船过来，这里晾在街当中的空地上；萝卜地真的在城外和樱岛上。前之浜的石岸比那时候的整齐，栈桥是示意。甲突川的石桥、仙岩园的反射炉都是十九世纪的，不画。',
});
const 楼 = 城.楼;

// ---------------- 地：从海边一层层往上，直到城山 ----------------
// 城山的两翼：每往北一格升一级，走得上去；图外接着长密林
城.铺(0, 0, 宽, 12, 'g'); for (let z = 0; z < 12; z++) 城.抬(0, z, 宽, 1, 上街 + 12 - z);
城.抬(0, 12, 宽, 5, 上街);
// 鹤丸城：石垣台，三面护城河。河要四格宽，窄了从南边看过去水全被近岸挡住
城.铺(13, 5, 32, 7, '~');
城.铺(15, 0, 28, 8, 'g').抬(15, 0, 28, 8, 台).铺(15, 7, 28, 1, 'Q').抬(15, 7, 28, 1, 台);
城.铺(18, 4, 10, 5, 'Q').抬(18, 4, 10, 5, 上街).铺(16, 3, 12, 1, 'e').抬(16, 3, 12, 1, 台).铺(25, 4, 17, 1, 's').抬(25, 4, 17, 1, 台); // 门楼脚下和过了桥的一条石地
for (const [z, 级, 升] of [[7, 上街, 0.75], [6, 上街 + 3, 0.75], [5, 上街 + 6, 0.5]]) for (let x = 25; x < 28; x++) { 城.抬(x, z, 1, 1, 级); 城.阶(x, z, { height: 升 }); }
城.铺(28, 4, 12, 3, 's').铺(32, 4, 3, 3, 'f'); // 屋形前的白砂
城.铺(19, 9, 5, 3, 'Q').抬(19, 9, 5, 3, 上街).铺(20, 9, 3, 3, 'f'); // 石桥
// 祇园社的台地
城.铺(3, 2, 7, 10, 'g').抬(3, 2, 7, 10, 院).铺(5, 6, 3, 6, 'f').抬(5, 11, 3, 1, 上街); for (const x of [5, 6, 7]) 城.阶(x, 11, { height: 0.5 });
// 武士小院的台地
城.铺(46, 4, 7, 8, 'e').抬(46, 4, 7, 8, 院).铺(48, 11, 3, 1, 'f').抬(48, 11, 3, 1, 上街); for (const x of [48, 49, 50]) 城.阶(x, 11, { height: 0.5 });
// 城前的路两头收在草地里
城.铺(0, 12, 4, 5, 'g').铺(51, 12, 3, 5, 'g').铺(8, 14, 5, 3, 'g').铺(43, 15, 5, 2, 'g');
城.铺(18, 12, 9, 4, 'f'); // 桥头
// 两条上坡的石阶：正对桥头的大路，旅笼旁边的小巷
城.铺(20, 16, 3, 20, 'f');
for (const [x0, w] of [[20, 3], [39, 3]]) { 城.铺(x0, 17, w, 2, 'f').抬(x0, 17, w, 1, 街 + 2); for (let x = x0; x < x0 + w; x++) 城.阶(x, 18, { height: 0.5 }).阶(x, 17, { height: 0.25 }); }
// 琉球馆的院子：垫高两级，四边是矮石墙
城.铺(0, 17, 1, 11, 'g').铺(1, 17, 12, 11, 'e').抬(1, 17, 12, 11, 馆).铺(7, 22, 3, 6, 'f').抬(7, 27, 3, 1, 街); for (const x of [7, 8, 9]) 城.阶(x, 27, { height: 0.5 });
// 东头的萝卜地：一垄土一垄叶子
城.铺(48, 17, 6, 13, 'g').铺(48, 21, 5, 3, 'e'); for (const z of [24, 26, 28]) 城.铺(48, z, 5, 1, 'e').抬(48, z, 5, 1, 街 + 1);
// 码头一排和码头
城.抬(13, 27, 35, 4, 岸).铺(13, 31, 35, 5, 'Q').抬(13, 31, 35, 5, 岸);
for (const [x0, w] of [[20, 3], [30, 3], [42, 3]]) { 城.铺(x0, 27, w, 4, 'f').抬(x0, 27, w, 4, 岸); for (let x = x0; x < x0 + w; x++) 城.阶(x, 27, { height: 0.5 }); }
// 两头的海滩，一直斜到水里
城.铺(0, 36, 宽, 14, '~');
const 滩边 = (x) => (x < 4 ? 38 : x < 9 ? 37 : x < 13 ? 36 : x < 50 ? 36 : 38);
for (let x = 0; x < 宽; x++) if (x < 13 || x > 47) for (let z = x < 13 ? 28 : 30; z < 滩边(x); z++) 城.铺(x, z, 1, 1, 's').抬(x, z, 1, 1, Math.min(街, 滩边(x) - z));
城.铺(20, 36, 3, 6, 'Q').抬(20, 36, 3, 6, 岸); // 栈桥
// 楼背后和楼缝里够不着的地方，都垫到和城前的路一样高，连成一片草地
城.铺(1, 17, 4, 3, 'g').抬(1, 17, 4, 3, 上街).铺(12, 17, 2, 4, 'g').抬(12, 17, 2, 4, 上街).抬(48, 17, 1, 4, 上街);
// 图边的高低会一直接到图外，差三级就是一道石墙横穿林子；所以两条边上一格降一级，接成缓坡
for (const x of [0, 53]) 城.抬(x, 17, 1, 1, 上街 - 1).抬(x, 18, 1, 1, 上街 - 2);

// ---------------- 楼 ----------------
const 灰 = { roofTile: 'slate' }, 白 = { wall: 'whitewash', ...灰 }, 焦 = { wall: 'timber' };
// 鹤丸城：只有一层的屋形，没有天守
楼('wuxing', '鹤丸城', 'palace', 28, 0, 11, 4, 1, { roof: 'hip', ...白, floorHeight: 2.9, variant: 2 });
楼('yulou', '御楼门', 'landmark', 18, 4, 7, 4, 2, { roof: 'hip', ...灰, ...焦, floorHeight: 2.5, features: ['balcony'], variant: 1 });
楼('bingju', null, 'warehouse', 17, 0, 7, 3, 1, { ...白, floorHeight: 2.2, variant: 3 }); // 门楼背后放兵具的长屋
楼('jiaolou', null, 'landmark', 40, 5, 3, 3, 1, { roof: 'hip', ...白, floorHeight: 2.6, features: ['crenellated'], variant: 1, door: 'west' }); // 石垣东南角的矮橹
楼('qiyuan', '祇园社', 'temple', 4, 2, 5, 4, 1, { floorHeight: 2.4, variant: 1 });
楼('wushi-1', null, 'house', 47, 4, 5, 4, 1, { ...焦, floorHeight: 2.2, features: ['chimney'], variant: 2 });
// 琉球馆
楼('liuqiuguan', '琉球馆', 'guild', 5, 17, 7, 5, 1, { style: 'ryukyuan', floorHeight: 2.6, wall: 'whitewash', variant: 1 });
楼('liuqiu-2', null, 'house', 1, 20, 4, 4, 1, { style: 'ryukyuan', floorHeight: 2.3, variant: 2 });
// 主街
楼('daotie', '刀铁屋', 'shop', 14, 17, 5, 4, 1, { ...焦, floorHeight: 2.2, features: ['sign', 'chimney'], variant: 2 });
// 这套样式的 shop 会自动挂一块单字木牌，没有“糖”和“烟”这两个字，硬挂会挂成丝或漆。所以这两家不写 shop：糖屋是白墙的土藏，烟草屋是敞廊铺面（market），都不挂字
楼('liuqiu', '琉球黑糖屋', 'warehouse', 24, 17, 6, 4, 1, { ...白, floorHeight: 2.3, features: ['chimney'], variant: 1 }); // 熬糖的，屋脊上冒烟
楼('yancao', '国分烟草屋', 'market', 34, 17, 5, 4, 1, { wall: 'adobe', floorHeight: 2.2, variant: 2 });
楼('kezhan', '前之浜旅笼', 'inn', 42, 17, 6, 4, 2, { ...灰, floorHeight: 1.9, features: ['sign'], variant: 4 });
楼('wushi-2', null, 'house', 49, 17, 4, 4, 1, { floorHeight: 2.1, variant: 7 });
// 码头一排
楼('mitang', '米盐屋', 'shop', 14, 27, 5, 4, 1, { ...白, floorHeight: 2.2, features: ['sign'], variant: 7 });
楼('fansuo', '津口番所', 'harbor', 24, 27, 6, 4, 1, { roof: 'hip', ...灰, floorHeight: 2.2, variant: 1 });
楼('shangwu', '木布问屋', 'shop', 33, 27, 5, 4, 1, { wall: 'adobe', floorHeight: 2.2, features: ['sign'], variant: 8 });
楼('kura', null, 'warehouse', 38, 27, 4, 4, 1, { ...白, floorHeight: 2.1, variant: 1 });
楼('shaozhou', '烧酎屋', 'tavern', 45, 27, 3, 4, 1, { ...焦, floorHeight: 2.1, variant: 3 });
楼('wangwu', null, 'landmark', 1, 29, 3, 2, 1, { ...焦, floorHeight: 1.9, variant: 7 }); // 放网的小屋

// ---------------- 船 ----------------
城.船('liuqiuchuan', 9.6, 43.4, 14, 4.6, 'junk', { label: '那霸来的琉球船' })
  .船('bian-1', 33, 42.6, 14, 4.6, 'bezaisen', { label: '去大坂运糖的弁才船' }).船('bian-2', 46.4, 46.6, 13, 4.3, 'bezaisen', { sails: 'set', label: '从长崎来的弁才船' });
[[16.7, 37.6, 'x'], [24.2, 39, 'z'], [28.6, 37.4, 'x']].forEach(([x, z, heading], i) => 城.船(`xiao-${i + 1}`, x, z, 6, 1.5, 'wasen', { heading }));
城.船('muipai', 42, 38, 9, 2.4, 'raft', { label: '屋久岛的杉木排' });
城.船('yu-1', 24.5, 47, 7, 2.2, 'fishing', { sails: 'set' }).船('yu-2', 49, 40.6, 7, 2.2, 'fishing');

// ---------------- 摆设：占了的格子不许再放，撞上就当错 ----------------
let 错 = 0; const 报 = (s) => { 错++; console.error(s); };
const 格 = (x, z) => `${x},${z}`, 占 = new Set(城.stairs.map((s) => 格(s.x, s.z)));
for (const b of 城.buildings) {
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) 占.add(格(x, z));
  const 门 = b.x + Math.floor((b.w - 1) / 2), 空 = b.name ? 4 : 2;
  if (b.door === 'south') for (let i = 0; i < 空; i++) for (const j of i < 2 ? [-1, 0, 1] : [0]) 占.add(格(门 + j, b.z + b.d + i));
}
const 信们 = [['xin-nagasaki', '长崎来的唐物商', 26, 34, 'jp-merchant', 'plum'], ['xin-naha', '那霸来的黑糖船主', 17, 33, 'ry-townsman', 'ochre'], ['xin-osaka', '大坂来的买糖人', 31, 33, 'jp-merchant', 'olive']];
for (const [x, z] of [[21, 34], [21, 40], [22, 40], [39, 6], ...信们.map((q) => [q[2], q[3]])]) 占.add(格(x, z)); // 落脚处、上船处、矮橹的门、带信人
const 两格 = { 'net-rack': 2, 'fish-rack': 2, 'beached-canoe': 3 };
const 摆 = (type, 们, o = {}) => { for (const [x, z, 外 = {}] of 们) {
  const 们格 = Array.from({ length: 两格[type] ?? 1 }, (_, i) => [x + i, z]);
  if (们格.some(([a, b]) => 占.has(格(a, b)) || (城.地面[b]?.[a] ?? '~') === '~')) { 报(`没摆：${type} ${x},${z}`); continue; }
  for (const [a, b] of 们格) 占.add(格(a, b)); 城.摆(type, x, z, { ...o, ...外 });
} };
const 摊 = (们, 前缀) => { const 好 = 们.filter(([x, z]) => { const 行 = !占.has(格(x, z)) && !占.has(格(x + 1, z)); if (!行) 报(`没摆：摊子 ${x},${z}`); return 行; }); for (const [x, z] of 好) 占.add(格(x, z)).add(格(x + 1, z)); 城.摊们(好, 前缀); };
// 矮石墙：桥栏、琉球馆、武士小院
摆('balustrade', [[19, 9], [19, 10], [19, 11], [23, 9], [23, 10], [23, 11]]);
摆('balustrade', [...[1, 2, 3, 4, 5, 6, 10, 11, 12].map((x) => [x, 27]), ...[22, 23, 24, 25, 26].map((z) => [12, z])]);
摆('balustrade', [[46, 11], [47, 11], [51, 11], [52, 11]]);
城.摆多('gate', [[5, 12], [6, 12], [7, 12]]); for (const x of [4, 5, 6, 7, 8]) 占.add(格(x, 12)); // 祇园社的朱红鸟居
摊([[17, 24, 'green'], [32, 24, 'blue'], [39, 24, 'red']], 'jie');
摊([[23, 33, 'blue'], [37, 34, 'red'], [13, 34, 'green']], 'an');
摊([[28, 14, 'green'], [37, 14, 'red']], 'cheng');
// 国分的烟叶：一串串挂在架子上晾。借的是晒鱼架，挂着的褐色一串串正像烟叶
摆('fish-rack', [[30, 17], [32, 17], [31, 19], [32, 21], [49, 23], [51, 23]]);
const 松 = 0, 樟 = 1, 竹 = 2, 杉 = 3, 橘 = 5, 芭蕉 = 11, 樱 = 13;
摆('tree', [[16, 7], [15, 5], [39, 4], [28, 7], [42, 4], [40, 12]], { variant: 松 }); // 石垣上和河边的松
摆('tree', [[0, 0], [3, 0], [6, 1], [11, 0], [13, 1], [1, 4], [11, 5], [0, 8], [43, 1], [46, 0], [48, 1], [52, 0], [53, 3], [44, 3], [10, 9], [12, 17], [1, 14]], { variant: 樟 });
摆('tree', [[1, 0], [9, 0], [15, 0], [25, 0], [26, 2], [40, 1], [41, 3], [46, 2], [50, 0], [12, 2], [0, 5], [5, 0]], { variant: 杉 });
摆('tree', [[12, 0], [24, 0], [42, 0], [44, 1], [52, 2], [1, 18], [53, 14]], { variant: 竹 });
摆('tree', [[1, 26], [11, 23], [12, 21]], { variant: 芭蕉 }); // 琉球馆院里
摆('tree', [[46, 9], [52, 9], [53, 17]], { variant: 橘 }); // 樱岛的小蜜橘
摆('tree', [[9, 9], [31, 12]], { variant: 樱 });
摆('lantern', [[4, 7], [8, 7], [4, 10], [8, 10], [29, 6], [37, 6], [18, 12], [24, 12], [35, 12], [44, 12], [12, 13],
  [19, 22], [24, 23], [31, 22], [40, 22], [48, 21], [6, 26], [10, 26], [19, 27], [23, 31], [32, 31], [42, 31], [15, 35], [20, 37], [20, 41], [47, 35], [28, 35]]);
摆('bollard', [[16, 35], [24, 35], [30, 35], [34, 35], [40, 35], [22, 38]]);
摆('cargo-pile', [[13, 32], [19, 34], [29, 33], [40, 33], [41, 33], [40, 34], [44, 33], [41, 24], [13, 23]]);
摆('crate', [[14, 32], [27, 35], [45, 33], [41, 34]], { stack: 2 }); 摆('crate', [[19, 35], [43, 34], [42, 24], [13, 24]]);
// 黑糖装在坛子和木桶里
摆('jars', [[29, 21], [29, 22], [23, 21], [5, 23], [11, 24], [18, 32], [10, 23]]);
摆('barrel', [[24, 21], [24, 22], [13, 21], [33, 31], [44, 31], [36, 35], [18, 34], [47, 33]]);
摆('spice-baskets', [[50, 24], [52, 26], [49, 28], [38, 22]]);
摆('handcart', [[37, 25], [15, 25], [46, 13], [53, 25]]);
摆('well', [[30, 24], [4, 26], [51, 10]]); 摆('fountain', [[9, 7]]);
摆('rope-anchor', [[18, 35], [31, 35], [45, 35]]);
摆('net-rack', [[5, 30], [9, 32], [50, 32]]); 摆('beached-canoe', [[2, 33], [8, 34], [50, 35]]);
城.拉('qi-1', 'bunting', [33, 25], [40, 25], 3.2).拉('yi-1', 'laundry-line', [48, 9], [51, 9], 2.2);

// ---------------- 人 ----------------
城.泊(21, 40).生(21.5, 34.5);
for (const [id, label, x, z, 原型, palette] of 信们) 城.信(id, label, x, z, 原型, { palette });
城.块('matou', '前之浜码头', ['quay', 'work'], [[13, 32, 35, 4]]).块('zhanqiao', '栈桥', ['quay'], [[20, 36, 3, 4]])
  .块('zhujie', '主街', ['street', 'market'], [[13, 22, 35, 4]]).块('chengqian', '城前的路', ['street', 'official'], [[13, 12, 35, 4]])
  .块('menkou', '御楼门前', ['gate', 'military'], [[18, 12, 8, 2]]).块('baisha', '屋形前的白砂', ['official', 'plaza'], [[29, 5, 10, 2]])
  .块('guanyuan', '琉球馆院里', ['residential', 'official'], [[5, 23, 7, 4]]).块('guanmen', '琉球馆门口', ['gate', 'street'], [[6, 28, 5, 2]])
  .块('shenshe', '祇园社', ['religious', 'plaza'], [[4, 7, 5, 4]]).块('wuyuan', '武士小院', ['residential', 'garden'], [[47, 9, 5, 2]])
  .块('yanchang', '晾烟叶的空地', ['work', 'market'], [[30, 20, 2, 3], [48, 22, 5, 1]]).块('luobo', '萝卜地', ['garden', 'work'], [[48, 24, 5, 5]])
  .块('xitan', '西边的沙滩', ['quay', 'work'], [[4, 30, 9, 6]]).块('shanpo', '城山的坡', ['garden'], [[10, 3, 3, 9]]);
城.点('shao', 'guard', '守御楼门', 19, 8).点('shao-2', 'guard', '守御楼门', 23, 8).点('shao-3', 'guard', '查进出的船', 28, 32).点('bai', 'pray', '在祇园社前拍手', 6, 7, { facing: 'up' })
  .点('wang', 'look-out', '望锦江湾', 33, 35).点('wang-2', 'look-out', '从山坡上望海', 11, 7).点('shui', 'fetch-water', '打水', 29, 24)
  .点('yan', 'work', '翻烟叶', 31, 20).点('yan-2', 'work', '收烟叶', 31, 21).点('luo', 'work', '拔萝卜', 49, 24).点('luo-2', 'work', '锄垄', 51, 26).点('luo-3', 'work', '浇水', 50, 28).点('wang-3', 'work', '补网', 7, 31).点('kan', 'work', '看箱子', 42, 33);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 卖 = (zone) => [{ when: '*', do: 'work', zone }], 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 巡 = (zone) => [{ when: '*', do: 'patrol', zone }];
const 扛 = (from, to, item, zone) => [{ when: 'day', do: 'carry', from, to, item }, 逛(zone)];
城.群('tiaofu', 'jp-porter', 'matou', 数(2, 4, 2, 0), 扛('zone:matou', 'door:kura', 'sack', 'matou')).群('tangfu', 'jp-porter', 'zhujie', 数(1, 1, 1, 0), 扛('zone:matou', 'door:liuqiu', 'barrel', 'zhujie'))
  .群('chuanfu', 'jp-sailor', 'matou', 数(1, 3, 2, 1))
  // 琉球馆里外的人
  .群('ry-guan', 'ry-official', 'guanmen', 数(0, 1, 1, 0)).群('ry-min', 'ry-townsman', 'guanyuan', 数(1, 1, 1, 0)).群('ry-tiao', 'ry-porter', 'guanyuan', 数(0, 1, 1, 0), 扛('zone:guanmen', 'door:liuqiuguan', 'jar', 'guanyuan')).群('ry-shui', 'ry-sailor', 'zhanqiao', 数(1, 1, 1, 1))
  .群('fan-1', 'jp-vendor', 'zhujie', 数(1, 3, 2, 0), 卖('zhujie')).群('fan-2', 'jp-vendor', 'matou', 数(1, 2, 1, 0), 卖('matou')).群('fan-3', 'jp-vendor', 'chengqian', 数(0, 1, 1, 0), 卖('chengqian'))
  .群('shang-1', 'jp-merchant', 'zhujie', 数(0, 2, 1, 0), 聊('zhujie')).群('shang-2', 'jp-merchant', 'matou', 数(0, 1, 1, 0))
  .群('yannong', 'jp-woman', 'yanchang', 数(1, 2, 0, 0), 干('yanchang')).群('fu-1', 'jp-woman', 'zhujie', 数(1, 2, 2, 0)).群('fu-2', 'jp-woman', 'shenshe', 数(0, 1, 1, 0))
  .群('nong', 'jp-townsman', 'luobo', 数(1, 2, 0, 0), 干('luobo')).群('yufu', 'jp-townsman', 'xitan', 数(1, 1, 1, 0), 干('xitan'))
  .群('hai', 'jp-child', 'zhujie', 数(0, 2, 1, 0))
  .群('wu-1', 'jp-samurai', 'menkou', 数(1, 2, 2, 2), [{ when: '*', do: 'patrol', zone: 'menkou' }]).群('wu-2', 'jp-samurai', 'chengqian', 数(0, 2, 1, 1), 巡('chengqian')).群('wu-3', 'jp-samurai', 'matou', 数(1, 1, 1, 1), 巡('matou'))
  .群('gou', 'dog', 'zhujie', 数(1, 1, 1, 1)).群('ou', 'gull', 'matou', 数(1, 2, 1, 0));

// ---------------- 自己先数一遍：外圈港不许超过博多 ----------------
const 灯 = 城.props.filter((p) => p.type === 'lantern').length, 白天 = 城.population.reduce((a, g) => a + g.count.day, 0);
for (const [名, 值, 少, 多] of [['面积', 宽 * 深, 2500, 2900], ['楼', 城.buildings.length, 19, 21], ['摆设', 城.props.length, 180, 200], ['灯', 灯, 26, 29], ['白天的人', 白天, 36, 40]]) { console.log(`${名} ${值}`); if (值 < 少 || 值 > 多) 报(`${名} ${值} 不在 ${少}–${多} 里`); }
// 船底下必须全是水
for (const b of 城.props.filter((p) => p.type === 'boat')) {
  const [w, d] = b.heading === 'z' ? [b.beam, b.length] : [b.length, b.beam];
  for (let z = Math.floor(b.z - d / 2); z < b.z + d / 2; z++) for (let x = Math.floor(b.x - w / 2); x < b.x + w / 2; x++) if (城.地面[z] && x >= 0 && x < 宽 && 城.地面[z][x] !== '~') { 报(`船 ${b.id} 压着岸 ${x},${z}`); z = 1e9; break; }
}
城.写();
if (错) process.exitCode = 1;
