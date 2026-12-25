import { DEFAULT_PREVIEW_DURATION_SEC } from '../constants/gameConfig';
import type { RawItunesTrack, Track } from '../types/game';

const ARTIST_MATCH_PRIORITY_THRESHOLD = 5;
const AUDIO_EXT_REGEX = /\.(mp3|m4a|wav|ogg|opus|flac|aac|webm)$/i;

/**
 * Normalizes a track or artist name for deduplication and forgiving matching.
 * Preserves Thai combining marks, letters, and digits while stripping spaces and punctuation.
 */
export function normalizeTitle(input: string): string {
  return input
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '');
}

/**
 * Upgrades iTunes artwork URLs (e.g. 100x100bb, 60x60bb, 30x30bb) to 300x300bb.
 */
export function upgradeArtworkUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('data:image/')) {
    return null;
  }
  return trimmed.replace(/\/(30|60|100)x\1bb/gi, '/300x300bb');
}

export function extractReleaseYear(releaseDate?: string | null): string | null {
  if (!releaseDate) return null;
  const match = releaseDate.trim().match(/^(\d{4})/);
  return match ? match[1] : null;
}

function isValidPreviewUrl(url?: string | null): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) || /^data:audio\//i.test(trimmed);
}

function isArtistMatch(candidateArtist: string, queryArtistNormalized: string): boolean {
  if (!queryArtistNormalized) return false;
  const candidateNormalized = normalizeTitle(candidateArtist);
  if (!candidateNormalized) return false;
  return (
    candidateNormalized === queryArtistNormalized ||
    candidateNormalized.includes(queryArtistNormalized) ||
    queryArtistNormalized.includes(candidateNormalized)
  );
}

export function normalizeItunesTracks(
  rawResults: readonly RawItunesTrack[],
  queryArtist?: string,
): Track[] {
  const validItems: RawItunesTrack[] = [];
  for (const item of rawResults) {
    if (!item || typeof item !== 'object') continue;
    const title = typeof item.trackName === 'string' ? item.trackName.trim() : '';
    if (!title || !isValidPreviewUrl(item.previewUrl)) continue;
    validItems.push({
      ...item,
      trackName: title,
      previewUrl: item.previewUrl.trim(),
    });
  }

  const queryNormalized = queryArtist ? normalizeTitle(queryArtist) : '';
  let orderedItems: RawItunesTrack[] = validItems;

  if (queryNormalized) {
    const matched: RawItunesTrack[] = [];
    const others: RawItunesTrack[] = [];
    for (const item of validItems) {
      const artistName = typeof item.artistName === 'string' ? item.artistName : '';
      if (isArtistMatch(artistName, queryNormalized)) {
        matched.push(item);
      } else {
        others.push(item);
      }
    }
    orderedItems =
      matched.length >= ARTIST_MATCH_PRIORITY_THRESHOLD ? matched : [...matched, ...others];
  }

  const seenTitles = new Set<string>();
  const normalizedTracks: Track[] = [];

  for (let i = 0; i < orderedItems.length; i += 1) {
    const item = orderedItems[i];
    const title = item.trackName!.trim();
    const normalizedTitle = normalizeTitle(title);
    if (!normalizedTitle || seenTitles.has(normalizedTitle)) {
      continue;
    }
    seenTitles.add(normalizedTitle);

    const artist =
      typeof item.artistName === 'string' && item.artistName.trim()
        ? item.artistName.trim()
        : queryArtist?.trim() || 'Unknown Artist';
    const album =
      typeof item.collectionName === 'string' && item.collectionName.trim()
        ? item.collectionName.trim()
        : 'Single';

    const rawArtwork = item.artworkUrl100 || item.artworkUrl60 || item.artworkUrl30 || null;
    const trackViewUrl =
      typeof item.trackViewUrl === 'string' && /^https?:\/\//i.test(item.trackViewUrl.trim())
        ? item.trackViewUrl.trim()
        : null;

    const idBase =
      typeof item.trackId === 'number' && Number.isFinite(item.trackId)
        ? String(item.trackId)
        : `itunes-${i}-${normalizedTitle}`;

    normalizedTracks.push({
      id: idBase,
      title,
      normalizedTitle,
      artist,
      album,
      artworkUrl: upgradeArtworkUrl(rawArtwork),
      previewUrl: item.previewUrl!.trim(),
      trackViewUrl,
      releaseYear: extractReleaseYear(item.releaseDate),
      previewDurationSec: DEFAULT_PREVIEW_DURATION_SEC,
      source: 'online',
    });
  }

  return normalizedTracks;
}

export interface LocalAudioFileInput {
  name: string;
  url: string;
  durationSec?: number;
}

export function cleanLocalTrackTitle(filename: string): string {
  return filename
    .replace(AUDIO_EXT_REGEX, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function normalizeLocalFiles(items: readonly LocalAudioFileInput[]): Track[] {
  const seenTitles = new Set<string>();
  const tracks: Track[] = [];

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (!item || !item.url || !item.name) continue;
    const cleaned = cleanLocalTrackTitle(item.name);
    if (!cleaned) continue;
    const normalizedTitle = normalizeTitle(cleaned);
    if (!normalizedTitle || seenTitles.has(normalizedTitle)) continue;
    seenTitles.add(normalizedTitle);

    const safeDuration =
      typeof item.durationSec === 'number' &&
      Number.isFinite(item.durationSec) &&
      item.durationSec > 0
        ? item.durationSec
        : DEFAULT_PREVIEW_DURATION_SEC;

    tracks.push({
      id: `local-${i}-${normalizedTitle}`,
      title: cleaned,
      normalizedTitle,
      artist: 'ไฟล์เพลงในเครื่อง',
      album: 'Local Audio',
      artworkUrl: null,
      previewUrl: item.url,
      trackViewUrl: null,
      releaseYear: null,
      previewDurationSec: safeDuration,
      source: 'local',
    });
  }

  return tracks;
}
