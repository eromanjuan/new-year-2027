import { useEffect, useRef, type CSSProperties } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { audio } from '../lib/audio';
import { layout } from '../lib/interaction';
import { useExperience } from '../lib/store';
import { Gold2027Fallback } from './Gold2027Fallback';
import { GoldTitle3D } from './ui/GoldTitle3D';
import { IconLetter, IconSparkles } from './ui/Icons';

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Act II — the celebration hero. HTML handles the title, tagline and CTAs while
 * the fixed WebGL layer renders the golden “2027” exactly inside the measured
 * `.year-anchor` slot (or the DOM fallback when WebGL is unavailable).
 */
export function CelebrationHero() {
  const stage = useExperience((s) => s.revealStage);
  const showRun = useExperience((s) => s.showRun);
  const webglOk = useExperience((s) => s.webglOk);
  const reduced = useExperience((s) => s.reducedMotion);
  const letterOpen = useExperience((s) => s.letterOpen);
  const anchorRef = useRef<HTMLDivElement>(null);

  // Keep the shared `layout` channel in sync with the reserved slot.
  useEffect(() => {
    const measure = () => {
      const el = anchorRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      const vw = window.innerWidth || 1;
      layout.yearY = (r.top + r.height / 2) / vh;
      layout.yearWidth = Math.max(0.25, Math.min(0.985, r.width / vw));
      layout.heroVisible = r.bottom > 6 && r.top < vh - 6;
    };
    measure();
    const raf = requestAnimationFrame(measure);
    const el = anchorRef.current;
    const ro = new ResizeObserver(measure);
    if (el) ro.observe(el);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, { passive: true });
    const settle = window.setTimeout(measure, 180);
    if (document.fonts?.ready) {
      document.fonts.ready.then(measure).catch(() => undefined);
    }
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(settle);
      ro.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure);
    };
  }, [stage]);

  const openLetter = () => {
    audio.playClick();
    audio.playSparkle(0.9);
    useExperience.getState().setLetterOpen(true);
  };

  return (
    <section
      id="top"
      aria-label="Happy New Year 2027 celebration"
      className="hero-section pointer-events-none relative z-30 flex min-h-[100svh] w-full flex-col items-center justify-center overflow-hidden px-4 pb-28 pt-24 text-center sm:pb-24"
    >
      {/* soft dark halo behind the lettering for guaranteed contrast */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[86vh] w-[94vw] max-w-[1240px] -translate-x-1/2 -translate-y-1/2 rounded-[50%] bg-[radial-gradient(ellipse,rgba(5,5,16,0.6)_0%,rgba(5,5,16,0.3)_46%,transparent_76%)]" />

      {stage >= 1 && (
        <motion.div
          key={`title-${showRun}`}
          className="relative flex flex-col items-center"
          initial={{ opacity: 0, scale: 0.86, y: 22 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.9, ease: EASE }}
        >
          <p className="hero-eyebrow flex items-center gap-3 font-sans text-[0.56rem] font-semibold uppercase tracking-[0.44em] text-[#ffe0a0] [text-shadow:0_1px_10px_rgba(5,5,16,0.95),0_0_22px_rgba(5,5,16,0.8)] sm:gap-4 sm:text-[0.66rem]">
            <span className="h-px w-6 bg-gradient-to-r from-transparent to-[#ffd98a]/70 sm:w-10" aria-hidden="true" />
            The wait is over
            <span className="h-px w-6 bg-gradient-to-l from-transparent to-[#ffd98a]/70 sm:w-10" aria-hidden="true" />
          </p>
          <h1 className="mt-3 sm:mt-4">
            <span className="sr-only">Happy New Year 2027</span>
            <GoldTitle3D
              text="HAPPY NEW YEAR!"
              tone="gold"
              delay={240}
              stagger={44}
              className="hero-title font-display text-[clamp(1.72rem,6.3vw,5.9rem)] font-black tracking-[0.055em]"
            />
          </h1>
        </motion.div>
      )}

      {/* reserved slot the 3D “2027” is fitted into */}
      <div
        ref={anchorRef}
        className="year-anchor relative mt-2 flex shrink-0 items-center justify-center overflow-hidden sm:mt-4"
        aria-hidden="true"
      >
        <AnimatePresence>{stage >= 2 && !webglOk && <Gold2027Fallback key="year-fallback" />}</AnimatePresence>
        {stage >= 2 && webglOk && !reduced && (
          <>
            <span className="sweep-band" style={{ '--delay': '0.55s', '--dur': '1.5s' } as CSSProperties} />
            <span className="sweep-band" style={{ '--delay': '1.7s', '--dur': '1.4s' } as CSSProperties} />
          </>
        )}
      </div>

      {stage >= 2 && (
        <motion.div
          key={`sub-${showRun}`}
          className="relative flex flex-col items-center"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: reduced ? 0.1 : 0.35, duration: 0.85, ease: EASE }}
        >
          <p className="hero-tagline mt-6 max-w-[32rem] px-2 font-serif text-[clamp(1.02rem,1.7vw,1.42rem)] font-medium italic leading-snug text-[#f7e7ce]/92 sm:mt-8">
            May 2027 bring you golden moments, endless joy &amp; dreams come true.
          </p>

          {stage >= 3 && (
            <motion.div
              className="hero-cta-wrap pointer-events-auto mt-6 sm:mt-7"
              initial={{ opacity: 0, y: 16, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.65, ease: EASE }}
            >
              <button type="button" className="btn-glass" onClick={openLetter}>
                <IconLetter className="h-4 w-4" />
                Open Your Greeting
              </button>
            </motion.div>
          )}

          {stage >= 3 && (
            <motion.p
              className="hero-hint mt-5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 px-2 font-sans text-[0.58rem] font-semibold uppercase tracking-[0.3em] text-[#f7e7ce]/55"
              initial={{ opacity: 0 }}
              animate={{ opacity: letterOpen ? 0.6 : 1 }}
              transition={{ delay: 0.4, duration: 0.8 }}
            >
              <IconSparkles className="h-3.5 w-3.5 shrink-0 text-[#ffd98a]/80" />
              <span className="hero-hint__part">Tap the sky for a firecracker</span>
              <span className="hero-hint__part">
                <span className="hero-hint__sep" aria-hidden="true">
                  ·
                </span>{' '}
                Hold for a horn
              </span>
            </motion.p>
          )}
        </motion.div>
      )}
    </section>
  );
}
