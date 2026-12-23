import { useId, type CSSProperties, type Ref } from 'react';
import { PALETTES, type FireworkId } from './config';
import type { FieldTarget } from './logic';

/** Fuse-tip coordinates inside each artwork's 200 × 300 viewBox. */
export const FUSE_LAYOUT: Record<FireworkId, { x: number; y: number }> = {
  small: { x: 112, y: 104 },
  medium: { x: 104, y: 100 },
  large: { x: 118, y: 92 },
  roman: { x: 126, y: 84 },
  giant: { x: 112, y: 64 },
};

function hexToRgbTriplet(hex: string): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

/**
 * One firework in the sky (200 × 300 SVG) plus its fuse target. Every spawned
 * target carries its own colourway, size, facing and tilt; gradient ids are
 * unique per instance so several identical categories can share the field.
 */
export function FireworkArt({
  target,
  fuseRef,
  aimed = false,
  compact = false,
}: {
  target: FieldTarget;
  fuseRef: Ref<HTMLDivElement>;
  aimed?: boolean;
  compact?: boolean;
}) {
  const id = target.firework;
  const variant = target.variant;
  const palette = PALETTES[variant.palette] ?? PALETTES[0]!;
  const [c1, c2, c3] = palette.colors;
  const rawId = useId();
  const uid = `fw${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const fuseX = variant.flip ? 200 - FUSE_LAYOUT[id].x : FUSE_LAYOUT[id].x;
  const style = {
    '--mom-c1': c1,
    '--mom-c2': c2,
    '--mom-c3': c3,
    '--mom-aura': hexToRgbTriplet(c1),
    '--mom-scale': String(variant.scale),
    // Keeps the fuse ring at a constant, finger-friendly size no matter how
    // large or small this firework instance is scaled.
    '--mom-fuse-inv': String(Math.round((1 / variant.scale) * 1000) / 1000),
    '--mom-tilt': `${variant.tilt}deg`,
    '--mom-flip': variant.flip ? '-1' : '1',
  } as CSSProperties;

  return (
    <div
      className={`mom-firework mom-firework--${id}${aimed ? ' is-aimed' : ''}${compact ? ' is-compact' : ''}`}
      style={style}
      data-target-id={target.id}
      data-firework={id}
      data-palette={variant.palette}
      data-shape={variant.shape}
    >
      <div className="mom-firework__inner">
        <span className="mom-firework__aura" aria-hidden="true" />
        <div className="mom-firework__art" aria-hidden="true">
          {id === 'small' && <SmallArt uid={uid} />}
          {id === 'medium' && <MediumArt uid={uid} />}
          {id === 'large' && <LargeArt uid={uid} />}
          {id === 'roman' && <RomanArt uid={uid} />}
          {id === 'giant' && <GiantArt uid={uid} />}
        </div>

        <div
          ref={fuseRef}
          className="mom-fuse"
          style={{ left: `${(fuseX / 200) * 100}%`, top: `${(FUSE_LAYOUT[id].y / 300) * 100}%` }}
          aria-hidden="true"
        >
          <span className="mom-fuse__pulse" />
          <svg viewBox="0 0 88 88" className="mom-fuse__ring">
            <circle cx="44" cy="44" r="34" className="mom-fuse__track" />
            <circle cx="44" cy="44" r="34" pathLength={100} className="mom-fuse__fill" />
          </svg>
          <span className="mom-fuse__dot" />
          {!compact && <span className="mom-fuse__label">Fuse</span>}
        </div>
      </div>
    </div>
  );
}

function SmallArt({ uid }: { uid: string }) {
  return (
    <svg viewBox="0 0 200 300" className="mom-firework__svg">
      <defs>
        <linearGradient id={`${uid}-body`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#7d0c22" />
          <stop offset="0.42" stopColor="var(--mom-c1, #ff4d5a)" />
          <stop offset="0.7" stopColor="var(--mom-c3, #ff7a6b)" />
          <stop offset="1" stopColor="#7a0a20" />
        </linearGradient>
        <linearGradient id={`${uid}-gold`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff0be" />
          <stop offset="0.5" stopColor="#ffd24a" />
          <stop offset="1" stopColor="#c98a1a" />
        </linearGradient>
      </defs>
      <ellipse cx="100" cy="268" rx="62" ry="11" fill="var(--mom-c1, #ffd24a)" opacity="0.2" />
      <ellipse cx="100" cy="268" rx="42" ry="7" fill="#04030c" opacity="0.55" />
      <rect x="76" y="150" width="48" height="106" rx="11" fill={`url(#${uid}-body)`} stroke="#ffd98a" strokeOpacity="0.55" strokeWidth="1.4" />
      <rect x="76" y="161" width="48" height="11" fill={`url(#${uid}-gold)`} />
      <rect x="76" y="234" width="48" height="11" fill={`url(#${uid}-gold)`} />
      <ellipse cx="100" cy="150" rx="24" ry="8" fill={`url(#${uid}-gold)`} />
      <ellipse cx="100" cy="150" rx="13" ry="4" fill="#7a0a20" opacity="0.6" />
      <path d="M100 173 113 198 100 224 87 198Z" fill="var(--mom-c2, #ffd24a)" opacity="0.95" />
      <path d="m100 184 4.5 9 9.8 1.2-7.2 6.8 1.8 9.7-8.9-4.9-8.9 4.9 1.8-9.7-7.2-6.8 9.8-1.2Z" fill="#4a0814" />
      <path d="M85 170c0 22 0 52 0 76" stroke="#fff" strokeOpacity="0.22" strokeWidth="3" strokeLinecap="round" />
      <path d="M100 150c2-18 8-30 12-46" fill="none" stroke="#f6ddb0" strokeWidth="4.4" strokeLinecap="round" />
      <path d="M100 150c2-18 8-30 12-46" fill="none" stroke="#7a4a1c" strokeWidth="1.4" strokeLinecap="round" strokeDasharray="3 5" />
    </svg>
  );
}

function MediumArt({ uid }: { uid: string }) {
  return (
    <svg viewBox="0 0 200 300" className="mom-firework__svg">
      <defs>
        <linearGradient id={`${uid}-a`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#700c3c" />
          <stop offset="0.45" stopColor="var(--mom-c1, #ff5fa2)" />
          <stop offset="0.72" stopColor="var(--mom-c3, #ff9bc2)" />
          <stop offset="1" stopColor="#600a34" />
        </linearGradient>
        <linearGradient id={`${uid}-b`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#6e1014" />
          <stop offset="0.45" stopColor="var(--mom-c2, #ff6b45)" />
          <stop offset="0.72" stopColor="var(--mom-c3, #ffb07a)" />
          <stop offset="1" stopColor="#5e0d12" />
        </linearGradient>
        <linearGradient id={`${uid}-accent`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f2feff" />
          <stop offset="0.5" stopColor="var(--mom-c2, #27e1ff)" />
          <stop offset="1" stopColor="#0c5f86" />
        </linearGradient>
        <linearGradient id={`${uid}-gold`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff0be" />
          <stop offset="0.5" stopColor="#ffd24a" />
          <stop offset="1" stopColor="#c98a1a" />
        </linearGradient>
      </defs>
      <ellipse cx="100" cy="268" rx="78" ry="12" fill="var(--mom-c2, #27e1ff)" opacity="0.16" />
      <ellipse cx="100" cy="268" rx="58" ry="8" fill="#04030c" opacity="0.55" />
      {/* left canister */}
      <rect x="56" y="158" width="38" height="100" rx="9" fill={`url(#${uid}-a)`} stroke="#ffd98a" strokeOpacity="0.5" strokeWidth="1.3" />
      <rect x="56" y="170" width="38" height="9" fill={`url(#${uid}-accent)`} />
      <rect x="56" y="238" width="38" height="9" fill={`url(#${uid}-accent)`} />
      <ellipse cx="75" cy="158" rx="19" ry="6.5" fill={`url(#${uid}-gold)`} />
      {/* right canister */}
      <rect x="106" y="142" width="38" height="116" rx="9" fill={`url(#${uid}-b)`} stroke="#ffd98a" strokeOpacity="0.5" strokeWidth="1.3" />
      <rect x="106" y="154" width="38" height="9" fill={`url(#${uid}-gold)`} />
      <rect x="106" y="240" width="38" height="9" fill={`url(#${uid}-gold)`} />
      <ellipse cx="125" cy="142" rx="19" ry="6.5" fill={`url(#${uid}-accent)`} />
      <path d="m125 182 5.4 11 12.1 1.6-8.8 8.4 2.2 12-10.9-6-10.9 6 2.2-12-8.8-8.4 12.1-1.6Z" fill="var(--mom-c3, #fff6df)" opacity="0.94" />
      <circle cx="75" cy="207" r="8.5" fill="none" stroke="var(--mom-c3, #fff6df)" strokeWidth="2" opacity="0.8" />
      <circle cx="75" cy="207" r="3" fill="var(--mom-c3, #fff6df)" opacity="0.9" />
      {/* binding + fuse */}
      <path d="M94 196h12" stroke="#ffd24a" strokeWidth="4" strokeLinecap="round" />
      <path d="M88 158c4-22 10-38 16-58" fill="none" stroke="#f6ddb0" strokeWidth="4.4" strokeLinecap="round" />
      <path d="M88 158c4-22 10-38 16-58" fill="none" stroke="#7a4a1c" strokeWidth="1.4" strokeLinecap="round" strokeDasharray="3 5" />
    </svg>
  );
}

function LargeArt({ uid }: { uid: string }) {
  return (
    <svg viewBox="0 0 200 300" className="mom-firework__svg">
      <defs>
        <radialGradient id={`${uid}-body`} cx="0.36" cy="0.3" r="0.82">
          <stop offset="0" stopColor="#fffbe8" />
          <stop offset="0.3" stopColor="var(--mom-c1, #ffb32e)" />
          <stop offset="0.62" stopColor="var(--mom-c2, #e2332f)" />
          <stop offset="1" stopColor="#4a0818" />
        </radialGradient>
        <linearGradient id={`${uid}-gold`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff2c4" />
          <stop offset="0.5" stopColor="#ffd24a" />
          <stop offset="1" stopColor="#b97a12" />
        </linearGradient>
      </defs>
      <ellipse cx="100" cy="272" rx="82" ry="13" fill="var(--mom-c1, #ffd24a)" opacity="0.22" />
      <ellipse cx="100" cy="272" rx="55" ry="8" fill="#04030c" opacity="0.55" />
      <circle cx="100" cy="206" r="62" fill={`url(#${uid}-body)`} stroke="#ffd98a" strokeOpacity="0.55" strokeWidth="1.6" />
      {/* gold sunburst petals */}
      <g fill="var(--mom-c3, #ffe9a6)" opacity="0.94">
        <path d="M100 162c6 18 6 28 0 44-6-16-6-26 0-44Z" />
        <path d="M100 250c-6-18-6-28 0-44 6 16 6 26 0 44Z" />
        <path d="M58 206c18-6 28-6 44 0-16 6-26 6-44 0Z" />
        <path d="M142 206c-18 6-28 6-44 0 16-6 26-6 44 0Z" />
        <path d="M71 177c16 8 23 14 29 29-13-10-20-17-29-29Z" />
        <path d="M129 235c-16-8-23-14-29-29 13 10 20 17 29 29Z" />
        <path d="M129 177c-16 8-23 14-29 29 13-10 20-17 29-29Z" />
        <path d="M71 235c16-8 23-14 29-29-13 10-20 17-29 29Z" />
      </g>
      <circle cx="100" cy="206" r="12" fill="#fffdf4" opacity="0.94" />
      <circle cx="100" cy="206" r="5" fill="var(--mom-c1, #e2332f)" />
      <path d="M67 170c8-16 20-26 36-30" fill="none" stroke="#fff" strokeOpacity="0.3" strokeWidth="5" strokeLinecap="round" />
      {/* neck + cap */}
      <rect x="85" y="124" width="30" height="26" rx="7" fill={`url(#${uid}-gold)`} />
      <ellipse cx="100" cy="124" rx="17" ry="6" fill="#fff2c4" />
      <ellipse cx="100" cy="124" rx="9" ry="3.2" fill="#a56610" opacity="0.65" />
      <path d="M100 124c2-14 10-24 18-32" fill="none" stroke="#f6ddb0" strokeWidth="4.8" strokeLinecap="round" />
      <path d="M100 124c2-14 10-24 18-32" fill="none" stroke="#7a4a1c" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="3 5" />
      <g fill="var(--mom-c3, #ffe7a6)">
        <circle cx="54" cy="128" r="2.2" opacity="0.75" />
        <circle cx="150" cy="150" r="1.8" opacity="0.6" />
        <circle cx="154" cy="112" r="2.4" opacity="0.8" />
      </g>
    </svg>
  );
}

function RomanArt({ uid }: { uid: string }) {
  return (
    <svg viewBox="0 0 200 300" className="mom-firework__svg">
      <defs>
        <linearGradient id={`${uid}-body`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#24104f" />
          <stop offset="0.4" stopColor="var(--mom-c1, #9b5cff)" />
          <stop offset="0.68" stopColor="var(--mom-c3, #ff7ae0)" />
          <stop offset="1" stopColor="#200c46" />
        </linearGradient>
        <linearGradient id={`${uid}-gold`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff2c4" />
          <stop offset="0.5" stopColor="#ffd24a" />
          <stop offset="1" stopColor="#b97a12" />
        </linearGradient>
        <linearGradient id={`${uid}-accent`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f0feff" />
          <stop offset="0.5" stopColor="var(--mom-c2, #27e1ff)" />
          <stop offset="1" stopColor="#0c5f86" />
        </linearGradient>
      </defs>
      <ellipse cx="100" cy="274" rx="84" ry="13" fill="var(--mom-c1, #9b5cff)" opacity="0.2" />
      <ellipse cx="100" cy="274" rx="52" ry="8" fill="#04030c" opacity="0.55" />
      {/* stand */}
      <path d="M86 258 62 284M114 258l24 26M74 274h52" fill="none" stroke="#c9953a" strokeWidth="6" strokeLinecap="round" />
      {/* tube */}
      <rect x="83" y="116" width="34" height="148" rx="9" fill={`url(#${uid}-body)`} stroke="#ffd98a" strokeOpacity="0.55" strokeWidth="1.5" />
      <path d="M83 152h34M83 188h34M83 224h34" stroke={`url(#${uid}-gold)`} strokeWidth="8" />
      <path d="M83 143h34M83 197h34M83 233h34" stroke={`url(#${uid}-accent)`} strokeWidth="3.4" opacity="0.9" />
      <rect x="87" y="158" width="4.5" height="88" rx="2.2" fill="#fff" opacity="0.28" />
      {/* cone */}
      <path d="M80 118 100 82l20 36Z" fill={`url(#${uid}-gold)`} stroke="#fff3cf" strokeOpacity="0.6" strokeWidth="1.3" />
      <path d="M100 88v28" stroke="#fff" strokeOpacity="0.35" strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="100" cy="118" rx="18" ry="5.5" fill="#ffd24a" />
      <path d="M106 112c4-10 10-20 20-28" fill="none" stroke="#f6ddb0" strokeWidth="4.6" strokeLinecap="round" />
      <path d="M106 112c4-10 10-20 20-28" fill="none" stroke="#7a4a1c" strokeWidth="1.4" strokeLinecap="round" strokeDasharray="3 5" />
      {/* little comets waiting to launch */}
      <g fill={`url(#${uid}-accent)`}>
        <circle cx="54" cy="150" r="3" opacity="0.9" />
        <circle cx="148" cy="128" r="2.4" opacity="0.75" />
        <circle cx="42" cy="196" r="2.2" opacity="0.65" />
        <circle cx="160" cy="182" r="3" opacity="0.85" />
      </g>
    </svg>
  );
}

function GiantArt({ uid }: { uid: string }) {
  return (
    <svg viewBox="0 0 200 300" className="mom-firework__svg">
      <defs>
        <linearGradient id={`${uid}-body`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5c0a1a" />
          <stop offset="0.4" stopColor="var(--mom-c1, #ff4d5a)" />
          <stop offset="0.66" stopColor="var(--mom-c3, #ff9a6a)" />
          <stop offset="1" stopColor="#520816" />
        </linearGradient>
        <linearGradient id={`${uid}-side`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#4f0a18" />
          <stop offset="0.45" stopColor="var(--mom-c2, #ff4d5a)" />
          <stop offset="0.7" stopColor="var(--mom-c3, #ff9a6a)" />
          <stop offset="1" stopColor="#460814" />
        </linearGradient>
        <linearGradient id={`${uid}-gold`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff4cf" />
          <stop offset="0.45" stopColor="#ffd24a" />
          <stop offset="1" stopColor="#b5730c" />
        </linearGradient>
        <radialGradient id={`${uid}-star`} cx="0.4" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#fffbe9" />
          <stop offset="0.5" stopColor="var(--mom-c2, #ffd24a)" />
          <stop offset="1" stopColor="var(--mom-c1, #ff7a3d)" />
        </radialGradient>
      </defs>
      <ellipse cx="100" cy="276" rx="96" ry="14" fill="var(--mom-c1, #ffd24a)" opacity="0.24" />
      <ellipse cx="100" cy="276" rx="66" ry="9" fill="#04030c" opacity="0.55" />

      {/* side fountains */}
      <rect x="42" y="196" width="28" height="70" rx="8" fill={`url(#${uid}-side)`} stroke="#ffd98a" strokeOpacity="0.5" strokeWidth="1.3" />
      <path d="M42 208h28M42 250h28" stroke={`url(#${uid}-gold)`} strokeWidth="6" />
      <path d="M46 190h20l-4 10H50Z" fill={`url(#${uid}-gold)`} />
      <rect x="130" y="196" width="28" height="70" rx="8" fill={`url(#${uid}-side)`} stroke="#ffd98a" strokeOpacity="0.5" strokeWidth="1.3" />
      <path d="M130 208h28M130 250h28" stroke={`url(#${uid}-gold)`} strokeWidth="6" />
      <path d="M134 190h20l-4 10h-12Z" fill={`url(#${uid}-gold)`} />

      {/* fins */}
      <path d="M84 216 56 262h28Z" fill="#a3152e" stroke="#ffd98a" strokeOpacity="0.5" strokeWidth="1.2" />
      <path d="M116 216l28 46h-28Z" fill="#a3152e" stroke="#ffd98a" strokeOpacity="0.5" strokeWidth="1.2" />
      {/* body */}
      <rect x="82" y="126" width="36" height="142" rx="9" fill={`url(#${uid}-body)`} stroke="#ffd98a" strokeOpacity="0.6" strokeWidth="1.5" />
      <path d="M82 152h36M82 242h36" stroke={`url(#${uid}-gold)`} strokeWidth="8" />
      <path d="M82 168h36" stroke="var(--mom-c2, #27e1ff)" strokeWidth="3" opacity="0.9" />
      <rect x="87" y="174" width="5" height="62" rx="2.5" fill="#fff" opacity="0.26" />
      {/* nose cone */}
      <path d="M80 128 100 78l20 50Z" fill={`url(#${uid}-gold)`} stroke="#fff3cf" strokeOpacity="0.65" strokeWidth="1.4" />
      <path d="M100 86v38" stroke="#fff" strokeOpacity="0.4" strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="100" cy="128" rx="19" ry="5.5" fill="#ffd24a" />
      {/* star emblem */}
      <circle cx="100" cy="204" r="17" fill="#1a0a2d" stroke="#ffd24a" strokeWidth="2" />
      <path d="m100 190 4 8.4 9.2 1.2-6.7 6.4 1.7 9.1-8.2-4.5-8.2 4.5 1.7-9.1-6.7-6.4 9.2-1.2Z" fill={`url(#${uid}-star)`} />
      {/* fuse */}
      <path d="M100 80c3-8 7-12 12-16" fill="none" stroke="#f6ddb0" strokeWidth="5" strokeLinecap="round" />
      <path d="M100 80c3-8 7-12 12-16" fill="none" stroke="#7a4a1c" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="3 5" />
      {/* sparkles */}
      <g fill="var(--mom-c3, #fff3cf)">
        <circle cx="30" cy="140" r="2.4" opacity="0.8" />
        <circle cx="172" cy="118" r="2.8" opacity="0.85" />
        <circle cx="166" cy="164" r="1.8" opacity="0.6" />
        <circle cx="26" cy="196" r="1.9" opacity="0.6" />
        <path d="m48 96 1.6 4.6 4.6 1.6-4.6 1.6-1.6 4.6-1.6-4.6-4.6-1.6 4.6-1.6Z" opacity="0.8" />
        <path d="m158 72 1.3 3.8 3.8 1.3-3.8 1.3-1.3 3.8-1.3-3.8-3.8-1.3 3.8-1.3Z" opacity="0.75" />
      </g>
    </svg>
  );
}

/** Compact silhouette used on legend cards, menus and the how-to screen. */
export function FireworkGlyph({ id, className }: { id: FireworkId; className?: string }) {
  const common = { viewBox: '0 0 32 32', className, 'aria-hidden': true } as const;
  if (id === 'small') {
    return (
      <svg {...common}>
        <rect x="11" y="9" width="10" height="19" rx="3" fill="#ff4d5a" />
        <rect x="11" y="12" width="10" height="2.2" fill="#ffd24a" />
        <rect x="11" y="22.5" width="10" height="2.2" fill="#ffd24a" />
        <path d="M16 9c1-3 3-4 5-6" stroke="#f6ddb0" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        <circle cx="21.5" cy="2.5" r="1.6" fill="#ffe27a" />
      </svg>
    );
  }
  if (id === 'medium') {
    return (
      <svg {...common}>
        <rect x="7" y="12" width="8" height="16" rx="2.4" fill="#ff5fa2" />
        <rect x="17" y="9" width="8" height="19" rx="2.4" fill="#ff7a45" />
        <rect x="7" y="16" width="8" height="1.9" fill="#27e1ff" />
        <rect x="17" y="13" width="8" height="1.9" fill="#ffd24a" />
        <path d="M15 11c1-3 3-5 5-7" stroke="#f6ddb0" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        <circle cx="20.5" cy="3.5" r="1.6" fill="#ffe27a" />
      </svg>
    );
  }
  if (id === 'large') {
    return (
      <svg {...common}>
        <circle cx="16" cy="19" r="10.5" fill="#ff9f2e" />
        <path d="M16 12c1.6 4.5 1.6 9.5 0 14-1.6-4.5-1.6-9.5 0-14ZM9 19c4.5-1.6 9.5-1.6 14 0-4.5 1.6-9.5 1.6-14 0Z" fill="#fff1c2" />
        <circle cx="16" cy="19" r="2.2" fill="#fffbe9" />
        <rect x="13.5" y="6.5" width="5" height="4" rx="1.4" fill="#ffd24a" />
        <path d="M16 6.5c.8-2 2-3 3.5-4.2" stroke="#f6ddb0" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        <circle cx="20" cy="2" r="1.6" fill="#ffe27a" />
      </svg>
    );
  }
  if (id === 'roman') {
    return (
      <svg {...common}>
        <path d="M12 28 8 31M20 28l4 3" stroke="#c9953a" strokeWidth="1.8" strokeLinecap="round" />
        <rect x="12" y="9" width="8" height="20" rx="2.4" fill="#9b5cff" />
        <path d="M12 14h8M12 21h8" stroke="#ffd24a" strokeWidth="2" />
        <path d="M11 9.5 16 3l5 6.5Z" fill="#ffd24a" />
        <circle cx="9" cy="9" r="1.2" fill="#27e1ff" />
        <circle cx="23" cy="7" r="1.2" fill="#27e1ff" />
        <path d="M18 8c1-2 2.5-3.2 4.5-4" stroke="#f6ddb0" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        <circle cx="23.5" cy="3.5" r="1.6" fill="#ffe27a" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M9 20 5 27h4Z" fill="#c81d3e" />
      <path d="M23 20l4 7h-4Z" fill="#c81d3e" />
      <path d="M8 18h5v9H8zM19 18h5v9h-5z" fill="#ff5a5a" />
      <rect x="13" y="11" width="6" height="16" rx="2" fill="#ff4d5a" />
      <path d="M13 13h6M13 23h6" stroke="#ffd24a" strokeWidth="1.8" />
      <path d="M12 11.5 16 3l4 8.5Z" fill="#ffd24a" />
      <circle cx="16" cy="18.5" r="2" fill="#fff2c4" />
      <path d="M16 3.5c.6-1 1.3-1.8 2.5-2.4" stroke="#f6ddb0" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <circle cx="19.3" cy="0.9" r="1.4" fill="#ffe27a" />
    </svg>
  );
}

/** Decorative matchbox illustration used inside the strike button. */
export function MatchboxArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 72" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="mom-mbox" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8a3c1b" />
          <stop offset="0.5" stopColor="#5c2210" />
          <stop offset="1" stopColor="#3a1309" />
        </linearGradient>
        <linearGradient id="mom-mgold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff1c0" />
          <stop offset="0.5" stopColor="#ffd24a" />
          <stop offset="1" stopColor="#b77a14" />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="66" rx="46" ry="5" fill="#000" opacity="0.45" />
      <rect x="10" y="16" width="100" height="46" rx="7" fill="url(#mom-mbox)" stroke="url(#mom-mgold)" strokeWidth="2.4" />
      <rect x="18" y="23" width="84" height="32" rx="4" fill="#2a0d07" opacity="0.55" stroke="#ffd24a" strokeOpacity="0.4" strokeWidth="1" />
      <rect x="26" y="33" width="30" height="3.2" rx="1.6" fill="#ffd24a" />
      <rect x="26" y="40" width="42" height="2.4" rx="1.2" fill="#ffe7b0" opacity="0.65" />
      <rect x="26" y="46" width="22" height="2.4" rx="1.2" fill="#ff9d6a" opacity="0.8" />
      <circle cx="88" cy="39" r="11" fill="none" stroke="url(#mom-mgold)" strokeWidth="2.2" />
      <path d="M88 31.5c.9 3.6 4.6 5.2 4.6 9.2a4.7 4.7 0 0 1-9.4 0c0-2 1-3.3 2.2-4.2.2 1.2.8 1.8 1.5 2.1-.3-2.6 0-5 1.1-7.1Z" fill="url(#mom-mgold)" />
      {/* matches peeking from the box */}
      <path d="M60 16 92 3" stroke="#f0d191" strokeWidth="4" strokeLinecap="round" />
      <path d="M60 16 92 3" stroke="#8a5a24" strokeWidth="1.2" strokeDasharray="2 4" />
      <circle cx="93.4" cy="2.4" r="4.6" fill="#c81d3e" />
      <circle cx="92.4" cy="1.4" r="1.7" fill="#ff8a6a" opacity="0.8" />
      <path d="M70 13 100 16" stroke="#f0d191" strokeWidth="3.6" strokeLinecap="round" />
      <circle cx="101.5" cy="16.2" r="4" fill="#a1122b" />
    </svg>
  );
}

/** Decorative burning match illustration for the how-to screen. */
export function MatchStickArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 44 118" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="mom-stick" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#e8bf7a" />
          <stop offset="0.55" stopColor="#ffe6b0" />
          <stop offset="1" stopColor="#b57c2e" />
        </linearGradient>
        <radialGradient id="mom-flame-o" cx="0.5" cy="0.72" r="0.72">
          <stop offset="0" stopColor="#fff7d6" />
          <stop offset="0.4" stopColor="#ffd24a" />
          <stop offset="0.8" stopColor="#ff7a1a" />
          <stop offset="1" stopColor="#ff3b1a" stopOpacity="0.1" />
        </radialGradient>
      </defs>
      <path d="M31 106 22 44" stroke="url(#mom-stick)" strokeWidth="6.4" strokeLinecap="round" />
      <path d="M31 106 22 44" stroke="#7a4a1c" strokeWidth="1.2" strokeOpacity="0.5" strokeLinecap="round" />
      <ellipse cx="21.5" cy="41" rx="5.2" ry="6.8" fill="#7a1c12" />
      <ellipse cx="21" cy="38.5" rx="3.6" ry="5.6" fill="#b3221a" />
      <g className="mom-match-flame">
        <path
          d="M21 42c-8.5-4-10.5-12.5-7-21.5 1.2 4 3 6 5.6 7.2-1-7.2 1.6-13 6-18.7 1 8.8 8.6 12.2 8.6 22.4C34.2 39.4 28 43.5 21 42Z"
          fill="url(#mom-flame-o)"
        />
        <path
          d="M21.4 40c-4.2-2.2-5-6.6-2.7-11 1.4 2.6 5.6 4.7 5.6 9 0 1.7-1.3 2.6-2.9 2Z"
          fill="#fffbe6"
          opacity="0.95"
        />
      </g>
      <circle cx="21.5" cy="40.5" r="2" fill="#ffe27a" />
    </svg>
  );
}
