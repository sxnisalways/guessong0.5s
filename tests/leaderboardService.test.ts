import { describe, expect, it } from 'vitest';
import {
  buildArtistKey,
  fetchLeaderboard,
  getSavedNickname,
  listLocalArtistKeys,
  saveNickname,
  submitLeaderboardScore,
} from '../src/services/leaderboardService';
import type { StorageLike } from '../src/storage/highScoreStore';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem(key) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key, value) {
      store.set(key, value);
    },
  };
}

function createThrowingStorage(): StorageLike {
  return {
    getItem() {
      throw new Error('storage blocked');
    },
    setItem() {
      throw new Error('storage quota exceeded');
    },
  };
}

describe('leaderboardService hybrid client', () => {
  it('buildArtistKey trims and joins artist names', () => {
    expect(buildArtistKey(['Tattoo Colour', '  Polycat ', ''])).toBe('Tattoo Colour + Polycat');
  });

  it('fetchLeaderboard returns online entries when API reports mode: online', async () => {
    const storage = createMemoryStorage();
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          mode: 'online',
          entries: [
            {
              id: 'srv-1',
              nickname: 'นนท์',
              score: 980,
              maxScore: 1000,
              avgSec: 0.6,
              totalRounds: 10,
              createdAt: '2026-12-25T10:00:00.000Z',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );

    const res = await fetchLeaderboard(
      { artistKey: 'Tattoo Colour', diff: 'easy', rounds: 10 },
      { fetchFn: mockFetch, storage },
    );
    expect(res.mode).toBe('online');
    expect(res.entries[0]?.nickname).toBe('นนท์');
  });

  it('fetchLeaderboard transparently falls back to localStorage on unconfigured, HTML response, or network error', async () => {
    const storage = createMemoryStorage();
    await submitLeaderboardScore(
      {
        nickname: 'บิว',
        artistKey: 'Tattoo Colour',
        diff: 'easy',
        rounds: 5,
        score: 450,
        totalRounds: 5,
        avgSec: 1.0,
      },
      {
        storage,
        fetchFn: async () =>
          new Response(JSON.stringify({ mode: 'unconfigured', saved: false }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
      },
    );

    const uncfg = await fetchLeaderboard(
      { artistKey: 'Tattoo Colour', diff: 'easy', rounds: 5 },
      {
        storage,
        fetchFn: async () =>
          new Response(JSON.stringify({ mode: 'unconfigured', entries: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
      },
    );
    expect(uncfg.mode).toBe('local');
    expect(uncfg.entries[0]?.nickname).toBe('บิว');

    const htmlFallback = await fetchLeaderboard(
      { artistKey: 'Tattoo Colour', diff: 'easy', rounds: 5 },
      {
        storage,
        fetchFn: async () =>
          new Response('<!doctype html><html></html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html' },
          }),
      },
    );
    expect(htmlFallback.mode).toBe('local');
    expect(htmlFallback.entries).toHaveLength(1);

    const netErr = await fetchLeaderboard(
      { artistKey: 'Tattoo Colour', diff: 'easy', rounds: 5 },
      {
        storage,
        fetchFn: async () => {
          throw new Error('offline');
        },
      },
    );
    expect(netErr.mode).toBe('local');
    expect(netErr.entries).toHaveLength(1);
  });

  it('submitLeaderboardScore sorts ties by avgSec, caps at Top 50, and computes accurate rank', async () => {
    const storage = createMemoryStorage();
    const offlineFetch: typeof fetch = async () => {
      throw new Error('offline');
    };

    for (let i = 1; i <= 52; i++) {
      await submitLeaderboardScore(
        {
          nickname: `P${i}`,
          artistKey: 'Polycat',
          diff: 'medium',
          rounds: 5,
          score: i,
          totalRounds: 5,
          avgSec: 1.5,
        },
        { storage, fetchFn: offlineFetch },
      );
    }

    const tie = await submitLeaderboardScore(
      {
        nickname: 'FastTie',
        artistKey: 'Polycat',
        diff: 'medium',
        rounds: 5,
        score: 52,
        totalRounds: 5,
        avgSec: 0.6,
      },
      { storage, fetchFn: offlineFetch },
    );

    expect(tie.mode).toBe('local');
    expect(tie.rank).toBe(1);
    expect(tie.entries[0]?.nickname).toBe('FastTie');
    expect(tie.entries[1]?.nickname).toBe('P52');

    const full = await fetchLeaderboard(
      { artistKey: 'Polycat', diff: 'medium', rounds: 5, limit: 100 },
      { storage, fetchFn: offlineFetch },
    );
    expect(full.entries).toHaveLength(50);
  });

  it('persists nickname and handles throwing storage safely', () => {
    const storage = createMemoryStorage();
    saveNickname('  ต้า  ', storage);
    expect(getSavedNickname(storage)).toBe('ต้า');

    const throwing = createThrowingStorage();
    expect(() => saveNickname('นนท์', throwing)).not.toThrow();
    expect(getSavedNickname(throwing)).toBe('');
  });

  it('listLocalArtistKeys returns unique custom artist keys with recorded scores', async () => {
    const storage = createMemoryStorage();
    const offlineFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ mode: 'unconfigured', saved: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });

    await submitLeaderboardScore(
      {
        nickname: 'A',
        artistKey: 'My Custom Band',
        diff: 'easy',
        rounds: 5,
        score: 400,
        totalRounds: 5,
        avgSec: 1.0,
      },
      { storage, fetchFn: offlineFetch },
    );
    await submitLeaderboardScore(
      {
        nickname: 'B',
        artistKey: 'my custom band',
        diff: 'hard',
        rounds: 10,
        score: 800,
        totalRounds: 10,
        avgSec: 1.1,
      },
      { storage, fetchFn: offlineFetch },
    );

    expect(listLocalArtistKeys(storage)).toEqual(['My Custom Band']);
  });
});
