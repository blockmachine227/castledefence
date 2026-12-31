import {
  BASE_EQUIPMENT_LIST,
  CONSUMABLE_LIST,
  CONSUMABLE_MAP,
  ENEMY_MAP,
  EQUIPMENT_MAP,
  FUSION_EQUIPMENT_LIST,
  HERO_LEVELING_CONFIG,
  HERO_MAP,
  MAP_BY_ID,
  MAP_CONFIG,
  MAP_LIST,
  ROGUELITE_CARDS,
  SHOP_CONFIG,
  TOWER_CONFIGS,
  WAVE_SCALING_CONFIG,
  getHeroSkillUnlockLevel,
  getHeroXpToNext,
  getOverclockCost,
  getTowerStats,
  isHeroSkillUnlocked,
} from '../config';
import type {
  AttackStyle,
  ConsumableId,
  EnemyInstance,
  EquipmentFamilyId,
  EquipmentId,
  EquipmentSlotIndex,
  GameMode,
  GameSpeed,
  GameState,
  HeroComputedStats,
  HeroId,
  HeroInstance,
  HeroSkillSlot,
  LaneSide,
  OverlayModal,
  PathBranchId,
  Projectile,
  RogueliteCardConfig,
  SoldierInstance,
  TowerBaseType,
  TowerInstance,
  TowerSpecializationId,
  Vec2,
} from '../types';
import type { SoundEvent } from '../audio/SoundManager';
import {
  canTargetEnemy,
  computeDamage,
  findBestTarget,
  findChainTargets,
  getAffinityMultiplier,
} from './CombatSystem';
import { PathSystem } from './PathSystem';
import {
  DEFAULT_STARTING_DIAMONDS,
  MASTER_DIAMONDS,
  MASTER_PLAYER_ID,
  getCachedPlayer,
  getCurrentPlayerId,
  savePlayerProgress,
  type PlayerProfile,
} from './PlayerProfileService';
import {
  buildLaneWavePreview,
  generateLaneWaveSpawns,
  getWaveDamageScale,
  getWaveHpScale,
} from './WaveGenerator';
import { clamp, dist, moveTowards, projectPointToSegment } from './math';

export type EngineListener = (state: GameState) => void;
export type SoundListener = (event: SoundEvent) => void;

export type JuiceEvent =
  | { type: 'tower_fire'; towerId: string; towerPos: Vec2; targetPos: Vec2; isHeavy: boolean }
  | { type: 'melee_attack'; attackerId: string; attackerPos: Vec2; targetPos: Vec2; color: string; isHero: boolean; isBoss?: boolean }
  | { type: 'ranged_attack'; attackerId: string; attackerPos: Vec2; targetPos: Vec2; color: string; isMagic: boolean }
  | { type: 'hero_skill_cast'; heroPos: Vec2; targetPos?: Vec2; slot: HeroSkillSlot; color: string }
  | { type: 'hero_passive_proc'; heroPos: Vec2; targetPos?: Vec2; duration?: number }
  | { type: 'enemy_hit'; enemyId: string; enemyPos: Vec2; fromPos: Vec2; color: string; isCrit: boolean }
  | { type: 'enemy_killed'; position: Vec2; color: string; isBoss: boolean }
  | { type: 'explosion'; position: Vec2; radius: number; isMeteor: boolean; isHeavy: boolean; isAirburst?: boolean }
  | { type: 'ground_scorch'; position: Vec2; radius: number }
  | { type: 'camera_impulse'; intensity: number; zoomPulse: number; focusPos?: Vec2 };

export type JuiceListener = (event: JuiceEvent) => void;

export class GameEngine {
  private state: GameState;
  private pathSystem: PathSystem;
  private readonly listeners = new Set<EngineListener>();
  private readonly soundListeners = new Set<SoundListener>();
  private readonly juiceListeners = new Set<JuiceListener>();
  private hitStopRemaining = 0;
  private idSeq = 1;
  private equipPrecisionCounter = 0;
  private equipDoubleStrikeCounter = 0;
  private equipSoulReaperCounter = 0;
  private equipEarthshakerCounter = 0;

  constructor() {
    this.pathSystem = new PathSystem(MAP_CONFIG);
    this.state = this.createInitialState('baldur');
  }

  private gokuAuraTickTimer = 0;
  private vulcanAuraTickTimer = 0;
  private pendingZombieRevives: Array<{
    waveNumber: number;
    pathId: PathBranchId;
    distanceTraveled: number;
    position: Vec2;
    hpScale: number;
    damageScale: number;
    goldScale: number;
    remaining: number;
  }> = [];
  private pendingTsarBombaDrops: Array<{
    remaining: number;
    bossHpPct: number;
    mapCenter: Vec2;
  }> = [];
  private bossLavaPools: Array<{
    position: Vec2;
    radius: number;
    remaining: number;
    dps: number;
    pulseTimer: number;
  }> = [];

  private nextId(prefix: string): string {
    return `${prefix}_${this.idSeq++}`;
  }

  private rollLaneInterval(): number {
    const minS = WAVE_SCALING_CONFIG.laneIntervalMinSeconds;
    const maxS = WAVE_SCALING_CONFIG.laneIntervalMaxSeconds;
    return minS + Math.random() * (maxS - minS);
  }

  /** 최상위 룰: Lv.50 강화 스킬의 최소 쿨타임 (초). 8초 이내 재시전 시 일반 스킬로 시전됨. */
  private static readonly LV100_SKILL_MIN_COOLDOWN = 8.0;
  private static readonly LV100_SKILL_IDS = new Set([
    'spirit_bomb',
    'dimension_obliterate',
    'wings_of_horus',
    'transmutation_nova',
    'arrow_rain',
    'razor_leaf_storm',
    'blade_dance',
    'sacred_bastion',
    'bifrost_tempest',
    'hellgate_stampede',
    'last_bastion',
  ]);

  private isLv100SkillReady(hero: NonNullable<GameState['hero']>, slot: HeroSkillSlot): boolean {
    if (hero.level < 50) return false;
    return (hero.lv100SkillCooldowns?.[slot - 1] ?? 0) <= 0;
  }

  private createStarterFullSetInventory(_heroId: HeroId): GameState['inventory'] {
    // Starter loadout: 3 consumables only (no starter hero equipment).
    // Hero equipment is looted randomly from Boss kills, 5-wave relic rewards, or the Shop!
    return {
      quickSlots: [
        { itemId: 'healing_potion', charges: 2, cooldownRemaining: 0 },
        { itemId: 'frost_bomb', charges: 2, cooldownRemaining: 0 },
        { itemId: 'thunder_scroll', charges: 2, cooldownRemaining: 0 },
      ],
      equipmentSlots: [null, null, null, null],
      stashConsumables: {
        healing_potion: 0,
        mana_potion: 0,
        frost_bomb: 0,
        golden_horn: 0,
        thunder_scroll: 0,
        meteor_flask: 0,
        guardian_barricade: 0,
        corrosive_poison: 0,
        gravity_singularity: 0,
        berserker_elixir: 0,
        gale_scroll: 0,
        tsar_bomba: 0,
      },
      stashEquipment: [],
      equipmentLevels: {},
    };
  }

  private createInitialState(
    selectedHeroId: HeroId,
    selectedMapId?: string,
  ): GameState {
    const gameMode: GameMode = this.state?.gameMode ?? 'stage';
    const playerId = this.state?.playerId ?? getCurrentPlayerId();
    const cachedPlayer = playerId ? getCachedPlayer(playerId) : null;
    const unlockedStage = Math.min(
      MAP_LIST.length,
      Math.max(this.getUnlockedStage(), cachedPlayer?.unlockedStage ?? 1),
    );
    const playerHighScore = Math.max(this.state?.playerHighScore ?? 0, cachedPlayer?.highScore ?? 0);
    const diamonds =
      playerId === MASTER_PLAYER_ID
        ? MASTER_DIAMONDS
        : (cachedPlayer?.diamonds ?? this.state?.diamonds ?? DEFAULT_STARTING_DIAMONDS);

    const defaultStageMapId = MAP_LIST[unlockedStage - 1]?.id ?? 'shattered_ravine_citadel';
    const resolvedMapId = selectedMapId ?? (gameMode === 'stage' ? defaultStageMapId : 'shattered_ravine_citadel');
    const mapCfg = MAP_BY_ID[resolvedMapId] ?? MAP_CONFIG;
    this.pathSystem = new PathSystem(mapCfg);
    const warnDur = WAVE_SCALING_CONFIG.waveWarningSeconds;
    const northPreview = buildLaneWavePreview(1, 'north', mapCfg.theme);
    const southPreview = buildLaneWavePreview(1, 'south', mapCfg.theme);

    const safeMapCfg = mapCfg;
    const safeStageIndex = this.getStageNumber(safeMapCfg.id);
    const stageDifficultyMult = Number((1 + (safeStageIndex - 1) * 0.05).toFixed(2));

    return {
      phase: 'hero_select',
      gameMode,
      activeOverlay: 'none',
      speed: 1,
      elapsedTime: 0,
      gold: safeMapCfg.startingGold,
      diamonds,
      lastClearDiamonds: 0,
      sessionDiamondsEarned: 0,
      sessionDiamondsSpent: 0,
      lives: safeMapCfg.startingLives,
      maxLives: safeMapCfg.startingLives,
      totalKills: 0,
      score: 0,
      victory: false,
      map: safeMapCfg,
      selectedMapId: safeMapCfg.id,
      stageIndex: safeStageIndex,
      stageDifficultyMult,
      unlockedStage,
      playerId,
      playerHighScore,
      selectedHeroId,
      hero: null,
      towers: [],
      soldiers: [],
      enemies: [],
      projectiles: [],
      zones: [],
      effects: [],
      particles: [],
      floatingTexts: [],
      screenShake: { intensity: 0, remaining: 0, duration: 0 },
      bossAlertTimer: 0,
      bossAlertName: null,
      wave: {
        battleStarted: false,
        currentWave: 0,
        highestCompletedWave: 0,
        inProgress: false,
        warningActive: true,
        warningDuration: warnDur,
        waveElapsed: 0,
        nextWaveCountdown: warnDur,
        lanes: {
          north: {
            side: 'north',
            countdown: warnDur,
            warningActive: true,
            preview: northPreview,
          },
          south: {
            side: 'south',
            countdown: warnDur,
            warningActive: true,
            preview: southPreview,
          },
        },
        pendingSpawns: [],
        upcomingPreview: northPreview,
        totalWaveEnemies: 0,
        spawnedCount: 0,
        killedInWave: 0,
      },
      inventory: this.createStarterFullSetInventory(selectedHeroId),
      modifiers: {
        towerDamageMult: 1,
        towerAttackSpeedMult: 1,
        goldGainMult: 1,
        heroDamageMult: 1,
        archerRangeMult: 1,
        barracksRespawnMult: 1,
        t4EvolutionDiscount: 0,
        mageDamageMult: 1,
        artillerySplashMult: 1,
        goldenHornTimer: 0,
        appliedCards: [],
      },
      selection: { kind: 'none' },
      interactionMode: { type: 'default' },
      hoveredWorldPos: null,
      hoveredNodeId: null,
      pendingRewardCards: [],
      lastShopNotice: null,
    };
  }

  subscribe(listener: EngineListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  onSound(listener: SoundListener): () => void {
    this.soundListeners.add(listener);
    return () => this.soundListeners.delete(listener);
  }

  onJuice(listener: JuiceListener): () => void {
    this.juiceListeners.add(listener);
    return () => this.juiceListeners.delete(listener);
  }

  private emitSound(event: SoundEvent): void {
    for (const listener of this.soundListeners) {
      listener(event);
    }
  }

  private emitJuice(event: JuiceEvent): void {
    for (const listener of this.juiceListeners) {
      listener(event);
    }
  }

  private triggerHitStop(durationSec: number): void {
    this.hitStopRemaining = Math.max(this.hitStopRemaining, durationSec);
  }

  private triggerScreenShake(
    _intensity: number,
    _duration: number,
    _zoomPulse = 0,
    _focusPos?: Vec2,
  ): void {
    // Screen shake disabled globally
  }

  private spawnParticles(
    position: Vec2,
    count: number,
    color: string,
    speedMin = 40,
    speedMax = 145,
    sizeMin = 2.5,
    sizeMax = 5.5,
    duration = 0.48,
    gravity = 160,
  ): void {
    const maxParticles = 220;
    for (let i = 0; i < count; i++) {
      if (this.state.particles.length >= maxParticles) {
        this.state.particles.shift();
      }
      const angle = Math.random() * Math.PI * 2;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      this.state.particles.push({
        id: this.nextId('pt'),
        position: { x: position.x, y: position.y },
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 30,
        size: sizeMin + Math.random() * (sizeMax - sizeMin),
        color,
        elapsed: 0,
        duration: duration * (0.75 + Math.random() * 0.5),
        gravity,
      });
    }
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  getState(): GameState {
    return this.state;
  }

  getPathSystem(): PathSystem {
    return this.pathSystem;
  }

  // ==================== STAT COMPUTATION HELPERS ====================

  private static readonly MYTHIC_GRANTS_EFFECTS: Partial<Record<EquipmentId, EquipmentId[]>> = {
    fusion_warlord_blade: ['shadow_step_charm'],
    fusion_crimson_heart: ['parasitic_carapace', 'soul_reaper_relic', 'rewind_ring'],
    fusion_primordial_core: ['inferno_cloak', 'thunder_armor', 'earthshaker_gauntlet', 'vital_bloom_heart'],
    fusion_tempest_halo: ['wanderer_compass', 'eagle_eye_sight', 'refraction_prism'],
    fusion_sovereign_relic: ['repulsion_gauntlet', 'adaptive_carapace', 'tyrant_crown', 'void_mirror_plate'],
  };

  getEquipmentLevel(itemId: EquipmentId): number {
    const cfg = EQUIPMENT_MAP[itemId];
    if (!cfg || cfg.isMythic) return 1;
    const inv = this.state.inventory;
    const owned = inv.equipmentSlots.includes(itemId) || inv.stashEquipment.includes(itemId);
    if (!owned) return 0;
    return Math.min(2, Math.max(1, inv.equipmentLevels[itemId] ?? 1));
  }

  getEquipmentLevelMultiplier(itemId: EquipmentId): number {
    const lv = this.getEquipmentLevel(itemId);
    return lv >= 2 ? 1.35 : 1;
  }

  private hasEquipped(itemId: EquipmentId): boolean {
    if (this.state.inventory.equipmentSlots.includes(itemId)) return true;
    for (const [mythicId, granted] of Object.entries(GameEngine.MYTHIC_GRANTS_EFFECTS)) {
      if (
        granted?.includes(itemId) &&
        this.state.inventory.equipmentSlots.includes(mythicId as EquipmentId)
      ) {
        return true;
      }
    }
    return false;
  }

  getHeroComputedStats(): HeroComputedStats | null {
    const hero = this.state.hero;
    if (!hero) return null;
    const base = HERO_MAP[hero.configId].stats;

    let damagePct = 0;
    let attackSpeedPct = 0;
    let attackRangePct = 0;
    let maxHpPct = 0;
    let maxMpBonus = 0;
    let maxMpPct = 0;
    let mpRegenBonus = 0;
    let manaCostReductionPct = 0;
    let armorBonus = 0;
    let magicResistBonus = 0;
    let moveSpeedPct = 0;
    let lifestealPct = 0;
    let critChanceBonus = 0;
    let dodgeChanceBonus = 0;
    let equipRegen = 0;
    let skillCdr = 0;
    let skillDmgPct = 0;
    let xpGainPct = 0;
    let auraGoldBonus = 0;
    let auraGoldRadius = 0;

    for (const eqId of this.state.inventory.equipmentSlots) {
      if (!eqId) continue;
      const b = EQUIPMENT_MAP[eqId]?.bonuses;
      if (!b) continue;
      const mult = this.getEquipmentLevelMultiplier(eqId);
      damagePct += (b.damagePct ?? 0) * mult;
      attackSpeedPct += (b.attackSpeedPct ?? 0) * mult;
      attackRangePct += (b.attackRangePct ?? 0) * mult;
      maxHpPct += (b.maxHpPct ?? 0) * mult;
      maxMpBonus += (b.maxMpBonus ?? 0) * mult;
      maxMpPct += (b.maxMpPct ?? 0) * mult;
      mpRegenBonus += (b.mpRegenPerSec ?? 0) * mult;
      manaCostReductionPct += (b.manaCostReductionPct ?? 0) * mult;
      armorBonus += (b.armorBonus ?? 0) * mult;
      magicResistBonus += (b.magicResistBonus ?? 0) * mult;
      moveSpeedPct += (b.moveSpeedPct ?? 0) * mult;
      lifestealPct += (b.lifestealPct ?? 0) * mult;
      critChanceBonus += (b.critChanceBonus ?? 0) * mult;
      dodgeChanceBonus += (b.dodgeChanceBonus ?? 0) * mult;
      equipRegen += (b.hpRegenPerSec ?? 0) * mult;
      skillCdr += (b.skillCooldownReductionPct ?? 0) * mult;
      skillDmgPct += (b.skillDamagePct ?? 0) * mult;
      xpGainPct += (b.xpGainPct ?? 0) * mult;
      if (b.auraGoldBonus) {
        auraGoldBonus += b.auraGoldBonus * mult;
        auraGoldRadius = Math.max(auraGoldRadius, b.auraGoldRadius ?? 200);
      }
    }

    // (Kingdom Vault / Midas Crown now specialize strictly in gold & diamonds)

    const lvlBonus = Math.max(0, hero.level - 1);
    const lc = HERO_LEVELING_CONFIG;

    // Berserker Elixir buff (read from CONSUMABLE_MAP)
    const berserkerCfg = CONSUMABLE_MAP.berserker_elixir?.values;
    const berserkerDmgMult =
      hero.berserkerTimer > 0 ? 1 + (berserkerCfg?.damageBonus ?? 0.6) : 1.0;
    const berserkerSpdMult =
      hero.berserkerTimer > 0 ? 1 + (berserkerCfg?.attackSpeedBonus ?? 0.4) : 1.0;
    const berserkerSkillMult =
      hero.berserkerTimer > 0 ? 1 + (berserkerCfg?.skillDamageBonus ?? 0.4) : 1.0;

    // Guardian Barricade aura (+30% armor to nearby allies)
    let barricadeArmorBonus = 0;
    for (const s of this.state.soldiers) {
      if (
        s.isBarricade &&
        s.isAlive &&
        dist(hero.position, s.position) <= (s.auraRadius ?? 150)
      ) {
        barricadeArmorBonus = Math.max(barricadeArmorBonus, s.auraArmorBonus ?? 0.3);
      }
    }

    const totalHpMult = (1 + lvlBonus * lc.hpPctPerLevel) * (1 + maxHpPct);
    const horusDmgMult = hero.configId === 'horus' && hero.passiveBuffTimer > 0 ? 1.3 : 1.0;
    const horusSpdMult = hero.configId === 'horus' && hero.passiveBuffTimer > 0 ? 1.45 : 1.0;
    const gokuDmgMult = hero.configId === 'goku' && hero.passiveBuffTimer > 0 ? 1.35 : 1.0;
    const gokuSpdMult = hero.configId === 'goku' && hero.passiveBuffTimer > 0 ? 1.5 : 1.0;
    const isGokuMaxSsj = hero.configId === 'goku' && hero.level >= 50;
    const gokuMaxMult = isGokuMaxSsj ? 11.0 : 1.0; // +1000%
    const mordredSoulMult =
      hero.configId === 'mordred'
        ? 1 +
          (hero.mordredSoulStacks ?? 0) *
            (HERO_MAP.mordred.passive.values.soulDamagePerStack ?? 0.01)
        : 1.0;
    let totalDmgMult =
      (1 + lvlBonus * lc.damagePctPerLevel) *
      (1 + damagePct) *
      this.state.modifiers.heroDamageMult *
      berserkerDmgMult *
      horusDmgMult *
      gokuDmgMult *
      gokuMaxMult *
      mordredSoulMult;
    const totalSpeedMult =
      (1 + lvlBonus * lc.attackSpeedPctPerLevel) *
      (1 + attackSpeedPct) *
      berserkerSpdMult *
      horusSpdMult *
      gokuSpdMult;
    const effectiveAttackInterval = Math.max(0.18, base.attackInterval / totalSpeedMult);

    const rawArmor = clamp(
      base.armor + lvlBonus * lc.armorPerLevel + armorBonus + barricadeArmorBonus,
      0,
      0.9,
    );
    const isTerrakWall = hero.configId === 'terrak' && hero.terrakWallTimer > 0;
    const totalArmor = isTerrakWall ? Math.max(rawArmor, 0.95) : rawArmor;
    const rawMagicResist = clamp(base.magicResist + magicResistBonus, 0, 0.9);
    const totalMagicResist = isTerrakWall ? Math.max(rawMagicResist, 0.95) : rawMagicResist;
    const totalMoveSpeed = Math.round(
      base.moveSpeed * (1 + moveSpeedPct) * (hero.configId === 'goku' && hero.level >= 50 ? 11.0 : 1.0),
    );
    // Hero base HP regen compounds +32% per level and rounds to a natural number.
    const totalBaseRegen = Math.round(base.hpRegenPerSec * Math.pow(1.32, lvlBonus));
    const fixedEquipRegen = Math.round(equipRegen);
    const terrakWallRegenMult = isTerrakWall ? 3 : 1;
    const terrakFlatDmg = hero.configId === 'terrak' ? hero.terrakBonusDamage : 0;
    const terrakSkillBonus = hero.configId === 'terrak' ? hero.terrakBonusSkillPct : 0;
    const hasVitalBloom = this.hasEquipped('vital_bloom_heart');
    const vbBonusMult = hasVitalBloom ? this.getEquipmentLevelMultiplier('vital_bloom_heart') : 0;
    const totalSkillDmgMult =
      (1 + lvlBonus * lc.skillDamagePctPerLevel) *
      (1 + skillDmgPct + terrakSkillBonus + 0.25 * vbBonusMult) *
      berserkerSkillMult *
      mordredSoulMult;

    const levelCdr = Math.min(0.4, lvlBonus * lc.skillCooldownPctPerLevel);
    const skillRadiusMult =
      1 + Math.min(0.5, lvlBonus * lc.skillRadiusPctPerLevel) + 0.2 * vbBonusMult;
    const skillDurationMult =
      1 + Math.min(0.6, lvlBonus * lc.skillDurationPctPerLevel) + 0.25 * vbBonusMult;

    const baseMaxMp = base.maxMp ?? 160;
    const baseMpRegen = base.mpRegenPerSec ?? 6.0;
    const levelMpRegenBonus = Math.floor(hero.level / 5) * 0.4;
    const maxMp = Math.round(baseMaxMp * (1 + maxMpPct) + maxMpBonus);
    const manaBoostMult =
      (hero.manaBoostTimer ?? 0) > 0 ? (CONSUMABLE_MAP.mana_potion?.values.regenMult ?? 2.5) : 1.0;
    const mpRegenPerSec = Number(
      ((baseMpRegen + levelMpRegenBonus + mpRegenBonus) * manaBoostMult).toFixed(2),
    );
    const manaCostMult = Math.max(0.3, 1 - manaCostReductionPct);

    return {
      maxHp: Math.round(base.maxHp * totalHpMult) + (hero.waveBonusMaxHp ?? 0) + (hero.absorbedMaxHp ?? 0),
      maxMp,
      mpRegenPerSec,
      manaCostMult,
      damage: Math.round(base.damage * totalDmgMult) + terrakFlatDmg,
      attackRange: Math.round(base.attackRange * (1 + attackRangePct)),
      attackInterval: effectiveAttackInterval,
      moveSpeed: totalMoveSpeed,
      armor: totalArmor,
      magicResist: totalMagicResist,
      lifestealPct: clamp(lifestealPct, 0, 0.65),
      critChance: clamp(critChanceBonus, 0, 0.8),
      dodgeChance: clamp(dodgeChanceBonus, 0, 0.75),
      hpRegenPerSec: Math.round(totalBaseRegen + equipRegen) * terrakWallRegenMult,
      passiveCombatRegenPerSec: fixedEquipRegen * terrakWallRegenMult,
      skillCooldownMult: Math.max(0.35, (1 - skillCdr) * (1 - levelCdr)),
      skillDamageMult: totalSkillDmgMult,
      skillRadiusMult,
      skillDurationMult,
      xpGainMult: 1 + xpGainPct,
      auraGoldBonus,
      auraGoldRadius,
    };
  }

  private static readonly HERO_SYNERGY_TOWER_MAP: Record<HeroId, TowerSpecializationId> = {
    baldur: 'paladins',
    sylvia: 'rangers',
    thor: 'tesla',
    vulcan: 'inferno_tower',
    terrak: 'catapult',
    warlock: 'sorcerer',
    ignis: 'arcane_wizard',
    kai: 'barbarians',
    alchemist: 'magic_school',
    horus: 'chronomancer',
    mordred: 'musketeers',
    goku: 'big_bertha',
  };

  getHeroSynergyMultiplier(tower: TowerInstance): number {
    const hero = this.state.hero;
    if (!hero || !tower.specializationId) return 1.0;
    return GameEngine.HERO_SYNERGY_TOWER_MAP[hero.configId] === tower.specializationId ? 1.03 : 1.0;
  }

  private getEquippedTowerRangeMult(): number {
    let bonus = 0;
    for (const eqId of this.state.inventory.equipmentSlots) {
      if (!eqId) continue;
      const b = EQUIPMENT_MAP[eqId]?.bonuses;
      if (!b?.towerRangePct) continue;
      bonus += b.towerRangePct * this.getEquipmentLevelMultiplier(eqId);
    }
    return 1 + bonus;
  }

  getEffectiveTowerRange(tower: TowerInstance): number {
    const stats = getTowerStats(tower.type, tower.tier, tower.specializationId);
    const baseRange = tower.type === 'barracks' ? (stats.rallyRange ?? stats.range) : stats.range;
    const synergyMult = this.getHeroSynergyMultiplier(tower);
    const equipRangeMult = this.getEquippedTowerRangeMult();
    const debuffMult =
      (tower.rangeDebuffTimer ?? 0) > 0 ? Math.max(0.35, tower.rangeDebuffMult ?? 1) : 1;
    if (tower.type === 'archer') {
      return Math.round(
        baseRange * this.state.modifiers.archerRangeMult * synergyMult * equipRangeMult * debuffMult,
      );
    }
    return Math.round(baseRange * synergyMult * equipRangeMult * debuffMult);
  }

  private getBaldurAuraBonus(pos: Vec2): number {
    const hero = this.state.hero;
    if (!hero || !hero.isAlive || hero.configId !== 'baldur') return 0;
    if (dist(hero.position, pos) > 150) return 0;
    return 0.25 + Math.floor((hero.level - 1) / 5) * 0.02;
  }

  private getEquippedTowerDamageMult(): number {
    let bonus = 0;
    for (const eqId of this.state.inventory.equipmentSlots) {
      if (!eqId) continue;
      const b = EQUIPMENT_MAP[eqId]?.bonuses;
      if (!b?.towerDamagePct) continue;
      bonus += b.towerDamagePct * this.getEquipmentLevelMultiplier(eqId);
    }
    return 1 + bonus;
  }

  private getEquippedTowerAttackSpeedMult(): number {
    let bonus = 0;
    for (const eqId of this.state.inventory.equipmentSlots) {
      if (!eqId) continue;
      const b = EQUIPMENT_MAP[eqId]?.bonuses;
      if (!b?.towerAttackSpeedPct) continue;
      bonus += b.towerAttackSpeedPct * this.getEquipmentLevelMultiplier(eqId);
    }
    return 1 + bonus;
  }

  getEffectiveTowerDamage(tower: TowerInstance): number {
    const stats = getTowerStats(tower.type, tower.tier, tower.specializationId);
    const oc = TOWER_CONFIGS[tower.type].overclock;
    let mult =
      (1 + tower.overclockLevel * oc.damageBonusPerLevel) *
      this.state.modifiers.towerDamageMult *
      this.getEquippedTowerDamageMult();
    if (tower.type === 'mage') {
      mult *= this.state.modifiers.mageDamageMult;
    }
    const baldurAura = this.getBaldurAuraBonus(tower.position);
    if (baldurAura > 0) {
      mult *= 1 + baldurAura;
    }
    const hornDmgMult =
      this.state.modifiers.goldenHornTimer > 0
        ? 1 + (CONSUMABLE_MAP.golden_horn?.values.damageBonus ?? 0.25)
        : 1.0;
    mult *= hornDmgMult * this.getHeroSynergyMultiplier(tower);
    return Math.round(stats.damage * mult);
  }

  getEffectiveTowerSplash(tower: TowerInstance): number {
    const stats = getTowerStats(tower.type, tower.tier, tower.specializationId);
    const baseSplash = stats.splashRadius ?? 0;
    if (baseSplash <= 0) return 0;
    if (tower.specializationId === 'sorcerer') {
      return baseSplash + Math.floor(tower.overclockLevel / 5) * 20;
    }
    if (tower.type === 'artillery') {
      return Math.round(baseSplash * this.state.modifiers.artillerySplashMult);
    }
    return baseSplash;
  }

  private getEquipmentTowerDiscount(): number {
    if (this.state.inventory.equipmentSlots.includes('fusion_sovereign_relic')) {
      return 0.15;
    }
    if (this.hasEquipped('tyrant_crown')) {
      return 0.1;
    }
    return 0;
  }

  getEffectiveEvolutionCost(baseCost: number): number {
    const discount = clamp(
      this.state.modifiers.t4EvolutionDiscount + this.getEquipmentTowerDiscount(),
      0,
      0.6,
    );
    return Math.max(10, Math.round(baseCost * (1 - discount)));
  }

  getEffectiveOverclockCost(type: TowerBaseType, currentLevel: number): number {
    const baseCost = getOverclockCost(type, currentLevel);
    const discount = clamp(
      this.state.modifiers.t4EvolutionDiscount + this.getEquipmentTowerDiscount(),
      0,
      0.6,
    );
    return Math.max(10, Math.round(baseCost * (1 - discount)));
  }

  getTotalStashCount(): number {
    const cTotal = Object.values(this.state.inventory.stashConsumables).reduce(
      (sum, n) => sum + n,
      0,
    );
    return cTotal + this.state.inventory.stashEquipment.length;
  }

  // ==================== LIFECYCLE & OVERLAYS ====================

  getStageNumber(mapId: string): number {
    const idx = MAP_LIST.findIndex((m) => m.id === mapId);
    return idx >= 0 ? idx + 1 : 1;
  }

  getUnlockedStage(): number {
    try {
      const raw = localStorage.getItem('castledefence_unlocked_stage_v1');
      const parsed = raw ? Number(raw) : 1;
      if (Number.isFinite(parsed) && parsed >= 1) {
        return Math.min(MAP_LIST.length, Math.floor(parsed));
      }
    } catch {
      // ignore storage errors
    }
    return 1;
  }

  private unlockNextStage(clearedStage: number): void {
    const nextUnlocked = Math.min(MAP_LIST.length, Math.max(this.getUnlockedStage(), clearedStage + 1));
    try {
      localStorage.setItem('castledefence_unlocked_stage_v1', String(nextUnlocked));
    } catch {
      // ignore storage errors
    }
    this.state.unlockedStage = nextUnlocked;
    this.syncPlayerProgress();
  }

  applyPlayerProfile(profile: PlayerProfile): void {
    const prevPlayerId = this.state.playerId;
    const safeUnlocked = Math.min(MAP_LIST.length, Math.max(1, Math.floor(profile.unlockedStage) || 1));
    this.state.playerId = profile.id;
    this.state.playerHighScore = Math.max(0, Math.floor(profile.highScore) || 0);
    this.state.unlockedStage = safeUnlocked;
    this.state.diamonds =
      profile.id === MASTER_PLAYER_ID
        ? MASTER_DIAMONDS
        : Math.max(0, Math.floor(profile.diamonds ?? DEFAULT_STARTING_DIAMONDS));
    try {
      localStorage.setItem('castledefence_unlocked_stage_v1', String(safeUnlocked));
    } catch {
      // ignore storage errors
    }
    if (this.state.gameMode === 'stage') {
      const currentStage = this.getStageNumber(this.state.selectedMapId);
      const keepSelected = prevPlayerId === profile.id && currentStage >= 1 && currentStage <= safeUnlocked;
      const targetStage = keepSelected ? currentStage : safeUnlocked;
      const stageMap = MAP_LIST[targetStage - 1];
      if (stageMap) {
        this.state.selectedMapId = stageMap.id;
        this.state.map = stageMap;
        this.state.stageIndex = targetStage;
        this.state.stageDifficultyMult = Number((1 + (targetStage - 1) * 0.05).toFixed(2));
        this.pathSystem = new PathSystem(stageMap);
      }
    }
    this.emit();
  }

  private grantDiamonds(amount: number): number {
    const gain = Math.max(0, Math.floor(amount));
    if (gain <= 0) return 0;
    this.state.sessionDiamondsEarned += gain;
    if (this.state.playerId === MASTER_PLAYER_ID) {
      this.state.diamonds = MASTER_DIAMONDS;
    } else {
      this.state.diamonds = Math.max(0, Math.floor(this.state.diamonds + gain));
    }
    this.syncPlayerProgress();
    return gain;
  }

  private getEffectiveMaxWaves(): number {
    if (this.state.map.maxWaves) {
      return this.state.map.maxWaves;
    }
    return this.state.gameMode === 'endless'
      ? Number.POSITIVE_INFINITY
      : (WAVE_SCALING_CONFIG.maxWaves ?? 100);
  }

  setGameMode(mode: GameMode): void {
    if (this.state.gameMode === mode) return;
    this.state.gameMode = mode;
    if (mode === 'stage') {
      const targetStage = Math.min(MAP_LIST.length, Math.max(1, this.state.unlockedStage));
      const stageMap = MAP_LIST[targetStage - 1];
      if (stageMap) {
        this.state.selectedMapId = stageMap.id;
        this.state.map = stageMap;
        this.state.stageIndex = targetStage;
        this.state.stageDifficultyMult = Number((1 + (targetStage - 1) * 0.05).toFixed(2));
        this.pathSystem = new PathSystem(stageMap);
      }
    }
    this.emit();
  }

  private syncPlayerProgress(): void {
    if (!this.state.playerId) return;
    this.state.playerHighScore = Math.max(this.state.playerHighScore, this.state.score);
    void savePlayerProgress(
      this.state.playerId,
      this.state.unlockedStage,
      this.state.playerHighScore,
      this.state.diamonds,
    );
  }

  selectHeroForLobby(heroId: HeroId): void {
    this.state.selectedHeroId = heroId;
    this.emit();
  }

  selectMapForLobby(mapId: string): void {
    const mapCfg = MAP_BY_ID[mapId];
    if (!mapCfg) return;
    const stageNum = this.getStageNumber(mapCfg.id);
    if (this.state.gameMode === 'stage' && stageNum > this.state.unlockedStage) {
      return;
    }
    this.state.selectedMapId = mapCfg.id;
    this.state.map = mapCfg;
    this.state.stageIndex = stageNum;
    this.state.stageDifficultyMult = Number((1 + (stageNum - 1) * 0.05).toFixed(2));
    this.pathSystem = new PathSystem(mapCfg);
    this.emit();
  }

  advanceToNextStage(): void {
    const nextIdx = Math.min(MAP_LIST.length - 1, this.state.stageIndex);
    const nextMap = MAP_LIST[nextIdx];
    if (!nextMap) return;
    this.startGame(this.state.selectedHeroId, nextMap.id);
  }

  startGame(heroId?: HeroId, mapId?: string): void {
    const chosenId = heroId ?? this.state.selectedHeroId;
    const chosenMapId = mapId ?? this.state.selectedMapId;
    this.pendingZombieRevives = [];
    this.state = this.createInitialState(chosenId, chosenMapId);
    this.state.hero = this.createHeroInstance(chosenId);
    this.recalculateHeroStats();
    this.state.hero.hp = this.state.hero.maxHp;
    this.state.phase = 'playing';
    this.emit();
  }

  returnToHeroSelect(): void {
    this.pendingZombieRevives = [];
    this.state = this.createInitialState(this.state.selectedHeroId, this.state.selectedMapId);
    this.emit();
  }

  openOverlay(overlay: OverlayModal): void {
    if (this.state.phase === 'game_over' || this.state.phase === 'reward_select') {
      return;
    }
    if (this.state.phase === 'hero_select' && overlay !== 'affinity' && overlay !== 'none') {
      return;
    }
    this.state.activeOverlay = this.state.activeOverlay === overlay ? 'none' : overlay;
    if (this.state.activeOverlay !== 'none') {
      this.state.interactionMode = { type: 'default' };
      this.state.lastShopNotice = null;
    }
    this.emit();
  }

  private createHeroInstance(heroId: HeroId): HeroInstance {
    const cfg = HERO_MAP[heroId];
    return {
      configId: heroId,
      level: 1,
      xp: 0,
      xpToNext: getHeroXpToNext(1),
      position: { ...this.state.map.heroSpawnPoint },
      moveTarget: null,
      hp: cfg.stats.maxHp,
      maxHp: cfg.stats.maxHp,
      mp: cfg.stats.maxMp ?? 160,
      maxMp: cfg.stats.maxMp ?? 160,
      manaBoostTimer: 0,
      isAlive: true,
      respawnTimer: 0,
      attackCooldown: 0,
      outOfCombatTimer: 0,
      skillCooldowns: [0, 0, 0],
      lv100SkillCooldowns: [0, 0, 0],
      engagedEnemyIds: [],
      targetEnemyId: null,
      consecutiveTargetId: null,
      consecutiveHits: 0,
      passiveBuffTimer: 0,
      damageReductionTimer: 0,
      bladeDanceTimer: 0,
      bladeDanceTickTimer: 0,
      berserkerTimer: 0,
      compassCharge: 0,
      rewindHistory: [],
      rewindSampleTimer: 0,
      rewindUsedThisWave: false,
      tyrantStacks: 0,
      eclipseDarkForm: false,
      adaptiveResistType: null,
      terrakBonusDamage: 0,
      terrakBonusSkillPct: 0,
      terrakWallTimer: 0,
      autoSkillTimer: 0,
      autoSkillNextSlot: 1,
      autoCastSlots: [false, false, false],
      statusEffects: [],
      equippedItemIds: [null, null, null, null],
    };
  }

  private recalculateHeroStats(): void {
    const hero = this.state.hero;
    if (!hero) return;
    const computed = this.getHeroComputedStats();
    if (!computed) return;

    const prevMax = hero.maxHp;
    const hpRatio = prevMax > 0 ? hero.hp / prevMax : 1;
    hero.maxHp = computed.maxHp;
    const prevMaxMp = hero.maxMp;
    const mpRatio = prevMaxMp > 0 ? hero.mp / prevMaxMp : 1;
    hero.maxMp = computed.maxMp;
    if (hero.isAlive) {
      hero.hp = clamp(Math.round(computed.maxHp * hpRatio), 1, computed.maxHp);
      hero.mp = clamp(Math.round(computed.maxMp * mpRatio), 0, computed.maxMp);
    }
    hero.equippedItemIds = [
      this.state.inventory.equipmentSlots[0],
      this.state.inventory.equipmentSlots[1],
      this.state.inventory.equipmentSlots[2],
      this.state.inventory.equipmentSlots[3],
    ];
    for (const tower of this.state.towers) {
      if (tower.type === 'barracks') {
        this.syncBarracksSoldiers(tower, false);
      } else if (tower.specializationId === 'sorcerer') {
        this.syncSorcererGolem(tower, false);
      }
    }
  }

  private grantHeroXp(amount: number): void {
    const hero = this.state.hero;
    if (!hero || !hero.isAlive || amount <= 0) return;
    if (hero.level >= HERO_LEVELING_CONFIG.maxLevel) return;

    const computed = this.getHeroComputedStats();
    const waveNum = Math.max(1, this.state.wave?.currentWave ?? 1);
    const waveXpMult = 1 + (waveNum - 1) * HERO_LEVELING_CONFIG.xpWaveBonusPerWave;
    const scaledAmount = Math.max(
      1,
      Math.round(amount * (computed?.xpGainMult ?? 1) * waveXpMult),
    );
    hero.xp += scaledAmount;
    let leveledUp = false;

    while (
      hero.level < HERO_LEVELING_CONFIG.maxLevel &&
      hero.xpToNext > 0 &&
      hero.xp >= hero.xpToNext
    ) {
      hero.xp -= hero.xpToNext;
      hero.level += 1;
      hero.xpToNext = getHeroXpToNext(hero.level);
      leveledUp = true;

      this.recalculateHeroStats();
      // Heal 35% of new Max HP and Max MP on Level Up!
      hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * 0.35));
      hero.mp = Math.min(hero.maxMp, hero.mp + Math.round(hero.maxMp * 0.35));

      this.spawnVisualEffect({
        kind: 'horn_wave',
        position: { ...hero.position },
        radius: 68,
        color: '#facc15',
        duration: 0.65,
      });
      this.spawnParticles(hero.position, 18, '#fde047', 55, 165, 3, 5.5, 0.55, 50);
      this.spawnFloatingText(
        hero.level === HERO_LEVELING_CONFIG.maxLevel
          ? `👑 MAX LEVEL! Lv.${hero.level}`
          : `⭐ LEVEL UP! Lv.${hero.level}`,
        { x: hero.position.x, y: hero.position.y - 26 },
        '#fde047',
        { fontSize: 16, scalePop: true, vy: -34 },
      );
      const unlockedSlot =
        hero.level === getHeroSkillUnlockLevel(1)
          ? 1
          : hero.level === getHeroSkillUnlockLevel(2)
            ? 2
            : hero.level === getHeroSkillUnlockLevel(3)
              ? 3
              : null;
      if (unlockedSlot) {
        const unlockedSk = HERO_MAP[hero.configId].skills[unlockedSlot - 1];
        this.spawnFloatingText(
          `🔓 [${unlockedSlot}번 스킬] ${unlockedSk.name} 해금!`,
          { x: hero.position.x, y: hero.position.y - 46 },
          '#4ade80',
          { fontSize: 15, scalePop: true, vy: -30 },
        );
      }
      this.emitSound('evolve');
    }

    if (hero.level >= HERO_LEVELING_CONFIG.maxLevel) {
      hero.xp = 0;
      hero.xpToNext = 0;
    }

    if (leveledUp) {
      this.emit();
    }
  }

  setSpeed(speed: GameSpeed): void {
    this.state.speed = speed;
    this.emit();
  }

  togglePause(): void {
    if (this.state.phase === 'playing') {
      this.state.phase = 'paused';
      this.emit();
    } else if (this.state.phase === 'paused') {
      this.state.phase = 'playing';
      this.emit();
    }
  }

  // ==================== INVENTORY, EQUIPMENT & CONSUMABLES ====================

  equipEquipmentToSlot(stashIndex: number, slotIndex: EquipmentSlotIndex): boolean {
    const stash = this.state.inventory.stashEquipment;
    if (stashIndex < 0 || stashIndex >= stash.length) return false;

    const itemId = stash[stashIndex];
    const previous = this.state.inventory.equipmentSlots[slotIndex];
    stash.splice(stashIndex, 1);
    if (previous) {
      stash.push(previous);
    }
    this.state.inventory.equipmentSlots[slotIndex] = itemId;
    this.recalculateHeroStats();

    if (this.state.hero) {
      const cfg = EQUIPMENT_MAP[itemId];
      this.spawnFloatingText(`${cfg.icon} ${cfg.shortLabel} 장착!`, this.state.hero.position, cfg.color);
    }
    this.emit();
    return true;
  }

  equipEquipmentFromStash(stashIndex: number): boolean {
    const stash = this.state.inventory.stashEquipment;
    if (stashIndex < 0 || stashIndex >= stash.length) return false;
    const emptySlot = this.state.inventory.equipmentSlots.findIndex((s) => s === null);
    if (emptySlot < 0) {
      if (this.state.hero) {
        this.spawnFloatingText('장비 슬롯이 가득 찼습니다 (4/4)', this.state.hero.position, '#fbbf24');
      }
      this.emit();
      return false;
    }
    return this.equipEquipmentToSlot(stashIndex, emptySlot as EquipmentSlotIndex);
  }

  equipEquipmentById(itemId: EquipmentId): boolean {
    const stashIndex = this.state.inventory.stashEquipment.indexOf(itemId);
    if (stashIndex < 0) return false;
    return this.equipEquipmentFromStash(stashIndex);
  }

  unequipEquipmentById(itemId: EquipmentId): boolean {
    const slotIndex = this.state.inventory.equipmentSlots.indexOf(itemId);
    if (slotIndex < 0) return false;
    return this.unequipEquipmentSlot(slotIndex as EquipmentSlotIndex);
  }

  unequipEquipmentSlot(slotIndex: EquipmentSlotIndex): boolean {
    const current = this.state.inventory.equipmentSlots[slotIndex];
    if (!current) return false;
    this.state.inventory.equipmentSlots[slotIndex] = null;
    this.state.inventory.stashEquipment.push(current);
    this.recalculateHeroStats();
    this.emit();
    return true;
  }

  equipConsumableToQuickSlot(itemId: ConsumableId, slotIndex: 0 | 1 | 2): boolean {
    const stashCount = this.state.inventory.stashConsumables[itemId] ?? 0;
    if (stashCount <= 0) return false;

    const slot = this.state.inventory.quickSlots[slotIndex];

    if (slot.itemId === itemId) {
      slot.charges += stashCount;
      this.state.inventory.stashConsumables[itemId] = 0;
      this.emit();
      return true;
    }

    // Return existing quickslot charges to stash
    if (slot.itemId && slot.charges > 0) {
      this.state.inventory.stashConsumables[slot.itemId] =
        (this.state.inventory.stashConsumables[slot.itemId] ?? 0) + slot.charges;
    }

    slot.itemId = itemId;
    slot.charges = stashCount;
    slot.cooldownRemaining = 0;
    this.state.inventory.stashConsumables[itemId] = 0;
    this.emit();
    return true;
  }

  unequipQuickSlot(slotIndex: 0 | 1 | 2): boolean {
    const slot = this.state.inventory.quickSlots[slotIndex];
    if (!slot.itemId) return false;
    if (slot.charges > 0) {
      this.state.inventory.stashConsumables[slot.itemId] =
        (this.state.inventory.stashConsumables[slot.itemId] ?? 0) + slot.charges;
    }
    slot.itemId = null;
    slot.charges = 0;
    slot.cooldownRemaining = 0;
    if (
      this.state.interactionMode.type === 'use_consumable' &&
      this.state.interactionMode.slotIndex === slotIndex
    ) {
      this.state.interactionMode = { type: 'default' };
    }
    this.emit();
    return true;
  }

  activateQuickSlot(slotIndex: 0 | 1 | 2): boolean {
    if (this.state.phase !== 'playing') return false;
    const slot = this.state.inventory.quickSlots[slotIndex];
    if (!slot.itemId || slot.charges <= 0 || slot.cooldownRemaining > 0) {
      return false;
    }

    // Close modal if open
    this.state.activeOverlay = 'none';

    const cfg = CONSUMABLE_MAP[slot.itemId];
    if (cfg.targetMode === 'instant') {
      return this.executeConsumable(slotIndex);
    }

    // Toggle targeting mode if already active for same slot
    if (
      this.state.interactionMode.type === 'use_consumable' &&
      this.state.interactionMode.slotIndex === slotIndex
    ) {
      this.state.interactionMode = { type: 'default' };
      this.emit();
      return true;
    }

    this.state.interactionMode = { type: 'use_consumable', slotIndex };
    this.emit();
    return true;
  }

  private executeConsumable(slotIndex: 0 | 1 | 2, worldPos?: Vec2): boolean {
    const slot = this.state.inventory.quickSlots[slotIndex];
    if (!slot.itemId || slot.charges <= 0 || slot.cooldownRemaining > 0) return false;

    const itemId = slot.itemId;
    const cfg = CONSUMABLE_MAP[itemId];

    if (itemId === 'healing_potion') {
      const hero = this.state.hero;
      const healRatio = cfg.values.healRatio ?? 0.8;
      const reviveHpRatio = cfg.values.reviveHpRatio ?? 0.6;
      const reviveMpRatio = cfg.values.reviveMpRatio ?? 0.5;
      const radius = cfg.radius ?? 320;
      const wasHeroAlive = Boolean(hero && hero.isAlive);
      const origin =
        hero && wasHeroAlive ? { ...hero.position } : { ...MAP_CONFIG.chokePoint.position };
      let healedCount = 0;

      if (hero && !wasHeroAlive) {
        hero.isAlive = true;
        hero.respawnTimer = 0;
        const computed = this.getHeroComputedStats();
        if (computed) {
          hero.maxHp = computed.maxHp;
          hero.maxMp = computed.maxMp;
        }
        hero.hp = Math.max(1, Math.round(hero.maxHp * reviveHpRatio));
        hero.mp = Math.min(hero.maxMp, Math.max(hero.mp, Math.round(hero.maxMp * reviveMpRatio)));
        hero.position = { ...this.state.map.heroSpawnPoint };
        hero.moveTarget = null;
        hero.engagedEnemyIds = [];
        this.spawnVisualEffect({
          kind: 'heal',
          position: { ...hero.position },
          radius: 56,
          color: '#4ade80',
          duration: 0.7,
        });
        this.spawnFloatingText(
          `✨ 즉시 부활! (+${hero.hp} HP)`,
          { x: hero.position.x, y: hero.position.y - 20 },
          '#86efac',
          { fontSize: 15, scalePop: true },
        );
        healedCount++;
      } else if (hero && wasHeroAlive) {
        const amt = Math.round(hero.maxHp * healRatio);
        hero.hp = Math.min(hero.maxHp, hero.hp + amt);
        this.spawnVisualEffect({
          kind: 'heal',
          position: { ...hero.position },
          radius: 42,
          color: '#4ade80',
          duration: 0.55,
        });
        this.spawnFloatingText(`+${amt} HP`, hero.position, '#4ade80');
        healedCount++;
      }

      for (const soldier of this.state.soldiers) {
        if (!soldier.isAlive) continue;
        if (wasHeroAlive && dist(origin, soldier.position) > radius) continue;
        const amt = Math.round(soldier.maxHp * healRatio);
        soldier.hp = Math.min(soldier.maxHp, soldier.hp + amt);
        this.spawnVisualEffect({
          kind: 'heal',
          position: { ...soldier.position },
          radius: 22,
          color: '#22c55e',
          duration: 0.5,
        });
        healedCount++;
      }

      this.spawnVisualEffect({
        kind: 'heal',
        position: origin,
        radius,
        color: '#22c55e',
        duration: 0.65,
      });
      this.spawnFloatingText(
        `🧪 치유의 물약! (${healedCount}명 ${wasHeroAlive ? '회복' : '부활·회복'})`,
        { x: origin.x, y: origin.y - 24 },
        '#86efac',
      );
      this.emitSound('heal');
    } else if (itemId === 'mana_potion') {
      const hero = this.state.hero;
      if (!hero || !hero.isAlive) {
        this.spawnFloatingText('영웅이 생존해 있어야 사용할 수 있습니다', MAP_CONFIG.chokePoint.position, '#93c5fd');
        return false;
      }
      const manaRatio = cfg.values.manaRatio ?? 1.0;
      const duration = cfg.duration ?? 8.0;
      const regenMult = cfg.values.regenMult ?? 2.5;
      const amt = Math.round(hero.maxMp * manaRatio);
      hero.mp = Math.min(hero.maxMp, hero.mp + amt);
      hero.manaBoostTimer = Math.max(hero.manaBoostTimer ?? 0, duration);
      this.spawnVisualEffect({
        kind: 'ring',
        position: { ...hero.position },
        radius: 54,
        color: '#38bdf8',
        duration: 0.6,
      });
      this.spawnParticles(hero.position, 22, '#38bdf8', 45, 140, 2.2, 4.4, 0.55, -25);
      this.spawnFloatingText(
        `🔷 마나의 물약! (+${amt} MP · 재생 ${regenMult}배)`,
        { x: hero.position.x, y: hero.position.y - 26 },
        '#7dd3fc',
        { fontSize: 15, scalePop: true },
      );
      this.emitSound('heal');
    } else if (itemId === 'frost_bomb') {
      if (!worldPos) return false;
      const radius = cfg.radius ?? 190;
      const duration = cfg.duration ?? 5.0;
      const slowDur = cfg.values.slowDuration ?? 8.0;
      const slowRatio = cfg.values.slowRatio ?? 0.5;
      let frozenCount = 0;

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        if (dist(worldPos, enemy.position) <= radius + enemy.radius) {
          const existing = enemy.statusEffects.find((s) => s.type === 'freeze');
          if (existing) {
            existing.remaining = Math.max(existing.remaining, duration);
            existing.duration = duration;
          } else {
            enemy.statusEffects.push({
              type: 'freeze',
              remaining: duration,
              duration,
              potency: 1,
            });
          }
          this.applyStatusEffect(enemy, 'slow', slowDur, slowRatio);
          frozenCount++;
        }
      }

      this.spawnVisualEffect({
        kind: 'frost_burst',
        position: { ...worldPos },
        radius,
        color: '#38bdf8',
        duration: 0.6,
      });
      this.spawnFloatingText(
        `❄️ 빙결 폭탄! (${frozenCount}명 ${duration}s 빙결 + 둔화)`,
        worldPos,
        '#7dd3fc',
      );
      this.spawnParticles(worldPos, 16, '#7dd3fc', 60, 180, 2.5, 5, 0.55, 40);
      this.triggerScreenShake(6, 0.22);
      this.emitSound('freeze');
    } else if (itemId === 'golden_horn') {
      const duration = cfg.duration ?? 12.0;
      const spdPct = Math.round((cfg.values.attackSpeedBonus ?? 0.5) * 100);
      const dmgPct = Math.round((cfg.values.damageBonus ?? 0.25) * 100);
      this.state.modifiers.goldenHornTimer = Math.max(
        this.state.modifiers.goldenHornTimer,
        duration,
      );
      const origin = this.state.hero?.isAlive
        ? { ...this.state.hero.position }
        : { ...MAP_CONFIG.chokePoint.position };
      this.spawnVisualEffect({
        kind: 'horn_wave',
        position: origin,
        radius: 170,
        color: '#facc15',
        duration: 0.7,
      });
      this.spawnFloatingText(
        `🎺 황금의 나팔! 공속+${spdPct}% · 공격+${dmgPct}% · 골드 2배 (${duration}s)`,
        { x: MAP_CONFIG.width / 2, y: 110 },
        '#fde047',
      );
      this.emitSound('horn');
    } else if (itemId === 'thunder_scroll') {
      if (!worldPos) return false;
      const radius = cfg.radius ?? 190;
      const hpPct = cfg.values.hpPct ?? 0.4;
      const bossHpPct = cfg.values.bossHpPct ?? 0.15;
      const stunDur = cfg.duration ?? 3.0;
      let hits = 0;

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        if (dist(worldPos, enemy.position) <= radius + enemy.radius) {
          const dmg = enemy.maxHp * (enemy.archetype === 'boss' ? bossHpPct : hpPct);
          this.applyDamageToEnemy(enemy, dmg, 'true', 'consumable');
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'stun', stunDur, 1);
          }
          hits++;
        }
      }

      this.spawnVisualEffect({
        kind: 'lightning_chain',
        position: { x: worldPos.x, y: worldPos.y - 160 },
        endPosition: { ...worldPos },
        points: [
          { x: worldPos.x, y: worldPos.y - 160 },
          { x: worldPos.x - 18, y: worldPos.y - 80 },
          { x: worldPos.x + 14, y: worldPos.y - 36 },
          { ...worldPos },
        ],
        radius,
        color: '#facc15',
        duration: 0.45,
      });
      this.spawnVisualEffect({
        kind: 'ring',
        position: { ...worldPos },
        radius,
        color: '#fde047',
        duration: 0.5,
      });
      this.spawnParticles(worldPos, 20, '#fde047', 65, 210, 2.5, 5.5, 0.5, 70);
      this.spawnFloatingText(`⚡ 천둥 심판! (${hits}명 고정피해 · ${stunDur}s 기절)`, worldPos, '#fef08a', {
        fontSize: 15,
        scalePop: true,
      });
      this.triggerScreenShake(9, 0.28, 0.02, worldPos);
      this.emitSound('lightning');
    } else if (itemId === 'meteor_flask') {
      if (!worldPos) return false;
      const radius = cfg.radius ?? 185;
      const hpPct = cfg.values.hpPct ?? 0.35;
      const bossHpPct = cfg.values.bossHpPct ?? 0.14;
      const burnDur = cfg.duration ?? 6.0;
      const burnPct = cfg.values.burnPctPerSec ?? 0.07;
      const bossBurnPct = cfg.values.bossBurnPctPerSec ?? 0.03;
      let hits = 0;

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        if (dist(worldPos, enemy.position) <= radius + enemy.radius) {
          const dmg = enemy.maxHp * (enemy.archetype === 'boss' ? bossHpPct : hpPct);
          const burnDps = enemy.maxHp * (enemy.archetype === 'boss' ? bossBurnPct : burnPct);
          this.applyDamageToEnemy(enemy, dmg, 'true', 'consumable');
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'burn', burnDur, burnDps);
          }
          hits++;
        }
      }

      this.spawnVisualEffect({
        kind: 'meteor',
        position: { ...worldPos },
        radius,
        color: '#fb923c',
        duration: 0.6,
      });
      this.spawnParticles(worldPos, 24, '#f97316', 65, 215, 3, 6.2, 0.58, 110);
      this.emitJuice({ type: 'explosion', position: worldPos, radius, isMeteor: true, isHeavy: true });
      this.spawnFloatingText(`☄️ 화염 폭격! (${hits}명 고정폭발 · ${burnDur}s 화상)`, worldPos, '#fdba74', {
        fontSize: 15,
        scalePop: true,
      });
      this.triggerScreenShake(11, 0.34, 0.022, worldPos);
      this.emitSound('explosion');
    } else if (itemId === 'guardian_barricade') {
      if (!worldPos) return false;
      const proj = this.pathSystem.projectToNearestPath(worldPos);
      const anchor = proj.distanceFromQuery <= 75 ? { ...proj.point } : { ...worldPos };
      const baseHp = cfg.values.baseHp ?? 1200;
      const minHp = cfg.values.minHp ?? 1500;
      const waveNum = Math.max(1, this.state.wave.currentWave);
      const diffMult = this.state.stageDifficultyMult ?? 1;
      const maxHp = Math.max(minHp, Math.round(baseHp * getWaveHpScale(waveNum) * diffMult));
      const barricadeArmor = cfg.values.armor ?? 0.55;
      const duration = cfg.duration ?? 10.0;
      const auraRadius = cfg.radius ?? 150;
      const auraArmorBonus = cfg.values.auraArmorBonus ?? 0.3;
      const blockCapacity = cfg.values.blockCapacity ?? 8;
      const barricadeId = this.nextId('barricade');

      const blockedIds: string[] = [];
      for (const enemy of this.state.enemies) {
        if (blockedIds.length >= blockCapacity) break;
        if (enemy.hp <= 0 || enemy.isFlying || enemy.blockedById !== null) continue;
        if (dist(anchor, enemy.position) <= 68 + enemy.radius) {
          enemy.blockedById = barricadeId;
          enemy.blockedByKind = 'soldier';
          blockedIds.push(enemy.id);
        }
      }

      this.state.soldiers.push({
        id: barricadeId,
        towerId: 'consumable_barricade',
        slotIndex: 0,
        position: { ...anchor },
        homeOffset: { x: 0, y: 0 },
        hp: maxHp,
        maxHp,
        armor: barricadeArmor,
        damage: 0,
        attackInterval: 99,
        attackCooldown: 0,
        moveSpeed: 0,
        respawnTimer: 0,
        outOfCombatTimer: 0,
        isAlive: true,
        engagedEnemyId: blockedIds[0] ?? null,
        canHitAir: false,
        rangedAttackRange: 0,
        rangedDamage: 0,
        critChance: 0,
        critMultiplier: 1,
        healCooldown: 0,
        isPaladin: false,
        isBarbarian: false,
        isBarricade: true,
        auraArmorBonus,
        auraRadius,
        blockCapacity,
        blockedEnemyIds: blockedIds,
        isTemporary: true,
        remainingLifetime: duration,
        maxLifetime: duration,
        rallyAnchor: { ...anchor },
      });

      this.spawnVisualEffect({
        kind: 'summon_burst',
        position: anchor,
        radius: auraRadius,
        color: '#60a5fa',
        duration: 0.65,
      });
      this.spawnParticles(anchor, 20, '#93c5fd', 50, 165, 2.5, 5.2, 0.52, -45);
      this.spawnFloatingText(
        `🛡️ 수호의 성벽! (HP ${maxHp.toLocaleString()} · ${duration}s · 방어+${Math.round(auraArmorBonus * 100)}%)`,
        { x: anchor.x, y: anchor.y - 24 },
        '#93c5fd',
        { fontSize: 15, scalePop: true },
      );
      this.triggerScreenShake(7, 0.24, 0.015, anchor);
      this.emitSound('build');
    } else if (itemId === 'corrosive_poison') {
      if (!worldPos) return false;
      const radius = cfg.radius ?? 190;
      const duration = cfg.duration ?? 8.0;
      const poisonPct = cfg.values.poisonPctPerSec ?? 0.06;
      const bossPoisonPct = cfg.values.bossPoisonPctPerSec ?? 0.025;
      const armorShred = cfg.values.armorShred ?? 0.45;
      const mrShred = cfg.values.mrShred ?? 0.45;
      let hits = 0;

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        if (dist(worldPos, enemy.position) <= radius + enemy.radius) {
          const poisonDps = enemy.maxHp * (enemy.archetype === 'boss' ? bossPoisonPct : poisonPct);
          this.applyStatusEffect(enemy, 'poison', duration, poisonDps);
          this.applyStatusEffect(enemy, 'armor_shred', duration, armorShred);
          this.applyStatusEffect(enemy, 'mr_shred', duration, mrShred);
          hits++;
        }
      }

      this.spawnVisualEffect({
        kind: 'vines',
        position: { ...worldPos },
        radius,
        color: '#84cc16',
        duration: 0.75,
      });
      this.spawnVisualEffect({
        kind: 'ring',
        position: { ...worldPos },
        radius,
        color: '#a3e635',
        duration: 0.6,
      });
      this.spawnParticles(worldPos, 26, '#84cc16', 50, 175, 2.6, 5.8, 0.6, -35);
      this.spawnFloatingText(
        `☠️ 부식의 맹독! (${hits}명 방/마저 -${Math.round(armorShred * 100)}%)`,
        worldPos,
        '#bef264',
        { fontSize: 15, scalePop: true },
      );
      this.triggerScreenShake(6, 0.22);
      this.emitSound('magic');
    } else if (itemId === 'gravity_singularity') {
      if (!worldPos) return false;
      const radius = cfg.radius ?? 220;
      const slowDur = cfg.duration ?? 4.0;
      const slowRatio = cfg.values.slowRatio ?? 0.65;
      const stunDur = cfg.values.stunDuration ?? 1.5;
      const resistShred = cfg.values.resistShred ?? 0.25;
      let pulled = 0;

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        if (dist(worldPos, enemy.position) <= radius + enemy.radius) {
          // Release melee blocks cleanly before pulling into singularity center
          if (enemy.blockedById !== null) {
            if (enemy.blockedByKind === 'hero' && this.state.hero) {
              this.state.hero.engagedEnemyIds = this.state.hero.engagedEnemyIds.filter(
                (id) => id !== enemy.id,
              );
            } else if (enemy.blockedByKind === 'soldier') {
              const blocker = this.state.soldiers.find((s) => s.id === enemy.blockedById);
              if (blocker) {
                if (blocker.engagedEnemyId === enemy.id) blocker.engagedEnemyId = null;
                if (blocker.blockedEnemyIds) {
                  blocker.blockedEnemyIds = blocker.blockedEnemyIds.filter((id) => id !== enemy.id);
                }
              }
            }
            enemy.blockedById = null;
            enemy.blockedByKind = null;
          }

          const proj = this.pathSystem.projectPointOntoPath(enemy.pathId, worldPos);
          enemy.distanceTraveled = clamp(proj.distanceAlongPath, 0, enemy.totalPathLength - 12);
          const angle = (pulled * 2.39996) % (Math.PI * 2);
          const jitter = Math.min(10, pulled * 1.4);
          enemy.position = {
            x: worldPos.x + Math.cos(angle) * jitter,
            y: worldPos.y + Math.sin(angle) * jitter,
          };
          this.applyStatusEffect(enemy, 'slow', slowDur, slowRatio);
          this.applyStatusEffect(enemy, 'stun', stunDur, 1);
          this.applyStatusEffect(enemy, 'armor_shred', slowDur, resistShred);
          this.applyStatusEffect(enemy, 'mr_shred', slowDur, resistShred);
          pulled++;
        }
      }

      this.spawnVisualEffect({
        kind: 'void_portal',
        position: { ...worldPos },
        radius: radius * 0.55,
        color: '#8b5cf6',
        duration: 0.75,
      });
      this.spawnVisualEffect({
        kind: 'ring',
        position: { ...worldPos },
        radius,
        color: '#c4b5fd',
        duration: 0.55,
      });
      this.spawnParticles(worldPos, 28, '#a78bfa', 70, 210, 2.5, 5.5, 0.58, 0);
      this.spawnFloatingText(
        `🧲 중력 특이점! (${pulled}명 집결 · 기절 ${stunDur}s · 방/마저 -${Math.round(resistShred * 100)}%)`,
        worldPos,
        '#ddd6fe',
        { fontSize: 15, scalePop: true },
      );
      this.triggerScreenShake(9, 0.28, 0.02, worldPos);
      this.emitSound('teleport');
    } else if (itemId === 'berserker_elixir') {
      const hero = this.state.hero;
      const radius = cfg.radius ?? 320;
      const duration = cfg.duration ?? 10.0;
      const origin =
        hero && hero.isAlive ? { ...hero.position } : { ...MAP_CONFIG.chokePoint.position };
      let buffed = 0;

      if (hero && hero.isAlive) {
        hero.berserkerTimer = Math.max(hero.berserkerTimer, duration);
        buffed++;
      }

      for (const soldier of this.state.soldiers) {
        if (!soldier.isAlive || soldier.isBarricade) continue;
        if (dist(origin, soldier.position) <= radius) {
          soldier.berserkerTimer = Math.max(soldier.berserkerTimer ?? 0, duration);
          buffed++;
        }
      }

      this.spawnVisualEffect({
        kind: 'horn_wave',
        position: origin,
        radius,
        color: '#ef4444',
        duration: 0.7,
      });
      this.spawnParticles(origin, 26, '#f87171', 55, 190, 2.8, 5.6, 0.58, -50);
      this.spawnFloatingText(
        `🩸 광전사의 비약! (${buffed}명 공+${Math.round((cfg.values.damageBonus ?? 0.6) * 100)}% · 공속+${Math.round((cfg.values.attackSpeedBonus ?? 0.4) * 100)}% · 스킬+${Math.round((cfg.values.skillDamageBonus ?? 0.4) * 100)}%)`,
        { x: origin.x, y: origin.y - 26 },
        '#fca5a5',
        { fontSize: 15, scalePop: true },
      );
      this.triggerScreenShake(7, 0.24, 0.015, origin);
      this.emitSound('horn');
    } else if (itemId === 'gale_scroll') {
      if (!worldPos) return false;
      const radius = cfg.radius ?? 210;
      const slowDur = cfg.duration ?? 3.0;
      const slowRatio = cfg.values.slowRatio ?? 0.55;
      const normalKb = cfg.values.knockbackDistance ?? 220;
      const bossKb = cfg.values.bossKnockbackDistance ?? 90;
      const hpPct = cfg.values.hpPct ?? 0.15;
      const bossHpPct = cfg.values.bossHpPct ?? 0.05;
      let pushed = 0;

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        if (dist(worldPos, enemy.position) <= radius + enemy.radius) {
          if (enemy.blockedById !== null) {
            if (enemy.blockedByKind === 'hero' && this.state.hero) {
              this.state.hero.engagedEnemyIds = this.state.hero.engagedEnemyIds.filter(
                (id) => id !== enemy.id,
              );
            } else if (enemy.blockedByKind === 'soldier') {
              const blocker = this.state.soldiers.find((s) => s.id === enemy.blockedById);
              if (blocker) {
                if (blocker.engagedEnemyId === enemy.id) blocker.engagedEnemyId = null;
                if (blocker.blockedEnemyIds) {
                  blocker.blockedEnemyIds = blocker.blockedEnemyIds.filter((id) => id !== enemy.id);
                }
              }
            }
            enemy.blockedById = null;
            enemy.blockedByKind = null;
          }

          const kb = enemy.archetype === 'boss' ? bossKb : normalKb;
          enemy.distanceTraveled = Math.max(0, enemy.distanceTraveled - kb);
          enemy.position = this.pathSystem.samplePosition(enemy.pathId, enemy.distanceTraveled);
          const dmg = enemy.maxHp * (enemy.archetype === 'boss' ? bossHpPct : hpPct);
          this.applyDamageToEnemy(enemy, dmg, 'true', 'consumable');
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'slow', slowDur, slowRatio);
          }
          pushed++;
        }
      }

      this.spawnVisualEffect({
        kind: 'ring',
        position: { ...worldPos },
        radius,
        color: '#2dd4bf',
        duration: 0.55,
      });
      this.spawnVisualEffect({
        kind: 'taunt_wave',
        position: { ...worldPos },
        radius: radius * 0.78,
        color: '#99f6e4',
        duration: 0.5,
      });
      this.spawnParticles(worldPos, 28, '#5eead4', 80, 240, 2.4, 5.2, 0.55, -20);
      this.spawnFloatingText(
        `🌪️ 돌풍의 두루마리! (${pushed}명 격퇴 · 고정피해)`,
        worldPos,
        '#99f6e4',
        { fontSize: 15, scalePop: true },
      );
      this.triggerScreenShake(8, 0.26, 0.018, worldPos);
      this.emitSound('skill');
    } else if (itemId === 'tsar_bomba') {
      const bossHpPct = cfg.values.bossHpPct ?? 0.4;
      const mapCenter = { x: this.state.map.width / 2, y: this.state.map.height / 2 };
      const blastRadius = Math.hypot(this.state.map.width, this.state.map.height) * 0.65;

      this.pendingTsarBombaDrops.push({
        remaining: 0.8,
        bossHpPct,
        mapCenter,
      });

      this.spawnVisualEffect({
        kind: 'tsar_bomba_blast',
        position: mapCenter,
        radius: blastRadius,
        color: '#fef08a',
        duration: 3.2,
      });
      this.spawnFloatingText('☢️ 차르 봄바 투하!', { x: mapCenter.x, y: 120 }, '#fde047', {
        fontSize: 18,
        scalePop: true,
      });
      this.emitSound('skill');
    }

    slot.charges -= 1;
    slot.cooldownRemaining = cfg.cooldown;
    if (slot.charges <= 0) {
      slot.itemId = null;
      slot.charges = 0;
      slot.cooldownRemaining = 0;
    }

    this.state.interactionMode = { type: 'default' };
    this.emit();
    return true;
  }

  getConsumableSellDiamonds(itemId: ConsumableId): number {
    const cfg = CONSUMABLE_MAP[itemId];
    if (!cfg) return 0;
    return Math.max(10, Math.round(cfg.shopCost * 0.5));
  }

  sellConsumable(itemId: ConsumableId): boolean {
    const cfg = CONSUMABLE_MAP[itemId];
    if (!cfg) return false;

    const inv = this.state.inventory;
    if ((inv.stashConsumables[itemId] ?? 0) > 0) {
      inv.stashConsumables[itemId] -= 1;
    } else {
      const slot = inv.quickSlots.find((s) => s.itemId === itemId && s.charges > 0);
      if (!slot) return false;
      slot.charges -= 1;
      if (slot.charges <= 0) {
        slot.itemId = null;
        slot.charges = 0;
        slot.cooldownRemaining = 0;
      }
    }

    const diamonds = this.getConsumableSellDiamonds(itemId);
    if (diamonds > 0) {
      this.grantDiamonds(diamonds);
    }
    this.state.lastShopNotice = `💎 ${cfg.icon} [${cfg.name}] 1개 판매 완료! (💎 +${diamonds})`;
    const fxPos = this.state.hero?.position ?? { x: MAP_CONFIG.width / 2, y: 130 };
    this.spawnFloatingText(`💎 ${cfg.icon} ${cfg.name} 판매 (+${diamonds}💎)`, fxPos, '#38bdf8', {
      fontSize: 14,
      scalePop: true,
    });
    this.emitSound('coin');
    this.emit();
    return true;
  }

  getEquipmentSellDiamonds(itemId: EquipmentId): number {
    const cfg = EQUIPMENT_MAP[itemId];
    if (!cfg) return 0;
    if (cfg.isMythic) {
      const familyCost = BASE_EQUIPMENT_LIST.filter((e) => e.family === cfg.family).reduce(
        (sum, e) => sum + e.shopCost,
        0,
      );
      return Math.max(250, Math.round(familyCost * 2 * 0.5));
    }
    const lv = this.getEquipmentLevel(itemId);
    const totalInvested = lv >= 2 ? cfg.shopCost * 2 : cfg.shopCost;
    return Math.max(50, Math.round(totalInvested * 0.5));
  }

  sellEquipmentFromStash(stashIndex: number): boolean {
    const stash = this.state.inventory.stashEquipment;
    if (stashIndex < 0 || stashIndex >= stash.length) return false;
    const itemId = stash[stashIndex];
    const cfg = EQUIPMENT_MAP[itemId];
    const diamonds = this.getEquipmentSellDiamonds(itemId);
    stash.splice(stashIndex, 1);
    delete this.state.inventory.equipmentLevels[itemId];
    if (diamonds > 0) {
      this.grantDiamonds(diamonds);
    }
    const fxPos = this.state.hero?.position ?? { x: MAP_CONFIG.width / 2, y: 130 };
    if (cfg) {
      this.state.lastShopNotice = `💎 ${cfg.icon} [${cfg.name}] 판매 완료! (💎 +${diamonds})`;
      this.spawnFloatingText(`💎 ${cfg.icon} ${cfg.name} 판매 (+${diamonds}💎)`, fxPos, '#38bdf8', {
        fontSize: 14,
        scalePop: true,
      });
    }
    this.emitSound('coin');
    this.emit();
    return true;
  }

  sellEquippedEquipment(slotIndex: EquipmentSlotIndex): boolean {
    const inv = this.state.inventory;
    const itemId = inv.equipmentSlots[slotIndex];
    if (!itemId) return false;
    const cfg = EQUIPMENT_MAP[itemId];
    const diamonds = this.getEquipmentSellDiamonds(itemId);
    inv.equipmentSlots[slotIndex] = null;
    delete inv.equipmentLevels[itemId];
    this.recalculateHeroStats();
    if (diamonds > 0) {
      this.grantDiamonds(diamonds);
    }
    const fxPos = this.state.hero?.position ?? { x: MAP_CONFIG.width / 2, y: 130 };
    if (cfg) {
      this.state.lastShopNotice = `💎 ${cfg.icon} [${cfg.name}] 판매 완료! (💎 +${diamonds})`;
      this.spawnFloatingText(`💎 ${cfg.icon} ${cfg.name} 판매 (+${diamonds}💎)`, fxPos, '#38bdf8', {
        fontSize: 14,
        scalePop: true,
      });
    }
    this.emitSound('coin');
    this.emit();
    return true;
  }

  sellEquipmentById(itemId: EquipmentId): boolean {
    const stashIdx = this.state.inventory.stashEquipment.indexOf(itemId);
    if (stashIdx !== -1) {
      return this.sellEquipmentFromStash(stashIdx);
    }
    const slotIdx = this.state.inventory.equipmentSlots.indexOf(itemId);
    if (slotIdx !== -1) {
      return this.sellEquippedEquipment(slotIdx as EquipmentSlotIndex);
    }
    return false;
  }

  grantEquipmentItem(
    itemId: EquipmentId,
    originPos?: Vec2,
    sourceLabel = '보스 전리품',
  ): {
    destination: 'equipped' | 'stash';
    upgraded: boolean;
    maxed: boolean;
    level: number;
    refundDiamonds?: number;
  } {
    const cfg = EQUIPMENT_MAP[itemId];
    const inv = this.state.inventory;
    const fxPos = originPos ?? { x: MAP_CONFIG.width / 2, y: 130 };

    const isEquipped = inv.equipmentSlots.includes(itemId);
    const inStash = inv.stashEquipment.includes(itemId);
    if (!cfg.isMythic && (isEquipped || inStash)) {
      const currentLv = Math.min(2, Math.max(1, inv.equipmentLevels[itemId] ?? 1));
      if (currentLv < 2) {
        inv.equipmentLevels[itemId] = 2;
        if (isEquipped) {
          this.recalculateHeroStats();
        }
        this.spawnVisualEffect({
          kind: 'ring',
          position: { ...fxPos },
          radius: 90,
          color: '#fde047',
          duration: 0.72,
        });
        this.spawnParticles(fxPos, 22, '#fde047', 60, 195, 3, 5.5, 0.58, 70);
        this.spawnFloatingText(
          `⬆ ${sourceLabel}: ${cfg.icon} ${cfg.name} Lv.2 강화! (효과 ×1.35)`,
          { x: fxPos.x, y: fxPos.y - 34 },
          '#fde047',
          { fontSize: 15, scalePop: true, vy: -30 },
        );
        this.emitSound('reward');
        return { destination: isEquipped ? 'equipped' : 'stash', upgraded: true, maxed: false, level: 2 };
      }

      const refundDiamonds = Math.max(50, Math.round(cfg.shopCost * 0.5));
      this.grantDiamonds(refundDiamonds);
      this.spawnFloatingText(
        `💎 ${cfg.icon} ${cfg.name} MAX 중복 환급 (+${refundDiamonds}💎)`,
        { x: fxPos.x, y: fxPos.y - 34 },
        '#38bdf8',
        { fontSize: 14, scalePop: true, vy: -28 },
      );
      this.emitSound('coin');
      return {
        destination: isEquipped ? 'equipped' : 'stash',
        upgraded: false,
        maxed: true,
        level: 2,
        refundDiamonds,
      };
    }

    if (!cfg.isMythic) {
      inv.equipmentLevels[itemId] = 1;
    }

    const emptySlotIdx = inv.equipmentSlots.findIndex((s) => s === null);
    let destination: 'equipped' | 'stash' = 'stash';
    if (emptySlotIdx !== -1 && !inv.equipmentSlots.includes(itemId)) {
      inv.equipmentSlots[emptySlotIdx] = itemId;
      this.recalculateHeroStats();
      destination = 'equipped';
    } else {
      inv.stashEquipment.push(itemId);
    }

    this.spawnVisualEffect({
      kind: 'ring',
      position: { ...fxPos },
      radius: 80,
      color: cfg.color,
      duration: 0.65,
    });
    this.spawnParticles(fxPos, 18, cfg.color, 55, 180, 3, 5.5, 0.55, 80);
    this.spawnFloatingText(
      `🎁 ${sourceLabel}: ${cfg.icon} ${cfg.name} 획득!`,
      { x: fxPos.x, y: fxPos.y - 34 },
      cfg.color,
      { fontSize: 15, scalePop: true, vy: -30 },
    );
    this.emitSound('reward');
    return { destination, upgraded: false, maxed: false, level: 1 };
  }

  canFuseFamily(family: EquipmentFamilyId): boolean {
    const familyItems = BASE_EQUIPMENT_LIST.filter((e) => e.family === family);
    if (familyItems.length < 4) return false;
    return familyItems.every((e) => this.getEquipmentLevel(e.id) >= 2);
  }

  fuseEquipmentFamily(family: EquipmentFamilyId): EquipmentId | null {
    if (!this.canFuseFamily(family)) return null;
    const mythic = FUSION_EQUIPMENT_LIST.find((e) => e.family === family);
    if (!mythic) return null;

    const inv = this.state.inventory;
    const familyItems = BASE_EQUIPMENT_LIST.filter((e) => e.family === family);
    let vacatedSlotIdx = -1;

    for (const item of familyItems) {
      delete inv.equipmentLevels[item.id];
      const slotIdx = inv.equipmentSlots.indexOf(item.id);
      if (slotIdx !== -1) {
        inv.equipmentSlots[slotIdx] = null;
        if (vacatedSlotIdx === -1) vacatedSlotIdx = slotIdx;
        continue;
      }
      const stashIdx = inv.stashEquipment.indexOf(item.id);
      if (stashIdx !== -1) {
        inv.stashEquipment.splice(stashIdx, 1);
      }
    }

    if (vacatedSlotIdx !== -1 && !inv.equipmentSlots.includes(mythic.id)) {
      inv.equipmentSlots[vacatedSlotIdx] = mythic.id;
    } else {
      const emptySlotIdx = inv.equipmentSlots.findIndex((s) => s === null);
      if (emptySlotIdx !== -1 && !inv.equipmentSlots.includes(mythic.id)) {
        inv.equipmentSlots[emptySlotIdx] = mythic.id;
      } else {
        inv.stashEquipment.push(mythic.id);
      }
    }

    this.recalculateHeroStats();
    const fxPos = this.state.hero?.position ?? MAP_CONFIG.chokePoint.position;
    this.spawnFloatingText(
      `✨ 융합 장비! ${mythic.icon} ${mythic.name} 탄생!`,
      { x: fxPos.x, y: fxPos.y - 38 },
      '#fbbf24',
      { fontSize: 16, scalePop: true, vy: -32 },
    );
    this.emitSound('reward');
    this.emit();
    return mythic.id;
  }

  // ==================== HERO SKILL TARGETING ====================

  // ==================== TACTICAL SHOP (DIAMOND ONLY) ====================

  private spendDiamonds(cost: number): boolean {
    const amount = Math.max(0, Math.floor(cost));
    if (amount <= 0 || this.state.diamonds < amount) return false;
    this.state.diamonds = Math.max(0, Math.floor(this.state.diamonds - amount));
    this.state.sessionDiamondsSpent += amount;
    this.syncPlayerProgress();
    return true;
  }

  private addConsumableToInventory(
    itemId: ConsumableId,
    qty: number,
  ): 'quickslot_refill' | 'quickslot_equip' | 'stash' {
    const existingSlot = this.state.inventory.quickSlots.find(
      (s) => s.itemId === itemId && s.charges > 0,
    );
    if (existingSlot) {
      existingSlot.charges += qty;
      return 'quickslot_refill';
    }

    const emptySlot = this.state.inventory.quickSlots.find(
      (s) => !s.itemId || s.charges <= 0,
    );
    if (emptySlot) {
      emptySlot.itemId = itemId;
      emptySlot.charges = qty;
      emptySlot.cooldownRemaining = 0;
      return 'quickslot_equip';
    }

    this.state.inventory.stashConsumables[itemId] =
      (this.state.inventory.stashConsumables[itemId] ?? 0) + qty;
    return 'stash';
  }

  buyConsumable(itemId: ConsumableId): boolean {
    const cfg = CONSUMABLE_MAP[itemId];
    if (!cfg) return false;
    if (!this.spendDiamonds(cfg.shopCost)) {
      this.state.lastShopNotice = `⚠️ 다이아몬드가 부족합니다! (필요 💎 ${cfg.shopCost} / 보유 💎 ${this.state.diamonds.toLocaleString()})`;
      this.emit();
      return false;
    }

    const dest = this.addConsumableToInventory(itemId, 1);
    const destLabel =
      dest === 'quickslot_refill'
        ? '퀵슬롯 충전'
        : dest === 'quickslot_equip'
          ? '빈 퀵슬롯 자동 장착'
          : '보관함 추가';
    this.state.lastShopNotice = `${cfg.icon} [${cfg.name}] ${destLabel} 완료! (💎 -${cfg.shopCost})`;
    this.emitSound('coin');
    this.emit();
    return true;
  }

  buyRandomEquipmentBox(): boolean {
    const cost = SHOP_CONFIG.randomEquipmentBoxCost;
    if (!this.spendDiamonds(cost)) {
      this.state.lastShopNotice = `⚠️ 다이아몬드가 부족합니다! (필요 💎 ${cost} / 보유 💎 ${this.state.diamonds.toLocaleString()})`;
      this.emit();
      return false;
    }

    const rolled = BASE_EQUIPMENT_LIST[Math.floor(Math.random() * BASE_EQUIPMENT_LIST.length)];
    const res = this.grantEquipmentItem(rolled.id, undefined, '다이아 유물 상자');
    this.state.lastShopNotice = res.upgraded
      ? `⬆ ${rolled.icon} [${rolled.name}] Lv.2 강화 완료! (효과 ×1.35 · 💎 -${cost})`
      : res.maxed
        ? `💎 ${rolled.icon} [${rolled.name}] 이미 Lv.2 MAX — 중복 환급 +${res.refundDiamonds ?? 0}💎 (상자 💎 -${cost})`
        : res.destination === 'equipped'
          ? `🎁 ${rolled.icon} [${rolled.name}] Lv.1 획득 & 자동 장착! (💎 -${cost})`
          : `🎁 ${rolled.icon} [${rolled.name}] Lv.1 보관함 획득! (💎 -${cost})`;
    this.emitSound('reward');
    this.emit();
    return true;
  }

  buyEquipment(itemId: EquipmentId): boolean {
    const cfg = EQUIPMENT_MAP[itemId];
    if (!cfg || cfg.isMythic || cfg.shopCost <= 0) return false;
    if (this.getEquipmentLevel(cfg.id) >= 2) {
      this.state.lastShopNotice = `⚠️ ${cfg.icon} [${cfg.name}]는 이미 최대 레벨(Lv.2)입니다!`;
      this.emit();
      return false;
    }
    if (!this.spendDiamonds(cfg.shopCost)) {
      this.state.lastShopNotice = `⚠️ 다이아몬드가 부족합니다! (필요 💎 ${cfg.shopCost} / 보유 💎 ${this.state.diamonds.toLocaleString()})`;
      this.emit();
      return false;
    }

    const res = this.grantEquipmentItem(cfg.id, undefined, '다이아 상점');
    this.state.lastShopNotice = res.upgraded
      ? `⬆ ${cfg.icon} [${cfg.name}] Lv.2 강화 완료! (효과 ×1.35 · 💎 -${cfg.shopCost})`
      : res.destination === 'equipped'
        ? `👑 ${cfg.icon} [${cfg.name}] Lv.1 구매 & 자동 장착! (💎 -${cfg.shopCost})`
        : `👑 ${cfg.icon} [${cfg.name}] Lv.1 구매 & 보관함 추가! (💎 -${cfg.shopCost})`;
    this.emitSound(res.upgraded ? 'reward' : 'coin');
    this.emit();
    return true;
  }

  // ==================== 4-WAVE ROGUELITE REWARD CARDS ====================

  private triggerRewardSelection(): void {
    this.state.pendingRewardCards = [
      {
        id: 'reward_tower_upgrade',
        title: '타워 향상 카드',
        icon: '🏰',
        description: '8종의 영구 타워·골드 강화 카드 중 무작위 1종을 즉시 획득하여 적용합니다.',
        category: 'random_stat_boost',
        rarity: 'rare',
      },
      {
        id: 'reward_consumable_supply',
        title: '소모품 보상',
        icon: '🎒',
        description: '11종의 전장 소모품 중 무작위 1종을 가치에 맞춘 수량(3~6개)으로 즉시 보급받습니다.',
        category: 'random_consumable',
        rarity: 'epic',
      },
      {
        id: 'reward_hero_equipment',
        title: '영웅 장비 보상',
        icon: '👑',
        description: '무작위 영웅 유물 장비 1종 또는 다이아몬드(150 ~ 600💎)를 무작위로 획득합니다.',
        category: 'random_equipment',
        rarity: 'epic',
        minDiamonds: 150,
        maxDiamonds: 600,
      },
    ];
    this.state.activeOverlay = 'none';
    this.state.interactionMode = { type: 'default' };
    this.state.phase = 'reward_select';
    this.emitSound('reward');
    this.emit();
  }

  private applyStatBoostCard(card: RogueliteCardConfig): void {
    if (!card.effectKey || !card.effectValue) return;
    const m = this.state.modifiers;
    switch (card.effectKey) {
      case 'towerDamageMult':
        m.towerDamageMult += card.effectValue;
        break;
      case 'towerAttackSpeedMult':
        m.towerAttackSpeedMult += card.effectValue;
        break;
      case 'goldGainMult':
        m.goldGainMult += card.effectValue;
        break;
      case 'archerRangeMult':
        m.archerRangeMult += card.effectValue;
        break;
      case 'barracksRespawnMult':
        m.barracksRespawnMult = Math.max(0.3, m.barracksRespawnMult * (1 - card.effectValue));
        break;
      case 't4EvolutionDiscount':
        m.t4EvolutionDiscount = Math.min(0.6, m.t4EvolutionDiscount + card.effectValue);
        break;
      case 'mageDamageMult':
        m.mageDamageMult += card.effectValue;
        break;
      case 'artillerySplashMult':
        m.artillerySplashMult += card.effectValue;
        break;
    }

    // Sync barracks soldiers if global tower damage changed
    if (card.effectKey === 'towerDamageMult') {
      for (const t of this.state.towers) {
        if (t.type === 'barracks') {
          this.syncBarracksSoldiers(t, false);
        }
      }
    }

    const existingRecord = m.appliedCards.find((r) => r.id === card.id);
    if (existingRecord) existingRecord.count += 1;
    else m.appliedCards.push({ id: card.id, title: card.title, count: 1 });
  }

  selectRewardCard(cardId: string): boolean {
    if (this.state.phase !== 'reward_select') return false;
    const card = this.state.pendingRewardCards.find((c) => c.id === cardId);
    if (!card) return false;

    const center = { x: MAP_CONFIG.width / 2, y: 120 };

    if (card.category === 'random_stat_boost') {
      const allStatCards = ROGUELITE_CARDS.filter((c) => c.category === 'stat_boost');
      const eligible = allStatCards.filter((c) => {
        if (
          c.effectKey === 'barracksRespawnMult' &&
          this.state.modifiers.barracksRespawnMult <= 0.301
        ) {
          return false;
        }
        if (
          c.effectKey === 't4EvolutionDiscount' &&
          this.state.modifiers.t4EvolutionDiscount >= 0.599
        ) {
          return false;
        }
        return true;
      });
      const pool = eligible.length > 0 ? eligible : allStatCards;
      if (pool.length > 0) {
        const rolled = pool[Math.floor(Math.random() * pool.length)];
        this.applyStatBoostCard(rolled);
        this.spawnFloatingText(
          `🏰 타워 향상! ${rolled.icon ?? '★'} ${rolled.title}`,
          center,
          '#fde047',
          { fontSize: 16, scalePop: true },
        );
      }
    } else if (card.category === 'random_consumable') {
      const rewardPool = CONSUMABLE_LIST.filter((c) => !c.shopOnly);
      const rolled = rewardPool[Math.floor(Math.random() * rewardPool.length)];
      if (rolled) {
        const qty = rolled.rewardQty ?? 3;
        const dest = this.addConsumableToInventory(rolled.id, qty);
        const destLabel =
          dest === 'quickslot_refill'
            ? '퀵슬롯 충전'
            : dest === 'quickslot_equip'
              ? '퀵슬롯 장착'
              : '보관함';
        this.spawnFloatingText(
          `${rolled.icon} ${rolled.name} x${qty} 획득! (${destLabel})`,
          center,
          rolled.color,
          { fontSize: 16, scalePop: true },
        );
      }
    } else if (card.category === 'stat_boost' && card.effectKey && card.effectValue) {
      this.applyStatBoostCard(card);
      this.spawnFloatingText(`★ 보상 적용: ${card.title}`, center, '#fde047');
    } else if (card.category === 'consumable' && card.grantConsumableId) {
      const qty = card.grantConsumableCharges ?? 1;
      const dest = this.addConsumableToInventory(card.grantConsumableId, qty);
      const destLabel =
        dest === 'quickslot_refill'
          ? '퀵슬롯 충전'
          : dest === 'quickslot_equip'
            ? '퀵슬롯 장착'
            : '보관함';
      const cfg = CONSUMABLE_MAP[card.grantConsumableId];
      this.spawnFloatingText(
        `${cfg.icon} ${cfg.name} x${qty} 획득! (${destLabel})`,
        center,
        cfg.color,
      );
    } else if (card.category === 'equipment' && card.grantEquipmentId) {
      this.grantEquipmentItem(card.grantEquipmentId, center, '보상 유물');
    } else if (card.category === 'random_equipment') {
      const rollIdx = Math.floor(Math.random() * (BASE_EQUIPMENT_LIST.length + 1));
      if (rollIdx < BASE_EQUIPMENT_LIST.length) {
        const rolled = BASE_EQUIPMENT_LIST[rollIdx];
        this.grantEquipmentItem(rolled.id, center, '보상 유물');
      } else {
        const minD = card.minDiamonds ?? 100;
        const maxD = card.maxDiamonds ?? 500;
        const gained = minD + Math.floor(Math.random() * (maxD - minD + 1));
        this.grantDiamonds(gained);
        this.spawnFloatingText(
          `💎 다이아몬드 보상! +${gained}💎`,
          center,
          '#38bdf8',
          { fontSize: 16, scalePop: true },
        );
        this.emitSound('coin');
      }
    } else if (card.category === 'diamonds') {
      const minD = card.minDiamonds ?? 250;
      const maxD = card.maxDiamonds ?? 600;
      const gained = minD + Math.floor(Math.random() * (maxD - minD + 1));
      this.grantDiamonds(gained);
      this.spawnFloatingText(
        `💎 다이아몬드 보상! +${gained}💎`,
        center,
        '#38bdf8',
        { fontSize: 16, scalePop: true },
      );
      this.emitSound('coin');
    }

    this.state.pendingRewardCards = [];
    this.state.phase = 'playing';
    this.emit();
    return true;
  }

  // ==================== WAVE CONTROL (INDEPENDENT NORTH / SOUTH 15-30s SCHEDULES) ====================

  getNextWarningLane(): LaneSide | null {
    const { north, south } = this.state.wave.lanes;
    if (north.warningActive && south.warningActive) {
      return north.countdown <= south.countdown ? 'north' : 'south';
    }
    if (north.warningActive) return 'north';
    if (south.warningActive) return 'south';
    return null;
  }

  canCallNextWaveEarly(): boolean {
    if (this.state.phase !== 'playing') return false;
    if (!this.state.wave.battleStarted) return true;
    return this.getNextWarningLane() !== null;
  }

  getEarlyCallBonusGold(side?: LaneSide): number {
    if (!this.state.wave.battleStarted) return 0;
    const targetSide = side ?? this.getNextWarningLane();
    if (!targetSide) return 0;
    const lane = this.state.wave.lanes[targetSide];
    if (!lane.warningActive) return 0;
    return Math.round(
      WAVE_SCALING_CONFIG.earlyCallBonusBase +
        Math.ceil(Math.max(0, lane.countdown)) *
          WAVE_SCALING_CONFIG.earlyCallBonusPerSecond,
    );
  }

  startNextWave(isEarlyCall = false): void {
    if (!this.state.wave.battleStarted) {
      this.deployLaneWave('north', false);
      return;
    }
    const targetSide = this.getNextWarningLane();
    if (!targetSide) return;
    this.deployLaneWave(targetSide, isEarlyCall);
  }

  deployLaneWave(side: LaneSide, isEarlyCall = false): void {
    if (this.state.phase !== 'playing') return;
    const maxWaves = this.getEffectiveMaxWaves();
    if (this.state.wave.currentWave >= maxWaves) return;

    const isInitialBattleStart = !this.state.wave.battleStarted;
    const lane = this.state.wave.lanes[side];
    if (!isInitialBattleStart && isEarlyCall && !lane.warningActive) return;

    const sideLabel = side === 'north' ? '북부' : '남부';
    const portalPos =
      side === 'north'
        ? this.state.map.spawnPortals[0]?.position ?? { x: 140, y: 120 }
        : this.state.map.spawnPortals[1]?.position ?? { x: 140, y: 680 };

    if (isInitialBattleStart) {
      this.state.wave.battleStarted = true;
      const otherSide: LaneSide = side === 'north' ? 'south' : 'north';
      const otherInterval = this.rollLaneInterval();
      this.state.wave.lanes[otherSide].countdown = otherInterval;
      this.state.wave.lanes[otherSide].warningActive =
        otherInterval <= this.state.wave.warningDuration;
      this.emitSound('horn');
    } else if (isEarlyCall) {
      const bonus = this.getEarlyCallBonusGold(side);
      if (bonus > 0) {
        this.state.gold += bonus;
        this.spawnFloatingText(
          `+${bonus}G ${sideLabel} 조기 출격!`,
          { x: portalPos.x + 90, y: portalPos.y },
          '#facc15',
          { fontSize: 14, scalePop: true },
        );
        this.emitSound('coin');
      }
    }

    const nextWaveNum = this.state.wave.currentWave + 1;
    const newSpawns = generateLaneWaveSpawns(
      nextWaveNum,
      side,
      this.state.elapsedTime,
      this.state.map.theme,
    );
    const mergedSpawns = [...this.state.wave.pendingSpawns, ...newSpawns].sort(
      (a, b) => a.spawnAtWaveTime - b.spawnAtWaveTime,
    );

    // Roll a fresh independent random schedule for THIS lane (unless final wave reached)!
    if (nextWaveNum < maxWaves) {
      const nextInterval = this.rollLaneInterval();
      lane.countdown = nextInterval;
      lane.warningActive = nextInterval <= this.state.wave.warningDuration;
    } else {
      lane.countdown = 0;
      lane.warningActive = false;
      const otherSide: LaneSide = side === 'north' ? 'south' : 'north';
      this.state.wave.lanes[otherSide].countdown = 0;
      this.state.wave.lanes[otherSide].warningActive = false;
    }

    this.state.wave.currentWave = nextWaveNum;
    this.state.wave.inProgress = true;
    this.state.wave.pendingSpawns = mergedSpawns;
    this.state.wave.totalWaveEnemies += newSpawns.length;
    this.refreshWaveScheduleSummary();

    // Reset per-wave hero relic limits (Rewind Ring 1/wave, Warlock wave absorption)
    if (this.state.hero) {
      this.state.hero.rewindUsedThisWave = false;
      if ((this.state.hero.waveBonusMaxHp ?? 0) > 0) {
        this.state.hero.waveBonusMaxHp = 0;
        this.recalculateHeroStats();
      }
    }

    this.spawnFloatingText(
      isInitialBattleStart
        ? `💀 전투 시작! WAVE ${nextWaveNum} [${sideLabel}] 출격!`
        : nextWaveNum === maxWaves
          ? `🔥 최종 WAVE ${nextWaveNum} [${sideLabel}] 출격!`
          : `⚔️ WAVE ${nextWaveNum} [${sideLabel}] 출격!`,
      { x: MAP_CONFIG.chokePoint.position.x, y: 88 },
      nextWaveNum === maxWaves ? '#fb7185' : '#fef08a',
      { fontSize: 16, scalePop: true },
    );
    this.emit();
  }

  private refreshWaveScheduleSummary(): void {
    const maxWaves = this.getEffectiveMaxWaves();
    const wave = this.state.wave;
    const { north, south } = wave.lanes;

    if (wave.currentWave >= maxWaves) {
      north.preview = null;
      south.preview = null;
      north.warningActive = false;
      south.warningActive = false;
      wave.nextWaveCountdown = 0;
      wave.warningActive = false;
      wave.upcomingPreview = null;
      return;
    }

    const northFirst = north.countdown <= south.countdown;
    const firstWaveNum = wave.currentWave + 1;
    const secondWaveNum = wave.currentWave + 2;

    const northWaveNum = northFirst ? firstWaveNum : secondWaveNum;
    const southWaveNum = northFirst ? secondWaveNum : firstWaveNum;

    north.preview =
      northWaveNum <= maxWaves
        ? !north.preview || north.preview.waveNumber !== northWaveNum
          ? buildLaneWavePreview(northWaveNum, 'north', this.state.map.theme)
          : north.preview
        : null;
    south.preview =
      southWaveNum <= maxWaves
        ? !south.preview || south.preview.waveNumber !== southWaveNum
          ? buildLaneWavePreview(southWaveNum, 'south', this.state.map.theme)
          : south.preview
        : null;

    const sooner = northFirst ? north : south;
    wave.nextWaveCountdown = sooner.countdown;
    wave.warningActive = north.warningActive || south.warningActive;
    wave.upcomingPreview = sooner.preview;
  }

  // ==================== TOWER ACTIONS ====================

  buildTower(nodeId: string, type: TowerBaseType): boolean {
    const node = this.state.map.buildNodes.find((n) => n.id === nodeId);
    if (!node) return false;
    if (this.state.towers.some((t) => t.nodeId === nodeId)) return false;

    const tier1 = TOWER_CONFIGS[type].tiers[0];
    const actualCost = this.getEffectiveEvolutionCost(tier1.cost);
    if (this.state.gold < actualCost) return false;

    this.state.gold -= actualCost;

    const rallyPoint =
      type === 'barracks'
        ? this.pathSystem.resolveRallyPoint(node.position, tier1.rallyRange ?? 175).point
        : null;

    const tower: TowerInstance = {
      id: this.nextId('tower'),
      nodeId,
      type,
      tier: 1,
      specializationId: null,
      overclockLevel: 0,
      position: { ...node.position },
      totalInvestedGold: actualCost,
      attackCooldown: 0,
      specialCooldown: 0,
      stunTimer: 0,
      rallyPoint,
      soldierIds: [],
      targetEnemyId: null,
    };

    this.state.towers.push(tower);

    if (type === 'barracks') {
      this.syncBarracksSoldiers(tower, true);
    }

    this.state.selection = { kind: 'tower', towerId: tower.id };
    this.state.interactionMode = { type: 'default' };
    this.spawnFloatingText(`${tier1.shortLabel} 건설!`, tower.position, tier1.accentColor);
    this.emitSound('build');
    this.emit();
    return true;
  }

  upgradeTower(towerId: string): boolean {
    const tower = this.state.towers.find((t) => t.id === towerId);
    if (!tower || tower.tier >= 3) return false;

    const nextTier = (tower.tier + 1) as 2 | 3;
    const nextStats = getTowerStats(tower.type, nextTier, null);
    const actualCost = this.getEffectiveEvolutionCost(nextStats.cost);
    if (this.state.gold < actualCost) return false;

    this.state.gold -= actualCost;
    tower.tier = nextTier;
    tower.totalInvestedGold += actualCost;

    if (tower.type === 'barracks') {
      this.syncBarracksSoldiers(tower, false);
    }

    this.spawnFloatingText(`업그레이드: ${nextStats.shortLabel}`, tower.position, '#fde047');
    this.emitSound('build');
    this.emit();
    return true;
  }

  evolveTower(towerId: string, specId: TowerSpecializationId): boolean {
    const tower = this.state.towers.find((t) => t.id === towerId);
    if (!tower || tower.tier !== 3) return false;

    const spec = TOWER_CONFIGS[tower.type].specializations.find((s) => s.id === specId);
    if (!spec) return false;
    const actualCost = this.getEffectiveEvolutionCost(spec.cost);
    if (this.state.gold < actualCost) return false;

    this.state.gold -= actualCost;
    tower.tier = 4;
    tower.specializationId = specId;
    tower.totalInvestedGold += actualCost;

    if (tower.type === 'barracks') {
      this.syncBarracksSoldiers(tower, false);
    } else if (specId === 'sorcerer') {
      // Sorcerer summons 1 Rock Golem guarding the nearest road choke point
      if (!tower.rallyPoint) {
        tower.rallyPoint = this.pathSystem.resolveRallyPoint(
          tower.position,
          this.getEffectiveTowerRange(tower),
        ).point;
      }
      this.syncSorcererGolem(tower, true);
    }

    this.spawnVisualEffect({
      kind: 'ring',
      position: { ...tower.position },
      radius: 64,
      color: spec.accentColor,
      duration: 0.55,
    });
    this.spawnFloatingText(`★ 진화: ${spec.shortLabel}!`, tower.position, spec.accentColor);
    this.spawnParticles(tower.position, 14, spec.accentColor, 50, 140, 2.5, 5, 0.5, 60);
    this.emitSound('evolve');
    this.emit();
    return true;
  }

  overclockTower(towerId: string): boolean {
    const tower = this.state.towers.find((t) => t.id === towerId);
    if (!tower || tower.tier !== 4) return false;

    const cost = this.getEffectiveOverclockCost(tower.type, tower.overclockLevel);
    if (this.state.gold < cost) return false;

    this.state.gold -= cost;
    tower.overclockLevel += 1;
    tower.totalInvestedGold += cost;

    if (tower.type === 'barracks') {
      this.syncBarracksSoldiers(tower, false);
    } else if (tower.specializationId === 'sorcerer') {
      this.syncSorcererGolem(tower, false);
      this.syncMageSecondGenHero(tower);
    } else if (tower.specializationId === 'arcane_wizard' || tower.specializationId === 'rangers') {
      this.syncMageSecondGenHero(tower);
    }

    this.spawnFloatingText(`⚡ 오버클럭 +${tower.overclockLevel}`, tower.position, '#38bdf8');
    this.emitSound('evolve');
    this.emit();
    return true;
  }

  sellTower(towerId: string): boolean {
    const idx = this.state.towers.findIndex((t) => t.id === towerId);
    if (idx === -1) return false;

    const tower = this.state.towers[idx];
    const refund = Math.round(tower.totalInvestedGold * 0.7);
    this.state.gold += refund;

    for (const sId of tower.soldierIds) {
      this.releaseEnemiesBlockedBy(sId);
    }
    this.state.soldiers = this.state.soldiers.filter((s) => s.towerId !== tower.id);
    this.state.towers.splice(idx, 1);

    this.state.selection = { kind: 'none' };
    this.state.interactionMode = { type: 'default' };
    this.spawnFloatingText(`+${refund}G 판매`, tower.position, '#facc15');
    this.emitSound('coin');
    this.emit();
    return true;
  }

  enterRallyMode(towerId: string): void {
    const tower = this.state.towers.find((t) => t.id === towerId);
    if (!tower || (tower.type !== 'barracks' && tower.specializationId !== 'sorcerer')) return;
    this.state.selection = { kind: 'tower', towerId };
    this.state.interactionMode = { type: 'set_rally', towerId };
    this.emit();
  }

  setTowerRallyPoint(towerId: string, worldPos: Vec2): boolean {
    const tower = this.state.towers.find((t) => t.id === towerId);
    if (!tower || (tower.type !== 'barracks' && tower.specializationId !== 'sorcerer')) return false;

    const rallyRange = this.getEffectiveTowerRange(tower);
    const resolved = this.pathSystem.resolveRallyPoint(tower.position, rallyRange, worldPos);
    if (!resolved.valid) {
      this.spawnFloatingText('집결지 범위 내 길목을 클릭하세요', worldPos, '#f87171');
      return false;
    }

    tower.rallyPoint = resolved.point;
    for (const soldier of this.state.soldiers) {
      if (soldier.towerId === tower.id && soldier.engagedEnemyId) {
        this.releaseEnemiesBlockedBy(soldier.id);
        soldier.engagedEnemyId = null;
      }
    }

    this.state.interactionMode = { type: 'default' };
    this.spawnVisualEffect({
      kind: 'rally_ping',
      position: { ...resolved.point },
      radius: 34,
      color: '#60a5fa',
      duration: 0.45,
    });
    this.emit();
    return true;
  }

  private syncBarracksSoldiers(tower: TowerInstance, initialSpawn: boolean): void {
    const stats = getTowerStats(tower.type, tower.tier, tower.specializationId);
    const unit = stats.unitStats;
    if (!unit) return;

    const oc = TOWER_CONFIGS.barracks.overclock;
    const synergyMult = this.getHeroSynergyMultiplier(tower);
    const hpMult = (1 + tower.overclockLevel * oc.hpBonusPerLevel) * synergyMult;
    const dmgMult =
      (1 + tower.overclockLevel * oc.damageBonusPerLevel) *
      this.state.modifiers.towerDamageMult *
      this.getEquippedTowerDamageMult() *
      synergyMult;

    const maxHp = Math.round(unit.maxHp * hpMult);
    const damage = Math.round(unit.damage * dmgMult);
    const soldierAttackInterval = unit.attackInterval / synergyMult;
    const baseOffsets = this.pathSystem.getSoldierFormationOffsets();
    const isPaladin = tower.specializationId === 'paladins';
    const isBarbarian = tower.specializationId === 'barbarians';
    const isMagicSchool = tower.specializationId === 'magic_school';
    // Barracks Overclock: +1 additional soldier every 5 Overclock levels!
    const desiredCount = unit.count + Math.floor(tower.overclockLevel / 5);

    const getOffset = (idx: number, total: number): Vec2 => {
      if (total <= baseOffsets.length && idx < baseOffsets.length) {
        return baseOffsets[idx];
      }
      const angle = (idx * Math.PI * 2) / total - Math.PI / 2;
      const rx = Math.min(26, 17 + (total - 3) * 2.2);
      const ry = Math.min(18, 12 + (total - 3) * 1.4);
      return { x: Math.cos(angle) * rx, y: Math.sin(angle) * ry };
    };

    if (initialSpawn) {
      tower.soldierIds = [];
      for (let i = 0; i < desiredCount; i++) {
        const offset = getOffset(i, desiredCount);
        const soldier: SoldierInstance = {
          id: this.nextId('soldier'),
          towerId: tower.id,
          slotIndex: i,
          position: { x: tower.position.x + offset.x * 0.4, y: tower.position.y + offset.y * 0.4 },
          homeOffset: offset,
          hp: maxHp,
          maxHp,
          armor: unit.armor,
          damage,
          attackInterval: soldierAttackInterval,
          attackCooldown: 0,
          moveSpeed: unit.moveSpeed,
          respawnTimer: 0,
          outOfCombatTimer: 0,
          isAlive: true,
          engagedEnemyId: null,
          canHitAir: Boolean(unit.canHitAir),
          rangedAttackRange: unit.rangedAttackRange ?? 0,
          rangedDamage: Math.round((unit.rangedDamage ?? 0) * dmgMult),
          critChance: unit.critChance ?? 0,
          critMultiplier: unit.critMultiplier ?? 1.5,
          healCooldown: 0,
          isPaladin,
          isBarbarian,
          isMagicStudent: isMagicSchool,
        };
        tower.soldierIds.push(soldier.id);
        this.state.soldiers.push(soldier);
      }
      return;
    }

    const existing = this.state.soldiers.filter(
      (s) => s.towerId === tower.id && !s.isGolem && !s.isTemporary,
    );

    for (let idx = 0; idx < existing.length; idx++) {
      const soldier = existing[idx];
      if (
        idx === 0 &&
        tower.overclockLevel >= 25 &&
        (isPaladin || isBarbarian || isMagicSchool) &&
        !soldier.heroCloneId
      ) {
        const cloneId: HeroId = isPaladin ? 'baldur' : isBarbarian ? 'sylvia' : 'ignis';
        const cloneName = isPaladin ? '발더 2세' : isBarbarian ? '실비아 2세' : '이그니스 2세';
        soldier.heroCloneId = cloneId;
        soldier.heroCloneName = cloneName;
        soldier.heroCloneLevel = 1;
        soldier.heroCloneXp = 0;
        soldier.heroCloneXpToNext = getHeroXpToNext(1);
        soldier.heroCloneMagicDamage = isMagicSchool;
        this.applyHeroCloneStats(soldier);
        soldier.hp = soldier.maxHp;
        this.spawnFloatingText(`👑 ${cloneName} 각성!`, soldier.position, '#fde047', {
          fontSize: 16,
          scalePop: true,
        });
        continue;
      }

      if (soldier.heroCloneId) {
        soldier.slotIndex = idx;
        soldier.homeOffset = getOffset(idx, desiredCount);
        this.applyHeroCloneStats(soldier);
        continue;
      }

      const effectiveMaxHp = soldier.divineHpBoosted ? maxHp * 100 : maxHp;
      const hpRatio = soldier.maxHp > 0 ? soldier.hp / soldier.maxHp : 1;
      soldier.slotIndex = idx;
      soldier.homeOffset = getOffset(idx, desiredCount);
      soldier.maxHp = effectiveMaxHp;
      if (soldier.isAlive) {
        soldier.hp = Math.min(effectiveMaxHp, Math.max(Math.round(effectiveMaxHp * hpRatio), soldier.hp + Math.round(effectiveMaxHp * 0.25)));
      }
      soldier.armor = unit.armor;
      soldier.damage = damage;
      soldier.attackInterval = soldierAttackInterval;
      soldier.moveSpeed = unit.moveSpeed;
      soldier.canHitAir = Boolean(unit.canHitAir);
      soldier.rangedAttackRange = unit.rangedAttackRange ?? 0;
      soldier.rangedDamage = Math.round((unit.rangedDamage ?? 0) * dmgMult);
      soldier.critChance = unit.critChance ?? 0;
      soldier.critMultiplier = unit.critMultiplier ?? 1.5;
      soldier.isPaladin = isPaladin;
      soldier.isBarbarian = isBarbarian;
      soldier.isMagicStudent = isMagicSchool;
    }

    // Spawn bonus soldiers when Barracks reaches OC 5, 10, 15...
    const rallyBase = tower.rallyPoint ?? tower.position;
    let added = 0;
    for (let i = existing.length; i < desiredCount; i++) {
      const offset = getOffset(i, desiredCount);
      const soldier: SoldierInstance = {
        id: this.nextId('soldier'),
        towerId: tower.id,
        slotIndex: i,
        position: { x: rallyBase.x + offset.x, y: rallyBase.y + offset.y },
        homeOffset: offset,
        hp: maxHp,
        maxHp,
        armor: unit.armor,
        damage,
        attackInterval: unit.attackInterval,
        attackCooldown: 0,
        moveSpeed: unit.moveSpeed,
        respawnTimer: 0,
        outOfCombatTimer: 0,
        isAlive: true,
        engagedEnemyId: null,
        canHitAir: Boolean(unit.canHitAir),
        rangedAttackRange: unit.rangedAttackRange ?? 0,
        rangedDamage: Math.round((unit.rangedDamage ?? 0) * dmgMult),
        critChance: unit.critChance ?? 0,
        critMultiplier: unit.critMultiplier ?? 1.5,
        healCooldown: 0,
        isPaladin,
        isBarbarian,
        isMagicStudent: isMagicSchool,
      };
      tower.soldierIds.push(soldier.id);
      this.state.soldiers.push(soldier);
      added++;
    }
    if (added > 0) {
      this.spawnFloatingText(`🛡️ 병사 +${added}명 증원! (총 ${desiredCount}명)`, rallyBase, '#93c5fd', {
        fontSize: 15,
        scalePop: true,
      });
    }
  }

  private applyHeroCloneStats(soldier: SoldierInstance): void {
    if (!soldier.heroCloneId) return;
    const cfg = HERO_MAP[soldier.heroCloneId];
    if (!cfg) return;
    const lvl = Math.max(1, soldier.heroCloneLevel ?? 1);
    const lvlBonus = lvl - 1;
    const lc = HERO_LEVELING_CONFIG;

    const newMaxHp = Math.round(cfg.stats.maxHp * (1 + lvlBonus * lc.hpPctPerLevel));
    const newDmg = Math.round(cfg.stats.damage * (1 + lvlBonus * lc.damagePctPerLevel));
    const newInterval = Math.max(
      0.18,
      cfg.stats.attackInterval / (1 + lvlBonus * lc.attackSpeedPctPerLevel),
    );
    const newArmor = Math.min(0.9, cfg.stats.armor + lvlBonus * lc.armorPerLevel);
    const hpRatio = soldier.maxHp > 0 ? soldier.hp / soldier.maxHp : 1;

    soldier.maxHp = newMaxHp;
    if (soldier.isAlive) {
      soldier.hp = clamp(Math.round(newMaxHp * hpRatio), 1, newMaxHp);
    }
    soldier.damage = newDmg;
    soldier.attackInterval = newInterval;
    soldier.armor = newArmor;
    soldier.moveSpeed = cfg.stats.moveSpeed;
    soldier.canHitAir = cfg.stats.targetDomain === 'both';
    soldier.heroCloneMagicDamage = cfg.stats.damageType === 'magic';
    soldier.blockCapacity = cfg.stats.blockCapacity;
    if (!cfg.stats.isMelee) {
      soldier.isArcherUnit = true;
      soldier.rangedAttackRange = cfg.stats.attackRange;
      soldier.rangedDamage = newDmg;
    } else {
      soldier.isPaladin = soldier.heroCloneId === 'baldur';
      soldier.rangedAttackRange = 0;
      soldier.rangedDamage = 0;
    }
  }

  private grantHeroCloneXp(soldier: SoldierInstance, amount: number): void {
    if (!soldier.heroCloneId || !soldier.isAlive || amount <= 0) return;
    const curLv = soldier.heroCloneLevel ?? 1;
    if (curLv >= HERO_LEVELING_CONFIG.maxLevel) return;

    const waveNum = Math.max(1, this.state.wave?.currentWave ?? 1);
    const waveXpMult = 1 + (waveNum - 1) * HERO_LEVELING_CONFIG.xpWaveBonusPerWave;
    soldier.heroCloneXp = (soldier.heroCloneXp ?? 0) + Math.max(1, Math.round(amount * waveXpMult));
    soldier.heroCloneXpToNext = soldier.heroCloneXpToNext ?? getHeroXpToNext(curLv);

    let lv = curLv;
    let leveledUp = false;
    while (
      lv < HERO_LEVELING_CONFIG.maxLevel &&
      (soldier.heroCloneXpToNext ?? 0) > 0 &&
      (soldier.heroCloneXp ?? 0) >= (soldier.heroCloneXpToNext ?? 0)
    ) {
      soldier.heroCloneXp = (soldier.heroCloneXp ?? 0) - (soldier.heroCloneXpToNext ?? 0);
      lv += 1;
      soldier.heroCloneLevel = lv;
      soldier.heroCloneXpToNext = getHeroXpToNext(lv);
      leveledUp = true;
      this.applyHeroCloneStats(soldier);
      soldier.hp = Math.min(soldier.maxHp, soldier.hp + Math.round(soldier.maxHp * 0.35));
    }

    if (lv >= HERO_LEVELING_CONFIG.maxLevel) {
      soldier.heroCloneXp = 0;
      soldier.heroCloneXpToNext = 0;
    }

    if (leveledUp) {
      this.spawnVisualEffect({
        kind: 'horn_wave',
        position: { ...soldier.position },
        radius: 44,
        color: '#facc15',
        duration: 0.48,
      });
      this.spawnFloatingText(
        `⭐ ${soldier.heroCloneName ?? '2세'} Lv.${lv}`,
        { x: soldier.position.x, y: soldier.position.y - 22 },
        '#fde047',
        { fontSize: 13, scalePop: true },
      );
    }
  }

  private syncMageSecondGenHero(tower: TowerInstance): void {
    if (tower.overclockLevel < 25 || !tower.specializationId) return;
    const specMap: Partial<Record<TowerSpecializationId, { id: HeroId; name: string }>> = {
      arcane_wizard: { id: 'alchemist', name: '브론 2세' },
      sorcerer: { id: 'warlock', name: '마하드 2세' },
      rangers: { id: 'ignis', name: '이그니스 2세' },
    };
    const entry = specMap[tower.specializationId];
    if (!entry) return;

    const cloneId = entry.id;
    const cloneName = entry.name;

    const alreadyExists = this.state.soldiers.some(
      (s) => s.towerId === tower.id && s.heroCloneId === cloneId,
    );
    if (alreadyExists) return;

    if (!tower.rallyPoint) {
      tower.rallyPoint = this.pathSystem.resolveRallyPoint(
        tower.position,
        this.getEffectiveTowerRange(tower),
      ).point;
    }

    const cfg = HERO_MAP[cloneId];
    const spawnAnchor = tower.rallyPoint ?? tower.position;
    const offset: Vec2 = { x: 0, y: 12 };
    const cloneSoldier: SoldierInstance = {
      id: this.nextId('hero2'),
      towerId: tower.id,
      slotIndex: 99,
      position: { x: spawnAnchor.x + offset.x, y: spawnAnchor.y + offset.y },
      homeOffset: offset,
      hp: cfg.stats.maxHp,
      maxHp: cfg.stats.maxHp,
      armor: cfg.stats.armor,
      damage: cfg.stats.damage,
      attackInterval: cfg.stats.attackInterval,
      attackCooldown: 0,
      moveSpeed: cfg.stats.moveSpeed,
      respawnTimer: 0,
      outOfCombatTimer: 0,
      isAlive: true,
      engagedEnemyId: null,
      canHitAir: cfg.stats.targetDomain === 'both',
      rangedAttackRange: cfg.stats.attackRange,
      rangedDamage: cfg.stats.damage,
      critChance: 0,
      critMultiplier: 1.5,
      healCooldown: 0,
      isPaladin: false,
      isBarbarian: false,
      isArcherUnit: true,
      blockCapacity: cfg.stats.blockCapacity,
      heroCloneId: cloneId,
      heroCloneName: cloneName,
      heroCloneLevel: 1,
      heroCloneXp: 0,
      heroCloneXpToNext: getHeroXpToNext(1),
      heroCloneMagicDamage: true,
    };
    this.applyHeroCloneStats(cloneSoldier);
    cloneSoldier.hp = cloneSoldier.maxHp;
    tower.soldierIds.push(cloneSoldier.id);
    this.state.soldiers.push(cloneSoldier);

    this.spawnVisualEffect({
      kind: 'summon_burst',
      position: { ...cloneSoldier.position },
      radius: 48,
      color: cfg.accentColor,
      duration: 0.6,
    });
    this.spawnFloatingText(`👑 ${cloneName} 강림!`, cloneSoldier.position, cfg.accentColor, {
      fontSize: 16,
      scalePop: true,
    });
  }

  private syncSorcererGolem(tower: TowerInstance, initialSpawn: boolean): void {
    const oc = TOWER_CONFIGS.mage.overclock;
    const ocLv = tower.overclockLevel;
    const desiredCount = ocLv >= 10 ? 3 : ocLv >= 5 ? 2 : ocLv >= 1 ? 1 : 0;
    const hpMult = 1 + ocLv * Math.max(oc.hpBonusPerLevel, 0.7);
    const dmgMult =
      (1 + ocLv * Math.max(oc.damageBonusPerLevel, 0.64)) *
      this.state.modifiers.towerDamageMult *
      this.state.modifiers.mageDamageMult;
    const maxHp = Math.round(560 * hpMult);
    const damage = Math.round(46 * dmgMult);
    const armor = Math.min(0.88, 0.58 + ocLv * 0.08);
    const attackInterval = Math.max(0.68, 1.15 - ocLv * 0.06);
    const offsets = this.pathSystem.getSoldierFormationOffsets();

    const existingGolems = this.state.soldiers.filter(
      (s) => s.towerId === tower.id && s.isGolem,
    );

    // Update stats & formation offsets on all existing golems
    existingGolems.forEach((soldier, idx) => {
      const ratio = soldier.maxHp > 0 ? soldier.hp / soldier.maxHp : 1;
      soldier.slotIndex = idx;
      soldier.homeOffset = desiredCount === 1 ? { x: 0, y: 0 } : offsets[idx % offsets.length];
      soldier.maxHp = maxHp;
      if (soldier.isAlive) {
        soldier.hp = Math.min(
          maxHp,
          Math.max(Math.round(maxHp * ratio), soldier.hp + Math.round(maxHp * 0.2)),
        );
      }
      soldier.armor = armor;
      soldier.damage = damage;
      soldier.attackInterval = attackInterval;
    });

    // Spawn additional golems up to desiredCount (max 3!)
    const startIdx = initialSpawn && existingGolems.length === 0 ? 0 : existingGolems.length;
    if (startIdx < desiredCount) {
      if (initialSpawn && existingGolems.length === 0) {
        tower.soldierIds = [];
      }
      for (let i = startIdx; i < desiredCount; i++) {
        const homeOffset = desiredCount === 1 ? { x: 0, y: 0 } : offsets[i % offsets.length];
        const anchor = tower.rallyPoint ?? tower.position;
        const golem: SoldierInstance = {
          id: this.nextId('golem'),
          towerId: tower.id,
          slotIndex: i,
          position: { x: anchor.x + homeOffset.x * 0.5, y: anchor.y + homeOffset.y * 0.5 },
          homeOffset,
          hp: maxHp,
          maxHp,
          armor,
          damage,
          attackInterval,
          attackCooldown: 0,
          moveSpeed: 102,
          respawnTimer: 0,
          outOfCombatTimer: 0,
          isAlive: true,
          engagedEnemyId: null,
          canHitAir: false,
          rangedAttackRange: 0,
          rangedDamage: 0,
          critChance: 0,
          critMultiplier: 1.5,
          healCooldown: 0,
          isPaladin: false,
          isBarbarian: false,
          isGolem: true,
        };
        tower.soldierIds.push(golem.id);
        this.state.soldiers.push(golem);
      }
      this.spawnVisualEffect({
        kind: 'summon_burst',
        position: tower.rallyPoint ?? tower.position,
        radius: 48,
        color: '#fb923c',
        duration: 0.55,
      });
    }
  }

  // ==================== HERO COMMANDS & ACTIVE SKILLS ====================

  selectHero(): void {
    if (!this.state.hero) return;
    this.state.selection = { kind: 'hero' };
    this.state.interactionMode = { type: 'move_hero' };
    this.emit();
  }

  toggleHeroSelection(): void {
    if (!this.state.hero) return;
    if (this.state.selection.kind === 'hero') {
      this.clearSelection();
    } else {
      this.selectHero();
    }
  }

  toggleHeroSkillAutoCast(skillSlot: HeroSkillSlot): boolean {
    const hero = this.state.hero;
    if (!hero) return false;
    if (!isHeroSkillUnlocked(hero.level, skillSlot)) {
      const reqLv = getHeroSkillUnlockLevel(skillSlot);
      this.spawnFloatingText(`🔒 ${reqLv}레벨에 해금됩니다!`, hero.position, '#fca5a5');
      return false;
    }
    const idx = skillSlot - 1;
    const next = !hero.autoCastSlots[idx];
    hero.autoCastSlots[idx] = next;
    const sk = HERO_MAP[hero.configId].skills[idx];
    this.spawnFloatingText(
      next ? `⚡ ${sk.name} 자동시전 ON` : `⏸ ${sk.name} 자동시전 OFF`,
      hero.position,
      next ? '#fde047' : '#94a3b8',
    );
    this.emit();
    return next;
  }

  activateHeroSkill(skillSlot: HeroSkillSlot): boolean {
    if (this.state.phase !== 'playing') return false;
    const hero = this.state.hero;
    if (!hero || !hero.isAlive) return false;
    if (!isHeroSkillUnlocked(hero.level, skillSlot)) {
      const reqLv = getHeroSkillUnlockLevel(skillSlot);
      this.spawnFloatingText(`🔒 ${reqLv}레벨에 해금됩니다!`, hero.position, '#fca5a5');
      return false;
    }
    if (hero.skillCooldowns[skillSlot - 1] > 0) return false;

    const skill = HERO_MAP[hero.configId].skills[skillSlot - 1];
    const computed = this.getHeroComputedStats();
    const manaCost = Math.max(
      0,
      Math.round((skill.manaCost ?? 40) * (computed?.manaCostMult ?? 1)),
    );
    if (hero.mp < manaCost) {
      this.spawnFloatingText(
        `💧 마나 부족! (${Math.floor(hero.mp)}/${manaCost})`,
        hero.position,
        '#93c5fd',
      );
      return false;
    }

    this.state.activeOverlay = 'none';

    if (skill.targetMode === 'self') {
      return this.executeHeroSkill(skillSlot);
    }

    if (
      this.state.interactionMode.type === 'cast_skill' &&
      this.state.interactionMode.skillSlot === skillSlot
    ) {
      this.state.interactionMode = { type: 'default' };
      this.emit();
      return true;
    }

    this.state.interactionMode = { type: 'cast_skill', skillSlot };
    this.emit();
    return true;
  }

  private executeGokuRapidKiBlast(
    hero: NonNullable<GameState['hero']>,
    skill: (typeof HERO_MAP)['goku']['skills'][number],
    worldPos: Vec2 | undefined,
    skillDmgMult: number,
  ): boolean {
    const nearestTarget = this.state.enemies
      .filter((e) => e.hp > 0 && dist(hero.position, e.position) <= skill.range + e.radius)
      .sort((a, b) => dist(hero.position, a.position) - dist(hero.position, b.position))[0];
    const targetPos = nearestTarget
      ? { ...nearestTarget.position }
      : worldPos
        ? this.clampToRange(hero.position, worldPos, skill.range)
        : { ...hero.position };
    const radius = skill.radius ?? 95;
    const dmg = Math.round((skill.damage ?? 155) * skillDmgMult);
    const stunDur = skill.duration ?? 1.6;
    const dashFrom = { ...hero.position };
    hero.position = { ...targetPos };
    hero.moveTarget = null;
    let hits = 0;

    for (const enemy of this.state.enemies) {
      if (enemy.hp <= 0) continue;
      if (dist(targetPos, enemy.position) <= radius + enemy.radius) {
        this.applyDamageToEnemy(enemy, dmg, 'magic', 'hero', {
          fromPos: dashFrom,
          isCrit: true,
          labelPrefix: '💥4연타',
        });
        if (enemy.hp > 0) {
          this.applyStatusEffect(enemy, 'stun', stunDur, 1);
        }
        hits++;
      }
    }

    this.spawnVisualEffect({
      kind: 'dash_slash',
      position: dashFrom,
      endPosition: targetPos,
      radius: 28,
      color: '#38bdf8',
      duration: 0.36,
    });
    this.spawnVisualEffect({
      kind: 'ring',
      position: targetPos,
      radius,
      color: '#38bdf8',
      duration: 0.45,
    });
    this.spawnParticles(targetPos, 22, '#7dd3fc', 65, 200, 2.8, 5.5, 0.5, -25);
    this.spawnFloatingText(`💥 돌진 4연타! (${hits}명 기절)`, targetPos, '#7dd3fc', {
      fontSize: 16,
      scalePop: true,
    });
    if (hits > 0) this.triggerHitStop(0.055);
    this.triggerScreenShake(9, 0.25, 0.016, targetPos);
    this.emitSound('slash');
    return true;
  }

  private executeGokuKamehameha(
    hero: NonNullable<GameState['hero']>,
    skill: (typeof HERO_MAP)['goku']['skills'][number],
    worldPos: Vec2 | undefined,
    skillDmgMult: number,
  ): boolean {
    if (!worldPos) return false;
    const targetPos = this.clampToRange(hero.position, worldPos, skill.range);
    const radius = skill.radius ?? 115;
    const dmg = Math.round((skill.damage ?? 250) * skillDmgMult);
    const dur = skill.duration ?? 2.5;
    const slowRatio = skill.values?.slowRatio ?? 0.45;
    const mrShred = skill.values?.mrShred ?? 0.3;
    const hitPoints: Vec2[] = [];
    let hits = 0;

    for (const enemy of this.state.enemies) {
      if (enemy.hp <= 0) continue;
      if (dist(targetPos, enemy.position) <= radius + enemy.radius) {
        this.applyDamageToEnemy(enemy, dmg, 'magic', 'hero', {
          fromPos: hero.position,
          isCrit: true,
          labelPrefix: '⚡에네르기파',
        });
        if (enemy.hp > 0) {
          this.applyStatusEffect(enemy, 'slow', dur, slowRatio);
          this.applyStatusEffect(enemy, 'mr_shred', dur, mrShred);
        }
        hitPoints.push({ ...enemy.position });
        this.spawnParticles(enemy.position, 14, '#fde047', 65, 210, 2.5, 5.2, 0.45, -15);
        hits++;
      }
    }

    this.spawnVisualEffect({
      kind: 'kamehameha_beam',
      position: { x: hero.position.x, y: hero.position.y - 32 },
      endPosition: targetPos,
      points: hitPoints,
      radius,
      color: '#facc15',
      duration: 0.72,
    });
    this.spawnVisualEffect({
      kind: 'ring',
      position: targetPos,
      radius,
      color: '#facc15',
      duration: 0.62,
    });
    this.spawnParticles(targetPos, 28, '#fde047', 70, 220, 3.0, 6.2, 0.6, -20);
    this.spawnFloatingText(`⚡ 금색 에네르기파! (${hits}명)`, targetPos, '#fef08a', {
      fontSize: 17,
      scalePop: true,
    });
    if (hits > 0) this.triggerHitStop(0.068);
    this.triggerScreenShake(12, 0.34, 0.02, targetPos);
    this.emitSound('magic');
    return true;
  }

  private executeGokuSpiritBomb(
    hero: NonNullable<GameState['hero']>,
    skill: (typeof HERO_MAP)['goku']['skills'][number],
    skillDmgMult: number,
    isLv100Override?: boolean,
  ): boolean {
    const radius = skill.radius ?? 200;
    const dmg = Math.round((skill.damage ?? 320) * skillDmgMult);
    const buffDur = skill.duration ?? 6.0;
    const stunDur = skill.values?.stunDuration ?? 2.0;
    const healRatio = skill.values?.healRatio ?? 0.3;

    hero.passiveBuffTimer = Math.max(hero.passiveBuffTimer, buffDur);
    this.recalculateHeroStats();
    hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * healRatio));

    const isMaxSsj = isLv100Override ?? hero.level >= 50;
    let hits = 0;
    if (isMaxSsj) {
      const aliveEnemies = this.state.enemies
        .filter((e) => e.hp > 0)
        .sort(
          (a, b) =>
            b.distanceTraveled / Math.max(1, b.totalPathLength) -
            a.distanceTraveled / Math.max(1, a.totalPathLength),
        );
      const aliveBosses = aliveEnemies.filter((e) => e.archetype === 'boss');
      const aliveNonBosses = aliveEnemies.filter((e) => e.archetype !== 'boss');
      const wipeCount =
        aliveNonBosses.length > 0 ? Math.max(1, Math.ceil(aliveNonBosses.length * 0.3)) : 0;
      const wipeIds = new Set(aliveNonBosses.slice(0, wipeCount).map((e) => e.id));

      let beamCount = 0;
      const orbOrigin = { x: hero.position.x, y: hero.position.y - 84 };
      for (const boss of aliveBosses) {
        if (beamCount < 14) {
          this.spawnVisualEffect({
            kind: 'line_beam',
            position: { ...orbOrigin },
            endPosition: { ...boss.position },
            radius: 6,
            color: '#fde047',
            duration: 0.45,
          });
          beamCount++;
        }
        const bossDmg = Math.max(1, Math.round(boss.hp * 0.3));
        this.applyDamageToEnemy(boss, bossDmg, 'true', 'hero', {
          fromPos: hero.position,
          isCrit: true,
          labelPrefix: '💥보스30%',
          bypassBansheeImmunity: true,
        });
        this.spawnParticles(boss.position, 14, '#fef08a', 60, 190, 2.5, 5.2, 0.5, -20);
        hits++;
      }
      for (const enemy of aliveNonBosses) {
        if (wipeIds.has(enemy.id)) {
          if (beamCount < 14) {
            this.spawnVisualEffect({
              kind: 'line_beam',
              position: { ...orbOrigin },
              endPosition: { ...enemy.position },
              radius: 6,
              color: '#fde047',
              duration: 0.45,
            });
            beamCount++;
          }
          this.applyDamageToEnemy(
            enemy,
            Math.max(dmg, Math.ceil(enemy.hp) + 99999),
            'true',
            'hero',
            {
              fromPos: hero.position,
              isCrit: true,
              labelPrefix: '💥소멸',
              bypassBansheeImmunity: true,
            },
          );
          this.spawnParticles(enemy.position, 14, '#fef08a', 60, 190, 2.5, 5.2, 0.5, -20);
          hits++;
        } else if (dist(hero.position, enemy.position) <= radius + enemy.radius) {
          this.applyDamageToEnemy(enemy, dmg, 'true', 'hero', {
            fromPos: hero.position,
            isCrit: true,
            labelPrefix: '🌐원기옥',
            bypassBansheeImmunity: true,
          });
        }
      }
    } else {
      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        if (dist(hero.position, enemy.position) <= radius + enemy.radius) {
          this.applyDamageToEnemy(enemy, dmg, 'true', 'hero', {
            fromPos: hero.position,
            isCrit: true,
            labelPrefix: '🌐원기옥',
            bypassBansheeImmunity: true,
          });
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'stun', stunDur, 1);
          }
          hits++;
        }
      }
    }

    const fxRadius = isMaxSsj ? 520 : radius;
    this.spawnVisualEffect({
      kind: 'spirit_bomb_orb',
      position: { ...hero.position },
      radius: fxRadius,
      color: isMaxSsj ? '#facc15' : '#38bdf8',
      duration: 1.05,
    });
    this.spawnVisualEffect({
      kind: 'horn_wave',
      position: { ...hero.position },
      radius: fxRadius,
      color: isMaxSsj ? '#facc15' : '#38bdf8',
      duration: 0.72,
    });
    this.spawnParticles(hero.position, isMaxSsj ? 44 : 32, isMaxSsj ? '#fef08a' : '#7dd3fc', 75, 240, 3.2, 6.5, 0.68, -35);
    this.spawnFloatingText(
      isMaxSsj
        ? `🌟 초사이어인 원기옥! 적군 30% 소멸·보스 30% 피해 (${hits}명)`
        : `🌐 원기옥 · 계왕권! (${hits}명)`,
      hero.position,
      isMaxSsj ? '#fef08a' : '#bae6fd',
      {
        fontSize: 17,
        scalePop: true,
      },
    );
    if (hits > 0) this.triggerHitStop(0.075);
    this.triggerScreenShake(13, 0.36, 0.024, hero.position);
    this.emitSound('evolve');
    return true;
  }

  private executeHorusSolarDive(
    hero: NonNullable<GameState['hero']>,
    skill: (typeof HERO_MAP)['horus']['skills'][number],
    worldPos: Vec2 | undefined,
    skillDmgMult: number,
  ): boolean {
    if (!worldPos) return false;
    const targetPos = this.clampToRange(hero.position, worldPos, skill.range);
    const radius = skill.radius ?? 105;
    const dmg = Math.round((skill.damage ?? 165) * skillDmgMult);
    const stunDur = skill.duration ?? 2.0;
    let hits = 0;

    for (const enemy of this.state.enemies) {
      if (enemy.hp <= 0) continue;
      if (dist(targetPos, enemy.position) <= radius + enemy.radius) {
        this.applyDamageToEnemy(enemy, dmg, 'magic', 'hero', {
          fromPos: hero.position,
          isCrit: true,
          labelPrefix: '☀️태양창',
        });
        if (enemy.hp > 0) {
          this.applyStatusEffect(enemy, 'stun', stunDur, 1);
        }
        hits++;
      }
    }

    this.spawnVisualEffect({
      kind: 'ring',
      position: targetPos,
      radius,
      color: '#facc15',
      duration: 0.48,
    });
    this.spawnParticles(targetPos, 20, '#fde047', 65, 190, 2.8, 5.8, 0.55, -30);
    this.spawnFloatingText(`☀️ 태양의 심판! (${hits}명 기절)`, targetPos, '#fef08a', {
      fontSize: 16,
      scalePop: true,
    });
    if (hits > 0) this.triggerHitStop(0.055);
    this.triggerScreenShake(9, 0.25, 0.016, targetPos);
    this.emitSound('lightning');
    return true;
  }

  private executeHorusEyeOfRa(
    hero: NonNullable<GameState['hero']>,
    skill: (typeof HERO_MAP)['horus']['skills'][number],
    worldPos: Vec2 | undefined,
    skillDmgMult: number,
  ): boolean {
    if (!worldPos) return false;
    const targetPos = this.clampToRange(hero.position, worldPos, skill.range);
    const radius = skill.radius ?? 125;
    const dmg = Math.round((skill.damage ?? 130) * skillDmgMult);
    const dur = skill.duration ?? 4.5;
    const shred = skill.values?.shred ?? 0.3;
    const burnDps = Math.round((skill.values?.burnDps ?? 45) * skillDmgMult);
    let hits = 0;

    for (const enemy of this.state.enemies) {
      if (enemy.hp <= 0) continue;
      if (dist(targetPos, enemy.position) <= radius + enemy.radius) {
        this.applyDamageToEnemy(enemy, dmg, 'true', 'hero', {
          fromPos: hero.position,
          isCrit: true,
          labelPrefix: '👁️라의눈',
        });
        if (enemy.hp > 0) {
          this.applyStatusEffect(enemy, 'armor_shred', dur, shred);
          this.applyStatusEffect(enemy, 'mr_shred', dur, shred);
          this.applyStatusEffect(enemy, 'burn', dur, burnDps);
        }
        hits++;
      }
    }

    this.spawnVisualEffect({
      kind: 'ring',
      position: targetPos,
      radius,
      color: '#f59e0b',
      duration: 0.65,
    });
    this.spawnParticles(targetPos, 24, '#fbbf24', 50, 175, 2.5, 5.5, 0.6, -20);
    this.spawnFloatingText(`👁️ 라의 눈! (${hits}명)`, targetPos, '#fde047', {
      fontSize: 16,
      scalePop: true,
    });
    if (hits > 0) this.triggerHitStop(0.05);
    this.emitSound('magic');
    return true;
  }

  private executeWarlockDimensionObliterate(
    hero: NonNullable<GameState['hero']>,
    skill: (typeof HERO_MAP)['warlock']['skills'][number],
    worldPos: Vec2 | undefined,
    skillDmgMult: number,
    isLv100Override?: boolean,
  ): boolean {
    if (!worldPos) return false;
    const isLv100 = isLv100Override ?? hero.level >= 50;
    const targetPos = this.clampToRange(hero.position, worldPos, skill.range);
    const radius = isLv100 ? 500 : (skill.radius ?? 140);
    const dmg = Math.round((skill.damage ?? 225) * skillDmgMult);
    const stunDur = isLv100 ? 4.0 : (skill.duration ?? 2.0);
    let hits = 0;

    for (const enemy of this.state.enemies) {
      if (enemy.hp <= 0) continue;
      if (isLv100 || dist(targetPos, enemy.position) <= radius + enemy.radius) {
        this.applyDamageToEnemy(enemy, dmg, 'magic', 'hero', {
          fromPos: targetPos,
          isCrit: true,
          labelPrefix: '차원흑마법',
        });
        if (enemy.hp > 0) {
          this.applyStatusEffect(enemy, 'stun', stunDur, 1);
          if (isLv100) {
            this.applyStatusEffect(enemy, 'armor_shred', 10.0, 0.99);
            this.applyStatusEffect(enemy, 'mr_shred', 10.0, 0.99);
          }
        }
        hits++;
      }
    }

    this.spawnVisualEffect({
      kind: 'dimension_rift',
      position: targetPos,
      radius,
      color: '#6b7280',
      duration: stunDur,
    });
    this.spawnParticles(targetPos, isLv100 ? 48 : 34, '#6b7280', 85, 250, 3.0, 6.5, 0.75, -45);
    this.spawnParticles(targetPos, 24, '#9ca3af', 60, 200, 2.6, 5.5, 0.65, -35);
    this.spawnParticles(targetPos, 14, '#4b5563', 70, 210, 2.0, 4.2, 0.5, -55);
    this.spawnFloatingText(
      isLv100
        ? `🌌 Lv.50 전역 차원의 흑마법! (${hits}명 기절 · 물방/마저 -99%)`
        : `🌌 차원의 흑마법! (${hits}명 기절)`,
      targetPos,
      '#f0abfc',
      {
        fontSize: 17,
        scalePop: true,
      },
    );
    if (hits > 0) this.triggerHitStop(0.068);
    this.triggerScreenShake(12, 0.34, 0.022, targetPos);
    this.emitSound('explosion');
    return true;
  }

  private executeHorusWingsOfHorus(
    hero: NonNullable<GameState['hero']>,
    skill: (typeof HERO_MAP)['horus']['skills'][number],
    skillDmgMult: number,
    isLv100Override?: boolean,
  ): boolean {
    const isLv100 = isLv100Override ?? hero.level >= 50;
    const radius = isLv100 ? 200 : (skill.radius ?? 190);
    const dmg = Math.round((skill.damage ?? 260) * skillDmgMult);
    const buffDur = skill.duration ?? 6.0;
    const slowDur = skill.values?.slowDuration ?? 3.0;
    const slowRatio = skill.values?.slowRatio ?? 0.5;
    const healRatio = skill.values?.healRatio ?? 0.35;

    hero.passiveBuffTimer = Math.max(hero.passiveBuffTimer, buffDur);
    this.recalculateHeroStats();
    hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * healRatio));

    for (const s of this.state.soldiers) {
      if (s.isAlive && dist(hero.position, s.position) <= radius) {
        s.hp = Math.min(s.maxHp, s.hp + Math.round(s.maxHp * healRatio));
      }
    }

    // Convert nearest 3 non-boss enemies (or ALL non-boss enemies in radius 200 at Lv.50!) into allies!
    const convertCandidates = this.state.enemies
      .filter(
        (e) =>
          e.hp > 0 &&
          e.archetype !== 'boss' &&
          dist(hero.position, e.position) <= radius + e.radius,
      )
      .sort((a, b) => dist(hero.position, a.position) - dist(hero.position, b.position));
    const toConvert = isLv100 ? convertCandidates : convertCandidates.slice(0, 3);
    const convertedIds = new Set(toConvert.map((e) => e.id));

    for (const enemy of toConvert) {
      if (enemy.blockedById !== null) {
        if (enemy.blockedByKind === 'hero') {
          hero.engagedEnemyIds = hero.engagedEnemyIds.filter((id) => id !== enemy.id);
        } else if (enemy.blockedByKind === 'soldier') {
          const blocker = this.state.soldiers.find((s) => s.id === enemy.blockedById);
          if (blocker && blocker.engagedEnemyId === enemy.id) blocker.engagedEnemyId = null;
        }
        enemy.blockedById = null;
        enemy.blockedByKind = null;
      }
      enemy.hp = 0;
      this.state.wave.killedInWave += 1;
      this.state.totalKills += 1;

      const allySoldier: SoldierInstance = {
        id: this.nextId('horus_ally'),
        towerId: 'hero',
        slotIndex: 0,
        position: { ...enemy.position },
        homeOffset: { x: 0, y: 0 },
        hp: enemy.maxHp,
        maxHp: enemy.maxHp,
        armor: enemy.armor,
        damage: Math.max(24, Math.round(enemy.damage * 1.5)),
        attackInterval: Math.max(0.55, enemy.attackInterval * 0.85),
        attackCooldown: 0,
        moveSpeed: Math.max(120, enemy.moveSpeed * 1.8),
        respawnTimer: 0,
        outOfCombatTimer: 0,
        isAlive: true,
        engagedEnemyId: null,
        canHitAir: enemy.isFlying,
        rangedAttackRange: enemy.isFlying ? 140 : 0,
        rangedDamage: enemy.isFlying ? Math.max(24, Math.round(enemy.damage * 1.5)) : 0,
        critChance: 0.15,
        critMultiplier: 1.6,
        healCooldown: 0,
        isPaladin: true,
        isBarbarian: false,
        isTemporary: true,
        remainingLifetime: 22,
        maxLifetime: 22,
        rallyAnchor: { ...enemy.position },
        convertedFromEnemy: true,
      };
      this.state.soldiers.push(allySoldier);
      this.spawnVisualEffect({
        kind: 'summon_burst',
        position: { ...enemy.position },
        radius: 36,
        color: '#facc15',
        duration: 0.45,
      });
    }

    let hits = 0;
    for (const enemy of this.state.enemies) {
      if (enemy.hp <= 0 || convertedIds.has(enemy.id)) continue;
      if (dist(hero.position, enemy.position) <= radius + enemy.radius) {
        this.applyDamageToEnemy(enemy, dmg, 'magic', 'hero', {
          fromPos: hero.position,
          isCrit: true,
          labelPrefix: '🪽천공',
        });
        if (enemy.hp > 0) {
          this.applyStatusEffect(enemy, 'slow', slowDur, slowRatio);
        }
        hits++;
      }
    }

    this.spawnVisualEffect({
      kind: 'horn_wave',
      position: { ...hero.position },
      radius,
      color: '#facc15',
      duration: 0.7,
    });
    this.spawnParticles(hero.position, 28, '#fef08a', 70, 220, 3.0, 6.2, 0.65, -35);
    this.spawnFloatingText(
      `🪽 ${isLv100 ? 'Lv.50 ' : ''}천공의 날개! (${toConvert.length}명 아군화${hits > 0 ? ` · ${hits}명 타격` : ''})`,
      hero.position,
      '#fef08a',
      { fontSize: 17, scalePop: true },
    );
    if (hits > 0 || toConvert.length > 0) this.triggerHitStop(0.065);
    this.triggerScreenShake(11, 0.3, 0.02, hero.position);
    this.emitSound('evolve');
    return true;
  }

  private executeWarlockDarkMagic(
    hero: NonNullable<GameState['hero']>,
    skill: (typeof HERO_MAP)['warlock']['skills'][number],
    worldPos: Vec2 | undefined,
    skillDmgMult: number,
  ): boolean {
    if (!worldPos) return false;
    const targetPos = this.clampToRange(hero.position, worldPos, skill.range);
    const radius = skill.radius ?? 105;
    const dmg = Math.round((skill.damage ?? 165) * skillDmgMult);
    const dur = skill.duration ?? 2.5;
    const shred = skill.values?.shred ?? 0.25;
    let hits = 0;

    for (const enemy of this.state.enemies) {
      if (enemy.hp <= 0) continue;
      if (dist(targetPos, enemy.position) <= radius + enemy.radius) {
        this.applyDamageToEnemy(enemy, dmg, 'magic', 'hero', {
          fromPos: hero.position,
          isCrit: true,
          labelPrefix: '흑마도',
        });
        if (enemy.hp > 0) {
          this.applyStatusEffect(enemy, 'curse', dur, shred);
          this.applyStatusEffect(enemy, 'mr_shred', dur, shred);
        }
        hits++;
      }
    }

    this.spawnVisualEffect({
      kind: 'dark_magic_orb',
      position: { x: hero.position.x, y: hero.position.y - 24 },
      endPosition: targetPos,
      radius,
      color: '#18181b',
      duration: 3.35,
    });
    this.spawnParticles(targetPos, 32, '#09090b', 45, 165, 4.2, 9.0, 0.95, -62);
    this.spawnParticles(targetPos, 24, '#27272a', 35, 145, 3.6, 7.6, 0.85, -48);
    this.spawnParticles(targetPos, 14, '#52525b', 28, 120, 2.4, 5.0, 0.72, -38);
    this.spawnFloatingText(`🔮 흑마도! (${hits}명 타격)`, targetPos, '#d4d4d8', {
      fontSize: 16,
      scalePop: true,
    });
    if (hits > 0) this.triggerHitStop(0.055);
    this.triggerScreenShake(9, 0.28, 0.018, targetPos);
    this.emitSound('magic');
    return true;
  }

  private executeAlchemistAcidFlask(
    hero: NonNullable<GameState['hero']>,
    skill: (typeof HERO_MAP)['alchemist']['skills'][number],
    worldPos: Vec2 | undefined,
    skillDmgMult: number,
  ): boolean {
    if (!worldPos) return false;
    const targetPos = this.clampToRange(hero.position, worldPos, skill.range);
    const radius = skill.radius ?? 105;
    const dmg = Math.round((skill.damage ?? 135) * skillDmgMult);
    const dur = skill.duration ?? 4.0;
    const poisonDps = Math.round((skill.values?.poisonDps ?? 32) * skillDmgMult);
    const slowRatio = skill.values?.slowRatio ?? 0.35;
    let hits = 0;

    for (const enemy of this.state.enemies) {
      if (enemy.hp <= 0) continue;
      if (dist(targetPos, enemy.position) <= radius + enemy.radius) {
        this.applyDamageToEnemy(enemy, dmg, 'magic', 'hero', {
          fromPos: hero.position,
          isCrit: true,
          labelPrefix: '독성플라스크',
          attackStyle: 'chemical',
        });
        if (enemy.hp > 0) {
          this.applyStatusEffect(enemy, 'poison', dur, poisonDps);
          this.applyStatusEffect(enemy, 'slow', dur, slowRatio);
        }
        hits++;
      }
    }

    this.spawnVisualEffect({
      kind: 'acid_flask_throw',
      position: { ...hero.position },
      endPosition: targetPos,
      radius,
      color: '#22c55e',
      duration: 0.95,
    });
    this.spawnParticles(targetPos, 28, '#4ade80', 60, 195, 2.8, 5.8, 0.58, -35);
    this.spawnParticles(targetPos, 14, '#bef264', 45, 145, 2.2, 4.4, 0.45, -25);
    this.spawnFloatingText(`🧪 독성 플라스크! (${hits}명 중독)`, targetPos, '#86efac', {
      fontSize: 16,
      scalePop: true,
    });
    if (hits > 0) this.triggerHitStop(0.05);
    this.triggerScreenShake(8, 0.24, 0.016, targetPos);
    this.emitSound('explosion');
    return true;
  }

  private executeAlchemistVitalityElixir(
    hero: NonNullable<GameState['hero']>,
    skill: (typeof HERO_MAP)['alchemist']['skills'][number],
  ): boolean {
    const radius = skill.radius ?? 190;
    const healRatio = skill.values?.healRatio ?? 0.8;
    const heroHeal = Math.round(hero.maxHp * healRatio);
    hero.hp = Math.min(hero.maxHp, hero.hp + heroHeal);
    let healedAllies = 0;
    for (const s of this.state.soldiers) {
      if (!s.isAlive) continue;
      s.hp = Math.min(s.maxHp, s.hp + Math.round(s.maxHp * healRatio));
      this.spawnParticles(s.position, 8, '#fde047', 30, 100, 2.2, 4.2, 0.44, -32);
      healedAllies++;
    }

    this.spawnVisualEffect({
      kind: 'vitality_aura',
      position: { ...hero.position },
      radius,
      color: '#facc15',
      duration: 0.85,
    });
    this.spawnParticles(hero.position, 24, '#fde047', 45, 165, 2.6, 5.2, 0.56, -45);
    this.spawnParticles(hero.position, 14, '#f59e0b', 35, 125, 2.2, 4.4, 0.48, -35);
    this.spawnFloatingText(
      `✨ 활력의 비약! (+${heroHeal} HP · 아군 ${healedAllies}기)`,
      { x: hero.position.x, y: hero.position.y - 24 },
      '#fef08a',
      { fontSize: 16, scalePop: true },
    );
    this.emitSound('magic');
    return true;
  }

  private executeAlchemistTransmutationNova(
    hero: NonNullable<GameState['hero']>,
    skill: (typeof HERO_MAP)['alchemist']['skills'][number],
    worldPos: Vec2 | undefined,
    skillDmgMult: number,
    isLv100Override?: boolean,
  ): boolean {
    if (!worldPos) return false;
    const isLv100 = isLv100Override ?? hero.level >= 50;
    const targetPos = this.clampToRange(hero.position, worldPos, skill.range);
    const radius = isLv100 ? 300 : (skill.radius ?? 135);
    const dur = skill.duration ?? 5.0;
    const zoneDps = Math.round((skill.values?.zoneDps ?? 40) * skillDmgMult);
    const slowRatio = skill.values?.slowRatio ?? 0.5;
    const tickInterval = 0.5;
    const maxFrogs = isLv100 ? Infinity : 5;
    let frogs = 0;

    for (const enemy of this.state.enemies) {
      if (enemy.hp <= 0 || (!isLv100 && enemy.isFlying)) continue;
      if (dist(targetPos, enemy.position) <= radius + enemy.radius) {
        // Polymorph non-boss enemies into 50 HP, 0-attack hopping frogs (all in radius 300 at Lv.50, up to 5 before Lv.50)
        if (enemy.archetype !== 'boss' && !enemy.isFrog && frogs < maxFrogs) {
          enemy.isFrog = true;
          enemy.isFlying = false;
          enemy.maxHp = 50;
          enemy.hp = 50;
          enemy.armor = 0;
          enemy.magicResist = 0;
          enemy.damage = 0;
          enemy.moveSpeed = Math.min(enemy.moveSpeed, 48);
          frogs++;
          this.spawnVisualEffect({
            kind: 'frog_transform',
            position: { ...enemy.position },
            radius: 38,
            color: '#4ade80',
            duration: 0.78,
          });
          this.spawnFloatingText('🐸 개구리 변신! (HP 50)', enemy.position, '#bbf7d0', {
            fontSize: 14,
            scalePop: true,
          });
        }
      }
    }

    this.state.zones.push({
      id: this.nextId('zone'),
      kind: 'alchemy_zone',
      position: targetPos,
      radius,
      remaining: dur,
      duration: dur,
      tickTimer: tickInterval,
      tickInterval,
      damagePerTick: Math.round(zoneDps * tickInterval),
      damageType: 'magic',
      attackStyle: 'chemical',
      slowRatio,
      sourceId: 'hero',
    });

    this.spawnVisualEffect({
      kind: 'transmutation_blast',
      position: targetPos,
      radius,
      color: '#facc15',
      duration: 1.35,
    });
    this.spawnParticles(targetPos, 32, '#22c55e', 70, 230, 3.0, 6.2, 0.62, -40);
    this.spawnParticles(targetPos, 20, '#facc15', 55, 175, 2.4, 5.0, 0.52, -30);
    this.spawnFloatingText(
      isLv100
        ? `⚗️ Lv.50 대연금 폭발! (반경 300 · ${frogs}명 개구리 변신)`
        : frogs > 0
          ? `⚗️ 대연금 폭발! (${frogs}명 개구리 변신)`
          : '⚗️ 대연금 폭발! (부식 지대)',
      targetPos,
      '#fde047',
      {
        fontSize: isLv100 ? 18 : 17,
        scalePop: true,
      },
    );
    if (frogs > 0) this.triggerHitStop(0.064);
    this.triggerScreenShake(11, 0.32, 0.022, targetPos);
    this.emitSound('explosion');
    return true;
  }

  private executeHeroSkill(
    skillSlot: HeroSkillSlot,
    worldPos?: Vec2,
    isAutoCast = false,
  ): boolean {
    const hero = this.state.hero;
    if (!hero || !hero.isAlive) return false;
    if (hero.configId === 'terrak' && hero.terrakWallTimer > 0) {
      if (!isAutoCast) {
        this.spawnFloatingText('🧱 최후의 벽 변신 중 공격 불가', hero.position, '#e9d5ff');
      }
      return false;
    }
    const idx = skillSlot - 1;
    if (!isHeroSkillUnlocked(hero.level, skillSlot)) {
      if (!isAutoCast) {
        const reqLv = getHeroSkillUnlockLevel(skillSlot);
        this.spawnFloatingText(`🔒 ${reqLv}레벨에 해금됩니다!`, hero.position, '#fca5a5');
      }
      return false;
    }
    if (hero.skillCooldowns[idx] > 0) return false;

    const cfg = HERO_MAP[hero.configId];
    const rawSkill = cfg.skills[idx];
    const computed = this.getHeroComputedStats();
    if (!computed) return false;

    const manaCost = Math.max(0, Math.round((rawSkill.manaCost ?? 40) * computed.manaCostMult));
    if (hero.mp < manaCost) {
      if (!isAutoCast) {
        this.spawnFloatingText(
          `💧 마나 부족! (${Math.floor(hero.mp)}/${manaCost})`,
          hero.position,
          '#93c5fd',
        );
      }
      return false;
    }

    const skill = {
      ...rawSkill,
      radius:
        rawSkill.radius !== undefined
          ? Math.round(rawSkill.radius * computed.skillRadiusMult)
          : undefined,
      duration:
        rawSkill.duration !== undefined
          ? Number((rawSkill.duration * computed.skillDurationMult).toFixed(2))
          : undefined,
    };

    const ignisPassiveBoost =
      hero.configId === 'ignis' && hero.passiveBuffTimer > 0
        ? 1 + (cfg.passive.values.damageBonus ?? 0.5)
        : 1.0;
    const skillDmgMult =
      computed.skillDamageMult * this.state.modifiers.heroDamageMult * ignisPassiveBoost;
    // Top-level rule: Lv.50 skill enhancement has an 8s minimum cooldown; casting within 8s casts the normal skill.
    const isLv100Ready = this.isLv100SkillReady(hero, skillSlot);
    // Enforce global rule: skill cast range never exceeds hero's basic attackRange!
    const maxCastRange =
      skill.id === 'arcane_boulder' || skill.id === 'piercing_shot'
        ? skill.range
        : Math.min(skill.range, computed.attackRange);

    let executed = false;

    if (skill.id === 'shield_slam') {
      const radius = skill.radius ?? 105;
      const dmg = Math.round((skill.damage ?? 140) * skillDmgMult);
      const stunDur = skill.duration ?? 3.0;
      const armorShred = skill.values?.armorShred ?? 0.25;
      let hitCount = 0;

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0 || enemy.isFlying) continue;
        if (dist(hero.position, enemy.position) <= radius + enemy.radius) {
          this.applyDamageToEnemy(enemy, dmg, 'physical', 'hero', {
            fromPos: hero.position,
            isCrit: true,
          });
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'stun', stunDur, 1);
            this.applyStatusEffect(enemy, 'curse', 4.0, armorShred);
          }
          hitCount++;
        }
      }

      this.spawnVisualEffect({
        kind: 'hammer_shockwave',
        position: { x: hero.position.x + 30, y: hero.position.y + 6 },
        radius: radius * 0.9,
        color: '#fef08a',
        duration: 0.62,
      });
      this.spawnParticles(hero.position, 22, '#a8864f', 60, 190, 2.6, 5.4, 0.55, 30);
      this.spawnParticles(hero.position, 10, '#fde047', 50, 150, 2.0, 4.0, 0.4, 10);
      this.spawnFloatingText(`🛡️ 방패 강타! (${hitCount}명 기절·방어↓)`, hero.position, '#93c5fd', {
        fontSize: 16,
        scalePop: true,
      });
      if (hitCount > 0) this.triggerHitStop(0.06);
      this.triggerScreenShake(12, 0.36);
      this.emitSound('explosion');
      executed = true;
    } else if (skill.id === 'unyielding_shout') {
      const radius = skill.radius ?? 145;
      const maxTargets = skill.values?.maxTargets ?? 5;
      const dur = skill.duration ?? 5.0;
      const shoutDmg = Math.round((skill.damage ?? 90) * skillDmgMult);
      const healRatio = skill.values?.healRatio ?? 0.15;
      hero.damageReductionTimer = Math.max(hero.damageReductionTimer, dur);
      const selfHeal = Math.round(hero.maxHp * healRatio);
      hero.hp = Math.min(hero.maxHp, hero.hp + selfHeal);

      const candidates = this.state.enemies
        .filter(
          (e) =>
            e.hp > 0 &&
            !e.isFlying &&
            dist(hero.position, e.position) <= radius + e.radius,
        )
        .sort((a, b) => dist(hero.position, a.position) - dist(hero.position, b.position))
        .slice(0, maxTargets);

      for (const enemy of candidates) {
        if (shoutDmg > 0) {
          this.applyDamageToEnemy(enemy, shoutDmg, 'physical', 'hero', { fromPos: hero.position });
        }
        if (enemy.hp <= 0) continue;
        if (enemy.blockedByKind === 'soldier' && enemy.blockedById) {
          const prevSoldier = this.state.soldiers.find((s) => s.id === enemy.blockedById);
          if (prevSoldier && prevSoldier.engagedEnemyId === enemy.id) {
            prevSoldier.engagedEnemyId = null;
          }
        }
        enemy.blockedById = 'hero';
        enemy.blockedByKind = 'hero';
        if (!hero.engagedEnemyIds.includes(enemy.id)) {
          hero.engagedEnemyIds.push(enemy.id);
        }
        // Pull taunted enemy slightly toward Baldur
        enemy.position = moveTowards(enemy.position, hero.position, Math.min(36, dist(enemy.position, hero.position) * 0.5));
      }

      this.spawnVisualEffect({
        kind: 'taunt_wave',
        position: { ...hero.position },
        radius,
        color: '#facc15',
        duration: 0.9,
      });
      this.spawnParticles(hero.position, 16, '#fef9c3', 80, 230, 2.0, 4.2, 0.4, -20);
      this.spawnFloatingText(
        `📣 불굴의 외침! (${candidates.length}명 도발 · +${selfHeal} HP)`,
        hero.position,
        '#fde047',
      );
      this.triggerHitStop(0.05);
      this.triggerScreenShake(11, 0.4);
      this.emitSound('explosion');
      this.emitSound('horn');
      executed = true;
    } else if (skill.id === 'arrow_rain') {
      if (!worldPos) return false;
      const isLv100 = isLv100Ready;
      const targetPos = isLv100
        ? { x: this.state.map.width / 2, y: this.state.map.height / 2 }
        : this.clampToRange(hero.position, worldPos, skill.range);
      const radius = isLv100 ? 1200 : (skill.radius ?? 95);
      const dur = isLv100 ? 10.0 : (skill.duration ?? 3.0);
      const tickInterval = 0.5;
      const dps = (skill.damage ?? 42) * skillDmgMult * (isLv100 ? 3 : 1);
      const damagePerTick = Math.round(dps * tickInterval);
      const slowRatio = skill.values?.slowRatio ?? 0.4;

      this.state.zones.push({
        id: this.nextId('zone'),
        kind: 'arrow_rain',
        position: targetPos,
        radius,
        remaining: dur,
        duration: dur,
        tickTimer: 0, // immediate first tick
        tickInterval,
        damagePerTick,
        damageType: 'physical',
        attackStyle: 'pierce',
        slowRatio,
        sourceId: 'hero',
        poisonPctPerSec: isLv100 ? 0.03 : undefined,
        poisonDuration: isLv100 ? 10.0 : undefined,
      });
      this.spawnFloatingText(
        isLv100 ? '🏹 Lv.50 전역 화살비 (10초 · DPS 3배 · 맹독 초당 3%)!' : '🏹 화살비!',
        isLv100 ? hero.position : targetPos,
        '#86efac',
        { fontSize: isLv100 ? 18 : 14, scalePop: isLv100 },
      );
      this.emitSound('arrow');
      executed = true;
    } else if (skill.id === 'piercing_shot') {
      const nearest = this.findNearestEnemyTo(hero.position, false);
      if (!nearest && !worldPos) {
        this.spawnFloatingText('주변에 적이 없습니다', hero.position, '#fca5a5');
        return false;
      }
      const aimPos = nearest ? nearest.position : worldPos!;
      const dx = aimPos.x - hero.position.x;
      const dy = aimPos.y - hero.position.y;
      const len = Math.hypot(dx, dy) || 1;
      const endPos: Vec2 = {
        x: hero.position.x + (dx / len) * skill.range,
        y: hero.position.y + (dy / len) * skill.range,
      };
      const dmg = Math.round((skill.damage ?? 210) * skillDmgMult);
      let hits = 0;
      const hitPoints: Vec2[] = [];

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        const proj = projectPointToSegment(enemy.position, hero.position, endPos);
        if (proj.distance <= 34 + enemy.radius) {
          hitPoints.push({ ...enemy.position });
          this.applyDamageToEnemy(enemy, dmg, 'true', 'hero', {
            isCrit: true,
            labelPrefix: '관통',
            fromPos: hero.position,
          });
          hits++;
        }
      }

      this.spawnVisualEffect({
        kind: 'great_arrow',
        position: { x: hero.position.x, y: hero.position.y - 24 },
        endPosition: { x: endPos.x, y: endPos.y - 24 },
        points: hitPoints.map((p) => ({ x: p.x, y: p.y - 24 })),
        radius: 16,
        color: '#4ade80',
        duration: 0.62,
      });
      this.spawnParticles({ x: hero.position.x, y: hero.position.y - 24 }, 10, '#bbf7d0', 60, 190, 1.6, 3.4, 0.3, -10);
      this.spawnFloatingText(`🏹 롱보우! (${hits}명 관통)`, hero.position, '#86efac', {
        fontSize: 15,
        scalePop: true,
      });
      this.triggerScreenShake(5, 0.16);
      this.emitSound('crit');
      executed = true;
    } else if (skill.id === 'razor_leaf_storm') {
      if (!worldPos) return false;
      const isLv100 = isLv100Ready;
      if (isLv100) {
        const stormRadius = 400;
        let affected = 0;
        this.spawnVisualEffect({
          kind: 'leaf_storm',
          position: { x: hero.position.x, y: hero.position.y - 26 },
          endPosition: { ...hero.position },
          radius: stormRadius,
          color: '#a855f7',
          duration: 1.45,
        });
        this.spawnParticles(hero.position, 28, '#34d399', 95, 270, 2.4, 5.2, 0.72, -45);
        this.spawnParticles(hero.position, 18, '#c084fc', 85, 240, 2.2, 4.8, 0.68, -40);
        for (const enemy of [...this.state.enemies]) {
          if (enemy.hp <= 0) continue;
          if (dist(hero.position, enemy.position) <= stormRadius + enemy.radius) {
            const cutDmg = Math.max(1, Math.round(enemy.hp * 0.7));
            this.applyDamageToEnemy(enemy, cutDmg, 'true', 'hero', {
              fromPos: hero.position,
              isCrit: true,
              labelPrefix: '🍃70%',
            });
            if (enemy.hp > 0 && enemy.archetype !== 'boss') {
              if (enemy.blockedById) {
                if (enemy.blockedByKind === 'soldier') {
                  const s = this.state.soldiers.find((sol) => sol.id === enemy.blockedById);
                  if (s && s.engagedEnemyId === enemy.id) s.engagedEnemyId = null;
                } else if (enemy.blockedByKind === 'hero' && this.state.hero) {
                  this.state.hero.engagedEnemyIds = this.state.hero.engagedEnemyIds.filter(
                    (id) => id !== enemy.id,
                  );
                }
                enemy.blockedById = null;
                enemy.blockedByKind = null;
              }
              enemy.distanceTraveled = Math.max(0, enemy.distanceTraveled - 400);
              enemy.position = this.pathSystem.samplePosition(
                enemy.pathId,
                enemy.distanceTraveled,
              );
            }
            this.spawnParticles(enemy.position, 10, '#5eead4', 70, 195, 2.0, 4.2, 0.46, -20);
            affected++;
          }
        }
        this.spawnFloatingText(
          `🍃 Lv.50 잎날 태풍! 적 ${affected}명 체력 70% 감소 · 400 넉백(보스 넉백 제외)!`,
          hero.position,
          '#c084fc',
          { fontSize: 17, scalePop: true },
        );
        this.triggerScreenShake(11, 0.35, 0.02, hero.position);
        this.emitSound('magic');
        executed = true;
      } else {
        const targetPos = this.clampToRange(hero.position, worldPos, maxCastRange);
        const radius = skill.radius ?? 105;
        const dmg = Math.round((skill.damage ?? 145) * skillDmgMult);
        const poisonDur = skill.duration ?? 3.0;
        const poisonDps = Math.round((skill.values?.poisonDps ?? 24) * skillDmgMult);
        let hits = 0;

        for (const enemy of this.state.enemies) {
          if (enemy.hp <= 0) continue;
          const onPath =
            projectPointToSegment(enemy.position, hero.position, targetPos).distance <=
            42 + enemy.radius;
          const inStorm = dist(targetPos, enemy.position) <= radius + enemy.radius;
          if (onPath || inStorm) {
            this.applyDamageToEnemy(enemy, dmg, 'magic', 'hero', {
              fromPos: hero.position,
              isCrit: true,
              labelPrefix: '잎날',
            });
            if (enemy.hp > 0) {
              this.applyStatusEffect(enemy, 'poison', poisonDur, poisonDps);
            }
            hits++;
          }
        }

        this.spawnVisualEffect({
          kind: 'leaf_storm',
          position: { x: hero.position.x, y: hero.position.y - 26 },
          endPosition: { ...targetPos },
          radius,
          color: '#a855f7',
          duration: 1.15,
        });
        this.spawnParticles(targetPos, 14, '#34d399', 55, 165, 2.0, 4.0, 0.54, -35);
        this.spawnParticles(targetPos, 10, '#c084fc', 45, 140, 1.8, 3.6, 0.48, -45);
        this.spawnFloatingText(`🍃 잎날 폭풍! (${hits}명 베어넘김)`, targetPos, '#a7f3d0', {
          fontSize: 16,
          scalePop: true,
        });
        if (hits > 0) this.triggerHitStop(0.045);
        this.triggerScreenShake(7, 0.22, 0.015, targetPos);
        this.emitSound('slash');
        executed = true;
      }
    } else if (skill.id === 'bramble_wall') {
      if (!worldPos) return false;
      const targetPos = this.clampToRange(hero.position, worldPos, maxCastRange);
      const wallLength = skill.values?.wallLength ?? 124;
      const wallThickness = skill.values?.wallThickness ?? 36;
      const halfLen = wallLength * 0.5;
      const halfThick = wallThickness * 0.5;
      const dur = skill.duration ?? 5.0;
      const burstDmg = Math.round((skill.damage ?? 85) * skillDmgMult);
      const tickDps = (skill.values?.tickDps ?? 75) * skillDmgMult;
      const tickInterval = 0.4;

      // Orient straight thorn wall perpendicular to hero -> targetPos vector!
      let dx = targetPos.x - hero.position.x;
      let dy = targetPos.y - hero.position.y;
      const len = Math.hypot(dx, dy);
      if (len < 1) {
        dx = 1;
        dy = 0;
      } else {
        dx /= len;
        dy /= len;
      }
      const px = -dy;
      const py = dx;
      const wallStart: Vec2 = { x: targetPos.x - px * halfLen, y: targetPos.y - py * halfLen };
      const wallEnd: Vec2 = { x: targetPos.x + px * halfLen, y: targetPos.y + py * halfLen };

      let hits = 0;
      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0 || enemy.isFlying) continue;
        if (projectPointToSegment(enemy.position, wallStart, wallEnd).distance <= halfThick + enemy.radius) {
          this.applyDamageToEnemy(enemy, burstDmg, 'magic', 'hero', { fromPos: targetPos });
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'root', 1.0, 1);
          }
          hits++;
        }
      }

      this.state.zones.push({
        id: this.nextId('zone'),
        kind: 'bramble_wall',
        position: targetPos,
        radius: halfLen,
        wallStart,
        wallEnd,
        wallHalfThickness: halfThick,
        remaining: dur,
        duration: dur,
        tickTimer: tickInterval,
        tickInterval,
        damagePerTick: Math.round(tickDps * tickInterval),
        damageType: 'magic',
        attackStyle: 'magic',
        slowRatio: 0.9,
        sourceId: 'hero',
      });

      this.spawnParticles(targetPos, 18, '#34d399', 50, 150, 2.2, 4.6, 0.48, -40);
      this.spawnParticles(targetPos, 12, '#a855f7', 40, 130, 2.0, 4.2, 0.45, -35);
      this.spawnParticles(targetPos, 10, '#57534e', 35, 115, 2.0, 4.0, 0.42, -30);
      this.spawnFloatingText(`🌿 가시나무 장벽! (${hits}명 속박)`, targetPos, '#a7f3d0', {
        fontSize: 16,
        scalePop: true,
      });
      this.triggerScreenShake(7, 0.24, 0.016, targetPos);
      this.emitSound('skill');
      executed = true;
    } else if (skill.id === 'dark_magic_attack') {
      executed = this.executeWarlockDarkMagic(hero, skill, worldPos, skillDmgMult);
    } else if (skill.id === 'shadow_binding_circle') {
      if (!worldPos) return false;
      const targetPos = this.clampToRange(hero.position, worldPos, skill.range);
      const radius = skill.radius ?? 115;
      const dur = skill.duration ?? 3.5;
      const dps = Math.round((skill.damage ?? 40) * skillDmgMult);
      const slowRatio = skill.values?.slowRatio ?? 0.8;
      const tickInterval = 0.5;

      this.state.zones.push({
        id: this.nextId('zone'),
        kind: 'shadow_bind_zone',
        position: targetPos,
        radius,
        remaining: dur,
        duration: dur,
        tickTimer: tickInterval,
        tickInterval,
        damagePerTick: Math.round(dps * tickInterval),
        damageType: 'magic',
        attackStyle: 'magic',
        slowRatio,
        sourceId: 'hero',
      });

      this.spawnParticles(targetPos, 20, '#09090b', 45, 145, 2.5, 5.0, 0.52, -20);
      this.spawnFloatingText('✡️ 어둠의 주술진!', targetPos, '#e9d5ff', {
        fontSize: 16,
        scalePop: true,
      });
      this.emitSound('magic');
      executed = true;
    } else if (skill.id === 'dimension_obliterate') {
      executed = this.executeWarlockDimensionObliterate(hero, skill, worldPos, skillDmgMult, isLv100Ready);
    } else if (skill.id === 'acid_flask') {
      executed = this.executeAlchemistAcidFlask(hero, skill, worldPos, skillDmgMult);
    } else if (skill.id === 'vitality_elixir') {
      executed = this.executeAlchemistVitalityElixir(hero, skill);
    } else if (skill.id === 'transmutation_nova') {
      executed = this.executeAlchemistTransmutationNova(hero, skill, worldPos, skillDmgMult, isLv100Ready);
    } else if (skill.id === 'solar_dive') {
      executed = this.executeHorusSolarDive(hero, skill, worldPos, skillDmgMult);
    } else if (skill.id === 'eye_of_ra') {
      executed = this.executeHorusEyeOfRa(hero, skill, worldPos, skillDmgMult);
    } else if (skill.id === 'wings_of_horus') {
      executed = this.executeHorusWingsOfHorus(hero, skill, skillDmgMult, isLv100Ready);
    } else if (skill.id === 'rapid_ki_blast') {
      executed = this.executeGokuRapidKiBlast(hero, skill, worldPos, skillDmgMult);
    } else if (skill.id === 'kamehameha') {
      executed = this.executeGokuKamehameha(hero, skill, worldPos, skillDmgMult);
    } else if (skill.id === 'spirit_bomb') {
      executed = this.executeGokuSpiritBomb(hero, skill, skillDmgMult, isLv100Ready);
    } else if (skill.id === 'carnivorous_bloom') {
      if (!worldPos) return false;
      const targetPos = this.clampToRange(hero.position, worldPos, maxCastRange);
      const radius = skill.radius ?? 130;
      const dur = skill.duration ?? 4.2;
      const pullDuration = skill.values?.pullDuration ?? 1.25;
      const burstDmg = Math.round((skill.damage ?? 175) * skillDmgMult);
      const devourDps = (skill.values?.devourDps ?? 58) * skillDmgMult;
      const mrShred = skill.values?.mrShred ?? 0.35;
      const executeThreshold = skill.values?.executeThreshold ?? 0.18;
      const tickInterval = 0.45;

      this.state.zones.push({
        id: this.nextId('zone'),
        kind: 'carnivorous_bloom',
        position: targetPos,
        radius,
        remaining: dur,
        duration: dur,
        tickTimer: tickInterval,
        tickInterval,
        damagePerTick: Math.round(devourDps * tickInterval),
        damageType: 'magic',
        attackStyle: 'magic',
        slowRatio: 0.72,
        sourceId: 'hero',
        bloomSnapTime: pullDuration,
        bloomSnapped: false,
        burstDamage: burstDmg,
        mrShred,
        executeThreshold,
      });

      this.spawnParticles(targetPos, 20, '#34d399', 55, 165, 2.4, 5.0, 0.56, -40);
      this.spawnParticles(targetPos, 18, '#a855f7', 50, 150, 2.2, 4.6, 0.55, -35);
      this.spawnFloatingText('🌺 식인 꽃 개화! (유인 중...)', targetPos, '#e9d5ff', {
        fontSize: 17,
        scalePop: true,
      });
      this.triggerScreenShake(8, 0.28, 0.018, targetPos);
      this.emitSound('magic');
      executed = true;
    } else if (skill.id === 'hero_chain_lightning') {
      if (!worldPos) return false;
      // Pick enemy closest to clicked point (within range of Ignis)
      let primary: EnemyInstance | null = null;
      let bestClickDist = 110;
      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        if (dist(hero.position, enemy.position) > maxCastRange) continue;
        const dClick = dist(worldPos, enemy.position);
        if (dClick < bestClickDist) {
          bestClickDist = dClick;
          primary = enemy;
        }
      }
      if (!primary) {
        primary = findBestTarget(hero.position, maxCastRange, 'both', this.state.enemies);
      }
      if (!primary) {
        this.spawnFloatingText('사거리 내 대상 없음', worldPos, '#f87171');
        return false;
      }

      const maxTargets = skill.values?.maxTargets ?? 4;
      const jumpRadius = skill.values?.jumpRadius ?? 130;
      const chain = findChainTargets(primary, maxTargets, jumpRadius, 'both', this.state.enemies);
      const dmg = Math.round((skill.damage ?? 95) * skillDmgMult);
      const points: Vec2[] = [{ ...hero.position }];

      for (const enemy of chain) {
        points.push({ ...enemy.position });
        this.applyDamageToEnemy(enemy, dmg, 'magic', 'hero');
        this.spawnVisualEffect({
          kind: 'ring',
          position: { ...enemy.position },
          radius: 36,
          color: '#d946ef',
          duration: 0.45,
        });
        this.spawnParticles(enemy.position, 8, '#e879f9', 50, 150, 2.5, 4.8, 0.4, 40);
      }

      this.spawnVisualEffect({
        kind: 'lightning_chain',
        position: { ...hero.position },
        points,
        radius: 0,
        color: '#c026d3',
        duration: 0.62,
      });
      this.spawnFloatingText(`⚡ 연쇄 번개! (${chain.length}연쇄)`, primary.position, '#f0abfc', {
        fontSize: 16,
        scalePop: true,
      });
      this.emitSound('lightning');
      executed = true;
    } else if (skill.id === 'meteor_strike') {
      if (!worldPos) return false;
      const targetPos = this.clampToRange(hero.position, worldPos, skill.range);
      const radius = skill.radius ?? 115;
      const dmg = Math.round((skill.damage ?? 225) * skillDmgMult);
      const burnDur = skill.duration ?? 4.0;
      const burnDps = Math.round((skill.values?.burnDps ?? 30) * skillDmgMult);
      const stunDur = skill.values?.stunDuration ?? 1.4;
      let hits = 0;

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        if (dist(targetPos, enemy.position) <= radius + enemy.radius) {
          this.applyDamageToEnemy(enemy, dmg, 'magic', 'hero', { fromPos: targetPos, isCrit: true });
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'burn', burnDur, burnDps);
            if (stunDur > 0) {
              this.applyStatusEffect(enemy, 'stun', stunDur, 1);
            }
          }
          hits++;
        }
      }

      this.spawnVisualEffect({
        kind: 'meteor',
        position: targetPos,
        radius,
        color: '#f97316',
        duration: 0.95,
      });
      this.spawnVisualEffect({
        kind: 'quake_slam',
        position: targetPos,
        radius: radius * 1.15,
        color: '#f97316',
        duration: 0.7,
      });
      this.spawnFloatingText(`☄️ 운석 낙하! (${hits}명 화상)`, targetPos, '#fde047', {
        fontSize: 17,
        scalePop: true,
      });
      this.spawnParticles(targetPos, 32, '#f97316', 75, 240, 3.5, 7, 0.72, 110);
      this.spawnParticles(targetPos, 16, '#fde047', 65, 200, 2.8, 5.5, 0.55, 60);
      this.emitJuice({ type: 'explosion', position: targetPos, radius, isMeteor: true, isHeavy: true });
      this.triggerHitStop(0.065);
      this.triggerScreenShake(10, 0.35, 0.02, targetPos);
      this.emitSound('explosion');
      executed = true;
    } else if (skill.id === 'gale_slash') {
      const startPos = { ...hero.position };
      const nearest = this.findNearestEnemyTo(startPos, true);
      if (!nearest && !worldPos) {
        this.spawnFloatingText('주변에 적이 없습니다', startPos, '#fca5a5');
        return false;
      }
      const aimPos = nearest ? nearest.position : worldPos!;
      const dx = aimPos.x - startPos.x;
      const dy = aimPos.y - startPos.y;
      const d = Math.hypot(dx, dy);
      // If enemy is right beside Kai, dash slightly through them (at least 75px) for a clean cleave
      const dashDist = clamp(Math.max(d + 28, 75), 0, skill.range);
      const rawEnd: Vec2 =
        d > 0.01
          ? { x: startPos.x + (dx / d) * dashDist, y: startPos.y + (dy / d) * dashDist }
          : { x: startPos.x + 75, y: startPos.y };
      const projectedEnd = this.pathSystem.projectToNearestPath(rawEnd).point;
      const endPos: Vec2 = {
        x: clamp(projectedEnd.x, 28, this.state.map.width - 28),
        y: clamp(projectedEnd.y, 28, this.state.map.height - 28),
      };
      const radius = skill.radius ?? 52;
      const dmg = Math.round((skill.damage ?? 120) * skillDmgMult);

      // Disengage previous melee enemies before dash
      if (hero.engagedEnemyIds.length > 0) {
        this.releaseEnemiesBlockedBy('hero');
        hero.engagedEnemyIds = [];
      }

      let hits = 0;
      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0 || enemy.isFlying) continue;
        const proj = projectPointToSegment(enemy.position, startPos, endPos);
        if (proj.distance <= radius + enemy.radius) {
          this.applyDamageToEnemy(enemy, dmg, 'physical', 'hero', { isCrit: true });
          hits++;
        }
      }

      hero.position = endPos;
      hero.moveTarget = null;
      this.spawnVisualEffect({
        kind: 'dash_slash',
        position: startPos,
        endPosition: endPos,
        radius: 10,
        color: '#93c5fd',
        duration: 0.22,
      });
      this.spawnFloatingText(`⚔️ 질풍참! (${hits}명 베기)`, endPos, '#fca5a5');
      if (hits > 0) {
        this.triggerHitStop(0.045);
      }
      this.triggerScreenShake(6.5, 0.18, hits > 0 ? 0.016 : 0, endPos);
      this.emitSound('slash');
      executed = true;
    } else if (skill.id === 'blade_dance') {
      const isLv100 = isLv100Ready;
      const dur = isLv100 ? 10.0 : (skill.duration ?? 3.0);
      const bdRadius = isLv100 ? 300 : (skill.radius ?? 110);
      hero.bladeDanceTimer = dur;
      hero.bladeDanceLv100Active = isLv100;
      hero.bladeDanceTickTimer = 0; // slash immediately on next tick
      if (isLv100) {
        hero.invulnerableTimer = Math.max(hero.invulnerableTimer ?? 0, 10.0);
      }
      this.spawnVisualEffect({
        kind: 'blade_dance',
        position: { ...hero.position },
        radius: bdRadius,
        color: '#f87171',
        duration: 0.55,
      });
      this.spawnFloatingText(
        isLv100 ? '🌪️ Lv.50 검무! (반경 300 · 10초 무적 · 대공 · 피해 30배)' : '🌪️ 검무! (3초 무적 연참)',
        hero.position,
        '#fecaca',
        { fontSize: isLv100 ? 17 : 14, scalePop: isLv100 },
      );
      this.emitSound('skill');
      executed = true;
    } else if (skill.id === 'dark_magic_attack') {
      executed = this.executeWarlockDarkMagic(hero, skill, worldPos, skillDmgMult);
    } else if (skill.id === 'shadow_binding_circle') {
      if (!worldPos) return false;
      const targetPos = this.clampToRange(hero.position, worldPos, skill.range);
      const radius = skill.radius ?? 115;
      const dur = skill.duration ?? 3.5;
      const dps = Math.round((skill.damage ?? 40) * skillDmgMult);
      const slowRatio = skill.values?.slowRatio ?? 0.8;
      const tickInterval = 0.5;

      this.state.zones.push({
        id: this.nextId('zone'),
        kind: 'shadow_bind_zone',
        position: targetPos,
        radius,
        remaining: dur,
        duration: dur,
        tickTimer: tickInterval,
        tickInterval,
        damagePerTick: Math.round(dps * tickInterval),
        damageType: 'magic',
        attackStyle: 'magic',
        slowRatio,
        sourceId: 'hero',
      });

      this.spawnParticles(targetPos, 20, '#09090b', 45, 145, 2.5, 5.0, 0.52, -20);
      this.spawnFloatingText('✡️ 어둠의 주술진!', targetPos, '#e9d5ff', {
        fontSize: 16,
        scalePop: true,
      });
      this.emitSound('magic');
      executed = true;
    } else if (skill.id === 'dimension_obliterate') {
      executed = this.executeWarlockDimensionObliterate(hero, skill, worldPos, skillDmgMult, isLv100Ready);
    } else if (skill.id === 'acid_flask') {
      executed = this.executeAlchemistAcidFlask(hero, skill, worldPos, skillDmgMult);
    } else if (skill.id === 'vitality_elixir') {
      executed = this.executeAlchemistVitalityElixir(hero, skill);
    } else if (skill.id === 'transmutation_nova') {
      executed = this.executeAlchemistTransmutationNova(hero, skill, worldPos, skillDmgMult, isLv100Ready);
    } else if (skill.id === 'solar_dive') {
      executed = this.executeHorusSolarDive(hero, skill, worldPos, skillDmgMult);
    } else if (skill.id === 'eye_of_ra') {
      executed = this.executeHorusEyeOfRa(hero, skill, worldPos, skillDmgMult);
    } else if (skill.id === 'wings_of_horus') {
      executed = this.executeHorusWingsOfHorus(hero, skill, skillDmgMult, isLv100Ready);
    } else if (skill.id === 'rapid_ki_blast') {
      executed = this.executeGokuRapidKiBlast(hero, skill, worldPos, skillDmgMult);
    } else if (skill.id === 'kamehameha') {
      executed = this.executeGokuKamehameha(hero, skill, worldPos, skillDmgMult);
    } else if (skill.id === 'spirit_bomb') {
      executed = this.executeGokuSpiritBomb(hero, skill, skillDmgMult, isLv100Ready);
    } else if (skill.id === 'sacred_bastion') {
      const isLv100 = isLv100Ready;
      const radius = skill.radius ?? 175;
      const dmg = Math.round((skill.damage ?? 95) * skillDmgMult);
      const slowDur = skill.duration ?? 2.5;
      const slowRatio = skill.values?.slowRatio ?? 0.45;
      const healRatio = skill.values?.healRatio ?? 0.5;
      const blockDuration = skill.values?.blockDuration ?? 5.0;
      const blockCapacity = skill.values?.blockCapacity ?? 5;

      // Grant Baldur 5s of 5-enemy blocking capacity!
      hero.passiveBuffTimer = Math.max(hero.passiveBuffTimer, blockDuration);

      if (isLv100) {
        for (const soldier of this.state.soldiers) {
          if (!soldier.isAlive) continue;
          soldier.invulnerableTimer = Math.max(soldier.invulnerableTimer ?? 0, 10.0);
          soldier.divineMightTimer = Math.max(soldier.divineMightTimer ?? 0, 10.0);
        }
        this.spawnVisualEffect({
          kind: 'horn_wave',
          position: { ...hero.position },
          radius: 420,
          color: '#facc15',
          duration: 0.85,
        });
        this.spawnFloatingText(
          '🛡️ Lv.50 신성한 결계! 모든 병사 10초 무적·공격력 10배·공속 2배!',
          hero.position,
          '#fef08a',
          { fontSize: 17, scalePop: true },
        );
      }

      let hits = 0;
      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        if (dist(hero.position, enemy.position) <= radius + enemy.radius) {
          this.applyDamageToEnemy(enemy, dmg, skill.damageType ?? 'true', 'hero', {
            fromPos: hero.position,
            isCrit: true,
            labelPrefix: '신성',
          });
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'slow', slowDur, slowRatio);
          }
          hits++;
        }
      }

      // Immediately intercept up to 5 ground enemies within the bastion radius
      const blockCandidates = this.state.enemies
        .filter(
          (e) =>
            e.hp > 0 &&
            !e.isFlying &&
            dist(hero.position, e.position) <= radius + e.radius &&
            !hero.engagedEnemyIds.includes(e.id),
        )
        .sort((a, b) => dist(hero.position, a.position) - dist(hero.position, b.position));
      for (const enemy of blockCandidates) {
        if (hero.engagedEnemyIds.length >= blockCapacity) break;
        if (enemy.blockedByKind === 'soldier' && enemy.blockedById) {
          const prevSoldier = this.state.soldiers.find((s) => s.id === enemy.blockedById);
          if (prevSoldier && prevSoldier.engagedEnemyId === enemy.id) {
            prevSoldier.engagedEnemyId = null;
          }
        }
        enemy.blockedById = 'hero';
        enemy.blockedByKind = 'hero';
        hero.engagedEnemyIds.push(enemy.id);
      }

      const heroHeal = Math.round(hero.maxHp * healRatio);
      hero.hp = Math.min(hero.maxHp, hero.hp + heroHeal);
      let healedAllies = 1;
      for (const soldier of this.state.soldiers) {
        if (!soldier.isAlive) continue;
        if (dist(hero.position, soldier.position) <= radius) {
          soldier.hp = Math.min(soldier.maxHp, soldier.hp + Math.round(soldier.maxHp * healRatio));
          healedAllies++;
        }
      }

      this.spawnVisualEffect({
        kind: 'heal',
        position: { ...hero.position },
        radius,
        color: '#60a5fa',
        duration: 0.7,
      });
      this.spawnVisualEffect({
        kind: 'ring',
        position: { ...hero.position },
        radius,
        color: '#fef08a',
        duration: 0.55,
      });
      this.spawnParticles(hero.position, 22, '#93c5fd', 60, 195, 3, 5.5, 0.55, 40);
      this.spawnFloatingText(
        `🛡️ 신성한 결계! (5s 5명저지 · ${healedAllies}명 ${Math.round(healRatio * 100)}%회복 · ${hits}명 타격)`,
        { x: hero.position.x, y: hero.position.y - 24 },
        '#bfdbfe',
        { fontSize: 15, scalePop: true },
      );
      this.triggerScreenShake(7, 0.24, 0.015, hero.position);
      this.emitSound('heal');
      executed = true;
    } else if (skill.id === 'tempest_volley') {
      const range = skill.range ?? 440;
      const maxTargets = skill.values?.maxTargets ?? 10;
      const armorPen = skill.values?.armorPen ?? 0.6;
      const armorShred = skill.values?.armorShred ?? 0.3;
      const poisonDur = skill.duration ?? 5.0;
      const poisonDps = Math.round((skill.values?.poisonDps ?? 24) * skillDmgMult);
      const dmg = Math.round((skill.damage ?? 165) * skillDmgMult);
      const targets = this.state.enemies
        .filter((e) => e.hp > 0 && dist(hero.position, e.position) <= range + e.radius)
        .sort((a, b) => {
          if (a.archetype === 'boss' && b.archetype !== 'boss') return -1;
          if (b.archetype === 'boss' && a.archetype !== 'boss') return 1;
          return b.distanceTraveled - a.distanceTraveled;
        })
        .slice(0, maxTargets);

      if (targets.length === 0) {
        this.spawnFloatingText('사거리 내 적이 없습니다', hero.position, '#fca5a5');
        return false;
      }

      const arrowCount = maxTargets;
      const volleyOrigin: Vec2 = { x: hero.position.x, y: hero.position.y - 26 };
      for (let i = 0; i < arrowCount; i++) {
        const t = targets[i % targets.length];
        const spread = i - (arrowCount - 1) / 2;
        this.spawnProjectile({
          kind: 'hero_shot',
          origin: { x: volleyOrigin.x, y: volleyOrigin.y + spread * 2.2 },
          targetPos: { ...t.position },
          targetEnemyId: t.id,
          speed: 860,
          damage: dmg,
          damageType: 'physical',
          attackStyle: 'pierce',
          splashRadius: 0,
          color: '#4ade80',
          arcHeight: 16 + Math.abs(spread) * 6,
          sourceId: 'hero',
          armorPenetration: armorPen,
          isCrit: true,
          applyPoison: true,
          stackPoison: true,
          poisonDuration: poisonDur,
          poisonDps,
          applyArmorShred: armorShred,
          armorShredDuration: poisonDur,
          sizeScale: 1.45,
        });
      }

      this.spawnVisualEffect({
        kind: 'ring',
        position: { ...hero.position },
        radius: 68,
        color: '#4ade80',
        duration: 0.45,
      });
      this.spawnParticles(volleyOrigin, 14, '#bbf7d0', 60, 200, 1.6, 3.4, 0.34, -12);
      this.spawnFloatingText(
        `🌪️ 폭풍 일제사격! (${arrowCount}발 · 방깎/맹독중첩)`,
        { x: hero.position.x, y: hero.position.y - 22 },
        '#bbf7d0',
        { fontSize: 15, scalePop: true },
      );
      this.emitSound('arrow');
      executed = true;
    } else if (skill.id === 'arcane_nova') {
      if (!worldPos) return false;
      const targetPos = this.clampToRange(hero.position, worldPos, skill.range);
      const radius = skill.radius ?? 135;
      const dmg = Math.round((skill.damage ?? 150) * skillDmgMult);
      const freezeDur = skill.duration ?? 3.0;
      const mrShred = skill.values?.mrShred ?? 0.35;
      let hits = 0;

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        if (dist(targetPos, enemy.position) <= radius + enemy.radius) {
          this.applyDamageToEnemy(enemy, dmg, 'magic', 'hero');
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'freeze', freezeDur, 1);
            this.applyStatusEffect(enemy, 'mr_shred', 5.0, mrShred);
          }
          hits++;
        }
      }

      this.spawnVisualEffect({
        kind: 'void_portal',
        position: targetPos,
        radius,
        color: '#a855f7',
        duration: 1.05,
      });
      this.spawnVisualEffect({
        kind: 'frost_burst',
        position: targetPos,
        radius,
        color: '#38bdf8',
        duration: 0.85,
      });
      this.spawnParticles(targetPos, 30, '#c084fc', 65, 225, 3.2, 6.5, 0.68, 40);
      this.spawnParticles(targetPos, 14, '#7dd3fc', 55, 185, 2.5, 5, 0.55, 30);
      this.spawnFloatingText(
        `🌌 시공 균열! (${hits}명 빙결·마저↓)`,
        targetPos,
        '#f0abfc',
        { fontSize: 17, scalePop: true },
      );
      this.triggerHitStop(0.055);
      this.triggerScreenShake(10, 0.32, 0.022, targetPos);
      this.emitSound('freeze');
      executed = true;
    } else if (skill.id === 'crimson_crescent') {
      const nearest = this.findNearestEnemyTo(hero.position, false);
      if (!nearest && !worldPos) {
        this.spawnFloatingText('주변에 적이 없습니다', hero.position, '#fca5a5');
        return false;
      }
      const aimPos = nearest ? nearest.position : worldPos!;
      const dx = aimPos.x - hero.position.x;
      const dy = aimPos.y - hero.position.y;
      const len = Math.hypot(dx, dy) || 1;
      const endPos: Vec2 = {
        x: hero.position.x + (dx / len) * skill.range,
        y: hero.position.y + (dy / len) * skill.range,
      };
      const halfWidth = (skill.radius ?? 64) * 0.55;
      const dmg = Math.round((skill.damage ?? 185) * skillDmgMult);
      const stunDur = skill.duration ?? 1.5;
      let hits = 0;

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        const proj = projectPointToSegment(enemy.position, hero.position, endPos);
        if (proj.distance <= halfWidth + enemy.radius) {
          this.applyDamageToEnemy(enemy, dmg, 'true', 'hero', {
            isCrit: true,
            labelPrefix: '참격',
            fromPos: hero.position,
          });
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'stun', stunDur, 1);
          }
          hits++;
        }
      }

      this.spawnVisualEffect({
        kind: 'slash_wave',
        position: { x: hero.position.x, y: hero.position.y - 22 },
        endPosition: { x: endPos.x, y: endPos.y - 22 },
        radius: halfWidth,
        color: '#ef4444',
        duration: 0.46,
      });
      this.spawnParticles(endPos, 18, '#f87171', 60, 190, 2.5, 5.5, 0.45, 70);
      this.spawnFloatingText(
        `🌙 참격파! (${hits}명 관통)`,
        { x: (hero.position.x + endPos.x) * 0.5, y: (hero.position.y + endPos.y) * 0.5 - 16 },
        '#fecaca',
        { fontSize: 16, scalePop: true },
      );
      if (hits > 0) this.triggerHitStop(0.055);
      this.triggerScreenShake(9, 0.25, 0.02, endPos);
      this.emitSound('slash');
      executed = true;
    } else if (skill.id === 'flame_cleave') {
      const radius = skill.radius ?? 125;
      const dmg = Math.round((skill.damage ?? 110) * skillDmgMult);
      const dur = skill.duration ?? 4.0;
      const burnDps = Math.round((skill.values?.burnDps ?? 30) * skillDmgMult);
      let hits = 0;

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0 || enemy.isFlying) continue;
        if (dist(hero.position, enemy.position) <= radius + enemy.radius) {
          this.applyDamageToEnemy(enemy, dmg, 'magic', 'hero', {
            fromPos: hero.position,
            isCrit: true,
            attackStyle: 'elemental',
          });
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'burn', dur, burnDps);
          }
          hits++;
        }
      }

      this.spawnVisualEffect({
        kind: 'quake_slam',
        position: { ...hero.position },
        radius,
        color: '#f97316',
        duration: 0.55,
      });
      this.spawnParticles(hero.position, 26, '#fb923c', 75, 220, 3, 6.2, 0.52, -30);
      this.spawnParticles(hero.position, 14, '#fef08a', 55, 160, 2.2, 4.5, 0.42, -55);
      this.spawnFloatingText(
        `🔥 화염 대검격! (${hits}명 화상)`,
        { x: hero.position.x, y: hero.position.y - 20 },
        '#fdba74',
        { fontSize: 16, scalePop: true },
      );
      this.emitJuice({
        type: 'melee_attack',
        attackerId: 'hero',
        attackerPos: { ...hero.position },
        targetPos: { x: hero.position.x + 28, y: hero.position.y },
        color: '#f97316',
        isHero: true,
      });
      this.emitSound('explosion');
      executed = true;
    } else if (skill.id === 'magma_eruption') {
      if (!worldPos) return false;
      const targetPos = this.clampToRange(hero.position, worldPos, skill.range);
      const radius = skill.radius ?? 125;
      const dur = skill.duration ?? 4.0;
      const burstDmg = Math.round((skill.damage ?? 115) * skillDmgMult);
      const zoneDps = (skill.values?.zoneDps ?? 54) * skillDmgMult;
      const slowRatio = skill.values?.slowRatio ?? 0.35;
      const burnDps = Math.round((skill.values?.burnDps ?? 24) * skillDmgMult);
      const tickInterval = 0.5;
      let hits = 0;

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0 || enemy.isFlying) continue;
        if (dist(targetPos, enemy.position) <= radius + enemy.radius) {
          this.applyDamageToEnemy(enemy, burstDmg, 'magic', 'hero', {
            fromPos: targetPos,
            attackStyle: 'elemental',
          });
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'burn', dur, burnDps);
          }
          hits++;
        }
      }

      this.state.zones.push({
        id: this.nextId('zone'),
        kind: 'magma_zone',
        position: targetPos,
        radius,
        remaining: dur,
        duration: dur,
        tickTimer: tickInterval,
        tickInterval,
        damagePerTick: Math.round(zoneDps * tickInterval),
        damageType: 'magic',
        attackStyle: 'elemental',
        slowRatio,
        sourceId: 'hero',
      });

      this.spawnVisualEffect({
        kind: 'lava_eruption',
        position: targetPos,
        radius,
        color: '#ea580c',
        duration: 0.95,
      });
      this.spawnParticles(targetPos, 30, '#f97316', 70, 215, 3.2, 6.5, 0.62, -65);
      this.spawnParticles(targetPos, 16, '#fde047', 45, 160, 2.2, 4.8, 0.5, -80);
      this.spawnFloatingText(
        `🌋 용암 분출! (${hits}명 타격)`,
        targetPos,
        '#fb923c',
        { fontSize: 16, scalePop: true },
      );
      this.emitSound('explosion');
      executed = true;
    } else if (skill.id === 'supernova_burst') {
      const radius = skill.radius ?? 185;
      const dmg = Math.round((skill.damage ?? 161) * skillDmgMult);
      const stunDur = skill.duration ?? 2.0;
      const burnDps = Math.round((skill.values?.burnDps ?? 29) * skillDmgMult);
      const burnDur = skill.values?.burnDuration ?? 5.0;
      const healRatio = skill.values?.healRatio ?? 0.25;
      let hits = 0;

      // Supernova Burst damages both ground AND flying enemies!
      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        if (dist(hero.position, enemy.position) <= radius + enemy.radius) {
          this.applyDamageToEnemy(enemy, dmg, 'magic', 'hero', {
            fromPos: hero.position,
            isCrit: true,
            attackStyle: 'elemental',
          });
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'stun', stunDur, 1);
            this.applyStatusEffect(enemy, 'burn', burnDur, burnDps);
          }
          hits++;
        }
      }

      const healAmt = Math.round(hero.maxHp * healRatio);
      hero.hp = Math.min(hero.maxHp, hero.hp + healAmt);

      this.spawnVisualEffect({
        kind: 'supernova_meteor',
        position: { ...hero.position },
        radius,
        color: '#ef4444',
        duration: 1.05,
      });
      this.spawnFloatingText(
        `☀️ 초신성 대폭발! (${hits}명 · +${healAmt} HP)`,
        { x: hero.position.x, y: hero.position.y - 26 },
        '#fde047',
        { fontSize: 17, scalePop: true },
      );
      this.triggerScreenShake(9, 0.35, 0.02, hero.position);
      if (hits > 0) this.triggerHitStop(0.065);
      this.emitSound('explosion');
      executed = true;
    } else if (skill.id === 'mjolnir_throw') {
      const nearest = this.findNearestEnemyTo(hero.position, false);
      if (!nearest && !worldPos) {
        this.spawnFloatingText('주변에 적이 없습니다', hero.position, '#7dd3fc');
        return false;
      }
      const aimPos = nearest ? nearest.position : worldPos!;
      const dx = aimPos.x - hero.position.x;
      const dy = aimPos.y - hero.position.y;
      const len = Math.hypot(dx, dy) || 1;
      const endPos: Vec2 = {
        x: hero.position.x + (dx / len) * skill.range,
        y: hero.position.y + (dy / len) * skill.range,
      };
      const halfWidth = (skill.radius ?? 68) * 0.55;
      const dmg = Math.round((skill.damage ?? 130) * skillDmgMult);
      const stunDur = skill.duration ?? 1.4;
      let hits = 0;

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        const proj = projectPointToSegment(enemy.position, hero.position, endPos);
        if (proj.distance <= halfWidth + enemy.radius) {
          this.applyDamageToEnemy(enemy, dmg, 'magic', 'hero', {
            isCrit: true,
            labelPrefix: '묠니르',
            fromPos: hero.position,
            attackStyle: 'elemental',
          });
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'stun', stunDur, 1);
          }
          hits++;
        }
      }

      this.spawnVisualEffect({
        kind: 'mjolnir_boomerang',
        position: { x: hero.position.x, y: hero.position.y - 26 },
        endPosition: { x: endPos.x, y: endPos.y - 26 },
        radius: 26,
        color: '#38bdf8',
        duration: 0.72,
      });
      this.spawnParticles(endPos, 20, '#38bdf8', 65, 195, 2.6, 5.4, 0.45, 20);
      this.spawnParticles(endPos, 10, '#e0f2fe', 45, 150, 2.0, 4.0, 0.36, -20);
      this.spawnFloatingText(
        `⚡ 묠니르 투척! (${hits}명 감전)`,
        { x: (hero.position.x + endPos.x) * 0.5, y: (hero.position.y + endPos.y) * 0.5 - 18 },
        '#bae6fd',
        { fontSize: 16, scalePop: true },
      );
      if (hits > 0) this.triggerHitStop(0.05);
      this.triggerScreenShake(8, 0.24, 0.02, endPos);
      this.emitSound('lightning');
      executed = true;
    } else if (skill.id === 'thunderclap_slam') {
      const radius = skill.radius ?? 218;
      const dmg = Math.round((skill.damage ?? 115) * skillDmgMult);
      const stunDur = skill.duration ?? 2.2;
      const armorShred = skill.values?.armorShred ?? 0.3;
      let hits = 0;

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0 || enemy.isFlying) continue;
        if (dist(hero.position, enemy.position) <= radius + enemy.radius) {
          this.applyDamageToEnemy(enemy, dmg, 'magic', 'hero', {
            fromPos: hero.position,
            isCrit: true,
            attackStyle: 'elemental',
          });
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'stun', stunDur, 1);
            this.applyStatusEffect(enemy, 'curse', 5.0, armorShred);
          }
          hits++;
        }
      }

      this.spawnVisualEffect({
        kind: 'thunder_slam',
        position: { ...hero.position },
        radius,
        color: '#38bdf8',
        duration: 1.02,
      });
      this.spawnFloatingText(
        `🌩️ 천둥 강타! (${hits}명 기절·방어↓)`,
        { x: hero.position.x, y: hero.position.y - 22 },
        '#7dd3fc',
        { fontSize: 16, scalePop: true },
      );
      if (hits > 0) this.triggerHitStop(0.055);
      this.triggerScreenShake(11, 0.3, 0.022, hero.position);
      this.emitSound('lightning');
      executed = true;
    } else if (skill.id === 'bifrost_tempest') {
      if (isLv100Ready) {
        let hits = 0;
        for (const enemy of [...this.state.enemies]) {
          if (enemy.hp <= 0) continue;
          const dmg = Math.max(1, Math.round(enemy.hp * 0.3));
          this.applyDamageToEnemy(enemy, dmg, 'true', 'hero', {
            fromPos: hero.position,
            isCrit: true,
            labelPrefix: '라그나로크',
          });
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'stun', 3.0, 1);
          }
          this.spawnVisualEffect({
            kind: 'sky_lightning',
            position: { ...enemy.position },
            radius: 75,
            color: '#38bdf8',
            duration: 0.9,
          });
          this.spawnParticles(enemy.position, 14, '#38bdf8', 55, 175, 2.4, 5.2, 0.5, -45);
          hits++;
        }

        const fxPos = worldPos ?? hero.position;
        this.spawnFloatingText(
          `⚡ 라그나로크 낙뢰! (전체 ${hits}명 체력 30% + 3초 기절)`,
          fxPos,
          '#e0f2fe',
          { fontSize: 18, scalePop: true },
        );
        if (hits > 0) this.triggerHitStop(0.08);
        this.triggerScreenShake(15, 0.42, 0.025, fxPos);
        this.emitSound('lightning');
        executed = true;
      } else {
        if (!worldPos) return false;
        const targetPos = this.clampToRange(hero.position, worldPos, skill.range);
        const radius = skill.radius ?? 155;
        const dmg = Math.round((skill.damage ?? 215) * skillDmgMult);
        const stunDur = skill.duration ?? 2.5;
        let hits = 0;

        for (const enemy of this.state.enemies) {
          if (enemy.hp <= 0) continue;
          if (dist(targetPos, enemy.position) <= radius + enemy.radius) {
            this.applyDamageToEnemy(enemy, dmg, 'magic', 'hero', {
              fromPos: targetPos,
              isCrit: true,
              labelPrefix: '낙뢰',
              attackStyle: 'elemental',
            });
            if (enemy.hp > 0) {
              this.applyStatusEffect(enemy, 'stun', stunDur, 1);
            }
            hits++;
          }
        }

        this.spawnVisualEffect({
          kind: 'sky_lightning',
          position: targetPos,
          radius,
          color: '#38bdf8',
          duration: 1.15,
        });
        // Persistent dark ground scorch craters at all 3 lightning impact points
        this.emitJuice({ type: 'ground_scorch', position: { ...targetPos }, radius: radius * 0.95 });
        this.emitJuice({
          type: 'ground_scorch',
          position: { x: targetPos.x - radius * 0.36, y: targetPos.y + 10 },
          radius: radius * 0.55,
        });
        this.emitJuice({
          type: 'ground_scorch',
          position: { x: targetPos.x + radius * 0.36, y: targetPos.y - 6 },
          radius: radius * 0.55,
        });
        this.spawnVisualEffect({
          kind: 'summon_burst',
          position: targetPos,
          radius: radius * 0.9,
          color: '#7dd3fc',
          duration: 0.65,
        });
        this.spawnParticles(targetPos, 38, '#38bdf8', 85, 275, 3.2, 6.8, 0.68, -40);
        this.spawnParticles(targetPos, 22, '#e0f2fe', 65, 220, 2.5, 5.2, 0.56, -70);
        this.spawnFloatingText(
          `⚡ 라그나로크 낙뢰! (${hits}명 타격)`,
          targetPos,
          '#e0f2fe',
          { fontSize: 17, scalePop: true },
        );
        this.emitJuice({
          type: 'explosion',
          position: targetPos,
          radius,
          isMeteor: true,
          isHeavy: true,
        });
        if (hits > 0) this.triggerHitStop(0.068);
        this.triggerScreenShake(13, 0.36, 0.024, targetPos);
        this.emitSound('lightning');
        executed = true;
      }
    } else if (skill.id === 'reaper_charge') {
      const nearest = this.findNearestEnemyTo(hero.position, true);
      if (!nearest && !worldPos) {
        this.spawnFloatingText('주변에 적이 없습니다', hero.position, '#c084fc');
        return false;
      }
      const startPos = { ...hero.position };
      const aimPos = nearest ? nearest.position : worldPos!;
      const dx = aimPos.x - startPos.x;
      const dy = aimPos.y - startPos.y;
      const len = Math.hypot(dx, dy) || 1;
      const chargeDist = Math.min(skill.range, len + 34);
      const rawEnd: Vec2 = {
        x: startPos.x + (dx / len) * chargeDist,
        y: startPos.y + (dy / len) * chargeDist,
      };
      const endPos: Vec2 = { ...this.pathSystem.projectToNearestPath(rawEnd).point };
      const halfWidth = (skill.radius ?? 64) * 0.55;
      const dmg = Math.round((skill.damage ?? 145) * skillDmgMult);
      const stunDur = skill.duration ?? 1.5;
      const burnDps = Math.round((skill.values?.burnDps ?? 24) * skillDmgMult);
      const burnDur = skill.values?.burnDuration ?? 3.5;
      let hits = 0;

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0 || enemy.isFlying) continue;
        const proj = projectPointToSegment(enemy.position, startPos, endPos);
        if (proj.distance <= halfWidth + enemy.radius) {
          this.applyDamageToEnemy(enemy, dmg, 'magic', 'hero', {
            isCrit: true,
            labelPrefix: '지옥돌진',
            fromPos: startPos,
          });
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'stun', stunDur, 1);
            this.applyStatusEffect(enemy, 'burn', burnDur, burnDps);
          }
          hits++;
        }
      }

      // Nightmare steed physically charges to the end position!
      hero.position = { ...endPos };
      hero.moveTarget = null;

      // Clean hoof-ember & shadow dust burst (zero straight-line beam!)
      this.spawnParticles(startPos, 10, '#a855f7', 40, 120, 2.2, 4.4, 0.34, -20);
      this.spawnParticles(endPos, 20, '#4ade80', 55, 175, 2.6, 5.2, 0.44, -28);
      this.spawnParticles(endPos, 14, '#a855f7', 45, 150, 2.8, 5.6, 0.48, -18);
      this.spawnFloatingText(
        `🐎 지옥마 돌진! (${hits}명 타격)`,
        { x: endPos.x, y: endPos.y - 22 },
        '#86efac',
        { fontSize: 16, scalePop: true },
      );
      if (hits > 0) this.triggerHitStop(0.055);
      this.triggerScreenShake(9, 0.26, 0.02, endPos);
      this.emitSound('slash');
      executed = true;
    } else if (skill.id === 'soul_scythe') {
      const radius = skill.radius ?? 145;
      const dmg = Math.round((skill.damage ?? 135) * skillDmgMult);
      const dur = skill.duration ?? 4.0;
      const mrShred = skill.values?.mrShred ?? 0.35;
      const healPerHit = skill.values?.healPerHit ?? 45;
      let hits = 0;

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0 || enemy.isFlying) continue;
        if (dist(hero.position, enemy.position) <= radius + enemy.radius) {
          this.applyDamageToEnemy(enemy, dmg, 'magic', 'hero', {
            fromPos: hero.position,
            isCrit: true,
            labelPrefix: '사신',
          });
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'mr_shred', dur, mrShred);
          }
          hits++;
        }
      }

      const totalHeal = Math.min(hero.maxHp - hero.hp, hits * healPerHit);
      if (totalHeal > 0) {
        hero.hp = Math.min(hero.maxHp, hero.hp + totalHeal);
      }

      this.spawnVisualEffect({
        kind: 'scythe_whirl',
        position: { x: hero.position.x, y: hero.position.y - 26 },
        radius: 75, // 1.5x larger scythe whirl (diameter 150px)!
        color: '#a855f7',
        duration: 0.68,
      });
      this.spawnParticles(hero.position, 20, '#4ade80', 55, 170, 2.4, 4.8, 0.44, -30);
      this.spawnParticles(hero.position, 14, '#a855f7', 45, 145, 2.6, 5.0, 0.42, -20);
      this.spawnFloatingText(
        `💀 사신의 낫! (${hits}명 · +${Math.round(totalHeal)} HP)`,
        { x: hero.position.x, y: hero.position.y - 24 },
        '#d8b4fe',
        { fontSize: 16, scalePop: true },
      );
      if (hits > 0) this.triggerHitStop(0.055);
      this.triggerScreenShake(10, 0.28, 0.02, hero.position);
      this.emitSound('slash');
      executed = true;
    } else if (skill.id === 'hellgate_stampede') {
      if (isLv100Ready) {
        const gateRadius = 300;
        const gatePos = { ...hero.position };
        this.state.zones.push({
          id: this.nextId('zone'),
          kind: 'hellgate_zone',
          position: gatePos,
          radius: gateRadius,
          remaining: 3.0,
          duration: 3.0,
          tickTimer: 0,
          tickInterval: 0.5,
          damagePerTick: 0,
          damageType: 'true',
          slowRatio: 0,
          sourceId: 'hero',
        });
        this.spawnVisualEffect({
          kind: 'hellgate_portal',
          position: gatePos,
          radius: gateRadius,
          color: '#a855f7',
          duration: 3.0,
        });
        this.spawnParticles(gatePos, 38, '#c084fc', 65, 220, 2.8, 5.8, 0.8, -35);
        this.spawnFloatingText(
          `🌀 Lv.50 지옥문 강림! (3초간 반경 300 소멸·보스 제외)`,
          hero.position,
          '#d8b4fe',
          { fontSize: 17, scalePop: true },
        );
        this.triggerScreenShake(10, 0.3, 0.018, hero.position);
        this.emitSound('magic');
        executed = true;
      } else {
        if (!worldPos) return false;
        const targetPos = this.clampToRange(hero.position, worldPos, skill.range);
        const radius = skill.radius ?? 105;
        let devoured = 0;
        const suckedPoints: Vec2[] = [];

        // Hellgate opens -> sucks up to 2 non-boss enemies inside the portal, then eliminates them!
        // No magic explosion, no stun, no magma zone — pure Hellgate devouring!
        const devourCandidates = this.state.enemies
          .filter(
            (e) =>
              e.hp > 0 &&
              e.archetype !== 'boss' &&
              e.hellgateTimer === undefined &&
              dist(targetPos, e.position) <= radius + e.radius,
          )
          .sort((a, b) => dist(targetPos, a.position) - dist(targetPos, b.position))
          .slice(0, 2);

        for (let idx = 0; idx < devourCandidates.length; idx++) {
          const victim = devourCandidates[idx];
          suckedPoints.push({ ...victim.position });
          if (victim.blockedById !== null) {
            if (victim.blockedByKind === 'hero' && this.state.hero) {
              this.state.hero.engagedEnemyIds = this.state.hero.engagedEnemyIds.filter(
                (id) => id !== victim.id,
              );
            } else if (victim.blockedByKind === 'soldier') {
              const blocker = this.state.soldiers.find((s) => s.id === victim.blockedById);
              if (blocker) {
                if (blocker.engagedEnemyId === victim.id) blocker.engagedEnemyId = null;
              }
            }
            victim.blockedById = null;
            victim.blockedByKind = null;
          }
          const suckDur = 0.78 + idx * 0.1;
          victim.hellgateTarget = { ...targetPos };
          victim.hellgateStartPos = { ...victim.position };
          victim.hellgateDuration = suckDur;
          victim.hellgateTimer = suckDur;
          devoured++;
        }

        this.spawnVisualEffect({
          kind: 'hellgate_portal',
          position: targetPos,
          points: suckedPoints,
          radius,
          color: '#a855f7',
          duration: 1.5,
        });
        this.spawnParticles(targetPos, 16, '#4ade80', 40, 140, 2.2, 4.4, 0.55, -45);
        this.spawnParticles(targetPos, 14, '#c084fc', 35, 130, 2.4, 4.8, 0.6, -30);
        this.spawnFloatingText(
          `🌀 지옥문 강림! (${devoured}기 흡수)`,
          targetPos,
          '#d8b4fe',
          { fontSize: 17, scalePop: true },
        );
        this.triggerScreenShake(5, 0.22, 0.012, targetPos);
        this.emitSound('magic');
        executed = true;
      }
    } else if (skill.id === 'last_bastion') {
      const isLv100 = isLv100Ready;
      // Last Bastion (최후의 벽): Terrak transforms into a giant Crystal Wall for 5s (99% physical armor, 90% magic resist, blocks up to 10 enemies)!
      const dur = isLv100 ? 10.0 : (skill.duration ?? 10.0);
      const pullRadius = skill.radius ?? 200;

      hero.terrakWallTimer = Math.max(hero.terrakWallTimer, dur);
      hero.terrakWallLv100Active = isLv100;
      hero.moveTarget = null;

      if (isLv100) {
        const exits =
          this.state.map.exitPoints && this.state.map.exitPoints.length > 0
            ? this.state.map.exitPoints
            : [this.state.map.exitPoint];
        for (const exitPt of exits) {
          // Find the road segment approaching this exit so the wall is placed squarely on the road in front of the exit
          let wallPos: Vec2 = { x: exitPt.x - 55, y: exitPt.y };
          let bestExitDist = Infinity;
          for (const path of this.state.map.paths) {
            const wps = path.waypoints;
            if (wps.length < 2) continue;
            const endPt = wps[wps.length - 1];
            const d = dist(endPt, exitPt);
            if (d < bestExitDist) {
              bestExitDist = d;
              const prevPt = wps[wps.length - 2];
              const segLen = dist(endPt, prevPt);
              wallPos = moveTowards(endPt, prevPt, Math.min(65, segLen * 0.5));
            }
          }

          this.state.zones.push({
            id: this.nextId('zone'),
            kind: 'terrak_wall_zone',
            position: wallPos,
            radius: 95,
            remaining: 10.0,
            duration: 10.0,
            tickTimer: 0,
            tickInterval: 0.5,
            damagePerTick: 0,
            damageType: 'magic',
            slowRatio: 0,
            sourceId: 'hero',
          });
          this.spawnVisualEffect({
            kind: 'summon_burst',
            position: { ...wallPos },
            radius: 95,
            color: '#c084fc',
            duration: 0.7,
          });
        }

        hero.terrakBoulderBarrageTimer = 10.0;
        hero.terrakBoulderBarrageAcc = 0;
        hero.terrakBoulderSkillDmgMult = skillDmgMult;
        this.spawnFloatingText(
          '🧱 Lv.50 최후의 벽! 10초간 출구 지상·공중 봉쇄 + 마력바위 초당 2발 난사!',
          hero.position,
          '#e9d5ff',
          { fontSize: 17, scalePop: true },
        );
      }

      // Immediately intercept ALL enemies in radius 200 (including air units at Lv.50!) with no count limit
      let blockedCount = hero.engagedEnemyIds.length;
      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0 || (!isLv100 && enemy.isFlying)) continue;
        if (enemy.blockedById !== null) continue;
        if (dist(hero.position, enemy.position) <= pullRadius + enemy.radius) {
          enemy.blockedById = 'hero';
          enemy.blockedByKind = 'hero';
          hero.engagedEnemyIds.push(enemy.id);
          blockedCount++;
        }
      }

      this.spawnVisualEffect({
        kind: 'quake_slam',
        position: { ...hero.position },
        radius: pullRadius,
        color: '#c084fc',
        duration: 0.65,
      });
      this.spawnVisualEffect({
        kind: 'summon_burst',
        position: { ...hero.position },
        radius: 75,
        color: '#a855f7',
        duration: 0.6,
      });
      this.spawnParticles(hero.position, 28, '#c084fc', 55, 185, 2.8, 5.8, 0.56, -45);
      this.spawnParticles(hero.position, 16, '#e9d5ff', 45, 145, 2.2, 4.6, 0.48, -35);
      this.spawnFloatingText(
        `🧱 최후의 벽! (${dur}s 물방95%·마저95%·회복3배 · ${blockedCount}명 전원 저지)`,
        hero.position,
        '#f5d0fe',
        { fontSize: 16, scalePop: true },
      );
      this.triggerScreenShake(9, 0.28, 0.018, hero.position);
      this.emitSound('build');
      executed = true;
    } else if (skill.id === 'shatter_burst') {
      // Earthquake (대지진): ground slam radius 168 (175 dmg + 3s stun) + crystal shrapnel radius 168 all enemies (30/s for 4s)!
      const innerR = skill.values?.innerRadius ?? 168;
      const outerR = skill.values?.outerRadius ?? 168;
      const slamDmg = Math.round((skill.damage ?? 175) * skillDmgMult);
      const stunDur = skill.duration ?? 3.0;
      const shrapnelDps = Math.round((skill.values?.shrapnelDps ?? 30) * skillDmgMult);
      const shrapnelDur = skill.values?.shrapnelDuration ?? 4.0;
      let slamHits = 0;
      let shrapnelHits = 0;

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        const d = dist(hero.position, enemy.position);
        if (!enemy.isFlying && d <= innerR + enemy.radius) {
          this.applyDamageToEnemy(enemy, slamDmg, 'physical', 'hero', {
            fromPos: hero.position,
            isCrit: true,
            labelPrefix: '💥대지진',
            attackStyle: 'melee',
          });
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'stun', stunDur, 1);
            this.applyStatusEffect(enemy, 'poison', shrapnelDur, shrapnelDps);
          }
          slamHits++;
          shrapnelHits++;
        } else if (d <= outerR + enemy.radius) {
          // Flying amethyst shrapnel slices outer ring enemies with 30/s DoT for 4s!
          this.applyStatusEffect(enemy, 'poison', shrapnelDur, shrapnelDps);
          this.spawnVisualEffect({
            kind: 'line_beam',
            position: { x: hero.position.x, y: hero.position.y - 12 },
            endPosition: { ...enemy.position },
            radius: 5,
            color: '#e879f9',
            duration: 0.28,
          });
          this.spawnParticles(enemy.position, 6, '#e879f9', 40, 120, 2.0, 4.0, 0.35, -20);
          shrapnelHits++;
        }
      }

      this.spawnVisualEffect({
        kind: 'quake_slam',
        position: { ...hero.position },
        radius: innerR,
        color: '#e879f9',
        duration: 0.62,
      });
      this.spawnVisualEffect({
        kind: 'stun_burst',
        position: { ...hero.position },
        radius: outerR,
        color: '#c084fc',
        duration: 0.56,
      });
      this.spawnParticles(hero.position, 36, '#c084fc', 85, 260, 3.0, 6.4, 0.62, -45);
      this.spawnParticles(hero.position, 24, '#f0abfc', 75, 230, 2.5, 5.5, 0.56, -35);
      this.spawnFloatingText(
        `💥 대지진! (강타 ${slamHits} · 파편 ${shrapnelHits})`,
        hero.position,
        '#f5d0fe',
        { fontSize: 17, scalePop: true },
      );
      if (slamHits > 0) this.triggerHitStop(0.068);
      this.triggerScreenShake(12, 0.34, 0.022, hero.position);
      this.emitSound('explosion');
      executed = true;
    } else if (skill.id === 'arcane_boulder') {
      // Arcane Boulder: range 200! Hurls an arcing giant amethyst boulder that impacts radius 150 (175 dmg + 1s stun + 7s crystal zone: 25/s, 70% slow)!
      if (!worldPos) return false;
      const targetPos = this.clampToRange(hero.position, worldPos, maxCastRange);
      const radius = skill.radius ?? 150;
      const dmg = Math.round((skill.damage ?? 175) * skillDmgMult);
      const dur = skill.duration ?? 7.0;
      const stunDur = skill.values?.stunDuration ?? 1.0;
      const zoneDps = (skill.values?.zoneDps ?? 25) * skillDmgMult;
      const slowRatio = skill.values?.slowRatio ?? 0.7;

      this.spawnProjectile({
        kind: 'boulder',
        origin: { x: hero.position.x, y: hero.position.y - 44 },
        targetPos,
        targetEnemyId: null,
        speed: 360,
        damage: dmg,
        damageType: 'magic',
        attackStyle: 'magic',
        splashRadius: radius,
        color: '#c084fc',
        arcHeight: 74,
        sourceId: 'hero',
        boulderStunDuration: stunDur,
        boulderZoneDuration: dur,
        boulderZoneDps: zoneDps,
        boulderSlowRatio: slowRatio,
      });

      this.spawnParticles(
        { x: hero.position.x, y: hero.position.y - 42 },
        14,
        '#c084fc',
        45,
        145,
        2.5,
        5.0,
        0.42,
        -35,
      );
      this.spawnFloatingText('🪨 마력 바위 투척!', { x: hero.position.x, y: hero.position.y - 30 }, '#e9d5ff', {
        fontSize: 15,
        scalePop: true,
      });
      this.emitSound('skill');
      executed = true;
    } else if (skill.id === 'dark_magic_attack') {
      executed = this.executeWarlockDarkMagic(hero, skill, worldPos, skillDmgMult);
    } else if (skill.id === 'shadow_binding_circle') {
      if (!worldPos) return false;
      const targetPos = this.clampToRange(hero.position, worldPos, skill.range);
      const radius = skill.radius ?? 115;
      const dur = skill.duration ?? 3.5;
      const dps = Math.round((skill.damage ?? 40) * skillDmgMult);
      const slowRatio = skill.values?.slowRatio ?? 0.8;
      const tickInterval = 0.5;

      this.state.zones.push({
        id: this.nextId('zone'),
        kind: 'shadow_bind_zone',
        position: targetPos,
        radius,
        remaining: dur,
        duration: dur,
        tickTimer: tickInterval,
        tickInterval,
        damagePerTick: Math.round(dps * tickInterval),
        damageType: 'magic',
        attackStyle: 'magic',
        slowRatio,
        sourceId: 'hero',
      });

      this.spawnParticles(targetPos, 20, '#09090b', 45, 145, 2.5, 5.0, 0.52, -20);
      this.spawnFloatingText('✡️ 어둠의 주술진!', targetPos, '#e9d5ff', {
        fontSize: 16,
        scalePop: true,
      });
      this.emitSound('magic');
      executed = true;
    } else if (skill.id === 'dimension_obliterate') {
      executed = this.executeWarlockDimensionObliterate(hero, skill, worldPos, skillDmgMult, isLv100Ready);
    } else if (skill.id === 'acid_flask') {
      executed = this.executeAlchemistAcidFlask(hero, skill, worldPos, skillDmgMult);
    } else if (skill.id === 'vitality_elixir') {
      executed = this.executeAlchemistVitalityElixir(hero, skill);
    } else if (skill.id === 'transmutation_nova') {
      executed = this.executeAlchemistTransmutationNova(hero, skill, worldPos, skillDmgMult, isLv100Ready);
    } else if (skill.id === 'solar_dive') {
      executed = this.executeHorusSolarDive(hero, skill, worldPos, skillDmgMult);
    } else if (skill.id === 'eye_of_ra') {
      executed = this.executeHorusEyeOfRa(hero, skill, worldPos, skillDmgMult);
    } else if (skill.id === 'wings_of_horus') {
      executed = this.executeHorusWingsOfHorus(hero, skill, skillDmgMult, isLv100Ready);
    } else if (skill.id === 'rapid_ki_blast') {
      executed = this.executeGokuRapidKiBlast(hero, skill, worldPos, skillDmgMult);
    } else if (skill.id === 'kamehameha') {
      executed = this.executeGokuKamehameha(hero, skill, worldPos, skillDmgMult);
    } else if (skill.id === 'spirit_bomb') {
      executed = this.executeGokuSpiritBomb(hero, skill, skillDmgMult, isLv100Ready);
    }

    if (!executed) return false;

    this.emitJuice({
      type: 'hero_skill_cast',
      heroPos: { ...hero.position },
      targetPos: worldPos ? { ...worldPos } : undefined,
      slot: skillSlot,
      color: cfg.accentColor,
    });

    // Ignis 1st Passive: Arcane Surge (+50% magic/skill atk for 6s)
    if (hero.configId === 'ignis') {
      hero.passiveBuffTimer = cfg.passive.values.duration ?? 6.0;
      const surgePct = Math.round((cfg.passive.values.damageBonus ?? 0.5) * 100);
      this.spawnVisualEffect({
        kind: 'summon_burst',
        position: { ...hero.position },
        radius: 62,
        color: '#c026d3',
        duration: 0.6,
      });
      this.spawnParticles(hero.position, 14, '#e879f9', 45, 145, 2.8, 5.2, 0.48, -35);
      this.spawnFloatingText(`✨ 마력 증폭 (+${surgePct}%)`, { x: hero.position.x, y: hero.position.y - 28 }, '#f0abfc');
    }

    // 🌺 Vital Bloom Heart (Equipment): heal 15% max HP + 10% max MP + 35% MR shred (4s, radius 180 at hero & target) on active skill cast!
    if (this.hasEquipped('vital_bloom_heart')) {
      const vbMult = this.getEquipmentLevelMultiplier('vital_bloom_heart');
      const healAmt = Math.round(hero.maxHp * Math.min(0.35, 0.15 * vbMult));
      const mpAmt = Math.round(computed.maxMp * Math.min(0.25, 0.1 * vbMult));
      if (healAmt > 0) {
        hero.hp = Math.min(hero.maxHp, hero.hp + healAmt);
      }
      if (mpAmt > 0) {
        hero.mp = Math.min(computed.maxMp, hero.mp + mpAmt);
      }
      const shredAmt = Math.min(0.6, 0.35 * vbMult);
      const shredRadius = 180;
      const castCenter = worldPos ? this.clampToRange(hero.position, worldPos, maxCastRange) : null;
      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        const nearHero = dist(hero.position, enemy.position) <= shredRadius + enemy.radius;
        const nearCast =
          castCenter !== null && dist(castCenter, enemy.position) <= shredRadius + enemy.radius;
        if (nearHero || nearCast) {
          this.applyStatusEffect(enemy, 'mr_shred', 4.0, shredAmt);
        }
      }
      this.spawnVisualEffect({
        kind: 'ring',
        position: { ...(castCenter ?? hero.position) },
        radius: shredRadius,
        color: '#e879f9',
        duration: 0.45,
      });
      this.spawnFloatingText(
        `🌺 마력 순환 (+${healAmt} HP · +${mpAmt} MP · 마저↓)`,
        { x: hero.position.x, y: hero.position.y - 44 },
        '#f5d0fe',
      );
    }

    hero.mp = Math.max(0, hero.mp - manaCost);
    hero.skillCooldowns[idx] = skill.cooldown * computed.skillCooldownMult;
    if (isLv100Ready && GameEngine.LV100_SKILL_IDS.has(skill.id)) {
      if (!hero.lv100SkillCooldowns) hero.lv100SkillCooldowns = [0, 0, 0];
      hero.lv100SkillCooldowns[idx] = GameEngine.LV100_SKILL_MIN_COOLDOWN;
    }
    this.grantHeroXp(HERO_LEVELING_CONFIG.xpPerSkillCast);
    if (!isAutoCast) {
      this.state.interactionMode = { type: 'default' };
    }
    this.emit();
    return true;
  }

  private findNearestEnemyTo(origin: Vec2, groundOnly: boolean): EnemyInstance | null {
    let best: EnemyInstance | null = null;
    let bestDist = Infinity;
    for (const enemy of this.state.enemies) {
      if (enemy.hp <= 0) continue;
      if (groundOnly && enemy.isFlying) continue;
      const d = dist(origin, enemy.position);
      if (d < bestDist) {
        bestDist = d;
        best = enemy;
      }
    }
    return best;
  }

  private clampToRange(origin: Vec2, target: Vec2, maxRange: number): Vec2 {
    const d = dist(origin, target);
    if (d <= maxRange || d === 0) return { ...target };
    const ratio = maxRange / d;
    return {
      x: origin.x + (target.x - origin.x) * ratio,
      y: origin.y + (target.y - origin.y) * ratio,
    };
  }

  private applyStatusEffect(
    enemy: EnemyInstance,
    type: EnemyInstance['statusEffects'][number]['type'],
    duration: number,
    potency: number,
  ): void {
    const existing = enemy.statusEffects.find((s) => s.type === type);
    if (existing) {
      existing.remaining = Math.max(existing.remaining, duration);
      existing.duration = Math.max(existing.duration, duration);
      existing.potency = Math.max(existing.potency, potency);
    } else {
      enemy.statusEffects.push({
        type,
        remaining: duration,
        duration,
        potency,
      });
    }
  }

  commandHeroMove(worldPos: Vec2): boolean {
    const hero = this.state.hero;
    if (!hero || !hero.isAlive) return false;

    // Heroes can only be positioned on roads — ignore clicks outside the road!
    const maxRoadDistance = this.state.map.roadWidth * 0.5 + 8;
    const projected = this.pathSystem.projectToNearestPath(worldPos);
    if (projected.distanceFromQuery > maxRoadDistance) {
      return false;
    }

    const maxOffset = Math.max(8, this.state.map.roadWidth * 0.3);
    let targetPos: Vec2 = { ...worldPos };
    if (projected.distanceFromQuery > maxOffset && projected.distanceFromQuery > 0) {
      const ratio = maxOffset / projected.distanceFromQuery;
      targetPos = {
        x: projected.point.x + (worldPos.x - projected.point.x) * ratio,
        y: projected.point.y + (worldPos.y - projected.point.y) * ratio,
      };
    }

    const clampedPos: Vec2 = {
      x: clamp(targetPos.x, 28, this.state.map.width - 28),
      y: clamp(targetPos.y, 28, this.state.map.height - 28),
    };

    if (hero.configId === 'terrak' && hero.terrakWallTimer > 0) {
      this.spawnFloatingText('🧱 최후의 벽 변신 중 이동 불가', hero.position, '#e9d5ff');
      return false;
    }

    if (hero.engagedEnemyIds.length > 0) {
      this.releaseEnemiesBlockedBy('hero');
      hero.engagedEnemyIds = [];
    }

    hero.moveTarget = clampedPos;
    this.spawnVisualEffect({
      kind: 'move_ping',
      position: clampedPos,
      radius: 26,
      color: HERO_MAP[hero.configId].accentColor,
      duration: 0.4,
    });
    this.emit();
    return true;
  }

  // ==================== INPUT RESOLUTION ====================

  setHoverPosition(worldPos: Vec2 | null): void {
    if (
      !worldPos ||
      (this.state.phase !== 'playing' && this.state.phase !== 'paused') ||
      this.state.activeOverlay !== 'none'
    ) {
      this.state.hoveredWorldPos = null;
      this.state.hoveredNodeId = null;
      return;
    }
    this.state.hoveredWorldPos = worldPos;
    if (this.state.interactionMode.type !== 'default') {
      this.state.hoveredNodeId = null;
      return;
    }
    let hitId: string | null = null;
    const nodes = this.state.map.buildNodes;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const dx = n.position.x - worldPos.x;
      const dy = n.position.y - worldPos.y;
      if (dx * dx + dy * dy <= 784) {
        hitId = n.id;
        break;
      }
    }
    this.state.hoveredNodeId = hitId;
  }

  handleMapClick(worldPos: Vec2, button: 'left' | 'right'): void {
    if (this.state.phase !== 'playing' && this.state.phase !== 'paused') return;
    if (this.state.activeOverlay !== 'none') return;

    // Right-click cancels targeting/rally/skill or commands Hero move
    if (button === 'right') {
      if (
        this.state.interactionMode.type === 'set_rally' ||
        this.state.interactionMode.type === 'use_consumable' ||
        this.state.interactionMode.type === 'cast_skill'
      ) {
        this.state.interactionMode = { type: 'default' };
        this.emit();
        return;
      }
      this.commandHeroMove(worldPos);
      return;
    }

    // Left-click while targeting a Hero active skill
    if (this.state.interactionMode.type === 'cast_skill') {
      this.executeHeroSkill(this.state.interactionMode.skillSlot, worldPos);
      return;
    }

    // Left-click while targeting a battlefield consumable (Frost Bomb / Reinforcements)
    if (this.state.interactionMode.type === 'use_consumable') {
      this.executeConsumable(this.state.interactionMode.slotIndex, worldPos);
      return;
    }

    // Left-click while setting rally point
    if (this.state.interactionMode.type === 'set_rally') {
      this.setTowerRallyPoint(this.state.interactionMode.towerId, worldPos);
      return;
    }

    // Left-click on a Pulsing Portal Skull Medallion -> Start Battle (before Wave 1) OR Call THAT lane early!
    if (
      this.state.interactionMode.type === 'default' ||
      this.state.interactionMode.type === 'move_hero'
    ) {
      for (const portal of this.state.map.spawnPortals) {
        const side: LaneSide = portal.id.includes('north') ? 'north' : 'south';
        if (this.state.wave.battleStarted && !this.state.wave.lanes[side].warningActive) continue;
        const badgePos = { x: portal.position.x + 54, y: portal.position.y };
        if (dist(badgePos, worldPos) <= 34) {
          this.deployLaneWave(side, this.state.wave.battleStarted);
          return;
        }
      }
    }

    // Check Build Node / Tower
    const hitNode = this.state.map.buildNodes.find(
      (n) => dist(n.position, worldPos) <= 28,
    );
    if (hitNode) {
      const existingTower = this.state.towers.find((t) => t.nodeId === hitNode.id);
      if (existingTower) {
        this.state.selection = { kind: 'tower', towerId: existingTower.id };
      } else {
        this.state.selection = { kind: 'node', nodeId: hitNode.id };
      }
      this.state.interactionMode = { type: 'default' };
      this.emit();
      return;
    }

    // Check Hero direct click
    if (this.state.hero && this.state.hero.isAlive) {
      if (dist(this.state.hero.position, worldPos) <= 26) {
        this.state.selection = { kind: 'hero' };
        this.state.interactionMode = { type: 'move_hero' };
        this.emit();
        return;
      }
    }

    // If Hero is selected, left-click moves Hero
    if (this.state.selection.kind === 'hero' || this.state.interactionMode.type === 'move_hero') {
      this.commandHeroMove(worldPos);
      return;
    }

    // Check Enemy unit direct click (supports both ground & flying offset)
    let hitEnemy: EnemyInstance | null = null;
    let bestEnemyDist = Infinity;
    for (const enemy of this.state.enemies) {
      if (enemy.hp <= 0) continue;
      const visualY = enemy.isFlying ? enemy.position.y - 36 : enemy.position.y;
      const d = Math.hypot(worldPos.x - enemy.position.x, worldPos.y - visualY);
      const hitRadius = Math.max(22, enemy.radius + 10);
      if (d <= hitRadius && d < bestEnemyDist) {
        bestEnemyDist = d;
        hitEnemy = enemy;
      }
    }
    if (hitEnemy) {
      this.state.selection = { kind: 'enemy', enemyId: hitEnemy.id };
      this.state.interactionMode = { type: 'default' };
      this.emit();
      return;
    }

    this.state.selection = { kind: 'none' };
    this.state.interactionMode = { type: 'default' };
    this.emit();
  }

  clearSelection(): void {
    this.state.selection = { kind: 'none' };
    this.state.interactionMode = { type: 'default' };
    this.state.activeOverlay = 'none';
    this.emit();
  }

  // ==================== MAIN SIMULATION LOOP ====================

  update(rawDt: number): void {
    if (this.state.phase !== 'playing' || this.state.activeOverlay !== 'none') return;

    const realDt = Math.min(rawDt, 0.05);

    // Hit-Stop (Impact Frame-Freeze): dramatically halts simulation for 0.04s~0.08s on heavy hits!
    if (this.hitStopRemaining > 0) {
      this.hitStopRemaining = Math.max(0, this.hitStopRemaining - realDt);
      return;
    }

    const dt = realDt * this.state.speed;
    this.state.elapsedTime += dt;

    // Decay screen shake in real-time seconds so feedback is snappy at any game speed
    if (this.state.screenShake.remaining > 0) {
      this.state.screenShake.remaining = Math.max(
        0,
        this.state.screenShake.remaining - realDt,
      );
      if (this.state.screenShake.remaining <= 0) {
        this.state.screenShake.intensity = 0;
      }
    }
    if (this.state.bossAlertTimer > 0) {
      this.state.bossAlertTimer = Math.max(0, this.state.bossAlertTimer - realDt);
      if (this.state.bossAlertTimer <= 0) {
        this.state.bossAlertName = null;
      }
    }

    // Tick global buffs & quickslot cooldowns
    if (this.state.modifiers.goldenHornTimer > 0) {
      this.state.modifiers.goldenHornTimer = Math.max(
        0,
        this.state.modifiers.goldenHornTimer - dt,
      );
    }
    for (const slot of this.state.inventory.quickSlots) {
      if (slot.cooldownRemaining > 0) {
        slot.cooldownRemaining = Math.max(0, slot.cooldownRemaining - dt);
      }
    }

    this.updateWaveSpawner(dt);
    this.updateHero(dt);
    if (
      this.state.hero &&
      this.state.hero.isAlive &&
      this.state.hero.configId === 'goku' &&
      this.state.hero.level >= 50
    ) {
      this.gokuAuraTickTimer += dt;
      if (this.gokuAuraTickTimer >= 1.0) {
        this.gokuAuraTickTimer -= 1.0;
        const hero = this.state.hero;
        const auraRadius = 100;
        let hitAny = false;
        for (const enemy of this.state.enemies) {
          if (enemy.hp <= 0) continue;
          if (dist(hero.position, enemy.position) <= auraRadius + enemy.radius) {
            this.applyDamageToEnemy(enemy, 1000, 'magic', 'hero', {
              fromPos: hero.position,
              labelPrefix: '⚡광에너지',
            });
            hitAny = true;
          }
        }
        if (hitAny) {
          this.spawnVisualEffect({
            kind: 'ring',
            position: { ...hero.position },
            radius: auraRadius,
            color: '#facc15',
            duration: 0.42,
          });
        }
      }
    } else {
      this.gokuAuraTickTimer = 0;
    }

    if (
      this.state.hero &&
      this.state.hero.isAlive &&
      this.state.hero.configId === 'vulcan' &&
      this.state.hero.level >= 50
    ) {
      this.vulcanAuraTickTimer += dt;
      if (this.vulcanAuraTickTimer >= 1.0) {
        this.vulcanAuraTickTimer -= 1.0;
        const hero = this.state.hero;
        const heatRadius = 500;
        let burned = false;
        for (const enemy of this.state.enemies) {
          if (enemy.hp <= 0) continue;
          if (dist(hero.position, enemy.position) <= heatRadius + enemy.radius) {
            const burnDmg = Math.max(1, Math.round(enemy.maxHp * 0.06));
            this.applyDamageToEnemy(enemy, burnDmg, 'magic', 'hero', {
              fromPos: hero.position,
              labelPrefix: '🔥열기6%',
              attackStyle: 'elemental',
            });
            this.spawnParticles(enemy.position, 5, '#fb923c', 25, 80, 1.8, 3.6, 0.35, -35);
            burned = true;
          }
        }
        this.spawnVisualEffect({
          kind: 'fire_wave',
          position: { ...hero.position },
          radius: heatRadius,
          color: '#f97316',
          duration: 0.96,
        });
        this.spawnParticles(hero.position, 16, '#fb923c', 70, 210, 2.2, 4.6, 0.55, -25);
        this.spawnParticles(hero.position, 10, '#fef08a', 55, 165, 1.6, 3.4, 0.45, -30);
        if (burned) {
          this.spawnParticles(hero.position, 8, '#ef4444', 90, 240, 2.5, 4.8, 0.5, -20);
        }
      }
    } else {
      this.vulcanAuraTickTimer = 0;
    }

    this.updateSoldiers(dt);
    this.updateTowers(dt);
    this.updateZones(dt);
    this.updateEnemies(dt);
    this.updatePendingZombieRevives(dt);
    this.updatePendingTsarBombaDrops(dt);
    this.updateProjectiles(dt);
    this.updateEffects(dt);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);

    // Check per-wave completion (supports overlapping scheduled waves!)
    this.checkWaveCompletions();
  }

  private checkWaveCompletions(): void {
    const maxWaves = this.getEffectiveMaxWaves();
    const wave = this.state.wave;
    let triggerReward = false;

    while (wave.highestCompletedWave < wave.currentWave) {
      const checkWave = wave.highestCompletedWave + 1;
      const stillSpawning =
        wave.pendingSpawns.some((s) => s.waveNumber <= checkWave) ||
        this.pendingZombieRevives.some((r) => r.waveNumber <= checkWave);
      const stillAlive = this.state.enemies.some((e) => e.waveNumber <= checkWave && e.hp > 0);
      if (stillSpawning || stillAlive) break;

      wave.highestCompletedWave = checkWave;
      const clearBonus = Math.round((30 + checkWave * 10) * 1.5);
      this.state.gold += clearBonus;
      this.grantHeroXp(HERO_LEVELING_CONFIG.xpPerWaveClear);
      for (const s of this.state.soldiers) {
        if (s.isAlive && s.heroCloneId) {
          this.grantHeroCloneXp(s, HERO_LEVELING_CONFIG.xpPerWaveClear);
        }
      }
      this.spawnFloatingText(
        `WAVE ${checkWave} 클리어! +${clearBonus}G`,
        { x: MAP_CONFIG.chokePoint.position.x, y: 120 },
        '#4ade80',
        { fontSize: 14, scalePop: true },
      );

      // 🏦 Kingdom Vault / Midas Crown: bonus gold and diamonds per cleared wave
      if (this.hasEquipped('void_mirror_plate')) {
        const isMidas = this.state.inventory.equipmentSlots.includes('fusion_sovereign_relic');
        const bonusGold = isMidas ? 2400 : 1500;
        const bonusDiamonds = isMidas ? 8 : 5;
        this.state.gold += bonusGold;
        this.grantDiamonds(bonusDiamonds);
        this.spawnFloatingText(
          `${isMidas ? '👑 미다스 왕관' : '🏦 왕국의 금고'} +${bonusGold}G · +${bonusDiamonds}💎`,
          { x: MAP_CONFIG.chokePoint.position.x, y: 142 },
          '#fde047',
          { fontSize: 13, scalePop: true },
        );
      }

      if (this.state.gameMode === 'endless' && checkWave > 0 && checkWave % 100 === 0) {
        const milestoneDiamonds = Math.max(120, Math.min(300, Math.round(150 + this.state.score / 10000)));
        this.grantDiamonds(milestoneDiamonds);
        this.spawnFloatingText(
          `💎 WAVE ${checkWave} 돌파 보상! +${milestoneDiamonds} 💎`,
          { x: MAP_CONFIG.chokePoint.position.x, y: 155 },
          '#38bdf8',
          { fontSize: 16, scalePop: true },
        );
        if (this.state.map.isCastleDefense && this.state.lives > 0 && this.state.lives < this.state.maxLives) {
          const repair = Math.max(1, Math.round(this.state.maxLives * 0.03));
          this.state.lives = Math.min(this.state.maxLives, this.state.lives + repair);
        }
      }

      if (checkWave >= maxWaves) {
        break;
      }

      // Every 4 waves: trigger Roguelite 3-Card Reward Selection!
      if (checkWave > 0 && checkWave % WAVE_SCALING_CONFIG.rewardCardEveryNWaves === 0) {
        triggerReward = true;
        break;
      }
      this.emit();
    }

    wave.inProgress =
      wave.pendingSpawns.length > 0 ||
      this.state.enemies.length > 0 ||
      this.pendingZombieRevives.length > 0;

    if (wave.highestCompletedWave >= maxWaves && !wave.inProgress && this.state.phase === 'playing') {
      this.state.score += this.state.map.isCastleDefense
        ? Math.round((this.state.lives / Math.max(1, this.state.maxLives)) * 10000)
        : this.state.lives * 500;
      const clearDiamonds = Math.max(120, Math.min(300, Math.round(150 + this.state.score / 10000)));
      this.state.lastClearDiamonds = clearDiamonds;
      this.grantDiamonds(clearDiamonds);
      this.state.victory = true;
      this.state.phase = 'game_over';
      this.unlockNextStage(this.state.stageIndex);
      this.syncPlayerProgress();
      this.emitSound('horn');
      this.emit();
      return;
    }

    // If battlefield is completely cleared, skip long wait and jump straight to 10s pre-wave warning!
    if (wave.battleStarted && !wave.inProgress && wave.currentWave < maxWaves) {
      const { north, south } = wave.lanes;
      const warnDur = wave.warningDuration;
      if (north.countdown > warnDur && south.countdown > warnDur) {
        const sooner = north.countdown <= south.countdown ? north : south;
        const later = sooner === north ? south : north;
        const shift = sooner.countdown - warnDur;
        sooner.countdown = warnDur;
        sooner.warningActive = true;
        later.countdown = Math.max(warnDur + 6, later.countdown - shift);
        later.warningActive = later.countdown <= warnDur;
        this.refreshWaveScheduleSummary();

        const sideLabel = sooner.side === 'north' ? '북부' : '남부';
        const preview = sooner.preview;
        const hasBoss = preview?.hasBoss ?? false;
        this.spawnFloatingText(
          hasBoss
            ? `⚠️ 전장 소탕! [${sideLabel}] WAVE ${preview?.waveNumber ?? wave.currentWave + 1} 보스 ${warnDur}초 뒤 출격!`
            : `⏳ 전장 소탕! [${sideLabel}] WAVE ${preview?.waveNumber ?? wave.currentWave + 1} ${warnDur}초 대기`,
          { x: MAP_CONFIG.chokePoint.position.x, y: 86 },
          hasBoss ? '#fb7185' : '#fde047',
          { fontSize: 13.5, scalePop: true },
        );
        this.emit();
      }
    }

    if (triggerReward) {
      this.triggerRewardSelection();
    }
  }

  private updateWaveSpawner(dt: number): void {
    const maxWaves = this.getEffectiveMaxWaves();
    const wave = this.state.wave;

    // Wait for player to click a Skull medallion / START BATTLE button before starting waves!
    if (!wave.battleStarted) {
      return;
    }

    // 1. Spawn any due enemies from scheduled lane waves
    while (
      wave.pendingSpawns.length > 0 &&
      wave.pendingSpawns[0].spawnAtWaveTime <= this.state.elapsedTime
    ) {
      const next = wave.pendingSpawns.shift()!;
      this.spawnEnemy(
        next.waveNumber,
        next.enemyId,
        next.pathId,
        next.hpScale,
        next.damageScale,
        next.goldScale,
      );
      wave.spawnedCount += 1;
    }

    if (wave.currentWave >= maxWaves) {
      wave.lanes.north.countdown = 0;
      wave.lanes.north.warningActive = false;
      wave.lanes.south.countdown = 0;
      wave.lanes.south.warningActive = false;
      this.refreshWaveScheduleSummary();
      return;
    }

    // 2. Independently tick North and South lane schedules (each rolling random 15-30s!)
    const warnDur = wave.warningDuration;
    for (const side of ['north', 'south'] as const) {
      const lane = wave.lanes[side];
      const wasWarning = lane.warningActive;
      lane.countdown = Math.max(0, lane.countdown - dt);
      lane.warningActive = lane.countdown <= warnDur;

      if (!wasWarning && lane.warningActive) {
        this.refreshWaveScheduleSummary();
        const sideLabel = side === 'north' ? '북부' : '남부';
        const preview = lane.preview;
        const hasBoss = preview?.hasBoss ?? false;
        this.spawnFloatingText(
          hasBoss
            ? `⚠️ [${sideLabel}] WAVE ${preview?.waveNumber ?? wave.currentWave + 1} 보스 예고 (${warnDur}초)!`
            : `⏳ [${sideLabel}] WAVE ${preview?.waveNumber ?? wave.currentWave + 1} 예고 (${warnDur}초)`,
          { x: MAP_CONFIG.chokePoint.position.x, y: side === 'north' ? 68 : 96 },
          hasBoss ? '#fb7185' : '#fde047',
          { fontSize: 13.5, scalePop: true },
        );
        this.emit();
      }

      if (lane.countdown <= 0) {
        this.deployLaneWave(side, false);
      }
    }

    this.refreshWaveScheduleSummary();
  }

  private updatePendingTsarBombaDrops(dt: number): void {
    if (this.pendingTsarBombaDrops.length === 0) return;
    for (let i = this.pendingTsarBombaDrops.length - 1; i >= 0; i--) {
      const drop = this.pendingTsarBombaDrops[i];
      drop.remaining -= dt;
      if (drop.remaining > 0) continue;
      this.pendingTsarBombaDrops.splice(i, 1);

      const { bossHpPct, mapCenter } = drop;
      let wiped = 0;
      let bossHits = 0;

      for (const enemy of [...this.state.enemies]) {
        if (enemy.hp <= 0) continue;
        if (enemy.archetype === 'boss') {
          const bossDmg = Math.max(1, Math.round(enemy.maxHp * bossHpPct));
          this.applyDamageToEnemy(enemy, bossDmg, 'true', 'consumable', {
            fromPos: mapCenter,
            isCrit: true,
            labelPrefix: '☢️차르봄바',
            bypassBansheeImmunity: true,
          });
          bossHits++;
        } else {
          this.applyDamageToEnemy(enemy, Math.ceil(enemy.hp) + 99999, 'true', 'consumable', {
            fromPos: mapCenter,
            isCrit: true,
            labelPrefix: '☢️소멸',
            bypassBansheeImmunity: true,
          });
          wiped++;
        }
        this.spawnParticles(enemy.position, 10, '#fb923c', 50, 175, 2.5, 5.2, 0.55, -25);
      }

      this.spawnParticles(mapCenter, 42, '#fde047', 120, 420, 3.2, 7.2, 1.0, -40);
      this.spawnParticles(mapCenter, 34, '#ef4444', 95, 340, 2.8, 6.4, 0.95, -35);
      this.spawnParticles(mapCenter, 22, '#fef9c3', 60, 260, 2.2, 5.0, 1.1, -60);
      this.spawnFloatingText(
        bossHits > 0
          ? `☢️ 차르 봄바! 일반 ${wiped}기 전멸 · 보스 ${bossHits}기 -${Math.round(bossHpPct * 100)}%`
          : `☢️ 차르 봄바! 맵 전체 적 ${wiped}기 전멸!`,
        mapCenter,
        '#fef08a',
        { fontSize: 19, scalePop: true },
      );
      if (wiped > 0 || bossHits > 0) this.triggerHitStop(0.12);
      this.emitSound('explosion');
      this.emit();
    }
  }

  private updatePendingZombieRevives(dt: number): void {
    if (this.pendingZombieRevives.length === 0) return;

    const remainingRevives: typeof this.pendingZombieRevives = [];
    for (const revive of this.pendingZombieRevives) {
      revive.remaining -= dt;
      if (revive.remaining <= 0) {
        this.spawnEnemy(
          revive.waveNumber,
          'skeleton_warrior',
          revive.pathId,
          revive.hpScale,
          revive.damageScale,
          revive.goldScale,
          revive.distanceTraveled,
        );
        this.spawnParticles(revive.position, 14, '#34d399', 35, 120, 2.2, 4.5, 0.45, -40);
        this.spawnFloatingText(
          '💀 해골 병사 부활!',
          { x: revive.position.x, y: revive.position.y - 22 },
          '#6ee7b7',
          { fontSize: 13, scalePop: true },
        );
        this.emitSound('magic');
      } else {
        remainingRevives.push(revive);
      }
    }
    this.pendingZombieRevives = remainingRevives;
  }

  private spawnEnemy(
    waveNumber: number,
    configId: string,
    pathId: PathBranchId,
    hpScale: number,
    damageScale: number,
    goldScale: number,
    initialDistanceTraveled = 0,
  ): void {
    const cfg = ENEMY_MAP[configId];
    if (!cfg) return;

    const totalLen = this.pathSystem.getTotalLength(pathId);
    const startDist = clamp(initialDistanceTraveled, 0, totalLen);
    const startPos = this.pathSystem.samplePosition(pathId, startDist);
    const diffMult = this.state.stageDifficultyMult ?? 1;
    const scaledHp = Math.round(cfg.maxHp * hpScale * diffMult);

    const enemy: EnemyInstance = {
      id: this.nextId('enemy'),
      configId,
      waveNumber,
      archetype: cfg.archetype,
      pathId,
      distanceTraveled: startDist,
      totalPathLength: totalLen,
      position: { ...startPos },
      hp: scaledHp,
      maxHp: scaledHp,
      moveSpeed: cfg.moveSpeed,
      damage: Math.round(cfg.damage * damageScale * diffMult),
      attackInterval: cfg.attackInterval,
      attackCooldown: 0.4,
      armor: cfg.armor,
      magicResist: cfg.magicResist,
      armorType: cfg.armorType ?? 'light',
      isFlying: cfg.isFlying,
      goldReward: Math.round(cfg.goldReward * goldScale),
      livesCost: cfg.livesCost,
      radius: cfg.radius,
      blockedById: null,
      blockedByKind: null,
      statusEffects: [],
      hitFlashTimer: 0,
      attackSwingTimer: 0,
      bossSkillCooldown: cfg.archetype === 'boss' ? 8.0 : 0,
      bossSkillWindup: 0,
      bossSkillMaxWindup: cfg.id === 'abyssal_archmage' ? 0.75 : 0.65,
    };

    this.state.enemies.push(enemy);

    if (cfg.archetype === 'boss') {
      this.state.bossAlertTimer = 2.6;
      this.state.bossAlertName = cfg.name;
      this.triggerScreenShake(12, 0.55, 0.025, startPos);
      this.emitSound('boss');
      this.spawnFloatingText(
        `⚠️ BOSS 출현: ${cfg.name}!`,
        { x: MAP_CONFIG.width / 2, y: 135 },
        '#fb7185',
        { fontSize: 18, scalePop: true },
      );
      this.spawnVisualEffect({
        kind: 'ring',
        position: { ...startPos },
        radius: 85,
        color: '#fb7185',
        duration: 0.7,
      });
    }
  }

  private updateHero(dt: number): void {
    const hero = this.state.hero;
    if (!hero) return;
    const cfg = HERO_MAP[hero.configId];
    const computed = this.getHeroComputedStats();
    if (!computed) return;

    hero.skillCooldowns[0] = Math.max(0, hero.skillCooldowns[0] - dt);
    hero.skillCooldowns[1] = Math.max(0, hero.skillCooldowns[1] - dt);
    hero.skillCooldowns[2] = Math.max(0, hero.skillCooldowns[2] - dt);
    if (hero.lv100SkillCooldowns) {
      hero.lv100SkillCooldowns[0] = Math.max(0, hero.lv100SkillCooldowns[0] - dt);
      hero.lv100SkillCooldowns[1] = Math.max(0, hero.lv100SkillCooldowns[1] - dt);
      hero.lv100SkillCooldowns[2] = Math.max(0, hero.lv100SkillCooldowns[2] - dt);
    }
    const prevPassiveBuff = hero.passiveBuffTimer;
    hero.passiveBuffTimer = Math.max(0, hero.passiveBuffTimer - dt);
    hero.damageReductionTimer = Math.max(0, hero.damageReductionTimer - dt);
    // When Baldur's 5s Sacred Bastion 5-block buff expires, release excess enemies beyond normal block capacity
    if (
      hero.configId === 'baldur' &&
      prevPassiveBuff > 0 &&
      hero.passiveBuffTimer <= 0 &&
      hero.damageReductionTimer <= 0 &&
      hero.engagedEnemyIds.length > cfg.stats.blockCapacity
    ) {
      const excessIds = hero.engagedEnemyIds.slice(cfg.stats.blockCapacity);
      hero.engagedEnemyIds = hero.engagedEnemyIds.slice(0, cfg.stats.blockCapacity);
      for (const eid of excessIds) {
        const en = this.state.enemies.find((e) => e.id === eid);
        if (en && en.blockedById === 'hero') {
          en.blockedById = null;
          en.blockedByKind = null;
        }
      }
    }

    // When Terrak's 5s Last Bastion wall transformation expires, release excess enemies beyond normal block capacity
    const prevTerrakWall = hero.terrakWallTimer;
    if (hero.terrakWallTimer > 0) {
      hero.terrakWallTimer = Math.max(0, hero.terrakWallTimer - dt);
    }
    if (
      hero.configId === 'terrak' &&
      prevTerrakWall > 0 &&
      hero.terrakWallTimer <= 0 &&
      hero.engagedEnemyIds.length > cfg.stats.blockCapacity
    ) {
      const excessIds = hero.engagedEnemyIds.slice(cfg.stats.blockCapacity);
      hero.engagedEnemyIds = hero.engagedEnemyIds.slice(0, cfg.stats.blockCapacity);
      for (const eid of excessIds) {
        const en = this.state.enemies.find((e) => e.id === eid);
        if (en && en.blockedById === 'hero') {
          en.blockedById = null;
          en.blockedByKind = null;
        }
      }
    }

    if (hero.isAlive && hero.configId === 'terrak' && (hero.terrakBoulderBarrageTimer ?? 0) > 0) {
      hero.terrakBoulderBarrageTimer = Math.max(0, (hero.terrakBoulderBarrageTimer ?? 0) - dt);
      hero.terrakBoulderBarrageAcc = (hero.terrakBoulderBarrageAcc ?? 0) + dt;
      const boulderSkill = HERO_MAP.terrak.skills.find((s) => s.id === 'arcane_boulder');
      const mult = hero.terrakBoulderSkillDmgMult ?? 1;
      const boulderDmg = Math.round((boulderSkill?.damage ?? 175) * mult);
      const interval = 1 / 2; // 2 boulders per second (20 total over 10s)
      while (hero.terrakBoulderBarrageAcc >= interval) {
        hero.terrakBoulderBarrageAcc -= interval;
        const aliveEnemies = this.state.enemies.filter((e) => e.hp > 0);
        if (aliveEnemies.length > 0) {
          const randTarget = aliveEnemies[Math.floor(Math.random() * aliveEnemies.length)];
          this.spawnProjectile({
            kind: 'boulder',
            origin: { x: hero.position.x + (Math.random() - 0.5) * 28, y: hero.position.y - 36 },
            targetPos: { ...randTarget.position },
            targetEnemyId: randTarget.id,
            speed: 520 + Math.random() * 140,
            damage: boulderDmg,
            damageType: 'magic',
            attackStyle: 'magic',
            splashRadius: boulderSkill?.radius ?? 85,
            color: '#a855f7',
            arcHeight: 110 + Math.random() * 65,
            sourceId: 'hero',
            boulderStunDuration: 1.0,
            boulderZoneDuration: 4.0,
            boulderZoneDps: Math.round(32 * mult),
            boulderSlowRatio: 0.45,
          });
        }
      }
    }

    // Kai's Blade Dance active slashes (invulnerable for 3s)
    if (hero.berserkerTimer > 0) {
      hero.berserkerTimer = Math.max(0, hero.berserkerTimer - dt);
    }

    if ((hero.invulnerableTimer ?? 0) > 0) {
      hero.invulnerableTimer = Math.max(0, (hero.invulnerableTimer ?? 0) - dt);
    }

    if (hero.isAlive && (hero.poisonTimer ?? 0) > 0) {
      hero.poisonTimer = Math.max(0, (hero.poisonTimer ?? 0) - dt);
      if ((hero.invulnerableTimer ?? 0) <= 0 && hero.bladeDanceTimer <= 0) {
        hero.hp = Math.max(1, hero.hp - (hero.poisonDps ?? 18) * dt);
      }
    }

    if (hero.isAlive && hero.bladeDanceTimer > 0) {
      hero.bladeDanceTimer = Math.max(0, hero.bladeDanceTimer - dt);
      hero.bladeDanceTickTimer -= dt;
      if (hero.bladeDanceTickTimer <= 0) {
        hero.bladeDanceTickTimer = 0.5;
        const bdSkill = cfg.skills.find((s) => s.id === 'blade_dance');
        const radius = hero.bladeDanceLv100Active ? 300 : (bdSkill?.radius ?? 110);
        const lv100Mult = hero.bladeDanceLv100Active ? 30 : 1;
        const slashDmg = Math.round(
          (bdSkill?.damage ?? 75) *
            computed.skillDamageMult *
            this.state.modifiers.heroDamageMult *
            lv100Mult,
        );
        for (const enemy of this.state.enemies) {
          if (enemy.hp <= 0 || (!hero.bladeDanceLv100Active && enemy.isFlying)) continue;
          if (dist(hero.position, enemy.position) <= radius + enemy.radius) {
            this.applyDamageToEnemy(enemy, slashDmg, 'physical', 'hero');
          }
        }
        this.spawnVisualEffect({
          kind: 'blade_dance',
          position: { ...hero.position },
          radius,
          color: '#f87171',
          duration: 0.35,
        });
        this.emitSound('slash');
      }
    }

    if ((hero.manaBoostTimer ?? 0) > 0) {
      hero.manaBoostTimer = Math.max(0, (hero.manaBoostTimer ?? 0) - dt);
    }

    if (!hero.isAlive) {
      hero.respawnTimer -= dt;
      if (hero.respawnTimer <= 0) {
        hero.isAlive = true;
        hero.maxHp = computed.maxHp;
        hero.hp = computed.maxHp;
        hero.maxMp = computed.maxMp;
        hero.mp = computed.maxMp;
        hero.position = { ...this.state.map.heroSpawnPoint };
        hero.moveTarget = null;
        hero.engagedEnemyIds = [];
        this.spawnFloatingText(`${cfg.name} 부활!`, hero.position, cfg.accentColor);
        this.emit();
      }
      return;
    }

    // Continuous passive HP and MP regen (Terrak Last Bastion grants 3x total HP regen even in combat!)
    if (hero.configId === 'terrak' && hero.terrakWallTimer > 0 && hero.hp < hero.maxHp) {
      hero.hp = Math.min(hero.maxHp, hero.hp + computed.hpRegenPerSec * dt);
    } else if (computed.passiveCombatRegenPerSec > 0 && hero.hp < hero.maxHp) {
      hero.hp = Math.min(hero.maxHp, hero.hp + computed.passiveCombatRegenPerSec * dt);
    }
    if (computed.mpRegenPerSec > 0 && hero.mp < hero.maxMp) {
      hero.mp = Math.min(hero.maxMp, hero.mp + computed.mpRegenPerSec * dt);
    }

    // ⏳ Rewind Ring: record position & HP history every 0.25s for 3s time-rewind
    hero.rewindSampleTimer -= dt;
    if (hero.rewindSampleTimer <= 0) {
      hero.rewindSampleTimer = 0.25;
      hero.rewindHistory.push({
        time: this.state.elapsedTime,
        pos: { ...hero.position },
        hp: hero.hp,
      });
      const cutoff = this.state.elapsedTime - 4.5;
      while (hero.rewindHistory.length > 2 && hero.rewindHistory[0].time < cutoff) {
        hero.rewindHistory.shift();
      }
    }

    // 🔥 Inferno Cloak (Equipment): continuously burns all nearby ground enemies in radius 120 every 0.5s!
    if (this.hasEquipped('inferno_cloak') && this.state.wave.battleStarted && hero.bladeDanceTimer <= 0) {
      hero.bladeDanceTickTimer -= dt;
      if (hero.bladeDanceTickTimer <= 0) {
        hero.bladeDanceTickTimer = 0.5;
        const cloakMult = this.getEquipmentLevelMultiplier('inferno_cloak');
        const auraRadius = 120;
        const auraDps = computed.maxHp * 0.05 * cloakMult;
        const tickDmg = Math.max(1, Math.round(auraDps * 0.5));
        let burnedAny = false;
        for (const enemy of this.state.enemies) {
          if (enemy.hp <= 0 || enemy.isFlying) continue;
          if (dist(hero.position, enemy.position) <= auraRadius + enemy.radius) {
            this.applyDamageToEnemy(enemy, tickDmg, 'magic', 'hero', { attackStyle: 'elemental' });
            burnedAny = true;
          }
        }
        if (burnedAny) {
          this.spawnParticles(hero.position, 5, '#fb923c', 30, 85, 2, 3.8, 0.35, -55);
          this.emitJuice({
            type: 'hero_passive_proc',
            heroPos: { ...hero.position },
            duration: 0.56,
          });
        }
      }
    }

    // ⏳ Hourglass of Haste (ring_of_greed) / Chronos Eternal Clock: continuously slows nearby enemies!
    if (this.hasEquipped('ring_of_greed') && this.state.wave.battleStarted) {
      const isChronos = this.state.inventory.equipmentSlots.includes('fusion_chronos_crown');
      const slowRadius = isChronos ? 260 : 220;
      const slowRatio = isChronos ? 0.4 : 0.3;
      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        if (dist(hero.position, enemy.position) <= slowRadius + enemy.radius) {
          this.applyStatusEffect(enemy, 'slow', 0.45, slowRatio);
        }
      }
    }

    // Optional Per-Skill Auto-Cast (toggled via right-click, no timer restriction)
    if (this.state.wave.battleStarted && !(hero.configId === 'terrak' && hero.terrakWallTimer > 0)) {
      const order: HeroSkillSlot[] = [3, 2, 1];
      for (const slot of order) {
        if (!hero.autoCastSlots[slot - 1]) continue;
        if (!isHeroSkillUnlocked(hero.level, slot)) continue;
        if (hero.skillCooldowns[slot - 1] > 0) continue;
        const sk = cfg.skills[slot - 1];
        const autoManaCost = Math.max(0, Math.round((sk.manaCost ?? 40) * computed.manaCostMult));
        const isBladeDanceLv100Ready =
          sk.id === 'blade_dance' && this.isLv100SkillReady(hero, slot);
        const domain =
          sk.id === 'blade_dance'
            ? isBladeDanceLv100Ready
              ? 'both'
              : 'ground'
            : sk.id === 'unyielding_shout' ||
                (hero.configId === 'vulcan' && sk.id !== 'supernova_burst')
              ? 'ground'
              : 'both';
        const isGlobalLv100Skill =
          this.isLv100SkillReady(hero, slot) &&
          (sk.id === 'spirit_bomb' ||
            sk.id === 'dimension_obliterate' ||
            sk.id === 'arrow_rain' ||
            sk.id === 'razor_leaf_storm' ||
            sk.id === 'sacred_bastion');
        const autoRange = isGlobalLv100Skill
          ? Infinity
          : isBladeDanceLv100Ready
            ? 300
            : sk.id === 'spirit_bomb'
              ? Math.max(sk.radius ?? 200, sk.range)
              : sk.id === 'arcane_boulder' ||
                  sk.id === 'piercing_shot' ||
                  sk.id === 'tempest_volley' ||
                  sk.id === 'mjolnir_throw' ||
                  sk.id === 'bifrost_tempest' ||
                  sk.id === 'reaper_charge' ||
                  sk.id === 'rapid_ki_blast' ||
                  sk.id === 'kamehameha'
                ? sk.range
                : Math.min(sk.range, computed.attackRange);
        const autoTarget =
          findBestTarget(hero.position, autoRange, domain, this.state.enemies) ??
          (hero.engagedEnemyIds.length > 0
            ? this.state.enemies.find((e) => e.id === hero.engagedEnemyIds[0] && e.hp > 0) ?? null
            : null);
        if (!autoTarget) continue;
        if (hero.mp < autoManaCost) {
          if (computed.maxMp >= autoManaCost) break;
          continue;
        }
        if (this.executeHeroSkill(slot, { ...autoTarget.position }, true)) {
          hero.autoSkillNextSlot = ((slot % 3) + 1) as HeroSkillSlot;
          break;
        }
      }
    }

    hero.engagedEnemyIds = hero.engagedEnemyIds.filter((eid) =>
      this.state.enemies.some((e) => e.id === eid && e.hp > 0 && e.blockedById === 'hero'),
    );

    if (hero.configId === 'terrak' && hero.terrakWallTimer > 0) {
      hero.moveTarget = null;
    }

    if (hero.moveTarget) {
      hero.retaliateEnemyId = null;
      hero.position = moveTowards(hero.position, hero.moveTarget, computed.moveSpeed * dt);
      if (dist(hero.position, hero.moveTarget) < 2) {
        hero.moveTarget = null;
      }
      return;
    }

    const isTerrakWallActive = hero.configId === 'terrak' && hero.terrakWallTimer > 0;
    const effectiveBlockCap = isTerrakWallActive
      ? Infinity
      : hero.configId === 'baldur' && hero.passiveBuffTimer > 0
        ? 5
        : cfg.stats.blockCapacity;
    if (effectiveBlockCap > 0) {
      const interceptRadius = isTerrakWallActive
        ? 200
        : hero.configId === 'baldur' && hero.passiveBuffTimer > 0
          ? 110
          : cfg.stats.isMelee
            ? 68
            : 50;
      const canInterceptAir = isTerrakWallActive && Boolean(hero.terrakWallLv100Active);
      while (hero.engagedEnemyIds.length < effectiveBlockCap) {
        const candidate = this.state.enemies.find(
          (e) =>
            e.hp > 0 &&
            (canInterceptAir || !e.isFlying) &&
            e.blockedById === null &&
            dist(hero.position, e.position) <= interceptRadius,
        );
        if (!candidate) break;
        candidate.blockedById = 'hero';
        candidate.blockedByKind = 'hero';
        hero.engagedEnemyIds.push(candidate.id);
      }
    }

    hero.attackCooldown = Math.max(0, hero.attackCooldown - dt);
    let target: EnemyInstance | null = null;

    if (hero.engagedEnemyIds.length > 0) {
      hero.retaliateEnemyId = null;
      target =
        this.state.enemies.find((e) => e.id === hero.engagedEnemyIds[0] && e.hp > 0) ?? null;
    } else if (hero.retaliateEnemyId) {
      const retaliate =
        this.state.enemies.find(
          (e) => e.id === hero.retaliateEnemyId && e.hp > 0 && !e.isFlying,
        ) ?? null;
      if (retaliate) {
        target = retaliate;
        if (
          effectiveBlockCap > 0 &&
          hero.engagedEnemyIds.length < effectiveBlockCap &&
          retaliate.blockedById === null &&
          dist(hero.position, retaliate.position) <= 32
        ) {
          retaliate.blockedById = 'hero';
          retaliate.blockedByKind = 'hero';
          hero.engagedEnemyIds.push(retaliate.id);
          hero.retaliateEnemyId = null;
        }
      } else {
        hero.retaliateEnemyId = null;
      }
    }
    if (!target) {
      target = findBestTarget(
        hero.position,
        computed.attackRange,
        cfg.stats.targetDomain,
        this.state.enemies,
      );
    }

    hero.targetEnemyId = target ? target.id : null;

    const isTerrakWall = hero.configId === 'terrak' && hero.terrakWallTimer > 0;

    if (target) {
      hero.outOfCombatTimer = 0;

      if (
        cfg.stats.isMelee &&
        !isTerrakWall &&
        hero.retaliateEnemyId === target.id &&
        dist(hero.position, target.position) > 26
      ) {
        hero.position = moveTowards(hero.position, target.position, computed.moveSpeed * 0.8 * dt);
      }

      const inMeleeRange =
        !cfg.stats.isMelee ||
        hero.retaliateEnemyId !== target.id ||
        dist(hero.position, target.position) <= Math.max(42, computed.attackRange);
      if (!isTerrakWall && inMeleeRange && hero.attackCooldown <= 0) {
        let interval = computed.attackInterval;
        let heroArmorPen = 0;
        let scalePassiveDmgBoost = 1.0;
        if (hero.configId === 'sylvia') {
          const maxStacks = cfg.passive.values.maxStacks ?? 5;
          const speedPerStack = cfg.passive.values.speedPerStack ?? 0.15;
          const penPerStack = cfg.passive.values.armorPenPerStack ?? 0.1;
          if (hero.consecutiveTargetId === target.id) {
            hero.consecutiveHits = Math.min(maxStacks, hero.consecutiveHits + 1);
          } else {
            hero.consecutiveTargetId = target.id;
            hero.consecutiveHits = 1;
          }
          interval = computed.attackInterval / (1 + hero.consecutiveHits * speedPerStack);
          heroArmorPen = hero.consecutiveHits * penPerStack; // Up to 50% armor penetration at 5 stacks!
          if (hero.consecutiveHits >= 3) {
            this.emitJuice({
              type: 'hero_passive_proc',
              heroPos: { ...hero.position },
              targetPos: { ...target.position },
              duration: 0.55,
            });
          }
        }

        hero.attackCooldown = interval;
        this.grantHeroXp(HERO_LEVELING_CONFIG.xpPerBasicAttack);
        const ignisBoost =
          hero.configId === 'ignis' && hero.passiveBuffTimer > 0
            ? 1 + (cfg.passive.values.damageBonus ?? 0.5)
            : 1.0;
        const isHeroCrit = computed.critChance > 0 && Math.random() < computed.critChance;

        const rawDmg = Math.max(
          1,
          Math.round(
            computed.damage *
              ignisBoost *
              scalePassiveDmgBoost *
              (isHeroCrit ? 2.0 : 1.0),
          ),
        );
        const attackDmgType = cfg.stats.damageType;

        if (cfg.stats.isMelee) {
          this.applyDamageToEnemy(target, rawDmg, attackDmgType, 'hero', {
            fromPos: hero.position,
            isCrit: isHeroCrit,
            labelPrefix: isHeroCrit ? '치명타' : undefined,
          });

          // 💠 Goku Passive (Saiyan Spirit): every 3rd basic hit unleashes a Blue Ki shockwave!
          if (hero.configId === 'goku') {
            hero.consecutiveHits = (hero.consecutiveHits ?? 0) + 1;
            const triggerHits = cfg.passive.values.triggerHits ?? 3;
            if (hero.consecutiveHits >= triggerHits) {
              hero.consecutiveHits = 0;
              const splashR = cfg.passive.values.splashRadius ?? 80;
              const bonusDmg = Math.max(
                1,
                Math.round(rawDmg * (cfg.passive.values.bonusMultiplier ?? 1.7)),
              );
              for (const other of this.state.enemies) {
                if (other.hp <= 0) continue;
                if (dist(target.position, other.position) <= splashR + other.radius) {
                  this.applyDamageToEnemy(other, bonusDmg, 'magic', 'hero', {
                    fromPos: hero.position,
                    isCrit: true,
                    labelPrefix: '💠블루기공',
                  });
                }
              }
              this.spawnVisualEffect({
                kind: 'ring',
                position: { ...target.position },
                radius: splashR,
                color: '#38bdf8',
                duration: 0.36,
              });
              this.spawnParticles(target.position, 14, '#7dd3fc', 55, 165, 2.2, 4.6, 0.36, -20);
              this.emitSound('magic');
            }
          }

          if (hero.configId === 'vulcan') {
            const splashR = cfg.passive.values.splashRadius ?? 40;
            const splashDmg = Math.max(1, Math.round(rawDmg * (cfg.passive.values.splashRatio ?? 0.5)));
            const burnDps = Math.round((cfg.passive.values.burnDps ?? 14) * computed.skillDamageMult);
            const burnDur = cfg.passive.values.burnDuration ?? 3.0;
            if (target.hp > 0) {
              this.applyStatusEffect(target, 'burn', burnDur, burnDps);
            }
            for (const other of this.state.enemies) {
              if (other.id === target.id || other.hp <= 0 || other.isFlying) continue;
              if (dist(target.position, other.position) <= splashR + other.radius) {
                this.applyDamageToEnemy(other, splashDmg, 'magic', 'hero', {
                  fromPos: target.position,
                  attackStyle: 'elemental',
                });
                if (other.hp > 0) {
                  this.applyStatusEffect(other, 'burn', burnDur, burnDps);
                }
              }
            }
          } else if (hero.configId === 'thor') {
            // Storm Conduit passive every 3rd hit!
            hero.consecutiveHits = (hero.consecutiveHits ?? 0) + 1;
            const triggerHits = cfg.passive.values.triggerHits ?? 3;

            if (hero.consecutiveHits >= triggerHits) {
              hero.consecutiveHits = 0;
              const chainMax = cfg.passive.values.chainTargets ?? 3;
              const chainRadius = cfg.passive.values.chainRadius ?? 145;
              const chainDmg = Math.max(
                1,
                Math.round(rawDmg * (cfg.passive.values.chainMultiplier ?? 1.35)),
              );
              const miniStun = cfg.passive.values.miniStunDuration ?? 0.6;
              const candidates = this.state.enemies
                .filter(
                  (e) =>
                    e.hp > 0 &&
                    e.id !== target.id &&
                    dist(target.position, e.position) <= chainRadius + e.radius,
                )
                .sort((a, b) => dist(target.position, a.position) - dist(target.position, b.position))
                .slice(0, chainMax);

              let prevPos = { ...target.position };
              for (const chained of candidates) {
                this.applyDamageToEnemy(chained, chainDmg, 'magic', 'hero', {
                  fromPos: prevPos,
                  labelPrefix: '뇌격',
                  attackStyle: 'elemental',
                });
                if (chained.hp > 0) {
                  this.applyStatusEffect(chained, 'stun', miniStun, 1);
                }
                this.spawnVisualEffect({
                  kind: 'lightning_chain',
                  position: prevPos,
                  endPosition: { ...chained.position },
                  points: [
                    prevPos,
                    {
                      x: (prevPos.x + chained.position.x) * 0.5 + (Math.random() - 0.5) * 18,
                      y: (prevPos.y + chained.position.y) * 0.5 + (Math.random() - 0.5) * 18,
                    },
                    { ...chained.position },
                  ],
                  radius: 8,
                  color: '#38bdf8',
                  duration: 0.34,
                });
                prevPos = { ...chained.position };
              }
              this.spawnVisualEffect({
                kind: 'ring',
                position: { ...target.position },
                radius: 44,
                color: '#7dd3fc',
                duration: 0.34,
              });
              this.emitJuice({
                type: 'hero_passive_proc',
                heroPos: { ...hero.position },
                targetPos: { ...target.position },
                duration: 0.62,
              });
              this.emitSound('lightning');
            }
          } else if (hero.configId === 'mordred') {
            // Soul Harvest lifesteal (22% on basic & skill hits) is applied uniformly in applyDamageToEnemy
            this.spawnParticles(target.position, 8, '#4ade80', 40, 130, 2.2, 4.4, 0.34, -25);
            this.spawnParticles(target.position, 5, '#a855f7', 35, 110, 2.0, 3.8, 0.32, -15);
          } else if (hero.configId === 'terrak') {
            // Crystal Carapace Passive: physical shockwave spreads in radius 105 dealing 30% AoE damage!
            const shockR = cfg.passive.values.shockwaveRadius ?? 105;
            const shockDmg = Math.max(
              1,
              Math.round(rawDmg * (cfg.passive.values.shockwaveRatio ?? 0.3)),
            );
            for (const other of this.state.enemies) {
              if (other.id === target.id || other.hp <= 0 || other.isFlying) continue;
              if (dist(target.position, other.position) <= shockR + other.radius) {
                this.applyDamageToEnemy(other, shockDmg, 'physical', 'hero', {
                  fromPos: target.position,
                  labelPrefix: '💎충격파',
                  attackStyle: 'melee',
                });
              }
            }
            this.spawnVisualEffect({
              kind: 'ring',
              position: { ...target.position },
              radius: shockR,
              color: '#c084fc',
              duration: 0.32,
            });
            this.spawnParticles(target.position, 9, '#c084fc', 45, 140, 2.4, 4.6, 0.34, -20);
            this.spawnParticles(target.position, 4, '#f0abfc', 35, 100, 1.8, 3.4, 0.28, -30);
          }

          // 🎯 Eagle Eye Sight (Equipment): every 4th basic attack deals +75% bonus crit + 2s 35% slow!
          if (this.hasEquipped('eagle_eye_sight')) {
            this.equipPrecisionCounter++;
            if (this.equipPrecisionCounter >= 4) {
              this.equipPrecisionCounter = 0;
              const bonusCrit = Math.max(1, Math.round(rawDmg * 0.75 * this.getEquipmentLevelMultiplier('eagle_eye_sight')));
              if (target.hp > 0) {
                this.applyDamageToEnemy(target, bonusCrit, 'physical', 'hero', {
                  fromPos: hero.position,
                  isCrit: true,
                  labelPrefix: '🎯약점',
                });
                if (target.hp > 0) {
                  this.applyStatusEffect(target, 'slow', 2.0, 0.35);
                }
              }
            }
          }

          // 🗡️ Shadow Step Charm (Equipment): every 3rd basic attack triggers 0.75x true-damage bonus strike!
          if (this.hasEquipped('shadow_step_charm')) {
            this.equipDoubleStrikeCounter++;
            if (this.equipDoubleStrikeCounter >= 3) {
              this.equipDoubleStrikeCounter = 0;
              const strikeDmg = Math.max(1, Math.round(rawDmg * 0.75 * this.getEquipmentLevelMultiplier('shadow_step_charm')));
              if (target.hp > 0) {
                this.applyDamageToEnemy(target, strikeDmg, 'true', 'hero', {
                  fromPos: hero.position,
                  isCrit: true,
                  labelPrefix: '⚡일섬',
                });
                this.spawnVisualEffect({
                  kind: 'dash_slash',
                  position: { x: hero.position.x, y: hero.position.y - 14 },
                  endPosition: { x: target.position.x, y: target.position.y - 14 },
                  radius: 7,
                  color: '#fca5a5',
                  duration: 0.2,
                });
                this.spawnParticles(target.position, 8, '#f87171', 50, 155, 2.2, 4.4, 0.3, -15);
              }
            }
          }

          // 💀 Soul Reaper Relic (Equipment): every 3rd basic attack heals +45 HP & unleashes 115-radius soul wave!
          if (this.hasEquipped('soul_reaper_relic')) {
            this.equipSoulReaperCounter++;
            if (this.equipSoulReaperCounter >= 3) {
              this.equipSoulReaperCounter = 0;
              const srMult = this.getEquipmentLevelMultiplier('soul_reaper_relic');
              const harvestHeal = Math.round(45 * srMult);
              const harvestDmg = Math.max(1, Math.round(rawDmg * 0.85 * srMult));
              hero.hp = Math.min(hero.maxHp, hero.hp + harvestHeal);
              for (const other of this.state.enemies) {
                if (other.hp <= 0 || other.id === target.id) continue;
                if (dist(hero.position, other.position) <= 115 + other.radius) {
                  this.applyDamageToEnemy(other, harvestDmg, 'magic', 'hero', {
                    fromPos: hero.position,
                    labelPrefix: '영혼수확',
                    attackStyle: 'magic',
                  });
                }
              }
              this.spawnVisualEffect({
                kind: 'ring',
                position: { ...hero.position },
                radius: 115,
                color: '#4ade80',
                duration: 0.4,
              });
            }
          }

          // 🪨 Earthshaker Gauntlet (Equipment): every 3rd basic attack triggers 100-radius ground slam + 0.7s stun!
          if (this.hasEquipped('earthshaker_gauntlet')) {
            this.equipEarthshakerCounter++;
            if (this.equipEarthshakerCounter >= 3) {
              this.equipEarthshakerCounter = 0;
              const egMult = this.getEquipmentLevelMultiplier('earthshaker_gauntlet');
              const slamDmg = Math.max(1, Math.round(rawDmg * 1.35 * egMult));
              for (const other of this.state.enemies) {
                if (other.hp <= 0 || other.isFlying) continue;
                if (dist(hero.position, other.position) <= 100 + other.radius) {
                  if (other.id !== target.id) {
                    this.applyDamageToEnemy(other, slamDmg, 'physical', 'hero', {
                      fromPos: hero.position,
                      labelPrefix: '대지강타',
                      attackStyle: 'melee',
                    });
                  }
                  if (other.hp > 0) {
                    this.applyStatusEffect(other, 'stun', 0.7, 1);
                  }
                }
              }
              this.spawnVisualEffect({
                kind: 'quake_slam',
                position: { ...hero.position },
                radius: 100,
                color: '#f8fafc',
                duration: 0.44,
              });
              this.spawnFloatingText('🪨 대지 강타!', { x: hero.position.x, y: hero.position.y - 24 }, '#e9d5ff');
            }
          }
          const meleeColor =
            hero.configId === 'baldur'
              ? '#facc15'
              : hero.configId === 'vulcan'
                ? '#f97316'
                : hero.configId === 'kai' || hero.configId === 'thor'
                  ? '#38bdf8'
                  : hero.configId === 'mordred'
                    ? '#4ade80'
                    : hero.configId === 'terrak'
                      ? '#c084fc'
                      : cfg.accentColor;
          this.emitJuice({
            type: 'melee_attack',
            attackerId: 'hero',
            attackerPos: { ...hero.position },
            targetPos: { ...target.position },
            color: meleeColor,
            isHero: true,
          });
          this.emitSound('slash');
        } else {
          const isMagicShot = hero.configId === 'ignis';
          const shotColor = isMagicShot ? '#c084fc' : '#60a5fa';
          this.emitJuice({
            type: 'ranged_attack',
            attackerId: 'hero',
            attackerPos: { ...hero.position },
            targetPos: { ...target.position },
            color: shotColor,
            isMagic: isMagicShot,
          });
          if (isMagicShot) {
            this.spawnVisualEffect({
              kind: 'ring',
              position: { x: hero.position.x, y: hero.position.y - 18 },
              radius: 32,
              color: '#c084fc',
              duration: 0.28,
            });
            this.spawnParticles(
              { x: hero.position.x, y: hero.position.y - 22 },
              8,
              '#38bdf8',
              35,
              115,
              2.2,
              4.2,
              0.34,
              -30,
            );
          } else {
            this.spawnVisualEffect({
              kind: 'ring',
              position: { x: hero.position.x, y: hero.position.y - 16 },
              radius: 26,
              color: '#60a5fa',
              duration: 0.24,
            });
            this.spawnParticles(
              { x: hero.position.x, y: hero.position.y - 18 },
              6,
              '#93c5fd',
              45,
              135,
              2,
              3.6,
              0.28,
              -10,
            );
          }
          let shotDmg = rawDmg;
          let sylviaPrecisionShot = false;
          let sylviaSlowRatio = 0;
          let sylviaSlowDur = 0;
          if (this.hasEquipped('eagle_eye_sight')) {
            this.equipPrecisionCounter++;
            if (this.equipPrecisionCounter >= 4) {
              this.equipPrecisionCounter = 0;
              sylviaPrecisionShot = true;
              const eeMult = this.getEquipmentLevelMultiplier('eagle_eye_sight');
              shotDmg = Math.max(1, Math.round(rawDmg * (1 + 0.75 * eeMult)));
              sylviaSlowRatio = 0.35;
              sylviaSlowDur = 2.0;
            }
          }
          if (hero.configId === 'warlock') {
            hero.consecutiveHits = (hero.consecutiveHits ?? 0) + 1;
            const triggerHits = cfg.passive.values.triggerHits ?? 3;
            if (hero.consecutiveHits >= triggerHits) {
              hero.consecutiveHits = 0;
              const bonusMult = cfg.passive.values.bonusMultiplier ?? 0.75;
              const bonusDmg = Math.max(1, Math.round(rawDmg * bonusMult));
              const bonusTargets = this.state.enemies
                .filter((e) => e.hp > 0 && dist(hero.position, e.position) <= computed.attackRange + 70)
                .sort((a, b) => dist(hero.position, a.position) - dist(hero.position, b.position))
                .slice(0, 2);
              for (const bt of bonusTargets) {
                this.spawnProjectile({
                  kind: 'hero_shot',
                  origin: { x: hero.position.x, y: hero.position.y - 18 },
                  targetPos: { ...bt.position },
                  targetEnemyId: bt.id,
                  speed: (cfg.stats.projectileSpeed ?? 580) * 1.15,
                  damage: bonusDmg,
                  damageType: 'magic',
                  attackStyle: 'magic',
                  splashRadius: 0,
                  color: '#34d399',
                  arcHeight: 8,
                  sourceId: 'hero',
                  applyMrShred: true,
                  isHeroBasicAttack: false,
                });
              }
              this.spawnParticles({ x: hero.position.x, y: hero.position.y - 20 }, 10, '#34d399', 45, 130, 2.2, 4.2, 0.35, -20);
            }
          }
          const hasPrism = this.hasEquipped('refraction_prism');
          const sylviaPierce = hero.configId === 'sylvia' ? Math.floor(hero.level / 10) : 0;
          let shotTargetPos: Vec2 = { ...target.position };
          if (sylviaPierce > 0) {
            const dx = target.position.x - hero.position.x;
            const dy = target.position.y - hero.position.y;
            const dLen = Math.hypot(dx, dy) || 1;
            const pierceDist = Math.max(computed.attackRange, dLen + 120);
            shotTargetPos = {
              x: hero.position.x + (dx / dLen) * pierceDist,
              y: hero.position.y + (dy / dLen) * pierceDist,
            };
          }
          if (hero.configId === 'ignis') {
            const aoePos = { ...target.position };
            const aoeRadius = 50;
            for (const e of this.state.enemies) {
              if (e.hp <= 0) continue;
              if (dist(aoePos, e.position) <= aoeRadius + e.radius) {
                this.applyDamageToEnemy(e, shotDmg, 'magic', 'hero', {
                  fromPos: aoePos,
                  isCrit: isHeroCrit,
                  attackStyle: 'magic',
                });
              }
            }
            this.spawnVisualEffect({
              kind: 'ignis_aoe_burst',
              position: aoePos,
              radius: aoeRadius,
              color: '#a855f7',
              duration: 0.44,
            });
            this.emitSound('magic');
          } else {
            this.spawnProjectile({
              kind: 'hero_shot',
              origin: { ...hero.position },
              targetPos: shotTargetPos,
              targetEnemyId: target.id,
              speed: cfg.stats.projectileSpeed ?? 600,
              damage: shotDmg,
              damageType: attackDmgType,
              attackStyle: cfg.stats.attackStyle,
              splashRadius: 0,
              color: sylviaPrecisionShot
                ? '#bef264'
                : hasPrism
                  ? '#67e8f9'
                  : shotColor,
              arcHeight: sylviaPierce > 0 ? 4 : isMagicShot ? 6 : 10,
              sourceId: 'hero',
              armorPenetration: heroArmorPen,
              isCrit: isHeroCrit || sylviaPrecisionShot,
              isHeroBasicAttack: true,
              pierceRemaining: sylviaPierce > 0 ? 1 + sylviaPierce : undefined,
              bouncesRemaining: hasPrism ? 3 : 0,
              bounceDecay: 0.85,
              hitEnemyIds: sylviaPierce > 0 ? [] : [target.id],
              slowOnHitRatio: sylviaPrecisionShot ? sylviaSlowRatio : undefined,
              slowOnHitDuration: sylviaPrecisionShot ? sylviaSlowDur : undefined,
            });
          }
        }
      }
    } else {
      hero.outOfCombatTimer += dt;
      if (hero.outOfCombatTimer >= 2.5 && hero.hp < hero.maxHp) {
        const baseRegenPerSec = Math.max(
          0,
          computed.hpRegenPerSec - computed.passiveCombatRegenPerSec,
        );
        hero.hp = Math.min(hero.maxHp, hero.hp + baseRegenPerSec * dt);
      }
    }
  }

  private updateSoldiers(dt: number): void {
    for (let i = this.state.soldiers.length - 1; i >= 0; i--) {
      const soldier = this.state.soldiers[i];

      // Temporary reinforcement mercenaries lifecycle
      if (soldier.isTemporary) {
        soldier.remainingLifetime = (soldier.remainingLifetime ?? 0) - dt;
        if (!soldier.isAlive || soldier.remainingLifetime <= 0) {
          this.releaseEnemiesBlockedBy(soldier.id);
          this.state.soldiers.splice(i, 1);
          continue;
        }
      }

      const tower = soldier.isTemporary
        ? null
        : this.state.towers.find((t) => t.id === soldier.towerId) ?? null;

      const rallyCenter = soldier.isTemporary
        ? soldier.rallyAnchor ?? soldier.position
        : tower?.rallyPoint ?? null;
      if (!rallyCenter) continue;

      if (!soldier.isAlive) {
        soldier.respawnTimer -= dt;
        if (soldier.respawnTimer <= 0 && tower) {
          soldier.isAlive = true;
          soldier.hp = soldier.maxHp;
          soldier.position = { ...tower.position };
          soldier.engagedEnemyId = null;
        }
        continue;
      }

      if ((soldier.berserkerTimer ?? 0) > 0) {
        soldier.berserkerTimer = Math.max(0, (soldier.berserkerTimer ?? 0) - dt);
      }

      if ((soldier.poisonTimer ?? 0) > 0) {
        soldier.poisonTimer = Math.max(0, (soldier.poisonTimer ?? 0) - dt);
        if ((soldier.invulnerableTimer ?? 0) <= 0) {
          soldier.hp = Math.max(1, soldier.hp - (soldier.poisonDps ?? 16) * dt);
        }
      }

      if ((soldier.freezeTimer ?? 0) > 0) {
        soldier.freezeTimer = Math.max(0, (soldier.freezeTimer ?? 0) - dt);
        continue;
      }

      // Stationary Guardian Barricade: blocks up to blockCapacity ground enemies without moving or attacking
      if (soldier.isBarricade) {
        const cap = soldier.blockCapacity ?? 5;
        const currentIds = (soldier.blockedEnemyIds ?? []).filter((eid) =>
          this.state.enemies.some((e) => e.id === eid && e.hp > 0 && e.blockedById === soldier.id),
        );
        while (currentIds.length < cap) {
          const candidate = this.state.enemies.find(
            (e) =>
              e.hp > 0 &&
              !e.isFlying &&
              e.blockedById === null &&
              dist(soldier.position, e.position) <= 68 + e.radius,
          );
          if (!candidate) break;
          candidate.blockedById = soldier.id;
          candidate.blockedByKind = 'soldier';
          currentIds.push(candidate.id);
        }
        soldier.blockedEnemyIds = currentIds;
        soldier.engagedEnemyId = currentIds[0] ?? null;
        continue;
      }

      const homePos: Vec2 = {
        x: rallyCenter.x + soldier.homeOffset.x,
        y: rallyCenter.y + soldier.homeOffset.y,
      };

      const towerOcLv = tower?.overclockLevel ?? 0;

      if ((soldier.skillAnimTimer ?? 0) > 0) {
        soldier.skillAnimTimer = Math.max(0, (soldier.skillAnimTimer ?? 0) - dt);
      }

      if (soldier.isPaladin) {
        soldier.healCooldown = Math.max(0, soldier.healCooldown - dt);
        if (soldier.healCooldown <= 0 && soldier.hp < soldier.maxHp * 0.8) {
          const healAmt = Math.round(soldier.maxHp * 0.8);
          soldier.hp = Math.min(soldier.maxHp, soldier.hp + healAmt);
          soldier.healCooldown = Math.max(1.0, 9.0 - Math.floor(towerOcLv / 5));
          soldier.skillAnimKind = 'paladin_heal';
          soldier.skillAnimDuration = 0.68;
          soldier.skillAnimTimer = 0.68;
          this.spawnFloatingText(`+${healAmt}`, soldier.position, '#fef08a');
          this.emitSound('heal');
        }
      }

      if (soldier.isMagicStudent && !soldier.heroCloneId) {
        soldier.slowSkillCooldown = Math.max(0, (soldier.slowSkillCooldown ?? 0) - dt);
        const slowDur = Math.floor(towerOcLv / 5);
        if (soldier.slowSkillCooldown <= 0 && slowDur > 0) {
          const slowRange = soldier.rangedAttackRange > 0 ? soldier.rangedAttackRange : 210;
          const inRange = this.state.enemies.filter(
            (e) => e.hp > 0 && dist(soldier.position, e.position) <= slowRange + e.radius,
          );
          if (inRange.length > 0) {
            const nonSlowed = inRange.filter(
              (e) => !e.statusEffects.some((s) => s.type === 'slow'),
            );
            const slowTarget = (nonSlowed.length > 0 ? nonSlowed : inRange).sort(
              (a, b) => b.distanceTraveled - a.distanceTraveled,
            )[0];
            if (slowTarget) {
              soldier.slowSkillCooldown = 10.0;
              soldier.skillAnimKind = 'magic_slow';
              soldier.skillAnimDuration = 0.56;
              soldier.skillAnimTimer = 0.56;
              this.applyStatusEffect(slowTarget, 'slow', slowDur, 0.5);
              this.spawnVisualEffect({
                kind: 'line_beam',
                position: { ...soldier.position },
                endPosition: { ...slowTarget.position },
                radius: 4,
                color: '#a78bfa',
                duration: 0.24,
              });
              this.spawnFloatingText(`❄️ 감속 ${slowDur}s`, slowTarget.position, '#c4b5fd', {
                fontSize: 13,
              });
              this.emitSound('magic');
            }
          }
        }
      }

      if (soldier.heroCloneId) {
        this.updateHeroCloneSkills(soldier, dt);
      }

      let engaged: EnemyInstance | null = null;
      if (soldier.engagedEnemyId) {
        engaged =
          this.state.enemies.find(
            (e) => e.id === soldier.engagedEnemyId && e.hp > 0 && !e.isFlying,
          ) ?? null;
        if (!engaged) {
          soldier.engagedEnemyId = null;
        } else if (engaged.blockedById === null && dist(soldier.position, engaged.position) <= 32) {
          engaged.blockedById = soldier.id;
          engaged.blockedByKind = 'soldier';
        }
      }

      if (!engaged) {
        const stats = tower
          ? getTowerStats(tower.type, tower.tier, tower.specializationId)
          : null;
        const engageRadius =
          stats?.unitStats?.engageRadius ??
          (soldier.isArcherUnit ? 42 : soldier.isPaladin ? 115 : 90);
        let closest: EnemyInstance | null = null;
        let closestDist = Infinity;
        let fallbackAssist: EnemyInstance | null = null;
        let fallbackDist = Infinity;

        for (const enemy of this.state.enemies) {
          if (enemy.hp <= 0 || enemy.isFlying) continue;
          const dRally = dist(rallyCenter, enemy.position);
          if (dRally > engageRadius) continue;
          if (enemy.blockedById === null) {
            if (dRally < closestDist) {
              closestDist = dRally;
              closest = enemy;
            }
          } else if (!soldier.isArcherUnit && dRally < fallbackDist) {
            fallbackDist = dRally;
            fallbackAssist = enemy;
          }
        }

        const picked = closest ?? fallbackAssist;
        if (picked) {
          if (picked.blockedById === null && dist(soldier.position, picked.position) <= 32) {
            picked.blockedById = soldier.id;
            picked.blockedByKind = 'soldier';
          }
          soldier.engagedEnemyId = picked.id;
          engaged = picked;
        }
      }

      const soldierBerserk = (soldier.berserkerTimer ?? 0) > 0;
      if ((soldier.invulnerableTimer ?? 0) > 0) {
        soldier.invulnerableTimer = Math.max(0, (soldier.invulnerableTimer ?? 0) - dt);
      }
      if ((soldier.divineMightTimer ?? 0) > 0) {
        soldier.divineMightTimer = Math.max(0, (soldier.divineMightTimer ?? 0) - dt);
        if (soldier.divineMightTimer <= 0 && soldier.divineHpBoosted) {
          soldier.divineHpBoosted = false;
          soldier.maxHp = Math.max(1, Math.round(soldier.maxHp / 100));
          soldier.hp = Math.min(soldier.maxHp, Math.max(1, Math.round(soldier.hp / 100)));
        }
      }
      const hasDivineMight = (soldier.divineMightTimer ?? 0) > 0;
      const berserkerCfg = CONSUMABLE_MAP.berserker_elixir?.values;
      const soldierSpeedMult =
        (soldierBerserk ? 1 + (berserkerCfg?.attackSpeedBonus ?? 0.4) : 1.0) *
        (hasDivineMight ? 2.0 : 1.0);
      const baldurDmgBonus = !soldier.isBarricade ? this.getBaldurAuraBonus(soldier.position) : 0;
      const soldierDmgMult =
        (soldierBerserk ? 1 + (berserkerCfg?.damageBonus ?? 0.6) : 1.0) *
        (hasDivineMight ? 10 : 1) *
        (1 + baldurDmgBonus);
      soldier.attackCooldown = Math.max(0, soldier.attackCooldown - dt * soldierSpeedMult);

      if (engaged) {
        soldier.outOfCombatTimer = 0;
        const fightSpot: Vec2 = {
          x: engaged.position.x + 14,
          y: engaged.position.y,
        };
        if (dist(soldier.position, engaged.position) > 22) {
          soldier.position = moveTowards(soldier.position, fightSpot, soldier.moveSpeed * dt);
        }

        if (soldier.attackCooldown <= 0 && dist(soldier.position, engaged.position) <= 28) {
          soldier.attackCooldown = soldier.attackInterval;
          let dmg = Math.round(soldier.damage * soldierDmgMult);
          const isCrit = soldier.critChance > 0 && Math.random() < soldier.critChance;
          if (isCrit) {
            dmg = Math.round(dmg * soldier.critMultiplier);
          }
          this.applyDamageToEnemy(
            engaged,
            dmg,
            soldier.heroCloneMagicDamage || soldier.isMagicStudent ? 'magic' : 'physical',
            soldier.id,
            {
              isCrit,
              fromPos: soldier.position,
              attackStyle: soldier.heroCloneId
                ? HERO_MAP[soldier.heroCloneId].stats.attackStyle
                : soldier.heroCloneMagicDamage || soldier.isMagicStudent
                  ? 'magic'
                  : 'melee',
            },
          );
          if (soldier.isBarbarian) {
            soldier.skillAnimKind = 'barbarian_cleave';
            soldier.skillAnimDuration = 0.34;
            soldier.skillAnimTimer = 0.34;
            const splashRadius = 58;
            const splashRatio = 0.1 + Math.floor(towerOcLv / 5) * 0.1;
            const splashDmg = Math.max(1, Math.round(dmg * splashRatio));
            const splashCenter = { ...engaged.position };
            for (const other of this.state.enemies) {
              if (other.id === engaged.id || other.hp <= 0 || other.isFlying) continue;
              if (dist(splashCenter, other.position) <= splashRadius) {
                this.applyDamageToEnemy(other, splashDmg, 'physical', soldier.id, {
                  isCrit: false,
                  fromPos: soldier.position,
                  attackStyle: 'melee',
                });
              }
            }
            this.spawnParticles(splashCenter, 6, '#fca5a5', 30, 95, 2, 3.8, 0.28, 25);
          }
          if (soldier.heroCloneId) {
            this.grantHeroCloneXp(soldier, HERO_LEVELING_CONFIG.xpPerBasicAttack);
          }
          this.emitJuice({
            type: 'melee_attack',
            attackerId: soldier.id,
            attackerPos: { ...soldier.position },
            targetPos: { ...engaged.position },
            color: soldier.isPaladin
              ? '#fef08a'
              : soldier.isBarbarian
                ? '#fca5a5'
                : soldier.isMagicStudent
                  ? '#c4b5fd'
                  : '#bfdbfe',
            isHero: false,
          });
          this.emitSound(isCrit ? 'crit' : 'slash');
        }
      } else {
        if (dist(soldier.position, homePos) > 2) {
          soldier.position = moveTowards(soldier.position, homePos, soldier.moveSpeed * dt);
        }

        if (soldier.rangedAttackRange > 0 && soldier.attackCooldown <= 0) {
          const isMagicUnit = Boolean(soldier.heroCloneMagicDamage || soldier.isMagicStudent);
          const rangedTarget = findBestTarget(
            soldier.position,
            soldier.rangedAttackRange,
            soldier.canHitAir ? 'both' : 'ground',
            this.state.enemies,
            isMagicUnit ? 'magic' : 'physical',
          );
          if (rangedTarget) {
            soldier.attackCooldown = soldier.isArcherUnit
              ? soldier.attackInterval
              : soldier.isMagicStudent
                ? soldier.attackInterval
                : soldier.attackInterval * 1.15;
            const isCrit =
              soldier.isArcherUnit &&
              soldier.critChance > 0 &&
              Math.random() < soldier.critChance;
            const dmg = Math.round(
              (isCrit ? soldier.rangedDamage * soldier.critMultiplier : soldier.rangedDamage) *
                soldierDmgMult,
            );
            this.spawnProjectile({
              kind: isMagicUnit ? 'bolt' : soldier.isArcherUnit ? 'arrow' : 'axe',
              origin: { ...soldier.position },
              targetPos: { ...rangedTarget.position },
              targetEnemyId: rangedTarget.id,
              speed: soldier.isArcherUnit ? 620 : soldier.isMagicStudent ? 520 : 480,
              damage: dmg,
              damageType: isMagicUnit ? 'magic' : 'physical',
              attackStyle: soldier.heroCloneId
                ? HERO_MAP[soldier.heroCloneId].stats.attackStyle
                : isMagicUnit
                  ? 'magic'
                  : soldier.isArcherUnit
                    ? 'pierce'
                    : 'melee',
              splashRadius: 0,
              color: soldier.heroCloneId
                ? HERO_MAP[soldier.heroCloneId].accentColor
                : soldier.isMagicStudent
                  ? '#c4b5fd'
                  : soldier.isArcherUnit
                    ? '#86efac'
                  : '#fca5a5',
              arcHeight: soldier.heroCloneMagicDamage ? 6 : soldier.isArcherUnit ? 20 : 16,
              sourceId: soldier.id,
              isCrit,
            });
            if (soldier.heroCloneId) {
              this.grantHeroCloneXp(soldier, HERO_LEVELING_CONFIG.xpPerBasicAttack);
            }
            this.emitJuice({
              type: 'ranged_attack',
              attackerId: soldier.id,
              attackerPos: { ...soldier.position },
              targetPos: { ...rangedTarget.position },
              color: soldier.isArcherUnit ? '#4ade80' : '#f87171',
              isMagic: false,
            });
          }
        }

        soldier.outOfCombatTimer += dt;
        if (soldier.outOfCombatTimer >= 3.0 && soldier.hp < soldier.maxHp) {
          soldier.hp = Math.min(soldier.maxHp, soldier.hp + soldier.maxHp * 0.08 * dt);
        }
      }
    }
  }

  private updateHeroCloneSkills(soldier: SoldierInstance, dt: number): void {
    if (!soldier.heroCloneId || !soldier.isAlive) return;
    const cfg = HERO_MAP[soldier.heroCloneId];
    if (!cfg) return;

    if (!soldier.heroCloneSkillCooldowns) {
      soldier.heroCloneSkillCooldowns = [0, 0, 0];
    }
    for (let i = 0; i < 3; i++) {
      if (soldier.heroCloneSkillCooldowns[i] > 0) {
        soldier.heroCloneSkillCooldowns[i] = Math.max(0, soldier.heroCloneSkillCooldowns[i] - dt);
      }
    }

    if (soldier.heroCloneAutoSkillTimer === undefined) {
      soldier.heroCloneAutoSkillTimer = 3.0;
    }
    if (soldier.heroCloneAutoSkillNextSlot === undefined) {
      soldier.heroCloneAutoSkillNextSlot = 1;
    }

    if (!this.state.wave.battleStarted) return;
    soldier.heroCloneAutoSkillTimer = Math.max(0, soldier.heroCloneAutoSkillTimer - dt);
    if (soldier.heroCloneAutoSkillTimer > 0) return;

    const next = soldier.heroCloneAutoSkillNextSlot;
    const order: HeroSkillSlot[] = [
      next,
      ((next % 3) + 1) as HeroSkillSlot,
      (((next + 1) % 3) + 1) as HeroSkillSlot,
    ];

    const lvl = Math.max(1, soldier.heroCloneLevel ?? 1);
    const skillDmgMult =
      (1 + (lvl - 1) * HERO_LEVELING_CONFIG.skillDamagePctPerLevel) *
      this.state.modifiers.heroDamageMult;

    for (const slot of order) {
      if (soldier.heroCloneSkillCooldowns[slot - 1] > 0) continue;
      const sk = cfg.skills[slot - 1];
      if (!sk) continue;

      const autoRange = Math.max(sk.range ?? 0, cfg.stats.attackRange, 160);
      const domain = sk.targetDomain === 'ground' ? 'ground' : 'both';
      const autoTarget =
        findBestTarget(soldier.position, autoRange, domain, this.state.enemies) ??
        (soldier.engagedEnemyId
          ? this.state.enemies.find((e) => e.id === soldier.engagedEnemyId && e.hp > 0) ?? null
          : null);
      if (!autoTarget) continue;

      const targetPos = this.clampToRange(soldier.position, autoTarget.position, Math.max(sk.range, 160));
      let executed = false;

      if (sk.id === 'shield_slam') {
        const radius = sk.radius ?? 105;
        const dmg = Math.round((sk.damage ?? 140) * skillDmgMult);
        for (const e of this.state.enemies) {
          if (e.hp <= 0 || e.isFlying) continue;
          if (dist(soldier.position, e.position) <= radius + e.radius) {
            this.applyDamageToEnemy(e, dmg, 'physical', soldier.id, { fromPos: soldier.position });
            if (e.hp > 0) this.applyStatusEffect(e, 'stun', sk.duration ?? 3, 1);
          }
        }
        this.spawnVisualEffect({ kind: 'ring', position: { ...soldier.position }, radius, color: '#facc15', duration: 0.45 });
        this.emitSound('explosion');
        executed = true;
      } else if (sk.id === 'unyielding_shout') {
        const radius = sk.radius ?? 145;
        const dmg = Math.round((sk.damage ?? 90) * skillDmgMult);
        for (const e of this.state.enemies) {
          if (e.hp <= 0 || e.isFlying) continue;
          if (dist(soldier.position, e.position) <= radius + e.radius) {
            this.applyDamageToEnemy(e, dmg, 'physical', soldier.id, { fromPos: soldier.position });
            if (e.hp > 0) this.applyStatusEffect(e, 'slow', 2.5, 0.4);
          }
        }
        soldier.hp = Math.min(soldier.maxHp, soldier.hp + Math.round(soldier.maxHp * 0.2));
        this.spawnVisualEffect({ kind: 'horn_wave', position: { ...soldier.position }, radius, color: '#fde047', duration: 0.5 });
        this.emitSound('horn');
        executed = true;
      } else if (sk.id === 'sacred_bastion') {
        const radius = sk.radius ?? 180;
        const dmg = Math.round((sk.damage ?? 205) * skillDmgMult);
        for (const e of this.state.enemies) {
          if (e.hp <= 0) continue;
          if (dist(soldier.position, e.position) <= radius + e.radius) {
            this.applyDamageToEnemy(e, dmg, 'true', soldier.id, { fromPos: soldier.position });
            if (e.hp > 0) this.applyStatusEffect(e, 'slow', 2.5, 0.5);
          }
        }
        for (const ally of this.state.soldiers) {
          if (ally.isAlive && dist(soldier.position, ally.position) <= radius) {
            ally.hp = Math.min(ally.maxHp, ally.hp + Math.round(ally.maxHp * 0.6));
          }
        }
        this.spawnVisualEffect({ kind: 'horn_wave', position: { ...soldier.position }, radius, color: '#fef08a', duration: 0.55 });
        this.emitSound('heal');
        executed = true;
      } else if (sk.id === 'arrow_rain') {
        const dur = sk.duration ?? 3.5;
        const radius = sk.radius ?? 115;
        this.state.zones.push({
          id: this.nextId('zone'),
          kind: 'arrow_rain',
          position: targetPos,
          radius,
          remaining: dur,
          duration: dur,
          tickTimer: 0,
          tickInterval: 0.5,
          damagePerTick: Math.round((sk.damage ?? 72) * skillDmgMult * 0.5),
          damageType: 'physical',
          attackStyle: 'pierce',
          slowRatio: 0.35,
          sourceId: soldier.id,
        });
        this.emitSound('arrow');
        executed = true;
      } else if (sk.id === 'piercing_shot') {
        const dmg = Math.round((sk.damage ?? 195) * skillDmgMult);
        this.spawnProjectile({
          kind: 'arrow',
          origin: { ...soldier.position },
          targetPos: { ...autoTarget.position },
          targetEnemyId: autoTarget.id,
          speed: 950,
          damage: dmg,
          damageType: 'physical',
          attackStyle: 'pierce',
          splashRadius: 0,
          color: '#86efac',
          arcHeight: 4,
          sourceId: soldier.id,
          isCrit: true,
        });
        this.emitSound('arrow');
        executed = true;
      } else if (sk.id === 'tempest_volley') {
        const dmg = Math.round((sk.damage ?? 145) * skillDmgMult);
        const targets = this.state.enemies
          .filter((e) => e.hp > 0 && dist(soldier.position, e.position) <= 260)
          .slice(0, 8);
        for (const t of targets) {
          this.spawnProjectile({
            kind: 'arrow',
            origin: { ...soldier.position },
            targetPos: { ...t.position },
            targetEnemyId: t.id,
            speed: 780,
            damage: dmg,
            damageType: 'physical',
            attackStyle: 'pierce',
            splashRadius: 0,
            color: '#4ade80',
            arcHeight: 24,
            sourceId: soldier.id,
          });
        }
        this.emitSound('arrow');
        executed = targets.length > 0;
      } else if (sk.id === 'razor_leaf_storm') {
        const radius = sk.radius ?? 105;
        const dmg = Math.round((sk.damage ?? 145) * skillDmgMult);
        for (const e of this.state.enemies) {
          if (e.hp <= 0) continue;
          if (dist(targetPos, e.position) <= radius + e.radius) {
            this.applyDamageToEnemy(e, dmg, 'magic', soldier.id, { fromPos: soldier.position });
          }
        }
        this.state.zones.push({
          id: this.nextId('zone'),
          kind: 'vines',
          position: targetPos,
          radius,
          remaining: sk.duration ?? 3,
          duration: sk.duration ?? 3,
          tickTimer: 0,
          tickInterval: 0.5,
          damagePerTick: Math.round(45 * skillDmgMult * 0.5),
          damageType: 'magic',
          attackStyle: 'magic',
          slowRatio: 0.4,
          sourceId: soldier.id,
        });
        this.emitSound('magic');
        executed = true;
      } else if (sk.id === 'bramble_wall') {
        const wallStart = { x: targetPos.x - 42, y: targetPos.y - 24 };
        const wallEnd = { x: targetPos.x + 42, y: targetPos.y + 24 };
        this.state.zones.push({
          id: this.nextId('zone'),
          kind: 'bramble_wall',
          position: targetPos,
          radius: sk.radius ?? 62,
          wallStart,
          wallEnd,
          wallHalfThickness: 18,
          remaining: sk.duration ?? 5,
          duration: sk.duration ?? 5,
          tickTimer: 0,
          tickInterval: 0.5,
          damagePerTick: Math.round((sk.damage ?? 85) * skillDmgMult * 0.5),
          damageType: 'magic',
          attackStyle: 'magic',
          slowRatio: 0.5,
          sourceId: soldier.id,
        });
        this.emitSound('magic');
        executed = true;
      } else if (sk.id === 'carnivorous_bloom') {
        const radius = sk.radius ?? 125;
        const dmg = Math.round((sk.damage ?? 260) * skillDmgMult);
        for (const e of this.state.enemies) {
          if (e.hp <= 0) continue;
          if (dist(targetPos, e.position) <= radius + e.radius) {
            this.applyDamageToEnemy(e, dmg, 'magic', soldier.id, { fromPos: soldier.position });
            if (e.hp > 0) {
              this.applyStatusEffect(e, 'stun', 2.0, 1);
              this.applyStatusEffect(e, 'poison', 3.0, Math.round(35 * skillDmgMult));
            }
          }
        }
        this.spawnVisualEffect({ kind: 'ring', position: targetPos, radius, color: '#4ade80', duration: 0.5 });
        this.emitSound('magic');
        executed = true;
      } else if (sk.id === 'dark_magic_attack') {
        const radius = sk.radius ?? 105;
        const dmg = Math.round((sk.damage ?? 165) * skillDmgMult);
        for (const e of this.state.enemies) {
          if (e.hp <= 0) continue;
          if (dist(targetPos, e.position) <= radius + e.radius) {
            this.applyDamageToEnemy(e, dmg, 'magic', soldier.id, { fromPos: soldier.position });
            if (e.hp > 0) {
              this.applyStatusEffect(e, 'slow', 2.5, 0.45);
              this.applyStatusEffect(e, 'mr_shred', 3.0, 0.2);
            }
          }
        }
        this.spawnVisualEffect({ kind: 'ring', position: targetPos, radius, color: '#a855f7', duration: 0.45 });
        this.emitSound('magic');
        executed = true;
      } else if (sk.id === 'shadow_binding_circle') {
        const dur = sk.duration ?? 3.5;
        this.state.zones.push({
          id: this.nextId('zone'),
          kind: 'shadow_bind_zone',
          position: targetPos,
          radius: sk.radius ?? 115,
          remaining: dur,
          duration: dur,
          tickTimer: 0,
          tickInterval: 0.5,
          damagePerTick: Math.round((sk.damage ?? 40) * skillDmgMult * 0.5),
          damageType: 'magic',
          attackStyle: 'magic',
          slowRatio: 0.6,
          sourceId: soldier.id,
        });
        this.emitSound('magic');
        executed = true;
      } else if (sk.id === 'dimension_obliterate') {
        const radius = sk.radius ?? 115;
        const dmg = Math.round((sk.damage ?? 320) * skillDmgMult);
        for (const e of this.state.enemies) {
          if (e.hp <= 0) continue;
          if (dist(targetPos, e.position) <= radius + e.radius) {
            this.applyDamageToEnemy(e, dmg, 'magic', soldier.id, { fromPos: soldier.position });
            if (e.hp > 0) this.applyStatusEffect(e, 'stun', 2.0, 1);
          }
        }
        this.spawnVisualEffect({ kind: 'explosion', position: targetPos, radius, color: '#9333ea', duration: 0.55 });
        this.emitSound('magic');
        executed = true;
      } else if (sk.id === 'acid_flask') {
        const radius = sk.radius ?? 105;
        const dmg = Math.round((sk.damage ?? 135) * skillDmgMult);
        for (const e of this.state.enemies) {
          if (e.hp <= 0) continue;
          if (dist(targetPos, e.position) <= radius + e.radius) {
            this.applyDamageToEnemy(e, dmg, 'magic', soldier.id, {
              fromPos: soldier.position,
              attackStyle: 'chemical',
            });
            if (e.hp > 0) this.applyStatusEffect(e, 'armor_shred', 4.0, 0.35);
          }
        }
        this.state.zones.push({
          id: this.nextId('zone'),
          kind: 'crystal_zone',
          position: targetPos,
          radius,
          remaining: sk.duration ?? 4,
          duration: sk.duration ?? 4,
          tickTimer: 0,
          tickInterval: 0.5,
          damagePerTick: Math.round(35 * skillDmgMult * 0.5),
          damageType: 'magic',
          attackStyle: 'chemical',
          slowRatio: 0.3,
          sourceId: soldier.id,
        });
        this.emitSound('magic');
        executed = true;
      } else if (sk.id === 'vitality_elixir') {
        const radius = sk.radius ?? 190;
        for (const ally of this.state.soldiers) {
          if (ally.isAlive) {
            ally.hp = Math.min(ally.maxHp, ally.hp + Math.round(ally.maxHp * 0.8));
          }
        }
        this.spawnVisualEffect({ kind: 'ring', position: { ...soldier.position }, radius, color: '#4ade80', duration: 0.48 });
        this.emitSound('heal');
        executed = true;
      } else if (sk.id === 'transmutation_nova') {
        const radius = sk.radius ?? 135;
        const dmg = Math.round((sk.damage ?? 240) * skillDmgMult);
        let frogs = 0;
        for (const e of this.state.enemies) {
          if (e.hp <= 0 || e.isFlying) continue;
          if (dist(targetPos, e.position) <= radius + e.radius) {
            if (e.archetype !== 'boss' && !e.isFrog && frogs < 5) {
              e.isFrog = true;
              e.maxHp = 50;
              e.hp = 50;
              e.armor = 0;
              e.magicResist = 0;
              e.damage = 0;
              e.moveSpeed = Math.min(e.moveSpeed, 48);
              frogs++;
              this.spawnVisualEffect({ kind: 'frog_transform', position: { ...e.position }, radius: 36, color: '#4ade80', duration: 0.72 });
            } else {
              this.applyDamageToEnemy(e, dmg, 'magic', soldier.id, {
                fromPos: soldier.position,
                attackStyle: 'chemical',
              });
            }
          }
        }
        this.spawnVisualEffect({ kind: 'transmutation_blast', position: targetPos, radius, color: '#facc15', duration: 1.35 });
        this.emitSound('magic');
        executed = true;
      }

      if (executed) {
        soldier.heroCloneSkillCooldowns[slot - 1] = sk.cooldown;
        soldier.heroCloneAutoSkillTimer = 12;
        soldier.heroCloneAutoSkillNextSlot = ((slot % 3) + 1) as 1 | 2 | 3;
        this.spawnFloatingText(
          `✨ ${soldier.heroCloneName ?? cfg.name}: ${sk.name}`,
          { x: soldier.position.x, y: soldier.position.y - 26 },
          cfg.accentColor,
          { fontSize: 12, scalePop: true },
        );
        break;
      }
    }
  }

  private updateTowers(dt: number): void {
    const hornSpeedBonus =
      this.state.modifiers.goldenHornTimer > 0
        ? 1 + (CONSUMABLE_MAP.golden_horn?.values.attackSpeedBonus ?? 0.5)
        : 1.0;
    const speedMult =
      this.state.modifiers.towerAttackSpeedMult *
      hornSpeedBonus *
      this.getEquippedTowerAttackSpeedMult();

    for (const tower of this.state.towers) {
      if ((tower.rangeDebuffTimer ?? 0) > 0) {
        tower.rangeDebuffTimer = Math.max(0, (tower.rangeDebuffTimer ?? 0) - dt);
      }
      if ((tower.speedDebuffTimer ?? 0) > 0) {
        tower.speedDebuffTimer = Math.max(0, (tower.speedDebuffTimer ?? 0) - dt);
      }
      if (tower.stunTimer > 0) {
        tower.stunTimer = Math.max(0, tower.stunTimer - dt);
        continue;
      }
      if (tower.type === 'barracks') continue;

      const stats = getTowerStats(tower.type, tower.tier, tower.specializationId);
      const effectiveDamage = this.getEffectiveTowerDamage(tower);
      const effectiveRange = this.getEffectiveTowerRange(tower);
      const effectiveSplash = this.getEffectiveTowerSplash(tower);

      let chronoHasteBonus = 0;
      for (const other of this.state.towers) {
        if (other.specializationId !== 'chronomancer' || other.stunTimer > 0) continue;
        if (dist(tower.position, other.position) <= 145) {
          const b = Math.min(0.35, 0.15 + Math.floor(other.overclockLevel / 5) * 0.04);
          if (b > chronoHasteBonus) chronoHasteBonus = b;
        }
      }

      const speedDebuffMult =
        (tower.speedDebuffTimer ?? 0) > 0 ? Math.max(0.25, tower.speedDebuffMult ?? 1) : 1;

      tower.attackCooldown = Math.max(
        0,
        tower.attackCooldown -
          dt * speedMult * speedDebuffMult * (1 + chronoHasteBonus) * this.getHeroSynergyMultiplier(tower),
      );
      tower.specialCooldown = Math.max(
        0,
        tower.specialCooldown - dt * (tower.specializationId === 'big_bertha' ? speedMult : 1),
      );
      tower.ultimateCooldown = Math.max(0, (tower.ultimateCooldown ?? 0) - dt * speedMult);

      const ocLv = tower.overclockLevel;

      // Big Bertha Lv.25+: Tactical Nuclear Missile (24s CD, Range 400, 1M/200k/100k tiered DMG, 10s 5%/2s fallout!)
      if (tower.specializationId === 'big_bertha' && ocLv >= 25 && tower.ultimateCooldown <= 0) {
        const nukeTarget = this.state.enemies
          .filter((e) => e.hp > 0)
          .sort(
            (a, b) =>
              b.distanceTraveled / Math.max(1, b.totalPathLength) -
              a.distanceTraveled / Math.max(1, a.totalPathLength),
          )[0];
        if (nukeTarget) {
          tower.ultimateCooldown = 24.0;
          this.spawnProjectile({
            kind: 'nuke_missile',
            origin: { x: tower.position.x, y: tower.position.y - 24 },
            targetPos: { ...nukeTarget.position },
            targetEnemyId: nukeTarget.id,
            speed: 380,
            damage: 1000000,
            damageType: 'true',
            splashRadius: 400,
            color: '#facc15',
            arcHeight: 165,
            sourceId: tower.id,
          });
          this.spawnFloatingText('☢️ 핵 미사일 발사!', tower.position, '#fef08a', {
            fontSize: 15,
            scalePop: true,
          });
          this.emitSound('explosion');
        }
      }

      // Tesla Lv.25+: Global EMP Pulse (16s CD, Range 400, 5000 Magic DMG + 3s Stun!)
      if (tower.specializationId === 'tesla' && ocLv >= 25 && tower.ultimateCooldown <= 0) {
        const empRadius = 400;
        const empTargets = this.state.enemies.filter(
          (e) => e.hp > 0 && dist(tower.position, e.position) <= empRadius + e.radius,
        );
        if (empTargets.length > 0) {
          tower.ultimateCooldown = 16.0;
          for (const enemy of empTargets) {
            this.applyDamageToEnemy(enemy, 5000, 'magic', tower.id, {
              fromPos: tower.position,
              isCrit: true,
              labelPrefix: '⚡EMP',
              attackStyle: 'elemental',
            });
            if (enemy.hp > 0) {
              this.applyStatusEffect(enemy, 'stun', 3.0, 1);
            }
          }
          this.spawnVisualEffect({
            kind: 'emp_pulse',
            position: { ...tower.position },
            radius: empRadius,
            color: '#38bdf8',
            duration: 0.95,
          });
          this.spawnParticles(tower.position, 28, '#bae6fd', 75, 240, 3.0, 6.2, 0.6, -20);
          this.spawnFloatingText(
            `⚡ EMP 발사! (${empTargets.length}명 3초 기절)`,
            tower.position,
            '#7dd3fc',
            { fontSize: 16, scalePop: true },
          );
          this.triggerScreenShake(10, 0.35, 0.02, tower.position);
          this.emitSound('lightning');
        }
      }

      // Musketeer Lv.25+: Depleted Uranium Armor-Piercing Shell (14s CD, up to 5 pierce, instakill / 10% boss HP)
      if (tower.specializationId === 'musketeers' && ocLv >= 25 && tower.ultimateCooldown <= 0) {
        const duTarget = findBestTarget(
          tower.position,
          effectiveRange,
          'both',
          this.state.enemies,
          stats.damageType,
        );
        if (duTarget) {
          tower.ultimateCooldown = 14.0;
          const origin = { x: tower.position.x, y: tower.position.y - 36 };
          const dx = duTarget.position.x - origin.x;
          const dy = duTarget.position.y - origin.y;
          const len = Math.hypot(dx, dy) || 1;
          const lineLen = Math.max(len + 260, effectiveRange + 360);
          const endPos: Vec2 = {
            x: origin.x + (dx / len) * lineLen,
            y: origin.y + (dy / len) * lineLen,
          };
          const vdy = duTarget.position.y + (duTarget.isFlying ? -39 : -15) - origin.y;
          const vLen = Math.hypot(dx, vdy) || 1;
          const visualEndPos: Vec2 = {
            x: origin.x + (dx / vLen) * lineLen,
            y: origin.y + (vdy / vLen) * lineLen,
          };

          this.spawnProjectile({
            kind: 'du_bullet',
            origin,
            targetPos: endPos,
            visualTargetPos: visualEndPos,
            targetEnemyId: null,
            speed: 1350,
            damage: 0,
            damageType: 'true',
            attackStyle: stats.attackStyle,
            splashRadius: 0,
            color: '#84cc16',
            arcHeight: 0,
            sourceId: tower.id,
            armorPenetration: 1.0,
            isCrit: true,
            pierceRemaining: 5,
            hitEnemyIds: [],
          });

          this.spawnParticles(origin, 10, '#bef264', 55, 165, 2.2, 4.5, 0.24, -15);
          this.spawnFloatingText('☢️ 열화우라늄탄 발사!', tower.position, '#bef264', {
            fontSize: 15,
            scalePop: true,
          });
          this.emitJuice({
            type: 'tower_fire',
            towerId: tower.id,
            towerPos: { ...tower.position },
            targetPos: { ...duTarget.position },
            isHeavy: true,
          });
          this.emitSound('crit');
        }
      }

      // Hwacha (id: catapult) Lv.25+: Thousand Arrows Volley (14s CD, 18 steel-tipped piercing arrows in wide fan!)
      if (tower.specializationId === 'catapult' && ocLv >= 25 && tower.ultimateCooldown <= 0) {
        const volleyTarget = findBestTarget(
          tower.position,
          effectiveRange,
          'both',
          this.state.enemies,
          stats.damageType,
        );
        if (volleyTarget) {
          tower.ultimateCooldown = 14.0;
          const origin = { x: tower.position.x, y: tower.position.y - 26 };
          const baseAngle = Math.atan2(
            volleyTarget.position.y - origin.y,
            volleyTarget.position.x - origin.x,
          );
          const arrowCount = 18;
          const halfSpread = (34 * Math.PI) / 180;
          const lineLen = effectiveRange + 140;
          const arrowDmg = Math.round(effectiveDamage * 1.8);
          for (let i = 0; i < arrowCount; i++) {
            const frac = arrowCount > 1 ? i / (arrowCount - 1) - 0.5 : 0;
            const ang = baseAngle + frac * 2 * halfSpread;
            const endPos: Vec2 = {
              x: origin.x + Math.cos(ang) * lineLen,
              y: origin.y + Math.sin(ang) * lineLen,
            };
            this.spawnProjectile({
              kind: 'arrow',
              origin,
              targetPos: endPos,
              visualTargetPos: { x: endPos.x, y: endPos.y - 12 },
              targetEnemyId: null,
              speed: 960,
              damage: arrowDmg,
              damageType: 'physical',
              attackStyle: 'pierce',
              splashRadius: 0,
              color: '#fde047',
              arcHeight: 0,
              sourceId: tower.id,
              armorPenetration: 0.45,
              isCrit: true,
              pierceRemaining: 5,
              hitEnemyIds: [],
            });
          }
          this.spawnParticles(origin, 14, '#fef08a', 65, 190, 2.2, 4.4, 0.38, -20);
          this.spawnFloatingText('🏹 만천화우!', tower.position, '#fde047', {
            fontSize: 16,
            scalePop: true,
          });
          this.emitSound('skill');
        }
      }

      // Chronomancer Lv.25+: Global Time Stop (20s CD, 2.2s stun / 1.1s on bosses)
      if (tower.specializationId === 'chronomancer' && ocLv >= 25 && tower.ultimateCooldown <= 0) {
        const alive = this.state.enemies.filter((e) => e.hp > 0);
        if (alive.length > 0) {
          tower.ultimateCooldown = 20.0;
          for (const enemy of alive) {
            const dur = enemy.archetype === 'boss' ? 1.1 : 2.2;
            this.applyStatusEffect(enemy, 'stun', dur, 1);
            this.spawnParticles(enemy.position, 4, '#67e8f9', 20, 75, 2.0, 3.8, 0.45, -15);
          }
          this.spawnParticles(tower.position, 24, '#22d3ee', 65, 220, 2.6, 5.2, 0.65, -25);
          this.spawnFloatingText(
            `⏳ 전역 시간 정지! (${alive.length}명 정지)`,
            tower.position,
            '#a5f3fc',
            { fontSize: 16, scalePop: true },
          );
          this.emitSound('magic');
        }
      }

      // Inferno Tower Lv.25+: Overheat Nova (14s CD, 210px radius, 3.5x DMG + burn + 50% armor/mr shred)
      if (tower.specializationId === 'inferno_tower' && ocLv >= 25 && tower.ultimateCooldown <= 0) {
        const novaRadius = 210;
        const novaTargets = this.state.enemies.filter(
          (e) => e.hp > 0 && !e.isFlying && dist(tower.position, e.position) <= novaRadius + e.radius,
        );
        if (novaTargets.length > 0) {
          tower.ultimateCooldown = 14.0;
          const novaDmg = Math.round(effectiveDamage * 3.5);
          for (const enemy of novaTargets) {
            this.applyDamageToEnemy(enemy, novaDmg, 'magic', tower.id, {
              fromPos: tower.position,
              isCrit: true,
              labelPrefix: '🔥과열노바',
              attackStyle: 'elemental',
            });
            if (enemy.hp > 0) {
              this.applyStatusEffect(enemy, 'burn', 4.5, Math.max(25, Math.round(effectiveDamage * 0.6)));
              this.applyStatusEffect(enemy, 'armor_shred', 5.0, 0.5);
              this.applyStatusEffect(enemy, 'mr_shred', 5.0, 0.5);
            }
          }
          this.spawnVisualEffect({
            kind: 'fire_wave',
            position: { ...tower.position },
            radius: novaRadius,
            color: '#f97316',
            duration: 0.72,
          });
          this.spawnParticles(tower.position, 26, '#fb923c', 75, 230, 3.0, 6.0, 0.55, -35);
          this.spawnFloatingText(
            `🔥 과열 노바! (${novaTargets.length}명 방/마저 -50%)`,
            tower.position,
            '#fed7aa',
            { fontSize: 16, scalePop: true },
          );
          this.triggerScreenShake(9, 0.3, 0.02, tower.position);
          this.emitSound('explosion');
        }
      }

      // Big Bertha: Ground cannon (attackCooldown = 2.4s) & Unlimited-Range Anti-Air Missiles (specialCooldown = 6.0s) execute independently!
      let target: EnemyInstance | null = null;
      if (tower.specializationId === 'big_bertha') {
        target = findBestTarget(
          tower.position,
          effectiveRange,
          'ground',
          this.state.enemies,
          stats.damageType,
        );
        const flyers = this.state.enemies
          .filter((e) => e.hp > 0 && e.isFlying)
          .sort(
            (a, b) =>
              b.distanceTraveled / Math.max(1, b.totalPathLength) -
              a.distanceTraveled / Math.max(1, a.totalPathLength),
          );
        tower.targetEnemyId = target ? target.id : (flyers[0]?.id ?? null);

        if (tower.specialCooldown <= 0 && flyers.length > 0) {
          tower.specialCooldown = stats.attackInterval / 0.4; // Independent 6.0s air interval
          const maxMissiles = 1 + Math.floor(ocLv / 5);
          const actualCount = maxMissiles;
          const missileDmg = Math.round(effectiveDamage * 0.5);
          const missileSplash = Math.round(effectiveSplash * 0.75);

          for (let m = 0; m < actualCount; m++) {
            const mTarget = flyers[m % flyers.length];
            const spreadOff = (m - (actualCount - 1) / 2) * 14;
            this.spawnProjectile({
              kind: 'missile',
              origin: { x: tower.position.x + spreadOff, y: tower.position.y - 26 },
              targetPos: { ...mTarget.position },
              targetEnemyId: mTarget.id,
              visualTargetYOffset: -39,
              speed: 520,
              damage: missileDmg,
              damageType: stats.damageType,
              attackStyle: stats.attackStyle,
              splashRadius: missileSplash,
              color: '#fb923c',
              arcHeight: 110 + m * 14,
              sourceId: tower.id,
            });
          }
          this.emitJuice({
            type: 'tower_fire',
            towerId: tower.id,
            towerPos: { ...tower.position },
            targetPos: { ...flyers[0].position },
            isHeavy: true,
          });
          this.emitSound('explosion');
        }
      } else {
        target = findBestTarget(
          tower.position,
          effectiveRange,
          stats.targetDomain,
          this.state.enemies,
          stats.damageType,
        );
        tower.targetEnemyId = target ? target.id : null;
      }

      // Ranger T4-A special: Wrath of the Forest (AoE Vine Root every 14s; duration scales with Overclock!)
      if (tower.specializationId === 'rangers' && tower.specialCooldown <= 0) {
        const vineTarget = findBestTarget(
          tower.position,
          effectiveRange,
          'ground',
          this.state.enemies,
          stats.damageType,
        );
        if (vineTarget) {
          tower.specialCooldown = 14.0;
          const vineRadius = 88; // -20% from 110
          const vineDuration = 2.5 + ocLv * 0.9;
          const tickDamage = Math.round(effectiveDamage * 0.65);

          this.state.zones.push({
            id: this.nextId('zone'),
            kind: 'vines',
            position: { ...vineTarget.position },
            radius: vineRadius,
            remaining: vineDuration,
            duration: vineDuration,
            tickTimer: 0,
            tickInterval: 0.5,
            damagePerTick: tickDamage,
            damageType: 'physical',
            attackStyle: 'pierce',
            slowRatio: 0.5,
            sourceId: tower.id,
          });

          this.spawnVisualEffect({
            kind: 'vines',
            position: { ...vineTarget.position },
            sourcePos: { x: tower.position.x, y: tower.position.y - 6 },
            radius: vineRadius,
            color: '#10b981',
            duration: vineDuration,
          });
          this.spawnParticles(vineTarget.position, 22, '#4ade80', 45, 165, 3, 5.8, 0.75, 45);
          this.spawnParticles(vineTarget.position, 12, '#bef264', 35, 120, 2.2, 4.2, 0.9, -25);
          this.spawnFloatingText(
            `🌿 덩굴 지대 생성 ${vineDuration.toFixed(1)}s!`,
            vineTarget.position,
            '#6ee7b7',
            { fontSize: 15, scalePop: true },
          );
        }
      }

      // Arcane Wizard T4-A special: Arcane Teleport (count = 2 + floor(overclockLevel / 5), excludes bosses)
      if (tower.specializationId === 'arcane_wizard' && tower.specialCooldown <= 0 && target) {
        const maxTeleport = 2 + Math.floor(ocLv / 5);
        const teleportTargets = this.state.enemies
          .filter(
            (e) =>
              e.hp > 0 &&
              e.archetype !== 'boss' &&
              dist(tower.position, e.position) <= effectiveRange + e.radius,
          )
          .sort((a, b) => b.distanceTraveled - a.distanceTraveled)
          .slice(0, maxTeleport);

        if (teleportTargets.length > 0) {
          tower.specialCooldown = 14.0;
          for (const tpEnemy of teleportTargets) {
            const oldPos = { ...tpEnemy.position };
            const pushBack = 330;
            tpEnemy.distanceTraveled = Math.max(0, tpEnemy.distanceTraveled - pushBack);
            tpEnemy.position = this.pathSystem.samplePosition(
              tpEnemy.pathId,
              tpEnemy.distanceTraveled,
            );

            if (tpEnemy.blockedById) {
              if (tpEnemy.blockedByKind === 'soldier') {
                const s = this.state.soldiers.find((sol) => sol.id === tpEnemy.blockedById);
                if (s && s.engagedEnemyId === tpEnemy.id) s.engagedEnemyId = null;
              } else if (tpEnemy.blockedByKind === 'hero' && this.state.hero) {
                this.state.hero.engagedEnemyIds = this.state.hero.engagedEnemyIds.filter(
                  (id) => id !== tpEnemy.id,
                );
              }
              tpEnemy.blockedById = null;
              tpEnemy.blockedByKind = null;
            }

            this.spawnVisualEffect({
              kind: 'teleport',
              position: oldPos,
              radius: 34,
              color: '#e879f9',
              duration: 0.5,
            });
            this.spawnVisualEffect({
              kind: 'teleport',
              position: { ...tpEnemy.position },
              radius: 34,
              color: '#c026d3',
              duration: 0.5,
            });
          }
          this.spawnFloatingText(
            `🌀 차원 추방! (${teleportTargets.length}명)`,
            teleportTargets[0].position,
            '#f5d0fe',
          );
          this.emitSound('teleport');
        }
      }

      // Tesla T4-B Overclock 2+ Passive Electromagnetic Field (radius 100+, 2.0s interval, dmg 10+ scaling!)
      if (tower.specializationId === 'tesla' && ocLv >= 2 && tower.specialCooldown <= 0) {
        const fieldRadius = 100 + (ocLv - 2) * 10;
        const fieldDmg = Math.round(
          10 *
            (1 + (ocLv - 2) * 0.9) *
            this.state.modifiers.towerDamageMult *
            this.getEquippedTowerDamageMult(),
        );
        let zapped = 0;
        for (const enemy of this.state.enemies) {
          if (enemy.hp <= 0) continue;
          if (dist(tower.position, enemy.position) <= fieldRadius + enemy.radius) {
            this.applyDamageToEnemy(enemy, fieldDmg, 'magic', tower.id, {
              attackStyle: 'elemental',
            });
            zapped++;
          }
        }
        if (zapped > 0) {
          tower.specialCooldown = 2.0;
          this.spawnVisualEffect({
            kind: 'ring',
            position: { ...tower.position },
            radius: fieldRadius,
            color: '#38bdf8',
            duration: 0.42,
          });
          this.spawnParticles(tower.position, 10, '#7dd3fc', 50, 140, 2, 4, 0.35, 20);
        }
      }

      // Chronomancer T4-C: Gravity Well (12s CD, pulls enemies inward + 50% slow)
      if (tower.specializationId === 'chronomancer' && target && tower.specialCooldown <= 0) {
        tower.specialCooldown = 12.0;
        const dur = 2.0 + Math.floor(ocLv / 5) * 0.3;
        this.state.zones.push({
          id: this.nextId('zone'),
          kind: 'gravity_well_zone',
          position: { ...target.position },
          radius: 120,
          remaining: dur,
          duration: dur,
          tickTimer: 0.25,
          tickInterval: 0.35,
          damagePerTick: Math.max(8, Math.round(effectiveDamage * 0.25)),
          damageType: 'magic',
          attackStyle: 'magic',
          slowRatio: 0.5,
          sourceId: tower.id,
        });
        this.spawnParticles(target.position, 16, '#22d3ee', 40, 130, 2.2, 4.4, 0.5, -20);
        this.emitSound('magic');
      }

      // Inferno Tower T4-C: Napalm Field (10s CD, 4.5s burning oil pool + 30% slow)
      if (tower.specializationId === 'inferno_tower' && target && tower.specialCooldown <= 0) {
        tower.specialCooldown = 10.0;
        this.state.zones.push({
          id: this.nextId('zone'),
          kind: 'napalm_zone',
          position: { ...target.position },
          radius: 95,
          remaining: 4.5,
          duration: 4.5,
          tickTimer: 0.3,
          tickInterval: 0.45,
          damagePerTick: Math.max(12, Math.round(effectiveDamage * 0.55)),
          damageType: 'magic',
          attackStyle: 'elemental',
          slowRatio: 0.3,
          sourceId: tower.id,
        });
        this.spawnParticles(target.position, 18, '#fb923c', 45, 145, 2.4, 4.8, 0.55, -25);
        this.emitSound('explosion');
      }

      if (!target || tower.attackCooldown > 0) continue;

      tower.attackCooldown = stats.attackInterval;

      if (tower.specializationId === 'tesla') {
        const chainLimit = Math.min(20, (stats.chainTargets ?? 5) + ocLv * 2);
        const stunChance = Math.min(1, 0.1 + Math.floor(ocLv / 5) * 0.03);
        const chainRadius = Math.round(135 * this.state.modifiers.artillerySplashMult);
        const chain = findChainTargets(
          target,
          chainLimit,
          chainRadius,
          'both',
          this.state.enemies,
        );
        const points: Vec2[] = [{ ...tower.position }];
        for (let i = 0; i < chain.length; i++) {
          const hitEnemy = chain[i];
          points.push({ ...hitEnemy.position });
          const falloff = Math.pow(0.92, i);
          this.applyDamageToEnemy(
            hitEnemy,
            Math.round(effectiveDamage * falloff),
            'magic',
            tower.id,
            { attackStyle: 'elemental' },
          );
          if (hitEnemy.hp > 0 && Math.random() < stunChance) {
            this.applyStatusEffect(hitEnemy, 'stun', 1.0, 1);
          }
        }
        this.spawnVisualEffect({
          kind: 'lightning_chain',
          position: { ...tower.position },
          points,
          radius: 0,
          color: '#38bdf8',
          duration: 0.28,
        });
        this.emitJuice({
          type: 'tower_fire',
          towerId: tower.id,
          towerPos: { ...tower.position },
          targetPos: { ...target.position },
          isHeavy: false,
        });
        this.emitSound('lightning');
        continue;
      }

      // Musketeer T4-B: High-velocity piercing rifle bullet (Headshot +2%/OC up to 50% + Pierce +1 per 3 OC up to 10!)
      if (tower.specializationId === 'musketeers') {
        const headshotChance = Math.min(0.5, 0.2 + ocLv * 0.02);
        const maxPierce = Math.min(10, 2 + Math.floor(ocLv / 3));
        const isHeadshot = Math.random() < headshotChance;
        const shotDmg = isHeadshot ? Math.round(effectiveDamage * 2.2) : effectiveDamage;
        const armorPen = isHeadshot ? 1.0 : 0.25;

        const origin = { x: tower.position.x, y: tower.position.y - 36 };
        const dx = target.position.x - origin.x;
        const dy = target.position.y - origin.y;
        const len = Math.hypot(dx, dy) || 1;
        const lineLen = Math.max(len + 48, effectiveRange + 95);
        const endPos: Vec2 = {
          x: origin.x + (dx / len) * lineLen,
          y: origin.y + (dy / len) * lineLen,
        };
        const vdy = target.position.y + (target.isFlying ? -39 : -15) - origin.y;
        const vLen = Math.hypot(dx, vdy) || 1;
        const visualEndPos: Vec2 = {
          x: origin.x + (dx / vLen) * lineLen,
          y: origin.y + (vdy / vLen) * lineLen,
        };

        this.spawnProjectile({
          kind: 'bullet',
          origin,
          targetPos: endPos,
          visualTargetPos: visualEndPos,
          targetEnemyId: null,
          speed: 1150,
          damage: shotDmg,
          damageType: 'physical',
          attackStyle: stats.attackStyle,
          splashRadius: 0,
          color: isHeadshot ? '#fde047' : '#f59e0b',
          arcHeight: 0,
          sourceId: tower.id,
          armorPenetration: armorPen,
          isCrit: isHeadshot,
          isHeadshot,
          pierceRemaining: maxPierce,
          hitEnemyIds: [],
        });

        // Crisp gunpowder muzzle flash & smoke puff at rifle parapet
        this.spawnParticles(origin, 6, '#fef08a', 45, 130, 1.8, 3.6, 0.16, -15);
        this.spawnParticles(origin, 4, '#e2e8f0', 20, 65, 2.4, 4.4, 0.28, -28);
        this.emitJuice({
          type: 'tower_fire',
          towerId: tower.id,
          towerPos: { ...tower.position },
          targetPos: { ...target.position },
          isHeavy: true,
        });
        this.emitSound(isHeadshot ? 'crit' : 'arrow');
        continue;
      }

      if (tower.specializationId === 'arcane_wizard') {
        const beamCount = 1 + Math.floor(ocLv / 3);
        const candidates = this.state.enemies
          .filter(
            (e) =>
              e.hp > 0 &&
              e.id !== target!.id &&
              canTargetEnemy(stats.targetDomain, e) &&
              dist(tower.position, e.position) <= effectiveRange + e.radius,
          )
          .sort((a, b) => b.distanceTraveled - a.distanceTraveled);
        const beamTargets: EnemyInstance[] = [target];
        for (let b = 1; b < beamCount; b++) {
          beamTargets.push(candidates[b - 1] ?? target);
        }
        for (let b = 0; b < beamTargets.length; b++) {
          const bt = beamTargets[b];
          const spreadX = beamTargets.length > 1 ? (b - (beamTargets.length - 1) / 2) * 8 : 0;
          this.spawnProjectile({
            kind: 'beam',
            origin: { x: tower.position.x + spreadX, y: tower.position.y - 10 },
            targetPos: { ...bt.position },
            targetEnemyId: bt.id,
            speed: stats.projectileSpeed ?? 900,
            damage: effectiveDamage,
            damageType: stats.damageType,
            attackStyle: stats.attackStyle,
            splashRadius: 0,
            color: stats.accentColor,
            arcHeight: 4,
            sourceId: tower.id,
            applyMrShred: true,
            maxHpPctDamage: 0.03,
            maxHpBossPctDamage: 0.015,
          });
        }
        this.emitJuice({
          type: 'tower_fire',
          towerId: tower.id,
          towerPos: { ...tower.position },
          targetPos: { ...target.position },
          isHeavy: true,
        });
        continue;
      }

      // Hwacha (id: catapult) T4-C: Multi-barrel fan volley of piercing arrows (3~7 arrows, 2~5 pierce)
      if (tower.specializationId === 'catapult') {
        const origin = { x: tower.position.x, y: tower.position.y - 24 };
        const baseAngle = Math.atan2(
          target.position.y - origin.y,
          target.position.x - origin.x,
        );
        const arrowCount = Math.min(7, 3 + Math.floor(ocLv / 5));
        const maxPierce = Math.min(5, 2 + Math.floor(ocLv / 8));
        const halfSpread = (18 * Math.PI) / 180;
        const lineLen = effectiveRange + 65;
        for (let i = 0; i < arrowCount; i++) {
          const frac = arrowCount > 1 ? i / (arrowCount - 1) - 0.5 : 0;
          const ang = baseAngle + frac * 2 * halfSpread;
          const endPos: Vec2 = {
            x: origin.x + Math.cos(ang) * lineLen,
            y: origin.y + Math.sin(ang) * lineLen,
          };
          this.spawnProjectile({
            kind: 'arrow',
            origin,
            targetPos: endPos,
            visualTargetPos: { x: endPos.x, y: endPos.y - (target.isFlying ? 32 : 12) },
            targetEnemyId: null,
            speed: stats.projectileSpeed ?? 780,
            damage: effectiveDamage,
            damageType: 'physical',
            attackStyle: 'pierce',
            splashRadius: 0,
            color: stats.accentColor,
            arcHeight: 0,
            sourceId: tower.id,
            armorPenetration: 0.2,
            pierceRemaining: maxPierce,
            hitEnemyIds: [],
          });
        }
        this.emitJuice({
          type: 'tower_fire',
          towerId: tower.id,
          towerPos: { ...tower.position },
          targetPos: { ...target.position },
          isHeavy: false,
        });
        continue;
      }

      const projKind =
        tower.specializationId === 'chronomancer'
          ? 'chrono_orb'
          : tower.specializationId === 'inferno_tower'
            ? 'inferno_shot'
            : tower.type === 'archer'
              ? 'arrow'
              : tower.type === 'mage'
                ? 'bolt'
                : 'shell';

      const rangerPoisonDur = tower.specializationId === 'rangers' ? 3.0 + ocLv * 1.6 : undefined;
      const rangerPoisonDps =
        tower.specializationId === 'rangers' ? Math.round(14 * (1 + ocLv * 0.9)) : undefined;
      const sorcererCurseDur = tower.specializationId === 'sorcerer' ? 4.0 + ocLv * 1.0 : undefined;
      const sorcererCurseDps =
        tower.specializationId === 'sorcerer' ? Math.round(18 * (1 + ocLv * 0.56)) : undefined;
      const isInferno = tower.specializationId === 'inferno_tower';
      const isChrono = tower.specializationId === 'chronomancer';

      this.spawnProjectile({
        kind: projKind,
        origin: { x: tower.position.x, y: tower.position.y - 10 },
        targetPos: { ...target.position },
        targetEnemyId: target.id,
        speed: stats.projectileSpeed ?? 450,
        damage: effectiveDamage,
        damageType: stats.damageType,
        attackStyle: stats.attackStyle,
        splashRadius: effectiveSplash,
        color: stats.accentColor,
        arcHeight:
          tower.specializationId === 'big_bertha'
            ? 87
            : projKind === 'shell'
              ? 58
              : projKind === 'arrow'
                ? 18
                : isInferno
                  ? 16
                  : isChrono
                    ? 12
                    : 6,
        sourceId: tower.id,
        applyPoison: tower.specializationId === 'rangers',
        poisonDuration: rangerPoisonDur,
        poisonDps: rangerPoisonDps,
        applyBurn: isInferno,
        burnDuration: isInferno ? 3.5 : undefined,
        burnDps: isInferno ? Math.max(12, Math.round(effectiveDamage * 0.45)) : undefined,
        applyArmorShred: isInferno ? Math.min(0.6, 0.3 + Math.floor(ocLv / 5) * 0.05) : undefined,
        armorShredDuration: isInferno ? 3.5 : undefined,
        applyMrShred: false,
        applyCurse: tower.specializationId === 'sorcerer',
        curseSplashRadius: tower.specializationId === 'sorcerer' ? effectiveSplash : 0,
        curseDuration: sorcererCurseDur,
        curseDps: sorcererCurseDps,
        slowOnHitRatio: isChrono ? 0.35 : undefined,
        slowOnHitDuration: isChrono ? 1.2 : undefined,
      });

      this.emitJuice({
        type: 'tower_fire',
        towerId: tower.id,
        towerPos: { ...tower.position },
        targetPos: { ...target.position },
        isHeavy: tower.type === 'artillery',
      });
    }
  }

  private updateZones(dt: number): void {
    for (let i = this.state.zones.length - 1; i >= 0; i--) {
      const zone = this.state.zones[i];
      zone.remaining -= dt;
      zone.tickTimer -= dt;

      // Expanding crystal zones smoothly spread outward over their duration!
      if (zone.startRadius !== undefined && zone.endRadius !== undefined && zone.duration > 0) {
        const prog = clamp(1 - zone.remaining / zone.duration, 0, 1);
        const ease = 1 - Math.pow(1 - prog, 2);
        zone.radius = zone.startRadius + (zone.endRadius - zone.startRadius) * ease;
      }

      if (zone.kind === 'hellgate_zone') {
        for (const enemy of this.state.enemies) {
          if (enemy.hp <= 0 || enemy.archetype === 'boss' || enemy.hellgateTimer !== undefined) continue;
          if (dist(zone.position, enemy.position) <= zone.radius + enemy.radius) {
            if (enemy.blockedById !== null) {
              if (enemy.blockedByKind === 'hero' && this.state.hero) {
                this.state.hero.engagedEnemyIds = this.state.hero.engagedEnemyIds.filter(
                  (id) => id !== enemy.id,
                );
              } else if (enemy.blockedByKind === 'soldier') {
                const blocker = this.state.soldiers.find((s) => s.id === enemy.blockedById);
                if (blocker && blocker.engagedEnemyId === enemy.id) {
                  blocker.engagedEnemyId = null;
                }
              }
              enemy.blockedById = null;
              enemy.blockedByKind = null;
            }
            enemy.hellgateTarget = { ...zone.position };
            enemy.hellgateStartPos = { ...enemy.position };
            enemy.hellgateDuration = 0.65;
            enemy.hellgateTimer = 0.65;
          }
        }
      } else if (zone.kind === 'terrak_wall_zone') {
        for (const enemy of this.state.enemies) {
          if (enemy.hp <= 0) continue;
          if (dist(zone.position, enemy.position) <= zone.radius + enemy.radius) {
            this.applyStatusEffect(enemy, 'root', 0.4, 1);
          }
        }
      } else if (zone.kind === 'nuke_zone') {
        if (zone.tickTimer <= 0) {
          zone.tickTimer = zone.tickInterval;
          const pct = zone.hpPctPerTick ?? 0.05;
          for (const enemy of this.state.enemies) {
            if (enemy.hp <= 0) continue;
            if (dist(zone.position, enemy.position) <= zone.radius + enemy.radius) {
              const falloutDmg = Math.max(1, Math.round(enemy.maxHp * pct));
              this.applyDamageToEnemy(enemy, falloutDmg, 'true', zone.sourceId, {
                fromPos: zone.position,
                labelPrefix: '☢️방사능',
              });
            }
          }
        }
      } else if (zone.kind === 'bramble_wall' && zone.wallStart && zone.wallEnd) {
        const halfThick = zone.wallHalfThickness ?? 18;
        // Continuously block/root ground enemies touching the straight thorn barricade!
        for (const enemy of this.state.enemies) {
          if (enemy.hp <= 0 || enemy.isFlying) continue;
          const proj = projectPointToSegment(enemy.position, zone.wallStart, zone.wallEnd);
          if (proj.distance <= halfThick + enemy.radius) {
            this.applyStatusEffect(enemy, 'root', 0.45, 1);
            if (zone.tickTimer <= 0) {
              this.applyDamageToEnemy(enemy, zone.damagePerTick, zone.damageType, zone.sourceId, {
                fromPos: zone.position,
                attackStyle: zone.attackStyle,
              });
              this.spawnParticles(enemy.position, 4, '#4ade80', 30, 95, 1.8, 3.4, 0.3, -25);
            }
          }
        }
        if (zone.tickTimer <= 0) {
          zone.tickTimer = zone.tickInterval;
        }
      } else if (zone.kind === 'carnivorous_bloom') {
        const elapsed = zone.duration - zone.remaining;
        const snapTime = zone.bloomSnapTime ?? 1.25;

        if (elapsed < snapTime) {
          // Phase 1: Pull all nearby enemies inward toward the open jaws of the carnivorous bloom!
          for (const enemy of this.state.enemies) {
            if (enemy.hp <= 0 || enemy.isFlying) continue;
            const d = dist(zone.position, enemy.position);
            if (d <= zone.radius + enemy.radius) {
              const pullStep = Math.min(d, (enemy.archetype === 'boss' ? 42 : 122) * dt);
              enemy.position = moveTowards(enemy.position, zone.position, pullStep);
              this.applyStatusEffect(enemy, 'slow', 0.35, zone.slowRatio);
            }
          }
        } else {
          // Phase 2: SNAP SHUT! Instant bite chomp once, then digest & devour low-HP prey!
          const trapRadius = zone.radius * 0.72;
          if (!zone.bloomSnapped) {
            zone.bloomSnapped = true;
            const chompDmg = zone.burstDamage ?? 175;
            const mrShred = zone.mrShred ?? 0.35;
            let caught = 0;
            for (const enemy of this.state.enemies) {
              if (enemy.hp <= 0 || enemy.isFlying) continue;
              if (dist(zone.position, enemy.position) <= trapRadius + enemy.radius) {
                this.applyDamageToEnemy(enemy, chompDmg, zone.damageType, zone.sourceId, {
                  fromPos: zone.position,
                  isCrit: true,
                  labelPrefix: '포식',
                  attackStyle: zone.attackStyle,
                });
                if (enemy.hp > 0) {
                  this.applyStatusEffect(enemy, 'stun', 1.2, 1);
                  this.applyStatusEffect(enemy, 'mr_shred', 4.0, mrShred);
                }
                caught++;
              }
            }
            this.spawnVisualEffect({
              kind: 'ring',
              position: { ...zone.position },
              radius: trapRadius * 1.08,
              color: '#e879f9',
              duration: 0.48,
            });
            this.spawnVisualEffect({
              kind: 'ring',
              position: { ...zone.position },
              radius: trapRadius * 0.72,
              color: '#4ade80',
              duration: 0.36,
            });
            this.spawnParticles(zone.position, 26, '#e879f9', 55, 185, 2.8, 5.6, 0.5, -45);
            this.spawnParticles(zone.position, 18, '#4ade80', 50, 165, 2.4, 4.8, 0.45, -35);
            this.spawnFloatingText(
              `🌺 콰직! 식인 꽃 포획 (${caught}명)`,
              { x: zone.position.x, y: zone.position.y - 24 },
              '#f0abfc',
              { fontSize: 16, scalePop: true },
            );
            if (caught > 0) this.triggerHitStop(0.055);
            this.triggerScreenShake(9, 0.28, 0.02, zone.position);
            this.emitSound('explosion');
          }

          if (zone.tickTimer <= 0) {
            zone.tickTimer = zone.tickInterval;
            const execPct = zone.executeThreshold ?? 0.18;
            for (const enemy of this.state.enemies) {
              if (enemy.hp <= 0 || enemy.isFlying) continue;
              if (dist(zone.position, enemy.position) <= trapRadius + enemy.radius) {
                this.applyDamageToEnemy(enemy, zone.damagePerTick, zone.damageType, zone.sourceId, {
                  fromPos: zone.position,
                  attackStyle: zone.attackStyle,
                });
                if (enemy.hp > 0) {
                  this.applyStatusEffect(enemy, 'root', zone.tickInterval + 0.2, 1);
                  // Swallow non-boss enemies whole if weakened below executeThreshold!
                  if (enemy.archetype !== 'boss' && enemy.hp / enemy.maxHp <= execPct) {
                    this.applyDamageToEnemy(enemy, enemy.hp + 10, 'true', zone.sourceId, {
                      fromPos: zone.position,
                      isCrit: true,
                      labelPrefix: '삼킴',
                    });
                    this.spawnParticles(zone.position, 12, '#4ade80', 40, 130, 2.4, 4.8, 0.45, -55);
                  }
                }
              }
            }
          }
        }
      } else if (zone.kind === 'gravity_well_zone') {
        // Pull non-boss enemies inside the gravity well toward zone.position along their path!
        for (const enemy of this.state.enemies) {
          if (enemy.hp <= 0 || enemy.archetype === 'boss') continue;
          const curDist = dist(zone.position, enemy.position);
          if (curDist <= zone.radius + enemy.radius && curDist > 10) {
            const step = 56 * dt;
            const fwdDist = Math.min(enemy.totalPathLength, enemy.distanceTraveled + step);
            const bwdDist = Math.max(0, enemy.distanceTraveled - step);
            const fwdPos = this.pathSystem.samplePosition(enemy.pathId, fwdDist);
            const bwdPos = this.pathSystem.samplePosition(enemy.pathId, bwdDist);
            const dFwd = dist(zone.position, fwdPos);
            const dBwd = dist(zone.position, bwdPos);
            if (dFwd < curDist && dFwd <= dBwd) {
              enemy.distanceTraveled = fwdDist;
              enemy.position = fwdPos;
            } else if (dBwd < curDist) {
              enemy.distanceTraveled = bwdDist;
              enemy.position = bwdPos;
            }
          }
        }
        if (zone.tickTimer <= 0) {
          zone.tickTimer = zone.tickInterval;
          for (const enemy of this.state.enemies) {
            if (enemy.hp <= 0) continue;
            if (dist(zone.position, enemy.position) <= zone.radius + enemy.radius) {
              this.applyDamageToEnemy(enemy, zone.damagePerTick, zone.damageType, zone.sourceId, {
                attackStyle: zone.attackStyle,
              });
              if (enemy.hp > 0 && zone.slowRatio > 0) {
                this.applyStatusEffect(enemy, 'slow', zone.tickInterval + 0.35, zone.slowRatio);
              }
            }
          }
        }
      } else if (zone.tickTimer <= 0) {
        zone.tickTimer = zone.tickInterval;
        for (const enemy of this.state.enemies) {
          if (enemy.hp <= 0) continue;
          if ((zone.kind === 'magma_zone' || zone.kind === 'napalm_zone' || zone.kind === 'alchemy_zone' || zone.kind === 'vines') && enemy.isFlying) continue;
          if ((zone.kind === 'magma_zone' || zone.kind === 'alchemy_zone') && enemy.isFrog && this.state.hero?.configId === 'alchemist') continue;
          if (dist(zone.position, enemy.position) <= zone.radius + enemy.radius) {
            this.applyDamageToEnemy(enemy, zone.damagePerTick, zone.damageType, zone.sourceId, {
              attackStyle: zone.attackStyle,
            });
            if (enemy.hp > 0 && zone.slowRatio > 0) {
              this.applyStatusEffect(enemy, 'slow', zone.tickInterval + 0.4, zone.slowRatio);
            }
            if (enemy.hp > 0 && (zone.kind === 'magma_zone' || zone.kind === 'napalm_zone')) {
              this.applyStatusEffect(enemy, 'burn', 2.2, Math.max(18, Math.round(zone.damagePerTick * 0.8)));
            }
            if (enemy.hp > 0 && zone.kind === 'alchemy_zone') {
              this.applyStatusEffect(enemy, 'poison', 2.0, Math.max(16, Math.round(zone.damagePerTick * 0.8)));
            }
            if (enemy.hp > 0 && zone.poisonPctPerSec && zone.poisonPctPerSec > 0) {
              this.applyStatusEffect(
                enemy,
                'poison',
                zone.poisonDuration ?? 10.0,
                Math.max(1, Math.round(enemy.maxHp * zone.poisonPctPerSec)),
              );
            }
          }
        }
      }

      if (zone.remaining <= 0) {
        this.state.zones.splice(i, 1);
      }
    }
  }

  private updateEnemies(dt: number): void {
    const hero = this.state.hero;

    // Tick Ignis Colossus boss lava puddles
    for (let l = this.bossLavaPools.length - 1; l >= 0; l--) {
      const pool = this.bossLavaPools[l];
      pool.remaining -= dt;
      pool.pulseTimer -= dt;
      if (pool.pulseTimer <= 0) {
        pool.pulseTimer = 0.55;
        this.spawnParticles(pool.position, 5, '#fb923c', 18, 48, 2.0, 3.8, 0.45, -24);
      }
      if (
        hero &&
        hero.isAlive &&
        (hero.invulnerableTimer ?? 0) <= 0 &&
        hero.bladeDanceTimer <= 0 &&
        dist(hero.position, pool.position) <= pool.radius
      ) {
        hero.hp = Math.max(1, hero.hp - pool.dps * dt);
      }
      for (const soldier of this.state.soldiers) {
        if (
          soldier.isAlive &&
          !soldier.isBarricade &&
          (soldier.invulnerableTimer ?? 0) <= 0 &&
          dist(soldier.position, pool.position) <= pool.radius
        ) {
          soldier.hp = Math.max(1, soldier.hp - pool.dps * dt);
        }
      }
      if (pool.remaining <= 0) {
        this.bossLavaPools.splice(l, 1);
      }
    }

    for (let i = this.state.enemies.length - 1; i >= 0; i--) {
      const enemy = this.state.enemies[i];
      if (enemy.hp <= 0) {
        this.state.enemies.splice(i, 1);
        continue;
      }

      enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
      enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
      enemy.attackSwingTimer = Math.max(0, enemy.attackSwingTimer - dt);
      if ((enemy.shieldTimer ?? 0) > 0) {
        enemy.shieldTimer = Math.max(0, (enemy.shieldTimer ?? 0) - dt);
        if (enemy.shieldTimer <= 0) {
          enemy.shieldHp = 0;
          enemy.reflectDamagePct = 0;
        }
      }
      if ((enemy.speedBuffTimer ?? 0) > 0) {
        enemy.speedBuffTimer = Math.max(0, (enemy.speedBuffTimer ?? 0) - dt);
      }
      if ((enemy.armorBuffTimer ?? 0) > 0) {
        enemy.armorBuffTimer = Math.max(0, (enemy.armorBuffTimer ?? 0) - dt);
      }
      if ((enemy.mrBuffTimer ?? 0) > 0) {
        enemy.mrBuffTimer = Math.max(0, (enemy.mrBuffTimer ?? 0) - dt);
      }
      if ((enemy.damageReductionTimer ?? 0) > 0) {
        enemy.damageReductionTimer = Math.max(0, (enemy.damageReductionTimer ?? 0) - dt);
      }

      // Hellgate Suction: real enemy unit is physically dragged into the open Hellgate & eliminated!
      if (enemy.hellgateTimer !== undefined && enemy.hellgateTarget && enemy.hellgateStartPos) {
        enemy.hellgateTimer -= dt;
        const dur = enemy.hellgateDuration ?? 0.85;
        const totalP = Math.max(0, Math.min(1, 1 - enemy.hellgateTimer / dur));
        // Brief pause (0..0.22) as Hellgate tears open, then spiral pull into gate center!
        const pullP = totalP < 0.22 ? 0 : (totalP - 0.22) / 0.78;
        const easePull = Math.pow(pullP, 1.45);
        const goalX = enemy.hellgateTarget.x;
        const goalY = enemy.hellgateTarget.y - 16;
        const swirl = Math.sin(pullP * Math.PI * 2) * 12 * (1 - easePull);
        enemy.position = {
          x: enemy.hellgateStartPos.x + (goalX - enemy.hellgateStartPos.x) * easePull + swirl,
          y: enemy.hellgateStartPos.y + (goalY - enemy.hellgateStartPos.y) * easePull - Math.sin(pullP * Math.PI) * 18,
        };
        if (enemy.hellgateTimer <= 0) {
          enemy.hp = 0;
          this.spawnFloatingText('🌀 지옥문 소멸!', enemy.position, '#d8b4fe', {
            fontSize: 14,
            scalePop: true,
          });
          this.handleEnemyKilled(enemy);
          this.state.enemies.splice(i, 1);
        }
        continue;
      }

      // Update status effects (Freeze, Stun, Root, Slow, Poison, Burn, Curse, MR Shred)
      let isIncapacitated = false;
      let isRooted = false;
      let slowRatio = 0;
      let dotDamage = 0;

      for (let s = enemy.statusEffects.length - 1; s >= 0; s--) {
        const eff = enemy.statusEffects[s];
        eff.remaining -= dt;
        if (eff.remaining <= 0) {
          enemy.statusEffects.splice(s, 1);
          continue;
        }
        if (eff.type === 'freeze' || eff.type === 'stun') {
          isIncapacitated = true;
        } else if (eff.type === 'root') {
          isRooted = true;
        } else if (eff.type === 'slow') {
          slowRatio = Math.max(slowRatio, eff.potency);
        } else if (eff.type === 'poison' || eff.type === 'burn' || eff.type === 'curse') {
          dotDamage += eff.potency * dt;
        }
      }

      // Apply continuous DoT smoothly
      if (dotDamage > 0) {
        enemy.hp -= dotDamage;
        if (enemy.hp <= 0) {
          enemy.hp = 0;
          this.handleEnemyKilled(enemy);
          this.state.enemies.splice(i, 1);
          continue;
        }
      }

      // Frozen/stunned enemies cannot move or attack
      if (isIncapacitated) {
        continue;
      }

      // 💣 Bomb Goblin Rusher: explodes immediately upon colliding with the Hero (default 100 damage)!
      if (
        enemy.configId === 'bomb_goblin' &&
        hero &&
        hero.isAlive &&
        (enemy.blockedByKind === 'hero' || dist(enemy.position, hero.position) <= enemy.radius + 24)
      ) {
        this.applyDamageToHero(enemy);
        this.spawnVisualEffect({
          kind: 'explosion',
          position: { ...enemy.position },
          radius: 62,
          color: '#f97316',
          duration: 0.45,
        });
        this.spawnParticles(enemy.position, 24, '#f97316', 65, 200, 2.8, 5.8, 0.5, -25);
        this.spawnParticles(enemy.position, 14, '#fde047', 45, 150, 2.2, 4.4, 0.4, -35);
        this.spawnFloatingText(`💥 자폭! (${enemy.damage})`, hero.position, '#fca5a5', {
          fontSize: 15,
          scalePop: true,
        });
        this.triggerScreenShake(9, 0.25);
        this.emitSound('explosion');
        if (hero.engagedEnemyIds.includes(enemy.id)) {
          hero.engagedEnemyIds = hero.engagedEnemyIds.filter((id) => id !== enemy.id);
        }
        enemy.hp = 0;
        this.handleEnemyKilled(enemy);
        this.state.enemies.splice(i, 1);
        continue;
      }

      // Boss Signature Skills (Iron Overlord 10s Tower-Stun Quake Slam / Abyssal Archmage 10s Heal & Portal Summon!)
      if (enemy.archetype === 'boss') {
        if (enemy.bossSkillWindup > 0) {
          enemy.bossSkillWindup -= dt;
          if (enemy.bossSkillWindup <= 0) {
            enemy.bossSkillWindup = 0;
            this.executeBossSkill(enemy);
          }
          // Pause briefly while slamming weapon or channeling staff
          continue;
        } else {
          enemy.bossSkillCooldown -= dt;
          if (enemy.bossSkillCooldown <= 0 && enemy.distanceTraveled > 110) {
            enemy.bossSkillCooldown = 10.0;
            enemy.bossSkillWindup = enemy.bossSkillMaxWindup;
            const windupLabels: Record<string, [string, string]> = {
              iron_overlord: ['👻 영혼 쇄도 준비!', '#5eead4'],
              abyssal_archmage: ['🌀 심연의 차원문!', '#e879f9'],
              pirate_lord: ['☠️ 유령선 포격 준비!', '#67e8f9'],
              medusa: ['🐍 석화의 시선!', '#6ee7b7'],
              ignis_colossus: ['🌋 마그마 용암 분출!', '#fb923c'],
              caldera_colossus: ['🪨 흑요석 갑각 폭주!', '#f97316'],
              frost_emperor: ['❄️ 만년설 눈보라!', '#7dd3fc'],
              frost_titan: ['🧊 빙하 방벽 전개!', '#bae6fd'],
              zombie_brute: ['☣️ 역병 폭발 준비!', '#84cc16'],
              necrolord: ['💀 생명력 착취 의식!', '#4ade80'],
              mecha_overlord: ['⚡ EMP 과부하 충전!', '#38bdf8'],
              egypt_pharaoh: ['☀️ 태양신의 저주!', '#fbbf24'],
              egypt_sphinx: ['🦁 수호자의 포효!', '#fde047'],
              abyss_kraken: ['🦑 심해 먹물 장막!', '#22d3ee'],
              abyss_leviathan: ['🌊 해일 돌진 준비!', '#38bdf8'],
            };
            const [msg, col] = windupLabels[enemy.configId] ?? ['🌀 보스 스킬 준비!', '#e879f9'];
            this.spawnFloatingText(msg, enemy.position, col);
            continue;
          }
        }
      }

      if (enemy.blockedById !== null) {
        if (enemy.blockedByKind === 'hero') {
          if (!hero || !hero.isAlive || !hero.engagedEnemyIds.includes(enemy.id)) {
            enemy.blockedById = null;
            enemy.blockedByKind = null;
          } else if (!enemy.isFrog && enemy.attackCooldown <= 0) {
            const isBoss = enemy.archetype === 'boss';
            enemy.attackCooldown = enemy.attackInterval;
            enemy.attackSwingTimer = isBoss ? 0.48 : 0.25;
            if (isBoss) {
              this.emitJuice({
                type: 'melee_attack',
                attackerId: enemy.id,
                attackerPos: { ...enemy.position },
                targetPos: { ...hero.position },
                color: enemy.configId === 'abyssal_archmage' ? '#e879f9' : '#22d3ee',
                isHero: false,
                isBoss: true,
              });
              this.emitSound('slash');
            }
            this.applyDamageToHero(enemy);
          }
        } else if (enemy.blockedByKind === 'soldier') {
          const soldier = this.state.soldiers.find(
            (s) => s.id === enemy.blockedById && s.isAlive,
          );
          if (!soldier) {
            enemy.blockedById = null;
            enemy.blockedByKind = null;
          } else if (!enemy.isFrog && enemy.attackCooldown <= 0) {
            const isBoss = enemy.archetype === 'boss';
            enemy.attackCooldown = enemy.attackInterval;
            enemy.attackSwingTimer = isBoss ? 0.48 : 0.25;
            if (isBoss) {
              this.emitJuice({
                type: 'melee_attack',
                attackerId: enemy.id,
                attackerPos: { ...enemy.position },
                targetPos: { ...soldier.position },
                color: enemy.configId === 'abyssal_archmage' ? '#e879f9' : '#22d3ee',
                isHero: false,
                isBoss: true,
              });
              this.emitSound('slash');
            }
            this.applyDamageToSoldier(soldier, enemy);
          }
        }
        continue;
      }

      // Rooted enemies cannot walk along the path
      if (isRooted) {
        continue;
      }

      // 🏹 Ranged enemies (Dark Acolyte & Shadow Crossbowman) stop in range to attack Hero / Soldiers
      const enemyCfg = ENEMY_MAP[enemy.configId];
      const rangedAttackRange = enemyCfg?.attackRange ?? 0;
      if (rangedAttackRange > 0 && !enemy.isFrog) {
        let rangedTargetKind: 'hero' | 'soldier' | null = null;
        let rangedTargetSoldier: SoldierInstance | null = null;
        let bestTargetDist = Infinity;

        if (hero && hero.isAlive) {
          const hd = dist(enemy.position, hero.position);
          if (hd <= rangedAttackRange && hd < bestTargetDist) {
            bestTargetDist = hd;
            rangedTargetKind = 'hero';
          }
        }
        for (const s of this.state.soldiers) {
          if (!s.isAlive) continue;
          const sd = dist(enemy.position, s.position);
          if (sd <= rangedAttackRange && sd < bestTargetDist) {
            bestTargetDist = sd;
            rangedTargetKind = 'soldier';
            rangedTargetSoldier = s;
          }
        }

        if (rangedTargetKind) {
          if (enemy.attackCooldown <= 0) {
            enemy.attackCooldown = enemy.attackInterval;
            enemy.attackSwingTimer = enemy.configId === 'ice_wyvern' ? 0.34 : 0.26;
            const targetPos =
              rangedTargetKind === 'hero' ? hero!.position : rangedTargetSoldier!.position;
            const isMagicEnemy = enemyCfg?.damageType === 'magic';
            const isIceWyvern = enemy.configId === 'ice_wyvern';
            this.spawnVisualEffect({
              kind: 'line_beam',
              position: { x: enemy.position.x, y: enemy.position.y - (isIceWyvern ? 46 : 16) },
              endPosition: { x: targetPos.x, y: targetPos.y - 14 },
              radius: isIceWyvern ? 4.5 : isMagicEnemy ? 6 : 3.5,
              color: isIceWyvern ? '#38bdf8' : isMagicEnemy ? '#c084fc' : '#e2e8f0',
              duration: 0.18,
            });
            this.emitSound(isIceWyvern ? 'arrow' : isMagicEnemy ? 'magic' : 'arrow');
            if (rangedTargetKind === 'hero') {
              this.applyDamageToHero(enemy, true);
            } else if (rangedTargetSoldier) {
              this.applyDamageToSoldier(rangedTargetSoldier, enemy, true);
            }
          }
          if (enemy.configId !== 'medusa') {
            continue;
          }
        } else if (
          this.state.map.isCastleDefense &&
          dist(enemy.position, this.state.map.exitPoint) <= rangedAttackRange + 24
        ) {
          if (enemy.attackCooldown <= 0) {
            enemy.attackCooldown = enemy.attackInterval;
            enemy.attackSwingTimer = enemy.configId === 'ice_wyvern' ? 0.34 : 0.26;
            const gatePos = this.state.map.exitPoint;
            const isMagicEnemy = enemyCfg?.damageType === 'magic';
            const isIceWyvern = enemy.configId === 'ice_wyvern';
            this.spawnVisualEffect({
              kind: 'line_beam',
              position: { x: enemy.position.x, y: enemy.position.y - (isIceWyvern ? 46 : 16) },
              endPosition: { x: gatePos.x, y: gatePos.y - 18 },
              radius: isIceWyvern ? 4.5 : isMagicEnemy ? 6 : 3.5,
              color: isIceWyvern ? '#38bdf8' : isMagicEnemy ? '#c084fc' : '#e2e8f0',
              duration: 0.18,
            });
            this.emitSound(isIceWyvern ? 'arrow' : isMagicEnemy ? 'magic' : 'arrow');
            const castleDmg = Math.max(1, enemy.damage);
            this.state.lives = Math.max(0, this.state.lives - castleDmg);
            this.spawnFloatingText(`-${castleDmg} 🏰`, gatePos, '#f87171', { fontSize: 13 });
            if (this.state.lives <= 0) {
              this.state.phase = 'game_over';
              this.syncPlayerProgress();
              this.emit();
            }
          }
          if (enemy.configId !== 'medusa') {
            continue;
          }
        }
      }

      const speedBuff =
        (enemy.speedBuffTimer ?? 0) > 0 ? Math.max(1, enemy.speedBuffMult ?? 1) : 1;
      const effectiveSpeed = enemy.moveSpeed * Math.max(0.25, 1 - slowRatio) * speedBuff;
      enemy.distanceTraveled += effectiveSpeed * dt;
      if (enemy.distanceTraveled >= enemy.totalPathLength) {
        if (this.state.map.isCastleDefense) {
          enemy.distanceTraveled = enemy.totalPathLength;
          enemy.position = this.pathSystem.samplePosition(enemy.pathId, enemy.totalPathLength);
          if (enemy.attackCooldown <= 0) {
            enemy.attackCooldown = enemy.attackInterval;
            enemy.attackSwingTimer = 0.28;
            const castleDmg = Math.max(1, enemy.damage);
            this.state.lives = Math.max(0, this.state.lives - castleDmg);
            this.spawnFloatingText(
              `-${castleDmg} 🏰`,
              { ...this.state.map.exitPoint },
              '#ef4444',
              { fontSize: 14, scalePop: true },
            );
            this.triggerScreenShake(4, 0.15);
            this.emitSound('slash');
            if (this.state.lives <= 0) {
              this.state.phase = 'game_over';
              this.syncPlayerProgress();
              this.emit();
            }
          }
          continue;
        }

        this.state.lives = Math.max(0, this.state.lives - enemy.livesCost);
        this.spawnFloatingText(
          `-${enemy.livesCost} ♥`,
          { ...this.state.map.exitPoint },
          '#ef4444',
          { fontSize: 15, scalePop: true },
        );
        this.triggerScreenShake(7, 0.25);
        this.emitSound('life_lost');
        this.state.enemies.splice(i, 1);

        if (this.state.lives <= 0) {
          this.state.phase = 'game_over';
          this.syncPlayerProgress();
        }
        this.emit();
        continue;
      }

      enemy.position = this.pathSystem.samplePosition(enemy.pathId, enemy.distanceTraveled);
    }
  }

  private spawnBossMinion(
    boss: EnemyInstance,
    minionId: string,
    spawnDist: number,
    hpRatio = 0.75,
  ): void {
    const mCfg = ENEMY_MAP[minionId];
    if (!mCfg) return;
    const scaleBase = getWaveHpScale(boss.waveNumber);
    const dmgScale = getWaveDamageScale(boss.waveNumber);
    const d = Math.max(10, Math.min(boss.totalPathLength - 10, spawnDist));
    const mHp = Math.round(mCfg.maxHp * scaleBase * hpRatio);
    this.state.enemies.push({
      id: this.nextId('enemy'),
      configId: minionId,
      waveNumber: boss.waveNumber,
      archetype: mCfg.archetype,
      pathId: boss.pathId,
      distanceTraveled: d,
      totalPathLength: boss.totalPathLength,
      position: this.pathSystem.samplePosition(boss.pathId, d),
      hp: mHp,
      maxHp: mHp,
      moveSpeed: mCfg.moveSpeed,
      damage: Math.round(mCfg.damage * dmgScale),
      attackInterval: mCfg.attackInterval,
      attackCooldown: 0.4,
      armor: mCfg.armor,
      magicResist: mCfg.magicResist,
      armorType: mCfg.armorType ?? 'light',
      isFlying: mCfg.isFlying,
      goldReward: Math.round(mCfg.goldReward * 0.45),
      livesCost: 1,
      radius: mCfg.radius,
      blockedById: null,
      blockedByKind: null,
      statusEffects: [],
      hitFlashTimer: 0,
      attackSwingTimer: 0,
      bossSkillCooldown: 0,
      bossSkillWindup: 0,
      bossSkillMaxWindup: 0,
    });
  }

  private executeBossSkill(boss: EnemyInstance): void {
    const hero = this.state.hero;

    // 1. Medusa: Petrifying Gaze (2.5s tower stun + 3s venom DoT on nearby hero/soldiers)
    if (boss.configId === 'medusa') {
      const gazeRadius = 210;
      let stunnedTowers = 0;
      for (const tower of this.state.towers) {
        if (dist(boss.position, tower.position) <= gazeRadius) {
          tower.stunTimer = Math.max(tower.stunTimer, 2.5);
          stunnedTowers++;
        }
      }
      let poisonedAllies = 0;
      if (hero && hero.isAlive && dist(boss.position, hero.position) <= gazeRadius) {
        this.applyDamageToHero(boss, true);
        hero.poisonTimer = Math.max(hero.poisonTimer ?? 0, 3.0);
        hero.poisonDps = Math.max(hero.poisonDps ?? 0, Math.round(boss.damage * 0.28));
        poisonedAllies++;
      }
      for (const soldier of this.state.soldiers) {
        if (soldier.isAlive && !soldier.isBarricade && dist(boss.position, soldier.position) <= gazeRadius) {
          this.applyDamageToSoldier(soldier, boss, true);
          soldier.poisonTimer = Math.max(soldier.poisonTimer ?? 0, 3.0);
          soldier.poisonDps = Math.max(soldier.poisonDps ?? 0, Math.round(boss.damage * 0.22));
          poisonedAllies++;
        }
      }
      this.spawnVisualEffect({
        kind: 'stun_burst',
        position: { ...boss.position },
        radius: gazeRadius,
        color: '#6ee7b7',
        duration: 0.65,
      });
      this.spawnParticles(boss.position, 24, '#6ee7b7', 55, 185, 2.6, 5.4, 0.58, -25);
      this.emitSound('magic');
      this.spawnFloatingText(
        `🐍 석화의 시선! (타워 ${stunnedTowers}기 · 맹독 ${poisonedAllies}명)`,
        boss.position,
        '#6ee7b7',
        { fontSize: 15, scalePop: true },
      );
      return;
    }

    // 2. Pirate Lord: Ghost Broadside (3-volley bombardment on densest tower cluster + self-heal + summon raiders)
    if (boss.configId === 'pirate_lord') {
      let targetCenter = boss.position;
      let bestCluster = -1;
      for (const t of this.state.towers) {
        const nearby = this.state.towers.filter((o) => dist(t.position, o.position) <= 155).length;
        if (nearby > bestCluster) {
          bestCluster = nearby;
          targetCenter = t.position;
        }
      }
      const blastRadius = 155;
      let stunnedCount = 0;
      for (const tower of this.state.towers) {
        if (dist(targetCenter, tower.position) <= blastRadius) {
          tower.stunTimer = Math.max(tower.stunTimer, 1.4);
          stunnedCount++;
        }
      }
      for (let v = 0; v < 3; v++) {
        const offPos = {
          x: targetCenter.x + (v - 1) * 38,
          y: targetCenter.y + (v % 2 === 0 ? -18 : 18),
        };
        this.spawnVisualEffect({
          kind: 'quake_slam',
          position: offPos,
          radius: 95,
          color: '#22d3ee',
          duration: 0.55 + v * 0.14,
        });
      }
      const healAmt = Math.round(boss.maxHp * 0.05);
      boss.hp = Math.min(boss.maxHp, boss.hp + healAmt);
      this.spawnParticles(targetCenter, 22, '#67e8f9', 55, 175, 2.8, 5.4, 0.55, -20);
      this.emitSound('explosion');
      this.spawnFloatingText(
        `☠️ 유령선 일제포격! (타워 ${stunnedCount}기 · +${healAmt} HP)`,
        boss.position,
        '#67e8f9',
        { fontSize: 15, scalePop: true },
      );
      const raiderDist = Math.max(25, boss.distanceTraveled - 20);
      this.spawnBossMinion(boss, 'goblin', raiderDist - 10, 0.7);
      this.spawnBossMinion(boss, 'shadow_crossbowman', raiderDist + 10, 0.7);
      return;
    }

    // 3. Iron Overlord (Phantom Lord): Soul Surge (knockback + true spirit dmg + 3s +35% speed & +20% armor)
    if (boss.configId === 'iron_overlord') {
      const surgeRadius = 240;
      const soulDmg = Math.max(12, Math.round(boss.damage * 0.85));
      let hitAllies = 0;
      if (hero && hero.isAlive && dist(boss.position, hero.position) <= surgeRadius) {
        if ((hero.invulnerableTimer ?? 0) <= 0 && hero.bladeDanceTimer <= 0) {
          hero.hp = Math.max(1, hero.hp - soulDmg);
        }
        hitAllies++;
      }
      for (const soldier of this.state.soldiers) {
        if (soldier.isAlive && !soldier.isBarricade && dist(boss.position, soldier.position) <= surgeRadius) {
          if ((soldier.invulnerableTimer ?? 0) <= 0) {
            soldier.hp = Math.max(1, soldier.hp - Math.round(soulDmg * 0.75));
          }
          const dx = soldier.position.x - boss.position.x;
          const dy = soldier.position.y - boss.position.y;
          const len = Math.max(1, Math.hypot(dx, dy));
          soldier.position.x += (dx / len) * 32;
          soldier.position.y += (dy / len) * 32;
          hitAllies++;
        }
      }
      boss.speedBuffTimer = Math.max(boss.speedBuffTimer ?? 0, 3.0);
      boss.speedBuffMult = 1.35;
      boss.armorBuffTimer = Math.max(boss.armorBuffTimer ?? 0, 3.0);
      boss.armorBuffBonus = 0.2;
      this.spawnVisualEffect({
        kind: 'dash_slash',
        position: { ...boss.position },
        radius: surgeRadius * 0.6,
        color: '#2dd4bf',
        duration: 0.55,
      });
      this.spawnParticles(boss.position, 22, '#5eead4', 60, 180, 2.5, 5.0, 0.52, -20);
      this.emitSound('slash');
      this.spawnFloatingText(
        `👻 영혼 쇄도! (이속+35% · 아군 ${hitAllies}명 돌파)`,
        boss.position,
        '#5eead4',
        { fontSize: 15, scalePop: true },
      );
      return;
    }

    // 4. Ignis Colossus: Magma Lava Trail (3.5s -40% tower speed + 5s burning lava puddle)
    if (boss.configId === 'ignis_colossus') {
      const radius = 220;
      let slowedTowers = 0;
      for (const tower of this.state.towers) {
        if (dist(boss.position, tower.position) <= radius) {
          tower.speedDebuffTimer = Math.max(tower.speedDebuffTimer ?? 0, 3.5);
          tower.speedDebuffMult = 0.6;
          slowedTowers++;
        }
      }
      this.bossLavaPools.push({
        position: { ...boss.position },
        radius: 135,
        remaining: 5.0,
        dps: Math.max(18, Math.round(boss.damage * 0.35)),
        pulseTimer: 0.1,
      });
      this.spawnVisualEffect({
        kind: 'lava_eruption',
        position: { ...boss.position },
        radius: 150,
        color: '#f97316',
        duration: 1.0,
      });
      this.spawnParticles(boss.position, 24, '#fb923c', 70, 220, 2.8, 5.5, 0.55, -30);
      this.emitSound('explosion');
      this.spawnFloatingText(
        `🌋 마그마 용암 지대! (타워 ${slowedTowers}기 공속-40%)`,
        boss.position,
        '#fed7aa',
        { fontSize: 15, scalePop: true },
      );
      return;
    }

    // 5. Caldera Colossus: Obsidian Shell (4s Armor/MR boost + 8% Shield + fire shard reflect)
    if (boss.configId === 'caldera_colossus') {
      const shieldAmt = Math.round(boss.maxHp * 0.08);
      boss.shieldHp = Math.max(boss.shieldHp ?? 0, shieldAmt);
      boss.shieldTimer = 4.0;
      boss.reflectDamagePct = 0.35;
      boss.armorBuffTimer = 4.0;
      boss.armorBuffBonus = 0.32;
      boss.mrBuffTimer = 4.0;
      boss.mrBuffBonus = 0.35;
      this.spawnVisualEffect({
        kind: 'fire_wave',
        position: { ...boss.position },
        radius: 160,
        color: '#ea580c',
        duration: 0.72,
      });
      this.spawnParticles(boss.position, 22, '#f97316', 50, 175, 2.6, 5.0, 0.52, -25);
      this.emitSound('magic');
      this.spawnFloatingText(
        `🪨 흑요석 갑각! (방/마저↑ · 보호막 ${shieldAmt} · 반사)`,
        boss.position,
        '#fdba74',
        { fontSize: 15, scalePop: true },
      );
      return;
    }

    // 6. Frost Emperor: Blizzard Howl (3.5s -45% tower attack speed + frost burst on allies)
    if (boss.configId === 'frost_emperor') {
      const frostRadius = 250;
      let slowedCount = 0;
      for (const tower of this.state.towers) {
        if (dist(boss.position, tower.position) <= frostRadius) {
          tower.speedDebuffTimer = Math.max(tower.speedDebuffTimer ?? 0, 3.5);
          tower.speedDebuffMult = 0.55;
          slowedCount++;
        }
      }
      if (hero && hero.isAlive && dist(boss.position, hero.position) <= frostRadius) {
        this.applyDamageToHero(boss, true);
      }
      for (const soldier of this.state.soldiers) {
        if (soldier.isAlive && !soldier.isBarricade && dist(boss.position, soldier.position) <= frostRadius) {
          this.applyDamageToSoldier(soldier, boss, true);
        }
      }
      this.spawnVisualEffect({
        kind: 'frost_burst',
        position: { ...boss.position },
        radius: frostRadius,
        color: '#7dd3fc',
        duration: 0.85,
      });
      this.spawnParticles(boss.position, 26, '#bae6fd', 65, 200, 2.6, 5.2, 0.55, -25);
      this.emitSound('magic');
      this.spawnFloatingText(
        `❄️ 만년설 눈보라! (타워 ${slowedCount}기 공속-45%)`,
        boss.position,
        '#bae6fd',
        { fontSize: 15, scalePop: true },
      );
      return;
    }

    // 7. Frost Titan: Glacial Aegis (10% maxHP Frost Shield + 1.8s soldier freeze + cleanse nearby freeze/slow)
    if (boss.configId === 'frost_titan') {
      const shieldAmt = Math.round(boss.maxHp * 0.1);
      boss.shieldHp = Math.max(boss.shieldHp ?? 0, shieldAmt);
      boss.shieldTimer = 5.0;
      let frozenSoldiers = 0;
      for (const soldier of this.state.soldiers) {
        if (soldier.isAlive && !soldier.isBarricade && dist(boss.position, soldier.position) <= 185) {
          soldier.freezeTimer = Math.max(soldier.freezeTimer ?? 0, 1.8);
          frozenSoldiers++;
        }
      }
      let cleansed = 0;
      for (const allyEnemy of this.state.enemies) {
        if (allyEnemy.hp > 0 && dist(boss.position, allyEnemy.position) <= 220) {
          const before = allyEnemy.statusEffects.length;
          allyEnemy.statusEffects = allyEnemy.statusEffects.filter(
            (s) => s.type !== 'freeze' && s.type !== 'slow',
          );
          if (allyEnemy.statusEffects.length < before) cleansed++;
        }
      }
      this.spawnVisualEffect({
        kind: 'frost_burst',
        position: { ...boss.position },
        radius: 200,
        color: '#e0f2fe',
        duration: 0.78,
      });
      this.spawnParticles(boss.position, 22, '#e0f2fe', 50, 175, 2.5, 4.8, 0.52, -22);
      this.emitSound('magic');
      this.spawnFloatingText(
        `🧊 빙하 방벽! (보호막 ${shieldAmt} · 병사 ${frozenSoldiers} 빙결 · 해빙 ${cleansed})`,
        boss.position,
        '#e0f2fe',
        { fontSize: 14, scalePop: true },
      );
      return;
    }

    // 8. Zombie Brute: Plague Eruption (HP% poison blast around self; slain soldiers rise as zombie_runner)
    if (boss.configId === 'zombie_brute') {
      const plagueRadius = 180;
      let raised = 0;
      if (hero && hero.isAlive && dist(boss.position, hero.position) <= plagueRadius) {
        if ((hero.invulnerableTimer ?? 0) <= 0 && hero.bladeDanceTimer <= 0) {
          const dmg = Math.max(20, Math.round(hero.maxHp * 0.22));
          hero.hp = Math.max(1, hero.hp - dmg);
        }
      }
      for (const soldier of this.state.soldiers) {
        if (soldier.isAlive && !soldier.isBarricade && dist(boss.position, soldier.position) <= plagueRadius) {
          if ((soldier.invulnerableTimer ?? 0) <= 0) {
            const dmg = Math.max(24, Math.round(soldier.maxHp * 0.35));
            soldier.hp -= dmg;
            if (soldier.hp <= 0) {
              soldier.hp = 0;
              soldier.isAlive = false;
              soldier.engagedEnemyId = null;
              this.releaseEnemiesBlockedBy(soldier.id);
              this.spawnBossMinion(boss, 'zombie_runner', boss.distanceTraveled - 12, 0.85);
              raised++;
            }
          }
        }
      }
      this.spawnVisualEffect({
        kind: 'zombie_revive',
        position: { ...boss.position },
        radius: plagueRadius,
        color: '#84cc16',
        duration: 0.72,
      });
      this.spawnParticles(boss.position, 24, '#a3e635', 55, 170, 2.6, 5.2, 0.55, -20);
      this.emitSound('magic');
      this.spawnFloatingText(
        raised > 0 ? `☣️ 역병 폭발! (좀비 ${raised}기 부활!)` : '☣️ 역병 폭발!',
        boss.position,
        '#bef264',
        { fontSize: 15, scalePop: true },
      );
      return;
    }

    // 9. Necrolord (Malganis): Life Drain (heal 2x drained HP) + Summon 2 Skeleton Warriors
    if (boss.configId === 'necrolord') {
      const drainRadius = 220;
      let drained = 0;
      if (hero && hero.isAlive && dist(boss.position, hero.position) <= drainRadius) {
        if ((hero.invulnerableTimer ?? 0) <= 0 && hero.bladeDanceTimer <= 0) {
          const d = Math.min(hero.hp - 1, Math.max(18, Math.round(hero.maxHp * 0.14)));
          if (d > 0) {
            hero.hp -= d;
            drained += d;
          }
        }
      }
      for (const soldier of this.state.soldiers) {
        if (soldier.isAlive && !soldier.isBarricade && dist(boss.position, soldier.position) <= drainRadius) {
          if ((soldier.invulnerableTimer ?? 0) <= 0) {
            const d = Math.min(soldier.hp - 1, Math.max(14, Math.round(soldier.maxHp * 0.25)));
            if (d > 0) {
              soldier.hp -= d;
              drained += d;
            }
          }
        }
      }
      const healAmt = Math.max(Math.round(boss.maxHp * 0.05), Math.round(drained * 2));
      boss.hp = Math.min(boss.maxHp, boss.hp + healAmt);
      for (let k = 0; k < 2; k++) {
        this.spawnBossMinion(boss, 'skeleton_warrior', boss.distanceTraveled - 20 * (k + 1), 0.85);
      }
      this.spawnVisualEffect({
        kind: 'summon_burst',
        position: { ...boss.position },
        radius: 140,
        color: '#4ade80',
        duration: 0.72,
      });
      this.spawnParticles(boss.position, 20, '#4ade80', 45, 155, 2.5, 4.8, 0.52, -22);
      this.spawnFloatingText(`💀 생명력 착취! (+${healAmt} HP · 해골 소환)`, boss.position, '#bbf7d0', {
        fontSize: 15,
        scalePop: true,
      });
      this.emitSound('magic');
      return;
    }

    // 10. Mecha Overlord (Omega): EMP Overload (3.0s stun on top-2 highest-DPS towers) + Deploy 2 Mecha Drones
    if (boss.configId === 'mecha_overlord') {
      const topTowers = [...this.state.towers]
        .filter((t) => t.type !== 'barracks')
        .sort((a, b) => this.getEffectiveTowerDamage(b) - this.getEffectiveTowerDamage(a))
        .slice(0, 2);
      for (const t of topTowers) {
        t.stunTimer = Math.max(t.stunTimer, 3.0);
        this.spawnVisualEffect({
          kind: 'emp_pulse',
          position: { ...t.position },
          radius: 56,
          color: '#38bdf8',
          duration: 0.65,
        });
      }
      this.spawnBossMinion(boss, 'mecha_drone', boss.distanceTraveled - 18, 0.75);
      this.spawnBossMinion(boss, 'mecha_drone', boss.distanceTraveled - 36, 0.75);
      this.spawnVisualEffect({
        kind: 'emp_pulse',
        position: { ...boss.position },
        radius: 170,
        color: '#0ea5e9',
        duration: 0.65,
      });
      this.emitSound('magic');
      this.spawnFloatingText(
        `⚡ EMP 과부하! (핵심 타워 ${topTowers.length}기 정지 · 드론 사출)`,
        boss.position,
        '#7dd3fc',
        { fontSize: 15, scalePop: true },
      );
      return;
    }

    // 11. Egypt Pharaoh: Curse of the Sun & Sandstorm (3.5s -25% tower range + 6% heal + 3 scarabs)
    if (boss.configId === 'egypt_pharaoh') {
      const stormRadius = 250;
      let blindedTowers = 0;
      for (const tower of this.state.towers) {
        if (dist(boss.position, tower.position) <= stormRadius) {
          tower.rangeDebuffTimer = Math.max(tower.rangeDebuffTimer ?? 0, 3.5);
          tower.rangeDebuffMult = 0.75;
          blindedTowers++;
        }
      }
      const healAmt = Math.round(boss.maxHp * 0.06);
      boss.hp = Math.min(boss.maxHp, boss.hp + healAmt);
      for (let k = 0; k < 3; k++) {
        this.spawnBossMinion(boss, 'egypt_scarab', boss.distanceTraveled - 14 * (k + 1), 0.75);
      }
      this.spawnVisualEffect({
        kind: 'horn_wave',
        position: { ...boss.position },
        radius: stormRadius,
        color: '#fbbf24',
        duration: 0.78,
      });
      this.spawnParticles(boss.position, 24, '#fde047', 60, 185, 2.5, 5.0, 0.55, -20);
      this.emitSound('magic');
      this.spawnFloatingText(
        `☀️ 모래폭풍! (타워 ${blindedTowers}기 사거리-25% · +${healAmt} HP · 스카라브)`,
        boss.position,
        '#fef08a',
        { fontSize: 14, scalePop: true },
      );
      return;
    }

    // 12. Egypt Sphinx: Guardian's Roar (knockback soldiers + 4s +30% speed & +15% armor aura to nearby enemies)
    if (boss.configId === 'egypt_sphinx') {
      const roarRadius = 220;
      let knocked = 0;
      for (const soldier of this.state.soldiers) {
        if (soldier.isAlive && !soldier.isBarricade && dist(boss.position, soldier.position) <= 190) {
          const dx = soldier.position.x - boss.position.x;
          const dy = soldier.position.y - boss.position.y;
          const len = Math.max(1, Math.hypot(dx, dy));
          soldier.position.x += (dx / len) * 38;
          soldier.position.y += (dy / len) * 38;
          knocked++;
        }
      }
      let buffed = 0;
      for (const allyEnemy of this.state.enemies) {
        if (allyEnemy.hp > 0 && dist(boss.position, allyEnemy.position) <= roarRadius) {
          allyEnemy.speedBuffTimer = Math.max(allyEnemy.speedBuffTimer ?? 0, 4.0);
          allyEnemy.speedBuffMult = Math.max(allyEnemy.speedBuffMult ?? 1, 1.3);
          allyEnemy.armorBuffTimer = Math.max(allyEnemy.armorBuffTimer ?? 0, 4.0);
          allyEnemy.armorBuffBonus = Math.max(allyEnemy.armorBuffBonus ?? 0, 0.15);
          buffed++;
        }
      }
      this.spawnVisualEffect({
        kind: 'taunt_wave',
        position: { ...boss.position },
        radius: roarRadius,
        color: '#f59e0b',
        duration: 0.7,
      });
      this.spawnParticles(boss.position, 22, '#fcd34d', 60, 180, 2.6, 5.0, 0.5, -18);
      this.emitSound('boss');
      this.spawnFloatingText(
        `🦁 수호자의 포효! (아군 ${buffed}기 가속·방어↑ · 넉백 ${knocked})`,
        boss.position,
        '#fde047',
        { fontSize: 14, scalePop: true },
      );
      return;
    }

    // 13. Abyss Kraken: Abyssal Ink Veil (3.5s -35% tower range + summon 3 Abyssal Piranhas)
    if (boss.configId === 'abyss_kraken') {
      const inkRadius = 240;
      let inkedTowers = 0;
      for (const tower of this.state.towers) {
        if (dist(boss.position, tower.position) <= inkRadius) {
          tower.rangeDebuffTimer = Math.max(tower.rangeDebuffTimer ?? 0, 3.5);
          tower.rangeDebuffMult = 0.65;
          inkedTowers++;
        }
      }
      for (let k = 0; k < 3; k++) {
        this.spawnBossMinion(boss, 'abyss_piranha', boss.distanceTraveled - 14 * (k + 1), 0.75);
      }
      this.spawnVisualEffect({
        kind: 'void_portal',
        position: { ...boss.position },
        radius: inkRadius * 0.55,
        color: '#0e7490',
        duration: 0.9,
      });
      this.spawnParticles(boss.position, 26, '#22d3ee', 55, 180, 2.8, 5.4, 0.55, -20);
      this.emitSound('magic');
      this.spawnFloatingText(
        `🦑 심해 먹물 장막! (타워 ${inkedTowers}기 사거리-35% · 피라냐 소환)`,
        boss.position,
        '#67e8f9',
        { fontSize: 14, scalePop: true },
      );
      return;
    }

    // 14. Abyss Leviathan: Tidal Surge (dash +85px forward + knockback soldiers + 1.5s tower stun + 3s 40% DR)
    if (boss.configId === 'abyss_leviathan') {
      boss.distanceTraveled = Math.min(boss.totalPathLength - 20, boss.distanceTraveled + 85);
      boss.position = this.pathSystem.samplePosition(boss.pathId, boss.distanceTraveled);
      boss.damageReductionTimer = 3.0;
      boss.damageReductionPct = 0.4;
      let stunnedTowers = 0;
      for (const tower of this.state.towers) {
        if (dist(boss.position, tower.position) <= 180) {
          tower.stunTimer = Math.max(tower.stunTimer, 1.5);
          stunnedTowers++;
        }
      }
      for (const soldier of this.state.soldiers) {
        if (soldier.isAlive && !soldier.isBarricade && dist(boss.position, soldier.position) <= 170) {
          const dx = soldier.position.x - boss.position.x;
          const dy = soldier.position.y - boss.position.y;
          const len = Math.max(1, Math.hypot(dx, dy));
          soldier.position.x += (dx / len) * 34;
          soldier.position.y += (dy / len) * 34;
        }
      }
      this.spawnVisualEffect({
        kind: 'dash_slash',
        position: { ...boss.position },
        radius: 110,
        color: '#38bdf8',
        duration: 0.6,
      });
      this.spawnParticles(boss.position, 24, '#7dd3fc', 60, 195, 2.8, 5.2, 0.52, -20);
      this.emitSound('slash');
      this.spawnFloatingText(
        `🌊 해일 돌진! (타워 ${stunnedTowers}기 기절 · 피해-40%)`,
        boss.position,
        '#7dd3fc',
        { fontSize: 15, scalePop: true },
      );
      return;
    }

    // 15. Abyssal Archmage (default): Self-heal 7% + Void Rift (2 Dark Acolytes) + 2.5s -20% tower range
    const healAmt = Math.round(boss.maxHp * 0.07);
    boss.hp = Math.min(boss.maxHp, boss.hp + healAmt);
    let weakenedTowers = 0;
    for (const tower of this.state.towers) {
      if (dist(boss.position, tower.position) <= 230) {
        tower.rangeDebuffTimer = Math.max(tower.rangeDebuffTimer ?? 0, 2.5);
        tower.rangeDebuffMult = 0.8;
        weakenedTowers++;
      }
    }
    const portalDist = Math.max(30, boss.distanceTraveled - 22);
    const portalPos = this.pathSystem.samplePosition(boss.pathId, portalDist);
    this.spawnVisualEffect({
      kind: 'void_portal',
      position: portalPos,
      radius: 44,
      color: '#c026d3',
      duration: 1.15,
    });
    this.spawnParticles(boss.position, 16, '#c084fc', 40, 140, 2.5, 5, 0.5, -20);
    this.emitSound('teleport');
    this.spawnFloatingText(
      `🌀 심연의 차원문! (+${healAmt} HP · 타워 ${weakenedTowers}기 사거리-20%)`,
      boss.position,
      '#e879f9',
      { fontSize: 14, scalePop: true },
    );
    this.spawnBossMinion(boss, 'dark_acolyte', portalDist - 12, 0.75);
    this.spawnBossMinion(boss, 'dark_acolyte', portalDist + 12, 0.75);
  }

  private applyDamageToHero(attacker: EnemyInstance, isRanged = false): void {
    const hero = this.state.hero;
    if (!hero || !hero.isAlive) return;
    // Kai's Blade Dance / Lv.50 Invulnerability
    if (hero.bladeDanceTimer > 0 || (hero.invulnerableTimer ?? 0) > 0) {
      return;
    }

    const cfg = HERO_MAP[hero.configId];
    let computed = this.getHeroComputedStats();
    if (!computed) return;

    if (hero.configId === 'kai' && Math.random() < 0.28) {
      this.spawnFloatingText('회피 반격!', hero.position, '#fca5a5');
      this.emitJuice({
        type: 'hero_passive_proc',
        heroPos: { ...hero.position },
        targetPos: { ...attacker.position },
        duration: 0.65,
      });
      this.applyDamageToEnemy(
        attacker,
        Math.round(computed.damage * 1.75),
        'physical',
        'hero',
        { isCrit: true },
      );
      return;
    }

    if (computed.dodgeChance > 0 && Math.random() < computed.dodgeChance) {
      this.spawnFloatingText('💨 회피!', hero.position, '#86efac');
      this.spawnParticles(hero.position, 6, '#86efac', 40, 110, 1.8, 3.4, 0.28, -18);
      return;
    }

    if (hero.configId === 'baldur') {
      this.emitJuice({
        type: 'hero_passive_proc',
        heroPos: { ...hero.position },
        targetPos: { ...attacker.position },
        duration: 0.58,
      });
    }

    // ⚡ Thunder Armor (Equipment): when hit, discharges 28% of hero attack damage as magic shock + 25% slow (2s)!
    if (this.hasEquipped('thunder_armor') && attacker.hp > 0) {
      const taMult = this.getEquipmentLevelMultiplier('thunder_armor');
      const shockDmg = Math.max(1, Math.round(computed.damage * 0.28 * taMult));
      this.applyDamageToEnemy(attacker, shockDmg, 'magic', 'hero', {
        fromPos: hero.position,
        labelPrefix: '⚡뇌전',
        attackStyle: 'elemental',
      });
      if (attacker.hp > 0) {
        this.applyStatusEffect(attacker, 'slow', 2.0, 0.25);
      }
      this.spawnVisualEffect({
        kind: 'line_beam',
        position: { x: hero.position.x, y: hero.position.y - 18 },
        endPosition: { ...attacker.position },
        radius: 5,
        color: '#38bdf8',
        duration: 0.2,
      });
      this.spawnParticles(attacker.position, 5, '#7dd3fc', 40, 120, 1.8, 3.6, 0.28, -20);
    }

    // 💎 Terrak Crystal Carapace Passive + Last Bastion reflection:
    // Always reflects 25% of Terrak's attack damage as crystal thorns + 30% slow (1.5s) to melee attackers;
    // when Last Bastion wall is active, ALSO reflects 50% of incoming melee attack damage!
    if (hero.configId === 'terrak' && !attacker.isFlying && attacker.hp > 0) {
      const thornsRatio = cfg.passive.values.thornsRatio ?? 0.25;
      const thornsSlow = cfg.passive.values.thornsSlow ?? 0.3;
      const thornsSlowDur = cfg.passive.values.thornsSlowDuration ?? 1.5;
      const thornsDmg = Math.max(1, Math.round(computed.damage * thornsRatio));
      this.applyDamageToEnemy(attacker, thornsDmg, 'magic', 'hero', {
        fromPos: hero.position,
        labelPrefix: '💎가시',
        attackStyle: 'magic',
      });
      if (attacker.hp > 0) {
        this.applyStatusEffect(attacker, 'slow', thornsSlowDur, thornsSlow);
      }
      this.spawnParticles(attacker.position, 5, '#c084fc', 35, 110, 1.8, 3.6, 0.28, -18);
    }

    if (hero.configId === 'terrak' && hero.terrakWallTimer > 0 && attacker.hp > 0) {
      const lbSkill = cfg.skills.find((s) => s.id === 'last_bastion');
      const reflectRatio = lbSkill?.values?.reflectRatio ?? 0.5;
      const reflectDmg = Math.max(1, Math.round(attacker.damage * reflectRatio));
      this.applyDamageToEnemy(attacker, reflectDmg, 'magic', 'hero', {
        fromPos: hero.position,
        labelPrefix: '🪞반사',
        attackStyle: 'magic',
      });
      this.spawnParticles(attacker.position, 6, '#e879f9', 45, 130, 2.0, 4.0, 0.3, -20);
    }

    const incomingDmgType = ENEMY_MAP[attacker.configId]?.damageType ?? 'physical';

    let dmg = computeDamage(
      attacker.damage,
      incomingDmgType,
      computed.armor,
      computed.magicResist,
    );
    // Baldur's Unyielding Shout: 50% damage reduction
    if (hero.damageReductionTimer > 0) {
      dmg = Math.max(1, Math.round(dmg * 0.5));
    }
    hero.hp -= dmg;
    hero.outOfCombatTimer = 0;

    if (
      hero.hp > 0 &&
      isRanged &&
      cfg.stats.isMelee &&
      !hero.moveTarget &&
      hero.engagedEnemyIds.length === 0 &&
      !hero.retaliateEnemyId &&
      attacker.hp > 0 &&
      !attacker.isFlying
    ) {
      hero.retaliateEnemyId = attacker.id;
    }

    if (hero.hp <= 0) {
      // ⏳ Rewind Ring: instead of dying, rewind to position & HP from 3s ago (once per wave)!
      if (this.hasEquipped('rewind_ring') && !hero.rewindUsedThisWave) {
        hero.rewindUsedThisWave = true;
        const targetTime = this.state.elapsedTime - 3.0;
        let snap = hero.rewindHistory[0] ?? {
          time: targetTime,
          pos: { ...hero.position },
          hp: Math.round(hero.maxHp * 0.5),
        };
        let bestDiff = Math.abs(snap.time - targetTime);
        for (const entry of hero.rewindHistory) {
          const diff = Math.abs(entry.time - targetTime);
          if (diff < bestDiff) {
            bestDiff = diff;
            snap = entry;
          }
        }
        const deathPos = { ...hero.position };
        this.releaseEnemiesBlockedBy('hero');
        hero.engagedEnemyIds = [];
        hero.moveTarget = null;
        hero.position = { ...snap.pos };
        hero.hp = clamp(
          Math.max(Math.round(hero.maxHp * 0.25), Math.round(snap.hp)),
          1,
          hero.maxHp,
        );
        this.spawnVisualEffect({
          kind: 'teleport',
          position: deathPos,
          radius: 56,
          color: '#fcd34d',
          duration: 0.6,
        });
        this.spawnVisualEffect({
          kind: 'teleport',
          position: { ...hero.position },
          radius: 68,
          color: '#fef08a',
          duration: 0.65,
        });
        this.spawnParticles(hero.position, 24, '#fcd34d', 50, 175, 2.6, 5.2, 0.55, -45);
        this.spawnFloatingText('⏳ 시간 역행! (3초 전 복원)', hero.position, '#fef08a', {
          fontSize: 16,
          scalePop: true,
        });
        this.triggerScreenShake(8, 0.28, 0.018, hero.position);
        this.emitSound('teleport');
        this.emit();
        return;
      }

      hero.hp = 0;
      hero.isAlive = false;
      hero.respawnTimer = cfg.stats.respawnTime;
      this.releaseEnemiesBlockedBy('hero');
      hero.engagedEnemyIds = [];
      this.spawnFloatingText(`${cfg.name} 쓰러짐!`, hero.position, '#f87171');
      this.emit();
    }
  }

  private applyDamageToSoldier(
    soldier: SoldierInstance,
    attacker: EnemyInstance,
    isRanged = false,
  ): void {
    if (!soldier.isAlive || (soldier.invulnerableTimer ?? 0) > 0) return;
    let armor = soldier.armor;
    if (!soldier.isBarricade) {
      const baldurAuraArmor = this.getBaldurAuraBonus(soldier.position);
      if (baldurAuraArmor > 0) {
        armor = Math.min(0.9, armor + baldurAuraArmor);
      }
      for (const other of this.state.soldiers) {
        if (
          other.isBarricade &&
          other.isAlive &&
          dist(other.position, soldier.position) <= (other.auraRadius ?? 150)
        ) {
          armor = Math.min(0.9, armor + (other.auraArmorBonus ?? 0.3));
          break;
        }
      }
    }

    let dmg = computeDamage(
      attacker.damage,
      ENEMY_MAP[attacker.configId]?.damageType ?? 'physical',
      armor,
      0,
    );
    if (soldier.isBarricade) {
      const capPct = CONSUMABLE_MAP.guardian_barricade?.values.maxHitDamagePct ?? 0.15;
      dmg = Math.min(dmg, Math.max(1, Math.round(soldier.maxHp * capPct)));
    } else if (!soldier.isTemporary) {
      dmg = Math.min(dmg, Math.max(1, Math.round(soldier.maxHp * 0.4)));
    }
    soldier.hp -= dmg;
    soldier.outOfCombatTimer = 0;

    // Allied melee units retaliate against ranged attackers by moving to them and attacking
    if (
      soldier.hp > 0 &&
      isRanged &&
      !soldier.isBarricade &&
      !soldier.isArcherUnit &&
      !soldier.engagedEnemyId &&
      attacker.hp > 0 &&
      !attacker.isFlying
    ) {
      soldier.engagedEnemyId = attacker.id;
    }

    if (soldier.hp <= 0) {
      soldier.hp = 0;
      soldier.isAlive = false;
      if (!soldier.isTemporary) {
        if (soldier.heroCloneId) {
          soldier.respawnTimer = HERO_MAP[soldier.heroCloneId]?.stats.respawnTime ?? 14;
        } else if (soldier.isGolem) {
          soldier.respawnTimer = 14.0;
        } else {
          const tower = this.state.towers.find((t) => t.id === soldier.towerId);
          const stats = tower
            ? getTowerStats(tower.type, tower.tier, tower.specializationId)
            : null;
          const baseRespawn = stats?.unitStats?.respawnTime ?? 10;
          soldier.respawnTimer = Math.max(
            2.0,
            baseRespawn * this.state.modifiers.barracksRespawnMult,
          );
        }
      }
      soldier.engagedEnemyId = null;
      this.releaseEnemiesBlockedBy(soldier.id);

      // (Old Tyrant's Crown soldier-death trigger removed; dominion reworked into Gold & Growth)
    }
  }

  private inferAttackStyle(
    damageType: 'physical' | 'magic' | 'true',
    sourceId: string,
  ): AttackStyle {
    if (sourceId === 'hero' && this.state.hero) {
      return (
        HERO_MAP[this.state.hero.configId]?.stats.attackStyle ??
        (damageType === 'magic' ? 'magic' : 'melee')
      );
    }
    if (sourceId && sourceId !== 'consumable' && sourceId !== 'hero') {
      const tower = this.state.towers.find((t) => t.id === sourceId);
      if (tower) {
        return getTowerStats(tower.type, tower.tier, tower.specializationId).attackStyle;
      }
      const soldier = this.state.soldiers.find((s) => s.id === sourceId);
      if (soldier) {
        if (soldier.heroCloneId && HERO_MAP[soldier.heroCloneId]) {
          return HERO_MAP[soldier.heroCloneId].stats.attackStyle;
        }
        if (soldier.isMagicStudent || soldier.heroCloneMagicDamage) return 'magic';
        if (soldier.isArcherUnit) return 'pierce';
        return 'melee';
      }
    }
    return damageType === 'magic' ? 'magic' : 'melee';
  }

  private applyDamageToEnemy(
    enemy: EnemyInstance,
    rawDamage: number,
    damageType: 'physical' | 'magic' | 'true',
    _sourceId: string,
    opts?: {
      isCrit?: boolean;
      armorPen?: number;
      labelPrefix?: string;
      fromPos?: Vec2;
      bypassBansheeImmunity?: boolean;
      attackStyle?: AttackStyle;
    },
  ): void {
    if (enemy.hp <= 0) return;

    const resolvedStyle =
      damageType === 'true'
        ? undefined
        : (opts?.attackStyle ?? this.inferAttackStyle(damageType, _sourceId));
    const affinityMult = getAffinityMultiplier(resolvedStyle, enemy.armorType, damageType);

    if (
      !opts?.bypassBansheeImmunity &&
      ((enemy.configId === 'banshee' && damageType === 'true') ||
        (damageType !== 'true' && affinityMult <= 0))
    ) {
      if (enemy.hitFlashTimer <= 0) {
        enemy.hitFlashTimer = 0.25;
        this.spawnFloatingText('👻 면역', { x: enemy.position.x, y: enemy.position.y - 14 }, '#94a3b8', {
          fontSize: 11,
          vy: -18,
        });
      }
      return;
    }

    const isCrit = opts?.isCrit ?? false;
    const armorPen = opts?.armorPen ?? 0;

    // Account for Curse (-50% physical armor), Armor Shred, and MR Shred
    const hasCurse = enemy.statusEffects.some((s) => s.type === 'curse');
    let maxArmorShred = 0;
    let maxMrShred = 0;
    for (const eff of enemy.statusEffects) {
      if (eff.type === 'armor_shred') {
        maxArmorShred = Math.max(maxArmorShred, eff.potency);
      } else if (eff.type === 'mr_shred') {
        maxMrShred = Math.max(maxMrShred, eff.potency);
      }
    }
    const baseArmorAfterCurse = hasCurse ? enemy.armor * 0.5 : enemy.armor;
    const armorBuff = (enemy.armorBuffTimer ?? 0) > 0 ? (enemy.armorBuffBonus ?? 0) : 0;
    const mrBuff = (enemy.mrBuffTimer ?? 0) > 0 ? (enemy.mrBuffBonus ?? 0) : 0;
    const effectiveArmor = Math.min(0.95, Math.max(0, baseArmorAfterCurse + armorBuff - maxArmorShred));
    const effectiveMr = Math.min(0.95, Math.max(0, enemy.magicResist + mrBuff - maxMrShred));
    const curseDmgMult = hasCurse && damageType === 'magic' ? 1.2 : 1.0;
    const isIgnisAfflictedBonus =
      _sourceId === 'hero' &&
      this.state.hero?.configId === 'ignis' &&
      enemy.statusEffects.some(
        (s) => s.type === 'root' || s.type === 'poison' || s.type === 'mr_shred',
      );
    const ignisAfflictedMult = isIgnisAfflictedBonus
      ? 1 + (HERO_MAP.ignis.passive.values.afflictedDamageBonus ?? 0.3)
      : 1.0;
    const drMult =
      (enemy.damageReductionTimer ?? 0) > 0 ? Math.max(0.1, 1 - (enemy.damageReductionPct ?? 0)) : 1.0;

    const finalDmg = computeDamage(
      Math.round(rawDamage * curseDmgMult * ignisAfflictedMult * drMult),
      damageType,
      effectiveArmor,
      effectiveMr,
      armorPen,
      opts?.bypassBansheeImmunity ? undefined : resolvedStyle,
      enemy.armorType,
    );
    if (finalDmg <= 0) {
      if (enemy.hitFlashTimer <= 0) {
        enemy.hitFlashTimer = 0.25;
        this.spawnFloatingText('👻 면역', { x: enemy.position.x, y: enemy.position.y - 14 }, '#94a3b8', {
          fontSize: 11,
          vy: -18,
        });
      }
      return;
    }

    // Absorb with boss Shield HP first, and reflect fire shards if Obsidian Shell is active
    let hpDmg = finalDmg;
    if ((enemy.shieldHp ?? 0) > 0 && (enemy.shieldTimer ?? 0) > 0) {
      const absorbed = Math.min(enemy.shieldHp ?? 0, hpDmg);
      enemy.shieldHp = Math.max(0, (enemy.shieldHp ?? 0) - absorbed);
      hpDmg -= absorbed;
      if ((enemy.reflectDamagePct ?? 0) > 0 && absorbed > 0) {
        const shardDmg = Math.min(60, Math.max(4, Math.round(absorbed * (enemy.reflectDamagePct ?? 0))));
        const hero = this.state.hero;
        if (
          hero &&
          hero.isAlive &&
          (hero.invulnerableTimer ?? 0) <= 0 &&
          hero.bladeDanceTimer <= 0 &&
          dist(enemy.position, hero.position) <= 160
        ) {
          hero.hp = Math.max(1, hero.hp - shardDmg);
        }
        for (const s of this.state.soldiers) {
          if (s.isAlive && !s.isBarricade && (s.invulnerableTimer ?? 0) <= 0 && dist(enemy.position, s.position) <= 160) {
            s.hp = Math.max(1, s.hp - shardDmg);
          }
        }
      }
    }

    enemy.hp -= hpDmg;
    enemy.hitFlashTimer = 0.08;

    // 🦠 Parasitic Carapace: infect enemies damaged by the Hero with 'spore'
    if (_sourceId === 'hero' && this.hasEquipped('parasitic_carapace')) {
      this.applyStatusEffect(enemy, 'spore', 8.0, 1);
    }

    const hitColor =
      affinityMult >= 1.2
        ? '#fde047'
        : affinityMult <= 0.8
          ? '#94a3b8'
          : damageType === 'magic'
            ? '#d8b4fe'
            : '#fef3c7';
    this.emitJuice({
      type: 'enemy_hit',
      enemyId: enemy.id,
      enemyPos: { ...enemy.position },
      fromPos: opts?.fromPos ?? { x: enemy.position.x - 12, y: enemy.position.y },
      color: hitColor,
      isCrit,
    });

    if (isCrit) {
      this.emitSound('crit');
    }

    // Hero equipment Lifesteal (Vampiric Fang) + Mordred Soul Harvest (22% on basic & skill hits)
    if (_sourceId === 'hero' && finalDmg > 0 && this.state.hero && this.state.hero.isAlive) {
      const heroStats = this.getHeroComputedStats();
      const mordredSteal =
        this.state.hero.configId === 'mordred'
          ? (HERO_MAP.mordred.passive.values.lifestealRatio ?? 0.22)
          : 0;
      const totalLifesteal = (heroStats?.lifestealPct ?? 0) + mordredSteal;
      if (totalLifesteal > 0 && this.state.hero.hp < this.state.hero.maxHp) {
        const leach = Math.max(1, Math.round(finalDmg * totalLifesteal));
        this.state.hero.hp = Math.min(this.state.hero.maxHp, this.state.hero.hp + leach);
      }
    }

    if (enemy.hp <= 0) {
      enemy.hp = 0;
      this.handleEnemyKilled(enemy, _sourceId);
    }
  }

  private handleEnemyKilled(enemy: EnemyInstance, killerSourceId?: string): void {
    const hornGoldMult =
      this.state.modifiers.goldenHornTimer > 0
        ? (CONSUMABLE_MAP.golden_horn?.values.goldMultiplier ?? 2.0)
        : 1.0;
    let goldGain = Math.round(
      enemy.goldReward * this.state.modifiers.goldGainMult * hornGoldMult,
    );

    // Ring of Greed passive aura & Hero Kill/Assist XP!
    if (this.state.hero && this.state.hero.isAlive) {
      const distToHero = dist(this.state.hero.position, enemy.position);
      const computed = this.getHeroComputedStats();
      if (
        computed &&
        computed.auraGoldBonus > 0 &&
        distToHero <= computed.auraGoldRadius
      ) {
        goldGain += Math.round(goldGain * computed.auraGoldBonus);
      }

      if (killerSourceId === 'hero') {
        const xp =
          enemy.archetype === 'boss'
            ? HERO_LEVELING_CONFIG.xpPerBossKill
            : HERO_LEVELING_CONFIG.xpPerDirectKill;
        this.grantHeroXp(xp);
      } else if (distToHero <= HERO_LEVELING_CONFIG.nearbyKillRadius) {
        const xp =
          enemy.archetype === 'boss'
            ? Math.round(HERO_LEVELING_CONFIG.xpPerBossKill * 0.5)
            : HERO_LEVELING_CONFIG.xpPerNearbyKill;
        this.grantHeroXp(xp);
      }

      // 👻 Mordred Soul Harvest: on nearby enemy death (radius 150), +1 soul stack (max 50, +1% dmg/stack) & heal 2% max HP!
      if (this.state.hero.configId === 'mordred') {
        const pv = HERO_MAP.mordred.passive.values;
        const soulRadius = pv.soulRadius ?? 150;
        if (distToHero <= soulRadius) {
          const maxStacks = pv.maxSoulStacks ?? 50;
          const curStacks = this.state.hero.mordredSoulStacks ?? 0;
          const gainedStack = curStacks < maxStacks;
          if (gainedStack) {
            this.state.hero.mordredSoulStacks = curStacks + 1;
          }
          const healAmt = Math.max(1, Math.round(this.state.hero.maxHp * (pv.soulKillHealPct ?? 0.02)));
          this.state.hero.hp = Math.min(this.state.hero.maxHp, this.state.hero.hp + healAmt);
          this.spawnParticles(enemy.position, 6, '#a855f7', 30, 95, 2.0, 3.8, 0.42, -30);
          if (gainedStack) {
            this.spawnFloatingText(
              `👻 영혼 ${curStacks + 1}/${maxStacks} · +${healAmt}`,
              { x: this.state.hero.position.x, y: this.state.hero.position.y - 26 },
              '#d8b4fe',
              { fontSize: 12 },
            );
          } else {
            this.spawnFloatingText(
              `👻 +${healAmt}`,
              { x: this.state.hero.position.x, y: this.state.hero.position.y - 24 },
              '#c084fc',
              { fontSize: 11 },
            );
          }
        }
      }
    }

    for (const s of this.state.soldiers) {
      if (!s.isAlive || !s.heroCloneId) continue;
      if (killerSourceId === s.id) {
        const xp =
          enemy.archetype === 'boss'
            ? HERO_LEVELING_CONFIG.xpPerBossKill
            : HERO_LEVELING_CONFIG.xpPerDirectKill;
        this.grantHeroCloneXp(s, xp);
      } else if (dist(s.position, enemy.position) <= HERO_LEVELING_CONFIG.nearbyKillRadius) {
        const xp =
          enemy.archetype === 'boss'
            ? Math.round(HERO_LEVELING_CONFIG.xpPerBossKill * 0.5)
            : HERO_LEVELING_CONFIG.xpPerNearbyKill;
        this.grantHeroCloneXp(s, xp);
      }
    }

    this.state.gold += goldGain;
    this.state.totalKills += 1;
    this.state.wave.killedInWave += 1;
    this.state.score += goldGain * 10;

    // 🦠 Parasitic Carapace: when a spore-infected enemy dies, spread spores to 2 nearby enemies & heal Hero 3% max HP!
    if (enemy.statusEffects.some((s) => s.type === 'spore')) {
      const spreadTargets = this.state.enemies
        .filter(
          (other) =>
            other.id !== enemy.id &&
            other.hp > 0 &&
            !other.statusEffects.some((s) => s.type === 'spore') &&
            dist(enemy.position, other.position) <= 175 + other.radius,
        )
        .sort((a, b) => dist(enemy.position, a.position) - dist(enemy.position, b.position))
        .slice(0, 2);

      for (const nextHost of spreadTargets) {
        this.applyStatusEffect(nextHost, 'spore', 8.0, 1);
        this.spawnVisualEffect({
          kind: 'line_beam',
          position: { ...enemy.position },
          endPosition: { ...nextHost.position },
          radius: 6,
          color: '#84cc16',
          duration: 0.35,
        });
      }
      this.spawnParticles(enemy.position, 10, '#84cc16', 35, 115, 2.2, 4.2, 0.42, -30);

      if (this.state.hero && this.state.hero.isAlive) {
        const pMult = this.hasEquipped('parasitic_carapace')
          ? this.getEquipmentLevelMultiplier('parasitic_carapace')
          : 1;
        const healAmt = Math.max(1, Math.round(this.state.hero.maxHp * 0.04 * pMult));
        this.state.hero.hp = Math.min(this.state.hero.maxHp, this.state.hero.hp + healAmt);
        this.spawnFloatingText(`🦠+${healAmt}`, this.state.hero.position, '#a3e635', {
          fontSize: 12,
        });
      }
    }

    if (enemy.blockedByKind === 'soldier' && enemy.blockedById) {
      const soldier = this.state.soldiers.find((s) => s.id === enemy.blockedById);
      if (soldier && soldier.engagedEnemyId === enemy.id) {
        soldier.engagedEnemyId = null;
      }
    } else if (enemy.blockedByKind === 'hero' && this.state.hero) {
      this.state.hero.engagedEnemyIds = this.state.hero.engagedEnemyIds.filter(
        (id) => id !== enemy.id,
      );
    }

    // Death shard particles, persistent ground residue, Boss Hit-Stop & coin chime
    const enemyCfg = ENEMY_MAP[enemy.configId];
    const shardCount = enemy.archetype === 'boss' ? 24 : 9;
    this.spawnParticles(
      enemy.position,
      shardCount,
      enemyCfg?.color ?? '#f8fafc',
      45,
      enemy.archetype === 'boss' ? 210 : 135,
      2.5,
      enemy.archetype === 'boss' ? 6.5 : 4.5,
      0.5,
      180,
    );
    this.emitJuice({
      type: 'enemy_killed',
      position: { ...enemy.position },
      color: enemyCfg?.color ?? '#64748b',
      isBoss: enemy.archetype === 'boss',
    });
    if (enemy.archetype === 'boss') {
      this.triggerHitStop(0.08);
      this.triggerScreenShake(14, 0.5, 0.035, enemy.position);
      // Boss Kill Loot Roll: 1 / (total equipment cards + 1) chance for Diamonds (200~500), otherwise Equipment
      const rollIdx = Math.floor(Math.random() * (BASE_EQUIPMENT_LIST.length + 1));
      if (rollIdx < BASE_EQUIPMENT_LIST.length) {
        const rolledEquip = BASE_EQUIPMENT_LIST[rollIdx];
        this.grantEquipmentItem(rolledEquip.id, enemy.position, '보스 처치 전리품');
      } else {
        const bossDiamonds = 200 + Math.floor(Math.random() * 301);
        this.grantDiamonds(bossDiamonds);
        this.spawnFloatingText(
          `💎 보스 전리품! +${bossDiamonds} 다이아몬드`,
          { x: enemy.position.x, y: enemy.position.y - 26 },
          '#38bdf8',
          { fontSize: 15, scalePop: true },
        );
        this.emitSound('reward');
      }
    } else if (enemy.archetype === 'rusher') {
      this.spawnVisualEffect({
        kind: 'explosion',
        position: { ...enemy.position },
        radius: 46,
        color: '#fb923c',
        duration: 0.28,
      });
      this.emitSound('explosion');
    }

    if (enemy.configId === 'zombie_runner' || enemy.configId === 'zombie_brute') {
      const diffMult = this.state.stageDifficultyMult ?? 1;
      const hpScale = enemyCfg ? enemy.maxHp / Math.max(1, enemyCfg.maxHp * diffMult) : 1;
      const damageScale = enemyCfg ? enemy.damage / Math.max(1, enemyCfg.damage * diffMult) : 1;
      const goldScale = enemyCfg ? enemy.goldReward / Math.max(1, enemyCfg.goldReward) : 1;
      this.pendingZombieRevives.push({
        waveNumber: enemy.waveNumber,
        pathId: enemy.pathId,
        distanceTraveled: enemy.distanceTraveled,
        position: { ...enemy.position },
        hpScale,
        damageScale,
        goldScale,
        remaining: 3.0,
      });
      this.spawnVisualEffect({
        kind: 'zombie_revive',
        position: { ...enemy.position },
        radius: Math.max(16, enemy.radius + 4),
        color: '#34d399',
        duration: 3.0,
      });
    }

    this.emitSound('coin');
    this.emit();
  }

  private releaseEnemiesBlockedBy(blockerId: string): void {
    for (const enemy of this.state.enemies) {
      if (enemy.blockedById === blockerId) {
        enemy.blockedById = null;
        enemy.blockedByKind = null;
      }
    }
  }

  private spawnProjectile(
    params: Omit<Projectile, 'id' | 'position' | 'progress' | 'duration' | 'elapsed' | 'trail'>,
  ): void {
    const baseDistance = Math.max(12, dist(params.origin, params.targetPos));
    const distance =
      params.kind === 'missile'
        ? baseDistance + Math.max(90, params.arcHeight)
        : baseDistance;
    const duration = Math.max(
      params.kind === 'missile' ? 0.36 : 0.08,
      distance / params.speed,
    );
    const autoPrism =
      params.sourceId === 'hero' &&
      params.bouncesRemaining === undefined &&
      params.splashRadius === 0 &&
      this.hasEquipped('refraction_prism');
    const isGroundImpact =
      params.kind === 'shell' || params.kind === 'boulder' || params.kind === 'nuke_missile';
    let visualTargetYOffset = params.visualTargetYOffset ?? 0;
    if (!isGroundImpact && params.visualTargetYOffset === undefined && params.targetEnemyId) {
      const target = this.state.enemies.find((e) => e.id === params.targetEnemyId);
      if (target) {
        visualTargetYOffset = target.isFlying ? -39 : -15;
      }
    }
    const visualTargetPos =
      params.visualTargetPos ??
      (visualTargetYOffset !== 0
        ? { x: params.targetPos.x, y: params.targetPos.y + visualTargetYOffset }
        : undefined);
    this.state.projectiles.push({
      ...params,
      visualTargetYOffset,
      visualTargetPos,
      visualPosition: { ...params.origin },
      bouncesRemaining: autoPrism ? 3 : params.bouncesRemaining,
      bounceDecay: autoPrism ? 0.85 : params.bounceDecay,
      hitEnemyIds:
        params.hitEnemyIds ?? (autoPrism && params.targetEnemyId ? [params.targetEnemyId] : undefined),
      id: this.nextId('proj'),
      position: { ...params.origin },
      progress: 0,
      duration,
      elapsed: 0,
      trail: [{ ...params.origin }],
    });

    if (params.kind === 'arrow' || params.kind === 'axe') {
      this.emitSound('arrow');
    } else if (params.kind === 'bolt' || params.kind === 'beam') {
      this.emitSound('magic');
    } else if (params.kind === 'hero_shot') {
      this.emitSound(params.damageType === 'magic' ? 'magic' : 'arrow');
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.state.projectiles.length - 1; i >= 0; i--) {
      const p = this.state.projectiles[i];
      p.elapsed += dt;

      if (p.targetEnemyId && p.kind !== 'shell') {
        let target = this.state.enemies.find((e) => e.id === p.targetEnemyId && e.hp > 0);
        if (!target && p.kind === 'missile') {
          target = this.state.enemies
            .filter((e) => e.hp > 0 && e.isFlying)
            .sort((a, b) => dist(p.position, a.position) - dist(p.position, b.position))[0];
          if (target) {
            p.targetEnemyId = target.id;
          }
        }
        if (target) {
          p.targetPos = { ...target.position };
          if (p.kind !== 'boulder' && p.kind !== 'nuke_missile') {
            p.visualTargetYOffset = target.isFlying || p.kind === 'missile' ? -39 : -15;
          }
        } else if (p.kind === 'missile') {
          p.visualTargetYOffset = -39;
        }
      }

      const prevPos = { ...p.position };
      const t = clamp(p.elapsed / p.duration, 0, 1);
      p.progress = t;
      if (p.kind !== 'bullet' && p.kind !== 'du_bullet') {
        const yOff = p.visualTargetYOffset ?? 0;
        p.visualTargetPos =
          yOff !== 0 ? { x: p.targetPos.x, y: p.targetPos.y + yOff } : undefined;
      }
      const visTarget = p.visualTargetPos ?? p.targetPos;
      if (p.kind === 'missile') {
        // Vertical takeoff directly above turret, then smooth turn toward airborne target
        const climb = Math.max(90, Math.min(165, p.arcHeight > 0 ? p.arcHeight : 115));
        const u = 1 - t;
        const b0 = u * u * u;
        const b1 = 3 * u * u * t;
        const b2 = 3 * u * t * t;
        const b3 = t * t * t;
        const p1y = p.origin.y - climb;
        const p2x = p.origin.x + (visTarget.x - p.origin.x) * 0.45;
        const p2y =
          visTarget.y < p1y
            ? visTarget.y + (p1y - visTarget.y) * 0.35
            : p1y;
        p.visualPosition = {
          x: b0 * p.origin.x + b1 * p.origin.x + b2 * p2x + b3 * visTarget.x,
          y: b0 * p.origin.y + b1 * p1y + b2 * p2y + b3 * visTarget.y,
        };
        const gp2y =
          p.targetPos.y < p1y
            ? p.targetPos.y + (p1y - p.targetPos.y) * 0.35
            : p1y;
        p.position = {
          x: b0 * p.origin.x + b1 * p.origin.x + b2 * p2x + b3 * p.targetPos.x,
          y: b0 * p.origin.y + b1 * p1y + b2 * gp2y + b3 * p.targetPos.y,
        };
      } else {
        const arcOffset = Math.sin(t * Math.PI) * p.arcHeight;
        p.position = {
          x: p.origin.x + (p.targetPos.x - p.origin.x) * t,
          y: p.origin.y + (p.targetPos.y - p.origin.y) * t - arcOffset,
        };
        p.visualPosition = {
          x: p.origin.x + (visTarget.x - p.origin.x) * t,
          y: p.origin.y + (visTarget.y - p.origin.y) * t - arcOffset,
        };
      }
      p.trail.push({ ...p.visualPosition });
      const maxTrail = p.kind === 'bullet' ? 4 : p.kind === 'missile' ? 12 : 8;
      if (p.trail.length > maxTrail) {
        p.trail.shift();
      }

      // Piercing Sniper Rifle Bullet, Lv.25+ DU Shell & Hwacha piercing arrows: hits enemies in real time along flight path!
      if (
        p.kind === 'bullet' ||
        p.kind === 'du_bullet' ||
        (p.kind === 'arrow' && p.pierceRemaining !== undefined)
      ) {
        const isDuShell = p.kind === 'du_bullet';
        const alreadyHit = p.hitEnemyIds ?? (p.hitEnemyIds = []);
        let pierceLeft = p.pierceRemaining ?? 1;
        const crossed = this.state.enemies
          .filter((e) => {
            if (e.hp <= 0 || alreadyHit.includes(e.id)) return false;
            const seg = projectPointToSegment(e.position, prevPos, p.position);
            return seg.distance <= (isDuShell ? 24 : 20) + e.radius;
          })
          .sort((a, b) => dist(prevPos, a.position) - dist(prevPos, b.position));

        for (const hitEnemy of crossed) {
          if (pierceLeft <= 0.001) break;
          const isFirstHit = alreadyHit.length === 0;
          alreadyHit.push(hitEnemy.id);

          if (isDuShell) {
            if (hitEnemy.archetype === 'boss') {
              pierceLeft -= 1;
              this.spawnParticles(hitEnemy.position, 10, '#bef264', 55, 165, 2.2, 4.4, 0.32, 10);
              const bossDmg = Math.max(1, Math.round(hitEnemy.hp * 0.1));
              this.applyDamageToEnemy(hitEnemy, bossDmg, 'true', p.sourceId, {
                isCrit: true,
                labelPrefix: '☢️우라늄10%',
                fromPos: prevPos,
              });
            } else {
              const mult = getAffinityMultiplier(
                p.attackStyle ?? 'pierce',
                hitEnemy.armorType,
                'physical',
              );
              if (mult <= 0) {
                this.spawnFloatingText('🛡️ 면역', hitEnemy.position, '#cbd5e1', {
                  fontSize: 13,
                });
                continue;
              }
              const cost = 1 / mult;
              if (pierceLeft + 1e-6 < cost * 0.5) {
                pierceLeft = 0;
                break;
              }
              pierceLeft -= cost;
              this.spawnParticles(hitEnemy.position, 10, '#bef264', 55, 165, 2.2, 4.4, 0.32, 10);
              hitEnemy.hp = 0;
              this.spawnFloatingText('☢️ 즉사!', hitEnemy.position, '#bef264', {
                fontSize: 16,
                scalePop: true,
              });
              this.emitSound('crit');
              this.handleEnemyKilled(hitEnemy, p.sourceId);
            }
            continue;
          }

          pierceLeft--;

          // Crisp metallic impact sparks
          this.spawnParticles(hitEnemy.position, 5, p.isHeadshot ? '#fde047' : '#fb923c', 45, 130, 1.6, 3.2, 0.22, 15);

          if (
            p.isHeadshot &&
            isFirstHit &&
            hitEnemy.archetype !== 'boss' &&
            (hitEnemy.hp / hitEnemy.maxHp <= 0.35 || Math.random() < 0.3)
          ) {
            hitEnemy.hp = 0;
            this.spawnFloatingText('💀 즉사 헤드샷!', hitEnemy.position, '#fde047', {
              fontSize: 16,
              scalePop: true,
            });
            this.emitSound('crit');
            this.handleEnemyKilled(hitEnemy);
            continue;
          }

          this.applyDamageToEnemy(hitEnemy, p.damage, 'physical', p.sourceId, {
            isCrit: p.isHeadshot,
            armorPen: p.armorPenetration ?? 0.25,
            labelPrefix: p.isHeadshot ? '헤드샷' : alreadyHit.length > 1 ? '관통' : undefined,
            fromPos: prevPos,
            attackStyle: p.attackStyle,
          });
        }

        p.pierceRemaining = pierceLeft;
        if (pierceLeft <= 0.001 || t >= 1) {
          this.state.projectiles.splice(i, 1);
        }
        continue;
      }

      // Piercing Sylvia Basic Attack arrow: pierces enemies along flight path up to pierceRemaining
      if (p.kind === 'hero_shot' && p.pierceRemaining !== undefined) {
        const alreadyHit = p.hitEnemyIds ?? (p.hitEnemyIds = []);
        let pierceLeft = p.pierceRemaining;
        const crossed = this.state.enemies
          .filter((e) => {
            if (e.hp <= 0 || alreadyHit.includes(e.id)) return false;
            const seg = projectPointToSegment(e.position, prevPos, p.position);
            return seg.distance <= 18 + e.radius;
          })
          .sort((a, b) => dist(prevPos, a.position) - dist(prevPos, b.position));

        for (const hitEnemy of crossed) {
          if (pierceLeft <= 0) break;
          const hitIdx = alreadyHit.length;
          alreadyHit.push(hitEnemy.id);
          pierceLeft--;
          const falloffMult = Math.max(0.1, 1 - hitIdx * 0.1);
          const hitDmg = Math.max(1, Math.round(p.damage * falloffMult));
          this.spawnParticles(hitEnemy.position, 4, p.color || '#86efac', 40, 120, 1.5, 3.0, 0.2, 10);
          this.applyDamageToEnemy(hitEnemy, hitDmg, p.damageType, p.sourceId, {
            isCrit: p.isCrit,
            armorPen: p.armorPenetration,
            labelPrefix: hitIdx > 0 ? '관통' : undefined,
            fromPos: prevPos,
            attackStyle: p.attackStyle,
          });
          if (p.slowOnHitRatio && p.slowOnHitDuration && hitEnemy.hp > 0) {
            this.applyStatusEffect(hitEnemy, 'slow', p.slowOnHitDuration, p.slowOnHitRatio);
          }
        }

        p.pierceRemaining = pierceLeft;
        if (pierceLeft <= 0 || t >= 1) {
          this.state.projectiles.splice(i, 1);
        }
        continue;
      }

      if (t >= 1) {
        this.resolveProjectileImpact(p);
        this.state.projectiles.splice(i, 1);
      }
    }
  }

  private resolveProjectileImpact(p: Projectile): void {
    if (p.kind === 'boulder' && p.damageType !== 'physical') {
      const r = p.splashRadius > 0 ? p.splashRadius : 85;
      const stunDur = p.boulderStunDuration ?? 1.0;
      const zoneDur = p.boulderZoneDuration ?? 7.0;
      const zoneDps = p.boulderZoneDps ?? 25;
      const slowRatio = p.boulderSlowRatio ?? 0.6;
      const tickInterval = 0.5;
      let hits = 0;

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        if (dist(p.targetPos, enemy.position) <= r + enemy.radius) {
          this.applyDamageToEnemy(enemy, p.damage, p.damageType, p.sourceId, {
            fromPos: p.targetPos,
            isCrit: true,
            labelPrefix: '🪨마력바위',
            attackStyle: p.attackStyle,
          });
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'stun', stunDur, 1);
            this.applyStatusEffect(enemy, 'slow', 1.4, slowRatio);
          }
          hits++;
        }
      }

      this.state.zones.push({
        id: this.nextId('zone'),
        kind: 'crystal_zone',
        position: { ...p.targetPos },
        radius: r,
        remaining: zoneDur,
        duration: zoneDur,
        tickTimer: tickInterval,
        tickInterval,
        damagePerTick: Math.round(zoneDps * tickInterval),
        damageType: 'magic',
        attackStyle: 'magic',
        slowRatio,
        sourceId: p.sourceId,
      });

      this.spawnVisualEffect({
        kind: 'boulder_shatter',
        position: { ...p.targetPos },
        radius: r,
        color: '#a855f7',
        duration: zoneDur,
      });
      this.spawnParticles(p.targetPos, 30, '#a855f7', 70, 220, 3.0, 6.0, 0.6, -40);
      this.spawnParticles(p.targetPos, 18, '#f0abfc', 55, 175, 2.4, 5.0, 0.52, -30);
      this.spawnFloatingText(
        `🪨 마력 바위 착탄! (${hits}명 · 7s 수정 구역)`,
        p.targetPos,
        '#e9d5ff',
        { fontSize: 15, scalePop: true },
      );
      if (hits > 0) this.triggerHitStop(0.055);
      this.triggerScreenShake(10, 0.3, 0.02, p.targetPos);
      this.emitSound('explosion');
      return;
    }

    if (p.kind === 'nuke_missile') {
      const nukeRadius = p.splashRadius || 400;
      let hitCount = 0;
      for (const enemy of [...this.state.enemies]) {
        if (enemy.hp <= 0) continue;
        const d = dist(p.targetPos, enemy.position);
        if (d <= nukeRadius + enemy.radius) {
          let zoneDmg = 100000;
          let labelPrefix = '☢️핵충격';
          if (d <= 120 + enemy.radius) {
            zoneDmg = 1000000;
            labelPrefix = '☢️핵직격';
          } else if (d <= 260 + enemy.radius) {
            zoneDmg = 200000;
            labelPrefix = '☢️핵폭풍';
          }
          this.applyDamageToEnemy(enemy, zoneDmg, p.damageType, p.sourceId, {
            fromPos: p.targetPos,
            isCrit: true,
            labelPrefix,
          });
          hitCount++;
        }
      }

      const existingFallout = this.state.zones.find(
        (z) => z.kind === 'nuke_zone' && z.sourceId === p.sourceId,
      );
      if (existingFallout) {
        existingFallout.position = { ...p.targetPos };
        existingFallout.radius = nukeRadius;
        existingFallout.remaining = 10.0;
        existingFallout.duration = 10.0;
        existingFallout.tickTimer = 2.0;
        existingFallout.tickInterval = 2.0;
      } else {
        this.state.zones.push({
          id: this.nextId('zone'),
          kind: 'nuke_zone',
          position: { ...p.targetPos },
          radius: nukeRadius,
          remaining: 10.0,
          duration: 10.0,
          tickTimer: 2.0,
          tickInterval: 2.0,
          damagePerTick: 0,
          hpPctPerTick: 0.05,
          damageType: 'true',
          slowRatio: 0,
          sourceId: p.sourceId,
        });
      }

      this.spawnVisualEffect({
        kind: 'nuke_explosion',
        position: { ...p.targetPos },
        radius: nukeRadius,
        color: '#facc15',
        duration: 1.65,
      });
      this.spawnParticles(p.targetPos, 48, '#fb923c', 80, 260, 4.0, 9.0, 0.9, 60);
      this.spawnParticles(p.targetPos, 32, '#bef264', 55, 190, 3.0, 6.5, 0.85, -35);
      this.spawnFloatingText(
        `☢️ 핵 미사일 착탄! (${hitCount}명 · 10초 방사능)`,
        p.targetPos,
        '#fde047',
        { fontSize: 18, scalePop: true },
      );
      this.triggerHitStop(0.08);
      this.triggerScreenShake(18, 0.65, 0.035, p.targetPos);
      this.emitSound('explosion');
      return;
    }

    if (p.splashRadius > 0) {
      if (p.kind === 'bolt' || p.kind === 'chrono_orb') {
        this.spawnParticles(
          p.targetPos,
          10,
          p.kind === 'chrono_orb' ? '#22d3ee' : '#fb923c',
          45,
          135,
          2.2,
          4.5,
          0.38,
          40,
        );
        this.emitSound('magic');
      } else {
        const isAirburst = p.kind === 'missile';
        const impactFxPos = isAirburst
          ? (p.visualTargetPos ?? { x: p.targetPos.x, y: p.targetPos.y - 39 })
          : p.targetPos;
        this.spawnVisualEffect({
          kind: 'explosion',
          position: { ...impactFxPos },
          radius: p.splashRadius,
          color: p.kind === 'boulder' ? '#a8a29e' : p.color,
          duration: 0.34,
        });
        this.spawnParticles(
          impactFxPos,
          p.splashRadius >= 95 ? 16 : 9,
          p.kind === 'boulder' ? '#a8a29e' : '#fb923c',
          55,
          175,
          2.5,
          5.5,
          0.45,
          120,
        );
        this.emitJuice({
          type: 'explosion',
          position: { ...impactFxPos },
          radius: p.splashRadius,
          isMeteor: false,
          isHeavy: p.splashRadius >= 95,
          isAirburst,
        });
        this.emitSound('explosion');
      }

      const isAirburst = p.kind === 'missile';
      const domain = p.kind === 'shell' || p.kind === 'inferno_shot' ? 'ground' : isAirburst ? 'air' : 'both';
      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        if (!canTargetEnemy(domain, enemy)) continue;
        const d = dist(p.targetPos, enemy.position);
        if (d <= p.splashRadius + enemy.radius) {
          const falloff = d <= p.splashRadius * 0.45 ? 1 : 0.72;
          this.applyDamageToEnemy(
            enemy,
            Math.round(p.damage * falloff),
            p.damageType,
            p.sourceId,
            {
              armorPen: p.armorPenetration ?? 0,
              fromPos: p.targetPos,
              attackStyle: p.attackStyle,
            },
          );
          if (p.applyCurse && enemy.hp > 0) {
            this.applyStatusEffect(
              enemy,
              'curse',
              p.curseDuration ?? 4.0,
              p.curseDps ?? 18,
            );
          }
          if (p.applyBurn && enemy.hp > 0) {
            this.applyStatusEffect(
              enemy,
              'burn',
              p.burnDuration ?? 3.5,
              p.burnDps ?? 18,
            );
          }
          if (p.applyArmorShred && p.applyArmorShred > 0 && enemy.hp > 0) {
            this.applyStatusEffect(
              enemy,
              'armor_shred',
              p.armorShredDuration ?? 3.5,
              p.applyArmorShred,
            );
          }
          if (p.slowOnHitRatio && p.slowOnHitRatio > 0 && enemy.hp > 0) {
            this.applyStatusEffect(
              enemy,
              'slow',
              p.slowOnHitDuration ?? 1.2,
              p.slowOnHitRatio,
            );
          }
          if (
            p.catapultStunChance &&
            p.catapultStunChance > 0 &&
            enemy.hp > 0 &&
            Math.random() < p.catapultStunChance
          ) {
            this.applyStatusEffect(enemy, 'stun', p.catapultStunDuration ?? 0.8, 1);
            if (p.catapultKnockback && p.catapultKnockback > 0 && enemy.archetype !== 'boss') {
              enemy.distanceTraveled = Math.max(0, enemy.distanceTraveled - p.catapultKnockback);
              enemy.position = this.pathSystem.samplePosition(enemy.pathId, enemy.distanceTraveled);
            }
          }
        }
      }
      return;
    }

    let target = p.targetEnemyId
      ? this.state.enemies.find((e) => e.id === p.targetEnemyId && e.hp > 0)
      : null;

    if (!target) {
      target =
        this.state.enemies.find(
          (e) => e.hp > 0 && dist(e.position, p.targetPos) <= e.radius + 18,
        ) ?? null;
    }

    if (target) {
      if (
        p.canExecuteNonBoss &&
        target.archetype !== 'boss' &&
        (target.hp / target.maxHp <= 0.35 || Math.random() < 0.3)
      ) {
        target.hp = 0;
        this.spawnFloatingText('💀 즉사 헤드샷!', target.position, '#fde047', {
          fontSize: 16,
          scalePop: true,
        });
        this.emitSound('crit');
        this.handleEnemyKilled(target);
        return;
      }

      let hitDamage = p.damage;
      if (p.maxHpPctDamage && p.maxHpPctDamage > 0) {
        const pct =
          target.archetype === 'boss'
            ? (p.maxHpBossPctDamage ?? p.maxHpPctDamage * 0.5)
            : p.maxHpPctDamage;
        const maxHpBonus = Math.min(Math.round(p.damage * 2.0), Math.round(target.maxHp * pct));
        hitDamage += maxHpBonus;
      }

      this.applyDamageToEnemy(target, hitDamage, p.damageType, p.sourceId, {
        isCrit: p.isCrit,
        armorPen: p.armorPenetration ?? 0,
        labelPrefix: p.isCrit ? '헤드샷' : undefined,
        fromPos: p.origin,
        attackStyle: p.attackStyle,
      });
      if (target.hp > 0 && p.slowOnHitRatio && p.slowOnHitDuration) {
        this.applyStatusEffect(target, 'slow', p.slowOnHitDuration, p.slowOnHitRatio);
      }

      if (p.isHeroBasicAttack && p.sourceId === 'hero' && this.state.hero) {
        const h = this.state.hero;
        // 🧪 Alchemist 1st Passive (Acid Corrosion): basic hit shreds 22% armor & MR for 3.5s + 40% splash in 45px!
        if (h.configId === 'alchemist') {
          const aCfg = HERO_MAP.alchemist;
          const shred = aCfg.passive.values.shred ?? 0.22;
          const shredDur = aCfg.passive.values.shredDuration ?? 3.5;
          const splashR = aCfg.passive.values.splashRadius ?? 45;
          const splashDmg = Math.max(1, Math.round(p.damage * (aCfg.passive.values.splashRatio ?? 0.4)));
          if (target.hp > 0) {
            this.applyStatusEffect(target, 'curse', shredDur, shred);
            this.applyStatusEffect(target, 'mr_shred', shredDur, shred);
          }
          for (const other of this.state.enemies) {
            if (other.id === target.id || other.hp <= 0) continue;
            if (dist(target.position, other.position) <= splashR + other.radius) {
              this.applyDamageToEnemy(other, splashDmg, 'magic', 'hero', {
                fromPos: target.position,
                labelPrefix: '산성',
                attackStyle: 'chemical',
              });
            }
          }
          this.spawnParticles(target.position, 8, '#4ade80', 40, 125, 2.0, 4.0, 0.32, -20);
        }
        // ☀️ Horus 1st Passive (Sun Disc Radiance): 45% solar splash + 25% slow in 65px!
        if (h.configId === 'horus') {
          const hCfg = HERO_MAP.horus;
          const splashR = hCfg.passive.values.splashRadius ?? 65;
          const splashDmg = Math.max(1, Math.round(p.damage * (hCfg.passive.values.splashRatio ?? 0.45)));
          const slowRatio = hCfg.passive.values.slowRatio ?? 0.25;
          const slowDur = hCfg.passive.values.slowDuration ?? 2.0;
          if (target.hp > 0) {
            this.applyStatusEffect(target, 'slow', slowDur, slowRatio);
          }
          for (const other of this.state.enemies) {
            if (other.id === target.id || other.hp <= 0) continue;
            if (dist(target.position, other.position) <= splashR + other.radius) {
              this.applyDamageToEnemy(other, splashDmg, 'magic', 'hero', {
                fromPos: target.position,
                labelPrefix: '☀️태양',
                attackStyle: 'magic',
              });
              if (other.hp > 0) {
                this.applyStatusEffect(other, 'slow', slowDur, slowRatio);
              }
            }
          }
          this.spawnParticles(target.position, 8, '#facc15', 40, 130, 2.0, 4.2, 0.3, -20);
        }
        if (this.hasEquipped('shadow_step_charm')) {
          this.equipDoubleStrikeCounter++;
          if (this.equipDoubleStrikeCounter >= 3) {
            this.equipDoubleStrikeCounter = 0;
            const strikeDmg = Math.max(1, Math.round(p.damage * 0.75 * this.getEquipmentLevelMultiplier('shadow_step_charm')));
            if (target.hp > 0) {
              this.applyDamageToEnemy(target, strikeDmg, 'true', 'hero', {
                fromPos: h.position,
                isCrit: true,
                labelPrefix: '⚡일섬',
              });
              this.spawnParticles(target.position, 8, '#f87171', 50, 155, 2.2, 4.4, 0.3, -15);
            }
          }
        }
        if (this.hasEquipped('soul_reaper_relic')) {
          this.equipSoulReaperCounter++;
          if (this.equipSoulReaperCounter >= 3) {
            this.equipSoulReaperCounter = 0;
            const srMult = this.getEquipmentLevelMultiplier('soul_reaper_relic');
            const harvestHeal = Math.round(45 * srMult);
            const harvestDmg = Math.max(1, Math.round(p.damage * 0.85 * srMult));
            h.hp = Math.min(h.maxHp, h.hp + harvestHeal);
            for (const other of this.state.enemies) {
              if (other.hp <= 0 || other.id === target.id) continue;
              if (dist(h.position, other.position) <= 115 + other.radius) {
                this.applyDamageToEnemy(other, harvestDmg, 'magic', 'hero', {
                  fromPos: h.position,
                  labelPrefix: '영혼수확',
                  attackStyle: 'magic',
                });
              }
            }
            this.spawnVisualEffect({
              kind: 'ring',
              position: { ...h.position },
              radius: 115,
              color: '#4ade80',
              duration: 0.4,
            });
          }
        }
        if (this.hasEquipped('earthshaker_gauntlet')) {
          this.equipEarthshakerCounter++;
          if (this.equipEarthshakerCounter >= 3) {
            this.equipEarthshakerCounter = 0;
            const egMult = this.getEquipmentLevelMultiplier('earthshaker_gauntlet');
            const slamDmg = Math.max(1, Math.round(p.damage * 1.35 * egMult));
            for (const other of this.state.enemies) {
              if (other.hp <= 0 || other.isFlying) continue;
              if (dist(target.position, other.position) <= 100 + other.radius) {
                if (other.id !== target.id) {
                  this.applyDamageToEnemy(other, slamDmg, 'physical', 'hero', {
                    fromPos: target.position,
                    labelPrefix: '대지강타',
                    attackStyle: 'melee',
                  });
                }
                if (other.hp > 0) {
                  this.applyStatusEffect(other, 'stun', 0.7, 1);
                }
              }
            }
            this.spawnVisualEffect({
              kind: 'quake_slam',
              position: { ...target.position },
              radius: 100,
              color: '#f8fafc',
              duration: 0.44,
            });
          }
        }
      }

      // 🪞 Refraction Prism: bounce non-piercing hero projectile to nearest unhit enemy (up to 3 bounces, -15% damage per bounce)
      if ((p.bouncesRemaining ?? 0) > 0) {
        const alreadyHit = new Set(p.hitEnemyIds ?? []);
        alreadyHit.add(target.id);
        let nextTarget: EnemyInstance | null = null;
        let bestDist = Infinity;
        for (const candidate of this.state.enemies) {
          if (candidate.hp <= 0 || alreadyHit.has(candidate.id)) continue;
          const d = dist(target.position, candidate.position);
          if (d <= 210 + candidate.radius && d < bestDist) {
            bestDist = d;
            nextTarget = candidate;
          }
        }
        if (nextTarget) {
          const decay = p.bounceDecay ?? 0.85;
          const nextDmg = Math.max(1, Math.round(p.damage * decay));
          alreadyHit.add(nextTarget.id);
          this.spawnVisualEffect({
            kind: 'ring',
            position: { ...target.position },
            radius: 22,
            color: '#67e8f9',
            duration: 0.25,
          });
          this.spawnProjectile({
            kind: p.kind,
            origin: { ...target.position },
            targetPos: { ...nextTarget.position },
            targetEnemyId: nextTarget.id,
            speed: Math.max(580, p.speed * 1.1),
            damage: nextDmg,
            damageType: p.damageType,
            attackStyle: p.attackStyle,
            splashRadius: 0,
            color: '#67e8f9',
            arcHeight: 4,
            sourceId: p.sourceId,
            armorPenetration: p.armorPenetration,
            applyPoison: p.applyPoison,
            poisonDuration: p.poisonDuration,
            poisonDps: p.poisonDps,
            isCrit: false,
            isHeroBasicAttack: false,
            bouncesRemaining: (p.bouncesRemaining ?? 1) - 1,
            bounceDecay: decay,
            hitEnemyIds: Array.from(alreadyHit),
          });
        }
      }

      // Ranger / Tempest Volley Poison Arrows (supports stacking poison when p.stackPoison is true!)
      if (p.applyPoison && target.hp > 0) {
        const pDur = p.poisonDuration ?? 3.0;
        const pDps = p.poisonDps ?? 14;
        if (p.stackPoison) {
          const existingPoison = target.statusEffects.find((s) => s.type === 'poison');
          if (existingPoison) {
            existingPoison.remaining = Math.max(existingPoison.remaining, pDur);
            existingPoison.duration = Math.max(existingPoison.duration, pDur);
            existingPoison.potency = Math.min(pDps * 12, existingPoison.potency + pDps);
          } else {
            this.applyStatusEffect(target, 'poison', pDur, pDps);
          }
        } else {
          this.applyStatusEffect(target, 'poison', pDur, pDps);
        }
      }

      // Projectile Armor Shred (e.g., Sylvia's Tempest Volley 30% armor shred for 5s)
      if (p.applyArmorShred && p.applyArmorShred > 0 && target.hp > 0) {
        this.applyStatusEffect(target, 'armor_shred', p.armorShredDuration ?? 5.0, p.applyArmorShred);
      }

      // Arcane Wizard Magic Resist Shred (-20% MR for 4s)
      if (p.applyMrShred && target.hp > 0) {
        this.applyStatusEffect(target, 'mr_shred', 4.0, 0.2);
      }

      // Sorcerer AoE Curse of Weakness (-50% physical armor + +20% magic dmg + scaling magic DPS)
      if (p.applyCurse) {
        const curseRadius = p.curseSplashRadius ?? 68;
        const curseDur = p.curseDuration ?? 4.0;
        const curseDps = p.curseDps ?? 18;
        for (const enemy of this.state.enemies) {
          if (enemy.hp > 0) {
            if (dist(target.position, enemy.position) <= curseRadius + enemy.radius) {
              this.applyStatusEffect(enemy, 'curse', curseDur, curseDps);
            }
          }
        }
        this.spawnVisualEffect({
          kind: 'ring',
          position: { ...target.position },
          radius: curseRadius,
          color: '#fb923c',
          duration: 0.35,
        });
      }
    }
  }

  private spawnVisualEffect(params: {
    kind: GameState['effects'][number]['kind'];
    position: Vec2;
    endPosition?: Vec2;
    sourcePos?: Vec2;
    points?: Vec2[];
    radius: number;
    color: string;
    duration: number;
  }): void {
    this.state.effects.push({
      id: this.nextId('fx'),
      ...params,
      elapsed: 0,
    });
  }

  private updateEffects(dt: number): void {
    for (let i = this.state.effects.length - 1; i >= 0; i--) {
      const fx = this.state.effects[i];
      fx.elapsed += dt;
      if (fx.elapsed >= fx.duration) {
        this.state.effects.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.state.particles.length - 1; i >= 0; i--) {
      const pt = this.state.particles[i];
      pt.elapsed += dt;
      if (pt.elapsed >= pt.duration) {
        this.state.particles.splice(i, 1);
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.position.x += pt.vx * dt;
      pt.position.y += pt.vy * dt;
    }
  }

  private spawnFloatingText(
    text: string,
    position: Vec2,
    color: string,
    opts?: { fontSize?: number; scalePop?: boolean; vx?: number; vy?: number; duration?: number },
  ): void {
    this.state.floatingTexts.push({
      id: this.nextId('txt'),
      text,
      position: { x: position.x, y: position.y - 12 },
      color,
      elapsed: 0,
      duration: opts?.duration ?? 0.95,
      fontSize: opts?.fontSize ?? 12,
      scalePop: opts?.scalePop ?? false,
      vx: opts?.vx ?? 0,
      vy: opts?.vy ?? -26,
    });
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.state.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.state.floatingTexts[i];
      ft.elapsed += dt;
      ft.position.x += (ft.vx ?? 0) * dt;
      ft.position.y += (ft.vy ?? -26) * dt;
      if (ft.elapsed >= ft.duration) {
        this.state.floatingTexts.splice(i, 1);
      }
    }
  }
}
