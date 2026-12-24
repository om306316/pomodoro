import type { Metadata } from "next";
import { JournalScreen } from "@/features/journal/journal-screen";

export const metadata: Metadata = { title: "Daily Journal" };

export default function Page() {
  return <JournalScreen />;
}
