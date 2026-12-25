# FocusFlow deployment

FocusFlow is exported as a static Next.js site (`out/`) and hosted by Firebase
Hosting. Authentication and user data use Firebase Authentication and
Cloud Firestore directly from the browser; there is no Next.js server to deploy.
The deployment workflow also publishes the Firestore rules and indexes from
this repository.

## Local setup

1. Create a Firebase project and register a Web app in Project settings.
2. Copy `.env.example` to `.env.local` and fill in the Web app configuration
   values. These `NEXT_PUBLIC_FIREBASE_*` values are shipped to browsers and are
   not service-account credentials; Firestore rules enforce data access.
3. In Firebase Authentication, enable Google as a sign-in provider and add the
   local development host to its authorized domains.
4. Run `npm ci`, then `npm run dev`. For emulator development, set
   `NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true` and use the `demo-focusflow`
   project ID, then run `npm run emulators` in a separate terminal.

The emulator command needs Java 21 or later (25 recommended; firebase-tools 16
drops older versions). Emulator users and data are local
test data; they are not production data.

## GitHub Actions

`.github/workflows/ci.yml` runs format, lint, typecheck, unit tests and the
production build on pull requests and pushes to `main`. Separate jobs run
Firestore security-rule tests and Playwright against the production static
export plus the Auth, Firestore and Hosting emulators. CI uses Node.js 22 LTS
and Temurin Java 25; no Firebase project secrets are needed for these jobs.

After all checks pass, pushes to `main` deploy Hosting, Firestore rules and
indexes only when the production configuration is present. Until then, the
deploy job reports the missing names and skips the deployment. Real deployment
also requires the user to create and configure a Firebase project; it is not
performed locally by this repository's setup.

Set these GitHub repository **Variables** for the public Firebase Web app
configuration:

| Variable                                   | Firebase console value      |
| ------------------------------------------ | --------------------------- |
| `FIREBASE_PROJECT_ID`                      | Project ID                  |
| `NEXT_PUBLIC_FIREBASE_API_KEY`             | Web app API key             |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`         | Web app auth domain         |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`      | Web app storage bucket      |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Web app messaging sender ID |
| `NEXT_PUBLIC_FIREBASE_APP_ID`              | Web app app ID              |

For CI deployment, configure Google Cloud Workload Identity Federation for
GitHub Actions, restricted to this repository and the `main` branch. Grant the
federated principal permission to impersonate the deployment service account.
Grant that service account Firebase Hosting Admin, Firebase Rules Admin and
Cloud Datastore Index Admin permissions on the Firebase project. Add these
GitHub repository **Secrets**:

| Secret                           | Value                                                      |
| -------------------------------- | ---------------------------------------------------------- |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | Full Google Cloud workload identity provider resource name |
| `GCP_SERVICE_ACCOUNT`            | Deployment service account email                           |

The workflow uses short-lived federated credentials; do not create or store a
service-account JSON key. Review the project, IAM bindings, authorized Google
sign-in domains and Firestore rules before the first production deploy.

## Local verification commands

```text
npm run format:check
npm run lint
npm run typecheck
npm test
npm run test:rules
npm run build
npm run test:e2e
```

`npm run test:rules` and `npm run test:e2e` require Java 21 or later (25 recommended) for the
Firestore emulator. The Playwright test uses an emulator-only sign-in helper
that is not installed when the app is built against a real Firebase project.
If Auth and Firestore emulators are already running and Hosting is started
separately, set `PLAYWRIGHT_BASE_URL` to that Hosting URL; Playwright then uses
the external server instead of starting another emulator suite.

## Android app link

`public/.well-known/assetlinks.json` associates the site with the Android app
`com.om306316.focusflow` and its release signing certificate (SHA-256
fingerprint only; no APK or signing files are in this repository). Next.js
copies it into `out/`, and `firebase.json` keeps `.well-known` out of the
Hosting ignore list (other dotfiles stay ignored) and serves the file as
`application/json`. After a Hosting deploy, check that
`https://<your-site>/.well-known/assetlinks.json` returns HTTP 200 with that
content type and no redirect. If you change the signing key, update the
fingerprint and redeploy Hosting.
