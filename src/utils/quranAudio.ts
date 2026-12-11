import { AyahAudioTarget, getAyahAudioUrl, getFallbackAyahAudioUrl } from './quranApi';
import { getOfflineAudioAyah } from './quranAudioOfflineDb';

export interface QuranQueueItem {
  target: AyahAudioTarget;
  /** Natural breath pause after Ayah end: e.g. 0.03s continuous, 0.25s at Surah end / Waqf */
  tailPauseSec?: number;
}

interface QuranQueueCallbacks {
  onItemStart?: (index: number) => void;
  onItemEnd?: (index: number) => void;
  onNearQueueEnd?: () => void;
  onQueueComplete?: () => void;
  onError?: () => void;
}

interface DecodedEntry {
  buffer: AudioBuffer;
  speechStart: number;
  speechEnd: number;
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
  const step = 64; // ~1.4ms precision, ultra-fast scan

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
  private decodedCache = new Map<string, Promise<DecodedEntry>>();
  private activeSources = new Set<AudioBufferSourceNode>();
  private timers = new Set<number>();
  private fallbackAudio: HTMLAudioElement | null = null;
  private fallbackCleanup: (() => void) | null = null;
  private fallbackBlobUrl: string | null = null;
  private playSeq = 0;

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
      let arrayBuf: ArrayBuffer | null = null;

      if (typeof target !== 'number' && target.surahNumber && target.numberInSurah) {
        const offlineBuf = await getOfflineAudioAyah(
          reciterId,
          target.surahNumber,
          target.numberInSurah
        );
        if (offlineBuf) {
          arrayBuf = offlineBuf.slice(0);
        }
      }

      if (!arrayBuf) {
        const res = await fetch(url, { mode: 'cors' });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        arrayBuf = await res.arrayBuffer();
      }

      const buffer = await ctx.decodeAudioData(arrayBuf);
      const { speechStart, speechEnd } = analyzeSpeechBounds(buffer);
      return { buffer, speechStart, speechEnd };
    })();

    // Evict oldest cache entries cleanly if cache grows beyond 36 Ayahs
    if (this.decodedCache.size >= 36) {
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
    const ctx = this.ensureContext();
    if (!ctx) return;
    void this.getDecodedEntry(reciterId, target, ctx).catch(() => {
      // Silent background prefetch
    });
  }

  /**
   * Plays an entire list of Ayahs starting at `startIndex` using Web Audio
   * sample-accurate lookahead scheduling & silence trimming so verses flow
   * continuously without gaps, pausing gently only at true stops.
   */
  public async playQueue(
    reciterId: string,
    items: QuranQueueItem[],
    startIndex: number,
    callbacks?: QuranQueueCallbacks
  ): Promise<boolean> {
    if (startIndex < 0 || startIndex >= items.length) {
      callbacks?.onQueueComplete?.();
      return true;
    }

    const seq = ++this.playSeq;
    this.clearScheduledResources();

    const ctx = this.ensureContext();
    if (!ctx) {
      return this.playFallbackQueue(reciterId, items, startIndex, seq, callbacks);
    }

    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (seq !== this.playSeq) return false;

      // Immediately prefetch first 3 Ayahs in parallel
      for (let k = startIndex; k < Math.min(items.length, startIndex + 3); k++) {
        this.preload(reciterId, items[k].target);
      }

      let cursorTime = ctx.currentTime + 0.03;
      let triggeredNearEnd = false;

      const scheduleItem = async (idx: number): Promise<void> => {
        if (seq !== this.playSeq) return;
        if (idx >= items.length) {
          const msLeft = Math.max(0, (cursorTime - ctx.currentTime) * 1000);
          const endTimer = window.setTimeout(() => {
            if (seq === this.playSeq) {
              callbacks?.onQueueComplete?.();
            }
          }, msLeft);
          this.timers.add(endTimer);
          return;
        }

        // Prefetch up to 3 Ayahs ahead + notify UI near page end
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
          // Fallback to HTMLAudioElement chain if Web Audio fetch/decode fails
          await this.playFallbackQueue(reciterId, items, idx, seq, callbacks);
          return;
        }

        if (seq !== this.playSeq) return;

        const { buffer, speechStart, speechEnd } = entry;
        const tailBreath = Math.min(0.45, Math.max(0.025, item.tailPauseSec ?? 0.035));
        const endPos = Math.min(buffer.duration, speechEnd + tailBreath);
        const playDur = Math.max(0.2, endPos - speechStart);

        const nowCtx = ctx.currentTime;
        const startAt = Math.max(nowCtx + 0.015, cursorTime);
        cursorTime = startAt + playDur;

        const source = ctx.createBufferSource();
        source.buffer = buffer;

        // Micro fade-in/fade-out prevents clicks at tight joins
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
        source.start(startAt, speechStart, playDur);

        // Sync UI highlight & scroll accurately to the exact moment this Ayah starts sounding
        const startDelayMs = Math.max(0, (startAt - ctx.currentTime) * 1000);
        const startTimer = window.setTimeout(() => {
          if (seq !== this.playSeq) return;
          callbacks?.onItemStart?.(idx);
        }, startDelayMs);
        this.timers.add(startTimer);

        // Fire item-end callback & wait to schedule well ahead of completion
        const endDelayMs = Math.max(0, (startAt + playDur - ctx.currentTime) * 1000);
        const endItemTimer = window.setTimeout(() => {
          if (seq !== this.playSeq) return;
          callbacks?.onItemEnd?.(idx);
        }, endDelayMs);
        this.timers.add(endItemTimer);

        // Schedule next Ayah early (~900ms before this one finishes) so hardware timeline never runs dry
        const lookaheadMs = Math.max(20, (startAt + playDur - ctx.currentTime - 0.9) * 1000);
        const nextTimer = window.setTimeout(() => {
          if (seq === this.playSeq) {
            void scheduleItem(idx + 1);
          }
        }, lookaheadMs);
        this.timers.add(nextTimer);
      };

      await scheduleItem(startIndex);
      return seq === this.playSeq;
    } catch {
      if (seq !== this.playSeq) return false;
      return this.playFallbackQueue(reciterId, items, startIndex, seq, callbacks);
    }
  }

  private async playFallbackQueue(
    reciterId: string,
    items: QuranQueueItem[],
    startIndex: number,
    seq: number,
    callbacks?: QuranQueueCallbacks
  ): Promise<boolean> {
    if (seq !== this.playSeq) return false;
    if (startIndex >= items.length) {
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

    const item = items[startIndex];
    let primaryUrl = getAyahAudioUrl(reciterId, item.target);
    const fallbackUrl = getFallbackAyahAudioUrl(reciterId, item.target);

    if (typeof item.target !== 'number' && item.target.surahNumber && item.target.numberInSurah) {
      try {
        const offlineBuf = await getOfflineAudioAyah(
          reciterId,
          item.target.surahNumber,
          item.target.numberInSurah
        );
        if (seq !== this.playSeq) return false;
        if (offlineBuf) {
          this.fallbackBlobUrl = URL.createObjectURL(new Blob([offlineBuf], { type: 'audio/mpeg' }));
          primaryUrl = this.fallbackBlobUrl;
        }
      } catch {
        // Fall back to network URLs cleanly
      }
    }

    let triedSecondary = false;

    const onEnded = () => {
      if (seq !== this.playSeq) return;
      this.clearFallbackListeners();
      callbacks?.onItemEnd?.(startIndex);
      void this.playFallbackQueue(reciterId, items, startIndex + 1, seq, callbacks);
    };

    const onError = () => {
      if (seq !== this.playSeq) return;
      if (fallbackUrl && !triedSecondary) {
        triedSecondary = true;
        audio.src = fallbackUrl;
        void audio.play().catch(() => {
          if (seq === this.playSeq) {
            this.clearFallbackListeners();
            callbacks?.onError?.();
          }
        });
        return;
      }
      this.clearFallbackListeners();
      callbacks?.onError?.();
    };

    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    this.fallbackCleanup = () => {
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };

    try {
      audio.pause();
      audio.src = primaryUrl;
      audio.currentTime = 0;
      await audio.play();
      if (seq === this.playSeq) {
        callbacks?.onItemStart?.(startIndex);
      }
      return seq === this.playSeq;
    } catch {
      if (fallbackUrl && !triedSecondary && seq === this.playSeq) {
        triedSecondary = true;
        try {
          audio.src = fallbackUrl;
          await audio.play();
          if (seq === this.playSeq) callbacks?.onItemStart?.(startIndex);
          return seq === this.playSeq;
        } catch {
          // Fall through to error
        }
      }
      if (seq === this.playSeq) {
        this.clearFallbackListeners();
        callbacks?.onError?.();
      }
      return false;
    }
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

  private clearScheduledResources(): void {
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

  public stop(): void {
    this.playSeq++;
    this.clearScheduledResources();
  }
}

export const quranAudio = new QuranAudioController();
