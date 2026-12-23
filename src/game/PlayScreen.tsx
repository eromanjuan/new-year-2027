import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { IconSoundOff, IconSoundOn } from '../components/ui/Icons';
import {
  FIELD_MAX,
  FIELD_MIN,
  FIREWORKS,
  FIREWORK_BY_ID,
  PALETTES,
  STAGES,
  WIND,
  nextComboMilestone,
  type FireworkDef,
  type FireworkId,
} from './config';
import { FireworkArt, FireworkGlyph, MatchStickArt, MatchboxArt } from './FireworkArt';
import {
  IconBolt,
  IconClock,
  IconClose,
  IconFlame,
  IconInfo,
  IconLock,
  IconMatch,
  IconPause,
  IconWind,
} from './GameIcons';
import type { GameAudio } from './audio';
import type { GameFx } from './fx';
import type { FusePoint, FrameUpdate, GameSnapshot, MatchOrMissCore, StageUp } from './logic';

const FLAME_ANCHOR_X = 20;
const FLAME_ANCHOR_Y = 22;

function difficultyOf(fw: FireworkDef): number {
  if (fw.fuseMs <= 200) return 1;
  if (fw.fuseMs <= 320) return 2;
  if (fw.fuseMs <= 460) return 3;
  if (fw.fuseMs <= 660) return 4;
  return 5;
}

interface ClockInfo {
  label: string;
  value: string;
}

function makeClock(now: Date): ClockInfo {
  const target = new Date(2027, 0, 1, 0, 0, 0).getTime();
  const diff = target - now.getTime();
  const fmt = (ms: number) => {
    const total = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(total / 86400);
    const h = Math.floor((total % 86400) / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return { d, text: `${pad(h)}:${pad(m)}:${pad(s)}` };
  };
  if (diff > 0) {
    const { d, text } = fmt(diff);
    return { label: '2027 in', value: `${d}d ${text}` };
  }
  const elapsed = -diff;
  if (elapsed < 7 * 86400000) {
    const { d, text } = fmt(elapsed);
    return { label: 'Party time', value: `+${d}d ${text}` };
  }
  return { label: 'Happy New Year', value: '2027' };
}

function useNewYearClock(): ClockInfo {
  const [clock, setClock] = useState<ClockInfo>(() => makeClock(new Date()));
  useEffect(() => {
    const id = window.setInterval(() => setClock(makeClock(new Date())), 1000);
    return () => window.clearInterval(id);
  }, []);
  return clock;
}

interface SkyLayout {
  top: number;
  bottom: number;
  gap: number;
  cellW: number;
  cellH: number;
  compact: boolean;
  rows: number;
  cols: number;
}

/**
 * Fit `count` (3–7) fireworks into the sky without overlap. Tries 1–3 rows
 * and keeps the arrangement with the largest readable artwork.
 */
function layoutSky(fieldW: number, fieldH: number, count: number): SkyLayout {
  // Leave at least ~40px of headroom above the slots: tilted, floating
  // artworks poke a little above their own slot and must stay inside the field.
  const top = Math.max(0.075, Math.min(0.2, 40 / Math.max(1, fieldH)));
  const bottom = fieldW < 700 ? 0.2 : 0.15;
  const availW = fieldW * 0.94;
  const availH = fieldH * (1 - top - bottom);
  const gap = Math.max(5, Math.min(14, Math.min(availW, availH) * 0.035));
  const n = Math.max(1, count);
  let best = { cellH: 0, rows: 1, cols: n };
  const maxRows = Math.min(3, n);
  for (let rows = 1; rows <= maxRows; rows++) {
    const cols = Math.ceil(n / rows);
    const hByH = (availH - gap * (rows - 1)) / rows;
    const hByW = ((availW - gap * (cols - 1)) / cols) * 1.5;
    const cellH = Math.min(hByH, hByW);
    if (cellH > best.cellH * 1.14) best = { cellH, rows, cols };
  }
  const cellH = Math.max(0, Math.floor(best.cellH));
  const cellW = Math.max(0, Math.floor(cellH * (2 / 3)));
  return { top, bottom, gap, cellW, cellH, compact: cellW < 96, rows: best.rows, cols: best.cols };
}

interface BurstFx {
  id: number;
  firework: FireworkId;
  palette: number;
  shape: number;
  scale: number;
  x: number;
  y: number;
}

export function PlayScreen({
  core,
  snap,
  audio,
  fx,
  frameRef,
  onExit,
  reduced,
}: {
  core: MatchOrMissCore;
  snap: GameSnapshot;
  audio: GameAudio;
  fx: GameFx | null;
  frameRef: RefObject<((f: FrameUpdate) => void) | null>;
  onExit: () => void;
  reduced: boolean;
}) {
  const clock = useNewYearClock();
  const stageRef = useRef<HTMLDivElement>(null);
  const matchboxRef = useRef<HTMLButtonElement>(null);
  const matchRef = useRef<HTMLDivElement>(null);
  const burnWrapRef = useRef<HTMLDivElement>(null);
  const burnFillRef = useRef<HTMLDivElement>(null);
  const fuseElsRef = useRef(new Map<number, HTMLDivElement>());
  const fuseRefCbsRef = useRef(new Map<number, (el: HTMLDivElement | null) => void>());
  const chargedRef = useRef<number | null>(null);
  const geometryRef = useRef({
    rect: { left: 0, top: 0, width: 0, height: 0 },
    boxPos: { x: 0.15, y: 0.8 },
  });
  const lastSparkRef = useRef(0);
  const burstSeqRef = useRef(0);
  const [banner, setBanner] = useState<StageUp | null>(null);
  const [fieldSize, setFieldSize] = useState({ w: 0, h: 0 });
  const [bursts, setBursts] = useState<BurstFx[]>([]);

  const stageDef = STAGES[snap.stage] ?? STAGES[0];
  const windDef = WIND[snap.wind];

  const getFuseRef = useCallback((id: number) => {
    let cb = fuseRefCbsRef.current.get(id);
    if (!cb) {
      cb = (el: HTMLDivElement | null) => {
        if (el) fuseElsRef.current.set(id, el);
        else fuseElsRef.current.delete(id);
      };
      fuseRefCbsRef.current.set(id, cb);
    }
    return cb;
  }, []);

  // ── measure playfield + every fuse tip in normalised coordinates ────────
  const measure = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const sr = stage.getBoundingClientRect();
    if (sr.width < 4 || sr.height < 4) return;
    const br = matchboxRef.current?.getBoundingClientRect();
    const boxPos = br
      ? {
          x: (br.left + br.width * 0.22 - sr.left) / sr.width,
          y: (br.top + br.height * 0.5 - sr.top) / sr.height,
        }
      : geometryRef.current.boxPos;
    geometryRef.current = {
      rect: { left: sr.left, top: sr.top, width: sr.width, height: sr.height },
      boxPos,
    };
    core.setStageMetrics(sr.width, sr.height);

    const points: FusePoint[] = [];
    for (const t of core.getSnapshot().targets) {
      const el = fuseElsRef.current.get(t.id);
      if (!el) continue;
      const fr = el.getBoundingClientRect();
      if (fr.width < 1) continue;
      points.push({
        id: t.id,
        x: (fr.left + fr.width / 2 - sr.left) / sr.width,
        y: (fr.top + fr.height / 2 - sr.top) / sr.height,
      });
    }
    if (points.length > 0) core.setTargetFusePositions(points);

    setFieldSize((prev) =>
      Math.abs(prev.w - sr.width) > 0.5 || Math.abs(prev.h - sr.height) > 0.5 ? { w: sr.width, h: sr.height } : prev,
    );
  }, [core]);

  useLayoutEffect(() => {
    measure();
    const raf = requestAnimationFrame(measure);
    const id = window.setTimeout(measure, 220);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => measure()) : null;
    if (stageRef.current) ro?.observe(stageRef.current);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(id);
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [measure, snap.targets]);

  // ── explosion burst overlays (DOM animation layer) ──────────────────────
  useEffect(() => {
    const timers = new Set<number>();
    const off = core.onEvent((ev) => {
      if (ev.type !== 'success') return;
      // Burst from the artwork's centre at the moment it is still in the DOM;
      // fall back to the fuse position reported by the core.
      let bx = ev.x;
      let by = ev.y;
      const stage = stageRef.current;
      const art = document.querySelector<HTMLElement>(
        `.mom-firework[data-target-id="${ev.targetId}"] .mom-firework__art`,
      );
      if (stage && art) {
        const sr = stage.getBoundingClientRect();
        const ar = art.getBoundingClientRect();
        if (sr.width > 0 && sr.height > 0 && ar.width > 0) {
          bx = Math.max(0.04, Math.min(0.96, (ar.left + ar.width / 2 - sr.left) / sr.width));
          by = Math.max(0.08, Math.min(0.92, (ar.top + ar.height * 0.45 - sr.top) / sr.height));
        }
      }
      const id = ++burstSeqRef.current;
      const burst: BurstFx = {
        id,
        firework: ev.firework,
        palette: ev.variant.palette,
        shape: ev.variant.shape,
        scale: ev.variant.scale,
        x: bx,
        y: by,
      };
      setBursts((prev) => [...prev.slice(-8), burst]);
      const fw = FIREWORK_BY_ID[ev.firework];
      const tid = window.setTimeout(
        () => {
          timers.delete(tid);
          setBursts((prev) => prev.filter((b) => b.id !== id));
        },
        fw.burstMs + 520,
      );
      timers.add(tid);
    });
    return () => {
      off();
      for (const tid of timers) window.clearTimeout(tid);
    };
  }, [core]);

  // ── per-frame progress pushed from the game core ─────────────────────────
  useEffect(() => {
    const handleFrame = (f: FrameUpdate) => {
      const g = geometryRef.current;
      const matchEl = matchRef.current;
      if (matchEl) {
        if (g.rect.width > 0) {
          const pos = f.phase === 'burning' ? f.matchPos : g.boxPos;
          const px = pos.x * g.rect.width;
          const py = pos.y * g.rect.height;
          matchEl.style.transform = `translate3d(${px - FLAME_ANCHOR_X}px, ${py - FLAME_ANCHOR_Y}px, 0)`;
        }
        matchEl.classList.toggle('is-burning', f.phase === 'burning');
        matchEl.dataset.wind = f.wind;
      }

      // fuse rings: only the charged firework shows progress
      const prevCharged = chargedRef.current;
      if (prevCharged !== f.chargedId) {
        if (prevCharged !== null) {
          const oldFuse = fuseElsRef.current.get(prevCharged);
          if (oldFuse) {
            const oldFill = oldFuse.querySelector<SVGCircleElement>('.mom-fuse__fill');
            if (oldFill) oldFill.style.strokeDashoffset = '100';
            oldFuse.classList.remove('is-hot', 'is-charging');
            oldFuse.closest('.mom-firework')?.classList.remove('is-charging');
          }
        }
        chargedRef.current = f.chargedId;
      }
      if (f.chargedId !== null) {
        const fuseEl = fuseElsRef.current.get(f.chargedId);
        if (fuseEl) {
          const fill = fuseEl.querySelector<SVGCircleElement>('.mom-fuse__fill');
          if (fill) fill.style.strokeDashoffset = String(100 - Math.max(0, Math.min(1, f.fusePct)) * 100);
          const hot = f.phase === 'burning' && f.inFuse;
          const charging = f.phase === 'burning' && f.fusePct > 0.02;
          fuseEl.classList.toggle('is-hot', hot);
          fuseEl.classList.toggle('is-charging', charging);
          fuseEl.closest('.mom-firework')?.classList.toggle('is-charging', charging);
        }
        if (f.phase === 'burning' && f.inFuse && g.rect.width > 0) {
          const now = performance.now();
          if (now - lastSparkRef.current > 85) {
            lastSparkRef.current = now;
            const el = fuseElsRef.current.get(f.chargedId);
            if (el) {
              const r = el.getBoundingClientRect();
              fx?.fuseSpark(r.left + r.width / 2, r.top + r.height / 2, 1);
              audio.spark();
            }
          }
        }
      }

      const burnWrap = burnWrapRef.current;
      const burnFill = burnFillRef.current;
      if (burnWrap && burnFill) {
        burnWrap.classList.toggle('is-on', f.phase === 'burning');
        const ratio = f.burnTotalMs > 0 ? f.burnLeftMs / f.burnTotalMs : 0;
        const clamped = Math.max(0, Math.min(1, ratio));
        burnFill.style.transform = `scaleX(${clamped.toFixed(4)})`;
        burnWrap.classList.toggle('is-low', f.phase === 'burning' && clamped < 0.32);
      }
    };
    frameRef.current = handleFrame;
    // the core pushes one lightweight frame per rAF tick (flame position,
    // burn timer, fuse charge) straight into the DOM nodes above
    core.onFrame = handleFrame;
    core.emitFrame();
    return () => {
      if (frameRef.current === handleFrame) frameRef.current = null;
      if (core.onFrame === handleFrame) core.onFrame = null;
    };
  }, [audio, core, frameRef, fx]);

  // ── stage-up banner ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!snap.stageUp) return;
    setBanner(snap.stageUp);
    const id = window.setTimeout(() => setBanner(null), 2900);
    return () => window.clearTimeout(id);
  }, [snap.stageUp?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── ignition helpers ─────────────────────────────────────────────────────
  const strikeFromBox = useCallback(
    (clientX?: number, clientY?: number) => {
      const s = core.getSnapshot();
      if (s.status !== 'playing' || s.phase !== 'idle' || s.matches <= 0) return false;
      measure();
      const g = geometryRef.current;
      const box = matchboxRef.current;
      let px = clientX;
      let py = clientY;
      if ((px === undefined || py === undefined) && box) {
        const br = box.getBoundingClientRect();
        px = br.left + br.width / 2;
        py = br.top + br.height * 0.42;
      }
      if (px !== undefined && py !== undefined && g.rect.width > 0) {
        core.setMatchPos((px - g.rect.left) / g.rect.width, (py - g.rect.top) / g.rect.height);
      }
      return core.strike();
    },
    [core, measure],
  );

  // ── pointer steering: the burning match follows the pointer / finger ─────
  useEffect(() => {
    const setFromPointer = (clientX: number, clientY: number) => {
      const s = core.getSnapshot();
      if (s.status !== 'playing' || s.phase !== 'burning') return;
      const g = geometryRef.current;
      if (g.rect.width < 2 || g.rect.height < 2) return;
      core.setMatchPos((clientX - g.rect.left) / g.rect.width, (clientY - g.rect.top) / g.rect.height);
    };
    const onMove = (e: PointerEvent) => setFromPointer(e.clientX, e.clientY);
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [core]);

  const onFieldPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const s = core.getSnapshot();
    if (s.status !== 'playing' || s.phase !== 'burning') return;
    const g = geometryRef.current;
    if (g.rect.width < 2) return;
    core.setMatchPos((e.clientX - g.rect.left) / g.rect.width, (e.clientY - g.rect.top) / g.rect.height);
  };

  const onMatchboxPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const s = core.getSnapshot();
    if (s.status !== 'playing' || s.phase !== 'idle') return;
    e.preventDefault();
    strikeFromBox(e.clientX, e.clientY);
  };

  const onMatchboxClick = (e: ReactMouseEvent<HTMLButtonElement>) => {
    // keyboard activation (Enter/Space) arrives as a click with detail === 0
    if (e.detail === 0) strikeFromBox();
  };

  // ── keyboard: Space strikes + aims, Enter aims, arrows switch targets ───
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const s = core.getSnapshot();
      if (s.status !== 'playing') return;
      const target = e.target as HTMLElement | null;
      const onButton = target?.tagName === 'BUTTON' || target?.tagName === 'A';

      if (e.code === 'Space') {
        if (s.phase === 'idle') {
          if (onButton && !target?.classList.contains('mom-matchbox')) return;
          e.preventDefault();
          if (e.repeat) return;
          strikeFromBox();
          if (core.getSnapshot().phase === 'burning') core.setKeyAim(true);
        } else {
          e.preventDefault();
          core.setKeyAim(true);
        }
        return;
      }
      if (e.key === 'Enter') {
        if (s.phase === 'burning') {
          if (onButton && !target?.classList.contains('mom-matchbox')) return;
          e.preventDefault();
          core.setKeyAim(true);
        }
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        if (core.cycleTarget(e.key === 'ArrowRight' ? 1 : -1)) audio.select();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'Enter') core.setKeyAim(false);
    };
    const onBlur = () => core.setKeyAim(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      core.setKeyAim(false);
    };
  }, [audio, core, strikeFromBox]);

  const milestone = nextComboMilestone(snap.combo);
  const targetCount = snap.targets.length;
  const sky = layoutSky(fieldSize.w > 0 ? fieldSize.w : 960, fieldSize.h > 0 ? fieldSize.h : 420, targetCount || FIELD_MIN);

  return (
    <div className="mom-play">
      <header className="mom-top">
        <div className="mom-brand" aria-label="Match or Miss">
          <span className="mom-brand__badge" aria-hidden="true">
            <IconFlame />
          </span>
          <span className="mom-brand__text">
            <strong>MATCH OR MISS</strong>
            <small>New Year Arcade</small>
          </span>
        </div>
        <div className="mom-top__right">
          <div className="mom-clock" title="Countdown to New Year 2027">
            <IconClock />
            <span className="mom-clock__label">{clock.label}</span>
            <span className="mom-clock__value">{clock.value}</span>
          </div>
          <button
            type="button"
            className="mom-iconbtn"
            onClick={() => {
              audio.click();
              core.setSound(!snap.records.soundOn);
            }}
            aria-pressed={snap.records.soundOn}
            aria-label={snap.records.soundOn ? 'Turn game sound off' : 'Turn game sound on'}
            title="Sound"
          >
            {snap.records.soundOn ? <IconSoundOn /> : <IconSoundOff />}
          </button>
          <button
            type="button"
            className="mom-iconbtn"
            onClick={() => {
              audio.click();
              core.pause();
            }}
            aria-label="Pause game"
            title="Pause (P / Esc)"
          >
            <IconPause />
          </button>
          <button
            type="button"
            className="mom-iconbtn"
            onClick={onExit}
            aria-label="Exit game and return to the celebration"
            title="Exit game"
          >
            <IconClose />
          </button>
        </div>
      </header>

      <div className="mom-hud">
        <div className="mom-stats" role="group" aria-label="Game statistics">
          <div className={`mom-stat mom-stat--matches${snap.matches <= 3 ? ' is-low' : ''}`}>
            <span className="mom-stat__label">
              <IconMatch /> Matches
            </span>
            <span key={`m-${snap.matches}`} className="mom-stat__value mom-pop" aria-label={`${snap.matches} matchsticks remaining`}>
              {snap.matches}
            </span>
            <span className="mom-stat__sub">remaining</span>
          </div>
          <div className="mom-stat mom-stat--score">
            <span className="mom-stat__label">Score</span>
            <span key={`s-${snap.score}`} className="mom-stat__value mom-pop" aria-label={`Score ${snap.score}`}>
              {snap.score}
            </span>
            <span className="mom-stat__sub">best {snap.records.bestScore}</span>
          </div>
          <div className={`mom-stat mom-stat--combo${snap.combo >= 3 ? ' is-hot' : ''}`}>
            <span className="mom-stat__label">Combo</span>
            <span key={`c-${snap.combo}`} className="mom-stat__value mom-pop" aria-label={`Combo ${snap.combo}`}>
              ×{snap.combo}
            </span>
            <span className="mom-stat__sub">{milestone ? `+${milestone.bonus} at ×${milestone.at}` : 'combo maxed'}</span>
          </div>
          <div className="mom-stat mom-stat--ignited">
            <span className="mom-stat__label">Lit</span>
            <span key={`i-${snap.totalIgnited}`} className="mom-stat__value mom-pop" aria-label={`${snap.totalIgnited} fireworks ignited`}>
              {snap.totalIgnited}
            </span>
            <span className="mom-stat__sub">stage {snap.stage + 1}</span>
          </div>
        </div>

        <div className="mom-stagebar">
          <div className="mom-stage-pill">
            <span className="mom-stage-pill__no">Stage {stageDef.index + 1}</span>
            <span className="mom-stage-pill__name">{stageDef.name}</span>
          </div>
          <div className={`mom-wind mom-wind--${snap.wind}`} aria-label={`${windDef.label}: ${windDef.desc}`}>
            <IconWind />
            <span className="mom-wind__arrow" style={{ transform: `scaleX(${snap.windDir})` }} aria-hidden="true" />
            <span className="mom-wind__label">{windDef.label}</span>
            <span className="mom-wind__desc">{windDef.desc}</span>
          </div>
          {snap.gustPhase !== 'none' && (
            <div className={`mom-gust-chip mom-gust-chip--${snap.gustPhase}`} role="status">
              <IconBolt />
              {snap.gustPhase === 'warning' ? 'Gust incoming — ignite now!' : 'Gust hitting!'}
            </div>
          )}
        </div>
      </div>

      <div
        ref={stageRef}
        className={`mom-field mom-field--${snap.wind}${snap.phase === 'burning' ? ' is-burning' : ''}${
          snap.gustPhase !== 'none' ? ` is-gust-${snap.gustPhase}` : ''
        }`}
        onPointerDown={onFieldPointerDown}
        onContextMenu={(e) => e.preventDefault()}
        data-reduced={reduced ? 'true' : 'false'}
        data-targets={targetCount}
      >
        <div className="mom-field__wind" aria-hidden="true" />
        <div className="mom-field__vignette" aria-hidden="true" />

        <div className={`mom-windflag mom-windflag--${snap.wind}`} aria-hidden="true">
          <IconWind />
          <span>{windDef.short} wind</span>
          <i className="mom-windflag__arrow" style={{ transform: `scaleX(${snap.windDir})`, opacity: 0.45 + windDef.strength * 0.55 }} />
        </div>

        {snap.gustPhase !== 'none' && (
          <div className={`mom-gust-banner mom-gust-banner--${snap.gustPhase}`} aria-hidden="true">
            <span className="mom-gust-banner__icon">
              <IconWind />
            </span>
            <span>
              <strong>{snap.gustPhase === 'warning' ? 'Gust incoming!' : 'Gust hitting!'}</strong>
              <em>{snap.gustPhase === 'warning' ? 'Ignite before it lands or the flame dies.' : 'Hold on to your match!'}</em>
            </span>
          </div>
        )}

        <div
          className="mom-sky"
          style={{
            top: `${sky.top * 100}%`,
            bottom: `${sky.bottom * 100}%`,
            gap: `${sky.gap}px`,
            width: `${sky.cols * sky.cellW + (sky.cols - 1) * sky.gap}px`,
          }}
          aria-label={`${targetCount} fireworks in the sky`}
        >
          {snap.targets.map((t) => (
            <div
              key={t.id}
              className="mom-sky__slot"
              style={{ width: `${sky.cellW}px`, height: `${sky.cellH}px` }}
            >
              <FireworkArt target={t} fuseRef={getFuseRef(t.id)} aimed={snap.aimTargetId === t.id} compact />
            </div>
          ))}
        </div>

        {/* exploding fireworks: CSS burst layer under the canvas particles */}
        <div className={`mom-bursts${reduced ? ' is-reduced' : ''}`} aria-hidden="true">
          {bursts.map((b) => {
            const pal = PALETTES[b.palette] ?? PALETTES[0]!;
            const fw = FIREWORK_BY_ID[b.firework];
            const style = {
              left: `${b.x * 100}%`,
              top: `${b.y * 100}%`,
              '--b1': pal.colors[0],
              '--b2': pal.colors[1],
              '--b3': pal.colors[2],
              '--b-dur': `${fw.burstMs}ms`,
              '--b-scale': String(b.scale),
            } as CSSProperties;
            return (
              <div key={b.id} className={`mom-burst mom-burst--${b.firework} mom-burst--s${b.shape}`} style={style}>
                <span className="mom-burst__glow" />
                <span className="mom-burst__ring" />
                <span className="mom-burst__ring mom-burst__ring--b" />
                <span className="mom-burst__rays" />
                {Array.from({ length: 14 }, (_, i) => (
                  <span key={i} className="mom-burst__spark" style={{ ['--i' as string]: i }} />
                ))}
              </div>
            );
          })}
        </div>

        <div
          ref={burnWrapRef}
          className={`mom-burn${snap.phase === 'burning' ? ' is-on' : ''}`}
          aria-hidden="true"
        >
          <div className="mom-burn__head">
            <IconFlame />
            <span>Match burning</span>
          </div>
          <div className="mom-burn__track">
            <div ref={burnFillRef} className="mom-burn__fill" />
          </div>
        </div>

        <button
          ref={matchboxRef}
          type="button"
          className={`mom-matchbox${snap.phase === 'burning' ? ' is-spent' : ''}`}
          disabled={snap.phase === 'burning' || snap.matches <= 0 || snap.status !== 'playing'}
          onPointerDown={onMatchboxPointerDown}
          onClick={onMatchboxClick}
          aria-label={`Strike a match — uses 1 matchstick, ${snap.matches} remaining`}
        >
          <MatchboxArt className="mom-matchbox__art" />
          <span className="mom-matchbox__text">
            <span className="mom-matchbox__title">Strike match</span>
            <span className="mom-matchbox__sub">
              {snap.phase === 'burning' ? 'Match burning…' : 'Tap or press Space · −1'}
            </span>
          </span>
        </button>

        <div
          ref={matchRef}
          className={`mom-match${snap.phase === 'burning' ? ' is-burning' : ''}`}
          data-wind={snap.wind}
          aria-hidden="true"
        >
          <MatchStickArt className="mom-match__svg" />
        </div>

        {snap.feedback && (
          <div
            key={snap.feedback.id}
            className={`mom-feedback mom-feedback--${snap.feedback.kind}`}
            role="status"
            aria-live="polite"
          >
            <strong>{snap.feedback.title}</strong>
            <span>{snap.feedback.detail}</span>
          </div>
        )}

        {banner && (
          <div key={banner.id} className="mom-stage-banner" role="status">
            <span>Stage {banner.stage + 1} unlocked</span>
            <strong>{STAGES[banner.stage]?.name}</strong>
            <em>{STAGES[banner.stage]?.tagline}</em>
          </div>
        )}

        <div className="mom-field__hint" aria-hidden="true">
          <span className="mom-field__firework-name">{targetCount} in the sky</span>
          <span>Ignite any fuse · hold to light</span>
          <span>New fireworks respawn after each burst</span>
        </div>
      </div>

      <section className="mom-picker" aria-label="Fireworks in the sky">
        <div className="mom-picker__head">
          <h3>Fireworks in the sky</h3>
          <span className="mom-picker__tip">
            {FIELD_MIN}–{FIELD_MAX} at once · random style, size &amp; colour · new ones respawn
          </span>
        </div>
        <div className="mom-cards" role="list" aria-label="Firework types and rewards">
          {FIREWORKS.map((fw) => {
            const unlocked = fw.unlockStage <= snap.stage;
            const diff = difficultyOf(fw);
            return (
              <div
                key={fw.id}
                role="listitem"
                className={`mom-card mom-card--${fw.id}${unlocked ? '' : ' is-locked'}`}
                aria-label={
                  unlocked
                    ? `${fw.name}: rewards ${fw.reward} matchsticks and ${fw.points} points, fuse difficulty ${diff} of 5`
                    : `${fw.name}: locked until stage ${fw.unlockStage + 1}, ${STAGES[fw.unlockStage]?.name}`
                }
              >
                <span className="mom-card__glyph" aria-hidden="true">
                  <FireworkGlyph id={fw.id} className="mom-card__svg" />
                </span>
                <span className="mom-card__body">
                  <span className="mom-card__name">{fw.name}</span>
                  <span className="mom-card__meta">
                    <b>+{fw.reward}</b> matches · {fw.points} pts
                  </span>
                  <span className="mom-card__foot">
                    <span className="mom-card__diff" aria-hidden="true">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <i key={n} className={n <= diff ? 'is-on' : ''} />
                      ))}
                    </span>
                    {!unlocked && (
                      <span className="mom-card__lock">
                        <IconLock /> Stage {fw.unlockStage + 1}
                      </span>
                    )}
                  </span>
                </span>
              </div>
            );
          })}
        </div>
        <p className="mom-hint">
          <IconInfo />
          Strike the matchbox, drag the flame onto any fuse and hold until it catches. Every firework you light bursts and a new
          random one drifts in. Beat the wind — and don&apos;t run out of matches!
        </p>
      </section>
    </div>
  );
}
