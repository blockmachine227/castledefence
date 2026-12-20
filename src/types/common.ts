export interface Vec2 {
  x: number;
  y: number;
}

export type DamageType = 'physical' | 'magic' | 'true';

export type AttackStyle =
  | 'melee'
  | 'pierce'
  | 'explosive'
  | 'magic'
  | 'elemental'
  | 'chemical';

export type ArmorType =
  | 'light'
  | 'heavy'
  | 'stone'
  | 'ice'
  | 'arcane'
  | 'spirit';

export type TargetDomain = 'ground' | 'air' | 'both';

export type StatusEffectType =
  | 'poison'
  | 'root'
  | 'slow'
  | 'stun'
  | 'burn'
  | 'curse'
  | 'armor_shred'
  | 'mr_shred'
  | 'freeze'
  | 'taunt'
  | 'invulnerable'
  | 'spore';

export interface ActiveStatusEffect {
  type: StatusEffectType;
  remaining: number;
  duration: number;
  potency: number; // DPS for DoT, ratio (0..1) for slow/armor shred, etc.
  sourceId?: string;
}

export type GameSpeed = 1 | 2 | 3;

export type GamePhase =
  | 'hero_select'
  | 'playing'
  | 'paused'
  | 'reward_select'
  | 'game_over';
