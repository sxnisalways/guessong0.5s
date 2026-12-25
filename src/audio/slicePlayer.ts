import { SLICE_SAFETY_BUFFER_MS } from '../constants/gameConfig';

export interface AudioElementLike {
  src: string;
  currentTime: number;
  duration: number;
  paused: boolean;
  preload: string;
  crossOrigin?: string | null;
  play(): Promise<void> | void;
  pause(): void;
  load(): void;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
}

export type AudioFactory = () => AudioElementLike;

export interface SlicePlayParams {
  url: string;
  startOffsetSec: number;
  durationSec: number;
  resolveOffset?: (realDurationSec: number) => number;
  onProgress?: (elapsedSec: number, durationSec: number) => void;
  onStateChange?: (isPlaying: boolean) => void;
  onEnded?: () => void;
  onError?: (message: string) => void;
}

export interface FullPreviewParams {
  url: string;
  onProgress?: (currentSec: number, totalSec: number) => void;
  onStateChange?: (isPlaying: boolean) => void;
  onEnded?: () => void;
  onError?: (message: string) => void;
}

type ActiveMode = 'idle' | 'slice' | 'full';

function createDefaultAudioFactory(): AudioFactory | null {
  if (typeof Audio !== 'undefined') {
    return () => new Audio() as unknown as AudioElementLike;
  }
  return null;
}

/**
 * Hardened HTML5 audio slice & preview player.
 * Uses a monotonic playToken to cancel stale play() promises, rAF loops,
 * safety timers, and DOM listeners on rapid play/stop/skip/unmount cycles.
 */
export class SlicePlayer {
  private audioFactory: AudioFactory | null;
  private audio: AudioElementLike | null = null;
  private playToken = 0;
  private mode: ActiveMode = 'idle';
  private rafId: number | null = null;
  private safetyTimerId: ReturnType<typeof setTimeout> | null = null;
  private cleanupListeners: (() => void) | null = null;
  private currentOnStateChange: ((isPlaying: boolean) => void) | null = null;
  private fullParams: FullPreviewParams | null = null;
  private isDisposed = false;

  constructor(audioFactory: AudioFactory | null = createDefaultAudioFactory()) {
    this.audioFactory = audioFactory;
  }

  private ensureAudio(): AudioElementLike | null {
    if (this.isDisposed || !this.audioFactory) return null;
    if (!this.audio) {
      try {
        this.audio = this.audioFactory();
        this.audio.preload = 'auto';
      } catch {
        return null;
      }
    }
    return this.audio;
  }

  private clearTimers(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.safetyTimerId !== null) {
      clearTimeout(this.safetyTimerId);
      this.safetyTimerId = null;
    }
  }

  private detachListeners(): void {
    if (this.cleanupListeners) {
      try {
        this.cleanupListeners();
      } catch {
        // Ignore teardown listener errors.
      }
      this.cleanupListeners = null;
    }
  }

  private safePauseAudio(): void {
    if (!this.audio) return;
    try {
      this.audio.pause();
    } catch {
      // Ignore pause errors on detached/mocked audio.
    }
  }

  private scheduleFrame(cb: () => void): void {
    if (typeof requestAnimationFrame === 'function') {
      this.rafId = requestAnimationFrame(cb);
    }
  }

  private waitForSeekable(
    audio: AudioElementLike,
    targetUrl: string,
    token: number,
  ): Promise<boolean> {
    if (audio.src !== targetUrl) {
      try {
        audio.src = targetUrl;
        audio.load();
      } catch {
        return Promise.resolve(false);
      }
    }

    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      return Promise.resolve(true);
    }

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        audio.removeEventListener('loadedmetadata', onReady);
        audio.removeEventListener('canplay', onReady);
        audio.removeEventListener('error', onErr);
        resolve(ok && token === this.playToken && !this.isDisposed);
      };

      const onReady = () => done(true);
      const onErr = () => done(false);
      const timeoutId = setTimeout(() => done(true), 2000);

      audio.addEventListener('loadedmetadata', onReady);
      audio.addEventListener('canplay', onReady);
      audio.addEventListener('error', onErr);

      this.cleanupListeners = () => done(false);
    });
  }

  private clampStartOffset(audio: AudioElementLike, startOffsetSec: number, durationSec: number): number {
    const safeStart = Math.max(0, Number.isFinite(startOffsetSec) ? startOffsetSec : 0);
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      const maxStart = Math.max(0, audio.duration - Math.max(0.1, durationSec));
      return Math.min(safeStart, maxStart);
    }
    return safeStart;
  }

  public async playSlice(params: SlicePlayParams): Promise<void> {
    this.stop();
    if (this.isDisposed) return;

    const token = ++this.playToken;
    this.mode = 'slice';
    this.currentOnStateChange = params.onStateChange ?? null;

    const audio = this.ensureAudio();
    if (!audio) {
      this.mode = 'idle';
      params.onStateChange?.(false);
      params.onError?.('เบราว์เซอร์นี้ไม่รองรับการเล่นเสียง');
      return;
    }

    const durationSec = Math.max(0.1, params.durationSec);
    const ready = await this.waitForSeekable(audio, params.url, token);
    if (token !== this.playToken || this.isDisposed) return;
    if (!ready) {
      this.mode = 'idle';
      params.onStateChange?.(false);
      params.onError?.('โหลดไฟล์เสียงไม่สำเร็จ');
      return;
    }

    const effectiveStart =
      params.resolveOffset && Number.isFinite(audio.duration) && audio.duration > 0
        ? params.resolveOffset(audio.duration)
        : params.startOffsetSec;

    const clampedStart = this.clampStartOffset(audio, effectiveStart, durationSec);
    try {
      audio.currentTime = clampedStart;
    } catch {
      // Some browsers throw if seeking before readyState permits; continue safely.
    }

    params.onProgress?.(0, durationSec);
    params.onStateChange?.(true);

    try {
      const result = audio.play();
      if (result && typeof (result as Promise<void>).then === 'function') {
        await result;
      }
    } catch {
      if (token !== this.playToken || this.isDisposed) return;
      this.mode = 'idle';
      this.clearTimers();
      params.onStateChange?.(false);
      params.onError?.('ไม่สามารถเล่นเสียงได้ (กรุณากดปุ่มเล่นอีกครั้ง)');
      return;
    }

    if (token !== this.playToken || this.isDisposed) {
      this.safePauseAudio();
      return;
    }

    const startedAtMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const finishSlice = () => {
      if (token !== this.playToken) return;
      this.clearTimers();
      this.detachListeners();
      this.safePauseAudio();
      this.mode = 'idle';
      params.onProgress?.(durationSec, durationSec);
      params.onStateChange?.(false);
      params.onEnded?.();
    };

    const tick = () => {
      if (token !== this.playToken || this.isDisposed) return;
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const wallElapsed = Math.max(0, (nowMs - startedAtMs) / 1000);
      const mediaElapsed =
        Number.isFinite(audio.currentTime) && audio.currentTime >= clampedStart
          ? audio.currentTime - clampedStart
          : wallElapsed;
      const elapsed = Math.min(durationSec, Math.max(mediaElapsed, wallElapsed));
      params.onProgress?.(elapsed, durationSec);

      if (elapsed >= durationSec) {
        finishSlice();
        return;
      }
      this.scheduleFrame(tick);
    };

    this.scheduleFrame(tick);
    this.safetyTimerId = setTimeout(finishSlice, durationSec * 1000 + SLICE_SAFETY_BUFFER_MS);
  }

  public async playFullPreview(params: FullPreviewParams): Promise<void> {
    this.stop();
    if (this.isDisposed) return;

    const token = ++this.playToken;
    this.mode = 'full';
    this.fullParams = params;
    this.currentOnStateChange = params.onStateChange ?? null;

    const audio = this.ensureAudio();
    if (!audio) {
      this.mode = 'idle';
      params.onStateChange?.(false);
      params.onError?.('เบราว์เซอร์นี้ไม่รองรับการเล่นเสียง');
      return;
    }

    if (audio.src !== params.url) {
      try {
        audio.src = params.url;
        audio.load();
      } catch {
        this.mode = 'idle';
        params.onStateChange?.(false);
        params.onError?.('โหลดไฟล์เสียงไม่สำเร็จ');
        return;
      }
    }

    try {
      audio.currentTime = 0;
    } catch {
      // Ignore seek errors before metadata is ready.
    }

    this.attachFullPreviewListeners(audio, token, params);
    await this.startFullPlayback(audio, token, params);
  }

  private attachFullPreviewListeners(
    audio: AudioElementLike,
    token: number,
    params: FullPreviewParams,
  ): void {
    const onEnded = () => {
      if (token !== this.playToken || this.isDisposed) return;
      this.clearTimers();
      this.detachListeners();
      const total = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 30;
      params.onProgress?.(total, total);
      params.onStateChange?.(false);
      params.onEnded?.();
    };

    const onError = () => {
      if (token !== this.playToken || this.isDisposed) return;
      this.clearTimers();
      this.detachListeners();
      this.mode = 'idle';
      params.onStateChange?.(false);
      params.onError?.('เล่นตัวอย่างเพลงไม่สำเร็จ');
    };

    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    this.cleanupListeners = () => {
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }

  private startFullProgressLoop(
    audio: AudioElementLike,
    token: number,
    params: FullPreviewParams,
  ): void {
    this.clearTimers();
    const tick = () => {
      if (token !== this.playToken || this.isDisposed || this.mode !== 'full') return;
      const total = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 30;
      const current = Number.isFinite(audio.currentTime) ? Math.min(total, audio.currentTime) : 0;
      params.onProgress?.(current, total);
      if (!audio.paused) {
        this.scheduleFrame(tick);
      }
    };
    this.scheduleFrame(tick);
  }

  private async startFullPlayback(
    audio: AudioElementLike,
    token: number,
    params: FullPreviewParams,
  ): Promise<void> {
    params.onStateChange?.(true);
    try {
      const result = audio.play();
      if (result && typeof (result as Promise<void>).then === 'function') {
        await result;
      }
    } catch {
      if (token !== this.playToken || this.isDisposed) return;
      params.onStateChange?.(false);
      params.onError?.('กรุณากดเล่นเพลงเพื่อเริ่มฟังตัวอย่าง');
      return;
    }

    if (token !== this.playToken || this.isDisposed) {
      this.safePauseAudio();
      return;
    }

    this.startFullProgressLoop(audio, token, params);
  }

  public pause(): void {
    this.clearTimers();
    this.safePauseAudio();
    if (this.mode === 'slice') {
      this.playToken += 1;
      this.detachListeners();
      this.mode = 'idle';
    }
    this.currentOnStateChange?.(false);
  }

  public async resumeFullPreview(): Promise<void> {
    if (this.isDisposed || !this.fullParams) return;
    const audio = this.ensureAudio();
    if (!audio) return;
    const token = ++this.playToken;
    this.mode = 'full';
    this.detachListeners();
    this.attachFullPreviewListeners(audio, token, this.fullParams);

    if (
      Number.isFinite(audio.duration) &&
      audio.duration > 0 &&
      audio.currentTime >= audio.duration - 0.1
    ) {
      try {
        audio.currentTime = 0;
      } catch {
        // Ignore seek error.
      }
    }

    await this.startFullPlayback(audio, token, this.fullParams);
  }

  public async toggleFullPreview(): Promise<void> {
    if (this.isDisposed || !this.audio || !this.fullParams) return;
    if (this.mode === 'full' && !this.audio.paused) {
      this.pause();
    } else {
      await this.resumeFullPreview();
    }
  }

  public stop(): void {
    this.playToken += 1;
    this.clearTimers();
    this.detachListeners();
    this.safePauseAudio();
    const prevCallback = this.currentOnStateChange;
    this.mode = 'idle';
    this.fullParams = null;
    this.currentOnStateChange = null;
    prevCallback?.(false);
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.stop();
    this.isDisposed = true;
    this.audio = null;
  }

  public getMode(): ActiveMode {
    return this.mode;
  }
}
