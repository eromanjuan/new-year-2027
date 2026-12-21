import { AnimatePresence, motion } from 'framer-motion';
import { toggleSound } from '../lib/sound';
import { useExperience } from '../lib/store';
import { IconSoundOff, IconSoundOn, IconSparkle } from './ui/Icons';

/** Fixed brand mark + the landing-screen sound toggle. */
export function TopBar() {
  const phase = useExperience((s) => s.phase);
  const soundOn = useExperience((s) => s.soundOn);

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-50 flex items-center justify-between px-5 py-5 sm:px-8 sm:py-6">
      <a
        href="#top"
        onClick={(e) => {
          e.preventDefault();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        className="pointer-events-auto flex items-center gap-3 rounded-full"
        aria-label="New Year 2027 — back to top"
      >
        <span className="relative grid h-10 w-10 place-items-center rounded-full border border-[#ffd66b]/45 bg-[#ffd24a]/10 text-[#ffe3a0] shadow-[0_0_24px_rgba(255,196,76,0.28)]">
          <IconSparkle className="h-4 w-4" />
          <span className="absolute inset-0 rounded-full border border-[#ffe6a8]/20" />
        </span>
        <span className="flex flex-col leading-none">
          <span className="font-display text-[0.8rem] font-bold tracking-[0.32em] text-[#fff3d6]">MIDNIGHT</span>
          <span className="mt-1.5 font-sans text-[0.5rem] font-semibold uppercase tracking-[0.4em] text-[#ffd98a]/70">
            New Year · 2027
          </span>
        </span>
      </a>

      <AnimatePresence>
        {phase === 'landing' && (
          <motion.button
            key="landing-sound"
            type="button"
            onClick={toggleSound}
            aria-pressed={soundOn}
            aria-label={soundOn ? 'Turn sound off' : 'Turn sound on'}
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-[#ffd66b]/30 bg-white/[0.045] px-4 py-2.5 font-sans text-[0.6rem] font-semibold uppercase tracking-[0.24em] text-[#ffe7b0] backdrop-blur-md transition-[border-color,background-color,box-shadow] duration-300 hover:border-[#ffd66b]/70 hover:bg-[#ffd24a]/10 hover:shadow-[0_0_28px_rgba(255,196,76,0.25)]"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.35 }}
          >
            {soundOn ? <IconSoundOn className="h-4 w-4" /> : <IconSoundOff className="h-4 w-4" />}
            <span className="hidden sm:inline">{soundOn ? 'Sound On' : 'Sound Off'}</span>
          </motion.button>
        )}
      </AnimatePresence>
    </header>
  );
}
