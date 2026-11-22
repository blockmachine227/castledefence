export type ConsumableId =
  | 'healing_potion'
  | 'frost_bomb'
  | 'golden_horn'
  | 'thunder_scroll'
  | 'meteor_flask';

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
  | 'phoenix_pendant';

export type EquipmentSlotIndex = 0 | 1 | 2 | 3;

export type ConsumableTargetMode = 'instant' | 'point';

export interface ConsumableConfig {
  id: ConsumableId;
  name: string;
  shortLabel: string;
  icon: string;
  description: string;
  shopCost: number;
  maxStack: number;
  cooldown: number;
  targetMode: ConsumableTargetMode;
  radius?: number;
  duration?: number;
  color: string;
  values: Record<string, number>;
}

export interface EquipmentStatBonuses {
  damagePct?: number;
  attackSpeedPct?: number;
  maxHpPct?: number;
  armorBonus?: number;
  magicResistBonus?: number;
  moveSpeedPct?: number;
  lifestealPct?: number;
  critChanceBonus?: number;
  hpRegenPerSec?: number;
  skillCooldownReductionPct?: number;
  skillDamagePct?: number;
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
  damage: number;
  attackInterval: number;
  moveSpeed: number;
  armor: number;
  magicResist: number;
  lifestealPct: number;
  critChance: number;
  hpRegenPerSec: number;
  passiveCombatRegenPerSec: number;
  skillCooldownMult: number;
  skillDamageMult: number;
  auraGoldBonus: number;
  auraGoldRadius: number;
}
