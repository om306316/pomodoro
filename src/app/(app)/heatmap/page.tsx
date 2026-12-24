import type { Metadata } from "next";
import { HeatmapScreen } from "@/features/heatmap/heatmap-screen";

export const metadata: Metadata = { title: "Heatmap" };

export default function Page() {
  return <HeatmapScreen />;
}
