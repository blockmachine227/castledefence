import { saveLastNickname } from './HallOfFameService';

export interface PlayerProfile {
  id: string;
  unlockedStage: number;
  highScore: number;
  updatedAt: string;
}

const PLAYERS_STORAGE_KEY = 'castledefence_players_v1';
const CURRENT_PLAYER_ID_KEY = 'castledefence_current_player_id_v1';

export function normalizePlayerId(rawId: string): string {
  return rawId.trim().slice(0, 20);
}

export function getCurrentPlayerId(): string | null {
  try {
    const val = localStorage.getItem(CURRENT_PLAYER_ID_KEY);
    const clean = val ? normalizePlayerId(val) : '';
    return clean || null;
  } catch {
    return null;
  }
}

export function setCurrentPlayerId(id: string): void {
  const clean = normalizePlayerId(id);
  if (!clean) return;
  try {
    localStorage.setItem(CURRENT_PLAYER_ID_KEY, clean);
  } catch {
    // ignore storage errors
  }
  saveLastNickname(clean);
}

export function readLocalPlayers(): Record<string, PlayerProfile> {
  try {
    const raw = localStorage.getItem(PLAYERS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, PlayerProfile>)
      : {};
  } catch {
    return {};
  }
}

function writeLocalPlayers(players: Record<string, PlayerProfile>): void {
  try {
    localStorage.setItem(PLAYERS_STORAGE_KEY, JSON.stringify(players));
  } catch {
    // ignore storage errors
  }
}

function mergePlayerRecords(
  base: Record<string, PlayerProfile>,
  incoming: Record<string, PlayerProfile>,
): Record<string, PlayerProfile> {
  const merged: Record<string, PlayerProfile> = { ...base };
  for (const [key, item] of Object.entries(incoming)) {
    if (!item || typeof item.id !== 'string') continue;
    const prev = merged[key];
    if (!prev) {
      merged[key] = item;
    } else {
      merged[key] = {
        id: item.id,
        unlockedStage: Math.max(Number(prev.unlockedStage) || 1, Number(item.unlockedStage) || 1),
        highScore: Math.max(Number(prev.highScore) || 0, Number(item.highScore) || 0),
        updatedAt: item.updatedAt || prev.updatedAt,
      };
    }
  }
  return merged;
}

export function getCachedPlayer(rawId: string): PlayerProfile | null {
  const id = normalizePlayerId(rawId);
  if (!id) return null;
  return readLocalPlayers()[id] ?? null;
}

export async function fetchAllPlayers(): Promise<Record<string, PlayerProfile>> {
  const local = readLocalPlayers();
  try {
    const res = await fetch('/api/players', { method: 'GET' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { players?: Record<string, PlayerProfile> };
    const remote = data.players && typeof data.players === 'object' ? data.players : {};
    const merged = mergePlayerRecords(local, remote);
    writeLocalPlayers(merged);
    return merged;
  } catch {
    return local;
  }
}

export async function loadOrCreatePlayer(rawId: string): Promise<PlayerProfile> {
  const id = normalizePlayerId(rawId) || '무명용사';
  const local = readLocalPlayers();
  const existingLocal = local[id];
  const baseStage = Math.max(1, Number(existingLocal?.unlockedStage) || 1);
  const baseScore = Math.max(0, Number(existingLocal?.highScore) || 0);

  setCurrentPlayerId(id);

  try {
    const res = await fetch('/api/players', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, unlockedStage: baseStage, highScore: baseScore }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      player?: PlayerProfile;
      players?: Record<string, PlayerProfile>;
    };
    const merged = mergePlayerRecords(local, data.players ?? {});
    if (data.player) {
      merged[id] = data.player;
    }
    writeLocalPlayers(merged);
    return merged[id];
  } catch {
    const fallback: PlayerProfile = {
      id,
      unlockedStage: baseStage,
      highScore: baseScore,
      updatedAt: new Date().toISOString(),
    };
    local[id] = fallback;
    writeLocalPlayers(local);
    return fallback;
  }
}

export async function savePlayerProgress(
  rawId: string,
  unlockedStage: number,
  highScore: number,
): Promise<PlayerProfile> {
  const id = normalizePlayerId(rawId);
  if (!id) {
    throw new Error('Player ID is required');
  }
  const local = readLocalPlayers();
  const prev = local[id];
  const nextStage = Math.max(1, Number(prev?.unlockedStage) || 1, Math.floor(unlockedStage) || 1);
  const nextScore = Math.max(0, Number(prev?.highScore) || 0, Math.floor(highScore) || 0);

  const localProfile: PlayerProfile = {
    id,
    unlockedStage: nextStage,
    highScore: nextScore,
    updatedAt: new Date().toISOString(),
  };
  local[id] = localProfile;
  writeLocalPlayers(local);

  try {
    const res = await fetch('/api/players', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, unlockedStage: nextStage, highScore: nextScore }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      player?: PlayerProfile;
      players?: Record<string, PlayerProfile>;
    };
    const merged = mergePlayerRecords(local, data.players ?? {});
    if (data.player) {
      merged[id] = data.player;
    }
    writeLocalPlayers(merged);
    return merged[id];
  } catch {
    return localProfile;
  }
}
