import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  Timestamp,
  deleteDoc,
  doc,
  getDoc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Firestore,
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-focusflow-rules",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
});

const db = (uid: string | null) =>
  (uid
    ? env.authenticatedContext(uid)
    : env.unauthenticatedContext()
  ).firestore() as unknown as Firestore;

const seed = (path: string, data: Record<string, unknown>) =>
  env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore() as unknown as Firestore, path), data);
  });

const minutesAgo = (m: number) => Timestamp.fromMillis(Date.now() - m * 60_000);

function category(overrides: Record<string, unknown> = {}) {
  return {
    name: "DSA",
    description: "",
    color: "#7c5cff",
    icon: "brain",
    parentId: null,
    ancestorIds: [],
    order: 0,
    targetHours: null,
    targetPeriod: "week",
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    deletedAt: null,
    ...overrides,
  };
}

function session(uid: string, overrides: Record<string, unknown> = {}) {
  return {
    userId: uid,
    type: "focus",
    mode: "pomodoro",
    status: "completed",
    categoryId: "cat1",
    subcategoryId: null,
    categoryPath: ["cat1"],
    categoryNames: ["DSA"],
    startedAt: minutesAgo(30),
    endedAt: minutesAgo(5),
    focusedMs: 25 * 60_000,
    configuredMs: 25 * 60_000,
    pausedMs: 0,
    dateKey: "2026-12-20",
    notes: "",
    source: "timer",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    correctedAt: null,
    ...overrides,
  };
}

describe("isolation", () => {
  it("denies unauthenticated access", async () => {
    await assertFails(getDoc(doc(db(null), "users/alice")));
    await assertFails(getDoc(doc(db(null), "users/alice/sessions/s1")));
    await assertFails(setDoc(doc(db(null), "users/alice/categories/c1"), category()));
  });

  it("denies access to another user's data", async () => {
    await seed("users/alice/sessions/s1", { userId: "alice" });
    await assertFails(getDoc(doc(db("bob"), "users/alice/sessions/s1")));
    await assertFails(setDoc(doc(db("bob"), "users/alice/categories/c1"), category()));
    await assertFails(getDoc(doc(db("bob"), "users/alice/settings/preferences")));
  });

  it("denies collections outside users/{uid}", async () => {
    await assertFails(setDoc(doc(db("alice"), "sessions/s1"), { a: 1 }));
    await assertFails(getDoc(doc(db("alice"), "public/anything")));
  });
});

describe("profile", () => {
  const profile = () => ({
    displayName: "Alice",
    email: "alice@example.com",
    photoURL: null,
    createdAt: serverTimestamp(),
    lastSignInAt: serverTimestamp(),
  });

  it("allows creating and refreshing your own profile", async () => {
    await assertSucceeds(setDoc(doc(db("alice"), "users/alice"), profile()));
    await assertSucceeds(
      updateDoc(doc(db("alice"), "users/alice"), {
        displayName: "Alice B",
        lastSignInAt: serverTimestamp(),
      }),
    );
  });

  it("keeps createdAt immutable and rejects unknown fields", async () => {
    await assertSucceeds(setDoc(doc(db("alice"), "users/alice"), profile()));
    await assertFails(
      updateDoc(doc(db("alice"), "users/alice"), { createdAt: minutesAgo(99) }),
    );
    await assertFails(updateDoc(doc(db("alice"), "users/alice"), { isAdmin: true }));
  });
});

describe("categories", () => {
  const path = "users/alice/categories";

  it("accepts a valid root and nested category", async () => {
    await assertSucceeds(setDoc(doc(db("alice"), `${path}/root`), category()));
    await assertSucceeds(
      setDoc(
        doc(db("alice"), `${path}/child`),
        category({ name: "Amazon", parentId: "root", ancestorIds: ["root"] }),
      ),
    );
  });

  it("rejects malformed categories", async () => {
    const alice = db("alice");
    await assertFails(setDoc(doc(alice, `${path}/a`), category({ color: "purple" })));
    await assertFails(setDoc(doc(alice, `${path}/b`), category({ name: "" })));
    await assertFails(setDoc(doc(alice, `${path}/c`), category({ extra: 1 })));
    await assertFails(
      setDoc(doc(alice, `${path}/d`), category({ targetPeriod: "year" })),
    );
    // the parent must be the last ancestor
    await assertFails(
      setDoc(doc(alice, `${path}/e`), category({ parentId: "x", ancestorIds: ["y"] })),
    );
    // a category cannot be its own ancestor
    await assertFails(
      setDoc(doc(alice, `${path}/f`), category({ parentId: "f", ancestorIds: ["f"] })),
    );
    // max depth: at most 3 ancestors (4 levels)
    await assertFails(
      setDoc(
        doc(alice, `${path}/g`),
        category({ parentId: "d", ancestorIds: ["a", "b", "c", "d"] }),
      ),
    );
  });

  it("allows soft delete but keeps createdAt immutable", async () => {
    const alice = db("alice");
    await assertSucceeds(setDoc(doc(alice, `${path}/root`), category()));
    await assertSucceeds(
      updateDoc(doc(alice, `${path}/root`), {
        deletedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(doc(alice, `${path}/root`), {
        createdAt: minutesAgo(5),
        updatedAt: serverTimestamp(),
      }),
    );
  });
});

describe("sessions", () => {
  const path = "users/alice/sessions/s1";

  it("accepts a valid completed session", async () => {
    await assertSucceeds(setDoc(doc(db("alice"), path), session("alice")));
  });

  it("rejects sessions with impossible or foreign data", async () => {
    const alice = db("alice");
    await assertFails(setDoc(doc(alice, path), session("bob")));
    await assertFails(
      setDoc(
        doc(alice, path),
        session("alice", { startedAt: minutesAgo(1), endedAt: minutesAgo(5) }),
      ),
    );
    // more focus time than wall-clock time
    await assertFails(
      setDoc(doc(alice, path), session("alice", { focusedMs: 60 * 60_000 })),
    );
    // ended in the future
    await assertFails(
      setDoc(
        doc(alice, path),
        session("alice", { endedAt: Timestamp.fromMillis(Date.now() + 3_600_000) }),
      ),
    );
    await assertFails(setDoc(doc(alice, path), session("alice", { type: "break" })));
    await assertFails(
      setDoc(doc(alice, path), session("alice", { status: "abandoned" })),
    );
    await assertFails(
      setDoc(doc(alice, path), session("alice", { dateKey: "20-12-2026" })),
    );
    await assertFails(
      setDoc(doc(alice, path), session("alice", { categoryNames: ["DSA", "extra"] })),
    );
  });

  it("cannot be recorded twice (idempotent create)", async () => {
    const alice = db("alice");
    await assertSucceeds(setDoc(doc(alice, path), session("alice")));
    await assertFails(setDoc(doc(alice, path), session("alice")));
  });

  it("allows notes edits but requires correctedAt for corrections", async () => {
    const alice = db("alice");
    await assertSucceeds(setDoc(doc(alice, path), session("alice")));
    await assertSucceeds(
      updateDoc(doc(alice, path), {
        notes: "Two pointers",
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(doc(alice, path), {
        focusedMs: 10 * 60_000,
        updatedAt: serverTimestamp(),
      }),
    );
    await assertSucceeds(
      updateDoc(doc(alice, path), {
        focusedMs: 10 * 60_000,
        updatedAt: serverTimestamp(),
        correctedAt: serverTimestamp(),
      }),
    );
  });

  it("keeps identity fields immutable even in corrections", async () => {
    const alice = db("alice");
    await assertSucceeds(setDoc(doc(alice, path), session("alice")));
    await assertFails(
      updateDoc(doc(alice, path), {
        mode: "manual",
        updatedAt: serverTimestamp(),
        correctedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(doc(alice, path), {
        configuredMs: 1,
        updatedAt: serverTimestamp(),
        correctedAt: serverTimestamp(),
      }),
    );
  });

  it("lets only the owner delete a session", async () => {
    await seed(path, { userId: "alice" });
    await assertFails(deleteDoc(doc(db("bob"), path)));
    await assertSucceeds(deleteDoc(doc(db("alice"), path)));
  });
});

describe("daily summaries", () => {
  const path = "users/alice/dailySummaries/2026-12-20";
  const summary = (overrides: Record<string, unknown> = {}) => ({
    dateKey: "2026-12-20",
    focusMs: increment(25 * 60_000),
    completedSessions: increment(1),
    completedPomodoros: increment(1),
    partialSessions: increment(0),
    byCategory: { cat1: increment(25 * 60_000) },
    bySubcategory: {},
    byNode: { cat1: increment(25 * 60_000) },
    updatedAt: serverTimestamp(),
    ...overrides,
  });

  it("accepts merged increments", async () => {
    const alice = db("alice");
    await assertSucceeds(setDoc(doc(alice, path), summary(), { merge: true }));
    await assertSucceeds(setDoc(doc(alice, path), summary(), { merge: true }));
  });

  it("rejects a mismatched date key or unknown fields", async () => {
    const alice = db("alice");
    await assertFails(setDoc(doc(alice, path), summary({ dateKey: "2026-12-21" })));
    await assertFails(setDoc(doc(alice, path), summary({ hacked: true })));
  });
});

describe("settings and journal", () => {
  it("only allows the preferences document with known groups", async () => {
    const alice = db("alice");
    const prefs = { timer: { focusMinutes: 25 }, updatedAt: serverTimestamp() };
    await assertSucceeds(setDoc(doc(alice, "users/alice/settings/preferences"), prefs));
    await assertFails(setDoc(doc(alice, "users/alice/settings/other"), prefs));
    await assertFails(
      setDoc(doc(alice, "users/alice/settings/preferences"), { ...prefs, admin: {} }),
    );
  });

  it("validates journal entries", async () => {
    const alice = db("alice");
    const entry = {
      dateKey: "2026-12-20",
      learned: "Segment trees",
      accomplished: "",
      tomorrow: "",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await assertSucceeds(setDoc(doc(alice, "users/alice/journal/2026-12-20"), entry));
    await assertFails(
      setDoc(doc(alice, "users/alice/journal/2026-12-21"), {
        ...entry,
        dateKey: "2026-12-21",
        learned: "x".repeat(4001),
      }),
    );
    await assertFails(setDoc(doc(alice, "users/alice/journal/not-a-date"), entry));
  });
});
