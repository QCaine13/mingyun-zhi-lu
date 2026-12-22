// 每座城：用哪张布局，什么货在哪家铺子，带消息的人站在哪。只有画好的城才能去。
export interface 城型 {
  港: string;
  /** 货 → 楼的 id */
  铺: Record<string, string>;
  /** 歇一季的客栈 */
  栈: string;
  /** 消息从哪座城来 → 站在码头上的人 */
  信: Record<string, string>;
}
export const 城们: Record<string, 城型> = {
  泉州: { 港: 'fujian', 铺: { 茶: 'chazhuang', 印花棉布: 'buzhan', 粮食: 'mipu', 棉花: 'mianhang' }, 栈: 'kezhan', 信: { 马德拉斯: 'xin-ke', 伦敦: 'xin-yang' } },
  马德拉斯: { 港: 'coromandel', 铺: { 茶: 'chahang', 印花棉布: 'buhang', 粮食: 'mipu', 棉花: 'mianhang' }, 栈: 'kezhan', 信: { 泉州: 'xin-ke', 伦敦: 'xin-ying', 阿勒颇: 'xin-tuo' } },
  伦敦: { 港: 'london', 铺: { 茶: 'chahang', 印花棉布: 'buhang', 粮食: 'mipu', 棉花: 'mianhang' }, 栈: 'kezhan', 信: { 泉州: 'xin-ke', 马德拉斯: 'xin-yin', 阿勒颇: 'xin-lie' } },
};
