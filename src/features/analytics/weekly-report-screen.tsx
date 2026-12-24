"use client";

import { addWeeks, format } from "date-fns";
import { ArrowLeft, ArrowRight, CalendarDays, Clock3, Timer } from "lucide-react";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useCategories } from "@/features/categories/categories-provider";
import { GoalCard } from "@/features/goals/goal-card";
import { useSettings } from "@/features/settings/settings-provider";
import { useSummaries } from "@/features/stats/summaries-provider";
import { formatDuration } from "@/lib/format";
import { fromDateKey, periodRange } from "@/lib/dates";
import { categoryDistribution, dailyTrend, totalsForRange } from "./metrics";
import { CategoryDonutChart, FocusTrendChart } from "./analytics-charts";
import { MetricCard } from "./metric-card";
import { useCurrentMinute } from "./use-current-minute";

export function WeeklyReportScreen() {
  const now = useCurrentMinute();
  const [weekOffset, setWeekOffset] = useState(0);
  const { summaries, loading, error } = useSummaries();
  const { categories } = useCategories();
  const { settings } = useSettings();
  const anchor = useMemo(() => addWeeks(now, weekOffset), [now, weekOffset]);
  const range = useMemo(
    () => periodRange("week", anchor, settings.productivity.weekStartsOn),
    [anchor, settings.productivity.weekStartsOn],
  );
  const totals = useMemo(() => totalsForRange(summaries, range), [summaries, range]);
  const daily = useMemo(
    () => dailyTrend(summaries, fromDateKey(range.end), 7),
    [summaries, range.end],
  );
  const distribution = useMemo(
    () => categoryDistribution(summaries, range, categories),
    [summaries, range, categories],
  );
  const subcategoryDistribution = useMemo(
    () => categoryDistribution(summaries, range, categories, { mode: "subcategory" }),
    [summaries, range, categories],
  );
  const rangeLabel = `${format(fromDateKey(range.start), "MMM d")} – ${format(fromDateKey(range.end), "MMM d, yyyy")}`;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Your weekly rhythm"
        title="Weekly report"
        description="A week-by-week view of your recorded study time and subject balance."
        actions={
          <>
            <Button
              variant="outline"
              size="icon"
              aria-label="Previous week"
              onClick={() => setWeekOffset((offset) => offset - 1)}
            >
              <ArrowLeft />
            </Button>
            <span className="min-w-[155px] text-center text-sm font-medium tabular-nums">
              {loading ? "Loading week…" : rangeLabel}
            </span>
            <Button
              variant="outline"
              size="icon"
              aria-label="Next week"
              onClick={() => setWeekOffset((offset) => Math.min(0, offset + 1))}
              disabled={weekOffset === 0}
            >
              <ArrowRight />
            </Button>
          </>
        }
      />

      {loading ? (
        <div className="space-y-4" aria-label="Loading weekly report">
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
              This report could not load your focus summaries. Check your connection and
              try again.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <section
            aria-label="Selected week metrics"
            className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
          >
            <MetricCard
              label="Total focus"
              value={totals.focusMs}
              format={formatDuration}
              icon={Clock3}
              detail={rangeLabel}
            />
            <MetricCard
              label="Active days"
              value={totals.activeDays}
              format={(days) => `${Math.round(days)} / 7`}
              icon={CalendarDays}
              detail="Days with recorded focus"
            />
            <MetricCard
              label="Sessions"
              value={totals.sessions}
              icon={Timer}
              detail={`${totals.completedSessions} complete · ${totals.partialSessions} partial`}
            />
            <GoalCard
              title="Weekly focus goal"
              period="weekly"
              doneMs={totals.focusMs}
              targetMs={settings.productivity.weeklyTargetMinutes * 60_000}
            />
          </section>

          <div className="grid gap-4 xl:grid-cols-2">
            <FocusTrendChart
              data={daily}
              view="daily"
              title="Focus by day"
              description={rangeLabel}
              height={280}
            />
            <CategoryDonutChart
              data={distribution}
              subcategoryData={subcategoryDistribution}
              title="Subjects this week"
              description="Recorded focused time by category"
            />
          </div>
        </>
      )}
    </div>
  );
}
