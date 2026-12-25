import { MAX_MIX_ARTISTS, ROUND_COUNT_OPTIONS } from '../constants/gameConfig';
import type { ChallengeParams, Difficulty, RoundCount } from '../types/game';

const VALID_DIFFICULTIES: ReadonlySet<string> = new Set(['easy', 'medium', 'hard']);
const NUMERIC_ROUNDS: ReadonlySet<number> = new Set(
  ROUND_COUNT_OPTIONS.filter((r): r is Exclude<RoundCount, 'all'> => r !== 'all'),
);

export function formatArtistsLabel(artists: readonly string[]): string {
  const cleaned = artists.map((a) => a.trim()).filter(Boolean);
  if (cleaned.length === 0) return 'Unknown Artist';
  if (cleaned.length === 1) return cleaned[0];
  if (cleaned.length === 2) return `${cleaned[0]} & ${cleaned[1]}`;
  return `${cleaned[0]} + ${cleaned.length - 1} ศิลปิน`;
}

/**
 * Encodes challenge parameters into a clean query-string URL.
 */
export function encodeChallengeUrl(baseUrl: string, params: ChallengeParams): string {
  const cleanBase = baseUrl.split('?')[0].split('#')[0];
  const artists = params.artists
    .map((a) => a.trim())
    .filter(Boolean)
    .slice(0, MAX_MIX_ARTISTS);

  const search = new URLSearchParams();
  if (artists.length > 0) {
    search.set('artists', artists.join(','));
  }
  search.set('diff', params.difficulty);
  search.set('rounds', String(params.roundCount));
  search.set('seed', String(Math.abs(Math.floor(params.seed))));
  if (
    params.targetScore !== null &&
    Number.isFinite(params.targetScore) &&
    params.targetScore >= 0
  ) {
    search.set('target', String(Math.round(params.targetScore)));
  }

  return `${cleanBase}?${search.toString()}`;
}

/**
 * Safely parses challenge parameters from a URL query string.
 * Returns null if required fields (artists + valid seed) are missing or malformed.
 */
export function parseChallengeParams(queryString: string): ChallengeParams | null {
  try {
    const raw = queryString.startsWith('?') ? queryString.slice(1) : queryString;
    if (!raw.trim()) return null;
    const search = new URLSearchParams(raw);

    const rawArtists = search.get('artists') ?? search.get('artist') ?? '';
    const seen = new Set<string>();
    const artists: string[] = [];
    for (const part of rawArtists.split(',')) {
      const cleaned = part.trim().slice(0, 80);
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      artists.push(cleaned);
      if (artists.length >= MAX_MIX_ARTISTS) break;
    }

    if (artists.length === 0) return null;

    const rawSeed = search.get('seed');
    if (rawSeed === null || !/^\d+$/.test(rawSeed.trim())) {
      return null;
    }
    const seed = Number.parseInt(rawSeed.trim(), 10);
    if (!Number.isSafeInteger(seed) || seed < 0) {
      return null;
    }

    const rawDiff = (search.get('diff') ?? 'easy').trim().toLowerCase();
    const difficulty: Difficulty = VALID_DIFFICULTIES.has(rawDiff)
      ? (rawDiff as Difficulty)
      : 'easy';

    const rawRounds = (search.get('rounds') ?? '5').trim().toLowerCase();
    let roundCount: RoundCount = 5;
    if (rawRounds === 'all') {
      roundCount = 'all';
    } else if (/^\d+$/.test(rawRounds)) {
      const parsed = Number.parseInt(rawRounds, 10);
      if (NUMERIC_ROUNDS.has(parsed)) {
        roundCount = parsed as RoundCount;
      }
    }

    const rawTarget = search.get('target');
    let targetScore: number | null = null;
    if (rawTarget !== null && /^\d+$/.test(rawTarget.trim())) {
      const parsedTarget = Number.parseInt(rawTarget.trim(), 10);
      if (Number.isSafeInteger(parsedTarget) && parsedTarget >= 0) {
        targetScore = parsedTarget;
      }
    }

    return {
      artists,
      difficulty,
      roundCount,
      seed,
      targetScore,
    };
  } catch {
    return null;
  }
}
