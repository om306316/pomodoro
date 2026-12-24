import { describe, expect, it } from "vitest";
import type { Category } from "@/features/categories/types";
import { parseSummary } from "@/features/stats/summaries";
import {
  categoryDistribution,
  dailyTrend,
  goalProgress,
  monthlyTrend,
  rangeForTrend,
  streakStats,
  totalsForRange,
  weeklyTrend,
} from "./metrics";

const HOUR = 60 * 60 * 1000;
const summary = (dateKey: string, data: Record<string, unknown> = {}) =>
  parseSummary(dateKey, data);
const category = (id: string, name: string, ancestorIds: string[] = []): Category => ({
  id,
  name,
  description: "",
  color: "#8b6cff",
  icon: "book-open",
  parentId: ancestorIds.at(-1) ?? null,
  ancestorIds,
  order: 0,
  targetHours: null,
  targetPeriod: "day",
  isActive: true,
  createdAt: null,
  updatedAt: null,
  deletedAt: null,
});

describe("analytics period math", () => {
  const summaries = [
    summary("2026-12-21", {
      focusMs: HOUR,
      completedSessions: 1,
      completedPomodoros: 1,
      byCategory: { algorithms: HOUR },
    }),
    summary("2026-12-23", {
      focusMs: 2 * HOUR,
      partialSessions: 1,
      byCategory: { algorithms: HOUR, reading: HOUR },
    }),
  ];

  it("counts completed, partial, active-day and average totals without double counting", () => {
    expect(totalsForRange(summaries, { start: "2026-12-21", end: "2026-12-23" })).toEqual(
      {
        focusMs: 3 * HOUR,
        completedSessions: 1,
        partialSessions: 1,
        completedPomodoros: 1,
        sessions: 2,
        activeDays: 2,
        averageFocusMsPerActiveDay: 1.5 * HOUR,
      },
    );
  });

  it("builds local-day points including zeros and respects configured week starts", () => {
    const anchor = new Date(2026, 11, 23, 15);
    expect(dailyTrend(summaries, anchor, 3).map((point) => point.dateKey)).toEqual([
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
    ]);
    expect(dailyTrend(summaries, anchor, 3).map((point) => point.focusMs)).toEqual([
      HOUR,
      0,
      2 * HOUR,
    ]);
    const weekRows = [...summaries, summary("2026-12-20", { focusMs: HOUR / 2 })];
    expect(weeklyTrend(weekRows, anchor, 1, 2).map((point) => point.focusMs)).toEqual([
      HOUR / 2,
      3 * HOUR,
    ]);
    expect(weeklyTrend(weekRows, anchor, 0, 2).map((point) => point.focusMs)).toEqual([
      0,
      3.5 * HOUR,
    ]);
    expect(monthlyTrend(summaries, anchor, 2).at(-1)?.focusMs).toBe(3 * HOUR);
  });

  it("limits the category donut to top slices plus a combined remainder", () => {
    const rows = Array.from({ length: 7 }, (_, index) =>
      summary("2026-12-23", {
        byCategory: { [`cat-${index}`]: (7 - index) * HOUR },
      }),
    );
    const slices = categoryDistribution(
      rows,
      { start: "2026-12-01", end: "2026-12-31" },
      [],
    );
    expect(slices).toHaveLength(6);
    expect(slices[0]).toMatchObject({ id: "cat-0", focusMs: 7 * HOUR });
    expect(slices.at(-1)).toMatchObject({
      id: "__other__",
      label: "Other",
      focusMs: 3 * HOUR,
    });
  });

  it("uses the leaf-node aggregates for a non-overlapping subcategory breakdown", () => {
    const rows = [
      summary("2026-12-23", {
        byCategory: { math: HOUR },
        bySubcategory: { algebra: HOUR },
        byNode: { math: HOUR, algebra: HOUR },
      }),
    ];
    const categories = [
      category("math", "Math"),
      category("algebra", "Algebra", ["math"]),
    ];
    expect(
      categoryDistribution(rows, { start: "2026-12-23", end: "2026-12-23" }, categories),
    ).toMatchObject([{ id: "math", label: "Math", focusMs: HOUR }]);
    expect(
      categoryDistribution(rows, { start: "2026-12-23", end: "2026-12-23" }, categories, {
        mode: "subcategory",
      }),
    ).toMatchObject([{ id: "algebra", label: "Math / Algebra", focusMs: HOUR }]);
  });

  it("bounds chart ranges to the selected view", () => {
    const anchor = new Date(2026, 11, 23, 15);
    expect(rangeForTrend("weekly", anchor, 1)).toEqual({
      start: "2026-10-05",
      end: "2026-12-27",
    });
    expect(rangeForTrend("monthly", anchor, 1)).toEqual({
      start: "2026-01-01",
      end: "2026-12-31",
    });
  });
});

describe("streaks and goals", () => {
  it("treats rest days as neutral and keeps a current streak through today", () => {
    const summaries = ["2026-12-19", "2026-12-21", "2026-12-22", "2026-12-23"].map(
      (dateKey) => summary(dateKey, { focusMs: HOUR }),
    );
    expect(streakStats(summaries, new Date(2026, 11, 23, 12), [0])).toEqual({
      current: 4,
      longest: 4,
      lastActive: "2026-12-23",
    });
  });

  it("uses yesterday as the current streak when today is not complete", () => {
    const summaries = [
      summary("2026-12-21", { focusMs: HOUR }),
      summary("2026-12-22", { focusMs: HOUR }),
    ];
    expect(streakStats(summaries, new Date(2026, 11, 23, 12), [])).toMatchObject({
      current: 2,
      longest: 2,
    });
  });

  it("reports goal progress, caps completed goals, and handles disabled goals", () => {
    expect(goalProgress(90 * 60_000, 120 * 60_000, "daily")).toMatchObject({
      ratio: 0.75,
      remainingMs: 30 * 60_000,
      message: "30m left — you're close.",
    });
    expect(goalProgress(150, 100, "weekly").ratio).toBe(1);
    expect(goalProgress(0, 0, "daily").message).toContain("Set a daily target");
  });
});
