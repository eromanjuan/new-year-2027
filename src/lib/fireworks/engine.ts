import { audio } from '../audio';
import { COLOR_HEX, hexToRgb, makeGlowSprite, makeHaloSprite, type ColorKey, type RGB } from './palette';

const TAU = Math.PI * 2;
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(arr: readonly T[]): T => arr[(Math.random() * arr.length) | 0];
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

const SHOW_END = 11.4;

export type BurstKind =
  | 'peony'
  | 'chrysanthemum'
  | 'ring'
  | 'heart'
  | 'willow'
  | 'palm'
  | 'crackle'
  | 'crossette'
  | 'saturn';

/** What a click / tap in the night sky throws: 4 firecrackers + 2 rockets. */
export type SkyPick = 'string' | 'fountain' | 'spinner' | 'candle' | 'baby' | 'missile';

const SKY_PICKS: readonly SkyPick[] = ['string', 'fountain', 'spinner', 'candle', 'baby', 'missile'];

export interface BurstSpec {
  kind: BurstKind;
  colors: readonly ColorKey[];
  core?: readonly ColorKey[];
  /** fraction of the engine's reference unit (≈ min(width, 1.12·height)) */
  radius?: number;
  count?: number;
  tilt?: number;
  power?: number;
}

export interface FireworksEngineOptions {
  canvas: HTMLCanvasElement;
  flashEl?: HTMLElement | null;
  reducedMotion: boolean;
  lowPower: boolean;
  onReveal: (stage: 1 | 2 | 3) => void;
  onAutoLetter: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  drag: number;
  gravity: number;
  sprite: number;
  peak: number;
  twinkle: number;
  twSpeed: number;
  seed: number;
  emit: boolean;
  trailTimer: number;
  trailSprite: number;
  splitAt: number;
  splitCount: number;
  splitSpeed: number;
  splitSprite: number;
}

interface EmitOpts {
  drag?: number;
  gravity?: number;
  peak?: number;
  twinkle?: number;
  twSpeed?: number;
  emit?: boolean;
  trailSprite?: number;
  splitAt?: number;
  splitCount?: number;
  splitSpeed?: number;
  splitSprite?: number;
}

interface Rocket {
  x: number;
  y: number;
  x0: number;
  y0: number;
  vx: number;
  vy: number;
  g: number;
  t: number;
  T: number;
  acc: number;
  lastX: number;
  lastY: number;
  spec: BurstSpec;
  variant: 'normal' | 'baby' | 'missile' | 'mini';
}

/** A time-based continuous effect (fountain, spinner, firecracker string…). */
interface ActiveFx {
  t: number;
  dur: number;
  step: (t: number) => void;
  done?: () => void;
}

interface Flash {
  x: number;
  y: number;
  size: number;
  life: number;
  maxLife: number;
  color: ColorKey;
  peak: number;
}

interface ShowEvent {
  t: number;
  run: () => void;
}

/* ── Palette presets used by the choreography ─────────────────────────── */
const PAL = {
  gold: ['gold', 'amber', 'champagne'],
  goldLt: ['gold', 'champagne', 'ivory'],
  champagne: ['champagne', 'ivory', 'gold'],
  white: ['white', 'champagne', 'ivory'],
  silver: ['silver', 'ice', 'white'],
  fire: ['red', 'coral', 'orange'],
  rose: ['pink', 'rose', 'magenta'],
  violet: ['violet', 'purple', 'lavender'],
  ocean: ['blue', 'royal', 'azure'],
  aqua: ['cyan', 'aqua', 'azure'],
  rainbow: ['red', 'gold', 'cyan', 'pink', 'violet', 'blue', 'green'],
} as const satisfies Record<string, readonly ColorKey[]>;

const AMBIENT_COMBOS: { colors: readonly ColorKey[]; core?: readonly ColorKey[] }[] = [
  { colors: ['pink', 'magenta', 'rose'], core: ['champagne'] },
  { colors: ['blue', 'royal', 'azure'], core: ['white'] },
  { colors: ['gold', 'amber', 'champagne'], core: ['white'] },
  { colors: ['cyan', 'aqua', 'azure'], core: ['ivory'] },
  { colors: ['violet', 'purple', 'lavender'], core: ['pink'] },
  { colors: ['red', 'coral', 'orange'], core: ['gold'] },
  { colors: ['gold', 'cyan', 'pink', 'violet', 'red'], core: ['white'] },
  { colors: ['green', 'lime', 'aqua'], core: ['white'] },
];

/** Rotate a 3D vector (Euler X → Y → Z) — gives rings & hearts real depth. */
function rot3(x: number, y: number, z: number, ax: number, ay: number, az: number) {
  const cx = Math.cos(ax), sx = Math.sin(ax);
  let y1 = y * cx - z * sx;
  let z1 = y * sx + z * cx;
  const cy = Math.cos(ay), sy = Math.sin(ay);
  const x2 = x * cy + z1 * sy;
  const z2 = -x * sy + z1 * cy;
  const cz = Math.cos(az), sz = Math.sin(az);
  return { x: x2 * cz - y1 * sz, y: x2 * sz + y1 * cz, z: z2 };
}

export class FireworksEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private flashEl: HTMLElement | null;
  private opts: FireworksEngineOptions;

  private W = 1;
  private H = 1;
  private unit = 600;
  private gs = 1;

  private reducedMotion: boolean;
  private lowPower: boolean;
  private calm = false;

  private running = false;
  private raf = 0;
  private lastTs = 0;
  private time = 0;
  private showTime = 0;
  private showStart = 0;
  private hiddenAt = 0;
  private mode: 'idle' | 'show' | 'ambient' = 'idle';
  private queue: ShowEvent[] = [];
  private nextAmbient = Infinity;

  private rockets: Rocket[] = [];
  private parts: Particle[] = [];
  private pool: Particle[] = [];
  private flashes: Flash[] = [];
  private fxs: ActiveFx[] = [];
  private maxParts: number;
  private skyBag: SkyPick[] = [];
  private lastSkyPick: SkyPick | null = null;

  private sprites: HTMLCanvasElement[] = [];
  private spriteIdx = {} as Record<ColorKey, number>;
  private halos: Partial<Record<ColorKey, HTMLCanvasElement>> = {};
  private trailSprites: number[] = [];

  private baseQ: number;
  private dynQ = 1;
  private emaDt = 1 / 60;
  private perfCooldown = 40;

  private lastAliveAt = -10;
  private screenFlash = 0;
  private flashRgb: RGB = { r: 255, g: 236, b: 196 };
  private flashX = 50;
  private flashY = 40;

  constructor(options: FireworksEngineOptions) {
    this.opts = options;
    this.canvas = options.canvas;
    this.flashEl = options.flashEl ?? null;
    this.reducedMotion = options.reducedMotion;
    this.lowPower = options.lowPower;
    this.baseQ = options.lowPower ? 0.62 : 1;
    this.maxParts = options.lowPower ? 5200 : 9000;

    const ctx = this.canvas.getContext('2d', { alpha: true });
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.ctx = ctx;

    (Object.keys(COLOR_HEX) as ColorKey[]).forEach((key, i) => {
      this.spriteIdx[key] = i;
      this.sprites.push(makeGlowSprite(COLOR_HEX[key], 64));
    });
    this.trailSprites = [
      this.spriteIdx.gold,
      this.spriteIdx.champagne,
      this.spriteIdx.ivory,
      this.spriteIdx.white,
      this.spriteIdx.amber,
    ];

    this.resize();
    window.addEventListener('resize', this.onResize, { passive: true });
    window.addEventListener('orientationchange', this.onResize, { passive: true });
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  // ───────────────────────────── lifecycle ─────────────────────────────

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTs = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibility);
  }

  /** The show runs on wall-clock time (so reveals stay in sync with the score
   *  even at low frame rates) but pauses while the tab is hidden. */
  private onVisibility = () => {
    if (document.hidden) {
      this.hiddenAt = performance.now();
    } else if (this.hiddenAt) {
      const paused = (performance.now() - this.hiddenAt) / 1000;
      this.hiddenAt = 0;
      this.lastTs = 0;
      if (this.mode === 'show') this.showStart += paused;
      this.nextAmbient = Math.max(this.nextAmbient, this.time + 0.35);
    }
  };

  setReducedMotion(v: boolean) {
    this.reducedMotion = v;
  }

  setLowPower(v: boolean) {
    this.lowPower = v;
    this.baseQ = v ? 0.62 : 1;
  }

  setCalm(v: boolean) {
    this.calm = v;
  }

  private onResize = () => this.resize();

  private resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth);
    const h = Math.max(1, rect.height || window.innerHeight);
    const cap = 3000 / Math.max(w, h);
    const dpr = Math.min(window.devicePixelRatio || 1, this.lowPower ? 1.4 : 2, cap);
    this.W = w;
    this.H = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    const ctx = this.ctx;
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
    }
    this.unit = Math.min(w, h * 1.12);
    this.gs = clamp(h / 900, 0.7, 1.25);
  }

  private get q() {
    return Math.max(0.32, this.baseQ * this.dynQ * (this.reducedMotion ? 0.55 : 1));
  }

  // ───────────────────────────── public show API ─────────────────────────────

  startShow() {
    this.clearAll();
    this.mode = 'show';
    this.showTime = 0;
    this.showStart = performance.now() / 1000;
    this.queue = this.buildShow().sort((a, b) => a.t - b.t);
    this.nextAmbient = Infinity;
    audio.playSparkle(0.9);
  }

  /**
   * A random firecracker or rocket aimed wherever the visitor clicks in the
   * night sky. A shuffled bag guarantees all six picks appear in rotation:
   *   firecrackers · string, fountain, spinner, candle
   *   rockets      · baby rocket, big missile
   */
  skyClick(clientX: number, clientY: number, forced?: SkyPick) {
    if (!this.running) return;
    const kind = forced ?? this.nextSkyPick();
    const xN = clamp(clientX / this.W, 0.07, 0.93);
    const yN = clamp(clientY / this.H, 0.12, 0.88);
    const x = xN * this.W;
    const y = yN * this.H;
    switch (kind) {
      case 'string':
        this.fxString(x, clamp(y, this.H * 0.14, this.H * 0.8));
        break;
      case 'fountain':
        this.fxFountain(x, clamp(y, this.H * 0.18, this.H * 0.9));
        break;
      case 'spinner':
        this.fxSpinner(x, clamp(y, this.H * 0.2, this.H * 0.9));
        break;
      case 'candle':
        this.fxCandle(x, clamp(y, this.H * 0.32, this.H * 0.86));
        break;
      case 'baby':
        this.fireRocket(xN, clamp(yN, 0.14, 0.6), 'baby');
        break;
      case 'missile':
        this.fireRocket(xN, clamp(yN, 0.14, 0.58), 'missile');
        break;
    }
  }

  private nextSkyPick(): SkyPick {
    if (!this.skyBag.length) {
      const bag = [...SKY_PICKS];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = (Math.random() * (i + 1)) | 0;
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      // never repeat the previous pick across bag boundaries
      if (bag[bag.length - 1] === this.lastSkyPick) {
        [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
      }
      this.skyBag = bag;
    }
    const next = this.skyBag.pop()!;
    this.lastSkyPick = next;
    return next;
  }

  /** 1 · Firecracker string — a rapid chain of red & gold bangs. */
  private fxString(x: number, y: number) {
    const bangs = 9 + ((Math.random() * 4) | 0);
    const times: number[] = [];
    const offs: [number, number][] = [];
    let clock = 0.02;
    for (let i = 0; i < bangs; i++) {
      times.push(clock);
      offs.push([rand(-0.045, 0.045), rand(-0.035, 0.035)]);
      clock += rand(0.075, 0.115);
    }
    let next = 0;
    const sparkCols: ColorKey[] = ['red', 'gold', 'white', 'coral'];
    const flashCols: ColorKey[] = ['gold', 'white', 'red', 'champagne'];
    this.addFlash(x, y, this.unit * 0.12, 'gold', 0.4);
    audio.playCrackle((x / this.W) * 2 - 1, 0.7);
    this.fxs.push({
      t: 0,
      dur: clock + 0.15,
      step: (t) => {
        while (next < bangs && t >= times[next]) {
          const i = next++;
          const bx = clamp(x + offs[i][0] * this.unit, this.W * 0.04, this.W * 0.96);
          const by = clamp(y + offs[i][1] * this.unit + (i - bangs / 2) * this.H * 0.006, this.H * 0.08, this.H * 0.92);
          for (let k = 0; k < 14; k++) {
            const ang = Math.random() * TAU;
            const sp = this.unit * rand(0.045, 0.16);
            this.emit(bx, by, Math.cos(ang) * sp, Math.sin(ang) * sp, this.spriteIdx[pick(sparkCols)], rand(0.28, 0.62), rand(1.2, 2.3), {
              drag: 2.6,
              gravity: 78,
              twinkle: 0.85,
              twSpeed: rand(24, 48),
              peak: 1,
            });
          }
          // scraps of red & gold paper drifting down
          for (let k = 0; k < 4; k++) {
            const ang = rand(0, TAU);
            const sp = this.unit * rand(0.03, 0.09);
            this.emit(bx, by, Math.cos(ang) * sp, Math.sin(ang) * sp - 26, this.spriteIdx[pick(['red', 'gold'] as const)], rand(0.6, 1.05), rand(0.9, 1.5), {
              drag: 2.2,
              gravity: 135,
              twinkle: 0.25,
              twSpeed: 16,
              peak: 0.9,
            });
          }
          this.addFlash(bx, by, this.unit * (i === 0 ? 0.13 : 0.08), pick(flashCols), i === 0 ? 0.62 : 0.5);
          this.screenPulse(bx, by, 'champagne', 0.03);
          audio.playBang((bx / this.W) * 2 - 1, i === 0 ? 1 : rand(0.7, 0.95));
        }
      },
    });
  }

  /** 2 · Sparkler fountain — a cone of golden sparks fizzing upward. */
  private fxFountain(x: number, y: number) {
    const dur = rand(1.15, 1.45);
    const cols: ColorKey[] = Math.random() < 0.35 ? ['silver', 'ice', 'white', 'champagne'] : ['gold', 'champagne', 'amber', 'white'];
    let next = 0;
    let nextCrackle = 0.06;
    let nextFlash = 0;
    const pan = (x / this.W) * 2 - 1;
    audio.playFountain(pan, dur);
    this.fxs.push({
      t: 0,
      dur,
      step: (t) => {
        const fade = t < dur - 0.3 ? 1 : Math.max(0, (dur - t) / 0.3);
        while (t >= next) {
          next += 0.018;
          for (let k = 0; k < 2; k++) {
            const ang = -Math.PI / 2 + rand(-0.42, 0.42);
            const sp = this.unit * rand(0.3, 0.72) * (0.55 + 0.45 * fade);
            this.emit(x + rand(-3, 3), y + rand(-2, 2), Math.cos(ang) * sp, Math.sin(ang) * sp, this.spriteIdx[pick(cols)], rand(0.55, 1.05), rand(1.1, 2.0), {
              drag: 1.15,
              gravity: 250,
              twinkle: rand(0.45, 0.9),
              twSpeed: rand(18, 40),
              peak: 1,
            });
          }
        }
        if (t >= nextFlash) {
          nextFlash += 0.16;
          this.addFlash(x, y, this.unit * 0.15, pick(cols), 0.34 * fade);
        }
        if (t >= nextCrackle) {
          nextCrackle += rand(0.07, 0.15);
          audio.playCrackle(pan, 0.55);
        }
      },
    });
  }

  /** 3 · Ground spinner — a whirling pinwheel of sparks. */
  private fxSpinner(x: number, y: number) {
    const dur = rand(1.15, 1.5);
    const spin = rand(15, 20) * (Math.random() < 0.5 ? -1 : 1);
    const cols: ColorKey[] = Math.random() < 0.5 ? ['gold', 'champagne', 'white', 'amber'] : ['cyan', 'aqua', 'white', 'ice'];
    const pan = (x / this.W) * 2 - 1;
    let next = 0;
    let nextFlash = 0;
    audio.playWhir(pan, dur);
    this.fxs.push({
      t: 0,
      dur,
      step: (t) => {
        const fade = t < dur - 0.25 ? 1 : Math.max(0, (dur - t) / 0.25);
        while (t >= next) {
          next += 0.012;
          const a = t * spin;
          const dir = spin > 0 ? 1 : -1;
          const sp = this.unit * rand(0.24, 0.5) * (0.5 + 0.5 * fade);
          const ox = Math.cos(a);
          const oy = Math.sin(a);
          const tx = -oy * dir;
          const ty = ox * dir;
          this.emit(
            x + ox * this.unit * 0.025,
            y + oy * this.unit * 0.018,
            tx * sp + ox * sp * 0.45 + rand(-18, 18),
            ty * sp + oy * sp * 0.3 - this.unit * 0.03 + rand(-14, 14),
            this.spriteIdx[pick(cols)],
            rand(0.35, 0.72),
            rand(1.1, 2.0),
            { drag: 2.0, gravity: 130, twinkle: rand(0.5, 0.9), twSpeed: rand(20, 46), peak: 1 },
          );
        }
        if (t >= nextFlash) {
          nextFlash += 0.13;
          this.addFlash(x, y, this.unit * rand(0.09, 0.15), pick(cols), 0.3 * fade);
        }
      },
      done: () => {
        for (let k = 0; k < 24; k++) {
          const ang = Math.random() * TAU;
          const sp = this.unit * rand(0.12, 0.3);
          this.emit(x, y, Math.cos(ang) * sp, Math.sin(ang) * sp, this.spriteIdx[pick(cols)], rand(0.4, 0.8), rand(1.3, 2.2), {
            drag: 2.2,
            gravity: 95,
            twinkle: 0.7,
            twSpeed: 30,
            peak: 1,
          });
        }
        this.addFlash(x, y, this.unit * 0.2, pick(cols), 0.5);
        audio.playCrackle(pan, 1);
      },
    });
  }

  /** 4 · Roman candle — a stick of mini comets popping upward one by one. */
  private fxCandle(x: number, y: number) {
    const shots = 5 + ((Math.random() * 2) | 0);
    const pal = pick(AMBIENT_COMBOS);
    const times: number[] = [];
    let clock = 0;
    for (let i = 0; i < shots; i++) {
      times.push(clock);
      clock += rand(0.19, 0.25);
    }
    let next = 0;
    this.addFlash(x, y, this.unit * 0.12, 'gold', 0.45);
    audio.playFountain((x / this.W) * 2 - 1, clock + 0.05);
    this.fxs.push({
      t: 0,
      dur: clock + 0.05,
      step: (t) => {
        while (next < shots && t >= times[next]) {
          const i = next++;
          const alt = i % 2 === 0;
          const spec: BurstSpec = {
            kind: pick<BurstKind>(['peony', 'ring', 'chrysanthemum']),
            colors: alt ? pal.colors : [pal.colors[pal.colors.length - 1]],
            core: alt ? pal.core : ['white', 'champagne'],
            radius: rand(0.085, 0.12),
            count: 70,
            tilt: rand(-0.9, 0.9),
            power: 0.55,
          };
          this.launchComet(x + rand(-8, 8), y, spec);
        }
      },
    });
  }

  /** Rockets fired from the ground at a sky position: baby rocket or big missile. */
  private fireRocket(targetXN: number, targetYN: number, variant: 'baby' | 'missile') {
    const combo = pick(AMBIENT_COMBOS);
    if (variant === 'baby') {
      const shape = pick<BurstKind>(['peony', 'ring', 'chrysanthemum', 'crackle', 'crossette']);
      const spec: BurstSpec = {
        kind: shape,
        colors: combo.colors,
        core: combo.core,
        radius: shape === 'crossette' ? rand(0.11, 0.14) : rand(0.12, 0.16),
        count: shape === 'crossette' ? 16 : shape === 'crackle' ? 130 : 135,
        tilt: rand(-0.9, 0.9),
        power: 0.8,
      };
      this.launch(targetXN, targetYN, spec, clamp(targetXN + rand(-0.14, 0.14), 0.04, 0.96), 'baby');
      return;
    }
    const shape = pick<BurstKind>(['saturn', 'chrysanthemum', 'peony', 'willow', 'heart']);
    const bigPalettes: readonly (readonly ColorKey[])[] = [PAL.gold, PAL.fire, PAL.aqua, PAL.rose, PAL.violet, PAL.rainbow, PAL.ocean];
    const spec: BurstSpec = {
      kind: shape,
      colors: pick(bigPalettes),
      core: shape === 'heart' ? ['champagne', 'white'] : ['white', 'champagne'],
      radius: shape === 'heart' ? 0.22 : rand(0.24, 0.3),
      count: shape === 'willow' ? 210 : 290,
      tilt: rand(-0.85, 0.85),
      power: 1.3,
    };
    // big missiles fire from nearer the centre so they arc dramatically across the sky
    this.launch(targetXN, targetYN, spec, clamp(0.5 + rand(-0.3, 0.3), 0.08, 0.92), 'missile');
  }

  /** Instant mini-firework at a screen position (clicked 3D objects). */
  celebrateAt(clientX: number, clientY: number, colors: ColorKey[], power = 0.5) {
    if (!this.running) return;
    const x = clientX;
    const y = clientY;
    const spec: BurstSpec = {
      kind: Math.random() < 0.45 ? 'ring' : 'peony',
      colors,
      core: ['white', 'champagne'],
      radius: rand(0.085, 0.115),
      count: 80,
      tilt: rand(-0.9, 0.9),
      power,
    };
    this.spawnBurst(x, y, spec, 0.55);
  }

  private clearAll() {
    while (this.parts.length) this.pool.push(this.parts.pop()!);
    this.rockets.length = 0;
    this.flashes.length = 0;
    this.fxs.length = 0;
    this.screenFlash = 0;
    this.lastAliveAt = -10;
    if (this.flashEl) this.flashEl.style.opacity = '0';
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.restore();
  }

  // ───────────────────────────── frame loop ─────────────────────────────

  private frame = (ts: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);
    if (!this.lastTs) this.lastTs = ts;
    const raw = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    const dt = clamp(raw, 0, 0.034);
    if (dt <= 0) return;
    this.update(dt);
    // Skip canvas work entirely while the sky is idle so the landing screen
    // stays buttery smooth, but keep fading briefly after the last spark dies.
    const alive = this.parts.length > 0 || this.rockets.length > 0 || this.flashes.length > 0;
    if (alive) this.lastAliveAt = this.time;
    if (alive || this.time - this.lastAliveAt < 1.3 || this.screenFlash > 0.011) {
      this.draw(dt);
    }
  };

  private update(dt: number) {
    this.time += dt;

    if (this.mode === 'show') {
      this.showTime = Math.max(this.showTime, performance.now() / 1000 - this.showStart);
      while (this.queue.length && this.queue[0].t <= this.showTime) {
        this.queue.shift()!.run();
      }
      if (this.showTime >= SHOW_END) {
        this.mode = 'ambient';
        this.nextAmbient = this.time + 0.5;
      }
    } else if (this.mode === 'ambient' && !this.reducedMotion && this.time >= this.nextAmbient) {
      this.ambientLaunch();
      const base = this.calm ? rand(2.4, 4.0) : rand(1.25, 2.5);
      this.nextAmbient = this.time + base * (this.lowPower ? 1.2 : 1);
    }

    // continuous visitor-launched effects (firecracker strings, fountains, spinners…)
    for (let i = this.fxs.length - 1; i >= 0; i--) {
      const fx = this.fxs[i];
      fx.t += dt;
      fx.step(Math.min(fx.t, fx.dur));
      if (fx.t >= fx.dur) {
        fx.done?.();
        this.fxs.splice(i, 1);
      }
    }

    this.updateRockets(dt);
    this.updateParticles(dt);

    // flashes
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.life += dt;
      if (f.life >= f.maxLife) {
        this.flashes[i] = this.flashes[this.flashes.length - 1];
        this.flashes.pop();
      }
    }

    // screen flash decay + DOM overlay
    this.screenFlash *= Math.exp(-dt * 4.6);
    if (this.flashEl) {
      const opacity = this.reducedMotion ? 0 : Math.min(1, this.screenFlash);
      this.flashEl.style.opacity = opacity > 0.012 ? opacity.toFixed(3) : '0';
    }

    // adaptive quality — keeps the show smooth on slower GPUs
    this.emaDt += (dt - this.emaDt) * 0.055;
    if (--this.perfCooldown <= 0) {
      if (this.emaDt > 0.0238) {
        this.dynQ = Math.max(0.45, this.dynQ * 0.8);
        this.perfCooldown = 90;
      } else if (this.emaDt < 0.0188 && this.dynQ < 1) {
        this.dynQ = Math.min(1, this.dynQ * 1.05);
        this.perfCooldown = 160;
      } else {
        this.perfCooldown = 24;
      }
    }
  }

  private updateRockets(dt: number) {
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.t += dt;
      const t = Math.min(r.t, r.T);
      const x = r.x0 + r.vx * t;
      const y = r.y0 + r.vy * t + 0.5 * r.g * t * t;

      r.acc += dt;
      const v = r.variant;
      const interval = v === 'missile' ? 0.008 : v === 'baby' ? 0.013 : 0.011;
      const maxSteps = v === 'missile' ? 5 : 3;
      let guard = 0;
      while (r.acc >= interval && guard++ < maxSteps) {
        r.acc -= interval;
        const spread = v === 'missile' ? 36 : v === 'baby' ? 16 : 24;
        const fall = v === 'missile' ? 78 : v === 'baby' ? 34 : 55;
        const dx = (x - r.lastX) * 0.18 + rand(-spread, spread);
        const dy = (y - r.lastY) * 0.18 + rand(fall * 0.35, fall);
        this.emit(
          x + rand(-1.5, 1.5),
          y + rand(-1.5, 1.5),
          dx,
          dy,
          pick(this.trailSprites),
          v === 'missile' ? rand(0.45, 0.9) : v === 'baby' ? rand(0.22, 0.5) : rand(0.3, 0.68),
          v === 'missile' ? rand(1.4, 2.4) : v === 'baby' ? rand(0.8, 1.4) : rand(1.0, 1.8),
          {
            drag: v === 'baby' ? 1.5 : 1.8,
            gravity: v === 'missile' ? 34 : 42,
            twinkle: v === 'missile' ? 0.35 : 0.55,
            twSpeed: 24,
            peak: v === 'missile' ? 1 : 0.9,
          },
        );
        // thick silver spark-smoke plume behind the big missile
        if (v === 'missile') {
          this.emit(
            x + rand(-5, 5),
            y + rand(-2, 7),
            rand(-28, 28) + (x - r.lastX) * 0.12,
            rand(16, 58),
            this.spriteIdx[pick(['silver', 'ice', 'white'] as const)],
            rand(0.75, 1.35),
            rand(1.5, 2.7),
            { drag: 2.4, gravity: 16, twinkle: 0.2, twSpeed: 14, peak: 0.42 },
          );
        }
      }
      r.lastX = x;
      r.lastY = y;
      r.x = x;
      r.y = y;

      if (r.t >= r.T) {
        this.rockets.splice(i, 1);
        this.spawnBurst(x, y, r.spec);
      }
    }
  }

  private updateParticles(dt: number) {
    const parts = this.parts;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.release(i);
        continue;
      }
      if (p.splitAt > 0 && p.life >= p.splitAt) {
        this.split(p);
        this.release(i);
        continue;
      }
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vy *= damp;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.emit) {
        p.trailTimer += dt;
        let guard = 0;
        while (p.trailTimer >= 0.012 && guard++ < 2) {
          p.trailTimer -= 0.012;
          this.emit(p.x + rand(-1.5, 1.5), p.y + rand(-1.5, 1.5), p.vx * 0.07 + rand(-20, 20), p.vy * 0.07 + rand(-20, 20) + 12, p.trailSprite, rand(0.32, 0.62), rand(1.1, 1.9), {
            drag: 1.9,
            gravity: 48,
            twinkle: 0.62,
            twSpeed: rand(18, 30),
            peak: 0.9,
          });
        }
      }

      // recycle anything that drifted far outside the viewport
      if (p.x < -160 || p.x > this.W + 160 || p.y > this.H + 140) {
        this.release(i);
      }
    }
  }

  private release(i: number) {
    const parts = this.parts;
    const p = parts[i];
    const last = parts.pop()!;
    if (i < parts.length) parts[i] = last;
    this.pool.push(p);
  }

  private emit(x: number, y: number, vx: number, vy: number, sprite: number, life: number, size: number, o?: EmitOpts): Particle | null {
    if (this.parts.length >= this.maxParts) return null;
    let p = this.pool.pop();
    if (!p) {
      p = {
        x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 1, drag: 1.6, gravity: 0, sprite: 0, peak: 1,
        twinkle: 0, twSpeed: 10, seed: 0, emit: false, trailTimer: 0, trailSprite: 0, splitAt: 0, splitCount: 0, splitSpeed: 0, splitSprite: 0,
      };
    }
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.life = 0;
    p.maxLife = life;
    p.size = size;
    p.drag = o?.drag ?? 1.6;
    p.gravity = (o?.gravity ?? 48) * this.gs;
    p.sprite = sprite;
    p.peak = o?.peak ?? 1;
    p.twinkle = o?.twinkle ?? 0.25;
    p.twSpeed = o?.twSpeed ?? 12;
    p.seed = Math.random() * 100;
    p.emit = o?.emit ?? false;
    p.trailTimer = 0;
    p.trailSprite = o?.trailSprite ?? sprite;
    p.splitAt = o?.splitAt ?? 0;
    p.splitCount = o?.splitCount ?? 0;
    p.splitSpeed = o?.splitSpeed ?? 0;
    p.splitSprite = o?.splitSprite ?? sprite;
    this.parts.push(p);
    return p;
  }

  private split(p: Particle) {
    const base = Math.atan2(p.vy, p.vx);
    const n = p.splitCount;
    for (let k = 0; k < n; k++) {
      const ang =
        n === 4
          ? base + Math.PI / 4 + (k * Math.PI) / 2 + rand(-0.12, 0.12)
          : base + (k / n) * TAU + rand(-0.3, 0.3);
      const sp = p.splitSpeed * this.gs * rand(0.72, 1.18);
      this.emit(
        p.x,
        p.y,
        p.vx * 0.22 + Math.cos(ang) * sp,
        p.vy * 0.22 + Math.sin(ang) * sp,
        p.splitSprite,
        rand(0.55, 1.0),
        rand(2.0, 2.8),
        { drag: 1.85, gravity: 52, twinkle: 0.45, twSpeed: rand(16, 32), peak: 0.95 },
      );
    }
  }

  private addFlash(x: number, y: number, size: number, color: ColorKey, peak: number) {
    if (this.reducedMotion) return;
    if (this.flashes.length > 20) this.flashes.shift();
    this.flashes.push({ x, y, size, life: 0, maxLife: rand(0.34, 0.46), color, peak });
  }

  private screenPulse(x: number, y: number, color: ColorKey, strength: number) {
    if (this.reducedMotion) return;
    this.screenFlash = Math.min(1.05, this.screenFlash + strength);
    this.flashRgb = hexToRgb(COLOR_HEX[color]);
    this.flashX = clamp((x / this.W) * 100, 8, 92);
    this.flashY = clamp((y / this.H) * 100, 8, 92);
    const el = this.flashEl;
    if (el) {
      el.style.setProperty('--flash-x', `${this.flashX.toFixed(1)}%`);
      el.style.setProperty('--flash-y', `${this.flashY.toFixed(1)}%`);
      el.style.setProperty('--flash-rgb', `${this.flashRgb.r},${this.flashRgb.g},${this.flashRgb.b}`);
    }
  }

  private halo(color: ColorKey): HTMLCanvasElement {
    let h = this.halos[color];
    if (!h) {
      h = makeHaloSprite(COLOR_HEX[color], 128);
      this.halos[color] = h;
    }
    return h;
  }

  // ───────────────────────────── drawing ─────────────────────────────

  private draw(dt: number) {
    const ctx = this.ctx;
    const { W, H } = this;

    // Fade previous frame → luminous trails that live on the transparent canvas.
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = 1;
    ctx.fillStyle = `rgba(0,0,0,${1 - Math.exp(-dt * 7.2)})`;
    ctx.fillRect(0, 0, W, H);

    ctx.globalCompositeOperation = 'lighter';

    const sprites = this.sprites;
    const parts = this.parts;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      const t = p.life / p.maxLife;
      let a = p.peak;
      if (p.life < 0.045) a *= p.life / 0.045;
      if (t > 0.5) {
        const f = 1 - (t - 0.5) / 0.5;
        a *= f * f;
      }
      if (p.twinkle > 0) {
        const s = Math.sin(p.seed + p.life * p.twSpeed);
        if (s < -0.05) a *= 1 - p.twinkle * Math.min(1, (-0.05 - s) * 4);
      }
      if (a < 0.014) continue;
      const d = p.size * 7.4 * (0.6 + 0.4 * (1 - t));
      ctx.globalAlpha = a > 1 ? 1 : a;
      ctx.drawImage(sprites[p.sprite], p.x - d * 0.5, p.y - d * 0.5, d, d);
    }

    // Rocket heads
    const white = sprites[this.spriteIdx.white];
    const gold = sprites[this.spriteIdx.gold];
    for (let i = 0; i < this.rockets.length; i++) {
      const r = this.rockets[i];
      const big = r.variant === 'missile';
      const small = r.variant === 'baby' || r.variant === 'mini';
      const gs = big ? 66 : small ? 34 : 48;
      const ws = big ? 30 : small ? 15 : 22;
      ctx.globalAlpha = 0.9;
      ctx.drawImage(gold, r.x - gs * 0.5, r.y - gs * 0.5, gs, gs);
      ctx.globalAlpha = 1;
      ctx.drawImage(white, r.x - ws * 0.5, r.y - ws * 0.5, ws, ws);
    }

    // Burst flash blooms
    for (let i = 0; i < this.flashes.length; i++) {
      const f = this.flashes[i];
      const t = f.life / f.maxLife;
      const a = (1 - t) * (1 - t) * f.peak;
      const d = f.size * (0.7 + 0.6 * t);
      ctx.globalAlpha = Math.min(1, a);
      ctx.drawImage(this.halo(f.color), f.x - d * 0.5, f.y - d * 0.5, d, d);
    }

    ctx.globalAlpha = 1;
  }

  // ───────────────────────────── rockets & bursts ─────────────────────────────

  private launch(targetXN: number, targetYN: number, spec: BurstSpec, fromXN?: number, variant: Rocket['variant'] = 'normal') {
    const tx = clamp(targetXN, 0.04, 0.96) * this.W;
    const ty = clamp(targetYN, 0.07, 0.64) * this.H;
    const x0 = clamp(fromXN ?? targetXN + rand(-0.18, 0.18), 0.03, 0.97) * this.W;
    const y0 = this.H + 14;
    const g = (variant === 'missile' ? 172 : 190) * this.gs;
    const T =
      variant === 'baby'
        ? rand(0.58, 0.74)
        : variant === 'missile'
          ? rand(0.95, 1.15)
          : rand(0.8, 0.93) + Math.max(0, 0.52 - targetYN) * 0.22;
    const vx = (tx - x0) / T;
    const vy = (ty - y0 - 0.5 * g * T * T) / T;
    this.rockets.push({ x: x0, y: y0, x0, y0, vx, vy, g, t: 0, T, acc: 0, lastX: x0, lastY: y0, spec, variant });
    audio.playLaunch((x0 / this.W) * 2 - 1, variant);
  }

  /** Tiny upward comet fired from a Roman candle at (x, y). */
  private launchComet(x: number, y: number, spec: BurstSpec) {
    const angle = rand(-0.3, 0.3);
    const speed = this.unit * rand(0.58, 0.82);
    const T = rand(0.42, 0.55);
    const g = 160 * this.gs;
    const vx = Math.sin(angle) * speed;
    const vy = -Math.cos(angle) * speed;
    this.rockets.push({ x, y, x0: x, y0: y, vx, vy, g, t: 0, T, acc: 0, lastX: x, lastY: y, spec, variant: 'mini' });
    audio.playLaunch((x / this.W) * 2 - 1, 'mini');
  }

  private spawnBurst(x: number, y: number, spec: BurstSpec, flashScale = 1) {
    const radius = (spec.radius ?? 0.22) * this.unit;
    const power = spec.power ?? 0.85;

    switch (spec.kind) {
      case 'peony':
        this.burstPeony(x, y, spec.colors, spec.core, radius, spec.count ?? 190, false);
        break;
      case 'chrysanthemum':
        this.burstPeony(x, y, spec.colors, spec.core, radius, spec.count ?? 200, true);
        break;
      case 'ring':
        this.burstRing(x, y, spec.colors, spec.core, radius, spec.count ?? 120, spec.tilt ?? 0.55);
        break;
      case 'heart':
        this.burstHeart(x, y, spec.colors, spec.core, radius, spec.count ?? 200, spec.tilt ?? rand(-0.14, 0.14));
        break;
      case 'willow':
        this.burstWillow(x, y, spec.colors, radius, spec.count ?? 165);
        break;
      case 'palm':
        this.burstPalm(x, y, spec.colors, radius, spec.count ? Math.round(spec.count / 12) : 13);
        break;
      case 'crackle':
        this.burstCrackle(x, y, spec.colors, radius, spec.count ?? 180);
        break;
      case 'crossette':
        this.burstCrossette(x, y, spec.colors, radius, spec.count ?? 24);
        break;
      case 'saturn':
        this.burstSaturn(x, y, spec.colors, spec.core, radius, spec.count ?? 230, spec.tilt ?? 0.9);
        break;
    }

    const haloCol = (spec.core && spec.core[0]) || spec.colors[0];
    this.addFlash(x, y, radius * 3.1 * flashScale, haloCol, 0.55 * power * flashScale);
    this.screenPulse(x, y, spec.colors[0], 0.3 * power * flashScale);
    const heavy = spec.kind === 'willow' || spec.kind === 'saturn' || power >= 1.05;
    audio.playBurst((x / this.W) * 2 - 1, power, heavy);
  }

  private burstPeony(
    x: number, y: number, colors: readonly ColorKey[], core: readonly ColorKey[] | undefined,
    radius: number, count: number, chrys: boolean,
  ) {
    const q = this.q;
    const n = Math.max(8, Math.round(count * q));
    const k = 1.72;
    const L = chrys ? 2.1 : 1.55;
    const v0 = (radius * k) / (1 - Math.exp(-k * L));
    const cols = colors.map((c) => this.spriteIdx[c]);

    for (let i = 0; i < n; i++) {
      const ang = Math.random() * TAU;
      const rr = chrys ? rand(0.82, 1.02) : Math.pow(Math.random(), 0.55) * 0.92 + 0.08;
      const sp = v0 * rr;
      this.emit(x, y, Math.cos(ang) * sp, Math.sin(ang) * sp, pick(cols), L * rand(0.82, 1.16), rand(1.7, 2.6), {
        drag: k,
        gravity: chrys ? 42 : 38,
        twinkle: chrys ? rand(0.4, 0.7) : rand(0.18, 0.42),
        twSpeed: rand(9, 23),
        peak: rand(0.85, 1),
      });
    }

    if (core) {
      const cores = core.map((c) => this.spriteIdx[c]);
      const n2 = Math.max(6, Math.round(n * 0.32));
      const k2 = 2.1;
      const L2 = L * 0.78;
      const v2 = (radius * 0.42 * k2) / (1 - Math.exp(-k2 * L2));
      for (let i = 0; i < n2; i++) {
        const ang = Math.random() * TAU;
        const sp = v2 * Math.sqrt(Math.random());
        this.emit(x, y, Math.cos(ang) * sp, Math.sin(ang) * sp, pick(cores), L2 * rand(0.8, 1.1), rand(1.5, 2.2), {
          drag: k2,
          gravity: 30,
          twinkle: 0.55,
          twSpeed: rand(18, 34),
          peak: 1,
        });
      }
    }

    if (chrys) {
      const n3 = Math.max(4, Math.round(n * 0.22));
      const spark = this.spriteIdx.champagne;
      for (let i = 0; i < n3; i++) {
        const ang = Math.random() * TAU;
        const sp = v0 * rand(0.45, 0.95);
        this.emit(x, y, Math.cos(ang) * sp, Math.sin(ang) * sp, spark, L * rand(0.65, 1.05), rand(1.0, 1.6), {
          drag: 2.0,
          gravity: 46,
          twinkle: 0.9,
          twSpeed: rand(22, 48),
          peak: 1,
        });
      }
    }
  }

  private burstRing(
    x: number, y: number, colors: readonly ColorKey[], core: readonly ColorKey[] | undefined,
    radius: number, count: number, tilt: number,
  ) {
    const q = this.q;
    const n = Math.max(12, Math.round(count * q));
    const k = 1.68;
    const L = 1.5;
    const v0 = (radius * k) / (1 - Math.exp(-k * L));
    const cols = colors.map((c) => this.spriteIdx[c]);

    const ax = tilt;
    const ay = tilt * 0.6 + 0.4;
    const az = -0.22;
    const u = rot3(1, 0, 0, ax, ay, az);
    const v = rot3(0, 1, 0, ax, ay, az);

    for (let i = 0; i < n; i++) {
      const ang = (i / n) * TAU + rand(-0.02, 0.02);
      const off = rand(-0.05, 0.05);
      const dx = u.x * Math.cos(ang) + v.x * Math.sin(ang) + off * u.x;
      const dy = u.y * Math.cos(ang) + v.y * Math.sin(ang) + off * v.y;
      const sp = v0 * rand(0.95, 1.04);
      this.emit(x, y, dx * sp, dy * sp, pick(cols), L * rand(0.88, 1.12), rand(2.0, 2.7), {
        drag: k,
        gravity: 30,
        twinkle: rand(0.25, 0.5),
        twSpeed: rand(10, 22),
        peak: 1,
      });
    }

    // shimmering thickness cloud
    const extra = Math.round(n * 0.16);
    for (let i = 0; i < extra; i++) {
      const ang = Math.random() * TAU;
      const off = rand(-0.11, 0.11);
      const dx = u.x * Math.cos(ang) + v.x * Math.sin(ang) + off * u.x;
      const dy = u.y * Math.cos(ang) + v.y * Math.sin(ang) + off * v.y;
      const sp = v0 * rand(0.88, 1.02);
      this.emit(x, y, dx * sp, dy * sp, pick(cols), L * rand(0.7, 1.0), rand(1.1, 1.6), {
        drag: k,
        gravity: 34,
        twinkle: 0.85,
        twSpeed: rand(20, 40),
        peak: 1,
      });
    }

    if (core) {
      this.burstPeony(x, y, core, undefined, radius * 0.4, Math.max(26, count * 0.42), false);
    }
  }

  private burstHeart(
    x: number, y: number, colors: readonly ColorKey[], core: readonly ColorKey[] | undefined,
    radius: number, count: number, tilt: number,
  ) {
    const q = this.q;
    const k = 1.62;
    const L = 1.62;
    const v0 = (radius * k) / (1 - Math.exp(-k * L));
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);

    const layer = (scale: number, colKeys: readonly ColorKey[], num: number, thick: number) => {
      const cols = colKeys.map((c) => this.spriteIdx[c]);
      const v = v0 * scale;
      for (let i = 0; i < num; i++) {
        const t = (i / num) * TAU + rand(-0.025, 0.025);
        const s = Math.sin(t);
        const hx = 16 * s * s * s;
        const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        const dx = hx / 17;
        const dy = -((hy + 2.6) / 17);
        const rx = dx * ct - dy * st + rand(-thick, thick);
        const ry = dx * st + dy * ct + rand(-thick, thick);
        const sp = v * rand(0.96, 1.04);
        this.emit(x, y, rx * sp, ry * sp, pick(cols), L * rand(0.86, 1.12), rand(2.0, 2.8), {
          drag: k,
          gravity: 28,
          twinkle: rand(0.2, 0.42),
          twSpeed: rand(10, 20),
          peak: 1,
        });
      }
    };

    const n = Math.max(24, Math.round((count * q) / 0.98));
    layer(1, colors, Math.round(n * 0.62), 0.022);
    if (core) layer(0.52, core, Math.round(n * 0.36), 0.03);
    this.burstCrackle(x, y, ['champagne', 'white'], radius * 0.3, 30);
  }

  private burstWillow(x: number, y: number, colors: readonly ColorKey[], radius: number, count: number) {
    const q = this.q;
    const k = 1.12;
    const L = 3.0;
    const v0 = (radius * k) / (1 - Math.exp(-k * L));
    const cols = colors.map((c) => this.spriteIdx[c]);
    const n = Math.max(16, Math.round(count * q));
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * TAU;
      const rr = 0.22 + 0.78 * Math.sqrt(Math.random());
      const sp = v0 * rr * rand(0.92, 1.04);
      this.emit(x, y, Math.cos(ang) * sp, Math.sin(ang) * sp, pick(cols), L * rand(0.72, 1.14), rand(1.35, 2.1), {
        drag: k,
        gravity: 76,
        twinkle: rand(0.75, 0.98),
        twSpeed: rand(14, 36),
        peak: 0.94,
      });
    }
    this.burstCrackle(x, y, ['champagne', 'white'], radius * 0.32, 36);
  }

  private burstPalm(x: number, y: number, colors: readonly ColorKey[], radius: number, branches: number) {
    const q = this.q;
    const k = 1.2;
    const L = 1.55;
    const v0 = (radius * k) / (1 - Math.exp(-k * L));
    const cols = colors.map((c) => this.spriteIdx[c]);
    const b = Math.max(5, Math.round(branches * Math.min(1, q + 0.12)));
    const spark = this.spriteIdx.champagne;
    for (let i = 0; i < b; i++) {
      const ang = (i / b) * TAU + rand(-0.13, 0.13);
      const sp = v0 * rand(0.82, 1.1);
      const life = L * rand(0.86, 1.08);
      this.emit(x, y, Math.cos(ang) * sp, Math.sin(ang) * sp, pick(cols), life, 3.0, {
        drag: 1.05,
        gravity: 74,
        twinkle: 0.2,
        twSpeed: 12,
        peak: 1,
        emit: true,
        trailSprite: spark,
        splitAt: life * 0.8,
        splitCount: 7,
        splitSpeed: 92,
        splitSprite: spark,
      });
    }
    this.burstPeony(x, y, colors, undefined, radius * 0.3, 46, false);
  }

  private burstCrackle(x: number, y: number, colors: readonly ColorKey[], radius: number, count: number) {
    const q = this.q;
    const k = 2.2;
    const L = 1.25;
    const v0 = (radius * k) / (1 - Math.exp(-k * L));
    const cols = colors.map((c) => this.spriteIdx[c]);
    const n = Math.max(8, Math.round(count * q));
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * TAU;
      const sp = v0 * (0.1 + 0.9 * Math.sqrt(Math.random()));
      this.emit(x, y, Math.cos(ang) * sp, Math.sin(ang) * sp, pick(cols), L * rand(0.55, 1.2), rand(1.0, 1.75), {
        drag: k,
        gravity: 44,
        twinkle: rand(0.88, 1),
        twSpeed: rand(22, 62),
        peak: 1,
      });
    }
  }

  private burstCrossette(x: number, y: number, colors: readonly ColorKey[], radius: number, count: number) {
    const q = this.q;
    const k = 1.55;
    const L = 1.12;
    const v0 = (radius * k) / (1 - Math.exp(-k * L));
    const n = Math.max(6, Math.round(count * q));
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * TAU + rand(-0.06, 0.06);
      const sp = v0 * rand(0.88, 1.06);
      const col = this.spriteIdx[colors[i % colors.length]];
      const splitCol = this.spriteIdx[colors[(i + 1) % colors.length]];
      const life = L * rand(0.88, 1.04);
      this.emit(x, y, Math.cos(ang) * sp, Math.sin(ang) * sp, col, life, 2.8, {
        drag: 1.45,
        gravity: 38,
        twinkle: 0.15,
        twSpeed: 12,
        peak: 1,
        splitAt: life * 0.68,
        splitCount: 4,
        splitSpeed: rand(115, 155),
        splitSprite: splitCol,
      });
    }
  }

  private burstSaturn(
    x: number, y: number, colors: readonly ColorKey[], core: readonly ColorKey[] | undefined,
    radius: number, count: number, tilt: number,
  ) {
    this.burstPeony(x, y, core ?? colors, undefined, radius * 0.6, Math.round(count * 0.72), false);
    this.burstRing(x, y, colors, undefined, radius * 1.1, Math.round(count * 0.5), tilt);
    this.burstCrackle(x, y, ['white', 'champagne'], radius * 0.48, 36);
  }

  // ───────────────────────────── choreography ─────────────────────────────

  private revealEffect() {
    const cx = this.W * 0.5;
    const cy = this.H * 0.5;
    this.addFlash(cx, cy, this.unit * 1.15, 'gold', 0.9);
    this.addFlash(cx, cy, this.unit * 0.55, 'white', 0.8);
    this.screenPulse(cx, this.H * 0.45, 'champagne', 0.95);
    audio.playReveal();
  }

  private buildShow(): ShowEvent[] {
    const q: ShowEvent[] = [];
    const at = (t: number, run: () => void) => q.push({ t, run });
    const R = (t: number, xN: number, yN: number, spec: BurstSpec, fromX?: number) =>
      at(t, () => this.launch(xN, yN, spec, fromX));

    const slim = this.lowPower || this.reducedMotion;

    // ACT I — the sky wakes up
    R(0.12, 0.5, 0.27, { kind: 'peony', colors: PAL.goldLt, core: ['white', 'champagne'], radius: 0.27, count: 240, power: 1.1 }, 0.5);
    R(0.34, 0.21, 0.33, { kind: 'ring', colors: ['cyan', 'aqua'], core: ['ice', 'white'], radius: 0.19, count: 120, tilt: 0.75, power: 0.8 }, 0.13);
    R(0.48, 0.79, 0.3, { kind: 'peony', colors: ['pink', 'magenta', 'rose'], core: ['ivory'], radius: 0.21, count: 180 }, 0.87);
    R(0.94, 0.35, 0.2, { kind: 'chrysanthemum', colors: PAL.ocean, core: ['white', 'ice'], radius: 0.22, count: 200 }, 0.27);
    R(1.04, 0.66, 0.19, { kind: 'peony', colors: PAL.fire, core: ['champagne'], radius: 0.2, count: 180 }, 0.74);
    R(1.12, 0.5, 0.41, { kind: 'crackle', colors: PAL.silver, radius: 0.24, count: 200, power: 0.6 });
    R(1.42, 0.5, 0.21, { kind: 'heart', colors: ['pink', 'rose', 'magenta'], core: ['champagne', 'white'], radius: 0.22, count: 210, power: 1.0 }, 0.5);
    R(1.76, 0.1, 0.31, { kind: 'ring', colors: PAL.gold, core: ['white'], radius: 0.16, count: 96, tilt: 0.5 }, 0.03);
    R(1.82, 0.9, 0.31, { kind: 'ring', colors: PAL.gold, core: ['white'], radius: 0.16, count: 96, tilt: -0.5 }, 0.97);

    // ACT II — title reveal
    at(2.2, () => this.opts.onReveal(1));
    R(2.28, 0.19, 0.22, { kind: 'chrysanthemum', colors: PAL.violet, core: ['white'], radius: 0.23, count: 210, power: 1.0 }, 0.1);
    R(2.34, 0.81, 0.21, { kind: 'chrysanthemum', colors: PAL.gold, core: ['white'], radius: 0.23, count: 210, power: 1.0 }, 0.9);
    R(2.42, 0.5, 0.13, { kind: 'crackle', colors: ['silver', 'white', 'cyan'], radius: 0.25, count: 190, power: 0.7 });

    // ACT III — the golden 2027 reveal
    at(3.03, () => this.revealEffect());
    at(3.06, () => this.opts.onReveal(2));
    R(3.1, 0.09, 0.34, { kind: 'willow', colors: PAL.gold, radius: 0.2, count: 180, power: 0.9 }, 0.02);
    R(3.16, 0.3, 0.21, { kind: 'peony', colors: ['cyan', 'azure', 'blue'], core: ['white'], radius: 0.2, count: 170 }, 0.24);
    R(3.22, 0.5, 0.3, { kind: 'saturn', colors: PAL.goldLt, core: ['cyan', 'ice', 'white'], radius: 0.33, count: 270, tilt: 0.92, power: 1.4 }, 0.5);
    R(3.28, 0.7, 0.21, { kind: 'peony', colors: ['magenta', 'violet', 'purple'], core: ['pink'], radius: 0.2, count: 170 }, 0.76);
    R(3.34, 0.91, 0.34, { kind: 'willow', colors: PAL.gold, radius: 0.2, count: 180, power: 0.9 }, 0.98);
    at(4.08, () => this.opts.onReveal(3));

    // ACT IV — rhythmic barrage of shapes & colours
    R(4.36, 0.5, 0.23, { kind: 'heart', colors: ['pink', 'magenta', 'rose'], core: ['gold', 'champagne'], radius: 0.215, count: 210, tilt: -0.06 }, 0.5);
    R(4.46, 0.14, 0.29, { kind: 'ring', colors: PAL.gold, core: ['white'], radius: 0.16, count: 100, tilt: 0.6 }, 0.06);
    R(4.56, 0.86, 0.28, { kind: 'ring', colors: ['cyan', 'aqua'], core: ['ivory'], radius: 0.16, count: 100, tilt: -0.6 }, 0.94);
    R(4.96, 0.27, 0.19, { kind: 'chrysanthemum', colors: PAL.ocean, core: ['white'], radius: 0.21, count: 190 }, 0.2);
    R(5.04, 0.73, 0.2, { kind: 'peony', colors: PAL.fire, core: ['gold'], radius: 0.2, count: 175 }, 0.8);
    R(5.42, 0.5, 0.17, { kind: 'chrysanthemum', colors: PAL.rainbow, core: ['white', 'champagne'], radius: 0.25, count: 240, power: 1.05 }, 0.5);
    if (!slim) R(5.52, 0.5, 0.37, { kind: 'crackle', colors: PAL.silver, radius: 0.22, count: 170, power: 0.55 });
    R(5.86, 0.2, 0.25, { kind: 'crossette', colors: ['red', 'gold'], radius: 0.2, count: 24 }, 0.12);
    R(5.94, 0.8, 0.24, { kind: 'crossette', colors: ['cyan', 'white'], radius: 0.2, count: 24 }, 0.88);
    R(6.3, 0.33, 0.24, { kind: 'willow', colors: PAL.gold, radius: 0.19, count: 160 }, 0.28);
    R(6.38, 0.67, 0.22, { kind: 'willow', colors: PAL.champagne, radius: 0.19, count: 160 }, 0.72);
    R(6.74, 0.5, 0.24, { kind: 'ring', colors: ['violet', 'lavender'], core: ['pink', 'white'], radius: 0.24, count: 150, tilt: 0.8 }, 0.5);
    R(6.84, 0.14, 0.3, { kind: 'peony', colors: ['pink', 'rose'], core: ['gold'], radius: 0.16, count: 140 }, 0.06);
    R(6.92, 0.86, 0.3, { kind: 'peony', colors: ['green', 'lime', 'aqua'], core: ['white'], radius: 0.16, count: 140 }, 0.94);
    if (!slim) R(7.16, 0.3, 0.22, { kind: 'palm', colors: PAL.gold, radius: 0.24, count: 156, power: 1.0 }, 0.24);
    if (!slim) R(7.24, 0.7, 0.22, { kind: 'palm', colors: PAL.champagne, radius: 0.24, count: 156, power: 1.0 }, 0.76);
    R(7.22, 0.5, 0.16, { kind: 'peony', colors: ['aqua', 'cyan', 'green'], core: ['white'], radius: 0.19, count: 160 }, 0.5);
    R(7.58, 0.22, 0.26, { kind: 'saturn', colors: ['cyan', 'azure'], core: ['white', 'ice'], radius: 0.2, count: 180, tilt: 0.85 }, 0.16);
    R(7.66, 0.78, 0.25, { kind: 'saturn', colors: ['pink', 'violet'], core: ['champagne'], radius: 0.2, count: 180, tilt: -0.85 }, 0.84);
    R(7.96, 0.5, 0.29, { kind: 'crackle', colors: PAL.goldLt, radius: 0.26, count: 210, power: 0.75 }, 0.5);
    R(8.02, 0.5, 0.17, { kind: 'peony', colors: ['red', 'gold', 'coral'], core: ['white'], radius: 0.22, count: 190, power: 1.0 }, 0.5);

    // ACT V — golden-rain finale
    const rain = slim ? [0.14, 0.38, 0.62, 0.86] : [0.07, 0.2, 0.33, 0.46, 0.59, 0.72, 0.85, 0.95];
    rain.forEach((x, i) => {
      R(8.34 + i * 0.055, x, 0.27 + (i % 2) * 0.07, { kind: 'willow', colors: PAL.gold, radius: 0.2, count: 165, power: 0.9 }, x);
    });
    R(8.62, 0.25, 0.32, { kind: 'crackle', colors: PAL.silver, radius: 0.2, count: 160, power: 0.5 });
    R(8.7, 0.75, 0.32, { kind: 'crackle', colors: PAL.champagne, radius: 0.2, count: 160, power: 0.5 });
    R(8.84, 0.5, 0.3, { kind: 'saturn', colors: PAL.gold, core: ['white', 'champagne', 'gold'], radius: 0.36, count: 330, tilt: 0.9, power: 1.5 }, 0.5);
    if (!slim) {
      R(8.9, 0.24, 0.21, { kind: 'peony', colors: PAL.violet, core: ['white'], radius: 0.22, count: 190 }, 0.2);
      R(8.94, 0.76, 0.21, { kind: 'peony', colors: PAL.ocean, core: ['white'], radius: 0.22, count: 190 }, 0.8);
    }
    const tail = slim ? [0.3, 0.7] : [0.14, 0.3, 0.5, 0.7, 0.86];
    tail.forEach((x, i) => {
      R(9.26 + i * 0.05, x, 0.3, { kind: 'willow', colors: PAL.goldLt, radius: 0.19, count: 150, power: 0.8 }, x);
    });
    R(9.34, 0.5, 0.38, { kind: 'crackle', colors: ['white', 'silver'], radius: 0.24, count: 190, power: 0.6 });

    at(SHOW_END - 1.0, () => this.opts.onAutoLetter());
    return q;
  }

  private ambientLaunch() {
    const xN = rand(0.12, 0.88);
    const yN = rand(0.15, 0.42);
    const combo = pick(AMBIENT_COMBOS);
    const roll = Math.random();
    const scale = this.calm ? 0.86 : 1;
    let spec: BurstSpec;
    if (roll < 0.24) {
      spec = { kind: 'peony', colors: combo.colors, core: combo.core, radius: rand(0.15, 0.2) * scale, count: rand(150, 190) };
    } else if (roll < 0.42) {
      spec = { kind: 'chrysanthemum', colors: combo.colors, core: combo.core, radius: rand(0.16, 0.2) * scale, count: rand(160, 200) };
    } else if (roll < 0.56) {
      spec = { kind: 'ring', colors: combo.colors, core: combo.core, radius: rand(0.14, 0.18) * scale, count: 110, tilt: rand(-0.9, 0.9) };
    } else if (roll < 0.68) {
      spec = { kind: 'willow', colors: PAL.gold, radius: rand(0.15, 0.18) * scale, count: 140 };
    } else if (roll < 0.78) {
      spec = { kind: 'crackle', colors: Math.random() < 0.5 ? PAL.silver : PAL.goldLt, radius: rand(0.17, 0.21) * scale, count: 150 };
    } else if (roll < 0.86) {
      spec = { kind: 'crossette', colors: combo.colors, radius: rand(0.16, 0.19) * scale, count: 20 };
    } else if (roll < 0.92) {
      spec = { kind: 'saturn', colors: combo.colors, core: combo.core, radius: rand(0.18, 0.22) * scale, count: 190, tilt: rand(-0.9, 0.9) };
    } else if (roll < 0.97) {
      spec = { kind: 'heart', colors: ['pink', 'rose', 'magenta'], core: ['champagne'], radius: 0.18 * scale, count: 180 };
    } else {
      spec = { kind: 'palm', colors: PAL.gold, radius: rand(0.19, 0.22) * scale, count: 140 };
    }
    this.launch(xN, yN, spec, xN + rand(-0.2, 0.2));
  }
}
