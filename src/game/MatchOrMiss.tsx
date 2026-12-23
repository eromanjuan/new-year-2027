import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { IconSoundOff, IconSoundOn } from '../components/ui/Icons';
import { useExperience } from '../lib/store';
import { GameAudio } from './audio';
import {
  COMBO_BONUS,
  FIREWORKS,
  PALETTES,
  STAGES,
  START_MATCHES,
  WIND,
  rankFor,
} from './config';
import { GameFx } from './fx';
import {
  FireworkGlyph,
  MatchStickArt,
  MatchboxArt,
} from './FireworkArt';
import {
  IconArrowLeft,
  IconBolt,
  IconClose,
  IconFlame,
  IconHelp,
  IconHome,
  IconMatch,
  IconPlay,
  IconRestart,
  IconTrophy,
  IconWind,
} from './GameIcons';
import { MatchOrMissCore, type FrameUpdate, type GameSnapshot } from './logic';
import { PlayScreen } from './PlayScreen';
import './match-or-miss.css';

/** Client-space centre of the exploding firework, falling back to its fuse. */
function targetClientPoint(targetId: number, xN: number, yN: number): { x: number; y: number } {
  const el = document.querySelector<HTMLElement>(`.mom-firework[data-target-id="${targetId}"] .mom-firework__art`);
  if (el) {
    const r = el.getBoundingClientRect();
    if (r.width > 0) return { x: r.left + r.width / 2, y: r.top + r.height * 0.45 };
  }
  const field = document.querySelector<HTMLElement>('.mom-field');
  if (field) {
    const r = field.getBoundingClientRect();
    return { x: r.left + xN * r.width, y: r.top + yN * r.height };
  }
  return { x: xN * window.innerWidth, y: yN * window.innerHeight };
}

const GAME_STAGES: Array<{ stage: string; title: string; desc: string }> = [
  {
    stage: '01',
    title: 'Pick your target',
    desc: 'Three to seven random fireworks drift in at once — each with its own style, size, colour and boom. Bigger ones pay more, but their fuses take longer.',
  },
  { stage: '02', title: 'Strike a match', desc: 'Tap the matchbox (or press Space). Each strike uses exactly one matchstick.' },
  { stage: '03', title: 'Move the flame to any fuse', desc: 'Drag or move the flame onto any fuse and hold until the ring fills. The firework bursts away and a new random one drifts in.' },
  { stage: '04', title: 'Beat the wind', desc: 'Wind shortens the burn. When a gust warning sounds, ignite before it lands or your match is blown out.' },
];

export function MatchOrMiss({ onClose }: { onClose: () => void }) {
  const reduced = useExperience((s) => s.reducedMotion);
  const coreRef = useRef<MatchOrMissCore | null>(null);
  if (!coreRef.current) coreRef.current = new MatchOrMissCore();
  const core = coreRef.current;

  const rootRef = useRef<HTMLDivElement>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<GameAudio | null>(null);
  const fxRef = useRef<GameFx | null>(null);
  const frameRef = useRef<((f: FrameUpdate) => void) | null>(null);
  const timersRef = useRef<Set<number>>(new Set());
  const [fxInstance, setFxInstance] = useState<GameFx | null>(null);
  const [audioInstance, setAudioInstance] = useState<GameAudio | null>(null);

  const snap = useSyncExternalStore(core.subscribe, core.getSnapshot);

  // ── lifecycle: audio + fx + core event wiring ────────────────────────────
  useEffect(() => {
    const audio = new GameAudio();
    audioRef.current = audio;
    setAudioInstance(audio);
    let fx: GameFx | null = null;
    try {
      if (fxCanvasRef.current) {
        fx = new GameFx(fxCanvasRef.current, { reduced: useExperience.getState().reducedMotion });
      }
    } catch {
      fx = null;
    }
    fxRef.current = fx;
    setFxInstance(fx);

    const schedule = (delay: number, run: () => void) => {
      const id = window.setTimeout(() => {
        timersRef.current.delete(id);
        run();
      }, delay);
      timersRef.current.add(id);
    };

    const off = core.onEvent((ev) => {
      const st = core.getSnapshot();
      switch (ev.type) {
        case 'start':
          fx?.clear();
          audio.setAmbientPaused(false);
          audio.setWind(WIND[st.wind].strength, st.windDir);
          break;
        case 'menu':
          audio.stopFlame();
          audio.setAmbientPaused(false);
          break;
        case 'pause':
          audio.stopFlame();
          audio.setAmbientPaused(true);
          break;
        case 'resume':
          audio.setAmbientPaused(false);
          break;
        case 'strike':
          audio.strike();
          break;
        case 'success': {
          const p = targetClientPoint(ev.targetId, ev.x, ev.y);
          const palette = PALETTES[ev.variant.palette] ?? PALETTES[0]!;
          audio.ignite(ev.firework);
          const pan = Math.max(-0.8, Math.min(0.8, (p.x / Math.max(1, window.innerWidth)) * 2 - 1));
          schedule(90, () => {
            audio.explosion(ev.firework, pan, { shape: ev.variant.shape, palette: ev.variant.palette });
            fx?.explode(ev.firework, p.x, p.y, { colors: palette.colors, shape: ev.variant.shape });
          });
          schedule(260, () => audio.reward(ev.reward + ev.bonus, ev.bonus));
          if (ev.stageUp) schedule(620, () => audio.stageUp());
          break;
        }
        case 'fail':
          audio.fail(ev.reason);
          break;
        case 'gust-warning':
          audio.gustWarning();
          break;
        case 'gust-active':
          audio.gustHit();
          break;
        case 'wind-change':
          audio.setWind(WIND[ev.wind].strength, ev.dir);
          break;
        case 'gameover':
          audio.gameOver(ev.newBest);
          break;
        case 'sound':
          audio.setEnabled(ev.on);
          if (ev.on && st.phase === 'burning' && st.status === 'playing') audio.startFlame();
          break;
        default:
          break;
      }
    });

    // first-sync: restore persisted sound preference & default ambience
    audio.setEnabled(core.getSnapshot().records.soundOn);

    return () => {
      off();
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current.clear();
      core.onFrame = null;
      audio.destroy();
      fx?.destroy();
      audioRef.current = null;
      fxRef.current = null;
      setAudioInstance(null);
      setFxInstance(null);
      core.backToMenu();
    };
  }, [core]);

  // ── fx mode follows the game screen ──────────────────────────────────────
  useEffect(() => {
    const fx = fxRef.current;
    if (!fx) return;
    if (snap.status === 'menu' || snap.status === 'howto') {
      fx.setPaused(false);
      fx.setMode('menu');
    } else if (snap.status === 'playing') {
      fx.setPaused(false);
      fx.setMode('play');
    } else if (snap.status === 'paused') {
      fx.setPaused(true);
    } else if (snap.status === 'gameover') {
      fx.setPaused(false);
      fx.setMode(snap.newBest ? 'celebrate' : 'idle');
    }
  }, [snap.status, snap.newBest, fxInstance]);

  // ── wind drives both the canvas particles and the audio bed ──────────────
  useEffect(() => {
    const gustBoost = snap.gustPhase === 'active' ? 0.55 : snap.gustPhase === 'warning' ? 0.22 : 0;
    const strength = Math.min(1.3, WIND[snap.wind].strength + gustBoost);
    fxRef.current?.setWind(strength, snap.windDir, snap.gustPhase);
    if (snap.status === 'playing') audioRef.current?.setWind(strength, snap.windDir);
  }, [snap.wind, snap.windDir, snap.gustPhase, snap.status, fxInstance]);

  // ── purge flame loop whenever the run ends / pauses / closes ─────────────
  useEffect(() => {
    if (snap.status !== 'playing') audioRef.current?.stopFlame();
  }, [snap.status]);

  // ── reduced-motion preference ────────────────────────────────────────────
  useEffect(() => {
    fxRef.current?.setReducedMotion(reduced);
  }, [reduced]);

  // ── keyboard: Escape = pause / resume / back; P = pause toggle ───────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const st = core.getSnapshot();
      if (e.key === 'Escape') {
        if (st.status === 'playing') {
          e.preventDefault();
          core.pause();
        } else if (st.status === 'paused') {
          e.preventDefault();
          core.resume();
        } else if (st.status === 'howto') {
          e.preventDefault();
          core.backToMenu();
        } else if (st.status === 'menu' || st.status === 'gameover') {
          e.preventDefault();
          core.backToMenu();
          onClose();
        }
      } else if (e.key === 'p' || e.key === 'P') {
        if (st.status === 'playing') {
          e.preventDefault();
          core.pause();
        } else if (st.status === 'paused') {
          e.preventDefault();
          core.resume();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [core, onClose]);

  // ── auto-pause when the tab / window loses focus while playing ───────────
  useEffect(() => {
    const pauseIfPlaying = () => {
      if (core.getSnapshot().status === 'playing') core.pause();
    };
    const onVis = () => {
      if (document.hidden) pauseIfPlaying();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', pauseIfPlaying);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', pauseIfPlaying);
    };
  }, [core]);

  // ── focus the dialog when it opens ───────────────────────────────────────
  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
  }, []);

  // ── dev-only QA hook (stripped from production builds) ───────────────────
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as { __mom?: unknown }).__mom = {
      core,
      audio: () => audioRef.current,
      fx: () => fxRef.current,
    };
    return () => {
      delete (window as unknown as { __mom?: unknown }).__mom;
    };
  }, [core]);

  const exitToSite = useCallback(() => {
    audioRef.current?.click();
    core.backToMenu();
    onClose();
  }, [core, onClose]);

  const play = useCallback(() => {
    audioRef.current?.click();
    core.startGame();
  }, [core]);

  const openHowTo = useCallback(() => {
    audioRef.current?.click();
    core.openHowTo();
  }, [core]);

  const toggleSound = useCallback(() => {
    audioRef.current?.click();
    core.setSound(!core.getSnapshot().records.soundOn);
  }, [core]);

  return (
    <div
      ref={rootRef}
      className={`mom-overlay${snap.status === 'playing' ? ' mom-overlay--playing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Match or Miss — New Year mini-game"
      tabIndex={-1}
    >
      <canvas ref={fxCanvasRef} className="mom-fx" aria-hidden="true" />
      <div className="mom-vignette" aria-hidden="true" />

      <div className="mom-shell">
        {(snap.status === 'playing' || snap.status === 'paused') && (audioInstance ?? audioRef.current) && (
          <PlayScreen
            core={core}
            snap={snap}
            audio={(audioInstance ?? audioRef.current)!}
            fx={fxInstance}
            frameRef={frameRef}
            onExit={exitToSite}
            reduced={reduced}
          />
        )}

        {snap.status === 'menu' && (
          <WelcomeScreen
            snap={snap}
            onPlay={play}
            onHowTo={openHowTo}
            onExit={exitToSite}
            soundOn={snap.records.soundOn}
            onToggleSound={toggleSound}
          />
        )}

        {snap.status === 'howto' && (
          <HowToScreen
            snap={snap}
            onPlay={play}
            onBack={() => {
              audioRef.current?.click();
              core.backToMenu();
            }}
          />
        )}

        {snap.status === 'gameover' && (
          <GameOverScreen
            snap={snap}
            onPlayAgain={play}
            onMenu={() => {
              audioRef.current?.click();
              core.backToMenu();
            }}
            onExit={exitToSite}
          />
        )}

        {snap.status === 'paused' && (
          <PauseScreen
            snap={snap}
            onResume={() => {
              audioRef.current?.click();
              core.resume();
            }}
            onRestart={play}
            onToggleSound={toggleSound}
            onMenu={() => {
              audioRef.current?.click();
              core.backToMenu();
            }}
            onExit={exitToSite}
          />
        )}
      </div>
    </div>
  );
}

/* ────────────────────────────── Welcome ─────────────────────────────────── */

function WelcomeScreen({
  snap,
  onPlay,
  onHowTo,
  onExit,
  soundOn,
  onToggleSound,
}: {
  snap: GameSnapshot;
  onPlay: () => void;
  onHowTo: () => void;
  onExit: () => void;
  soundOn: boolean;
  onToggleSound: () => void;
}) {
  const r = snap.records;
  return (
    <div className="mom-screen mom-welcome">
      <div className="mom-welcome__bar">
        <span className="mom-chipbrand">
          <IconFlame /> New Year Arcade
        </span>
        <div className="mom-welcome__bar-actions">
          <button
            type="button"
            className="mom-iconbtn"
            onClick={onToggleSound}
            aria-pressed={soundOn}
            aria-label={soundOn ? 'Turn game sound off' : 'Turn game sound on'}
            title="Sound"
          >
            {soundOn ? <IconSoundOn /> : <IconSoundOff />}
          </button>
          <button type="button" className="mom-iconbtn" onClick={onExit} aria-label="Close game and return to the celebration" title="Close">
            <IconClose />
          </button>
        </div>
      </div>

      <div className="mom-welcome__main">
        <div className="mom-hero">
          <span className="mom-logo" aria-hidden="true">
            <IconFlame />
          </span>
          <p className="mom-kicker">New Year 2027 · A Tiny Game of Nerve &amp; Flame</p>
          <h1 className="mom-title">
            <span className="mom-title__word mom-title__word--a">MATCH</span>
            <em>or</em>
            <span className="mom-title__word mom-title__word--b">MISS</span>
          </h1>
          <p className="mom-tagline">Light It Before the Wind Blows It Out!</p>
        </div>

        <p className="mom-lede">
          You have <strong>{START_MATCHES} matchsticks</strong> to light the New Year sky. Strike a match, race the flame to any
          firework fuse and hold it there — the bigger the firework, the longer the fuse. Each one bursts in its own style,
          size and colour, then a fresh random firework drifts in. Every light pays you back in matches and points, the wind
          keeps getting meaner, and a sudden gust can snuff your match out in a heartbeat.
        </p>

        <div className="mom-welcome__actions">
          <button type="button" className="mom-btn mom-btn--primary mom-btn--xl" onClick={onPlay}>
            <IconPlay /> Play now
          </button>
          <button type="button" className="mom-btn mom-btn--ghost mom-btn--lg" onClick={onHowTo}>
            <IconHelp /> How to play
          </button>
        </div>

        <div className="mom-records" aria-label="Your records">
          <div className={`mom-record mom-record--gold${r.bestScore > 0 ? ' is-set' : ''}`}>
            <span className="mom-record__icon">
              <IconTrophy />
            </span>
            <span className="mom-record__label">High score</span>
            <strong className="mom-record__value">{r.bestScore}</strong>
          </div>
          <div className="mom-record">
            <span className="mom-record__label">Fireworks lit</span>
            <strong className="mom-record__value">{r.totalIgnited}</strong>
          </div>
          <div className="mom-record">
            <span className="mom-record__label">Best combo</span>
            <strong className="mom-record__value">×{r.bestCombo}</strong>
          </div>
          <div className="mom-record">
            <span className="mom-record__label">Games played</span>
            <strong className="mom-record__value">{r.totalGames}</strong>
          </div>
        </div>

        <p className="mom-welcome__winds" aria-hidden="true">
          <IconWind /> Calm · Breeze · Wind Attack · Midnight Rush · New Year&apos;s Eve
        </p>
      </div>

      <button type="button" className="mom-linkbtn mom-welcome__back" onClick={onExit}>
        <IconArrowLeft /> Back to the celebration
      </button>
    </div>
  );
}

/* ────────────────────────────── How to play ─────────────────────────────── */

function HowToScreen({ snap, onPlay, onBack }: { snap: GameSnapshot; onPlay: () => void; onBack: () => void }) {
  return (
    <div className="mom-screen mom-howto">
      <div className="mom-howto__bar">
        <button type="button" className="mom-btn mom-btn--ghost mom-btn--sm" onClick={onBack}>
          <IconArrowLeft /> Back
        </button>
        <span className="mom-chipbrand">
          <IconFlame /> How to play
        </span>
        <button type="button" className="mom-btn mom-btn--primary mom-btn--sm" onClick={onPlay}>
          <IconPlay /> Play now
        </button>
      </div>

      <div className="mom-howto__scroll">
        <header className="mom-howto__head">
          <p className="mom-kicker">Match or Miss · Field guide</p>
          <h2 className="mom-h2">Four steps to light the sky</h2>
        </header>

        <div className="mom-steps">
          {GAME_STAGES.map((step, i) => (
            <article key={step.stage} className={`mom-step mom-step--${i + 1}`}>
              <div className="mom-step__visual" aria-hidden="true">
                {i === 0 && (
                  <div className="mom-step__cards mom-step__cards--random">
                    {FIREWORKS.map((fw) => (
                      <span key={fw.id} className="mom-step__card">
                        <FireworkGlyph id={fw.id} />
                      </span>
                    ))}
                    <span className="mom-step__cards-tag">3–7 random</span>
                  </div>
                )}
                {i === 1 && (
                  <div className="mom-step__matchbox">
                    <MatchboxArt />
                    <span className="mom-step__minus">−1 matchstick</span>
                  </div>
                )}
                {i === 2 && (
                  <div className="mom-step__flame">
                    <MatchStickArt />
                    <span className="mom-step__fuse">
                      <i />
                    </span>
                  </div>
                )}
                {i === 3 && (
                  <div className="mom-step__wind">
                    <span className="mom-step__gust">
                      <IconBolt /> Gust warning
                    </span>
                    <span className="mom-step__windline">
                      <IconWind />
                    </span>
                  </div>
                )}
              </div>
              <div className="mom-step__copy">
                <span className="mom-step__no">{step.stage}</span>
                <h3>{step.title}</h3>
                <p>{step.desc}</p>
              </div>
            </article>
          ))}
        </div>

        <div className="mom-guide-grid">
          <section className="mom-guide" aria-labelledby="mom-g-fw">
            <h3 id="mom-g-fw" className="mom-h3">
              Fireworks &amp; rewards
            </h3>
            <table className="mom-table">
              <thead>
                <tr>
                  <th scope="col">Firework</th>
                  <th scope="col">Matches</th>
                  <th scope="col">Points</th>
                  <th scope="col">Fuse</th>
                </tr>
              </thead>
              <tbody>
                {FIREWORKS.map((fw) => (
                  <tr key={fw.id} className={fw.unlockStage > 0 ? 'is-locked-row' : undefined}>
                    <th scope="row">
                      <span className={`mom-miniglyph mom-miniglyph--${fw.id}`} aria-hidden="true">
                        <FireworkGlyph id={fw.id} />
                      </span>
                      <span>
                        {fw.name}
                        {fw.unlockStage > 0 && <em>Unlocks at Stage {fw.unlockStage + 1}</em>}
                      </span>
                    </th>
                    <td className="is-good">+{fw.reward}</td>
                    <td>{fw.points}</td>
                    <td>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <i key={n} className={`mom-pip${n <= Math.ceil(fw.fuseMs / 170) ? ' is-on' : ''}`} />
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mom-note">
              Three to seven fireworks are always in the sky, each with a random style, size and colourway. Light any fuse and
              that firework bursts away; a brand-new random one drifts in moments later. Bigger fireworks are worth more but
              need a longer hold — and the fuse charge drains quickly if your flame slips off.
            </p>
          </section>

          <section className="mom-guide" aria-labelledby="mom-g-combo">
            <h3 id="mom-g-combo" className="mom-h3">
              Combo streaks
            </h3>
            <p className="mom-note mom-note--top">
              Light fireworks back-to-back without a miss to earn bonus matchsticks on top of the reward.
            </p>
            <ul className="mom-combos">
              {[...COMBO_BONUS].reverse().map(([at, bonus]) => (
                <li key={at}>
                  <span className="mom-combo-at">×{at} streak</span>
                  <span className="mom-combo-arrow" aria-hidden="true">
                    →
                  </span>
                  <strong>+{bonus} bonus matchstick{bonus > 1 ? 's' : ''}</strong>
                </li>
              ))}
            </ul>
            <p className="mom-note">A failed ignition — wind or gust — breaks the streak and resets it to zero.</p>

            <h3 className="mom-h3 mom-h3--spaced">Wind &amp; sudden gusts</h3>
            <ul className="mom-winds">
              {(['calm', 'breeze', 'medium', 'strong'] as const).map((w) => (
                <li key={w} className={`mom-winds__item mom-winds__item--${w}`}>
                  <IconWind />
                  <span>
                    <strong>{WIND[w].label}</strong>
                    <em>{WIND[w].desc}</em>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mom-note">
              From Stage 3 on, a <strong>Gust incoming!</strong> warning flashes for about a second. If your match is still
              burning when the gust lands, it goes out instantly. A gust never takes more than the one match you already struck.
            </p>
          </section>
        </div>

        <div className="mom-guide-grid mom-guide-grid--three">
          <section className="mom-guide" aria-labelledby="mom-g-stages">
            <h3 id="mom-g-stages" className="mom-h3">
              The five stages
            </h3>
            <ol className="mom-stageslist">
              {STAGES.map((s, i) => (
                <li key={s.index} className={snap.stage === i ? 'is-current' : undefined}>
                  <span className="mom-stageslist__no">{i + 1}</span>
                  <span>
                    <strong>{s.name}</strong>
                    <em>{s.tagline}</em>
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section className="mom-guide" aria-labelledby="mom-g-controls">
            <h3 id="mom-g-controls" className="mom-h3">
              Controls
            </h3>
            <ul className="mom-keys">
              <li>
                <kbd>Tap</kbd> / <kbd>Click</kbd> the matchbox to strike a match
              </li>
              <li>
                <kbd>Drag</kbd> or move the mouse / finger to steer the flame
              </li>
              <li>
                <kbd>Space</kbd> strike, then keep holding to guide the flame onto the fuse (keyboard auto-aim)
              </li>
              <li>
                <kbd>←</kbd> <kbd>→</kbd> Arrow keys switch keyboard aim between fireworks in the sky
              </li>
              <li>
                <kbd>P</kbd> / <kbd>Esc</kbd> pause or resume
              </li>
            </ul>
            <h3 className="mom-h3 mom-h3--spaced">Scoring &amp; game over</h3>
            <p className="mom-note">
              Each firework adds its points to your score and its reward to your matchsticks. Run out of matches and the round
              ends on the spot. Your high score, best combo and totals are saved on this device.
            </p>
          </section>
        </div>

        <div className="mom-howto__cta">
          <button type="button" className="mom-btn mom-btn--primary mom-btn--xl" onClick={onPlay}>
            <IconPlay /> Light the first match
          </button>
        </div>
      </div>
    </div>
  );
}

/* ────────────────────────────── Pause ───────────────────────────────────── */

function PauseScreen({
  snap,
  onResume,
  onRestart,
  onToggleSound,
  onMenu,
  onExit,
}: {
  snap: GameSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onToggleSound: () => void;
  onMenu: () => void;
  onExit: () => void;
}) {
  return (
    <div className="mom-modal-layer" role="presentation">
      <div className="mom-modal mom-modal--pause" role="dialog" aria-modal="true" aria-labelledby="mom-pause-title">
        <p className="mom-kicker">Take a breath — the night waits</p>
        <h2 id="mom-pause-title" className="mom-h2 mom-h2--big">
          Paused
        </h2>
        <div className="mom-mini-stats">
          <div>
            <span>Score</span>
            <strong>{snap.score}</strong>
          </div>
          <div>
            <span>Matches</span>
            <strong>{snap.matches}</strong>
          </div>
          <div>
            <span>Combo</span>
            <strong>×{snap.combo}</strong>
          </div>
        </div>
        <div className="mom-modal__actions">
          <button type="button" className="mom-btn mom-btn--primary mom-btn--lg" onClick={onResume} autoFocus>
            <IconPlay /> Resume
          </button>
          <div className="mom-modal__row">
            <button type="button" className="mom-btn mom-btn--ghost" onClick={onRestart}>
              <IconRestart /> Restart
            </button>
            <button type="button" className="mom-btn mom-btn--ghost" onClick={onToggleSound} aria-pressed={snap.records.soundOn}>
              {snap.records.soundOn ? <IconSoundOn /> : <IconSoundOff />} {snap.records.soundOn ? 'Sound on' : 'Sound off'}
            </button>
          </div>
          <button type="button" className="mom-btn mom-btn--ghost" onClick={onMenu}>
            <IconHome /> Main menu
          </button>
          <button type="button" className="mom-linkbtn" onClick={onExit}>
            <IconArrowLeft /> Exit to celebration
          </button>
        </div>
      </div>
    </div>
  );
}

/* ────────────────────────────── Game over ───────────────────────────────── */

function GameOverScreen({
  snap,
  onPlayAgain,
  onMenu,
  onExit,
}: {
  snap: GameSnapshot;
  onPlayAgain: () => void;
  onMenu: () => void;
  onExit: () => void;
}) {
  const r = snap.records;
  const stats: Array<{ label: string; value: string | number; icon?: ReactNode; accent?: boolean }> = [
    { label: 'Final score', value: snap.score, icon: <IconTrophy />, accent: true },
    { label: 'Fireworks ignited', value: snap.totalIgnited, icon: <IconFlame /> },
    { label: 'Highest combo', value: `×${r.bestCombo}`, icon: <IconBolt /> },
    { label: 'Matches earned', value: snap.matchesEarned, icon: <IconMatch /> },
  ];
  return (
    <div className="mom-screen mom-gameover">
      <div className="mom-gameover__main">
        <p className="mom-kicker">{snap.newBest ? 'A night to remember' : 'The last match is spent'}</p>
        <h2 className="mom-gameover__title" aria-label="Game Over">
          {'GAME OVER'.split('').map((ch, i) => (
            <span key={i} className={`mom-gameover__ch${ch === ' ' ? ' is-space' : ''}`} style={{ animationDelay: `${i * 55}ms` }} aria-hidden="true">
              {ch === ' ' ? '\u00A0' : ch}
            </span>
          ))}
        </h2>

        {snap.newBest && (
          <div className="mom-newbest" role="status">
            <IconTrophy /> New high score! <strong>{r.bestScore}</strong>
          </div>
        )}

        <p className="mom-gameover__rank">
          <span>{rankFor(snap.score)}</span>
          <em>
            {snap.score > 0
              ? `Reached Stage ${snap.stage + 1} · ${STAGES[snap.stage]?.name}`
              : 'The sky is still dark… strike back!'}
          </em>
        </p>

        <div className="mom-final">
          <span className="mom-final__label">Score</span>
          <strong className="mom-final__value">{snap.score}</strong>
          <span className="mom-final__best">
            {snap.newBest ? 'Personal best!' : `Best ${r.bestScore}`}
          </span>
        </div>

        <div className="mom-finalgrid">
          {stats.slice(1).map((s) => (
            <div key={s.label} className="mom-finalcell">
              <span className="mom-finalcell__icon" aria-hidden="true">
                {s.icon}
              </span>
              <strong>{s.value}</strong>
              <span>{s.label}</span>
            </div>
          ))}
          <div className="mom-finalcell">
            <span className="mom-finalcell__icon" aria-hidden="true">
              <IconWind />
            </span>
            <strong>{snap.stage + 1}</strong>
            <span>Stage reached</span>
          </div>
          <div className="mom-finalcell">
            <span className="mom-finalcell__icon" aria-hidden="true">
              <IconMatch />
            </span>
            <strong>{r.totalGames}</strong>
            <span>Games played</span>
          </div>
        </div>

        <div className="mom-gameover__actions">
          <button type="button" className="mom-btn mom-btn--primary mom-btn--xl" onClick={onPlayAgain} autoFocus>
            <IconRestart /> Play again
          </button>
          <button type="button" className="mom-btn mom-btn--ghost mom-btn--lg" onClick={onMenu}>
            <IconHome /> Main menu
          </button>
        </div>
        <button type="button" className="mom-linkbtn mom-gameover__back" onClick={onExit}>
          <IconArrowLeft /> Back to the celebration
        </button>
      </div>
    </div>
  );
}
