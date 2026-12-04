-- Minimal pure-Lua JSON decoder for LÖVE2D
local json = {}

local function skip_ws(str, i)
  while i <= #str do
    local b = str:byte(i)
    if b == 32 or b == 9 or b == 10 or b == 13 then
      i = i + 1
    else
      break
    end
  end
  return i
end

local parse_value

local function parse_string(str, i)
  i = i + 1 -- skip opening quote
  local out = {}
  while i <= #str do
    local c = str:sub(i, i)
    if c == '"' then
      return table.concat(out), i + 1
    elseif c == "\\" then
      local nxt = str:sub(i + 1, i + 1)
      if nxt == '"' or nxt == "\\" or nxt == "/" then
        out[#out + 1] = nxt
        i = i + 2
      elseif nxt == "b" then
        out[#out + 1] = "\b"
        i = i + 2
      elseif nxt == "f" then
        out[#out + 1] = "\f"
        i = i + 2
      elseif nxt == "n" then
        out[#out + 1] = "\n"
        i = i + 2
      elseif nxt == "r" then
        out[#out + 1] = "\r"
        i = i + 2
      elseif nxt == "t" then
        out[#out + 1] = "\t"
        i = i + 2
      elseif nxt == "u" then
        local hex = str:sub(i + 2, i + 5)
        local code = tonumber(hex, 16) or 32
        if code < 128 then
          out[#out + 1] = string.char(code)
        elseif code < 2048 then
          out[#out + 1] = string.char(192 + math.floor(code / 64), 128 + (code % 64))
        else
          out[#out + 1] = string.char(
            224 + math.floor(code / 4096),
            128 + (math.floor(code / 64) % 64),
            128 + (code % 64)
          )
        end
        i = i + 6
      else
        error("Invalid escape sequence in JSON at " .. i)
      end
    else
      out[#out + 1] = c
      i = i + 1
    end
  end
  error("Unterminated string in JSON")
end

local function parse_number(str, i)
  local s, e = str:find("^-?%d+%.?%d*[eE]?[+-]?%d*", i)
  if not s then
    error("Invalid number in JSON at " .. i)
  end
  return tonumber(str:sub(s, e)), e + 1
end

local function parse_array(str, i)
  i = skip_ws(str, i + 1)
  local arr = {}
  if str:sub(i, i) == "]" then
    return arr, i + 1
  end
  while true do
    local val
    val, i = parse_value(str, i)
    arr[#arr + 1] = val
    i = skip_ws(str, i)
    local ch = str:sub(i, i)
    if ch == "]" then
      return arr, i + 1
    elseif ch == "," then
      i = skip_ws(str, i + 1)
    else
      error("Expected ',' or ']' in JSON array at " .. i)
    end
  end
end

local function parse_object(str, i)
  i = skip_ws(str, i + 1)
  local obj = {}
  if str:sub(i, i) == "}" then
    return obj, i + 1
  end
  while true do
    if str:sub(i, i) ~= '"' then
      error("Expected string key in JSON object at " .. i)
    end
    local key
    key, i = parse_string(str, i)
    i = skip_ws(str, i)
    if str:sub(i, i) ~= ":" then
      error("Expected ':' in JSON object at " .. i)
    end
    i = skip_ws(str, i + 1)
    local val
    val, i = parse_value(str, i)
    obj[key] = val
    i = skip_ws(str, i)
    local ch = str:sub(i, i)
    if ch == "}" then
      return obj, i + 1
    elseif ch == "," then
      i = skip_ws(str, i + 1)
    else
      error("Expected ',' or '}' in JSON object at " .. i)
    end
  end
end

parse_value = function(str, i)
  i = skip_ws(str, i)
  local ch = str:sub(i, i)
  if ch == '"' then
    return parse_string(str, i)
  elseif ch == "{" then
    return parse_object(str, i)
  elseif ch == "[" then
    return parse_array(str, i)
  elseif ch == "t" and str:sub(i, i + 3) == "true" then
    return true, i + 4
  elseif ch == "f" and str:sub(i, i + 4) == "false" then
    return false, i + 5
  elseif ch == "n" and str:sub(i, i + 3) == "null" then
    return nil, i + 4
  else
    return parse_number(str, i)
  end
end

function json.decode(str)
  assert(type(str) == "string", "json.decode expects a string")
  local val = parse_value(str, 1)
  return val
end

return json
