import type { Metadata } from "next";
import { TimerScreen } from "@/features/timer/timer-screen";

export const metadata: Metadata = { title: "Focus Timer" };

export default function Page() {
  return <TimerScreen />;
}
