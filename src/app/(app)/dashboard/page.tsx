import { LayoutDashboard } from "lucide-react";
import type { Metadata } from "next";
import { PhasePending } from "@/components/common/phase-pending";

export const metadata: Metadata = { title: "Dashboard" };

export default function Page() {
  return (
    <PhasePending
      title="Dashboard"
      description="Your study overview at a glance."
      icon={LayoutDashboard}
      phase={7}
    />
  );
}
