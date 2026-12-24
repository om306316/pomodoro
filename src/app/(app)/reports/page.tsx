import type { Metadata } from "next";
import { WeeklyReportScreen } from "@/features/analytics/weekly-report-screen";

export const metadata: Metadata = { title: "Weekly Report" };

export default function Page() {
  return <WeeklyReportScreen />;
}
