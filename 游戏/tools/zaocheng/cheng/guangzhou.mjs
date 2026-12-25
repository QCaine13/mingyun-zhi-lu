// 广州（1700 年前后）：珠江边还没醒的大港，大清势力的远港。运行：node tools/zaocheng/cheng/guangzhou.mjs
// 每一样都要比台湾府少（tests/shili.test.ts 会量），文件末尾自己先数一遍。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 54, 深 = 46, 岸 = 33; // 珠江从 z=33 起
const 城 = 开城({
  id: 'guangzhou', 名: '广州', 样式: 'chinese', 宽, 深, 底: 6, 地: 'g', 边: { south: 'water' },
  说明:
    '1700 年前后（康熙年间）的广州（合成布局，凭一般知识）。图的南 = 真实的南，南边是珠江。北边的山是越秀山，山顶上是镇海楼，五层红墙绿瓦，坐在一小段城墙上；左上角是怀圣寺和它的光塔。横穿全城的水是玉带濠，从前的护城河，小船撑得进来，在右边拐弯流进珠江；濠的南岸就是濠畔街。西边滩上住着疍家，船头挨着船头，跳板伸进水里，衣服晾在船顶上。东边濠口是北帝庙，管水也管火。为了好玩挪过、缩过的：镇海楼离江边真有五六里路，这里拉近了；怀圣寺真的在城里正中偏西，不在城角；玉带濠比真的短，濠口也近；城墙只画了山上一小段，濠边那道城墙和城门没有画；街道比真的少得多。疍家的衣服真的晾在船上，这里晾在跳板之间的绳子上，横在船顶。南海神庙、六榕塔没画。这时候还没有洋人的商馆，一座洋楼也没有。',
});

// ---------------- 地 ----------------
// 街 6 级，江边的铺子 5 级，码头 3 级；山顶是 18 级的石台，三段石阶上去。山坡一格只差一级，到处走得上去
const 台 = { x: 22, w: 12, d: 7, 级: 18 };
for (let z = 0; z < 9; z++) for (let x = 0; x < 宽; x++) 城.抬(x, z, 1, 1, Math.max(6, Math.min(15 - z, 11 - Math.max(0, 台.x - 1 - x, x - 台.x - 台.w))));
城.铺(台.x, 0, 台.w, 台.d, 'f').抬(台.x, 0, 台.w, 台.d, 台.级);
for (const [i, 级] of [16, 14, 12, 10, 8, 6].entries()) 城.抬(台.x - 1 - i, 0, 1, 1, 级).抬(台.x + 台.w + i, 0, 1, 1, 级); // 城墙顺着山坡下去
for (let x = 26; x < 30; x++) for (const [z, 级] of [[6, 14], [7, 10], [8, 6]]) 城.铺(x, z, 1, 1, 'f').抬(x, z, 1, 1, 级).阶(x, z);
城.抬(0, 22, 宽, 6, 5).抬(0, 28, 宽, 1, 4).抬(0, 29, 宽, 岸 - 29, 3);
// 街和路。图边留草，路才不会一直伸到图外去
城.铺(1, 17, 40, 5, 'e').铺(1, 18, 40, 3, 'f').铺(1, 27, 40, 1, 'e'); // 濠畔街；江边的路
城.铺(18, 21, 11, 7, 'e').铺(24, 13, 3, 15, 'f').铺(27, 13, 2, 1, 'f'); // 墟场；从码头直通山脚的路
城.铺(5, 5, 6, 3, 'f').铺(6, 8, 2, 9, 'e').铺(1, 9, 52, 1, 'e').铺(26, 9, 4, 1, 'f').铺(47, 7, 5, 2, 'e').铺(11, 22, 2, 5, 'e').铺(40, 22, 2, 5, 'e'); // 怀圣寺门前；濠北岸的小路；通江边的巷子
for (const z of [13, 15]) 城.铺(1, z, 4, 1, 'e'); // 菜地：一垄土一垄草
// 水：珠江、玉带濠
城.铺(0, 岸, 宽, 深 - 岸, '~').铺(0, 10, 宽, 3, '~').铺(42, 10, 3, 23, '~');
城.铺(20, 28, 22, 5, 'Q').铺(24, 岸, 3, 6, 'Q').抬(24, 岸, 3, 6, 3); // 石码头、栈桥
// 西边疍家的滩：一格一级低到水边；三条跳板伸进江里
const 滩边 = [33, 33, 32, 32, 33, 33, 33, 32, 32, 33, 33, 33, 32, 32, 33, 33, 33, 32, 33, 33];
滩边.forEach((s, x) => { for (let z = 29; z < 岸; z++) z < s ? 城.铺(x, z, 1, 1, 's').抬(x, z, 1, 1, Math.min(3, s - z)) : 城.铺(x, z, 1, 1, '~'); });
const 跳板 = [3, 9, 15];
for (const x of 跳板) for (let z = 31; z < 39; z++) 城.铺(x, z, 1, 1, z % 2 ? 's' : 'e').抬(x, z, 1, 1, 2);
// 濠东边：庙前的砖地、荔枝园、河口的沙滩
城.抬(45, 13, 9, 15, 5).铺(46, 20, 7, 5, 'b').铺(45, 21, 1, 4, 'f');
[32, 32, 31, 31, 32, 32, 33, 33, 32].forEach((s, i) => { for (let z = 30; z < 岸; z++) z < s ? 城.铺(45 + i, z, 1, 1, 's').抬(45 + i, z, 1, 1, Math.min(3, s - z)) : 城.铺(45 + i, z, 1, 1, '~'); });
// 过濠的桥：去怀圣寺的石板桥，山脚下的石拱桥（两边石栏）
城.铺(6, 10, 2, 3, 'f').抬(6, 10, 2, 3, 6);
for (const [i, 级] of [7, 8, 7].entries()) 城.铺(25, 10 + i, 6, 1, 'f').抬(25, 10 + i, 6, 1, 级);
// 濠上的石桥：中间走三格，两边石栏
for (const [i, 级] of [6, 7, 6].entries()) 城.铺(42 + i, 21, 1, 5, 'f').抬(42 + i, 21, 1, 5, 级);

// ---------------- 楼 ----------------
const 镬 = (variant, { 加 = [], ...o } = {}) => ({ wall: 'brick', roofTile: 'plastered', features: ['crenellated', ...加], variant, ...o }); // 青砖、白石脚、锅耳墙
const 楼 = 城.楼;
楼('zhenhai', '镇海楼', 'landmark', 24, 0, 8, 5, 5, { roof: 'hip', wall: 'plaster', roofTile: 'glazed', floorHeight: 2.4, variant: 1 });
楼('guangta', '光塔', 'landmark', 1, 0, 3, 3, 5, { roof: 'dome', wall: 'plaster', roofTile: 'plastered', features: ['belltower'], floorHeight: 2.4, variant: 0 });
楼('huaisheng', '怀圣寺', 'temple', 5, 0, 6, 5, 1, 镬(1, { roof: 'hip', roofTile: 'glazed' }));
楼('dazhai', null, 'house', 46, 0, 7, 7, 1, 镬(2));
// 濠畔街北边
楼('kezhan', '濠畔客栈', 'inn', 10, 13, 6, 4, 2, 镬(4, { floorHeight: 2.1, 加: ['sign'] }));
楼('sichou', '丝绸行', 'shop', 17, 13, 5, 4, 2, 镬(1, { floorHeight: 2.1 }));
楼('mitang', '米糖行', 'shop', 31, 13, 5, 4, 1, 镬(5, { floorHeight: 2.4, 加: ['sign'] }));
// 街南边，门朝江。锅耳对着江面的写成仓库、屋脊南北向
楼('tiepu', '佛山铁锅铺', 'shop', 1, 23, 5, 4, 1, 镬(2, { floorHeight: 2.4 }));
楼('cang-1', null, 'warehouse', 7, 22, 4, 5, 1, 镬(2, { ridge: 'z', floorHeight: 2.3 }));
楼('yanghang', '洋货行', 'warehouse', 13, 22, 5, 5, 1, 镬(6, { ridge: 'z', floorHeight: 2.5 }));
楼('haiguan', '粤海关', 'harbor', 29, 23, 5, 4, 1, 镬(3, { roof: 'hip', floorHeight: 2.4 }));
楼('cang-2', null, 'warehouse', 36, 22, 4, 5, 1, 镬(1, { ridge: 'z', floorHeight: 2.3 }));
楼('beidi', '北帝庙', 'temple', 46, 13, 7, 7, 1, 镬(11, { roofTile: 'glazed' }));

// ---------------- 船 ----------------
// 疍家的船：船头顶着滩，一条挨一条挤在跳板中间
for (const [i, [x, z]] of [[1.55, 36.2], [5.15, 36.6], [7.85, 36], [11.15, 36.3], [13.85, 36.8], [17.3, 36.2]].entries()) 城.船(`dan-${i + 1}`, x, z, 5.8, 1.9, 'sampan', { heading: 'z', label: '疍家的船' });
城.船('dan-7', 6.4, 41.4, 6, 1.9, 'sampan', { label: '疍家的船' }).船('dan-8', 13.6, 42, 6, 1.9, 'sampan', { label: '疍家的船' }).船('dan-9', 21.6, 35.2, 5.2, 1.8, 'sampan', { heading: 'z', label: '过江的渡船' }).船('hao-1', 43.5, 29, 5, 1.7, 'sampan', { heading: 'z', label: '玉带濠里的小船' }).船('hao-2', 2.8, 11.5, 5, 1.7, 'sampan', { label: '玉带濠里的小船' }).船('hao-3', 39.8, 11.5, 5.4, 1.8, 'sampan', { label: '玉带濠里的小船' });
城.船('fuchuan', 37, 38.6, 15, 4.8, 'junk', { label: '泉州来的福船' }).船('mi', 48.6, 42.2, 7, 2.2, 'fishing', { sails: 'set', label: '西江下来的米船' });

// ---------------- 摆设：占了的格子不许再放，撞上就报出来 ----------------
城.摆多('wall', [16, 17, 18, 19, 20, 21, 22, 23, 32, 33, 34, 35, 36, 37, 38, 39].map((x) => [x, 0])).摆多('tower', [[15, 0], [40, 0]]); // 越秀山上的城墙
城.摆多('balustrade', [22, 23, 24, 25, 30, 31, 32, 33].map((x) => [x, 6]).concat([42, 43, 44].flatMap((x) => [[x, 21], [x, 25]])).concat([10, 11, 12].flatMap((z) => [[25, z], [30, z]])));
const 格 = (x, z) => `${x},${z}`, 占 = new Set([...城.stairs, ...城.props.filter((p) => p.type !== 'boat')].map((s) => 格(s.x, s.z)));
for (const b of 城.buildings) {
  for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) 占.add(格(x, z));
  const 门 = b.x + Math.floor((b.w - 1) / 2), 空 = !b.name || b.kind === 'landmark' ? 2 : 4; for (let i = 0; i < 空; i++) for (const j of i < 2 ? [-1, 0, 1] : [0]) 占.add(格(门 + j, b.z + b.d + i));
}
for (const s of 城.stairs) for (const d of [-1, 1]) 占.add(格(s.x, s.z + d));
const 摆 = (type, 们, o = {}, 长 = 1) => { for (const [x, z, 外 = {}] of 们) { const 格们 = Array.from({ length: 长 }, (_, i) => [x + i, z]); if (格们.some(([a, b]) => 占.has(格(a, b)) || (城.地面[b]?.[a] ?? '~') === '~')) { console.warn(`没摆：${type} ${x},${z}`); continue; } for (const [a, b] of 格们) 占.add(格(a, b)); 城.摆(type, x, z, { ...o, ...外 }); } };
const 摊 = (们, 前缀) => { const 好 = 们.filter(([x, z]) => { const 行 = !占.has(格(x, z)) && !占.has(格(x + 1, z)); if (!行) console.warn(`没摆：摊子 ${x},${z}`); return 行; }); for (const [x, z] of 好) 占.add(格(x, z)).add(格(x + 1, z)); 城.摊们(好, 前缀); };
摊([[22, 17], [29, 17], [36, 17]], 'jie'); 摊([[19, 22], [21, 24]], 'xu'); 摊([[31, 31], [38, 31]], 'an');
// 树尽量种在水边、台下、北沿：背后没有人走的地方，才不挡人
const 榕 = 0, 竹 = 1, 荔枝 = 2, 蕉 = 5; // chinese 样式的树种；柑橘的图结红果，拿来当荔枝
摆('tree', [[22, 8], [33, 8], [0, 14], [53, 13], [43, 0]], { variant: 榕 });
摆('tree', [[12, 0], [14, 0], [41, 0], [45, 0]], { variant: 竹 });
摆('tree', [[18, 1], [36, 1], [47, 29], [49, 28], [51, 29], [53, 28], [2, 16], [38, 13], [45, 13]], { variant: 荔枝 });
摆('tree', [[16, 13], [23, 13], [36, 13], [11, 3], [45, 5], [53, 23], [31, 9], [41, 13]], { variant: 蕉 });
摆('lantern', [[9, 18], [16, 18], [24, 9], [32, 9], [40, 18], [12, 22], [28, 21], [21, 29], [29, 30], [37, 29], [24, 36], [6, 29], [9, 38], [46, 25], [52, 25], [4, 6], [23, 21]]);
// 铁锅铺门口一摞一摞的锅（没有铁锅的图，用黑缆桩和坛子顶着）
摆('jars', [[1, 27], [5, 28], [8, 29], [17, 30], [19, 25]]); 摆('bollard', [[1, 28], [5, 27], [6, 27], [6, 28], [0, 27]]);
摆('cargo-pile', [[12, 28], [18, 28], [34, 29], [35, 29], [28, 31], [22, 31]]);
摆('crate', [[36, 29]], { stack: 2 }); 摆('barrel', [[35, 17]]);
摆('bollard', [[23, 32], [28, 32]]); 摆('well', [[39, 16]]); 摆('handcart', [[14, 29], [27, 24, { rot: 90 }]]); 摆('spice-baskets', [[18, 25], [22, 26]]);
摆('net-rack', [[0, 30], [48, 30]], {}, 2); 摆('fish-rack', [[11, 30]], {}, 2); 摆('beached-canoe', [[50, 30]], {}, 3);
城.拉('yi-1', 'laundry-line', [3, 34], [9, 34], 2.1).拉('yi-2', 'laundry-line', [9, 36], [15, 36], 2.1).拉('yi-3', 'laundry-line', [15, 34], [19, 31], 2.1).拉('qi-1', 'bunting', [46, 25], [52, 25], 3.2);

// ---------------- 人 ----------------
城.泊(25, 38).生(25.5, 30.5);
城.信('xin-quanzhou', '泉州来的船主', 30, 29, 'min-gentry', { palette: 'plum' }).信('xin-batavia', '跑巴达维亚的唐船主', 22, 30, 'min-gentry', { palette: 'ochre' });
城.块('matou', '江边码头', ['quay', 'work'], [[20, 29, 22, 4]]).块('danjia', '疍家的滩', ['quay', 'residential', 'work'], [[1, 29, 18, 2], [3, 31, 1, 7], [9, 31, 1, 7], [15, 31, 1, 7]]).块('haopan', '濠畔街', ['street', 'market'], [[2, 18, 37, 3], [22, 17, 2, 1]])
  .块('xuchang', '墟场', ['plaza', 'market'], [[18, 22, 10, 5]]).块('shanlu', '山脚下的濠边路', ['garden', 'street'], [[12, 9, 28, 1], [26, 10, 4, 4]]).块('huaishengqian', '怀圣寺门前', ['religious'], [[5, 5, 6, 3]]).块('caidi', '菜地', ['garden', 'work'], [[1, 13, 4, 3]])
  .块('miaoqian', '北帝庙前', ['plaza', 'religious'], [[46, 21, 7, 4]]).块('jiangbian', '江边的路', ['street'], [[2, 27, 38, 2]]);
城.点('bu', 'work', '补渔网', 2, 30).点('shao', 'work', '生火煮饭', 10, 30).点('chu', 'work', '锄菜', 2, 14).点('shou', 'guard', '守海关', 34, 28).点('bai', 'pray', '拜北帝', 49, 22, { facing: 'up' }).点('kan', 'look-out', '看江上的船', 26, 37).点('kan-2', 'look-out', '抬头看五层楼', 27, 13, { facing: 'up' }).点('shui', 'fetch-water', '打水', 38, 18);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 干 = (zone) => [{ when: '*', do: 'work', zone }], 搬 = (from, to, item) => [{ when: 'day', do: 'carry', from, to, item }, 逛('matou')], 巡 = (zone) => [{ when: '*', do: 'patrol', zone }];
城.群('tiao-1', 'min-porter', 'matou', 数(1, 2, 1, 0), 搬('door:mitang', 'zone:matou', 'sack')).群('tiao-2', 'min-porter', 'matou', 数(1, 1, 1, 0), 搬('prop:fuchuan', 'door:yanghang', 'crate'))
  .群('chuanniang', 'min-woman', 'danjia', 数(1, 2, 1, 0), 干('danjia')).群('chuanhai', 'min-child', 'danjia', 数(0, 1, 1, 0)).群('chuanjia', 'min-sailor', 'danjia', 数(1, 1, 1, 1))
  .群('fan-1', 'min-vendor', 'haopan', 数(1, 3, 1, 0), 干('haopan')).群('fan-2', 'min-vendor', 'xuchang', 数(0, 2, 1, 0), 干('xuchang')).群('fan-3', 'min-vendor', 'matou', 数(0, 1, 1, 0), 干('matou'))
  .群('jie-1', 'min-townsman', 'haopan', 数(1, 1, 1, 0)).群('jie-2', 'min-woman', 'haopan', 数(0, 1, 1, 0)).群('hai', 'min-child', 'shanlu', 数(0, 1, 0, 0)).群('shang', 'min-gentry', 'haopan', 数(0, 1, 1, 0))
  .群('xiangke', 'min-woman', 'miaoqian', 数(1, 1, 0, 0)).群('libai', 'min-townsman', 'huaishengqian', 数(1, 1, 1, 0)).群('nong', 'min-townsman', 'caidi', 数(1, 1, 0, 0), 干('caidi')).群('chai', 'min-runner', 'jiangbian', 数(0, 1, 1, 0), 巡('jiangbian')).群('geng', 'min-watchman', 'haopan', 数(0, 0, 1, 2), 巡('haopan')).群('gou', 'dog', 'danjia', 数(1, 1, 1, 1)).群('ou', 'gull', 'matou', 数(1, 1, 0, 0));

// ---------------- 自己先数一遍：样样要少于台湾府 ----------------
const 灯 = 城.props.filter((p) => p.type === 'lantern').length, 人数 = (时) => 城.population.reduce((和, 群) => 和 + 群.count[时], 0);
console.log(`面积 ${宽 * 深}，楼 ${城.buildings.length}，摆设 ${城.props.length}，灯 ${灯}，人 黎明${人数('dawn')} 白天${人数('day')} 黄昏${人数('dusk')} 夜里${人数('night')}`);
for (const [样, 几, 少, 多] of [['面积', 宽 * 深, 2400, 2550], ['楼', 城.buildings.length, 13, 14], ['摆设', 城.props.length, 125, 135], ['灯', 灯, 16, 18], ['白天的人', 人数('day'), 20, 23]]) if (几 < 少 || 几 > 多) console.warn(`${样} ${几} 不在 ${少}–${多} 里`);
城.写();
