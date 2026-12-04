local PathSystem = {}
PathSystem.__index = PathSystem

local function dist(a, b)
  local dx = b.x - a.x
  local dy = b.y - a.y
  return math.sqrt(dx * dx + dy * dy)
end

function PathSystem.new(mapConfig)
  local self = setmetatable({}, PathSystem)
  self.paths = {}
  for _, p in ipairs(mapConfig.paths or {}) do
    local wps = p.waypoints or {}
    local segLens = {}
    local total = 0
    for i = 1, #wps - 1 do
      local len = dist(wps[i], wps[i + 1])
      segLens[i] = len
      total = total + len
    end
    self.paths[p.id] = {
      id = p.id,
      waypoints = wps,
      segLens = segLens,
      totalLength = total,
    }
  end
  return self
end

function PathSystem:getTotalLength(pathId)
  local p = self.paths[pathId]
  return p and p.totalLength or 0
end

function PathSystem:samplePosition(pathId, traveled)
  local p = self.paths[pathId]
  if not p or #p.waypoints == 0 then
    return { x = 0, y = 0 }
  end
  if traveled <= 0 then
    return { x = p.waypoints[1].x, y = p.waypoints[1].y }
  end
  local rem = traveled
  for i = 1, #p.segLens do
    local segLen = p.segLens[i]
    if rem <= segLen or i == #p.segLens then
      local t = segLen > 0 and math.min(1, rem / segLen) or 0
      local a = p.waypoints[i]
      local b = p.waypoints[i + 1]
      return {
        x = a.x + (b.x - a.x) * t,
        y = a.y + (b.y - a.y) * t,
      }
    end
    rem = rem - segLen
  end
  local last = p.waypoints[#p.waypoints]
  return { x = last.x, y = last.y }
end

function PathSystem:resolveRallyPoint(towerPos, maxRange)
  local bestPt = { x = towerPos.x, y = towerPos.y }
  local bestDist = math.huge
  for _, p in pairs(self.paths) do
    for _, wp in ipairs(p.waypoints) do
      local d = dist(towerPos, wp)
      if d <= maxRange and d < bestDist then
        bestDist = d
        bestPt = { x = wp.x, y = wp.y }
      end
    end
  end
  return bestPt
end

return PathSystem
