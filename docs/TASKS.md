# FocusFlow — Task list

Status legend: `[x]` done · `[ ]` pending · `[~]` partially done (see note).
Each phase ends with: production build, lint, tests, manual browser check,
docs update and a commit.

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

- [ ] Firebase init from env vars, `.env.example`, emulator wiring + badge
- [ ] Google sign-in (popup with redirect fallback), sign-out, persistence
- [ ] Protected routes, unconfigured-Firebase setup screen
- [ ] Profile (avatar, name) in shell; user profile document
- [ ] Firestore security rules + rules tests

## Phase 3 — Categories

- [ ] Category CRUD with name, description, color, icon, target, active flag
- [ ] Nested categories (max depth 4), move under another parent
- [ ] Tree UI with expand/collapse and per-node actions
- [ ] Soft delete with confirmation preserving history
- [ ] Start timer from a category
- [ ] Unit tests for tree logic

## Phase 4 — Timer

- [ ] Timestamp-based pure timer engine + tests
- [ ] Persisted store with refresh recovery and multi-tab sync
- [ ] Pomodoro mode (focus / short / long, long-break interval) and custom durations/presets
- [ ] Controls: start, pause, resume, reset, skip, switch phase
- [ ] Category picker, progress ring, session dots
- [ ] Global mini timer widget, keyboard shortcuts

## Phase 5 — Sessions & history

- [ ] Session recording (completed / partial) with daily summary aggregates
- [ ] History page: list, filters, search, daily summaries
- [ ] Notes, manual add, corrections, delete
- [ ] Rebuild statistics from sessions

## Phase 6 — Heatmap

- [ ] Year grid with configurable thresholds and week start
- [ ] Tooltip + detail popover with category / subcategory breakdown
- [ ] Year navigation, legend, keyboard access

## Phase 7 — Analytics & goals

- [ ] Dashboard metrics (today/week/month/year, sessions, streaks, average)
- [ ] Charts: donut, weekly, monthly, daily trend; view switcher
- [ ] Goals: daily, weekly, per-category with progress and messages
- [ ] Weekly report page with week navigation + dashboard summary card

## Phase 8 — Hourglass, transitions, sound, polish

- [ ] 3D hourglass (R3F) + SVG fallback + capability detection
- [ ] Completion celebration animation
- [ ] Synthesized focus / break sounds, volume, previews, custom files
- [ ] Browser notifications (optional), goal + streak milestone notifications
- [ ] Ambient focus mode with ambient soundscapes

## Phase 9 — Settings, journal, export, extras

- [ ] Full settings page (appearance, timer, sound, productivity, account)
- [ ] Daily journal
- [ ] CSV / JSON export
- [ ] Productivity insights from real data

## Phase 10 — Testing, performance, deployment

- [ ] Firestore rules tests in CI
- [ ] Playwright end-to-end tests against emulators
- [ ] Performance pass (bundle, lazy loading, 3D budget)
- [ ] GitHub Actions CI + deploy to Firebase on `main`
- [ ] Deployment guide
