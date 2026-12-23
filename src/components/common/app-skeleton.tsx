import { Skeleton } from "@/components/ui/skeleton";

/** Neutral app-shaped skeleton while the auth session is restored. */
export function AppSkeleton() {
  return (
    <div className="flex min-h-dvh" aria-busy="true" aria-label="Loading FocusFlow">
      <div className="app-backdrop" aria-hidden="true" />
      <div className="hidden w-[252px] shrink-0 flex-col gap-3 border-r border-sidebar-border p-4 md:flex">
        <Skeleton className="mb-4 h-8 w-32" />
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
      </div>
      <div className="flex-1 space-y-6 px-4 pt-20 sm:px-6 md:px-10 md:pt-10">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    </div>
  );
}
