import { describe, expect, it } from 'vitest';
import { LEADERBOARD_STORAGE_KEY } from '../src/constants/gameConfig';
import {
  buildArtistKey,
  deduplicateLeaderboardEntries,
  fetchLeaderboard,
  getSavedNickname,
  listLocalArtistKeys,
  normalizeNicknameKey,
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

  it('normalizeNicknameKey and deduplicateLeaderboardEntries match server rules', () => {
    expect(normalizeNicknameKey('  Sun   Boy\t')).toBe('sun boy');
    const deduped = deduplicateLeaderboardEntries([
      {
        id: '1',
        nickname: 'Sun',
        score: 200,
        maxScore: 500,
        avgSec: 1.5,
        totalRounds: 5,
        createdAt: '2026-12-25T08:00:00.000Z',
      },
      {
        id: '2',
        nickname: '  sun ',
        score: 300,
        maxScore: 500,
        avgSec: 1.2,
        totalRounds: 5,
        createdAt: '2026-12-25T09:00:00.000Z',
      },
      {
        id: '3',
        nickname: 'SUN',
        score: 300,
        maxScore: 500,
        avgSec: 0.7,
        totalRounds: 5,
        createdAt: '2026-12-25T10:00:00.000Z',
      },
    ]);
    expect(deduped.map((e) => e.id)).toEqual(['3']);
  });

  it('local submitLeaderboardScore creates then updates on higher score across case/whitespace variants', async () => {
    const storage = createMemoryStorage();
    const offlineFetch: typeof fetch = async () => {
      throw new Error('offline');
    };

    const r1 = await submitLeaderboardScore(
      {
        nickname: 'Sun',
        artistKey: 'Tattoo Colour',
        diff: 'easy',
        rounds: 5,
        score: 100,
        totalRounds: 5,
        avgSec: 0.5,
      },
      { storage, fetchFn: offlineFetch },
    );
    expect(r1.mode).toBe('local');
    expect(r1.status).toBe('created');
    expect(r1.previousBestScore).toBeUndefined();
    expect(r1.rank).toBe(1);
    expect(r1.total).toBe(1);

    const r2 = await submitLeaderboardScore(
      {
        nickname: '  sun  ',
        artistKey: 'Tattoo Colour',
        diff: 'easy',
        rounds: 5,
        score: 300,
        totalRounds: 5,
        avgSec: 0.7,
      },
      { storage, fetchFn: offlineFetch },
    );
    expect(r2.status).toBe('updated');
    expect(r2.previousBestScore).toBe(100);
    expect(r2.rank).toBe(1);
    expect(r2.total).toBe(1);
    expect(r2.entries).toHaveLength(1);
    expect(r2.entries[0]?.score).toBe(300);
    expect(r2.entries[0]?.nickname).toBe('sun');
  });

  it('local submitLeaderboardScore updates on equal score with strictly faster avgSec', async () => {
    const storage = createMemoryStorage();
    const offlineFetch: typeof fetch = async () => {
      throw new Error('offline');
    };

    await submitLeaderboardScore(
      {
        nickname: 'Sun',
        artistKey: 'Polycat',
        diff: 'easy',
        rounds: 5,
        score: 300,
        totalRounds: 5,
        avgSec: 1.5,
      },
      { storage, fetchFn: offlineFetch },
    );

    const r2 = await submitLeaderboardScore(
      {
        nickname: 'SUN',
        artistKey: 'Polycat',
        diff: 'easy',
        rounds: 5,
        score: 300,
        totalRounds: 5,
        avgSec: 0.8,
      },
      { storage, fetchFn: offlineFetch },
    );
    expect(r2.status).toBe('updated');
    expect(r2.previousBestScore).toBe(300);
    expect(r2.entries).toHaveLength(1);
    expect(r2.entries[0]?.avgSec).toBe(0.8);
  });

  it('local submitLeaderboardScore returns kept_best on lower score or tie with slower/equal avgSec', async () => {
    const storage = createMemoryStorage();
    const offlineFetch: typeof fetch = async () => {
      throw new Error('offline');
    };

    const created = await submitLeaderboardScore(
      {
        nickname: 'Sun',
        artistKey: 'Tilly Birds',
        diff: 'easy',
        rounds: 5,
        score: 400,
        totalRounds: 5,
        avgSec: 0.8,
      },
      { storage, fetchFn: offlineFetch },
    );

    const lower = await submitLeaderboardScore(
      {
        nickname: 'SUN',
        artistKey: 'Tilly Birds',
        diff: 'easy',
        rounds: 5,
        score: 200,
        totalRounds: 5,
        avgSec: 0.5,
      },
      { storage, fetchFn: offlineFetch },
    );
    expect(lower.status).toBe('kept_best');
    expect(lower.previousBestScore).toBe(400);
    expect(lower.rank).toBe(1);
    expect(lower.entry?.id).toBe(created.entry?.id);
    expect(lower.entries).toHaveLength(1);

    const slowerTie = await submitLeaderboardScore(
      {
        nickname: ' sun ',
        artistKey: 'Tilly Birds',
        diff: 'easy',
        rounds: 5,
        score: 400,
        totalRounds: 5,
        avgSec: 1.5,
      },
      { storage, fetchFn: offlineFetch },
    );
    expect(slowerTie.status).toBe('kept_best');
    expect(slowerTie.previousBestScore).toBe(400);
    expect(slowerTie.entry?.avgSec).toBe(0.8);

    const equalTie = await submitLeaderboardScore(
      {
        nickname: 'sun',
        artistKey: 'Tilly Birds',
        diff: 'easy',
        rounds: 5,
        score: 400,
        totalRounds: 5,
        avgSec: 0.8,
      },
      { storage, fetchFn: offlineFetch },
    );
    expect(equalTie.status).toBe('kept_best');
    expect(equalTie.previousBestScore).toBe(400);
    expect(equalTie.entry?.id).toBe(created.entry?.id);
  });

  it('local fetchLeaderboard deduplicates legacy duplicates on read and persists cleaned data safely', async () => {
    const legacy = {
      'tattoocolour::easy::5': {
        artistKey: 'Tattoo Colour',
        entries: [
          {
            id: 'dup-1',
            nickname: 'Sun',
            score: 100,
            maxScore: 500,
            avgSec: 1.0,
            totalRounds: 5,
            createdAt: '2026-12-25T08:00:00.000Z',
          },
          {
            id: 'dup-2',
            nickname: '  SUN  ',
            score: 400,
            maxScore: 500,
            avgSec: 0.7,
            totalRounds: 5,
            createdAt: '2026-12-25T09:00:00.000Z',
          },
          {
            id: 'other-1',
            nickname: 'ต้า',
            score: 300,
            maxScore: 500,
            avgSec: 1.0,
            totalRounds: 5,
            createdAt: '2026-12-25T09:30:00.000Z',
          },
        ],
      },
    };
    const storage = createMemoryStorage();
    storage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(legacy));

    const offlineFetch: typeof fetch = async () => {
      throw new Error('offline');
    };
    const res = await fetchLeaderboard(
      { artistKey: 'Tattoo Colour', diff: 'easy', rounds: 5 },
      { storage, fetchFn: offlineFetch },
    );
    expect(res.mode).toBe('local');
    expect(res.total).toBe(2);
    expect(res.entries.map((e) => e.id)).toEqual(['dup-2', 'other-1']);

    const persisted = JSON.parse(storage.getItem(LEADERBOARD_STORAGE_KEY) ?? '{}') as Record<
      string,
      { entries: Array<{ id: string }> }
    >;
    expect(persisted['tattoocolour::easy::5']?.entries.map((e) => e.id)).toEqual([
      'dup-2',
      'other-1',
    ]);

    // Also safe when setItem throws during cleanup
    const readonlyStorage: StorageLike = {
      getItem(key) {
        return key === LEADERBOARD_STORAGE_KEY ? JSON.stringify(legacy) : null;
      },
      setItem() {
        throw new Error('quota exceeded');
      },
    };
    const safeRes = await fetchLeaderboard(
      { artistKey: 'Tattoo Colour', diff: 'easy', rounds: 5 },
      { storage: readonlyStorage, fetchFn: offlineFetch },
    );
    expect(safeRes.entries.map((e) => e.id)).toEqual(['dup-2', 'other-1']);
  });

  it('local submitLeaderboardScore self-heals legacy duplicates on both kept_best and updated writes', async () => {
    const legacy = {
      'polycat::easy::5': {
        artistKey: 'Polycat',
        entries: [
          {
            id: 's-low',
            nickname: 'sun',
            score: 150,
            maxScore: 500,
            avgSec: 1.5,
            totalRounds: 5,
            createdAt: '2026-12-25T08:00:00.000Z',
          },
          {
            id: 's-high',
            nickname: 'Sun',
            score: 350,
            maxScore: 500,
            avgSec: 0.9,
            totalRounds: 5,
            createdAt: '2026-12-25T09:00:00.000Z',
          },
        ],
      },
    };
    const storage = createMemoryStorage();
    storage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(legacy));
    const offlineFetch: typeof fetch = async () => {
      throw new Error('offline');
    };

    const kept = await submitLeaderboardScore(
      {
        nickname: '  SUN  ',
        artistKey: 'Polycat',
        diff: 'easy',
        rounds: 5,
        score: 200,
        totalRounds: 5,
        avgSec: 0.5,
      },
      { storage, fetchFn: offlineFetch },
    );
    expect(kept.status).toBe('kept_best');
    expect(kept.total).toBe(1);
    const afterKept = JSON.parse(storage.getItem(LEADERBOARD_STORAGE_KEY) ?? '{}') as Record<
      string,
      { entries: Array<{ id: string }> }
    >;
    expect(afterKept['polycat::easy::5']?.entries.map((e) => e.id)).toEqual(['s-high']);

    // Re-seed duplicates and test updated self-heal
    storage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(legacy));
    const updated = await submitLeaderboardScore(
      {
        nickname: '  SUN  ',
        artistKey: 'Polycat',
        diff: 'easy',
        rounds: 5,
        score: 480,
        totalRounds: 5,
        avgSec: 0.6,
      },
      { storage, fetchFn: offlineFetch },
    );
    expect(updated.status).toBe('updated');
    expect(updated.previousBestScore).toBe(350);
    expect(updated.total).toBe(1);
    const afterUpdated = JSON.parse(storage.getItem(LEADERBOARD_STORAGE_KEY) ?? '{}') as Record<
      string,
      { entries: Array<{ score: number }> }
    >;
    expect(afterUpdated['polycat::easy::5']?.entries.map((e) => e.score)).toEqual([480]);
  });

  it('online submitLeaderboardScore forwards status, previousBestScore, and total cleanly', async () => {
    const storage = createMemoryStorage();
    for (const scenario of [
      { status: 'created' as const, previousBestScore: undefined, total: 1 },
      { status: 'updated' as const, previousBestScore: 200, total: 2 },
      { status: 'kept_best' as const, previousBestScore: 450, total: 2 },
    ]) {
      const mockFetch: typeof fetch = async () =>
        new Response(
          JSON.stringify({
            mode: 'online',
            saved: true,
            status: scenario.status,
            previousBestScore: scenario.previousBestScore,
            rank: 1,
            total: scenario.total,
            entries: [
              {
                id: 'srv-1',
                nickname: 'Sun',
                score: 450,
                maxScore: 500,
                avgSec: 0.7,
                totalRounds: 5,
                createdAt: '2026-12-25T10:00:00.000Z',
              },
            ],
            entry: {
              id: 'srv-1',
              nickname: 'Sun',
              score: 450,
              maxScore: 500,
              avgSec: 0.7,
              totalRounds: 5,
              createdAt: '2026-12-25T10:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );

      const res = await submitLeaderboardScore(
        {
          nickname: 'Sun',
          artistKey: 'Tattoo Colour',
          diff: 'easy',
          rounds: 5,
          score: 300,
          totalRounds: 5,
          avgSec: 0.8,
        },
        { storage, fetchFn: mockFetch },
      );
      expect(res.mode).toBe('online');
      expect(res.status).toBe(scenario.status);
      expect(res.previousBestScore).toBe(scenario.previousBestScore);
      expect(res.total).toBe(scenario.total);
    }
  });
});
