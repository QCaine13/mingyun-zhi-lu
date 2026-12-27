// 73 处 × 23 文化圈 × 8 行当 室内插画图册与立绘路由表（纯 Node 可导入，零 DOM 依赖）
import { 铺行, type 行名 } from '../行当.ts';
import type { 推演境 } from './类型.ts';

export type 文化区 =
  | 'fujian'
  | 'japanese'
  | 'ryukyuan'
  | 'korean'
  | 'indian'
  | 'london'
  | 'french'
  | 'dutch'
  | 'nordic'
  | 'iberian'
  | 'italian'
  | 'ottoman'
  | 'aleppo'
  | 'arabian'
  | 'americas'
  | 'seasia'
  | 'sahel'
  | 'benin'
  | 'angola'
  | 'newworld'
  | 'swahili'
  | 'egypt'
  | 'tunis'
  | 'malay';

export type 铺风 = 'ea' | 'eu-n' | 'eu-s' | 'isl' | 'ind' | 'amer' | 'sahel';
/** 最后三种没有通用的行当掌柜，每间铺子在 `指定画像` 里点名 */
export type 商系 = 'ea' | 'eu' | 'orient' | 'sahel' | 'angola' | 'swahili' | 'malay';

export interface 城风定 {
  区: 文化区;
  铺: 铺风;
  商: 商系;
}

export const 城图册: Record<string, 城风定> = {
  // 东亚
  泉州: { 区: 'fujian', 铺: 'ea', 商: 'ea' },
  福州: { 区: 'fujian', 铺: 'ea', 商: 'ea' },
  宁波: { 区: 'fujian', 铺: 'ea', 商: 'ea' },
  长崎: { 区: 'japanese', 铺: 'ea', 商: 'ea' },
  博多: { 区: 'japanese', 铺: 'ea', 商: 'ea' },
  大坂: { 区: 'japanese', 铺: 'ea', 商: 'ea' },
  台湾府: { 区: 'fujian', 铺: 'ea', 商: 'ea' },
  广州: { 区: 'fujian', 铺: 'ea', 商: 'ea' },
  苏州: { 区: 'fujian', 铺: 'ea', 商: 'ea' },
  天津: { 区: 'fujian', 铺: 'ea', 商: 'ea' },
  旅顺: { 区: 'fujian', 铺: 'ea', 商: 'ea' },
  鹿儿岛: { 区: 'japanese', 铺: 'ea', 商: 'ea' },
  江户: { 区: 'japanese', 铺: 'ea', 商: 'ea' },
  那霸: { 区: 'ryukyuan', 铺: 'ea', 商: 'ea' },
  釜山: { 区: 'korean', 铺: 'ea', 商: 'ea' },
  // 印度
  马德拉斯: { 区: 'indian', 铺: 'ind', 商: 'orient' },
  苏拉特: { 区: 'indian', 铺: 'ind', 商: 'orient' },
  // 英伦
  伦敦: { 区: 'london', 铺: 'eu-n', 商: 'eu' },
  布里斯托尔: { 区: 'london', 铺: 'eu-n', 商: 'eu' },
  利物浦: { 区: 'london', 铺: 'eu-n', 商: 'eu' },
  // 法兰西（马赛走地中海意式铺风，但官署与人物风格偏南欧法式）
  巴黎: { 区: 'french', 铺: 'eu-s', 商: 'eu' },
  南特: { 区: 'french', 铺: 'eu-s', 商: 'eu' },
  马赛: { 区: 'italian', 铺: 'eu-s', 商: 'eu' },
  // 荷兰
  阿姆斯特丹: { 区: 'dutch', 铺: 'eu-n', 商: 'eu' },
  鹿特丹: { 区: 'dutch', 铺: 'eu-n', 商: 'eu' },
  米德尔堡: { 区: 'dutch', 铺: 'eu-n', 商: 'eu' },
  // 北欧 / 波罗的海
  斯德哥尔摩: { 区: 'nordic', 铺: 'eu-n', 商: 'eu' },
  哥德堡: { 区: 'nordic', 铺: 'eu-n', 商: 'eu' },
  里加: { 区: 'nordic', 铺: 'eu-n', 商: 'eu' },
  但泽: { 区: 'nordic', 铺: 'eu-n', 商: 'eu' },
  柯尼斯堡: { 区: 'nordic', 铺: 'eu-n', 商: 'eu' },
  哥本哈根: { 区: 'nordic', 铺: 'eu-n', 商: 'eu' },
  卑尔根: { 区: 'nordic', 铺: 'eu-n', 商: 'eu' },
  // 伊比利亚
  里斯本: { 区: 'iberian', 铺: 'eu-s', 商: 'eu' },
  波尔图: { 区: 'iberian', 铺: 'eu-s', 商: 'eu' },
  丰沙尔: { 区: 'iberian', 铺: 'eu-s', 商: 'eu' },
  加的斯: { 区: 'iberian', 铺: 'eu-s', 商: 'eu' },
  马拉加: { 区: 'iberian', 铺: 'eu-s', 商: 'eu' },
  巴塞罗那: { 区: 'iberian', 铺: 'eu-s', 商: 'eu' },
  // 意大利与亚得里亚海
  里窝那: { 区: 'italian', 铺: 'eu-s', 商: 'eu' },
  热那亚: { 区: 'italian', 铺: 'eu-s', 商: 'eu' },
  那不勒斯: { 区: 'italian', 铺: 'eu-s', 商: 'eu' },
  威尼斯: { 区: 'italian', 铺: 'eu-s', 商: 'eu' },
  扎达尔: { 区: 'italian', 铺: 'eu-s', 商: 'eu' },
  科孚: { 区: 'italian', 铺: 'eu-s', 商: 'eu' },
  // 奥斯曼
  君士坦丁堡: { 区: 'ottoman', 铺: 'isl', 商: 'orient' },
  士麦那: { 区: 'ottoman', 铺: 'isl', 商: 'orient' },
  萨洛尼卡: { 区: 'ottoman', 铺: 'isl', 商: 'orient' },
  // 叙利亚与红海-阿曼阿拉伯
  阿勒颇: { 区: 'aleppo', 铺: 'isl', 商: 'orient' },
  摩卡: { 区: 'arabian', 铺: 'isl', 商: 'orient' },
  马斯喀特: { 区: 'arabian', 铺: 'isl', 商: 'orient' },
  // 南洋
  巴达维亚: { 区: 'seasia', 铺: 'ind', 商: 'eu' },
  马尼拉: { 区: 'seasia', 铺: 'ind', 商: 'eu' },
  // 西非
  埃尔米纳: { 区: 'sahel', 铺: 'sahel', 商: 'sahel' },
  // 美洲新大陆
  萨尔瓦多: { 区: 'americas', 铺: 'amer', 商: 'eu' },
  哈瓦那: { 区: 'americas', 铺: 'amer', 商: 'eu' },
  韦拉克鲁斯: { 区: 'americas', 铺: 'amer', 商: 'eu' },
  利马: { 区: 'americas', 铺: 'amer', 商: 'eu' },
  卡塔赫纳: { 区: 'americas', 铺: 'amer', 商: 'eu' },
  阿卡普尔科: { 区: 'americas', 铺: 'amer', 商: 'eu' },
  累西腓: { 区: 'americas', 铺: 'amer', 商: 'eu' },
  里约热内卢: { 区: 'americas', 铺: 'amer', 商: 'eu' },
  // 英属北美
  波士顿: { 区: 'newworld', 铺: 'eu-n', 商: 'eu' },
  纽约: { 区: 'newworld', 铺: 'eu-n', 商: 'eu' },
  查尔斯顿: { 区: 'newworld', 铺: 'eu-n', 商: 'eu' },
  // 几内亚湾、安哥拉、好望角
  维达: { 区: 'benin', 铺: 'sahel', 商: 'sahel' },
  罗安达: { 区: 'angola', 铺: 'sahel', 商: 'angola' },
  开普敦: { 区: 'dutch', 铺: 'eu-n', 商: 'eu' },
  // 东非和北非
  蒙巴萨: { 区: 'swahili', 铺: 'isl', 商: 'swahili' },
  桑给巴尔: { 区: 'swahili', 铺: 'isl', 商: 'swahili' },
  开罗: { 区: 'egypt', 铺: 'isl', 商: 'orient' },
  突尼斯: { 区: 'tunis', 铺: 'isl', 商: 'orient' },
  // 澳洲北岸的海参营地
  达尔文: { 区: 'malay', 铺: 'ind', 商: 'malay' },
};

const 行键表: Record<行名, 'liang' | 'bu' | 'tie' | 'huo' | 'xiang' | 'chayan' | 'zhubao' | 'baihuo'> = {
  粮行: 'liang',
  布行: 'bu',
  铁铺: 'tie',
  货栈: 'huo',
  香药行: 'xiang',
  茶烟行: 'chayan',
  珠宝行: 'zhubao',
  百货行: 'baihuo',
};

const 通用铺系: Record<铺风, 'ea' | 'eu-n' | 'eu-s' | 'isl' | 'ind' | 'amer'> = {
  ea: 'ea',
  'eu-n': 'eu-n',
  'eu-s': 'eu-s',
  isl: 'isl',
  ind: 'ind',
  amer: 'amer',
  sahel: 'ind',
};

function 行铺背景(铺: 铺风, 行: 行名, 城: string, 楼id: string): string {
  // 保留泉州茶庄与阿勒颇布市等精品原图
  if (城 === '泉州' && 楼id === 'chazhuang') return 'interiors/fujian/shop.webp';
  if (城 === '阿勒颇' && (楼id === 'bushi' || 楼id === 'sichou')) return 'interiors/aleppo/shop.webp';
  if (城 === '伦敦' && 行 === '布行' && 楼id === 'buhang') return 'interiors/london/shop.webp';

  // 罗安达临海的瓦顶铺子跟对岸巴西一个样：红木、皮子、花砖
  if (城 === '罗安达' && 楼id === 'pimu') return 'interiors/shops/amer/huo.webp';
  if (城 === '罗安达' && 楼id === 'zahuo') return 'interiors/shops/amer/baihuo.webp';
  if (铺 === 'sahel') {
    if (行 === '珠宝行') return 'interiors/sahel/shop-gold.webp';
    if (行 === '铁铺') return 'interiors/sahel/shop-forge.webp';
    return 'interiors/sahel/shop-market.webp';
  }
  const 键 = 行键表[行];
  return `interiors/shops/${通用铺系[铺]}/${键}.webp`;
}

function 猜行(境: 推演境): 行名 | undefined {
  if (境.货架.length > 0) return 铺行(境.货架)[0];
  const 名 = 境.楼.name || '';
  if (/铁|铜|枪|炮|刀|锻/.test(名)) return '铁铺';
  if (/粮|米|糖|盐|酒|鱼|果/.test(名)) return '粮行';
  if (/丝|绸|布|呢|棉|绒|毯|裁缝/.test(名)) return '布行';
  if (/木|焦油|煤|皮|绳|缆/.test(名)) return '货栈';
  if (/香|药|靛|胭脂|水银|皂/.test(名)) return '香药行';
  if (/茶|咖啡|烟/.test(名)) return '茶烟行';
  if (/珠|宝|金|银|珊瑚|琥珀|象牙/.test(名)) return '珠宝行';
  if (/瓷|漆|镜|钟|玻璃|花砖|洋货|杂货/.test(名)) return '百货行';
  return undefined;
}

function 是东正教(城: string, 名: string): boolean {
  return (城 === '科孚' && /教堂/.test(名)) || /希腊人的圣乔治|圣福蒂尼/.test(名);
}

function 是华人飞地(城: string, 楼id: string, 名: string): boolean {
  return (
    (城 === '巴达维亚' && (楼id === 'guanyin' || 楼id === 'huaren')) ||
    (城 === '马尼拉' && /八连|丝绸街茶楼/.test(名)) ||
    (城 === '长崎' && (楼id === 'tangren' || 楼id === 'tushen'))
  );
}

type 屋种 = 'tavern' | 'inn' | 'shipyard' | 'guild' | 'temple' | 'bank';

/** 新地方的屋子还没画，先借最像的一间。画好一张，图放进 public/interiors/<区>/，这里删掉那一条就换上 */
const 借屋: Partial<Record<文化区, Partial<Record<屋种, string>>>> = {
  newworld: { inn: 'london/inn', bank: 'london/bank' },
  benin: { tavern: 'sahel/tavern', inn: 'sahel/inn', shipyard: 'sahel/shipyard', bank: 'sahel/shop-gold' },
  angola: { tavern: 'sahel/tavern', inn: 'sahel/inn', shipyard: 'sahel/shipyard', guild: 'iberian/guild', temple: 'iberian/temple', bank: 'iberian/bank' },
  swahili: { inn: 'swahili/tavern', bank: 'arabian/bank' },
  egypt: { guild: 'ottoman/guild', bank: 'arabian/bank' },
  tunis: { tavern: 'arabian/mocha-coffee', inn: 'aleppo/inn', shipyard: 'arabian/omani-shipyard', guild: 'ottoman/guild', bank: 'arabian/bank' },
  malay: { inn: 'malay/tavern', bank: 'malay/guild' },
  // 那霸没有钱庄；釜山没有这几样门，只有倭馆里的东向寺，那是对马人的日本寺
  ryukyuan: { bank: 'japanese/bank' },
  korean: { shipyard: 'fujian/shipyard', guild: 'fujian/guild', temple: 'japanese/buddhist', bank: 'fujian/bank' },
};
/** 这几处的清真寺有自己的样子，不借土耳其人的 */
const 自家清真寺 = new Set<文化区>(['swahili', 'egypt', 'tunis', 'malay']);

function 文化背景(区: 文化区, 种: 屋种): string {
  const 借 = 借屋[区]?.[种];
  if (借) return `interiors/${借}.webp`;
  if (区 === 'arabian') {
    if (种 === 'tavern') return 'interiors/arabian/mocha-coffee.webp';
    if (种 === 'shipyard') return 'interiors/arabian/omani-shipyard.webp';
    if (种 === 'bank') return 'interiors/arabian/bank.webp';
    return `interiors/aleppo/${种}.webp`;
  }
  if (区 === 'london' && 种 === 'bank') return 'interiors/london/bank.webp';
  if (区 === 'fujian' && 种 === 'bank') return 'interiors/fujian/bank.webp';
  if (种 === 'bank' && (区 === 'nordic' || 区 === 'ottoman' || 区 === 'seasia' || 区 === 'americas' || 区 === 'sahel' || 区 === 'aleppo' || 区 === 'italian')) {
    if (区 === 'nordic' || 区 === 'seasia') return 'interiors/dutch/bank.webp';
    if (区 === 'americas') return 'interiors/iberian/bank.webp';
    if (区 === 'italian') return 'interiors/french/bank.webp';
    if (区 === 'ottoman' || 区 === 'aleppo') return 'interiors/arabian/bank.webp';
    if (区 === 'sahel') return 'interiors/sahel/shop-gold.webp';
  }
  return `interiors/${区}/${种}.webp`;
}

function 文化立绘(区: 文化区, 种: 'shop' | 'tavern' | 'inn' | 'shipyard' | 'guild' | 'temple'): string {
  if (区 === 'arabian') return `interiors/aleppo/npc-${种}.webp`;
  if (区 === 'seasia' && (种 === 'shipyard' || 种 === 'guild' || 种 === 'temple')) {
    return `interiors/iberian/npc-${种}.webp`;
  }
  return `interiors/${区}/npc-${种}.webp`;
}

/** 同一座城有几家同行当的铺子共用一张画，后几家换个角度看；给哪家单独画了新图，就删掉它那一行 */
export const 换角度: Record<string, 1 | 2> = {
  '布里斯托尔/qiangpu': 1,
  '巴黎/yanghuo': 1,
  '南特/yancang': 1,
  '马赛/nifang': 1,
  '米德尔堡/gongsi': 1,
  '斯德哥尔摩/tiecheng': 1,
  '哥本哈根/paochang': 1,
  '里斯本/loja-especiarias': 1,
  '波尔图/jiuku': 1,
  '丰沙尔/jiucang': 1,
  '加的斯/almacen-2': 1,
  '马拉加/buzhuang': 1,
  '巴塞罗那/tiemu': 1,
  '热那亚/buhang': 1,
  '那不勒斯/buhang': 1,
  '扎达尔/jiuliang': 1,
  '科孚/liangyan': 1,
  '君士坦丁堡/maohang': 1,
  '士麦那/buhang': 1,
  '萨洛尼卡/cunni': 1,
  '苏拉特/dianlan': 1,
  '巴达维亚/tanghang': 1,
  '长崎/tongcang': 1,
  '宁波/buzhuang': 1,
  '博多/simian': 1,
  '大坂/tiepao': 1,
  '鹿儿岛/mitang': 1,
  '江户/yanpu': 1,
  '台湾府/miyan': 1,
  '苏州/xiufang': 1,
  '天津/yanhao': 1,
  '埃尔米纳/zahuo': 1,
  '埃尔米纳/xiangya': 2,
  '萨尔瓦多/liangshi': 1,
  '哈瓦那/liangshi': 1,
  '韦拉克鲁斯/shuiyin': 1,
  '开罗/hanhali': 1,
  '达尔文/mipeng': 1,
  '维达/liangyan': 1,
  '维达/yancao': 2,
  '利马/liangshi': 1,
  '罗安达/liangjiu': 1,
  '开普敦/caiyuan': 1,
  '波士顿/pihuo': 1,
  '累西腓/liangjiu': 1,
  '纽约/jiuyan': 1,
};

/** 单独给这一扇门画的屋子：那霸、釜山的铺子不借福建、日本的铺面 */
const 指定背景: Record<string, string> = {
  '广州/huaisheng': 'fujian/mosque',
  '鹿儿岛/liuqiuguan': 'ryukyuan/guild', // 和那霸的亲见世合用
  '那霸/hongxing': 'ryukyuan/cloth',
  '那霸/heitang': 'ryukyuan/sugar',
  '那霸/miyan': 'ryukyuan/grain',
  '那霸/tanghuo': 'ryukyuan/curios',
  '那霸/tiemu': 'ryukyuan/forge',
  '那霸/yuwucheng': 'ryukyuan/warehouse',
  '釜山/kaishi': 'korean/market',
  '釜山/mianbu': 'korean/cloth',
  '釜山/sihang': 'korean/silk',
  '釜山/migu': 'korean/grain',
  '釜山/piwu': 'korean/warehouse',
};

/** 解析建筑专属手绘背景 WebP 路径；未知虚构测试城返回 null 供回退像素生成 */
export function 解析图册背景(境: 推演境): string | null {
  const 原始 = 解析目标背景(境);
  return 原始 ? 落盘图(原始) : null;
}

function 解析目标背景(境: 推演境): string | null {
  const 城定 = 城图册[境.城];
  if (!城定) return null;
  const { 区, 铺 } = 城定;
  const 名 = 境.楼.name || '';
  const id = 境.楼.id;

  const 专 = 指定背景[`${境.城}/${id}`];
  if (专) return `interiors/${专}.webp`;

  // 1. 跨文化飞地与特殊地标优先匹配
  if (境.城 === '伦敦' && id === 'coffee') return 'interiors/london/coffee.webp';
  if (境.城 === '巴黎' && /普罗科普|咖啡/.test(名)) return 'interiors/french/coffee.webp';
  if (境.城 === '突尼斯' && id === 'hongmao') return 'interiors/tunis/chechia.webp';
  if (区 === 'japanese' && /茶屋/.test(名)) return 'interiors/japanese/teahouse.webp';
  if (区 === 'japanese' && /寺/.test(名)) return 'interiors/japanese/buddhist.webp';
  if (境.城 === '马尼拉' && /茶楼/.test(名)) return 'interiors/fujian/teahouse.webp';
  if (境.城 === '巴达维亚' && id === 'guanyin') return 'interiors/fujian/temple.webp';
  if (境.城 === '长崎' && id === 'tushen') return 'interiors/fujian/temple.webp';
  if (境.城 === '巴达维亚' && id === 'huaren') return 'interiors/shops/ea/baihuo.webp';
  if (境.城 === '马尼拉' && id === 'balian') return 'interiors/shops/ea/bu.webp';
  if (境.城 === '马尼拉' && id === 'cihang') return 'interiors/shops/ea/baihuo.webp';
  if (境.城 === '马尼拉' && id === 'huiguan') return 'interiors/fujian/guild.webp';
  if (境.城 === '长崎' && id === 'tangren') return 'interiors/fujian/guild.webp';
  if (境.城 === '长崎' && (id === 'chudao' || id === 'lan-4')) return 'interiors/shops/eu-n/baihuo.webp';
  if (境.城 === '巴达维亚' && id === 'jiaotang') return 'interiors/dutch/temple.webp';
  if (境.城 === '埃尔米纳' && id === 'baolei') return 'interiors/shops/eu-n/bu.webp';
  if (境.城 === '威尼斯' && id === 'dongfang') return 'interiors/ottoman/guild.webp';
  if (境.城 === '里窝那' && /犹太会堂/.test(名)) return 'interiors/italian/synagogue.webp';
  if (是东正教(境.城, 名)) return 'interiors/italian/orthodox.webp';
  if (/清真寺|怀圣寺/.test(名)) {
    if (自家清真寺.has(区)) return 文化背景(区, 'temple');
    if (区 === 'arabian' || 区 === 'aleppo') return 'interiors/aleppo/temple.webp';
    return 'interiors/ottoman/temple.webp';
  }
  if (/印度庙|湿婆/.test(名)) return 'interiors/indian/temple.webp';
  if (/英国商馆|英国领事馆/.test(名)) return 'interiors/london/guild.webp';
  if (/荷兰商馆|荷兰领事馆|荷兰商站/.test(名)) return 'interiors/dutch/guild.webp';
  if (/法国领事馆/.test(名)) return 'interiors/french/guild.webp';
  if (/那不勒斯/.test(境.城) && id === 'jiaotang') return 'interiors/iberian/temple.webp';

  // 2. 机构功能与作坊型官署分流
  if (境.功能 === '钱庄') return 文化背景(区, 'bank');
  if (境.功能 === '船厂') return 文化背景(区, 'shipyard');
  if (境.功能 === '酒馆') {
    if (区 === 'fujian' && /茶/.test(名)) return 'interiors/fujian/teahouse.webp';
    if (区 === 'arabian' && /咖啡/.test(名)) return 'interiors/arabian/mocha-coffee.webp';
    return 文化背景(区, 'tavern');
  }
  if (境.功能 === '客栈') return 文化背景(区, 'inn');
  if (境.功能 === '庙堂') return 文化背景(区, 'temple');
  if (境.功能 === '官署') {
    if (境.货架.length > 0 && /铁|枪|铸炮|黄铜|铜铁/.test(名)) {
      return 行铺背景(铺, '铁铺', 境.城, id);
    }
    if (境.货架.length > 0 && /烟草|洋货|布业|商馆|印度行/.test(名)) {
      const h = 猜行(境);
      if (h) return 行铺背景(铺, h, 境.城, id);
    }
    return 文化背景(区, 'guild');
  }

  // 3. 商铺与货栈按八行当精确路由
  const 主行 = 猜行(境);
  if (主行) return 行铺背景(铺, 主行, 境.城, id);
  if (境.功能 === '货栈') return 行铺背景(铺, '货栈', 境.城, id);
  return 行铺背景(铺, '百货行', 境.城, id);
}

/** 本地有画像的几处：行当专像没画出来以前，先用当地自己的机构人像 */
const 本地人像: Partial<Record<文化区, 'fujian' | 'london' | 'aleppo'>> = {
  fujian: 'fujian',
  london: 'london',
  aleppo: 'aleppo',
  arabian: 'aleppo',
};

/**
 * 解析常驻人物的手绘立绘；没有合当地长相的画像就返回 null，由像素引擎按地区生成。
 * 宁可用像素像，也不拿别处的人来顶。
 */
export function 解析图册立绘(境: 推演境, 主行?: 行名): string | null {
  const 目标 = 解析目标立绘(境, 主行);
  // 朝鲜、琉球的掌柜都点了名；以后新添的铺子没点名，也不拿汉人掌柜的脸顶
  if (目标?.includes('/trade/') && ['korean', 'ryukyuan'].includes(城图册[境.城]!.区)) return null;
  if (!目标 || 人像已画(目标)) return 目标;
  const 职 = /^interiors\/npcs\/trade\/[a-z]+-([a-z]+)\.webp$/.exec(目标)?.[1];
  const 区 = 城图册[境.城]!.区;
  const 华人 = 是华人飞地(境.城, 境.楼.id, 境.楼.name || '') || (区 === 'seasia' && 目标.includes('/trade/ea-'));
  const 本地 = 华人 ? 'fujian' : 本地人像[区];
  if (!职 || !本地) return null;
  // 摩卡、马斯喀特的账房是印度来的巴尼亚人，不用阿勒颇人的脸
  if (职 === 'banker' && 区 === 'arabian') return null;
  const 角 = 职 === 'blacksmith' ? 'shipyard' : 职 === 'banker' || 职 === 'jeweler' ? 'guild' : 'shop';
  return `interiors/${本地}/npc-${角}.webp`;
}

/** 一个人管几间屋，或是人在外乡开铺，或是画里的人手上拿着自家的货，按行当分会分错脸的，在这里指定 */
const 指定画像: Record<string, string> = {
  '巴达维亚/tanghang': 'interiors/npcs/trade/ea-grain.webp',
  '马尼拉/ba-7': 'interiors/npcs/trade/ea-cloth.webp',
  '马尼拉/ba-9': 'interiors/npcs/trade/ea-cloth.webp',
  '斯德哥尔摩/zhupao': 'interiors/nordic/npc-guild.webp',
  '但泽/diaocang': 'interiors/npcs/trade/eu-grain.webp',
  '韦拉克鲁斯/shuiyin': 'interiors/npcs/trade/eu-warehouse.webp',
  // 新英格兰的铁器铺主：一把船钉，一杆提秤
  '纽约/tiepu': 'interiors/newworld/npc-shop.webp',
  '查尔斯顿/tieqi': 'interiors/newworld/npc-shop.webp',
  // 象牙和金砂
  '罗安达/xiangya': 'interiors/angola/npc-shop.webp',
  '蒙巴萨/xiangya': 'interiors/swahili/npc-shop.webp',
  '桑给巴尔/xiangya': 'interiors/swahili/npc-shop.webp',
  // 坎贝湾来的布商，手里是印花木版
  '蒙巴萨/bupu': 'interiors/indian/npc-shop.webp',
  '开罗/kafei': 'interiors/egypt/npc-shop.webp',
  '突尼斯/shanhu': 'interiors/tunis/npc-shop.webp',
  '达尔文/tiebu': 'interiors/malay/npc-shop.webp',
  // 营地没有酒馆，管火塘的娘子守着米糖棚
  '达尔文/mipeng': 'interiors/malay/npc-tavern.webp',
  '达尔文/ciyan': 'interiors/malay/npc-curios.webp',
  '达尔文/haishen': 'interiors/malay/npc-trepang.webp',
  '达尔文/beike': 'interiors/malay/npc-pearl.webp',
  '罗安达/yanyan': 'interiors/angola/npc-salt.webp',
  '罗安达/zahuo': 'interiors/angola/npc-curios.webp',
  '罗安达/liangjiu': 'interiors/angola/npc-grain.webp',
  '罗安达/qianzhuang': 'interiors/angola/npc-bank.webp',
  '罗安达/pimu': 'interiors/angola/npc-hides.webp',
  '罗安达/huocang': 'interiors/angola/npc-wharf.webp',
  // 蒙巴萨、桑给巴尔同一片海岸，同行当的两家共用一张
  '蒙巴萨/jintie': 'interiors/swahili/npc-forge.webp',
  '蒙巴萨/xiangka': 'interiors/swahili/npc-spice.webp',
  '桑给巴尔/kadian': 'interiors/swahili/npc-spice.webp',
  '蒙巴萨/liangtang': 'interiors/swahili/npc-grain.webp',
  '桑给巴尔/daotang': 'interiors/swahili/npc-grain.webp',
  '蒙巴萨/hongshu': 'interiors/swahili/npc-poles.webp',
  '桑给巴尔/ganbu': 'interiors/swahili/npc-poles.webp',
  '桑给巴尔/shuzhi': 'interiors/swahili/npc-resin.webp',
  '开罗/yinhua': 'interiors/egypt/npc-printer.webp',
  '开罗/hanhali': 'interiors/egypt/npc-cloth.webp',
  '开罗/zaofang': 'interiors/egypt/npc-soap.webp',
  '突尼斯/hongmao': 'interiors/tunis/npc-chechia.webp',
  '突尼斯/simao': 'interiors/tunis/npc-silk.webp',
  // 安第斯山里来的酒娘，卖的是玉米酒；别的美洲酒馆是另一位
  '利马/qiqia': 'interiors/americas/npc-chicha.webp',
  '那霸/hongxing': 'interiors/ryukyuan/npc-cloth.webp',
  '那霸/heitang': 'interiors/ryukyuan/npc-sugar.webp',
  '那霸/miyan': 'interiors/ryukyuan/npc-grain.webp',
  '那霸/tanghuo': 'interiors/ryukyuan/npc-curios.webp',
  '那霸/tiemu': 'interiors/ryukyuan/npc-forge.webp',
  '那霸/yuwucheng': 'interiors/ryukyuan/npc-warehouse.webp',
  // 常驻萨摩的琉球官员
  '鹿儿岛/liuqiuguan': 'interiors/ryukyuan/npc-envoy.webp',
  '釜山/kaishi': 'interiors/korean/npc-forge.webp',
  '釜山/piwu': 'interiors/korean/npc-warehouse.webp',
  '釜山/mianbu': 'interiors/korean/npc-cloth.webp',
  '釜山/sihang': 'interiors/korean/npc-silk.webp',
  '釜山/migu': 'interiors/korean/npc-grain.webp',
  // 怀圣寺的教长是广州本地的回回，不是土耳其人
  '广州/huaisheng': 'interiors/fujian/npc-imam.webp',
};
/** 这几处的掌柜手里都拿着自己那行的货，上面一间间点了名；以后新添的铺子没点名就用像素像，不让一个人顶几家 */
const 掌柜要点名 = new Set<文化区>(['angola', 'swahili', 'egypt', 'tunis', 'malay']);

function 解析目标立绘(境: 推演境, 主行?: 行名): string | null {
  const 城定 = 城图册[境.城];
  if (!城定) return null;
  const { 区, 商 } = 城定;
  const 名 = 境.楼.name || '';
  const id = 境.楼.id;

  // 1. 跨文化飞地人物优先
  if (境.城 === '釜山' && id === 'dongxiang') return 'interiors/japanese/npc-monk.webp';
  const 指定 = 指定画像[`${境.城}/${id}`];
  if (指定) return 指定;
  if (是东正教(境.城, 名)) return 'interiors/italian/npc-orthodox.webp';
  if (/犹太会堂/.test(名)) return 'interiors/italian/npc-rabbi.webp';
  if (区 === 'japanese' && /寺/.test(名)) return 'interiors/japanese/npc-monk.webp';
  if (是华人飞地(境.城, id, 名)) {
    if (境.功能 === '庙堂') return 'interiors/fujian/npc-temple.webp';
    if (境.功能 === '酒馆') return 'interiors/fujian/npc-tavern.webp';
    if (境.功能 === '官署') return 'interiors/fujian/npc-guild.webp';
    return 主行 === '布行' ? 'interiors/npcs/trade/ea-cloth.webp' : 'interiors/fujian/npc-shop.webp';
  }
  if (境.城 === '长崎' && (id === 'chudao' || id === 'lan-4')) return 'interiors/dutch/npc-shop.webp';
  // 日本三座城的铺子是日本人开的，不用唐人掌柜的脸：米、铜、刀、木炭几处用藏番，别的用番头
  if (区 === 'japanese' && !['酒馆', '客栈', '庙堂', '官署', '船厂'].includes(境.功能)) {
    return `interiors/japanese/npc-${主行 === '粮行' || 主行 === '铁铺' || 主行 === '货栈' ? 'worker' : 'shop'}.webp`;
  }
  if (境.城 === '埃尔米纳' && id === 'baolei') return 'interiors/dutch/npc-shop.webp';
  if (境.城 === '巴达维亚' && id === 'jiaotang') return 'interiors/dutch/npc-temple.webp';
  if (境.城 === '威尼斯' && id === 'dongfang') return 'interiors/ottoman/npc-guild.webp';
  if (/英国商馆|英国领事馆/.test(名)) return 'interiors/london/npc-guild.webp';
  // 别处的荷兰、法国馆舍里管事的是当地人，用当地的脸；巴达维亚的官和船匠才是荷兰人
  if (境.城 === '巴达维亚' && 境.功能 === '官署') return 'interiors/dutch/npc-guild.webp';
  if (境.城 === '巴达维亚' && 境.功能 === '船厂') return 'interiors/dutch/npc-shipyard.webp';
  if (/清真寺|怀圣寺/.test(名)) {
    if (自家清真寺.has(区)) return 文化立绘(区, 'temple');
    if (区 === 'arabian' || 区 === 'aleppo') return 'interiors/aleppo/npc-temple.webp';
    return 'interiors/ottoman/npc-temple.webp';
  }
  if (/印度庙|湿婆/.test(名)) return 'interiors/indian/npc-temple.webp';

  // 2. 西非专属人物（确保绝不混用欧亚面孔）
  if (商 === 'sahel') {
    // 维达的头人、守庙人、数贝壳的人另有打扮，不穿黄金海岸的花布
    if (区 === 'benin' && (境.功能 === '官署' || 境.功能 === '庙堂' || 境.功能 === '钱庄')) return 文化立绘(区, 境.功能 === '庙堂' ? 'temple' : 'guild');
    if (境.功能 === '酒馆') return 'interiors/sahel/npc-tavern.webp';
    if (境.功能 === '客栈') return 'interiors/sahel/npc-inn.webp';
    if (境.功能 === '船厂') return 'interiors/sahel/npc-shipyard.webp';
    if (境.功能 === '官署') return 'interiors/sahel/npc-guild.webp';
    if (境.功能 === '庙堂') return 'interiors/sahel/npc-temple.webp';
    if (境.功能 === '钱庄' || 主行 === '珠宝行') return 'interiors/sahel/npc-shop.webp';
    if (主行 === '铁铺') return 'interiors/sahel/npc-forge.webp';
    if (主行 === '货栈' || 境.功能 === '货栈') return 'interiors/sahel/npc-warehouse.webp';
    return 'interiors/sahel/npc-market.webp';
  }

  // 3. 机构角色
  if (境.功能 === '酒馆') return 文化立绘(区, 'tavern');
  if (境.功能 === '客栈') return 文化立绘(区, 'inn');
  if (境.功能 === '船厂') return 文化立绘(区, 'shipyard');
  if (境.功能 === '庙堂') return 文化立绘(区, 'temple');
  if (境.功能 === '钱庄') return `interiors/npcs/trade/${商}-banker.webp`;
  if (境.功能 === '官署') {
    if (境.货架.length > 0 && /铁|枪|铸炮|黄铜|铜铁/.test(名)) {
      return `interiors/npcs/trade/${商}-blacksmith.webp`;
    }
    return 文化立绘(区, 'guild');
  }

  // 4. 商铺与货栈按行当配专职掌柜立绘
  const 行 = 主行 ?? 猜行(境);
  if (行 === '铁铺') return `interiors/npcs/trade/${商}-blacksmith.webp`;
  if (行 === '粮行') return `interiors/npcs/trade/${商}-grain.webp`;
  if (行 === '香药行') return `interiors/npcs/trade/${商}-apothecary.webp`;
  if (行 === '珠宝行') return `interiors/npcs/trade/${商}-jeweler.webp`;
  if (行 === '货栈' || (境.功能 === '货栈' && !行)) return `interiors/npcs/trade/${商}-warehouse.webp`;
  if (行 === '布行' && 商 === 'ea') return 'interiors/npcs/trade/ea-cloth.webp';
  if (行 === '百货行' && (商 === 'eu' || 商 === 'ea')) return `interiors/npcs/trade/${商}-curios.webp`;
  if (掌柜要点名.has(区)) return null;
  // 北美的布商、烟草商是英国来的，用伦敦那位带账本的；自家那位是卖铁器的
  if (区 === 'newworld') return 'interiors/london/npc-shop.webp';
  return 文化立绘(区, 'shop');
}

// ── 待补图安全回退映射（二期生图补齐后从本表移除对应项即可） ──
const 待补映射: Record<string, string> = {
  // 这两种铺子现在没有门会用到，先借相近的图
  'interiors/shops/ea/chayan.webp': 'interiors/fujian/shop.webp',
  'interiors/shops/amer/tie.webp': 'interiors/shops/eu-s/tie.webp',
};

/** 已经画好的人像。每补一张：图放进 public/，路径加到这里，对应的掌柜或重要人物就自动换上、登场 */
export const 已画人像: ReadonlySet<string> = new Set([
  ...['fujian', 'london', 'aleppo'].flatMap((区) =>
    ['shop', 'tavern', 'inn', 'shipyard', 'guild', 'temple'].map((角) => `interiors/${区}/npc-${角}.webp`),
  ),
  ...['shop', 'tavern', 'inn', 'guild', 'temple', 'monk', 'worker'].map((角) => `interiors/japanese/npc-${角}.webp`),
  ...['shop', 'tavern', 'inn', 'shipyard', 'guild', 'temple'].map((角) => `interiors/indian/npc-${角}.webp`),
  ...['shop', 'tavern', 'inn', 'shipyard', 'guild', 'temple'].map((角) => `interiors/french/npc-${角}.webp`),
  ...['shop', 'tavern', 'inn', 'shipyard', 'guild', 'temple'].map((角) => `interiors/dutch/npc-${角}.webp`),
  ...['shop', 'tavern', 'inn', 'shipyard', 'guild', 'temple'].map((角) => `interiors/nordic/npc-${角}.webp`),
  ...['shop', 'tavern', 'inn', 'shipyard', 'guild', 'temple'].map((角) => `interiors/iberian/npc-${角}.webp`),
  ...['shop', 'tavern', 'inn', 'shipyard', 'guild', 'temple', 'rabbi', 'orthodox'].map((角) => `interiors/italian/npc-${角}.webp`),
  ...['shop', 'tavern', 'inn', 'shipyard', 'guild', 'temple'].map((角) => `interiors/ottoman/npc-${角}.webp`),
  ...['shop', 'tavern', 'chicha', 'inn', 'shipyard', 'guild', 'temple'].map((角) => `interiors/americas/npc-${角}.webp`),
  ...['shop', 'tavern', 'inn', 'shipyard', 'guild', 'temple', 'forge', 'market', 'warehouse'].map((角) => `interiors/sahel/npc-${角}.webp`),
  ...['guild', 'temple'].map((角) => `interiors/benin/npc-${角}.webp`),
  ...['newworld', 'swahili', 'malay', 'egypt', 'tunis', 'angola'].flatMap((区) =>
    ['shop', 'tavern', 'inn', 'shipyard', 'guild', 'temple'].map((角) => `interiors/${区}/npc-${角}.webp`),
  ),
  ...Object.entries({
    fujian: ['imam'],
    ryukyuan: ['tavern', 'inn', 'shipyard', 'guild', 'temple', 'cloth', 'sugar', 'grain', 'curios', 'forge', 'warehouse', 'envoy'],
    korean: ['tavern', 'inn', 'forge', 'warehouse', 'cloth', 'silk', 'grain'],
    angola: ['salt', 'curios', 'grain', 'bank', 'hides', 'wharf'],
    swahili: ['forge', 'spice', 'grain', 'poles', 'resin'],
    egypt: ['printer', 'cloth', 'soap'],
    tunis: ['chechia', 'silk'],
    malay: ['curios', 'trepang', 'pearl'],
  }).flatMap(([区, 们]) => 们.map((角) => `interiors/${区}/npc-${角}.webp`)),
  ...['shop', 'inn'].map((角) => `interiors/seasia/npc-${角}.webp`),
  ...['eu-grain', 'eu-blacksmith', 'eu-warehouse', 'eu-curios', 'eu-apothecary', 'eu-jeweler', 'eu-banker', 'orient-grain', 'orient-blacksmith', 'orient-apothecary', 'orient-jeweler', 'orient-warehouse',
    'ea-banker', 'ea-blacksmith', 'ea-grain', 'ea-apothecary', 'ea-warehouse', 'ea-cloth', 'ea-curios'].map(
    (行) => `interiors/npcs/trade/${行}.webp`,
  ),
  ...['chen-sanye', 'lorenzo', 'vanderbeek', 'marco', 'hassan', 'kwame', 'catalina', 'sigurd', 'yoshio', 'xu-apo', 'xu-tiansong'].map((名) => `interiors/npcs/${名}.webp`),
]);

export const 人像已画 = (址: string): boolean => 已画人像.has(址);

/** 将尚未生成的背景图路径回退到已落盘的最贴合手绘 WebP（零 404）；人像不走这里 */
export function 落盘图(址: string): string {
  return 待补映射[址] ?? 址;
}

/** 汇总图册可能引用的全部已落盘 WebP 资源路径，供测试全量校验存在性 */
export function 收集图册资源(): string[] {
  const 集 = new Set<string>();
  const 文化目录 = [
    'japanese', 'indian', 'french', 'dutch', 'nordic',
    'iberian', 'italian', 'ottoman', 'americas', 'sahel',
  ];
  for (const c of 文化目录) {
    for (const f of ['tavern', 'inn', 'shipyard', 'guild', 'temple']) {
      集.add(落盘图(`interiors/${c}/${f}.webp`));
    }
  }
  for (const [区, 们] of Object.entries(借屋)) for (const f of ['tavern', 'inn', 'shipyard', 'guild', 'temple', 'bank'] as const) 集.add(们[f] ? `interiors/${们[f]}.webp` : `interiors/${区}/${f}.webp`);
  for (const f of ['teahouse', 'buddhist', 'bank']) 集.add(落盘图(`interiors/japanese/${f}.webp`));
  for (const f of ['bank']) 集.add(落盘图(`interiors/indian/${f}.webp`));
  for (const f of ['coffee', 'bank']) 集.add(落盘图(`interiors/french/${f}.webp`));
  for (const f of ['bank']) 集.add(落盘图(`interiors/dutch/${f}.webp`));
  for (const f of ['bank']) 集.add(落盘图(`interiors/iberian/${f}.webp`));
  for (const f of ['orthodox', 'synagogue']) 集.add(落盘图(`interiors/italian/${f}.webp`));
  for (const f of ['mocha-coffee', 'omani-shipyard', 'bank']) 集.add(落盘图(`interiors/arabian/${f}.webp`));
  for (const f of ['tavern', 'inn', 'shipyard', 'guild', 'temple']) 集.add(落盘图(`interiors/seasia/${f}.webp`));
  for (const f of ['shop-gold', 'shop-market', 'shop-forge']) 集.add(落盘图(`interiors/sahel/${f}.webp`));
  for (const f of ['teahouse', 'bank']) 集.add(落盘图(`interiors/fujian/${f}.webp`));
  集.add('interiors/tunis/chechia.webp');
  for (const 画 of Object.values(指定背景)) 集.add(`interiors/${画}.webp`);
  集.add(落盘图('interiors/london/bank.webp'));
  for (const s of ['ea', 'eu-n', 'eu-s', 'isl', 'ind']) {
    for (const t of ['liang', 'bu', 'tie', 'huo', 'xiang', 'chayan', 'zhubao', 'baihuo']) {
      集.add(落盘图(`interiors/shops/${s}/${t}.webp`));
    }
  }
  for (const t of ['liang', 'tie', 'xiang', 'chayan', 'zhubao', 'bu', 'huo', 'baihuo']) 集.add(落盘图(`interiors/shops/amer/${t}.webp`));
  for (const 像 of 已画人像) 集.add(像);
  return [...集].sort();
}
