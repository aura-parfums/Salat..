const STORAGE_SETTINGS_KEY = 'prayer_app_settings_v1';

class UiSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbInput: GainNode | null = null;
  private clickNoiseBuffer: AudioBuffer | null = null;
  private cachedEnabled: boolean | null = null;
  private beadPhase = 0;

  public isEnabled(): boolean {
    if (this.cachedEnabled !== null) return this.cachedEnabled;
    try {
      const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { uiSoundsEnabled?: boolean };
        if (typeof parsed.uiSoundsEnabled === 'boolean') {
          this.cachedEnabled = parsed.uiSoundsEnabled;
          return this.cachedEnabled;
        }
      }
    } catch {
      // Ignore storage read error
    }
    this.cachedEnabled = true;
    return true;
  }

  public setEnabled(enabled: boolean): void {
    this.cachedEnabled = enabled;
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined' || !this.isEnabled()) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        const ctx = new AudioCtx();
        this.ctx = ctx;

        // Warm master chain: Compressor -> Master Gain -> Destination
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-16, ctx.currentTime);
        compressor.knee.setValueAtTime(18, ctx.currentTime);
        compressor.ratio.setValueAtTime(3.2, ctx.currentTime);
        compressor.attack.setValueAtTime(0.004, ctx.currentTime);
        compressor.release.setValueAtTime(0.18, ctx.currentTime);

        const master = ctx.createGain();
        master.gain.setValueAtTime(0.9, ctx.currentTime);
        master.connect(compressor);
        compressor.connect(ctx.destination);
        this.masterGain = master;

        // Lush short sanctuary room impulse response (~0.52s)
        const reverbLen = Math.floor(ctx.sampleRate * 0.52);
        const ir = ctx.createBuffer(2, reverbLen, ctx.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
          const data = ir.getChannelData(ch);
          let lp = 0;
          for (let i = 0; i < reverbLen; i++) {
            const env = Math.pow(1 - i / reverbLen, 2.75);
            const white = Math.random() * 2 - 1;
            // Gentle one-pole lowpass so the room tail feels velvety, never metallic hiss
            lp = lp * 0.62 + white * 0.38;
            data[i] = lp * env;
          }
        }

        const convolver = ctx.createConvolver();
        convolver.buffer = ir;

        const reverbWet = ctx.createGain();
        reverbWet.gain.setValueAtTime(0.22, ctx.currentTime);

        const reverbSend = ctx.createGain();
        reverbSend.gain.setValueAtTime(1.0, ctx.currentTime);
        reverbSend.connect(convolver);
        convolver.connect(reverbWet);
        reverbWet.connect(master);
        this.reverbInput = reverbSend;
      } catch {
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Ignore resume rejection outside user gesture
      });
    }
    return this.ctx;
  }

  private getClickNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.clickNoiseBuffer && this.clickNoiseBuffer.sampleRate === ctx.sampleRate) {
      return this.clickNoiseBuffer;
    }
    const len = Math.max(64, Math.floor(ctx.sampleRate * 0.01));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.24));
    }
    this.clickNoiseBuffer = buf;
    return buf;
  }

  private playWarmVoice(
    ctx: AudioContext,
    startOffset: number,
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    peakGain: number,
    type: OscillatorType = 'sine',
    reverbSendAmount = 0.28,
    filterCutoffHz = 3800
  ): void {
    const dest = this.masterGain ?? ctx.destination;
    const t0 = ctx.currentTime + startOffset;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(35, freqEnd), t0 + durationSec);
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterCutoffHz, t0);
    filter.Q.setValueAtTime(0.7, t0);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.007);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    if (this.reverbInput && reverbSendAmount > 0) {
      const wetTap = ctx.createGain();
      wetTap.gain.setValueAtTime(reverbSendAmount, t0);
      gain.connect(wetTap);
      wetTap.connect(this.reverbInput);
    }

    osc.start(t0);
    osc.stop(t0 + durationSec + 0.04);
  }

  /** Tactile olivewood / amber tasbih bead click with subtle natural pitch drift */
  public playTasbihTick(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      this.beadPhase = (this.beadPhase + 1) % 7;
      const microRatio = 0.97 + (this.beadPhase % 4) * 0.018;

      // Primary hollow wooden body knock
      this.playWarmVoice(ctx, 0, 395 * microRatio, 185 * microRatio, 0.036, 0.14, 'triangle', 0.12, 1600);
      // Secondary amber resonance partial
      this.playWarmVoice(ctx, 0, 910 * microRatio, 540 * microRatio, 0.022, 0.055, 'sine', 0.08, 2400);

      // Subtle dry contact transient (no harsh static)
      const dest = this.masterGain ?? ctx.destination;
      const t0 = ctx.currentTime;
      const noise = ctx.createBufferSource();
      noise.buffer = this.getClickNoiseBuffer(ctx);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2150 * microRatio, t0);
      filter.Q.setValueAtTime(3.2, t0);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.055, t0);
      nGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.011);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(dest);
      noise.start(t0);
    } catch {
      // Ignore audio errors
    }
  }

  /** Handcrafted Damascus brass singing bowl chime for 33/34 cycles & dhikr target */
  public playTasbihCycleChime(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      // Singing bowl harmonic stack (fundamental + octave + 2.756x bell overtone)
      this.playWarmVoice(ctx, 0, 528, 528, 0.72, 0.09, 'sine', 0.52, 3200);
      this.playWarmVoice(ctx, 0, 1056, 1056, 0.48, 0.032, 'sine', 0.45, 3200);
      this.playWarmVoice(ctx, 0.085, 792, 792, 0.88, 0.082, 'sine', 0.58, 3400);
      this.playWarmVoice(ctx, 0.085, 2182, 2182, 0.34, 0.012, 'triangle', 0.35, 3600);
    } catch {
      // Ignore audio errors
    }
  }

  /** Tactile Rockstar-inspired Honor Gain cue: warm velvet pulse + rising golden celesta */
  public playHonorGainSound(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      // Low sculpted velvet thump
      this.playWarmVoice(ctx, 0, 118, 56, 0.095, 0.14, 'sine', 0.12, 420);
      // Ascending warm golden celesta triad (D4 -> F#4 -> A4 -> D5)
      this.playWarmVoice(ctx, 0.018, 293.66, 293.66, 0.36, 0.065, 'triangle', 0.45, 2400);
      this.playWarmVoice(ctx, 0.072, 369.99, 369.99, 0.42, 0.068, 'sine', 0.5, 2800);
      this.playWarmVoice(ctx, 0.128, 440.0, 440.0, 0.52, 0.072, 'sine', 0.55, 3200);
      this.playWarmVoice(ctx, 0.185, 587.33, 587.33, 0.72, 0.08, 'sine', 0.65, 3600);
    } catch {
      // Ignore audio errors
    }
  }

  /** Majestic rank-up flourish when unlocking a new Honor Medallion tier */
  public playHonorRankUpSound(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      this.playWarmVoice(ctx, 0, 110, 52, 0.12, 0.16, 'sine', 0.18, 380);
      this.playWarmVoice(ctx, 0.02, 261.63, 261.63, 0.48, 0.06, 'triangle', 0.48, 2400);
      this.playWarmVoice(ctx, 0.08, 329.63, 329.63, 0.52, 0.065, 'sine', 0.52, 2800);
      this.playWarmVoice(ctx, 0.14, 392.0, 392.0, 0.58, 0.07, 'sine', 0.58, 3200);
      this.playWarmVoice(ctx, 0.21, 523.25, 523.25, 0.78, 0.082, 'sine', 0.65, 3600);
      this.playWarmVoice(ctx, 0.21, 1046.5, 1046.5, 0.46, 0.022, 'sine', 0.6, 3600);
    } catch {
      // Ignore audio errors
    }
  }

  /** Calm shadowed violet descent cue when unchecking a prayer */
  public playHonorDropSound(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      this.playWarmVoice(ctx, 0, 349.23, 329.63, 0.24, 0.065, 'triangle', 0.35, 900);
      this.playWarmVoice(ctx, 0.095, 246.94, 220.0, 0.38, 0.07, 'sine', 0.42, 760);
    } catch {
      // Ignore audio errors
    }
  }

  /** Serene velvet chime when checking off a prayer */
  public playPrayerCheckSound(): void {
    this.playHonorGainSound();
  }

  /** Whisper-clean organic wooden UI tap */
  public playSoftTap(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      this.playWarmVoice(ctx, 0, 310, 150, 0.018, 0.05, 'triangle', 0.08, 1200);
    } catch {
      // Ignore audio errors
    }
  }

  /** Uplifting warm harp arpeggio for completing all 5 prayers, Surah, or download */
  public playSuccessChime(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      this.playWarmVoice(ctx, 0, 293.66, 293.66, 0.46, 0.06, 'triangle', 0.45, 2400);
      this.playWarmVoice(ctx, 0.06, 440.0, 440.0, 0.5, 0.065, 'sine', 0.5, 2800);
      this.playWarmVoice(ctx, 0.12, 554.37, 554.37, 0.56, 0.07, 'sine', 0.55, 3200);
      this.playWarmVoice(ctx, 0.18, 659.25, 659.25, 0.64, 0.072, 'sine', 0.6, 3600);
      this.playWarmVoice(ctx, 0.25, 880.0, 880.0, 0.85, 0.065, 'sine', 0.68, 3800);
    } catch {
      // Ignore audio errors
    }
  }
}

export const uiSounds = new UiSoundEngine();
