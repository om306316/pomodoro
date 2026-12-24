"use client";

import { addDays, format, startOfWeek } from "date-fns";
import { ChevronLeft, ChevronRight, SlidersHorizontal } from "lucide-react";
import { motion } from "motion/react";
import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useCategories } from "@/features/categories/categories-provider";
import type { Category } from "@/features/categories/types";
import { useEffectiveMotion } from "@/features/settings/appearance-store";
import { useSettings } from "@/features/settings/settings-provider";
import type { WeekStart } from "@/features/settings/types";
import { useSummaries } from "@/features/stats/summaries-provider";
import type { DailySummary } from "@/features/stats/summaries";
import { fromDateKey, toDateKey, type DateKey } from "@/lib/dates";
import { formatDuration, formatHours } from "@/lib/format";
import { cn } from "@/lib/utils";
import { buildYearGrid, clampToYear, heatLevel } from "./heatmap";

const WEEK_START_OPTIONS: { value: WeekStart; label: string }[] = [
  { value: 0, label: "Sunday" },
  { value: 1, label: "Monday" },
  { value: 6, label: "Saturday" },
];

function parseWeekStart(value: string): WeekStart | null {
  if (value === "0") return 0;
  if (value === "1") return 1;
  if (value === "6") return 6;
  return null;
}

function validThresholds(values: string[]): values is [string, string, string] {
  if (values.length !== 3) return false;
  const parsed = values.map(Number);
  return (
    parsed.every((value) => Number.isFinite(value) && value > 0 && value <= 24) &&
    parsed[0] < parsed[1] &&
    parsed[1] < parsed[2]
  );
}

function shortThresholdCaption(
  level: 1 | 2 | 3 | 4,
  thresholds: [number, number, number],
) {
  const [first, second, third] = thresholds.map((hours) => Number(hours.toFixed(2)));
  if (level === 1) return `≤${formatHours(first)}`;
  if (level === 2) return `>${formatHours(first)}–${formatHours(second)}`;
  if (level === 3) return `>${formatHours(second)}–${formatHours(third)}`;
  return `>${formatHours(third)}`;
}

function LegendItem({ level, label }: { level: 0 | 1 | 2 | 3 | 4; label: string }) {
  return (
    <span role="listitem" className="inline-flex items-center gap-1.5">
      <span
        className={cn(
          "size-3 rounded-[3px]",
          level === 0 && "bg-heat-0",
          level === 1 && "bg-heat-1",
          level === 2 && "bg-heat-2",
          level === 3 && "bg-heat-3",
          level === 4 && "bg-heat-4",
        )}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}

function HeatmapPreferences() {
  const { settings, updateSettings, loading } = useSettings();
  const [weekStart, setWeekStart] = useState<WeekStart>(
    settings.productivity.weekStartsOn,
  );
  const [thresholds, setThresholds] = useState<string[]>(
    settings.productivity.heatmapThresholdsHours.map(String),
  );
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!validThresholds(thresholds)) return;
    setSaving(true);
    try {
      await updateSettings({
        productivity: {
          weekStartsOn: weekStart,
          heatmapThresholdsHours: [
            Number(thresholds[0]),
            Number(thresholds[1]),
            Number(thresholds[2]),
          ],
        },
      });
      toast.success("Heatmap preferences saved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save preferences.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" aria-label="Heatmap settings">
          <SlidersHorizontal aria-hidden="true" />
          <span className="hidden sm:inline">Heatmap settings</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-4">
        <PopoverHeader>
          <PopoverTitle>Heatmap appearance</PopoverTitle>
          <p className="text-xs text-muted-foreground">
            These preferences are saved to your account.
          </p>
        </PopoverHeader>
        <div className="space-y-2">
          <Label htmlFor="heatmap-week-start">Week starts on</Label>
          <Select
            value={String(weekStart)}
            onValueChange={(value) => {
              const next = parseWeekStart(value);
              if (next !== null) setWeekStart(next);
            }}
          >
            <SelectTrigger id="heatmap-week-start" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {WEEK_START_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={String(option.value)}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Daily focus thresholds</legend>
          <p className="text-xs text-muted-foreground">
            Upper bounds for intensity levels 1–3, in hours.
          </p>
          <div className="grid grid-cols-3 gap-2">
            {thresholds.map((value, index) => (
              <div key={index} className="space-y-1">
                <Label htmlFor={`heatmap-threshold-${index + 1}`} className="text-xs">
                  Level {index + 1}
                </Label>
                <Input
                  id={`heatmap-threshold-${index + 1}`}
                  type="number"
                  min="0.5"
                  max="24"
                  step="0.5"
                  value={value}
                  onChange={(event) =>
                    setThresholds((previous) =>
                      previous.map((threshold, itemIndex) =>
                        itemIndex === index ? event.target.value : threshold,
                      ),
                    )
                  }
                />
              </div>
            ))}
          </div>
          {!validThresholds(thresholds) && (
            <p className="text-xs text-destructive" role="status">
              Enter three increasing values above 0 and no greater than 24.
            </p>
          )}
        </fieldset>
        <Button
          className="w-full"
          onClick={() => void save()}
          disabled={loading || saving || !validThresholds(thresholds)}
        >
          {saving ? "Saving…" : "Save preferences"}
        </Button>
      </PopoverContent>
    </Popover>
  );
}

function CategoryRows({
  categories,
  parentId,
  summary,
  depth = 0,
}: {
  categories: Category[];
  parentId: string;
  summary: DailySummary;
  depth?: number;
}) {
  const children = categories
    .filter(
      (category) =>
        category.parentId === parentId && (summary.byNode[category.id] ?? 0) > 0,
    )
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

  return children.map((category) => (
    <li key={category.id} className="list-none">
      <div
        className="flex items-center justify-between gap-3 py-1.5"
        style={{ paddingInlineStart: depth * 14 }}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate">{category.name}</span>
          {category.deletedAt && (
            <Badge variant="outline" className="shrink-0 text-[10px]">
              Archived
            </Badge>
          )}
        </span>
        <span className="tabular shrink-0 text-muted-foreground">
          {formatDuration(summary.byNode[category.id] ?? 0)}
        </span>
      </div>
      <CategoryRows
        categories={categories}
        parentId={category.id}
        summary={summary}
        depth={depth + 1}
      />
    </li>
  ));
}

function DailyDetail({
  dateKey,
  summary,
  categories,
}: {
  dateKey: DateKey;
  summary: DailySummary | undefined;
  categories: Category[];
}) {
  const focusMs = summary?.focusMs ?? 0;
  const byCategory = summary?.byCategory ?? {};
  const byNode = summary?.byNode ?? {};
  const roots = categories
    .filter(
      (category) => category.parentId === null && (byCategory[category.id] ?? 0) > 0,
    )
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  const missingRoots = Object.entries(byCategory).filter(
    ([id, value]) => id !== "_none" && value > 0 && !roots.some((root) => root.id === id),
  );

  return (
    <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{format(fromDateKey(dateKey), "EEEE, MMMM d, yyyy")}</DialogTitle>
        <DialogDescription>
          {formatDuration(focusMs)} focused · {summary?.completedSessions ?? 0} completed{" "}
          {(summary?.completedSessions ?? 0) === 1 ? "session" : "sessions"} ·{" "}
          {summary?.partialSessions ?? 0} partial
        </DialogDescription>
      </DialogHeader>
      {focusMs === 0 ? (
        <p className="rounded-lg bg-muted/60 p-4 text-sm text-muted-foreground">
          No study time was recorded on this day.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {roots.map((root) => (
            <li key={root.id} className="list-none">
              <div className="flex items-center justify-between gap-3 py-2 font-medium">
                <span className="truncate">{root.name}</span>
                <span className="tabular shrink-0 text-muted-foreground">
                  {formatDuration(byCategory[root.id] ?? 0)}
                </span>
              </div>
              <ul>
                <CategoryRows
                  categories={categories}
                  parentId={root.id}
                  summary={summary!}
                  depth={1}
                />
              </ul>
            </li>
          ))}
          {Object.entries(byCategory)
            .filter(([id, value]) => id === "_none" && value > 0)
            .map(([, value]) => (
              <li
                key="uncategorized"
                className="flex list-none items-center justify-between gap-3 py-2 font-medium"
              >
                <span>Uncategorized</span>
                <span className="tabular text-muted-foreground">
                  {formatDuration(value)}
                </span>
              </li>
            ))}
          {missingRoots.map(([id, value]) => (
            <li
              key={id}
              className="flex list-none items-center justify-between gap-3 py-2 font-medium"
            >
              <span>Archived category</span>
              <span className="tabular text-muted-foreground">
                {formatDuration(value)}
              </span>
            </li>
          ))}
          {roots.length === 0 && Object.keys(byNode).length === 0 && (
            <li className="list-none py-2 text-sm text-muted-foreground">
              Category detail is not available for these records.
            </li>
          )}
        </ul>
      )}
    </DialogContent>
  );
}

export function HeatmapScreen() {
  const { summaries, loading, error } = useSummaries();
  const { categories } = useCategories();
  const { settings } = useSettings();
  const motionLevel = useEffectiveMotion();
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [selectedDate, setSelectedDate] = useState<DateKey | null>(null);
  const [focusedDate, setFocusedDate] = useState(() =>
    toDateKey(new Date(new Date().getFullYear(), 0, 1)),
  );
  const cellRefs = useRef(new Map<DateKey, HTMLButtonElement>());
  const currentYear = new Date().getFullYear();
  const thresholds = settings.productivity.heatmapThresholdsHours;
  const grid = useMemo(
    () => buildYearGrid(year, settings.productivity.weekStartsOn),
    [year, settings.productivity.weekStartsOn],
  );
  const summariesByDay = useMemo(
    () => new Map(summaries.map((summary) => [summary.dateKey, summary])),
    [summaries],
  );
  const selectedSummary = selectedDate ? summariesByDay.get(selectedDate) : undefined;
  const yearStats = useMemo(() => {
    const yearSummaries = summaries.filter((summary) =>
      summary.dateKey.startsWith(`${year}-`),
    );
    const active = yearSummaries.filter((summary) => summary.focusMs > 0);
    const best = active.reduce<DailySummary | null>(
      (maximum, summary) =>
        !maximum || summary.focusMs > maximum.focusMs ? summary : maximum,
      null,
    );
    return {
      focusMs: active.reduce((total, summary) => total + summary.focusMs, 0),
      activeDays: active.length,
      bestDay: best,
    };
  }, [summaries, year]);

  if (error) {
    return <ErrorState title="Could not load your heatmap" description={error.message} />;
  }

  const onCellKeyDown = (event: KeyboardEvent<HTMLButtonElement>, dateKey: DateKey) => {
    const date = fromDateKey(dateKey);
    const weekStart = startOfWeek(date, {
      weekStartsOn: settings.productivity.weekStartsOn,
    });
    let target: Date | null = null;
    if (event.key === "ArrowLeft") target = addDays(date, -1);
    if (event.key === "ArrowRight") target = addDays(date, 1);
    if (event.key === "ArrowUp") target = addDays(date, -7);
    if (event.key === "ArrowDown") target = addDays(date, 7);
    if (event.key === "Home") target = weekStart;
    if (event.key === "End") target = addDays(weekStart, 6);
    if (!target) return;
    event.preventDefault();
    const next = clampToYear(target, year);
    const nextKey = toDateKey(next);
    setFocusedDate(nextKey);
    cellRefs.current.get(nextKey)?.focus();
  };

  const weekStart = settings.productivity.weekStartsOn;
  const weekdays = grid.weekdays;
  const flatDays = grid.weeks.flatMap((week) => week);
  const activeCellCount = yearStats.activeDays;
  const changeYear = (nextYear: number) => {
    setYear(nextYear);
    setFocusedDate(toDateKey(new Date(nextYear, 0, 1)));
    setSelectedDate(null);
  };

  return (
    <main>
      <PageHeader
        eyebrow="Your consistency"
        title="Year in focus"
        description="A year of real study time, one day at a time."
        actions={
          <>
            <HeatmapPreferences
              key={`${settings.productivity.weekStartsOn}-${thresholds.join("-")}`}
            />
            <div className="flex items-center gap-1 rounded-lg border border-border bg-card/70 p-1">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Previous year"
                onClick={() => changeYear(year - 1)}
              >
                <ChevronLeft aria-hidden="true" />
              </Button>
              <span className="min-w-12 text-center text-sm font-medium tabular">
                {year}
              </span>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Next year"
                disabled={year >= currentYear}
                onClick={() => changeYear(Math.min(currentYear, year + 1))}
              >
                <ChevronRight aria-hidden="true" />
              </Button>
            </div>
          </>
        }
      />

      <section
        className="mb-5 grid gap-3 sm:grid-cols-3"
        aria-label={`${year} focus summary`}
      >
        <div className="glass rounded-xl p-4">
          <p className="text-xs text-muted-foreground">Focused this year</p>
          <p className="mt-1 text-xl font-semibold tabular">
            {loading ? "—" : formatDuration(yearStats.focusMs)}
          </p>
        </div>
        <div className="glass rounded-xl p-4">
          <p className="text-xs text-muted-foreground">Days with focus</p>
          <p className="mt-1 text-xl font-semibold tabular">
            {loading ? "—" : activeCellCount}
          </p>
        </div>
        <div className="glass rounded-xl p-4">
          <p className="text-xs text-muted-foreground">Strongest day</p>
          <p className="mt-1 text-base font-semibold">
            {loading
              ? "—"
              : yearStats.bestDay
                ? `${format(fromDateKey(yearStats.bestDay.dateKey), "MMM d")} · ${formatDuration(yearStats.bestDay.focusMs)}`
                : "No recorded focus"}
          </p>
        </div>
      </section>

      <section className="glass rounded-2xl p-4 sm:p-6" aria-labelledby="heatmap-title">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="heatmap-title" className="font-medium tracking-tight">
              Daily focus
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Select a day for its category breakdown. Use arrow keys to move, then Enter
              to open details. Weeks start on{" "}
              {WEEK_START_OPTIONS.find((option) => option.value === weekStart)?.label}.
            </p>
          </div>
          {loading && (
            <span className="text-xs text-muted-foreground" role="status">
              Loading activity…
            </span>
          )}
        </div>

        <div
          className="overflow-x-auto pb-2"
          tabIndex={0}
          aria-label={`${year} daily focus grid`}
        >
          <div className="w-max">
            <div
              className="mb-2 grid h-4 gap-x-[3px] text-[10px] text-muted-foreground"
              aria-hidden="true"
              style={{ gridTemplateColumns: `repeat(${grid.weeks.length}, 11px)` }}
            >
              {grid.months.map((month) => (
                <span
                  key={month.label}
                  className="whitespace-nowrap"
                  style={{ gridColumnStart: month.weekIndex + 1 }}
                >
                  {month.label}
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <div
                className="grid grid-rows-7 gap-y-[3px] text-[9px] leading-[11px] text-muted-foreground"
                aria-hidden="true"
              >
                {weekdays.map((day, index) => (
                  <span key={`${day}-${index}`} className="w-6">
                    {index % 2 === 0 ? day : ""}
                  </span>
                ))}
              </div>
              <div
                role="group"
                aria-label={`${year} focus activity, arranged by week`}
                className="grid grid-rows-7 grid-flow-col gap-[3px]"
                style={{
                  gridTemplateColumns: `repeat(${grid.weeks.length}, 11px)`,
                }}
              >
                {flatDays.map((dateKey, index) => {
                  if (!dateKey) {
                    return (
                      <span
                        key={`empty-${index}`}
                        className="size-[11px]"
                        aria-hidden="true"
                      />
                    );
                  }
                  const summary = summariesByDay.get(dateKey);
                  const focusMs = summary?.focusMs ?? 0;
                  const level = heatLevel(focusMs, thresholds);
                  const date = fromDateKey(dateKey);
                  const fullMotion = motionLevel === "full";
                  return (
                    <Tooltip key={dateKey}>
                      <TooltipTrigger asChild>
                        <motion.button
                          ref={(element) => {
                            if (element) cellRefs.current.set(dateKey, element);
                            else cellRefs.current.delete(dateKey);
                          }}
                          type="button"
                          data-heat-date={dateKey}
                          data-level={level}
                          aria-label={`${format(date, "EEEE, MMMM d, yyyy")}: ${focusMs > 0 ? `${formatDuration(focusMs)} focused` : "no recorded focus"}`}
                          aria-haspopup="dialog"
                          tabIndex={focusedDate === dateKey ? 0 : -1}
                          onFocus={() => setFocusedDate(dateKey)}
                          onKeyDown={(event) => onCellKeyDown(event, dateKey)}
                          onClick={() => setSelectedDate(dateKey)}
                          initial={fullMotion ? { opacity: 0, scale: 0.78 } : false}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{
                            duration: fullMotion ? 0.18 : 0,
                            delay: fullMotion
                              ? Math.min(Math.floor(index / 7) * 0.006, 0.3)
                              : 0,
                          }}
                          className={cn(
                            "relative z-0 size-[11px] rounded-[3px] border border-foreground/5 bg-heat-0 outline-none transition-[filter,box-shadow,transform] duration-150 hover:z-10 hover:brightness-125 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
                            level === 1 && "bg-heat-1",
                            level === 2 && "bg-heat-2",
                            level === 3 && "bg-heat-3",
                            level === 4 &&
                              "bg-heat-4 shadow-[0_0_9px_color-mix(in_oklch,var(--ring)_40%,transparent)]",
                            fullMotion && "hover:scale-125",
                          )}
                        />
                      </TooltipTrigger>
                      <TooltipContent side="top" className="text-xs">
                        {format(date, "EEE, MMM d")} ·{" "}
                        {focusMs > 0 ? formatDuration(focusMs) : "No focus"}
                      </TooltipContent>
                    </Tooltip>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <p className="text-xs text-muted-foreground">
            {loading
              ? "Your recorded days will appear here."
              : activeCellCount === 0
                ? `No study time recorded in ${year} yet.`
                : `${activeCellCount} ${activeCellCount === 1 ? "day" : "days"} with recorded focus in ${year}.`}
          </p>
          <div
            role="list"
            aria-label="Focus time intensity thresholds"
            className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground"
          >
            <LegendItem level={0} label="No focus" />
            {([1, 2, 3, 4] as const).map((level) => (
              <LegendItem
                key={level}
                level={level}
                label={shortThresholdCaption(level, thresholds)}
              />
            ))}
          </div>
        </div>
      </section>

      <Dialog
        open={selectedDate !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedDate(null);
        }}
      >
        {selectedDate && (
          <DailyDetail
            dateKey={selectedDate}
            summary={selectedSummary}
            categories={categories}
          />
        )}
      </Dialog>
    </main>
  );
}
