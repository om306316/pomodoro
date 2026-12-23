# FocusFlow — Task list

Status legend: `[x]` done · `[ ]` pending · `[~]` partially done (see note).
Each phase ends with: production build, lint, tests, manual browser check,
docs update and a commit.

Two briefs are merged into one plan:

- the original FocusFlow brief (Phases 1–10), and
- the **Visual experience & advanced animation upgrade** (Phases A–F), an
  additive upgrade. Its parts are scheduled next to the functional work they
  depend on: A before the timer, B–D with the real timer and focus mode, E on
  the real feature screens as they are built, F with the final checks. Items
  from the upgrade are tagged **[V-x]**.

## Phase 0 — Architecture

- [x] Inspect repository (greenfield: single README commit)
- [x] Architecture & folder structure — [ARCHITECTURE.md](./ARCHITECTURE.md)
- [x] Firestore data model — [DATA_MODEL.md](./DATA_MODEL.md)
- [x] Decision log — [DECISIONS.md](./DECISIONS.md)

## Phase 1 — Project setup, design system, layout, themes

- [x] Next.js 16 + TypeScript + Tailwind v4 + shadcn/ui (Radix) scaffold, static export
- [x] Design tokens (dark default + light), accent colors, typography, glass surfaces
- [x] Theme switching (dark / light / system) without flash (boot script + next-themes)
- [x] App shell: collapsible desktop sidebar, mobile top bar + bottom nav + "More" sheet
- [x] Page transitions with reduced-motion support (`data-motion` policy + MotionConfig)
- [x] Landing page with brand identity (no fabricated stats)
- [x] Empty states for not-yet-built pages (temporary `PhasePending`, removed by Phase 9)
- [x] Vitest + RTL setup, ESLint, Prettier, typecheck scripts
- [x] Windows static-export prefetch fix (D-015)

## Phase 2 — Authentication & Firebase

- [x] Firestore security rules + rules tests (18 tests, run locally on the emulator with JDK 25)
- [x] Firebase init from env vars, `.env.example`, emulator wiring + persistent "Emulator" banner
- [x] Google sign-in (popup with redirect fallback), sign-out, IndexedDB-persisted sessions
- [x] Protected routes (client gate + post-login return path), unconfigured-Firebase setup screen
- [x] Profile (avatar, name) in sidebar / mobile menu; `users/{uid}` profile document
- [x] Settings document sync (appearance persisted per user, restored on a fresh device)
- [x] Settings page: Account + Appearance (incl. animation intensity and 3D effects)
- [x] Browser check against emulators: real popup sign-in, redirect-back, persistence, sign-out, second-user isolation, mobile menu

## Phase A — Animation & 3D infrastructure [V-A]

- [ ] Audit dependencies (R3F, Drei, three, Motion already present); evaluate React Bits
- [ ] Shared motion utilities (springs, presets, press/hover micro-interactions)
- [ ] Shared 3D scene infrastructure: capability detection, adaptive quality, pause when hidden, lazy loading
- [ ] Ambient aurora background (shader canvas, low-res, paused when hidden; CSS fallback)
- [ ] Settings hooks for "3D effects on/off" and animation intensity

## Phase 3 — Categories

- [ ] Category CRUD with name, description, color, icon, target, active flag
- [ ] Nested categories (max depth 4), move under another parent
- [ ] Glass category cards with cursor tilt, illumination, animated border, spring expand revealing subcategories, stats and Start Focus [V-E]
- [ ] Soft delete with confirmation preserving history
- [ ] Start timer from a category
- [ ] Unit tests for tree logic

## Phase 4 — Timer

- [ ] Timestamp-based pure timer engine + tests
- [ ] Persisted store with refresh recovery and multi-tab sync
- [ ] Pomodoro mode (focus / short / long, long-break interval) and custom durations/presets
- [ ] Controls: start, pause, resume, reset, skip, switch phase
- [ ] Category picker, session dots
- [ ] Real 3D hourglass (glass body, chrome frame, violet sand particles) driven by the timer engine: flows when running, stops on pause, settles on completion, resets on new session [V-B]
- [ ] Cursor parallax, hover highlight, optional slow rotation [V-B]
- [ ] Orbital timer: concentric rings, glowing progress arc, rotating orbital indicators, time markers, particles; paused with the timer [V-C]
- [ ] More immersive aurora on the timer page [V-C]
- [ ] Global compact floating timer widget, keyboard shortcuts

## Phase 5 — Sessions & history

- [ ] Session recording (completed / partial) with daily summary aggregates (`completedPomodoros`, `byNode`)
- [ ] History page: list, filters, search, daily summaries
- [ ] Notes, manual add, corrections, delete
- [ ] Rebuild statistics from sessions

## Phase 6 — Heatmap

- [ ] Year grid with configurable thresholds and week start
- [ ] Tooltip + detail popover with category / subcategory breakdown
- [ ] Year navigation, legend, keyboard access
- [ ] Appearance animation, animated intensity, hover illumination, following tooltip, glow on high days, transition into a daily detail view [V-E]

## Phase 7 — Analytics & goals

- [ ] Dashboard metrics (today/week/month/year, sessions, streaks, average)
- [ ] Charts: donut, weekly, monthly, daily trend; view switcher
- [ ] Goals: daily, weekly, per-category (incl. intermediate nodes) with progress and messages
- [ ] Weekly report page with week navigation + dashboard summary card
- [ ] Animated counters, productivity rings, glass cards, floating accents, smooth chart entry [V-E]

## Phase 8 — Focus mode, completion, sound, polish

- [ ] SVG hourglass fallback for weak GPUs / no WebGL / 3D disabled
- [ ] Session completion: sand stops, particle burst, ring completes, message with category + duration, sound; softer break variant [V-D]
- [ ] Synthesized focus / break sounds, volume, previews, custom files
- [ ] Browser notifications (optional), goal + streak milestone notifications
- [ ] Cinematic full-screen focus mode with hourglass + orbital timer, controls, particles; exit keeps timer state [V-D]
- [ ] Ambient sounds: rain, fireplace, forest, white noise, ocean waves; volume + mute [V-D]
- [ ] Micro-interactions throughout (buttons, nav, cards, modals, toasts, dropdowns, theme switch) [V-E]

## Phase 9 — Settings, journal, export, extras

- [ ] Full settings page (appearance incl. 3D toggle + animation intensity, timer, sound, productivity, account)
- [ ] Daily journal
- [ ] CSV / JSON export
- [ ] Productivity insights from real data

## Phase 10 — Testing, performance, deployment

- [ ] Firestore rules tests in CI
- [ ] Playwright end-to-end tests against emulators
- [ ] Performance pass (bundle, lazy loading, 3D budget)
- [ ] GitHub Actions CI + deploy to Firebase on `main`
- [ ] Deployment guide

## Phase F — Visual verification & optimization [V-F]

- [ ] Rendering optimization (instancing, DPR caps, adaptive quality, frameloop on demand)
- [ ] Responsiveness and mobile check
- [ ] Reduced-motion and fallback rendering check
- [ ] Hardware vs software WebGL verification, recording/frame sequence of the hourglass
- [ ] Regression check of all existing features
