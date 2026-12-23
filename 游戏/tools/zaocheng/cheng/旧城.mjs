// 旧图上的改动：里斯本、加的斯从 1550 年前后换成 1700 年的人；已有四城补上新航线的带信人。重复跑结果不变。
// 楼的 id 不改（别的测试按旧 id 找楼），只换名字、人和说明。
import { readFileSync, writeFileSync } from 'node:fs';
import { parsePort, formatPort } from '../../../src/port/format.ts';
import { syncNpcRegistry, syncPropRegistry } from '../../contentFiles.ts';
syncPropRegistry(); syncNpcRegistry();
const 只 = process.argv.slice(2);
const 改 = (id, 做) => { if (只.length && !只.includes(id)) return; const 处 = new URL(`../../../src/content/ports/${id}.json`, import.meta.url), d = JSON.parse(readFileSync(处, 'utf8')); 做(d); writeFileSync(处, formatPort(parsePort(JSON.stringify(d)))); console.log('改好', id); };
/** 带信人：想站的格子被占了，就挪到最近的空格 */
const 信 = (d, 们) => { for (const [id, label, x, z, archetype] of 们) {
  d.npcs = d.npcs.filter((n) => n.id !== id);
  const 圈 = []; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) 圈.push([i, j]);
  圈.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  let 错; const 成 = 圈.some(([i, j]) => { const n = { id, label, x: x + i, z: z + j, facing: 'down', palette: 'teal', archetype, routine: [{ when: '*', do: 'idle' }] }; try { parsePort(JSON.stringify({ ...d, npcs: [...d.npcs, n] })); d.npcs.push(n); return true; } catch (e) { 错 = e; return false; } });
  if (!成) throw 错;
} };
const 换 = { sailor: 'ib-sailor', merchant: 'ib-gentleman', clerk: 'ib-gentleman', townsman: 'ib-townsman', townswoman: 'ib-woman', stevedore: 'ib-porter', vendor: 'ib-vendor', friar: 'ib-friar', child: 'ib-child' };
const 换人 = (d) => { const f = (a) => Array.isArray(a) ? a.map((q) => 换[q] ?? q) : 换[a] ?? a; for (const n of [...d.npcs, ...(d.population ?? [])]) if (n.archetype) n.archetype = f(n.archetype); };
const 名 = (d, 表) => { for (const [id, n] of Object.entries(表)) { const b = d.buildings.find((q) => q.id === id); if (!b) throw new Error(id); b.name = n; } };

改('lisbon', (d) => {
  换人(d); 名(d, { 'loja-especiarias': '花砖坊', 'armazem-cais-1': '木料货栈', 'armazem-cais-2': '铁货栈', 'casa-da-india': '印度商馆·巴西行', 'confraria-mercadores': '洋货铺' });
  信(d, [['xin-london', '来装酒的伦敦船长', 47, 84, 'en-gentleman'], ['xin-cadiz', '从加的斯来的船主', 53, 85, 'ib-gentleman'], ['xin-salvador', '巴西船队的水手长', 43, 83, 'ib-sailor'], ['xin-bristol', '布里斯托尔来装酒的船长', 63, 84, 'en-sailor'], ['xin-middelburg', '米德尔堡来卖靛蓝的船长', 39, 84, 'nl-sailor'], ['xin-porto', '波尔图来的船主', 31, 84, 'ib-townsman'], ['xin-funchal', '丰沙尔来的酒商', 76, 84, 'ib-gentleman']]);
  if (!d.notes.startsWith('【1700】')) d.notes = `【1700】这张图原来画的是 1550 年前后的里斯本（下面的英文说明），现在给 1700 年用：街道、教堂、宫殿广场和城堡都还在（1755 年大地震以前），人换成 1700 年的穿着，几间铺子改了行当。\n\n${d.notes}`;
});
改('cadiz', (d) => {
  换人(d); 名(d, { 'almacen-2': '王家水银仓', 'almacen-1': '木料货栈', lonja: '粮市', tienda: '铁匠铺', aduana: '印度行', consulado: '商人会馆', taberna: '海门客栈' });
  信(d, [['xin-lisbon', '里斯本来的船主', 74, 53, 'ib-gentleman'], ['xin-livorno', '里窝那来的商人', 69, 52, 'it-gentleman'], ['xin-veracruz', '新西班牙船队的水手', 64, 53, 'ib-sailor'], ['xin-havana', '哈瓦那回来的船长', 59, 52, 'ib-townsman'], ['xin-nantes', '南特来的船长', 54, 53, 'nl-sailor'], ['xin-marseille', '马赛来的呢绒商', 49, 52, 'it-gentleman'], ['xin-malaga', '马拉加来的丝商', 44, 53, 'ib-gentleman'], ['xin-genoa', '热那亚来的绸缎商', 39, 52, 'it-gentleman']]);
  if (!d.notes.startsWith('【1700】')) d.notes = `【1700】这张图原来画的是 1500 年前后的加的斯（下面的英文说明），现在给 1700 年用：1596 年被烧过又重建，街道位置大致照旧；人换成 1700 年的穿着，几间铺子改了行当。\n\n${d.notes}`;
});
改('fujian', (d) => { 名(d, { mianhang: '打铁铺', chazhan: '木料货栈' }); const 铁 = d.buildings.find((b) => b.id === 'mianhang'); 铁.features = ['chimney']; /* 炉子冒烟；单字幌子没有“铁”字，不挂 */ 信(d, [['xin-batavia', '巴达维亚来的荷兰商人', 32, 45, 'nl-gentleman'], ['xin-nagasaki', '跑长崎的唐船船主', 28, 46, 'min-gentry'], ['xin-manila', '从吕宋回来的船主', 51, 45, 'min-gentry']]); });
改('coromandel', (d) => { 名(d, { chuan: '修船铁棚', mianhang: '木料货栈' }); 信(d, [['xin-tuo', '苏拉特来的船主', 42, 44, 'mg-merchant'], ['xin-batavia', '巴达维亚来的荷兰商人', 29, 45, 'nl-gentleman'], ['xin-manila', '跑马尼拉的船长', 25, 45, 'ib-gentleman']]); });
改('london', (d) => { 名(d, { mianhang: '铁器铺', mipu: '粮酒铺' }); 信(d, [['xin-amsterdam', '阿姆斯特丹来的商人', 24, 46, 'nl-gentleman'], ['xin-stockholm', '运铁来的瑞典船长', 18, 46, 'nl-sailor'], ['xin-lisbon', '里斯本来的酒商', 49, 46, 'ib-gentleman'], ['xin-bristol', '布里斯托尔来的铜货商', 12, 46, 'en-gentleman'], ['xin-paris', '巴黎来的绸缎商', 57, 46, 'en-gentleman'], ['xin-funchal', '丰沙尔来的酒商', 41, 46, 'ib-gentleman'], ['xin-gothenburg', '哥德堡来的铁器商', 6, 46, 'nl-gentleman']]); });
改('aleppo', (d) => { 信(d, [['xin-tuo', '从马斯喀特穿沙漠来的商队头领', 31, 60, 'ar-merchant'], ['xin-venice', '威尼斯商人', 26, 59, 'it-gentleman'], ['xin-constantinople', '君士坦丁堡来的商人', 45, 60, 'ot-merchant'], ['xin-marseille', '马赛来的丝商', 49, 59, 'it-gentleman']]); });
