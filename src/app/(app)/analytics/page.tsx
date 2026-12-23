import { ChartPie } from "lucide-react";
import type { Metadata } from "next";
import { PhasePending } from "@/components/common/phase-pending";

export const metadata: Metadata = { title: "Analytics" };

export default function Page() {
  return (
    <PhasePending
      title="Analytics"
      description="Where your focus time goes."
      icon={ChartPie}
      phase={7}
    />
  );
}
