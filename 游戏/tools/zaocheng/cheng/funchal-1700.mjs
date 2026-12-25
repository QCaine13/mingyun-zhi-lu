// 丰沙尔（1700 年前后）：马德拉岛上的白城，葡萄园从坡顶一直排到屋后。运行：node tools/zaocheng/cheng/funchal-1700.mjs
// 葡萄牙势力的远港，处处比波尔图再小一圈：图 58×50，楼 18 栋（tests/shili.test.ts 会量）。
// 编号带 1700：src/content/ports/funchal.json 是旧游戏留下的 1500 年那张图，旧代码还在用，不动它。
import { 开城, 数 } from '../ku.mjs';

const 宽 = 58, 深 = 50, 岸 = 40, 低 = 4, 中 = 8, 高 = 12;
const 城 = 开城({
  id: 'funchal-1700', 名: '丰沙尔', 样式: 'iberian', 宽, 深, 底: 低, 地: 'g', 边: { south: 'water' },
  说明:
    '1700 年前后的丰沙尔（合成布局，凭一般知识）。图的南 = 真实的南：南边是大西洋。真实的坡几百米高，这里收成三层台地：海边是街和石子滩，中间是教堂和住家，顶上是葡萄园和山顶堡。大船停在外海，靠小船运货；那时候有没有石堤没有查到，图里为了让人上船，画了一条短的。山顶堡真实的位置更高更靠西北；圣洛伦索堡在海边，跟真的差不多。',
});

// ---------------- 地 ----------------
城.铺(0, 岸, 宽, 深 - 岸, '~');
城.铺(0, 34, 宽, 6, 's').抬(0, 35, 宽, 5, 3).抬(0, 38, 宽, 2, 2); // 石子滩
城.铺(27, 34, 3, 12, 'Q').抬(27, 34, 3, 12, 低); // 短石堤
城.铺(1, 21, 56, 13, 'c').铺(20, 29, 17, 5, 'f').铺(24, 30, 9, 3, 'p'); // 海边的街
城.铺(8, 11, 42, 10, 'c').铺(20, 16, 14, 4, 'f').抬(0, 11, 宽, 10, 中); // 中层
城.抬(0, 0, 宽, 11, 高).铺(6, 7, 46, 3, 'e'); // 顶上的葡萄园，一条土路
for (const z of [1, 4]) 城.铺(11, z, 12, 1, 'e').铺(28, z, 17, 1, 'e').铺(51, z, 6, 1, 'e'); // 葡萄垄
const 上 = (x, n, z, 级, 料) => { for (let i = 0; i < n; i++) 城.铺(x + i, z, 1, 1, 料).抬(x + i, z, 1, 1, 级).阶(x + i, z); };
上(13, 3, 11, 中, 'f'); 上(41, 3, 11, 中, 'f'); 上(16, 3, 21, 低, 'f'); 上(38, 3, 21, 低, 'f');
for (let z = 0; z < 21; z++) for (const x of [0, 57]) 城.抬(x, z, 1, 1, Math.max(低, 高 - (z >> 1)));

// ---------------- 楼 ----------------
const 白 = (variant, o = {}) => ({ wall: 'whitewash', floorHeight: 2.2, variant, ...o }), 泥 = (variant, o = {}) => ({ wall: 'plaster', floorHeight: 2.2, variant, ...o });
const 堡 = { wall: 'whitewash', roof: 'flat', roofTile: 'plastered', features: ['crenellated'] };
城.楼('shandingbao', '山顶堡', 'landmark', 3, 0, 7, 5, 1, { ...堡, wall: 'stone', floorHeight: 3, variant: 1 });
城.一排('ding', 0, [[23, 4, 4, 1, 白(3)], [46, 4, 4, 1, 白(8)]]);
城.楼('datang', '大教堂', 'temple', 23, 11, 7, 5, 1, { wall: 'whitewash', floorHeight: 3.4, features: ['belltower'], variant: 2 });
城.一排('zhong', 12, [[8, 4, 4, 1, 白(1)], [17, 4, 4, 1, 泥(6)], [35, 4, 4, 2, 白(9)], [45, 4, 4, 1, 白(12)]]);
城.楼('jiuguan', '大酒桶酒馆', 'tavern', 50, 12, 4, 4, 1, 泥(4, { floorHeight: 2.5 }));
城.楼('liangtang', '粮糖行', 'shop', 3, 23, 5, 4, 1, 白(5, { floorHeight: 2.6 }));
城.楼('chuanju', '船具木料铺', 'warehouse', 10, 23, 5, 4, 1, { wall: 'stone', floorHeight: 2.5, variant: 1 });
城.楼('jiucang', '马德拉酒仓', 'shop', 21, 23, 7, 4, 1, 白(10, { roof: 'hip', floorHeight: 2.8 }));
城.楼('yanghuo', '花砖洋货铺', 'shop', 31, 23, 5, 4, 1, 泥(2, { floorHeight: 2.6 }));
城.楼('yancao', '烟草铺', 'shop', 37, 23, 4, 4, 1, 白(7, { floorHeight: 2.6 }));
城.楼('kezhan', '龙血树客栈', 'inn', 49, 23, 6, 4, 1, 白(14, { roof: 'hip', floorHeight: 2.5 }));
城.楼('shengluolunsuo', '圣洛伦索堡', 'landmark', 6, 30, 8, 5, 1, { ...堡, floorHeight: 3, variant: 3 });
城.楼('baota', '圣洛伦索堡的塔', 'landmark', 14, 31, 3, 3, 3, { ...堡, floorHeight: 1.9, variant: 3 });
城.楼('haiguan', '海关', 'harbor', 42, 30, 6, 4, 1, { wall: 'stone', roof: 'hip', floorHeight: 2.7, variant: 2 });

// ---------------- 船：大船停在外头，小船靠滩 ----------------
城.船('da-1', 14, 46.6, 15, 4.6, 'nau', { label: '往西印度去的英国船' }).船('da-2', 44, 46.8, 13, 4, 'caravel', { label: '里斯本来的船' });
[[24.6, 41.6], [32.4, 41.6], [35.4, 42]].forEach(([x, z], i) => 城.船(`ting-${i + 1}`, x, z, 5, 1.6, 'skiff', { heading: 'z' }));
城.船('yu-1', 54, 42.6, 6, 2, 'fishing').船('yu-2', 4.4, 42, 6, 2, 'fishing').船('yu-3', 31, 48.6, 6, 2, 'fishing', { sails: 'set' });

// ---------------- 摆设 ----------------
// 葡萄园：一垄土一垄草，绿叶子排成行，路边放着采摘的篓子
城.摆多('tree', [[13, 1], [16, 1], [19, 1], [29, 1], [32, 1], [35, 1], [38, 1], [41, 1], [52, 1], [55, 1], [12, 4], [15, 4], [18, 4], [30, 4], [33, 4], [36, 4], [39, 4], [42, 4], [53, 4]], { variant: 0 });
城.摆多('tree', [[2, 8], [55, 8], [5, 13], [54, 18], [2, 17], [32, 13]], { variant: 0 }).摆多('tree', [[41, 16], [15, 17], [50, 30], [37, 27]], { variant: 5 }).摆多('tree', [[1, 26], [56, 26]], { variant: 2 });
城.摊们([[22, 18, 'red'], [31, 18, 'green']], 'zhong').摊们([[21, 30, 'blue'], [31, 32, 'red'], [35, 32, 'green']], 'hai');
城.摆('fountain', 28, 31).摆('well', 43, 18).摆('cannon', 8, 36).摆('cannon', 11, 36).摆('treadwheel-crane', 24, 35);
城.摆多('lantern', [[12, 8], [44, 8], [12, 17], [21, 20], [34, 19], [48, 17], [9, 28], [19, 28], [29, 28], [42, 28], [48, 28], [20, 33], [37, 33], [27, 37], [29, 43], [4, 33], [54, 32]]);
城.摆多('bollard', [[27, 40], [29, 40], [27, 44], [29, 36]]);
城.摆多('barrel', [[20, 24], [20, 25], [28, 24], [28, 25], [22, 34], [23, 34], [22, 35], [31, 35], [32, 35], [32, 34], [31, 36], [39, 35], [46, 35], [54, 16]]); // 等着上船的酒桶
城.摆多('cargo-pile', [[40, 34], [41, 35], [38, 36], [48, 32], [15, 25], [9, 25]]).摆多('crate', [[33, 36], [47, 35], [16, 28]], { stack: 2 }).摆多('crate', [[42, 24], [48, 25], [2, 28], [40, 31], [24, 37]]);
城.摆多('jars', [[30, 25], [42, 25], [8, 24], [44, 14], [22, 14]]).摆多('spice-baskets', [[24, 8], [36, 8], [16, 8], [36, 30], [47, 9]]);
城.摆多('handcart', [[30, 27], [45, 28], [20, 9]]).摆多('fish-rack', [[51, 36], [54, 36]]).摆('net-rack', 47, 37).摆('beached-canoe', 20, 37).摆('beached-canoe', 36, 37 + 1).摆('rope-anchor', 34, 38);
城.拉('qi-1', 'bunting', [21, 29], [30, 29], 3.2).拉('yi-1', 'laundry-line', [9, 18], [14, 18], 2.3).拉('yi-2', 'laundry-line', [45, 18], [50, 18], 2.3);
const 挂 = (id, type, building, t, h) => 城.props.push({ id, type, attach: { building, side: 'south', t, h } });
挂('huo-1', 'wall-torch', 'jiucang', 0.1, 2); 挂('q-1', 'wall-flag', 'haiguan', 0.14, 2.2);

// ---------------- 人 ----------------
城.泊(28, 45).生(28.5, 35.5);
城.信('xin-lisbon', '里斯本来的船主', 24, 33, 'ib-gentleman', { palette: 'olive' }).信('xin-london', '伦敦来的酒商', 32, 33, 'en-gentleman', { palette: 'plum' }).信('xin-salvador', '往巴西去的水手长', 38, 33, 'ib-sailor', { palette: 'teal' });
城.信('xin-new-york', '纽约来的面粉商', 18, 35, 'nl-gentleman', { palette: 'teal' });
城.块('hai', '海边街', ['plaza', 'market'], [[19, 29, 19, 4]]).块('pujie', '铺子街', ['street', 'market'], [[2, 28, 54, 1]]).块('tan', '石子滩', ['quay', 'work'], [[18, 35, 8, 3], [31, 35, 20, 3]])
  .块('datangqian', '大教堂前', ['plaza', 'religious'], [[20, 17, 14, 3]]).块('poshang', '坡上', ['street', 'residential'], [[9, 17, 10, 3], [36, 17, 14, 3]]).块('putao', '葡萄园', ['garden', 'work'], [[12, 6, 36, 4]]);
城.点('jian-1', 'work', '剪葡萄藤', 18, 6).点('jian-2', 'work', '背葡萄篓', 38, 6).点('gun', 'work', '滚酒桶', 23, 38).点('gun-2', 'work', '数酒桶', 33, 37).点('shui', 'fetch-water', '打水', 44, 18).点('dao', 'pray', '进教堂前祷告', 26, 18).点('shou', 'guard', '堡前站岗', 10, 36);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 干 = (zone) => [{ when: '*', do: 'work', zone }];
城.群('gong', 'ib-porter', 'tan', 数(1, 4, 1, 0), [{ when: 'day', do: 'carry', from: 'zone:tan', to: 'door:jiucang', item: 'barrel' }, 逛('tan')]).群('nong', 'ib-townsman', 'putao', 数(1, 3, 0, 0), [{ when: 'day', do: 'work', zone: 'putao' }, 逛('putao')])
  .群('shui', 'ib-sailor', 'tan', 数(1, 3, 2, 1)).群('shui-2', 'en-sailor', 'hai', 数(0, 2, 2, 0)).群('fan', 'ib-vendor', 'hai', 数(1, 3, 1, 0), 干('hai')).群('fan-2', 'ib-vendor', 'datangqian', 数(0, 1, 1, 0), 干('datangqian'))
  .群('shen', 'en-gentleman', 'hai', 数(0, 1, 1, 0)).群('shen-2', 'ib-gentleman', 'pujie', 数(0, 1, 1, 0)).群('fu', 'ib-woman', 'hai', 数(1, 2, 1, 0)).群('fu-2', 'ib-woman', 'poshang', 数(1, 2, 1, 0)).群('min', 'ib-townsman', 'pujie', 数(1, 2, 2, 0)).群('min-2', 'ib-townsman', 'poshang', 数(0, 1, 1, 0))
  .群('xiu', 'ib-friar', 'datangqian', 数(1, 1, 1, 0)).群('hai-1', 'ib-child', 'poshang', 数(0, 2, 1, 0)).群('geng', 'watchman', 'hai', 数(0, 0, 1, 1), [{ when: '*', do: 'patrol', zone: 'hai' }]).群('gou', 'dog', 'pujie', 数(1, 1, 1, 1)).群('ou', 'gull', 'tan', 数(1, 1, 1, 0));
城.写();
