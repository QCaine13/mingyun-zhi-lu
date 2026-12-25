// 阿卡普尔科（1700 年前后）：一年只热闹一回的港。画的是马尼拉大帆船刚到的时候。运行：node tools/zaocheng/cheng/acapulco.mjs
// 新西班牙势力的远港，每一样都要比韦拉克鲁斯少（tests/shili.test.ts 会量），文件末尾把几个数打出来对着看。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 48, 深 = 44;
const 城 = 开城({
  id: 'acapulco', 名: '阿卡普尔科', 样式: 'iberian', 宽, 深, 底: 5, 地: 'g', 边: { south: 'water' },
  说明:
    '1700 年前后的阿卡普尔科，太平洋这一边等马尼拉大帆船的小港（合成布局，凭一般知识）。图的南 = 真实的南：一湾又圆又深的水，三面是山。画的是大船刚到的那几天：缆绳系在水边一棵大树上，沙滩上摆满了棚子，丝绸、瓷器撬开了箱子就卖；船一走，这儿只剩几百个人。右边小山上是圣迭戈堡，北边一条骡道翻山去墨西哥城。为了好玩挪过、缩过的：真的堡是五个尖角，图上是四角的方台，也近了一些；真的大船泊在湾里、用小船驳货，这里靠到了岸边；大树用木棉，真的是什么树说法不一；那截乱石小码头是编的，好让人上船；两间货栈挪到了骡道口上；圣方济各会的修道院没有画；骡队真的有几十、上百头，这里排了十来头。客栈是一户人家腾出来的两间草屋。没有后来重修的星形新堡，不要加。',
});

// ---------------- 水 ----------------
const 岸 = [44, 43, 37, 31, 30, 29, 29, 29, 30, 31, 31, 31, 31, 31, 31, 31, 31, 31, 31, 32, 33, 33, 33, 33, 32, 31, 31, 31, 31, 31, 32, 33, 35, 36, 36, 36, 36, 36, 36, 37, 38, 40, 42, 44, 44, 44, 44, 44]; // 每一列从哪一行起是水
岸.forEach((z, x) => 城.铺(x, z, 1, 深 - z, '~'));
const 内 = (x, z) => x >= 0 && z >= 0 && x < 宽 && z < 深, 水 = (x, z) => 城.地面[z]?.[x] === '~', 键 = (x, z) => z * 宽 + x;
const 四邻 = [[1, 0], [-1, 0], [0, 1], [0, -1]], 陆 = []; for (let z = 0; z < 深; z++) for (let x = 0; x < 宽; x++) if (!水(x, z)) 陆.push([x, z]);
const 乱 = (x, z) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); }; // 每次都一样的“随便”

// ---------------- 楼：先列出来，地跟着楼走 ----------------
const 灰 = { wall: 'plaster', roofTile: 'slate', roof: 'gable', floorHeight: 2.9 }, 草 = { style: 'sahel', wall: 'adobe', roof: 'gable', floorHeight: 2.3 };
const 楼们 = [ // id、名、种类、x、z、宽、深、门前平地几格、房基几级、额外
  ['shengdiyage', '圣迭戈堡', 'landmark', 35, 13, 10, 7, 3, 17, { wall: 'stone', roofTile: 'slate', roof: 'flat', floorHeight: 2.9, variant: 0 }],
  ['jiaotang', '等船小教堂', 'temple', 26, 3, 6, 7, 3, 11, { ...灰, floorHeight: 4, features: ['belltower'], variant: 1 }],
  ['luozhan', '骡队货栈', 'warehouse', 10, 2, 6, 4, 2, 15, { ...灰, variant: 3 }],
  ['chuanzhan', '大船货栈', 'warehouse', 21, 1, 5, 4, 2, 16, { ...灰, roof: 'hip', variant: 0 }],
  ['shuisuo', '王家税所', 'harbor', 26, 21, 6, 4, 1, 4, { ...灰, roof: 'hip', variant: 5 }],
  ['kezhan', '骡夫店', 'inn', 3, 18, 5, 3, 2, 5, { ...草, roof: 'hip', variant: 1 }],
  ['dafan', '大船集市', 'market', 9, 19, 8, 4, 1, 5, { ...草, roof: 'hip', floorHeight: 2.4, variant: 0 }],
  ['liangjiu', '粮酒铺', 'shop', 20, 20, 5, 3, 1, 5, { ...草, variant: 2 }],
  ['dianlan', '靛蓝行', 'shop', 11, 9, 4, 5, 1, 9, { ...草, ridge: 'z', variant: 3 }],
  ['zhenzhu', '珍珠客的摊子', 'shop', 4, 11, 4, 3, 1, 9, { ...草, roof: 'hip', variant: 5 }],
  ['pimu', '骡具铜铁铺', 'shop', 21, 10, 5, 4, 1, 9, { ...草, variant: 4 }],
  ['jiupeng', '椰酒棚', 'tavern', 33, 28, 4, 3, 1, 3, { ...草, roof: 'hip', variant: 6 }],
  ['jia-1', null, 'house', 4, 2, 4, 3, 1, 15, { ...草, variant: 7 }],
  ['jia-2', null, 'house', 40, 1, 4, 3, 1, 28, { ...草, variant: 8 }], // 山顶上放哨人的屋，望见帆就喊
  ['jia-3', null, 'house', 39, 31, 4, 3, 1, 2, { ...草, variant: 9 }],
];

// ---------------- 高低：平地、路、沙滩、图边先定死，当中的坡自己摊平；陡的地方变成一层草坡一道石坎 ----------------
const 定 = new Map();
const 平 = (x, z, w, d, 级) => { for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) if (内(i, j) && !水(i, j)) 定.set(键(i, j), 级); };
// 图边：一段一样高，图外才不会拖出一道道坎。北边是山梁，骡道从山口过去
for (let x = 0; x < 宽; x++) 平(x, 0, 1, 1, x < 38 ? 26 : 28);
平(1, 1, 16, 1, 26); 平(26, 1, 11, 2, 26); 平(37, 0, 1, 11, 27); // 山梁，两格宽，走得过去
for (let z = 1; z < 44; z++) { 平(0, z, 1, 1, z < 31 ? 24 : z < 41 ? 7 : 2); 平(47, z, 1, 1, z < 12 ? 28 : z < 27 ? 21 : z < 32 ? 14 : z < 38 ? 8 : 2); }
// 沙滩：离水一格一格慢慢高起来
for (const [x, z] of 陆) if (x > 2 && x < 32 && z > 23) 平(x, z, 1, 1, [1, 1, 2, 2, 3, 3, 4, 4, 5][Math.min(8, 岸[x] - 1 - z)]);
// 大街是坡腰上的一条平地，前排铺子在它底下一层：街上的人不会被前排的屋顶挡住
for (let z = 14; z < 19; z++) 平(3, z, 22, 1, z < 18 ? 9 : 8);
for (let z = 13; z < 21; z++) 平(25, z, 8, 1, [10, 10, 9, 9, 9, 8, 7, 6][z - 13]);
for (let z = 19; z < 23; z++) { const 级 = [7, 6, 5, 5][z - 19]; 平(8, z, 1, 1, 级); 平(17, z, 3, 1, 级); 平(25, z, 1, 1, 级); } // 三条下坡的巷子
for (const [, , , x, z, w, d, 前, 级] of 楼们) 平(x, z, w, d + 前, 级);
平(33, 12, 13, 11, 17); // 堡的山头
// 骡道：从大街翻过北边的山口
const 骡道 = [21, 20, 19, 18, 17, 16, 16, 15, 14, 13, 12, 11, 10, 10, 9, 9, 9, 9, 8]; // 每一行几级
const 道左 = (z) => (z < 3 ? 18 : 17);
骡道.forEach((级, z) => 平(道左(z), z, 3, 1, 级));
// 上堡的路：从沙滩东头沿着山坡往东爬，到头往北一拐
for (let x = 32; x < 45; x++) 平(x, 23, 1, 2, Math.min(17, x - 27));
// 从教堂边上到山顶放哨人家的小路
平(38, 1, 9, 10, 28); 平(37, 11, 10, 1, 28);
平(32, 28, 1, 1, 3); 平(32, 29, 1, 5, 2); 平(33, 32, 6, 1, 2); 平(33, 33, 6, 1, 2); 平(32, 34, 7, 2, 1); 平(39, 35, 5, 1, 1); // 堡底下的小湾
[[3, 30, 2], [2, 30, 3], [2, 31, 3], [2, 32, 4], [1, 33, 7], [1, 34, 7], [2, 33, 5], [2, 34, 6], [1, 35, 7], [1, 36, 7], [1, 37, 7], [1, 38, 6], [1, 39, 5], [1, 40, 4], [1, 41, 3], [1, 42, 2]].forEach(([x, z, 级]) => 平(x, z, 1, 1, 级)); // 从西头的沙滩绕到湾口的小路
const 小路 = [[32, 10, 11], [33, 10, 12], [33, 9, 13], [33, 8, 14], [34, 8, 15], [34, 7, 16], [34, 6, 17], [35, 6, 18], [35, 5, 19], [35, 4, 20], [35, 3, 21], [36, 3, 22], [36, 4, 23], [36, 5, 24], [37, 5, 25], [38, 5, 26], [38, 6, 27]];
平(32, 11, 1, 2, 11); 小路.forEach(([x, z, 级]) => 平(x, z, 1, 1, 级)); 
const 高 = new Float64Array(宽 * 深); for (const [x, z] of 陆) 高[键(x, z)] = 定.get(键(x, z)) ?? 10;
for (let 遍 = 0; 遍 < 600; 遍++) for (const [x, z] of 陆) { const k = 键(x, z); if (定.has(k)) continue; let 和 = 0, n = 0; for (const [i, j] of 四邻) if (内(x + i, z + j)) { 和 += 水(x + i, z + j) ? 0 : 高[键(x + i, z + j)]; n++; } 高[k] = 和 / n; }
{
  const 滑 = 高.slice();
  for (const [x, z] of 陆) {
    const k = 键(x, z); if (定.has(k)) continue;
    let 陡 = 0; for (const [i, j] of 四邻) if (内(x + i, z + j) && !水(x + i, z + j)) 陡 = Math.max(陡, Math.abs(滑[键(x + i, z + j)] - 滑[k]));
    const 歪 = 1.5 * Math.sin(x * 0.9 + z * 0.35) + 0.8 * Math.sin(z * 0.8 - x * 0.45);
    高[k] = Math.max(1, 陡 > 1.25 ? Math.round((滑[k] + 歪) / 3) * 3 : Math.round(滑[k]));
  }
}
const 级 = (x, z) => 高[键(x, z)];

// ---------------- 地面 ----------------
const 料 = (x, z, w, d, 字, 只) => { for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) if (内(i, j) && !水(i, j) && (!只 || 只.includes(城.地面[j][i]))) 城.地面[j][i] = 字; };
for (const [x, z] of 陆) if (z > 23 && x < 34 && (x > 0 || z > 37) && 级(x, z) < 6) 料(x, z, 1, 1, 's'); // 沙滩
for (const [x, z] of 陆) if (x > 32 && 岸[x] - z < 3 && 级(x, z) < 4) 料(x, z, 1, 1, 's');
骡道.forEach((_, z) => 料(道左(z), z, 3, 1, z ? 'e' : 'g'));
料(3, 15, 30, 3, 'e'); 料(8, 14, 25, 1, 'e'); 料(26, 10, 7, 4, 'e'); 料(2, 18, 31, 1, 'e', 'g'); 料(17, 18, 3, 5, 'e'); 料(8, 19, 1, 4, 'e'); 料(3, 22, 23, 1, 'e'); 料(25, 19, 1, 4, 'e'); // 大街、教堂门前
料(9, 6, 8, 2, 'e'); 料(20, 5, 6, 2, 'e'); 料(4, 5, 5, 1, 'e'); 料(16, 8, 1, 6, 'e'); 料(26, 10, 6, 1, 'f'); // 货栈门前、教堂台阶下
料(32, 23, 13, 2, 'e'); 料(35, 20, 10, 3, 'e'); 料(37, 20, 6, 2, 'f'); // 上堡的路和堡门前
for (const [x, z] of [...小路, [39, 5], [39, 4], [40, 4], [41, 4], [42, 4]]) 料(x, z, 1, 1, 'e');
for (let z = 7; z < 11; z++) 料(39, z, 6, 1, z % 2 ? 'e' : 'g'); // 山顶的玉米地
// 人踩出来的地边是毛的：大街两头和路边长回一些草
for (const [x, z] of 陆) if (城.地面[z][x] === 'e' && z > 4 && z < 22 && (x < 17 || x > 19) && 四邻.some(([i, j]) => 城.地面[z + j]?.[x + i] === 'g') && 乱(x, z) < 0.42) 城.地面[z][x] = 'g';
城.铺(27, 31, 3, 5, 'Q').抬(27, 31, 3, 5, 2); // 乱石小码头
for (let z = 31; z < 36; z++) for (let x = 27; x < 30; x++) { 高[键(x, z)] = 2; if (!陆.some(([a, b]) => a === x && b === z)) 陆.push([x, z]); }

for (const [id, 名, kind, x, z, w, d, , , 外] of 楼们) 城.楼(id, 名, kind, x, z, w, d, 1, { features: [], ...外 });

// ---------------- 摆设：占了的格子不许再放，撞上就报出来 ----------------
const 格 = (x, z) => `${x},${z}`, 占 = new Set();
const 留 = (们) => { for (const [x, z] of 们) 占.add(格(x, z)); };
for (const b of 城.buildings) {
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) 占.add(格(x, z));
  const 门 = b.x + Math.floor((b.w - 1) / 2), 空 = b.name && b.kind !== 'warehouse' ? 4 : 2; for (let i = 0; i < 空; i++) for (const j of i < 2 ? [-1, 0, 1] : [0]) 占.add(格(门 + j, b.z + b.d + i));
}
// 带信人、出生点和他们身前；排队的骡子
const 骡队 = [[19, 13], [19, 11], [19, 9], [19, 7], [19, 5], [19, 3], [19, 1]], 骡横 = [[26, 14], [28, 14], [30, 14]];
留([[13, 7], [24, 6], [16, 12], [37, 34], [10, 29], [13, 29], [32, 21], [38, 21], [41, 21], [26, 30], [44, 22], [42, 11], [42, 9], [28, 11]]); // 活动点
留([[28, 28], [28, 29], [28, 30], [27, 30], [29, 30], [28, 31], [28, 32], [28, 33], [28, 34], [28, 35], [25, 30], [25, 31], [31, 29], [31, 30], [18, 23], [18, 24], ...骡队, ...骡横]);
const 占死 = { has: (k) => 占.has(k) && !空着.has(k) }, 空着 = new Set(占); // 开缺口时：楼和东西挡路，只是留空的格子不挡
for (const b of 城.buildings) for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) 空着.delete(格(x, z));
const 大 = { 'beached-canoe': [3, 1], 'net-rack': [2, 1], 'fish-rack': [2, 1], cannon: [1, 2] };
const 摆 = (type, 们, o = {}) => {
  for (const [x, z, 外 = {}] of 们) {
    const [a, b] = 大[type] ?? [1, 1], [w, d] = 外.rot === 90 || 外.rot === 270 ? [b, a] : [a, b], 脚 = Array.from({ length: w * d }, (_, k) => [x + (k % w), z + Math.floor(k / w)]);
    if (脚.some(([i, j]) => 占.has(格(i, j)) || !内(i, j) || 水(i, j))) { console.warn(`没摆：${type} ${x},${z}`); continue; }
    if (脚.some(([i, j]) => 级(i, j) !== 级(x, z))) console.warn(`不平：${type} ${x},${z}`);
    for (const [i, j] of 脚) 占.add(格(i, j));
    城.摆(type, x, z, { ...(o.label ? { id: `wu-${城.props.length}` } : {}), ...o, ...外 }); // 有名字的摆设要有 id
  }
};
const 摊 = (们, 前缀) => { const 好 = 们.filter(([x, z]) => { const 行 = !占.has(格(x, z)) && !占.has(格(x + 1, z)); if (!行) console.warn(`没摆：摊子 ${x},${z}`); return 行; }); for (const [x, z] of 好) 占.add(格(x, z)).add(格(x + 1, z)); 城.摊们(好, 前缀); };

// 水边那棵大树（木棉），缆绳就盘在树根上
摆('tree', [[23, 31]], { variant: 9 });
摆('rope-anchor', [[22, 32], [23, 32]], { label: '大帆船的缆绳' });
摆('bollard', [[27, 33], [29, 34], [20, 30]]);
// 大集：两溜棚子，当中一条过道；箱子、货包、瓷坛堆在棚子边和船边
摊([[3, 25, 'blue'], [7, 25, 'red'], [9, 24, 'green'], [14, 24, 'blue'], [16, 25, 'red'], [19, 26, 'green']], 'ji-bei');
摊([[6, 27, 'green'], [9, 28, 'red'], [12, 28, 'blue'], [15, 28, 'green'], [18, 28, 'red']], 'ji-nan');
摊([[15, 16, 'red'], [9, 15, 'blue'], [31, 16, 'green']], 'jie');
摆('crate', [[14, 30]], { stack: 3 }); 摆('crate', [[9, 30], [19, 30], [10, 30], [13, 30], [18, 25], [24, 28], [16, 5], [25, 5]], { stack: 2 }); 摆('crate', [[15, 30], [20, 29], [6, 26], [23, 28], [8, 29]]);
摆('cargo-pile', [[7, 28], [11, 30], [16, 30], [18, 30], [6, 25], [13, 25], [18, 27], [31, 26], [10, 7], [15, 7], [22, 7], [25, 28]]);
摆('jars', [[6, 28], [12, 30], [11, 25], [21, 28], [5, 27], [17, 24], [20, 25]], { label: '马尼拉来的瓷器' });
摆('jars', [[33, 33], [25, 19], [22, 17]]); 摆('cargo-pile', [[4, 17], [11, 17], [27, 17]]); 摆('barrel', [[6, 17], [10, 17], [28, 17]]); 摆('crate', [[14, 17], [15, 17]]);
摆('spice-baskets', [[9, 25], [15, 25], [13, 26], [24, 26], [19, 23]]);
摆('handcart', [[24, 25], [21, 7, { rot: 90 }]]);
摆('barrel', [[19, 22], [37, 31], [32, 27], [25, 26], [2, 23]]);
// 靛蓝行：门边两排染缸
摆('jars', [[15, 10], [15, 12], [10, 13]], { label: '靛蓝缸' });
摆('well', [[9, 12], [32, 19]]);
// 灯
摆('lantern', [[30, 27], [20, 5], [9, 7], [16, 10], [20, 12], [9, 14], [3, 15], [26, 13], [32, 13], [24, 18], [8, 23], [17, 21], [11, 27], [21, 27], [37, 33], [3, 28], [17, 30], [27, 35], [36, 21], [43, 21], [38, 26]]);
// 树：6 椰子（凭一般知识：说是马尼拉来的水手带来、种下的），0 阔叶，11 芭蕉。阔叶树最挡人，只成片种在最北边；坡上和海边种椰子
摆('tree', [[2, 0], [5, 0], [9, 0], [16, 0], [28, 0], [30, 0], [33, 0], [36, 0], [39, 0], [45, 0], [30, 1], [36, 9]], { variant: 0 });
摆('tree', [[0, 6], [32, 0], [35, 0], [44, 5], [47, 6], [25, 17], [9, 9], [20, 10], [32, 26], [0, 21], [1, 24], [1, 32], [46, 28], [45, 33], [45, 38], [0, 13], [47, 12], [46, 24]], { variant: 6 });
摆('tree', [[46, 31], [45, 36], [46, 19]], { variant: 2 }); // 东边坡上的矮树丛
摆('tree', [[8, 5], [44, 4], [10, 9]], { variant: 11 });
// 沙滩西头和堡底下的小湾：打鱼人家
摆('beached-canoe', [[34, 35]]); 摆('net-rack', [[37, 35]]); 摆('fish-rack', [[41, 36]]);
摆('cannon', [[34, 20], [45, 20]]);
城.拉('chou-1', 'laundry-line', [6, 27], [10, 27], 2.3).拉('chou-2', 'laundry-line', [13, 27], [17, 27], 2.3).拉('yi-1', 'laundry-line', [4, 7], [8, 7], 2.2).拉('yi-2', 'laundry-line', [38, 34], [42, 35], 2.2);
城.拉('qi-1', 'bunting', [4, 24], [11, 24], 3.2).拉('qi-2', 'bunting', [14, 23], [21, 26], 3.2).拉('qi-3', 'bunting', [26, 10], [32, 10], 3.4);
const 挂 = (type, id, building, t, h) => 城.props.push({ id, type, attach: { building, side: 'south', t, h } });
挂('wall-torch', 'huo-1', 'shengdiyage', 0.22, 2); 挂('wall-torch', 'huo-2', 'shengdiyage', 0.78, 2); 挂('wall-torch', 'huo-3', 'shuisuo', 0.12, 1.9);

// ---------------- 石坎围住的草坡，从落差最小的地方开个缺口接上，到处走得到 ----------------
for (let 次 = 0; 次 < 600; 次++) {
  const 到 = new Set([键(28, 28)]), 排 = [[28, 28]], 挡 = (a, b) => !内(a, b) || 水(a, b) || 占死.has(格(a, b)); let 选 = null;
  for (const [x, z] of 排) for (const [i, j] of 四邻) { const a = x + i, b = z + j; if (挡(a, b) || 到.has(键(a, b))) continue; if (Math.abs(级(a, b) - 级(x, z)) <= 1) { 到.add(键(a, b)); 排.push([a, b]); } }
  for (const [x, z] of 排) for (const [i, j] of 四邻) { const a = x + i, b = z + j, k = 键(a, b); if (挡(a, b) || 到.has(k) || 定.has(k)) continue; const 差 = 高[k] - 级(x, z); if (!选 || Math.abs(差) < Math.abs(选[1])) 选 = [k, 差]; }
  if (!选) { // 剩下的是定死的图边：从它旁边往下修一条小坡，直到接上
    let 接 = null;
    for (const [x, z] of 陆) if (定.has(键(x, z)) && !挡(x, z) && !到.has(键(x, z))) for (const [i, j] of 四邻) { const a = x + i, b = z + j, k = 键(a, b); if (挡(a, b) || 定.has(k)) continue; const 差 = 高[k] - 级(x, z); if (!接 || Math.abs(差) < Math.abs(接[1])) 接 = [k, 差, 级(x, z)]; }
    if (!接) break;
    高[接[0]] = 接[2] + Math.sign(接[1]); 定.set(接[0], 高[接[0]]); continue;
  }
  高[选[0]] -= 选[1] - Math.sign(选[1]);
}
for (const [x, z] of 陆) 城.抬(x, z, 1, 1, 高[键(x, z)]);

// ---------------- 船 ----------------
城.船('dafanchuan', 12.8, 35.8, 17, 5.4, 'nau', { label: '马尼拉来的大帆船' }).船('lima', 35.4, 40.6, 11, 3.4, 'caravel', { label: '利马来的小帆船' })
  .船('bo-1', 25.2, 36.2, 5, 1.6, 'skiff', { heading: 'z', label: '驳货的小艇' }).船('bo-2', 31.4, 35.2, 5, 1.6, 'skiff', { heading: 'z' }).船('bo-3', 19.5, 40.2, 5, 1.6, 'skiff', { label: '驳货的小艇' })
  .船('yu-1', 8, 41.6, 7, 2.2, 'fishing', { sails: 'set' }).船('du-1', 26, 41.4, 6, 0.9, 'dugout');

// ---------------- 人 ----------------
城.泊(28, 35).生(28.5, 28.5);
城.信('xin-manila', '马尼拉来的水手', 25, 30, 'mn-townsman', { palette: 'teal' }).信('xin-veracruz', '韦拉克鲁斯来的骡夫', 18, 23, 'mx-muleteer', { palette: 'ochre' }).信('xin-lima', '利马来的商人', 31, 29, 'ib-gentleman', { palette: 'plum' });
骡队.forEach(([x, z], i) => 城.信(`luo-${i + 1}`, '排队进山的骡子', x, z, 'mule', { facing: 'up' })); 骡横.forEach(([x, z], i) => 城.信(`luo-${骡队.length + i + 1}`, '等着上货的骡子', x, z, 'mule', { facing: 'left' }));
城.块('daji', '沙滩上的大集', ['market', 'work'], [[3, 24, 20, 6]]).块('matou', '乱石小码头跟前', ['quay', 'work'], [[23, 26, 3, 5], [26, 25, 7, 1], [31, 26, 2, 5]]).块('dajie', '大街', ['street', 'market'], [[3, 14, 21, 4], [25, 15, 8, 3]])
  .块('jiaotangqian', '小教堂门前', ['plaza', 'religious'], [[26, 10, 7, 4]]).块('luodao', '进山的骡道', ['street', 'work'], [[17, 3, 3, 10]]).块('huozhan', '货栈门前', ['work'], [[9, 6, 8, 2], [20, 5, 6, 2]])
  .块('baoqian', '圣迭戈堡门前', ['military'], [[35, 20, 10, 3]]).块('xiaowan', '堡底下的小湾', ['residential', 'work'], [[33, 31, 5, 4], [38, 34, 5, 2]]).块('poshang', '坡上人家', ['residential', 'garden'], [[3, 5, 6, 5]]).块('shanding', '放哨的山顶', ['residential', 'garden', 'work'], [[38, 5, 8, 7]]);
城.点('kun-1', 'work', '捆驮包', 13, 7).点('kun-2', 'work', '过秤', 24, 6).点('ran', 'work', '翻靛蓝块', 16, 12).点('bu', 'work', '补网', 37, 34).点('xie-1', 'work', '撬箱子', 10, 29).点('xie-2', 'work', '点瓷碗', 13, 29).点('shui', 'fetch-water', '打水', 32, 21)
  .点('gang-1', 'guard', '堡门站岗', 38, 21).点('gang-2', 'guard', '堡门站岗', 41, 21).点('kan', 'look-out', '数船上下来的人', 26, 30).点('kan-2', 'look-out', '看湾口', 44, 22).点('fan', 'look-out', '望帆', 42, 11).点('chu', 'work', '锄玉米', 42, 9).点('dao', 'pray', '谢船平安', 28, 11, { facing: 'up' });
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 搬 = (from, to, item) => [{ when: 'day', do: 'carry', from, to, item }, 逛(from.slice(5))];
城.群('fan', 'mx-vendor', 'daji', 数(2, 5, 3, 0), 干('daji')).群('fan-2', 'mx-vendor', 'dajie', 数(0, 1, 1, 0), 干('dajie')).群('fan-3', 'br-vendor', 'daji', 数(0, 1, 1, 0), 干('daji'))
  .群('min', 'mx-townsman', 'daji', 数(1, 1, 2, 0)).群('min-2', 'mx-townsman', 'dajie', 数(0, 1, 1, 0)).群('fu', 'mx-woman', 'daji', 数(0, 2, 1, 0)).群('fu-2', 'mx-woman', 'dajie', 数(1, 1, 1, 0)).群('fu-3', 'br-woman', 'dajie', 数(0, 1, 1, 0))
  .群('hai', 'mx-child', 'jiaotangqian', 数(0, 1, 1, 0)).群('hai-2', 'mx-child', 'xiaowan', 数(0, 1, 0, 0)).群('shao', 'mx-townsman', 'shanding', 数(1, 1, 1, 0), 干('shanding'))
  .群('kang', 'mx-porter', 'daji', 数(1, 1, 1, 0), 搬('zone:daji', 'zone:huozhan', 'crate')).群('kang-2', 'br-porter', 'matou', 数(1, 2, 1, 0), 搬('zone:matou', 'zone:daji', 'crate')).群('kang-3', 'mn-porter', 'daji', 数(1, 1, 1, 0), 搬('zone:daji', 'door:shuisuo', 'jar'))
  .群('luofu', 'mx-muleteer', 'luodao', 数(1, 2, 1, 0)).群('luofu-2', 'mx-muleteer', 'huozhan', 数(1, 1, 1, 0), 干('huozhan')).群('luofu-3', 'mx-muleteer', 'jiaotangqian', 数(1, 2, 2, 1))
  .群('yu', 'br-townsman', 'xiaowan', 数(1, 1, 1, 0), 干('xiaowan')).群('shen', 'ib-gentleman', 'daji', 数(0, 1, 1, 0)).群('shenfu', 'ib-friar', 'jiaotangqian', 数(1, 1, 1, 0)).群('shuishou', 'ib-sailor', 'matou', 数(1, 2, 2, 1)).群('malai', 'mn-townsman', 'matou', 数(0, 1, 1, 1))
  .群('bing', 'watchman', 'baoqian', 数(1, 1, 1, 1), [{ when: '*', do: 'work', zone: 'baoqian' }]).群('geng', 'watchman', 'daji', 数(0, 0, 0, 1), [{ when: '*', do: 'patrol', zone: 'daji' }])
  .群('gou', 'dog', 'daji', 数(1, 1, 1, 1)).群('ou', 'gull', 'matou', 数(1, 1, 1, 0)).群('ge', 'pigeon', 'jiaotangqian', 数(1, 1, 0, 0)).群('luozi', 'mule', 'huozhan', 数(1, 1, 1, 1));
城.写();
const 几 = (t) => 城.props.filter((p) => p.type === t).length, 人数 = (时) => 城.population.reduce((a, g) => a + g.count[时], 0);
console.log(`楼 ${城.buildings.length}（14–16），摆设 ${城.props.length}（140–160），灯 ${几('lantern')}（18–21），树 ${几('tree')}，人 黎明${人数('dawn')} 白天${人数('day')}（32–36） 黄昏${人数('dusk')} 夜里${人数('night')}`);
