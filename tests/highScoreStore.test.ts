import { describe, expect, it } from 'vitest';
import {
  getHighScore,
  loadHighScores,
  makeHighScoreKey,
  saveHighScore,
  type StorageLike,
} from '../src/storage/highScoreStore';

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  public getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  public setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

describe('highScoreStore', () => {
  it('saves a new high score and compares subsequent runs per artist + difficulty', () => {
    const storage = new MemoryStorage();

    const first = saveHighScore(
      {
        artistLabel: 'Tattoo Colour',
        difficulty: 'easy',
        score: 320,
        roundCount: 5,
        nowIso: '2026-12-25T10:00:00.000Z',
      },
      storage,
    );
    expect(first.isNewBest).toBe(true);
    expect(first.previousBest).toBeNull();

    const lower = saveHighScore(
      {
        artistLabel: 'tattoo colour',
        difficulty: 'easy',
        score: 210,
        roundCount: 5,
      },
      storage,
    );
    expect(lower.isNewBest).toBe(false);
    expect(lower.entry.bestScore).toBe(320);

    const higher = saveHighScore(
      {
        artistLabel: 'Tattoo Colour',
        difficulty: 'easy',
        score: 450,
        roundCount: 5,
      },
      storage,
    );
    expect(higher.isNewBest).toBe(true);
    expect(higher.previousBest).toBe(320);

    expect(getHighScore('Tattoo Colour', 'hard', storage)).toBeNull();
    expect(getHighScore('Tattoo Colour', 'easy', storage)?.bestScore).toBe(450);
  });

  it('generates stable normalized keys', () => {
    expect(makeHighScoreKey('Three Man Down', 'medium')).toBe(
      makeHighScoreKey('three man down', 'medium'),
    );
  });

  it('handles corrupted JSON and throwing storage without uncaught exceptions', () => {
    const brokenStorage: StorageLike = {
      getItem: () => '{not-valid-json',
      setItem: () => {
        throw new Error('Quota exceeded');
      },
    };
    expect(loadHighScores(brokenStorage)).toEqual({});
    const saved = saveHighScore(
      {
        artistLabel: 'Polycat',
        difficulty: 'hard',
        score: 200,
        roundCount: 5,
      },
      brokenStorage,
    );
    expect(saved.isNewBest).toBe(true);
    expect(saved.entry.bestScore).toBe(200);
  });
});
