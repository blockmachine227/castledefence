import type { ActiveStatusEffect, AttackStyle, DamageType, TargetDomain, Vec2 } from './common';

export type HeroId = 'baldur' | 'sylvia' | 'ignis' | 'kai' | 'vulcan' | 'thor' | 'mordred' | 'terrak' | 'warlock' | 'alchemist' | 'horus' | 'goku';

export type HeroClassRole =
  | 'tank'
  | 'archer'
  | 'mage'
  | 'swordsman'
  | 'pyromancer'
  | 'thunderer'
  | 'deathknight'
  | 'golem'
  | 'warlock'
  | 'alchemist'
  | 'horus'
  | 'goku';

export type SkillTargetMode = 'self' | 'point' | 'direction' | 'enemy_or_point';

export interface HeroPassiveConfig {
  id: string;
  name: string;
  description: string;
  values: Record<string, number>;
}

export type HeroSkillSlot = 1 | 2 | 3;

export interface HeroActiveSkillConfig {
  id: string;
  slot: HeroSkillSlot;
  name: string;
  description: string;
  cooldown: number;
  targetMode: SkillTargetMode;
  targetDomain?: TargetDomain;
  range: number;
  radius?: number;
  damage?: number;
  damageType?: DamageType;
  attackStyle?: AttackStyle;
  duration?: number;
  manaCost?: number;
  values?: Record<string, number>;
}

export interface HeroBaseStats {
  maxHp: number;
  maxMp?: number;
  mpRegenPerSec?: number;
  damage: number;
  damageType: DamageType;
  attackStyle: AttackStyle;
  attackInterval: number;
  attackRange: number;
  targetDomain: TargetDomain;
  moveSpeed: number;
  armor: number; // 0..0.95
  magicResist: number; // 0..0.95
  respawnTime: number;
  hpRegenPerSec: number;
  blockCapacity: number; // How many ground enemies this hero can block in melee
  isMelee: boolean;
  projectileSpeed?: number;
}

export interface HeroConfig {
  id: HeroId;
  name: string;
  title: string;
  role: HeroClassRole;
  roleLabel: string;
  color: string;
  accentColor: string;
  stats: HeroBaseStats;
  passive: HeroPassiveConfig;
  skills: [HeroActiveSkillConfig, HeroActiveSkillConfig, HeroActiveSkillConfig];
}

export interface HeroInstance {
  configId: HeroId;
  level: number;
  xp: number;
  xpToNext: number;
  position: Vec2;
  moveTarget: Vec2 | null;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  manaBoostTimer?: number;
  isAlive: boolean;
  respawnTimer: number;
  attackCooldown: number;
  outOfCombatTimer: number;
  skillCooldowns: [number, number, number];
  lv100SkillCooldowns?: [number, number, number];
  bladeDanceLv100Active?: boolean;
  terrakWallLv100Active?: boolean;
  engagedEnemyIds: string[];
  targetEnemyId: string | null;
  retaliateEnemyId?: string | null;
  consecutiveTargetId: string | null;
  consecutiveHits: number;
  passiveBuffTimer: number;
  damageReductionTimer: number;
  bladeDanceTimer: number;
  bladeDanceTickTimer: number;
  invulnerableTimer?: number;
  waveBonusMaxHp?: number;
  absorbedMaxHp?: number;
  berserkerTimer: number;
  compassCharge: number;
  rewindHistory: Array<{ time: number; pos: Vec2; hp: number }>;
  rewindSampleTimer: number;
  rewindUsedThisWave: boolean;
  tyrantStacks: number;
  mordredSoulStacks?: number;
  eclipseDarkForm: boolean;
  adaptiveResistType: 'physical' | 'magic' | null;
  terrakBonusDamage: number;
  terrakBonusSkillPct: number;
  terrakWallTimer: number;
  terrakBoulderBarrageTimer?: number;
  terrakBoulderBarrageAcc?: number;
  terrakBoulderSkillDmgMult?: number;
  autoSkillTimer: number;
  autoSkillNextSlot: HeroSkillSlot;
  autoCastSlots: [boolean, boolean, boolean];
  statusEffects: ActiveStatusEffect[];
  equippedItemIds: [string | null, string | null, string | null, string | null];
  poisonTimer?: number;
  poisonDps?: number;
}
