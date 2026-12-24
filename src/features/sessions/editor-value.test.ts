import { describe, expect, it } from "vitest";
import type { Category } from "@/features/categories/types";
import {
  initialEditorFields,
  localDateTimeValue,
  resolveEditorValue,
} from "./editor-value";
import type { StudySession } from "./types";

const category = (id: string, name: string, ancestorIds: string[] = []) =>
  ({ id, name, ancestorIds }) as unknown as Category;

// The tree today: "Amazon" was renamed and DSA moved under a new parent.
const byId = new Map(
  [
    category("company", "Company Prep"),
    category("amazon", "Amazon (2027)", ["company"]),
    category("algo", "Algorithms"),
    category("dsa", "DSA", ["algo"]),
  ].map((entry) => [entry.id, entry]),
);

const session = {
  id: "s1",
  status: "partial",
  categoryPath: ["company", "amazon", "dsa"],
  categoryNames: ["Company", "Amazon", "DSA"],
  startedAt: new Date(2026, 11, 20, 9, 0, 41, 250),
  endedAt: new Date(2026, 11, 20, 9, 26, 3, 900),
  focusedMs: 24 * 60_000 + 37_000,
  notes: "",
} as StudySession;

describe("resolveEditorValue", () => {
  it("keeps exact times, duration and the historical path when only notes change", () => {
    const initial = initialEditorFields(session, new Date());
    const result = resolveEditorValue(
      session,
      initial,
      { ...initial, notes: "Graphs" },
      byId,
    );
    expect(result).toEqual({
      value: {
        startedAt: session.startedAt,
        endedAt: session.endedAt,
        focusedMs: session.focusedMs,
        status: "partial",
        categoryPath: ["company", "amazon", "dsa"],
        categoryNames: ["Company", "Amazon", "DSA"],
        notes: "Graphs",
      },
    });
  });

  it("uses the edited minutes, times and current category path for changed fields", () => {
    const initial = initialEditorFields(session, new Date());
    const started = new Date(2026, 11, 20, 8, 30);
    const result = resolveEditorValue(
      session,
      initial,
      {
        ...initial,
        started: localDateTimeValue(started),
        minutes: "20",
        categoryId: "amazon",
      },
      byId,
    );
    expect(result).toMatchObject({
      value: {
        startedAt: started,
        endedAt: session.endedAt,
        focusedMs: 20 * 60_000,
        categoryPath: ["company", "amazon"],
        categoryNames: ["Company Prep", "Amazon (2027)"],
      },
    });
  });

  it("rejects an unknown category and builds new sessions from the form", () => {
    const initial = initialEditorFields(null, new Date(2026, 11, 20, 10, 0));
    expect(
      resolveEditorValue(null, initial, { ...initial, categoryId: "gone" }, byId),
    ).toEqual({ error: "The selected category is no longer available." });
    expect(resolveEditorValue(null, initial, initial, byId)).toEqual({
      value: {
        startedAt: new Date(2026, 11, 20, 9, 35),
        endedAt: new Date(2026, 11, 20, 10, 0),
        focusedMs: 25 * 60_000,
        status: "completed",
        categoryPath: [],
        categoryNames: [],
        notes: "",
      },
    });
  });
});
