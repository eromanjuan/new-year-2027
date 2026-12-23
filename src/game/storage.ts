/** localStorage persistence for MATCH OR MISS records + sound preference. */

export interface GameRecords {
  bestScore: number;
  bestCombo: number;
  totalGames: number;
  totalIgnited: number;
  totalMatchesEarned: number;
  soundOn: boolean;
}

export const STORAGE_KEY = 'ny27.matchOrMiss.v1';

export const DEFAULT_RECORDS: GameRecords = {
  bestScore: 0,
  bestCombo: 0,
  totalGames: 0,
  totalIgnited: 0,
  totalMatchesEarned: 0,
  soundOn: true,
};

const num = (v: unknown, fallback = 0): number => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
};

export function sanitizeRecords(raw: unknown): GameRecords {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    bestScore: num(r.bestScore),
    bestCombo: num(r.bestCombo),
    totalGames: num(r.totalGames),
    totalIgnited: num(r.totalIgnited),
    totalMatchesEarned: num(r.totalMatchesEarned),
    soundOn: typeof r.soundOn === 'boolean' ? r.soundOn : true,
  };
}

export function loadRecords(): GameRecords {
  if (typeof window === 'undefined') return { ...DEFAULT_RECORDS };
  try {
    const text = window.localStorage.getItem(STORAGE_KEY);
    if (!text) return { ...DEFAULT_RECORDS };
    return sanitizeRecords(JSON.parse(text));
  } catch {
    return { ...DEFAULT_RECORDS };
  }
}

export function saveRecords(records: GameRecords): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    /* storage unavailable (private mode / quota) — records stay in memory */
  }
}

export function clearRecords(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
