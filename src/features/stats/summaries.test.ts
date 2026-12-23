import { describe, expect, it } from "vitest";
import { periodRange } from "@/lib/dates";
import { formatDuration } from "@/lib/format";
import { categoryStats, parseSummary } from "./summaries";

const H = 3_600_000;

const day = (dateKey: string, byNode: Record<string, number>) =>
  parseSummary(dateKey, { focusMs: 0, byNode });

describe("periodRange", () => {
  const wed = new Date(2026, 11, 23, 15, 0); // Wednesday 23 Dec 2026

  it("respects the configured week start", () => {
    expect(periodRange("week", wed, 1)).toEqual({
      start: "2026-12-21",
      end: "2026-12-27",
    });
    expect(periodRange("week", wed, 0)).toEqual({
      start: "2026-12-20",
      end: "2026-12-26",
    });
    expect(periodRange("week", wed, 6)).toEqual({
      start: "2026-12-19",
      end: "2026-12-25",
    });
  });

  it("covers the day and the calendar month", () => {
    expect(periodRange("day", wed, 1)).toEqual({
      start: "2026-12-23",
      end: "2026-12-23",
    });
    expect(periodRange("month", wed, 1)).toEqual({
      start: "2026-12-01",
      end: "2026-12-31",
    });
  });
});

describe("categoryStats", () => {
  const now = new Date(2026, 11, 23, 15, 0);
  const summaries = [
    day("2026-11-30", { dsa: 2 * H }),
    day("2026-12-02", { dsa: 1 * H, amazon: 1 * H }),
    day("2026-12-21", { dsa: 0.5 * H }),
    day("2026-12-23", { dsa: 0.25 * H, other: 9 * H }),
  ];

  it("sums inclusive node totals per period", () => {
    const stats = categoryStats(summaries, "dsa", { hours: 2, period: "week" }, now, 1);
    expect(stats).toMatchObject({
      todayMs: 0.25 * H,
      weekMs: 0.75 * H,
      monthMs: 1.75 * H,
      totalMs: 3.75 * H,
      lastActive: "2026-12-23",
      activeDays: 4,
    });
    expect(stats.target).toEqual({
      period: "week",
      targetMs: 2 * H,
      doneMs: 0.75 * H,
      ratio: 0.375,
    });
  });

  it("caps target progress and is empty without data", () => {
    expect(
      categoryStats(summaries, "dsa", { hours: 0.5, period: "month" }, now, 1).target
        ?.ratio,
    ).toBe(1);
    const none = categoryStats([], "dsa", { hours: null, period: "week" }, now, 1);
    expect(none).toMatchObject({
      totalMs: 0,
      lastActive: null,
      activeDays: 0,
      target: null,
    });
  });

  it("ignores malformed summary values", () => {
    const parsed = parseSummary("2026-12-01", {
      byNode: { dsa: "x", ok: 5 },
      focusMs: NaN,
    });
    expect(parsed.byNode).toEqual({ dsa: 0, ok: 5 });
    expect(parsed.focusMs).toBe(0);
  });
});

describe("formatDuration", () => {
  it("formats whole minutes", () => {
    expect(formatDuration(0)).toBe("0m");
    expect(formatDuration(59_999)).toBe("0m");
    expect(formatDuration(45 * 60_000)).toBe("45m");
    expect(formatDuration(2 * H)).toBe("2h");
    expect(formatDuration(2 * H + 15 * 60_000)).toBe("2h 15m");
  });
});
