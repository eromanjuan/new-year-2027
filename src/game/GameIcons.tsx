import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;

const base = (props: P) => ({
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  ...props,
});

export const IconGamepad = (p: P) => (
  <svg {...base(p)}>
    <path d="M7.2 8.2h9.6a4 4 0 0 1 3.9 3.1l1 4.6a2.6 2.6 0 0 1-4.6 2.2l-1.4-1.9H8.3l-1.4 1.9A2.6 2.6 0 0 1 2.3 16l1-4.6a4 4 0 0 1 3.9-3.2Z" />
    <path d="M7.5 11.2v2.6" />
    <path d="M6.2 12.5h2.6" />
    <circle cx="15.6" cy="11.9" r="0.9" fill="currentColor" stroke="none" />
    <circle cx="17.9" cy="13.7" r="0.9" fill="currentColor" stroke="none" />
  </svg>
);

export const IconClock = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.4V12l3.1 1.9" />
  </svg>
);

export const IconPause = (p: P) => (
  <svg {...base(p)}>
    <rect x="6.5" y="5" width="3.6" height="14" rx="1.2" />
    <rect x="13.9" y="5" width="3.6" height="14" rx="1.2" />
  </svg>
);

export const IconPlay = (p: P) => (
  <svg {...base(p)}>
    <path d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l11-6.8a.8.8 0 0 0 0-1.4l-11-6.8A.8.8 0 0 0 8 5.2Z" />
  </svg>
);

export const IconFlame = (p: P) => (
  <svg {...base(p)}>
    <path d="M12.2 3.2c.5 3.1 4.6 4.6 4.6 9.3a4.8 4.8 0 0 1-9.6 0c0-2 .9-3.2 2-4.2.2 1.3.8 2 1.6 2.4-.3-2.6.1-5.2 1.4-7.5Z" />
    <path d="M12 20.6c-1.4-.3-2.3-1.3-2.3-2.6 0-1.3 1.1-2.1 2.3-3.6 1.2 1.5 2.3 2.3 2.3 3.6 0 1.3-.9 2.3-2.3 2.6Z" />
  </svg>
);

export const IconWind = (p: P) => (
  <svg {...base(p)}>
    <path d="M3 8.5h10.2a2.6 2.6 0 1 0-2.5-3.3" />
    <path d="M3 12.5h15.6a2.8 2.8 0 1 1-2.7 3.5" />
    <path d="M3 16.5h7.2a2.3 2.3 0 1 1-2.2 2.9" />
  </svg>
);

export const IconMatch = (p: P) => (
  <svg {...base(p)}>
    <path d="M15.8 3.4c1.3.4 2.4 1.4 2.8 2.8" />
    <path d="M17.2 4.8 6.4 19.6" />
    <path d="M15.7 3.5c1 .9 1.2 2.4.3 3.5-.8.9-2.2 1-3.2.2" />
    <path d="m4.2 18.6 2.9 2.9" />
  </svg>
);

export const IconTrophy = (p: P) => (
  <svg {...base(p)}>
    <path d="M8 4.5h8v5a4 4 0 0 1-8 0v-5Z" />
    <path d="M8 6H4.8v1.6A3.2 3.2 0 0 0 8 10.8" />
    <path d="M16 6h3.2v1.6a3.2 3.2 0 0 1-3.2 3.2" />
    <path d="M12 13.5v3.2" />
    <path d="M8.4 19.8h7.2" />
    <path d="M9.6 17h4.8v2.8H9.6z" />
  </svg>
);

export const IconLock = (p: P) => (
  <svg {...base(p)}>
    <rect x="5.2" y="10.6" width="13.6" height="9.6" rx="2.2" />
    <path d="M8.2 10.6V7.8a3.8 3.8 0 0 1 7.6 0v2.8" />
    <circle cx="12" cy="15.2" r="1.2" fill="currentColor" stroke="none" />
  </svg>
);

export const IconArrowLeft = (p: P) => (
  <svg {...base(p)}>
    <path d="M19 12H5" />
    <path d="m11 6-6 6 6 6" />
  </svg>
);

export const IconRestart = (p: P) => (
  <svg {...base(p)}>
    <path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5" />
    <path d="M4 4.5v4.2h4.2" />
  </svg>
);

export const IconHome = (p: P) => (
  <svg {...base(p)}>
    <path d="m4 11 8-7 8 7" />
    <path d="M6 9.6V20h12V9.6" />
    <path d="M10 20v-5.2h4V20" />
  </svg>
);

export const IconHelp = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="8.6" />
    <path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.2c-.8.5-1.2 1-1.2 1.9" />
    <circle cx="12" cy="16.8" r="0.9" fill="currentColor" stroke="none" />
  </svg>
);

export const IconClose = (p: P) => (
  <svg {...base(p)}>
    <path d="m6 6 12 12" />
    <path d="M18 6 6 18" />
  </svg>
);

export const IconBolt = (p: P) => (
  <svg {...base(p)}>
    <path d="M13.2 2.8 5 13.4h5.2l-.6 7.8L18 10.6h-5.2l.4-7.8Z" />
  </svg>
);

export const IconInfo = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="8.6" />
    <path d="M12 11v5.2" />
    <circle cx="12" cy="7.8" r="0.9" fill="currentColor" stroke="none" />
  </svg>
);
