// Pure bridge between the SLG PlayState and the combat engines (M-B2 Part 2).
// Read-only usage of src/play: builds battles/duels from live fleet data and applies
// outcomes back through play reducers. No randomness, no clock, no mutation of inputs.

import {
  capturePrizeShip,
  SHIP_BLUEPRINTS,
  SHIP_MATERIALS,
  syncFlagship,
  type FleetShipState,
  type ShipBlueprintId,
  type ShipMaterialId,
} from '../play/fleet.ts';
import { getEffectiveSkills, getOfficerBonuses, OFFICER_EQUIPMENT } from '../play/officers.ts';
import type { OfficerState } from '../play/officers.ts';
import type { PlayState } from '../play/playerState.ts';
import { addLog, reducePlay, type PlayReduction } from '../play/reducer.ts';
import {
  createNavalBattle,
  duelSetupFromBattle,
  navalBattleView,
  stepNavalBattle,
  type AmmoType,
  type FormationOrder,
  type NavalBattleOutcome,
  type NavalBattleState,
  type NavalCommand,
  type PrizeShip,
  type ShipSetup,
} from './navalBattle.ts';
import {
  createCaptainDuel,
  DUEL_MOVES,
  stepCaptainDuel,
  type CaptainDuelState,
  type DuelCommand,
  type Duelist,
  type DuelMove,
} from './captainDuel.ts';
import type { CombatDifficulty } from './qte.ts';

export const BRIDGE_TUNING = {
  /** combatBonus → assistBonus, plus a share of the best flagship helm skill. */
  assistPerCombatBonus: 1.0,
  assistSailingWeight: 0.3,
  /** combatBonus points added to the duelist's swordsmanship. */
  duelSupportScale: 25,
  weaponBase: 40,
  weaponPerCombatPoint: 5,
  unarmedWeapon: 30,
  /** Equipped-armor id → duel armor class; anything else stays 'light'. */
  armorByEquipment: { 'leather-armor': 'medium' } as Record<string, 'light' | 'medium' | 'heavy'>,
  flagshipRescueHullFraction: 0.15,
  navalXp: { victory: 40, defeat: 15 },
  duelMorale: { won: 8, lost: -10 },
  salvageGoldPerHull: 3,
  salvageGoldPerGun: 20,
  balanceNavalCapSec: 75,
  balanceDuelCapSec: 80,
  balanceStepSec: 0.25,
} as const;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const clamp01 = (v: number) => clamp(v, 0, 1);

// ---------- 1. PlayState → naval battle ----------

/** QTE assist from the flagship's posted officers: fire support + best helm. */
export function combatAssistFromPlayState(state: PlayState): number {
  const combatBonus = getOfficerBonuses(state, state.flagshipId).combatBonus;
  let helm = 0;
  for (const officer of [state.playerProfile, ...Object.values(state.officers)]) {
    if (officer.assignedShipId !== state.flagshipId) continue;
    if (!officer.assignedRole || !['captain', 'first-mate', 'navigator'].includes(officer.assignedRole)) continue;
    const skills = getEffectiveSkills(officer);
    helm = Math.max(helm, (skills.sailing / 100) * (officer.loyalty / 100));
  }
  return clamp01(combatBonus * BRIDGE_TUNING.assistPerCombatBonus + BRIDGE_TUNING.assistSailingWeight * helm);
}

function fleetShipToSetup(state: PlayState, ship: FleetShipState, isFlagship: boolean): ShipSetup {
  const live = isFlagship ? state.ship : ship;
  const role = isFlagship ? 'flagship' : ship.blueprintId === 'flute' ? 'merchant' : 'escort';
  return {
    id: ship.id,
    name: live.name,
    kind: live.kind,
    role,
    hull: Math.max(1, Math.round(live.hull)),
    maxHull: live.maxHull,
    crew: live.crew,
    maxCrew: live.maxCrew,
    minCrew: live.minCrew,
    guns: ship.refit.gunSlots,
    morale: state.morale,
  };
}

export function buildNavalBattleFromPlayState(
  state: PlayState,
  opts: {
    seed: number;
    windFromDeg: number;
    windForce: number;
    enemy: ShipSetup[];
    formation?: FormationOrder;
    ammoOverrides?: Record<string, Partial<Record<AmmoType, number>>>;
  },
): NavalBattleState {
  const convoyShips = new Set(state.autonomousConvoys.map((route) => route.shipId));
  const eligible = state.fleet.filter((ship) => !convoyShips.has(ship.id));
  const flagship = eligible.find((ship) => ship.id === state.flagshipId);
  const ordered = flagship ? [flagship, ...eligible.filter((ship) => ship.id !== flagship.id)] : eligible;
  const player = ordered.slice(0, 8).map((ship) => {
    const setup = fleetShipToSetup(state, ship, ship.id === state.flagshipId);
    const overrides = opts.ammoOverrides?.[ship.id];
    if (overrides) setup.ammoInventory = overrides;
    return setup;
  });
  return createNavalBattle({
    seed: opts.seed,
    difficulty: state.difficulty,
    windFromDeg: opts.windFromDeg,
    windForce: opts.windForce,
    player,
    enemy: opts.enemy,
    formation: opts.formation ?? 'line-ahead',
    assistBonus: combatAssistFromPlayState(state),
    fleetSlotsFree: Math.max(0, state.rank - state.fleet.length),
  });
}

// ---------- 2. PlayState → captain duel ----------

/** The player's duelist card from the current profile. */
export function duelistFromPlayState(state: PlayState): Duelist {
  const profile = state.playerProfile;
  const skills = getEffectiveSkills(profile);
  const combatBonus = getOfficerBonuses(state, state.flagshipId).combatBonus;
  const weaponId = profile.equipment.weapon;
  const weapon = weaponId
    ? Math.min(100, BRIDGE_TUNING.weaponBase + BRIDGE_TUNING.weaponPerCombatPoint * ((OFFICER_EQUIPMENT[weaponId].bonus as { combat?: number }).combat ?? 0))
    : BRIDGE_TUNING.unarmedWeapon;
  const armorId = profile.equipment.armor;
  const armor = armorId ? BRIDGE_TUNING.armorByEquipment[armorId] ?? 'light' : 'light';
  return {
    name: profile.zh,
    swordsmanship: Math.min(100, skills.combat + Math.round(BRIDGE_TUNING.duelSupportScale * combatBonus)),
    agility: skills.sailing, // no agility stat exists; sailing is the documented proxy
    weapon,
    armor,
    crew: state.ship.crew,
    hasPistol: false,
  };
}

export function buildCaptainDuelFromPlayState(
  state: PlayState,
  enemy: Duelist,
  opts: { seed: number; battle?: NavalBattleState; softCapSec?: number },
): CaptainDuelState {
  const player = duelistFromPlayState(state);
  let crewedEnemy = enemy;
  let momentumBonus = 0;
  if (opts.battle && opts.battle.phase === 'duel-pending') {
    const setup = duelSetupFromBattle(opts.battle);
    player.crew = Math.round(setup.playerCrew);
    crewedEnemy = { ...enemy, crew: Math.round(setup.enemyCrew) };
    momentumBonus = setup.momentumBonus;
  }
  return createCaptainDuel({
    seed: opts.seed,
    difficulty: state.difficulty,
    player,
    enemy: crewedEnemy,
    initialMomentumBonus: momentumBonus,
    softCapSec: opts.softCapSec,
  });
}

// ---------- 3. outcomes → PlayState ----------

const levelOf = (xp: number) => Math.min(20, 1 + Math.floor(xp / 100));

export function prizeSalvageGold(prize: PrizeShip): number {
  return Math.floor(prize.hull * BRIDGE_TUNING.salvageGoldPerHull + prize.guns * BRIDGE_TUNING.salvageGoldPerGun);
}

/** Spare crew the fleet can transfer to a prize (flagship first, then fleet order). */
function transferPrizeCrew(next: PlayState, needed: number): boolean {
  // The flagship's live record is state.ship; other donors are fleet entries.
  const donors = [next.ship, ...next.fleet.filter((s) => s.id !== next.flagshipId)];
  let remaining = needed;
  const spare = (s: { crew: number; minCrew: number }) => Math.max(0, s.crew - s.minCrew);
  if (donors.reduce((a, s) => a + spare(s), 0) < needed) return false;
  for (const ship of donors) {
    if (remaining <= 0) break;
    const give = Math.min(spare(ship), remaining);
    ship.crew -= give;
    remaining -= give;
  }
  // Push the reduced flagship crew into its fleet entry.
  syncFlagship(next);
  return true;
}

export function applyNavalOutcomeToPlayState(
  state: PlayState,
  outcome: NavalBattleOutcome,
  opts: { currentDay: number; prizeAssignments?: readonly { prizeId: string; captainId: string; blueprintId?: ShipBlueprintId; materialId?: ShipMaterialId }[] },
): PlayReduction {
  const won = outcome.result === 'victory';
  const summary = won
    ? `海战胜利：缴获 ${outcome.lootGold} 金、声望 +${outcome.fameGain}。`
    : `海战失利：旗舰脱险返港。`;
  const reduction = reducePlay(state, summary, (next) => {
    for (const s of outcome.survivingShips) {
      const hull = clamp(Math.round(s.hull), 1, s.maxHull);
      const crew = clamp(Math.floor(s.crew), 0, s.maxCrew);
      if (s.id === next.flagshipId) {
        next.ship.hull = hull;
        next.ship.crew = crew;
        syncFlagship(next);
      } else {
        const ship = next.fleet.find((f) => f.id === s.id);
        if (ship) {
          ship.hull = hull;
          ship.crew = crew;
        }
      }
    }
    for (const id of outcome.lostShipIds) {
      if (id === next.flagshipId) {
        // Defeat: the flagship limps home barely afloat instead of corrupting the save.
        next.ship.hull = Math.max(1, Math.round(next.ship.maxHull * BRIDGE_TUNING.flagshipRescueHullFraction));
        next.ship.crew = Math.max(1, Math.min(state.ship.crew, next.ship.minCrew));
        syncFlagship(next);
        addLog(next, opts.currentDay, '旗舰勉强保持漂浮，侥幸脱离战场。');
      } else {
        next.fleet = next.fleet.filter((f) => f.id !== id);
        for (const officer of Object.values(next.officers)) {
          if (officer.assignedShipId === id) {
            officer.assignedShipId = null;
            officer.assignedRole = null;
          }
        }
      }
    }
    next.gold += outcome.lootGold;
    next.fame.adventure += outcome.fameGain;
    const xp = won ? BRIDGE_TUNING.navalXp.victory : BRIDGE_TUNING.navalXp.defeat;
    const grant = (officer: OfficerState) => {
      officer.xp += xp;
      officer.level = levelOf(officer.xp);
    };
    grant(next.playerProfile);
    for (const officer of Object.values(next.officers)) {
      if (officer.assignedShipId === next.flagshipId && officer.assignedRole) grant(officer);
    }
  }, opts.currentDay);
  if (!reduction.ok) return reduction;
  let current = reduction.state;

  if (!won) return { ok: true, message: summary, state: current };
  for (const prize of outcome.capturedEnemyShips) {
    const assignment = opts.prizeAssignments?.find((a) => a.prizeId === prize.id);
    const blueprintId = assignment?.blueprintId ?? (prize.kind as ShipBlueprintId);
    const materialId = assignment?.materialId ?? 'pine';
    const spec = SHIP_BLUEPRINTS[blueprintId];
    const material = SHIP_MATERIALS[materialId];
    let reason: string | null = null;
    if (!assignment) reason = '未指派接收船长';
    else if (!spec || !material) reason = '未知船型或船材';
    let adopted = false;
    if (!reason && assignment) {
      const spareTotal = current.fleet.reduce((a: number, s: { crew: number; minCrew: number }) => a + Math.max(0, s.crew - s.minCrew), 0);
      if (spareTotal < spec.minCrew) {
        reason = '接收船员不足';
      } else {
        // Move the prize crew off our ships first; discarded if the capture fails.
        const crewedResult = reducePlay(current, '', (next) => {
          transferPrizeCrew(next, spec.minCrew);
        });
        const crewed = crewedResult.ok ? crewedResult.state : current;
        const hull = clamp(Math.round(prize.hull), 1, Math.round(spec.maxHull * material.hullMultiplier));
        const attempt = capturePrizeShip(crewed, { blueprintId, materialId, crew: spec.minCrew, hull, name: prize.name }, assignment.captainId, opts.currentDay);
        if (attempt.ok) {
          current = attempt.state;
          adopted = true;
        } else {
          reason = attempt.reason;
        }
      }
    }
    if (!adopted) {
      const gold = prizeSalvageGold(prize);
      const salvaged = reducePlay(current, `「${prize.name}」拆解作 ${gold} 金战利（${reason ?? '编制不足'}）。`, (next) => {
        next.gold += gold;
      }, opts.currentDay);
      if (salvaged.ok) current = salvaged.state;
    }
  }
  return { ok: true, message: summary, state: current };
}

export function applyDuelOutcomeToPlayState(state: PlayState, outcome: { won: boolean; fameBonus: number; spiritXp: number }, currentDay: number): PlayReduction {
  const message = outcome.won ? '单挑得胜，剑下留名。' : '单挑落败，带伤撤回。';
  return reducePlay(state, message, (next) => {
    next.fame.adventure += outcome.fameBonus;
    next.playerProfile.xp += outcome.spiritXp;
    next.playerProfile.level = levelOf(next.playerProfile.xp);
    next.morale = clamp(next.morale + (outcome.won ? BRIDGE_TUNING.duelMorale.won : BRIDGE_TUNING.duelMorale.lost), 0, 100);
  }, currentDay);
}

// ---------- 4. balance matrix ----------

interface NavalScenario {
  name: string;
  windFromDeg: number;
  windForce: number;
  player: ShipSetup[];
  enemy: ShipSetup[];
}

const ship = (id: string, kind: 'caravel' | 'carrack', x: number, z: number, heading: number): ShipSetup => ({ id, name: id, kind, xNm: x, zNm: z, heading });

export const BALANCE_SCENARIOS: { naval: NavalScenario[]; duel: { player: Duelist; enemy: Duelist }[] } = {
  naval: [
    {
      name: '3v3', windFromDeg: 90, windForce: 5,
      player: [ship('p1', 'carrack', -0.4, 0.35, 0), ship('p2', 'caravel', 0, 0.35, 0), ship('p3', 'carrack', 0.4, 0.35, 0)],
      enemy: [ship('e1', 'carrack', -0.4, -0.35, 180), ship('e2', 'caravel', 0, -0.35, 180), ship('e3', 'carrack', 0.4, -0.35, 180)],
    },
    {
      name: '1v1-even', windFromDeg: 90, windForce: 5,
      player: [ship('p1', 'carrack', 0, 0.35, 0)],
      enemy: [ship('e1', 'carrack', 0, -0.35, 180)],
    },
    {
      name: '1v1-outgunned', windFromDeg: 90, windForce: 5,
      player: [ship('p1', 'caravel', 0, 0.35, 0)],
      enemy: [ship('e1', 'carrack', 0, -0.35, 180)],
    },
    {
      name: '2v2', windFromDeg: 90, windForce: 5,
      player: [ship('p1', 'carrack', -0.3, 0.35, 0), ship('p2', 'carrack', 0.3, 0.35, 0)],
      enemy: [ship('e1', 'carrack', -0.3, -0.35, 180), ship('e2', 'carrack', 0.3, -0.35, 180)],
    },
    {
      name: '3v2', windFromDeg: 90, windForce: 5,
      player: [ship('p1', 'carrack', 0, 0.35, 0), ship('p2', 'caravel', -0.4, 0.45, 0), ship('p3', 'caravel', 0.4, 0.45, 0)],
      enemy: [ship('e1', 'carrack', -0.3, -0.35, 180), ship('e2', 'carrack', 0.3, -0.35, 180)],
    },
  ],
  duel: [
    {
      player: { name: 'p', swordsmanship: 95, agility: 60, weapon: 90, armor: 'medium', crew: 50 },
      enemy: { name: 'e', swordsmanship: 30, agility: 40, weapon: 30, armor: 'light', crew: 30 },
    },
    {
      player: { name: 'p', swordsmanship: 75, agility: 60, weapon: 75, armor: 'medium', crew: 45 },
      enemy: { name: 'e', swordsmanship: 50, agility: 50, weapon: 45, armor: 'medium', crew: 35 },
    },
    {
      player: { name: 'p', swordsmanship: 60, agility: 70, weapon: 60, armor: 'medium', crew: 40 },
      enemy: { name: 'e', swordsmanship: 55, agility: 40, weapon: 50, armor: 'medium', crew: 35 },
    },
    {
      player: { name: 'p', swordsmanship: 50, agility: 50, weapon: 45, armor: 'light', crew: 30 },
      enemy: { name: 'e', swordsmanship: 70, agility: 55, weapon: 70, armor: 'medium', crew: 45 },
    },
    {
      player: { name: 'p', swordsmanship: 30, agility: 50, weapon: 30, armor: 'light', crew: 25 },
      enemy: { name: 'e', swordsmanship: 90, agility: 60, weapon: 80, armor: 'heavy', crew: 50 },
    },
  ],
} as const;

type Policy = 'perfect' | 'none';

/** The scripted player bot for naval runs: close, keep a broadside on, fire when set. */
/** Public name for the scripted policy bot used by the balance matrix. */
export function balanceNavalBotCommands(b: NavalBattleState, policy: Policy): NavalCommand[] {
  return navalBotCommands(b, policy);
}

function navalBotCommands(b: NavalBattleState, policy: Policy): NavalCommand[] {
  const cmds: NavalCommand[] = [];
  const aq = b.activeQte;
  if (aq) {
    if (policy === 'perfect') {
      const p = aq.prompt;
      if (aq.hook === 'broadside-roll' && p.cursor >= p.perfectStart && p.cursor <= p.perfectEnd) cmds.push({ type: 'qteInput', key: 'confirm' });
      if (aq.hook === 'evade-salvo' && Math.abs(p.elapsedSec - p.impactSec) <= p.perfectHalfWidthSec) cmds.push({ type: 'qteInput', key: 'left' });
      if (aq.hook === 'grapple-hook' && p.steps.length) cmds.push({ type: 'qteInput', key: p.steps[p.stepIndex] });
    }
    return cmds;
  }
  if (b.phase === 'duel-pending') return [{ type: 'resolveDuel', won: policy === 'perfect' }];
  const flag = b.ships.find((s) => s.id === b.playerFlagshipId);
  if (!flag || flag.status !== 'active') return cmds;
  const enemies = b.ships.filter((s) => s.side === 'enemy' && s.status === 'active');
  if (!enemies.length) return cmds;
  const nearest = enemies.reduce((a, s) => (Math.hypot(s.xNm - flag.xNm, s.zNm - flag.zNm) < Math.hypot(a.xNm - flag.xNm, a.zNm - flag.zNm) ? s : a));
  const view = navalBattleView(b);
  if (view.fireSolution) {
    cmds.push({ type: 'fireBroadside' });
  } else {
    const dx = nearest.xNm - flag.xNm;
    const dz = nearest.zNm - flag.zNm;
    const dist = Math.hypot(dx, dz);
    const bearing = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
    // Close until in range, then circle to keep the broadside on.
    cmds.push({ type: 'steer', heading: dist > 0.5 ? bearing : (bearing + 90) % 360 });
  }
  return cmds;
}

function duelBotCommands(d: CaptainDuelState, policy: Policy): DuelCommand[] {
  const aq = d.activeQte;
  if (aq && policy === 'perfect' && aq.prompt.status === 'pending') {
    const p = aq.prompt;
    if (aq.purpose === 'counter') {
      if (Math.abs(p.elapsedSec - p.impactSec) <= p.perfectHalfWidthSec) return [{ type: 'qteInput', key: DUEL_MOVES[aq.move].best }];
    } else if (p.kind === 'sequence') {
      return [{ type: 'qteInput', key: p.steps[p.stepIndex] }];
    } else if (p.cursor >= p.perfectStart && p.cursor <= p.perfectEnd) {
      return [{ type: 'qteInput', key: 'confirm' }];
    }
    return [];
  }
  if (d.phase === 'neutral' && d.player.charge >= 1 && !d.activeQte) {
    const move: DuelMove = 'slash';
    return [{ type: 'attack', move }];
  }
  return [];
}

export interface BalanceRow {
  mode: 'naval' | 'duel';
  difficulty: CombatDifficulty;
  policy: Policy;
  runs: number;
  wins: number;
  losses: number;
  timeouts: number;
  winRate: number;
  avgElapsedSec: number;
  avgLootGold: number;
  avgFame: number;
}

export interface BalanceMatrix {
  seeds: number[];
  rows: BalanceRow[];
  summary: {
    naval: Record<CombatDifficulty, { perfectWinRate: number; noneWinRate: number; gap: number }>;
    duel: Record<CombatDifficulty, { perfectWinRate: number; noneWinRate: number; gap: number }>;
    captainPerfectLootRatio: number;
  };
}

const DIFFICULTIES: readonly CombatDifficulty[] = ['voyager', 'captain'];
const POLICIES: readonly Policy[] = ['perfect', 'none'];

export function runCombatBalanceMatrix(seeds: readonly number[] = [11, 23, 37, 51, 73]): BalanceMatrix {
  const rows: BalanceRow[] = [];
  const dt = BRIDGE_TUNING.balanceStepSec;

  for (const difficulty of DIFFICULTIES) {
    for (const policy of POLICIES) {
      // Naval runs.
      let wins = 0, losses = 0, timeouts = 0, elapsed = 0, loot = 0, fame = 0;
      for (let i = 0; i < seeds.length; i++) {
        const sc = BALANCE_SCENARIOS.naval[i % BALANCE_SCENARIOS.naval.length];
        let b = createNavalBattle({
          seed: seeds[i], difficulty, windFromDeg: sc.windFromDeg, windForce: sc.windForce,
          player: sc.player.map((s) => ({ ...s })), enemy: sc.enemy.map((s) => ({ ...s })),
        });
        let t = 0;
        while (t < BRIDGE_TUNING.balanceNavalCapSec && b.phase !== 'ended') {
          b = stepNavalBattle(b, dt, navalBotCommands(b, policy));
          t += dt;
        }
        if (!b.outcome) timeouts += 1;
        else if (b.outcome.result === 'victory') wins += 1;
        else losses += 1;
        elapsed += b.outcome ? b.outcome.elapsedSec : t;
        loot += b.outcome ? b.outcome.lootGold : 0;
        fame += b.outcome ? b.outcome.fameGain : 0;
      }
      rows.push({
        mode: 'naval', difficulty, policy, runs: seeds.length, wins, losses, timeouts,
        winRate: wins / seeds.length, avgElapsedSec: elapsed / seeds.length,
        avgLootGold: loot / seeds.length, avgFame: fame / seeds.length,
      });
      // Duel runs.
      wins = 0; losses = 0; timeouts = 0; elapsed = 0; loot = 0; fame = 0;
      for (let i = 0; i < seeds.length; i++) {
        const sc = BALANCE_SCENARIOS.duel[i % BALANCE_SCENARIOS.duel.length];
        let d = createCaptainDuel({ seed: seeds[i], difficulty, player: { ...sc.player }, enemy: { ...sc.enemy } });
        let t = 0;
        while (t < BRIDGE_TUNING.balanceDuelCapSec && !d.outcome) {
          d = stepCaptainDuel(d, dt, duelBotCommands(d, policy));
          t += dt;
        }
        if (!d.outcome) timeouts += 1;
        else if (d.outcome.won) wins += 1;
        else losses += 1;
        elapsed += d.outcome ? d.outcome.elapsedSec : t;
        loot += d.outcome ? d.outcome.lootMult : 0;
        fame += d.outcome ? d.outcome.fameBonus : 0;
      }
      rows.push({
        mode: 'duel', difficulty, policy, runs: seeds.length, wins, losses, timeouts,
        winRate: wins / seeds.length, avgElapsedSec: elapsed / seeds.length,
        avgLootGold: loot / seeds.length, avgFame: fame / seeds.length,
      });
    }
  }

  const row = (mode: 'naval' | 'duel', difficulty: CombatDifficulty, policy: Policy) =>
    rows.find((r) => r.mode === mode && r.difficulty === difficulty && r.policy === policy)!;
  const gapOf = (mode: 'naval' | 'duel', difficulty: CombatDifficulty) => {
    const p = row(mode, difficulty, 'perfect').winRate;
    const n = row(mode, difficulty, 'none').winRate;
    return { perfectWinRate: p, noneWinRate: n, gap: p - n };
  };
  const captainLoot = row('naval', 'captain', 'perfect').avgLootGold;
  const voyagerLoot = row('naval', 'voyager', 'perfect').avgLootGold;
  return {
    seeds: [...seeds],
    rows,
    summary: {
      naval: { voyager: gapOf('naval', 'voyager'), captain: gapOf('naval', 'captain') },
      duel: { voyager: gapOf('duel', 'voyager'), captain: gapOf('duel', 'captain') },
      captainPerfectLootRatio: voyagerLoot > 0 ? captainLoot / voyagerLoot : 0,
    },
  };
}
