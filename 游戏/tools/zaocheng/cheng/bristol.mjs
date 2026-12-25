// 布里斯托尔（1700 年前后）：船桅杆立在街上的城。运行：node tools/zaocheng/cheng/bristol.mjs
// 英国势力的近港，处处要比伦敦小一圈：图 68×60，楼 22 栋，白天的人、灯笼都比伦敦少（tests/shili.test.ts 会量）。
import { 开城, 数 } from '../ku.mjs';

// ---- 人物原型都在这里换 ----
const 人 = {
  商: 'en-gentleman', 夫: 'en-porter', 水手: 'en-sailor', 民: 'en-townsman', 贩: 'en-vendor', 妇: 'en-woman', 孩: 'en-child',
  里斯本商: 'ib-gentleman', 更夫: 'watchman', 灯夫: 'lamplighter',
};

const 城 = 开城({
  id: 'bristol', 名: '布里斯托尔', 样式: 'english', 宽: 68, 深: 60, 底: 4, 地: 'c', 边: { south: 'water' },
  说明:
    '1700 年前后的布里斯托尔（合成布局，凭一般知识）。图的南 = 真实的南：南边横着的是埃文河，中间从南往北伸进城里的是弗罗姆河，涨潮时大船一直开到街边。为了好玩挪过、缩过的：圣玛丽·雷德克利夫教堂真的在埃文河南岸的红土坡上，这里挪到水道尽头的北坡，站在码头就能看见；它的塔尖早年被雷劈断，一直没有修，塔真的连着教堂，这里分成两栋并排放；塔上剩的一小截尖顶没有画，只画成平顶；女王广场才量好地、栽下树苗，四面的房子只起了北面几栋；老城真的在弗罗姆河和埃文河之间的坡上，这里放在图的东北；糖坊和黄铜坊真的散在城里城外，都拉到了水道西岸。水道上的吊桥、老城墙、西边的大教堂没有画；瓶子形的玻璃窑眼下没有合适的样子，也没有画。',
});

// ---------------- 地 ----------------
const 岸 = 48, 头 = 22; // 埃文河从 z=48 起；弗罗姆河从南边伸进来，到 z=22 为止
城.铺(0, 岸, 68, 12, '~').铺(26, 头, 12, 岸 - 头, '~');
城.铺(1, 40, 25, 8, 'Q').铺(38, 40, 29, 8, 'Q').铺(21, 头, 5, 18, 'Q').铺(38, 头, 6, 18, 'Q').铺(21, 19, 23, 3, 'Q'); // 码头沿水走一圈
城.铺(39, 岸, 3, 5, 'Q').抬(39, 岸, 3, 5, 4).铺(4, 岸, 3, 4, 'Q').抬(4, 岸, 3, 4, 4); // 两条栈桥
城.抬(0, 0, 45, 12, 8).抬(1, 12, 12, 12, 8).抬(45, 0, 23, 12, 12).抬(45, 12, 23, 11, 8); // 教堂那片高地；东边老城的坡，一层比一层高
城.铺(22, 0, 22, 12, 'g').铺(27, 4, 15, 8, 'f').铺(1, 0, 21, 12, 'g').铺(1, 5, 26, 3, 'e'); // 教堂的草坪；西北的园子和土路
城.铺(1, 12, 12, 12, 'g').铺(9, 8, 3, 14, 'e').铺(3, 19, 9, 3, 'e').铺(1, 28, 13, 7, 'e'); // 园子往南连到糖坊背后；糖坊门前的泥院子
城.铺(45, 27, 22, 9, 'f').铺(47, 30, 8, 5, 'g').铺(58, 30, 8, 5, 'g'); // 女王广场：两块刚量好的草地
城.铺(0, 0, 1, 岸, 'g').铺(67, 0, 1, 岸, 'g');
// 图边的草坡一行降一级，图外就不会拖出一条直直的陡坎
for (let z = 0; z < 岸; z++) { 城.抬(0, z, 1, 1, Math.max(4, Math.min(8, 30 - z))); 城.抬(67, z, 1, 1, Math.max(4, Math.min(12, 18 - Math.floor(z * 0.7)))); }
const 上 = (x, n, z) => { for (let i = 0; i < n; i++) 城.阶(x + i, z); };
城.抬(32, 12, 7, 1, 4); 上(32, 7, 12); // 教堂前
上(53, 3, 12); // 上老城
城.抬(56, 23, 3, 1, 4); 上(56, 3, 23); // 广场往上
for (const [z0, 低] of [[17, 4], [8, 8]]) for (let z = z0; z < z0 + 3; z++) 城.铺(44, z, 1, 1, 'c').抬(44, z, 1, 1, 低).阶(44, z, { rise: '+x' });
城.铺(42, 8, 2, 3, 'f');

// ---------------- 楼 ----------------
const 砖 = { wall: 'brick', floorHeight: 2.1 }, 木 = { wall: 'timber', floorHeight: 1.95 };
// 教堂和断了尖的塔
城.楼('jiaotang', '圣玛丽·雷德克利夫教堂', 'temple', 32, 0, 8, 8, 1, { wall: 'stone', roofTile: 'slate', floorHeight: 4.6, variant: 1 });
城.楼('tuta', '雷德克利夫秃塔', 'landmark', 28, 0, 4, 4, 5, { wall: 'stone', roof: 'flat', roofTile: 'plastered', floorHeight: 2.3, features: ['crenellated'], variant: 1 });
// 老城的木架房
城.楼('lao-1', null, 'house', 47, 0, 4, 5, 2, { ...木, variant: 0 });
城.楼('lao-2', null, 'house', 53, 0, 4, 5, 2, { ...木, variant: 6 });
城.楼('jiuguan', '老橡树酒馆', 'tavern', 60, 0, 5, 5, 2, { ...木, variant: 7 });
城.楼('yancao', '烟草铺', 'guild', 62, 12, 4, 4, 2, { ...木, variant: 3 });
// 老城脚下两排铺子。shop 橱窗和幌子的图案看 variant 除以 4 的余数：0 茶具、1 布、2 粮；没有烟草和铁器的图案，那两家用 guild，免得挂错幌子
城.楼('tangliang', '糖粮行', 'shop', 46, 12, 5, 4, 2, { ...砖, variant: 2 });
城.楼('yanghuo', '洋货铺', 'shop', 57, 12, 4, 4, 2, { ...砖, roofTile: 'slate', variant: 4 });
城.楼('buhang', '呢绒行', 'shop', 46, 23, 5, 4, 2, { ...砖, variant: 1 });
城.楼('guangchang-2', null, 'house', 51, 23, 4, 4, 2, { ...砖, roofTile: 'slate', variant: 0 });
城.楼('guangchang-1', null, 'house', 60, 23, 6, 4, 2, { ...砖, roofTile: 'slate', variant: 3 });
// 埃文河边
城.楼('kezhan', '红隼客栈', 'inn', 46, 37, 6, 4, 2, { ...砖, roof: 'hip', variant: 4 });
城.楼('muliao', '木料货栈', 'warehouse', 61, 37, 5, 4, 1, { wall: 'timber', floorHeight: 2.5, variant: 1 });
// 西岸的作坊
城.楼('xi-1', null, 'house', 14, 0, 6, 4, 2, { ...砖, variant: 2 });
城.楼('xi-2', null, 'house', 4, 0, 5, 4, 1, { ...砖, floorHeight: 2.6, variant: 0 });
城.楼('tongfang', '黄铜坊', 'guild', 14, 12, 6, 5, 2, { ...砖, roof: 'hip', roofTile: 'slate', features: ['chimney'], variant: 3 });
城.楼('qiangpu', '铁枪铺', 'guild', 15, 25, 5, 4, 2, { ...砖, variant: 8 });
城.楼('tangfang', null, 'warehouse', 2, 24, 8, 4, 2, { ...砖, floorHeight: 2.1, features: ['chimney'], variant: 1 });
// 糖坊的高烟囱：借 arabian 的小圆塔（1×1，砖墙，往上收），门朝北躲在后面
for (const [i, x, 高] of [[1, 4, 2.2], [2, 7, 1.85]]) 城.楼(`yancong-${i}`, null, 'landmark', x, 23, 1, 1, 4, { style: 'arabian', wall: 'brick', roof: 'flat', roofTile: 'plastered', features: ['crenellated'], floorHeight: 高, door: 'north', variant: 1, litWindows: false });
城.楼('xiuchuan', '修船棚', 'shipyard', 4, 36, 7, 4, 1, { wall: 'timber', floorHeight: 2.4, variant: 2 });
城.楼('jiuguan-2', '船锚酒馆', 'tavern', 14, 36, 5, 4, 1, { ...砖, floorHeight: 2.4, variant: 5 });

// ---------------- 船 ----------------
城.船('da-1', 34, 36.5, 17, 4.8, 'nau', { heading: 'z', label: '停在街边的大船' })
  .船('da-2', 28.7, 30.5, 13, 3.8, 'caravel', { heading: 'z', label: '等潮水的货船' })
  .船('da-3', 19, 55.2, 18, 5.4, 'nau', { label: '去里斯本的商船' }).船('da-4', 55, 54.2, 14, 4.2, 'caravel', { label: '利物浦来的盐船' })
  .船('fan-1', 34, 57.6, 7, 2.2, 'fishing', { sails: 'set' }).船('fan-2', 65, 57.6, 7, 2.2, 'fishing', { sails: 'set' })
  .船('ting-2', 28, 42, 5, 1.6, 'skiff', { heading: 'z' }).船('ting-3', 37, 51, 5, 1.6, 'skiff', { heading: 'z' })
  .船('ting-4', 2.4, 51.5, 5, 1.6, 'skiff', { heading: 'z' }).船('ting-6', 45, 57.4, 5, 1.6, 'skiff');

// ---------------- 摆设 ----------------
城.摊们([[24, 15, 'red'], [28, 17, 'blue'], [39, 15, 'green'], [41, 18, 'red']], 'tou'); // 水道尽头的集
城.摊们([[52, 19, 'blue'], [62, 20, 'red'], [51, 9, 'green'], [58, 8, 'red']], 'lao');
城.摊们([[42, 29, 'blue']], 'yu');
// 女王广场刚栽的树苗，和量地的桩
城.摆多('tree', [[48, 32], [51, 32], [54, 32], [48, 34], [58, 32], [61, 32], [64, 32], [62, 34]], { variant: 1 });
城.摆多('bollard', [[47, 30], [54, 34], [58, 34], [65, 30]]);
城.摆多('tree', [[23, 1], [25, 3], [42, 1], [2, 2], [11, 1], [21, 2], [15, 10], [18, 10], [2, 22], [5, 22], [9, 22], [1, 14]], { variant: 0 });
城.摆多('tree', [[0, 24]], { variant: 1 });
城.摆多('lantern', [
  [45, 28], [56, 32], [66, 28], [46, 21], [55, 17], [66, 18], [46, 10], [57, 10], [65, 9],
  [38, 25], [38, 33], [38, 41], [25, 26], [25, 34], [25, 43], [30, 10], [30, 16], [38, 17], [13, 20], [12, 31], [60, 44], [52, 43], [39, 51], [11, 44],
]);
城.摆多('bollard', [[38, 29], [38, 37], [25, 30], [25, 38], [30, 21], [34, 21], [13, 47], [48, 47], [57, 47], [41, 52]]);
城.摆多('cargo-pile', [[40, 32], [41, 32], [23, 29], [23, 36], [7, 31], [8, 31], [54, 45], [55, 45], [18, 45]]);
城.摆多('barrel', [[41, 36], [42, 37], [24, 32], [3, 31], [4, 31], [51, 46], [21, 34]]);
城.摆多('crate', [[40, 38], [23, 40], [22, 40], [13, 24], [55, 25]], { stack: 2 });
城.摆多('crate', [[60, 39], [60, 38], [59, 39]]); // 木料货栈边上
城.摆多('jars', [[33, 17], [52, 7]]).摆多('spice-baskets', [[27, 17], [40, 17]]);
城.摆('well', 60, 10, { id: 'laocheng-jing', label: '老城的井' }).摆('well', 23, 20);
城.摆('treadwheel-crane', 42, 23).摆('handcart', 41, 34, { rot: 90 }).摆('handcart', 22, 31, { rot: 90 }).摆('handcart', 11, 33);
城.摆多('rope-anchor', [[13, 45], [45, 46]]).摆('net-rack', 22, 46).摆('beached-canoe', 2, 46);
城.拉('yi-2', 'laundry-line', [3, 12], [7, 12], 2.4).拉('yi-1', 'laundry-line', [48, 7], [52, 6], 2.6).拉('qi-1', 'bunting', [24, 13], [31, 13], 3.2);

// ---------------- 人 ----------------
城.泊(40, 52).生(40.5, 44.5);
城.信('xin-london', '伦敦来的商人', 45, 43, 人.商).信('xin-lisbon', '里斯本来的酒商', 36, 19, 人.里斯本商, { palette: 'plum' }).信('xin-liverpool', '利物浦来的盐船船长', 40, 29, 人.水手, { palette: 'ochre' }).信('xin-porto', '波尔图来的酒船船主', 39, 40, 人.里斯本商, { palette: 'olive' });
城.信('xin-charleston', '查尔斯顿来的鹿皮商', 53, 41, 'en-gentleman', { palette: 'ochre' });
城.块('dongan', '水道东岸', ['quay', 'work'], [[39, 23, 5, 16]])
  .块('hebian', '埃文河码头', ['quay', 'work'], [[45, 42, 21, 5]])
  .块('xian', '水道西岸', ['quay', 'work'], [[21, 23, 4, 23]])
  .块('tou', '水道尽头的集', ['plaza', 'market'], [[21, 14, 22, 7]])
  .块('jiaotangqian', '教堂前', ['plaza', 'religious'], [[28, 9, 14, 3]])
  .块('guangchang', '女王广场', ['plaza'], [[45, 28, 21, 2], [55, 30, 3, 6]])
  .块('pujie', '铺子街', ['street', 'market'], [[45, 17, 21, 4]])
  .块('laocheng', '老城', ['street', 'market', 'residential'], [[46, 6, 20, 5]])
  .块('zuofang', '作坊院子', ['work'], [[2, 29, 11, 5], [13, 18, 8, 4]])
  .块('xijie', '修船滩', ['work', 'quay'], [[2, 41, 18, 6]])
  .块('yuanzi', '园子路', ['residential', 'garden'], [[3, 5, 19, 3], [9, 9, 3, 11]]);
城.点('tang-1', 'work', '往桶里装糖', 5, 32).点('tang-2', 'work', '卸煤', 9, 30).点('tong-1', 'work', '敲铜锅', 14, 21).点('tong-2', 'work', '称铜料', 18, 20)
  .点('chuan-1', 'work', '补船板', 6, 46).点('chuan-2', 'work', '搓缆绳', 10, 46)
  .点('mu-1', 'work', '锯木头', 63, 46).点('mu-2', 'work', '量木板', 60, 45).点('an-1', 'work', '拉吊车', 41, 25).点('an-2', 'work', '记货的数', 43, 32)
  .点('shui-1', 'fetch-water', '打水', 60, 11).点('dao-1', 'pray', '教堂前祷告', 35, 11).点('di-1', 'work', '量广场的地', 56, 34);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 卖 = (zone) => [{ when: '*', do: 'work', zone }];
城.群('kang', 人.夫, 'dongan', 数(1, 2, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:dongan', to: 'door:tangliang', item: 'sack' }, 逛('dongan')])
  .群('kang-2', 人.夫, 'xian', 数(1, 2, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:xian', to: 'zone:zuofang', item: 'barrel' }, 逛('xian')])
  .群('diaofu', 人.夫, 'dongan', 数(0, 1, 1, 0), 干('dongan')).群('yufan', 人.贩, 'dongan', 数(0, 1, 0, 0), 卖('dongan')).群('liangdi', 人.民, 'guangchang', 数(0, 1, 0, 0), 干('guangchang'))
  .群('tangong', 人.夫, 'zuofang', 数(1, 3, 1, 0), 干('zuofang')).群('mujiang', 人.夫, 'hebian', 数(1, 2, 1, 0), 干('hebian')).群('chuanjiang', 人.夫, 'xijie', 数(1, 2, 1, 0), 干('xijie'))
  .群('shuishou', 人.水手, 'dongan', 数(1, 3, 3, 1)).群('shuishou-2', 人.水手, 'xian', 数(1, 2, 2, 1)).群('shuishou-3', 人.水手, 'hebian', 数(1, 1, 1, 1))
  .群('fan', 人.贩, 'tou', 数(1, 3, 1, 0), 卖('tou')).群('fan-2', 人.贩, 'laocheng', 数(0, 1, 1, 0), 卖('laocheng')).群('fan-3', 人.贩, 'pujie', 数(1, 1, 1, 0), 卖('pujie'))
  .群('shang', 人.商, 'guangchang', 数(0, 2, 2, 0), 聊('guangchang')).群('shang-2', 人.商, 'pujie', 数(0, 1, 1, 0))
  .群('fu', 人.妇, 'tou', 数(1, 2, 1, 0)).群('fu-2', 人.妇, 'laocheng', 数(1, 2, 1, 0)).群('fu-3', 人.妇, 'jiaotangqian', 数(0, 1, 1, 0))
  .群('min', 人.民, 'pujie', 数(1, 2, 2, 0)).群('min-2', 人.民, 'tou', 数(1, 1, 2, 0)).群('min-3', 人.民, 'laocheng', 数(0, 1, 1, 1)).群('min-4', 人.民, 'yuanzi', 数(0, 1, 1, 0))
  .群('hai', 人.孩, 'guangchang', 数(0, 2, 1, 0)).群('gengfu', 人.更夫, 'tou', 数(0, 0, 1, 1)).群('denghuo', 人.灯夫, 'pujie', 数(1, 0, 1, 0))
  .群('gou', 'dog', 'dongan', 数(1, 1, 1, 1)).群('ou', 'gull', 'hebian', 数(1, 2, 1, 0));
const 白天 = 城.population.reduce((和, 群) => 和 + 群.count.day, 0);
console.log(`白天 ${白天} 人，灯笼 ${城.props.filter((p) => p.type === 'lantern').length} 盏，船 ${城.props.filter((p) => p.type === 'boat').length} 条`);
城.写();
