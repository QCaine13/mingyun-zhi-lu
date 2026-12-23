// 南特（1700 年前后）：盐船和糖船的河港。运行：node tools/zaocheng/cheng/nantes.mjs
// 法国势力的近港，处处要比巴黎小一圈：图 64×56，楼 21 栋（tests/shili.test.ts 会量）。
import { 开城, 数 } from '../ku.mjs';

// ---- 人物原型都在这里换（借英国、荷兰的 1700 年装束）----
const 人 = { 商: 'en-gentleman', 夫: 'en-porter', 水手: 'en-sailor', 民: 'en-townsman', 贩: 'en-vendor', 妇: 'nl-woman', 孩: 'en-child', 荷兰商: 'nl-gentleman', 加的斯商: 'ib-gentleman', 修士: 'ib-friar', 更夫: 'watchman', 灯夫: 'lamplighter' };

const 宽 = 64, 深 = 56, 底 = 4, 岸 = 43;
const 城 = 开城({
  id: 'nantes', 名: '南特', 样式: 'french', 宽, 深, 底, 地: 'c', 边: { south: 'water' },
  说明:
    '1700 年前后的南特（合成布局，凭一般知识）。图的南 = 真实的南：南边是卢瓦尔河，从北边流进来的小河是埃尔德河，把城分成两半。西边是福斯码头，船东和仓库都在那儿；东边是老城：大教堂的两座平顶塔，再往东是布列塔尼公爵的城堡。为了好玩挪过、缩过的：城堡真的离河更近，外面有壕沟，这里放在大教堂东边的坡上，壕沟没有画；老城墙、河心的岛和一长串过河的桥没有画；费多岛的船东大宅那时候还没有动工，所以也没有。大船吃水深，真的多半停在下游的潘伯夫，用平底船驳货上来，这里让一两条中等的船开到了城下。',
});

// ---------------- 地 ----------------
城.铺(0, 岸, 宽, 深 - 岸, '~').铺(24, 0, 4, 岸, '~'); // 卢瓦尔河；埃尔德河
城.铺(1, 36, 23, 7, 'Q').铺(28, 36, 35, 7, 'Q'); // 福斯码头；老城的码头
城.铺(18, 岸, 3, 6, 'Q').铺(44, 岸, 3, 4, 'Q'); // 栈桥
城.铺(1, 0, 23, 14, 'g').铺(1, 6, 23, 3, 'e').铺(12, 8, 3, 6, 'e').抬(1, 0, 23, 14, 10); // 西坡：园子和土路
城.铺(28, 0, 35, 14, 'c').铺(28, 0, 6, 5, 'g').铺(49, 0, 14, 9, 'g').铺(34, 8, 13, 5, 'f').铺(49, 9, 13, 3, 'e').抬(28, 0, 35, 14, 10); // 东坡：教堂前的石坪，城堡外的草地
for (const x0 of [12, 40]) for (let x = x0; x < x0 + 3; x++) 城.铺(x, 14, 1, 2, 'f').抬(x, 14, 1, 1, 8).阶(x, 14, { height: 0.5 }).阶(x, 15);
城.铺(31, 24, 24, 5, 'f'); // 布费广场
城.铺(0, 0, 1, 岸, 'g').铺(63, 0, 1, 岸, 'g');
// 桥：两边石栏，当中走 3 格
城.铺(24, 21, 4, 5, 'f').抬(24, 21, 4, 5, 5).抬(25, 21, 2, 5, 6);
for (let x = 24; x < 28; x++) 城.摆('balustrade', x, 21).摆('balustrade', x, 25);

// ---------------- 楼 ----------------
const 石 = { wall: 'stone', roofTile: 'slate', floorHeight: 2.2 }, 灰 = { ...石, wall: 'plaster' }, 木 = { wall: 'timber', floorHeight: 2 };
// 北排
城.楼('xi-1', null, 'house', 3, 0, 5, 4, 2, { ...石, roof: 'hip', variant: 2 });
城.楼('xi-2', null, 'house', 16, 0, 5, 4, 2, { ...灰, variant: 1 });
城.楼('dong-1', null, 'house', 29, 0, 4, 4, 2, { ...木, variant: 0 });
城.楼('jiaotang', '圣彼得大教堂', 'temple', 36, 0, 8, 7, 1, { ...石, floorHeight: 5, features: ['belltower'], variant: 2 });
城.楼('chengbao', '公爵城堡', 'landmark', 51, 2, 9, 6, 2, { ...石, roof: 'flat', floorHeight: 2.6, features: ['crenellated'], variant: 1 });
// 中排
城.楼('buhang', '布行', 'shop', 3, 16, 5, 4, 2, { ...石, variant: 4 });
城.楼('yaocai', '药材铺', 'shop', 8, 16, 4, 4, 2, { ...灰, variant: 9 });
城.楼('tiejiang', '铁匠铺', 'guild', 17, 16, 5, 4, 1, { ...石, floorHeight: 2.6, features: ['chimney'], variant: 3 });
城.楼('zahuo', '海图洋货铺', 'shop', 30, 16, 5, 4, 2, { ...灰, variant: 5 });
城.楼('dong-2', null, 'house', 35, 16, 4, 4, 2, { ...木, variant: 6 });
城.楼('tangjiu', '糖酒行', 'shop', 45, 16, 5, 4, 2, { ...石, variant: 7 });
城.楼('dong-3', null, 'house', 50, 16, 4, 4, 2, { ...木, variant: 2 });
城.楼('dong-4', null, 'house', 58, 16, 4, 4, 1, { ...木, variant: 5 });
// 前排
城.楼('kezhan', '鹳鸟客栈', 'inn', 2, 31, 6, 4, 1, { ...灰, roof: 'hip', floorHeight: 2.6, variant: 4 });
城.楼('yancang', '盖朗德盐仓', 'warehouse', 10, 31, 6, 4, 1, { wall: 'stone', roofTile: 'slate', floorHeight: 2.4, variant: 2 });
城.楼('chuanchang', '造船棚', 'shipyard', 17, 31, 6, 4, 1, { floorHeight: 2.6, wall: 'timber', variant: 0 });
城.楼('muliao', '木料货栈', 'warehouse', 30, 31, 6, 4, 1, { wall: 'timber', floorHeight: 2.4, variant: 1 });
城.楼('jiuguan', '铁锚酒馆', 'tavern', 39, 31, 5, 4, 1, { ...木, floorHeight: 2.2, variant: 4 });
城.楼('shuiguan', '税关', 'harbor', 47, 31, 6, 4, 1, { ...石, roof: 'hip', floorHeight: 2.8, variant: 3 });
城.楼('dong-5', null, 'house', 57, 31, 4, 4, 1, { ...石, roof: 'hip', variant: 8 });
// 北坡上再有两户
城.楼('xi-3', null, 'house', 9, 0, 4, 4, 1, { ...木, variant: 3 });

// ---------------- 船 ----------------
城.船('da-1', 34, 49.4, 16, 4.6, 'fluyt', { label: '阿姆斯特丹来的笛形船' }).船('da-2', 8, 47.4, 14, 4.2, 'caravel', { label: '从加的斯回来的货船' })
  .船('yan-1', 54.5, 45.6, 8, 2.4, 'kaag', { label: '运盐的平底船' }).船('yan-2', 56, 51, 8, 2.4, 'kaag', { sails: 'set', label: '卢瓦尔河的平底船' }).船('yan-3', 15, 53, 8, 2.4, 'kaag', { sails: 'set', label: '往上游去的平底船' })
  .船('ting-1', 26, 32, 5, 1.6, 'skiff', { heading: 'z' }).船('ting-2', 26, 14, 5, 1.6, 'skiff', { heading: 'z' }).船('ting-3', 23, 47, 5, 1.6, 'skiff', { heading: 'z' }).船('ting-4', 49, 48.6, 5, 1.6, 'skiff', { heading: 'z' }).船('yu', 40, 53.6, 7, 2.2, 'fishing', { sails: 'set' });

// ---------------- 摆设 ----------------
城.摊们([[33, 23, 'red'], [38, 25, 'green'], [43, 23, 'blue'], [48, 25, 'red'], [53, 23, 'green']], 'bufei').摊们([[6, 25, 'blue'], [12, 24, 'red']], 'fosi').摊们([[37, 10, 'green']], 'jiao');
城.摆('well', 36, 28).摆('well', 14, 26).摆('fountain', 46, 27);
城.摆多('tree', [[2, 3], [14, 2], [22, 2], [3, 10], [6, 11], [18, 10], [21, 11], [34, 2], [46, 3], [49, 11], [61, 11], [8, 9]], { variant: 0 }).摆多('tree', [[30, 6], [32, 6], [47, 9]], { variant: 5 - 4 });
城.摆多('lantern', [[10, 7], [20, 7], [35, 9], [45, 9], [55, 10], [11, 21], [3, 22], [22, 21], [31, 21], [44, 21], [56, 21], [8, 28], [20, 28], [34, 29], [54, 29], [8, 37], [16, 37], [37, 37], [45, 36], [55, 37], [5, 42], [29, 42], [58, 42], [18, 47], [40, 42]]);
城.摆多('bollard', [[2, 42], [9, 42], [14, 42], [23, 42], [34, 42], [50, 42], [62, 42], [20, 46], [46, 45]]);
城.摆多('cargo-pile', [[5, 39], [6, 39], [11, 40], [12, 40], [32, 39], [33, 39], [52, 40]]);
城.摆多('barrel', [[8, 40], [9, 40], [8, 41], [38, 40], [39, 40], [38, 41], [45, 33], [45, 34], [51, 21], [16, 21]]);
城.摆多('crate', [[14, 39], [43, 40], [56, 40], [55, 25], [22, 27]], { stack: 2 }).摆多('crate', [[37, 32], [37, 33], [2, 27], [60, 25]]);
城.摆多('jars', [[29, 27], [50, 28], [4, 28]]).摆多('spice-baskets', [[35, 22], [40, 27], [10, 26]]);
城.摆('treadwheel-crane', 35, 38).摆('handcart', 22, 38).摆('handcart', 57, 27).摆('handcart', 48, 39).摆('rope-anchor', 15, 41).摆('net-rack', 60, 39).摆('fish-rack', 59, 28);
城.拉('qi-1', 'bunting', [44, 22], [52, 22], 3.2).拉('yi-1', 'laundry-line', [15, 6], [20, 6], 2.4).拉('yi-2', 'laundry-line', [57, 23], [61, 23], 2.4);

// ---------------- 人 ----------------
城.泊(19, 48).生(19.5, 40.5);
城.信('xin-paris', '巴黎来的钟表商', 26 - 4, 40, 人.商, { palette: 'plum' }).信('xin-amsterdam', '阿姆斯特丹来的船长', 31, 40, 人.荷兰商).信('xin-cadiz', '加的斯回来的水银商', 11, 38, 人.加的斯商, { palette: 'ochre' }).信('xin-rotterdam', '鹿特丹来买酒的商人', 40, 39, 'nl-gentleman', { palette: 'olive' }).信('xin-copenhagen', '哥本哈根来买酒的船长', 46, 40, 'nl-sailor', { palette: 'teal' });
城.块('fosi', '福斯码头', ['quay', 'work'], [[2, 36, 21, 6]])
  .块('dongan', '老城码头', ['quay', 'work'], [[29, 36, 33, 6]])
  .块('bufei', '布费广场', ['plaza', 'market'], [[30, 21, 26, 8]])
  .块('xijie', '船东街', ['street', 'residential'], [[2, 21, 21, 8]])
  .块('jiaoqian', '大教堂前', ['plaza', 'religious'], [[34, 8, 13, 5]])
  .块('baoqian', '城堡外', ['official', 'garden'], [[49, 9, 13, 4]])
  .块('yuanzi', '西坡的园子', ['garden', 'residential'], [[2, 6, 21, 6]]);
城.点('yan-g', 'work', '铲盐', 12, 38).点('chuan-g', 'work', '钉船板', 19, 37).点('chuan-g2', 'work', '搓缆绳', 21, 37).点('mu-g', 'work', '锯木头', 34, 37).点('an-g', 'work', '记货的数', 47, 41).点('yuan-g', 'work', '锄菜地', 5, 7).点('shui-1', 'fetch-water', '打水', 36, 27).点('shui-2', 'fetch-water', '打水', 14, 27).点('shou', 'guard', '守城堡的门', 53, 10).点('dao', 'pray', '教堂前祷告', 40, 9);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 卖 = (zone) => [{ when: '*', do: 'work', zone }];
城.群('kang', 人.夫, 'fosi', 数(1, 3, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:fosi', to: 'door:yancang', item: 'sack' }, 逛('fosi')])
  .群('kang-2', 人.夫, 'dongan', 数(1, 2, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:dongan', to: 'door:tangjiu', item: 'barrel' }, 逛('dongan')])
  .群('gong', 人.夫, 'fosi', 数(1, 3, 1, 0), 干('fosi')).群('gong-2', 人.夫, 'dongan', 数(0, 2, 1, 0), 干('dongan')).群('yuan', 人.民, 'yuanzi', 数(1, 1, 0, 0), 干('yuanzi'))
  .群('shui', 人.水手, 'fosi', 数(1, 2, 2, 1)).群('shui-2', 人.水手, 'dongan', 数(1, 3, 2, 1))
  .群('fan', 人.贩, 'bufei', 数(1, 4, 2, 0), 卖('bufei')).群('fan-2', 人.贩, 'xijie', 数(1, 2, 1, 0), 卖('xijie')).群('fan-3', 人.贩, 'jiaoqian', 数(0, 1, 0, 0), 卖('jiaoqian'))
  .群('shang', 人.商, 'bufei', 数(0, 2, 2, 0), 聊('bufei')).群('shang-2', 人.商, 'xijie', 数(0, 2, 2, 0))
  .群('fu', 人.妇, 'bufei', 数(1, 3, 1, 0)).群('fu-2', 人.妇, 'xijie', 数(1, 2, 1, 0)).群('fu-3', 人.妇, 'jiaoqian', 数(1, 1, 1, 0))
  .群('min', 人.民, 'bufei', 数(1, 2, 2, 0)).群('min-2', 人.民, 'baoqian', 数(0, 1, 1, 0)).群('min-3', 人.民, 'xijie', 数(0, 1, 1, 0)).群('xiu', 人.修士, 'jiaoqian', 数(1, 1, 1, 0))
  .群('hai', 人.孩, 'bufei', 数(0, 2, 1, 0)).群('geng', 人.更夫, 'bufei', 数(0, 0, 1, 1)).群('deng', 人.灯夫, 'xijie', 数(1, 0, 1, 0)).群('gou', 'dog', 'fosi', 数(1, 1, 1, 1)).群('ou', 'gull', 'dongan', 数(1, 1, 0, 0));
const 几 = (t) => 城.props.filter((p) => p.type === t).length;
console.log(`白天 ${城.population.reduce((和, 群) => 和 + 群.count.day, 0)} 人，灯笼 ${几('lantern')} 盏`);
城.写();
