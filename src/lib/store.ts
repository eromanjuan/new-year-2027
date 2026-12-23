import { create } from 'zustand';
import { detectTier, detectWebGL, prefersReducedMotion, type DeviceTier } from './device';

export type Phase = 'landing' | 'countdown' | 'celebration';
/** 0 hidden · 1 “HAPPY NEW YEAR!” · 2 golden “2027” · 3 objects + controls */
export type RevealStage = 0 | 1 | 2 | 3;

export interface ToastMessage {
  id: number;
  message: string;
}

interface ExperienceState {
  phase: Phase;
  revealStage: RevealStage;
  letterOpen: boolean;
  /** true while the MATCH OR MISS mini-game overlay is open */
  gameOpen: boolean;
  soundOn: boolean;
  /** true once the visitor has explicitly chosen a sound state */
  soundChosen: boolean;
  fullscreen: boolean;
  reducedMotion: boolean;
  webglOk: boolean;
  tier: DeviceTier;
  showRun: number;
  countdownRun: number;
  calmSky: boolean;
  toast: ToastMessage | null;

  celebrate: () => void;
  finishCountdown: () => void;
  replay: () => void;
  setRevealStage: (stage: RevealStage) => void;
  setLetterOpen: (open: boolean) => void;
  toggleLetter: () => void;
  setGameOpen: (open: boolean) => void;
  setSound: (on: boolean, chosen?: boolean) => void;
  setFullscreen: (on: boolean) => void;
  setReducedMotion: (v: boolean) => void;
  failWebGL: () => void;
  notify: (message: string) => void;
  dismissToast: (id: number) => void;
}

export const useExperience = create<ExperienceState>()((set, get) => ({
  phase: 'landing',
  revealStage: 0,
  letterOpen: false,
  gameOpen: false,
  soundOn: false,
  soundChosen: false,
  fullscreen: false,
  reducedMotion: prefersReducedMotion(),
  webglOk: detectWebGL(),
  tier: detectTier(),
  showRun: 0,
  countdownRun: 0,
  calmSky: false,
  toast: null,

  celebrate: () => {
    if (get().phase !== 'landing') return;
    set((s) => ({ phase: 'countdown', countdownRun: s.countdownRun + 1, toast: null }));
  },

  finishCountdown: () => {
    if (get().phase !== 'countdown') return;
    set((s) => ({ phase: 'celebration', showRun: s.showRun + 1, revealStage: 0 }));
  },

  replay: () => {
    if (get().phase === 'landing') return;
    set((s) => ({
      phase: 'countdown',
      countdownRun: s.countdownRun + 1,
      revealStage: 0,
      letterOpen: false,
      gameOpen: false,
      calmSky: false,
      toast: null,
    }));
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  },

  setRevealStage: (stage) => {
    if (get().phase !== 'celebration') return;
    set((s) => (stage > s.revealStage ? { revealStage: stage } : s));
  },

  setLetterOpen: (open) => set({ letterOpen: open, calmSky: open }),

  toggleLetter: () => {
    if (get().phase !== 'celebration') return;
    set((s) => ({ letterOpen: !s.letterOpen, calmSky: !s.letterOpen }));
  },

  setGameOpen: (open) => {
    if (open && get().phase === 'countdown') return;
    set({ gameOpen: open });
  },

  setSound: (on, chosen = true) => set({ soundOn: on, soundChosen: chosen }),
  setFullscreen: (on) => set({ fullscreen: on }),
  setReducedMotion: (v) => set({ reducedMotion: v }),
  failWebGL: () => set({ webglOk: false }),

  notify: (message) => set({ toast: { id: Date.now() + Math.random(), message } }),
  dismissToast: (id) => set((s) => (s.toast && s.toast.id === id ? { toast: null } : s)),
}));
