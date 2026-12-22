// 《逆转裁判》风：港内昼夜取证 + 漫画表情证言对质引擎。
// Pure data + pure functions. Plain-node importable: no DOM / three.js.
// The art layer (Antigravity, D22 2×2 emotion portraits) renders from portraitKey + emotion.
import type { BuildingKind } from '../port/layout.ts';
import { addClue, hasAllClues, hasClue, type JournalState, type MateId, type PuzzlePortId } from './journal.ts';

/** Maps 1:1 onto the D22 2×2 emotion portrait sheet. */
export type Emotion = 'neutral' | 'confident' | 'shocked' | 'sweat';
export type DayPeriod = 'dawn' | 'day' | 'dusk' | 'night';
export type SpotPeriod = DayPeriod | 'any';

/** One line spoken by one portrait. */
export type DebateLine = {
  speakerId: string;
  portraitKey: string;
  emotion: Emotion;
  text: string;
};

/** Investigation spot bound to a real building kind (or the dock) of a playable port at a time of day. */
export type InvestigationSpot = {
  id: string;
  portId: PuzzlePortId;
  buildingKind: BuildingKind | 'dock';
  period: SpotPeriod;
  speakerId: string;
  portraitKey: string;
  emotion: Emotion;
  line: string;
  unlocksClueId: string;
};

export type StatementNode = {
  id: string;
  speakerId: string;
  portraitKey: string;
  text: string;
  emotion: Emotion;
  /** hidden statements appear only after pressing the statement that reveals them */
  hidden?: boolean;
  press: {
    line: string;
    emotion: Emotion;
    revealsStatementId?: string;
    unlocksClueId?: string;
  };
  /** present this clue here to break the statement */
  contradiction?: {
    clueId: string;
    /** the player's 「异议！」 line */
    objectionLine: string;
    /** the witness's reaction once broken */
    breakLine: string;
    breakEmotion: Emotion;
  };
};

export type DebateRound = { id: string; title: string; statements: readonly StatementNode[] };

export type DebateRewards = {
  unlocksMateId: MateId;
  /** starting loyalty for the mate (0–100) */
  mateLoyalty: number;
  fame: number;
  portTrust: readonly { portId: PuzzlePortId; delta: number }[];
};

export type DebateCase = {
  id: string;
  zh: string;
  synopsis: string;
  portIds: readonly PuzzlePortId[];
  defendantMateId: MateId;
  /** the player-side portrait for objection lines */
  playerPortraitKey: string;
  spots: readonly InvestigationSpot[];
  /** clues needed before the testimony can start */
  requiredClueIds: readonly string[];
  rounds: readonly DebateRound[];
  maxCredibility: number;
  /** reply when the player presents the wrong evidence (spoken by whoever is testifying) */
  wrongPresent: DebateLine;
  rewards: DebateRewards;
};

// ---------------------------------------------------------------------------
// Investigation
// ---------------------------------------------------------------------------

export type InvestigateResult = {
  ok: boolean;
  reason?: 'unknown-spot' | 'wrong-period';
  journal: JournalState;
  line?: DebateLine;
  newClueId?: string;
};

export function spotAvailable(spot: InvestigationSpot, period: DayPeriod): boolean {
  return spot.period === 'any' || spot.period === period;
}

/** Visit a spot at a time of day; collects its clue into the journal when the time is right. */
export function investigateSpot(journal: JournalState, debateCase: DebateCase, spotId: string, period: DayPeriod): InvestigateResult {
  const spot = debateCase.spots.find((s) => s.id === spotId);
  if (!spot) return { ok: false, reason: 'unknown-spot', journal };
  if (!spotAvailable(spot, period)) return { ok: false, reason: 'wrong-period', journal };
  const line: DebateLine = { speakerId: spot.speakerId, portraitKey: spot.portraitKey, emotion: spot.emotion, text: spot.line };
  const isNew = !hasClue(journal, spot.unlocksClueId);
  const result: InvestigateResult = { ok: true, journal: addClue(journal, spot.unlocksClueId), line };
  if (isNew) result.newClueId = spot.unlocksClueId;
  return result;
}

// ---------------------------------------------------------------------------
// Testimony state machine
// ---------------------------------------------------------------------------

export type DebatePhase = 'testimony' | 'failed' | 'solved';

export type DebateState = {
  caseId: string;
  phase: DebatePhase;
  roundIndex: number;
  /** index into the visible statements of the current round */
  cursor: number;
  credibility: number;
  /** hidden statements revealed in the current round */
  revealedIds: string[];
  /** broken statements (all rounds) */
  brokenIds: string[];
  pressedIds: string[];
};

export type StartDebateResult = { ok: boolean; state?: DebateState; missingClueIds: string[] };

export function startDebate(debateCase: DebateCase, journal: JournalState): StartDebateResult {
  const missingClueIds = debateCase.requiredClueIds.filter((id) => !hasClue(journal, id));
  if (!hasAllClues(journal, debateCase.requiredClueIds)) return { ok: false, missingClueIds };
  return {
    ok: true,
    missingClueIds: [],
    state: {
      caseId: debateCase.id,
      phase: 'testimony',
      roundIndex: 0,
      cursor: 0,
      credibility: debateCase.maxCredibility,
      revealedIds: [],
      brokenIds: [],
      pressedIds: [],
    },
  };
}

function currentRound(state: DebateState, debateCase: DebateCase): DebateRound {
  const round = debateCase.rounds[state.roundIndex];
  if (!round) throw new Error(`case ${debateCase.id} has no round ${state.roundIndex}`);
  return round;
}

export function visibleStatements(state: DebateState, debateCase: DebateCase): StatementNode[] {
  return currentRound(state, debateCase).statements.filter((s) => !s.hidden || state.revealedIds.includes(s.id));
}

export function currentStatement(state: DebateState, debateCase: DebateCase): StatementNode {
  const list = visibleStatements(state, debateCase);
  return list[Math.min(state.cursor, list.length - 1)]!;
}

/** Step through the testimony (wraps around like a cross-examination loop). */
export function stepStatement(state: DebateState, debateCase: DebateCase, delta: 1 | -1): DebateState {
  if (state.phase !== 'testimony') return state;
  const n = visibleStatements(state, debateCase).length;
  return { ...state, cursor: (state.cursor + delta + n) % n };
}

export type DebateEvent =
  | { kind: 'press'; statementId: string; line: DebateLine; revealedStatementId?: string; unlockedClueId?: string }
  | { kind: 'objection'; statementId: string; objection: DebateLine; reaction: DebateLine; roundCleared: boolean; solved: boolean }
  | { kind: 'penalty'; line: DebateLine; credibility: number; failed: boolean }
  | { kind: 'not-in-journal'; clueId: string }
  | { kind: 'ignored' };

export type DebateStepResult = { state: DebateState; journal: JournalState; event: DebateEvent };

/** 追问：dig into the current statement; may reveal a hidden statement or a clue. */
export function pressStatement(state: DebateState, debateCase: DebateCase, journal: JournalState): DebateStepResult {
  if (state.phase !== 'testimony') return { state, journal, event: { kind: 'ignored' } };
  const stmt = currentStatement(state, debateCase);
  const line: DebateLine = { speakerId: stmt.speakerId, portraitKey: stmt.portraitKey, emotion: stmt.press.emotion, text: stmt.press.line };
  let next: DebateState = state.pressedIds.includes(stmt.id) ? state : { ...state, pressedIds: [...state.pressedIds, stmt.id] };
  let nextJournal = journal;
  const event: DebateEvent = { kind: 'press', statementId: stmt.id, line };
  const reveal = stmt.press.revealsStatementId;
  if (reveal && !next.revealedIds.includes(reveal)) {
    next = { ...next, revealedIds: [...next.revealedIds, reveal] };
    // jump the cursor onto the newly revealed statement
    const idx = visibleStatements(next, debateCase).findIndex((s) => s.id === reveal);
    if (idx >= 0) next = { ...next, cursor: idx };
    event.revealedStatementId = reveal;
  }
  if (stmt.press.unlocksClueId && !hasClue(journal, stmt.press.unlocksClueId)) {
    nextJournal = addClue(journal, stmt.press.unlocksClueId);
    event.unlockedClueId = stmt.press.unlocksClueId;
  }
  return { state: next, journal: nextJournal, event };
}

/** 指证：present a journal clue against the current statement. */
export function presentEvidence(state: DebateState, debateCase: DebateCase, journal: JournalState, clueId: string): DebateStepResult {
  if (state.phase !== 'testimony') return { state, journal, event: { kind: 'ignored' } };
  if (!hasClue(journal, clueId)) return { state, journal, event: { kind: 'not-in-journal', clueId } };
  const stmt = currentStatement(state, debateCase);
  const c = stmt.contradiction;
  if (c && c.clueId === clueId && !state.brokenIds.includes(stmt.id)) {
    const brokenIds = [...state.brokenIds, stmt.id];
    const round = currentRound(state, debateCase);
    const roundCleared = round.statements.every((s) => !s.contradiction || brokenIds.includes(s.id));
    const lastRound = state.roundIndex >= debateCase.rounds.length - 1;
    let next: DebateState = { ...state, brokenIds };
    if (roundCleared && lastRound) next = { ...next, phase: 'solved' };
    else if (roundCleared) next = { ...next, roundIndex: state.roundIndex + 1, cursor: 0, revealedIds: [] };
    return {
      state: next,
      journal,
      event: {
        kind: 'objection',
        statementId: stmt.id,
        objection: { speakerId: 'player', portraitKey: debateCase.playerPortraitKey, emotion: 'confident', text: c.objectionLine },
        reaction: { speakerId: stmt.speakerId, portraitKey: stmt.portraitKey, emotion: c.breakEmotion, text: c.breakLine },
        roundCleared,
        solved: roundCleared && lastRound,
      },
    };
  }
  const credibility = Math.max(0, state.credibility - 1);
  const failed = credibility === 0;
  return {
    state: { ...state, credibility, phase: failed ? 'failed' : 'testimony' },
    journal,
    event: {
      kind: 'penalty',
      line: { ...debateCase.wrongPresent, speakerId: stmt.speakerId, portraitKey: stmt.portraitKey },
      credibility,
      failed,
    },
  };
}

/** 整顿重试：after failing, restart the current round with full credibility (earlier rounds stay won). */
export function retryDebate(state: DebateState, debateCase: DebateCase): DebateState {
  if (state.phase !== 'failed') return state;
  const roundIds = new Set(currentRound(state, debateCase).statements.map((s) => s.id));
  return {
    ...state,
    phase: 'testimony',
    cursor: 0,
    credibility: debateCase.maxCredibility,
    revealedIds: [],
    brokenIds: state.brokenIds.filter((id) => !roundIds.has(id)),
  };
}

export function debateRewards(state: DebateState, debateCase: DebateCase): DebateRewards | undefined {
  return state.phase === 'solved' ? debateCase.rewards : undefined;
}

/** UI contract for the comic cross-examination screen. */
export type DebateView = {
  caseId: string;
  phase: DebatePhase;
  roundTitle: string;
  roundIndex: number;
  roundCount: number;
  statementIndex: number;
  statementCount: number;
  statement: DebateLine & { id: string; broken: boolean };
  credibility: number;
  maxCredibility: number;
};

export function debateView(state: DebateState, debateCase: DebateCase): DebateView {
  const round = currentRound(state, debateCase);
  const list = visibleStatements(state, debateCase);
  const stmt = currentStatement(state, debateCase);
  return {
    caseId: debateCase.id,
    phase: state.phase,
    roundTitle: round.title,
    roundIndex: state.roundIndex,
    roundCount: debateCase.rounds.length,
    statementIndex: Math.min(state.cursor, list.length - 1),
    statementCount: list.length,
    statement: {
      id: stmt.id,
      speakerId: stmt.speakerId,
      portraitKey: stmt.portraitKey,
      emotion: stmt.emotion,
      text: stmt.text,
      broken: state.brokenIds.includes(stmt.id),
    },
    credibility: state.credibility,
    maxCredibility: debateCase.maxCredibility,
  };
}

// ---------------------------------------------------------------------------
// Case #1《里斯本—休达岩盐沉船冤案》
// ---------------------------------------------------------------------------

const DUARTE = { speakerId: 'npc-duarte-lobo', portraitKey: 'npc-duarte-lobo' } as const;

export const CASE_LISBON_CEUTA_SALT: DebateCase = {
  id: 'case-01-lisbon-ceuta-salt',
  zh: '里斯本—休达岩盐沉船冤案',
  synopsis:
    '休达籍商算师优素福被里斯本盐商行会指控：他虚报「圣克拉拉号」沉船，私吞本应运往休达的 20 桶岩盐货款。船长杜阿尔特·洛博言之凿凿，行会已准备没收优素福的商号保证金。',
  portIds: ['lisbon', 'ceuta'],
  defendantMateId: 'mate-yusuf',
  playerPortraitKey: 'hero-qsir',
  spots: [
    {
      id: 'spot-lisbon-harbor-register',
      portId: 'lisbon',
      buildingKind: 'harbor',
      period: 'day',
      speakerId: 'npc-lisbon-harbor-clerk',
      portraitKey: 'npc-lisbon-harbor-clerk',
      emotion: 'neutral',
      line: '圣克拉拉号？每条船离泊都按钟点记着。喏，3 月 17 日晨祷钟后——货物栏写的是压舱石。',
      unlocksClueId: 'clue-berth-register',
    },
    {
      id: 'spot-lisbon-dock-helmsman',
      portId: 'lisbon',
      buildingKind: 'dock',
      period: 'dusk',
      speakerId: 'mate-inacio',
      portraitKey: 'mate-inacio',
      emotion: 'confident',
      line: '三月中那几天？海峡里一直刮黎凡特东风，往东去的船全堵在拉古什和加的斯外头抢风折航。我的风簿上都抄着呢。',
      unlocksClueId: 'clue-strait-wind-log',
    },
    {
      id: 'spot-lisbon-warehouse-manifest',
      portId: 'lisbon',
      buildingKind: 'warehouse',
      period: 'any',
      speakerId: 'npc-lisbon-warehouse-keeper',
      portraitKey: 'npc-lisbon-warehouse-keeper',
      emotion: 'sweat',
      line: '这堆泡过水的旧单子？船长让我烧掉的……我、我还没来得及。',
      unlocksClueId: 'clue-salt-manifest',
    },
    {
      id: 'spot-ceuta-guild-seal',
      portId: 'ceuta',
      buildingKind: 'guild',
      period: 'day',
      speakerId: 'mate-yusuf',
      portraitKey: 'mate-yusuf',
      emotion: 'sweat',
      line: '我的商号印戒在这里，休达商人只用绿蜡。那份「确认舱单」上的红蜡……不是我封的。',
      unlocksClueId: 'clue-seal-wax',
    },
  ],
  requiredClueIds: ['clue-berth-register', 'clue-strait-wind-log', 'clue-salt-manifest', 'clue-seal-wax'],
  maxCredibility: 5,
  wrongPresent: { ...DUARTE, emotion: 'confident', text: '哈！拿这种东西来糊弄行会？这和我的话有什么关系！' },
  rounds: [
    {
      id: 'round-1-voyage',
      title: '第一轮证言：圣克拉拉号的航程',
      statements: [
        {
          id: 'r1-s1-departure',
          ...DUARTE,
          emotion: 'confident',
          text: '3 月 15 日傍晚，我的圣克拉拉号满载 20 桶岩盐，从里斯本起航。',
          press: { line: '港务所当然有登记，你尽管去查！', emotion: 'confident' },
          contradiction: {
            clueId: 'clue-berth-register',
            objectionLine: '异议！港务所的钟点登记写得清清楚楚：圣克拉拉号 3 月 17 日晨祷钟后才离泊，而且是压舱石出港——船上根本没有盐！',
            breakLine: '什、什么？……那、那是书记员记错了钟点！',
            breakEmotion: 'shocked',
          },
        },
        {
          id: 'r1-s2-crossing',
          ...DUARTE,
          emotion: 'neutral',
          text: '一路上优素福都守在舱里，盐桶他一桶一桶数过。',
          press: { line: '怎么过的海峡？哼，那天运气好得很——', emotion: 'sweat', revealsStatementId: 'r1-s2b-northwest-wind' },
        },
        {
          id: 'r1-s2b-northwest-wind',
          ...DUARTE,
          emotion: 'confident',
          hidden: true,
          text: '3 月 16 日凌晨刮起西北顺风，我们只花一天就直冲过了直布罗陀海峡！',
          press: { line: '顺风满帆，这还用问？', emotion: 'confident' },
          contradiction: {
            clueId: 'clue-strait-wind-log',
            objectionLine: '异议！3 月 14 日到 18 日海峡刮的是持续强东风。从大西洋向东进海峡只能顶风抢折，一天直冲过去根本不可能！',
            breakLine: '……风、风向这种事，谁会记得那么清楚！',
            breakEmotion: 'shocked',
          },
        },
        {
          id: 'r1-s3-wreck',
          ...DUARTE,
          emotion: 'sweat',
          text: '结果船在休达外海触了礁，整船岩盐都沉进了海里。',
          press: { line: '我们抱着木板才游上岸……你还想怎样？', emotion: 'sweat' },
        },
      ],
    },
    {
      id: 'round-2-cargo',
      title: '第二轮证言：沉没的 20 桶盐',
      statements: [
        {
          id: 'r2-s1-delayed',
          ...DUARTE,
          emotion: 'sweat',
          text: '好吧，也许是逆风耽搁了几天。可船确实是在休达外海沉的！',
          press: { line: '休达港外的暗礁，人人都知道那里危险。', emotion: 'neutral' },
        },
        {
          id: 'r2-s2-signed',
          ...DUARTE,
          emotion: 'confident',
          text: '出港前，优素福亲笔确认了舱单，还盖了他的封蜡。',
          press: { line: '行会手上就有那份舱单，白纸黑字、封蜡完好！', emotion: 'confident' },
          contradiction: {
            clueId: 'clue-seal-wax',
            objectionLine: '异议！优素福的休达商号印戒只用绿蜡，这份舱单封的却是红蜡帆船纹——那是你自己的私印！',
            breakLine: '唔……！',
            breakEmotion: 'shocked',
          },
        },
        {
          id: 'r2-s3-embezzled',
          ...DUARTE,
          emotion: 'confident',
          text: '所以那 20 桶盐全在海底，是他虚报沉船、私吞货款！',
          press: { line: '我？我连码头货栈的门都没进过——', emotion: 'sweat', revealsStatementId: 'r2-s3b-never-unloaded' },
        },
        {
          id: 'r2-s3b-never-unloaded',
          ...DUARTE,
          emotion: 'confident',
          hidden: true,
          text: '圣克拉拉号的货我一桶都没卸过，里斯本的货栈里不可能有我们的盐！',
          press: { line: '不信你去翻！翻得出来算你的！', emotion: 'confident' },
          contradiction: {
            clueId: 'clue-salt-manifest',
            objectionLine: '异议！货栈里找到的舱单副本：3 月 16 日圣克拉拉号卸下岩盐 20 桶入库，经手画押的正是你——杜阿尔特船长本人！',
            breakLine: '……海、海水泡过的废纸，算什么证据……！',
            breakEmotion: 'shocked',
          },
        },
      ],
    },
  ],
  rewards: {
    unlocksMateId: 'mate-yusuf',
    mateLoyalty: 60,
    fame: 30,
    portTrust: [
      { portId: 'ceuta', delta: 10 },
      { portId: 'lisbon', delta: 5 },
    ],
  },
};

// ---------------------------------------------------------------------------
// Case #2《丰沙尔蔗糖检疫封港案》
// ---------------------------------------------------------------------------

const CLERK = { speakerId: 'npc-funchal-quarantine-clerk', portraitKey: 'npc-funchal-quarantine-clerk' } as const;
const BARON = { speakerId: 'npc-alvaro-pestana', portraitKey: 'npc-alvaro-pestana' } as const;

export const CASE_FUNCHAL_SUGAR_QUARANTINE: DebateCase = {
  id: 'case-02-funchal-sugar-quarantine',
  zh: '丰沙尔蔗糖检疫封港案',
  synopsis:
    '自萨菲北返的商船「圣若昂号」靠岸次日，马德拉检疫委员会宣布船上爆发鼠疫，丰沙尔紧急封港。船医海伦娜被指控私放病人上岸、须为封港担责。可封港期间，糖价却翻了一倍……',
  portIds: ['funchal', 'safi'],
  defendantMateId: 'mate-helena',
  playerPortraitKey: 'hero-qsir',
  spots: [
    {
      id: 'spot-funchal-dock-casebook',
      portId: 'funchal',
      buildingKind: 'dock',
      period: 'night',
      speakerId: 'mate-helena',
      portraitKey: 'mate-helena',
      emotion: 'sweat',
      line: '白天委员们盯着我，只有夜里才能把手记给你。你看这些病征——牙龈、腿、旧伤口……这不是瘟疫。',
      unlocksClueId: 'clue-helena-casebook',
    },
    {
      id: 'spot-funchal-harbor-draft',
      portId: 'funchal',
      buildingKind: 'harbor',
      period: 'day',
      speakerId: 'npc-funchal-harbor-porter',
      portraitKey: 'npc-funchal-harbor-porter',
      emotion: 'neutral',
      line: '书吏老爷扔掉的废纸？我收着引火呢。这张写着「封港令」，日子嘛……3 月 1 日。',
      unlocksClueId: 'clue-quarantine-order-draft',
    },
    {
      id: 'spot-safi-warehouse-provisions',
      portId: 'safi',
      buildingKind: 'warehouse',
      period: 'day',
      speakerId: 'mate-tariq',
      portraitKey: 'mate-tariq',
      emotion: 'confident',
      line: '圣若昂号的补给账在这儿，我替你译了：十周海上，没有一筐鲜果，只灌了城外那口苦井的水。',
      unlocksClueId: 'clue-safi-provision-log',
    },
    {
      id: 'spot-funchal-warehouse-ledger',
      portId: 'funchal',
      buildingKind: 'warehouse',
      period: 'night',
      speakerId: 'npc-funchal-warehouse-keeper',
      portraitKey: 'npc-funchal-warehouse-keeper',
      emotion: 'sweat',
      line: '夜里没人查账……这本出入账你看完就放回去，佩斯塔纳老爷要是知道了……',
      unlocksClueId: 'clue-sugar-hoard-ledger',
    },
  ],
  requiredClueIds: ['clue-helena-casebook', 'clue-quarantine-order-draft', 'clue-safi-provision-log', 'clue-sugar-hoard-ledger'],
  maxCredibility: 5,
  wrongPresent: { ...CLERK, emotion: 'confident', text: '这算什么证据？少在这里胡搅蛮缠！' },
  rounds: [
    {
      id: 'round-1-diagnosis',
      title: '第一轮证言：检疫书吏的「疫情报告」',
      statements: [
        {
          id: 'c2-r1-s1-symptoms',
          ...CLERK,
          emotion: 'confident',
          text: '圣若昂号一靠岸，我们就看到船员牙龈出血、两腿浮肿——这正是鼠疫的征兆！',
          press: { line: '那副惨状，任谁看了都知道是瘟疫！', emotion: 'confident' },
          contradiction: {
            clueId: 'clue-helena-casebook',
            objectionLine: '异议！牙龈出血、腿肿、旧伤崩裂是远航缺鲜果蔬的坏血病；鼠疫是高热和腋下、腹股沟的横痃肿块——病人一个都没有，接触过他们的搬运工也无人发病！',
            breakLine: '坏、坏血病？……我、我又不是医生！',
            breakEmotion: 'shocked',
          },
        },
        {
          id: 'c2-r1-s2-order',
          ...CLERK,
          emotion: 'neutral',
          text: '委员会当天就紧急签发了封港令，一刻都没耽搁。',
          press: { line: '起草？当然是看过病人以后才动笔的——', emotion: 'sweat', revealsStatementId: 'c2-r1-s2b-drafted-after' },
        },
        {
          id: 'c2-r1-s2b-drafted-after',
          ...CLERK,
          emotion: 'confident',
          hidden: true,
          text: '封港令是我亲眼看过病人之后才起草的，这一点我以圣徒发誓！',
          press: { line: '我的笔从不说谎！', emotion: 'confident' },
          contradiction: {
            clueId: 'clue-quarantine-order-draft',
            objectionLine: '异议！封港令底稿落款 3 月 1 日，而望哨记录圣若昂号 3 月 2 日正午才出现在海平线上——船还没到，你的封港令就写好了！',
            breakLine: '那、那是……日期写错了！',
            breakEmotion: 'shocked',
          },
        },
        {
          id: 'c2-r1-s3-blame',
          ...CLERK,
          emotion: 'sweat',
          text: '是海伦娜医官私自放病人上岸，她要负全部责任。',
          press: { line: '她……她就是不肯把船员关在船上！', emotion: 'sweat' },
        },
      ],
    },
    {
      id: 'round-2-sugar',
      title: '第二轮证言：糖庄主人的「忧心」',
      statements: [
        {
          id: 'c2-r2-s1-african-plague',
          ...BARON,
          emotion: 'confident',
          text: '萨菲来的船脏得很，病就是他们从非洲带来的瘟疫。',
          press: { line: '那些摩洛哥港口，什么病没有？', emotion: 'confident' },
          contradiction: {
            clueId: 'clue-safi-provision-log',
            objectionLine: '异议！萨菲补给账写着：圣若昂号已在海上十周，只补了硬饼干、咸鱼和苦井的桶水——船员病在缺鲜果蔬和坏水，不是什么传染病！',
            breakLine: '……哼，几个水手的病，与我何干！',
            breakEmotion: 'sweat',
          },
        },
        {
          id: 'c2-r2-s2-no-sale',
          ...BARON,
          emotion: 'neutral',
          text: '封港期间，我的糖庄一斤糖都没趁机卖过，全城人都看着呢。',
          press: { line: '囤糖？我佩斯塔纳家从不干这种事——', emotion: 'sweat', revealsStatementId: 'c2-r2-s2b-no-hoard' },
        },
        {
          id: 'c2-r2-s2b-no-hoard',
          ...BARON,
          emotion: 'confident',
          hidden: true,
          text: '封港前我没多收过一桶糖，仓库里全是去年的陈货！',
          press: { line: '不信你去仓库看！', emotion: 'confident' },
          contradiction: {
            clueId: 'clue-sugar-hoard-ledger',
            objectionLine: '异议！你的仓库账写得明明白白：封港前三天连收白糖 140 阿罗巴，封港第五天起以两倍价卖给急着离港的外国商船！',
            breakLine: '这……这本账怎么会在你手上！',
            breakEmotion: 'shocked',
          },
        },
        {
          id: 'c2-r2-s3-helena',
          ...BARON,
          emotion: 'confident',
          text: '一个女医官，懂什么检疫？',
          press: { line: '岛上的事，轮不到外人插嘴。', emotion: 'neutral' },
        },
      ],
    },
  ],
  rewards: {
    unlocksMateId: 'mate-helena',
    mateLoyalty: 60,
    fame: 35,
    portTrust: [
      { portId: 'funchal', delta: 10 },
      { portId: 'safi', delta: 5 },
    ],
  },
};

// ---------------------------------------------------------------------------
// Case #3《大里贝拉盐税伪印案》
// ---------------------------------------------------------------------------

const FARMER = { speakerId: 'npc-afonso-melo', portraitKey: 'npc-afonso-melo' } as const;

export const CASE_RIBEIRA_SALT_SEAL: DebateCase = {
  id: 'case-03-ribeira-salt-seal',
  zh: '大里贝拉盐税伪印案',
  synopsis:
    '佛得角大里贝拉的王室盐税包税商阿方索·梅洛向卡拉维尔「圣卢西亚号」追缴双倍盐税并扣船，称船在马约岛多装了 30 吨盐、瞒报偷税，而做舱容计算的领航员碧翠丝就是造假的人。追缴令上盖着「里斯本王室海关」的铅封……',
  portIds: ['ribeira-grande', 'las-palmas'],
  defendantMateId: 'mate-beatriz',
  playerPortraitKey: 'hero-qsir',
  spots: [
    {
      id: 'spot-ribeira-market-balance',
      portId: 'ribeira-grande',
      buildingKind: 'market',
      period: 'day',
      speakerId: 'npc-ribeira-weighmaster',
      portraitKey: 'npc-ribeira-weighmaster',
      emotion: 'sweat',
      line: '梅洛老爷的秤？白天在交易所摆着呢。你要换盘再称一遍？……这、这不合规矩吧。',
      unlocksClueId: 'clue-unequal-balance',
    },
    {
      id: 'spot-ribeira-tavern-seal',
      portId: 'ribeira-grande',
      buildingKind: 'tavern',
      period: 'night',
      speakerId: 'npc-ribeira-pewterer',
      portraitKey: 'npc-ribeira-pewterer',
      emotion: 'confident',
      line: '给我看看那铅封——哈！浑天仪是反的。照着真铅封的样子直接刻印模、却不晓得印模要刻反像的外行，才会压出这种东西。',
      unlocksClueId: 'clue-forged-lead-seal',
    },
    {
      id: 'spot-las-palmas-shipyard-measure',
      portId: 'las-palmas',
      buildingKind: 'shipyard',
      period: 'day',
      speakerId: 'npc-las-palmas-shipwright',
      portraitKey: 'npc-las-palmas-shipwright',
      emotion: 'neutral',
      line: '圣卢西亚号上个月在我这儿倾船修底，龙骨、船宽、舱深都量过：60 吨，一吨都多不了。',
      unlocksClueId: 'clue-santa-luzia-measure',
    },
    {
      id: 'spot-las-palmas-harbor-register',
      portId: 'las-palmas',
      buildingKind: 'harbor',
      period: 'dusk',
      speakerId: 'npc-las-palmas-customs-clerk',
      portraitKey: 'npc-las-palmas-customs-clerk',
      emotion: 'neutral',
      line: '收工前给你翻登记簿：圣卢西亚号卸盐 60 吨，官秤过磅、照章完税，碧翠丝领航员签的字。',
      unlocksClueId: 'clue-las-palmas-salt-register',
    },
  ],
  requiredClueIds: ['clue-unequal-balance', 'clue-forged-lead-seal', 'clue-santa-luzia-measure', 'clue-las-palmas-salt-register'],
  maxCredibility: 5,
  wrongPresent: { ...FARMER, emotion: 'confident', text: '拿这种东西来搪塞王室包税人？可笑！' },
  rounds: [
    {
      id: 'round-1-weight',
      title: '第一轮证言：秤与舱容',
      statements: [
        {
          id: 'c3-r1-s1-balance',
          ...FARMER,
          emotion: 'confident',
          text: '我的秤是里斯本校验过的，称出 121 阿罗巴就是 121 阿罗巴！',
          press: { line: '秤杆、秤盘、砝码，样样合规！', emotion: 'confident' },
          contradiction: {
            clueId: 'clue-unequal-balance',
            objectionLine: '异议！同一袋盐换盘再称，一边 121、一边 100——你的秤两臂不等长！真重只有两数的几何平均 110 阿罗巴，你多算了一成！',
            breakLine: '换、换盘？谁准你动我的秤！',
            breakEmotion: 'shocked',
          },
        },
        {
          id: 'c3-r1-s2-capacity',
          ...FARMER,
          emotion: 'neutral',
          text: '圣卢西亚号装满能装九十吨，她就装了九十吨。',
          press: { line: '舱容？那是我亲手量的——', emotion: 'sweat', revealsStatementId: 'c3-r1-s2b-measured' },
        },
        {
          id: 'c3-r1-s2b-measured',
          ...FARMER,
          emotion: 'confident',
          hidden: true,
          text: '那船的舱容我亲手丈量过，足足九十吨！',
          press: { line: '我量船的时候你还在穿开裆裤！', emotion: 'confident' },
          contradiction: {
            clueId: 'clue-santa-luzia-measure',
            objectionLine: '异议！拉斯帕尔马斯船坞倾船修底时按龙骨、船宽与舱深丈量过：圣卢西亚号舱容 60 吨，船坞长与船主画押为证！',
            breakLine: '……船、船坞的人懂什么丈量！',
            breakEmotion: 'sweat',
          },
        },
        {
          id: 'c3-r1-s3-blame',
          ...FARMER,
          emotion: 'sweat',
          text: '舱容是碧翠丝算的，账也是她做的假。',
          press: { line: '领航员管算数，出了错当然找她！', emotion: 'sweat' },
        },
      ],
    },
    {
      id: 'round-2-seal',
      title: '第二轮证言：王室铅封与「多出来的盐」',
      statements: [
        {
          id: 'c3-r2-s1-seal',
          ...FARMER,
          emotion: 'confident',
          text: '追缴令盖着里斯本王室海关的铅封，谁敢不认？',
          press: { line: '王室的封印，就是国王的意志！', emotion: 'confident' },
          contradiction: {
            clueId: 'clue-forged-lead-seal',
            objectionLine: '异议！王室海关铅封上的浑天仪纹是正向的，你这枚却左右颠倒——是有人照着真封的印面刻了一枚没反刻的假印模！',
            breakLine: '这……这不可能……！',
            breakEmotion: 'shocked',
          },
        },
        {
          id: 'c3-r2-s2-sold',
          ...FARMER,
          emotion: 'neutral',
          text: '碧翠丝把多出来的 30 吨盐偷偷卖在了拉斯帕尔马斯。',
          press: { line: '证据？她在那儿一定没报关——', emotion: 'sweat', revealsStatementId: 'c3-r2-s2b-no-record' },
        },
        {
          id: 'c3-r2-s2b-no-record',
          ...FARMER,
          emotion: 'confident',
          hidden: true,
          text: '拉斯帕尔马斯海关根本没有圣卢西亚号的卸货记录！',
          press: { line: '不信你去查！', emotion: 'confident' },
          contradiction: {
            clueId: 'clue-las-palmas-salt-register',
            objectionLine: '异议！拉斯帕尔马斯港务所登记得清清楚楚：圣卢西亚号卸盐 60 吨，官秤过磅、照章完税——根本没有什么「多出来的 30 吨」！',
            breakLine: '……我、我的秤……我的封印……全完了……',
            breakEmotion: 'shocked',
          },
        },
        {
          id: 'c3-r2-s3-navigator',
          ...FARMER,
          emotion: 'confident',
          text: '一个女领航员，懂什么货舱吨位？',
          press: { line: '算星星的人，也配算吨位？', emotion: 'neutral' },
        },
      ],
    },
  ],
  rewards: {
    unlocksMateId: 'mate-beatriz',
    mateLoyalty: 60,
    fame: 35,
    portTrust: [
      { portId: 'ribeira-grande', delta: 10 },
      { portId: 'las-palmas', delta: 5 },
    ],
  },
};

export const DEBATE_CASES: readonly DebateCase[] = [CASE_LISBON_CEUTA_SALT, CASE_FUNCHAL_SUGAR_QUARANTINE, CASE_RIBEIRA_SALT_SEAL];

export function getDebateCase(id: string): DebateCase | undefined {
  return DEBATE_CASES.find((c) => c.id === id);
}
