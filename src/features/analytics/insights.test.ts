import { describe, expect, it } from "vitest";
import { productivityInsights } from "./insights";
import type { DailySummary } from "@/features/stats/summaries";

function summary(dateKey: string, focusMs: number): DailySummary {
  return {
    dateKey,
    focusMs,
    completedSessions: focusMs ? 1 : 0,
    completedPomodoros: focusMs ? 1 : 0,
    partialSessions: 0,
    byCategory: {},
    bySubcategory: {},
    byNode: {},
  };
}

describe("productivity insights", () => {
  it("does not invent insights when there is no recorded focus", () => {
    expect(
      productivityInsights([summary("2026-04-29", 0)], [], new Date(2026, 3, 30, 12)),
    ).toEqual([]);
  });

  it("compares recent focus with the actual prior period", () => {
    const insights = productivityInsights(
      [summary("2026-04-10", 60 * 60_000), summary("2026-04-20", 2 * 60 * 60_000)],
      [],
      new Date(2026, 3, 30, 12),
    );
    expect(insights[0]).toMatchObject({
      id: "two-week-trend",
      detail: expect.stringContaining("100% up"),
    });
  });

  it("reports an actual strongest weekday from the recent summaries", () => {
    const insights = productivityInsights(
      [summary("2026-04-28", 60 * 60_000)],
      [],
      new Date(2026, 3, 30, 12),
    );
    expect(insights.some((insight) => insight.id === "strongest-weekday")).toBe(true);
    expect(
      insights.find((insight) => insight.id === "strongest-weekday")?.detail,
    ).toContain("Tuesday");
  });
});
