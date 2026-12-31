import type { ActiveStatusEffect, ArmorType, AttackStyle, DamageType, Vec2 } from './common';
import type { PathBranchId } from './map';

export type EnemyArchetype =
  | 'normal'
  | 'armored'
  | 'magic_resist'
  | 'ranged'
  | 'flying'
  | 'rusher'
  | 'boss';

export interface EnemyConfig {
  id: string;
  name: string;
  shortLabel: string;
  archetype: EnemyArchetype;
  maxHp: number;
  moveSpeed: number;
  damage: number;
  attackInterval: number;
  attackRange?: number;
  damageType: DamageType;
  attackStyle?: AttackStyle;
  armor: number; // physical reduction 0..0.95
  magicResist: number; // magic reduction 0..0.95
  armorType: ArmorType;
  isFlying: boolean;
  goldReward: number;
  livesCost: number;
  radius: number;
  color: string;
  accentColor: string;
}

export interface EnemyInstance {
  id: string;
  configId: string;
  waveNumber: number;
  archetype: EnemyArchetype;
  pathId: PathBranchId;
  distanceTraveled: number;
  totalPathLength: number;
  position: Vec2;
  hp: number;
  maxHp: number;
  moveSpeed: number;
  damage: number;
  attackInterval: number;
  attackCooldown: number;
  armor: number;
  magicResist: number;
  armorType: ArmorType;
  isFlying: boolean;
  goldReward: number;
  livesCost: number;
  radius: number;
  blockedById: string | null; // Soldier ID or 'hero'
  blockedByKind: 'soldier' | 'hero' | null;
  statusEffects: ActiveStatusEffect[];
  hitFlashTimer: number;
  attackSwingTimer: number;
  bossSkillCooldown: number;
  bossSkillWindup: number;
  bossSkillMaxWindup: number;
  hellgateTarget?: Vec2;
  hellgateStartPos?: Vec2;
  hellgateTimer?: number;
  hellgateDuration?: number;
  isFrog?: boolean;
  shieldHp?: number;
  shieldTimer?: number;
  reflectDamagePct?: number;
  speedBuffTimer?: number;
  speedBuffMult?: number;
  armorBuffTimer?: number;
  armorBuffBonus?: number;
  mrBuffTimer?: number;
  mrBuffBonus?: number;
  damageReductionTimer?: number;
  damageReductionPct?: number;
}
