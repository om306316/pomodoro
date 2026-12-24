import { readFileSync } from "node:fs";
import {
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { collection, getDocs, type Firestore } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  correctSession,
  createManualSession,
  deleteSession,
  parseSession,
  rebuildDailySummaries,
  recordTimerSession,
  updateSessionNotes,
} from "../../src/features/sessions/repository";
import type { FinishedFocus } from "../../src/features/timer/engine";
import { toDateKey } from "../../src/lib/dates";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-focusflow-sessions",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
});

const db = (uid = "alice") =>
  env.authenticatedContext(uid).firestore() as unknown as Firestore;

function focusRecord(overrides: Partial<FinishedFocus> = {}): FinishedFocus {
  const endedAt = Date.now() - 3_600_000;
  return {
    sessionId: "timer-record-1",
    mode: "pomodoro",
    status: "completed",
    categoryId: "dsa",
    categoryPath: ["company", "amazon", "dsa"],
    categoryNames: ["Company", "Amazon", "DSA"],
    startedAt: endedAt - 25 * 60_000,
    endedAt,
    focusedMs: 25 * 60_000,
    pausedMs: 0,
    configuredMs: 25 * 60_000,
    notBefore: endedAt,
    ...overrides,
  };
}

async function sessions(firestore: Firestore) {
  const snapshot = await getDocs(collection(firestore, "users", "alice", "sessions"));
  return snapshot.docs.map((item) => parseSession(item.id, item.data()));
}

async function summaries(firestore: Firestore) {
  const snapshot = await getDocs(
    collection(firestore, "users", "alice", "dailySummaries"),
  );
  return new Map(snapshot.docs.map((item) => [item.id, item.data()]));
}

describe("session repository (emulator + rules)", () => {
  it("records timer outbox entries idempotently and credits the full historical path", async () => {
    const firestore = db();
    const record = focusRecord();
    expect(await recordTimerSession(firestore, "alice", record)).toBe(true);
    expect(await recordTimerSession(firestore, "alice", record)).toBe(false);
    expect(await sessions(firestore)).toHaveLength(1);
    const summary = (await summaries(firestore)).get(
      toDateKey(new Date(record.startedAt)),
    );
    expect(summary).toMatchObject({
      focusMs: record.focusedMs,
      completedSessions: 1,
      completedPomodoros: 1,
      byCategory: { company: record.focusedMs },
      bySubcategory: { dsa: record.focusedMs },
      byNode: {
        company: record.focusedMs,
        amazon: record.focusedMs,
        dsa: record.focusedMs,
      },
    });
  });

  it("keeps manual entries out of Pomodoro counts and applies notes-only edits", async () => {
    const firestore = db();
    const startedAt = new Date(Date.now() - 2 * 3_600_000);
    const endedAt = new Date(startedAt.getTime() + 40 * 60_000);
    const id = await createManualSession(firestore, "alice", {
      startedAt,
      endedAt,
      focusedMs: 35 * 60_000,
      categoryPath: ["company", "amazon", "dsa"],
      categoryNames: ["Company", "Amazon", "DSA"],
      notes: "",
    });
    const dateKey = toDateKey(startedAt);
    const before = (await summaries(firestore)).get(dateKey);
    expect(before).toMatchObject({
      focusMs: 35 * 60_000,
      completedSessions: 1,
      completedPomodoros: 0,
    });
    await updateSessionNotes(firestore, "alice", id, "Reviewed graph traversal.");
    expect((await sessions(firestore))[0]?.notes).toBe("Reviewed graph traversal.");
    expect((await summaries(firestore)).get(dateKey)).toMatchObject({
      focusMs: 35 * 60_000,
      completedSessions: 1,
      completedPomodoros: 0,
    });
  });

  it("moves corrections between dates and historical paths without double counting", async () => {
    const firestore = db();
    const record = focusRecord();
    await recordTimerSession(firestore, "alice", record);
    const original = (await sessions(firestore))[0]!;
    const startedAt = new Date(original.startedAt.getTime() - 24 * 3_600_000);
    const endedAt = new Date(startedAt.getTime() + 25 * 60_000);
    await correctSession(firestore, "alice", original, {
      startedAt,
      endedAt,
      focusedMs: original.focusedMs,
      status: "completed",
      categoryPath: ["math"],
      categoryNames: ["Math"],
      notes: "Corrected category and day.",
    });
    const corrected = (await sessions(firestore))[0]!;
    expect(corrected).toMatchObject({
      categoryPath: ["math"],
      categoryNames: ["Math"],
      notes: "Corrected category and day.",
      dateKey: toDateKey(startedAt),
    });
    expect(corrected.correctedAt).toBeInstanceOf(Date);
    const allSummaries = await summaries(firestore);
    expect(allSummaries.has(toDateKey(original.startedAt))).toBe(false);
    expect(allSummaries.get(toDateKey(startedAt))).toMatchObject({
      focusMs: original.focusedMs,
      completedPomodoros: 1,
      byNode: { math: original.focusedMs },
    });
  });

  it("subtracts the stored session, not a stale editor copy, when correcting", async () => {
    const firestore = db();
    await recordTimerSession(firestore, "alice", focusRecord());
    await recordTimerSession(
      firestore,
      "alice",
      focusRecord({ sessionId: "timer-record-2", focusedMs: 20 * 60_000 }),
    );
    const stale = (await sessions(firestore)).find(
      (session) => session.id === "timer-record-1",
    )!;
    const edit = (focusedMs: number, notes: string) => ({
      startedAt: stale.startedAt,
      endedAt: stale.endedAt,
      focusedMs,
      status: stale.status,
      categoryPath: stale.categoryPath,
      categoryNames: stale.categoryNames,
      notes,
    });
    // Another tab corrects the session first; this editor still holds 25 min.
    await correctSession(firestore, "alice", stale, edit(20 * 60_000, "First fix"));
    await correctSession(firestore, "alice", stale, edit(15 * 60_000, "Second fix"));
    const summary = (await summaries(firestore)).get(stale.dateKey);
    expect(summary).toMatchObject({
      focusMs: 35 * 60_000,
      byNode: { company: 35 * 60_000, amazon: 35 * 60_000, dsa: 35 * 60_000 },
    });
  });

  it("rebuilds drifted summaries from session records and deletes orphan summaries", async () => {
    const firestore = db();
    await recordTimerSession(firestore, "alice", focusRecord());
    await createManualSession(firestore, "alice", {
      startedAt: new Date(Date.now() - 2 * 3_600_000),
      endedAt: new Date(Date.now() - 90 * 60_000),
      focusedMs: 30 * 60_000,
      categoryPath: [],
      categoryNames: [],
      notes: "",
    });
    const before = await summaries(firestore);
    expect(before.size).toBe(1);
    const orphanDate = "2026-01-01";
    await env.withSecurityRulesDisabled(async (context) => {
      const { doc, setDoc, serverTimestamp } = await import("firebase/firestore");
      await setDoc(
        doc(context.firestore(), "users", "alice", "dailySummaries", orphanDate),
        {
          dateKey: orphanDate,
          focusMs: 900,
          completedSessions: 1,
          completedPomodoros: 1,
          partialSessions: 0,
          byCategory: {},
          bySubcategory: {},
          byNode: {},
          updatedAt: serverTimestamp(),
        },
      );
    });
    await rebuildDailySummaries(firestore, "alice");
    const rebuilt = await summaries(firestore);
    expect(rebuilt.size).toBe(1);
    expect(
      [...rebuilt.values()].reduce((sum, item) => sum + Number(item.focusMs), 0),
    ).toBe(55 * 60_000);
    await deleteSession(firestore, "alice", "timer-record-1");
    expect(await sessions(firestore)).toHaveLength(1);
    expect(
      [...(await summaries(firestore)).values()].reduce(
        (sum, item) => sum + Number(item.focusMs),
        0,
      ),
    ).toBe(30 * 60_000);
  });
});
