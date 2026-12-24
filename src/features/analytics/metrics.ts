import {
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
  subWeeks,
} from "date-fns";
import { fromDateKey, inRange, toDateKey, type DateKey } from "@/lib/dates";
import type { Category } from "@/features/categories/types";
import type { DailySummary } from "@/features/stats/summaries";
import type { WeekStart } from "@/features/settings/types";
import { formatDuration } from "@/lib/format";

export const HOUR_MS = 60 * 60 * 1000;

export interface PeriodTotals {
  focusMs: number;
  completedSessions: number;
  partialSessions: number;
  completedPomodoros: number;
  sessions: number;
  activeDays: number;
  averageFocusMsPerActiveDay: number;
}

export interface TrendPoint {
  dateKey: DateKey;
  label: string;
  focusMs: number;
  focusHours: number;
}

export interface CategorySlice {
  id: string;
  label: string;
  focusMs: number;
  focusHours: number;
}

export type DistributionMode = "category" | "subcategory";

export interface StreakStats {
  current: number;
  longest: number;
  lastActive: DateKey | null;
}

export interface GoalProgress {
  ratio: number;
  remainingMs: number;
  message: string;
}

export function totalsForRange(
  summaries: readonly DailySummary[],
  range: { start: DateKey; end: DateKey },
): PeriodTotals {
  const selected = summaries.filter((summary) => inRange(summary.dateKey, range));
  const focusMs = selected.reduce((total, summary) => total + summary.focusMs, 0);
  const completedSessions = selected.reduce(
    (total, summary) => total + summary.completedSessions,
    0,
  );
  const partialSessions = selected.reduce(
    (total, summary) => total + summary.partialSessions,
    0,
  );
  const completedPomodoros = selected.reduce(
    (total, summary) => total + summary.completedPomodoros,
    0,
  );
  const activeDays = selected.filter((summary) => summary.focusMs > 0).length;
  return {
    focusMs,
    completedSessions,
    partialSessions,
    completedPomodoros,
    sessions: completedSessions + partialSessions,
    activeDays,
    averageFocusMsPerActiveDay: activeDays ? focusMs / activeDays : 0,
  };
}

function sumFocus(
  summaries: readonly DailySummary[],
  start: DateKey,
  end: DateKey,
): number {
  return summaries.reduce(
    (total, summary) =>
      summary.dateKey >= start && summary.dateKey <= end
        ? total + summary.focusMs
        : total,
    0,
  );
}

function point(date: Date, label: string, focusMs: number): TrendPoint {
  return {
    dateKey: toDateKey(date),
    label,
    focusMs,
    focusHours: focusMs / HOUR_MS,
  };
}

export function dailyTrend(
  summaries: readonly DailySummary[],
  anchor: Date,
  days = 14,
): TrendPoint[] {
  const end = fromDateKey(toDateKey(anchor));
  const start = subDays(end, Math.max(1, days) - 1);
  return eachDayOfInterval({ start, end }).map((date) => {
    const key = toDateKey(date);
    return point(date, format(date, "EEE · MMM d"), sumFocus(summaries, key, key));
  });
}

export function weeklyTrend(
  summaries: readonly DailySummary[],
  anchor: Date,
  weekStartsOn: WeekStart,
  weeks = 12,
): TrendPoint[] {
  const currentStart = startOfWeek(anchor, { weekStartsOn });
  const firstStart = subWeeks(currentStart, Math.max(1, weeks) - 1);
  return Array.from({ length: Math.max(1, weeks) }, (_, index) => {
    const start = addWeeks(firstStart, index);
    const end = endOfWeek(start, { weekStartsOn });
    const startKey = toDateKey(start);
    return point(
      start,
      format(start, "MMM d"),
      sumFocus(summaries, startKey, toDateKey(end)),
    );
  });
}

export function monthlyTrend(
  summaries: readonly DailySummary[],
  anchor: Date,
  months = 12,
): TrendPoint[] {
  const currentStart = startOfMonth(anchor);
  const firstStart = subMonths(currentStart, Math.max(1, months) - 1);
  return Array.from({ length: Math.max(1, months) }, (_, index) => {
    const start = addMonths(firstStart, index);
    return point(
      start,
      format(start, "MMM yy"),
      sumFocus(summaries, toDateKey(start), toDateKey(endOfMonth(start))),
    );
  });
}

export function categoryDistribution(
  summaries: readonly DailySummary[],
  range: { start: DateKey; end: DateKey },
  categories: readonly Category[],
  options: { mode?: DistributionMode; maxSlices?: number } = {},
): CategorySlice[] {
  const mode = options.mode ?? "category";
  const maxSlices = options.maxSlices ?? 6;
  const names = new Map(categories.map((category) => [category.id, category]));
  const totals = new Map<string, number>();
  for (const summary of summaries) {
    if (!inRange(summary.dateKey, range)) continue;
    const breakdown = mode === "category" ? summary.byCategory : summary.bySubcategory;
    for (const [id, focusMs] of Object.entries(breakdown)) {
      if (focusMs > 0) totals.set(id, (totals.get(id) ?? 0) + focusMs);
    }
  }
  const slices = [...totals.entries()]
    .map(([id, focusMs]) => {
      const category = names.get(id);
      const path =
        mode === "subcategory" && category
          ? [...category.ancestorIds, category.id]
              .map((nodeId) => names.get(nodeId)?.name)
              .filter((name): name is string => Boolean(name))
              .join(" / ")
          : category?.name;
      return {
        id,
        label:
          id === "_none"
            ? "Uncategorized"
            : path
              ? `${path}${category?.deletedAt ? " (archived)" : ""}`
              : "Archived category",
        focusMs,
        focusHours: focusMs / HOUR_MS,
      };
    })
    .sort((a, b) => b.focusMs - a.focusMs || a.label.localeCompare(b.label));
  const visibleCount = Math.max(1, maxSlices);
  if (slices.length <= visibleCount) return slices;
  const visible = slices.slice(0, visibleCount - 1);
  const otherFocusMs = slices
    .slice(visibleCount - 1)
    .reduce((total, slice) => total + slice.focusMs, 0);
  visible.push({
    id: "__other__",
    label: "Other",
    focusMs: otherFocusMs,
    focusHours: otherFocusMs / HOUR_MS,
  });
  return visible;
}

export function streakStats(
  summaries: readonly DailySummary[],
  now: Date,
  restDays: readonly number[],
): StreakStats {
  const todayKey = toDateKey(now);
  const active = new Set(
    summaries
      .filter((summary) => summary.focusMs > 0 && summary.dateKey <= todayKey)
      .map((summary) => summary.dateKey),
  );
  if (active.size === 0) return { current: 0, longest: 0, lastActive: null };

  const lastActive = [...active].sort().at(-1) ?? null;
  const earliest = fromDateKey([...active].sort()[0]!);
  const rest = new Set(restDays);

  let current = 0;
  let cursor = fromDateKey(todayKey);
  if (!active.has(todayKey) && !rest.has(cursor.getDay())) {
    cursor = subDays(cursor, 1);
  }
  while (toDateKey(cursor) >= toDateKey(earliest)) {
    const key = toDateKey(cursor);
    if (!rest.has(cursor.getDay())) {
      if (!active.has(key)) break;
      current += 1;
    }
    cursor = subDays(cursor, 1);
  }

  let longest = 0;
  let run = 0;
  const today = fromDateKey(todayKey);
  for (const date of eachDayOfInterval({ start: earliest, end: today })) {
    const key = toDateKey(date);
    if (rest.has(date.getDay())) continue;
    if (active.has(key)) {
      run += 1;
      longest = Math.max(longest, run);
    } else {
      run = 0;
    }
  }

  return { current, longest, lastActive };
}

export function goalProgress(
  doneMs: number,
  targetMs: number,
  period: string,
): GoalProgress {
  const done = Number.isFinite(doneMs) ? Math.max(0, doneMs) : 0;
  const target = Number.isFinite(targetMs) ? Math.max(0, targetMs) : 0;
  const remainingMs = Math.max(0, target - done);
  const ratio = target > 0 ? Math.min(1, done / target) : 0;
  const message =
    target <= 0
      ? `Set a ${period} target to track your progress.`
      : remainingMs === 0
        ? `${period[0]?.toUpperCase()}${period.slice(1)} goal reached. Nice work.`
        : ratio >= 0.75
          ? `${formatDuration(remainingMs)} left — you're close.`
          : `${formatDuration(remainingMs)} left in your ${period} goal.`;
  return { ratio, remainingMs, message };
}

export function rangeForTrend(
  view: "daily" | "weekly" | "monthly",
  anchor: Date,
  weekStartsOn: WeekStart,
): { start: DateKey; end: DateKey } {
  if (view === "daily") {
    const end = fromDateKey(toDateKey(anchor));
    return { start: toDateKey(subDays(end, 13)), end: toDateKey(end) };
  }
  if (view === "weekly") {
    const currentStart = startOfWeek(anchor, { weekStartsOn });
    return {
      start: toDateKey(subWeeks(currentStart, 11)),
      end: toDateKey(endOfWeek(anchor, { weekStartsOn })),
    };
  }
  const currentStart = startOfMonth(anchor);
  return {
    start: toDateKey(subMonths(currentStart, 11)),
    end: toDateKey(endOfMonth(anchor)),
  };
}
