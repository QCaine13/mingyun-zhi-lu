// 哪些楼挂招牌、招牌上画什么。招牌（招牌.ts）和地图（地图/）共用。纯计算，不碰画面。
import type { 城型 } from './城.ts';
import { 行当, 铺行 } from './行当.ts';

const 挂类 = new Set(['shop', 'market', 'warehouse', 'bank', 'shipyard', 'tavern', 'inn']);
const 类图: Record<string, string> = { tavern: '葡萄酒', inn: '月', bank: '银', shipyard: '船', warehouse: '木材' };
/** 这栋楼该不该挂招牌：做买卖的、住人的都挂；寺庙、官府、城堡不挂 */
export const 要挂 = (b: { id: string; kind: string; name?: string }, 城: 城型) => !!b.name && (b.id in 城.铺 || b.id === 城.栈 || (挂类.has(b.kind) && !b.name.includes('堡')));
/** 招牌上、地图上用的小图案：有货的看行当，没货的看是什么店 */
export const 店图 = (b: { id: string; kind: string; name?: string }, 城: 城型): string | null => {
  const 货 = 城.铺[b.id];
  if (货?.length) return b.id === 城.名产 ? 货[0] : 行当[铺行(货)[0]].图;
  if (b.id === 城.栈) return '月';
  const 名 = b.name ?? '';
  if (名.includes('咖啡') && b.kind === 'tavern') return '咖啡';
  if (/茶/.test(名) && b.kind === 'tavern') return '茶';
  if (名.includes('骡')) return '骡';
  if (b.kind === 'market' && /船[坞厂]/.test(名)) return 类图.shipyard ?? null; // 石拱船坞
  return 类图[b.kind] ?? null;
};

/** 重点港特色招牌（以当地人视角起名；汉字仅用于华人/日本语境的建筑）。汉字牌只能从店名里取字：店改了名、换了货，这里要跟着改 */
const 特色牌: Record<string, Record<string, string>> = {
  泉州: {
    chazhuang: '武夷茶',
    jiulou: '醉仙楼',
    kezhan: '南门栈',
    chuanchang: '船厂',
    cipu: '瓷器铺',
    buzhan: '布栈',
    mianhang: '打铁铺',
    mipu: '米铺',
    yaopu: '药铺',
    dangpu: '当铺',
    huiguan: '海商会',
    chazhan: '木料栈',
  },
  福州: { kezhan: '台江栈', chalou: '茶楼', muhang: '杉木行', dianqing: '靛青行', mitang: '米糖行', choubu: '绸布庄', tiepu: '铁器铺', chaci: '茶瓷行' },
  宁波: { kezhan: '三江栈', husi: '湖丝行', buzhuang: '绣布庄', yanliang: '盐粮行', tongmu: '铜木行', nanbei: '南北货' },
  博多: { kezhan: '旅笼', chaya: '茶屋', zhiwu: '织屋', miyan: '米盐屋', daotie: '刀铁铺', simian: '丝棉屋', mutan: '木炭屋', tangwu: '唐物屋' },
  大坂: { kezhan: '旅笼', tongchui: '泉屋', miwen: '米问屋', mianbu: '木棉布', tiepao: '铁炮铺', yaozhong: '药种屋' },
  台湾府: { kezhan: '大井栈', jiuliao: '酒寮', tangbu: '糖廍', lupi: '鹿皮行', miyan: '米盐行', buzhuang: '布庄', zahuo: '唐山货' },
  广州: { kezhan: '濠畔栈', tiepu: '铁锅铺', mitang: '米糖行', yanghang: '洋货行', sichou: '丝绸行' },
  苏州: { kezhan: '阊门栈', chalou: '茶楼', fengqiao: '枫桥米', xiufang: '绣坊', chouduan: '绸缎庄', tongtie: '铜铁铺', muzhu: '木皮行', ranfang: '染坊', chaci: '茶瓷铺' },
  天津: { kezhan: '三岔栈', jiulou: '酒楼', yanhao: '盐号', liangdian: '粮店', pihuo: '皮货行', tiepu: '铁铺', choubu: '绸布庄' },
  旅顺: { kezhan: '客店', liangdou: '粮豆行', pizhang: '皮张行', zahuo: '杂货铺' },
  鹿儿岛: { kezhan: '旅笼', liuqiu: '黑糖屋', yancao: '烟草屋', mitang: '米盐屋', daotie: '刀铁屋', shangwu: '木布屋' },
  江户: { kezhan: '旅笼', liangti: '两替', mitang: '米问屋', yanpu: '盐问屋', wufu: '越后屋', wuju: '刀具屋', muchang: '木场', chayan: '茶烟屋' },
  那霸: { kezhan: '渡地宿', paosheng: '泡盛', heitang: '黑糖屋', hongxing: '绸布屋', miyan: '米盐屋', tanghuo: '唐货屋', tiemu: '铁木屋' },
  釜山: { kezhan: '客主', jiumu: '酒幕', mianbu: '棉布铺', sihang: '丝行', migu: '米谷铺', piwu: '皮木铺', kaishi: '开市厅' },
  波士顿: { kezhan: 'GREEN DRAGON', yuyan: 'FISH & SALT', weigan: 'MASTS', tiejiang: 'ANCHORS', bujing: 'WHALEMEN', yanghuo: 'CLOCKS & GLASS', buhang: 'WOOLLENS', pihuo: 'DEERSKINS', zhengong: 'TOWN HOUSE', jiuguan: 'BLUE ANCHOR', duiqian: 'PINE SHILLINGS', yucang: 'SALT COD' },
  纽约: { kezhan: 'WHITE HORSE', mianfen: 'FLOUR', jiuyan: 'MADEIRA', pihuo: 'FURS', tiepu: 'IRON & COPPER', yancao: 'TOBACCO', helan: 'DELFT & CLOTH', jiuguan: 'THE CODFISH', shizheng: 'CITY HALL' },
  查尔斯顿: { kezhan: 'HALF MOON', pizhan: 'DEERSKINS', mitang: 'RICE & SUGAR', shihai: 'AMBERGRIS', tieqi: 'GUNS & BRASS', faguo: 'LA ROCHELLE', jiuguan: 'LIVE OAK', micang: 'RICE BARN' },
  阿卡普尔科: { kezhan: 'LOS ARRIEROS', jiupeng: 'VINO DE COCO', luozhan: 'RECUAS', chuanzhan: 'LA NAO', dafan: 'FERIA DE MANILA', dianlan: 'AÑIL', zhenzhu: 'PERLAS', liangjiu: 'MAIZ & VINOS', pimu: 'ARREOS' },
  卡塔赫纳: { kezhan: 'LA PUERTA', jinpu: 'ORO', shuiyin: 'AZOGUE', liangshi: 'MAIZ & SAL', pimu: 'CUEROS', chouduan: 'SEDAS', yanzhuan: 'TABACO', tiepu: 'HERRERO', qiaotou: 'EL PUENTE' },
  利马: { kezhan: 'MERCADERES', jiuhang: 'VINOS DE ICA', liangshi: 'PAPAS & MAIZ', yangtuo: 'ALPACA', tongjiang: 'COBRE', shuiyin: 'AZOGUE', zhenzhu: 'PERLAS & ORO', pimu: 'CUEROS', yancao: 'TABACO', zaobi: 'CASA DE MONEDA', qiqia: 'CHICHERÍA' },
  累西腓: { kezhan: 'O ARRECIFE', tanghang: 'AÇÚCAR', liangjiu: 'VINHOS & SAL', muliao: 'PAU BRASIL', xiangzhi: 'BÁLSAMO', huazhuan: 'AZULEJOS', tongtie: 'FERRAGENS', jiuguan: 'CACHAÇA', tangcang: 'TRAPICHE' },
  里约热内卢: { kezhan: 'RUA DIREITA', jiuguan: 'A GUANABARA', jinsha: 'OURO', tieqi: 'FERRAGENS', liangrou: 'CARNE SECA', pimu: 'COUROS', yanzhuan: 'TABACO' },
  维达: { kezhan: 'GUEST HOUSE', bushi: 'ALLADA CLOTH', liangyan: 'GRAIN & SALT', xiangya: 'IVORY & GOLD', yancao: 'BAHIA TOBACCO', tieqi: 'HOES & KNIVES', jiupeng: 'PALM WINE', zhoupeng: 'CANOES' },
  罗安达: { kezhan: 'CIDADE BAIXA', yanyan: 'SAL', xiangya: 'MARFIM', liangjiu: 'VINHOS', pimu: 'COUROS', zahuo: 'TABACO', jiuguan: 'A ILHA', qianzhuang: 'ZIMBO', chuanpeng: 'CANOAS' },
  开普敦: { kezhan: 'DE UITKIJK', jiuzhuang: 'WIJN', caiyuan: 'GROENTEN', yangmao: 'WOL & LAKEN', piyan: 'HUIDEN & TABAK', gongsi: 'V.O.C.', xiangya: 'IVOOR', tiejiang: 'SMID', jiuguan: 'DE ZUIDOOSTER' },
  蒙巴萨: { kezhan: 'THREE MASTS', kafei: 'KAHAWA', xiangya: 'IVORY', jintie: 'GOLD & IRON', hongshu: 'MANGROVE POLES', liangtang: 'GRAIN & SUGAR', bupu: 'GUJARAT CLOTH', xiangka: 'SPICE & COFFEE', chuanpeng: 'SEWN BOATS' },
  桑给巴尔: { kezhan: 'PALM SHADE', yezi: 'MADAFU', shuzhi: 'COPAL', daotang: 'RICE & SUGAR', xiangya: 'IVORY', kadian: 'COFFEE & INDIGO', ganbu: 'POLES & CLOTH', chuanpeng: 'DHOWS' },
  开罗: { kezhan: 'BULAQ KHAN', yinhua: 'PRINTED COTTON', gucang: 'GRANARY', hanhali: 'KHAN KHALILI', kafei: 'COFFEE KHAN', xiangyao: 'INDIGO', pimu: 'HIDES & TIMBER', tongjiang: 'COPPERSMITHS', zaofang: 'SOAP', kafeiguan: 'STORYTELLER', chuanchang: 'NILE BOATS' },
  突尼斯: { kezhan: 'SEA GATE KHAN', hongmao: 'CHECHIA', liangyan: 'GRAIN & SALT', simao: 'SILK & WOOL', xiangyao: 'DYES', pihuo: 'LEATHER', shanhu: 'CORAL', kayan: 'COFFEE & TOBACCO', chuanpeng: 'LAKE BOATS' },
  达尔文: { kezhan: 'LONGHOUSE', haishen: 'TREPANG', mipeng: 'RICE & SUGAR', tiebu: 'AXES & CLOTH', ciyan: 'BOWLS & TOBACCO', beike: 'PEARL SHELL', buchuan: 'BOATS MENDED' },
  长崎: {
    kezhan: '扇屋',
    jiuwu: '居酒屋',
    chawu: '茶屋',
    qifang: '漆瓷坊',
    tongcang: '铜座',
    daojiang: '刀匠',
    midian: '米屋',
    sihang: '丝割符',
    liangti: '两替商',
    tangren: '唐人屋',
    chudao: 'DEJIMA',
    'lan-4': 'V.O.C.',
  },
  伦敦: {
    coffee: "LLOYD'S",
    old2: 'CROWN ALE',
    kezhan: 'THE SWAN',
    exch: 'EXCHANGE',
    guild: 'DRAPERS',
    bank: 'GOLDSMITH',
    eic: 'E. I. CO.',
    yard: 'DOCKYARD',
    customs: 'CUSTOMS',
    tower: 'ARMOURY',
  },
  布里斯托尔: { kezhan: 'THE KESTREL', tangliang: 'SUGAR HOUSE', tongfang: 'BRASS', buhang: 'WOOLLENS', qiangpu: 'IRON & GUNS', yanghuo: 'GLASS & TILES' },
  利物浦: { kezhan: 'GOLDEN LION', yanliang: 'SALT & GRAIN', zahuo: 'AMBER & TILES' },
  巴黎: { kezhan: 'LA COLOMBE', kafei: 'PROCOPE', jiuguan: 'POMME DE PIN', liangjiu: 'VINS & GRAINS', sihang: 'SOIERIES', qiangpu: 'ARMES & FER', muliao: 'BOIS', yaopu: 'APOTHICAIRE', zhubao: 'JOAILLIER', yanghuo: 'VERRES', zhongbiao: 'HORLOGER', bank: 'CHANGE' },
  南特: { kezhan: 'LA CIGOGNE', jiuguan: "L'ANCRE", tangjiu: 'VINS & SUCRE', yancang: 'SEL', buhang: 'DRAPS', tiejiang: 'FERS', muliao: 'BOIS', yaocai: 'DROGUISTE', zahuo: 'CARTES', chuanchang: 'CHANTIER' },
  鹿特丹: { kezhan: 'HET ANKER', jiuguan: 'DE BEER', liangjiu: 'WIJN & GRAAN', tongtie: 'KOPER & IJZER', muliao: 'HOUT', yancao: 'TABAK', buran: 'LAKEN', yanghuo: 'TEGELS' },
  米德尔堡: { kezhan: 'DE ZEEHOND', jiuguan: 'DE TON', jiuyan: 'WIJN & ZOUT', gongsi: 'V.O.C.', tiemu: 'IJZER & HOUT', yaoyan: 'DROGIST', yanghuo: 'GLAS' },
  波尔图: { kezhan: 'A GAIVOTA', jiuguan: 'O BARRIL', jiuku: 'VINHOS', tangliang: 'TRIGO & SAL', tiemu: 'FERRO', buhang: 'PANOS', chuantai: 'ESTALEIRO', yaoyan: 'TABACO', yanghuo: 'AZULEJOS' },
  丰沙尔: { kezhan: 'O DRAGOEIRO', jiuguan: 'A PIPA', jiucang: 'VINHOS', liangtang: 'TRIGO & SAL', chuanju: 'FERRAGENS', yancao: 'TABACO', yanghuo: 'AZULEJOS' },
  马拉加: { kezhan: 'LA GRANADA', jiuguan: 'LA PARRA', sihang: 'SEDAS', buzhuang: 'TELAS', jiuliang: 'VINOS & PASAS', tiemu: 'HIERRO', chuanchang: 'ATARAZANAS', yaoyan: 'BOTICA', yanghuo: 'AZULEJOS' },
  巴塞罗那: { kezhan: 'EL DRAC', jiuguan: 'LA BOTA', qiangpu: 'ARMES', tiemu: 'FERRO & FUSTA', 'chuanwu-1': 'DRASSANES', 'chuanwu-2': 'CALAFATS', buhang: 'DRAPS', jiuliang: 'VI & BLAT', yaoyan: 'APOTECARI' },
  马赛: { kezhan: 'LE DAUPHIN', jiuguan: 'LA TREILLE', jiuliang: 'VINS', sihang: 'SOIES', nifang: 'DRAPS', tiemu: 'FERS & BOIS', yaocai: 'DROGUISTE', yanghuo: 'SAVONS' },
  热那亚: { kezhan: 'LA LANTERNA', jiuguan: 'IL POLPO', rongfang: 'VELLUTI', buhang: 'SETE & PANNI', jiuliang: 'VINI & GRANO', tiemu: 'FERRO', yaohang: 'SPEZIALE', shanhu: 'CORALLI' },
  那不勒斯: { kezhan: 'LA SIRENA', jiuguan: 'IL FIASCO', sihang: 'SETE', buhang: 'PANNI', jiuliang: 'VINI & GRANO', tiemu: 'FERRAMENTA', zahuo: 'CORALLI' },
  扎达尔: { kezhan: 'CINQUE POZZI', jiuguan: 'IL FICO', yancang: 'SALE', jiuliang: 'VINI & GRANO', buhang: 'LANE & PANNI', daopu: 'SPADE' },
  科孚: { kezhan: "L'OLIVO", jiuguan: 'LA SPIANATA', jiucang: 'VINI', liangyan: 'GRANO & SALE', zahuo: 'PANNI' },
  阿勒颇: {
    kafei: 'KHAN COFFEE',
    kezhan: 'CARAVAN KHAN',
    sihan: 'SILK KHAN',
    zaofang: 'LAUREL SOAP',
    bushi: 'SOUQ',
    tiejiang: 'FORGE',
    yingguan: 'LEVANT CO.',
  },
  哥本哈根: { kezhan: 'SVANEN', jiuguan: 'ANKERET', liangtang: 'KORN & SUKKER', buhang: 'KLÆDE', tongtie: 'KOBBER & JERN', paochang: 'KANONER', muliao: 'TØMMER', hupo: 'RAV', yancao: 'TOBAK', jiaoyi: 'GLAS & URE' },
  卑尔根: { kezhan: 'TORSKEN', jiuguan: 'SYV FJELDE', liangyan: 'KORN & SALT', buyan: 'KLÆDE', tieqi: 'JERNKRAM', pimu: 'SKIND & TRÆ', yancao: 'TOBAK' },
  哥德堡: { kezhan: 'SILLEN', jiuguan: 'SJÖMANNEN', liangyan: 'SÄD & SALT', buhang: 'KLÄDE', tiecang: 'JÄRN', muliao: 'TRÄ & TJÄRA', zahuo: 'GLAS' },
  里加: { kezhan: 'ZUM KATER', jiuguan: 'ZUM MAST', liangcang: 'ROGGEN & SALZ', buhang: 'WOLLE & TUCH', tiepu: 'EISEN', pimu: 'HOLZ & FELLE' },
  柯尼斯堡: { kezhan: '7 BRÜCKEN', jiuguan: 'ZUM RABEN', liangcang: 'ROGGEN', buhang: 'WOLLE & TUCH', tietong: 'KUPFER & EISEN', muliao: 'HOLZ', hupo: 'BERNSTEIN' },
  阿姆斯特丹: {
    kezhan: '3 HERRINGS',
    jiuguan: 'HARBOR ALE',
    yinfang: 'ATLAS',
    zhubao: 'JEWELS',
    jiaoyi: 'BEURS',
    xiangliao: 'V.O.C.',
    guocheng: 'WAAG',
    qiangjiang: 'GUNSMITH',
  },
  威尼斯: {
    kezhan: 'WHITE LION',
    jiuguan: 'OSTERIA',
    jingfang: 'MURANO',
    bingchang: 'ARSENALE',
    dongfang: 'FONDACO',
    xingzheng: 'PROCURATIE',
    zhongbiao: 'OROLOGIO',
  },
  里斯本: {
    'estalagem-corpo-santo': 'CORPO SANTO',
    'taberna-do-rossio': 'ROSSIO',
    'taberna-do-cais': 'CAIS ALE',
    'casa-da-india': 'CASA INDIA',
    'loja-especiarias': 'AZULEJO',
    'casa-dos-pesos': 'WEIGH HOUSE',
  },
  君士坦丁堡: {
    kafeiguan: 'GALATA COFFEE',
    kezhan: 'STONE KHAN',
    ditan: 'CARPETS',
    maohang: 'SILK & WOOL',
    zhupao: 'TOPHANE',
    aiji: 'BAZAAR',
  },
  士麦那: { kezhan: 'VEZIR KHAN', kafeiguan: 'OLIVE COFFEE', sihang: 'RAW SILK', buhang: 'WOOLLENS', liangguo: 'GRAIN & FIGS', tiejiang: 'COPPER', yancao: 'TOBACCO', shangguan: 'FRANK STREET' },
  萨洛尼卡: { kezhan: 'TOWER KHAN', kafeiguan: 'MULBERRY', cunni: 'WOOLLENS', maohang: 'WOOL & SILK', liangshi: 'GRAIN & WINE', yancang: 'TOBACCO', zahuo: 'BEZISTAN' },
  摩卡: {
    kafeiguan: 'MOCHA COFFEE',
    kafei: 'MOCHA BEAN',
    kezhan: 'SEA GATE',
  },
  巴达维亚: {
    xiangliao: 'V.O.C. SPICE',
    kezhan: 'PALM INN',
    huaren: '瓷茶',
    yushi: 'FISH',
  },
  马尼拉: {
    balian: '丝铺',
    cihang: '瓷茶',
    chalou: '茶楼',
    'ba-7': 'TAILOR',
    'ba-9': 'SILVERSMITH',
  },
  加的斯: { aduana: 'INDIES' },
  埃尔米纳: { xiangya: 'IVORY & WOOD', zaochuan: 'CANOES' },
  萨尔瓦多: { zhubao: 'GOLDSMITH' },
  韦拉克鲁斯: { luopeng: 'MULES', zahuo: 'GALLEON GOODS' },
};

/** 货铺英文简词（按行当与主卖货物细分，克制简洁） */
function 货铺英词(货: readonly string[], 名: string): string {
  const 主 = 货[0] ?? '';
  const 行 = 铺行(货)[0];
  switch (行) {
    case '粮行':
      return 主 === '蔗糖' ? 'SUGAR' : 'GRAIN';
    case '布行':
      // 什么布都卖的写 CLOTH；店名就叫丝行，或者只卖一类的，才写细
      return /丝/.test(名) || 货.every((q) => /丝|绸|绣/.test(q)) ? 'SILK' : 货.every((q) => /毛|呢/.test(q)) ? 'WOOL' : 货.every((q) => /毯/.test(q)) ? 'CARPETS' : 'CLOTH';
    case '铁铺':
      return /铜/.test(主) ? 'COPPER' : /炮|枪|刀/.test(主) ? 'ARMS' : 'IRON';
    case '货栈':
      return 'TIMBER';
    case '香药行':
      return 主 === '水银' ? 'QUICKSILVER' : /靛|胭|漆/.test(主) ? 'DYE' : 'SPICE';
    case '茶烟行':
      return 主 === '咖啡' ? 'COFFEE' : 主 === '烟草' ? 'TOBACCO' : 'TEA';
    case '珠宝行':
      return 主 === '金砂' ? 'GOLD' : 主 === '琥珀' ? 'AMBER' : 主 === '红珊瑚' ? 'CORAL' : 主 === '象牙' ? 'IVORY' : 'JEWELS';
    case '百货行':
    default:
      return 'GOODS';
  }
}

/**
 * 3D 门脸招牌上的简短点缀文字（以当地人视角）：
 * - 汉字圈建筑（chinese / japanese，且排除出岛等外商馆）用 2–3 字本土汉字
 * - 其他港口一律用简洁英文/拉丁词，重点港有特色名，普通港简洁直白
 */
export function 牌文(
  b: { id: string; kind: string; name?: string; style?: string },
  城名: string,
  城: 城型,
  风: string,
): { 文: string; 汉: boolean } {
  const 特 = 特色牌[城名]?.[b.id];
  if (特) return { 文: 特, 汉: /[\u4e00-\u9fff]/.test(特) };

  const 是汉风 = ['chinese', 'japanese', 'korean', 'ryukyuan'].includes(风) && b.id !== 'chudao';
  if (是汉风) {
    const 短 = (b.name ?? '').replace(/（.*?）/g, '').slice(0, 3);
    return { 文: 短 || '铺', 汉: true };
  }

  const 名 = b.name ?? '';
  if (b.id === 城.栈 || b.kind === 'inn') {
    return { 文: 风 === 'ottoman' || 风 === 'arabian' ? 'KHAN' : 'INN', 汉: false };
  }
  if (b.kind === 'tavern') {
    return { 文: 名.includes('咖啡') ? 'COFFEE' : 名.includes('茶') ? 'TEA' : 'ALE', 汉: false };
  }
  const 货 = 城.铺[b.id];
  if (货?.length) return { 文: 货铺英词(货, 名), 汉: false };
  if (b.kind === 'shipyard') return { 文: 'SHIPYARD', 汉: false };
  if (b.kind === 'bank') return { 文: 'BANK', 汉: false };
  if (b.kind === 'warehouse') return { 文: 'WAREHOUSE', 汉: false };
  return { 文: 'SHOP', 汉: false };
}
