import type { AttackStyle, DamageType, TargetDomain, Vec2 } from './common';

export type TowerBaseType = 'barracks' | 'archer' | 'mage' | 'artillery';

export type TowerTier = 1 | 2 | 3 | 4;

export type TowerSpecializationId =
  | 'paladins'
  | 'barbarians'
  | 'magic_school'
  | 'rangers'
  | 'musketeers'
  | 'catapult'
  | 'arcane_wizard'
  | 'sorcerer'
  | 'chronomancer'
  | 'big_bertha'
  | 'tesla'
  | 'inferno_tower';

export interface TowerAbilityConfig {
  id: string;
  name: string;
  description: string;
  cooldown?: number;
  chance?: number;
  duration?: number;
  value?: number;
  radius?: number;
  maxTargets?: number;
}

export interface BarracksUnitStats {
  count: number;
  maxHp: number;
  damage: number;
  attackInterval: number;
  armor: number; // 0..0.95 physical damage reduction
  respawnTime: number;
  moveSpeed: number;
  engageRadius: number;
  critChance?: number;
  critMultiplier?: number;
  canHitAir?: boolean;
  rangedAttackRange?: number;
  rangedDamage?: number;
}

export interface TowerTierStats {
  tier: TowerTier;
  name: string;
  shortLabel: string;
  cost: number;
  damage: number;
  attackInterval: number; // seconds between attacks (0 for pure barracks)
  range: number;
  damageType: DamageType;
  attackStyle: AttackStyle;
  targetDomain: TargetDomain;
  splashRadius?: number;
  chainTargets?: number;
  projectileSpeed?: number;
  rallyRange?: number; // Barracks only
  unitStats?: BarracksUnitStats; // Barracks only
  color: string;
  accentColor: string;
}

export interface TowerSpecializationConfig extends TowerTierStats {
  tier: 4;
  id: TowerSpecializationId;
  branch: 'A' | 'B' | 'C';
  roleSummary: string;
  abilities: TowerAbilityConfig[];
}

export interface TowerOverclockConfig {
  baseCost: number;
  costMultiplier: number;
  damageBonusPerLevel: number; // e.g. 0.15 = +15% per level
  hpBonusPerLevel: number; // e.g. 0.15 = +15% per level (Barracks soldiers)
}

export interface TowerFamilyConfig {
  type: TowerBaseType;
  name: string;
  shortLabel: string;
  roleDescription: string;
  tiers: [TowerTierStats, TowerTierStats, TowerTierStats];
  specializations: TowerSpecializationConfig[];
  overclock: TowerOverclockConfig;
}

export interface SoldierInstance {
  id: string;
  towerId: string;
  slotIndex: number;
  position: Vec2;
  homeOffset: Vec2;
  hp: number;
  maxHp: number;
  armor: number;
  damage: number;
  attackInterval: number;
  attackCooldown: number;
  moveSpeed: number;
  respawnTimer: number;
  outOfCombatTimer: number;
  isAlive: boolean;
  engagedEnemyId: string | null;
  canHitAir: boolean;
  rangedAttackRange: number;
  rangedDamage: number;
  critChance: number;
  critMultiplier: number;
  healCooldown: number;
  slowSkillCooldown?: number;
  skillAnimTimer?: number;
  skillAnimDuration?: number;
  skillAnimKind?: 'paladin_heal' | 'barbarian_cleave' | 'magic_slow';
  isPaladin: boolean;
  isBarbarian: boolean;
  isMagicStudent?: boolean;
  isArcherUnit?: boolean;
  isGolem?: boolean;
  isBarricade?: boolean;
  auraArmorBonus?: number;
  auraRadius?: number;
  blockCapacity?: number;
  blockedEnemyIds?: string[];
  berserkerTimer?: number;
  isTemporary?: boolean;
  remainingLifetime?: number;
  maxLifetime?: number;
  rallyAnchor?: Vec2;
  heroCloneId?: import('./hero').HeroId;
  heroCloneName?: string;
  heroCloneLevel?: number;
  heroCloneXp?: number;
  heroCloneXpToNext?: number;
  heroCloneMagicDamage?: boolean;
  heroCloneSkillCooldowns?: [number, number, number];
  heroCloneAutoSkillTimer?: number;
  heroCloneAutoSkillNextSlot?: 1 | 2 | 3;
  invulnerableTimer?: number;
  divineMightTimer?: number;
  divineHpBoosted?: boolean;
  convertedFromEnemy?: boolean;
  poisonTimer?: number;
  poisonDps?: number;
  freezeTimer?: number;
}

export interface TowerInstance {
  id: string;
  nodeId: string;
  type: TowerBaseType;
  tier: TowerTier;
  specializationId: TowerSpecializationId | null;
  overclockLevel: number;
  position: Vec2;
  totalInvestedGold: number;
  attackCooldown: number;
  specialCooldown: number;
  ultimateCooldown?: number;
  stunTimer: number;
  rangeDebuffTimer?: number;
  rangeDebuffMult?: number;
  speedDebuffTimer?: number;
  speedDebuffMult?: number;
  rallyPoint: Vec2 | null;
  soldierIds: string[];
  targetEnemyId: string | null;
}
