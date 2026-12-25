import { describe, expect, it } from 'vitest';
import type { RawItunesTrack } from '../src/types/game';
import {
  cleanLocalTrackTitle,
  extractReleaseYear,
  normalizeItunesTracks,
  normalizeLocalFiles,
  normalizeTitle,
  upgradeArtworkUrl,
} from '../src/utils/trackNormalizer';

describe('trackNormalizer', () => {
  it('normalizes titles case-insensitively while preserving Thai characters', () => {
    expect(normalizeTitle('  Hello, World! (Remastered) ')).toBe('helloworldremastered');
    expect(normalizeTitle('โกหก (Live Version)')).toBe('โกหกliveversion');
    expect(normalizeTitle('ฟ้า-สว่าง!')).toBe(normalizeTitle('ฟ้า สว่าง'));
  });

  it('upgrades iTunes artwork URLs to 300x300bb', () => {
    expect(
      upgradeArtworkUrl('https://is1-ssl.mzstatic.com/image/thumb/abc/100x100bb.jpg'),
    ).toBe('https://is1-ssl.mzstatic.com/image/thumb/abc/300x300bb.jpg');
    expect(
      upgradeArtworkUrl('https://is1-ssl.mzstatic.com/image/thumb/abc/60x60bb.png'),
    ).toBe('https://is1-ssl.mzstatic.com/image/thumb/abc/300x300bb.png');
    expect(upgradeArtworkUrl('javascript:alert(1)')).toBeNull();
  });

  it('extracts 4-digit release year', () => {
    expect(extractReleaseYear('2008-05-12T07:00:00Z')).toBe('2008');
    expect(extractReleaseYear(null)).toBeNull();
  });

  it('filters invalid entries, deduplicates titles, and upgrades artwork', () => {
    const raw: RawItunesTrack[] = [
      {
        trackId: 1,
        trackName: 'โกหก',
        artistName: 'Tattoo Colour',
        collectionName: 'ชุดที่ 8 จงเพราะ',
        artworkUrl100: 'https://example.com/100x100bb.jpg',
        previewUrl: 'https://example.com/1.m4a',
        releaseDate: '2008-01-01T00:00:00Z',
      },
      {
        trackId: 2,
        trackName: 'โกหก!',
        artistName: 'Tattoo Colour',
        previewUrl: 'https://example.com/dup.m4a',
      },
      {
        trackId: 3,
        trackName: 'No Preview Track',
        artistName: 'Tattoo Colour',
      },
      {
        trackId: 4,
        trackName: '',
        artistName: 'Tattoo Colour',
        previewUrl: 'https://example.com/empty.m4a',
      },
    ];

    const tracks = normalizeItunesTracks(raw, 'Tattoo Colour');
    expect(tracks).toHaveLength(1);
    expect(tracks[0].artworkUrl).toBe('https://example.com/300x300bb.jpg');
    expect(tracks[0].releaseYear).toBe('2008');
  });

  it('restricts to matching artist tracks when >= 5 artist matches exist', () => {
    const raw: RawItunesTrack[] = [
      ...Array.from({ length: 5 }, (_, i) => ({
        trackId: i + 1,
        trackName: `Song ${i + 1}`,
        artistName: 'Tattoo Colour',
        previewUrl: `https://example.com/${i + 1}.m4a`,
      })),
      {
        trackId: 99,
        trackName: 'Cover By Someone Else',
        artistName: 'Random Cover Band',
        previewUrl: 'https://example.com/99.m4a',
      },
    ];

    const tracks = normalizeItunesTracks(raw, 'Tattoo Colour');
    expect(tracks).toHaveLength(5);
    expect(tracks.some((t) => t.artist === 'Random Cover Band')).toBe(false);
  });

  it('keeps non-matching tracks after matches when fewer than 5 matches exist', () => {
    const raw: RawItunesTrack[] = [
      {
        trackId: 1,
        trackName: 'Other Song',
        artistName: 'Other Band',
        previewUrl: 'https://example.com/other.m4a',
      },
      {
        trackId: 2,
        trackName: 'Real Song',
        artistName: 'Rare Artist',
        previewUrl: 'https://example.com/real.m4a',
      },
    ];

    const tracks = normalizeItunesTracks(raw, 'Rare Artist');
    expect(tracks.map((t) => t.title)).toEqual(['Real Song', 'Other Song']);
  });

  it('cleans and deduplicates local audio filenames', () => {
    expect(cleanLocalTrackTitle('my_favorite__song.mp3')).toBe('my favorite song');
    const local = normalizeLocalFiles([
      { name: 'test_track_one.mp3', url: 'blob:1' },
      { name: 'Test Track One.wav', url: 'blob:2' },
      { name: 'second.m4a', url: 'blob:3' },
    ]);
    expect(local).toHaveLength(2);
    expect(local[0].title).toBe('test track one');
    expect(local[0].source).toBe('local');
  });
});
