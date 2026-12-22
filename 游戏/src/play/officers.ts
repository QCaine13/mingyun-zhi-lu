import type { PlayState } from './playerState.ts';
import { reducePlay, type PlayReduction } from './reducer.ts';

export type OfficerRole = 'captain' | 'first-mate' | 'navigator' | 'accountant' | 'surgeon' | 'gunner' | 'scholar';
export type OfficerSkills = Record<'sailing' | 'commerce' | 'combat' | 'lore', number>;
export type EquipmentSlot = 'weapon' | 'armor' | 'instrument';

interface EquipmentItem {
  slot: EquipmentSlot;
  bonus: Partial<OfficerSkills>;
  medicalRelief?: number;
}

export const OFFICER_EQUIPMENT = {
  'cutlass': { slot: 'weapon', bonus: { combat: 8 } },
  'leather-armor': { slot: 'armor', bonus: { combat: 5 } },
  'compass': { slot: 'instrument', bonus: { sailing: 8 } },
  'spyglass': { slot: 'instrument', bonus: { sailing: 12 } },
  'herbal-kit': { slot: 'instrument', bonus: { lore: 6 }, medicalRelief: 2 },
  'lucky-charm': { slot: 'instrument', bonus: { commerce: 5, lore: 5 } },
} as const satisfies Record<string, EquipmentItem>;

export type EquipmentId = keyof typeof OFFICER_EQUIPMENT;

interface OfficerDefinition {
  zh: string;
  originPort: string;
  recommendedRole: OfficerRole;
  skills: OfficerSkills;
  monthlySalary: number;
  traitId: string;
}

export const CORE_OFFICERS = {
  'mate-inacio': {
    zh: '伊纳西奥', originPort: 'lisbon', recommendedRole: 'first-mate',
    skills: { sailing: 34, commerce: 14, combat: 22, lore: 10 }, monthlySalary: 28, traitId: 'tagus-helmsman',
  },
  'mate-beatriz': {
    zh: '碧翠丝', originPort: 'lagos', recommendedRole: 'navigator',
    skills: { sailing: 39, commerce: 12, combat: 11, lore: 26 }, monthlySalary: 30, traitId: 'celestial-cartographer',
  },
  'mate-yusuf': {
    zh: '优素福', originPort: 'ceuta', recommendedRole: 'accountant',
    skills: { sailing: 21, commerce: 42, combat: 10, lore: 16 }, monthlySalary: 32, traitId: 'cross-sea-accountant',
  },
  'mate-helena': {
    zh: '海伦娜', originPort: 'funchal', recommendedRole: 'surgeon',
    skills: { sailing: 17, commerce: 13, combat: 10, lore: 40 }, monthlySalary: 30, traitId: 'herbal-physician',
  },
  'mate-rodrigo': {
    zh: '罗德里戈', originPort: 'cadiz', recommendedRole: 'gunner',
    skills: { sailing: 22, commerce: 9, combat: 42, lore: 11 }, monthlySalary: 34, traitId: 'escort-veteran',
  },
  'mate-tariq': {
    zh: '塔里克', originPort: 'safi', recommendedRole: 'scholar',
    skills: { sailing: 19, commerce: 18, combat: 9, lore: 43 }, monthlySalary: 32, traitId: 'antiquities-linguist',
  },
} as const satisfies Record<string, OfficerDefinition>;

export type CoreOfficerId = keyof typeof CORE_OFFICERS;
export const DUKE_CAPTAIN_ID = 'captain-leonor';
export const PLAYER_OFFICER_ID = 'qsir';

const DUKE_CAPTAIN: OfficerDefinition = {
  zh: '莱昂诺尔', originPort: 'lisbon', recommendedRole: 'captain',
  skills: { sailing: 44, commerce: 33, combat: 27, lore: 19 }, monthlySalary: 45, traitId: 'chartered-captain',
};

export interface OfficerState extends OfficerDefinition {
  id: string;
  level: number;
  xp: number;
  loyalty: number;
  assignedShipId: string | null;
  assignedRole: OfficerRole | null;
  equipment: Partial<Record<EquipmentSlot, EquipmentId>>;
}

function makeOfficer(id: string, def: OfficerDefinition): OfficerState {
  return {
    ...def, skills: { ...def.skills }, id, level: 1, xp: 0, loyalty: 70,
    assignedShipId: null, assignedRole: null, equipment: {},
  };
}

export function createPlayerProfile(flagshipId: string, originPort: string): OfficerState {
  return {
    ...makeOfficer(PLAYER_OFFICER_ID, {
      zh: 'Qsir', originPort, recommendedRole: 'captain', skills: { sailing: 25, commerce: 20, combat: 20, lore: 20 },
      monthlySalary: 0, traitId: 'expedition-leader',
    }),
    loyalty: 100, assignedShipId: flagshipId, assignedRole: 'captain',
  };
}

export function recruitOfficer(state: PlayState, officerId: string, portId: string, currentDay: number): PlayReduction {
  const def = Object.hasOwn(CORE_OFFICERS, officerId) ? CORE_OFFICERS[officerId as CoreOfficerId]
    : officerId === DUKE_CAPTAIN_ID && state.rank === 8 ? { ...DUKE_CAPTAIN, originPort: state.homePortId } : undefined;
  if (!def || def.originPort !== portId) return { ok: false, reason: '该航海士当前无法在此港招募' };
  if (Object.hasOwn(state.officers, officerId)) return { ok: false, reason: '该航海士已经入队' };
  return reducePlay(state, `${def.zh}加入舰队。`, (next) => {
    const officer = makeOfficer(officerId, def);
    if (officerId === DUKE_CAPTAIN_ID) {
      officer.level = 3;
      officer.xp = 200;
    }
    next.officers[officerId] = officer;
  }, currentDay);
}

const POSTS = new Set<OfficerRole>(['first-mate', 'navigator', 'accountant', 'surgeon', 'gunner', 'scholar']);

export function assignOfficerPost(
  state: PlayState, officerId: string, shipId: string | null, role: OfficerRole | null,
): PlayReduction {
  const officer = getOfficer(state, officerId);
  if (!officer || officer.assignedRole === 'captain') return { ok: false, reason: '请通过舰船指派入口调动船长' };
  if (role !== null) {
    if (!POSTS.has(role) || !state.fleet.some((ship) => ship.id === shipId)) return { ok: false, reason: '未知舰船或岗位' };
    if (Object.values(state.officers).some((other) =>
      other.id !== officerId && other.assignedShipId === shipId && other.assignedRole === role,
    )) return { ok: false, reason: '该舰船岗位已有航海士' };
  }
  return reducePlay(state, `${officer.zh}的岗位已更新。`, (next) => {
    next.officers[officerId].assignedRole = role;
    next.officers[officerId].assignedShipId = role === null ? null : shipId;
  });
}

export function getOfficer(state: PlayState, officerId: string): OfficerState | undefined {
  if (officerId === state.playerProfile.id) return state.playerProfile;
  return Object.hasOwn(state.officers, officerId) ? state.officers[officerId] : undefined;
}

export function isFullCaptain(officer: OfficerState): boolean {
  return officer.level >= 3;
}

export function grantOfficerXp(state: PlayState, officerId: string, amount: number): PlayReduction {
  const officer = getOfficer(state, officerId);
  if (!officer || !Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(officer.xp + amount)) {
    return { ok: false, reason: '无效的航海士经验奖励' };
  }
  return reducePlay(state, `${officer.zh}获得 ${amount} 经验。`, (next) => {
    const trained = getOfficer(next, officerId)!;
    trained.xp += amount;
    trained.level = Math.min(20, 1 + Math.floor(trained.xp / 100));
  });
}

export function equipItem(state: PlayState, officerId: string, slot: EquipmentSlot, itemId: EquipmentId | null): PlayReduction {
  const officer = getOfficer(state, officerId);
  if (!officer || !['weapon', 'armor', 'instrument'].includes(slot)
    || (itemId !== null && (!Object.hasOwn(OFFICER_EQUIPMENT, itemId) || OFFICER_EQUIPMENT[itemId].slot !== slot))) {
    return { ok: false, reason: '装备与位置不匹配' };
  }
  return reducePlay(state, `${officer.zh}的装备已更新。`, (next) => {
    const equipped = getOfficer(next, officerId)!.equipment;
    if (itemId === null) delete equipped[slot];
    else equipped[slot] = itemId;
  });
}

export function getEffectiveSkills(officer: OfficerState): OfficerSkills {
  const skills = { ...officer.skills };
  for (const skill of Object.keys(skills) as (keyof OfficerSkills)[]) {
    skills[skill] += (officer.level - 1) * 2;
    for (const id of Object.values(officer.equipment)) {
      const item: EquipmentItem = OFFICER_EQUIPMENT[id];
      skills[skill] += item.bonus[skill] ?? 0;
    }
    skills[skill] = Math.min(100, skills[skill]);
  }
  return skills;
}

export function getOfficerBonuses(state: PlayState, shipId = state.flagshipId) {
  let bargainRate = 0;
  let taxReliefRate = 0;
  let medicalRelief = 0;
  let chartingBonus = 0;
  let combatBonus = 0;
  for (const officer of [state.playerProfile, ...Object.values(state.officers)]) {
    if (officer.assignedShipId !== shipId || officer.assignedRole === null) continue;
    const skills = getEffectiveSkills(officer);
    const loyalty = officer.loyalty / 100;
    if (officer.assignedRole === 'accountant') {
      bargainRate = skills.commerce * loyalty * 0.0006;
      taxReliefRate = skills.commerce * loyalty * 0.0004;
    }
    if (officer.assignedRole === 'surgeon') medicalRelief += skills.lore * loyalty * 0.12;
    if (officer.assignedRole === 'navigator') chartingBonus += skills.sailing * loyalty * 0.005;
    if (['captain', 'first-mate', 'gunner'].includes(officer.assignedRole)) combatBonus += skills.combat * loyalty * 0.002;
    if (officer.equipment.instrument === 'herbal-kit') medicalRelief += OFFICER_EQUIPMENT['herbal-kit'].medicalRelief;
  }
  return { bargainRate, taxReliefRate, medicalRelief, chartingBonus, combatBonus };
}
