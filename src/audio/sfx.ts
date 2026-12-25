import { SFX_MUTE_STORAGE_KEY } from '../constants/gameConfig';
import type { StorageLike } from '../storage/highScoreStore';

interface OscillatorLike {
  type: OscillatorType;
  frequency: {
    setValueAtTime(value: number, startTime: number): void;
    exponentialRampToValueAtTime(value: number, endTime: number): void;
  };
  connect(destination: AudioNode): void;
  start(when?: number): void;
  stop(when?: number): void;
}

interface GainLike {
  gain: {
    setValueAtTime(value: number, startTime: number): void;
    exponentialRampToValueAtTime(value: number, endTime: number): void;
  };
  connect(destination: AudioNode): void;
}

interface AudioContextLike {
  currentTime: number;
  state: string;
  destination: AudioNode;
  resume(): Promise<void> | void;
  close(): Promise<void> | void;
  createOscillator(): OscillatorLike;
  createGain(): GainLike;
}

type AudioContextConstructor = new () => AudioContextLike;

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return globalThis.localStorage ?? null;
    }
  } catch {
    return null;
  }
  return null;
}

function getDefaultAudioContextCtor(): AudioContextConstructor | null {
  try {
    if (typeof window === 'undefined') return null;
    const win = window as unknown as {
      AudioContext?: AudioContextConstructor;
      webkitAudioContext?: AudioContextConstructor;
    };
    return win.AudioContext ?? win.webkitAudioContext ?? null;
  } catch {
    return null;
  }
}

/**
 * Lightweight Web Audio API sound effects synthesizer.
 * Gracefully degrades to a silent no-op if AudioContext or localStorage is unavailable.
 */
export class SoundEffects {
  private ctx: AudioContextLike | null = null;
  private storage: StorageLike | null;
  private ctorProvider: () => AudioContextConstructor | null;
  private muted: boolean;

  constructor(options?: {
    storage?: StorageLike | null;
    audioContextCtor?: () => AudioContextConstructor | null;
  }) {
    this.storage = options && 'storage' in options ? options.storage ?? null : getDefaultStorage();
    this.ctorProvider = options?.audioContextCtor ?? getDefaultAudioContextCtor;
    this.muted = this.readMutedPreference();
  }

  private readMutedPreference(): boolean {
    if (!this.storage) return false;
    try {
      return this.storage.getItem(SFX_MUTE_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  }

  private writeMutedPreference(muted: boolean): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(SFX_MUTE_STORAGE_KEY, muted ? 'true' : 'false');
    } catch {
      // Ignore storage write errors.
    }
  }

  private getContext(): AudioContextLike | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const Ctor = this.ctorProvider();
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    try {
      if (this.ctx.state === 'suspended') {
        const res = this.ctx.resume();
        if (res && typeof (res as Promise<void>).catch === 'function') {
          (res as Promise<void>).catch(() => {
            // Autoplay blocked — silently ignore.
          });
        }
      }
    } catch {
      // Ignore resume error.
    }
    return this.ctx;
  }

  private playTone(params: {
    type: OscillatorType;
    startFreq: number;
    endFreq?: number;
    startOffsetSec: number;
    durationSec: number;
    volume: number;
  }): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const now = ctx.currentTime + params.startOffsetSec;

      osc.type = params.type;
      osc.frequency.setValueAtTime(params.startFreq, now);
      if (params.endFreq && params.endFreq > 0) {
        osc.frequency.exponentialRampToValueAtTime(params.endFreq, now + params.durationSec);
      }

      gain.gain.setValueAtTime(Math.max(0.001, params.volume), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + params.durationSec);

      osc.connect(gain as unknown as AudioNode);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + params.durationSec + 0.02);
    } catch {
      // Never crash gameplay on audio synth errors.
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    this.writeMutedPreference(this.muted);
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public playCorrect(): void {
    this.playTone({
      type: 'triangle',
      startFreq: 523.25,
      startOffsetSec: 0,
      durationSec: 0.14,
      volume: 0.16,
    });
    this.playTone({
      type: 'triangle',
      startFreq: 659.25,
      startOffsetSec: 0.1,
      durationSec: 0.14,
      volume: 0.16,
    });
    this.playTone({
      type: 'triangle',
      startFreq: 783.99,
      startOffsetSec: 0.2,
      durationSec: 0.28,
      volume: 0.18,
    });
  }

  public playWrong(): void {
    this.playTone({
      type: 'sawtooth',
      startFreq: 210,
      endFreq: 135,
      startOffsetSec: 0,
      durationSec: 0.22,
      volume: 0.1,
    });
  }

  public playClick(): void {
    this.playTone({
      type: 'square',
      startFreq: 480,
      endFreq: 320,
      startOffsetSec: 0,
      durationSec: 0.045,
      volume: 0.05,
    });
  }

  public dispose(): void {
    if (!this.ctx) return;
    try {
      const res = this.ctx.close();
      if (res && typeof (res as Promise<void>).catch === 'function') {
        (res as Promise<void>).catch(() => {
          // Ignore close rejection.
        });
      }
    } catch {
      // Ignore close error.
    }
    this.ctx = null;
  }
}

export const sfx = new SoundEffects();
