import { FileChartColumn } from "lucide-react";
import type { Metadata } from "next";
import { PhasePending } from "@/components/common/phase-pending";

export const metadata: Metadata = { title: "Weekly Report" };

export default function Page() {
  return (
    <PhasePending
      title="Weekly Report"
      description="A summary of each study week."
      icon={FileChartColumn}
      phase={7}
    />
  );
}
