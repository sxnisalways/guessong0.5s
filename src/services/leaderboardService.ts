import {
  LEADERBOARD_API_URL,
  LEADERBOARD_DEFAULT_LIMIT,
  LEADERBOARD_MAX_STORED,
  LEADERBOARD_STORAGE_KEY,
  MAX_POINTS_PER_ROUND,
  NICKNAME_STORAGE_KEY,
} from '../constants/gameConfig';
import type { StorageLike } from '../storage/highScoreStore';
import type {
  Difficulty,
  LeaderboardEntry,
  LeaderboardResponse,
  LeaderboardSubmitPayload,
  LeaderboardSubmitResult,
  LeaderboardSubmitStatus,
  RoundCount,
} from '../types/game';
import { normalizeTitle } from '../utils/trackNormalizer';

interface LocalBucket {
  artistKey: string;
  entries: LeaderboardEntry[];
}

type LocalLeaderboardMap = Record<string, LocalBucket>;

export interface LeaderboardServiceOptions {
  fetchFn?: typeof fetch;
  storage?: StorageLike | null;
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

export function buildArtistKey(artists: readonly string[]): string {
  return artists
    .map((a) => a.trim())
    .filter(Boolean)
    .join(' + ')
    .slice(0, 120);
}

const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;
const VALID_SUBMIT_STATUSES = new Set<LeaderboardSubmitStatus>([
  'created',
  'updated',
  'kept_best',
]);

export function normalizeNicknameKey(nickname: string): string {
  return nickname.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

function cleanDisplayNickname(raw: string): string {
  return raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(CONTROL_CHARS_RE, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20);
}

function normalizeLocalBucketKey(artistKey: string, diff: Difficulty, rounds: RoundCount): string {
  const norm = normalizeTitle(artistKey) || artistKey.trim().toLowerCase() || 'unknown';
  return `${norm}::${diff}::${String(rounds)}`;
}

function compareEntries(a: LeaderboardEntry, b: LeaderboardEntry): number {
  if (b.score !== a.score) return b.score - a.score;
  const aAvg = a.avgSec === null ? Number.POSITIVE_INFINITY : a.avgSec;
  const bAvg = b.avgSec === null ? Number.POSITIVE_INFINITY : b.avgSec;
  if (aAvg !== bAvg) return aAvg - bAvg;
  return a.createdAt.localeCompare(b.createdAt);
}

function isStrictlyBetterEntry(candidate: LeaderboardEntry, existing: LeaderboardEntry): boolean {
  if (candidate.score !== existing.score) return candidate.score > existing.score;
  const candidateAvg = candidate.avgSec === null ? Number.POSITIVE_INFINITY : candidate.avgSec;
  const existingAvg = existing.avgSec === null ? Number.POSITIVE_INFINITY : existing.avgSec;
  return candidateAvg < existingAvg;
}

export function deduplicateLeaderboardEntries(
  entries: readonly LeaderboardEntry[],
): LeaderboardEntry[] {
  const bestByNickname = new Map<string, LeaderboardEntry>();
  for (const entry of entries) {
    const key = normalizeNicknameKey(entry.nickname);
    if (!key) continue;
    const current = bestByNickname.get(key);
    if (!current || compareEntries(entry, current) < 0) {
      bestByNickname.set(key, entry);
    }
  }
  return Array.from(bestByNickname.values()).sort(compareEntries);
}

function createLocalId(): string {
  try {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
      return globalThis.crypto.randomUUID();
    }
  } catch {
    // Fallback below.
  }
  return `local_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function readLocalMap(storage: StorageLike | null): LocalLeaderboardMap {
  if (!storage) return {};
  try {
    const raw = storage.getItem(LEADERBOARD_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

    const clean: LocalLeaderboardMap = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue;
      const bucket = value as Partial<LocalBucket>;
      if (typeof bucket.artistKey !== 'string' || !Array.isArray(bucket.entries)) continue;
      const validEntries: LeaderboardEntry[] = [];
      for (const e of bucket.entries) {
        if (!e || typeof e !== 'object') continue;
        const entry = e as Partial<LeaderboardEntry>;
        if (
          typeof entry.id === 'string' &&
          typeof entry.nickname === 'string' &&
          typeof entry.score === 'number' &&
          Number.isFinite(entry.score) &&
          typeof entry.maxScore === 'number' &&
          Number.isFinite(entry.maxScore) &&
          typeof entry.totalRounds === 'number' &&
          Number.isFinite(entry.totalRounds) &&
          typeof entry.createdAt === 'string'
        ) {
          validEntries.push({
            id: entry.id,
            nickname: entry.nickname,
            score: entry.score,
            maxScore: entry.maxScore,
            avgSec:
              typeof entry.avgSec === 'number' && Number.isFinite(entry.avgSec)
                ? entry.avgSec
                : null,
            totalRounds: entry.totalRounds,
            createdAt: entry.createdAt,
          });
        }
      }
      clean[key] = {
        artistKey: bucket.artistKey,
        entries: validEntries.sort(compareEntries),
      };
    }
    return clean;
  } catch {
    return {};
  }
}

function writeLocalMap(map: LocalLeaderboardMap, storage: StorageLike | null): void {
  if (!storage) return;
  try {
    storage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Storage full or disabled — ignore gracefully.
  }
}

function readLocalEntries(
  artistKey: string,
  diff: Difficulty,
  rounds: RoundCount,
  limit: number,
  storage: StorageLike | null,
): { entries: LeaderboardEntry[]; total: number } {
  const map = readLocalMap(storage);
  const bucketKey = normalizeLocalBucketKey(artistKey, diff, rounds);
  const bucket = map[bucketKey];
  if (!bucket) return { entries: [], total: 0 };

  const deduped = deduplicateLeaderboardEntries(bucket.entries);
  if (deduped.length < bucket.entries.length) {
    map[bucketKey] = {
      artistKey: bucket.artistKey,
      entries: deduped.slice(0, LEADERBOARD_MAX_STORED),
    };
    writeLocalMap(map, storage);
  }
  return { entries: deduped.slice(0, limit), total: deduped.length };
}

function isJsonContentType(response: Response): boolean {
  const ct = response.headers.get('content-type') ?? '';
  return ct.toLowerCase().includes('application/json');
}

export function getSavedNickname(storage: StorageLike | null = getDefaultStorage()): string {
  if (!storage) return '';
  try {
    const val = storage.getItem(NICKNAME_STORAGE_KEY);
    return typeof val === 'string' ? val.trim().slice(0, 20) : '';
  } catch {
    return '';
  }
}

export function saveNickname(
  nickname: string,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    const trimmed = nickname.trim().slice(0, 20);
    if (trimmed) {
      storage.setItem(NICKNAME_STORAGE_KEY, trimmed);
    }
  } catch {
    // Storage unavailable — ignore gracefully.
  }
}

export function listLocalArtistKeys(
  storage: StorageLike | null = getDefaultStorage(),
): string[] {
  const map = readLocalMap(storage);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const bucket of Object.values(map)) {
    if (bucket.entries.length === 0) continue;
    const key = bucket.artistKey.trim();
    if (!key) continue;
    const norm = key.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    result.push(key);
  }
  return result;
}

export async function fetchLeaderboard(
  params: {
    artistKey: string;
    diff: Difficulty;
    rounds: RoundCount;
    limit?: number;
  },
  options: LeaderboardServiceOptions = {},
): Promise<LeaderboardResponse> {
  const limit = params.limit ?? LEADERBOARD_DEFAULT_LIMIT;
  const storage = options.storage !== undefined ? options.storage : getDefaultStorage();
  const fetchImpl = options.fetchFn ?? (typeof fetch !== 'undefined' ? fetch : undefined);

  if (fetchImpl) {
    try {
      const qs = new URLSearchParams({
        artistKey: params.artistKey,
        diff: params.diff,
        rounds: String(params.rounds),
        limit: String(limit),
      });
      const res = await fetchImpl(`${LEADERBOARD_API_URL}?${qs.toString()}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (res.ok && isJsonContentType(res)) {
        const data = (await res.json()) as {
          mode?: unknown;
          entries?: unknown;
          total?: unknown;
        };
        if (data.mode === 'online' && Array.isArray(data.entries)) {
          const entries = data.entries as LeaderboardEntry[];
          return {
            mode: 'online',
            entries,
            total:
              typeof data.total === 'number' && Number.isFinite(data.total)
                ? data.total
                : entries.length,
          };
        }
      }
    } catch {
      // Network or dev-server error — transparently fall back to localStorage.
    }
  }

  const local = readLocalEntries(params.artistKey, params.diff, params.rounds, limit, storage);
  return {
    mode: 'local',
    entries: local.entries,
    total: local.total,
  };
}

export async function submitLeaderboardScore(
  payload: LeaderboardSubmitPayload,
  options: LeaderboardServiceOptions = {},
): Promise<LeaderboardSubmitResult> {
  const storage = options.storage !== undefined ? options.storage : getDefaultStorage();
  const fetchImpl = options.fetchFn ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  const cleanedNickname = cleanDisplayNickname(payload.nickname);
  saveNickname(cleanedNickname, storage);

  const normalizedPayload: LeaderboardSubmitPayload = {
    ...payload,
    nickname: cleanedNickname,
  };

  if (fetchImpl) {
    try {
      const res = await fetchImpl(LEADERBOARD_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(normalizedPayload),
      });

      if (res.ok && isJsonContentType(res)) {
        const data = (await res.json()) as {
          mode?: unknown;
          saved?: unknown;
          status?: unknown;
          previousBestScore?: unknown;
          rank?: unknown;
          total?: unknown;
          entries?: unknown;
          entry?: unknown;
        };
        if (data.mode === 'online' && data.saved === true && Array.isArray(data.entries)) {
          const status: LeaderboardSubmitStatus =
            typeof data.status === 'string' &&
            VALID_SUBMIT_STATUSES.has(data.status as LeaderboardSubmitStatus)
              ? (data.status as LeaderboardSubmitStatus)
              : 'created';
          const entries = data.entries as LeaderboardEntry[];
          const result: LeaderboardSubmitResult = {
            mode: 'online',
            status,
            rank: typeof data.rank === 'number' ? data.rank : null,
            entries,
            entry: data.entry as LeaderboardEntry | undefined,
          };
          if (
            typeof data.previousBestScore === 'number' &&
            Number.isFinite(data.previousBestScore)
          ) {
            result.previousBestScore = data.previousBestScore;
          }
          if (typeof data.total === 'number' && Number.isFinite(data.total)) {
            result.total = data.total;
          }
          return result;
        }
      }
    } catch {
      // Network or dev-server error — transparently save to localStorage.
    }
  }

  const newEntry: LeaderboardEntry = {
    id: createLocalId(),
    nickname: cleanedNickname,
    score: normalizedPayload.score,
    maxScore: normalizedPayload.totalRounds * MAX_POINTS_PER_ROUND,
    avgSec: normalizedPayload.avgSec,
    totalRounds: normalizedPayload.totalRounds,
    createdAt: new Date().toISOString(),
  };

  const map = readLocalMap(storage);
  const bucketKey = normalizeLocalBucketKey(
    normalizedPayload.artistKey,
    normalizedPayload.diff,
    normalizedPayload.rounds,
  );
  const existingRaw = map[bucketKey]?.entries ?? [];
  const existingDeduped = deduplicateLeaderboardEntries(existingRaw);
  const hadLegacyDuplicates = existingDeduped.length < existingRaw.length;
  const playerKey = normalizeNicknameKey(cleanedNickname);
  const existingBest = existingDeduped.find(
    (item) => normalizeNicknameKey(item.nickname) === playerKey,
  );

  if (!existingBest) {
    const merged = deduplicateLeaderboardEntries([...existingDeduped, newEntry]).slice(
      0,
      LEADERBOARD_MAX_STORED,
    );
    map[bucketKey] = {
      artistKey: map[bucketKey]?.artistKey ?? normalizedPayload.artistKey,
      entries: merged,
    };
    writeLocalMap(map, storage);

    const idx = merged.findIndex((item) => item.id === newEntry.id);
    const rank = idx >= 0 ? idx + 1 : null;

    return {
      mode: 'local',
      status: 'created',
      rank,
      total: merged.length,
      entries: merged.slice(0, LEADERBOARD_DEFAULT_LIMIT),
      entry: newEntry,
    };
  }

  if (isStrictlyBetterEntry(newEntry, existingBest)) {
    const withoutPlayer = existingDeduped.filter(
      (item) => normalizeNicknameKey(item.nickname) !== playerKey,
    );
    const merged = deduplicateLeaderboardEntries([...withoutPlayer, newEntry]).slice(
      0,
      LEADERBOARD_MAX_STORED,
    );
    map[bucketKey] = {
      artistKey: map[bucketKey]?.artistKey ?? normalizedPayload.artistKey,
      entries: merged,
    };
    writeLocalMap(map, storage);

    const idx = merged.findIndex((item) => item.id === newEntry.id);
    const rank = idx >= 0 ? idx + 1 : null;

    return {
      mode: 'local',
      status: 'updated',
      previousBestScore: existingBest.score,
      rank,
      total: merged.length,
      entries: merged.slice(0, LEADERBOARD_DEFAULT_LIMIT),
      entry: newEntry,
    };
  }

  const cleaned = existingDeduped.slice(0, LEADERBOARD_MAX_STORED);
  if (hadLegacyDuplicates || cleaned.length !== existingRaw.length) {
    map[bucketKey] = {
      artistKey: map[bucketKey]?.artistKey ?? normalizedPayload.artistKey,
      entries: cleaned,
    };
    writeLocalMap(map, storage);
  }

  const idx = cleaned.findIndex((item) => item.id === existingBest.id);
  const rank = idx >= 0 ? idx + 1 : null;

  return {
    mode: 'local',
    status: 'kept_best',
    previousBestScore: existingBest.score,
    rank,
    total: cleaned.length,
    entries: cleaned.slice(0, LEADERBOARD_DEFAULT_LIMIT),
    entry: existingBest,
  };
}
