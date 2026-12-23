// 哥德堡（1700 年前后）：瑞典开在西海岸的门，荷兰人画的运河城。运行：node tools/zaocheng/cheng/gothenburg.mjs
// 瑞典势力的近港，处处要比斯德哥尔摩小一圈：图 62×56（tests/shili.test.ts 会量）。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 62, 深 = 56, 岸 = 42, 底 = 4;
const 城 = 开城({
  id: 'gothenburg', 名: '哥德堡', 样式: 'northern', 宽, 深, 底, 地: 'c', 边: { south: 'water' },
  说明:
    '1700 年前后的哥德堡（合成布局，凭一般知识）。图的南 = 约塔河。城是 1620 年代请荷兰人规划的：一条大港运河从河边直通城里，东边岔出一条横运河，街道横平竖直，房子多半是木头的。北边的大砖楼是王冠楼（军械库兼粮仓），西北石山上的圆炮塔是王冠堡。为了好玩挪过、缩过的：王冠堡真的在城外，是八角形，尖顶上有一顶金冠，这里画成圆塔、没有金冠；绕城的棱堡和护城河没有画；大船真的停在河中间，铁靠驳船送出去。鲱鱼在货物表里没有，所以只画成晒着的鱼。',
});

// ---------------- 地 ----------------
城.铺(0, 岸, 宽, 深 - 岸, '~').铺(0, 36, 宽, 6, 'Q');
城.铺(28, 9, 5, 33, '~').铺(33, 21, 29, 4, '~'); // 大港运河、横运河
城.铺(26, 7, 2, 29, 'Q').铺(33, 7, 2, 14, 'Q').铺(33, 25, 2, 11, 'Q').铺(26, 7, 9, 2, 'Q');
城.铺(15, 8, 11, 6, 'f').铺(36, 8, 20, 4, 'f').铺(1, 20, 25, 4, 'b'); // 教堂前、王冠楼前、西街
// 西北的石山
城.铺(0, 0, 13, 15, 'g').抬(0, 0, 13, 13, 12).抬(2, 1, 8, 8, 16);
const 坎 = (x, w, z, 低, 料) => { for (let k = 0; k < 2; k++) { 城.铺(x, z - k, w, 1, 料).抬(x, z - k, w, 1, 低 + 4 * k); for (let i = 0; i < w; i++) 城.阶(x + i, z - k); } };
坎(8, 3, 14, 4, 'c'); 城.铺(4, 9, 3, 1, 'c').抬(4, 9, 3, 1, 12); for (let i = 0; i < 3; i++) 城.阶(4 + i, 9);
城.铺(0, 0, 1, 岸, 'g').铺(61, 0, 1, 21, 'g').铺(61, 25, 1, 11, 'g').铺(56, 0, 6, 7, 'g');
城.铺(39, 岸, 3, 8, 'Q').铺(12, 岸, 3, 5, 'Q').铺(54, 岸, 3, 5, 'Q');
const 桥 = (x, z, w, d, 向) => { 城.铺(x, z, w, d, 'f'); const 长 = 向 === 'x' ? w : d; for (let i = 0; i < 长; i++) { const 级 = 底 + Math.min(i + 1, 长 - i, 2); 向 === 'x' ? 城.抬(x + i, z, 1, d, 级).摆('balustrade', x + i, z) : 城.抬(x, z + i, w, 1, 级).摆('balustrade', x, z + i).摆('balustrade', x + w - 1, z + i); } };
桥(28, 37, 5, 4, 'x'); 桥(28, 20, 5, 4, 'x'); 桥(37, 21, 5, 4, 'z'); 桥(54, 21, 5, 4, 'z');

// ---------------- 楼 ----------------
const 木 = (variant, o = {}) => ({ wall: 'timber', floorHeight: 2.4, variant, ...o }), 砖 = (variant, o = {}) => ({ wall: 'brick', floorHeight: 2.4, variant, ...o });
城.楼('wangguanbao', '王冠堡', 'landmark', 4, 3, 4, 4, 3, { roof: 'flat', roofTile: 'slate', wall: 'stone', floorHeight: 2.8, features: ['crenellated'], variant: 1 });
城.楼('jiaotang', '大教堂', 'temple', 16, 0, 9, 7, 1, { wall: 'brick', roofTile: 'plastered', floorHeight: 4.2, features: ['belltower'], variant: 3 });
城.楼('wangguanlou', '王冠楼', 'palace', 37, 0, 12, 6, 2, { roof: 'hip', roofTile: 'terracotta', wall: 'brick', floorHeight: 2.6, variant: 0 });
城.楼('bei-1', null, 'house', 56, 8, 4, 4, 1, 木(8));
城.楼('buhang', '布行', 'shop', 3, 16, 5, 4, 1, 木(4));
城.楼('xi-1', null, 'house', 10, 16, 4, 4, 1, 木(2));
城.楼('zahuo', '玻璃铺', 'shop', 16, 16, 4, 4, 1, 砖(3));
城.楼('xi-2', null, 'house', 21, 16, 4, 4, 1, 木(0));
城.楼('shizheng', '市政厅', 'guild', 44, 13, 6, 4, 1, { roof: 'hip', roofTile: 'slate', wall: 'plaster', floorHeight: 3, features: ['belltower'], variant: 2 });
城.楼('dong-1', null, 'house', 52, 13, 4, 4, 1, 木(6));
城.楼('dong-2', null, 'house', 57, 15, 4, 4, 1, 木(12));
城.楼('tiecang', '铁仓', 'warehouse', 3, 28, 7, 4, 1, 砖(1, { floorHeight: 3, roof: 'hip', roofTile: 'slate' }));
城.楼('ma-1', null, 'house', 13, 28, 4, 4, 1, 木(1));
城.楼('liangyan', '粮盐仓', 'warehouse', 19, 28, 5, 4, 1, 砖(4, { floorHeight: 2.8 }));
城.楼('kezhan', '鲱鱼客栈', 'inn', 36, 28, 6, 4, 1, 木(0, { roof: 'hip', floorHeight: 2.7 }));
城.楼('jiuguan', '水手酒馆', 'tavern', 45, 28, 4, 4, 1, 木(10));
城.楼('muliao', '木料焦油场', 'shipyard', 52, 28, 8, 4, 1, 木(1, { floorHeight: 2.6 }));

// ---------------- 船 ----------------
城.船('ying', 20, 51, 18, 5.2, 'indiaman', { label: '来装铁的伦敦船' }).船('shang', 50, 52, 15, 4.4, 'fluyt', { label: '往哥本哈根去的商船' }).船('bo-1', 30.6, 14, 8, 2.2, 'kaag', { heading: 'z', label: '运铁的驳船' }).船('bo-2', 30.6, 30, 8, 2.2, 'kaag', { heading: 'z', label: '运铁的驳船' }).船('bo-3', 48, 23, 7, 2, 'skiff')
  .船('yu-1', 5, 45, 7, 2.2, 'fishing').船('yu-2', 47, 45.4, 7, 2.2, 'fishing').船('ting-1', 36.6, 46, 5, 1.6, 'skiff', { heading: 'z' }).船('ting-2', 59, 46, 5, 1.6, 'skiff', { heading: 'z' }).船('yu-3', 35, 53.6, 7, 2.2, 'fishing', { sails: 'set' });

// ---------------- 摆设 ----------------
城.摊们([[37, 9, 'red'], [44, 9, 'blue'], [51, 9, 'green']], 'guang').摊们([[17, 11, 'blue'], [22, 11, 'red']], 'jiao').摊们([[8, 37, 'green'], [46, 37, 'red']], 'an');
城.摆('well', 48, 11).摆('well', 14, 22).摆('treadwheel-crane', 24, 37).摆('treadwheel-crane', 57, 37).摆多('cannon', [[3, 8], [8, 8], [9, 4], [36, 6]]);
城.摆多('tree', [[1, 1], [11, 1], [1, 6], [11, 6], [1, 11], [11, 10], [12, 3], [2, 13], [60, 1], [58, 2], [60, 5], [57, 5]], { variant: 3 }).摆多('tree', [[3, 11], [12, 8], [59, 3], [15, 2], [36, 2], [51, 1], [1, 15], [55, 12]], { variant: 1 }).摆多('tree', [[25, 9], [25, 13], [35, 10], [35, 14], [35, 18], [25, 25], [35, 26], [45, 26], [50, 26], [47, 19], [51, 19]], { variant: 0 });
城.摆多('lantern', [[7, 11], [14, 8], [15, 13], [25, 11], [35, 12], [43, 12], [55, 9], [2, 21], [9, 20], [20, 23], [25, 20], [36, 19], [49, 20], [53, 19], [2, 33], [11, 32], [18, 33], [25, 32], [35, 32], [43, 32], [50, 33], [60, 33], [2, 41], [16, 41], [25, 41], [34, 41], [44, 41], [52, 41], [41, 48]]);
城.摆多('bollard', [[6, 41], [10, 41], [19, 41], [22, 41], [36, 41], [48, 41], [59, 41], [27, 12], [27, 17], [27, 28], [27, 33], [34, 12], [34, 29], [39, 46]]);
城.摆多('cargo-pile', [[4, 37], [5, 37], [4, 38], [17, 37], [18, 38], [21, 37], [43, 38], [50, 38], [36, 35]]).摆多('barrel', [[51, 33], [51, 34], [52, 35], [59, 33], [59, 34], [52, 37], [52, 38], [51, 32], [43, 30], [25, 30], [18, 31], [50, 15], [2, 19]]);
城.摆多('crate', [[11, 30], [11, 31], [12, 34], [14, 37], [37, 34], [51, 15], [21, 14], [51, 5]]).摆多('crate', [[2, 30], [2, 31], [13, 37], [44, 34], [51, 38], [39, 13]], { stack: 2 });
城.摆多('jars', [[9, 17], [15, 18], [43, 31], [54, 7], [43, 15]]).摆多('spice-baskets', [[42, 10], [19, 12], [44, 38], [12, 38]]).摆多('handcart', [[7, 22], [21, 21], [40, 26], [56, 26], [17, 34], [48, 10]]);
城.摆('fish-rack', 47, 39).摆('fish-rack', 10, 39).摆('net-rack', 58, 39).摆('net-rack', 3, 40).摆('rope-anchor', 20, 39).摆('rope-anchor', 37, 39);
城.拉('yi-1', 'laundry-line', [50, 20], [55, 20], 2.4).拉('yi-2', 'laundry-line', [11, 21], [16, 21], 2.4).拉('qi-1', 'bunting', [39, 10], [47, 10], 3);
const 火 = (id, building, t, h = 2) => 城.props.push({ id, type: 'wall-torch', attach: { building, side: 'south', t, h } });
火('huo-1', 'wangguanlou', 0.3, 2.2); 火('huo-2', 'wangguanlou', 0.7, 2.2); 火('huo-3', 'tiecang', 0.1); 火('huo-4', 'kezhan', 0.08);

// ---------------- 人 ----------------
城.泊(40, 48).生(40.5, 38.5);
城.信('xin-london', '来买铁的伦敦商人', 36, 38, 'en-gentleman').信('xin-copenhagen', '哥本哈根来的船主', 43, 40, 'nl-sailor', { palette: 'olive' });
城.块('matou-x', '铁码头', ['quay', 'work'], [[2, 36, 24, 5]]).块('matou-d', '东码头', ['quay', 'work'], [[35, 36, 25, 5]]).块('xijie', '西街', ['street', 'residential'], [[2, 20, 24, 4]]).块('jiaotangqian', '教堂前', ['plaza', 'religious', 'market'], [[15, 8, 10, 6]]).块('guangchang', '王冠楼前', ['plaza', 'market', 'official'], [[36, 8, 19, 4]]).块('dongjie', '横运河边', ['street', 'residential'], [[36, 18, 24, 3], [36, 25, 24, 3]]).块('shan', '石山', ['garden', 'military'], [[1, 10, 11, 3]]);
城.点('t-1', 'work', '过秤', 6, 33).点('t-2', 'work', '码铁条', 9, 34).点('jiao', 'work', '踩吊车', 24, 39).点('jy', 'work', '封焦油桶', 53, 35).点('bu', 'work', '补网', 57, 40).点('shui', 'fetch-water', '打水', 14, 23).点('shui-2', 'fetch-water', '打水', 49, 11).点('dao', 'pray', '进教堂前祷告', 20, 9).点('shou', 'guard', '守王冠堡', 6, 10).点('kan', 'look-out', '望河口', 13, 45);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 卖 = (zone) => [{ when: '*', do: 'work', zone }];
城.群('fu-1', 'nl-porter', 'matou-x', 数(2, 5, 2, 0), [{ when: 'day', do: 'carry', from: 'door:tiecang', to: 'zone:matou-x', item: 'crate' }, 逛('matou-x')]).群('fu-2', 'nl-porter', 'matou-d', 数(1, 4, 1, 0), 干('matou-d')).群('shui-1', 'nl-sailor', 'matou-d', 数(1, 4, 3, 1)).群('shui-2', 'en-sailor', 'matou-x', 数(0, 3, 2, 1))
  .群('fan-1', 'nl-vendor', 'guangchang', 数(1, 3, 2, 0), 卖('guangchang')).群('fan-2', 'nl-vendor', 'jiaotangqian', 数(1, 2, 1, 0), 卖('jiaotangqian')).群('shen-1', 'nl-gentleman', 'guangchang', 数(0, 4, 2, 0), 聊('guangchang')).群('nv-1', 'nl-woman', 'xijie', 数(1, 4, 2, 0)).群('nv-2', 'nl-woman', 'jiaotangqian', 数(1, 3, 1, 0)).群('nv-3', 'nl-woman', 'dongjie', 数(1, 3, 1, 0))
  .群('min-1', 'nl-townsman', 'xijie', 数(1, 4, 3, 1)).群('min-2', 'nl-townsman', 'dongjie', 数(1, 4, 2, 0)).群('hai-1', 'nl-child', 'xijie', 数(0, 2, 1, 0)).群('hai-2', 'nl-child', 'shan', 数(0, 2, 0, 0)).群('bing', 'watchman', 'guangchang', 数(1, 1, 1, 2), [{ when: '*', do: 'patrol', zone: 'guangchang' }]).群('gou', 'dog', 'matou-d', 数(1, 1, 1, 1)).群('ou', 'gull', 'matou-d', 数(2, 2, 1, 0));
城.写();
