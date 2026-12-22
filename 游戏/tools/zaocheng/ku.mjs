// 造城公用库：每座城一个脚本（tools/zaocheng/cheng/<港口 id>.mjs），用这里的几样工具画图、摆房子、放人，最后写成 src/content/ports/<id>.json。
// 坐标：x 向东，z 向南，单位是格。镜头从南往北看，所以海和码头放南边，重要的门都朝南。
import { existsSync, writeFileSync } from 'node:fs';
import { parsePort, formatPort } from '../../src/port/format.ts';
import { syncNpcRegistry, syncPropRegistry } from '../contentFiles.ts';
syncPropRegistry(); syncNpcRegistry();

const 阶 = '0123456789abcdefghijklmnopqrstuvwxyz';
/** 一天四个时段各有几个人：黎明、白天、黄昏、夜里 */
export const 数 = (dawn, day, dusk, night) => ({ dawn, day, dusk, night });

/**
 * 开一张空图。底 = 平地的高度级（一级 0.25 格高；水永远在 0 附近，码头一般 4–6 级）。
 * 边：四面是 'land' 还是 'water'；没写的算 land。
 */
export function 开城({ id, 名, 样式, 宽, 深, 底 = 4, 地 = 'e', 边 = {}, 说明 }) {
  const 地面 = Array.from({ length: 深 }, () => Array(宽).fill(地)), 高度 = Array.from({ length: 深 }, () => Array(宽).fill(底));
  const stairs = [], buildings = [], props = [], npcs = [], zones = [], spots = [], population = [];
  let 种 = 0, 出生 = null;
  const 每格 = (x, z, w, d, 做) => { for (let j = Math.max(0, z); j < Math.min(深, z + d); j++) for (let i = Math.max(0, x); i < Math.min(宽, x + w); i++) 做(i, j); };
  const 城 = {
    宽, 深, 底, 地面, 高度, stairs, buildings, props, npcs, zones, spots, population,
    /** 铺地：~水 Q码头石 c卵石 g草 s沙 e土 f石板 p花纹石 b砖。水会自动降到 0 级 */
    铺(x, z, w, d, 料) { 每格(x, z, w, d, (i, j) => { 地面[j][i] = 料; if (料 === '~') 高度[j][i] = 0; else if (高度[j][i] === 0) 高度[j][i] = 底; }); return 城; },
    /** 把一块地抬到第几级 */
    抬(x, z, w, d, 级) { 每格(x, z, w, d, (i, j) => { 高度[j][i] = 级; }); return 城; },
    /** 台阶：占一格，这一格自己的高度 = 低的那边，o.height = 一格里升多少（单位是格，不是级：0.25 升 1 级，0.5 升 2 级，1 升 4 级，最多 1；不写是 1）。升得更多就几格接着放，每格都先 抬 到它自己的低边。默认往北（-z）上 */
    阶(x, z, o = {}) { stairs.push({ x, z, rise: '-z', height: 1, ...o }); return 城; },
    /** 楼：id 用拼音；名写中文（住家给 null）。o 里可改 roof、roofTile、wall、features、floorHeight、variant、door */
    楼(id, 名, kind, x, z, w, d, floors, o = {}) { buildings.push({ id, ...(名 ? { name: 名 } : {}), kind, x, z, w, d, floors, roof: 'gable', roofTile: 'terracotta', wall: 'plaster', door: 'south', litWindows: true, variant: buildings.length % 16, ...o }); return 城; },
    /** 一排住家：[[x, w, d, 层数, 额外?], …]，都朝南，北墙齐在 z */
    一排(前缀, z, 们, o = {}) { 们.forEach(([x, w, d, f = 1, 外 = {}], i) => 城.楼(`${前缀}-${i + 1}`, null, 'house', x, z, w, d, f, { ...o, ...外 })); return 城; },
    摆(type, x, z, o = {}) { props.push({ type, x, z, ...o }); return 城; },
    /** 同一样东西摆好几处：[[x, z, 额外?], …] */
    摆多(type, 们, o = {}) { for (const [x, z, 外 = {}] of 们) props.push({ type, x, z, ...o, ...外 }); return 城; },
    /** 拉在空中的彩旗（bunting，长 2–10 格）、晾衣绳（laundry-line，长 2–7 格）：两头自己带杆子。要从楼拉到楼，或挂墙上的火盆，照 surat.mjs 直接往 城.props 里 push */
    拉(id, type, 甲, 乙, h = 3) { props.push({ id, type, span: [{ x: 甲[0], z: 甲[1], h }, { x: 乙[0], z: 乙[1], h }] }); return 城; },
    船(id, x, z, length, beam, kind, o = {}) { props.push({ id, type: 'boat', x, z, length, beam, heading: 'x', ...(kind ? { kind } : {}), ...o }); return 城; },
    /** 摊子和站在旁边卖东西的位置一起放：[[x, z, 篷色], …]。卖货的人站在摊子东边一格（x+1），那格要空着 */
    摊们(们, 前缀 = 'tan') { 们.forEach(([x, z, awning = 'red'], i) => { props.push({ type: 'stall', x, z, id: `${前缀}-${i + 1}`, awning }); spots.push({ id: `mai-${前缀}-${i + 1}`, kind: 'sell', label: `摊位${i + 1}`, prop: { id: `${前缀}-${i + 1}`, side: 'east' } }); }); return 城; },
    /** 地块：人在哪里活动。tags 从 quay work market plaza street residential religious official military shipyard garden gate 里挑；rects 写 [[x,z,w,d],…] */
    块(id, label, tags, rects) { zones.push({ id, label, tags, rects: rects.map(([x, z, w, d]) => ({ x, z, w, d })) }); return 城; },
    点(id, kind, label, x, z, o = {}) { spots.push({ id, kind, label, x, z, ...o }); return 城; },
    /** 上船的地方（每座城必须有，而且只有一个） */
    泊(x, z, label = '登船出航', facing = 'down') { spots.push({ id: 'player-berth', kind: 'berth', label, x, z, facing }); return 城; },
    /** 带消息的人：id 必须照 城.ts 里“信”写的 */
    信(id, label, x, z, archetype, o = {}) { npcs.push({ id, label, x, z, facing: 'down', palette: 'teal', archetype, routine: [{ when: '*', do: 'idle' }], ...o }); return 城; },
    /** 一群会走动的人：archetype 可以是一个 id 或几个；count 用 数(...)；日程不写就用原型自带的 */
    群(id, archetype, zone, count, routineOverride) { population.push({ id, archetype, zone, count, seed: ++种, ...(routineOverride ? { routineOverride } : {}) }); return 城; },
    生(x, z) { 出生 = { x, z }; return 城; },
    /** 验过格式再写进 src/content/ports；格式不对就把毛病全列出来，不写 */
    写() {
      let 图;
      try {
        图 = parsePort(JSON.stringify({ format: 3, name: 名, style: 样式, edges: { north: 'land', south: 'land', east: 'land', west: 'land', ...边 }, notes: 说明, width: 宽, depth: 深,
          legend: { '~': 'water', Q: 'quay', c: 'cobble', g: 'grass', s: 'sand', e: 'earth', f: 'flagstone', p: 'calcada', b: 'brickpave' }, ground: 地面.map((r) => r.join('')), elevationStep: 0.25,
          elevation: 高度.map((r) => r.map((l) => 阶[l]).join('')), stairs, buildings, props, npcs, zones, spots, population, spawn: 出生 }));
      } catch (e) { console.error(`${id} 没写成：\n${e.message}`); process.exit(1); }
      const 处 = new URL(`../../src/content/ports/${id}.json`, import.meta.url), 有 = existsSync(处);
      writeFileSync(处, formatPort(图));
      console.log(`${有 ? '改好' : '新写'} ${id}：${宽}×${深}，${buildings.length} 栋楼，${props.length} 件东西，${npcs.length} 个带信人`);
    },
  };
  return 城;
}
