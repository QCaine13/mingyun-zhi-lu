// 长崎（1700 年前后）：只开一条缝的国家。运行：node tools/zaocheng/cheng/nagasaki.mjs
import { 开城, 数 } from '../ku.mjs';

const 宽 = 74, 深 = 74, 岸 = 43; // 水从 z=43 起
const 城 = 开城({
  id: 'nagasaki', 名: '长崎', 样式: 'japanese', 宽, 深, 底: 4, 地: 'e', 边: { south: 'water' },
  说明:
    '1700 年前后（元禄年间）的长崎（合成布局，凭一般知识）。图的南 = 真实的西南，也就是海湾口。为了好玩挪过、缩过的：出岛是扇形的人工岛，弧长的一边朝海，这里把弧度画得比真的弯，房子只留七栋加一座旗台，岛和城之间的水面放宽了。唐人屋敷真的在城南山脚、离码头有一段路，这里挪到码头东头，缩成一个院子；院里的土神堂真有其事，样子是示意。诹访神社真的在城的东北山上，石阶更长；这里的鸟居从码头排到坡顶下，一共三道。奉行所、佛寺、铜座、刀匠铺都收拢到几条街里。真的荷兰大船停在湾里，靠小船接驳，这里画一条。樱花和红叶本来不在一个时节，这里的红枫当成一年到头都红的园艺种，好和开花的樱树同看。',
});
const 楼 = 城.楼;

// ---------------- 地：几层台地，一层层往北上坡 ----------------
// 码头 4 级，本町街 6 级，寺町街 10 级，山腰 22 级，神社 28 级
城.铺(0, 岸, 宽, 深 - 岸, '~').铺(0, 37, 宽, 6, 'Q');
城.抬(0, 24, 宽, 9, 6).抬(0, 0, 宽, 24, 10).抬(0, 0, 宽, 13, 22);
城.抬(11, 13, 26, 2, 22).抬(47, 13, 27, 2, 22); // 前面房子浅的地方，山腰往前多伸两格，不留夹缝
城.铺(0, 0, 宽, 15, 'g').铺(1, 13, 10, 2, 'e').铺(37, 13, 10, 2, 'e');
城.铺(1, 11, 72, 2, 'e'); // 山腰横路
城.铺(0, 13, 1, 24, 'g').铺(73, 13, 1, 24, 'g'); // 图边留草，街才有尽头
城.抬(20, 0, 23, 8, 28).铺(20, 5, 23, 3, 'f').铺(26, 0, 11, 5, 'f');
/** 一段石阶：z 从低边（南）往北走 n 格，每格升 2 级；两边各留“旁”格同样往上爬的草坡，摆灯笼和松树 */
const 坡 = (x, w, z, n, 级, 旁 = 0) => {
  for (let i = 0; i < n; i++) {
    const j = z - i, l = 级 + i * 2;
    城.铺(x, j, w, 1, 'f').抬(x - 旁, j, w + 2 * 旁, 1, l);
    if (旁) 城.铺(x - 旁, j, 旁, 1, 'g').铺(x + w, j, 旁, 1, 'g');
    for (let k = 0; k < w; k++) 城.阶(x + k, j, { height: 0.5 });
  }
};
坡(29, 4, 33, 1, 4); 坡(29, 4, 25, 2, 6); 坡(29, 4, 18, 6, 10, 2); 坡(29, 4, 10, 3, 22, 1); // 参道：从码头一直上到神社
城.铺(29, 34, 4, 3, 'f').铺(29, 26, 4, 7, 'f').铺(29, 19, 4, 5, 'f').铺(29, 11, 4, 2, 'f');
坡(57, 3, 18, 6, 10, 1); // 东边那条上山的石阶
坡(15, 3, 33, 1, 4); 坡(45, 3, 33, 1, 4); 坡(51, 3, 33, 1, 4); 坡(5, 3, 25, 2, 6); 坡(47, 3, 25, 2, 6);
// 出岛：同心圆的一段，窄边朝城，宽边朝海
const 心 = { x: 46.5, z: 15 }, 内 = 33.5, 外 = 51.3, 张 = 23;
for (let z = 岸; z < 深; z++) for (let x = 24; x < 70; x++) {
  const dx = x + 0.5 - 心.x, dz = z + 0.5 - 心.z, r = Math.hypot(dx, dz), a = (Math.abs(Math.atan2(dx, dz)) * 180) / Math.PI;
  if (r < 内 || r > 外 || a > 张) continue;
  const 边上 = r < 内 + 1 || r > 外 - 1.5 || (((张 - a) * Math.PI) / 180) * r < 1.2;
  城.铺(x, z, 1, 1, 边上 ? 'Q' : r > 38.4 && r < 44 ? 's' : 'e');
}
城.铺(57, 53, 5, 6, 'g'); // 岛东头的小菜园
// 沿海三边的矮石栏，把扇形勾出来；南边正中和西角留口子，是小船靠岸的水门。朝城那边不围
const 是水 = (x, z) => 城.地面[z]?.[x] === '~', 栏 = [];
for (let z = 48; z < 深 - 1; z++) for (let x = 24; x < 70; x++) {
  if (是水(x, z) || (x > 44 && x < 48)) continue;
  if ([[1, 0], [-1, 0], [0, 1], [1, 1], [-1, 1]].some(([i, j]) => 是水(x + i, z + j))) 栏.push([x, z]);
}
城.摆多('balustrade', 栏);
// 小桥：中间拱起两级，两边有栏杆
城.铺(44, 43, 5, 6, 'Q').铺(45, 43, 3, 6, 'f').抬(44, 44, 5, 4, 6);
for (const x of [45, 46, 47]) 城.阶(x, 43, { rise: '+z', height: 0.5 }).阶(x, 48, { rise: '-z', height: 0.5 });
城.铺(19, 岸, 3, 8, 'Q'); // 主栈桥
// 唐人屋敷：地面铺石板，门前两级石阶
城.铺(41, 24, 6, 2, 'g'); // 旅笼旁边的一小片竹子
城.铺(56, 24, 17, 10, 'f').铺(55, 34, 18, 1, 'f').铺(73, 34, 1, 1, 'g').抬(55, 33, 19, 2, 6);
坡(63, 3, 35, 1, 4);

// ---------------- 楼 ----------------
const 灰 = { roofTile: 'slate' }, 白 = { wall: 'whitewash', ...灰 }, 焦 = { wall: 'timber' };
// 坡顶
楼('jinja', '诹访神社', 'temple', 27, 0, 8, 5, 1, { floorHeight: 3, variant: 1 });
楼('moshe', '小社', 'temple', 21, 0, 4, 4, 1, { floorHeight: 2.2 });
楼('shewusuo', '社务所', 'house', 38, 0, 4, 4, 1, 焦);
// 山腰
楼('ta', '五重塔', 'landmark', 3, 0, 4, 4, 5, { roof: 'hip', ...灰, floorHeight: 2.5, features: ['belltower'], variant: 1 });
楼('xiaotang', '小堂', 'temple', 10, 0, 4, 4, 1, { roof: 'dome', ...焦 });
楼('zhonglou', '钟楼', 'landmark', 16, 0, 3, 3, 1, { roof: 'hip', ...灰, ...焦, floorHeight: 2.6, features: ['belltower'] });
楼('chawu', '望海茶屋', 'tavern', 46, 0, 5, 4, 1, { features: ['chimney'] });
楼('shan-1', null, 'house', 54, 0, 5, 4, 1, 白);
楼('shan-2', null, 'house', 63, 0, 4, 4, 2, { floorHeight: 2.2 });
楼('shan-3', null, 'house', 70, 0, 4, 4, 1, 焦);
// 寺町街
楼('dera', '寺町的佛寺', 'temple', 1, 13, 9, 6, 1, { roof: 'hip', ...灰, floorHeight: 3.1, variant: 2 });
楼('si-1', null, 'house', 12, 15, 3, 4, 2, { floorHeight: 2.2 });
楼('qifang', '漆瓷坊', 'shop', 19, 15, 5, 4, 2, { features: ['sign'], floorHeight: 2.2 });
楼('fengxing', '奉行所', 'palace', 37, 13, 10, 6, 1, { roof: 'hip', ...白, floorHeight: 3, variant: 2 });
楼('daojiang', '刀匠町', 'shop', 50, 15, 5, 4, 1, { ...焦, features: ['sign', 'chimney'] });
楼('si-2', null, 'house', 62, 15, 4, 4, 2, { ...白, floorHeight: 2.2 });
楼('si-3', null, 'house', 68, 15, 4, 4, 1, { wall: 'adobe' });
// 本町街
楼('ben-1', null, 'house', 1, 24, 3, 4, 1, 白);
楼('sihang', '丝割符行', 'shop', 9, 24, 6, 4, 1, { ...灰, wall: 'adobe', features: ['sign'], floorHeight: 2.6 });
楼('ben-2', null, 'house', 17, 24, 3, 4, 1, 焦);
楼('ben-3', null, 'house', 23, 24, 4, 4, 1, { wall: 'brick' });
楼('kezhan', '扇屋旅笼', 'inn', 34, 24, 6, 4, 2, { ...灰, features: ['sign'], floorHeight: 1.9 });
楼('liangti', '两替商', 'bank', 51, 24, 4, 4, 1, 白);
// 临海一排：黑瓦白墙，都是一层，不挡后面的街
楼('tongcang', '铜座', 'warehouse', 1, 33, 7, 4, 1, { ...白, floorHeight: 2.5 });
楼('midian', '米屋', 'shop', 10, 33, 5, 4, 1, { ...白, features: ['sign'] });
楼('hai-1', null, 'house', 18, 33, 3, 4, 1);
楼('jiuwu', '居酒屋', 'tavern', 23, 33, 5, 4, 1, 焦);
楼('fansuo', '波止场番所', 'harbor', 35, 33, 6, 4, 1, { roof: 'hip', ...灰, floorHeight: 2.2 });
楼('hai-2', null, 'house', 42, 33, 3, 4, 1, 白);
// 唐人屋敷
楼('tang-1', '唐人住的屋子', 'house', 66, 24, 4, 4, 1, { style: 'chinese' });
楼('tangren', '唐人屋敷', 'guild', 59, 24, 6, 4, 1, { ...灰, wall: 'brick', floorHeight: 2.8, variant: 7 });
楼('tushen', '土神堂', 'temple', 56, 24, 3, 4, 1, { style: 'chinese' });
// 出岛：城一边四栋、海一边三栋加旗台，都顺着弧线错开
const 兰 = { wall: 'timber', features: ['balcony'], roofTile: 'slate', floorHeight: 1.95 };
楼('lan-1', '乙名部屋', 'house', 34, 48, 4, 4, 2, { ...兰, variant: 5 });
楼('lan-2', '荷兰商人住的楼', 'house', 40, 50, 4, 4, 2, { ...兰, variant: 2 });
楼('chudao', '出岛荷兰仓', 'shop', 49, 50, 4, 4, 2, { ...兰, features: ['balcony', 'sign'], variant: 0 });
楼('lan-3', null, 'house', 55, 48, 4, 4, 2, { ...兰, variant: 3 });
楼('kapitan', '商馆长的楼', 'house', 31, 56, 5, 4, 2, { ...兰, roof: 'hip', variant: 5 });
楼('lan-4', '荷兰货仓', 'warehouse', 38, 59, 5, 4, 1, { ...白, floorHeight: 2.1 });
楼('qitai', '旗台', 'landmark', 45, 60, 3, 3, 1, { style: 'northern', roof: 'flat', wall: 'stone', features: ['crenellated'], floorHeight: 1.5 });
楼('lan-5', null, 'house', 52, 59, 4, 4, 2, { ...兰, variant: 4 });

// ---------------- 船 ----------------
城.船('helanchuan', 13.5, 64.5, 20, 6, 'indiaman', { label: '荷兰大船' });
城.船('tang-chuan-1', 8.5, 50.5, 15, 4.8, 'junk', { label: '泉州来的唐船' });
城.船('tang-chuan-2', 9.5, 57, 14, 4.4, 'junk', { label: '宁波来的唐船' });
城.船('tang-chuan-3', 70, 55, 13, 4.2, 'junk', { heading: 'z', label: '唐船' });
城.船('bo-1', 25.6, 45, 6, 1.7, 'wasen').船('bo-2', 26, 51.5, 6, 1.8, 'wasen').船('bo-3', 38, 44.6, 5, 1.5, 'skiff').船('bo-4', 55, 44.6, 6, 1.7, 'wasen')
  .船('bo-5', 64, 45.5, 7, 2, 'fishing').船('bo-6', 60, 70.2, 13, 4.3, 'bezaisen', { sails: 'set', label: '去大坂的弁才船' }).船('bo-7', 30, 70.2, 13, 4.3, 'bezaisen', { label: '运铜的弁才船' }).船('bo-8', 45, 69, 6, 1.8, 'wasen');

// ---------------- 摆设 ----------------
// 参道上的朱红鸟居：码头口、上坡处、山腰
for (const z of [35, 20, 12]) 城.摆多('gate', [[29, z], [30, z], [31, z], [32, z]]);
// 唐人屋敷的围墙和门
for (let x = 55; x <= 73; x++) 城.摆(x >= 63 && x <= 65 ? 'gate' : 'wall', x, 34);
for (let z = 24; z < 34; z++) 城.摆('wall', 55, z).摆('wall', 73, z);
for (const x of [44, 48]) for (let z = 43; z < 49; z++) 城.摆('balustrade', x, z);
城.摊们([[8, 22, 'red'], [15, 21, 'blue'], [25, 21, 'red'], [47, 21, 'green'], [64, 21, 'green']], 'si');
城.摊们([[6, 30, 'red'], [18, 30, 'blue'], [23, 30, 'green'], [26, 30, 'red'], [43, 30, 'blue'], [48, 30, 'green']], 'ben');
城.摊们([[7, 39, 'blue'], [16, 40, 'red'], [22, 40, 'green'], [41, 39, 'blue'], [51, 38, 'red'], [56, 38, 'blue'], [59, 38, 'green'], [69, 38, 'red']], 'gang');
const 松 = 0, 樟 = 1, 竹 = 2, 杉 = 3, 伞松 = 4, 橘 = 5, 樱 = 13, 枫 = 14;
城.摆多('tree', [[1, 5], [8, 2], [44, 2], [61, 1], [67, 8], [27, 14], [34, 16], [0, 20]], { variant: 松 });
城.摆多('tree', [[2, 9], [52, 1], [53, 8], [27, 17], [34, 13], [50, 42], [18, 9], [64, 9], [56, 22]], { variant: 樱 });
城.摆多('tree', [[4, 6], [17, 16], [28, 9], [33, 9], [14, 9], [70, 13]], { variant: 枫 });
城.摆多('tree', [[20, 0], [20, 1], [25, 1], [36, 1], [42, 0], [42, 1], [20, 5], [42, 5]], { variant: 杉 });
城.摆多('tree', [[71, 21], [71, 31]], { variant: 樟 });
城.摆多('tree', [[59, 6], [60, 6], [59, 5], [73, 6], [0, 2], [0, 3], [72, 30], [72, 29], [41, 24], [43, 24]], { variant: 竹 });
城.摆多('tree', [[43, 9]], { variant: 伞松 });
城.摆多('tree', [[61, 53], [61, 57], [57, 58], [33, 53], [27, 13], [34, 14], [27, 16], [34, 17]], { variant: 橘 });
城.摆多('jars', [[58, 54], [60, 54], [58, 56], [60, 56], [17, 28], [21, 24], [42, 28], [69, 28], [68, 31], [58, 41], [67, 38], [22, 33], [8, 33], [50, 28], [24, 19], [60, 32]]);
城.摆多('well', [[59, 60], [10, 21], [21, 30], [67, 21], [60, 30], [12, 10], [52, 10], [44, 26]]);
城.摆多('fountain', [[25, 6], [38, 6], [9, 20]]); // 手水钵
城.摆多('lantern', [
  [28, 7], [33, 7], [28, 13], [33, 14], [28, 16], [33, 17], [28, 18], [33, 18],
  [2, 12], [10, 12], [18, 12], [40, 11], [51, 11], [62, 12], [71, 12],
  [2, 20], [12, 20], [18, 20], [25, 19], [36, 20], [47, 19], [55, 20], [61, 20], [69, 20],
  [1, 30], [8, 28], [15, 29], [22, 29], [28, 30], [33, 30], [42, 30], [50, 30], [54, 30], [62, 30], [67, 30],
  [8, 38], [16, 38], [22, 38], [28, 37], [33, 37], [42, 37], [49, 38], [54, 38], [62, 37], [66, 37], [72, 38],
  [19, 49], [21, 45], [44, 50], [48, 50], [39, 55], [54, 54], [43, 58], [50, 58], [36, 60], [57, 60], [48, 63], [44, 63],
]);
城.摆多('bollard', [[3, 42], [9, 42], [15, 42], [24, 42], [30, 42], [38, 42], [53, 42], [60, 42], [66, 42], [72, 42], [21, 49], [19, 46], [45, 65], [47, 65]]);
城.摆多('cargo-pile', [[1, 41], [7, 41], [14, 41], [27, 41], [41, 41], [57, 41], [62, 41], [70, 41], [43, 61], [51, 57], [38, 55]]);
城.摆多('crate', [[2, 41], [15, 41], [26, 41], [40, 41], [56, 41], [71, 41], [43, 62], [52, 57], [36, 62]], { stack: 2 });
城.摆多('crate', [[8, 41], [13, 41], [28, 41], [66, 41], [49, 62], [58, 33], [70, 33]]);
城.摆多('barrel', [[9, 33], [21, 33], [41, 33], [50, 63], [57, 61], [33, 52], [44, 54], [61, 41], [42, 24]]);
城.摆多('rope-anchor', [[10, 41], [32, 41], [55, 41], [51, 62]]);
城.摆多('spice-baskets', [[24, 22], [27, 21], [25, 31], [58, 39], [61, 39], [71, 39], [53, 39], [60, 31]]);
城.摆('net-rack', 17, 41).摆('fish-rack', 0, 38).摆('net-rack', 69, 36).摆('beached-canoe', 57, 36);
城.拉('qi-1', 'bunting', [57, 30], [66, 30], 3.2).拉('qi-2', 'bunting', [15, 31], [24, 31]).拉('qi-3', 'bunting', [42, 31], [50, 31]).拉('qi-4', 'bunting', [52, 40], [61, 40]).拉('qi-5', 'bunting', [15, 22], [24, 22]);
const 绳 = (id, 甲, 乙) => 城.props.push({ id, type: 'laundry-line', span: [{ building: 甲, side: 'east', t: 0.5, h: 2 }, { building: 乙, side: 'west', t: 0.5, h: 2 }] });
绳('bu-1', 'ben-2', 'ben-3'); 绳('bu-2', 'si-1', 'qifang');
城.拉('bu-3', 'laundry-line', [63, 7], [68, 7], 2.2);

// ---------------- 人 ----------------
城.泊(20, 50).生(20.5, 41.5);
城.信('xin-batavia', '巴达维亚来的荷兰商人', 43, 40, 'nl-gentleman').信('xin-fujian', '泉州来的唐船主', 25, 39, 'min-gentry')
  .信('xin-ningbo', '宁波来的唐船主', 59, 40, 'min-gentry', { palette: 'plum' }).信('xin-hakata', '博多来的织屋伙计', 12, 39, 'jp-merchant', { palette: 'ochre' }).信('xin-osaka', '大坂来的弁才船船头', 34, 40, 'jp-sailor', { palette: 'olive' })
  .信('xin-kagoshima', '萨摩来的黑糖船头', 47, 40, 'jp-merchant', { palette: 'teal' });
城.块('matou', '波止场', ['quay', 'work'], [[1, 38, 53, 4]])
  .块('tangqian', '唐人屋敷门前', ['quay', 'market'], [[54, 37, 19, 5]])
  .块('tangyuan', '唐人屋敷院里', ['residential', 'market'], [[59, 29, 11, 4]])
  .块('benjie', '本町街', ['street', 'market'], [[1, 29, 53, 4]])
  .块('sijie', '寺町街', ['street', 'official'], [[1, 20, 71, 4]])
  .块('fengqian', '奉行所门前', ['official', 'military'], [[37, 20, 10, 4]])
  .块('shenshe', '诹访神社', ['religious', 'plaza'], [[21, 6, 21, 2]])
  .块('shanyao', '山腰路', ['residential', 'garden'], [[1, 11, 70, 2]])
  .块('chudaojie', '出岛街', ['street', 'work'], [[39, 55, 15, 4]])
  .块('caiyuan', '出岛菜园', ['garden'], [[57, 53, 5, 6]]);
城.点('bai', 'pray', '在神社前拍手', 30, 6, { facing: 'up' }).点('bai-2', 'pray', '拜佛', 4, 21, { facing: 'up' }).点('wang', 'look-out', '望海', 45, 12).点('shao', 'guard', '奉行所站岗', 39, 20).点('shao-2', 'guard', '奉行所站岗', 43, 20)
  .点('qiaotou', 'guard', '守桥', 44, 41).点('yuan', 'work', '锄菜', 59, 55).点('yuan-2', 'work', '浇菜', 58, 57).点('shui', 'fetch-water', '打水', 11, 21).点('da', 'work', '打刀', 55, 21);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)];
城.群('tiaofu', 'jp-porter', 'matou', 数(2, 4, 2, 0), [{ when: 'day', do: 'carry', from: 'door:tongcang', to: 'zone:matou', item: 'crate' }, 逛('matou')])
  .群('mi', 'jp-porter', 'benjie', 数(1, 3, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:matou', to: 'door:midian', item: 'sack' }, 逛('benjie')])
  .群('chuanfu', 'jp-sailor', 'matou', 数(2, 4, 3, 1)).群('tangshui', 'min-sailor', 'tangqian', 数(1, 3, 2, 1))
  .群('tangfu', 'min-porter', 'tangqian', 数(1, 3, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:tangqian', to: 'door:tangren', item: 'crate' }, 逛('tangqian')])
  .群('tangshang', 'min-gentry', 'tangyuan', 数(1, 2, 2, 0), 聊('tangyuan')).群('tangmin', 'min-townsman', 'tangyuan', 数(1, 2, 2, 1))
  .群('fan', 'jp-vendor', 'benjie', 数(1, 4, 2, 0), [{ when: '*', do: 'work', zone: 'benjie' }]).群('fan-2', 'jp-vendor', 'matou', 数(1, 4, 2, 0), [{ when: '*', do: 'work', zone: 'matou' }]).群('fan-3', 'jp-vendor', 'sijie', 数(0, 3, 1, 0), [{ when: '*', do: 'work', zone: 'sijie' }]).群('fan-4', 'min-vendor', 'tangqian', 数(0, 3, 2, 0), [{ when: '*', do: 'work', zone: 'tangqian' }])
  .群('shang', 'jp-merchant', 'benjie', 数(1, 4, 2, 0), 聊('benjie')).群('shang-2', 'jp-merchant', 'chudaojie', 数(0, 2, 1, 0), 聊('chudaojie'))
  .群('fu', 'jp-woman', 'benjie', 数(1, 3, 2, 0)).群('fu-2', 'jp-woman', 'shenshe', 数(1, 2, 1, 0)).群('fu-3', 'jp-woman', 'sijie', 数(0, 3, 2, 0))
  .群('min', 'jp-townsman', 'sijie', 数(1, 3, 2, 1)).群('min-2', 'jp-townsman', 'shanyao', 数(0, 2, 1, 0)).群('min-3', 'jp-townsman', 'shenshe', 数(1, 2, 1, 0))
  .群('hai', 'jp-child', 'sijie', 数(0, 3, 1, 0)).群('hai-2', 'jp-child', 'shenshe', 数(0, 2, 1, 0))
  .群('wushi', 'jp-samurai', 'fengqian', 数(1, 3, 2, 2), [{ when: '*', do: 'patrol', zone: 'fengqian' }]).群('gengfu', 'jp-samurai', 'benjie', 数(0, 1, 1, 1), [{ when: '*', do: 'patrol', zone: 'benjie' }])
  .群('lanren', 'nl-gentleman', 'chudaojie', 数(1, 3, 2, 0), 聊('chudaojie')).群('lanshui', 'nl-sailor', 'chudaojie', 数(1, 3, 2, 1)).群('lanfu', 'jp-porter', 'chudaojie', 数(0, 2, 1, 0), [{ when: 'day', do: 'carry', from: 'door:lan-4', to: 'zone:chudaojie', item: 'barrel' }, 逛('chudaojie')])
  .群('yuanding', 'jp-townsman', 'caiyuan', 数(0, 1, 0, 0), [{ when: 'day', do: 'work', zone: 'caiyuan' }, 逛('caiyuan')])
  .群('gou', 'dog', 'benjie', 数(1, 2, 1, 1)).群('gezi', 'pigeon', 'shenshe', 数(1, 2, 1, 0)).群('ou', 'gull', 'matou', 数(2, 3, 1, 0));
城.写();
