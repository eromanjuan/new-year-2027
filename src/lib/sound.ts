import { audio } from './audio';
import { useExperience } from './store';

/**
 * Sound helpers — every call happens inside a real user gesture so the
 * browser's autoplay policy is always respected.
 */

/** First celebration click: sound starts automatically unless the visitor
 * explicitly turned it off beforehand. */
export function armCelebrationSound() {
  const st = useExperience.getState();
  if (!st.soundOn && !st.soundChosen) {
    st.setSound(true, false);
    void audio.setEnabled(true);
  }
}

/** Visible music toggle (top bar + dock + keyboard shortcut). */
export function toggleSound() {
  const st = useExperience.getState();
  const next = !st.soundOn;
  st.setSound(next, true);
  void audio.setEnabled(next).then(() => {
    if (next) audio.playSparkle(0.9);
  });
  st.notify(next ? 'Sound on — enjoy the celebration' : 'Sound off — the show goes on silently');
}

/** Replay the show with music at full celebration energy. */
export function setMusicEnergy(level: 1 | 2) {
  audio.setIntensity(level);
}
