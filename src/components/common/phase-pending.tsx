import type { LucideIcon } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyState } from "./empty-state";

/**
 * Temporary scaffold for sections that are implemented in a later build phase.
 * Removed once every section is implemented (tracked in docs/TASKS.md).
 */
export function PhasePending({
  title,
  description,
  icon,
  phase,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  phase: number;
}) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <EmptyState
        icon={icon}
        title="Not built yet"
        description={`This section is scheduled for build phase ${phase}. No data is shown until it is implemented.`}
      />
    </>
  );
}
