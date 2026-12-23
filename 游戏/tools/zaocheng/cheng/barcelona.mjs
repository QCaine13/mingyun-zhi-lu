// 巴塞罗那（1700 年前后）：石头的哥特老城，山里打的枪从这儿下海。运行：node tools/zaocheng/cheng/barcelona.mjs
// 西班牙势力的远港，照用户定的规矩处处比马拉加再小一圈（真实的巴塞罗那比马拉加大）：图 60×52，楼 22 栋。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 60, 深 = 52, 岸 = 40, 低 = 4;
const 城 = 开城({
  id: 'barcelona', 名: '巴塞罗那', 样式: 'iberian', 宽, 深, 底: 低, 地: 'c', 边: { south: 'water' },
  说明:
    '1700 年前后的巴塞罗那（合成布局，凭一般知识）。真实的海在东南，图里转到正南。海边圣母堂有两座塔；旁边是市舶堂，商人在里头议价；西头是王家船坞，一排石拱大棚；朝海原来有一整道海墙，会挡住街面，只留下水门西边的一座墩台。老城原来的街窄得多，这里放宽了。城堡、小巴塞罗那区、大教堂的尖塔都比 1700 年晚，没有画。',
});

// ---------------- 地 ----------------
城.铺(0, 岸, 宽, 深 - 岸, '~');
城.铺(0, 34, 宽, 6, 's').抬(0, 37, 宽, 3, 3).铺(22, 34, 16, 6, 'Q').抬(22, 34, 16, 6, 低); // 沙滩，当中一段码头
城.铺(28, 岸, 3, 7, 'Q'); // 短石堤
城.铺(20, 13, 22, 9, 'f').铺(24, 13, 9, 4, 'p').铺(20, 29, 20, 5, 'f'); // 圣母堂前、水门里的空地
城.铺(0, 0, 1, 34, 'g').铺(59, 0, 1, 34, 'g').铺(0, 0, 宽, 1, 'g').铺(1, 1, 5, 6, 'g').铺(54, 1, 5, 6, 'g');

// ---------------- 楼 ----------------
const 石 = (variant, o = {}) => ({ wall: 'stone', floorHeight: 2.2, variant, ...o }), 泥 = (variant, o = {}) => ({ wall: 'plaster', floorHeight: 2.2, variant, ...o });
const 塔 = { wall: 'stone', roof: 'flat', features: ['crenellated'] };
城.楼('shengmu', '海边圣母堂', 'temple', 24, 1, 9, 9, 1, { wall: 'stone', floorHeight: 5, variant: 1 });
城.楼('ta-xi', '圣母堂西塔', 'landmark', 21, 6, 3, 3, 4, { ...塔, floorHeight: 2.3, variant: 1 });
城.楼('ta-dong', '圣母堂东塔', 'landmark', 33, 6, 3, 3, 4, { ...塔, floorHeight: 2.3, variant: 1 });
城.楼('shibo', '市舶堂', 'palace', 42, 9, 8, 5, 2, { wall: 'stone', roof: 'flat', roofTile: 'plastered', floorHeight: 2.6, features: ['crenellated'], variant: 1 });
城.一排('bei', 1, [[7, 4, 4, 2, 石(3)], [12, 4, 4, 2, 泥(1)], [38, 4, 4, 2, 泥(8)], [47, 4, 4, 1, 石(6)]]);
城.一排('zhong', 11, [[2, 4, 4, 1, 泥(5)], [8, 4, 4, 2, 石(9)], [14, 4, 4, 1, 泥(12)], [53, 4, 4, 1, 石(2)]]);
城.楼('buhang', '呢布行', 'shop', 14, 21, 5, 4, 1, 泥(9, { floorHeight: 2.6 }));
城.楼('qiangpu', '里波尔枪铺', 'guild', 22, 24, 6, 4, 1, 石(1, { roof: 'hip', floorHeight: 2.8, features: ['chimney'] }));
城.楼('yaoyan', '药材烟铺', 'shop', 32, 24, 5, 4, 1, 泥(4, { floorHeight: 2.6 }));
城.楼('kezhan', '龙客栈', 'inn', 45, 22, 6, 4, 1, 泥(2, { roof: 'hip', floorHeight: 2.5 }));
城.楼('jiuguan', '酒囊酒馆', 'tavern', 54, 22, 4, 4, 1, 石(5, { floorHeight: 2.5 }));
城.楼('chuanwu-1', '王家船坞', 'market', 1, 26, 7, 6, 1, { wall: 'stone', floorHeight: 3.4, variant: 1 });
城.楼('chuanwu-2', '王家船坞东棚', 'shipyard', 9, 26, 5, 6, 1, { wall: 'stone', floorHeight: 3, variant: 1 });
城.楼('jiuliang', '酒粮行', 'shop', 41, 30, 5, 4, 1, 泥(7, { floorHeight: 2.6 }));
城.楼('tiemu', '铁木行', 'warehouse', 49, 30, 5, 4, 1, { wall: 'stone', floorHeight: 2.6, variant: 2 });
城.楼('dun-xi', '水门西墩', 'landmark', 17, 30, 3, 4, 2, { ...塔, floorHeight: 2.2, variant: 2 });

// ---------------- 船 ----------------
城.船('da-1', 17, 46.5, 16, 4.6, 'fluyt', { label: '来装酒的荷兰船' }).船('ta-1', 40, 46, 11, 3.2, 'tartana', { label: '往马赛去的塔坦船' }).船('ta-2', 53, 48, 10, 3, 'tartana', { sails: 'set' }).船('jiang', 6.5, 42.6, 11, 2.6, 'galley', { label: '船坞里的小桨船' });
[[26.6, 42.6], [32.4, 42.8]].forEach(([x, z], i) => 城.船(`ting-${i + 1}`, x, z, 5, 1.6, 'skiff', { heading: 'z' }));
城.船('yu-1', 48, 41.8, 6, 2, 'fishing').船('yu-2', 55.4, 41.8, 6, 2, 'fishing');

// ---------------- 摆设 ----------------
城.摊们([[21, 14, 'red'], [36, 14, 'blue'], [38, 17, 'green'], [22, 18, 'blue']], 'guang').摊们([[33, 31, 'red'], [29, 31, 'green']], 'men');
城.摆('fountain', 30, 18).摆('well', 11, 17).摆('treadwheel-crane', 25, 36).摆('cannon', 21, 37).摆('cannon', 39, 36);
城.摆多('tree', [[2, 3], [5, 5], [55, 3], [57, 5], [2, 18], [57, 18], [16, 7], [45, 6]], { variant: 4 }).摆多('tree', [[19, 12], [39, 11], [51, 16], [20, 20], [43, 27]], { variant: 0 }).摆多('tree', [[6, 9], [52, 7]], { variant: 3 });
城.摆多('lantern', [[10, 6], [18, 9], [38, 8], [51, 14], [7, 16], [19, 16], [34, 20], [23, 21], [41, 18], [29, 29], [21, 29], [39, 28], [50, 27], [58, 28], [15, 28], [36, 34], [23, 34], [28, 44], [30, 42], [46, 35]]);
城.摆多('bollard', [[22, 39], [26, 39], [33, 39], [37, 39], [28, 40], [30, 45]]);
城.摆多('barrel', [[40, 31], [40, 32], [47, 31], [47, 32], [32, 36], [33, 36], [33, 37], [52, 24], [53, 24], [24, 38]]);
城.摆多('cargo-pile', [[35, 37], [36, 38], [48, 33], [55, 32], [20, 24], [30, 27], [24, 34]]).摆多('crate', [[29, 26], [35, 36], [55, 31]], { stack: 2 }).摆多('crate', [[21, 26], [38, 26], [27, 37], [44, 24], [31, 26]]);
城.摆多('jars', [[38, 24], [13, 13], [51, 10], [46, 33]]).摆多('spice-baskets', [[23, 16], [36, 18], [35, 31], [27, 31]]).摆多('handcart', [[12, 20], [38, 30], [49, 18], [17, 18]]);
城.摆多('fish-rack', [[48, 39], [46, 38]]).摆多('net-rack', [[50, 37], [54, 38], [16, 37]]).摆('beached-canoe', 11, 37).摆('beached-canoe', 5, 37).摆('rope-anchor', 34, 39);
城.拉('qi-1', 'bunting', [24, 13], [33, 13], 3.4).拉('qi-2', 'bunting', [27, 30], [36, 30], 3).拉('yi-1', 'laundry-line', [2, 16], [6, 16], 2.3).拉('yi-2', 'laundry-line', [53, 17], [57, 17], 2.3);
const 挂 = (id, type, building, t, h) => 城.props.push({ id, type, attach: { building, side: 'south', t, h } });
挂('huo-1', 'wall-torch', 'qiangpu', 0.12, 2); 挂('q-1', 'wall-flag', 'shibo', 0.1, 3.3);

// ---------------- 人 ----------------
城.泊(29, 45).生(29.5, 36.5);
城.信('xin-malaga', '马拉加来的酒商', 26, 33, 'ib-gentleman', { palette: 'olive' }).信('xin-marseille', '马赛来的船长', 32, 34, 'en-gentleman', { palette: 'plum' });
城.块('matou', '水门码头', ['quay', 'work'], [[22, 35, 16, 4]]).块('shuimen', '水门里', ['plaza', 'market'], [[21, 29, 19, 4]]).块('guangchang', '圣母堂前', ['plaza', 'religious', 'market'], [[20, 13, 21, 8]]).块('xijie', '西街', ['street', 'residential'], [[2, 16, 17, 3]]).块('dongjie', '东街', ['street', 'residential'], [[42, 16, 15, 4]])
  .块('jiujie', '客栈街', ['street', 'market'], [[39, 27, 17, 2]]).块('wu', '船坞前', ['shipyard', 'work'], [[2, 33, 14, 4]]).块('tan', '沙滩', ['work', 'quay'], [[41, 35, 15, 4]]);
城.点('mo', 'work', '磨枪管', 23, 29).点('zao', 'work', '捻船缝', 6, 34).点('diao', 'work', '踩吊车', 27, 38).点('bu', 'work', '补渔网', 48, 36).点('shui', 'fetch-water', '打水', 12, 17).点('dao', 'pray', '进教堂前祷告', 28, 11).点('shou', 'guard', '水门站岗', 21, 34);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 聊 = (zone) => [{ when: 'day', do: 'talk', zone, pause: [8, 16] }, 逛(zone)], 干 = (zone) => [{ when: '*', do: 'work', zone }];
城.群('gong', 'ib-porter', 'matou', 数(1, 4, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:matou', to: 'door:qiangpu', item: 'crate' }, 逛('matou')]).群('jiang', 'ib-townsman', 'wu', 数(1, 3, 1, 0), [{ when: 'day', do: 'work', zone: 'wu' }, 逛('wu')]).群('yu', 'ib-porter', 'tan', 数(2, 2, 1, 0), 干('tan'))
  .群('shui', 'ib-sailor', 'matou', 数(1, 3, 2, 1)).群('fan-1', 'ib-vendor', 'guangchang', 数(1, 3, 1, 0), 干('guangchang')).群('fan-2', 'ib-vendor', 'shuimen', 数(0, 2, 1, 0), 干('shuimen'))
  .群('shen', 'ib-gentleman', 'guangchang', 数(0, 2, 1, 0), 聊('guangchang')).群('shen-2', 'ib-gentleman', 'dongjie', 数(0, 1, 1, 0)).群('xiu', 'ib-friar', 'guangchang', 数(1, 1, 1, 0))
  .群('fu-1', 'ib-woman', 'guangchang', 数(1, 2, 1, 0)).群('fu-2', 'ib-woman', 'xijie', 数(1, 2, 1, 0)).群('min-1', 'ib-townsman', 'dongjie', 数(1, 2, 1, 0)).群('min-2', 'ib-townsman', 'jiujie', 数(0, 2, 2, 1))
  .群('hai-1', 'ib-child', 'xijie', 数(0, 2, 1, 0)).群('geng', 'watchman', 'shuimen', 数(0, 0, 1, 1), [{ when: '*', do: 'patrol', zone: 'shuimen' }]).群('gou', 'dog', 'xijie', 数(1, 1, 1, 1)).群('ge', 'pigeon', 'guangchang', 数(1, 1, 1, 0)).群('ou', 'gull', 'tan', 数(1, 1, 1, 0));
城.写();
