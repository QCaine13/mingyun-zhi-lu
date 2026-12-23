// 米德尔堡（1700 年前后）：泽兰岛上的小港，东印度公司泽兰商会的家。运行：node tools/zaocheng/cheng/middelburg.mjs
// 荷兰势力的远港，处处要比鹿特丹再小一圈：图 56×52，楼 19 栋（tests/shili.test.ts 会量）。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 56, 深 = 52, 岸 = 38, 底 = 4;
const 城 = 开城({
  id: 'middelburg', 名: '米德尔堡', 样式: 'northern', 宽, 深, 底, 地: 'b', 边: { south: 'water' },
  说明:
    '1700 年前后的米德尔堡（合成布局，凭一般知识）。它在瓦尔赫伦岛当中，靠一条水道通海；图的南 = 水道和码头。北边一排从西到东：老修道院（宗教改革后归泽兰省议会用）和它的高塔“长约翰”、市集北头的市政厅、圆顶的东教堂。河边是东印度公司泽兰商会的货栈和船坞。为了好玩挪过、缩过的：真的长约翰是八角形的，这里下半截画成方的；市政厅真的是花哨的哥特式石楼，这里画得朴素；真的公司船坞在城东头，要走一段路；岛上煮盐的棚子也不该离教堂这么近。',
});

// ---------------- 地 ----------------
城.铺(0, 岸, 宽, 深 - 岸, '~').铺(0, 32, 宽, 6, 'Q').铺(27, 岸, 3, 7, 'Q');
城.铺(18, 7, 19, 7, 'f').铺(8, 7, 10, 2, 'c').铺(44, 7, 7, 3, 'c').铺(1, 5, 7, 6, 'g').铺(51, 4, 4, 6, 'g').铺(1, 19, 11, 3, 'c');
城.铺(38, 18, 5, 20, '~').铺(43, 18, 13, 4, '~'); // 水道从码头进来，在城里拐个弯往东去
城.铺(0, 0, 1, 岸, 'g').铺(55, 0, 1, 18, 'g').铺(55, 22, 1, 16, 'g').铺(0, 0, 宽, 1, 'g').铺(54, 18, 2, 4, 'g');
const 桥 = (x, z, w, d, 向) => { 城.铺(x, z, w, d, 'f'); const 长 = 向 === 'x' ? w : d; for (let i = 0; i < 长; i++) { const 级 = 底 + Math.min(i + 1, 长 - i, 2); 向 === 'x' ? 城.抬(x + i, z, 1, d, 级) : 城.抬(x, z + i, w, 1, 级); } };
桥(38, 33, 5, 3, 'x'); 桥(47, 18, 3, 4, 'z');

// ---------------- 楼 ----------------
const 单 = { wall: 'brick', floorHeight: 2.4 }, 双 = { wall: 'brick', floorHeight: 2 };
城.楼('xiudao-xi', null, 'house', 3, 0, 4, 4, 2, { ...双, roof: 'hip', roofTile: 'slate', variant: 4 });
城.楼('xiudao', '修道院教堂', 'temple', 8, 0, 9, 7, 1, { roofTile: 'slate', wall: 'brick', floorHeight: 4.2, variant: 1 });
城.楼('gaota', '长约翰', 'landmark', 18, 0, 4, 4, 5, { wall: 'stone', floorHeight: 2.6, features: ['belltower'], variant: 0 });
城.楼('shizheng', '市政厅', 'palace', 25, 0, 9, 6, 2, { roof: 'hip', roofTile: 'slate', wall: 'stone', floorHeight: 2.4, variant: 2 });
城.楼('bei-1', null, 'house', 37, 0, 4, 4, 2, { ...双, variant: 5 });
城.楼('dongjiao', '东教堂', 'temple', 44, 0, 7, 7, 1, { roof: 'dome', wall: 'brick', floorHeight: 4.4, variant: 0 });
城.楼('bei-2', null, 'house', 52, 0, 3, 4, 1, { ...单, variant: 7 });
城.楼('yaoyan', '药材烟铺', 'shop', 7, 14, 5, 4, 1, { ...单, roof: 'hip', variant: 8 });
城.楼('xi-1', null, 'house', 2, 14, 3, 4, 1, { ...单, wall: 'whitewash', variant: 3 });
城.楼('yanghuo', '玻璃花砖铺', 'shop', 14, 15, 4, 4, 1, { ...单, roof: 'hip', wall: 'plaster', variant: 1 });
城.楼('jiuyan', '酒盐行', 'shop', 24, 15, 5, 4, 1, { ...单, roof: 'hip', variant: 5 });
城.楼('yanpeng', '煮盐坊', 'guild', 50, 10, 5, 4, 1, { wall: 'timber', floorHeight: 2.4, features: ['chimney'], variant: 3 });
城.楼('kezhan', '海豹客栈', 'inn', 2, 24, 6, 4, 1, { ...单, roof: 'hip', wall: 'whitewash', variant: 2 });
城.楼('jiuguan', '酒桶酒馆', 'tavern', 11, 24, 4, 4, 1, { ...单, roof: 'hip', variant: 9 });
城.楼('gongsi', '公司货栈', 'warehouse', 18, 24, 7, 4, 1, { roof: 'hip', wall: 'brick', floorHeight: 3, variant: 1 });
城.楼('tiemu', '铁木行', 'shop', 30, 24, 5, 4, 1, { ...单, wall: 'timber', roof: 'hip', features: ['chimney'], variant: 1 });
城.楼('dong-1', null, 'house', 31, 15, 4, 4, 1, { ...单, roof: 'hip', variant: 14 });
城.楼('jiushui', '酒税所', 'harbor', 44, 25, 4, 4, 1, { ...单, roof: 'hip', wall: 'stone', variant: 0 });
城.楼('chuanwu', '公司船坞', 'shipyard', 49, 25, 6, 4, 1, { wall: 'timber', floorHeight: 2.6, variant: 1 });

// ---------------- 船 ----------------
城.船('gongsi-1', 13, 44, 20, 6, 'indiaman', { label: '东印度公司泽兰商会的大船' }).船('da-1', 43, 46, 15, 4.3, 'fluyt', { label: '往里斯本去的靛蓝船' });
城.船('kaag-1', 48, 40, 7, 2, 'kaag').船('kaag-2', 30, 49.6, 8, 2.4, 'kaag', { sails: 'set', label: '往鹿特丹去的盐船' }).船('kaag-3', 40.6, 27, 7, 2, 'kaag', { heading: 'z' }).船('yu', 4, 49.6, 7, 2.2, 'fishing', { sails: 'set' });
城.船('ting-1', 52, 20, 4, 1.6, 'skiff').船('ting-2', 31.4, 41, 5, 1.6, 'skiff', { heading: 'z' }).船('ting-3', 40, 21, 5, 1.6, 'skiff', { heading: 'z' });

// ---------------- 摆设 ----------------
城.摊们([[19, 9, 'red'], [23, 11, 'blue'], [31, 11, 'green'], [34, 9, 'red']], 'shiji').摊们([[11, 21, 'blue']], 'jie');
城.摆('well', 27, 10).摆('well', 6, 21).摆('treadwheel-crane', 22, 34);
城.摆多('tree', [[2, 28], [8, 28], [15, 28], [30, 28], [35, 28], [2, 13], [9, 13], [33, 14], [36, 5], [42, 5], [45, 24], [51, 24]], { variant: 0 }).摆多('tree', [[1, 3], [23, 2], [24, 5], [54, 6], [35, 1]], { variant: 1 });
城.摆多('lantern', [[7, 9], [18, 8], [36, 8], [43, 9], [52, 9], [25, 14], [36, 16], [1, 19], [19, 16], [28, 22], [37, 22], [44, 23], [9, 30], [17, 31], [37, 31], [48, 31], [5, 36], [26, 36], [29, 43]]);
城.摆多('bollard', [[3, 37], [9, 37], [15, 37], [21, 37], [34, 37], [46, 37], [52, 37], [27, 43], [29, 40]]);
城.摆多('cargo-pile', [[4, 34], [5, 34], [13, 35], [14, 35], [33, 33], [45, 34], [53, 34], [26, 25]]).摆多('barrel', [[10, 34], [11, 34], [10, 35], [31, 35], [32, 35], [29, 17], [29, 18], [35, 17], [10, 26], [16, 27], [47, 35], [49, 11]]);
城.摆多('crate', [[19, 35], [35, 34], [51, 35]], { stack: 2 }).摆多('crate', [[18, 34], [36, 26], [36, 27], [17, 25], [44, 35], [23, 17]]).摆多('jars', [[30, 16], [12, 16], [18, 18]]).摆多('spice-baskets', [[22, 9], [30, 12], [25, 34]]);
城.摆('handcart', 34, 30).摆('handcart', 17, 22).摆('handcart', 45, 13).摆('rope-anchor', 7, 36).摆('rope-anchor', 50, 36).摆('net-rack', 1, 34).摆('fish-rack', 34, 35);
城.拉('qi-1', 'bunting', [20, 13], [28, 13], 3).拉('yi-1', 'laundry-line', [3, 20], [7, 20], 2.2).拉('yi-2', 'laundry-line', [2, 9], [6, 9], 2.2);
const 挂 = (id, type, building, t, h) => 城.props.push({ id, type, attach: { building, side: 'south', t, h } });
挂('q-1', 'wall-flag', 'shizheng', 0.12, 3.2); 挂('q-2', 'wall-flag', 'shizheng', 0.88, 3.2); 挂('huo-1', 'wall-torch', 'gongsi', 0.2, 2);

// ---------------- 人 ----------------
城.泊(28, 43).生(28.5, 35.5);
城.信('xin-rotterdam', '鹿特丹来的铜货商', 32, 33 + 1, 'nl-gentleman', { palette: 'olive' }).信('xin-lisbon', '里斯本来买靛蓝的船长', 20, 33, 'ib-gentleman', { palette: 'plum' });
城.块('matou-xi', '公司码头', ['quay', 'work'], [[2, 33, 24, 4]]).块('matou-zhong', '小码头', ['quay', 'work'], [[30, 33, 7, 4]]).块('matou-dong', '船坞码头', ['quay', 'work', 'shipyard'], [[44, 32, 11, 5]])
  .块('shiji', '市集', ['plaza', 'market'], [[19, 8, 17, 5]]).块('xiuqian', '修道院前', ['plaza', 'religious'], [[8, 8, 9, 3]]).块('jiaoqian', '东教堂前', ['plaza', 'religious'], [[43, 8, 7, 3]])
  .块('zhongjie', '酒行街', ['street', 'market'], [[16, 20, 20, 3]]).块('xijie', '客栈街', ['street', 'residential'], [[2, 19, 13, 4]]);
城.点('zao-1', 'work', '钉船板', 50, 33).点('zao-2', 'work', '刨木头', 53, 32).点('diao', 'work', '踩吊车', 24, 35).点('ji', 'work', '记货的数', 16, 33).点('yan', 'work', '数盐袋', 36, 33).点('shui-1', 'fetch-water', '打水', 28, 10).点('dao', 'pray', '进教堂前祷告', 47, 9).点('mai-yu', 'work', '补网', 2, 35);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 干 = (zone) => [{ when: '*', do: 'work', zone }];
城.群('gong-1', 'nl-porter', 'matou-xi', 数(1, 4, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:matou-xi', to: 'door:gongsi', item: 'sack' }, 逛('matou-xi')]).群('gong-2', 'nl-porter', 'matou-zhong', 数(1, 1, 0, 0), [{ when: 'day', do: 'work', zone: 'matou-zhong' }, 逛('matou-zhong')])
  .群('jiang', 'nl-townsman', 'matou-dong', 数(1, 2, 1, 0), [{ when: 'day', do: 'work', zone: 'matou-dong' }, 逛('matou-dong')])
  .群('shui-1', 'nl-sailor', 'matou-xi', 数(1, 2, 2, 1)).群('shui-2', 'nl-sailor', 'matou-zhong', 数(0, 2, 1, 1)).群('shui-3', 'ib-sailor', 'xijie', 数(0, 1, 1, 0))
  .群('fan-1', 'nl-vendor', 'shiji', 数(1, 3, 1, 0), 干('shiji')).群('fan-2', 'nl-vendor', 'xijie', 数(0, 1, 1, 0), 干('xijie'))
  .群('shen', 'nl-gentleman', 'shiji', 数(0, 2, 1, 0), [{ when: 'day', do: 'talk', zone: 'shiji', pause: [8, 16] }, 逛('shiji')]).群('shen-2', 'nl-gentleman', 'zhongjie', 数(0, 1, 1, 0))
  .群('fu-1', 'nl-woman', 'shiji', 数(1, 3, 1, 0)).群('fu-2', 'nl-woman', 'xijie', 数(1, 2, 1, 0)).群('fu-3', 'nl-woman', 'jiaoqian', 数(0, 1, 1, 0))
  .群('min-1', 'nl-townsman', 'zhongjie', 数(1, 1, 1, 0)).群('min-2', 'nl-townsman', 'xiuqian', 数(0, 1, 1, 0)).群('hai', 'nl-child', 'xiuqian', 数(0, 2, 1, 0))
  .群('geng', 'watchman', 'zhongjie', 数(0, 0, 1, 1), [{ when: '*', do: 'patrol', zone: 'zhongjie' }]).群('gou', 'dog', 'xijie', 数(1, 1, 1, 1)).群('ou', 'gull', 'matou-dong', 数(1, 1, 0, 0));
城.写();
