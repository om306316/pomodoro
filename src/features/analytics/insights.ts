import { eachDayOfInterval, subDays } from "date-fns";
import { categoryDistribution, totalsForRange } from "./metrics";
import type { Category } from "@/features/categories/types";
import type { DailySummary } from "@/features/stats/summaries";
import { fromDateKey, inRange, toDateKey } from "@/lib/dates";
import { formatDuration } from "@/lib/format";

export interface ProductivityInsight {
  id: string;
  title: string;
  detail: string;
}

export function productivityInsights(
  summaries: readonly DailySummary[],
  categories: readonly Category[],
  anchor: Date,
): ProductivityInsight[] {
  const end = fromDateKey(toDateKey(anchor));
  const currentRange = {
    start: toDateKey(subDays(end, 13)),
    end: toDateKey(end),
  };
  const previousRange = {
    start: toDateKey(subDays(end, 27)),
    end: toDateKey(subDays(end, 14)),
  };
  const current = totalsForRange(summaries, currentRange);
  const previous = totalsForRange(summaries, previousRange);
  const recent90Range = {
    start: toDateKey(subDays(end, 89)),
    end: toDateKey(end),
  };
  const recent90 = summaries.filter((summary) => inRange(summary.dateKey, recent90Range));

  if (!recent90.some((summary) => summary.focusMs > 0)) return [];

  const results: ProductivityInsight[] = [];
  if (current.focusMs > 0 && previous.focusMs > 0) {
    const change = Math.round(
      ((current.focusMs - previous.focusMs) / previous.focusMs) * 100,
    );
    const direction = change > 0 ? "up" : change < 0 ? "down" : "steady";
    const comparison =
      direction === "steady" ? "about the same" : `${Math.abs(change)}% ${direction}`;
    results.push({
      id: "two-week-trend",
      title: "Your recent rhythm",
      detail: `You recorded ${formatDuration(current.focusMs)} across ${current.activeDays} active days in the last 14 days — ${comparison} compared with the previous 14 days.`,
    });
  } else if (current.focusMs > 0) {
    results.push({
      id: "two-week-start",
      title: "Your recent rhythm",
      detail: `You recorded ${formatDuration(current.focusMs)} across ${current.activeDays} active days in the last 14 days. There was no recorded focus in the previous 14-day period to compare.`,
    });
  } else if (previous.focusMs > 0) {
    results.push({
      id: "two-week-pause",
      title: "Your recent rhythm",
      detail: `No focus time was recorded in the last 14 days. Your previous 14-day period included ${formatDuration(previous.focusMs)} across ${previous.activeDays} active days.`,
    });
  }

  const dates = eachDayOfInterval({
    start: fromDateKey(recent90Range.start),
    end,
  });
  const weekdayMs = Array<number>(7).fill(0);
  const weekdayCount = Array<number>(7).fill(0);
  for (const date of dates) weekdayCount[date.getDay()] += 1;
  for (const summary of recent90) {
    weekdayMs[fromDateKey(summary.dateKey).getDay()] += summary.focusMs;
  }
  const strongestDay = weekdayMs.reduce(
    (best, focusMs, day) =>
      focusMs / Math.max(weekdayCount[day]!, 1) >
      weekdayMs[best]! / Math.max(weekdayCount[best]!, 1)
        ? day
        : best,
    weekdayMs.findIndex((focusMs) => focusMs > 0),
  );
  if (strongestDay >= 0) {
    const average = weekdayMs[strongestDay]! / weekdayCount[strongestDay]!;
    const weekday = new Intl.DateTimeFormat(undefined, { weekday: "long" }).format(
      new Date(2024, 0, 7 + strongestDay),
    );
    results.push({
      id: "strongest-weekday",
      title: "A day you often focus",
      detail: `${weekday} averaged ${formatDuration(average)} of focus per day across the last 90 days.`,
    });
  }

  const last30Range = {
    start: toDateKey(subDays(end, 29)),
    end: toDateKey(end),
  };
  const topSubject = categoryDistribution(summaries, last30Range, categories).find(
    (slice) => slice.id !== "_none" && slice.id !== "__other__",
  );
  if (topSubject) {
    results.push({
      id: "top-subject",
      title: "Your most-studied subject",
      detail: `${topSubject.label} received the most recorded focus time in the last 30 days (${formatDuration(topSubject.focusMs)}).`,
    });
  }

  return results;
}
