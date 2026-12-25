import { describe, expect, it } from 'vitest';
import { calculateRoundScore, formatSeconds, formatShareText, getRankForScore } from '../src/utils/scoring';

describe('scoring', () => {
  it('awards 100 points at 0.5 seconds', () => {
    expect(calculateRoundScore(0.5, false)).toBe(100);
  });

  it('subtracts 10 points per additional 0.5s step', () => {
    expect(calculateRoundScore(1.0, false)).toBe(90);
    expect(calculateRoundScore(1.5, false)).toBe(80);
    expect(calculateRoundScore(2.5, false)).toBe(60);
    expect(calculateRoundScore(5.0, false)).toBe(10);
  });

  it('clamps correct answers at floor of 10 points even at 10.0s', () => {
    expect(calculateRoundScore(5.5, false)).toBe(10);
    expect(calculateRoundScore(10.0, false)).toBe(10);
    expect(calculateRoundScore(15.0, false)).toBe(10);
  });

  it('returns 0 points when skipped regardless of slice time', () => {
    expect(calculateRoundScore(0.5, true)).toBe(0);
    expect(calculateRoundScore(10.0, true)).toBe(0);
  });

  it('handles floating point precision and non-finite inputs safely', () => {
    expect(calculateRoundScore(0.3, false)).toBe(100);
    expect(calculateRoundScore(0.5 + 0.5 + 0.5, false)).toBe(80);
    expect(calculateRoundScore(Number.NaN, false)).toBe(100);
  });

  it('assigns accurate Thai rank tiers based on score percentage', () => {
    expect(getRankForScore(480, 5).title).toBe('หูทองคำระดับตำนาน');
    expect(getRankForScore(360, 5).title).toBe('เซียนเพลงตัวตึง');
    expect(getRankForScore(260, 5).title).toBe('สายฟังประจำเพลย์ลิสต์');
    expect(getRankForScore(150, 5).title).toBe('นักทายเพลงหน้าใหม่');
    expect(getRankForScore(0, 5).title).toBe('ขอฟังต่ออีกนิดนะ');
  });

  it('formats share text and seconds cleanly', () => {
    expect(formatSeconds(1)).toBe('1.0');
    const rank = getRankForScore(100, 1);
    const text = formatShareText({
      artistLabel: 'Tattoo Colour',
      difficulty: 'easy',
      totalScore: 100,
      roundCount: 1,
      rank,
      results: [
        {
          roundNumber: 1,
          track: {
            id: '1',
            title: 'โกหก',
            normalizedTitle: 'โกหก',
            artist: 'Tattoo Colour',
            album: 'ชุดที่ 8 จงเพราะ',
            artworkUrl: null,
            previewUrl: 'https://example.com/1.m4a',
            trackViewUrl: null,
            releaseYear: '2008',
            previewDurationSec: 30,
            source: 'online',
          },
          startOffsetSec: 0,
          usedSec: 0.5,
          score: 100,
          skipped: false,
          wrongGuesses: [],
        },
      ],
    });
    expect(text).toContain('Tattoo Colour');
    expect(text).toContain('100 / 100');
    expect(text).toContain('0.5s');
  });
});
