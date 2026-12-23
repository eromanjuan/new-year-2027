/**
 * AudioEngine — a fully procedural cinematic score + fireworks sound effects
 * built on the Web Audio API. Nothing is loaded from the network and nothing
 * is ever played before the visitor interacts with the page.
 *
 *  · Music : warm evolving pads, bell arpeggios, chimes and soft timpani on a
 *            D-major progression (D – A/C# – Bm – G – D/F# – G – Em7 – A).
 *  · SFX   : rocket launches, layered aerial bursts, sparkle chimes, ticks.
 */

const BPM = 84;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
const MASTER_LEVEL = 0.9;

interface Chord {
  root: number;
  pad: number[];
  arp: number[];
}

const CHORDS: Chord[] = [
  { root: 73.42, pad: [146.83, 185.0, 220.0, 293.66], arp: [293.66, 369.99, 440.0, 587.33, 880.0] },
  { root: 69.3, pad: [138.59, 164.81, 220.0, 277.18], arp: [261.63, 329.63, 440.0, 554.37, 659.25] },
  { root: 61.74, pad: [123.47, 185.0, 246.94, 293.66], arp: [246.94, 293.66, 369.99, 493.88, 587.33] },
  { root: 49.0, pad: [98.0, 146.83, 196.0, 246.94], arp: [196.0, 246.94, 293.66, 392.0, 493.88] },
  { root: 46.25, pad: [92.5, 146.83, 185.0, 246.94], arp: [185.0, 220.0, 293.66, 369.99, 440.0] },
  { root: 49.0, pad: [98.0, 146.83, 196.0, 293.66], arp: [196.0, 246.94, 293.66, 392.0, 493.88, 587.33] },
  { root: 41.2, pad: [82.41, 123.47, 164.81, 196.0, 246.94], arp: [164.81, 196.0, 246.94, 329.63, 392.0, 493.88] },
  { root: 55.0, pad: [110.0, 164.81, 220.0, 277.18, 329.63], arp: [220.0, 277.18, 329.63, 440.0, 554.37, 659.25] },
];

const SPARKLE_NOTES = [1046.5, 1174.66, 1318.51, 1567.98, 1760.0, 2093.0, 2349.32, 2637.02, 3135.96];

/** Live nodes of the sustained celebration horn while it is being held. */
interface HornVoice {
  out: GainNode;
  filter: BiquadFilterNode;
  formant: BiquadFilterNode;
  oscs: OscillatorNode[];
  lfo: OscillatorNode;
  lfoGain: GainNode;
  send: GainNode | null;
  pan: StereoPannerNode | GainNode;
}

export type LaunchVariant = 'normal' | 'baby' | 'missile' | 'mini';

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private convolver!: ConvolverNode;
  private noiseBuffer!: AudioBuffer;

  private enabled = false;
  private intensity: 1 | 2 = 1;
  private schedTimer: number | null = null;
  private nextBarTime = 0;
  private barIndex = 0;
  private musicStarted = false;
  private suspendTimer: number | null = null;
  private lastBurstAt = 0;
  private lastSparkleAt = 0;
  private lastBangAt = 0;
  private horn: HornVoice | null = null;

  get isEnabled() {
    return this.enabled;
  }

  /** True while the long-press horn / trumpet is sounding. */
  get isHornPlaying() {
    return this.horn !== null;
  }

  /** Must be called from a user gesture the first time. */
  async setEnabled(on: boolean): Promise<void> {
    if (on) {
      const ctx = this.ensure();
      if (!ctx) return;
      if (this.suspendTimer) {
        window.clearTimeout(this.suspendTimer);
        this.suspendTimer = null;
      }
      try {
        await ctx.resume();
      } catch {
        /* resume can reject if called outside a gesture — ignore */
      }
      this.enabled = true;
      const now = ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(Math.max(this.master.gain.value, 0.0001), now);
      this.master.gain.linearRampToValueAtTime(MASTER_LEVEL, now + 0.35);
      if (!this.musicStarted) {
        this.musicStarted = true;
        this.musicBus.gain.setValueAtTime(0.62, now);
      }
      this.startScheduler();
    } else {
      this.enabled = false;
      this.stopHorn(0.08);
      this.stopScheduler();
      if (this.ctx) {
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setValueAtTime(this.master.gain.value, now);
        this.master.gain.linearRampToValueAtTime(0.0001, now + 0.25);
        const ctx = this.ctx;
        this.suspendTimer = window.setTimeout(() => {
          if (!this.enabled) void ctx.suspend().catch(() => {});
        }, 700);
      }
    }
  }

  setIntensity(level: 1 | 2) {
    this.intensity = level;
  }

  // ───────────────────────────── graph ─────────────────────────────

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AC: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    let ctx: AudioContext;
    try {
      ctx = new AC({ latencyHint: 'interactive' });
    } catch {
      return null;
    }
    this.ctx = ctx;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 22;
    comp.ratio.value = 3;
    comp.attack.value = 0.006;
    comp.release.value = 0.28;
    comp.connect(ctx.destination);

    this.master = ctx.createGain();
    this.master.gain.value = 0.0001;
    this.master.connect(comp);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.62;
    this.musicBus.connect(this.master);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.9;
    this.sfxBus.connect(this.master);

    this.convolver = ctx.createConvolver();
    this.convolver.buffer = this.makeImpulse(ctx, 2.9, 2.4);
    const wet = ctx.createGain();
    wet.gain.value = 0.6;
    this.convolver.connect(wet);
    wet.connect(this.master);

    this.noiseBuffer = this.makeNoise(ctx, 2);

    return ctx;
  }

  private makeImpulse(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let softened = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const white = Math.random() * 2 - 1;
        softened = softened * 0.55 + white * 0.45; // gently darkened tail
        data[i] = softened * Math.pow(1 - t, decay) * (i < rate * 0.012 ? i / (rate * 0.012) : 1);
      }
    }
    return buf;
  }

  private makeNoise(ctx: AudioContext, seconds: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  private sendToReverb(node: AudioNode, amount: number): GainNode | null {
    if (!this.ctx) return null;
    const send = this.ctx.createGain();
    send.gain.value = amount;
    node.connect(send);
    send.connect(this.convolver);
    return send;
  }

  private panner(pan: number): StereoPannerNode | GainNode {
    const ctx = this.ctx!;
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      return p;
    }
    return ctx.createGain();
  }

  // ───────────────────────────── music ─────────────────────────────

  private startScheduler() {
    if (!this.ctx || this.schedTimer !== null) return;
    this.nextBarTime = this.ctx.currentTime + 0.08;
    const tick = () => {
      const ctx = this.ctx;
      if (!ctx || !this.enabled) return;
      let guard = 0;
      while (this.nextBarTime < ctx.currentTime + 1.3 && guard++ < 4) {
        this.scheduleBar(this.nextBarTime, this.barIndex, this.intensity);
        this.nextBarTime += BAR;
        this.barIndex++;
      }
    };
    tick();
    this.schedTimer = window.setInterval(tick, 180);
  }

  private stopScheduler() {
    if (this.schedTimer !== null) {
      window.clearInterval(this.schedTimer);
      this.schedTimer = null;
    }
  }

  private scheduleBar(t0: number, index: number, level: 1 | 2) {
    const ctx = this.ctx;
    if (!ctx) return;
    const chord = CHORDS[index % CHORDS.length];

    // ── warm pad ────────────────────────────────────────────────
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = level === 2 ? 1500 : 1080;
    padFilter.Q.value = 0.5;
    const padGain = ctx.createGain();
    padGain.gain.setValueAtTime(0.0001, t0);
    const padPeak = 0.1;
    padGain.gain.linearRampToValueAtTime(padPeak, t0 + 1.15);
    padGain.gain.setValueAtTime(padPeak, t0 + BAR);
    padGain.gain.exponentialRampToValueAtTime(0.0001, t0 + BAR + 1.5);
    padFilter.connect(padGain);
    padGain.connect(this.musicBus);
    this.sendToReverb(padGain, 0.55);

    for (const note of chord.pad) {
      const voice = ctx.createGain();
      voice.gain.value = 0.24;
      voice.connect(padFilter);
      for (const [type, detune, gain] of [
        ['sawtooth', -7, 0.55],
        ['sawtooth', 7, 0.55],
        ['triangle', 0, 0.9],
      ] as const) {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.value = note;
        osc.detune.value = detune;
        const g = ctx.createGain();
        g.gain.value = gain;
        osc.connect(g);
        g.connect(voice);
        osc.start(t0);
        osc.stop(t0 + BAR + 1.6);
      }
    }

    // ── sub bass ────────────────────────────────────────────────
    {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = chord.root;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.3, t0 + 0.12);
      g.gain.setValueAtTime(0.3, t0 + BAR - 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + BAR + 0.35);
      osc.connect(g);
      g.connect(this.musicBus);
      osc.start(t0);
      osc.stop(t0 + BAR + 0.4);
    }

    // ── bell arpeggio ───────────────────────────────────────────
    if (level === 2) {
      const pattern = [0, 1, 2, 3, 4, 3, 2, 1];
      for (let i = 0; i < 8; i++) {
        if ((index % 4 === 2 && i === 3) || (index % 4 === 1 && i === 6)) continue; // breathing rests
        const freq = chord.arp[Math.min(pattern[i], chord.arp.length - 1)];
        const accent = i === 0 || i === 4 ? 1 : 0.72;
        this.bell(t0 + i * BEAT * 0.5, freq, 0.085 * accent, 0.95, i % 2 === 0 ? -0.28 : 0.28);
      }
      // Flourish on the first bar of each loop
      if (index % 8 === 0) {
        const run = [440, 587.33, 739.99, 880, 1174.66, 1318.51];
        run.forEach((f, i) => this.bell(t0 + BAR - 0.68 + i * 0.075, f, 0.04, 1.15, 0.5 - i * 0.2));
      }
    } else {
      const sparse: [number, number][] = [
        [0, 0],
        [1.5, 2],
        [2.5, 4],
        [3.25, 3],
      ];
      for (const [beat, i] of sparse) {
        const freq = chord.arp[Math.min(i, chord.arp.length - 1)];
        this.bell(t0 + beat * BEAT, freq, 0.07, 1.25, (beat - 1.5) * 0.25);
      }
    }

    // ── high chime ──────────────────────────────────────────────
    if (index % 2 === 1 || level === 2) {
      const top = chord.arp[chord.arp.length - 1] * 2;
      this.bell(t0 + BEAT * 2.5, top, 0.028, 2.6, index % 2 === 0 ? 0.45 : -0.45, 1);
    }

    // ── soft timpani heartbeat (celebration only) ───────────────
    if (level === 2) {
      this.pulse(t0, index % 4 === 0 ? 0.22 : 0.13);
      this.pulse(t0 + BEAT * 2, 0.1);
      this.pulse(t0 + BEAT * 3.5, 0.06);
    }
  }

  /** Glassy bell voice using sine partials. */
  private bell(time: number, freq: number, gain: number, decay: number, pan = 0, shimmer = 0) {
    const ctx = this.ctx;
    if (!ctx) return;
    const out = this.panner(pan);
    out.connect(this.musicBus);

    const partials: [number, number][] = [
      [1, 1],
      [2.0, 0.32],
      [3.01, 0.1],
    ];
    if (shimmer) partials.push([4.2, 0.2], [5.4, 0.08]);

    for (const [mult, amp] of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq * mult;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(gain * amp, time + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, time + decay * (mult > 2 ? 0.7 : 1));
      osc.connect(g);
      g.connect(out);
      osc.start(time);
      osc.stop(time + decay + 0.1);
    }
    this.sendToReverb(out, shimmer ? 0.9 : 0.5);
  }

  /** Soft cinematic timpani thump. */
  private pulse(time: number, gain: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(62, time);
    osc.frequency.exponentialRampToValueAtTime(43, time + 0.36);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(gain, time + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.62);
    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(time);
    osc.stop(time + 0.7);
  }

  // ───────────────────────────── SFX ─────────────────────────────

  private noiseHit(opts: {
    time: number;
    duration: number;
    gain: number;
    filter: BiquadFilterType;
    freqStart: number;
    freqEnd: number;
    q?: number;
    pan?: number;
    attack?: number;
    reverb?: number;
    rate?: number;
  }) {
    const ctx = this.ctx;
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    src.playbackRate.value = opts.rate ?? 1;
    const filter = ctx.createBiquadFilter();
    filter.type = opts.filter;
    filter.Q.value = opts.q ?? 0.8;
    filter.frequency.setValueAtTime(opts.freqStart, opts.time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqEnd), opts.time + opts.duration);
    const g = ctx.createGain();
    const attack = opts.attack ?? 0.01;
    g.gain.setValueAtTime(0.0001, opts.time);
    g.gain.linearRampToValueAtTime(opts.gain, opts.time + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, opts.time + opts.duration);
    src.connect(filter);
    filter.connect(g);
    const out = this.panner(opts.pan ?? 0);
    g.connect(out);
    out.connect(this.sfxBus);
    if (opts.reverb) this.sendToReverb(out, opts.reverb);
    src.start(opts.time, Math.random() * 1.2);
    src.stop(opts.time + opts.duration + 0.05);
  }

  private tone(opts: {
    time: number;
    duration: number;
    gain: number;
    type?: OscillatorType;
    freqStart: number;
    freqEnd?: number;
    pan?: number;
    attack?: number;
    reverb?: number;
  }) {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(opts.freqStart, opts.time);
    if (opts.freqEnd) osc.frequency.exponentialRampToValueAtTime(opts.freqEnd, opts.time + opts.duration * 0.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, opts.time);
    g.gain.linearRampToValueAtTime(opts.gain, opts.time + (opts.attack ?? 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, opts.time + opts.duration);
    osc.connect(g);
    const out = this.panner(opts.pan ?? 0);
    g.connect(out);
    out.connect(this.sfxBus);
    if (opts.reverb) this.sendToReverb(out, opts.reverb);
    osc.start(opts.time);
    osc.stop(opts.time + opts.duration + 0.05);
  }

  private ready(): boolean {
    return this.enabled && this.ctx !== null && this.ctx.state === 'running';
  }

  /** Soft UI tick. */
  playClick() {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime + 0.005;
    this.tone({ time: t, duration: 0.14, gain: 0.05, type: 'sine', freqStart: 760, freqEnd: 1180 });
  }

  /** Countdown tick — `final` is the bright "go" bell. */
  playTick(final = false) {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.01;
    const base = final ? 880 : 587.33;
    this.tone({ time: t, duration: final ? 1.4 : 0.5, gain: final ? 0.2 : 0.15, freqStart: base, reverb: 0.5 });
    this.tone({ time: t, duration: final ? 1.1 : 0.4, gain: 0.07, freqStart: base * 2, reverb: 0.5 });
    if (final) {
      this.sparkleBurst(1.1);
    }
    this.noiseHit({ time: t, duration: 0.03, gain: 0.05, filter: 'bandpass', freqStart: 3200, freqEnd: 1800, q: 1.5 });
  }

  /** Magical ascending sparkle used for reveals & button presses. */
  playSparkle(strength = 1) {
    if (!this.ready()) return;
    const now = performance.now();
    if (now - this.lastSparkleAt < 140) return;
    this.lastSparkleAt = now;
    this.sparkleBurst(strength);
  }

  private sparkleBurst(strength: number) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.02;
    const count = 7 + Math.floor(Math.random() * 3);
    let lastIdx = -1;
    for (let i = 0; i < count; i++) {
      let idx = Math.floor(Math.random() * SPARKLE_NOTES.length);
      if (idx === lastIdx) idx = (idx + 2) % SPARKLE_NOTES.length;
      lastIdx = idx;
      const when = t + i * 0.048 + Math.random() * 0.02;
      const freq = SPARKLE_NOTES[idx];
      const g = (0.05 + (i / count) * 0.02) * strength;
      const pan = (Math.random() - 0.5) * 1.1;
      for (const [mult, amp] of [
        [1, 1],
        [2.0, 0.3],
      ] as const) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq * mult;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, when);
        gain.gain.linearRampToValueAtTime(g * amp, when + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, when + 1.25);
        osc.connect(gain);
        const p = this.panner(pan);
        gain.connect(p);
        p.connect(this.sfxBus);
        this.sendToReverb(p, 0.8);
        osc.start(when);
        osc.stop(when + 1.35);
      }
    }
    this.noiseHit({
      time: t,
      duration: 0.35,
      gain: 0.03 * strength,
      filter: 'highpass',
      freqStart: 5000,
      freqEnd: 9000,
      q: 0.5,
      reverb: 0.5,
    });
  }

  /**
   * Rocket ascent whistle. `pan` is -1 … 1.
   *  · baby    — quick, high-pitched whistle
   *  · missile — long, low, rumbling roar with a heavier whistle
   *  · mini    — short fizz for Roman-candle comets
   */
  playLaunch(pan: number, variant: LaunchVariant = 'normal') {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime + 0.01;
    const p = Math.max(-0.8, Math.min(0.8, pan));
    const cfg =
      variant === 'missile'
        ? { dur: 0.95 + Math.random() * 0.18, gain: 0.085, f0: 470, f1: 3100, whistle: 0.05, start: 190 }
        : variant === 'baby'
          ? { dur: 0.4 + Math.random() * 0.1, gain: 0.05, f0: 760, f1: 2500, whistle: 0.022, start: 330 }
          : variant === 'mini'
            ? { dur: 0.32 + Math.random() * 0.08, gain: 0.034, f0: 900, f1: 2300, whistle: 0.014, start: 420 }
            : { dur: 0.62 + Math.random() * 0.18, gain: 0.055, f0: 620, f1: 2700, whistle: 0.03, start: 300 };
    this.noiseHit({
      time: t,
      duration: cfg.dur,
      gain: cfg.gain,
      filter: 'bandpass',
      freqStart: cfg.f0,
      freqEnd: cfg.f1 + Math.random() * 400,
      q: 3,
      pan: p,
      attack: variant === 'baby' || variant === 'mini' ? 0.03 : 0.06,
      reverb: variant === 'missile' ? 0.3 : 0.18,
    });
    this.tone({
      time: t,
      duration: cfg.dur,
      gain: cfg.whistle,
      type: 'sine',
      freqStart: cfg.start + Math.random() * 40,
      freqEnd: 1320 + Math.random() * 260,
      pan: p,
      attack: 0.06,
    });
    if (variant === 'missile') {
      // deep engine rumble under the whistle
      this.noiseHit({
        time: t,
        duration: cfg.dur * 0.9,
        gain: 0.13,
        filter: 'lowpass',
        freqStart: 440,
        freqEnd: 130,
        q: 0.7,
        pan: p * 0.6,
        attack: 0.03,
        reverb: 0.25,
        rate: 0.72,
      });
    }
  }

  /** Sharp firecracker snap (used for strings, pops and small bangs). */
  playBang(pan = 0, level = 1) {
    if (!this.ready()) return;
    const now = performance.now();
    if (now - this.lastBangAt < 24) return;
    this.lastBangAt = now;
    const t = this.ctx!.currentTime + 0.004;
    const p = Math.max(-0.85, Math.min(0.85, pan));
    const lvl = Math.max(0.3, Math.min(1.1, level));
    this.noiseHit({
      time: t,
      duration: 0.12,
      gain: 0.3 * lvl,
      filter: 'bandpass',
      freqStart: 3600 + Math.random() * 900,
      freqEnd: 700,
      q: 0.8,
      pan: p,
      attack: 0.002,
      reverb: 0.22,
    });
    this.noiseHit({
      time: t,
      duration: 0.05,
      gain: 0.2 * lvl,
      filter: 'highpass',
      freqStart: 4800,
      freqEnd: 2600,
      q: 0.5,
      pan: p,
      attack: 0.001,
    });
    this.tone({
      time: t,
      duration: 0.13,
      gain: 0.24 * lvl,
      type: 'triangle',
      freqStart: 190 + Math.random() * 50,
      freqEnd: 55,
      pan: p * 0.5,
      attack: 0.002,
    });
  }

  /** Tiny spark crackle. */
  playCrackle(pan = 0, level = 1) {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime + 0.004;
    this.noiseHit({
      time: t,
      duration: 0.035 + Math.random() * 0.03,
      gain: 0.09 * level,
      filter: 'highpass',
      freqStart: 3000 + Math.random() * 2000,
      freqEnd: 6000,
      q: 0.6,
      pan,
      attack: 0.001,
    });
  }

  /** Fizzing hiss + crackles for a sparkler fountain or Roman candle. */
  playFountain(pan = 0, dur = 1.2) {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime + 0.01;
    const p = Math.max(-0.8, Math.min(0.8, pan));
    this.noiseHit({
      time: t,
      duration: dur,
      gain: 0.07,
      filter: 'bandpass',
      freqStart: 1800,
      freqEnd: 5200,
      q: 0.9,
      pan: p,
      attack: 0.04,
      reverb: 0.25,
      rate: 1.35,
    });
    this.noiseHit({
      time: t,
      duration: dur,
      gain: 0.045,
      filter: 'highpass',
      freqStart: 4200,
      freqEnd: 7000,
      q: 0.6,
      pan: p * -0.6,
      attack: 0.05,
      rate: 1.1,
    });
    const pops = Math.min(12, Math.max(4, Math.round(dur * 7)));
    for (let i = 0; i < pops; i++) {
      const when = t + 0.05 + Math.random() * Math.max(0.1, dur - 0.1);
      this.noiseHit({
        time: when,
        duration: 0.03,
        gain: 0.05 + Math.random() * 0.05,
        filter: 'highpass',
        freqStart: 2800 + Math.random() * 2400,
        freqEnd: 6000,
        q: 0.7,
        pan: p + (Math.random() - 0.5) * 0.4,
        attack: 0.001,
      });
    }
  }

  /** Rising, fluttering whirr for a spinning wheel firecracker. */
  playWhir(pan = 0, dur = 1.25) {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.01;
    const p = Math.max(-0.8, Math.min(0.8, pan));
    this.noiseHit({
      time: t,
      duration: dur,
      gain: 0.055,
      filter: 'bandpass',
      freqStart: 900,
      freqEnd: 3600,
      q: 2.2,
      pan: p,
      attack: 0.03,
      reverb: 0.2,
      rate: 1.2,
    });
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(980, t + dur * 0.55);
    osc.frequency.exponentialRampToValueAtTime(540, t + dur);
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 28;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 38;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.05);
    g.gain.setValueAtTime(0.05, t + Math.max(0.08, dur - 0.18));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    const out = this.panner(p);
    g.connect(out);
    out.connect(this.sfxBus);
    this.sendToReverb(out, 0.25);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + dur + 0.05);
    lfo.stop(t + dur + 0.05);
    for (let i = 0; i < 6; i++) {
      const when = t + 0.1 + Math.random() * Math.max(0.1, dur - 0.2);
      this.noiseHit({
        time: when,
        duration: 0.04,
        gain: 0.05,
        filter: 'highpass',
        freqStart: 3000 + Math.random() * 2000,
        freqEnd: 6200,
        q: 0.6,
        pan: p + (Math.random() - 0.5) * 0.5,
        attack: 0.001,
      });
    }
  }

  // ───────────────────────────── horn / trumpet ─────────────────────────────

  /**
   * Start the non-stop celebration horn (long-press / click-and-hold). It is a
   * brassy, slightly detuned D-major chord (D4 · F#4 · A4 · D5) through a
   * resonant low-pass with vibrato, so it holds indefinitely until stopHorn().
   */
  startHorn(): boolean {
    if (!this.ready()) return false;
    if (this.horn) return true;
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    // master level for this voice — swells in quickly, then holds
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, now);
    out.gain.linearRampToValueAtTime(0.2, now + 0.055);
    out.gain.linearRampToValueAtTime(0.235, now + 0.45);

    // brass "blat": filter opens fast on the attack, then settles
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.9;
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(2500, now + 0.08);
    filter.frequency.exponentialRampToValueAtTime(1750, now + 0.55);

    // nasal mid boost that gives the sawtooth stack its trumpet character
    const formant = ctx.createBiquadFilter();
    formant.type = 'peaking';
    formant.frequency.value = 1150;
    formant.Q.value = 1.1;
    formant.gain.value = 5;

    filter.connect(formant);
    formant.connect(out);

    const pan = this.panner(0);
    out.connect(pan);
    pan.connect(this.sfxBus);
    const send = this.sendToReverb(pan, 0.32);

    // shared vibrato LFO (in cents)
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 5.6;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 6;
    lfo.connect(lfoGain);

    const notes: [number, number, OscillatorType][] = [
      [293.66, 0.42, 'sawtooth'], // D4
      [369.99, 0.3, 'sawtooth'], // F#4
      [440.0, 0.3, 'sawtooth'], // A4
      [587.33, 0.16, 'square'], // D5
    ];
    const oscs: OscillatorNode[] = [];
    for (const [freq, level, type] of notes) {
      for (const detune of [-7, 7]) {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.value = freq;
        osc.detune.value = detune;
        lfoGain.connect(osc.detune);
        const g = ctx.createGain();
        g.gain.value = level * 0.5;
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        oscs.push(osc);
      }
    }
    lfo.start(now);
    this.horn = { out, filter, formant, oscs, lfo, lfoGain, send, pan };
    return true;
  }

  /** Stop the held horn with a short, natural release. */
  stopHorn(fade = 0.14) {
    const h = this.horn;
    if (!h || !this.ctx) return;
    this.horn = null;
    const now = this.ctx.currentTime;
    const g = h.out.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.0001, g.value), now);
    g.exponentialRampToValueAtTime(0.0001, now + fade);
    const stopAt = now + fade + 0.06;
    for (const o of h.oscs) {
      try {
        o.stop(stopAt);
      } catch {
        /* already stopped */
      }
    }
    try {
      h.lfo.stop(stopAt);
    } catch {
      /* already stopped */
    }
    window.setTimeout(
      () => {
        try {
          h.out.disconnect();
          h.filter.disconnect();
          h.formant.disconnect();
          h.lfoGain.disconnect();
          h.send?.disconnect();
          h.pan.disconnect();
        } catch {
          /* already disconnected */
        }
      },
      (fade + 0.35) * 1000,
    );
  }

  /** Layered explosion thump + airy blast + crackle. */
  playBurst(pan: number, power = 1, heavy = false) {
    if (!this.ready()) return;
    const now = performance.now();
    if (now - this.lastBurstAt < 48) return;
    this.lastBurstAt = now;
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.01;
    const p = Math.max(-0.85, Math.min(0.85, pan));
    const lvl = Math.max(0.35, Math.min(1.3, power));

    this.noiseHit({
      time: t,
      duration: 1.25 + Math.random() * 0.2,
      gain: 0.42 * lvl,
      filter: 'lowpass',
      freqStart: 2400 + Math.random() * 600,
      freqEnd: 130,
      q: 0.7,
      pan: p * 0.7,
      attack: 0.008,
      reverb: 0.32,
      rate: 0.9 + Math.random() * 0.2,
    });
    this.tone({
      time: t,
      duration: 0.6,
      gain: 0.46 * lvl,
      type: 'sine',
      freqStart: 108 + Math.random() * 20,
      freqEnd: 36,
      pan: p * 0.5,
      attack: 0.006,
    });
    this.noiseHit({
      time: t,
      duration: 0.16,
      gain: 0.2 * lvl,
      filter: 'bandpass',
      freqStart: 900,
      freqEnd: 320,
      q: 0.9,
      pan: p * 0.8,
      reverb: 0.3,
    });

    // Crackling tail
    const pops = heavy ? 7 : 3;
    for (let i = 0; i < pops; i++) {
      const when = t + 0.1 + Math.random() * (heavy ? 0.9 : 0.45);
      this.noiseHit({
        time: when,
        duration: 0.045 + Math.random() * 0.04,
        gain: (0.03 + Math.random() * 0.035) * lvl,
        filter: 'highpass',
        freqStart: 2600 + Math.random() * 1500,
        freqEnd: 5200,
        q: 0.6,
        pan: p + (Math.random() - 0.5) * 0.4,
        attack: 0.002,
      });
    }
  }

  /** Cinematic whoosh + shimmer for the 2027 reveal. */
  playReveal() {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime + 0.02;
    this.noiseHit({
      time: t,
      duration: 1.15,
      gain: 0.1,
      filter: 'bandpass',
      freqStart: 260,
      freqEnd: 5200,
      q: 1.1,
      attack: 0.5,
      reverb: 0.6,
    });
    this.tone({ time: t + 0.32, duration: 2.4, gain: 0.12, freqStart: 587.33, reverb: 0.7 });
    this.tone({ time: t + 0.32, duration: 2.2, gain: 0.07, freqStart: 880, reverb: 0.7 });
    this.tone({ time: t + 0.32, duration: 2.2, gain: 0.045, freqStart: 1174.66, reverb: 0.7 });
    this.sparkleBurst(1);
  }

  /** Playful chime for clicked 3D objects. */
  playChime(index = 0) {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime + 0.005;
    const notes = [587.33, 739.99, 880, 1174.66, 1318.51, 1567.98, 1760];
    const freq = notes[Math.abs(index) % notes.length];
    this.tone({ time: t, duration: 1.1, gain: 0.09, freqStart: freq, pan: (Math.random() - 0.5) * 0.6, reverb: 0.6 });
    this.tone({ time: t, duration: 0.7, gain: 0.035, freqStart: freq * 2, reverb: 0.6 });
  }

  /** Airy pop for balloons. */
  playPop() {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime + 0.005;
    this.tone({ time: t, duration: 0.16, gain: 0.16, freqStart: 760, freqEnd: 190 });
    this.noiseHit({ time: t, duration: 0.09, gain: 0.12, filter: 'bandpass', freqStart: 1800, freqEnd: 600, q: 1.2 });
  }
}

export const audio = new AudioEngine();
