export interface HallOfFameEntry {
  id: number;
  nickname: string;
  score: number;
  wave: number;
  kills: number;
  heroId: string;
  heroName: string;
  mapId: string;
  victory: boolean;
  createdAt: string;
}

export interface SubmitScorePayload {
  nickname: string;
  score: number;
  wave: number;
  kills: number;
  heroId: string;
  heroName: string;
  mapId: string;
  victory: boolean;
}

export interface SubmitScoreResult {
  entry: HallOfFameEntry;
  rank: number;
  scores: HallOfFameEntry[];
}

const LOCAL_FALLBACK_KEY = 'castledefence_hall_of_fame_v1';
const LAST_NICKNAME_KEY = 'castledefence_last_nickname';

export function getSavedNickname(): string {
  try {
    return localStorage.getItem(LAST_NICKNAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveLastNickname(nickname: string): void {
  try {
    localStorage.setItem(LAST_NICKNAME_KEY, nickname);
  } catch {
    // ignore storage errors
  }
}

function readLocalFallback(): HallOfFameEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalFallback(scores: HallOfFameEntry[]): void {
  try {
    localStorage.setItem(LOCAL_FALLBACK_KEY, JSON.stringify(scores));
  } catch {
    // ignore storage errors
  }
}

export async function fetchHallOfFame(): Promise<HallOfFameEntry[]> {
  try {
    const res = await fetch('/api/scores', { method: 'GET' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { scores?: HallOfFameEntry[] };
    const scores = Array.isArray(data.scores) ? data.scores : [];
    writeLocalFallback(scores);
    return scores;
  } catch {
    return readLocalFallback()
      .slice()
      .sort((a, b) => b.score - a.score || b.wave - a.wave || a.id - b.id)
      .slice(0, 10);
  }
}

export async function submitHallOfFameScore(
  payload: SubmitScorePayload,
): Promise<SubmitScoreResult> {
  const cleanNick = payload.nickname.trim().slice(0, 16) || '무명 용사';
  saveLastNickname(cleanNick);

  try {
    const res = await fetch('/api/scores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, nickname: cleanNick }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as SubmitScoreResult;
    if (Array.isArray(data.scores)) {
      writeLocalFallback(data.scores);
    }
    return data;
  } catch {
    const existing = readLocalFallback();
    const nextEntry: HallOfFameEntry = {
      id: Date.now(),
      nickname: cleanNick,
      score: Math.max(0, Math.floor(payload.score)),
      wave: Math.max(0, Math.min(200, Math.floor(payload.wave))),
      kills: Math.max(0, Math.floor(payload.kills)),
      heroId: payload.heroId,
      heroName: payload.heroName,
      mapId: payload.mapId,
      victory: payload.victory,
      createdAt: new Date().toISOString(),
    };
    const merged = [...existing, nextEntry].sort(
      (a, b) => b.score - a.score || b.wave - a.wave || a.id - b.id,
    );
    const rank = merged.findIndex((e) => e.id === nextEntry.id) + 1;
    const top10 = merged.slice(0, 10);
    writeLocalFallback(top10);
    return { entry: nextEntry, rank, scores: top10 };
  }
}
