import { useEffect, useRef } from 'react';
import { FireworksEngine } from '../lib/fireworks/engine';
import { setFireworksEngine } from '../lib/fireworks/instance';
import { was3DHit } from '../lib/interaction';
import { useExperience } from '../lib/store';

const INTERACTIVE_SELECTOR = 'button, a, input, textarea, select, [role="button"], [data-interactive]';

/**
 * Full-viewport Canvas 2D layer for the fireworks simulation. It sits above
 * the midnight backdrop and below the 3D scene, so bursts glow *behind* the
 * golden “2027” and the hero typography.
 */
export function FireworksCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const state = useExperience.getState();

    let engine: FireworksEngine;
    try {
      engine = new FireworksEngine({
        canvas,
        flashEl: flashRef.current,
        reducedMotion: state.reducedMotion,
        lowPower: state.tier === 'low',
        onReveal: (stage) => useExperience.getState().setRevealStage(stage),
        onAutoLetter: () => {
          const s = useExperience.getState();
          if (s.phase === 'celebration' && !s.letterOpen) s.setLetterOpen(true);
        },
      });
    } catch (err) {
      console.warn('Fireworks engine could not start:', err);
      return;
    }

    setFireworksEngine(engine);
    engine.start();

    const unsubscribe = useExperience.subscribe((s, prev) => {
      if (s.reducedMotion !== prev.reducedMotion) engine.setReducedMotion(s.reducedMotion);
      if (s.tier !== prev.tier) engine.setLowPower(s.tier === 'low');
      if (s.calmSky !== prev.calmSky) engine.setCalm(s.calmSky);
      if (s.phase === 'celebration' && s.showRun !== prev.showRun) engine.startShow();
    });

    // Click / tap anywhere in the night sky to launch a firework.
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const st = useExperience.getState();
      if (st.phase !== 'celebration' || st.letterOpen) return;
      if (was3DHit()) return;
      const target = e.target as Element | null;
      if (target && target.closest(INTERACTIVE_SELECTOR)) return;
      engine.skyClick(e.clientX, e.clientY);
    };
    window.addEventListener('pointerdown', onPointerDown);

    return () => {
      unsubscribe();
      window.removeEventListener('pointerdown', onPointerDown);
      engine.destroy();
      setFireworksEngine(null);
    };
  }, []);

  return (
    <>
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 z-10 h-full w-full"
        aria-hidden="true"
      />
      <div ref={flashRef} className="flash-overlay" aria-hidden="true" />
    </>
  );
}
