import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  compact = false,
}: {
  icon: LucideIcon;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "glass relative flex flex-col items-center overflow-hidden rounded-2xl text-center",
        compact ? "px-6 py-10" : "px-6 py-16 md:py-20",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-48 w-96 -translate-x-1/2 rounded-full bg-ring/10 blur-3xl"
      />
      <div className="relative mb-5 grid size-14 place-items-center rounded-2xl border border-border-strong bg-surface-2 shadow-inner">
        <Icon className="size-6 text-brand" aria-hidden="true" />
      </div>
      <h2 className="relative font-display text-2xl tracking-tight md:text-[28px]">
        {title}
      </h2>
      {description && (
        <p className="relative mt-2 max-w-md text-sm text-pretty text-muted-foreground">
          {description}
        </p>
      )}
      {action && (
        <div className="relative mt-6 flex flex-wrap justify-center gap-2">{action}</div>
      )}
    </div>
  );
}
