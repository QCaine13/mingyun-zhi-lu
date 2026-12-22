// 《雷顿教授》风巧思谜题盒：声明式 5 题型验证器 + 3 阶提示币提示 + 温和重试。
// Pure data + pure functions. Plain-node importable: no DOM / three.js.
import { spendHintCoin, type JournalState, type MateId, type PuzzlePortId } from './journal.ts';

export type CompassDir = 'n' | 's' | 'e' | 'w';

export type PuzzleKind = 'scale-balance' | 'astrolabe-dial' | 'compass-route' | 'cipher-ledger' | 'logic-choice';

type PuzzleBase = {
  id: string;
  title: string;
  /** full prompt text (简体中文) */
  prompt: string;
  locationPortId: PuzzlePortId;
  /** 3 progressive hints, unlocked one by one with hint coins */
  hints: readonly [string, string, string];
  /** gentle feedback on a wrong answer (never a game over) */
  wrongFeedback: string;
  /** 史实博物解答：the real-world knowledge behind the answer */
  explanation: string;
  /** hint coins awarded on solving */
  rewardHintCoins: number;
  unlocksMateId?: MateId;
};

// --- 1. scale-balance -------------------------------------------------------
/** Indices into `weights`; each weight goes on at most one pan. */
export type ScaleAnswer = { left: readonly number[]; right: readonly number[] };
export type ScaleBalancePuzzle = PuzzleBase & {
  kind: 'scale-balance';
  leftLoad: number;
  rightLoad: number;
  weights: readonly number[];
  /** every weight must be placed on one of the pans */
  mustUseAll: boolean;
  solution: ScaleAnswer;
};

// --- 2. astrolabe-dial ------------------------------------------------------
export type DialAnswer = { value: number };
export type AstrolabeDialPuzzle = PuzzleBase & {
  kind: 'astrolabe-dial';
  /** gunner-point: a gunner's quadrant divides 0–90° into 12 points of 7.5° */
  unit: 'deg' | 'minute-of-day' | 'gunner-point';
  min: number;
  max: number;
  step: number;
  tolerance: number;
  solution: DialAnswer;
};

// --- 3. compass-route -------------------------------------------------------
/** Ordered moves from S. */
export type RouteAnswer = { moves: readonly CompassDir[] };
export type CompassRoutePuzzle = PuzzleBase & {
  kind: 'compass-route';
  /** 'S' start, 'P' destination, '.' open water, '#' reef. Row 0 = north. */
  rows: readonly string[];
  /** the wind blows FROM this direction: sailing straight into it is forbidden */
  windFrom: CompassDir;
  solution: RouteAnswer;
};

// --- 4. cipher-ledger -------------------------------------------------------
export type TextAnswer = { text: string };
export type CipherLedgerPuzzle = PuzzleBase & {
  kind: 'cipher-ledger';
  /** lines of the letter / ledger shown to the player */
  material: readonly string[];
  solution: TextAnswer;
};

// --- 5. logic-choice --------------------------------------------------------
export type ChoiceAnswer = { choiceId: string };
export type LogicChoicePuzzle = PuzzleBase & {
  kind: 'logic-choice';
  testimonies: readonly { speaker: string; text: string }[];
  options: readonly { id: string; label: string }[];
  solution: ChoiceAnswer;
};

export type LaytonPuzzle = ScaleBalancePuzzle | AstrolabeDialPuzzle | CompassRoutePuzzle | CipherLedgerPuzzle | LogicChoicePuzzle;
export type PuzzleAnswer = ScaleAnswer | DialAnswer | RouteAnswer | TextAnswer | ChoiceAnswer;

// ---------------------------------------------------------------------------
// Validators (rule-based where the puzzle has rules, not answer-key lookups)
// ---------------------------------------------------------------------------

export function checkScale(p: ScaleBalancePuzzle, a: ScaleAnswer): boolean {
  const used = new Set<number>();
  for (const i of [...a.left, ...a.right]) {
    if (!Number.isInteger(i) || i < 0 || i >= p.weights.length || used.has(i)) return false;
    used.add(i);
  }
  if (p.mustUseAll && used.size !== p.weights.length) return false;
  const sum = (ix: readonly number[]) => ix.reduce((s, i) => s + (p.weights[i] ?? 0), 0);
  return p.leftLoad + sum(a.left) === p.rightLoad + sum(a.right);
}

export function checkDial(p: AstrolabeDialPuzzle, a: DialAnswer): boolean {
  if (!Number.isFinite(a.value) || a.value < p.min || a.value > p.max) return false;
  return Math.abs(a.value - p.solution.value) <= p.tolerance + 1e-9;
}

export const DIR_DELTA: Readonly<Record<CompassDir, readonly [number, number]>> = {
  n: [0, -1],
  s: [0, 1],
  e: [1, 0],
  w: [-1, 0],
};

/** Simulates the route: every open cell visited exactly once, never sailing into the wind, ending on P. */
export function checkRoute(p: CompassRoutePuzzle, a: RouteAnswer): boolean {
  const h = p.rows.length;
  const w = p.rows[0]?.length ?? 0;
  let open = 0;
  let sx = -1;
  let sy = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = p.rows[y]![x];
      if (c !== '#') open++;
      if (c === 'S') {
        sx = x;
        sy = y;
      }
    }
  }
  if (sx < 0) return false;
  const seen = new Set<string>([`${sx},${sy}`]);
  let x = sx;
  let y = sy;
  for (const d of a.moves) {
    if (d === p.windFrom) return false;
    const delta = DIR_DELTA[d];
    if (!delta) return false;
    x += delta[0];
    y += delta[1];
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    if (p.rows[y]![x] === '#') return false;
    const k = `${x},${y}`;
    if (seen.has(k)) return false;
    seen.add(k);
  }
  return seen.size === open && p.rows[y]![x] === 'P';
}

/** Upper-case, keep only A–Z / 0–9 (so "o sal está…" and "OSALESTA…" both match). */
export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function checkText(p: CipherLedgerPuzzle, a: TextAnswer): boolean {
  return typeof a.text === 'string' && normalizeText(a.text) === normalizeText(p.solution.text);
}

export function checkChoice(p: LogicChoicePuzzle, a: ChoiceAnswer): boolean {
  return a.choiceId === p.solution.choiceId;
}

export function validatePuzzleAnswer(p: LaytonPuzzle, a: PuzzleAnswer): boolean {
  switch (p.kind) {
    case 'scale-balance':
      return 'left' in a && 'right' in a ? checkScale(p, a) : false;
    case 'astrolabe-dial':
      return 'value' in a ? checkDial(p, a) : false;
    case 'compass-route':
      return 'moves' in a ? checkRoute(p, a) : false;
    case 'cipher-ledger':
      return 'text' in a ? checkText(p, a) : false;
    case 'logic-choice':
      return 'choiceId' in a ? checkChoice(p, a) : false;
  }
}

// ---------------------------------------------------------------------------
// Session state machine: attempts, hint coins, gentle retry
// ---------------------------------------------------------------------------

export const HINT_COST = 1;
/** after this many wrong attempts the UI should gently suggest a hint */
export const SUGGEST_HINT_AFTER = 3;

export type PuzzleSession = {
  puzzleId: string;
  attempts: number;
  wrongAttempts: number;
  /** 0..3 hints unlocked (unlocked hints can be re-read for free) */
  hintLevel: number;
  solved: boolean;
};

export function startPuzzle(puzzle: LaytonPuzzle): PuzzleSession {
  return { puzzleId: puzzle.id, attempts: 0, wrongAttempts: 0, hintLevel: 0, solved: false };
}

export type SubmitResult = {
  session: PuzzleSession;
  correct: boolean;
  feedback: string;
  suggestHint: boolean;
};

export function submitAnswer(session: PuzzleSession, puzzle: LaytonPuzzle, answer: PuzzleAnswer): SubmitResult {
  if (session.puzzleId !== puzzle.id) throw new Error(`session ${session.puzzleId} is not for puzzle ${puzzle.id}`);
  if (session.solved) return { session, correct: true, feedback: puzzle.explanation, suggestHint: false };
  const correct = validatePuzzleAnswer(puzzle, answer);
  const next: PuzzleSession = {
    ...session,
    attempts: session.attempts + 1,
    wrongAttempts: session.wrongAttempts + (correct ? 0 : 1),
    solved: correct,
  };
  return {
    session: next,
    correct,
    feedback: correct ? puzzle.explanation : puzzle.wrongFeedback,
    suggestHint: !correct && next.wrongAttempts >= SUGGEST_HINT_AFTER && next.hintLevel < 3,
  };
}

export type HintResult = {
  ok: boolean;
  reason?: 'no-coins' | 'all-unlocked';
  session: PuzzleSession;
  journal: JournalState;
  hint?: string;
};

/** Spend one hint coin from the journal to unlock the next hint level. */
export function unlockNextHint(session: PuzzleSession, puzzle: LaytonPuzzle, journal: JournalState): HintResult {
  if (session.hintLevel >= 3) return { ok: false, reason: 'all-unlocked', session, journal };
  const spent = spendHintCoin(journal, HINT_COST);
  if (!spent.ok) return { ok: false, reason: 'no-coins', session, journal };
  const hintLevel = session.hintLevel + 1;
  return { ok: true, session: { ...session, hintLevel }, journal: spent.journal, hint: puzzle.hints[hintLevel - 1] };
}

/** Re-read an already unlocked hint (free). level is 1..3. */
export function viewHint(session: PuzzleSession, puzzle: LaytonPuzzle, level: number): string | undefined {
  if (!Number.isInteger(level) || level < 1 || level > session.hintLevel) return undefined;
  return puzzle.hints[level - 1];
}

export type PuzzleReward = { hintCoins: number; unlocksMateId?: MateId };

/** Reward for a solved session: base coins, +1 for solving without any hint. */
export function puzzleReward(session: PuzzleSession, puzzle: LaytonPuzzle): PuzzleReward | undefined {
  if (!session.solved) return undefined;
  const reward: PuzzleReward = { hintCoins: puzzle.rewardHintCoins + (session.hintLevel === 0 ? 1 : 0) };
  if (puzzle.unlocksMateId) reward.unlocksMateId = puzzle.unlocksMateId;
  return reward;
}

/** UI contract (Antigravity renders the parchment card from this). */
export type PuzzleView = {
  id: string;
  kind: PuzzleKind;
  title: string;
  prompt: string;
  attempts: number;
  solved: boolean;
  unlockedHints: string[];
  hintsRemaining: number;
  canBuyHint: boolean;
};

export function puzzleView(session: PuzzleSession, puzzle: LaytonPuzzle, journal: JournalState): PuzzleView {
  return {
    id: puzzle.id,
    kind: puzzle.kind,
    title: puzzle.title,
    prompt: puzzle.prompt,
    attempts: session.attempts,
    solved: session.solved,
    unlockedHints: puzzle.hints.slice(0, session.hintLevel),
    hintsRemaining: 3 - session.hintLevel,
    canBuyHint: session.hintLevel < 3 && journal.hintCoins >= HINT_COST,
  };
}

// ---------------------------------------------------------------------------
// 8 original voyage puzzles (M-C1 sample pack)
// ---------------------------------------------------------------------------

export const PACK1_PUZZLES: readonly LaytonPuzzle[] = [
  {
    id: 'lb-01-lagos-noon-sun',
    kind: 'astrolabe-dial',
    title: '拉古什正午测纬',
    prompt:
      '夏至正午，碧翠丝在拉古什码头用航海星盘测得太阳高度 76.5°。按葡萄牙《星盘规程》，夏至日太阳赤纬为北 23.5°，且太阳位于测者以南。请把星盘拨到拉古什的纬度（北纬，度）。',
    locationPortId: 'lagos',
    unit: 'deg',
    min: 0,
    max: 90,
    step: 0.5,
    tolerance: 0,
    hints: [
      '先求太阳离天顶有多远：天顶距 = 90° − 太阳高度。',
      '太阳在赤道以北 23.5°，而你还在太阳以北——纬度要比天顶距更大。',
      '纬度 = 90° − 76.5° + 23.5°。',
    ],
    wrongFeedback: '刻度没对上。碧翠丝笑着摇头：「别忘了夏至的太阳并不在赤道上空。」',
    explanation:
      '答案：北纬 37°。15–16 世纪葡萄牙领航员用「正午太阳高度 + 赤纬表」求纬度：纬度 = 90° − 高度 ± 赤纬。拉古什实际约在北纬 37.1°，是 15 世纪葡萄牙西非航海的出发港之一。',
    rewardHintCoins: 1,
    unlocksMateId: 'mate-beatriz',
    solution: { value: 37 },
  },
  {
    id: 'lb-02-ballast-stones',
    kind: 'scale-balance',
    title: '压舱石调平',
    prompt:
      '船坞的杠杆秤左盘压着 37 担货，右盘压着 20 担货。你手边只有 1、3、9、27 担四块刻度压舱石，每块最多用一次，可以放在任意一边。怎样摆才能让秤杆水平？',
    locationPortId: 'lisbon',
    leftLoad: 37,
    rightLoad: 20,
    weights: [1, 3, 9, 27],
    mustUseAll: false,
    hints: [
      '两边差了 17 担。压舱石放在轻的一边是加，放在重的一边相当于减。',
      '最大的 27 担放在右盘，右边就比左边多出 10 担。',
      '再把 9 担和 1 担放到左盘。',
    ],
    wrongFeedback: '秤杆还是歪的。老船匠提醒：「石头可以放在重的那一边，用来『抵消』。」',
    explanation:
      '答案：右盘放 27，左盘放 9 与 1（37+10 = 20+27 = 47）。1、3、9、27 这组砝码能称出 1–40 的任意整数，因为两边都能放砝码，相当于每块石头可取「+、−、不用」三种状态。',
    rewardHintCoins: 1,
    solution: { left: [2, 0], right: [3] },
  },
  {
    id: 'lb-03-tarifa-high-water',
    kind: 'astrolabe-dial',
    title: '塔里法潮时',
    prompt:
      '今天塔里法的高潮在早上 6:10。月亮每天约晚 50 分钟经过子午线，海峡的潮时也随之每天推迟约 50 分钟。三天后要趁高潮带来的东向潮流进海峡，潮时盘该拨到几点几分？（以一天中的分钟数作答，例如 6:10 = 370）',
    locationPortId: 'cadiz',
    unit: 'minute-of-day',
    min: 0,
    max: 1439,
    step: 1,
    tolerance: 0,
    hints: ['潮汐跟着月亮走，每天推迟的时间是固定的。', '三天一共推迟 3 × 50 = 150 分钟。', '370 + 150 = ?'],
    wrongFeedback: '潮时盘的指针差了一截。领航员敲敲刻度：「每天晚多少分钟？乘以天数。」',
    explanation:
      '答案：520（早上 8:40）。月亮每天在天上东移约 12°，同一地点的潮时平均每天推迟约 50 分钟，这是 16 世纪领航员用「月亮方位定潮时」的依据。直布罗陀海峡潮差虽不大，潮流却明显影响帆船进出。',
    rewardHintCoins: 1,
    solution: { value: 520 },
  },
  {
    id: 'lb-04-false-ledger',
    kind: 'cipher-ledger',
    title: '盐商账簿里的假账',
    prompt: '优素福递来一页里斯本盐商的出货账。账上规定港税按货值的十分之一缴纳。五行里有一行是伪造的，请写出那一行的编号（例如 L1）。',
    locationPortId: 'ceuta',
    material: [
      'L1 购岩盐 20 桶，每桶 90 雷亚尔 …… 1800',
      'L2 码头搬运 20 桶，每桶 4 雷亚尔 …… 80',
      'L3 港税（货值十分之一） …… 240',
      'L4 盐桶封蜡与麻绳 …… 35',
      'L5 合计 …… 2155',
    ],
    hints: ['合计一行把上面四行加起来，对得上——所以问题不在加法。', '逐行对照账上写明的规矩。港税按什么算？', '货值 1800 的十分之一是 180，不是 240。'],
    wrongFeedback: '优素福拨了拨算盘：「这一行没问题。再看看哪一行违反了账上写明的规矩。」',
    explanation:
      '答案：L3。做假账的人往往让总数自洽，却忘了单项的计算规则。16 世纪地中海商人普遍使用意大利式复式记账，逐项核对税率、单价与数量是商算师的基本功。',
    rewardHintCoins: 1,
    solution: { text: 'L3' },
  },
  {
    id: 'lb-05-westerly-route',
    kind: 'compass-route',
    title: '西风里的巡礁航线',
    prompt:
      '领港小艇要从 S 出发，把这片海域的每一格都巡查一遍（不重复、不遗漏），最后停到 P 处的码头。今天刮的是西风，小艇不能顶风向西行驶；「#」是礁石。请给出航线。',
    locationPortId: 'funchal',
    rows: ['S..##', '.....', '.....', '.....', '....P'],
    windFrom: 'w',
    hints: [
      '不能向西走，意味着一旦离开某一列，就再也回不去了。',
      '所以必须一列一列地扫：先把最西边的一列走完。',
      '第一列一路向南到底，然后向东一格再向北……像犁地一样来回。',
    ],
    wrongFeedback: '小艇被西风顶了回来，或者有海面没巡到。试试一列一列地扫。',
    explanation:
      '答案：南×4、东、北×4、东、南×4、东、北×3、东、南×3（共 22 步）。帆船不能正顶风航行，最多抢风到风向两侧约 60°–70°，所以近岸小艇在强风下常常只能顺着可行的方向「之」字推进。',
    rewardHintCoins: 1,
    solution: { moves: ['s', 's', 's', 's', 'e', 'n', 'n', 'n', 'n', 'e', 's', 's', 's', 's', 'e', 'n', 'n', 'n', 'e', 's', 's', 's'] },
  },
  {
    id: 'lb-06-hold-trim',
    kind: 'scale-balance',
    title: '货舱左右配平',
    prompt:
      '一艘卡拉维尔的左舷已固定了一只 8 担的酒桶。还要装 7、6、5、4、3、3 担的六只货桶，每只都必须装上船，分到左舷或右舷。怎样分才能让船身不偏不倚？',
    locationPortId: 'las-palmas',
    leftLoad: 8,
    rightLoad: 0,
    weights: [7, 6, 5, 4, 3, 3],
    mustUseAll: true,
    hints: ['先算总重：8 + 7 + 6 + 5 + 4 + 3 + 3 = 36 担。', '两舷各 18 担。左舷已有 8，还差 10。', '给左舷再挑出合计 10 担的货桶，例如 7 和 3。'],
    wrongFeedback: '船身向一侧倾了。老水手说：「先算出每一舷该装多少。」',
    explanation:
      '答案不唯一，只要左舷再装 10 担（如 7+3、6+4、4+3+3），其余放右舷即可。帆船货物左右不均会造成横倾，降低航速，严重时在大浪中翻覆，所以装船时由大副亲自监督配载。',
    rewardHintCoins: 1,
    solution: { left: [0, 4], right: [1, 2, 3, 5] },
  },
  {
    id: 'lb-07-caesar-letter',
    kind: 'cipher-ledger',
    title: '截获的密函',
    prompt:
      '在里斯本码头截获一封葡萄牙文密函，正文写着「R VDO HVWD QR DUPDCHP」，落款是「FHXWD」。已知寄信人来自休达（CEUTA）。请译出正文。',
    locationPortId: 'lisbon',
    material: ['正文：R VDO HVWD QR DUPDCHP', '落款：FHXWD'],
    hints: [
      '落款 FHXWD 对应 CEUTA，每个字母都被换成了别的字母。',
      'C→F、E→H、U→X：每个字母都在字母表中向后挪了同样的位数。',
      '把每个字母向前挪 3 位：R→O，V→S，D→A……',
    ],
    wrongFeedback: '译文读不通。比较一下落款与 CEUTA，字母之间挪了几位？',
    explanation:
      '答案：O SAL ESTA NO ARMAZEM（「盐在货栈里」）。这是古罗马「凯撒移位密码」，文艺复兴时期的商人和外交信使仍会使用这类简单替换法；而 15 世纪阿尔贝蒂已提出多表密码，16 世纪贝拉索、维吉尼亚等人又加以发展。',
    rewardHintCoins: 1,
    solution: { text: 'O SAL ESTA NO ARMAZEM' },
  },
  {
    id: 'lb-08-sandglass-watch',
    kind: 'logic-choice',
    title: '谁打翻了沙漏',
    prompt:
      '夜里值更用的半小时沙漏被打翻，钟点乱了。四名值更水手各说了一句话。已知只有一个人打翻了沙漏，而且四句话里只有一句是真的。是谁打翻的？',
    locationPortId: 'angra',
    testimonies: [
      { speaker: '若昂', text: '是佩德罗干的。' },
      { speaker: '佩德罗', text: '是迪奥戈干的。' },
      { speaker: '马科斯', text: '不是我。' },
      { speaker: '迪奥戈', text: '佩德罗在撒谎。' },
    ],
    options: [
      { id: 'joao', label: '若昂' },
      { id: 'pedro', label: '佩德罗' },
      { id: 'marcos', label: '马科斯' },
      { id: 'diogo', label: '迪奥戈' },
    ],
    hints: [
      '佩德罗和迪奥戈的话互相矛盾——两人中恰好有一个说真话。',
      '既然唯一的真话在他俩之间，若昂和马科斯说的都是假话。',
      '马科斯说「不是我」是假话，意味着什么？',
    ],
    wrongFeedback: '把这个人当作肇事者，数一数有几句真话——不是恰好一句。',
    explanation:
      '答案：马科斯。值更沙漏（葡语 ampulheta）每半小时翻转一次并敲钟报时，是大航海时代船上计时与推算航程（航位推算）的基础，打翻沙漏会让航迹推算全部出错。',
    rewardHintCoins: 1,
    solution: { choiceId: 'marcos' },
  },
];

// ---------------------------------------------------------------------------
// Pack #2: Atlantic routes & gunnery (M-C2)
// ---------------------------------------------------------------------------

export const PACK2_PUZZLES: readonly LaytonPuzzle[] = [
  {
    id: 'lb2-01-gunner-quadrant',
    kind: 'astrolabe-dial',
    title: '罗德里戈的象限仪考校',
    prompt:
      '加的斯湾的护航船上，罗德里戈把一具炮手象限仪插进船炮炮口：「这象限仪把 0–90° 等分成 12 点，靠铅垂线读数。塔尔塔利亚说仰角 45° 打得最远。现在船身朝目标一侧横倾了 7.5°——要打最远，象限仪该拨到第几点？」',
    locationPortId: 'cadiz',
    unit: 'gunner-point',
    min: 0,
    max: 12,
    step: 1,
    tolerance: 0,
    hints: [
      '每一点是 90° ÷ 12 = 7.5°。',
      '象限仪的读数来自铅垂线——铅垂线永远指向哪里？',
      '铅垂线测的是炮管相对真正水平面的仰角，船怎么倾都不影响读数：45° ÷ 7.5° = ?',
    ],
    wrongFeedback: '罗德里戈哈哈大笑：「被船倾骗了吧？想想铅垂线量的是什么。」',
    explanation:
      '答案：第 6 点。塔尔塔利亚在 1537 年的《新科学》中提出 45° 仰角射程最远，并推广把直角分为 12 点的炮手象限仪。象限仪靠铅垂线读数，测的是相对真水平的仰角；真正的难处在于赶在横摇经过这个角度的一瞬间点火。',
    rewardHintCoins: 1,
    unlocksMateId: 'mate-rodrigo',
    solution: { value: 6 },
  },
  {
    id: 'lb2-02-pole-star',
    kind: 'astrolabe-dial',
    title: '圣地亚哥岛的北极星',
    prompt:
      '夜泊佛得角里贝拉格兰德，你用象限仪测得北极星高度 18.5°。按《北极星规程》，此刻护极星正位于北极星「在天极之上」的方位，北极星比真正的天极高 3.5°。请把纬度盘拨到这里的纬度（北纬，度）。',
    locationPortId: 'ribeira-grande',
    unit: 'deg',
    min: 0,
    max: 90,
    step: 0.5,
    tolerance: 0,
    hints: ['天极的高度就等于测者所在的纬度。', '北极星此刻比天极高——测出来的数要怎么修正？', '18.5° − 3.5°。'],
    wrongFeedback: '纬度盘没对上。老领航员提醒：「北极星并不正好在天极上。」',
    explanation:
      '答案：北纬 15°。16 世纪的北极星距天极约 3.5°，葡萄牙领航员根据护极星（小熊座的两颗亮星）所在方位，从规程表中查出修正量。里贝拉格兰德位于圣地亚哥岛南岸，约北纬 14.9°。',
    rewardHintCoins: 1,
    solution: { value: 15 },
  },
  {
    id: 'lb2-03-sugar-weights',
    kind: 'scale-balance',
    title: '糖锭秤的四块砝码',
    prompt:
      '拉斯帕尔马斯的糖锭秤上，左盘放着 13 阿罗巴糖锭，右盘放着 12 阿罗巴。税吏要求把 2、5、7、11 阿罗巴四块铸铁砝码全部放上秤，并让秤杆水平。每块砝码各放哪边？',
    locationPortId: 'las-palmas',
    leftLoad: 13,
    rightLoad: 12,
    weights: [2, 5, 7, 11],
    mustUseAll: true,
    hints: ['先算总重：13 + 12 + 2 + 5 + 7 + 11 = 50，每边应为 25。', '左盘还差 12，右盘还差 13。', '哪两块砝码合起来是 12？'],
    wrongFeedback: '秤杆歪了。税吏敲敲秤盘：「先算两边各该多重。」',
    explanation:
      '答案：左盘放 5 与 7，右盘放 2 与 11（13+12 = 12+13 = 25）。加那利群岛 16 世纪属卡斯蒂利亚，大量产糖外销；糖以阿罗巴计重（卡斯蒂利亚制每阿罗巴 25 磅，约 11.5 公斤），称重与课税都依赖经官府校验的砝码。',
    rewardHintCoins: 1,
    solution: { left: [1, 2], right: [0, 3] },
  },
  {
    id: 'lb2-04-trade-wind-sweep',
    kind: 'compass-route',
    title: '东风里的海湾测深',
    prompt:
      '特塞拉岛安格拉湾外，测深小艇从 S 出发，要把每一格海面都测一遍深（不重复、不遗漏），最后回到 P 处上岸。今天刮东风，小艇不能顶风向东行驶；「#」是玄武岩礁。请给出航线。',
    locationPortId: 'angra',
    rows: ['....#S', '......', '.....#', 'P....#'],
    windFrom: 'e',
    hints: ['不能向东，所以一旦离开一列就回不去了：一列一列由东向西扫。', '最东一列只有两格：先向南一格，再向西。', '第二列（从东数）：南、南，然后向西一格往北……像犁地一样。'],
    wrongFeedback: '小艇被东风顶住了，或者有海面没测到。从最东边一列开始想。',
    explanation:
      '答案：南、西、南、南、西、北×3、西、南×3、西、北×3、西、南×3（共 20 步）。亚速尔虽处西风带，风向却常随天气系统转变；近岸测深要顺着当天的风向安排航线。葡萄牙领航员用铅锤测深，并把水深与底质记进航海指南。',
    rewardHintCoins: 1,
    solution: { moves: ['s', 'w', 's', 's', 'w', 'n', 'n', 'n', 'w', 's', 's', 's', 'w', 'n', 'n', 'n', 'w', 's', 's', 's'] },
  },
  {
    id: 'lb2-05-arroba-ledger',
    kind: 'cipher-ledger',
    title: '书吏的换算错误',
    prompt:
      '丰沙尔糖庄的过磅单把阿罗巴换算成阿拉泰尔（1 阿罗巴 = 32 阿拉泰尔），可书吏有一行算错了，连合计也跟着错。请写出正确的合计阿拉泰尔数。',
    locationPortId: 'funchal',
    material: [
      '甲庄白糖 12 阿罗巴 …… 384 阿拉泰尔',
      '乙庄粗糖 9 阿罗巴 …… 288 阿拉泰尔',
      '丙庄白糖 15 阿罗巴 …… 450 阿拉泰尔',
      '糖蜜 5 阿罗巴 …… 160 阿拉泰尔',
      '合计 41 阿罗巴 …… 1282 阿拉泰尔',
    ],
    hints: ['逐行用 32 乘一遍阿罗巴数。', '丙庄 15 × 32 不是 450。', '把 41 阿罗巴乘以 32。'],
    wrongFeedback: '这个合计不对。别信书吏的数字，自己从阿罗巴重新算起。',
    explanation:
      '答案：1312（15 × 32 = 480，书吏少记了 30 阿拉泰尔）。葡萄牙旧制 1 阿罗巴 = 32 阿拉泰尔（约 14.7 公斤）。马德拉在 15–16 世纪之交是大西洋最重要的蔗糖产地，过磅换算差错常被用来少报税额。',
    rewardHintCoins: 1,
    solution: { text: '1312' },
  },
  {
    id: 'lb2-06-polybius-note',
    kind: 'cipher-ledger',
    title: '萨菲井边的数字便条',
    prompt:
      '萨菲城门外的水井边压着一张便条，写满两位数：「11 22 45 11 / 12 34 11 / 33 34 / 35 34 13 34 / 33 34 51 34」，末尾署名「43 11 21 24」。已知这是希腊人波利比乌斯的 5×5 方格密码（I 与 J 共用一格，十位是行，个位是列），署名是 SAFI。请译出便条。',
    locationPortId: 'safi',
    material: ['正文：11 22 45 11 / 12 34 11 / 33 34 / 35 34 13 34 / 33 34 51 34', '署名：43 11 21 24'],
    hints: [
      '把 A–Z（去掉 J）按行写进 5×5 方格：第一行 A B C D E，第二行 F G H I K……',
      '43 = 第 4 行第 3 列 = S，11 = A：署名确实是 SAFI。',
      '第一个词 11 22 45 11 = A G U A。',
    ],
    wrongFeedback: '译文读不通。先用署名 SAFI 核对你的方格对不对。',
    explanation:
      '答案：AGUA BOA NO POCO NOVO（「好水在新井」）。波利比乌斯方格把字母变成数字坐标，便于用火炬或敲击传递；远航船最怕坏水，萨菲城外的苦咸井正是《丰沙尔检疫案》里船员腹泻的源头。',
    rewardHintCoins: 1,
    solution: { text: 'AGUA BOA NO POCO NOVO' },
  },
  {
    id: 'lb2-07-sugar-crates',
    kind: 'logic-choice',
    title: '贴错标签的糖箱',
    prompt:
      '拉斯帕尔马斯码头上有三只糖箱，标签分别是「白糖」「红糖」「白红混装」，但三张标签全都贴错了。你只能从其中一只箱子里伸手摸出一块糖锭看颜色，然后要把三张标签全部改对。应该从哪一只摸？',
    locationPortId: 'las-palmas',
    testimonies: [
      { speaker: '箱一', text: '标签：白糖' },
      { speaker: '箱二', text: '标签：红糖' },
      { speaker: '箱三', text: '标签：白红混装' },
    ],
    options: [
      { id: 'white', label: '从标着「白糖」的箱子摸' },
      { id: 'brown', label: '从标着「红糖」的箱子摸' },
      { id: 'mixed', label: '从标着「白红混装」的箱子摸' },
    ],
    hints: [
      '标签全错：标着「混装」的箱子里一定不是混装。',
      '所以「混装」那只箱子要么全白、要么全红，摸一块就知道是哪种。',
      '从别的箱子摸，摸到的那块也可能来自混装箱——分不清。',
    ],
    wrongFeedback: '如果这只箱子其实是混装的，你摸到的那一块能说明什么？换一只试试。',
    explanation:
      '答案：从标着「白红混装」的箱子摸。它只可能是纯白糖或纯红糖，摸一块就能确定；再用「标签全错」排除，另外两只立刻确定。16 世纪加那利与马德拉的糖按精炼程度分级装箱出口，白糖价高，以次充好的错标是商栈里常见的纠纷。',
    rewardHintCoins: 1,
    solution: { choiceId: 'mixed' },
  },
  {
    id: 'lb2-08-smuggler-caravel',
    kind: 'logic-choice',
    title: '哪条船在走私',
    prompt:
      '加的斯外锚地停着四条卡拉维尔，船长各说了一句话。已知只有走私船的船长在说谎，其余三人说的都是真话。哪条船在走私？',
    locationPortId: 'cadiz',
    testimonies: [
      { speaker: '甲船长', text: '走私船是乙船或丁船。' },
      { speaker: '乙船长', text: '走私船是丙船。' },
      { speaker: '丙船长', text: '不是我的船，也不是甲船。' },
      { speaker: '丁船长', text: '走私船是乙船或丙船。' },
    ],
    options: [
      { id: 'a', label: '甲船' },
      { id: 'b', label: '乙船' },
      { id: 'c', label: '丙船' },
      { id: 'd', label: '丁船' },
    ],
    hints: ['逐个假设：如果某条船走私，它的船长说假话，其余三人必须都说真话。', '假设是丙船：丙船长的话为假没问题，但甲船长说「乙或丁」就成了假话——矛盾。', '只有一种假设让四句话的真假全部对上：检查乙船。'],
    wrongFeedback: '把这条船当走私船，四句话的真假对不上。逐个假设检查。',
    explanation:
      '答案：乙船。假设法是海关缉私的老办法：16 世纪西班牙与美洲的贸易由塞维利亚的商务厅（Casa de Contratación）垄断登记，绕开登记的走私船在加的斯湾等外港屡禁不止，缉私官常靠船长们互相矛盾的口供破案。',
    rewardHintCoins: 1,
    solution: { choiceId: 'b' },
  },
];

export const LAYTON_PUZZLES: readonly LaytonPuzzle[] = [...PACK1_PUZZLES, ...PACK2_PUZZLES];

export type PuzzlePack = { id: string; zh: string; puzzles: readonly LaytonPuzzle[] };

export const PUZZLE_PACKS: readonly PuzzlePack[] = [
  { id: 'pack-m-c1-voyage', zh: '首期航海谜题盒', puzzles: PACK1_PUZZLES },
  { id: 'pack-atlantic-routes', zh: '大西洋外洋谜题盒', puzzles: PACK2_PUZZLES },
];

export function getPuzzle(id: string): LaytonPuzzle | undefined {
  return LAYTON_PUZZLES.find((p) => p.id === id);
}
