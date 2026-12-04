local WaveGenerator = {}

local LATE_WAVE_KNEE = 20
local ULTRA_LATE_KNEE = 40

local function getHpScale(w, cfg)
  w = math.max(1, w)
  if w <= LATE_WAVE_KNEE then
    return cfg.hpGrowthPerWave ^ (w - 1)
  end
  local at20 = cfg.hpGrowthPerWave ^ (LATE_WAVE_KNEE - 1)
  if w <= ULTRA_LATE_KNEE then
    return at20 * (1.04 ^ (w - LATE_WAVE_KNEE))
  end
  local at40 = at20 * (1.04 ^ (ULTRA_LATE_KNEE - LATE_WAVE_KNEE))
  return at40 * (1.03 ^ (w - ULTRA_LATE_KNEE))
end

local function getDamageScale(w, cfg)
  w = math.max(1, w)
  if w <= LATE_WAVE_KNEE then
    return cfg.damageGrowthPerWave ^ (w - 1)
  end
  local at20 = cfg.damageGrowthPerWave ^ (LATE_WAVE_KNEE - 1)
  if w <= ULTRA_LATE_KNEE then
    return at20 * (1.028 ^ (w - LATE_WAVE_KNEE))
  end
  local at40 = at20 * (1.028 ^ (ULTRA_LATE_KNEE - LATE_WAVE_KNEE))
  return at40 * (1.02 ^ (w - ULTRA_LATE_KNEE))
end

local function getCountScale(w, cfg)
  w = math.max(1, w)
  if w <= LATE_WAVE_KNEE then
    return cfg.countGrowthPerWave ^ (w - 1)
  end
  local at20 = cfg.countGrowthPerWave ^ (LATE_WAVE_KNEE - 1)
  if w <= ULTRA_LATE_KNEE then
    return at20 * (1.025 ^ (w - LATE_WAVE_KNEE))
  end
  local at40 = at20 * (1.025 ^ (ULTRA_LATE_KNEE - LATE_WAVE_KNEE))
  return at40 * (1.015 ^ (w - ULTRA_LATE_KNEE))
end

local function getGoldScale(w, cfg)
  w = math.max(1, w)
  if w <= LATE_WAVE_KNEE then
    return cfg.goldGrowthPerWave ^ (w - 1)
  end
  local at20 = cfg.goldGrowthPerWave ^ (LATE_WAVE_KNEE - 1)
  return at20 * (1.05 ^ (w - LATE_WAVE_KNEE))
end

function WaveGenerator.generateLaneSpawns(waveNumber, side, baseElapsed, scalingCfg)
  local w = math.max(1, waveNumber)
  local hpScale = getHpScale(w, scalingCfg)
  local dmgScale = getDamageScale(w, scalingCfg)
  local goldScale = getGoldScale(w, scalingCfg)
  local countFactor = getCountScale(w, scalingCfg)

  local upper = side == "north" and "north_upper" or "south_upper"
  local lower = side == "north" and "north_lower" or "south_lower"
  local primary = side == "north" and upper or lower
  local secondary = side == "north" and lower or upper

  local spawns = {}
  local function pushGroup(enemyId, pathId, count, startDelay, interval)
    for i = 0, count - 1 do
      spawns[#spawns + 1] = {
        waveNumber = w,
        enemyId = enemyId,
        pathId = pathId,
        spawnAt = baseElapsed + startDelay + i * interval,
        hpScale = hpScale,
        damageScale = dmgScale,
        goldScale = goldScale,
      }
    end
  end

  local baseCount = math.floor(3 * countFactor + 0.5)
  pushGroup("goblin", primary, math.max(1, math.floor(baseCount * 0.24 + 0.5)), 0.4, 1.3)

  if w >= 6 then
    pushGroup("goblin", secondary, math.max(1, math.floor(baseCount * 0.16 + 0.5)), 1.8, 1.35)
  end
  if w >= 2 then
    pushGroup("orc_knight", secondary, math.max(1, math.floor(w * 0.12 + 0.5)), 2.2, 1.8)
  end
  if w >= 4 then
    pushGroup("dark_shaman", primary, math.max(1, math.floor(w * 0.1 + 0.5)), 3.2, 2.0)
  end
  if w >= 5 then
    pushGroup("harpy", secondary, math.max(1, math.floor(w * 0.08 + 0.5)), 4.6, 1.4)
  end

  local bossEvery = scalingCfg.bossEveryNWaves or 5
  if w % bossEvery == 0 then
    local cycle = math.floor(w / bossEvery)
    local mod = cycle % 4
    local bossId = "phantom_lord"
    if mod == 2 then
      bossId = "abyssal_archmage"
    elseif mod == 3 then
      bossId = "pirate_lord"
    elseif mod == 0 then
      bossId = "medusa"
    end
    pushGroup(bossId, primary, 1, 4.0, 1.0)
  end

  table.sort(spawns, function(a, b)
    return a.spawnAt < b.spawnAt
  end)
  return spawns
end

return WaveGenerator
