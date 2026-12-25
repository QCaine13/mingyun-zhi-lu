// 达尔文（1700 年前后）：望加锡人乘季风来煮海参的海滩营地，旁边住着拉腊基亚人。运行：node tools/zaocheng/cheng/darwin.mjs
// 全图最小、最远的一处。样子都凭一般知识。文件末尾把几个数打出来对着看。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 44, 深 = 38;
const 城 = 开城({
  id: 'darwin', 名: '达尔文', 样式: 'malay', 宽, 深, 底: 5, 地: 'e', 边: { south: 'water' },
  说明:
    '1700 年前后澳洲北岸的一处海参营地（合成布局，凭一般知识）。图的南 = 真实的北，也就是海湾那一边。每年西北季风一到，望加锡人的大帆船就来了：沙滩上一排石头灶煮海参，煮好埋进沙坑，挖出来再送进后面的竹棚拿烟熏。竹子和茅草的棚子是带着料来的，走的时候拆了带走。东头隔着一条小路是拉腊基亚人住的地方，树皮弯成的棚子，门口一小堆火，他们有自己的水；两边的人在灶旁一起干活。北边是红土坡和稀稀的桉树，坡上一小墩一小墩的是白蚁丘。为了好玩挪过、缩过的：真的船队有三四十条船，散在几百里海岸上，一处多半不会同时开这么多家棚子；真的白蚁丘比人还高，这里只有矮矮一墩；崖画成了缓坡，处处走得上去；罗望子树真要长成得几十年；望加锡人哪年开始来，学者说法不一，放在 1700 年是取早的说法。这个地名也是 1839 年以后才有的。这时候没有石头房子、码头、炮台，不要加。不画祭祀、图腾和身体彩绘。',
});

// ---------------- 水和岸：弯弯的沙滩，中间伸出一条沙嘴 ----------------
城.铺(0, 23, 宽, 深 - 23, '~');
const 岸线 = [24, 24, 25, 25, 25, 26, 26, 26, 25, 25, 25, 25, 26, 26, 26, 25, 25, 26, 27, 28, 30, 32, 32, 30, 27, 26, 26, 25, 25, 25, 26, 26, 26, 25, 25, 24, 24, 24, 25, 26, 26, 27, 27, 27]; // 每一列最南的一格沙
岸线.forEach((到, x) => 城.铺(x, 23, 1, 到 - 22, 's'));
const 水 = (x, z) => 城.地面[z]?.[x] === '~';

// ---------------- 楼：id、名、种类、x、z、宽、深、门前平地几格、房基几级、额外 ----------------
// 只有铺子和客栈有名字；熏棚、船头的屋子、树皮棚都不开门
const 楼们 = [
  ['kezhan', '船帮长屋', 'inn', 1, 0, 9, 4, 4, 9, { wall: 'adobe', floorHeight: 3, features: ['chimney'], variant: 5 }],
  ['mipeng', '米糖棚', 'shop', 13, 2, 5, 3, 4, 8, { wall: 'plaster', roofTile: 'plastered', floorHeight: 2.4, variant: 9 }],
  ['tiebu', '铁器布匹棚', 'shop', 20, 0, 5, 4, 4, 9, { wall: 'timber', floorHeight: 2.5, variant: 2 }],
  ['ciyan', '瓷碗烟叶棚', 'shop', 28, 2, 4, 4, 4, 8, { wall: 'adobe', roofTile: 'slate', floorHeight: 2.4, variant: 12 }],
  ['touling', '头领的屋子', 'harbor', 33, 0, 5, 4, 1, 9, { wall: 'timber', floorHeight: 3, variant: 1 }],
  ['xun-1', null, 'warehouse', 3, 12, 9, 4, 2, 5, { floorHeight: 2.4, variant: 2 }],
  ['haishen', '海参灶', 'shop', 14, 14, 5, 3, 4, 4, { wall: 'adobe', roof: 'hip', floorHeight: 2.4, variant: 0 }],
  ['buchuan', '补船棚', 'shipyard', 24, 12, 4, 5, 2, 5, { floorHeight: 2.4, variant: 5 }],
  ['beike', '珍珠木料棚', 'shop', 30, 14, 5, 3, 4, 4, { wall: 'plaster', floorHeight: 2.4, variant: 6 }],
  ['libai', '礼拜小屋', 'temple', 39, 0, 4, 4, 2, 9, { roof: 'hip', wall: 'timber', floorHeight: 2.4, features: ['belltower'], variant: 3 }],
  ['shupi-1', null, 'house', 39, 8, 4, 4, 1, 6, { wall: 'brick', floorHeight: 2.2, litWindows: false, variant: 0 }],
  ['shupi-2', null, 'house', 38, 14, 4, 3, 1, 5, { wall: 'brick', floorHeight: 2.2, litWindows: false, variant: 2 }],
  ['shupi-3', null, 'house', 40, 18, 4, 4, 1, 4, { wall: 'brick', floorHeight: 2.2, litWindows: false, variant: 5 }],
];

// ---------------- 高低：先定平房基和场地，别处一格最多差一级。差两级就会画成石头坎，这里不该有石头 ----------------
const 定 = new Map(), 键 = (x, z) => z * 宽 + x;
const 平 = (x, z, w, d, 级) => { for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) if (i >= 0 && i < 宽 && j >= 0 && j < 深 && !水(i, j)) 定.set(键(i, j), 级); };
const 离水 = (x, z) => { let 近 = 99; for (let j = 22; j < 34; j++) for (let i = -6; i < 宽 + 6; i++) if (水(Math.max(0, Math.min(宽 - 1, i)), j)) 近 = Math.min(近, Math.hypot(i - x, j - z)); return 近; };
const 想 = (x, z) => { const 近 = 离水(x, z); return z > 23 && x > 17 && x < 25 ? (近 < 1.5 ? 1 : 2) : 近 < 1.5 ? 1 : 近 < 3.2 ? 2 : 近 < 5.4 ? 3 : Math.max(3, 4 + (17 - z) * 0.38 + 0.8 * Math.sin(x * 0.42 + z * 0.2)); };
for (const [, , , x, z, w, d, 前, 级] of 楼们) 平(x, z, w, d + 前, 级);
平(3, 21, 14, 3, 3); 平(23, 21, 9, 3, 3); // 灶底下
平(3, 11, 9, 1, 6); // 熏棚背后的晒架
平(17, 22, 3, 2, 2); // 埋海参的沙坑，比旁边低一级
for (let x = 0; x < 宽; x++) if (!定.has(键(x, 0))) 平(x, 0, 1, 1, 9); // 最北一行一样高，图外才不会拖出一道道坎
const 陆 = [], 四邻 = [[1, 0], [-1, 0], [0, 1], [0, -1]]; for (let z = 0; z < 深; z++) for (let x = 0; x < 宽; x++) if (!水(x, z)) 陆.push([x, z]);
/** 一格一格往外摊：每走一格最多升（向 = 1）或降（向 = -1）一级 */
const 摊开 = (起, 向) => { const 图 = [...起]; for (let 动 = true; 动; ) { 动 = false; for (const [x, z] of 陆) for (const [i, j] of 四邻) if (x + i >= 0 && x + i < 宽 && z + j >= 0 && z + j < 深 && !水(x + i, z + j)) { const 可 = 图[键(x + i, z + j)] + 向; if (向 > 0 ? 可 < 图[键(x, z)] : 可 > 图[键(x, z)]) { 图[键(x, z)] = 可; 动 = true; } } } return 图; };
const 空 = (数字) => Array.from({ length: 宽 * 深 }, (_, k) => 定.get(k) ?? 数字), 顶 = 摊开(空(99), 1), 低 = 摊开(空(-99), -1);
for (const [k, 级] of 定) if (顶[k] < 级 || 低[k] > 级) console.warn(`两块平地离得太近，接不上：${k % 宽},${Math.floor(k / 宽)} 定 ${级}，只能 ${低[k]}–${顶[k]}`);
const 高 = 摊开(空(0).map((_, k) => 定.get(k) ?? Math.max(1, Math.min(顶[k], Math.max(低[k], Math.round(想(k % 宽, Math.floor(k / 宽))))))), 1);
for (const [x, z] of 陆) 城.抬(x, z, 1, 1, 高[键(x, z)]);

// ---------------- 地面：海滩是沙，里头是红土，草一片一片的 ----------------
for (const [x, z] of 陆) if (z >= 17.2 + 1.3 * Math.sin(x * 0.5) - (x > 35 ? 3 : 0)) 城.地面[z][x] = 's';
for (const [x, z] of 陆) if (z > 0 && x > 0 && x < 宽 - 1 && 城.地面[z][x] === 'e' && Math.sin(x * 0.62 + z * 0.35) + Math.sin(z * 0.9 - x * 0.27) > 0.55) 城.地面[z][x] = 'g';
const 土 = (们, 料 = 'e') => { for (const [x, z, w, d] of 们) for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) if (!水(i, j)) 城.地面[j][i] = 料; };
for (const [, , , x, z, w, d, 前, , ] of 楼们) if (z < 18) 土([[x, z + d, w, Math.min(前, 3)]]);
土([[1, 7, 34, 2], [19, 5, 4, 12], [20, 17, 3, 2]]); // 横的一条土路、从沙嘴上来的一条
土([[35, 6, 3, 3], [36, 9, 2, 9]]); // 营地和树皮棚中间的小路
for (const [, , , x, z, w, d] of 楼们) 土([[x, z, w, d]], z > 17 ? 's' : 'e'); // 楼底下露一条边，也铺成土
土([[38, 6, 2, 1]], 'g');
for (let 次 = 0; 次 < 3; 次++) for (const [x, z] of 陆) if (城.地面[z][x] === 'g' && 四邻.filter(([i, j]) => 城.地面[z + j]?.[x + i] === 'g').length < 2) 城.地面[z][x] = 'e'; // 零零碎碎的一两格草不要
土([[0, 0, 1, 18], [宽 - 1, 0, 1, 14], [0, 0, 宽, 1]]); // 图边上不留草，免得往图外拖出一道绿带子

// ---------------- 楼 ----------------
for (const [id, 名, kind, x, z, w, d, , , 外] of 楼们) 城.楼(id, 名, kind, x, z, w, d, 1, 外);

// ---------------- 船 ----------------
城.船('pa-shou', 34, 32.6, 12, 3.8, 'padewakang', { label: '收了帆的帕德瓦康船' }).船('pa-zhang', 9, 35, 12, 3.8, 'padewakang', { sails: 'set', label: '张着席帆的帕德瓦康船' });
城.船('mu-1', 17.4, 30, 5, 0.9, 'dugout').船('mu-2', 38.6, 28.6, 5, 0.9, 'dugout').船('mu-3', 26.6, 28.4, 4.6, 0.9, 'dugout');

// ---------------- 摆设：占了的格子不许再放，撞上就报出来 ----------------
const 格 = (x, z) => `${x},${z}`, 占 = new Set([格(21, 31), 格(21, 24)]);
for (const b of 城.buildings) {
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) 占.add(格(x, z));
  const 门 = b.x + Math.floor((b.w - 1) / 2), 空 = b.name ? 4 : 2; for (let i = 0; i < 空; i++) for (const j of i < 2 ? [-1, 0, 1] : [0]) 占.add(格(门 + j, b.z + b.d + i));
}
const 大 = { 'trepang-pots': [4, 2], 'beached-canoe': [3, 1], 'net-rack': [2, 1], 'fish-rack': [2, 1] };
const 摆 = (type, 们, o = {}) => {
  for (const [x, z, 外 = {}] of 们) {
    const [a, b] = 大[type] ?? [1, 1], [w, d] = 外.rot === 90 ? [b, a] : [a, b], 脚 = Array.from({ length: w * d }, (_, k) => [x + (k % w), z + Math.floor(k / w)]);
    if (脚.some(([i, j]) => 占.has(格(i, j)) || !城.地面[j]?.[i] || 水(i, j))) { console.warn(`没摆：${type} ${x},${z}`); continue; }
    if (脚.some(([i, j]) => 高[键(i, j)] !== 高[键(x, z)])) console.warn(`不平：${type} ${x},${z}`);
    for (const [i, j] of 脚) 占.add(格(i, j));
    城.摆(type, x, z, { ...o, ...外 });
  }
};
const 摊 = (们, 前缀) => { const 好 = 们.filter(([x, z]) => { const 行 = !占.has(格(x, z)) && !占.has(格(x + 1, z)); if (!行) console.warn(`没摆：摊子 ${x},${z}`); return 行; }); for (const [x, z] of 好) 占.add(格(x, z)).add(格(x + 1, z)); 城.摊们(好, 前缀); };
// 五座海参灶排成一行，中间空出上来的路
[3, 8, 13, 23, 28].forEach((x, i) => 摆('trepang-pots', [[x, 21, { id: `zao-${i + 1}` }]]));
// 树：0 罗望子，2 扇叶棕榈，4 高瘦的桉树，5 灰叶桉树，8 红树
摆('tree', [[10, 0], [15, 1], [19, 0], [25, 0], [27, 0], [30, 1], [38, 0], [43, 0], [43, 5], [0, 7], [12, 11], [42, 7], [29, 12]], { variant: 4 });
摆('tree', [[0, 0], [12, 1], [17, 0], [26, 0], [32, 1], [37, 6], [2, 12], [37, 13], [0, 18]], { variant: 5 });
摆('tree', [[11, 9], [38, 22]], { variant: 0 });
摆('tree', [[43, 9], [1, 17]], { variant: 2 });
摆('tree', [[41, 27], [42, 27], [43, 27], [40, 26], [0, 24], [1, 24], [2, 25]], { variant: 8 });
摆('lantern', [[11, 6], [2, 6], [19, 7], [26, 7], [33, 7], [5, 8], [22, 11], [36, 12], [2, 18], [12, 19], [22, 19], [29, 19], [7, 24], [20, 28], [33, 24], [40, 24]]);
摊([[16, 9], [30, 9]], 'tan');
// 晒架：灶后头几架，熏棚和货棚背后再排几架，把走进去也看不见人的夹缝填上
摆('fish-rack', [[8, 18], [4, 18], [28, 18], [34, 21], [3, 11], [5, 11], [8, 11], [10, 11], [24, 11], [26, 11], [30, 13], [33, 13]]); 摆('net-rack', [[10, 24], [26, 24], [37, 24], [13, 24], [14, 13], [16, 13]]);
摆('beached-canoe', [[3, 24], [29, 24], [35, 22]]);
摆('cargo-pile', [[12, 13], [23, 14], [17, 26], [25, 26], [35, 18], [12, 4]]); 摆('crate', [[25, 4], [18, 27]], { stack: 2 }); 摆('crate', [[29, 13]]);
摆('jars', [[10, 3], [18, 5], [32, 6], [19, 16], [23, 16], [7, 11], [32, 13]]); 摆('spice-baskets', [[17, 21], [27, 21], [7, 21], [12, 22], [32, 22]]);
摆('barrel', [[18, 4], [35, 16]]); 摆('rope-anchor', [[24, 27], [17, 25], [34, 24]]); 摆('well', [[14, 9], [43, 15]]);
摆('balustrade', [[18, 2], [18, 3], [27, 3], [27, 4]]);
城.拉('yi-1', 'laundry-line', [29, 11], [33, 11], 2.2);

// ---------------- 人 ----------------
城.泊(21, 31).生(21.5, 24.5);
城.信('xin-batavia', '从巴达维亚来的船主', 19, 25, 'mk-merchant', { palette: 'teal' }).信('xin-manila', '马尼拉来的水手', 24, 25, 'mn-townsman', { palette: 'ochre' });
城.块('zao', '海参灶旁', ['work'], [[3, 23, 16, 1], [23, 23, 10, 1]]).块('xunpeng', '熏棚前', ['work'], [[3, 17, 9, 3], [24, 18, 4, 2]]).块('penqian', '棚子前的路', ['street', 'market'], [[10, 7, 25, 3]])
  .块('haitan', '海滩', ['quay', 'work'], [[3, 24, 15, 2], [25, 24, 12, 2]]).块('shazui', '沙嘴', ['quay'], [[20, 25, 4, 6]]).块('shupi', '拉腊基亚人住的地方', ['residential'], [[37, 12, 6, 2], [37, 17, 6, 1], [42, 14, 1, 3]])
  .块('haibian', '拉腊基亚人的海边', ['quay'], [[36, 24, 5, 2]]).块('potou', '红土坡', ['garden'], [[36, 4, 8, 4]]);
城.点('zhu-1', 'work', '搅锅', 5, 23, { facing: 'up' }).点('zhu-2', 'work', '添柴', 10, 23, { facing: 'up' }).点('zhu-3', 'work', '捞海参', 15, 23, { facing: 'up' }).点('zhu-4', 'work', '看火', 25, 23, { facing: 'up' }).点('zhu-5', 'work', '搅锅', 30, 23, { facing: 'up' })
  .点('mai-keng', 'work', '挖沙坑里的海参', 18, 23).点('shai-1', 'work', '翻海参', 6, 19).点('shai-2', 'work', '翻海参', 26, 18).点('bu', 'work', '补网', 12, 24).点('xiu', 'work', '修独木舟', 31, 25)
  .点('shui', 'fetch-water', '打水', 14, 10, { facing: 'up' }).点('shui-2', 'fetch-water', '打水', 42, 16).点('kan', 'look-out', '看船', 22, 29).点('kan-2', 'look-out', '看海', 38, 25);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 搬 = (from, to, item, zone) => [{ when: 'day', do: 'carry', from, to, item }, 逛(zone)];
城.群('huotou', 'mk-cook', 'zao', 数(2, 4, 1, 0), 干('zao')).群('qian', 'mk-diver', 'haitan', 数(1, 2, 1, 0), 干('haitan')).群('kang-1', 'mk-sailor', 'xunpeng', 数(0, 1, 0, 0), 搬('prop:zao-3', 'door:xun-1', 'sack', 'xunpeng')).群('kang-2', 'mk-sailor', 'shazui', 数(1, 1, 1, 0), 搬('door:mipeng', 'zone:shazui', 'sack', 'shazui'))
  .群('chuan', 'mk-sailor', 'penqian', 数(0, 2, 3, 1)).群('mai', 'mk-merchant', 'penqian', 数(0, 2, 1, 0), [{ when: 'day', do: 'work', zone: 'penqian' }, 逛('penqian')])
  .群('nan-1', 'yo-man', 'zao', 数(0, 1, 0, 0), 干('zao')).群('niang-1', 'yo-woman', 'xunpeng', 数(0, 1, 0, 0), 干('xunpeng')).群('nan-2', 'yo-man', 'haibian', 数(1, 1, 1, 0)).群('niang-2', 'yo-woman', 'shupi', 数(1, 1, 2, 1)).群('niang-3', 'yo-woman', 'shupi', 数(0, 1, 0, 0), 搬('spot:shui-2', 'zone:shupi', 'water', 'shupi')).群('hai', 'yo-youth', 'shupi', 数(0, 2, 2, 0))
  .群('gou', 'dog', 'shupi', 数(1, 1, 1, 1)).群('ou', 'gull', 'haitan', 数(1, 2, 1, 0)).群('ye', 'mk-sailor', 'zao', 数(0, 0, 1, 2));
城.写();
const 几 = (t) => 城.props.filter((p) => p.type === t).length, 人数 = (时) => 城.population.reduce((a, g) => a + g.count[时], 0);
console.log(`面积 ${宽 * 深}，楼 ${城.buildings.length}（11–13），摆设 ${城.props.length}（100–115），灯 ${几('lantern')}（14–16），树 ${几('tree')}，人 黎明${人数('dawn')} 白天${人数('day')}（20–24） 黄昏${人数('dusk')} 夜里${人数('night')}`);
