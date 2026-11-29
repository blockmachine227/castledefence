import { ENEMY_MAP, WAVE_SCALING_CONFIG } from '../config';
import type { LaneSide, PathBranchId, ScheduledSpawn, UpcomingWavePreview } from '../types';

const LATE_WAVE_KNEE = 20;
const ULTRA_LATE_KNEE = 40;

export function getWaveHpScale(waveNumber: number): number {
  const cfg = WAVE_SCALING_CONFIG;
  const w = Math.max(1, waveNumber);
  if (w <= LATE_WAVE_KNEE) {
    return Math.pow(cfg.hpGrowthPerWave, w - 1);
  }
  const at20 = Math.pow(cfg.hpGrowthPerWave, LATE_WAVE_KNEE - 1);
  if (w <= ULTRA_LATE_KNEE) {
    return at20 * Math.pow(1.04, w - LATE_WAVE_KNEE);
  }
  const at40 = at20 * Math.pow(1.04, ULTRA_LATE_KNEE - LATE_WAVE_KNEE);
  return at40 * Math.pow(1.03, w - ULTRA_LATE_KNEE);
}

export function getWaveDamageScale(waveNumber: number): number {
  const cfg = WAVE_SCALING_CONFIG;
  const w = Math.max(1, waveNumber);
  if (w <= LATE_WAVE_KNEE) {
    return Math.pow(cfg.damageGrowthPerWave, w - 1);
  }
  const at20 = Math.pow(cfg.damageGrowthPerWave, LATE_WAVE_KNEE - 1);
  if (w <= ULTRA_LATE_KNEE) {
    return at20 * Math.pow(1.028, w - LATE_WAVE_KNEE);
  }
  const at40 = at20 * Math.pow(1.028, ULTRA_LATE_KNEE - LATE_WAVE_KNEE);
  return at40 * Math.pow(1.02, w - ULTRA_LATE_KNEE);
}

export function getWaveCountScale(waveNumber: number): number {
  const cfg = WAVE_SCALING_CONFIG;
  const w = Math.max(1, waveNumber);
  if (w <= LATE_WAVE_KNEE) {
    return Math.pow(cfg.countGrowthPerWave, w - 1);
  }
  const at20 = Math.pow(cfg.countGrowthPerWave, LATE_WAVE_KNEE - 1);
  if (w <= ULTRA_LATE_KNEE) {
    return at20 * Math.pow(1.025, w - LATE_WAVE_KNEE);
  }
  const at40 = at20 * Math.pow(1.025, ULTRA_LATE_KNEE - LATE_WAVE_KNEE);
  return at40 * Math.pow(1.015, w - ULTRA_LATE_KNEE);
}

export function getWaveGoldScale(waveNumber: number): number {
  const cfg = WAVE_SCALING_CONFIG;
  const w = Math.max(1, waveNumber);
  if (w <= LATE_WAVE_KNEE) {
    return Math.pow(cfg.goldGrowthPerWave, w - 1);
  }
  const at20 = Math.pow(cfg.goldGrowthPerWave, LATE_WAVE_KNEE - 1);
  return at20 * Math.pow(1.05, w - LATE_WAVE_KNEE);
}

export function generateLaneWaveSpawns(
  waveNumber: number,
  side: LaneSide,
  baseElapsedTime = 0,
): ScheduledSpawn[] {
  const cfg = WAVE_SCALING_CONFIG;
  const w = Math.max(1, waveNumber);
  const hpScale = getWaveHpScale(w);
  const damageScale = getWaveDamageScale(w);
  const goldScale = getWaveGoldScale(w);
  const countFactor = getWaveCountScale(w);

  const upperRoute: PathBranchId = side === 'north' ? 'north_upper' : 'south_upper';
  const lowerRoute: PathBranchId = side === 'north' ? 'north_lower' : 'south_lower';
  const primaryRoute: PathBranchId = side === 'north' ? upperRoute : lowerRoute;
  const secondaryRoute: PathBranchId = side === 'north' ? lowerRoute : upperRoute;

  const spawns: ScheduledSpawn[] = [];
  const pushGroup = (
    enemyId: string,
    pathId: PathBranchId,
    count: number,
    startDelay: number,
    interval: number,
  ) => {
    for (let i = 0; i < count; i++) {
      spawns.push({
        waveNumber: w,
        enemyId,
        pathId,
        spawnAtWaveTime: baseElapsedTime + startDelay + i * interval,
        hpScale,
        damageScale,
        goldScale,
      });
    }
  };

  // Base Grunt vanguard (halved again: 1 on W1-W4, gradually scaling on higher waves)
  const baseCount = Math.round(3 * countFactor);
  pushGroup('goblin', primaryRoute, Math.max(1, Math.round(baseCount * 0.24)), 0.4, 1.3);
  if (w >= 6) {
    const secGoblin = Math.round(baseCount * 0.14);
    if (secGoblin >= 1) {
      pushGroup('goblin', secondaryRoute, secGoblin, 1.8, 1.4);
    }
  }

  // Alternate special unit archetypes across even/odd waves so total spawn count is genuinely halved
  // Even waves (2, 4, 6...): Armored Dark Knight + Shadow Crossbowman + (W4+) Bomb Goblin Rusher
  if (w >= 2 && w % 2 === 0) {
    const armoredCount = Math.max(1, Math.round((1.5 + w * 0.32) * 0.24));
    pushGroup('orc_knight', primaryRoute, armoredCount, 2.8, 2.0);
    const xbowCount = Math.max(1, Math.round((1.2 + w * 0.28) * 0.24));
    pushGroup('shadow_crossbowman', secondaryRoute, xbowCount, 3.2, 1.5);
    if (w >= 4) {
      const rusherCount = Math.max(1, Math.round((1 + w * 0.3) * 0.24));
      pushGroup('bomb_goblin', secondaryRoute, rusherCount, 2.4, 1.0);
    }
  }

  // Odd waves (3, 5, 7...): Magic Weaver (+ Wolf Dark Knight from W5+ and Flying Wyvern from W9+)
  if (w >= 3 && w % 2 === 1) {
    const acolyteCount = Math.max(1, Math.round((1.4 + w * 0.3) * 0.24));
    pushGroup('dark_acolyte', secondaryRoute, acolyteCount, 3.4, 1.7);

    if (w >= 5) {
      const wolfCount = Math.max(1, Math.round((1.1 + w * 0.22) * 0.24));
      pushGroup('wolf_knight', primaryRoute, wolfCount, 3.8, 1.8);
    }

    if (w > 8) {
      const wyvernCount = Math.max(1, Math.round((1.4 + w * 0.34) * 0.24));
      pushGroup('harpy', primaryRoute, wyvernCount, 4.4, 1.4);
    }
  }

  // Late endless waves (W12+): introduce light cross-archetype pressure while staying half-density
  if (w >= 12 && w % 2 === 0) {
    pushGroup('harpy', secondaryRoute, Math.max(1, Math.round(w * 0.08)), 4.6, 1.4);
  }

  // Bosses on 5n waves (5: Iron Overlord / 10: Abyssal Archmage / 15: Pirate Lord / 20: Medusa, cycling)
  if (w % cfg.bossEveryNWaves === 0) {
    const bossCycle = Math.floor(w / cfg.bossEveryNWaves);
    const mod = bossCycle % 4;
    const bossId =
      mod === 1
        ? 'iron_overlord'
        : mod === 2
          ? 'abyssal_archmage'
          : mod === 3
            ? 'pirate_lord'
            : 'medusa';
    pushGroup(bossId, primaryRoute, 1, 5.2, 1.0);
    pushGroup(
      'harpy',
      secondaryRoute,
      Math.max(1, Math.round((1 + Math.floor(w / 10)) * 0.5)),
      5.8,
      1.2,
    );
  }

  spawns.sort((a, b) => a.spawnAtWaveTime - b.spawnAtWaveTime);
  return spawns;
}

export function buildLaneWavePreview(
  waveNumber: number,
  side: LaneSide,
): UpcomingWavePreview {
  const spawns = generateLaneWaveSpawns(waveNumber, side, 0);
  const counts = new Map<string, number>();
  let hasBoss = false;

  for (const s of spawns) {
    if (
      s.enemyId === 'iron_overlord' ||
      s.enemyId === 'abyssal_archmage' ||
      s.enemyId === 'pirate_lord' ||
      s.enemyId === 'medusa'
    ) {
      hasBoss = true;
    }
    counts.set(s.enemyId, (counts.get(s.enemyId) ?? 0) + 1);
  }

  const parts: string[] = [];
  for (const [id, cnt] of counts.entries()) {
    const label = ENEMY_MAP[id]?.shortLabel ?? id;
    parts.push(`${label}×${cnt}`);
  }
  const summary = parts.join(' · ');

  return {
    waveNumber,
    hasNorth: side === 'north',
    hasSouth: side === 'south',
    northSummary: side === 'north' ? summary : '',
    southSummary: side === 'south' ? summary : '',
    hasBoss,
    totalCount: spawns.length,
  };
}
