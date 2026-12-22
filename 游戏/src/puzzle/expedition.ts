// 《古墓丽影 / 神秘海域》风：网格遗迹机关微关卡 + 取宝后逃生 QTE。
// Pure data + pure functions. Plain-node importable: no DOM / three.js.
// Grid convention matches ports: x east, y south (row 0 = north edge), 1 cell = 1 unit.
// D7: every mechanism is period hydraulics / optics (sluices, counterweights, bronze mirrors) — nothing supernatural.
import type { MateId, PuzzlePortId } from './journal.ts';

export type ExpDir = 'n' | 's' | 'e' | 'w';
export type Pos = readonly [number, number];

export type TileKind =
  | 'floor'
  | 'wall'
  | 'water'
  | 'shallow'
  | 'pit'
  | 'pressure-plate'
  | 'lever'
  | 'movable-block'
  | 'water-gate'
  | 'mirror'
  | 'sunbeam-source'
  | 'exit'
  | 'treasure'
  | 'stone-door'
  | 'light-sensor';

/** Map legend for level rows. 'B' = movable block on floor, '@' = player start on floor. */
export const TILE_LEGEND: Readonly<Record<string, TileKind>> = {
  '.': 'floor',
  '#': 'wall',
  '~': 'water',
  ',': 'shallow',
  o: 'pit',
  _: 'pressure-plate',
  L: 'lever',
  B: 'floor',
  G: 'water-gate',
  M: 'mirror',
  S: 'sunbeam-source',
  E: 'exit',
  T: 'treasure',
  D: 'stone-door',
  R: 'light-sensor',
  '@': 'floor',
};

export type MirrorSlant = '/' | '\\';
export type QteDifficulty = 'voyager' | 'captain';
export type QteGrade = 'miss' | 'good' | 'perfect';

/**
 * Escape QTE challenge. Shape follows the M-B combat QTE contract (difficulty voyager/captain,
 * kinds timing-bar / sequence, [greenStart, greenEnd] / [perfectStart, perfectEnd] on a 0..1 bar,
 * grades miss / good / perfect) so the UI can reuse one QTE widget.
 */
export type ExpeditionQteChallenge = {
  id: string;
  kind: 'timing-bar' | 'sequence';
  prompt: string;
  /** sequence: keys to press in order; timing-bar: the single confirm key */
  keys: readonly string[];
  timeLimitSec: number;
  greenStart: number;
  greenEnd: number;
  perfectStart: number;
  perfectEnd: number;
};

export type EscapeStageTemplate = {
  id: string;
  kind: 'timing-bar' | 'sequence';
  prompt: string;
  keys: readonly string[];
  /** base (captain) widths on the 0..1 bar; voyager widens them */
  greenWidth: number;
  perfectWidth: number;
  /** base (captain) time limit; voyager gets more */
  timeLimitSec: number;
};

export type ExpeditionRewards = {
  unlocksMateId: MateId;
  trinket: { id: string; zh: string; note: string };
  fame: number;
  /** extra fame for clearing every escape stage with perfect on captain */
  captainPerfectBonusFame: number;
  discoveryId: string;
};

export type ExpeditionLevel = {
  id: string;
  zh: string;
  synopsis: string;
  nearPortId: PuzzlePortId;
  /** discovery id in src/play/catalog.ts DISCOVERIES */
  siteId: string;
  rows: readonly string[];
  levers: readonly { id: string; at: Pos; zh: string }[];
  /** lever ids in the order the journal diagram prescribes; pulling all drains water and opens gates */
  journalOrder: readonly string[];
  /** clue id of the journal diagram that tells the order */
  journalDiagramClueId?: string;
  /** short diagram caption the UI overlays next to the levers (the order as drawn in the journal) */
  journalDiagramHint: string;
  doors: readonly { at: Pos; plates?: readonly Pos[]; sensors?: readonly Pos[] }[];
  mirrors: readonly { at: Pos; slant: MirrorSlant }[];
  sunbeams: readonly { at: Pos; dir: ExpDir }[];
  escapeStages: readonly EscapeStageTemplate[];
  rewards: ExpeditionRewards;
};

// ---------------------------------------------------------------------------
// Seeded PRNG (mulberry32) — all randomness is explicit and replayable
// ---------------------------------------------------------------------------

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

export type ExpeditionPhase = 'explore' | 'escape' | 'escaped' | 'failed';

export type EscapeState = {
  stageIndex: number;
  misses: number;
  allowedMisses: number;
  challenges: ExpeditionQteChallenge[];
  grades: QteGrade[];
  attempt: number;
};

export type ExpeditionState = {
  levelId: string;
  width: number;
  height: number;
  /** row-major base tiles (blocks live in `blocks`) */
  tiles: TileKind[];
  blocks: string[];
  player: { x: number; y: number; facing: ExpDir };
  leverProgress: string[];
  drained: boolean;
  mirrors: Record<string, MirrorSlant>;
  openDoors: string[];
  litSensors: string[];
  beamCells: string[];
  hasTreasure: boolean;
  phase: ExpeditionPhase;
  difficulty: QteDifficulty;
  seed: number;
  rockfallWarnings: number;
  steps: number;
  escape?: EscapeState;
};

export type ExpeditionEvent =
  | { kind: 'moved' }
  | { kind: 'bump'; tile: TileKind }
  | { kind: 'pushed'; from: string; to: string; filledPit: boolean }
  | { kind: 'lever'; leverId: string; progress: number; drained: boolean }
  | { kind: 'rockfall-warning'; leverId: string; expected: string }
  | { kind: 'mirror-rotated'; at: string; slant: MirrorSlant }
  | { kind: 'door-opened'; at: string }
  | { kind: 'treasure'; escape: EscapeState }
  | { kind: 'escape-stage'; grade: QteGrade; stageIndex: number; misses: number }
  | { kind: 'escaped' }
  | { kind: 'escape-failed' }
  | { kind: 'nothing' }
  | { kind: 'ignored' };

export type ExpeditionStepResult = { state: ExpeditionState; events: ExpeditionEvent[] };

const key = (x: number, y: number): string => `${x},${y}`;

export const EXP_DIR_DELTA: Readonly<Record<ExpDir, readonly [number, number]>> = {
  n: [0, -1],
  s: [0, 1],
  e: [1, 0],
  w: [-1, 0],
};

function tileAt(state: ExpeditionState, x: number, y: number): TileKind {
  if (x < 0 || y < 0 || x >= state.width || y >= state.height) return 'wall';
  return state.tiles[y * state.width + x]!;
}

function isDoorOpen(state: ExpeditionState, x: number, y: number): boolean {
  return state.openDoors.includes(key(x, y));
}

/** Ground the player (or a block) can stand on. */
function isWalkable(state: ExpeditionState, x: number, y: number): boolean {
  const t = tileAt(state, x, y);
  if (t === 'stone-door') return isDoorOpen(state, x, y);
  return t === 'floor' || t === 'shallow' || t === 'pressure-plate' || t === 'exit' || t === 'treasure';
}

function recompute(state: ExpeditionState, level: ExpeditionLevel): { state: ExpeditionState; opened: string[] } {
  // sunbeams
  const beam = new Set<string>();
  const lit = new Set<string>();
  for (const src of level.sunbeams) {
    let [x, y] = src.at;
    let dir = src.dir;
    for (let i = 0; i < state.width * state.height * 4; i++) {
      const d = EXP_DIR_DELTA[dir];
      x += d[0];
      y += d[1];
      const t = tileAt(state, x, y);
      const k = key(x, y);
      if (t === 'wall' || t === 'lever' || t === 'sunbeam-source' || t === 'water-gate') break;
      if (t === 'stone-door' && !isDoorOpen(state, x, y)) break;
      if (state.blocks.includes(k)) break;
      beam.add(k);
      if (t === 'light-sensor') {
        lit.add(k);
        break;
      }
      if (t === 'mirror') dir = reflect(dir, state.mirrors[k] ?? '/');
    }
  }
  const litSensors = [...lit];
  const openDoors: string[] = [];
  for (const door of level.doors) {
    const platesOk = (door.plates ?? []).every(([px, py]) => state.blocks.includes(key(px, py)));
    const sensorsOk = (door.sensors ?? []).every(([sx, sy]) => lit.has(key(sx, sy)));
    if (platesOk && sensorsOk) openDoors.push(key(door.at[0], door.at[1]));
  }
  const opened = openDoors.filter((k) => !state.openDoors.includes(k));
  return { state: { ...state, beamCells: [...beam], litSensors, openDoors }, opened };
}

/** '/' : east→north, north→east, west→south, south→west. '\' : east→south, south→east, west→north, north→west. */
export function reflect(dir: ExpDir, slant: MirrorSlant): ExpDir {
  if (slant === '/') return ({ e: 'n', n: 'e', w: 's', s: 'w' } as const)[dir];
  return ({ e: 's', s: 'e', w: 'n', n: 'w' } as const)[dir];
}

export function createExpedition(level: ExpeditionLevel, opts: { difficulty?: QteDifficulty; seed?: number } = {}): ExpeditionState {
  const height = level.rows.length;
  const width = level.rows[0]?.length ?? 0;
  const tiles: TileKind[] = [];
  const blocks: string[] = [];
  let player = { x: 0, y: 0, facing: 'n' as ExpDir };
  for (let y = 0; y < height; y++) {
    const row = level.rows[y]!;
    if (row.length !== width) throw new Error(`level ${level.id} row ${y} has width ${row.length}, expected ${width}`);
    for (let x = 0; x < width; x++) {
      const ch = row[x]!;
      const t = TILE_LEGEND[ch];
      if (!t) throw new Error(`level ${level.id} has unknown tile '${ch}' at ${x},${y}`);
      tiles.push(t);
      if (ch === 'B') blocks.push(key(x, y));
      if (ch === '@') player = { x, y, facing: 'n' };
    }
  }
  const mirrors: Record<string, MirrorSlant> = {};
  for (const m of level.mirrors) mirrors[key(m.at[0], m.at[1])] = m.slant;
  const base: ExpeditionState = {
    levelId: level.id,
    width,
    height,
    tiles,
    blocks,
    player,
    leverProgress: [],
    drained: false,
    mirrors,
    openDoors: [],
    litSensors: [],
    beamCells: [],
    hasTreasure: false,
    phase: 'explore',
    difficulty: opts.difficulty ?? 'voyager',
    seed: opts.seed ?? 1,
    rockfallWarnings: 0,
    steps: 0,
  };
  return recompute(base, level).state;
}

function doorEvents(opened: string[]): ExpeditionEvent[] {
  return opened.map((at) => ({ kind: 'door-opened', at }) as const);
}

/** Walk one cell (or push a block). Facing always turns toward dir, even when blocked. */
export function movePlayer(state: ExpeditionState, level: ExpeditionLevel, dir: ExpDir): ExpeditionStepResult {
  if (state.phase !== 'explore') return { state, events: [{ kind: 'ignored' }] };
  const [dx, dy] = EXP_DIR_DELTA[dir];
  const tx = state.player.x + dx;
  const ty = state.player.y + dy;
  const turned: ExpeditionState = { ...state, player: { ...state.player, facing: dir } };
  const tk = key(tx, ty);
  const events: ExpeditionEvent[] = [];
  let next = turned;

  if (state.blocks.includes(tk)) {
    const bx = tx + dx;
    const by = ty + dy;
    const bk = key(bx, by);
    const beyond = tileAt(state, bx, by);
    const blocked = state.blocks.includes(bk);
    if (!blocked && beyond === 'pit') {
      const tiles = state.tiles.slice();
      tiles[by * state.width + bx] = 'floor';
      next = { ...turned, tiles, blocks: state.blocks.filter((b) => b !== tk), player: { x: tx, y: ty, facing: dir } };
      events.push({ kind: 'pushed', from: tk, to: bk, filledPit: true });
    } else if (!blocked && isWalkable(state, bx, by) && beyond !== 'treasure' && beyond !== 'exit') {
      next = { ...turned, blocks: state.blocks.map((b) => (b === tk ? bk : b)), player: { x: tx, y: ty, facing: dir } };
      events.push({ kind: 'pushed', from: tk, to: bk, filledPit: false });
    } else {
      return { state: turned, events: [{ kind: 'bump', tile: 'movable-block' }] };
    }
  } else if (isWalkable(state, tx, ty)) {
    next = { ...turned, player: { x: tx, y: ty, facing: dir } };
    events.push({ kind: 'moved' });
  } else {
    return { state: turned, events: [{ kind: 'bump', tile: tileAt(state, tx, ty) }] };
  }

  next = { ...next, steps: state.steps + 1 };
  const r = recompute(next, level);
  next = r.state;
  events.push(...doorEvents(r.opened));

  if (tileAt(next, next.player.x, next.player.y) === 'treasure' && !next.hasTreasure) {
    const tiles = next.tiles.slice();
    tiles[next.player.y * next.width + next.player.x] = 'floor';
    const escape = createEscape(level, next.difficulty, next.seed, 1);
    next = { ...next, tiles, hasTreasure: true, phase: 'escape', escape };
    events.push({ kind: 'treasure', escape });
  }
  return { state: next, events };
}

/** Use the fixture the player is facing: pull a lever or rotate a bronze mirror. */
export function interact(state: ExpeditionState, level: ExpeditionLevel): ExpeditionStepResult {
  if (state.phase !== 'explore') return { state, events: [{ kind: 'ignored' }] };
  const [dx, dy] = EXP_DIR_DELTA[state.player.facing];
  const fx = state.player.x + dx;
  const fy = state.player.y + dy;
  const t = tileAt(state, fx, fy);
  const fk = key(fx, fy);

  if (t === 'lever') {
    const lever = level.levers.find((l) => l.at[0] === fx && l.at[1] === fy);
    if (!lever) return { state, events: [{ kind: 'nothing' }] };
    if (state.drained || state.leverProgress.includes(lever.id)) {
      return { state, events: [{ kind: 'lever', leverId: lever.id, progress: state.leverProgress.length, drained: state.drained }] };
    }
    const expected = level.journalOrder[state.leverProgress.length]!;
    if (lever.id !== expected) {
      // 次序错误：池壁卸压不均，碎石落下作警示；所有闸门回落，需按手账重来。不会致死。
      const next: ExpeditionState = { ...state, leverProgress: [], rockfallWarnings: state.rockfallWarnings + 1 };
      return { state: next, events: [{ kind: 'rockfall-warning', leverId: lever.id, expected }] };
    }
    const leverProgress = [...state.leverProgress, lever.id];
    let next: ExpeditionState = { ...state, leverProgress };
    const drained = leverProgress.length === level.journalOrder.length;
    if (drained) {
      const tiles = state.tiles.map((k) => (k === 'water' || k === 'water-gate' ? 'shallow' : k));
      next = { ...next, tiles, drained: true };
    }
    const r = recompute(next, level);
    return { state: r.state, events: [{ kind: 'lever', leverId: lever.id, progress: leverProgress.length, drained }, ...doorEvents(r.opened)] };
  }

  if (t === 'mirror') {
    const slant: MirrorSlant = state.mirrors[fk] === '/' ? '\\' : '/';
    const r = recompute({ ...state, mirrors: { ...state.mirrors, [fk]: slant } }, level);
    return { state: r.state, events: [{ kind: 'mirror-rotated', at: fk, slant }, ...doorEvents(r.opened)] };
  }

  return { state, events: [{ kind: 'nothing' }] };
}

// ---------------------------------------------------------------------------
// Escape QTE
// ---------------------------------------------------------------------------

export const ESCAPE_TUNING = {
  allowedMisses: { voyager: 2, captain: 0 },
  windowScale: { voyager: 1.6, captain: 1 },
  timeScale: { voyager: 1.5, captain: 1 },
} as const;

/** Build the escape QTE sequence; the window positions on the bar are placed by the seeded PRNG. */
export function createEscape(level: ExpeditionLevel, difficulty: QteDifficulty, seed: number, attempt: number): EscapeState {
  const rand = mulberry32(seed * 7919 + attempt);
  const scale = ESCAPE_TUNING.windowScale[difficulty];
  const challenges = level.escapeStages.map((s): ExpeditionQteChallenge => {
    const green = Math.min(0.9, s.greenWidth * scale);
    const perfect = Math.min(green, s.perfectWidth * scale);
    const center = green / 2 + rand() * (1 - green);
    return {
      id: s.id,
      kind: s.kind,
      prompt: s.prompt,
      keys: s.keys,
      timeLimitSec: s.timeLimitSec * ESCAPE_TUNING.timeScale[difficulty],
      greenStart: center - green / 2,
      greenEnd: center + green / 2,
      perfectStart: center - perfect / 2,
      perfectEnd: center + perfect / 2,
    };
  });
  return { stageIndex: 0, misses: 0, allowedMisses: ESCAPE_TUNING.allowedMisses[difficulty], challenges, grades: [], attempt };
}

/** Grade a timing-bar confirm at cursor position 0..1. */
export function judgeTimingBar(ch: ExpeditionQteChallenge, cursor: number): QteGrade {
  if (cursor >= ch.perfectStart && cursor <= ch.perfectEnd) return 'perfect';
  if (cursor >= ch.greenStart && cursor <= ch.greenEnd) return 'good';
  return 'miss';
}

/** Grade a key sequence entered within elapsedSec. */
export function judgeSequence(ch: ExpeditionQteChallenge, inputs: readonly string[], elapsedSec: number): QteGrade {
  const match = inputs.length === ch.keys.length && inputs.every((k, i) => k === ch.keys[i]);
  if (!match || elapsedSec > ch.timeLimitSec) return 'miss';
  return elapsedSec <= ch.timeLimitSec * 0.5 ? 'perfect' : 'good';
}

export function currentEscapeChallenge(state: ExpeditionState): ExpeditionQteChallenge | undefined {
  return state.phase === 'escape' ? state.escape?.challenges[state.escape.stageIndex] : undefined;
}

/** Apply the grade of the current escape stage. Misses beyond the tier's tolerance fail the escape. */
export function resolveEscapeStage(state: ExpeditionState, grade: QteGrade): ExpeditionStepResult {
  const esc = state.escape;
  if (state.phase !== 'escape' || !esc) return { state, events: [{ kind: 'ignored' }] };
  const misses = esc.misses + (grade === 'miss' ? 1 : 0);
  const stageIndex = esc.stageIndex + 1;
  const escape: EscapeState = { ...esc, misses, stageIndex, grades: [...esc.grades, grade] };
  const ev: ExpeditionEvent = { kind: 'escape-stage', grade, stageIndex: esc.stageIndex, misses };
  if (misses > esc.allowedMisses) {
    return { state: { ...state, escape, phase: 'failed' }, events: [ev, { kind: 'escape-failed' }] };
  }
  if (stageIndex >= esc.challenges.length) {
    const exit = findTile(state, 'exit');
    const player = exit ? { x: exit[0], y: exit[1], facing: 's' as ExpDir } : state.player;
    return { state: { ...state, escape, phase: 'escaped', player }, events: [ev, { kind: 'escaped' }] };
  }
  return { state: { ...state, escape }, events: [ev] };
}

/** Retry the escape from the treasure chamber (treasure is kept, new seeded windows). */
export function retryEscape(state: ExpeditionState, level: ExpeditionLevel): ExpeditionState {
  if (state.phase !== 'failed' || !state.escape) return state;
  return { ...state, phase: 'escape', escape: createEscape(level, state.difficulty, state.seed, state.escape.attempt + 1) };
}

function findTile(state: ExpeditionState, kind: TileKind): Pos | undefined {
  const i = state.tiles.indexOf(kind);
  return i < 0 ? undefined : [i % state.width, Math.floor(i / state.width)];
}

export type ExpeditionOutcome = ExpeditionRewards & { fameTotal: number };

export function expeditionRewards(state: ExpeditionState, level: ExpeditionLevel): ExpeditionOutcome | undefined {
  if (state.phase !== 'escaped') return undefined;
  const allPerfect = state.escape?.grades.every((g) => g === 'perfect') ?? false;
  const bonus = state.difficulty === 'captain' && allPerfect ? level.rewards.captainPerfectBonusFame : 0;
  return { ...level.rewards, fameTotal: level.rewards.fame + bonus };
}

/** UI contract: what PortView-style renderers need to draw the ruin. */
export type ExpeditionView = {
  width: number;
  height: number;
  /** row-major, with blocks, open doors and mirror slants resolved */
  cells: { tile: TileKind; open?: boolean; lit?: boolean; beam?: boolean; slant?: MirrorSlant }[];
  player: { x: number; y: number; facing: ExpDir };
  phase: ExpeditionPhase;
  leverProgress: number;
  leverTotal: number;
  rockfallWarnings: number;
  qte?: ExpeditionQteChallenge;
};

export function expeditionView(state: ExpeditionState, level: ExpeditionLevel): ExpeditionView {
  const cells = state.tiles.map((tile, i) => {
    const k = key(i % state.width, Math.floor(i / state.width));
    const cell: ExpeditionView['cells'][number] = { tile: state.blocks.includes(k) ? 'movable-block' : tile };
    if (tile === 'stone-door') cell.open = state.openDoors.includes(k);
    if (tile === 'light-sensor') cell.lit = state.litSensors.includes(k);
    if (tile === 'mirror') cell.slant = state.mirrors[k] ?? '/';
    if (state.beamCells.includes(k)) cell.beam = true;
    return cell;
  });
  const view: ExpeditionView = {
    width: state.width,
    height: state.height,
    cells,
    player: state.player,
    phase: state.phase,
    leverProgress: state.leverProgress.length,
    leverTotal: level.journalOrder.length,
    rockfallWarnings: state.rockfallWarnings,
  };
  const qte = currentEscapeChallenge(state);
  if (qte) view.qte = qte;
  return view;
}

// ---------------------------------------------------------------------------
// Expedition #1《迦太基沉石蓄水池》
// ---------------------------------------------------------------------------

export const EXPEDITION_CARTHAGE_CISTERN: ExpeditionLevel = {
  id: 'exp-carthage-cistern',
  zh: '迦太基沉石蓄水池',
  synopsis:
    '突尼斯湾北岸迦太基古城遗址下，罗马时期由扎格万引水渠供水的石砌蓄水池早已废弃半淹。1535 年突尼斯城破之际，一位哈夫斯王朝学者把青铜星盘藏进池底石龛。按手账上的水闸次序排空蓄水池、推石压住石门配重，才能取回星盘残片。',
  nearPortId: 'tunis',
  siteId: 'ruins-of-carthage',
  rows: [
    '##########',
    '#T.D.....#',
    '####.B._.#',
    '#~~~~~~~~#',
    '#~~~~~~~~#',
    '#~~G~~G~~#',
    '#........#',
    '#L..@...L#',
    '#.....L..#',
    '####E#####',
  ],
  levers: [
    { id: 'north', at: [6, 8], zh: '北闸（泄上池）' },
    { id: 'west', at: [1, 7], zh: '西闸（通中渠）' },
    { id: 'east', at: [8, 7], zh: '东闸（放入海渠）' },
  ],
  journalOrder: ['north', 'west', 'east'],
  journalDiagramClueId: 'clue-carthage-sluice-diagram',
  journalDiagramHint: '北闸 → 西闸 → 东闸',
  doors: [{ at: [3, 1], plates: [[7, 2]] }],
  mirrors: [],
  sunbeams: [],
  escapeStages: [
    {
      id: 'esc-1-falling-stones',
      kind: 'timing-bar',
      prompt: '取下星盘的瞬间，石龛配重松动，顶上碎石落下——看准空当闪身！',
      keys: ['Space'],
      greenWidth: 0.22,
      perfectWidth: 0.08,
      timeLimitSec: 2,
    },
    {
      id: 'esc-2-surge-steps',
      kind: 'sequence',
      prompt: '北风暴潮推高海面，海水顺古港排水渠倒灌入池——沿石阶连跳上岸！',
      keys: ['ArrowUp', 'ArrowUp', 'ArrowRight'],
      greenWidth: 0.3,
      perfectWidth: 0.1,
      timeLimitSec: 2.5,
    },
    {
      id: 'esc-3-closing-gate',
      kind: 'timing-bar',
      prompt: '出口闸板在水压下缓缓落下——在它合拢前滑身钻过！',
      keys: ['Space'],
      greenWidth: 0.18,
      perfectWidth: 0.06,
      timeLimitSec: 1.8,
    },
  ],
  rewards: {
    unlocksMateId: 'mate-tariq',
    trinket: {
      id: 'trinket-hafsid-astrolabe-plate',
      zh: '哈夫斯朝青铜星盘残片',
      note: '一片刻有阿拉伯文星名与纬度刻线的青铜星盘盘面。中世纪伊斯兰世界的星盘制作极为精良，突尼斯在哈夫斯王朝时期是北非学术重镇。',
    },
    fame: 40,
    captainPerfectBonusFame: 20,
    discoveryId: 'ruins-of-carthage',
  },
};

// ---------------------------------------------------------------------------
// Expedition #2《亚速尔玄武岩灯镜海洞》
// ---------------------------------------------------------------------------

export const EXPEDITION_AZORES_LIGHTHOUSE: ExpeditionLevel = {
  id: 'exp-azores-lighthouse-cave',
  zh: '亚速尔玄武岩灯镜海洞',
  synopsis:
    '亚速尔火山岛南崖下的熔岩管海洞，是一代代领航人藏放仪器与航路笔记的地方。洞内渔民用木闸板拦出潮池，洞顶石缝透下的日光要靠一面青铜镜引向石门旁的感光石孔。按手账次序开闸泄潮、推石填平断崖缺口、转镜引光，才能取回伊纳西奥师父留下的测天杖。',
  nearPortId: 'angra',
  siteId: 'azores',
  rows: [
    '##########',
    '#T..#.R..#',
    '#...D....#',
    '#####.M.S#',
    '#####o####',
    '#....B...#',
    '#~~~~~~~~#',
    '#~~G~~~~~#',
    '#L..@...L#',
    '####E##L##',
  ],
  levers: [
    { id: 'west', at: [1, 8], zh: '西闸（放外潮）' },
    { id: 'south', at: [7, 9], zh: '南闸（泄中池）' },
    { id: 'east', at: [8, 8], zh: '东闸（排内渠）' },
  ],
  journalOrder: ['west', 'south', 'east'],
  journalDiagramClueId: 'clue-azores-valve-diagram',
  journalDiagramHint: '西闸 → 南闸 → 东闸',
  doors: [{ at: [4, 2], sensors: [[6, 1]] }],
  mirrors: [{ at: [6, 3], slant: '/' }],
  sunbeams: [{ at: [8, 3], dir: 'w' }],
  escapeStages: [
    {
      id: 'esc2-1-surge',
      kind: 'timing-bar',
      prompt: '涨潮的第一道浪涌灌进熔岩管——趁浪头退去的一瞬冲过低洼处！',
      keys: ['Space'],
      greenWidth: 0.24,
      perfectWidth: 0.08,
      timeLimitSec: 2,
    },
    {
      id: 'esc2-2-basalt-steps',
      kind: 'sequence',
      prompt: '海水漫上玄武岩柱阶——按节奏一级级跳上去！',
      keys: ['ArrowUp', 'ArrowRight', 'ArrowUp'],
      greenWidth: 0.3,
      perfectWidth: 0.1,
      timeLimitSec: 2.5,
    },
    {
      id: 'esc2-3-cave-mouth',
      kind: 'timing-bar',
      prompt: '洞口只剩一线空隙，下一道浪就会封死——看准时机潜身穿出！',
      keys: ['Space'],
      greenWidth: 0.16,
      perfectWidth: 0.05,
      timeLimitSec: 1.6,
    },
  ],
  rewards: {
    unlocksMateId: 'mate-inacio',
    trinket: {
      id: 'trinket-balestilha-bronze-vane',
      zh: '青铜雅各布杖（测天杖）滑片',
      note: '雅各布杖（葡语 balestilha）由一根刻度长杆与可滑动的横片组成，16 世纪初起被葡萄牙领航员用来测量太阳与北极星高度，比星盘更适合在颠簸的甲板上使用。',
    },
    fame: 50,
    captainPerfectBonusFame: 25,
    discoveryId: 'azores',
  },
};

// ---------------------------------------------------------------------------
// Expedition #3《直布罗陀赫拉克勒斯潮汐岩窟》
// ---------------------------------------------------------------------------

export const EXPEDITION_GIBRALTAR_VAULT: ExpeditionLevel = {
  id: 'exp-gibraltar-tide-vault',
  zh: '直布罗陀赫拉克勒斯潮汐岩窟',
  synopsis:
    '直布罗陀巨岩东侧的石灰岩海蚀洞，涨潮时只露半个洞口。1462 年卡斯蒂利亚夺取直布罗陀前，一位安达卢西亚天文学者把青铜星盘底板藏进洞底石室。按手稿次序开排潮石闸、推石填平暗坑、转铜镜引日光开第一道石门、再推石压住配重板开第二道石门，才能取出星盘。',
  nearPortId: 'ceuta',
  siteId: 'strait-of-gibraltar',
  rows: [
    '##########',
    '#T.D..B._#',
    '#####D####',
    '#S..M....#',
    '####R##o##',
    '#......B.#',
    '#~~~~~~~~#',
    '#~~~G~~~~#',
    '#L..@...L#',
    '####E##L##',
  ],
  levers: [
    { id: 'east', at: [8, 8], zh: '东闸（泄外窟）' },
    { id: 'west', at: [1, 8], zh: '西闸（通暗渠）' },
    { id: 'south', at: [7, 9], zh: '南闸（放归海峡）' },
  ],
  journalOrder: ['east', 'west', 'south'],
  journalDiagramClueId: 'clue-gibraltar-sluice-diagram',
  journalDiagramHint: '东闸 → 西闸 → 南闸',
  doors: [
    { at: [5, 2], sensors: [[4, 4]] },
    { at: [3, 1], plates: [[8, 1]] },
  ],
  mirrors: [{ at: [4, 3], slant: '/' }],
  sunbeams: [{ at: [1, 3], dir: 'e' }],
  escapeStages: [
    {
      id: 'esc3-1-flood-tide',
      kind: 'timing-bar',
      prompt: '大西洋的涨潮流顺海峡涌进岩窟——趁浪谷冲过低洼的暗渠口！',
      keys: ['Space'],
      greenWidth: 0.2,
      perfectWidth: 0.07,
      timeLimitSec: 1.8,
    },
    {
      id: 'esc3-2-ledges',
      kind: 'sequence',
      prompt: '潮水漫上石灰岩台阶——左右交替攀上湿滑的岩棱！',
      keys: ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowUp'],
      greenWidth: 0.3,
      perfectWidth: 0.1,
      timeLimitSec: 3,
    },
    {
      id: 'esc3-3-half-mouth',
      kind: 'timing-bar',
      prompt: '洞口只剩半人高，下一道涌浪就会把它淹没——看准退浪潜身而出！',
      keys: ['Space'],
      greenWidth: 0.14,
      perfectWidth: 0.05,
      timeLimitSec: 1.5,
    },
  ],
  rewards: {
    unlocksMateId: 'mate-rodrigo',
    trinket: {
      id: 'trinket-andalusi-astrolabe-mater',
      zh: '安达卢西亚青铜星盘底板',
      note: '星盘底板（mater）是星盘的主体圆盘，背面刻度环可读高度，正面容纳各纬度的替换盘。中世纪安达卢斯（伊比利亚伊斯兰地区）的托莱多、科尔多瓦等地以精良的星盘制作闻名。',
    },
    fame: 60,
    captainPerfectBonusFame: 30,
    discoveryId: 'strait-of-gibraltar',
  },
};

export const EXPEDITIONS: readonly ExpeditionLevel[] = [EXPEDITION_CARTHAGE_CISTERN, EXPEDITION_AZORES_LIGHTHOUSE, EXPEDITION_GIBRALTAR_VAULT];

export function getExpedition(id: string): ExpeditionLevel | undefined {
  return EXPEDITIONS.find((e) => e.id === id);
}
