import { ENEMY_MAP, WAVE_SCALING_CONFIG } from '../config';
import type { LaneSide, MapConfig, PathBranchId, ScheduledSpawn, UpcomingWavePreview } from '../types';

const LATE_WAVE_KNEE = 10;
const ULTRA_LATE_KNEE = 20;

interface MapEnemyRoster {
  grunt: string;
  armored: string;
  ranged: string;
  rusher: string;
  caster: string;
  fast: string;
  flying: string;
  signatureBoss: string;
}

function getMapRoster(mapTheme?: MapConfig['theme']): MapEnemyRoster {
  if (mapTheme === 'mechanic') {
    return {
      grunt: 'mecha_scout',
      armored: 'mecha_tank',
      ranged: 'mecha_sniper',
      rusher: 'mecha_striker',
      caster: 'mecha_sniper',
      fast: 'mecha_striker',
      flying: 'mecha_drone',
      signatureBoss: 'mecha_overlord',
    };
  }
  if (mapTheme === 'volcanic') {
    return {
      grunt: 'magma_slime',
      armored: 'obsidian_golem',
      ranged: 'flame_acolyte',
      rusher: 'pyro_bomber',
      caster: 'flame_acolyte',
      fast: 'pyro_bomber',
      flying: 'ash_drake',
      signatureBoss: 'ignis_colossus',
    };
  }
  if (mapTheme === 'glacial') {
    return {
      grunt: 'ice_elemental',
      armored: 'yeti_guardian',
      ranged: 'ice_monolith',
      rusher: 'yeti_hunter',
      caster: 'ice_monolith',
      fast: 'yeti_hunter',
      flying: 'ice_wyvern',
      signatureBoss: 'frost_emperor',
    };
  }
  if (mapTheme === 'necropolis') {
    return {
      grunt: 'skeleton_warrior',
      armored: 'zombie_runner',
      ranged: 'skeleton_mage',
      rusher: 'zombie_runner',
      caster: 'banshee',
      fast: 'banshee',
      flying: 'gargoyle_fiend',
      signatureBoss: 'necrolord',
    };
  }
  if (mapTheme === 'desert') {
    return {
      grunt: 'egypt_mummy',
      armored: 'egypt_anubis_guard',
      ranged: 'egypt_sand_archer',
      rusher: 'egypt_scarab',
      caster: 'egypt_thoth_priest',
      fast: 'egypt_bastet_runner',
      flying: 'egypt_horus_falcon',
      signatureBoss: 'egypt_pharaoh',
    };
  }
  if (mapTheme === 'abyssal') {
    return {
      grunt: 'abyss_murloc',
      armored: 'abyss_coral_golem',
      ranged: 'abyss_nautilus_archer',
      rusher: 'abyss_piranha',
      caster: 'abyss_siren_mage',
      fast: 'abyss_jelly_dasher',
      flying: 'abyss_manta_ray',
      signatureBoss: 'abyss_kraken',
    };
  }
  if (mapTheme === 'sky') {
    return {
      grunt: 'mecha_scout',
      armored: 'mecha_tank',
      ranged: 'mecha_sniper',
      rusher: 'mecha_striker',
      caster: 'skeleton_mage',
      fast: 'wolf_knight',
      flying: 'harpy',
      signatureBoss: 'abyssal_archmage',
    };
  }
  if (mapTheme === 'sakura') {
    return {
      grunt: 'goblin',
      armored: 'orc_knight',
      ranged: 'shadow_crossbowman',
      rusher: 'bomb_goblin',
      caster: 'dark_acolyte',
      fast: 'banshee',
      flying: 'harpy',
      signatureBoss: 'abyssal_archmage',
    };
  }
  return {
    grunt: 'goblin',
    armored: 'orc_knight',
    ranged: 'shadow_crossbowman',
    rusher: 'bomb_goblin',
    caster: 'dark_acolyte',
    fast: 'wolf_knight',
    flying: 'harpy',
    signatureBoss: 'iron_overlord',
  };
}

const START_STAT_MULT = 1.2;
const MAX_SCALING_WAVE = 100;

function getRawWaveHpScale(waveNumber: number): number {
  const cfg = WAVE_SCALING_CONFIG;
  const w = Math.max(1, waveNumber);
  if (w <= LATE_WAVE_KNEE) {
    return Math.pow(cfg.hpGrowthPerWave, w - 1);
  }
  const at10 = Math.pow(cfg.hpGrowthPerWave, LATE_WAVE_KNEE - 1);
  if (w <= ULTRA_LATE_KNEE) {
    return at10 * Math.pow(1.0816, w - LATE_WAVE_KNEE);
  }
  const at20 = at10 * Math.pow(1.0816, ULTRA_LATE_KNEE - LATE_WAVE_KNEE);
  return at20 * Math.pow(1.0609, w - ULTRA_LATE_KNEE);
}

function getRawWaveDamageScale(waveNumber: number): number {
  const cfg = WAVE_SCALING_CONFIG;
  const w = Math.max(1, waveNumber);
  if (w <= LATE_WAVE_KNEE) {
    return Math.pow(cfg.damageGrowthPerWave, w - 1);
  }
  const at10 = Math.pow(cfg.damageGrowthPerWave, LATE_WAVE_KNEE - 1);
  if (w <= ULTRA_LATE_KNEE) {
    return at10 * Math.pow(1.0568, w - LATE_WAVE_KNEE);
  }
  const at20 = at10 * Math.pow(1.0568, ULTRA_LATE_KNEE - LATE_WAVE_KNEE);
  return at20 * Math.pow(1.0404, w - ULTRA_LATE_KNEE);
}

export function getWaveHpScale(waveNumber: number): number {
  const raw = getRawWaveHpScale(waveNumber);
  const rawMax = getRawWaveHpScale(MAX_SCALING_WAVE);
  const exp = 1 - Math.log(START_STAT_MULT) / Math.log(rawMax);
  return START_STAT_MULT * Math.pow(raw, exp);
}

export function getWaveDamageScale(waveNumber: number): number {
  const raw = getRawWaveDamageScale(waveNumber);
  const rawMax = getRawWaveDamageScale(MAX_SCALING_WAVE);
  const exp = 1 - Math.log(START_STAT_MULT) / Math.log(rawMax);
  return START_STAT_MULT * Math.pow(raw, exp);
}

export function getWaveCountScale(waveNumber: number): number {
  const cfg = WAVE_SCALING_CONFIG;
  const w = Math.max(1, waveNumber);
  if (w <= LATE_WAVE_KNEE) {
    return Math.pow(cfg.countGrowthPerWave, w - 1);
  }
  const at10 = Math.pow(cfg.countGrowthPerWave, LATE_WAVE_KNEE - 1);
  if (w <= ULTRA_LATE_KNEE) {
    return at10 * Math.pow(1.0506, w - LATE_WAVE_KNEE);
  }
  const at20 = at10 * Math.pow(1.0506, ULTRA_LATE_KNEE - LATE_WAVE_KNEE);
  return at20 * Math.pow(1.0302, w - ULTRA_LATE_KNEE);
}

export function getWaveGoldScale(waveNumber: number): number {
  const cfg = WAVE_SCALING_CONFIG;
  const w = Math.max(1, waveNumber);
  if (w <= LATE_WAVE_KNEE) {
    return Math.pow(cfg.goldGrowthPerWave, w - 1);
  }
  const at10 = Math.pow(cfg.goldGrowthPerWave, LATE_WAVE_KNEE - 1);
  return at10 * Math.pow(1.1025, w - LATE_WAVE_KNEE);
}

const MAX_NON_BOSS_PER_LANE = 24;

interface SpawnGroupSpec {
  enemyId: string;
  pathId: PathBranchId;
  count: number;
  startDelay: number;
  interval: number;
  isBoss?: boolean;
}

export function generateLaneWaveSpawns(
  waveNumber: number,
  side: LaneSide,
  baseElapsedTime = 0,
  mapTheme?: MapConfig['theme'],
): ScheduledSpawn[] {
  const cfg = WAVE_SCALING_CONFIG;
  const w = Math.max(1, waveNumber);
  const hpScale = getWaveHpScale(w);
  const damageScale = getWaveDamageScale(w);
  const goldScale = getWaveGoldScale(w);
  const countFactor = getWaveCountScale(w);
  const roster = getMapRoster(mapTheme);

  const upperRoute: PathBranchId = side === 'north' ? 'north_upper' : 'south_upper';
  const lowerRoute: PathBranchId = side === 'north' ? 'north_lower' : 'south_lower';
  const sideRoutes: PathBranchId[] =
    mapTheme === 'desert' && side === 'north'
      ? ['north_upper', 'north_mid', 'north_lower']
      : [upperRoute, lowerRoute];
  const pickRoute = (offset: number): PathBranchId =>
    sideRoutes[(w + offset) % sideRoutes.length];
  const primaryRoute: PathBranchId =
    mapTheme === 'desert' ? pickRoute(0) : side === 'north' ? upperRoute : lowerRoute;
  const secondaryRoute: PathBranchId =
    mapTheme === 'desert' ? pickRoute(1) : side === 'north' ? lowerRoute : upperRoute;
  const tertiaryRoute: PathBranchId =
    mapTheme === 'desert' ? pickRoute(2) : secondaryRoute;

  const groups: SpawnGroupSpec[] = [];
  const addGroup = (
    enemyId: string,
    pathId: PathBranchId,
    count: number,
    startDelay: number,
    interval: number,
    isBoss = false,
  ) => {
    if (count <= 0) return;
    groups.push({ enemyId, pathId, count, startDelay, interval, isBoss });
  };

  // Base Grunt vanguard (eqWave aligns linear spawn counts 1:1 with original 200-wave schedule)
  const eqWave = w * 2;
  const baseCount = Math.round(3 * countFactor);
  addGroup(roster.grunt, primaryRoute, Math.max(1, Math.round(baseCount * 0.24)), 0.4, 1.3);
  if (w >= 3) {
    const secGoblin = Math.round(baseCount * 0.14);
    if (secGoblin >= 1) {
      addGroup(roster.grunt, secondaryRoute, secGoblin, 1.8, 1.4);
    }
  }
  if (mapTheme === 'desert' && side === 'north' && w >= 2) {
    const triCount = Math.max(1, Math.round(baseCount * 0.12));
    addGroup(roster.grunt, tertiaryRoute, triCount, 2.5, 1.45);
  }

  // Sakura Siege: high proportion of ranged attackers on every wave!
  if (mapTheme === 'sakura') {
    const extraRanged = Math.max(2, Math.round((1.8 + eqWave * 0.32) * 0.32));
    addGroup(roster.ranged, primaryRoute, extraRanged, 1.2, 1.1);
    addGroup(roster.caster, secondaryRoute, Math.max(1, Math.round(extraRanged * 0.75)), 2.2, 1.3);
  }

  // Even waves (2, 4, 6...): Armored + Ranged + (W4+) Rusher
  if (w >= 2 && w % 2 === 0) {
    const armoredCount = Math.max(1, Math.round((1.5 + eqWave * 0.32) * 0.24));
    addGroup(roster.armored, primaryRoute, armoredCount, 2.8, 2.0);
    const xbowCount = Math.max(1, Math.round((1.2 + eqWave * 0.28) * (mapTheme === 'sakura' ? 0.38 : 0.24)));
    addGroup(roster.ranged, secondaryRoute, xbowCount, 3.2, 1.5);
    if (w >= 4) {
      const rusherCount = Math.max(1, Math.round((1 + eqWave * 0.3) * 0.24));
      addGroup(roster.rusher, mapTheme === 'desert' ? tertiaryRoute : secondaryRoute, rusherCount, 2.4, 1.0);
    }
  }

  // Odd waves (3, 5, 7...): Caster (+ Fast from W3+ and Flying from W5+)
  if (w >= 3 && w % 2 === 1) {
    const acolyteCount = Math.max(1, Math.round((1.4 + eqWave * 0.3) * (mapTheme === 'sakura' ? 0.38 : 0.24)));
    addGroup(roster.caster, secondaryRoute, acolyteCount, 3.4, 1.7);

    if (w >= 3) {
      const wolfCount = Math.max(1, Math.round((1.1 + eqWave * 0.22) * 0.24));
      addGroup(roster.fast, mapTheme === 'desert' ? tertiaryRoute : primaryRoute, wolfCount, 3.8, 1.8);
    }

    if (w >= 5) {
      const wyvernCount = Math.max(1, Math.round((1.4 + eqWave * 0.34) * 0.24));
      addGroup(roster.flying, primaryRoute, wyvernCount, 4.4, 1.4);
    }
  }

  // Late endless waves (W6+)
  if (w >= 6 && w % 2 === 0) {
    addGroup(roster.flying, secondaryRoute, Math.max(1, Math.round(eqWave * 0.08)), 4.6, 1.4);
  }

  // Bosses on 5n waves
  if (w % cfg.bossEveryNWaves === 0) {
    const isThemedMap =
      mapTheme === 'mechanic' ||
      mapTheme === 'volcanic' ||
      mapTheme === 'glacial' ||
      mapTheme === 'necropolis' ||
      mapTheme === 'desert' ||
      mapTheme === 'abyssal';
    const bossCycle = Math.floor(w / cfg.bossEveryNWaves);
    const mod = bossCycle % 4;
    const bossId =
      mapTheme === 'necropolis'
        ? bossCycle % 2 === 1
          ? 'zombie_brute'
          : 'necrolord'
        : mapTheme === 'glacial'
          ? bossCycle % 2 === 1
            ? 'frost_emperor'
            : 'frost_titan'
          : mapTheme === 'volcanic'
            ? bossCycle % 2 === 1
              ? 'ignis_colossus'
              : 'caldera_colossus'
            : mapTheme === 'desert'
              ? bossCycle % 2 === 1
                ? 'egypt_pharaoh'
                : 'egypt_sphinx'
              : mapTheme === 'abyssal'
                ? bossCycle % 2 === 1
                  ? 'abyss_kraken'
                  : 'abyss_leviathan'
                : isThemedMap
                  ? roster.signatureBoss
                  : mod === 1
                    ? roster.signatureBoss
                    : mod === 2
                      ? 'abyssal_archmage'
                      : mod === 3
                        ? 'pirate_lord'
                        : 'medusa';
    addGroup(bossId, primaryRoute, 1, 5.2, 1.0, true);
    addGroup(
      roster.flying,
      secondaryRoute,
      Math.max(1, Math.round((1 + Math.floor(w / 5)) * 0.5)),
      5.8,
      1.2,
    );
  }

  // Cap non-boss enemy count per lane and compensate HP + Gold proportionally
  let rawNonBossCount = 0;
  for (const g of groups) {
    if (!g.isBoss) rawNonBossCount += g.count;
  }

  let actualNonBossCount = rawNonBossCount;
  if (rawNonBossCount > MAX_NON_BOSS_PER_LANE) {
    const scale = MAX_NON_BOSS_PER_LANE / rawNonBossCount;
    actualNonBossCount = 0;
    for (const g of groups) {
      if (!g.isBoss) {
        g.count = Math.max(1, Math.round(g.count * scale));
        actualNonBossCount += g.count;
      }
    }
  }
  const compRatio =
    actualNonBossCount > 0 && rawNonBossCount > actualNonBossCount
      ? rawNonBossCount / actualNonBossCount
      : 1;

  const spawns: ScheduledSpawn[] = [];
  for (const g of groups) {
    const groupHpScale = g.isBoss ? hpScale : hpScale * compRatio;
    const groupGoldScale = g.isBoss ? goldScale : goldScale * compRatio;
    for (let i = 0; i < g.count; i++) {
      spawns.push({
        waveNumber: w,
        enemyId: g.enemyId,
        pathId: g.pathId,
        spawnAtWaveTime: baseElapsedTime + g.startDelay + i * g.interval,
        hpScale: groupHpScale,
        damageScale,
        goldScale: groupGoldScale,
      });
    }
  }

  spawns.sort((a, b) => a.spawnAtWaveTime - b.spawnAtWaveTime);
  return spawns;
}

export function buildLaneWavePreview(
  waveNumber: number,
  side: LaneSide,
  mapTheme?: MapConfig['theme'],
): UpcomingWavePreview {
  const spawns = generateLaneWaveSpawns(waveNumber, side, 0, mapTheme);
  const counts = new Map<string, number>();
  let hasBoss = false;

  for (const s of spawns) {
    if (ENEMY_MAP[s.enemyId]?.archetype === 'boss') {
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
