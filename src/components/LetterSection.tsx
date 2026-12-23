import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { motion, useSpring, useTransform, type Variants } from 'framer-motion';
import { audio } from '../lib/audio';
import { LETTER } from '../lib/constants';
import { useExperience } from '../lib/store';
import { GoldDivider } from './ui/GoldDivider';
import { GoldTitle3D } from './ui/GoldTitle3D';
import { SparkleField } from './ui/SparkleField';
import { IconArrowUpRight, IconClose, IconSparkle, IconSparkles } from './ui/Icons';

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

const container: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.12, delayChildren: 0.35 } },
};
const item: Variants = {
  hidden: { opacity: 0, y: 20, filter: 'blur(7px)' },
  show: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.8, ease: EASE } },
};

/**
 * The greeting: a glassmorphism card with a hand-drawn gold border, drifting
 * sparkles, a pointer-following sheen and subtle 3D tilt. Paragraphs reveal in
 * sequence; every word comes verbatim from `LETTER` in `lib/constants.ts`.
 */
export function LetterSection() {
  const reduced = useExperience((s) => s.reducedMotion);
  const setLetterOpen = useExperience((s) => s.setLetterOpen);

  // Gentle 3D tilt driven by springs (disabled for reduced motion)
  const rx = useSpring(0, { stiffness: 110, damping: 18, mass: 0.7 });
  const ry = useSpring(0, { stiffness: 110, damping: 18, mass: 0.7 });
  const rotateX = useTransform(rx, (v) => `${v}deg`);
  const rotateY = useTransform(ry, (v) => `${v}deg`);
  const cardRef = useRef<HTMLDivElement>(null);

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (reduced || e.pointerType !== 'mouse') return;
    const el = cardRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const py = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    ry.set((px - 0.5) * 5.5);
    rx.set(-(py - 0.5) * 4.5);
    el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
  };

  const onLeave = () => {
    rx.set(0);
    ry.set(0);
  };

  const close = () => {
    audio.playClick();
    setLetterOpen(false);
  };

  return (
    <motion.section
      id="letter"
      aria-labelledby="letter-title"
      className="letter-section pointer-events-auto relative z-30 flex min-h-[100svh] w-full items-center justify-center px-3 pb-36 pt-24 sm:px-6 sm:pb-40 sm:pt-28"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
    >
      {/* gentle scrim so the glass card floats above the calm sky */}
      <div
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_85%_75%_at_50%_45%,rgba(5,5,16,0.56)_0%,rgba(5,5,16,0.76)_62%,rgba(5,5,16,0.9)_100%)]"
        aria-hidden="true"
      />

      <div style={{ perspective: 1400 }} className="w-full max-w-3xl">
        <motion.div
          initial={{ opacity: 0, y: 56, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 40, scale: 0.96 }}
          transition={{ duration: 0.7, ease: EASE }}
        >
          <motion.article
            ref={cardRef}
            className="letter-card glass gold-frame relative overflow-hidden rounded-[1.8rem] px-6 py-9 sm:rounded-[2.4rem] sm:px-12 sm:py-12 md:px-16 md:py-14"
            style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
            onPointerMove={onMove}
            onPointerLeave={onLeave}
          >
            <SparkleField count={16} seed={23} />
            <div className="letter-sheen pointer-events-none absolute inset-0 rounded-[inherit]" aria-hidden="true" />
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-[radial-gradient(ellipse_at_top,rgba(255,210,110,0.18),transparent_70%)]"
              aria-hidden="true"
            />

            <div className="relative z-10">
              <div className="flex flex-col items-center text-center">
                <span className="inline-flex items-center gap-2 rounded-full border border-[#ffd66b]/30 bg-[#ffd24a]/[0.07] px-4 py-1.5 font-sans text-[0.52rem] font-semibold uppercase tracking-[0.32em] text-[#ffe3a6]">
                  <IconSparkles className="h-3.5 w-3.5" />
                  A New Year Blessing
                </span>
                <h2
                  id="letter-title"
                  className="mt-5 font-display text-[clamp(1.3rem,3.2vw,2.05rem)] font-bold tracking-[0.14em] text-[#fff1cf]"
                >
                  A Letter for 2027
                </h2>
                <GoldDivider className="mt-4" width="min(300px, 72%)" />
                <p className="mt-4 font-sans text-[0.58rem] font-semibold uppercase tracking-[0.34em] text-[#ffd98a]/70">
                  {LETTER.date}
                </p>
              </div>

              <motion.div variants={container} initial={reduced ? false : 'hidden'} animate="show">
                <motion.p
                  variants={item}
                  className="mt-8 font-serif text-[1.3rem] font-medium italic text-[#ffe9bb] sm:mt-10 sm:text-[1.5rem]"
                >
                  {LETTER.salutation}
                </motion.p>

                <div className="letter-body mt-5 space-y-4 sm:mt-6 sm:space-y-5">
                  {LETTER.paragraphs.map((text, i) => (
                    <motion.p key={i} variants={item} className={i === 0 ? 'letter-dropcap' : undefined}>
                      {text}
                    </motion.p>
                  ))}
                </div>

                <motion.div variants={item} className="mt-9 flex flex-col items-center text-center sm:mt-11">
                  <p className="sr-only">{LETTER.closing}</p>
                  <GoldTitle3D
                    text={LETTER.closing}
                    tone="gold"
                    stagger={36}
                    delay={100}
                    className="font-display text-[clamp(1.24rem,3.9vw,2.5rem)] font-black tracking-[0.06em]"
                  />
                  <GoldDivider className="mt-5 opacity-80" width="min(240px, 66%)" />

                  {/* signature — the message is from DevRom */}
                  <p className="mt-4 font-serif text-[1.12rem] font-medium italic text-[#f7e7ce]/90 sm:text-[1.22rem]">
                    {LETTER.signoff}
                  </p>
                  <p className="mt-0.5 font-script text-[clamp(2.3rem,5vw,3.15rem)] leading-[1.15] text-[#ffe2a4] drop-shadow-[0_0_18px_rgba(255,196,76,0.28)]">
                    {LETTER.from}
                  </p>
                  <a
                    href={LETTER.portfolio}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => audio.playClick()}
                    aria-label={`${LETTER.from}'s portfolio — ${LETTER.portfolioLabel} (opens in a new tab)`}
                    className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#ffd66b]/35 bg-[#ffd24a]/[0.07] px-4 py-2 font-sans text-[0.64rem] font-semibold tracking-[0.14em] text-[#ffe3a0] transition-[background-color,border-color,box-shadow,color] duration-300 hover:border-[#ffd66b]/70 hover:bg-[#ffd24a]/15 hover:text-[#fff3d6] hover:shadow-[0_0_26px_rgba(255,196,76,0.28)]"
                  >
                    <IconSparkle className="h-3.5 w-3.5 text-[#ffd66b]" />
                    {LETTER.portfolioLabel}
                    <IconArrowUpRight className="h-3.5 w-3.5" />
                  </a>

                  <button type="button" className="btn-glass btn-sm mt-7" onClick={close}>
                    <IconClose className="h-4 w-4" />
                    Close Letter
                  </button>
                </motion.div>
              </motion.div>
            </div>
          </motion.article>
        </motion.div>
      </div>
    </motion.section>
  );
}
