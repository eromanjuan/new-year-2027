import { useEffect, useRef } from 'react';
import { audio } from '../lib/audio';
import { FireworksEngine } from '../lib/fireworks/engine';
import { setFireworksEngine } from '../lib/fireworks/instance';
import { was3DHit } from '../lib/interaction';
import { useExperience } from '../lib/store';
import { IconHorn } from './ui/Icons';

const INTERACTIVE_SELECTOR = 'button, a, input, textarea, select, [role="button"], [data-interactive]';
/** How long the pointer must be held before the horn starts. Mirrors --hold-ms in index.css. */
const HOLD_MS = 430;
/** A little finger / mouse jitter is fine; drift beyond this cancels the press. */
const MOVE_TOLERANCE = 22;

/**
 * Full-viewport Canvas 2D layer for the fireworks simulation. It sits above
 * the midnight backdrop and below the 3D scene, so bursts glow *behind* the
 * golden “2027” and the hero typography.
 *
 * Sky interactions (celebration only, never on buttons / letter / 3D objects):
 *   · quick click / tap  → throws a random firecracker, fountain, spinner,
 *                          Roman candle, baby rocket or big missile at the point
 *   · press & hold       → sounds a continuous horn for as long as you hold
 */
export function FireworksCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const hudRef = useRef<HTMLDivElement>(null);
  const liveRef = useRef<HTMLSpanElement>(null);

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
    // dev-only diagnostics hook so QA can inspect / force sky picks
    if (import.meta.env.DEV) (window as unknown as { __fireworks?: FireworksEngine }).__fireworks = engine;
    engine.start();

    // ── sky interaction: quick click/tap = random firecracker · press & hold = horn ──
    type Press = { id: number; x: number; y: number; timer: number; horn: boolean };
    let press: Press | null = null;

    const canInteract = () => {
      const st = useExperience.getState();
      return st.phase === 'celebration' && !st.letterOpen && !st.gameOpen;
    };

    const hideRing = () => {
      const ring = ringRef.current;
      if (!ring) return;
      ring.classList.remove('is-visible', 'is-holding', 'is-horn');
    };

    const showRing = (x: number, y: number) => {
      const ring = ringRef.current;
      if (!ring) return;
      ring.style.left = `${x}px`;
      ring.style.top = `${y}px`;
      ring.classList.toggle('is-low', y > window.innerHeight - 96);
      ring.classList.toggle('is-right', x > window.innerWidth - 96);
      ring.classList.remove('is-holding', 'is-horn');
      void ring.offsetWidth; // restart the hold-fill animation from zero
      ring.classList.add('is-visible', 'is-holding');
    };

    const beginHorn = () => {
      if (!press || press.horn) return;
      // Only show the HUD when sound is actually allowed to sound.
      if (!audio.startHorn()) {
        cancelPress();
        return;
      }
      press.horn = true;
      ringRef.current?.classList.add('is-horn');
      hudRef.current?.classList.add('is-on');
      if (liveRef.current) liveRef.current.textContent = 'New Year horn sounding. Release to stop.';
    };

    const endHorn = () => {
      audio.stopHorn();
      ringRef.current?.classList.remove('is-horn');
      hudRef.current?.classList.remove('is-on');
      if (liveRef.current) liveRef.current.textContent = '';
    };

    const cancelPress = () => {
      if (press) {
        window.clearTimeout(press.timer);
        press = null;
      }
      hideRing();
      endHorn();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!e.isPrimary || press) return;
      if (!canInteract() || was3DHit()) return;
      const target = e.target as Element | null;
      if (target && typeof target.closest === 'function' && target.closest(INTERACTIVE_SELECTOR)) return;
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, timer: 0, horn: false };
      showRing(e.clientX, e.clientY);
      press.timer = window.setTimeout(beginHorn, HOLD_MS);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return;
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > MOVE_TOLERANCE) cancelPress();
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return;
      const p = press;
      press = null;
      window.clearTimeout(p.timer);
      hideRing();
      if (p.horn) {
        endHorn();
        return;
      }
      // quick click / tap → throw a random firecracker where the press began
      engine.skyClick(p.x, p.y);
    };

    const onPointerCancel = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return;
      cancelPress();
    };

    // Touch long-press would otherwise open the browser context menu mid-horn.
    const onContextMenu = (e: MouseEvent) => {
      if (press) e.preventDefault();
    };

    const onBlur = () => cancelPress();
    const onVisibility = () => {
      if (document.hidden) cancelPress();
    };

    const unsubscribe = useExperience.subscribe((s, prev) => {
      if (s.reducedMotion !== prev.reducedMotion) engine.setReducedMotion(s.reducedMotion);
      if (s.tier !== prev.tier) engine.setLowPower(s.tier === 'low');
      if (s.calmSky !== prev.calmSky) engine.setCalm(s.calmSky);
      if (s.phase === 'celebration' && s.showRun !== prev.showRun) engine.startShow();
      // opening the letter, replaying or leaving the celebration ends any held press / horn
      if ((s.phase !== prev.phase || s.letterOpen !== prev.letterOpen) && (s.phase !== 'celebration' || s.letterOpen)) {
        cancelPress();
      }
      // muting sound mid-hold also silences and dismisses the horn
      if (!s.soundOn && prev.soundOn) cancelPress();
    });

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      unsubscribe();
      cancelPress();
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
      engine.destroy();
      setFireworksEngine(null);
      if (import.meta.env.DEV) delete (window as unknown as { __fireworks?: FireworksEngine }).__fireworks;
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

      {/* press-and-hold progress ring, positioned at the pointer */}
      <div ref={ringRef} className="hold-ring" aria-hidden="true">
        <svg viewBox="0 0 48 48" className="hold-ring__svg">
          <circle cx="24" cy="24" r="20" className="hold-ring__track" />
          <circle cx="24" cy="24" r="20" pathLength={100} className="hold-ring__fill" />
        </svg>
        <span className="hold-ring__hint">Hold for horn</span>
        <span className="hold-ring__honk">HONK!</span>
      </div>

      {/* horn HUD while the long-press horn is sounding */}
      <div ref={hudRef} className="horn-hud" aria-hidden="true">
        <IconHorn className="h-4 w-4" />
        <span>Honk honk!</span>
        <span className="horn-hud__bars">
          {[0.55, 1, 0.7, 0.9].map((h, i) => (
            <i
              key={i}
              style={{ height: `${h * 100}%`, animationDelay: `${i * 0.09}s`, animationDuration: `${0.4 + i * 0.07}s` }}
            />
          ))}
        </span>
      </div>

      <span ref={liveRef} className="sr-only" role="status" aria-live="polite" />
    </>
  );
}
