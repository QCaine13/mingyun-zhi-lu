// Wave 2 static game catalogs: trade goods, formal port markets, ship specs,
// real-world geographic discoveries (WGS84), and guild commissions.
import type { LonLat } from '../world/grid.ts';
import type { ShipKind } from '../sail/config.ts';

export type GoodCategory = 'staple' | 'food' | 'drink' | 'textile' | 'material' | 'craft' | 'spice' | 'gem' | 'metal';

export interface TradeGoodDef {
  id: string;
  zh: string;
  category: GoodCategory;
  basePrice: number;
}

export const TRADE_GOODS: readonly TradeGoodDef[] = [
  { id: 'dried-fish', zh: '咸鱼干', category: 'food', basePrice: 18 },
  { id: 'wheat', zh: '小麦', category: 'staple', basePrice: 22 },
  { id: 'rock-salt', zh: '岩盐', category: 'staple', basePrice: 26 },
  { id: 'cork', zh: '软木', category: 'material', basePrice: 34 },
  { id: 'wine', zh: '葡萄酒', category: 'drink', basePrice: 48 },
  { id: 'olive-oil', zh: '橄榄油', category: 'food', basePrice: 56 },
  { id: 'wool', zh: '羊毛', category: 'textile', basePrice: 64 },
  { id: 'dates', zh: '椰枣', category: 'food', basePrice: 72 },
  { id: 'almonds', zh: '扁桃仁', category: 'food', basePrice: 78 },
  { id: 'leather', zh: '摩洛哥皮革', category: 'material', basePrice: 88 },
  { id: 'ceramics', zh: '青釉陶器', category: 'craft', basePrice: 96 },
  { id: 'linen', zh: '亚麻布', category: 'textile', basePrice: 110 },
  { id: 'cane-sugar', zh: '蔗糖', category: 'spice', basePrice: 145 },
  { id: 'coral', zh: '红珊瑚', category: 'gem', basePrice: 190 },
  { id: 'carpet', zh: '柏柏尔挂毯', category: 'craft', basePrice: 220 },
  { id: 'saffron', zh: '藏红花', category: 'spice', basePrice: 280 },
  { id: 'silverware', zh: '银器', category: 'metal', basePrice: 340 },
] as const;

export const GOODS_BY_ID: ReadonlyMap<string, TradeGoodDef> = new Map(TRADE_GOODS.map((g) => [g.id, g]));

export const PORT_ZH: Readonly<Record<string, string>> = {
  lisbon: '里斯本',
  lagos: '拉古什',
  cadiz: '加的斯',
  ceuta: '休达',
  tunis: '突尼斯',
  funchal: '丰沙尔',
  safi: '萨菲',
  'las-palmas': '拉斯帕尔马斯',
  angra: '安格拉',
  'ribeira-grande': '大里贝拉',
};

export interface PortMarketDef {
  portId: string;
  zh: string;
  supplies: readonly string[];
  demands: readonly string[];
  stock: readonly string[];
}

export const PORT_MARKETS: Readonly<Record<string, PortMarketDef>> = {
  lisbon: {
    portId: 'lisbon',
    zh: '里斯本交易所',
    supplies: ['rock-salt', 'wine', 'linen', 'silverware'],
    demands: ['dates', 'coral', 'carpet', 'saffron', 'cane-sugar', 'leather'],
    stock: ['rock-salt', 'wine', 'dried-fish', 'cork', 'olive-oil', 'wool', 'linen', 'silverware'],
  },
  lagos: {
    portId: 'lagos',
    zh: '拉古什商会市场',
    supplies: ['dried-fish', 'almonds', 'cork'],
    demands: ['linen', 'ceramics', 'silverware', 'carpet'],
    stock: ['dried-fish', 'almonds', 'cork', 'olive-oil', 'rock-salt'],
  },
  cadiz: {
    portId: 'cadiz',
    zh: '加的斯交易所',
    supplies: ['wine', 'olive-oil', 'wool'],
    demands: ['coral', 'dates', 'cork', 'ceramics', 'cane-sugar'],
    stock: ['wine', 'olive-oil', 'wool', 'rock-salt', 'silverware', 'saffron'],
  },
  ceuta: {
    portId: 'ceuta',
    zh: '休达集市',
    supplies: ['dates', 'ceramics'],
    demands: ['rock-salt', 'cork', 'linen', 'silverware'],
    stock: ['dates', 'ceramics', 'wool', 'olive-oil', 'coral'],
  },
  tunis: {
    portId: 'tunis',
    zh: '突尼斯大巴扎',
    supplies: ['coral', 'carpet', 'saffron'],
    demands: ['silverware', 'linen', 'wool', 'wine', 'rock-salt'],
    stock: ['coral', 'carpet', 'saffron', 'dates', 'ceramics', 'olive-oil'],
  },
  funchal: {
    portId: 'funchal',
    zh: '丰沙尔糖市',
    supplies: ['cane-sugar', 'wine'],
    demands: ['wheat', 'linen', 'silverware', 'leather'],
    stock: ['cane-sugar', 'wine', 'dried-fish', 'cork', 'olive-oil', 'almonds'],
  },
  safi: {
    portId: 'safi',
    zh: '萨菲王室商站集市',
    supplies: ['leather', 'wool', 'wheat', 'dates'],
    demands: ['linen', 'silverware', 'rock-salt', 'cane-sugar'],
    stock: ['leather', 'wool', 'wheat', 'dates', 'ceramics', 'almonds', 'carpet'],
  },
  'las-palmas': {
    portId: 'las-palmas',
    zh: '拉斯帕尔马斯集市',
    supplies: ['cane-sugar', 'dried-fish', 'wine'],
    demands: ['linen', 'wheat', 'cork', 'silverware', 'ceramics'],
    stock: ['cane-sugar', 'dried-fish', 'wine', 'rock-salt', 'olive-oil', 'leather'],
  },
  angra: {
    portId: 'angra',
    zh: '安格拉谷物集市',
    supplies: ['wheat', 'wool', 'dried-fish'],
    demands: ['cane-sugar', 'wine', 'silverware', 'saffron', 'carpet'],
    stock: ['wheat', 'wool', 'dried-fish', 'cork', 'rock-salt', 'linen'],
  },
  'ribeira-grande': {
    portId: 'ribeira-grande',
    zh: '大里贝拉集市',
    supplies: ['rock-salt', 'dried-fish', 'coral'],
    demands: ['wheat', 'wine', 'linen', 'olive-oil', 'silverware'],
    stock: ['rock-salt', 'dried-fish', 'coral', 'dates', 'leather', 'almonds'],
  },
};

export interface ShipSpecDef {
  kind: ShipKind;
  zh: string;
  desc: string;
  capacity: number;
  minCrew: number;
  maxCrew: number;
  maxHull: number;
  price: number;
}

export const SHIP_SPECS: Readonly<Record<ShipKind, ShipSpecDef>> = {
  caravel: {
    kind: 'caravel',
    zh: '卡拉维尔帆船',
    desc: '伊比利亚轻型三角帆船，顶风抢风性能出色（最高 6 节），可深入河口港。',
    capacity: 80,
    minCrew: 10,
    maxCrew: 35,
    maxHull: 100,
    price: 4000,
  },
  carrack: {
    kind: 'carrack',
    zh: '卡拉克大帆船',
    desc: '远洋大型横帆商船，载货量翻倍且抗浪持久（满员 75 人），顺风极具威力。',
    capacity: 180,
    minCrew: 20,
    maxCrew: 75,
    maxHull: 160,
    price: 12000,
  },
};

export const HOLD_UPGRADE_STEP = 20;
export const HOLD_UPGRADE_COSTS: readonly number[] = [1800, 3200];
export const MAX_HOLD_BONUS = HOLD_UPGRADE_STEP * HOLD_UPGRADE_COSTS.length; // 40

export interface DiscoveryDef {
  id: string;
  zh: string;
  location: LonLat;
  radiusNm: number;
  fame: number;
  gold: number;
  note: string;
}

export const DISCOVERIES: readonly DiscoveryDef[] = [
  { id: 'cape-st-vincent', zh: '圣文森特角悬崖', location: [-8.99, 37.02], radiusNm: 26, fame: 20, gold: 200, note: '伊比利亚西南端红崖与修道院岬角，欧洲航海家的第一座海上灯标。' },
  { id: 'strait-of-gibraltar', zh: '直布罗陀海峡', location: [-5.60, 35.95], radiusNm: 28, fame: 30, gold: 300, note: '沟通大西洋与地中海的咽喉水道，海流自西向东奔涌，北为赫拉克勒斯之柱。' },
  { id: 'ruins-of-carthage', zh: '迦太基古城遗址', location: [10.32, 36.85], radiusNm: 28, fame: 40, gold: 400, note: '突尼斯湾北岸古代海上强权的石砌港池与遗迹，今仍可见古老堤堰。' },
  { id: 'azores', zh: '亚速尔群岛', location: [-25.50, 37.80], radiusNm: 34, fame: 50, gold: 500, note: '北大西洋深处的九座火山群岛，返航欧洲时借西风带归航的中转支点。' },
  { id: 'cape-bojador', zh: '博哈多尔角', location: [-14.50, 26.13], radiusNm: 30, fame: 60, gold: 600, note: '撒哈拉西岸曾被称为“不可逾越之海”的浅滩岬角，卡拉维尔帆船方可逆风归返。' },
  { id: 'cape-verde', zh: '佛得角', location: [-17.50, 14.70], radiusNm: 32, fame: 60, gold: 600, note: '非洲最西端的苍翠半岛，大西洋东北信风最稳健的起点。' },
  { id: 'cape-sao-roque', zh: '圣罗克角', location: [-35.26, -5.47], radiusNm: 34, fame: 70, gold: 700, note: '南美洲大陆最东突出的沙丘岬角，南赤道洋流在此一分为二。' },
  { id: 'bab-el-mandeb', zh: '曼德海峡', location: [43.33, 12.58], radiusNm: 28, fame: 80, gold: 800, note: '扼守红海与印度洋咽喉的“泪之门”，香料商船必经的险要水道。' },
  { id: 'strait-of-hormuz', zh: '霍尔木兹海峡', location: [56.25, 26.57], radiusNm: 28, fame: 80, gold: 800, note: '波斯湾东口万商云集的海峡要冲，阿拉伯骏马与东亚瓷器的集散地。' },
  { id: 'mouth-of-the-amazon', zh: '亚马孙河口', location: [-50.00, -0.50], radiusNm: 34, fame: 90, gold: 900, note: '赤道线附近百里之外犹可舀饮淡水的世界第一大河入海口。' },
  { id: 'cape-comorin', zh: '科摩林角', location: [77.55, 8.08], radiusNm: 30, fame: 90, gold: 900, note: '印度次大陆最南端的季风交汇角，西接马拉巴尔胡椒港，东望孟加拉湾。' },
  { id: 'strait-of-malacca', zh: '马六甲海峡', location: [101.00, 2.50], radiusNm: 30, fame: 100, gold: 1000, note: '印度洋与中国南海之间最繁忙的金色水道，丁香与瓷器之路的关键枢纽。' },
  { id: 'galapagos-islands', zh: '加拉帕戈斯群岛', location: [-90.50, -0.50], radiusNm: 34, fame: 120, gold: 1200, note: '赤道东太平洋中的巨龟火山群岛，寒流在此孕育出独一无二的生灵。' },
  { id: 'cape-of-good-hope', zh: '好望角', location: [18.47, -34.36], radiusNm: 32, fame: 150, gold: 1500, note: '非洲南端的风暴之角，绕过此处即打开直航印度的全海路航线。' },
  { id: 'bering-strait', zh: '白令海峡', location: [-169.00, 65.80], radiusNm: 34, fame: 200, gold: 2000, note: '极北浮冰之间的亚美分界海峡，只有夏季碎冰融开时才能穿过。' },
  { id: 'strait-of-magellan', zh: '麦哲伦海峡', location: [-70.50, -53.50], radiusNm: 34, fame: 200, gold: 2000, note: '巴塔哥尼亚与火地岛之间曲折凛冽的水道，大西洋通往大南海的惊险通道。' },
] as const;

export const DISCOVERIES_BY_ID: ReadonlyMap<string, DiscoveryDef> = new Map(DISCOVERIES.map((d) => [d.id, d]));

export interface CommissionDef {
  id: string;
  zh: string;
  desc: string;
  rewardGold: number;
  rewardFame: number;
  fameKind: 'adventure' | 'trade';
}

export const COMMISSIONS: readonly CommissionDef[] = [
  {
    id: 'comm-gibraltar',
    zh: '公会委托：实测直布罗陀海峡',
    desc: '驶过直布罗陀海峡（发现「直布罗陀海峡」）并在任意航海家公会完成回报。',
    rewardGold: 500,
    rewardFame: 30,
    fameKind: 'adventure',
  },
  {
    id: 'comm-ceuta-salt',
    zh: '商路委托：运盐济休达',
    desc: '在休达集市累计卖出至少 15 单位「岩盐」，即可回公会领取商路补贴。',
    rewardGold: 450,
    rewardFame: 25,
    fameKind: 'trade',
  },
  {
    id: 'comm-tunis-voyage',
    zh: '远航委托：突尼斯与迦太基遗迹',
    desc: '驾船抵达突尼斯外港靠岸，并在旅途中发现「迦太基古城遗址」。',
    rewardGold: 900,
    rewardFame: 60,
    fameKind: 'adventure',
  },
  {
    id: 'comm-atlantic-islands',
    zh: '远航委托：大西洋双岛航线',
    desc: '驾船驶抵丰沙尔（马德拉）与拉斯帕尔马斯（大加那利）并入港建档。',
    rewardGold: 650,
    rewardFame: 45,
    fameKind: 'adventure',
  },
] as const;
