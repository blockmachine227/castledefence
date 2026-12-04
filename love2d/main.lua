local GameEngine = require("src.game_engine")
local Renderer = require("src.renderer")

local engine
local renderer

function love.load()
  math.randomseed(os.time())
  engine = GameEngine.new()
  renderer = Renderer.new()
end

function love.update(dt)
  engine:update(dt)
end

function love.draw()
  renderer:draw(engine)
end

function love.mousepressed(x, y, button)
  if button == 1 then
    local wx, wy = renderer:screenToWorld(x, y)
    engine:handleWorldClick(wx, wy)
  elseif button == 2 then
    engine.selectedNodeId = nil
    engine.selectedTowerId = nil
  end
end

function love.mousemoved(x, y)
  local wx, wy = renderer:screenToWorld(x, y)
  engine:handleMouseMove(wx, wy)
end

function love.keypressed(key)
  if key == "space" or key == "n" then
    engine:startNextWave()
  elseif key == "p" then
    engine:togglePause()
  elseif key == "f" then
    engine:cycleSpeed()
  elseif key == "r" then
    engine:reset()
  elseif key == "m" then
    local nextMap = engine.selectedMapIndex == 1 and 2 or 1
    engine:switchMap(nextMap)
  elseif key == "1" then
    engine:buildTower("barracks")
  elseif key == "2" then
    engine:buildTower("archer")
  elseif key == "3" then
    engine:buildTower("mage")
  elseif key == "4" then
    engine:buildTower("artillery")
  elseif key == "u" then
    engine:upgradeSelectedTower()
  elseif key == "x" then
    engine:sellSelectedTower()
  elseif key == "escape" then
    engine.selectedNodeId = nil
    engine.selectedTowerId = nil
  end
end
