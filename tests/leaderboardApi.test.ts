import { describe, expect, it } from 'vitest';
import {
  GET,
  POST,
  buildLeaderboardRedisKey,
  compareLeaderboardEntries,
  computeCompositeScore,
  getUpstashConfig,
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
});
