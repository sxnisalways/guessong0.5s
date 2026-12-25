import {
  EASY_TOP_TRACKS_LIMIT,
  HARD_OFFSET_MAX_SEC,
  HARD_OFFSET_MIN_SEC,
  INITIAL_SLICE_SEC,
  LOCAL_FULL_TRACK_THRESHOLD_SEC,
  MAX_SLICE_SEC,
  SLICE_STEP_SEC,
} from '../constants/gameConfig';
import type { AlbumCoverItem, Difficulty, GameRound, RoundCount, Track } from '../types/game';
import { mulberry32 } from './prng';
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
 * Merges multiple artist track lists into one deduplicated, deterministically sorted catalog
 * so seeded challenge URLs produce identical pools across devices.
 */
export function mergeArtistTracks(trackLists: readonly (readonly Track[])[]): Track[] {
  const flat: Track[] = [];
  for (const list of trackLists) {
    for (const track of list) {
      flat.push(track);
    }
  }

  // Only re-sort when merging multiple lists so single-artist "top tracks" order for Easy mode stays intact.
  if (trackLists.length > 1) {
    flat.sort((a, b) => {
      const titleCmp = a.normalizedTitle.localeCompare(b.normalizedTitle);
      if (titleCmp !== 0) return titleCmp;
      const artistCmp = normalizeTitle(a.artist).localeCompare(normalizeTitle(b.artist));
      if (artistCmp !== 0) return artistCmp;
      const rawTitleCmp = a.title.localeCompare(b.title);
      if (rawTitleCmp !== 0) return rawTitleCmp;
      return a.id.localeCompare(b.id);
    });
  }

  const seen = new Set<string>();
  const merged: Track[] = [];
  for (const track of flat) {
    const normArtist = normalizeTitle(track.artist);
    const dedupeKey = `${track.normalizedTitle}::${normArtist}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    merged.push(track);
  }

  return merged;
}

/**
 * Computes the playback start offset in seconds.
 * - easy / medium: always 0
 * - hard:
 *   - online/short tracks (<= 25s): random offset in [4, 18], clamped safely to duration - maxSliceSec
 *   - local full tracks (> 25s): random offset in [5%, 80%] of track duration, clamped safely to duration - maxSliceSec
 */
export function computeStartOffset(
  difficulty: Difficulty,
  trackDurationSec: number,
  maxSliceSec: number = MAX_SLICE_SEC,
  rng: () => number = Math.random,
  isLocalFullTrack: boolean = false,
): number {
  if (difficulty !== 'hard') return 0;

  const safeDuration =
    Number.isFinite(trackDurationSec) && trackDurationSec > 0 ? trackDurationSec : 30;
  const maxSafeOffset = Math.max(0, safeDuration - Math.max(0, maxSliceSec));

  if (maxSafeOffset <= 0) return 0;

  let minOffset: number;
  let maxOffset: number;

  if (isLocalFullTrack && safeDuration > LOCAL_FULL_TRACK_THRESHOLD_SEC) {
    minOffset = Math.min(safeDuration * 0.05, maxSafeOffset);
    maxOffset = Math.min(safeDuration * 0.8, maxSafeOffset);
  } else {
    minOffset = Math.min(HARD_OFFSET_MIN_SEC, maxSafeOffset);
    maxOffset = Math.min(HARD_OFFSET_MAX_SEC, maxSafeOffset);
  }

  if (maxOffset <= minOffset) {
    return Math.round(minOffset * 10) / 10;
  }

  const roll = Math.min(0.999999, Math.max(0, rng()));
  const rawOffset = minOffset + roll * (maxOffset - minOffset);
  return Math.round(rawOffset * 10) / 10;
}

export function shuffleArray<T>(
  items: readonly T[],
  rngOrSeed: (() => number) | number = Math.random,
): T[] {
  const rng = typeof rngOrSeed === 'number' ? mulberry32(rngOrSeed) : rngOrSeed;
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
  requestedRounds: RoundCount | number,
  rngOrSeed: (() => number) | number = Math.random,
): GameRound[] {
  const pool = getPoolForDifficulty(tracks, difficulty);
  if (pool.length === 0) return [];
  if (typeof requestedRounds === 'number' && requestedRounds <= 0) return [];

  const rng = typeof rngOrSeed === 'number' ? mulberry32(rngOrSeed) : rngOrSeed;
  const shuffled = shuffleArray(pool, rng);
  const count =
    requestedRounds === 'all'
      ? shuffled.length
      : Math.min(requestedRounds, shuffled.length);

  return shuffled.slice(0, count).map((track, index) => ({
    roundNumber: index + 1,
    track,
    startOffsetSec: computeStartOffset(
      difficulty,
      track.previewDurationSec,
      MAX_SLICE_SEC,
      rng,
      track.source === 'local',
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
