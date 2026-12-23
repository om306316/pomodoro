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

All chimes and ambient soundscapes (rain, fireplace, white noise, forest) are
synthesized with the Web Audio API — no third-party audio files, no licensing
questions, no network fetches. Users can pick a custom audio file per event;
it is stored only on that device (IndexedDB).

### D-013 History search is client-side

Firestore has no full-text search. History loads sessions for a date window
(30 days by default, extendable) and filters/searches notes and category names
in memory.

### D-014 Local Java for emulators
The Firestore emulator needs Java 21+. On the development machine a portable
Temurin JDK was unpacked into the user profile (no system install, no PATH
change); scripts locate Java via `JAVA_HOME` or `PATH`. CI uses
`actions/setup-java`.

### D-015 Windows static-export workaround
Next.js 16.5.2 writes segment-prefetch files into nested folders on Windows
(it only normalizes `/`, not `\`), so the client router's prefetch requests
404 when the export is served locally. `scripts/fix-export-segments.mjs` runs
as `postbuild` and flattens them; on Linux/macOS (CI, deploys) it is a no-op.

### D-016 Typography and identity
Geist (UI) + Geist Mono (numbers) + Instrument Serif (display accents) give
FocusFlow an editorial, calm feel distinct from stock dashboard templates.
The hourglass brand mark and a warm "sand" accent tie the identity to the
passage of time; violet/electric-blue gradients are reserved for the brand
mark, timer ring and active states.
