// 马赛（1700 年前后）：坡下一口长方形的老港，两座堡垒把着口。运行：node tools/zaocheng/cheng/marseille.mjs
// 法国势力的远港，处处比南特再小一圈：图 56×48，楼 15 栋（tests/shili.test.ts 会量）。
import { 开城, 数 } from '../ku.mjs';

// ---- 人物原型都在这里换（借意大利人的装束，地中海边差得不远）----
const 人 = { 商: 'it-gentleman', 夫: 'it-porter', 水手: 'it-sailor', 民: 'it-townsman', 贩: 'it-vendor', 妇: 'it-woman', 孩: 'it-child', 加的斯商: 'ib-gentleman', 阿勒颇商: 'sy-merchant', 更夫: 'watchman' };

const 宽 = 56, 深 = 48, 底 = 4;
const 城 = 开城({
  id: 'marseille', 名: '马赛', 样式: 'italian', 宽, 深, 底, 地: 'c', 边: { west: 'water' },
  说明:
    '1700 年前后的马赛（合成布局，凭一般知识）。图的南 = 真实的南：中间横着的长方形海湾就是老港，口子朝西；北岸是坡上的老城，港口北边把门的是圣约翰堡的方塔，南边是圣尼古拉堡；对岸东头是国王的桨帆船工场。房子是地中海边的灰泥墙、红瓦顶，跟巴黎的石板顶不一样，所以借了意大利的样式。那时候的马赛已经是好几万人的大港，这里按“离巴黎远，开局就小”的规矩缩小了；市政厅、济贫院、坡上的风车没有画；港口真的更长更窄。',
});

// ---------------- 地 ----------------
const 北 = 28, 南 = 41; // 老港：z 28–40
城.铺(0, 北, 宽 - 4, 南 - 北, '~').铺(0, 0, 3, 深, '~'); // 老港；西边是外海
城.铺(3, 22, 53, 6, 'Q').铺(52, 28, 4, 13, 'Q').铺(3, 41, 53, 2, 'Q'); // 北岸码头，东头绕过去，南岸的窄码头
城.铺(3, 28, 5, 1, 'Q').铺(26, 28, 3, 5, 'Q').铺(43, 28, 3, 3, 'Q'); // 栈桥
城.铺(3, 0, 53, 13, 'e').铺(3, 0, 53, 5, 'g').铺(16, 6, 10, 5, 'f').铺(3, 5, 53, 1, 'g').抬(3, 0, 53, 12, 10); // 坡上的老城
for (const x0 of [18, 31]) for (let x = x0; x < x0 + 3; x++) 城.铺(x, 12, 1, 2, 'f').抬(x, 12, 1, 1, 8).阶(x, 12, { height: 0.5 }).阶(x, 13);
// 图边一行降一级，图外就不会拖出一条直直的陡坎；西边临海的一列也压低
for (let z = 0; z < 41; z++) 城.抬(55, z, 1, 1, Math.max(4, Math.min(10, 14 - z))).抬(3, z, 1, 1, 4);
城.铺(3, 43, 53, 5, 'g').铺(41, 43, 11, 5, 'e').铺(3, 0, 1, 20, 's').铺(55, 0, 1, 48, 'g');

// ---------------- 楼 ----------------
const 灰 = { roof: 'hip', wall: 'plaster', floorHeight: 2.2 }, 白 = { ...灰, wall: 'whitewash' };
// 坡上
城.楼('po-1', null, 'house', 6, 0, 4, 4, 2, { ...灰, variant: 1 });
城.楼('jiaotang', '山坡老教堂', 'temple', 17, 0, 6, 6, 1, { wall: 'stone', floorHeight: 4.4, features: ['belltower'], variant: 4 });
城.楼('po-2', null, 'house', 27, 0, 4, 4, 2, { ...白, variant: 10 });
城.楼('jiuguan', '葡萄架酒馆', 'tavern', 36, 0, 5, 4, 1, { ...灰, floorHeight: 2.6, variant: 5 });
城.楼('po-3', null, 'house', 46, 0, 4, 4, 2, { ...灰, variant: 14 });
// 码头后头一排铺子
城.楼('sihang', '丝棉行', 'shop', 8, 14, 5, 4, 2, { ...灰, variant: 5 });
城.楼('nifang', '呢绒坊', 'shop', 13, 14, 4, 4, 1, { ...白, floorHeight: 2.6, variant: 1 });
城.楼('yaocai', '药材行', 'shop', 22, 14, 4, 4, 2, { ...灰, variant: 11 });
城.楼('yanghuo', '香皂洋货铺', 'shop', 26, 14, 5, 4, 1, { ...白, floorHeight: 2.6, variant: 15 });
城.楼('kezhan', '海豚客栈', 'inn', 35, 14, 6, 4, 2, { ...灰, variant: 1 });
城.楼('jiuliang', '酒粮行', 'shop', 41, 14, 4, 4, 1, { ...白, floorHeight: 2.6, variant: 10 });
城.楼('tiemu', '铁木货栈', 'warehouse', 48, 14, 6, 4, 1, { wall: 'stone', floorHeight: 2.8, variant: 1 });
// 把门的两座堡垒，对岸的桨帆船工场。意大利样式的公会、银庄和宽 7 格以上的船厂会带威尼斯的飞狮，这里都避开
城.楼('shengyuehan', '圣约翰堡', 'landmark', 4, 21, 3, 3, 4, { wall: 'stone', roof: 'flat', roofTile: 'plastered', floorHeight: 1.7, features: ['crenellated'], variant: 1 });
城.楼('shengnigula', '圣尼古拉堡', 'landmark', 5, 43, 8, 5, 1, { wall: 'stone', roof: 'flat', roofTile: 'plastered', floorHeight: 2.8, features: ['crenellated'], variant: 1, door: 'north' });
城.楼('gongchang', '桨帆船工场', 'shipyard', 35, 43, 6, 5, 1, { wall: 'stone', floorHeight: 2.6, variant: 1, door: 'east' });

// ---------------- 船 ----------------
城.船('jiang-1', 41, 36.4, 18, 3.2, 'galley', { label: '国王的桨帆船' }).船('shang-1', 17, 31.4, 13, 4, 'caravel', { label: '跑黎凡特的货船' })
  .船('ta-1', 37, 31.2, 10, 3, 'tartana', { label: '沿岸的塔坦船' }).船('ta-2', 20, 38, 10, 3, 'tartana', { sails: 'set', label: '出港的塔坦船' }).船('ta-3', 5.4, 35, 8, 2.4, 'tartana', { sails: 'set' })
  .船('ting-1', 30.4, 30.6, 5, 1.6, 'skiff', { heading: 'z' }).船('ting-2', 48.6, 31, 5, 1.6, 'skiff', { heading: 'z' }).船('ting-3', 11, 38.6, 5, 1.6, 'skiff');

// ---------------- 摆设 ----------------
城.摊们([[16, 21, 'red'], [33, 21, 'blue'], [38, 21, 'green']], 'an').摊们([[17, 9, 'green'], [23, 9, 'red']], 'po');
城.摆('fountain', 20, 9).摆('well', 34, 8).摆('cannon', 14, 45).摆('cannon', 17, 45);
城.摆多('tree', [[12, 2], [15, 2], [25, 2], [33, 2], [44, 2], [52, 2], [10, 9], [40, 10], [49, 10]], { variant: 2 }).摆多('tree', [[4, 9], [53, 9], [28, 45], [22, 45], [30, 46], [52, 46]], { variant: 4 }).摆多('tree', [[24, 7], [16, 7]], { variant: 1 });
城.摆多('lantern', [[14, 8], [26, 9], [37, 7], [47, 7], [7, 20], [20, 19], [31, 19], [45, 19], [54, 20], [9, 25], [24, 26], [34, 26], [47, 26], [53, 35], [28, 41], [44, 42]]);
城.摆多('bollard', [[12, 27], [20, 27], [35, 27], [40, 27], [50, 27], [52, 31], [52, 38], [20, 41], [33, 41], [28, 31]]);
城.摆多('cargo-pile', [[15, 25], [16, 25], [38, 25], [39, 25], [51, 23]]).摆多('barrel', [[43, 25], [44, 25], [43, 24], [46, 16], [46, 17], [48, 43]]);
城.摆多('crate', [[18, 24], [48, 24], [53, 25]], { stack: 2 }).摆多('crate', [[20, 17], [34, 17], [49, 43]]);
城.摆多('jars', [[6, 17], [46, 21], [12, 21]]).摆多('spice-baskets', [[24, 21], [31, 21], [37, 9]]);
城.摆('treadwheel-crane', 30, 23).摆('handcart', 49, 21).摆('handcart', 21, 24, { rot: 90 }).摆('net-rack', 11, 24).摆('fish-rack', 7, 19).摆('rope-anchor', 53, 29);
城.拉('yi-1', 'laundry-line', [28, 6], [33, 6], 2.4).拉('qi-1', 'bunting', [23, 20], [30, 20], 3.2).拉('yi-2', 'laundry-line', [6, 7], [11, 7], 2.4);

// ---------------- 人 ----------------
城.泊(27, 32).生(27.5, 25.5);
城.信('xin-cadiz', '加的斯来的船主', 33, 24, 人.加的斯商, { palette: 'ochre' }).信('xin-aleppo', '阿勒颇来的丝商', 25, 23, 人.阿勒颇商, { palette: 'plum' }).信('xin-barcelona', '巴塞罗那来的塔坦船长', 30, 26, 人.加的斯商, { palette: 'teal' });
城.信('xin-cairo', '开罗来的印花布商', 18, 26, 'ar-merchant', { palette: 'teal' });
城.块('matou', '老港码头', ['quay', 'work'], [[9, 22, 43, 5]])
  .块('pujie', '铺子街', ['street', 'market'], [[8, 19, 45, 3]])
  .块('poshang', '坡上老城', ['street', 'residential'], [[12, 6, 40, 5]])
  .块('nanan', '南岸', ['quay', 'work'], [[16, 41, 35, 2], [43, 44, 7, 3]])
  .块('dongtou', '港东头', ['quay'], [[53, 28, 2, 12]]);
城.点('an-1', 'work', '记货的数', 17, 23).点('an-2', 'work', '补帆', 41, 23).点('gong-1', 'work', '修桨', 45, 45).点('gong-2', 'work', '刷船底的油', 47, 42).点('shui', 'fetch-water', '打水', 34, 9);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 卖 = (zone) => [{ when: '*', do: 'work', zone }];
城.群('kang', 人.夫, 'matou', 数(1, 3, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:matou', to: 'door:tiemu', item: 'crate' }, 逛('matou')])
  .群('gong', 人.夫, 'matou', 数(1, 2, 1, 0), 干('matou')).群('chuan', 人.夫, 'nanan', 数(0, 2, 1, 0), 干('nanan')).群('shui', 人.水手, 'matou', 数(1, 3, 3, 1)).群('shui-2', 人.水手, 'dongtou', 数(0, 1, 1, 0))
  .群('fan', 人.贩, 'pujie', 数(1, 3, 1, 0), 卖('pujie')).群('fan-2', 人.贩, 'poshang', 数(1, 1, 1, 0), 卖('poshang'))
  .群('shang', 人.商, 'pujie', 数(0, 2, 2, 0)).群('fu', 人.妇, 'pujie', 数(1, 2, 1, 0)).群('fu-2', 人.妇, 'poshang', 数(1, 2, 1, 0)).群('min', 人.民, 'poshang', 数(1, 2, 2, 0)).群('hai', 人.孩, 'poshang', 数(0, 1, 1, 0))
  .群('geng', 人.更夫, 'pujie', 数(0, 0, 1, 1)).群('gou', 'dog', 'matou', 数(1, 1, 1, 1)).群('ou', 'gull', 'matou', 数(1, 1, 0, 0));
const 几 = (t) => 城.props.filter((p) => p.type === t).length;
console.log(`白天 ${城.population.reduce((和, 群) => 和 + 群.count.day, 0)} 人，灯笼 ${几('lantern')} 盏`);
城.写();
