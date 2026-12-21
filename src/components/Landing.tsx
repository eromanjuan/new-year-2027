import { motion } from 'framer-motion';
import { audio } from '../lib/audio';
import { LANDING } from '../lib/constants';
import { armCelebrationSound } from '../lib/sound';
import { useExperience } from '../lib/store';
import { GoldDivider } from './ui/GoldDivider';
import { GoldTitle3D } from './ui/GoldTitle3D';
import { BokehField, SparkleField } from './ui/SparkleField';

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Act I — an elegant midnight invitation. The sky is calm (no fireworks yet),
 * the metallic 3D title rises letter by letter and the single golden CTA
 * pulses like a heartbeat.
 */
export function Landing() {
  const handleCelebrate = () => {
    audio.playClick();
    armCelebrationSound();
    useExperience.getState().celebrate();
  };

  return (
    <section
      className="landing-section pointer-events-none relative z-30 flex h-[100svh] min-h-[600px] w-full flex-col items-center justify-center overflow-hidden px-4 pb-14 pt-20 text-center"
      aria-labelledby="landing-title"
    >
      <SparkleField count={22} seed={7} />
      <BokehField count={12} seed={5} />

      {/* soft dark halo so the gold lettering always has contrast */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[76vh] w-[88vw] max-w-[1120px] -translate-x-1/2 -translate-y-1/2 rounded-[50%] bg-[radial-gradient(ellipse,rgba(5,5,16,0.78)_0%,rgba(5,5,16,0.42)_46%,transparent_74%)]" />

      <div className="relative flex flex-col items-center">
        <motion.p
          className="landing-eyebrow flex items-center gap-3 font-sans text-[0.6rem] font-semibold uppercase tracking-[0.46em] text-[#ffd98a]/85 sm:gap-4 sm:text-[0.7rem]"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.9, ease: EASE }}
        >
          <span className="h-px w-7 bg-gradient-to-r from-transparent to-[#ffd98a]/70 sm:w-10" aria-hidden="true" />
          {LANDING.eyebrow}
          <span className="h-px w-7 bg-gradient-to-l from-transparent to-[#ffd98a]/70 sm:w-10" aria-hidden="true" />
        </motion.p>

        <h1 id="landing-title" className="landing-title mt-5 flex flex-col items-center sm:mt-7">
          <span className="sr-only">Goodbye 2026, hello 2027</span>
          <GoldTitle3D
            text={LANDING.lineOne}
            tone="silver"
            delay={200}
            className="landing-line-one font-display text-[clamp(1.4rem,4.1vw,3.55rem)] font-bold tracking-[0.14em]"
          />
          <GoldTitle3D
            text={LANDING.lineTwo}
            tone="gold"
            delay={640}
            stagger={52}
            className="landing-line-two mt-2.5 font-display text-[clamp(2.45rem,8.3vw,7.3rem)] font-black tracking-[0.075em] sm:mt-4"
          />
        </h1>

        <motion.div
          className="landing-divider"
          initial={{ opacity: 0, scaleX: 0.5 }}
          animate={{ opacity: 1, scaleX: 1 }}
          transition={{ delay: 0.95, duration: 1, ease: EASE }}
        >
          <GoldDivider className="mt-7 sm:mt-9" width="min(420px, 78vw)" />
        </motion.div>

        <motion.p
          className="landing-sub mt-6 max-w-[34rem] px-2 font-serif text-[clamp(1.05rem,1.85vw,1.5rem)] font-medium italic leading-relaxed text-[#f7e7ce]/90"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.1, duration: 0.9, ease: EASE }}
        >
          {LANDING.subtitle}
        </motion.p>

        <motion.div
          className="cta-wrap landing-cta pointer-events-auto mt-9 sm:mt-11"
          initial={{ opacity: 0, y: 22, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 1.35, duration: 0.8, ease: EASE }}
        >
          <span className="cta-ring" aria-hidden="true" />
          <span className="cta-ring cta-ring--2" aria-hidden="true" />
          <button type="button" className="btn-celebrate" onClick={handleCelebrate}>
            {LANDING.cta}
          </button>
        </motion.div>

        <motion.p
          className="landing-hint mt-8 font-sans text-[0.56rem] font-semibold uppercase tracking-[0.38em] text-[#f7e7ce]/45"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.8, duration: 0.9 }}
        >
          Tap to begin the countdown
        </motion.p>
      </div>
    </section>
  );
}
