import type { CSSProperties } from 'react';

interface Props {
  text: string;
  tone?: 'gold' | 'silver';
  className?: string;
  /** base delay in ms before the first letter rises */
  delay?: number;
  /** delay between letters in ms */
  stagger?: number;
}

/**
 * Faux-3D metallic display title: a dark extruded back layer with stacked
 * bronze depth, overlapped by per-letter metallic gradient faces that rise in
 * sequence (and lazily shift their reflections).
 */
export function GoldTitle3D({ text, tone = 'gold', className = '', delay = 0, stagger = 42 }: Props) {
  const chars = Array.from(text);
  const faceClass = tone === 'silver' ? 'ch ch--silver' : 'ch';
  return (
    <span
      className={`title-3d title-3d--${tone} select-none ${className}`}
      style={{ '--d': `${delay}ms`, '--stagger': `${stagger}ms` } as CSSProperties}
      aria-hidden="true"
    >
      <span className={`title-3d__back ${tone === 'silver' ? 'title-3d__back--silver' : ''}`}>{text}</span>
      <span className="title-3d__front">
        {chars.map((ch, i) =>
          ch === ' ' ? (
            <span key={i} className="ch ch--space" style={{ '--i': i } as CSSProperties}>
              &nbsp;
            </span>
          ) : (
            <span key={i} className={faceClass} style={{ '--i': i } as CSSProperties}>
              {ch}
            </span>
          ),
        )}
      </span>
    </span>
  );
}
