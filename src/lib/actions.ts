import { audio } from './audio';
import { SITE } from './constants';
import { useExperience } from './store';

/** Replay the full countdown → fireworks → reveal sequence. */
export function replayShow() {
  const st = useExperience.getState();
  if (st.phase === 'landing') return;
  audio.playClick();
  audio.setIntensity(1);
  st.replay();
}

/** Toggle browser fullscreen; notifies politely when the browser refuses. */
export async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await document.documentElement.requestFullscreen();
    }
  } catch {
    useExperience.getState().notify('Fullscreen is not available here — try F11 instead');
  }
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* permission denied or insecure context — fall through to legacy copy */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Share via the Web Share API when available, otherwise copy an invitation
 * to the clipboard (with a legacy fallback). Always confirms with a toast.
 */
export async function shareCelebration() {
  const url = window.location.href;
  const data = { title: SITE.shareTitle, text: SITE.shareText, url };
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share(data);
      return;
    } catch (err) {
      if ((err as DOMException | undefined)?.name === 'AbortError') return;
      // Web Share blocked or unavailable in this context → clipboard fallback
    }
  }
  const copied = await copyText(`${SITE.shareText}\n${url}`);
  useExperience
    .getState()
    .notify(copied ? 'Invitation copied — share the celebration!' : 'Copy this page link to invite your friends');
}
