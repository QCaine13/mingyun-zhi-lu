import {
  cellCenter, depthAt, distanceNm, doldrumsAt, shoreDistanceAt, surfaceAt, wrap,
  type Cell, type LonLat, type World,
} from '../world/index.ts';
import { absoluteDay, MINUTES_PER_DAY, worldDate, type Clock } from './calendar.ts';
import { cellOf, passableAt } from './nav.ts';
import { shipWind } from './speed.ts';
import { hashInts, swingNoise } from './variation.ts';

export type SeaHazardKind = 'clear' | 'squall' | 'storm-front' | 'fog-bank' | 'doldrums';

export interface SeaCondition {
  readonly kind: SeaHazardKind;
  readonly severity: number;
  readonly windForce: number;
  readonly windFromDeg: number | null;
  readonly visibilityNm: number;
  readonly speedMultiplier: number;
  readonly waveHeightM: number;
  readonly warningZh: string;
}

function fraction(n: number): number {
  return Math.max(0, Math.min(1, n));
}

const CLEAR: SeaCondition = {
  kind: 'clear', severity: 0, windForce: 0, windFromDeg: null, visibilityNm: 34,
  speedMultiplier: 1, waveHeightM: 0, warningZh: '海况平稳。',
};

export function sampleSeaCondition(world: World, at: LonLat, clock: Clock, seed: number): SeaCondition {
  if (surfaceAt(world, at) !== 'sea') return { ...CLEAR };
  const date = worldDate(clock);
  const wind = shipWind(world, seed, at, clock);
  const day = absoluteDay(clock) + (clock.minute % MINUTES_PER_DAY) / MINUTES_PER_DAY;
  const core = doldrumsAt(world, at[0], date);
  const coreDistance = core === null ? Infinity : Math.abs(at[1] - core);
  const windForce = wind.force;
  const windFromDeg = wind.data.fromDeg === null ? null : wind.fromDeg;
  const waveHeightM = 0.15 + 0.095 * windForce ** 1.65;
  const base = { ...CLEAR, windForce, windFromDeg, waveHeightM };

  const naturalForce = wind.floorApplied ? wind.data.force : wind.force;
  if (coreDistance < 3.5 && naturalForce <= 2) {
    const severity = fraction((1 - coreDistance / 3.5) * (1 - naturalForce / 4));
    return {
      ...base, kind: 'doldrums', severity, windForce: naturalForce,
      waveHeightM: 0.15 + 0.095 * naturalForce ** 1.65, speedMultiplier: 0.18 + 0.82 * (1 - severity) ** 2,
      warningZh: '驶入赤道无风带，航速下降，须留意水粮。',
    };
  }

  // Atlantic fronts strengthen in the winter westerlies and late-summer tropical waters.
  const [lon, lat] = at;
  const inAtlantic = lon >= -65 && lon <= -6 && lat >= 10 && lat <= 55;
  const winter = date.month >= 11 || date.month <= 3;
  const tropicalSeason = date.month >= 8 && date.month <= 10;
  const seasonalPressure = inAtlantic && ((winter && lat >= 30) || (tropicalSeason && lat <= 29)) ? 0.16 : 0;
  const pressure = swingNoise(seed, 41, at, day, 18) + seasonalPressure + Math.max(0, windForce - 4) * 0.045;
  if (windForce >= 8 || (windForce >= 3 && pressure >= 0.67)) {
    const severity = fraction(Math.max(0.5 + (pressure - 0.67) * 0.8, 0.64 + (windForce - 8) * 0.085));
    return {
      ...base, kind: 'storm-front', severity, visibilityNm: 14 - severity * 10,
      speedMultiplier: 0.77 - severity * 0.43, waveHeightM: waveHeightM + severity * 2.7,
      warningZh: '暴风锋正在逼近，阵风和涌浪将严重拖慢航行。',
    };
  }

  const squall = swingNoise(seed, 42, at, day * 2, 9);
  if (windForce >= 6 && squall >= 0.18) {
    const severity = fraction(0.38 + 0.34 * squall + (windForce - 6) * 0.07);
    return {
      ...base, kind: 'squall', severity, visibilityNm: 22 - severity * 13,
      speedMultiplier: 1 - severity * 0.31, waveHeightM: waveHeightM + severity * 1.4,
      warningZh: '局地飑线带来突发阵风，准备缩帆。',
    };
  }

  const shoreNm = shoreDistanceAt(world, at) ?? Infinity;
  const shelf = depthAt(world, at) === 'shelf';
  const coolWaters = lat >= 28 || (lon >= -24 && lon <= -9 && lat >= 15 && lat < 28);
  const fog = swingNoise(seed, 43, at, day, 6);
  if (windForce <= 4 && coolWaters && (shoreNm <= 40 || shelf) && fog >= 0.44) {
    const severity = fraction(0.3 + 0.67 * fog);
    return {
      ...base, kind: 'fog-bank', severity, visibilityNm: 12 - severity * 10,
      speedMultiplier: 1 - severity * 0.28, warningZh: '冷水沿岸生成雾墙，瞭望距离缩短。',
    };
  }
  return base;
}

export type StormAction = 'brace-furl' | 'tack-into-wind' | 'run-before-wind';
export type QteGrade = 'miss' | 'good' | 'perfect';

export interface StormActionInput {
  readonly condition: SeaCondition;
  readonly action: StormAction;
  readonly qteGrade: QteGrade;
  readonly seamanshipScore: number;
  /** Optional encounter preset multiplier. Standalone resolutions default to full exposure. */
  readonly exposureMultiplier?: number;
}

export interface StormActionOutcome {
  readonly hullDamage: number;
  /** Fractional injury points, for the caller to accumulate or convert into affected crew. */
  readonly crewInjury: number;
  readonly moraleDelta: number;
  readonly supplyLossPct: number;
  readonly hoursDelayed: number;
  readonly escapedFront: boolean;
  readonly logZh: string;
}

const STORM_TACTICS = {
  'brace-furl': { hull: 12, injury: 2.2, delay: 15, supplies: 4, zh: '收帆加固' },
  'tack-into-wind': { hull: 19, injury: 3.7, delay: 8, supplies: 6, zh: '抢风保向' },
  'run-before-wind': { hull: 24, injury: 3, delay: 4, supplies: 11, zh: '顺风冲出' },
} as const;
const STORM_GRADES = { miss: 1, good: 0.73, perfect: 0.47 } as const;

export function resolveStormAction({ condition, action, qteGrade, seamanshipScore, exposureMultiplier = 1 }: StormActionInput): StormActionOutcome {
  if (condition.kind !== 'storm-front' && condition.kind !== 'squall') {
    return { hullDamage: 0, crewInjury: 0, moraleDelta: 0, supplyLossPct: 0, hoursDelayed: 0, escapedFront: true, logZh: '此处没有需要应对的暴风。' };
  }
  const tactic = STORM_TACTICS[action];
  const skill = fraction(seamanshipScore / 100);
  const exposure = (0.35 + fraction(condition.severity)) * Math.max(0.1, fraction(exposureMultiplier));
  const penalty = STORM_GRADES[qteGrade] * (1 - skill * 0.42);
  const escapedFront = action === 'run-before-wind'
    ? condition.windForce >= 6 || qteGrade !== 'miss'
    : action === 'tack-into-wind' && penalty <= 0.65 && condition.severity < 0.9;
  return {
    hullDamage: tactic.hull * exposure * penalty,
    crewInjury: tactic.injury * exposure * penalty,
    moraleDelta: -8 * exposure * penalty,
    supplyLossPct: tactic.supplies * exposure * penalty,
    hoursDelayed: tactic.delay * exposure * (0.55 + 0.45 * penalty),
    escapedFront,
    logZh: `采取「${tactic.zh}」，${escapedFront ? '船队已驶出风浪最强的海域。' : '船队仍需等待锋面移过。'}`,
  };
}

export interface CrewHealthInput {
  readonly daysAtSea: number;
  readonly waterPct: number;
  readonly foodPct: number;
  readonly morale: number;
  /** Fraction of preventable harm treated, between 0 and 1. */
  readonly medicalRelief: number;
  readonly hazardKind: SeaHazardKind;
}

export interface CrewHealthAssessment {
  readonly scurvyRisk: number;
  readonly fatigueRisk: number;
  readonly crewSickDelta: number;
  readonly moralePenalty: number;
  readonly warningZh: string | null;
}

const FATIGUE_EXPOSURE: Record<SeaHazardKind, number> = {
  clear: 0, doldrums: 0.08, 'fog-bank': 0.08, squall: 0.2, 'storm-front': 0.35,
};

export function evaluateCrewHealthRisk(input: CrewHealthInput): CrewHealthAssessment {
  const prolonged = Math.max(0, input.daysAtSea - 14);
  const shortages = fraction((25 - Math.min(input.foodPct, input.waterPct)) / 25);
  const prolongedRisk = 0.91 * prolonged / (prolonged + 22);
  const relief = fraction(input.medicalRelief);
  const scurvyRisk = (1 - (1 - prolongedRisk) * (1 - 0.65 * shortages)) * (1 - 0.8 * relief);
  const fatigueRisk = fraction(Math.max(0, input.daysAtSea - 4) / 75 + shortages * 0.38
    + (1 - fraction(input.morale / 100)) * 0.3 + FATIGUE_EXPOSURE[input.hazardKind]);
  return {
    scurvyRisk, fatigueRisk,
    crewSickDelta: scurvyRisk * 4 + fatigueRisk * (1 - 0.65 * relief),
    moralePenalty: 5 * fatigueRisk + 3 * scurvyRisk,
    warningZh: scurvyRisk >= 0.28 ? '船员有坏血病征兆，尽快补充淡水与鲜食。'
      : fatigueRisk >= 0.35 ? '船员疲劳，宜寻找补给地休整。' : null,
  };
}

const COASTAL_FORAGE_RADIUS_NM = 24;

export interface CoastalForageCheck {
  readonly eligible: boolean;
  readonly reasonZh: string;
  readonly nearestLandNm: number | null;
  readonly nearestLandCell: Cell | null;
}

function nearbyLand(world: World, at: LonLat): { cell: Cell; nm: number } | null {
  const [x, y] = cellOf(world, at);
  const { step, height, width } = world.grid;
  const latDegrees = COASTAL_FORAGE_RADIUS_NM / 59;
  const rows = Math.ceil(latDegrees / step) + 1;
  const limitingLatitude = Math.min(90, Math.abs(at[1]) + latDegrees);
  const columns = Math.min(Math.floor(width / 2), Math.ceil(latDegrees / (step * Math.cos(limitingLatitude * Math.PI / 180))) + 1);
  let nearest: { cell: Cell; nm: number } | null = null;
  for (let row = Math.max(0, y - rows); row <= Math.min(height - 1, y + rows); row++) {
    const firstColumn = columns * 2 >= width ? 0 : x - columns;
    const lastColumn = columns * 2 >= width ? width - 1 : x + columns;
    for (let column = firstColumn; column <= lastColumn; column++) {
      const cell: Cell = [wrap(column, width), row];
      const center = cellCenter(world.grid, cell);
      if (surfaceAt(world, center) !== 'land') continue;
      const nm = distanceNm(at, center);
      if (nm <= COASTAL_FORAGE_RADIUS_NM && (!nearest || nm < nearest.nm)) nearest = { cell, nm };
    }
  }
  return nearest;
}

export function canForageCoast(world: World, at: LonLat, clock: Clock, seed = 1): CoastalForageCheck {
  if (!passableAt(world, at, worldDate(clock))) {
    return { eligible: false, reasonZh: '采集须从可通航的海面出发。', nearestLandNm: null, nearestLandCell: null };
  }
  const land = nearbyLand(world, at);
  if (!land) return { eligible: false, reasonZh: '附近没有可登陆的海岸。', nearestLandNm: null, nearestLandCell: null };
  const condition = sampleSeaCondition(world, at, clock, seed);
  const eligible = condition.kind !== 'storm-front' || condition.severity < 0.75;
  return {
    eligible, reasonZh: eligible ? '可派小艇上岸采集淡水、鲜食和木料。' : '风浪过大，小艇无法安全靠岸。',
    nearestLandNm: land.nm, nearestLandCell: land.cell,
  };
}

export type CoastalForageHazard = 'none' | 'reef-scrape' | 'shore-skirmish';

export interface CoastalForageOutcome {
  readonly ok: boolean;
  readonly waterRestoredPct: number;
  readonly foodRestoredPct: number;
  readonly timberHullRepaired: number;
  readonly hoursSpent: number;
  readonly hazard: CoastalForageHazard;
  readonly logZh: string;
}

export function executeCoastalForage(input: {
  world: World; at: LonLat; clock: Clock; seed: number; scoutingScore: number; crewCount: number;
}): CoastalForageOutcome {
  const { world, at, clock, seed, scoutingScore, crewCount } = input;
  const check = canForageCoast(world, at, clock, seed);
  if (!check.eligible || !Number.isFinite(crewCount) || crewCount < 1) {
    return {
      ok: false, waterRestoredPct: 0, foodRestoredPct: 0, timberHullRepaired: 0, hoursSpent: 0,
      hazard: 'none', logZh: check.eligible ? '无人可派往岸上采集。' : check.reasonZh,
    };
  }
  const [x, y] = check.nearestLandCell!;
  const roll = hashInts(seed, x, y, absoluteDay(clock), 44);
  const scouting = fraction(scoutingScore / 100);
  const crew = Math.min(25, Math.floor(crewCount));
  const risk = 0.24 - 0.2 * scouting;
  const hazard: CoastalForageHazard = roll / 2 ** 32 >= risk ? 'none' : roll % 2 === 0 ? 'reef-scrape' : 'shore-skirmish';
  const yieldFactor = hazard === 'none' ? 1 : 0.72;
  const hazardLog = hazard === 'reef-scrape' ? '小艇擦上暗礁，丢失部分收获。'
    : hazard === 'shore-skirmish' ? '岸上突发冲突，采集队提前返回。' : '采集队平安返回船上。';
  return {
    ok: true,
    waterRestoredPct: Math.round(yieldFactor * (12 + ((roll >>> 8) % 9) + crew * 0.55 + scouting * 8)),
    foodRestoredPct: Math.round(yieldFactor * (6 + ((roll >>> 16) % 8) + crew * 0.25 + scouting * 5)),
    timberHullRepaired: Math.round(yieldFactor * (3 + ((roll >>> 24) % 5) + scouting * 4)),
    hoursSpent: 3 + Math.floor(check.nearestLandNm! / 8) + Number(hazard !== 'none'),
    hazard, logZh: hazardLog,
  };
}
