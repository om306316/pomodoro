import { Settings } from "lucide-react";
import type { Metadata } from "next";
import { PhasePending } from "@/components/common/phase-pending";

export const metadata: Metadata = { title: "Settings" };

export default function Page() {
  return (
    <PhasePending
      title="Settings"
      description="Appearance, timer, sounds, goals and account."
      icon={Settings}
      phase={9}
    />
  );
}
