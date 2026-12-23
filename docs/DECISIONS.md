# FocusFlow — Decision log

Decisions made while building FocusFlow, especially where the brief was
ambiguous. Newest decisions are appended at the end.

### D-001 Static export on Firebase Hosting (not App Hosting)

All data is private per-user Firestore data read after client-side Google
sign-in; there is no content a server could render ahead of time and no
server-only secret. A static export (`output: "export"`) on Firebase Hosting
works on the free Spark plan, deploys as plain files from GitHub Actions and has
no cold starts. App Hosting (Cloud Run + Blaze plan) would add cost and moving
parts without a feature that needs it. Consequences: no Server Actions,
middleware, rewrites or dynamic route params — the app uses query strings
(e.g. `/reports?week=2026-12-21`) instead of dynamic segments.

### D-002 Pinned framework versions

The npm `latest` dist-tag for `next` currently points at a canary and the one
for `radix-ui` at a release candidate. We pin the newest **stable** versions
exactly (`next@16.5.2`, `radix-ui@1.8.4`, ...) for reproducible builds.
`cacheComponents` / `partialPrefetching` (scaffold defaults in Next 16.5) are
disabled because the Next.js docs state they are not supported with static
export.

### D-003 Node.js 26 LTS

Node 26 ("Lithium") is the Active LTS line; local development uses 26.x and CI
pins Node 26 via `.nvmrc`. `engines.node` is `>=22.12` because Next 16 needs
`>=20.9` and the Firebase emulators/CLI need a current LTS.

### D-004 Lockfile normalization

The development machine installs through a private npm mirror, which writes
mirror URLs into `package-lock.json`. `npm run lockfile:normalize` rewrites
them to `registry.npmjs.org` (identical tarballs and integrity hashes) so
`npm ci` works in GitHub Actions. Run it after changing dependencies.

### D-005 No fake data; emulator data is clearly labelled

The app never seeds or fabricates sessions or statistics. Without Firebase
configuration it shows a setup screen. Local development uses the Firebase
Auth/Firestore emulators with the `demo-focusflow` project; whenever the app is
connected to emulators a persistent "Emulator · local data" badge is shown.

### D-006 Daily summaries as derived aggregates

Heatmap, dashboard, analytics and weekly reports read
`dailySummaries/{date}` documents maintained atomically with session writes,
instead of scanning every session. Sessions remain the source of truth and a
rebuild action recomputes summaries from them.

### D-007 What counts as study time

- Only focus time counts; breaks are never recorded as study time.
- A focus phase that runs to the end is `completed`.
- Ending a focus phase early (Skip / End) after at least one minute records a
  `partial` session: its focused minutes count toward time statistics, but it
  does not count as a completed Pomodoro. A toast offers Undo.
- Reset abandons the phase and records nothing (with confirmation once more
  than a minute has elapsed).

### D-008 Sessions belong to the day they started

A session that crosses midnight is attributed to its start date (local time).
Splitting sessions across days would require storing every pause interval for
a rare edge case.

### D-009 Breaks are not persisted

Break phases only live in the timer state; there is no break history. The
session schema keeps a `type` field so this can change without migration.

### D-010 Categories are soft-deleted

Deleting a category (and, after explicit confirmation, its subcategories) sets
`deletedAt`. Sessions keep their category IDs plus a name snapshot, so history,
analytics and the heatmap still show the original names. Maximum nesting depth
is 4 levels (e.g. Company Preparation › Amazon › DSA › Graphs).

### D-011 Gentle streaks

A day counts toward a streak when it has any recorded focus time. Today never
breaks a streak (the current streak counts through yesterday until you study
today). Optional "rest days" (e.g. Sundays) neither break nor are required for
a streak, but studying on one still extends it.

### D-012 Synthesized audio

All chimes and ambient soundscapes (rain, fireplace, forest, white noise,
ocean waves) are
synthesized with the Web Audio API — no third-party audio files, no licensing
questions, no network fetches. Users can pick a custom audio file per event;
it is stored only on that device (IndexedDB).

### D-013 History search is client-side

Firestore has no full-text search. History loads sessions for a date window
(30 days by default, extendable) and filters/searches notes and category names
in memory.

### D-014 Local Java for emulators

The Firestore emulator needs a JDK, and firebase-tools warns that versions
below 25 will soon be unsupported. Temurin has no Windows ARM64 build of JDK 25,
so the development machine uses a portable Microsoft Build of OpenJDK 25
(aarch64) unpacked in the user profile (no system install, no PATH change).
`scripts/firebase.mjs` puts `$JAVA_HOME/bin` first on PATH when `JAVA_HOME` is
set. CI uses `actions/setup-java` with Temurin 25.

### D-015 Windows static-export workaround

Next.js 16.5.2 writes segment-prefetch files into nested folders on Windows
(it only normalizes `/`, not `\`), so the client router's prefetch requests
404 when the export is served locally. `scripts/fix-export-segments.mjs` runs
as `postbuild` and flattens them; on Linux/macOS (CI, deploys) it is a no-op.

### D-016 Typography and identity

Geist (UI) + Geist Mono (numbers) + Instrument Serif (display accents) give
FocusFlow an editorial, calm feel distinct from stock dashboard templates.
The hourglass brand mark ties the identity to the passage of time;
violet/electric-blue gradients are reserved for the brand mark, timer and
active states.

### D-017 Pomodoro counts and intermediate-node credit in summaries

`completedSessions` mixes Pomodoros, custom timers and manual entries, so daily
summaries also keep `completedPomodoros` (completed sessions with
`mode == "pomodoro"`), which the weekly report's "completed Pomodoro sessions"
uses. Summaries also keep `byNode`: every node on the session's stored
`categoryPath` receives the session's time, so goals on intermediate nodes
(Company Preparation › Amazon) are credited. Node values are inclusive subtree
totals and are never summed together; overall time always comes from
`focusMs`. Credit follows the historical path stored on the session, so moving a
category does not rewrite past progress; corrections and rebuilds use the
stored paths too.

### D-018 Visual experience upgrade (additive)

The user's "Visual experience & advanced animation upgrade" is merged into the
phase plan (see TASKS.md, items tagged [V-x]) without rebuilding anything.
Consequences:

- The hourglass is a **real WebGL scene** (React Three Fiber): transmission
  glass, chrome frame and **violet** sand rendered as an instanced particle
  system plus shader-driven sand volumes. This supersedes the earlier
  "optional pseudo-3D, warm sand" plan. The SVG hourglass remains only as the
  fallback for no WebGL, weak GPUs, reduced motion or 3D turned off.
- The same persistent timestamp engine drives every view. 3D scenes _read_
  timer progress each frame; they never own time, so frame drops cannot change
  timer accuracy.
- Animation libraries stay as they are: Motion for UI, R3F/Drei/three for 3D,
  CSS for cheap effects. React Bits components are adopted only where they need
  no extra animation library (see D-019).
- "Ocean waves" is added to the ambient soundscapes.
- Settings gain explicit "3D effects" and "animation intensity" controls (the
  existing `hourglass` and `motion` settings).

### D-019 React Bits vendored, small motion utilities in-house

React Bits components are copied into `src/components/reactbits/` with
attribution (MIT + Commons Clause; using them inside an app is permitted; see
the bundled LICENSE.md). We copy them instead of using their shadcn registry
because the registry entries declare `motion@^12`, while the app uses Motion 15.
Installing them would add a second Motion copy. Only `SpotlightCard` and
`Magnet` are used, and both are adapted to the motion policy (no effect for
touch input, reduced motion or motion off).

`AnimatedNumber` (counter that writes the DOM text directly, so there are no
per-frame React renders), `TextReveal` and `TiltSurface` (spring tilt with
cursor illumination, mouse/pen only) are small in-house components built on
Motion. Writing them was simpler than adapting library versions.

### D-020 Living Aurora: one raw-WebGL canvas, not React Three Fiber

The app background is a single `<canvas>` rendered by a small WebGL1
renderer (`components/ambient/living-aurora/`). It is mounted once in the root
providers, so it covers the landing page, the app routes and the full-screen
focus route without remounting. Route changes only move the eased scene
uniforms (dashboard < timer < focus); theme changes crossfade the palette.

- **Why not R3F:** the background is visible on every page. Using R3F +
  three.js for it would load several hundred kB of minified JavaScript, plus a
  React reconciler, on every route just to draw one full-screen quad. Raw
  WebGL keeps that bundle lazy-loaded for the hourglass only. The 3D hourglass
  still uses R3F through `SceneCanvas`.
- **Cost control:** the aurora is computed at 28–45% resolution into a
  texture. A full-resolution composite then adds the cursor halo and dithering,
  and the particles are drawn in one `POINTS` call, animated entirely in the
  vertex shader (the WebGL1 equivalent of instancing). The frame rate is capped
  at 24–30 fps, there are no React updates per frame, and quality steps down
  if frames stay slow.
- **Modes:** `animated` (full motion, hardware WebGL, setting on); `still`
  (reduced motion or software rendering: one frame, no loop); `static`
  (setting off, animations off, no WebGL, or initialization failure: CSS
  gradients only). A lost GPU context shows the CSS layer until the browser
  restores it, then the renderer is rebuilt.
- **Colour:** the palette follows the accent: violet from `--ring`, blue from
  `--brand-2`, with occasional cyan. Light mode has its own palette
  (lavender, pale blue, faint pink on off-white) and blends towards the tint
  instead of adding light.
- The earlier draft background (`ambient-backdrop.tsx`) was replaced, not
  kept alongside it.

### D-021 Readability over the aurora: local scrims, not a dimmer aurora

Regular copy must reach 4.5:1 (large text 3:1) at every point of the aurora's
motion, including the cursor halo. Dimming the whole aurora enough for that
would flatten the waves everywhere, so dimming is local:

- `aurora-scrim` puts a feathered pool of the background colour behind text
  that sits directly on the aurora (page headers, landing hero, landing
  brand). It is a single blurred pseudo-element fill (no seam between fill and
  feather) that extends 16px past the text, inside the page padding, so layout
  and scrolling are unchanged.
- Glass cards, the sidebar and the mobile bars use denser fills (84–90%), and
  the emulator banner is opaque.
- The shader keeps crowns below a soft ceiling (hue-preserving roll-off), and
  light mode blends at most 60% towards the tint.
- `--subtle-foreground` (both themes) and the light `--warning` were raised;
  both were already below AA on plain backgrounds.

The audit hides all text, captures the real composited background at 20
points across the motion cycle (plus 6 with the cursor halo over the text),
and computes each text run's worst-case ratio over the darkest or brightest 2%
of the pixels behind it. It ran for 7 screens, dark and light, desktop and
mobile. The `window.__livingAuroraSeek` hook it uses exists only in emulator
builds. New screens that place text directly on the aurora must use
`aurora-scrim` or a surface.

### D-022 Optional category templates, never automatic

The brief asks for no placeholder data. The empty Categories page therefore
starts empty, and offers three starter structures (Company preparation with
Amazon/Google/Microsoft › DSA/LLD/HLD, University semester, Learning a
language) that are created only when the user clicks “Use template”. They
become ordinary categories in one batch and can be edited or deleted like any
other. No sessions, times or statistics are ever generated.

### D-023 Category cards: in-place expansion, stats from summaries

- **Expansion.** A card expands in place to the full grid row (spring layout
  animation via Motion; neighbours glide to their new positions), rather than
  opening a modal. That keeps the tree in context, works with touch and keeps
  simple disclosure semantics (`aria-expanded` on the title button). One card
  is expanded at a time. Tilt is pointer-only and disabled while expanded;
  the animated border runs only on hover, focus or expansion.
- **Statistics** (today, this week, this month, all time, target progress,
  last studied) come from `dailySummaries.byNode`, so intermediate nodes count
  their whole subtree and nothing is double-counted. Until Phase 5 records
  sessions they show 0m with a note saying so.
- **Start focus** links to `/timer/?category=<id>`; Phase 4's timer reads and
  clears the parameter. Inactive categories (or ones under an inactive
  ancestor) cannot start sessions.
- **Sibling order** follows creation order (`order` is appended). Manual
  reordering was not in the brief and is left out to keep the UI focused.
