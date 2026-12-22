// M-B3 encounter adapter: scale an AiFleetState into a fair enemy force for the player's
// current fleet strength, create the battle via the B2 bridge, and settle the outcome
// back onto the sea-lane simulation. Pure, deterministic, plain data.
import type { CombatDifficulty } from './qte.ts';
import { seedRng, nextRandom } from './rng.ts';
import {
  disruptAiFleet,
  inspectAiFleet,
  type AiFleetDisruptionEffect,
  type AiFleetRole,
  type AiFleetSimulation,
  type AiFleetState,
} from '../sail/aiFleets.ts';
import type { SeaEncounterOffer } from '../sail/encounters.ts';
import type { Clock } from '../sail/calendar.ts';
import { createInitialPlayState, type PlayState } from '../play/playerState.ts';
import type { FleetShipState } from '../play/fleet.ts';
import { cloneState } from './clone.ts';
import { balanceNavalBotCommands, buildNavalBattleFromPlayState } from './bridge.ts';
import type { Duelist } from './captainDuel.ts';
import {
  stepNavalBattle,
  type FormationOrder,
  type NavalBattleOutcome,
  type NavalBattleState,
  type ShipRole,
  type ShipSetup,
} from './navalBattle.ts';

export const ADAPTER_TUNING = {
  gunWeight: 4,
  hullWeight: 0.2,
  crewWeight: 0.5,
  /** Pressure multiplier per difficulty. */
  pressure: { voyager: 0.8, captain: 1.0 },
  /**
   * Per-tier taper on top of `pressure`. On captain every enemy gun already hits 1.25x harder, while
   * the flagship's QTE bonus covers a shrinking share of the player's guns as the fleet grows, so the
   * multi-ship tiers field a slightly lighter force to stay winnable with skilled play.
   */
  tierPressure: { voyager: [1, 1, 1, 1], captain: [1, 0.9, 0.9, 1] },
  roleFactor: { 'corsair-raider': 1.0, 'navy-escort': 1.1, 'merchant-convoy': 0.75, 'coastal-coaster': 0.65 } as Record<AiFleetRole, number>,
  powerReference: 60,
  powerClamp: { lo: 0.85, hi: 1.15 },
  armadaShipRatio: 0.85,
  gunCap: { caravel: 14, carrack: 24 } as Record<ShipKind, number>,
  skirmishGunClamp: { lo: 4, hi: 6 },
  gunWeightLead: 1.3,
  gunWeightWarship: 1.0,
  gunWeightMerchant: 0.6,
  kindHull: { caravel: 1.0, carrack: 1.25 } as Record<ShipKind, number>,
  kindCrew: { caravel: 1.0, carrack: 1.4 } as Record<ShipKind, number>,
  merchantHullMult: 1.2,
  /**
   * Enemy minCrew follows the player's own minCrew / crew ratio (clamped), so casualties cost both
   * sides gunnery and sailing efficiency alike. A fixed low ratio made enemy crews far tougher.
   */
  minCrewFraction: { lo: 0.4, hi: 0.8 },
  /** Shot lockers per tier (broadsides): small raiders carry little chain and grape. */
  ammoByTier: [
    { round: 24, chain: 3, grape: 2 },
    { round: 26, chain: 6, grape: 5 },
    { round: 30, chain: 9, grape: 9 },
    { round: 30, chain: 12, grape: 12 },
  ],
  captainBase: { 'corsair-raider': 50, 'navy-escort': 55, 'merchant-convoy': 30, 'coastal-coaster': 25 } as Record<AiFleetRole, number>,
  captainPerTierSword: 6,
  captainDifficultySwordBonus: 8,
  captainAgilityBase: 45,
  captainPerTierAgility: 3,
  captainWeaponBase: 35,
  captainPerTierWeapon: 8,
  captainDifficultyWeaponBonus: 6,
  captainJitter: 4,
  warshipArmorByTier: ['light', 'medium', 'medium', 'heavy'] as const,
  /** hasPistol when the fleet is a warship force and tier reaches this index. */
  pistolTier: { voyager: 3, captain: 1 },
  /** Sim-second cap per tier-matrix run (a run reaching it is reported 'timeout'). */
  tierMatrixCapSec: 300,
} as const;

type ShipKind = ShipSetup['kind'];

export type ScalingTier = 'skirmish' | 'raider' | 'squadron' | 'armada';
export const SCALING_TIERS: readonly ScalingTier[] = ['skirmish', 'raider', 'squadron', 'armada'];

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const isWarship = (role: AiFleetRole) => role === 'corsair-raider' || role === 'navy-escort';

interface PlayerForceStats {
  ships: { live: { hull: number; maxHull: number; crew: number; minCrew: number }; refit: { gunSlots: number } }[];
  shipCount: number;
  totalGuns: number;
  totalHull: number;
  totalCrew: number;
}

function eligibleFleet(state: PlayState): FleetShipState[] {
  const convoys = new Set(state.autonomousConvoys.map((route) => route.shipId));
  const ships = state.fleet.filter((ship) => !convoys.has(ship.id));
  const flagship = ships.find((ship) => ship.id === state.flagshipId);
  return (flagship ? [flagship, ...ships.filter((ship) => ship.id !== flagship.id)] : ships).slice(0, 8);
}

function playerForceStats(state: PlayState): PlayerForceStats {
  const ships = eligibleFleet(state).map((ship) => ({
    live: ship.id === state.flagshipId ? state.ship : ship,
    refit: ship.refit,
  }));
  return {
    ships,
    shipCount: ships.length,
    totalGuns: ships.reduce((a, s) => a + s.refit.gunSlots, 0),
    totalHull: ships.reduce((a, s) => a + Math.max(1, Math.round(s.live.hull)), 0),
    totalCrew: ships.reduce((a, s) => a + s.live.crew, 0),
  };
}

export function computeFleetCombatRating(state: PlayState): { shipCount: number; totalGuns: number; totalHull: number; totalCrew: number; rating: number } {
  const stats = playerForceStats(state);
  const rating = Math.round(stats.totalGuns * ADAPTER_TUNING.gunWeight + stats.totalHull * ADAPTER_TUNING.hullWeight + stats.totalCrew * ADAPTER_TUNING.crewWeight);
  return { shipCount: stats.shipCount, totalGuns: stats.totalGuns, totalHull: stats.totalHull, totalCrew: stats.totalCrew, rating };
}

/** Tier index 0..3 from the player's real strength and what the fleet can field. */
export function computeScalingTier(fleet: AiFleetState, playerState: PlayState, playerShipCount?: number): ScalingTier {
  const ships = playerShipCount ?? playerForceStats(playerState).shipCount;
  const byShips = ships <= 1 ? 0 : ships <= 3 ? 1 : ships <= 5 ? 2 : 3;
  const byRank = playerState.rank <= 2 ? 0 : playerState.rank <= 4 ? 1 : playerState.rank === 5 ? 2 : 3;
  const stage = Math.min(byShips, byRank);
  const fleetCap = fleet.shipCount <= 1 ? 0 : fleet.shipCount === 2 ? 1 : fleet.shipCount === 3 ? 2 : 3;
  return SCALING_TIERS[Math.min(stage, fleetCap + 1)];
}

export function buildEnemyForceFromAiFleet(
  fleet: AiFleetState,
  playerState: PlayState,
  opts: { seed: number; difficulty?: CombatDifficulty; encounterOffer?: Extract<SeaEncounterOffer, { kind: 'pirate-ambush' }> },
): { enemyShips: ShipSetup[]; enemyCaptain: Duelist; scalingTier: ScalingTier; rewardMultiplier: number } {
  const difficulty = opts.difficulty ?? playerState.difficulty;
  const stats = playerForceStats(playerState);
  const tierIndex = SCALING_TIERS.indexOf(computeScalingTier(fleet, playerState, stats.shipCount));
  const tier = SCALING_TIERS[tierIndex];
  const warship = isWarship(fleet.role);
  // From raider up the lead warship is the heavy hull, so the flagship is never outgunned by its escort.
  const leadKind: ShipKind = tierIndex >= 1 ? 'carrack' : fleet.shipKind;
  const otherKind: ShipKind = leadKind === 'caravel' ? 'carrack' : 'caravel';

  const tierCount = tier === 'skirmish' ? 1
    : tier === 'raider' ? 2
    : tier === 'squadron' ? clamp(fleet.shipCount + 1, 3, 4)
    : clamp(Math.round(stats.shipCount * ADAPTER_TUNING.armadaShipRatio), 5, 8);
  // A pirate-ambush offer nudges the count toward its declared strength, but never breaks the
  // skirmish fairness guarantee or the engine's 1..8 bound.
  const declared = opts.encounterOffer?.enemyShipCount;
  const count = tier === 'skirmish' || declared === undefined
    ? tierCount
    : clamp(clamp(tierCount, declared - 1, declared + tierIndex + 1), 1, 8);
  const rewardMultiplier = Number.isFinite(opts.encounterOffer?.rewardMultiplier) && (opts.encounterOffer?.rewardMultiplier ?? 0) > 0
    ? (opts.encounterOffer?.rewardMultiplier ?? 1)
    : 1;

  const power = opts.encounterOffer?.enemyPowerScore ?? fleet.powerScore;
  const pressure = ADAPTER_TUNING.pressure[difficulty] * ADAPTER_TUNING.tierPressure[difficulty][tierIndex] * ADAPTER_TUNING.roleFactor[fleet.role]
    * clamp(power / ADAPTER_TUNING.powerReference, ADAPTER_TUNING.powerClamp.lo, ADAPTER_TUNING.powerClamp.hi);

  // Kinds and roles.
  const merchantCount = warship ? 0 : Math.ceil(count / 2);
  const ships: { kind: ShipKind; role: ShipRole }[] = [];
  for (let i = 0; i < count; i++) {
    if (!warship) {
      if (i === 0 || i < merchantCount) ships.push({ kind: fleet.shipKind, role: 'merchant' });
      else ships.push({ kind: 'caravel', role: 'escort' });
    } else if (i === 0) {
      ships.push({ kind: leadKind, role: 'flagship' });
    } else {
      ships.push({ kind: i % 2 === 1 ? otherKind : leadKind, role: 'escort' });
    }
  }

  // Gun budget split by role weights.
  const totalGunTarget = stats.totalGuns * pressure;
  const weights = ships.map((s, i) => (s.role === 'merchant' ? ADAPTER_TUNING.gunWeightMerchant : i === 0 ? ADAPTER_TUNING.gunWeightLead : ADAPTER_TUNING.gunWeightWarship));
  const weightSum = weights.reduce((a, w) => a + w, 0);

  const avgHull = stats.shipCount > 0 ? stats.ships.reduce((a, s) => a + s.live.maxHull, 0) / stats.shipCount : 100;
  const avgCrew = stats.shipCount > 0 ? stats.ships.reduce((a, s) => a + s.live.crew, 0) / stats.shipCount : 20;
  const playerMinCrew = stats.ships.reduce((a, s) => a + s.live.minCrew, 0);
  const minCrewFraction = clamp(stats.totalCrew > 0 ? playerMinCrew / stats.totalCrew : 1, ADAPTER_TUNING.minCrewFraction.lo, ADAPTER_TUNING.minCrewFraction.hi);

  const enemyShips: ShipSetup[] = ships.map((ship, i) => {
    const rawGuns = (totalGunTarget * weights[i]) / weightSum;
    const guns = tier === 'skirmish'
      ? clamp(Math.round(rawGuns), ADAPTER_TUNING.skirmishGunClamp.lo, ADAPTER_TUNING.skirmishGunClamp.hi)
      : clamp(Math.round(rawGuns), 2, ADAPTER_TUNING.gunCap[ship.kind]);
    const hull = Math.max(30, Math.round(avgHull * pressure * ADAPTER_TUNING.kindHull[ship.kind] * (ship.role === 'merchant' ? ADAPTER_TUNING.merchantHullMult : 1)));
    const crew = Math.max(6, Math.round(avgCrew * pressure * ADAPTER_TUNING.kindCrew[ship.kind]));
    return {
      id: `${fleet.id}-${i + 1}`,
      name: `${fleet.nameZh}·${i + 1}号`,
      kind: ship.kind,
      role: ship.role,
      hull,
      maxHull: hull,
      crew,
      maxCrew: crew,
      minCrew: Math.max(3, Math.round(crew * minCrewFraction)),
      guns,
      morale: 100,
      ammoInventory: { ...ADAPTER_TUNING.ammoByTier[tierIndex] },
    };
  });

  // Enemy captain: role base + tier growth + seeded jitter, all through the combat rng.
  const holder = { rng: seedRng(opts.seed) };
  const jitter = () => Math.round(nextRandom(holder) * (ADAPTER_TUNING.captainJitter * 2) - ADAPTER_TUNING.captainJitter);
  const enemyCaptain: Duelist = {
    name: `${fleet.nameZh}${fleet.role === 'corsair-raider' ? '首领' : '船长'}`,
    swordsmanship: clamp(Math.round(ADAPTER_TUNING.captainBase[fleet.role] + ADAPTER_TUNING.captainPerTierSword * tierIndex
      + (difficulty === 'captain' ? ADAPTER_TUNING.captainDifficultySwordBonus : 0) + jitter()), 5, 100),
    agility: clamp(ADAPTER_TUNING.captainAgilityBase + ADAPTER_TUNING.captainPerTierAgility * tierIndex + jitter(), 5, 100),
    weapon: clamp(Math.round(ADAPTER_TUNING.captainWeaponBase + ADAPTER_TUNING.captainPerTierWeapon * tierIndex
      + (difficulty === 'captain' ? ADAPTER_TUNING.captainDifficultyWeaponBonus : 0)), 5, 100),
    armor: warship ? ADAPTER_TUNING.warshipArmorByTier[tierIndex] : 'light',
    crew: enemyShips[0]?.crew ?? 6,
  };
  if (warship && tierIndex >= ADAPTER_TUNING.pistolTier[difficulty]) enemyCaptain.hasPistol = true;

  return { enemyShips, enemyCaptain, scalingTier: tier, rewardMultiplier };
}

export function createBattleFromSeaEncounter(args: {
  playState: PlayState;
  aiFleet: AiFleetState;
  offer?: Extract<SeaEncounterOffer, { kind: 'pirate-ambush' }>;
  windFromDeg: number;
  windForce: number;
  seed: number;
  formation?: FormationOrder;
}): { battle: NavalBattleState; enemyCaptain: Duelist; aiFleetId: string; scalingTier: ScalingTier; rewardMultiplier: number } {
  const force = buildEnemyForceFromAiFleet(args.aiFleet, args.playState, { seed: args.seed, encounterOffer: args.offer });
  const battle = buildNavalBattleFromPlayState(args.playState, {
    seed: args.seed,
    windFromDeg: args.windFromDeg,
    windForce: args.windForce,
    enemy: force.enemyShips,
    formation: args.formation,
  });
  return { battle, enemyCaptain: force.enemyCaptain, aiFleetId: args.aiFleet.id, scalingTier: force.scalingTier, rewardMultiplier: force.rewardMultiplier };
}

/** Scale a victory outcome's loot/fame by the encounter's reward multiplier. */
export function applyEncounterRewardMultiplier(outcome: NavalBattleOutcome, rewardMultiplier: number): NavalBattleOutcome {
  const copy = cloneState(outcome);
  if (copy.result !== 'victory' || !Number.isFinite(rewardMultiplier) || rewardMultiplier <= 0) return copy;
  copy.lootGold = Math.floor(copy.lootGold * rewardMultiplier);
  copy.fameGain = Math.floor(copy.fameGain * rewardMultiplier);
  return copy;
}

export function settleEncounterBattleOnAiFleets(
  sim: AiFleetSimulation,
  aiFleetId: string,
  outcome: NavalBattleOutcome,
  clock: Clock,
): { sim: AiFleetSimulation; effect: AiFleetDisruptionEffect | null } {
  if (outcome.result !== 'victory') return { sim, effect: null };
  const fleet = inspectAiFleet(sim, aiFleetId);
  if (!fleet) return { sim, effect: null };
  let action: 'captured' | 'sunk' | 'repelled';
  if (outcome.capturedEnemyShips.length + outcome.scuttledPrizes.length > 0) action = 'captured';
  else if (outcome.sunkEnemyIds.length > 0) action = 'sunk';
  // Nothing sunk or taken: the enemy was driven off. Only corsairs accept 'repelled';
  // for convoys/coasters the failed run still disperses the fleet, so map it to 'sunk'.
  else action = fleet.role === 'corsair-raider' ? 'repelled' : 'sunk';
  return disruptAiFleet(sim, aiFleetId, action, clock);
}

// ---------- four-tier encounter matrix ----------

export interface EncounterTierRow {
  tier: ScalingTier;
  fleetId: string;
  difficulty: CombatDifficulty;
  policy: 'perfect' | 'none';
  result: 'victory' | 'defeat' | 'timeout';
  elapsedSec: number;
  enemyShips: number;
  playerShips: number;
  flagshipHullFraction: number;
  playerShipsLost: number;
  flagshipRoundLeft: number;
  lootGold: number;
}

interface TierScenario {
  name: string;
  fleetId: string;
  rank: number;
  shipCount: number;
  gunSlots: number;
  hull: number;
  crew: number;
  minCrew: number;
}

/** Fixed player-fleet growth points used by the tier matrix (ship stats per scenario). */
export const ENCOUNTER_TIER_SCENARIOS: readonly TierScenario[] = [
  { name: 'skirmish', fleetId: 'canary-corsairs', rank: 1, shipCount: 1, gunSlots: 4, hull: 100, crew: 14, minCrew: 10 },
  { name: 'raider', fleetId: 'alboran-corsairs', rank: 3, shipCount: 2, gunSlots: 8, hull: 110, crew: 24, minCrew: 10 },
  { name: 'squadron', fleetId: 'crown-escort', rank: 5, shipCount: 4, gunSlots: 12, hull: 130, crew: 34, minCrew: 12 },
  { name: 'armada-warships', fleetId: 'alboran-corsairs', rank: 8, shipCount: 7, gunSlots: 16, hull: 150, crew: 44, minCrew: 14 },
  { name: 'armada-convoy', fleetId: 'iberian-convoy', rank: 8, shipCount: 7, gunSlots: 16, hull: 150, crew: 44, minCrew: 14 },
];

function scenarioPlayState(sc: TierScenario, difficulty: CombatDifficulty): PlayState {
  const state = cloneState(createInitialPlayState(1));
  state.rank = sc.rank as PlayState['rank'];
  state.difficulty = difficulty;
  // The flagship's live record is state.ship; clones replicate it with new ids.
  const base = cloneState(state.fleet[0]);
  const fit = (ship: FleetShipState, id: string): FleetShipState => ({
    ...ship,
    id,
    name: id,
    hull: sc.hull,
    maxHull: sc.hull,
    crew: sc.crew,
    maxCrew: Math.max(ship.maxCrew, sc.crew),
    minCrew: sc.minCrew,
    refit: { ...ship.refit, gunSlots: sc.gunSlots, crewBerths: Math.max(ship.refit.crewBerths, sc.crew) },
  });
  state.fleet = [fit(base, state.flagshipId)];
  for (let i = 2; i <= sc.shipCount; i++) state.fleet.push(fit(base, `ship-${i}`));
  state.ship = {
    ...state.ship,
    hull: sc.hull,
    maxHull: sc.hull,
    crew: sc.crew,
    maxCrew: Math.max(state.ship.maxCrew, sc.crew),
    minCrew: sc.minCrew,
  };
  return state;
}

export function runEncounterTierMatrix(
  fleets: readonly AiFleetState[],
  seed = 11,
): { rows: EncounterTierRow[]; summary: { timeouts: number; maxElapsedSec: number } } {
  const rows: EncounterTierRow[] = [];
  const dt = 0.25;
  for (const sc of ENCOUNTER_TIER_SCENARIOS) {
    const aiFleet = fleets.find((f) => f.id === sc.fleetId);
    if (!aiFleet) throw new RangeError(`tier matrix: fleet '${sc.fleetId}' not found`);
    for (const difficulty of ['voyager', 'captain'] as const) {
      for (const policy of ['perfect', 'none'] as const) {
        const playState = scenarioPlayState(sc, difficulty);
        const made = createBattleFromSeaEncounter({ playState, aiFleet, windFromDeg: 90, windForce: 5, seed });
        let battle = made.battle;
        let t = 0;
        while (t < ADAPTER_TUNING.tierMatrixCapSec && battle.phase !== 'ended') {
          battle = stepNavalBattle(battle, dt, balanceNavalBotCommands(battle, policy));
          t += dt;
        }
        const flag = battle.ships.find((s) => s.id === battle.playerFlagshipId);
        const result: EncounterTierRow['result'] = battle.outcome ? battle.outcome.result : 'timeout';
        rows.push({
          tier: made.scalingTier,
          fleetId: sc.fleetId,
          difficulty,
          policy,
          result,
          elapsedSec: Math.round((battle.outcome ? battle.outcome.elapsedSec : t) * 100) / 100,
          enemyShips: battle.ships.filter((s) => s.side === 'enemy').length,
          playerShips: battle.ships.filter((s) => s.side === 'player').length,
          flagshipHullFraction: flag ? Math.round((flag.hull / flag.maxHull) * 1000) / 1000 : 0,
          playerShipsLost: battle.outcome?.lostShipIds.length ?? 0,
          flagshipRoundLeft: flag?.ammoInventory.round ?? 0,
          lootGold: battle.outcome?.lootGold ?? 0,
        });
      }
    }
  }
  return {
    rows,
    summary: {
      timeouts: rows.filter((r) => r.result === 'timeout').length,
      maxElapsedSec: Math.max(...rows.map((r) => r.elapsedSec)),
    },
  };
}
