import mapRaw from '../data/map.json';
import mechanicMapRaw from '../data/mechanic_map.json';
import volcanicMapRaw from '../data/volcanic_map.json';
import glacialMapRaw from '../data/glacial_map.json';
import necropolisMapRaw from '../data/necropolis_map.json';
import desertMapRaw from '../data/desert_map.json';
import abyssalMapRaw from '../data/abyssal_map.json';
import skyMapRaw from '../data/sky_map.json';
import sakuraMapRaw from '../data/sakura_map.json';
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
  EquipmentFamilyId,
  EquipmentId,
  HeroConfig,
  HeroId,
  MapConfig,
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
export const VOLCANIC_MAP_CONFIG: MapConfig = volcanicMapRaw as MapConfig;
export const GLACIAL_MAP_CONFIG: MapConfig = glacialMapRaw as MapConfig;
export const NECROPOLIS_MAP_CONFIG: MapConfig = necropolisMapRaw as MapConfig;
export const DESERT_MAP_CONFIG: MapConfig = desertMapRaw as MapConfig;
export const ABYSSAL_MAP_CONFIG: MapConfig = abyssalMapRaw as MapConfig;
export const SKY_MAP_CONFIG: MapConfig = skyMapRaw as MapConfig;
export const SAKURA_MAP_CONFIG: MapConfig = sakuraMapRaw as MapConfig;
export const MAP_LIST: MapConfig[] = [
  MAP_CONFIG,
  MECHANIC_MAP_CONFIG,
  VOLCANIC_MAP_CONFIG,
  GLACIAL_MAP_CONFIG,
  NECROPOLIS_MAP_CONFIG,
  DESERT_MAP_CONFIG,
  ABYSSAL_MAP_CONFIG,
  SKY_MAP_CONFIG,
  SAKURA_MAP_CONFIG,
];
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
  randomEquipmentBoxCost: itemsRaw.shop?.randomEquipmentBoxCost ?? 240,
};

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

export const BASE_EQUIPMENT_LIST: EquipmentConfig[] =
  EQUIPMENT_LIST.filter((eq) => !eq.isMythic);

export const FUSION_EQUIPMENT_LIST: EquipmentConfig[] =
  EQUIPMENT_LIST.filter((eq) => Boolean(eq.isMythic));

export const EQUIPMENT_FAMILY_META: Array<{
  id: EquipmentFamilyId;
  name: string;
  icon: string;
}> = [
  { id: 'attack', name: '맹공', icon: '⚔️' },
  { id: 'defense', name: '수호', icon: '🛡️' },
  { id: 'arcane', name: '마력', icon: '🔮' },
  { id: 'vitality', name: '흡혈·생존', icon: '🩸' },
  { id: 'elemental', name: '원소', icon: '🌋' },
  { id: 'precision', name: '정밀·기동', icon: '🎯' },
  { id: 'utility', name: '시간·유틸', icon: '⏳' },
  { id: 'dominion', name: '지배·변이', icon: '🧬' },
];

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
