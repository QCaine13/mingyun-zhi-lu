// 萨洛尼卡（1700 年前后）：白塔、海墙和一片没有石头码头的沙滩，家家户户在织粗呢。运行：node tools/zaocheng/cheng/salonica.mjs
// 奥斯曼势力的远港，处处要比士麦那小（tests/shili.test.ts 会量）。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 58, 深 = 57, 岸 = 43;
const 城 = 开城({
  id: 'salonica', 名: '萨洛尼卡', 样式: 'ottoman', 宽, 深, 底: 4, 地: 'c', 边: { south: 'water' },
  说明:
    '1700 年前后的萨洛尼卡，今天的塞萨洛尼基（合成布局，凭一般知识）。图的南 = 真实的西南，也就是海湾。这里没有石头码头，小船直接拖上沙滩，大船靠一条木头长栈桥装卸。东南角的圆塔是海墙的角塔，后来叫白塔，那时是关犯人的地方；连着它只画了一小段海墙。水边和中间的平地是犹太人的街坊，家家在织给近卫军做衣服的粗呢；中间六个小圆顶的石头市场是贝泽斯坦，东边的大圆殿是古罗马人盖的，改成了清真寺。北坡是土耳其人的木楼，坡顶是七塔堡。为了好玩挪过、缩过的：七塔堡真的在更远更高的地方；凯旋门、大部分城墙和别的教堂没有画。',
});

// ---------------- 地 ----------------
城.铺(0, 岸, 宽, 深 - 岸, '~').铺(0, 37, 宽, 6, 's').铺(0, 33, 宽, 4, 'e').抬(0, 42, 宽, 1, 3);
城.铺(0, 0, 宽, 11, 'e').抬(0, 0, 宽, 11, 10).铺(1, 6, 56, 3, 'c').铺(0, 9, 宽, 2, 'g').铺(19, 0, 2, 5, 'g').铺(33, 0, 3, 5, 'g'); // 北坡
const 上 = (x, n) => { for (let j = 0; j < 3; j++) { 城.铺(x, 13 - j, n, 1, 'f').抬(x, 13 - j, n, 1, 4 + 2 * j); for (let i = 0; i < n; i++) 城.阶(x + i, 13 - j, { height: 0.5 }); } 城.铺(x, 9, n, 2, 'f'); };
上(17, 4); 上(38, 3);
城.铺(41, 17, 13, 4, 'f').铺(18, 25, 12, 4, 'f'); // 圆殿前、市场前
城.铺(25, 37, 3, 13, 'e').抬(25, 37, 3, 13, 4); // 木栈桥

// ---------------- 楼 ----------------
const 木 = (variant, o = {}) => ({ roof: 'hip', wall: 'timber', floorHeight: 2.4, variant, ...o });
let 号 = 0; const 宅 = (x, z, w, d, f, v, o = {}) => 城.楼(`zhai-${++号}`, null, 'house', x, z, w, d, f, 木(v, o));
宅(2, 0, 4, 4, 2, 0); 宅(8, 0, 4, 4, 2, 2); 宅(14, 0, 4, 4, 1, 1);
城.楼('qitabao', '七塔堡', 'landmark', 22, 0, 10, 5, 2, { roof: 'flat', wall: 'stone', floorHeight: 2.5, features: ['crenellated'], variant: 1 });
宅(37, 0, 4, 4, 2, 6); 宅(44, 0, 5, 4, 1, 3); 宅(52, 0, 4, 4, 2, 5);
// 坡脚
宅(3, 11, 4, 4, 1, 4, { wall: 'plaster' });
城.楼('maohang', '羊毛绸缎行', 'shop', 10, 11, 5, 4, 1, 木(5, { wall: 'plaster', features: ['sign'] }));
城.楼('yancang', '烟叶仓', 'warehouse', 26, 11, 7, 4, 1, 木(1, { wall: 'stone', floorHeight: 2.6 }));
城.楼('yuandian', '圆殿清真寺', 'temple', 43, 11, 8, 6, 2, { roof: 'dome', roofTile: 'terracotta', wall: 'brick', floorHeight: 2.4, features: ['belltower'], variant: 1 });
// 市集
城.楼('cunni', '粗呢坊', 'shop', 3, 20, 7, 4, 1, 木(1, { wall: 'plaster', floorHeight: 2.6, features: ['sign'] }));
城.楼('zahuo', '贝泽斯坦市场', 'market', 19, 20, 9, 5, 1, { roof: 'dome', roofTile: 'plastered', wall: 'stone', floorHeight: 2.6, features: ['arcade'], variant: 2 });
城.楼('kafeiguan', '桑树咖啡馆', 'tavern', 36, 21, 5, 4, 1, 木(5, { features: ['sign'] }));
宅(43, 22, 4, 4, 1, 0, { wall: 'plaster' });
// 水边
宅(2, 29, 4, 4, 1, 2, { wall: 'plaster' });
城.楼('liangshi', '粮酒行', 'shop', 9, 29, 5, 4, 1, 木(2, { features: ['sign'] }));
城.楼('kezhan', '圆塔驿站', 'inn', 29, 29, 7, 4, 1, { roof: 'dome', roofTile: 'plastered', wall: 'stone', floorHeight: 2.6, features: ['chimney', 'sign'], variant: 1 });
城.楼('haiguan', '海关', 'harbor', 18, 29, 5, 4, 1, 木(1, { wall: 'plaster', floorHeight: 2.6 }));
城.楼('baita', '海边圆塔', 'landmark', 50, 33, 5, 5, 4, { roof: 'hip', roofTile: 'slate', wall: 'stone', floorHeight: 2.1, variant: 1 });
for (let x = 43; x < 50; x++) 城.摆(x === 43 ? 'tower' : 'wall', x, 36);

// ---------------- 船 ----------------
城.船('wei-1', 14, 51, 18, 3.2, 'galley', { label: '威尼斯来的桨帆船' }).船('fan-1', 36, 52.4, 13, 3.8, 'caravel', { label: '往君士坦丁堡运呢子的船' }).船('fan-2', 49, 53.8, 9, 3, 'caravel', { sails: 'set' })
  .船('yu-1', 32.5, 47, 7, 2.2, 'fishing').船('yu-2', 44, 46.4, 7, 2.2, 'fishing').船('yu-3', 6, 46.4, 7, 2.2, 'fishing').船('ting-1', 21, 47.4, 5, 1.4, 'skiff').船('ting-2', 53, 47.4, 5, 1.4, 'skiff');

// ---------------- 摆设 ----------------
const 格 = (x, z) => `${x},${z}`, 占 = new Set(城.stairs.map((s) => 格(s.x, s.z))); for (let x = 43; x < 50; x++) 占.add(格(x, 36));
for (const b of 城.buildings) {
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) 占.add(格(x, z));
  const 门 = b.x + Math.floor((b.w - 1) / 2), 空 = b.kind === 'house' || b.kind === 'landmark' ? 2 : 4; for (let i = 0; i < 空; i++) for (const j of i < 2 ? [-1, 0, 1] : [0]) 占.add(格(门 + j, b.z + b.d + i));
}
for (const s of 城.stairs) for (const d of [-1, 1]) 占.add(格(s.x, s.z + d));
const 摆 = (type, 们, o = {}) => { for (const [x, z, 外 = {}] of 们) { if (占.has(格(x, z)) || 城.地面[z]?.[x] === '~') { console.warn(`没摆：${type} ${x},${z}`); continue; } 占.add(格(x, z)); 城.摆(type, x, z, { ...o, ...外 }); } };
const 摊 = (们, 前缀) => { const 好 = 们.filter(([x, z]) => { const 行 = !占.has(格(x, z)) && !占.has(格(x + 1, z)); if (!行) console.warn(`没摆：摊子 ${x},${z}`); return 行; }); for (const [x, z] of 好) 占.add(格(x, z)).add(格(x + 1, z)); 城.摊们(好, 前缀); };
摊([[17, 27, 'red'], [28, 26, 'green'], [30, 27, 'blue'], [12, 26, 'green']], 'shi'); 摊([[37, 17, 'red'], [22, 17, 'blue']], 'po'); 摊([[15, 35, 'red'], [38, 34, 'green']], 'an');
摆('fountain', [[41, 20], [16, 20]]); 摆('well', [[38, 27], [34, 7]]);
摆('tree', [[20, 0], [19, 0], [33, 0], [35, 0], [42, 0], [50, 0], [57, 0], [0, 0]], { variant: 3 });
摆('tree', [[6, 0], [12, 0], [13, 0], [34, 0], [43, 0], [56, 0], [2, 11], [1, 0], [36, 0]], { variant: 2 });
摆('tree', [[33, 20], [0, 22]], { variant: 0 }); 摆('tree', [[56, 9], [0, 27]], { variant: 4 });
摆('lantern', [[6, 7], [13, 7], [22, 7], [31, 7], [41, 7], [50, 7], [8, 16], [16, 16], [24, 17], [34, 16], [41, 18], [53, 18], [11, 21], [16, 26], [29, 24], [34, 23], [48, 26], [7, 31], [16, 31], [27, 31], [38, 31], [47, 33], [8, 36], [22, 36], [33, 36]]);
摆('cargo-pile', [[5, 36], [6, 36], [13, 36], [17, 34], [30, 37], [31, 37], [40, 34], [24, 13], [34, 13], [35, 13], [12, 22], [2, 26]]);
摆('crate', [[7, 37], [21, 37], [32, 37], [25, 15], [41, 33]], { stack: 2 }); 摆('crate', [[14, 37], [23, 37], [34, 14], [24, 14], [12, 23], [30, 23], [8, 25]]);
摆('barrel', [[15, 30], [15, 32], [8, 30], [24, 30], [24, 32], [37, 30], [39, 35], [42, 22]]);
摆('jars', [[16, 12], [8, 13], [2, 17], [31, 22], [33, 24], [42, 24], [48, 23], [37, 32], [7, 5], [13, 5], [42, 5], [50, 5]]);
摆('spice-baskets', [[16, 28], [30, 25], [32, 18], [14, 27], [40, 21]]);
摆('fish-rack', [[3, 40], [36, 40], [41, 40]]); 摆('net-rack', [[11, 40], [39, 40]]); 摆('beached-canoe', [[17, 41], [44, 41]]); 摆('rope-anchor', [[21, 41], [30, 41], [9, 41]]); 摆('bollard', [[25, 43], [27, 43], [25, 48], [27, 48]]);
摆('handcart', [[14, 17], [33, 27], [18, 35], [45, 20]]); 摆('cannon', [[47, 38]]);
城.拉('qi-1', 'bunting', [20, 28], [27, 28]).拉('ni-1', 'laundry-line', [2, 27], [7, 27], 2.4).拉('ni-3', 'laundry-line', [43, 28], [48, 28], 2.4).拉('ni-4', 'laundry-line', [2, 18], [7, 18], 2.4);
const 火 = (id, building, t, h = 2) => 城.props.push({ id, type: 'wall-torch', attach: { building, side: 'south', t, h } });
火('huo-1', 'haiguan', 0.12); 火('huo-2', 'yancang', 0.1); 火('huo-3', 'kezhan', 0.1);

// ---------------- 人 ----------------
城.泊(26, 48).生(26.5, 38.5);
城.信('xin-constantinople', '君士坦丁堡来收呢子的军需官', 23, 34, 'ot-merchant').信('xin-venice', '威尼斯来的商人', 30, 35, 'it-gentleman', { palette: 'plum' });
城.块('matou', '栈桥头', ['quay', 'work'], [[13, 34, 28, 4]]).块('shatan', '沙滩', ['quay', 'work'], [[2, 38, 20, 4], [30, 39, 14, 3]]).块('shiji', '市场前', ['market', 'plaza'], [[12, 26, 26, 3]])
  .块('fangjie', '织户的街', ['street', 'residential', 'work'], [[2, 25, 9, 3], [2, 17, 14, 2]]).块('dianqian', '圆殿前', ['plaza', 'religious'], [[42, 18, 13, 3]]).块('zhongjie', '坡脚的街', ['street', 'market'], [[17, 16, 23, 3]]).块('poshang', '坡上街坊', ['street', 'residential'], [[2, 6, 54, 2]]).块('tadi', '圆塔脚下', ['official', 'military'], [[43, 30, 6, 4]]);
城.点('jian', 'work', '剪呢子', 5, 26).点('ran', 'work', '晾染好的呢子', 5, 19).点('bu', 'work', '补网', 12, 41).点('shou', 'guard', '守圆塔', 49, 31).点('shui', 'fetch-water', '打水', 41, 21).点('dao', 'pray', '进圆殿祷告', 46, 19);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 卖 = (zone) => [{ when: '*', do: 'work', zone }], 巡 = (zone) => [{ when: '*', do: 'patrol', zone }];
城.群('fu-1', 'ot-porter', 'matou', 数(1, 4, 1, 0), [{ when: 'day', do: 'carry', from: 'door:cunni', to: 'zone:matou', item: 'sack' }, 逛('matou')]).群('fu-2', 'ot-porter', 'zhongjie', 数(0, 2, 1, 0), [{ when: 'day', do: 'carry', from: 'door:yancang', to: 'zone:matou', item: 'crate' }, 逛('zhongjie')])
  .群('shui-1', 'ot-sailor', 'shatan', 数(1, 3, 2, 1)).群('shui-2', 'it-sailor', 'matou', 数(0, 2, 1, 1)).群('zhi', 'ot-townsman', 'fangjie', 数(2, 5, 2, 0), [{ when: 'day', do: 'work', zone: 'fangjie' }, 逛('fangjie')]).群('zhi-2', 'ot-woman', 'fangjie', 数(1, 2, 1, 0))
  .群('fan', 'ot-vendor', 'shiji', 数(1, 3, 1, 0), 卖('shiji')).群('shang', 'ot-merchant', 'shiji', 数(0, 2, 1, 0)).群('min', 'ot-townsman', 'dianqian', 数(1, 2, 2, 0)).群('min-2', 'ot-townsman', 'zhongjie', 数(1, 2, 1, 0)).群('fu-3', 'ot-woman', 'poshang', 数(1, 2, 1, 0)).群('hai', 'ot-child', 'poshang', 数(0, 2, 1, 0)).群('hai-2', 'ot-child', 'fangjie', 数(0, 1, 1, 0))
  .群('bing', 'ot-janissary', 'tadi', 数(1, 1, 1, 1), 巡('tadi')).群('bing-2', 'ot-janissary', 'shiji', 数(0, 1, 1, 1), 巡('shiji')).群('gou', 'dog', 'zhongjie', 数(1, 1, 1, 1)).群('ge', 'pigeon', 'dianqian', 数(1, 1, 1, 0)).群('ou', 'gull', 'shatan', 数(1, 1, 0, 0)).群('luo', 'mule', 'zhongjie', 数(1, 1, 0, 0));
城.写();
