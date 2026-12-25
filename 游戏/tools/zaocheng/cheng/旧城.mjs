// 旧图上的改动：里斯本、加的斯从 1550 年前后换成 1700 年的人；已有四城补上新航线的带信人。重复跑结果不变。
// 楼的 id 不改（别的测试按旧 id 找楼），只换名字、人和说明。
import { readFileSync, writeFileSync } from 'node:fs';
import { parsePort, formatPort } from '../../../src/port/format.ts';
import { syncNpcRegistry, syncPropRegistry } from '../../contentFiles.ts';
syncPropRegistry(); syncNpcRegistry();
const 只 = process.argv.slice(2);
const 改 = (id, 做) => { if (只.length && !只.includes(id)) return; const 处 = new URL(`../../../src/content/ports/${id}.json`, import.meta.url), d = JSON.parse(readFileSync(处, 'utf8')); 做(d); writeFileSync(处, formatPort(parsePort(JSON.stringify(d)))); console.log('改好', id); };
/** 带信人：想站的格子被占了，就挪到最近的空格 */
const 信 = (d, 们) => { for (const [id, label, x, z, archetype, palette = 'teal'] of 们) {
  d.npcs = d.npcs.filter((n) => n.id !== id);
  const 圈 = []; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) 圈.push([i, j]);
  圈.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  let 错; const 成 = 圈.some(([i, j]) => { const n = { id, label, x: x + i, z: z + j, facing: 'down', palette, archetype, routine: [{ when: '*', do: 'idle' }] }; try { parsePort(JSON.stringify({ ...d, npcs: [...d.npcs, n] })); d.npcs.push(n); return true; } catch (e) { 错 = e; return false; } });
  if (!成) throw 错;
} };
const 换 = { sailor: 'ib-sailor', merchant: 'ib-gentleman', clerk: 'ib-gentleman', townsman: 'ib-townsman', townswoman: 'ib-woman', stevedore: 'ib-porter', vendor: 'ib-vendor', friar: 'ib-friar', child: 'ib-child' };
const 换人 = (d) => { const f = (a) => Array.isArray(a) ? a.map((q) => 换[q] ?? q) : 换[a] ?? a; for (const n of [...d.npcs, ...(d.population ?? [])]) if (n.archetype) n.archetype = f(n.archetype); };
const 名 = (d, 表) => { for (const [id, n] of Object.entries(表)) { const b = d.buildings.find((q) => q.id === id); if (!b) throw new Error(id); b.name = n; } };

改('lisbon', (d) => {
  换人(d); 名(d, { 'loja-especiarias': '花砖坊', 'armazem-cais-1': '木料货栈', 'armazem-cais-2': '铁货栈', 'casa-da-india': '印度商馆·巴西行', 'confraria-mercadores': '洋货铺' });
  信(d, [['xin-london', '来装酒的伦敦船长', 47, 84, 'en-gentleman'], ['xin-cadiz', '从加的斯来的船主', 53, 85, 'ib-gentleman'], ['xin-salvador', '巴西船队的水手长', 43, 83, 'ib-sailor'], ['xin-bristol', '布里斯托尔来装酒的船长', 63, 84, 'en-sailor'], ['xin-middelburg', '米德尔堡来卖靛蓝的船长', 39, 84, 'nl-sailor'], ['xin-porto', '波尔图来的船主', 31, 84, 'ib-townsman'], ['xin-funchal', '丰沙尔来的酒商', 76, 84, 'ib-gentleman'], ['xin-boston', '波士顿来的鳕鱼船长', 73, 81, 'en-sailor', 'plum'], ['xin-recife', '累西腓来的糖商', 21, 83, 'br-townsman', 'teal']]);
  if (!d.notes.startsWith('【1700】')) d.notes = `【1700】这张图原来画的是 1550 年前后的里斯本（下面的英文说明），现在给 1700 年用：街道、教堂、宫殿广场和城堡都还在（1755 年大地震以前），人换成 1700 年的穿着，几间铺子改了行当。\n\n${d.notes}`;
});
改('cadiz', (d) => {
  换人(d); 名(d, { 'almacen-2': '王家水银仓', 'almacen-1': '木料货栈', lonja: '粮市', tienda: '铁匠铺', aduana: '印度行', consulado: '商人会馆', taberna: '海门客栈' });
  信(d, [['xin-lisbon', '里斯本来的船主', 74, 53, 'ib-gentleman'], ['xin-livorno', '里窝那来的商人', 69, 52, 'it-gentleman'], ['xin-veracruz', '新西班牙船队的水手', 64, 53, 'ib-sailor'], ['xin-havana', '哈瓦那回来的船长', 59, 52, 'ib-townsman'], ['xin-nantes', '南特来的船长', 54, 53, 'nl-sailor'], ['xin-marseille', '马赛来的呢绒商', 49, 52, 'it-gentleman'], ['xin-malaga', '马拉加来的丝商', 44, 53, 'ib-gentleman'], ['xin-genoa', '热那亚来的绸缎商', 39, 52, 'it-gentleman'], ['xin-cartagena', '卡塔赫纳回来的大帆船船长', 66, 50, 'ib-sailor', 'plum']]);
  if (!d.notes.startsWith('【1700】')) d.notes = `【1700】这张图原来画的是 1500 年前后的加的斯（下面的英文说明），现在给 1700 年用：1596 年被烧过又重建，街道位置大致照旧；人换成 1700 年的穿着，几间铺子改了行当。\n\n${d.notes}`;
});
改('fujian', (d) => { 名(d, { mianhang: '打铁铺', chazhan: '木料货栈' }); const 铁 = d.buildings.find((b) => b.id === 'mianhang'); 铁.features = ['chimney']; /* 炉子冒烟；单字幌子没有“铁”字，不挂 */ 信(d, [['xin-batavia', '巴达维亚来的荷兰商人', 32, 45, 'nl-gentleman'], ['xin-nagasaki', '跑长崎的唐船船主', 28, 46, 'min-gentry'], ['xin-manila', '从吕宋回来的船主', 51, 45, 'min-gentry'], ['xin-fuzhou', '福州来的木客', 47, 46, 'min-gentry'], ['xin-taiwanfu', '台湾府来的糖客', 63, 45, 'min-gentry'], ['xin-guangzhou', '广州来的铁锅客', 22, 45, 'min-gentry']]); });
改('coromandel', (d) => { 名(d, { chuan: '修船铁棚', mianhang: '木料货栈' }); 信(d, [['xin-tuo', '苏拉特来的船主', 42, 44, 'mg-merchant'], ['xin-batavia', '巴达维亚来的荷兰商人', 29, 45, 'nl-gentleman'], ['xin-manila', '跑马尼拉的船长', 25, 45, 'ib-gentleman']]); });
/** 伦敦挪楼：北排贴到图边，四栋住家从齐普赛街搬到北排的空当里，上坡的街就不会整条躲在楼后面。位置都写死，重复跑不变 */
const 挪伦敦 = (d) => {
  const 宽 = 84;
  d.width = 宽; d.ground = d.ground.map((r) => r.padEnd(宽, r.at(-1))); d.elevation = d.elevation.map((r) => r.padEnd(宽, r.at(-1)));
  // 北排由西到东：圣保罗、住家、教堂、住家、交易所、公会、住家、伦敦塔，塔外是大火没烧到的两栋老木楼
  const 到 = { paul: [1, 0], w1: [17, 0], bow: [23, 0], w2: [30, 0], exch: [35, 0], guild: [48, 0], n1: [57, 0], tower: [63, 0], old1: [74, 0], old3: [80, 0], coffee: [26, 22], monument: [57, 8] };
  for (const [id, [x, z]] of Object.entries(到)) Object.assign(d.buildings.find((b) => b.id === id), { x, z });
  // 齐普赛的铺子往北加深一格，背后接一排矮后厨：正面不变，铺子背后那条看不见的窄道没了
  for (const id of ['mianhang', 'mipu', 'coffee', 'chahang', 'buhang', 'bank']) Object.assign(d.buildings.find((b) => b.id === id), { z: 21, d: 5 });
  Object.assign(d.buildings.find((b) => b.id === 'old2'), { z: 21, d: 6 });
  d.buildings = d.buildings.filter((b) => !b.id.startsWith('hou-'));
  for (const [id, x, w, variant] of [['hou-1', 13, 5, 2], ['hou-2', 18, 5, 4], ['hou-3', 26, 5, 1], ['hou-4', 40, 5, 6], ['hou-5', 45, 5, 3], ['hou-6', 62, 5, 7]]) d.buildings.push({ id, kind: 'house', x, z: 19, w, d: 2, floors: 1, roof: 'gable', roofTile: 'terracotta', wall: 'brick', door: 'north', litWindows: true, variant });
  // 上坡的地面：楼脚草地，往南铺石子路，三处大门前铺石板
  const 铺 = (c, x, z, w, 深) => { for (let j = z; j < z + 深; j++) d.ground[j] = d.ground[j].slice(0, x) + c.repeat(w) + d.ground[j].slice(x + w); };
  铺('g', 0, 0, 宽, 8); 铺('c', 0, 8, 宽, 13); 铺('f', 1, 11, 16, 5); 铺('f', 24, 9, 4, 2); 铺('f', 35, 7, 21, 5); 铺('f', 65, 9, 5, 3); 铺('f', 56, 7, 5, 6);
  // 坡上的摆设整套重摆
  const 摆 = (type, 们) => 们.map(([x, z]) => ({ type, x, z }));
  d.props = [...d.props.filter((p) => p.id || p.z === undefined || p.z >= 21),
    ...摆('lantern', [[3, 14], [15, 14], [21, 9], [32, 9], [46, 9], [38, 16], [55, 13], [62, 13], [71, 13], [79, 9]]),
    // 树只种在图边、楼缝和楼脚下，影子落在墙上，不挡街
    ...摆('tree', [[0, 0], [0, 12], [16, 0], [22, 0], [29, 0], [34, 0], [46, 0], [47, 0], [56, 0], [61, 0], [62, 0], [72, 0], [73, 0], [78, 0], [17, 4], [21, 4], [33, 4], [57, 4], [77, 5], [83, 5]]),
    ...摆('fountain', [[36, 14]]), ...摆('well', [[74, 13]])];
  // 坡下的几样也照样只写新位置：挡街的树、咖啡馆门口的灯；东头添货堆、水井和摊子
  const 移 = (type, 旧, 新) => { const o = d.props.find((p) => p.type === type && p.x === 旧[0] && p.z === 旧[1]); if (o) [o.x, o.z] = 新; };
  移('lantern', [28, 28], [31, 28]); 移('tree', [8, 29], [0, 22]); 移('tree', [55, 32], [82, 22]); 移('tree', [74, 30], [76, 22]); 移('tree', [50, 42], [83, 40]); 移('tree', [64, 40], [80, 22]);
  d.props = d.props.filter((p) => !(p.x === 52 && p.z === 41) && !(p.x === 54 && p.z === 42) && !(p.x >= 74 && p.z >= 26 && p.z < 51 && p.type !== 'tree'));
  d.props.push(...摆('lantern', [[79, 28], [77, 38], [80, 48]]), ...摆('well', [[78, 33]]), ...摆('handcart', [[75, 36]]), ...摆('jars', [[81, 30]]), ...摆('crate', [[76, 40], [77, 40], [78, 46], [79, 46]]), ...摆('barrel', [[78, 41], [74, 47]]), ...摆('cargo-pile', [[80, 41], [76, 48]]), ...摆('bollard', [[78, 50]]), ...摆('cargo-pile', [[52, 41]]), ...摆('handcart', [[54, 42]]));
  // 两条大船离岸远一点，桅杆就不挡码头了
  const 船 = (id, x, z) => Object.assign(d.props.find((p) => p.id === id), { x, z });
  船('indiaman', 22, 58); 船('collier', 48, 57.6); 船('wherry-4', 36, 61.5); 船('fish-1', 6, 56); 船('wherry-2', 29, 64); 船('junk', 50, 64);
  // 晾衣绳跟着两栋老木楼走
  const 绳 = d.props.find((p) => p.id === 'shai-1'); 绳.span = [{ building: 'old1', side: 'east', t: 0.5, h: 3 }, { building: 'old3', side: 'west', t: 0.5, h: 3 }];
  d.props = d.props.filter((p) => p.id !== 'shai-2');
  const 彩 = d.props.find((p) => p.id === 'qi-1'); 彩.span = [{ building: 'coffee', side: 'east', t: 0.8, h: 5 }, { building: 'chahang', side: 'west', t: 0.8, h: 5 }];
  const 块 = (id, rects) => { d.zones.find((q) => q.id === id).rects = rects; };
  块('paulyard', [{ x: 2, z: 11, w: 19, d: 6 }]); 块('exyard', [{ x: 34, z: 7, w: 22, d: 7 }]); 块('dong', [{ x: 57, z: 28, w: 24, d: 8 }]); 块('matou', [{ x: 12, z: 45, w: 70, d: 5 }]);
};
改('london', (d) => { 挪伦敦(d); 名(d, { mianhang: '铁器铺', mipu: '粮酒铺' }); 信(d, [['xin-amsterdam', '阿姆斯特丹来的商人', 24, 46, 'nl-gentleman'], ['xin-stockholm', '运铁来的瑞典船长', 18, 46, 'nl-sailor'], ['xin-lisbon', '里斯本来的酒商', 49, 46, 'ib-gentleman'], ['xin-bristol', '布里斯托尔来的铜货商', 12, 46, 'en-gentleman'], ['xin-paris', '巴黎来的绸缎商', 57, 46, 'en-gentleman'], ['xin-funchal', '丰沙尔来的酒商', 41, 46, 'ib-gentleman'], ['xin-gothenburg', '哥德堡来的铁器商', 6, 46, 'nl-gentleman'], ['xin-boston', '波士顿来的桅木船长', 63, 48, 'en-sailor', 'plum']]); });
改('aleppo', (d) => { 信(d, [['xin-tuo', '从马斯喀特穿沙漠来的商队头领', 31, 60, 'ar-merchant'], ['xin-venice', '威尼斯商人', 26, 59, 'it-gentleman'], ['xin-constantinople', '君士坦丁堡来的商人', 45, 60, 'ot-merchant'], ['xin-marseille', '马赛来的丝商', 49, 59, 'it-gentleman']]); });
