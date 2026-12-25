// 博多（1700 年前后）：商人的町，隔河望着武士的城。运行：node tools/zaocheng/cheng/hakata.mjs
// 日本势力的近港，处处要比长崎小一圈、比大坂大一圈（tests/shili.test.ts 会量）。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 66, 深 = 62, 岸 = 45; // 码头的水从 z=45 起
const 城 = 开城({
  id: 'hakata', 名: '博多', 样式: 'japanese', 宽, 深, 底: 4, 地: 'e', 边: { south: 'water' },
  说明:
    '1700 年前后（元禄年间）的博多（合成布局，凭一般知识）。图的南 = 真实的北，也就是博多湾。那珂川真的在博多西边，图转过来以后本该在右手，这里照设计仍画在左手，等于左右翻了一面。河东（图的右边）是商人的博多，河西是黑田家武士住的福冈，只露一座城门和一点河岸。为了好玩挪过、缩过的：圣福寺、东长寺、栉田神社真的各隔着几条街，这里并排放在町的最里头；松原真的在町东头一长条，盐滨在更远的海边，这里都收到码头旁边；码头的石岸比真的宽。栉田神社的老银杏没有银杏的图，用一棵红枫代替。东长寺的五重塔和大佛都是很晚才有的，所以不画。织屋背后漂丝的池子是编的。',
});
const 楼 = 城.楼;

// ---------------- 地：一片平地，南边是码头和沙滩 ----------------
城.铺(0, 岸, 宽, 深 - 岸, '~').铺(14, 37, 32, 8, 'Q');
// 那珂川：从北往南，越近海越宽；东岸是一条石头河沿，西岸是草坡
const 西岸 = (z) => (z < 28 ? 7 : z < 34 ? 6 : z < 39 ? 5 : 4);
for (let z = 0; z < 岸; z++) { 城.铺(0, z, 西岸(z), 1, 'g').铺(西岸(z), z, 14 - 西岸(z), 1, '~'); if (z >= 11) 城.铺(14, z, 2, 1, 'Q'); }
城.铺(14, 0, 3, 11, 'g').铺(16, 11, 2, 4, 'g').铺(0, 41, 4, 5, 's').抬(0, 43, 4, 1, 3).抬(0, 44, 4, 1, 2).抬(0, 45, 4, 1, 1);
城.铺(1, 4, 5, 16, 'f').铺(6, 12, 1, 5, 'f').铺(2, 20, 2, 16, 'e'); // 城门前的空地，和去渡口的小路
// 木桥：中间拱起两级
城.铺(7, 12, 7, 5, 'e').抬(8, 12, 5, 5, 6);
for (const z of [13, 14, 15]) 城.阶(7, z, { rise: '+x', height: 0.5 }).阶(13, z, { rise: '-x', height: 0.5 });
// 寺社一带的草地和石板
城.铺(16, 0, 49, 6, 'g').铺(65, 0, 1, 岸, 'g').铺(58, 6, 7, 5, 'g');
城.铺(17, 5, 6, 2, 'f').铺(32, 6, 10, 3, 'f').铺(51, 5, 7, 2, 'f').铺(53, 7, 4, 8, 'f').铺(35, 9, 3, 6, 'f').铺(32, 11, 3, 4, 'g').铺(38, 11, 3, 4, 'g');
城.铺(24, 9, 6, 2, '~'); // 织屋背后一口漂丝的池子
// 东头：沙地上的松原，往南是沙滩
城.铺(56, 17, 9, 28, 's').铺(46, 33, 20, 12, 's').铺(57, 11, 8, 6, 's');
for (let z = 11; z < 33; z++) { const n = (z * 5) % 7 < 3 ? 1 : (z * 3) % 5 < 2 ? 3 : 2; 城.铺(65 - n, z, n + 1, 1, 'g'); }
const 滩边 = (x) => (x < 47 ? 45 : x < 49 ? 46 : x < 54 ? 47 : x < 60 ? 48 : x < 63 ? 47 : 48);
for (let x = 46; x < 宽; x++) for (let z = 38; z < 滩边(x); z++) 城.铺(x, z, 1, 1, 's').抬(x, z, 1, 1, Math.min(滩边(x) - z, z === 38 ? 3 : 2));
// 盐滨：两条潮水沟把沙地分成三块，涨潮时海水灌进来
城.铺(52, 40, 1, 8, '~').铺(57, 40, 1, 8, '~');
城.铺(53, 42, 3, 1, 'e').铺(53, 44, 3, 1, 'e').铺(58, 41, 4, 1, 'e').铺(58, 43, 4, 1, 'e').铺(58, 45, 3, 1, 'e'); // 耙过的湿沙
// 主栈桥
城.铺(28, 岸, 3, 8, 'Q');

// ---------------- 楼 ----------------
const 灰 = { roofTile: 'slate' }, 白 = { wall: 'whitewash', ...灰 }, 焦 = { wall: 'timber' };
// 最里头一排：寺社
楼('dongchang', '东长寺', 'temple', 17, 0, 6, 5, 1, { roof: 'hip', ...焦, floorHeight: 2.8, variant: 1 });
楼('kuli', null, 'house', 24, 0, 3, 3, 1, { floorHeight: 2.2, ...焦, features: ['chimney'], variant: 2 }); // 寺里的厨房
楼('shengfu', '圣福寺大殿', 'temple', 32, 0, 10, 6, 1, { roof: 'hip', ...灰, floorHeight: 3.2, variant: 2 });
楼('zhonglou', '钟楼', 'landmark', 45, 0, 3, 3, 1, { roof: 'hip', ...灰, ...焦, floorHeight: 2.6, features: ['belltower'], variant: 0 });
楼('zhitian', '栉田神社', 'temple', 51, 0, 7, 5, 1, { floorHeight: 3, variant: 1 });
楼('moshe', null, 'temple', 61, 0, 3, 3, 1, { floorHeight: 2.2, variant: 3 });
// 织屋街：町家一栋挨一栋，屋脊都顺着街
const 町 = { ridge: 'x', floorHeight: 2.2 }; // 前后都是街，墙低一点才不挡人
楼('zhi-1', null, 'house', 17, 11, 3, 4, 1, { ...町, ...焦, variant: 3 });
楼('zhi-2', null, 'house', 20, 11, 4, 4, 1, { ...町, floorHeight: 2.1, variant: 1 });
楼('zhiwu', '博多织屋', 'shop', 24, 11, 6, 4, 2, { ...町, ...灰, floorHeight: 1.95, features: ['sign'], variant: 4 });
楼('zhi-3', null, 'house', 41, 11, 3, 4, 1, { ...町, wall: 'brick', roofTile: 'plastered', floorHeight: 2.05, variant: 5 });
楼('simian', '丝棉问屋', 'shop', 44, 11, 5, 4, 1, { ...町, ...灰, wall: 'adobe', floorHeight: 2.2, features: ['sign'], variant: 8 });
楼('zhi-4', null, 'house', 49, 11, 3, 4, 1, { ...町, ...白, floorHeight: 2.1, variant: 9 });
楼('dong-1', null, 'house', 60, 11, 4, 4, 1, { wall: 'adobe', roofTile: 'plastered', floorHeight: 2.2, variant: 6 });
// 问屋街
楼('kezhan', '川端旅笼', 'inn', 17, 22, 6, 4, 2, { ...灰, features: ['sign'], floorHeight: 1.9, variant: 4 });
楼('miyan', '米盐问屋', 'shop', 27, 22, 6, 4, 1, { ...白, floorHeight: 2.2, features: ['sign'], variant: 7 });
楼('jie-1', null, 'house', 33, 22, 3, 4, 1, { roofTile: 'plastered', floorHeight: 2.1, variant: 10 });
楼('daotie', '刀铁铺', 'shop', 42, 22, 5, 4, 1, { ...焦, floorHeight: 2.1, features: ['sign', 'chimney'], variant: 2 });
楼('tangwu', '唐物屋', 'shop', 49, 22, 5, 4, 1, { ...灰, wall: 'brick', floorHeight: 2.2, features: ['sign'], variant: 1 });
楼('jie-2', null, 'house', 54, 22, 3, 4, 1, { ...白, floorHeight: 2.1, variant: 14 });
楼('chaya', '松原茶屋', 'tavern', 59, 22, 4, 4, 1, { features: ['chimney'], floorHeight: 2.1, variant: 5 });
// 码头前一排
楼('kura-1', '土藏', 'warehouse', 17, 33, 5, 4, 1, { ...白, floorHeight: 2.2, variant: 1 });
楼('kura-2', null, 'warehouse', 22, 33, 4, 4, 1, { ...白, floorHeight: 2.1, variant: 2 });
楼('jiuwu', '居酒屋', 'tavern', 28, 33, 4, 4, 1, { ...焦, floorHeight: 2.1, variant: 3 });
楼('fansuo', '浦番所', 'harbor', 40, 33, 6, 4, 1, { roof: 'hip', ...灰, floorHeight: 2.2, variant: 1 });
楼('mutan', '木炭屋', 'warehouse', 48, 33, 5, 4, 1, { ...焦, floorHeight: 2.2, variant: 3 });
// 盐屋：烧“燃石”煮盐
// 茅草顶的小屋没有现成的，借殿堂那种褐色的顶
楼('yanwu-1', '盐屋', 'landmark', 55, 33, 4, 3, 1, { ...焦, floorHeight: 2.1, features: ['chimney'], variant: 3 });
楼('yanwu-2', null, 'landmark', 61, 33, 4, 3, 1, { ...焦, floorHeight: 2.1, features: ['chimney'], variant: 6 });
楼('wangwu', null, 'landmark', 47, 41, 3, 2, 1, { ...焦, floorHeight: 1.9, variant: 7 }); // 放网的小屋
// 河西：福冈的城门和渡船小屋
楼('chengmen', '福冈城门', 'landmark', 1, 0, 5, 4, 2, { roof: 'hip', ...白, floorHeight: 2.4, features: ['crenellated'], variant: 1 });
楼('duchuan', null, 'landmark', 1, 31, 3, 3, 1, { ...焦, floorHeight: 2.1, variant: 7 });

// ---------------- 船：都是日本自己的船 ----------------
城.船('bian-1', 18.5, 54.5, 14, 4.6, 'bezaisen', { label: '去长崎的弁才船' }).船('bian-2', 42, 52.5, 14, 4.6, 'bezaisen', { label: '从大坂来的弁才船' }).船('bian-3', 53, 58.5, 13, 4.3, 'bezaisen', { sails: 'set', label: '运米的弁才船' })
  .船('he-1', 10.5, 7.5, 6, 1.5, 'wasen', { heading: 'z' }).船('he-2', 12.6, 30, 6, 1.5, 'wasen', { heading: 'z' }).船('he-3', 8.2, 36, 6, 1.5, 'wasen', { heading: 'z' }).船('he-4', 37, 46.2, 6, 1.5, 'wasen').船('he-5', 23.8, 46.2, 6, 1.5, 'wasen').船('he-6', 32.4, 50, 6, 1.5, 'wasen', { heading: 'z' })
  .船('yu-1', 9, 48.5, 7, 2.2, 'fishing').船('yu-2', 62, 51.5, 7, 2.2, 'fishing').船('yu-3', 32, 58.2, 7, 2.2, 'fishing', { sails: 'set' }).船('yu-4', 5, 56, 7, 2.2, 'fishing').船('yu-5', 55, 51.5, 6, 2, 'fishing');

// ---------------- 摆设：占了的格子不许再放，撞上就报出来 ----------------
const 格 = (x, z) => `${x},${z}`, 占 = new Set(城.stairs.map((s) => 格(s.x, s.z)));
for (const b of 城.buildings) {
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) 占.add(格(x, z));
  const 门 = b.x + Math.floor((b.w - 1) / 2), 空 = b.kind === 'house' || b.kind === 'landmark' ? 2 : 4; for (let i = 0; i < 空; i++) for (const j of i < 2 ? [-1, 0, 1] : [0]) 占.add(格(门 + j, b.z + b.d + i));
}
const 大小 = { 'fish-rack': 2, 'net-rack': 2, 'beached-canoe': 3 };
const 摆 = (type, 们, o = {}) => {
  for (const [x, z, 外 = {}] of 们) {
    const 们格 = Array.from({ length: 大小[type] ?? 1 }, (_, i) => [x + i, z]);
    if (们格.some(([i, j]) => 占.has(格(i, j)) || !城.地面[j]?.[i] || 城.地面[j][i] === '~')) { console.warn(`没摆：${type} ${x},${z}`); continue; }
    for (const [i, j] of 们格) 占.add(格(i, j));
    城.摆(type, x, z, { ...o, ...外 });
  }
};
const 摊 = (们, 前缀) => { const 好 = 们.filter(([x, z]) => { const 行 = !占.has(格(x, z)) && !占.has(格(x + 1, z)); if (!行) console.warn(`没摆：摊子 ${x},${z}`); return 行; }); for (const [x, z] of 好) 占.add(格(x, z)).add(格(x + 1, z)); 城.摊们(好, 前缀); };
// 桥上的木柱、河西的墙、栉田神社的朱红鸟居
for (const z of [12, 16]) for (const x of [7, 9, 11, 13]) 城.摆('bollard', x, z);
for (const x of [0, 6]) for (let z = 0; z < 9; z++) 城.摆('wall', x, z);
城.摆多('gate', [[53, 12], [54, 12], [55, 12], [56, 12]]);
摊([[31, 17, 'red'], [52, 17, 'green'], [22, 17, 'blue']], 'zhi');
摊([[24, 28, 'red'], [34, 28, 'blue'], [38, 27, 'green'], [47, 28, 'red']], 'wen');
摊([[20, 41, 'red'], [25, 40, 'green'], [36, 40, 'blue'], [43, 41, 'red']], 'an');
const 松 = 0, 樟 = 1, 竹 = 2, 杉 = 3, 橘 = 5, 枫 = 14;
// 松原：沙地上一片松树，绕着茶屋。松树都放在屋子两旁和正南，树冠挡住的是屋顶，不是路；海边和河西也有
摆('tree', [[62, 17], [59, 15], [61, 5], [64, 4], [57, 23], [64, 16], [64, 26], [59, 28], [65, 31], [59, 36], [59, 39], [64, 39], [65, 42]], { variant: 松 });
摆('tree', [[0, 11], [0, 15], [0, 20], [0, 26], [1, 36], [3, 36], [0, 35]], { variant: 松 });
摆('tree', [[14, 0], [16, 1], [30, 0], [43, 0], [49, 0], [59, 0], [60, 2], [14, 1]], { variant: 杉 });
摆('tree', [[49, 2], [64, 0], [16, 11], [65, 2], [14, 3]], { variant: 樟 });
摆('tree', [[58, 6], [31, 2]], { variant: 枫 }); // 栉田神社旁边这棵当老银杏
摆('tree', [[29, 0], [23, 0], [44, 0], [48, 0], [50, 0]], { variant: 竹 });
摆('tree', [[34, 11], [18, 9]], { variant: 橘 });
摆('lantern', [
  [50, 6], [58, 8], [52, 10], [57, 10], [31, 7], [42, 7], [34, 9], [38, 9], [24, 6], [16, 8], [46, 6], [60, 7],
  [16, 16], [23, 16], [30, 16], [40, 15], [44, 16], [52, 15], [58, 15],
  [16, 21], [25, 26], [36, 27], [41, 27], [48, 27], [57, 28], [16, 30],
  [21, 38], [27, 38], [33, 37], [39, 38], [46, 35], [54, 37], [60, 37], [16, 37],
  [27, 44], [31, 44], [28, 48], [30, 51], [44, 44], [18, 44],
  [1, 5], [5, 5], [5, 10], [6, 17], [4, 27],
]);
摆('bollard', [[15, 20], [15, 26], [15, 33], [16, 44], [21, 44], [25, 44], [34, 44], [38, 44], [42, 44], [28, 46], [30, 46], [30, 49], [28, 51]]);
摆('cargo-pile', [[18, 39], [24, 42], [22, 43], [33, 41], [39, 42], [41, 40], [47, 34], [53, 36], [54, 35], [60, 34], [47, 32], [26, 34], [16, 40], [38, 34]]);
摆('crate', [[17, 41], [19, 43], [32, 42], [40, 42], [42, 43], [37, 34], [26, 35]], { stack: 2 });
摆('crate', [[18, 40], [23, 43], [33, 40], [44, 40], [38, 35], [54, 28], [41, 25], [15, 23], [15, 29]]);
摆('barrel', [[32, 34], [32, 35], [27, 34], [47, 25], [48, 25], [23, 23], [47, 35], [53, 38], [15, 24], [60, 38]]);
摆('jars', [[32, 13], [33, 13], [39, 13], [40, 13], [40, 11], [26, 24], [26, 25], [36, 25], [36, 24], [50, 41], [55, 40], [56, 41], [53, 43], [59, 40], [58, 39], [53, 41], [58, 44], [58, 24], [56, 43], [60, 43], [62, 42], [24, 8], [25, 8], [27, 8], [28, 8], [30, 9], [30, 10], [23, 10], [46, 10], [50, 10], [63, 10], [48, 24], [17, 17], [33, 11]]);
摆('well', [[37, 20], [20, 28], [63, 28], [43, 9], [20, 8]]);
摆('fountain', [[52, 7], [30, 6], [23, 5]]); // 手水钵
// 两排店铺的后墙根：人走进去会被屋顶挡得看不见，堆上矮东西
const 墙根 = [...[[28, 34], [44, 46], [50, 56]].map((q) => [...q, 21]), ...[[18, 26], [30, 33], [42, 45], [49, 52], [55, 58]].map((q) => [...q, 32])].flatMap(([a, b, z]) => Array.from({ length: b - a + 1 }, (_, i) => [a + i, z]));
for (const [k, 物] of ['barrel', 'cargo-pile', 'jars', 'crate'].entries()) 摆(物, 墙根.filter((_, i) => i % 4 === k));
摆('spice-baskets', [[31, 28], [45, 29], [50, 28], [30, 19], [48, 18], [22, 41], [37, 41]]);
摆('handcart', [[28, 29, { rot: 90 }], [54, 30], [35, 34], [25, 19, { rot: 90 }], [49, 39], [17, 28]]);
摆('fish-rack', [[47, 39], [61, 44], [0, 42]]); 摆('net-rack', [[50, 44], [61, 41], [0, 40]]); 摆('beached-canoe', [[49, 46], [62, 45], [0, 44]]);
摆('rope-anchor', [[19, 42], [35, 42], [46, 40], [14, 43]]);
// 织屋晾的染丝和布，街上的彩旗
城.拉('bu-1', 'laundry-line', [31, 12], [34, 12], 2.3).拉('bu-2', 'laundry-line', [31, 14], [34, 14], 2.3).拉('bu-3', 'laundry-line', [38, 12], [40, 12], 2.3).拉('bu-4', 'laundry-line', [38, 14], [40, 14], 2.3).拉('bu-5', 'laundry-line', [17, 29], [21, 29], 2.3);
城.拉('qi-1', 'bunting', [37, 26], [42, 26], 3.2);

// ---------------- 人 ----------------
城.泊(29, 51).生(29.5, 42.5);
城.信('xin-nagasaki', '长崎来的糸割符商人', 26, 42, 'jp-merchant', { palette: 'plum' }).信('xin-osaka', '大坂来的船头', 34, 43, 'jp-sailor', { palette: 'ochre' })
  .信('xin-busan', '从釜山回来的对马商人', 22, 42, 'jp-merchant', { palette: 'olive' }).信('xin-edo', '跑江户的廻船船头', 38, 43, 'jp-sailor', { palette: 'teal' });
城.块('matou', '石岸码头', ['quay', 'work'], [[16, 39, 29, 5]])
  .块('hean', '川端', ['quay', 'street'], [[14, 17, 3, 20]])
  .块('zhijie', '织屋街', ['street', 'market'], [[17, 17, 39, 3]])
  .块('zhimen', '织屋门前', ['street', 'market'], [[23, 17, 9, 3]])
  .块('wenjie', '问屋街', ['street', 'market'], [[17, 28, 39, 3]])
  .块('shaibu', '晾布场', ['residential', 'work'], [[31, 11, 4, 4], [38, 11, 3, 4]])
  .块('sijie', '寺前路', ['street', 'religious'], [[17, 7, 33, 2]])
  .块('shenshe', '栉田神社', ['religious', 'plaza'], [[51, 7, 7, 5]])
  .块('songlin', '松原', ['garden', 'plaza'], [[57, 27, 7, 4], [58, 18, 6, 3]])
  .块('yanbin', '盐滨', ['work'], [[53, 38, 11, 6]])
  .块('shatan', '沙滩', ['quay', 'work'], [[46, 37, 7, 8]])
  .块('chengqian', '城门前', ['gate', 'official', 'military'], [[1, 5, 5, 14]])
  .块('duhe', '渡口', ['quay', 'residential'], [[1, 20, 4, 15]]);
城.点('bai', 'pray', '在栉田神社前拍手', 54, 6, { facing: 'up' }).点('bai-2', 'pray', '拜佛', 36, 7, { facing: 'up' }).点('wang', 'look-out', '望海湾', 40, 44).点('shao', 'guard', '守城门', 2, 5).点('shao-2', 'guard', '守城门', 4, 5)
  .点('shai', 'work', '耙盐沙', 54, 42).点('shai-2', 'work', '挑海水', 55, 42).点('shai-3', 'work', '耙盐沙', 59, 42).点('shai-4', 'work', '看火', 57, 37).点('ran', 'work', '晾染丝', 33, 12).点('ran-2', 'work', '绞丝', 39, 14).点('ran-3', 'work', '晾布', 39, 12)
  .点('shui', 'fetch-water', '打水', 38, 20).点('bu', 'work', '补网', 51, 43).点('bu-2', 'work', '补网', 48, 44);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 卖 = (zone) => [{ when: '*', do: 'work', zone }], 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 巡 = (zone) => [{ when: '*', do: 'patrol', zone }];
城.群('tiaofu', 'jp-porter', 'matou', 数(2, 4, 2, 0), [{ when: 'day', do: 'carry', from: 'zone:matou', to: 'door:kura-1', item: 'sack' }, 逛('matou')])
  .群('mi', 'jp-porter', 'wenjie', 数(1, 3, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:matou', to: 'door:miyan', item: 'sack' }, 逛('wenjie')])
  .群('tan', 'jp-porter', 'shatan', 数(0, 2, 1, 0), [{ when: 'day', do: 'carry', from: 'door:mutan', to: 'zone:yanbin', item: 'sack' }, 逛('shatan')])
  .群('chuanfu', 'jp-sailor', 'matou', 数(2, 4, 3, 1)).群('yufu', 'jp-sailor', 'shatan', 数(1, 2, 1, 0), 干('shatan'))
  .群('yanfu', 'jp-townsman', 'yanbin', 数(1, 4, 1, 0), 干('yanbin'))
  .群('fan-1', 'jp-vendor', 'matou', 数(1, 3, 2, 0), 卖('matou')).群('fan-2', 'jp-vendor', 'wenjie', 数(1, 3, 2, 0), 卖('wenjie')).群('fan-3', 'jp-vendor', 'zhijie', 数(0, 2, 1, 0), 卖('zhijie'))
  .群('shang-1', 'jp-merchant', 'wenjie', 数(1, 4, 2, 0), 聊('wenjie')).群('shang-2', 'jp-merchant', 'zhimen', 数(0, 2, 1, 0), 聊('zhimen'))
  .群('zhinv', 'jp-woman', 'shaibu', 数(1, 3, 1, 0), 干('shaibu')).群('fu-1', 'jp-woman', 'zhijie', 数(1, 3, 2, 0)).群('fu-2', 'jp-woman', 'wenjie', 数(0, 2, 1, 0)).群('fu-3', 'jp-woman', 'shenshe', 数(1, 2, 1, 0))
  .群('min-1', 'jp-townsman', 'sijie', 数(1, 3, 1, 0)).群('min-2', 'jp-townsman', 'songlin', 数(0, 2, 2, 0)).群('min-3', 'jp-townsman', 'hean', 数(1, 2, 1, 0))
  .群('hai-1', 'jp-child', 'shenshe', 数(0, 2, 1, 0)).群('hai-2', 'jp-child', 'zhijie', 数(0, 2, 1, 0))
  .群('wushi', 'jp-samurai', 'chengqian', 数(1, 2, 2, 2), 巡('chengqian')).群('gengfu', 'jp-samurai', 'wenjie', 数(0, 1, 1, 1), 巡('wenjie'))
  .群('gou', 'dog', 'wenjie', 数(1, 1, 1, 1)).群('gou-2', 'dog', 'hean', 数(0, 1, 1, 1)).群('gezi', 'pigeon', 'shenshe', 数(1, 2, 1, 0)).群('ou', 'gull', 'matou', 数(1, 2, 1, 0));
城.写();
