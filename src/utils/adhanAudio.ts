export const AZAN_AUDIO_URL = '/assets/aistudio/Azan_71f50da5.mp3';

interface PlayCallbacks {
  src?: string;
  fadeInSeconds?: number;
  onEnded?: () => void;
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  onAutoplayBlocked?: () => void;
}

export interface VoiceTelemetry {
  rms: number;
  warmth: number;
  active: boolean;
}

class AdhanAudioController {
  private audio: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBuffer: Uint8Array<ArrayBuffer> | null = null;
  private sourceConnected = false;
  private isUnlocked = false;
  private activeCleanup: (() => void) | null = null;
  private fadeIntervalId: number | null = null;
  private currentSrc: string = AZAN_AUDIO_URL;

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.audio) {
      const el = new Audio(AZAN_AUDIO_URL);
      el.preload = 'auto';
      el.loop = false;
      this.audio = el;
    }
    return this.audio;
  }

  private fallbackAudio: HTMLAudioElement | null = null;

  private ensureAnalyser(): boolean {
    if (typeof window === 'undefined') return false;
    const audio = this.ensureAudio();
    if (!audio) return false;
    if (this.sourceConnected) {
      return this.audioCtx?.state === 'running';
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      const ctx = this.audioCtx ?? new AudioCtx();
      this.audioCtx = ctx;
      // Only attach MediaElementSource when AudioContext is actively running so a suspended context never mutes playback
      if (ctx.state !== 'running') {
        return false;
      }
      const source = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.82;

      source.connect(analyser);
      analyser.connect(ctx.destination);

      this.analyser = analyser;
      this.freqBuffer = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.sourceConnected = true;
      return true;
    } catch {
      return false;
    }
  }

  private clearFadeRamp(): void {
    if (this.fadeIntervalId !== null) {
      window.clearInterval(this.fadeIntervalId);
      this.fadeIntervalId = null;
    }
  }

  private startFadeIn(audio: HTMLAudioElement, durationSec: number): void {
    this.clearFadeRamp();
    if (durationSec <= 0) {
      audio.volume = 1;
      return;
    }
    const startVol = 0.1;
    const targetVol = 1.0;
    const startMs = performance.now();
    const totalMs = durationSec * 1000;
    audio.volume = startVol;

    this.fadeIntervalId = window.setInterval(() => {
      const elapsed = performance.now() - startMs;
      const t = Math.min(1, elapsed / totalMs);
      // Smooth ease-in-out curve
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      audio.volume = Math.min(1, startVol + (targetVol - startVol) * eased);
      if (t >= 1) {
        this.clearFadeRamp();
      }
    }, 100);
  }

  public getVoiceTelemetry(): VoiceTelemetry {
    const activeEl =
      this.fallbackAudio && !this.fallbackAudio.paused && !this.fallbackAudio.ended
        ? this.fallbackAudio
        : this.audio;
    const isPlaying = Boolean(activeEl && !activeEl.paused && !activeEl.ended);
    if (!isPlaying) {
      return { rms: 0, warmth: 0, active: false };
    }

    if (this.analyser && this.freqBuffer && activeEl === this.audio && this.audioCtx?.state === 'running') {
      this.analyser.getByteFrequencyData(this.freqBuffer);
      const len = this.freqBuffer.length;
      let total = 0;
      let lowMid = 0;
      const lowMidEnd = Math.max(4, Math.floor(len * 0.35));

      for (let i = 0; i < len; i++) {
        const v = this.freqBuffer[i] / 255;
        total += v * v;
        if (i < lowMidEnd) {
          lowMid += v;
        }
      }

      const rms = Math.min(1, Math.sqrt(total / len) * 2.1);
      const warmth = Math.min(1, (lowMid / lowMidEnd) * 1.6);
      return { rms, warmth, active: true };
    }

    const t = performance.now() / 1000;
    const envelope = 0.35 + 0.25 * Math.sin(t * 2.1) + 0.12 * Math.sin(t * 5.3);
    return { rms: envelope, warmth: envelope * 0.9, active: true };
  }

  public async unlock(): Promise<boolean> {
    const audio = this.ensureAudio();
    if (!audio) return false;
    if (this.isUnlocked || (!audio.paused && !audio.ended)) {
      this.isUnlocked = true;
      return true;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.audioCtx = this.audioCtx ?? new AudioCtx();
        if (this.audioCtx.state === 'suspended') {
          await this.audioCtx.resume().catch(() => {});
        }
      }
      this.ensureAnalyser();
      const prevMuted = audio.muted;
      audio.muted = true;
      await audio.play();
      audio.pause();
      audio.currentTime = 0;
      audio.muted = prevMuted;
      this.isUnlocked = true;
      return true;
    } catch {
      return false;
    }
  }

  public getIsUnlocked(): boolean {
    return this.isUnlocked;
  }

  private getActivePlayableAudio(): HTMLAudioElement | null {
    const primary = this.ensureAudio();
    if (!primary) return null;
    // If primary is wired into AudioContext and AudioContext is stuck suspended, use a clean un-routed element
    if (this.sourceConnected && this.audioCtx && this.audioCtx.state !== 'running') {
      if (!this.fallbackAudio) {
        const alt = new Audio(AZAN_AUDIO_URL);
        alt.preload = 'auto';
        alt.loop = false;
        this.fallbackAudio = alt;
      }
      return this.fallbackAudio;
    }
    return primary;
  }

  public async playAzan(callbacks?: PlayCallbacks): Promise<boolean> {
    if (typeof window === 'undefined') return false;

    this.stop();

    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume().catch(() => {});
    }
    this.ensureAnalyser();

    const audio = this.getActivePlayableAudio();
    if (!audio) return false;

    const requestedSrc = callbacks?.src || AZAN_AUDIO_URL;
    if (audio === this.fallbackAudio || this.currentSrc !== requestedSrc) {
      if (audio === this.audio) this.currentSrc = requestedSrc;
      audio.src = requestedSrc;
      audio.load();
    }

    const handleEnded = () => {
      this.clearFadeRamp();
      this.cleanupListeners();
      callbacks?.onEnded?.();
    };

    const handleTimeUpdate = () => {
      const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
      callbacks?.onTimeUpdate?.(audio.currentTime, duration);
    };

    let retriedOffline = false;
    const tryOfflineFallback = async (): Promise<boolean> => {
      if (retriedOffline || requestedSrc === AZAN_AUDIO_URL) return false;
      retriedOffline = true;
      try {
        if (audio === this.audio) this.currentSrc = AZAN_AUDIO_URL;
        audio.src = AZAN_AUDIO_URL;
        audio.load();
        audio.muted = false;
        audio.currentTime = 0;
        this.startFadeIn(audio, callbacks?.fadeInSeconds ?? 0);
        await audio.play();
        this.isUnlocked = true;
        return true;
      } catch {
        return false;
      }
    };

    const handleAudioError = () => {
      void tryOfflineFallback().then((ok) => {
        if (!ok) {
          this.clearFadeRamp();
          callbacks?.onAutoplayBlocked?.();
        }
      });
    };

    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('error', handleAudioError);

    this.activeCleanup = () => {
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('error', handleAudioError);
    };

    try {
      audio.muted = false;
      audio.currentTime = 0;
      this.startFadeIn(audio, callbacks?.fadeInSeconds ?? 0);
      await audio.play();
      this.isUnlocked = true;
      return true;
    } catch {
      const fallbackOk = await tryOfflineFallback();
      if (fallbackOk) return true;
      this.clearFadeRamp();
      this.cleanupListeners();
      callbacks?.onAutoplayBlocked?.();
      return false;
    }
  }

  public pause(): void {
    this.clearFadeRamp();
    if (this.audio && !this.audio.paused) {
      this.audio.pause();
    }
    if (this.fallbackAudio && !this.fallbackAudio.paused) {
      this.fallbackAudio.pause();
    }
  }

  public async resume(): Promise<boolean> {
    const audio = this.getActivePlayableAudio();
    if (!audio) return false;
    try {
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume().catch(() => {});
      }
      audio.muted = false;
      await audio.play();
      this.isUnlocked = true;
      return true;
    } catch {
      return false;
    }
  }

  private cleanupListeners(): void {
    if (this.activeCleanup) {
      this.activeCleanup();
      this.activeCleanup = null;
    }
  }

  public stop(): void {
    this.clearFadeRamp();
    this.cleanupListeners();
    for (const el of [this.audio, this.fallbackAudio]) {
      if (!el) continue;
      try {
        el.pause();
        el.currentTime = 0;
        el.volume = 1;
      } catch {
        // Ignore reset error
      }
    }
  }
}

export const adhanAudio = new AdhanAudioController();
