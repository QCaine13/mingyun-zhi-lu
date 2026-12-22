// Semi-real-time tactical naval battle (M-B §2.2): fixed 0.05 s ticks, seeded wind swings,
// three ammo kinds, fleet formations and the three QTE hooks (roll / evade / grapple).
// Movement physics reuses src/sail: boatSpeed + angleDiff + wrap360 drive every hull.

import { cloneState } from './clone.ts';
import { boatSpeed, angleDiff, wrap360, pointOfSail } from '../sail/speed.ts';
import { shipKind, type SailSetting, type ShipKind } from '../sail/config.ts';
import { nextRandom, randRange, seedRng, type RngHolder } from './rng.ts';
import {
  createQtePrompt,
  qtePayload,
  stepQte,
  submitQteInput,
  type CombatDifficulty,
  type QteGrade,
  type QteKey,
  type QtePrompt,
} from './qte.ts';

export type BattleSide = 'player' | 'enemy';
export type AmmoType = 'round' | 'chain' | 'grape';
export type ShipRole = 'flagship' | 'escort' | 'merchant';
export type FormationOrder = 'line-ahead' | 'wolfpack' | 'convoy-screen';
export type BattleTimeScale = 0 | 0.25 | 1;
export type ShipStatus = 'active' | 'sunk' | 'surrendered' | 'captured' | 'fled';
export type NavalQteHook = 'broadside-roll' | 'evade-salvo' | 'grapple-hook';
export type Broadside = 'port' | 'starboard';

export interface BattleShip {
  id: string;
  side: BattleSide;
  name: string;
  kind: ShipKind;
  role: ShipRole;
  xNm: number;
  zNm: number;
  heading: number;
  targetHeading: number;
  sail: SailSetting;
  hull: number;
  maxHull: number;
  crew: number;
  maxCrew: number;
  minCrew: number;
  guns: number;
  ammo: AmmoType;
  ammoInventory: Record<AmmoType, number>;
  rigDamage: number;
  dismasted: boolean;
  reloadTimer: number;
  morale: number;
  status: ShipStatus;
  grappleCooldown: number;
}

export interface ShipSetup {
  id: string;
  name: string;
  kind: ShipKind;
  role?: ShipRole;
  xNm?: number;
  zNm?: number;
  heading?: number;
  sail?: SailSetting;
  hull?: number;
  maxHull?: number;
  crew?: number;
  maxCrew?: number;
  minCrew?: number;
  guns?: number;
  ammo?: AmmoType;
  ammoInventory?: Partial<Record<AmmoType, number>>;
  rigDamage?: number;
  morale?: number;
}

export interface NavalBattleState {
  difficulty: CombatDifficulty;
  seed: number;
  rng: number;
  elapsedSec: number;
  tickRemainder: number;
  timeScale: BattleTimeScale;
  windFromDeg: number;
  baseWindFromDeg: number;
  windForce: number;
  ships: BattleShip[];
  formation: FormationOrder;
  playerFlagshipId: string;
  enemyFlagshipId: string;
  assistBonus: number;
  fleetSlotsFree: number;
  phase: 'fighting' | 'duel-pending' | 'ended';
  activeQte: { hook: NavalQteHook; prompt: QtePrompt; sourceId: string; targetId: string; side: Broadside | null } | null;
  pendingDuel: { enemyShipId: string; momentumBonus: number } | null;
  prizeOrder: string[];
  stats: { perfects: number; goods: number; misses: number; rareIntel: boolean };
  events: BattleEvent[];
  outcome: NavalBattleOutcome | null;
}

export type NavalCommand =
  | { type: 'steer'; heading: number }
  | { type: 'sail'; sail: SailSetting }
  | { type: 'ammo'; ammo: AmmoType }
  | { type: 'fireBroadside'; side?: Broadside }
  | { type: 'grapple'; targetId?: string }
  | { type: 'formation'; order: FormationOrder }
  | { type: 'timeScale'; value: BattleTimeScale }
  | { type: 'qteInput'; key: QteKey }
  | { type: 'resolveDuel'; won: boolean };

export type BattleEvent =
  | { type: 'broadside'; attackerId: string; targetId: string; ammo: AmmoType; grade: QteGrade | null; hullDamage: number; crewLoss: number; rigDamage: number; moraleLoss: number; crit: boolean; dismasted: boolean; tFactor: number }
  | { type: 'salvo-telegraph'; attackerId: string; targetId: string }
  | { type: 'qte-opened'; hook: NavalQteHook; sourceId: string; targetId: string }
  | { type: 'qte-resolved'; hook: NavalQteHook; grade: QteGrade }
  | { type: 'ship-sunk'; shipId: string }
  | { type: 'ship-surrendered'; shipId: string }
  | { type: 'ship-captured'; shipId: string }
  | { type: 'ship-fled'; shipId: string }
  | { type: 'grapple-failed'; shipId: string; targetId: string }
  | { type: 'duel-pending'; enemyShipId: string; momentumBonus: number }
  | { type: 'duel-resolved'; won: boolean; enemyShipId: string }
  | { type: 'formation-changed'; order: FormationOrder }
  | { type: 'command-rejected'; command: NavalCommand | { type: 'resolveBroadside' }; reason: string }
  | { type: 'battle-ended'; result: 'victory' | 'defeat' };

export interface AmmoSpec {
  hullPerGun: number;
  crewPerGun: number;
  rigPerGun: number;
  rangeNm: number;
}

export const AMMO_TYPES: Record<AmmoType, AmmoSpec> = {
  round: { hullPerGun: 2.5, crewPerGun: 0.3, rigPerGun: 0.006, rangeNm: 0.6 },
  chain: { hullPerGun: 0.5, crewPerGun: 0.1, rigPerGun: 0.016, rangeNm: 0.5 },
  grape: { hullPerGun: 0.12, crewPerGun: 1.2, rigPerGun: 0.002, rangeNm: 0.25 },
} as const;

export const NAVAL_TUNING = {
  tickSec: 0.05,
  nmPerKnotSec: 0.01,
  reloadSec: 8,
  turnRateDegPerSec: 20,
  rigSpeedPenalty: 0.7,
  dismastedSpeedFactor: 0.15,
  dismastedTurnFactor: 0.3,
  arcHalfDeg: 35,
  crossTBonus: 0.5,
  rangeFloor: 0.5,
  scatterMin: 0.85,
  scatterSpan: 0.3,
  aiDamageMult: 1,
  aiIntervalSec: 1,
  captainEnemyDamageMult: 1.25,
  surrenderCrewFraction: 0.25,
  boardSurrenderCrewFraction: 0.5,
  surrenderMorale: 20,
  fleeMorale: 15,
  /** A fleeing ship this far from every active opponent has broken off: it leaves the battle as 'fled'. */
  disengageRangeNm: 1.0,
  moraleFromHullLoss: 50,
  moraleFromCrewLoss: 90,
  grappleRangeNm: 0.08,
  grappleMaxSpeedDiffKn: 2,
  grappleCooldownSec: 6,
  grappleCrewLossCaptain: 3,
  duelLostCrewFraction: 0.25,
  duelLostMorale: 20,
  duelWonMomentumBonus: 15,
  evadeTelegraphSec: 1.2,
  lineSpacingNm: 0.08,
  wolfpackRadiusNm: 0.3,
  enemyCloseRangeNm: 0.35,
  windSwingIntervalSec: 5,
  windSwingStepDeg: 3,
  windSwingClampDeg: 20,
  lootPerSunk: 60,
  lootPerCaptured: 140,
  famePerSunk: 10,
  famePerCaptured: 25,
  shipDefaults: {
    caravel: { hull: 100, crew: 30, minCrew: 8, guns: 12, ammo: { round: 30, chain: 12, grape: 12 } },
    carrack: { hull: 160, crew: 60, minCrew: 15, guns: 20, ammo: { round: 30, chain: 12, grape: 12 } },
  },
} as const;

export interface PrizeShip {
  id: string;
  name: string;
  kind: ShipKind;
  hull: number;
  maxHull: number;
  crew: number;
  guns: number;
  prizeCrewNeeded: number;
}

export interface NavalBattleOutcome {
  result: 'victory' | 'defeat';
  difficulty: CombatDifficulty;
  elapsedSec: number;
  survivingShips: { id: string; name: string; kind: ShipKind; hull: number; maxHull: number; crew: number; maxCrew: number; rigDamage: number; ammoInventory: Record<AmmoType, number> }[];
  lostShipIds: string[];
  sunkEnemyIds: string[];
  capturedEnemyShips: PrizeShip[];
  scuttledPrizes: PrizeShip[];
  lootGold: number;
  fameGain: number;
  captainModeBonuses: { active: boolean; perfectCount: number; lootMult: number; fameMult: number; bonusLootGold: number; bonusFame: number; intelDropBonus: number; rareIntelDrop: boolean };
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const T = NAVAL_TUNING;

// ---------- helpers ----------

/** Local re-implementation of the tiny crew factor (src/play is off-limits). */
export function crewFactor(ship: { crew: number; minCrew: number }): number {
  if (ship.crew <= 0) return 0;
  if (ship.minCrew <= 0) return 1;
  return clamp(ship.crew / ship.minCrew, 0.2, 1);
}

export function rigSpeedFactor(ship: { rigDamage: number; dismasted: boolean }): number {
  if (ship.dismasted) return T.dismastedSpeedFactor;
  return 1 - T.rigSpeedPenalty * clamp(ship.rigDamage, 0, 1);
}

export function shipSpeedKn(battle: { windFromDeg: number; windForce: number }, ship: BattleShip): number {
  return boatSpeed(ship.kind, ship.heading, battle.windFromDeg, battle.windForce, ship.sail, crewFactor(ship)).kn * rigSpeedFactor(ship);
}

export function turnRateDegPerSec(ship: BattleShip): number {
  const base = T.turnRateDegPerSec * (1 - 0.5 * clamp(ship.rigDamage, 0, 1)) * crewFactor(ship);
  return ship.dismasted ? base * T.dismastedTurnFactor : base;
}

export function bearingDeg(from: { xNm: number; zNm: number }, to: { xNm: number; zNm: number }): number {
  return wrap360((Math.atan2(to.xNm - from.xNm, -(to.zNm - from.zNm)) * 180) / Math.PI);
}

export function distanceNm(a: { xNm: number; zNm: number }, b: { xNm: number; zNm: number }): number {
  return Math.hypot(b.xNm - a.xNm, b.zNm - a.zNm);
}

export function relativeBearing(ship: BattleShip, target: { xNm: number; zNm: number }): number {
  return wrap360(bearingDeg(ship, target) - ship.heading);
}

/** Which broadside (if any) bears on the target. */
export function broadsideArc(ship: BattleShip, target: { xNm: number; zNm: number }): Broadside | null {
  const rel = relativeBearing(ship, target);
  if (Math.abs(angleDiff(90, rel)) <= T.arcHalfDeg) return 'starboard';
  if (Math.abs(angleDiff(270, rel)) <= T.arcHalfDeg) return 'port';
  return null;
}

/** Crossing-the-T bonus: 1.5 raking bow/stern, 1 in a parallel broadside duel. */
export function crossingTFactor(attacker: BattleShip, target: BattleShip): number {
  const back = bearingDeg(target, attacker);
  const rake = Math.abs(angleDiff(target.heading, back));
  const folded = rake > 90 ? 180 - rake : rake;
  return 1 + T.crossTBonus * Math.max(0, 1 - folded / 45);
}

/** Nearest non-irons heading within ±180° of `desired` (5° scan), exported for tests/UI. */
export function sailableHeading(kind: ShipKind, desired: number, windFromDeg: number): number {
  const rig = shipKind(kind).rig;
  const sails = (h: number) => pointOfSail(Math.abs(angleDiff(h, windFromDeg)))[rig] > 0;
  if (sails(desired)) return wrap360(desired);
  for (let d = 5; d <= 180; d += 5) {
    if (sails(desired + d)) return wrap360(desired + d);
    if (sails(desired - d)) return wrap360(desired - d);
  }
  return wrap360(desired);
}

function activeEnemiesOf(battle: NavalBattleState, side: BattleSide): BattleShip[] {
  const other: BattleSide = side === 'player' ? 'enemy' : 'player';
  return battle.ships.filter((s) => s.side === other && s.status === 'active');
}

function nearestOf(from: BattleShip, ships: BattleShip[]): BattleShip | null {
  let best: BattleShip | null = null;
  let bd = Infinity;
  for (const s of ships) {
    const d = distanceNm(from, s);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

// ---------- creation ----------

function toBattleShip(setup: ShipSetup, side: BattleSide, index: number, total: number): BattleShip {
  const def = T.shipDefaults[setup.kind];
  const x = setup.xNm ?? (index - (total - 1) / 2) * 0.5;
  const z = setup.zNm ?? (side === 'player' ? 1.2 : -1.2);
  const heading = wrap360(setup.heading ?? (side === 'player' ? 0 : 180));
  return {
    id: setup.id,
    side,
    name: setup.name,
    kind: setup.kind,
    role: setup.role ?? (index === 0 ? 'flagship' : 'escort'),
    xNm: x,
    zNm: z,
    heading,
    targetHeading: heading,
    sail: setup.sail ?? 'full',
    hull: setup.hull ?? def.hull,
    maxHull: setup.maxHull ?? setup.hull ?? def.hull,
    crew: setup.crew ?? def.crew,
    maxCrew: setup.maxCrew ?? setup.crew ?? def.crew,
    minCrew: setup.minCrew ?? def.minCrew,
    guns: setup.guns ?? def.guns,
    ammo: setup.ammo ?? 'round',
    ammoInventory: { round: def.ammo.round, chain: def.ammo.chain, grape: def.ammo.grape, ...setup.ammoInventory },
    rigDamage: setup.rigDamage ?? 0,
    dismasted: false,
    reloadTimer: 0,
    morale: setup.morale ?? 100,
    status: 'active',
    grappleCooldown: 0,
  };
}

export function createNavalBattle(opts: {
  seed: number;
  difficulty: CombatDifficulty;
  windFromDeg: number;
  windForce: number;
  player: ShipSetup[];
  enemy: ShipSetup[];
  formation?: FormationOrder;
  assistBonus?: number;
  fleetSlotsFree?: number;
}): NavalBattleState {
  if (opts.player.length < 1 || opts.player.length > 8 || opts.enemy.length < 1 || opts.enemy.length > 8) {
    throw new RangeError('each side fields 1..8 ships');
  }
  const player = opts.player.map((s, i) => toBattleShip(s, 'player', i, opts.player.length));
  const enemy = opts.enemy.map((s, i) => toBattleShip(s, 'enemy', i, opts.enemy.length));
  const flag = (ships: BattleShip[]) => ships.find((s) => s.role === 'flagship') ?? ships[0];
  return {
    difficulty: opts.difficulty,
    seed: opts.seed,
    rng: seedRng(opts.seed),
    elapsedSec: 0,
    tickRemainder: 0,
    timeScale: 1,
    windFromDeg: wrap360(opts.windFromDeg),
    baseWindFromDeg: wrap360(opts.windFromDeg),
    windForce: opts.windForce,
    ships: [...player, ...enemy],
    formation: opts.formation ?? 'line-ahead',
    playerFlagshipId: flag(player).id,
    enemyFlagshipId: flag(enemy).id,
    assistBonus: clamp(opts.assistBonus ?? 0, 0, 1),
    fleetSlotsFree: opts.fleetSlotsFree ?? 2,
    phase: 'fighting',
    activeQte: null,
    pendingDuel: null,
    prizeOrder: [],
    stats: { perfects: 0, goods: 0, misses: 0, rareIntel: false },
    events: [],
    outcome: null,
  };
}

// ---------- firing ----------

interface FireOpts {
  grade: QteGrade | null;
  defensive: boolean; // evade-salvo: scale incoming damage by mitigation/incomingMult
}

function fireSalvo(battle: NavalBattleState, attackerId: string, targetId: string, opts: FireOpts): NavalBattleState {
  const next = cloneState(battle);
  const holder: RngHolder = next;
  const attacker = next.ships.find((s) => s.id === attackerId);
  const target = next.ships.find((s) => s.id === targetId);
  if (!attacker || !target) return next;
  if (attacker.status !== 'active') return next;
  const spec = AMMO_TYPES[attacker.ammo];
  const dist = distanceNm(attacker, target);
  // A telegraphed salvo is already on its way: it always lands (falloff stays clamped).
  if (!opts.defensive && dist > spec.rangeNm) {
    next.events.push({ type: 'command-rejected', command: { type: 'resolveBroadside' }, reason: 'out-of-range' });
    return next;
  }
  if (attacker.ammoInventory[attacker.ammo] <= 0) {
    next.events.push({ type: 'command-rejected', command: { type: 'resolveBroadside' }, reason: 'no-ammo' });
    return next;
  }
  const ammo = attacker.ammo;
  attacker.ammoInventory[ammo] -= 1;
  attacker.reloadTimer = T.reloadSec / Math.max(0.2, crewFactor(attacker));

  const payload = opts.grade ? qtePayload(next.difficulty, opts.grade) : null;
  const damageMult = opts.defensive && payload
    ? T.aiDamageMult * (1 - payload.mitigation) * payload.incomingMult
    : payload ? payload.damageMult : T.aiDamageMult;
  const critChance = opts.defensive ? 0 : payload ? payload.critChance : 0;
  const critMult = payload ? payload.critMult : 1;
  const dismastChance = opts.defensive ? 0 : payload ? payload.dismastChance : 0;

  const crit = nextRandom(holder) < critChance;
  const scatter = T.scatterMin + T.scatterSpan * nextRandom(holder);
  const tFactor = crossingTFactor(attacker, target);
  const falloff = 1 - (1 - T.rangeFloor) * Math.min(1, dist / spec.rangeNm);
  let mult = attacker.guns * crewFactor(attacker) * falloff * tFactor * damageMult * (crit ? critMult : 1) * scatter;
  if (next.difficulty === 'captain' && attacker.side === 'enemy' && target.side === 'player') mult *= T.captainEnemyDamageMult;

  const targetActive = target.status === 'active';
  const hullDamage = targetActive ? mult * spec.hullPerGun : 0;
  const crewLoss = targetActive ? mult * spec.crewPerGun : 0;
  const rigDamage = targetActive ? mult * spec.rigPerGun : 0;
  target.hull -= hullDamage;
  target.crew = Math.max(0, target.crew - crewLoss);
  target.rigDamage = clamp(target.rigDamage + rigDamage, 0, 1);
  let dismasted = false;
  if (targetActive && ammo === 'chain' && nextRandom(holder) < dismastChance) {
    target.dismasted = true;
    target.rigDamage = 1;
    dismasted = true;
  }
  const moraleLoss = T.moraleFromHullLoss * (hullDamage / Math.max(1, target.maxHull)) + T.moraleFromCrewLoss * (crewLoss / Math.max(1, target.maxCrew));
  target.morale = clamp(target.morale - moraleLoss, 0, 100);

  next.events.push({ type: 'broadside', attackerId, targetId, ammo, grade: opts.grade, hullDamage, crewLoss, rigDamage, moraleLoss, crit, dismasted, tFactor });
  applyShipStatus(next, target);
  return next;
}

/** Exported broadside resolution: grade null = neutral AI fire. */
export function resolveBroadside(battle: NavalBattleState, attackerId: string, targetId: string, grade: QteGrade | null): NavalBattleState {
  return fireSalvo(battle, attackerId, targetId, { grade, defensive: false });
}

function applyShipStatus(battle: NavalBattleState, ship: BattleShip): void {
  if (ship.status !== 'active') return;
  if (ship.hull <= 0) {
    ship.status = 'sunk';
    ship.hull = 0;
    battle.events.push({ type: 'ship-sunk', shipId: ship.id });
    if (ship.side === 'enemy') battle.prizeOrder.push(ship.id);
    return;
  }
  if (ship.crew < ship.minCrew * T.surrenderCrewFraction || ship.morale <= 0) {
    ship.status = 'surrendered';
    battle.events.push({ type: 'ship-surrendered', shipId: ship.id });
    if (ship.side === 'enemy') battle.prizeOrder.push(ship.id);
  }
}

// ---------- outcome ----------

function buildOutcome(battle: NavalBattleState, result: 'victory' | 'defeat'): NavalBattleOutcome {
  // Escorts that broke off ('fled') survive the battle with whatever damage they took.
  const surviving = battle.ships.filter((s) => s.side === 'player' && (s.status === 'active' || s.status === 'fled'));
  const lost = battle.ships.filter((s) => s.side === 'player' && (s.status === 'sunk' || s.status === 'surrendered')).map((s) => s.id);
  const sunkEnemies = battle.ships.filter((s) => s.side === 'enemy' && s.status === 'sunk').map((s) => s.id);
  const empty: NavalBattleOutcome['captainModeBonuses'] = { active: false, perfectCount: 0, lootMult: 1, fameMult: 1, bonusLootGold: 0, bonusFame: 0, intelDropBonus: 0, rareIntelDrop: false };
  if (result === 'defeat') {
    return { result, difficulty: battle.difficulty, elapsedSec: battle.elapsedSec, survivingShips: surviving.map(surv), lostShipIds: lost, sunkEnemyIds: sunkEnemies, capturedEnemyShips: [], scuttledPrizes: [], lootGold: 0, fameGain: 0, captainModeBonuses: empty };
  }
  // Prizes in the order they struck / were boarded.
  let slots = battle.fleetSlotsFree;
  let spare = surviving.reduce((a, s) => a + (s.crew - s.minCrew), 0);
  const captured: PrizeShip[] = [];
  const scuttled: PrizeShip[] = [];
  for (const id of battle.prizeOrder) {
    const s = battle.ships.find((x) => x.id === id);
    if (!s || (s.status !== 'captured' && s.status !== 'surrendered')) continue;
    const prize: PrizeShip = { id: s.id, name: s.name, kind: s.kind, hull: s.hull, maxHull: s.maxHull, crew: s.crew, guns: s.guns, prizeCrewNeeded: s.minCrew };
    if (slots > 0 && spare >= prize.prizeCrewNeeded) {
      captured.push(prize);
      slots -= 1;
      spare -= prize.prizeCrewNeeded;
    } else scuttled.push(prize);
  }
  const baseLoot = sunkEnemies.length * T.lootPerSunk + (captured.length + scuttled.length) * T.lootPerCaptured;
  const baseFame = sunkEnemies.length * T.famePerSunk + (captured.length + scuttled.length) * T.famePerCaptured;
  const bonuses = { ...empty };
  if (battle.difficulty === 'captain') {
    const m = Math.min(1, battle.stats.perfects / 3);
    const perfect = qtePayload('captain', 'perfect');
    bonuses.active = true;
    bonuses.perfectCount = battle.stats.perfects;
    bonuses.lootMult = 1 + (perfect.lootMult - 1) * m;
    bonuses.fameMult = 1 + (perfect.fameMult - 1) * m;
    bonuses.intelDropBonus = perfect.intelDropBonus * m;
    bonuses.bonusLootGold = Math.floor(baseLoot * bonuses.lootMult) - baseLoot;
    bonuses.bonusFame = Math.floor(baseFame * bonuses.fameMult) - baseFame;
    bonuses.rareIntelDrop = nextRandom(battle) < bonuses.intelDropBonus;
    battle.stats.rareIntel = bonuses.rareIntelDrop;
  }
  return {
    result,
    difficulty: battle.difficulty,
    elapsedSec: battle.elapsedSec,
    survivingShips: surviving.map(surv),
    lostShipIds: lost,
    sunkEnemyIds: sunkEnemies,
    capturedEnemyShips: captured,
    scuttledPrizes: scuttled,
    lootGold: Math.floor(baseLoot * bonuses.lootMult),
    fameGain: Math.floor(baseFame * bonuses.fameMult),
    captainModeBonuses: bonuses,
  };

  function surv(s: BattleShip) {
    return { id: s.id, name: s.name, kind: s.kind, hull: s.hull, maxHull: s.maxHull, crew: Math.floor(s.crew), maxCrew: s.maxCrew, rigDamage: s.rigDamage, ammoInventory: { ...s.ammoInventory } };
  }
}

function checkBattleEnd(battle: NavalBattleState): void {
  if (battle.phase !== 'fighting') return;
  const pFlag = battle.ships.find((s) => s.id === battle.playerFlagshipId);
  if (!pFlag || pFlag.status === 'sunk' || pFlag.status === 'surrendered') {
    battle.phase = 'ended';
    battle.outcome = buildOutcome(battle, 'defeat');
    battle.events.push({ type: 'battle-ended', result: 'defeat' });
    return;
  }
  const eFlag = battle.ships.find((s) => s.id === battle.enemyFlagshipId);
  const activeEnemies = activeEnemiesOf(battle, 'player');
  const flagGone = !eFlag || eFlag.status === 'sunk' || eFlag.status === 'surrendered' || eFlag.status === 'captured' || eFlag.status === 'fled';
  if (flagGone || activeEnemies.length === 0) {
    for (const s of activeEnemies) {
      s.status = 'fled';
      battle.events.push({ type: 'ship-fled', shipId: s.id });
    }
    battle.phase = 'ended';
    battle.outcome = buildOutcome(battle, 'victory');
    battle.events.push({ type: 'battle-ended', result: 'victory' });
  }
}

// ---------- fleet AI ----------

function steerToward(ship: BattleShip, x: number, z: number, windFromDeg: number): void {
  ship.targetHeading = sailableHeading(ship.kind, bearingDeg(ship, { xNm: x, zNm: z }), windFromDeg);
}

function aiDecide(battle: NavalBattleState): void {
  const flag = battle.ships.find((s) => s.id === battle.playerFlagshipId);
  const enemies = activeEnemiesOf(battle, 'player');
  const friendlies = battle.ships.filter((s) => s.side === 'player' && s.status === 'active');
  const holder: RngHolder = battle;

  for (const ship of battle.ships) {
    if (ship.status !== 'active') continue;
    if (ship.side === 'player' && ship.id === battle.playerFlagshipId) continue;
    if (ship.morale < T.fleeMorale) {
      // Run dead downwind.
      ship.targetHeading = sailableHeading(ship.kind, wrap360(battle.windFromDeg + 180), battle.windFromDeg);
      ship.sail = 'full';
      continue;
    }
    if (ship.side === 'enemy') {
      const target = nearestOf(ship, friendlies);
      if (!target) continue;
      if (ship.id === battle.enemyFlagshipId) {
        const d = distanceNm(ship, target);
        if (d > T.enemyCloseRangeNm) steerToward(ship, target.xNm, target.zNm, battle.windFromDeg);
        else {
          // Turn broadside-on to the target.
          const b = bearingDeg(ship, target);
          ship.targetHeading = sailableHeading(ship.kind, wrap360(b + 90), battle.windFromDeg);
        }
      } else steerToward(ship, target.xNm, target.zNm, battle.windFromDeg);
      continue;
    }
    // Player escorts follow the formation.
    if (!flag) continue;
    const escorts = friendlies.filter((s) => s.id !== flag.id);
    const i = escorts.indexOf(ship);
    if (battle.formation === 'line-ahead') {
      const rad = (flag.heading * Math.PI) / 180;
      const sx = flag.xNm - (i + 1) * T.lineSpacingNm * Math.sin(rad);
      const sz = flag.zNm + (i + 1) * T.lineSpacingNm * Math.cos(rad);
      const d = Math.hypot(sx - ship.xNm, sz - ship.zNm);
      if (d > 0.05) {
        steerToward(ship, sx, sz, battle.windFromDeg);
        ship.sail = d > 0.15 ? 'full' : 'half';
      } else {
        ship.targetHeading = sailableHeading(ship.kind, flag.heading, battle.windFromDeg);
        ship.sail = 'half';
      }
    } else if (battle.formation === 'wolfpack') {
      const target = flag ? nearestOf(flag, enemies) : null;
      if (!target) { ship.targetHeading = flag.heading; continue; }
      const flank = bearingDeg(flag, target) + (i % 2 === 0 ? 90 : -90);
      const rad = (flank * Math.PI) / 180;
      const sx = target.xNm + T.wolfpackRadiusNm * Math.sin(rad);
      const sz = target.zNm - T.wolfpackRadiusNm * Math.cos(rad);
      if (distanceNm(ship, target) > T.wolfpackRadiusNm * 1.5) {
        steerToward(ship, sx, sz, battle.windFromDeg);
        ship.sail = 'full';
      } else {
        // Broadside-on to the target.
        ship.targetHeading = sailableHeading(ship.kind, wrap360(bearingDeg(ship, target) + (i % 2 === 0 ? -90 : 90)), battle.windFromDeg);
        ship.sail = 'half';
      }
    } else {
      // convoy-screen
      const protect = friendlies.filter((s) => s.role === 'merchant' || s.hull < s.maxHull * 0.5);
      const enemyC = centroid(enemies);
      if (protect.includes(ship)) {
        if (enemyC) {
          const away = bearingDeg(enemyC, ship);
          ship.targetHeading = sailableHeading(ship.kind, away, battle.windFromDeg);
          ship.sail = 'full';
        }
      } else {
        const anchor = protect.length ? centroid(protect) : flag;
        const threat = anchor ? nearestOf(anchor as BattleShip, enemies) : null;
        if (anchor && threat) {
          const sx = ((anchor as { xNm: number }).xNm + threat.xNm) / 2;
          const sz = ((anchor as { zNm: number }).zNm + threat.zNm) / 2;
          steerToward(ship, sx, sz, battle.windFromDeg);
          ship.sail = 'full';
        }
      }
    }
  }
  // Seeded no-op draw keeps AI ticks deterministic even with no decisions.
  nextRandom(holder);
}

function centroid(ships: BattleShip[]): { xNm: number; zNm: number } | null {
  if (!ships.length) return null;
  return { xNm: ships.reduce((a, s) => a + s.xNm, 0) / ships.length, zNm: ships.reduce((a, s) => a + s.zNm, 0) / ships.length };
}

/** Ammo rule for AI ships: grape vs weak crew, chain vs fast rigs, else round; falls back on stock. */
function aiChooseAmmo(ship: BattleShip, target: BattleShip, dist: number, targetSpeedKn: number, ownSpeedKn: number): AmmoType | null {
  const inv = ship.ammoInventory;
  const inRange = (a: AmmoType) => dist <= AMMO_TYPES[a].rangeNm;
  const weakCrew = target.crew <= target.minCrew * 2;
  if (inv.grape > 0 && inRange('grape') && weakCrew) return 'grape';
  if (inv.chain > 0 && inRange('chain') && targetSpeedKn > ownSpeedKn && target.rigDamage < 0.5) return 'chain';
  if (inv.round > 0 && inRange('round')) return 'round';
  for (const a of ['chain', 'grape'] as AmmoType[]) if (inv[a] > 0 && inRange(a)) return a;
  return null;
}

function aiFire(battle: NavalBattleState): NavalBattleState {
  let state = battle;
  // Iterate ids, re-finding each ship in the current state: fireSalvo returns fresh clones.
  for (const id of battle.ships.map((s) => s.id)) {
    const ship = state.ships.find((s) => s.id === id);
    if (!ship || ship.status !== 'active' || ship.reloadTimer > 0) continue;
    if (id === state.playerFlagshipId) continue;
    const targets = state.ships.filter((s) => s.side !== ship.side && s.status === 'active');
    const arcTargets = targets
      .map((t) => ({ t, arc: broadsideArc(ship, t) }))
      .filter((x) => x.arc !== null)
      .sort((a, b) => distanceNm(ship, a.t) - distanceNm(ship, b.t));
    if (!arcTargets.length) continue;
    const target = arcTargets[0].t;
    if (ship.id === state.enemyFlagshipId && target.id === state.playerFlagshipId) {
      // The enemy flagship only ever fires at the player flagship through a telegraphed
      // evade-salvo: pick ammo first, then hold fire while any prompt is up.
      const eDist = distanceNm(ship, target);
      const ammo = aiChooseAmmo(ship, target, eDist, shipSpeedKn(state, target), shipSpeedKn(state, ship));
      if (!ammo) continue; // nothing in range / in stock this tick
      ship.ammo = ammo;
      if (state.activeQte) continue; // a prompt is live: hold the salvo
      const prompt = createQtePrompt({
        kind: 'counter',
        difficulty: state.difficulty,
        seed: nextRandom(state) * 0xffffffff,
        purpose: 'evade-salvo',
        assistBonus: state.assistBonus,
        acceptKeys: ['left', 'right'],
        impactSec: T.evadeTelegraphSec,
      });
      state.activeQte = { hook: 'evade-salvo', prompt, sourceId: ship.id, targetId: target.id, side: arcTargets[0].arc };
      state.events.push({ type: 'salvo-telegraph', attackerId: ship.id, targetId: target.id });
      state.events.push({ type: 'qte-opened', hook: 'evade-salvo', sourceId: ship.id, targetId: target.id });
      continue;
    }
    const ownSpeed = shipSpeedKn(state, ship);
    const targetSpeed = shipSpeedKn(state, target);
    const dist = distanceNm(ship, target);
    const ammo = aiChooseAmmo(ship, target, dist, targetSpeed, ownSpeed);
    if (!ammo) continue;
    ship.ammo = ammo;
    state = fireSalvo(state, ship.id, target.id, { grade: null, defensive: false });
  }
  return state;
}

// ---------- QTE resolution ----------

function resolveQte(battle: NavalBattleState): void {
  const aq = battle.activeQte;
  if (!aq || aq.prompt.status === 'pending') return;
  const grade = aq.prompt.status as QteGrade;
  battle.stats[grade === 'perfect' ? 'perfects' : grade === 'good' ? 'goods' : 'misses'] += 1;
  battle.events.push({ type: 'qte-resolved', hook: aq.hook, grade });
  const hook = aq.hook;
  battle.activeQte = null;

  if (hook === 'broadside-roll') {
    const fired = fireSalvo(battle, aq.sourceId, aq.targetId, { grade, defensive: false });
    // fireSalvo returns a fresh clone; merge by taking its fields.
    Object.assign(battle, fired);
  } else if (hook === 'evade-salvo') {
    const fired = fireSalvo(battle, aq.sourceId, aq.targetId, { grade, defensive: true });
    Object.assign(battle, fired);
  } else {
    // grapple-hook
    const flag = battle.ships.find((s) => s.id === aq.sourceId);
    const target = battle.ships.find((s) => s.id === aq.targetId);
    if (!flag || !target) return;
    flag.grappleCooldown = T.grappleCooldownSec;
    if (grade === 'miss') {
      if (battle.difficulty === 'captain') flag.crew = Math.max(0, flag.crew - T.grappleCrewLossCaptain);
      battle.events.push({ type: 'grapple-failed', shipId: flag.id, targetId: target.id });
    } else if (target.status === 'active' && (target.crew <= target.minCrew * T.boardSurrenderCrewFraction || target.morale <= T.surrenderMorale)) {
      target.status = 'captured';
      battle.prizeOrder.push(target.id);
      battle.events.push({ type: 'ship-captured', shipId: target.id });
    } else if (target.status === 'active') {
      battle.phase = 'duel-pending';
      battle.pendingDuel = { enemyShipId: target.id, momentumBonus: grade === 'perfect' ? T.duelWonMomentumBonus : 0 };
      battle.events.push({ type: 'duel-pending', enemyShipId: target.id, momentumBonus: battle.pendingDuel.momentumBonus });
    }
  }
}

export function effectiveTimeScale(battle: NavalBattleState): number {
  if (battle.timeScale === 0) return 0;
  return battle.activeQte ? 1 : battle.timeScale;
}

// ---------- commands ----------

function reject(battle: NavalBattleState, command: NavalCommand, reason: string): void {
  battle.events.push({ type: 'command-rejected', command, reason });
}

function applyCommand(battle: NavalBattleState, cmd: NavalCommand): void {
  const flag = battle.ships.find((s) => s.id === battle.playerFlagshipId);
  if (cmd.type === 'timeScale') {
    battle.timeScale = cmd.value;
    return;
  }
  if (battle.phase === 'ended') return;
  if (battle.phase === 'duel-pending') {
    if (cmd.type === 'resolveDuel') {
      const pending = battle.pendingDuel;
      battle.phase = 'fighting';
      battle.pendingDuel = null;
      battle.events.push({ type: 'duel-resolved', won: cmd.won, enemyShipId: pending ? pending.enemyShipId : '' });
      const target = pending ? battle.ships.find((s) => s.id === pending.enemyShipId) : null;
      if (cmd.won && target && target.status === 'active') {
        target.status = 'captured';
        battle.prizeOrder.push(target.id);
        battle.events.push({ type: 'ship-captured', shipId: target.id });
      } else if (!cmd.won && flag) {
        flag.crew = Math.max(0, flag.crew - Math.ceil(flag.crew * T.duelLostCrewFraction));
        flag.morale = Math.max(0, flag.morale - T.duelLostMorale);
        flag.grappleCooldown = T.grappleCooldownSec;
      }
    } else reject(battle, cmd, 'duel-pending');
    return;
  }
  if (!flag || flag.status !== 'active') return;
  switch (cmd.type) {
    case 'steer':
      flag.targetHeading = wrap360(cmd.heading);
      break;
    case 'sail':
      flag.sail = cmd.sail;
      break;
    case 'ammo':
      flag.ammo = cmd.ammo;
      break;
    case 'formation':
      battle.formation = cmd.order;
      battle.events.push({ type: 'formation-changed', order: cmd.order });
      break;
    case 'qteInput': {
      if (battle.timeScale === 0) { reject(battle, cmd, 'paused'); break; }
      const aq = battle.activeQte;
      if (!aq) { reject(battle, cmd, 'no-qte'); break; }
      const res = submitQteInput(aq.prompt, cmd.key);
      aq.prompt = res.qte;
      if (res.status !== 'pending') resolveQte(battle);
      break;
    }
    case 'resolveDuel':
      reject(battle, cmd, 'no-duel');
      break;
    case 'fireBroadside': {
      if (battle.activeQte) { reject(battle, cmd, 'qte-active'); break; }
      if (flag.reloadTimer > 0) { reject(battle, cmd, 'reloading'); break; }
      const spec = AMMO_TYPES[flag.ammo];
      if (flag.ammoInventory[flag.ammo] <= 0) { reject(battle, cmd, 'no-ammo'); break; }
      const candidates = activeEnemiesOf(battle, 'player')
        .map((t) => ({ t, arc: broadsideArc(flag, t) }))
        .filter((x) => x.arc !== null && (!cmd.side || x.arc === cmd.side) && distanceNm(flag, x.t) <= spec.rangeNm)
        .sort((a, b) => distanceNm(flag, a.t) - distanceNm(flag, b.t));
      if (!candidates.length) { reject(battle, cmd, 'no-target'); break; }
      const target = candidates[0];
      const prompt = createQtePrompt({
        kind: 'timing-bar',
        difficulty: battle.difficulty,
        seed: nextRandom(battle) * 0xffffffff,
        purpose: 'broadside-roll',
        assistBonus: battle.assistBonus,
        bounce: true,
      });
      battle.activeQte = { hook: 'broadside-roll', prompt, sourceId: flag.id, targetId: target.t.id, side: target.arc };
      battle.events.push({ type: 'qte-opened', hook: 'broadside-roll', sourceId: flag.id, targetId: target.t.id });
      break;
    }
    case 'grapple': {
      if (battle.activeQte) { reject(battle, cmd, 'qte-active'); break; }
      if (flag.grappleCooldown > 0) { reject(battle, cmd, 'grapple-cooldown'); break; }
      const enemies = activeEnemiesOf(battle, 'player');
      const target = cmd.targetId ? enemies.find((s) => s.id === cmd.targetId) ?? null : nearestOf(flag, enemies);
      if (!target) { reject(battle, cmd, 'no-target'); break; }
      if (distanceNm(flag, target) > T.grappleRangeNm) { reject(battle, cmd, 'out-of-range'); break; }
      if (Math.abs(shipSpeedKn(battle, flag) - shipSpeedKn(battle, target)) > T.grappleMaxSpeedDiffKn) { reject(battle, cmd, 'speed-diff'); break; }
      const prompt = createQtePrompt({
        kind: 'sequence',
        difficulty: battle.difficulty,
        seed: nextRandom(battle) * 0xffffffff,
        purpose: 'grapple-hook',
        assistBonus: battle.assistBonus,
        stepCount: 3,
      });
      battle.activeQte = { hook: 'grapple-hook', prompt, sourceId: flag.id, targetId: target.id, side: null };
      battle.events.push({ type: 'qte-opened', hook: 'grapple-hook', sourceId: flag.id, targetId: target.id });
      break;
    }
  }
}

// ---------- stepping ----------

function tickBattle(battle: NavalBattleState): void {
  battle.elapsedSec += T.tickSec;
  // Seeded wind swing every interval, clamped around the base direction.
  if (Math.floor(battle.elapsedSec / T.windSwingIntervalSec) > Math.floor((battle.elapsedSec - T.tickSec) / T.windSwingIntervalSec)) {
    battle.windFromDeg = wrap360(battle.windFromDeg + randRange(battle, -T.windSwingStepDeg, T.windSwingStepDeg));
    const clamped = battle.baseWindFromDeg + clamp(angleDiff(battle.baseWindFromDeg, battle.windFromDeg), -T.windSwingClampDeg, T.windSwingClampDeg);
    battle.windFromDeg = wrap360(clamped);
  }
  if (Math.floor(battle.elapsedSec / T.aiIntervalSec) > Math.floor((battle.elapsedSec - T.tickSec) / T.aiIntervalSec)) aiDecide(battle);

  for (const ship of battle.ships) {
    ship.reloadTimer = Math.max(0, ship.reloadTimer - T.tickSec);
    ship.grappleCooldown = Math.max(0, ship.grappleCooldown - T.tickSec);
    if (ship.status !== 'active') continue;
    const diff = angleDiff(ship.heading, ship.targetHeading);
    const turn = clamp(diff, -turnRateDegPerSec(ship) * T.tickSec, turnRateDegPerSec(ship) * T.tickSec);
    ship.heading = wrap360(ship.heading + turn);
    const dist = shipSpeedKn(battle, ship) * T.nmPerKnotSec * T.tickSec;
    const rad = (ship.heading * Math.PI) / 180;
    ship.xNm += Math.sin(rad) * dist;
    ship.zNm -= Math.cos(rad) * dist;
  }

  // A routed ship that has opened the range on every active opponent breaks off for good,
  // so a chase the pursuer cannot win does not stall the battle.
  for (const ship of battle.ships) {
    if (ship.status !== 'active' || ship.id === battle.playerFlagshipId || ship.morale >= T.fleeMorale) continue;
    const pursued = battle.ships.some((o) => o.side !== ship.side && o.status === 'active' && distanceNm(ship, o) <= T.disengageRangeNm);
    if (!pursued) {
      ship.status = 'fled';
      battle.events.push({ type: 'ship-fled', shipId: ship.id });
    }
  }

  const next = aiFire(battle);
  Object.assign(battle, next);
  if (battle.activeQte) {
    battle.activeQte.prompt = stepQte(battle.activeQte.prompt, T.tickSec, 1);
    resolveQte(battle);
  }
  checkBattleEnd(battle);
}

export function stepNavalBattle(battle: NavalBattleState, dt: number, commands: readonly NavalCommand[] = []): NavalBattleState {
  const next = cloneState(battle);
  next.events = [];
  for (const cmd of commands) applyCommand(next, cmd);
  // A command may have ended the battle (won duel, capturing broadside): end it in this step.
  if (next.phase === 'fighting') checkBattleEnd(next);
  const eff = effectiveTimeScale(next);
  if (eff <= 0 || next.phase !== 'fighting') return next;
  next.tickRemainder += dt * eff;
  while (next.tickRemainder + 1e-12 >= T.tickSec && next.phase === 'fighting') {
    next.tickRemainder = Math.max(0, next.tickRemainder - T.tickSec);
    tickBattle(next);
  }
  return next;
}

// ---------- view / duel handoff ----------

export function navalBattleView(battle: NavalBattleState) {
  const ships = battle.ships.map((s) => {
    const foes = activeEnemiesOf(battle, s.side);
    let bestTarget: { id: string; arc: Broadside | null; rangeNm: number; tFactor: number } | null = null;
    let bd = Infinity;
    for (const t of foes) {
      const d = distanceNm(s, t);
      if (d < bd) {
        bd = d;
        bestTarget = { id: t.id, arc: s.status === 'active' ? broadsideArc(s, t) : null, rangeNm: d, tFactor: crossingTFactor(s, t) };
      }
    }
    return {
      id: s.id,
      side: s.side,
      name: s.name,
      kind: s.kind,
      role: s.role,
      status: s.status,
      xNm: s.xNm,
      zNm: s.zNm,
      heading: s.heading,
      sail: s.sail,
      speedKn: s.status === 'active' ? shipSpeedKn(battle, s) : 0,
      pointOfSail: pointOfSail(Math.abs(angleDiff(s.heading, battle.windFromDeg))).id,
      hullFraction: s.maxHull > 0 ? s.hull / s.maxHull : 0,
      crewFraction: s.maxCrew > 0 ? s.crew / s.maxCrew : 0,
      moraleFraction: s.morale / 100,
      reloadFraction: T.reloadSec > 0 ? clamp(1 - s.reloadTimer / (T.reloadSec / Math.max(0.2, crewFactor(s))), 0, 1) : 1,
      ammo: s.ammo,
      bestTarget,
    };
  });
  const flag = battle.ships.find((s) => s.id === battle.playerFlagshipId);
  let fireSolution: { targetId: string; side: Broadside; rangeNm: number } | null = null;
  if (flag && flag.status === 'active') {
    const spec = AMMO_TYPES[flag.ammo];
    const c = activeEnemiesOf(battle, 'player')
      .map((t) => ({ t, arc: broadsideArc(flag, t) }))
      .filter((x) => x.arc !== null && distanceNm(flag, x.t) <= spec.rangeNm)
      .sort((a, b) => distanceNm(flag, a.t) - distanceNm(flag, b.t))[0];
    if (c) fireSolution = { targetId: c.t.id, side: c.arc as Broadside, rangeNm: distanceNm(flag, c.t) };
  }
  return {
    elapsedSec: battle.elapsedSec,
    windFromDeg: battle.windFromDeg,
    windForce: battle.windForce,
    formation: battle.formation,
    phase: battle.phase,
    timeScale: battle.timeScale,
    effectiveTimeScale: effectiveTimeScale(battle),
    ships,
    fireSolution,
    activeQte: battle.activeQte ? { hook: battle.activeQte.hook, prompt: battle.activeQte.prompt, targetId: battle.activeQte.targetId } : null,
    pendingDuel: battle.pendingDuel,
    outcome: battle.outcome,
  };
}

/** Inputs the caller needs to open the captain duel for the pending grapple. */
export function duelSetupFromBattle(battle: NavalBattleState): { playerCrew: number; enemyCrew: number; momentumBonus: number } {
  const flag = battle.ships.find((s) => s.id === battle.playerFlagshipId);
  const target = battle.pendingDuel ? battle.ships.find((s) => s.id === battle.pendingDuel?.enemyShipId) : null;
  return {
    playerCrew: flag ? flag.crew : 0,
    enemyCrew: target ? target.crew : 0,
    momentumBonus: battle.pendingDuel ? battle.pendingDuel.momentumBonus : 0,
  };
}
