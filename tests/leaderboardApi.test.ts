import { describe, expect, it } from 'vitest';
import {
  GET,
  POST,
  buildLeaderboardRedisKey,
  compareLeaderboardEntries,
  computeCompositeScore,
  deduplicateLeaderboardEntries,
  getUpstashConfig,
  normalizeNicknameKey,
  sanitizeNickname,
  validateSubmitPayload,
} from '../api/leaderboard';
import type { LeaderboardEntry } from '../src/types/game';

describe('api/leaderboard helpers & handlers', () => {
  it('sanitizeNickname trims, collapses whitespace, strips control chars, and enforces 1..20 chars', () => {
    expect(sanitizeNickname('  นนท์\n\t\u0000  ')).toBe('นนท์');
    expect(sanitizeNickname('  ต้า  ซ่า ')).toBe('ต้า ซ่า');
    expect(sanitizeNickname('')).toBeNull();
    expect(sanitizeNickname('   \u0007  ')).toBeNull();
    expect(sanitizeNickname('a'.repeat(21))).toBeNull();
    expect(sanitizeNickname('a'.repeat(20))).toBe('a'.repeat(20));
    expect(sanitizeNickname(123)).toBeNull();
  });

  it('buildLeaderboardRedisKey normalizes artistKey, diff, and rounds', () => {
    expect(buildLeaderboardRedisKey('Tattoo Colour + Polycat', 'easy', 5)).toBe(
      'gs05:lb:tattoo-colour-+-polycat:easy:5',
    );
    expect(buildLeaderboardRedisKey('  Three  Man/Down:Live ', 'hard', 'all')).toBe(
      'gs05:lb:three-man-down-live:hard:all',
    );
  });

  it('getUpstashConfig supports both UPSTASH_REDIS_REST_* and KV_REST_API_* aliases', () => {
    expect(getUpstashConfig({})).toBeNull();
    expect(
      getUpstashConfig({
        UPSTASH_REDIS_REST_URL: 'https://upstash.example/',
        UPSTASH_REDIS_REST_TOKEN: 'tok-1',
      }),
    ).toEqual({ url: 'https://upstash.example', token: 'tok-1' });
    expect(
      getUpstashConfig({
        KV_REST_API_URL: 'https://kv.example///',
        KV_REST_API_TOKEN: 'tok-2',
      }),
    ).toEqual({ url: 'https://kv.example', token: 'tok-2' });
  });

  it('validateSubmitPayload accepts valid payload and rounds avgSec', () => {
    const res = validateSubmitPayload({
      nickname: '  ต้า\u0000  ',
      artistKey: 'Tattoo Colour',
      diff: 'medium',
      rounds: '10',
      totalRounds: 10,
      score: 960,
      avgSec: 0.789,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value).toEqual({
        nickname: 'ต้า',
        artistKey: 'Tattoo Colour',
        diff: 'medium',
        rounds: 10,
        totalRounds: 10,
        maxScore: 1000,
        score: 960,
        avgSec: 0.79,
      });
    }
  });

  it('validateSubmitPayload accepts null avgSec when all rounds skipped', () => {
    const res = validateSubmitPayload({
      nickname: 'Guest',
      artistKey: 'Polycat',
      diff: 'hard',
      rounds: 'all',
      totalRounds: 5,
      score: 0,
      avgSec: null,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.avgSec).toBeNull();
      expect(res.value.maxScore).toBe(500);
    }
  });

  it('validateSubmitPayload rejects out-of-range score, invalid diff/rounds/totalRounds/avgSec', () => {
    const base = {
      nickname: 'นนท์',
      artistKey: 'Tattoo Colour',
      diff: 'easy',
      rounds: 5,
      totalRounds: 5,
      score: 400,
      avgSec: 1.0,
    };
    expect(validateSubmitPayload({ ...base, score: 501 }).ok).toBe(false);
    expect(validateSubmitPayload({ ...base, score: -1 }).ok).toBe(false);
    expect(validateSubmitPayload({ ...base, score: 400.5 }).ok).toBe(false);
    expect(validateSubmitPayload({ ...base, diff: 'extreme' }).ok).toBe(false);
    expect(validateSubmitPayload({ ...base, rounds: 7 }).ok).toBe(false);
    expect(validateSubmitPayload({ ...base, totalRounds: 0 }).ok).toBe(false);
    expect(validateSubmitPayload({ ...base, totalRounds: 201 }).ok).toBe(false);
    expect(validateSubmitPayload({ ...base, avgSec: 0.4 }).ok).toBe(false);
    expect(validateSubmitPayload({ ...base, avgSec: 10.1 }).ok).toBe(false);
  });

  it('compareLeaderboardEntries & computeCompositeScore break ties by avgSec asc then createdAt asc', () => {
    const a: LeaderboardEntry = {
      id: 'a',
      nickname: 'A',
      score: 900,
      maxScore: 1000,
      avgSec: 1.2,
      totalRounds: 10,
      createdAt: '2026-12-25T10:00:00.000Z',
    };
    const b: LeaderboardEntry = {
      id: 'b',
      nickname: 'B',
      score: 900,
      maxScore: 1000,
      avgSec: 0.8,
      totalRounds: 10,
      createdAt: '2026-12-25T11:00:00.000Z',
    };
    const c: LeaderboardEntry = {
      id: 'c',
      nickname: 'C',
      score: 900,
      maxScore: 1000,
      avgSec: 0.8,
      totalRounds: 10,
      createdAt: '2026-12-25T09:00:00.000Z',
    };
    const d: LeaderboardEntry = {
      id: 'd',
      nickname: 'D',
      score: 950,
      maxScore: 1000,
      avgSec: 2.0,
      totalRounds: 10,
      createdAt: '2026-12-25T12:00:00.000Z',
    };
    const e: LeaderboardEntry = {
      id: 'e',
      nickname: 'E',
      score: 900,
      maxScore: 1000,
      avgSec: null,
      totalRounds: 10,
      createdAt: '2026-12-25T08:00:00.000Z',
    };
    const sorted = [e, a, b, d, c].sort(compareLeaderboardEntries);
    expect(sorted.map((x) => x.id)).toEqual(['d', 'c', 'b', 'a', 'e']);
    expect(computeCompositeScore(950, 2.0)).toBeGreaterThan(computeCompositeScore(900, 0.5));
    expect(computeCompositeScore(900, 0.8)).toBeGreaterThan(computeCompositeScore(900, 1.2));
    expect(computeCompositeScore(900, 1.2)).toBeGreaterThan(computeCompositeScore(900, null));
  });

  it('GET returns 200 unconfigured when Upstash env vars are missing, and 400 on invalid query', async () => {
    const badReq = new Request('https://example.com/api/leaderboard?artistKey=Tattoo');
    const badRes = await GET(badReq, { env: {} });
    expect(badRes.status).toBe(400);

    const okReq = new Request(
      'https://example.com/api/leaderboard?artistKey=Tattoo%20Colour&diff=easy&rounds=5&limit=10',
    );
    const okRes = await GET(okReq, { env: {} });
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ mode: 'unconfigured', entries: [] });
  });

  it('POST returns 200 unconfigured when Upstash env vars are missing, and 400 on invalid payload', async () => {
    const badReq = new Request('https://example.com/api/leaderboard', {
      method: 'POST',
      body: JSON.stringify({ nickname: '' }),
    });
    const badRes = await POST(badReq, { env: {} });
    expect(badRes.status).toBe(400);

    const okReq = new Request('https://example.com/api/leaderboard', {
      method: 'POST',
      body: JSON.stringify({
        nickname: 'ต้า',
        artistKey: 'Tattoo Colour',
        diff: 'easy',
        rounds: 5,
        totalRounds: 5,
        score: 480,
        avgSec: 0.7,
      }),
    });
    const okRes = await POST(okReq, { env: {} });
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ mode: 'unconfigured', saved: false });
  });

  it('GET and POST interact with Upstash REST pipeline when configured', async () => {
    const existing: LeaderboardEntry = {
      id: 'existing-1',
      nickname: 'นนท์',
      score: 500,
      maxScore: 500,
      avgSec: 0.5,
      totalRounds: 5,
      createdAt: '2026-12-25T08:00:00.000Z',
    };

    let capturedPipelineBody: unknown[] = [];
    let capturedAuthHeader = '';

    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      capturedAuthHeader = new Headers(init?.headers).get('Authorization') ?? '';
      if (url.endsWith('/pipeline')) {
        const body = JSON.parse(String(init?.body)) as unknown[];
        capturedPipelineBody = body;
        const zadd = body[0] as [string, string, number, string];
        const inserted = zadd[3];
        return new Response(
          JSON.stringify([
            { result: 1 },
            { result: 0 },
            { result: [JSON.stringify(existing), inserted] },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({ result: [JSON.stringify(existing)] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const env = {
      KV_REST_API_URL: 'https://redis.upstash.test',
      KV_REST_API_TOKEN: 'secret-token',
    };

    const getRes = await GET(
      new Request('https://example.com/api/leaderboard?artistKey=Tattoo%20Colour&diff=easy&rounds=5&limit=5'),
      { env, fetchFn: mockFetch },
    );
    expect(getRes.status).toBe(200);
    const getJson = (await getRes.json()) as { mode: string; entries: LeaderboardEntry[] };
    expect(getJson.mode).toBe('online');
    expect(getJson.entries).toHaveLength(1);
    expect(capturedAuthHeader).toBe('Bearer secret-token');

    const postRes = await POST(
      new Request('https://example.com/api/leaderboard', {
        method: 'POST',
        body: JSON.stringify({
          nickname: 'ต้า',
          artistKey: 'Tattoo Colour',
          diff: 'easy',
          rounds: 5,
          totalRounds: 5,
          score: 480,
          avgSec: 0.7,
        }),
      }),
      { env, fetchFn: mockFetch },
    );
    expect(postRes.status).toBe(200);
    const postJson = (await postRes.json()) as {
      mode: string;
      saved: boolean;
      rank: number;
      entries: LeaderboardEntry[];
    };
    expect(postJson.mode).toBe('online');
    expect(postJson.saved).toBe(true);
    expect(postJson.rank).toBe(2);
    expect(postJson.entries.map((e) => e.nickname)).toEqual(['นนท์', 'ต้า']);
    expect((capturedPipelineBody[0] as string[])[0]).toBe('ZADD');
    expect((capturedPipelineBody[1] as string[])[0]).toBe('ZREMRANGEBYRANK');
    expect((capturedPipelineBody[1] as (string | number)[])[3]).toBe(-51);
    expect((capturedPipelineBody[2] as string[])[0]).toBe('ZREVRANGE');
  });

  it('normalizeNicknameKey trims, collapses internal whitespace, and lowercases including Thai', () => {
    expect(normalizeNicknameKey('Sun')).toBe('sun');
    expect(normalizeNicknameKey('sun')).toBe('sun');
    expect(normalizeNicknameKey('  Sun  ')).toBe('sun');
    expect(normalizeNicknameKey('  Sun   Boy\t\n')).toBe('sun boy');
    expect(normalizeNicknameKey('  นนท์   ซ่า  ')).toBe('นนท์ ซ่า');
  });

  it('deduplicateLeaderboardEntries retains best entry per normalized nickname and sorts output', () => {
    const entries: LeaderboardEntry[] = [
      {
        id: 'sun-low',
        nickname: 'Sun',
        score: 200,
        maxScore: 500,
        avgSec: 1.5,
        totalRounds: 5,
        createdAt: '2026-12-25T08:00:00.000Z',
      },
      {
        id: 'sun-mid-slow',
        nickname: '  sun  ',
        score: 400,
        maxScore: 500,
        avgSec: 1.2,
        totalRounds: 5,
        createdAt: '2026-12-25T09:00:00.000Z',
      },
      {
        id: 'sun-best-fast-late',
        nickname: 'SUN',
        score: 400,
        maxScore: 500,
        avgSec: 0.7,
        totalRounds: 5,
        createdAt: '2026-12-25T11:00:00.000Z',
      },
      {
        id: 'sun-best-fast-early',
        nickname: 'Sun',
        score: 400,
        maxScore: 500,
        avgSec: 0.7,
        totalRounds: 5,
        createdAt: '2026-12-25T10:00:00.000Z',
      },
      {
        id: 'ta-1',
        nickname: 'ต้า',
        score: 450,
        maxScore: 500,
        avgSec: 0.9,
        totalRounds: 5,
        createdAt: '2026-12-25T10:30:00.000Z',
      },
      {
        id: 'bow-1',
        nickname: 'โบว์',
        score: 300,
        maxScore: 500,
        avgSec: 1.0,
        totalRounds: 5,
        createdAt: '2026-12-25T10:40:00.000Z',
      },
    ];

    const deduped = deduplicateLeaderboardEntries(entries);
    expect(deduped.map((e) => e.id)).toEqual(['ta-1', 'sun-best-fast-early', 'bow-1']);
  });

  it('GET deduplicates legacy duplicate Redis members before slicing limit and returns deduplicated total', async () => {
    const legacyMembers = [
      JSON.stringify({
        id: 's1',
        nickname: 'Sun',
        score: 500,
        maxScore: 500,
        avgSec: 0.6,
        totalRounds: 5,
        createdAt: '2026-12-25T08:00:00.000Z',
      }),
      JSON.stringify({
        id: 's2',
        nickname: '  sun  ',
        score: 490,
        maxScore: 500,
        avgSec: 0.7,
        totalRounds: 5,
        createdAt: '2026-12-25T09:00:00.000Z',
      }),
      JSON.stringify({
        id: 's3',
        nickname: 'SUN',
        score: 400,
        maxScore: 500,
        avgSec: 1.0,
        totalRounds: 5,
        createdAt: '2026-12-25T10:00:00.000Z',
      }),
      JSON.stringify({
        id: 'a1',
        nickname: 'เอ',
        score: 350,
        maxScore: 500,
        avgSec: 1.1,
        totalRounds: 5,
        createdAt: '2026-12-25T10:05:00.000Z',
      }),
      JSON.stringify({
        id: 'b1',
        nickname: 'บี',
        score: 300,
        maxScore: 500,
        avgSec: 1.2,
        totalRounds: 5,
        createdAt: '2026-12-25T10:10:00.000Z',
      }),
    ];

    let capturedCmd: unknown[] = [];
    const mockFetch: typeof fetch = async (_input, init) => {
      capturedCmd = JSON.parse(String(init?.body)) as unknown[];
      return new Response(JSON.stringify({ result: legacyMembers }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const res = await GET(
      new Request(
        'https://example.com/api/leaderboard?artistKey=Tattoo%20Colour&diff=easy&rounds=5&limit=2',
      ),
      {
        env: {
          UPSTASH_REDIS_REST_URL: 'https://redis.upstash.test',
          UPSTASH_REDIS_REST_TOKEN: 'tok',
        },
        fetchFn: mockFetch,
      },
    );
    expect(res.status).toBe(200);
    expect(capturedCmd).toEqual(['ZREVRANGE', 'gs05:lb:tattoo-colour:easy:5', 0, -1]);
    const json = (await res.json()) as {
      mode: string;
      total: number;
      entries: LeaderboardEntry[];
    };
    expect(json.mode).toBe('online');
    expect(json.total).toBe(3);
    expect(json.entries.map((e) => e.id)).toEqual(['s1', 'a1']);
  });

  it('POST Case 1 (created) inserts new nickname with ZADD + ZREMRANGEBYRANK + ZREVRANGE and no ZREM', async () => {
    const otherRaw = JSON.stringify({
      id: 'other-1',
      nickname: 'นนท์',
      score: 400,
      maxScore: 500,
      avgSec: 1.0,
      totalRounds: 5,
      createdAt: '2026-12-25T08:00:00.000Z',
    });

    let pipelineCalls = 0;
    let capturedPipeline: unknown[] = [];

    const mockFetch: typeof fetch = async (input, init) => {
      if (String(input).endsWith('/pipeline')) {
        pipelineCalls += 1;
        capturedPipeline = JSON.parse(String(init?.body)) as unknown[];
        const insertedRaw = (capturedPipeline[0] as [string, string, number, string])[3];
        return new Response(
          JSON.stringify([
            { result: 1 },
            { result: 0 },
            { result: [insertedRaw, otherRaw] },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ result: [otherRaw] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const res = await POST(
      new Request('https://example.com/api/leaderboard', {
        method: 'POST',
        body: JSON.stringify({
          nickname: 'Sun',
          artistKey: 'Tattoo Colour',
          diff: 'easy',
          rounds: 5,
          totalRounds: 5,
          score: 450,
          avgSec: 0.8,
        }),
      }),
      {
        env: {
          UPSTASH_REDIS_REST_URL: 'https://redis.upstash.test',
          UPSTASH_REDIS_REST_TOKEN: 'tok',
        },
        fetchFn: mockFetch,
      },
    );

    const json = (await res.json()) as {
      mode: string;
      saved: boolean;
      status: string;
      rank: number;
      total: number;
      entries: LeaderboardEntry[];
      previousBestScore?: number;
    };
    expect(pipelineCalls).toBe(1);
    expect(capturedPipeline.map((cmd) => (cmd as string[])[0])).toEqual([
      'ZADD',
      'ZREMRANGEBYRANK',
      'ZREVRANGE',
    ]);
    expect(json.status).toBe('created');
    expect(json.previousBestScore).toBeUndefined();
    expect(json.rank).toBe(1);
    expect(json.total).toBe(2);
    expect(json.entries.map((e) => e.nickname)).toEqual(['Sun', 'นนท์']);
  });

  it('POST Case 2 (updated via higher score) removes ALL legacy matched raw members with ZREM and inserts new entry', async () => {
    const oldBestRaw = JSON.stringify({
      id: 'sun-old-best',
      nickname: 'Sun',
      score: 300,
      maxScore: 500,
      avgSec: 1.0,
      totalRounds: 5,
      createdAt: '2026-12-25T08:00:00.000Z',
    });
    const oldDupRaw = JSON.stringify({
      id: 'sun-old-dup',
      nickname: '  SUN  ',
      score: 200,
      maxScore: 500,
      avgSec: 1.5,
      totalRounds: 5,
      createdAt: '2026-12-25T07:00:00.000Z',
    });
    const otherRaw = JSON.stringify({
      id: 'other-1',
      nickname: 'ต้า',
      score: 350,
      maxScore: 500,
      avgSec: 0.9,
      totalRounds: 5,
      createdAt: '2026-12-25T09:00:00.000Z',
    });

    let capturedPipeline: unknown[] = [];

    const mockFetch: typeof fetch = async (input, init) => {
      if (String(input).endsWith('/pipeline')) {
        capturedPipeline = JSON.parse(String(init?.body)) as unknown[];
        const insertedRaw = (capturedPipeline[1] as [string, string, number, string])[3];
        return new Response(
          JSON.stringify([
            { result: 2 },
            { result: 1 },
            { result: 0 },
            { result: [insertedRaw, otherRaw] },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ result: [otherRaw, oldBestRaw, oldDupRaw] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const res = await POST(
      new Request('https://example.com/api/leaderboard', {
        method: 'POST',
        body: JSON.stringify({
          nickname: '  sun  ',
          artistKey: 'Tattoo Colour',
          diff: 'easy',
          rounds: 5,
          totalRounds: 5,
          score: 420,
          avgSec: 0.8,
        }),
      }),
      {
        env: {
          UPSTASH_REDIS_REST_URL: 'https://redis.upstash.test',
          UPSTASH_REDIS_REST_TOKEN: 'tok',
        },
        fetchFn: mockFetch,
      },
    );

    const json = (await res.json()) as {
      status: string;
      previousBestScore: number;
      rank: number;
      total: number;
      entries: LeaderboardEntry[];
      entry: LeaderboardEntry;
    };
    expect(capturedPipeline.map((cmd) => (cmd as string[])[0])).toEqual([
      'ZREM',
      'ZADD',
      'ZREMRANGEBYRANK',
      'ZREVRANGE',
    ]);
    const zremCmd = capturedPipeline[0] as string[];
    expect(zremCmd[1]).toBe('gs05:lb:tattoo-colour:easy:5');
    expect(zremCmd.slice(2).sort()).toEqual([oldBestRaw, oldDupRaw].sort());
    expect(json.status).toBe('updated');
    expect(json.previousBestScore).toBe(300);
    expect(json.rank).toBe(1);
    expect(json.total).toBe(2);
    expect(json.entry.score).toBe(420);
    expect(json.entries.map((e) => e.nickname)).toEqual(['sun', 'ต้า']);
  });

  it('POST Case 2 (updated via equal score with strictly faster avgSec) replaces existing entry', async () => {
    const oldRaw = JSON.stringify({
      id: 'sun-1',
      nickname: 'Sun',
      score: 400,
      maxScore: 500,
      avgSec: 1.5,
      totalRounds: 5,
      createdAt: '2026-12-25T08:00:00.000Z',
    });

    let capturedPipeline: unknown[] = [];

    const mockFetch: typeof fetch = async (input, init) => {
      if (String(input).endsWith('/pipeline')) {
        capturedPipeline = JSON.parse(String(init?.body)) as unknown[];
        const insertedRaw = (capturedPipeline[1] as [string, string, number, string])[3];
        return new Response(
          JSON.stringify([
            { result: 1 },
            { result: 1 },
            { result: 0 },
            { result: [insertedRaw] },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ result: [oldRaw] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const res = await POST(
      new Request('https://example.com/api/leaderboard', {
        method: 'POST',
        body: JSON.stringify({
          nickname: 'SUN',
          artistKey: 'Tattoo Colour',
          diff: 'easy',
          rounds: 5,
          totalRounds: 5,
          score: 400,
          avgSec: 0.9,
        }),
      }),
      {
        env: {
          UPSTASH_REDIS_REST_URL: 'https://redis.upstash.test',
          UPSTASH_REDIS_REST_TOKEN: 'tok',
        },
        fetchFn: mockFetch,
      },
    );

    const json = (await res.json()) as {
      status: string;
      previousBestScore: number;
      rank: number;
      total: number;
      entry: LeaderboardEntry;
    };
    expect(capturedPipeline.map((cmd) => (cmd as string[])[0])).toEqual([
      'ZREM',
      'ZADD',
      'ZREMRANGEBYRANK',
      'ZREVRANGE',
    ]);
    expect(json.status).toBe('updated');
    expect(json.previousBestScore).toBe(400);
    expect(json.rank).toBe(1);
    expect(json.total).toBe(1);
    expect(json.entry.avgSec).toBe(0.9);
  });

  it('POST Case 3 (kept_best) skips ZADD, skips pipeline for single entry, and self-heals legacy duplicates via ZREM-only pipeline', async () => {
    const bestRaw = JSON.stringify({
      id: 'sun-best',
      nickname: 'Sun',
      score: 450,
      maxScore: 500,
      avgSec: 0.8,
      totalRounds: 5,
      createdAt: '2026-12-25T12:00:00.000Z',
    });
    const staleRaw = JSON.stringify({
      id: 'sun-stale',
      nickname: 'sun',
      score: 200,
      maxScore: 500,
      avgSec: 2.0,
      totalRounds: 5,
      createdAt: '2026-12-25T07:00:00.000Z',
    });
    const leaderRaw = JSON.stringify({
      id: 'leader-1',
      nickname: 'นนท์',
      score: 500,
      maxScore: 500,
      avgSec: 0.5,
      totalRounds: 5,
      createdAt: '2026-12-25T06:00:00.000Z',
    });

    const env = {
      UPSTASH_REDIS_REST_URL: 'https://redis.upstash.test',
      UPSTASH_REDIS_REST_TOKEN: 'tok',
    };

    // Subcase A: single existing member with lower score -> no /pipeline call
    let pipelineCountA = 0;
    const mockFetchSingle: typeof fetch = async (input) => {
      if (String(input).endsWith('/pipeline')) {
        pipelineCountA += 1;
      }
      return new Response(JSON.stringify({ result: [leaderRaw, bestRaw] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const resLower = await POST(
      new Request('https://example.com/api/leaderboard', {
        method: 'POST',
        body: JSON.stringify({
          nickname: '  SUN  ',
          artistKey: 'Tattoo Colour',
          diff: 'easy',
          rounds: 5,
          totalRounds: 5,
          score: 300,
          avgSec: 0.6,
        }),
      }),
      { env, fetchFn: mockFetchSingle },
    );
    const jsonLower = (await resLower.json()) as {
      status: string;
      previousBestScore: number;
      rank: number;
      total: number;
      entry: LeaderboardEntry;
    };
    expect(pipelineCountA).toBe(0);
    expect(jsonLower.status).toBe('kept_best');
    expect(jsonLower.previousBestScore).toBe(450);
    expect(jsonLower.rank).toBe(2);
    expect(jsonLower.total).toBe(2);
    expect(jsonLower.entry.id).toBe('sun-best');

    // Subcase B: equal score and equal avgSec (even with future createdAt on existing) -> kept_best, no /pipeline
    const resTie = await POST(
      new Request('https://example.com/api/leaderboard', {
        method: 'POST',
        body: JSON.stringify({
          nickname: 'sun',
          artistKey: 'Tattoo Colour',
          diff: 'easy',
          rounds: 5,
          totalRounds: 5,
          score: 450,
          avgSec: 0.8,
        }),
      }),
      { env, fetchFn: mockFetchSingle },
    );
    const jsonTie = (await resTie.json()) as { status: string; entry: LeaderboardEntry };
    expect(pipelineCountA).toBe(0);
    expect(jsonTie.status).toBe('kept_best');
    expect(jsonTie.entry.id).toBe('sun-best');

    // Subcase C: equal score + slower avgSec with legacy duplicate -> ZREM-only self-heal pipeline (no ZADD)
    let pipelineBodyC: unknown[] = [];
    const mockFetchDup: typeof fetch = async (input, init) => {
      if (String(input).endsWith('/pipeline')) {
        pipelineBodyC = JSON.parse(String(init?.body)) as unknown[];
        return new Response(
          JSON.stringify([
            { result: 1 },
            { result: [leaderRaw, bestRaw] },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ result: [leaderRaw, bestRaw, staleRaw] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const resDup = await POST(
      new Request('https://example.com/api/leaderboard', {
        method: 'POST',
        body: JSON.stringify({
          nickname: 'SUN',
          artistKey: 'Tattoo Colour',
          diff: 'easy',
          rounds: 5,
          totalRounds: 5,
          score: 450,
          avgSec: 1.5,
        }),
      }),
      { env, fetchFn: mockFetchDup },
    );
    const jsonDup = (await resDup.json()) as {
      status: string;
      previousBestScore: number;
      rank: number;
      total: number;
      entry: LeaderboardEntry;
    };
    expect(pipelineBodyC).toEqual([
      ['ZREM', 'gs05:lb:tattoo-colour:easy:5', staleRaw],
      ['ZREVRANGE', 'gs05:lb:tattoo-colour:easy:5', 0, -1],
    ]);
    expect(jsonDup.status).toBe('kept_best');
    expect(jsonDup.previousBestScore).toBe(450);
    expect(jsonDup.rank).toBe(2);
    expect(jsonDup.total).toBe(2);
    expect(jsonDup.entry.id).toBe('sun-best');
  });
});
