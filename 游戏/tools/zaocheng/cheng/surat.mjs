// 苏拉特（1700 年前后）：莫卧儿皇帝的海港。运行：node tools/zaocheng/cheng/surat.mjs
import { 开城, 数 } from '../ku.mjs';

// ---- 人物原型都在这里换 ----
const 人 = {
  商: 'mg-merchant', 夫: 'mg-porter', 水手: 'mg-sailor', 民: 'mg-townsman', 贩: 'mg-vendor', 妇: 'mg-woman', 孩: 'mg-child', 兵: 'mg-guard',
  阿拉伯商: 'sy-merchant', 阿曼人: 'sy-bedouin', 马德拉斯商: 'in-merchant', 洋商: 'en-gentleman', 洋水手: 'en-sailor',
};

const 城 = 开城({
  id: 'surat', 名: '苏拉特', 样式: 'indian', 宽: 74, 深: 66, 底: 6, 地: 'g', 边: { south: 'water' },
  说明:
    '1700 年前后的苏拉特，莫卧儿帝国的大海港（合成布局，凭一般知识）。图的南 = 真实的西北，也就是塔普蒂河；真实的大船停在下游二十来公里的苏瓦里锚地，为了好玩挪到了城下。河边石砌城堡四角圆塔、三面护城河，堡东大空场是市集；清真寺和印度庙隔街相望，真实的城里没有挨得这么近；英国、荷兰商馆并排放在北街，实际分在城里几处；城墙没有画。样式包是马拉巴尔海岸的：茅草顶和木楼偏南方，苏拉特的富商宅用平顶砖楼代替；城堡借用北欧样式的圆塔堡，清真寺和几栋穆斯林商人的宅子借用阿拉伯样式（真的清真寺更像古吉拉特苏丹时代的石寺，真的城堡没有红锥顶和百叶窗）。靛蓝池用阶梯水池代替。',
});

// ---------------- 地 ----------------
const 码 = 44, 岸 = 50; // 码头从 z=44 起，水从 z=50 起
城.铺(0, 岸, 74, 16, '~');
城.铺(0, 码, 61, 6, 'Q').抬(0, 码, 61, 6, 4);
城.铺(61, 码, 13, 6, 's').抬(61, 码, 13, 6, 4).抬(61, 48, 13, 2, 3); // 帕西人船坞的泥滩
城.铺(33, 岸, 3, 7, 'Q').抬(33, 岸, 3, 7, 4); // 主栈桥
城.铺(55, 岸, 3, 5, 'Q').抬(55, 岸, 3, 5, 4); // 小栈桥
城.铺(1, 9, 71, 6, 'e'); // 北街：寺前、商馆前
城.铺(1, 19, 71, 6, 'e'); // 大巴扎
城.铺(18, 25, 3, 5, 'e').铺(16, 15, 6, 4, 'e'); // 清真寺和印度庙之间那条街一直往南
城.铺(18, 29, 54, 5, 'e'); // 南街
城.铺(19, 30, 19, 14, 'e'); // 堡前大空场
城.铺(38, 34, 34, 10, 'e').铺(50, 9, 4, 35, 'e').铺(22, 15, 10, 4, 'e').铺(37, 15, 34, 4, 'e').铺(21, 25, 50, 4, 'e');
城.铺(1, 38, 18, 6, 'e').铺(1, 25, 17, 2, 'g'); // 堡门前；河北边的小树林
城.铺(32, 9, 5, 35, 'b'); // 从码头直上北街的砖路
城.铺(38, 7, 34, 2, 'e').铺(20, 0, 3, 9, 'e').铺(8, 8, 11, 4, 'f'); // 清真寺前石板地
城.铺(1, 27, 17, 2, '~').铺(1, 29, 2, 9, '~').铺(16, 29, 2, 9, '~'); // 护城河，里面留一圈草地能走。x=0 不能是水：图边会往外无限延伸，成了一条河
const 上 = (x, n) => { for (let i = 0; i < n; i++) 城.阶(x + i, 码, { height: 0.5 }); };
上(7, 4); 上(23, 4); 上(32, 5); 上(50, 4); 上(65, 3);

// ---------------- 楼 ----------------
const 平 = { roof: 'flat' }, 阿 = { style: 'arabian', roof: 'flat', roofTile: 'plastered' };
// 城堡 = 一座方堡 + 四座单独的圆塔。北欧样式的 landmark 自带四角圆塔，但堡顶会插荷兰旗，所以拆开拼。
const 堡 = { style: 'northern', wall: 'stone', features: ['crenellated'] };
城.楼('chengbao', '苏拉特城堡', 'warehouse', 6, 31, 7, 7, 2, { ...堡, roof: 'flat', floorHeight: 2.6 });
[[4, 30], [13, 30], [4, 36], [13, 36]].forEach(([x, z], i) => 城.楼(`baota-${i + 1}`, '城堡圆塔', 'landmark', x, z, 2, 2, 4, { ...堡, roof: 'flat', floorHeight: 1.65 }));
// 北排
城.楼('qingzhensi', '清真寺', 'temple', 9, 0, 9, 8, 2, { style: 'arabian', roof: 'dome', roofTile: 'plastered', wall: 'whitewash', features: ['belltower'] });
城.楼('miao', '印度庙', 'temple', 23, 0, 9, 9, 1, { roof: 'hip', wall: 'plaster', floorHeight: 3 });
城.楼('shangguan', '英国商馆', 'palace', 39, 0, 9, 7, 2, { roof: 'hip', wall: 'whitewash', features: ['arcade', 'balcony'] });
城.楼('helan', '荷兰商馆', 'palace', 54, 0, 8, 6, 2, { roof: 'flat', wall: 'plaster', features: ['arcade', 'balcony'] });
城.楼('fushang-1', '船主的宅子', 'house', 66, 0, 5, 5, 3, { ...平, wall: 'brick', features: ['balcony', 'crenellated'] });
城.楼('fushang-2', null, 'house', 2, 0, 4, 4, 2, { ...阿, wall: 'whitewash', features: ['balcony'] });
// 二排：巴扎北侧，门对着巴扎
城.一排('min', 15, [[2, 4, 4, 1, { roof: 'hip', wall: 'adobe' }], [8, 3, 4, 1, { ...平, wall: 'plaster' }], [13, 3, 4, 1, { wall: 'adobe' }]]);
城.楼('fushang-3', null, 'house', 49, 0, 4, 5, 2, { ...平, wall: 'whitewash', features: ['balcony'] });
城.楼('mianhang', '棉行', 'shop', 23, 15, 5, 4, 1, { ...平, wall: 'whitewash', features: ['sign', 'arcade'] });
城.楼('zhubao', '珠宝街', 'shop', 38, 15, 5, 4, 1, { ...平, wall: 'brick', features: ['sign', 'arcade', 'crenellated'] });
城.楼('xiangliao', '香料行', 'shop', 45, 15, 5, 4, 1, { roof: 'hip', wall: 'timber', features: ['sign', 'arcade'] });
城.一排('fu', 15, [[55, 4, 4, 1, { ...阿, wall: 'plaster' }], [61, 4, 4, 1, { roof: 'hip', wall: 'plaster' }], [67, 4, 4, 1, { ...平, wall: 'stone' }]]);
// 三排
城.楼('liangshi', '粮市', 'market', 22, 25, 6, 4, 1, { roof: 'hip', wall: 'plaster' });
城.楼('dianlan', '靛蓝行', 'shop', 38, 25, 6, 4, 1, { ...平, wall: 'plaster', features: ['sign', 'arcade'] });
城.楼('kezhan', '朝圣客栈', 'inn', 55, 25, 7, 4, 1, { ...平, wall: 'whitewash', features: ['sign', 'arcade'] });
城.一排('nan', 25, [[65, 4, 4, 1, { roof: 'hip', wall: 'adobe' }], [70, 3, 3, 1, { ...平, wall: 'plaster' }]]);
// 河边
城.楼('shuiguan', '税关', 'harbor', 40, 36, 7, 4, 1, { ...平, wall: 'whitewash' });
城.楼('rangong', '染工家', 'house', 48, 35, 4, 4, 1, { ...平, wall: 'plaster' });
城.楼('huozhan', '木料货栈', 'warehouse', 55, 36, 5, 4, 1, { wall: 'plaster' });
城.楼('chuanwu', '帕西船坞铁铺', 'shipyard', 63, 36, 8, 4, 1, { wall: 'stone' });

// ---------------- 船 ----------------
城.船('chaosheng', 14, 59, 20, 6, 'nau', { label: '去吉达的朝圣船' });
城.船('yingchuan', 60, 61.5, 17, 5.4, 'indiaman', { label: '英国商船' });
城.船('pa-1', 45, 55, 13, 3.6, 'pattamar', { label: '沿岸帆船' });
城.船('pa-2', 43, 62.5, 13, 3.6, 'pattamar', { sails: 'set' });
城.船('pa-3', 67, 54, 11, 3.2, 'pattamar', { label: '刚下水的新船' });
城.船('bo-1', 29.4, 52, 6, 1.1, 'dugout').船('bo-2', 5, 52.5, 6, 1, 'dugout').船('bo-3', 13, 52, 5, 1.6, 'skiff').船('bo-4', 38.8, 51.6, 5, 1.6, 'skiff').船('bo-5', 51.5, 51.6, 6, 1, 'dugout').船('bo-6', 22, 52.5, 7, 2, 'fishing');

// ---------------- 摆设 ----------------
城.摊们([[22, 21, 'red'], [27, 22, 'blue'], [30, 21, 'green'], [38, 22, 'red'], [42, 22, 'green'], [44, 21, 'blue'], [49, 22, 'red'], [57, 22, 'green'], [60, 21, 'red'], [6, 21, 'blue'], [10, 22, 'red']], 'ba');
城.摊们([[23, 32, 'red'], [26, 33, 'green'], [23, 36, 'blue'], [27, 36, 'red'], [30, 34, 'blue'], [43, 32, 'green'], [47, 32, 'red']], 'chang');
城.摆多('tree', [[21, 34], [29, 39], [21, 11], [12, 21], [63, 31], [4, 41], [48, 42]], { variant: 0 }); // 榕树
城.摆多('tree', [[2, 25], [6, 26], [10, 25], [14, 26]], { variant: 0 });
城.摆多('tree', [[0, 3], [7, 2], [21, 2], [35, 2], [36, 6], [64, 4], [72, 3], [0, 12], [72, 8], [0, 22], [73, 22], [73, 29], [73, 35], [0, 40], [62, 45], [72, 45], [6, 17], [65, 17]], { variant: 6 }); // 椰子
城.摆多('tree', [[19, 1], [63, 2], [7, 7], [52, 16], [51, 27], [63, 27]], { variant: 11 }); // 芭蕉
城.摆多('tree', [[37, 3], [66, 8], [20, 17], [72, 41]], { variant: 12 });
城.摆('temple-tank', 3, 9, { id: 'xishouchi', label: '洗手池' });
城.摆('temple-tank', 45, 24, { id: 'dianchi', label: '靛蓝池' }).摆('temple-tank', 45, 27, { id: 'dianchi-2', label: '靛蓝池' });
城.摆多('well', [[24, 12], [60, 12], [64, 21], [29, 31]]);
城.摆多('lantern', [
  [8, 12], [17, 12], [22, 10], [31, 12], [37, 11], [45, 9], [52, 10], [62, 9], [69, 12],
  [2, 20], [7, 19], [18, 20], [29, 20], [37, 20], [44, 19], [51, 20], [59, 19], [68, 20],
  [21, 29], [31, 30], [37, 30], [45, 30], [54, 31], [62, 30], [69, 31], [20, 38], [31, 38], [37, 38], [53, 37], [61, 38],
  [3, 45], [14, 45], [21, 45], [31, 45], [38, 45], [47, 45], [56, 45], [33, 54], [35, 51], [57, 53],
]);
城.摆多('bollard', [[4, 49], [11, 49], [18, 49], [25, 49], [30, 49], [38, 49], [44, 49], [50, 49], [59, 49], [33, 56], [35, 56], [55, 54]]);
城.摆多('cargo-pile', [[10, 47], [12, 48], [20, 47], [24, 48], [40, 47], [42, 48], [43, 47], [48, 48], [53, 47], [57, 47], [56, 41], [59, 41], [40, 41], [30, 23], [22, 23], [37, 23], [21, 30], [61, 42]]);
城.摆多('crate', [[11, 47], [21, 48], [41, 48], [49, 48], [54, 48], [58, 48], [61, 41], [46, 41], [30, 24], [43, 23]], { stack: 2 });
城.摆多('crate', [[19, 48], [39, 48], [52, 48], [39, 24], [62, 23]]);
城.摆多('jars', [[29, 23], [37, 24], [48, 25], [48, 27], [48, 29], [50, 26], [8, 21], [13, 20], [26, 36], [62, 29], [2, 24], [59, 24], [45, 48], [22, 13], [70, 23], [32, 14]]);
城.摆多('spice-baskets', [[43, 21], [46, 21], [50, 21], [44, 20], [50, 20], [22, 20], [29, 22], [28, 34], [22, 36], [22, 32], [50, 31], [22, 47], [46, 47]]);
城.摆多('barrel', [[62, 41], [71, 42], [47, 41], [26, 48], [50, 47], [63, 44], [58, 24]]);
城.摆多('rope-anchor', [[16, 48], [28, 48], [60, 48], [64, 48]]);
城.摆('net-rack', 7, 48).摆('net-rack', 70, 48).摆('fish-rack', 1, 47).摆('fish-rack', 69, 46).摆('beached-canoe', 65, 46).摆('beached-canoe', 0, 45);
城.拉('qi-1', 'bunting', [22, 34], [30, 35]).拉('qi-2', 'bunting', [23, 24], [31, 24]).拉('qi-3', 'bunting', [38, 24], [46, 24]).拉('qi-4', 'bunting', [23, 10], [31, 10]);
// 楼到楼的绳子：染好的布
const 绳 = (id, 甲, 乙) => 城.props.push({ id, type: 'laundry-line', span: [{ building: 甲, side: 'east', t: 0.5, h: 2.1 }, { building: 乙, side: 'west', t: 0.5, h: 2.1 }] });
绳('bu-1', 'min-1', 'min-2'); 绳('bu-2', 'min-2', 'min-3'); 绳('bu-3', 'fu-1', 'fu-2'); 绳('bu-4', 'fu-2', 'fu-3'); 绳('bu-5', 'kezhan', 'nan-1');
城.拉('bu-6', 'laundry-line', [50, 24], [50, 29], 2.3);
// 墙上的火盆
const 火 = (id, building, t, h = 2.2) => 城.props.push({ id, type: 'wall-torch', attach: { building, side: 'south', t, h } });
火('huo-1', 'chengbao', 0.2); 火('huo-2', 'chengbao', 0.8); 火('huo-3', 'shuiguan', 0.2); 火('huo-4', 'huozhan', 0.15);

// ---------------- 人 ----------------
城.泊(34, 56).生(34.5, 47.5);
城.信('xin-mocha', '摩卡来的咖啡商人', 28, 46, 人.阿拉伯商).信('xin-muscat', '马斯喀特的阿曼船长', 24, 46, 人.阿曼人)
  .信('xin-coromandel', '马德拉斯来的布商', 39, 46, 人.马德拉斯商).信('xin-batavia', '巴达维亚来的荷兰商人', 43, 45, 人.洋商);
城.信('xin-mombasa', '蒙巴萨来的象牙商', 49, 45, 'sw-merchant', { palette: 'teal' });
// 地块从门口往外一格开始：门口那格算进来，人会站在门上，人物检查就不过
城.块('matou', '河边码头', ['quay', 'work'], [[2, 44, 58, 5]])
  .块('kongchang', '堡前大空场', ['plaza', 'market'], [[19, 32, 18, 11]])
  .块('bazha', '大巴扎', ['street', 'market'], [[2, 20, 69, 5]])
  .块('ranchang', '靛蓝染坊', ['work'], [[48, 24, 5, 5]])
  .块('siqian', '寺庙前街', ['plaza', 'religious'], [[8, 10, 28, 5]])
  .块('zhubaojie', '珠宝街口', ['street', 'market'], [[37, 20, 14, 4]])
  .块('shangguanjie', '商馆前街', ['street', 'official'], [[40, 9, 15, 5]])
  .块('nanjie', '南街', ['street', 'residential'], [[38, 30, 33, 4]])
  .块('baomen', '堡门前', ['military', 'gate'], [[2, 39, 16, 4]])
  .块('chuanwutan', '帕西船坞', ['shipyard', 'work'], [[62, 41, 10, 7]]);
城.点('zao-1', 'work', '刨船板', 66, 43).点('zao-2', 'work', '捻缝', 68, 47).点('zao-3', 'work', '搓缆', 64, 47).点('zao-4', 'work', '熬桐油', 71, 44)
  .点('bao-1', 'guard', '堡门站岗', 8, 39).点('bao-2', 'guard', '堡门站岗', 11, 39).点('ran-1', 'work', '搅靛蓝', 49, 26).点('ran-2', 'work', '捞布', 49, 28).点('ran-3', 'work', '拧布', 49, 24).点('shui-1', 'fetch-water', '打水', 24, 13).点('dao', 'pray', '在庙前祷告', 25, 11).点('dao-2', 'pray', '在庙前祷告', 29, 11);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)];
城.群('tiaofu', 人.夫, 'matou', 数(2, 5, 2, 0), [{ when: 'day', do: 'carry', from: 'door:huozhan', to: 'zone:matou', item: 'sack' }, 逛('matou')])
  .群('tiaofu-2', 人.夫, 'kongchang', 数(1, 3, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:matou', to: 'door:liangshi', item: 'sack' }, 逛('kongchang')])
  .群('shuishou', 人.水手, 'matou', 数(2, 4, 4, 2)).群('yangren', 人.洋水手, 'matou', 数(0, 2, 2, 1))
  .群('fan', 人.贩, 'bazha', 数(2, 6, 4, 0), [{ when: '*', do: 'work', zone: 'bazha' }]).群('fan-2', 人.贩, 'kongchang', 数(1, 3, 3, 0), [{ when: '*', do: 'work', zone: 'kongchang' }]).群('fan-3', 人.贩, 'nanjie', 数(0, 2, 1, 0), [{ when: '*', do: 'work', zone: 'nanjie' }])
  .群('shang', 人.商, 'bazha', 数(1, 4, 2, 0), 聊('zhubaojie')).群('shang-2', 人.商, 'shangguanjie', 数(0, 3, 2, 0), 聊('shangguanjie')).群('shang-3', 人.商, 'kongchang', 数(0, 2, 2, 0))
  .群('fu', 人.妇, 'bazha', 数(1, 4, 2, 0)).群('fu-2', 人.妇, 'nanjie', 数(1, 3, 2, 0)).群('fu-3', 人.妇, 'siqian', 数(2, 3, 2, 0), [{ when: 'day', do: 'work', zone: 'siqian' }, 逛('siqian')])
  .群('min', 人.民, 'siqian', 数(2, 4, 4, 0)).群('min-2', 人.民, 'kongchang', 数(1, 3, 3, 0)).群('min-3', 人.民, 'nanjie', 数(0, 3, 2, 0))
  .群('hai', 人.孩, 'kongchang', 数(0, 2, 1, 0)).群('hai-2', 人.孩, 'nanjie', 数(0, 2, 1, 0))
  .群('jiang', 人.民, 'chuanwutan', 数(1, 4, 2, 0), [{ when: 'day', do: 'work', zone: 'chuanwutan' }, 逛('chuanwutan')])
  .群('ran', 人.民, 'ranchang', 数(0, 3, 1, 0), [{ when: '*', do: 'work', zone: 'ranchang' }])
  .群('bing', 人.兵, 'baomen', 数(1, 1, 1, 1), [{ when: '*', do: 'patrol', zone: 'baomen' }]).群('bing-2', 人.兵, 'baomen', 数(1, 2, 1, 1), [{ when: '*', do: 'work', zone: 'baomen' }]).群('gengfu', 人.兵, 'bazha', 数(0, 0, 1, 1), [{ when: '*', do: 'patrol', zone: 'bazha' }])
  .群('luotuo', 'camel', 'kongchang', 数(1, 1, 1, 1)).群('gou', 'dog', 'bazha', 数(1, 2, 1, 1)).群('gezi', 'pigeon', 'siqian', 数(2, 3, 2, 0)).群('ou', 'gull', 'matou', 数(2, 2, 1, 0));
城.写();
