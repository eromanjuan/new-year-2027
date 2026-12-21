/**
 * Tiny mutable channels shared between the DOM, the R3F scene and the
 * fireworks engine. Kept outside React so per-frame updates never re-render.
 */

/** Normalised pointer position (-1 … 1) used for parallax. */
export const pointer = { x: 0, y: 0 };

if (typeof window !== 'undefined') {
  window.addEventListener(
    'pointermove',
    (e) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    },
    { passive: true },
  );
  window.addEventListener(
    'pointerleave',
    () => {
      pointer.x = 0;
      pointer.y = 0;
    },
    { passive: true },
  );
}

/**
 * Layout metrics measured from the DOM hero so the 3D "2027" lines up
 * exactly with its reserved slot at every breakpoint.
 */
export const layout = {
  yearY: 0.52, // fraction from top of viewport → centre of the 3D year
  yearWidth: 0.8, // fraction of viewport width the 3D year should span
  heroVisible: true,
};

/** Marks the moment a 3D object consumed a pointerdown, so the sky-click
 * firework launcher can ignore it. */
let last3DHit = 0;
export function mark3DHit() {
  last3DHit = performance.now();
}
export function was3DHit() {
  return performance.now() - last3DHit < 260;
}
