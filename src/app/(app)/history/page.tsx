import { History } from "lucide-react";
import type { Metadata } from "next";
import { PhasePending } from "@/components/common/phase-pending";

export const metadata: Metadata = { title: "Session History" };

export default function Page() {
  return (
    <PhasePending
      title="Session History"
      description="Every recorded focus session."
      icon={History}
      phase={5}
    />
  );
}
