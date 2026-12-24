import {
  addDays,
  differenceInCalendarWeeks,
  eachDayOfInterval,
  endOfWeek,
  format,
  startOfWeek,
} from "date-fns";
import { toDateKey, type DateKey } from "@/lib/dates";
import type { WeekStart } from "@/features/settings/types";

export interface HeatmapYear {
  weeks: (DateKey | null)[][];
  months: { label: string; weekIndex: number }[];
  weekdays: string[];
}

export function buildYearGrid(year: number, weekStartsOn: WeekStart): HeatmapYear {
  const firstDay = new Date(year, 0, 1);
  const lastDay = new Date(year, 11, 31);
  const firstWeek = startOfWeek(firstDay, { weekStartsOn });
  const lastWeek = endOfWeek(lastDay, { weekStartsOn });
  const days = eachDayOfInterval({ start: firstWeek, end: lastWeek });
  const weeks: (DateKey | null)[][] = [];

  for (let index = 0; index < days.length; index += 7) {
    weeks.push(
      days.slice(index, index + 7).map((day) => {
        return day.getFullYear() === year ? toDateKey(day) : null;
      }),
    );
  }

  const months = Array.from({ length: 12 }, (_, month) => {
    const date = new Date(year, month, 1);
    const weekIndex = differenceInCalendarWeeks(date, firstWeek, { weekStartsOn });
    return { label: format(date, "MMM"), weekIndex };
  });

  return {
    weeks,
    months,
    weekdays: Array.from({ length: 7 }, (_, index) =>
      format(addDays(firstWeek, index), "EEE"),
    ),
  };
}

export function heatLevel(
  focusMs: number,
  thresholdsHours: readonly [number, number, number],
): 0 | 1 | 2 | 3 | 4 {
  if (!Number.isFinite(focusMs) || focusMs <= 0) return 0;
  const hours = focusMs / 3_600_000;
  if (hours <= thresholdsHours[0]) return 1;
  if (hours <= thresholdsHours[1]) return 2;
  if (hours <= thresholdsHours[2]) return 3;
  return 4;
}

export function clampToYear(date: Date, year: number): Date {
  if (date.getFullYear() < year) return new Date(year, 0, 1);
  if (date.getFullYear() > year) return new Date(year, 11, 31);
  return date;
}
