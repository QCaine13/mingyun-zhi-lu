// 马尼拉（1700 年前后）：大帆船一年来一次。运行：node tools/zaocheng/cheng/manila.mjs
import { 开城, 数 } from '../ku.mjs';

const 宽 = 74, 深 = 66, 岸 = 50; // 海从 z=50 起
const 城 = 开城({
  id: 'manila', 名: '马尼拉', 样式: 'iberian', 宽, 深, 底: 4, 地: 'g', 边: { south: 'water' },
  说明:
    '1700 年前后的马尼拉，西班牙在亚洲的都城（合成布局，凭一般知识）。图的南 = 真实的西，也就是马尼拉湾；帕西格河从北边流下来入海，图右（东）是真实的南岸，石墙围着的西班牙城；图左（西）是真实的北岸。为了好玩挪过、缩过的：华人市场八连（巴里安）真的在南岸、墙城的东北门外，隔着护城壕，这里和对岸的岷伦洛合成一片，搬到河对面，好让一座石桥把两半城连起来；真的大石桥更长，桥孔这里画不出，用桥墩示意。圣地亚哥堡真的守在河口，位置不变，缩小了很多。大教堂和总督府真的都在大广场边上，广场缩小了。城墙真的围成一圈，这里只画河边一段和海边城门一段。大帆船真的多停在甲米地，这里泊在城下。船厂真的在城外别处，挪到了码头东头。海边的高脚棚屋借用茅草屋，画不出高脚。八连里的会所是示意。',
});
const 楼 = 城.楼;

// ---------------- 地 ----------------
// 八连一岸 4 级；墙城 6 级；码头都是 4 级；桥面 10 级
const 河 = 34, 河宽 = 8; // 河占 x=34–41
城.铺(0, 岸, 宽, 深 - 岸, '~').铺(河, 0, 河宽, 岸, '~');
城.抬(42, 0, 32, 44, 6);
城.铺(0, 40, 11, 4, 's').铺(0, 44, 9, 6, 's').抬(0, 47, 9, 3, 3).抬(0, 49, 9, 1, 2); // 八连外的沙滩
城.铺(9, 44, 25, 6, 'Q').铺(31, 0, 3, 44, 'Q'); // 八连码头和河边
城.铺(42, 44, 22, 6, 'Q').抬(42, 44, 32, 6, 4).铺(64, 44, 10, 6, 's').抬(64, 47, 10, 3, 3).抬(64, 49, 10, 1, 2);
// 八连的街
城.铺(1, 9, 30, 4, 'e').铺(1, 17, 30, 4, 'e').铺(1, 35, 30, 5, 'e').铺(11, 40, 20, 4, 'e');
城.铺(1, 21, 30, 5, 'e').铺(1, 31, 30, 4, 'e').铺(1, 26, 33, 5, 'b'); // 中间砖铺的就是丝绸街，一直通到桥头
城.铺(14, 13, 4, 4, 'e').铺(9, 0, 3, 9, 'e');
// 墙城的街
城.铺(44, 11, 30, 9, 'f').铺(44, 20, 30, 6, 'c').铺(42, 26, 32, 5, 'c').铺(52, 31, 22, 5, 'c').铺(44, 35, 29, 7, 'c').铺(44, 0, 30, 11, 'c');
城.铺(55, 13, 8, 5, 'p').铺(45, 13, 7, 5, 'g').铺(66, 13, 6, 5, 'g'); // 大广场：中间花石，两边草地
城.铺(44, 31, 8, 4, 'g');
城.铺(73, 0, 1, 44, 'g').铺(0, 0, 1, 40, 'g');
城.铺(42, 42, 32, 2, 'c');
// 出海边城门下码头的台阶（6 级下到 4 级）
城.抬(52, 43, 22, 1, 4).铺(64, 42, 10, 2, 's').抬(64, 42, 10, 2, 4);
for (let x = 55; x < 58; x++) 城.阶(x, 43, { height: 0.5 });
for (let x = 61; x < 64; x++) 城.阶(x, 43, { height: 0.5 });
// 大石桥：桥面三格宽，两边栏杆，中间拱起
城.铺(河, 26, 河宽, 5, 'Q').铺(河, 27, 河宽, 3, 'f').抬(河, 26, 河宽, 5, 10);
城.铺(33, 26, 1, 5, 'Q');
const 级 = { 33: 4, 34: 6, 35: 8, 40: 8, 41: 6 };
for (const [x, l] of Object.entries(级)) {
  城.抬(+x, 26, 1, 5, l);
  for (let z = 27; z < 30; z++) 城.阶(+x, z, { rise: +x < 38 ? '+x' : '-x', height: 0.5 });
}
城.抬(33, 26, 1, 1, 4).抬(33, 30, 1, 1, 4);
for (let x = 河; x < 河 + 河宽; x++) 城.摆('balustrade', x, 26).摆('balustrade', x, 30);
for (const x of [35, 38, 40]) 城.铺(x, 31, 1, 1, 'Q').抬(x, 31, 1, 1, 3).摆('bollard', x, 31); // 桥墩，上面一根系缆桩
// 栈桥：右边是大帆船的，左边是中国船的
城.铺(46, 岸, 3, 7, 'Q').抬(46, 岸, 3, 7, 4);
城.铺(20, 岸, 3, 5, 'Q').抬(20, 岸, 3, 5, 4);

// ---------------- 楼 ----------------
const 木楼 = { wall: 'timber', roof: 'hip', features: ['balcony'], floorHeight: 2 }, 华 = { style: 'chinese', wall: 'brick' }, 棚 = { style: 'swahili', wall: 'adobe', floorHeight: 2 };
// 墙城：北排
楼('dajiaotang', '马尼拉大教堂', 'temple', 46, 0, 8, 9, 2, { wall: 'stone', floorHeight: 3.3, features: ['belltower'], variant: 1 });
楼('zongdufu', '总督府', 'palace', 58, 0, 9, 6, 2, { roof: 'hip', wall: 'whitewash', features: ['arcade', 'balcony'], floorHeight: 2.8, variant: 4 });
楼('xiudaoyuan', '圣奥古斯丁修道院', 'temple', 69, 0, 4, 8, 2, { wall: 'plaster', floorHeight: 2.6, features: ['belltower'], variant: 2 });
// 墙城：桥头大街北面，下层石头上层木头的楼
楼('zhenzhu', '珍珠行', 'shop', 45, 21, 5, 4, 1, { roof: 'hip', wall: 'stone', features: ['sign'], floorHeight: 2.6 });
楼('zahuo', '香料铺', 'shop', 52, 21, 5, 4, 2, { ...木楼, features: ['sign', 'balcony'] });
楼('kezhan', '大帆船客栈', 'inn', 60, 21, 6, 4, 2, { ...木楼, features: ['sign', 'balcony'] });
楼('cheng-1', null, 'house', 69, 21, 4, 4, 1, { wall: 'plaster', roof: 'hip', variant: 3 });
// 墙城：南排
楼('pihang', '皮木行', 'shop', 53, 31, 5, 4, 1, { wall: 'plaster', features: ['sign'] });
楼('cheng-2', null, 'house', 68, 32, 4, 3, 1, { wall: 'timber', roof: 'hip' });
楼('liangshi', '米市', 'market', 60, 31, 6, 4, 1, { roof: 'hip', wall: 'whitewash', features: ['arcade'] });
楼('chengbao', '圣地亚哥堡', 'landmark', 44, 38, 7, 5, 1, { roof: 'flat', wall: 'stone', features: ['crenellated'], floorHeight: 3.6, litWindows: false });
// 八连一岸：北排
楼('min-jiaotang', '岷伦洛教堂', 'temple', 2, 0, 7, 8, 2, { wall: 'whitewash', floorHeight: 2.6, features: ['belltower'], variant: 5 });
楼('huiguan', '八连会所', 'guild', 13, 0, 7, 6, 1, { ...华, floorHeight: 3.2, features: ['belltower'] });
楼('ba-1', null, 'house', 22, 0, 4, 4, 2, 木楼);
楼('ba-2', null, 'house', 27, 0, 3, 4, 1, 华);
// 二排
楼('ba-3', null, 'house', 2, 13, 4, 4, 1, { wall: 'timber', roof: 'hip' });
楼('ba-5', null, 'house', 19, 13, 4, 3, 1, { wall: 'plaster', roof: 'hip' });
// 丝绸街北面
楼('ba-6', null, 'house', 26, 13, 3, 3, 1, 华);
楼('ba-7', '裁缝铺', 'shop', 2, 22, 4, 4, 1, { ...华 });
楼('balian', '八连丝铺', 'shop', 24, 22, 6, 4, 2, { ...华, roof: 'hip', floorHeight: 2.1 });
楼('cihang', '八连瓷茶铺', 'shop', 17, 22, 5, 4, 2, { ...华, wall: 'whitewash', features: ['sign'], floorHeight: 2.1 });
楼('chalou', '丝绸街茶楼', 'tavern', 8, 22, 5, 4, 1, { ...华, wall: 'timber', features: ['sign'] });
// 丝绸街南面
楼('mianzhan', '棉布栈房', 'warehouse', 2, 32, 6, 4, 1, { roof: 'hip', wall: 'plaster' });
楼('ba-8', null, 'house', 11, 32, 4, 4, 1, 华);
楼('ba-9', '银匠铺', 'shop', 18, 33, 4, 3, 1, { wall: 'timber', roof: 'hip', features: ['sign'] });
// 水边
楼('chuanchang', '船厂铁铺', 'shipyard', 65, 42, 7, 4, 1, { wall: 'timber', floorHeight: 2 });
楼('huozhan', '生丝栈房', 'warehouse', 23, 40, 6, 4, 1, { wall: 'stone', floorHeight: 2 });
楼('peng-1', null, 'house', 1, 40, 3, 3, 1, { ...棚, roof: 'hip' });
楼('peng-2', null, 'house', 6, 41, 4, 3, 1, 棚);
楼('peng-3', null, 'house', 12, 41, 3, 3, 1, 棚);
楼('peng-4', null, 'house', 17, 41, 4, 3, 1, { ...棚, roof: 'hip' });

// ---------------- 城墙 ----------------
// 河边一道南北走的墙，桥头开门；海边只画城门两旁几格
for (let z = 10; z < 38; z++) {
  if (z >= 27 && z <= 29) 城.摆('gate', 43, z);
  else 城.摆([10, 18, 26, 30, 37].includes(z) ? 'tower' : 'wall', 43, z, { id: `qiang-${z}` });
}
for (let x = 53; x < 60; x++) 城.摆(x >= 55 && x <= 57 ? 'gate' : x === 53 || x === 59 ? 'tower' : 'wall', x, 42, { id: `haiqiang-${x}` });

// ---------------- 船 ----------------
城.船('dafanchuan', 62, 60.5, 20, 6, 'nau', { label: '马尼拉大帆船' });
城.船('fuchuan-1', 10.5, 55.5, 15, 4.8, 'junk', { label: '泉州来的福船' });
城.船('fuchuan-2', 13, 62, 15, 4.8, 'junk', { label: '厦门来的福船', sails: 'set' });
城.船('fuchuan-3', 33, 60, 14, 4.4, 'junk', { label: '月港来的福船' });
城.船('bo-1', 37.5, 12, 6, 1.8, 'sampan', { heading: 'z' }).船('bo-2', 36, 20, 6, 0.9, 'dugout', { heading: 'z' }).船('bo-3', 39.5, 37, 6, 1.8, 'sampan', { heading: 'z' }).船('bo-4', 36, 42, 6, 1.8, 'sampan', { heading: 'z' })
  .船('bo-5', 27.5, 52, 6, 1.8, 'sampan').船('bo-6', 53, 52, 5, 1.6, 'skiff').船('bo-7', 68, 52, 6, 0.9, 'dugout').船('bo-8', 3.5, 51.6, 6, 0.9, 'dugout').船('bo-9', 40, 5, 5, 0.9, 'dugout', { heading: 'z' }).船('bo-10', 41, 53, 7, 2.1, 'fishing', { sails: 'set' });

// ---------------- 摆设 ----------------
城.摊们([[6, 30, 'red'], [12, 30, 'red'], [16, 29, 'green'], [20, 30, 'red'], [24, 30, 'blue'], [28, 30, 'red'], [25, 34, 'green']], 'si'); // 丝绸街
城.摊们([[3, 19, 'green'], [10, 20, 'red'], [21, 20, 'blue'], [27, 19, 'green']], 'bei');
城.摊们([[10, 38, 'blue'], [16, 38, 'red'], [22, 38, 'green'], [28, 38, 'red']], 'nan');
城.摊们([[51, 28, 'red'], [58, 29, 'green'], [66, 29, 'blue'], [59, 38, 'red'], [65, 38, 'green']], 'cheng');
城.摆多('tree', [[1, 45], [7, 46], [0, 43], [73, 47], [72, 45], [64, 48], [0, 36], [0, 30], [0, 24], [0, 14], [0, 10], [30, 6], [46, 32], [73, 24], [73, 30], [73, 12], [57, 2], [1, 8], [73, 40]], { variant: 6 }); // 椰子
城.摆多('tree', [[0, 20], [55, 4], [56, 1], [73, 18], [10, 42], [1, 16], [21, 1], [30, 1], [10, 0], [67, 1], [24, 13], [7, 13]], { variant: 11 }); // 芭蕉
城.摆多('tree', [[10, 14], [46, 14], [71, 14]], { variant: 0 });
城.摆多('tree', [[0, 27], [0, 33], [73, 27]], { variant: 12 });
// 城堡背后的林子和房子后院：被房子挡住、看不见人的地方种满，不留路
城.摆多('tree', [[45, 36], [49, 36], [44, 37], [46, 37], [48, 37], [50, 37], [43, 7], [43, 9]], { variant: 11 });
城.摆多('spice-baskets', [[44, 35], [46, 35], [48, 35], [50, 35], [2, 21], [9, 21], [12, 21], [18, 21], [26, 21], [29, 21], [3, 31], [6, 31], [12, 31], [20, 32], [47, 20], [54, 20], [61, 20], [64, 20], [71, 20], [55, 30], [63, 30], [70, 31], [43, 5], [13, 39], [17, 39], [24, 39], [27, 39], [19, 12], [22, 12], [27, 12]]);
城.摆多('jars', [[45, 35], [47, 35], [49, 35], [44, 36], [46, 36], [50, 36], [48, 36], [45, 37], [4, 21], [10, 21], [20, 21], [27, 21], [4, 31], [14, 31], [27, 33], [46, 20], [55, 20], [62, 20], [70, 20], [43, 6], [20, 12], [26, 12], [14, 39], [18, 39], [26, 39]]);
城.摆多('barrel', [[49, 37], [47, 37], [47, 36], [3, 21], [11, 21], [19, 21], [28, 21], [5, 31], [13, 31], [28, 33], [48, 20], [53, 20], [63, 20], [56, 30], [62, 30], [69, 31], [43, 8], [21, 12], [28, 12], [12, 39], [16, 39], [28, 39], [15, 39], [25, 39]]);
城.摆('fountain', 59, 15);
城.摆多('well', [[12, 11], [48, 31], [30, 18], [22, 36], [71, 38]]);
城.摆多('lantern', [
  [2, 10], [11, 9], [20, 9], [31, 8], [1, 18], [17, 18], [30, 21],
  [1, 27], [7, 26], [15, 26], [23, 26], [31, 26], [31, 31], [17, 31],
  [2, 37], [9, 37], [23, 37], [30, 37], [11, 45], [19, 45], [30, 45],
  [45, 12], [55, 12], [63, 12], [72, 11], [55, 18], [62, 18],
  [45, 26], [51, 26], [59, 26], [67, 26], [52, 36], [66, 36], [72, 36],
  [45, 46], [53, 45], [60, 45], [46, 55], [20, 54], [64, 46], [3, 46],
]);
城.摆多('bollard', [[11, 49], [16, 49], [25, 49], [30, 49], [44, 49], [51, 49], [56, 49], [61, 49], [48, 54], [33, 36], [33, 41], [33, 20], [33, 12]]);
城.摆多('cargo-pile', [[13, 47], [18, 48], [27, 47], [32, 38], [32, 22], [32, 14], [52, 48], [54, 47], [58, 48], [61, 48], [43, 47], [70, 39], [32, 5]]);
城.摆多('crate', [[14, 48], [29, 48], [55, 48], [59, 47], [32, 39], [32, 15]], { stack: 2 });
城.摆多('crate', [[19, 47], [27, 48], [44, 47], [57, 47], [32, 23], [59, 35], [67, 34]]);
城.摆多('jars', [[16, 25], [16, 23], [23, 25], [23, 23], [7, 24], [31, 23], [17, 34], [8, 34], [58, 24], [51, 24], [68, 23], [59, 30], [7, 15], [24, 16], [11, 7], [44, 32]]);
城.摆多('spice-baskets', [[8, 33], [8, 35], [9, 30], [18, 30], [22, 29], [12, 38], [60, 39], [53, 28], [5, 19], [23, 20]]);
城.摆多('barrel', [[10, 40], [22, 41], [29, 41], [44, 45], [62, 47], [59, 33], [67, 33], [31, 34]]);
城.摆多('rope-anchor', [[12, 48], [31, 48], [50, 47], [63, 49]]);
城.摆多('handcart', [[27, 45], [30, 12], [57, 28], [63, 40]]);
城.摆('net-rack', 2, 47).摆('net-rack', 65, 48).摆('fish-rack', 6, 47).摆('fish-rack', 71, 48).摆('beached-canoe', 3, 44);
// 丝绸街上空的彩旗
城.拉('qi-1', 'bunting', [4, 27], [13, 28], 3.4).拉('qi-2', 'bunting', [14, 28], [22, 27], 3.4).拉('qi-3', 'bunting', [23, 27], [30, 28], 3.4).拉('qi-4', 'bunting', [55, 13], [63, 13], 3.2).拉('qi-5', 'bunting', [57, 39], [65, 40], 3.2);
城.拉('bu-1', 'laundry-line', [2, 11], [7, 11], 2.2).拉('bu-2', 'laundry-line', [66, 33], [67, 30], 2.2);
const 绳 = (id, 甲, 乙) => 城.props.push({ id, type: 'laundry-line', span: [{ building: 甲, side: 'east', t: 0.5, h: 2 }, { building: 乙, side: 'west', t: 0.5, h: 2 }] });
绳('bu-5', 'ba-8', 'ba-9');
const 火 = (id, building, t, h = 2.2) => 城.props.push({ id, type: 'wall-torch', attach: { building, side: 'south', t, h } });
城.props.push({ id: 'pai-balian', type: 'shop-sign', attach: { building: 'balian', side: 'south', t: 0.12, h: 2.7 }, icon: 'shop' });
火('huo-1', 'chengbao', 0.2); 火('huo-2', 'chengbao', 0.8); 火('huo-3', 'zongdufu', 0.1); 火('huo-4', 'zongdufu', 0.9);

// ---------------- 人 ----------------
城.泊(47, 56).生(47.5, 48.5);
城.信('xin-coromandel', '马德拉斯来的布商', 50, 45, 'in-merchant').信('xin-fujian', '泉州来的船主', 22, 47, 'min-gentry');
城.信('xin-acapulco', '阿卡普尔科来的大帆船管事', 56, 45, 'mx-townsman', { palette: 'ochre' }).信('xin-darwin', '从达尔文回来的海参船主', 32, 46, 'mk-merchant', { palette: 'teal' });
城.块('matou', '大帆船码头', ['quay', 'work'], [[43, 45, 21, 4]])
  .块('huamatou', '八连码头', ['quay', 'work'], [[10, 45, 23, 4]])
  .块('sichoujie', '丝绸街', ['street', 'market'], [[1, 27, 32, 4], [23, 31, 8, 4]])
  .块('chaqian', '茶楼前', ['street', 'market'], [[13, 28, 7, 2]])
  .块('beijie', '八连后街', ['street', 'residential'], [[1, 18, 30, 3]])
  .块('nanjie', '八连南街', ['street', 'market'], [[1, 37, 30, 3]])
  .块('jiaotangqian', '岷伦洛教堂前', ['religious', 'residential'], [[1, 9, 30, 4]])
  .块('guangchang', '大广场', ['plaza', 'official'], [[45, 11, 28, 8], [57, 7, 11, 4]])
  .块('dajie', '桥头大街', ['street', 'market'], [[45, 26, 28, 4]])
  .块('chengnan', '米市街', ['street', 'residential'], [[52, 36, 21, 4]])
  .块('qiao', '大石桥', ['street'], [[36, 27, 4, 3]])
  .块('hetan', '河边', ['quay', 'work'], [[31, 9, 3, 17]])
  .块('shatan', '椰子滩', ['residential', 'work'], [[0, 44, 9, 5]])
  .块('shatan-2', '船厂沙滩', ['residential', 'work'], [[64, 47, 10, 2]]);
城.点('zao-1', 'work', '刨船板', 66, 47).点('zao-2', 'work', '捻缝', 71, 47).点('wang-1', 'work', '补网', 3, 48).点('wang-2', 'work', '晒鱼', 6, 48).点('wang-3', 'work', '锯船板', 65, 47)
  .点('dao', 'pray', '在大教堂前画十字', 49, 11, { facing: 'up' }).点('dao-2', 'pray', '在教堂前祷告', 5, 10, { facing: 'up' }).点('shao-1', 'guard', '守总督府', 59, 8).点('shao-2', 'guard', '守总督府', 64, 8)
  .点('qiaotou', 'guard', '守桥头门', 45, 29).点('shui', 'fetch-water', '打水', 13, 11).点('wanghai', 'look-out', '看河', 38, 28);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: '*', do: 'work', zone }];
城.群('tiaofu', 'mn-porter', 'matou', 数(2, 3, 2, 0), [{ when: 'day', do: 'carry', from: 'zone:matou', to: 'door:pihang', item: 'crate' }, 逛('matou')])
  .群('huafu', 'min-porter', 'huamatou', 数(2, 3, 2, 0), [{ when: 'day', do: 'carry', from: 'zone:huamatou', to: 'door:balian', item: 'crate' }, 逛('huamatou')])
  .群('guoqiao', 'min-porter', 'sichoujie', 数(1, 3, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:sichoujie', to: 'door:zahuo', item: 'crate' }, 逛('sichoujie')])
  .群('mifu', 'mn-porter', 'chengnan', 数(1, 2, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:matou', to: 'door:liangshi', item: 'sack' }, 逛('chengnan')])
  .群('shuishou', 'ib-sailor', 'matou', 数(1, 3, 3, 2)).群('huashui', 'min-sailor', 'huamatou', 数(1, 3, 1, 1))
  .群('fan', 'min-vendor', 'sichoujie', 数(1, 5, 2, 0), 干('sichoujie')).群('fan-2', 'mn-vendor', 'beijie', 数(1, 3, 2, 0), 干('beijie')).群('fan-3', 'mn-vendor', 'nanjie', 数(1, 3, 2, 0), 干('nanjie')).群('fan-4', 'mn-vendor', 'dajie', 数(0, 3, 1, 0), 干('dajie'))
  .群('fan-5', 'mn-vendor', 'chengnan', 数(0, 2, 1, 0), 干('chengnan'))
  .群('shang', 'min-gentry', 'chaqian', 数(0, 3, 2, 0), 聊('chaqian')).群('huamin', 'min-townsman', 'sichoujie', 数(0, 2, 2, 0)).群('huafunv', 'min-woman', 'beijie', 数(1, 2, 1, 0)).群('huahai', 'min-child', 'beijie', 数(0, 2, 1, 0))
  .群('shenshi', 'ib-gentleman', 'guangchang', 数(0, 3, 2, 0), 聊('guangchang')).群('furen', 'ib-woman', 'guangchang', 数(1, 2, 1, 0)).群('xiushi', ['ib-friar', 'friar'], 'guangchang', 数(1, 2, 1, 0)).群('xiushi-2', 'ib-friar', 'jiaotangqian', 数(1, 1, 1, 0))
  .群('xiren', 'ib-townsman', 'dajie', 数(0, 1, 1, 0)).群('min', 'mn-townsman', 'chengnan', 数(1, 1, 1, 0)).群('min-2', 'mn-townsman', 'jiaotangqian', 数(1, 2, 1, 0)).群('fu', 'mn-woman', 'dajie', 数(1, 2, 1, 0)).群('fu-2', 'mn-woman', 'nanjie', 数(1, 1, 1, 0))
  .群('hai', 'mn-child', 'jiaotangqian', 数(0, 2, 1, 0)).群('hai-2', 'mn-child', 'shatan', 数(0, 1, 1, 0)).群('yumin', 'mn-townsman', 'shatan', 数(1, 2, 1, 0), 干('shatan')).群('yumin-2', 'mn-townsman', 'shatan-2', 数(1, 1, 1, 0), 干('shatan-2'))
  .群('qiaoren', 'mn-townsman', 'qiao', 数(0, 1, 1, 0)).群('hefu', 'mn-porter', 'hetan', 数(1, 2, 1, 0)).群('jiang', 'shipwright', 'shatan-2', 数(0, 2, 1, 0), 干('shatan-2'))
  .群('weibing', 'watchman', 'guangchang', 数(1, 2, 2, 1), 干('guangchang')).群('xun', 'watchman', 'dajie', 数(0, 1, 1, 1), [{ when: '*', do: 'patrol', zone: 'dajie' }]).群('gengfu', 'min-watchman', 'sichoujie', 数(0, 0, 1, 1), [{ when: '*', do: 'patrol', zone: 'sichoujie' }])
  .群('gou', 'dog', 'nanjie', 数(1, 1, 1, 1)).群('gezi', 'pigeon', 'guangchang', 数(2, 3, 1, 0)).群('ou', 'gull', 'shatan', 数(2, 3, 1, 0));
// 圣地亚哥堡两边朝海的炮
城.摆多('cannon', [[42, 42], [51, 42]]);
城.写();
