# New Year 2027 — An Immersive Fireworks Celebration

A premium, single-page New Year celebration: an elegant midnight landing, a cinematic
countdown, a 2D-canvas fireworks show, a golden 3D **2027** centrepiece, interactive
ornaments and a glassmorphism greeting letter — all self-contained, with every sound
synthesised live in the browser.

## Highlights

- **Act I · Landing** — “GOODBYE 2026, HELLO 2027” in faux-3D metallic type, a glowing
  **✨ LET'S CELEBRATE 2027 ✨** call to action, and a deliberately calm sky (no fireworks
  until you ask for them).
- **Countdown** — a 3-2-1 ring transition with ticks; skippable with the button,
  `Enter`, `Space` or `Esc`.
- **Fireworks show** — a hand-written canvas-2D particle engine with object pooling and
  additive glow: peonies, chrysanthemums, rings, saturn shells, hearts, willows, palms,
  crackles, crossettes, golden rain, a screen-wide finale and synced light flashes.
  Click / tap the night sky to launch your own rockets at any time.
- **Golden 2027** — extruded Cinzel Black typography rendered in real-time WebGL with
  physical gold materials, bevels, a glow rim, halo, light sweep, float, pointer
  parallax and a spin-and-sparkle reaction when clicked.
- **Interactive 3D cast** — rotating golden digits, metallic stars, gold and rose
  balloons, a ribbon, a gift box, a bauble, a glowing orb and drifting confetti. Every
  object floats, reacts to the cursor, pops on click and sets off a mini firework.
- **Greeting letter** — a glassmorphism card with a gold frame, pointer-following sheen,
  gentle tilt, staggered paragraph reveal, falling sparkles and a script sign-off.
  Text lives in `LETTER` (`src/lib/constants.ts`).
- **Controls** — Replay, Letter, Sound, Share (Web Share API with clipboard fallback +
  toast) and Fullscreen, plus keyboard shortcuts.
- **Audio** — music and sound effects are generated with the Web Audio API; nothing
  autoplays before you interact, and the sound button is always visible.
- **Resilience & accessibility** — `prefers-reduced-motion` support, WebGL fallback
  (a DOM golden “2027” + CSS fireworks-free sky), an error boundary around the 3D scene
  that degrades gracefully, labelled buttons with `aria-pressed`, focus-visible rings,
  skip links in the countdown, semantic headings with screen-reader-only titles and a
  `<noscript>` message.

## Tech stack

| Layer | Choice |
| --- | --- |
| Build | Vite 8, TypeScript 7 (strict) |
| UI | React 19, Tailwind CSS v4 (`@tailwindcss/vite`), custom CSS design system |
| Motion | Framer Motion, CSS keyframes |
| 3D | Three.js, `@react-three/fiber`, `@react-three/drei` (procedural `Environment` — no HDR downloads) |
| Fireworks | Custom Canvas 2D particle engine |
| State | Zustand |
| Audio | Web Audio API synthesis (no audio files) |
| Fonts | Self-hosted via `@fontsource` (Cinzel, Cormorant Garamond, Manrope, Great Vibes) |

## Getting started

Requires Node 20+.

```bash
npm install
npm run dev        # start the dev server (http://localhost:5173)
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build
npm run typecheck  # TypeScript only
```

The production build uses `base: './'`, so `dist/` can be hosted from any sub-path or
opened from a static file host.

### Regenerating the 3D typeface

The extruded type uses `opentype.js` to convert the Cinzel Black TTF into the JSON
format `THREE.FontLoader` expects:

```bash
npm run fonts:3d
```

Sources live in `scripts/fonts-src/` and the output is `src/assets/fonts/cinzel-3d.json`.

## How it works

```
Landing ──▶ CTA click ──▶ Countdown (3·2·1) ──▶ showRun++ ──▶ FireworksEngine.startShow()
                                                               │
   show timeline (wall-clock, pauses when the tab is hidden) ──┤
     t = 2.20 s  → revealStage = 1  “HAPPY NEW YEAR!”           │
     t = 3.06 s  → revealStage = 2  golden 2027 (3D / fallback) │
     t = 4.08 s  → revealStage = 3  cast, tagline CTA, dock     │
     t = 10.4 s  → greeting letter opens + scrolls into view    │
     t = 11.4 s  → ambient fireworks until the visitor leaves   │
```

- **Layers** (bottom → top): background → fireworks canvas → fixed R3F canvas →
  flash overlay → HTML content → top bar / control dock → countdown → toast.
- **Shared channels** — `src/lib/interaction.ts` exposes a lightweight mutable
  `pointer` and `layout` record (`yearY`, `yearWidth`, `heroVisible`). `CelebrationHero`
  measures the reserved `.year-anchor` slot and the 3D `HeroYear3D` fits the world-space
  text into that slot every frame, so the WebGL centrepiece tracks scroll and resize.
- **Quality tiers** — `detectTier()` picks particle counts, DPR caps and cast density;
  the fireworks engine also adapts its particle budget from frame-time averages.
- **Audio** — `src/lib/audio.ts` lazily creates the `AudioContext` after the first user
  gesture and schedules a gentle festive pad/pluck score plus SFX (ticks, launches,
  bursts, chimes, sparkles). Sound is armed with the celebration but remembers an
  explicit mute choice.

## Project structure

```
new-year-2027/
├─ index.html                 meta, favicon, <noscript> fallback
├─ public/favicon.svg
├─ scripts/build-3d-font.mjs  TTF → Three.js typeface JSON
└─ src/
   ├─ main.tsx                entry: self-hosted fonts + styles
   ├─ App.tsx                 layers, shortcuts, fullscreen / motion listeners
   ├─ index.css               Tailwind v4 theme + design system
   ├─ assets/fonts/           generated 3D typeface JSON
   ├─ lib/
   │  ├─ actions.ts           replay, fullscreen, share + clipboard fallback
   │  ├─ audio.ts             procedural Web Audio music & SFX
   │  ├─ constants.ts         copy, letter text, site metadata
   │  ├─ device.ts            WebGL detection, tier, reduced motion
   │  ├─ interaction.ts       pointer + hero layout channels, 3D hit flag
   │  ├─ sound.ts             arm / toggle / energy helpers
   │  ├─ store.ts             Zustand experience store
   │  └─ fireworks/           palette, engine singleton, canvas component
   └─ components/
      ├─ Landing · CountdownOverlay · CelebrationHero · LetterSection
      ├─ FireworksCanvas · ControlDock · TopBar · Toast · Background
      ├─ ErrorBoundary · Gold2027Fallback (WebGL off)
      ├─ ui/                  icons, metallic titles, dividers, sparkle fields
      └─ three/               scene, hero “2027”, floating objects, confetti
```

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Enter` / `Space` / `Esc` | Skip the countdown |
| `M` | Toggle music & sound effects |
| `L` | Show / hide the greeting letter (during the celebration) |
| `R` | Replay the show |
| `F` | Toggle fullscreen |

## Accessibility & fallbacks

- Every icon-only control has an `aria-label`; toggles expose `aria-pressed`.
- The countdown is a labelled modal dialog; the toast is an `aria-live="polite"` status.
- Decorative 3D titles are `aria-hidden` with adjacent screen-reader-only headings.
- With `prefers-reduced-motion`, the countdown is shortened, idle fireworks stop, the
  show runs a lighter, flash-free variant and letter tilt/blur effects are disabled.
- Without WebGL (or if the GL context is lost), the 3D layer is removed and a CSS
  metallic “2027” takes its place; fireworks, copy and controls keep working.

## Fonts & licences

- **Cinzel**, **Cormorant Garamond**, **Manrope**, **Great Vibes** — SIL Open Font
  License 1.1, bundled through `@fontsource` (no runtime requests to font CDNs).
- The 3D typeface JSON in `src/assets/fonts/` is derived from Cinzel and inherits its
  OFL licence.
