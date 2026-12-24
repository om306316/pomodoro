"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { categoryStats } from "@/features/stats/summaries";
import { useSummaries } from "@/features/stats/summaries-provider";
import { useCategories } from "@/features/categories/categories-provider";
import { useSettings } from "@/features/settings/settings-provider";
import { formatDuration } from "@/lib/format";
import { periodRange } from "@/lib/dates";
import { totalsForRange } from "@/features/analytics/metrics";
import { GoalCard } from "./goal-card";

export function GoalsPanel({ now }: { now: Date }) {
  const { summaries, loading: summariesLoading, error: summariesError } = useSummaries();
  const {
    categories,
    byId,
    loading: categoriesLoading,
    error: categoriesError,
  } = useCategories();
  const {
    settings,
    updateSettings,
    loading: settingsLoading,
    error: settingsError,
  } = useSettings();
  const [open, setOpen] = useState(false);
  const [daily, setDaily] = useState(String(settings.productivity.dailyTargetMinutes));
  const [weekly, setWeekly] = useState(String(settings.productivity.weeklyTargetMinutes));
  const [inputError, setInputError] = useState("");
  const [saving, setSaving] = useState(false);

  const categoryGoals = categories
    .filter(
      (category) =>
        !category.deletedAt &&
        category.isActive &&
        category.targetHours !== null &&
        category.targetHours > 0,
    )
    .map((category) => {
      const stats = categoryStats(
        summaries,
        category.id,
        { hours: category.targetHours, period: category.targetPeriod },
        now,
        settings.productivity.weekStartsOn,
      );
      return {
        category,
        path: [...category.ancestorIds, category.id]
          .map((id) => byId.get(id)?.name)
          .filter((name): name is string => Boolean(name))
          .join(" / "),
        target: stats.target,
      };
    })
    .filter((item) => item.target)
    .sort((a, b) => a.target!.ratio - b.target!.ratio);
  const dailyTotals = totalsForRange(
    summaries,
    periodRange("day", now, settings.productivity.weekStartsOn),
  );
  const weeklyTotals = totalsForRange(
    summaries,
    periodRange("week", now, settings.productivity.weekStartsOn),
  );

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setDaily(String(settings.productivity.dailyTargetMinutes));
      setWeekly(String(settings.productivity.weeklyTargetMinutes));
      setInputError("");
    }
    setOpen(nextOpen);
  }

  async function saveTargets(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const dailyValue = Number(daily);
    const weeklyValue = Number(weekly);
    if (
      daily.trim() === "" ||
      !Number.isInteger(dailyValue) ||
      dailyValue < 0 ||
      dailyValue > 1440 ||
      weekly.trim() === "" ||
      !Number.isInteger(weeklyValue) ||
      weeklyValue < 0 ||
      weeklyValue > 10080
    ) {
      setInputError("Enter whole minutes from 0 to 1,440 daily and 10,080 weekly.");
      return;
    }
    setSaving(true);
    setInputError("");
    try {
      await updateSettings({
        productivity: {
          dailyTargetMinutes: dailyValue,
          weeklyTargetMinutes: weeklyValue,
        },
      });
      toast.success("Focus targets saved");
      setOpen(false);
    } catch (error) {
      console.error("FocusFlow: could not save focus targets", error);
      setInputError(
        "Your targets could not be saved. Check your connection and try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-4" aria-labelledby="goals-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="goals-title" className="text-lg font-semibold tracking-tight">
            Your goals
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Progress from your recorded focus time.
          </p>
        </div>
        <Popover open={open} onOpenChange={handleOpenChange}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              disabled={settingsLoading || Boolean(settingsError)}
            >
              Adjust targets
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 space-y-3">
            <div>
              <h3 className="font-medium">Daily and weekly targets</h3>
              <p className="text-xs text-muted-foreground">
                Enter whole minutes. Set a target to 0 to turn it off.
              </p>
            </div>
            <form className="space-y-3" onSubmit={saveTargets}>
              <div className="space-y-1.5">
                <Label htmlFor="daily-focus-target">Daily target (minutes)</Label>
                <Input
                  id="daily-focus-target"
                  type="number"
                  min={0}
                  max={1440}
                  step={1}
                  value={daily}
                  onChange={(event) => setDaily(event.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="weekly-focus-target">Weekly target (minutes)</Label>
                <Input
                  id="weekly-focus-target"
                  type="number"
                  min={0}
                  max={10080}
                  step={1}
                  value={weekly}
                  onChange={(event) => setWeekly(event.target.value)}
                />
              </div>
              {inputError && (
                <p className="text-sm text-destructive" role="alert">
                  {inputError}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleOpenChange(false)}
                  disabled={saving}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={saving}>
                  {saving ? "Saving…" : "Save targets"}
                </Button>
              </div>
            </form>
          </PopoverContent>
        </Popover>
      </div>

      {summariesLoading || settingsLoading ? (
        <div className="grid gap-3 md:grid-cols-2" aria-label="Loading goals">
          <div className="h-28 animate-pulse rounded-xl bg-muted/40" />
          <div className="h-28 animate-pulse rounded-xl bg-muted/40" />
        </div>
      ) : summariesError || settingsError ? (
        <p className="text-sm text-destructive" role="alert">
          Goals could not be loaded. Check your connection and try again.
        </p>
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            <GoalCard
              title="Daily focus"
              period="daily"
              doneMs={dailyTotals.focusMs}
              targetMs={settings.productivity.dailyTargetMinutes * 60_000}
            />
            <GoalCard
              title="Weekly focus"
              period="weekly"
              doneMs={weeklyTotals.focusMs}
              targetMs={settings.productivity.weeklyTargetMinutes * 60_000}
            />
          </div>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <CardTitle>Category goals</CardTitle>
              <Button variant="link" size="sm" asChild>
                <Link href="/categories">Manage subjects</Link>
              </Button>
            </CardHeader>
            <CardContent>
              {categoriesLoading ? (
                <div
                  className="h-12 animate-pulse rounded-lg bg-muted/40"
                  aria-label="Loading category goals"
                />
              ) : categoriesError ? (
                <p className="text-sm text-destructive" role="alert">
                  Category goals could not be loaded.
                </p>
              ) : categoryGoals.length ? (
                <ul className="divide-y divide-border/70">
                  {categoryGoals.map(({ category, path, target }) => {
                    if (!target) return null;
                    const remaining = Math.max(0, target.targetMs - target.doneMs);
                    const periodLabel =
                      target.period === "day"
                        ? "today"
                        : target.period === "week"
                          ? "this week"
                          : "this month";
                    return (
                      <li
                        key={category.id}
                        className="grid gap-2 py-3 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_minmax(140px,0.8fr)] sm:items-center"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium" title={path}>
                            {path}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {formatDuration(target.doneMs)} of{" "}
                            {formatDuration(target.targetMs)} {periodLabel}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <div
                            className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
                            role="progressbar"
                            aria-label={`${path} goal progress`}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={Math.round(target.ratio * 100)}
                          >
                            <div
                              className="h-full rounded-full bg-chart-1 transition-[width] duration-500"
                              style={{ width: `${Math.min(target.ratio, 1) * 100}%` }}
                            />
                          </div>
                          <span className="w-12 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
                            {remaining ? `${formatDuration(remaining)} left` : "Reached"}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No category targets yet. Set one for any subject or subcategory.
                </p>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </section>
  );
}
