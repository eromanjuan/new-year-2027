import { useEffect } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Background } from './components/Background';
import { CelebrationHero } from './components/CelebrationHero';
import { ControlDock } from './components/ControlDock';
import { CountdownOverlay } from './components/CountdownOverlay';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FireworksCanvas } from './components/FireworksCanvas';
import { Landing } from './components/Landing';
import { LetterSection } from './components/LetterSection';
import { Scene3D } from './components/three/Scene3D';
import { Toast } from './components/Toast';
import { TopBar } from './components/TopBar';
import { replayShow, toggleFullscreen } from './lib/actions';
import { audio } from './lib/audio';
import { toggleSound } from './lib/sound';
import { useExperience } from './lib/store';

export default function App() {
  const phase = useExperience((s) => s.phase);
  const countdownRun = useExperience((s) => s.countdownRun);
  const letterOpen = useExperience((s) => s.letterOpen);
  const webglOk = useExperience((s) => s.webglOk);
  const reduced = useExperience((s) => s.reducedMotion);

  /* Keep the store in sync with OS reduced-motion + fullscreen changes. */
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMq = () => useExperience.getState().setReducedMotion(mq.matches);
    mq.addEventListener('change', onMq);
    const onFs = () => useExperience.getState().setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      mq.removeEventListener('change', onMq);
      document.removeEventListener('fullscreenchange', onFs);
    };
  }, []);

  /* Silence the score while the tab is hidden; restore it on return. */
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) {
        void audio.setEnabled(false);
      } else if (useExperience.getState().soundOn) {
        void audio.setEnabled(true);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  /* Keyboard shortcuts: R replay · L letter · M sound · F fullscreen. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
      const key = e.key.toLowerCase();
      const st = useExperience.getState();
      if (key === 'm') {
        e.preventDefault();
        toggleSound();
      } else if (key === 'f') {
        e.preventDefault();
        void toggleFullscreen();
      } else if (key === 'r') {
        if (st.phase !== 'landing') {
          e.preventDefault();
          replayShow();
        }
      } else if (key === 'l') {
        if (st.phase === 'celebration' && st.revealStage >= 2) {
          e.preventDefault();
          audio.playClick();
          st.toggleLetter();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /* Music energy follows the scene: full during the show, softer for the letter. */
  useEffect(() => {
    audio.setIntensity(phase === 'celebration' && !letterOpen ? 2 : 1);
  }, [phase, letterOpen]);

  /* Bring the greeting into view when it opens; return to the hero when it closes. */
  useEffect(() => {
    if (phase !== 'celebration') return;
    const id = window.setTimeout(() => {
      if (letterOpen) {
        document.getElementById('letter')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      } else {
        window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
      }
    }, 110);
    return () => window.clearTimeout(id);
  }, [letterOpen, phase, reduced]);

  return (
    <div className="relative min-h-[100svh] w-full overflow-x-clip bg-[#050510] text-[#f5efe2]">
      <Background />
      <FireworksCanvas />

      {webglOk && (
        <ErrorBoundary fallback={null} onError={() => useExperience.getState().failWebGL()}>
          <Scene3D />
        </ErrorBoundary>
      )}

      <main className="pointer-events-none relative z-30">
        {phase === 'landing' && <Landing />}
        {phase === 'celebration' && (
          <>
            <CelebrationHero />
            <AnimatePresence>{letterOpen && <LetterSection key="letter" />}</AnimatePresence>
          </>
        )}
      </main>

      <TopBar />
      <ControlDock />

      <AnimatePresence>
        {phase === 'countdown' && <CountdownOverlay key={`countdown-${countdownRun}`} />}
      </AnimatePresence>

      <Toast />
    </div>
  );
}
