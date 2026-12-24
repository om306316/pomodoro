import { describe, expect, it } from "vitest";
import { applySessionDelta, summarizeSessions } from "./repository";
import type { StudySession } from "./types";

const start = new Date("2026-12-20T09:00:00");

function session(overrides: Partial<StudySession> = {}): StudySession {
  return {
    id: "session-1",
    userId: "user-1",
    type: "focus",
    mode: "pomodoro",
    status: "completed",
    categoryId: "company",
    subcategoryId: "dsa",
    categoryPath: ["company", "amazon", "dsa"],
    categoryNames: ["Company", "Amazon", "DSA"],
    startedAt: start,
    endedAt: new Date(start.getTime() + 25 * 60_000),
    focusedMs: 25 * 60_000,
    configuredMs: 25 * 60_000,
    pausedMs: 0,
    dateKey: "2026-12-20",
    notes: "",
    source: "timer",
    createdAt: start,
    updatedAt: start,
    correctedAt: null,
    ...overrides,
  };
}

describe("session summary math", () => {
  it("credits each historical ancestor once without using path totals for overall time", () => {
    const summary = summarizeSessions("2026-12-20", [session()]);
    expect(summary.focusMs).toBe(25 * 60_000);
    expect(summary.byCategory.company).toBe(25 * 60_000);
    expect(summary.bySubcategory.dsa).toBe(25 * 60_000);
    expect(summary.byNode).toEqual({
      company: 25 * 60_000,
      amazon: 25 * 60_000,
      dsa: 25 * 60_000,
    });
    expect(summary.completedPomodoros).toBe(1);
  });

  it("separates completed Pomodoros from custom, manual, and partial records", () => {
    const sessions = [
      session(),
      session({ id: "custom", mode: "custom" }),
      session({ id: "manual", mode: "manual", source: "manual" }),
      session({ id: "partial", status: "partial" }),
    ];
    const summary = summarizeSessions("2026-12-20", sessions);
    expect(summary.completedSessions).toBe(3);
    expect(summary.completedPomodoros).toBe(1);
    expect(summary.partialSessions).toBe(1);
    expect(summary.focusMs).toBe(100 * 60_000);
  });

  it("subtracts the old historical path when a session moves or changes date", () => {
    const original = session();
    const corrected = session({
      ...original,
      categoryId: "math",
      subcategoryId: null,
      categoryPath: ["math"],
      categoryNames: ["Math"],
      dateKey: "2026-12-21",
      mode: "custom",
    });
    const oldSummary = applySessionDelta(
      summarizeSessions("2026-12-20", [original]),
      original,
      -1,
    );
    const newSummary = applySessionDelta(
      summarizeSessions("2026-12-21", []),
      corrected,
      1,
    );
    expect(oldSummary.focusMs).toBe(0);
    expect(oldSummary.byNode).toEqual({});
    expect(oldSummary.completedPomodoros).toBe(0);
    expect(newSummary.focusMs).toBe(25 * 60_000);
    expect(newSummary.byNode).toEqual({ math: 25 * 60_000 });
    expect(newSummary.completedPomodoros).toBe(0);
  });
});
