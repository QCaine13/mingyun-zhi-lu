import { depthAt, distanceNm, type Cell, type LonLat, type World } from '../world/index.ts';
import { AI_FLEET_PORT_IDS, type AiFleetCargo, type AiFleetSimulation } from './aiFleets.ts';
import { absoluteDay, MINUTES_PER_DAY, worldDate, type Clock } from './calendar.ts';
import { canForageCoast, sampleSeaCondition, type SeaCondition, type StormAction } from './hazards.ts';
import { cellOf, passableAt } from './nav.ts';
import { portsAt } from './ports.ts';
import { angleDiff } from './speed.ts';
import { hashInts } from './variation.ts';

export type SeaEncounterKind = 'hail-merchant' | 'pirate-ambush' | 'storm-front' | 'floating-clue' | 'coastal-forage';
export type EncounterDifficultyPreset = 'voyager' | 'captain';

export interface EncounterTracker {
  readonly lastGlobalHour: number;
  readonly lastByKindHour: Readonly<Partial<Record<SeaEncounterKind, number>>>;
  readonly cooldownUntilBySourceId: Readonly<Record<string, number>>;
  readonly consumedClueIds: readonly string[];
}

interface OfferBase {
  readonly sourceId: string;
  readonly priority: number;
}

export type SeaEncounterOffer = OfferBase & (
  | {
    readonly kind: 'hail-merchant';
    readonly fleetId: string;
    readonly distanceNm: number;
    readonly targetPortId: string;
    readonly carryingGoods: readonly AiFleetCargo[];
  }
  | {
    readonly kind: 'pirate-ambush';
    readonly fleetId: string;
    readonly distanceNm: number;
    readonly enemyShipCount: number;
    readonly enemyPowerScore: number;
    readonly rewardMultiplier: number;
    readonly canOutrun: boolean;
    readonly recommendedAction: 'outrun' | 'engage' | 'disengage';
  }
  | {
    readonly kind: 'storm-front';
    readonly condition: SeaCondition;
    /** Difficulty adjustment for exposure in the tactical encounter. */
    readonly exposureMultiplier: number;
    readonly recommendedAction: StormAction;
  }
  | {
    readonly kind: 'floating-clue';
    readonly clueId: string;
    readonly hintZh: string;
    readonly chartPoints: number;
  }
  | {
    readonly kind: 'coastal-forage';
    readonly nearestLandNm: number;
    readonly nearestLandCell: Cell;
    readonly reasonZh: string;
  }
);

export interface EvaluateEncountersInput {
  readonly world: World;
  readonly clock: Clock;
  readonly seed: number;
  readonly position: LonLat;
  readonly headingDeg: number;
  readonly speedKn: number;
  readonly fleetPowerScore: number;
  readonly seamanshipScore: number;
  readonly scoutingScore: number;
  readonly inPortApproachZone?: boolean;
  readonly preset?: EncounterDifficultyPreset;
  readonly fleets: AiFleetSimulation;
  readonly tracker: EncounterTracker;
}

const GLOBAL_COOLDOWN_HOURS = 4;
const KIND_COOLDOWN_HOURS: Record<SeaEncounterKind, number> = {
  'hail-merchant': 12, 'pirate-ambush': 24, 'storm-front': 18, 'floating-clue': 24, 'coastal-forage': 18,
};
const SOURCE_COOLDOWN_HOURS: Record<SeaEncounterKind, number> = {
  'hail-merchant': 36, 'pirate-ambush': 48, 'storm-front': 24, 'floating-clue': 72, 'coastal-forage': 48,
};
const FORMAL_PORTS = new Set<string>(AI_FLEET_PORT_IDS);

export function createEncounterTracker(): EncounterTracker {
  return { lastGlobalHour: Number.MIN_SAFE_INTEGER, lastByKindHour: {}, cooldownUntilBySourceId: {}, consumedClueIds: [] };
}

function absoluteHour(clock: Clock): number {
  return absoluteDay(clock) * 24 + (clock.minute % MINUTES_PER_DAY) / 60;
}

function sourceCooldown(tracker: EncounterTracker, id: string): number {
  return Object.hasOwn(tracker.cooldownUntilBySourceId, id) ? tracker.cooldownUntilBySourceId[id] : -Infinity;
}

function recordOffer(tracker: EncounterTracker, offer: SeaEncounterOffer, hour: number, cooldownHours: number): EncounterTracker {
  const activeCooldowns = Object.fromEntries(Object.entries(tracker.cooldownUntilBySourceId).filter(([, until]) => until > hour));
  const until = Math.max(sourceCooldown(tracker, offer.sourceId), hour + cooldownHours);
  return {
    ...tracker,
    lastGlobalHour: Math.max(tracker.lastGlobalHour, hour),
    lastByKindHour: { ...tracker.lastByKindHour, [offer.kind]: Math.max(tracker.lastByKindHour[offer.kind] ?? -Infinity, hour) },
    cooldownUntilBySourceId: { ...activeCooldowns, [offer.sourceId]: until },
  };
}

function stormRecommendation(input: EvaluateEncountersInput, condition: SeaCondition): StormAction {
  const windAngle = condition.windFromDeg === null ? 90 : Math.abs(angleDiff(input.headingDeg, condition.windFromDeg));
  if (windAngle >= 115 && input.speedKn >= 2) return 'run-before-wind';
  if (windAngle >= 35 && input.seamanshipScore >= 55 && condition.severity < 0.85) return 'tack-into-wind';
  return 'brace-furl';
}

function ambushChance(distance: number, range: number, captain: boolean): number {
  if (distance <= (captain ? 12 : 8)) return 1;
  const proximity = Math.max(0, 1 - distance / range);
  return (captain ? 0.34 : 0.19) + proximity * (captain ? 0.66 : 0.7);
}

const CLUE_HINTS = [
  '漂流瓶里夹着一张发黄的航路字条。',
  '破木匣中藏着一角标有浅滩的旧海图。',
  '浮木上系着一块绘有陆标的薄木板。',
] as const;

function floatingClue(
  input: EvaluateEncountersInput, cell: Cell, nearTraffic: boolean,
): Extract<SeaEncounterOffer, { kind: 'floating-clue' }> | null {
  if (input.scoutingScore < 24) return null;
  const depth = depthAt(input.world, input.position);
  if (!nearTraffic && depth !== 'deep-water' && depth !== 'abyss') return null;
  const [x, y] = cell;
  const period = Math.floor(absoluteDay(input.clock) / 3);
  const clueId = `clue:${x}:${y}:${period}`;
  if (input.tracker.consumedClueIds.includes(clueId)) return null;
  const roll = hashInts(input.seed, 73, x, y, period);
  const chance = 0.035 + Math.min(100, input.scoutingScore) * 0.0013;
  if (roll / 2 ** 32 >= chance) return null;
  return {
    kind: 'floating-clue', sourceId: clueId, clueId, priority: 35,
    hintZh: CLUE_HINTS[(roll >>> 8) % CLUE_HINTS.length], chartPoints: 1 + ((roll >>> 16) % 3),
  };
}

/** Issue at most one offer per evaluation. Issuing the offer reserves its cooldown immediately. */
export function evaluateSeaEncounters(input: EvaluateEncountersInput): { offers: SeaEncounterOffer[]; tracker: EncounterTracker } {
  const { world, clock, position, tracker } = input;
  const hour = absoluteHour(clock);
  if (hour - tracker.lastGlobalHour < GLOBAL_COOLDOWN_HOURS || !passableAt(world, position, worldDate(clock))) {
    return { offers: [], tracker };
  }
  const allowed = (kind: SeaEncounterKind, sourceId?: string) =>
    hour - (tracker.lastByKindHour[kind] ?? -Infinity) >= KIND_COOLDOWN_HOURS[kind]
    && (sourceId === undefined || hour >= sourceCooldown(tracker, sourceId));
  const cell = cellOf(world, position);
  const inHarbor = input.inPortApproachZone || portsAt(world, cell).approach.some((id) => FORMAL_PORTS.has(id));
  const captain = input.preset === 'captain';
  const candidates: SeaEncounterOffer[] = [];
  let nearTraffic = false;

  for (const fleet of input.fleets.fleets) {
    if (fleet.status !== 'sailing') continue;
    const nm = distanceNm(position, fleet.position);
    if (fleet.role !== 'corsair-raider') {
      nearTraffic ||= nm <= 42;
      if (nm <= 28 && allowed('hail-merchant', fleet.id)) {
        candidates.push({
          kind: 'hail-merchant', sourceId: fleet.id, fleetId: fleet.id, priority: 49 - nm / 28,
          distanceNm: nm, targetPortId: fleet.routePortIds[(fleet.legIndex + 1) % fleet.routePortIds.length],
          carryingGoods: fleet.cargo.map((item) => ({ ...item })),
        });
      }
      continue;
    }

    const range = captain ? 26 : 22;
    if (inHarbor || nm > range || !allowed('pirate-ambush', fleet.id)) continue;
    const pirateCell = cellOf(world, fleet.position);
    const roll = hashInts(input.seed, 71, ...pirateCell, Math.floor(hour / 6), fleet.shipCount) / 2 ** 32;
    if (roll >= ambushChance(nm, range, captain)) continue;
    const enemyPowerScore = Math.round(fleet.powerScore * (captain ? 1.27 : 0.9));
    const canOutrun = input.speedKn >= Math.max(2.5, fleet.speedKn) + (captain ? 0.75 : 0.25);
    candidates.push({
      kind: 'pirate-ambush', sourceId: fleet.id, fleetId: fleet.id, priority: 86 - nm / range,
      distanceNm: nm, enemyShipCount: fleet.shipCount, enemyPowerScore, rewardMultiplier: captain ? 1.55 : 1,
      canOutrun, recommendedAction: canOutrun ? 'outrun' : input.fleetPowerScore >= enemyPowerScore ? 'engage' : 'disengage',
    });
  }

  if (allowed('storm-front')) {
    const condition = sampleSeaCondition(world, position, clock, input.seed);
    if ((condition.kind === 'storm-front' || condition.kind === 'squall') && condition.severity >= 0.45) {
      const [x, y] = cell;
      const sourceId = `storm:${Math.floor(x / 12)}:${Math.floor(y / 12)}`;
      if (allowed('storm-front', sourceId)) {
        const exposureMultiplier = captain ? 1 : 0.88;
        candidates.push({
          kind: 'storm-front', sourceId, condition, exposureMultiplier, priority: 72 + condition.severity * 20,
          recommendedAction: stormRecommendation(input, condition),
        });
      }
    }
  }

  if (candidates.length === 0 && allowed('floating-clue')) {
    const clue = floatingClue(input, cell, nearTraffic);
    if (clue && allowed('floating-clue', clue.sourceId)) candidates.push(clue);
  }
  if (candidates.length === 0 && allowed('coastal-forage')) {
    const check = canForageCoast(world, position, clock, input.seed);
    if (check.eligible && check.nearestLandCell !== null && check.nearestLandNm !== null) {
      const [x, y] = check.nearestLandCell;
      const sourceId = `forage:${Math.floor(x / 4)}:${Math.floor(y / 4)}`;
      if (allowed('coastal-forage', sourceId)) {
        candidates.push({
          kind: 'coastal-forage', sourceId, priority: 20, nearestLandNm: check.nearestLandNm,
          nearestLandCell: check.nearestLandCell, reasonZh: check.reasonZh,
        });
      }
    }
  }

  const [offer] = candidates.sort((a, b) => b.priority - a.priority || (a.sourceId < b.sourceId ? -1 : a.sourceId > b.sourceId ? 1 : 0));
  if (!offer) return { offers: [], tracker };
  return { offers: [offer], tracker: recordOffer(tracker, offer, hour, SOURCE_COOLDOWN_HOURS[offer.kind]) };
}

export function markEncounterResolved(
  tracker: EncounterTracker, offer: SeaEncounterOffer, clock: Clock, cooldownHours?: number,
): EncounterTracker {
  const cooldown = cooldownHours !== undefined && Number.isFinite(cooldownHours)
    ? Math.max(0, cooldownHours) : SOURCE_COOLDOWN_HOURS[offer.kind];
  const updated = recordOffer(tracker, offer, absoluteHour(clock), cooldown);
  if (offer.kind !== 'floating-clue' || tracker.consumedClueIds.includes(offer.clueId)) return updated;
  return { ...updated, consumedClueIds: [...tracker.consumedClueIds, offer.clueId] };
}
