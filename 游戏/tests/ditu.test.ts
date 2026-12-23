import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadWorld } from '../tools/world/load.ts';
import { 城们 } from '../src/命运/城.ts';
import { 行当, 铺行 } from '../src/命运/行当.ts';
import { 泊水 } from '../src/命运/海图/小城.ts';
import { 点到, 是海, 到点, 距 } from '../src/命运/海图/航线.ts';
import { 步路 } from '../src/命运/地图/步路.ts';
import { 店处 } from '../src/命运/地图/店处.ts';
import { 店图, 牌文, 要挂 } from '../src/命运/店标.ts';
import { 时辰, 坐到, 可坐, 季有几天 } from '../src/命运/时日.ts';
import { 构室 } from '../src/命运/室内/人物.ts';
import { 规风格, 辨功能 } from '../src/命运/室内/主题.ts';
import { parsePort } from '../src/port/format.ts';
import { syncNpcRegistry, syncPropRegistry } from '../tools/contentFiles.ts';

type 本体型 = { 路: Record<string, { 连着: string[]; 走: string; 不搭客?: boolean }> };
type 世型 = { 价: Record<string, Record<string, number>> };
// 这两个模块要碰网页或没有类型声明，照别的测试的办法动态引进来
const 载 = (p: string): Promise<Record<string, unknown>> => import(new URL(p, import.meta.url).href);
const 找程 = (await 载('../src/命运/地图/航程.ts')).找程 as (从: string, 到: string, 断?: (路: string) => boolean) => { 路: string; 到: string }[] | null;
const 有图 = (await 载('../src/命运/物件.ts')).有图 as (名: string) => boolean;
const { default: 本体 } = (await import(new URL('../../世界/经济本体.mjs', import.meta.url).href)) as { default: 本体型 };
const { 起始, 标价 } = (await import(new URL('../../世界/经济.mjs', import.meta.url).href)) as { 起始: (b: 本体型, n: number) => 世型; 标价: (b: 本体型, v: number) => number };
const 海线 = JSON.parse(readFileSync(new URL('../src/命运/地图/海线.json', import.meta.url), 'utf8')) as Record<string, [number, number][]>;
syncPropRegistry(); syncNpcRegistry();
const 载城 = (港: string) => parsePort(readFileSync(new URL(`../src/content/ports/${港}.json`, import.meta.url), 'utf8'));

test('海图上每条能走的海路都画了线，两头落在自己的港口，中间不上岸', () => {
  const { world } = loadWorld(), 要 = Object.entries(本体.路).filter(([, q]) => q.走 === '海' && !q.不搭客);
  assert.deepEqual(Object.keys(海线).sort(), 要.map(([名]) => 名).sort(), '海路变了：重跑 node tools/zaocheng/haixian.ts');
  for (const [名, { 连着: [a, b] }] of 要) {
    const 线 = 海线[名];
    for (const [城, 端] of [[a, 线[0]], [b, 线.at(-1)!]] as const) assert.ok(距(点到(端), 点到(到点(泊水(world, 城们[城].港)))) < 0.2, `${名} 没接到${城}`);
    for (let i = 1; i < 线.length; i++) { const p = 点到(线[i - 1]), q = 点到(线[i]), n = Math.ceil(距(p, q)); for (let k = 0; k <= n; k++) assert.ok(是海(world, p.x + ((q.x - p.x) * k) / n, p.z + ((q.z - p.z) * k) / n), `${名} 第 ${i} 段压着陆地`); }
  }
});

test('哪座城都能从哪座城走到；路断了就绕，绕不过去就说去不了', () => {
  for (const a of Object.keys(城们)) for (const b of Object.keys(城们)) { const 程 = 找程(a, b); assert.ok(程, `${a} 到 ${b}`); assert.equal(程.length === 0, a === b); if (程.length) assert.equal(程.at(-1)!.到, b); }
  assert.deepEqual(找程('泉州', '长崎')!.map((q) => q.路), ['生丝航线']);
  assert.ok(找程('泉州', '长崎', (名) => 名 === '生丝航线')!.length > 1);
  assert.equal(找程('泉州', '长崎', (名) => 本体.路[名].连着.includes('泉州')), null);
});

test('每家店、客栈、酒馆都有招牌和图案，在地图上插旗都有路走到门口', () => {

  for (const [城, 定] of Object.entries(城们)) {
    const L = 载城(定.港), 步 = new 步路(L), 店 = L.buildings.filter((b) => 要挂(b, 定));
    for (const id of [...Object.keys(定.铺), 定.栈]) assert.ok(店.some((b) => b.id === id), `${城} ${id} 没有招牌`);
    for (const b of L.buildings) if (b.name && ['shop', 'tavern', 'inn', 'warehouse', 'market', 'bank'].includes(b.kind)) assert.ok(店.includes(b) || b.name.includes('堡'), `${城} ${b.name} 没有招牌`);
    for (const b of 店) { const 案 = 店图(b, 定); assert.ok(!案 || 有图(案), `${城} ${b.name} 的图案 ${案}`); assert.ok(步.走([L.spawn.x, L.spawn.z], 店处(L, b.id)!), `${城} ${b.name} 走不到`); }
    assert.ok(步.走([L.spawn.x, L.spawn.z], 店处(L, '码头')!), `${城} 码头走不到`);
    assert.equal(new Set(店.map((b) => b.name)).size, 店.length, `${城} 有重名的店：${店.map((b) => b.name)}`);
  }
});

test('一天约一刻钟，走得完整座城；坐到哪个时辰都行，三天才换一季', () => {
  const 全 = 时辰.reduce((s, q) => s + q.秒, 0); assert.ok(全 >= 12 * 60 && 全 <= 20 * 60);
  assert.ok(时辰[1].秒 * 2.5 > 80 * 8, '一个白天至少够横穿全城八趟');
  for (let 刻 = 0; 刻 < 4; 刻++) {
    assert.deepEqual([...可坐(刻)].sort(), [0, 1, 2, 3]);
    for (let 天 = 0; 天 < 季有几天; 天++) for (const 到 of 可坐(刻)) { const q = 坐到(刻, 天, 到); assert.equal(q.隔天, 到 <= 刻); assert.equal(q.换季, q.隔天 && 天 === 2); assert.equal(q.天, q.隔天 ? (天 + 1) % 3 : 天); }
  }
});

test('每座城都有地方住一季、也能消磨时光；掌柜说自家行当的话', () => {
  const 世 = 起始(本体, 7);
  for (const [城, 定] of Object.entries(城们)) {
    const L = 载城(定.港), 进 = (id: string, kind?: string) => { const b = L.buildings.find((q) => q.id === id)!; return 构室({ 城, 楼: { id, kind: kind ?? b.kind, name: b.name ?? '', style: b.style }, 港风格: 规风格(b.style ?? L.style), 功能: 辨功能(kind ?? b.kind), 时辰: 'day', 世, 本体, 我: { 在: 城, 银: 60, 舱: [], 记: {}, 前: {} }, 货架: 定.铺[id] ?? [], 标价: (c: string, 物: string) => 标价(本体, 世.价[c][物]) } as unknown as Parameters<typeof 构室>[0]); };
    const 栈 = 进(定.栈, 'inn').行动.map((q) => q.种); assert.ok(栈.includes('消磨') && 栈.includes('投宿'), 城);
    for (const [id, 货] of Object.entries(定.铺)) {
      const 室 = 进(id); if (室.功能 !== '商铺' && 室.功能 !== '货栈') continue; const 人 = 室.人物们[0];
      if (铺行(货)[0] !== '茶烟行') assert.ok(!/岩茶|茶庄/.test(人.招呼 + 人.称呼), `${城} ${id}：${人.招呼}`);
      if (铺行(货)[0] === '铁铺' && !/铁|铜/.test(人.称呼)) assert.fail(`${城} ${id} 的掌柜是${人.称呼}`);
    }
  }
  assert.ok(Object.values(行当).every((q) => 有图(q.图)));
});

test('3D 门脸招牌按当地人视角起名：非汉字港不出现汉字，重点港有特色，普通港简洁', () => {
  const 华人店 = new Set(['huaren', 'balian', 'cihang', 'tangren']);
  for (const [城, 定] of Object.entries(城们)) {
    const L = 载城(定.港), 店 = L.buildings.filter((b) => 要挂(b, 定));
    for (const b of 店) {
      const 风 = b.style ?? L.style;
      const 签 = 牌文(b, 城, 定, 风);
      assert.ok(签.文.length > 0 && 签.文.length <= 16, `${城}/${b.id} 招牌文案长度异常：${签.文}`);
      const 允许汉字 = ((风 === 'chinese' || 风 === 'japanese') && b.id !== 'chudao') || 华人店.has(b.id);
      if (!允许汉字) assert.ok(!/[\u4e00-\u9fff]/.test(签.文), `${城}/${b.id} 非汉字港招牌不应含汉字：${签.文}`);
    }
  }
  assert.equal(牌文({ id: 'coffee', kind: 'tavern', name: '爱德华咖啡馆' }, '伦敦', 城们['伦敦'], 'english').文, "LLOYD'S");
  assert.equal(牌文({ id: 'kezhan', kind: 'inn', name: '天鹅客栈' }, '伦敦', 城们['伦敦'], 'english').文, 'THE SWAN');
  assert.equal(牌文({ id: 'kafei', kind: 'tavern', name: '咖啡馆' }, '阿勒颇', 城们['阿勒颇'], 'arabian').文, 'KHAN COFFEE');
  assert.equal(牌文({ id: 'kezhan', kind: 'inn', name: '驼队客栈' }, '阿勒颇', 城们['阿勒颇'], 'arabian').文, 'CARAVAN KHAN');
  assert.equal(牌文({ id: 'kafeiguan', kind: 'tavern', name: '咖啡馆' }, '摩卡', 城们['摩卡'], 'arabian').文, 'MOCHA COFFEE');
  assert.equal(牌文({ id: 'kezhan', kind: 'inn', name: '白狮客栈' }, '威尼斯', 城们['威尼斯'], 'italian').文, 'WHITE LION');
  assert.equal(牌文({ id: 'kafei', kind: 'tavern', name: '咖啡铺' }, '马斯喀特', 城们['马斯喀特'], 'arabian').文, 'COFFEE');
  assert.equal(牌文({ id: 'chudao', kind: 'shop', name: '出岛荷兰仓' }, '长崎', 城们['长崎'], 'japanese').文, 'DEJIMA');
});

test('招牌和店对得上：汉字牌只从店名里取字，英文牌写的货店里真有', () => {
  // 牌上出现这个词，店里就得卖其中一样
  const 该有: Record<string, string[]> = { GRAIN: ['粮食'], SUGAR: ['蔗糖'], SALT: ['海盐'], BRASS: ['黄铜'], GUNS: ['火枪'], WOOLLENS: ['呢绒'], GLASS: ['水晶杯'], TILES: ['花砖'], SILK: ['生丝', '绸缎'], WOOL: ['羊毛', '呢绒'], CARPETS: ['地毯'], IRON: ['铁'], COPPER: ['铜'], ARMS: ['火炮', '火枪', '刀剑'], TIMBER: ['木材'], QUICKSILVER: ['水银'], DYE: ['靛蓝', '胭脂虫红'], SPICE: ['丁香', '乳香'], TEA: ['茶'], TOBACCO: ['烟草'], GOLD: ['金砂'], AMBER: ['琥珀'], CORAL: ['红珊瑚'], IVORY: ['象牙'], JEWELS: ['金刚石', '珍珠', '红珊瑚'], AZULEJO: ['花砖'], SOAP: ['月桂皂'],
    VINS: ['葡萄酒'], GRAINS: ['粮食'], SUCRE: ['蔗糖'], SEL: ['海盐'], SOIES: ['生丝', '绸缎'], SOIERIES: ['绸缎'], DRAPS: ['呢绒'], ARMES: ['火枪'], FER: ['铁'], FERS: ['铁'], BOIS: ['木材'], VERRES: ['水晶杯'], SAVONS: ['月桂皂'], CARTES: ['地图册'], HORLOGER: ['自鸣钟'], JOAILLIER: ['金刚石', '珍珠'], APOTHICAIRE: ['水银'], DROGUISTE: ['水银'],
    WIJN: ['葡萄酒'], GRAAN: ['粮食'], ZOUT: ['海盐'], KOPER: ['铜'], IJZER: ['铁', '铁器'], HOUT: ['木材'], TABAK: ['烟草'], LAKEN: ['呢绒'], TEGELS: ['花砖'], GLAS: ['水晶杯'], DROGIST: ['水银'],
    VINHOS: ['葡萄酒'], VINOS: ['葡萄酒'], VI: ['葡萄酒'], TRIGO: ['粮食'], BLAT: ['粮食'], SAL: ['海盐'], FERRO: ['铁'], HIERRO: ['铁'], FERRAGENS: ['铁器'], FUSTA: ['木材'], PANOS: ['呢绒'], TELAS: ['绸缎', '呢绒'], SEDAS: ['生丝', '绸缎'], TABACO: ['烟草'], AZULEJOS: ['花砖'], BOTICA: ['水银'], APOTECARI: ['水银'],
    VINI: ['葡萄酒'], GRANO: ['粮食'], SALE: ['海盐'], SETE: ['生丝'], VELLUTI: ['绸缎'], PANNI: ['呢绒'], LANE: ['羊毛'], SPADE: ['刀剑'], FERRAMENTA: ['铁器'], CORALLI: ['红珊瑚'], SPEZIALE: ['水银'],
    KORN: ['粮食'], SUKKER: ['蔗糖'], SALT: ['海盐'], KLÆDE: ['呢绒'], KOBBER: ['铜'], JERN: ['铁'], JERNKRAM: ['铁器'], KANONER: ['火炮'], TØMMER: ['木材'], SKIND: ['鹿皮'], RAV: ['琥珀'], TOBAK: ['烟草'], GLAS: ['水晶杯'], URE: ['自鸣钟'],
    SÄD: ['粮食'], KLÄDE: ['呢绒'], JÄRN: ['铁'], TRÄ: ['木材'], TJÄRA: ['焦油'], ROGGEN: ['粮食'], SALZ: ['海盐'], WOLLE: ['羊毛'], TUCH: ['呢绒'], EISEN: ['铁'], KUPFER: ['铜'], HOLZ: ['木材'], FELLE: ['鹿皮'], BERNSTEIN: ['琥珀'] };
  for (const [城, 定] of Object.entries(城们)) {
    const L = 载城(定.港);
    for (const b of L.buildings.filter((q) => 要挂(q, 定))) {
      const { 文, 汉 } = 牌文(b, 城, 定, b.style ?? L.style), 货 = 定.铺[b.id];
      if (汉) assert.ok([...文].every((字) => b.name!.includes(字)), `${城}/${b.id} 叫“${b.name}”，牌上却写“${文}”`);
      if (货 && !汉) for (const 词 of 文.split(/[^A-Z]+/)) if (该有[词]) assert.ok(该有[词].some((q) => 货.includes(q)), `${城} ${b.name} 牌上写 ${文}，店里只有${货.join('、')}`);
      if (/SHIPYARD|BANK/.test(文)) assert.ok(/船|修船|滩|naus/i.test(b.name!) || /庄|银/.test(b.name!), `${城} 的${b.name}不是${文}`);
    }
  }
});
