"use client";

import { CalendarClock, Lightbulb, TrendingUp } from "lucide-react";
import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Category } from "@/features/categories/types";
import type { DailySummary } from "@/features/stats/summaries";
import { productivityInsights } from "./insights";

const ICONS = [TrendingUp, CalendarClock, Lightbulb] as const;

export function ProductivityInsights({
  summaries,
  categories,
  anchor,
}: {
  summaries: readonly DailySummary[];
  categories: readonly Category[];
  anchor: Date;
}) {
  const insights = useMemo(
    () => productivityInsights(summaries, categories, anchor),
    [summaries, categories, anchor],
  );

  return (
    <section className="space-y-4" aria-labelledby="insights-title">
      <div>
        <h2 id="insights-title" className="text-lg font-semibold tracking-tight">
          Productivity insights
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Patterns calculated from your recorded focus sessions.
        </p>
      </div>
      {insights.length ? (
        <div className="grid gap-3 md:grid-cols-3">
          {insights.map((insight, index) => {
            const Icon = ICONS[index % ICONS.length]!;
            return (
              <Card key={insight.id} className="glass">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <span className="grid size-8 place-items-center rounded-lg border border-border-strong bg-surface-2">
                      <Icon className="size-4 text-brand" aria-hidden="true" />
                    </span>
                    {insight.title}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {insight.detail}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="glass">
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Your insights will appear after you record focus sessions. FocusFlow uses
              only your saved activity; it does not fill gaps with sample data.
            </p>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
