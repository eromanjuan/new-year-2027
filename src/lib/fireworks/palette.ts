/** Shared colour vocabulary for fireworks, 3D accents and particle sprites. */
export const COLOR_HEX = {
  gold: '#FFD24A',
  amber: '#FFAE2B',
  champagne: '#F7E7CE',
  ivory: '#FFF4D6',
  white: '#FFFFFF',
  silver: '#DCE6FF',
  ice: '#AFC8FF',
  red: '#FF3B4E',
  crimson: '#FF1F4B',
  coral: '#FF6B5E',
  orange: '#FF9636',
  pink: '#FF5FA2',
  rose: '#FF9BC2',
  magenta: '#F047C8',
  blue: '#3F7BFF',
  royal: '#5A6BFF',
  azure: '#2AA7FF',
  cyan: '#27E1FF',
  aqua: '#41F2D5',
  violet: '#9B5CFF',
  purple: '#8B45F5',
  lavender: '#C7A6FF',
  green: '#5CF28B',
  lime: '#B6F25C',
} as const;

export type ColorKey = keyof typeof COLOR_HEX;

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

/** A soft additive glow sprite (64px) for a given colour. */
export function makeGlowSprite(hex: string, size = 64): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const { r, g, b } = hexToRgb(hex);
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  const lift = (v: number) => Math.round(v + (255 - v) * 0.75);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.1, `rgba(${lift(r)},${lift(g)},${lift(b)},0.96)`);
  grad.addColorStop(0.24, `rgba(${r},${g},${b},0.72)`);
  grad.addColorStop(0.5, `rgba(${r},${g},${b},0.24)`);
  grad.addColorStop(0.8, `rgba(${r},${g},${b},0.05)`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return c;
}

/** A wider, softer halo for flash blooms. */
export function makeHaloSprite(hex: string, size = 128): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const { r, g, b } = hexToRgb(hex);
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, `rgba(255,255,255,0.9)`);
  grad.addColorStop(0.2, `rgba(${r},${g},${b},0.5)`);
  grad.addColorStop(0.55, `rgba(${r},${g},${b},0.14)`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return c;
}
