local Renderer = {}
Renderer.__index = Renderer

local TOWER_COLORS = {
  barracks = { 0.18, 0.45, 0.92 },
  archer = { 0.16, 0.72, 0.36 },
  mage = { 0.62, 0.32, 0.92 },
  artillery = { 0.92, 0.45, 0.14 },
}

local ENEMY_COLORS = {
  goblin = { 0.4, 0.68, 0.12 },
  orc_knight = { 0.38, 0.45, 0.55 },
  wolf_knight = { 0.52, 0.34, 0.22 },
  dark_shaman = { 0.58, 0.25, 0.85 },
  harpy = { 0.2, 0.75, 0.85 },
  phantom_lord = { 0.75, 0.2, 0.95 },
  abyssal_archmage = { 0.35, 0.65, 1.0 },
  pirate_lord = { 0.92, 0.28, 0.28 },
  medusa = { 0.16, 0.82, 0.52 },
}

function Renderer.new()
  local self = setmetatable({}, Renderer)
  if love.filesystem.getInfo("assets/font.ttf") then
    self.font = love.graphics.newFont("assets/font.ttf", 14)
    self.bigFont = love.graphics.newFont("assets/font.ttf", 24)
  else
    self.font = love.graphics.newFont(14)
    self.bigFont = love.graphics.newFont(24)
  end
  self.scale = 1
  self.offsetX = 0
  self.offsetY = 0
  return self
end

function Renderer:updateViewport(mapW, mapH)
  local winW, winH = love.graphics.getDimensions()
  local hudH = 56
  local availH = math.max(100, winH - hudH)
  self.scale = math.min(winW / mapW, availH / mapH)
  self.offsetX = (winW - mapW * self.scale) * 0.5
  self.offsetY = hudH + (availH - mapH * self.scale) * 0.5
end

function Renderer:screenToWorld(sx, sy)
  return (sx - self.offsetX) / self.scale, (sy - self.offsetY) / self.scale
end

function Renderer:draw(engine)
  local map = engine.map
  self:updateViewport(map.width, map.height)

  local isMech = map.theme == "mechanic"
  if isMech then
    love.graphics.clear(0.08, 0.11, 0.16)
  else
    love.graphics.clear(0.14, 0.24, 0.12)
  end

  love.graphics.push()
  love.graphics.translate(self.offsetX, self.offsetY)
  love.graphics.scale(self.scale, self.scale)

  -- Map background
  if isMech then
    love.graphics.setColor(0.11, 0.15, 0.22)
  else
    love.graphics.setColor(0.24, 0.42, 0.17)
  end
  love.graphics.rectangle("fill", 0, 0, map.width, map.height)

  -- Rivers
  for _, river in ipairs(map.rivers or {}) do
    if river.points and #river.points >= 2 then
      love.graphics.setColor(0.08, 0.48, 0.62, 0.9)
      love.graphics.setLineWidth(river.width or 44)
      local pts = {}
      for _, pt in ipairs(river.points) do
        pts[#pts + 1] = pt.x
        pts[#pts + 1] = pt.y
      end
      love.graphics.line(pts)
    end
  end

  -- Roads
  love.graphics.setLineJoin("miter")
  for _, p in ipairs(map.paths or {}) do
    if p.waypoints and #p.waypoints >= 2 then
      local pts = {}
      for _, wp in ipairs(p.waypoints) do
        pts[#pts + 1] = wp.x
        pts[#pts + 1] = wp.y
      end
      love.graphics.setColor(0.22, 0.17, 0.12, 0.7)
      love.graphics.setLineWidth((map.roadWidth or 42) + 8)
      love.graphics.line(pts)

      if isMech then
        love.graphics.setColor(0.26, 0.32, 0.42)
      else
        love.graphics.setColor(0.76, 0.65, 0.45)
      end
      love.graphics.setLineWidth(map.roadWidth or 42)
      love.graphics.line(pts)
    end
  end
  love.graphics.setLineWidth(1)

  -- Portals & Exits
  for _, sp in ipairs(map.spawnPortals or {}) do
    love.graphics.setColor(0.92, 0.25, 0.25)
    love.graphics.circle("fill", sp.position.x, sp.position.y, 18)
    love.graphics.setColor(1, 1, 1)
    love.graphics.circle("line", sp.position.x, sp.position.y, 18)
  end

  local exits = (map.exitPoints and #map.exitPoints > 0) and map.exitPoints or { map.exitPoint }
  for _, ex in ipairs(exits) do
    love.graphics.setColor(0.2, 0.68, 0.98)
    love.graphics.rectangle("fill", ex.x - 20, ex.y - 20, 40, 40, 6, 6)
    love.graphics.setColor(1, 1, 1)
    love.graphics.rectangle("line", ex.x - 20, ex.y - 20, 40, 40, 6, 6)
  end

  -- Build nodes
  for _, node in ipairs(map.buildNodes or {}) do
    local hasTower = engine:getTowerOnNode(node.id) ~= nil
    if not hasTower then
      local isSel = engine.selectedNodeId == node.id
      local isHov = engine.hoveredNodeId == node.id
      love.graphics.setColor(isSel and { 0.98, 0.82, 0.2, 0.35 } or isHov and { 0.6, 0.85, 1, 0.25 } or { 0.1, 0.14, 0.2, 0.55 })
      love.graphics.circle("fill", node.position.x, node.position.y, 24)
      love.graphics.setColor(isSel and { 0.98, 0.82, 0.2 } or { 0.55, 0.65, 0.78 })
      love.graphics.circle("line", node.position.x, node.position.y, 24)
    end
  end

  -- Towers
  for _, tower in ipairs(engine.towers) do
    local col = TOWER_COLORS[tower.type] or { 0.7, 0.7, 0.7 }
    local isSel = engine.selectedTowerId == tower.id
    if isSel then
      local fam = engine.towersCfg[tower.type]
      local stats = fam.tiers[tower.tier]
      love.graphics.setColor(col[1], col[2], col[3], 0.14)
      love.graphics.circle("fill", tower.position.x, tower.position.y, stats.range or 175)
      love.graphics.setColor(col[1], col[2], col[3], 0.65)
      love.graphics.circle("line", tower.position.x, tower.position.y, stats.range or 175)
    end
    love.graphics.setColor(col)
    love.graphics.rectangle("fill", tower.position.x - 20, tower.position.y - 20, 40, 40, 8, 8)
    love.graphics.setColor(isSel and { 1, 0.9, 0.2 } or { 0.95, 0.95, 1 })
    love.graphics.setLineWidth(isSel and 3 or 1.5)
    love.graphics.rectangle("line", tower.position.x - 20, tower.position.y - 20, 40, 40, 8, 8)
    love.graphics.setLineWidth(1)

    love.graphics.setFont(self.font)
    love.graphics.setColor(1, 1, 1)
    love.graphics.printf("T" .. tower.tier, tower.position.x - 20, tower.position.y - 8, 40, "center")
  end

  -- Soldiers
  for _, s in ipairs(engine.soldiers) do
    if s.isAlive then
      love.graphics.setColor(0.25, 0.55, 0.98)
      love.graphics.circle("fill", s.position.x, s.position.y, 8)
      love.graphics.setColor(1, 1, 1)
      love.graphics.circle("line", s.position.x, s.position.y, 8)
      local r = math.max(0, s.hp / math.max(1, s.maxHp))
      love.graphics.setColor(0, 0, 0, 0.7)
      love.graphics.rectangle("fill", s.position.x - 10, s.position.y - 14, 20, 3)
      love.graphics.setColor(0.25, 0.85, 0.45)
      love.graphics.rectangle("fill", s.position.x - 10, s.position.y - 14, 20 * r, 3)
    end
  end

  -- Enemies
  for _, e in ipairs(engine.enemies) do
    local col = ENEMY_COLORS[e.configId] or { 0.85, 0.25, 0.25 }
    local rad = e.radius or 14
    if e.isFlying then
      love.graphics.setColor(0, 0, 0, 0.35)
      love.graphics.ellipse("fill", e.position.x, e.position.y + 16, rad * 0.8, rad * 0.35)
    end
    love.graphics.setColor(col)
    love.graphics.circle("fill", e.position.x, e.position.y, rad)
    love.graphics.setColor(e.archetype == "boss" and { 1, 0.85, 0.2 } or { 0.1, 0.1, 0.1 })
    love.graphics.setLineWidth(e.archetype == "boss" and 2.5 or 1.2)
    love.graphics.circle("line", e.position.x, e.position.y, rad)
    love.graphics.setLineWidth(1)

    local r = math.max(0, e.hp / math.max(1, e.maxHp))
    love.graphics.setColor(0, 0, 0, 0.75)
    love.graphics.rectangle("fill", e.position.x - 16, e.position.y - rad - 8, 32, 4)
    love.graphics.setColor(0.95, 0.25, 0.25)
    love.graphics.rectangle("fill", e.position.x - 16, e.position.y - rad - 8, 32 * r, 4)
  end

  -- Projectiles
  for _, p in ipairs(engine.projectiles) do
    love.graphics.setColor(p.towerType == "mage" and { 0.75, 0.45, 1 } or p.towerType == "artillery" and { 1, 0.65, 0.2 } or { 0.95, 0.95, 0.7 })
    love.graphics.circle("fill", p.x, p.y, p.towerType == "artillery" and 5 or 3.5)
  end

  -- Floating texts
  love.graphics.setFont(self.font)
  for _, ft in ipairs(engine.floatingTexts) do
    local alpha = math.max(0, 1 - ft.elapsed / ft.duration)
    love.graphics.setColor(ft.color[1], ft.color[2], ft.color[3], alpha)
    love.graphics.print(ft.text, ft.x - 30, ft.y)
  end

  love.graphics.pop()

  -- Top HUD bar
  local winW, winH = love.graphics.getDimensions()
  love.graphics.setColor(0.06, 0.08, 0.13, 0.95)
  love.graphics.rectangle("fill", 0, 0, winW, 56)
  love.graphics.setColor(0.35, 0.42, 0.55, 0.5)
  love.graphics.line(0, 56, winW, 56)

  love.graphics.setFont(self.font)
  love.graphics.setColor(1, 0.85, 0.25)
  love.graphics.print("GOLD: " .. engine.gold, 16, 10)
  love.graphics.setColor(1, 0.45, 0.45)
  love.graphics.print("LIVES: " .. engine.lives .. "/" .. engine.maxLives, 140, 10)
  love.graphics.setColor(0.65, 0.85, 1)
  love.graphics.print("WAVE: " .. engine.wave.currentWave .. "/" .. engine.wave.maxWaves, 280, 10)
  love.graphics.setColor(0.85, 0.95, 0.7)
  love.graphics.print("SCORE: " .. engine.score, 420, 10)
  love.graphics.setColor(0.9, 0.9, 0.95)
  love.graphics.print("SPEED: " .. engine.speed .. "x [F]  |  PAUSE [P]  |  NEXT WAVE [SPACE]  |  MAP [M]", 560, 10)

  if engine.selectedNodeId then
    love.graphics.setColor(0.98, 0.86, 0.35)
    love.graphics.print("BUILD: [1] Barracks (70G)  [2] Archer (70G)  [3] Mage (90G)  [4] Artillery (120G)", 16, 33)
  elseif engine.selectedTowerId then
    love.graphics.setColor(0.6, 0.95, 0.7)
    love.graphics.print("SELECTED TOWER: [U] Upgrade  |  [X] Sell (70% refund)", 16, 33)
  else
    love.graphics.setColor(0.65, 0.72, 0.82)
    love.graphics.print("Click a build slot to construct a tower, or press [SPACE] to start waves.", 16, 33)
  end

  -- Game Over / Victory overlay
  if engine.phase == "game_over" then
    love.graphics.setColor(0, 0, 0, 0.7)
    love.graphics.rectangle("fill", 0, 0, winW, winH)
    love.graphics.setFont(self.bigFont)
    love.graphics.setColor(engine.victory and { 1, 0.88, 0.25 } or { 1, 0.4, 0.4 })
    local msg = engine.victory and "VICTORY! 200 WAVES CLEARED!" or "GAME OVER"
    love.graphics.printf(msg, 0, winH * 0.4, winW, "center")
    love.graphics.setFont(self.font)
    love.graphics.setColor(1, 1, 1)
    love.graphics.printf("Wave: " .. engine.wave.currentWave .. "  |  Kills: " .. engine.totalKills .. "  |  Score: " .. engine.score, 0, winH * 0.48, winW, "center")
    love.graphics.printf("Press [R] to Restart", 0, winH * 0.54, winW, "center")
  end
end

return Renderer
