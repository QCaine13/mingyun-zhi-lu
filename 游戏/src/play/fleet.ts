import type { ShipKind } from '../sail/config.ts';
import { SHIP_SPECS } from './catalog.ts';
import { isFullCaptain, PLAYER_OFFICER_ID } from './officers.ts';
import type { PlayShipState, PlayState } from './playerState.ts';
import { getPortDevelopment, isPlayablePort } from './ports.ts';
import { reducePlay, type PlayReduction } from './reducer.ts';

export type ShipBlueprintId = 'caravel' | 'flute' | 'caravela-redonda' | 'carrack' | 'galleon';
export type ShipMaterialId = 'pine' | 'beech' | 'oak' | 'copper';

interface ShipBlueprint {
  zh: string;
  visualKind: ShipKind;
  requiredIndustry: number;
  price: number;
  capacity: number;
  speedKnots: number;
  minCrew: number;
  maxCrew: number;
  maxHull: number;
  gunSlots: number;
  maxGunSlots: number;
  draftMeters: number;
  refitReserve: number;
  monthlyMaintenance: number;
}

export const SHIP_BLUEPRINTS: Readonly<Record<ShipBlueprintId, ShipBlueprint>> = {
  caravel: {
    ...SHIP_SPECS.caravel, visualKind: 'caravel', requiredIndustry: 0, speedKnots: 6, gunSlots: 4,
    maxGunSlots: 10, draftMeters: 2, refitReserve: 40, monthlyMaintenance: 24,
  },
  flute: {
    zh: '福禄特商船', visualKind: 'carrack', requiredIndustry: 150, price: 6500, capacity: 140, speedKnots: 5.3,
    minCrew: 12, maxCrew: 42, maxHull: 110, gunSlots: 4, maxGunSlots: 12,
    draftMeters: 3, refitReserve: 55, monthlyMaintenance: 35,
  },
  'caravela-redonda': {
    zh: '圆帆卡拉维尔', visualKind: 'caravel', requiredIndustry: 300, price: 9000, capacity: 120, speedKnots: 6.5,
    minCrew: 15, maxCrew: 55, maxHull: 135, gunSlots: 8, maxGunSlots: 18,
    draftMeters: 2.5, refitReserve: 50, monthlyMaintenance: 45,
  },
  carrack: {
    ...SHIP_SPECS.carrack, visualKind: 'carrack', requiredIndustry: 450, speedKnots: 5.8, gunSlots: 12,
    maxGunSlots: 24, draftMeters: 4.5, refitReserve: 65, monthlyMaintenance: 60,
  },
  galleon: {
    zh: '盖伦重装帆船', visualKind: 'carrack', requiredIndustry: 700, price: 22000, capacity: 200, speedKnots: 6.3,
    minCrew: 25, maxCrew: 90, maxHull: 220, gunSlots: 20, maxGunSlots: 36,
    draftMeters: 5, refitReserve: 75, monthlyMaintenance: 90,
  },
};

interface ShipMaterial {
  requiredIndustry: number;
  hullMultiplier: number;
  priceMultiplier: number;
  maintenanceMultiplier: number;
}

export const SHIP_MATERIALS: Readonly<Record<ShipMaterialId, ShipMaterial>> = {
  pine: { requiredIndustry: 0, hullMultiplier: 1, priceMultiplier: 1, maintenanceMultiplier: 1 },
  beech: { requiredIndustry: 200, hullMultiplier: 1.1, priceMultiplier: 1.15, maintenanceMultiplier: 1.1 },
  oak: { requiredIndustry: 450, hullMultiplier: 1.25, priceMultiplier: 1.35, maintenanceMultiplier: 1.2 },
  copper: { requiredIndustry: 750, hullMultiplier: 1.4, priceMultiplier: 1.65, maintenanceMultiplier: 1.35 },
};

export interface ShipRefit {
  cargoHold: number;
  gunSlots: number;
  crewBerths: number;
}

export interface FleetShipState extends PlayShipState {
  id: string;
  blueprintId: ShipBlueprintId;
  materialId: ShipMaterialId;
  captainId: string;
  refit: ShipRefit;
}

export const FLAGSHIP_ID = 'ship-1';
const GUN_VOLUME = 4;

export function getRefitVolume(refit: ShipRefit): number {
  return refit.cargoHold + GUN_VOLUME * refit.gunSlots + refit.crewBerths;
}

export function getShipRefitLimits(blueprintId: ShipBlueprintId, industry: number) {
  const spec = SHIP_BLUEPRINTS[blueprintId];
  const workshop = Math.floor(industry / 250);
  return {
    volume: spec.capacity + spec.maxCrew + GUN_VOLUME * spec.gunSlots + spec.refitReserve,
    cargoHold: { min: Math.floor(spec.capacity / 2), max: spec.capacity + 40 + 10 * workshop },
    gunSlots: { min: 0, max: Math.min(spec.maxGunSlots, spec.gunSlots + 4 * workshop) },
    crewBerths: { min: spec.minCrew, max: spec.maxCrew + 5 * workshop },
  };
}

export function getShipyardOptions(state: PlayState, portId: string) {
  if (!isPlayablePort(portId)) return null;
  const { industry } = getPortDevelopment(state, portId);
  return {
    blueprints: (Object.keys(SHIP_BLUEPRINTS) as ShipBlueprintId[]).filter((id) => SHIP_BLUEPRINTS[id].requiredIndustry <= industry),
    materials: (Object.keys(SHIP_MATERIALS) as ShipMaterialId[]).filter((id) => SHIP_MATERIALS[id].requiredIndustry <= industry),
    maxGunCaliber: industry >= 750 ? 24 : industry >= 500 ? 18 : industry >= 250 ? 12 : 6,
  };
}

export function getFleetBuildPrice(blueprintId: ShipBlueprintId, materialId: ShipMaterialId): number {
  return Math.round(SHIP_BLUEPRINTS[blueprintId].price * SHIP_MATERIALS[materialId].priceMultiplier);
}

export function getShipMaintenance(ship: FleetShipState): number {
  return Math.round(SHIP_BLUEPRINTS[ship.blueprintId].monthlyMaintenance * SHIP_MATERIALS[ship.materialId].maintenanceMultiplier);
}

export function shipHoldCapacity(ship: PlayShipState): number {
  return (ship.baseCapacity ?? SHIP_SPECS[ship.kind].capacity) + ship.holdBonus;
}

export function occupiedHold(ship: PlayShipState): number {
  const cargo = Object.values(ship.cargo).reduce((total, n) => total + Math.max(0, n), 0);
  return cargo + Math.round((Math.max(0, ship.food) + Math.max(0, ship.water)) * 100) / 100;
}

export function createFlagship(ship: PlayShipState): FleetShipState {
  return {
    ...ship, cargo: { ...ship.cargo },
    id: FLAGSHIP_ID, blueprintId: ship.kind, materialId: 'pine', captainId: PLAYER_OFFICER_ID,
    refit: { cargoHold: shipHoldCapacity(ship), gunSlots: SHIP_BLUEPRINTS[ship.kind].gunSlots, crewBerths: ship.maxCrew },
  };
}

/** The legacy flagship drives both representations, including saves pulled from a Wave 2 controller. */
export function syncFlagship(state: PlayState): void {
  const index = state.fleet.findIndex(({ id }) => id === state.flagshipId);
  const flagship = state.fleet[index];
  if (!flagship) return;
  state.fleet[index] = {
    ...flagship, ...state.ship, cargo: { ...state.ship.cargo },
    refit: { ...flagship.refit, cargoHold: shipHoldCapacity(state.ship), crewBerths: state.ship.maxCrew },
  };
  if (state.ship.baseCapacity === undefined) delete state.fleet[index].baseCapacity;
}

function availableCaptain(state: PlayState, captainId: string, fullCaptain: boolean): boolean {
  if (!Object.hasOwn(state.officers, captainId)) return false;
  const officer = state.officers[captainId];
  return officer.assignedShipId === null && officer.assignedRole === null && (!fullCaptain || isFullCaptain(officer));
}

function captainBlocker(state: PlayState, captainId: string): string | undefined {
  if (state.fleet.length >= state.rank) return '已达当前爵位的舰队编制上限';
  if (!availableCaptain(state, captainId, state.fleet.length >= 6)) return '需要空闲且具备相应资历的具名船长';
}

function commissionShip(
  state: PlayState, blueprintId: ShipBlueprintId, materialId: ShipMaterialId, captainId: string,
  crew: number, hull: number, name: string, stockProvisions: boolean,
): void {
  const spec = SHIP_BLUEPRINTS[blueprintId];
  const supplies = stockProvisions ? Math.ceil(crew / 10) * 7 : 0;
  const id = `ship-${state.nextShipNumber++}`;
  state.fleet.push({
    id, name, captainId, blueprintId, materialId, kind: spec.visualKind, crew, hull,
    maxHull: Math.round(spec.maxHull * SHIP_MATERIALS[materialId].hullMultiplier),
    minCrew: spec.minCrew, maxCrew: spec.maxCrew, baseCapacity: spec.capacity,
    holdBonus: 0, food: supplies, water: supplies, cargo: {},
    refit: { cargoHold: spec.capacity, gunSlots: spec.gunSlots, crewBerths: spec.maxCrew },
  });
  state.officers[captainId].assignedShipId = id;
  state.officers[captainId].assignedRole = 'captain';
}

export function buildFleetShip(
  state: PlayState, portId: string, blueprintId: ShipBlueprintId, materialId: ShipMaterialId, captainId: string, currentDay: number,
): PlayReduction {
  const reason = captainBlocker(state, captainId);
  if (reason) return { ok: false, reason };
  const yard = getShipyardOptions(state, portId);
  if (!yard?.blueprints.includes(blueprintId) || !yard.materials.includes(materialId)) {
    return { ok: false, reason: '港口工业度不足，或船型、船材无效' };
  }
  const price = getFleetBuildPrice(blueprintId, materialId);
  if (state.gold < price) return { ok: false, reason: '建造资金不足' };
  const spec = SHIP_BLUEPRINTS[blueprintId];
  return reducePlay(state, `建造「${spec.zh}」（-${price} 金）。`, (next) => {
    next.gold -= price;
    commissionShip(next, blueprintId, materialId, captainId, spec.minCrew,
      Math.round(spec.maxHull * SHIP_MATERIALS[materialId].hullMultiplier), spec.zh, true);
  }, currentDay);
}

export interface PrizeShipSpec {
  blueprintId: ShipBlueprintId;
  materialId: ShipMaterialId;
  crew: number;
  hull: number;
  name?: string;
}

export function capturePrizeShip(state: PlayState, prize: PrizeShipSpec, captainId: string, currentDay: number): PlayReduction {
  const reason = captainBlocker(state, captainId);
  if (reason) return { ok: false, reason };
  if (!Object.hasOwn(SHIP_BLUEPRINTS, prize.blueprintId) || !Object.hasOwn(SHIP_MATERIALS, prize.materialId)) {
    return { ok: false, reason: '未知俘获船型或船材' };
  }
  const spec = SHIP_BLUEPRINTS[prize.blueprintId];
  const maxHull = Math.round(spec.maxHull * SHIP_MATERIALS[prize.materialId].hullMultiplier);
  if (!Number.isSafeInteger(prize.crew) || prize.crew < spec.minCrew || prize.crew > spec.maxCrew
    || !Number.isSafeInteger(prize.hull) || prize.hull < 1 || prize.hull > maxHull) {
    return { ok: false, reason: '俘获船水手或耐久不符合接管条件' };
  }
  const name = prize.name?.trim() || spec.zh;
  return reducePlay(state, `俘获「${name}」并编入舰队。`, (next) => {
    commissionShip(next, prize.blueprintId, prize.materialId, captainId, prize.crew, prize.hull, name, false);
  }, currentDay);
}

function isConvoyShip(state: PlayState, shipId: string): boolean {
  return state.autonomousConvoys.some((route) => route.shipId === shipId);
}

export function assignShipCaptain(state: PlayState, shipId: string, officerId: string): PlayReduction {
  const ship = state.fleet.find(({ id }) => id === shipId);
  if (!ship || shipId === state.flagshipId || isConvoyShip(state, shipId)) {
    return { ok: false, reason: '该舰无法更换船长' };
  }
  const current = state.officers[ship.captainId];
  if (!availableCaptain(state, officerId, isFullCaptain(current) && state.fleet.length >= 7)) {
    return { ok: false, reason: '该航海士当前无法担任船长' };
  }
  return reducePlay(state, `${state.officers[officerId].zh}出任「${ship.name}」船长。`, (next) => {
    const retired = next.officers[ship.captainId];
    retired.assignedShipId = null;
    retired.assignedRole = null;
    next.officers[officerId].assignedShipId = shipId;
    next.officers[officerId].assignedRole = 'captain';
    next.fleet.find(({ id }) => id === shipId)!.captainId = officerId;
  });
}

export function retireFleetShip(state: PlayState, shipId: string, currentDay: number): PlayReduction {
  const ship = state.fleet.find(({ id }) => id === shipId);
  if (!ship || shipId === state.flagshipId || isConvoyShip(state, shipId)) {
    return { ok: false, reason: '该舰无法退役' };
  }
  if (Object.values(ship.cargo).some((quantity) => quantity > 0)) return { ok: false, reason: '请先卸掉退役舰船的货物' };
  return reducePlay(state, `「${ship.name}」退出舰队。`, (next) => {
    next.fleet = next.fleet.filter(({ id }) => id !== shipId);
    for (const officer of Object.values(next.officers)) {
      if (officer.assignedShipId === shipId) {
        officer.assignedShipId = null;
        officer.assignedRole = null;
      }
    }
  }, currentDay);
}

export function refitFleetShip(state: PlayState, shipId: string, refit: ShipRefit, currentDay: number): PlayReduction {
  const existing = state.fleet.find(({ id }) => id === shipId);
  if (!existing || isConvoyShip(state, shipId) || !state.currentPortId) {
    return { ok: false, reason: '该舰当前无法改舱' };
  }
  const limits = getShipRefitLimits(existing.blueprintId, getPortDevelopment(state, state.currentPortId).industry);
  const axes = ['cargoHold', 'gunSlots', 'crewBerths'] as const;
  if (axes.some((key) => !Number.isSafeInteger(refit[key]) || refit[key] < limits[key].min || refit[key] > limits[key].max)
    || getRefitVolume(refit) > limits.volume) {
    return { ok: false, reason: '改舱超出分项上限或总容积' };
  }
  const ship = shipId === state.flagshipId ? state.ship : existing;
  if (refit.cargoHold < occupiedHold(ship) || refit.crewBerths < ship.crew) {
    return { ok: false, reason: '改舱容量不足以容纳现有货物、水粮或船员' };
  }
  return reducePlay(state, `「${ship.name}」完成改舱。`, (next) => {
    const target = next.fleet.find(({ id }) => id === shipId)!;
    target.refit = { cargoHold: refit.cargoHold, gunSlots: refit.gunSlots, crewBerths: refit.crewBerths };
    target.maxCrew = refit.crewBerths;
    target.holdBonus = refit.cargoHold - (target.baseCapacity ?? SHIP_SPECS[target.kind].capacity);
    if (shipId === state.flagshipId) {
      next.ship.maxCrew = target.maxCrew;
      next.ship.holdBonus = target.holdBonus;
      syncFlagship(next);
    }
  }, currentDay);
}
