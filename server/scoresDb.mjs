import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_DB_DIR = path.resolve(process.cwd(), 'data');
const DEFAULT_DB_PATH = path.join(DEFAULT_DB_DIR, 'hall_of_fame.db');
const DEFAULT_PLAYERS_PATH = path.join(DEFAULT_DB_DIR, 'players.json');

let dbInstance = null;

function readPlayersFile(playersPath = DEFAULT_PLAYERS_PATH) {
  try {
    if (!fs.existsSync(playersPath)) return {};
    const raw = fs.readFileSync(playersPath, 'utf-8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writePlayersFile(players, playersPath = DEFAULT_PLAYERS_PATH) {
  fs.mkdirSync(path.dirname(playersPath), { recursive: true });
  fs.writeFileSync(playersPath, JSON.stringify(players, null, 2), 'utf-8');
}

function normalizePlayerId(rawId) {
  return typeof rawId === 'string' ? rawId.trim().slice(0, 20) : '';
}

const MASTER_PLAYER_ID = '아빠';
const MASTER_DIAMONDS = 999999999;
const DEFAULT_STARTING_DIAMONDS = 100;

export function getAllPlayers(playersPath = DEFAULT_PLAYERS_PATH) {
  const players = readPlayersFile(playersPath);
  for (const [id, profile] of Object.entries(players)) {
    if (id === MASTER_PLAYER_ID && profile && typeof profile === 'object') {
      profile.diamonds = MASTER_DIAMONDS;
    } else if (profile && typeof profile === 'object' && typeof profile.diamonds !== 'number') {
      profile.diamonds = DEFAULT_STARTING_DIAMONDS;
    }
  }
  return players;
}

export function upsertPlayerProfile(payload, playersPath = DEFAULT_PLAYERS_PATH) {
  const id = normalizePlayerId(payload?.id);
  if (!id) {
    throw new Error('Player ID is required');
  }
  const players = readPlayersFile(playersPath);
  const existing = players[id];
  const reqStage = Math.max(1, Math.min(8, Math.floor(Number(payload?.unlockedStage) || 1)));
  const reqScore = Math.max(0, Math.floor(Number(payload?.highScore) || 0));
  const hasDiamonds = payload?.diamonds !== undefined && payload?.diamonds !== null && Number.isFinite(Number(payload.diamonds));
  const existingDiamonds = typeof existing?.diamonds === 'number' ? Math.max(0, Math.floor(existing.diamonds)) : DEFAULT_STARTING_DIAMONDS;

  const clientUpdatedAtMs = typeof payload?.updatedAt === 'string' ? Date.parse(payload.updatedAt) : Number.NaN;
  const serverUpdatedAtMs = typeof existing?.updatedAt === 'string' ? Date.parse(existing.updatedAt) : Number.NaN;
  const clientIsNewer =
    Number.isFinite(clientUpdatedAtMs) &&
    (!Number.isFinite(serverUpdatedAtMs) || clientUpdatedAtMs > serverUpdatedAtMs);

  let nextDiamonds;
  if (id === MASTER_PLAYER_ID) {
    nextDiamonds = MASTER_DIAMONDS;
  } else if (existing) {
    if (payload?.forceDiamonds === true && hasDiamonds) {
      nextDiamonds = Math.max(0, Math.floor(Number(payload.diamonds)));
    } else if (hasDiamonds && clientIsNewer) {
      nextDiamonds = Math.max(0, Math.floor(Number(payload.diamonds)));
    } else {
      nextDiamonds = existingDiamonds;
    }
  } else {
    nextDiamonds = hasDiamonds
      ? Math.max(0, Math.floor(Number(payload.diamonds)))
      : DEFAULT_STARTING_DIAMONDS;
  }

  const profile = {
    id,
    unlockedStage: existing ? Math.max(Number(existing.unlockedStage) || 1, reqStage) : reqStage,
    highScore: existing ? Math.max(Number(existing.highScore) || 0, reqScore) : reqScore,
    diamonds: nextDiamonds,
    updatedAt: new Date().toISOString(),
  };
  players[id] = profile;
  writePlayersFile(players, playersPath);
  return { player: profile, players };
}

export function getScoresDb(dbPath = DEFAULT_DB_PATH) {
  if (dbInstance) return dbInstance;
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS hall_of_fame (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nickname TEXT NOT NULL,
      score INTEGER NOT NULL,
      wave INTEGER NOT NULL,
      kills INTEGER NOT NULL,
      hero_id TEXT NOT NULL,
      hero_name TEXT NOT NULL,
      map_id TEXT NOT NULL,
      victory INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_hall_of_fame_rank
      ON hall_of_fame (score DESC, wave DESC, id ASC);
  `);
  dbInstance = db;
  return db;
}

function mapRow(row) {
  return {
    id: Number(row.id),
    nickname: String(row.nickname),
    score: Number(row.score),
    wave: Number(row.wave),
    kills: Number(row.kills),
    heroId: String(row.hero_id),
    heroName: String(row.hero_name),
    mapId: String(row.map_id),
    victory: Boolean(row.victory),
    createdAt: String(row.created_at),
  };
}

export function getTopScores(limit = 10, dbPath = DEFAULT_DB_PATH) {
  const safeLimit = Math.max(1, Math.min(50, Math.floor(Number(limit) || 10)));
  const db = getScoresDb(dbPath);
  const stmt = db.prepare(`
    SELECT id, nickname, score, wave, kills, hero_id, hero_name, map_id, victory, created_at
    FROM hall_of_fame
    ORDER BY score DESC, wave DESC, id ASC
    LIMIT ?
  `);
  return stmt.all(safeLimit).map(mapRow);
}

export function insertScore(payload, dbPath = DEFAULT_DB_PATH) {
  const db = getScoresDb(dbPath);
  const rawNick = typeof payload?.nickname === 'string' ? payload.nickname.trim() : '';
  const nickname = (rawNick || '무명 용사').slice(0, 16);
  const score = Math.max(0, Math.floor(Number(payload?.score) || 0));
  const wave = Math.max(0, Math.floor(Number(payload?.wave) || 0));
  const kills = Math.max(0, Math.floor(Number(payload?.kills) || 0));
  const heroId = typeof payload?.heroId === 'string' ? payload.heroId.slice(0, 32) : 'baldur';
  const heroName = typeof payload?.heroName === 'string' ? payload.heroName.slice(0, 48) : '발두르';
  const mapId = typeof payload?.mapId === 'string' ? payload.mapId.slice(0, 64) : 'shattered_ravine_citadel';
  const victory = payload?.victory ? 1 : 0;

  const insertStmt = db.prepare(`
    INSERT INTO hall_of_fame (nickname, score, wave, kills, hero_id, hero_name, map_id, victory)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const result = insertStmt.run(nickname, score, wave, kills, heroId, heroName, mapId, victory);
  const insertedId = Number(result.lastInsertRowid);

  const entryRow = db
    .prepare(
      `SELECT id, nickname, score, wave, kills, hero_id, hero_name, map_id, victory, created_at
       FROM hall_of_fame WHERE id = ?`,
    )
    .get(insertedId);

  const rankRow = db
    .prepare(
      `SELECT COUNT(*) + 1 AS rank
       FROM hall_of_fame
       WHERE score > ?
          OR (score = ? AND wave > ?)
          OR (score = ? AND wave = ? AND id < ?)`,
    )
    .get(score, score, wave, score, wave, insertedId);

  return {
    entry: mapRow(entryRow),
    rank: Number(rankRow?.rank ?? 1),
    scores: getTopScores(10, dbPath),
  };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 64 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, data) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

export function attachScoresApi(middlewares) {
  middlewares.use('/api/scores', async (req, res, next) => {
    if (req.method === 'GET') {
      try {
        const scores = getTopScores(10);
        sendJson(res, 200, { scores });
      } catch (err) {
        sendJson(res, 500, { error: err instanceof Error ? err.message : 'Failed to load scores' });
      }
      return;
    }

    if (req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const result = insertScore(body);
        sendJson(res, 201, result);
      } catch (err) {
        sendJson(res, 400, { error: err instanceof Error ? err.message : 'Invalid score payload' });
      }
      return;
    }

    next();
  });

  middlewares.use('/api/players', async (req, res, next) => {
    if (req.method === 'GET') {
      try {
        const players = getAllPlayers();
        sendJson(res, 200, { players });
      } catch (err) {
        sendJson(res, 500, { error: err instanceof Error ? err.message : 'Failed to load players' });
      }
      return;
    }

    if (req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const result = upsertPlayerProfile(body);
        sendJson(res, 200, result);
      } catch (err) {
        sendJson(res, 400, { error: err instanceof Error ? err.message : 'Invalid player payload' });
      }
      return;
    }

    next();
  });
}
