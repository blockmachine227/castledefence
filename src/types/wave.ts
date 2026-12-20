import type { PathBranchId } from './map';
import type { ConsumableId, EquipmentId } from './item';

export interface WaveSpawnGroup {
  enemyId: string;
  pathId: PathBranchId;
  count: number;
  interval: number;
  startDelay: number;
}

export type LaneSide = 'north' | 'south';

export interface EndlessScalingConfig {
  hpGrowthPerWave: number; // Exponential base, e.g. 1.14
  damageGrowthPerWave: number;
  countGrowthPerWave: number;
  goldGrowthPerWave: number;
  bossEveryNWaves: number;
  rewardCardEveryNWaves: number;
  maxWaves?: number;
  wavePrepSeconds: number;
  waveWarningSeconds: number;
  laneIntervalMinSeconds: number;
  laneIntervalMaxSeconds: number;
  earlyCallBonusBase: number;
  earlyCallBonusPerSecond: number;
}

export type RogueliteCardCategory =
  | 'stat_boost'
  | 'random_stat_boost'
  | 'consumable'
  | 'random_consumable'
  | 'equipment'
  | 'random_equipment'
  | 'diamonds';

export interface RogueliteCardConfig {
  id: string;
  title: string;
  description: string;
  category: RogueliteCardCategory;
  rarity: 'common' | 'rare' | 'epic';
  icon?: string;
  effectKey?: string;
  effectValue?: number;
  grantConsumableId?: ConsumableId;
  grantConsumableCharges?: number;
  grantEquipmentId?: EquipmentId;
  minDiamonds?: number;
  maxDiamonds?: number;
}

export interface ScheduledSpawn {
  waveNumber: number;
  enemyId: string;
  pathId: PathBranchId;
  spawnAtWaveTime: number;
  hpScale: number;
  damageScale: number;
  goldScale: number;
}

export interface UpcomingWavePreview {
  waveNumber: number;
  hasNorth: boolean;
  hasSouth: boolean;
  northSummary: string;
  southSummary: string;
  hasBoss: boolean;
  totalCount: number;
}

export interface LaneWaveSchedule {
  side: LaneSide;
  countdown: number;
  warningActive: boolean;
  preview: UpcomingWavePreview | null;
}

export interface WaveState {
  battleStarted: boolean;
  currentWave: number;
  highestCompletedWave: number;
  inProgress: boolean;
  warningActive: boolean;
  warningDuration: number;
  waveElapsed: number;
  nextWaveCountdown: number;
  lanes: {
    north: LaneWaveSchedule;
    south: LaneWaveSchedule;
  };
  pendingSpawns: ScheduledSpawn[];
  upcomingPreview: UpcomingWavePreview | null;
  totalWaveEnemies: number;
  spawnedCount: number;
  killedInWave: number;
}
