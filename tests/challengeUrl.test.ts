import { describe, expect, it } from 'vitest';
import {
  encodeChallengeUrl,
  formatArtistsLabel,
  parseChallengeParams,
} from '../src/utils/challengeUrl';

describe('challengeUrl', () => {
  it('encodes and decodes a full multi-artist challenge URL round-trip', () => {
    const url = encodeChallengeUrl('https://guessong05s.vercel.app/', {
      artists: ['Tattoo Colour', 'Polycat'],
      difficulty: 'hard',
      roundCount: 10,
      seed: 482913,
      targetScore: 850,
    });

    const parsed = parseChallengeParams(url.split('?')[1] ?? '');
    expect(parsed).toEqual({
      artists: ['Tattoo Colour', 'Polycat'],
      difficulty: 'hard',
      roundCount: 10,
      seed: 482913,
      targetScore: 850,
    });
  });

  it('round-trips roundCount="all" and null targetScore cleanly', () => {
    const url = encodeChallengeUrl('https://example.com', {
      artists: ['YOASOBI'],
      difficulty: 'medium',
      roundCount: 'all',
      seed: 12345,
      targetScore: null,
    });

    expect(parseChallengeParams(new URL(url).search)).toEqual({
      artists: ['YOASOBI'],
      difficulty: 'medium',
      roundCount: 'all',
      seed: 12345,
      targetScore: null,
    });
  });

  it('returns null on empty, missing seed, or malformed query params', () => {
    expect(parseChallengeParams('')).toBeNull();
    expect(parseChallengeParams('?artists=Polycat&diff=easy')).toBeNull();
    expect(parseChallengeParams('?artists=Polycat&seed=abc')).toBeNull();
    expect(parseChallengeParams('?seed=12345')).toBeNull();
    expect(parseChallengeParams('?artists=,,,&seed=12345')).toBeNull();
  });

  it('deduplicates and caps artists at 5 and falls back invalid diff/rounds safely', () => {
    const parsed = parseChallengeParams(
      '?artists=A,a,B,C,D,E,F&diff=impossible&rounds=99&seed=42&target=-5',
    );
    expect(parsed).toEqual({
      artists: ['A', 'B', 'C', 'D', 'E'],
      difficulty: 'easy',
      roundCount: 5,
      seed: 42,
      targetScore: null,
    });
  });

  it('formats artist labels nicely for 1, 2, and 3+ artists', () => {
    expect(formatArtistsLabel(['Tattoo Colour'])).toBe('Tattoo Colour');
    expect(formatArtistsLabel(['Tattoo Colour', 'Polycat'])).toBe('Tattoo Colour & Polycat');
    expect(formatArtistsLabel(['Tattoo Colour', 'Polycat', 'Tilly Birds'])).toBe(
      'Tattoo Colour + 2 ศิลปิน',
    );
  });
});
