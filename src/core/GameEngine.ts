import {
  CONSUMABLE_MAP,
  ENEMY_MAP,
  EQUIPMENT_LIST,
  EQUIPMENT_MAP,
  HERO_LEVELING_CONFIG,
  HERO_MAP,
  MAP_CONFIG,
  REINFORCEMENT_CONFIG,
  ROGUELITE_CARDS,
  SHOP_CONFIG,
  TOWER_CONFIGS,
  WAVE_SCALING_CONFIG,
  getHeroXpToNext,
  getOverclockCost,
  getReinforcementStats,
  getTowerStats,
} from '../config';
import type {
  ConsumableId,
  EnemyInstance,
  EquipmentId,
  EquipmentSlotIndex,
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
  ReinforcementBranch,
  RogueliteCardConfig,
  SoldierInstance,
  TowerBaseType,
  TowerInstance,
  TowerSpecializationId,
  Vec2,
} from '../types';
import type { SoundEvent } from '../audio/SoundManager';
import { canTargetEnemy, computeDamage, findBestTarget, findChainTargets } from './CombatSystem';
import { PathSystem } from './PathSystem';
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
  | { type: 'melee_attack'; attackerId: string; attackerPos: Vec2; targetPos: Vec2; color: string; isHero: boolean }
  | { type: 'enemy_hit'; enemyId: string; enemyPos: Vec2; fromPos: Vec2; color: string; isCrit: boolean }
  | { type: 'enemy_killed'; position: Vec2; color: string; isBoss: boolean }
  | { type: 'explosion'; position: Vec2; radius: number; isMeteor: boolean; isHeavy: boolean }
  | { type: 'camera_impulse'; intensity: number; zoomPulse: number; focusPos?: Vec2 };

export type JuiceListener = (event: JuiceEvent) => void;

export class GameEngine {
  private state: GameState;
  private readonly pathSystem: PathSystem;
  private readonly listeners = new Set<EngineListener>();
  private readonly soundListeners = new Set<SoundListener>();
  private readonly juiceListeners = new Set<JuiceListener>();
  private hitStopRemaining = 0;
  private idSeq = 1;

  constructor() {
    this.pathSystem = new PathSystem(MAP_CONFIG);
    this.state = this.createInitialState('baldur');
  }

  private nextId(prefix: string): string {
    return `${prefix}_${this.idSeq++}`;
  }

  private rollLaneInterval(): number {
    const minS = WAVE_SCALING_CONFIG.laneIntervalMinSeconds;
    const maxS = WAVE_SCALING_CONFIG.laneIntervalMaxSeconds;
    return minS + Math.random() * (maxS - minS);
  }

  private createStarterFullSetInventory(heroId: HeroId): GameState['inventory'] {
    // Full-set default loadout: all 3 quickslots + all 4 hero equipment slots equipped (Lv.1).
    // Additional consumables are purchased in the Shop; Boss kills drop new equipment or level up owned ones!
    const equipByHero: Record<HeroId, [EquipmentId, EquipmentId, EquipmentId, EquipmentId]> = {
      baldur: ['guardian_cuirass', 'titan_gauntlet', 'runic_mantle', 'vampiric_fang'],
      sylvia: ['berserker_axe', 'assassin_dagger', 'winged_boots', 'ring_of_greed'],
      ignis: ['archmage_orb', 'phoenix_pendant', 'winged_boots', 'ring_of_greed'],
      kai: ['berserker_axe', 'assassin_dagger', 'vampiric_fang', 'winged_boots'],
    };
    const equipped = equipByHero[heroId];
    const equipmentLevels: Partial<Record<EquipmentId, number>> = {};
    for (const eqId of equipped) {
      equipmentLevels[eqId] = 1;
    }

    return {
      quickSlots: [
        { itemId: 'healing_potion', charges: 2, cooldownRemaining: 0 },
        { itemId: 'frost_bomb', charges: 2, cooldownRemaining: 0 },
        { itemId: 'thunder_scroll', charges: 2, cooldownRemaining: 0 },
      ],
      equipmentSlots: [equipped[0], equipped[1], equipped[2], equipped[3]],
      stashConsumables: {
        healing_potion: 0,
        frost_bomb: 0,
        golden_horn: 0,
        thunder_scroll: 0,
        meteor_flask: 0,
      },
      stashEquipment: [],
      equipmentLevels,
    };
  }

  private createInitialState(selectedHeroId: HeroId): GameState {
    const warnDur = WAVE_SCALING_CONFIG.waveWarningSeconds;
    const northPreview = buildLaneWavePreview(1, 'north');
    const southPreview = buildLaneWavePreview(1, 'south');

    return {
      phase: 'hero_select',
      activeOverlay: 'none',
      speed: 1,
      elapsedTime: 0,
      gold: MAP_CONFIG.startingGold,
      lives: MAP_CONFIG.startingLives,
      maxLives: MAP_CONFIG.startingLives,
      totalKills: 0,
      score: 0,
      map: MAP_CONFIG,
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
      reinforcement: {
        level: 1,
        branch: null,
        cooldownRemaining: 0,
        maxCooldown: REINFORCEMENT_CONFIG.lv1.cooldown,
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
    intensity: number,
    duration: number,
    zoomPulse = 0,
    focusPos?: Vec2,
  ): void {
    if (intensity >= this.state.screenShake.intensity || this.state.screenShake.remaining <= 0) {
      this.state.screenShake = { intensity, remaining: duration, duration };
    }
    this.emitJuice({ type: 'camera_impulse', intensity, zoomPulse, focusPos });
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

  getEquipmentLevel(itemId: EquipmentId): number {
    return Math.max(1, this.state.inventory.equipmentLevels[itemId] ?? 1);
  }

  getEquipmentLevelMultiplier(itemId: EquipmentId): number {
    return 1 + (this.getEquipmentLevel(itemId) - 1) * 0.35;
  }

  getHeroComputedStats(): HeroComputedStats | null {
    const hero = this.state.hero;
    if (!hero) return null;
    const base = HERO_MAP[hero.configId].stats;

    let damagePct = 0;
    let attackSpeedPct = 0;
    let maxHpPct = 0;
    let armorBonus = 0;
    let magicResistBonus = 0;
    let moveSpeedPct = 0;
    let lifestealPct = 0;
    let critChanceBonus = 0;
    let equipRegen = 0;
    let skillCdr = 0;
    let skillDmgPct = 0;
    let auraGoldBonus = 0;
    let auraGoldRadius = 0;

    for (const eqId of this.state.inventory.equipmentSlots) {
      if (!eqId) continue;
      const b = EQUIPMENT_MAP[eqId]?.bonuses;
      if (!b) continue;
      const mult = this.getEquipmentLevelMultiplier(eqId);
      damagePct += (b.damagePct ?? 0) * mult;
      attackSpeedPct += (b.attackSpeedPct ?? 0) * mult;
      maxHpPct += (b.maxHpPct ?? 0) * mult;
      armorBonus += (b.armorBonus ?? 0) * mult;
      magicResistBonus += (b.magicResistBonus ?? 0) * mult;
      moveSpeedPct += (b.moveSpeedPct ?? 0) * mult;
      lifestealPct += (b.lifestealPct ?? 0) * mult;
      critChanceBonus += (b.critChanceBonus ?? 0) * mult;
      equipRegen += (b.hpRegenPerSec ?? 0) * mult;
      skillCdr += (b.skillCooldownReductionPct ?? 0) * mult;
      skillDmgPct += (b.skillDamagePct ?? 0) * mult;
      if (b.auraGoldBonus) {
        auraGoldBonus += Math.round(b.auraGoldBonus * mult);
        auraGoldRadius = Math.max(auraGoldRadius, b.auraGoldRadius ?? 200);
      }
    }

    const lvlBonus = Math.max(0, hero.level - 1);
    const lc = HERO_LEVELING_CONFIG;

    const totalHpMult = (1 + lvlBonus * lc.hpPctPerLevel) * (1 + maxHpPct);
    const totalDmgMult =
      (1 + lvlBonus * lc.damagePctPerLevel) *
      (1 + damagePct) *
      this.state.modifiers.heroDamageMult;
    const totalSpeedMult = (1 + lvlBonus * lc.attackSpeedPctPerLevel) * (1 + attackSpeedPct);
    const totalArmor = clamp(base.armor + lvlBonus * lc.armorPerLevel + armorBonus, 0, 0.9);
    const totalMagicResist = clamp(base.magicResist + magicResistBonus, 0, 0.9);
    const totalMoveSpeed = Math.round(base.moveSpeed * (1 + moveSpeedPct));
    const totalBaseRegen = base.hpRegenPerSec * (1 + lvlBonus * lc.regenPctPerLevel);
    const totalSkillDmgMult = (1 + lvlBonus * lc.skillDamagePctPerLevel) * (1 + skillDmgPct);

    return {
      maxHp: Math.round(base.maxHp * totalHpMult),
      damage: Math.round(base.damage * totalDmgMult),
      attackInterval: Math.max(0.18, base.attackInterval / totalSpeedMult),
      moveSpeed: totalMoveSpeed,
      armor: totalArmor,
      magicResist: totalMagicResist,
      lifestealPct: clamp(lifestealPct, 0, 0.65),
      critChance: clamp(critChanceBonus, 0, 0.8),
      hpRegenPerSec: totalBaseRegen + equipRegen,
      passiveCombatRegenPerSec: equipRegen,
      skillCooldownMult: Math.max(0.3, 1 - skillCdr),
      skillDamageMult: totalSkillDmgMult,
      auraGoldBonus,
      auraGoldRadius,
    };
  }

  getEffectiveTowerRange(tower: TowerInstance): number {
    const stats = getTowerStats(tower.type, tower.tier, tower.specializationId);
    const baseRange = tower.type === 'barracks' ? (stats.rallyRange ?? stats.range) : stats.range;
    if (tower.type === 'archer') {
      return Math.round(baseRange * this.state.modifiers.archerRangeMult);
    }
    return baseRange;
  }

  getEffectiveTowerDamage(tower: TowerInstance): number {
    const stats = getTowerStats(tower.type, tower.tier, tower.specializationId);
    const oc = TOWER_CONFIGS[tower.type].overclock;
    let mult = (1 + tower.overclockLevel * oc.damageBonusPerLevel) * this.state.modifiers.towerDamageMult;
    if (tower.type === 'mage') {
      mult *= this.state.modifiers.mageDamageMult;
    }
    return Math.round(stats.damage * mult);
  }

  getEffectiveTowerSplash(tower: TowerInstance): number {
    const stats = getTowerStats(tower.type, tower.tier, tower.specializationId);
    const baseSplash = stats.splashRadius ?? 0;
    if (baseSplash <= 0) return 0;
    if (tower.type === 'artillery') {
      return Math.round(baseSplash * this.state.modifiers.artillerySplashMult);
    }
    return baseSplash;
  }

  getEffectiveEvolutionCost(baseCost: number): number {
    const discount = clamp(this.state.modifiers.t4EvolutionDiscount, 0, 0.6);
    return Math.max(50, Math.round(baseCost * (1 - discount)));
  }

  getTotalStashCount(): number {
    const cTotal = Object.values(this.state.inventory.stashConsumables).reduce(
      (sum, n) => sum + n,
      0,
    );
    return cTotal + this.state.inventory.stashEquipment.length;
  }

  // ==================== LIFECYCLE & OVERLAYS ====================

  selectHeroForLobby(heroId: HeroId): void {
    this.state.selectedHeroId = heroId;
    this.emit();
  }

  startGame(heroId?: HeroId): void {
    const chosenId = heroId ?? this.state.selectedHeroId;
    this.state = this.createInitialState(chosenId);
    this.state.hero = this.createHeroInstance(chosenId);
    this.recalculateHeroStats();
    this.state.hero.hp = this.state.hero.maxHp;
    this.state.phase = 'playing';
    this.emit();
  }

  returnToHeroSelect(): void {
    this.state = this.createInitialState(this.state.selectedHeroId);
    this.emit();
  }

  openOverlay(overlay: OverlayModal): void {
    if (this.state.phase === 'hero_select' || this.state.phase === 'game_over' || this.state.phase === 'reward_select') {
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
      position: { ...MAP_CONFIG.heroSpawnPoint },
      moveTarget: null,
      hp: cfg.stats.maxHp,
      maxHp: cfg.stats.maxHp,
      isAlive: true,
      respawnTimer: 0,
      attackCooldown: 0,
      outOfCombatTimer: 0,
      skillCooldowns: [0, 0, 0],
      engagedEnemyIds: [],
      targetEnemyId: null,
      consecutiveTargetId: null,
      consecutiveHits: 0,
      passiveBuffTimer: 0,
      damageReductionTimer: 0,
      bladeDanceTimer: 0,
      bladeDanceTickTimer: 0,
      autoSkillTimer: 20,
      autoSkillNextSlot: 1,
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
    if (hero.isAlive) {
      hero.hp = clamp(Math.round(computed.maxHp * hpRatio), 1, computed.maxHp);
    }
    hero.equippedItemIds = [
      this.state.inventory.equipmentSlots[0],
      this.state.inventory.equipmentSlots[1],
      this.state.inventory.equipmentSlots[2],
      this.state.inventory.equipmentSlots[3],
    ];
  }

  private grantHeroXp(amount: number): void {
    const hero = this.state.hero;
    if (!hero || !hero.isAlive || amount <= 0) return;
    if (hero.level >= HERO_LEVELING_CONFIG.maxLevel) return;

    hero.xp += amount;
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
      // Heal 35% of new Max HP on Level Up!
      hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * 0.35));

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

    const cfg = CONSUMABLE_MAP[itemId];
    const slot = this.state.inventory.quickSlots[slotIndex];

    if (slot.itemId === itemId) {
      const space = Math.max(0, cfg.maxStack - slot.charges);
      if (space <= 0) return false;
      const move = Math.min(space, stashCount);
      slot.charges += move;
      this.state.inventory.stashConsumables[itemId] -= move;
      this.emit();
      return true;
    }

    // Return existing quickslot charges to stash
    if (slot.itemId && slot.charges > 0) {
      this.state.inventory.stashConsumables[slot.itemId] =
        (this.state.inventory.stashConsumables[slot.itemId] ?? 0) + slot.charges;
    }

    const move = Math.min(cfg.maxStack, stashCount);
    slot.itemId = itemId;
    slot.charges = move;
    slot.cooldownRemaining = 0;
    this.state.inventory.stashConsumables[itemId] -= move;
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
      const healRatio = cfg.values.healRatio ?? 0.5;
      const radius = cfg.radius ?? 260;
      const origin = hero && hero.isAlive ? { ...hero.position } : { ...MAP_CONFIG.chokePoint.position };
      let healedCount = 0;

      if (hero && hero.isAlive) {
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
        if (hero && hero.isAlive && dist(origin, soldier.position) > radius) continue;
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
        `🧪 치유의 물약! (${healedCount}명 회복)`,
        { x: origin.x, y: origin.y - 24 },
        '#86efac',
      );
      this.emitSound('heal');
    } else if (itemId === 'frost_bomb') {
      if (!worldPos) return false;
      const radius = cfg.radius ?? 130;
      const duration = cfg.duration ?? 4.0;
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
        `❄️ 빙결 폭탄! (${frozenCount}명 빙결)`,
        worldPos,
        '#7dd3fc',
      );
      this.spawnParticles(worldPos, 16, '#7dd3fc', 60, 180, 2.5, 5, 0.55, 40);
      this.triggerScreenShake(6, 0.22);
      this.emitSound('freeze');
    } else if (itemId === 'golden_horn') {
      const duration = cfg.duration ?? 10.0;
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
        `🎺 황금의 나팔! 공속+30% / 골드 2배 (${duration}s)`,
        { x: MAP_CONFIG.width / 2, y: 110 },
        '#fde047',
      );
      this.emitSound('horn');
    } else if (itemId === 'thunder_scroll') {
      if (!worldPos) return false;
      const radius = cfg.radius ?? 155;
      const dmg = cfg.values.damage ?? 220;
      const stunDur = cfg.duration ?? 2.5;
      let hits = 0;

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        if (dist(worldPos, enemy.position) <= radius + enemy.radius) {
          this.applyDamageToEnemy(enemy, dmg, 'magic', 'consumable');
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
      this.spawnFloatingText(`⚡ 천둥 심판! (${hits}명 기절)`, worldPos, '#fef08a', {
        fontSize: 15,
        scalePop: true,
      });
      this.triggerScreenShake(9, 0.28, 0.02, worldPos);
      this.emitSound('lightning');
    } else if (itemId === 'meteor_flask') {
      if (!worldPos) return false;
      const radius = cfg.radius ?? 145;
      const dmg = cfg.values.damage ?? 180;
      const burnDur = cfg.duration ?? 5.0;
      const burnDps = cfg.values.burnDps ?? 35;
      let hits = 0;

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        if (dist(worldPos, enemy.position) <= radius + enemy.radius) {
          this.applyDamageToEnemy(enemy, dmg, 'magic', 'consumable');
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
      this.spawnFloatingText(`☄️ 화염 폭격! (${hits}명 화상)`, worldPos, '#fdba74', {
        fontSize: 15,
        scalePop: true,
      });
      this.triggerScreenShake(11, 0.34, 0.022, worldPos);
      this.emitSound('explosion');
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

  grantEquipmentItem(
    itemId: EquipmentId,
    originPos?: Vec2,
    sourceLabel = '보스 전리품',
  ): { isLevelUp: boolean; newLevel: number } {
    const cfg = EQUIPMENT_MAP[itemId];
    const inv = this.state.inventory;
    const isEquipped = inv.equipmentSlots.includes(itemId);
    const isInStash = inv.stashEquipment.includes(itemId);
    const alreadyOwned = isEquipped || isInStash || (inv.equipmentLevels[itemId] ?? 0) >= 1;
    const fxPos = originPos ?? { x: MAP_CONFIG.width / 2, y: 130 };

    if (alreadyOwned) {
      const nextLv = (inv.equipmentLevels[itemId] ?? 1) + 1;
      inv.equipmentLevels[itemId] = nextLv;
      this.recalculateHeroStats();
      this.spawnVisualEffect({
        kind: 'horn_wave',
        position: { ...fxPos },
        radius: 85,
        color: '#facc15',
        duration: 0.7,
      });
      this.spawnParticles(fxPos, 20, '#fde047', 65, 200, 3, 6, 0.6, 70);
      this.spawnFloatingText(
        `⬆️ ${cfg.icon} ${cfg.name} Lv.${nextLv} 레벨업!`,
        { x: fxPos.x, y: fxPos.y - 34 },
        '#fde047',
        { fontSize: 16, scalePop: true, vy: -32 },
      );
      this.emitSound('evolve');
      return { isLevelUp: true, newLevel: nextLv };
    }

    inv.equipmentLevels[itemId] = 1;
    const emptySlotIdx = inv.equipmentSlots.findIndex((s) => s === null);
    if (emptySlotIdx !== -1) {
      inv.equipmentSlots[emptySlotIdx] = itemId;
      this.recalculateHeroStats();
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
      `🎁 ${sourceLabel}: ${cfg.icon} ${cfg.name} (Lv.1) 획득!`,
      { x: fxPos.x, y: fxPos.y - 34 },
      cfg.color,
      { fontSize: 15, scalePop: true, vy: -30 },
    );
    this.emitSound('reward');
    return { isLevelUp: false, newLevel: 1 };
  }

  // ==================== PASSIVE COOLDOWN REINFORCEMENTS & UPGRADES ====================

  activateReinforcement(): boolean {
    if (this.state.phase !== 'playing') return false;
    if (this.state.reinforcement.cooldownRemaining > 0) return false;

    this.state.activeOverlay = 'none';
    if (this.state.interactionMode.type === 'cast_reinforcement') {
      this.state.interactionMode = { type: 'default' };
      this.emit();
      return true;
    }

    this.state.interactionMode = { type: 'cast_reinforcement' };
    this.emit();
    return true;
  }

  private executeReinforcement(worldPos: Vec2): boolean {
    const rf = this.state.reinforcement;
    if (rf.cooldownRemaining > 0) return false;

    const cfg = getReinforcementStats(rf.level, rf.branch);
    const projected = this.pathSystem.projectToNearestPath(worldPos);
    const anchor = projected.distanceFromQuery <= 65 ? projected.point : { ...worldPos };
    const offsets = this.pathSystem.getSoldierFormationOffsets();

    for (let i = 0; i < cfg.count; i++) {
      const offset = offsets[i % offsets.length];
      const merc: SoldierInstance = {
        id: this.nextId('merc'),
        towerId: '__reinforcement__',
        slotIndex: i,
        position: { x: anchor.x + offset.x, y: anchor.y + offset.y },
        homeOffset: offset,
        hp: cfg.hp,
        maxHp: cfg.hp,
        armor: cfg.armor,
        damage: cfg.damage,
        attackInterval: cfg.attackInterval,
        attackCooldown: 0,
        moveSpeed: cfg.moveSpeed,
        respawnTimer: 0,
        outOfCombatTimer: 0,
        isAlive: true,
        engagedEnemyId: null,
        canHitAir: cfg.canHitAir,
        rangedAttackRange: cfg.rangedAttackRange,
        rangedDamage: cfg.rangedDamage,
        critChance: cfg.critChance,
        critMultiplier: cfg.critMultiplier,
        healCooldown: 0,
        isPaladin: cfg.isPaladin,
        isBarbarian: false,
        isArcherUnit: cfg.isArcherUnit,
        isTemporary: true,
        remainingLifetime: cfg.duration,
        maxLifetime: cfg.duration,
        rallyAnchor: { ...anchor },
      };
      this.state.soldiers.push(merc);
    }

    rf.maxCooldown = cfg.cooldown;
    rf.cooldownRemaining = cfg.cooldown;
    this.state.interactionMode = { type: 'default' };

    this.spawnVisualEffect({
      kind: 'summon_burst',
      position: anchor,
      radius: 66,
      color: cfg.color,
      duration: 0.58,
    });
    this.spawnFloatingText(
      `${cfg.icon} ${cfg.shortLabel} ${cfg.count}명 출동! (${cfg.duration}s)`,
      anchor,
      cfg.color,
      { fontSize: 14, scalePop: true },
    );
    this.spawnParticles(anchor, 16, cfg.color, 45, 145, 3, 5.5, 0.5, 45);
    this.emitSound('horn');
    this.emit();
    return true;
  }

  upgradeReinforcement(branch?: ReinforcementBranch): boolean {
    const rf = this.state.reinforcement;
    if (rf.level >= 3) return false;

    if (rf.level === 1) {
      const nextCfg = REINFORCEMENT_CONFIG.lv2;
      if (this.state.gold < nextCfg.upgradeCost) return false;
      this.state.gold -= nextCfg.upgradeCost;
      rf.level = 2;
      rf.maxCooldown = nextCfg.cooldown;
      rf.cooldownRemaining = Math.min(rf.cooldownRemaining, nextCfg.cooldown);
      this.spawnFloatingText(
        `⬆️ ${nextCfg.name} 업그레이드!`,
        { x: MAP_CONFIG.chokePoint.position.x, y: 112 },
        nextCfg.color,
        { fontSize: 15, scalePop: true },
      );
      this.emitSound('evolve');
      this.emit();
      return true;
    }

    // Level 2 -> Level 3 Specialization: Archer OR Tank!
    if (!branch) return false;
    const specCfg =
      branch === 'archer' ? REINFORCEMENT_CONFIG.lv3Archer : REINFORCEMENT_CONFIG.lv3Tank;
    if (this.state.gold < specCfg.upgradeCost) return false;

    this.state.gold -= specCfg.upgradeCost;
    rf.level = 3;
    rf.branch = branch;
    rf.maxCooldown = specCfg.cooldown;
    rf.cooldownRemaining = Math.min(rf.cooldownRemaining, specCfg.cooldown);
    this.spawnFloatingText(
      `★ ${specCfg.name} 진화 완료!`,
      { x: MAP_CONFIG.chokePoint.position.x, y: 112 },
      specCfg.color,
      { fontSize: 16, scalePop: true },
    );
    this.emitSound('evolve');
    this.emit();
    return true;
  }

  // ==================== TACTICAL SHOP ====================

  buyConsumable(itemId: ConsumableId): boolean {
    const cfg = CONSUMABLE_MAP[itemId];
    if (!cfg || this.state.gold < cfg.shopCost) return false;

    this.state.gold -= cfg.shopCost;
    this.state.inventory.stashConsumables[itemId] =
      (this.state.inventory.stashConsumables[itemId] ?? 0) + 1;
    this.state.lastShopNotice = `${cfg.icon} [${cfg.name}] 구매 완료! 보관함에 추가되었습니다.`;
    this.emitSound('coin');
    this.emit();
    return true;
  }

  buyRandomEquipmentBox(): boolean {
    const cost = SHOP_CONFIG.randomEquipmentBoxCost;
    if (this.state.gold < cost) return false;

    this.state.gold -= cost;
    const rolled = EQUIPMENT_LIST[Math.floor(Math.random() * EQUIPMENT_LIST.length)];
    const res = this.grantEquipmentItem(rolled.id, undefined, '유물 상자');
    this.state.lastShopNotice = res.isLevelUp
      ? `⬆️ ${rolled.icon} [${rolled.name}] Lv.${res.newLevel} 레벨업!`
      : `🎁 ${rolled.icon} [${rolled.name}] Lv.1 획득!`;
    this.emit();
    return true;
  }

  buyEquipment(itemId: EquipmentId): boolean {
    const cfg = EQUIPMENT_MAP[itemId];
    if (!cfg || this.state.gold < cfg.shopCost) return false;

    this.state.gold -= cfg.shopCost;
    const res = this.grantEquipmentItem(cfg.id, undefined, '상점 구매');
    this.state.lastShopNotice = res.isLevelUp
      ? `⬆️ ${cfg.icon} [${cfg.name}] Lv.${res.newLevel} 레벨업!`
      : `${cfg.icon} [${cfg.name}] Lv.1 획득!`;
    this.emit();
    return true;
  }

  // ==================== 5-WAVE ROGUELITE REWARD CARDS ====================

  private triggerRewardSelection(): void {
    const statCards = ROGUELITE_CARDS.filter((c) => c.category === 'stat_boost');
    const itemCards = ROGUELITE_CARDS.filter((c) => c.category !== 'stat_boost');

    const shuffle = <T,>(arr: T[]): T[] => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    const chosen: RogueliteCardConfig[] = [];
    const shuffledStats = shuffle(statCards);
    const shuffledItems = shuffle(itemCards);

    // Guarantee a rich mix: 2 stat boosts + 1 item OR 1 stat boost + 2 items
    const itemPickCount = Math.random() < 0.55 ? 1 : 2;
    for (let i = 0; i < 3 - itemPickCount && i < shuffledStats.length; i++) {
      chosen.push(shuffledStats[i]);
    }
    for (let i = 0; i < itemPickCount && i < shuffledItems.length; i++) {
      chosen.push(shuffledItems[i]);
    }

    this.state.pendingRewardCards = shuffle(chosen);
    this.state.activeOverlay = 'none';
    this.state.interactionMode = { type: 'default' };
    this.state.phase = 'reward_select';
    this.emitSound('reward');
    this.emit();
  }

  selectRewardCard(cardId: string): boolean {
    if (this.state.phase !== 'reward_select') return false;
    const card = this.state.pendingRewardCards.find((c) => c.id === cardId);
    if (!card) return false;

    const center = { x: MAP_CONFIG.width / 2, y: 120 };

    if (card.category === 'stat_boost' && card.effectKey && card.effectValue) {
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

      this.spawnFloatingText(`★ 보상 적용: ${card.title}`, center, '#fde047');
    } else if (card.category === 'consumable' && card.grantConsumableId) {
      const qty = card.grantConsumableCharges ?? 1;
      this.state.inventory.stashConsumables[card.grantConsumableId] =
        (this.state.inventory.stashConsumables[card.grantConsumableId] ?? 0) + qty;
      const cfg = CONSUMABLE_MAP[card.grantConsumableId];
      this.spawnFloatingText(
        `${cfg.icon} ${cfg.name} x${qty} 보관함 획득!`,
        center,
        cfg.color,
      );
    } else if (card.category === 'equipment' && card.grantEquipmentId) {
      this.grantEquipmentItem(card.grantEquipmentId, center, '보상 유물');
    } else if (card.category === 'random_equipment') {
      const rolled = EQUIPMENT_LIST[Math.floor(Math.random() * EQUIPMENT_LIST.length)];
      this.grantEquipmentItem(rolled.id, center, '보상 유물');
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
    const newSpawns = generateLaneWaveSpawns(nextWaveNum, side, this.state.elapsedTime);
    const mergedSpawns = [...this.state.wave.pendingSpawns, ...newSpawns].sort(
      (a, b) => a.spawnAtWaveTime - b.spawnAtWaveTime,
    );

    // Roll a fresh independent random schedule for THIS lane!
    const nextInterval = this.rollLaneInterval();
    lane.countdown = nextInterval;
    lane.warningActive = nextInterval <= this.state.wave.warningDuration;

    this.state.wave.currentWave = nextWaveNum;
    this.state.wave.inProgress = true;
    this.state.wave.pendingSpawns = mergedSpawns;
    this.state.wave.totalWaveEnemies += newSpawns.length;
    this.refreshWaveScheduleSummary();

    this.spawnFloatingText(
      isInitialBattleStart
        ? `💀 전투 시작! WAVE ${nextWaveNum} [${sideLabel}] 출격!`
        : `⚔️ WAVE ${nextWaveNum} [${sideLabel}] 출격!`,
      { x: MAP_CONFIG.chokePoint.position.x, y: 88 },
      '#fef08a',
      { fontSize: 16, scalePop: true },
    );
    this.emit();
  }

  private refreshWaveScheduleSummary(): void {
    const wave = this.state.wave;
    const { north, south } = wave.lanes;
    const northFirst = north.countdown <= south.countdown;
    const firstWaveNum = wave.currentWave + 1;
    const secondWaveNum = wave.currentWave + 2;

    const northWaveNum = northFirst ? firstWaveNum : secondWaveNum;
    const southWaveNum = northFirst ? secondWaveNum : firstWaveNum;

    if (!north.preview || north.preview.waveNumber !== northWaveNum) {
      north.preview = buildLaneWavePreview(northWaveNum, 'north');
    }
    if (!south.preview || south.preview.waveNumber !== southWaveNum) {
      south.preview = buildLaneWavePreview(southWaveNum, 'south');
    }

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
    if (this.state.gold < tier1.cost) return false;

    this.state.gold -= tier1.cost;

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
      totalInvestedGold: tier1.cost,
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
    if (this.state.gold < nextStats.cost) return false;

    this.state.gold -= nextStats.cost;
    tower.tier = nextTier;
    tower.totalInvestedGold += nextStats.cost;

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

    const cost = getOverclockCost(tower.type, tower.overclockLevel);
    if (this.state.gold < cost) return false;

    this.state.gold -= cost;
    tower.overclockLevel += 1;
    tower.totalInvestedGold += cost;

    if (tower.type === 'barracks') {
      this.syncBarracksSoldiers(tower, false);
    } else if (tower.specializationId === 'sorcerer') {
      this.syncSorcererGolem(tower, false);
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
    const hpMult = 1 + tower.overclockLevel * oc.hpBonusPerLevel;
    const dmgMult =
      (1 + tower.overclockLevel * oc.damageBonusPerLevel) * this.state.modifiers.towerDamageMult;

    const maxHp = Math.round(unit.maxHp * hpMult);
    const damage = Math.round(unit.damage * dmgMult);
    const offsets = this.pathSystem.getSoldierFormationOffsets();
    const isPaladin = tower.specializationId === 'paladins';
    const isBarbarian = tower.specializationId === 'barbarians';

    if (initialSpawn) {
      tower.soldierIds = [];
      for (let i = 0; i < unit.count; i++) {
        const soldier: SoldierInstance = {
          id: this.nextId('soldier'),
          towerId: tower.id,
          slotIndex: i,
          position: { x: tower.position.x + offsets[i].x * 0.4, y: tower.position.y + offsets[i].y * 0.4 },
          homeOffset: offsets[i],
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
        };
        tower.soldierIds.push(soldier.id);
        this.state.soldiers.push(soldier);
      }
      return;
    }

    for (const soldier of this.state.soldiers) {
      if (soldier.towerId !== tower.id) continue;
      const hpRatio = soldier.maxHp > 0 ? soldier.hp / soldier.maxHp : 1;
      soldier.maxHp = maxHp;
      if (soldier.isAlive) {
        soldier.hp = Math.min(maxHp, Math.max(Math.round(maxHp * hpRatio), soldier.hp + Math.round(maxHp * 0.25)));
      }
      soldier.armor = unit.armor;
      soldier.damage = damage;
      soldier.attackInterval = unit.attackInterval;
      soldier.moveSpeed = unit.moveSpeed;
      soldier.canHitAir = Boolean(unit.canHitAir);
      soldier.rangedAttackRange = unit.rangedAttackRange ?? 0;
      soldier.rangedDamage = Math.round((unit.rangedDamage ?? 0) * dmgMult);
      soldier.critChance = unit.critChance ?? 0;
      soldier.critMultiplier = unit.critMultiplier ?? 1.5;
      soldier.isPaladin = isPaladin;
      soldier.isBarbarian = isBarbarian;
    }
  }

  private syncSorcererGolem(tower: TowerInstance, initialSpawn: boolean): void {
    const oc = TOWER_CONFIGS.mage.overclock;
    const hpMult = 1 + tower.overclockLevel * oc.hpBonusPerLevel;
    const dmgMult =
      (1 + tower.overclockLevel * oc.damageBonusPerLevel) *
      this.state.modifiers.towerDamageMult *
      this.state.modifiers.mageDamageMult;
    const maxHp = Math.round(480 * hpMult);
    const damage = Math.round(38 * dmgMult);

    if (initialSpawn || tower.soldierIds.length === 0) {
      const golem: SoldierInstance = {
        id: this.nextId('golem'),
        towerId: tower.id,
        slotIndex: 0,
        position: { ...tower.position },
        homeOffset: { x: 0, y: 0 },
        hp: maxHp,
        maxHp,
        armor: 0.55,
        damage,
        attackInterval: 1.2,
        attackCooldown: 0,
        moveSpeed: 98,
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
      tower.soldierIds = [golem.id];
      this.state.soldiers.push(golem);
      this.spawnVisualEffect({
        kind: 'summon_burst',
        position: tower.rallyPoint ?? tower.position,
        radius: 44,
        color: '#fb923c',
        duration: 0.5,
      });
      return;
    }

    for (const soldier of this.state.soldiers) {
      if (soldier.towerId !== tower.id) continue;
      const ratio = soldier.maxHp > 0 ? soldier.hp / soldier.maxHp : 1;
      soldier.maxHp = maxHp;
      if (soldier.isAlive) {
        soldier.hp = Math.min(maxHp, Math.max(Math.round(maxHp * ratio), soldier.hp));
      }
      soldier.damage = damage;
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

  activateHeroSkill(skillSlot: HeroSkillSlot): boolean {
    if (this.state.phase !== 'playing') return false;
    const hero = this.state.hero;
    if (!hero || !hero.isAlive) return false;
    if (hero.skillCooldowns[skillSlot - 1] > 0) return false;

    this.state.activeOverlay = 'none';
    const skill = HERO_MAP[hero.configId].skills[skillSlot - 1];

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

  private executeHeroSkill(
    skillSlot: HeroSkillSlot,
    worldPos?: Vec2,
    isAutoCast = false,
  ): boolean {
    const hero = this.state.hero;
    if (!hero || !hero.isAlive) return false;
    const idx = skillSlot - 1;
    if (hero.skillCooldowns[idx] > 0) return false;

    const cfg = HERO_MAP[hero.configId];
    const skill = cfg.skills[idx];
    const computed = this.getHeroComputedStats();
    if (!computed) return false;

    const ignisPassiveBoost =
      hero.configId === 'ignis' && hero.passiveBuffTimer > 0 ? 1.35 : 1.0;
    const skillDmgMult =
      computed.skillDamageMult * this.state.modifiers.heroDamageMult * ignisPassiveBoost;

    let executed = false;

    if (skill.id === 'shield_slam') {
      const radius = skill.radius ?? 95;
      const dmg = Math.round((skill.damage ?? 65) * skillDmgMult);
      const stunDur = skill.duration ?? 2.0;
      let hitCount = 0;

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        if (dist(hero.position, enemy.position) <= radius + enemy.radius) {
          this.applyDamageToEnemy(enemy, dmg, 'physical', 'hero');
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'stun', stunDur, 1);
          }
          hitCount++;
        }
      }

      this.spawnVisualEffect({
        kind: 'stun_burst',
        position: { ...hero.position },
        radius,
        color: '#60a5fa',
        duration: 0.45,
      });
      this.spawnFloatingText(`🛡️ 방패 강타! (${hitCount}명 기절)`, hero.position, '#93c5fd');
      this.triggerScreenShake(7, 0.24);
      this.emitSound('explosion');
      executed = true;
    } else if (skill.id === 'unyielding_shout') {
      const radius = skill.radius ?? 140;
      const maxTargets = skill.values?.maxTargets ?? 5;
      const dur = skill.duration ?? 5.0;
      hero.damageReductionTimer = Math.max(hero.damageReductionTimer, dur);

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
        duration: 0.6,
      });
      this.spawnFloatingText(
        `📣 불굴의 외침! (${candidates.length}명 도발 · 피해-50%)`,
        hero.position,
        '#fde047',
      );
      this.triggerScreenShake(5, 0.2);
      this.emitSound('horn');
      executed = true;
    } else if (skill.id === 'arrow_rain') {
      if (!worldPos) return false;
      const targetPos = this.clampToRange(hero.position, worldPos, skill.range);
      const radius = skill.radius ?? 95;
      const dur = skill.duration ?? 3.0;
      const tickInterval = 0.5;
      const dps = (skill.damage ?? 42) * skillDmgMult;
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
        slowRatio,
        sourceId: 'hero',
      });
      this.spawnFloatingText('🏹 화살비!', targetPos, '#86efac');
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

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        const proj = projectPointToSegment(enemy.position, hero.position, endPos);
        if (proj.distance <= 34 + enemy.radius) {
          this.applyDamageToEnemy(enemy, dmg, 'true', 'hero', {
            isCrit: true,
            labelPrefix: '관통',
            fromPos: hero.position,
          });
          hits++;
        }
      }

      this.spawnVisualEffect({
        kind: 'line_beam',
        position: { ...hero.position },
        endPosition: endPos,
        radius: 16,
        color: '#4ade80',
        duration: 0.38,
      });
      this.spawnFloatingText(`⚡ 관통 사격! (${hits}명 관통)`, hero.position, '#86efac', {
        fontSize: 15,
        scalePop: true,
      });
      this.triggerScreenShake(5, 0.16);
      this.emitSound('crit');
      executed = true;
    } else if (skill.id === 'hero_chain_lightning') {
      if (!worldPos) return false;
      // Pick enemy closest to clicked point (within range of Ignis)
      let primary: EnemyInstance | null = null;
      let bestClickDist = 110;
      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        if (dist(hero.position, enemy.position) > skill.range + 40) continue;
        const dClick = dist(worldPos, enemy.position);
        if (dClick < bestClickDist) {
          bestClickDist = dClick;
          primary = enemy;
        }
      }
      if (!primary) {
        primary = findBestTarget(hero.position, skill.range, 'both', this.state.enemies);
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
      const radius = skill.radius ?? 105;
      const dmg = Math.round((skill.damage ?? 190) * skillDmgMult);
      const burnDur = skill.duration ?? 4.0;
      const burnDps = Math.round((skill.values?.burnDps ?? 22) * skillDmgMult);
      let hits = 0;

      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        if (dist(targetPos, enemy.position) <= radius + enemy.radius) {
          this.applyDamageToEnemy(enemy, dmg, 'magic', 'hero');
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'burn', burnDur, burnDps);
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
      const nearest = this.findNearestEnemyTo(startPos, true) ?? this.findNearestEnemyTo(startPos, false);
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
        if (enemy.hp <= 0) continue;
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
        radius: 26,
        color: '#ef4444',
        duration: 0.35,
      });
      this.spawnFloatingText(`⚔️ 질풍참! (${hits}명 베기)`, endPos, '#fca5a5');
      if (hits > 0) {
        this.triggerHitStop(0.045);
      }
      this.triggerScreenShake(6.5, 0.18, hits > 0 ? 0.016 : 0, endPos);
      this.emitSound('slash');
      executed = true;
    } else if (skill.id === 'blade_dance') {
      const dur = skill.duration ?? 3.0;
      hero.bladeDanceTimer = dur;
      hero.bladeDanceTickTimer = 0; // slash immediately on next tick
      this.spawnVisualEffect({
        kind: 'blade_dance',
        position: { ...hero.position },
        radius: skill.radius ?? 110,
        color: '#f87171',
        duration: 0.45,
      });
      this.spawnFloatingText('🌪️ 검무! (3초 무적 연참)', hero.position, '#fecaca');
      this.emitSound('skill');
      executed = true;
    } else if (skill.id === 'sacred_bastion') {
      const radius = skill.radius ?? 175;
      const dmg = Math.round((skill.damage ?? 95) * skillDmgMult);
      const slowDur = skill.duration ?? 2.5;
      const slowRatio = skill.values?.slowRatio ?? 0.45;
      const healRatio = skill.values?.healRatio ?? 0.35;

      let hits = 0;
      for (const enemy of this.state.enemies) {
        if (enemy.hp <= 0) continue;
        if (dist(hero.position, enemy.position) <= radius + enemy.radius) {
          this.applyDamageToEnemy(enemy, dmg, 'physical', 'hero', { fromPos: hero.position });
          if (enemy.hp > 0) {
            this.applyStatusEffect(enemy, 'slow', slowDur, slowRatio);
          }
          hits++;
        }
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
        `🛡️ 신성한 결계! (${hits}명 타격 · ${healedAllies}명 회복)`,
        { x: hero.position.x, y: hero.position.y - 24 },
        '#bfdbfe',
        { fontSize: 15, scalePop: true },
      );
      this.triggerScreenShake(7, 0.24, 0.015, hero.position);
      this.emitSound('heal');
      executed = true;
    } else if (skill.id === 'tempest_volley') {
      const range = skill.range ?? 380;
      const maxTargets = skill.values?.maxTargets ?? 7;
      const armorPen = skill.values?.armorPen ?? 0.45;
      const dmg = Math.round((skill.damage ?? 145) * skillDmgMult);
      const targets = this.state.enemies
        .filter((e) => e.hp > 0 && dist(hero.position, e.position) <= range + e.radius)
        .sort((a, b) => b.distanceTraveled - a.distanceTraveled)
        .slice(0, maxTargets);

      if (targets.length === 0) {
        this.spawnFloatingText('사거리 내 적이 없습니다', hero.position, '#fca5a5');
        return false;
      }

      for (const t of targets) {
        this.spawnProjectile({
          kind: 'hero_shot',
          origin: { ...hero.position },
          targetPos: { ...t.position },
          targetEnemyId: t.id,
          speed: 820,
          damage: dmg,
          damageType: 'physical',
          splashRadius: 0,
          color: '#4ade80',
          arcHeight: 26,
          sourceId: 'hero',
          armorPenetration: armorPen,
          isCrit: true,
          applyPoison: true,
        });
      }

      this.spawnVisualEffect({
        kind: 'ring',
        position: { ...hero.position },
        radius: 68,
        color: '#4ade80',
        duration: 0.45,
      });
      this.spawnFloatingText(
        `🌪️ 폭풍 일제사격! (${targets.length}발)`,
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
        kind: 'dash_slash',
        position: { ...hero.position },
        endPosition: endPos,
        radius: 34,
        color: '#ef4444',
        duration: 0.42,
      });
      this.spawnVisualEffect({
        kind: 'line_beam',
        position: { ...hero.position },
        endPosition: endPos,
        radius: 14,
        color: '#fca5a5',
        duration: 0.32,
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
    }

    if (!executed) return false;

    // Ignis Passive: casting any skill unleashes a vivid purple arcane cast aura + 3s +35% boost!
    if (hero.configId === 'ignis') {
      hero.passiveBuffTimer = cfg.passive.values.duration ?? 3.0;
      this.spawnVisualEffect({
        kind: 'summon_burst',
        position: { ...hero.position },
        radius: 62,
        color: '#c026d3',
        duration: 0.6,
      });
      this.spawnParticles(hero.position, 14, '#e879f9', 45, 145, 2.8, 5.2, 0.48, -35);
      this.spawnFloatingText('✨ 마력 증폭 (+35%)', { x: hero.position.x, y: hero.position.y - 28 }, '#f0abfc');
    }

    hero.skillCooldowns[idx] = skill.cooldown * computed.skillCooldownMult;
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
    this.state.hoveredWorldPos = worldPos;
    if (!worldPos) {
      this.state.hoveredNodeId = null;
      return;
    }
    const hitNode = this.state.map.buildNodes.find(
      (n) => dist(n.position, worldPos) <= 28,
    );
    this.state.hoveredNodeId = hitNode ? hitNode.id : null;
  }

  handleMapClick(worldPos: Vec2, button: 'left' | 'right'): void {
    if (this.state.phase !== 'playing' && this.state.phase !== 'paused') return;
    if (this.state.activeOverlay !== 'none') return;

    // Right-click cancels targeting/rally/skill or commands Hero move
    if (button === 'right') {
      if (
        this.state.interactionMode.type === 'set_rally' ||
        this.state.interactionMode.type === 'use_consumable' ||
        this.state.interactionMode.type === 'cast_reinforcement' ||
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

    // Left-click while summoning Passive Reinforcements
    if (this.state.interactionMode.type === 'cast_reinforcement') {
      this.executeReinforcement(worldPos);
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
    if (this.state.reinforcement.cooldownRemaining > 0) {
      this.state.reinforcement.cooldownRemaining = Math.max(
        0,
        this.state.reinforcement.cooldownRemaining - dt,
      );
    }

    this.updateWaveSpawner(dt);
    this.updateHero(dt);
    this.updateSoldiers(dt);
    this.updateTowers(dt);
    this.updateZones(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateEffects(dt);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);

    // Check per-wave completion (supports overlapping scheduled waves!)
    this.checkWaveCompletions();
  }

  private checkWaveCompletions(): void {
    const wave = this.state.wave;
    let triggerReward = false;

    while (wave.highestCompletedWave < wave.currentWave) {
      const checkWave = wave.highestCompletedWave + 1;
      const stillSpawning = wave.pendingSpawns.some((s) => s.waveNumber <= checkWave);
      const stillAlive = this.state.enemies.some((e) => e.waveNumber <= checkWave && e.hp > 0);
      if (stillSpawning || stillAlive) break;

      wave.highestCompletedWave = checkWave;
      const clearBonus = Math.round((20 + checkWave * 5) * 1.5);
      this.state.gold += clearBonus;
      this.grantHeroXp(HERO_LEVELING_CONFIG.xpPerWaveClear);
      this.spawnFloatingText(
        `WAVE ${checkWave} 클리어! +${clearBonus}G`,
        { x: MAP_CONFIG.chokePoint.position.x, y: 120 },
        '#4ade80',
        { fontSize: 14, scalePop: true },
      );

      // Every 5 waves: trigger Roguelite 3-Card Reward Selection!
      if (checkWave > 0 && checkWave % WAVE_SCALING_CONFIG.rewardCardEveryNWaves === 0) {
        triggerReward = true;
        break;
      }
      this.emit();
    }

    wave.inProgress = wave.pendingSpawns.length > 0 || this.state.enemies.length > 0;

    // If battlefield is completely cleared, skip long wait and jump straight to 10s pre-wave warning!
    if (wave.battleStarted && !wave.inProgress) {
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
            ? `⚠️ 전장 소탕! [${sideLabel}] WAVE ${preview?.waveNumber ?? wave.currentWave + 1} 보스 10초 뒤 출격!`
            : `⏳ 전장 소탕! [${sideLabel}] WAVE ${preview?.waveNumber ?? wave.currentWave + 1} 10초 대기`,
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
            ? `⚠️ [${sideLabel}] WAVE ${preview?.waveNumber ?? wave.currentWave + 1} 보스 예고 (10초)!`
            : `⏳ [${sideLabel}] WAVE ${preview?.waveNumber ?? wave.currentWave + 1} 예고 (10초)`,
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

  private spawnEnemy(
    waveNumber: number,
    configId: string,
    pathId: PathBranchId,
    hpScale: number,
    damageScale: number,
    goldScale: number,
  ): void {
    const cfg = ENEMY_MAP[configId];
    if (!cfg) return;

    const totalLen = this.pathSystem.getTotalLength(pathId);
    const startPos = this.pathSystem.samplePosition(pathId, 0);
    const scaledHp = Math.round(cfg.maxHp * hpScale);

    const enemy: EnemyInstance = {
      id: this.nextId('enemy'),
      configId,
      waveNumber,
      archetype: cfg.archetype,
      pathId,
      distanceTraveled: 0,
      totalPathLength: totalLen,
      position: { ...startPos },
      hp: scaledHp,
      maxHp: scaledHp,
      moveSpeed: cfg.moveSpeed,
      damage: Math.round(cfg.damage * damageScale),
      attackInterval: cfg.attackInterval,
      attackCooldown: 0.4,
      armor: cfg.armor,
      magicResist: cfg.magicResist,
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
    hero.passiveBuffTimer = Math.max(0, hero.passiveBuffTimer - dt);
    hero.damageReductionTimer = Math.max(0, hero.damageReductionTimer - dt);

    // Kai's Blade Dance active slashes (invulnerable for 3s)
    if (hero.isAlive && hero.bladeDanceTimer > 0) {
      hero.bladeDanceTimer = Math.max(0, hero.bladeDanceTimer - dt);
      hero.bladeDanceTickTimer -= dt;
      if (hero.bladeDanceTickTimer <= 0) {
        hero.bladeDanceTickTimer = 0.5;
        const skill2 = cfg.skills[1];
        const radius = skill2.radius ?? 110;
        const slashDmg = Math.round(
          (skill2.damage ?? 48) * computed.skillDamageMult * this.state.modifiers.heroDamageMult,
        );
        for (const enemy of this.state.enemies) {
          if (enemy.hp <= 0) continue;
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

    if (!hero.isAlive) {
      hero.respawnTimer -= dt;
      if (hero.respawnTimer <= 0) {
        hero.isAlive = true;
        hero.maxHp = computed.maxHp;
        hero.hp = computed.maxHp;
        hero.position = { ...MAP_CONFIG.heroSpawnPoint };
        hero.moveTarget = null;
        hero.engagedEnemyIds = [];
        this.spawnFloatingText(`${cfg.name} 부활!`, hero.position, cfg.accentColor);
        this.emit();
      }
      return;
    }

    // Continuous passive HP regen from equipment (e.g. Guardian Cuirass)
    if (computed.passiveCombatRegenPerSec > 0 && hero.hp < hero.maxHp) {
      hero.hp = Math.min(hero.maxHp, hero.hp + computed.passiveCombatRegenPerSec * dt);
    }

    // Ignis Passive Auto-Cast: automatically casts a ready skill every 20s on enemies in range!
    if (hero.configId === 'ignis' && this.state.wave.battleStarted) {
      const intervalSec = cfg.passive.values.autoCastInterval ?? 20;
      hero.autoSkillTimer = Math.max(0, hero.autoSkillTimer - dt);
      if (hero.autoSkillTimer <= 0) {
        const order: HeroSkillSlot[] = [
          hero.autoSkillNextSlot,
          (((hero.autoSkillNextSlot) % 3) + 1) as HeroSkillSlot,
          (((hero.autoSkillNextSlot + 1) % 3) + 1) as HeroSkillSlot,
        ];
        for (const slot of order) {
          if (hero.skillCooldowns[slot - 1] > 0) continue;
          const sk = cfg.skills[slot - 1];
          const autoTarget = findBestTarget(hero.position, sk.range, 'both', this.state.enemies);
          if (!autoTarget) continue;
          if (this.executeHeroSkill(slot, { ...autoTarget.position }, true)) {
            hero.autoSkillTimer = intervalSec;
            hero.autoSkillNextSlot = ((slot % 3) + 1) as HeroSkillSlot;
            break;
          }
        }
      }
    }

    hero.engagedEnemyIds = hero.engagedEnemyIds.filter((eid) =>
      this.state.enemies.some((e) => e.id === eid && e.hp > 0 && e.blockedById === 'hero'),
    );

    if (hero.moveTarget) {
      hero.position = moveTowards(hero.position, hero.moveTarget, computed.moveSpeed * dt);
      if (dist(hero.position, hero.moveTarget) < 2) {
        hero.moveTarget = null;
      }
      return;
    }

    if (cfg.stats.blockCapacity > 0) {
      const interceptRadius = cfg.stats.isMelee ? 68 : 50;
      while (hero.engagedEnemyIds.length < cfg.stats.blockCapacity) {
        const candidate = this.state.enemies.find(
          (e) =>
            e.hp > 0 &&
            !e.isFlying &&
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
      target =
        this.state.enemies.find((e) => e.id === hero.engagedEnemyIds[0] && e.hp > 0) ?? null;
    } else {
      target = findBestTarget(
        hero.position,
        cfg.stats.attackRange,
        cfg.stats.targetDomain,
        this.state.enemies,
      );
    }

    hero.targetEnemyId = target ? target.id : null;

    if (target) {
      hero.outOfCombatTimer = 0;

      if (cfg.stats.isMelee && dist(hero.position, target.position) > 26) {
        hero.position = moveTowards(hero.position, target.position, computed.moveSpeed * 0.8 * dt);
      }

      if (hero.attackCooldown <= 0) {
        let interval = computed.attackInterval;
        let heroArmorPen = 0;
        if (hero.configId === 'sylvia') {
          if (hero.consecutiveTargetId === target.id) {
            hero.consecutiveHits = Math.min(5, hero.consecutiveHits + 1);
          } else {
            hero.consecutiveTargetId = target.id;
            hero.consecutiveHits = 1;
          }
          interval = computed.attackInterval / (1 + hero.consecutiveHits * 0.12);
          heroArmorPen = hero.consecutiveHits * 0.08; // Up to 40% armor penetration at 5 stacks!
        }

        hero.attackCooldown = interval;
        this.grantHeroXp(HERO_LEVELING_CONFIG.xpPerBasicAttack);
        const ignisBoost =
          hero.configId === 'ignis' && hero.passiveBuffTimer > 0 ? 1.35 : 1.0;
        const isHeroCrit = computed.critChance > 0 && Math.random() < computed.critChance;
        const rawDmg = Math.round(computed.damage * ignisBoost * (isHeroCrit ? 2.0 : 1.0));

        if (cfg.stats.isMelee) {
          this.applyDamageToEnemy(target, rawDmg, cfg.stats.damageType, 'hero', {
            fromPos: hero.position,
            isCrit: isHeroCrit,
            labelPrefix: isHeroCrit ? '치명타' : undefined,
          });
          this.emitJuice({
            type: 'melee_attack',
            attackerId: 'hero',
            attackerPos: { ...hero.position },
            targetPos: { ...target.position },
            color: cfg.accentColor,
            isHero: true,
          });
          this.emitSound('slash');
        } else {
          this.spawnProjectile({
            kind: 'hero_shot',
            origin: { ...hero.position },
            targetPos: { ...target.position },
            targetEnemyId: target.id,
            speed: cfg.stats.projectileSpeed ?? 600,
            damage: rawDmg,
            damageType: cfg.stats.damageType,
            splashRadius: 0,
            color: hero.configId === 'ignis' ? '#a855f7' : cfg.accentColor,
            arcHeight: hero.configId === 'ignis' ? 6 : 10,
            sourceId: 'hero',
            armorPenetration: heroArmorPen,
            isCrit: isHeroCrit,
          });
        }
      }
    } else {
      hero.outOfCombatTimer += dt;
      if (hero.outOfCombatTimer >= 2.5 && hero.hp < hero.maxHp) {
        hero.hp = Math.min(hero.maxHp, hero.hp + cfg.stats.hpRegenPerSec * dt);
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

      const homePos: Vec2 = {
        x: rallyCenter.x + soldier.homeOffset.x,
        y: rallyCenter.y + soldier.homeOffset.y,
      };

      if (soldier.isPaladin) {
        soldier.healCooldown = Math.max(0, soldier.healCooldown - dt);
        if (soldier.healCooldown <= 0 && soldier.hp < soldier.maxHp * 0.82) {
          const healAmt = Math.round(soldier.maxHp * 0.3);
          soldier.hp = Math.min(soldier.maxHp, soldier.hp + healAmt);
          soldier.healCooldown = 6.0;
          this.spawnVisualEffect({
            kind: 'heal',
            position: { ...soldier.position },
            radius: 18,
            color: '#fef08a',
            duration: 0.4,
          });
          this.spawnFloatingText(`+${healAmt}`, soldier.position, '#fef08a');
          this.emitSound('heal');
        }
      }

      let engaged: EnemyInstance | null = null;
      if (soldier.engagedEnemyId) {
        engaged =
          this.state.enemies.find(
            (e) => e.id === soldier.engagedEnemyId && e.hp > 0 && e.blockedById === soldier.id,
          ) ?? null;
        if (!engaged) {
          soldier.engagedEnemyId = null;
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

        for (const enemy of this.state.enemies) {
          if (enemy.hp <= 0 || enemy.isFlying || enemy.blockedById !== null) continue;
          const dRally = dist(rallyCenter, enemy.position);
          if (dRally <= engageRadius && dRally < closestDist) {
            closestDist = dRally;
            closest = enemy;
          }
        }

        if (closest) {
          closest.blockedById = soldier.id;
          closest.blockedByKind = 'soldier';
          soldier.engagedEnemyId = closest.id;
          engaged = closest;
        }
      }

      soldier.attackCooldown = Math.max(0, soldier.attackCooldown - dt);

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
          let dmg = soldier.damage;
          const isCrit = soldier.critChance > 0 && Math.random() < soldier.critChance;
          if (isCrit) {
            dmg = Math.round(dmg * soldier.critMultiplier);
          }
          this.applyDamageToEnemy(engaged, dmg, 'physical', soldier.id, {
            isCrit,
            fromPos: soldier.position,
          });
          this.emitJuice({
            type: 'melee_attack',
            attackerId: soldier.id,
            attackerPos: { ...soldier.position },
            targetPos: { ...engaged.position },
            color: soldier.isPaladin ? '#fef08a' : soldier.isBarbarian ? '#fca5a5' : '#bfdbfe',
            isHero: false,
          });
          this.emitSound(isCrit ? 'crit' : 'slash');
        }
      } else {
        if (dist(soldier.position, homePos) > 2) {
          soldier.position = moveTowards(soldier.position, homePos, soldier.moveSpeed * dt);
        }

        if (soldier.rangedAttackRange > 0 && soldier.attackCooldown <= 0) {
          const rangedTarget = findBestTarget(
            soldier.position,
            soldier.rangedAttackRange,
            soldier.canHitAir ? 'both' : 'ground',
            this.state.enemies,
          );
          if (rangedTarget) {
            soldier.attackCooldown = soldier.isArcherUnit
              ? soldier.attackInterval
              : soldier.attackInterval * 1.15;
            const isCrit =
              soldier.isArcherUnit &&
              soldier.critChance > 0 &&
              Math.random() < soldier.critChance;
            const dmg = isCrit
              ? Math.round(soldier.rangedDamage * soldier.critMultiplier)
              : soldier.rangedDamage;
            this.spawnProjectile({
              kind: soldier.isArcherUnit ? 'arrow' : 'axe',
              origin: { ...soldier.position },
              targetPos: { ...rangedTarget.position },
              targetEnemyId: rangedTarget.id,
              speed: soldier.isArcherUnit ? 620 : 480,
              damage: dmg,
              damageType: 'physical',
              splashRadius: 0,
              color: soldier.isArcherUnit ? '#86efac' : '#fca5a5',
              arcHeight: soldier.isArcherUnit ? 20 : 16,
              sourceId: soldier.id,
              isCrit,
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

  private updateTowers(dt: number): void {
    const hornSpeedBonus = this.state.modifiers.goldenHornTimer > 0 ? 1.3 : 1.0;
    const speedMult = this.state.modifiers.towerAttackSpeedMult * hornSpeedBonus;

    for (const tower of this.state.towers) {
      if (tower.stunTimer > 0) {
        tower.stunTimer = Math.max(0, tower.stunTimer - dt);
        continue;
      }
      if (tower.type === 'barracks') continue;

      const stats = getTowerStats(tower.type, tower.tier, tower.specializationId);
      const effectiveDamage = this.getEffectiveTowerDamage(tower);
      const effectiveRange = this.getEffectiveTowerRange(tower);
      const effectiveSplash = this.getEffectiveTowerSplash(tower);

      tower.attackCooldown = Math.max(0, tower.attackCooldown - dt * speedMult);
      tower.specialCooldown = Math.max(0, tower.specialCooldown - dt);

      const target = findBestTarget(
        tower.position,
        effectiveRange,
        stats.targetDomain,
        this.state.enemies,
      );
      tower.targetEnemyId = target ? target.id : null;

      if (tower.specializationId === 'big_bertha' && tower.specialCooldown <= 0) {
        const missileTarget = findBestTarget(
          tower.position,
          effectiveRange + 60,
          'both',
          this.state.enemies,
        );
        if (missileTarget) {
          tower.specialCooldown = 5.0;
          this.spawnProjectile({
            kind: 'missile',
            origin: { ...tower.position },
            targetPos: { ...missileTarget.position },
            targetEnemyId: missileTarget.id,
            speed: 460,
            damage: Math.round(effectiveDamage * 0.7),
            damageType: 'physical',
            splashRadius: Math.round(38 * this.state.modifiers.artillerySplashMult),
            color: '#fb923c',
            arcHeight: 35,
            sourceId: tower.id,
          });
        }
      }

      // Ranger T4-A special: Wrath of the Forest (AoE Vine Root every 8s)
      if (tower.specializationId === 'rangers' && tower.specialCooldown <= 0) {
        const vineTarget = findBestTarget(
          tower.position,
          effectiveRange,
          'ground',
          this.state.enemies,
        );
        if (vineTarget) {
          tower.specialCooldown = 8.0;
          const vineRadius = 110;
          let rooted = 0;
          for (const enemy of this.state.enemies) {
            if (enemy.hp <= 0 || enemy.isFlying) continue;
            if (dist(vineTarget.position, enemy.position) <= vineRadius + enemy.radius) {
              this.applyStatusEffect(enemy, 'root', 2.2, 1);
              this.applyDamageToEnemy(enemy, Math.round(effectiveDamage * 0.8), 'physical', tower.id);
              rooted++;
            }
          }
          this.spawnVisualEffect({
            kind: 'vines',
            position: { ...vineTarget.position },
            radius: vineRadius,
            color: '#10b981',
            duration: 0.7,
          });
          if (rooted > 0) {
            this.spawnFloatingText(`🌿 덩굴 속박! (${rooted}명)`, vineTarget.position, '#6ee7b7');
          }
        }
      }

      // Arcane Wizard T4-A special: Arcane Teleport (send enemy backward every 10s)
      if (tower.specializationId === 'arcane_wizard' && tower.specialCooldown <= 0 && target) {
        tower.specialCooldown = 10.0;
        const oldPos = { ...target.position };
        const pushBack = target.archetype === 'boss' ? 75 : 165;
        target.distanceTraveled = Math.max(0, target.distanceTraveled - pushBack);
        target.position = this.pathSystem.samplePosition(target.pathId, target.distanceTraveled);

        // Release any blocker engaged with this enemy
        if (target.blockedById) {
          if (target.blockedByKind === 'soldier') {
            const s = this.state.soldiers.find((sol) => sol.id === target.blockedById);
            if (s && s.engagedEnemyId === target.id) s.engagedEnemyId = null;
          } else if (target.blockedByKind === 'hero' && this.state.hero) {
            this.state.hero.engagedEnemyIds = this.state.hero.engagedEnemyIds.filter(
              (id) => id !== target.id,
            );
          }
          target.blockedById = null;
          target.blockedByKind = null;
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
          position: { ...target.position },
          radius: 34,
          color: '#c026d3',
          duration: 0.5,
        });
        this.spawnFloatingText('🌀 차원 추방!', oldPos, '#f5d0fe');
        this.emitSound('teleport');
      }

      if (!target || tower.attackCooldown > 0) continue;

      tower.attackCooldown = stats.attackInterval;

      if (tower.specializationId === 'tesla') {
        const chain = findChainTargets(
          target,
          stats.chainTargets ?? 5,
          125,
          'both',
          this.state.enemies,
        );
        const points: Vec2[] = [{ ...tower.position }];
        for (let i = 0; i < chain.length; i++) {
          const hitEnemy = chain[i];
          points.push({ ...hitEnemy.position });
          const falloff = Math.pow(0.88, i);
          this.applyDamageToEnemy(
            hitEnemy,
            Math.round(effectiveDamage * falloff),
            'magic',
            tower.id,
          );
        }
        this.spawnVisualEffect({
          kind: 'lightning_chain',
          position: { ...tower.position },
          points,
          radius: 0,
          color: '#38bdf8',
          duration: 0.24,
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

      let finalDamage = effectiveDamage;
      let armorPen = 0;
      let canExecuteNonBoss = false;
      let isHeadshot = false;
      if (tower.specializationId === 'musketeers' && Math.random() < 0.2) {
        finalDamage = Math.round(effectiveDamage * 2.2);
        armorPen = 1.0;
        canExecuteNonBoss = true;
        isHeadshot = true;
      }

      const projKind =
        tower.type === 'archer'
          ? 'arrow'
          : tower.type === 'mage'
            ? tower.specializationId === 'arcane_wizard'
              ? 'beam'
              : 'bolt'
            : 'shell';

      this.spawnProjectile({
        kind: projKind,
        origin: { x: tower.position.x, y: tower.position.y - 10 },
        targetPos: { ...target.position },
        targetEnemyId: target.id,
        speed: stats.projectileSpeed ?? 450,
        damage: finalDamage,
        damageType: stats.damageType,
        splashRadius: effectiveSplash,
        color: stats.accentColor,
        arcHeight: projKind === 'shell' ? 58 : projKind === 'arrow' ? 18 : 6,
        sourceId: tower.id,
        armorPenetration: armorPen,
        applyPoison: tower.specializationId === 'rangers',
        applyMrShred: tower.specializationId === 'arcane_wizard',
        applyCurse: tower.specializationId === 'sorcerer',
        curseSplashRadius: tower.specializationId === 'sorcerer' ? 68 : 0,
        canExecuteNonBoss,
        isCrit: isHeadshot,
      });

      this.emitJuice({
        type: 'tower_fire',
        towerId: tower.id,
        towerPos: { ...tower.position },
        targetPos: { ...target.position },
        isHeavy: tower.type === 'artillery' || tower.specializationId === 'musketeers',
      });
    }
  }

  private updateZones(dt: number): void {
    for (let i = this.state.zones.length - 1; i >= 0; i--) {
      const zone = this.state.zones[i];
      zone.remaining -= dt;
      zone.tickTimer -= dt;

      if (zone.tickTimer <= 0) {
        zone.tickTimer = zone.tickInterval;
        for (const enemy of this.state.enemies) {
          if (enemy.hp <= 0) continue;
          if (dist(zone.position, enemy.position) <= zone.radius + enemy.radius) {
            this.applyDamageToEnemy(enemy, zone.damagePerTick, zone.damageType, zone.sourceId);
            if (enemy.hp > 0 && zone.slowRatio > 0) {
              this.applyStatusEffect(enemy, 'slow', zone.tickInterval + 0.4, zone.slowRatio);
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

    for (let i = this.state.enemies.length - 1; i >= 0; i--) {
      const enemy = this.state.enemies[i];
      if (enemy.hp <= 0) {
        this.state.enemies.splice(i, 1);
        continue;
      }

      enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
      enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
      enemy.attackSwingTimer = Math.max(0, enemy.attackSwingTimer - dt);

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
            if (enemy.configId === 'iron_overlord') {
              this.spawnFloatingText('⚡ 대지 강타 준비!', enemy.position, '#fde047');
            } else {
              this.spawnFloatingText('🌀 심연의 의식!', enemy.position, '#e879f9');
            }
            continue;
          }
        }
      }

      if (enemy.blockedById !== null) {
        if (enemy.blockedByKind === 'hero') {
          if (!hero || !hero.isAlive || !hero.engagedEnemyIds.includes(enemy.id)) {
            enemy.blockedById = null;
            enemy.blockedByKind = null;
          } else if (enemy.attackCooldown <= 0) {
            enemy.attackCooldown = enemy.attackInterval;
            enemy.attackSwingTimer = 0.25;
            this.applyDamageToHero(enemy);
          }
        } else if (enemy.blockedByKind === 'soldier') {
          const soldier = this.state.soldiers.find(
            (s) => s.id === enemy.blockedById && s.isAlive,
          );
          if (!soldier) {
            enemy.blockedById = null;
            enemy.blockedByKind = null;
          } else if (enemy.attackCooldown <= 0) {
            enemy.attackCooldown = enemy.attackInterval;
            enemy.attackSwingTimer = 0.25;
            this.applyDamageToSoldier(soldier, enemy);
          }
        }
        continue;
      }

      // Rooted enemies cannot walk along the path
      if (isRooted) {
        continue;
      }

      const effectiveSpeed = enemy.moveSpeed * Math.max(0.25, 1 - slowRatio);
      enemy.distanceTraveled += effectiveSpeed * dt;
      if (enemy.distanceTraveled >= enemy.totalPathLength) {
        this.state.lives = Math.max(0, this.state.lives - enemy.livesCost);
        this.spawnFloatingText(
          `-${enemy.livesCost} ♥`,
          { ...MAP_CONFIG.exitPoint },
          '#ef4444',
          { fontSize: 15, scalePop: true },
        );
        this.triggerScreenShake(7, 0.25);
        this.emitSound('life_lost');
        this.state.enemies.splice(i, 1);

        if (this.state.lives <= 0) {
          this.state.phase = 'game_over';
        }
        this.emit();
        continue;
      }

      enemy.position = this.pathSystem.samplePosition(enemy.pathId, enemy.distanceTraveled);
    }
  }

  private executeBossSkill(boss: EnemyInstance): void {
    if (boss.configId === 'iron_overlord') {
      const slamRadius = 220;
      let stunnedCount = 0;
      for (const tower of this.state.towers) {
        if (dist(boss.position, tower.position) <= slamRadius) {
          tower.stunTimer = Math.max(tower.stunTimer, 2.5);
          stunnedCount++;
        }
      }

      this.spawnVisualEffect({
        kind: 'quake_slam',
        position: { ...boss.position },
        radius: slamRadius,
        color: '#ef4444',
        duration: 0.72,
      });
      this.emitJuice({
        type: 'explosion',
        position: { ...boss.position },
        radius: slamRadius * 0.55,
        isMeteor: false,
        isHeavy: true,
      });
      this.triggerScreenShake(13, 0.42, 0.025, boss.position);
      this.emitSound('explosion');
      this.spawnFloatingText(
        stunnedCount > 0 ? `💥 지진 강타! (타워 ${stunnedCount}기 기절)` : '💥 지진 강타!',
        boss.position,
        '#fde047',
        { fontSize: 15, scalePop: true },
      );
      return;
    }

    // Abyssal Archmage: Self-heal + Void Rift Portal summoning minions on the road!
    const healAmt = Math.round(boss.maxHp * 0.08);
    boss.hp = Math.min(boss.maxHp, boss.hp + healAmt);
    this.spawnFloatingText(`+${healAmt} 심연 치유!`, boss.position, '#e879f9', {
      fontSize: 14,
      scalePop: true,
    });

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

    const scaleBase = getWaveHpScale(boss.waveNumber);
    const dmgScale = getWaveDamageScale(boss.waveNumber);
    for (const minionId of ['dark_acolyte', 'goblin']) {
      const mCfg = ENEMY_MAP[minionId];
      if (!mCfg) continue;
      const spawnDist = Math.max(10, portalDist + (Math.random() - 0.5) * 24);
      const mHp = Math.round(mCfg.maxHp * scaleBase * 0.75);
      this.state.enemies.push({
        id: this.nextId('enemy'),
        configId: minionId,
        waveNumber: boss.waveNumber,
        archetype: mCfg.archetype,
        pathId: boss.pathId,
        distanceTraveled: spawnDist,
        totalPathLength: boss.totalPathLength,
        position: this.pathSystem.samplePosition(boss.pathId, spawnDist),
        hp: mHp,
        maxHp: mHp,
        moveSpeed: mCfg.moveSpeed,
        damage: Math.round(mCfg.damage * dmgScale),
        attackInterval: mCfg.attackInterval,
        attackCooldown: 0.4,
        armor: mCfg.armor,
        magicResist: mCfg.magicResist,
        isFlying: mCfg.isFlying,
        goldReward: Math.round(mCfg.goldReward * 0.5),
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
  }

  private applyDamageToHero(attacker: EnemyInstance): void {
    const hero = this.state.hero;
    if (!hero || !hero.isAlive) return;
    // Kai's Blade Dance: completely invulnerable!
    if (hero.bladeDanceTimer > 0) {
      return;
    }

    const cfg = HERO_MAP[hero.configId];
    const computed = this.getHeroComputedStats();
    if (!computed) return;

    if (hero.configId === 'kai' && Math.random() < 0.28) {
      this.spawnFloatingText('회피 반격!', hero.position, '#fca5a5');
      this.applyDamageToEnemy(
        attacker,
        Math.round(computed.damage * 1.75),
        'physical',
        'hero',
        { isCrit: true },
      );
      return;
    }

    let dmg = computeDamage(
      attacker.damage,
      ENEMY_MAP[attacker.configId]?.damageType ?? 'physical',
      computed.armor,
      computed.magicResist,
    );
    // Baldur's Unyielding Shout: 50% damage reduction
    if (hero.damageReductionTimer > 0) {
      dmg = Math.max(1, Math.round(dmg * 0.5));
    }
    hero.hp -= dmg;
    hero.outOfCombatTimer = 0;

    if (hero.hp <= 0) {
      hero.hp = 0;
      hero.isAlive = false;
      hero.respawnTimer = cfg.stats.respawnTime;
      this.releaseEnemiesBlockedBy('hero');
      hero.engagedEnemyIds = [];
      this.spawnFloatingText(`${cfg.name} 쓰러짐!`, hero.position, '#f87171');
      this.emit();
    }
  }

  private applyDamageToSoldier(soldier: SoldierInstance, attacker: EnemyInstance): void {
    let armor = soldier.armor;
    if (
      this.state.hero &&
      this.state.hero.isAlive &&
      this.state.hero.configId === 'baldur' &&
      dist(this.state.hero.position, soldier.position) <= 150
    ) {
      armor = Math.min(0.9, armor + 0.15);
    }

    const dmg = computeDamage(
      attacker.damage,
      ENEMY_MAP[attacker.configId]?.damageType ?? 'physical',
      armor,
      0,
    );
    soldier.hp -= dmg;
    soldier.outOfCombatTimer = 0;

    if (soldier.hp <= 0) {
      soldier.hp = 0;
      soldier.isAlive = false;
      if (!soldier.isTemporary) {
        if (soldier.isGolem) {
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
    }
  }

  private applyDamageToEnemy(
    enemy: EnemyInstance,
    rawDamage: number,
    damageType: 'physical' | 'magic' | 'true',
    _sourceId: string,
    opts?: { isCrit?: boolean; armorPen?: number; labelPrefix?: string; fromPos?: Vec2 },
  ): void {
    if (enemy.hp <= 0) return;

    const isCrit = opts?.isCrit ?? false;
    const armorPen = opts?.armorPen ?? 0;

    // Account for Curse (-50% physical armor) and Arcane MR Shred (-20% magic resist)
    const hasCurse = enemy.statusEffects.some((s) => s.type === 'curse');
    const hasMrShred = enemy.statusEffects.some((s) => s.type === 'mr_shred');
    const effectiveArmor = hasCurse ? enemy.armor * 0.5 : enemy.armor;
    const effectiveMr = hasMrShred ? Math.max(0, enemy.magicResist - 0.2) : enemy.magicResist;

    const finalDmg = computeDamage(
      rawDamage,
      damageType,
      effectiveArmor,
      effectiveMr,
      armorPen,
    );
    enemy.hp -= finalDmg;
    enemy.hitFlashTimer = 0.08;

    this.emitJuice({
      type: 'enemy_hit',
      enemyId: enemy.id,
      enemyPos: { ...enemy.position },
      fromPos: opts?.fromPos ?? { x: enemy.position.x - 12, y: enemy.position.y },
      color: damageType === 'magic' ? '#d8b4fe' : '#fef3c7',
      isCrit,
    });

    if (isCrit && opts?.labelPrefix === '헤드샷') {
      this.triggerHitStop(0.04);
      this.triggerScreenShake(5, 0.16, 0.014, enemy.position);
    }

    // Color-coded floating damage text
    const jitterX = (Math.random() - 0.5) * 18;
    const textPos = { x: enemy.position.x + jitterX, y: enemy.position.y - enemy.radius };
    if (isCrit) {
      const prefix = opts?.labelPrefix ? `${opts.labelPrefix} ` : '';
      this.spawnFloatingText(`${prefix}${finalDmg}!`, textPos, '#fde047', {
        fontSize: 16,
        scalePop: true,
        vy: -36,
      });
      this.emitSound('crit');
    } else if (damageType === 'magic') {
      this.spawnFloatingText(`${finalDmg}`, textPos, '#d8b4fe', {
        fontSize: 11.5,
        vy: -26,
      });
    } else if (damageType === 'true') {
      this.spawnFloatingText(`${finalDmg}!`, textPos, '#6ee7b7', {
        fontSize: 13.5,
        scalePop: true,
        vy: -30,
      });
    } else {
      this.spawnFloatingText(`${finalDmg}`, textPos, '#ffffff', {
        fontSize: 11,
        vy: -25,
      });
    }

    // Hero equipment Lifesteal (Vampiric Fang)
    if (_sourceId === 'hero' && finalDmg > 0 && this.state.hero && this.state.hero.isAlive) {
      const heroStats = this.getHeroComputedStats();
      if (heroStats && heroStats.lifestealPct > 0 && this.state.hero.hp < this.state.hero.maxHp) {
        const leach = Math.max(1, Math.round(finalDmg * heroStats.lifestealPct));
        this.state.hero.hp = Math.min(this.state.hero.maxHp, this.state.hero.hp + leach);
      }
    }

    if (enemy.hp <= 0) {
      enemy.hp = 0;
      this.handleEnemyKilled(enemy, _sourceId);
    }
  }

  private handleEnemyKilled(enemy: EnemyInstance, killerSourceId?: string): void {
    const hornGoldMult = this.state.modifiers.goldenHornTimer > 0 ? 2.0 : 1.0;
    let goldGain = Math.round(
      enemy.goldReward * this.state.modifiers.goldGainMult * hornGoldMult,
    );

    // Ring of Greed passive aura & Hero Kill/Assist XP!
    let greedBonus = 0;
    if (this.state.hero && this.state.hero.isAlive) {
      const distToHero = dist(this.state.hero.position, enemy.position);
      const computed = this.getHeroComputedStats();
      if (
        computed &&
        computed.auraGoldBonus > 0 &&
        distToHero <= computed.auraGoldRadius
      ) {
        greedBonus = Math.round(computed.auraGoldBonus * hornGoldMult);
        goldGain += greedBonus;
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
    }

    this.state.gold += goldGain;
    this.state.totalKills += 1;
    this.state.wave.killedInWave += 1;
    this.state.score += goldGain * 10;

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
      // Boss Kill Guaranteed Equipment Loot Drop (Duplicate = Auto Item Level-Up!)
      const rolledEquip = EQUIPMENT_LIST[Math.floor(Math.random() * EQUIPMENT_LIST.length)];
      this.grantEquipmentItem(rolledEquip.id, enemy.position, '보스 처치 전리품');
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

    const label = greedBonus > 0 ? `+${goldGain}G (탐욕)` : `+${goldGain}G`;
    this.spawnFloatingText(
      label,
      { x: enemy.position.x, y: enemy.position.y - 16 },
      '#facc15',
      { fontSize: 13, vy: -30 },
    );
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
    const distance = Math.max(12, dist(params.origin, params.targetPos));
    const duration = Math.max(0.08, distance / params.speed);
    this.state.projectiles.push({
      ...params,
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
        const target = this.state.enemies.find((e) => e.id === p.targetEnemyId && e.hp > 0);
        if (target) {
          p.targetPos = { ...target.position };
        }
      }

      const t = clamp(p.elapsed / p.duration, 0, 1);
      p.progress = t;
      const arcOffset = Math.sin(t * Math.PI) * p.arcHeight;
      p.position = {
        x: p.origin.x + (p.targetPos.x - p.origin.x) * t,
        y: p.origin.y + (p.targetPos.y - p.origin.y) * t - arcOffset,
      };
      p.trail.push({ ...p.position });
      if (p.trail.length > 8) {
        p.trail.shift();
      }

      if (t >= 1) {
        this.resolveProjectileImpact(p);
        this.state.projectiles.splice(i, 1);
      }
    }
  }

  private resolveProjectileImpact(p: Projectile): void {
    if (p.splashRadius > 0) {
      this.spawnVisualEffect({
        kind: 'explosion',
        position: { ...p.targetPos },
        radius: p.splashRadius,
        color: p.color,
        duration: 0.34,
      });
      this.spawnParticles(
        p.targetPos,
        p.splashRadius >= 95 ? 16 : 9,
        '#fb923c',
        55,
        175,
        2.5,
        5.5,
        0.45,
        120,
      );
      this.emitJuice({
        type: 'explosion',
        position: { ...p.targetPos },
        radius: p.splashRadius,
        isMeteor: false,
        isHeavy: p.splashRadius >= 95,
      });
      this.emitSound('explosion');

      const domain = p.kind === 'shell' ? 'ground' : 'both';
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
            { armorPen: p.armorPenetration ?? 0, fromPos: p.targetPos },
          );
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
        this.triggerHitStop(0.055);
        this.triggerScreenShake(7, 0.22, 0.018, target.position);
        this.emitSound('crit');
        this.handleEnemyKilled(target);
        return;
      }

      this.applyDamageToEnemy(target, p.damage, p.damageType, p.sourceId, {
        isCrit: p.isCrit,
        armorPen: p.armorPenetration ?? 0,
        labelPrefix: p.isCrit ? '헤드샷' : undefined,
        fromPos: p.origin,
      });

      // Ranger Poison Arrows (3s DoT)
      if (p.applyPoison && target.hp > 0) {
        this.applyStatusEffect(target, 'poison', 3.0, 14);
      }

      // Arcane Wizard Magic Resist Shred (-20% MR for 4s)
      if (p.applyMrShred && target.hp > 0) {
        this.applyStatusEffect(target, 'mr_shred', 4.0, 0.2);
      }

      // Sorcerer AoE Curse of Weakness (-50% physical armor + 14 magic DPS for 4s)
      if (p.applyCurse) {
        const curseRadius = p.curseSplashRadius ?? 68;
        for (const enemy of this.state.enemies) {
          if (enemy.hp <= 0) continue;
          if (dist(target.position, enemy.position) <= curseRadius + enemy.radius) {
            this.applyStatusEffect(enemy, 'curse', 4.0, 14);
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
