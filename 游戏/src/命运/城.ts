// 每座城：用哪张布局，什么货在哪家铺子，带消息的人站在哪。只有画好的城才能去。
export interface 城型 {
  港: string;
  /** 方案定了、图还没造好：先不给玩家看见 */
  未造?: true;
  /** 内陆的城：船停在哪座真正的港口，下船以后、上船以前这段路怎么走（写在幕布上） */
  外港?: { 名: string; 进城: string; 出城: string };
  /** 楼的 id → 这家卖什么（最多四样，牌子上按这个次序排） */
  铺: Record<string, string[]>;
  /** 歇一季的客栈 */
  栈: string;
  /** 消息从哪座城来 → 站在码头上的人 */
  信: Record<string, string>;
}
export const 方案: Record<string, 城型> = {
  泉州: {
    港: 'fujian', 栈: 'kezhan', 信: { 马德拉斯: 'xin-ke', 伦敦: 'xin-yang', 巴达维亚: 'xin-batavia', 长崎: 'xin-nagasaki', 马尼拉: 'xin-manila' },
    铺: { chazhuang: ['茶'], cipu: ['白瓷', '漆器'], buzhan: ['绸缎', '绣品', '印花棉布', '呢绒'], mianhang: ['棉花', '生丝', '羊毛'], mipu: ['粮食'], yaopu: ['丁香'], dangpu: ['自鸣钟', '水晶杯', '金刚石', '珍珠'], huiguan: ['铜', '黄铜'], chazhan: ['蔗糖', '鹿皮'], chuanchang: ['木材', '铁', '铁器'] },
  },
  马德拉斯: {
    港: 'coromandel', 栈: 'kezhan', 信: { 泉州: 'xin-ke', 伦敦: 'xin-ying', 苏拉特: 'xin-tuo', 巴达维亚: 'xin-batavia', 马尼拉: 'xin-manila' },
    铺: { chahang: ['茶', '白瓷'], buhang: ['印花棉布', '花树帐', '绸缎'], mianhang: ['棉花', '生丝', '羊毛'], mipu: ['粮食'], huozhan: ['黄铜', '呢绒', '水晶杯', '自鸣钟'], shuiguan: ['丁香', '蔗糖', '鹿皮', '珍珠'], nawab: ['金刚石'], chuan: ['木材', '铁', '铁器', '铜'] }, // 大颗的石头先归地方官，要到官邸去买
  },
  伦敦: {
    港: 'london', 栈: 'kezhan', 信: { 泉州: 'xin-ke', 马德拉斯: 'xin-yin', 阿勒颇: 'xin-lie', 阿姆斯特丹: 'xin-amsterdam', 斯德哥尔摩: 'xin-stockholm', 里斯本: 'xin-lisbon' },
    铺: { chahang: ['茶', '白瓷'], buhang: ['印花棉布', '绸缎', '花树帐'], mianhang: ['羊毛', '鹿皮'], mipu: ['粮食'], guild: ['呢绒'], exch: ['铜', '黄铜'], bank: ['自鸣钟', '金刚石'], eic: ['绣品', '生丝'], ware1: ['水晶杯', '月桂皂', '花砖'], customs: ['葡萄酒', '海盐', '蔗糖', '焦油'], tower: ['火炮', '火枪'], yard: ['木材', '铁', '铁器', '煤'] },
  },
  阿勒颇: {
    港: 'aleppo', 栈: 'kezhan', 信: { 伦敦: 'xin-ying', 马斯喀特: 'xin-tuo', 威尼斯: 'xin-venice', 君士坦丁堡: 'xin-constantinople' },
    外港: { 名: '伊斯肯德伦', 进城: '换上骆驼，翻过山，往阿勒颇。', 出城: '跟着驼队下山，到伊斯肯德伦上船。' },
    铺: { zaofang: ['月桂皂'], sihan: ['生丝', '绸缎', '地毯'], bushi: ['印花棉布', '棉花', '羊毛'], liangshi: ['粮食'], yingguan: ['呢绒', '水晶杯', '玻璃镜'], tiejiang: ['铁器', '铁', '木材', '刀剑'] },
  },
  阿姆斯特丹: {
    港: 'amsterdam', 栈: 'kezhan', 信: { 伦敦: 'xin-london', 但泽: 'xin-danzig', 里窝那: 'xin-livorno', 埃尔米纳: 'xin-elmina', 巴达维亚: 'xin-batavia' },
    铺: { yinfang: ['地图册'], buhang: ['呢绒', '羊毛', '生丝', '印花棉布'], guocheng: ['粮食', '木材', '铁', '铁器'], qiangjiang: ['火枪'], jiaoyi: ['铜', '金砂'], xiangliao: ['丁香', '蔗糖', '葡萄酒'], zhubao: ['红珊瑚', '象牙', '琥珀', '水晶杯'] },
  },
  斯德哥尔摩: {
    港: 'stockholm', 栈: 'kezhan', 信: { 伦敦: 'xin-london', 但泽: 'xin-danzig' },
    铺: { tiecheng: ['铁', '铁器', '铜'], zhupao: ['火炮'], jiaoyou: ['焦油', '木材'], liangcang: ['粮食'], buhang: ['羊毛'], zahuo: ['水晶杯', '琥珀'] },
  },
  但泽: {
    港: 'danzig', 栈: 'kezhan', 信: { 阿姆斯特丹: 'xin-amsterdam', 斯德哥尔摩: 'xin-stockholm' },
    铺: { hupo: ['琥珀'], liangcang: ['粮食'], muchang: ['木材', '焦油', '铁', '铁器'], buhang: ['羊毛', '呢绒'], yanghuo: ['地图册', '金砂'], jiuhang: ['葡萄酒', '蔗糖', '铜'] },
  },
  里斯本: {
    港: 'lisbon', 栈: 'estalagem-corpo-santo', 信: { 伦敦: 'xin-london', 加的斯: 'xin-cadiz', 萨尔瓦多: 'xin-salvador' },
    铺: { 'loja-especiarias': ['花砖'], 'armazem-cais-1': ['葡萄酒', '海盐'], 'casa-da-india': ['巴西木', '蔗糖', '烟草'], 'ribeira-velha': ['粮食'], 'armazem-cais-2': ['铁器', '铁', '木材'], 'loja-ourives': ['水银', '金砂'], 'confraria-mercadores': ['水晶杯', '琥珀'] },
  },
  加的斯: {
    港: 'cadiz', 栈: 'taberna', 信: { 里斯本: 'xin-lisbon', 里窝那: 'xin-livorno', 韦拉克鲁斯: 'xin-veracruz', 哈瓦那: 'xin-havana' },
    铺: { 'almacen-2': ['水银'], 'almacen-1': ['葡萄酒', '海盐'], lonja: ['粮食'], tienda: ['铁', '铁器', '木材'], aduana: ['胭脂虫红', '靛蓝', '烟草', '蔗糖'], consulado: ['花砖', '红珊瑚', '生丝'] },
  },
  里窝那: {
    港: 'livorno', 栈: 'kezhan', 信: { 加的斯: 'xin-cadiz', 阿姆斯特丹: 'xin-amsterdam', 君士坦丁堡: 'xin-constantinople' },
    铺: { shanhu: ['红珊瑚'], sihang: ['生丝', '绸缎', '地毯'], jiuku: ['葡萄酒', '海盐'], liangshi: ['粮食'], muliao: ['木材', '铁', '铁器'], yaohang: ['水银'], zahuo: ['地图册', '羊毛'] },
  },
  威尼斯: {
    港: 'venice', 栈: 'kezhan', 信: { 君士坦丁堡: 'xin-constantinople', 阿勒颇: 'xin-aleppo' },
    铺: { jingfang: ['玻璃镜'], sihang: ['生丝', '绸缎'], liangcang: ['粮食'], bingchang: ['铁', '铁器', '木材', '铜'], dongfang: ['地毯', '月桂皂', '羊毛'] },
  },
  君士坦丁堡: {
    港: 'constantinople', 栈: 'kezhan', 信: { 里窝那: 'xin-livorno', 威尼斯: 'xin-venice', 阿勒颇: 'xin-aleppo', 摩卡: 'xin-mocha' },
    外港: { 名: '特内多斯', 进城: '换小船等南风，过了达达尼尔，进金角湾。', 出城: '坐小船出金角湾，到特内多斯上大船。' },
    铺: { ditan: ['地毯'], zhupao: ['火炮', '火枪', '铜', '铁'], liangshi: ['粮食', '葡萄酒'], tiejiang: ['铁器', '木材'], maohang: ['羊毛', '生丝', '绸缎'], aiji: ['月桂皂', '咖啡'], zahuo: ['玻璃镜', '红珊瑚'] },
  },
  摩卡: {
    港: 'mocha', 栈: 'kezhan', 信: { 苏拉特: 'xin-surat', 马斯喀特: 'xin-muscat', 君士坦丁堡: 'xin-constantinople' },
    铺: { kafei: ['咖啡'], ruxiang: ['乳香', '靛蓝'], liangshi: ['粮食'], xiangya: ['象牙', '印花棉布'], mutie: ['木材', '铁', '铁器'] },
  },
  马斯喀特: {
    港: 'muscat', 栈: 'kezhan', 信: { 摩卡: 'xin-mocha', 苏拉特: 'xin-surat', 阿勒颇: 'xin-aleppo' },
    铺: { xiangya: ['象牙'], ruxiang: ['乳香'], liangshi: ['粮食'], chuanchang: ['木材', '铁', '铁器'], buhang: ['印花棉布', '靛蓝'], kafei: ['咖啡'] },
  },
  苏拉特: {
    港: 'surat', 栈: 'kezhan', 信: { 摩卡: 'xin-mocha', 马斯喀特: 'xin-muscat', 马德拉斯: 'xin-coromandel', 巴达维亚: 'xin-batavia' },
    铺: { dianlan: ['靛蓝'], mianhang: ['棉花', '印花棉布'], liangshi: ['粮食', '蔗糖'], chuanwu: ['木材', '铁', '铁器'], xiangliao: ['丁香', '乳香', '咖啡'], zhubao: ['象牙', '金刚石'], shangguan: ['白瓷'] },
  },
  巴达维亚: {
    港: 'batavia', 栈: 'kezhan', 信: { 苏拉特: 'xin-surat', 阿姆斯特丹: 'xin-amsterdam', 马德拉斯: 'xin-coromandel', 泉州: 'xin-fujian', 长崎: 'xin-nagasaki' },
    铺: { xiangliao: ['丁香'], tanghang: ['蔗糖', '靛蓝'], liangshi: ['粮食'], chuanchang: ['木材', '铁', '铁器'], huaren: ['白瓷', '茶', '漆器', '生丝'], buhang: ['印花棉布', '羊毛'], zhubao: ['金刚石', '地图册', '铜', '咖啡'] },
  },
  马尼拉: {
    港: 'manila', 栈: 'kezhan', 信: { 马德拉斯: 'xin-coromandel', 泉州: 'xin-fujian' },
    铺: { zhenzhu: ['珍珠', '金刚石'], pihang: ['鹿皮'], liangshi: ['粮食', '蔗糖'], chuanchang: ['木材', '铁', '铁器'], balian: ['生丝', '绸缎'], cihang: ['白瓷', '茶', '漆器'], zahuo: ['水晶杯', '丁香'] },
  },
  长崎: {
    港: 'nagasaki', 栈: 'kezhan', 信: { 巴达维亚: 'xin-batavia', 泉州: 'xin-fujian' },
    铺: { qifang: ['漆器'], tongcang: ['铜', '铁', '铁器'], daojiang: ['刀剑'], midian: ['粮食', '木材'], sihang: ['生丝', '绸缎', '印花棉布'], tangren: ['白瓷', '茶', '蔗糖', '丁香'], chudao: ['珍珠'] },
  },
  埃尔米纳: {
    港: 'elmina', 栈: 'kezhan', 信: { 阿姆斯特丹: 'xin-amsterdam', 萨尔瓦多: 'xin-salvador' },
    铺: { jinsha: ['金砂'], xiangya: ['象牙', '巴西木'], liangshi: ['粮食', '木材', '蔗糖'], baolei: ['呢绒', '葡萄酒', '羊毛'], tieqi: ['铁'], zahuo: ['烟草'] },
  },
  萨尔瓦多: {
    港: 'salvador', 栈: 'kezhan', 信: { 里斯本: 'xin-lisbon', 埃尔米纳: 'xin-elmina' },
    铺: { tangcang: ['蔗糖'], yanhang: ['烟草'], mucang: ['巴西木', '木材'], liangshi: ['粮食', '海盐', '葡萄酒'], tiepu: ['铁', '铁器'], zhubao: ['象牙', '金砂'], zahuo: ['花砖'] },
  },
  哈瓦那: {
    港: 'havana', 栈: 'kezhan', 信: { 加的斯: 'xin-cadiz', 韦拉克鲁斯: 'xin-veracruz' },
    铺: { yanhang: ['烟草'], tanghang: ['蔗糖', '葡萄酒'], chuanchang: ['木材', '铁', '铁器'], liangshi: ['粮食', '海盐'], yindihang: ['胭脂虫红', '靛蓝', '水银'] },
  },
  韦拉克鲁斯: {
    港: 'veracruz', 栈: 'kezhan', 信: { 加的斯: 'xin-cadiz', 哈瓦那: 'xin-havana' },
    铺: { yanzhi: ['胭脂虫红', '靛蓝'], shuiyin: ['水银'], liangshi: ['粮食', '葡萄酒', '海盐'], muliao: ['木材', '铁', '鹿皮'], tangyan: ['蔗糖', '烟草'], zahuo: ['珍珠', '花砖'] },
  },
};
export const 城们: Record<string, 城型> = Object.fromEntries(Object.entries(方案).filter(([, 城]) => !城.未造));
/** 这座城的铺子里摆着的货 */
export const 摆着 = (城: string): string[] => Object.values(城们[城]?.铺 ?? {}).flat();
