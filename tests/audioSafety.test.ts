import { describe, expect, it, vi } from 'vitest';
import { SoundEffects } from '../src/audio/sfx';
import { SlicePlayer, type AudioElementLike } from '../src/audio/slicePlayer';

function createMockAudio(overrides: Partial<AudioElementLike> = {}): AudioElementLike {
  const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
  return {
    src: '',
    currentTime: 0,
    duration: 30,
    paused: true,
    preload: 'auto',
    play: vi.fn(async function (this: AudioElementLike) {
      this.paused = false;
    }),
    pause: vi.fn(function (this: AudioElementLike) {
      this.paused = true;
    }),
    load: vi.fn(),
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)?.add(listener);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    ...overrides,
  };
}

describe('audio safety (AC-3)', () => {
  it('SoundEffects handles missing AudioContext and throwing storage safely', () => {
    const fx = new SoundEffects({
      storage: {
        getItem: () => {
          throw new Error('blocked');
        },
        setItem: () => {
          throw new Error('blocked');
        },
      },
      audioContextCtor: () => null,
    });

    expect(fx.isMuted()).toBe(false);
    expect(() => fx.playCorrect()).not.toThrow();
    expect(() => fx.playWrong()).not.toThrow();
    expect(() => fx.playClick()).not.toThrow();
    expect(fx.toggleMute()).toBe(true);
    expect(() => fx.dispose()).not.toThrow();
  });

  it('SlicePlayer degrades cleanly when Audio factory is null', async () => {
    const onError = vi.fn();
    const player = new SlicePlayer(null);
    await expect(
      player.playSlice({
        url: 'https://example.com/a.m4a',
        startOffsetSec: 0,
        durationSec: 0.5,
        onError,
      }),
    ).resolves.toBeUndefined();
    expect(onError).toHaveBeenCalledOnce();
    expect(() => player.dispose()).not.toThrow();
  });

  it('SlicePlayer survives rapid play/stop cycles and rejected play() promises', async () => {
    const mockAudio = createMockAudio({
      play: vi.fn(() => Promise.reject(new Error('Autoplay blocked'))),
    });
    const onError = vi.fn();
    const onStateChange = vi.fn();
    const player = new SlicePlayer(() => mockAudio);

    await player.playSlice({
      url: 'https://example.com/a.m4a',
      startOffsetSec: 4,
      durationSec: 0.5,
      onError,
      onStateChange,
    });

    expect(onError).toHaveBeenCalledOnce();
    expect(player.getMode()).toBe('idle');

    // Rapid overlapping play + stop + dispose should never throw
    const p1 = player.playSlice({
      url: 'https://example.com/a.m4a',
      startOffsetSec: 0,
      durationSec: 1.0,
    });
    player.stop();
    const p2 = player.playFullPreview({
      url: 'https://example.com/b.m4a',
    });
    player.dispose();
    await expect(Promise.all([p1, p2])).resolves.toBeDefined();
    expect(player.getMode()).toBe('idle');
  });

  it('SlicePlayer automatically stops playback via safety guard timer', async () => {
    vi.useFakeTimers();
    try {
      const mockAudio = createMockAudio();
      const onEnded = vi.fn();
      const player = new SlicePlayer(() => mockAudio);

      await player.playSlice({
        url: 'https://example.com/c.m4a',
        startOffsetSec: 5,
        durationSec: 0.5,
        onEnded,
      });

      expect(mockAudio.currentTime).toBe(5);
      vi.advanceTimersByTime(700);
      expect(mockAudio.pause).toHaveBeenCalled();
      expect(onEnded).toHaveBeenCalledOnce();
      expect(player.getMode()).toBe('idle');
      player.dispose();
    } finally {
      vi.useRealTimers();
    }
  });
});
