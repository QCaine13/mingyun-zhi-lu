// 每座城：用哪张布局，什么货在哪家铺子，带消息的人站在哪。只有画好的城才能去。
export interface 城型 {
  港: string;
  /** 方案定了、图还没造好：先不给玩家看见 */
  未造?: true;
  /** 内陆的城：船停在哪座真正的港口，下船以后、上船以前这段路怎么走（写在幕布上） */
  外港?: { 名: string; 进城: string; 出城: string; /** 这段路跟着什么牲口走；不写就是换小船 */ 牲口?: '驼' | '骡' };
  /** 楼的 id → 这家卖什么（牌子上按这个次序排）。同一行的货只在一家，分法在 行当.ts */
  铺: Record<string, string[]>;
  /** 名产作坊：只卖自己做的那一样，不受“一行一家”管。一城最多一家 */
  名产?: string;
  /** 歇一季的客栈 */
  栈: string;
  /** 消息从哪座城来 → 站在码头上的人 */
  信: Record<string, string>;
}
export const 方案: Record<string, 城型> = {
  泉州: {
    港: 'fujian', 栈: 'kezhan', 信: { 马德拉斯: 'xin-ke', 伦敦: 'xin-yang', 巴达维亚: 'xin-batavia', 长崎: 'xin-nagasaki', 马尼拉: 'xin-manila', 福州: 'xin-fuzhou', 台湾府: 'xin-taiwanfu', 广州: 'xin-guangzhou' },
    铺: { mipu: ['粮食', '蔗糖', '海盐'], buzhan: ['生丝', '棉花', '羊毛', '绸缎', '绣品', '印花棉布', '呢绒'], mianhang: ['铁', '铜', '黄铜', '铁器'], chazhan: ['木材', '鹿皮'], yaopu: ['丁香', '靛蓝'], chazhuang: ['茶', '烟草'], dangpu: ['金刚石', '珍珠'], cipu: ['白瓷', '漆器', '水晶杯', '自鸣钟'] },
  },
  马德拉斯: {
    港: 'coromandel', 栈: 'kezhan', 信: { 泉州: 'xin-ke', 伦敦: 'xin-ying', 苏拉特: 'xin-tuo', 巴达维亚: 'xin-batavia', 马尼拉: 'xin-manila' },
    铺: { mipu: ['粮食', '蔗糖'], buhang: ['生丝', '棉花', '羊毛', '绸缎', '印花棉布', '花树帐', '呢绒'], chuan: ['铁', '铜', '黄铜', '铁器'], mianhang: ['木材', '鹿皮'], chahang: ['茶', '丁香'], nawab: ['金刚石', '珍珠'], huozhan: ['白瓷', '水晶杯', '自鸣钟'] }, // 大颗的石头先归地方官，要到官邸去买
  },
  伦敦: {
    港: 'london', 栈: 'kezhan', 信: { 泉州: 'xin-ke', 马德拉斯: 'xin-yin', 阿勒颇: 'xin-lie', 阿姆斯特丹: 'xin-amsterdam', 斯德哥尔摩: 'xin-stockholm', 里斯本: 'xin-lisbon', 布里斯托尔: 'xin-bristol', 巴黎: 'xin-paris', 丰沙尔: 'xin-funchal', 哥德堡: 'xin-gothenburg', 波士顿: 'xin-boston' },
    名产: 'guild',
    铺: { mipu: ['粮食', '蔗糖', '海盐', '葡萄酒'], buhang: ['生丝', '羊毛', '绸缎', '绣品', '印花棉布', '花树帐'], guild: ['呢绒'], mianhang: ['铁', '铜', '黄铜', '铁器', '火枪', '火炮'], ware1: ['木材', '焦油', '煤', '鹿皮'], chahang: ['茶'], bank: ['金刚石'], exch: ['白瓷', '水晶杯', '自鸣钟', '花砖', '月桂皂'] },
  },
  // 英国的港从伦敦往外排：越远，铺子越少、货越少（tests/shili.test.ts 看着）
  布里斯托尔: {
    港: 'bristol', 栈: 'kezhan', 信: { 伦敦: 'xin-london', 里斯本: 'xin-lisbon', 利物浦: 'xin-liverpool', 波尔图: 'xin-porto', 查尔斯顿: 'xin-charleston' },
    名产: 'tongfang',
    铺: { tangliang: ['粮食', '蔗糖', '葡萄酒'], buhang: ['羊毛', '呢绒'], qiangpu: ['铁', '铜', '铁器', '火枪'], tongfang: ['黄铜'], muliao: ['木材'], yancao: ['烟草'], yanghuo: ['水晶杯', '花砖'] },
  },
  利物浦: {
    港: 'liverpool', 栈: 'kezhan', 信: { 布里斯托尔: 'xin-bristol', 但泽: 'xin-danzig' },
    名产: 'yancao',
    铺: { yanliang: ['粮食', '海盐', '蔗糖'], tiejiang: ['铁', '铁器', '火枪'], huozhan: ['木材', '焦油'], yancao: ['烟草'], zahuo: ['琥珀', '花砖'] },
  },
  // 法国从巴黎往外排。巴黎不靠海，大船停在勒阿弗尔
  巴黎: {
    港: 'paris', 栈: 'kezhan', 信: { 伦敦: 'xin-london', 南特: 'xin-nantes' },
    外港: { 名: '勒阿弗尔', 进城: '换上平底驳船，沿塞纳河往上走，到巴黎。', 出城: '坐驳船顺塞纳河下去，到勒阿弗尔上大船。' },
    名产: 'zhongbiao',
    铺: { liangjiu: ['粮食', '蔗糖', '海盐', '葡萄酒'], sihang: ['生丝', '羊毛', '绸缎', '呢绒', '印花棉布'], qiangpu: ['铁', '铜', '黄铜', '铁器', '火枪', '火炮'], muliao: ['木材'], yaopu: ['水银', '茶'], zhubao: ['金刚石'], yanghuo: ['水晶杯', '白瓷', '花砖', '月桂皂'], zhongbiao: ['自鸣钟'] },
  },
  南特: {
    港: 'nantes', 栈: 'kezhan', 信: { 巴黎: 'xin-paris', 阿姆斯特丹: 'xin-amsterdam', 加的斯: 'xin-cadiz', 鹿特丹: 'xin-rotterdam', 哥本哈根: 'xin-copenhagen' },
    名产: 'yancang',
    铺: { tangjiu: ['粮食', '葡萄酒', '蔗糖'], yancang: ['海盐'], buhang: ['生丝', '羊毛', '呢绒'], tiejiang: ['铁', '铁器', '黄铜', '火枪'], muliao: ['木材', '鹿皮'], yaocai: ['水银', '靛蓝', '丁香', '烟草'], zahuo: ['地图册', '花砖', '水晶杯', '象牙', '琥珀'] },
  },
  马赛: {
    港: 'marseille', 栈: 'kezhan', 信: { 加的斯: 'xin-cadiz', 阿勒颇: 'xin-aleppo', 巴塞罗那: 'xin-barcelona', 开罗: 'xin-cairo' },
    名产: 'nifang',
    铺: { jiuliang: ['粮食', '葡萄酒', '蔗糖'], sihang: ['生丝', '羊毛', '绸缎', '印花棉布'], nifang: ['呢绒'], tiemu: ['铁', '铁器', '刀剑', '木材'], yaocai: ['水银', '靛蓝', '烟草'], yanghuo: ['月桂皂', '花砖', '水晶杯'] },
  },
  阿勒颇: {
    港: 'aleppo', 栈: 'kezhan', 信: { 伦敦: 'xin-ying', 马斯喀特: 'xin-tuo', 威尼斯: 'xin-venice', 君士坦丁堡: 'xin-constantinople', 马赛: 'xin-marseille' },
    外港: { 名: '伊斯肯德伦', 进城: '换上骆驼，翻过山，往阿勒颇。', 出城: '跟着驼队下山，到伊斯肯德伦上船。', 牲口: '驼' },
    名产: 'zaofang',
    铺: { liangshi: ['粮食'], bushi: ['生丝', '棉花', '羊毛', '绸缎', '印花棉布', '呢绒', '地毯'], tiejiang: ['铁', '铁器', '刀剑'], tuozhan: ['木材'], yingguan: ['水晶杯', '玻璃镜'], zaofang: ['月桂皂'] },
  },
  阿姆斯特丹: {
    港: 'amsterdam', 栈: 'kezhan', 信: { 伦敦: 'xin-london', 但泽: 'xin-danzig', 里窝那: 'xin-livorno', 埃尔米纳: 'xin-elmina', 巴达维亚: 'xin-batavia', 南特: 'xin-nantes', 鹿特丹: 'xin-rotterdam', 马拉加: 'xin-malaga', 卑尔根: 'xin-bergen', 里加: 'xin-riga', 柯尼斯堡: 'xin-konigsberg', 开普敦: 'xin-cape-town' },
    名产: 'yinfang',
    铺: { 'cang-1': ['粮食', '蔗糖', '葡萄酒'], buhang: ['生丝', '羊毛', '呢绒', '印花棉布'], qiangjiang: ['铁', '铜', '铁器', '火枪'], 'cang-2': ['木材', '焦油', '鹿皮'], xiangliao: ['丁香'], zhubao: ['红珊瑚', '琥珀', '象牙', '金砂', '水晶杯'], yinfang: ['地图册'] },
  },
  // 荷兰从阿姆斯特丹往外排：国小路短，几座城挨着，货却不撞——鹿特丹做铜铁和烟草，米德尔堡做酒、盐和公司的靛蓝
  鹿特丹: {
    港: 'rotterdam', 栈: 'kezhan', 信: { 阿姆斯特丹: 'xin-amsterdam', 南特: 'xin-nantes', 米德尔堡: 'xin-middelburg' },
    名产: 'yancao',
    铺: { liangjiu: ['粮食', '蔗糖', '葡萄酒'], tongtie: ['铁', '铜', '黄铜', '铁器', '火枪'], muliao: ['木材'], yancao: ['烟草'], buran: ['呢绒', '羊毛', '靛蓝', '水银'], yanghuo: ['花砖', '地图册', '水晶杯', '红珊瑚'] },
  },
  米德尔堡: {
    港: 'middelburg', 栈: 'kezhan', 信: { 鹿特丹: 'xin-rotterdam', 里斯本: 'xin-lisbon' },
    名产: 'gongsi',
    铺: { jiuyan: ['葡萄酒', '海盐', '粮食', '蔗糖'], gongsi: ['靛蓝'], tiemu: ['铁器', '黄铜', '木材'], yaoyan: ['水银', '烟草'], yanghuo: ['花砖', '水晶杯'] },
  },
  斯德哥尔摩: {
    港: 'stockholm', 栈: 'kezhan', 信: { 伦敦: 'xin-london', 但泽: 'xin-danzig', 里加: 'xin-riga' },
    名产: 'zhupao',
    铺: { liangcang: ['粮食', '海盐', '葡萄酒'], buhang: ['羊毛', '呢绒'], tiecheng: ['铁', '铜', '铁器'], zhupao: ['火炮'], jiaoyou: ['木材', '焦油', '鹿皮'], zahuo: ['水晶杯', '琥珀'] },
  },
  // 瑞典从斯德哥尔摩往外排：哥德堡是朝西的门，把铁卖给英国人；里加隔着海，出黑麦、桅木和俄国皮子
  哥德堡: {
    港: 'gothenburg', 栈: 'kezhan', 信: { 哥本哈根: 'xin-copenhagen', 伦敦: 'xin-london' },
    铺: { liangyan: ['粮食', '海盐', '葡萄酒', '蔗糖'], buhang: ['羊毛', '呢绒'], tiecang: ['铁', '铜', '铁器'], muliao: ['木材', '焦油', '鹿皮'], zahuo: ['水晶杯'] },
  },
  里加: {
    港: 'riga', 栈: 'kezhan', 信: { 斯德哥尔摩: 'xin-stockholm', 阿姆斯特丹: 'xin-amsterdam' },
    铺: { liangcang: ['粮食', '海盐', '葡萄酒'], buhang: ['羊毛', '呢绒'], tiepu: ['铁', '铁器'], pimu: ['木材', '焦油', '鹿皮'] },
  },
  但泽: {
    港: 'danzig', 栈: 'kezhan', 信: { 阿姆斯特丹: 'xin-amsterdam', 斯德哥尔摩: 'xin-stockholm', 利物浦: 'xin-liverpool', 哥本哈根: 'xin-copenhagen' },
    铺: { liangcang: ['粮食', '蔗糖', '葡萄酒'], buhang: ['羊毛', '呢绒'], 'cang-1': ['铁', '铜', '铁器', '火炮'], muchang: ['木材', '焦油'], hupo: ['琥珀', '金砂'], yanghuo: ['地图册', '烟草'] },
  },
  // 但泽往东一站：同一片海岸的粮食和木头，琥珀就是从这儿的沙滩上捡的
  柯尼斯堡: {
    港: 'konigsberg', 栈: 'kezhan', 信: { 哥本哈根: 'xin-copenhagen', 阿姆斯特丹: 'xin-amsterdam' },
    名产: 'hupo',
    铺: { liangcang: ['粮食', '海盐', '葡萄酒', '蔗糖'], buhang: ['羊毛', '呢绒'], tietong: ['铁', '铜', '铁器'], muliao: ['木材', '鹿皮'], hupo: ['琥珀'] },
  },
  // 丹麦和挪威一个国王：哥本哈根把着松德海峡，卑尔根在挪威海岸的山脚下
  哥本哈根: {
    港: 'copenhagen', 栈: 'kezhan', 信: { 但泽: 'xin-danzig', 卑尔根: 'xin-bergen', 哥德堡: 'xin-gothenburg', 柯尼斯堡: 'xin-konigsberg', 南特: 'xin-nantes' },
    名产: 'paochang',
    铺: { liangtang: ['粮食', '蔗糖', '海盐', '葡萄酒'], buhang: ['羊毛', '呢绒'], tongtie: ['铁', '铜', '铁器'], paochang: ['火炮'], muliao: ['木材', '焦油', '鹿皮'], hupo: ['琥珀'], yancao: ['烟草'], jiaoyi: ['水晶杯', '地图册', '自鸣钟'] },
  },
  卑尔根: {
    港: 'bergen', 栈: 'kezhan', 信: { 哥本哈根: 'xin-copenhagen', 阿姆斯特丹: 'xin-amsterdam' },
    铺: { liangyan: ['粮食', '海盐', '葡萄酒', '蔗糖'], buyan: ['羊毛', '呢绒'], tieqi: ['铁', '铜', '铁器'], pimu: ['木材', '鹿皮'], yancao: ['烟草'] },
  },
  里斯本: {
    港: 'lisbon', 栈: 'estalagem-corpo-santo', 信: { 伦敦: 'xin-london', 加的斯: 'xin-cadiz', 萨尔瓦多: 'xin-salvador', 布里斯托尔: 'xin-bristol', 米德尔堡: 'xin-middelburg', 波尔图: 'xin-porto', 丰沙尔: 'xin-funchal', 波士顿: 'xin-boston', 累西腓: 'xin-recife' },
    名产: 'loja-especiarias',
    铺: { 'ribeira-velha': ['粮食', '蔗糖', '海盐', '葡萄酒'], 'armazem-cais-2': ['铁', '黄铜', '铁器', '火枪'], 'armazem-cais-1': ['木材', '巴西木'], 'casa-da-india': ['烟草', '水银'], 'loja-ourives': ['金砂', '琥珀'], 'confraria-mercadores': ['水晶杯'], 'loja-especiarias': ['花砖'] },
  },
  // 葡萄牙从里斯本往外排：两座都出酒，一座往北卖给英国人，一座卖给往南往西的过路船
  波尔图: {
    港: 'porto', 栈: 'kezhan', 信: { 里斯本: 'xin-lisbon', 布里斯托尔: 'xin-bristol' },
    名产: 'jiuku',
    铺: { jiuku: ['葡萄酒'], tangliang: ['粮食', '蔗糖', '海盐'], tiemu: ['铁', '铁器', '木材'], buhang: ['呢绒', '羊毛'], yaoyan: ['烟草', '水银'], yanghuo: ['花砖', '水晶杯'] },
  },
  丰沙尔: {
    港: 'funchal-1700', 栈: 'kezhan', 信: { 里斯本: 'xin-lisbon', 伦敦: 'xin-london', 萨尔瓦多: 'xin-salvador', 纽约: 'xin-new-york' },
    名产: 'jiucang',
    铺: { jiucang: ['葡萄酒'], liangtang: ['粮食', '蔗糖', '海盐'], chuanju: ['木材', '巴西木', '铁器'], yancao: ['烟草'], yanghuo: ['花砖', '水晶杯', '呢绒'] },
  },
  加的斯: {
    港: 'cadiz', 栈: 'taberna', 信: { 里斯本: 'xin-lisbon', 里窝那: 'xin-livorno', 韦拉克鲁斯: 'xin-veracruz', 哈瓦那: 'xin-havana', 南特: 'xin-nantes', 马赛: 'xin-marseille', 马拉加: 'xin-malaga', 热那亚: 'xin-genoa', 卡塔赫纳: 'xin-cartagena' },
    名产: 'almacen-2',
    铺: { lonja: ['粮食', '蔗糖', '海盐', '葡萄酒'], tienda: ['铁', '铁器'], 'almacen-1': ['木材'], aduana: ['胭脂虫红', '靛蓝', '烟草'], 'almacen-2': ['水银'], banco: ['红珊瑚'], consulado: ['花砖', '生丝', '绸缎'] },
  },
  // 西班牙从加的斯沿地中海岸往外排：马拉加卖格拉纳达的丝和自己的酒，巴塞罗那卖山里打的枪
  马拉加: {
    港: 'malaga', 栈: 'kezhan', 信: { 加的斯: 'xin-cadiz', 阿姆斯特丹: 'xin-amsterdam', 巴塞罗那: 'xin-barcelona' },
    名产: 'sihang',
    铺: { sihang: ['生丝'], buzhuang: ['绸缎', '呢绒'], jiuliang: ['葡萄酒', '粮食', '蔗糖', '海盐'], tiemu: ['铁', '铁器', '木材'], yaoyan: ['水银', '烟草'], yanghuo: ['花砖'] },
  },
  巴塞罗那: {
    港: 'barcelona', 栈: 'kezhan', 信: { 马拉加: 'xin-malaga', 马赛: 'xin-marseille' },
    名产: 'qiangpu',
    铺: { qiangpu: ['火枪'], tiemu: ['铁', '铁器', '木材'], buhang: ['呢绒', '羊毛', '生丝'], jiuliang: ['粮食', '葡萄酒', '海盐'], yaoyan: ['水银', '烟草'] },
  },
  里窝那: {
    港: 'livorno', 栈: 'kezhan', 信: { 加的斯: 'xin-cadiz', 阿姆斯特丹: 'xin-amsterdam', 君士坦丁堡: 'xin-constantinople', 热那亚: 'xin-genoa', 那不勒斯: 'xin-naples', 士麦那: 'xin-smyrna', 突尼斯: 'xin-tunis' },
    铺: { liangshi: ['粮食', '海盐', '葡萄酒'], sihang: ['生丝', '羊毛', '绸缎', '地毯', '呢绒'], jiuku: ['铁', '铜', '铁器'], muliao: ['木材'], yaohang: ['水银'], shanhu: ['红珊瑚'], zahuo: ['地图册', '烟草'] },
  },
  // 意大利诸邦从里窝那往外排：那不勒斯把丝运上来，热那亚织成天鹅绒，再卖给加的斯
  热那亚: {
    港: 'genoa', 栈: 'kezhan', 信: { 里窝那: 'xin-livorno', 加的斯: 'xin-cadiz', 那不勒斯: 'xin-naples' },
    名产: 'rongfang',
    铺: { rongfang: ['绸缎'], buhang: ['生丝', '呢绒'], jiuliang: ['粮食', '葡萄酒', '海盐'], tiemu: ['铁器', '铁', '木材'], yaohang: ['胭脂虫红', '水银'], shanhu: ['红珊瑚'] },
  },
  那不勒斯: {
    港: 'naples', 栈: 'kezhan', 信: { 里窝那: 'xin-livorno', 热那亚: 'xin-genoa', 科孚: 'xin-corfu' },
    名产: 'sihang',
    铺: { sihang: ['生丝'], buhang: ['呢绒', '绸缎', '羊毛'], jiuliang: ['粮食', '葡萄酒', '海盐'], tiemu: ['铁器', '木材'], zahuo: ['红珊瑚', '烟草'] },
  },
  威尼斯: {
    港: 'venice', 栈: 'kezhan', 信: { 君士坦丁堡: 'xin-constantinople', 阿勒颇: 'xin-aleppo', 扎达尔: 'xin-zadar', 萨洛尼卡: 'xin-salonica' },
    名产: 'jingfang',
    铺: { liangcang: ['粮食', '海盐', '葡萄酒'], sihang: ['生丝', '羊毛', '绸缎', '地毯', '呢绒'], bingchang: ['铁', '铜', '铁器', '刀剑', '木材'], dongfang: ['月桂皂', '烟草'], jingfang: ['玻璃镜'] },
  },
  // 威尼斯沿亚得里亚海往外排：扎达尔的盐四份里三份归威尼斯，科孚是船去东方的最后一站
  扎达尔: {
    港: 'zadar', 栈: 'kezhan', 信: { 威尼斯: 'xin-venice', 科孚: 'xin-corfu' },
    名产: 'yancang',
    铺: { yancang: ['海盐'], jiuliang: ['粮食', '葡萄酒', '烟草'], buhang: ['羊毛', '呢绒', '绸缎'], daopu: ['刀剑', '铁器', '木材'] },
  },
  科孚: {
    港: 'corfu', 栈: 'kezhan', 信: { 扎达尔: 'xin-zadar', 那不勒斯: 'xin-naples', 君士坦丁堡: 'xin-constantinople' },
    名产: 'jiucang',
    铺: { jiucang: ['葡萄酒'], liangyan: ['粮食', '海盐', '烟草'], zahuo: ['羊毛', '呢绒', '地毯', '铁器', '刀剑'] },
  },
  君士坦丁堡: {
    港: 'constantinople', 栈: 'kezhan', 信: { 里窝那: 'xin-livorno', 威尼斯: 'xin-venice', 阿勒颇: 'xin-aleppo', 摩卡: 'xin-mocha', 科孚: 'xin-corfu', 士麦那: 'xin-smyrna', 萨洛尼卡: 'xin-salonica', 开罗: 'xin-cairo' },
    外港: { 名: '特内多斯', 进城: '换小船等南风，过了达达尼尔，进金角湾。', 出城: '坐小船出金角湾，到特内多斯上大船。' },
    名产: 'ditan',
    铺: { liangshi: ['粮食', '葡萄酒'], maohang: ['生丝', '羊毛', '绸缎', '呢绒'], ditan: ['地毯'], tiejiang: ['铁', '铜', '铁器', '火枪', '火炮'], huozhan: ['木材'], aiji: ['咖啡', '烟草'], zahuo: ['玻璃镜', '月桂皂', '红珊瑚'] },
  },
  // 奥斯曼从君士坦丁堡往外排：士麦那接波斯商队的丝，欧洲的领事都住在水边；萨洛尼卡家家织粗呢，给近卫军做衣服
  士麦那: {
    港: 'smyrna', 栈: 'kezhan', 信: { 君士坦丁堡: 'xin-constantinople', 里窝那: 'xin-livorno' },
    名产: 'sihang',
    铺: { sihang: ['生丝'], buhang: ['羊毛', '呢绒', '绸缎', '地毯'], liangguo: ['粮食', '葡萄酒'], tiejiang: ['铜', '铁', '铁器', '火枪'], yancao: ['烟草'], shangguan: ['红珊瑚', '月桂皂'] },
  },
  萨洛尼卡: {
    港: 'salonica', 栈: 'kezhan', 信: { 君士坦丁堡: 'xin-constantinople', 威尼斯: 'xin-venice' },
    名产: 'cunni',
    铺: { cunni: ['呢绒'], maohang: ['羊毛', '绸缎', '地毯'], liangshi: ['粮食', '葡萄酒'], yancang: ['烟草'], zahuo: ['月桂皂', '刀剑'] },
  },
  摩卡: {
    港: 'mocha', 栈: 'kezhan', 信: { 苏拉特: 'xin-surat', 马斯喀特: 'xin-muscat', 君士坦丁堡: 'xin-constantinople', 桑给巴尔: 'xin-zanzibar', 开罗: 'xin-cairo' },
    铺: { liangshi: ['粮食'], mutie: ['铁', '铁器', '木材'], ruxiang: ['乳香', '靛蓝'], kafei: ['咖啡'], xiangya: ['象牙', '印花棉布'] },
  },
  马斯喀特: {
    港: 'muscat', 栈: 'kezhan', 信: { 摩卡: 'xin-mocha', 苏拉特: 'xin-surat', 阿勒颇: 'xin-aleppo', 蒙巴萨: 'xin-mombasa' },
    铺: { liangshi: ['粮食'], buhang: ['印花棉布'], chuanchang: ['铁', '铁器', '木材'], ruxiang: ['乳香', '靛蓝'], kafei: ['咖啡'], xiangya: ['象牙'] },
  },
  苏拉特: {
    港: 'surat', 栈: 'kezhan', 信: { 摩卡: 'xin-mocha', 马斯喀特: 'xin-muscat', 马德拉斯: 'xin-coromandel', 巴达维亚: 'xin-batavia', 蒙巴萨: 'xin-mombasa' },
    名产: 'dianlan',
    铺: { liangshi: ['粮食', '蔗糖'], mianhang: ['棉花', '印花棉布'], chuanwu: ['铁', '铁器'], huozhan: ['木材'], xiangliao: ['丁香', '乳香', '咖啡'], dianlan: ['靛蓝'], zhubao: ['金刚石', '象牙'], shangguan: ['白瓷'] },
  },
  巴达维亚: {
    港: 'batavia', 栈: 'kezhan', 信: { 苏拉特: 'xin-surat', 阿姆斯特丹: 'xin-amsterdam', 马德拉斯: 'xin-coromandel', 泉州: 'xin-fujian', 长崎: 'xin-nagasaki', 广州: 'xin-guangzhou', 开普敦: 'xin-cape-town', 达尔文: 'xin-darwin' },
    名产: 'tanghang',
    铺: { liangshi: ['粮食'], tanghang: ['蔗糖'], buhang: ['生丝', '羊毛', '印花棉布'], chuanchang: ['铁', '铜', '铁器'], 'cang-2': ['木材'], xiangliao: ['丁香', '靛蓝'], zhubao: ['金刚石'], huaren: ['白瓷', '漆器', '地图册', '茶', '咖啡'] },
  },
  马尼拉: {
    港: 'manila', 栈: 'kezhan', 信: { 马德拉斯: 'xin-coromandel', 泉州: 'xin-fujian', 阿卡普尔科: 'xin-acapulco', 达尔文: 'xin-darwin' },
    铺: { liangshi: ['粮食', '蔗糖'], balian: ['生丝', '绸缎'], chuanchang: ['铁', '铁器'], pihang: ['木材', '鹿皮'], zahuo: ['丁香'], zhenzhu: ['珍珠', '金刚石'], cihang: ['白瓷', '漆器', '水晶杯', '茶'] },
  },
  长崎: {
    港: 'nagasaki', 栈: 'kezhan', 信: { 巴达维亚: 'xin-batavia', 泉州: 'xin-fujian', 宁波: 'xin-ningbo', 博多: 'xin-hakata', 大坂: 'xin-osaka', 鹿儿岛: 'xin-kagoshima' },
    名产: 'daojiang',
    铺: { midian: ['粮食', '蔗糖', '海盐', '木材'], sihang: ['生丝', '绸缎', '绣品', '印花棉布'], tongcang: ['铜', '铁', '铁器', '火枪'], daojiang: ['刀剑'], tangren: ['茶', '丁香', '烟草'], chudao: ['珍珠'], qifang: ['漆器', '白瓷'] },
  },
  // 大清从泉州沿海岸往北排：福州近，闽江上放下来的杉木和靛青在这儿装船；宁波远，湖州的丝从运河来，再过海去长崎
  福州: {
    港: 'fuzhou', 栈: 'kezhan', 信: { 泉州: 'xin-quanzhou', 宁波: 'xin-ningbo', 那霸: 'xin-naha' },
    铺: { muhang: ['木材'], dianqing: ['靛蓝', '丁香'], mitang: ['粮食', '蔗糖', '海盐'], choubu: ['生丝', '绸缎', '绣品', '印花棉布'], tiepu: ['铁', '铜', '铁器'], chaci: ['茶', '烟草', '白瓷'] },
  },
  宁波: {
    港: 'ningbo', 栈: 'kezhan', 信: { 福州: 'xin-fuzhou', 长崎: 'xin-nagasaki', 苏州: 'xin-suzhou' },
    名产: 'husi',
    铺: { husi: ['生丝'], buzhuang: ['绸缎', '绣品', '印花棉布', '漆器'], yanliang: ['海盐', '粮食', '蔗糖'], tongmu: ['铜', '铁器', '刀剑', '木材'], nanbei: ['靛蓝', '丁香', '烟草'] },
  },
  // 日本从长崎往外排：博多近，自己织厚绸子；大坂远，各处山里的铜都送来这儿炼
  博多: {
    港: 'hakata', 栈: 'kezhan', 信: { 长崎: 'xin-nagasaki', 大坂: 'xin-osaka', 釜山: 'xin-busan', 江户: 'xin-edo' },
    名产: 'zhiwu',
    铺: { zhiwu: ['绸缎'], miyan: ['粮食', '海盐', '蔗糖', '丁香'], daotie: ['刀剑', '火枪', '铁', '铜', '铁器'], simian: ['生丝', '印花棉布'], mutan: ['木材', '煤'], tangwu: ['漆器', '白瓷', '茶', '烟草'] },
  },
  大坂: {
    港: 'osaka', 栈: 'kezhan', 信: { 博多: 'xin-hakata', 长崎: 'xin-nagasaki', 江户: 'xin-edo', 釜山: 'xin-busan', 鹿儿岛: 'xin-kagoshima' },
    名产: 'tongchui',
    铺: { tongchui: ['铜'], miwen: ['粮食', '蔗糖', '海盐', '木材'], mianbu: ['印花棉布', '绸缎', '生丝', '漆器', '白瓷'], tiepao: ['火枪', '刀剑', '铁', '铁器'], yaozhong: ['丁香', '烟草'] },
  },
  // 泉州再往外两座：过黑水沟是台湾府，往南是广州。都还寻常
  台湾府: {
    港: 'taiwanfu', 栈: 'kezhan', 信: { 泉州: 'xin-quanzhou', 苏州: 'xin-suzhou' },
    名产: 'tangbu',
    铺: { tangbu: ['蔗糖'], lupi: ['鹿皮', '木材', '铁器'], miyan: ['粮食', '海盐'], buzhuang: ['生丝', '绸缎', '印花棉布'], zahuo: ['茶', '白瓷', '烟草'] },
  },
  广州: {
    港: 'guangzhou', 栈: 'kezhan', 信: { 泉州: 'xin-quanzhou', 巴达维亚: 'xin-batavia' },
    铺: { tiepu: ['铁器', '铁', '木材'], mitang: ['粮食', '蔗糖', '茶'], yanghang: ['丁香', '白瓷'], sichou: ['生丝', '绸缎', '印花棉布'] },
  },
  // 江南从苏州往外排：苏州是天下货物碰头的地方，宁波是它伸到海里的一只手
  苏州: {
    港: 'suzhou', 栈: 'kezhan', 信: { 宁波: 'xin-ningbo', 天津: 'xin-tianjin', 旅顺: 'xin-lushun', 台湾府: 'xin-taiwanfu' },
    外港: { 名: '刘河口', 进城: '换上乌篷船，顺着娄江摇进去，从水门进苏州。', 出城: '坐乌篷船顺娄江出去，到刘河口上大船。' },
    名产: 'xiufang',
    铺: { fengqiao: ['粮食', '蔗糖', '海盐'], xiufang: ['绣品'], chouduan: ['生丝', '绸缎', '印花棉布', '棉花'], tongtie: ['铁器', '铜', '刀剑'], muzhu: ['木材', '鹿皮'], ranfang: ['靛蓝'], chaci: ['茶', '烟草', '白瓷', '漆器'] },
  },
  // 京畿从天津往外排：旅顺隔着渤海，这时只是个避风的小渡口
  天津: {
    港: 'tianjin', 栈: 'kezhan', 信: { 苏州: 'xin-suzhou', 旅顺: 'xin-lushun' },
    外港: { 名: '大沽口', 进城: '换上小船，跟着潮水沿海河往上走，到三岔河口。', 出城: '坐小船顺海河下去，到大沽口上大船。' },
    名产: 'yanhao',
    铺: { yanhao: ['海盐'], liangdian: ['粮食', '蔗糖'], pihuo: ['鹿皮', '木材', '烟草'], tiepu: ['铁', '铁器'], choubu: ['羊毛', '绸缎', '生丝', '印花棉布'] },
  },
  旅顺: {
    港: 'lushun', 栈: 'kezhan', 信: { 天津: 'xin-tianjin', 苏州: 'xin-suzhou' },
    铺: { liangdou: ['粮食', '海盐', '蔗糖'], pizhang: ['鹿皮', '木材', '铁器'], zahuo: ['烟草', '印花棉布'] },
  },
  // 日本从长崎再往外：鹿儿岛，萨摩人和琉球人碰头的港
  鹿儿岛: {
    港: 'kagoshima', 栈: 'kezhan', 信: { 长崎: 'xin-nagasaki', 那霸: 'xin-naha', 大坂: 'xin-osaka' },
    名产: 'liuqiu',
    铺: { liuqiu: ['蔗糖'], yancao: ['烟草', '茶', '白瓷'], mitang: ['粮食', '海盐'], daotie: ['铁', '刀剑', '铁器', '铜'], shangwu: ['木材', '印花棉布', '生丝', '绸缎'] },
  },
  // 关东从江户往外排：将军脚下，什么都要从大坂运来
  江户: {
    港: 'edo', 栈: 'kezhan', 信: { 大坂: 'xin-osaka', 博多: 'xin-hakata' },
    名产: 'yanpu',
    铺: { mitang: ['粮食', '蔗糖'], yanpu: ['海盐'], wufu: ['绸缎', '生丝', '印花棉布'], wuju: ['刀剑', '火枪', '铁器', '铁', '铜'], muchang: ['木材', '鹿皮'], chayan: ['烟草', '茶', '漆器', '白瓷'] },
  },
  // 琉球和朝鲜各自成一方，都是夹在两个大国中间做买卖的
  那霸: {
    港: 'naha', 栈: 'kezhan', 信: { 福州: 'xin-fuzhou', 鹿儿岛: 'xin-kagoshima' },
    名产: 'heitang',
    铺: { heitang: ['蔗糖'], hongxing: ['印花棉布', '绸缎', '生丝'], miyan: ['粮食', '海盐'], tanghuo: ['烟草', '茶', '白瓷'], tiemu: ['木材', '铁', '铁器'] },
  },
  釜山: {
    港: 'busan', 栈: 'kezhan', 信: { 博多: 'xin-hakata', 大坂: 'xin-osaka' },
    名产: 'sihang',
    铺: { mianbu: ['印花棉布', '绸缎'], sihang: ['生丝'], migu: ['粮食', '海盐', '烟草'], piwu: ['鹿皮', '木材'], kaishi: ['铜', '铁', '铁器', '漆器'] },
  },
  埃尔米纳: {
    港: 'elmina', 栈: 'kezhan', 信: { 阿姆斯特丹: 'xin-amsterdam', 萨尔瓦多: 'xin-salvador', 维达: 'xin-ouidah' },
    名产: 'jinsha',
    铺: { liangshi: ['粮食', '蔗糖', '葡萄酒'], baolei: ['羊毛', '呢绒'], tieqi: ['铁'], xiangya: ['木材', '巴西木', '象牙'], zahuo: ['烟草'], jinsha: ['金砂'] },
  },
  萨尔瓦多: {
    港: 'salvador', 栈: 'kezhan', 信: { 里斯本: 'xin-lisbon', 埃尔米纳: 'xin-elmina', 丰沙尔: 'xin-funchal', 累西腓: 'xin-recife', 里约热内卢: 'xin-rio', 维达: 'xin-ouidah' },
    名产: 'tangcang',
    铺: { liangshi: ['粮食', '海盐', '葡萄酒'], tangcang: ['蔗糖'], tiepu: ['铁', '铁器'], mucang: ['木材', '巴西木'], yanhang: ['烟草'], zhubao: ['象牙', '金砂'], zahuo: ['花砖'] },
  },
  哈瓦那: {
    港: 'havana', 栈: 'kezhan', 信: { 加的斯: 'xin-cadiz', 韦拉克鲁斯: 'xin-veracruz', 卡塔赫纳: 'xin-cartagena' },
    名产: 'tanghang',
    铺: { liangshi: ['粮食', '海盐', '葡萄酒'], tanghang: ['蔗糖'], chuanchang: ['铁', '铁器'], yindihang: ['胭脂虫红', '靛蓝', '水银', '木材'], yanhang: ['烟草'] },
  },
  韦拉克鲁斯: {
    港: 'veracruz', 栈: 'kezhan', 信: { 加的斯: 'xin-cadiz', 哈瓦那: 'xin-havana', 阿卡普尔科: 'xin-acapulco' },
    名产: 'shuiyin',
    铺: { liangshi: ['粮食', '蔗糖', '海盐', '葡萄酒'], muliao: ['木材', '鹿皮', '铁'], yanzhi: ['胭脂虫红', '靛蓝'], shuiyin: ['水银'], tangyan: ['烟草'], zahuo: ['珍珠', '花砖'] },
  },
  // ── 非洲、美洲、澳洲：方案先定，图还在造 ──
  波士顿: {
    港: 'boston', 栈: 'kezhan', 信: { 伦敦: 'xin-london', 里斯本: 'xin-lisbon', 纽约: 'xin-new-york', 查尔斯顿: 'xin-charleston' },
    名产: 'weigan',
    铺: { yuyan: ['粮食', '海盐', '蔗糖', '葡萄酒'], weigan: ['木材'], tiejiang: ['铁', '铁器', '铜', '火枪'], bujing: ['琥珀', '烟草'], yanghuo: ['花砖', '水晶杯', '白瓷', '自鸣钟'], buhang: ['呢绒', '印花棉布'], pihuo: ['鹿皮'] },
  },
  纽约: {
    港: 'new-york', 栈: 'kezhan', 信: { 波士顿: 'xin-boston', 丰沙尔: 'xin-funchal' },
    名产: 'mianfen',
    铺: { mianfen: ['粮食'], jiuyan: ['葡萄酒', '海盐'], pihuo: ['鹿皮', '木材', '巴西木'], tiepu: ['铁', '铜', '铁器'], yancao: ['烟草', '琥珀'], helan: ['花砖', '水晶杯', '白瓷', '呢绒', '羊毛', '印花棉布'] },
  },
  查尔斯顿: {
    港: 'charleston', 栈: 'kezhan', 信: { 波士顿: 'xin-boston', 布里斯托尔: 'xin-bristol' },
    名产: 'pizhan',
    铺: { pizhan: ['鹿皮'], mitang: ['粮食', '蔗糖', '海盐', '葡萄酒'], shihai: ['琥珀', '木材'], tieqi: ['铁器', '铜', '黄铜', '火枪'], faguo: ['花砖', '水晶杯', '呢绒'] },
  },
  阿卡普尔科: {
    港: 'acapulco', 栈: 'kezhan', 信: { 马尼拉: 'xin-manila', 韦拉克鲁斯: 'xin-veracruz', 利马: 'xin-lima' },
    名产: 'dianlan',
    铺: { dafan: ['绸缎', '生丝', '白瓷', '漆器'], dianlan: ['靛蓝'], zhenzhu: ['珍珠'], liangjiu: ['粮食', '蔗糖', '葡萄酒'], pimu: ['鹿皮', '铜', '铁器'] },
  },
  卡塔赫纳: {
    港: 'cartagena', 栈: 'kezhan', 信: { 加的斯: 'xin-cadiz', 哈瓦那: 'xin-havana', 利马: 'xin-lima' },
    名产: 'jinpu',
    铺: { jinpu: ['金砂'], shuiyin: ['水银', '乳香', '靛蓝', '胭脂虫红'], liangshi: ['粮食', '蔗糖', '葡萄酒', '海盐'], pimu: ['鹿皮', '木材'], chouduan: ['绸缎', '生丝'], yanzhuan: ['烟草', '花砖'], tiepu: ['铁器'] },
  },
  利马: {
    港: 'lima', 栈: 'kezhan', 信: { 卡塔赫纳: 'xin-cartagena', 阿卡普尔科: 'xin-acapulco', 里约热内卢: 'xin-rio' },
    外港: { 名: '卡亚俄', 进城: '换上骡车，沿着白土路走两个时辰，进利马。', 出城: '坐骡车下到卡亚俄，上大船。', 牲口: '骡' },
    名产: 'jiuhang',
    铺: { jiuhang: ['葡萄酒'], liangshi: ['粮食', '蔗糖', '海盐'], yangtuo: ['羊毛', '绸缎'], tongjiang: ['铜', '铁器'], shuiyin: ['水银', '靛蓝', '胭脂虫红'], zhenzhu: ['珍珠', '金砂'], pimu: ['鹿皮', '木材', '巴西木'], yancao: ['烟草'] },
  },
  累西腓: {
    港: 'recife', 栈: 'kezhan', 信: { 里斯本: 'xin-lisbon', 萨尔瓦多: 'xin-salvador', 罗安达: 'xin-luanda' },
    名产: 'tanghang',
    铺: { tanghang: ['蔗糖'], liangjiu: ['粮食', '葡萄酒', '海盐'], muliao: ['巴西木', '木材', '鹿皮'], xiangzhi: ['乳香', '烟草'], huazhuan: ['花砖'], tongtie: ['铁器'] },
  },
  里约热内卢: {
    港: 'rio', 栈: 'kezhan', 信: { 利马: 'xin-lima', 萨尔瓦多: 'xin-salvador', 罗安达: 'xin-luanda' },
    名产: 'jinsha',
    铺: { jinsha: ['金砂'], tieqi: ['铁器'], liangrou: ['粮食', '蔗糖', '葡萄酒', '海盐'], pimu: ['鹿皮', '木材', '巴西木'], yanzhuan: ['烟草'] },
  },
  维达: {
    港: 'ouidah', 栈: 'kezhan', 信: { 埃尔米纳: 'xin-elmina', 萨尔瓦多: 'xin-salvador' },
    名产: 'bushi',
    铺: { bushi: ['印花棉布'], liangyan: ['粮食', '海盐', '蔗糖', '葡萄酒'], xiangya: ['象牙', '金砂'], yancao: ['烟草', '巴西木'], tieqi: ['铁器'] },
  },
  罗安达: {
    港: 'luanda', 栈: 'kezhan', 信: { 里约热内卢: 'xin-rio', 累西腓: 'xin-recife' },
    名产: 'yanyan',
    铺: { yanyan: ['海盐'], xiangya: ['象牙', '金砂'], liangjiu: ['粮食', '葡萄酒', '蔗糖'], pimu: ['鹿皮', '木材', '巴西木'], zahuo: ['烟草', '花砖'] },
  },
  开普敦: {
    港: 'cape-town', 栈: 'kezhan', 信: { 阿姆斯特丹: 'xin-amsterdam', 巴达维亚: 'xin-batavia' },
    名产: 'jiuzhuang',
    铺: { jiuzhuang: ['葡萄酒'], caiyuan: ['粮食', '蔗糖'], yangmao: ['羊毛', '呢绒'], piyan: ['鹿皮', '烟草'], gongsi: ['丁香', '靛蓝', '白瓷', '漆器', '地图册'], xiangya: ['象牙', '琥珀'], tiejiang: ['铁器', '火枪'] },
  },
  蒙巴萨: {
    港: 'mombasa', 栈: 'kezhan', 信: { 马斯喀特: 'xin-muscat', 苏拉特: 'xin-surat', 桑给巴尔: 'xin-zanzibar' },
    名产: 'xiangya',
    铺: { xiangya: ['象牙'], jintie: ['金砂', '铁', '铁器'], hongshu: ['木材'], liangtang: ['粮食', '蔗糖'], bupu: ['印花棉布'], xiangka: ['乳香', '丁香', '靛蓝', '咖啡'] },
  },
  桑给巴尔: {
    港: 'zanzibar', 栈: 'kezhan', 信: { 蒙巴萨: 'xin-mombasa', 摩卡: 'xin-mocha' },
    名产: 'shuzhi',
    铺: { shuzhi: ['乳香'], daotang: ['粮食', '蔗糖'], xiangya: ['象牙', '金砂'], kadian: ['咖啡', '靛蓝'], ganbu: ['木材', '印花棉布'] },
  },
  开罗: {
    港: 'cairo', 栈: 'kezhan', 信: { 君士坦丁堡: 'xin-constantinople', 马赛: 'xin-marseille', 突尼斯: 'xin-tunis', 摩卡: 'xin-mocha' },
    外港: { 名: '亚历山大', 进城: '换上尼罗河的三角帆小船，逆水走六天，到布拉克码头。', 出城: '坐小船顺尼罗河下去，到亚历山大上大船。' },
    名产: 'yinhua',
    铺: { yinhua: ['印花棉布'], gucang: ['粮食', '蔗糖'], hanhali: ['棉花', '羊毛', '呢绒', '绸缎', '地毯'], kafei: ['咖啡', '烟草'], xiangyao: ['靛蓝', '水银'], pimu: ['鹿皮', '木材'], tongjiang: ['铜', '铁器'], zaofang: ['月桂皂'] },
  },
  突尼斯: {
    港: 'tunis-1700', 栈: 'kezhan', 信: { 开罗: 'xin-cairo', 里窝那: 'xin-livorno' },
    外港: { 名: '古莱特', 进城: '换平底小船划过一片浅湖，惊起一群火烈鸟，到海门。', 出城: '坐小船过浅湖，到古莱特上大船。' },
    名产: 'hongmao',
    铺: { hongmao: ['呢绒'], liangyan: ['粮食', '蔗糖', '海盐'], simao: ['羊毛', '绸缎', '生丝'], xiangyao: ['靛蓝', '水银', '胭脂虫红'], pihuo: ['鹿皮'], shanhu: ['红珊瑚'], kayan: ['咖啡', '烟草'] },
  },
  达尔文: {
    港: 'darwin', 栈: 'kezhan', 信: { 巴达维亚: 'xin-batavia', 马尼拉: 'xin-manila' },
    名产: 'haishen',
    铺: { haishen: ['海参'], mipeng: ['粮食', '蔗糖'], tiebu: ['铁器', '铁', '印花棉布'], ciyan: ['白瓷', '烟草'], beike: ['珍珠', '木材'] },
  },
};
export const 城们: Record<string, 城型> = Object.fromEntries(Object.entries(方案).filter(([, 城]) => !城.未造));
/** 这座城的铺子里摆着的货 */
export const 摆着 = (城: string): string[] => Object.values(城们[城]?.铺 ?? {}).flat();
