import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import type { DeviceTier } from '../../lib/device';
import type { ColorKey } from '../../lib/fireworks/palette';
import { layout } from '../../lib/interaction';
import { useExperience } from '../../lib/store';
import { GoldDigit } from './objects/GoldDigit';
import { Balloon, GiftBox, GlowSphere, GoldStar, Ornament, Ribbon } from './objects/items';
import { useFloaty } from './objects/useFloaty';

const VIS_H = 2 * Math.tan((35 * Math.PI) / 360) * 9;

type Kind = 'star' | 'digit2' | 'digit7' | 'balloonGold' | 'balloonRose' | 'ribbon' | 'gift' | 'ornament' | 'orb';

interface Def {
  kind: Kind;
  /** viewport fractions (0…1) */
  x: number;
  y: number;
  z: number;
  scale: number;
  rot: [number, number, number];
  phase: number;
  delay: number;
  chime: number;
  sound?: 'chime' | 'pop';
  colors: ColorKey[];
  fxPower?: number;
  /** skipped on low-tier devices */
  secondary?: boolean;
  floatAmp?: number;
  floatSpeed?: number;
}

/* Desktop / landscape cast — frames the hero on both sides without crowding it. */
const DESKTOP: Def[] = [
  { kind: 'star', x: 0.085, y: 0.24, z: 0.0, scale: 0.34, rot: [0.25, 0.35, -0.28], phase: 0.2, delay: 0.05, chime: 4, colors: ['gold', 'champagne', 'white'] },
  { kind: 'digit7', x: 0.9, y: 0.225, z: 0.25, scale: 0.58, rot: [0.1, -0.45, 0.16], phase: 1.4, delay: 0.12, chime: 5, colors: ['gold', 'champagne'] },
  { kind: 'balloonGold', x: 0.068, y: 0.56, z: 0.1, scale: 0.5, rot: [0, 0, 0.12], phase: 2.6, delay: 0.18, chime: 0, sound: 'pop', colors: ['gold', 'amber', 'champagne'], floatAmp: 0.16, floatSpeed: 0.85 },
  { kind: 'ribbon', x: 0.925, y: 0.5, z: -0.25, scale: 0.6, rot: [0.1, 0.5, -0.3], phase: 3.3, delay: 0.26, chime: 6, colors: ['pink', 'rose', 'champagne'] },
  { kind: 'gift', x: 0.105, y: 0.86, z: 0.35, scale: 0.54, rot: [0, 0.55, 0], phase: 4.1, delay: 0.32, chime: 1, sound: 'pop', colors: ['pink', 'gold', 'red'] },
  { kind: 'ornament', x: 0.915, y: 0.835, z: 0.25, scale: 0.52, rot: [0, 0, 0], phase: 5.0, delay: 0.38, chime: 2, colors: ['violet', 'pink', 'champagne'] },
  { kind: 'orb', x: 0.205, y: 0.82, z: -0.2, scale: 0.46, rot: [0, 0, 0], phase: 0.9, delay: 0.44, chime: 3, colors: ['gold', 'champagne', 'white'], secondary: true },
  { kind: 'star', x: 0.8, y: 0.14, z: -0.3, scale: 0.24, rot: [0.4, 0.2, 0.3], phase: 2.0, delay: 0.48, chime: 5, colors: ['gold', 'ivory'], secondary: true },
  { kind: 'balloonRose', x: 0.845, y: 0.76, z: -0.6, scale: 0.42, rot: [0, 0, -0.16], phase: 3.8, delay: 0.52, chime: 1, sound: 'pop', colors: ['pink', 'rose', 'magenta'], secondary: true, floatAmp: 0.14, floatSpeed: 0.8 },
];

/* Compact portrait cast — top and bottom bands only, so the 3D “2027” and the
   hero copy keep their full width on phones. Scales are larger because the
   portrait world-scale factor `k` is clamped at 0.3. */
const MOBILE: Def[] = [
  { kind: 'star', x: 0.22, y: 0.135, z: 0.0, scale: 0.5, rot: [0.25, 0.35, -0.25], phase: 0.2, delay: 0.05, chime: 4, colors: ['gold', 'champagne', 'white'] },
  { kind: 'digit7', x: 0.855, y: 0.155, z: 0.25, scale: 1.0, rot: [0.1, -0.42, 0.16], phase: 1.4, delay: 0.12, chime: 5, colors: ['gold', 'champagne'] },
  { kind: 'balloonGold', x: 0.115, y: 0.225, z: 0.05, scale: 0.56, rot: [0, 0, 0.1], phase: 2.6, delay: 0.2, chime: 0, sound: 'pop', colors: ['gold', 'amber', 'champagne'], floatAmp: 0.1, floatSpeed: 0.85 },
  { kind: 'ribbon', x: 0.885, y: 0.735, z: -0.2, scale: 0.82, rot: [0.1, 0.4, -0.3], phase: 3.3, delay: 0.32, chime: 6, colors: ['pink', 'rose', 'champagne'] },
  { kind: 'gift', x: 0.19, y: 0.815, z: 0.3, scale: 0.88, rot: [0, 0.45, 0], phase: 4.1, delay: 0.38, chime: 1, sound: 'pop', colors: ['pink', 'gold', 'red'] },
  { kind: 'ornament', x: 0.89, y: 0.82, z: 0.25, scale: 0.78, rot: [0, 0, 0], phase: 5.0, delay: 0.44, chime: 2, colors: ['violet', 'pink', 'champagne'] },
  { kind: 'balloonRose', x: 0.93, y: 0.245, z: -0.15, scale: 0.58, rot: [0, 0, -0.12], phase: 3.8, delay: 0.26, chime: 1, sound: 'pop', colors: ['pink', 'rose', 'magenta'], secondary: true, floatAmp: 0.1, floatSpeed: 0.8 },
  { kind: 'orb', x: 0.275, y: 0.72, z: -0.3, scale: 0.72, rot: [0, 0, 0], phase: 0.9, delay: 0.5, chime: 3, colors: ['gold', 'champagne', 'white'], secondary: true },
];

/* Two discreet ornaments for the calm landing scene. */
const LANDING_DESKTOP: Def[] = [
  { kind: 'star', x: 0.11, y: 0.315, z: 0.0, scale: 0.42, rot: [0.25, 0.3, -0.25], phase: 0.4, delay: 0.9, chime: 4, colors: ['gold'] },
  { kind: 'orb', x: 0.885, y: 0.7, z: -0.3, scale: 0.62, rot: [0, 0, 0], phase: 1.8, delay: 1.25, chime: 3, colors: ['gold'] },
];
const LANDING_MOBILE: Def[] = [
  { kind: 'star', x: 0.13, y: 0.235, z: 0.0, scale: 0.36, rot: [0.25, 0.3, -0.25], phase: 0.4, delay: 0.9, chime: 4, colors: ['gold'] },
  { kind: 'orb', x: 0.875, y: 0.69, z: -0.3, scale: 0.52, rot: [0, 0, 0], phase: 1.8, delay: 1.2, chime: 3, colors: ['gold'] },
];

function Visual({ kind }: { kind: Kind }) {
  switch (kind) {
    case 'star':
      return <GoldStar />;
    case 'digit2':
      return <GoldDigit digit="2" />;
    case 'digit7':
      return <GoldDigit digit="7" />;
    case 'balloonGold':
      return <Balloon color="#ffc64a" highlight="#fff3d1" />;
    case 'balloonRose':
      return <Balloon color="#ff5f9e" highlight="#ffe0ec" />;
    case 'ribbon':
      return <Ribbon color="#ffd35c" />;
    case 'gift':
      return <GiftBox wrap="#b32048" ribbon="#ffd35c" />;
    case 'ornament':
      return <Ornament color="#7b4dff" trim="#ffd35c" />;
    case 'orb':
    default:
      return <GlowSphere color="#ffd24a" size={0.32} />;
  }
}

interface FloatItemProps {
  def: Def;
  k: number;
  visW: number;
  active: boolean;
  interactive: boolean;
  reduced: boolean;
}

function FloatItem({ def, k, visW, active, interactive, reduced }: FloatItemProps) {
  const { ref, handlers, resetCursor } = useFloaty({
    position: [(def.x - 0.5) * visW, (0.5 - def.y) * VIS_H, def.z],
    rotation: def.rot,
    scale: def.scale * k,
    floatAmp: def.floatAmp ?? 0.16,
    floatSpeed: def.floatSpeed ?? 1,
    phase: def.phase,
    parallax: 1.15 + def.z * 0.5,
    hoverScale: 1.14,
    wobble: 0.1,
    sound: def.sound ?? 'chime',
    chimeIndex: def.chime,
    colors: def.colors,
    fxPower: def.fxPower ?? 0.6,
    reduced,
    active,
    interactive,
    delay: def.delay,
  });

  useEffect(() => {
    if (!active) resetCursor();
  }, [active, resetCursor]);

  return (
    <group ref={ref} {...handlers} visible={false}>
      <Visual kind={def.kind} />
    </group>
  );
}

/**
 * The interactive 3D cast that orbits the golden “2027”. On the landing screen
 * only two quiet ornaments float in the night; after the finale reveal the full
 * cast of stars, digits, balloons, gifts, ribbons and baubles pops in.
 */
export function FloatingObjects({ tier, reduced }: { tier: DeviceTier; reduced: boolean }) {
  const phase = useExperience((s) => s.phase);
  const stage = useExperience((s) => s.revealStage);
  const size = useThree((s) => s.size);

  const mobile = size.width < 820 || size.width / Math.max(1, size.height) < 0.95;
  const visW = VIS_H * (size.width / Math.max(1, size.height));
  const k = Math.min(1.7, Math.max(0.3, visW / 9.08));

  const landing = phase === 'landing';
  const celebrating = phase === 'celebration' && stage >= 3;
  const cast = (mobile ? MOBILE : DESKTOP).filter((d) => tier === 'high' || !d.secondary);
  const quiet = mobile ? LANDING_MOBILE : LANDING_DESKTOP;

  // Landing ornaments hand over to the full cast once the show begins.
  const landingActive = landing && layout.heroVisible;

  return (
    <group>
      {quiet.map((def, i) => (
        <FloatItem
          key={`quiet-${mobile ? 'm' : 'd'}-${i}`}
          def={def}
          k={k}
          visW={visW}
          active={landingActive}
          interactive={false}
          reduced={reduced}
        />
      ))}
      {cast.map((def, i) => (
        <FloatItem
          key={`${mobile ? 'm' : 'd'}-${i}`}
          def={def}
          k={k}
          visW={visW}
          active={celebrating}
          interactive={!landing}
          reduced={reduced}
        />
      ))}
    </group>
  );
}
