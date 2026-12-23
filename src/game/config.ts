/**
 * MATCH OR MISS — game configuration.
 *
 * Pure data + tiny helpers shared by the game core, the UI and the FX layer.
 * Keeping every tunable number here makes the balance easy to audit.
 */

export type FireworkId = 'small' | 'medium' | 'large' | 'roman' | 'giant';
export type WindLevel = 'calm' | 'breeze' | 'medium' | 'strong';
export type GustPhase = 'none' | 'warning' | 'active';

export const START_MATCHES = 10;
export const MAX_MATCHES = 99;
/** How many fireworks are kept in the sky at once (random, inclusive). */
export const FIELD_MIN = 3;
export const FIELD_MAX = 7;
/** Delay between a firework bursting and its replacement drifting in (ms). */
export const RESPAWN_MS = 460;

/**
 * Colourways rolled for every firework that drifts into the sky. The first
 * colour is the primary hue, the second an accent and the third the white-hot
 * core. They tint the SVG artwork, the fuse aura, the canvas burst and the
 * pitch of the explosion sound.
 */
export interface FireworkPalette {
  name: string;
  colors: [string, string, string];
}

export const PALETTES: readonly FireworkPalette[] = [
  { name: 'Classic Ember', colors: ['#ff4d5a', '#ffd24a', '#fff3d6'] },
  { name: 'Rose Nebula', colors: ['#ff5fa2', '#27e1ff', '#fff0fb'] },
  { name: 'Solar Gold', colors: ['#ffb02e', '#ff7a3d', '#fff2c4'] },
  { name: 'Emerald Comet', colors: ['#3df28a', '#27e1ff', '#eaffef'] },
  { name: 'Royal Violet', colors: ['#9b5cff', '#ff7ae0', '#f4e9ff'] },
  { name: 'Ice Blue', colors: ['#27b8ff', '#7af2ff', '#e8fbff'] },
  { name: 'Tangerine Pop', colors: ['#ff8a2b', '#ffe066', '#fff5db'] },
  { name: 'Cherry Lime', colors: ['#ff3b6b', '#8dff5a', '#fff3d6'] },
];

/** Per-target variation so no two fireworks in the sky look or sound alike. */
export interface FireworkVariant {
  /** Index into PALETTES — artwork colours, aura, FX palette and sound pitch. */
  palette: number;
  /** 0..2 — selects the explosion choreography and sound pattern. */
  shape: number;
  /** Relative size multiplier (about 0.82 – 1.18). */
  scale: number;
  /** Mirror the artwork horizontally. */
  flip: boolean;
  /** Resting tilt in degrees. */
  tilt: number;
}

export interface FireworkDef {
  id: FireworkId;
  /** Full display name. */
  name: string;
  /** Short label for the legend cards. */
  short: string;
  /** Matchsticks rewarded on a successful ignition. */
  reward: number;
  /** Points awarded on a successful ignition. */
  points: number;
  /** How long the flame must stay on the fuse to ignite it. */
  fuseMs: number;
  /** 0-based stage index at which this firework unlocks. */
  unlockStage: number;
  /** Primary / secondary / core colours used by the FX layer. */
  colors: [string, string, string];
  /** Nominal duration of the explosion animation (ms). */
  burstMs: number;
  blurb: string;
}

export const FIREWORKS: readonly FireworkDef[] = [
  {
    id: 'small',
    name: 'Small Firecracker',
    short: 'Small',
    reward: 1,
    points: 10,
    fuseMs: 160,
    unlockStage: 0,
    colors: ['#ff5a5a', '#ffd24a', '#fff3d6'],
    burstMs: 520,
    blurb: 'Quick pop · easy fuse',
  },
  {
    id: 'medium',
    name: 'Medium Firecracker',
    short: 'Medium',
    reward: 2,
    points: 25,
    fuseMs: 280,
    unlockStage: 0,
    colors: ['#ff5fa2', '#27e1ff', '#fff3d6'],
    burstMs: 640,
    blurb: 'Twin burst · brisk fuse',
  },
  {
    id: 'large',
    name: 'Large Firecracker',
    short: 'Large',
    reward: 3,
    points: 50,
    fuseMs: 420,
    unlockStage: 0,
    colors: ['#ffd24a', '#ff7a3d', '#fff6df'],
    burstMs: 820,
    blurb: 'Golden bloom · steady hand',
  },
  {
    id: 'roman',
    name: 'Roman Candle',
    short: 'Roman',
    reward: 4,
    points: 75,
    fuseMs: 600,
    unlockStage: 2,
    colors: ['#27e1ff', '#9b5cff', '#ffd24a'],
    burstMs: 900,
    blurb: 'Cascade of comets · slower fuse',
  },
  {
    id: 'giant',
    name: 'Giant Fireworks',
    short: 'Giant',
    reward: 5,
    points: 100,
    fuseMs: 800,
    unlockStage: 3,
    colors: ['#ffd24a', '#ff5fa2', '#27e1ff'],
    burstMs: 1150,
    blurb: 'Sky-filling finale · longest fuse',
  },
];

export const FIREWORK_BY_ID: Record<FireworkId, FireworkDef> = Object.fromEntries(
  FIREWORKS.map((f) => [f.id, f]),
) as Record<FireworkId, FireworkDef>;

export interface WindDef {
  id: WindLevel;
  label: string;
  short: string;
  desc: string;
  /** Multiplier applied to the match's base burn time. */
  burnFactor: number;
  /** 0..1 intensity used by visuals and audio. */
  strength: number;
}

export const WIND: Record<WindLevel, WindDef> = {
  calm: {
    id: 'calm',
    label: 'Calm Wind',
    short: 'Calm',
    desc: 'Steady flame — full burn time',
    burnFactor: 1,
    strength: 0.08,
  },
  breeze: {
    id: 'breeze',
    label: 'Light Breeze',
    short: 'Breeze',
    desc: 'The flame flickers — 12% less burn time',
    burnFactor: 0.88,
    strength: 0.32,
  },
  medium: {
    id: 'medium',
    label: 'Medium Wind',
    short: 'Medium',
    desc: 'Unstable flame — 26% less burn time',
    burnFactor: 0.74,
    strength: 0.6,
  },
  strong: {
    id: 'strong',
    label: 'Strong Wind',
    short: 'Strong',
    desc: 'Howling gusts — 44% less burn time',
    burnFactor: 0.56,
    strength: 1,
  },
};

export const WIND_ORDER: readonly WindLevel[] = ['calm', 'breeze', 'medium', 'strong'];

export interface StageDef {
  index: number;
  name: string;
  tagline: string;
  /** Permanently ignited fireworks needed to reach this stage. */
  at: number;
  /** Base match burn time before the wind multiplier (ms). */
  burnMs: number;
  /** Relative chance of each wind level (sums to 100). */
  weights: Record<WindLevel, number>;
  /** Min / max delay between wind changes (ms). */
  windEvery: [number, number];
  /** Min / max delay between gusts (ms), or null for no gusts. */
  gustEvery: [number, number] | null;
}

export const STAGES: readonly StageDef[] = [
  {
    index: 0,
    name: 'Calm Night',
    tagline: 'Learn the rhythm — the sky is kind.',
    at: 0,
    burnMs: 3600,
    weights: { calm: 80, breeze: 20, medium: 0, strong: 0 },
    windEvery: [5200, 7600],
    gustEvery: null,
  },
  {
    index: 1,
    name: 'The Breeze',
    tagline: 'The wind picks up and the flame begins to dance.',
    at: 3,
    burnMs: 3300,
    weights: { calm: 42, breeze: 38, medium: 20, strong: 0 },
    windEvery: [4600, 6800],
    gustEvery: null,
  },
  {
    index: 2,
    name: 'Wind Attack',
    tagline: 'Watch for gusts — beat them to the fuse.',
    at: 7,
    burnMs: 3000,
    weights: { calm: 24, breeze: 34, medium: 28, strong: 14 },
    windEvery: [4000, 5800],
    gustEvery: [10000, 15000],
  },
  {
    index: 3,
    name: 'Midnight Rush',
    tagline: 'Giant fireworks unlocked — think fast.',
    at: 12,
    burnMs: 2800,
    weights: { calm: 12, breeze: 28, medium: 34, strong: 26 },
    windEvery: [3400, 5000],
    gustEvery: [8000, 11800],
  },
  {
    index: 4,
    name: "New Year's Eve",
    tagline: 'The storm is here. Light up the whole sky!',
    at: 18,
    burnMs: 2600,
    weights: { calm: 6, breeze: 22, medium: 36, strong: 36 },
    windEvery: [3000, 4400],
    gustEvery: [6000, 9200],
  },
];

/** How long the "gust incoming" warning shows before a gust hits. */
export const GUST_WARN_MS = 1150;
/** How long the gust itself lasts. */
export const GUST_ACTIVE_MS = 950;

/** Combo milestones: consecutive ignitions → bonus matchsticks. */
export const COMBO_BONUS: ReadonlyArray<readonly [number, number]> = [
  [10, 5],
  [5, 2],
  [3, 1],
];

export function comboBonusNext(combo: number): number {
  for (const [at, bonus] of COMBO_BONUS) {
    if (combo === at) return bonus;
  }
  return 0;
}

export function comboBonusFor(combo: number): number {
  let total = 0;
  for (const [at, bonus] of COMBO_BONUS) {
    if (combo >= at) total += bonus;
  }
  return total;
}

export function stageForIgnited(ignited: number): number {
  let idx = 0;
  for (const s of STAGES) {
    if (ignited >= s.at) idx = s.index;
  }
  return idx;
}

/** Next combo milestone (or null when all milestones are earned). */
export function nextComboMilestone(combo: number): { at: number; bonus: number } | null {
  const upcoming = [...COMBO_BONUS].sort((a, b) => a[0] - b[0]).find(([at]) => combo < at);
  return upcoming ? { at: upcoming[0], bonus: upcoming[1] } : null;
}

/** Rank title shown on the game over screen. */
export function rankFor(score: number): string {
  if (score >= 1500) return 'Master of the Midnight Sky';
  if (score >= 900) return 'Fireworks Virtuoso';
  if (score >= 500) return 'Sky Illuminator';
  if (score >= 250) return 'Spark Chaser';
  if (score >= 100) return 'Fuse Finder';
  return 'Lucky Striker';
}
