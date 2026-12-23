// 哥本哈根（1700 年前后）：海峡口上的王城，丹麦-挪威的中心。运行：node tools/zaocheng/cheng/copenhagen.mjs
import { 开城, 数 } from '../ku.mjs';

const 宽 = 74, 深 = 64, 岸 = 48, 底 = 4;
const 城 = 开城({
  id: 'copenhagen', 名: '哥本哈根', 样式: 'northern', 宽, 深, 底, 地: 'c', 边: { south: 'water' },
  说明:
    '1700 年前后的哥本哈根（合成布局，凭一般知识），画的是春天，夏天那场炮击还没有来。图的南 = 真实的东，也就是内港。西边是王宫岛，运河围着：老城堡和它的蓝塔、长长的交易所（顶上是四条龙尾巴绞成的尖塔，这里只画成一根细尖塔）、王家军械库和铸炮场。东边是 1670 年代新挖的运河“新港”，运河头上是国王新广场和夏洛滕堡宫。北边是圆塔、三一教堂和圣母教堂，都在老城里。为了好玩挪过、缩过的：圆塔真的紧贴着三一教堂，教堂真的比这里长；铸炮场真的在国王新广场边上，拉到了军械库旁；对岸的克里斯蒂安港、海军的船坞岛、绕城的土堡和城门都没有画。',
});

// ---------------- 地 ----------------
城.铺(0, 岸, 宽, 深 - 岸, '~').铺(0, 42, 宽, 6, 'Q');
城.铺(0, 18, 36, 4, '~').铺(32, 18, 4, 30, '~'); // 王宫岛的运河
城.铺(56, 21, 5, 27, '~').铺(54, 21, 2, 21, 'Q').铺(61, 21, 2, 21, 'Q'); // 新港
城.铺(12, 7, 34, 3, 'f').铺(1, 13, 54, 5, 'b').铺(47, 10, 26, 11, 'f').铺(57, 12, 10, 6, 'p'); // 教堂前、高街、国王新广场
城.铺(2, 29, 28, 6, 'f').铺(4, 30, 8, 4, 'p'); // 城堡前
城.铺(0, 0, 1, 18, 'g').铺(73, 0, 1, 42, 'g').铺(0, 22, 1, 20, 'g').铺(59, 0, 14, 3, 'g');
城.铺(44, 岸, 3, 9, 'Q').铺(12, 岸, 3, 6, 'Q');
城.铺(0, 33, 9, 2, '~').铺(11, 33, 21, 2, '~'); // 交易所背后的小运河
// 桥：当中高两级，两边石栏
const 桥 = (x, z, w, d, 向) => { 城.铺(x, z, w, d, 'f'); const 长 = 向 === 'x' ? w : d; for (let i = 0; i < 长; i++) { const 级 = 底 + Math.min(i + 1, 长 - i, 2); 向 === 'x' ? 城.抬(x + i, z, 1, d, 级).摆('balustrade', x + i, z) : 城.抬(x, z + i, w, 1, 级).摆('balustrade', x, z + i).摆('balustrade', x + w - 1, z + i); } };
桥(15, 18, 5, 4, 'z'); 桥(16, 33, 4, 2, 'z'); 桥(32, 43, 4, 4, 'x'); 桥(32, 29, 4, 4, 'x'); 桥(56, 42, 5, 4, 'x');

// ---------------- 楼 ----------------
const 泥 = (variant, o = {}) => ({ wall: 'plaster', floorHeight: 2.1, variant, ...o }), 砖 = (variant, o = {}) => ({ wall: 'brick', floorHeight: 2.1, variant, ...o }), 公 = { roof: 'hip', roofTile: 'slate', wall: 'brick', floorHeight: 2.6 };
// 老城
城.一排('bei', 0, [[2, 4, 4, 2, 砖(5)], [6, 4, 4, 2, 泥(8)]]);
城.楼('yuanta', '圆塔', 'landmark', 13, 1, 4, 4, 5, { roof: 'flat', roofTile: 'slate', wall: 'brick', floorHeight: 2.2, features: ['crenellated'], variant: 3 });
城.楼('sanyi', '三一教堂', 'temple', 18, 0, 8, 7, 1, { wall: 'brick', floorHeight: 4.4, variant: 0 });
城.楼('shengmu', '圣母教堂', 'temple', 33, 0, 8, 7, 1, { wall: 'brick', roofTile: 'plastered', floorHeight: 4.6, variant: 1 });
城.楼('muta', '圣母教堂尖塔', 'landmark', 41, 1, 3, 3, 6, { roof: 'flat', roofTile: 'plastered', wall: 'brick', floorHeight: 2.6, features: ['belltower'], variant: 2 });
城.一排('gao', 0, [[28, 4, 4, 2, 泥(5)], [47, 4, 4, 2, 砖(2)], [52, 5, 4, 2, 泥(6)]]);
城.楼('buhang', '呢绒布行', 'shop', 3, 9, 5, 4, 1, 泥(9, { floorHeight: 2.6 }));
城.楼('yancao', '烟草铺', 'shop', 10, 9, 4, 4, 1, 砖(13, { floorHeight: 2.6 }));
城.楼('tongtie', '铜铁行', 'shop', 26, 9, 5, 4, 1, 砖(1, { floorHeight: 2.6, features: ['chimney'] }));
城.楼('hupo', '琥珀铺', 'shop', 44, 9, 4, 4, 1, 泥(3, { floorHeight: 2.6 }));
城.楼('xialuo', '夏洛滕堡宫', 'palace', 60, 0, 12, 6, 2, { ...公, roofTile: 'slate', floorHeight: 2.5, variant: 0 });
// 王宫岛
城.楼('chengbao', '哥本哈根城堡', 'palace', 2, 24, 10, 4, 2, { roof: 'hip', roofTile: 'terracotta', wall: 'whitewash', floorHeight: 2.3, variant: 1 });
城.楼('lanta', '蓝塔', 'landmark', 22, 22, 3, 3, 4, { roof: 'flat', roofTile: 'plastered', wall: 'plaster', floorHeight: 2, features: ['belltower'], variant: 2 });
城.楼('longta', '交易所的龙塔', 'landmark', 9, 33, 2, 2, 5, { door: 'north', roof: 'flat', roofTile: 'plastered', wall: 'brick', floorHeight: 2.2, features: ['belltower'], variant: 3 });
城.楼('jiaoyi', '交易所洋货', 'guild', 4, 35, 11, 4, 1, { roof: 'gable', roofTile: 'plastered', wall: 'brick', floorHeight: 2.6, features: ['arcade'], variant: 4 });
城.楼('paochang', '王家铸炮场', 'guild', 21, 35, 8, 4, 1, { wall: 'brick', roofTile: 'slate', floorHeight: 2.7, features: ['chimney'], variant: 2 });
// 运河中间的街区
城.一排('zhong', 25, [[37, 4, 4, 1, 砖(9, { floorHeight: 2.6 })], [41, 4, 4, 1, 泥(12, { floorHeight: 2.6 })], [47, 4, 4, 1, 泥(7, { floorHeight: 2.6 })]]);
城.楼('liangtang', '粮糖仓', 'warehouse', 37, 35, 5, 5, 1, 砖(5, { floorHeight: 3 }));
城.楼('kezhan', '天鹅客栈', 'inn', 45, 35, 6, 4, 1, 泥(4, { roof: 'hip', floorHeight: 2.7 }));
// 新港东岸
城.一排('xin', 24, [[63, 4, 4, 1, 泥(1, { floorHeight: 2.6 })], [67, 4, 4, 1, 泥(14, { floorHeight: 2.6 })]]);
城.楼('jiuguan', '船锚酒馆', 'tavern', 63, 33, 4, 4, 1, 泥(11, { floorHeight: 2.7 }));
城.楼('muliao', '挪威木料场', 'shipyard', 67, 37, 6, 4, 1, { wall: 'timber', floorHeight: 2.6, variant: 0 });

// ---------------- 船 ----------------
城.船('jun-1', 20, 59, 20, 6, 'indiaman', { label: '海军的大船' }).船('shang-1', 59, 59.5, 16, 4.8, 'fluyt', { label: '去南特装酒的商船' }).船('nuowei', 5.6, 53, 7, 2.2, 'kaag', { label: '卑尔根来的小船' })
  .船('pu-1', 36, 53, 11, 3.4, 'fluyt', { sails: 'set', label: '柯尼斯堡来的粮船' }).船('xin-1', 58.4, 27, 9, 2.4, 'kaag', { heading: 'z' }).船('xin-2', 58.4, 36.5, 8, 2.2, 'kaag', { heading: 'z' })
  .船('yun-1', 6, 20, 7, 2, 'skiff').船('yun-2', 26, 20, 7, 2, 'kaag').船('yun-3', 34, 38, 6, 1.8, 'skiff', { heading: 'z' }).船('yun-4', 34, 25, 5, 1.6, 'skiff', { heading: 'z' }).船('ting-1', 48.4, 51, 5, 1.6, 'skiff', { heading: 'z' }).船('ting-2', 17, 50.4, 5, 1.6, 'skiff').船('yu-1', 68, 51.6, 7, 2.2, 'fishing').船('ting-3', 70, 62, 5, 1.6, 'skiff');

// ---------------- 摆设 ----------------
城.摊们([[49, 15, 'red'], [53, 18, 'blue'], [50, 19, 'green'], [69, 13, 'red'], [70, 17, 'blue']], 'guang').摊们([[18, 9, 'green'], [31, 9, 'red'], [40, 9, 'blue']], 'jiao').摊们([[16, 31, 'red'], [22, 30, 'blue']], 'bao').摊们([[51, 43, 'green'], [52, 45, 'red']], 'an');
城.摆('fountain', 61, 14, { id: 'penquan', label: '国王新广场的水池' }).摆('well', 25, 8).摆('well', 44, 31).摆('well', 27, 31);
城.摆多('cannon', [[30, 38], [30, 40], [20, 37], [1, 44], [1, 46], [2, 35], [30, 35]]);
城.摆多('tree', [[59, 1], [61, 9], [71, 7], [70, 9], [58, 4], [58, 7], [72, 11], [72, 19], [1, 8], [1, 3], [11, 1], [46, 1]], { variant: 1 }).摆多('tree', [[60, 7], [59, 9], [58, 2], [10, 6], [27, 5], [45, 5], [1, 24], [1, 32], [14, 25], [19, 25], [28, 23]], { variant: 0 }).摆多('tree', [[62, 7], [69, 9], [69, 7]], { variant: 3 });
城.摆多('tree', [[55, 11], [62, 19], [53, 22], [72, 31]], { variant: 0 });
城.摆多('lantern', [[2, 8], [12, 8], [17, 7], [28, 7], [34, 8], [45, 8], [2, 16], [9, 17], [21, 17], [25, 15], [36, 17], [40, 15], [48, 15], [55, 14], [67, 11], [72, 15], [70, 20], [3, 29], [15, 29], [20, 29], [29, 32], [18, 40], [2, 43], [10, 47], [20, 43], [30, 47], [38, 47], [43, 43], [50, 47], [54, 27], [54, 35], [62, 30], [62, 38], [46, 30], [36, 31], [54, 47], [65, 47], [72, 43], [46, 55]]);
城.摆多('bollard', [[4, 47], [8, 47], [17, 47], [22, 47], [26, 47], [40, 47], [48, 47], [63, 47], [67, 47], [55, 24], [55, 31], [55, 38], [61, 25], [61, 33], [61, 39], [44, 52], [12, 52], [37, 47]]);
城.摆多('cargo-pile', [[38, 43], [39, 43], [40, 44], [39, 44], [41, 46], [40, 46], [2, 44], [2, 45], [2, 46], [71, 44], [71, 45], [43, 39], [53, 36]]);
城.摆多('barrel', [[43, 36], [43, 37], [53, 41], [54, 43], [51, 42], [17, 45], [18, 45], [62, 34], [68, 34], [69, 34], [69, 35], [53, 28], [31, 7], [32, 12], [9, 12], [49, 12]]);
城.摆多('crate', [[41, 43], [5, 46], [67, 46], [20, 39], [29, 39], [53, 37], [33, 12], [2, 12], [15, 12]], { stack: 2 }).摆多('crate', [[42, 44], [6, 46], [65, 46], [19, 41], [36, 39], [52, 27], [43, 12], [21, 12]]);
城.摆多('jars', [[43, 10], [43, 38], [51, 37], [46, 27], [25, 10], [62, 25], [71, 33]]).摆多('spice-baskets', [[51, 17], [39, 11], [34, 11], [24, 31], [41, 41], [71, 13]]);
城.摆多('handcart', [[23, 15], [42, 16], [54, 41], [12, 44], [62, 41], [51, 40], [7, 17]]).摆('treadwheel-crane', 28, 43).摆('treadwheel-crane', 64, 43).摆('rope-anchor', 24, 45).摆('rope-anchor', 62, 46).摆('net-rack', 70, 46).摆('fish-rack', 47, 46);
城.拉('qi-1', 'bunting', [50, 17], [58, 17], 3.2).拉('qi-2', 'bunting', [18, 16], [26, 16], 3.2).拉('yi-1', 'laundry-line', [64, 30], [69, 30], 2.4).拉('yi-2', 'laundry-line', [39, 31], [43, 31], 2.4).拉('yi-3', 'laundry-line', [3, 5], [8, 5], 2.4);
const 火 = (id, building, t, h = 2) => 城.props.push({ id, type: 'wall-torch', attach: { building, side: 'south', t, h } });
火('huo-1', 'jiaoyi', 0.1); 火('huo-2', 'jiaoyi', 0.9); 火('huo-3', 'paochang', 0.1); 火('huo-4', 'chengbao', 0.3, 2.2); 火('huo-5', 'chengbao', 0.7, 2.2); 火('huo-6', 'xialuo', 0.3, 2.2); 火('huo-7', 'xialuo', 0.7, 2.2);

// ---------------- 人 ----------------
城.泊(45, 56).生(45.5, 41.5);
城.信('xin-bergen', '卑尔根来的船主', 42, 46, 'nl-sailor').信('xin-danzig', '但泽来的粮商', 49, 46, 'nl-gentleman', { palette: 'plum' }).信('xin-gothenburg', '哥德堡来的铁商', 53, 45, 'nl-gentleman', { palette: 'teal' }).信('xin-konigsberg', '柯尼斯堡来的琥珀客', 38, 45, 'nl-townsman', { palette: 'olive' }).信('xin-nantes', '南特来的酒商', 65, 45, 'nl-gentleman', { palette: 'ochre' });
城.块('matou', '内港码头', ['quay', 'work'], [[37, 42, 18, 6]]).块('daoan', '王宫岛码头', ['quay', 'work', 'military'], [[1, 42, 30, 5]]).块('xingang-x', '新港西岸', ['quay', 'market'], [[52, 22, 3, 19]]).块('xingang-d', '新港东岸', ['quay', 'residential'], [[62, 29, 10, 3], [61, 22, 2, 20]])
  .块('guangchang', '国王新广场', ['plaza', 'market'], [[47, 11, 25, 9]]).块('gaojie', '高街', ['street', 'market'], [[2, 13, 45, 5]]).块('jiaotang', '教堂街', ['street', 'religious', 'plaza'], [[12, 7, 34, 3]]).块('baoqian', '城堡前', ['official', 'plaza'], [[3, 29, 27, 6]]).块('jiequ', '街区', ['street', 'residential'], [[37, 30, 15, 4], [37, 19, 16, 5]]).块('muchang', '木料场', ['work', 'shipyard'], [[63, 42, 10, 5]]);
城.点('pao-1', 'work', '磨炮膛', 23, 42).点('pao-2', 'work', '量炮口', 26, 42).点('jiao', 'work', '踩吊车', 28, 45).点('jiao-2', 'work', '吊木料', 66, 44).点('shui-1', 'fetch-water', '打水', 25, 9).点('shui-2', 'fetch-water', '打水', 44, 32).点('dao', 'pray', '圣母教堂前祷告', 36, 9).点('shou-1', 'guard', '守城堡', 5, 30).点('shou-2', 'guard', '守城堡', 9, 30).点('kan', 'look-out', '看圆塔上观星的人', 15, 7).点('mai', 'work', '算账', 12, 42);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 卖 = (zone) => [{ when: '*', do: 'work', zone }], 巡 = (zone) => [{ when: '*', do: 'patrol', zone }];
城.群('fu-1', 'nl-porter', 'matou', 数(2, 5, 2, 0), [{ when: 'day', do: 'carry', from: 'zone:matou', to: 'door:liangtang', item: 'sack' }, 逛('matou')]).群('fu-2', 'nl-porter', 'daoan', 数(1, 4, 2, 0), 干('daoan')).群('fu-3', 'nl-porter', 'muchang', 数(1, 4, 1, 0), 干('muchang'))
  .群('shui-1', 'nl-sailor', 'matou', 数(2, 3, 3, 2)).群('shui-2', 'nl-sailor', 'xingang-d', 数(1, 5, 5, 2)).群('shui-3', 'nl-sailor', 'daoan', 数(1, 4, 2, 1))
  .群('fan-1', 'nl-vendor', 'guangchang', 数(1, 5, 3, 0), 卖('guangchang')).群('fan-2', 'nl-vendor', 'jiaotang', 数(1, 3, 2, 0), 卖('jiaotang')).群('fan-3', 'nl-vendor', 'matou', 数(0, 2, 1, 0), 卖('matou')).群('fan-4', 'nl-vendor', 'baoqian', 数(0, 2, 1, 0), 卖('baoqian'))
  .群('shen-1', 'nl-gentleman', 'baoqian', 数(1, 5, 2, 0), 聊('baoqian')).群('shen-2', 'nl-gentleman', 'guangchang', 数(0, 4, 3, 0)).群('shen-3', 'nl-gentleman', 'daoan', 数(0, 3, 1, 0))
  .群('nv-1', 'nl-woman', 'gaojie', 数(1, 5, 3, 0)).群('nv-2', 'nl-woman', 'guangchang', 数(1, 4, 2, 0)).群('nv-3', 'nl-woman', 'jiequ', 数(1, 3, 1, 0)).群('min-1', 'nl-townsman', 'gaojie', 数(2, 5, 4, 1)).群('min-2', 'nl-townsman', 'jiequ', 数(1, 3, 2, 0)).群('min-3', 'nl-townsman', 'xingang-x', 数(1, 3, 2, 0))
  .群('hai-1', 'nl-child', 'jiaotang', 数(0, 3, 1, 0)).群('hai-2', 'nl-child', 'xingang-d', 数(0, 2, 1, 0)).群('bing', 'watchman', 'baoqian', 数(1, 1, 1, 2), 巡('baoqian')).群('geng', 'watchman', 'gaojie', 数(0, 0, 1, 1), 巡('gaojie')).群('gou', 'dog', 'matou', 数(1, 1, 1, 1)).群('ge', 'pigeon', 'guangchang', 数(2, 3, 1, 0)).群('ou', 'gull', 'matou', 数(2, 3, 1, 0));
城.写();
