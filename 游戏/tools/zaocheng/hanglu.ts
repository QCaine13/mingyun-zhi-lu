// 验航线：本体里每条海路，来回照船的走法走一遍，看走不走得到、压不压陆地、一季开多远。
// 用法：node tools/zaocheng/hanglu.ts [只看带这个字的路]。
import { loadFineIndex, loadFineTile, loadWorld } from '../world/load.ts';
import { tileCoordsOf } from '../../src/sea/coords.ts';
import { 算地, Kind, type 地料 } from '../../src/命运/海图/地.ts';
import { 方案 } from '../../src/命运/城.ts';
import { 泊水 } from '../../src/命运/海图/小城.ts';
import { 找路, 到点, 距, 长, 躲, 挪, 翻段, 起航向, 外海速 } from '../../src/命运/海图/航线.ts';
const 港名: Record<string, string> = Object.fromEntries(Object.entries(方案).map(([名, c]) => [名, c.港]));
const 路们: [string, string, number][] = [
  ['伦敦','阿姆斯特丹',1],['伦敦','布里斯托尔',1],['布里斯托尔','里斯本',1],['布里斯托尔','利物浦',1],['利物浦','但泽',1],['巴黎','伦敦',1],['巴黎','南特',1],['南特','阿姆斯特丹',1],['南特','加的斯',1],['阿姆斯特丹','鹿特丹',1],['鹿特丹','南特',1],['鹿特丹','米德尔堡',1],['米德尔堡','里斯本',1],['马赛','加的斯',1],['马赛','阿勒颇',1],['伦敦','斯德哥尔摩',1],['伦敦','里斯本',1],['伦敦','阿勒颇',2],['伦敦','马德拉斯',3],['伦敦','泉州',4],
  ['阿姆斯特丹','但泽',1],['阿姆斯特丹','里窝那',2],['阿姆斯特丹','埃尔米纳',2],['阿姆斯特丹','巴达维亚',3],['斯德哥尔摩','但泽',1],
  ['里斯本','加的斯',1],['里斯本','波尔图',1],['波尔图','布里斯托尔',1],['里斯本','丰沙尔',1],['丰沙尔','伦敦',1],['丰沙尔','萨尔瓦多',2],['加的斯','马拉加',1],['马拉加','阿姆斯特丹',2],['马拉加','巴塞罗那',1],['巴塞罗那','马赛',1],['里斯本','萨尔瓦多',2],['埃尔米纳','萨尔瓦多',1],['加的斯','里窝那',1],['里窝那','热那亚',1],['热那亚','加的斯',1],['热那亚','那不勒斯',1],['里窝那','那不勒斯',1],['那不勒斯','科孚',1],['威尼斯','扎达尔',1],['扎达尔','科孚',1],['科孚','君士坦丁堡',1],['加的斯','韦拉克鲁斯',2],['加的斯','哈瓦那',2],['韦拉克鲁斯','哈瓦那',1],
  ['里窝那','君士坦丁堡',1],['威尼斯','君士坦丁堡',1],['威尼斯','阿勒颇',1],['君士坦丁堡','阿勒颇',1],['摩卡','马斯喀特',1],['摩卡','苏拉特',1],['马斯喀特','苏拉特',1],
  ['苏拉特','马德拉斯',1],['苏拉特','巴达维亚',2],['马德拉斯','巴达维亚',1],['马德拉斯','马尼拉',2],['马德拉斯','泉州',2],['巴达维亚','泉州',1],['巴达维亚','长崎',2],['泉州','马尼拉',1],['泉州','长崎',1],
];
const { world, manifest } = loadWorld(), idx = loadFineIndex(manifest.fine!), 存 = new Map<string, 地料>();
const 块 = (id: string) => { let t = 存.get(id); if (!t) 存.set(id, (t = 算地(world, loadFineTile(idx, id)))); return t; };
const 水 = (p: { x: number; z: number }) => { const [lon, lat] = 到点(p), t = 块(tileCoordsOf([lon, lat]).id); return t.kind[Math.min(1199, Math.floor((t.frame.north - lat) * 120)) * 1200 + Math.min(1199, Math.floor((lon - t.frame.west) * 120))] === Kind.Sea; };
const 只 = process.argv.slice(2).find((a) => !/^\d+\/\d+$/.test(a));
const 份 = process.argv.find((a) => /^\d+\/\d+$/.test(a))?.split('/').map(Number);
for (const [i, [a, b, 季]] of 路们.entries()) {
  if (份 && i % 份[1] !== 份[0]) continue;
  if (只 && !a.includes(只) && !b.includes(只)) continue;
  for (const [从, 去] of [[a, b], [b, a]]) {
    const 起 = 泊水(world, 港名[从]), 终 = 泊水(world, 港名[去]);
    let 路; try { 路 = 找路(world, 起, 终); } catch (e) { console.log('✗', 从, 去, '块缺', (e as Error).message); continue; }
    if (!路) { console.log('✗', 从, '→', 去, '找不到航线', 到点(起), 到点(终)); continue; }
    let 处 = 路[0], 段 = 0, 步 = 0, 航 = 起航向(路), 岸 = 0; const L = 长(路);
    try { while (距(处, 终) > 1.5 && 步 < L * 12 + 600) {
      段 = 翻段(world, 路, 段, 处); const q = 路[段 + 1], 向 = 躲(处, Math.atan2(q.x - 处.x, 处.z - q.z), 水, Math.min(3.2, 距(处, 终)));
      航 += Math.atan2(Math.sin(向 - 航), Math.cos(向 - 航)) * 0.08; 处 = 挪(处, 航, 0.12, 水) ?? 处; 步++; if (!水(处)) 岸++;
    } } catch (e) { console.log('✗', 从, 去, '走到', 到点(处), (e as Error).message); continue; }
    const 到 = 距(处, 终) <= 1.5;
    console.log(到 && !岸 ? '✓' : '✗', 从, '→', 去, `${季}季 长${L.toFixed(0)} 每季${(L / 季).toFixed(0)} 速${外海速(L, 季).toFixed(0)} 绕${((步 * 0.12) / L).toFixed(2)}`, 到 ? '' : `停在 ${到点(处).map((v) => v.toFixed(1))}`, 岸 ? `压岸${岸}` : '');
  }
}
