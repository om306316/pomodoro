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

### D-003 Node.js compatibility and CI baseline

The local toolchain uses Node 26 via `.nvmrc`; the production build, lint,
typecheck and tests were verified on that version. `engines.node` is `>=22.12`.
GitHub Actions pins Node 22 LTS to keep CI on a supported LTS line while still
meeting the Next.js 16 and Firebase CLI requirements.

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
the user-selected file is stored as a bounded base64 data URL in that user's
Firestore settings document (160 KB upload limit, with normalization rejecting
data URLs over 250,000 characters). This keeps the setting portable across
signed-in devices without a separate Storage bucket or external audio service.

### D-013 History search and filters are client-side

Firestore has no full-text search. History subscribes to the latest 50 sessions
ordered by start time and pages older records with a document cursor. Search
across notes, category names and mode, plus category, status and date filters,
run in memory over the pages already loaded; the user can load older sessions
when they need them.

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
active states. (Timer numerals later moved from Geist Mono to Geist with
tabular figures; see D-035.)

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

> **Superseded by D-037.** The scrims described here were removed; text on
> the aurora now uses colour and a crisp hairline. The audit method below is
> still used.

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
  their whole subtree and nothing is double-counted. Empty categories show 0m
  and explain that no study time has been recorded yet.
- **Start focus** links to `/timer/?category=<id>`; Phase 4's timer reads and
  clears the parameter. Inactive categories (or ones under an inactive
  ancestor) cannot start sessions.
- **Sibling order** follows creation order (`order` is appended). Manual
  reordering was not in the brief and is left out to keep the UI focused.

### D-024 Timer semantics

The engine (`features/timer/engine.ts`) is pure: every command takes the state
plus `{config, now}` and returns the next state and events.

- **Completion** happens at the phase's real end (`endsAt`), even if the tab
  only notices later. The timer then moves straight to the next phase, idle
  (or running when auto-start is on), and keeps a `completion` note for the
  visuals (settled sand, full ring, message) until the next start.
- **Auto-start** begins the next phase at the real end time when the
  completion is noticed within 60 s, otherwise at "now", so a laptop that slept
  for an hour does not chain several phases in the background.
- **Ending early** (End session, Skip, switching phase during focus) keeps
  focus time of at least one minute as a _partial_ session with an 8 s Undo
  window. Shorter focus is discarded and says so. Undo restores the session
  as paused, so no time passes unnoticed.
- **Reset** abandons the phase and records nothing. With a minute or more of
  focus it asks first, and the dialog points to "End session" for keeping it.
- **Cycle:** only completed Pomodoro-mode focus phases advance the long-break
  counter. Leaving a long break resets it. Custom mode always continues to a
  short break.
- **Locks:** mode, custom duration and category cannot change while a focus
  session is in progress. A category link (`/timer/?category=…`) arriving
  during a session shows a toast instead.
- **Sounds** are skipped for completions noticed more than 90 s late, such as
  after a long sleep.

### D-025 Timer persistence, multiple tabs and the session outbox

- The state lives in `localStorage` under `focusflow.timer.v1.<uid>`, so it
  is per user and per browser profile. It is not synced across devices: a
  timer runs on the device where it was started.
- Each command runs under a Web Lock (`navigator.locks`), always starting from
  the newest stored state (highest `rev`). Two tabs therefore cannot both
  complete or record the same phase, and events (sound, toast) fire only in
  the tab that made the change. Other tabs follow through `storage` events.
- Finished focus periods go into an outbox inside the timer state. Each entry
  carries a snapshot of the category path and names, plus `notBefore` for the
  Undo window. The session recorder writes them to Firestore as immutable
  sessions plus summary increments, then removes them. At the Phase 4
  checkpoint, the outbox was stored and displayed but sessions were not yet
  written; Phase 5 added the recorder.

### D-026 Phase 4 completion audio and timer title

The four built-in sounds (chime, bowl, marimba, bells) are synthesized with
Web Audio (sine partials, low-pass and a short convolution reverb), so no audio
files ship. Audio is unlocked on the first pointer or key press. Custom sound
files and browser notifications were deferred to Phase 8; at the Phase 4
checkpoint, "custom" fell back to the chime and completion showed a toast with
a "Start break / focus" action. The document title shows the countdown
(`12:34 · Focus — …`, or `Paused · …`). Phase 8 behavior is recorded in D-030.

### D-027 3D hourglass: analytic sand, reflective glass, fixed frame-rate caps

- **Sand** is not simulated grain by grain. The glass is a lathe of a smooth
  profile, and a volume table maps progress to the height of the sand in each
  chamber, so the visible amounts always match the timer exactly. The fall
  conserves volume, with a dip on top and a mound below. Each chamber is one
  mesh whose shader cuts it at the sand surface and draws the surface itself.
  Only 96 instanced grains (one draw call, animated on the GPU) form the
  falling stream. A pause stops new grains and lets the stream drain.
- **Synchronisation:** the scene reads the timer store every frame, plus
  `Date.now()`. It keeps no clock of its own, and the timer never depends on
  it. Resets and recoveries ease the sand. A new phase after a finished one
  turns the hourglass over (1.15 s), and the sand changes to the break colour
  (soft blue) or back to violet.
- **Glass:** `transmission` rendered milky on the transparent canvas and costs
  a second full scene render every frame. The glass is now a reflective
  physical material whose alpha follows its own reflected light, using
  premultiplied blending. That gives clear glass, crisp sand and highlights
  that glow over the aurora, at lower cost. Light mode draws the grains with
  normal blending in a deep violet, because added light disappears on white.
- **Frame rate:** on-demand rendering driven by a limiter, at 60 fps while
  running and 30 fps when idle. It stops when hidden or scrolled away. Reduced
  motion keeps a static 3D hourglass (no float, sway, parallax or flip),
  redrawn about once a second. Off motion, the 2D setting, software or no
  WebGL, a degraded GPU or a lost context show the SVG hourglass, which uses
  the same volume maths. In 3D mode the SVG no longer stands in while the 3D
  code loads or compiles: the ring briefly holds an empty, same-size box, then
  the canvas fades in over 180 ms after its first frame (D-042).
- **Frame:** a slow sway (±24°) around a small resting yaw rather than a full
  rotation, so no pillar ever hides the stream.
- `window.__focusflowHourglass` (emulator builds only) exposes what the scene
  last drew, for the browser checks.

### D-028 "GPU degraded" requires a sustained low frame rate

drei's `PerformanceMonitor` counts every verdict, good or bad, toward
`flipflops`. With `flipflops={4}`, a fast GPU was marked degraded after about
12 s of good frames, and Auto then switched to 2D for the rest of the browser
session (found during Phase 4 verification). Now only declines at the
lowest resolution count: four consecutive ones, about 10 s at minimum DPR
after the adaptive resolution has already bottomed out. Any good verdict
resets the count.

### D-029 Timer page layout

- The timer, its controls and the session panel share one screen. The
  hourglass ring is sized by viewport height so Start stays visible without
  scrolling, from 390×664 phones to 1366×657 laptop viewports. On phones and
  short laptop screens (≥1024 px wide, ≤820 px tall) the page heading is
  visually hidden but kept for assistive tech.
- The floating mini timer shows on every other page while a phase is running,
  paused, or waiting after a completion. It sits above the mobile bottom bar
  and offers pause/resume and a link back.
- Minute labels around the ring use the D-037 colours and hairline (no halo),
  and clear the phase tabs (D-036).
- Shortcuts: Space or K (start, pause, resume), R (reset), S (skip or end),
  1/2/3 (phases). They are ignored while typing, while a dialog is open, with
  modifier keys, and Space on a focused control activates only that control.
- The countdown digits roll, but the new digit starts only after the old one
  has mostly left (0.14 s exit, 0.1 s delay, 0.3 s entry), so the time is
  never shown double-exposed.

### D-030 Focus Mode, soundscapes and browser alerts

- Focus Mode is a dedicated `/focus/` route. Its screen portals to the document
  body so it can fill the viewport without changing the authenticated shell or
  remounting providers. It uses the same `TimerProvider` and timer state as
  `/timer/`; route changes never start, pause or reset the timer.
- The Focus Mode exit button and Escape key return to `/timer/`. The screen
  keeps its own scrollable viewport on small devices while locking background
  page scrolling.
- Ambient loops are generated locally with Web Audio and controlled by the
  persisted sound settings. Custom completion audio is a user-selected file
  stored in the signed-in user's settings document (D-012).
- Browser notifications are opt-in. The app requests browser permission only
  when the user enables notifications, and the app preference remains
  separate from the browser's permission state.

### D-031 Daily reflection, exports and real-data insights

- Journal entries use one document per local date. The transaction preserves
  `createdAt` on edits and writes server timestamps for `createdAt`/`updatedAt`
  on creation. Recent entries sort by the validated `dateKey` field; descending
  document-ID scans are not supported by the Firestore emulator.
- JSON backup and session CSV are generated and downloaded in the browser from
  the signed-in user's permitted documents. CSV text is quoted and protects
  against spreadsheet-formula injection; no export is uploaded elsewhere.
- Dashboard insights derive only from `dailySummaries` and category totals.
  Empty history produces an explicit no-data message, never example activity.

### D-032 Emulator CI, deployment identity and mobile orbit clipping

- CI runs on Node 22 and Temurin Java 25 (D-014). Playwright serves the built static export with
  the Auth, Firestore and Hosting emulators; the emulator-only sign-in helper
  is compiled only when `NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true`.
- Firebase deploy is gated on the `main` branch after all checks. It builds
  with the production Web app config and uses Google Workload Identity
  Federation to deploy Hosting, Firestore rules and indexes. Missing project
  variables or identity secrets skip deployment; no service-account JSON key
  is stored in GitHub.
- The orbital timer's tilted decorative planes are clipped to their square
  scene stage. Their transformed bounds had added 10 px of horizontal overflow
  at a 390 px viewport; clipping the decorative layer preserves the page
  layout and keeps the timer controls usable.

### D-033 Timer and Focus Mode fit one viewport

Users reported that Focus Mode was larger than a laptop screen (the controls
were cut off) and that the Focus Mode entry was hard to find.

- On desktop (lg and up) the Timer page grid is exactly one viewport tall:
  `100svh` minus the shell's top padding, any banner and a slim bottom margin.
  The orbital ring sits in a CSS size container and is
  `min(100cqw, 100cqh, 30rem)`, so it takes whatever height the tabs, digits
  and controls leave. The digits use `clamp(3.25rem, 9.5svh, 6rem)`. The setup
  panel scrolls internally as a last resort rather than the page.
- Focus Mode uses the same approach with a cap of 36rem and digits sized by
  `min(11svh, 22vw)`. The phase/category pill moved into the header on wider
  screens.
- The emulator banner sets `--app-banner-h` (0 in production builds) so local
  verification measures the same fit as production.
- The **Focus mode** entry is a prominent pill at the top right of the Timer
  page (above the setup panel on desktop, top row on phones). Phones keep a
  scrolling page; Start stays above the tab bar at 390×664.

### D-034 Browser fullscreen in Focus Mode

Users asked for an F11-style fullscreen inside Focus Mode.

- A **Fullscreen** button sits in the Focus Mode header next to **Exit focus
  mode** while the page is windowed (icon only below `lg`, with its accessible
  name and a `Fullscreen (F)` tooltip). In fullscreen it is not rendered at
  all (no second exit button, icon, tooltip or tab stop): users found two exits
  redundant, and **Exit focus mode** already leaves both. **F** toggles
  fullscreen either way; Focus Mode has no other letter shortcuts, and the
  Timer page shortcuts do not apply there.
- It uses the Fullscreen API on `document.documentElement` from the click, so
  the whole page (aurora included) fills the screen. State comes from
  `fullscreenchange` (`useFullscreen`), so Esc or the browser's own exit
  brings the button back.
- Esc while fullscreen only leaves fullscreen. The browser consumes that key;
  a 600 ms guard covers browsers that also deliver it to the page. Esc outside
  fullscreen still exits Focus Mode.
- Leaving Focus Mode by any route also leaves fullscreen.
- The button is hidden where `document.fullscreenEnabled` is false (iPhone
  Safari, frames without permission). A rejected request shows a toast.
- Timer state and logic are untouched; the no-scroll layout from D-033 holds in
  fullscreen.

### D-035 Countdown typography

Users said the blocky monospace digits (slashed zeros, square colon) looked
out of place against the aurora and the rest of the app.

- The countdown now uses Geist (the app's sans) at weight 300 with tabular
  figures (`tnum`), so plain zeros and no width jitter. Each digit keeps its
  fixed `1ch` slot, so layout and the D-033 fit are unchanged.
- The colon is two round brand-gradient dots that breathe slowly while the
  timer runs (`[data-decorative-motion]`, so the breath stops with reduced or
  no motion).
- Digits use a vertical fill from the foreground colour to a brand-tinted
  foreground with a faint brand drop-shadow glow, softer in light mode.
  Measured digit/background contrast is 14.3–15.1:1 in both themes.
- Changing digits glide in (slight drop and blur clearing) with full motion,
  crossfade with reduced motion and switch instantly with motion off.
- The mini timer, today stats, phase-tab and preset minutes, the custom-minutes
  field and the orbital ring marks also use Geist with tabular figures, so no
  slashed zeros remain on the Timer page or in Focus Mode.

### D-036 Focus Mode opens in fullscreen from the entry click

Users wanted Focus Mode itself to be fullscreen, not a second click away.

- The Timer page's **Focus mode** button calls `enterFullscreen()` before the
  client-side navigation to `/focus/`, so the request runs inside the click's
  user activation. It is fire-and-forget: where fullscreen is unsupported or
  refused, Focus Mode still opens, with no error.
- A direct load or refresh of `/focus/` has no user gesture, so it opens
  without fullscreen and without an error; the D-034 button and **F** remain.
- Esc, the browser's own exit, **F** and **Exit focus mode** behave as in
  D-034. Leaving Focus Mode exits fullscreen; that exit is deferred one task
  and skipped while a Focus Mode root is still mounted, so a development
  StrictMode remount cannot cancel the entry.
- The ring's top "0" label floats up to 9 px above the ring box (radius 226 in
  a 440 viewBox, plus a 3 px float). The ring containers now reserve that
  space (`pt-3.5`/`lg:pt-4` on the Timer page, `pt-4` in Focus Mode), so the
  label clears the phase tabs by 12–21 px at every measured size instead of
  touching them. On phones the Timer ring's height clamp absorbs the padding.

### D-037 Text on the aurora: colour and a hairline, never a dark patch

Supersedes the scrims in D-021. Users found the blurred dark pools behind
page titles, timer labels and the ring's minute marks ominous.

- `aurora-scrim` and the per-mark halos are gone. Text placed directly on the
  aurora uses `aurora-text`, which only remaps colour tokens and adds a
  crisp edge: no blur, no pseudo-element, no background.
- Light mode: deeper secondary tones (`#3f4558`/`#4a5064`) and a 1px white
  emboss. Every run meets AA on colour alone.
- Dark mode: white or near-white fills (`#fff`, `#fafbff`) with a solid black
  1px hairline (four zero-blur offsets). The hairline is invisible on dark
  frames and shows as a crisp edge only where the aurora brightens. At the
  brightest, mid-luminance peaks no single colour reaches 4.5:1; WCAG treats a
  narrow border as part of the letter, so fill or edge carries the contrast.
- Gradient words (landing "measured") get lighter stops in dark mode and the
  same hairline through `filter: drop-shadow`, since background-clipped text
  can't take a text-shadow. The landing wordmark keeps a light lavender
  "Flow" (`aurora-brand`); logotypes are exempt from WCAG contrast.
- Buttons, inputs and the countdown inside `aurora-text` keep their own
  treatment. Cards, glass surfaces and the living aurora are unchanged.
- The audit (D-021 method, 14 motion points plus cursor-halo samples, 6
  signed-in screens and the landing, dark and light, desktop and mobile) now
  reports both a fill-only and an edge-aware ratio. Edge-aware: 3 of 1,072
  runs fail. Two are the "Flow" logotype and one is a pre-existing violet
  "Manage subjects" link on a card, unrelated to the aurora. Fill-only: 24
  dark-mode runs fall to 3.3–4.45:1 at the brightest peaks (light mode: 0).

### D-038 Mobile menu

- Phones get a hamburger (**Open menu**) at the left of the top bar. It opens
  a left Sheet listing every destination from the shared `NAV_SECTIONS` plus
  Settings, with section labels, 44 px rows and the current page marked
  (`aria-current`).
- It closes on navigation, Esc, the close button or the overlay, and focus
  returns to the trigger. The bottom tab bar, its More sheet, the account and
  theme controls and the desktop sidebar are unchanged; Focus Mode stays
  chrome-free.

### D-039 Running-cat progress track

Users asked for a small cat that runs along a line in step with the timer and
reaches the end when time is up.

- `TimerCat` sits below the controls on the Timer page and in Focus Mode: an
  original minimalist side-view SVG cat on a 2 px track, with a gradient trail
  (brand for focus, green for breaks) and a finish post.
- Position comes from the engine's timestamp-based `progressOf`, written to a
  CSS variable on animation frames (no React renders), like the orbital ring.
  The track is an inline-size container, so the cat travels from the left
  edge to `100cqw − cat width` and stays fully visible at both ends.
- Running: legs trot, the tail sways and the body bobs. Paused: the running
  figure crossfades to a still, seated cat (upright chest and head, folded
  haunches, front paws on the track, tail resting on the ground) at exactly
  the paused position, for focus and breaks alike; Resume runs on from that
  spot. Natural completion: the cat rests at the right end in a loaf pose
  (legs tucked, tail curled, eye closed) until the next phase starts. Skipped,
  ended-early and reset phases return it to the left. Reduced or no motion
  removes the gait and pose transitions (the seated pose still appears); the
  position still tracks time.
- The cat is decorative (`aria-hidden`); the countdown and ring already
  announce progress. Timer logic is unchanged.
- Layout: desktop sizes keep 0 px overflow; the ring gives up the cat's row,
  so it is 282–480 px on the Timer page and 276–576 px in Focus Mode across
  1280×720–1920×1080. On phones the ring clamp reserves the row (its floor is
  9.5rem, and the countdown drops to 3rem on phones no taller than 700 px), so
  Start and the cat sit above the tab bar from 360×640 to 414×896.

### D-040 Data integrity fixes from the bug sweep

A review of the whole app found these defects; each was reproduced first and
now has a focused regression test or browser check.

- **Corrections:** `correctSession` reads the stored session inside its
  transaction and subtracts that from the day summaries, not the editor's
  copy, which could be stale after an edit elsewhere (a 20 → 25 min change
  made a 35 min day read 30 min). The editor keeps every field the user did
  not touch exactly as recorded (seconds, `focusedMs`, the historical
  category path and names) instead of re-deriving them from the form.
- **History:** the live first page (50 newest) replaces its window on every
  snapshot, so records deleted elsewhere disappear, while pages added with
  "Load more" stay below it. A filter or search with no loaded matches still
  offers "Load 50 older sessions".
- **Journal:** the list holds the latest 180 entries; picking an older date
  subscribes to that one document and keeps the fields read-only until it
  arrives, so saving can no longer blank an old entry.
- **Account switch:** every per-user provider (settings, summaries,
  categories, timer and its outbox) is keyed by the signed-in UID, so a new
  account without a sign-out in between starts from its own state.
- **Outbox:** each queued session is written independently. A transient
  failure is retried every 15 s; a permanent rejection (invalid data or a
  rules denial) is reported once and the record stays queued, unchanged and
  uncounted, without blocking later sessions. Firestore rules cap a session
  at 24 hours from start to end, so a focus phase left paused for more than a
  day can't be saved; FocusFlow keeps it on the device rather than altering
  its times.

### D-041 Focus Mode layering

- Focus Mode sits at z-45: above the shell's z-40 bars, below z-50 dialogs,
  tooltips and toasts, which portal to `<body>`. At z-100 the confirmation
  dialog for switching phases mid-session opened invisibly underneath, and
  the page looked frozen.
- While Focus Mode is open the app shell stays mounted (the timer keeps
  running) but is `inert` and `visibility: hidden`, set in a layout effect
  before the first paint. Nothing behind it can be tabbed to or seen through
  the translucent backdrop, and the backdrop appears at once with only its
  content easing in (400 ms). The mini timer doesn't mount on `/focus`.

### D-042 Smooth navigation and a direct 3D hourglass

- Pages no longer start at opacity 0 on navigation; they appear at full
  opacity with a 6 px rise (dropped when motion is reduced). Before, every
  navigation blanked the page for 170–970 ms.
- In 3D mode the SVG hourglass no longer appears first. The 3D code is
  preloaded in an idle moment after sign-in (skipped with Data Saver) and
  renders synchronously once loaded; until then, and while its shaders
  compile, the ring holds an empty box of the same size. The SVG remains for
  the 2D setting, motion off, missing or failed WebGL, a lost context, and a
  failed download (which is retried on the next visit).
- Shaders compile with `compileAsync` (`KHR_parallel_shader_compile`) before
  the first draw, and production builds skip three's synchronous shader
  info-log checks. Main-thread blocking when opening the Timer or Focus Mode
  roughly halved (e.g. Timer → Focus Mode 742 → 321 ms of long tasks in Edge).
  Creating the WebGL context (about 50 ms) and the studio environment remain
  per mount; the first visit in a fresh browser profile also pays the GPU
  driver's cold shader compile.
- The heatmap's 365 day cells pop in with one CSS keyframe instead of a JS
  animation each.

### D-043 One persistent 3D hourglass per signed-in session

- The Timer and Focus Mode share one 3D hourglass. `HourglassHost` (in the
  signed-in layout) owns the R3F canvas in a fixed container element that is
  moved into whichever view's slot is showing. Navigating no longer throws
  away the WebGL context, compiled shaders and studio environment; before,
  every visit rebuilt them and the ring stood empty for 0.67–0.91 s.
- While no slot is showing, the container is detached from the page and the
  frame loop is `never`: it draws nothing and uses no GPU time. One idle
  WebGL context stays allocated for the rest of the signed-in session.
- On every move a layout effect sizes the canvas to its new slot and draws
  one frame synchronously, so the hourglass is already in place on the
  first painted frame; the sand snaps to the current level instead of
  animating from where it was parked.
- The scene graph mounts one task after the context is created rather than in
  the same task. In an interleaved A/B in hardware Edge the worst long task
  on a first visit dropped from 633–1146 ms to 342–610 ms in a brand-new
  profile and from 158–189 ms to 63–109 ms in a returning one, with the same
  time to first paint.
- The 2D setting, motion off, a lost WebGL context or a failed load release
  the scene and show the SVG at once; the next 3D visit builds a fresh one,
  which Focus Mode then shares.
- Remaining limit: the first Timer visit of a signed-in session still has to
  create the context and compile shaders, and Chrome's synchronous
  drawing-buffer checks wait on a GPU process that is busy rastering the new
  page. That costs about 1 s on desktop and 1.6 s on a phone layout in a
  brand-new profile, much less once the browser's shader cache is warm. A
  worker `OffscreenCanvas` warm-up was tried and rejected: it stalled the page
  for 210–230 ms itself.
- The sound unlock creates an `AudioContext` on the first click or key press
  (150–530 ms on Windows). It is left as is because moving it risks breaking
  audio unlocking on Safari and iOS.
