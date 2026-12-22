// Daily provisions consumption, starvation penalties, crew speed factor, and adrift nearest port selection
// Specs: docs/superpowers/specs/2026-07-10-daily-provisions-consumption-design.md & 2026-08-13-starvation-penalty-design.md
import { distanceNm, type LonLat } from '../world/grid.ts';
import type { World } from '../world/world.ts';

/** Tuning constants exported together so provision & harbor prices stay centralized. */
export const PROVISION_TUNING = {
  STARVATION_DEATH_RATE: 0.1,
  BOTH_SHORT_MULTIPLIER: 2,
  WATER_PRICE: 2,
  FOOD_PRICE: 5,
  CREW_HIRE_COST: 35,
  HULL_REPAIR_COST: 12,
} as const;

export type ProvisionStatus = 'normal' | 'low' | 'exhausted';
export type RationRate = 0.5 | 0.75 | 1 | 1.2;
export const RATION_RATES: readonly RationRate[] = [0.5, 0.75, 1, 1.2];

export interface ProvisionSummary {
  food: number;
  water: number;
  dailyConsumption: number;
  daysRemaining: number | null;
  status: ProvisionStatus;
}

export function getDailyProvisionConsumption(totalCrew: number, rationRate: RationRate = 1): number {
  if (totalCrew <= 0) return 0;
  return Math.round(Math.ceil(totalCrew / 10) * rationRate * 100) / 100;
}

export function getProvisionSummary(food: number, water: number, crew: number, rationRate: RationRate = 1): ProvisionSummary {
  const safeFood = Math.max(0, food);
  const safeWater = Math.max(0, water);
  const daily = getDailyProvisionConsumption(crew, rationRate);
  if (daily <= 0) {
    return { food: safeFood, water: safeWater, dailyConsumption: 0, daysRemaining: null, status: 'normal' };
  }
  const daysRemaining = Math.floor(Math.round(Math.min(safeFood, safeWater) * 100) / Math.round(daily * 100));
  const status: ProvisionStatus = daysRemaining === 0 ? 'exhausted' : daysRemaining < 4 ? 'low' : 'normal';
  return {
    food: safeFood,
    water: safeWater,
    dailyConsumption: daily,
    daysRemaining,
    status,
  };
}

/** Crew contribution to Voyage ship speed factor (0 if crew == 0; scaled down smoothly below minCrew). */
export function crewSpeedFactor(crew: number, minCrew: number): number {
  if (crew <= 0) return 0;
  if (minCrew <= 0) return 1;
  return Math.min(1, Math.max(0.2, crew / minCrew));
}

export interface SeaDaySettlementInput {
  food: number;
  water: number;
  crew: number;
  rationRate?: RationRate;
  crewHealth?: number;
  morale?: number;
  medicalRelief?: number;
}

export interface SeaDaySettlementOutcome {
  food: number;
  water: number;
  crew: number;
  daysSettled: number;
  starvationDays: number;
  deaths: number;
  adrift: boolean;
  crewHealth: number;
  morale: number;
}

/**
 * Pure day-by-day provision & starvation simulation:
 * - Each day computes daily = ceil(crew / 10) × rations.
 * - Deducts both food and water (clamped at 0).
 * - If either resource fell short, counts as a starvation day and compounds deaths:
 *   ceil(crew * STARVATION_DEATH_RATE * (bothShort ? BOTH_SHORT_MULTIPLIER : 1)).
 * - Stops early with adrift=true if crew reaches 0.
 */
export function settleDaysAtSea(input: SeaDaySettlementInput, days: number): SeaDaySettlementOutcome {
  // Stores are accounted in hundredths to make day-by-day and multi-day settlement agree.
  let food = Math.max(0, Math.round(input.food * 100));
  let water = Math.max(0, Math.round(input.water * 100));
  let crew = Math.max(0, Math.floor(input.crew));
  const count = Number.isSafeInteger(Math.floor(days)) ? Math.max(0, Math.floor(days)) : 0;
  const rationRate = input.rationRate ?? 1;
  const relief = Math.max(0, Math.min(6, input.medicalRelief ?? 0));
  let crewHealth = input.crewHealth ?? 100;
  let morale = input.morale ?? 100;

  let daysSettled = 0;
  let starvationDays = 0;
  let deaths = 0;

  for (let d = 0; d < count; d++) {
    if (crew <= 0) break;
    const req = Math.round(getDailyProvisionConsumption(crew, rationRate) * 100);
    const foodShort = food < req;
    const waterShort = water < req;
    food = Math.max(0, food - req);
    water = Math.max(0, water - req);
    daysSettled++;

    if (foodShort || waterShort) {
      starvationDays++;
      const mult = foodShort && waterShort ? PROVISION_TUNING.BOTH_SHORT_MULTIPLIER : 1;
      const loss = Math.min(crew, Math.ceil(crew * PROVISION_TUNING.STARVATION_DEATH_RATE * mult));
      crew -= loss;
      deaths += loss;
      crewHealth = Math.max(0, crewHealth - (8 * mult - relief));
      morale = Math.max(0, morale - 10 * mult);
    } else {
      const nutrition = rationRate >= 1 ? (rationRate - 1) * 10 : Math.min(0, (rationRate - 1) * 12 + relief);
      crewHealth = Math.max(0, Math.min(100, crewHealth + nutrition));
      morale = Math.max(0, Math.min(100, morale + (rationRate - 1) * 10));
    }
    crewHealth = Math.round(crewHealth * 100) / 100;
    morale = Math.round(morale * 100) / 100;
  }

  return { food: food / 100, water: water / 100, crew, daysSettled, starvationDays, deaths, adrift: crew <= 0 && count > 0, crewHealth, morale };
}

/** Nearest playable port by nautical-mile distance, breaking exact ties by ascending port id. */
export function nearestPlayablePort(world: World, at: LonLat, playableIds: ReadonlySet<string>): string {
  let bestId = '';
  let bestDist = Infinity;
  for (const p of world.ports) {
    if (!playableIds.has(p.id)) continue;
    const d = distanceNm(at, p.location);
    if (d < bestDist - 1e-9 || (Math.abs(d - bestDist) <= 1e-9 && (bestId === '' || p.id < bestId))) {
      bestDist = d;
      bestId = p.id;
    }
  }
  return bestId || 'lisbon';
}
