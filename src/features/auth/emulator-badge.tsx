import { FlaskConical } from "lucide-react";
import { useFirebaseEmulators } from "@/lib/firebase/config";
import { cn } from "@/lib/utils";

/**
 * Persistent marker shown whenever the app talks to the local Firebase
 * emulators, so throw-away local data is never mistaken for real data.
 */
export function EmulatorBadge({ className }: { className?: string }) {
  if (!useFirebaseEmulators) return null;
  return (
    <div
      role="status"
      data-app-banner
      className={cn(
        "flex h-[var(--app-banner-h)] items-center justify-center gap-2 border-b border-warning/30 bg-[color-mix(in_oklch,var(--warning)_10%,var(--background))] px-4 text-xs font-medium text-warning",
        className,
      )}
    >
      <FlaskConical className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="sm:hidden">Emulator · local test data</span>
      <span className="hidden sm:inline">
        Emulator mode · local test data, not synced to your real account
      </span>
    </div>
  );
}
