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

  private ensureAnalyser(): void {
    if (typeof window === 'undefined') return;
    const audio = this.ensureAudio();
    if (!audio || this.sourceConnected) return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = this.audioCtx ?? new AudioCtx();
      this.audioCtx = ctx;
      const source = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.82;

      source.connect(analyser);
      analyser.connect(ctx.destination);

      this.analyser = analyser;
      this.freqBuffer = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.sourceConnected = true;
    } catch {
      // Fallback gracefully if analyser cannot be attached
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
    const isPlaying = Boolean(this.audio && !this.audio.paused && !this.audio.ended);
    if (!isPlaying) {
      return { rms: 0, warmth: 0, active: false };
    }

    if (this.analyser && this.freqBuffer) {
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
      this.ensureAnalyser();
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume();
      }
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

  public async playAzan(callbacks?: PlayCallbacks): Promise<boolean> {
    const audio = this.ensureAudio();
    if (!audio) return false;

    this.stop();

    const requestedSrc = callbacks?.src || AZAN_AUDIO_URL;
    if (this.currentSrc !== requestedSrc) {
      this.currentSrc = requestedSrc;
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

    const handleAudioError = () => {
      // Automatic fallback to guaranteed local offline Azan file if external voice fails
      if (this.currentSrc !== AZAN_AUDIO_URL) {
        this.currentSrc = AZAN_AUDIO_URL;
        audio.src = AZAN_AUDIO_URL;
        audio.load();
        void audio.play().catch(() => {
          callbacks?.onAutoplayBlocked?.();
        });
      }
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
      this.ensureAnalyser();
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume();
      }
      audio.muted = false;
      audio.currentTime = 0;
      this.startFadeIn(audio, callbacks?.fadeInSeconds ?? 0);
      await audio.play();
      this.isUnlocked = true;
      return true;
    } catch {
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
  }

  public async resume(): Promise<boolean> {
    const audio = this.ensureAudio();
    if (!audio) return false;
    try {
      this.ensureAnalyser();
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume();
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
    if (this.audio) {
      try {
        this.audio.pause();
        this.audio.currentTime = 0;
        this.audio.volume = 1;
      } catch {
        // Ignore reset error
      }
    }
  }
}

export const adhanAudio = new AdhanAudioController();
