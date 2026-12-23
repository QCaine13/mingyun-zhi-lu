// 里加（1700 年前后）：道加瓦河口的城，桅木和黑麦从上游漂下来。运行：node tools/zaocheng/cheng/riga.mjs
// 瑞典势力的远港，处处要比哥德堡再小一圈：图 58×52（tests/shili.test.ts 会量）。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 58, 深 = 52, 岸 = 38, 底 = 4;
const 城 = 开城({
  id: 'riga', 名: '里加', 样式: 'northern', 宽, 深, 底, 地: 'c', 边: { south: 'water' },
  说明:
    '1700 年前后的里加（合成布局，凭一般知识）。那时归瑞典，1700 年 2 月萨克森军已经打到道加瓦河口，所以码头上架着炮。图的南 = 道加瓦河。北边从西到东：里加城堡、大教堂、圣彼得教堂和它又高又尖的木塔；市政厅广场上的花山墙砖楼是黑头兄弟会，未成家的外国商人的会所。东头是木场，桅木从上游漂下来，在这里削好装船。为了好玩挪过、缩过的：里加城堡真的在河边；绕城的墙和棱堡只画了东头一小截和圆圆的火药塔；浮桥 1701 年才搭，这里没有。真实的里加当时比哥德堡大得多，这里按“越远越寻常”画小了。',
});

// ---------------- 地 ----------------
城.铺(0, 岸, 宽, 深 - 岸, '~').铺(0, 32, 宽, 6, 'Q');
城.铺(0, 0, 1, 32, 'g').铺(57, 0, 1, 32, 'g').铺(48, 0, 9, 8, 'g').铺(0, 0, 11, 2, 'g');
城.铺(2, 9, 46, 3, 'f').铺(17, 18, 19, 7, 'f').铺(23, 19, 7, 5, 'p').铺(1, 18, 15, 3, 'b').铺(37, 18, 19, 3, 'b'); // 教堂前、市政厅广场、东西街
城.铺(48, 24, 9, 8, 'e').铺(27, 岸, 3, 8, 'Q').铺(48, 岸, 3, 5, 'Q');

// ---------------- 楼 ----------------
const 砖 = (variant, o = {}) => ({ wall: 'brick', floorHeight: 2.4, variant, ...o }), 泥 = (variant, o = {}) => 砖(variant, { wall: 'plaster', ...o }), 木 = (variant, o = {}) => 砖(variant, { wall: 'timber', ...o });
城.楼('chengbao', '里加城堡', 'landmark', 2, 1, 8, 5, 2, { roof: 'flat', roofTile: 'terracotta', wall: 'whitewash', floorHeight: 2.4, features: ['crenellated'], variant: 1 });
城.楼('dajiaotang', '里加大教堂', 'temple', 14, 0, 9, 8, 1, 砖(0, { floorHeight: 4.4, features: ['belltower'] }));
城.楼('bide', '圣彼得教堂', 'temple', 32, 0, 7, 7, 1, 砖(2, { floorHeight: 4.6 }));
城.楼('bideta', '圣彼得教堂的木塔', 'landmark', 39, 1, 3, 3, 6, { roof: 'flat', roofTile: 'plastered', wall: 'brick', floorHeight: 3, features: ['belltower'], variant: 0 });
城.楼('huoyao', '火药塔', 'landmark', 51, 1, 4, 4, 3, { roof: 'flat', roofTile: 'terracotta', wall: 'brick', floorHeight: 2.6, features: ['crenellated'], variant: 2 });
城.楼('buhang', '羊毛布行', 'shop', 2, 13, 5, 4, 1, 泥(5));
城.楼('xi-1', null, 'house', 9, 14, 4, 4, 1, 砖(3));
城.楼('heitou', '黑头兄弟会', 'guild', 24, 13, 6, 4, 1, 砖(0, { floorHeight: 3.4, features: ['arcade'] }));
城.楼('shizheng', '市政厅', 'palace', 17, 26, 8, 4, 1, { roof: 'hip', roofTile: 'slate', wall: 'plaster', floorHeight: 2.6, variant: 2 });
城.楼('tiepu', '铁匠铺', 'shop', 36, 13, 5, 4, 1, 木(1, { features: ['chimney'] }));
城.楼('dong-1', null, 'house', 45, 14, 4, 4, 1, 泥(8));
城.楼('liangcang', '黑麦仓', 'warehouse', 3, 26, 5, 4, 1, 砖(4, { floorHeight: 2.6 }));
城.楼('kezhan', '公猫客栈', 'inn', 28, 26, 5, 4, 1, 泥(4, { roof: 'hip', floorHeight: 2.7 }));
城.楼('jiuguan', '桅木酒馆', 'tavern', 36, 25, 4, 4, 1, 木(2));
城.楼('dong-2', null, 'house', 42, 24, 4, 4, 1, 泥(10));
城.楼('pimu', '皮木仓', 'shipyard', 48, 24, 8, 4, 1, 木(1, { floorHeight: 2.7 }));

// ---------------- 船 ----------------
城.船('he', 13, 46, 16, 4.8, 'fluyt', { label: '来装桅木的荷兰船' }).船('rui', 41, 47.4, 13, 3.9, 'fluyt', { label: '斯德哥尔摩来的铁船' }).船('pai-1', 55, 43, 7, 2, 'skiff', { heading: 'z', label: '赶木排的小船' }).船('yu-1', 5, 40, 7, 2.2, 'fishing').船('ting-1', 24.6, 42, 5, 1.6, 'skiff', { heading: 'z' }).船('ting-2', 36, 40, 5, 1.6, 'skiff').船('he-1', 28, 50, 8, 2.4, 'kaag', { sails: 'set', label: '上游下来的粮船' });

// ---------------- 摆设 ----------------
城.摊们([[18, 21, 'red'], [21, 23, 'blue'], [32, 21, 'green'], [31, 23, 'red']], 'shi').摊们([[14, 34, 'green'], [39, 34, 'blue']], 'an');
城.摆('well', 26, 21).摆('well', 8, 20).摆('treadwheel-crane', 46, 33).摆多('cannon', [[3, 36], [11, 36], [15, 36], [54, 7], [52, 7]]).摆多('wall', [[50, 1], [50, 2], [55, 1], [55, 2], [55, 3], [55, 4], [55, 5], [55, 6]]);
城.摆多('tree', [[49, 1], [56, 11], [49, 11], [56, 15], [48, 5], [1, 0], [56, 2], [10, 1]], { variant: 3 }).摆多('tree', [[49, 8], [54, 12], [51, 14], [12, 2], [25, 2], [29, 3], [45, 2]], { variant: 1 }).摆多('tree', [[16, 19], [42, 21], [1, 22], [16, 24], [27, 24], [46, 22], [56, 22]], { variant: 0 });
城.摆多('lantern', [[3, 10], [12, 9], [24, 9], [30, 9], [44, 9], [2, 20], [15, 18], [16, 22], [36, 23], [38, 21], [47, 20], [54, 20], [2, 29], [9, 29], [26, 30], [38, 30], [46, 29], [2, 33], [12, 37], [24, 37], [33, 37], [43, 37], [56, 33], [29, 44]]);
城.摆多('bollard', [[14, 37], [18, 37], [22, 37], [35, 37], [39, 37], [46, 37], [53, 37], [27, 42], [50, 41]]);
城.摆多('cargo-pile', [[5, 33], [6, 33], [5, 34], [10, 34], [42, 34], [51, 34], [52, 34], [53, 35]]).摆多('barrel', [[9, 26], [9, 27], [41, 27], [41, 28], [26, 27], [34, 28], [47, 25], [44, 17], [20, 34], [21, 34]]);
城.摆多('crate', [[15, 25], [15, 26], [46, 28], [49, 34], [31, 14], [18, 35]]).摆多('crate', [[2, 26], [2, 27], [48, 33], [11, 33]], { stack: 2 }).摆多('jars', [[7, 16], [14, 16], [27, 29], [47, 27]]).摆多('spice-baskets', [[34, 23], [23, 24], [40, 35], [15, 35]]).摆多('handcart', [[12, 19], [44, 19], [22, 32], [36, 32], [54, 30]]);
城.摆('net-rack', 7, 35).摆('fish-rack', 36, 35).摆('rope-anchor', 32, 34).摆('beached-canoe', 53, 32);
城.拉('qi-1', 'bunting', [21, 19], [30, 19], 3.2).拉('yi-1', 'laundry-line', [9, 22], [14, 22], 2.4).拉('yi-2', 'laundry-line', [40, 22], [45, 22], 2.4);
const 火 = (id, building, t, h = 2) => 城.props.push({ id, type: 'wall-torch', attach: { building, side: 'south', t, h } });
火('huo-1', 'chengbao', 0.2); 火('huo-2', 'heitou', 0.1, 2.2); 火('huo-3', 'kezhan', 0.08);

// ---------------- 人 ----------------
城.泊(28, 44).生(28.5, 34.5);
城.信('xin-stockholm', '斯德哥尔摩来的军需官', 25, 35, 'nl-gentleman', { palette: 'teal' }).信('xin-amsterdam', '来挑桅木的荷兰商人', 32, 36, 'nl-gentleman', { palette: 'plum' });
城.块('matou-x', '麦码头', ['quay', 'work'], [[2, 32, 22, 5]]).块('matou-d', '木码头', ['quay', 'work'], [[33, 32, 23, 5]]).块('guangchang', '市政厅广场', ['plaza', 'market', 'official'], [[17, 18, 19, 7]]).块('xijie', '西街', ['street', 'residential'], [[2, 18, 14, 3]]).块('dongjie', '东街', ['street', 'residential'], [[37, 18, 18, 3]]).块('jiaotang', '教堂街', ['street', 'religious'], [[3, 9, 44, 3]]).块('muchang', '木场', ['work', 'shipyard'], [[47, 28, 9, 4]]);
城.点('m-1', 'work', '削桅木', 49, 30).点('m-2', 'work', '量桅木', 52, 30).点('jiao', 'work', '踩吊车', 46, 35).点('mai', 'work', '称黑麦', 5, 30).点('shui', 'fetch-water', '打水', 26, 22).点('shui-2', 'fetch-water', '打水', 8, 21).点('dao', 'pray', '圣彼得教堂前祷告', 35, 9).点('shou', 'guard', '守城堡', 6, 9).点('kan', 'look-out', '望河口的动静', 4, 36);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 卖 = (zone) => [{ when: '*', do: 'work', zone }], 巡 = (zone) => [{ when: '*', do: 'patrol', zone }];
城.群('fu-1', 'nl-porter', 'matou-x', 数(1, 4, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:matou-x', to: 'door:liangcang', item: 'sack' }, 逛('matou-x')]).群('fu-2', 'nl-porter', 'muchang', 数(1, 3, 1, 0), 干('muchang')).群('shui-1', 'nl-sailor', 'matou-d', 数(1, 4, 3, 1))
  .群('fan-1', 'nl-vendor', 'guangchang', 数(1, 4, 2, 0), 卖('guangchang')).群('shen-1', 'nl-gentleman', 'guangchang', 数(0, 4, 2, 0)).群('nv-1', 'nl-woman', 'guangchang', 数(1, 3, 1, 0)).群('nv-2', 'nl-woman', 'xijie', 数(1, 2, 1, 0)).群('nv-3', 'nl-woman', 'jiaotang', 数(1, 2, 1, 0))
  .群('min-1', 'nl-townsman', 'xijie', 数(1, 3, 2, 0)).群('min-2', 'nl-townsman', 'dongjie', 数(1, 3, 2, 1)).群('hai', 'nl-child', 'dongjie', 数(0, 2, 1, 0)).群('bing-1', 'watchman', 'jiaotang', 数(1, 2, 1, 1), 巡('jiaotang')).群('bing-2', 'watchman', 'matou-x', 数(1, 2, 1, 1), 巡('matou-x')).群('gou', 'dog', 'xijie', 数(1, 1, 1, 0)).群('ou', 'gull', 'matou-d', 数(1, 2, 0, 0));
城.写();
