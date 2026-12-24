# FocusFlow — Architecture

FocusFlow is a personal study and productivity command center built around a
Pomodoro timer. This document describes how the app is put together and why.
The Firestore schema lives in [DATA_MODEL.md](./DATA_MODEL.md), the decision
log in [DECISIONS.md](./DECISIONS.md), deployment in
[DEPLOYMENT.md](./DEPLOYMENT.md) and the phase checklist in
[TASKS.md](./TASKS.md).

## 1. High-level shape

```mermaid
flowchart LR
  subgraph Browser
    UI[Next.js static pages<br/>React 19 client components]
    Timer[Timer store<br/>timestamp engine]
    LS[(localStorage<br/>active timer, prefs mirror)]
    Cache[(Firestore offline cache<br/>IndexedDB)]
  end
  subgraph Firebase
    Hosting[Firebase Hosting<br/>static export]
    Auth[Firebase Auth<br/>Google provider]
    FS[(Cloud Firestore<br/>users/uid/...)]
    Rules[Security rules]
  end
  Hosting --> UI
  UI --> Auth
  UI --> Cache --> FS
  Rules -.guards.- FS
  Timer <--> LS
  Timer --> UI
```

- **Static export on Firebase Hosting.** Every route is a client-rendered page
  that is prerendered into a static HTML shell at build time
  (`output: "export"`). All user data is private, per-user Firestore data read
  after Google sign-in, so there is nothing a server could render ahead of
  time. This keeps hosting on the free Spark plan, makes deploys a plain file
  upload, and avoids a Node runtime (see DECISIONS.md D-001).
- **Security is enforced by Firestore rules**, not by route guards. The client
  route guard is a UX concern (redirect to sign-in); rules guarantee each user
  can only read and write `users/{theirUid}/**`.
- **Offline-friendly.** Firestore runs with a persistent multi-tab IndexedDB
  cache, so previously loaded data renders offline and writes (for example a
  session completed on a train) are queued and synced later. The timer itself
  never needs the network.

## 2. Tech stack

| Concern    | Choice                                                                                                                                                                  |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework  | Next.js 16.5 (App Router, Turbopack), React 19.3, TypeScript (strict)                                                                                                   |
| Styling    | Tailwind CSS v4 (CSS-first `@theme`), design tokens as CSS variables                                                                                                    |
| Components | shadcn/ui (Radix UI primitives, `radix-nova` style)                                                                                                                     |
| Motion     | Motion (`motion/react`), CSS transitions for cheap effects                                                                                                              |
| Icons      | Lucide React                                                                                                                                                            |
| Charts     | Recharts 3                                                                                                                                                              |
| 3D         | React Three Fiber 9 + Drei 10 + three.js (lazy loaded)                                                                                                                  |
| Dates      | date-fns 4                                                                                                                                                              |
| Theme      | next-themes (class strategy, dark default)                                                                                                                              |
| Toasts     | Sonner                                                                                                                                                                  |
| Backend    | Firebase Auth (Google), Cloud Firestore, Firebase Hosting                                                                                                               |
| Tests      | Vitest + React Testing Library (jsdom), `@firebase/rules-unit-testing` against the Firestore emulator, Playwright end-to-end tests against the Auth/Firestore emulators |
| CI/CD      | GitHub Actions (lint, typecheck, unit tests, rules tests, e2e, build, deploy on `main`)                                                                                 |

## 3. Folder structure

```
playwright.config.ts         Playwright runner (starts emulators unless external URL is set)
.github/workflows/ci.yml     CI + deploy pipeline
docs/                        Architecture, data model, decisions, deployment, tasks
public/                      Static assets (icons, manifest)
scripts/                     Repo tooling (lockfile normalizer, ...)
tests/e2e/                   Playwright application flows (Auth/Firestore emulator)
tests/rules/                 Firestore security-rules tests (emulator)
firebase.json                Hosting + emulator configuration
firestore.rules              Security rules
firestore.indexes.json       Composite indexes (none required today)
src/
  app/                       Routes only — thin files that compose features
    layout.tsx               Root: fonts, providers, metadata
    page.tsx                 Landing / sign-in
    (app)/layout.tsx         Auth guard + application shell (sidebar, mini timer)
    (app)/dashboard/ ...     One folder per authenticated page
    (app)/focus/page.tsx     Full-screen Focus Mode, sharing authenticated providers
  components/
    ui/                      shadcn/ui primitives (generated, lightly themed)
    shell/                   App chrome: sidebar, mobile nav, page header, user menu
    common/                  Shared presentational pieces (empty/error states, ...)
    ambient/                 Living Aurora background (raw WebGL renderer, shaders,
                             scene config, scene override store)
    three/                   Shared R3F infrastructure: SceneCanvas, visual-mode policy
    motion/                  Motion helpers: AnimatedNumber, TextReveal, TiltSurface
    reactbits/               Vendored React Bits components (SpotlightCard, Magnet)
  hooks/                     Small shared hooks (document visibility, local storage)
  features/                  Feature modules: components + hooks + pure logic
    auth/                    Auth provider, guard, sign-in button
    categories/              Category tree logic, repository, provider, cards, dialogs
    stats/                   Daily-summary listener + per-node statistics math
    timer/                   Pure engine, store, runtime, timer UI, mini timer,
                             full-screen Focus Mode screen
    sessions/                Session repository, history UI, manual entries
    heatmap/                 Year grid builder, heatmap UI, day breakdown
    analytics/               Metric/streak math, data-derived insights, charts
    goals/                   Goal progress logic + widgets
    reports/                 Weekly report
    journal/                 Date-keyed journal entries, subscription + transaction writes
    settings/                Settings schema/defaults, appearance, timer, productivity UI
    audio/                   Web Audio synthesized chimes + ambient soundscapes
    notifications/           Goal, streak and phase-completion browser alerts
    hourglass/               3D hourglass (R3F) + SVG fallback
    export/                  User-scoped JSON backup + session CSV serialization
  lib/
    firebase/                App/Auth/Firestore initialization, emulator wiring
    dates.ts, format.ts      Date keys, week math, duration formatting
    motion.ts, motion-policy.ts  Spring/easing presets, effective-motion reader
    webgl.ts                 WebGL capability tier + runtime GPU-degraded flag
    utils.ts                 `cn` helper (shadcn)
  providers/                 Composition of app-wide providers
  types/                     Shared domain types
```

Rules of thumb:

- **Pure logic is separate from React.** Timer transitions, category trees,
  heatmap levels, streaks, analytics and report math are plain TypeScript
  functions with unit tests. Components only render and dispatch.
- **Routes are thin.** `src/app/**/page.tsx` imports a feature screen and adds
  metadata; this keeps static export simple and features portable.
- **No speculative abstraction.** Firestore access lives in one small
  repository module per collection (typed converters + a handful of
  functions), not a generic data layer.

## 4. Runtime model

### Providers (outer → inner)

1. `ThemeProvider` (next-themes, `class` strategy, dark default) and
   `MotionConfig` (reduced-motion policy from settings / OS), plus the
   persistent Living Aurora background.
2. `AuthProvider` — wraps `onAuthStateChanged`; exposes `user`, `status`
   (`loading | signed-in | signed-out | unconfigured`), `signIn`, `signOut`.
3. Inside the authenticated layout, one realtime listener each, shared by every
   page and served from the offline cache on reload:
   `SettingsProvider` (`settings/preferences`), `SummariesProvider`
   (`dailySummaries`) and `CategoriesProvider` (`categories`, including
   soft-deleted ones so history can still name them; exposes the tree, an
   id lookup and the write actions).
4. `TimerProvider` — mounted once in the authenticated layout around the app
   shell. It owns the persisted timer store, detects completion (a timeout
   aimed at `endsAt`, a 1 s safety interval and visibility/focus/pageshow
   wake-ups), plays the completion sound, shows toasts and keeps the document
   title in sync. Pages and the floating mini timer render from the same store.
   The session recorder drains the outbox into Firestore.
5. `AmbientAudioRuntime` — mounted once in the authenticated layout; it follows
   persisted soundscape settings and synthesizes local audio with Web Audio.
   Focus Mode is a route in the same provider tree, so entering or leaving it
   does not recreate the timer or audio runtime.

### Timer engine

The timer never treats a decrementing counter as truth. State stores
timestamps; the remaining time is always derived:

```
elapsed   = accumulatedMs + (running ? now - segmentStartedAt : 0)
remaining = max(0, durationMs - elapsed)
endsAt    = segmentStartedAt + (durationMs - accumulatedMs)   // while running
```

- **Pause** folds the running segment into `accumulatedMs`; **resume** opens a
  new segment. Pause time is therefore excluded exactly.
- **Repainting:** the countdown re-renders once per displayed second (aligned
  to `endsAt`, `useTimerNow`); the orbital arc is written straight to the DOM
  from a `requestAnimationFrame` loop and the 3D hourglass reads the store
  inside its own frame loop. None of them feeds back into timing.
- **Background tabs / suspension:** when the tab wakes, the next check computes
  from `Date.now()` and, if `now >= endsAt`, completes the phase _at `endsAt`_,
  so the recorded end time is the real one, not the wake-up time. Auto-start
  only chains from the real end within a 60 s grace period (D-024).
- **Refresh / restart:** the state is persisted to `localStorage`
  (`focusflow.timer.v1.<uid>`) on every transition and rehydrated on load; a
  phase that ended while the tab was closed is completed retroactively.
- **Multi-tab:** every command runs under a Web Lock and starts from the newest
  stored state, so only one tab completes or records a phase; other tabs follow
  via `storage` events (D-025). Finished focus periods wait in an outbox inside
  the timer state (with a category-path snapshot and an Undo window) until the
  recorder writes them; immutable session documents make a retry harmless.

### 3D hourglass

`features/hourglass` renders the timer's progress; it never measures time.
`geometry.ts` defines the glass profile and a volume table that maps progress
to sand heights (volume-conserving dip and mound), `frame.ts` derives what to
draw from the timer state, `hourglass-3d.tsx` is the lazily loaded R3F scene
(shader-cut sand surfaces, 96 GPU-instanced falling grains, reflective glass,
chrome frame, flip between phases) and `hourglass-2d.tsx` is the SVG fallback
using the same maths. `hourglass.tsx` picks 3D / 2D / nothing from the
"3D effects" setting, WebGL tier, motion policy and GPU health (D-027, D-028).

### Session recording

A completed (or partially completed) focus phase becomes a
`users/{uid}/sessions/{sessionId}` document. In the same Firestore transaction
the matching `dailySummaries/{date}` document is adjusted, which lets the
heatmap, dashboard and reports read at most one small document per active day
instead of every session. A "Rebuild statistics" action in Settings can
recompute all summaries from session records if they ever drift. Corrections
and deletions adjust the aggregate using the session's stored historical path;
rebuilds check for concurrent writes before replacing each day's summary.

### Category hierarchy

Categories form a tree via `parentId` plus a denormalized `ancestorIds`
array (root → parent). The client loads all of a user's categories in one
listener (a personal app has at most a few hundred) and builds the tree in
memory. Deleting a category is a soft delete (`deletedAt`) so historical
sessions keep resolving their name and color; sessions also carry a snapshot of
the category path names at the time they were recorded.

The pure logic (`features/categories/tree.ts`) builds the tree, validates a
parent (no cycles, the moved subtree must fit within four levels), plans
moves (the node and every live descendant get their new `ancestorIds`) and
computes the soft-delete set. `repository.ts` turns each user action into a
single Firestore batch, so a move or a cascading delete is atomic and works
offline. A category is offered for new sessions only if it and all its
ancestors are live and active. Per-category statistics are read from
`dailySummaries.byNode` (inclusive totals along each session's historical
path), never by querying sessions.

## 5. UI system

- **Identity:** a deep "midnight ink" canvas (`#0B0D12`), violet primary with
  an electric-blue secondary used together in the brand mark, timer rings,
  key highlights and the Living Aurora background. The hourglass sand is
  glowing violet (D-018).
  Typography pairs Geist (UI, and numbers with tabular figures), Geist Mono
  (small technical labels) and Instrument Serif (display accents such as
  greetings and empty states). The timer countdown uses Geist Light with a
  theme-tinted fill and rounded colon dots (D-035).
- **Surfaces:** layered backgrounds (`--surface-0/1/2`), subtle glass cards
  (translucent fill + backdrop blur + hairline borders with a top highlight),
  soft shadows. Gradients appear sparingly.
- **Tokens:** all colors are CSS variables mapped into Tailwind via `@theme`;
  accent color selection swaps the primary/ring/chart variables through a
  `data-accent` attribute on `<html>`.
- **Motion:** page transitions and micro-interactions use Motion with short,
  eased durations. A single policy (`full | reduced | off`, plus OS
  `prefers-reduced-motion`) controls Motion, CSS animations, particles and the
  3D hourglass.
- **Layout:** collapsible sidebar on desktop; top bar + bottom tab bar + sheet
  on mobile. A compact timer widget is visible on every authenticated page
  while a session is active.

## 6. Performance

- 3D code (three.js, R3F, Drei) is loaded with `React.lazy` only when the 3D
  hourglass is shown (hardware WebGL, setting Auto/3D, motion not off, GPU not
  degraded); otherwise the SVG hourglass renders. The canvas renders on demand
  through a frame limiter (60 fps running, 30 fps idle), adapts its DPR to the
  measured frame rate, stops when hidden or off-screen, and under reduced
  motion redraws about once a second. The glass avoids `transmission`, which
  would render the scene twice per frame (D-027).
- The Living Aurora background is one persistent raw-WebGL canvas (no three.js
  on ordinary pages). It renders at a fraction of screen resolution, capped at
  24–30 fps, with no React work per frame. It stops when the tab is hidden and
  draws a single frame under reduced motion (D-020).
- Focus Mode shares the existing timer state and providers; its animated
  background remains decorative and does not participate in timer measurement.
  Ambient audio uses local Web Audio buffers/oscillators rather than remote
  assets.
- Recharts and other heavy widgets are lazy loaded per route.
- Timer accuracy is independent of rendering: frame drops in charts or 3D can
  only delay a repaint, never change elapsed time.
- Analytics are computed from daily summaries with memoized pure functions.
- Productivity insights compare actual daily summaries, weekday averages and
  subject totals. With no recorded focus, the dashboard shows a no-data state
  instead of synthesizing sample activity.
- Journal entries are keyed by the user's local `YYYY-MM-DD` date. Writes use a
  transaction to preserve `createdAt` while refreshing `updatedAt`; the recent
  list orders by the stored `dateKey`.
- Data exports run in the browser under the signed-in user's Firestore rules.
  JSON includes that user's profile and app records; CSV contains recorded
  sessions. Neither export sends data to another service.

## 7. Accessibility

Radix primitives provide focus management and ARIA; every icon button has an
accessible label; the timer exposes an `aria-live="polite"` region that
announces phase changes (not every second); keyboard shortcuts are listed on the timer
page and announced via `aria-keyshortcuts`; colors meet WCAG AA contrast in both themes, including over
the moving aurora (theme-aware colours with a crisp hairline on exposed text,
no dark patches, audited across the motion cycle, D-037); heatmap cells are keyboard focusable with full text descriptions.

## 8. Environments

| Mode            | How                                                            | Data                                                                        |
| --------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Production      | `.env` with real `NEXT_PUBLIC_FIREBASE_*` values               | Real Firestore                                                              |
| Local emulators | `NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true`, `npm run emulators` | Local, throw-away emulator data; the UI shows a persistent "Emulator" badge |
| Unconfigured    | No Firebase env vars                                           | App shows a setup screen; no data is invented                               |

There is no demo or seeded data in any mode.

## 9. Testing strategy

- **Unit (Vitest, node):** timer engine (accuracy, pause/resume, recovery,
  long-break cadence, skip), category tree, heatmap levels/grid, streaks,
  analytics, weekly report, insights, summary deltas.
- **Component (Vitest + RTL, jsdom):** key interactive components.
- **Security rules (Vitest + `@firebase/rules-unit-testing`):** run inside
  `firebase emulators:exec` (needs Java 21+).
- **End-to-end (Playwright):** sign in through the Auth emulator, create
  categories, run a timer with a controlled clock, check history/heatmap.
