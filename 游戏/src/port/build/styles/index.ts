// Style registry: StyleId -> kit. Styles without a kit (registry `ready: false`) fall back to Iberian.
// Adding a style = one module in this folder + one entry here + `ready: true` in port/styles.ts.
import type { StyleId } from '../../layout';
import type { StyleKit } from '../types';
import { arabian } from './arabian';
import { chinese } from './chinese';
import { english } from './english';
import { french } from './french';
import { iberian } from './iberian';
import { indian } from './indian';
import { italian } from './italian';
import { japanese } from './japanese';
import { korean } from './korean';
import { northern } from './northern';
import { ottoman } from './ottoman';
import { ryukyuan } from './ryukyuan';
import { sahel } from './sahel';
import { swahili } from './swahili';

const KITS: Partial<Record<StyleId, StyleKit>> = { iberian, arabian, swahili, indian, sahel, chinese, english, northern, italian, ottoman, japanese, french, korean, ryukyuan };

export const FALLBACK_STYLE: StyleId = 'iberian';

export function styleKit(id: StyleId): StyleKit {
  return KITS[id] ?? iberian;
}

const TROPICS: StyleKit['wildTrees'] = ['coconut', 'broadleaf', 'coconut', 'banana', 'broadleaf', 'coconut'];
const BALTIC: StyleKit['wildTrees'] = ['pine', 'poplar', 'pine', 'broadleaf', 'pine', 'poplar'];
/** Cities that borrow a kit from another country but have their own flag (art/openings/cityFlags.ts) or countryside, by port name (the part before a `·`). */
const CITY: Record<string, { flag?: string; plainShops?: true } & Partial<Pick<StyleKit, 'wildTrees' | 'country' | 'shipFlag'>>> = {
  里窝那: { flag: 'flag.livorno' },
  斯德哥尔摩: { flag: 'flag.stockholm', wildTrees: BALTIC },
  但泽: { flag: 'flag.danzig', wildTrees: BALTIC },
  哥德堡: { flag: 'flag.stockholm', wildTrees: BALTIC, plainShops: true },
  里加: { flag: 'flag.stockholm', wildTrees: BALTIC, plainShops: true }, // Swedish until 1710
  柯尼斯堡: { flag: 'flag.prussia', wildTrees: BALTIC, plainShops: true },
  哥本哈根: { flag: 'flag.denmark', wildTrees: ['broadleaf', 'poplar', 'broadleaf', 'broadleaf', 'pine', 'poplar'], plainShops: true }, // beech country
  卑尔根: { flag: 'flag.denmark', wildTrees: ['pine', 'pine', 'broadleaf', 'pine', 'pine', 'poplar'], plainShops: true },
  布里斯托尔: { plainShops: true }, // the hanging signs come by variant (tea, cotton…) and would not match what these shops sell; the game hangs its own boards
  利物浦: { plainShops: true },
  马赛: { flag: 'flag.marseille', shipFlag: 'flag.fr', plainShops: true }, // no hanging signs: the Italian ones carry the lion of Venice
  鹿特丹: { flag: 'flag.rotterdam', shipFlag: 'flag.nl', plainShops: true }, // no herring and cloth boards: the game hangs its own
  米德尔堡: { flag: 'flag.middelburg', shipFlag: 'flag.nl', plainShops: true },
  波尔图: { plainShops: true }, // the game hangs its own boards
  丰沙尔: { plainShops: true, wildTrees: ['olive', 'broadleaf', 'banana', 'broadleaf', 'olive', 'pine'] }, // a green Atlantic island
  马拉加: { plainShops: true },
  巴塞罗那: { flag: 'flag.barcelona', shipFlag: 'flag.ib', plainShops: true },
  热那亚: { flag: 'flag.genoa', plainShops: true, wildTrees: ['pine', 'olive', 'pine', 'broadleaf', 'olive', 'pine'] }, // steep wooded hills behind the town
  那不勒斯: { flag: 'flag.ib', plainShops: true }, // ruled by a Spanish viceroy in 1700
  扎达尔: { plainShops: true }, // Venice's, so the lion on the flag is right
  科孚: { plainShops: true, wildTrees: ['olive', 'olive', 'broadleaf', 'olive', 'pine', 'olive'] }, // Venice had the hills planted with olives
  士麦那: { plainShops: true, wildTrees: ['olive', 'pine', 'olive', 'broadleaf', 'olive', 'poplar'] }, // olives and figs all round the gulf
  萨洛尼卡: { plainShops: true, wildTrees: ['broadleaf', 'poplar', 'olive', 'broadleaf', 'pine', 'olive'] }, // mulberries for the silkworms
  福州: { wildTrees: ['banyan', 'bamboo', 'banyan', 'citrus', 'bamboo', 'banyan'] }, // the banyan city
  宁波: { wildTrees: ['bamboo', 'broadleaf', 'poplar', 'bamboo', 'broadleaf', 'broadleaf'] },
  博多: { wildTrees: ['redpine', 'redpine', 'broadleaf', 'redpine', 'redpine', 'bamboo'] }, // the pine belts along the bay
  大坂: { wildTrees: ['broadleaf', 'redpine', 'broadleaf', 'bamboo', 'broadleaf', 'redpine'] },
  台湾府: { wildTrees: ['bamboo', 'banyan', 'banana', 'bamboo', 'banyan', 'coconut'] },
  广州: { wildTrees: ['banyan', 'banana', 'bamboo', 'banyan', 'citrus', 'banana'] },
  苏州: { wildTrees: ['broadleaf', 'bamboo', 'poplar', 'broadleaf', 'broadleaf', 'bamboo'] }, // mulberries and willows along the canals
  天津: { wildTrees: ['poplar', 'broadleaf', 'poplar', 'broadleaf', 'redpine', 'broadleaf'] }, // no bamboo, no citrus this far north
  旅顺: { wildTrees: ['redpine', 'broadleaf', 'redpine', 'redpine', 'poplar', 'broadleaf'] },
  鹿儿岛: { wildTrees: ['redpine', 'broadleaf', 'bamboo', 'broadleaf', 'redpine', 'citrus'] },
  江户: { wildTrees: ['broadleaf', 'redpine', 'broadleaf', 'broadleaf', 'redpine', 'poplar'] },
  马斯喀特: { country: 'cobble' }, // bare rock all round, not dunes
  埃尔米纳: { shipFlag: 'flag.nl' }, // the big ships are the Dutch company's; canoes fly nothing
  萨尔瓦多: { wildTrees: TROPICS },
  哈瓦那: { wildTrees: TROPICS },
  马尼拉: { wildTrees: TROPICS },
  巴达维亚: { wildTrees: TROPICS },
  韦拉克鲁斯: { country: 'sand', wildTrees: ['coconut', 'olive', 'coconut', 'coconut', 'olive', 'coconut'] },
};

/** The kit a whole port is built with: its style's, with what is the city's own. */
export function portKit(L: { name: string; style: StyleId }): StyleKit {
  const kit = styleKit(L.style);
  const own = CITY[L.name.split('·')[0]];
  if (!own) return kit;
  const parts = own.plainShops ? { ...kit.parts, kindFeatures: Object.fromEntries(Object.entries(kit.parts.kindFeatures).map(([k, fs]) => [k, fs.filter((f) => f !== 'sign')])) } : kit.parts;
  return { ...kit, ...own, parts, ...(own.flag ? { shipFlag: own.shipFlag ?? own.flag } : {}) };
}

/** Single buildings and ships that fly somebody else's flag: the Dutch flag platform on Dejima, the Dutch forts at Elmina, a visitor among the home ships. Port name -> building or prop id -> flag. */
const OWN_FLAG: Record<string, Record<string, string>> = {
  长崎: { qitai: 'flag.nl' },
  福州: { gongchuan: 'flag.ryukyu' },
  鹿儿岛: { liuqiuchuan: 'flag.ryukyu' },
  那霸: { jingongchuan: 'flag.ryukyu' },
  南特: { 'da-1': 'flag.nl' },
  埃尔米纳: { shengqiaozhi: 'flag.nl', xiaobao: 'flag.nl', 'baxi-1': 'flag.ib' },
  但泽: { liangchuan: 'flag.nl', 'hai-1': 'flag.nl' },
  斯德哥尔摩: { ying: 'flag.en', danze: 'flag.danzig' },
  哥德堡: { ying: 'flag.en' },
  里加: { he: 'flag.nl', 'he-1': 'flag.nl' },
  柯尼斯堡: { 'he-1': 'flag.nl', dan: 'flag.denmark' },
  里窝那: { 'shang-1': 'flag.nl' },
  热那亚: { 'da-1': 'flag.ib' },
  科孚: { 'tu-1': 'flag.ot' },
  士麦那: { heling: 'flag.nl', yingling: 'flag.en', faling: 'flag.fr', 'he-1': 'flag.nl', 'ying-1': 'flag.en', 'yi-1': 'flag.livorno' },
  萨洛尼卡: { 'wei-1': 'flag.it' },
  苏拉特: { yingchuan: 'flag.en' },
  摩卡: { sulate: 'flag.in' },
};
export const ownFlag = (port: string, id: string | undefined): string | undefined => (id ? OWN_FLAG[port]?.[id] : undefined);

/** ids that have a dedicated kit (must equal the registry's `ready` styles; checked in the browser test hook) */
export const KIT_IDS = Object.keys(KITS) as StyleId[];
