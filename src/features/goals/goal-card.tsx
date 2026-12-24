"use client";

import { motion } from "motion/react";
import { useEffectiveMotion } from "@/features/settings/appearance-store";
import { formatDuration } from "@/lib/format";
import { goalProgress } from "@/features/analytics/metrics";
import { Card, CardContent } from "@/components/ui/card";

export function GoalCard({
  title,
  period,
  doneMs,
  targetMs,
}: {
  title: string;
  period: string;
  doneMs: number;
  targetMs: number;
}) {
  const progress = goalProgress(doneMs, targetMs, period);
  const motionLevel = useEffectiveMotion();

  return (
    <Card>
      <CardContent className="flex items-center gap-4">
        <div className="relative size-[68px] shrink-0" aria-hidden="true">
          <svg viewBox="0 0 72 72" className="size-full">
            <circle
              cx="36"
              cy="36"
              r="29"
              fill="none"
              stroke="var(--muted)"
              strokeWidth="5"
            />
            <g transform="rotate(-90 36 36)">
              <motion.circle
                cx="36"
                cy="36"
                r="29"
                fill="none"
                stroke="var(--chart-1)"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 29}`}
                initial={false}
                animate={{
                  strokeDashoffset: 2 * Math.PI * 29 * (1 - progress.ratio),
                }}
                transition={{ duration: motionLevel === "full" ? 0.8 : 0 }}
              />
            </g>
          </svg>
          <span className="absolute inset-0 grid place-items-center text-xs font-semibold tabular-nums">
            {targetMs > 0 ? `${Math.round(progress.ratio * 100)}%` : "—"}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{title}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {targetMs > 0
              ? `${formatDuration(doneMs)} of ${formatDuration(targetMs)}`
              : "No target set"}
          </p>
          <p className="mt-1 text-xs text-subtle-foreground">{progress.message}</p>
        </div>
      </CardContent>
    </Card>
  );
}
