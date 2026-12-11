import { AyahAudioTarget, getAyahAudioUrl, getFallbackAyahAudioUrl } from './quranApi';
import { getOfflineAudioAyah } from './quranAudioOfflineDb';

export interface QuranQueueItem {
  target: AyahAudioTarget;
  /** Natural breath pause after Ayah end: e.g. 0.03s continuous, 0.25s at Surah end / Waqf */
  tailPauseSec?: number;
}

export type QuranPlaybackStatus = 'idle' | 'playing' | 'paused';

export interface QuranPlaybackSnapshot {
  status: QuranPlaybackStatus;
  surahName: string;
  ayahNumber: number | null;
  pageNumber: number | null;
  reciterName: string;
}

export interface QuranQueueCallbacks {
  onItemStart?: (index: number) => void;
  onItemEnd?: (index: number) => void;
  onNearQueueEnd?: () => void;
  onQueueComplete?: () => void;
  onError?: () => void;
  onStatusChange?: (status: QuranPlaybackStatus) => void;
}

interface DecodedEntry {
  buffer: AudioBuffer;
  speechStart: number;
  speechEnd: number;
}

interface ActiveSession {
  reciterId: string;
  items: QuranQueueItem[];
  currentIndex: number;
  currentSpeechStart: number;
  currentSpeechDuration: number;
  itemStartCtxTime: number;
  itemStartPerfMs: number;
  pausedOffsetSec: number;
  callbacks?: QuranQueueCallbacks;
}

/**
 * Creates a tiny valid 1-second 8kHz mono PCM WAV Blob with minimal non-zero energy
 * so mobile browsers & Android Chrome treat the session as active media playback
 * and display Lock Screen / Notification controls immediately.
 */
function createSilentKeepaliveWavUrl(): string | null {
  if (typeof window === 'undefined' || typeof URL === 'undefined') return null;
  try {
    const sampleRate = 8000;
    const numSamples = sampleRate; // 1 second
    const dataBytes = numSamples * 2;
    const buf = new ArrayBuffer(44 + dataBytes);
    const view = new DataView(buf);

    const writeStr = (offset: number, s: string) => {
      for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataBytes, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, dataBytes, true);

    // Subtle 1-LSB toggle keeps OS media pipelines active cleanly with zero audible sound
    for (let i = 0; i < numSamples; i++) {
      view.setInt16(44 + i * 2, i % 2 === 0 ? 1 : -1, true);
    }

    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  } catch {
    return null;
  }
}

/**
 * Analyzes audio samples to trim dead studio silence at the beginning and end
 * of per-Ayah MP3 files so verses flow smoothly without awkward gaps, while
 * keeping natural pauses only at true stops (Surah ends / Sajda / Waqf).
 */
function analyzeSpeechBounds(buffer: AudioBuffer): { speechStart: number; speechEnd: number } {
  const sr = buffer.sampleRate;
  const len = buffer.length;
  const duration = buffer.duration;

  if (len === 0 || duration < 0.3) {
    return { speechStart: 0, speechEnd: duration };
  }

  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const step = 64;

  let firstActive = 0;
  for (let i = 0; i < len; i += step) {
    const amp = ch1 ? Math.max(Math.abs(ch0[i]), Math.abs(ch1[i])) : Math.abs(ch0[i]);
    if (amp > 0.008) {
      firstActive = i;
      break;
    }
  }

  let lastActive = len - 1;
  for (let i = len - 1; i >= 0; i -= step) {
    const amp = ch1 ? Math.max(Math.abs(ch0[i]), Math.abs(ch1[i])) : Math.abs(ch0[i]);
    if (amp > 0.006) {
      lastActive = i;
      break;
    }
  }

  const speechStart = Math.max(0, firstActive / sr - 0.015);
  const speechEnd = Math.min(duration, lastActive / sr + 0.02);

  if (speechEnd - speechStart < 0.2) {
    return { speechStart: 0, speechEnd: duration };
  }

  return { speechStart, speechEnd };
}

class QuranAudioController {
  private ctx: AudioContext | null = null;
  private rawBufferCache = new Map<string, Promise<ArrayBuffer>>();
  private resolvedRawCache = new Map<string, ArrayBuffer>();
  private decodedCache = new Map<string, Promise<DecodedEntry>>();
  private activeSources = new Set<AudioBufferSourceNode>();
  private timers = new Set<number>();
  private fallbackAudio: HTMLAudioElement | null = null;
  private fallbackCleanup: (() => void) | null = null;
  private fallbackBlobUrl: string | null = null;
  private keepaliveAudio: HTMLAudioElement | null = null;
  private keepaliveUrl: string | null = null;
  private keepaliveGraceTimer: number | null = null;
  private playSeq = 0;
  private status: QuranPlaybackStatus = 'idle';
  private activeSession: ActiveSession | null = null;
  private stopListeners = new Set<() => void>();
  private snapshotListeners = new Set<(snap: QuranPlaybackSnapshot) => void>();
  private usingFallbackMode = false;
  private metadata: Omit<QuranPlaybackSnapshot, 'status'> = {
    surahName: 'المصحف الشريف',
    ayahNumber: null,
    pageNumber: null,
    reciterName: 'القرآن الكريم',
  };

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  private handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    if (document.hidden && this.status === 'playing' && !this.usingFallbackMode) {
      // Hand off smoothly to HTMLAudioElement playback when tab/screen goes background
      // so OS screen lock never freezes Web Audio setTimeout queues
      const session = this.activeSession;
      if (!session) return;
      const elapsedSec =
        this.ctx && session.itemStartCtxTime > 0
          ? Math.max(0, this.ctx.currentTime - session.itemStartCtxTime)
          : Math.max(0, (performance.now() - session.itemStartPerfMs) / 1000);
      const startAtFileSec = Math.max(0, session.currentSpeechStart + elapsedSec);

      const seq = ++this.playSeq;
      this.clearWebAudioOnly();
      this.usingFallbackMode = true;
      void this.playFallbackQueue(
        session.reciterId,
        session.items,
        session.currentIndex,
        seq,
        session.callbacks,
        startAtFileSec
      );
    }
  };

  private clearKeepaliveGraceTimer(): void {
    if (this.keepaliveGraceTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.keepaliveGraceTimer);
      this.keepaliveGraceTimer = null;
    }
  }

  private scheduleKeepalivePause(): void {
    if (typeof window === 'undefined') {
      this.pauseKeepalive();
      return;
    }
    this.clearKeepaliveGraceTimer();
    const seqSnapshot = this.playSeq;
    this.keepaliveGraceTimer = window.setTimeout(() => {
      this.keepaliveGraceTimer = null;
      if (seqSnapshot === this.playSeq && this.status !== 'playing') {
        this.pauseKeepalive();
      }
    }, 4500);
  }

  private startKeepalive(): void {
    this.clearKeepaliveGraceTimer();
    if (typeof window === 'undefined') return;
    try {
      if (!this.keepaliveUrl) {
        this.keepaliveUrl = createSilentKeepaliveWavUrl();
      }
      if (!this.keepaliveUrl) return;
      if (!this.keepaliveAudio) {
        const el = new Audio(this.keepaliveUrl);
        el.loop = true;
        el.preload = 'auto';
        el.volume = 0.05;
        this.keepaliveAudio = el;
      }
      if (this.keepaliveAudio.paused) {
        void this.keepaliveAudio.play().catch(() => {
          // Ignore autoplay restriction if triggered outside gesture
        });
      }
    } catch {
      // Ignore keepalive error
    }
  }

  private pauseKeepalive(): void {
    this.clearKeepaliveGraceTimer();
    try {
      this.keepaliveAudio?.pause();
    } catch {
      // Ignore
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  private setResolvedRaw(cacheKey: string, buf: ArrayBuffer): void {
    if (this.resolvedRawCache.has(cacheKey)) {
      this.resolvedRawCache.delete(cacheKey);
    } else if (this.resolvedRawCache.size >= 40) {
      const oldestKey = this.resolvedRawCache.keys().next().value;
      if (oldestKey) this.resolvedRawCache.delete(oldestKey);
    }
    this.resolvedRawCache.set(cacheKey, buf);
  }

  private getRawAudioBuffer(reciterId: string, target: number | AyahAudioTarget): Promise<ArrayBuffer> {
    const url = getAyahAudioUrl(reciterId, target);
    const cacheKey = `${reciterId}:${url}`;
    const existing = this.rawBufferCache.get(cacheKey);
    if (existing) return existing;

    const promise = (async () => {
      let buf: ArrayBuffer;
      if (typeof target !== 'number' && target.surahNumber && target.numberInSurah) {
        try {
          const offlineBuf = await getOfflineAudioAyah(
            reciterId,
            target.surahNumber,
            target.numberInSurah
          );
          if (offlineBuf) {
            buf = offlineBuf.slice(0);
            this.setResolvedRaw(cacheKey, buf);
            return buf;
          }
        } catch {
          // Fallback to network fetch
        }
      }

      const res = await fetch(url, { mode: 'cors' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      buf = await res.arrayBuffer();
      this.setResolvedRaw(cacheKey, buf);
      return buf;
    })();

    if (this.rawBufferCache.size >= 40) {
      const oldestKey = this.rawBufferCache.keys().next().value;
      if (oldestKey) this.rawBufferCache.delete(oldestKey);
    }
    this.rawBufferCache.set(cacheKey, promise);
    promise.catch(() => {
      this.rawBufferCache.delete(cacheKey);
    });
    return promise;
  }

  private getDecodedEntry(
    reciterId: string,
    target: number | AyahAudioTarget,
    ctx: AudioContext
  ): Promise<DecodedEntry> {
    const url = getAyahAudioUrl(reciterId, target);
    const cacheKey = `${reciterId}:${url}`;
    const cached = this.decodedCache.get(cacheKey);
    if (cached) return cached;

    const promise = (async () => {
      const rawBuf = await this.getRawAudioBuffer(reciterId, target);
      const buffer = await ctx.decodeAudioData(rawBuf.slice(0));
      const { speechStart, speechEnd } = analyzeSpeechBounds(buffer);
      return { buffer, speechStart, speechEnd };
    })();

    if (this.decodedCache.size >= 40) {
      const oldestKey = this.decodedCache.keys().next().value;
      if (oldestKey) this.decodedCache.delete(oldestKey);
    }

    this.decodedCache.set(cacheKey, promise);
    promise.catch(() => {
      this.decodedCache.delete(cacheKey);
    });
    return promise;
  }

  public preload(reciterId: string, target: number | AyahAudioTarget): void {
    void this.getRawAudioBuffer(reciterId, target).catch(() => {
      // Silent network/IndexedDB prefetch
    });
    const ctx = this.ensureContext();
    if (ctx && (typeof document === 'undefined' || !document.hidden)) {
      void this.getDecodedEntry(reciterId, target, ctx).catch(() => {
        // Silent decode prefetch
      });
    }
  }

  public onExternalStop(listener: () => void): () => void {
    this.stopListeners.add(listener);
    return () => {
      this.stopListeners.delete(listener);
    };
  }

  public getStatus(): QuranPlaybackStatus {
    return this.status;
  }

  public getSnapshot(): QuranPlaybackSnapshot {
    return {
      status: this.status,
      ...this.metadata,
    };
  }

  public subscribe(listener: (snap: QuranPlaybackSnapshot) => void): () => void {
    this.snapshotListeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.snapshotListeners.delete(listener);
    };
  }

  private emitSnapshot(): void {
    const snap = this.getSnapshot();
    for (const listener of this.snapshotListeners) {
      try {
        listener(snap);
      } catch {
        // Ignore subscriber error
      }
    }
  }

  public setMetadata(partial: Partial<Omit<QuranPlaybackSnapshot, 'status'>>): void {
    this.metadata = {
      ...this.metadata,
      ...partial,
    };
    this.emitSnapshot();
  }

  public togglePlayPause(): void {
    if (this.status === 'playing') {
      this.pause();
    } else if (this.status === 'paused') {
      void this.resume();
    }
  }

  private setStatus(next: QuranPlaybackStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.activeSession?.callbacks?.onStatusChange?.(next);
    this.emitSnapshot();
  }

  /**
   * Plays an entire list of Ayahs starting at `startIndex` using Web Audio in foreground
   * and seamless background-resilient HTMLAudio chaining when minimized or screen-locked.
   */
  public async playQueue(
    reciterId: string,
    items: QuranQueueItem[],
    startIndex: number,
    callbacks?: QuranQueueCallbacks,
    startOffsetSec: number = 0
  ): Promise<boolean> {
    if (startIndex < 0 || startIndex >= items.length) {
      this.activeSession = null;
      this.setStatus('idle');
      this.scheduleKeepalivePause();
      callbacks?.onQueueComplete?.();
      return true;
    }

    const seq = ++this.playSeq;
    this.clearKeepaliveGraceTimer();
    this.clearScheduledResources();

    this.activeSession = {
      reciterId,
      items,
      currentIndex: startIndex,
      currentSpeechStart: 0,
      currentSpeechDuration: 0,
      itemStartCtxTime: 0,
      itemStartPerfMs: performance.now(),
      pausedOffsetSec: 0,
      callbacks,
    };
    this.setStatus('playing');
    this.startKeepalive();

    const preferHtmlAudio =
      (typeof document !== 'undefined' && document.hidden) || !this.ensureContext();

    if (preferHtmlAudio) {
      this.usingFallbackMode = true;
      return this.playFallbackQueue(reciterId, items, startIndex, seq, callbacks, startOffsetSec);
    }

    const ctx = this.ensureContext()!;
    this.usingFallbackMode = false;

    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (seq !== this.playSeq) return false;

      for (let k = startIndex; k < Math.min(items.length, startIndex + 4); k++) {
        this.preload(reciterId, items[k].target);
      }

      let cursorTime = ctx.currentTime + 0.03;
      let triggeredNearEnd = false;

      const scheduleItem = async (idx: number, offsetInsideAyah: number = 0): Promise<void> => {
        if (seq !== this.playSeq) return;
        if (idx >= items.length) {
          const msLeft = Math.max(0, (cursorTime - ctx.currentTime) * 1000);
          const endTimer = window.setTimeout(() => {
            if (seq === this.playSeq) {
              this.setStatus('idle');
              this.scheduleKeepalivePause();
              callbacks?.onQueueComplete?.();
            }
          }, msLeft);
          this.timers.add(endTimer);
          return;
        }

        for (let ahead = idx + 1; ahead < Math.min(items.length, idx + 4); ahead++) {
          this.preload(reciterId, items[ahead].target);
        }
        if (!triggeredNearEnd && idx >= Math.max(0, items.length - 3)) {
          triggeredNearEnd = true;
          callbacks?.onNearQueueEnd?.();
        }

        const item = items[idx];

        let entry: DecodedEntry;
        try {
          entry = await this.getDecodedEntry(reciterId, item.target, ctx);
        } catch {
          if (seq !== this.playSeq) return;
          this.usingFallbackMode = true;
          await this.playFallbackQueue(reciterId, items, idx, seq, callbacks, offsetInsideAyah);
          return;
        }

        if (seq !== this.playSeq) return;

        const { buffer, speechStart, speechEnd } = entry;
        const tailBreath = Math.min(0.45, Math.max(0.025, item.tailPauseSec ?? 0.035));
        const endPos = Math.min(buffer.duration, speechEnd + tailBreath);
        const startPos = Math.min(Math.max(0, speechStart + offsetInsideAyah), Math.max(0, endPos - 0.2));
        const playDur = Math.max(0.2, endPos - startPos);

        const nowCtx = ctx.currentTime;
        const startAt = Math.max(nowCtx + 0.015, cursorTime);
        cursorTime = startAt + playDur;

        const source = ctx.createBufferSource();
        source.buffer = buffer;

        const gain = ctx.createGain();
        const fadeIn = 0.012;
        const fadeOut = 0.022;
        gain.gain.setValueAtTime(0.001, startAt);
        gain.gain.linearRampToValueAtTime(1, startAt + fadeIn);
        if (playDur > fadeIn + fadeOut + 0.05) {
          gain.gain.setValueAtTime(1, startAt + playDur - fadeOut);
          gain.gain.linearRampToValueAtTime(0.001, startAt + playDur);
        }

        source.connect(gain);
        gain.connect(ctx.destination);

        this.activeSources.add(source);
        source.onended = () => {
          this.activeSources.delete(source);
        };
        source.start(startAt, startPos, playDur);

        const startDelayMs = Math.max(0, (startAt - ctx.currentTime) * 1000);
        const startTimer = window.setTimeout(() => {
          if (seq !== this.playSeq) return;
          if (this.activeSession) {
            this.activeSession.currentIndex = idx;
            this.activeSession.currentSpeechStart = startPos;
            this.activeSession.currentSpeechDuration = playDur;
            this.activeSession.itemStartCtxTime = startAt;
            this.activeSession.itemStartPerfMs = performance.now();
            this.activeSession.pausedOffsetSec = 0;
          }
          callbacks?.onItemStart?.(idx);
        }, startDelayMs);
        this.timers.add(startTimer);

        const endDelayMs = Math.max(0, (startAt + playDur - ctx.currentTime) * 1000);
        const endItemTimer = window.setTimeout(() => {
          if (seq !== this.playSeq) return;
          callbacks?.onItemEnd?.(idx);
        }, endDelayMs);
        this.timers.add(endItemTimer);

        const lookaheadMs = Math.max(20, (startAt + playDur - ctx.currentTime - 0.9) * 1000);
        const nextTimer = window.setTimeout(() => {
          if (seq === this.playSeq) {
            void scheduleItem(idx + 1, 0);
          }
        }, lookaheadMs);
        this.timers.add(nextTimer);
      };

      await scheduleItem(startIndex, startOffsetSec);
      return seq === this.playSeq;
    } catch {
      if (seq !== this.playSeq) return false;
      this.usingFallbackMode = true;
      return this.playFallbackQueue(reciterId, items, startIndex, seq, callbacks, startOffsetSec);
    }
  }

  private async playFallbackQueue(
    reciterId: string,
    items: QuranQueueItem[],
    startIndex: number,
    seq: number,
    callbacks?: QuranQueueCallbacks,
    startOffsetSec: number = 0
  ): Promise<boolean> {
    if (seq !== this.playSeq) return false;
    if (startIndex >= items.length) {
      this.setStatus('idle');
      this.scheduleKeepalivePause();
      callbacks?.onQueueComplete?.();
      return true;
    }

    if (typeof window === 'undefined') return false;
    if (!this.fallbackAudio) {
      const el = new Audio();
      el.preload = 'auto';
      this.fallbackAudio = el;
    }
    const audio = this.fallbackAudio;
    this.clearFallbackListeners();

    // Prefetch next 5 ayahs into synchronous memory cache & notify UI near page end
    for (let ahead = startIndex + 1; ahead < Math.min(items.length, startIndex + 6); ahead++) {
      this.preload(reciterId, items[ahead].target);
    }
    if (startIndex >= Math.max(0, items.length - 3)) {
      callbacks?.onNearQueueEnd?.();
    }

    if (this.activeSession) {
      this.activeSession.currentIndex = startIndex;
      this.activeSession.currentSpeechStart = startOffsetSec;
      this.activeSession.itemStartPerfMs = performance.now();
    }

    const item = items[startIndex];
    const directPrimaryUrl = getAyahAudioUrl(reciterId, item.target);
    const cacheKey = `${reciterId}:${directPrimaryUrl}`;
    let primaryUrl = directPrimaryUrl;
    const fallbackUrl = getFallbackAyahAudioUrl(reciterId, item.target);

    // Synchronous cache hit avoids any `await` inside `ended` while app is backgrounded/locked
    const syncCachedBuf = this.resolvedRawCache.get(cacheKey);
    if (syncCachedBuf) {
      this.fallbackBlobUrl = URL.createObjectURL(new Blob([syncCachedBuf], { type: 'audio/mpeg' }));
      primaryUrl = this.fallbackBlobUrl;
    } else {
      try {
        const cachedOrFetched = await this.getRawAudioBuffer(reciterId, item.target);
        if (seq !== this.playSeq) return false;
        this.fallbackBlobUrl = URL.createObjectURL(new Blob([cachedOrFetched], { type: 'audio/mpeg' }));
        primaryUrl = this.fallbackBlobUrl;
      } catch {
        // Fall back to direct URL below
      }
    }

    let triedSecondary = false;

    const onEnded = () => {
      if (seq !== this.playSeq) return;
      this.clearFallbackListeners();
      callbacks?.onItemEnd?.(startIndex);
      void this.playFallbackQueue(reciterId, items, startIndex + 1, seq, callbacks, 0);
    };

    const onError = () => {
      if (seq !== this.playSeq) return;
      if (fallbackUrl && !triedSecondary) {
        triedSecondary = true;
        audio.src = fallbackUrl;
        void audio.play().catch(() => {
          if (seq === this.playSeq) {
            this.clearFallbackListeners();
            this.pauseKeepalive();
            this.setStatus('idle');
            callbacks?.onError?.();
          }
        });
        return;
      }
      this.clearFallbackListeners();
      this.pauseKeepalive();
      this.setStatus('idle');
      callbacks?.onError?.();
    };

    const onLoadedMeta = () => {
      if (startOffsetSec > 0 && isFinite(audio.duration) && startOffsetSec < audio.duration - 0.25) {
        try {
          audio.currentTime = startOffsetSec;
        } catch {
          // Ignore seek fail
        }
      }
    };

    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    audio.addEventListener('loadedmetadata', onLoadedMeta);
    this.fallbackCleanup = () => {
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      audio.removeEventListener('loadedmetadata', onLoadedMeta);
    };

    try {
      audio.pause();
      audio.src = primaryUrl;
      audio.currentTime = startOffsetSec > 0 ? startOffsetSec : 0;
      const playPromise = audio.play();
      if (seq === this.playSeq) {
        callbacks?.onItemStart?.(startIndex);
      }
      await playPromise;
      return seq === this.playSeq;
    } catch {
      if (fallbackUrl && !triedSecondary && seq === this.playSeq) {
        triedSecondary = true;
        try {
          audio.src = fallbackUrl;
          const fallbackPlayPromise = audio.play();
          if (seq === this.playSeq) callbacks?.onItemStart?.(startIndex);
          await fallbackPlayPromise;
          return seq === this.playSeq;
        } catch {
          // Fall through to error
        }
      }
      if (seq === this.playSeq) {
        this.clearFallbackListeners();
        this.pauseKeepalive();
        this.setStatus('idle');
        callbacks?.onError?.();
      }
      return false;
    }
  }

  public pause(): boolean {
    if (this.status !== 'playing' || !this.activeSession) return false;

    const session = this.activeSession;
    let offsetSec = 0;

    if (this.usingFallbackMode && this.fallbackAudio) {
      offsetSec = Math.max(0, this.fallbackAudio.currentTime - session.currentSpeechStart);
    } else if (this.ctx && session.itemStartCtxTime > 0) {
      offsetSec = Math.max(0, this.ctx.currentTime - session.itemStartCtxTime);
    } else {
      offsetSec = Math.max(0, (performance.now() - session.itemStartPerfMs) / 1000);
    }

    session.pausedOffsetSec = offsetSec;
    this.playSeq++;
    this.clearScheduledResources();
    this.pauseKeepalive();
    this.setStatus('paused');
    return true;
  }

  public async resume(): Promise<boolean> {
    if (this.status !== 'paused' || !this.activeSession) return false;
    const session = this.activeSession;
    return this.playQueue(
      session.reciterId,
      session.items,
      session.currentIndex,
      session.callbacks,
      session.pausedOffsetSec
    );
  }

  private clearFallbackListeners(): void {
    if (this.fallbackCleanup) {
      this.fallbackCleanup();
      this.fallbackCleanup = null;
    }
    if (this.fallbackBlobUrl) {
      URL.revokeObjectURL(this.fallbackBlobUrl);
      this.fallbackBlobUrl = null;
    }
  }

  private clearWebAudioOnly(): void {
    for (const timer of this.timers) {
      window.clearTimeout(timer);
    }
    this.timers.clear();

    for (const src of this.activeSources) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
    }
    this.activeSources.clear();
  }

  private clearScheduledResources(): void {
    this.clearWebAudioOnly();
    this.clearFallbackListeners();
    if (this.fallbackAudio) {
      try {
        this.fallbackAudio.pause();
        this.fallbackAudio.removeAttribute('src');
        this.fallbackAudio.load();
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  public stop(notifyExternal: boolean = true): void {
    this.playSeq++;
    this.usingFallbackMode = false;
    this.clearScheduledResources();
    this.pauseKeepalive();
    const hadSession = this.activeSession !== null || this.status !== 'idle';
    this.activeSession = null;
    this.setStatus('idle');
    if (notifyExternal && hadSession) {
      for (const listener of this.stopListeners) {
        try {
          listener();
        } catch {
          // Ignore listener error
        }
      }
    }
  }
}

export const quranAudio = new QuranAudioController();
