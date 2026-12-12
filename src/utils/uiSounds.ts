const STORAGE_SETTINGS_KEY = 'prayer_app_settings_v1';

class UiSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private roomSend: GainNode | null = null;
  private cachedEnabled: boolean | null = null;
  private beadStep = 0;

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

        // Clean warm master limiter + subtle low-shelf warmth
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-15, ctx.currentTime);
        compressor.knee.setValueAtTime(16, ctx.currentTime);
        compressor.ratio.setValueAtTime(3.0, ctx.currentTime);
        compressor.attack.setValueAtTime(0.004, ctx.currentTime);
        compressor.release.setValueAtTime(0.16, ctx.currentTime);

        const master = ctx.createGain();
        master.gain.setValueAtTime(0.88, ctx.currentTime);
        master.connect(compressor);
        compressor.connect(ctx.destination);
        this.masterGain = master;

        // Lightweight dual-tap acoustic room delay (zero heavy Convolver CPU overhead on weak devices)
        const roomSend = ctx.createGain();
        roomSend.gain.setValueAtTime(1.0, ctx.currentTime);

        const delayA = ctx.createDelay(0.25);
        delayA.delayTime.setValueAtTime(0.042, ctx.currentTime);
        const delayB = ctx.createDelay(0.25);
        delayB.delayTime.setValueAtTime(0.079, ctx.currentTime);

        const roomTone = ctx.createBiquadFilter();
        roomTone.type = 'lowpass';
        roomTone.frequency.setValueAtTime(1750, ctx.currentTime);
        roomTone.Q.setValueAtTime(0.6, ctx.currentTime);

        const feedback = ctx.createGain();
        feedback.gain.setValueAtTime(0.24, ctx.currentTime);

        const wetGain = ctx.createGain();
        wetGain.gain.setValueAtTime(0.26, ctx.currentTime);

        roomSend.connect(delayA);
        delayA.connect(roomTone);
        roomTone.connect(delayB);
        delayB.connect(feedback);
        feedback.connect(delayA);
        roomTone.connect(wetGain);
        delayB.connect(wetGain);
        wetGain.connect(master);

        this.roomSend = roomSend;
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

  private playHarmonicVoice(
    ctx: AudioContext,
    startOffset: number,
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    peakGain: number,
    options?: {
      type?: OscillatorType;
      attackSec?: number;
      cutoffStart?: number;
      cutoffEnd?: number;
      roomAmount?: number;
      detuneCents?: number;
    }
  ): void {
    const dest = this.masterGain ?? ctx.destination;
    const t0 = ctx.currentTime + startOffset;
    const attack = options?.attackSec ?? 0.008;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = options?.type ?? 'sine';
    osc.frequency.setValueAtTime(freqStart, t0);
    if (options?.detuneCents) {
      osc.detune.setValueAtTime(options.detuneCents, t0);
    }
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + durationSec * 0.72);
    }

    filter.type = 'lowpass';
    const cStart = options?.cutoffStart ?? 3400;
    const cEnd = options?.cutoffEnd ?? Math.max(420, cStart * 0.35);
    filter.frequency.setValueAtTime(cStart, t0);
    filter.frequency.exponentialRampToValueAtTime(cEnd, t0 + durationSec);
    filter.Q.setValueAtTime(0.65, t0);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    const roomAmt = options?.roomAmount ?? 0.25;
    if (this.roomSend && roomAmt > 0) {
      const wet = ctx.createGain();
      wet.gain.setValueAtTime(roomAmt, t0);
      gain.connect(wet);
      wet.connect(this.roomSend);
    }

    osc.start(t0);
    osc.stop(t0 + durationSec + 0.03);
  }

  private playStruckNote(
    ctx: AudioContext,
    startOffset: number,
    freq: number,
    durationSec: number,
    peakGain: number,
    roomAmount = 0.38
  ): void {
    // Rich warm oud / celesta blend: warm fundamental + gentle 2nd harmonic + micro chorus
    this.playHarmonicVoice(ctx, startOffset, freq, freq, durationSec, peakGain, {
      type: 'sine',
      attackSec: 0.009,
      cutoffStart: freq * 5,
      cutoffEnd: freq * 1.4,
      roomAmount,
    });
    this.playHarmonicVoice(ctx, startOffset, freq * 2, freq * 2, durationSec * 0.56, peakGain * 0.24, {
      type: 'triangle',
      attackSec: 0.006,
      cutoffStart: freq * 6,
      cutoffEnd: freq * 1.8,
      roomAmount: roomAmount * 0.7,
      detuneCents: 3,
    });
  }

  /** Tactile carved olivewood tasbih bead touch (natural hollow wood warmth, zero harsh noise) */
  public playTasbihTick(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      // Subtle pentatonic wooden grain variation across 9 beads
      const ratios = [1.0, 1.022, 0.985, 1.038, 0.992, 1.015, 0.976, 1.03, 1.005];
      const r = ratios[this.beadStep % ratios.length];
      this.beadStep++;

      // Warm hollow olivewood cavity knock
      this.playHarmonicVoice(ctx, 0, 320 * r, 165 * r, 0.042, 0.145, {
        type: 'sine',
        attackSec: 0.0025,
        cutoffStart: 1350,
        cutoffEnd: 520,
        roomAmount: 0.14,
      });
      // Soft amber-wood bead overtone click
      this.playHarmonicVoice(ctx, 0, 740 * r, 410 * r, 0.022, 0.055, {
        type: 'triangle',
        attackSec: 0.0018,
        cutoffStart: 1900,
        cutoffEnd: 700,
        roomAmount: 0.08,
      });
    } catch {
      // Ignore audio errors
    }
  }

  /** Warm Damascus singing bowl & oud harmonic chime for 33/34 Tasbih milestones */
  public playTasbihCycleChime(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      // Warm Rast/Nahawand fifth bloom (D4 + A4 + D5)
      this.playStruckNote(ctx, 0, 293.66, 0.78, 0.08, 0.44);
      this.playStruckNote(ctx, 0.065, 440.0, 0.85, 0.085, 0.5);
      this.playStruckNote(ctx, 0.135, 587.33, 0.96, 0.078, 0.56);
    } catch {
      // Ignore audio errors
    }
  }

  /** Serene acoustic progression when gaining Honor / completing a prayer */
  public playHonorGainSound(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      // Subtle low hand-drum cushion
      this.playHarmonicVoice(ctx, 0, 128, 62, 0.085, 0.11, {
        type: 'sine',
        attackSec: 0.004,
        cutoffStart: 360,
        cutoffEnd: 160,
        roomAmount: 0.12,
      });
      // Flowing warm oud-harp triad: D4 -> F#4 -> A4 -> D5
      this.playStruckNote(ctx, 0.015, 293.66, 0.45, 0.07, 0.36);
      this.playStruckNote(ctx, 0.072, 369.99, 0.52, 0.072, 0.42);
      this.playStruckNote(ctx, 0.132, 440.0, 0.58, 0.076, 0.48);
      this.playStruckNote(ctx, 0.195, 587.33, 0.74, 0.08, 0.54);
    } catch {
      // Ignore audio errors
    }
  }

  /** Celebratory harmonic chord when unlocking a new Honor Rank or Badge */
  public playHonorRankUpSound(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      this.playHarmonicVoice(ctx, 0, 110, 56, 0.12, 0.13, {
        type: 'sine',
        attackSec: 0.005,
        cutoffStart: 340,
        cutoffEnd: 140,
        roomAmount: 0.18,
      });
      this.playStruckNote(ctx, 0.02, 261.63, 0.56, 0.068, 0.42);
      this.playStruckNote(ctx, 0.08, 329.63, 0.62, 0.072, 0.46);
      this.playStruckNote(ctx, 0.145, 392.0, 0.68, 0.078, 0.5);
      this.playStruckNote(ctx, 0.215, 523.25, 0.92, 0.086, 0.6);
      this.playHarmonicVoice(ctx, 0.22, 783.99, 783.99, 0.65, 0.026, {
        type: 'sine',
        attackSec: 0.02,
        cutoffStart: 2200,
        cutoffEnd: 900,
        roomAmount: 0.55,
      });
    } catch {
      // Ignore audio errors
    }
  }

  /** Gentle mellow cello-like descent when unchecking a prayer */
  public playHonorDropSound(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      this.playHarmonicVoice(ctx, 0, 293.66, 277.18, 0.26, 0.068, {
        type: 'sine',
        attackSec: 0.012,
        cutoffStart: 880,
        cutoffEnd: 420,
        roomAmount: 0.3,
      });
      this.playHarmonicVoice(ctx, 0.095, 220.0, 196.0, 0.38, 0.072, {
        type: 'sine',
        attackSec: 0.014,
        cutoffStart: 680,
        cutoffEnd: 320,
        roomAmount: 0.34,
      });
    } catch {
      // Ignore audio errors
    }
  }

  /** Soft damped wooden lock tap when tapping a future prayer whose time has not yet arrived */
  public playLockedTap(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      this.playHarmonicVoice(ctx, 0, 165, 112, 0.055, 0.11, {
        type: 'sine',
        attackSec: 0.002,
        cutoffStart: 540,
        cutoffEnd: 240,
        roomAmount: 0.08,
      });
      this.playHarmonicVoice(ctx, 0.045, 138, 96, 0.06, 0.08, {
        type: 'sine',
        attackSec: 0.002,
        cutoffStart: 460,
        cutoffEnd: 200,
        roomAmount: 0.08,
      });
    } catch {
      // Ignore audio errors
    }
  }

  public playPrayerCheckSound(): void {
    this.playHonorGainSound();
  }

  /** Feather-soft marimba wooden UI navigation tap */
  public playSoftTap(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      this.playHarmonicVoice(ctx, 0, 420, 290, 0.024, 0.045, {
        type: 'sine',
        attackSec: 0.002,
        cutoffStart: 1200,
        cutoffEnd: 600,
        roomAmount: 0.08,
      });
    } catch {
      // Ignore audio errors
    }
  }

  /** Warm luminous harp chord upon completing a Surah or blessed Quran passage */
  public playSuccessChime(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const notes = [293.66, 440.0, 554.37, 659.25, 880.0];
      notes.forEach((freq, i) => {
        this.playStruckNote(
          ctx,
          i * 0.062,
          freq,
          0.54 + i * 0.09,
          i === notes.length - 1 ? 0.072 : 0.064,
          0.42 + i * 0.05
        );
      });
    } catch {
      // Ignore audio errors
    }
  }

  /** Special serene 5-note rising sanctuary chord for completing all 5 daily prayers or Khatmah */
  public playFullDayCelebrationSound(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      // Soft grounding resonance
      this.playHarmonicVoice(ctx, 0, 146.83, 146.83, 0.95, 0.095, {
        type: 'sine',
        attackSec: 0.02,
        cutoffStart: 420,
        cutoffEnd: 200,
        roomAmount: 0.35,
      });
      // Five luminous ascending notes symbolizing the 5 daily prayers (D4 -> F#4 -> A4 -> C#5 -> D5 + A5 shimmer)
      const notes = [293.66, 369.99, 440.0, 554.37, 587.33];
      notes.forEach((freq, i) => {
        this.playStruckNote(
          ctx,
          0.02 + i * 0.078,
          freq,
          0.72 + i * 0.11,
          i === notes.length - 1 ? 0.088 : 0.068,
          0.46 + i * 0.05
        );
      });
      this.playHarmonicVoice(ctx, 0.41, 880.0, 880.0, 0.9, 0.032, {
        type: 'sine',
        attackSec: 0.025,
        cutoffStart: 2400,
        cutoffEnd: 950,
        roomAmount: 0.62,
      });
    } catch {
      // Ignore audio errors
    }
  }

  /** Warm contemplative cadence for Quran Surah, blessed passages, and Khatmah */
  public playQuranRewardSound(isKhatmah = false): void {
    if (isKhatmah) {
      this.playFullDayCelebrationSound();
      return;
    }
    this.playSuccessChime();
  }
}

export const uiSounds = new UiSoundEngine();
