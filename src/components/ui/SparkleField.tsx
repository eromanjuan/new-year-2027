import { useMemo, type CSSProperties } from 'react';

/** Deterministic pseudo-random so the sparkle field is stable between renders. */
function seeded(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

interface SparkleFieldProps {
  count?: number;
  seed?: number;
  className?: string;
}

/** Twinkling gold four-point stars scattered across a container. */
export function SparkleField({ count = 18, seed = 7, className = '' }: SparkleFieldProps) {
  const stars = useMemo(() => {
    const rnd = seeded(seed);
    return Array.from({ length: count }, (_, i) => {
      const size = 5 + rnd() * 12;
      return {
        id: i,
        left: `${(rnd() * 98).toFixed(2)}%`,
        top: `${(rnd() * 96).toFixed(2)}%`,
        size,
        delay: `${(-rnd() * 4).toFixed(2)}s`,
        dur: `${(1.8 + rnd() * 2.6).toFixed(2)}s`,
        opacity: 0.55 + rnd() * 0.45,
      };
    });
  }, [count, seed]);

  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden="true">
      {stars.map((s) => (
        <span
          key={s.id}
          className="sparkle"
          style={
            {
              left: s.left,
              top: s.top,
              width: s.size,
              height: s.size,
              '--delay': s.delay,
              '--dur': s.dur,
              opacity: s.opacity,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/** Slow-rising glowing golden bokeh dust. */
export function BokehField({ count = 16, seed = 11, className = '' }: SparkleFieldProps) {
  const dots = useMemo(() => {
    const rnd = seeded(seed);
    return Array.from({ length: count }, (_, i) => {
      const size = 6 + rnd() * 22;
      return {
        id: i,
        left: `${(rnd() * 100).toFixed(2)}%`,
        size,
        delay: `${(-rnd() * 18).toFixed(2)}s`,
        dur: `${(13 + rnd() * 14).toFixed(2)}s`,
        dx: `${(rnd() * 90 - 45).toFixed(0)}px`,
        o: (0.25 + rnd() * 0.5).toFixed(2),
      };
    });
  }, [count, seed]);

  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden="true">
      {dots.map((d) => (
        <span
          key={d.id}
          className="bokeh"
          style={
            {
              left: d.left,
              width: d.size,
              height: d.size,
              '--dur': d.dur,
              '--delay': d.delay,
              '--dx': d.dx,
              '--o': d.o,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
