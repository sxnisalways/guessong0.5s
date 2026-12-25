import {
  EASY_TOP_TRACKS_LIMIT,
  HARD_OFFSET_MAX_SEC,
  HARD_OFFSET_MIN_SEC,
  INITIAL_SLICE_SEC,
  MAX_SLICE_SEC,
  SLICE_STEP_SEC,
} from '../constants/gameConfig';
import type { AlbumCoverItem, Difficulty, GameRound, Track } from '../types/game';
import { normalizeTitle } from './trackNormalizer';

export function getPoolForDifficulty(
  tracks: readonly Track[],
  difficulty: Difficulty,
): Track[] {
  if (difficulty === 'easy') {
    return tracks.slice(0, EASY_TOP_TRACKS_LIMIT);
  }
  return [...tracks];
}

/**
 * Computes the playback start offset in seconds.
 * - easy / medium: always 0
 * - hard: random offset within [4, 18], clamped safely if track duration is shorter.
 */
export function computeStartOffset(
  difficulty: Difficulty,
  trackDurationSec: number,
  maxSliceSec: number = MAX_SLICE_SEC,
  rng: () => number = Math.random,
): number {
  if (difficulty !== 'hard') return 0;

  const safeDuration =
    Number.isFinite(trackDurationSec) && trackDurationSec > 0 ? trackDurationSec : 30;
  const maxSafeOffset = Math.max(0, safeDuration - Math.max(0, maxSliceSec));

  if (maxSafeOffset <= 0) return 0;

  const minOffset = Math.min(HARD_OFFSET_MIN_SEC, maxSafeOffset);
  const maxOffset = Math.min(HARD_OFFSET_MAX_SEC, maxSafeOffset);
  const roll = Math.min(0.999999, Math.max(0, rng()));
  const rawOffset = minOffset + roll * (maxOffset - minOffset);

  return Math.round(rawOffset * 10) / 10;
}

export function shuffleArray<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.min(0.999999, Math.max(0, rng())) * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function buildGameRounds(
  tracks: readonly Track[],
  difficulty: Difficulty,
  requestedRounds: number,
  rng: () => number = Math.random,
): GameRound[] {
  const pool = getPoolForDifficulty(tracks, difficulty);
  if (pool.length === 0 || requestedRounds <= 0) return [];

  const shuffled = shuffleArray(pool, rng);
  const count = Math.min(requestedRounds, shuffled.length);

  return shuffled.slice(0, count).map((track, index) => ({
    roundNumber: index + 1,
    track,
    startOffsetSec: computeStartOffset(
      difficulty,
      track.previewDurationSec,
      MAX_SLICE_SEC,
      rng,
    ),
  }));
}

export function getNextAllowedSlice(currentAllowedSec: number): number {
  const next = Math.round((currentAllowedSec + SLICE_STEP_SEC) * 10) / 10;
  return Math.min(MAX_SLICE_SEC, Math.max(INITIAL_SLICE_SEC, next));
}

export function isGuessCorrect(guess: string, targetTrack: Track): boolean {
  const normalizedGuess = normalizeTitle(guess);
  if (!normalizedGuess) return false;
  return normalizedGuess === targetTrack.normalizedTitle;
}

export function filterAutocompleteTracks(
  tracks: readonly Track[],
  query: string,
  excludedNormalizedTitles: ReadonlySet<string> = new Set(),
  limit: number = 8,
): Track[] {
  const trimmed = query.trim();
  const normalizedQuery = normalizeTitle(trimmed);
  const lowerQuery = trimmed.toLowerCase();

  const candidates = tracks.filter((t) => !excludedNormalizedTitles.has(t.normalizedTitle));
  if (!normalizedQuery && !lowerQuery) {
    return candidates.slice(0, limit);
  }

  const prefixMatches: Track[] = [];
  const containsMatches: Track[] = [];

  for (const track of candidates) {
    const titleLower = track.title.toLowerCase();
    const isNormPrefix =
      normalizedQuery.length > 0 && track.normalizedTitle.startsWith(normalizedQuery);
    const isRawPrefix = lowerQuery.length > 0 && titleLower.startsWith(lowerQuery);
    if (isNormPrefix || isRawPrefix) {
      prefixMatches.push(track);
      continue;
    }

    const isNormContains =
      normalizedQuery.length > 0 && track.normalizedTitle.includes(normalizedQuery);
    const isRawContains = lowerQuery.length > 0 && titleLower.includes(lowerQuery);
    if (isNormContains || isRawContains) {
      containsMatches.push(track);
    }
  }

  return [...prefixMatches, ...containsMatches].slice(0, limit);
}

export function getUniqueAlbumArtworks(
  tracks: readonly Track[],
  maxCount: number = 5,
): AlbumCoverItem[] {
  const seen = new Set<string>();
  const covers: AlbumCoverItem[] = [];

  for (const track of tracks) {
    if (!track.artworkUrl) continue;
    const key = track.artworkUrl.trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    covers.push({
      key,
      title: track.title,
      album: track.album,
      artworkUrl: key,
    });
    if (covers.length >= maxCount) break;
  }

  return covers;
}
