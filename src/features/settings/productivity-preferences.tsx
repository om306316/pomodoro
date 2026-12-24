"use client";

import { CalendarDays } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useSettings } from "./settings-provider";
import { SettingsRow, SettingsSection } from "./settings-ui";
import type { WeekStart } from "./types";

const WEEKDAYS = [
  { day: 0, label: "Sunday" },
  { day: 1, label: "Monday" },
  { day: 2, label: "Tuesday" },
  { day: 3, label: "Wednesday" },
  { day: 4, label: "Thursday" },
  { day: 5, label: "Friday" },
  { day: 6, label: "Saturday" },
] as const;

type ProductivityDraft = {
  dailyTargetMinutes: string;
  weeklyTargetMinutes: string;
  heatmapThresholdsHours: [string, string, string];
  weekStartsOn: string;
  restDays: number[];
};

function draftFromSettings(
  productivity: ReturnType<typeof useSettings>["settings"]["productivity"],
): ProductivityDraft {
  return {
    dailyTargetMinutes: String(productivity.dailyTargetMinutes),
    weeklyTargetMinutes: String(productivity.weeklyTargetMinutes),
    heatmapThresholdsHours: productivity.heatmapThresholdsHours.map(String) as [
      string,
      string,
      string,
    ],
    weekStartsOn: String(productivity.weekStartsOn),
    restDays: [...productivity.restDays],
  };
}

export function ProductivityPreferences() {
  const { settings, updateSettings, loading, error: settingsError } = useSettings();
  const [draftState, setDraftState] = useState<{
    values: ProductivityDraft;
    saved: boolean;
    baseSignature: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const settingsDraft = draftFromSettings(settings.productivity);
  const settingsSignature = JSON.stringify(settingsDraft);
  const baseSignature =
    draftState?.saved && settingsSignature !== draftState.baseSignature
      ? settingsSignature
      : (draftState?.baseSignature ?? settingsSignature);
  const draft =
    draftState && (!draftState.saved || settingsSignature === draftState.baseSignature)
      ? draftState.values
      : settingsDraft;
  const dirty = Boolean(draftState && !draftState.saved);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const dailyTargetMinutes = Number(draft.dailyTargetMinutes);
    const weeklyTargetMinutes = Number(draft.weeklyTargetMinutes);
    const thresholds = draft.heatmapThresholdsHours.map(Number);
    const weekStartsOn = Number(draft.weekStartsOn);

    if (
      !Number.isInteger(dailyTargetMinutes) ||
      dailyTargetMinutes < 0 ||
      dailyTargetMinutes > 1440 ||
      !Number.isInteger(weeklyTargetMinutes) ||
      weeklyTargetMinutes < 0 ||
      weeklyTargetMinutes > 10080
    ) {
      setError("Targets must be whole minutes from 0 to 1,440 daily and 10,080 weekly.");
      return;
    }
    if (
      thresholds.length !== 3 ||
      thresholds.some((value) => !Number.isFinite(value) || value <= 0 || value > 24) ||
      !(thresholds[0]! < thresholds[1]! && thresholds[1]! < thresholds[2]!)
    ) {
      setError(
        "Heatmap thresholds must be three increasing values above 0 and no greater than 24 hours.",
      );
      return;
    }
    if (![0, 1, 6].includes(weekStartsOn)) {
      setError("Choose Sunday, Monday or Saturday as the first day of the week.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      await updateSettings({
        productivity: {
          dailyTargetMinutes,
          weeklyTargetMinutes,
          heatmapThresholdsHours: thresholds as [number, number, number],
          weekStartsOn: weekStartsOn as WeekStart,
          restDays: [...new Set(draft.restDays)].sort((a, b) => a - b),
        },
      });
      setDraftState((current) =>
        current ? { ...current, values: draft, saved: true } : current,
      );
      toast.success("Productivity preferences saved");
    } catch (cause) {
      console.error("FocusFlow: could not save productivity preferences", cause);
      setError(
        "Your productivity preferences could not be saved. Check your connection and try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  function setThreshold(index: number, value: string) {
    const thresholds = [...draft.heatmapThresholdsHours] as [string, string, string];
    thresholds[index] = value;
    setDraftState({
      values: { ...draft, heatmapThresholdsHours: thresholds },
      saved: false,
      baseSignature,
    });
    setError("");
  }

  function toggleRestDay(day: number, checked: boolean) {
    setDraftState({
      values: {
        ...draft,
        restDays: checked
          ? [...new Set([...draft.restDays, day])].sort((a, b) => a - b)
          : draft.restDays.filter((restDay) => restDay !== day),
      },
      saved: false,
      baseSignature,
    });
    setError("");
  }

  function updateDraft(patch: Partial<ProductivityDraft>) {
    setDraftState({
      values: { ...draft, ...patch },
      saved: false,
      baseSignature,
    });
    setError("");
  }

  return (
    <form onSubmit={(event) => void save(event)}>
      <SettingsSection
        id="productivity-settings"
        icon={CalendarDays}
        title="Productivity"
        description="Tune targets, heatmap intensity and the calendar used for your weekly totals."
      >
        <SettingsRow label="Daily focus target" htmlFor="daily-target-minutes">
          <div className="flex items-center gap-2">
            <Input
              id="daily-target-minutes"
              type="number"
              min={0}
              max={1440}
              step={1}
              value={draft.dailyTargetMinutes}
              onChange={(event) =>
                updateDraft({ dailyTargetMinutes: event.target.value })
              }
              className="w-28"
              disabled={loading || saving}
            />
            <span className="text-sm text-muted-foreground">minutes (0 disables)</span>
          </div>
        </SettingsRow>
        <SettingsRow label="Weekly focus target" htmlFor="weekly-target-minutes">
          <div className="flex items-center gap-2">
            <Input
              id="weekly-target-minutes"
              type="number"
              min={0}
              max={10080}
              step={1}
              value={draft.weeklyTargetMinutes}
              onChange={(event) =>
                updateDraft({ weeklyTargetMinutes: event.target.value })
              }
              className="w-28"
              disabled={loading || saving}
            />
            <span className="text-sm text-muted-foreground">minutes (0 disables)</span>
          </div>
        </SettingsRow>
        <SettingsRow
          label="Heatmap thresholds"
          description="Upper bounds in hours for levels 1, 2 and 3. Level 4 is above the last value."
          stack
        >
          <div className="grid w-full grid-cols-3 gap-3">
            {draft.heatmapThresholdsHours.map((value, index) => (
              <div key={index} className="space-y-1">
                <Label htmlFor={`heatmap-threshold-${index + 1}`}>
                  Level {index + 1}
                </Label>
                <div className="flex items-center gap-2">
                  <Input
                    id={`heatmap-threshold-${index + 1}`}
                    type="number"
                    min={0.01}
                    max={24}
                    step="any"
                    value={value}
                    onChange={(event) => setThreshold(index, event.target.value)}
                    disabled={loading || saving}
                  />
                  <span className="text-sm text-muted-foreground">h</span>
                </div>
              </div>
            ))}
          </div>
        </SettingsRow>
        <SettingsRow label="Week starts on" htmlFor="week-starts-on">
          <select
            id="week-starts-on"
            value={draft.weekStartsOn}
            onChange={(event) => updateDraft({ weekStartsOn: event.target.value })}
            disabled={loading || saving}
            className="h-8 rounded-lg border border-input bg-background px-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="0">Sunday</option>
            <option value="1">Monday</option>
            <option value="6">Saturday</option>
          </select>
        </SettingsRow>
        <SettingsRow
          label="Rest days for streaks"
          description="Selected days neither break a streak nor count as required activity."
          stack
        >
          <div className="grid w-full gap-2 sm:grid-cols-2">
            {WEEKDAYS.map(({ day, label }) => (
              <label
                key={day}
                htmlFor={`rest-day-${day}`}
                className="flex min-h-10 items-center justify-between rounded-lg border border-border/70 bg-surface-1/50 px-3 text-sm"
              >
                {label}
                <Switch
                  id={`rest-day-${day}`}
                  checked={draft.restDays.includes(day)}
                  onCheckedChange={(checked) => toggleRestDay(day, checked)}
                  disabled={loading || saving}
                />
              </label>
            ))}
          </div>
        </SettingsRow>
        {(error || settingsError) && (
          <p className="px-5 pb-3 text-sm text-destructive md:px-6" role="alert">
            {error || "Productivity preferences could not be loaded."}
          </p>
        )}
        <div className="flex justify-end border-t border-border/70 px-5 py-4 md:px-6">
          <Button
            type="submit"
            disabled={loading || saving || !dirty || Boolean(settingsError)}
          >
            {saving ? "Saving…" : "Save productivity preferences"}
          </Button>
        </div>
      </SettingsSection>
    </form>
  );
}
