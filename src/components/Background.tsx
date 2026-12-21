import { useMemo, type CSSProperties } from 'react';

function seeded(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** A tileable layer of tiny stars built from radial-gradients. */
function starLayer(seed: number, count: number, tile: number, rgb: string) {
  const rnd = seeded(seed);
  const pts: string[] = [];
  for (let i = 0; i < count; i++) {
    const x = (rnd() * tile).toFixed(1);
    const y = (rnd() * tile).toFixed(1);
    const r = (0.45 + rnd() * 0.85).toFixed(2);
    const a = (0.3 + rnd() * 0.65).toFixed(2);
    pts.push(`radial-gradient(${r}px ${r}px at ${x}px ${y}px, rgba(${rgb},${a}) 45%, transparent 60%)`);
  }
  return { backgroundImage: pts.join(','), backgroundSize: `${tile}px ${tile}px` };
}

interface Building {
  x: number;
  w: number;
  h: number;
  antenna?: number;
  tone: number;
  windows: { x: number; y: number; w: number; h: number; lit: boolean }[];
}

function makeSkyline(): Building[] {
  const rnd = seeded(2027);
  // Hand-tuned rhythm: low blocks, towers, gaps — reads like a real waterfront city.
  const spans: [number, number, number][] = [
    [0, 44, 70], [46, 34, 98], [82, 52, 60], [136, 40, 122], [178, 56, 84], [236, 30, 142], [268, 48, 72],
    [318, 60, 104], [380, 36, 150], [418, 44, 88], [464, 58, 66], [524, 34, 168], [560, 46, 112], [608, 52, 78],
    [662, 38, 132], [702, 48, 92], [752, 30, 176], [784, 44, 108], [830, 56, 70], [888, 36, 124], [926, 52, 88],
    [980, 42, 150], [1024, 34, 100], [1060, 54, 66], [1116, 40, 136], [1158, 50, 94], [1210, 32, 160], [1244, 48, 80],
    [1294, 56, 108], [1352, 38, 76], [1392, 50, 122],
  ];
  return spans.map(([x, w, h], idx) => {
    const base = 220;
    const top = base - h;
    const windows: Building['windows'] = [];
    const cols = Math.max(2, Math.floor((w - 10) / 11));
    const rows = Math.max(1, Math.floor((h - 16) / 15));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (rnd() > 0.34) continue;
        windows.push({
          x: x + 7 + c * 10.5,
          y: top + 12 + r * 13,
          w: 4.2,
          h: 5.4,
          lit: rnd() > 0.25,
        });
      }
    }
    return {
      x,
      w,
      h,
      antenna: idx % 4 === 0 ? 14 + rnd() * 20 : undefined,
      tone: idx % 3,
      windows,
    };
  });
}

/**
 * Fixed midnight backdrop: deep gradients, aurora glows, layered CSS stars,
 * gold horizon haze, a distant waterfront skyline and film grain.
 */
export function Background() {
  const stars = useMemo(
    () => [
      { ...starLayer(11, 26, 420, '255,255,255'), animationDuration: '6.5s', animationDelay: '0s' },
      { ...starLayer(29, 15, 560, '214,228,255'), animationDuration: '8.5s', animationDelay: '-2s' },
      { ...starLayer(53, 9, 700, '255,236,190'), animationDuration: '5s', animationDelay: '-1s' },
    ],
    [],
  );
  const buildings = useMemo(makeSkyline, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      {/* deep base */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_120%_85%_at_50%_-12%,#1d1756_0%,#0d1233_34%,#080a1d_58%,#050510_82%)]" />

      {/* aurora glows */}
      <div
        className="absolute -left-[12%] top-[-18%] h-[62vh] w-[62vh] rounded-full bg-[radial-gradient(circle,rgba(112,39,160,0.42),transparent_66%)] blur-[70px]"
        style={{ animation: 'pulseGlow 11s ease-in-out infinite' }}
      />
      <div
        className="absolute -right-[14%] top-[-12%] h-[58vh] w-[58vh] rounded-full bg-[radial-gradient(circle,rgba(38,86,220,0.34),transparent_66%)] blur-[70px]"
        style={{ animation: 'pulseGlow 13s ease-in-out infinite', animationDelay: '-4s' }}
      />
      <div
        className="absolute left-[22%] top-[30%] h-[46vh] w-[56vh] rounded-full bg-[radial-gradient(circle,rgba(255,72,140,0.1),transparent_68%)] blur-[80px]"
        style={{ animation: 'pulseGlow 16s ease-in-out infinite', animationDelay: '-7s' }}
      />

      {/* layered stars */}
      {stars.map((s, i) => (
        <div
          key={i}
          className="stars-css"
          style={
            {
              backgroundImage: s.backgroundImage,
              backgroundSize: s.backgroundSize,
              animationDuration: s.animationDuration,
              animationDelay: s.animationDelay,
            } as CSSProperties
          }
        />
      ))}

      {/* golden horizon haze */}
      <div className="absolute inset-x-0 bottom-0 h-[46vh] bg-[radial-gradient(ellipse_75%_70%_at_50%_105%,rgba(255,168,58,0.34)_0%,rgba(255,140,60,0.12)_38%,transparent_72%)]" />
      <div className="absolute inset-x-0 bottom-0 h-[28vh] bg-gradient-to-t from-[#050510] via-[#050510]/55 to-transparent" />

      {/* waterfront skyline silhouette */}
      <svg
        className="absolute inset-x-0 bottom-0 h-[19vh] max-h-[210px] min-h-[92px] w-full opacity-90"
        viewBox="0 0 1440 220"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="bldg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#10132e" />
            <stop offset="0.55" stopColor="#080a1b" />
            <stop offset="1" stopColor="#03030a" />
          </linearGradient>
        </defs>
        {buildings.map((b, i) => {
          const top = 220 - b.h;
          const fill = b.tone === 0 ? 'url(#bldg)' : b.tone === 1 ? '#0a0d22' : '#070917';
          return (
            <g key={i}>
              <rect x={b.x} y={top} width={b.w} height={b.h + 4} fill={fill} />
              {b.antenna && (
                <>
                  <rect x={b.x + b.w / 2 - 1} y={top - b.antenna} width="2" height={b.antenna} fill="#0b0e22" />
                  <circle cx={b.x + b.w / 2} cy={top - b.antenna} r="1.8" fill="#ff8a6b" opacity="0.85" />
                </>
              )}
              {b.windows.map((w, wi) => (
                <rect
                  key={wi}
                  x={w.x}
                  y={w.y}
                  width={w.w}
                  height={w.h}
                  fill={w.lit ? '#ffcf7a' : '#1c2448'}
                  opacity={w.lit ? 0.42 + ((wi * 37) % 10) / 22 : 0.5}
                />
              ))}
            </g>
          );
        })}
      </svg>

      {/* fine grain + vignette */}
      <div className="grain absolute inset-0" />
      <div className="absolute inset-0 bg-[radial-gradient(115%_90%_at_50%_45%,transparent_55%,rgba(2,2,10,0.62)_100%)]" />
    </div>
  );
}
