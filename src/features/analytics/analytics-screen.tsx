"use client";

import { Activity, CalendarRange, Clock3, Timer } from "lucide-react";
import { format } from "date-fns";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCategories } from "@/features/categories/categories-provider";
import { useSettings } from "@/features/settings/settings-provider";
import { useSummaries } from "@/features/stats/summaries-provider";
import { formatDuration } from "@/lib/format";
import { fromDateKey } from "@/lib/dates";
import {
  categoryDistribution,
  dailyTrend,
  monthlyTrend,
  rangeForTrend,
  streakStats,
  totalsForRange,
  weeklyTrend,
} from "./metrics";
import { CategoryDonutChart, FocusTrendChart } from "./analytics-charts";
import { MetricCard } from "./metric-card";
import { useCurrentMinute } from "./use-current-minute";

const chartViews = ["daily", "weekly", "monthly"] as const;
type ChartView = (typeof chartViews)[number];

function isChartView(value: string): value is ChartView {
  return chartViews.some((chartView) => chartView === value);
}

export function AnalyticsScreen() {
  const now = useCurrentMinute();
  const [view, setView] = useState<ChartView>("daily");
  const { summaries, loading, error } = useSummaries();
  const { categories } = useCategories();
  const { settings } = useSettings();
  const weekStartsOn = settings.productivity.weekStartsOn;
  const yearRange = useMemo(
    () => ({
      start: `${now.getFullYear()}-01-01`,
      end: `${now.getFullYear()}-12-31`,
    }),
    [now],
  );
  const year = useMemo(
    () => totalsForRange(summaries, yearRange),
    [summaries, yearRange],
  );
  const streaks = useMemo(
    () => streakStats(summaries, now, settings.productivity.restDays),
    [summaries, now, settings.productivity.restDays],
  );
  const chartRange = useMemo(
    () => rangeForTrend(view, now, weekStartsOn),
    [view, now, weekStartsOn],
  );
  const trend = useMemo(() => {
    if (view === "daily") return dailyTrend(summaries, now, 14);
    if (view === "weekly") return weeklyTrend(summaries, now, weekStartsOn, 12);
    return monthlyTrend(summaries, now, 12);
  }, [summaries, now, view, weekStartsOn]);
  const distribution = useMemo(
    () => categoryDistribution(summaries, chartRange, categories),
    [summaries, chartRange, categories],
  );
  const subcategoryDistribution = useMemo(
    () =>
      categoryDistribution(summaries, chartRange, categories, {
        mode: "subcategory",
      }),
    [summaries, chartRange, categories],
  );
  const periodLabel =
    view === "daily"
      ? "Last 14 days"
      : view === "weekly"
        ? "Last 12 weeks"
        : "Last 12 months";
  const rangeLabel = `${format(fromDateKey(chartRange.start), "MMM d, yyyy")} – ${format(fromDateKey(chartRange.end), "MMM d, yyyy")}`;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Patterns over time"
        title="Analytics"
        description="Understand your study rhythm and how your focus is distributed."
      />

      {loading ? (
        <div className="space-y-4" aria-label="Loading analytics">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="h-24 animate-pulse rounded-xl bg-muted/40" />
            ))}
          </div>
          <div className="h-80 animate-pulse rounded-xl bg-muted/40" />
        </div>
      ) : error ? (
        <Card>
          <CardContent>
            <p className="text-sm text-destructive" role="alert">
              Analytics could not load your focus summaries. Check your connection and try
              again.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <section
            aria-label="Year-to-date metrics"
            className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
          >
            <MetricCard
              label="Focused this year"
              value={year.focusMs}
              format={formatDuration}
              icon={Clock3}
              detail={`${year.activeDays} active days`}
            />
            <MetricCard
              label="Recorded sessions"
              value={year.sessions}
              icon={Timer}
              detail={`${year.completedPomodoros} completed Pomodoros`}
            />
            <MetricCard
              label="Average active day"
              value={year.averageFocusMsPerActiveDay}
              format={formatDuration}
              icon={Activity}
              detail="Year to date"
            />
            <MetricCard
              label="Longest streak"
              value={streaks.longest}
              format={(days) => `${Math.round(days)} days`}
              icon={CalendarRange}
              detail={`${streaks.current} day current streak`}
            />
          </section>

          <section
            className="space-y-4"
            aria-label="Focus trends and subject distribution"
          >
            <Tabs
              value={view}
              onValueChange={(value) => {
                if (isChartView(value)) setView(value);
              }}
              className="gap-4"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="aurora-text">
                  <h2 className="text-lg font-semibold tracking-tight">Focus trends</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {periodLabel} · {rangeLabel}
                  </p>
                </div>
                <TabsList aria-label="Focus chart period" className="w-full sm:w-fit">
                  <TabsTrigger value="daily">Daily</TabsTrigger>
                  <TabsTrigger value="weekly">Weekly</TabsTrigger>
                  <TabsTrigger value="monthly">Monthly</TabsTrigger>
                </TabsList>
              </div>
              <TabsContent value={view} className="mt-0">
                <div className="grid gap-4 xl:grid-cols-2">
                  <FocusTrendChart
                    data={trend}
                    view={view}
                    title={`${view[0]?.toUpperCase()}${view.slice(1)} focus`}
                    description="Recorded focused time"
                    height={290}
                  />
                  <CategoryDonutChart
                    data={distribution}
                    subcategoryData={subcategoryDistribution}
                    title="Time by subject"
                    description={`Distribution for the ${periodLabel.toLowerCase()}`}
                  />
                </div>
              </TabsContent>
            </Tabs>
          </section>
        </>
      )}
    </div>
  );
}
