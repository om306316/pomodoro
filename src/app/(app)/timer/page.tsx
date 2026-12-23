import { Timer } from "lucide-react";
import type { Metadata } from "next";
import { PhasePending } from "@/components/common/phase-pending";

export const metadata: Metadata = { title: "Focus Timer" };

export default function Page() {
  return (
    <PhasePending
      title="Focus Timer"
      description="Pomodoro and custom focus sessions."
      icon={Timer}
      phase={4}
    />
  );
}
