import type { FireworkId } from './config';

export type FxMode = 'idle' | 'play' | 'menu' | 'celebrate';
type GustPhase = 'none' | 'warning' | 'active';
type RGB = [number, number, number];

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(arr: readonly T[]): T => arr[(Math.random() * arr.length) | 0];

function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgba = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${clamp(a, 0, 1).toFixed(3)})`;

const GOLD: RGB = [255, 214, 110];
const WHITE: RGB = [255, 246, 226];
const LEAF_COLORS: RGB[] = [
  [255, 179, 71],
  [255, 140, 66],
  [255, 206, 84],
  [214, 122, 56],
  [255, 158, 96],
];
const AMBIENT_PALETTES: RGB[][] = [
  [hexToRgb('#ffd24a'), hexToRgb('#fff3d6'), hexToRgb('#ff9d3c')],
  [hexToRgb('#ff5fa2'), hexToRgb('#fff3d6'), hexToRgb('#9b5cff')],
  [hexToRgb('#27e1ff'), hexToRgb('#5cf28b'), hexToRgb('#fff3d6')],
  [hexToRgb('#ff3b4e'), hexToRgb('#ffd24a'), hexToRgb('#fff3d6')],
  [hexToRgb('#9b5cff'), hexToRgb('#ffd24a'), hexToRgb('#41f2d5')],
];

type ParticleKind = 'spark' | 'ember' | 'trail' | 'smoke' | 'leaf' | 'streak' | 'ring';

interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  rgb: RGB;
  drag: number;
  gravity: number;
  twinkle: number;
  phase: number;
  rot: number;
  vr: number;
  grow: number;
  alpha: number;
}

interface Rocket {
  x: number;
  y: number;
  x0: number;
  y0: number;
  tx: number;
  ty: number;
  t: number;
  T: number;
  color: RGB;
  palette: RGB[];
  big: boolean;
  wobble: number;
}

interface Pending {
  at: number;
  run: () => void;
}

interface Star {
  x: number;
  y: number;
  r: number;
  base: number;
  phase: number;
  speed: number;
  warm: boolean;
}

const MAX_PARTICLES = 760;

/**
 * MATCH OR MISS — Canvas 2D effects layer.
 *
 * Renders the star field, wind leaves & streaks, fuse sparkles, firework
 * explosions (unique for all five categories) and ambient show fireworks
 * behind the menu / high-score screens. Purely decorative and isolated from
 * the main site fireworks engine.
 */
export class GameFx {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private W = 1;
  private H = 1;
  private ro: ResizeObserver | null = null;

  private particles: Particle[] = [];
  private rockets: Rocket[] = [];
  private pending: Pending[] = [];
  private stars: Star[] = [];

  private raf: number | null = null;
  private lastTs = 0;
  private time = 0;
  private destroyed = false;
  private paused = false;

  private mode: FxMode = 'idle';
  private reduced = false;

  // weather visuals
  private windStrength = 0.12;
  private windDir: 1 | -1 = 1;
  private visStrength = 0.12;
  private visDir = 1;
  private gustPhase: GustPhase = 'none';
  private streakAcc = 0;
  private leafAcc = 0;

  // screen effects
  private flash = 0;
  private shake = 0;

  // ambient show
  private ambientNext = 0.2;

  constructor(canvas: HTMLCanvasElement, opts?: { reduced?: boolean }) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.ctx = ctx;
    this.reduced = Boolean(opts?.reduced);
    this.resize();
    if (typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(canvas);
    }
    window.addEventListener('resize', this.onWindowResize);
    this.start();
  }

  private onWindowResize = () => this.resize();

  private resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth);
    const h = Math.max(1, rect.height || window.innerHeight);
    this.W = w;
    this.H = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, this.reduced ? 1 : 2);
    const pw = Math.round(w * this.dpr);
    const ph = Math.round(h * this.dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.buildStars();
  }

  private buildStars() {
    const density = this.reduced ? 5200 : 3400;
    const count = Math.round(clamp((this.W * this.H) / density, 34, 190));
    const stars: Star[] = [];
    for (let i = 0; i < count; i++) {
      stars.push({
        x: Math.random() * this.W,
        y: Math.random() * this.H * 0.92,
        r: rand(0.5, 1.7),
        base: rand(0.25, 0.85),
        phase: rand(0, TAU),
        speed: rand(0.5, 2.1),
        warm: Math.random() < 0.35,
      });
    }
    this.stars = stars;
  }

  // ───────────────────────────── public API ──────────────────────────────

  setReducedMotion(reduced: boolean) {
    this.reduced = reduced;
    if (reduced) this.shake = 0;
    this.resize();
  }

  setMode(mode: FxMode) {
    if (this.mode === mode) return;
    this.mode = mode;
    if (mode === 'menu' || mode === 'celebrate') {
      this.ambientNext = this.time + 0.15;
    }
  }

  setWind(strength: number, dir: 1 | -1, gustPhase: GustPhase) {
    this.windStrength = clamp(strength, 0, 1);
    this.windDir = dir;
    this.gustPhase = gustPhase;
  }

  setPaused(paused: boolean) {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      if (this.raf !== null) cancelAnimationFrame(this.raf);
      this.raf = null;
    } else {
      this.lastTs = 0;
      this.start();
    }
  }

  /** Remove every transient effect (used when a new round begins). */
  clear() {
    this.particles.length = 0;
    this.rockets.length = 0;
    this.pending.length = 0;
    this.flash = 0;
    this.shake = 0;
  }

  /** Tiny golden sparks leaping off the fuse at a client-space point. */
  fuseSpark(clientX: number, clientY: number, count = 1) {
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const n = Math.max(1, Math.round(count * (this.reduced ? 1 : 2)));
    for (let i = 0; i < n; i++) {
      this.add({
        kind: Math.random() < 0.3 ? 'ember' : 'spark',
        x: x + rand(-5, 5),
        y: y + rand(-4, 4),
        vx: rand(-95, 95),
        vy: rand(-190, -40),
        life: rand(0.25, 0.55),
        size: rand(1.1, 2.2),
        rgb: Math.random() < 0.55 ? GOLD : WHITE,
        gravity: 260,
        drag: 1.2,
        twinkle: 0.5,
      });
    }
  }

  /**
   * Player firework explosion. `clientX/clientY` is where the firework went
   * off in the viewport; every category has its own signature, tinted by the
   * target's colourway and varied by its burst shape (0..2).
   */
  explode(
    firework: FireworkId,
    clientX: number,
    clientY: number,
    opts?: { colors?: [string, string, string]; shape?: number },
  ) {
    const rect = this.canvas.getBoundingClientRect();
    const x = clamp(clientX - rect.left, 24, this.W - 24);
    const y = clamp(clientY - rect.top, 24, this.H - 24);
    const u = Math.min(this.W, this.H);
    const rm = this.reduced;
    const scale = rm ? 0.55 : 1;
    const shape = (((opts?.shape ?? 0) % 3) + 3) % 3;
    const pal = opts?.colors;
    const tinted = (hex: string, fallback: RGB): RGB => (pal ? hexToRgb(hex) : fallback);

    if (firework === 'small') {
      const c1 = tinted(pal?.[0] ?? '#ff5a5a', hexToRgb('#ff5a5a'));
      const c2 = tinted(pal?.[1] ?? '#ffd24a', GOLD);
      const c3 = tinted(pal?.[2] ?? '#fff3d6', WHITE);
      this.addFlash(0.22, x, y);
      this.rings(x, y, 0.06 * u, 0.12 * u, [c3, c2], 0.34, 2);
      this.burst(x, y, (shape === 2 ? 40 : 30) * scale, [c1, c2, c3], {
        speedMin: 0.05 * u,
        speedMax: shape === 2 ? 0.22 * u : 0.19 * u,
        sizeMin: 1.3,
        sizeMax: 2.6,
        lifeMin: 0.45,
        lifeMax: 0.85,
        gravity: 130,
        drag: 1.7,
        twinkle: 0.6,
      });
      if (shape === 1) {
        this.schedule(0.09, () => {
          this.burst(x, y, 22 * scale, [c2, c3], {
            speedMin: 0.04 * u,
            speedMax: 0.14 * u,
            sizeMin: 1.1,
            sizeMax: 2.2,
            lifeMin: 0.35,
            lifeMax: 0.7,
            gravity: 110,
            drag: 1.8,
            twinkle: 0.8,
          });
          this.rings(x, y, 0.035 * u, 0.09 * u, [c1, c3], 0.28, 1.6);
        });
      } else if (shape === 2) {
        this.schedule(0.14, () => {
          this.burst(x, y, 18 * scale, [c3, c2], {
            speedMin: 0.03 * u,
            speedMax: 0.1 * u,
            sizeMin: 0.9,
            sizeMax: 1.8,
            lifeMin: 0.4,
            lifeMax: 0.75,
            gravity: 60,
            drag: 2,
            twinkle: 1,
          });
        });
      }
      this.smoke(x, y, 3, u);
      return;
    }

    if (firework === 'medium') {
      this.addFlash(0.3, x, y);
      this.shake = Math.max(this.shake, 2.5 * scale);
      const c1 = tinted(pal?.[0] ?? '#ff5fa2', hexToRgb('#ff5fa2'));
      const c2 = tinted(pal?.[1] ?? '#27e1ff', hexToRgb('#27e1ff'));
      const c3 = tinted(pal?.[2] ?? '#fff3d6', WHITE);
      this.rings(x, y, 0.05 * u, 0.16 * u, [c1, c2], 0.42, 2.2);
      this.burst(x, y, (shape === 2 ? 40 : 34) * scale, [c1, c2, c3], {
        speedMin: 0.09 * u,
        speedMax: 0.24 * u,
        sizeMin: 1.4,
        sizeMax: 2.8,
        lifeMin: 0.6,
        lifeMax: 1.0,
        gravity: 115,
        drag: 1.5,
        twinkle: 0.55,
      });
      // delayed second pop (a third pop on shape 1; crackle cluster on shape 2)
      this.schedule(0.14, () => {
        this.burst(x + rand(-8, 8), y + rand(-8, 8), (shape === 2 ? 20 : 26) * scale, [c3, c2, c1], {
          speedMin: 0.04 * u,
          speedMax: 0.15 * u,
          sizeMin: 1.2,
          sizeMax: 2.4,
          lifeMin: 0.45,
          lifeMax: 0.8,
          gravity: 100,
          drag: 1.6,
          twinkle: 0.7,
        });
        this.rings(x, y, 0.04 * u, 0.1 * u, [c3], 0.3, 1.8);
      });
      if (shape === 1) {
        this.schedule(0.27, () => {
          this.burst(x + rand(-10, 10), y + rand(-10, 10), 22 * scale, [c1, c3, c2], {
            speedMin: 0.04 * u,
            speedMax: 0.17 * u,
            sizeMin: 1.1,
            sizeMax: 2.2,
            lifeMin: 0.4,
            lifeMax: 0.75,
            gravity: 90,
            drag: 1.7,
            twinkle: 0.8,
          });
          this.rings(x, y, 0.03 * u, 0.12 * u, [c1, c2], 0.32, 1.6);
        });
      } else if (shape === 2) {
        for (let i = 0; i < 10; i++) {
          this.schedule(0.2 + Math.random() * 0.35, () => {
            this.add({
              kind: 'ember',
              x: x + rand(-0.12, 0.12) * u,
              y: y + rand(-0.12, 0.12) * u,
              vx: rand(-24, 24),
              vy: rand(-24, 24),
              life: rand(0.18, 0.36),
              size: rand(1.4, 2.6),
              rgb: pick([c1, c2, c3]),
              twinkle: 1,
              drag: 1.5,
            });
          });
        }
      }
      this.smoke(x, y, 4, u);
      return;
    }

    if (firework === 'large') {
      this.addFlash(0.42, x, y);
      this.shake = Math.max(this.shake, 5 * scale);
      const c1 = tinted(pal?.[0] ?? '#ffd24a', hexToRgb('#ffd24a'));
      const c2 = tinted(pal?.[1] ?? '#ff7a3d', hexToRgb('#ff7a3d'));
      const c3 = tinted(pal?.[2] ?? '#fff6df', WHITE);
      this.rings(x, y, 0.09 * u, 0.3 * u, [c1, c3], 0.62, 2.6);
      this.burst(x, y, (shape === 2 ? 64 : 74) * scale, [c1, c2, c3], {
        speedMin: 0.12 * u,
        speedMax: 0.32 * u,
        sizeMin: 1.5,
        sizeMax: 3.1,
        lifeMin: shape === 2 ? 1.1 : 0.85,
        lifeMax: shape === 2 ? 1.9 : 1.45,
        gravity: shape === 2 ? 140 : 95,
        drag: shape === 2 ? 0.95 : 1.35,
        twinkle: 0.55,
      });
      this.burst(x, y, 26 * scale, [c3, c1], {
        speedMin: 0.04 * u,
        speedMax: 0.13 * u,
        sizeMin: 1.2,
        sizeMax: 2.4,
        lifeMin: 0.5,
        lifeMax: 0.9,
        gravity: 80,
        drag: 1.8,
        twinkle: 0.8,
        shape: 'ring',
      });
      if (shape !== 0) {
        this.schedule(shape === 1 ? 0.16 : 0.24, () => {
          this.burst(x, y, 38 * scale, [c2, c1, c3], {
            speedMin: 0.05 * u,
            speedMax: 0.24 * u,
            sizeMin: 1.1,
            sizeMax: 2.4,
            lifeMin: 0.55,
            lifeMax: 1.05,
            gravity: 70,
            drag: 1.5,
            twinkle: 0.9,
            shape: shape === 1 ? 'ring' : 'sphere',
          });
          this.rings(x, y, 0.05 * u, 0.2 * u, [c2, c3], 0.5, 2);
        });
      }
      this.smoke(x, y, 5, u);
      return;
    }

    if (firework === 'roman') {
      this.addFlash(0.34, x, y);
      const c1 = tinted(pal?.[0] ?? '#27e1ff', hexToRgb('#27e1ff'));
      const c2 = tinted(pal?.[1] ?? '#9b5cff', hexToRgb('#9b5cff'));
      const c3 = tinted(pal?.[2] ?? '#ffd24a', hexToRgb('#ffd24a'));
      const palettes: RGB[][] = [
        [c1, c3],
        [c2, c1],
        [c3, c2],
        [c1, c2],
      ];
      const shots = 3 + shape;
      for (let i = 0; i < shots; i++) {
        this.schedule(i * 0.15, () => {
          const bx = x + rand(-u * 0.05, u * 0.05);
          const by = y - i * u * 0.07 + rand(-u * 0.02, u * 0.02);
          const palette = palettes[i % palettes.length] ?? palettes[0]!;
          this.burst(bx, by, 28 * scale, [...palette, c3], {
            speedMin: 0.06 * u,
            speedMax: 0.18 * u,
            sizeMin: 1.3,
            sizeMax: 2.7,
            lifeMin: 0.55,
            lifeMax: 0.95,
            gravity: 110,
            drag: 1.6,
            twinkle: 0.65,
          });
          this.rings(bx, by, 0.03 * u, 0.1 * u, palette, 0.36, 2);
          this.addFlash(0.16, bx, by);
        });
      }
      // comet trail rising from the base
      for (let i = 0; i < 16; i++) {
        this.add({
          kind: 'trail',
          x: x + rand(-6, 6),
          y: y + rand(-6, 10),
          vx: rand(-45, 45),
          vy: rand(-u * 0.75, -u * 0.35),
          life: rand(0.3, 0.6),
          size: rand(1.2, 2.2),
          rgb: pick([c1, c3, c2]),
          gravity: 120,
          drag: 0.6,
          twinkle: 0.5,
        });
      }
      return;
    }

    // giant
    this.addFlash(0.62, x, y);
    this.shake = Math.max(this.shake, 9 * scale);
    const c1 = tinted(pal?.[0] ?? '#ffd24a', GOLD);
    const c2 = tinted(pal?.[1] ?? '#ff5fa2', hexToRgb('#ff5fa2'));
    const c3 = tinted(pal?.[2] ?? '#27e1ff', hexToRgb('#27e1ff'));
    const violet = hexToRgb('#9b5cff');
    const green = hexToRgb('#5cf28b');
    this.rings(x, y, 0.12 * u, 0.46 * u, [c1, WHITE], 0.85, 3.4);
    this.rings(x, y, 0.07 * u, 0.3 * u, [c2, c3], 0.65, 2.6);
    this.burst(x, y, (shape === 2 ? 128 : 110) * scale, [c1, c2, c3, violet, green, WHITE], {
      speedMin: 0.14 * u,
      speedMax: shape === 1 ? 0.48 * u : 0.42 * u,
      sizeMin: 1.6,
      sizeMax: 3.4,
      lifeMin: 1.0,
      lifeMax: 1.75,
      gravity: 85,
      drag: 1.25,
      twinkle: 0.55,
    });
    this.burst(x, y, (shape === 2 ? 50 : 34) * scale, [WHITE, c1], {
      speedMin: 0.04 * u,
      speedMax: 0.16 * u,
      sizeMin: 1.3,
      sizeMax: 2.6,
      lifeMin: 0.55,
      lifeMax: 1.05,
      gravity: 70,
      drag: 1.7,
      twinkle: 0.85,
      shape: 'ring',
    });
    // slow willowy strands
    this.burst(x, y, 36 * scale, [c1, c3], {
      speedMin: 0.08 * u,
      speedMax: 0.24 * u,
      sizeMin: 1.2,
      sizeMax: 2.2,
      lifeMin: 1.5,
      lifeMax: 2.3,
      gravity: 150,
      drag: 0.85,
      twinkle: 0.9,
    });
    this.smoke(x, y, 8, u);
    this.schedule(0.32, () => {
      this.burst(x, y, (shape === 1 ? 72 : 44) * scale, [c2, c1, WHITE], {
        speedMin: 0.05 * u,
        speedMax: 0.3 * u,
        sizeMin: 1.0,
        sizeMax: 2.0,
        lifeMin: 0.4,
        lifeMax: 0.85,
        gravity: 60,
        drag: 1.4,
        twinkle: 1,
        shape: shape === 1 ? 'ring' : 'sphere',
      });
    });
    if (shape === 2) {
      for (let i = 0; i < 18; i++) {
        this.schedule(0.3 + Math.random() * 0.7, () => {
          this.add({
            kind: 'spark',
            x: x + rand(-0.2, 0.2) * u,
            y: y + rand(-0.2, 0.2) * u,
            vx: rand(-60, 60),
            vy: rand(-60, 60),
            life: rand(0.25, 0.5),
            size: rand(1.2, 2.4),
            rgb: pick([c1, c2, c3, WHITE]),
            twinkle: 1,
            drag: 1.6,
          });
        });
      }
    }
  }

  // ───────────────────────────── spawning ────────────────────────────────

  private add(p: Partial<Particle> & { kind: ParticleKind; x: number; y: number; vx: number; vy: number; life: number; size: number; rgb: RGB }) {
    if (this.particles.length >= (this.reduced ? 380 : MAX_PARTICLES)) return;
    this.particles.push({
      maxLife: p.life,
      drag: 0.9,
      gravity: 0,
      twinkle: 0,
      phase: Math.random() * TAU,
      rot: Math.random() * TAU,
      vr: rand(-4, 4),
      grow: 0,
      alpha: 1,
      ...p,
    });
  }

  private burst(
    x: number,
    y: number,
    count: number,
    colors: RGB[],
    opts: {
      speedMin: number;
      speedMax: number;
      sizeMin: number;
      sizeMax: number;
      lifeMin: number;
      lifeMax: number;
      gravity?: number;
      drag?: number;
      twinkle?: number;
      shape?: 'sphere' | 'ring';
    },
  ) {
    const n = Math.max(4, Math.round(count));
    const baseAngle = Math.random() * TAU;
    for (let i = 0; i < n; i++) {
      const angle = opts.shape === 'ring' ? baseAngle + (i / n) * TAU + rand(-0.06, 0.06) : Math.random() * TAU;
      // slight radial stratification looks more like real shell stars
      const t = Math.random();
      const speed = opts.speedMin + (opts.speedMax - opts.speedMin) * (opts.shape === 'ring' ? rand(0.86, 1) : Math.pow(t, 0.72));
      const rgb = pick(colors);
      const withTail = Math.random() < 0.72;
      this.add({
        kind: withTail ? 'spark' : 'ember',
        x: x + Math.cos(angle) * rand(0, 3),
        y: y + Math.sin(angle) * rand(0, 3),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: rand(opts.lifeMin, opts.lifeMax),
        size: rand(opts.sizeMin, opts.sizeMax),
        rgb,
        gravity: opts.gravity ?? 0,
        drag: (opts.drag ?? 1.2) * rand(0.85, 1.15),
        twinkle: opts.twinkle ?? 0,
      });
    }
  }

  private rings(x: number, y: number, startR: number, grow: number, colors: RGB[], life: number, width: number) {
    const n = this.reduced ? 1 : 2;
    for (let i = 0; i < n; i++) {
      this.add({
        kind: 'ring',
        x,
        y,
        vx: 0,
        vy: 0,
        life: life * (1 - i * 0.18),
        size: startR,
        rgb: colors[i % colors.length] ?? colors[0]!,
        grow,
        alpha: (i === 0 ? 0.75 : 0.42) * (this.reduced ? 0.7 : 1),
        drag: 1,
        gravity: 0,
      });
      // encode line width in vr (ring draw uses it)
      const p = this.particles[this.particles.length - 1];
      if (p) p.vr = width;
    }
  }

  private smoke(x: number, y: number, count: number, u: number) {
    const n = this.reduced ? Math.max(1, Math.round(count * 0.5)) : count;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      this.add({
        kind: 'smoke',
        x: x + Math.cos(a) * rand(0, 8),
        y: y + Math.sin(a) * rand(0, 8),
        vx: Math.cos(a) * rand(8, 34),
        vy: Math.sin(a) * rand(6, 26) + rand(4, 18),
        life: rand(0.9, 1.7),
        size: rand(0.04, 0.075) * u,
        rgb: [190, 178, 205],
        alpha: rand(0.07, 0.14),
        drag: 1.1,
        gravity: -6,
        grow: rand(0.7, 1.3),
      });
    }
  }

  private addFlash(power: number, x?: number, y?: number) {
    const p = power * (this.reduced ? 0.35 : 1);
    this.flash = Math.max(this.flash, p);
    if (x !== undefined && y !== undefined) {
      // burst bloom at the explosion point
      this.add({
        kind: 'ember',
        x,
        y,
        vx: 0,
        vy: 0,
        life: 0.22,
        size: Math.min(this.W, this.H) * 0.07 * (0.6 + p),
        rgb: WHITE,
        alpha: 0.35,
        drag: 1,
        gravity: 0,
        grow: 2.4,
        twinkle: 0,
      });
    }
  }

  private schedule(delay: number, run: () => void) {
    this.pending.push({ at: this.time + delay, run });
  }

  // ───────────────────────────── ambient show ─────────────────────────────

  private launchAmbient(big: boolean) {
    const palette = pick(AMBIENT_PALETTES);
    const tx = rand(this.W * 0.12, this.W * 0.88);
    const ty = rand(this.H * 0.12, this.H * 0.44);
    const x0 = tx + rand(-this.W * 0.14, this.W * 0.14);
    this.rockets.push({
      x: x0,
      y: this.H + 16,
      x0,
      y0: this.H + 16,
      tx,
      ty,
      t: 0,
      T: rand(0.55, 0.92),
      color: palette[0] ?? GOLD,
      palette,
      big,
      wobble: rand(-1, 1),
    });
  }

  private ambientBurst(x: number, y: number, big: boolean) {
    const palette = pick(AMBIENT_PALETTES);
    const u = Math.min(this.W, this.H);
    const rm = this.reduced;
    const mul = rm ? 0.55 : 1;
    const count = (big ? 95 : 62) * mul;
    const size = big ? 1.25 : 0.85;
    this.flash = Math.max(this.flash, (big ? 0.32 : 0.2) * (rm ? 0.3 : 1));
    this.rings(x, y, 0.05 * u * size, 0.22 * u * size, palette, 0.6, 2);
    this.burst(x, y, count, [...palette, WHITE], {
      speedMin: 0.06 * u * size,
      speedMax: 0.26 * u * size,
      sizeMin: 1.1,
      sizeMax: big ? 2.8 : 2.2,
      lifeMin: 0.75,
      lifeMax: big ? 1.6 : 1.25,
      gravity: 85,
      drag: 1.3,
      twinkle: 0.6,
    });
    if (big) {
      this.burst(x, y, 26 * mul, [WHITE, GOLD], {
        speedMin: 0.03 * u,
        speedMax: 0.1 * u,
        sizeMin: 1,
        sizeMax: 2,
        lifeMin: 0.5,
        lifeMax: 0.9,
        twinkle: 0.9,
        shape: 'ring',
      });
    }
  }

  // ───────────────────────────── loop ────────────────────────────────────

  private start() {
    if (this.destroyed || this.paused || this.raf !== null) return;
    this.lastTs = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (ts: number) => {
    this.raf = null;
    if (this.paused || this.destroyed) return;
    if (!this.lastTs) this.lastTs = ts;
    const dt = clamp((ts - this.lastTs) / 1000, 0, 0.05);
    this.lastTs = ts;
    this.time += dt;
    this.step(dt);
    this.draw();
    if (!this.paused && !this.destroyed) this.raf = requestAnimationFrame(this.frame);
  };

  private step(dt: number) {
    const mk = Math.min(this.W, this.H);

    // gust boost for visual wind + particles
    const gustBoost = this.gustPhase === 'active' ? 0.85 : this.gustPhase === 'warning' ? 0.4 : 0;
    const targetStrength = clamp(this.windStrength + gustBoost, 0, 1.65);
    this.visStrength += (targetStrength - this.visStrength) * clamp(dt * 3.6, 0, 1);
    this.visDir += (this.windDir - this.visDir) * clamp(dt * 2.6, 0, 1);
    const dir = this.visDir >= 0 ? 1 : -1;
    const s = this.visStrength;

    // pending scheduled bursts/effects
    if (this.pending.length) {
      for (let i = this.pending.length - 1; i >= 0; i--) {
        const p = this.pending[i];
        if (p && this.time >= p.at) {
          this.pending.splice(i, 1);
          p.run();
        }
      }
    }

    // ambient show fireworks
    if (this.mode === 'menu' || this.mode === 'celebrate') {
      if (this.time >= this.ambientNext) {
        const big = this.mode === 'celebrate';
        this.launchAmbient(big && Math.random() < 0.55);
        const base = big ? rand(0.34, 0.68) : rand(0.95, 1.75);
        this.ambientNext = this.time + base * (this.reduced ? 2.1 : 1);
      }
    }

    // wind particles
    const activeWind = this.mode === 'play' || this.mode === 'menu' || this.mode === 'celebrate' || this.mode === 'idle';
    if (activeWind && s > 0.1) {
      this.visStrength = clamp(this.visStrength, 0, 1.65);

      // streaks: fast slashes across the screen
      this.streakAcc += dt * (14 + s * 72);
      while (this.streakAcc >= 1) {
        this.streakAcc -= 1;
        const speed = (360 + s * 760) * rand(0.75, 1.25);
        const y = rand(-0.05, 1.02) * this.H;
        const x = dir > 0 ? rand(-0.15, 0.9) * this.W : rand(0.1, 1.15) * this.W;
        this.add({
          kind: 'streak',
          x,
          y,
          vx: dir * speed,
          vy: rand(-18, 42),
          life: rand(0.3, 0.62),
          size: rand(1, 2.2),
          rgb: Math.random() < 0.5 ? [210, 228, 255] : [255, 234, 190],
          alpha: rand(0.08, 0.2) * clamp(s, 0.3, 1.2),
          drag: 0,
          gravity: 0,
        });
      }

      // drifting autumn leaves
      this.leafAcc += dt * Math.pow(s, 1.15) * (this.reduced ? 3.2 : 7.5) * (this.gustPhase === 'active' ? 3 : 1);
      while (this.leafAcc >= 1) {
        this.leafAcc -= 1;
        const vx = dir * (110 + s * 470) * rand(0.7, 1.3);
        this.add({
          kind: 'leaf',
          x: dir > 0 ? -24 : this.W + 24,
          y: rand(0.02, 0.98) * this.H,
          vx,
          vy: rand(-36, 66),
          life: rand(1.6, 3.1),
          size: rand(3.4, 7.2),
          rgb: pick(LEAF_COLORS),
          alpha: rand(0.55, 0.95),
          drag: 0.06,
          gravity: 34,
          rot: Math.random() * TAU,
          vr: rand(-5, 5) * dir,
        });
      }
    }

    // rockets (ambient show)
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      if (!r) continue;
      r.t += dt;
      const k = clamp(r.t / r.T, 0, 1);
      const ease = 1 - Math.pow(1 - k, 1.6);
      r.x = r.x0 + (r.tx - r.x0) * ease;
      r.y = r.y0 + (r.ty - r.y0) * ease;
      // sparkling exhaust
      if (Math.random() < (this.reduced ? 0.5 : 1)) {
        this.add({
          kind: 'trail',
          x: r.x + rand(-2.5, 2.5),
          y: r.y + rand(0, 7),
          vx: rand(-26, 26),
          vy: rand(35, 95),
          life: rand(0.25, 0.55),
          size: rand(1.2, 2.3),
          rgb: Math.random() < 0.45 ? GOLD : r.color,
          gravity: 40,
          drag: 1.5,
          twinkle: 0.5,
        });
      }
      if (k >= 1) {
        this.rockets.splice(i, 1);
        this.ambientBurst(r.x, r.y, r.big);
      }
    }

    // particles
    const parts = this.particles;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      if (!p) continue;
      p.life -= dt;
      if (p.life <= 0) {
        parts[i] = parts[parts.length - 1]!;
        parts.pop();
        continue;
      }
      if (p.kind === 'ring') continue;
      if (p.drag > 0) {
        const f = Math.max(0, 1 - p.drag * dt);
        p.vx *= f;
        p.vy *= f;
      }
      if (p.gravity !== 0) p.vy += p.gravity * dt;
      if (p.kind === 'leaf') {
        p.vy += Math.sin(this.time * 3.2 + p.phase) * 26 * dt;
        p.rot += p.vr * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    // screen flash / shake decay
    this.flash *= Math.exp(-dt * 6.5);
    if (this.flash < 0.004) this.flash = 0;
    this.shake *= Math.exp(-dt * 7.5);
    if (this.shake < 0.08) this.shake = 0;

    void mk;
  }

  private draw() {
    const ctx = this.ctx;
    const { W, H } = this;
    ctx.clearRect(0, 0, W, H);

    // screen shake applies to the whole scene
    const sh = this.shake;
    if (sh > 0.08) {
      ctx.save();
      ctx.translate(rand(-sh, sh), rand(-sh, sh));
    }

    // 1 · stars
    for (const st of this.stars) {
      const tw = st.base * (0.55 + 0.45 * Math.sin(this.time * st.speed + st.phase));
      if (tw <= 0.03) continue;
      ctx.fillStyle = st.warm ? `rgba(255,226,170,${tw.toFixed(3)})` : `rgba(214,228,255,${tw.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, TAU);
      ctx.fill();
      if (st.r > 1.4) {
        ctx.globalAlpha = tw * 0.35;
        ctx.fillRect(st.x - st.r * 3, st.y - 0.4, st.r * 6, 0.8);
        ctx.fillRect(st.x - 0.4, st.y - st.r * 3, 0.8, st.r * 6);
        ctx.globalAlpha = 1;
      }
    }

    // 2 · smoke + wind leaves + streaks (behind the bright additive layer)
    ctx.globalCompositeOperation = 'source-over';
    for (const p of this.particles) {
      const k = clamp(p.life / p.maxLife, 0, 1);
      if (p.kind === 'smoke') {
        const grow = 1 + (1 - k) * p.grow;
        ctx.fillStyle = rgba(p.rgb, p.alpha * Math.pow(k, 0.8) * 0.55);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * grow, 0, TAU);
        ctx.fill();
      } else if (p.kind === 'leaf') {
        const fade = Math.min(1, k * 4) * Math.min(1, (1 - k) * 6 + 0.15);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, 0.55 + 0.35 * Math.sin(this.time * 6 + p.phase));
        ctx.fillStyle = rgba(p.rgb, p.alpha * fade);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.46, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'streak') {
        const fade = Math.sin(Math.PI * k);
        ctx.strokeStyle = rgba(p.rgb, p.alpha * fade);
        ctx.lineWidth = p.size;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.075, p.y - p.vy * 0.075);
        ctx.stroke();
      }
    }

    // 3 · additive glows: rings, rockets, sparks
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.particles) {
      const k = clamp(p.life / p.maxLife, 0, 1);
      if (p.kind === 'smoke' || p.kind === 'leaf' || p.kind === 'streak') continue;

      if (p.kind === 'ring') {
        const grow = 1 - k;
        const radius = p.size + p.grow * Math.sqrt(grow);
        ctx.strokeStyle = rgba(p.rgb, p.alpha * Math.pow(k, 1.2));
        ctx.lineWidth = Math.max(1, p.vr * (0.4 + k * 0.6));
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, TAU);
        ctx.stroke();
        continue;
      }

      const lifeK = p.kind === 'ember' ? k : Math.pow(k, 0.75);
      const tw = p.twinkle > 0 ? 0.62 + 0.38 * Math.sin(this.time * 26 + p.phase * 5) : 1;
      const alpha = clamp(lifeK * tw * (p.alpha ?? 1), 0, 1);

      if (p.kind === 'ember') {
        const growth = p.grow > 0 ? 1 + (1 - k) * p.grow : 1;
        const r = p.size * growth;
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(1, r));
        grad.addColorStop(0, rgba(p.rgb, alpha));
        grad.addColorStop(1, rgba(p.rgb, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, r), 0, TAU);
        ctx.fill();
      } else {
        // spark / trail: glowing head + tapered streak
        const tail = p.kind === 'spark' ? 0.036 : 0.022;
        const tx = p.x - p.vx * tail;
        const ty = p.y - p.vy * tail;
        ctx.strokeStyle = rgba(p.rgb, alpha * 0.85);
        ctx.lineWidth = p.size;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.fillStyle = rgba(p.rgb, alpha);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.85, 0, TAU);
        ctx.fill();
        // soft bloom
        ctx.fillStyle = rgba(p.rgb, alpha * 0.22);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 2.4, 0, TAU);
        ctx.fill();
      }
    }

    // 4 · ambient rockets
    for (const r of this.rockets) {
      const grad = ctx.createRadialGradient(r.x, r.y, 0, r.x, r.y, 16);
      grad.addColorStop(0, rgba(WHITE, 0.95));
      grad.addColorStop(0.35, rgba(r.color, 0.75));
      grad.addColorStop(1, rgba(r.color, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 16, 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';

    if (sh > 0.08) ctx.restore();

    // 5 · full-screen flash
    if (this.flash > 0.004) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255,238,200,${Math.min(0.32, this.flash * 0.3).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  destroy() {
    this.destroyed = true;
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
    this.ro?.disconnect();
    this.ro = null;
    window.removeEventListener('resize', this.onWindowResize);
    this.particles.length = 0;
    this.rockets.length = 0;
    this.pending.length = 0;
    this.stars.length = 0;
  }
}
