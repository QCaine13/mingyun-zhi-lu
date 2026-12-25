// 釜山（1700 年前后）：草屋的渔村，墙里的倭馆。运行：node tools/zaocheng/cheng/busan.mjs
// 朝鲜自成一方，只有这一座城。大小照设计：54×46，楼 18–20，摆设 140–160（灯 20–23），白天的人 34–38，铺子 5 家；文件末尾打出来对着看。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 54, 深 = 46, 岸 = 33; // 南边的水从 z=33 起
const 城 = 开城({
  id: 'busan', 名: '釜山', 样式: 'korean', 宽, 深, 底: 6, 地: 'g',
  说明:
    '1700 年前后（肃宗年间）的釜山（合成布局，凭一般知识）。图的南 = 真实的南，海在南边。左边是草梁倭馆：对马来的人住在石墙里，不许随便出来，门外有朝鲜兵守着，逢开市的日子，两边的商人在开市大厅过秤。右边海边的石头高台上是永嘉台，再往北是釜山镇的城门。为了好玩挪过、缩过的：倭馆和釜山镇真的隔着十来里海岸，这里并排放在一张图上；倭馆真的有四五百人、几十栋房子，墙从四面围起来，这里只留四五栋，靠海的两面敞着；开市大厅真的在倭馆墙里，这里挪到门外，两边的人都进得去；永嘉台真的在釜山镇城外的一个土台上，这里砌成伸进海里的石头台。东莱府城在北边十里外，没有画。没有单画朝鲜船，借用中国式的帆船和舢板。',
});
const 楼 = 城.楼;

// ---------------- 地：码头 3 级，主街 8 级，山脚的草屋 12 级，再往北是矮山；一格只差一级，到处走得上去。一层比一层高，前排的房子才不挡后排的路 ----------------
const 镇 = (z) => (z >= 26 ? 3 : z >= 21 ? 29 - z : z >= 15 ? 8 : z >= 11 ? 23 - z : z >= 4 ? 12 : 16 - z);
// 倭馆背后的龙头山比镇上高。图最东、最西各一列从山顶一级一级低到海边，图外面的岸就是沙滩，不是一道长崖
const 山 = (x, z) => (x === 0 ? 12 - z : Math.min(z >= 8 ? 14 : 22 - z, 12 + x + z, 镇(z) + Math.max(0, 20 - x)));
for (let z = 0; z < 深; z++) for (let x = 0; x < 宽; x++) 城.抬(x, z, 1, 1, x === 53 ? Math.max(1, 15 - z) : z < 11 && x < 20 ? 山(x, z) : 镇(z));
for (let z = 0; z < 15; z++) for (const x of [0, 53]) if (城.高度[z][x] <= 3) 城.铺(x, z, 1, 1, 's');
城.铺(0, 岸, 宽, 深 - 岸, '~').铺(0, 11, 1, 深 - 11, '~').铺(45, 12, 8, 7, '~').铺(53, 15, 1, 深 - 15, '~');
// 倭馆：沙土院子，门里一条石板路通到东向寺，靠海是石岸
城.铺(1, 11, 17, 18, 's').抬(1, 11, 18, 7, 5).抬(1, 18, 18, 8, 4).抬(1, 26, 18, 7, 3).铺(18, 11, 1, 15, 'e');
城.铺(13, 16, 3, 10, 'f').铺(4, 16, 10, 2, 'f').铺(1, 29, 12, 4, 'Q').铺(7, 岸, 3, 3, 'Q').抬(7, 岸, 3, 3, 3);
// 镇前：石岸只有当中一段，往东是沙滩，一直到永嘉台脚下
城.铺(13, 26, 32, 3, 'e').铺(13, 29, 22, 4, 'Q').铺(14, 26, 3, 3, 'f').铺(35, 29, 18, 4, 's').抬(35, 30, 18, 2, 2).抬(35, 32, 18, 1, 1).铺(37, 28, 7, 1, 's');
城.铺(36, 岸, 6, 1, 's').抬(36, 岸, 6, 1, 1).铺(48, 岸, 4, 1, 's').抬(48, 岸, 4, 1, 1);
城.铺(19, 20, 2, 6, 'e').铺(38, 21, 1, 5, 'e').铺(43, 19, 1, 7, 'e').铺(29, 21, 3, 5, 'f').抬(29, 21, 3, 3, 8).抬(29, 24, 3, 1, 6).抬(29, 25, 3, 1, 3);
for (const x of [29, 30, 31]) 城.阶(x, 25, { height: 0.75 }).阶(x, 24, { height: 0.5 }); // 从码头上主街的石阶
城.铺(29, 岸, 3, 7, 'Q').抬(29, 岸, 3, 7, 3); // 栈桥
城.铺(19, 15, 25, 6, 'e'); // 主街
城.铺(40, 5, 3, 11, 'e'); // 去城门的路
城.铺(19, 9, 21, 2, 'e').铺(19, 11, 1, 5, 'e').铺(43, 9, 10, 2, 'e'); // 山脚下的小路
城.铺(8, 9, 11, 1, 'e').铺(15, 6, 1, 3, 'e'); // 上山的小路
城.铺(23, 1, 9, 1, 'e').铺(23, 3, 3, 1, 'e').铺(45, 5, 3, 1, 'e').铺(45, 7, 3, 1, 'e').铺(5, 3, 4, 1, 'e').铺(5, 1, 4, 1, 'e'); // 坡上的菜地：一垄土一垄草
城.抬(43, 12, 1, 7, 7).抬(44, 12, 1, 7, 6); // 街东头的草岸
// 永嘉台的石头高台：三面是海，正面一道石阶，台上铺石板，边上留草
城.铺(44, 19, 9, 10, 'f').抬(44, 19, 9, 10, 12).铺(45, 25, 1, 3, 'g').铺(49, 25, 3, 3, 'g').铺(45, 29, 5, 1, 'f').抬(44, 29, 9, 1, 3);
for (const [z, 级] of [[28, 3], [27, 6], [26, 9]]) { 城.抬(46, z, 3, 1, 级); for (const x of [46, 47, 48]) 城.阶(x, z, { height: 0.75 }); }

// ---------------- 楼 ----------------
/** 房子脚下和门口铺平 */
const 平 = (x, z, w, d, 级) => 城.抬(x, z, w, d, 级);
const 草 = { roofTile: 'plastered', wall: 'adobe', roof: 'hip', floorHeight: 2.1 }, 瓦 = { roofTile: 'slate', wall: 'plaster', floorHeight: 2.4 }, 倭 = { wall: 'timber', roofTile: 'terracotta', floorHeight: 2.2 };
// 倭馆里的五栋日本房子。东向寺连屋里也借日本样式，不然进去是朝鲜的佛堂
楼('guanzhu', '馆主屋', 'house', 2, 12, 7, 4, 1, { ...倭, roofTile: 'slate', roof: 'hip', floorHeight: 2.6, variant: 1 });
楼('dongxiang', '东向寺', 'temple', 12, 12, 5, 4, 1, { ...倭, style: 'japanese', roof: 'hip', floorHeight: 2.6, variant: 1 });
楼('changwu-1', null, 'house', 2, 20, 6, 3, 1, { ...倭, variant: 3 });
楼('changwu-2', null, 'house', 9, 19, 3, 5, 1, { ...倭, ridge: 'z', door: 'east', variant: 6 });
楼('wocang', null, 'warehouse', 9, 27, 4, 3, 1, { ...倭, roofTile: 'slate', floorHeight: 2, variant: 2 });
// 临码头一排：开市大厅、客栈、皮木铺
平(21, 22, 8, 4, 4); 平(32, 21, 5, 4, 4); 平(39, 22, 4, 4, 4);
楼('kaishi', '开市大厅', 'market', 21, 22, 8, 4, 1, { ...瓦, roof: 'hip', floorHeight: 2.6, variant: 2 });
楼('kezhan', '草梁客主', 'inn', 32, 21, 5, 4, 1, { ...草, features: ['chimney'], variant: 5 });
楼('piwu', '皮木铺', 'warehouse', 39, 22, 4, 4, 1, { ...草, variant: 1 });
// 主街一排：前后错开一点
平(20, 11, 4, 5, 8); 平(26, 12, 5, 4, 8); 平(33, 12, 5, 4, 8);
楼('mianbu', '棉布铺', 'shop', 20, 11, 4, 4, 1, { ...草, features: ['sign'], variant: 2 });
楼('sihang', '东莱丝行', 'shop', 26, 12, 5, 4, 1, { ...瓦, roof: 'hip', features: ['sign'], variant: 5 });
楼('migu', '米谷铺', 'shop', 33, 12, 5, 4, 1, { ...草, features: ['sign'], variant: 3 });
// 山脚下和山上的草屋
平(20, 5, 4, 4, 12); 平(26, 4, 5, 5, 12); 平(33, 4, 4, 4, 12); 平(5, 5, 4, 4, 14); 平(11, 2, 4, 4, 17); 平(49, 4, 4, 5, 12);
楼('cao-1', null, 'house', 20, 5, 4, 3, 1, { ...草, features: ['chimney'], variant: 1 });
楼('wa-1', null, 'house', 26, 4, 5, 4, 1, { ...瓦, variant: 4 });
楼('cao-2', null, 'house', 33, 4, 4, 3, 1, { ...草, variant: 7 });
楼('cao-3', null, 'house', 5, 5, 4, 3, 1, { ...草, variant: 0 });
楼('cao-4', null, 'house', 11, 2, 4, 3, 1, { ...草, features: ['chimney'], variant: 2 });
楼('jiumu', '海边酒幕', 'tavern', 49, 4, 4, 4, 1, { ...草, variant: 2 });
// 地标
平(39, 0, 6, 6, 13);
楼('chengmen', '釜山镇城门', 'landmark', 39, 0, 6, 5, 2, { roof: 'hip', roofTile: 'slate', wall: 'stone', floorHeight: 3.4, features: ['crenellated'], variant: 1 });
楼('yongjia', '永嘉台', 'landmark', 45, 19, 6, 5, 1, { roof: 'hip', roofTile: 'slate', wall: 'plaster', floorHeight: 4, variant: 1 });

// ---------------- 船 ----------------
城.船('duima', 9, 39.6, 14, 4.6, 'bezaisen', { label: '对马来的弁才船' }).船('wo-1', 3.8, 34.2, 6, 1.5, 'wasen', { label: '倭馆的小船' }).船('wo-2', 13.4, 34.2, 6, 1.5, 'wasen', { label: '倭馆的小船' })
  .船('chao-1', 25.2, 34.6, 6, 1.9, 'sampan').船('chao-2', 35.6, 35.6, 6, 1.9, 'sampan').船('chao-3', 23.4, 39.4, 9, 3, 'junk', { label: '运米的朝鲜船' }).船('chao-4', 40, 40, 11, 3.6, 'junk', { label: '出海的朝鲜船' })
  .船('yu-1', 49, 36.6, 7, 2.2, 'fishing').船('yu-2', 49.6, 15.4, 6, 1.9, 'sampan').船('yu-3', 18.4, 43.8, 6, 2, 'fishing', { sails: 'set' });

// ---------------- 摆设：占了的格子不许再放，撞上就报出来 ----------------
// 倭馆的石墙：北边和东边，拐一个角，门朝南对着码头
for (let x = 1; x < 18; x++) 城.摆('wall', x, 11);
城.摆('tower', 18, 11);
for (let z = 12; z < 26; z++) 城.摆('wall', 18, z);
城.摆多('wall', [[13, 26], [17, 26], [18, 26]]).摆多('gate', [[14, 26], [15, 26], [16, 26]]);
for (let z = 27; z < 岸; z++) 城.摆('wall', 13, z);
// 釜山镇的城墙，城门两边各一小段
城.摆多('wall', [[37, 1], [38, 1], [45, 1], [46, 1]]).摆多('tower', [[36, 1], [47, 1]]);

const 格 = (x, z) => `${x},${z}`, 占 = new Set([...城.stairs, ...城.props.filter((p) => p.type !== 'boat')].map((s) => 格(s.x, s.z)));
for (const b of 城.buildings) {
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) 占.add(格(x, z));
  if (b.door !== 'south') continue;
  const 门 = b.x + Math.floor((b.w - 1) / 2), 空 = b.kind === 'house' || b.kind === 'landmark' ? 2 : 4; for (let i = 0; i < 空; i++) for (const j of i < 2 ? [-1, 0, 1] : [0]) 占.add(格(门 + j, b.z + b.d + i));
}
for (const s of 城.stairs) for (const d of [-1, 1]) 占.add(格(s.x, s.z + d));
for (const x of [14, 15, 16]) for (const z of [25, 27, 28]) 占.add(格(x, z)); // 倭馆门口不许堵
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
摊([[24, 20], [31, 19], [38, 18]], 'jie');
摊([[19, 28], [26, 29], [37, 27]], 'an');
// 树：0、3 松，1 榉，2 柿子，4 竹
const 松 = 0, 赤松 = 3, 榉 = 1, 柿 = 2, 竹 = 4;
// 树多放在最北边、房子背后和两栋房子的夹缝里：摆在路南边会挡人
摆('tree', [[4, 10], [13, 10], [2, 1], [7, 0], [9, 0], [12, 1], [16, 0], [18, 1], [45, 0], [52, 19]], { variant: 松 });
摆('tree', [[5, 0], [14, 1], [21, 0], [34, 0], [50, 1], [1, 18], [44, 14]], { variant: 赤松 });
摆('tree', [[24, 7], [32, 7], [38, 14], [25, 14]], { variant: 柿 });
摆('tree', [[17, 23], [31, 14], [29, 0]], { variant: 榉 });
摆('tree', [[38, 0]], { variant: 竹 });
摆('lantern', [
  [3, 17], [10, 17], [12, 24], [2, 25], [6, 31], [12, 30],
  [17, 28], [20, 26], [29, 27], [32, 27], [27, 32], [31, 37], [42, 28],
  [19, 17], [25, 16], [31, 16], [38, 16],
  [25, 9], [39, 9], [43, 6], [45, 28], [49, 28],
]);
摆('balustrade', [[44, 28], [50, 28], [51, 28], [52, 28], [52, 26]]);
摆('jars', [[24, 8], [19, 7], [31, 5], [37, 6], [9, 7], [38, 24], [48, 6], [22, 10], [35, 11], [4, 19], [26, 21]]);
摆('cargo-pile', [[2, 28], [5, 28], [22, 30], [26, 31], [34, 30], [38, 26]]);
摆('crate', [[3, 28], [23, 30], [11, 25]], { stack: 2 });
摆('crate', [[4, 29], [22, 21]]);
摆('barrel', [[9, 25], [19, 23]]);
摆('well', [[37, 10], [6, 19]]);
摆('handcart', [[41, 19, { rot: 90 }], [24, 32]]);
摆('spice-baskets', [[33, 18]]);
摆('bollard', [[2, 32], [12, 32], [29, 36]]);
摆('rope-anchor', [[17, 32], [33, 32]]);
摆('fish-rack', [[40, 30], [50, 30]]); 摆('net-rack', [[36, 30], [43, 12]]); 摆('beached-canoe', [[39, 32]]);
城.拉('yi-1', 'laundry-line', [21, 9], [24, 9], 2.3).拉('yi-2', 'laundry-line', [33, 9], [36, 9], 2.3).拉('yi-3', 'laundry-line', [3, 24], [7, 24], 2.3);

// ---------------- 人 ----------------
城.泊(30, 39).生(30.5, 29.5);
城.信('xin-hakata', '对马来的船头', 4, 31, 'jp-sailor', { palette: 'teal' }).信('xin-osaka', '大坂来的铜商', 27, 27, 'jp-merchant', { palette: 'plum' });
城.块('woguan', '倭馆的院子', ['residential', 'plaza'], [[2, 17, 15, 2], [13, 19, 3, 6]])
  .块('womatou', '倭馆码头', ['quay', 'work'], [[1, 25, 7, 7], [9, 31, 4, 1]])
  .块('menkou', '倭馆门口', ['gate', 'military'], [[14, 27, 5, 5]])
  .块('kaishiqian', '开市大厅前', ['market', 'plaza'], [[19, 27, 10, 2]])
  .块('matou', '码头', ['quay', 'work'], [[14, 29, 21, 4]])
  .块('zhujie', '主街', ['street', 'market'], [[19, 16, 24, 5]])
  .块('jiewei', '丝行门前', ['street', 'market'], [[25, 16, 7, 3]])
  .块('shanjiao', '山脚下', ['residential', 'garden'], [[19, 9, 20, 2]])
  .块('shanshang', '山上', ['residential', 'garden'], [[9, 8, 9, 2], [15, 5, 3, 3]])
  .块('caidi', '菜地', ['garden', 'work'], [[22, 0, 10, 3]])
  .块('chengqian', '城门前', ['gate', 'official', 'military'], [[39, 6, 6, 4]])
  .块('shatan', '沙滩', ['quay', 'work'], [[35, 28, 18, 4]])
  .块('jiumuqian', '酒幕前', ['plaza', 'residential'], [[46, 9, 7, 2]])
  .块('taishang', '永嘉台', ['plaza', 'official'], [[44, 24, 8, 2]]);
城.点('shou-1', 'guard', '守倭馆的门', 14, 28).点('shou-2', 'guard', '守倭馆的门', 17, 27).点('zhen-1', 'guard', '守城门', 40, 6).点('zhen-2', 'guard', '守城门', 43, 7)
  .点('cheng', 'work', '过秤', 22, 28).点('cheng-2', 'work', '数铜条', 26, 28).点('shui', 'fetch-water', '打水', 36, 10).点('bu', 'work', '补网', 37, 31).点('shai', 'work', '晒鱼', 42, 31).点('bu-2', 'work', '晒鱼', 51, 31)
  .点('chu-1', 'work', '锄菜', 25, 1).点('chu-2', 'work', '摘菜', 29, 1).点('kan', 'look-out', '看海', 47, 25).点('bai', 'pray', '拜佛', 14, 17, { facing: 'up' });
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 卖 = (zone) => [{ when: '*', do: 'work', zone }], 站 = 卖, 巡 = (zone) => [{ when: '*', do: 'patrol', zone }];
const 搬 = (from, to, item, zone) => [{ when: 'day', do: 'carry', from, to, item }, 逛(zone)];
// 倭馆墙里：只有男人，不出墙
城.群('wo-shang', 'jp-merchant', 'woguan', 数(0, 2, 1, 0), 聊('woguan')).群('wo-fu', 'jp-porter', 'womatou', 数(1, 2, 1, 0), 搬('zone:womatou', 'door:wocang', 'crate', 'womatou')).群('wo-shui', 'jp-sailor', 'womatou', 数(1, 1, 1, 1)).群('wo-shi', 'jp-samurai', 'woguan', 数(0, 1, 1, 0));
// 墙外
// 穿红衣戴毡笠的是兵，穿青袍的是译官；一群人穿哪一身由群的 id 定，所以这几个 id 别改
城.群('chengbing', 'kr-official', 'menkou', 数(2, 2, 2, 2), 站('menkou')).群('zu-2', 'kr-official', 'chengqian', 数(1, 2, 1, 1), 站('chengqian'))
  .群('fu-1', 'kr-porter', 'matou', 数(1, 3, 1, 0), 搬('prop:chao-1', 'door:kaishi', 'sack', 'matou')).群('fu-2', 'kr-porter', 'zhujie', 数(1, 2, 1, 0), 搬('zone:matou', 'door:migu', 'sack', 'zhujie'))
  .群('shui-1', 'kr-sailor', 'matou', 数(1, 2, 2, 0)).群('yu-1', 'kr-sailor', 'shatan', 数(1, 2, 1, 0), 干('shatan')).群('yi', 'kr-official', 'kaishiqian', 数(0, 1, 1, 0))
  .群('fan-1', 'kr-vendor', 'zhujie', 数(0, 3, 2, 0), 卖('zhujie')).群('fan-2', 'kr-vendor', 'kaishiqian', 数(0, 1, 1, 0), 卖('kaishiqian'))
  .群('min-1', 'kr-townsman', 'jiewei', 数(0, 2, 2, 0), 聊('jiewei')).群('min-2', 'kr-townsman', 'taishang', 数(0, 2, 1, 0)).群('min-3', 'kr-townsman', 'jiumuqian', 数(1, 1, 2, 0))
  .群('dingshui', 'kr-woman', 'shanjiao', 数(1, 2, 1, 0)).群('niang-1', 'kr-woman', 'zhujie', 数(0, 1, 1, 0)).群('niang-a', 'kr-woman', 'caidi', 数(0, 1, 0, 0), 干('caidi'))
  .群('hai', 'kr-child', 'shanjiao', 数(0, 2, 1, 0)).群('gou-1', 'dog', 'zhujie', 数(1, 1, 1, 1)).群('gou-2', 'dog', 'shanshang', 数(0, 0, 1, 1)).群('ou', 'gull', 'shatan', 数(1, 1, 1, 0));
城.写();
const 几 = (t) => 城.props.filter((p) => p.type === t).length, 人数 = (时) => 城.population.reduce((a, g) => a + g.count[时], 0);
console.log(`楼 ${城.buildings.length}（18–20），摆设 ${城.props.length}（140–160），灯 ${几('lantern')}（20–23），树 ${几('tree')}，人 黎明${人数('dawn')} 白天${人数('day')}（34–38） 黄昏${人数('dusk')} 夜里${人数('night')}`);
