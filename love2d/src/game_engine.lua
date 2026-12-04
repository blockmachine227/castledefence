local json = require("lib.json")
local PathSystem = require("src.path_system")
local WaveGenerator = require("src.wave_generator")

local GameEngine = {}
GameEngine.__index = GameEngine

local function readJson(path)
  local content, err = love.filesystem.read(path)
  assert(content, "Failed to read " .. path .. ": " .. tostring(err))
  return json.decode(content)
end

local function dist(a, b)
  local dx = b.x - a.x
  local dy = b.y - a.y
  return math.sqrt(dx * dx + dy * dy)
end

local function moveTowards(from, to, maxStep)
  local dx = to.x - from.x
  local dy = to.y - from.y
  local d = math.sqrt(dx * dx + dy * dy)
  if d <= maxStep or d == 0 then
    return { x = to.x, y = to.y }
  end
  local r = maxStep / d
  return { x = from.x + dx * r, y = from.y + dy * r }
end

function GameEngine.new()
  local self = setmetatable({}, GameEngine)
  self.maps = {
    readJson("data/map.json"),
    readJson("data/mechanic_map.json"),
  }
  self.towersCfg = readJson("data/towers.json")
  local enemiesList = readJson("data/enemies.json")
  self.enemiesCfg = {}
  for _, e in ipairs(enemiesList) do
    self.enemiesCfg[e.id] = e
  end
  local wavesCfg = readJson("data/waves.json")
  self.scaling = wavesCfg.scaling

  self.selectedMapIndex = 1
  self:reset()
  return self
end

function GameEngine:reset()
  local mapCfg = self.maps[self.selectedMapIndex]
  self.map = mapCfg
  self.pathSystem = PathSystem.new(mapCfg)
  self.nextUid = 1

  self.phase = "playing" -- "playing" | "paused" | "game_over"
  self.victory = false
  self.speed = 1
  self.elapsedTime = 0
  self.gold = mapCfg.startingGold or 1000
  self.lives = mapCfg.startingLives or 20
  self.maxLives = self.lives
  self.totalKills = 0
  self.score = 0

  self.towers = {}
  self.soldiers = {}
  self.enemies = {}
  self.projectiles = {}
  self.floatingTexts = {}

  self.selectedNodeId = nil
  self.selectedTowerId = nil
  self.hoveredNodeId = nil

  self.wave = {
    battleStarted = false,
    currentWave = 0,
    highestCompletedWave = 0,
    maxWaves = self.scaling.maxWaves or 200,
    pendingSpawns = {},
    lanes = {
      north = { countdown = 0, warning = false },
      south = { countdown = 0, warning = false },
    },
  }
end

function GameEngine:nextId(prefix)
  local id = prefix .. "_" .. tostring(self.nextUid)
  self.nextUid = self.nextUid + 1
  return id
end

function GameEngine:switchMap(index)
  if index >= 1 and index <= #self.maps then
    self.selectedMapIndex = index
    self:reset()
  end
end

function GameEngine:togglePause()
  if self.phase == "playing" then
    self.phase = "paused"
  elseif self.phase == "paused" then
    self.phase = "playing"
  end
end

function GameEngine:cycleSpeed()
  if self.speed == 1 then
    self.speed = 2
  elseif self.speed == 2 then
    self.speed = 3
  else
    self.speed = 1
  end
end

function GameEngine:addFloatingText(text, x, y, color)
  self.floatingTexts[#self.floatingTexts + 1] = {
    text = text,
    x = x,
    y = y - 10,
    color = color or { 1, 1, 1 },
    elapsed = 0,
    duration = 1.0,
  }
end

function GameEngine:rollInterval()
  local mn = self.scaling.laneIntervalMinSeconds or 20
  local mx = self.scaling.laneIntervalMaxSeconds or 30
  return mn + math.random() * (mx - mn)
end

function GameEngine:startNextWave()
  if self.phase ~= "playing" then
    return
  end
  if not self.wave.battleStarted then
    self:deployLaneWave("north", false)
    return
  end
  local north = self.wave.lanes.north
  local south = self.wave.lanes.south
  local side = north.countdown <= south.countdown and "north" or "south"
  self:deployLaneWave(side, true)
end

function GameEngine:deployLaneWave(side, isEarlyCall)
  local w = self.wave
  if w.currentWave >= w.maxWaves then
    return
  end

  local initial = not w.battleStarted
  local lane = w.lanes[side]
  if initial then
    w.battleStarted = true
    local other = side == "north" and "south" or "north"
    w.lanes[other].countdown = self:rollInterval()
  elseif isEarlyCall then
    local bonus = (self.scaling.earlyCallBonusBase or 20)
      + math.floor(lane.countdown * (self.scaling.earlyCallBonusPerSecond or 3))
    if bonus > 0 then
      self.gold = self.gold + bonus
      self:addFloatingText("+" .. bonus .. "G", self.map.chokePoint.position.x, 80, { 1, 0.85, 0.25 })
    end
  end

  local nextWaveNum = w.currentWave + 1
  w.currentWave = nextWaveNum
  local spawns = WaveGenerator.generateLaneSpawns(nextWaveNum, side, self.elapsedTime, self.scaling)
  for _, sp in ipairs(spawns) do
    w.pendingSpawns[#w.pendingSpawns + 1] = sp
  end
  table.sort(w.pendingSpawns, function(a, b)
    return a.spawnAt < b.spawnAt
  end)

  if nextWaveNum < w.maxWaves then
    lane.countdown = self:rollInterval()
  else
    w.lanes.north.countdown = 0
    w.lanes.south.countdown = 0
  end

  self:addFloatingText("WAVE " .. nextWaveNum .. " [" .. side .. "]", self.map.chokePoint.position.x, 60, { 0.98, 0.92, 0.55 })
end

function GameEngine:getTowerOnNode(nodeId)
  for _, t in ipairs(self.towers) do
    if t.nodeId == nodeId then
      return t
    end
  end
  return nil
end

function GameEngine:findNode(nodeId)
  for _, n in ipairs(self.map.buildNodes) do
    if n.id == nodeId then
      return n
    end
  end
  return nil
end

function GameEngine:handleWorldClick(wx, wy)
  if self.phase == "game_over" then
    return
  end
  for _, node in ipairs(self.map.buildNodes) do
    if dist({ x = wx, y = wy }, node.position) <= 28 then
      local existing = self:getTowerOnNode(node.id)
      if existing then
        self.selectedTowerId = existing.id
        self.selectedNodeId = nil
      else
        self.selectedNodeId = node.id
        self.selectedTowerId = nil
      end
      return
    end
  end
  self.selectedNodeId = nil
  self.selectedTowerId = nil
end

function GameEngine:handleMouseMove(wx, wy)
  self.hoveredNodeId = nil
  for _, node in ipairs(self.map.buildNodes) do
    if dist({ x = wx, y = wy }, node.position) <= 28 then
      self.hoveredNodeId = node.id
      return
    end
  end
end

function GameEngine:buildTower(towerType)
  if not self.selectedNodeId then
    return false
  end
  if self:getTowerOnNode(self.selectedNodeId) then
    return false
  end
  local node = self:findNode(self.selectedNodeId)
  local fam = self.towersCfg[towerType]
  if not node or not fam or not fam.tiers or not fam.tiers[1] then
    return false
  end
  local tier1 = fam.tiers[1]
  if self.gold < tier1.cost then
    self:addFloatingText("골드 부족!", node.position.x, node.position.y, { 1, 0.4, 0.4 })
    return false
  end

  self.gold = self.gold - tier1.cost
  local tower = {
    id = self:nextId("tower"),
    nodeId = node.id,
    type = towerType,
    tier = 1,
    position = { x = node.position.x, y = node.position.y },
    rallyPoint = self.pathSystem:resolveRallyPoint(node.position, tier1.range or 175),
    attackCooldown = 0,
    totalInvested = tier1.cost,
  }
  self.towers[#self.towers + 1] = tower
  if towerType == "barracks" then
    self:syncBarracksSoldiers(tower)
  end
  self.selectedTowerId = tower.id
  self.selectedNodeId = nil
  return true
end

function GameEngine:upgradeSelectedTower()
  if not self.selectedTowerId then
    return false
  end
  for _, tower in ipairs(self.towers) do
    if tower.id == self.selectedTowerId then
      if tower.tier >= 3 then
        return false
      end
      local fam = self.towersCfg[tower.type]
      local nextTier = fam.tiers[tower.tier + 1]
      if not nextTier or self.gold < nextTier.cost then
        self:addFloatingText("골드 부족!", tower.position.x, tower.position.y, { 1, 0.4, 0.4 })
        return false
      end
      self.gold = self.gold - nextTier.cost
      tower.tier = tower.tier + 1
      tower.totalInvested = tower.totalInvested + nextTier.cost
      if tower.type == "barracks" then
        self:syncBarracksSoldiers(tower)
      end
      return true
    end
  end
  return false
end

function GameEngine:sellSelectedTower()
  if not self.selectedTowerId then
    return false
  end
  for i, tower in ipairs(self.towers) do
    if tower.id == self.selectedTowerId then
      local refund = math.floor(tower.totalInvested * 0.7)
      self.gold = self.gold + refund
      for j = #self.soldiers, 1, -1 do
        local s = self.soldiers[j]
        if s.towerId == tower.id then
          if s.engagedEnemyId then
            for _, e in ipairs(self.enemies) do
              if e.id == s.engagedEnemyId and e.blockedById == s.id then
                e.blockedById = nil
              end
            end
          end
          table.remove(self.soldiers, j)
        end
      end
      table.remove(self.towers, i)
      self.selectedTowerId = nil
      return true
    end
  end
  return false
end

function GameEngine:syncBarracksSoldiers(tower)
  local fam = self.towersCfg[tower.type]
  local stats = fam.tiers[tower.tier].unitStats
  local existing = {}
  for _, s in ipairs(self.soldiers) do
    if s.towerId == tower.id then
      existing[#existing + 1] = s
    end
  end

  local offsets = {
    { x = -18, y = -8 },
    { x = 18, y = -8 },
    { x = 0, y = 14 },
  }

  for idx = 1, (stats.count or 3) do
    local off = offsets[idx] or { x = 0, y = 0 }
    local s = existing[idx]
    if s then
      s.maxHp = stats.maxHp
      s.hp = math.min(s.maxHp, s.hp + math.floor(stats.maxHp * 0.3))
      s.damage = stats.damage
      s.attackInterval = stats.attackInterval
      s.armor = stats.armor
      s.respawnTime = stats.respawnTime
      s.moveSpeed = stats.moveSpeed
    else
      self.soldiers[#self.soldiers + 1] = {
        id = self:nextId("soldier"),
        towerId = tower.id,
        position = { x = tower.rallyPoint.x + off.x, y = tower.rallyPoint.y + off.y },
        home = { x = tower.rallyPoint.x + off.x, y = tower.rallyPoint.y + off.y },
        hp = stats.maxHp,
        maxHp = stats.maxHp,
        damage = stats.damage,
        attackInterval = stats.attackInterval,
        attackCooldown = 0,
        armor = stats.armor,
        respawnTime = stats.respawnTime,
        respawnTimer = 0,
        moveSpeed = stats.moveSpeed,
        isAlive = true,
        engagedEnemyId = nil,
      }
    end
  end
end

function GameEngine:spawnEnemy(sp)
  local cfg = self.enemiesCfg[sp.enemyId]
  if not cfg then
    return
  end
  local maxHp = math.max(1, math.floor(cfg.maxHp * sp.hpScale + 0.5))
  local dmg = math.max(1, math.floor(cfg.damage * sp.damageScale + 0.5))
  local gold = math.max(1, math.floor(cfg.goldReward * sp.goldScale + 0.5))
  local totalLen = self.pathSystem:getTotalLength(sp.pathId)
  local pos = self.pathSystem:samplePosition(sp.pathId, 0)

  self.enemies[#self.enemies + 1] = {
    id = self:nextId("enemy"),
    configId = sp.enemyId,
    waveNumber = sp.waveNumber,
    archetype = cfg.archetype,
    pathId = sp.pathId,
    distanceTraveled = 0,
    totalPathLength = totalLen,
    position = pos,
    hp = maxHp,
    maxHp = maxHp,
    damage = dmg,
    attackInterval = cfg.attackInterval,
    attackCooldown = 0,
    armor = cfg.armor or 0,
    magicResist = cfg.magicResist or 0,
    moveSpeed = cfg.moveSpeed,
    isFlying = cfg.isFlying == true,
    goldReward = gold,
    livesCost = cfg.livesCost or 1,
    radius = cfg.radius or 14,
    blockedById = nil,
  }
end

function GameEngine:damageEnemy(enemy, rawDmg, dmgType)
  if enemy.hp <= 0 then
    return
  end
  local mult = 1.0
  if dmgType == "physical" then
    mult = 1.0 - (enemy.armor or 0)
  elseif dmgType == "magic" then
    mult = 1.0 - (enemy.magicResist or 0)
  end
  local finalDmg = math.max(1, math.floor(rawDmg * mult + 0.5))
  enemy.hp = math.max(0, enemy.hp - finalDmg)

  if enemy.hp <= 0 then
    self.gold = self.gold + enemy.goldReward
    self.totalKills = self.totalKills + 1
    self.score = self.score + enemy.goldReward * 10
    self:addFloatingText("+" .. enemy.goldReward .. "G", enemy.position.x, enemy.position.y, { 1, 0.85, 0.25 })
    if enemy.blockedById then
      for _, s in ipairs(self.soldiers) do
        if s.id == enemy.blockedById and s.engagedEnemyId == enemy.id then
          s.engagedEnemyId = nil
        end
      end
      enemy.blockedById = nil
    end
  end
end

function GameEngine:update(realDt)
  for i = #self.floatingTexts, 1, -1 do
    local ft = self.floatingTexts[i]
    ft.elapsed = ft.elapsed + realDt
    ft.y = ft.y - 24 * realDt
    if ft.elapsed >= ft.duration then
      table.remove(self.floatingTexts, i)
    end
  end

  if self.phase ~= "playing" then
    return
  end

  local dt = math.min(realDt, 0.05) * self.speed
  self.elapsedTime = self.elapsedTime + dt

  self:updateWaveSpawner(dt)
  self:updateSoldiers(dt)
  self:updateTowers(dt)
  self:updateProjectiles(dt)
  self:updateEnemies(dt)
  self:checkWaveCompletions()
end

function GameEngine:updateWaveSpawner(dt)
  local w = self.wave
  if not w.battleStarted then
    return
  end

  while #w.pendingSpawns > 0 and w.pendingSpawns[1].spawnAt <= self.elapsedTime do
    local sp = table.remove(w.pendingSpawns, 1)
    self:spawnEnemy(sp)
  end

  if w.currentWave >= w.maxWaves then
    return
  end

  for _, side in ipairs({ "north", "south" }) do
    local lane = w.lanes[side]
    lane.countdown = math.max(0, lane.countdown - dt)
    if lane.countdown <= 0 then
      self:deployLaneWave(side, false)
    end
  end
end

function GameEngine:updateSoldiers(dt)
  for _, s in ipairs(self.soldiers) do
    if not s.isAlive then
      s.respawnTimer = s.respawnTimer - dt
      if s.respawnTimer <= 0 then
        s.isAlive = true
        s.hp = s.maxHp
        s.position = { x = s.home.x, y = s.home.y }
      end
    else
      s.attackCooldown = math.max(0, s.attackCooldown - dt)
      local engaged = nil
      if s.engagedEnemyId then
        for _, e in ipairs(self.enemies) do
          if e.id == s.engagedEnemyId and e.hp > 0 then
            engaged = e
            break
          end
        end
        if not engaged then
          s.engagedEnemyId = nil
        end
      end

      if not engaged then
        local bestDist = 75
        for _, e in ipairs(self.enemies) do
          if e.hp > 0 and not e.isFlying and not e.blockedById then
            local d = dist(s.home, e.position)
            if d <= bestDist then
              bestDist = d
              engaged = e
            end
          end
        end
        if engaged then
          engaged.blockedById = s.id
          s.engagedEnemyId = engaged.id
        end
      end

      if engaged then
        if dist(s.position, engaged.position) > 22 then
          s.position = moveTowards(s.position, { x = engaged.position.x + 12, y = engaged.position.y }, s.moveSpeed * dt)
        elseif s.attackCooldown <= 0 then
          s.attackCooldown = s.attackInterval
          self:damageEnemy(engaged, s.damage, "physical")
        end
      else
        if dist(s.position, s.home) > 2 then
          s.position = moveTowards(s.position, s.home, s.moveSpeed * dt)
        end
      end
    end
  end
end

function GameEngine:updateTowers(dt)
  for _, tower in ipairs(self.towers) do
    if tower.type ~= "barracks" then
      local fam = self.towersCfg[tower.type]
      local stats = fam.tiers[tower.tier]
      tower.attackCooldown = math.max(0, tower.attackCooldown - dt)
      if tower.attackCooldown <= 0 then
        local target = nil
        local bestProg = -1
        for _, e in ipairs(self.enemies) do
          if e.hp > 0 then
            local domainOk = stats.targetDomain == "both" or (stats.targetDomain == "ground" and not e.isFlying)
            if domainOk and dist(tower.position, e.position) <= (stats.range or 180) + e.radius then
              local prog = e.distanceTraveled / math.max(1, e.totalPathLength)
              if prog > bestProg then
                bestProg = prog
                target = e
              end
            end
          end
        end
        if target then
          tower.attackCooldown = stats.attackInterval
          self.projectiles[#self.projectiles + 1] = {
            x = tower.position.x,
            y = tower.position.y - 20,
            startX = tower.position.x,
            startY = tower.position.y - 20,
            targetId = target.id,
            targetX = target.position.x,
            targetY = target.position.y,
            speed = stats.projectileSpeed or 420,
            damage = stats.damage,
            damageType = stats.damageType,
            splashRadius = stats.splashRadius or 0,
            towerType = tower.type,
            progress = 0,
          }
        end
      end
    end
  end
end

function GameEngine:updateProjectiles(dt)
  for i = #self.projectiles, 1, -1 do
    local p = self.projectiles[i]
    for _, e in ipairs(self.enemies) do
      if e.id == p.targetId and e.hp > 0 then
        p.targetX = e.position.x
        p.targetY = e.position.y
        break
      end
    end

    local totalDist = math.max(1, dist({ x = p.startX, y = p.startY }, { x = p.targetX, y = p.targetY }))
    p.progress = p.progress + (p.speed * dt) / totalDist
    local t = math.min(1, p.progress)
    p.x = p.startX + (p.targetX - p.startX) * t
    p.y = p.startY + (p.targetY - p.startY) * t

    if p.progress >= 1 then
      if p.splashRadius > 0 then
        for _, e in ipairs(self.enemies) do
          if e.hp > 0 and not e.isFlying and dist({ x = p.targetX, y = p.targetY }, e.position) <= p.splashRadius + e.radius then
            self:damageEnemy(e, p.damage, p.damageType)
          end
        end
      else
        for _, e in ipairs(self.enemies) do
          if e.id == p.targetId and e.hp > 0 then
            self:damageEnemy(e, p.damage, p.damageType)
            break
          end
        end
      end
      table.remove(self.projectiles, i)
    end
  end
end

function GameEngine:updateEnemies(dt)
  for i = #self.enemies, 1, -1 do
    local e = self.enemies[i]
    if e.hp <= 0 then
      table.remove(self.enemies, i)
    elseif e.blockedById then
      local blocker = nil
      for _, s in ipairs(self.soldiers) do
        if s.id == e.blockedById and s.isAlive then
          blocker = s
          break
        end
      end
      if not blocker then
        e.blockedById = nil
      else
        e.attackCooldown = math.max(0, e.attackCooldown - dt)
        if e.attackCooldown <= 0 then
          e.attackCooldown = e.attackInterval
          local mitigated = math.max(1, math.floor(e.damage * (1 - blocker.armor) + 0.5))
          blocker.hp = blocker.hp - mitigated
          if blocker.hp <= 0 then
            blocker.hp = 0
            blocker.isAlive = false
            blocker.respawnTimer = blocker.respawnTime
            blocker.engagedEnemyId = nil
            e.blockedById = nil
          end
        end
      end
    else
      e.distanceTraveled = e.distanceTraveled + e.moveSpeed * dt
      if e.distanceTraveled >= e.totalPathLength then
        self.lives = math.max(0, self.lives - e.livesCost)
        table.remove(self.enemies, i)
        if self.lives <= 0 then
          self.phase = "game_over"
        end
      else
        e.position = self.pathSystem:samplePosition(e.pathId, e.distanceTraveled)
      end
    end
  end
end

function GameEngine:checkWaveCompletions()
  local w = self.wave
  while w.highestCompletedWave < w.currentWave do
    local check = w.highestCompletedWave + 1
    local stillSpawning = false
    for _, sp in ipairs(w.pendingSpawns) do
      if sp.waveNumber <= check then
        stillSpawning = true
        break
      end
    end
    local stillAlive = false
    for _, e in ipairs(self.enemies) do
      if e.waveNumber <= check and e.hp > 0 then
        stillAlive = true
        break
      end
    end
    if stillSpawning or stillAlive then
      break
    end
    w.highestCompletedWave = check
    local bonus = math.floor((20 + check * 5) * 1.5 + 0.5)
    self.gold = self.gold + bonus
    self:addFloatingText("WAVE " .. check .. " CLEAR! +" .. bonus .. "G", self.map.chokePoint.position.x, 100, { 0.3, 0.9, 0.5 })
  end

  if w.highestCompletedWave >= w.maxWaves and #w.pendingSpawns == 0 and #self.enemies == 0 then
    self.score = self.score + self.lives * 500
    self.victory = true
    self.phase = "game_over"
  end
end

return GameEngine
