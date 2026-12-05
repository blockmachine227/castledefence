import mapRaw from '../data/map.json';
import mechanicMapRaw from '../data/mechanic_map.json';
import towersRaw from '../data/towers.json';
import heroesRaw from '../data/heroes.json';
import itemsRaw from '../data/items.json';
import enemiesRaw from '../data/enemies.json';
import wavesRaw from '../data/waves.json';
import type {
  ConsumableConfig,
  ConsumableId,
  EndlessScalingConfig,
  EnemyConfig,
  EquipmentConfig,
  EquipmentId,
  HeroConfig,
  HeroId,
  MapConfig,
  ReinforcementBranch,
  RogueliteCardConfig,
  TowerBaseType,
  TowerFamilyConfig,
  TowerSpecializationConfig,
  TowerSpecializationId,
  TowerTierStats,
  TowerTier,
} from '../types';

export const MAP_CONFIG: MapConfig = mapRaw as MapConfig;
export const MECHANIC_MAP_CONFIG: MapConfig = mechanicMapRaw as MapConfig;
export const MAP_LIST: MapConfig[] = [MAP_CONFIG, MECHANIC_MAP_CONFIG];
export const MAP_BY_ID: Record<string, MapConfig> = MAP_LIST.reduce(
  (acc, m) => {
    acc[m.id] = m;
    return acc;
  },
  {} as Record<string, MapConfig>,
);

export const TOWER_CONFIGS: Record<TowerBaseType, TowerFamilyConfig> =
  towersRaw as unknown as Record<TowerBaseType, TowerFamilyConfig>;

export const TOWER_LIST: TowerFamilyConfig[] = [
  TOWER_CONFIGS.barracks,
  TOWER_CONFIGS.archer,
  TOWER_CONFIGS.mage,
  TOWER_CONFIGS.artillery,
];

export const HERO_LIST: HeroConfig[] = heroesRaw as unknown as HeroConfig[];

export const HERO_MAP: Record<HeroId, HeroConfig> = HERO_LIST.reduce(
  (acc, hero) => {
    acc[hero.id] = hero;
    return acc;
  },
  {} as Record<HeroId, HeroConfig>,
);

export const SHOP_CONFIG = {
  randomEquipmentBoxCost: itemsRaw.shop?.randomEquipmentBoxCost ?? 220,
};

export interface ReinforcementTierConfig {
  level: 1 | 2 | 3;
  branch: ReinforcementBranch | null;
  name: string;
  shortLabel: string;
  icon: string;
  color: string;
  upgradeCost: number;
  cooldown: number;
  duration: number;
  count: number;
  hp: number;
  damage: number;
  armor: number;
  attackInterval: number;
  moveSpeed: number;
  canHitAir: boolean;
  rangedAttackRange: number;
  rangedDamage: number;
  critChance: number;
  critMultiplier: number;
  isPaladin: boolean;
  isArcherUnit: boolean;
  description: string;
}

export const REINFORCEMENT_CONFIG: {
  lv1: ReinforcementTierConfig;
  lv2: ReinforcementTierConfig;
  lv3Archer: ReinforcementTierConfig;
  lv3Tank: ReinforcementTierConfig;
} = {
  lv1: {
    level: 1,
    branch: null,
    name: '민병대 지원군 (Lv.1)',
    shortLabel: '지원군 Lv.1',
    icon: '📯',
    color: '#a78bfa',
    upgradeCost: 0,
    cooldown: 14,
    duration: 27,
    count: 2,
    hp: 180,
    damage: 18,
    armor: 0.2,
    attackInterval: 0.95,
    moveSpeed: 145,
    canHitAir: false,
    rangedAttackRange: 0,
    rangedDamage: 0,
    critChance: 0.08,
    critMultiplier: 1.5,
    isPaladin: false,
    isArcherUnit: false,
    description: '길목에 민병대 2명을 27초간 소환하여 적을 저지합니다. (쿨타임 14초)',
  },
  lv2: {
    level: 2,
    branch: null,
    name: '정예 경비병 (Lv.2)',
    shortLabel: '지원군 Lv.2',
    icon: '⚔️',
    color: '#60a5fa',
    upgradeCost: 160,
    cooldown: 12,
    duration: 30,
    count: 3,
    hp: 290,
    damage: 30,
    armor: 0.35,
    attackInterval: 0.85,
    moveSpeed: 155,
    canHitAir: false,
    rangedAttackRange: 0,
    rangedDamage: 0,
    critChance: 0.12,
    critMultiplier: 1.5,
    isPaladin: false,
    isArcherUnit: false,
    description: '정예 경비병 3명 30초 소환! 체력·공격력·방어력 대폭 증가 및 쿨타임 12초 단축.',
  },
  lv3Archer: {
    level: 3,
    branch: 'archer',
    name: '정예 장궁수단 (Lv.3 궁수)',
    shortLabel: '궁수 지원군',
    icon: '🏹',
    color: '#4ade80',
    upgradeCost: 280,
    cooldown: 11,
    duration: 33,
    count: 3,
    hp: 240,
    damage: 28,
    armor: 0.25,
    attackInterval: 0.72,
    moveSpeed: 165,
    canHitAir: true,
    rangedAttackRange: 234,
    rangedDamage: 48,
    critChance: 0.24,
    critMultiplier: 1.8,
    isPaladin: false,
    isArcherUnit: true,
    description: '궁수 3명 33초 소환! 지상+공중 원거리 사격(사거리 195, 공격력 48, 치명타 24%) 및 쿨타임 11초.',
  },
  lv3Tank: {
    level: 3,
    branch: 'tank',
    name: '철벽 성기사단 (Lv.3 탱커)',
    shortLabel: '탱커 지원군',
    icon: '🛡️',
    color: '#facc15',
    upgradeCost: 280,
    cooldown: 11,
    duration: 36,
    count: 3,
    hp: 580,
    damage: 38,
    armor: 0.65,
    attackInterval: 0.88,
    moveSpeed: 150,
    canHitAir: false,
    rangedAttackRange: 0,
    rangedDamage: 0,
    critChance: 0.15,
    critMultiplier: 1.6,
    isPaladin: true,
    isArcherUnit: false,
    description: '중장갑 탱커 3명 36초 소환! 체력 580 · 방어력 65% · 성기사 자가치유로 보스도 강력 저지.',
  },
};

export function getReinforcementStats(
  level: 1 | 2 | 3,
  branch: ReinforcementBranch | null,
): ReinforcementTierConfig {
  if (level === 1) return REINFORCEMENT_CONFIG.lv1;
  if (level === 2) return REINFORCEMENT_CONFIG.lv2;
  return branch === 'archer' ? REINFORCEMENT_CONFIG.lv3Archer : REINFORCEMENT_CONFIG.lv3Tank;
}

export const HERO_SKILL_UNLOCK_LEVELS: Record<1 | 2 | 3, number> = {
  1: 5,
  2: 10,
  3: 15,
};

export function getHeroSkillUnlockLevel(slot: 1 | 2 | 3): number {
  return HERO_SKILL_UNLOCK_LEVELS[slot];
}

export function isHeroSkillUnlocked(heroLevel: number, slot: 1 | 2 | 3): boolean {
  return heroLevel >= HERO_SKILL_UNLOCK_LEVELS[slot];
}

export const HERO_LEVELING_CONFIG = {
  maxLevel: 100,
  /** XP required to advance from level i (1-indexed) to i+1 */
  xpTable: [0, 45, 70, 100, 140, 185, 235, 290, 350, 420],
  hpPctPerLevel: 0.16,
  mpPctPerLevel: 0.05,
  mpRegenPctPerLevel: 0.04,
  damagePctPerLevel: 0.16,
  skillDamagePctPerLevel: 0.16,
  skillCooldownPctPerLevel: 0.005,
  skillRadiusPctPerLevel: 0,
  skillDurationPctPerLevel: 0.007,
  attackSpeedPctPerLevel: 0.035,
  armorPerLevel: 0.018,
  regenPctPerLevel: 0.14,
  xpPerBasicAttack: 6,
  xpPerSkillCast: 20,
  xpPerDirectKill: 36,
  xpPerNearbyKill: 18,
  xpPerBossKill: 220,
  xpPerWaveClear: 40,
  xpWaveBonusPerWave: 0.08,
  nearbyKillRadius: 230,
};

export function getHeroXpToNext(level: number): number {
  if (level >= HERO_LEVELING_CONFIG.maxLevel) return 0;
  if (level < HERO_LEVELING_CONFIG.xpTable.length) {
    return HERO_LEVELING_CONFIG.xpTable[level];
  }
  const extra = level - 9;
  return Math.round(420 + extra * 65 + extra * extra * 0.8);
}

export const CONSUMABLE_LIST: ConsumableConfig[] =
  itemsRaw.consumables as unknown as ConsumableConfig[];

export const CONSUMABLE_MAP: Record<ConsumableId, ConsumableConfig> =
  CONSUMABLE_LIST.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<ConsumableId, ConsumableConfig>,
  );

export const EQUIPMENT_LIST: EquipmentConfig[] =
  itemsRaw.equipment as unknown as EquipmentConfig[];

export const EQUIPMENT_MAP: Record<EquipmentId, EquipmentConfig> =
  EQUIPMENT_LIST.reduce(
    (acc, eq) => {
      acc[eq.id] = eq;
      return acc;
    },
    {} as Record<EquipmentId, EquipmentConfig>,
  );

export const ENEMY_LIST: EnemyConfig[] = enemiesRaw as EnemyConfig[];

export const ENEMY_MAP: Record<string, EnemyConfig> = ENEMY_LIST.reduce(
  (acc, enemy) => {
    acc[enemy.id] = enemy;
    return acc;
  },
  {} as Record<string, EnemyConfig>,
);

export const WAVE_SCALING_CONFIG: EndlessScalingConfig =
  wavesRaw.scaling as EndlessScalingConfig;

export const ROGUELITE_CARDS: RogueliteCardConfig[] =
  wavesRaw.rewardCards as RogueliteCardConfig[];

export function getTowerStats(
  type: TowerBaseType,
  tier: TowerTier,
  specializationId: TowerSpecializationId | null,
): TowerTierStats | TowerSpecializationConfig {
  const family = TOWER_CONFIGS[type];
  if (tier === 4 && specializationId) {
    const spec = family.specializations.find((s) => s.id === specializationId);
    if (spec) return spec;
  }
  const idx = Math.max(0, Math.min(2, tier - 1));
  return family.tiers[idx];
}

export function getOverclockCost(type: TowerBaseType, currentLevel: number): number {
  const oc = TOWER_CONFIGS[type].overclock;
  return Math.round(oc.baseCost * Math.pow(oc.costMultiplier, currentLevel));
}
