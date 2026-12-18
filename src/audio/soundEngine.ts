const VOLUME_STORAGE_KEY = 'ar_laser_war_sound_volume_v1';
const MUTED_STORAGE_KEY = 'ar_laser_war_sound_muted_v1';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private volume = 0.78;
  private noiseBuffer: AudioBuffer | null = null;
  private saturationCurve: Float32Array<ArrayBuffer> | null = null;
  private activeLaserVoices = 0;
  private readonly maxLaserVoices = 8;
  private listenersBound = false;

  constructor() {
    try {
      const savedVol = localStorage.getItem(VOLUME_STORAGE_KEY);
      if (savedVol !== null) {
        const parsed = parseFloat(savedVol);
        if (Number.isFinite(parsed)) {
          this.volume = Math.max(0, Math.min(1, parsed));
        }
      }
      const savedMuted = localStorage.getItem(MUTED_STORAGE_KEY);
      if (savedMuted === 'true') {
        this.muted = true;
      }
    } catch {
      // Ignore storage access failures in restricted WebViews
    }
    this.bindMobileAutoResume();
  }

  private bindMobileAutoResume(): void {
    if (this.listenersBound || typeof window === 'undefined') return;
    this.listenersBound = true;

    const resumeHandler = () => {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    };

    window.addEventListener('pointerdown', () => this.unlock(), { passive: true });
    window.addEventListener('touchstart', () => this.unlock(), { passive: true });
    window.addEventListener('keydown', () => this.unlock(), { passive: true });
    window.addEventListener('focus', resumeHandler);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        resumeHandler();
      }
    });
  }

  private getEffectiveGain(): number {
    return this.muted ? 0 : this.volume * 0.62;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getVolume(): number {
    return this.volume;
  }

  public setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.volume = clamped;
    try {
      localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
    } catch {
      // ignore storage quota
    }
    if (clamped > 0 && this.muted) {
      this.setMuted(false);
      return;
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.getEffectiveGain(),
        this.ctx.currentTime,
        0.015
      );
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      localStorage.setItem(MUTED_STORAGE_KEY, muted ? 'true' : 'false');
    } catch {
      // ignore storage quota
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.getEffectiveGain(),
        this.ctx.currentTime,
        0.015
      );
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx({ latencyHint: 'interactive' });

      // Master compressor keeps rapid laser fire punchy without clipping mobile speakers
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(12, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.002, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.14, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.getEffectiveGain();

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.saturationCurve = this.createSaturationCurve();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.0;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createSaturationCurve(): Float32Array<ArrayBuffer> {
    const samples = 256;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    const drive = 3.2;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
    }
    return curve;
  }

  private ensureReady(): { ctx: AudioContext; out: AudioNode } | null {
    if (this.muted || this.volume <= 0.001) return null;
    if (!this.ctx || !this.compressor || !this.masterGain) {
      this.unlock();
    }
    if (!this.ctx || !this.compressor || !this.masterGain) {
      return null;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return { ctx: this.ctx, out: this.compressor };
  }

  /**
   * Powerful, sharp, punchy futuristic laser blaster shot:
   * - Instant micro energy-charge ignition (0-20ms)
   * - High-energy plasma crack & harmonic shimmer transient
   * - Saturated dual-oscillator sweeping laser blast body
   * - Sub-bass recoil punch synced to gun kickback
   */
  public playLaserFire(): void {
    const audio = this.ensureReady();
    if (!audio) return;
    if (this.activeLaserVoices >= this.maxLaserVoices) return;

    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const pitchVar = 0.97 + Math.random() * 0.06;

    this.activeLaserVoices++;

    // Per-shot bus for crisp shaping
    const voiceBus = ctx.createGain();
    voiceBus.gain.setValueAtTime(0.88, now);
    voiceBus.connect(out);

    // 1. Subtle sci-fi energy ignition sweep (0ms -> 22ms, instant response)
    const chargeOsc = ctx.createOscillator();
    const chargeGain = ctx.createGain();
    chargeOsc.type = 'triangle';
    chargeOsc.frequency.setValueAtTime(980 * pitchVar, now);
    chargeOsc.frequency.exponentialRampToValueAtTime(3100 * pitchVar, now + 0.02);
    chargeGain.gain.setValueAtTime(0.001, now);
    chargeGain.gain.linearRampToValueAtTime(0.24, now + 0.006);
    chargeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.026);
    chargeOsc.connect(chargeGain);
    chargeGain.connect(voiceBus);
    chargeOsc.start(now);
    chargeOsc.stop(now + 0.03);

    // 2. Crisp plasma snap / energy crack transient
    if (this.noiseBuffer) {
      const snapSrc = ctx.createBufferSource();
      snapSrc.buffer = this.noiseBuffer;

      const snapFilter = ctx.createBiquadFilter();
      snapFilter.type = 'bandpass';
      snapFilter.frequency.setValueAtTime(3600, now);
      snapFilter.frequency.exponentialRampToValueAtTime(820, now + 0.042);
      snapFilter.Q.value = 1.35;

      const snapGain = ctx.createGain();
      snapGain.gain.setValueAtTime(0.42, now);
      snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);

      snapSrc.connect(snapFilter);
      snapFilter.connect(snapGain);
      snapGain.connect(voiceBus);
      snapSrc.start(now);
      snapSrc.stop(now + 0.055);
    }

    // 3. Saturated dual-oscillator sweeping plasma laser blast
    const bodyOsc1 = ctx.createOscillator();
    const bodyOsc2 = ctx.createOscillator();
    bodyOsc1.type = 'sawtooth';
    bodyOsc2.type = 'triangle';

    bodyOsc1.frequency.setValueAtTime(1480 * pitchVar, now + 0.006);
    bodyOsc1.frequency.exponentialRampToValueAtTime(142 * pitchVar, now + 0.175);

    bodyOsc2.frequency.setValueAtTime(740 * pitchVar, now + 0.006);
    bodyOsc2.frequency.exponentialRampToValueAtTime(92 * pitchVar, now + 0.175);

    // Subtle FM bite during the initial 35ms transient
    const fmMod = ctx.createOscillator();
    const fmGain = ctx.createGain();
    fmMod.type = 'sine';
    fmMod.frequency.setValueAtTime(460 * pitchVar, now);
    fmGain.gain.setValueAtTime(520, now);
    fmGain.gain.exponentialRampToValueAtTime(8, now + 0.045);
    fmMod.connect(fmGain);
    fmGain.connect(bodyOsc1.frequency);

    const bodyFilter = ctx.createBiquadFilter();
    bodyFilter.type = 'lowpass';
    bodyFilter.frequency.setValueAtTime(4600, now);
    bodyFilter.frequency.exponentialRampToValueAtTime(360, now + 0.175);
    bodyFilter.Q.value = 3.2;

    const shaper = ctx.createWaveShaper();
    if (this.saturationCurve) {
      shaper.curve = this.saturationCurve;
      shaper.oversample = 'none';
    }

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(0.36, now + 0.009);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.185);

    bodyOsc1.connect(bodyFilter);
    bodyOsc2.connect(bodyFilter);
    bodyFilter.connect(shaper);
    shaper.connect(bodyGain);
    bodyGain.connect(voiceBus);

    bodyOsc1.start(now);
    bodyOsc2.start(now);
    fmMod.start(now);
    bodyOsc1.stop(now + 0.195);
    bodyOsc2.stop(now + 0.195);
    fmMod.stop(now + 0.05);

    // 4. Punchy sub-bass recoil thump
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(205, now);
    subOsc.frequency.exponentialRampToValueAtTime(44, now + 0.105);

    subGain.gain.setValueAtTime(0.46, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.115);

    subOsc.connect(subGain);
    subGain.connect(voiceBus);
    subOsc.start(now);
    subOsc.stop(now + 0.12);

    bodyOsc1.onended = () => {
      this.activeLaserVoices = Math.max(0, this.activeLaserVoices - 1);
      try {
        voiceBus.disconnect();
      } catch {
        // already disconnected
      }
    };
  }

  /**
   * Distinct dry mechanical empty-magazine click + depleted power-cell chirp
   */
  public playEmptyClick(): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // Metallic trigger click
    const click1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    click1.type = 'square';
    click1.frequency.setValueAtTime(780, now);
    click1.frequency.exponentialRampToValueAtTime(220, now + 0.024);
    gain1.gain.setValueAtTime(0.22, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
    click1.connect(gain1);
    gain1.connect(out);
    click1.start(now);
    click1.stop(now + 0.032);

    // Secondary dry bolt-stop clack
    const click2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    click2.type = 'triangle';
    click2.frequency.setValueAtTime(510, now + 0.032);
    click2.frequency.exponentialRampToValueAtTime(145, now + 0.062);
    gain2.gain.setValueAtTime(0.24, now + 0.032);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.068);
    click2.connect(gain2);
    gain2.connect(out);
    click2.start(now + 0.032);
    click2.stop(now + 0.072);

    if (this.noiseBuffer) {
      const tick = ctx.createBufferSource();
      tick.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 1800;
      const tGain = ctx.createGain();
      tGain.gain.setValueAtTime(0.18, now);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
      tick.connect(filter);
      filter.connect(tGain);
      tGain.connect(out);
      tick.start(now);
      tick.stop(now + 0.03);
    }
  }

  /**
   * Multi-stage sci-fi energy cell reload synced to the 0.95s blaster reload animation:
   * 1) Cell release clack + pneumatic vent
   * 2) Fresh cell lock-in snap
   * 3) Rising twin-oscillator plasma capacitor recharge
   * 4) Armed confirmation chime
   */
  public playReload(): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // 1. Eject latch clack + short pneumatic hiss
    const eject = ctx.createOscillator();
    const ejectGain = ctx.createGain();
    eject.type = 'square';
    eject.frequency.setValueAtTime(420, now);
    eject.frequency.exponentialRampToValueAtTime(190, now + 0.06);
    ejectGain.gain.setValueAtTime(0.18, now);
    ejectGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    eject.connect(ejectGain);
    ejectGain.connect(out);
    eject.start(now);
    eject.stop(now + 0.075);

    if (this.noiseBuffer) {
      const vent = ctx.createBufferSource();
      vent.buffer = this.noiseBuffer;
      const vFilter = ctx.createBiquadFilter();
      vFilter.type = 'bandpass';
      vFilter.frequency.setValueAtTime(2400, now + 0.02);
      vFilter.frequency.exponentialRampToValueAtTime(1100, now + 0.14);
      vFilter.Q.value = 1.6;
      const vGain = ctx.createGain();
      vGain.gain.setValueAtTime(0.14, now + 0.02);
      vGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      vent.connect(vFilter);
      vFilter.connect(vGain);
      vGain.connect(out);
      vent.start(now + 0.02);
      vent.stop(now + 0.16);
    }

    // 2. Fresh cell slide-lock snap (at 0.20s)
    const lock = ctx.createOscillator();
    const lockGain = ctx.createGain();
    lock.type = 'triangle';
    lock.frequency.setValueAtTime(260, now + 0.2);
    lock.frequency.exponentialRampToValueAtTime(640, now + 0.26);
    lockGain.gain.setValueAtTime(0.24, now + 0.2);
    lockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    lock.connect(lockGain);
    lockGain.connect(out);
    lock.start(now + 0.2);
    lock.stop(now + 0.29);

    // 3. Capacitor recharge turbine whine (0.30s -> 0.84s)
    const charge = ctx.createOscillator();
    const chargeHarm = ctx.createOscillator();
    const chargeGain = ctx.createGain();
    charge.type = 'sine';
    chargeHarm.type = 'triangle';
    charge.frequency.setValueAtTime(250, now + 0.3);
    charge.frequency.exponentialRampToValueAtTime(1160, now + 0.83);
    chargeHarm.frequency.setValueAtTime(500, now + 0.3);
    chargeHarm.frequency.exponentialRampToValueAtTime(1740, now + 0.83);

    chargeGain.gain.setValueAtTime(0.001, now + 0.3);
    chargeGain.gain.linearRampToValueAtTime(0.2, now + 0.74);
    chargeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

    charge.connect(chargeGain);
    chargeHarm.connect(chargeGain);
    chargeGain.connect(out);
    charge.start(now + 0.3);
    chargeHarm.start(now + 0.3);
    charge.stop(now + 0.86);
    chargeHarm.stop(now + 0.86);

    // 4. Weapons hot ready chirp (at 0.85s -> 0.95s)
    const ready = ctx.createOscillator();
    const readyGain = ctx.createGain();
    ready.type = 'sine';
    ready.frequency.setValueAtTime(1240, now + 0.85);
    ready.frequency.setValueAtTime(1660, now + 0.89);
    readyGain.gain.setValueAtTime(0.16, now + 0.85);
    readyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    ready.connect(readyGain);
    readyGain.connect(out);
    ready.start(now + 0.85);
    ready.stop(now + 0.96);
  }

  public playAlienHit(critical = false): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(critical ? 1450 : 960, now);
    osc.frequency.exponentialRampToValueAtTime(critical ? 680 : 420, now + 0.08);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  public playAlienExplosion(heavy = false): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const duration = heavy ? 0.58 : 0.36;

    // Noise burst
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(heavy ? 1800 : 2200, now);
      filter.frequency.exponentialRampToValueAtTime(110, now + duration);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(heavy ? 0.45 : 0.32, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(out);
      src.start(now);
      src.stop(now + duration + 0.02);
    }

    // Sub boom
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(heavy ? 150 : 190, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + duration);
    gain.gain.setValueAtTime(heavy ? 0.4 : 0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playEnemyWindup(): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.22);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playPlayerHit(): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.24);
    gain.gain.setValueAtTime(0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, now);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playWaveClear(): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + idx * 0.085;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playGameOver(): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const notes = [440, 349.23, 277.18, 196];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + idx * 0.14;
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, t);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  public playSpecialAttack(): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // Harmonic rising nova surge + deep bass discharge
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(140, now);
    osc1.frequency.exponentialRampToValueAtTime(880, now + 0.16);
    osc1.frequency.exponentialRampToValueAtTime(62, now + 0.68);
    osc2.frequency.setValueAtTime(280, now);
    osc2.frequency.exponentialRampToValueAtTime(1320, now + 0.14);
    osc2.frequency.exponentialRampToValueAtTime(95, now + 0.68);

    gain.gain.setValueAtTime(0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3200, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.7);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.74);
    osc2.stop(now + 0.74);
  }
}

export const soundEngine = new SoundEngine();
