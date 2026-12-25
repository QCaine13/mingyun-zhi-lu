// 哈瓦那（1700 年前后）：珍宝船队会合的海湾。运行：node tools/zaocheng/cheng/havana.mjs
import { 开城, 数 } from '../ku.mjs';

// 从北往南（z）：0–33 城，34–39 码头，40–59 海湾，60–68 两条岬角夹着湾口，再往南是外海。
const 码 = 34, 岸 = 40, 岬 = 60;
const 码级 = 4, 街级 = 6, 崖级 = 14;

const 城 = 开城({
  id: 'havana', 名: '哈瓦那', 样式: 'iberian', 宽: 76, 深: 74, 底: 街级, 地: 'g', 边: { south: 'water' },
  说明:
    '1700 年前后的哈瓦那，珍宝船队回西班牙以前会合的海湾（合成布局，凭一般知识）。图的南 = 真实的北，也就是外海。真实的城在水道西岸，水道有一公里多长；这里把城挪到湾底，正对着湾口，让人站在码头上就看得见两座堡夹着的水道。左边石崖上是莫罗堡（真实在东岸），右边是皇家军队堡（真实在城里兵器广场边上，湾口西岸其实是另一座蓬塔堡），塔顶的铜女郎风标只能用尖顶代替。总督当时住在皇家军队堡里，广场上的总督府要到十八世纪后半才有，这里提前画了。教区大堂、圣方济各堂和修院的位置都挪近了。陆地一侧的城墙当时还在修，没有画。彩色的楼有几栋借用意大利和奥斯曼样式的灰泥墙；1700 年时白墙应该更多。茅屋借用印度样式的草顶。当时码头、船厂和糖坊里的重活，很多由被奴役的非洲人和他们的后代承担。',
});

// ---------------- 地 ----------------
城.铺(0, 岸, 76, 34, '~');
// 城里的街
城.铺(2, 6, 72, 8, 'c').铺(2, 18, 72, 6, 'c').铺(12, 28, 54, 6, 'c').铺(35, 6, 6, 28, 'c');
城.铺(2, 6, 9, 8, 'e').铺(66, 6, 8, 8, 'e').铺(2, 18, 9, 6, 'e').铺(66, 18, 8, 6, 'e').铺(66, 28, 8, 6, 'e').铺(2, 24, 4, 10, 'e').铺(6, 27, 6, 2, 'e');
城.铺(29, 8, 18, 14, 'f').铺(34, 12, 8, 6, 'p'); // 兵器广场
城.铺(35, 22, 6, 12, 'b'); // 广场直下码头的砖路
城.铺(50, 18, 10, 16, 'f'); // 圣方济各小广场
城.铺(12, 码, 54, 6, 'Q').抬(12, 码, 54, 6, 码级);
// 西边：船厂沙滩，再往南上石崖
城.铺(0, 码, 12, 13, 's').抬(0, 码, 12, 13, 码级).抬(0, 码, 12, 1, 街级).抬(10, 码 + 1, 2, 12, 3);
城.铺(0, 码, 1, 13, 'g');
城.铺(0, 47, 11, 13, 'g').抬(0, 47, 11, 13, 崖级).铺(0, 岬, 33, 8, 'g').抬(0, 岬, 33, 8, 崖级);
城.铺(3, 45, 4, 21, 'e').铺(3, 65, 30, 3, 'e').铺(18, 59, 15, 1, 'g').抬(18, 59, 15, 1, 崖级).铺(11, 57, 3, 3, 'g').抬(11, 57, 3, 3, 崖级);
[4, 6, 8, 10, 12].forEach((级, i) => { 城.铺(3, 46 + i, 4, 1, 'Q').抬(3, 46 + i, 4, 1, 级); for (let x = 3; x < 7; x++) 城.阶(x, 46 + i, { rise: '+z', height: 0.5 }); });
// 东边：低低的岬角，烟叶棚和皇家军队堡
城.铺(66, 码, 10, 26, 'g').铺(64, 岸, 2, 20, 's').抬(64, 岸, 2, 20, 4).抬(66, 码, 10, 26, 5);
城.铺(66, 码, 4, 27, 'e').铺(43, 岬 - 1, 23, 10, 'f').抬(43, 岬 - 1, 23, 10, 5).铺(57, 岬, 19, 9, 'g').抬(57, 岬, 19, 9, 5).铺(57, 65, 13, 3, 'e').铺(66, 岬, 4, 8, 'e');
城.铺(57, 69, 19, 1, 's').抬(57, 69, 19, 1, 4);
// 栈桥
城.铺(36, 岸, 3, 7, 'Q').抬(36, 岸, 3, 7, 码级);
城.铺(56, 岸, 3, 5, 'Q').抬(56, 岸, 3, 5, 码级);
// 码头往街上：每处一段台阶
const 上 = (x, n) => { for (let i = 0; i < n; i++) 城.抬(x + i, 码, 1, 1, 码级).阶(x + i, 码, { height: 0.5 }); };
上(1, 5); 上(14, 4); 上(24, 4); 上(35, 6); 上(47, 4); 上(60, 4);

if (process.env.ZHIDI !== '1') {
// ---------------- 楼 ----------------
const 灰 = (variant) => ({ wall: 'plaster', variant }), 白 = (variant) => ({ wall: 'whitewash', variant });
const 意 = (variant, o = {}) => ({ style: 'italian', roof: 'hip', wall: 'plaster', variant, ...o }); // 1、5 黄，10、14 粉，11、15 绿
const 蓝 = (variant, o = {}) => ({ style: 'ottoman', roof: 'hip', wall: 'plaster', variant, ...o }); // 2、6、10 灰蓝
const 木台 = (variant) => ({ wall: 'timber', variant, features: ['balcony'], floorHeight: 2.4 }); // 石头底层，白墙，一整条木阳台
const 茅 = (variant) => ({ style: 'indian', roof: 'hip', wall: 'adobe', variant });
const 台 = { features: ['balcony'] };
// 北排
城.楼('shengkelala', '圣克拉拉修女院', 'house', 11, 0, 10, 6, 2, { ...白(5), roof: 'hip', features: ['arcade'] });
城.楼('zongdufu', '总督府', 'palace', 31, 0, 13, 7, 2, { ...灰(0), roof: 'flat', roofTile: 'plastered', floorHeight: 3, features: ['arcade', 'balcony'] });
城.楼('jiaotang', '教区大堂', 'temple', 47, 0, 8, 8, 2, { wall: 'stone', variant: 1, features: ['belltower'] });
城.一排('bei', 0, [[4, 5, 5, 1, 意(5)], [23, 5, 5, 2, { ...意(14), ...台 }], [59, 5, 5, 2, 蓝(10, { features: ['arcade'] })], [66, 5, 5, 2, { ...意(11), ...台 }]]);
// 二排
城.楼('kezhan', '风标客栈', 'inn', 20, 14, 6, 4, 2, { ...灰(5), roof: 'hip', floorHeight: 2, features: ['sign', 'balcony'] });
城.楼('yanhang', '烟草行', 'shop', 54, 14, 6, 4, 2, { wall: 'timber', variant: 5, floorHeight: 2.1, features: ['sign', 'balcony'] });
城.一排('er', 14, [[3, 4, 4, 1, 蓝(6)], [10, 5, 4, 1, 灰(2)], [68, 5, 4, 1, 蓝(2)]]);
// 三排
城.楼('tanghang', '糖行', 'shop', 13, 24, 6, 4, 2, 意(15, { floorHeight: 2.1, features: ['sign', 'balcony'] }));
城.楼('liangshi', '粮市', 'market', 28, 24, 6, 4, 1, { ...灰(1), roof: 'hip', features: ['arcade'] });
城.楼('yindihang', '船队货栈', 'warehouse', 42, 24, 7, 4, 2, 意(1, { floorHeight: 2 }));
城.楼('fangjige', '圣方济各堂', 'temple', 61, 21, 7, 7, 1, { ...白(0), floorHeight: 4.2, features: ['belltower'] });
城.一排('san', 24, [[70, 4, 4, 1, 茅(1)]]);
// 水边
城.楼('chuanchang', '王家船厂铁铺', 'shipyard', 3, 26, 8, 4, 1, { wall: 'timber', variant: 0 });
城.楼('tangcang', '糖仓', 'warehouse', 21, 29, 6, 4, 1, { ...白(4), roof: 'flat', roofTile: 'plastered', door: 'north' });
城.楼('haiguan', '海关', 'harbor', 52, 25, 6, 4, 1, { ...灰(4), roof: 'flat', floorHeight: 3.1 });
// 东岬：烟叶棚、茅屋、皇家军队堡
城.楼('yanpeng-1', '烟叶晾棚', 'house', 70, 37, 5, 5, 1, { style: 'indian', roof: 'gable', wall: 'timber', variant: 2 });
城.楼('yanpeng-2', '烟叶晾棚', 'house', 70, 48, 5, 5, 1, { style: 'indian', roof: 'gable', wall: 'timber', variant: 5 });
城.一排('yu', 61, [[71, 4, 4, 1, 茅(0)]]);
const 堡 = { wall: 'stone', roof: 'flat', features: ['crenellated'] };
城.楼('junduibao', '皇家军队堡', 'landmark', 48, 59, 6, 6, 2, { ...堡, floorHeight: 2.3, variant: 0 });
城.楼('fengbiaota', '风标塔', 'house', 46, 59, 2, 2, 5, { wall: 'stone', features: ['belltower'], floorHeight: 1.8, variant: 0, door: 'west' });
[[46, 64, 'west'], [54, 64, 'east']].forEach(([x, z, door], i) => 城.楼(`leng-${i + 1}`, '棱堡', 'house', x, z, 2, 2, 1, { ...堡, floorHeight: 3, variant: 0, door }));
// 西岬：莫罗堡和瞭望塔
城.楼('moluobao', '莫罗堡', 'landmark', 20, 59, 7, 6, 2, { ...堡, floorHeight: 2.4, variant: 3 });
城.楼('dengta', '莫罗堡瞭望塔', 'landmark', 27, 59, 2, 2, 4, { ...堡, floorHeight: 2, variant: 3, door: 'east' });
城.楼('paotai', '莫罗堡炮台', 'house', 27, 63, 3, 2, 1, { ...堡, floorHeight: 2, variant: 3 });
城.楼('bingying', '守军营房', 'house', 7, 60, 5, 4, 1, { ...白(1), roof: 'hip' });

// ---------------- 船 ----------------
城.船('chuan-jin', 38, 64.5, 17, 5.2, 'nau', { heading: 'z', sails: 'set', label: '正进港的珍宝船' });
城.船('chuan-qi', 24, 53, 20, 6, 'nau', { label: '船队旗舰' });
城.船('chuan-fu', 51.8, 53.3, 17, 5.4, 'nau', { label: '船队副旗舰' });
城.船('chuan-san', 25.3, 45.3, 14, 4.2, 'nau', { label: '等季风的商船' });
城.船('chuan-ka', 47.1, 45, 10, 3.6, 'caravel', { label: '韦拉克鲁斯来的船' });
城.船('chuan-xin', 14.8, 44.5, 8, 2.8, 'caravel', { heading: 'z', label: '硬木造的新船' });
城.船('chuan-wai', 14, 72, 12, 3.6, 'caravel', { sails: 'set', label: '巡岸的快船' });
城.船('bo-1', 34, 41.3, 5, 1.6, 'skiff', { heading: 'z' }).船('bo-2', 61.5, 42, 6, 1, 'dugout').船('bo-3', 41.3, 48.6, 5, 1.6, 'skiff').船('bo-4', 60.8, 47.6, 7, 2.2, 'fishing').船('bo-5', 13.6, 51.5, 5, 1, 'dugout').船('bo-6', 61, 72, 7, 2.2, 'fishing', { sails: 'set' }).船('bo-7', 54, 41.2, 5, 1.6, 'skiff');

// ---------------- 摆设 ----------------
城.摊们([[29, 11, 'red'], [32, 10, 'green'], [30, 15, 'blue'], [44, 11, 'green'], [43, 15, 'red'], [31, 19, 'red'], [44, 19, 'blue']], 'guang');
城.摊们([[28, 32, 'green'], [31, 31, 'red'], [44, 32, 'red'], [21, 20, 'blue'], [29, 21, 'green'], [50, 20, 'red'], [54, 23, 'blue'], [58, 23, 'green'], [52, 23, 'red']], 'jie');
const 树 = (variant, 们) => 城.摆多('tree', 们, { variant });
树(9, [[33, 9]]); // 兵器广场上的吉贝树
树(12, [[30, 8], [45, 8], [30, 1], [44, 1], [57, 8], [47, 8], [34, 18], [41, 18], [59, 29], [34, 28], [41, 30], [22, 7], [48, 18], [26, 25], [33, 7], [41, 7], [28, 28], [48, 29], [22, 5]]); // 高直的棕榈，当大王棕
树(6, [[0, 2], [2, 4], [10, 2], [22, 2], [29, 3], [46, 3], [57, 3], [65, 2], [72, 2], [74, 5], [8, 15], [17, 15], [27, 15], [67, 15], [61, 15], [64, 16], [10, 24], [74, 30],
  [0, 36], [8, 43], [75, 43], [75, 53], [1, 49], [9, 53], [16, 61], [8, 57], [60, 60], [62, 63], [64, 65], [59, 68], [72, 68], [1, 66], [31, 60], [4, 31], [12, 28], [69, 5], [12, 6]]);
树(11, [[3, 2], [9, 4], [58, 5], [64, 5], [71, 4], [2, 15], [9, 17], [15, 16], [53, 16], [61, 17], [66, 17], [8, 22], [12, 27], [21, 24], [25, 24], [31, 62], [69, 24], [72, 23], [12, 24], [74, 36], [71, 43], [73, 44], [71, 58], [61, 61], [58, 60], [63, 60], [64, 62], [70, 67], [74, 54], [12, 25]]);
树(0, [[1, 6], [72, 32], [0, 52], [0, 57], [73, 57]]);
城.摆('fountain', 37, 15).摆多('well', [[17, 11], [55, 12], [8, 20], [70, 21], [58, 66]]);
城.摆多('lantern', [
  [6, 9], [14, 8], [21, 10], [27, 9], [33, 13], [42, 13], [46, 10], [58, 10], [64, 10], [70, 9],
  [6, 19], [14, 20], [24, 21], [34, 21], [41, 21], [49, 20], [60, 20], [67, 20], [18, 28], [27, 30], [34, 32], [41, 27], [50, 30], [60, 30], [66, 30],
  [6, 35], [13, 37], [23, 37], [33, 37], [42, 37], [50, 37], [60, 37], [36, 45], [58, 44], [2, 44], [69, 37], [69, 46], [66, 56],
  [7, 54], [7, 65], [17, 66], [26, 66], [45, 67], [57, 67], [50, 67],
]);
城.摆多('bollard', [[14, 39], [20, 39], [26, 39], [32, 39], [41, 39], [47, 39], [53, 39], [62, 39], [36, 46], [38, 46], [56, 44]]);
城.摆多('cargo-pile', [[13, 38], [16, 37], [20, 36], [21, 37], [29, 37], [31, 36], [43, 36], [45, 37], [51, 36], [53, 37], [57, 36], [63, 37], [45, 29], [49, 29], [27, 22], [18, 23], [61, 32], [34, 24]]);
城.摆多('crate', [[17, 37], [22, 36], [30, 37], [44, 36], [52, 36], [58, 36], [62, 36], [50, 29], [27, 28]], { stack: 2 });
城.摆多('crate', [[21, 36], [32, 36], [46, 37], [54, 36], [27, 23], [12, 33], [57, 62], [18, 66]]);
城.摆多('barrel', [[19, 37], [28, 37], [48, 37], [55, 37], [64, 36], [27, 27], [19, 24], [13, 33], [12, 29], [56, 63], [30, 65], [27, 17], [49, 16]]);
城.摆多('jars', [[28, 11], [33, 16], [45, 16], [30, 20], [29, 33], [47, 32], [15, 21], [51, 24], [60, 26], [50, 22], [9, 18], [68, 23], [64, 9], [2, 20], [27, 24], [69, 43]]);
城.摆多('spice-baskets', [[33, 11], [29, 14], [43, 11], [42, 15], [30, 19], [43, 19], [32, 32], [43, 32], [30, 22], [56, 23], [60, 24], [60, 15], [68, 43], [69, 48]]);
城.摆多('handcart', [[24, 38], [46, 33], [20, 28], [59, 33], [19, 20], [47, 21], [67, 44], [60, 28]]);
城.摆多('rope-anchor', [[34, 38], [40, 38], [59, 38], [9, 37]]);
城.摆('treadwheel-crane', 44, 38, { id: 'diao' });
城.摆('beached-canoe', 5, 43).摆('beached-canoe', 6, 38).摆('net-rack', 1, 38).摆('fish-rack', 1, 40).摆('net-rack', 61, 67).摆('fish-rack', 63, 68);
// 石崖和军队堡临水的石栏杆
for (let x = 18; x < 32; x++) 城.摆('balustrade', x, 67);
for (let z = 59; z < 68; z++) 城.摆('balustrade', 32, z);
for (let x = 44; x < 56; x++) 城.摆('balustrade', x, 68);
for (let z = 59; z < 69; z++) 城.摆('balustrade', 43, z);
城.拉('qi-1', 'bunting', [29, 13], [34, 16]).拉('qi-2', 'bunting', [41, 16], [46, 13]).拉('qi-3', 'bunting', [28, 31], [34, 31]).拉('qi-4', 'bunting', [50, 23], [59, 24]);
城.拉('yi-1', 'laundry-line', [11, 21], [15, 21], 2.3).拉('yi-2', 'laundry-line', [66, 11], [71, 11], 2.3).拉('yi-3', 'laundry-line', [8, 58], [13, 58], 2.2);
const 火 = (id, building, t, h = 2.2) => 城.props.push({ id, type: 'wall-torch', attach: { building, side: 'south', t, h } });
火('huo-1', 'junduibao', 0.25); 火('huo-2', 'junduibao', 0.75); 火('huo-3', 'moluobao', 0.3); 火('huo-4', 'moluobao', 0.7); 火('huo-5', 'yindihang', 0.2);
const 旗 = (id, building, t, h) => 城.props.push({ id, type: 'wall-flag', attach: { building, side: 'south', t, h } });
旗('q-1', 'zongdufu', 0.1, 4.6); 旗('q-2', 'zongdufu', 0.9, 4.6); 旗('q-3', 'moluobao', 0.5, 4.2); 旗('q-4', 'junduibao', 0.5, 4);

// ---------------- 人 ----------------
城.泊(37, 46).生(37.5, 37.5);
城.信('xin-cadiz', '加的斯来的船队管事', 34, 35, 'ib-gentleman').信('xin-veracruz', '韦拉克鲁斯来的骡夫头', 42, 35, 'mx-muleteer', { palette: 'ochre' });
城.信('xin-cartagena', '卡塔赫纳来的商人', 48, 35, 'ib-gentleman', { palette: 'plum' });
城.块('matou', '海湾码头', ['quay', 'work'], [[13, 35, 51, 4]])
  .块('guangchang', '兵器广场', ['plaza', 'market'], [[29, 9, 17, 13]])
  .块('quanbian', '喷泉边', ['plaza'], [[35, 13, 5, 4]])
  .块('fuqian', '总督府前', ['official', 'plaza'], [[31, 8, 13, 2]])
  .块('jiaotangqian', '教区大堂前', ['plaza', 'religious'], [[47, 9, 12, 4]])
  .块('beijie', '北街', ['street', 'residential'], [[3, 7, 24, 5], [59, 7, 14, 5]])
  .块('zhongjie', '烟草行街', ['street', 'market'], [[10, 19, 40, 4], [50, 19, 10, 3]])
  .块('xiaoguang', '圣方济各小广场', ['plaza', 'market'], [[50, 19, 10, 6]])
  .块('nanjie', '糖行街', ['street', 'market'], [[13, 29, 7, 4], [28, 29, 32, 4]])
  .块('chuanchangtan', '王家船厂', ['shipyard', 'work'], [[1, 34, 10, 11]])
  .块('yantian', '烟叶棚', ['work', 'garden'], [[66, 35, 4, 24]])
  .块('junmen', '军队堡门前', ['military', 'gate'], [[47, 66, 9, 2]])
  .块('moluo', '莫罗堡', ['military'], [[4, 65, 26, 2]]);
城.点('zao-1', 'work', '刨硬木', 4, 36).点('zao-2', 'work', '捻缝', 9, 40).点('zao-3', 'work', '搓缆', 4, 41).点('zao-4', 'work', '熬松脂', 7, 36)
  .点('yan-1', 'work', '翻烟叶', 69, 39).点('yan-2', 'work', '捆烟叶', 69, 52).点('yan-3', 'work', '卷烟叶', 67, 47)
  .点('shao-1', 'guard', '府门站岗', 35, 9).点('shao-2', 'guard', '府门站岗', 40, 9).点('shao-3', 'guard', '堡门站岗', 49, 66).点('shao-4', 'guard', '堡门站岗', 53, 66).点('wang', 'look-out', '望外海', 30, 66)
  .点('shui-1', 'fetch-water', '打水', 17, 12).点('dao', 'pray', '在堂前祷告', 50, 10);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (小, 大 = 小) => [{ when: 'day', do: 'talk', zone: 小, pause: [8, 16] }, 逛(大)], 卖 = (zone) => [{ when: '*', do: 'work', zone }], 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 巡 = (zone) => [{ when: '*', do: 'patrol', zone }];
const 搬 = (from, to, item, zone) => [{ when: 'day', do: 'carry', from, to, item }, 逛(zone)];
城.群('tang', 'br-porter', 'matou', 数(1, 3, 2, 0), 搬('door:tanghang', 'zone:matou', 'crate', 'matou'))
  .群('yindi', 'mx-porter', 'matou', 数(1, 3, 1, 0), 搬('door:yindihang', 'zone:matou', 'sack', 'matou'))
  .群('mianfen', 'ib-porter', 'matou', 数(1, 3, 1, 0), 搬('zone:matou', 'door:liangshi', 'sack', 'matou'))
  .群('yan', 'br-porter', 'zhongjie', 数(0, 2, 1, 0), 搬('door:yanhang', 'zone:matou', 'sack', 'zhongjie'))
  .群('shuishou', 'ib-sailor', 'matou', 数(2, 3, 3, 2)).群('shuishou-2', 'ib-sailor', 'nanjie', 数(0, 2, 2, 1)).群('shuishou-3', 'ib-sailor', 'xiaoguang', 数(0, 2, 1, 0))
  .群('fan', 'br-vendor', 'guangchang', 数(1, 4, 2, 0), 卖('guangchang')).群('fan-2', 'ib-vendor', 'zhongjie', 数(0, 3, 2, 0), 卖('zhongjie')).群('fan-3', 'mx-vendor', 'xiaoguang', 数(1, 2, 1, 0), 卖('xiaoguang')).群('fan-4', 'br-vendor', 'nanjie', 数(0, 2, 1, 0), 卖('nanjie'))
  .群('fu', 'ib-woman', 'guangchang', 数(1, 4, 2, 0), 聊('quanbian', 'guangchang')).群('fu-2', 'br-woman', 'beijie', 数(1, 3, 1, 0)).群('fu-3', 'ib-woman', 'jiaotangqian', 数(2, 2, 1, 0)).群('fu-4', 'br-woman', 'zhongjie', 数(0, 2, 2, 0))
  .群('min', 'ib-townsman', 'zhongjie', 数(1, 2, 2, 0)).群('min-2', 'br-townsman', 'beijie', 数(1, 2, 2, 1)).群('min-3', 'ib-townsman', 'xiaoguang', 数(0, 2, 2, 0), 聊('xiaoguang'))
  .群('jiang', 'br-townsman', 'chuanchangtan', 数(1, 4, 1, 0), 干('chuanchangtan')).群('nong', 'br-townsman', 'yantian', 数(1, 3, 1, 0), 干('yantian'))
  .群('hai', 'ib-child', 'guangchang', 数(0, 2, 1, 0)).群('hai-2', 'br-child', 'beijie', 数(0, 2, 1, 0)).群('hai-3', 'br-child', 'yantian', 数(0, 1, 0, 0))
  .群('shang', 'ib-gentleman', 'guangchang', 数(0, 2, 2, 0)).群('guan', 'ib-gentleman', 'xiaoguang', 数(0, 2, 1, 0)).群('xiushi', 'ib-friar', 'jiaotangqian', 数(1, 2, 1, 0)).群('xiushi-2', 'ib-friar', 'xiaoguang', 数(1, 1, 0, 0))
  .群('bing', 'watchman', 'junmen', 数(1, 1, 1, 1), 巡('junmen')).群('bing-2', 'watchman', 'moluo', 数(1, 2, 1, 1), 巡('moluo')).群('bing-3', 'watchman', 'fuqian', 数(0, 1, 1, 1), 巡('fuqian')).群('gengfu', 'watchman', 'zhongjie', 数(0, 0, 0, 1), 巡('zhongjie'))
  .群('gou', 'dog', 'nanjie', 数(1, 2, 1, 1)).群('gou-2', 'dog', 'beijie', 数(0, 1, 1, 0)).群('gezi', 'pigeon', 'jiaotangqian', 数(1, 3, 1, 0)).群('ou', 'gull', 'matou', 数(1, 3, 1, 0))
  .群('luozi', 'mule', 'nanjie', 数(1, 1, 1, 0)).群('luozi-2', 'mule', 'chuanchangtan', 数(0, 1, 1, 0));
} else 城.泊(37, 46).生(37.5, 37.5);
// 两岸的炮守着水道，军队堡前的朝外海
城.摆多('cannon', [[30, 61, { rot: 90 }], [44, 62, { rot: 270 }], [52, 66]]);
城.写();
