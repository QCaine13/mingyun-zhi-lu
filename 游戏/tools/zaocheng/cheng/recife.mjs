// 累西腓（1700 年前后）：礁石背后的城。运行：node tools/zaocheng/cheng/recife.mjs
import { 开城, 数 } from '../ku.mjs';

// 从北往南（z）：0–8 圣安东尼奥岛和奥林达的山坡，9–17 河，18–21 高楼，22–25 街，26–29 集市，30–32 码头，33–41 港里，42–43 礁石，44–45 外海。
const 底 = 4, 码 = 3, 礁 = 1, 岸 = 33;

const 城 = 开城({
  id: 'recife', 名: '累西腓', 样式: 'iberian', 宽: 52, 深: 46, 底, 地: '~', 边: { south: 'water' },
  说明:
    '1700 年前后的累西腓（合成布局，凭一般知识）。图的南 = 真实的东，也就是大海。海里横着一条笔直的礁石，城挤在礁石背后的沙洲上，房子又窄又高；北边过了长桥是圣安东尼奥岛，方济各会的教堂在桥那头；东北角的山坡和两座小堂是奥林达。为了好玩改过的地方：礁石真实和岸不相连，这里在东头加了一条退潮露出来的沙脊，让人走得上去；礁石口和守口的小炮台真实在北头，这里放到西头；奥林达真实在北边六七公里外，隔着一条细长的沙洲，这里挪到眼前；长桥真实有几百步长，中间有一段能吊起来，这里缩短了，画成石墩实心的样子；教堂真实不正对着桥。沙洲上的圣体教区堂、陆地一头的布伦堡没有画。搬糖、划船、卖水、卖吃食的活，当时很多由被奴役的非洲人和他们的后代承担；1695 年前后被打散的帕尔马雷斯就在这一带的山里。',
});

// ---------------- 地：引擎没有现成的桥，桥、石阶边的河埠都是一格差一级垒出来的 ----------------
const 平 = (x, z, w, d, 料, 级) => 城.铺(x, z, w, d, 料).抬(x, z, w, d, 级);
// 北岸：西边只有一窄条，往东鼓出来成一座岛，岛就在桥那头
const 北岸 = [1, 1, 1, 2, 2, 1, 1, 2, 2, 3, 3, 2, 2, 3, 3, 4, 4, 4, 3, 4, 5, 5, 6, 6, 5, 6, 7, 7, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 7, 6];
北岸.forEach((末, x) => 平(x, 0, 1, 末 + 1, 'g', 底));
城.铺(28, 6, 10, 3, 'e').铺(29, 6, 7, 3, 'f').铺(18, 4, 4, 1, 'e').铺(23, 4, 4, 1, 'e').铺(38, 3, 3, 2, 'e');
// 奥林达：山顶一小块平地，往外两格低一级，走着就上去了；山脚连着一条细沙洲
for (let z = 0; z < 18; z++) for (let x = z < 7 ? 45 : z < 9 ? 46 : z < 11 ? 47 : 48; x < 52; x++) 平(x, z, 1, 1, z > 12 && x < 51 ? 's' : 'g', Math.max(底, 10 - Math.ceil(Math.max(0, z - 4 - (x === 45 ? 1 : x > 49 ? -1 : 0)) / 2)));
城.铺(47, 3, 3, 2, 'e').铺(48, 5, 2, 13, 'e');
// 沙洲：街、集市、码头、海滩
平(1, 18, 51, 12, 'e', 底).铺(1, 22, 47, 4, 'c').铺(1, 18, 1, 8, 's').铺(1, 26, 3, 4, 'g').铺(48, 18, 4, 11, 'g').铺(45, 26, 3, 4, 's').铺(48, 21, 2, 9, 's').铺(47, 24, 4, 1, 's');
城.铺(29, 18, 9, 4, 'f').铺(12, 26, 3, 3, 'g').铺(33, 26, 4, 3, 'g').铺(21, 26, 7, 4, 'f');
平(1, 30, 44, 3, 'Q', 码).铺(37, 岸, 7, 1, 'Q').抬(37, 岸, 7, 1, 码);
[[29, 3], [30, 3], [31, 2], [32, 1]].forEach(([z, 级]) => 平(z < 30 ? 45 : 44, z, z < 30 ? 7 : 8, 1, 's', 级));
平(23, 岸, 3, 5, 'Q', 码); // 栈桥
// 两处河埠：糖箱从这里上岸
平(14, 15, 4, 2, 'Q', 2).铺(14, 17, 4, 1, 'Q').抬(14, 17, 4, 1, 3);
平(36, 16, 2, 1, 'Q', 2).铺(36, 17, 2, 1, 'Q').抬(36, 17, 2, 1, 3);
// 礁石：里边笔直，外边被浪啃得参差；退潮才露出来。东头有沙脊接着海滩
平(4, 42, 48, 2, 'e', 礁);
[[12, 5], [27, 6], [44, 5]].forEach(([x, w]) => 平(x, 44, w, 1, 'e', 礁)); // 外边鼓出去的几块
[[12, 1], [13, 2], [15, 1], [28, 2], [29, 2], [31, 1], [45, 1], [47, 2]].forEach(([x, 级]) => 平(x, 43, 1, 1, 'c', 级)); // 露出来的石头；卵石地挨着水会镶出一道人砌的边，所以只放在里头
[[14, 44], [16, 43], [21, 43], [22, 43], [27, 43], [30, 44], [38, 43], [39, 43], [46, 44], [46, 43]].forEach(([x, z]) => 城.抬(x, z, 1, 1, 礁 + 1));
城.铺(18, 42, 3, 1, 's').铺(33, 42, 2, 1, 's').铺(24, 43, 2, 1, 's').铺(41, 43, 2, 1, 's').铺(48, 42, 4, 2, 's');
for (const x of [19, 35]) 城.铺(x, 43, 1, 1, '~'); // 礁石上积着水的坑
[[33, 45, 3], [34, 45, 3], [35, 45, 2], [36, 44, 3], [37, 44, 2], [38, 44, 2], [39, 44, 3], [40, 45, 3], [41, 45, 4]].forEach(([z, x, w]) => 平(x, z, w, 1, 's', 礁));
城.铺(4, 42, 1, 2, '~'); 平(5, 41, 6, 3, 'e', 礁); // 礁石西头垫宽一块，放小炮台
// 长桥：桥面慢慢拱起来，一格差一级，两边石栏
const 桥面 = [5, 6, 7, 7, 7, 7, 7, 6, 5];
桥面.forEach((级, i) => 平(31, 9 + i, 5, 1, 'f', 级));
// 北桥头东边下河的石阶
平(36, 7, 3, 1, 'Q', 底).铺(36, 8, 3, 3, 'Q').抬(36, 8, 3, 3, 2); for (const x of [36, 37, 38]) 城.阶(x, 8, { height: 0.5 });

// ---------------- 楼：墙色 variant 除以 4 的余数 0 白 1 黄 2 淡蓝 3 粉 ----------------
const 高 = (id, 名, kind, x, w, f, 色, o = {}) => 城.楼(id, 名, kind, x, 18, w, 4, f, { wall: 'brick', roofTile: 'slate', floorHeight: 2.3, variant: 色, ...o });
const 荷 = (id, x, w, f, variant) => 城.楼(id, null, 'house', x, 18, w, 4, f, { style: 'northern', wall: 'brick', floorHeight: 2.4, variant }); // 荷兰人留下的老楼
荷('helan-1', 2, 3, 3, 0);
高('tongtie', '铁器铺', 'shop', 5, 3, 4, 2);
高('huazhuan', '花砖铺', 'shop', 8, 3, 3, 0);
高('xiangzhi', '香脂烟草铺', 'shop', 11, 3, 4, 3);
高('tanghang', '糖行', 'shop', 18, 4, 4, 1);
高('kezhan', '礁石客栈', 'inn', 22, 4, 4, 2, { features: ['balcony'], floorHeight: 2.2 });
荷('helan-2', 26, 3, 3, 1);
高('liangjiu', '粮酒铺', 'shop', 38, 3, 3, 0);
高('muliao', '木料皮货行', 'shop', 41, 4, 4, 3);
高('jiuguan', '甘蔗酒馆', 'tavern', 45, 3, 3, 5, { features: ['balcony'] });
// 码头边两栋矮的：矮，才不挡街上的门脸
const 矮 = (id, 名, kind, x, z, w, d, variant, o = {}) => 城.楼(id, 名, kind, x, z, w, d, 1, { wall: 'whitewash', roofTile: 'slate', roof: 'hip', floorHeight: 2.4, variant, ...o });
矮('tangcang', '糖仓', 'warehouse', 4, 27, 6, 3, 0);
矮('haiguan', '海关', 'harbor', 38, 27, 5, 3, 1);
// 对岸
城.楼('jiaotang', '方济各会教堂', 'temple', 29, 0, 8, 6, 1, { wall: 'brick', roofTile: 'slate', floorHeight: 5, features: ['belltower'], variant: 0 });
矮('dao-1', null, 'house', 38, 0, 4, 3, 2, { roof: 'gable' });
矮('dao-2', null, 'house', 23, 0, 4, 3, 5, { roof: 'gable' });
矮('dao-3', null, 'house', 17, 0, 4, 3, 3, { roof: 'gable' });
// 奥林达的两座小堂
城.楼('aolin-1', null, 'temple', 45, 0, 3, 3, 1, { wall: 'whitewash', roofTile: 'slate', floorHeight: 3, features: ['belltower'], variant: 1 });
城.楼('aolin-2', null, 'temple', 49, 0, 3, 3, 1, { wall: 'brick', roofTile: 'slate', floorHeight: 3.8, features: ['belltower'], variant: 1 });
// 渔夫的草屋，借 sahel 的草顶
const 草 = (id, x, z, w, d, roof, variant, door) => 城.楼(id, null, 'house', x, z, w, d, 1, { style: 'sahel', wall: 'adobe', floorHeight: 2.2, roof, variant, door });
草('yu-1', 48, 25, 4, 3, 'gable', 0, 'south');
// 礁石西头守口的小炮台
城.楼('paotai', '守口的小炮台', 'landmark', 5, 41, 5, 3, 1, { wall: 'stone', roofTile: 'slate', roof: 'flat', floorHeight: 1.8, variant: 0, door: 'east' });

// ---------------- 船 ----------------
城.船('da-1', 13.2, 38.4, 14, 4.6, 'nau', { label: '去里斯本的糖船' }).船('da-2', 35, 38.8, 13, 4, 'caravel', { label: '罗安达来的船' });
城.船('tang-1', 15.6, 13.7, 5, 1.6, 'skiff', { label: '卸糖箱的小船' }).船('tang-2', 9.4, 13.4, 7, 2.2, 'fishing', { label: '从种植园下来的糖船' }).船('tang-3', 29.4, 14.4, 5, 1.6, 'skiff', { heading: 'z', label: '卸糖箱的小船' }).船('tang-4', 38.8, 14.4, 5, 1.6, 'skiff', { label: '卸糖箱的小船' });
城.船('shui', 40, 11.6, 5, 0.9, 'dugout', { label: '运甜水的独木舟' }).船('du-1', 21, 8.6, 6, 0.9, 'dugout').船('ting-1', 3.2, 35.6, 4.4, 1.4, 'skiff', { heading: 'z' });
// 渔夫的帆筏没有现成的船型，用最小的小艇张着三角帆代
[[5.5, 7.6], [22.6, 45], [41, 45], [49.4, 37.4]].forEach(([x, z], i) => 城.船(`fa-${i + 1}`, x, z, 4.4, 1.3, 'skiff', { sails: 'set', label: '渔夫的帆筏' }));

// ---------------- 摆设：占了的格子不许再放，撞上就报出来 ----------------
const 格 = (x, z) => `${x},${z}`, 占 = new Set(城.stairs.map((s) => 格(s.x, s.z)));
for (const b of 城.buildings) {
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) 占.add(格(x, z));
  if (b.door !== 'south') continue;
  const 门 = b.x + Math.floor((b.w - 1) / 2), 空 = b.kind === 'house' || b.kind === 'warehouse' ? 2 : 4; for (let i = 0; i < 空; i++) for (const j of i < 2 ? [-1, 0, 1] : [0]) 占.add(格(门 + j, b.z + b.d + i));
}
const 留 = (们) => 们.forEach(([x, z]) => 占.add(格(x, z)));
留([[37, 7], [36, 7], [37, 8], [37, 9], [36, 9], [38, 9]]); // 石阶上的老人和他身前的路
留([[21, 31], [21, 32], [29, 31], [29, 32], [31, 23], [31, 24]]); // 三个带话的人
for (let z = 26; z < 38; z++) 留(z < 岸 ? [[23, z], [24, z], [25, z]] : [[24, z]]); // 上船的路
const 大小 = { 'net-rack': [2, 1], 'fish-rack': [2, 1], 'beached-canoe': [3, 1], cannon: [1, 2], 'treadwheel-crane': [2, 2] };
let 掉 = 0;
const 摆 = (type, 们, o = {}) => {
  for (const [x, z, 外 = {}] of 们) {
    let [w, d] = 大小[type] ?? [1, 1]; if (外.rot % 180) [w, d] = [d, w];
    const 们格 = Array.from({ length: w * d }, (_, i) => [x + (i % w), z + Math.floor(i / w)]);
    if (们格.some(([i, j]) => 占.has(格(i, j)) || (城.地面[j]?.[i] ?? '~') === '~')) { console.warn(`没摆：${type} ${x},${z}`); 掉++; continue; }
    for (const [i, j] of 们格) 占.add(格(i, j));
    城.摆(type, x, z, { ...o, ...外 });
  }
};
const 摊 = (们, 前缀) => { const 好 = 们.filter(([x, z]) => { const 行 = !占.has(格(x, z)) && !占.has(格(x + 1, z)); if (!行) { console.warn(`没摆：摊子 ${x},${z}`); 掉++; } return 行; }); for (const [x, z] of 好) 占.add(格(x, z)).add(格(x + 1, z)); 城.摊们(好, 前缀); };
桥面.forEach((_, i) => 摆(i === 1 || i === 6 ? 'lantern' : 'balustrade', [[31, 9 + i], [35, 9 + i]])); // 灯立在栏杆的位置上，不挡桥面
摊([[16, 27, 'red'], [19, 26, 'green'], [18, 29, 'blue'], [28, 26, 'red'], [30, 28, 'green'], [15, 24, 'blue']], 'shi');
// 糖箱：河埠上一排排码着，码头上等着装船
摆('crate', [[14, 18], [14, 19], [14, 20], [17, 19], [17, 20], [37, 18], [37, 19], [37, 20], [10, 31], [11, 31], [12, 31], [13, 31], [3, 31]], { stack: 2 });
摆('crate', [[14, 21], [17, 18], [14, 15], [10, 30], [11, 30], [33, 31], [34, 31], [23, 35]]);
摆('barrel', [[17, 21], [37, 21], [17, 15], [13, 30], [18, 31], [19, 31], [31, 31], [32, 31], [36, 29], [43, 26]]);
摆('cargo-pile', [[15, 31], [16, 30], [36, 30], [2, 30], [43, 31]]);
摆('treadwheel-crane', [[8, 30]], { id: 'diao', label: '吊糖箱的踏轮车' });
摆('jars', [[40, 7], [39, 8], [20, 28], [31, 27], [30, 26], [51, 24]]);
摆('spice-baskets', [[17, 28], [20, 27], [29, 28], [16, 25]]);
摆('handcart', [[17, 23, { rot: 90 }], [30, 30], [15, 29], [36, 23]]);
// 树：6 椰子，0 阔叶（当腰果树），11 大蕉，8 红树
摆('tree', [[1, 27], [1, 18], [12, 26], [14, 26], [33, 27], [36, 26], [1, 24], [29, 20], [36, 21], [51, 22], [50, 19], [51, 18], [51, 14], [50, 10], [51, 9], [45, 5], [48, 0], [51, 28], [47, 33], [28, 1], [51, 5], [3, 28], [27, 5]], { variant: 6 });
摆('tree', [[16, 1], [14, 0], [21, 0], [12, 1], [28, 0], [27, 3], [40, 6], [8, 1], [6, 0]], { variant: 0 }); // 果园贴着最北一排种：后面没有路，挡不着人
摆('tree', [[22, 0], [37, 0], [10, 0]], { variant: 11 });
摆('tree', [[3, 1], [7, 0], [1, 0], [0, 0]], { variant: 8 });
摆('lantern', [[2, 25], [8, 25], [13, 25], [21, 25], [28, 25], [34, 25], [40, 25], [47, 25], [16, 18], [29, 18], [36, 20], [39, 5], [22, 4], [3, 32], [14, 31], [22, 30], [26, 30], [36, 32], [43, 30], [25, 36], [47, 30], [50, 8], [11, 43], [30, 42]]);
摆('bollard', [[5, 32], [11, 32], [18, 32], [31, 32], [39, 33], [42, 33], [23, 33]]);
摆('rope-anchor', [[22, 32], [28, 32]]);
摆('net-rack', [[45, 29]]); 摆('fish-rack', [[50, 30]]); 摆('beached-canoe', [[49, 32], [45, 31]]);
摆('well', [[27, 4]]);
城.拉('yi-1', 'laundry-line', [48, 24], [51, 24], 2.2).拉('qi-1', 'bunting', [15, 28], [22, 28], 3.2);
const 绳 = (id, 甲, 乙, h) => 城.props.push({ id, type: 'laundry-line', span: [{ building: 甲, side: 'east', t: 0.5, h }, { building: 乙, side: 'west', t: 0.5, h }] });
绳('yi-2', 'xiangzhi', 'tanghang', 5);
const 挂 = (id, type, building, side, t, h) => 城.props.push({ id, type, attach: { building, side, t, h } });
挂('huo-1', 'wall-torch', 'paotai', 'south', 0.5, 1.2); 挂('huo-2', 'wall-torch', 'tangcang', 'south', 0.15, 1.7); 挂('huo-3', 'wall-torch', 'jiaotang', 'south', 0.12, 2);

// ---------------- 人 ----------------
城.泊(24, 37).生(24.5, 31.5);
城.信('xin-lisbon', '里斯本来的船长', 21, 31, 'ib-sailor', { palette: 'teal' }).信('xin-salvador', '萨尔瓦多来的糖商', 31, 23, 'br-townsman', { palette: 'ochre' }).信('xin-luanda', '罗安达来的船长', 29, 31, 'ib-sailor', { palette: 'plum' });
城.信('jiushi', '卖水的老人', 37, 7, 'br-porter', { palette: 'olive' });
城.块('matou', '礁石背后的码头', ['quay', 'work'], [[2, 30, 20, 3], [27, 30, 16, 3]])
  .块('linjie', '高楼街', ['street', 'market'], [[2, 23, 43, 3]])
  .块('shichang', '街南的集市', ['plaza', 'market'], [[14, 26, 9, 4], [26, 26, 7, 4]])
  .块('hebian', '卸糖的河埠', ['quay', 'work'], [[14, 15, 4, 7]])
  .块('qiao', '长桥', ['street'], [[32, 9, 3, 10], [30, 19, 6, 3]])
  .块('tangqian', '教堂前', ['plaza', 'religious'], [[28, 6, 4, 3]])
  .块('guoyuan', '腰果园', ['garden', 'residential'], [[10, 1, 7, 3], [18, 4, 10, 2]])
  .块('yucun', '渔夫的海滩', ['work', 'residential'], [[45, 22, 6, 3], [45, 29, 7, 3]])
  .块('aolin', '去奥林达的山路', ['street', 'residential'], [[46, 4, 5, 3], [48, 8, 2, 10]])
  .块('jiaoshi', '礁石上', ['work'], [[11, 42, 38, 2]]);
城.点('tang-g', 'work', '点糖箱', 15, 20).点('tang-h', 'work', '接船上的糖箱', 15, 16).点('tang-i', 'work', '钉糖箱', 16, 19)
  .点('mu-1', 'work', '踩吊车', 9, 32).点('mu-2', 'work', '点货', 35, 32)
  .点('yu-a', 'work', '补网', 47, 29).点('yu-b', 'work', '晒鱼', 50, 31).点('yu-c', 'work', '绑帆筏', 48, 32)
  .点('jiao-1', 'work', '在礁石上钓鱼', 17, 43).点('jiao-2', 'work', '敲牡蛎', 32, 43).点('jiao-3', 'look-out', '看外海的浪', 25, 43)
  .点('jin', 'work', '调贴金的胶', 28, 7).点('guo', 'work', '收腰果', 13, 2).点('guo-2', 'work', '锄地', 25, 4).点('qiao-kan', 'look-out', '桥上看河', 32, 13, { facing: 'left' }).点('shui-1', 'fetch-water', '打水', 26, 4);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (小, 大 = 小) => [{ when: 'day', do: 'talk', zone: 小, pause: [8, 16] }, 逛(大)], 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 卖 = (zone) => [{ when: '*', do: 'work', zone }], 巡 = (zone) => [{ when: '*', do: 'patrol', zone }], 搬 = (from, to, item, zone) => [{ when: 'day', do: 'carry', from, to, item }, 逛(zone)];
城.群('tang-ren', 'br-porter', 'hebian', 数(1, 3, 1, 0), 搬('zone:hebian', 'door:tanghang', 'crate', 'hebian')).群('tang-ren-2', 'br-porter', 'matou', 数(1, 2, 1, 0), 搬('door:tangcang', 'zone:matou', 'crate', 'matou'))
  .群('hebian-ren', 'br-townsman', 'hebian', 数(1, 2, 0, 0), 干('hebian'))
  .群('fan', 'br-vendor', 'shichang', 数(1, 4, 2, 0), 卖('shichang'))
  .群('fu', 'br-woman', 'linjie', 数(1, 2, 2, 0)).群('fu-2', 'br-woman', 'shichang', 数(0, 1, 1, 0)).群('fu-3', 'br-woman', 'aolin', 数(0, 1, 1, 0)).群('min', 'br-townsman', 'linjie', 数(1, 2, 2, 1)).群('hai', 'br-child', 'shichang', 数(0, 2, 1, 0))
  .群('yu-ren', 'br-townsman', 'yucun', 数(1, 2, 1, 0), 干('yucun')).群('yu-fu', 'br-woman', 'yucun', 数(1, 1, 1, 0)).群('hai-2', 'br-child', 'yucun', 数(0, 1, 0, 0))
  .群('jiao-ren', 'br-townsman', 'jiaoshi', 数(1, 2, 0, 0), 干('jiaoshi')).群('guo-ren', 'br-townsman', 'guoyuan', 数(1, 2, 0, 0), 干('guoyuan')).群('jin-ren', 'br-townsman', 'tangqian', 数(0, 1, 0, 0), 干('tangqian'))
  .群('shuishou', 'ib-sailor', 'matou', 数(2, 2, 3, 1)).群('af', 'af-sailor', 'matou', 数(1, 2, 1, 0)).群('jiaofu', 'ib-porter', 'matou', 数(0, 1, 1, 0), 搬('zone:matou', 'door:liangjiu', 'sack', 'matou'))
  .群('shen', 'ib-gentleman', 'linjie', 数(0, 2, 2, 0)).群('ibfu', 'ib-woman', 'linjie', 数(0, 1, 1, 0)).群('ibmin', 'ib-townsman', 'qiao', 数(0, 1, 1, 0)).群('xiushi', 'ib-friar', 'tangqian', 数(1, 1, 1, 0))
  .群('bing', 'watchman', 'matou', 数(0, 0, 1, 1), 巡('matou')).群('gengfu', 'watchman', 'linjie', 数(0, 0, 0, 1), 巡('linjie'))
  .群('gou', 'dog', 'shichang', 数(1, 1, 1, 1)).群('ou', 'gull', 'jiaoshi', 数(1, 3, 1, 0)).群('gezi', 'pigeon', 'tangqian', 数(0, 1, 0, 0)).群('luo', 'mule', 'linjie', 数(0, 1, 1, 0));
城.写();
const 日 = 城.population.reduce((和, p) => 和 + p.count.day, 0), 灯 = 城.props.filter((p) => p.type === 'lantern').length;
console.log(`灯 ${灯}，白天 ${日} 人${掉 ? `，${掉} 件没摆下` : ''}`);
const 该 = (名, 数, 小, 大) => { if (数 < 小 || 数 > 大) { console.error(`${名} ${数}，该在 ${小}–${大}`); process.exitCode = 1; } };
该('楼', 城.buildings.length, 19, 21); 该('摆设', 城.props.length, 165, 180); 该('灯', 灯, 25, 28); 该('白天的人', 日, 40, 44);
