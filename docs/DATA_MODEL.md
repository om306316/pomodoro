# FocusFlow — Firestore data model

All data is scoped under the authenticated user's UID. Nothing is shared
between users and no collection lives outside `users/{uid}`.

```
users/{uid}                              profile
users/{uid}/categories/{categoryId}      category tree nodes
users/{uid}/sessions/{sessionId}         recorded focus-session records
users/{uid}/dailySummaries/{YYYY-MM-DD}  per-day aggregates (derived)
users/{uid}/settings/preferences         all user preferences (one document)
users/{uid}/journal/{YYYY-MM-DD}         daily journal entries
```

Timestamps are Firestore `Timestamp`s. `createdAt` / `updatedAt` are written
with `serverTimestamp()` and validated by the rules (`== request.time`).
Date keys (`YYYY-MM-DD`) are **local calendar dates** of the user's device at
the moment the session started (see DECISIONS.md D-008).

## `users/{uid}`

| Field          | Type           | Notes                                     |
| -------------- | -------------- | ----------------------------------------- |
| `displayName`  | string \| null | From Google profile, refreshed on sign-in |
| `email`        | string \| null |                                           |
| `photoURL`     | string \| null |                                           |
| `createdAt`    | Timestamp      | First sign-in                             |
| `lastSignInAt` | Timestamp      |                                           |

## `categories/{categoryId}`

Hierarchy uses an adjacency list (`parentId`) plus a denormalized
`ancestorIds` path. All categories are loaded with one listener and the tree is
built client-side, so no recursive queries are needed.

| Field                     | Type                             | Notes                                                          |
| ------------------------- | -------------------------------- | -------------------------------------------------------------- |
| `name`                    | string (1–60)                    |                                                                |
| `description`             | string (0–500)                   | Optional, `""` when empty                                      |
| `color`                   | string `#RRGGBB`                 |                                                                |
| `icon`                    | string                           | Key from the curated Lucide icon set                           |
| `parentId`                | string \| null                   | `null` for top-level categories                                |
| `ancestorIds`             | string[]                         | Root → parent; length = depth (max depth 4 levels, so ≤ 3 ids) |
| `order`                   | number                           | Sort order among siblings                                      |
| `targetHours`             | number \| null                   | Optional study target                                          |
| `targetPeriod`            | `"day"` \| `"week"` \| `"month"` | Period the target applies to                                   |
| `isActive`                | boolean                          | Inactive categories are hidden from pickers but keep history   |
| `createdAt` / `updatedAt` | Timestamp                        |                                                                |
| `deletedAt`               | Timestamp \| null                | Soft delete; see below                                         |

**Deleting** a category sets `deletedAt` on it and all of its descendants
(one batch). Soft-deleted categories disappear from the UI tree and pickers
but still resolve names/colors for historical sessions, analytics and the
heatmap ("DSA · deleted"). Session documents are never touched. Moving a
category under a new parent rewrites `ancestorIds` for the moved subtree in a
single batch.

## `sessions/{sessionId}`

One document per recorded focus period. The timer generates its document ID
when the focus phase starts, making outbox retries idempotent.

| Field                     | Type                                     | Notes                                                     |
| ------------------------- | ---------------------------------------- | --------------------------------------------------------- |
| `userId`                  | string                                   | Must equal `{uid}`                                        |
| `type`                    | `"focus"`                                | Breaks are not recorded (D-010)                           |
| `mode`                    | `"pomodoro"` \| `"custom"` \| `"manual"` | How the session was produced                              |
| `status`                  | `"completed"` \| `"partial"`             | `partial` = ended early; time counts, completion does not |
| `categoryId`              | string \| null                           | Top-level (root) category                                 |
| `subcategoryId`           | string \| null                           | Selected node when deeper than the root                   |
| `categoryPath`            | string[]                                 | Category IDs root → selected node                         |
| `categoryNames`           | string[]                                 | Name snapshot aligned with `categoryPath`                 |
| `startedAt`               | Timestamp                                | First start of the focus phase                            |
| `endedAt`                 | Timestamp                                | Real end (completion time, not wake-up time)              |
| `focusedMs`               | number                                   | Actual focused time, pauses excluded                      |
| `configuredMs`            | number                                   | Planned duration                                          |
| `pausedMs`                | number                                   | Total paused time                                         |
| `dateKey`                 | string                                   | Local `YYYY-MM-DD` of `startedAt`                         |
| `notes`                   | string (≤ 2000)                          | Editable                                                  |
| `source`                  | `"timer"` \| `"manual"`                  |                                                           |
| `createdAt` / `updatedAt` | Timestamp                                |                                                           |
| `correctedAt`             | Timestamp \| null                        | Set when a correction changed time/category               |

**Immutability.** Rules allow `notes` edits freely. Changing the time window,
duration or category is a _correction_: it must also set `correctedAt` to the
request time. Identity fields (`userId`, `type`, `mode`, `source`,
`configuredMs`, `createdAt`) can never change, and a session cannot be
re-created over an existing one. Deleting a session is allowed (it is the
user's own record) behind a confirmation dialog.

Abandoned sessions (reset before completion) are not written at all.

## `dailySummaries/{dateKey}`

Derived aggregates maintained in the **same Firestore transaction** as every
session create, correction or delete. The transaction applies a deterministic
delta to the current summary rather than using blind increments; the session
document ID makes a retried timer write a no-op. Corrections subtract the old
session values and add the corrected values, including when the date or
historical category path changes.

| Field                | Type                | Notes                                                                             |
| -------------------- | ------------------- | --------------------------------------------------------------------------------- |
| `dateKey`            | string              | Same as document ID                                                               |
| `focusMs`            | number              | Total focused time that day (the only source for overall time)                    |
| `completedSessions`  | number              | Count of `status == "completed"` (any mode, incl. manual)                         |
| `completedPomodoros` | number              | Count of completed sessions with `mode == "pomodoro"`                             |
| `partialSessions`    | number              | Count of `status == "partial"`                                                    |
| `byCategory`         | map<string, number> | Root category ID _at record time_ (or `_none`) → ms                               |
| `bySubcategory`      | map<string, number> | Selected node ID (when not a root) → ms                                           |
| `byNode`             | map<string, number> | **Every** node on the session's historical `categoryPath` → ms (inclusive totals) |
| `updatedAt`          | Timestamp           |                                                                                   |

`byNode` exists so goals on intermediate nodes work: a 30-minute session on
Company Preparation › Amazon › DSA adds 30 minutes to each of the three nodes.
Each node's value is an inclusive total for its subtree, while overall study
time is always read from `focusMs` — node totals are never summed together, so
nothing is double-counted. Credit follows the path stored on the session (its
historical path), so moving a category later does not rewrite past goal
progress. Corrections subtract the old path and add the new one in the same
batch; "Rebuild statistics" recomputes all maps from each session's stored path.

Reads: the dashboard, heatmap, analytics and weekly report subscribe to this
collection once (≈ one small document per active day). If anything ever
drifts, Settings → Data → "Rebuild statistics" recomputes every summary from
the session records, checks for concurrent summary changes and retries up to
three times. Empty summaries are removed; session records are never changed.

## `settings/preferences`

A single document with nested groups. Missing fields fall back to defaults in
`src/features/settings/defaults.ts`, so the schema can evolve without
migrations.

```ts
{
  appearance: { theme: "dark" | "light" | "system", accent: AccentColor,
                motion: "full" | "reduced" | "off",
                reducedMotion: "system" | "always" | "never",
                hourglass: "auto" | "3d" | "2d" | "off", animatedBackground: boolean },
  timer:      { focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15,
                longBreakInterval: 4, autoStartBreaks: false, autoStartFocus: false,
                presets: [{ id, label, minutes, categoryId | null }] },
  sound:      { enabled: true, volume: 0.6, focusSound: SoundId, breakSound: SoundId,
                ambient: { kind: "rain" | "fireplace" | "forest" | "white" | "ocean",
                           enabled: false, volume: 0.35 },
                customSoundDataUrl: string | null, customSoundName: string | null },
  notifications: { browser: false, goalReached: true, streakMilestones: true },
  productivity: { dailyTargetMinutes: 240, weeklyTargetMinutes: 1200,
                  heatmapThresholdsHours: [1, 2, 4], weekStartsOn: 1,
                  restDays: [] },
  updatedAt: Timestamp
}
```

Custom audio is user-selected and stored in this settings document as a
bounded base64 data URL, so it follows the signed-in account across devices.
The upload limit is 160 KB; normalization rejects data URLs longer than
250,000 characters or without an `audio/*` base64 prefix. The settings document
also stores the custom filename (up to 120 characters). No separate Storage
bucket or third-party audio URL is used.

## `journal/{dateKey}`

| Field                     | Type            |
| ------------------------- | --------------- |
| `dateKey`                 | string          |
| `learned`                 | string (≤ 4000) |
| `accomplished`            | string (≤ 4000) |
| `tomorrow`                | string (≤ 4000) |
| `createdAt` / `updatedAt` | Timestamp       |

Journal saves preserve `createdAt` on edits and update `updatedAt` with the
server timestamp. The recent-entry listener orders by the stored `dateKey`
descending and is limited to 180 entries.

## Data exports

The browser-generated JSON backup has `formatVersion: 1`, `exportedAt`
(ISO-8601), `userId`, the user's profile, categories, sessions, daily
summaries, preferences and journal entries. Firestore timestamps are converted
to ISO-8601 strings. It contains only the signed-in user's records and is
downloaded locally.

The CSV download contains session records sorted by start time, with date,
timestamps, focus/configured/paused milliseconds, completion status, mode,
category path and notes. Cells are quoted and escaped; spreadsheet formula
prefixes in text fields are neutralized.

## Queries and indexes

| Screen            | Query                                                                                | Index                  |
| ----------------- | ------------------------------------------------------------------------------------ | ---------------------- |
| Shell (all pages) | `categories` (all), `settings/preferences`, `dailySummaries` (all)                   | automatic              |
| History           | Latest 50 `sessions`, ordered by `startedAt desc`; older pages use a document cursor | automatic single-field |
| Day detail        | `sessions` where `dateKey == d`                                                      | automatic              |
| Journal           | `journal` ordered by `dateKey desc`, limited                                         | automatic              |

No composite indexes are required; `firestore.indexes.json` is kept (empty) so
deploys stay declarative.

History search, category/status filters and date bounds are applied in memory
to the loaded pages. Search covers notes, category names and session mode.

## Security rules summary

See [`firestore.rules`](../firestore.rules). In short:

- Every path is under `users/{uid}` and requires `request.auth.uid == uid`.
- Field types, enum values and string lengths are validated on write.
- `createdAt` must be the server time on create and can never change.
- Sessions: create only (never overwrite), notes-only updates or explicit
  corrections, identity fields immutable, delete allowed.
- Everything else is denied by default.
