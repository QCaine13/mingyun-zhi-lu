// 每座城：用哪张布局，什么货在哪家铺子，带消息的人站在哪。只有画好的城才能去。
export interface 城型 {
  港: string;
  /** 内陆的城：船停在哪座真正的港口，下船以后、上船以前这段路怎么走（写在幕布上） */
  外港?: { 名: string; 进城: string; 出城: string };
  /** 楼的 id → 这家卖什么（最多四样，牌子上按这个次序排） */
  铺: Record<string, string[]>;
  /** 歇一季的客栈 */
  栈: string;
  /** 消息从哪座城来 → 站在码头上的人 */
  信: Record<string, string>;
}
export const 城们: Record<string, 城型> = {
  泉州: {
    港: 'fujian', 栈: 'kezhan', 信: { 马德拉斯: 'xin-ke', 伦敦: 'xin-yang' },
    铺: { chazhuang: ['茶'], cipu: ['白瓷'], buzhan: ['绸缎', '绣品', '印花棉布', '呢绒'], mianhang: ['棉花', '生丝'], mipu: ['粮食'], dangpu: ['自鸣钟', '水晶杯'], huiguan: ['铜', '黄铜'], chuanchang: ['木材', '铁', '铁器'] },
  },
  马德拉斯: {
    港: 'coromandel', 栈: 'kezhan', 信: { 泉州: 'xin-ke', 伦敦: 'xin-ying', 阿勒颇: 'xin-tuo' },
    铺: { chahang: ['茶', '白瓷'], buhang: ['印花棉布', '花树帐', '绸缎'], mianhang: ['棉花'], mipu: ['粮食'], huozhan: ['黄铜', '呢绒', '水晶杯', '自鸣钟'], nawab: ['金刚石'], chuan: ['木材', '铁', '铁器'] }, // 大颗的石头先归地方官，要到官邸去买
  },
  伦敦: {
    港: 'london', 栈: 'kezhan', 信: { 泉州: 'xin-ke', 马德拉斯: 'xin-yin', 阿勒颇: 'xin-lie' },
    铺: { chahang: ['茶', '白瓷'], buhang: ['印花棉布', '绸缎', '花树帐'], mianhang: ['棉花', '羊毛'], mipu: ['粮食'], guild: ['呢绒'], exch: ['铜', '黄铜'], bank: ['自鸣钟', '金刚石'], eic: ['绣品', '生丝'], ware1: ['水晶杯', '月桂皂'], yard: ['木材', '铁', '铁器', '煤'] },
  },
  阿勒颇: {
    港: 'aleppo', 栈: 'kezhan', 信: { 伦敦: 'xin-ying', 马德拉斯: 'xin-tuo' },
    外港: { 名: '伊斯肯德伦', 进城: '换上骆驼，翻过山，往阿勒颇。', 出城: '跟着驼队下山，到伊斯肯德伦上船。' },
    铺: { zaofang: ['月桂皂'], sihan: ['生丝', '绸缎'], bushi: ['印花棉布', '棉花'], liangshi: ['粮食'], yingguan: ['呢绒', '水晶杯'], tiejiang: ['铁器', '铁', '木材'] },
  },
};
/** 这座城的铺子里摆着的货 */
export const 摆着 = (城: string): string[] => Object.values(城们[城]?.铺 ?? {}).flat();
