import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { audio } from '../../../lib/audio';
import { getFireworksEngine } from '../../../lib/fireworks/instance';
import type { ColorKey } from '../../../lib/fireworks/palette';
import { layout, mark3DHit, pointer } from '../../../lib/interaction';
import { useExperience } from '../../../lib/store';

export interface FloatyOptions {
  position: readonly [number, number, number];
  rotation?: readonly [number, number, number];
  scale?: number;
  floatAmp?: number;
  floatSpeed?: number;
  phase?: number;
  parallax?: number;
  hoverScale?: number;
  wobble?: number;
  sound?: 'chime' | 'pop';
  chimeIndex?: number;
  colors?: ColorKey[];
  fxPower?: number;
  reduced: boolean;
  /** true only while this object belongs to the active scene */
  active: boolean;
  /** landing decorations float visibly but do not react to clicks */
  interactive?: boolean;
  /** stagger (seconds) before the pop-in animation starts */
  delay?: number;
}

const easeOutBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

/**
 * Shared behaviour for every floating 3D ornament: toddler-safe float, pointer
 * parallax, hover response, spring bounce, click spin, chime + sky sparkle.
 * Everything is animated imperatively so React never re-renders per frame.
 */
export function useFloaty(opts: FloatyOptions) {
  const ref = useRef<THREE.Group>(null);
  const latest = useRef(opts);
  latest.current = opts;

  const live = useRef({
    hovered: false,
    t: 0,
    popT: 0,
    hover: 0,
    bounce: 0,
    bVel: 0,
    spinX: 0,
    spinY: 0,
    spinZ: 0,
  });

  useEffect(() => {
    return () => {
      if (live.current.hovered) document.body.style.cursor = '';
    };
  }, []);

  useFrame((_, rawDt) => {
    const g = ref.current;
    if (!g) return;
    const o = latest.current;
    const s = live.current;
    const dt = Math.min(rawDt, 0.05);
    const enabled = o.active && layout.heroVisible;

    if (enabled) {
      s.popT += dt;
    } else {
      s.popT = 0;
    }
    const delay = o.delay ?? 0;
    const popRaw = Math.min(1, Math.max(0, (s.popT - delay) / 0.6));
    if (popRaw <= 0) {
      g.visible = false;
      return;
    }
    g.visible = true;
    const pop = easeOutBack(popRaw);

    if (enabled) s.t += dt;
    const t = s.t;
    const reduced = o.reduced;
    const [px, py, pz] = o.position;
    const [rx0, ry0, rz0] = o.rotation ?? [0, 0, 0];
    const par = o.parallax ?? 1;
    const amp = o.floatAmp ?? 0.14;
    const spd = o.floatSpeed ?? 1;
    const ph = o.phase ?? 0;
    const wob = o.wobble ?? 0.12;

    // gentle float + mouse parallax
    const fx = reduced ? 0 : Math.sin(t * 0.52 * spd + ph) * 0.24 * par + pointer.x * 0.36 * par;
    const fy = reduced
      ? 0
      : Math.sin(t * 0.68 * spd + ph * 1.7) * amp + Math.sin(t * 0.31 * spd + ph) * 0.05 - pointer.y * 0.24 * par;
    g.position.set(px + fx, py + fy, pz);

    // spin impulses (click) + subtle idle wobble
    s.spinX *= Math.exp(-dt * 2.5);
    s.spinY *= Math.exp(-dt * 2.1);
    s.spinZ *= Math.exp(-dt * 2.5);
    s.bVel += (-s.bounce * 130 - s.bVel * 11) * dt;
    s.bounce += s.bVel * dt;
    s.hover += ((s.hovered && enabled ? 1 : 0) - s.hover) * (1 - Math.exp(-dt * 11));

    if (reduced) {
      g.rotation.set(rx0, ry0, rz0);
    } else {
      g.rotation.set(
        rx0 + Math.sin(t * 0.5 * spd + ph) * wob - pointer.y * 0.14 * par + s.spinX,
        ry0 + Math.cos(t * 0.42 * spd + ph) * wob * 1.15 + pointer.x * 0.22 * par + s.spinY,
        rz0 + Math.sin(t * 0.6 * spd + ph * 2) * wob + s.spinZ,
      );
    }

    const hoverK = 1 + ((o.hoverScale ?? 1.14) - 1) * s.hover;
    const sc = (o.scale ?? 1) * pop * hoverK * (1 + s.bounce * 0.14);
    g.scale.setScalar(sc);
  });

  const handlers = useMemo(
    () => ({
      onPointerOver: (e: ThreeEvent<PointerEvent>) => {
        const o = latest.current;
        if (!o.interactive || !o.active || !layout.heroVisible) return;
        e.stopPropagation();
        live.current.hovered = true;
        document.body.style.cursor = 'pointer';
      },
      onPointerOut: (e: ThreeEvent<PointerEvent>) => {
        if (live.current.hovered) {
          e.stopPropagation();
          live.current.hovered = false;
          document.body.style.cursor = '';
        }
      },
      onPointerDown: (e: ThreeEvent<PointerEvent>) => {
        const o = latest.current;
        if (!o.interactive || !o.active || !layout.heroVisible) return;
        e.stopPropagation();
        mark3DHit();
      },
      onClick: (e: ThreeEvent<MouseEvent>) => {
        const o = latest.current;
        if (!o.interactive || !o.active || !layout.heroVisible) return;
        e.stopPropagation();
        mark3DHit();
        const s = live.current;
        s.spinY += (Math.random() < 0.5 ? -1 : 1) * (2.4 + Math.random() * 1.8);
        s.spinX += (Math.random() - 0.5) * 1.8;
        s.spinZ += (Math.random() - 0.5) * 2.2;
        s.bVel += 6.8;
        if (o.sound === 'pop') audio.playPop();
        else audio.playChime(o.chimeIndex ?? 0);
        if (useExperience.getState().phase === 'celebration') {
          getFireworksEngine()?.celebrateAt(
            e.nativeEvent.clientX,
            e.nativeEvent.clientY,
            o.colors ?? ['gold', 'champagne', 'white'],
            o.fxPower ?? 0.5,
          );
        }
      },
    }),
    [],
  );

  const resetCursor = useCallback(() => {
    if (live.current.hovered) {
      live.current.hovered = false;
      document.body.style.cursor = '';
    }
  }, []);

  return { ref, handlers, resetCursor };
}
