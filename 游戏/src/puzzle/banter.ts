// 10 港酒馆人文见闻录、6 名核心航海士里程碑弧光、甲板值更大洋夜话 + 确定性查询。
// Setting: the 1550s Atlantic and Maghreb–Iberian coasts. Plain history, no supernatural (D7).
// Pure data + pure functions. Plain-node importable: no DOM / three.js; picks use a local integer hash, never global randomness or the clock.
import type { DayPeriod, DebateLine, Emotion, SpotPeriod } from './debate.ts';
import type { MateId, PuzzlePortId } from './journal.ts';
import type { PuzzleProgressSnapshot } from './progress.ts';

export type LoreTag = 'trade' | 'weather' | 'history' | 'mystery';
/** Sea state for night-watch banter (literal union; deliberately not imported from src/sail). */
export type BanterSeaHazard = 'clear' | 'squall' | 'storm-front' | 'fog-bank' | 'doldrums';

export type TavernLoreEntry = {
  id: string;
  portId: PuzzlePortId;
  period: SpotPeriod;
  speakerRoleZh: string;
  portraitKey: string;
  emotion: Emotion;
  tag: LoreTag;
  text: string;
  relatedGoodId?: string;
  /** rumour that foreshadows an unsolved case */
  relatedCaseId?: string;
  /** rumour that foreshadows an unexplored ruin */
  relatedExpeditionId?: string;
};

export type MateMilestone = 'enlist' | 'homePort' | 'promotion';

export type MateDialogueArc = {
  mateId: MateId;
  milestone: MateMilestone;
  titleZh: string;
  lines: readonly DebateLine[];
  /** only on 'homePort' */
  homePortId?: PuzzlePortId;
  hintCoinBonus?: number;
  loyaltyGain?: number;
};

export type MateArcSet = {
  homePortId: PuzzlePortId;
  enlist: MateDialogueArc;
  homePort: MateDialogueArc;
  promotion: MateDialogueArc;
};

export type SeaWatchBanter = {
  id: string;
  titleZh: string;
  requiredMates: readonly MateId[];
  preferredHazards?: readonly BanterSeaHazard[];
  lines: readonly DebateLine[];
};

const L = (speakerId: string, emotion: Emotion, text: string): DebateLine => ({
  speakerId,
  portraitKey: speakerId === 'player' ? 'hero-qsir' : speakerId,
  emotion,
  text,
});

// ---------------------------------------------------------------------------
// 1. Tavern lore of the 10 ports
// ---------------------------------------------------------------------------

export const PORT_TAVERN_LORE: readonly TavernLoreEntry[] = [
  // Lisbon
  {
    id: 'lore-lisbon-casa-da-india',
    portId: 'lisbon',
    period: 'day',
    speakerRoleZh: '印度商馆抄写员',
    portraitKey: 'npc-lisbon-clerk',
    emotion: 'confident',
    tag: 'trade',
    text: '印度商馆里每一袋胡椒都要过秤、登册、交王室的份子。从果阿回来的大船一靠岸，整条河岸街的秤都不够用。',
  },
  {
    id: 'lore-lisbon-tagus-bar',
    portId: 'lisbon',
    period: 'dawn',
    speakerRoleZh: '塔霍河老舵手',
    portraitKey: 'npc-lisbon-old-helmsman',
    emotion: 'neutral',
    tag: 'weather',
    text: '出塔霍河口别贪快：等退潮、等北风。夏天的北风一阵阵往南吹，正好送船出沙洲；逆着潮水硬闯，龙骨就交给沙洲了。',
  },
  {
    id: 'lore-lisbon-1531',
    portId: 'lisbon',
    period: 'any',
    speakerRoleZh: '酒馆老板娘',
    portraitKey: 'npc-lisbon-tavern-keeper',
    emotion: 'sweat',
    tag: 'history',
    text: '一五三一年那场大地震，我娘说河里的水先退后涨，整条街的房子都塌了。如今新盖的屋子，墙都砌得更厚。',
  },
  {
    id: 'lore-lisbon-santa-clara',
    portId: 'lisbon',
    period: 'night',
    speakerRoleZh: '醉醺醺的搬运工',
    portraitKey: 'npc-lisbon-porter',
    emotion: 'sweat',
    tag: 'mystery',
    text: '怪事……账上说「圣克拉拉号」在休达外海沉了，可我分明见那条船三月里还拴在码头上，压的是石头，不是盐。',
    relatedGoodId: 'rock-salt',
    relatedCaseId: 'case-01-lisbon-ceuta-salt',
  },
  // Lagos
  {
    id: 'lore-lagos-tuna-traps',
    portId: 'lagos',
    period: 'dawn',
    speakerRoleZh: '金枪鱼网场渔夫',
    portraitKey: 'npc-lagos-fisherman',
    emotion: 'confident',
    tag: 'trade',
    text: '春末金枪鱼成群游进海峡，阿尔加维沿岸的定置网一拉就是满满一网。腌好的鱼干装桶，能一路卖到热那亚。',
    relatedGoodId: 'dried-fish',
  },
  {
    id: 'lore-lagos-gil-eanes',
    portId: 'lagos',
    period: 'any',
    speakerRoleZh: '码头老领航员',
    portraitKey: 'npc-lagos-pilot',
    emotion: 'neutral',
    tag: 'history',
    text: '一百多年前，拉古什人吉尔·埃亚内斯头一个绕过博哈多尔角。那以前，人人都说过了那道浅滩就回不来；他回来了，还带回几株海边的野草作证。',
  },
  {
    id: 'lore-lagos-levante',
    portId: 'lagos',
    period: 'dusk',
    speakerRoleZh: '修帆匠',
    portraitKey: 'npc-lagos-sailmaker',
    emotion: 'sweat',
    tag: 'weather',
    text: '东风一刮起来，往海峡去的船全堵在这儿。我这帆布一天能卖出平时三天的量——都是在外头抢风折航扯破的。',
  },
  {
    id: 'lore-lagos-old-chart',
    portId: 'lagos',
    period: 'night',
    speakerRoleZh: '制图坊学徒',
    portraitKey: 'npc-lagos-apprentice',
    emotion: 'shocked',
    tag: 'mystery',
    text: '师父那张旧海图上，直布罗陀巨岩脚下用红墨画了个小圈，旁边写着「可避东风」。我问他那是什么，他只叫我别多嘴。',
    relatedExpeditionId: 'exp-gibraltar-tide-vault',
  },
  // Cádiz
  {
    id: 'lore-cadiz-gadir',
    portId: 'cadiz',
    period: 'any',
    speakerRoleZh: '修道院藏书员',
    portraitKey: 'npc-cadiz-librarian',
    emotion: 'neutral',
    tag: 'history',
    text: '加的斯是腓尼基人建的城，古称「加迪尔」，比罗马还老。城外沙里偶尔还能挖出他们的陶罐。',
  },
  {
    id: 'lore-cadiz-jerez-wine',
    portId: 'cadiz',
    period: 'day',
    speakerRoleZh: '酒商',
    portraitKey: 'npc-cadiz-wine-merchant',
    emotion: 'confident',
    tag: 'trade',
    text: '赫雷斯的葡萄酒装进橡木桶，越洋越醇。去新大陆的船队，十条里有九条舱底压着我们的酒。',
    relatedGoodId: 'wine',
  },
  {
    id: 'lore-cadiz-flota',
    portId: 'cadiz',
    period: 'dusk',
    speakerRoleZh: '港务所书记',
    portraitKey: 'npc-cadiz-harbor-scribe',
    emotion: 'sweat',
    tag: 'trade',
    text: '西印度船队要在塞维利亚商务厅登记，可大船吃水深，瓜达尔基维尔河口的沙洲难过，不少船最后还是在我们湾里装卸。',
  },
  {
    id: 'lore-cadiz-rock-cave',
    portId: 'cadiz',
    period: 'night',
    speakerRoleZh: '老领航员',
    portraitKey: 'npc-cadiz-pilot',
    emotion: 'neutral',
    tag: 'mystery',
    text: '巨岩东边有个海蚀洞，涨潮时只露半个口子。我年轻时躲东风进去过一次，里头的石壁上刻着阿拉伯字和一道道刻线，像是量潮水用的。',
    relatedExpeditionId: 'exp-gibraltar-tide-vault',
  },
  // Ceuta
  {
    id: 'lore-ceuta-1415',
    portId: 'ceuta',
    period: 'any',
    speakerRoleZh: '城防老兵',
    portraitKey: 'npc-ceuta-veteran',
    emotion: 'confident',
    tag: 'history',
    text: '一四一五年若昂一世的舰队拿下休达，葡萄牙人从此在非洲站住了脚。可城墙外头的山，到今天也不归我们管。',
  },
  {
    id: 'lore-ceuta-coral',
    portId: 'ceuta',
    period: 'day',
    speakerRoleZh: '珊瑚匠',
    portraitKey: 'npc-ceuta-coral-cutter',
    emotion: 'neutral',
    tag: 'trade',
    text: '休达外海的红珊瑚是一等货。潜水的捞上来，我们磨成念珠和小雕件，热那亚人和威尼斯人抢着要。',
    relatedGoodId: 'coral',
  },
  {
    id: 'lore-ceuta-levanter-cloud',
    portId: 'ceuta',
    period: 'dawn',
    speakerRoleZh: '望楼守卫',
    portraitKey: 'npc-ceuta-watchman',
    emotion: 'neutral',
    tag: 'weather',
    text: '对岸巨岩顶上要是挂起一面白云旗，就是东风来了。那几天海峡里雾气重，出港的船得多派个人在船头看水。',
  },
  {
    id: 'lore-ceuta-green-wax',
    portId: 'ceuta',
    period: 'night',
    speakerRoleZh: '商会门房',
    portraitKey: 'npc-ceuta-doorman',
    emotion: 'sweat',
    tag: 'mystery',
    text: '优素福先生只用绿蜡封信，这是全休达都知道的。可里斯本行会那边，偏偏拿出一份盖红蜡的舱单，说是他封的……',
    relatedCaseId: 'case-01-lisbon-ceuta-salt',
  },
  // Tunis
  {
    id: 'lore-tunis-1535',
    portId: 'tunis',
    period: 'any',
    speakerRoleZh: '集市老鞋匠',
    portraitKey: 'npc-tunis-cobbler',
    emotion: 'sweat',
    tag: 'history',
    text: '一五三五年皇帝的舰队打进来，城里乱了三天。后来哈夫斯的苏丹又坐回宫里，可拉古莱特要塞上，至今飘着西班牙的旗。',
  },
  {
    id: 'lore-tunis-souk',
    portId: 'tunis',
    period: 'day',
    speakerRoleZh: '地毯商',
    portraitKey: 'npc-tunis-carpet-seller',
    emotion: 'confident',
    tag: 'trade',
    text: '南方草原的羊毛地毯、绿洲的椰枣，都从这条集市街出海。看见这道羊毛的结了吗？一寸里打一百个结，才配叫好毯子。',
    relatedGoodId: 'carpet',
  },
  {
    id: 'lore-tunis-aqueduct',
    portId: 'tunis',
    period: 'dusk',
    speakerRoleZh: '水渠看守',
    portraitKey: 'npc-tunis-aqueduct-keeper',
    emotion: 'neutral',
    tag: 'history',
    text: '罗马人从扎格万山一路修了石砌水渠，把泉水送到迦太基。渠拱如今断了好几段，可留下的部分，还能看出当年的坡度一丝不差。',
  },
  {
    id: 'lore-tunis-cistern',
    portId: 'tunis',
    period: 'night',
    speakerRoleZh: '清真寺藏书室的学生',
    portraitKey: 'npc-tunis-student',
    emotion: 'shocked',
    tag: 'mystery',
    text: '老师说，城破那年有位学者把星盘藏进了迦太基的旧蓄水池，还画了张水闸次序图。可那池子半淹着，谁也不知道该先开哪道闸。',
    relatedExpeditionId: 'exp-carthage-cistern',
  },
  // Funchal
  {
    id: 'lore-funchal-fennel',
    portId: 'funchal',
    period: 'any',
    speakerRoleZh: '修道院园丁',
    portraitKey: 'npc-funchal-gardener',
    emotion: 'neutral',
    tag: 'history',
    text: '「丰沙尔」就是茴香的意思。当年扎尔科的人上岸，满山都是野茴香，城就这么叫开了。',
  },
  {
    id: 'lore-funchal-sugar-mills',
    portId: 'funchal',
    period: 'day',
    speakerRoleZh: '糖厂监秤官',
    portraitKey: 'npc-funchal-weighmaster',
    emotion: 'sweat',
    tag: 'trade',
    text: '马德拉的糖一度是欧洲最好的，可如今巴西和圣多美的糖便宜得多，山坡上的甘蔗田一年年改种葡萄了。',
    relatedGoodId: 'cane-sugar',
  },
  {
    id: 'lore-funchal-levadas',
    portId: 'funchal',
    period: 'dawn',
    speakerRoleZh: '引水渠工',
    portraitKey: 'npc-funchal-levada-man',
    emotion: 'confident',
    tag: 'weather',
    text: '岛北边雨多，南边日头足。我们沿着山腰凿石渠，把北坡的水一路引到南边的甘蔗田——走一趟渠，得在悬崖边上爬一整天。',
  },
  {
    id: 'lore-funchal-quarantine',
    portId: 'funchal',
    period: 'night',
    speakerRoleZh: '码头更夫',
    portraitKey: 'npc-funchal-watchman',
    emotion: 'shocked',
    tag: 'mystery',
    text: '封港那几夜，佩斯塔纳家的仓库后门可一刻没闲着，一车车糖往里拉。说是闹瘟疫，可病人一个也没抬出来过。',
    relatedGoodId: 'cane-sugar',
    relatedCaseId: 'case-02-funchal-sugar-quarantine',
  },
  // Safi
  {
    id: 'lore-safi-1541',
    portId: 'safi',
    period: 'any',
    speakerRoleZh: '陶匠',
    portraitKey: 'npc-safi-potter',
    emotion: 'neutral',
    tag: 'history',
    text: '葡萄牙人一五四一年撤出萨菲，城堡还在海边立着。如今港口归萨阿德王朝的苏丹，可来做生意的基督徒船一条也没少。',
  },
  {
    id: 'lore-safi-pottery',
    portId: 'safi',
    period: 'day',
    speakerRoleZh: '陶窑工头',
    portraitKey: 'npc-safi-kiln-master',
    emotion: 'confident',
    tag: 'trade',
    text: '萨菲的陶土细，烧出来的釉色青绿发亮。盘子、水罐、瓷砖，整船整船运去里斯本和塞维利亚。',
    relatedGoodId: 'ceramics',
  },
  {
    id: 'lore-safi-bitter-well',
    portId: 'safi',
    period: 'dusk',
    speakerRoleZh: '运水的驴夫',
    portraitKey: 'npc-safi-water-carrier',
    emotion: 'sweat',
    tag: 'mystery',
    text: '城外那口老井的水又苦又咸，本地人只拿来饮牲口。前阵子有条北返的大船图便宜，整舱都灌了那井的水……',
    relatedCaseId: 'case-02-funchal-sugar-quarantine',
  },
  // Las Palmas
  {
    id: 'lore-las-palmas-columbus',
    portId: 'las-palmas',
    period: 'any',
    speakerRoleZh: '船坞老木匠',
    portraitKey: 'npc-las-palmas-carpenter',
    emotion: 'confident',
    tag: 'history',
    text: '一四九二年那个热那亚人往西去之前，就在大加那利修过船舵。我师父的师父还给他削过木钉呢——至少师父是这么说的。',
  },
  {
    id: 'lore-las-palmas-trades',
    portId: 'las-palmas',
    period: 'dawn',
    speakerRoleZh: '领航员',
    portraitKey: 'npc-las-palmas-pilot',
    emotion: 'neutral',
    tag: 'weather',
    text: '从这儿往南往西，东北风一年到头稳稳地吹，船只管顺风走。回欧洲可就得绕到北边亚速尔那头，借西风回来。',
  },
  {
    id: 'lore-las-palmas-sugar',
    portId: 'las-palmas',
    period: 'day',
    speakerRoleZh: '糖锭商',
    portraitKey: 'npc-las-palmas-sugar-trader',
    emotion: 'neutral',
    tag: 'trade',
    text: '大加那利的糖按阿罗巴论价，白糖锭、红糖锭分箱装。箱子上的标签可得看仔细，以次充好的事，码头上天天有。',
    relatedGoodId: 'cane-sugar',
  },
  {
    id: 'lore-las-palmas-tonnage',
    portId: 'las-palmas',
    period: 'night',
    speakerRoleZh: '海关小吏',
    portraitKey: 'npc-las-palmas-customs-clerk',
    emotion: 'sweat',
    tag: 'mystery',
    text: '佛得角来的包税商说圣卢西亚号在我们这儿偷卖了三十吨盐？可我们的登记簿上明明白白：六十吨，一吨不多。',
    relatedGoodId: 'rock-salt',
    relatedCaseId: 'case-03-ribeira-salt-seal',
  },
  // Angra
  {
    id: 'lore-angra-fleets',
    portId: 'angra',
    period: 'any',
    speakerRoleZh: '港务官',
    portraitKey: 'npc-angra-harbor-officer',
    emotion: 'confident',
    tag: 'trade',
    text: '从印度回来的大船、从西印度回来的银船，都要在安格拉补水补粮。港湾里一次停十几条大船，是常有的事。',
  },
  {
    id: 'lore-angra-woad',
    portId: 'angra',
    period: 'day',
    speakerRoleZh: '染料商',
    portraitKey: 'npc-angra-dye-merchant',
    emotion: 'neutral',
    tag: 'trade',
    text: '亚速尔的菘蓝晒干捣碎，就是上好的蓝染料。佛兰德斯的织布坊离不开它，一船能换回一船的呢绒。',
  },
  {
    id: 'lore-angra-westerlies',
    portId: 'angra',
    period: 'dusk',
    speakerRoleZh: '老水手',
    portraitKey: 'npc-angra-old-sailor',
    emotion: 'sweat',
    tag: 'weather',
    text: '冬天的西风一起，浪头能打上港口的炮台。秋分以后还没回到这儿的船，就只能祈祷了。',
  },
  {
    id: 'lore-angra-basalt-cave',
    portId: 'angra',
    period: 'night',
    speakerRoleZh: '采贝女人',
    portraitKey: 'npc-angra-shell-gatherer',
    emotion: 'shocked',
    tag: 'mystery',
    text: '南边那座大岛的黑崖下有个海洞，晴天正午，洞里会有一道光照到石门上。老人说那是领航人藏东西的地方，进去的人得懂潮水。',
    relatedExpeditionId: 'exp-azores-lighthouse-cave',
  },
  // Ribeira Grande
  {
    id: 'lore-ribeira-pelourinho',
    portId: 'ribeira-grande',
    period: 'any',
    speakerRoleZh: '市政书记',
    portraitKey: 'npc-ribeira-scribe',
    emotion: 'neutral',
    tag: 'history',
    text: '广场上那根大理石柱是王室立的刑柱，城里的公告、罚令都在那儿宣读。这城比几内亚海岸上任何一座葡萄牙城都老。',
  },
  {
    id: 'lore-ribeira-harmattan',
    portId: 'ribeira-grande',
    period: 'dawn',
    speakerRoleZh: '码头挑夫',
    portraitKey: 'npc-ribeira-porter',
    emotion: 'sweat',
    tag: 'weather',
    text: '干季从大陆吹来的风裹着沙，天是黄的，海也是黄的。这时候测太阳高度，可得等风沙落下去。',
  },
  {
    id: 'lore-ribeira-salt-islands',
    portId: 'ribeira-grande',
    period: 'day',
    speakerRoleZh: '盐场工头',
    portraitKey: 'npc-ribeira-salt-foreman',
    emotion: 'confident',
    tag: 'trade',
    text: '马约岛和萨尔岛的盐田，太阳一晒就结出白花花的盐。路过的船都来装盐压舱，到了欧洲就是一笔好买卖。',
    relatedGoodId: 'rock-salt',
  },
  {
    id: 'lore-ribeira-mirrored-seal',
    portId: 'ribeira-grande',
    period: 'night',
    speakerRoleZh: '锡匠',
    portraitKey: 'npc-ribeira-pewterer',
    emotion: 'sweat',
    tag: 'mystery',
    text: '包税商的追缴令上那枚铅封……我干了一辈子锡活，一眼就觉得不对劲。可他是王室包税人，谁敢说话？',
    relatedCaseId: 'case-03-ribeira-salt-seal',
  },
];

// ---------------------------------------------------------------------------
// 2. Mate milestone arcs
// ---------------------------------------------------------------------------

export const MATE_ARCS: Readonly<Record<MateId, MateArcSet>> = {
  'mate-inacio': {
    homePortId: 'lisbon',
    enlist: {
      mateId: 'mate-inacio',
      milestone: 'enlist',
      titleZh: '塔霍河的老舵手',
      lines: [
        L('mate-inacio', 'neutral', '我在塔霍河口掌舵三十年，哪片沙洲什么时候露头，闭着眼都知道。'),
        L('mate-inacio', 'confident', '你这条船底子不错，就是缆绳该换了。交给我，下个月它就能顶着风出海。'),
        L('player', 'confident', '那就请你做大副，伊纳西奥。'),
      ],
      loyaltyGain: 5,
    },
    homePort: {
      mateId: 'mate-inacio',
      milestone: 'homePort',
      homePortId: 'lisbon',
      titleZh: '贝伦塔下的晨潮',
      lines: [
        L('mate-inacio', 'neutral', '看那座塔，我年轻时它才刚盖好。那会儿我跟着师父在河口引船，一天能来回三趟。'),
        L('mate-inacio', 'sweat', '师父走的那年，把他的风簿留给了我。上面一笔一笔，全是这条河的脾气。'),
        L('mate-inacio', 'confident', '今天退潮早，北风也正好——咱们趁这口气出河，一刻也别耽搁。'),
      ],
      loyaltyGain: 10,
    },
    promotion: {
      mateId: 'mate-inacio',
      milestone: 'promotion',
      titleZh: '老舵手的第一面旗',
      lines: [
        L('player', 'confident', '伊纳西奥，这条船交给你了。分舰队，由你带。'),
        L('mate-inacio', 'shocked', '我？我一辈子都在别人船上掌舵……'),
        L('mate-inacio', 'confident', '好。我把师父的风簿钉在舵轮边上——这面旗，我不会让它在沙洲上折了。'),
      ],
      loyaltyGain: 15,
    },
  },
  'mate-beatriz': {
    homePortId: 'lagos',
    enlist: {
      mateId: 'mate-beatriz',
      milestone: 'enlist',
      titleZh: '星图与测纬盘',
      lines: [
        L('mate-beatriz', 'confident', '你能在正午把太阳高度算准到半度，我就跟你走。航海长要的是会看天的人。'),
        L('player', 'neutral', '那你呢？'),
        L('mate-beatriz', 'confident', '我？给我一具象限仪和一张晴夜，我能告诉你船在哪条纬线上，误差比半度还小。'),
      ],
      hintCoinBonus: 1,
      loyaltyGain: 5,
    },
    homePort: {
      mateId: 'mate-beatriz',
      milestone: 'homePort',
      homePortId: 'lagos',
      titleZh: '拉古什的制图坊',
      lines: [
        L('mate-beatriz', 'neutral', '那间临街的铺子，就是我学画海图的地方。师父总说，海图上画错一条岸线，就会有一条船回不了家。'),
        L('mate-beatriz', 'sweat', '他不肯收女徒弟，我就天天站在窗外看。站了一整个冬天，他才让我进门。'),
        L('mate-beatriz', 'confident', '今天我要把这一路新测的纬度送给他——让他看看，女徒弟画的海图也一样准。'),
      ],
      hintCoinBonus: 1,
      loyaltyGain: 10,
    },
    promotion: {
      mateId: 'mate-beatriz',
      milestone: 'promotion',
      titleZh: '自己的航线',
      lines: [
        L('player', 'confident', '碧翠丝，从今天起，你带一条船，走你自己画的航线。'),
        L('mate-beatriz', 'shocked', '……你真敢把船交给一个航海长，而不是一个老船长？'),
        L('mate-beatriz', 'confident', '那就看着吧。我会把每一处新测的岸线都标上去——这片海，迟早要照着我的图来走。'),
      ],
      loyaltyGain: 15,
    },
  },
  'mate-yusuf': {
    homePortId: 'ceuta',
    enlist: {
      mateId: 'mate-yusuf',
      milestone: 'enlist',
      titleZh: '两岸的账本',
      lines: [
        L('mate-yusuf', 'neutral', '我在休达长大，两岸的话都会说，两岸的秤也都认得。哪家商人的砝码轻了一钱，我一掂就知道。'),
        L('mate-yusuf', 'sweat', '你肯把一个休达商算师请上船，这份信任我记着。不过账是账——船上的每一枚金币，我都会算清楚。'),
        L('player', 'confident', '正合我意，主计长。'),
      ],
      loyaltyGain: 5,
    },
    homePort: {
      mateId: 'mate-yusuf',
      milestone: 'homePort',
      homePortId: 'ceuta',
      titleZh: '绿蜡与旧印戒',
      lines: [
        L('mate-yusuf', 'neutral', '这枚印戒是我父亲的。他说，商人的封蜡就是他的脸面，绿蜡一封，两岸都认。'),
        L('mate-yusuf', 'sweat', '在两岸做生意，最怕有人仿你的封。我父亲年轻时就被假蜡封坑过一回，赔光了一整船橄榄油。'),
        L('mate-yusuf', 'confident', '所以这枚印戒我从不离手。走，我请大家去吃海峡里最好的烤沙丁鱼——这一顿，不记账。'),
      ],
      loyaltyGain: 10,
    },
    promotion: {
      mateId: 'mate-yusuf',
      milestone: 'promotion',
      titleZh: '商算师的船',
      lines: [
        L('player', 'confident', '优素福，这条货船归你指挥。赚多赚少，你说了算。'),
        L('mate-yusuf', 'shocked', '一个算账的当船长？……人家会笑话的。'),
        L('mate-yusuf', 'confident', '让他们笑吧。等年底对账的时候，看谁笑得出来。'),
      ],
      loyaltyGain: 15,
    },
  },
  'mate-helena': {
    homePortId: 'funchal',
    enlist: {
      mateId: 'mate-helena',
      milestone: 'enlist',
      titleZh: '药箱与柠檬',
      lines: [
        L('mate-helena', 'neutral', '远航的船，死在风暴里的人少，死在牙龈出血、腿脚浮肿上的人多。'),
        L('mate-helena', 'confident', '我的条件只有一个：每到一个港口，先让我采买鲜果和蔬菜。柠檬、橙子，多多益善。'),
        L('player', 'confident', '成交。船医的话，就是这条船的规矩。'),
      ],
      loyaltyGain: 5,
    },
    homePort: {
      mateId: 'mate-helena',
      milestone: 'homePort',
      homePortId: 'funchal',
      titleZh: '丰沙尔的药草园',
      lines: [
        L('mate-helena', 'neutral', '修道院后面那片药草园，是我母亲照管的。茴香、迷迭香、鼠尾草——她教我认的第一株草，就是这里的野茴香。'),
        L('mate-helena', 'sweat', '小时候岛上闹过一回热病，母亲守着病人三天三夜没合眼。我就是那时候决定学医的。'),
        L('mate-helena', 'confident', '这次回来，我要多留一天，把这一路攒下的药方抄给修道院的修女们。'),
      ],
      loyaltyGain: 10,
    },
    promotion: {
      mateId: 'mate-helena',
      milestone: 'promotion',
      titleZh: '医官的指挥权',
      lines: [
        L('player', 'confident', '海伦娜，这条船由你带。补给、航程、人手，全听你的。'),
        L('mate-helena', 'shocked', '一个船医去当船长？'),
        L('mate-helena', 'confident', '……也好。我的船上不会有一个人因为缺鲜果病倒。这一条，我用性命担保。'),
      ],
      loyaltyGain: 15,
    },
  },
  'mate-rodrigo': {
    homePortId: 'cadiz',
    enlist: {
      mateId: 'mate-rodrigo',
      milestone: 'enlist',
      titleZh: '护航老兵',
      lines: [
        L('mate-rodrigo', 'confident', '我在加的斯外海护航十二年，打过柏柏尔海盗，也挨过法国私掠船的炮。'),
        L('mate-rodrigo', 'neutral', '听说你连炮手象限仪怎么读都要问个明白——好。炮术这东西，光有胆子不够。'),
        L('mate-rodrigo', 'confident', '炮手长这个位置，我接了。从明天起，炮手每天操炮两个时辰。'),
      ],
      loyaltyGain: 5,
    },
    homePort: {
      mateId: 'mate-rodrigo',
      milestone: 'homePort',
      homePortId: 'cadiz',
      titleZh: '加的斯的城墙',
      lines: [
        L('mate-rodrigo', 'neutral', '城墙上那门旧青铜炮，我十六岁头一回装填，手抖得把火药撒了一地。'),
        L('mate-rodrigo', 'sweat', '老炮长没骂我，只说了一句：「装药要稳，点火要准，心要比海还平。」'),
        L('mate-rodrigo', 'confident', '他早不在了。今天我替他把炮口擦一遍——然后，咱们出海。'),
      ],
      loyaltyGain: 10,
    },
    promotion: {
      mateId: 'mate-rodrigo',
      milestone: 'promotion',
      titleZh: '护航分舰队',
      lines: [
        L('player', 'confident', '罗德里戈，护航分舰队交给你。商船的安危，全在你身上。'),
        L('mate-rodrigo', 'shocked', '哈！终于等到这一天了。'),
        L('mate-rodrigo', 'confident', '你放心——在我的炮口下面，没有一条商船会掉队。'),
      ],
      loyaltyGain: 15,
    },
  },
  'mate-tariq': {
    homePortId: 'safi',
    enlist: {
      mateId: 'mate-tariq',
      milestone: 'enlist',
      titleZh: '古石碑的译者',
      lines: [
        L('mate-tariq', 'neutral', '我读过伊德里西的地理志，也读过托勒密的拉丁译本。两边对着读，才知道谁抄错了谁。'),
        L('mate-tariq', 'confident', '你肯花一个下午听我讲一块残碑，说明你肯听古人的话。我愿意跟着你，去读更多的石头。'),
        L('player', 'confident', '欢迎上船，学者。'),
      ],
      hintCoinBonus: 1,
      loyaltyGain: 5,
    },
    homePort: {
      mateId: 'mate-tariq',
      milestone: 'homePort',
      homePortId: 'safi',
      titleZh: '萨菲的陶窑',
      lines: [
        L('mate-tariq', 'neutral', '我家三代都烧陶。我小时候不爱和泥，偏爱抄窑主账本上的阿拉伯字。'),
        L('mate-tariq', 'sweat', '父亲说读书换不来饭吃。可葡萄牙人撤走那年，是我替城里写的通商信。'),
        L('mate-tariq', 'confident', '这次回来，我给父亲带了一卷从突尼斯抄来的书——他看不懂，但他会把它摆在窑口最显眼的地方。'),
      ],
      loyaltyGain: 10,
    },
    promotion: {
      mateId: 'mate-tariq',
      milestone: 'promotion',
      titleZh: '学者掌舵',
      lines: [
        L('player', 'confident', '塔里克，这条船由你指挥，去北非沿岸找那些还没人读过的碑。'),
        L('mate-tariq', 'shocked', '我……我连帆都升不利索。'),
        L('mate-tariq', 'confident', '不过，伊德里西也不是水手，他画的海岸却教会了好几代领航员。我会带着这条船，把古人的路再走一遍。'),
      ],
      loyaltyGain: 15,
    },
  },
};

// ---------------------------------------------------------------------------
// 3. Night-watch banter at sea
// ---------------------------------------------------------------------------

export const SEA_WATCH_BANTER: readonly SeaWatchBanter[] = [
  {
    id: 'watch-powder-ledger',
    titleZh: '火药的账',
    requiredMates: ['mate-yusuf', 'mate-rodrigo'],
    preferredHazards: ['clear'],
    lines: [
      L('mate-rodrigo', 'confident', '下一港多买二十桶火药。炮手们得练手。'),
      L('mate-yusuf', 'sweat', '二十桶？那是三个月的饼干钱。你们打靶，还是打仗？'),
      L('mate-rodrigo', 'neutral', '平时打靶打得准，打仗才能少打几炮。少打的那些，就是你省下的钱。'),
      L('mate-yusuf', 'confident', '……十二桶，外加一张靶纸记录。打不中的，从你的薪水里扣。'),
    ],
  },
  {
    id: 'watch-storm-helm',
    titleZh: '风暴里的舵轮',
    requiredMates: ['mate-inacio', 'mate-helena'],
    preferredHazards: ['storm-front'],
    lines: [
      L('mate-helena', 'sweat', '伊纳西奥，你已经在舵轮上站了八个钟头，衣服都湿透了。下去换一身，喝点热汤。'),
      L('mate-inacio', 'confident', '这阵浪不过去，谁的手我都信不过。'),
      L('mate-helena', 'confident', '那就把自己绑在舵轮上，腰上系两道缆。你要是被浪卷走了，这船才真的没人能掌。'),
      L('mate-inacio', 'neutral', '……行，医官说了算。绳子拿来。'),
    ],
  },
  {
    id: 'watch-arabic-stars',
    titleZh: '星星的名字',
    requiredMates: ['mate-beatriz', 'mate-tariq'],
    preferredHazards: ['clear'],
    lines: [
      L('mate-beatriz', 'neutral', '那颗红星叫阿尔德巴兰，我星盘上就是这么刻的。'),
      L('mate-tariq', 'confident', '「阿尔-达巴兰」，阿拉伯话里是「追随者」——它跟在昴星团后面升起。你们星盘上一半的星名，都是从我们这边借过去的。'),
      L('mate-beatriz', 'confident', '那今晚就借你的嘴，把剩下那一半也教给我。'),
    ],
  },
  {
    id: 'watch-calm-water',
    titleZh: '无风的淡水',
    requiredMates: ['mate-yusuf', 'mate-helena'],
    preferredHazards: ['doldrums'],
    lines: [
      L('mate-yusuf', 'sweat', '第九天没风了。按现在的喝法，淡水再撑十二天。'),
      L('mate-helena', 'neutral', '每人每天的水减一半。腌肉先停，咸东西越吃越渴。'),
      L('mate-yusuf', 'neutral', '那柠檬呢？还剩两桶。'),
      L('mate-helena', 'confident', '柠檬一个都不许省。缺水是渴，缺鲜果是病——病起来，比渴更要命。'),
    ],
  },
  {
    id: 'watch-fog-signal',
    titleZh: '雾里的号炮',
    requiredMates: ['mate-inacio', 'mate-beatriz', 'mate-rodrigo'],
    preferredHazards: ['fog-bank'],
    lines: [
      L('mate-inacio', 'sweat', '雾太浓了，船头都看不见。测深锤刚下去，二十五寻，底是细沙。'),
      L('mate-beatriz', 'neutral', '按航位推算，我们离岬角还有四里格。细沙底对得上海图——方向没错。'),
      L('mate-rodrigo', 'confident', '每半个沙漏放一门空炮，让后面的僚船听着声音跟上来。'),
      L('mate-inacio', 'neutral', '好，降半帆，慢慢走。宁可晚一天，别撞上礁。'),
    ],
  },
  {
    id: 'watch-arabic-numerals',
    titleZh: '零的用处',
    requiredMates: ['mate-tariq', 'mate-yusuf'],
    preferredHazards: ['clear'],
    lines: [
      L('mate-yusuf', 'neutral', '里斯本的老账房还在用罗马数字记账，加个总数要半个时辰。'),
      L('mate-tariq', 'confident', '比萨的列奥纳多三百多年前就在《算盘书》里教人用我们的数字。一个「零」，省下多少笔墨。'),
      L('mate-yusuf', 'confident', '所以我的账本从来只用这种数字。查账的人看不懂？那是他们的问题。'),
    ],
  },
  {
    id: 'watch-scurvy-log',
    titleZh: '牙龈与纬度',
    requiredMates: ['mate-helena', 'mate-beatriz'],
    preferredHazards: ['clear'],
    lines: [
      L('mate-helena', 'neutral', '碧翠丝，你在航海日志上记纬度的时候，顺便帮我记一笔：今天有两个水手牙龈出血。'),
      L('mate-beatriz', 'shocked', '这也要记在航海日志上？'),
      L('mate-helena', 'confident', '要。离港多少天开始发病、吃了鲜果多少天见好——记下来，下一个船医就不用从头猜。'),
    ],
  },
  {
    id: 'watch-seasick-scholar',
    titleZh: '晕船的学者',
    requiredMates: ['mate-rodrigo', 'mate-tariq'],
    preferredHazards: ['squall'],
    lines: [
      L('mate-tariq', 'sweat', '这阵飑风……我的书……我的胃……'),
      L('mate-rodrigo', 'confident', '眼睛看远处的海平线，别看书。我第一年护航吐得比你还厉害。'),
      L('mate-tariq', 'sweat', '……码头上的老水手也这么教我。原来人人都晕过船。'),
      L('mate-rodrigo', 'confident', '那就对了。学者也是人，炮手也是人——晕完了，照样干活。'),
    ],
  },
  {
    id: 'watch-whistling-wind',
    titleZh: '吹口哨招风',
    requiredMates: ['mate-inacio', 'mate-yusuf'],
    preferredHazards: ['doldrums'],
    lines: [
      L('mate-inacio', 'neutral', '老水手的规矩：没风的时候，往帆上轻轻吹口哨，风就来了。'),
      L('mate-yusuf', 'sweat', '你信这个？'),
      L('mate-inacio', 'confident', '不信。可吹一吹，大家心里就不那么慌了。没风的日子，最怕的不是没水，是人心先乱。'),
    ],
  },
  {
    id: 'watch-masthead-glow',
    titleZh: '桅尖上的光',
    requiredMates: ['mate-beatriz', 'mate-rodrigo'],
    preferredHazards: ['storm-front'],
    lines: [
      L('mate-rodrigo', 'shocked', '看桅尖！那团青白色的光——水手们都跪下了，说是圣艾尔摩显灵。'),
      L('mate-beatriz', 'neutral', '雷雨天里，高处的金属和湿索具上常有这样的光，地中海的老水手早就见惯了。它不烫，也不会点着帆。'),
      L('mate-rodrigo', 'confident', '……行，那就让他们跪着祈祷吧，正好别在甲板上乱跑。我去把炮衣再捆紧一道。'),
    ],
  },
  {
    id: 'watch-fog-idrisi',
    titleZh: '雾中读地理志',
    requiredMates: ['mate-helena', 'mate-tariq'],
    preferredHazards: ['fog-bank'],
    lines: [
      L('mate-helena', 'neutral', '雾这么大，你还看得清字？'),
      L('mate-tariq', 'confident', '用不着看。伊德里西写大西洋那段，我背得出来：「黑暗之海，无人知其尽头。」'),
      L('mate-helena', 'sweat', '……这话在雾里听，可真不吉利。'),
      L('mate-tariq', 'confident', '他写的是四百年前。如今碧翠丝的海图，已经把那片「黑暗之海」画到加那利以西了。'),
    ],
  },
  {
    id: 'watch-homesick',
    titleZh: '想家的夜',
    requiredMates: ['mate-inacio', 'mate-tariq', 'mate-helena'],
    preferredHazards: ['clear'],
    lines: [
      L('mate-inacio', 'neutral', '这个时辰，里斯本的面包房该开炉了。'),
      L('mate-tariq', 'neutral', '萨菲的窑也该点火了。我父亲总是第一个到窑口。'),
      L('mate-helena', 'confident', '那就把这口想家的劲留着——等靠了港，咱们一个一个回去看。'),
    ],
  },
  {
    id: 'watch-quadrant-ledger',
    titleZh: '象限仪与账本',
    requiredMates: ['mate-yusuf', 'mate-beatriz'],
    preferredHazards: ['squall'],
    lines: [
      L('mate-beatriz', 'sweat', '船晃成这样，象限仪的铅垂线根本停不下来！'),
      L('mate-yusuf', 'neutral', '那就别测了，按航位推算，等风过去再对。'),
      L('mate-beatriz', 'shocked', '……你一个算账的，也懂航位推算？'),
      L('mate-yusuf', 'confident', '航速乘时辰，减掉偏流——和记流水账有什么两样？'),
    ],
  },
];

// ---------------------------------------------------------------------------
// 4. Deterministic queries
// ---------------------------------------------------------------------------

/** 32-bit FNV-1a over the parts, then a final avalanche (murmur3 fmix32). */
export function banterHash(...parts: readonly (string | number)[]): number {
  let h = 0x811c9dc5;
  const s = parts.join('|');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** weight of a rumour whose case / ruin is still open, vs 1 for ordinary lore */
export const UNSOLVED_RUMOR_WEIGHT = 4;

function isResolved(entry: TavernLoreEntry, progress: PuzzleProgressSnapshot): boolean {
  if (entry.relatedCaseId && progress.solvedDebateCaseIds.includes(entry.relatedCaseId)) return true;
  if (entry.relatedExpeditionId && progress.clearedExpeditionIds.includes(entry.relatedExpeditionId)) return true;
  return false;
}

function isRumor(entry: TavernLoreEntry): boolean {
  return entry.relatedCaseId !== undefined || entry.relatedExpeditionId !== undefined;
}

function weightedPick<T>(items: readonly { item: T; weight: number }[], roll: number): T | null {
  const total = items.reduce((s, x) => s + x.weight, 0);
  if (total <= 0) return null;
  let r = roll % total;
  for (const x of items) {
    if (r < x.weight) return x.item;
    r -= x.weight;
  }
  return null;
}

/**
 * The tavern line heard in a port at a time of day. Deterministic in (portId, period, day, seed).
 * With progress: rumours of unsolved cases / unexplored ruins weigh UNSOLVED_RUMOR_WEIGHT× more,
 * and rumours already resolved drop out in favour of everyday lore.
 */
export function pickPortTavernLine(
  portId: PuzzlePortId,
  period: DayPeriod,
  day: number,
  seed: number,
  progress?: PuzzleProgressSnapshot,
): TavernLoreEntry | null {
  const pool = PORT_TAVERN_LORE.filter((e) => e.portId === portId && (e.period === 'any' || e.period === period));
  const weighted = pool
    .map((e) => {
      if (!progress || !isRumor(e)) return { item: e, weight: 1 };
      return { item: e, weight: isResolved(e, progress) ? 0 : UNSOLVED_RUMOR_WEIGHT };
    })
    .filter((x) => x.weight > 0);
  return weightedPick(weighted, banterHash('tavern', portId, period, Math.floor(day), seed));
}

export function getMateMilestoneDialogue(mateId: MateId, milestone: MateMilestone): MateDialogueArc {
  return MATE_ARCS[mateId][milestone];
}

/**
 * A night-watch exchange among the mates on board. Only scripts whose requiredMates are all aboard qualify;
 * scripts made for this sea state win, else general ('clear' / unspecified) scripts, else null.
 */
export function pickSeaWatchBanter(
  activeMateIds: readonly MateId[],
  hazardKind: BanterSeaHazard,
  day: number,
  seed: number,
): SeaWatchBanter | null {
  const eligible = SEA_WATCH_BANTER.filter((b) => b.requiredMates.every((m) => activeMateIds.includes(m)));
  const matching = eligible.filter((b) => b.preferredHazards?.includes(hazardKind));
  const general = eligible.filter((b) => !b.preferredHazards || b.preferredHazards.includes('clear'));
  const tier = matching.length > 0 ? matching : general;
  if (tier.length === 0) return null;
  return tier[banterHash('watch', hazardKind, Math.floor(day), seed, ...[...activeMateIds].sort()) % tier.length]!;
}
