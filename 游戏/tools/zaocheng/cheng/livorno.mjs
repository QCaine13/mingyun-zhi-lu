// 里窝那（1700 年前后）：托斯卡纳的自由港。运行：node tools/zaocheng/cheng/livorno.mjs
import { 开城, 数 } from '../ku.mjs';

const 宽 = 72, 深 = 64, 岸 = 50; // 水从 z=50 起
const 城 = 开城({
  id: 'livorno', 名: '里窝那', 样式: 'italian', 宽, 深, 底: 5, 地: 'c', 边: { south: 'water' },
  说明:
    '1700 年前后的里窝那，托斯卡纳大公的自由港（合成布局，凭一般知识）。图的南 = 真实的西，也就是海；图的西 = 真实的北。为了好玩挪过、缩过的：老堡垒真的在港口北头，这里放在图的西角，三面环水，只画一座方堡、一座高塔楼和一座矮塔；“新威尼斯”区真的在城北、运河通到堡垒背后，这里挪到东边，缩成一条拐弯的运河和一座小桥；大教堂、大广场、直通码头的大街照真实的样子连成一条线，距离缩短了；犹太会堂真的在大教堂后面不远，外表也朴素得多；灯塔真的立在港外的礁石上，这里放在防波堤尽头；五角形的城墙和城壕没有画。大教堂的钟楼是后来才加的，所以不画；四个摩尔人的铜像也没有画。',
});

// 房子只用里窝那味的 variant（方窗绿百叶）；别的几个是威尼斯味的
const 味 = [4, 1, 10, 15, 0, 5, 14, 11];
let 第 = 0;
const 楼 = (id, 名, kind, x, z, w, d, f, o = {}) => 城.楼(id, 名, kind, x, z, w, d, f, { roof: 'hip', variant: 味[第++ % 味.length], ...o });

// ---------------- 地：全城一个平面 ----------------
城.铺(0, 岸, 宽, 深 - 岸, '~');
城.铺(18, 44, 32, 6, 'Q').铺(54, 44, 18, 6, 'Q'); // 码头，中间是运河口
城.铺(33, 岸, 3, 7, 'Q'); // 主栈桥
城.铺(59, 岸, 3, 12, 'Q').铺(59, 59, 11, 3, 'Q').铺(66, 62, 4, 1, 'Q'); // 防波堤：往南再往东拐，围出一小片港池
城.铺(22, 10, 24, 13, 'f').铺(31, 10, 6, 13, 'b').铺(31, 23, 6, 21, 'b').铺(22, 15, 24, 3, 'b'); // 大广场和大街
城.铺(3, 6, 7, 4, 'f'); // 会堂门前
// 运河：从海口往北，再往东拐，尽头留一条路能绕过去
城.铺(48, 20, 2, 24, 'Q').铺(54, 24, 2, 20, 'Q').铺(54, 24, 16, 2, 'Q').铺(67, 20, 3, 4, 'Q').铺(48, 19, 22, 1, 'Q');
城.铺(50, 20, 4, 30, '~').铺(50, 20, 17, 4, '~');
城.铺(50, 30, 4, 5, 'Q').抬(51, 30, 2, 5, 7); // 桥：中间高两级
for (const z of [30, 31, 32, 33, 34]) 城.阶(50, z, { rise: '+x', height: 0.5 }).阶(53, z, { rise: '-x', height: 0.5 });
// 老堡垒：水里的一座石头岛
城.铺(1, 36, 17, 8, '~').铺(1, 44, 1, 6, '~').铺(14, 44, 4, 6, '~');
城.铺(5, 37, 7, 7, 'b').铺(4, 42, 1, 2, 'b').铺(12, 36, 3, 3, 'b').铺(2, 42, 2, 2, 'b').铺(12, 39, 3, 5, 'b').铺(2, 44, 12, 6, 'b').铺(14, 45, 4, 4, 'b');
// 绿地
城.铺(0, 0, 宽, 3, 'g').铺(0, 0, 1, 岸, 'g').铺(71, 0, 1, 44, 'g').铺(56, 40, 14, 4, 'e').铺(64, 35, 6, 5, 'e').铺(57, 27, 6, 3, 'g');

// ---------------- 楼 ----------------
const 堡 = { roof: 'flat', wall: 'brick', features: ['crenellated'], floorHeight: 2.2, variant: 1 };
楼('laobaolei', '老堡垒', 'landmark', 5, 37, 7, 7, 2, 堡);
楼('ta-da', '老堡垒的高塔楼', 'landmark', 12, 36, 3, 3, 4, { ...堡, floorHeight: 1.85 });
楼('ta-1', null, 'landmark', 2, 42, 2, 2, 4, { ...堡, floorHeight: 1.5 });
楼('dengta', '白灯塔', 'landmark', 67, 59, 3, 3, 4, { roof: 'flat', wall: 'whitewash', features: ['belltower'], floorHeight: 2.8, variant: 1 });
楼('dajiaotang', '大教堂', 'temple', 29, 0, 10, 9, 1, { roof: 'gable', wall: 'stone', features: ['arcade'], floorHeight: 5, variant: 1 });
楼('huitang', '犹太会堂', 'temple', 3, 0, 7, 6, 2, { wall: 'plaster', floorHeight: 2.6, variant: 1 });
// 北排
楼('bei-1', null, 'house', 14, 0, 4, 5, 4);
楼('bei-2', null, 'house', 19, 0, 5, 5, 3, { features: ['arcade'] });
楼('bei-3', null, 'house', 44, 0, 5, 5, 3, { features: ['arcade'] });
楼('bei-4', null, 'house', 51, 0, 5, 5, 4);
楼('bei-5', null, 'house', 58, 0, 4, 5, 3, { wall: 'whitewash' });
楼('bei-6', null, 'house', 64, 0, 6, 5, 3, { features: ['balcony'] });
// 珊瑚作坊街：广场西边
楼('shanhu', '珊瑚作坊', 'shop', 9, 13, 5, 4, 1, { variant: 4, features: ['arcade'] });
楼('zuofang', '磨珊瑚的作坊', 'house', 3, 13, 4, 4, 1, { wall: 'whitewash' });
楼('zhu-1', null, 'house', 17, 13, 4, 4, 1);
// 广场南边一排
楼('liangshi', '粮市', 'shop', 3, 23, 6, 4, 1, { variant: 10, features: ['arcade'] });
楼('yaohang', '药行', 'shop', 15, 23, 5, 4, 1, { variant: 11 });
楼('sihang', '丝行', 'shop', 23, 23, 5, 4, 2, { variant: 5, features: ['balcony'] });
楼('zahuo', '杂货行', 'shop', 38, 23, 5, 4, 2, { variant: 14 });
// 码头前一排
楼('jiuku', '铁货仓', 'warehouse', 21, 34, 6, 5, 1, { wall: 'brick', variant: 11, floorHeight: 2.8 });
楼('kezhan', '四国客栈', 'inn', 42, 34, 6, 4, 2, { variant: 1, features: ['balcony'] });
// 新威尼斯：运河北岸的仓库，水门直接开在水上（人走的门朝北；朝水的那面样式自己会画一道水门）
楼('shuicang-1', '临水西仓', 'warehouse', 51, 15, 5, 5, 2, { door: 'north', wall: 'brick' });
楼('shuicang-2', '临水中仓', 'warehouse', 58, 15, 5, 5, 1, { door: 'north', wall: 'plaster', variant: 5 });
楼('shuicang-3', '临水东仓', 'warehouse', 65, 15, 5, 5, 1, { door: 'north', wall: 'stone' });
// 运河南岸
楼('he-2', null, 'house', 66, 27, 4, 3, 1, { wall: 'whitewash' });
楼('muliao', '木料行', 'warehouse', 57, 36, 6, 4, 1, { wall: 'timber', variant: 0, floorHeight: 2.8 });

// ---------------- 船 ----------------
城.船('shang-1', 19, 58, 18, 5.2, 'fluyt', { label: '荷兰来的运粮船' });
城.船('shang-2', 45, 62, 19, 3.2, 'galley', { label: '圣斯德望骑士团的桨帆船' });
城.船('fan-1', 45, 55, 12, 3.5, 'tartana', { label: '沿岸帆船' });
城.船('fan-2', 5, 52, 6, 1.9, 'fishing').船('fan-3', 67, 55, 9, 2.7, 'tartana');
城.船('ting-1', 30, 51.6, 5, 1.6, 'skiff').船('ting-2', 38.8, 51.4, 5, 1.6, 'skiff').船('yu-1', 23, 52, 8, 2.4, 'tartana', { label: '采珊瑚的船' }).船('yu-2', 65, 51.4, 4.6, 1.5, 'skiff');
// 运河里的驳船
城.船('bo-1', 58, 21.3, 7, 1.8, 'fishing', { label: '运货的驳船' }).船('bo-2', 63.4, 22.7, 5, 1.4, 'skiff').船('bo-3', 51.2, 26.5, 5, 1.4, 'skiff', { heading: 'z' })
  .船('bo-4', 52.6, 39, 7, 1.8, 'fishing', { heading: 'z', label: '运货的驳船' }).船('bo-5', 51, 46, 5, 1.5, 'skiff', { heading: 'z' });

// ---------------- 摆设 ----------------
城.摊们([[23, 12, 'red'], [26, 13, 'green'], [23, 20, 'blue'], [27, 19, 'red'], [39, 13, 'green'], [42, 12, 'red'], [39, 20, 'red'], [43, 19, 'blue']], 'guang');
城.摊们([[4, 20, 'green'], [8, 21, 'red'], [14, 20, 'blue'], [19, 21, 'green'], [4, 30, 'red'], [10, 31, 'green']], 'jie');
城.摊们([[21, 47, 'blue'], [25, 45, 'green'], [57, 32, 'red'], [62, 33, 'green']], 'shui');
城.摆('fountain', 28, 16).摆('fountain', 39, 16); // 广场上一对喷泉
城.摆多('well', [[13, 9], [20, 30], [56, 9], [64, 32]]);
城.摆多('tree', [[25, 10], [42, 10], [25, 22], [46, 22], [28, 41], [39, 41], [57, 28], [60, 29]], { variant: 0 });
城.摆多('tree', [[1, 1], [12, 1], [25, 1], [27, 2], [40, 2], [43, 1], [50, 1], [57, 1], [63, 1], [70, 2], [71, 14]], { variant: 3 }); // 柏树
城.摆多('tree', [[0, 5], [0, 49], [71, 5], [26, 3], [62, 27]], { variant: 4 }); // 伞松
城.摆多('lantern', [
  [3, 10], [12, 11], [21, 8], [30, 12], [37, 12], [30, 21], [37, 21], [22, 15], [46, 15], [44, 8], [55, 7], [63, 7], [69, 9],
  [2, 19], [6, 19], [20, 18], [30, 28], [37, 28], [30, 36], [37, 36], [3, 28], [12, 29], [22, 29], [46, 29],
  [49, 24], [54, 28], [49, 36], [54, 37], [61, 25], [69, 25], [68, 33],
  [5, 47], [12, 48], [20, 45], [31, 45], [36, 45], [47, 45], [56, 45], [63, 45], [70, 46], [33, 54], [59, 54], [60, 61], [64, 61],
]);
城.摆多('bollard', [[19, 49], [24, 49], [28, 49], [32, 49], [37, 49], [42, 49], [47, 49], [55, 49], [60, 49], [70, 49], [35, 55], [61, 54], [59, 58], [64, 59], [3, 49], [10, 49], [49, 27], [49, 40], [54, 41], [57, 24], [64, 24]]);
城.摆('treadwheel-crane', 45, 47).摆('treadwheel-crane', 58, 47);
城.摆多('cargo-pile', [[22, 41], [26, 40], [24, 48], [27, 47], [41, 47], [38, 47], [43, 48], [56, 47], [62, 47], [59, 25], [66, 25], [55, 11], [64, 12], [60, 11], [20, 37], [47, 41], [57, 42], [62, 41], [65, 42], [68, 42], [65, 36], [67, 36], [69, 38], [65, 39], [60, 27], [48, 30], [9, 47]]);
城.摆多('crate', [[21, 41], [23, 47], [40, 48], [57, 25], [54, 11], [65, 12], [63, 48], [48, 39], [31, 24], [36, 24], [20, 28], [8, 48]], { stack: 2 });
城.摆多('crate', [[26, 47], [42, 47], [56, 12], [59, 11], [47, 40], [62, 25], [44, 29], [14, 18], [64, 48]]);
城.摆多('barrel', [[20, 40], [20, 41], [28, 40], [27, 41], [21, 40], [29, 48], [55, 42], [48, 42], [46, 40], [38, 42], [64, 41], [4, 45]]);
城.摆多('jars', [[14, 28], [20, 25], [22, 24], [29, 26], [37, 26], [45, 25], [8, 18], [2, 17], [21, 18], [30, 41], [37, 40], [62, 30], [70, 28], [2, 31], [43, 14], [28, 13], [24, 7], [49, 7], [62, 7]]);
城.摆多('spice-baskets', [[25, 12], [25, 20], [29, 20], [41, 13], [45, 20], [6, 20], [10, 21], [6, 30], [23, 48], [12, 31], [46, 25], [59, 32]]);
城.摆多('handcart', [[29, 30], [37, 31], [17, 19], [47, 42], [57, 12], [27, 43], [63, 43], [56, 33], [9, 28]]);
城.摆多('rope-anchor', [[30, 48], [39, 48], [59, 45], [64, 46], [7, 48]]);
城.摆('net-rack', 69, 47).摆('net-rack', 21, 44).摆('fish-rack', 66, 47);
城.拉('qi-1', 'bunting', [23, 14], [30, 14]).拉('qi-2', 'bunting', [38, 14], [45, 14]).拉('qi-3', 'bunting', [4, 22], [12, 22]).拉('qi-4', 'bunting', [38, 30], [46, 30]);
// 楼到楼的晾衣绳
const 绳 = (id, 甲, 乙, h = 2.6) => 城.props.push({ id, type: 'laundry-line', span: [{ building: 甲, side: 'east', t: 0.5, h }, { building: 乙, side: 'west', t: 0.5, h }] });
绳('yi-1', 'zuofang', 'shanhu', 2.1); 绳('yi-2', 'shanhu', 'zhu-1', 2.1); 绳('yi-4', 'bei-4', 'bei-5'); 绳('yi-5', 'bei-5', 'bei-6');
const 火 = (id, building, t, h = 2.2) => 城.props.push({ id, type: 'wall-torch', attach: { building, side: 'south', t, h } });
火('huo-1', 'laobaolei', 0.15); 火('huo-2', 'laobaolei', 0.85); 火('huo-3', 'jiuku', 0.1); 火('huo-4', 'muliao', 0.1);
// ---------------- 人 ----------------
城.块('matou', '码头', ['quay', 'work'], [[19, 44, 29, 5]])
  .块('dongma', '东码头', ['quay', 'work'], [[55, 44, 15, 5]])
  .块('baoqian', '堡垒门前', ['military', 'gate'], [[3, 46, 12, 3]])
  .块('guangchang', '大广场', ['plaza', 'market'], [[22, 11, 24, 11]])
  .块('penquan', '喷泉边', ['plaza', 'market'], [[23, 14, 22, 5]])
  .块('jiaotang', '大教堂门前', ['plaza', 'religious'], [[24, 10, 20, 2]])
  .块('huitangqian', '会堂门前', ['street', 'religious'], [[2, 8, 18, 4]])
  .块('shanhujie', '珊瑚作坊街', ['street', 'market'], [[2, 18, 19, 5]])
  .块('dajie', '大街', ['street', 'market'], [[31, 24, 6, 20]])
  .块('nanjie', '南街', ['street', 'residential'], [[2, 28, 46, 5]])
  .块('beijie', '北街', ['street', 'residential'], [[43, 7, 27, 6]])
  .块('yunhe', '新威尼斯运河边', ['work', 'quay'], [[48, 24, 2, 19], [54, 24, 15, 2], [54, 26, 2, 16]])
  .块('heqiao', '运河南街', ['street', 'residential'], [[56, 31, 14, 4]])
  .块('muchang', '木料场', ['shipyard', 'work'], [[56, 41, 14, 3], [64, 35, 6, 6]]);
城.点('bao-1', 'guard', '堡门站岗', 6, 46).点('bao-2', 'guard', '堡门站岗', 10, 46).点('shui-1', 'fetch-water', '打水', 20, 31).点('mu-1', 'work', '锯木头', 63, 42).点('mu-2', 'work', '刨船板', 67, 43).点('mo', 'work', '磨珊瑚', 7, 18);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)];
const 搬 = (from, to, item, zone) => [{ when: 'day', do: 'carry', from, to, item }, 逛(zone)];
城.群('tiaofu', 'it-porter', 'matou', 数(2, 4, 2, 0), 搬('zone:matou', 'door:jiuku', 'barrel', 'matou'))
  .群('tiaofu-2', 'it-porter', 'yunhe', 数(1, 3, 2, 0), 搬('zone:yunhe', 'door:muliao', 'crate', 'yunhe'))
  .群('tiaofu-3', 'it-porter', 'dajie', 数(1, 3, 1, 0), 搬('zone:matou', 'door:sihang', 'crate', 'dajie'))
  .群('shuishou', 'it-sailor', 'matou', 数(1, 3, 2, 1)).群('shuishou-2', 'it-sailor', 'dongma', 数(1, 3, 2, 1))
  .群('yingren', 'en-sailor', 'matou', 数(0, 2, 2, 1)).群('helan', 'nl-sailor', 'dongma', 数(0, 2, 1, 0)).群('xiban', 'ib-sailor', 'dajie', 数(0, 2, 2, 0))
  .群('fan', 'it-vendor', 'guangchang', 数(2, 5, 3, 0), [{ when: '*', do: 'work', zone: 'guangchang' }]).群('fan-2', 'it-vendor', 'shanhujie', 数(1, 3, 2, 0), [{ when: '*', do: 'work', zone: 'shanhujie' }])
  .群('shen', 'it-gentleman', 'guangchang', 数(0, 4, 3, 0), 聊('penquan')).群('yingshang', 'en-gentleman', 'dajie', 数(0, 2, 1, 0), 聊('dajie')).群('tushang', 'ot-merchant', 'guangchang', 数(0, 2, 1, 0), 聊('penquan'))
  .群('xushang', 'sy-merchant', 'huitangqian', 数(1, 2, 2, 0), 聊('huitangqian')).群('ying-2', 'nl-gentleman', 'dongma', 数(0, 1, 1, 0))
  .群('min', 'it-townsman', 'nanjie', 数(1, 3, 2, 0)).群('min-2', 'it-townsman', 'huitangqian', 数(1, 3, 2, 0)).群('min-3', 'it-townsman', 'beijie', 数(1, 2, 2, 0))
  .群('mujiang', 'it-townsman', 'muchang', 数(1, 3, 1, 0), 干('muchang')).群('hujiang', 'it-townsman', 'shanhujie', 数(1, 2, 1, 0), 干('shanhujie'))
  .群('fu', 'it-woman', 'jiaotang', 数(1, 2, 1, 0)).群('fu-2', 'it-woman', 'nanjie', 数(0, 2, 1, 0)).群('fu-3', 'it-woman', 'heqiao', 数(0, 2, 1, 0)).群('fu-4', 'it-woman', 'beijie', 数(0, 2, 1, 0))
  .群('hai', 'it-child', 'guangchang', 数(0, 3, 1, 0)).群('hai-2', 'it-child', 'heqiao', 数(0, 2, 1, 0))
  .群('xiushi', 'friar', 'jiaotang', 数(1, 1, 1, 0))
  .群('bing', 'watchman', 'baoqian', 数(2, 2, 2, 2), [{ when: '*', do: 'patrol', zone: 'baoqian' }]).群('gengfu', 'watchman', 'dajie', 数(0, 0, 1, 2), [{ when: '*', do: 'patrol', zone: 'dajie' }])
  .群('gou', 'dog', 'nanjie', 数(1, 2, 1, 1)).群('gezi', 'pigeon', 'guangchang', 数(1, 3, 1, 0)).群('ou', 'gull', 'matou', 数(1, 2, 0, 0));
城.泊(34, 56).生(34.5, 50.5);
城.信('xin-cadiz', '加的斯来的西班牙商人', 29, 46, 'ib-gentleman', { palette: 'plum' }).信('xin-amsterdam', '阿姆斯特丹来的荷兰商人', 39, 46, 'nl-gentleman')
  .信('xin-constantinople', '君士坦丁堡来的土耳其商人', 43, 45, 'ot-merchant').信('xin-genoa', '热那亚来的塔坦船长', 24, 46, 'it-sailor', { palette: 'olive' }).信('xin-naples', '那不勒斯来买珊瑚的商人', 20, 47, 'it-gentleman', { palette: 'ochre' }).信('xin-smyrna', '士麦那来的亚美尼亚丝商', 34, 46, 'ot-merchant', { palette: 'plum' });
城.信('xin-tunis', '突尼斯来的红毡帽商', 48, 47, 'tn-townsman', { palette: 'teal' });

// ---------------- 自己量一量 ----------------
const 坏 = 城.buildings.filter((b) => !味.includes(b.variant)); if (坏.length) throw new Error(`威尼斯味的 variant：${坏.map((b) => b.id)}`);
const 陆 = 城.地面.flat().filter((c) => c !== '~').length, 占 = 城.buildings.reduce((s, b) => s + b.w * b.d, 0);
console.log(`楼占陆地 ${(100 * 占 / 陆).toFixed(1)}%；灯 ${城.props.filter((p) => p.type === 'lantern').length}；人`, ['dawn', 'day', 'dusk', 'night'].map((t) => 城.population.reduce((s, g) => s + g.count[t], 0)).join('/'));
城.写();
