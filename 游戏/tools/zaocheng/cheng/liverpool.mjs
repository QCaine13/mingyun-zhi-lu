// 利物浦（1700 年前后）：默西河边七条街的小港，没有船坞，货用小船驳上岸。运行：node tools/zaocheng/cheng/liverpool.mjs
import { 开城, 数 } from '../ku.mjs';

// ---- 人物原型都在这里换 ----
const 人 = {
  商: 'en-gentleman', 夫: 'en-porter', 水手: 'en-sailor', 民: 'en-townsman', 贩: 'en-vendor', 妇: 'en-woman', 孩: 'en-child',
  外水手: 'nl-sailor', 更夫: 'watchman',
};

const 宽 = 56, 深 = 50;
const 城 = 开城({
  id: 'liverpool', 名: '利物浦', 样式: 'english', 宽, 深, 底: 4, 地: 'g', 边: { south: 'water' },
  说明:
    '1700 年前后的利物浦，五六千人的小港（合成布局，凭一般知识）。图的南 = 真实的西，也就是默西河；图的东 = 真实的南。水街从短栈桥一直通到坡上的镇公所，就这一条正街。镇公所架在石柱上，底下和门前是市集。西头水边是圣尼古拉水手教堂，塔是平顶的矮方塔，那时还没有尖顶。东北高处是没人守的老石头城堡。东边的潮水沟（“池子”）从河口进来，拐进城堡脚下就到头，两边是退潮露出的泥滩。没有船坞，大船停在河里，货用小船驳上岸。为了好玩挪过、缩过的：河面缩窄了；潮水沟真的更长更宽，水边另一座石头塔楼没有画；盐仓真的分散在城外，这里放在正街旁边；坡上的风车没有画，因为还没有风车这样东西。',
});

// ---------------- 地 ----------------
// 先画水，再按“离水几格”“在坡上哪一排”算每格多高：一格只差一级，到处都走得上去，不用台阶。
const 岸线 = (x) => (x >= 21 && x < 35 ? 38 : 36 + [1, 1, 2, 2, 3, 2, 2, 1, 1, 0, 0, 1, 1, 2, 2, 1, 1, 1, 2, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 1, 1, 0, 0, 1, 1, 2, 2, 2, 2, 2, 2, 2, 1, 1, 2, 2, 3, 3, 2][x]);
for (let x = 0; x < 宽; x++) 城.铺(x, 岸线(x), 1, 深 - 岸线(x), '~');
// 潮水沟：每一排从哪一格到哪一格是水。河口宽，往里收窄，向东拐到城堡脚下
const 沟 = { 37: [43, 48], 36: [43, 48], 35: [43, 48], 34: [44, 48], 33: [44, 48], 32: [44, 47], 31: [44, 47], 30: [44, 47], 29: [44, 47], 28: [44, 47], 27: [44, 47], 26: [45, 48], 25: [45, 48], 24: [45, 49], 23: [46, 50], 22: [47, 51], 21: [48, 51], 20: [50, 51] };
for (const [z, [a, b]] of Object.entries(沟)) 城.铺(a, +z, b - a + 1, 1, '~');
const 是水 = (x, z) => 城.地面[z]?.[x] === '~';
const 离水 = Array.from({ length: 深 }, () => Array(宽).fill(99)), 队 = [];
for (let z = 0; z < 深; z++) for (let x = 0; x < 宽; x++) if (是水(x, z)) { 离水[z][x] = 0; 队.push([x, z]); }
for (let i = 0; i < 队.length; i++) { const [x, z] = 队[i]; for (const [a, b] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) if (离水[b]?.[a] > 离水[z][x] + 1) { 离水[b][a] = 离水[z][x] + 1; 队.push([a, b]); } }
/** 坡：第 z 排是几级。河边 4，中间一排房子 8，镇公所 10 */
const 坡 = (z) => (z >= 22 ? 4 : z >= 18 ? 26 - z : z >= 11 ? 8 : z >= 9 ? 19 - z : 10);
const 堡高 = (x, z) => 13 - (Math.max(0, 42 - x) + Math.max(0, z - 8)); // 城堡下面的小丘
for (let z = 0; z < 深; z++) for (let x = 0; x < 宽; x++) {
  const d = 离水[z][x]; if (!d) continue;
  const 级 = Math.min(d, Math.max(坡(z), 堡高(x, z)));
  城.抬(x, z, 1, 1, 级);
  if (d <= 2 || (d === 3 && x > 38)) 城.铺(x, z, 1, 1, (x * 7 + z * 3) % 5 < 2 && z > 33 ? 's' : 'e').抬(x, z, 1, 1, 级); // 泥滩
}
/** 只换地面，不动高低和水 */
const 面 = (x, z, w, d, 料) => { for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) if (!是水(i, j) && 离水[j][i] > (i > 38 ? 3 : 2)) 城.地面[j][i] = 料; };
面(14, 28, 27, 9, 'e'); // 河滩上的卸货地
面(13, 17, 30, 6, 'e'); // 中街
面(14, 5, 26, 7, 'c'); // 镇公所前的市集
面(25, 11, 5, 23, 'c'); // 水街
面(11, 8, 3, 15, 'e'); 面(12, 22, 2, 11, 'e'); // 去教堂和菜园的土路
for (const [x, z] of [[43, 17], [43, 16], [44, 16], [44, 15], [44, 14], [45, 14], [45, 13], [45, 12], [46, 12], [46, 11], [46, 10], [47, 10], [47, 9], [47, 8], [47, 7], [47, 6], [47, 5], [47, 4]]) 面(x, z, 1, 1, 'e'); // 踩出来的小路，上城堡
城.铺(22, 33, 12, 5, 'Q').抬(22, 33, 12, 5, 4); // 短短一段石岸
城.铺(26, 38, 3, 5, 'Q').抬(26, 38, 3, 5, 4); // 唯一的栈桥
城.铺(42, 29, 8, 3, 'e'); for (let x = 42; x < 50; x++) 城.抬(x, 29, 1, 3, 4); // 跨潮水沟的土堤桥
// 坡上的菜园：一垄土一垄草
const 垄 = (x, w, 们) => { for (const z of 们) for (let i = x; i < x + w; i++) 城.地面[z][i] = 'e'; };
垄(1, 5, [1, 3, 5, 7]); 垄(7, 5, [2, 4, 6]); 垄(1, 3, [11, 13, 15, 17]); 垄(5, 5, [17, 19]);

// ---------------- 楼 ----------------
// english 的 variant 除以 4 的余数：木架房的灰泥 0 奶白 1 灰黄 2 白 3 土黄；商店的幌子 0 茶 1 布 2 粮 3 棉
const 木 = (variant, o = {}) => ({ wall: 'timber', floorHeight: 2.2, variant, ...o }), 白 = (variant, o = {}) => ({ wall: 'whitewash', floorHeight: 2.3, variant, ...o });
城.楼('zhengong', '镇公所', 'guild', 23, 0, 9, 5, 2, { wall: 'stone', roof: 'hip', roofTile: 'slate', floorHeight: 2.7, features: ['arcade', 'belltower'], variant: 1 });
城.楼('chengbao', '老城堡', 'landmark', 46, 0, 4, 4, 4, { wall: 'stone', roof: 'flat', roofTile: 'slate', floorHeight: 2.05, features: ['crenellated'], litWindows: false, variant: 1 });
城.楼('jiaotang', '圣尼古拉水手教堂', 'temple', 5, 23, 6, 7, 1, { wall: 'stone', roofTile: 'slate', floorHeight: 3.1, variant: 0 });
城.楼('jiaotang-ta', null, 'landmark', 2, 27, 3, 3, 4, { wall: 'stone', roof: 'flat', roofTile: 'slate', floorHeight: 1.8, features: ['crenellated'], variant: 1 });
// 坡上
城.楼('min-1', null, 'house', 15, 0, 5, 4, 1, 白(0, { floorHeight: 2.5 }));
城.楼('min-3', null, 'house', 5, 11, 4, 4, 1, 木(0, { floorHeight: 2.4 }));
// 中街
城.楼('min-2', null, 'house', 14, 12, 4, 4, 2, 木(3, { floorHeight: 2.1 }));
城.楼('zahuo', '杂货铺', 'shop', 19, 12, 5, 4, 1, 白(4, { floorHeight: 2.7, features: ['chimney'] }));
城.楼('yancao', '烟草行', 'shop', 31, 11, 5, 4, 2, { wall: 'brick', floorHeight: 2.2, variant: 0 });
城.楼('tiejiang', '铁匠铺', 'shop', 37, 13, 5, 4, 1, 木(3, { floorHeight: 2.7, features: ['chimney'] }));
// 河边
城.楼('yancang', null, 'warehouse', 14, 24, 5, 4, 1, 木(2, { floorHeight: 2.9 }));
城.楼('yanliang', '盐粮行', 'warehouse', 19, 23, 5, 4, 1, 白(1, { floorHeight: 2.9 }));
城.楼('kezhan', '金狮客栈', 'inn', 31, 24, 5, 4, 2, 木(0, { floorHeight: 2.1 }));
城.楼('huozhan', '木料货栈', 'warehouse', 37, 23, 4, 4, 1, { wall: 'timber', floorHeight: 2.8, variant: 5 });
城.楼('jiuguan', '缆绳酒馆', 'tavern', 51, 27, 5, 4, 1, 白(7, { floorHeight: 2.6 }));

// ---------------- 船：大船都停在河心，小船来回驳货 ----------------
城.船('dachuan', 12.5, 47, 16, 5, 'nau', { label: '卸烟草的商船' }).船('yanchuan', 43, 46.4, 14, 4.3, 'fluyt', { label: '来装盐的荷兰船' })
  .船('bo-1', 23.6, 40, 5, 1.6, 'skiff', { label: '驳货的小船' }).船('bo-2', 31.6, 40.6, 5, 1.6, 'skiff', { label: '驳货的小船' })
  .船('bo-3', 30.5, 46.8, 5, 1.6, 'skiff', { label: '往大船去的小船' })
  .船('meichuan', 52.5, 41.2, 7, 2.2, 'fishing', { label: '沿岸运煤的小帆船', sails: 'set' }).船('yu-1', 3.6, 40.6, 5, 1.6, 'skiff', { label: '渔船' })
  .船('gou-1', 46, 34.6, 5, 1.6, 'skiff', { heading: 'z', label: '停在潮水沟里的小船' }).船('gou-2', 46.6, 26, 4, 1.4, 'skiff', { heading: 'z', label: '等潮水的小船' });

// ---------------- 摆设 ----------------
城.摊们([[20, 7, 'green'], [24, 8, 'red'], [30, 7, 'blue'], [38, 7, 'red']], 'shi');
城.摆多('wall', [[42, 0], [42, 1], [42, 2], [42, 5], [43, 8], [50, 0], [51, 0], [53, 0], [53, 3], [53, 4], [42, 8], [53, 8]]); // 塌了好几处的城堡围墙
// 树多了挡人：只种在北边、楼背后和图边
城.摆多('tree', [[43, 0], [44, 1], [45, 3], [52, 0], [50, 3], [54, 1], [55, 3], [40, 0], [38, 1], [36, 0], [12, 0], [0, 1], [0, 12], [6, 21], [9, 20], [1, 24], [52, 26], [54, 25], [55, 14]], { variant: 0 });
城.摆多('tree', [[3, 21], [34, 1], [21, 1]], { variant: 1 });
城.摆多('well', [[22, 19]]).摆('well', 12, 9);
城.摆多('lantern', [[18, 9], [22, 9], [38, 9], [15, 19], [24, 21], [30, 19], [41, 20], [12, 27], [18, 30], [30, 30], [41, 31], [25, 36], [33, 36], [55, 32], [2, 32]]);
城.摆多('bollard', [[22, 37], [30, 37], [26, 42], [28, 40]]);
城.摆多('cargo-pile', [[14, 30], [15, 30], [16, 32], [22, 31], [32, 34], [38, 30]]);
城.摆多('crate', [[21, 32], [37, 31], [17, 18], [42, 24]], { stack: 2 }).摆多('crate', [[39, 31], [36, 34]]);
城.摆多('barrel', [[23, 34], [42, 14], [35, 18], [50, 32], [31, 31], [36, 14]]);
城.摆多('jars', [[24, 18]]).摆多('spice-baskets', [[10, 5], [4, 16], [33, 6], [19, 8]]);
城.摆('handcart', 20, 34, { rot: 90 }).摆('handcart', 10, 15).摆('rope-anchor', 24, 34).摆('rope-anchor', 52, 34).摆('net-rack', 9, 33).摆('fish-rack', 52, 24).摆('beached-canoe', 14, 35, { id: 'tan-chuan-1', label: '拖上泥滩的小船' }).摆('beached-canoe', 39, 34, { id: 'tan-chuan-2', label: '拖上泥滩的小船' });
城.拉('yi-1', 'laundry-line', [2, 9], [7, 9], 2.4);

// ---------------- 人 ----------------
城.泊(27, 42).生(27.5, 35.5);
城.信('xin-bristol', '布里斯托尔来的铜货商', 23, 35, 人.商, { palette: 'plum' }).信('xin-danzig', '但泽来买盐的船长', 31, 35, 人.外水手, { palette: 'ochre' });
城.块('matou', '河边卸货地', ['quay', 'work'], [[17, 31, 20, 5]])
  .块('zhanqiao', '栈桥头', ['quay'], [[25, 33, 6, 4]])
  .块('shiji', '镇公所前的市集', ['plaza', 'market'], [[18, 6, 20, 5]])
  .块('zhongjie', '中街', ['street', 'residential'], [[14, 18, 28, 4]])
  .块('jiaotangqian', '教堂前', ['religious', 'garden'], [[3, 31, 9, 2]])
  .块('caiyuan', '坡上的菜园', ['garden', 'work'], [[1, 3, 9, 8]])
  .块('goubian', '潮水沟边', ['work', 'residential'], [[49, 32, 6, 3]]);
城.点('yuan-1', 'work', '锄菜地', 3, 4).点('yuan-2', 'work', '摘豆子', 8, 5).点('yan-1', 'work', '量盐', 17, 31).点('shui-1', 'fetch-water', '打水', 22, 20).点('gou-xiu', 'work', '补渔网', 51, 33);
const 逛 = (zone) => ({ when: '*', do: 'wander', zone }), 干 = (zone) => [{ when: 'day', do: 'work', zone }, 逛(zone)], 搬 = (from, to, item) => [{ when: 'day', do: 'carry', from, to, item }, 逛('matou')];
城.群('kang', 人.夫, 'matou', 数(1, 3, 1, 0), 搬('prop:bo-1', 'door:yanliang', 'sack')).群('kang-2', 人.夫, 'matou', 数(1, 2, 1, 0), 搬('door:yancang', 'prop:bo-2', 'sack'))
  .群('yangong', 人.夫, 'matou', 数(0, 1, 0, 0), 干('matou')).群('shuishou', 人.水手, 'matou', 数(1, 2, 2, 1))
  .群('fan', 人.贩, 'shiji', 数(1, 3, 1, 0), [{ when: '*', do: 'work', zone: 'shiji' }]).群('fu', 人.妇, 'shiji', 数(0, 2, 1, 0)).群('shang', 人.商, 'shiji', 数(0, 1, 1, 0))
  .群('min', 人.民, 'zhongjie', 数(1, 2, 2, 0)).群('fu-2', 人.妇, 'zhongjie', 数(0, 1, 1, 0)).群('hai', 人.孩, 'zhongjie', 数(0, 1, 1, 0))
  .群('yuan', 人.民, 'caiyuan', 数(1, 2, 0, 0), 干('caiyuan')).群('dao', 人.妇, 'jiaotangqian', 数(0, 1, 1, 0)).群('yu', 人.水手, 'goubian', 数(0, 1, 1, 0), 干('goubian'))
  .群('gengfu', 人.更夫, 'zhongjie', 数(0, 0, 1, 1)).群('gou', 'dog', 'matou', 数(1, 1, 1, 1)).群('ou', 'gull', 'matou', 数(1, 1, 0, 0));

// 楼脚下要一样高；顺手把几个数打出来，好照着“远港”那一栏对
for (const b of 城.buildings) { const 级 = new Set(); for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) 级.add(城.地面[z][x] === '~' ? '水' : 城.高度[z][x]); if (级.size > 1) console.log(`${b.id} 脚下不平：${[...级]}`); }
城.写();
const 几 = (t) => 城.props.filter((p) => p.type === t).length, 人数 = (时) => 城.population.reduce((a, g) => a + g.count[时], 0);
console.log(`楼 ${城.buildings.length}（12–15），人 黎明${人数('dawn')} 白天${人数('day')}（18–26） 黄昏${人数('dusk')} 夜里${人数('night')}，灯笼 ${几('lantern')}（10–15），摆设 ${城.props.length}，除掉灯和船 ${城.props.length - 几('lantern') - 几('boat')}（70–100）`);
