"use client";

import { Database, FileJson2, FileSpreadsheet, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useUser } from "@/features/auth/auth-provider";
import {
  loadUserExportBundle,
  sessionsToCsv,
  userExportJson,
} from "@/features/export/data-export";
import { rebuildDailySummaries } from "@/features/sessions/repository";
import { androidRequest, isAndroid } from "@/lib/android";
import { toDateKey } from "@/lib/dates";
import { getFirebase } from "@/lib/firebase/client";
import { SettingsRow, SettingsSection } from "./settings-ui";

type ExportFormat = "csv" | "json";

async function downloadTextFile(filename: string, content: string, type: string) {
  if (isAndroid) {
    await androidRequest({ action: "save", filename, content });
    return;
  }
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function DataSettings() {
  const user = useUser();
  const [rebuilding, setRebuilding] = useState(false);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);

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

  const exportData = async (format: ExportFormat) => {
    setExporting(format);
    try {
      const firebase = getFirebase();
      if (!firebase) throw new Error("Firebase is not configured.");
      const bundle = await loadUserExportBundle(firebase.db, user.uid);
      const date = toDateKey(new Date());
      if (format === "csv") {
        await downloadTextFile(
          `focusflow-sessions-${date}.csv`,
          `\uFEFF${sessionsToCsv(bundle.sessions)}`,
          "text/csv;charset=utf-8",
        );
        toast.success("Session CSV downloaded");
      } else {
        await downloadTextFile(
          `focusflow-backup-${date}.json`,
          userExportJson(bundle),
          "application/json;charset=utf-8",
        );
        toast.success("JSON backup downloaded");
      }
    } catch (error) {
      toast.error(
        `Couldn't download ${format === "csv" ? "session CSV" : "JSON backup"}`,
        {
          description: error instanceof Error ? error.message : "Please try again.",
        },
      );
    } finally {
      setExporting(null);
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
      <SettingsRow
        label="Export your data"
        description={`${isAndroid ? "Choose where to save your file." : "Downloads happen in your browser."} JSON includes your account data and settings; CSV contains recorded sessions.`}
        stack
      >
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={Boolean(exporting)}
            onClick={() => void exportData("csv")}
          >
            {exporting === "csv" ? (
              <LoaderCircle className="animate-spin" />
            ) : (
              <FileSpreadsheet />
            )}
            Download sessions CSV
          </Button>
          <Button
            variant="outline"
            disabled={Boolean(exporting)}
            onClick={() => void exportData("json")}
          >
            {exporting === "json" ? (
              <LoaderCircle className="animate-spin" />
            ) : (
              <FileJson2 />
            )}
            Download JSON backup
          </Button>
        </div>
      </SettingsRow>
    </SettingsSection>
  );
}
