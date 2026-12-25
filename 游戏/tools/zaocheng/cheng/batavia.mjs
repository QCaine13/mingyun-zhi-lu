// 巴达维亚（1700 年前后）：公司在亚洲的脑袋。运行：node tools/zaocheng/cheng/batavia.mjs
import { 开城, 数 } from '../ku.mjs';

const 宽 = 76, 深 = 68, 岸 = 52, 底 = 4; // 海从 z=52 起
const 城 = 开城({
  id: 'batavia', 名: '巴达维亚', 样式: 'northern', 宽, 深, 底, 地: 'e', 边: { south: 'water', north: 'land' },
  说明:
    '1700 年前后的巴达维亚（合成布局，凭一般知识）。图的南 = 真实的北，也就是爪哇海；整张图转了 180 度，所以真实的东岸在图的左边。中间直通海口的是大河（芝利翁河），东岸海口是公司的城堡，城堡后面是市政厅广场，西岸海口是船厂和货仓。为了好玩挪过、缩过的：真的城堡是四角菱形棱堡围着一大片院子，这里缩成一座四角圆塔的方堡，只画了东边一段围墙；城墙没有画；十字教堂真的在广场西侧，这里挪到了东侧，也没有画出十字形的平面；真的运河有十几条，这里大河之外只画三条；1700 年的市政厅是旧楼，带小圆塔的样子接近 1710 年落成的新楼；华人街和观音亭靠到了一起，真的观音亭在城墙外南边；大船真的停在外海，靠驳船装卸，这里画得近。爪哇的船没有专门的船型，用独木舟、舢板和小渔船代替。桥洞没有画。',
});

// ---------------- 地：全城一个平面，水道切得横平竖直 ----------------
城.铺(0, 岸, 宽, 深 - 岸, '~').铺(0, 45, 宽, 7, 'Q');
城.铺(11, 7, 17, 13, 'f').铺(15, 9, 8, 9, 'p'); // 市政厅广场
城.铺(1, 0, 10, 8, 'g').铺(3, 8, 5, 3, 'f'); // 教堂的草地
城.铺(1, 22, 33, 2, 'b').铺(40, 22, 17, 2, 'b').铺(31, 0, 3, 45, 'b').铺(40, 0, 3, 45, 'b'); // 沿河沿运河的砖路
城.铺(55, 8, 2, 37, 'b').铺(60, 8, 2, 37, 'b').铺(23, 28, 2, 17, 'b');
城.铺(4, 28, 15, 17, 'g').铺(8, 36, 3, 9, 'f').铺(5, 41, 14, 3, 's').铺(8, 41, 3, 3, 'f'); // 城堡的操场
城.铺(0, 0, 1, 45, 'g').铺(75, 0, 1, 45, 'g'); // 图边收成草地
城.铺(0, 0, 宽, 1, 'g').铺(62, 39, 13, 6, 's'); // 船厂的沙地
// 水道
城.铺(34, 0, 6, 岸, '~'); // 大河
城.铺(2, 24, 32, 4, '~').铺(2, 28, 3, 15, '~').铺(19, 28, 4, 24, '~'); // 虎运河，绕过城堡
城.铺(57, 12, 3, 40, '~').铺(40, 24, 17, 4, '~'); // 西边的运河
// 桥：3 格宽，中间高，每格只差一级，不用台阶
const 桥 = (x, z, w, d, 向) => {
  城.铺(x, z, w, d, 'f');
  const 长 = 向 === 'x' ? w : d;
  for (let i = 0; i < 长; i++) { const 级 = 底 + Math.min(i + 1, 长 - i, 2); 向 === 'x' ? 城.抬(x + i, z, 1, d, 级) : 城.抬(x, z + i, w, 1, 级); }
};
桥(34, 46, 6, 3, 'x'); 桥(34, 34, 6, 3, 'x'); 桥(34, 18, 6, 3, 'x');
桥(19, 46, 4, 3, 'x'); 桥(15, 24, 3, 4, 'z'); 桥(31, 24, 3, 4, 'z');
桥(40, 24, 3, 4, 'z'); 桥(53, 24, 3, 4, 'z');
桥(57, 46, 3, 3, 'x'); 桥(57, 34, 3, 3, 'x'); 桥(57, 18, 3, 3, 'x');
城.铺(45, 岸, 3, 7, 'Q').铺(8, 岸, 3, 5, 'Q').铺(68, 岸, 3, 4, 'Q'); // 主栈桥、城堡栈桥、船厂栈桥

// ---------------- 楼：白墙橙瓦，低矮 ----------------
const 白 = { wall: 'whitewash', roofTile: 'terracotta', floorHeight: 2.1 }, 四坡 = { ...白, roof: 'hip' }, 华 = { style: 'chinese', roofTile: 'terracotta' };
// 北排
城.楼('jiaotang', '十字教堂', 'temple', 2, 0, 7, 7, 2, { ...白, roof: 'gable', floorHeight: 2.5, variant: 2 });
城.楼('shizheng', '市政厅', 'palace', 13, 0, 11, 7, 2, { ...四坡, floorHeight: 2.8, features: ['arcade'], variant: 0 });
城.楼('bei-1', null, 'house', 27, 0, 4, 5, 2, { ...白, variant: 1 });
城.楼('bei-2', null, 'house', 43, 0, 4, 5, 2, { ...白, variant: 2 });
城.楼('bei-3', '参事的宅子', 'house', 49, 0, 7, 5, 2, { ...四坡, features: ['balcony'], variant: 4 });
城.楼('guanyin', '观音亭', 'temple', 62, 0, 8, 6, 1, { ...华, roof: 'gable', wall: 'brick', floorHeight: 3, variant: 0 });
// 第二排：广场两边
城.楼('er-2', null, 'house', 2, 15, 5, 4, 1, { ...白, floorHeight: 2.6, variant: 1 });
城.楼('buhang', '布行', 'shop', 26, 13, 5, 4, 1, { ...白, floorHeight: 2.6, features: ['sign'], variant: 3 });
城.楼('kezhan', '椰子客栈', 'inn', 43, 13, 6, 4, 2, { ...四坡, floorHeight: 1.9, features: ['sign', 'balcony'], variant: 5 });
城.楼('zhubao', '公司珠宝柜', 'shop', 51, 13, 4, 4, 1, { ...白, floorHeight: 2.5, features: ['sign'], variant: 1 });
城.楼('huaren', '华人街瓷茶铺', 'shop', 62, 13, 6, 4, 1, { ...华, roof: 'hip', wall: 'brick', features: ['sign'], floorHeight: 2.7, variant: 1 });
城.楼('hua-1', null, 'house', 70, 13, 4, 4, 1, { ...华, wall: 'whitewash', variant: 0 });
// 城堡：四角圆塔，北墙直接立在运河里
城.楼('chengbao', '巴达维亚城堡', 'landmark', 5, 28, 8, 8, 2, { roof: 'flat', wall: 'whitewash', roofTile: 'terracotta', features: ['crenellated'], floorHeight: 2.3, variant: 0 });
// 第三排
城.楼('xiangliao', '公司香料仓', 'warehouse', 25, 28, 6, 4, 2, { ...白, floorHeight: 2, variant: 0 });
城.楼('liangshi', '米市', 'shop', 44, 28, 6, 4, 1, { ...四坡, floorHeight: 2.6, features: ['sign', 'arcade'], variant: 2 });
城.楼('tanghang', '糖行', 'shop', 62, 28, 5, 4, 1, { ...华, roof: 'hip', wall: 'whitewash', floorHeight: 2.7, variant: 4 });
城.楼('hua-2', null, 'house', 70, 28, 4, 4, 1, { ...华, wall: 'brick', variant: 12 });
// 海口一排：都是一层
城.楼('yushi', '鱼市', 'market', 25, 40, 6, 4, 1, { ...四坡, features: ['arcade'], variant: 1 });
城.楼('gangwu', '港务所', 'harbor', 43, 40, 5, 4, 1, { ...四坡, floorHeight: 2.4, variant: 0 });
城.楼('cang-2', '公司木料仓', 'warehouse', 51, 40, 4, 4, 1, { ...白, floorHeight: 2.6, variant: 2 });
城.楼('chuanchang', '船厂铁铺', 'shipyard', 63, 39, 8, 4, 1, { wall: 'timber', roofTile: 'terracotta', variant: 1 });

// ---------------- 船 ----------------
城.船('gongsi-1', 21, 62, 20, 6, 'indiaman', { label: '要回荷兰的公司大船' }).船('gongsi-2', 65, 62, 18, 5.6, 'indiaman', { label: '从长崎回来的公司船' });
城.船('zhongguo', 43, 64.2, 14, 4.4, 'junk', { label: '厦门来的中国船' });
[[5, 57, 7, 2, 'x', 'fishing'], [14.5, 55, 6, 1, 'x', 'dugout'], [28.5, 54, 6, 1.8, 'x', 'sampan'], [36.8, 55, 7, 2, 'z', 'fishing'], [41, 54, 5, 1.6, 'x'], [51.5, 54, 6, 1.8, 'x', 'sampan'], [58.5, 55, 6, 1, 'z', 'dugout'], [64, 54, 6, 1, 'x', 'dugout'], [73, 55, 5, 1.6, 'z'], [7, 65, 7, 2.1, 'x', 'fishing', 'set'],
  // 河里和运河里
  [35.5, 6, 6, 1.7, 'z', 'sampan'], [38, 12, 6, 1, 'z', 'dugout'], [35.6, 27, 7, 1.9, 'z', 'fishing'], [38.2, 29, 6, 1.6, 'z'], [35.6, 41, 6, 1.7, 'z', 'sampan'], [38.2, 40.5, 6, 1, 'z', 'dugout'],
  [8, 25.5, 6, 1.5, 'x'], [24, 26.6, 6, 1, 'x', 'dugout'], [21, 34, 6, 1.7, 'z', 'sampan'], [20.3, 41.5, 5, 1.5, 'z'], [48, 26.4, 6, 1.6, 'x', 'sampan'], [58.6, 28.5, 6, 1.5, 'z'], [58.4, 41, 6, 1, 'z', 'dugout'],
].forEach(([x, z, l, b, h, k, 帆], i) => 城.船(`xiao-${i + 1}`, x, z, l, b, k, { heading: h, ...(帆 ? { sails: 帆 } : {}) }));

// ---------------- 摆设 ----------------
// 城堡只画东边和东南角一段围墙，其余用矮石栏，免得挡住院子
for (let z = 29; z <= 42; z++) if (z !== 29 && z !== 42) 城.摆('wall', 18, z);
城.摆('tower', 18, 29).摆('tower', 18, 42);
城.摆多('balustrade', [5, 6, 7, 12, 13, 14, 15, 16, 17].map((x) => [x, 43]));
城.摊们([[13, 12, 'red'], [13, 16, 'blue'], [23, 11, 'green'], [23, 16, 'red'], [16, 18, 'green']], 'guang'); // 广场
城.摊们([[24, 45, 'blue'], [31, 45, 'red'], [25, 47, 'green'], [30, 47, 'blue']], 'yu'); // 鱼市
城.摊们([[62, 20, 'red'], [68, 18, 'green'], [71, 20, 'red'], [62, 9, 'green'], [71, 9, 'red'], [68, 35, 'blue'], [61, 35, 'red']], 'hua'); // 华人街
城.摊们([[50, 19, 'blue'], [44, 35, 'green'], [51, 35, 'red'], [52, 31, 'blue']], 'zhong');
const 椰 = 6, 蕉 = 11, 槟榔 = 12, 阔叶 = 0, 木棉 = 9;
城.摆多('tree', [[0, 0], [0, 12], [0, 25], [0, 38], [75, 0], [75, 12], [75, 25], [75, 37],
  [10, 0], [12, 5], [25, 1], [32, 1], [41, 1], [48, 1], [57, 1], [58, 4], [61, 1], [71, 1],
  [33, 6], [33, 13], [33, 31], [40, 7], [40, 14], [40, 30],
  [6, 23], [22, 23], [56, 11], [56, 31], [60, 24],
  [5, 37], [5, 40], [17, 30], [73, 40]], { variant: 椰 });
城.摆多('tree', [[10, 6], [57, 5], [16, 41], [32, 9]], { variant: 阔叶 });
城.摆多('tree', [[1, 2], [26, 3], [48, 2], [42, 4], [60, 5], [73, 3], [8, 16], [32, 15], [50, 15], [69, 15], [14, 29], [43, 30], [51, 29], [68, 29], [50, 42]], { variant: 蕉 });
城.摆多('tree', [[31, 4], [58, 7], [55, 29], [31, 30]], { variant: 槟榔 });
// 第二排房子背后的蕉园：那里被屋子挡住，种满了人就不会走进去看不见
城.摆多('tree', [[3, 14], [5, 14], [26, 12], [28, 12], [30, 12], [43, 12], [45, 12], [47, 12], [51, 12], [53, 12], [63, 12], [65, 12], [67, 12], [71, 12], [73, 12]], { variant: 蕉 });
城.摆多('jars', [[4, 14], [27, 12], [44, 12], [54, 12], [64, 12], [70, 12]]).摆多('barrel', [[29, 12], [46, 12], [52, 12], [66, 12], [72, 12]]);
// 海口一排背后也一样：靠墙堆着货和蕉丛
城.摆多('tree', [[26, 39], [29, 39], [44, 39], [46, 39], [52, 39], [64, 38], [67, 38], [70, 38]], { variant: 蕉 });
城.摆多('barrel', [[25, 39], [28, 39], [43, 39], [53, 39], [66, 38]]).摆多('crate', [[27, 39], [45, 39], [51, 39], [63, 38], [69, 38]]).摆多('jars', [[30, 39], [47, 39], [54, 39], [65, 38], [68, 38]]);
城.摆('tree', 10, 3, { variant: 木棉 });
城.摆多('lantern', [[12, 8], [25, 8], [12, 18], [27, 19], [2, 11], [1, 20], [9, 20], [33, 9], [40, 10], [48, 8], [48, 18], [55, 18], [61, 8], [67, 9], [73, 11], [61, 17], [74, 18], [16, 22], [29, 22], [33, 18], [45, 22], [55, 22], [66, 24], 
  [24, 34], [33, 42], [40, 34], [50, 34], [55, 34], [61, 33], [7, 38], [12, 38], [5, 47], [17, 47], [33, 49], [40, 45], [50, 46], [61, 46], [72, 46], [45, 56], [47, 58], [10, 55], [70, 54]]);
城.摆多('bollard', [[2, 51], [7, 51], [12, 51], [16, 51], [25, 51], [31, 51], [42, 51], [50, 51], [55, 51], [62, 51], [67, 51], [73, 51], [45, 58], [47, 55], [8, 56], [68, 55]]);
城.摆('treadwheel-crane', 51, 50).摆('treadwheel-crane', 28, 50);
城.摆多('cargo-pile', [[26, 48], [31, 49], [49, 48], [55, 49], [63, 48], [65, 49], [73, 50], [3, 49], [13, 49], [24, 30], [32, 34], [56, 43], [49, 41], [31, 42], [73, 38]]);
城.摆多('crate', [[27, 48], [50, 48], [64, 48], [24, 31], [50, 41]], { stack: 2 });
城.摆多('crate', [[4, 49], [48, 50], [14, 49], [24, 29], [53, 50], [62, 49], [55, 42], [43, 37]]);
城.摆多('barrel', [[49, 50], [66, 50], [2, 49], [15, 50], [51, 31], [72, 42], [61, 29], [42, 43], [48, 43], [50, 13]]);
城.摆多('spice-baskets', [[24, 32], [31, 31], [31, 32], [24, 33], [27, 35], [48, 35], [55, 31], [14, 14], [24, 13], [63, 22], [66, 20]]);
城.摆多('jars', [[68, 14], [61, 14], [61, 15], [68, 31], [67, 30], [74, 15], [50, 30], [42, 14], [1, 16], [31, 14], [66, 11], [72, 32]]);
城.摆多('well', [[24, 18], [53, 10], [72, 22], [29, 9], [16, 40]]).摆('fountain', 19, 12);
城.摆多('rope-anchor', [[6, 49], [17, 50], [24, 50], [43, 50], [60, 50], [71, 50], [65, 44], [72, 44]]);
城.摆('net-rack', 0, 47).摆('fish-rack', 23, 42).摆('fish-rack', 32, 44).摆('beached-canoe', 63, 45).摆('net-rack', 73, 46);
城.拉('qi-1', 'bunting', [14, 11], [22, 11], 3.4).拉('qi-2', 'bunting', [62, 23], [70, 23], 3).拉('qi-3', 'bunting', [63, 8], [70, 8], 3.2).拉('qi-4', 'bunting', [24, 46], [32, 46], 3);
城.拉('yi-1', 'laundry-line', [44, 7], [49, 7], 2.3).拉('yi-2', 'laundry-line', [3, 21], [7, 21], 2.3).拉('yi-3', 'laundry-line', [70, 19], [74, 19], 2.3).拉('yi-4', 'laundry-line', [69, 33], [73, 33], 2.3);

// ---------------- 人 ----------------
城.泊(46, 57).生(46.5, 49.5);
城.信('xin-surat', '苏拉特来的莫卧儿商人', 32, 47, 'mg-merchant').信('xin-amsterdam', '阿姆斯特丹来的公司商务员', 43, 47, 'nl-gentleman')
  .信('xin-coromandel', '马德拉斯来的布商', 50, 47, 'in-merchant').信('xin-fujian', '泉州来的船主', 56, 49, 'min-gentry').信('xin-nagasaki', '长崎来的通词', 40, 49, 'jp-merchant').信('xin-guangzhou', '广州来的船主', 60, 48, 'min-gentry', { palette: 'plum' });
城.信('xin-cape-town', '从开普敦开过来的船长', 67, 48, 'nl-sailor', { palette: 'teal' }).信('xin-darwin', '从达尔文回来的海参船主', 36, 47, 'mk-merchant', { palette: 'ochre' });
城.块('matou-zhong', '主码头', ['quay', 'work'], [[41, 46, 15, 5]]).块('matou-dong', '城堡码头', ['quay', 'work'], [[1, 46, 17, 5]]).块('yushichang', '鱼市码头', ['quay', 'market'], [[23, 45, 10, 6]]).块('chuanchangtan', '船厂', ['shipyard', 'work'], [[61, 44, 13, 7]])
  .块('guangchang', '市政厅广场', ['plaza', 'market', 'official'], [[12, 8, 14, 12]]).块('jiaotangqian', '教堂前', ['plaza', 'religious'], [[2, 8, 8, 3]]).块('jiaotangjie', '教堂街', ['street', 'residential'], [[1, 20, 10, 3]])
  .块('dongan', '大河东岸', ['street', 'residential'], [[26, 18, 7, 5]]).块('xiangliaoqian', '香料仓前', ['work', 'market'], [[24, 34, 9, 5]]).块('caochang', '城堡操场', ['military', 'gate'], [[6, 37, 11, 5]])
  .块('xian', '大河西岸', ['street', 'residential'], [[41, 6, 14, 6]]).块('kezhanjie', '客栈街', ['street', 'market'], [[42, 18, 13, 5]]).块('mijie', '米市街', ['street', 'market'], [[42, 33, 13, 6], [51, 31, 4, 2]])
  .块('miaoqian', '观音亭前', ['plaza', 'religious'], [[61, 7, 13, 5]]).块('huarenjie', '华人街', ['street', 'market'], [[61, 18, 13, 6]]).块('tangjie', '糖行街', ['street', 'market'], [[61, 33, 13, 5]]);
城.点('zao-1', 'work', '刨船板', 64, 47).点('zao-2', 'work', '捻缝', 68, 46).点('zao-3', 'work', '搓缆', 70, 48).点('zao-4', 'work', '熬松脂', 66, 48).点('diao-1', 'work', '踩吊车', 53, 49).点('diao-2', 'work', '踩吊车', 27, 50)
  .点('shao-1', 'guard', '城堡站岗', 7, 37).点('shao-2', 'guard', '城堡站岗', 11, 38).点('shao-3', 'guard', '市政厅站岗', 16, 9).点('bai', 'pray', '在观音亭前上香', 64, 8, { facing: 'up' }).点('bai-2', 'pray', '在观音亭前上香', 67, 8, { facing: 'up' })
  .点('shai-1', 'work', '晒丁香', 26, 36).点('shai-2', 'work', '过秤', 30, 36).点('shui-1', 'fetch-water', '打水', 25, 18).点('shui-2', 'fetch-water', '打水', 72, 23).点('kan', 'look-out', '看船', 9, 55);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: '*', do: 'work', zone }];
城.群('gong-1', 'ba-porter', 'matou-zhong', 数(2, 2, 2, 0), [{ when: 'day', do: 'carry', from: 'zone:matou-zhong', to: 'door:cang-2', item: 'crate' }, 逛('matou-zhong')])
  .群('gong-2', 'ba-porter', 'xiangliaoqian', 数(1, 3, 1, 0), [{ when: 'day', do: 'carry', from: 'door:xiangliao', to: 'zone:yushichang', item: 'sack' }, 逛('xiangliaoqian')])
  .群('gong-3', 'ba-townsman', 'xiangliaoqian', 数(1, 2, 0, 0), 干('xiangliaoqian')).群('gong-4', 'min-porter', 'tangjie', 数(1, 2, 1, 0), [{ when: 'day', do: 'carry', from: 'door:tanghang', to: 'zone:chuanchangtan', item: 'jar' }, 逛('tangjie')])
  .群('jiang', 'ba-townsman', 'chuanchangtan', 数(1, 4, 1, 0), [{ when: 'day', do: 'work', zone: 'chuanchangtan' }, 逛('chuanchangtan')]).群('jiang-2', 'nl-townsman', 'matou-zhong', 数(0, 1, 0, 0))
  .群('shui-1', 'nl-sailor', 'matou-zhong', 数(1, 3, 3, 1)).群('shui-2', 'nl-sailor', 'matou-dong', 数(1, 2, 1, 0)).群('shui-3', 'min-sailor', 'matou-zhong', 数(0, 2, 1, 0)).群('shui-4', 'nl-sailor', 'kezhanjie', 数(0, 1, 2, 1))
  .群('fan-1', 'ba-vendor', 'guangchang', 数(0, 3, 2, 0), 干('guangchang')).群('fan-2', 'ba-vendor', 'yushichang', 数(3, 3, 1, 0), 干('yushichang')).群('fan-3', 'min-vendor', 'huarenjie', 数(0, 3, 2, 0), 干('huarenjie')).群('fan-4', 'min-vendor', 'miaoqian', 数(0, 2, 1, 0), 干('miaoqian')).群('fan-5', 'ba-vendor', 'mijie', 数(0, 2, 1, 0), 干('mijie')).群('fan-6', 'min-vendor', 'tangjie', 数(0, 2, 1, 0), 干('tangjie'))
  .群('fan-7', 'ba-vendor', 'kezhanjie', 数(0, 1, 0, 0), 干('kezhanjie')).群('diao', 'ba-porter', 'matou-zhong', 数(0, 1, 0, 0), 干('matou-zhong')).群('shen-1', 'nl-gentleman', 'guangchang', 数(0, 2, 2, 0)).群('shen-2', 'nl-gentleman', 'xian', 数(0, 2, 2, 0)).群('dong', 'min-gentry', 'huarenjie', 数(1, 2, 1, 0), 聊('huarenjie'))
  .群('fu-1', 'nl-woman', 'jiaotangqian', 数(1, 2, 1, 0)).群('fu-2', 'ba-woman', 'dongan', 数(1, 2, 1, 0)).群('fu-3', 'ba-woman', 'yushichang', 数(1, 2, 1, 0)).群('fu-4', 'min-woman', 'miaoqian', 数(1, 2, 1, 0)).群('fu-5', 'ba-woman', 'mijie', 数(0, 1, 1, 0)).群('fu-6', 'nl-woman', 'xian', 数(0, 1, 1, 0))
  .群('min-1', 'ba-townsman', 'guangchang', 数(0, 2, 2, 0)).群('min-2', 'min-townsman', 'huarenjie', 数(0, 2, 2, 0)).群('min-3', 'ba-townsman', 'kezhanjie', 数(0, 1, 2, 0)).群('min-4', 'ba-townsman', 'jiaotangjie', 数(0, 1, 1, 0)).群('min-5', 'min-townsman', 'tangjie', 数(0, 1, 1, 0))
  .群('hai-1', 'ba-child', 'dongan', 数(0, 2, 1, 0)).群('hai-2', 'min-child', 'huarenjie', 数(0, 2, 1, 0)).群('hai-3', 'nl-child', 'jiaotangqian', 数(0, 1, 0, 0))
  .群('bing', 'watchman', 'caochang', 数(1, 1, 1, 1), 干('caochang')).群('bing-2', 'watchman', 'caochang', 数(1, 2, 1, 1), [{ when: '*', do: 'patrol', zone: 'caochang' }]).群('geng', 'watchman', 'guangchang', 数(0, 0, 1, 1), [{ when: '*', do: 'patrol', zone: 'guangchang' }]).群('geng-2', 'min-watchman', 'huarenjie', 数(0, 0, 0, 1), [{ when: '*', do: 'patrol', zone: 'huarenjie' }])
  .群('gou', 'dog', 'yushichang', 数(1, 1, 1, 1)).群('gezi', 'pigeon', 'guangchang', 数(1, 2, 1, 0)).群('ou', 'gull', 'yushichang', 数(2, 2, 1, 0));
// 城堡朝海的炮
城.摆多('cannon', [[5, 41], [13, 41], [15, 41]]);
城.写();
