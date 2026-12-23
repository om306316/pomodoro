import type { Day } from "date-fns";
import { inRange, periodRange, type DateKey, type Period } from "@/lib/dates";

/** users/{uid}/dailySummaries/{dateKey}; see docs/DATA_MODEL.md. */
export interface DailySummary {
  dateKey: DateKey;
  focusMs: number;
  completedSessions: number;
  completedPomodoros: number;
  partialSessions: number;
  byCategory: Record<string, number>;
  bySubcategory: Record<string, number>;
  /** Inclusive totals for every node on each session's historical path. */
  byNode: Record<string, number>;
}

const num = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;

const msMap = (value: unknown): Record<string, number> => {
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, ms]) => [key, num(ms)]),
  );
};

export function parseSummary(
  dateKey: DateKey,
  data: Record<string, unknown>,
): DailySummary {
  return {
    dateKey,
    focusMs: num(data.focusMs),
    completedSessions: num(data.completedSessions),
    completedPomodoros: num(data.completedPomodoros),
    partialSessions: num(data.partialSessions),
    byCategory: msMap(data.byCategory),
    bySubcategory: msMap(data.bySubcategory),
    byNode: msMap(data.byNode),
  };
}

/** Focused time credited to a category node (inclusive of its subtree). */
export function nodeTotal(
  summaries: readonly DailySummary[],
  nodeId: string,
  range?: { start: DateKey; end: DateKey },
): number {
  return summaries.reduce(
    (sum, summary) =>
      !range || inRange(summary.dateKey, range)
        ? sum + (summary.byNode[nodeId] ?? 0)
        : sum,
    0,
  );
}

export interface CategoryStats {
  todayMs: number;
  weekMs: number;
  monthMs: number;
  totalMs: number;
  /** Most recent day with focus time on this node. */
  lastActive: DateKey | null;
  activeDays: number;
  target: { period: Period; targetMs: number; doneMs: number; ratio: number } | null;
}

export function categoryStats(
  summaries: readonly DailySummary[],
  nodeId: string,
  target: { hours: number | null; period: Period },
  now: Date,
  weekStartsOn: Day,
): CategoryStats {
  const ranges = {
    day: periodRange("day", now, weekStartsOn),
    week: periodRange("week", now, weekStartsOn),
    month: periodRange("month", now, weekStartsOn),
  };
  let lastActive: DateKey | null = null;
  let activeDays = 0;
  for (const summary of summaries) {
    if ((summary.byNode[nodeId] ?? 0) <= 0) continue;
    activeDays += 1;
    if (!lastActive || summary.dateKey > lastActive) lastActive = summary.dateKey;
  }
  const periodMs = {
    day: nodeTotal(summaries, nodeId, ranges.day),
    week: nodeTotal(summaries, nodeId, ranges.week),
    month: nodeTotal(summaries, nodeId, ranges.month),
  };
  const targetMs = target.hours ? target.hours * 3_600_000 : 0;
  return {
    todayMs: periodMs.day,
    weekMs: periodMs.week,
    monthMs: periodMs.month,
    totalMs: nodeTotal(summaries, nodeId),
    lastActive,
    activeDays,
    target: targetMs
      ? {
          period: target.period,
          targetMs,
          doneMs: periodMs[target.period],
          ratio: Math.min(1, periodMs[target.period] / targetMs),
        }
      : null,
  };
}
