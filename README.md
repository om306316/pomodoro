# FocusFlow

**A calm, Pomodoro-based study and productivity command center.**

FocusFlow pairs a timestamp-accurate focus timer with nested study categories,
a GitHub-style focus heatmap, honest analytics, goals, a weekly report, a
daily journal and an immersive full-screen Focus Mode. Every number comes
from your own recorded sessions; the app never shows sample or invented data.

**Live app:** <https://pomodoro-23910.web.app> (sign in with Google)

---

## Contents

- [Features](#features)
- [Using FocusFlow](#using-focusflow)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Quick start](#quick-start)
- [Environment variables](#environment-variables)
- [Scripts](#scripts)
- [Testing](#testing)
- [Deployment](#deployment)
- [Android APK](#android-apk)
- [Troubleshooting](#troubleshooting)
- [Documentation](#documentation)

## Features

### Focus timer

- **Pomodoro mode** (25 / 5 / 15 min, a long break after every 4 focus
  sessions) and **Custom mode** (1–240 min) with saved presets such as
  "Deep work 45m". All durations are configurable in Settings.
- Start, pause, resume, reset, skip or end early, and switch between focus,
  short break and long break.
- **Timestamp-based engine.** The countdown is computed from stored timestamps,
  not a ticking counter. It stays exact in background tabs, survives a page
  refresh or browser restart, and recovers after the computer sleeps. Several
  open tabs stay in sync, and a phase is recorded only once.
- An orbital progress ring with minute marks around a **3D hourglass** (React
  Three Fiber) whose sand drains with the session. The Timer and Focus Mode
  share one prepared scene, so it is already in place when you switch.
  Devices without WebGL, or with a struggling GPU, get a lightweight SVG
  hourglass instead.
- A small **running cat** on a track below the controls moves with real
  elapsed time. When you pause, it sits down right where it stopped, and it
  lies down at the finish line when a session completes naturally. Skipped
  or reset sessions send it back to the start.
- Gentle synthesized chimes for focus and break completion (or your own audio
  file), completion animations, optional browser notifications, and an
  optional auto-start for breaks or focus.
- A compact **mini timer** follows you around the app while a session runs.

### Focus Mode

- A distraction-free, full-screen view with a large timer, the current
  category, the hourglass, the cat and minimal controls.
- Clicking **Focus mode** opens it in browser fullscreen in the same click.
  In fullscreen the only header button is **Exit focus mode**, which leaves
  both. **F** toggles fullscreen, **Esc** leaves only fullscreen, and a
  **Fullscreen** button appears while windowed. Leaving Focus Mode never
  changes the timer.
- Optional ambient soundscapes (rain, fireplace, forest, white noise, ocean),
  synthesized locally with adjustable volume.

### Categories

- Create, edit and delete study categories with a name, description, colour,
  icon, optional target hours and an active/inactive status.
- **Nested categories up to 4 levels** (for example
  `Company Preparation › Amazon › DSA › Graphs`), with optional starter
  templates you can add with one click.
- Start a timer directly from any category or subcategory.
- Deleting a category asks for confirmation and **keeps history**. Past
  sessions keep their original category names in history, analytics and the
  heatmap.

### Session history

- Every focus session is recorded with start and end times, focused and
  configured duration, completion status, mode, category path and notes.
- Filter by category or date, search, see daily summaries, add notes, and
  manually add or correct a past session.
- Only focus time counts. Breaks never count as study time. A session ended
  after at least one minute is saved as **partial**: its time counts, but not
  as a completed Pomodoro. Reset sessions are not recorded.

### Heatmap, analytics and goals

- A **year-long contribution heatmap** with configurable intensity
  thresholds. Hover or tap a day for its total time, session count and a
  category and subcategory breakdown. Navigate between years.
- A **dashboard** with time today, this week, this month and this year,
  completed sessions, current and longest streak, average daily focus, goal
  progress and a weekly summary card.
- **Analytics** with daily, weekly and monthly trends and category
  distribution charts.
- **Weekly report** with totals, the daily breakdown, the most productive
  category, a comparison with the previous week, goal completion and streaks.
  You can browse previous weeks.
- **Goals and streaks:** daily, weekly and per-category targets. A day with
  any focus time counts toward a streak, today never breaks one, and optional
  rest days (for example Sundays) are never required.
- **Insights** such as "you studied 20% more than last week" are derived only
  from your own data.

### Journal, settings and data

- **Daily journal:** what you learned, what you accomplished and what to focus
  on tomorrow.
- **Settings:**
  - Theme: dark (default), light or system.
  - Six accent colours.
  - Animation intensity (full, reduced or off) and a reduced-motion policy.
  - 3D effects for the hourglass (auto, 3D, 2D or off) and the animated aurora background.
  - Timer defaults, sounds with preview and volume, ambient sound and
    notifications.
  - Daily and weekly targets, heatmap thresholds, week start day and rest
    days.
- **Export:** session history as CSV or a full JSON backup, generated in your
  browser.
- **Privacy:** all data lives under your own Firebase user ID, and Firestore
  security rules let only you read or write it.

### Design

- A distinctive dark-first look on a slow-moving "living aurora" (raw WebGL),
  with glass surfaces, Motion transitions and Geist typography.
- Text that sits directly on the aurora uses clear theme-aware colours with a
  crisp hairline edge, so it stays readable as the background moves. There
  are no blurred dark patches.
- Responsive layouts: a sidebar on desktop; on phones, a bottom tab bar plus a
  hamburger menu that lists every page.
- Accessible by design: Radix primitives, labelled controls, keyboard
  shortcuts, visible focus, live announcements for timer phases,
  reduced-motion support, loading skeletons, and empty and error states.

## Using FocusFlow

1. **Sign in** with Google on the landing page.
2. **Create categories** on the Categories page. Add subcategories from a card's menu (**Add subcategory**). With no categories yet, you can start from a template.
3. **Start a session.** Open Focus Timer, pick a category, choose Pomodoro or
   Custom, then press **Start focus**. You can also start from a category's
   card.
4. **Go full screen** with **Focus mode** at the top right of the Timer page.
   The timer keeps running when you exit.
5. **Review your progress** on the Dashboard, Heatmap, Analytics and Weekly
   Report pages, and in Session History, where you can add notes or correct
   a session.
6. **Personalize** targets, sounds, theme and motion in Settings, and export your data from **Settings → Data**.

## Keyboard shortcuts

| Where      | Key       | Action                                        |
| ---------- | --------- | --------------------------------------------- |
| Timer page | Space / K | Start, pause or resume                        |
| Timer page | R         | Reset (asks first after a minute)             |
| Timer page | S         | Skip, or end the session early                |
| Timer page | 1 / 2 / 3 | Focus / short break / long break              |
| Focus Mode | F         | Toggle browser fullscreen                     |
| Focus Mode | Esc       | Leave fullscreen first, then leave Focus Mode |

Shortcuts are ignored while you type in a field or when a dialog is open.

## Tech stack

| Area           | Choice                                                                                   |
| -------------- | ---------------------------------------------------------------------------------------- |
| Framework      | Next.js 16 (App Router, static export), React 19, TypeScript                             |
| Styling and UI | Tailwind CSS 4, shadcn/ui on Radix UI, Lucide icons, Geist and Instrument Serif fonts    |
| Motion and 3D  | Motion (Framer Motion), React Three Fiber and Drei, a raw-WebGL aurora                   |
| Charts         | Recharts                                                                                 |
| Backend        | Firebase Authentication (Google) and Cloud Firestore, called directly from the browser   |
| Hosting        | Firebase Hosting serving the static `out/` export                                        |
| Tests          | Vitest and React Testing Library, `@firebase/rules-unit-testing`, Playwright             |
| CI/CD          | GitHub Actions: checks on every pull request and push; gated Firebase deploy from `main` |

There is no application server: Firestore security rules enforce access
control. [docs/DECISIONS.md](docs/DECISIONS.md) explains why (D-001).

## Project structure

```text
.
├── src/
│   ├── app/                Next.js routes: landing (/), signed-in pages under (app)/, global CSS
│   ├── components/
│   │   ├── shell/          sidebar, mobile top bar, tab bar and menu, page header
│   │   ├── ui/             shadcn/ui components on Radix
│   │   ├── ambient/        the living-aurora WebGL background
│   │   └── common, motion, reactbits, three
│   ├── features/           one folder per domain:
│   │                       timer, hourglass, categories, sessions, stats, heatmap,
│   │                       analytics, goals, reports, journal, settings, audio,
│   │                       notifications, export, auth
│   ├── hooks/              shared hooks (fullscreen, local storage, visibility, hydration)
│   ├── lib/                Firebase client, dates, formatting, motion policy, WebGL checks
│   └── providers/          app-wide providers
├── tests/
│   ├── e2e/                Playwright flows against the static export and emulators
│   └── rules/              Firestore security-rules and repository tests
├── docs/                   architecture, data model, decisions, tasks, deployment
├── scripts/                Firebase CLI wrapper, static-export fix, lockfile normalizer
├── firestore.rules         per-user security rules
├── firestore.indexes.json  composite indexes
├── firebase.json           Hosting, Firestore and emulator configuration
└── .github/workflows/      CI and deployment
```

Signed-in routes: `/dashboard`, `/timer`, `/focus`, `/categories`,
`/heatmap`, `/analytics`, `/reports`, `/history`, `/journal`, `/settings`.

All user data lives under `users/{uid}/…`: the profile document plus the
`categories`, `sessions`, `dailySummaries/{date}`, `settings/preferences` and
`journal/{date}` collections. See [docs/DATA_MODEL.md](docs/DATA_MODEL.md).

## Quick start

### Prerequisites

- **Node.js 22.12 or later** with npm 10 or later. CI uses Node 22 LTS, and
  `.nvmrc` selects Node 26.
- **Java 21 or later (25 recommended)**, needed only for the Firebase
  emulators, the rules tests and the E2E tests. If Java is not on your
  `PATH`, set `JAVA_HOME`; the npm scripts add `$JAVA_HOME/bin` for you.

```bash
git clone https://github.com/om306316/pomodoro.git
cd pomodoro
npm ci
```

Without any Firebase configuration, `npm run dev` shows a setup screen rather
than fake data. Pick one of the two setups below.

### Option A: local emulators (no Firebase project needed)

Best for trying the app or developing offline. Create `.env.local`:

```bash
NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true
NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-focusflow
```

Then, in two terminals:

```bash
npm run emulators   # Auth :9099, Firestore :8080, Emulator UI http://127.0.0.1:4000
npm run dev         # http://localhost:3000
```

Sign-in opens the Auth emulator's test-account screen; no real Google account is used. Emulator data is
throw-away **local test data**: it is saved to `.emulator-data/` between runs,
and the app shows an **Emulator** banner the whole time so it can't be
mistaken for real data.

### Option B: your own Firebase project

1. Create a Firebase project and add a **Web app** (Project settings → Your
   apps).
2. **Authentication → Sign-in method:** enable **Google**. Make sure
   `localhost` and any domain you deploy to are listed under **Authorized
   domains**.
3. Create a **Cloud Firestore** database in Native mode, choosing a location
   near you.
4. Deploy the security rules and indexes:

   ```bash
   npx firebase-tools login
   npx firebase-tools deploy --only firestore:rules,firestore:indexes --project <your-project-id>
   ```

5. `cp .env.example .env.local` and fill in the `NEXT_PUBLIC_FIREBASE_*`
   values from your Web app config. Keep `NEXT_PUBLIC_USE_FIREBASE_EMULATORS=false`.
6. `npm run dev` and sign in with Google.

## Environment variables

All variables are read at build time and shipped to the browser. The Firebase
Web app config identifies your project but is **not a secret**: access is
enforced by Firebase Auth and Firestore rules. Never commit `.env.local`;
`.gitignore` already excludes it.

| Variable                                   | Required     | Description                                          |
| ------------------------------------------ | ------------ | ---------------------------------------------------- |
| `NEXT_PUBLIC_FIREBASE_API_KEY`             | Real project | Web app API key                                      |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`         | Real project | Usually `<project-id>.firebaseapp.com`               |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID`          | Always       | Firebase project ID (`demo-focusflow` for emulators) |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`      | Real project | Web app storage bucket                               |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Real project | Web app messaging sender ID                          |
| `NEXT_PUBLIC_FIREBASE_APP_ID`              | Real project | Web app app ID                                       |
| `NEXT_PUBLIC_USE_FIREBASE_EMULATORS`       | Optional     | `true` connects to local emulators (default `false`) |
| `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL`   | Optional     | Defaults to `http://127.0.0.1:9099`                  |
| `NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST`      | Optional     | Defaults to `127.0.0.1`                              |
| `NEXT_PUBLIC_FIRESTORE_EMULATOR_PORT`      | Optional     | Defaults to `8080`                                   |

See [.env.example](.env.example) for a template.

## Scripts

| Script                       | What it does                                                                                    |
| ---------------------------- | ----------------------------------------------------------------------------------------------- |
| `npm run dev`                | Next.js dev server on <http://localhost:3000>                                                   |
| `npm run build`              | Static production export into `out/`                                                            |
| `npm run preview`            | Firebase Hosting emulator serving the built `out/` on <http://127.0.0.1:5050>                   |
| `npm run emulators`          | Local Auth and Firestore emulators with persisted test data (needs Java)                        |
| `npm run lint`               | ESLint (Next.js core-web-vitals and TypeScript rules)                                           |
| `npm run typecheck`          | `tsc --noEmit`                                                                                  |
| `npm run format`             | Prettier (write)                                                                                |
| `npm run format:check`       | Prettier (check only)                                                                           |
| `npm test`                   | Unit and component tests (Vitest and React Testing Library)                                     |
| `npm run test:watch`         | Vitest in watch mode                                                                            |
| `npm run test:rules`         | Firestore security-rules tests inside the Firestore emulator (needs Java)                       |
| `npm run test:e2e`           | Playwright against the static export and the Firebase emulators (needs an emulator build, Java) |
| `npm run lockfile:normalize` | Rewrite private-mirror URLs in `package-lock.json` to the public registry (D-004)               |

## Testing

```bash
npm run format:check && npm run lint && npm run typecheck
npm test                 # unit and component tests
npm run test:rules       # Firestore security rules (starts the Firestore emulator)
```

**End-to-end tests** run Playwright against the static export served by the
Hosting emulator, together with the Auth and Firestore emulators. They need
a build made in emulator mode, because the test-only sign-in helper is
compiled only when emulators are enabled:

```bash
# .env.local: NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true, NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-focusflow
npm run build
npx playwright install chromium   # first run only
npm run test:e2e                  # starts the emulators and Hosting on :5050
```

If the emulators and a static server are already running, set
`PLAYWRIGHT_BASE_URL` (for example `http://127.0.0.1:5050`) to reuse them.

The suites cover:

- Timer accuracy, pause/resume, refresh recovery, multiple tabs and session
  completion.
- Session persistence and corrections.
- Category CRUD and nesting.
- Heatmap, streak and analytics calculations.
- Settings, exports and authentication gating.
- Firestore per-user isolation.
- Browser flows: journal, mobile routes and menu, viewport fit, fullscreen
  Focus Mode and the running cat.

## Deployment

FocusFlow is a static site, so deploying means building with your production
config and publishing `out/` plus the Firestore rules and indexes.

**Manual deploy:**

```bash
# .env.local holds your production NEXT_PUBLIC_FIREBASE_* values, emulators off
npm run build
npx firebase-tools deploy --only hosting,firestore:rules,firestore:indexes --project <your-project-id>
```

**GitHub Actions** (`.github/workflows/ci.yml`):

- Every pull request and every push to `main` runs:
  - format, lint, typecheck, unit tests and the build;
  - the Firestore rules tests;
  - the Playwright tests against the emulators.
- Pushes to `main` then deploy Hosting, rules and indexes, but only once the
  repository's Firebase **Variables** and the Workload Identity **Secrets**
  are configured. Until then the deploy job is skipped and lists what is
  missing.
- The deploy uses short-lived federated credentials; no service-account key
  is stored in GitHub.

Hosting also serves `/.well-known/assetlinks.json` for older Android launchers.

[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) is the full step-by-step guide.

## Android APK

The [Android app](android/) packages the screens, scripts, styles and fonts
inside the APK. Android System WebView renders them from local assets, without
opening a browser or loading Firebase Hosting. Use Android 7+ with up-to-date
System WebView and Google Play services. Transfer the signed APK to the phone
and open it, allowing installation from that source if prompted.

Android Credential Manager shows the Google account picker. Firebase Auth
exchanges the Google ID token in the app, so signing in with the same Google
account uses the same Firestore data as the website. On launch, the app waits
for Firebase to restore your session before showing the dashboard or asking
you to sign in. Widget and notification taps open the timer instead of the
dashboard. Sign-in and cloud sync need internet.
An upgrade from the browser launcher requires signing in again;
an in-progress browser timer stays in that browser. Android handles fullscreen,
notifications, audio file selection and saving CSV/JSON files. Website deploys
do not update installed copies; rebuild the APK to ship new UI changes.

The Android interface extends behind the visible status and navigation bars.
Controls avoid system icons, cutouts and the keyboard. Entering fullscreen
Focus Mode hides the bars until you exit; swipe from an edge to reveal them
temporarily.

On the Timer screen, tap **Enable alerts** and allow Android notifications.
Start a timer and press Home, switch apps or lock the screen to see the phase
and a live countdown. When a category is selected, its name appears with the
timer, including during breaks. The category stays private when Android hides
sensitive lock-screen content. Expand the notification to see the category
path, a larger clock and a full-width **Pause** button. Tap **Pause** to freeze
the countdown or **Resume** to continue. Both actions work without
opening the app. Tap the notification body to return to Timer. Returning to the
app, resetting or finishing the phase removes the timer notification. To turn
alerts off, use **Settings → Notifications**.

The **Running timer** channel is silent by default. To change its placement on
Android 8+, long-press the notification, open its settings and choose **Default**
or **Alerting** instead of **Silent** if available. Android controls grouping
and lock screen visibility; the countdown does not play a sound on each tick.

Long-press the home screen, choose **Widgets → FocusFlow timer** and drag it
into place. Resize it horizontally for a larger clock. The widget works without
notification permission and shows the phase and time left, not your category or
account. Android counts down to the stored deadline without a background service.
If exact alarms are restricted, the end alert and widget refresh may be delayed.
The in-app timer handles session history and auto-starts when it next runs.

To rebuild, set `JAVA_HOME` (JDK 21 or 25) and `ANDROID_HOME` (SDK Platform 36,
Build Tools 36.0.0) and put Gradle 9.1.0 on `PATH`. Run `npm ci` and sign in
to the Firebase CLI. In PowerShell at the repo root, download the two SDK
configs once to a local directory **outside** the repo:

```powershell
$env:FOCUSFLOW_CONFIG_DIR = "$env:LOCALAPPDATA\focusflow-tools"
node .\scripts\firebase.mjs apps:sdkconfig ANDROID 1:643714571982:android:745282b9eaf0c9483b3a9f `
  --project pomodoro-23910 --out "$env:FOCUSFLOW_CONFIG_DIR\google-services.json"
node .\scripts\firebase.mjs apps:sdkconfig WEB 1:643714571982:web:95233918ed23df9b3b3a9f `
  --project pomodoro-23910 --out "$env:FOCUSFLOW_CONFIG_DIR\focusflow-web-config.json"
```

Gradle builds a separate production export in `android/build/web`, leaving the
Hosting `out/` directory untouched. Sign it with the original private key:

```powershell
$keys = "$env:FOCUSFLOW_CONFIG_DIR\android-signing"
$signer = "$env:ANDROID_HOME\build-tools\36.0.0\apksigner.bat"
gradle -p android assembleRelease
& $signer sign --ks "$keys\focusflow-release.p12" --ks-key-alias focusflow `
  --ks-pass "file:$keys\focusflow-release.pass" --out FocusFlow.apk `
  android\build\outputs\apk\release\FocusFlow-release-unsigned.apk
& $signer verify --verbose --print-certs FocusFlow.apk
```

To test the launch intent, set `$env:FOCUSFLOW_APK = (Resolve-Path .\FocusFlow.apk).Path`
and run `gradle -p android testDebugUnitTest` (use an x64 JDK on Windows).
Robolectric loads the signed APK's manifest and resources and runs the activity
on the JVM with a simulated WebView provider. This is not a device install or
a live Google account test.

Back up the keystore and password securely. Updates need the same signing key
and a higher `versionCode`. The signing certificate's SHA-1 and SHA-256 must
be registered for `com.om306316.focusflow` in Firebase. An unregistered debug
key cannot be used to test Google sign-in.

## Troubleshooting

| Symptom                                                   | What to do                                                                                                                                                             |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A setup screen appears instead of the app                 | The Firebase variables are missing. Fill in `.env.local` (Option B) or enable emulator mode (Option A), then restart `npm run dev`.                                    |
| "This domain is not authorized for sign-in"               | Add the domain under Firebase Authentication → Settings → Authorized domains.                                                                                          |
| "Google sign-in is not enabled for this Firebase project" | Enable the Google provider under Authentication → Sign-in method.                                                                                                      |
| The sign-in popup is blocked                              | FocusFlow falls back to a full-page redirect. Allow popups for the site if you prefer the popup.                                                                       |
| `npm run emulators` fails with a Java error               | Install Java 21+ (25 recommended) or set `JAVA_HOME` to it.                                                                                                            |
| Emulator ports are already in use                         | Stop the other emulator process, or change the ports in `firebase.json` (Auth 9099, Firestore 8080, UI 4000, Hosting 5050).                                            |
| An "Emulator" banner is showing                           | You are on local test data. Set `NEXT_PUBLIC_USE_FIREBASE_EMULATORS=false` and rebuild for real data.                                                                  |
| The hourglass is flat (SVG) instead of 3D                 | WebGL is unavailable or the GPU is struggling. Turn on browser hardware acceleration, or choose the mode in Settings → Appearance → 3D effects.                        |
| Focus Mode does not open in fullscreen                    | Browsers only allow fullscreen from a click, so opening `/focus/` directly stays windowed; press **F** or the Fullscreen button. iPhone Safari has no page fullscreen. |
| No sound when a session ends                              | Browsers block audio until you interact with the page. Click anywhere once, then check Settings → Sound (enabled, volume, preview).                                    |
| No browser notifications                                  | Enable them in Settings and allow notifications for the site in the browser.                                                                                           |
| The timer is different on another device                  | The running timer is stored per browser, so it continues where it was started. Finished sessions sync through Firestore.                                               |
| "A focus session couldn't be saved"                       | The session broke a data rule, most often a focus phase left paused for more than 24 hours. It stays queued on this device, uncounted, and later sessions still save.  |
| `npm run test:e2e` cannot sign in                         | Rebuild in emulator mode first: the E2E sign-in helper exists only in emulator builds.                                                                                 |
| `npm ci` fails with private registry URLs                 | Run `npm run lockfile:normalize`, then `npm ci` again.                                                                                                                 |

## Documentation

| Document                                     | Contents                                                    |
| -------------------------------------------- | ----------------------------------------------------------- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Architecture, folder structure, runtime model, timer engine |
| [docs/DATA_MODEL.md](docs/DATA_MODEL.md)     | Firestore schema, queries and security model                |
| [docs/DECISIONS.md](docs/DECISIONS.md)       | Decision log, including where the original brief was open   |
| [docs/TASKS.md](docs/TASKS.md)               | Completed and pending work, with verification notes         |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)     | Firebase setup, CI and gated deployment                     |
