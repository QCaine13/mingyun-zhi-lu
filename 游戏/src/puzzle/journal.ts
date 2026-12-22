// 航海手账（Voyage Journal）：线索卡、三港线报测绘拼图与提示币。
// Pure data + pure functions. Plain-node importable: no DOM / three.js.
// Every function returns a new state object; inputs are never mutated.

/** The 10 playable ports (D26 map freeze). Puzzle content may only reference these. */
export const PUZZLE_PORT_IDS = [
  'lisbon',
  'lagos',
  'cadiz',
  'ceuta',
  'tunis',
  'funchal',
  'safi',
  'las-palmas',
  'angra',
  'ribeira-grande',
] as const;
export type PuzzlePortId = (typeof PUZZLE_PORT_IDS)[number];

/** The 6 original mates (gameplay-design §4). Shared IDs across play / combat / puzzle / art. */
export const MATE_IDS = ['mate-inacio', 'mate-beatriz', 'mate-yusuf', 'mate-helena', 'mate-rodrigo', 'mate-tariq'] as const;
export type MateId = (typeof MATE_IDS)[number];

export type ClueCategory = 'evidence' | 'sketch' | 'cipher' | 'rumor';

/** Icon hint for the UI layer (Antigravity draws the parchment card). */
export type ClueIconKind = 'ledger' | 'chart' | 'seal' | 'wind-rose' | 'register' | 'diagram' | 'letter' | 'coin';

export type ChartFragmentRef = {
  /** id of the ChartTarget this fragment belongs to */
  targetId: string;
  /** which of the three bearings this is (1..3) */
  piece: 1 | 2 | 3;
};

export type JournalClue = {
  id: string;
  title: string;
  /** body text of the card (简体中文) */
  zh: string;
  sourcePortId: PuzzlePortId;
  category: ClueCategory;
  /** one-line reminder shown when the player hovers the card */
  hintText: string;
  linkedPuzzleId?: string;
  iconKind: ClueIconKind;
  chartFragment?: ChartFragmentRef;
};

/** A hidden site revealed by triangulating three bearings taken from three different ports. */
export type ChartTarget = {
  id: string;
  zh: string;
  /** clue ids carrying the three bearings */
  fragmentClueIds: readonly [string, string, string];
  /** real [lon, lat] (D12: coordinates are declared in real degrees, never hand-written map x/y) */
  lonLat: readonly [number, number];
  /** discovery / expedition this unlocks */
  revealsExpeditionId?: string;
  note: string;
};

export type JournalState = {
  /** collected clue ids in pick-up order */
  clueIds: string[];
  /** chart targets already triangulated */
  revealedTargetIds: string[];
  hintCoins: number;
};

export const MAX_HINT_COINS = 99;

export function createJournal(hintCoins = 3): JournalState {
  return { clueIds: [], revealedTargetIds: [], hintCoins: clampCoins(hintCoins) };
}

function clampCoins(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(MAX_HINT_COINS, Math.floor(n)));
}

/** Add a clue (idempotent: collecting the same clue twice changes nothing). */
export function addClue(state: JournalState, clueId: string): JournalState {
  if (state.clueIds.includes(clueId)) return state;
  return { ...state, clueIds: [...state.clueIds, clueId] };
}

export function hasClue(state: JournalState, clueId: string): boolean {
  return state.clueIds.includes(clueId);
}

export function hasAllClues(state: JournalState, clueIds: readonly string[]): boolean {
  return clueIds.every((id) => state.clueIds.includes(id));
}

export type ChartMergeResult = {
  journal: JournalState;
  revealed: boolean;
  /** true only on the call that newly revealed the target */
  newlyRevealed: boolean;
  missingClueIds: string[];
};

/** Try to triangulate a hidden site from the three bearing fragments in the journal. */
export function mergeChartFragments(state: JournalState, target: ChartTarget): ChartMergeResult {
  if (state.revealedTargetIds.includes(target.id)) {
    return { journal: state, revealed: true, newlyRevealed: false, missingClueIds: [] };
  }
  const missingClueIds = target.fragmentClueIds.filter((id) => !state.clueIds.includes(id));
  if (missingClueIds.length > 0) return { journal: state, revealed: false, newlyRevealed: false, missingClueIds };
  return {
    journal: { ...state, revealedTargetIds: [...state.revealedTargetIds, target.id] },
    revealed: true,
    newlyRevealed: true,
    missingClueIds: [],
  };
}

export type SpendResult = { ok: boolean; journal: JournalState };

/** Spend hint coins; refuses (ok=false, state unchanged) when the purse is short. */
export function spendHintCoin(state: JournalState, amount = 1): SpendResult {
  const n = Math.floor(amount);
  if (!(n > 0)) return { ok: false, journal: state };
  if (state.hintCoins < n) return { ok: false, journal: state };
  return { ok: true, journal: { ...state, hintCoins: state.hintCoins - n } };
}

export function addHintCoin(state: JournalState, amount = 1): JournalState {
  const n = Math.floor(amount);
  if (!(n > 0)) return state;
  return { ...state, hintCoins: clampCoins(state.hintCoins + n) };
}

// ---------------------------------------------------------------------------
// Built-in clue catalogue (M-C1 sample content)
// ---------------------------------------------------------------------------

export const JOURNAL_CLUES: readonly JournalClue[] = [
  // Case #1《里斯本—休达岩盐沉船冤案》— four pieces of evidence
  {
    id: 'clue-berth-register',
    title: '港务所钟点泊船登记',
    zh: '里斯本港务所按教堂钟点逐条登记进出港船只。「圣克拉拉号」卡拉维尔：3 月 17 日晨祷钟后方才离泊，登记栏注明「压舱石出港，未见盐桶」。',
    sourcePortId: 'lisbon',
    category: 'evidence',
    hintText: '登记簿上的离港时间与货物栏，和船长的说法对得上吗？',
    iconKind: 'register',
  },
  {
    id: 'clue-strait-wind-log',
    title: '直布罗陀风向实测记录',
    zh: '塔霍河老舵手抄自往来船长口述的风簿：3 月 14 日至 18 日海峡一带持续刮强劲东风（黎凡特风），自大西洋东驶入海峡的船只只能抢风折航，数日难进。',
    sourcePortId: 'lisbon',
    category: 'evidence',
    hintText: '持续东风时，从大西洋一侧向东穿过海峡会是顺风还是顶风？',
    iconKind: 'wind-rose',
  },
  {
    id: 'clue-salt-manifest',
    title: '涉水岩盐舱单',
    zh: '在码头货栈杂物堆里翻出的舱单副本，纸边有海水渍。上面写明 3 月 16 日「圣克拉拉号」卸下岩盐 20 桶入本货栈，经手人画押为船长杜阿尔特本人。',
    sourcePortId: 'lisbon',
    category: 'evidence',
    hintText: '这 20 桶盐到底是沉进了海底，还是早就进了里斯本的货栈？',
    iconKind: 'ledger',
  },
  {
    id: 'clue-seal-wax',
    title: '封蜡比对',
    zh: '优素福随身的休达商号印戒只用绿色封蜡；而行会呈上的「优素福确认舱单」封口却是红蜡，压痕是帆船纹，与杜阿尔特船长的私印一致。',
    sourcePortId: 'ceuta',
    category: 'evidence',
    hintText: '舱单上的封蜡颜色与印纹，真的出自优素福之手吗？',
    iconKind: 'seal',
  },
  // Expedition #1《迦太基沉石蓄水池》— journal diagram + three bearings
  {
    id: 'clue-carthage-sluice-diagram',
    title: '蓄水池水闸次序手绘',
    zh: '哈夫斯王朝学者遗留的手绘：「先启北闸泄上池，再启西闸通中渠，末启东闸放入海渠。次序颠倒则池壁卸压不均，碎石坠落。」',
    sourcePortId: 'tunis',
    category: 'sketch',
    hintText: '北 → 西 → 东。',
    linkedPuzzleId: 'exp-carthage-cistern',
    iconKind: 'diagram',
  },
  {
    id: 'clue-carthage-bearing-tunis',
    title: '突尼斯城墙上的方位刻记',
    zh: '突尼斯老城海门石上刻有罗盘方位：自此向东北偏东望去，「旧城蓄水石池」在湖对岸山丘下。',
    sourcePortId: 'tunis',
    category: 'sketch',
    hintText: '三条方位线之一。',
    iconKind: 'chart',
    chartFragment: { targetId: 'chart-carthage-cistern', piece: 1 },
  },
  {
    id: 'clue-carthage-bearing-safi',
    title: '萨菲书商的阿拉伯文残页',
    zh: '萨菲书商处一页阿拉伯文地理志残页，记载迦太基旧港以北有罗马人引扎格万山泉水入城的巨型石砌蓄水池群。',
    sourcePortId: 'safi',
    category: 'cipher',
    hintText: '三条方位线之二。',
    iconKind: 'letter',
    chartFragment: { targetId: 'chart-carthage-cistern', piece: 2 },
  },
  {
    id: 'clue-carthage-bearing-ceuta',
    title: '休达领航员的航路口诀',
    zh: '休达老领航员的口诀：「过邦角向西南，见双峰与旧城丘，丘下石池藏水。」',
    sourcePortId: 'ceuta',
    category: 'rumor',
    hintText: '三条方位线之三。',
    iconKind: 'wind-rose',
    chartFragment: { targetId: 'chart-carthage-cistern', piece: 3 },
  },
  // Case #2《丰沙尔蔗糖检疫封港案》— four pieces of evidence
  {
    id: 'clue-helena-casebook',
    title: '海伦娜的诊治手记',
    zh: '圣若昂号船员：牙龈肿胀出血、两腿青紫浮肿、旧伤口重新裂开，另有数人腹泻。无一人高热，腋下与腹股沟均无横痃肿块；接触过病人的丰沙尔搬运工七日内无人发病。',
    sourcePortId: 'funchal',
    category: 'evidence',
    hintText: '牙龈出血、腿肿、旧伤崩裂——这是鼠疫，还是远航水手的老毛病？',
    iconKind: 'ledger',
  },
  {
    id: 'clue-quarantine-order-draft',
    title: '封港令底稿',
    zh: '港务所废纸篓里的封港令底稿，落款日期是 3 月 1 日——而港口望哨记录圣若昂号 3 月 2 日正午才出现在海平线上。',
    sourcePortId: 'funchal',
    category: 'evidence',
    hintText: '封港令起草的日子，船到了没有？',
    iconKind: 'register',
  },
  {
    id: 'clue-safi-provision-log',
    title: '萨菲补给清单',
    zh: '萨菲货栈的补给账：圣若昂号自几内亚海岸北返，已在海上十周；在萨菲只补了硬饼干、咸鱼和城外一口苦咸井的桶水，没有一筐鲜果蔬菜。',
    sourcePortId: 'safi',
    category: 'evidence',
    hintText: '十周没有鲜果蔬、喝的是坏桶水，船员会得什么病？',
    iconKind: 'ledger',
  },
  {
    id: 'clue-sugar-hoard-ledger',
    title: '糖庄仓库出入账',
    zh: '佩斯塔纳糖庄的仓库账：封港前三天连收白糖 140 阿罗巴；封港第五天起，以原价两倍分批卖给急着离港的外国商船。',
    sourcePortId: 'funchal',
    category: 'evidence',
    hintText: '谁在封港前囤糖、封港后抬价？',
    iconKind: 'coin',
  },
  // Expedition #2《亚速尔玄武岩灯镜海洞》— valve diagram + three bearings
  {
    id: 'clue-azores-valve-diagram',
    title: '海洞潮闸次序图',
    zh: '老领航员留下的潮闸图：「先开西闸放外潮，再开南闸泄中池，末开东闸排内渠。错序则潮压冲击洞壁，碎石落下。」',
    sourcePortId: 'angra',
    category: 'sketch',
    hintText: '西 → 南 → 东。',
    linkedPuzzleId: 'exp-azores-lighthouse-cave',
    iconKind: 'diagram',
  },
  {
    id: 'clue-azores-bearing-angra',
    title: '安格拉领航员的回航记录',
    zh: '安格拉港务所存档的回航记录：自特塞拉岛向东南望，「黑岩海洞」在下一座大岛南岸的玄武岩崖下。',
    sourcePortId: 'angra',
    category: 'sketch',
    hintText: '三条方位线之一。',
    iconKind: 'chart',
    chartFragment: { targetId: 'chart-azores-beacon-cave', piece: 1 },
  },
  {
    id: 'clue-azores-bearing-funchal',
    title: '丰沙尔制图商的海图边注',
    zh: '丰沙尔制图商海图边上的小注：「自马德拉向西北偏北航行，借西风带回航时，在群岛东南端可望见黑崖下的海洞。」',
    sourcePortId: 'funchal',
    category: 'cipher',
    hintText: '三条方位线之二。',
    iconKind: 'letter',
    chartFragment: { targetId: 'chart-azores-beacon-cave', piece: 2 },
  },
  {
    id: 'clue-azores-bearing-las-palmas',
    title: '拉斯帕尔马斯水手的大回环口诀',
    zh: '拉斯帕尔马斯老水手的「大回环」口诀：「南下乘信风，北返绕亚速尔；见火山岛南崖黑洞，便是领航人藏器之所。」',
    sourcePortId: 'las-palmas',
    category: 'rumor',
    hintText: '三条方位线之三。',
    iconKind: 'wind-rose',
    chartFragment: { targetId: 'chart-azores-beacon-cave', piece: 3 },
  },
  // Case #3《大里贝拉盐税伪印案》— four pieces of evidence
  {
    id: 'clue-unequal-balance',
    title: '偏臂衡器换盘试称',
    zh: '在大里贝拉交易所借来包税商的秤，把同一袋盐左右换盘各称一次：一边读 121 阿罗巴，换到另一边只读 100。两臂不等长——真重是两次读数的几何平均 110。',
    sourcePortId: 'ribeira-grande',
    category: 'evidence',
    hintText: '一杆诚实的秤，换盘称出的数会不一样吗？',
    iconKind: 'coin',
  },
  {
    id: 'clue-forged-lead-seal',
    title: '仿造的王室铅封',
    zh: '酒馆里一位锡匠认出追缴令上的铅封：里斯本王室海关铅封上的浑天仪纹应当正向，这枚却左右颠倒——仿造者照着一枚真铅封的印面去刻印模，忘了印模要刻成反像，压出来的封印就成了镜像。',
    sourcePortId: 'ribeira-grande',
    category: 'evidence',
    hintText: '浑天仪纹为什么是反的？',
    iconKind: 'seal',
  },
  {
    id: 'clue-santa-luzia-measure',
    title: '圣卢西亚号舱容丈量单',
    zh: '拉斯帕尔马斯船坞倾船修底时，船匠按龙骨长、船宽与舱深丈量圣卢西亚号的舱容：60 吨（tonel），船坞长与船主共同画押。',
    sourcePortId: 'las-palmas',
    category: 'evidence',
    hintText: '这条船到底能装多少？',
    iconKind: 'register',
  },
  {
    id: 'clue-las-palmas-salt-register',
    title: '拉斯帕尔马斯海关卸盐登记',
    zh: '拉斯帕尔马斯港务所的登记：圣卢西亚号卸佛得角海盐 60 吨，经官秤校验过磅、照章完税，领航员碧翠丝在场签字。',
    sourcePortId: 'las-palmas',
    category: 'evidence',
    hintText: '「多出来的盐」到底有没有在这里卸下？',
    iconKind: 'ledger',
  },
  // Expedition #3《直布罗陀赫拉克勒斯潮汐岩窟》— sluice diagram + three bearings
  {
    id: 'clue-gibraltar-sluice-diagram',
    title: '岩窟排潮闸次序图',
    zh: '休达一位安达卢西亚老学者的手稿：「先启东闸泄外窟，再启西闸通暗渠，末启南闸放归海峡。逆序则潮压冲撞岩壁，必有落石。」',
    sourcePortId: 'ceuta',
    category: 'sketch',
    hintText: '东 → 西 → 南。',
    linkedPuzzleId: 'exp-gibraltar-tide-vault',
    iconKind: 'diagram',
  },
  {
    id: 'clue-gibraltar-bearing-cadiz',
    title: '加的斯领航员的岬角方位',
    zh: '加的斯领航员手册：自特拉法尔加角向东南，「直布罗陀巨岩东侧海蚀洞」在岩山脚下潮水线上。',
    sourcePortId: 'cadiz',
    category: 'sketch',
    hintText: '三条方位线之一。',
    iconKind: 'chart',
    chartFragment: { targetId: 'chart-gibraltar-tide-vault', piece: 1 },
  },
  {
    id: 'clue-gibraltar-bearing-ceuta',
    title: '休达望楼的对岸方位',
    zh: '休达望楼守卫说：天晴时向正北偏西望，对岸巨岩脚下有一处涨潮时只露半个洞口的岩窟。',
    sourcePortId: 'ceuta',
    category: 'rumor',
    hintText: '三条方位线之二。',
    iconKind: 'wind-rose',
    chartFragment: { targetId: 'chart-gibraltar-tide-vault', piece: 2 },
  },
  {
    id: 'clue-gibraltar-bearing-lagos',
    title: '拉古什海图上的东航注记',
    zh: '拉古什制图坊旧海图的东航注记：「入海峡前测巨岩方位，岩下海洞可避东风。」',
    sourcePortId: 'lagos',
    category: 'cipher',
    hintText: '三条方位线之三。',
    iconKind: 'letter',
    chartFragment: { targetId: 'chart-gibraltar-tide-vault', piece: 3 },
  },
];

export const CHART_TARGETS: readonly ChartTarget[] = [
  {
    id: 'chart-carthage-cistern',
    zh: '迦太基旧城蓄水石池',
    fragmentClueIds: ['clue-carthage-bearing-tunis', 'clue-carthage-bearing-safi', 'clue-carthage-bearing-ceuta'],
    lonLat: [10.32, 36.86],
    revealsExpeditionId: 'exp-carthage-cistern',
    note: '迦太基罗马时期的大型蓄水池群（今拉马勒加蓄水池一带）由扎格万引水渠供水，位于突尼斯湾北岸古城遗址。',
  },
  {
    id: 'chart-azores-beacon-cave',
    zh: '亚速尔玄武岩灯镜海洞',
    fragmentClueIds: ['clue-azores-bearing-angra', 'clue-azores-bearing-funchal', 'clue-azores-bearing-las-palmas'],
    lonLat: [-25.5, 37.8],
    revealsExpeditionId: 'exp-azores-lighthouse-cave',
    note: '亚速尔群岛为火山岛，海岸多玄武岩崖与熔岩管海洞。葡萄牙船自几内亚与大西洋诸岛返航时惯走「大回环（volta do mar）」，借西风带经亚速尔回里斯本。',
  },
  {
    id: 'chart-gibraltar-tide-vault',
    zh: '直布罗陀赫拉克勒斯潮汐岩窟',
    fragmentClueIds: ['clue-gibraltar-bearing-cadiz', 'clue-gibraltar-bearing-ceuta', 'clue-gibraltar-bearing-lagos'],
    lonLat: [-5.6, 35.95],
    revealsExpeditionId: 'exp-gibraltar-tide-vault',
    note: '直布罗陀巨岩为石灰岩山体，多海蚀洞与溶洞。古人以海峡两岸的巨岩为「赫拉克勒斯之柱」；海峡潮流与表层海流常年自西向东涌入地中海。',
  },
];

export function getClue(id: string): JournalClue | undefined {
  return JOURNAL_CLUES.find((c) => c.id === id);
}
