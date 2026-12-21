import { AnimatePresence, motion } from 'framer-motion';
import { replayShow, shareCelebration, toggleFullscreen } from '../lib/actions';
import { audio } from '../lib/audio';
import { toggleSound } from '../lib/sound';
import { useExperience } from '../lib/store';
import {
  IconCollapse,
  IconFullscreen,
  IconLetter,
  IconReplay,
  IconShare,
  IconSoundOff,
} from './ui/Icons';

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

const BTN =
  'dock-btn group relative flex h-[3.2rem] min-w-[3.55rem] flex-col items-center justify-center gap-1 rounded-[1.15rem] px-2 font-sans text-[0.5rem] font-semibold uppercase tracking-[0.14em] transition-[background-color,color,transform,filter,box-shadow] duration-300 active:scale-95 sm:min-w-[4.2rem] sm:gap-[0.3rem] sm:px-3.5 sm:text-[0.54rem] sm:tracking-[0.18em]';
const IDLE = 'text-[#f7e7ce]/70 hover:bg-white/[0.075] hover:text-[#ffeab8]';
const ON = 'bg-[#ffd24a]/15 text-[#ffe2a0] shadow-[inset_0_0_0_1px_rgba(255,213,110,0.38)]';
const GOLD =
  'bg-[linear-gradient(180deg,#fff4d2_0%,#ffd45f_46%,#eda71f_100%)] text-[#2a1803] shadow-[inset_0_1px_0_rgba(255,255,255,0.8),inset_0_-2px_0_rgba(120,70,0,0.3),0_8px_22px_rgba(0,0,0,0.45),0_0_26px_rgba(255,196,76,0.38)] hover:brightness-105';

function Equalizer() {
  return (
    <span className="flex h-[1.05rem] w-[1.05rem] items-end justify-center gap-[3px]" aria-hidden="true">
      {[0.55, 1, 0.72].map((h, i) => (
        <span
          key={i}
          className="eq-bar block w-[3px] rounded-full bg-current"
          style={{ height: `${h * 100}%`, animationDelay: `${i * 0.13}s`, animationDuration: `${0.72 + i * 0.11}s` }}
        />
      ))}
    </span>
  );
}

/**
 * Floating glass control dock — every control is a real, labelled button:
 * Replay · Letter · Sound · Share · Fullscreen. Appears with the full cast.
 */
export function ControlDock() {
  const phase = useExperience((s) => s.phase);
  const stage = useExperience((s) => s.revealStage);
  const letterOpen = useExperience((s) => s.letterOpen);
  const soundOn = useExperience((s) => s.soundOn);
  const fullscreen = useExperience((s) => s.fullscreen);

  const visible = phase === 'celebration' && stage >= 3;

  const onLetter = () => {
    audio.playClick();
    useExperience.getState().toggleLetter();
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-2.5 pb-[max(0.85rem,env(safe-area-inset-bottom))] sm:px-4">
      <AnimatePresence>
        {visible && (
          <motion.div
            key="dock"
            role="toolbar"
            aria-label="Celebration controls"
            className="pointer-events-auto flex items-center gap-0.5 rounded-[1.65rem] border border-[#ffd66b]/25 bg-[#07091b]/80 p-1.5 shadow-[0_24px_60px_-18px_rgba(0,0,0,0.92),inset_0_1px_0_rgba(255,255,255,0.08),0_0_44px_-12px_rgba(255,196,76,0.28)] backdrop-blur-2xl sm:gap-1 sm:p-2"
            initial={{ opacity: 0, y: 36, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 28, scale: 0.94 }}
            transition={{ duration: 0.55, ease: EASE }}
          >
            <button
              type="button"
              className={`${BTN} ${GOLD}`}
              onClick={replayShow}
              aria-label="Replay the fireworks show"
              title="Replay show (R)"
            >
              <IconReplay className="h-[1.1rem] w-[1.1rem]" />
              <span>Replay</span>
            </button>

            <button
              type="button"
              className={`${BTN} ${letterOpen ? ON : IDLE}`}
              onClick={onLetter}
              aria-pressed={letterOpen}
              aria-label={letterOpen ? 'Hide the greeting letter' : 'Show the greeting letter'}
              title={letterOpen ? 'Hide letter (L)' : 'Read the letter (L)'}
            >
              <IconLetter className="h-[1.1rem] w-[1.1rem]" />
              <span>{letterOpen ? 'Hide' : 'Letter'}</span>
            </button>

            <button
              type="button"
              className={`${BTN} ${soundOn ? ON : IDLE}`}
              onClick={toggleSound}
              aria-pressed={soundOn}
              aria-label={soundOn ? 'Turn music and sound effects off' : 'Turn music and sound effects on'}
              title="Sound (M)"
            >
              {soundOn ? <Equalizer /> : <IconSoundOff className="h-[1.1rem] w-[1.1rem]" />}
              <span>{soundOn ? 'Sound On' : 'Sound Off'}</span>
            </button>

            <button
              type="button"
              className={`${BTN} ${IDLE}`}
              onClick={() => void shareCelebration()}
              aria-label="Share this celebration"
              title="Share the celebration"
            >
              <IconShare className="h-[1.1rem] w-[1.1rem]" />
              <span>Share</span>
            </button>

            <button
              type="button"
              className={`${BTN} ${fullscreen ? ON : IDLE}`}
              onClick={() => void toggleFullscreen()}
              aria-pressed={fullscreen}
              aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              title="Fullscreen (F)"
            >
              {fullscreen ? <IconCollapse className="h-[1.1rem] w-[1.1rem]" /> : <IconFullscreen className="h-[1.1rem] w-[1.1rem]" />}
              <span>{fullscreen ? 'Exit' : 'Fullscreen'}</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
