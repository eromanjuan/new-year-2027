import {
  FIELD_MAX,
  FIELD_MIN,
  FIREWORK_BY_ID,
  FIREWORKS,
  GUST_ACTIVE_MS,
  GUST_WARN_MS,
  PALETTES,
  RESPAWN_MS,
  STAGES,
  START_MATCHES,
  WIND,
  WIND_ORDER,
  comboBonusNext,
  stageForIgnited,
  type FireworkId,
  type FireworkVariant,
  type GustPhase,
  type WindLevel,
} from './config';
import { loadRecords, saveRecords, type GameRecords } from './storage';

export type GameStatus = 'menu' | 'howto' | 'playing' | 'paused' | 'gameover';
export type AttemptPhase = 'idle' | 'burning';
export type FailReason = 'gust' | 'wind';

/** Radius (in screen pixels) around a fuse tip that counts as "flame on fuse". */
export const FUSE_HIT_RADIUS = 40;
/** Keyboard aiming speed when holding Space / Enter during an attempt (px per second). */
const KEY_AIM_SPEED = 920;

export interface Feedback {
  id: number;
  kind: 'reward' | 'combo' | 'danger' | 'info';
  title: string;
  detail: string;
}

export interface StageUp {
  id: number;
  stage: number;
}

/** One live firecracker / firework in the night sky. */
export interface FieldTarget {
  id: number;
  firework: FireworkId;
  variant: FireworkVariant;
}

export interface FusePoint {
  id: number;
  x: number;
  y: number;
}

export interface GameSnapshot {
  status: GameStatus;
  phase: AttemptPhase;
  matches: number;
  score: number;
  combo: number;
  totalIgnited: number;
  matchesEarned: number;
  stage: number;
  /** Fireworks currently standing in the sky (3–7 between respawns). */
  targets: FieldTarget[];
  /** Firework the keyboard auto-aim steers toward. */
  aimTargetId: number | null;
  wind: WindLevel;
  windDir: 1 | -1;
  gustPhase: GustPhase;
  attemptId: number;
  burnTotalMs: number;
  records: GameRecords;
  newBest: boolean;
  feedback: Feedback | null;
  stageUp: StageUp | null;
  runRewards: { reward: number; bonus: number } | null;
}

export interface FrameUpdate {
  phase: AttemptPhase;
  attemptId: number;
  burnLeftMs: number;
  burnTotalMs: number;
  /** Target whose fuse is currently charged (or was last charged), if any. */
  chargedId: number | null;
  /** Fuse charge progress (0..1) for `chargedId`. */
  fusePct: number;
  fuseMs: number;
  /** True while the flame is sitting on a fuse right now. */
  inFuse: boolean;
  matchPos: { x: number; y: number };
  wind: WindLevel;
  gustPhase: GustPhase;
}

export type GameEvent =
  | { type: 'start' }
  | { type: 'strike'; wind: WindLevel; burnMs: number }
  | {
      type: 'success';
      firework: FireworkId;
      targetId: number;
      variant: FireworkVariant;
      /** Normalised playfield position of the exploded fuse (0..1). */
      x: number;
      y: number;
      points: number;
      reward: number;
      bonus: number;
      combo: number;
      stageUp: boolean;
    }
  | { type: 'fail'; reason: FailReason; firework: FireworkId | null; comboBroken: boolean }
  | { type: 'stage'; stage: number }
  | { type: 'gust-warning' }
  | { type: 'gust-active' }
  | { type: 'gust-end' }
  | { type: 'wind-change'; wind: WindLevel; dir: 1 | -1 }
  | { type: 'gameover'; newBest: boolean; score: number }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'menu' }
  | { type: 'sound'; on: boolean };

interface GustState {
  phase: GustPhase;
  impactAt: number;
  endAt: number;
}

type Listener = () => void;
type EventListener = (event: GameEvent) => void;

const clamp01 = (v: number) => Math.max(0.02, Math.min(0.98, v));

/**
 * MATCH OR MISS — authoritative game core.
 *
 * Framework-free and DOM-free: it owns the matchstick inventory, reward and
 * combo rules, wind + gust controller, stage progression, timing loop, the
 * respawning field of 3–7 random fireworks and localStorage persistence.
 * React subscribes to immutable snapshots, while per-frame progress (burn
 * timer, fuse charge, flame position) is pushed to a lightweight `onFrame`
 * callback so the UI never re-renders at 60 fps.
 *
 * Geometry enters the core as normalised 0..1 coordinates: the UI measures
 * every fuse element and reports it through `setTargetFusePositions()`.
 */
export class MatchOrMissCore {
  // ── run state ───────────────────────────────────────────────────────────
  private status: GameStatus = 'menu';
  private phase: AttemptPhase = 'idle';
  private matches = START_MATCHES;
  private score = 0;
  private combo = 0;
  private totalIgnited = 0;
  private matchesEarned = 0;
  private stage = 0;
  private attemptId = 0;
  private burnTotalMs = 0;
  private burnLeftMs = 0;
  private fuseElapsedMs = 0;
  private keyAim = false;
  private runStartBest = 0;
  private newBest = false;
  private runRewards: { reward: number; bonus: number } | null = null;
  private feedback: Feedback | null = null;
  private feedbackId = 0;
  private stageUp: StageUp | null = null;
  private stageUpId = 0;

  // ── the sky: 3–7 random fireworks that explode and respawn ──────────────
  private targets: FieldTarget[] = [];
  private fusePositions = new Map<number, { x: number; y: number }>();
  private pendingSpawns: Array<{ at: number }> = [];
  private spawnBag: FireworkId[] = [];
  private targetSeq = 0;
  /** Firework currently having its fuse charged (or last charged). */
  private chargedId: number | null = null;
  /** Keyboard auto-aim target. */
  private aimTargetId: number | null = null;

  // ── weather ─────────────────────────────────────────────────────────────
  private wind: WindLevel = 'calm';
  private windDir: 1 | -1 = 1;
  private windNextAt = Infinity;
  private gust: GustState = { phase: 'none', impactAt: 0, endAt: 0 };
  private nextGustAt = Infinity;

  // ── geometry (normalised 0..1 playfield coordinates) ────────────────────
  private stageW = 1;
  private stageH = 1;
  private matchPos = { x: 0.14, y: 0.8 };

  // ── persistence + plumbing ──────────────────────────────────────────────
  private records: GameRecords;
  private listeners = new Set<Listener>();
  private eventListeners = new Set<EventListener>();
  private raf: number | null = null;
  private lastTs = 0;
  private pausedAt = 0;
  private rng: () => number;
  private nowFn: () => number;
  private snap: GameSnapshot;
  /** Optional per-frame subscriber (progress bars, flame element). */
  onFrame: ((frame: FrameUpdate) => void) | null = null;

  constructor(opts?: { records?: GameRecords; rng?: () => number; now?: () => number }) {
    this.records = opts?.records ? { ...opts.records } : loadRecords();
    this.rng = opts?.rng ?? Math.random;
    this.nowFn = opts?.now ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
    this.snap = this.buildSnapshot();
  }

  // ───────────────────────────── subscriptions ────────────────────────────

  subscribe = (fn: Listener): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = (): GameSnapshot => this.snap;

  onEvent = (fn: EventListener): (() => void) => {
    this.eventListeners.add(fn);
    return () => this.eventListeners.delete(fn);
  };

  private emit(ev: GameEvent) {
    for (const fn of [...this.eventListeners]) fn(ev);
  }

  private publish() {
    this.snap = this.buildSnapshot();
    for (const fn of [...this.listeners]) fn();
  }

  private buildSnapshot(): GameSnapshot {
    return {
      status: this.status,
      phase: this.phase,
      matches: this.matches,
      score: this.score,
      combo: this.combo,
      totalIgnited: this.totalIgnited,
      matchesEarned: this.matchesEarned,
      stage: this.stage,
      targets: this.targets,
      aimTargetId: this.aimTargetId,
      wind: this.wind,
      windDir: this.windDir,
      gustPhase: this.gust.phase,
      attemptId: this.attemptId,
      burnTotalMs: this.burnTotalMs,
      records: { ...this.records },
      newBest: this.newBest,
      feedback: this.feedback,
      stageUp: this.stageUp,
      runRewards: this.runRewards ? { ...this.runRewards } : null,
    };
  }

  emitFrame(extra?: Partial<Pick<FrameUpdate, 'inFuse'>>) {
    if (!this.onFrame) return;
    const charged =
      this.phase === 'burning' && this.chargedId !== null
        ? this.targets.find((t) => t.id === this.chargedId)
        : undefined;
    const fuseMs = charged ? FIREWORK_BY_ID[charged.firework].fuseMs : 0;
    const inFuse = extra?.inFuse ?? (this.phase === 'burning' && this.findFuseHit() !== null);
    this.onFrame({
      phase: this.phase,
      attemptId: this.attemptId,
      burnLeftMs: this.burnLeftMs,
      burnTotalMs: this.burnTotalMs,
      chargedId: charged ? charged.id : null,
      fusePct: charged && fuseMs > 0 ? Math.min(1, this.fuseElapsedMs / fuseMs) : 0,
      fuseMs,
      inFuse,
      matchPos: { ...this.matchPos },
      wind: this.wind,
      gustPhase: this.gust.phase,
    });
  }

  // ───────────────────────────── navigation ───────────────────────────────

  openHowTo() {
    if (this.status === 'playing') this.pause();
    this.status = 'howto';
    this.publish();
  }

  backToMenu() {
    this.stopLoop();
    this.status = 'menu';
    this.phase = 'idle';
    this.chargedId = null;
    this.fuseElapsedMs = 0;
    this.keyAim = false;
    this.pendingSpawns = [];
    this.gust = { phase: 'none', impactAt: 0, endAt: 0 };
    this.emit({ type: 'menu' });
    this.publish();
  }

  /** Start (or restart) a fresh run with exactly 10 matchsticks and a new sky. */
  startGame() {
    const now = this.nowFn();
    this.stopLoop();
    this.matches = START_MATCHES;
    this.score = 0;
    this.combo = 0;
    this.totalIgnited = 0;
    this.matchesEarned = 0;
    this.stage = 0;
    this.phase = 'idle';
    this.attemptId = 0;
    this.burnTotalMs = 0;
    this.burnLeftMs = 0;
    this.fuseElapsedMs = 0;
    this.keyAim = false;
    this.chargedId = null;
    this.feedback = null;
    this.stageUp = null;
    this.runRewards = null;
    this.newBest = false;
    this.runStartBest = this.records.bestScore;
    this.records.totalGames += 1;
    saveRecords(this.records);

    // Stage 1 always opens on a calm sky.
    this.wind = 'calm';
    this.windDir = this.rng() < 0.5 ? -1 : 1;
    this.windNextAt = now + this.range(STAGES[0].windEvery);
    this.gust = { phase: 'none', impactAt: 0, endAt: 0 };
    this.nextGustAt = Infinity;

    this.spawnField();

    this.status = 'playing';
    this.lastTs = now;
    this.emit({ type: 'start' });
    this.publish();
    this.emitFrame({ inFuse: false });
    this.startLoop();
  }

  pause() {
    if (this.status !== 'playing') return;
    this.pausedAt = this.nowFn();
    this.status = 'paused';
    this.keyAim = false;
    this.stopLoop();
    this.emit({ type: 'pause' });
    this.publish();
  }

  resume() {
    if (this.status !== 'paused') return;
    const now = this.nowFn();
    const delta = Math.max(0, now - this.pausedAt);
    // shift every absolute weather + respawn deadline by the paused duration
    this.windNextAt += delta;
    if (this.gust.phase !== 'none') {
      this.gust.impactAt += delta;
      this.gust.endAt += delta;
    }
    if (Number.isFinite(this.nextGustAt)) this.nextGustAt += delta;
    for (const p of this.pendingSpawns) p.at += delta;
    this.lastTs = now;
    this.status = 'playing';
    this.emit({ type: 'resume' });
    this.publish();
    this.startLoop();
  }

  setSound(on: boolean) {
    if (this.records.soundOn === on) return;
    this.records.soundOn = on;
    saveRecords(this.records);
    this.emit({ type: 'sound', on });
    this.publish();
  }

  // ───────────────────────────── target info ──────────────────────────────

  isUnlocked(id: FireworkId): boolean {
    return FIREWORK_BY_ID[id].unlockStage <= this.stage;
  }

  /** Cycle the keyboard aim across the fireworks currently in the sky. */
  cycleTarget(dir: 1 | -1): boolean {
    if (this.status !== 'playing') return false;
    if (this.targets.length === 0) return false;
    const idx = this.targets.findIndex((t) => t.id === this.aimTargetId);
    const next = this.targets[(idx + dir + this.targets.length) % this.targets.length];
    if (!next || next.id === this.aimTargetId) return false;
    this.aimTargetId = next.id;
    this.publish();
    return true;
  }

  getTargetFuse(id: number): { x: number; y: number } | null {
    const p = this.fusePositions.get(id);
    return p ? { ...p } : null;
  }

  // ───────────────────────────── geometry ─────────────────────────────────

  setStageMetrics(w: number, h: number) {
    if (w > 0) this.stageW = w;
    if (h > 0) this.stageH = h;
  }

  /**
   * Bulk geometry update from the UI: normalised centre of every fuse ring,
   * measured from the DOM. Targets that vanished are dropped; targets not yet
   * measured keep their placeholder layout position.
   */
  setTargetFusePositions(list: ReadonlyArray<FusePoint>) {
    const alive = new Set(this.targets.map((t) => t.id));
    const next = new Map<number, { x: number; y: number }>();
    for (const p of list) {
      if (!alive.has(p.id)) continue;
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      next.set(p.id, { x: p.x, y: p.y });
    }
    for (const t of this.targets) {
      if (!next.has(t.id)) {
        const prev = this.fusePositions.get(t.id);
        if (prev) next.set(t.id, prev);
      }
    }
    this.fusePositions = next;
  }

  setMatchPos(xN: number, yN: number) {
    this.matchPos = { x: clamp01(xN), y: clamp01(yN) };
  }

  setKeyAim(on: boolean) {
    this.keyAim = on;
  }

  /** Nearest fuse within reach of the flame, or null. */
  private findFuseHit(): FieldTarget | null {
    let best: FieldTarget | null = null;
    let bestDist = FUSE_HIT_RADIUS;
    for (const t of this.targets) {
      const p = this.fusePositions.get(t.id);
      if (!p) continue;
      const dx = (this.matchPos.x - p.x) * this.stageW;
      const dy = (this.matchPos.y - p.y) * this.stageH;
      const d = Math.hypot(dx, dy);
      if (d < bestDist) {
        bestDist = d;
        best = t;
      }
    }
    return best;
  }

  // ───────────────────────────── field spawning ───────────────────────────

  private spawnField() {
    this.targets = [];
    this.fusePositions.clear();
    this.pendingSpawns = [];
    this.targetSeq = 0;
    this.spawnBag = [];
    this.chargedId = null;

    const span = FIELD_MAX - FIELD_MIN + 1;
    const count = FIELD_MIN + Math.min(span - 1, Math.floor(this.rng() * span));
    for (let i = 0; i < count; i++) this.addTarget(i, count);
    this.aimTargetId = this.targets[0]?.id ?? null;
  }

  /** Add one random firework from the unlocked pool. */
  private addTarget(slotIndex?: number, slotCount?: number): FieldTarget {
    const firework = this.pickSpawnFirework();
    const variant = this.pickVariant(firework);
    const id = ++this.targetSeq;
    const target: FieldTarget = { id, firework, variant };
    this.targets = [...this.targets, target];

    // Placeholder geometry until the UI measures the real DOM fuse ring.
    const total = slotCount ?? this.targets.length;
    const idx = slotIndex ?? this.targets.length - 1;
    const x = total > 1 ? 0.14 + (0.72 * idx) / (total - 1) : 0.5;
    this.fusePositions.set(id, { x, y: 0.42 });

    if (this.aimTargetId === null) this.aimTargetId = id;
    return target;
  }

  private countType(id: FireworkId): number {
    let n = 0;
    for (const t of this.targets) if (t.firework === id) n++;
    return n;
  }

  /** Draw firework types from a shuffled bag so every unlocked style appears. */
  private pickSpawnFirework(): FireworkId {
    if (this.spawnBag.length === 0) {
      const unlocked = FIREWORKS.filter((f) => this.isUnlocked(f.id)).map((f) => f.id);
      for (let i = unlocked.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        const tmp = unlocked[i]!;
        unlocked[i] = unlocked[j]!;
        unlocked[j] = tmp;
      }
      this.spawnBag = unlocked;
    }
    let id = this.spawnBag.shift()!;
    // never let the sky fill up with one style when there is an alternative
    if (this.countType(id) >= 2) {
      const altIdx = this.spawnBag.findIndex((x) => this.countType(x) < 2);
      if (altIdx >= 0) {
        const alt = this.spawnBag.splice(altIdx, 1)[0]!;
        this.spawnBag.push(id);
        id = alt;
      }
    }
    return id;
  }

  private pickUnused(count: number, used: number[]): number {
    const free: number[] = [];
    for (let i = 0; i < count; i++) if (!used.includes(i)) free.push(i);
    const pool = free.length > 0 ? free : Array.from({ length: count }, (_, i) => i);
    return pool[Math.min(pool.length - 1, Math.floor(this.rng() * pool.length))] ?? 0;
  }

  /** Roll a colourway, burst shape, size, facing and tilt that stand apart. */
  private pickVariant(firework: FireworkId): FireworkVariant {
    // Every firework in the sky gets its own colourway — with 8 palettes and
    // at most 7 targets there is always a fresh one available.
    const palette = this.pickUnused(
      PALETTES.length,
      this.targets.map((t) => t.variant.palette),
    );
    // Prefer a burst shape no one else in the sky is using, especially peers
    // of the same firework category (classic / double / crackling).
    const allShapes = this.targets.map((t) => t.variant.shape);
    const peerShapes = this.targets.filter((t) => t.firework === firework).map((t) => t.variant.shape);
    const shape = this.pickUnused(3, [...new Set([...peerShapes, ...allShapes])]);
    const scale = Math.round((0.82 + this.rng() * 0.36) * 100) / 100;
    const flip = this.rng() < 0.5;
    const tilt = Math.round((this.rng() * 2 - 1) * 4 * 10) / 10;
    return { palette, shape, scale, flip, tilt };
  }

  // ───────────────────────────── ignition ─────────────────────────────────

  /**
   * Strike a match: consumes exactly ONE matchstick and starts the burning
   * attempt. Ignored while another attempt is burning, so rapid clicks can
   * never deduct twice or start overlapping attempts.
   */
  strike(): boolean {
    if (this.status !== 'playing' || this.phase !== 'idle' || this.matches <= 0) return false;
    const stageDef = STAGES[this.stage];
    const burnTotal = Math.max(900, Math.round(stageDef.burnMs * WIND[this.wind].burnFactor));

    this.matches -= 1;
    this.phase = 'burning';
    this.attemptId += 1;
    this.burnTotalMs = burnTotal;
    this.burnLeftMs = burnTotal;
    this.chargedId = null;
    this.fuseElapsedMs = 0;
    this.feedback = null;
    this.runRewards = null;

    this.emit({ type: 'strike', wind: this.wind, burnMs: burnTotal });
    this.publish();
    this.emitFrame({ inFuse: this.findFuseHit() !== null });
    return true;
  }

  private success(now: number) {
    if (this.phase !== 'burning') return;
    const target = this.chargedId !== null ? this.targets.find((t) => t.id === this.chargedId) : undefined;
    if (!target) {
      this.fail('wind', now);
      return;
    }
    const fw = FIREWORK_BY_ID[target.firework];
    const fusePos = this.fusePositions.get(target.id) ?? { x: 0.5, y: 0.4 };
    this.phase = 'idle';
    this.keyAim = false;
    this.chargedId = null;
    this.fuseElapsedMs = 0;
    this.burnLeftMs = 0;

    // The lit firework bursts and leaves the sky; a fresh one drifts in soon.
    this.targets = this.targets.filter((t) => t.id !== target.id);
    this.fusePositions.delete(target.id);
    this.pendingSpawns.push({ at: now + RESPAWN_MS });
    if (this.aimTargetId === target.id) {
      this.aimTargetId = this.targets[0]?.id ?? null;
    }

    this.totalIgnited += 1;
    this.score += fw.points;
    this.combo += 1;

    const bonus = comboBonusNext(this.combo);
    const gain = fw.reward + bonus;
    this.matches += gain;
    this.matchesEarned += gain;
    this.runRewards = { reward: fw.reward, bonus };

    // records: best score/combo update incrementally and are persisted at once
    if (this.score > this.records.bestScore) {
      this.records.bestScore = this.score;
      this.newBest = this.runStartBest > 0 || this.score > 0;
    }
    this.records.bestCombo = Math.max(this.records.bestCombo, this.combo);
    this.records.totalIgnited += 1;
    this.records.totalMatchesEarned += gain;

    const prevStage = this.stage;
    const nextStage = stageForIgnited(this.totalIgnited);
    const stageUp = nextStage > prevStage;
    if (stageUp) {
      this.stage = nextStage;
      this.spawnBag = [];
      this.rollWeather(now, true);
    }

    this.feedbackId += 1;
    this.feedback = {
      id: this.feedbackId,
      kind: bonus > 0 ? 'combo' : 'reward',
      title: `+${gain} matchstick${gain === 1 ? '' : 's'}`,
      detail:
        bonus > 0
          ? `${fw.name} · +${fw.points} pts · combo bonus +${bonus}`
          : `${fw.name} · +${fw.points} pts`,
    };

    saveRecords(this.records);
    this.emit({
      type: 'success',
      firework: fw.id,
      targetId: target.id,
      variant: target.variant,
      x: fusePos.x,
      y: fusePos.y,
      points: fw.points,
      reward: fw.reward,
      bonus,
      combo: this.combo,
      stageUp,
    });
    if (stageUp) {
      this.stageUpId += 1;
      this.stageUp = { id: this.stageUpId, stage: this.stage };
      this.emit({ type: 'stage', stage: this.stage });
    }
    this.publish();
    this.emitFrame({ inFuse: false });
  }

  private fail(reason: FailReason, _now: number) {
    if (this.phase !== 'burning') return;
    const charged = this.chargedId !== null ? this.targets.find((t) => t.id === this.chargedId) : undefined;
    const fw = charged ? FIREWORK_BY_ID[charged.firework] : null;
    const comboBroken = this.combo > 0;
    this.phase = 'idle';
    this.keyAim = false;
    this.chargedId = null;
    this.fuseElapsedMs = 0;
    this.burnLeftMs = 0;
    this.combo = 0;
    this.runRewards = null;

    this.feedbackId += 1;
    this.feedback = {
      id: this.feedbackId,
      kind: 'danger',
      title: reason === 'gust' ? 'A gust blew it out!' : 'The wind blew it out!',
      detail: fw
        ? comboBroken
          ? `${fw.name} fizzled · combo reset`
          : `${fw.name} fizzled — strike again fast`
        : comboBroken
          ? 'Combo reset — strike again fast'
          : 'Reach a fuse before the flame dies',
    };

    this.emit({ type: 'fail', reason, firework: fw?.id ?? null, comboBroken });
    this.publish();
    this.emitFrame({ inFuse: false });

    // Out of matches → Game Over immediately (only once, after the failed attempt).
    if (this.matches <= 0) this.finishGame();
  }

  private finishGame() {
    if (this.status === 'gameover') return;
    this.status = 'gameover';
    this.phase = 'idle';
    this.keyAim = false;
    this.chargedId = null;
    this.fuseElapsedMs = 0;
    this.pendingSpawns = [];
    this.stopLoop();
    this.gust = { phase: 'none', impactAt: 0, endAt: 0 };
    this.newBest = this.score > 0 && this.score > this.runStartBest;
    saveRecords(this.records);
    this.emit({ type: 'gameover', newBest: this.newBest, score: this.score });
    this.publish();
  }

  // ───────────────────────────── weather ──────────────────────────────────

  private range([min, max]: readonly [number, number]): number {
    return min + this.rng() * (max - min);
  }

  private pickWind(): { level: WindLevel; dir: 1 | -1 } {
    const weights = STAGES[this.stage].weights;
    const total = WIND_ORDER.reduce((sum, w) => sum + weights[w], 0);
    let roll = this.rng() * total;
    let level: WindLevel = 'calm';
    for (const w of WIND_ORDER) {
      roll -= weights[w];
      if (roll < 0) {
        level = w;
        break;
      }
    }
    return { level, dir: this.rng() < 0.5 ? -1 : 1 };
  }

  private rollWeather(now: number, rerollWind: boolean) {
    const st = STAGES[this.stage];
    if (rerollWind) {
      const next = this.pickWind();
      const changed = next.level !== this.wind || next.dir !== this.windDir;
      this.wind = next.level;
      this.windDir = next.dir;
      if (changed) this.emit({ type: 'wind-change', wind: this.wind, dir: this.windDir });
    }
    this.windNextAt = now + this.range(st.windEvery);
    if (st.gustEvery) {
      if (this.gust.phase !== 'none') {
        this.gust = { phase: 'none', impactAt: 0, endAt: 0 };
        this.emit({ type: 'gust-end' });
      }
      this.nextGustAt = now + this.range(st.gustEvery);
    } else {
      this.gust = { phase: 'none', impactAt: 0, endAt: 0 };
      this.nextGustAt = Infinity;
    }
  }

  // ───────────────────────────── main loop ────────────────────────────────

  private startLoop() {
    if (this.raf !== null || typeof requestAnimationFrame !== 'function') return;
    this.lastTs = this.nowFn();
    this.raf = requestAnimationFrame(this.frame);
  }

  private stopLoop() {
    if (this.raf !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this.raf);
    this.raf = null;
  }

  private frame = () => {
    this.raf = null;
    if (this.status !== 'playing') return;
    const now = this.nowFn();
    const dt = Math.max(0, Math.min(90, now - this.lastTs));
    this.lastTs = now;
    this.step(now, dt);
    if (this.status === 'playing' && this.raf === null) {
      this.raf = requestAnimationFrame(this.frame);
    }
  };

  private step(now: number, dt: number) {
    const st = STAGES[this.stage];

    // 0 · respawn any fireworks that burst a moment ago
    if (this.pendingSpawns.length > 0) {
      const due = this.pendingSpawns.filter((p) => now >= p.at);
      if (due.length > 0) {
        this.pendingSpawns = this.pendingSpawns.filter((p) => now < p.at);
        for (let i = 0; i < due.length; i++) this.addTarget();
        if (this.aimTargetId === null || !this.targets.some((t) => t.id === this.aimTargetId)) {
          this.aimTargetId = this.targets[0]?.id ?? null;
        }
        this.publish();
      }
    }

    // 1 · wind changes
    if (now >= this.windNextAt) {
      const next = this.pickWind();
      const changed = next.level !== this.wind || next.dir !== this.windDir;
      this.wind = next.level;
      this.windDir = next.dir;
      this.windNextAt = now + this.range(st.windEvery);
      if (changed) {
        this.emit({ type: 'wind-change', wind: this.wind, dir: this.windDir });
        this.publish();
      }
    }

    // 2 · gust lifecycle (warning → impact → active → clear)
    if (this.gust.phase === 'none') {
      if (st.gustEvery && now >= this.nextGustAt) {
        this.gust = {
          phase: 'warning',
          impactAt: now + GUST_WARN_MS,
          endAt: now + GUST_WARN_MS + GUST_ACTIVE_MS,
        };
        this.emit({ type: 'gust-warning' });
        this.publish();
      }
    } else if (this.gust.phase === 'warning') {
      if (now >= this.gust.impactAt) {
        this.gust = { ...this.gust, phase: 'active' };
        this.emit({ type: 'gust-active' });
        this.publish();
        if (this.phase === 'burning') {
          const charged = this.chargedId !== null ? this.targets.find((t) => t.id === this.chargedId) : undefined;
          const wonNow = !!charged && this.fuseElapsedMs >= FIREWORK_BY_ID[charged.firework].fuseMs;
          if (wonNow) this.success(now);
          else this.fail('gust', now);
          return;
        }
      }
    } else if (this.gust.phase === 'active' && now >= this.gust.endAt) {
      this.gust = { phase: 'none', impactAt: 0, endAt: 0 };
      this.nextGustAt = st.gustEvery ? now + this.range(st.gustEvery) : Infinity;
      this.emit({ type: 'gust-end' });
      this.publish();
    }

    if (this.status !== 'playing') return;

    // 3 · burning attempt
    if (this.phase === 'burning') {
      if (this.keyAim) this.moveFlameTowardAim(dt);

      this.burnLeftMs = Math.max(0, this.burnLeftMs - dt);
      const hit = this.findFuseHit();
      if (hit) {
        if (this.chargedId !== hit.id) {
          // moving to a different fuse starts that fuse's charge from zero
          this.chargedId = hit.id;
          this.fuseElapsedMs = 0;
        }
        const fw = FIREWORK_BY_ID[hit.firework];
        this.fuseElapsedMs = Math.min(fw.fuseMs, this.fuseElapsedMs + dt);
      } else if (this.chargedId !== null) {
        if (!this.targets.some((t) => t.id === this.chargedId)) {
          this.chargedId = null;
          this.fuseElapsedMs = 0;
        } else {
          this.fuseElapsedMs = Math.max(0, this.fuseElapsedMs - dt * 2.4);
        }
      }
      this.emitFrame({ inFuse: hit !== null });

      if (this.chargedId !== null) {
        const charged = this.targets.find((t) => t.id === this.chargedId);
        if (charged && this.fuseElapsedMs >= FIREWORK_BY_ID[charged.firework].fuseMs) {
          this.success(now);
          return;
        }
      }
      if (this.burnLeftMs <= 0) {
        this.fail('wind', now);
        return;
      }
    } else {
      // keep the idle match resting on the matchbox, in sync with resize
      this.emitFrame({ inFuse: false });
    }
  }

  private moveFlameTowardAim(dt: number) {
    const aim = this.targets.find((t) => t.id === this.aimTargetId);
    const pos =
      (aim ? this.fusePositions.get(aim.id) : undefined) ??
      this.targets.map((t) => this.fusePositions.get(t.id)).find((p) => p !== undefined);
    if (!pos) return;
    const dxPx = (pos.x - this.matchPos.x) * this.stageW;
    const dyPx = (pos.y - this.matchPos.y) * this.stageH;
    const dist = Math.hypot(dxPx, dyPx);
    if (dist < 0.5) return;
    const stepPx = Math.min(dist, (KEY_AIM_SPEED * dt) / 1000);
    const ratio = stepPx / dist;
    this.matchPos = {
      x: clamp01(this.matchPos.x + (dxPx / this.stageW) * ratio),
      y: clamp01(this.matchPos.y + (dyPx / this.stageH) * ratio),
    };
  }

  destroy() {
    this.stopLoop();
    this.listeners.clear();
    this.eventListeners.clear();
    this.onFrame = null;
  }
}
