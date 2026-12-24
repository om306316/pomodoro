import type { Metadata } from "next";
import { SessionsScreen } from "@/features/sessions/sessions-screen";

export const metadata: Metadata = { title: "Session History" };

export default function Page() {
  return <SessionsScreen />;
}
