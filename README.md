# FocusFlow

A premium, Pomodoro-based personal study and productivity command center:
a timestamp-accurate focus timer, nested study categories, a GitHub-style
focus heatmap, honest analytics, goals, a weekly report, a daily journal and an
ambient focus mode — built with Next.js, Tailwind CSS, shadcn/ui, Motion,
Recharts, React Three Fiber and Firebase.

> **Status:** Phases 1–10 and the visual verification phase are implemented,
> and the app is live on Firebase Hosting (project `pomodoro-23910`, Google
> sign-in, Firestore in `asia-south1`). Local emulator-backed E2E tests and the
> Firestore rules suite (29/29, JDK 25) pass. GitHub Actions has not run for
> this revision. See [docs/TASKS.md](docs/TASKS.md) for verification details.

## Documentation

| Document                                     | Contents                                                    |
| -------------------------------------------- | ----------------------------------------------------------- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Architecture, folder structure, runtime model, timer engine |
| [docs/DATA_MODEL.md](docs/DATA_MODEL.md)     | Firestore schema, queries, security model                   |
| [docs/DECISIONS.md](docs/DECISIONS.md)       | Decision log (including where the brief was ambiguous)      |
| [docs/TASKS.md](docs/TASKS.md)               | Completed and pending tasks per phase                       |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)     | Firebase setup, CI and gated deployment                     |

## Requirements

- Node.js 22.12+ (CI uses Node 22 LTS; local `.nvmrc` selects Node 26)
- npm 10+
- Java 21+ (25 recommended; CI uses Temurin 25) only for Firebase emulators,
  rules tests and E2E tests. firebase-tools warns that version 16 drops Java < 25.

## Getting started

```bash
npm ci
npm run dev          # http://localhost:3000
```

Without Firebase configuration the app shows a setup screen; it never shows
invented data. Choose one of the two modes below.

### Option A — your own Firebase project

1. Create a Firebase project and add a **Web app** (Project settings → Your apps).
2. Authentication → Sign-in method → enable **Google**.
3. Create a **Cloud Firestore** database (production mode) and deploy the rules:
   `npx firebase deploy --only firestore:rules,firestore:indexes --project <id>`.
4. `cp .env.example .env.local` and fill in the `NEXT_PUBLIC_FIREBASE_*` values.
5. `npm run dev`.

### Option B — local Firebase emulators (no project needed)

```bash
# .env.local
NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true
NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-focusflow
```

```bash
npm run emulators    # Auth :9099, Firestore :8080, Emulator UI :4000 (needs a JDK)
npm run dev          # in a second terminal
```

Sign in through the emulator's fake Google account picker. Emulator data is
local throw-away test data: it is persisted to `.emulator-data/` between runs,
and the app shows an **Emulator** banner the whole time so it is never confused
with real data. If Java is not on your `PATH`, set `JAVA_HOME`; the scripts add
`$JAVA_HOME/bin` automatically.

## Scripts

| Script                       | What it does                                                                                    |
| ---------------------------- | ----------------------------------------------------------------------------------------------- |
| `npm run dev`                | Next.js dev server (Turbopack)                                                                  |
| `npm run build`              | Static production export into `out/`                                                            |
| `npm run lint`               | ESLint (Next.js core-web-vitals + TypeScript rules)                                             |
| `npm run typecheck`          | `tsc --noEmit`                                                                                  |
| `npm test`                   | Unit and component tests (Vitest + React Testing Library)                                       |
| `npm run test:rules`         | Firestore security-rules tests inside the Firestore emulator (needs a JDK)                      |
| `npm run test:e2e`           | Playwright against the production export and Firebase emulators (build + Java 21+)              |
| `npm run emulators`          | Local Auth + Firestore emulators with persisted test data                                       |
| `npm run preview`            | Firebase Hosting emulator serving the built `out/` export                                       |
| `npm run format`             | Prettier                                                                                        |
| `npm run format:check`       | Check formatting without modifying files                                                        |
| `npm run lockfile:normalize` | Rewrite private-mirror URLs in `package-lock.json` to the public registry (see DECISIONS D-004) |
