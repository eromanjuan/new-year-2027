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
- **Play with the sky** — during the celebration, click / tap the night sky to throw a
  random firework at that spot: a firecracker string, sparkler fountain, whirling
  spinner, Roman candle, quick baby rocket or a big rumbling missile. Press and hold
  (mouse or touch) anywhere on the sky to sound a continuous horn — release to stop.
  Buttons, the letter and the 3D ornaments keep their own click reactions.
- **Golden 2027** — extruded Cinzel Black typography rendered in real-time WebGL with
  physical gold materials, bevels, a glow rim, halo, light sweep, float, pointer
  parallax and a spin-and-sparkle reaction when clicked.
- **Interactive 3D cast** — rotating golden digits, metallic stars, gold and rose
  balloons, a ribbon, a gift box, a bauble, a glowing orb and drifting confetti. Every
  object floats, reacts to the cursor, pops on click and sets off a mini firework.
- **Greeting letter** — a glassmorphism card with a gold frame, pointer-following sheen,
  gentle tilt, staggered paragraph reveal, falling sparkles and a script sign-off.
  Text lives in `LETTER` (`src/lib/constants.ts`). The message is signed by its
  author **DevRom**, with a link to his portfolio at
  [devrom.web.app](https://devrom.web.app).
- **MATCH OR MISS mini-game** — a complete, fully playable New Year arcade game
  ("Light It Before the Wind Blows It Out!") opened from the **Play Game** button in the
  top bar or with `G`. A sky of 3–7 random, individually coloured fireworks drifts in:
  strike matches, drag the flame onto any fuse, watch each one burst with an animated
  explosion and respawn as a brand-new firework, battle wind and sudden gusts, chase
  combo bonuses and climb five stages. Details below.
- **Controls** — Replay, Letter, Sound, Share (Web Share API with clipboard fallback +
  toast) and Fullscreen, plus keyboard shortcuts.
- **Audio** — music, sound effects and the press-and-hold horn are generated with the
  Web Audio API; nothing autoplays before you interact, and the sound button is always visible.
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

## MATCH OR MISS — the New Year mini-game

A self-contained arcade game layered over the celebration (a full-screen modal dialog
with isolated `.mom-` styles). The site's audio is muted while it is open and restored
when you leave; the game's own synth soundtrack is completely separate.

**How to play**

1. The sky opens with a random field of **3–7 fireworks at once**. Every firework rolls
   its own style (Stage 1: Small / Medium / Large; Roman Candle joins at Stage 3 — 7
   ignitions; Giant Fireworks at Stage 4 — 12 ignitions), a unique colourway from eight
   palettes, a burst shape, a size between 0.82× and 1.18×, plus its own tilt and facing.
   The strip below the sky is a non-interactive reward legend, not a selector: five
   cards show each type's reward, difficulty bars and (while locked) its unlock stage.
2. Strike a match by clicking / tapping the matchbox (or pressing `Space`). Every strike
   uses exactly **one** matchstick — rapid clicks can never double-charge you.
3. Move the burning match onto **any** firework's fuse (drag, or simply move the mouse /
   finger; keyboard `Space` / `Enter` auto-aims at the sky and `←` / `→` switch which
   firework is aimed at) and hold it there until the ring fills. Let the flame slip off
   and the fuse charge drains.
4. When a fuse completes, that firework bursts and leaves the sky: a CSS-animated
   explosion layer (coloured glow, two expanding rings, conic rays and 14 sparks scaled
   and shaped per target) plays over a palette- and shape-tinted canvas particle burst,
   with a per-type, per-shape, per-palette explosion sound. About 0.46 s later a brand-new
   random firework drifts in, so the sky always holds 3–7 unique colourways again.
5. Beat the wind: Calm (100% burn time), Light Breeze (88%), Medium (74%), Strong (56%).
   From Stage 3, a **Gust incoming!** warning gives you ~1.1 s before a gust hits and
   instantly snuffs out a burning match. A fail never costs more than the match already
   struck — and a failed attempt leaves every firework in the sky untouched.
6. Run out of matches and the round ends immediately. Your best score, best combo,
   total fireworks ignited and total games are saved to `localStorage`.

| Firework | Reward | Points | Fuse | Unlocks |
| --- | --- | --- | --- | --- |
| Small Firecracker | +1 match | 10 | 160 ms | start |
| Medium Firecracker | +2 matches | 25 | 280 ms | start |
| Large Firecracker | +3 matches | 50 | 420 ms | start |
| Roman Candle | +4 matches | 75 | 600 ms | Stage 3 (7 lit) |
| Giant Fireworks | +5 matches | 100 | 800 ms | Stage 4 (12 lit) |

**Combos** — consecutive ignitions pay bonus matches: 3 in a row → +1, 5 → +2, 10 → +5.
Any failed ignition resets the streak. Each firework also has its own explosion shape,
duration (520 / 640 / 820 / 900 / 1150 ms), sound design and fuse length.

**Stages** — 1 Calm Night → 2 The Breeze (3 lit) → 3 Wind Attack (7) → 4 Midnight Rush
(12) → 5 New Year's Eve (18). Wind gets stronger and more frequent, gusts join from
Stage 3, the base match burn time shortens, and the spawn pool grows with each unlock.

**Screens** — Welcome (records, Play, How to Play), Gameplay (live stats, stage / wind /
gust indicators, countdown to 2027, the 3–7 firework sky with fuse rings, burst
animation layer, matchbox, flame, pause and exit, and the reward legend), Pause (Resume,
Restart, Sound, Main Menu, Exit), Game Over (animated title, score, lit count, highest
combo, matches earned, stage reached, games played, Play Again, Main Menu, Back — with a
fireworks celebration for a new high score), and How to Play.

**Architecture** (`src/game/`)

| File | Role |
| --- | --- |
| `config.ts` | Pure data: fireworks (reward, points, fuse, burst duration, unlock stage), colourways, wind levels, stages, combos, field limits (3–7, respawn delay), helpers |
| `storage.ts` | Safe `localStorage` records (`ny27.matchOrMiss.v1`) |
| `logic.ts` | Framework-free `MatchOrMissCore` controller: inventory, rewards, combo, wind / gust scheduler, stage progression, multi-target field with shuffled spawn bag, per-target fuse positions, respawn queue, keyboard aim cycling, run loop, events, snapshot store |
| `audio.ts` | `GameAudio` — fully synthesised Web Audio SFX (strike, flame loop, wind bed, gust, ignition, per-type / shape / palette explosions, rewards, game over) |
| `fx.ts` | `GameFx` — Canvas 2D star field, wind leaves / streaks, fuse sparks, palette- and shape-tinted target explosions, ambient menu & high-score show |
| `PlayScreen.tsx` | Gameplay HUD, night-sky playfield layout, per-target fuse measurement, burst overlay, pointer / touch / keyboard steering and aim cycling |
| `MatchOrMiss.tsx` | Overlay shell + Welcome, How to Play, Pause and Game Over screens; maps game events to the audio / fx engines |
| `FireworkArt.tsx`, `GameIcons.tsx` | Per-target SVG artwork (palette vars, unique gradient ids, tilt / scale / flip / fuse placement), matchbox / match art, icons |
| `match-or-miss.css` | Every game style, scoped under `.mom-`, with burst keyframes, reduced-motion and small-screen rules |

The controller is DOM-free and uses a single authoritative state machine (`menu`,
`howto`, `playing`, `paused`, `gameover` with an `idle` / `burning` attempt phase), so
tests can drive it directly: `npx tsx` or the dev-only `window.__mom` hook (`core`,
`audio()`, `fx()` — stripped from production builds).

**Verifying** — run `npm run typecheck` and `npm run build`; both must pass cleanly.
For browser checks in development only, `window.__mom.core.getSnapshot()` exposes the
authoritative state (targets, fuses, stats, records); `window.__mom.audio()` and
`window.__mom.fx()` expose the synth and canvas FX for assertions, and
`window.__fireworks` exposes the site's sky engine. None of these hooks exist in the
production bundle.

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
   ├─ components/
   │  ├─ Landing · CountdownOverlay · CelebrationHero · LetterSection
   │  ├─ FireworksCanvas · ControlDock · TopBar · Toast · Background
   │  ├─ ErrorBoundary · Gold2027Fallback (WebGL off)
   │  ├─ ui/                  icons, metallic titles, dividers, sparkle fields
   │  └─ three/               scene, hero “2027”, floating objects, confetti
   └─ game/                   MATCH OR MISS mini-game (see its section above)
      ├─ config · storage · logic · audio · fx
      ├─ MatchOrMiss · PlayScreen · FireworkArt · GameIcons
      └─ match-or-miss.css
```

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Enter` / `Space` / `Esc` | Skip the countdown |
| `M` | Toggle music & sound effects |
| `L` | Show / hide the greeting letter (during the celebration) |
| `R` | Replay the show |
| `F` | Toggle fullscreen |
| `G` | Open the **MATCH OR MISS** mini-game (landing or celebration) |

Inside the mini-game: `Space` strikes a match and holds keyboard auto-aim, `Enter` holds
auto-aim, `←` / `→` cycle the keyboard aim through the fireworks currently in the sky,
`P` / `Esc` pause or resume, and `Esc` steps back through menus or closes the game.

## Accessibility & fallbacks

- Every icon-only control has an `aria-label`; toggles expose `aria-pressed`.
- The countdown is a labelled modal dialog; the toast is an `aria-live="polite"` status.
- Decorative 3D titles are `aria-hidden` with adjacent screen-reader-only headings.
- With `prefers-reduced-motion`, the countdown is shortened, idle fireworks stop, the
  show runs a lighter, flash-free variant and letter tilt/blur effects are disabled.
- Without WebGL (or if the GL context is lost), the 3D layer is removed and a CSS
  metallic “2027” takes its place; fireworks, copy and controls keep working.

## Author

Built with ♥ by **DevRom** — [devrom.web.app](https://devrom.web.app)

The author credit and portfolio link are kept in `SITE` (`src/lib/constants.ts`),
shown under the landing CTA, in the letter signature and in the share text.

## Fonts & licences

- **Cinzel**, **Cormorant Garamond**, **Manrope**, **Great Vibes** — SIL Open Font
  License 1.1, bundled through `@fontsource` (no runtime requests to font CDNs).
- The 3D typeface JSON in `src/assets/fonts/` is derived from Cinzel and inherits its
  OFL licence.
