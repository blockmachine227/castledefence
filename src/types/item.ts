import type { AttackStyle } from './common';

export type ConsumableId =
  | 'healing_potion'
  | 'mana_potion'
  | 'frost_bomb'
  | 'golden_horn'
  | 'thunder_scroll'
  | 'meteor_flask'
  | 'time_hourglass'
  | 'guardian_barricade'
  | 'corrosive_poison'
  | 'gravity_singularity'
  | 'berserker_elixir'
  | 'gale_scroll'
  | 'tsar_bomba';

export type EquipmentFamilyId =
  | 'attack'
  | 'defense'
  | 'arcane'
  | 'vitality'
  | 'elemental'
  | 'precision'
  | 'utility'
  | 'dominion';

export type EquipmentId =
  | 'berserker_axe'
  | 'guardian_cuirass'
  | 'archmage_orb'
  | 'ring_of_greed'
  | 'vampiric_fang'
  | 'winged_boots'
  | 'runic_mantle'
  | 'assassin_dagger'
  | 'titan_gauntlet'
  | 'legendary_war_manual'
  | 'sage_tome'
  | 'wanderer_compass'
  | 'parasitic_carapace'
  | 'refraction_prism'
  | 'rewind_ring'
  | 'tyrant_crown'
  | 'mana_siphon_crystal'
  | 'repulsion_gauntlet'
  | 'eclipse_cuirass'
  | 'adaptive_carapace'
  | 'iron_resolve_plate'
  | 'eagle_eye_sight'
  | 'vital_bloom_heart'
  | 'shadow_step_charm'
  | 'inferno_cloak'
  | 'thunder_armor'
  | 'soul_reaper_relic'
  | 'earthshaker_gauntlet'
  | 'sapphire_chalice'
  | 'mana_font_ring'
  | 'celestial_mana_stone'
  | 'void_mirror_plate'
  | 'fusion_warlord_blade'
  | 'fusion_aegis_fortress'
  | 'fusion_eternal_grimoire'
  | 'fusion_crimson_heart'
  | 'fusion_primordial_core'
  | 'fusion_tempest_halo'
  | 'fusion_chronos_crown'
  | 'fusion_sovereign_relic';

export type EquipmentSlotIndex = 0 | 1 | 2 | 3;

export type ConsumableTargetMode = 'instant' | 'point';

export interface ConsumableConfig {
  id: ConsumableId;
  name: string;
  shortLabel: string;
  icon: string;
  description: string;
  shopCost: number;
  shopOnly?: boolean;
  rewardQty?: number;
  maxStack: number;
  cooldown: number;
  targetMode: ConsumableTargetMode;
  attackStyle?: AttackStyle;
  radius?: number;
  duration?: number;
  color: string;
  values: Record<string, number>;
}

export interface EquipmentStatBonuses {
  damagePct?: number;
  towerDamagePct?: number;
  towerAttackSpeedPct?: number;
  towerRangePct?: number;
  attackSpeedPct?: number;
  attackRangePct?: number;
  maxHpPct?: number;
  maxMpBonus?: number;
  maxMpPct?: number;
  mpRegenPerSec?: number;
  manaCostReductionPct?: number;
  armorBonus?: number;
  magicResistBonus?: number;
  moveSpeedPct?: number;
  lifestealPct?: number;
  critChanceBonus?: number;
  dodgeChanceBonus?: number;
  hpRegenPerSec?: number;
  skillCooldownReductionPct?: number;
  skillDamagePct?: number;
  xpGainPct?: number;
  auraGoldBonus?: number;
  auraGoldRadius?: number;
}

export interface EquipmentConfig {
  id: EquipmentId;
  name: string;
  shortLabel: string;
  icon: string;
  description: string;
  shopCost: number;
  color: string;
  family: EquipmentFamilyId;
  rank?: 1 | 2 | 3 | 4;
  isMythic?: boolean;
  attackStyle?: AttackStyle;
  bonuses: EquipmentStatBonuses;
}

export interface ConsumableSlotState {
  itemId: ConsumableId | null;
  charges: number;
  cooldownRemaining: number;
}

export interface InventoryState {
  quickSlots: [ConsumableSlotState, ConsumableSlotState, ConsumableSlotState];
  equipmentSlots: [
    EquipmentId | null,
    EquipmentId | null,
    EquipmentId | null,
    EquipmentId | null,
  ];
  /** Temporary stash for unequipped consumables */
  stashConsumables: Record<ConsumableId, number>;
  /** Temporary stash for unequipped hero equipment (unique; duplicates level up!) */
  stashEquipment: EquipmentId[];
  /** Upgrade level per owned equipment (Lv.1 base, +35% stats per level) */
  equipmentLevels: Partial<Record<EquipmentId, number>>;
}

export interface HeroComputedStats {
  maxHp: number;
  maxMp: number;
  mpRegenPerSec: number;
  manaCostMult: number;
  damage: number;
  attackRange: number;
  attackInterval: number;
  moveSpeed: number;
  armor: number;
  magicResist: number;
  lifestealPct: number;
  critChance: number;
  dodgeChance: number;
  hpRegenPerSec: number;
  passiveCombatRegenPerSec: number;
  skillCooldownMult: number;
  skillDamageMult: number;
  skillRadiusMult: number;
  skillDurationMult: number;
  xpGainMult: number;
  auraGoldBonus: number;
  auraGoldRadius: number;
}
