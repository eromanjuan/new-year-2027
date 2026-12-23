import type { FireworkId } from './config';

type Timer = number;

/**
 * Procedural Web Audio soundtrack + SFX for MATCH OR MISS.
 * Every sound is synthesised on the fly (no audio files) and the AudioContext
 * is only created after a user gesture, respecting browser autoplay rules.
 */
export class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private ambBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = true;
  private destroyed = false;

  // looping flame
  private flameSrc: AudioBufferSourceNode | null = null;
  private flameGain: GainNode | null = null;
  private flameLfo: OscillatorNode | null = null;
  private flameLfoGain: GainNode | null = null;
  private flameStopTimer: Timer | null = null;

  // ambient wind bed
  private windSrc: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windPan: StereoPannerNode | null = null;
  private windSuspended = false;
  private lastSparkAt = 0;
  private lastBurstAt = 0;

  get isEnabled() {
    return this.enabled;
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(on ? 0.78 : 0.0001, now, 0.05);
    if (!on) {
      this.stopFlameImmediate();
      this.applyWind();
    } else {
      void this.unlock();
      this.applyWind();
    }
  }

  /** Call from a user gesture (click / pointerdown / keydown). */
  unlock() {
    if (this.destroyed) return;
    if (!this.ctx) {
      const AC: typeof AudioContext | undefined =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC({ latencyHint: 'interactive' });
      } catch {
        this.ctx = null;
        return;
      }
      try {
        this.buildGraph(this.ctx);
      } catch {
        /* Web Audio unavailable — the game stays fully playable silently */
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
  }

  private buildGraph(ctx: AudioContext) {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 20;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.22;
    comp.connect(ctx.destination);

    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? 0.78 : 0.0001;
    this.master.connect(comp);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.9;
    this.sfxBus.connect(this.master);

    this.ambBus = ctx.createGain();
    this.ambBus.gain.value = 0.9;
    this.ambBus.connect(this.master);

    // 2-second white-noise buffer reused by every noise voice
    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;

    // continuous wind bed (silent until weather sets its gain)
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    const pan = ctx.createStereoPanner();
    src.connect(filter);
    filter.connect(gain);
    gain.connect(pan);
    pan.connect(this.ambBus);
    src.start();
    this.windSrc = src;
    this.windFilter = filter;
    this.windGain = gain;
    this.windPan = pan;
  }

  private ready(): boolean {
    return !this.destroyed && this.enabled && this.ctx !== null && this.ctx.state === 'running';
  }

  // ───────────────────────────── primitives ──────────────────────────────

  private tone(opts: {
    time?: number;
    duration: number;
    gain: number;
    type?: OscillatorType;
    freqStart: number;
    freqEnd?: number;
    attack?: number;
    pan?: number;
    bus?: AudioNode;
  }) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = opts.time ?? ctx.currentTime + 0.005;
    const osc = ctx.createOscillator();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(Math.max(20, opts.freqStart), t);
    if (opts.freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), t + opts.duration * 0.85);
    }
    const g = ctx.createGain();
    const peak = Math.max(0.0002, opts.gain);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + (opts.attack ?? 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t + opts.duration);
    osc.connect(g);
    let out: AudioNode = g;
    if (opts.pan !== undefined && typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, opts.pan));
      g.connect(p);
      out = p;
    }
    out.connect(opts.bus ?? this.sfxBus ?? ctx.destination);
    osc.start(t);
    osc.stop(t + opts.duration + 0.06);
  }

  private noise(opts: {
    time?: number;
    duration: number;
    gain: number;
    filter: BiquadFilterType;
    freqStart: number;
    freqEnd?: number;
    q?: number;
    attack?: number;
    pan?: number;
    rate?: number;
    bus?: AudioNode;
  }) {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer) return;
    const t = opts.time ?? ctx.currentTime + 0.005;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    src.playbackRate.value = opts.rate ?? 1;
    const filter = ctx.createBiquadFilter();
    filter.type = opts.filter;
    filter.frequency.setValueAtTime(Math.max(30, opts.freqStart), t);
    if (opts.freqEnd) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqEnd), t + opts.duration * 0.9);
    }
    filter.Q.value = opts.q ?? 0.8;
    const g = ctx.createGain();
    const peak = Math.max(0.0002, opts.gain);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + (opts.attack ?? 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t + opts.duration);
    src.connect(filter);
    filter.connect(g);
    let out: AudioNode = g;
    if (opts.pan !== undefined && typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, opts.pan));
      g.connect(p);
      out = p;
    }
    out.connect(opts.bus ?? this.sfxBus ?? ctx.destination);
    src.start(t, Math.random() * 1.5);
    src.stop(t + opts.duration + 0.08);
  }

  // ───────────────────────────── UI + match ──────────────────────────────

  click() {
    this.unlock();
    if (!this.ready()) return;
    this.tone({ duration: 0.09, gain: 0.045, type: 'sine', freqStart: 640, freqEnd: 920 });
  }

  select() {
    this.unlock();
    if (!this.ready()) return;
    this.tone({ duration: 0.1, gain: 0.05, type: 'triangle', freqStart: 620, freqEnd: 880 });
    this.tone({ duration: 0.12, gain: 0.025, type: 'sine', freqStart: 1240, freqEnd: 1680 });
  }

  /** Match scrape + ignition pop, then the flame starts burning. */
  strike() {
    this.unlock();
    if (!this.ready()) {
      this.startFlame();
      return;
    }
    const now = this.ctx!.currentTime;
    this.noise({
      time: now + 0.005,
      duration: 0.2,
      gain: 0.16,
      filter: 'bandpass',
      freqStart: 1400,
      freqEnd: 3600,
      q: 1.1,
      attack: 0.012,
      rate: 1.2,
    });
    this.tone({
      time: now + 0.015,
      duration: 0.16,
      gain: 0.05,
      type: 'sawtooth',
      freqStart: 220,
      freqEnd: 520,
      attack: 0.01,
    });
    this.noise({
      time: now + 0.12,
      duration: 0.18,
      gain: 0.1,
      filter: 'highpass',
      freqStart: 1800,
      freqEnd: 3600,
      q: 0.6,
      attack: 0.02,
    });
    this.startFlame();
  }

  /** Looping flame crackle + roar while a match is burning. */
  startFlame() {
    this.unlock();
    const ctx = this.ctx;
    if (!ctx || !this.enabled || !this.noiseBuffer || !this.sfxBus) return;
    this.stopFlameImmediate();
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    src.playbackRate.value = 1.35;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 780;
    bp.Q.value = 0.55;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.07);
    // gentle flicker LFO
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 8.5;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.02;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.sfxBus);
    src.start(now);
    lfo.start(now);
    this.flameSrc = src;
    this.flameGain = gain;
    this.flameLfo = lfo;
    this.flameLfoGain = lfoGain;
  }

  /** Fade the flame loop out (after ignition, failure or pause). */
  stopFlame() {
    const ctx = this.ctx;
    if (!ctx || !this.flameGain) return;
    const g = this.flameGain;
    const now = ctx.currentTime;
    g.gain.cancelScheduledValues(now);
    const current = Math.max(0.0001, g.gain.value);
    g.gain.setValueAtTime(current, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    if (this.flameStopTimer !== null) window.clearTimeout(this.flameStopTimer);
    this.flameStopTimer = window.setTimeout(() => {
      this.flameStopTimer = null;
      this.stopFlameImmediate();
    }, 200);
    this.flameGain = null;
  }

  private stopFlameImmediate() {
    if (this.flameStopTimer !== null) {
      window.clearTimeout(this.flameStopTimer);
      this.flameStopTimer = null;
    }
    try {
      this.flameSrc?.stop();
      this.flameLfo?.stop();
    } catch {
      /* already stopped */
    }
    try {
      this.flameSrc?.disconnect();
      this.flameGain?.disconnect();
      this.flameLfo?.disconnect();
      this.flameLfoGain?.disconnect();
    } catch {
      /* already disconnected */
    }
    this.flameSrc = null;
    this.flameGain = null;
    this.flameLfo = null;
    this.flameLfoGain = null;
  }

  /** Tiny sizzle while the flame touches the fuse. */
  spark() {
    if (!this.ready()) return;
    const now = performance.now();
    if (now - this.lastSparkAt < 70) return;
    this.lastSparkAt = now;
    const t = this.ctx!.currentTime + 0.004;
    this.noise({
      time: t,
      duration: 0.05 + Math.random() * 0.04,
      gain: 0.05,
      filter: 'highpass',
      freqStart: 2800 + Math.random() * 1600,
      freqEnd: 5200,
      q: 0.6,
      attack: 0.002,
    });
  }

  // ───────────────────────────── weather ─────────────────────────────────

  /** Smoothly update the looping wind bed. `strength` is 0..1. */
  setWind(strength: number, dir: 1 | -1) {
    this.windStrength = Math.max(0, Math.min(1, strength));
    this.windDir = dir;
    this.applyWind();
  }

  private windStrength = 0.08;
  private windDir: 1 | -1 = 1;

  setAmbientPaused(paused: boolean) {
    this.windSuspended = paused;
    this.applyWind();
  }

  private applyWind() {
    const ctx = this.ctx;
    if (!ctx || !this.windGain || !this.windFilter || !this.windPan) return;
    const now = ctx.currentTime;
    const s = this.windStrength;
    const on = this.enabled && !this.windSuspended;
    const gain = on ? 0.012 + s * 0.075 : 0.0001;
    this.windGain.gain.setTargetAtTime(gain, now, 0.25);
    this.windFilter.frequency.setTargetAtTime(320 + s * 900, now, 0.25);
    this.windFilter.Q.setTargetAtTime(0.6 + s * 1.3, now, 0.25);
    this.windPan.pan.setTargetAtTime(this.windDir * Math.min(0.85, 0.2 + s * 0.7), now, 0.25);
  }

  gustWarning() {
    this.unlock();
    if (!this.ready()) return;
    const now = this.ctx!.currentTime;
    const pan = this.windDir * 0.6;
    this.noise({
      time: now + 0.01,
      duration: 1.05,
      gain: 0.11,
      filter: 'bandpass',
      freqStart: 420,
      freqEnd: 2100,
      q: 1.3,
      attack: 0.35,
      pan,
      rate: 1.15,
    });
    this.tone({
      time: now + 0.01,
      duration: 0.95,
      gain: 0.03,
      type: 'sine',
      freqStart: 520,
      freqEnd: 880,
      attack: 0.3,
      pan,
    });
    this.tone({ time: now + 0.05, duration: 0.11, gain: 0.05, type: 'triangle', freqStart: 784, pan });
    this.tone({ time: now + 0.24, duration: 0.11, gain: 0.05, type: 'triangle', freqStart: 988, pan });
  }

  gustHit() {
    if (!this.ready()) return;
    const now = this.ctx!.currentTime;
    const pan = this.windDir * 0.65;
    this.noise({
      time: now,
      duration: 0.95,
      gain: 0.2,
      filter: 'lowpass',
      freqStart: 900,
      freqEnd: 160,
      q: 0.7,
      attack: 0.03,
      pan,
      rate: 0.8,
    });
    this.noise({
      time: now,
      duration: 0.7,
      gain: 0.12,
      filter: 'bandpass',
      freqStart: 1900,
      freqEnd: 420,
      q: 0.8,
      attack: 0.02,
      pan: -pan * 0.5,
    });
    this.tone({ time: now, duration: 0.55, gain: 0.1, type: 'sine', freqStart: 95, freqEnd: 42, attack: 0.02 });
  }

  // ───────────────────────────── ignition + rewards ──────────────────────

  /** Sizzle just before the firework goes off. */
  ignite(firework: FireworkId) {
    this.stopFlame();
    if (!this.ready()) return;
    const now = this.ctx!.currentTime + 0.005;
    const big = firework === 'giant' || firework === 'roman';
    this.noise({
      time: now,
      duration: big ? 0.55 : 0.35,
      gain: 0.11,
      filter: 'highpass',
      freqStart: 2200,
      freqEnd: 5400,
      q: 0.6,
      attack: 0.05,
    });
    this.tone({ time: now, duration: 0.2, gain: 0.06, type: 'sine', freqStart: 1300, freqEnd: 2600, attack: 0.02 });
  }

  /**
   * Firework explosion, timbrally distinct for each size and varied by the
   * target's burst shape (0..2: classic / double / crackling) and colourway
   * pitch (`palette`).
   */
  explosion(firework: FireworkId, pan = 0, opts?: { shape?: number; palette?: number }) {
    if (!this.ready()) return;
    const ctxNow = performance.now();
    if (ctxNow - this.lastBurstAt < 24) return;
    this.lastBurstAt = ctxNow;
    const t = this.ctx!.currentTime + 0.005;
    const p = Math.max(-0.8, Math.min(0.8, pan));
    const shape = (((opts?.shape ?? 0) % 3) + 3) % 3;
    const tune = 0.9 + ((opts?.palette ?? 0) % 8) * 0.03;
    const f = (n: number) => Math.round(n * tune);

    if (firework === 'small') {
      this.noise({ time: t, duration: shape === 2 ? 0.2 : 0.16, gain: 0.26, filter: 'bandpass', freqStart: f(3200), freqEnd: f(900), q: 0.8, attack: 0.002, pan: p });
      this.noise({ time: t, duration: 0.07, gain: 0.14, filter: 'highpass', freqStart: f(4200), freqEnd: f(2400), q: 0.5, attack: 0.001, pan: p });
      this.tone({ time: t, duration: 0.14, gain: 0.16, type: 'triangle', freqStart: f(190), freqEnd: f(62), attack: 0.002, pan: p });
      if (shape === 1) {
        // crisp double pop
        this.noise({ time: t + 0.075, duration: 0.11, gain: 0.15, filter: 'highpass', freqStart: f(3600), freqEnd: f(1500), q: 0.6, attack: 0.001, pan: p });
        this.tone({ time: t + 0.075, duration: 0.1, gain: 0.1, type: 'triangle', freqStart: f(240), freqEnd: f(80), attack: 0.002, pan: p });
      } else if (shape === 2) {
        // sparkler crackle
        for (let i = 0; i < 8; i++) {
          this.noise({
            time: t + 0.04 + Math.random() * 0.22,
            duration: 0.028,
            gain: 0.06,
            filter: 'highpass',
            freqStart: f(3200 + Math.random() * 2000),
            freqEnd: f(6000),
            q: 0.6,
            attack: 0.001,
            pan: p + (Math.random() - 0.5) * 0.4,
          });
        }
      }
      return;
    }

    if (firework === 'medium') {
      this.noise({ time: t, duration: 0.32, gain: 0.26, filter: 'bandpass', freqStart: f(1600), freqEnd: f(380), q: 0.7, attack: 0.004, pan: p });
      this.tone({ time: t, duration: 0.34, gain: 0.22, type: 'sine', freqStart: f(150), freqEnd: f(46), attack: 0.004, pan: p });
      // second pop
      this.noise({ time: t + 0.13, duration: 0.18, gain: shape === 1 ? 0.19 : 0.16, filter: 'highpass', freqStart: f(3000), freqEnd: f(1200), q: 0.6, attack: 0.002, pan: p });
      if (shape === 1) {
        // third pop
        this.noise({ time: t + 0.25, duration: 0.15, gain: 0.13, filter: 'bandpass', freqStart: f(2400), freqEnd: f(900), q: 0.7, attack: 0.002, pan: p });
        this.tone({ time: t + 0.25, duration: 0.16, gain: 0.1, type: 'triangle', freqStart: f(180), freqEnd: f(64), attack: 0.003, pan: p });
      }
      const crackles = shape === 2 ? 12 : 5;
      for (let i = 0; i < crackles; i++) {
        this.noise({
          time: t + 0.16 + Math.random() * (shape === 2 ? 0.42 : 0.22),
          duration: 0.04,
          gain: 0.07,
          filter: 'highpass',
          freqStart: f(2600 + Math.random() * 1800),
          freqEnd: f(5200),
          q: 0.6,
          attack: 0.001,
          pan: p + (Math.random() - 0.5) * 0.4,
        });
      }
      return;
    }

    if (firework === 'large') {
      const long = shape === 2;
      this.noise({ time: t, duration: long ? 0.82 : 0.62, gain: 0.3, filter: 'lowpass', freqStart: f(1100), freqEnd: f(160), q: 0.8, attack: 0.005, pan: p });
      this.tone({ time: t, duration: long ? 0.78 : 0.62, gain: 0.3, type: 'sine', freqStart: f(120), freqEnd: f(36), attack: 0.004, pan: p });
      this.noise({ time: t, duration: 0.32, gain: 0.2, filter: 'bandpass', freqStart: f(2600), freqEnd: f(700), q: 0.7, attack: 0.002, pan: p });
      if (shape === 1) {
        // rolling double boom
        this.noise({ time: t + 0.17, duration: 0.5, gain: 0.2, filter: 'lowpass', freqStart: f(800), freqEnd: f(120), q: 0.8, attack: 0.01, pan: p });
        this.tone({ time: t + 0.17, duration: 0.5, gain: 0.18, type: 'sine', freqStart: f(92), freqEnd: f(32), attack: 0.008, pan: p });
      }
      const crackles = shape === 2 ? 18 : 10;
      for (let i = 0; i < crackles; i++) {
        this.noise({
          time: t + 0.22 + Math.random() * 0.6,
          duration: 0.045,
          gain: 0.06,
          filter: 'highpass',
          freqStart: f(2400 + Math.random() * 2200),
          freqEnd: f(5600),
          q: 0.6,
          attack: 0.001,
          pan: p + (Math.random() - 0.5) * 0.5,
        });
      }
      return;
    }

    if (firework === 'roman') {
      const shots = 3 + shape;
      for (let i = 0; i < shots; i++) {
        const at = t + i * 0.15;
        const up = shape === 1 ? shots - i : i;
        this.tone({ time: at - 0.06, duration: 0.12, gain: 0.035, type: 'sine', freqStart: f(1200 + up * 220), freqEnd: f(1900 + up * 260), attack: 0.02, pan: p });
        this.noise({ time: at, duration: 0.22, gain: 0.2, filter: 'bandpass', freqStart: f(2400 - i * 320), freqEnd: f(620), q: 0.8, attack: 0.003, pan: p });
        this.tone({ time: at, duration: 0.2, gain: 0.13, type: 'triangle', freqStart: f(170 - i * 14), freqEnd: f(60), attack: 0.003, pan: p });
        for (let k = 0; k < 3; k++) {
          this.noise({
            time: at + 0.05 + Math.random() * 0.12,
            duration: 0.035,
            gain: 0.055,
            filter: 'highpass',
            freqStart: f(3000 + Math.random() * 1800),
            freqEnd: f(5400),
            q: 0.6,
            attack: 0.001,
            pan: p + (Math.random() - 0.5) * 0.5,
          });
        }
      }
      return;
    }

    // giant
    this.noise({ time: t, duration: 1.0, gain: 0.34, filter: 'lowpass', freqStart: f(1400), freqEnd: f(110), q: 0.8, attack: 0.006, pan: p });
    this.tone({ time: t, duration: 0.9, gain: 0.36, type: 'sine', freqStart: f(104), freqEnd: f(30), attack: 0.005, pan: p });
    this.noise({ time: t, duration: 0.5, gain: 0.22, filter: 'bandpass', freqStart: f(3000), freqEnd: f(650), q: 0.7, attack: 0.002, pan: p });
    if (shape === 1) {
      // window-rattling aftershock
      this.noise({ time: t + 0.34, duration: 0.85, gain: 0.26, filter: 'lowpass', freqStart: f(1000), freqEnd: f(90), q: 0.8, attack: 0.01, pan: p });
      this.tone({ time: t + 0.34, duration: 0.8, gain: 0.24, type: 'sine', freqStart: f(84), freqEnd: f(26), attack: 0.008, pan: p });
    }
    // sparkling cascade
    const cascade = shape === 2 ? 40 : 26;
    for (let i = 0; i < cascade; i++) {
      this.noise({
        time: t + 0.25 + Math.random() * (shape === 2 ? 1.4 : 1.15),
        duration: 0.04 + Math.random() * 0.04,
        gain: 0.05 + Math.random() * 0.035,
        filter: 'highpass',
        freqStart: f(2600 + Math.random() * 2600),
        freqEnd: f(5600),
        q: 0.6,
        attack: 0.001,
        pan: p + (Math.random() - 0.5) * 0.8,
      });
    }
    this.tone({ time: t + 0.08, duration: 0.8, gain: 0.045, type: 'sine', freqStart: f(1568), freqEnd: f(2093), attack: 0.05, pan: p * 0.6 });
  }

  /** Bright reward chime; combo bonuses add a sparkle flourish. */
  reward(gain: number, comboBonus: number) {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime + 0.01;
    const notes = comboBonus > 0 ? [783.99, 987.77, 1174.66, 1567.98] : [880, 1108.73, 1318.51];
    notes.forEach((f, i) => {
      this.tone({ time: t + i * 0.055, duration: 0.26, gain: 0.06, type: 'triangle', freqStart: f, attack: 0.008 });
      this.tone({ time: t + i * 0.055, duration: 0.3, gain: 0.025, type: 'sine', freqStart: f * 2, attack: 0.01 });
    });
    if (gain > 1) {
      this.tone({ time: t + notes.length * 0.055, duration: 0.22, gain: 0.035, type: 'sine', freqStart: 1760, freqEnd: 2349, attack: 0.01 });
    }
  }

  stageUp() {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime + 0.02;
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
      this.tone({ time: t + i * 0.075, duration: 0.42, gain: 0.065, type: 'triangle', freqStart: f, attack: 0.01 });
    });
  }

  fail(reason: 'wind' | 'gust') {
    this.stopFlame();
    if (!this.ready()) return;
    const t = this.ctx!.currentTime + 0.005;
    this.noise({
      time: t,
      duration: reason === 'gust' ? 0.55 : 0.4,
      gain: 0.15,
      filter: 'bandpass',
      freqStart: 1500,
      freqEnd: 320,
      q: 1.0,
      attack: 0.02,
    });
    this.tone({
      time: t,
      duration: 0.42,
      gain: 0.06,
      type: 'triangle',
      freqStart: 340,
      freqEnd: 110,
      attack: 0.015,
    });
  }

  gameOver(newBest: boolean) {
    this.stopFlameImmediate();
    if (!this.ready()) return;
    const t = this.ctx!.currentTime + 0.03;
    if (newBest) {
      [392, 523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, i) => {
        this.tone({ time: t + i * 0.095, duration: 0.6, gain: 0.075, type: 'triangle', freqStart: f, attack: 0.01 });
        this.tone({ time: t + i * 0.095, duration: 0.6, gain: 0.03, type: 'sine', freqStart: f * 2, attack: 0.015 });
      });
      this.tone({ time: t + 0.75, duration: 1.3, gain: 0.07, type: 'sine', freqStart: 784, freqEnd: 1046.5, attack: 0.05 });
      return;
    }
    // gentle descending cadence
    [659.25, 587.33, 523.25, 440, 349.23].forEach((f, i) => {
      this.tone({ time: t + i * 0.17, duration: 0.5, gain: 0.065, type: 'triangle', freqStart: f, attack: 0.02 });
      this.tone({ time: t + i * 0.17, duration: 0.55, gain: 0.03, type: 'sine', freqStart: f / 2, attack: 0.03 });
    });
    this.noise({ time: t + 0.82, duration: 1.1, gain: 0.11, filter: 'lowpass', freqStart: 360, freqEnd: 90, q: 0.7, attack: 0.05 });
    this.tone({ time: t + 0.82, duration: 1.1, gain: 0.12, type: 'sine', freqStart: 96, freqEnd: 44, attack: 0.04 });
  }

  destroy() {
    this.destroyed = true;
    this.stopFlameImmediate();
    try {
      this.windSrc?.stop();
      this.windSrc?.disconnect();
      this.windGain?.disconnect();
      this.windFilter?.disconnect();
      this.windPan?.disconnect();
    } catch {
      /* ignore */
    }
    this.windSrc = null;
    this.windGain = null;
    this.windFilter = null;
    this.windPan = null;
    const ctx = this.ctx;
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.ambBus = null;
    this.noiseBuffer = null;
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => {});
  }
}
