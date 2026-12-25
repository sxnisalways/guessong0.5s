import { HIGH_SCORE_STORAGE_KEY, MAX_POINTS_PER_ROUND } from '../constants/gameConfig';
import type { Difficulty, HighScoreEntry, HighScoreSaveResult } from '../types/game';
import { normalizeTitle } from '../utils/trackNormalizer';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return globalThis.localStorage ?? null;
    }
  } catch {
    return null;
  }
  return null;
}

export function makeHighScoreKey(artistLabel: string, difficulty: Difficulty): string {
  const normArtist = normalizeTitle(artistLabel) || artistLabel.trim().toLowerCase() || 'unknown';
  return `${normArtist}::${difficulty}`;
}

export function loadHighScores(
  storage: StorageLike | null = getDefaultStorage(),
): Record<string, HighScoreEntry> {
  if (!storage) return {};
  try {
    const raw = storage.getItem(HIGH_SCORE_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const clean: Record<string, HighScoreEntry> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue;
      const entry = value as Partial<HighScoreEntry>;
      if (
        typeof entry.bestScore === 'number' &&
        Number.isFinite(entry.bestScore) &&
        typeof entry.artistLabel === 'string' &&
        (entry.difficulty === 'easy' ||
          entry.difficulty === 'medium' ||
          entry.difficulty === 'hard')
      ) {
        const roundCount =
          typeof entry.roundCount === 'number' && entry.roundCount > 0 ? entry.roundCount : 5;
        clean[key] = {
          artistLabel: entry.artistLabel,
          difficulty: entry.difficulty,
          bestScore: entry.bestScore,
          roundCount,
          maxPossibleScore:
            typeof entry.maxPossibleScore === 'number' && entry.maxPossibleScore > 0
              ? entry.maxPossibleScore
              : roundCount * MAX_POINTS_PER_ROUND,
          updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : '',
        };
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function getHighScore(
  artistLabel: string,
  difficulty: Difficulty,
  storage: StorageLike | null = getDefaultStorage(),
): HighScoreEntry | null {
  const map = loadHighScores(storage);
  const key = makeHighScoreKey(artistLabel, difficulty);
  return map[key] ?? null;
}

export function saveHighScore(
  params: {
    artistLabel: string;
    difficulty: Difficulty;
    score: number;
    roundCount: number;
    nowIso?: string;
  },
  storage: StorageLike | null = getDefaultStorage(),
): HighScoreSaveResult {
  const { artistLabel, difficulty, score, roundCount } = params;
  const maxPossibleScore = Math.max(1, roundCount) * MAX_POINTS_PER_ROUND;
  const key = makeHighScoreKey(artistLabel, difficulty);
  const existingMap = loadHighScores(storage);
  const previous = existingMap[key] ?? null;
  const previousBest = previous ? previous.bestScore : null;

  const isNewBest = previous === null || score > previous.bestScore;
  const nextEntry: HighScoreEntry = isNewBest
    ? {
        artistLabel,
        difficulty,
        bestScore: score,
        roundCount,
        maxPossibleScore,
        updatedAt: params.nowIso ?? new Date().toISOString(),
      }
    : previous;

  if (isNewBest && storage) {
    try {
      existingMap[key] = nextEntry;
      storage.setItem(HIGH_SCORE_STORAGE_KEY, JSON.stringify(existingMap));
    } catch {
      // Storage full or disabled — fail silently without crashing gameplay.
    }
  }

  return {
    entry: nextEntry,
    isNewBest,
    previousBest,
  };
}
