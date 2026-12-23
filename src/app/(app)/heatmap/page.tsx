import { Grid3x3 } from "lucide-react";
import type { Metadata } from "next";
import { PhasePending } from "@/components/common/phase-pending";

export const metadata: Metadata = { title: "Heatmap" };

export default function Page() {
  return (
    <PhasePending
      title="Heatmap"
      description="Your daily focus across the year."
      icon={Grid3x3}
      phase={6}
    />
  );
}
