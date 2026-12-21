import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { GoldDivider } from './ui/GoldDivider';
import { audio } from '../lib/audio';
import { useExperience } from '../lib/store';

const NUMBERS = ['3', '2', '1'] as const;
const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * A cinematic 3 · 2 · 1 transition with a golden progress ring, pulsing halos
 * and synced ticks. Clicking “Skip countdown”, pressing Enter/Space or Escape
 * jumps straight into the fireworks.
 */
export function CountdownOverlay() {
  const reduced = useExperience((s) => s.reducedMotion);
  const finish = useExperience((s) => s.finishCountdown);
  const [step, setStep] = useState(0);
  const doneRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const stepMs = reduced ? 520 : 720;

  const complete = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
    audio.playTick(true);
    finish();
  };

  useEffect(() => {
    const at = (ms: number, fn: () => void) => {
      timersRef.current.push(window.setTimeout(fn, ms));
    };
    at(60, () => audio.playTick(false));
    at(stepMs, () => {
      setStep(1);
      audio.playTick(false);
    });
    at(stepMs * 2, () => {
      setStep(2);
      audio.playTick(false);
    });
    at(stepMs * 3, () => complete());
    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
    // run once on mount — the overlay is re-mounted for every countdown
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        complete();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <motion.div
      className="fixed inset-0 z-[60] flex touch-none select-none flex-col items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_center,rgba(13,18,44,0.8)_0%,rgba(5,5,16,0.96)_68%)] backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Countdown to 2027"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.06, filter: 'blur(8px)' }}
      transition={{ duration: 0.45, ease: EASE }}
    >
      <motion.p
        className="relative font-display text-[0.66rem] font-semibold uppercase tracking-[0.5em] text-[#ffd98a]/80 sm:text-xs"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.12, duration: 0.6 }}
      >
        The Final Countdown
      </motion.p>
      <GoldDivider className="relative mt-4 opacity-80" width="min(260px, 60vw)" />

      <div
        className="relative mt-7 flex items-center justify-center"
        style={{ width: 'min(62vmin, 400px)', height: 'min(62vmin, 400px)' }}
      >
        {/* expanding pulse rings */}
        {!reduced &&
          [0, 1, 2].map((i) => (
            <motion.span
              key={`${step}-${i}`}
              className="pointer-events-none absolute inset-[9%] rounded-full border border-[#ffd67a]/40"
              initial={{ scale: 0.55, opacity: 0.65 }}
              animate={{ scale: 1.32, opacity: 0 }}
              transition={{ duration: (stepMs / 1000) * 1.2, delay: i * 0.15, ease: 'easeOut' }}
            />
          ))}

        {/* progress ring */}
        <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
          <defs>
            <linearGradient id="countdown-gradient" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fff0c0" />
              <stop offset="0.5" stopColor="#ffd24a" />
              <stop offset="1" stopColor="#c9860f" />
            </linearGradient>
          </defs>
          <circle cx="100" cy="100" r="88" fill="none" stroke="rgba(255,214,120,0.13)" strokeWidth="1.1" />
          <circle cx="100" cy="100" r="94" fill="none" stroke="rgba(255,214,120,0.06)" strokeWidth="0.6" strokeDasharray="1.5 5" />
          <motion.circle
            key={step}
            cx="100"
            cy="100"
            r="88"
            fill="none"
            stroke="url(#countdown-gradient)"
            strokeWidth="2.2"
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray="1 1"
            initial={{ strokeDashoffset: 0 }}
            animate={{ strokeDashoffset: 1 }}
            transition={{ duration: stepMs / 1000, ease: 'linear' }}
          />
        </svg>

        {/* number */}
        <AnimatePresence>
          <motion.span
            key={step}
            className="absolute inset-0 flex items-center justify-center"
            aria-hidden="true"
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 2.3, filter: 'blur(18px)', rotateX: 32 }}
            animate={{ opacity: 1, scale: 1, filter: 'blur(0px)', rotateX: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.58, filter: 'blur(12px)' }}
            transition={{ duration: reduced ? 0.2 : 0.42, ease: EASE }}
          >
            <span
              className="metal-gold glow-gold font-display font-black leading-none"
              style={{ fontSize: 'clamp(8rem, 30vmin, 17rem)' }}
            >
              {NUMBERS[step]}
            </span>
          </motion.span>
        </AnimatePresence>
      </div>

      <span className="sr-only" role="status" aria-live="assertive">
        {`Countdown ${NUMBERS[step]}`}
      </span>

      <motion.p
        className="relative -mt-5 max-w-md px-6 text-center font-serif text-xl italic text-[#f7e7ce]/85 sm:text-2xl"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3, duration: 0.7 }}
      >
        A new year is about to begin…
      </motion.p>

      <motion.button
        type="button"
        onClick={complete}
        className="btn-glass btn-sm relative mt-8"
        autoFocus
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5, duration: 0.6 }}
      >
        Skip countdown
      </motion.button>
    </motion.div>
  );
}
