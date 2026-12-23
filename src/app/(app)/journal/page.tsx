import { NotebookPen } from "lucide-react";
import type { Metadata } from "next";
import { PhasePending } from "@/components/common/phase-pending";

export const metadata: Metadata = { title: "Daily Journal" };

export default function Page() {
  return (
    <PhasePending
      title="Daily Journal"
      description="Reflect on what you learned each day."
      icon={NotebookPen}
      phase={9}
    />
  );
}
