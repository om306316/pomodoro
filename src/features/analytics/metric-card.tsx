"use client";

import type { LucideIcon } from "lucide-react";
import { AnimatedNumber } from "@/components/motion/animated-number";
import { Card, CardContent } from "@/components/ui/card";

export function MetricCard({
  label,
  value,
  format,
  icon: Icon,
  detail,
}: {
  label: string;
  value: number;
  format?: (value: number) => string;
  icon: LucideIcon;
  detail?: string;
}) {
  return (
    <Card className="min-w-0">
      <CardContent className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <AnimatedNumber
            value={value}
            format={format}
            className="mt-1 block text-xl font-semibold tracking-tight"
          />
          {detail && <p className="mt-0.5 text-xs text-subtle-foreground">{detail}</p>}
        </div>
      </CardContent>
    </Card>
  );
}
