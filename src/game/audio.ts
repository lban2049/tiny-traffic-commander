/**
 * 100% procedural Web Audio API cozy sound synthesizer.
 * Zero external audio files; gracefully unlocks on first user gesture.
 */
class CozyAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state === 'suspended') return null;
    return this.ctx;
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.015, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playGateToggle(isGreen: boolean): void {
    const jitter = 0.96 + Math.random() * 0.08;
    if (isGreen) {
      this.playTone(440 * jitter, 660 * jitter, 0.09, 'triangle', 0.14);
      this.playTone(660 * jitter, 880 * jitter, 0.08, 'sine', 0.09, 0.045);
    } else {
      this.playTone(520 * jitter, 340 * jitter, 0.1, 'triangle', 0.14);
    }
  }

  public playCarCleared(combo: number): void {
    // Cheerful pentatonic marimba/bell scale rising with combo
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
    const idx = Math.min(scale.length - 1, Math.max(0, combo - 1));
    const base = scale[idx] * (0.98 + Math.random() * 0.04);
    this.playTone(base, base * 1.01, 0.18, 'sine', 0.1);
    this.playTone(base * 1.5, base * 1.5, 0.12, 'triangle', 0.045, 0.03);
  }

  public playCarBoost(): void {
    this.playTone(420, 740, 0.12, 'sine', 0.11);
    this.playTone(620, 960, 0.11, 'triangle', 0.08, 0.05);
  }

  public playHonk(): void {
    const base = 360 + Math.random() * 80;
    this.playTone(base, base * 0.98, 0.09, 'sawtooth', 0.045);
    this.playTone(base * 1.25, base * 1.24, 0.11, 'sawtooth', 0.04, 0.11);
  }

  public playAmbulanceSiren(): void {
    this.playTone(680, 920, 0.16, 'sine', 0.08, 0);
    this.playTone(920, 680, 0.16, 'sine', 0.08, 0.17);
  }

  public playBonk(): void {
    this.playTone(210, 82, 0.22, 'sawtooth', 0.14);
    this.playTone(165, 65, 0.25, 'triangle', 0.16, 0.03);
    this.playTone(540, 320, 0.14, 'sine', 0.07, 0.06);
  }

  public playPedestrianSafe(): void {
    this.playTone(659.25, 659.25, 0.11, 'sine', 0.08);
    this.playTone(880.0, 880.0, 0.15, 'triangle', 0.08, 0.06);
  }

  public playPedestrianAlert(): void {
    this.playTone(1180, 1460, 0.09, 'sine', 0.07);
    this.playTone(1460, 1260, 0.1, 'sine', 0.06, 0.09);
  }

  public playPedestrianBonk(): void {
    this.playTone(1240, 720, 0.14, 'triangle', 0.12);
    this.playTone(240, 95, 0.22, 'sawtooth', 0.13, 0.04);
    this.playTone(620, 380, 0.14, 'sine', 0.09, 0.09);
  }

  public playTimeout(): void {
    this.playTone(320, 220, 0.18, 'triangle', 0.12);
    this.playTone(240, 170, 0.22, 'triangle', 0.12, 0.14);
  }

  public playTramBell(): void {
    // Classic brass streetcar double ding-ding!
    for (let i = 0; i < 2; i++) {
      const d = i * 0.22;
      this.playTone(1318.5, 1318.5, 0.24, 'sine', 0.11, d);
      this.playTone(2637.0, 2620.0, 0.18, 'triangle', 0.055, d);
    }
  }

  public playWhistle(): void {
    // Crisp traffic officer whistle chirp
    this.playTone(2480, 2760, 0.11, 'sine', 0.085, 0);
    this.playTone(2720, 2560, 0.09, 'sine', 0.075, 0.09);
  }

  public playRepair(): void {
    // Cheerful mechanical wrench click + bright success chime
    this.playTone(340, 520, 0.07, 'triangle', 0.11, 0);
    this.playTone(659.25, 880, 0.12, 'sine', 0.11, 0.07);
    this.playTone(1046.5, 1046.5, 0.16, 'triangle', 0.09, 0.14);
  }

  public playGreenWave(): void {
    // Sparkling emerald chord for multi-intersection green wave!
    this.playTone(659.25, 659.25, 0.18, 'sine', 0.09, 0);
    this.playTone(783.99, 783.99, 0.18, 'sine', 0.09, 0.05);
    this.playTone(1046.5, 1046.5, 0.22, 'triangle', 0.1, 0.1);
  }

  public playWaveFanfare(): void {
    this.playTone(440, 440, 0.12, 'triangle', 0.08, 0);
    this.playTone(554.37, 554.37, 0.12, 'triangle', 0.08, 0.08);
    this.playTone(659.25, 659.25, 0.2, 'sine', 0.09, 0.16);
  }

  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, n, 0.26, 'triangle', 0.13, i * 0.09);
      this.playTone(n * 0.5, n * 0.5, 0.28, 'sine', 0.07, i * 0.09);
    });
  }

  public playGameOver(): void {
    const notes = [392.0, 349.23, 311.13, 261.63];
    notes.forEach((n, i) => {
      this.playTone(n, n * 0.96, 0.24, 'triangle', 0.11, i * 0.13);
    });
  }
}

export const cozyAudio = new CozyAudioEngine();
