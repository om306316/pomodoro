# FocusFlow

A premium, Pomodoro-based personal study and productivity command center:
a timestamp-accurate focus timer, nested study categories, a GitHub-style
focus heatmap, honest analytics, goals, a weekly report, a daily journal and an
ambient focus mode — built with Next.js, Tailwind CSS, shadcn/ui, Motion,
Recharts, React Three Fiber and Firebase.

> **Status:** under active, phase-by-phase development. See
> [docs/TASKS.md](docs/TASKS.md) for what is done and what is pending.

## Documentation

| Document | Contents |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Architecture, folder structure, runtime model, timer engine |
| [docs/DATA_MODEL.md](docs/DATA_MODEL.md) | Firestore schema, queries, security model |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Decision log (including where the brief was ambiguous) |
| [docs/TASKS.md](docs/TASKS.md) | Completed and pending tasks per phase |

## Requirements

* Node.js 22.12+ (CI uses Node 26 LTS, see `.nvmrc`)
* npm 10+
* Java 21+ only for the Firebase emulators (rules tests, local emulator mode)

## Getting started

```bash
npm install
npm run dev          # http://localhost:3000
```

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Next.js dev server (Turbopack) |
| `npm run build` | Static production export into `out/` |
| `npm run lint` | ESLint (Next.js core-web-vitals + TypeScript rules) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Unit and component tests (Vitest + React Testing Library) |
| `npm run format` | Prettier |
| `npm run lockfile:normalize` | Rewrite private-mirror URLs in `package-lock.json` to the public registry (see DECISIONS D-004) |
