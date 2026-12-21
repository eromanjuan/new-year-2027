interface Props {
  className?: string;
  width?: string;
}

/** Ornamental gold divider: thin fading lines flanking a four-point star. */
export function GoldDivider({ className = '', width = 'min(340px, 70vw)' }: Props) {
  return (
    <div className={`flex items-center justify-center gap-3 ${className}`} style={{ width }} aria-hidden="true">
      <span className="h-px flex-1 bg-gradient-to-r from-transparent via-[#ffd77a]/70 to-[#ffd77a]" />
      <svg width="14" height="14" viewBox="0 0 14 14" className="shrink-0 text-[#ffe4a0]" fill="currentColor">
        <path d="M7 0c.45 4.1 2.45 6.1 6.6 6.55v.9C9.45 7.9 7.45 9.9 7 14c-.45-4.1-2.45-6.1-6.6-6.55v-.9C4.55 6.1 6.55 4.1 7 0Z" />
      </svg>
      <span className="h-1.5 w-1.5 rotate-45 border border-[#ffe0a0]/80 bg-[#ffd24a]/40" />
      <svg width="14" height="14" viewBox="0 0 14 14" className="shrink-0 text-[#ffe4a0]" fill="currentColor">
        <path d="M7 0c.45 4.1 2.45 6.1 6.6 6.55v.9C9.45 7.9 7.45 9.9 7 14c-.45-4.1-2.45-6.1-6.6-6.55v-.9C4.55 6.1 6.55 4.1 7 0Z" />
      </svg>
      <span className="h-px flex-1 bg-gradient-to-l from-transparent via-[#ffd77a]/70 to-[#ffd77a]" />
    </div>
  );
}
