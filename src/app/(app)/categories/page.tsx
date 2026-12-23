import { FolderTree } from "lucide-react";
import type { Metadata } from "next";
import { PhasePending } from "@/components/common/phase-pending";

export const metadata: Metadata = { title: "Categories" };

export default function Page() {
  return (
    <PhasePending
      title="Categories"
      description="Organize what you study into nested categories."
      icon={FolderTree}
      phase={3}
    />
  );
}
