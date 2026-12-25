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

- [x] Audit dependencies (R3F, Drei, three, Motion already present); React Bits evaluated → two components vendored (D-019)
- [x] Shared motion utilities: springs/presets (`lib/motion.ts`), `AnimatedNumber`, `TextReveal`, `TiltSurface`, button press/hover feedback
- [x] React Bits: `SpotlightCard` (landing features) and `Magnet` (sign-in CTA), with attribution and license
- [x] Shared 3D scene infrastructure (`components/three`): WebGL tier detection (hardware / software / none), `resolveVisualMode`, `SceneCanvas` with adaptive DPR, GPU-degraded fallback, render-on-demand when hidden or off-screen, context-loss fallback
- [x] Settings hooks for "3D effects" (Auto / 3D / 2D / Off, with a "Using: …" status line) and animation intensity

### Living Aurora background (user-directed refinement of the Phase A background)

- [x] One persistent raw-WebGL background mounted once in the root providers (never remounted per page, D-020)
- [x] GLSL aurora: 3 warped curtain layers with rims, rays, a diagonal veil, corner light and volumetric beams; violet body, electric-blue crowns, occasional cyan; hue-preserving soft clip
- [x] Sparse particle field (one draw call, GPU-animated drift, depth parallax, shimmer, cursor repulsion)
- [x] Cursor halo and parallax, eased; slow automatic drift on touch devices / without a hover pointer
- [x] Context-aware intensity: dashboard (subtle) < timer < focus mode, interpolated on route change
- [x] Smooth dark ↔ light palette crossfade; separate light palette (lavender, pale blue, faint pink, off-white)
- [x] Device-aware quality tiers (low / medium / high), 24–30 fps cap, adaptive downgrade on slow frames
- [x] Pauses when the tab is hidden; one still frame for reduced motion or software WebGL; CSS gradient fallback for setting off, animations off, no WebGL, init failure or a lost context (recovers on restore)
- [x] Persisted "Animated background" setting with a status line in Settings → Appearance
- [x] Verified in Edge with hardware WebGL: every route, sidebar readability, click-through, dark/light, reduced motion, hidden tab, context loss/restore, mobile, 12-minute sustained run (see the Phase A notes below)
- [x] Readability pass: `aurora-scrim` behind text that sits directly on the aurora (page headers, landing hero and brand), denser glass and bars, opaque emulator banner, softer crown peak and light-mode coverage, `--subtle-foreground` and light `--warning` raised to AA (scrims later replaced by colour and a hairline, D-037)
- [x] Re-check the timer scene on the finished Timer screen (Phase 4): readability with the real timer UI and the contrast audit (0 failures; minute labels get local scrims, later replaced per D-037); dashboard ↔ timer navigation in the recording
- [x] Re-check the focus scene on the finished Focus Mode screen (Phase 8), including the contrast audit

**Phase A verification notes.** Rendering backend: hardware WebGL, ANGLE
(Qualcomm Adreno X1-85, Direct3D 11), in both headed and headless Edge. At
1440×900 the aurora renders a 648×405 buffer at the 30 fps cap with 140
particles, about 0.1–0.3 ms of main-thread time per frame and no quality
downgrades. One canvas survives client navigation, and the scene uniforms ease
between routes. The canvas has `pointer-events: none` and controls stay
clickable. Behaviour under each condition:

| Condition           | Result                                   |
| ------------------- | ---------------------------------------- |
| Setting off         | static gradient, canvas removed          |
| Reduced motion      | one still frame, 0 frames/2 s            |
| Hidden tab          | paused, 0 frames/3 s                     |
| Forced context loss | CSS layer shown, then rebuilt on restore |
| Mobile 390×844      | low tier, 45 particles, 24 fps           |

**Readability audit.** Every visible text run on 7 screens was checked in
both themes, at desktop and mobile sizes: 20 points across the aurora cycle,
plus the cursor halo on desktop. Before the readability pass, 165 of 672 runs
failed and the worst regular-copy ratio was 1.0:1. After it, 0 of 644 fail:
regular copy is at least 4.84:1 and large text at least 3.96:1. The Settings
subtitle and the mobile Focus Timer subheading, the two frames flagged in
review, now measure 5.61:1 and 5.69:1 or better.

**Phase 8 follow-up.** 120 composited screenshots covered the Settings subtitle,
Timer copy and full Focus Mode screen at 20 motion points in both themes on a
390×844 viewport. Across 34 visible text runs, regular-copy contrast remained
at least 4.82:1; the minimum was the Focus Mode exit control in light theme.
The previously flagged Settings subtitle measured 5.64:1 (dark) and 5.70:1
(light). The exit control uses a near-opaque local surface to retain AA over
the brightest aurora frames.

## Phase 3 — Categories

- [x] Category CRUD with name, description, color (14 swatches + custom), curated icon (48 Lucide icons), optional target hours per day/week/month, active flag, creation date
- [x] Nested categories (max depth 4), move under another parent (whole subtree path rewritten in one batch)
- [x] Glass category cards with cursor tilt, illumination in the category color, animated border, spring expand revealing subcategories, stats and Start Focus [V-E]
- [x] Soft delete with confirmation preserving history, cascade to subcategories, Undo toast
- [x] Start timer from any category or subcategory (`/timer/?category=…`; the timer consumes it in Phase 4)
- [x] Unit tests for tree logic, templates and stats; CRUD + nesting tests against the emulator and rules
- [x] Optional starter templates on the empty page (explicit click only; D-022)
- [x] Real per-category statistics (today / week / month / all time / target progress) from `dailySummaries.byNode`; empty until sessions are recorded (Phase 5)

**Phase 3 verification notes.** Tests: Vitest 36/36 (tree, templates, stats,
dates, formatting), and the rules suite 25/25 run locally against the
Firestore emulator (18 rules tests plus 7 repository CRUD/nesting tests that
go through the real security rules: create with paths, edit + subtree move,
rejecting a fifth level and cycles before writing, soft delete + restore,
active toggle, template, cross-user denial). Browser (real Edge, emulator
build, fresh user), 25 scripted checks, all passing, with no console errors:
template creates 13 documents, empty name rejected, root created with color
and target, fourth level created and fifth blocked, Amazon (with DSA › Arrays)
moved under another root with all paths rewritten in Firestore, keyboard
expand, Start focus link and navigation, deactivate + “Hide inactive”, delete
dialog wording, 9 of 15 documents soft-deleted and kept, Undo restores all,
hover tilt (`matrix3d`), 0 px horizontal overflow on mobile with a card
expanded. Contrast audit on Categories (empty, grid and expanded card, both
themes, desktop and mobile, 20 aurora cycle points + cursor halo): 0 failures,
worst regular copy 4.73:1. The expanded card uses a denser fill (94%) so long
text stays at AA over the brightest frames.

## Phase 4 — Timer

- [x] Timestamp-based pure timer engine + tests (27 engine tests: accuracy, pause/resume, late wake-ups, auto-start grace, partial/discarded early ends, Undo, cycle rules, locks, parsing)
- [x] Persisted store with refresh recovery and multi-tab sync (Web Locks + newest-rev reads; 8 store tests incl. a single completion across two tabs) (D-025)
- [x] Pomodoro mode (focus / short / long, long-break interval from settings) and custom durations (1–240 min, ±5 stepper) with presets saved to settings (D-024)
- [x] Controls: start, pause, resume, reset (confirmed when ≥1 min of focus), skip / end session (partial + Undo), switch phase (confirmed during focus)
- [x] Category picker (selectable categories only, locked during focus), `?category=` hand-off from category cards, cycle dots, today's counters (fed by Phase 5's recorder)
- [x] Completion: phase ends at its real end time, synthesized Web Audio sound, toast with the next action, settled hourglass + full ring, one-line summary, document-title countdown (D-026)
- [x] Real 3D hourglass: lathe glass with reflections, dark chrome frame, glowing violet sand whose volume tracks progress exactly, GPU-instanced falling grains; flows when running, stops and drains on pause, settles on completion, turns over for the next phase (blue sand for breaks) [V-B] (D-027)
- [x] Cursor parallax, hover highlight, gentle sway and float; all off under reduced motion [V-B]
- [x] SVG hourglass fallback with the same volume maths (2D setting, software WebGL, degraded GPU, lost context); "Off" hides it
- [x] Orbital timer: tick ring, glowing gradient progress arc with head, rotating dashed/faint orbits with satellites, tilted 3D orbits around the hourglass, floating minute labels, particles; spin pauses with the timer, completion pulse [V-C]
- [x] More immersive aurora on the timer page (timer scene) [V-C]
- [x] Global floating mini timer (every other page, above the mobile bottom bar), keyboard shortcuts (Space/K, R, S, 1–3) (D-029)
- [x] Fixed: GPU wrongly marked "degraded" after ~12 s of good frames (D-028)

**Phase 4 verification notes.** Unit tests: Vitest 77/77 (35 new timer and
6 new hourglass geometry tests). Typecheck, lint and production build pass.
Browser: real Edge against the emulator build, with hardware WebGL (ANGLE,
Qualcomm Adreno X1-85, Direct3D 11). Two scripted runs passed 54/54 and 25/25
checks, with no console errors apart from a THREE.Clock deprecation warning
that comes from inside React Three Fiber:

- **Accuracy:** the countdown stays within ±1 s of the wall clock. A 1-minute
  session completed at 60.06 s. Sand drawn at 5/15/30/45 s was within 0.004 of
  true progress.
- **Refresh recovery:** reloads at 25/50/75% resumed within ±1.5 s, with the
  sand at the same level.
- **Pause and resume:** pause freezes both the countdown and the sand (the
  stream drains), and resume excludes the paused time.
- **Completion:** settled sand, full ring, toast and summary line, then the
  hourglass turns over into the blue break sand.
- **Guarded actions:** the reset confirmation; End session with Undo
  (record withdrawn, session restored as paused); the partial record keeps its
  category path.
- **Sync and hand-offs:** start and pause propagate between two tabs. The
  `?category=` hand-off works, presets save to and are removed from Firestore,
  and the mini timer pauses and links back.
- **Keyboard:** 1/2/3, Space on a focused button and K all behave.
- **Rendering:** 3D is capped at 29 fps idle and 54.5 fps running, and the
  render loop stops in a hidden tab while the timer keeps counting. Reduced
  motion gives a static 3D hourglass redrawn about once a second; the 2D and
  Off settings work.
- **First load:** the SVG hourglass covers the ring until the 3D canvas has
  drawn its first frame, then crossfades. On cold loads (empty cache), 0
  animation frames had an empty ring on Pixel 7 or desktop; the canvas
  painted after 0.8–2.2 s. The recording had shown about 0.5 s of empty ring
  before this fix.
- **Countdown:** the old digit leaves before the new one rolls in, so frames
  never show two digits overlapping (sampled across ticks; the recording had
  shown overlapping digits).
- **Layout:** no horizontal overflow on mobile (dark and light). Start stays
  above the fold at 390×664, 1280×720, 1366×657, 1536×750, 1440×900,
  1920×969 and 1024×768. At 360×640 it is only covered by the dev-only
  emulator banner.

The timer-page contrast audit (dark and light, desktop and mobile, 20 aurora
points plus the cursor halo) has 0 failures in 206 text runs. The only flag
is the category select's disabled state while categories load, which is
exempt as an inactive control. Recordings of the real app are in the session
files.

## Phase 5 — Sessions & history

- [x] Session recording (completed / partial) with daily summary aggregates (`completedPomodoros`, `byNode`)
- [x] History page: list, filters, search, daily summaries
- [x] Notes, manual add, corrections, delete
- [x] Rebuild statistics from sessions (Settings → Data)

**Phase 5 verification notes.** Vitest 82/82; Firestore rules/repository tests
29/29 against the local emulator with JDK 25; production build, typecheck,
lint and changed-file formatting checks pass. Headless Edge against the
emulator build verified a manual entry, note edit, correction across dates
with adjusted totals, deletion, search/status/date filters, a completed
one-minute custom timer (1m focused, 0 completed Pomodoros), and the Settings
rebuild confirmation. Test records were kept in the local emulator only.

## Phase 6 — Heatmap

- [x] Year grid with configurable thresholds and week start
- [x] Tooltip + detail view with category / subcategory breakdown
- [x] Year navigation, legend, keyboard access
- [x] Appearance animation, threshold-based intensity, hover illumination, anchored tooltip, glow on high days, transition into a daily detail view [V-E]

**Phase 6 verification notes.** Vitest 88/88; Firestore rules/repository
tests 29/29 against the local emulator; typecheck, lint, production build and
changed-file formatting pass. Headless Edge exercised the production export
against the transient `demo-focusflow` Auth/Firestore emulators: a 36-minute
manual session under a root category and subcategory appeared in the correct
year, tooltip and daily breakdown; the default threshold rendered level 1,
then changing the first threshold to 0.5 hours updated it to level 2. Week
start changed to Sunday, arrow navigation moved to the adjacent date, previous
year showed 365 cells, dark/light palettes switched correctly, and the 390px
mobile page had no horizontal overflow. No browser errors. Test records were
emulator-only; no real Firebase project or production data was used.

## Phase 7 — Analytics & goals

- [x] Dashboard metrics (today/week/month/year, sessions, streaks, average)
- [x] Charts: category + subcategory donuts, weekly, monthly, daily trend; view switcher
- [x] Goals: editable daily and weekly targets, per-category (incl. intermediate nodes) progress and messages
- [x] Weekly report page with week navigation + dashboard summary card
- [x] Animated counters, productivity rings, glass cards, responsive chart cards [V-E]

**Phase 7 verification notes.** Vitest 96/96; typecheck, lint, formatting and
production build pass. Headless Edge against the production export and local
Auth/Firestore emulators verified a real 45-minute manual session under a
root category and nested subcategory, daily/weekly goal edits, category-goal
progress for both hierarchy levels, daily/weekly/monthly chart switching,
category/subcategory donut switching, previous/current week navigation,
dark/light chart rendering, and zero horizontal overflow at 390px. No
browser-console or page errors. Test records were emulator-only; no real
Firebase project or production data was used.

## Phase 8 — Focus mode, completion, sound, polish

- [x] SVG hourglass fallback for weak GPUs / no WebGL / 3D disabled
- [x] Session completion: sand stops, particle burst, ring completes, message with category + duration, sound; softer break variant [V-D]
- [x] Synthesized focus / break sounds, volume, previews, custom files
- [x] Browser notifications (optional), goal + streak milestone notifications
- [x] Cinematic full-screen focus mode with hourglass + orbital timer, controls, particles; exit keeps timer state [V-D]
- [x] Ambient sounds: rain, fireplace, forest, white noise, ocean waves; volume + mute [V-D]
- [x] Micro-interactions throughout (buttons, nav, cards, modals, toasts, dropdowns, theme switch) [V-E]

**Phase 8 verification notes.** Vitest 97/97; Prettier, typecheck, ESLint and
production build pass, including the static `/focus/` route. Headless Edge on
the local Auth/Firestore emulators verified Focus Mode entry/exit through
client navigation: the timer stayed running, one aurora canvas and its renderer
survived both route changes, and Escape returned to the Timer. At 390×844 there
was no horizontal overflow in light mode; dark desktop and light mobile
screenshots are in the session files. A 90-second Focus Mode run at 1440×900
held 29.5–29.7 fps at high quality, with a 648×405 aurora buffer, 140
particles, 0.14–0.16 ms frame-issue CPU time and no quality downgrades. The
moving clip is `files/phase8/focus-mode-aurora.webm`.

The browser checks also covered custom audio upload, preview, emulator
persistence and removal; ambient-ocean preview; optional notification
permission and goal/streak controls; the static-gradient switch; and Reduced
motion in Focus Mode (0 additional background frames over 2 seconds). No page
errors were observed. All test users and settings were emulator-only. The
dedicated rules suite and committed Playwright/CI setup are recorded under
Phase 10 below.

## Phase 9 — Settings, journal, export, extras

- [x] Full settings page (appearance incl. 3D toggle + animation intensity, timer, sound, productivity, account)
- [x] Daily journal
- [x] CSV / JSON export
- [x] Productivity insights from real data

**Phase 9 verification notes.** Prettier, TypeScript, ESLint, all 107 Vitest
tests and the optimized static production build pass; `/journal/` is included
in the export. Headless Edge against the local Auth/Firestore emulators saved
and reloaded timer/productivity preferences and a journal entry, downloaded
both export formats, and confirmed the JSON backup contains those persisted
records. The unit suite verifies populated CSV ordering, quoting and formula
neutralization. At 390×844, the Journal has no horizontal overflow. With no
sessions recorded, dashboard insights show the explicit no-data state and no
sample metrics; the browser run reported no page or console errors. All test
data was emulator-only. The dedicated rules suite and committed Playwright/CI
setup are implemented and recorded under Phase 10 below.

## Phase 10 — Testing, performance, deployment

- [x] Firestore rules tests: 29/29 locally (JDK 25) and a CI job (Temurin 25)
- [x] Playwright end-to-end tests against emulators
- [x] Performance pass (bundle, lazy loading, 3D budget)
- [x] GitHub Actions CI + gated Firebase deployment workflow for `main`
- [x] Deployment guide

**Phase 10 verification notes.** Prettier, ESLint, TypeScript, all 107 unit
tests and the final optimized static production build pass. The local
Playwright suite passes 3/3 tests against the production export and local
Auth/Firestore emulators: journal save/reload, timer start/pause/resume and
mobile width checks on all 10 signed-in routes at 390 px, with no page errors.
The Firestore rules suite (`npm run test:rules`) passes 29/29 in 3 files
locally with the user-scoped JDK 25 set via `JAVA_HOME`, run on isolated
emulator ports alongside the running development emulators. The workflow
installs Temurin 25 for the rules and E2E jobs (firebase-tools 15 accepts
Java 21 but warns that version 16 requires 25); GitHub Actions has not been
run for this revision. No
Firebase project or production credentials were provided, so no deployment
was attempted. The deploy job skips until the documented project variables
and Workload Identity Federation secrets are added.

The dashboard's generated HTML references 30 JavaScript files (2.31 MB total,
uncompressed). `Hourglass3D` remains a separate `React.lazy` import; the
shared aurora is a single raw-WebGL renderer. In a 15-second hardware-WebGL
timer run at 1440×900, the aurora held 29.97 fps at high quality, rendering
648×405 with 140 particles; frame-issue CPU time was 0.10–0.13 ms and there
were no quality downgrades.

## Phase F — Visual verification & optimization [V-F]

- [x] Rendering optimization (instancing, DPR caps, adaptive quality, frameloop on demand)
- [x] Responsiveness and mobile check
- [x] Reduced-motion and fallback rendering check
- [x] Hardware vs software WebGL verification, recording/frame sequence of the hourglass
- [x] Regression check of all existing features

**Phase F verification notes.** The final mobile route sweep covered Dashboard,
Timer, Focus Mode, Categories, Heatmap, Analytics, Weekly Report, Session
History, Journal and Settings at 390×844; all stayed within the viewport and
reported no page errors. The sweep found a 10 px Timer overflow from the tilted
orbital planes; `.orbit-stage { overflow: clip }` fixes it, and the E2E test
guards against recurrence. Edge reported hardware WebGL 2 on the Qualcomm
Adreno X1-85; forced SwiftShader reported software WebGL 2 and selected the
SVG hourglass fallback. Reduced motion selected the still background mode
with no continuing animation frames. The recorded timer/aurora clip and 2D
fallback screenshot are `files/phase10/focusflow-timer-aurora.webm` and
`files/phase10/timer-2d-fallback.png` in the session files. Earlier focused
checks in Phases A and 8 cover the 12-minute sustained run, dark/light themes,
Focus Mode transitions, hidden-tab pause, and contrast.

## Post-launch — Timer and Focus Mode fit one screen

- [x] Prominent **Focus mode** button at the top right of the Timer page (replaces the small link under the controls)
- [x] Timer page and Focus Mode fit a laptop/desktop viewport without page scrolling; ring, hourglass and digits scale with viewport height
- [x] E2E regression test at 1280×720 (no scrolling, top-right entry, controls fully visible)

**Verification notes.** Before the change, at 1280×720 Focus Mode overflowed
by 352 px (controls ended at y = 968) and the Timer page by 87 px. After it,
both pages have 0 px of vertical overflow at 1280×720, 1366×768, 1440×900,
1536×864 and 1920×1080, measured in the local emulator build (which includes
the 28 px emulator banner). The Timer ring is 340–480 px and the Focus Mode
ring 338–576 px across those sizes. In Custom mode at 1280×720 the page still
does not scroll; the setup panel scrolls 16 px internally only in the emulator
build. On a 390 px phone, Start stays above the tab bar at 390×844 and
390×664. Prettier, ESLint, TypeScript, 107 unit tests and 4/4 Playwright tests
pass. Timer logic is unchanged.

## Post-launch — Focus Mode fullscreen and smoother countdown digits

- [x] Fullscreen toggle (like F11) in the Focus Mode header with an **F** shortcut; Esc leaves only fullscreen; leaving Focus Mode leaves fullscreen; hidden where unsupported (D-034)
- [x] E2E test: enter via button, exit via the browser, re-enter via **F**, exit Focus Mode, while a running timer stays running and the overlay never scrolls
- [x] Countdown restyled: Geist Light with tabular figures, plain zeros, rounded colon dots, themed fill and soft glow, motion-aware per-digit glide (D-035)
- [x] Mini timer and other Timer/Focus Mode numerals use the same sans with tabular figures

**Verification notes.** In headless Chromium with a real Fullscreen API
request, `document.fullscreenElement` was set and Focus Mode had 0 px of
vertical overflow at 1920×1080 and 1366×768. After the browser exited
fullscreen, Focus Mode stayed open at `/focus/`. With `fullscreenEnabled`
false the button is not rendered. Before/after countdown screenshots cover
Timer and Focus Mode in dark and light themes on desktop and a 390 px phone.
Digit contrast measured 14.3–15.1:1 (16.2–16.9:1 for the heavier mono
before). With reduced motion, changing digits had `transform: none`
(crossfade only) and the colon breath stopped. The 0 px overflow from D-033
still holds at all five desktop sizes. Prettier, ESLint, TypeScript, 107 unit
tests and 5/5 Playwright tests pass. Timer logic is unchanged.

## Post-launch — fullscreen entry, no dark patches, mobile menu, running cat

- [x] Clicking **Focus mode** enters browser fullscreen in the same gesture; direct loads stay windowed without an error (D-036)
- [x] Ring's top "0" label clears the phase tabs by 12–21 px on the Timer page and in Focus Mode (D-036)
- [x] Removed every blurred dark scrim and minute-mark halo; text on the aurora uses theme-aware colours with a crisp hairline instead (D-037, supersedes D-021 scrims)
- [x] Hamburger menu on phones with every destination including Settings (D-038)
- [x] Running-cat progress track on the Timer page and in Focus Mode, driven by the engine's timestamps (D-039)
- [x] E2E: fullscreen entry, marker clearance and no halos, mobile menu, cat start/pause/resume/refresh/finish/skip

**Verification notes.** Tab-to-"0" clearance went from −2.9 to −0.6 px at most
sizes (33.8 px only at 1920×1080) to 12–20.8 px at 1280×720, 1366×768,
1440×900, 1536×864, 1920×1080, 390×844 and 390×664, with 0 px overflow at
every desktop size in both views. In headless Edge with the hardware 3D
hourglass, a real 1-minute session moved the cat within 0.0002 of engine
progress, froze it on pause, resumed from the same point, restored it after a
reload, showed the same position in fullscreen Focus Mode, and on natural
completion rested it exactly at the right end (runner right 876 = track right
876). Skipped focus and skipped breaks returned it to the left. Reduced motion
removed the gait. The contrast audit's results are in D-037. Prettier, ESLint,
TypeScript, 107 unit tests and 7/7 Playwright tests pass. Timer logic is
unchanged.

## Post-launch — seated pause cat and bug sweep

- [x] Paused timer: the cat sits still (upright chest, folded haunches, paws on the track, tail on the ground) at the paused position instead of freezing mid-stride; Resume runs on from the same spot (D-039)

**Verification notes (cat).** In Edge with real 1-minute focus and short-break
sessions: pausing showed the seated figure (opacity 1, running figure 0, no
gait animation) at the same progress and pixel position 1.5 s later, after a
reload, and in fullscreen Focus Mode; Resume returned to the running figure
from that progress. Light theme (break), dark theme and a 390×844 phone with
reduced motion all showed the seated pose. Before/after crops are in the
session evidence folder. The cat E2E test now asserts the seated pose.

- [x] Focus Mode no longer hides confirmation dialogs: it sits below z-50 dialogs, tooltips and toasts (D-041)
- [x] Session corrections subtract the stored session inside the transaction; untouched editor fields keep their exact recorded values (D-040)
- [x] History drops records deleted elsewhere, keeps loaded older pages, and offers "Load 50 older sessions" when a filter has no loaded matches (D-040)
- [x] Journal entries older than the latest 180 load on demand and can't be blanked by an edit (D-040)
- [x] Per-user providers remount when the signed-in account changes (D-040)
- [x] Outbox writes each queued session independently; permanent rejections stay queued, unchanged, with one notice (D-040)
- [x] Short phones (390×664, 375×667, 360×640) keep Start and the cat above the tab bar (D-039)
- [x] Export, date keys and streaks spot-checked: no defects found

**Verification notes (bug sweep).** Each defect was reproduced first, then
re-checked in Edge against the emulators:

- The phase-switch dialog in Focus Mode is now the topmost element and
  clickable; before, the canvas covered it.
- A new rules-emulator test shows a stale editor copy changing a 35 min day
  to 30 min before the fix and 35 min after.
- A new component test blanked an old journal field before the fix.
- An in-place switch to account B showed account A's running timer before;
  now B's timer is idle.
- With 60 seeded sessions, History showed 50 plus Load More. A zero-match
  search offered "Load 50 older sessions" and found the older match, and a
  deletion made elsewhere disappeared live while the older page stayed.
- An outbox holding a more-than-24-hour record followed by a valid one wrote
  the valid one; the rejected record stayed queued byte-for-byte with a
  single notice.
- At 390×664 Start's clearance above the tab bar went from −4.5 px to
  +63.5 px and the cat's from −42.6 px to +25.4 px; 360×640 is +55.5 and
  +17.4 px.

## Post-launch — smooth navigation and the 3D hourglass

- [x] Pages stay fully opaque while navigating (6 px rise only) (D-042)
- [x] 3D mode never shows the SVG hourglass first; the 3D code is preloaded when idle and renders as soon as it's compiled (D-042)
- [x] Shaders compile without blocking the page; production skips synchronous shader-log reads (D-042)
- [x] Focus Mode: backdrop at once, shell hidden and inert underneath, no mini timer behind it (D-041)
- [x] Heatmap cells pop in with CSS instead of 365 JS animations (D-042)

**Verification notes (smoothness).** Production build, hardware Edge
(Adreno X1-85, D3D11), sampled every animation frame for 3 s after each
navigation; desktop 1440×900 and phone 390×844:

- **Page opacity:** dropped to 0.001 on every navigation before; now it never
  drops below 1.
- **SVG hourglass:** before, it showed for 0.7–2.2 s before the 3D one
  (Timer, Focus Mode in and out); now no SVG frames appear on any route.
- **Long tasks (desktop):** Timer → Focus Mode 742 → 291 ms; Focus Mode →
  Timer 443 → 202 ms; repeat Timer visit 213 → 156 ms; Heatmap 206 → 111 ms.
  Phone: Focus Mode 506 → 230 ms; first Timer visit 449 → 223 ms.
- **Focus Mode:** the mini timer mounted under it for 204 frames and 16
  controls behind it were tabbable; now 0 and 0, and the shell is never
  visible under it.
- **Limit:** the first Timer visit in a fresh browser session still pays
  about 0.5 s to create the browser's first WebGL context and about 0.25 s
  of cold driver shader compilation; repeat visits cost about 50 ms and 26 ms.
- **Evidence:** before/after frame strips and the probe output are in the
  session evidence folder.

## Post-launch — one persistent hourglass, single exit, Android app link

- [x] The Timer and Focus Mode share one prepared 3D hourglass; it is moved, not rebuilt, and draws nothing while no view shows it (D-043)
- [x] The 3D scene builds one task after its WebGL context, halving the worst first-visit stall (D-043)
- [x] In fullscreen, Focus Mode's header has a single "Exit focus mode" button, which leaves fullscreen too (D-034)
- [x] Hosting serves `/.well-known/assetlinks.json` for the Android app `com.om306316.focusflow`
- [x] E2E: the same canvas comes back in Focus Mode and on a return visit, and nothing draws while parked (the test fails without the host)

**Verification notes.** Production build against the emulators, hardware
Edge, destination-only probe (the page after the click, the wrapper's
painted state and effective visibility, and gaps between animation frames),
desktop 1440×900 and phone 390×844 with a running timer and real fullscreen:

- **Empty ring:** on repeat Timer visits and Timer ↔ Focus Mode it went from
  0.67–0.91 s to 0 on both layouts.
- **Largest frame gap, same transitions:** desktop 267–425 ms → 40–134 ms;
  phone 290–501 ms → 54–110 ms.
- **First Timer visit, brand-new profile:** desktop empty ring 2.25 → 1.0 s and
  largest gap 1783 → 380 ms; phone 2.53 → 1.62 s and 2021 → 609 ms.
- **Other routes:** Analytics, Heatmap, Weekly Report, History, Journal,
  Categories, Dashboard and back/forward stayed fully opaque, with no SVG
  frames and at most one 3D canvas. Rapid navigation ending on the Timer
  showed the painted scene and the running session. No page errors.
- **Modes:** reduced motion keeps the shared canvas on demand; 2D, motion off
  and a lost context show the SVG at once; a theme change while parked is
  correct on the first frame back.
- **Fullscreen header:** one tab stop in fullscreen (Exit focus mode), which
  returns to the Timer, leaves fullscreen, and keeps a running or paused
  session as it was. Windowed still offers Fullscreen and Exit.
