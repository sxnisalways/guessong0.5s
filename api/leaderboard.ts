import type {
  Difficulty,
  LeaderboardEntry,
  LeaderboardSubmitStatus,
  RoundCount,
} from '../src/types/game';

const VALID_DIFFS = new Set<Difficulty>(['easy', 'medium', 'hard']);
const VALID_ROUNDS = new Set<string>(['5', '10', '15', '20', 'all']);
const MAX_STORED = 50;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 20;
const MAX_NICKNAME_LEN = 20;
const MAX_ARTIST_KEY_LEN = 120;
const MAX_TOTAL_ROUNDS = 200;
const POINTS_PER_ROUND = 100;
const MIN_AVG_SEC = 0.5;
const MAX_AVG_SEC = 10.0;
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;

export interface UpstashConfig {
  url: string;
  token: string;
}

export interface ApiOptions {
  env?: Record<string, string | undefined>;
  fetchFn?: typeof fetch;
}

export interface ValidatedSubmitPayload {
  nickname: string;
  artistKey: string;
  diff: Difficulty;
  rounds: RoundCount;
  totalRounds: number;
  maxScore: number;
  score: number;
  avgSec: number | null;
}

export interface ValidatedQueryParams {
  artistKey: string;
  diff: Difficulty;
  rounds: RoundCount;
  limit: number;
}

function getRuntimeEnv(explicit?: Record<string, string | undefined>): Record<string, string | undefined> {
  if (explicit) return explicit;
  const g = globalThis as { process?: { env?: Record<string, string | undefined> } };
  return g.process?.env ?? {};
}

export function getUpstashConfig(explicitEnv?: Record<string, string | undefined>): UpstashConfig | null {
  const env = getRuntimeEnv(explicitEnv);
  const rawUrl = (env.UPSTASH_REDIS_REST_URL ?? env.KV_REST_API_URL ?? '').trim();
  const rawToken = (env.UPSTASH_REDIS_REST_TOKEN ?? env.KV_REST_API_TOKEN ?? '').trim();
  if (!rawUrl || !rawToken) return null;
  return {
    url: rawUrl.replace(/\/+$/, ''),
    token: rawToken,
  };
}

export function normalizeArtistKey(raw: string): string {
  const cleaned = raw
    .replace(CONTROL_CHARS_RE, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/[:\s/\\]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_ARTIST_KEY_LEN);
  return cleaned || 'unknown';
}

export function buildLeaderboardRedisKey(
  artistKey: string,
  diff: Difficulty,
  rounds: RoundCount,
): string {
  return `gs05:lb:${normalizeArtistKey(artistKey)}:${diff}:${String(rounds)}`;
}

export function sanitizeNickname(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const stripped = raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(CONTROL_CHARS_RE, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!stripped || stripped.length > MAX_NICKNAME_LEN) return null;
  return stripped;
}

function parseRounds(raw: unknown): RoundCount | null {
  const s = typeof raw === 'number' && Number.isFinite(raw) ? String(raw) : typeof raw === 'string' ? raw.trim() : '';
  if (!VALID_ROUNDS.has(s)) return null;
  return s === 'all' ? 'all' : (Number(s) as RoundCount);
}

function sanitizeArtistKeyInput(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(CONTROL_CHARS_RE, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned.length > MAX_ARTIST_KEY_LEN) return null;
  return cleaned;
}

export function validateQueryParams(
  searchParams: URLSearchParams,
): { ok: true; value: ValidatedQueryParams } | { ok: false; error: string } {
  const artistKey = sanitizeArtistKeyInput(searchParams.get('artistKey'));
  if (!artistKey) {
    return { ok: false, error: 'Missing or invalid artistKey' };
  }

  const rawDiff = (searchParams.get('diff') ?? '').trim() as Difficulty;
  if (!VALID_DIFFS.has(rawDiff)) {
    return { ok: false, error: 'Invalid diff (expected easy | medium | hard)' };
  }

  const rounds = parseRounds(searchParams.get('rounds'));
  if (rounds === null) {
    return { ok: false, error: 'Invalid rounds (expected 5 | 10 | 15 | 20 | all)' };
  }

  const rawLimitParam = searchParams.get('limit');
  let limit = DEFAULT_LIMIT;
  if (rawLimitParam !== null && rawLimitParam.trim() !== '') {
    const parsedLimit = Number(rawLimitParam);
    if (!Number.isFinite(parsedLimit)) {
      return { ok: false, error: 'Invalid limit' };
    }
    limit = Math.max(1, Math.min(MAX_LIMIT, Math.round(parsedLimit)));
  }

  return {
    ok: true,
    value: { artistKey, diff: rawDiff, rounds, limit },
  };
}

export function validateSubmitPayload(
  body: unknown,
): { ok: true; value: ValidatedSubmitPayload } | { ok: false; error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Request body must be a JSON object' };
  }

  const record = body as Record<string, unknown>;
  const nickname = sanitizeNickname(record.nickname);
  if (!nickname) {
    return { ok: false, error: 'Nickname must be 1-20 valid characters' };
  }

  const artistKey = sanitizeArtistKeyInput(record.artistKey);
  if (!artistKey) {
    return { ok: false, error: 'artistKey must be 1-120 characters' };
  }

  const rawDiff = typeof record.diff === 'string' ? (record.diff.trim() as Difficulty) : ('' as Difficulty);
  if (!VALID_DIFFS.has(rawDiff)) {
    return { ok: false, error: 'Invalid diff (expected easy | medium | hard)' };
  }

  const rounds = parseRounds(record.rounds);
  if (rounds === null) {
    return { ok: false, error: 'Invalid rounds (expected 5 | 10 | 15 | 20 | all)' };
  }

  const totalRounds = record.totalRounds;
  if (
    typeof totalRounds !== 'number' ||
    !Number.isInteger(totalRounds) ||
    totalRounds < 1 ||
    totalRounds > MAX_TOTAL_ROUNDS
  ) {
    return { ok: false, error: `totalRounds must be an integer between 1 and ${MAX_TOTAL_ROUNDS}` };
  }

  const maxScore = totalRounds * POINTS_PER_ROUND;
  const score = record.score;
  if (
    typeof score !== 'number' ||
    !Number.isInteger(score) ||
    score < 0 ||
    score > maxScore
  ) {
    return { ok: false, error: `score must be an integer between 0 and ${maxScore}` };
  }

  let avgSec: number | null = null;
  if (record.avgSec !== null && record.avgSec !== undefined) {
    if (
      typeof record.avgSec !== 'number' ||
      !Number.isFinite(record.avgSec) ||
      record.avgSec < MIN_AVG_SEC ||
      record.avgSec > MAX_AVG_SEC
    ) {
      return {
        ok: false,
        error: `avgSec must be null or a finite number between ${MIN_AVG_SEC} and ${MAX_AVG_SEC}`,
      };
    }
    avgSec = Math.round(record.avgSec * 100) / 100;
  }

  return {
    ok: true,
    value: {
      nickname,
      artistKey,
      diff: rawDiff,
      rounds,
      totalRounds,
      maxScore,
      score,
      avgSec,
    },
  };
}

export function computeCompositeScore(score: number, avgSec: number | null): number {
  const avgMs =
    avgSec === null
      ? 99999
      : Math.min(99999, Math.max(0, Math.round(avgSec * 1000)));
  return score * 100_000 + (99999 - avgMs);
}

export function normalizeNicknameKey(nickname: string): string {
  return nickname.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

export function compareLeaderboardEntries(a: LeaderboardEntry, b: LeaderboardEntry): number {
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

export function sortLeaderboardEntries(entries: readonly LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort(compareLeaderboardEntries);
}

export function deduplicateLeaderboardEntries(
  entries: readonly LeaderboardEntry[],
): LeaderboardEntry[] {
  const bestByNickname = new Map<string, LeaderboardEntry>();
  for (const entry of entries) {
    const key = normalizeNicknameKey(entry.nickname);
    if (!key) continue;
    const current = bestByNickname.get(key);
    if (!current || compareLeaderboardEntries(entry, current) < 0) {
      bestByNickname.set(key, entry);
    }
  }
  return sortLeaderboardEntries(Array.from(bestByNickname.values()));
}

interface RawRedisMember {
  raw: string;
  entry: LeaderboardEntry;
}

function parseRawMembers(rawResult: unknown): RawRedisMember[] {
  if (!Array.isArray(rawResult)) return [];
  const members: RawRedisMember[] = [];
  for (const item of rawResult) {
    if (typeof item !== 'string') continue;
    try {
      const parsed = JSON.parse(item) as Partial<LeaderboardEntry>;
      if (
        typeof parsed.id === 'string' &&
        typeof parsed.nickname === 'string' &&
        typeof parsed.score === 'number' &&
        Number.isFinite(parsed.score) &&
        typeof parsed.maxScore === 'number' &&
        Number.isFinite(parsed.maxScore) &&
        typeof parsed.totalRounds === 'number' &&
        Number.isFinite(parsed.totalRounds) &&
        typeof parsed.createdAt === 'string'
      ) {
        members.push({
          raw: item,
          entry: {
            id: parsed.id,
            nickname: parsed.nickname,
            score: parsed.score,
            maxScore: parsed.maxScore,
            avgSec:
              typeof parsed.avgSec === 'number' && Number.isFinite(parsed.avgSec)
                ? parsed.avgSec
                : null,
            totalRounds: parsed.totalRounds,
            createdAt: parsed.createdAt,
          },
        });
      }
    } catch {
      // Skip malformed entry.
    }
  }
  return members;
}

function parseEntryList(rawResult: unknown): LeaderboardEntry[] {
  return parseRawMembers(rawResult).map((member) => member.entry);
}

function createEntryId(): string {
  try {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
      return globalThis.crypto.randomUUID();
    }
  } catch {
    // Fallback below.
  }
  return `lb_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export async function GET(request: Request, options: ApiOptions = {}): Promise<Response> {
  const url = new URL(request.url);
  const validation = validateQueryParams(url.searchParams);
  if (!validation.ok) {
    return jsonResponse({ error: validation.error, entries: [] }, 400);
  }

  const config = getUpstashConfig(options.env);
  if (!config) {
    return jsonResponse({ mode: 'unconfigured', entries: [] }, 200);
  }

  const { artistKey, diff, rounds, limit } = validation.value;
  const redisKey = buildLeaderboardRedisKey(artistKey, diff, rounds);
  const fetchImpl = options.fetchFn ?? fetch;

  try {
    const res = await fetchImpl(config.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(['ZREVRANGE', redisKey, 0, -1]),
    });

    if (!res.ok) {
      return jsonResponse({ mode: 'unconfigured', entries: [] }, 200);
    }

    const data = (await res.json()) as { result?: unknown };
    const deduplicated = deduplicateLeaderboardEntries(parseEntryList(data.result));
    return jsonResponse(
      {
        mode: 'online',
        entries: deduplicated.slice(0, limit),
        total: deduplicated.length,
      },
      200,
    );
  } catch {
    return jsonResponse({ mode: 'unconfigured', entries: [] }, 200);
  }
}

export async function POST(request: Request, options: ApiOptions = {}): Promise<Response> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body', saved: false }, 400);
  }

  const validation = validateSubmitPayload(rawBody);
  if (!validation.ok) {
    return jsonResponse({ error: validation.error, saved: false }, 400);
  }

  const config = getUpstashConfig(options.env);
  if (!config) {
    return jsonResponse({ mode: 'unconfigured', saved: false }, 200);
  }

  const { nickname, artistKey, diff, rounds, totalRounds, maxScore, score, avgSec } =
    validation.value;
  const redisKey = buildLeaderboardRedisKey(artistKey, diff, rounds);
  const newEntry: LeaderboardEntry = {
    id: createEntryId(),
    nickname,
    score,
    maxScore,
    avgSec,
    totalRounds,
    createdAt: new Date().toISOString(),
  };

  const compositeScore = computeCompositeScore(score, avgSec);
  const fetchImpl = options.fetchFn ?? fetch;
  const playerKey = normalizeNicknameKey(nickname);

  try {
    const readRes = await fetchImpl(config.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(['ZREVRANGE', redisKey, 0, -1]),
    });

    if (!readRes.ok) {
      return jsonResponse({ mode: 'unconfigured', saved: false }, 200);
    }

    const readData = (await readRes.json()) as { result?: unknown };
    const existingMembers = parseRawMembers(readData.result);
    const matchedMembers = existingMembers
      .filter((member) => normalizeNicknameKey(member.entry.nickname) === playerKey)
      .sort((a, b) => compareLeaderboardEntries(a.entry, b.entry));

    if (matchedMembers.length === 0) {
      const pipeRes = await fetchImpl(`${config.url}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['ZADD', redisKey, compositeScore, JSON.stringify(newEntry)],
          ['ZREMRANGEBYRANK', redisKey, 0, -(MAX_STORED + 1)],
          ['ZREVRANGE', redisKey, 0, -1],
        ]),
      });

      if (!pipeRes.ok) {
        return jsonResponse({ mode: 'unconfigured', saved: false }, 200);
      }

      const pipelineData = (await pipeRes.json()) as Array<{ result?: unknown }>;
      const listResult = Array.isArray(pipelineData) ? pipelineData[2]?.result : undefined;
      const deduplicated = Array.isArray(listResult)
        ? deduplicateLeaderboardEntries(parseEntryList(listResult))
        : deduplicateLeaderboardEntries([
            ...existingMembers.map((member) => member.entry),
            newEntry,
          ]);
      const idx = deduplicated.findIndex((item) => item.id === newEntry.id);
      const rank = idx >= 0 ? idx + 1 : null;
      const status: LeaderboardSubmitStatus = 'created';

      return jsonResponse(
        {
          mode: 'online',
          saved: true,
          status,
          rank,
          total: deduplicated.length,
          entries: deduplicated.slice(0, DEFAULT_LIMIT),
          entry: newEntry,
        },
        200,
      );
    }

    const bestExisting = matchedMembers[0].entry;

    if (isStrictlyBetterEntry(newEntry, bestExisting)) {
      const pipeRes = await fetchImpl(`${config.url}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['ZREM', redisKey, ...matchedMembers.map((member) => member.raw)],
          ['ZADD', redisKey, compositeScore, JSON.stringify(newEntry)],
          ['ZREMRANGEBYRANK', redisKey, 0, -(MAX_STORED + 1)],
          ['ZREVRANGE', redisKey, 0, -1],
        ]),
      });

      if (!pipeRes.ok) {
        return jsonResponse({ mode: 'unconfigured', saved: false }, 200);
      }

      const pipelineData = (await pipeRes.json()) as Array<{ result?: unknown }>;
      const listResult = Array.isArray(pipelineData) ? pipelineData[3]?.result : undefined;
      const deduplicated = Array.isArray(listResult)
        ? deduplicateLeaderboardEntries(parseEntryList(listResult))
        : deduplicateLeaderboardEntries([
            ...existingMembers
              .filter((member) => normalizeNicknameKey(member.entry.nickname) !== playerKey)
              .map((member) => member.entry),
            newEntry,
          ]);
      const idx = deduplicated.findIndex((item) => item.id === newEntry.id);
      const rank = idx >= 0 ? idx + 1 : null;
      const status: LeaderboardSubmitStatus = 'updated';

      return jsonResponse(
        {
          mode: 'online',
          saved: true,
          status,
          previousBestScore: bestExisting.score,
          rank,
          total: deduplicated.length,
          entries: deduplicated.slice(0, DEFAULT_LIMIT),
          entry: newEntry,
        },
        200,
      );
    }

    const staleDuplicates = matchedMembers.slice(1).map((member) => member.raw);
    let deduplicated: LeaderboardEntry[];

    if (staleDuplicates.length > 0) {
      const pipeRes = await fetchImpl(`${config.url}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['ZREM', redisKey, ...staleDuplicates],
          ['ZREVRANGE', redisKey, 0, -1],
        ]),
      });

      if (!pipeRes.ok) {
        return jsonResponse({ mode: 'unconfigured', saved: false }, 200);
      }

      const pipelineData = (await pipeRes.json()) as Array<{ result?: unknown }>;
      const listResult = Array.isArray(pipelineData) ? pipelineData[1]?.result : undefined;
      deduplicated = Array.isArray(listResult)
        ? deduplicateLeaderboardEntries(parseEntryList(listResult))
        : deduplicateLeaderboardEntries(existingMembers.map((member) => member.entry));
    } else {
      deduplicated = deduplicateLeaderboardEntries(existingMembers.map((member) => member.entry));
    }

    const idx = deduplicated.findIndex((item) => item.id === bestExisting.id);
    const rank = idx >= 0 ? idx + 1 : null;
    const status: LeaderboardSubmitStatus = 'kept_best';

    return jsonResponse(
      {
        mode: 'online',
        saved: true,
        status,
        previousBestScore: bestExisting.score,
        rank,
        total: deduplicated.length,
        entries: deduplicated.slice(0, DEFAULT_LIMIT),
        entry: bestExisting,
      },
      200,
    );
  } catch {
    return jsonResponse({ mode: 'unconfigured', saved: false }, 200);
  }
}
