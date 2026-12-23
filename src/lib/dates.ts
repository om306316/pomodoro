import {
  endOfMonth,
  endOfWeek,
  format,
  startOfMonth,
  startOfWeek,
  type Day,
} from "date-fns";

/** Local calendar date `YYYY-MM-DD` (see DECISIONS.md D-008). */
export type DateKey = string;

export function toDateKey(date: Date): DateKey {
  return format(date, "yyyy-MM-dd");
}

export function fromDateKey(key: DateKey): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export type Period = "day" | "week" | "month";

/** Inclusive date-key range of the period containing `now`. */
export function periodRange(
  period: Period,
  now: Date,
  weekStartsOn: Day,
): { start: DateKey; end: DateKey } {
  if (period === "day") {
    const key = toDateKey(now);
    return { start: key, end: key };
  }
  if (period === "week") {
    return {
      start: toDateKey(startOfWeek(now, { weekStartsOn })),
      end: toDateKey(endOfWeek(now, { weekStartsOn })),
    };
  }
  return { start: toDateKey(startOfMonth(now)), end: toDateKey(endOfMonth(now)) };
}

/** Date keys compare correctly as strings. */
export function inRange(key: DateKey, range: { start: DateKey; end: DateKey }) {
  return key >= range.start && key <= range.end;
}
