"use client";

import { Database, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useUser } from "@/features/auth/auth-provider";
import { rebuildDailySummaries } from "@/features/sessions/repository";
import { getFirebase } from "@/lib/firebase/client";
import { SettingsRow, SettingsSection } from "./settings-ui";

export function DataSettings() {
  const user = useUser();
  const [rebuilding, setRebuilding] = useState(false);

  const rebuild = async () => {
    setRebuilding(true);
    try {
      const firebase = getFirebase();
      if (!firebase) throw new Error("Firebase is not configured.");
      const days = await rebuildDailySummaries(firebase.db, user.uid);
      toast.success("Statistics rebuilt", {
        description: `Rebuilt ${days} daily ${days === 1 ? "summary" : "summaries"} from your sessions.`,
      });
    } catch (error) {
      toast.error("Couldn't rebuild statistics", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setRebuilding(false);
    }
  };

  return (
    <SettingsSection
      id="data"
      icon={Database}
      title="Data"
      description="Your saved sessions are the source of truth for productivity totals."
    >
      <SettingsRow
        label="Rebuild statistics"
        description="Recalculate daily totals from your sessions. Session records are never changed."
      >
        <Button variant="outline" disabled={rebuilding} onClick={() => void rebuild()}>
          {rebuilding ? <LoaderCircle className="animate-spin" /> : <Database />}
          {rebuilding ? "Rebuilding…" : "Rebuild statistics"}
        </Button>
      </SettingsRow>
    </SettingsSection>
  );
}
