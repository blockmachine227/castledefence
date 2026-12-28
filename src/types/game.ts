import type { AttackStyle, DamageType, GamePhase, GameSpeed, Vec2 } from './common';
import type { EnemyInstance } from './enemy';
import type { HeroId, HeroInstance } from './hero';
import type { InventoryState } from './item';
import type { MapConfig } from './map';
import type { SoldierInstance, TowerInstance } from './tower';
import type { RogueliteCardConfig, WaveState } from './wave';

export interface Projectile {
  id: string;
  kind: 'arrow' | 'bullet' | 'du_bullet' | 'bolt' | 'shell' | 'axe' | 'beam' | 'lightning' | 'missile' | 'nuke_missile' | 'hero_shot' | 'boulder' | 'chrono_orb' | 'inferno_shot';
  origin: Vec2;
  position: Vec2;
  targetPos: Vec2;
  visualPosition?: Vec2;
  visualTargetPos?: Vec2;
  visualTargetYOffset?: number;
  targetEnemyId: string | null;
  speed: number;
  damage: number;
  damageType: DamageType;
  attackStyle?: AttackStyle;
  splashRadius: number;
  color: string;
  arcHeight: number;
  progress: number; // 0..1
  duration: number;
  elapsed: number;
  sourceId: string;
  armorPenetration?: number;
  applyPoison?: boolean;
  stackPoison?: boolean;
  poisonDuration?: number;
  poisonDps?: number;
  applyBurn?: boolean;
  burnDuration?: number;
  burnDps?: number;
  applyArmorShred?: number;
  armorShredDuration?: number;
  applyCurse?: boolean;
  curseSplashRadius?: number;
  curseDuration?: number;
  curseDps?: number;
  applyMrShred?: boolean;
  maxHpPctDamage?: number;
  maxHpBossPctDamage?: number;
  canExecuteNonBoss?: boolean;
  isCrit?: boolean;
  isHeroBasicAttack?: boolean;
  bouncesRemaining?: number;
  bounceDecay?: number;
  hitEnemyIds?: string[];
  pierceRemaining?: number;
  sizeScale?: number;
  isHeadshot?: boolean;
  boulderStunDuration?: number;
  boulderZoneDuration?: number;
  boulderZoneDps?: number;
  boulderSlowRatio?: number;
  catapultStunChance?: number;
  catapultStunDuration?: number;
  catapultKnockback?: number;
  slowOnHitRatio?: number;
  slowOnHitDuration?: number;
  trail: Vec2[];
}

export interface Particle {
  id: string;
  position: Vec2;
  vx: number;
  vy: number;
  size: number;
  color: string;
  elapsed: number;
  duration: number;
  gravity: number;
}

export interface ScreenShakeState {
  intensity: number;
  remaining: number;
  duration: number;
}

export interface GroundZone {
  id: string;
  kind: 'arrow_rain' | 'vines' | 'magma_zone' | 'alchemy_zone' | 'bramble_wall' | 'carnivorous_bloom' | 'crystal_zone' | 'nuke_zone' | 'hellgate_zone' | 'terrak_wall_zone' | 'shadow_bind_zone' | 'gravity_well_zone' | 'napalm_zone';
  position: Vec2;
  radius: number;
  remaining: number;
  duration: number;
  tickTimer: number;
  tickInterval: number;
  damagePerTick: number;
  hpPctPerTick?: number;
  poisonPctPerSec?: number;
  poisonDuration?: number;
  damageType: DamageType;
  attackStyle?: AttackStyle;
  slowRatio: number;
  sourceId: string;
  wallStart?: Vec2;
  wallEnd?: Vec2;
  wallHalfThickness?: number;
  startRadius?: number;
  endRadius?: number;
  bloomSnapTime?: number;
  bloomSnapped?: boolean;
  burstDamage?: number;
  mrShred?: number;
  executeThreshold?: number;
}

export interface VisualEffect {
  id: string;
  kind:
    | 'ring'
    | 'explosion'
    | 'lightning_chain'
    | 'slash'
    | 'rally_ping'
    | 'move_ping'
    | 'heal'
    | 'frost_burst'
    | 'horn_wave'
    | 'summon_burst'
    | 'line_beam'
    | 'dash_slash'
    | 'teleport'
    | 'meteor'
    | 'vines'
    | 'blade_dance'
    | 'taunt_wave'
    | 'stun_burst'
    | 'quake_slam'
    | 'hammer_shockwave'
    | 'leaf_storm'
    | 'great_arrow'
    | 'slash_wave'
    | 'acid_flask_throw'
    | 'vitality_aura'
    | 'transmutation_blast'
    | 'frog_transform'
    | 'dark_magic_orb'
    | 'lava_eruption'
    | 'supernova_meteor'
    | 'mjolnir_boomerang'
    | 'sky_lightning'
    | 'thunder_slam'
    | 'scythe_whirl'
    | 'fire_wave'
    | 'hellgate_portal'
    | 'kamehameha_beam'
    | 'spirit_bomb_orb'
    | 'nuke_explosion'
    | 'ignis_aoe_burst'
    | 'emp_pulse'
    | 'boulder_shatter'
    | 'void_portal'
    | 'dimension_rift'
    | 'zombie_revive'
    | 'tsar_bomba_blast';
  position: Vec2;
  endPosition?: Vec2;
  sourcePos?: Vec2;
  points?: Vec2[];
  radius: number;
  color: string;
  elapsed: number;
  duration: number;
}

export interface FloatingText {
  id: string;
  text: string;
  position: Vec2;
  color: string;
  elapsed: number;
  duration: number;
  fontSize?: number;
  vx?: number;
  vy?: number;
  scalePop?: boolean;
}

export type InteractionMode =
  | { type: 'default' }
  | { type: 'set_rally'; towerId: string }
  | { type: 'move_hero' }
  | { type: 'cast_skill'; skillSlot: 1 | 2 | 3 }
  | { type: 'use_consumable'; slotIndex: 0 | 1 | 2 };

export type SelectionState =
  | { kind: 'none' }
  | { kind: 'node'; nodeId: string }
  | { kind: 'tower'; towerId: string }
  | { kind: 'enemy'; enemyId: string }
  | { kind: 'hero' };

export interface GlobalModifiers {
  towerDamageMult: number;
  towerAttackSpeedMult: number;
  goldGainMult: number;
  heroDamageMult: number;
  archerRangeMult: number;
  barracksRespawnMult: number;
  t4EvolutionDiscount: number;
  mageDamageMult: number;
  artillerySplashMult: number;
  goldenHornTimer: number;
  appliedCards: Array<{ id: string; title: string; count: number }>;
}

export type OverlayModal = 'none' | 'inventory' | 'shop' | 'affinity';
export type GameMode = 'stage' | 'endless';

export interface GameState {
  phase: GamePhase;
  gameMode: GameMode;
  activeOverlay: OverlayModal;
  speed: GameSpeed;
  elapsedTime: number;
  gold: number;
  diamonds: number;
  lastClearDiamonds: number;
  sessionDiamondsEarned: number;
  sessionDiamondsSpent: number;
  lives: number;
  maxLives: number;
  totalKills: number;
  score: number;
  victory: boolean;
  map: MapConfig;
  selectedMapId: string;
  stageIndex: number;
  stageDifficultyMult: number;
  unlockedStage: number;
  playerId: string | null;
  playerHighScore: number;
  selectedHeroId: HeroId;
  hero: HeroInstance | null;
  towers: TowerInstance[];
  soldiers: SoldierInstance[];
  enemies: EnemyInstance[];
  projectiles: Projectile[];
  zones: GroundZone[];
  effects: VisualEffect[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  screenShake: ScreenShakeState;
  bossAlertTimer: number;
  bossAlertName: string | null;
  wave: WaveState;
  inventory: InventoryState;
  modifiers: GlobalModifiers;
  selection: SelectionState;
  interactionMode: InteractionMode;
  hoveredWorldPos: Vec2 | null;
  hoveredNodeId: string | null;
  pendingRewardCards: RogueliteCardConfig[];
  lastShopNotice: string | null;
}
