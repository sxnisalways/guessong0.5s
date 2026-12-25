import { describe, expect, it } from 'vitest';
import type { Track } from '../src/types/game';
import {
  buildGameRounds,
  computeStartOffset,
  filterAutocompleteTracks,
  getNextAllowedSlice,
  getPoolForDifficulty,
  getUniqueAlbumArtworks,
  isGuessCorrect,
} from '../src/utils/gameEngine';
import { normalizeTitle } from '../src/utils/trackNormalizer';

function makeTrack(index: number, overrides: Partial<Track> = {}): Track {
  const title = overrides.title ?? `Track ${index}`;
  return {
    id: String(index),
    title,
    normalizedTitle: normalizeTitle(title),
    artist: 'Tattoo Colour',
    album: `Album ${(index % 7) + 1}`,
    artworkUrl: `https://example.com/art-${(index % 7) + 1}.jpg`,
    previewUrl: `https://example.com/preview-${index}.m4a`,
    trackViewUrl: null,
    releaseYear: '2020',
    previewDurationSec: 30,
    source: 'online',
    ...overrides,
  };
}

describe('gameEngine', () => {
  const sampleTracks = Array.from({ length: 20 }, (_, i) => makeTrack(i + 1));

  it('uses top 15 tracks for easy and all tracks for medium/hard', () => {
    expect(getPoolForDifficulty(sampleTracks, 'easy')).toHaveLength(15);
    expect(getPoolForDifficulty(sampleTracks, 'medium')).toHaveLength(20);
    expect(getPoolForDifficulty(sampleTracks, 'hard')).toHaveLength(20);
  });

  it('computes start offsets safely across difficulties and short tracks', () => {
    expect(computeStartOffset('easy', 30, 10, () => 0.9)).toBe(0);
    expect(computeStartOffset('medium', 30, 10, () => 0.9)).toBe(0);

    expect(computeStartOffset('hard', 30, 10, () => 0)).toBe(4);
    expect(computeStartOffset('hard', 30, 10, () => 0.999999)).toBe(18);
    expect(computeStartOffset('hard', 12, 10, () => 0.999999)).toBe(2);
    expect(computeStartOffset('hard', 8, 10, () => 0.5)).toBe(0);
  });

  it('builds shuffled unique game rounds capped to pool size', () => {
    const rounds = buildGameRounds(sampleTracks.slice(0, 4), 'hard', 10, () => 0.25);
    expect(rounds).toHaveLength(4);
    expect(new Set(rounds.map((r) => r.track.id)).size).toBe(4);
    expect(rounds.every((r) => r.startOffsetSec >= 4 && r.startOffsetSec <= 18)).toBe(true);
    expect(rounds.map((r) => r.roundNumber)).toEqual([1, 2, 3, 4]);
  });

  it('advances slice length by +0.5s up to 10.0s cap', () => {
    expect(getNextAllowedSlice(0.5)).toBe(1.0);
    expect(getNextAllowedSlice(9.5)).toBe(10.0);
    expect(getNextAllowedSlice(10.0)).toBe(10.0);
  });

  it('checks guesses using normalized title matching', () => {
    const track = makeTrack(1, { title: 'ขี้หึง (Live)' });
    expect(isGuessCorrect('ขี้หึง live', track)).toBe(true);
    expect(isGuessCorrect('KHII HUENG', track)).toBe(false);
    expect(isGuessCorrect('   ', track)).toBe(false);
  });

  it('filters autocomplete tracks, excludes wrong guesses, and prioritizes prefix matches', () => {
    const list = [
      makeTrack(1, { title: 'รักแรกพบ' }),
      makeTrack(2, { title: 'คนไม่รัก' }),
      makeTrack(3, { title: 'รักดี' }),
    ];
    const results = filterAutocompleteTracks(list, 'รัก', new Set([normalizeTitle('รักดี')]), 8);
    expect(results.map((r) => r.title)).toEqual(['รักแรกพบ', 'คนไม่รัก']);
  });

  it('returns up to 5 unique album artworks for the collage', () => {
    const covers = getUniqueAlbumArtworks(sampleTracks, 5);
    expect(covers).toHaveLength(5);
    expect(new Set(covers.map((c) => c.artworkUrl)).size).toBe(5);
  });
});
