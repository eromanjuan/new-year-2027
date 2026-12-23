import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;

const base = (props: P) => ({
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  ...props,
});

export const IconSparkle = (p: P) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...p}>
    <path d="M12 1.8c.72 5.2 2.3 7.63 8.2 8.7.5.09.5.81 0 .9-5.9 1.07-7.48 3.5-8.2 8.7-.03.22-.36.22-.4 0-.72-5.2-2.3-7.63-8.2-8.7-.5-.09-.5-.81 0-.9 5.9-1.07 7.48-3.5 8.2-8.7.03-.22.37-.22.4 0Z" />
  </svg>
);

export const IconSoundOn = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 9.5v5h3.2l4.3 3.4V6.1L7.2 9.5H4Z" />
    <path d="M15.2 9a4.4 4.4 0 0 1 0 6" />
    <path d="M17.8 6.4a8 8 0 0 1 0 11.2" />
  </svg>
);

export const IconSoundOff = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 9.5v5h3.2l4.3 3.4V6.1L7.2 9.5H4Z" />
    <path d="m16 9.5 5 5" />
    <path d="m21 9.5-5 5" />
  </svg>
);

export const IconReplay = (p: P) => (
  <svg {...base(p)}>
    <path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5" />
    <path d="M4 4.5v4.2h4.2" />
  </svg>
);

export const IconLetter = (p: P) => (
  <svg {...base(p)}>
    <rect x="3" y="5.5" width="18" height="13" rx="2.4" />
    <path d="m4 8 8 5.6L20 8" />
  </svg>
);

export const IconShare = (p: P) => (
  <svg {...base(p)}>
    <circle cx="6" cy="12" r="2.4" />
    <circle cx="17.5" cy="5.5" r="2.4" />
    <circle cx="17.5" cy="18.5" r="2.4" />
    <path d="m8.2 10.8 7.2-4.1" />
    <path d="m8.2 13.2 7.2 4.1" />
  </svg>
);

export const IconFullscreen = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 9V4h5" />
    <path d="M20 9V4h-5" />
    <path d="M4 15v5h5" />
    <path d="M20 15v5h-5" />
  </svg>
);

export const IconCollapse = (p: P) => (
  <svg {...base(p)}>
    <path d="M9 4v5H4" />
    <path d="M15 4v5h5" />
    <path d="M9 20v-5H4" />
    <path d="M15 20v-5h5" />
  </svg>
);

export const IconClose = (p: P) => (
  <svg {...base(p)}>
    <path d="m6 6 12 12" />
    <path d="M18 6 6 18" />
  </svg>
);

export const IconCheck = (p: P) => (
  <svg {...base(p)}>
    <path d="m5 12.5 4.3 4.3L19 7" />
  </svg>
);

export const IconArrowDown = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 4.5v14" />
    <path d="m6.5 13 5.5 5.5L17.5 13" />
  </svg>
);

export const IconArrowUpRight = (p: P) => (
  <svg {...base(p)}>
    <path d="M7 17 17 7" />
    <path d="M8.5 7H17v8.5" />
  </svg>
);

export const IconHorn = (p: P) => (
  <svg {...base(p)}>
    <path d="M3 10.4v3.2a1 1 0 0 0 1 1h2.6l7.4 4V5.4l-7.4 4H4a1 1 0 0 0-1 1Z" />
    <path d="M14 8.2h4.2a1.6 1.6 0 0 1 1.6 1.6v4.4a1.6 1.6 0 0 1-1.6 1.6H14" />
    <path d="M7.6 14.6v3.2" />
    <path d="M11 16v3.4" />
    <path d="M21.5 9.5c.9.8 1.4 1.6 1.4 2.5s-.5 1.7-1.4 2.5" />
  </svg>
);

export const IconSparkles = (p: P) => (
  <svg {...base(p)}>
    <path d="M11 3.5c.5 3.6 1.6 5.3 5.6 6-4 0.7-5.1 2.4-5.6 6-.5-3.6-1.6-5.3-5.6-6 4-.7 5.1-2.4 5.6-6Z" />
    <path d="M18.5 14c.24 1.7.78 2.5 2.7 2.85-1.92.35-2.46 1.15-2.7 2.85-.24-1.7-.78-2.5-2.7-2.85 1.92-.35 2.46-1.15 2.7-2.85Z" />
    <path d="M18.5 3.5v3" />
    <path d="M17 5h3" />
  </svg>
);
