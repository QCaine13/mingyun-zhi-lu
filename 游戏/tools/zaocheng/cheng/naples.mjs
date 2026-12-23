// 那不勒斯（1700 年前后）：西班牙总督的城，海边一座圆塔石头堡，坡上一座山堡。运行：node tools/zaocheng/cheng/naples.mjs
// 意大利诸邦的远港，处处比热那亚再小一圈：图 56×48，楼 17 栋（tests/shili.test.ts 会量）。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 56, 深 = 48, 岸 = 36;
const 城 = 开城({
  id: 'naples', 名: '那不勒斯', 样式: 'italian', 宽, 深, 底: 4, 地: 'c', 边: { south: 'water' },
  说明:
    '1700 年前后的那不勒斯（合成布局，凭一般知识）。图的南 = 真实的南：南边是海湾。那时归西班牙国王，由总督管，所以挂西班牙的旗。西边是新堡，真的是五座粗圆塔，这里画了四座；西北坡上的圣埃尔莫堡和修道院真的高得多；中间是彩瓦圆顶的教堂和集市；东边伸出去的是大防波堤，尽头是灯塔。真的那不勒斯 1700 年是二三十万人的大城，这里按“离里窝那远，开局就小”的规矩缩成了一个小港；维苏威火山在东南方海湾对面，这张图照不到，没有画；圣卡洛歌剧院比 1700 年晚，没有画。',
});

// ---------------- 地 ----------------
城.铺(0, 岸, 宽, 深 - 岸, '~');
城.铺(2, 30, 52, 6, 'Q').铺(0, 30, 2, 6, 's').铺(54, 30, 2, 6, 's');
城.铺(26, 岸, 3, 7, 'Q').铺(44, 岸, 3, 8, 'Q').铺(44, 41, 9, 4, 'Q'); // 栈桥、大防波堤
城.铺(20, 14, 19, 6, 'f').铺(24, 15, 11, 4, 'b'); // 集市广场
城.铺(0, 0, 17, 11, 'g').抬(0, 0, 17, 11, 10).铺(4, 7, 12, 4, 'e'); // 西北的山坡
const 上 = (x, n, z, 级) => { for (let i = 0; i < n; i++) 城.铺(x + i, z, 1, 1, 'f').抬(x + i, z, 1, 1, 级).阶(x + i, z, { height: 级 === 4 ? 1 : 0.5 }); };
上(11, 3, 10, 8); 上(11, 3, 11, 4);
for (let z = 0; z < 30; z++) 城.铺(0, z, 1, 1, 'g').抬(0, z, 1, 1, Math.max(4, 12 - Math.floor(z / 2))).铺(55, z, 1, 1, 'g');
城.铺(48, 0, 7, 5, 'g').铺(1, 11, 4, 4, 'g');

// ---------------- 楼 ----------------
const 灰 = (variant, o = {}) => ({ roof: 'hip', wall: 'plaster', floorHeight: 2.3, variant, ...o }), 白 = (variant, o = {}) => 灰(variant, { wall: 'whitewash', ...o });
城.楼('shanbao', '圣埃尔莫堡', 'landmark', 1, 0, 7, 5, 1, { roof: 'flat', roofTile: 'plastered', wall: 'stone', floorHeight: 3, features: ['crenellated'], variant: 1 });
城.楼('xiudao', '坡上修道院', 'temple', 12, 0, 5, 5, 1, { wall: 'whitewash', floorHeight: 3.4, features: ['belltower'], variant: 5 });
城.楼('xinbao', '新堡', 'landmark', 3, 22, 7, 6, 2, { style: 'northern', roof: 'flat', roofTile: 'plastered', wall: 'stone', floorHeight: 2.3, features: ['crenellated'], variant: 1 });
城.楼('jiaotang', '彩瓦圆顶教堂', 'temple', 26, 0, 7, 7, 1, { style: 'iberian', roof: 'dome', roofTile: 'glazed', wall: 'plaster', floorHeight: 4.6, variant: 1 });
城.一排('bei', 0, [[19, 4, 5, 4, 灰(0)], [36, 4, 5, 4, 灰(5)], [42, 4, 5, 3, 灰(14)]]);
城.楼('sihang', '卡拉布里亚丝行', 'shop', 41, 10, 5, 4, 1, 灰(5, { floorHeight: 2.8 }));
城.楼('zhu-1', null, 'house', 49, 9, 4, 4, 2, 灰(10));
城.楼('zahuo', '珊瑚烟草铺', 'shop', 14, 14, 4, 4, 1, 白(4, { floorHeight: 2.6 }));
城.楼('zhu-2', null, 'house', 3, 15, 4, 4, 2, 灰(1));
城.楼('buhang', '呢绒绸布行', 'shop', 12, 23, 5, 4, 1, 灰(1, { floorHeight: 2.6 }));
城.楼('jiuliang', '酒粮行', 'shop', 20, 23, 5, 4, 1, 白(10, { floorHeight: 2.6 }));
城.楼('kezhan', '美人鱼客栈', 'inn', 29, 23, 6, 4, 1, 灰(0, { floorHeight: 2.8 }));
城.楼('jiuguan', '草壶酒馆', 'tavern', 37, 23, 4, 4, 1, 白(14, { floorHeight: 2.6 }));
城.楼('tiemu', '铁木行', 'warehouse', 45, 23, 6, 4, 1, { roof: 'hip', wall: 'stone', floorHeight: 2.8, variant: 1 });
城.楼('dengta', '防波堤灯塔', 'landmark', 49, 41, 3, 3, 4, { roof: 'flat', wall: 'whitewash', features: ['belltower'], floorHeight: 2.4, variant: 1 });

// ---------------- 船 ----------------
城.船('jiang-1', 14, 43.6, 18, 3.2, 'galley', { label: '总督的桨帆船' }).船('shang-1', 36, 43.4, 13, 4, 'caravel', { label: '热那亚来买丝的船' })
  .船('ta-1', 18, 38.6, 10, 3, 'tartana', { label: '卡拉布里亚的运丝船' }).船('ta-2', 36, 38.6, 10, 3, 'tartana', { label: '往科孚去的塔坦船' })
  .船('yu-1', 7, 38.4, 6, 2, 'fishing').船('yu-2', 51.6, 37.8, 5, 1.6, 'fishing').船('ting-1', 30.4, 40, 5, 1.6, 'skiff', { heading: 'z' });

// ---------------- 摆设 ----------------
城.摊们([[21, 15, 'red'], [36, 15, 'green'], [21, 18, 'blue'], [36, 18, 'red']], 'guang').摊们([[12, 32, 'green'], [36, 32, 'red']], 'an').摊们([[45, 17, 'blue']], 'jie');
城.摆('fountain', 29, 16).摆('well', 9, 18).摆('well', 47, 7).摆('treadwheel-crane', 41, 33);
城.摆多('tree', [[10, 1], [1, 7], [3, 6], [9, 6], [15, 6], [49, 1], [52, 2], [50, 3], [54, 7], [2, 12], [1, 29]], { variant: 4 }).摆多('tree', [[9, 2], [17, 1], [34, 2], [18, 9], [53, 15]], { variant: 3 }).摆多('tree', [[54, 20], [1, 20]], { variant: 2 });
城.摆多('lantern', [[6, 8], [15, 8], [22, 8], [34, 8], [45, 7], [10, 14], [19, 20], [28, 20], [38, 20], [50, 16], [44, 19], [11, 28], [18, 28], [27, 28], [36, 28], [43, 28], [6, 34], [22, 34], [33, 34], [52, 32], [28, 39], [46, 40]]);
城.摆多('bollard', [[8, 35], [14, 35], [19, 35], [25, 35], [31, 35], [38, 35], [43, 35], [50, 35], [26, 41], [44, 39]]);
城.摆多('cargo-pile', [[15, 33], [16, 33], [24, 32], [31, 33], [47, 32], [48, 32], [52, 26], [43, 24], [19, 25], [40, 16]]).摆多('crate', [[14, 33], [32, 33], [49, 32], [42, 24]], { stack: 2 }).摆多('crate', [[17, 32], [46, 32], [52, 25], [11, 24], [39, 12], [47, 11]]);
城.摆多('barrel', [[25, 24], [25, 25], [26, 25], [23, 32], [36, 25], [41, 25], [9, 33], [30, 33]]).摆多('jars', [[28, 24], [18, 25], [48, 12], [18, 15], [12, 15], [35, 5], [23, 5], [8, 17], [2, 32]]);
城.摆多('spice-baskets', [[23, 19], [38, 17], [23, 14], [13, 19], [40, 32], [47, 17]]).摆多('handcart', [[41, 18], [8, 21], [20, 31], [50, 7], [32, 10]]);
城.摆('net-rack', 4, 33).摆('fish-rack', 53, 33).摆('rope-anchor', 34, 32).摆('rope-anchor', 7, 32).摆('cannon', 4, 29).摆('cannon', 8, 29).摆('cannon', 10, 7);
城.拉('qi-1', 'bunting', [24, 19], [33, 19], 3.2).拉('yi-1', 'laundry-line', [37, 7], [42, 7], 2.4).拉('yi-2', 'laundry-line', [3, 20], [8, 20], 2.4).拉('yi-3', 'laundry-line', [49, 14], [53, 14], 2.4).拉('yi-4', 'laundry-line', [19, 7], [24, 7], 2.4);
const 挂 = (id, type, building, t, h) => 城.props.push({ id, type, attach: { building, side: 'south', t, h } });
挂('huo-1', 'wall-torch', 'sihang', 0.08, 2); 挂('huo-2', 'wall-torch', 'tiemu', 0.1, 2);

// ---------------- 人 ----------------
城.泊(27, 42).生(27.5, 33.5);
城.信('xin-livorno', '里窝那来的珊瑚商', 21, 33, 'it-gentleman', { palette: 'teal' }).信('xin-genoa', '热那亚来买丝的商人', 30, 31, 'it-gentleman', { palette: 'plum' }).信('xin-corfu', '科孚来的船主', 35, 34, 'it-sailor', { palette: 'ochre' });
城.块('matou-x', '西码头', ['quay', 'work'], [[3, 30, 22, 5]]).块('matou-d', '东码头', ['quay', 'work'], [[30, 30, 23, 5]]).块('guangchang', '集市', ['plaza', 'market', 'religious'], [[20, 14, 19, 6]])
  .块('beijie', '北街', ['street', 'residential'], [[18, 8, 21, 4]]).块('dongjie', '丝行街', ['street', 'residential'], [[41, 15, 13, 5]]).块('xijie', '堡前街', ['street', 'military'], [[3, 19, 14, 3]]).块('po', '山坡', ['street', 'religious'], [[5, 7, 10, 3]]);
城.点('jiao', 'work', '踩吊车', 43, 33).点('bu', 'work', '补网', 6, 33).点('shui', 'fetch-water', '打水', 10, 18).点('si', 'work', '晾丝', 43, 16).点('shou', 'guard', '堡前站岗', 6, 30).点('dao', 'pray', '进教堂前祷告', 29, 9).点('kan', 'look-out', '看海湾', 14, 34);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 卖 = (zone) => [{ when: '*', do: 'work', zone }];
城.群('fu-1', 'it-porter', 'matou-x', 数(1, 3, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:matou-x', to: 'door:buhang', item: 'crate' }, 逛('matou-x')]).群('fu-2', 'it-porter', 'matou-d', 数(1, 3, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:matou-d', to: 'door:tiemu', item: 'crate' }, 逛('matou-d')])
  .群('shui-1', 'it-sailor', 'matou-x', 数(1, 2, 2, 1)).群('shui-2', 'ib-sailor', 'matou-d', 数(1, 2, 2, 1)).群('fan-1', 'it-vendor', 'guangchang', 数(1, 4, 2, 0), 卖('guangchang')).群('fan-2', 'it-vendor', 'matou-d', 数(0, 1, 1, 0), 卖('matou-d'))
  .群('jiang', 'it-townsman', 'dongjie', 数(1, 2, 1, 0), 干('dongjie')).群('shen-1', 'it-gentleman', 'guangchang', 数(0, 2, 2, 0), 聊('guangchang')).群('shen-2', 'ib-gentleman', 'xijie', 数(0, 2, 1, 0))
  .群('nv-1', 'it-woman', 'guangchang', 数(1, 3, 2, 0)).群('nv-2', 'it-woman', 'beijie', 数(1, 2, 1, 0)).群('min', 'it-townsman', 'beijie', 数(1, 3, 2, 0)).群('hai', 'it-child', 'guangchang', 数(0, 2, 1, 0)).群('xiu', 'friar', 'po', 数(1, 1, 1, 0))
  .群('bing', 'watchman', 'xijie', 数(1, 1, 1, 2), [{ when: '*', do: 'patrol', zone: 'xijie' }]).群('gou', 'dog', 'dongjie', 数(1, 1, 1, 1)).群('ge', 'pigeon', 'guangchang', 数(1, 1, 1, 0)).群('ou', 'gull', 'matou-x', 数(1, 1, 0, 0));
城.写();
