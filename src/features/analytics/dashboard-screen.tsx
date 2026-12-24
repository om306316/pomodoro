"use client";

import { Activity, CalendarDays, Clock3, Flame, History, Timer } from "lucide-react";
import { useMemo } from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { useCategories } from "@/features/categories/categories-provider";
import { GoalsPanel } from "@/features/goals/goals-panel";
import { useSettings } from "@/features/settings/settings-provider";
import { useSummaries } from "@/features/stats/summaries-provider";
import { formatDuration } from "@/lib/format";
import { periodRange, toDateKey } from "@/lib/dates";
import {
  categoryDistribution,
  dailyTrend,
  rangeForTrend,
  streakStats,
  totalsForRange,
} from "./metrics";
import { CategoryDonutChart, FocusTrendChart } from "./analytics-charts";
import { MetricCard } from "./metric-card";
import { ProductivityInsights } from "./productivity-insights";
import { useCurrentMinute } from "./use-current-minute";

export function DashboardScreen() {
  const now = useCurrentMinute();
  const { summaries, loading, error } = useSummaries();
  const { categories } = useCategories();
  const { settings } = useSettings();
  const weekStartsOn = settings.productivity.weekStartsOn;

  const totals = useMemo(() => {
    const year = String(now.getFullYear());
    return {
      today: totalsForRange(summaries, periodRange("day", now, weekStartsOn)),
      week: totalsForRange(summaries, periodRange("week", now, weekStartsOn)),
      month: totalsForRange(summaries, periodRange("month", now, weekStartsOn)),
      year: totalsForRange(summaries, {
        start: `${year}-01-01`,
        end: `${year}-12-31`,
      }),
    };
  }, [now, summaries, weekStartsOn]);
  const streaks = useMemo(
    () => streakStats(summaries, now, settings.productivity.restDays),
    [summaries, now, settings.productivity.restDays],
  );
  const trend = useMemo(() => dailyTrend(summaries, now, 14), [summaries, now]);
  const categoryRange = useMemo(
    () => rangeForTrend("monthly", now, weekStartsOn),
    [now, weekStartsOn],
  );
  const distribution = useMemo(
    () => categoryDistribution(summaries, categoryRange, categories),
    [summaries, categoryRange, categories],
  );
  const subcategoryDistribution = useMemo(
    () =>
      categoryDistribution(summaries, categoryRange, categories, {
        mode: "subcategory",
      }),
    [summaries, categoryRange, categories],
  );

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Your study space"
        title="Dashboard"
        description="A clear view of your focus, consistency, and progress."
      />

      {loading ? (
        <div
          className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
          aria-label="Loading dashboard"
        >
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="h-24 animate-pulse rounded-xl bg-muted/40" />
          ))}
        </div>
      ) : error ? (
        <Card>
          <CardContent>
            <p className="text-sm text-destructive" role="alert">
              Your focus data could not be loaded. Check your connection and try again.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <section
            aria-label="Productivity overview"
            className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
          >
            <MetricCard
              label="Focused today"
              value={totals.today.focusMs}
              format={formatDuration}
              icon={Clock3}
              detail={`${totals.today.sessions} recorded sessions`}
            />
            <MetricCard
              label="Focused this week"
              value={totals.week.focusMs}
              format={formatDuration}
              icon={CalendarDays}
              detail={`${totals.week.activeDays} active days`}
            />
            <MetricCard
              label="Focused this month"
              value={totals.month.focusMs}
              format={formatDuration}
              icon={Timer}
              detail={`${totals.month.sessions} recorded sessions`}
            />
            <MetricCard
              label="Focused this year"
              value={totals.year.focusMs}
              format={formatDuration}
              icon={History}
              detail={`${totals.year.activeDays} active days`}
            />
            <MetricCard
              label="Current streak"
              value={streaks.current}
              format={(days) =>
                `${Math.round(days)} ${Math.round(days) === 1 ? "day" : "days"}`
              }
              icon={Flame}
              detail={`Longest: ${streaks.longest} ${streaks.longest === 1 ? "day" : "days"}`}
            />
            <MetricCard
              label="Average active day"
              value={totals.year.averageFocusMsPerActiveDay}
              format={formatDuration}
              icon={Activity}
              detail="This calendar year"
            />
            <MetricCard
              label="Sessions this year"
              value={totals.year.sessions}
              icon={History}
              detail={`${totals.year.completedPomodoros} completed Pomodoros`}
            />
            <MetricCard
              label="Focus days this year"
              value={totals.year.activeDays}
              icon={CalendarDays}
              detail={`${totals.year.completedSessions} completed sessions`}
            />
          </section>

          <GoalsPanel now={now} />

          <ProductivityInsights
            summaries={summaries}
            categories={categories}
            anchor={now}
          />

          <section className="space-y-4" aria-labelledby="patterns-title">
            <div>
              <h2 id="patterns-title" className="text-lg font-semibold tracking-tight">
                Focus patterns
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Recent daily rhythm and subject balance across your recorded focus.
              </p>
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              <FocusTrendChart
                data={trend}
                view="daily"
                title="Daily focus"
                description={`Last 14 days · through ${toDateKey(now)}`}
                height={250}
              />
              <CategoryDonutChart
                data={distribution}
                subcategoryData={subcategoryDistribution}
                title="Time by subject"
                description="Last 12 months"
              />
            </div>
          </section>
        </>
      )}
    </div>
  );
}
