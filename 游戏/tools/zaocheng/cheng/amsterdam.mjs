// 阿姆斯特丹（1700 年前后）：世界的大仓库。运行：node tools/zaocheng/cheng/amsterdam.mjs
import { 开城, 数 } from '../ku.mjs';

const 宽 = 76, 深 = 68, 岸 = 54, 底 = 4; // 水从 z=54 起
const 城 = 开城({
  id: 'amsterdam', 名: '阿姆斯特丹', 样式: 'northern', 宽, 深, 底, 地: 'c', 边: { south: 'water' },
  说明:
    '1700 年前后的阿姆斯特丹（合成布局，凭一般知识）。图的南 = 真实的北，也就是艾河港口，整张图掉了个头。从港口直插水坝广场的是达姆拉克；广场北面是 1655 年的市政厅，西边是新教堂，东边是交易所。为了好玩挪过、缩过的：市政厅真的在广场西侧，交易所真的在广场南边的罗金水道上；西教堂真的在王子运河边，这里和绅士运河并成一条；半圆形的一圈圈运河只画了一条辛格尔河和三条横的水道；大船真的停在港口外面的木桩之间，用驳船装卸，这里画得近。桥是拱起来的石板路，桥洞没有画。',
});

// ---------------- 地：全城一个平面，水道切开，拱桥连上 ----------------
城.铺(0, 岸, 宽, 深 - 岸, '~');
城.铺(0, 47, 宽, 7, 'Q');
城.铺(43, 岸, 3, 7, 'Q').铺(68, 岸, 3, 5, 'Q'); // 主栈桥、东栈桥
城.铺(19, 5, 28, 14, 'f'); // 水坝广场
城.铺(26, 7, 8, 12, 'p'); // 市政厅前的花纹石
城.铺(11, 8, 8, 4, 'f').铺(59, 7, 14, 4, 'f'); // 两座教堂门前
城.铺(0, 20, 27, 6, 'b').铺(33, 23, 19, 6, 'b').铺(47, 5, 12, 6, 'b').铺(56, 15, 20, 4, 'b'); // 沿河的砖路
城.铺(24, 31, 3, 16, 'b').铺(33, 19, 3, 28, 'b').铺(48, 11, 4, 36, 'b').铺(56, 15, 3, 32, 'b');
城.铺(0, 0, 1, 47, 'g').铺(75, 0, 1, 47, 'g').铺(0, 0, 宽, 1, 'g'); // 图边收成草地，不然路会一直往外长
// 水道
城.铺(27, 19, 6, 35, '~'); // 达姆拉克
城.铺(52, 11, 4, 43, '~').铺(56, 11, 18, 4, '~'); // 辛格尔河，往东拐成绅士运河
城.铺(2, 26, 25, 5, '~'); // 西水道
城.铺(33, 29, 19, 4, '~'); // 中水道
// 桥：3 格宽，中间高，每格只差一级，不用台阶
const 桥 = (x, z, w, d, 向) => {
  城.铺(x, z, w, d, 'f');
  const 长 = 向 === 'x' ? w : d;
  for (let i = 0; i < 长; i++) { const 级 = 底 + Math.min(i + 1, 长 - i, 2); 向 === 'x' ? 城.抬(x + i, z, 1, d, 级) : 城.抬(x, z + i, w, 1, 级); }
};
桥(27, 49, 6, 3, 'x'); 桥(27, 37, 6, 3, 'x');
桥(52, 49, 4, 3, 'x'); 桥(52, 37, 4, 3, 'x'); 桥(52, 24, 4, 3, 'x');
桥(64, 11, 3, 4, 'z');
桥(8, 26, 3, 5, 'z'); 桥(24, 26, 3, 5, 'z');
桥(41, 29, 3, 4, 'z'); 桥(33, 29, 3, 4, 'z'); 桥(49, 29, 3, 4, 'z');

// ---------------- 楼 ----------------
const 矮 = { floorHeight: 2 }; // 两层但层高小，看着还是窄高，挡得少
// 北排：身后就是图外，高楼都放这儿
城.楼('shizheng', '市政厅', 'palace', 24, 0, 12, 7, 3, { roof: 'hip', roofTile: 'slate', wall: 'stone', features: ['arcade'], variant: 0 });
城.楼('jiaoyi', '交易所', 'market', 38, 0, 8, 6, 2, { roof: 'hip', wall: 'brick', features: ['arcade', 'belltower'], variant: 0 });
城.楼('xinjiaotang', '新教堂', 'temple', 11, 0, 7, 8, 2, { roof: 'gable', roofTile: 'slate', wall: 'brick', floorHeight: 3, variant: 1 });
城.楼('xijiaotang', '西教堂', 'temple', 62, 0, 7, 7, 2, { roof: 'gable', roofTile: 'slate', wall: 'brick', floorHeight: 2.8, variant: 4 });
城.楼('gaota', '西教堂的高塔', 'landmark', 69, 0, 4, 4, 5, { wall: 'brick', features: ['belltower'], floorHeight: 3, variant: 0 });
城.一排('bei', 0, [[0, 4, 5, 4, { variant: 0 }], [4, 3, 5, 3, { variant: 5 }], [7, 3, 5, 4, { variant: 10 }], [48, 4, 5, 4, { variant: 1 }], [52, 3, 5, 3, { variant: 8, roofTile: 'glazed' }], [55, 4, 5, 4, { variant: 2 }]], { wall: 'brick' });
// 广场上
城.楼('guocheng', '过秤房', 'guild', 20, 13, 5, 4, 1, { roof: 'hip', roofTile: 'slate', wall: 'stone', floorHeight: 2.6, variant: 0 });
// 第二排
城.一排('xi', 16, [[3, 3, 4, 2, { variant: 6 }], [6, 3, 4, 1, { variant: 9, floorHeight: 2.6 }], [14, 3, 4, 1, { variant: 3, wall: 'timber', floorHeight: 2.6 }]], { wall: 'brick', ...矮 });
城.楼('yinfang', '印坊', 'shop', 36, 19, 4, 4, 2, { wall: 'brick', features: ['sign'], ...矮, variant: 1 });
城.一排('zhong', 19, [[40, 3, 4, 1, { variant: 8, roofTile: 'glazed', floorHeight: 2.6 }]], { wall: 'brick', ...矮 });
城.楼('zhubao', '珠宝行', 'shop', 44, 19, 4, 4, 2, { wall: 'plaster', features: ['sign'], ...矮, variant: 2 });
城.一排('dong', 19, [[60, 3, 4, 2, { variant: 0 }], [63, 3, 4, 1, { variant: 7, floorHeight: 2.6 }], [67, 3, 4, 2, { variant: 6, roofTile: 'glazed' }], [70, 3, 4, 1, { variant: 13, floorHeight: 2.6 }]], { wall: 'brick', ...矮 });
// 第三排：后墙直接立在水里
城.楼('buhang', '呢绒行', 'shop', 3, 31, 5, 4, 2, { wall: 'brick', features: ['sign'], ...矮, variant: 5 });
城.楼('xiangliao', '公司香料仓', 'warehouse', 12, 42, 6, 4, 2, { wall: 'brick', floorHeight: 2, variant: 1 });
城.楼('qiangjiang', '枪铁铺', 'shop', 20, 31, 4, 4, 1, { wall: 'timber', features: ['sign', 'chimney'], variant: 1 });
城.楼('kezhan', '三只鲱鱼客栈', 'inn', 36, 33, 5, 4, 2, { wall: 'whitewash', features: ['sign'], ...矮, variant: 2 });
城.楼('zhong-2', null, 'house', 45, 33, 4, 4, 2, { wall: 'brick', ...矮, variant: 11 });
城.一排('nan', 31, [[60, 3, 4, 1, { variant: 14, floorHeight: 2.6 }], [63, 3, 4, 1, { variant: 4, wall: 'plaster', floorHeight: 2.6 }], [71, 4, 4, 1, { variant: 7, wall: 'timber' }]], { wall: 'brick', ...矮 });
城.楼('jiuguan', '水手酒馆', 'tavern', 67, 31, 3, 4, 1, { wall: 'brick', features: ['sign'], variant: 9 });
// 港口前
城.楼('chuanpeng', '船棚', 'shipyard', 2, 43, 6, 4, 1, { wall: 'timber', floorHeight: 2.2, variant: 1 });
城.楼('gangwu', '港务所', 'harbor', 46, 42, 4, 4, 1, { roof: 'hip', wall: 'brick', variant: 0 });
城.楼('cang-1', '粮酒仓', 'warehouse', 60, 42, 4, 4, 1, { wall: 'brick', variant: 2 });
城.楼('gang-1', null, 'house', 40, 42, 3, 4, 1, { wall: 'plaster', variant: 5 });
城.楼('gang-2', null, 'house', 64, 42, 3, 4, 1, { wall: 'brick', variant: 6 });
城.楼('gang-3', null, 'house', 20, 43, 3, 4, 1, { wall: 'brick', variant: 0 });
城.楼('cang-2', '木料仓', 'warehouse', 69, 42, 4, 4, 1, { wall: 'timber', variant: 1 });

// ---------------- 船 ----------------
城.船('dongyin-1', 12, 63, 20, 6, 'indiaman', { label: '东印度公司大船' }).船('dongyin-2', 58, 63.4, 18, 5.6, 'indiaman', { label: '东印度公司大船' });
城.船('sanwei', 32, 61.6, 15, 4.3, 'fluyt', { label: '跑波罗的海的商船' }).船('jinggang', 36, 66.2, 9, 2.8, 'kaag', { sails: 'set', label: '鲱鱼船' });
[[7, 55.6, 8, 2.2, 'x', 'kaag'], [20, 56, 7, 2, 'x', 'kaag'], [30, 56.2, 5, 1.6, 'x'], [41.8, 57, 5, 1.6, 'z'], [47.2, 57, 6, 1.8, 'z'], [53.5, 56, 7, 2, 'x', 'kaag'], [62, 56, 7, 2, 'x', 'kaag'], [72.2, 56.8, 5, 1.6, 'z'],
  // 运河里的驳船和小艇
  [28.4, 23, 6, 1.6, 'z'], [31.5, 28, 7, 1.9, 'z', 'fishing'], [28.4, 33.5, 5, 1.6, 'z'], [31.6, 43.5, 6, 1.6, 'z'], [28.6, 45.5, 6, 1.7, 'z'],
  [53.2, 19.5, 6, 1.6, 'z'], [54.7, 31.5, 6, 1.6, 'z'], [53.2, 44, 6, 1.6, 'z'],
  [60, 13.8, 6, 1.6, 'x'], [70.5, 13.8, 5, 1.6, 'x'], [5, 27.3, 5, 1.5, 'x'], [14.6, 29.6, 6, 1.7, 'x'], [19.5, 27.2, 5, 1.6, 'x'], [38.5, 30.3, 4.4, 1.5, 'x'], [46.6, 30.3, 4, 1.5, 'x'],
].forEach(([x, z, l, b, h, k], i) => 城.船(`xiao-${i + 1}`, x, z, l, b, k, { heading: h }));

// ---------------- 摆设 ----------------
城.摊们([[26, 11, 'red'], [26, 14, 'green'], [32, 11, 'blue'], [32, 14, 'red'], [35, 9, 'green'], [46, 8, 'blue']], 'dam'); // 水坝广场
城.摊们([[41, 24, 'blue'], [41, 26, 'red'], [36, 25, 'green']], 'he').摊们([[41, 38, 'red'], [43, 40, 'green'], [12, 38, 'blue'], [16, 38, 'red'], [9, 40, 'green'], [66, 24, 'blue'], [66, 37, 'red'], [62, 39, 'green'], [35, 50, 'blue'], [38, 50, 'red']], 'jie');
// 榆树：一棵一棵站在水边
城.摆多('tree', [[26, 20], [26, 33], [26, 41], [26, 46], [33, 20], [33, 35], [33, 41], [33, 46], [51, 13], [51, 19], [51, 35], [51, 42],
  [56, 17], [56, 22], [56, 33], [56, 45], [54, 10], [60, 10], [68, 10], [6, 25], [14, 25], [22, 25], [12, 31], [15, 31], [18, 31], [40, 28], [47, 28]], { variant: 0 });
// 后院的树：种在房子背后，镜头本来就看不见的那一排
城.摆多('tree', [[4, 15], [15, 15], [37, 18], [45, 18], [61, 18], [64, 18], [71, 18], [61, 30], [72, 30], [70, 41]], { variant: 0 });
城.摆多('barrel', [[7, 15], [41, 18], [60, 30], [74, 30], [65, 41], [47, 41], [13, 41], [3, 42], [44, 18], [63, 41]]).摆多('cargo-pile', [[15, 41], [4, 42], [71, 41], [39, 18], [6, 15], [68, 18], [64, 30], [68, 30], [42, 41]]).摆多('crate', [[17, 41], [2, 42], [62, 41], [73, 18]], { stack: 2 });
城.摆多('tree', [[20, 1], [22, 3], [36, 1], [60, 1], [74, 1], [0, 23], [75, 28]], { variant: 1 }); // 白杨
城.摆多('lantern', [[26, 22], [26, 35], [26, 43], [33, 22], [33, 27], [33, 37], [33, 43], [51, 14], [51, 22], [51, 34], [51, 43], [56, 19], [56, 31], [56, 43], [49, 9], [56, 10], [70, 10], [70, 15], [63, 15],
  [4, 25], [11, 24], [19, 25], [44, 28], [20, 9], [25, 9], [37, 8], [34, 17], [25, 18], [3, 48], [10, 48], [19, 48], [36, 47], [42, 48], [50, 48], [58, 48], [66, 48], [73, 48], [43, 57], [45, 59], [68, 57],
  [9, 37], [17, 40], [43, 38], [64, 37], [73, 37], [66, 27], [73, 24], [2, 21], [15, 21]]);
城.摆多('bollard', [[2, 53], [6, 53], [10, 53], [15, 53], [20, 53], [24, 53], [36, 53], [40, 53], [48, 53], [58, 53], [62, 53], [66, 53], [73, 53], [43, 60], [45, 56], [70, 57], [26, 31], [33, 33]]);
城.摆('treadwheel-crane', 22, 51).摆('treadwheel-crane', 60, 51);
城.摆多('cargo-pile', [[7, 49], [13, 48], [14, 50], [8, 51], [17, 51], [20, 51], [37, 48], [40, 50], [47, 50], [49, 51], [59, 49], [64, 50], [65, 51], [71, 49], [71, 51], [20, 18], [25, 16], [19, 16], [20, 39], [10, 36], [61, 37], [58, 38], [47, 40], [11, 43]]);
城.摆多('crate', [[8, 49], [13, 50], [18, 51], [48, 50], [64, 51], [70, 49], [25, 14], [67, 44], [4, 38], [44, 36]], { stack: 2 });
城.摆多('crate', [[7, 51], [15, 50], [41, 51], [49, 50], [66, 51], [67, 45], [19, 38], [48, 40], [39, 47]]);
城.摆多('barrel', [[3, 49], [16, 48], [24, 48], [35, 51], [40, 51], [47, 51], [61, 49], [72, 49], [72, 51], [70, 35], [66, 34], [35, 34], [41, 35], [19, 14], [10, 43], [9, 44], [37, 47], [24, 32]]);
城.摆多('handcart', [[18, 49], [28, 16], [57, 24], [60, 38], [38, 41], [11, 40], [35, 15], [46, 48], [23, 24], [66, 23]]);
城.摆多('jars', [[43, 25], [47, 27], [8, 33], [44, 34], [66, 35], [59, 27], [50, 7], [36, 51], [19, 33], [67, 39]]);
城.摆多('spice-baskets', [[11, 45], [19, 42], [34, 50], [28, 12], [28, 13], [34, 12], [43, 24], [14, 38]]);
城.摆多('well', [[20, 33], [66, 29], [44, 39], [8, 13]].slice(1)).摆('fountain', 38, 11);
城.摆多('rope-anchor', [[3, 51], [12, 52], [37, 51], [63, 48], [57, 51], [9, 47], [50, 52]]);
城.摆('net-rack', 14, 47).摆('net-rack', 72, 47).摆('fish-rack', 40, 48).摆('fish-rack', 3, 41);
城.拉('qi-1', 'bunting', [26, 9], [34, 9], 3.4).拉('qi-2', 'bunting', [26, 17], [33, 17], 3.4).拉('qi-3', 'bunting', [36, 39], [44, 39]);
城.拉('yi-1', 'laundry-line', [61, 25], [65, 25], 2.3).拉('yi-2', 'laundry-line', [19, 40], [23, 40], 2.3).拉('yi-3', 'laundry-line', [5, 12], [10, 12], 2.3).拉('yi-4', 'laundry-line', [69, 27], [73, 27], 2.3);
const 挂 = (id, type, building, t, h) => 城.props.push({ id, type, attach: { building, side: 'south', t, h } });
挂('q-1', 'wall-flag', 'gangwu', 0.15, 2.3); 挂('q-2', 'wall-flag', 'shizheng', 0.12, 6); 挂('q-3', 'wall-flag', 'shizheng', 0.88, 6); 挂('huo-1', 'wall-torch', 'xiangliao', 0.2, 2.2); 挂('huo-2', 'wall-torch', 'xiangliao', 0.8, 2.2);

// ---------------- 人 ----------------
城.泊(44, 59).生(44.5, 50.5);
城.信('xin-london', '伦敦来的英国商人', 41, 49, 'en-gentleman').信('xin-danzig', '但泽来的粮商', 48, 48, 'nl-townsman', { palette: 'ochre' })
  .信('xin-livorno', '里窝那来的意大利商人', 34, 13, 'it-gentleman', { palette: 'plum' }).信('xin-elmina', '埃尔米纳来的金砂商人', 58, 50, 'wa-merchant', { palette: 'olive' })
  .信('xin-batavia', '巴达维亚回来的公司商务员', 21, 49, 'nl-gentleman').信('xin-rotterdam', '鹿特丹来的烟草商', 71, 47 + 1, 'nl-townsman', { palette: 'teal' }).信('xin-nantes', '南特来的糖商', 37, 50, 'en-gentleman', { palette: 'plum' }).信('xin-malaga', '马拉加来的酒商', 46, 52, 'ib-gentleman', { palette: 'olive' })
  .信('xin-bergen', '卑尔根来的皮货船长', 28, 50, 'nl-sailor', { palette: 'olive' }).信('xin-riga', '里加来的桅木商', 65, 49, 'nl-gentleman', { palette: 'plum' }).信('xin-konigsberg', '柯尼斯堡来的琥珀商', 53, 50, 'nl-townsman', { palette: 'plum' });
城.信('xin-cape-town', '开普敦来的酒农', 32, 50, 'nl-townsman', { palette: 'olive' });
城.块('matou-xi', '西码头', ['quay', 'work'], [[1, 48, 25, 5]]).块('matou-zhong', '中码头', ['quay', 'work'], [[34, 48, 7, 5], [48, 48, 3, 5]]).块('matou-dong', '东码头', ['quay', 'work'], [[57, 48, 18, 5]])
  .块('guangchang', '水坝广场', ['plaza', 'market', 'official'], [[26, 8, 10, 10]]).块('jiaoyiqian', '交易所前', ['plaza', 'official'], [[38, 8, 8, 2]]).块('chengqian', '过秤房前', ['plaza', 'work'], [[20, 18, 6, 2]])
  .块('jiaotangqian', '新教堂前', ['plaza', 'religious'], [[11, 9, 9, 4]]).块('xihe', '西水道边', ['street', 'residential'], [[1, 21, 22, 4]]).块('xijie', '呢绒街', ['street', 'market'], [[2, 36, 22, 5]])
  .块('zhonghe', '中水道边', ['street', 'market'], [[34, 24, 17, 4]]).块('zhongjie', '客栈街', ['street', 'market'], [[34, 38, 11, 3]])
  .块('shenshi', '绅士运河', ['street', 'residential'], [[48, 6, 12, 4]]).块('xijiao', '西教堂前', ['plaza', 'religious'], [[60, 8, 14, 2]])
  .块('dongjie', '约丹街', ['street', 'residential'], [[57, 24, 17, 5]]).块('dongjie-2', '酒馆街', ['street', 'market'], [[57, 36, 17, 4]]).块('chuanpengqian', '船棚前', ['shipyard', 'work'], [[1, 48, 11, 5]]);
城.点('zao-1', 'work', '刨船板', 2, 48).点('zao-2', 'work', '捻缝', 8, 48).点('zao-3', 'work', '搓缆', 9, 50).点('cheng-1', 'work', '过秤', 21, 18).点('cheng-2', 'work', '记账', 23, 18)
  .点('diao-1', 'work', '踩吊车', 21, 52).点('diao-2', 'work', '踩吊车', 62, 52).点('shui-1', 'fetch-water', '打水', 65, 29).点('shui-2', 'fetch-water', '打水', 45, 39).点('kan', 'look-out', '看船', 69, 57).点('dao', 'pray', '进教堂前祷告', 16, 10).点('gang-1', 'guard', '市政厅站岗', 28, 8).点('gang-2', 'guard', '市政厅站岗', 32, 8);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: '*', do: 'work', zone }];
城.群('gong-1', 'nl-porter', 'matou-xi', 数(2, 4, 2, 0), [{ when: 'day', do: 'carry', from: 'zone:matou-xi', to: 'door:xiangliao', item: 'sack' }, 逛('matou-xi')])
  .群('gong-2', 'nl-porter', 'matou-dong', 数(1, 4, 2, 0), [{ when: 'day', do: 'carry', from: 'zone:matou-dong', to: 'door:cang-1', item: 'barrel' }, 逛('matou-dong')])
  .群('gong-3', 'nl-porter', 'chengqian', 数(1, 2, 1, 0), 干('chengqian')).群('diao', 'nl-porter', 'matou-xi', 数(0, 2, 0, 0), 干('matou-xi')).群('jiang', 'nl-townsman', 'chuanpengqian', 数(1, 3, 1, 0), [{ when: 'day', do: 'work', zone: 'chuanpengqian' }, 逛('chuanpengqian')])
  .群('shui-1', 'nl-sailor', 'matou-zhong', 数(1, 4, 3, 2)).群('shui-2', 'nl-sailor', 'matou-dong', 数(1, 2, 2, 1)).群('shui-3', 'en-sailor', 'matou-zhong', 数(0, 1, 1, 0)).群('shui-4', 'nl-sailor', 'dongjie-2', 数(0, 1, 3, 1))
  .群('fan-1', 'nl-vendor', 'guangchang', 数(1, 5, 3, 0), 干('guangchang')).群('fan-2', 'nl-vendor', 'zhonghe', 数(0, 3, 1, 0), 干('zhonghe')).群('fan-3', 'nl-vendor', 'xijie', 数(1, 3, 1, 0), 干('xijie')).群('fan-4', 'nl-vendor', 'zhongjie', 数(0, 2, 1, 0), 干('zhongjie')).群('fan-5', 'nl-vendor', 'matou-zhong', 数(1, 2, 0, 0), 干('matou-zhong')).群('fan-6', 'nl-vendor', 'dongjie-2', 数(0, 2, 1, 0), 干('dongjie-2'))
  .群('shen-1', 'nl-gentleman', 'jiaoyiqian', 数(0, 3, 1, 0), 聊('jiaoyiqian')).群('shen-2', 'nl-gentleman', 'shenshi', 数(1, 2, 2, 0)).群('shen-3', 'nl-gentleman', 'guangchang', 数(0, 2, 2, 0))
  .群('fu-1', 'nl-woman', 'guangchang', 数(1, 3, 2, 0)).群('fu-2', 'nl-woman', 'xihe', 数(1, 2, 2, 0)).群('fu-3', 'nl-woman', 'zhonghe', 数(1, 2, 1, 0)).群('fu-4', 'nl-woman', 'dongjie', 数(1, 2, 1, 0)).群('fu-5', 'nl-woman', 'xijiao', 数(1, 2, 1, 0))
  .群('min-1', 'nl-townsman', 'xijie', 数(1, 2, 2, 0)).群('min-2', 'nl-townsman', 'zhongjie', 数(0, 2, 2, 1)).群('min-3', 'nl-townsman', 'jiaotangqian', 数(1, 2, 1, 0)).群('min-4', 'nl-townsman', 'xihe', 数(0, 2, 1, 0))
  .群('hai-1', 'nl-child', 'dongjie', 数(0, 2, 1, 0)).群('hai-2', 'nl-child', 'guangchang', 数(0, 2, 0, 0))
  .群('geng-1', 'watchman', 'guangchang', 数(0, 0, 1, 2), [{ when: '*', do: 'patrol', zone: 'guangchang' }]).群('geng-2', 'watchman', 'zhonghe', 数(0, 0, 0, 1), [{ when: '*', do: 'patrol', zone: 'zhonghe' }])
  .群('gou', 'dog', 'xijie', 数(1, 1, 1, 1)).群('gezi', 'pigeon', 'guangchang', 数(1, 2, 1, 0)).群('ou', 'gull', 'matou-zhong', 数(1, 2, 1, 0));
城.写();
