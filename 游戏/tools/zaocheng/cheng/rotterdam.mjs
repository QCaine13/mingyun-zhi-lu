// 鹿特丹（1700 年前后）：马斯河口的港，船直接开进城里。运行：node tools/zaocheng/cheng/rotterdam.mjs
// 荷兰势力的近港，处处要比阿姆斯特丹小一圈：图 68×58，楼 28 栋（tests/shili.test.ts 会量）。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 68, 深 = 58, 岸 = 44, 底 = 4;
const 城 = 开城({
  id: 'rotterdam', 名: '鹿特丹', 样式: 'northern', 宽, 深, 底, 地: 'b', 边: { south: 'water' },
  说明:
    '1700 年前后的鹿特丹（合成布局，凭一般知识）。图的南 = 真实的南：南边是马斯河。两条港汊从河里直插进城，西边的是勒弗港，东边的是老港，大船就停在人家门口；沿河的林荫码头叫“小树堤”，真的种着两排树。北边略高的一条是老堤，城就是从这道堤上长起来的；堤上立着圣劳伦斯大教堂，西塔是平顶的，没有尖顶。为了好玩挪过、缩过的：真的港汊有好几条，还互相连着；真的风车立在城墙上，绕城一圈，这里只画两座；市集上真有一尊伊拉斯谟的铜像，还没有画。',
});

// ---------------- 地 ----------------
城.铺(0, 岸, 宽, 深 - 岸, '~');
城.铺(0, 38, 宽, 6, 'Q'); // 小树堤
城.铺(31, 岸, 3, 7, 'Q').铺(59, 岸, 3, 5, 'Q'); // 主栈桥、修船的栈桥
城.铺(22, 9, 22, 9, 'f').铺(28, 9, 9, 3, 'p').铺(1, 0, 66, 9, 'c'); // 市集；教堂门前的花纹石；老堤
城.铺(1, 0, 8, 12, 'g').铺(59, 0, 8, 12, 'g'); // 两座风车脚下的草地
城.抬(0, 0, 宽, 9, 6).抬(0, 9, 宽, 1, 5); // 老堤高出两级，走上去是缓坡
城.铺(0, 0, 1, 岸, 'g').铺(67, 0, 1, 岸, 'g').铺(0, 0, 宽, 1, 'g');
城.铺(16, 20, 6, 24, '~').铺(44, 20, 6, 24, '~'); // 勒弗港、老港
// 桥：3 格宽，当中高两级
for (const x0 of [16, 44]) { 城.铺(x0, 39, 6, 3, 'f'); for (let i = 0; i < 6; i++) 城.抬(x0 + i, 39, 1, 3, 底 + Math.min(i + 1, 6 - i, 2)); }

// ---------------- 楼 ----------------
const 砖 = { wall: 'brick', floorHeight: 2 }, 单 = { ...砖, floorHeight: 2.6 };
// 老堤上
城.楼('fengche-1', '面粉风车', 'landmark', 4, 0, 4, 4, 4, { roof: 'flat', wall: 'brick', floorHeight: 2.4, features: ['crenellated', 'balcony'], variant: 1 });
城.一排('bei', 0, [[10, 4, 4, 2, { variant: 1 }], [14, 4, 5, 3, { variant: 4 }], [18, 3, 4, 2, { variant: 10 }], [41, 4, 4, 2, { variant: 8, roofTile: 'glazed' }], [45, 4, 5, 3, { variant: 5 }]], 砖);
城.楼('fangta', '大教堂的方塔', 'landmark', 23, 0, 4, 4, 5, { style: 'english', roof: 'flat', wall: 'stone', floorHeight: 2.7, features: ['crenellated'], variant: 2 });
城.楼('jiaotang', '圣劳伦斯大教堂', 'temple', 27, 0, 11, 7, 1, { roof: 'gable', roofTile: 'slate', wall: 'brick', floorHeight: 4.6, variant: 4 });
城.楼('haijun', '马斯海军部', 'palace', 51, 0, 7, 5, 2, { roof: 'hip', roofTile: 'slate', wall: 'brick', floorHeight: 2.6, variant: 1 });
城.楼('fengche-2', '锯木风车', 'landmark', 60, 0, 4, 4, 4, { roof: 'flat', wall: 'brick', floorHeight: 2.4, features: ['crenellated', 'balcony'], variant: 3 });
// 勒弗港西边
城.楼('buran', '布染行', 'shop', 2, 14, 5, 4, 1, { ...单, roof: 'hip', variant: 5 });
城.楼('xi-1', null, 'house', 9, 14, 4, 4, 1, { ...单, variant: 2 });
城.楼('xi-2', null, 'house', 1, 0, 3, 4, 1, { ...单, wall: 'whitewash', variant: 12 });
城.楼('xi-3', null, 'house', 11, 23, 4, 4, 1, { ...单, variant: 6 });
城.楼('muliao', '莱茵木料栈', 'warehouse', 2, 32, 6, 4, 1, { wall: 'timber', floorHeight: 2.4, variant: 1 });
城.楼('xi-4', null, 'house', 64, 0, 3, 4, 1, { ...单, variant: 7 });
// 两条港汊当中：市集南边、河边
城.楼('yancao', '烟丝坊', 'shop', 24, 19, 5, 4, 1, { ...单, roof: 'hip', variant: 1 });
城.楼('yanghuo', '花砖洋货铺', 'shop', 31, 19, 4, 4, 1, { ...单, roof: 'hip', wall: 'plaster', variant: 6 });
城.楼('jiaoyi', '交易所', 'market', 37, 19, 5, 4, 1, { roof: 'hip', roofTile: 'slate', wall: 'stone', floorHeight: 2.6, features: ['belltower'], variant: 0 });
城.楼('tongtie', '铜铁枪行', 'guild', 28, 30, 6, 4, 1, { roof: 'hip', wall: 'brick', floorHeight: 2.8, features: ['chimney'], variant: 5 });
城.楼('kezhan', '船锚客栈', 'inn', 36, 30, 6, 4, 1, { roof: 'hip', wall: 'whitewash', floorHeight: 2.4, variant: 2 });
城.楼('zhong-1', null, 'house', 38, 0, 3, 4, 1, { ...单, variant: 14 });
// 老港东边
城.楼('dong-1', null, 'house', 52, 14, 4, 4, 1, { ...单, variant: 0 });
城.楼('dong-2', null, 'house', 63, 23, 4, 4, 1, { ...单, wall: 'timber', variant: 9 });
城.楼('liangjiu', '粮酒行', 'shop', 52, 23, 5, 4, 1, { ...单, roof: 'hip', variant: 8 });
城.楼('zhuanyao', '花砖窑', 'guild', 59, 14, 5, 4, 1, { ...单, features: ['chimney'], variant: 3 });
城.楼('jiuguan', '黑熊酒馆', 'tavern', 57, 32, 4, 4, 1, { ...单, variant: 9 });
城.楼('xiuchuan', '修船棚', 'shipyard', 62, 32, 5, 4, 1, { wall: 'timber', floorHeight: 2.6, variant: 0 });

// ---------------- 船：大船开进城里，停在人家门口 ----------------
城.船('gang-1', 19, 30, 14, 4, 'fluyt', { heading: 'z', label: '弗吉尼亚来的烟草船' }).船('gang-2', 47, 30.5, 14, 4, 'fluyt', { heading: 'z', label: '南特来的酒船' });
城.船('he-1', 11, 50.5, 16, 4.6, 'fluyt', { label: '往波尔多去的货船' }).船('he-2', 46, 51.5, 18, 5.6, 'indiaman', { label: '东印度公司大船' });
城.船('kaag-1', 26, 53.6, 8, 2.4, 'kaag', { sails: 'set', label: '马斯河上的平底船' }).船('kaag-2', 62, 54, 8, 2.4, 'kaag', { sails: 'set', label: '莱茵河下来的平底船' }).船('kaag-3', 5, 45.8, 7, 2, 'kaag').船('kaag-4', 26, 46, 7, 2, 'kaag').船('yu', 32, 56, 7, 2.2, 'fishing', { sails: 'set' });
[[17.4, 21.8, 5], [48.6, 21.8, 5], [35.2, 46.8, 5], [57.8, 46.8, 5], [63, 46.6, 5]].forEach(([x, z, l], i) => 城.船(`ting-${i + 1}`, x, z, l, 1.6, 'skiff', { heading: 'z' }));

// ---------------- 摆设 ----------------
城.摊们([[24, 11, 'red'], [24, 14, 'blue'], [38, 11, 'green'], [41, 13, 'red'], [38, 15, 'blue'], [28, 15, 'green']], 'shiji').摊们([[2, 20, 'red'], [11, 20, 'blue'], [52, 30, 'green'], [64, 29, 'red']], 'jie').摊们([[25, 36, 'blue'], [33, 37, 'red']], 'hebian');
城.摆('fountain', 33, 13).摆('well', 8, 29).摆('well', 58, 20).摆('treadwheel-crane', 23, 41).摆('treadwheel-crane', 52, 40);
// 小树堤的树贴着门脸两侧种：立在路当中的树，每棵要挡掉北边三格路
城.摆多('tree', [[2, 36], [6, 36], [28, 34], [33, 34], [36, 34], [41, 34], [56, 36], [60, 36], [66, 36], [43, 22]], { variant: 0 });
城.摆多('tree', [[9, 1], [58, 1], [21, 5], [49, 1], [5, 13], [62, 13], [9, 13], [55, 13]], { variant: 1 }); // 白杨，种在房子背后和屋角
城.摆多('tree', [[12, 22], [54, 22], [34, 18]], { variant: 0 });
城.摆多('lantern', [[13, 7], [22, 8], [38, 8], [49, 8], [58, 9], [22, 13], [43, 12], [30, 17], [8, 13], [15, 18], [15, 28], [22, 27], [43, 24], [43, 36], [50, 18], [50, 30], [57, 21], [66, 27], [1, 28], [1, 21], [6, 38], [15, 37], [27, 38], [34, 36], [50, 37], [61, 38], [31, 48], [33, 45], [61, 47], [38, 42]]);
城.摆多('bollard', [[2, 43], [7, 43], [12, 43], [24, 43], [28, 43], [36, 43], [40, 43], [52, 43], [56, 43], [65, 43], [31, 50], [33, 48], [59, 48], [15, 23], [22, 34], [43, 30], [50, 24]]);
城.摆多('cargo-pile', [[3, 40], [4, 41], [9, 41], [10, 40], [13, 41], [25, 41], [28, 41], [37, 40], [42, 41], [57, 40], [57, 42], [64, 41], [10, 34], [12, 33], [23, 26], [42, 26], [51, 33], [59, 26]]);
城.摆多('barrel', [[6, 41], [7, 41], [7, 40], [26, 42], [38, 41], [39, 41], [51, 35], [51, 36], [58, 26], [56, 32], [56, 33], [35, 31], [35, 32], [23, 20], [23, 21], [64, 40], [23, 33], [42, 32], [8, 34]]);
城.摆多('crate', [[11, 42], [36, 41], [56, 41], [24, 32], [36, 20], [65, 40], [1, 33]], { stack: 2 }).摆多('crate', [[12, 40], [29, 42], [41, 40], [36, 21], [61, 34], [8, 35], [13, 35], [24, 31], [58, 24]]);
城.摆多('jars', [[36, 22], [30, 20], [62, 25], [62, 26], [58, 17], [46, 17], [2, 24]]).摆多('spice-baskets', [[27, 12], [40, 15], [14, 18], [56, 29], [30, 21]]);
城.摆多('handcart', [[12, 29], [27, 25], [41, 27], [54, 36], [10, 38 - 1], [60, 29], [20, 17]]).摆多('rope-anchor', [[5, 43], [27, 40], [58, 40], [63, 42]]);
城.摆('net-rack', 65, 37).摆('fish-rack', 10, 39).摆('net-rack', 62, 40).摆('fish-rack', 41, 42);
城.拉('qi-1', 'bunting', [24, 17], [32, 17], 3.2).拉('qi-2', 'bunting', [52, 30], [60, 30], 3).拉('yi-1', 'laundry-line', [3, 30], [7, 30], 2.3).拉('yi-2', 'laundry-line', [60, 21], [64, 21], 2.3).拉('yi-3', 'laundry-line', [42, 7], [46, 7], 2.3);
const 挂 = (id, type, building, t, h) => 城.props.push({ id, type, attach: { building, side: 'south', t, h } });
挂('q-1', 'wall-flag', 'haijun', 0.15, 3.4); 挂('q-2', 'wall-flag', 'haijun', 0.85, 3.4); 挂('huo-1', 'wall-torch', 'muliao', 0.2, 2); 挂('huo-2', 'wall-torch', 'tongtie', 0.85, 2.1);

// ---------------- 人 ----------------
城.泊(32, 49).生(32.5, 41.5);
城.信('xin-amsterdam', '阿姆斯特丹来的经纪人', 35, 41, 'nl-gentleman', { palette: 'plum' }).信('xin-nantes', '南特来的酒船船长', 51, 39 + 4, 'en-gentleman', { palette: 'olive' }).信('xin-middelburg', '米德尔堡来的染料商', 24, 40, 'nl-townsman', { palette: 'ochre' });
城.块('xi-an', '勒弗港西岸', ['quay', 'work'], [[1, 39, 14, 4]]).块('zhong-an', '小树堤', ['quay', 'work'], [[23, 39, 20, 4]]).块('dong-an', '老港东岸', ['quay', 'work'], [[51, 39, 15, 4]])
  .块('shiji', '市集', ['plaza', 'market'], [[23, 10, 20, 7]]).块('jiaotangqian', '大教堂前', ['plaza', 'religious'], [[27, 8, 11, 2]]).块('haijunqian', '海军部前', ['plaza', 'official'], [[50, 6, 9, 3]])
  .块('yancaojie', '烟草街', ['street', 'market'], [[23, 24, 20, 4]]).块('hejie', '客栈街', ['street', 'market'], [[23, 34, 20, 3]]).块('xijie', '染坊街', ['street', 'residential'], [[1, 19, 14, 3]]).块('xijie-2', '勒弗街', ['street', 'residential'], [[1, 28, 14, 3]])
  .块('dongjie', '酒行街', ['street', 'market'], [[51, 28, 15, 3]]).块('dongjie-2', '老港街', ['street', 'residential'], [[51, 19, 15, 3]]).块('caodi', '风车下', ['garden', 'residential'], [[3, 5, 7, 4]]).块('chuanqian', '修船棚前', ['shipyard', 'work'], [[58, 37, 8, 2]]);
城.点('mo-g', 'work', '扛面粉', 5, 5).点('zao-1', 'work', '捻船缝', 60, 37).点('zao-2', 'work', '刨船板', 63, 37).点('diao-1', 'work', '踩吊车', 23, 42 + 1).点('diao-2', 'work', '踩吊车', 54, 42).点('shu-1', 'work', '清点烟草桶', 5, 41).点('shu-2', 'work', '记账', 38, 39)
  .点('shui-1', 'fetch-water', '打水', 9, 29).点('shui-2', 'fetch-water', '打水', 57, 20).点('dao', 'pray', '进教堂前祷告', 32, 9).点('gang', 'guard', '海军部站岗', 53, 6).点('kan', 'look-out', '看船', 60, 47);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: '*', do: 'work', zone }];
城.群('gong-1', 'nl-porter', 'xi-an', 数(1, 4, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:xi-an', to: 'door:muliao', item: 'crate' }, 逛('xi-an')])
  .群('gong-2', 'nl-porter', 'zhong-an', 数(2, 4, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:zhong-an', to: 'door:tongtie', item: 'barrel' }, 逛('zhong-an')])
  .群('gong-3', 'nl-porter', 'dong-an', 数(1, 3, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:dong-an', to: 'door:liangjiu', item: 'barrel' }, 逛('dong-an')])
  .群('jiang', 'nl-townsman', 'chuanqian', 数(1, 2, 1, 0), [{ when: 'day', do: 'work', zone: 'chuanqian' }, 逛('chuanqian')]).群('mo', 'nl-porter', 'caodi', 数(1, 1, 0, 0), 干('caodi'))
  .群('shui-1', 'nl-sailor', 'zhong-an', 数(1, 3, 3, 1)).群('shui-2', 'en-sailor', 'xi-an', 数(0, 2, 1, 0)).群('shui-3', 'nl-sailor', 'dong-an', 数(1, 2, 2, 1)).群('shui-4', 'nl-sailor', 'dongjie', 数(0, 1, 2, 1))
  .群('fan-1', 'nl-vendor', 'shiji', 数(1, 4, 2, 0), 干('shiji')).群('fan-2', 'nl-vendor', 'xijie', 数(1, 2, 1, 0), 干('xijie')).群('fan-3', 'nl-vendor', 'dongjie', 数(0, 2, 1, 0), 干('dongjie')).群('fan-4', 'nl-vendor', 'hejie', 数(0, 2, 1, 0), 干('hejie'))
  .群('shen-1', 'nl-gentleman', 'yancaojie', 数(0, 3, 1, 0), 聊('yancaojie')).群('shen-2', 'nl-gentleman', 'shiji', 数(0, 2, 2, 0)).群('shen-3', 'en-gentleman', 'yancaojie', 数(0, 1, 1, 0))
  .群('fu-1', 'nl-woman', 'shiji', 数(1, 3, 2, 0)).群('fu-2', 'nl-woman', 'xijie-2', 数(1, 2, 1, 0)).群('fu-3', 'nl-woman', 'dongjie-2', 数(1, 2, 1, 0)).群('fu-4', 'nl-woman', 'hejie', 数(0, 1, 1, 0))
  .群('min-1', 'nl-townsman', 'hejie', 数(1, 2, 2, 1)).群('min-2', 'nl-townsman', 'jiaotangqian', 数(1, 1, 1, 0)).群('min-3', 'nl-townsman', 'haijunqian', 数(0, 1, 1, 0))
  .群('hai-1', 'nl-child', 'dongjie-2', 数(0, 2, 1, 0)).群('hai-2', 'nl-child', 'shiji', 数(0, 1, 1, 0))
  .群('geng', 'watchman', 'shiji', 数(0, 0, 1, 1), [{ when: '*', do: 'patrol', zone: 'shiji' }]).群('geng-2', 'watchman', 'yancaojie', 数(0, 0, 0, 1), [{ when: '*', do: 'patrol', zone: 'yancaojie' }])
  .群('gou', 'dog', 'xijie-2', 数(1, 1, 1, 1)).群('ge', 'pigeon', 'shiji', 数(1, 1, 1, 0)).群('ou', 'gull', 'zhong-an', 数(1, 1, 1, 0));
城.写();
