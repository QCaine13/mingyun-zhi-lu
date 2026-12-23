// 威尼斯（1700 年前后）：正在老去的水城。运行：node tools/zaocheng/cheng/venice.mjs
import { 开城, 数 } from '../ku.mjs';

const 人 = { 绅: 'it-gentleman', 夫: 'it-porter', 水手: 'it-sailor', 民: 'it-townsman', 贩: 'it-vendor', 妇: 'it-woman', 孩: 'it-child', 土商: 'ot-merchant', 土水手: 'ot-sailor', 叙商: 'sy-merchant', 更夫: 'watchman' };

const 城 = 开城({
  id: 'venice', 名: '威尼斯', 样式: 'italian', 宽: 76, 深: 58, 底: 4, 地: 'f', 边: { north: 'water', south: 'water', east: 'water', west: 'water' },
  说明:
    '1700 年前后的威尼斯（合成布局，凭一般知识）。图的南 = 真实的南，也就是圣马可湾；四面都是潟湖。两根石柱、小广场、钟楼、总督宫、圣马可教堂的相对位置大致照真的，但教堂正门其实朝西，这里转成朝南，正对小广场；教堂和总督宫本来紧挨着，这里拉开了，前后错开，免得宫墙挡住圆顶；总督宫真实紧贴水边，这里退到小广场东侧。大广场在教堂西南，北边是旧行政官邸和钟表楼。兵工厂真实在东边约一公里外，土耳其商馆在大运河上游，镜子铺街和丝绸街在里亚托那头，都挪近了。真实的大船停在外锚地或海关角，这里直接停在石柱前。桥按 1700 年的样子大多没有高栏杆，这里为了看得清加了石栏。两根柱子上一只是飞狮、一位是圣西奥多，图上都是狮子。',
});

// ---------------- 地和水 ----------------
const 岸 = 42;
城.铺(0, 岸, 76, 16, '~').铺(0, 34, 76, 8, 'Q');
城.铺(0, 4, 43, 8, 'b').铺(26, 12, 19, 22, 'b'); // 大广场、小广场：1723 年换石板以前是人字砖加白石条
城.铺(43, 10, 33, 4, '~').铺(57, 14, 4, 28, '~'); // 东河：从东边进来，从宫后过，拐弯往南入湾
城.铺(0, 21, 18, 4, '~').铺(14, 25, 4, 17, '~'); // 西河
城.铺(33, 岸, 4, 7, 'Q'); // 上岸的栈桥，正对两根柱子中间
城.铺(66, 岸, 3, 4, 'Q'); // 兵工厂的小栈桥
城.铺(73, 7, 3, 3, '~').铺(74, 36, 2, 6, '~').铺(0, 37, 2, 5, '~'); // 岸线缺几个角，不要方方正正一块
// 桥：河面 4 格，抬成 5 6 6 5 级，两边是石栏，中间走 3 格
const 横桥 = (x, z) => { 城.铺(x, z, 4, 5, 'f').抬(x, z, 4, 5, 5).抬(x + 1, z, 2, 5, 6); for (let i = 0; i < 4; i++) 城.摆('balustrade', x + i, z).摆('balustrade', x + i, z + 4); };
const 竖桥 = (x, z) => { 城.铺(x, z, 5, 4, 'f').抬(x, z, 5, 4, 5).抬(x, z + 1, 5, 2, 6); for (let i = 0; i < 4; i++) 城.摆('balustrade', x, z + i).摆('balustrade', x + 4, z + i); };
横桥(14, 35); 横桥(57, 35); 横桥(57, 26); 竖桥(9, 21); 竖桥(64, 10);

// ---------------- 楼 ----------------
const 瓦 = { roof: 'hip' }, 铅 = { roofTile: 'plastered' };
城.楼('shengmake', '圣马可教堂', 'temple', 29, 0, 12, 8, 2, { roof: 'dome', ...铅, wall: 'stone', floorHeight: 3.2, variant: 2 });
城.楼('zongdugong', '总督宫', 'palace', 44, 14, 10, 6, 3, { ...瓦, wall: 'stone', floorHeight: 2.7, features: ['arcade'], variant: 2 });
城.楼('zhonglou', '圣马可钟楼', 'landmark', 22, 8, 3, 3, 6, { roof: 'flat', wall: 'brick', floorHeight: 2.8, features: ['belltower'], variant: 1 });
城.楼('zhu-1', '飞狮柱', 'landmark', 31, 38, 1, 1, 2, { roof: 'flat', wall: 'stone', floorHeight: 2.8, variant: 2 });
城.楼('zhu-2', '圣西奥多柱', 'landmark', 38, 38, 1, 1, 2, { roof: 'flat', wall: 'stone', floorHeight: 2.8, variant: 3 });
// 北排
城.楼('xingzheng', '旧行政官邸', 'bank', 2, 0, 10, 4, 3, { ...瓦, wall: 'whitewash', features: ['arcade'], variant: 2 });
城.楼('zhongbiao', '钟表楼', 'bank', 16, 0, 4, 4, 3, { roof: 'flat', wall: 'stone', features: ['arcade', 'belltower'], variant: 3 });
城.一排('bei', 0, [[22, 4, 4, 3, { variant: 2, features: ['balcony'] }], [45, 4, 4, 3, { variant: 12, roof: 'gable' }], [51, 4, 4, 2, { variant: 3 }], [57, 4, 4, 3, { variant: 6, features: ['balcony'] }], [71, 4, 4, 2, { variant: 7 }]], 瓦);
城.楼('xila', '希腊人的圣乔治教堂', 'temple', 63, 0, 6, 6, 1, { roof: 'gable', wall: 'stone', floorHeight: 4, features: ['belltower'], variant: 2 });
// 二排：铺子街
城.楼('jingfang', '镜子铺', 'shop', 1, 12, 5, 4, 1, { ...瓦, floorHeight: 2.8, features: ['sign'], variant: 8 });
城.楼('sihang', '丝行', 'shop', 7, 12, 5, 4, 1, { ...瓦, floorHeight: 2.8, features: ['sign'], variant: 9 });
城.楼('kezhan', '白狮客栈', 'inn', 14, 12, 5, 4, 2, { roof: 'gable', floorHeight: 2.3, features: ['sign'], variant: 12 });
城.一排('dong', 14, [[61, 3, 4, 2, { variant: 2 }], [70, 5, 4, 1, { variant: 13, roof: 'gable' }]], 瓦);
// 三排
城.楼('tushuguan', '圣马可图书馆', 'guild', 18, 20, 7, 4, 2, { roof: 'flat', wall: 'stone', floorHeight: 2.3, features: ['arcade'], variant: 2 });
城.楼('dongfang', '土耳其商馆', 'guild', 0, 25, 8, 5, 2, { ...瓦, wall: 'whitewash', floorHeight: 2.3, features: ['arcade'], variant: 6 });
城.楼('liangcang', '粮仓', 'warehouse', 19, 31, 6, 4, 1, { ...瓦, wall: 'brick', floorHeight: 2.6, variant: 2 });
城.楼('bingchang', '兵工厂铁铺', 'shipyard', 64, 27, 9, 4, 1, { wall: 'brick', floorHeight: 2.9, variant: 2 });
[62, 73].forEach((x, i) => 城.楼(`bingta-${i + 1}`, '兵工厂塔门', 'landmark', x, 29, 2, 2, 3, { roof: 'flat', wall: 'brick', floorHeight: 2.4, features: ['crenellated'], variant: 2 }));

城.楼('jiuguan', '希腊酒馆', 'tavern', 51, 26, 5, 4, 1, { ...瓦, features: ['sign'], variant: 3 });

// ---------------- 船 ----------------
城.船('dachuan-1', 13, 52, 18, 5.4, 'nau', { label: '去君士坦丁堡的大帆船' });
城.船('dachuan-2', 60, 53, 19, 3.2, 'galley', { label: '圣马可的桨帆船' });
城.船('fan-1', 48.5, 47, 12, 3.5, 'tartana', { label: '沿岸帆船' });
城.船('yu-1', 25, 46, 7, 2.2, 'fishing').船('yu-2', 71.5, 44.6, 6, 2, 'fishing').船('yu-3', 5, 45, 7, 2.2, 'fishing');
let 贡 = 0; const 贡多拉 = (x, z, heading = 'x', 长 = 6) => 城.船(`gongduola-${++贡}`, x, z, 长, 1, 'gondola', { heading, label: '贡多拉' });
贡多拉(38.2, 45.5, 'z'); 贡多拉(39.9, 45.5, 'z'); 贡多拉(31.8, 45.5, 'z'); 贡多拉(30, 45.5, 'z');
贡多拉(5, 22.2); 贡多拉(4, 24.1); 贡多拉(15.2, 30, 'z'); 贡多拉(16.8, 29, 'z');
贡多拉(49, 11.6); 贡多拉(47, 13.2); 贡多拉(72.5, 12); 贡多拉(58.3, 20, 'z'); 贡多拉(59.8, 33, 'z', 3.4);

// ---------------- 摆设 ----------------
城.摊们([[3, 8, 'red'], [7, 9, 'blue'], [11, 8, 'green'], [15, 9, 'red'], [19, 8, 'blue'], [17, 10, 'green']], 'da'); // 大广场
城.摊们([[27, 20, 'red'], [27, 24, 'green'], [27, 28, 'blue'], [41, 20, 'blue'], [41, 24, 'red'], [46, 26, 'green'], [47, 30, 'blue'], [46, 33, 'red']], 'xiao'); // 小广场两边，中轴空着
城.摊们([[1, 33, 'blue'], [7, 34, 'red']], 'shang');
城.摆多('well', [[12, 18], [52, 23], [66, 20], [59, 7], [4, 38]]); // 小广场上的石井口
城.摆多('lantern', [
  [2, 5], [14, 6], [21, 6], [28, 9], [41, 9], [8, 11], [47, 7], [55, 5], [62, 8], [70, 7],
  [6, 18], [13, 17], [20, 18], [27, 14], [42, 14], [44, 21], [54, 21], [31, 32], [39, 32], [31, 25], [39, 25], [31, 18], [39, 18], [22, 27], [62, 19], [69, 20], [74, 23],
  [49, 28], [55, 32], [10, 28], [12, 32], [3, 36], [12, 40], [20, 36], [31, 40], [39, 40], [50, 40], [55, 36], [62, 36], [72, 37], [33, 47], [36, 47], [66, 44],
]);
城.摆多('tree', [[74, 19], [73, 24], [62, 24]], { variant: 3 }).摆多('tree', [[11, 31], [56, 24], [74, 33], [20, 5], [50, 5]], { variant: 0 });
城.摆多('bollard', [[2, 41], [7, 41], [20, 41], [25, 41], [30, 41], [39, 41], [44, 41], [49, 41], [54, 41], [63, 41], [73, 41], [33, 44], [36, 44], [68, 45]]);
城.摆多('cargo-pile', [[3, 40], [6, 40], [9, 36], [20, 39], [23, 40], [26, 36], [45, 39], [48, 39], [52, 39], [64, 39], [70, 39], [73, 35], [18, 37], [61, 33], [2, 31], [55, 31], [55, 16]]);
城.摆多('crate', [[2, 40], [21, 40], [24, 39], [46, 39], [51, 40], [65, 39], [71, 39], [9, 31], [74, 32]], { stack: 2 });
城.摆多('crate', [[8, 40], [22, 40], [53, 39], [71, 38], [19, 36], [44, 27], [55, 17]]);
城.摆多('barrel', [[10, 40], [18, 39], [27, 40], [55, 39], [63, 38], [73, 32], [12, 27], [21, 16], [0, 16]]);
城.摆多('jars', [[6, 16], [13, 16], [20, 15], [9, 32], [28, 21], [43, 21], [43, 25], [50, 29], [6, 32], [2, 34], [20, 11], [24, 6], [69, 18], [61, 7], [9, 8]]);
城.摆多('spice-baskets', [[5, 8], [13, 8], [17, 9], [28, 25], [28, 29], [42, 22], [49, 30], [5, 34], [21, 8], [9, 34], [45, 30]]);
城.摆多('rope-anchor', [[11, 41], [28, 41], [47, 41], [62, 40], [71, 41]]);
城.摆多('handcart', [[23, 36], [47, 37], [66, 37], [10, 19], [28, 17], [5, 6], [70, 33]], { rot: 90 });
城.摆('net-rack', 5, 37).摆('net-rack', 72, 38).摆('fish-rack', 9, 38);
城.拉('qi-1', 'bunting', [28, 12], [35, 12]).拉('qi-2', 'bunting', [35, 12], [42, 12]).拉('qi-3', 'bunting', [4, 7], [12, 7]).拉('qi-4', 'bunting', [45, 24], [54, 24]);
const 绳 = (id, 甲, 乙, h = 3.6) => 城.props.push({ id, type: 'laundry-line', span: [{ building: 甲, side: 'east', t: 0.5, h }, { building: 乙, side: 'west', t: 0.5, h }] });
绳('yi-1', 'sihang', 'kezhan', 2.4); 绳('yi-2', 'bei-3', 'bei-4'); 绳('yi-3', 'xila', 'bei-5');
城.拉('yi-4', 'laundry-line', [64, 22], [69, 22], 2.3);

// ---------------- 人 ----------------
城.泊(34, 48).生(35, 39.5);
城.信('xin-constantinople', '君士坦丁堡来的商人', 28, 37, 人.土商).信('xin-aleppo', '阿勒颇来的丝商', 42, 37, 人.叙商).信('xin-zadar', '扎达尔来的盐船船主', 48, 38, 'it-sailor', { palette: 'olive' }).信('xin-salonica', '萨洛尼卡来的烟叶商', 34, 38, 人.土商, { palette: 'ochre' });
城.块('matou', '石柱码头', ['quay', 'work'], [[18, 36, 12, 5], [40, 35, 16, 6]])
  .块('ximatou', '商馆码头', ['quay', 'work', 'market'], [[2, 31, 11, 10]])
  .块('dongmatou', '兵工厂前', ['shipyard', 'work'], [[62, 32, 13, 9]])
  .块('xiaoguangchang', '小广场', ['plaza', 'market'], [[27, 12, 17, 22]])
  .块('daguangchang', '大广场', ['plaza', 'market'], [[1, 6, 20, 5], [26, 10, 16, 2]])
  .块('chahui', '钟表楼前', ['plaza'], [[12, 6, 9, 5]]).块('zhongxin', '小广场当中', ['plaza'], [[29, 17, 9, 7]])
  .块('gongqian', '宫门前', ['official', 'plaza'], [[45, 21, 11, 5], [43, 26, 7, 9], [51, 31, 5, 4]])
  .块('puzi', '铺子街', ['street', 'market'], [[0, 17, 21, 3]])
  .块('beian', '北岸小街', ['street', 'residential', 'religious'], [[44, 5, 18, 3], [58, 8, 4, 2], [62, 7, 11, 3]])
  .块('dongjie', '东街', ['street', 'residential'], [[62, 19, 13, 5]]);
城.点('zao-1', 'work', '刨船板', 65, 34).点('zao-2', 'work', '捻缝', 68, 35).点('zao-3', 'work', '搓缆', 71, 36)
  .点('gong-1', 'guard', '宫门站岗', 47, 21).点('gong-2', 'guard', '宫门站岗', 51, 21)
  .点('shui-1', 'fetch-water', '打水', 12, 19).点('shui-2', 'fetch-water', '打水', 66, 21).点('dao', 'pray', '在教堂前祷告', 33, 10).点('kan', 'look-out', '看船', 43, 40);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: '*', do: 'work', zone }];
城.群('tiaofu', 人.夫, 'matou', 数(1, 5, 2, 0), [{ when: 'day', do: 'carry', from: 'zone:matou', to: 'door:liangcang', item: 'sack' }, 逛('matou')])
  .群('tiaofu-2', 人.夫, 'ximatou', 数(1, 3, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:ximatou', to: 'door:dongfang', item: 'crate' }, 逛('ximatou')])
  .群('shuishou', 人.水手, 'matou', 数(1, 4, 3, 2)).群('tushuishou', 人.土水手, 'ximatou', 数(1, 2, 2, 1)).群('tushang', 人.土商, 'ximatou', 数(0, 3, 2, 0), 聊('ximatou'))
  .群('fan', 人.贩, 'daguangchang', 数(1, 5, 3, 0), 干('daguangchang')).群('fan-2', 人.贩, 'xiaoguangchang', 数(1, 4, 3, 0), 干('xiaoguangchang')).群('fan-3', 人.贩, 'gongqian', 数(0, 3, 1, 0), 干('gongqian')).群('fan-4', 人.贩, 'ximatou', 数(0, 2, 1, 0), 干('ximatou'))
  .群('shen', 人.绅, 'xiaoguangchang', 数(0, 5, 3, 1), 聊('zhongxin')).群('shen-2', 人.绅, 'daguangchang', 数(0, 4, 3, 1), 聊('chahui')).群('shen-3', 人.绅, 'gongqian', 数(1, 3, 2, 0), 聊('gongqian'))
  .群('fu', 人.妇, 'puzi', 数(1, 3, 2, 0)).群('fu-2', 人.妇, 'beian', 数(1, 3, 2, 0)).群('fu-3', 人.妇, 'daguangchang', 数(1, 2, 2, 0)).群('fu-4', 人.妇, 'dongjie', 数(1, 2, 1, 0))
  .群('min', 人.民, 'puzi', 数(1, 3, 2, 0)).群('min-2', 人.民, 'xiaoguangchang', 数(1, 2, 2, 0)).群('min-3', 人.民, 'dongjie', 数(1, 2, 1, 0))
  .群('hai', 人.孩, 'daguangchang', 数(0, 3, 1, 0)).群('hai-2', 人.孩, 'beian', 数(0, 2, 1, 0))
  .群('jiang', 人.民, 'dongmatou', 数(1, 3, 2, 0), [{ when: 'day', do: 'work', zone: 'dongmatou' }, 逛('dongmatou')])
  .群('gengfu', 人.更夫, 'xiaoguangchang', 数(1, 0, 1, 1), [{ when: '*', do: 'patrol', zone: 'xiaoguangchang' }]).群('gengfu-2', 人.更夫, 'puzi', 数(0, 0, 1, 1), [{ when: '*', do: 'patrol', zone: 'puzi' }])
  .群('gou', 'dog', 'puzi', 数(1, 1, 1, 1)).群('gezi', 'pigeon', 'daguangchang', 数(3, 6, 2, 0)).群('ou', 'gull', 'matou', 数(2, 3, 1, 0));
城.写();
